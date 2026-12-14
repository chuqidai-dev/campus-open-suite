#!/usr/bin/env node
/**
 * Gate 3 — Full-Parity 3D Anti-Flicker, Coplanar H/V & Glass Specular Gate (v4.2)
 *
 * Audits every live mesh in the rendered Three.js scene:
 *   - `coplanarH` (horizontal slabs <18mm apart with overlapping footprint)
 *   - `coplanarV` (vertical facade walls/windows <12mm apart overlapping in X/Z & Y)
 *   - `foliageShadowLeaks` (trees/hedges/foliage receiving self-shadow)
 *   - `badTex` (non-DataTexture missing mipmaps on linear filter)
 *   - `reflGlass` (mirror-like glossy glass violating #768 matte physical glass)
 *   - `CONSOLE_ERRORS` (uncaught runtime / WebGL errors)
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
const outDir = path.resolve(getArg('--out=', path.join(os.tmpdir(), 'campus-suite-flicker-gate')));
const preferredPort = parseInt(getArg('--port=', '8123'), 10) || 8123;

const mapIds = campusArg === 'all'
  ? listAvailableMaps()
  : campusArg.split(',').map((s) => s.trim()).filter(Boolean);

const STRUCT_AUDIT_EXPR = `(() => {
  const scene = window.__pixelDebug?.scene;
  if (!scene) return { error: 'NO_SCENE' };
  const hPlanes = [];
  const vPlanesX = [];
  const vPlanesZ = [];
  let foliageShadowLeaks = 0;
  let foliageShadowSideBad = 0;
  const sampleShadowSideBad = [];
  let badTex = 0;
  let reflGlass = 0;
  let totalMeshes = 0;

  scene.updateMatrixWorld(true);
  scene.traverseVisible((obj) => {
    if (!obj.visible || (!obj.isMesh && !obj.isInstancedMesh)) return;
    if (obj.userData?.isSky || obj.name === 'ShowcaseAvatarCast') return;
    totalMeshes++;
    const nm = (obj.name || '').toLowerCase();
    if (/(tree|canopy|leaf|foliage|shrub|hedge|reed|lotus|lily|flower)/.test(nm) && obj.receiveShadow === true) {
      foliageShadowLeaks++;
    }
    const isFoliageShadowCaster = /(tree|canopy|leaf|foliage|shrub|hedge|pine|cedar)/.test(nm)
      && !/(lawn|ground|pad|bed|soil|curb|pit|trunk|stem|branch|entry|porch|door|roof|gate|shed|awning|portico|corridor|shelter|stall|booth|kiosk|stage|stand|pavilion|dock|station|flower)/.test(nm)
      && obj.castShadow === true && obj.receiveShadow === false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      if (isFoliageShadowCaster && !m.transparent) {
        const hasDoubleShadow = (m.shadowSide === 2) || (m.shadowSide == null && m.side === 2);
        if (!hasDoubleShadow) {
          foliageShadowSideBad++;
          if (sampleShadowSideBad.length < 8) sampleShadowSideBad.push({ name: obj.name || '(unnamed)', side: m.side ?? 0, shadowSide: m.shadowSide ?? null });
        }
      }
      if (m.map && m.map.image && !m.map.isDataTexture && m.map.generateMipmaps === false && m.map.minFilter !== 1003) {
        badTex++;
      }
      const isGlass = !!(m.userData?._isWindowGlass || m.userData?._isSkylightGlass || /glass|window/i.test(m.name || nm));
      if (isGlass && ((m.roughness ?? 1) < 0.55 || (m.metalness ?? 0) > 0.35 || (m.clearcoat ?? 0) > 0.1)) {
        reflGlass++;
      }
    }
    if (obj.isInstancedMesh || !obj.geometry) return;
    if (/^BatchedCell/i.test(obj.name || '')) return;
    obj.geometry.computeBoundingBox?.();
    const bb = obj.geometry.boundingBox;
    if (!bb) return;
    const wb = bb.clone().applyMatrix4(obj.matrixWorld);
    const sx = wb.max.x - wb.min.x;
    const sy = wb.max.y - wb.min.y;
    const sz = wb.max.z - wb.min.z;
    if (sx * sz >= 4.0 && sy <= 0.65 && wb.max.y <= 1.2 && wb.max.y >= -0.8) {
      hPlanes.push({
        name: obj.name || '(unnamed)',
        matId: mats[0]?.uuid || '',
        topY: +wb.max.y.toFixed(4),
        minX: +wb.min.x.toFixed(2),
        maxX: +wb.max.x.toFixed(2),
        minZ: +wb.min.z.toFixed(2),
        maxZ: +wb.max.z.toFixed(2),
      });
    } else if (sy >= 1.5 && sx <= 0.25 && sz >= 2.0) {
      vPlanesX.push({
        name: obj.name || '(unnamed)',
        matId: mats[0]?.uuid || '',
        cx: +((wb.min.x + wb.max.x) * 0.5).toFixed(4),
        minY: +wb.min.y.toFixed(2), maxY: +wb.max.y.toFixed(2),
        minZ: +wb.min.z.toFixed(2), maxZ: +wb.max.z.toFixed(2),
      });
    } else if (sy >= 1.5 && sz <= 0.25 && sx >= 2.0) {
      vPlanesZ.push({
        name: obj.name || '(unnamed)',
        matId: mats[0]?.uuid || '',
        cz: +((wb.min.z + wb.max.z) * 0.5).toFixed(4),
        minY: +wb.min.y.toFixed(2), maxY: +wb.max.y.toFixed(2),
        minX: +wb.min.x.toFixed(2), maxX: +wb.max.x.toFixed(2),
      });
    }
  });

  const coplanarH = [];
  for (let i = 0; i < hPlanes.length; i++) {
    for (let j = i + 1; j < hPlanes.length; j++) {
      const a = hPlanes[i], b = hPlanes[j];
      const dy = Math.abs(a.topY - b.topY);
      if (dy >= 0.018) continue;
      const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      if (ox > 0.15 && oz > 0.15 && ox * oz > 0.25) {
        coplanarH.push({ a: a.name, b: b.name, dyMm: +(dy * 1000).toFixed(1), overlapArea: +(ox * oz).toFixed(2), sameMat: a.matId === b.matId });
      }
    }
  }
  const coplanarV = [];
  const checkV = (arr, axisKey, uMin, uMax) => {
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = arr[i], b = arr[j];
        if (a.matId === b.matId) continue;
        if (Math.abs(a[axisKey] - b[axisKey]) >= 0.012) continue;
        const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
        const ou = Math.min(a[uMax], b[uMax]) - Math.max(a[uMin], b[uMin]);
        if (oy > 0.25 && ou > 0.25 && oy * ou > 0.5) {
          coplanarV.push({ a: a.name, b: b.name, overlapArea: +(oy * ou).toFixed(2) });
        }
      }
    }
  };
  checkV(vPlanesX, 'cx', 'minZ', 'maxZ');
  checkV(vPlanesZ, 'cz', 'minX', 'maxX');

  const diffMatH = coplanarH.filter((c) => !c.sameMat);
  return {
    totalMeshes,
    checkedSlabs: hPlanes.length,
    coplanarH: coplanarH.length,
    diffMatCoplanarH: diffMatH.length,
    coplanarV: coplanarV.length,
    sampleCoplanar: diffMatH.slice(0, 8),
    sampleCoplanarV: coplanarV.slice(0, 8),
    foliageShadowLeaks,
    foliageShadowSideBad,
    sampleShadowSideBad,
    badTex,
    reflGlass,
  };
})()`;

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await ensureDevServer(preferredPort, false);
  const chrome = await launchHeadlessChrome(1280, 800, 'flicker_gate');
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
      const res = await chrome.ev(STRUCT_AUDIT_EXPR);
      const errs = chrome.errors || [];
      fs.writeFileSync(path.join(outDir, `${cid}_flicker_report.json`), JSON.stringify({ campus: cid, ...res, consoleErrors: errs }, null, 2));
      console.log(`[${cid}] meshes=${res.totalMeshes} slabs=${res.checkedSlabs} coplanarH(diff=${res.diffMatCoplanarH},all=${res.coplanarH}) coplanarV=${res.coplanarV} foliageRecvShadow=${res.foliageShadowLeaks} shadowSideBad=${res.foliageShadowSideBad || 0} badTex=${res.badTex} reflGlass=${res.reflGlass} consoleErr=${errs.length}`);
      if (res.error || res.diffMatCoplanarH > 0 || res.coplanarV > 0 || res.foliageShadowLeaks > 0 || (res.foliageShadowSideBad || 0) > 0 || res.badTex > 0 || res.reflGlass > 0 || errs.length > 0) {
        if (res.sampleShadowSideBad?.length) console.error('  shadowSideBad:', JSON.stringify(res.sampleShadowSideBad));
        if (res.sampleCoplanar?.length) console.error('  coplanarH:', JSON.stringify(res.sampleCoplanar));
        if (res.sampleCoplanarV?.length) console.error('  coplanarV:', JSON.stringify(res.sampleCoplanarV));
        if (errs.length) console.error('  consoleErrors:', errs);
        fail++;
      }
    }
  } finally {
    await chrome.close();
    srv.stop();
  }
  console.log(`CONSOLE_ERRORS: ${fail === 0 ? '0 []' : 'SEE_ABOVE'}`);
  console.log(`FLICKER_GATE_RESULT: ${fail === 0 ? 'PASS' : 'FAIL'}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('FLICKER_GATE_FATAL:', err?.message || err);
  process.exit(1);
});
