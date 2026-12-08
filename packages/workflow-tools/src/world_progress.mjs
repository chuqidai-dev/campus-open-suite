/**
 * Workflow v3.4 Spatial Grid Scanner & Machine-Verified World Progress Ledger
 *
 * Gives both human creators and any AI model (DeepSeek, Qwen, GPT, Claude, Gemini)
 * deterministic, controllable visibility over an entire 3D virtual space:
 *   1. `scanGrid()` — Step 1 spatial grid & entity inventory (`specs/world_manifest.json` + `specs/GRID_OVERVIEW.svg`)
 *   2. `computeWorldStatus()` — Machine-verified per-building & per-landscape completion ledger (`specs/WORLD_STATUS.md` + JSON)
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, resolveMapFiles, loadZoneContracts } from './_env.mjs';

export const REQUIRED_FACADE_FNS = [
  'buildFacade_South',
  'buildFacade_North',
  'buildFacade_East',
  'buildFacade_West',
  'buildRoof_And_Parapet',
  'buildLocal_Landscape',
];

export function extractFunctionBody(src, fnName) {
  const re = new RegExp(`function\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return null;
  let i = m.index + m[0].length, depth = 1, inStr = null, inLine = false, inBlock = false;
  const start = i;
  while (i < src.length && depth > 0) {
    const ch = src[i], next = src[i + 1];
    if (inLine) { if (ch === '\n') inLine = false; i++; continue; }
    if (inBlock) { if (ch === '*' && next === '/') { inBlock = false; i += 2; continue; } i++; continue; }
    if (inStr) { if (ch === '\\') { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === '/' && next === '/') { inLine = true; i += 2; continue; }
    if (ch === '/' && next === '*') { inBlock = true; i += 2; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; i++; continue; }
    if (ch === '{') depth++; else if (ch === '}') depth--;
    i++;
  }
  return depth === 0 ? src.slice(start, i - 1) : null;
}

export function isFacadeBodySubstantive(body) {
  if (!body) return false;
  const cleaned = body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*new\s+THREE\.Group\s*\(\s*\)\s*;?/g, '')
    .replace(/[A-Za-z_$][\w$]*\.name\s*=\s*['"`][^'"`]*['"`]\s*;?/g, '')
    .replace(/void\s+[A-Za-z_$][\w$.]*\s*;?/g, '')
    .replace(/parent\.add\s*\([^)]*\)\s*;?/g, '')
    .replace(/return\s+[A-Za-z_$][\w$]*\s*;?/g, '')
    .replace(/[;\s{}]/g, '');
  if (cleaned.length < 8) return false;
  return /(\.\s*[A-Za-z_$][\w$]*\s*\(|new\s+[A-Za-z_$][\w$.]*\s*\(|[A-Za-z_$][\w$]*\s*\()/.test(cleaned);
}

function ptsBBox(pts, pad = 0) {
  if (!Array.isArray(pts) || !pts.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    const x = Number(p[0]), z = Number(p[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    minX: Math.round((minX - pad) * 10) / 10,
    maxX: Math.round((maxX + pad) * 10) / 10,
    minZ: Math.round((minZ - pad) * 10) / 10,
    maxZ: Math.round((maxZ + pad) * 10) / 10,
  };
}

function hasValidBBox(b) {
  return !!b && Number.isFinite(b.minX) && Number.isFinite(b.maxX) && Number.isFinite(b.minZ) && Number.isFinite(b.maxZ)
    && b.maxX > b.minX && b.maxZ > b.minZ;
}

function colLabel(idx) {
  let n = Math.max(0, idx);
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

function computeGridCells(bbox, grid) {
  if (!hasValidBBox(bbox) || !grid || !grid.stepM) return [];
  const step = grid.stepM;
  const c0 = Math.max(0, Math.floor((bbox.minX - grid.minX) / step));
  const c1 = Math.max(c0, Math.floor((bbox.maxX - 0.01 - grid.minX) / step));
  const r0 = Math.max(0, Math.floor((bbox.minZ - grid.minZ) / step));
  const r1 = Math.max(r0, Math.floor((bbox.maxZ - 0.01 - grid.minZ) / step));
  const cells = [];
  for (let r = r0; r <= Math.min(r1, r0 + 5); r++) {
    for (let c = c0; c <= Math.min(c1, c0 + 5); c++) {
      cells.push(`${colLabel(c)}${r + 1}`);
    }
  }
  return cells.length > 6 ? [cells[0], '…', cells[cells.length - 1]] : cells;
}

async function tryLoadPlan(planPath) {
  if (!planPath || !fs.existsSync(planPath)) return null;
  try {
    const mod = await import(`${pathToFileURL(planPath).href}?t=${Date.now()}`);
    return mod.PLAN || mod.default || null;
  } catch {
    return null;
  }
}

function extractConfigBounds(configPath) {
  if (!configPath || !fs.existsSync(configPath)) return null;
  const txt = fs.readFileSync(configPath, 'utf8');
  const m = txt.match(/minX\s*:\s*([-\d.]+)[\s\S]{0,140}?maxX\s*:\s*([-\d.]+)[\s\S]{0,140}?minZ\s*:\s*([-\d.]+)[\s\S]{0,140}?maxZ\s*:\s*([-\d.]+)/);
  if (!m) return null;
  return {
    minX: parseFloat(m[1]),
    maxX: parseFloat(m[2]),
    minZ: parseFloat(m[3]),
    maxZ: parseFloat(m[4]),
  };
}

function buildGridSvg(manifest, plan) {
  const g = manifest.grid;
  const pad = 44;
  const spanX = Math.max(40, g.maxX - g.minX);
  const spanZ = Math.max(40, g.maxZ - g.minZ);
  const svgW = 920;
  const innerW = svgW - pad * 2;
  const scale = innerW / spanX;
  const innerH = Math.max(280, Math.min(820, Math.round(spanZ * scale)));
  const svgH = innerH + pad * 2 + 28;
  const sx = (x) => (pad + (x - g.minX) * scale).toFixed(1);
  const sz = (z) => (pad + (z - g.minZ) * scale).toFixed(1);

  const lines = [];
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" font-family="ui-sans-serif, system-ui, sans-serif">`);
  lines.push(`  <rect width="${svgW}" height="${svgH}" fill="#0f1722" />`);
  lines.push(`  <rect x="${pad}" y="${pad}" width="${innerW}" height="${innerH}" fill="#172434" stroke="#365374" stroke-width="1.5" />`);
  lines.push(`  <text x="${pad}" y="24" fill="#e6f1ff" font-size="14" font-weight="700">Spatial Grid Overview · ${manifest.mapId} (${Math.round(spanX)}m × ${Math.round(spanZ)}m · step=${g.stepM}m)</text>`);

  // Grid lines & labels
  const cols = Math.ceil(spanX / g.stepM);
  const rows = Math.ceil(spanZ / g.stepM);
  for (let c = 0; c <= cols; c++) {
    const wx = g.minX + c * g.stepM;
    if (wx > g.maxX + 0.1) break;
    const px = sx(wx);
    lines.push(`  <line x1="${px}" y1="${pad}" x2="${px}" y2="${pad + innerH}" stroke="#27405c" stroke-width="1" stroke-dasharray="4 4" />`);
    if (c < cols) {
      const mx = sx(Math.min(g.maxX, wx + g.stepM * 0.5));
      lines.push(`  <text x="${mx}" y="${pad - 8}" fill="#7db3e8" font-size="11" text-anchor="middle">${colLabel(c)}</text>`);
    }
    lines.push(`  <text x="${px}" y="${pad + innerH + 14}" fill="#6c8aa8" font-size="9" text-anchor="middle">${Math.round(wx)}m</text>`);
  }
  for (let r = 0; r <= rows; r++) {
    const wz = g.minZ + r * g.stepM;
    if (wz > g.maxZ + 0.1) break;
    const py = sz(wz);
    lines.push(`  <line x1="${pad}" y1="${py}" x2="${pad + innerW}" y2="${py}" stroke="#27405c" stroke-width="1" stroke-dasharray="4 4" />`);
    if (r < rows) {
      const my = sz(Math.min(g.maxZ, wz + g.stepM * 0.5));
      lines.push(`  <text x="${pad - 12}" y="${my}" fill="#7db3e8" font-size="11" text-anchor="middle" dominant-baseline="middle">${r + 1}</text>`);
    }
  }

  // Optional raw plan water/lawns/roads for crisp visual fidelity
  if (plan) {
    for (const ln of plan.complexLawns || []) {
      const pts = (ln.outerPts || []).map(([x, z]) => `${sx(x)},${sz(z)}`).join(' ');
      if (pts) lines.push(`  <polygon points="${pts}" fill="#285943" fill-opacity="0.65" stroke="#57b887" stroke-width="1.2" />`);
    }
    for (const wb of plan.waterBodies || []) {
      const pts = (wb.shorePts || []).map(([x, z]) => `${sx(x)},${sz(z)}`).join(' ');
      if (pts) lines.push(`  <polygon points="${pts}" fill="#1f6ea8" fill-opacity="0.72" stroke="#6ec5ff" stroke-width="1.4" />`);
    }
    for (const rd of plan.roads || []) {
      const pts = (rd.pts || []).map(([x, z]) => `${sx(x)},${sz(z)}`).join(' ');
      if (pts) lines.push(`  <polyline points="${pts}" fill="none" stroke="#46515e" stroke-width="${Math.max(4, (rd.width || 8) * scale).toFixed(1)}" stroke-linecap="round" />`);
    }
  }

  // Entity bounding boxes
  for (const ent of manifest.entities) {
    if (!hasValidBBox(ent.bbox)) continue;
    const x0 = parseFloat(sx(ent.bbox.minX));
    const z0 = parseFloat(sz(ent.bbox.minZ));
    const w = Math.max(4, (ent.bbox.maxX - ent.bbox.minX) * scale);
    const h = Math.max(4, (ent.bbox.maxZ - ent.bbox.minZ) * scale);
    const isBldg = ent.kind === 'building';
    const fill = isBldg ? '#d9914b' : (ent.subtype === 'water' ? '#2c82c9' : ent.subtype === 'road' ? '#586575' : '#3a8c5c');
    const stroke = isBldg ? '#ffd59c' : '#9ee5be';
    lines.push(`  <rect x="${x0.toFixed(1)}" y="${z0.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" fill-opacity="${isBldg ? '0.72' : '0.28'}" stroke="${stroke}" stroke-width="${isBldg ? '1.6' : '1'}" />`);
    lines.push(`  <text x="${(x0 + w * 0.5).toFixed(1)}" y="${(z0 + h * 0.5).toFixed(1)}" fill="#ffffff" font-size="10" font-weight="600" text-anchor="middle" dominant-baseline="middle">${ent.id}</text>`);
  }

  lines.push(`  <text x="${pad}" y="${svgH - 8}" fill="#9ab5d1" font-size="10">Legend: Orange = Buildings · Blue = Water · Green = Lawns/Gardens · Gray = Roads · Run campus_cli status --map=${manifest.mapId} for live completion %</text>`);
  lines.push('</svg>\n');
  return lines.join('\n');
}

export async function scanGrid(opts = {}) {
  const mapId = String(opts.map || opts.campus || 'starter-template').trim().toLowerCase();
  const mf = resolveMapFiles(mapId);
  const stepM = Math.max(10, parseInt(String(opts.grid || opts.step || '50'), 10) || 50);
  const apply = !!opts.apply;

  const plan = await tryLoadPlan(mf.planPath);
  const loadedContracts = loadZoneContracts(mapId);
  const cfgBounds = extractConfigBounds(mf.configPath);

  const manifestPath = path.join(mf.specsDir, 'world_manifest.json');
  const prevManifest = fs.existsSync(manifestPath)
    ? (() => { try { return JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { return null; } })()
    : null;
  const prevById = new Map((prevManifest?.entities || []).map((e) => [e.id, e]));

  const entities = [];
  const seenIds = new Set();

  const addOrMerge = (item) => {
    if (!item.id || seenIds.has(item.id)) return;
    seenIds.add(item.id);
    const prev = prevById.get(item.id);
    entities.push({
      id: item.id,
      name: prev?.name || item.name || item.id,
      kind: item.kind, // 'building' | 'landscape'
      subtype: prev?.subtype || item.subtype || (item.kind === 'building' ? 'building' : 'env'),
      tier: prev?.tier || item.tier || (item.kind === 'building' ? 'L1' : 'ENV'),
      priority: prev?.priority || item.priority || (item.kind === 'building' ? 'P0' : 'P1'),
      bbox: hasValidBBox(item.bbox) ? item.bbox : (prev?.bbox || null),
      heightM: item.heightM ?? prev?.heightM ?? null,
      ownerFile: prev?.ownerFile || item.ownerFile || null,
      blueprintFile: prev?.blueprintFile || item.blueprintFile || null,
      locked: Boolean(prev?.locked),
      manualSignOff: Boolean(prev?.manualSignOff),
      evidenceNote: prev?.evidenceNote || item.evidenceNote || '',
    });
  };

  // 1) Zone contracts take precedence when sharded
  for (const c of loadedContracts.zoneContracts) {
    const isEnv = c.tier === 'ENV';
    const bbox = (Number.isFinite(c.minX) && Number.isFinite(c.maxX) && Number.isFinite(c.minZ) && Number.isFinite(c.maxZ))
      ? { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ }
      : null;
    const bpRel = `specs/blueprints/${c.id}.blueprint.json`;
    addOrMerge({
      id: c.id,
      name: (Array.isArray(c.buildingsOwned) && c.buildingsOwned.length) ? c.buildingsOwned.join(' / ') : c.groupName || c.id,
      kind: isEnv ? 'landscape' : 'building',
      subtype: isEnv ? 'env_base' : 'zone_shard',
      tier: c.tier || 'L1',
      priority: c.tier === 'L1' ? 'P0' : 'P1',
      bbox,
      ownerFile: c.ownerFile || `zones/${mapId}-${c.id}.js`,
      blueprintFile: fs.existsSync(path.join(mf.dir, bpRel)) ? bpRel : null,
    });
  }

  // 2) Plan entities (buildings, waterBodies, complexLawns, roads, decks)
  if (plan) {
    for (const b of plan.buildings || []) {
      const ownedByShard = loadedContracts.zoneContracts.some((c) =>
        (c.buildingsOwned || []).includes(b.id) || (c.buildingsOwned || []).includes(b.name) || c.id === b.id
      );
      if (ownedByShard) continue;
      const bpRel = `specs/blueprints/${b.id}.blueprint.json`;
      addOrMerge({
        id: b.id,
        name: b.name || b.id,
        kind: 'building',
        subtype: 'building',
        tier: 'L1',
        priority: 'P0',
        bbox: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ },
        heightM: b.height ?? null,
        ownerFile: mf.buildingsPath ? path.basename(mf.buildingsPath) : null,
        blueprintFile: fs.existsSync(path.join(mf.dir, bpRel)) ? bpRel : null,
      });
    }
    for (const wb of plan.waterBodies || []) {
      addOrMerge({
        id: wb.id,
        name: wb.name || `水体 · ${wb.id}`,
        kind: 'landscape',
        subtype: 'water',
        tier: 'L2',
        priority: 'P1',
        bbox: ptsBBox(wb.shorePts),
        ownerFile: mf.surroundingsPath ? path.basename(mf.surroundingsPath) : null,
      });
    }
    for (const ln of plan.complexLawns || []) {
      addOrMerge({
        id: ln.id,
        name: ln.name || `绿地 · ${ln.id}`,
        kind: 'landscape',
        subtype: 'lawn',
        tier: 'L2',
        priority: 'P1',
        bbox: ptsBBox(ln.outerPts),
        ownerFile: mf.surroundingsPath ? path.basename(mf.surroundingsPath) : null,
      });
    }
    if ((plan.roads || []).length) {
      const allRoadPts = (plan.roads || []).flatMap((r) => r.pts || []);
      addOrMerge({
        id: 'road_network',
        name: `路网与路口 (${plan.roads.length} 条主次干道)`,
        kind: 'landscape',
        subtype: 'road',
        tier: 'ENV',
        priority: 'P0',
        bbox: ptsBBox(allRoadPts, 5),
        ownerFile: mf.surroundingsPath ? path.basename(mf.surroundingsPath) : null,
      });
    }
    for (const dk of plan.decks || []) {
      const hw = (dk.w || 4) * 0.5, hd = (dk.d || 4) * 0.5;
      addOrMerge({
        id: dk.id,
        name: dk.name || `亲水平台 · ${dk.id}`,
        kind: 'landscape',
        subtype: 'deck',
        tier: 'L2',
        priority: 'P2',
        bbox: { minX: dk.cx - hw, maxX: dk.cx + hw, minZ: dk.cz - hd, maxZ: dk.cz + hd },
        ownerFile: mf.surroundingsPath ? path.basename(mf.surroundingsPath) : null,
      });
    }
  }

  // Keep any manually added entities from previous manifest
  for (const prev of prevManifest?.entities || []) {
    if (!seenIds.has(prev.id)) addOrMerge(prev);
  }

  // Compute global grid bounds
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const expand = (b) => {
    if (!hasValidBBox(b)) return;
    minX = Math.min(minX, b.minX);
    maxX = Math.max(maxX, b.maxX);
    minZ = Math.min(minZ, b.minZ);
    maxZ = Math.max(maxZ, b.maxZ);
  };
  expand(cfgBounds);
  for (const e of entities) expand(e.bbox);
  if (!Number.isFinite(minX)) {
    const w = Math.max(100, parseFloat(String(opts.width || '300')) || 300);
    const d = Math.max(100, parseFloat(String(opts.depth || '300')) || 300);
    const ox = parseFloat(String(opts.originX || '0')) || 0;
    const oz = parseFloat(String(opts.originZ || '0')) || 0;
    minX = ox - w * 0.5; maxX = ox + w * 0.5;
    minZ = oz - d * 0.5; maxZ = oz + d * 0.5;
  }
  const snapDown = (v) => Math.floor(v / stepM) * stepM;
  const snapUp = (v) => Math.ceil(v / stepM) * stepM;
  const grid = {
    minX: snapDown(minX),
    maxX: snapUp(maxX),
    minZ: snapDown(minZ),
    maxZ: snapUp(maxZ),
    stepM,
    cols: Math.max(1, Math.round((snapUp(maxX) - snapDown(minX)) / stepM)),
    rows: Math.max(1, Math.round((snapUp(maxZ) - snapDown(minZ)) / stepM)),
  };

  for (const e of entities) {
    e.gridCells = computeGridCells(e.bbox, grid);
  }

  const manifest = {
    schemaVersion: 'world-manifest/v1',
    workflowVersion: 'v3.4',
    mapId,
    mapName: plan?.meta?.mapName || prevManifest?.mapName || mapId,
    updatedAt: new Date().toISOString(),
    grid,
    entities,
  };

  const svgPath = path.join(mf.specsDir, 'GRID_OVERVIEW.svg');
  if (apply) {
    fs.mkdirSync(mf.specsDir, { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    fs.writeFileSync(svgPath, buildGridSvg(manifest, plan), 'utf8');
  }

  return {
    manifest,
    manifestPath,
    svgPath,
    applied: apply,
    buildingCount: entities.filter((e) => e.kind === 'building').length,
    landscapeCount: entities.filter((e) => e.kind === 'landscape').length,
  };
}

function inspectBreakdownCard(cardPath) {
  if (!cardPath || !fs.existsSync(cardPath)) {
    return { exists: false, sec1Filled: false, reviewerSigned: false, hasFail: false, allVerdictsPass: false, hasCompareRef: false };
  }
  const txt = fs.readFileSync(cardPath, 'utf8');
  const [sec1 = '', sec2 = ''] = txt.split(/^##\s+二、/m);
  const sec1Filled = !/<待填[^>]*>/.test(sec1.replace(/^>[^\n]*/gm, ''));
  const rev = sec2.match(/独立评审员\*{0,2}\s*[：:]\s*([^\r\n]+)/);
  const reviewerSigned = !!(rev && rev[1].trim() && !/<待填/.test(rev[1]));
  let hasFail = false;
  let passCount = 0;
  const keys = ['南立面', '北立面', '东立面', '西立面', '屋顶与紧邻景观'];
  for (const key of keys) {
    const line = sec2.split(/\r?\n/).find((ln) => ln.includes(`| **${key}`) || ln.includes(`| ${key}`));
    const verdict = line ? (line.split('|').map((s) => s.trim()).filter(Boolean)[3] || '') : '';
    if (/FAIL/i.test(verdict)) hasFail = true;
    else if (/(PASS|L3待补拍)/i.test(verdict)) passCount++;
  }
  const needsCompare = /L1实拍|L1/i.test(sec1.replace(/证据等级\s*\([^)]*\)/g, ''));
  const hasCompareRef = !needsCompare || /_compare\.png|compare_[^\s|]*\.png/i.test(sec2);
  return {
    exists: true,
    sec1Filled,
    reviewerSigned,
    hasFail,
    allVerdictsPass: passCount === keys.length && !hasFail,
    hasCompareRef,
  };
}

function inspectEntityCode(ent, mf, validateBlueprintFn) {
  const res = {
    fileExists: false,
    hasTodo: false,
    facadesFound: 0,
    facadesSubstantive: 0,
    usesBlueprint: false,
    blueprintValid: false,
    isWhitebox3A: false,
    hasGlassTag: false,
    substantiveGeometry: false,
  };

  // Check declarative blueprint file if configured or present by convention
  const bpCandidates = [
    ent.blueprintFile ? path.resolve(mf.dir, ent.blueprintFile) : null,
    path.join(mf.specsDir, 'blueprints', `${ent.id}.blueprint.json`),
  ].filter(Boolean);
  const bpAbs = bpCandidates.find((p) => fs.existsSync(p));
  if (bpAbs && validateBlueprintFn) {
    try {
      const bpData = JSON.parse(fs.readFileSync(bpAbs, 'utf8'));
      const vr = validateBlueprintFn(bpData);
      res.usesBlueprint = true;
      res.blueprintValid = vr.valid;
      res.isWhitebox3A = bpData.draftStage === 'whitebox_3a';
      if (vr.valid) {
        res.fileExists = true;
        if (res.isWhitebox3A) {
          // Honest Stage 3A whitebox: massing only, NOT refined facades!
          res.facadesFound = 0;
          res.facadesSubstantive = 0;
          res.hasGlassTag = false;
          res.substantiveGeometry = true;
          return res;
        }
        res.facadesFound = 6;
        res.facadesSubstantive = 6;
        res.hasGlassTag = true;
        res.substantiveGeometry = true;
        return res;
      }
    } catch {
      res.usesBlueprint = true;
      res.blueprintValid = false;
    }
  }

  // Check owner JS file (zone shard or monolithic starter-buildings / starter-surroundings)
  const ownerCandidates = [
    ent.ownerFile ? path.resolve(mf.dir, ent.ownerFile) : null,
    path.join(mf.zonesDir, `${mf.id}-${ent.id}.js`),
    ent.kind === 'building' ? mf.buildingsPath : mf.surroundingsPath,
  ].filter(Boolean);
  const ownerAbs = ownerCandidates.find((p) => fs.existsSync(p));
  if (!ownerAbs) return res;

  res.fileExists = true;
  const src = fs.readFileSync(ownerAbs, 'utf8');
  const isZoneShard = ownerAbs.startsWith(mf.zonesDir);
  res.hasTodo = /\/\/\s*TODO\(/.test(src);
  res.hasGlassTag = /_isWindowGlass|createArchPalette|buildBuildingFromBlueprint|addRecessedBayWall|addArchedBayWall/.test(src);

  if (ent.kind === 'building' && isZoneShard) {
    for (const fn of REQUIRED_FACADE_FNS) {
      if (src.includes(fn)) {
        res.facadesFound++;
        const body = extractFunctionBody(src, fn);
        if (isFacadeBodySubstantive(body)) res.facadesSubstantive++;
      }
    }
    res.substantiveGeometry = res.facadesSubstantive > 0;
  } else if (ent.kind === 'building') {
    // Monolithic map file (e.g. starter-buildings.js)
    const hasArchKit = /createArchKitBuilder|buildBuildingFromBlueprint|addRecessedBayWall|addArchedBayWall/.test(src);
    const hasMass = /new\s+THREE\.Mesh|addBox|addPlinthBand/.test(src);
    res.substantiveGeometry = hasArchKit || hasMass;
    res.facadesFound = hasArchKit ? 6 : (hasMass ? 2 : 0);
    res.facadesSubstantive = hasArchKit && !res.hasTodo ? 6 : (hasMass ? 2 : 0);
  } else {
    // Landscape entity (ENV / water / lawn / road / deck)
    const hasLand = /new\s+THREE\.Mesh|createPrefabKitBuilder|buildWater|buildComplexLawn|addRoad|buildRoundedCorner|createCozyTrees|placeFormalFlowerBed|CAMPUS_HEDGE_MAT/.test(src);
    res.substantiveGeometry = hasLand && !res.hasTodo;
    res.facadesFound = hasLand ? 1 : 0;
    res.facadesSubstantive = res.substantiveGeometry ? 1 : 0;
  }
  return res;
}

export async function computeWorldStatus(opts = {}) {
  const mapId = String(opts.map || opts.campus || 'starter-template').trim().toLowerCase();
  const writeMd = opts.writeMd !== false;
  const mf = resolveMapFiles(mapId);
  const manifestPath = path.join(mf.specsDir, 'world_manifest.json');

  let manifest = null;
  if (fs.existsSync(manifestPath)) {
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { manifest = null; }
  }
  if (!manifest) {
    const scanned = await scanGrid({ map: mapId, apply: false });
    manifest = scanned.manifest;
  }

  let validateBlueprintFn = null;
  const bpSchemaPath = path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'blueprint-schema.js');
  if (fs.existsSync(bpSchemaPath)) {
    try {
      const m = await import(pathToFileURL(bpSchemaPath).href);
      validateBlueprintFn = m.validateBuildingBlueprint || null;
    } catch { /* ignore */ }
  }

  const gateReportPath = path.join(mf.specsDir, 'last_gate_report.json');
  const gateReport = fs.existsSync(gateReportPath)
    ? (() => { try { return JSON.parse(fs.readFileSync(gateReportPath, 'utf8')); } catch { return null; } })()
    : null;
  const gateLogicPass = gateReport?.logicPass === true || (gateReport?.pass === true && gateReport?.failedCount === 0);
  const gateFlickerPass = gateReport?.flickerPass === true;

  const rows = [];
  for (const ent of manifest.entities || []) {
    const bboxOk = hasValidBBox(ent.bbox);
    const code = inspectEntityCode(ent, mf, validateBlueprintFn);
    const cardPath = path.join(mf.specsDir, `${ent.id}_breakdown.md`);
    const card = inspectBreakdownCard(cardPath);

    let stageCode = 'S0';
    let stageLabel = 'S0 待建';
    let pct = 0;
    let detailCol = '未动工';
    let reviewCol = '未审';
    let nextStep = '执行 scan-grid 冻结坐标';

    if (bboxOk) {
      stageCode = 'S1';
      stageLabel = 'S1 网格冻结';
      pct = 20;
      detailCol = ent.kind === 'building' ? '0/6 立面' : '边界已冻结';
      nextStep = ent.kind === 'building' ? '建白模或填蓝图 JSON' : '铺设地坪/水岸/路网骨架';
    }

    if (code.fileExists && (code.substantiveGeometry || code.hasTodo)) {
      if (ent.kind === 'building') {
        if (code.usesBlueprint && code.isWhitebox3A) {
          detailCol = '3A 纯白模 (待绑实拍)';
          stageCode = 'S2';
          stageLabel = 'S2 3A白模';
          pct = 40;
          nextStep = '绑定实拍照片 (evidenceRef) 并升级 refined 精雕';
        } else {
          detailCol = code.usesBlueprint
            ? (code.blueprintValid ? '蓝图 6/6 ✅' : '蓝图待修 ❌')
            : `${code.facadesSubstantive}/6 立面${code.hasTodo ? ' (含TODO)' : ''}`;
          if (code.facadesSubstantive === 6 && !code.hasTodo && (!card.exists || card.sec1Filled)) {
            stageCode = 'S3';
            stageLabel = 'S3 精雕成型';
            pct = 70;
            nextStep = '跑 fast-gate / check 验收门禁';
          } else if (code.substantiveGeometry) {
            stageCode = 'S2';
            stageLabel = code.facadesSubstantive >= 3 ? 'S2 精雕中' : 'S2 白模骨架';
            pct = Math.min(65, 40 + Math.round((code.facadesSubstantive / 6) * 25));
            nextStep = code.hasTodo
              ? '清零 TODO 并补齐 6 立面实体'
              : (card.exists && !card.sec1Filled ? '填完拆解卡第一部分' : `补齐剩余 ${6 - code.facadesSubstantive} 个立面子区块`);
          }
        }
      } else {
        detailCol = code.substantiveGeometry ? '景观已成型 ✅' : '骨架/TODO 🚧';
        if (code.substantiveGeometry) {
          stageCode = 'S3';
          stageLabel = 'S3 景观成型';
          pct = 70;
          nextStep = '跑 fast-gate / check 验收门禁';
        } else {
          stageCode = 'S2';
          stageLabel = 'S2 骨架中';
          pct = 40;
          nextStep = '补齐道路/水体/绿化标准件';
        }
      }
    }

    // Gate pass elevates S3 -> S4 (85%)
    const gateCol = gateReport
      ? `${gateLogicPass ? '逻辑✅' : '逻辑❌'} / ${gateFlickerPass ? '治闪✅' : '治闪待测'}`
      : '未跑门禁';
    if (stageCode === 'S3' && gateLogicPass) {
      stageCode = 'S4';
      stageLabel = 'S4 门禁绿灯';
      pct = 85;
      nextStep = ent.tier === 'L1' ? '独立评审 --compare-ref 签字' : '人工复核并标记定稿';
    }

    // Independent review sign-off elevates S4 -> S5 (100%)
    if (card.exists) {
      if (card.hasFail) reviewCol = 'FAIL ❌';
      else if (card.reviewerSigned && card.allVerdictsPass && card.hasCompareRef) reviewCol = 'PASS ✅';
      else if (card.sec1Filled) reviewCol = '待评审';
      else reviewCol = '缺拆解卡';
    } else if (ent.manualSignOff) {
      reviewCol = '人工定稿 ✅';
    } else {
      reviewCol = ent.tier === 'L1' ? '待建拆解卡' : '待复核';
    }

    const reviewPassed = (card.exists && card.reviewerSigned && card.allVerdictsPass && card.hasCompareRef) || !!ent.manualSignOff;
    if ((stageCode === 'S4' || stageCode === 'S3') && reviewPassed && (gateLogicPass || ent.manualSignOff)) {
      stageCode = 'S5';
      stageLabel = 'S5 定稿';
      pct = 100;
      nextStep = '🔒 已定稿锁定';
    }

    const isLocked = Boolean(ent.locked || stageCode === 'S5');
    rows.push({
      id: ent.id,
      name: ent.name,
      kind: ent.kind,
      subtype: ent.subtype,
      tier: ent.tier,
      priority: ent.priority,
      gridCells: (ent.gridCells || []).join(', ') || '—',
      stageCode,
      stageLabel,
      detailCol,
      gateCol,
      reviewCol,
      pct,
      locked: isLocked,
      nextStep: isLocked && stageCode === 'S5' ? '🔒 已锁定，勿动' : nextStep,
    });
  }

  const bRows = rows.filter((r) => r.kind === 'building');
  const lRows = rows.filter((r) => r.kind === 'landscape');
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((s, x) => s + x.pct, 0) / arr.length) : 0);
  const overallPct = avg(rows);
  const buildingPct = avg(bRows);
  const landscapePct = avg(lRows);
  const doneCount = rows.filter((r) => r.pct >= 100).length;
  const nextTarget = rows.find((r) => !r.locked && r.pct < 100 && r.priority === 'P0')
    || rows.find((r) => !r.locked && r.pct < 100)
    || null;

  const mdLines = [
    `# 区域空间建模完成度总表 · \`${mapId}\` (${manifest.mapName || mapId})`,
    '',
    `> **Workflow v3.4 机器实测看板**（禁止 AI 手填虚报百分比；由 \`campus_cli status --map=${mapId}\` 自动扫描网格清单、6 立面/蓝图代码、拆解卡签字与门禁报告实时计算）`,
    `> - **坐标网格**：\`X∈[${manifest.grid?.minX}, ${manifest.grid?.maxX}]m, Z∈[${manifest.grid?.minZ}, ${manifest.grid?.maxZ}]m\`（步长 \`${manifest.grid?.stepM}m\`，\`${manifest.grid?.cols}×${manifest.grid?.rows}\` 格）`,
    `> - **整体进度**：**${overallPct}%**（建筑均进度 **${buildingPct}%** · 景观均进度 **${landscapePct}%** · 定稿 **${doneCount}/${rows.length}**）`,
    `> - **建议下轮焦点**：${nextTarget ? `\`${nextTarget.id}\`（${nextTarget.name} · 当前 ${nextTarget.stageLabel} ${nextTarget.pct}% → ${nextTarget.nextStep}）` : '🎉 全区全部建筑与景观均已定稿锁定！'}`,
    '',
    '| ID | 建筑 / 景观名称 | 类型 | 网格 | 证据级 | 当前阶段 | 细部完备度 | 门禁状态 | 评审签字 | 完成度 | 锁定 / 下一步 |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| \`${r.id}\` | ${r.name} | ${r.kind === 'building' ? '建筑' : '景观'} | ${r.gridCells} | ${r.tier} | \`${r.stageLabel}\` | ${r.detailCol} | ${r.gateCol} | ${r.reviewCol} | **${r.pct}%** | ${r.nextStep} |`),
    `| **全区汇总** | **共 ${rows.length} 项（${bRows.length} 建筑 / ${lRows.length} 景观）** | — | — | — | **${doneCount} 定稿 / ${rows.length - doneCount} 推进中** | 建筑 ${buildingPct}% / 景观 ${landscapePct}% | ${gateReport ? (gateLogicPass ? '全绿 ✅' : '有拦截 ❌') : '待跑门禁'} | ${doneCount}/${rows.length} | **${overallPct}%** | ${nextTarget ? `优先推进 \`${nextTarget.id}\`` : '全部锁定 🔒'} |`,
    '',
    '### 里程碑评分定义（100% 机器可复验）',
    '- `S0 待建 (0%)` → `S1 网格冻结 (20%)` → `S2 白模/精雕中 (40–65%)` → `S3 6立面/蓝图/景观成型 (70%)` → `S4 逻辑/治闪门禁全绿 (85%)` → `S5 独立评审签字定稿 (100% 🔒)`',
    '',
  ];
  const markdown = mdLines.join('\n');
  const statusMdPath = path.join(mf.specsDir, 'WORLD_STATUS.md');

  if (writeMd && fs.existsSync(mf.dir)) {
    fs.mkdirSync(mf.specsDir, { recursive: true });
    fs.writeFileSync(statusMdPath, markdown, 'utf8');
  }

  return {
    mapId,
    overallPct,
    buildingPct,
    landscapePct,
    totalEntities: rows.length,
    buildingCount: bRows.length,
    landscapeCount: lRows.length,
    doneCount,
    nextRecommendedTarget: nextTarget,
    grid: manifest.grid,
    rows,
    statusMdPath,
    markdown,
  };
}
