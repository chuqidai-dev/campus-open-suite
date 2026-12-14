#!/usr/bin/env node
/**
 * Gate 2 — Universal Open-Source CAD, Single-Source Zone Contracts & Live 3D Logic Gate (v3.3)
 *
 * Covers:
 *   - Gate 2A: Static CAD topology, organic curves, elevation stack, single-source `specs/zone_contracts.json`
 *   - Gate 2B: Live 3D WebGL scene audit (foliage shadows, buried glass, zone contract bounds, console errors)
 *   - Gate 2C: Open-source IP & brand hygiene
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  REPO_ROOT,
  DEV_ENTRY_URL_PATH,
  listAvailableMaps,
  resolveMapFiles,
  loadZoneContracts,
  ensureDevServer,
  launchHeadlessChrome,
  sleep,
} from './_env.mjs';
import {
  auditPolylineSmoothness,
  auditIntersectionRoundedCorners,
  auditRoadNetworkLogic,
  auditPathsVsFacilities,
  auditBridgeDryLandOverhang,
  auditBenchesAlignment,
  auditDoorsAndPlazaOverlap,
} from './spatial_logic_rules.mjs';

const argv = process.argv.slice(2);
const getArg = (prefix, def = '') => {
  const hit = argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : def;
};
const campusArg = getArg('--campus=', 'starter-template').toLowerCase();
const outDir = path.resolve(getArg('--out=', path.join(os.tmpdir(), 'campus-suite-logic-gate')));
const preferredPort = parseInt(getArg('--port=', '8123'), 10) || 8123;
const staticOnly = argv.includes('--static-only');
const detailPlan = argv.includes('--detail-plan');
const strict = argv.includes('--strict');

const mapIds = campusArg === 'all'
  ? listAvailableMaps()
  : campusArg.split(',').map((s) => s.trim()).filter(Boolean);

async function runGate2AStatic(mapId) {
  const mf = resolveMapFiles(mapId);
  const errors = [];
  const warnings = [];
  let zoneContracts = [];

  // Auto-load single-source specs/zone_contracts.json + per-zone specs/zones/*.contract.json
  const loaded = loadZoneContracts(mapId);
  zoneContracts = loaded.zoneContracts;
  for (const e of loaded.errors) errors.push(e);

  const redlinePath = path.join(mf.specsDir || path.join(mf.dir, 'specs'), 'redline.json');
  let redlineSpec = null;
  if (fs.existsSync(redlinePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(redlinePath, 'utf8'));
      if (Array.isArray(parsed?.redlinePoly) && parsed.redlinePoly.length >= 3) redlineSpec = parsed;
    } catch (err) {
      errors.push(`REDLINE_JSON_ERR: ${String(err?.message || err)}`);
    }
  }

  if (!mf.planPath) {
    warnings.push(`NO_PLAN_FILE: maps/${mapId}/ has no *-plan.js CAD source`);
    return { errors, warnings, zoneContracts, plan: null, redlineSpec };
  }
  const mod = await import(pathToFileURL(mf.planPath).href);
  const plan = Object.values(mod).find((v) => v && typeof v === 'object' && (v.buildings || v.roads || v.waterBodies));
  const validator = typeof mod.validatePlan === 'function' ? mod.validatePlan : null;

  if (!plan) {
    errors.push(`PLAN_EXPORT_MISSING: ${path.relative(REPO_ROOT, mf.planPath)}`);
    return { errors, warnings, zoneContracts, plan: null, redlineSpec };
  }
  if (!redlineSpec) {
    const poly = plan.redlinePoly || mod.CAMPUS_REDLINE_POLY || null;
    if (Array.isArray(poly) && poly.length >= 3) {
      redlineSpec = {
        campus: mapId,
        redlinePoly: poly,
        offCampusExclZones: Array.isArray(plan.offCampusExclZones) ? plan.offCampusExclZones : [],
        buildingBufferM: 3.5,
        foliageBufferM: 6.0,
        sandboxMaxAbsX: 880,
      };
    }
  }
  if (validator) {
    const res = validator(plan);
    for (const e of (res.errors || [])) errors.push(e);
    for (const w of (res.warnings || [])) warnings.push(w);
  }

  // Merge plan.zoneContracts with specs/zone_contracts.json (specs wins)
  const merged = new Map();
  for (const c of (Array.isArray(plan.zoneContracts) ? plan.zoneContracts : [])) {
    if (c && c.id) merged.set(c.id, c);
  }
  for (const c of zoneContracts) {
    if (c && c.id) merged.set(c.id, { ...(merged.get(c.id) || {}), ...c });
  }
  zoneContracts = [...merged.values()];

  for (const zc of zoneContracts) {
    if (!zc || zc.tier === 'ENV') continue;
    const maxSpan = zc.maxSpanM || (zc.tier === 'L1' ? 180 : 220);
    if (Number.isFinite(zc.minX) && Number.isFinite(zc.maxX) && Number.isFinite(zc.minZ) && Number.isFinite(zc.maxZ)) {
      const span = Math.max(zc.maxX - zc.minX, zc.maxZ - zc.minZ);
      if (span > maxSpan) warnings.push(`ZONE_SHARD_TOO_COARSE_WARN: ${zc.id}(${zc.tier}) span=${span.toFixed(0)}m > ${maxSpan}m`);
    }
  }

  const stack = plan.meta?.elevationStack;
  if (stack) {
    const groundKeys = ['asphalt', 'sidewalk', 'lawn', 'plaza', 'curbTop'].filter((k) => Number.isFinite(stack[k]));
    for (let i = 1; i < groundKeys.length; i++) {
      const prev = groundKeys[i - 1], cur = groundKeys[i];
      const diffMm = Math.round((stack[cur] - stack[prev]) * 1000);
      if (diffMm < 20) {
        errors.push(`ELEVATION_STACK_TOO_CLOSE: ${prev}(${stack[prev]}) -> ${cur}(${stack[cur]}) diff=${diffMm}mm < 20mm`);
      }
    }
  }

  if (Array.isArray(plan.paths)) {
    const smoothRes = auditPolylineSmoothness(plan.paths.map((p) => ({ id: p.id, pts: p.pts || [] })));
    for (const f of (smoothRes?.warnings || [])) warnings.push(typeof f === 'string' ? f : JSON.stringify(f));
  }
  const isWhitebox3A = plan.meta?.draftStage === 'whitebox_3a'
    || String(plan.meta?.sourceDesignPlan || '').includes('import-osm');
  if (Array.isArray(plan.roads) && plan.roads.length >= 2) {
    const rcRes = auditIntersectionRoundedCorners({
      roads: plan.roads,
      internalDrives: plan.internalDrives || [],
      roundedCorners: plan.roundedCorners || [],
    });
    for (const e of (rcRes?.errors || [])) {
      const msg = typeof e === 'string' ? e : (e.code || JSON.stringify(e));
      if (isWhitebox3A) warnings.push(msg);
      else errors.push(msg);
    }
    for (const w of (rcRes?.warnings || [])) warnings.push(typeof w === 'string' ? w : (w.code || JSON.stringify(w)));
  }

  // v4.1 Spatial topology hard gates (half-dead-ends, sports facility overlaps, dry-land bridge overhang, bench tangent alignment, door access & circle-plaza collisions)
  const bldgList = Array.isArray(plan.buildings) ? plan.buildings : [];
  const waterPolys = (Array.isArray(plan.waterBodies) ? plan.waterBodies : [])
    .map((wb) => wb?.sampled || wb?.pts || wb?.poly)
    .filter((p) => Array.isArray(p) && p.length >= 3);
  if ((plan.paths?.length || 0) > 0 && ((plan.plazas?.length || 0) > 0 || (plan.roads?.length || 0) > 0)) {
    const netRes = auditRoadNetworkLogic({
      roads: plan.roads || [],
      internalDrives: plan.internalDrives || [],
      paths: plan.paths || [],
      bridges: plan.bridges || [],
      buildings: bldgList,
      plazas: plan.plazas || [],
      stoneTerraces: plan.stoneTerraces || [],
      waterPolys,
    });
    for (const e of (netRes?.errors || [])) {
      const isHard = !isWhitebox3A && (
        e.code === 'PATH_HALF_DEAD_END' || e.code === 'PATH_OVERSHOOTS_ASPHALT'
        || e.code === 'PATH_DEAD_END_INTO_WATER' || e.code === 'PATH_ENDS_AT_BLANK_WALL'
      );
      if (isHard) errors.push(`${e.code}:${e.id}:${e.detail}`);
      else warnings.push(`${e.code}:${e.id}:${e.detail}`);
    }
  }
  const facilities = plan.sportsFacilities || plan.clearances?.sportsFacilities || [];
  if (facilities.length > 0) {
    const facRes = auditPathsVsFacilities({
      paths: plan.paths || [],
      internalDrives: plan.internalDrives || [],
      roads: plan.roads || [],
      facilities,
    });
    for (const e of (facRes?.errors || [])) errors.push(`${e.code}:${e.id}:${e.detail}`);
  }
  if ((plan.bridges?.length || 0) > 0 && waterPolys.length > 0) {
    const brRes = auditBridgeDryLandOverhang({
      bridges: plan.bridges,
      waterPolys,
      islandPolys: plan.islandPolys || [],
    });
    for (const e of (brRes?.errors || [])) errors.push(`${e.code}:${e.id}:${e.detail}`);
  }
  if (Array.isArray(plan.benches) && plan.benches.length > 0) {
    const bnRes = auditBenchesAlignment({
      benches: plan.benches,
      paths: plan.paths || [],
      roads: plan.roads || [],
      plazas: plan.plazas || [],
    });
    for (const e of (bnRes?.errors || [])) errors.push(`${e.code}:${e.id}:${e.detail}`);
  }
  if (bldgList.some((b) => Array.isArray(b.doors) && b.doors.length > 0) || (plan.plazas?.length || 0) > 0) {
    const dpRes = auditDoorsAndPlazaOverlap({
      buildings: bldgList,
      plazas: plan.plazas || [],
      bridges: plan.bridges || [],
      paths: plan.paths || [],
      roads: plan.roads || [],
      internalDrives: plan.internalDrives || [],
    });
    for (const e of (dpRes?.errors || [])) errors.push(`${e.code}:${e.id}:${e.detail}`);
  }

  for (const dk of (plan.decks || [])) {
    let linked = false;
    for (const pth of (plan.paths || [])) {
      for (const pt of (pth.pts || [])) {
        if (Math.hypot(pt[0] - dk.cx, pt[1] - dk.cz) <= Math.max(dk.w, dk.d) + 3.5) linked = true;
      }
    }
    if (!linked) warnings.push(`DISCONNECTED_WATERFRONT_DECK: ${dk.id} at (${dk.cx}, ${dk.cz})`);
  }

  return { errors, warnings, zoneContracts, plan, redlineSpec };
}

function runGate2CIP(mapId) {
  const mf = resolveMapFiles(mapId);
  const issues = [];
  if (!fs.existsSync(mf.dir)) return issues;
  for (const f of fs.readdirSync(mf.dir)) {
    if (!f.endsWith('.js')) continue;
    const content = fs.readFileSync(path.join(mf.dir, f), 'utf8');
    if (/(?:school-logo|university-emblem|calligraphy-sign)\.(?:png|jpg|webp)/i.test(content)) {
      issues.push({ level: 'error', code: 'IP_BRAND_TEXTURE', file: f, msg: 'Unlicensed brand/calligraphy texture reference detected' });
    }
  }
  return issues;
}

async function runGate2BLive(mapId, port, zoneContracts = [], redlineSpec = null) {
  const chrome = await launchHeadlessChrome(1280, 800, 'logic_gate');
  try {
    await chrome.send('Page.navigate', { url: `http://127.0.0.1:${port}${DEV_ENTRY_URL_PATH}?campus=${encodeURIComponent(mapId)}` });
    for (let i = 0; i < 150; i++) {
      const ok = await chrome.ev(`(() => { const b=document.getElementById('boot-loader'); return (!b || b.classList.contains('done') || getComputedStyle(b).opacity==='0') && !!window.__pixelDebug?.scene; })()`);
      if (ok) break;
      await sleep(100);
    }
    await sleep(240);

    const live = await chrome.ev(`((contracts, redline) => {
      const dbg = window.__pixelDebug;
      const scene = dbg?.scene;
      if (!scene) return { totalMeshes: 0, instancedMeshes: 0, foliageRecvShadow: 0, zoneOverflow: 0, offCampusDetail: 0, callCount: 0, issues: [{ level: 'error', code: 'SCENE_NOT_BOOTED' }] };
      scene.updateMatrixWorld(true);
      let totalMeshes = 0, instancedMeshes = 0, foliageRecvShadow = 0, zoneOverflow = 0, offCampusDetail = 0;
      const issues = [];
      const hasRedline = !!(redline && Array.isArray(redline.redlinePoly) && redline.redlinePoly.length >= 3);
      const rPoly = hasRedline ? redline.redlinePoly : null;
      const exclZones = hasRedline && Array.isArray(redline.offCampusExclZones) ? redline.offCampusExclZones : [];
      const bldgBuf = Number.isFinite(redline?.buildingBufferM) ? redline.buildingBufferM : 3.5;
      const folBuf = Number.isFinite(redline?.foliageBufferM) ? redline.foliageBufferM : 6.0;
      const ptInPoly = (px, pz, poly) => {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
          if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi)) inside = !inside;
        }
        return inside;
      };
      const distPoly = (px, pz, poly) => {
        let best = Infinity;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
          let t = l2 > 1e-12 ? ((px - a[0]) * dx + (pz - a[1]) * dz) / l2 : 0;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const d = Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
          if (d < best) best = d;
        }
        return best;
      };
      const skipOffRe = /ghibli|sky|snow|player|npc|pedestrian|shadow|outline|marker|decal|cursor|citybackdrop|backdrop|overpass|bridge|road|asphalt|curb|sidewalk|crosswalk|median|divider|apron|lamp|pole|signal|sign|fence|wall|rail|gate/i;
      scene.traverse((obj) => {
        if (!obj.visible || (!obj.isMesh && !obj.isInstancedMesh)) return;
        totalMeshes++;
        if (obj.isInstancedMesh) instancedMeshes++;
        const nm = (obj.name || '').toLowerCase();
        if (/(tree|canopy|leaf|foliage|shrub|hedge|reed|lotus|lily|flower)/.test(nm) && obj.receiveShadow === true) {
          foliageRecvShadow++;
          issues.push({ level: 'error', code: 'FOLIAGE_SELF_SHADOW', name: obj.name });
        }
        if (hasRedline && obj.geometry && !skipOffRe.test((obj.name || '') + ' ' + (obj.parent?.name || ''))) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const hasGlass = mats.some((m) => m && (m.userData?._isWindowGlass || m.userData?._isSkylightGlass));
          const hasTex = mats.some((m) => m && m.map && !m.userData?._watercolorFoliage);
          const isLawn = mats.some((m) => m && (m.customProgramCacheKey?.()?.includes?.('lawn') || /lawn|meadow|turf/i.test(m.name || '')));
          const isFol = /(cozytree|tree|canopy|shrub|hedge|pine|cedar|foliage)/.test(nm) && !/lawn|ground|pad|bed|soil|curb|pit|wall/.test(nm);
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox?.();
          const bb = obj.geometry.boundingBox;
          if (bb && !obj.isInstancedMesh) {
            const wb = bb.clone().applyMatrix4(obj.matrixWorld);
            const cx = (wb.min.x + wb.max.x) * 0.5, cz = (wb.min.z + wb.max.z) * 0.5;
            const sy = wb.max.y - wb.min.y, spanXZ = Math.max(wb.max.x - wb.min.x, wb.max.z - wb.min.z);
            const ez = exclZones.find((z) => cx > z.minX + 0.4 && cx < z.maxX - 0.4 && cz > z.minZ + 0.4 && cz < z.maxZ - 0.4);
            const inside = ptInPoly(cx, cz, rPoly);
            const dist = inside ? 0 : distPoly(cx, cz, rPoly);
            if ((ez || (!inside && dist > bldgBuf)) && !isFol && !isLawn && (hasGlass || (hasTex && sy >= 2.2 && spanXZ <= 120))) {
              offCampusDetail++;
              issues.push({ level: 'error', code: 'OFF_CAMPUS_DETAIL_VIOLATION', name: obj.name || '(unnamed)' });
            } else if (!inside && dist > folBuf && ((isLawn && spanXZ >= 4 && spanXZ <= 220) || (isFol && sy >= 0.5))) {
              offCampusDetail++;
              issues.push({ level: 'error', code: 'OFF_CAMPUS_DETAIL_VIOLATION', name: obj.name || '(unnamed)' });
            }
          }
        }
      });
      for (const c of (contracts || [])) {
        if (!c || c.tier === 'ENV' || !Number.isFinite(c.minX)) continue;
        const grp = scene.getObjectByName(c.groupName);
        if (!grp) continue;
        const box = new window.__THREE_BOX3_HELPER ? null : null;
        void box;
        const margin = Number.isFinite(c.margin) ? c.margin : 1.5;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        grp.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          o.geometry.computeBoundingBox?.();
          if (!o.geometry.boundingBox) return;
          const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
          if (bb.min.x < minX) minX = bb.min.x;
          if (bb.max.x > maxX) maxX = bb.max.x;
          if (bb.min.z < minZ) minZ = bb.min.z;
          if (bb.max.z > maxZ) maxZ = bb.max.z;
        });
        if (Number.isFinite(minX) && (minX < c.minX - margin || maxX > c.maxX + margin || minZ < c.minZ - margin || maxZ > c.maxZ + margin)) {
          zoneOverflow++;
          issues.push({ level: 'error', code: 'ZONE_CONTRACT_OUT_OF_BOUNDS', name: c.groupName });
        }
      }
      const callCount = dbg.renderer?.info?.render?.calls ?? 0;
      return { totalMeshes, instancedMeshes, foliageRecvShadow, zoneOverflow, offCampusDetail, callCount, issues };
    })(${JSON.stringify(zoneContracts)}, ${JSON.stringify(redlineSpec)})`);

    return { ...live, consoleErrors: chrome.consoleErrors };
  } finally {
    await chrome.close();
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  let hardErrors = 0;
  const report = ['# Gate 2 — Spatial & Architectural Logic Report (v3.3)', ''];
  report.push('> Anti-Hallucination Notice: All-green logic gates prove the zero-hard-BUG floor only; L1 visual fidelity requires Author-vs-Reviewer `--compare-ref` review sign-off!');
  report.push('');

  let srv = null;
  if (!staticOnly) {
    srv = await ensureDevServer(preferredPort, false);
  }
  try {
    for (const cid of mapIds) {
      console.log(`\n=== [LOGIC GATE v3.3: ${cid}] ===`);
      const g2a = await runGate2AStatic(cid);
      const g2c = runGate2CIP(cid);
      const cErrs = g2c.filter((x) => x.level === 'error').length;
      hardErrors += g2a.errors.length + cErrs + (strict ? g2a.warnings.length : 0);

      console.log(`  [2A Static CAD] errors=${g2a.errors.length}, warnings=${g2a.warnings.length}, zoneContracts=${g2a.zoneContracts.length} | [2C IP Hygiene] issues=${g2c.length}`);
      for (const e of g2a.errors) console.error('    [ERR]', e);
      for (const w of g2a.warnings) console.warn('    [WARN]', w);

      report.push(`## Map: \`${cid}\``);
      report.push(`- **Gate 2A Static CAD**: ${g2a.errors.length} errors, ${g2a.warnings.length} warnings, ${g2a.zoneContracts.length} zone contracts`);
      report.push(`- **Gate 2C IP Compliance**: ${g2c.length} issues`);

      if (!staticOnly && srv) {
        const g2b = await runGate2BLive(cid, srv.port, g2a.zoneContracts, g2a.redlineSpec);
        const liveErrs = (g2b.issues || []).filter((x) => x.level === 'error').length + (g2b.consoleErrors?.length || 0);
        hardErrors += liveErrs;
        console.log(`  [2B Live 3D] meshes=${g2b.totalMeshes} (instanced=${g2b.instancedMeshes}), drawCalls=${g2b.callCount}, foliageShadowErr=${g2b.foliageRecvShadow}, zoneOverflow=${g2b.zoneOverflow}, offCampusDetail=${g2b.offCampusDetail || 0}, consoleErr=${g2b.consoleErrors?.length || 0}`);
        report.push(`- **Gate 2B Live 3D**: meshes=${g2b.totalMeshes}, instanced=${g2b.instancedMeshes}, drawCalls=${g2b.callCount}, zoneOverflow=${g2b.zoneOverflow}, offCampusDetail=${g2b.offCampusDetail || 0}, consoleErrors=${g2b.consoleErrors?.length || 0}`);
      }

      if (detailPlan) {
        report.push('');
        report.push('### 4-Redline & 12-Dimension Detailing Checklist');
        report.push('- [ ] Redline 1 (10m×10m Blankness): Modular paving dividers & vertical micro-scenes present');
        report.push('- [ ] Redline 2 (Carriers): Hardscape trees use `placeTreePit`; flowerbeds reuse `placeFormalFlowerBed`');
        report.push('- [ ] Redline 3 (Continuity): Rounded corners with `fillCornerPocket: true`, zero dead-end drives/crosswalks');
        report.push('- [ ] Redline 4 (Hierarchy & Seams): Sidewalk contrast < core plaza; clean edging with zero corner shards');
      }
      report.push('');
    }
  } finally {
    if (srv) srv.stop();
  }

  const reportPath = path.join(outDir, 'LOGIC_GATE_REPORT.md');
  fs.writeFileSync(reportPath, report.join('\n'), 'utf8');
  console.log(`\nLOGIC_GATE_DONE | hardErrors=${hardErrors} | REPORT=${reportPath}`);
  process.exit(hardErrors === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('LOGIC_GATE_ERR:', err?.message || err);
  process.exit(1);
});
