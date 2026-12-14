import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 开源共享 3D 水系阶梯跌水、阶梯亲水驳岸与复杂曲线描摹绿地原语库（campus-water-kit.js）
 *
 * 严格遵循《高精度1比1校园建模工作方法.md》与《美术规范.md》：
 *   - 零自定义 GLSL Shader、零高光闪烁、全哑光水彩风；
 *   - 有高差水面一律用多级阶梯跌水面构筑（石堰坎 + 逐级递降水面 + 唇口细白水花线 + 收口侧墙 + 湖石）；
 *   - 下沉湿地池盆与水岸支持阶梯亲水石阶退台；
 *   - 复杂异形绿地支持向心 Catmull-Rom 48–96 段高精描摹 + 多孔镂空 + 连续斜接包边。
 */

function _sampleCatmullXZ(ptsXZ, segments = 48, closed = true) {
  if (!ptsXZ || ptsXZ.length < 2) return ptsXZ ? ptsXZ.map((p) => [p[0], p[1]]) : [];
  const curve = new THREE.CatmullRomCurve3(
    ptsXZ.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    closed,
    'centripetal',
    0.5
  );
  const raw = curve.getPoints(segments);
  const out = raw.map((v) => [v.x, v.z]);
  if (closed && out.length > 1) {
    const first = out[0], last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-3) out.pop();
  }
  return out;
}

function _signedAreaXZ(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return a * 0.5;
}

/**
 * 沿封闭多边形构造连续斜接环形包边带（支持内缩/外扩任意偏移，零缺口零转角撕裂！）
 */
export function buildClosedMiterBandGeo(polyXZ, innerOff, outerOff, yBot, yTop) {
  const pts = _signedAreaXZ(polyXZ) < 0 ? [...polyXZ].reverse() : polyXZ;
  const n = pts.length;
  const inRing = [];
  const outRing = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    let dx1 = cur[0] - prev[0], dz1 = cur[1] - prev[1];
    let dx2 = next[0] - cur[0], dz2 = next[1] - cur[1];
    const l1 = Math.hypot(dx1, dz1) || 1;
    const l2 = Math.hypot(dx2, dz2) || 1;
    dx1 /= l1; dz1 /= l1;
    dx2 /= l2; dz2 /= l2;
    // 在 XZ 平面（CCW）向外法线为 (dz, -dx)
    const n1x = dz1, n1z = -dx1;
    const n2x = dz2, n2z = -dx2;
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz);
    let miterScale = 1.0;
    if (ml < 1e-4) {
      mx = n1x; mz = n1z;
    } else {
      mx /= ml; mz /= ml;
      const dot = mx * n1x + mz * n1z;
      miterScale = Math.min(2.0, 1.0 / Math.max(0.5, dot));
    }
    inRing.push([cur[0] + mx * innerOff * miterScale, cur[1] + mz * innerOff * miterScale]);
    outRing.push([cur[0] + mx * outerOff * miterScale, cur[1] + mz * outerOff * miterScale]);
  }

  const pos = [];
  const uvs = [];
  const pushQuad = (a, b, c, d) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(a[0] * 0.25, a[2] * 0.25, b[0] * 0.25, b[2] * 0.25, c[0] * 0.25, c[2] * 0.25);
    uvs.push(a[0] * 0.25, a[2] * 0.25, c[0] * 0.25, c[2] * 0.25, d[0] * 0.25, d[2] * 0.25);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const i0 = inRing[i], i1 = inRing[j];
    const o0 = outRing[i], o1 = outRing[j];
    // 顶面
    pushQuad([i0[0], yTop, i0[1]], [i1[0], yTop, i1[1]], [o1[0], yTop, o1[1]], [o0[0], yTop, o0[1]]);
    // 外立面
    pushQuad([o0[0], yTop, o0[1]], [o1[0], yTop, o1[1]], [o1[0], yBot, o1[1]], [o0[0], yBot, o0[1]]);
    // 内立面
    pushQuad([i1[0], yTop, i1[1]], [i0[0], yTop, i0[1]], [i0[0], yBot, i0[1]], [i1[0], yBot, i1[1]]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 沿开放折线构造连续斜接条带（用于随曲折河岸蜿蜒的石砌驳岸压顶、曲线亲水步廊、曲线石缘，自动在桥口/支流口断开！）
 * leftOff / rightOff 按沿 path 行进方向的右侧法线 (+dz, -dx) 偏移（确保 rightOff > leftOff）。
 */
export function buildOpenMiterBandGeo(pathXZ, leftOff, rightOff, yBot, yTop) {
  if (!pathXZ || pathXZ.length < 2) return null;
  const n = pathXZ.length;
  const lRing = [];
  const rRing = [];
  for (let i = 0; i < n; i++) {
    let n1x, n1z, n2x, n2z;
    if (i === 0) {
      const dx = pathXZ[1][0] - pathXZ[0][0], dz = pathXZ[1][1] - pathXZ[0][1];
      const l = Math.hypot(dx, dz) || 1;
      n1x = n2x = dz / l; n1z = n2z = -dx / l;
    } else if (i === n - 1) {
      const dx = pathXZ[n - 1][0] - pathXZ[n - 2][0], dz = pathXZ[n - 1][1] - pathXZ[n - 2][1];
      const l = Math.hypot(dx, dz) || 1;
      n1x = n2x = dz / l; n1z = n2z = -dx / l;
    } else {
      let dx1 = pathXZ[i][0] - pathXZ[i - 1][0], dz1 = pathXZ[i][1] - pathXZ[i - 1][1];
      let dx2 = pathXZ[i + 1][0] - pathXZ[i][0], dz2 = pathXZ[i + 1][1] - pathXZ[i][1];
      const l1 = Math.hypot(dx1, dz1) || 1, l2 = Math.hypot(dx2, dz2) || 1;
      dx1 /= l1; dz1 /= l1; dx2 /= l2; dz2 /= l2;
      n1x = dz1; n1z = -dx1; n2x = dz2; n2z = -dx2;
    }
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz);
    let ms = 1.0;
    if (ml < 1e-4) { mx = n1x; mz = n1z; }
    else { mx /= ml; mz /= ml; ms = Math.min(2.0, 1.0 / Math.max(0.5, mx * n1x + mz * n1z)); }
    lRing.push([pathXZ[i][0] + mx * leftOff * ms, pathXZ[i][1] + mz * leftOff * ms]);
    rRing.push([pathXZ[i][0] + mx * rightOff * ms, pathXZ[i][1] + mz * rightOff * ms]);
  }
  const pos = [];
  const uvs = [];
  const pushQuad = (a, b, c, d) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(a[0] * 0.25, a[2] * 0.25, b[0] * 0.25, b[2] * 0.25, c[0] * 0.25, c[2] * 0.25);
    uvs.push(a[0] * 0.25, a[2] * 0.25, c[0] * 0.25, c[2] * 0.25, d[0] * 0.25, d[2] * 0.25);
  };
  for (let i = 0; i < n - 1; i++) {
    const l0 = lRing[i], l1 = lRing[i + 1], r0 = rRing[i], r1 = rRing[i + 1];
    pushQuad([l0[0], yTop, l0[1]], [l1[0], yTop, l1[1]], [r1[0], yTop, r1[1]], [r0[0], yTop, r0[1]]);
    pushQuad([r0[0], yTop, r0[1]], [r1[0], yTop, r1[1]], [r1[0], yBot, r1[1]], [r0[0], yBot, r0[1]]);
    pushQuad([l1[0], yTop, l1[1]], [l0[0], yTop, l0[1]], [l0[0], yBot, l0[1]], [l1[0], yBot, l1[1]]);
  }
  // 封口端面
  pushQuad([rRing[0][0], yTop, rRing[0][1]], [rRing[0][0], yBot, rRing[0][1]], [lRing[0][0], yBot, lRing[0][1]], [lRing[0][0], yTop, lRing[0][1]]);
  pushQuad([lRing[n - 1][0], yTop, lRing[n - 1][1]], [lRing[n - 1][0], yBot, lRing[n - 1][1]], [rRing[n - 1][0], yBot, rRing[n - 1][1]], [rRing[n - 1][0], yTop, rRing[n - 1][1]]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

const _sharedMats = {};
function _getSharedCascadeMat(key, opts) {
  if (!_sharedMats[key]) {
    const m = new THREE.MeshStandardMaterial(opts);
    m.userData._noVColBake = true;
    _sharedMats[key] = m;
  }
  return _sharedMats[key];
}

/**
 * 原语 W1：有高差水面「阶梯状跌水堰 / 亲水叠水台」（addSteppedWaterCascade）
 *
 * 将高水位渠面（topY）通过 steps 级精细花岗岩叠水台阶平滑过渡至低水位湖/运河（botY）：
 *   - 两侧花岗岩收口护翼墙；
 *   - 逐级下降的石坎堰顶 + 水平阶梯水面片 + 每级跌落唇口细白水花带 + 跌水微坡水幕；
 *   - 彻底消除高低水面交界处的薄片悬空与生硬断口！
 */
export function addSteppedWaterCascade(parent, {
  startXZ,
  endXZ,
  width = 5.0,
  topY = 0.122,
  botY = -0.24,
  steps = 4,
  stoneMat = null,
  waterMat = null,
  foamMat = null,
  cheekW = 0.55,
  cheekExtraH = 0.12,
  addBoulders = true,
} = {}) {
  if (!parent || !startXZ || !endXZ) return null;
  const dx = endXZ[0] - startXZ[0];
  const dz = endXZ[1] - startXZ[1];
  const len = Math.max(1.2, Math.hypot(dx, dz));
  const rotY = Math.atan2(-dz, dx);
  const cx = (startXZ[0] + endXZ[0]) * 0.5;
  const cz = (startXZ[1] + endXZ[1]) * 0.5;

  const sMat = stoneMat || _getSharedCascadeMat('weirStone', { color: 0xbac0c4, roughness: 0.92, metalness: 0.0 });
  const wMat = waterMat || _getSharedCascadeMat('weirWater', { color: 0x4ca69a, roughness: 0.42, metalness: 0.0 });
  const fMat = foamMat || _getSharedCascadeMat('weirFoam', {
    color: 0xeef8f9, roughness: 0.55, metalness: 0.0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const bMat = _getSharedCascadeMat('weirBoulder', { color: 0x8e9597, roughness: 0.94, metalness: 0.0 });

  const g = new THREE.Group();
  g.name = 'SteppedWaterCascade';
  g.position.set(cx, 0, cz);
  g.rotation.y = rotY;
  g.userData.noBuildingFade = true;

  const addBox = (lx, ly, lz, w, h, d, mat, recv = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = false;
    m.receiveShadow = recv;
    m.userData.noBuildingFade = true;
    g.add(m);
    return m;
  };

  const n = Math.max(2, Math.round(steps));
  const stepRun = len / n;
  const dropTotal = topY - botY;
  const baseFloor = Math.min(topY, botY) - 0.55;

  for (let i = 0; i < n; i++) {
    const xStart = -len * 0.5 + i * stepRun;
    const xMid = xStart + stepRun * 0.5;
    const frac = i / n;
    const nextFrac = (i + 1) / n;
    const tierWaterY = topY - dropTotal * (frac + 0.15 / n);
    const sillTopY = tierWaterY - 0.022;
    const nextWaterY = topY - dropTotal * nextFrac;

    // 1. 阶梯石坎底基（扎实插至水底 baseFloor，零悬空！）
    const stoneH = Math.max(0.08, sillTopY - baseFloor);
    addBox(xMid, baseFloor + stoneH * 0.5, 0, stepRun + 0.06, stoneH, width + cheekW * 1.4, sMat, true);

    // 2. 本级水平阶梯水面片（略宽于跌水堰唇、与前后级无闪烁衔接）
    const waterThick = 0.042;
    addBox(xMid, tierWaterY - waterThick * 0.5, 0, stepRun + 0.04, waterThick, width, wMat, true);

    // 3. 阶梯跌水竖向薄水幕 + 唇口细白水花线（展现阶梯叠水动态层次！）
    const fallH = Math.max(0.04, tierWaterY - nextWaterY);
    const lipX = xStart + stepRun;
    addBox(lipX, nextWaterY + fallH * 0.5, 0, 0.12, fallH + 0.03, width - 0.08, wMat, false);
    addBox(lipX - 0.04, tierWaterY + 0.012, 0, 0.18, 0.018, width - 0.14, fMat, false);
    if (i < n - 1) {
      addBox(lipX + 0.14, nextWaterY + 0.012, 0, 0.24, 0.016, width - 0.20, fMat, false);
    }

    // 4. 两侧同步逐级下降的阶梯石护翼矮墙
    const cheekTop = tierWaterY + cheekExtraH;
    const cheekH = Math.max(0.14, cheekTop - baseFloor);
    for (const sgn of [-1, 1]) {
      addBox(xMid, baseFloor + cheekH * 0.5, sgn * (width * 0.5 + cheekW * 0.5), stepRun + 0.04, cheekH, cheekW, sMat, true);
    }
  }

  // 5. 出口两侧自然叠石收口（柔和融入下沉荷塘/运河岸线）
  if (addBoulders) {
    const bGeo = new THREE.DodecahedronGeometry(0.62, 1);
    for (const sgn of [-1, 1]) {
      const b = new THREE.Mesh(bGeo, bMat);
      b.position.set(len * 0.5 - 0.15, botY + 0.22, sgn * (width * 0.5 + cheekW * 0.65));
      b.scale.set(1.15, 0.62, 0.95);
      b.rotation.set(0.1 * sgn, sgn * 1.1, -0.08);
      b.receiveShadow = true;
      b.userData.noBuildingFade = true;
      g.add(b);
    }
  }

  parent.add(g);
  return g;
}

/**
 * 原语 W2：下沉湿地荷塘 / 人工湖「多级阶梯状亲水石阶驳岸」（addSteppedPondTerrace）
 *
 * 沿任意复杂曲线湖岸生成 2~3 级向水心递降的亲水台阶石岸（草坪压顶 → 干石阶 → 湿石亲水台），
 * 赋予下沉水面清晰的建筑高差层次与立体感，且自动避开观景木平台与桥梁落脚区！
 */
export function addSteppedPondTerrace(parent, {
  polyPts,
  segments = 56,
  topY = 0.092,
  waterY = -0.22,
  tiers = 2,
  stepW = 0.55,
  dryStoneMat = null,
  wetStoneMat = null,
  copingMat = null,
} = {}) {
  if (!parent || !polyPts || polyPts.length < 3) return null;
  const smooth = _sampleCatmullXZ(polyPts, segments, true);
  const dMat = dryStoneMat || _getSharedCascadeMat('bankDry', { color: 0xc8ccca, roughness: 0.90, metalness: 0.0 });
  const wMat = wetStoneMat || _getSharedCascadeMat('bankWet', { color: 0x8c9694, roughness: 0.88, metalness: 0.0 });
  const cMat = copingMat || _getSharedCascadeMat('bankCoping', { color: 0xd8dcd8, roughness: 0.86, metalness: 0.0 });

  const g = new THREE.Group();
  g.name = 'SteppedPondTerrace';
  g.userData.noBuildingFade = true;

  // 1. 岸沿齐平浅灰细石压顶（外扩 +0.34m 严盖草岸边缘零锯齿）
  const copingGeo = buildClosedMiterBandGeo(smooth, -0.04, 0.34, topY - 0.12, topY + 0.018);
  const copingMesh = new THREE.Mesh(copingGeo, cMat);
  copingMesh.receiveShadow = true;
  copingMesh.userData.noBuildingFade = true;
  g.add(copingMesh);

  // 2. 向水心逐级递降的阶梯亲水石阶（innerOff 为负表示朝多边形内部收缩进水盆！）
  const drop = topY - waterY;
  const n = Math.max(1, Math.min(3, Math.round(tiers)));
  for (let i = 0; i < n; i++) {
    const tTop = topY - drop * ((i + 0.55) / (n + 0.35));
    const tBot = waterY - 0.45;
    const outerOff = -i * stepW;
    const innerOff = -(i + 1) * stepW;
    const tierGeo = buildClosedMiterBandGeo(smooth, innerOff, outerOff + 0.04, tBot, tTop);
    const tierMesh = new THREE.Mesh(tierGeo, i === n - 1 ? wMat : dMat);
    tierMesh.receiveShadow = true;
    tierMesh.userData.noBuildingFade = true;
    g.add(tierMesh);
  }

  parent.add(g);
  return g;
}

/**
 * 原语 W3：复杂曲线绿地严格描摹原语（addComplexTracedLawn）
 *
 * 直接基于 1:1 描摹控制点生成 48–96 段平滑复杂曲线草坪（支持镂空孔洞）+ 连续斜接石缘/变色包边 + 可选柔缓微地形草丘！
 */
export function addComplexTracedLawn(parent, {
  outerPts,
  holesPts = [],
  segments = 64,
  topY = 0.105,
  thickness = 0.085,
  lawnMat = null,
  curbStyle = 'raised_curb', // 'raised_curb' | 'flush_color_band' | 'seat_wall' | 'none'
  curbMat = null,
  curbW = 0.34,
  moundH = 0.0,
  moundScale = 0.72,
} = {}) {
  if (!parent || !outerPts || outerPts.length < 3) return null;
  const smoothOuter = _sampleCatmullXZ(outerPts, segments, true);
  const g = new THREE.Group();
  g.name = 'ComplexTracedLawn';
  g.userData.noBuildingFade = true;

  const lMat = lawnMat || _getSharedCascadeMat('tracedLawn', { color: 0x6ea856, roughness: 0.94, metalness: 0.0 });
  const cMat = curbMat || _getSharedCascadeMat(
    curbStyle === 'flush_color_band' ? 'curbFlush' : 'curbRaised',
    { color: curbStyle === 'flush_color_band' ? 0xb4bab6 : 0xd5d8d4, roughness: 0.88, metalness: 0.0 }
  );
  cMat.userData = cMat.userData || {};
  cMat.userData._isCurb = true;

  const shape = new THREE.Shape();
  shape.moveTo(smoothOuter[0][0], -smoothOuter[0][1]);
  for (let i = 1; i < smoothOuter.length; i++) shape.lineTo(smoothOuter[i][0], -smoothOuter[i][1]);
  shape.closePath();

  for (const hPts of holesPts) {
    if (!hPts || hPts.length < 3) continue;
    const sh = _sampleCatmullXZ(hPts, Math.max(28, Math.round(segments * 0.7)), true);
    const hole = new THREE.Path();
    hole.moveTo(sh[0][0], -sh[0][1]);
    for (let i = 1; i < sh.length; i++) hole.lineTo(sh[i][0], -sh[i][1]);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
  const mesh = new THREE.Mesh(geo, lMat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = topY - thickness;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.noBuildingFade = true;
  g.add(mesh);

  if (curbStyle && curbStyle !== 'none') {
    const topOff = curbStyle === 'seat_wall' ? 0.38 : (curbStyle === 'flush_color_band' ? 0.012 : 0.048);
    const bandH = curbStyle === 'seat_wall' ? 0.44 : (curbStyle === 'flush_color_band' ? 0.036 : 0.095);
    const bandW = curbStyle === 'seat_wall' ? 0.46 : curbW;
    const yTop = topY + topOff;
    const yBot = Math.max(0.03, yTop - bandH);
    const curbGeo = buildClosedMiterBandGeo(smoothOuter, -0.02, bandW, yBot, yTop);
    const curbMesh = new THREE.Mesh(curbGeo, cMat);
    curbMesh.castShadow = curbStyle === 'seat_wall';
    curbMesh.receiveShadow = true;
    curbMesh.userData.noBuildingFade = true;
    g.add(curbMesh);
  }

  if (moundH > 0.02 && holesPts.length === 0) {
    let cx = 0, cz = 0;
    for (const [px, pz] of smoothOuter) { cx += px; cz += pz; }
    cx /= smoothOuter.length; cz /= smoothOuter.length;
    const mShape = new THREE.Shape();
    for (let i = 0; i < smoothOuter.length; i++) {
      const mx = cx + (smoothOuter[i][0] - cx) * moundScale;
      const mz = cz + (smoothOuter[i][1] - cz) * moundScale;
      if (i === 0) mShape.moveTo(mx, -mz);
      else mShape.lineTo(mx, -mz);
    }
    mShape.closePath();
    const mGeo = new THREE.ExtrudeGeometry(mShape, { depth: moundH + 0.02, bevelEnabled: false, curveSegments: 4 });
    const mMesh = new THREE.Mesh(mGeo, lMat);
    mMesh.rotation.x = -Math.PI * 0.5;
    mMesh.position.y = topY - 0.02;
    mMesh.receiveShadow = true;
    mMesh.userData.noBuildingFade = true;
    g.add(mMesh);
  }

  parent.add(g);
  return g;
}

/**
 * 原语 W4：自然水系与复杂绿地「非规整弧线真实度」硬性自动审计器（auditOrganicWaterAndLawns）
 *
 * 强制落实《高精度1比1校园建模工作方法.md》硬性检查项：
 *   1. 外围环校河道与自然水系严禁出现死直矩形长边（单段或共线连续直线段 > maxStraightRunM 即 FAIL）；
 *   2. 标记为自然/异形/公园/河岸的绿地严禁退化为 4 角方盒子或控制点过少（< minLawnPts 即 FAIL）；
 *   3. 存在高差的水面交汇处必须配置阶梯跌水堰（steps >= 2）。
 */
export function auditOrganicWaterAndLawns({
  riverBanks = [],   // [{ id, pts: [[x,z],...], closed?: bool, maxStraightRunM?: 55 }]
  organicLawns = [], // [{ id, pts: [[x,z],...], minPts?: 8 }]
  cascades = [],     // [{ id, topY, botY, steps }]
} = {}) {
  const errors = [];
  const warnings = [];

  const measureMaxCollinearRun = (pts, closed) => {
    if (!pts || pts.length < 2) return { maxRun: 0, totalLen: 0, straightLen: 0 };
    const n = pts.length;
    const segCount = closed ? n : n - 1;
    let totalLen = 0;
    let maxRun = 0;
    let curRun = 0;
    let prevAngle = null;
    let straightLen = 0;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz);
      if (l < 1e-4) continue;
      totalLen += l;
      const ang = Math.atan2(dz, dx);
      let dAng = prevAngle === null ? 0 : Math.abs(ang - prevAngle);
      if (dAng > Math.PI) dAng = 2 * Math.PI - dAng;
      // 夹角 < 1.2° 视为共线死直线！
      if (prevAngle !== null && dAng < (1.2 * Math.PI) / 180) {
        curRun += l;
      } else {
        if (curRun > 45) straightLen += curRun;
        curRun = l;
      }
      if (curRun > maxRun) maxRun = curRun;
      prevAngle = ang;
    }
    if (curRun > 45) straightLen += curRun;
    return { maxRun, totalLen, straightLen };
  };

  for (const rb of riverBanks) {
    const pts = rb.pts || [];
    const lim = rb.maxStraightRunM ?? 55;
    if (pts.length < 14) {
      errors.push(`OUTER_WATER_TOO_FEW_PTS:${rb.id}(${pts.length}<14)`);
      continue;
    }
    const { maxRun, totalLen, straightLen } = measureMaxCollinearRun(pts, !!rb.closed);
    if (maxRun > lim) {
      errors.push(`OUTER_WATER_TOO_RIGID_STRAIGHT:${rb.id}(maxStraight=${maxRun.toFixed(1)}m>${lim}m)`);
    }
    if (totalLen > 0 && straightLen / totalLen > 0.45) {
      warnings.push(`OUTER_WATER_HIGH_STRAIGHT_RATIO:${rb.id}(${((straightLen / totalLen) * 100).toFixed(0)}%)`);
    }
  }

  for (const lw of organicLawns) {
    const pts = lw.pts || [];
    const minPts = lw.minPts ?? 8;
    if (pts.length < minPts) {
      errors.push(`ORGANIC_LAWN_OVER_REGULAR:${lw.id}(pts=${pts.length}<${minPts})`);
    }
    // 检测是否近似轴对齐矩形（4 角或几乎全为 90° 拐角）
    if (pts.length >= 4 && pts.length <= 6) {
      errors.push(`ORGANIC_LAWN_BOX_DETECTED:${lw.id}(pts=${pts.length})`);
    }
  }

  for (const c of cascades) {
    if (Math.abs((c.topY ?? 0) - (c.botY ?? 0)) > 0.08 && (!c.steps || c.steps < 2)) {
      errors.push(`WATER_DROP_MISSING_STEPPED_CASCADE:${c.id}`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * 开源标准「任意夹角路口 / 车口圆角倒角套件」（addRoundedIntersectionCorner）
 *   - 严格遵循「所有十字/丁字/车口人行道必须做圆角」规范，支持正交(90°)与任意斜交道路（如白马湖 -29° 路口）！
 *   - 一次无重叠生成：
 *       1) 凹圆弧沥青倒角块（严落主干道外侧，0mm 重叠零闪烁）；
 *       2) C1 切向顺接的弧形花岗岩路缘石（宽 curbW=0.28m）；
 *       3) C1 切向顺接的弧形花岗岩人行道（内径 R - sidewalkW，外径 R - curbW，与直线人行道毫米级对接！）。
 *
 * @param {THREE.Object3D} parent
 * @param {Object} opts
 * @param {number} opts.vx       两条车行道外边线的理论交点 X（即 90°/斜角尖角顶点）
 * @param {number} opts.vz       两条车行道外边线的理论交点 Z
 * @param {[number,number]} opts.dirA  从尖角沿道路 A 边线向外延伸的单位方向向量 [dx, dz]
 * @param {[number,number]} opts.dirB  从尖角沿道路 B 边线向外延伸的单位方向向量 [dx, dz]
 * @param {number} [opts.radius=5.5]   圆角半径 R（主路口 ≥ 4.5m，车行入口 ≥ 2.5m）
 * @param {number} [opts.sidewalkW=2.2] 人行道宽
 * @param {number} [opts.curbW=0.30]    路缘石宽
 * @param {number} [opts.roadY=0.085]   沥青顶高
 * @param {number} [opts.sidewalkY=0.140] 人行道顶高
 * @param {number} [opts.curbY=0.165]   路缘石顶高
 * @param {THREE.Material} opts.asphaltMat
 * @param {THREE.Material} opts.sidewalkMat
 * @param {THREE.Material} opts.curbMat
 * @param {number} [opts.segments=12]
 */
export function addRoundedIntersectionCorner(parent, {
  vx, vz,
  dirA, dirB,
  radius = 5.5,
  sidewalkW = 2.2,
  curbW = 0.30,
  roadY = 0.085,
  sidewalkY = 0.140,
  curbY = 0.165,
  asphaltMat = null,
  sidewalkMat = null,
  curbMat = null,
  fillCornerPocket = false,
  asphaltTuck = 0,
  segments = 12,
  name = 'RoundedIntersectionCorner',
} = {}) {
  const la = Math.hypot(dirA[0], dirA[1]) || 1;
  const lb = Math.hypot(dirB[0], dirB[1]) || 1;
  const ax = dirA[0] / la, az = dirA[1] / la;
  const bx = dirB[0] / lb, bz = dirB[1] / lb;
  const dot = Math.max(-0.98, Math.min(0.98, ax * bx + az * bz));
  const halfAng = Math.acos(dot) * 0.5;
  const sinHalf = Math.sin(halfAng);
  const tanHalf = Math.tan(halfAng);
  if (sinHalf < 0.08 || tanHalf < 0.08) return null;

  // 角平分线单位向量，圆心位于角平分线距顶点 R / sin(halfAng)，切点距顶点 tDist = R / tan(halfAng)
  let bisX = ax + bx, bisZ = az + bz;
  const bisL = Math.hypot(bisX, bisZ) || 1;
  bisX /= bisL; bisZ /= bisL;

  const tDist = radius / tanHalf;
  const cDist = radius / sinHalf;
  const cx = vx + bisX * cDist;
  const cz = vz + bisZ * cDist;
  const taX = vx + ax * tDist, taZ = vz + az * tDist;
  const tbX = vx + bx * tDist, tbZ = vz + bz * tDist;

  // 在 Shape 坐标系 (x, y = -z) 中求圆心指向切点 A/B 的极角，取较短弧
  let a0 = Math.atan2(-(taZ - cz), taX - cx);
  let a1 = Math.atan2(-(tbZ - cz), tbX - cx);
  let da = a1 - a0;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;

  const ptOnArc = (t, r) => {
    const a = a0 + da * t;
    return [cx + Math.cos(a) * r, -cz + Math.sin(a) * r];
  };

  const extrudeXZ = (shape, topY, thick, mat, meshName) => {
    if (!mat) return null;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = meshName;
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.y = topY - thick;
    mesh.receiveShadow = true;
    mesh.userData.noBuildingFade = true;
    parent.add(mesh);
    return mesh;
  };

  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  // 1) 凹圆弧沥青倒角块（支持 asphaltTuck 向两侧直路下方内探 0.35–0.45m，彻底封死曲线路缘处的 2cm 透绿微缝！）
  if (asphaltMat) {
    const fSh = new THREE.Shape();
    const [p0x, p0y] = ptOnArc(0, radius);
    const [pNx, pNy] = ptOnArc(1, radius);
    if (asphaltTuck > 1e-4) {
      const ix = vx - (ax + bx) * asphaltTuck;
      const iz = vz - (az + bz) * asphaltTuck;
      fSh.moveTo(ix, -iz);
      fSh.lineTo(p0x - bx * asphaltTuck, p0y + bz * asphaltTuck);
      fSh.lineTo(p0x, p0y);
      for (let i = 1; i <= segments; i++) {
        const [px, py] = ptOnArc(i / segments, radius);
        fSh.lineTo(px, py);
      }
      fSh.lineTo(pNx - ax * asphaltTuck, pNy + az * asphaltTuck);
    } else {
      fSh.moveTo(vx, -vz);
      fSh.lineTo(p0x, p0y);
      for (let i = 1; i <= segments; i++) {
        const [px, py] = ptOnArc(i / segments, radius);
        fSh.lineTo(px, py);
      }
    }
    fSh.closePath();
    extrudeXZ(fSh, roadY, Math.min(0.085, roadY), asphaltMat, `${name}_AsphaltFillet`);
  }

  // 2) 弧形路缘石（r ∈ [radius - curbW, radius]）
  const rCurbIn = Math.max(0.4, radius - curbW);
  if (curbMat && curbW > 0.05) {
    const cSh = new THREE.Shape();
    const [s0x, s0y] = ptOnArc(0, radius);
    cSh.moveTo(s0x, s0y);
    for (let i = 1; i <= segments; i++) {
      const [px, py] = ptOnArc(i / segments, radius);
      cSh.lineTo(px, py);
    }
    for (let i = segments; i >= 0; i--) {
      const [px, py] = ptOnArc(i / segments, rCurbIn);
      cSh.lineTo(px, py);
    }
    cSh.closePath();
    extrudeXZ(cSh, curbY, Math.min(0.16, curbY), curbMat, `${name}_ArcCurb`);
  }

  // 3) 弧形人行道：fillCornerPocket=true 时覆盖圆弧内侧直至两侧直切线交点/圆心的完整包角（彻底消灭钝角圆弧外侧漏出绿草小三角！）
  if (sidewalkMat && fillCornerPocket && rCurbIn > 0.25) {
    const pSh = new THREE.Shape();
    const backDist = Math.max(rCurbIn + 0.35, sidewalkW + curbW + 0.15);
    const backX = cx + bisX * Math.max(0.25, backDist - rCurbIn);
    const backZ = cz + bisZ * Math.max(0.25, backDist - rCurbIn);
    pSh.moveTo(backX, -backZ);
    const [w0x, w0y] = ptOnArc(0, rCurbIn);
    pSh.lineTo(w0x, w0y);
    for (let i = 1; i <= segments; i++) {
      const [px, py] = ptOnArc(i / segments, rCurbIn);
      pSh.lineTo(px, py);
    }
    pSh.closePath();
    extrudeXZ(pSh, sidewalkY, Math.min(0.11, sidewalkY), sidewalkMat, `${name}_SidewalkPocket`);
  } else {
    const rSwIn = Math.max(0.25, rCurbIn - sidewalkW);
    if (sidewalkMat && sidewalkW > 0.2 && rCurbIn - rSwIn > 0.15) {
      const sSh = new THREE.Shape();
      const [w0x, w0y] = ptOnArc(0, rCurbIn);
      sSh.moveTo(w0x, w0y);
      for (let i = 1; i <= segments; i++) {
        const [px, py] = ptOnArc(i / segments, rCurbIn);
        sSh.lineTo(px, py);
      }
      for (let i = segments; i >= 0; i--) {
        const [px, py] = ptOnArc(i / segments, rSwIn);
        sSh.lineTo(px, py);
      }
      sSh.closePath();
      extrudeXZ(sSh, sidewalkY, Math.min(0.11, sidewalkY), sidewalkMat, `${name}_ArcSidewalk`);
    }
  }

  return { group: grp, center: [cx, cz], tangentA: [taX, taZ], tangentB: [tbX, tbZ], tDist };
}

/**
 * 纯几何反算圆角切点（与 addRoundedIntersectionCorner 100% 同公式，供主路路缘石/人行道开口自动对齐，严禁手写 qlx 区间！）
 */
export function computeRoundedCornerTangents(rc) {
  if (!rc || !rc.dirA || !rc.dirB) return null;
  const la = Math.hypot(rc.dirA[0], rc.dirA[1]) || 1;
  const lb = Math.hypot(rc.dirB[0], rc.dirB[1]) || 1;
  const ax = rc.dirA[0] / la, az = rc.dirA[1] / la;
  const bx = rc.dirB[0] / lb, bz = rc.dirB[1] / lb;
  const dot = Math.max(-0.98, Math.min(0.98, ax * bx + az * bz));
  const halfAng = Math.acos(dot) * 0.5;
  const tanHalf = Math.tan(halfAng);
  const tDist = tanHalf > 0.08 ? ((rc.radius || 2.2) / tanHalf) : (rc.radius || 2.2);
  return {
    tAx: rc.x + ax * tDist,
    tAz: rc.z + az * tDist,
    tBx: rc.x + bx * tDist,
    tBz: rc.z + bz * tDist,
    tDist,
  };
}

/**
 * 按「主路真实偏移边缘 + 成对圆角切点 tangentA」自动生成 0mm 误差道牙/人行道开口判定函数（彻底根治斜交道路手写 qlx 偏移 5m 错位！）
 *   - sampledPts: 主路采样中心线 [[x,z], ...]
 *   - roadHalfW : 主路半宽（不含路缘）
 *   - sideSign  : 道路哪一侧开口（+1 或 -1，与 buildProfiledRibbonGeo 法线 nx = dz/l, nz = -dx/l 同向）
 *   - cornerPairs: [[cornerA, cornerB], ...]（每个 corner 含 x,z,dirA,dirB,radius，其 dirA 沿主路切向）
 */
export function buildRoadCornerMouthCutter(sampledPts, roadHalfW, sideSign, cornerPairs = []) {
  if (!sampledPts || sampledPts.length < 2 || !cornerPairs.length) return () => false;
  const n = sampledPts.length;
  const arcS = new Float64Array(n);
  const edgePts = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      arcS[i] = arcS[i - 1] + Math.hypot(sampledPts[i][0] - sampledPts[i - 1][0], sampledPts[i][1] - sampledPts[i - 1][1]);
    }
    const p0 = sampledPts[Math.max(0, i - 1)];
    const p1 = sampledPts[Math.min(n - 1, i + 1)];
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len, nz = -dx / len;
    edgePts[i] = [sampledPts[i][0] + nx * sideSign * roadHalfW, sampledPts[i][1] + nz * sideSign * roadHalfW];
  }
  const projectToArcS = (px, pz, useEdge) => {
    const arr = useEdge ? edgePts : sampledPts;
    let bestS = 0, bestD2 = Infinity;
    for (let i = 0; i < n - 1; i++) {
      const ax = arr[i][0], az = arr[i][1];
      const bx = arr[i + 1][0], bz = arr[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      const qx = ax + dx * t, qz = az + dz * t;
      const d2 = (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = arcS[i] + (arcS[i + 1] - arcS[i]) * t;
      }
    }
    return bestS;
  };
  const spans = [];
  for (const pair of cornerPairs) {
    if (!Array.isArray(pair) || pair.length < 2 || !pair[0] || !pair[1]) continue;
    const t0 = computeRoundedCornerTangents(pair[0]);
    const t1 = computeRoundedCornerTangents(pair[1]);
    if (!t0 || !t1) continue;
    const s0 = projectToArcS(t0.tAx, t0.tAz, true);
    const s1 = projectToArcS(t1.tAx, t1.tAz, true);
    spans.push([Math.min(s0, s1), Math.max(s0, s1)]);
  }
  return (x, z, pad = 0.0) => {
    const s = projectToArcS(x, z, false);
    for (let i = 0; i < spans.length; i++) {
      if (s >= spans[i][0] - pad && s <= spans[i][1] + pad) return true;
    }
    return false;
  };
}
