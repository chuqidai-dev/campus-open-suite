import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航全校共享 · 学院路同源水彩低多边形像素风鸟类生态模块 (zones/campus-birds.js)
 *
 * 设计原则（100% 沿袭学院路绿园 GreenGarden_BirdsGroup 画风与零闪烁/极低 DrawCall 标准）：
 * 1. 五大真实校园物种：
 *    - `sparrow` 麻雀（栗褐顶帽 + 淡颊耳斑 + 暖褐白带双翅，草坪/广场蹦跳啄食 + 灵动短距盘旋）
 *    - `magpie`  灰喜鹊（漆黑头帽 + 洁白喉颊 + 天蓝双翅与白尖长尾，标志性波浪滑翔 + 翘尾蹦跳）
 *    - `dove`    珠颈斑鸠（粉藕胸 + 灰褐翼 + 珍珠斑点颈带，广场平稳点头漫步 + 柔和平飞）
 *    - `tit`     大山雀（亮黑头帽 + 雪白双颊 + 奶油黄腹黑领带，欢快高频跳跃 + 轻捷穿林）
 *    - `egret`   江南白鹭（修长雪白身姿 + 优雅 S 颈 + 明黄长喙 + 细长墨灰涉水腿 + 宽幅缓振白翼，专配杭州湿地/印象园与沙河中心湖！）
 * 2. 极低 DrawCall 顶点色合批：
 *    - 每只鸟按刚体骨架将 15~25 个子部件压缩合并为顶点色 BufferGeometry：
 *      - 地面蹦跳鸟（hop）：1 DrawCall/只
 *      - 地面漫步鸟（walk / wade）：2 DrawCall/只（身体 + 点头/伸颈头部）
 *      - 空中飞翔鸟（fly）：3~4 DrawCall/只（身体 + 左翼 + 右翼 [+ 喜鹊长尾]）
 *    - 全校共享单材质 `matBirdVCol`（MeshStandardMaterial vertexColors:true，无新增自定义 Shader）；
 *    - 全部微小鸟类关闭 `castShadow`，启用 `userData.dynamic = true` 与 `noBuildingFade = true`，严禁被静态合批器冻结！
 * 3. 智能距心裁剪（默认 <= 145m 显示，无 focusPos / 鸟瞰总览模式全显示），零帧率拖累。
 */

const _vPos = new THREE.Vector3();
const _vNrm = new THREE.Vector3();
const _nrmMat = new THREE.Matrix3();
const _tmpCol = new THREE.Color();

// 轻量刚体顶点色合并器（将静态子部件烘焙至父节点本地坐标系，实现 1~3 DrawCall 高帧率鸟群）
function compactRigidGroupToVCol(rootGrp, sharedMat, skipSubtrees = null) {
  rootGrp.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGrp.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const meshes = [];
  const shouldSkip = (obj) => {
    if (!skipSubtrees || skipSubtrees.size === 0) return false;
    let cur = obj;
    while (cur && cur !== rootGrp) {
      if (skipSubtrees.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };
  rootGrp.traverse((o) => {
    if (o.isMesh && o.geometry && !shouldSkip(o)) meshes.push(o);
  });
  if (meshes.length === 0) return null;

  let totalV = 0;
  let totalI = 0;
  const parts = [];
  for (const m of meshes) {
    const g = m.geometry;
    const pos = g.getAttribute('position');
    if (!pos) continue;
    const nrm = g.getAttribute('normal');
    const idx = g.getIndex();
    relMat.multiplyMatrices(invRoot, m.matrixWorld);
    const colHex = (m.material && m.material.color) ? m.material.color.getHex() : 0xffffff;
    parts.push({
      pos,
      nrm,
      idx,
      mat: relMat.clone(),
      col: _tmpCol.setHex(colHex).clone(),
    });
    totalV += pos.count;
    totalI += idx ? idx.count : pos.count;
  }
  if (totalV === 0) return null;

  const outPos = new Float32Array(totalV * 3);
  const outNrm = new Float32Array(totalV * 3);
  const outCol = new Float32Array(totalV * 3);
  const outIdx = new Uint32Array(totalI);
  let vOff = 0;
  let iOff = 0;

  for (const p of parts) {
    _nrmMat.getNormalMatrix(p.mat);
    const cnt = p.pos.count;
    for (let i = 0; i < cnt; i++) {
      _vPos.fromBufferAttribute(p.pos, i).applyMatrix4(p.mat);
      const o3 = (vOff + i) * 3;
      outPos[o3] = _vPos.x;
      outPos[o3 + 1] = _vPos.y;
      outPos[o3 + 2] = _vPos.z;
      if (p.nrm) {
        _vNrm.fromBufferAttribute(p.nrm, i).applyMatrix3(_nrmMat).normalize();
      } else {
        _vNrm.set(0, 1, 0);
      }
      outNrm[o3] = _vNrm.x;
      outNrm[o3 + 1] = _vNrm.y;
      outNrm[o3 + 2] = _vNrm.z;
      outCol[o3] = p.col.r;
      outCol[o3 + 1] = p.col.g;
      outCol[o3 + 2] = p.col.b;
    }
    if (p.idx) {
      const iArr = p.idx.array;
      for (let k = 0; k < iArr.length; k++) outIdx[iOff + k] = iArr[k] + vOff;
      iOff += iArr.length;
    } else {
      for (let k = 0; k < cnt; k++) outIdx[iOff + k] = vOff + k;
      iOff += cnt;
    }
    vOff += cnt;
  }

  for (const m of meshes) {
    if (m.parent) m.parent.remove(m);
  }
  // 清理已空静态中间容器
  const pruneEmpty = (node) => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const ch = node.children[i];
      if (skipSubtrees && skipSubtrees.has(ch)) continue;
      pruneEmpty(ch);
      if (!ch.isMesh && ch.children.length === 0) node.remove(ch);
    }
  };
  pruneEmpty(rootGrp);

  const mergedGeo = new THREE.BufferGeometry();
  mergedGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  mergedGeo.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
  mergedGeo.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  mergedGeo.setIndex(new THREE.BufferAttribute(outIdx, 1));
  mergedGeo.computeBoundingSphere();

  const mergedMesh = new THREE.Mesh(mergedGeo, sharedMat);
  mergedMesh.castShadow = false;
  mergedMesh.receiveShadow = true;
  mergedMesh.userData.dynamic = true;
  mergedMesh.userData.noBuildingFade = true;
  rootGrp.add(mergedMesh);
  return mergedMesh;
}

// 共享几何模板（单次分配，构建完仅用于采样顶点，绝不逐鸟新建）
let _sharedGeos = null;
function getBirdTemplateGeos() {
  if (_sharedGeos) return _sharedGeos;
  _sharedGeos = {
    sph12: new THREE.SphereGeometry(1, 10, 8),
    sph8: new THREE.SphereGeometry(1, 7, 5),
    cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
    cone6: new THREE.ConeGeometry(1, 1, 6),
  };
  return _sharedGeos;
}

// 纯色标占位材质（仅作顶点色烘焙颜色来源，不会被加入场景渲染）
const PAL = {
  black:       new THREE.MeshBasicMaterial({ color: 0x1e2228 }),
  white:       new THREE.MeshBasicMaterial({ color: 0xf7f5ef }),
  eyeRim:      new THREE.MeshBasicMaterial({ color: 0xdfd8cc }),
  eyeRimDk:    new THREE.MeshBasicMaterial({ color: 0x454a52 }),

  sparrowCrown: new THREE.MeshBasicMaterial({ color: 0x7b492c }),
  sparrowBrown: new THREE.MeshBasicMaterial({ color: 0x98704c }),
  sparrowDark:  new THREE.MeshBasicMaterial({ color: 0x563c27 }),
  sparrowBar:   new THREE.MeshBasicMaterial({ color: 0xe3d6c0 }),
  sparrowBelly: new THREE.MeshBasicMaterial({ color: 0xe9e2d4 }),
  sparrowBeak:  new THREE.MeshBasicMaterial({ color: 0x3b3029 }),
  sparrowFoot:  new THREE.MeshBasicMaterial({ color: 0xa38267 }),

  magpieBack:   new THREE.MeshBasicMaterial({ color: 0xb9a896 }),
  magpieBlue:   new THREE.MeshBasicMaterial({ color: 0x5ca0df }),
  magpieBlueDk: new THREE.MeshBasicMaterial({ color: 0x3f75ad }),
  magpieBelly:  new THREE.MeshBasicMaterial({ color: 0xf2eee5 }),
  magpieFoot:   new THREE.MeshBasicMaterial({ color: 0x262b33 }),

  doveBack:     new THREE.MeshBasicMaterial({ color: 0x9c8b7f }),
  doveRose:     new THREE.MeshBasicMaterial({ color: 0xcab0a6 }),
  doveBelly:    new THREE.MeshBasicMaterial({ color: 0xdfd3cb }),
  doveHead:     new THREE.MeshBasicMaterial({ color: 0xb3a5a0 }),
  doveCollar:   new THREE.MeshBasicMaterial({ color: 0x393435 }),
  doveWingTip:  new THREE.MeshBasicMaterial({ color: 0x5c534f }),
  doveTail:     new THREE.MeshBasicMaterial({ color: 0x625752 }),
  doveBeak:     new THREE.MeshBasicMaterial({ color: 0x3e3938 }),
  doveFoot:     new THREE.MeshBasicMaterial({ color: 0xc9767b }),

  titOlive:     new THREE.MeshBasicMaterial({ color: 0x899a5d }),
  titBelly:     new THREE.MeshBasicMaterial({ color: 0xf2e8be }),
  titWing:      new THREE.MeshBasicMaterial({ color: 0x6d7d8c }),
  titWingDk:    new THREE.MeshBasicMaterial({ color: 0x45515e }),
  titFoot:      new THREE.MeshBasicMaterial({ color: 0x4b535c }),

  egretWhite:   new THREE.MeshBasicMaterial({ color: 0xfbfaf6 }),
  egretCream:   new THREE.MeshBasicMaterial({ color: 0xebe8df }),
  egretTip:     new THREE.MeshBasicMaterial({ color: 0xdce2e8 }),
  egretBeak:    new THREE.MeshBasicMaterial({ color: 0xeba92e }),
  egretLeg:     new THREE.MeshBasicMaterial({ color: 0x2f363d }),
  egretFoot:    new THREE.MeshBasicMaterial({ color: 0xd5a43c }),
};

function addBirdEyes(headGrp, ex, ey, ez, r, rimMat = null) {
  const G = getBirdTemplateGeos();
  for (const sx of [-1, 1]) {
    if (rimMat) {
      const rim = new THREE.Mesh(G.sph8, rimMat);
      rim.scale.set(r * 1.24, r * 1.24, r * 1.24);
      rim.position.set(sx * (ex - r * 0.14), ey, ez);
      headGrp.add(rim);
    }
    const eye = new THREE.Mesh(G.sph8, PAL.black);
    eye.scale.set(r, r, r);
    eye.position.set(sx * ex, ey, ez);
    headGrp.add(eye);
  }
}

function addBirdLegs(parent, xOff, hipY, hipZ, len, legMat, thighMat) {
  const G = getBirdTemplateGeos();
  let legL = null;
  let legR = null;
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * xOff, hipY, hipZ);
    const thigh = new THREE.Mesh(G.sph8, thighMat);
    thigh.scale.set(0.017, 0.022, 0.019);
    thigh.position.set(0, -0.010, 0);
    const shank = new THREE.Mesh(G.cyl6, legMat);
    shank.scale.set(0.0065, len, 0.0065);
    shank.position.set(0, -len * 0.5, 0);
    const foot = new THREE.Mesh(G.sph8, legMat);
    foot.scale.set(0.016, 0.0055, 0.026);
    foot.position.set(0, -len, 0.010);
    leg.add(thigh, shank, foot);
    parent.add(leg);
    if (sx < 0) legL = leg; else legR = leg;
  }
  return { legL, legR, footBottomY: hipY - len - 0.005 };
}

function addBirdWings(parent, cfg) {
  const G = getBirdTemplateGeos();
  const foldedWings = new THREE.Group();
  for (const sx of [-1, 1]) {
    const fw = new THREE.Mesh(G.sph12, cfg.matCovert);
    fw.scale.set(cfg.foldThick, cfg.foldH, cfg.foldLen);
    fw.position.set(sx * cfg.flankX, cfg.flankY, cfg.flankZ);
    fw.rotation.set(cfg.foldRx ?? -0.22, sx * (cfg.foldRy ?? 0.10), sx * (cfg.foldRz ?? 0.16));
    foldedWings.add(fw);
    if (cfg.matBar) {
      const bar = new THREE.Mesh(G.sph8, cfg.matBar);
      bar.scale.set(cfg.foldThick * 0.72, cfg.foldH * 0.24, cfg.foldLen * 0.48);
      bar.position.set(sx * (cfg.flankX + cfg.foldThick * 0.34), cfg.flankY + 0.004, cfg.flankZ + cfg.foldLen * 0.14);
      foldedWings.add(bar);
    }
  }

  const flyWings = new THREE.Group();
  let wingL = null;
  let wingR = null;
  for (const sx of [-1, 1]) {
    const wGrp = new THREE.Group();
    wGrp.position.set(sx * cfg.shoulderX, cfg.shoulderY, cfg.shoulderZ);
    const inner = new THREE.Mesh(G.sph12, cfg.matCovert);
    inner.scale.set(cfg.innerSpan * 0.54, 0.014, cfg.chord * 0.50);
    inner.position.set(sx * cfg.innerSpan * 0.44, 0, -0.010);
    const outer = new THREE.Mesh(G.sph12, cfg.matPrimary);
    outer.scale.set(cfg.outerSpan * 0.56, 0.010, cfg.chord * 0.36);
    outer.position.set(sx * (cfg.innerSpan * 0.84 + cfg.outerSpan * 0.26), -0.003, -cfg.chord * 0.24);
    outer.rotation.y = sx * 0.24;
    wGrp.add(inner, outer);
    if (cfg.matBar) {
      const fBar = new THREE.Mesh(G.sph8, cfg.matBar);
      fBar.scale.set(cfg.innerSpan * 0.42, 0.015, cfg.chord * 0.11);
      fBar.position.set(sx * cfg.innerSpan * 0.46, 0.002, cfg.chord * 0.10);
      wGrp.add(fBar);
    }
    flyWings.add(wGrp);
    if (sx < 0) wingL = wGrp; else wingR = wGrp;
  }
  flyWings.visible = false;
  parent.add(foldedWings, flyWings);
  return { foldedWings, flyWings, wingL, wingR };
}

function buildSparrow() {
  const G = getBirdTemplateGeos();
  const s = new THREE.Group();
  s.name = 'CampusBird_Sparrow';
  const body = new THREE.Mesh(G.sph12, PAL.sparrowBrown);
  body.scale.set(0.088, 0.082, 0.122);
  body.position.set(0, 0.028, -0.010);
  body.rotation.x = -0.22;
  const belly = new THREE.Mesh(G.sph12, PAL.sparrowBelly);
  belly.scale.set(0.084, 0.078, 0.106);
  belly.position.set(0, 0.004, 0.022);
  const rump = new THREE.Mesh(G.sph12, PAL.sparrowBrown);
  rump.scale.set(0.052, 0.044, 0.068);
  rump.position.set(0, 0.002, -0.102);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.082, 0.085);
  const headBase = new THREE.Mesh(G.sph12, PAL.sparrowBelly);
  headBase.scale.set(0.062, 0.058, 0.066);
  const crown = new THREE.Mesh(G.sph12, PAL.sparrowCrown);
  crown.scale.set(0.063, 0.044, 0.069);
  crown.position.set(0, 0.022, -0.003);
  const bib = new THREE.Mesh(G.sph8, PAL.black);
  bib.scale.set(0.028, 0.028, 0.022);
  bib.position.set(0, -0.026, 0.046);
  for (const sx of [-1, 1]) {
    const earDot = new THREE.Mesh(G.sph8, PAL.black);
    earDot.scale.set(0.011, 0.014, 0.015);
    earDot.position.set(sx * 0.055, -0.002, 0.008);
    headGrp.add(earDot);
  }
  addBirdEyes(headGrp, 0.049, 0.012, 0.036, 0.0105, null);
  const beak = new THREE.Mesh(G.cone6, PAL.sparrowBeak);
  beak.scale.set(0.017, 0.048, 0.016);
  beak.rotation.x = Math.PI * 0.54;
  beak.position.set(0, -0.002, 0.078);
  headGrp.add(headBase, crown, bib, beak);

  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, 0.008, -0.125);
  tailGrp.rotation.x = 0.20;
  for (const sx of [-1, 1]) {
    const tf = new THREE.Mesh(G.sph12, PAL.sparrowDark);
    tf.scale.set(0.018, 0.009, 0.076);
    tf.position.set(sx * 0.012, 0, -0.062);
    tf.rotation.y = sx * 0.09;
    tailGrp.add(tf);
  }

  const wings = addBirdWings(s, {
    flankX: 0.068, flankY: 0.030, flankZ: -0.016,
    foldThick: 0.028, foldH: 0.054, foldLen: 0.135,
    shoulderX: 0.066, shoulderY: 0.038, shoulderZ: 0.008,
    innerSpan: 0.135, outerSpan: 0.115, chord: 0.105,
    matCovert: PAL.sparrowBrown, matPrimary: PAL.sparrowDark, matBar: PAL.sparrowBar,
  });
  const legs = addBirdLegs(s, 0.030, -0.040, 0.004, 0.074, PAL.sparrowFoot, PAL.sparrowBelly);

  s.add(body, belly, rump, headGrp, tailGrp);
  const sc = 0.72;
  s.scale.setScalar(sc);
  s.userData = {
    dynamic: true,
    noBuildingFade: true,
    wings,
    headGrp,
    headBaseZ: 0.085,
    tailGrp,
    legs,
    footOffsetY: Math.abs(legs.footBottomY) * sc,
  };
  return s;
}

function buildAzureMagpie() {
  const G = getBirdTemplateGeos();
  const g = new THREE.Group();
  g.name = 'CampusBird_AzureMagpie';
  const body = new THREE.Mesh(G.sph12, PAL.magpieBack);
  body.scale.set(0.082, 0.075, 0.152);
  body.position.set(0, 0.032, -0.015);
  body.rotation.x = -0.24;
  const chest = new THREE.Mesh(G.sph12, PAL.magpieBelly);
  chest.scale.set(0.080, 0.074, 0.125);
  chest.position.set(0, 0.008, 0.032);
  chest.rotation.x = -0.14;
  const rump = new THREE.Mesh(G.sph12, PAL.magpieBack);
  rump.scale.set(0.050, 0.044, 0.080);
  rump.position.set(0, -0.002, -0.135);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.092, 0.112);
  const neck = new THREE.Mesh(G.cyl6, PAL.magpieBelly);
  neck.scale.set(0.044, 0.056, 0.048);
  neck.position.set(0, -0.022, -0.008);
  neck.rotation.x = 0.22;
  const headCap = new THREE.Mesh(G.sph12, PAL.black);
  headCap.scale.set(0.062, 0.058, 0.072);
  headCap.position.set(0, 0.018, 0.008);
  const throat = new THREE.Mesh(G.sph12, PAL.white);
  throat.scale.set(0.056, 0.042, 0.056);
  throat.position.set(0, -0.012, 0.018);
  addBirdEyes(headGrp, 0.051, 0.020, 0.038, 0.010, PAL.eyeRimDk);
  const beak = new THREE.Mesh(G.cone6, PAL.black);
  beak.scale.set(0.015, 0.082, 0.015);
  beak.rotation.x = Math.PI * 0.54;
  beak.position.set(0, 0.008, 0.102);
  headGrp.add(neck, headCap, throat, beak);

  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, 0.004, -0.165);
  tailGrp.rotation.x = 0.16;
  const tailMid = new THREE.Mesh(G.sph12, PAL.magpieBlue);
  tailMid.scale.set(0.024, 0.010, 0.175);
  tailMid.position.set(0, 0, -0.165);
  const tailTip = new THREE.Mesh(G.sph8, PAL.white);
  tailTip.scale.set(0.022, 0.010, 0.036);
  tailTip.position.set(0, 0.001, -0.325);
  tailGrp.add(tailMid, tailTip);
  for (const sx of [-1, 1]) {
    const tailSide = new THREE.Mesh(G.sph12, PAL.magpieBlueDk);
    tailSide.scale.set(0.017, 0.008, 0.125);
    tailSide.position.set(sx * 0.018, -0.002, -0.115);
    tailSide.rotation.y = sx * 0.07;
    tailGrp.add(tailSide);
  }

  const wings = addBirdWings(g, {
    flankX: 0.065, flankY: 0.032, flankZ: -0.022,
    foldThick: 0.028, foldH: 0.054, foldLen: 0.165,
    shoulderX: 0.068, shoulderY: 0.040, shoulderZ: 0.005,
    innerSpan: 0.195, outerSpan: 0.170, chord: 0.135,
    matCovert: PAL.magpieBlue, matPrimary: PAL.magpieBlueDk,
  });
  const legs = addBirdLegs(g, 0.034, -0.042, 0.004, 0.104, PAL.magpieFoot, PAL.magpieBelly);

  g.add(body, chest, rump, headGrp, tailGrp);
  const sc = 0.94;
  g.scale.setScalar(sc);
  g.userData = {
    dynamic: true,
    noBuildingFade: true,
    wings,
    headGrp,
    headBaseZ: 0.112,
    tailGrp,
    legs,
    footOffsetY: Math.abs(legs.footBottomY) * sc,
  };
  return g;
}

function buildSpottedDove() {
  const G = getBirdTemplateGeos();
  const g = new THREE.Group();
  g.name = 'CampusBird_SpottedDove';
  const body = new THREE.Mesh(G.sph12, PAL.doveBack);
  body.scale.set(0.098, 0.088, 0.148);
  body.position.set(0, 0.032, -0.018);
  body.rotation.x = -0.26;
  const breast = new THREE.Mesh(G.sph12, PAL.doveRose);
  breast.scale.set(0.094, 0.090, 0.120);
  breast.position.set(0, 0.016, 0.046);
  breast.rotation.x = -0.15;
  const belly = new THREE.Mesh(G.sph12, PAL.doveBelly);
  belly.scale.set(0.078, 0.056, 0.106);
  belly.position.set(0, -0.028, -0.020);
  const rump = new THREE.Mesh(G.sph12, PAL.doveBack);
  rump.scale.set(0.056, 0.046, 0.082);
  rump.position.set(0, -0.008, -0.136);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.074, 0.096);
  const neck = new THREE.Mesh(G.cyl6, PAL.doveCollar);
  neck.scale.set(0.052, 0.068, 0.054);
  neck.position.set(0, 0.020, -0.002);
  neck.rotation.x = 0.16;
  for (const sx of [-1, 1]) {
    const dot = new THREE.Mesh(G.sph8, PAL.white);
    dot.scale.set(0.012, 0.010, 0.022);
    dot.position.set(sx * 0.048, 0.022, -0.008);
    headGrp.add(dot);
  }
  const head = new THREE.Mesh(G.sph12, PAL.doveHead);
  head.scale.set(0.052, 0.050, 0.060);
  head.position.set(0, 0.068, 0.016);
  addBirdEyes(headGrp, 0.042, 0.074, 0.038, 0.010, PAL.eyeRim);
  const beak = new THREE.Mesh(G.cone6, PAL.doveBeak);
  beak.scale.set(0.012, 0.056, 0.011);
  beak.rotation.x = Math.PI * 0.56;
  beak.position.set(0, 0.061, 0.092);
  headGrp.add(neck, head, beak);

  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, -0.012, -0.160);
  tailGrp.rotation.x = -0.14;
  const tailMid = new THREE.Mesh(G.sph12, PAL.doveTail);
  tailMid.scale.set(0.032, 0.010, 0.125);
  tailMid.position.set(0, 0, -0.105);
  tailGrp.add(tailMid);
  for (const sx of [-1, 1]) {
    const tailOuter = new THREE.Mesh(G.sph12, PAL.doveTail);
    tailOuter.scale.set(0.020, 0.009, 0.105);
    tailOuter.position.set(sx * 0.022, -0.002, -0.090);
    tailOuter.rotation.y = sx * 0.085;
    const tailCorner = new THREE.Mesh(G.sph8, PAL.white);
    tailCorner.scale.set(0.018, 0.0085, 0.032);
    tailCorner.position.set(sx * 0.029, -0.002, -0.180);
    tailCorner.rotation.y = sx * 0.085;
    tailGrp.add(tailOuter, tailCorner);
  }

  const wings = addBirdWings(g, {
    flankX: 0.078, flankY: 0.032, flankZ: -0.024,
    foldThick: 0.034, foldH: 0.064, foldLen: 0.175,
    foldRx: -0.26, foldRy: 0.12, foldRz: 0.19,
    shoulderX: 0.078, shoulderY: 0.044, shoulderZ: 0.002,
    innerSpan: 0.195, outerSpan: 0.175, chord: 0.145,
    matCovert: PAL.doveBack, matPrimary: PAL.doveWingTip,
  });
  const legs = addBirdLegs(g, 0.038, -0.048, 0.006, 0.090, PAL.doveFoot, PAL.doveBelly);

  g.add(body, breast, belly, rump, headGrp, tailGrp);
  const sc = 0.96;
  g.scale.setScalar(sc);
  g.userData = {
    dynamic: true,
    noBuildingFade: true,
    wings,
    headGrp,
    headBaseZ: 0.096,
    tailGrp,
    legs,
    footOffsetY: Math.abs(legs.footBottomY) * sc,
  };
  return g;
}

function buildGreatTit() {
  const G = getBirdTemplateGeos();
  const g = new THREE.Group();
  g.name = 'CampusBird_GreatTit';
  const body = new THREE.Mesh(G.sph12, PAL.titOlive);
  body.scale.set(0.090, 0.084, 0.118);
  body.position.set(0, 0.028, -0.010);
  body.rotation.x = -0.22;
  const belly = new THREE.Mesh(G.sph12, PAL.titBelly);
  belly.scale.set(0.086, 0.080, 0.106);
  belly.position.set(0, 0.004, 0.022);
  const tie = new THREE.Mesh(G.sph12, PAL.black);
  tie.scale.set(0.022, 0.072, 0.088);
  tie.position.set(0, -0.004, 0.046);
  const rump = new THREE.Mesh(G.sph12, PAL.titWing);
  rump.scale.set(0.050, 0.042, 0.064);
  rump.position.set(0, 0.002, -0.098);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.082, 0.082);
  const head = new THREE.Mesh(G.sph12, PAL.black);
  head.scale.set(0.064, 0.060, 0.068);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(G.sph12, PAL.white);
    cheek.scale.set(0.024, 0.032, 0.042);
    cheek.position.set(sx * 0.048, -0.008, 0.010);
    headGrp.add(cheek);
  }
  addBirdEyes(headGrp, 0.050, 0.012, 0.036, 0.010, PAL.eyeRimDk);
  const beak = new THREE.Mesh(G.cone6, PAL.black);
  beak.scale.set(0.013, 0.046, 0.013);
  beak.rotation.x = Math.PI * 0.54;
  beak.position.set(0, -0.002, 0.078);
  headGrp.add(head, beak);

  const tailGrp = new THREE.Group();
  tailGrp.position.set(0, 0.008, -0.122);
  tailGrp.rotation.x = 0.22;
  for (const sx of [-1, 1]) {
    const tf = new THREE.Mesh(G.sph12, PAL.titWingDk);
    tf.scale.set(0.017, 0.0085, 0.078);
    tf.position.set(sx * 0.011, 0, -0.064);
    tf.rotation.y = sx * 0.08;
    tailGrp.add(tf);
  }

  const wings = addBirdWings(g, {
    flankX: 0.070, flankY: 0.030, flankZ: -0.016,
    foldThick: 0.028, foldH: 0.054, foldLen: 0.132,
    shoulderX: 0.068, shoulderY: 0.038, shoulderZ: 0.006,
    innerSpan: 0.135, outerSpan: 0.115, chord: 0.102,
    matCovert: PAL.titWing, matPrimary: PAL.titWingDk, matBar: PAL.white,
  });
  const legs = addBirdLegs(g, 0.030, -0.042, 0.004, 0.076, PAL.titFoot, PAL.titBelly);

  g.add(body, belly, tie, rump, headGrp, tailGrp);
  const sc = 0.72;
  g.scale.setScalar(sc);
  g.userData = {
    dynamic: true,
    noBuildingFade: true,
    wings,
    headGrp,
    headBaseZ: 0.082,
    tailGrp,
    legs,
    footOffsetY: Math.abs(legs.footBottomY) * sc,
  };
  return g;
}

// ⑤ 江南白鹭（Egretta garzetta）：雪白修长身姿 + 优雅 S 形白颈 + 明黄尖喙 + 细长墨灰涉水腿 + 宽幅缓振白翼
function buildEgret() {
  const G = getBirdTemplateGeos();
  const g = new THREE.Group();
  g.name = 'CampusBird_Egret';

  const body = new THREE.Mesh(G.sph12, PAL.egretWhite);
  body.scale.set(0.115, 0.098, 0.225);
  body.position.set(0, 0.045, -0.018);
  body.rotation.x = -0.16;
  const breast = new THREE.Mesh(G.sph12, PAL.egretCream);
  breast.scale.set(0.102, 0.092, 0.145);
  breast.position.set(0, 0.026, 0.072);
  const tail = new THREE.Mesh(G.sph12, PAL.egretWhite);
  tail.scale.set(0.055, 0.018, 0.115);
  tail.position.set(0, 0.025, -0.235);
  tail.rotation.x = -0.10;

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.098, 0.162);
  const neckLow = new THREE.Mesh(G.cyl6, PAL.egretWhite);
  neckLow.scale.set(0.028, 0.165, 0.028);
  neckLow.position.set(0, 0.070, 0.022);
  neckLow.rotation.x = 0.24;
  const neckHi = new THREE.Mesh(G.cyl6, PAL.egretWhite);
  neckHi.scale.set(0.024, 0.145, 0.024);
  neckHi.position.set(0, 0.195, 0.036);
  neckHi.rotation.x = -0.14;
  const head = new THREE.Mesh(G.sph12, PAL.egretWhite);
  head.scale.set(0.044, 0.040, 0.064);
  head.position.set(0, 0.272, 0.046);
  // 枕部两缕细长白色饰羽
  const plume = new THREE.Mesh(G.sph8, PAL.egretCream);
  plume.scale.set(0.012, 0.010, 0.088);
  plume.position.set(0, 0.275, -0.042);
  plume.rotation.x = -0.16;
  addBirdEyes(headGrp, 0.036, 0.276, 0.072, 0.009, PAL.egretBeak);
  const beak = new THREE.Mesh(G.cone6, PAL.egretBeak);
  beak.scale.set(0.015, 0.155, 0.014);
  beak.rotation.x = Math.PI * 0.52;
  beak.position.set(0, 0.264, 0.172);
  headGrp.add(neckLow, neckHi, head, plume, beak);

  const wings = addBirdWings(g, {
    flankX: 0.098, flankY: 0.052, flankZ: -0.024,
    foldThick: 0.036, foldH: 0.078, foldLen: 0.235,
    foldRx: -0.16, foldRy: 0.08, foldRz: 0.14,
    shoulderX: 0.095, shoulderY: 0.064, shoulderZ: 0.010,
    innerSpan: 0.365, outerSpan: 0.320, chord: 0.225,
    matCovert: PAL.egretWhite, matPrimary: PAL.egretTip,
  });

  // 细长涉水双腿 + 明黄趾掌
  let legL = null;
  let legR = null;
  const legLen = 0.285;
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.042, -0.036, -0.012);
    const thigh = new THREE.Mesh(G.sph8, PAL.egretCream);
    thigh.scale.set(0.022, 0.038, 0.024);
    thigh.position.set(0, -0.018, 0);
    const shank = new THREE.Mesh(G.cyl6, PAL.egretLeg);
    shank.scale.set(0.0075, legLen, 0.0075);
    shank.position.set(0, -legLen * 0.5, 0);
    const foot = new THREE.Mesh(G.sph8, PAL.egretFoot);
    foot.scale.set(0.024, 0.007, 0.042);
    foot.position.set(0, -legLen, 0.016);
    leg.add(thigh, shank, foot);
    g.add(leg);
    if (sx < 0) legL = leg; else legR = leg;
  }
  const legs = { legL, legR, footBottomY: -0.036 - legLen - 0.006 };

  g.add(body, breast, tail, headGrp);
  const sc = 1.08;
  g.scale.setScalar(sc);
  g.userData = {
    dynamic: true,
    noBuildingFade: true,
    wings,
    headGrp,
    headBaseZ: 0.162,
    tailGrp: null,
    legs,
    footOffsetY: Math.abs(legs.footBottomY) * sc,
  };
  return g;
}

function buildBirdBySpecies(species) {
  if (species === 'magpie') return buildAzureMagpie();
  if (species === 'dove') return buildSpottedDove();
  if (species === 'tit') return buildGreatTit();
  if (species === 'egret') return buildEgret();
  return buildSparrow();
}

/**
 * 在指定校区挂载鸟群生态容器并返回逐帧驱动器与销毁器。
 *
 * @param {THREE.Object3D} parent
 * @param {object} opts
 * @param {string} opts.name        容器名（如 'Shahe_CampusBirds' / 'Hangzhou_CampusBirds'）
 * @param {Array}  opts.specs       每只鸟的配置数组
 * @param {Function} [opts.getGroundY] (x, z) => number
 * @param {number} [opts.cullDist=155] 距焦点的可见裁剪半径
 */
export function createCampusBirds(parent, {
  name = 'Campus_BirdsGroup',
  specs = [],
  getGroundY = null,
  cullDist = 155,
} = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.dynamic = true;
  group.userData.noBuildingFade = true;

  const sharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
  });
  sharedMat.userData._sharedSingleton = true;
  sharedMat.userData._disposableCampusMat = true;

  const birds = [];
  const mergedGeos = [];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const species = sp.species || 'sparrow';
    const mode = sp.mode || 'hop';
    const bird = buildBirdBySpecies(species);
    if (typeof sp.scale === 'number' && sp.scale > 0) {
      const ratio = sp.scale;
      bird.scale.multiplyScalar(ratio);
      bird.userData.footOffsetY *= ratio;
    }

    const { foldedWings, flyWings, wingL, wingR } = bird.userData.wings;
    const headGrp = bird.userData.headGrp;
    const tailGrp = bird.userData.tailGrp;
    const legs = bird.userData.legs;

    const keepRig = new Set();
    if (mode === 'fly') {
      if (foldedWings && foldedWings.parent) foldedWings.parent.remove(foldedWings);
      bird.userData.wings.foldedWings = null;
      if (legs?.legL) legs.legL.rotation.x = species === 'egret' ? 1.48 : 1.15;
      if (legs?.legR) legs.legR.rotation.x = species === 'egret' ? 1.48 : 1.15;
      if (flyWings) {
        flyWings.visible = true;
        keepRig.add(flyWings);
      }
      if (species === 'magpie' && tailGrp) keepRig.add(tailGrp);
      const bm = compactRigidGroupToVCol(bird, sharedMat, keepRig);
      if (bm) mergedGeos.push(bm.geometry);
      if (wingL) { const lm = compactRigidGroupToVCol(wingL, sharedMat); if (lm) mergedGeos.push(lm.geometry); }
      if (wingR) { const rm = compactRigidGroupToVCol(wingR, sharedMat); if (rm) mergedGeos.push(rm.geometry); }
      if (species === 'magpie' && tailGrp) {
        const tm = compactRigidGroupToVCol(tailGrp, sharedMat);
        if (tm) mergedGeos.push(tm.geometry);
      }
      bird.userData.legs = null;
      bird.userData.headGrp = null;
    } else if (mode === 'walk' || mode === 'wade') {
      if (flyWings && flyWings.parent) flyWings.parent.remove(flyWings);
      bird.userData.wings.flyWings = null;
      if (foldedWings) foldedWings.visible = true;
      if (headGrp) keepRig.add(headGrp);
      const bm = compactRigidGroupToVCol(bird, sharedMat, keepRig);
      if (bm) mergedGeos.push(bm.geometry);
      if (headGrp) { const hm = compactRigidGroupToVCol(headGrp, sharedMat); if (hm) mergedGeos.push(hm.geometry); }
      bird.userData.legs = null;
      bird.userData.tailGrp = null;
    } else {
      // 地面蹦跳鸟单 DrawCall 刚体顶点色合批
      if (flyWings && flyWings.parent) flyWings.parent.remove(flyWings);
      bird.userData.wings.flyWings = null;
      bird.userData.wings.foldedWings = null;
      const bm = compactRigidGroupToVCol(bird, sharedMat);
      if (bm) mergedGeos.push(bm.geometry);
      bird.userData.legs = null;
      bird.userData.headGrp = null;
      bird.userData.tailGrp = null;
    }

    group.add(bird);
    birds.push({
      mesh: bird,
      species,
      mode,
      cx: sp.cx ?? 0,
      cz: sp.cz ?? 0,
      rx: sp.rx ?? 22,
      rz: sp.rz ?? 16,
      rad: sp.rad ?? 2.4,
      baseY: sp.baseY ?? 8.5,
      fixedY: typeof sp.fixedY === 'number' ? sp.fixedY : null,
      speed: sp.speed ?? 0.42,
      phase: sp.phase ?? (i * 1.37),
    });
  }

  parent.add(group);
  const cullDistSq = cullDist * cullDist;

  const update = (_dt, elapsed = 0, envState = null) => {
    const focus = envState?.focusPos || null;
    const viewSpan = typeof envState?.viewSpan === 'number' ? envState.viewSpan : 90;
    const effectiveCullSq = viewSpan > 260 ? (cullDistSq * 2.8) : cullDistSq;

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (focus) {
        const dx = b.cx - focus.x;
        const dz = b.cz - focus.z;
        const vis = (dx * dx + dz * dz) <= effectiveCullSq;
        b.mesh.visible = vis;
        if (!vis) continue;
      } else {
        b.mesh.visible = true;
      }

      const kind = b.species;
      const footH = b.mesh.userData.footOffsetY ?? 0.10;

      if (b.mode === 'fly') {
        const a = elapsed * b.speed + b.phase;
        const x = b.cx + Math.cos(a) * b.rx;
        const z = b.cz + Math.sin(a) * b.rz;
        const undAmp = kind === 'egret' ? 1.15 : (kind === 'magpie' ? 1.45 : (kind === 'dove' ? 0.85 : 1.15));
        const undFreq = kind === 'egret' ? 0.95 : (kind === 'tit' ? 2.3 : 1.55);
        const y = b.baseY + Math.sin(elapsed * undFreq + b.phase) * undAmp;
        const vx = -Math.sin(a) * b.rx * b.speed;
        const vz = Math.cos(a) * b.rz * b.speed;
        b.mesh.position.set(x, y, z);
        b.mesh.rotation.y = Math.atan2(vx, vz);
        b.mesh.rotation.x = 0.06;

        const { wingL, wingR } = b.mesh.userData.wings;
        const tailGrp = b.mesh.userData.tailGrp;
        if (wingL && wingR) {
          if (kind === 'egret') {
            // 白鹭标志性宽翼慢频优雅振翅 + 滑翔
            const glide = Math.sin(elapsed * 0.85 + b.phase) > 0.42;
            const flap = glide ? 0.10 : Math.sin(elapsed * 6.8 + b.phase) * 0.56;
            wingL.rotation.set(0, 0, flap);
            wingR.rotation.set(0, 0, -flap);
          } else if (kind === 'magpie') {
            const glide = Math.sin(elapsed * 2.0 + b.phase) > 0.35;
            const flap = glide ? 0.08 : Math.sin(elapsed * 17.5 + b.phase) * 0.72;
            wingL.rotation.set(0, 0, flap);
            wingR.rotation.set(0, 0, -flap);
            if (tailGrp) tailGrp.rotation.x = glide ? 0.04 : 0.12;
          } else if (kind === 'dove') {
            const glide = Math.sin(elapsed * 1.45 + b.phase) > 0.15;
            const flap = glide ? 0.12 : Math.sin(elapsed * 14.5 + b.phase) * 0.64;
            wingL.rotation.set(0, 0, flap);
            wingR.rotation.set(0, 0, -flap);
          } else {
            const freq = kind === 'tit' ? 29 : 24;
            const flap = Math.sin(elapsed * freq + b.phase) * 0.80;
            wingL.rotation.set(0, 0, flap);
            wingR.rotation.set(0, 0, -flap);
          }
        }
      } else if (b.mode === 'walk' || b.mode === 'wade') {
        const t = elapsed * b.speed + b.phase;
        const fx = kind === 'egret' ? 0.24 : 0.42;
        const fz = kind === 'egret' ? 0.30 : 0.56;
        const x = b.cx + Math.cos(t * fx) * b.rad;
        const z = b.cz + Math.sin(t * fz) * b.rad;
        const vx = -Math.sin(t * fx) * fx;
        const vz = Math.cos(t * fz) * fz;
        const gy = b.fixedY !== null ? b.fixedY : (getGroundY ? getGroundY(x, z) : 0.12);
        const stepWave = Math.sin(elapsed * (kind === 'egret' ? 3.2 : 6.8) + b.phase);
        const peckCycle = (t * (kind === 'egret' ? 0.38 : 0.82)) % 1;
        const isPecking = peckCycle > 0.78 && peckCycle < 0.92;
        b.mesh.position.set(x, gy + footH + Math.abs(stepWave) * 0.006, z);
        b.mesh.rotation.y = Math.atan2(vx, vz);
        b.mesh.rotation.x = isPecking ? (kind === 'egret' ? 0.24 : 0.30) : 0;
        const headGrp = b.mesh.userData.headGrp;
        const headBaseZ = b.mesh.userData.headBaseZ ?? 0.096;
        if (headGrp) {
          headGrp.position.z = headBaseZ + (isPecking ? 0.016 : stepWave * 0.014);
          headGrp.rotation.x = isPecking ? (kind === 'egret' ? 0.48 : 0.36) : -stepWave * 0.10;
        }
      } else {
        // 地面麻雀 / 灰喜鹊 / 大山雀蹦跳啄食（0mm 精准贴地）
        const t = elapsed * b.speed + b.phase;
        const hopRate = kind === 'tit' ? 3.0 : (kind === 'magpie' ? 1.85 : 2.35);
        const hopPhase = (t * hopRate) % 1;
        const hopAmp = kind === 'magpie' ? 0.20 : (kind === 'tit' ? 0.15 : 0.16);
        const hopY = hopPhase < 0.35 ? Math.sin((hopPhase / 0.35) * Math.PI) * hopAmp : 0;
        const x = b.cx + Math.cos(t * 0.45) * b.rad;
        const z = b.cz + Math.sin(t * 0.65) * b.rad;
        const vx = -Math.sin(t * 0.45) * 0.45;
        const vz = Math.cos(t * 0.65) * 0.65;
        const gy = b.fixedY !== null ? b.fixedY : (getGroundY ? getGroundY(x, z) : 0.12);
        b.mesh.position.set(x, gy + footH + hopY, z);
        b.mesh.rotation.y = Math.atan2(vx, vz);
        const isPecking = hopPhase > 0.62 && hopPhase < 0.80;
        b.mesh.rotation.x = isPecking ? 0.32 : 0;
      }
    }
  };

  // 首帧前立刻归位全部鸟只至各自生态坐标，严禁初帧停在原点 (0,0,0)
  update(0, 0, null);

  const dispose = () => {
    for (const geo of mergedGeos) {
      try { geo.dispose(); } catch {}
    }
    try { sharedMat.dispose(); } catch {}
    if (group.parent) group.parent.remove(group);
  };

  return { group, birds, update, dispose };
}
