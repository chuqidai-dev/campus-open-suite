#!/usr/bin/env node
/**
 * Gate 2B-XRay — Real 3D Scene Road Topology & 0.125m Sub-Meter Curb/Paving Micro-XRay (v4.2)
 *
 * Scans the live rendered Three.js scene (immune to InstancedMesh / multi-material merges):
 *   1) 1.0m coarse Z-buffer pass: detects curbs/hedges slicing open asphalt roads (`3D_CURB_BLOCKS_ROAD`, `3D_HEDGE_BLOCKS_ROAD`).
 *   2) 0.125m sub-meter sparse micro-XRay pass around all curbs & roads:
 *      - `3D_CURB_HORN_IN_ASPHALT`: stray curb horn protruding into open asphalt
 *      - `3D_CURB_BREAK_OR_STEP_GAP`: missing curb seam / trapped bare grass sliver between asphalt & sidewalk
 *      - `3D_PAVING_PROTRUDES_PAST_CURB`: rectangular paving/sidewalk corner protruding past rounded curb into asphalt
 *
 * Usage:
 *   node packages/workflow-tools/src/road_xray_gate.mjs --campus=<id|all> [--zone-box=x0,z0,x1,z1] [--out=<dir>]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEV_ENTRY_URL_PATH, listAvailableMaps, ensureDevServer, launchHeadlessChrome, sleep } from './_env.mjs';

const argv = process.argv.slice(2);
const getArg = (prefix, def = '') => {
  const hit = argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : def;
};
const campusArg = getArg('--campus=', 'starter-template').toLowerCase();
const outDir = path.resolve(getArg('--out=', path.join(os.tmpdir(), 'campus-suite-road-xray')));
const preferredPort = parseInt(getArg('--port=', '8123'), 10) || 8123;
const zoneBoxArg = getArg('--zone-box=', '');

let zoneBox = null;
if (zoneBoxArg) {
  const nums = zoneBoxArg.split(',').map((s) => Number(s.trim()));
  if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
    zoneBox = { minX: Math.min(nums[0], nums[2]), minZ: Math.min(nums[1], nums[3]), maxX: Math.max(nums[0], nums[2]), maxZ: Math.max(nums[1], nums[3]) };
  }
}

const mapIds = campusArg === 'all'
  ? listAvailableMaps()
  : campusArg.split(',').map((s) => s.trim()).filter(Boolean);

const SCENE_MICRO_XRAY_FN = `(function auditSceneMicroXRay(zoneBox) {
  const dbg = window.__pixelDebug;
  if (!dbg || !dbg.scene) return { error: 'NO_DEBUG_SCENE' };
  const t0 = performance.now();
  const scene = dbg.scene;
  const campus = dbg.campus || {};
  scene.updateMatrixWorld(true);

  const bounds = campus.bounds || { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };
  const CELL = 1.0;
  const minX = Math.floor(bounds.minX) - 2;
  const maxX = Math.ceil(bounds.maxX) + 2;
  const minZ = Math.floor(bounds.minZ) - 2;
  const maxZ = Math.ceil(bounds.maxZ) + 2;
  const GW = Math.max(16, Math.ceil((maxX - minX) / CELL));
  const GH = Math.max(16, Math.ceil((maxZ - minZ) / CELL));
  const N = GW * GH;

  const topClass = new Uint8Array(N);
  const topY = new Float32Array(N);
  topY.fill(-999);
  const hasAsphalt = new Uint8Array(N);
  const hasBldg = new Uint8Array(N);

  const toGX = (wx) => Math.floor((wx - minX) / CELL);
  const toGZ = (wz) => Math.floor((wz - minZ) / CELL);

  const ignoreObjRe = /ghibli|sky|cloud|snow|player|npc|pedestrian|shadow|outline|marker|decal|ring|cursor|highlight|bike|scooter|car|vehicle|tree|canopy|leaf|leaves|trunk|foliage|lamp|light|bench|trash|bin|sign|flag|pole|bollard|fence|net|hoop|goal|marking|zebra|crosswalk|dash|stripe|arrow|BasePlate|OutsideGround|Backdrop|WaterBed/i;
  const isIgnored = (obj) => {
    let p = obj;
    while (p) {
      if (!p.visible) return true;
      if (ignoreObjRe.test(p.name || '')) return true;
      p = p.parent;
    }
    return false;
  };

  const getMatColor = (mat) => {
    let r = 255, g = 255, b = 255;
    if (mat?.color?.getHex) {
      const hex = mat.color.getHex();
      r = (hex >> 16) & 255; g = (hex >> 8) & 255; b = hex & 255;
    }
    const tex = mat?.map;
    if (tex?.isDataTexture && tex.image?.data?.length >= 4) {
      const d = tex.image.data;
      const step = Math.max(4, Math.floor(d.length / (128 * 4)) * 4);
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (let i = 0; i < d.length; i += step) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; cnt++; }
      if (cnt > 0) { r = (r * sr) / (cnt * 255); g = (g * sg) / (cnt * 255); b = (b * sb) / (cnt * 255); }
    }
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    const sat = maxC > 1 ? (maxC - minC) / maxC : 0;
    return { r, g, b, luma, sat };
  };

  // Class IDs: 0=VOID/GRASS, 1=ASPHALT, 2=WALK/PLAZA, 3=LAWN, 4=BLDG, 5=WATER, 6=CURB, 7=HEDGE
  const classifyMat = (obj, mat) => {
    if (!mat) return 0;
    if (mat.userData?._isOffCampusGray) return 0;
    const oName = (obj.name || '') + ' ' + (obj.parent?.name || '') + ' ' + (mat.name || '');
    if (mat.userData?._isWindowGlass || mat.userData?._isSkylightGlass || /glass|window/i.test(oName)) return 4;
    if (mat.transparent && mat.opacity < 0.35 && !/water|pond|lake|canal|river/i.test(oName)) return 0;
    if (obj.userData?.isWater || /water|pond|lake|canal|river|pool/i.test(oName) || mat.isShaderMaterial) return 5;
    if (/hedge|shrub|bush/i.test(oName)) return 7;
    const c = getMatColor(mat);
    const isStdCurb = !mat.map && Math.abs(c.r - 194) <= 3 && Math.abs(c.g - 193) <= 3 && Math.abs(c.b - 186) <= 3;
    if (mat.userData?._isCurb || /curb|kerb/i.test(oName) || isStdCurb) return 6;
    if (/lawn|meadow|grass|turf/i.test(oName) || (c.g > c.r + 12 && c.g > c.b + 14)) return 3;
    if (mat.userData?._sharedSitePaving) return 2;
    if (/asphalt|road|carriageway|parking/i.test(oName)) return 1;
    if (c.luma >= 0.06 && c.luma <= 0.42 && c.sat <= 0.30 && c.g <= c.r + 12 && c.b <= c.r + 32) return 1;
    if (/sidewalk|walk|path|plaza|pave|brick|granite|stone|terrace|deck|bridge|court/i.test(oName)) return 2;
    if (c.luma >= 0.42 && c.luma <= 0.94 && c.sat <= 0.32) return 2;
    return 0;
  };

  for (const col of (campus.colliders || [])) {
    if (!col || !Number.isFinite(col.minX)) continue;
    const w = col.maxX - col.minX, d = col.maxZ - col.minZ;
    if (w < 2.2 || d < 2.2 || w > 260 || d > 260) continue;
    const gx0 = Math.max(0, toGX(col.minX)), gx1 = Math.min(GW - 1, toGX(col.maxX));
    const gz0 = Math.max(0, toGZ(col.minZ)), gz1 = Math.min(GH - 1, toGZ(col.maxZ));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) hasBldg[gz * GW + gx] = 1;
    }
  }

  const microCurbTris = [];
  const microGroundTris = [];
  let siteMinX = Infinity, siteMaxX = -Infinity, siteMinZ = Infinity, siteMaxZ = -Infinity;

  const rasterCoarse = (x0, z0, x1, z1, x2, z2, yVal, cls) => {
    const gx0 = Math.max(0, Math.floor((Math.min(x0, x1, x2) - minX) / CELL));
    const gx1 = Math.min(GW - 1, Math.floor((Math.max(x0, x1, x2) - minX) / CELL));
    const gz0 = Math.max(0, Math.floor((Math.min(z0, z1, z2) - minZ) / CELL));
    const gz1 = Math.min(GH - 1, Math.floor((Math.max(z0, z1, z2) - minZ) / CELL));
    if (gx0 > gx1 || gz0 > gz1) return;
    const area2 = (x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0);
    if (Math.abs(area2) < 1e-4) return;
    const inv = 1 / area2;
    for (let gz = gz0; gz <= gz1; gz++) {
      const pz = minZ + (gz + 0.5) * CELL;
      const row = gz * GW;
      for (let gx = gx0; gx <= gx1; gx++) {
        const px = minX + (gx + 0.5) * CELL;
        const w0 = ((x1 - px) * (z2 - pz) - (z1 - pz) * (x2 - px)) * inv;
        if (w0 < -0.02) continue;
        const w1 = ((x2 - px) * (z0 - pz) - (z2 - pz) * (x0 - px)) * inv;
        if (w1 < -0.02 || w0 + w1 > 1.02) continue;
        const idx = row + gx;
        if (cls === 4) { hasBldg[idx] = 1; continue; }
        if (cls === 1) hasAsphalt[idx] = 1;
        if (yVal >= topY[idx] - 0.004) {
          topY[idx] = yVal;
          topClass[idx] = cls;
        }
      }
    }
  };

  const srgb255 = (lin) => Math.max(0, Math.min(255, Math.round((lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(Math.max(0, lin), 1 / 2.4) - 0.055) * 255)));

  scene.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || isIgnored(obj)) return;
    const geo = obj.geometry;
    const pos = geo?.attributes?.position;
    if (!pos) return;
    const colAttr = geo.attributes.color;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isBatched = /^BatchedCell/i.test(obj.name || '') || (!!colAttr && mats.some((mm) => mm?.vertexColors));
    const groups = (geo.groups && geo.groups.length)
      ? geo.groups
      : [{ start: 0, count: geo.index ? geo.index.count : pos.count, materialIndex: 0 }];
    const idxAttr = geo.index;
    const m = obj.matrixWorld.elements;

    for (const grp of groups) {
      const mat = mats[grp.materialIndex] || mats[0];
      const baseCls = classifyMat(obj, mat);
      if (baseCls === 0 && !colAttr) continue;
      const end = grp.start + grp.count;
      for (let i = grp.start; i + 2 < end; i += 3) {
        const i0 = idxAttr ? idxAttr.getX(i) : i;
        const i1 = idxAttr ? idxAttr.getX(i + 1) : i + 1;
        const i2 = idxAttr ? idxAttr.getX(i + 2) : i + 2;
        const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
        const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
        const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);
        const wy0 = m[1]*x0 + m[5]*y0 + m[9]*z0 + m[13];
        const wy1 = m[1]*x1 + m[5]*y1 + m[9]*z1 + m[13];
        const wy2 = m[1]*x2 + m[5]*y2 + m[9]*z2 + m[13];
        const yAvg = (wy0 + wy1 + wy2) / 3;
        if (yAvg < -0.8 || yAvg > 6.0) continue;
        // Skip vertical side walls (only horizontal top surfaces)
        if (Math.max(wy0, wy1, wy2) - Math.min(wy0, wy1, wy2) > 0.25 && baseCls !== 4 && baseCls !== 7) continue;
        const wx0 = m[0]*x0 + m[4]*y0 + m[8]*z0 + m[12];
        const wz0 = m[2]*x0 + m[6]*y0 + m[10]*z0 + m[14];
        const wx1 = m[0]*x1 + m[4]*y1 + m[8]*z1 + m[12];
        const wz1 = m[2]*x1 + m[6]*y1 + m[10]*z1 + m[14];
        const wx2 = m[0]*x2 + m[4]*y2 + m[8]*z2 + m[12];
        const wz2 = m[2]*x2 + m[6]*y2 + m[10]*z2 + m[14];
        let effCls = baseCls;
        if (colAttr && isBatched && yAvg < 0.45) {
          const r = srgb255(colAttr.getX(i0));
          const g = srgb255(colAttr.getY(i0));
          const b = srgb255(colAttr.getZ(i0));
          if (Math.abs(r - 194) <= 6 && Math.abs(g - 193) <= 6 && Math.abs(b - 186) <= 6) {
            effCls = 6; // Decoded CAMPUS_CURB_GRAY_MAT #c2c1ba inside BatchedCell!
          } else if (Math.abs(r - 208) <= 8 && Math.abs(g - 212) <= 8 && Math.abs(b - 218) <= 8) {
            effCls = 0; // Decoded white road marking inside BatchedCell
          } else if (r > 190 && g > 145 && b < 95) {
            effCls = 0; // Decoded yellow road marking inside BatchedCell
          }
        }
        if (effCls === 0) continue;
        const triCls = (yAvg > 1.4 && effCls !== 5) ? 4 : effCls;
        rasterCoarse(wx0, wz0, wx1, wz1, wx2, wz2, yAvg, triCls);
        if (yAvg < 0.45 && (triCls === 1 || triCls === 2 || triCls === 3)) {
          siteMinX = Math.min(siteMinX, wx0, wx1, wx2);
          siteMaxX = Math.max(siteMaxX, wx0, wx1, wx2);
          siteMinZ = Math.min(siteMinZ, wz0, wz1, wz2);
          siteMaxZ = Math.max(siteMaxZ, wz0, wz1, wz2);
        }
        if (yAvg < 0.45) {
          if (triCls === 6) microCurbTris.push([wx0, wz0, wx1, wz1, wx2, wz2, yAvg, 6]);
          else if (triCls === 1 || triCls === 2) microGroundTris.push([wx0, wz0, wx1, wz1, wx2, wz2, yAvg, triCls]);
        }
      }
    }
  });

  const defects = [];
  const inZone = (x, z) => !zoneBox || (x >= zoneBox.minX && x <= zoneBox.maxX && z >= zoneBox.minZ && z <= zoneBox.maxZ);

  // Coarse check: hedge slicing directly over asphalt road
  for (let gz = 2; gz < GH - 2; gz++) {
    for (let gx = 2; gx < GW - 2; gx++) {
      const idx = gz * GW + gx;
      if (topClass[idx] === 7 && hasAsphalt[idx]) {
        const wx = +(minX + (gx + 0.5) * CELL).toFixed(1);
        const wz = +(minZ + (gz + 0.5) * CELL).toFixed(1);
        if (inZone(wx, wz) && !defects.some((d) => d.code === '3D_HEDGE_BLOCKS_ROAD' && Math.hypot(d.x - wx, d.z - wz) < 4)) {
          defects.push({ code: '3D_HEDGE_BLOCKS_ROAD', x: wx, z: wz, detail: 'Hedge mesh sits directly on top of asphalt carriageway.' });
        }
      }
    }
  }

  // 0.125m Sub-Meter Micro-XRay around all curbs
  if (microCurbTris.length > 0) {
    const FCELL = 0.125;
    const TSZ = 32;
    const TSPAN = FCELL * TSZ;
    const activeTiles = new Set();
    const tKey = (tx, tz) => (tx + 2048) * 4096 + (tz + 2048);
    for (const tr of microCurbTris) {
      const tx0 = Math.floor((Math.min(tr[0], tr[2], tr[4]) - 1.5) / TSPAN);
      const tx1 = Math.floor((Math.max(tr[0], tr[2], tr[4]) + 1.5) / TSPAN);
      const tz0 = Math.floor((Math.min(tr[1], tr[3], tr[5]) - 1.5) / TSPAN);
      const tz1 = Math.floor((Math.max(tr[1], tr[3], tr[5]) + 1.5) / TSPAN);
      for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) activeTiles.add(tKey(tx, tz));
    }
    const tileStore = new Map();
    const getTile = (tx, tz) => {
      const k = tKey(tx, tz);
      if (!activeTiles.has(k)) return null;
      let td = tileStore.get(k);
      if (!td) {
        const y = new Float32Array(TSZ * TSZ); y.fill(-99);
        td = { tx, tz, cls: new Uint8Array(TSZ * TSZ), y };
        tileStore.set(k, td);
      }
      return td;
    };
    const rasterFine = (tr) => {
      const [x0, z0, x1, z1, x2, z2, yVal, cls] = tr;
      const area2 = (x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0);
      if (Math.abs(area2) < 1e-6) return;
      const inv = 1 / area2;
      const fx0 = Math.floor(Math.min(x0, x1, x2) / FCELL), fx1 = Math.floor(Math.max(x0, x1, x2) / FCELL);
      const fz0 = Math.floor(Math.min(z0, z1, z2) / FCELL), fz1 = Math.floor(Math.max(z0, z1, z2) / FCELL);
      const tx0 = Math.floor(fx0 / TSZ), tx1 = Math.floor(fx1 / TSZ);
      const tz0 = Math.floor(fz0 / TSZ), tz1 = Math.floor(fz1 / TSZ);
      let any = false;
      for (let tz = tz0; tz <= tz1 && !any; tz++) for (let tx = tx0; tx <= tx1; tx++) if (activeTiles.has(tKey(tx, tz))) { any = true; break; }
      if (!any) return;
      for (let fz = fz0; fz <= fz1; fz++) {
        const pz = (fz + 0.5) * FCELL, tz = Math.floor(fz / TSZ), lz = ((fz % TSZ) + TSZ) % TSZ;
        for (let fx = fx0; fx <= fx1; fx++) {
          const px = (fx + 0.5) * FCELL;
          const w0 = ((x1 - px) * (z2 - pz) - (z1 - pz) * (x2 - px)) * inv;
          if (w0 < -0.01) continue;
          const w1 = ((x2 - px) * (z0 - pz) - (z2 - pz) * (x0 - px)) * inv;
          if (w1 < -0.01 || w0 + w1 > 1.01) continue;
          const td = getTile(Math.floor(fx / TSZ), tz);
          if (!td) continue;
          const idx = lz * TSZ + (((fx % TSZ) + TSZ) % TSZ);
          if (yVal >= td.y[idx] - 0.004) { td.y[idx] = yVal; td.cls[idx] = cls; }
        }
      }
    };
    for (const tr of microGroundTris) rasterFine(tr);
    for (const tr of microCurbTris) rasterFine(tr);

    const fineAt = (fx, fz) => {
      const td = tileStore.get(tKey(Math.floor(fx / TSZ), Math.floor(fz / TSZ)));
      if (!td) return 0;
      return td.cls[(((fz % TSZ) + TSZ) % TSZ) * TSZ + (((fx % TSZ) + TSZ) % TSZ)];
    };

    const limMinX = Number.isFinite(siteMinX) ? Math.max(minX + 3.5, siteMinX + 1.2) : minX + 3.5;
    const limMaxX = Number.isFinite(siteMaxX) ? Math.min(maxX - 3.5, siteMaxX - 1.2) : maxX - 3.5;
    const limMinZ = Number.isFinite(siteMinZ) ? Math.max(minZ + 3.5, siteMinZ + 1.2) : minZ + 3.5;
    const limMaxZ = Number.isFinite(siteMaxZ) ? Math.min(maxZ - 3.5, siteMaxZ - 1.2) : maxZ - 3.5;

    const hornPts = [], breakPts = [], paveOverPts = [];
    for (const td of tileStore.values()) {
      const baseFx = td.tx * TSZ, baseFz = td.tz * TSZ;
      for (let lz = 0; lz < TSZ; lz++) {
        const fz = baseFz + lz, wz = (fz + 0.5) * FCELL;
        if (wz <= limMinZ || wz >= limMaxZ) continue;
        for (let lx = 0; lx < TSZ; lx++) {
          const c0 = td.cls[lz * TSZ + lx];
          if (c0 !== 6 && c0 !== 1 && c0 !== 2) continue;
          const fx = baseFx + lx, wx = (fx + 0.5) * FCELL;
          if (wx <= limMinX || wx >= limMaxX) continue;
          const gx = toGX(wx), gz = toGZ(wz);
          if (gx < 0 || gx >= GW || gz < 0 || gz >= GH || hasBldg[gz * GW + gx] || topClass[gz * GW + gx] === 5) continue;

          if (c0 === 6) {
            let touchesWalk = false;
            for (let dz = -1; dz <= 1 && !touchesWalk; dz++) for (let dx = -1; dx <= 1; dx++) if (fineAt(fx + dx, fz + dz) === 2) { touchesWalk = true; break; }
            if (!touchesWalk) {
              const pairA = (dx, dz) => fineAt(fx + dx, fz + dz) === 1 && fineAt(fx - dx, fz - dz) === 1;
              if (pairA(3, 0) || pairA(0, 3) || pairA(2, 2) || pairA(2, -2) || pairA(4, 0) || pairA(0, 4)) hornPts.push([wx, wz]);
            }
          } else if (c0 === 2) {
            if (td.y[lz * TSZ + lx] > 0.26) continue;
            const ring8 = [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [3, -3], [-3, 3], [-3, -3]];
            let aCnt = 0;
            for (const [rx, rz] of ring8) if (fineAt(fx + rx, fz + rz) === 1) aCnt++;
            if (aCnt >= 5) {
              let hasCurb = false;
              for (let dz = -6; dz <= 6 && !hasCurb; dz += 2) for (let dx = -6; dx <= 6; dx += 2) if (fineAt(fx + dx, fz + dz) === 6) { hasCurb = true; break; }
              if (hasCurb) paveOverPts.push([wx, wz]);
            }
          } else if (c0 === 1) {
            if (td.y[lz * TSZ + lx] > 0.24) continue;
            const touchesBare = fineAt(fx + 1, fz) === 0 || fineAt(fx - 1, fz) === 0 || fineAt(fx, fz + 1) === 0 || fineAt(fx, fz - 1) === 0;
            if (!touchesBare) continue;
            let nearCurb = false, nearWalk = false;
            for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
              const nc = fineAt(fx + dx, fz + dz);
              if (nc === 6) nearCurb = true;
              else if (nc === 2 && Math.abs(dx) <= 2 && Math.abs(dz) <= 2) nearWalk = true;
            }
            let bareTrapped = false;
            if (nearWalk) {
              for (const [ddx, ddz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (fineAt(fx + ddx, fz + ddz) === 0) {
                  for (let s = 2; s <= 4; s++) {
                    const fc = fineAt(fx + ddx * s, fz + ddz * s);
                    if (fc === 2 || fc === 6) { bareTrapped = true; break; }
                  }
                }
                if (bareTrapped) break;
              }
            }
            if (nearCurb && (!nearWalk || bareTrapped)) breakPts.push([wx, wz]);
          }
        }
      }
    }

    const cluster = (pts, rad, minC) => {
      const used = new Uint8Array(pts.length);
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const q = [pts[i]];
        let sx = pts[i][0], sz = pts[i][1];
        for (let h = 0; h < q.length; h++) {
          for (let j = 0; j < pts.length; j++) {
            if (!used[j] && Math.hypot(pts[j][0] - q[h][0], pts[j][1] - q[h][1]) <= rad) {
              used[j] = 1; q.push(pts[j]); sx += pts[j][0]; sz += pts[j][1];
            }
          }
        }
        if (q.length >= minC) out.push({ x: +(sx / q.length).toFixed(1), z: +(sz / q.length).toFixed(1), count: q.length });
      }
      return out;
    };

    for (const c of cluster(hornPts, 1.2, 3)) {
      if (inZone(c.x, c.z)) defects.push({ code: '3D_CURB_HORN_IN_ASPHALT', x: c.x, z: c.z, count: c.count, detail: 'Sub-meter micro-XRay found stray curb horn protruding into open asphalt.' });
    }
    for (const c of cluster(breakPts, 1.2, 2)) {
      if (c.count <= 90 && inZone(c.x, c.z)) defects.push({ code: '3D_CURB_BREAK_OR_STEP_GAP', x: c.x, z: c.z, count: c.count, detail: 'Sub-meter micro-XRay found missing curb gap or trapped grass sliver along asphalt edge.' });
    }
    for (const c of cluster(paveOverPts, 1.2, 2)) {
      if (inZone(c.x, c.z)) defects.push({ code: '3D_PAVING_PROTRUDES_PAST_CURB', x: c.x, z: c.z, count: c.count, detail: 'Sub-meter micro-XRay found paving/sidewalk corner protruding past curb into asphalt.' });
    }
  }

  let asphaltM2 = 0;
  for (let i = 0; i < N; i++) if (hasAsphalt[i]) asphaltM2++;
  return {
    scanMs: Math.round(performance.now() - t0),
    asphaltM2,
    microCurbTris: microCurbTris.length,
    defects,
  };
})`;

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await ensureDevServer(preferredPort, false);
  const chrome = await launchHeadlessChrome(1280, 800, 'road_xray_gate');
  let fail = 0;

  try {
    for (const cid of mapIds) {
      await chrome.send('Page.navigate', { url: `http://127.0.0.1:${srv.port}${DEV_ENTRY_URL_PATH}?campus=${encodeURIComponent(cid)}` });
      for (let i = 0; i < 150; i++) {
        const ok = await chrome.ev(`(() => { const b=document.getElementById('boot-loader'); return (!b || b.classList.contains('done') || getComputedStyle(b).opacity==='0') && !!window.__pixelDebug?.scene; })()`);
        if (ok) break;
        await sleep(100);
      }
      await chrome.ev(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
      const res = await chrome.ev(`(${SCENE_MICRO_XRAY_FN})(${JSON.stringify(zoneBox)})`);
      if (!res || res.error) {
        console.error(`[${cid}] ROAD_XRAY_ERROR:`, res?.error || 'null');
        fail++;
        continue;
      }
      const reportPath = path.join(outDir, `${cid}_road_xray.json`);
      fs.writeFileSync(reportPath, JSON.stringify({ campus: cid, ...res }, null, 2) + '\n', 'utf8');
      console.log(`[road-xray:${cid}] scanMs=${res.scanMs} asphaltM2=${res.asphaltM2} curbTris=${res.microCurbTris} defects=${res.defects.length}`);
      for (const d of res.defects) {
        console.error(`  ❌ [${d.code}] (${d.x}, ${d.z}) ${d.detail}`);
      }
      if (res.defects.length > 0) fail++;
    }
  } finally {
    await chrome.close();
    srv.stop();
  }
  console.log(`ROAD_XRAY_GATE_RESULT: ${fail === 0 ? 'PASS' : 'FAIL'}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('ROAD_XRAY_FATAL:', err?.message || err);
  process.exit(1);
});
