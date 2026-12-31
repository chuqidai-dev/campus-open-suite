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
  auditCorridorParallelism,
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

  let sitePlanLayers = [];
  const sitePlanCands = [
    path.join(mf.dir, `${mapId}-site-plan.js`),
    path.join(mf.dir, `${mapId === 'starter-template' ? 'starter' : mapId}-site-plan.js`),
  ];
  const sitePlanFile = sitePlanCands.find((p) => fs.existsSync(p));
  if (sitePlanFile) {
    try {
      const spMod = await import(pathToFileURL(sitePlanFile).href);
      const sp = spMod.SITE_PLAN || spMod.default || null;
      const validSurf = new Set(['lawn', 'water', 'asphalt', 'parking', 'sidewalk', 'plaza', 'plaza_brick', 'hedge', 'building_pad']);
      if (sp && Array.isArray(sp.layers)) {
        for (const l of sp.layers) {
          const surf = String(l?.surface || '').toLowerCase();
          if (!validSurf.has(surf) || !Array.isArray(l.pts) || l.pts.length < 2) continue;
          const halfPad = l.kind === 'corridor' ? ((l.width || 2.0) * 0.5 + 0.2) : 0.2;
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (const pt of l.pts) {
            if (!Array.isArray(pt) || pt.length < 2) continue;
            if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
            if (pt[1] < minZ) minZ = pt[1]; if (pt[1] > maxZ) maxZ = pt[1];
          }
          if (!Number.isFinite(minX)) continue;
          const isNarrow = l.kind === 'corridor'
            ? ((l.width || 2.0) <= 4.5)
            : (surf === 'sidewalk' && Math.min(maxX - minX, maxZ - minZ) <= 4.5 && Math.max(maxX - minX, maxZ - minZ) >= 6.0);
          sitePlanLayers.push({ kind: l.kind || 'polygon', surface: surf, width: l.width || 0, pts: l.pts, minX: minX - halfPad, maxX: maxX + halfPad, minZ: minZ - halfPad, maxZ: maxZ + halfPad, isNarrow });
        }
      }
    } catch (err) {
      warnings.push(`SITE_PLAN_LOAD_WARN: ${String(err?.message || err)}`);
    }
  }

  if (!mf.planPath) {
    warnings.push(`NO_PLAN_FILE: maps/${mapId}/ has no *-plan.js CAD source`);
    return { errors, warnings, zoneContracts, plan: null, redlineSpec, carriageways: [], walkways: [], sitePlanLayers };
  }
  const mod = await import(pathToFileURL(mf.planPath).href);
  const plan = Object.values(mod).find((v) => v && typeof v === 'object' && (v.buildings || v.roads || v.waterBodies));
  const validator = typeof mod.validatePlan === 'function' ? mod.validatePlan : null;

  if (!plan) {
    errors.push(`PLAN_EXPORT_MISSING: ${path.relative(REPO_ROOT, mf.planPath)}`);
    return { errors, warnings, zoneContracts, plan: null, redlineSpec, carriageways: [], walkways: [], sitePlanLayers };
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
  // v5.1 Corridor Parallelism & Master-Axis Wedge Audit (warns on 1.5°–9.0° OSM skew between roads, facades & fences)
  if ((plan.roads?.length || 0) > 0 && (bldgList.length > 0 || (plan.campusBoundary?.length || 0) >= 3)) {
    const parRes = auditCorridorParallelism({
      roads: plan.roads || [],
      buildings: bldgList,
      campusBoundary: plan.campusBoundary || plan.redlinePoly || [],
    });
    for (const w of (parRes?.warnings || [])) warnings.push(`${w.code}:${w.id}:${w.detail}`);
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

  const carriageways = [
    ...(Array.isArray(plan.roads) ? plan.roads : []).map((r) => ({ id: r.id || 'road', halfW: (r.width || 6.5) * 0.5, line: r.sampled || r.pts || [] })),
    ...(Array.isArray(plan.internalDrives) ? plan.internalDrives : []).map((d) => ({ id: d.id || 'drive', halfW: (d.width || 4.8) * 0.5, line: d.sampled || d.pts || [] })),
  ];
  const walkways = (Array.isArray(plan.paths) ? plan.paths : [])
    .filter((p) => (p.width || 2.4) <= 4.5)
    .map((p) => ({ id: p.id || 'path', halfW: (p.width || 2.4) * 0.5, line: p.sampled || p.pts || [] }));

  return { errors, warnings, zoneContracts, plan, redlineSpec, carriageways, walkways, sitePlanLayers };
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

async function runGate2BLive(mapId, port, zoneContracts = [], redlineSpec = null, pathAuditCtx = {}) {
  const chrome = await launchHeadlessChrome(1280, 800, 'logic_gate');
  try {
    await chrome.send('Page.navigate', { url: `http://127.0.0.1:${port}${DEV_ENTRY_URL_PATH}?campus=${encodeURIComponent(mapId)}` });
    for (let i = 0; i < 150; i++) {
      const ok = await chrome.ev(`(() => { const b=document.getElementById('boot-loader'); return (!b || b.classList.contains('done') || getComputedStyle(b).opacity==='0') && !!window.__pixelDebug?.scene; })()`);
      if (ok) break;
      await sleep(100);
    }
    await sleep(240);

    const live = await chrome.ev(`((contracts, redline, pCtx) => {
      const dbg = window.__pixelDebug;
      const scene = dbg?.scene;
      if (!scene) return { totalMeshes: 0, instancedMeshes: 0, foliageRecvShadow: 0, zoneOverflow: 0, offCampusDetail: 0, obstacleBlocksPath: 0, duplicateHedge: 0, callCount: 0, issues: [{ level: 'error', code: 'SCENE_NOT_BOOTED' }] };
      scene.updateMatrixWorld(true);
      let totalMeshes = 0, instancedMeshes = 0, foliageRecvShadow = 0, zoneOverflow = 0, offCampusDetail = 0, obstacleBlocksPath = 0, duplicateHedge = 0;
      const issues = [];
      const carriageways = Array.isArray(pCtx?.carriageways) ? pCtx.carriageways : [];
      const walkways = Array.isArray(pCtx?.walkways) ? pCtx.walkways : [];
      const sitePlanLayers = Array.isArray(pCtx?.sitePlanLayers) ? pCtx.sitePlanLayers : [];
      const hedgeBoxOBBs = [];
      const flowerBedOBBs = [];
      const lawnBoxes = [];
      const distPtSegXZ = (px, pz, ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        if (l2 < 1e-9) return Math.hypot(px - ax, pz - az);
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
        return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
      };
      const distPtLine = (px, pz, pts) => {
        let best = Infinity;
        for (let i = 0; i < (pts?.length || 0) - 1; i++) {
          const d = distPtSegXZ(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
          if (d < best) best = d;
        }
        return best;
      };
      const getBoxOBB = (mesh) => {
        const bb = mesh.geometry?.boundingBox;
        if (!bb) return null;
        const e = mesh.matrixWorld.elements;
        const lcx = (bb.min.x + bb.max.x) * 0.5, lcy = (bb.min.y + bb.max.y) * 0.5, lcz = (bb.min.z + bb.max.z) * 0.5;
        const cx = e[0]*lcx + e[4]*lcy + e[8]*lcz + e[12], cz = e[2]*lcx + e[6]*lcy + e[10]*lcz + e[14];
        const sx = Math.hypot(e[0], e[2]) || 1, sz = Math.hypot(e[8], e[10]) || 1;
        return { cx, cz, hw: (bb.max.x - bb.min.x) * 0.5 * sx, hd: (bb.max.z - bb.min.z) * 0.5 * sz, axX: e[0]/sx, axZ: e[2]/sx, azX: e[8]/sz, azZ: e[10]/sz };
      };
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
        if (!obj.visible) return;
        if (Array.isArray(obj.userData?.standardFlowerBeds) && obj.userData.standardFlowerBeds.length > 0) {
          const mw = obj.matrixWorld.elements;
          const sxP = Math.hypot(mw[0], mw[2]) || 1, szP = Math.hypot(mw[8], mw[10]) || 1;
          const pYaw = Math.atan2(mw[2], mw[0]);
          for (let fi = 0; fi < obj.userData.standardFlowerBeds.length; fi++) {
            const fb = obj.userData.standardFlowerBeds[fi];
            const wx = mw[0]*fb.x + mw[8]*fb.z + mw[12], wz = mw[2]*fb.x + mw[10]*fb.z + mw[14];
            const ry = (fb.rotY || 0) + pYaw, cR = Math.cos(ry), sR = Math.sin(ry);
            flowerBedOBBs.push({ name: (obj.name || 'PrefabKit') + '_FlowerBed[' + fi + ']', kind: 'flowerbed', cx: wx, cz: wz, hw: Math.max(0.25, (fb.length || 2) * 0.5 * sxP), hd: Math.max(0.25, (fb.width || 1.2) * 0.5 * szP), axX: cR, axZ: -sR, azX: sR, azZ: cR, minY: 0, maxY: 0.55 });
          }
        }
        if (!obj.isMesh && !obj.isInstancedMesh) return;
        totalMeshes++;
        if (obj.isInstancedMesh) instancedMeshes++;
        const nm = (obj.name || '').toLowerCase();
        const fullNm = (obj.name || '') + ' ' + (obj.parent?.name || '');
        if (/(tree|canopy|leaf|foliage|shrub|hedge|reed|lotus|lily|flower)/.test(nm) && obj.receiveShadow === true) {
          foliageRecvShadow++;
          issues.push({ level: 'error', code: 'FOLIAGE_SELF_SHADOW', name: obj.name });
        }
        if (!obj.isInstancedMesh && obj.geometry) {
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox?.();
          const bb0 = obj.geometry.boundingBox;
          const mats0 = Array.isArray(obj.material) ? obj.material : [obj.material];
          const m0 = mats0[0];
          if (bb0) {
            const wb0 = bb0.clone().applyMatrix4(obj.matrixWorld);
            const h0 = wb0.max.y - wb0.min.y;
            const isLawnM = !!(m0 && (m0.customProgramCacheKey?.()?.includes?.('lawn') || /lawn|meadow|turf/i.test(m0.name || nm)));
            if (isLawnM && h0 < 0.85 && (wb0.max.x - wb0.min.x) * (wb0.max.z - wb0.min.z) > 4) {
              lawnBoxes.push({ minX: wb0.min.x, maxX: wb0.max.x, minZ: wb0.min.z, maxZ: wb0.max.z });
            }
            const isHedgeM = !!(m0 && typeof m0.customProgramCacheKey === 'function' && /hedge/i.test(String(m0.customProgramCacheKey())));
            if (obj.geometry.type === 'BoxGeometry' && !/PrefabKit|FlowerBed|AutoHedges/i.test(fullNm)
              && (isHedgeM || /hedge/i.test(fullNm)) && h0 >= 0.28 && h0 <= 2.3 && wb0.min.y <= 1.2) {
              const obb = getBoxOBB(obj);
              if (obb && Math.min(obb.hw, obb.hd) * 2 <= 2.4 && Math.max(obb.hw, obb.hd) * 2 >= 1.0) {
                hedgeBoxOBBs.push({ name: obj.name || 'HedgeBox', kind: 'hedge', minY: wb0.min.y, maxY: wb0.max.y, ...obb });
              }
            }
          }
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
      // v5.1 Path-blocking flowerbed/hedge gate (HEDGE_OR_BED_ON_ROAD / HEDGE_OR_BED_BLOCKS_WALKWAY) & duplicate parallel hedge gate (DUPLICATE_STACKED_HEDGE)
      const sampleSiteAt = (px, pz) => {
        for (let i = sitePlanLayers.length - 1; i >= 0; i--) {
          const L = sitePlanLayers[i];
          if (px < L.minX || px > L.maxX || pz < L.minZ || pz > L.maxZ) continue;
          if (L.kind === 'corridor') { if (distPtLine(px, pz, L.pts) <= (L.width || 2) * 0.5) return L; }
          else if (L.pts?.length >= 3 && ptInPoly(px, pz, L.pts)) return L;
        }
        return null;
      };
      const inLawnBox = (px, pz) => lawnBoxes.some((l) => px >= l.minX && px <= l.maxX && pz >= l.minZ && pz <= l.maxZ);
      for (const obs of [...hedgeBoxOBBs, ...flowerBedOBBs]) {
        const uIn = Math.max(0.05, obs.hw - Math.min(0.22, obs.hw * 0.45));
        const vIn = Math.max(0.05, obs.hd - Math.min(0.22, obs.hd * 0.45));
        const pts = [
          [obs.cx, obs.cz],
          [obs.cx + obs.axX * uIn, obs.cz + obs.axZ * uIn],
          [obs.cx - obs.axX * uIn, obs.cz - obs.axZ * uIn],
          [obs.cx + obs.azX * vIn, obs.cz + obs.azZ * vIn],
          [obs.cx - obs.azX * vIn, obs.cz - obs.azZ * vIn],
        ];
        let roadHits = 0, centerRoad = false, walkHits = 0, centerWalk = false;
        for (let si = 0; si < pts.length; si++) {
          const [px, pz] = pts[si];
          if (sitePlanLayers.length > 0) {
            const hit = sampleSiteAt(px, pz);
            if (!hit) continue;
            if (hit.surface === 'asphalt' || hit.surface === 'parking') { roadHits++; if (si === 0) centerRoad = true; }
            else if (hit.surface === 'sidewalk' && hit.isNarrow) { walkHits++; if (si === 0) centerWalk = true; }
            else if (hit.surface === 'plaza' && (obs.kind === 'hedge' || Math.max(obs.hw, obs.hd) * 2 >= 2.2)) {
              const xFlank = sampleSiteAt(px - 2.35, pz)?.surface === 'lawn' && sampleSiteAt(px + 2.35, pz)?.surface === 'lawn';
              const zFlank = sampleSiteAt(px, pz - 2.35)?.surface === 'lawn' && sampleSiteAt(px, pz + 2.35)?.surface === 'lawn';
              if (xFlank || zFlank) { walkHits++; if (si === 0) centerWalk = true; }
            }
          } else if (!inLawnBox(px, pz)) {
            if (carriageways.some((cw) => cw.line.length >= 2 && distPtLine(px, pz, cw.line) < cw.halfW - 0.28)) {
              roadHits++; if (si === 0) centerRoad = true;
            } else if (walkways.some((wk) => wk.line.length >= 2 && distPtLine(px, pz, wk.line) <= wk.halfW - 0.22)) {
              walkHits++; if (si === 0) centerWalk = true;
            }
          }
        }
        const onRoad = sitePlanLayers.length > 0
          ? (roadHits >= 2 || (centerRoad && Math.min(obs.hw, obs.hd) >= 0.35))
          : (roadHits >= 3 || (centerRoad && roadHits >= 2));
        if (onRoad) {
          obstacleBlocksPath++;
          issues.push({ level: 'error', code: 'HEDGE_OR_BED_ON_ROAD', name: obs.name });
        } else if (walkHits >= 2 && (centerWalk || walkHits >= 3)) {
          obstacleBlocksPath++;
          issues.push({ level: 'error', code: 'HEDGE_OR_BED_BLOCKS_WALKWAY', name: obs.name });
        }
      }
      const normHedges = hedgeBoxOBBs
        .map((h) => {
          const alongX = h.hw >= h.hd;
          const halfL = alongX ? h.hw : h.hd, halfW = alongX ? h.hd : h.hw;
          return { ...h, halfL, halfW, dirX: alongX ? h.axX : h.azX, dirZ: alongX ? h.axZ : h.azZ, perpX: alongX ? h.azX : h.axX, perpZ: alongX ? h.azZ : h.axZ };
        })
        .filter((h) => h.halfL >= 1.2 && h.halfL / Math.max(0.05, h.halfW) >= 1.8);
      for (let i = 0; i < normHedges.length; i++) {
        for (let j = i + 1; j < normHedges.length; j++) {
          const a = normHedges[i], b = normHedges[j];
          if (Math.abs(a.minY - b.minY) >= 0.45 || Math.abs(a.maxY - b.maxY) >= 0.30) continue;
          if (Math.abs(a.dirX * b.dirX + a.dirZ * b.dirZ) < 0.94) continue;
          const dx = b.cx - a.cx, dz = b.cz - a.cz;
          const dLong = dx * a.dirX + dz * a.dirZ, dPerp = dx * a.perpX + dz * a.perpZ;
          const overlapLong = Math.min(a.halfL, dLong + b.halfL) - Math.max(-a.halfL, dLong - b.halfL);
          const perpGap = Math.abs(dPerp) - (a.halfW + b.halfW);
          if (overlapLong >= 3.0 && perpGap < 0.50) {
            duplicateHedge++;
            issues.push({ level: 'error', code: 'DUPLICATE_STACKED_HEDGE', name: a.name + ' x ' + b.name });
          }
        }
      }

      const callCount = dbg.renderer?.info?.render?.calls ?? 0;
      return { totalMeshes, instancedMeshes, foliageRecvShadow, zoneOverflow, offCampusDetail, obstacleBlocksPath, duplicateHedge, callCount, issues };
    })(${JSON.stringify(zoneContracts)}, ${JSON.stringify(redlineSpec)}, ${JSON.stringify(pathAuditCtx)})`);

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
        const g2b = await runGate2BLive(cid, srv.port, g2a.zoneContracts, g2a.redlineSpec, {
          carriageways: g2a.carriageways || [],
          walkways: g2a.walkways || [],
          sitePlanLayers: g2a.sitePlanLayers || [],
        });
        const liveErrs = (g2b.issues || []).filter((x) => x.level === 'error').length + (g2b.consoleErrors?.length || 0);
        hardErrors += liveErrs;
        console.log(`  [2B Live 3D] meshes=${g2b.totalMeshes} (instanced=${g2b.instancedMeshes}), drawCalls=${g2b.callCount}, foliageShadowErr=${g2b.foliageRecvShadow}, zoneOverflow=${g2b.zoneOverflow}, offCampusDetail=${g2b.offCampusDetail || 0}, obsBlocksPath=${g2b.obstacleBlocksPath || 0}, dupHedge=${g2b.duplicateHedge || 0}, consoleErr=${g2b.consoleErrors?.length || 0}`);
        report.push(`- **Gate 2B Live 3D**: meshes=${g2b.totalMeshes}, instanced=${g2b.instancedMeshes}, drawCalls=${g2b.callCount}, zoneOverflow=${g2b.zoneOverflow}, offCampusDetail=${g2b.offCampusDetail || 0}, obsBlocksPath=${g2b.obstacleBlocksPath || 0}, dupHedge=${g2b.duplicateHedge || 0}, consoleErrors=${g2b.consoleErrors?.length || 0}`);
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
