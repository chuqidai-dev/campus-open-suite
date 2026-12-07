#!/usr/bin/env node
/**
 * Gate 3 — Cross-Platform 3D Anti-Flicker & Coplanar Z-Fighting Gate (v3.3)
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
  let foliageShadowLeaks = 0;
  let badTex = 0;
  let totalMeshes = 0;

  scene.updateMatrixWorld(true);
  scene.traverse((obj) => {
    if (!obj.visible || (!obj.isMesh && !obj.isInstancedMesh)) return;
    if (obj.userData?.isSky || obj.name === 'ShowcaseAvatarCast') return;
    totalMeshes++;
    const nm = (obj.name || '').toLowerCase();
    if (/(tree|canopy|leaf|foliage|shrub|hedge|reed|lotus|lily|flower)/.test(nm) && obj.receiveShadow === true) {
      foliageShadowLeaks++;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m?.map && m.map.image && !m.map.isDataTexture && m.map.generateMipmaps === false && m.map.minFilter !== 1003) {
        badTex++;
      }
    }
    if (obj.isInstancedMesh || !obj.geometry) return;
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
        coplanarH.push({
          a: a.name, b: b.name,
          dyMm: +(dy * 1000).toFixed(1),
          overlapArea: +(ox * oz).toFixed(2),
          sameMat: a.matId === b.matId,
        });
      }
    }
  }
  const diffMatH = coplanarH.filter((c) => !c.sameMat);
  return { totalMeshes, checkedSlabs: hPlanes.length, coplanarH: coplanarH.length, diffMatCoplanarH: diffMatH.length, sampleCoplanar: diffMatH.slice(0, 8), foliageShadowLeaks, badTex };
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
      await sleep(240);
      const res = await chrome.ev(STRUCT_AUDIT_EXPR);
      const errCnt = (res?.error ? 1 : 0) + (res?.diffMatCoplanarH || 0) + (res?.foliageShadowLeaks || 0) + chrome.consoleErrors.length;
      if (errCnt > 0) fail++;
      console.log(`FLICKER_GATE [${cid}] | slabs=${res.checkedSlabs} | coplanarH(diffMat=${res.diffMatCoplanarH}, all=${res.coplanarH}) | foliageShadowLeaks=${res.foliageShadowLeaks} | badTex=${res.badTex} | CONSOLE_ERRORS=${chrome.consoleErrors.length}`);
      if (res.sampleCoplanar?.length) {
        for (const c of res.sampleCoplanar) console.error('  [COPLANAR_H]', JSON.stringify(c));
      }
      if (chrome.consoleErrors.length) console.error('  [CONSOLE_ERRORS]', chrome.consoleErrors);
    }
  } finally {
    await chrome.close();
    srv.stop();
  }

  console.log(`FLICKER_GATE_OVERALL: ${fail === 0 ? 'PASS' : 'FAIL'}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('FLICKER_GATE_ERR:', err?.message || err);
  process.exit(1);
});
