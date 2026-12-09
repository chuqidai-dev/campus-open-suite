#!/usr/bin/env node
/**
 * Stage 4 — Cross-Platform Visual Inspection, Auto 4-Facade Shooting & Side-by-Side Compare Tool (v3.3)
 *
 * Features:
 *   - `--zone=<id>`: Auto-computes South / North / East / West + 90° Top shots from single-source `specs/zone_contracts.json`
 *   - `--compare-ref=<imgPath>` / `--compare-refs="south=p1,west=p2"`: Uncropped `[REAL REF | 3D RENDER]` side-by-side critique plates
 *   - `--no-occlusion` (default ON with `--no-hud` or `--zone`): Disables building X-Ray fadeout during exterior facade shots
 *   - `--audit-top` / `--audit-4d` / `--contact-sheet` / `--print-spec-only`
 *   - Uses `chrome_lock.mjs` via `_env.mjs` for collision-free headless Chrome execution
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEV_ENTRY_URL_PATH,
  resolveMapFiles,
  loadZoneContracts,
  ensureDevServer,
  launchHeadlessChrome,
  sleep,
} from './_env.mjs';

const argv = process.argv.slice(2);
const getArg = (prefix, def = '') => {
  const hit = argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : def;
};
const campusId = getArg('--campus=', 'starter-template').toLowerCase();
const outDir = path.resolve(getArg('--out=', path.join(os.tmpdir(), 'campus-suite-shots')));
const preferredPort = parseInt(getArg('--port=', '8123'), 10) || 8123;
const settleMs = Math.max(0, parseInt(getArg('--wait=', '160'), 10) || 160);
const [W, H] = getArg('--size=', '1280x800').split('x').map((n) => parseInt(n, 10) || 800);
const hideHud = argv.includes('--no-hud');
const isolated = argv.includes('--isolated');
const auditTop = argv.includes('--audit-top');
const audit4d = argv.includes('--audit-4d');
const auditSeams = argv.includes('--audit-seams');
const makeSheet = argv.includes('--contact-sheet') || auditSeams;
const zoneArg = getArg('--zone=', '');
const zoneHeightArg = parseFloat(getArg('--zone-height=', '14')) || 14;
const compareRefGlobal = getArg('--compare-ref=', '');
const compareRefsMapArg = getArg('--compare-refs=', '');
const printSpecOnly = argv.includes('--print-spec-only');
const noOcclusion = argv.includes('--no-occlusion') || ((hideHud || !!zoneArg) && !argv.includes('--keep-occlusion'));
const specFile = getArg('--spec-file=', '');
const specJson = specFile ? fs.readFileSync(specFile, 'utf8') : getArg('--spec=', '');

function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function guessMime(fp) {
  const ext = path.extname(String(fp || '')).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function buildZoneFacadeShots(cid, zid, rawCompareMap = '', estH = 14) {
  const mf = resolveMapFiles(cid);
  const loaded = loadZoneContracts(cid);
  if (!loaded.sources.length) {
    console.error(`ZONE_CONTRACTS_NOT_FOUND: ${mf.contractsPath} (or specs/zones/*.contract.json)`);
    return [];
  }
  const contract = loaded.zoneContracts.find((c) => String(c.id || '').toLowerCase() === zid.toLowerCase());
  if (!contract) {
    console.error(`ZONE_ID_NOT_FOUND: "${zid}" in ${loaded.sources.join(', ')}`);
    return [];
  }
  if (!Number.isFinite(contract.minX) || !Number.isFinite(contract.maxX) || !Number.isFinite(contract.minZ) || !Number.isFinite(contract.maxZ)) {
    console.error(`ZONE_CONTRACT_BOUNDS_NULL: "${zid}" bounds must be frozen in specs/zone_contracts.json`);
    return [];
  }
  const refByFace = {};
  for (const item of (Array.isArray(contract.compareRefs) ? contract.compareRefs : [])) {
    if (item && item.face && item.path) refByFace[String(item.face).toLowerCase()] = item.path;
  }
  if (rawCompareMap) {
    for (const pair of rawCompareMap.split(',').map((s) => s.trim()).filter(Boolean)) {
      const eq = pair.indexOf('=');
      if (eq > 0) refByFace[pair.slice(0, eq).trim().toLowerCase()] = pair.slice(eq + 1).trim();
    }
  }
  const cx = +((contract.minX + contract.maxX) * 0.5).toFixed(2);
  const cz = +((contract.minZ + contract.maxZ) * 0.5).toFixed(2);
  const w = Math.max(10, contract.maxX - contract.minX);
  const d = Math.max(10, contract.maxZ - contract.minZ);
  const maxSpan = Math.max(w, d);
  const baseY = Number.isFinite(contract.elevationBase) ? contract.elevationBase : 0.24;
  const distSN = Math.max(22, Math.round(Math.max(w * 0.72, d * 0.52 + 14)));
  const distEW = Math.max(22, Math.round(Math.max(d * 0.72, w * 0.52 + 14)));
  const camY = Math.max(7.5, +(estH * 0.65 + maxSpan * 0.08).toFixed(1));
  const orthoZoom = Math.max(0.24, Math.min(1.6, +(85 / Math.max(32, maxSpan)).toFixed(2)));
  const base = { campus: cid, y: baseY, yaw: 0, viewMode: 'free' };

  return [
    { file: `zone_${zid}_01_south.png`, dim: '南立面', time: 'day', compareRef: refByFace.south, st: { ...base, x: cx, z: +(contract.maxZ - d * 0.15).toFixed(2), projection: 'persp', camOff: [0, camY, distSN] } },
    { file: `zone_${zid}_02_north.png`, dim: '北立面', time: 'day', compareRef: refByFace.north, st: { ...base, x: cx, z: +(contract.minZ + d * 0.15).toFixed(2), projection: 'persp', camOff: [0, camY, -distSN] } },
    { file: `zone_${zid}_03_east.png`, dim: '东立面', time: 'day', compareRef: refByFace.east, st: { ...base, x: +(contract.maxX - w * 0.15).toFixed(2), z: cz, projection: 'persp', camOff: [distEW, camY, 0] } },
    { file: `zone_${zid}_04_west.png`, dim: '西立面', time: 'day', compareRef: refByFace.west, st: { ...base, x: +(contract.minX + w * 0.15).toFixed(2), z: cz, projection: 'persp', camOff: [-distEW, camY, 0] } },
    { file: `zone_${zid}_05_top90.png`, dim: 'D1·顶视', time: 'day', compareRef: refByFace.top || refByFace.roof, st: { ...base, x: cx, z: cz, projection: 'ortho', orthoZoom, camOff: [0, 220, 0.5] } },
  ];
}

async function buildSeamAuditShots(cid) {
  const mf = resolveMapFiles(cid);
  const hotspots = [];
  const ovLockPath = path.join(mf.specsDir, 'site_overlay_lock.json');
  if (fs.existsSync(ovLockPath)) {
    try {
      const ov = JSON.parse(fs.readFileSync(ovLockPath, 'utf8'));
      if (Array.isArray(ov.seamHotspots)) hotspots.push(...ov.seamHotspots);
    } catch {}
  }
  if (!hotspots.length && fs.existsSync(path.join(mf.specsDir, 'site-plan.svg'))) {
    try {
      const { parseSvgToSitePlan, rasterizeSitePlan, extractSiteSeamHotspots } = await import(
        pathToFileURL(path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../world-kits/src/campus-site-compiler.js')).href
      );
      const svgText = fs.readFileSync(path.join(mf.specsDir, 'site-plan.svg'), 'utf8');
      const compiled = rasterizeSitePlan(parseSvgToSitePlan(svgText, { id: cid, cellSize: 0.25 }));
      hotspots.push(...extractSiteSeamHotspots(compiled, 6));
    } catch {}
  }
  if (!hotspots.length && mf.planPath && fs.existsSync(mf.planPath)) {
    try {
      const pm = await import(pathToFileURL(mf.planPath).href);
      const pl = Object.values(pm).find((v) => v && typeof v === 'object' && (Array.isArray(v.roundedCorners) || Array.isArray(v.roads)));
      if (pl) {
        for (const rc of (pl.roundedCorners || []).slice(0, 3)) {
          hotspots.push({ x: rc.x, z: rc.z, label: `Corner_${rc.id || 'rc'}` });
        }
        for (const cw of (pl.crosswalks || []).slice(0, 2)) {
          hotspots.push({ x: cw.cx, z: cw.cz, label: `Crosswalk_${cw.id || 'cw'}` });
        }
        for (const dk of (pl.decks || []).slice(0, 1)) {
          hotspots.push({ x: dk.cx, z: dk.cz, label: `Deck_${dk.id || 'dk'}` });
        }
      }
    } catch {}
  }
  const base = { campus: cid, y: 0.14, yaw: 0, viewMode: 'free', projection: 'persp' };
  const offsets = [
    [-7.5, 9.5, 7.5],
    [7.5, 9.5, 7.5],
    [-7.0, 9.0, -7.5],
    [7.0, 9.5, -7.5],
    [-8.0, 9.0, 6.5],
    [6.5, 9.5, 8.0],
  ];
  return hotspots.slice(0, 6).map((h, i) => ({
    file: `seam_${String(i + 1).padStart(2, '0')}_${String(h.label || 'hotspot').replace(/[^A-Za-z0-9_-]/g, '')}.png`,
    dim: `12m·${h.label || 'Seam'}`,
    time: 'day',
    st: { ...base, x: +(h.x || 0), z: +(h.z || 0), camOff: offsets[i % offsets.length] },
  }));
}

async function buildAutoShots(cid) {
  if (auditSeams) {
    const seamShots = await buildSeamAuditShots(cid);
    if (seamShots.length) return seamShots;
  }
  const mf = resolveMapFiles(cid);
  let bounds = { minX: -90, maxX: 90, minZ: -90, maxZ: 90 };
  let spawn = { x: 0, z: 74 };
  if (mf.configPath) {
    try {
      const cfg = await import(pathToFileURL(mf.configPath).href);
      const b = Object.values(cfg).find((v) => v && Number.isFinite(v.minX) && Number.isFinite(v.maxX));
      if (b) bounds = b;
      const sp = Object.values(cfg).find((v) => v && Number.isFinite(v.x) && Number.isFinite(v.z) && !Number.isFinite(v.minX));
      if (sp) spawn = sp;
    } catch {}
  }
  const cx = +((bounds.minX + bounds.maxX) * 0.5).toFixed(1);
  const cz = +((bounds.minZ + bounds.maxZ) * 0.5).toFixed(1);
  const span = Math.max(80, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const orthoZoom = Math.max(0.24, Math.min(0.95, +(105 / span).toFixed(2)));
  const d = Math.round(span * 0.44);
  const y = Math.round(span * 0.30);
  const base = { campus: cid, y: 0.2, yaw: 0, viewMode: 'free' };

  if (auditTop) {
    return [
      { file: 'top_01_ortho90.png', dim: 'D1·顶视', time: 'day', st: { ...base, x: cx, z: cz, projection: 'ortho', orthoZoom, camOff: [0, 220, 0.5] } },
      { file: 'top_02_bird_sw.png', dim: 'D4·鸟瞰', time: 'day', st: { ...base, x: cx, z: cz, projection: 'persp', camOff: [-d, y, d] } },
      { file: 'top_03_bird_ne.png', dim: 'D4·鸟瞰', time: 'day', st: { ...base, x: cx, z: cz, projection: 'persp', camOff: [d, y, -d] } },
    ];
  }
  if (audit4d) {
    const hero = { ...base, x: cx, z: cz, projection: 'persp', camOff: [-d * 0.72, y, d * 0.82] };
    return [
      { file: 'd1_01_top90.png', dim: 'D1·顶视', time: 'day', st: { ...base, x: cx, z: cz, projection: 'ortho', orthoZoom, camOff: [0, 220, 0.5] } },
      { file: 'd2_01_joint_center.png', dim: 'D2·显微', time: 'day', st: { ...base, x: cx, z: cz + 12, projection: 'persp', camOff: [14, 15, 16] } },
      { file: 'd3_01_eye_entry.png', dim: 'D3·人视', time: 'day', st: { ...base, x: spawn.x, z: spawn.z, projection: 'persp', camOff: [0, 2.4, 15] } },
      { file: 'd4_01_day.png', dim: 'D4·日景', time: 'day', st: hero },
      { file: 'd4_02_sunset.png', dim: 'D4·黄昏', time: 'sunset', st: hero },
      { file: 'd4_03_night.png', dim: 'D4·夜景', time: 'night', st: hero },
    ];
  }
  return [
    { file: 'smoke_hero.png', dim: 'D4·总览', time: 'day', st: { ...base, x: cx, z: cz, projection: 'persp', camOff: [-d * 0.72, y, d * 0.82] } },
  ];
}

async function renderContactSheet(send, items, title, outPath) {
  const cols = items.length <= 4 ? Math.min(2, items.length) : 3;
  const rows = Math.ceil(items.length / cols);
  const tileW = 420, tileH = 262, barH = 34, gap = 14, pad = 20, headH = 48;
  const sheetW = pad * 2 + cols * tileW + (cols - 1) * gap;
  const sheetH = pad * 2 + headH + rows * (tileH + barH) + (rows - 1) * gap;
  const cards = items.map((it, i) => `
    <div class="card">
      <div class="bar"><span class="b">${escapeHtml(it.dim || 'SHOT')}</span><span class="f">#${String(i + 1).padStart(2, '0')} ${escapeHtml(it.file)}</span></div>
      <img src="data:image/png;base64,${it.b64}" />
    </div>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:${sheetW}px;height:${sheetH}px;background:#0f172a;color:#f8fafc;font-family:"Segoe UI","Microsoft YaHei",sans-serif;padding:${pad}px;overflow:hidden}
    .hdr{height:${headH - 8}px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #334155}
    .grid{display:grid;grid-template-columns:repeat(${cols},${tileW}px);gap:${gap}px}
    .card{background:#1e293b;border:1px solid #334155;border-radius:8px;overflow:hidden}
    .bar{height:${barH}px;padding:0 8px;display:flex;align-items:center;gap:6px;font-size:12px}
    .b{background:#2563eb;color:#fff;padding:2px 6px;border-radius:4px;font-weight:700;font-size:11px}
    .card img{display:block;width:${tileW}px;height:${tileH}px;object-fit:cover}
  </style></head><body><div class="hdr"><h1>${escapeHtml(title)}</h1><span>${items.length} views · Workflow v3.3</span></div><div class="grid">${cards}</div></body></html>`;
  const ft = await send('Page.getFrameTree');
  await send('Emulation.setDeviceMetricsOverride', { width: sheetW, height: sheetH, deviceScaleFactor: 1, mobile: false });
  await send('Page.setDocumentContent', { frameId: ft.frameTree.frame.id, html });
  await sleep(160);
  const ss = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: sheetW, height: sheetH, scale: 1 } });
  fs.writeFileSync(outPath, Buffer.from(ss.data, 'base64'));
  console.log('SAVED_CONTACT_SHEET:', outPath);
}

async function renderSideBySide(send, { refPath, renderB64, shotFile, dim, outPath }) {
  if (!refPath || !fs.existsSync(refPath)) return;
  const refB64 = fs.readFileSync(refPath).toString('base64');
  const plateW = 1680, plateH = 770;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:${plateW}px;height:${plateH}px;background:#0b1220;color:#f8fafc;font-family:"Segoe UI","Microsoft YaHei",sans-serif;padding:18px 22px;display:flex;flex-direction:column;gap:12px}
    .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #334155;padding-bottom:8px}
    .panes{display:grid;grid-template-columns:1fr 1fr;gap:16px;flex:1;min-height:0}
    .pane{background:#111c30;border:1px solid #334155;border-radius:10px;display:flex;flex-direction:column;overflow:hidden}
    .pbar{height:36px;padding:0 12px;display:flex;align-items:center;justify-content:space-between;background:#1e293b;font-size:13px}
    .imgbox{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#050911;padding:8px}
    .imgbox img{max-width:100%;max-height:100%;object-fit:contain}
  </style></head><body>
    <div class="hdr"><h2>v3.3 Author-vs-Reviewer Critique — ${escapeHtml(shotFile)} [${escapeHtml(dim)}]</h2><span>5-Dim Objective Review Plate</span></div>
    <div class="panes">
      <div class="pane"><div class="pbar"><b>REAL REF</b><span>${escapeHtml(path.basename(refPath))}</span></div><div class="imgbox"><img src="data:${guessMime(refPath)};base64,${refB64}"/></div></div>
      <div class="pane"><div class="pbar"><b>3D RENDER</b><span>${escapeHtml(shotFile)}</span></div><div class="imgbox"><img src="data:image/png;base64,${renderB64}"/></div></div>
    </div></body></html>`;
  const ft = await send('Page.getFrameTree');
  await send('Emulation.setDeviceMetricsOverride', { width: plateW, height: plateH, deviceScaleFactor: 1, mobile: false });
  await send('Page.setDocumentContent', { frameId: ft.frameTree.frame.id, html });
  await sleep(160);
  const ss = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: plateW, height: plateH, scale: 1 } });
  fs.writeFileSync(outPath, Buffer.from(ss.data, 'base64'));
  console.log('SAVED_COMPARE:', outPath);
}

const shots = specJson
  ? JSON.parse(specJson)
  : (zoneArg ? buildZoneFacadeShots(campusId, zoneArg, compareRefsMapArg, zoneHeightArg) : await buildAutoShots(campusId));

if (!shots.length) {
  console.error('NO_VALID_SHOTS');
  process.exit(1);
}
if (printSpecOnly) {
  console.log(JSON.stringify({ campus: campusId, zone: zoneArg || null, noOcclusion, shots }, null, 2));
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
const srv = await ensureDevServer(preferredPort, isolated);
const chrome = await launchHeadlessChrome(W, H, 'verify_shot');
const t0 = Date.now();
try {
  await chrome.send('Page.navigate', { url: `http://127.0.0.1:${srv.port}${DEV_ENTRY_URL_PATH}?campus=${encodeURIComponent(campusId)}` });
  for (let i = 0; i < 150; i++) {
    const ok = await chrome.ev(`(() => { const b=document.getElementById('boot-loader'); return (!b || b.classList.contains('done') || getComputedStyle(b).opacity==='0') && !!window.__campusPersist; })()`);
    if (ok) break;
    await sleep(100);
  }
  await chrome.ev(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  if (noOcclusion) await chrome.ev(`window.__disableBuildingOcclusion = true;`);
  if (hideHud) {
    await chrome.ev(`(() => {
      document.querySelectorAll('#hud,#hud-dock,#demo-panel,#activity-drawer,.hud-panel,[data-hud]').forEach(el => { el.style.display = 'none'; });
      const pl = window.__pixelDebug?.player;
      if (pl?.group) pl.group.visible = false;
      if (pl?.root) pl.root.visible = false;
    })()`);
  }

  const sheetItems = [];
  const compareQueue = [];
  for (const s of shots) {
    if (s.time) await chrome.ev(`window.__pixelDebug?.setTime?.(${JSON.stringify(s.time)})`);
    if (s.st) await chrome.ev(`window.__campusPersist.restore(${JSON.stringify({ campus: campusId, ...s.st })})`);
    await chrome.ev(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    if (settleMs > 0) await sleep(settleMs);
    const ss = await chrome.send('Page.captureScreenshot', { format: 'png' });
    const outFile = path.join(outDir, s.file);
    fs.writeFileSync(outFile, Buffer.from(ss.data, 'base64'));
    console.log('SAVED:', outFile);
    if (makeSheet) sheetItems.push({ file: s.file, dim: s.dim || '', b64: ss.data });
    const refPath = s.compareRef || (shots.length === 1 ? compareRefGlobal : '');
    if (refPath) {
      const base = path.basename(s.file, path.extname(s.file));
      compareQueue.push({ refPath, renderB64: ss.data, shotFile: s.file, dim: s.dim || '', outPath: path.join(outDir, `${base}_compare.png`) });
    }
  }
  for (const cmp of compareQueue) await renderSideBySide(chrome.send, cmp);
  if (makeSheet && sheetItems.length >= 2) {
    await renderContactSheet(chrome.send, sheetItems, `${campusId} · ${zoneArg ? `Zone ${zoneArg}` : 'Visual Sweep'}`, path.join(outDir, 'contact_sheet.png'));
  }
  console.log(`SERVER: ${srv.tag}, SHOTS: ${shots.length}, ERRORS: ${chrome.consoleErrors.length}`, chrome.consoleErrors, `MS: ${Date.now() - t0}`);
  if (chrome.consoleErrors.length > 0) process.exitCode = 1;
} finally {
  await chrome.close();
  srv.stop();
}
