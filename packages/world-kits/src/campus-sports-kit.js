/**
 * 校园 3D 标准体育场馆与运动球场可复用原语库（Layer 3：zones/campus-sports-kit.js v1.0）
 *
 * 提炼自学院路体育场（playground-scene.js）金标准材质、标线精度与 3D 设施细节，
 * 专为多校区与开源自定义校园复用而设计：
 *   - 100% 纯 CPU `THREE.DataTexture`（零 CanvasTexture 残留，彻底规避 Chrome ANGLE / iOS Safari 切校区黑贴图！）
 *   - 单层高精合成球面贴图（24–32px/m 真实 5cm 纤细白线 + EPDM 塑胶/丙烯酸砂面/修剪草皮微颗粒质感，0mm 共面闪烁！）
 *   - 全套 3D 精细运动器械：金陵同款钢化玻璃篮架（防撞蓝海绵+铝合金框+橙篮圈+白球网）、梯形斜撑足球门+4面球网+角旗、
 *     FIVB 排球网+红白标志杆、ITF 网球网+白中拉带+绞线柱+裁判椅、高密度菱形体育围网。
 *   - 自动注入 `userData.noBuildingFade = true`、`userData._sportsKit = true` 与可释放贴图标记 `_disposableCampusTex = true`。
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

const _sharedSportsTexCache = new Map();
const _sharedSportsMatCache = new Map();

function makeSportsDataTexture(w, h, drawFn, { repeatX = 1, repeatY = 1, srgb = true, linear = true, disposable = true } = {}) {
  const cw = Math.max(8, Math.round(w));
  const ch = Math.max(8, Math.round(h));
  let data = new Uint8Array(cw * ch * 4);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      drawFn(ctx, cw, ch);
      const img = ctx.getImageData(0, 0, cw, ch);
      data = new Uint8Array(img.data.buffer.slice(0));
    }
    cv.width = 0;
    cv.height = 0;
  }
  const tex = new THREE.DataTexture(data, cw, ch, THREE.RGBAFormat);
  tex.flipY = true;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.minFilter = linear ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = linear;
  tex.anisotropy = linear ? 8 : 1;
  if (disposable) tex.userData._disposableCampusTex = true;
  else tex.userData._sharedSingleton = true;
  tex.needsUpdate = true;
  return tex;
}

function cachedSportsTex(key, factory, disposable = true) {
  if (!disposable && _sharedSportsTexCache.has(key)) return _sharedSportsTexCache.get(key);
  const tex = factory();
  if (!disposable) _sharedSportsTexCache.set(key, tex);
  return tex;
}

function cachedSportsMat(key, opts, disposable = true) {
  if (!disposable && _sharedSportsMatCache.has(key)) return _sharedSportsMatCache.get(key);
  const m = makeMat(opts, disposable);
  if (!disposable) _sharedSportsMatCache.set(key, m);
  return m;
}

function applyMicroGranule(ctx, cw, ch, amp = 9, seed = 1337) {
  const img = ctx.getImageData(0, 0, cw, ch);
  const d = img.data;
  let s = seed >>> 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const n = (((s >>> 24) / 255) - 0.5) * 2 * amp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function makeMat(opts, disposable = true) {
  const m = new THREE.MeshStandardMaterial(opts);
  if (disposable) m.userData._disposableCampusMat = true;
  else m.userData._sharedSingleton = true;
  return m;
}

function createRod(p1, p2, radius, mat, castShadow = true) {
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const dir = v2.clone().sub(v1);
  const len = Math.max(1e-4, dir.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
  mesh.position.copy(v1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = castShadow;
  mesh.userData.noBuildingFade = true;
  mesh.userData._sportsKit = true;
  return mesh;
}

function createWhiteNetDataTex() {
  return makeSportsDataTexture(32, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= w; i += 8) {
      ctx.beginPath(); ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i + 0.5); ctx.lineTo(w, i + 0.5); ctx.stroke();
    }
  }, { repeatX: 1, repeatY: 1, srgb: true, linear: true });
}

function createGlassBackboardDataTex() {
  return makeSportsDataTexture(192, 112, (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0.0, 'rgba(222, 238, 252, 0.42)');
    grd.addColorStop(0.5, 'rgba(202, 224, 244, 0.28)');
    grd.addColorStop(1.0, 'rgba(220, 236, 250, 0.40)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cfd8e2';
    ctx.lineWidth = 7;
    ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.fillStyle = '#1c2128';
    ctx.fillRect(0, h - 11, w, 11);
    ctx.fillRect(0, h - 34, 8, 34);
    ctx.fillRect(w - 8, h - 34, 8, 34);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.strokeRect(w * 0.34, h * 0.45, w * 0.32, h * 0.39);
  }, { srgb: true, linear: true });
}

function createCourtNetDataTex(topBandColor = '#f4f6f8', meshColor = 'rgba(24, 28, 34, 0.84)', bottomBand = false) {
  return makeSportsDataTexture(32, 16, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = topBandColor;
    ctx.fillRect(0, 0, w, 3);
    if (bottomBand) {
      ctx.fillStyle = topBandColor;
      ctx.fillRect(0, h - 2, w, 2);
    }
    ctx.strokeStyle = meshColor;
    ctx.lineWidth = 1.25;
    for (let x = 0; x <= w; x += 4) { ctx.beginPath(); ctx.moveTo(x, 3); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 3; y <= h; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }, { repeatX: 8, repeatY: 1, srgb: true, linear: true });
}

function createChainlinkDataTex() {
  return makeSportsDataTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(22, 34, 28, 0.60)';
    ctx.lineWidth = 1.2;
    const step = 16;
    for (let o = -h; o <= w + h; o += step) {
      ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o - h, h); ctx.stroke();
    }
  }, { repeatX: 1, repeatY: 1, srgb: true, linear: true });
}

function buildUnifiedGoal3D({ gw = 7.32, gh = 2.44, topD = 0.95, botD = 2.15, matWhite, netTex, disposable = true }) {
  const g = new THREE.Group();
  g.userData.noBuildingFade = true;
  g.userData._sportsKit = true;
  const r = gw > 5 ? 0.075 : 0.055;
  const hw = gw * 0.5;

  g.add(createRod([-hw, 0, 0], [-hw, gh, 0], r, matWhite));
  g.add(createRod([ hw, 0, 0], [ hw, gh, 0], r, matWhite));
  g.add(createRod([-hw, gh, 0], [ hw, gh, 0], r, matWhite));
  g.add(createRod([-hw, 0.04, 0], [-hw, 0.04, -botD], r * 0.72, matWhite));
  g.add(createRod([ hw, 0.04, 0], [ hw, 0.04, -botD], r * 0.72, matWhite));
  g.add(createRod([-hw, 0.04, -botD], [hw, 0.04, -botD], r * 0.72, matWhite));
  g.add(createRod([-hw, gh, 0], [-hw, gh, -topD], r * 0.65, matWhite));
  g.add(createRod([ hw, gh, 0], [ hw, gh, -topD], r * 0.65, matWhite));
  g.add(createRod([-hw, gh, -topD], [hw, gh, -topD], r * 0.65, matWhite));
  g.add(createRod([-hw, gh, -topD], [-hw, 0.04, -botD], r * 0.65, matWhite));
  g.add(createRod([ hw, gh, -topD], [ hw, 0.04, -botD], r * 0.65, matWhite));
  g.add(createRod([-hw, gh * 0.55, 0], [-hw, 0.04, -botD * 0.75], r * 0.5, matWhite));
  g.add(createRod([ hw, gh * 0.55, 0], [ hw, 0.04, -botD * 0.75], r * 0.5, matWhite));

  const nTex = netTex.clone();
  nTex.wrapS = THREE.RepeatWrapping;
  nTex.wrapT = THREE.RepeatWrapping;
  nTex.repeat.set(gw > 5 ? 8 : 5, gw > 5 ? 3 : 2.5);
  nTex.userData._disposableCampusTex = true;
  nTex.needsUpdate = true;
  const netMat = makeMat({ map: nTex, transparent: true, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }, disposable);
  const addQuad = (a, b, c, d) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0]), 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, netMat);
    m.userData.skipNormalPass = true;
    m.userData.noBuildingFade = true;
    m.userData._sportsKit = true;
    g.add(m);
  };
  addQuad([-hw, gh, 0], [hw, gh, 0], [hw, gh, -topD], [-hw, gh, -topD]);
  addQuad([-hw, gh, -topD], [hw, gh, -topD], [hw, 0.05, -botD], [-hw, 0.05, -botD]);
  addQuad([-hw, gh, 0], [-hw, gh, -topD], [-hw, 0.05, -botD], [-hw, 0.05, 0]);
  addQuad([ hw, gh, -topD], [hw, gh, 0], [hw, 0.05, 0], [hw, 0.05, -botD]);
  return g;
}

function addPitchCornerFlags3D(parent, halfW, halfL, baseY, disposable = true) {
  const poleMat = makeMat({ color: 0xf4f6f8, roughness: 0.45, metalness: 0.25 }, disposable);
  const flagMat = makeMat({ color: 0xe64833, roughness: 0.72, side: THREE.DoubleSide }, disposable);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.55, 6), poleMat);
      pole.position.set(sx * halfW, baseY + 0.775, sz * halfL);
      pole.userData.noBuildingFade = true;
      pole.userData._sportsKit = true;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), flagMat);
      flag.position.set(sx * halfW + 0.20, baseY + 1.38, sz * halfL);
      flag.rotation.y = 0.42;
      flag.userData.noBuildingFade = true;
      flag.userData._sportsKit = true;
      parent.add(pole, flag);
    }
  }
}

function buildJinlingHoop3D({ sc = 1.0, matPole, matPad, matWhite, matAlu, matOrange, glassMat, hoopNetMat }) {
  const h = new THREE.Group();
  h.userData.noBuildingFade = true;
  h.userData._sportsKit = true;
  const hoopZ = 1.575 * sc;
  const boardZ = 1.20 * sc;
  const poleZ = -0.68 * sc;
  const rimH = 3.05;

  const put = (geo, mat, x, y, z, cast = false, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    m.castShadow = cast;
    m.userData.noBuildingFade = true;
    m.userData._sportsKit = true;
    h.add(m);
    return m;
  };

  put(new THREE.BoxGeometry(0.24, 3.76, 0.24), matPole, 0, 1.88, poleZ, true);
  put(new THREE.BoxGeometry(0.32, 1.82, 0.32), matPad, 0, 1.12, poleZ, true);
  put(new THREE.BoxGeometry(0.33, 0.08, 0.33), matWhite, 0, 1.86, poleZ);
  put(new THREE.BoxGeometry(0.48, 0.08, 0.48), matPole, 0, 0.04, poleZ);

  const armLen = boardZ - poleZ;
  put(new THREE.BoxGeometry(0.14, 0.16, armLen), matPole, 0, 3.12, (poleZ + boardZ) * 0.5, true);
  put(new THREE.BoxGeometry(0.07, 0.07, armLen * 1.08), matPole, 0, 3.50, (poleZ + boardZ) * 0.5, false, 0.24);

  const bw = 1.8 * Math.min(1.05, Math.max(0.86, sc));
  const bh = 1.05 * Math.min(1.05, Math.max(0.86, sc));
  const board = put(new THREE.PlaneGeometry(bw, bh), glassMat, 0, 3.42, boardZ);
  board.userData.skipNormalPass = true;

  put(new THREE.BoxGeometry(bw + 0.06, 0.05, 0.045), matAlu, 0, 3.42 + bh * 0.5, boardZ);
  put(new THREE.BoxGeometry(bw + 0.06, 0.09, 0.055), matPole, 0, 3.42 - bh * 0.5, boardZ, true);
  put(new THREE.BoxGeometry(0.045, bh, 0.045), matAlu, -bw * 0.5, 3.42, boardZ);
  put(new THREE.BoxGeometry(0.045, bh, 0.045), matAlu,  bw * 0.5, 3.42, boardZ);
  put(new THREE.BoxGeometry(0.24, 0.16, 0.08), matOrange, 0, rimH + 0.04, boardZ + 0.04);
  for (const sx of [-0.52, 0.52]) {
    h.add(createRod([0, 3.16, poleZ + 0.28], [sx, 3.42 + bh * 0.28, boardZ - 0.03], 0.022, matPole, false));
  }

  put(new THREE.TorusGeometry(0.225, 0.032, 8, 16), matOrange, 0, rimH, hoopZ, false, Math.PI * 0.5);
  const netCone = put(new THREE.CylinderGeometry(0.21, 0.12, 0.44, 10, 1, true), hoopNetMat, 0, rimH - 0.22, hoopZ);
  netCone.userData.skipNormalPass = true;
  return h;
}

function drawFootballPitchMarkings(ctx, cx, cy, pitchW, pitchL, m, lineW) {
  const hw = pitchW * 0.5, hl = pitchL * 0.5;
  const sc = Math.min(pitchW / 64.0, pitchL / 100.0);

  // 修剪草坪 10 条交替浅深草纹
  const stripes = 10;
  const stL = pitchL / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#558b3a' : '#639b43';
    ctx.fillRect(cx - m(hw), cy - m(hl) + m(i * stL), m(pitchW), m(stL) + 0.8);
  }

  ctx.strokeStyle = 'rgba(249, 251, 252, 0.96)';
  ctx.fillStyle = 'rgba(249, 251, 252, 0.96)';
  ctx.lineWidth = lineW;

  // 外边线 + 中线 + 中圈 + 开球点
  ctx.strokeRect(cx - m(hw), cy - m(hl), m(pitchW), m(pitchL));
  ctx.beginPath();
  ctx.moveTo(cx - m(hw), cy); ctx.lineTo(cx + m(hw), cy);
  ctx.stroke();
  const cR = 9.15 * sc;
  ctx.beginPath(); ctx.arc(cx, cy, m(cR), 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(2.0, m(0.28)), 0, Math.PI * 2); ctx.fill();

  // 南北大小禁区、罚球弧、点球点、四角球弧
  const penW = 40.32 * sc, penD = 16.5 * sc;
  const goalW = 18.32 * sc, goalD = 5.5 * sc;
  const penSpot = 11.0 * sc;
  for (const sgn of [-1, 1]) {
    const gy = cy + sgn * m(hl);
    const inDir = -sgn;
    const pTop = Math.min(gy, gy + inDir * m(penD));
    ctx.strokeRect(cx - m(penW * 0.5), pTop, m(penW), m(penD));
    const gTop = Math.min(gy, gy + inDir * m(goalD));
    ctx.strokeRect(cx - m(goalW * 0.5), gTop, m(goalW), m(goalD));
    const sy = gy + inDir * m(penSpot);
    ctx.beginPath(); ctx.arc(cx, sy, Math.max(1.8, m(0.24)), 0, Math.PI * 2); ctx.fill();
    // 罚球弧（位于大禁区外侧）
    const dPen = penD - penSpot;
    if (cR > dPen + 0.1) {
      const ang = Math.acos(dPen / cR);
      ctx.beginPath();
      if (sgn < 0) ctx.arc(cx, sy, m(cR), Math.PI * 0.5 - ang, Math.PI * 0.5 + ang, false);
      else ctx.arc(cx, sy, m(cR), -Math.PI * 0.5 - ang, -Math.PI * 0.5 + ang, false);
      ctx.stroke();
    }
    // 角球弧
    const cornerR = Math.max(0.8, 1.0 * sc);
    for (const sx of [-1, 1]) {
      const kx = cx + sx * m(hw);
      const a0 = sgn < 0 ? (sx < 0 ? 0 : Math.PI * 0.5) : (sx < 0 ? -Math.PI * 0.5 : Math.PI);
      ctx.beginPath(); ctx.arc(kx, gy, m(cornerR), a0, a0 + Math.PI * 0.5, false); ctx.stroke();
    }
  }
}

/**
 * 1) 标准 400m 塑胶田径场 + 足球场（单层无缝椭圆合成 DataTexture + 3D 梯形足球门/白球网/角旗）
 *    - 支持 'red'（砖红经典跑道，如杭州国际校园）与 'blue'（北航航空蓝跑道，如学院路）
 *    - 零分离悬浮白线盒、0mm 压跑道、0mm 共面闪烁！
 */
export function addStandardTrackStadium(parent, {
  cx = 0, cz = 0,
  outerW = 96, outerD = 174, outerR = 47,
  trackW = 11.0,
  pitchW = 62, pitchL = 100,
  trackColor = 'red',
  baseY = 0.135,
  thick = 0.06,
  rotY = 0,
  withGoals = true,
  withFlags = true,
  disposable = true,
  name = 'StandardTrackStadium',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const PPM = 10; // 960×1740 纯 CPU DataTexture，兼顾高清 5cm 赛道白线与快速初始化
  const texW = Math.round(outerW * PPM);
  const texH = Math.round(outerD * PPM);

  const pal = trackColor === 'blue'
    ? { laneA: '#4972a3', laneB: '#517cb0', dZone: '#cad2da' }
    : { laneA: '#b4483c', laneB: '#c05144', dZone: '#c8584a' };

  const stadiumTex = makeSportsDataTexture(texW, texH, (ctx, cw, ch) => {
    const tcx = cw * 0.5, tcy = ch * 0.5;
    const m = (v) => v * PPM;
    const hw = outerW * 0.5, hd = outerD * 0.5;
    const straightL = Math.max(10, outerD - 2 * outerR);

    const traceOval = (rM, stM) => {
      const r = m(rM), hs = m(stM * 0.5);
      ctx.beginPath();
      ctx.arc(tcx, tcy - hs, r, Math.PI, 0, false);
      ctx.lineTo(tcx + r, tcy + hs);
      ctx.arc(tcx, tcy + hs, r, 0, Math.PI, false);
      ctx.closePath();
    };

    ctx.fillStyle = '#c8cbc6';
    ctx.fillRect(0, 0, cw, ch);

    // 外混凝土收边 + 深灰排水槽
    const rOuter = Math.min(hw - 0.1, outerR);
    ctx.fillStyle = '#adb2b6';
    traceOval(rOuter, straightL);
    ctx.fill();
    ctx.fillStyle = '#687078';
    traceOval(rOuter - 0.35, straightL);
    ctx.fill();

    // 8 道标准同心塑胶跑道（交替微色差）
    const lanes = 8;
    const rInner = Math.max(12, rOuter - trackW);
    const laneW = (rOuter - 0.52 - rInner) / lanes;
    for (let i = lanes - 1; i >= 0; i--) {
      ctx.fillStyle = i % 2 === 0 ? pal.laneA : pal.laneB;
      traceOval(rInner + (i + 1) * laneW, straightL);
      ctx.fill();
    }

    // 跑道内侧排水槽 + 铝白内道牙 + 半圆 D 区
    ctx.fillStyle = '#626a74';
    traceOval(rInner + 0.08, straightL);
    ctx.fill();
    ctx.fillStyle = '#eef1f4';
    traceOval(rInner - 0.10, straightL);
    ctx.fill();
    ctx.fillStyle = pal.dZone;
    traceOval(rInner - 0.28, straightL);
    ctx.fill();

    // 内场修剪绿地（严控在内环 rInner - 0.40 内部，绝不压跑道！）
    ctx.save();
    traceOval(rInner - 0.36, straightL);
    ctx.clip();
    ctx.fillStyle = '#588f3d';
    ctx.fillRect(0, 0, cw, ch);

    // 确保足球场四角完全位于内草坪内
    const safeHalfW = Math.min(pitchW * 0.5, rInner - 1.2);
    const maxCornerZ = straightL * 0.5 + Math.sqrt(Math.max(1, (rInner - 1.2) ** 2 - safeHalfW ** 2));
    const safeHalfL = Math.min(pitchL * 0.5, maxCornerZ - 0.8);
    drawFootballPitchMarkings(ctx, tcx, tcy, safeHalfW * 2, safeHalfL * 2, m, Math.max(1.5, 0.14 * PPM));
    ctx.restore();

    // 细腻 EPDM 橡胶颗粒 + 草坪肌理（白分道线之前叠加）
    applyMicroGranule(ctx, cw, ch, 8, trackColor === 'blue' ? 7711 : 8822);

    // 8 道清晰 IAAF 白色分道线 + 终点线 + 起跑错位标记
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.lineWidth = Math.max(1.25, 0.09 * PPM);
    for (let i = 0; i <= lanes; i++) {
      traceOval(rInner + i * laneW, straightL);
      ctx.stroke();
    }
    // 东西直道终点线 & 100m 起跑刻度
    const finY = tcy + m(straightL * 0.5);
    ctx.lineWidth = Math.max(2.0, 0.18 * PPM);
    ctx.beginPath();
    ctx.moveTo(tcx - m(rOuter - 0.55), finY);
    ctx.lineTo(tcx - m(rInner + 0.10), finY);
    ctx.stroke();
    // 南北弯道错位起跑短横线
    ctx.lineWidth = Math.max(1.4, 0.11 * PPM);
    for (let i = 0; i < lanes; i++) {
      const rMid = rInner + (i + 0.5) * laneW;
      const stagA = (i * 0.085);
      for (const endSgn of [-1, 1]) {
        const arcCy = tcy + endSgn * m(straightL * 0.5);
        const ang = endSgn > 0 ? (Math.PI - stagA) : (-stagA);
        ctx.beginPath();
        ctx.moveTo(tcx + Math.cos(ang) * m(rMid - laneW * 0.36), arcCy + Math.sin(ang) * m(rMid - laneW * 0.36));
        ctx.lineTo(tcx + Math.cos(ang) * m(rMid + laneW * 0.36), arcCy + Math.sin(ang) * m(rMid + laneW * 0.36));
        ctx.stroke();
      }
    }
  }, { srgb: true, linear: true });

  // 单一精确圆角椭圆 ExtrudeGeometry + 精准 [0..1] 平面 UV 映射（边沿实心立面、顶面零锯齿！）
  const hw = outerW * 0.5, hd = outerD * 0.5;
  const r = Math.min(outerR, hw - 0.1, hd - 0.1);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo( hw - r, -hd);
  s.absarc( hw - r, -hd + r, r, -Math.PI * 0.5, 0, false);
  s.lineTo( hw,  hd - r);
  s.absarc( hw - r,  hd - r, r, 0, Math.PI * 0.5, false);
  s.lineTo(-hw + r,  hd);
  s.absarc(-hw + r,  hd - r, r, Math.PI * 0.5, Math.PI, false);
  s.lineTo(-hw, -hd + r);
  s.absarc(-hw + r, -hd + r, r, Math.PI, Math.PI * 1.5, false);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 28 });
  geo.rotateX(-Math.PI * 0.5);
  // 校准顶面世界平面 UV（匹配 canvas x∈[0,outerW] → u∈[0,1], z∈[-hd,+hd] → v∈[1,0]）
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    uv.setXY(i, (px + hw) / outerW, 1.0 - (pz + hd) / outerD);
  }
  uv.needsUpdate = true;

  const sideMat = makeMat({ color: 0xb2b6ba, roughness: 0.90, metalness: 0.0 }, disposable);
  const topMat = makeMat({ map: stadiumTex, roughness: 0.88, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;

  const slab = new THREE.Mesh(geo, [topMat, sideMat]);
  slab.name = `${name}_Surface`;
  slab.position.y = baseY - thick;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  // 计算实际安全足球场尺寸供 3D 球门与角旗精准坐落于底线上
  const rInner = Math.max(12, Math.min(hw - 0.1, outerR) - trackW);
  const straightL = Math.max(10, outerD - 2 * outerR);
  const safeHalfW = Math.min(pitchW * 0.5, rInner - 1.2);
  const maxCornerZ = straightL * 0.5 + Math.sqrt(Math.max(1, (rInner - 1.2) ** 2 - safeHalfW ** 2));
  const safeHalfL = Math.min(pitchL * 0.5, maxCornerZ - 0.8);

  if (withGoals) {
    const matWhite = makeMat({ color: 0xf4f6f8, roughness: 0.42, metalness: 0.25 }, disposable);
    const netTex = createWhiteNetDataTex();
    const gNorth = buildUnifiedGoal3D({ gw: 7.32, gh: 2.44, topD: 0.95, botD: 2.15, matWhite, netTex, disposable });
    gNorth.position.set(0, baseY, -safeHalfL);
    gNorth.rotation.y = 0;
    const gSouth = buildUnifiedGoal3D({ gw: 7.32, gh: 2.44, topD: 0.95, botD: 2.15, matWhite, netTex, disposable });
    gSouth.position.set(0, baseY, safeHalfL);
    gSouth.rotation.y = Math.PI;
    grp.add(gNorth, gSouth);
  }
  if (withFlags) {
    addPitchCornerFlags3D(grp, safeHalfW, safeHalfL, baseY, disposable);
  }

  parent.add(grp);
  return grp;
}

/**
 * 2) 标准独立足球场（适用于五人制/七人制/十一人制副球场，如杭州北区 S5）
 */
export function addStandardSmallFootballPitch(parent, {
  cx = 0, cz = 0,
  padW = 44, padD = 92,
  pitchW = 40, pitchL = 86,
  rotY = 0,
  y = 0.145,
  thick = 0.055,
  withGoals = true,
  withFlags = true,
  disposable = true,
  name = 'StandardFootballPitch',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const PPM = 12;
  const tex = makeSportsDataTexture(padW * PPM, padD * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    ctx.fillStyle = '#4e7d36';
    ctx.fillRect(0, 0, cw, ch);
    drawFootballPitchMarkings(ctx, cw * 0.5, ch * 0.5, pitchW, pitchL, m, Math.max(1.5, 0.12 * PPM));
    applyMicroGranule(ctx, cw, ch, 8, 6613);
  }, { srgb: true, linear: true });

  const sideMat = makeMat({ color: 0x456e30, roughness: 0.92 }, disposable);
  const topMat = makeMat({ map: tex, roughness: 0.88, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;

  const slab = new THREE.Mesh(new THREE.BoxGeometry(padW, thick, padD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  if (withGoals) {
    const matWhite = makeMat({ color: 0xf4f6f8, roughness: 0.42, metalness: 0.25 }, disposable);
    const netTex = createWhiteNetDataTex();
    const gw = pitchW >= 36 ? 6.0 : 3.8;
    const gh = pitchW >= 36 ? 2.3 : 2.1;
    const gN = buildUnifiedGoal3D({ gw, gh, topD: 0.85, botD: 1.75, matWhite, netTex, disposable });
    gN.position.set(0, y, -pitchL * 0.5);
    const gS = buildUnifiedGoal3D({ gw, gh, topD: 0.85, botD: 1.75, matWhite, netTex, disposable });
    gS.position.set(0, y, pitchL * 0.5);
    gS.rotation.y = Math.PI;
    grp.add(gN, gS);
  }
  if (withFlags) {
    addPitchCornerFlags3D(grp, pitchW * 0.5, pitchL * 0.5, y, disposable);
  }

  parent.add(grp);
  return grp;
}

/**
 * 3) 标准 FIBA 篮球场（24px/m 超清三分弧/三秒区/限制区/中圈硅 PU 砂面贴图 + 2 座金陵钢化玻璃篮架！）
 */
export function addStandardBasketballCourt(parent, {
  cx = 0, cz = 0,
  padW = 20.0, padD = 32.0,
  courtW = 15.0, courtL = 28.0,
  rotY = 0,
  y = 0.145,
  thick = 0.055,
  colors = null,
  withHoops = true,
  withFence = false,
  fenceH = 4.0,
  disposable = true,
  name = 'StandardBasketballCourt',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const pal = {
    pad: colors?.pad || '#355c9c',
    floor: colors?.floor || '#3c967a',
    key: colors?.key || '#2c4f8c',
    circle: colors?.circle || '#346888',
  };

  const PPM = 22;
  const cacheKey = `bball:${padW.toFixed(2)}x${padD.toFixed(2)}:${courtW.toFixed(2)}x${courtL.toFixed(2)}:${pal.pad}:${pal.floor}:${pal.key}:${pal.circle}`;
  const tex = cachedSportsTex(cacheKey, () => makeSportsDataTexture(padW * PPM, padD * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    const sc = courtW / 15.0;
    const halfW = courtW * 0.5, halfL = courtL * 0.5;
    const keyW = 4.9 * sc, keyL = 5.8 * sc;
    const hoopDist = 1.575 * sc, threeR = 6.75 * sc;
    const cornerInset = 0.9 * sc, circleR = 1.8 * sc, restrictR = 1.25 * sc;

    ctx.fillStyle = pal.pad;
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.fillStyle = pal.floor;
    ctx.fillRect(-m(halfW), -m(halfL), m(courtW), m(courtL));
    ctx.fillStyle = pal.key;
    ctx.fillRect(-m(keyW * 0.5), -m(halfL), m(keyW), m(keyL));
    ctx.fillRect(-m(keyW * 0.5), m(halfL - keyL), m(keyW), m(keyL));
    ctx.fillStyle = pal.circle;
    ctx.beginPath(); ctx.arc(0, 0, m(circleR), 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    applyMicroGranule(ctx, cw, ch, 10, 4244);

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.strokeStyle = 'rgba(249, 251, 255, 0.96)';
    ctx.lineWidth = Math.max(1.5, 0.062 * PPM);
    ctx.strokeRect(-m(halfW), -m(halfL), m(courtW), m(courtL));
    ctx.beginPath(); ctx.moveTo(-m(halfW), 0); ctx.lineTo(m(halfW), 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, m(circleR), 0, Math.PI * 2); ctx.stroke();

    const drawHalf = (sign) => {
      const baseY = sign * halfL, inward = -sign;
      const hoopY = baseY + inward * hoopDist, ftY = baseY + inward * keyL;
      ctx.strokeRect(-m(keyW * 0.5), m(Math.min(baseY, ftY)), m(keyW), m(keyL));
      for (const td of [1.75, 2.6, 3.85, 4.7].map((d) => d * sc)) {
        const ty = baseY + inward * td;
        ctx.beginPath();
        ctx.moveTo(-m(keyW * 0.5 + 0.14), m(ty)); ctx.lineTo(-m(keyW * 0.5), m(ty));
        ctx.moveTo(m(keyW * 0.5), m(ty)); ctx.lineTo(m(keyW * 0.5 + 0.14), m(ty));
        ctx.stroke();
      }
      ctx.beginPath();
      if (sign < 0) ctx.arc(0, m(ftY), m(circleR), 0, Math.PI, false);
      else ctx.arc(0, m(ftY), m(circleR), Math.PI, Math.PI * 2, false);
      ctx.stroke();
      ctx.beginPath();
      if (sign < 0) ctx.arc(0, m(hoopY), m(restrictR), 0, Math.PI, false);
      else ctx.arc(0, m(hoopY), m(restrictR), Math.PI, Math.PI * 2, false);
      ctx.stroke();

      const cornerX = Math.min(halfW - cornerInset, threeR - 0.15);
      const dy = Math.sqrt(Math.max(0.01, threeR * threeR - cornerX * cornerX));
      const joinY = hoopY + inward * dy;
      const joinAng = Math.atan2(dy, cornerX);
      ctx.beginPath();
      ctx.moveTo(-m(cornerX), m(baseY));
      ctx.lineTo(-m(cornerX), m(joinY));
      for (let i = 0; i <= 40; i++) {
        const theta = (Math.PI - joinAng) * (1 - i / 40) + joinAng * (i / 40);
        ctx.lineTo(m(Math.cos(theta) * threeR), m(hoopY + inward * Math.sin(theta) * threeR));
      }
      ctx.lineTo(m(cornerX), m(baseY));
      ctx.stroke();
    };
    drawHalf(-1);
    drawHalf(1);
    ctx.restore();
  }, { srgb: true, linear: true, disposable }), disposable);

  const sideMat = cachedSportsMat(`side:${pal.pad}`, { color: pal.pad, roughness: 0.88 }, disposable);
  const topMat = cachedSportsMat(`top:${cacheKey}`, { map: tex, roughness: 0.84, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(padW, thick, padD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  if (withHoops) {
    const glassTex = cachedSportsTex('hoop:glassTex', () => {
      const t = createGlassBackboardDataTex();
      if (!disposable) { delete t.userData._disposableCampusTex; t.userData._sharedSingleton = true; }
      return t;
    }, disposable);
    const hoopNetTex = cachedSportsTex('hoop:netTex', () => {
      const t = createWhiteNetDataTex();
      if (!disposable) { delete t.userData._disposableCampusTex; t.userData._sharedSingleton = true; }
      return t;
    }, disposable);
    let hoopNetMat = !disposable ? _sharedSportsMatCache.get('hoop:netMat') : null;
    if (!hoopNetMat) {
      hoopNetMat = new THREE.MeshBasicMaterial({ map: hoopNetTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      if (disposable) hoopNetMat.userData._disposableCampusMat = true;
      else { hoopNetMat.userData._sharedSingleton = true; _sharedSportsMatCache.set('hoop:netMat', hoopNetMat); }
    }
    const shared = {
      sc: courtW / 15.0,
      matPole: cachedSportsMat('hoop:pole', { color: 0x262d36, roughness: 0.52, metalness: 0.35 }, disposable),
      matPad: cachedSportsMat('hoop:pad', { color: 0x203c68, roughness: 0.86, metalness: 0.0 }, disposable),
      matWhite: cachedSportsMat('hoop:white', { color: 0xf4f6f8, roughness: 0.45, metalness: 0.2 }, disposable),
      matAlu: cachedSportsMat('hoop:alu', { color: 0xcbd2da, roughness: 0.44, metalness: 0.46 }, disposable),
      matOrange: cachedSportsMat('hoop:orange', { color: 0xe85622, roughness: 0.42, metalness: 0.32 }, disposable),
      glassMat: cachedSportsMat('hoop:glass', { map: glassTex, transparent: true, side: THREE.DoubleSide, roughness: 0.24, metalness: 0.08, depthWrite: false }, disposable),
      hoopNetMat,
    };
    const hNorth = buildJinlingHoop3D(shared);
    hNorth.position.set(0, y, -courtL * 0.5);
    hNorth.rotation.y = 0;
    const hSouth = buildJinlingHoop3D(shared);
    hSouth.position.set(0, y, courtL * 0.5);
    hSouth.rotation.y = Math.PI;
    grp.add(hNorth, hSouth);
  }

  if (withFence) {
    addSportsChainlinkFence(grp, {
      minX: -padW * 0.5, maxX: padW * 0.5,
      minZ: -padD * 0.5, maxZ: padD * 0.5,
      height: fenceH, baseY: y - thick,
      gateGapSouth: 2.8, disposable,
    });
  }

  parent.add(grp);
  return grp;
}

/**
 * 4) 标准 FIVB 排球场（18×9m 双色硅 PU 球面 + 3m 进攻线 + 3D 球柱/带顶底白边球网/红白标志杆！）
 */
export function addStandardVolleyballCourt(parent, {
  cx = 0, cz = 0,
  padW = 15.0, padD = 25.0,
  courtW = 9.0, courtL = 18.0,
  rotY = 0,
  y = 0.145,
  thick = 0.055,
  colors = null,
  withNet = true,
  disposable = true,
  name = 'StandardVolleyballCourt',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const pal = {
    pad: colors?.pad || '#4b92b5',
    floor: colors?.floor || '#3574a8',
    frontZone: colors?.frontZone || '#3a8b96',
  };
  const PPM = 22;
  const cacheKey = `vball:${padW.toFixed(2)}x${padD.toFixed(2)}:${courtW.toFixed(2)}x${courtL.toFixed(2)}:${pal.pad}:${pal.floor}:${pal.frontZone}`;
  const tex = cachedSportsTex(cacheKey, () => makeSportsDataTexture(padW * PPM, padD * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    const hw = courtW * 0.5, hl = courtL * 0.5;
    const attD = 3.0 * (courtL / 18.0);
    ctx.fillStyle = pal.pad;
    ctx.fillRect(0, 0, cw, ch);
    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.fillStyle = pal.floor;
    ctx.fillRect(-m(hw), -m(hl), m(courtW), m(courtL));
    ctx.fillStyle = pal.frontZone;
    ctx.fillRect(-m(hw), -m(attD), m(courtW), m(attD * 2));
    ctx.restore();

    applyMicroGranule(ctx, cw, ch, 9, 5177);

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.strokeStyle = 'rgba(249, 251, 255, 0.96)';
    ctx.lineWidth = Math.max(1.5, 0.058 * PPM);
    ctx.strokeRect(-m(hw), -m(hl), m(courtW), m(courtL));
    ctx.beginPath();
    ctx.moveTo(-m(hw), 0); ctx.lineTo(m(hw), 0);
    ctx.moveTo(-m(hw), -m(attD)); ctx.lineTo(m(hw), -m(attD));
    ctx.moveTo(-m(hw),  m(attD)); ctx.lineTo(m(hw),  m(attD));
    ctx.stroke();
    // 进攻线外侧虚线延长标 + 端线发球区短标
    ctx.setLineDash([m(0.18), m(0.22)]);
    for (const sy of [-attD, attD]) {
      ctx.beginPath();
      ctx.moveTo(-m(hw + 1.5), m(sy)); ctx.lineTo(-m(hw + 0.15), m(sy));
      ctx.moveTo( m(hw + 0.15), m(sy)); ctx.lineTo( m(hw + 1.5), m(sy));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }, { srgb: true, linear: true, disposable }), disposable);

  const sideMat = cachedSportsMat(`side:${pal.pad}`, { color: pal.pad, roughness: 0.88 }, disposable);
  const topMat = cachedSportsMat(`top:${cacheKey}`, { map: tex, roughness: 0.84, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(padW, thick, padD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  if (withNet) {
    const postX = courtW * 0.5 + 0.72;
    const postMat = cachedSportsMat('vb:post', { color: 0x264c78, roughness: 0.52, metalness: 0.25 }, disposable);
    const padMat = cachedSportsMat('vb:pad', { color: 0xe6a628, roughness: 0.82 }, disposable);
    const antRed = cachedSportsMat('vb:antR', { color: 0xd9382a, roughness: 0.55 }, disposable);
    const antWht = cachedSportsMat('vb:antW', { color: 0xf6f8fa, roughness: 0.55 }, disposable);
    const netTex = cachedSportsTex('vb:netTex', () => {
      const t = createCourtNetDataTex('#f6f8fa', 'rgba(20, 24, 30, 0.86)', true);
      if (!disposable) { delete t.userData._disposableCampusTex; t.userData._sharedSingleton = true; }
      return t;
    }, disposable);
    const netMat = cachedSportsMat('vb:netMat', { map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 }, disposable);

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.55, 8), postMat);
      p.position.set(sx * postX, y + 1.275, 0);
      p.castShadow = true;
      p.userData.noBuildingFade = true;
      p.userData._sportsKit = true;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.55, 8), padMat);
      pad.position.set(sx * postX, y + 0.88, 0);
      pad.userData.noBuildingFade = true;
      pad.userData._sportsKit = true;
      grp.add(p, pad);

      // 红白标志杆（边线正上方伸出网顶 0.8m）
      for (let k = 0; k < 4; k++) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.20, 6), k % 2 === 0 ? antRed : antWht);
        ant.position.set(sx * courtW * 0.5, y + 2.38 + k * 0.20, 0);
        ant.userData.noBuildingFade = true;
        ant.userData._sportsKit = true;
        grp.add(ant);
      }
    }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(courtW + 0.8, 1.0), netMat);
    net.position.set(0, y + 1.92, 0);
    net.userData.skipNormalPass = true;
    net.userData.noBuildingFade = true;
    net.userData._sportsKit = true;
    grp.add(net);
  }

  parent.add(grp);
  return grp;
}

/**
 * 5) 标准 ITF 硬地网球场（蓝绿丙烯酸砂面 + 单双打边线/发球区 + 3D 网球网/中拉白带/绞线柱/裁判椅！）
 */
export function addStandardTennisCourt(parent, {
  cx = 0, cz = 0,
  padW = 16.5, padD = 30.0,
  courtW = 10.97, courtL = 23.77,
  rotY = 0,
  y = 0.145,
  thick = 0.055,
  colors = null,
  withNet = true,
  withChair = true,
  disposable = true,
  name = 'StandardTennisCourt',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const pal = {
    pad: colors?.pad || '#67896e',
    floor: colors?.floor || '#4a7099',
  };
  const PPM = 20;
  const cacheKey = `tennis:${padW.toFixed(2)}x${padD.toFixed(2)}:${courtW.toFixed(2)}x${courtL.toFixed(2)}:${pal.pad}:${pal.floor}`;
  const tex = cachedSportsTex(cacheKey, () => makeSportsDataTexture(padW * PPM, padD * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    const sc = Math.min(courtW / 10.97, courtL / 23.77);
    const hw = courtW * 0.5, hl = courtL * 0.5;
    const alleyW = 1.37 * sc, servDist = 6.40 * sc;

    ctx.fillStyle = pal.pad;
    ctx.fillRect(0, 0, cw, ch);
    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.fillStyle = pal.floor;
    ctx.fillRect(-m(hw), -m(hl), m(courtW), m(courtL));
    ctx.restore();

    applyMicroGranule(ctx, cw, ch, 10, 3199);

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.lineWidth = Math.max(1.45, 0.058 * PPM);
    ctx.strokeRect(-m(hw), -m(hl), m(courtW), m(courtL));
    const sw = hw - alleyW;
    ctx.beginPath();
    ctx.moveTo(-m(sw), -m(hl)); ctx.lineTo(-m(sw), m(hl));
    ctx.moveTo( m(sw), -m(hl)); ctx.lineTo( m(sw), m(hl));
    ctx.moveTo(-m(sw), -m(servDist)); ctx.lineTo(m(sw), -m(servDist));
    ctx.moveTo(-m(sw),  m(servDist)); ctx.lineTo(m(sw),  m(servDist));
    ctx.moveTo(0, -m(servDist)); ctx.lineTo(0, m(servDist));
    ctx.moveTo(0, -m(hl)); ctx.lineTo(0, -m(hl - 0.35 * sc));
    ctx.moveTo(0,  m(hl)); ctx.lineTo(0,  m(hl - 0.35 * sc));
    ctx.stroke();
    ctx.restore();
  }, { srgb: true, linear: true, disposable }), disposable);

  const sideMat = cachedSportsMat(`side:${pal.pad}`, { color: pal.pad, roughness: 0.88 }, disposable);
  const topMat = cachedSportsMat(`top:${cacheKey}`, { map: tex, roughness: 0.84, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(padW, thick, padD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  if (withNet) {
    const postX = courtW * 0.5 + 0.82;
    const postMat = cachedSportsMat('tn:post', { color: 0x264c38, roughness: 0.56, metalness: 0.18 }, disposable);
    const capMat = cachedSportsMat('tn:cap', { color: 0x22262c, roughness: 0.5 }, disposable);
    const whiteMat = cachedSportsMat('tn:wht', { color: 0xf4f6f8, roughness: 0.5 }, disposable);
    const netTex = cachedSportsTex('tn:netTex', () => {
      const t = createCourtNetDataTex('#f4f6f8', 'rgba(20, 24, 28, 0.85)', false);
      if (!disposable) { delete t.userData._disposableCampusTex; t.userData._sharedSingleton = true; }
      return t;
    }, disposable);
    const netMat = cachedSportsMat('tn:netMat', { map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 }, disposable);

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 1.08, 8), postMat);
      p.position.set(sx * postX, y + 0.54, 0); p.castShadow = true;
      p.userData.noBuildingFade = true; p.userData._sportsKit = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 8), capMat);
      cap.position.set(sx * postX, y + 1.10, 0);
      cap.userData.noBuildingFade = true; cap.userData._sportsKit = true;
      grp.add(p, cap);
    }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(postX * 2, 0.96), netMat);
    net.position.set(0, y + 0.50, 0);
    net.userData.skipNormalPass = true; net.userData.noBuildingFade = true; net.userData._sportsKit = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 0.03), whiteMat);
    strap.position.set(0, y + 0.50, 0);
    strap.userData.noBuildingFade = true; strap.userData._sportsKit = true;
    grp.add(net, strap);

    if (withChair && padW - courtW >= 3.2) {
      const chairX = postX + 0.72;
      const frameMat = makeMat({ color: 0xd8dee6, roughness: 0.48, metalness: 0.35 }, disposable);
      const seatMat = makeMat({ color: 0x2a5480, roughness: 0.76 }, disposable);
      for (const sx of [-0.28, 0.28]) {
        for (const sz of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.05), frameMat);
          leg.position.set(chairX + sx, y + 0.825, sz);
          leg.userData.noBuildingFade = true; leg.userData._sportsKit = true;
          grp.add(leg);
        }
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.58), seatMat);
      seat.position.set(chairX, y + 1.66, 0);
      seat.userData.noBuildingFade = true; seat.userData._sportsKit = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.58), seatMat);
      back.position.set(chairX + 0.28, y + 1.94, 0);
      back.userData.noBuildingFade = true; back.userData._sportsKit = true;
      grp.add(seat, back);
    }
  }

  parent.add(grp);
  return grp;
}

/**
 * 6) 体育场专用细密菱形钢丝围网（高密度纯 CPU DataTexture + 上中下三道横管 + 等距钢立柱 + 入口小门）
 */
export function addSportsChainlinkFence(parent, {
  minX, maxX, minZ, maxZ,
  height = 4.0,
  baseY = 0.12,
  postStep = 8.0,
  gateGapSouth = 2.6,
  postColor = 0x264438,
  disposable = true,
  name = 'StandardSportsFence',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const postMat = makeMat({ color: postColor, roughness: 0.56, metalness: 0.25 }, disposable);
  const baseTex = createChainlinkDataTex();

  const addSeg = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) return;
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    const yaw = Math.atan2(-dz, dx);

    const nTex = baseTex.clone();
    nTex.wrapS = THREE.RepeatWrapping;
    nTex.wrapT = THREE.RepeatWrapping;
    nTex.repeat.set(Math.max(1, Math.round(len * 0.85)), Math.max(1, Math.round(height * 0.85)));
    nTex.userData._disposableCampusTex = true;
    nTex.needsUpdate = true;
    const meshMat = makeMat({ map: nTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.85 }, disposable);

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, height), meshMat);
    panel.position.set(cx, baseY + height * 0.5, cz);
    panel.rotation.y = yaw;
    panel.userData.skipNormalPass = true;
    panel.userData.noBuildingFade = true;
    panel.userData._sportsKit = true;
    grp.add(panel);

    // 上/中/下三道横向钢管
    for (const ry of [0.10, height * 0.5, height - 0.06]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.065, 0.065), postMat);
      rail.position.set(cx, baseY + ry, cz);
      rail.rotation.y = yaw;
      rail.userData.noBuildingFade = true;
      rail.userData._sportsKit = true;
      grp.add(rail);
    }

    // 等距立柱
    const count = Math.max(2, Math.round(len / postStep));
    for (let i = 0; i <= count; i++) {
      const f = i / count;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, height + 0.12, 6), postMat);
      p.position.set(x0 + dx * f, baseY + (height + 0.12) * 0.5, z0 + dz * f);
      p.userData.noBuildingFade = true;
      p.userData._sportsKit = true;
      grp.add(p);
    }
  };

  // 北/西/东三面完整围合，南面中部留入口小门
  addSeg(minX, minZ, maxX, minZ);
  addSeg(minX, minZ, minX, maxZ);
  addSeg(maxX, minZ, maxX, maxZ);
  const midX = (minX + maxX) * 0.5;
  if (gateGapSouth > 0.5 && (maxX - minX) > gateGapSouth + 3.0) {
    addSeg(minX, maxZ, midX - gateGapSouth * 0.5, maxZ);
    addSeg(midX + gateGapSouth * 0.5, maxZ, maxX, maxZ);
  } else {
    addSeg(minX, maxZ, maxX, maxZ);
  }

  parent.add(grp);
  return grp;
}

/**
 * 7) 标准户外体能器械/专项训练 EPDM 塑胶地垫（带缓冲颗粒纹理 + 双色安全外框 + 器械分区线，告别裸纯色方块！）
 */
export function addStandardFitnessPad(parent, {
  cx = 0, cz = 0,
  w = 32.0, d = 16.0,
  rotY = 0,
  y = 0.140,
  thick = 0.085,
  colors = null,
  zones = 2,
  disposable = true,
  name = 'StandardFitnessPad',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const pal = {
    border: colors?.border || '#2e6f84',
    floor: colors?.floor || '#3d9ab2',
    zone: colors?.zone || '#348399',
    accent: colors?.accent || '#e5b842',
  };
  const PPM = 14;
  const cacheKey = `fitpad:${w.toFixed(1)}x${d.toFixed(1)}:${zones}:${pal.border}:${pal.floor}:${pal.zone}`;
  const tex = cachedSportsTex(cacheKey, () => makeSportsDataTexture(w * PPM, d * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    ctx.fillStyle = pal.border;
    ctx.fillRect(0, 0, cw, ch);
    const inset = m(0.9);
    ctx.fillStyle = pal.floor;
    ctx.fillRect(inset, inset, cw - inset * 2, ch - inset * 2);

    // 内部训练分区柔和块面
    const zCount = Math.max(1, zones);
    const innerW = cw - inset * 2;
    const innerH = ch - inset * 2;
    const zPad = m(0.65);
    const zW = (innerW - zPad * (zCount + 1)) / zCount;
    ctx.fillStyle = pal.zone;
    for (let i = 0; i < zCount; i++) {
      ctx.fillRect(inset + zPad + i * (zW + zPad), inset + zPad, zW, innerH - zPad * 2);
    }

    // EPDM 塑胶微颗粒肌理
    applyMicroGranule(ctx, cw, ch, 11, 9023);

    // 外围白线 + 安全区虚线与中轴折返刻度
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.lineWidth = Math.max(1.5, 0.08 * PPM);
    ctx.strokeRect(inset, inset, innerW, innerH);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = Math.max(1.4, 0.07 * PPM);
    ctx.setLineDash([m(0.45), m(0.32)]);
    for (let i = 0; i < zCount; i++) {
      ctx.strokeRect(inset + zPad + i * (zW + zPad), inset + zPad, zW, innerH - zPad * 2);
    }
    ctx.setLineDash([]);
    // 冲刺/灵敏折返圆点标
    ctx.fillStyle = 'rgba(252, 253, 255, 0.88)';
    const dotStep = m(3.2);
    for (let x = inset + m(2.0); x <= cw - inset - m(2.0); x += dotStep) {
      ctx.beginPath();
      ctx.arc(x, ch * 0.5, m(0.14), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { srgb: true, linear: true, disposable }), disposable);

  const sideMat = cachedSportsMat(`side:${pal.border}`, { color: pal.border, roughness: 0.88 }, disposable);
  const topMat = cachedSportsMat(`top:${cacheKey}`, { map: tex, roughness: 0.84, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  parent.add(grp);
  return grp;
}

/**
 * 8) 任意直线多开口细密菱形体育围网段（用于大型室外球场群精确避让通道/跑道/传送点，带透明菱形网面+三道横管+立柱！）
 */
export function addSportsChainlinkSegment(parent, {
  x0, z0, x1, z1,
  height = 3.8,
  baseY = 0.06,
  postStep = 6.5,
  gates = [],
  postColor = 0x264438,
  disposable = true,
  name = 'StandardSportsFenceSeg',
} = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const totalLen = Math.hypot(dx, dz);
  if (totalLen < 0.8) return null;

  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const ux = dx / totalLen, uz = dz / totalLen;
  const yaw = Math.atan2(-dz, dx);
  const postMat = cachedSportsMat(`fence:post:${postColor}`, { color: postColor, roughness: 0.56, metalness: 0.25 }, disposable);
  const railMat = cachedSportsMat('fence:rail', { color: 0x303a38, roughness: 0.62, metalness: 0.28 }, disposable);
  const baseTex = cachedSportsTex('fence:chainlinkBase', () => {
    const t = createChainlinkDataTex();
    if (!disposable) { delete t.userData._disposableCampusTex; t.userData._sharedSingleton = true; }
    return t;
  }, disposable);

  const sortedGates = (gates || []).slice().sort((a, b) => a[0] - b[0]);
  const segs = [];
  let cur = 0;
  for (const [g0, g1] of sortedGates) {
    if (g0 > cur + 0.5) segs.push([cur, Math.min(totalLen, g0)]);
    cur = Math.max(cur, g1);
  }
  if (cur < totalLen - 0.5) segs.push([cur, totalLen]);

  for (const [s0, s1] of segs) {
    const len = s1 - s0;
    if (len < 0.5) continue;
    const mid = (s0 + s1) * 0.5;
    const cx = x0 + ux * mid, cz = z0 + uz * mid;

    const repX = Math.max(1, Math.round(len * 0.85));
    const repY = Math.max(1, Math.round(height * 0.85));
    const matKey = `fence:mesh:${repX}x${repY}`;
    let panelMat = !disposable ? _sharedSportsMatCache.get(matKey) : null;
    if (!panelMat) {
      const nTex = baseTex.clone();
      nTex.wrapS = THREE.RepeatWrapping;
      nTex.wrapT = THREE.RepeatWrapping;
      nTex.repeat.set(repX, repY);
      if (disposable) nTex.userData._disposableCampusTex = true;
      else nTex.userData._sharedSingleton = true;
      nTex.needsUpdate = true;
      panelMat = makeMat({ map: nTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.85 }, disposable);
      if (!disposable) _sharedSportsMatCache.set(matKey, panelMat);
    }

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, height), panelMat);
    panel.position.set(cx, baseY + height * 0.5, cz);
    panel.rotation.y = yaw;
    panel.userData.skipNormalPass = true;
    panel.userData.noBuildingFade = true;
    panel.userData._sportsKit = true;
    grp.add(panel);

    for (const ry of [0.16, height * 0.5, height - 0.06]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.075, 0.075), railMat);
      rail.position.set(cx, baseY + ry, cz);
      rail.rotation.y = yaw;
      rail.userData.noBuildingFade = true;
      rail.userData._sportsKit = true;
      grp.add(rail);
    }

    const nPosts = Math.max(1, Math.round(len / postStep));
    for (let i = 0; i <= nPosts; i++) {
      const d = s0 + (i / nPosts) * len;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, height + 0.14, 6), postMat);
      p.position.set(x0 + ux * d, baseY + (height + 0.14) * 0.5, z0 + uz * d);
      p.userData.noBuildingFade = true;
      p.userData._sportsKit = true;
      grp.add(p);
    }
  }

  parent.add(grp);
  return grp;
}

/**
 * 7) 标准大学棒垒球场（纯 DataTexture 绿茵扇形外场 + 红土警戒道 + 红土内场钻石 + 白边线/四垒包/投手丘 + 3D 本垒护网！）
 *    默认本垒在西南角 (-hw+inset, +hd-inset)、外场朝东北方向展开（1:1 呼应清华紫荆棒球场真实朝向，可用 rotY 任意旋转）
 */
export function addStandardBaseballField(parent, {
  cx = 0, cz = 0,
  padW = 98, padD = 104,
  rotY = 0,
  y = 0.145,
  thick = 0.055,
  disposable = true,
  name = 'StandardBaseballField',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.position.set(cx, 0, cz);
  grp.rotation.y = rotY;
  grp.userData.noBuildingFade = true;
  grp.userData._sportsKit = true;

  const PPM = 8;
  const tex = makeSportsDataTexture(padW * PPM, padD * PPM, (ctx, cw, ch) => {
    const m = (v) => v * PPM;
    // 1) 底层深绿修剪条纹草坪
    ctx.fillStyle = '#4a7a34';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    const stripePx = m(6.0);
    for (let sx = 0; sx < cw; sx += stripePx * 2) {
      ctx.fillRect(sx, 0, stripePx, ch);
    }

    // 本垒坐标（贴 SW 内退 15m，外场向 NE 展开：+X 为右外场/一垒侧，-Z 为左外场/三垒侧）
    const hx = m(15.5);
    const hz = ch - m(15.5);
    const outR = m(Math.min(padW, padD) - 19.5);
    const warnW = m(4.2);
    const infR = m(30.5);
    const baseD = m(25.0);

    // 2) 外场扇形红土警戒道（圆弧 + 两侧边道）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx, hz);
    ctx.arc(hx, hz, outR, -Math.PI * 0.5, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#9c4e36';
    ctx.fill();

    // 3) 外场扇形鲜亮球场绿茵（内缩警戒道）
    ctx.beginPath();
    ctx.moveTo(hx, hz);
    ctx.arc(hx, hz, outR - warnW, -Math.PI * 0.5, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#538a3b';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let sx = 0; sx < cw + ch; sx += stripePx * 2) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + stripePx, 0);
      ctx.lineTo(sx + stripePx - ch, ch);
      ctx.lineTo(sx - ch, ch);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4) 内场经典红土弧 + 本垒半圆打击区
    ctx.fillStyle = '#a85a3d';
    ctx.beginPath();
    ctx.moveTo(hx, hz);
    ctx.arc(hx, hz, infR, -Math.PI * 0.5, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, hz, m(7.8), 0, Math.PI * 2);
    ctx.fill();

    // 5) 内场中心绿草菱形（让开四条红土跑垒通道）
    ctx.fillStyle = '#568f3d';
    ctx.beginPath();
    ctx.moveTo(hx + m(4.2), hz - m(4.2));
    ctx.lineTo(hx + baseD - m(3.2), hz - m(3.2));
    ctx.lineTo(hx + baseD - m(3.2), hz - baseD + m(3.2));
    ctx.lineTo(hx + m(3.2), hz - baseD + m(3.2));
    ctx.closePath();
    ctx.fill();

    // 6) 投手丘（内场中心红土圆丘 + 白投手板）
    const px = hx + baseD * 0.5;
    const pz = hz - baseD * 0.5;
    ctx.fillStyle = '#b46546';
    ctx.beginPath();
    ctx.arc(px, pz, m(2.8), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px - m(0.5), pz - m(0.2), m(1.0), m(0.4));

    // 7) 边线（Foul Lines）与四个白色垒包
    ctx.strokeStyle = 'rgba(248,250,252,0.92)';
    ctx.lineWidth = Math.max(1.8, m(0.18));
    ctx.beginPath();
    ctx.moveTo(hx, hz);
    ctx.lineTo(hx + outR, hz);
    ctx.moveTo(hx, hz);
    ctx.lineTo(hx, hz - outR);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    const bSz = m(1.1);
    for (const [bx, bz] of [
      [hx, hz],
      [hx + baseD, hz],
      [hx + baseD, hz - baseD],
      [hx, hz - baseD],
    ]) {
      ctx.fillRect(bx - bSz * 0.5, bz - bSz * 0.5, bSz, bSz);
    }

    applyMicroGranule(ctx, cw, ch, 8, 7791);
  }, { srgb: true, linear: true });

  const sideMat = makeMat({ color: 0x456e30, roughness: 0.92 }, disposable);
  const topMat = makeMat({ map: tex, roughness: 0.88, metalness: 0.0 }, disposable);
  topMat.userData._noUvCheck = true;

  const slab = new THREE.Mesh(new THREE.BoxGeometry(padW, thick, padD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  slab.position.y = y - thick * 0.5;
  slab.receiveShadow = true;
  slab.userData.noBuildingFade = true;
  slab.userData._sportsKit = true;
  grp.add(slab);

  // 本垒后侧简洁 3D 弧形护网立柱（SW 角 5 根深灰钢柱+横梁，清晰可辨棒垒球场特色）
  const hw = padW * 0.5, hd = padD * 0.5;
  const hxW = -hw + 15.5, hzW = hd - 15.5;
  const postMat = cachedSportsMat('bb:post', { color: 0x3b4856, roughness: 0.52, metalness: 0.3 }, disposable);
  const backPts = [];
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI * 0.45 + (i / 4) * (Math.PI * 0.60);
    backPts.push([hxW + Math.cos(a) * 10.5, hzW + Math.sin(a) * 10.5]);
  }
  for (const [bx, bz] of backPts) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.2, 6), postMat);
    p.position.set(bx, y + 2.1, bz);
    p.castShadow = true;
    p.userData.noBuildingFade = true;
    p.userData._sportsKit = true;
    grp.add(p);
  }
  for (let i = 0; i < backPts.length - 1; i++) {
    grp.add(createRod([backPts[i][0], y + 4.1, backPts[i][1]], [backPts[i + 1][0], y + 4.1, backPts[i + 1][1]], 0.06, postMat, false));
  }

  parent.add(grp);
  return grp;
}
