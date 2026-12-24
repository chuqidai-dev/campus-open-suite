/**
 * 全站统一水面植物与滨水芦苇固定模板（campus-aquatic-plants.js · 1:1 对齐学院路绿园标准）
 *
 * 硬性规范（AGENTS.md + ART_STYLE_GUIDE.md + verify_demo3d.js TEMPLATE_HANDMADE_AQUATIC）：
 *   全站所有校区的水面荷叶、粉白莲花、贴水睡莲、滨水芦苇/香蒲及水岸三角水草，
 *   一律严格复用本模块（或已接入本模块的 campus-prefab-kit.js `aquatic_*` 预设），
 *   严禁在各校区手拼尖锥假芦苇、球体假荷花或自定义水草几何！
 *
 * 几何与配色 100% 源自学院路绿园实装真源（zones/green-garden.js）：
 *   1. V 缺口翠绿荷叶：`createGreenGardenLilyPadGeo()`（notch=0.28, 18 段圆弧, 翠绿四色 0x76c23e/0x8ad24c/0x62ae38/0x7ec844）
 *   2. 双层十瓣饱满莲花：外 6 瓣舒展（0xf7a2bc / 0xfce6ee）+ 内 4 瓣微合（0xfdecf2）+ 嫩黄莲蓬心（0xf6d44e）
 *   3. 滨水香蒲/芦苇：纤细 6 边苇秆（r=0.015..0.022, h=1.22..1.58m, 扎入水面 -0.24m）+ 深棕圆柱香蒲穗（0x865736, 严禁尖锥）+ 每株 3 片外挑剑形三角苇叶
 *   4. 水岸三角水草簇：锐利单片斜挑三角草叶（DoubleSide + flatShading + 鲜亮水彩绿系）
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

export const AQUATIC_GREEN_GARDEN_PALETTE = Object.freeze({
  lilyPads:     [0x76c23e, 0x8ad24c, 0x62ae38, 0x7ec844],
  lotusOuter:   [0xf7a2bc, 0xfce6ee],
  lotusInner:   0xfdecf2,
  lotusCore:    0xf6d44e,
  reedStalks:   [0x588a42, 0x679a4c, 0x4f7e3c],
  reedPlume:    0x865736,
  reedBlades:   [0x488f3d, 0x5aa649, 0x72bc4e],
  wetlandGrass: [0x4c9440, 0x5ca848, 0x7ac250, 0x84cc52],
});

/** 学院路绿园 1:1 缺口圆形荷叶几何（半径 1.0，XZ 平面） */
export function createGreenGardenLilyPadGeo() {
  const shape = new THREE.Shape();
  const r = 1.0;
  const notch = 0.28;
  shape.moveTo(0, 0);
  shape.absarc(0, 0, r, notch, Math.PI * 2 - notch, false);
  shape.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(shape, 18);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** 学院路绿园 1:1 双层莲花外瓣几何 */
export function createGreenGardenLotusPetalOuterGeo() {
  return new THREE.ConeGeometry(0.115, 0.30, 5);
}

/** 学院路绿园 1:1 双层莲花内瓣几何 */
export function createGreenGardenLotusPetalInnerGeo() {
  return new THREE.ConeGeometry(0.085, 0.24, 5);
}

/** 学院路绿园 1:1 嫩黄莲蓬心几何 */
export function createGreenGardenLotusCoreGeo() {
  return new THREE.CylinderGeometry(0.085, 0.06, 0.09, 7);
}

/** 学院路绿园 1:1 纤细芦苇/香蒲秆（底端在 y=0，高 1.0） */
export function createGreenGardenReedStalkGeo() {
  const geo = new THREE.CylinderGeometry(0.015, 0.022, 1.0, 6);
  geo.translate(0, 0.5, 0);
  return geo;
}

/** 学院路绿园 1:1 深棕圆柱香蒲穗（底端在 y=0，高 1.0，严禁尖锥！） */
export function createGreenGardenReedPlumeGeo() {
  const geo = new THREE.CylinderGeometry(0.032, 0.037, 1.0, 6);
  geo.translate(0, 0.5, 0);
  return geo;
}

/**
 * 学院路绿园 1:1 锐利单片斜挑剑形苇叶/三角水草几何
 * 局部坐标：底宽 [-1..+1] (沿 X)，高 [0..1] (沿 Y)，外挑倾尖 +0.35 (沿 Z)
 * 通过 scale(halfW, height, leanFactor * height) 即可实例化任意宽窄与斜度！
 */
export function createGreenGardenSwordBladeGeo() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array([
    -1.0, 0.0, 0.0,
     1.0, 0.0, 0.0,
     0.0, 1.0, 1.0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function _seeded(seed) {
  let s = (Math.floor(seed * 9301 + 49297) % 233280 + 233280) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * 批量铺设学院路绿园标准水面植物与芦苇（InstancedMesh 合批，零闪烁、极低 DrawCall）
 * @param {THREE.Object3D} parent
 * @param {Array<{type:'lotus'|'waterlily'|'reed'|'wetland_grass'|'iris', x:number, z:number, waterY?:number, scale?:number, rotY?:number, seed?:number}>} specs
 * @param {{ namePrefix?: string, waterY?: number, disposable?: boolean }} opts
 */
export function addCampusAquaticFloraBatch(parent, specs = [], {
  namePrefix = 'CampusAquaticFlora',
  waterY = 0,
  disposable = true,
} = {}) {
  const group = new THREE.Group();
  group.name = namePrefix;
  group.userData.noBuildingFade = true;
  if (parent) parent.add(group);
  if (!Array.isArray(specs) || !specs.length) return group;

  const geos = {
    pad:     createGreenGardenLilyPadGeo(),
    pOuter:  createGreenGardenLotusPetalOuterGeo(),
    pInner:  createGreenGardenLotusPetalInnerGeo(),
    core:    createGreenGardenLotusCoreGeo(),
    stalk:   createGreenGardenReedStalkGeo(),
    plume:   createGreenGardenReedPlumeGeo(),
    blade:   createGreenGardenSwordBladeGeo(),
  };

  const mkMat = (roughness, { flatShading = false, doubleSide = false } = {}) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness,
      metalness: 0,
      envMapIntensity: 0,
      flatShading,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      shadowSide: THREE.DoubleSide,
    });
    m.userData._campus3to2Patched = 'prefab_aquatic';
    m.userData.noSnow = true;
    if (disposable) m.userData._disposableCampusMat = true;
    return m;
  };

  const mats = {
    pad:   mkMat(0.72, { doubleSide: true }),
    petal: mkMat(0.58),
    reed:  mkMat(0.86, { flatShading: true }),
    blade: mkMat(0.84, { flatShading: true, doubleSide: true }),
  };

  const buckets = {
    pad:    { geo: geos.pad,    mat: mats.pad,   castShadow: false, items: [] },
    pOuter: { geo: geos.pOuter, mat: mats.petal, castShadow: false, items: [] },
    pInner: { geo: geos.pInner, mat: mats.petal, castShadow: false, items: [] },
    core:   { geo: geos.core,   mat: mats.petal, castShadow: false, items: [] },
    stalk:  { geo: geos.stalk,  mat: mats.reed,  castShadow: true,  items: [] },
    plume:  { geo: geos.plume,  mat: mats.reed,  castShadow: true,  items: [] },
    blade:  { geo: geos.blade,  mat: mats.blade, castShadow: true,  items: [] },
  };

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();

  const pushEuler = (bk, x, y, z, sx, sy, sz, hex, rx = 0, ry = 0, rz = 0) => {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    buckets[bk].items.push({ matrix: _m.clone(), color: hex });
  };

  const pushQuat = (bk, x, y, z, sx, sy, sz, hex, quat) => {
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, quat, _s);
    buckets[bk].items.push({ matrix: _m.clone(), color: hex });
  };

  const emitLotusFlower = (fx, fy, fz, fScale, petalHex, yaw) => {
    const cY = Math.cos(yaw), sY = Math.sin(yaw);
    const rotXZ = (lx, lz) => [fx + lx * cY + lz * sY, fz - lx * sY + lz * cY];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const [px, pz] = rotXZ(Math.cos(a) * 0.16 * fScale, Math.sin(a) * 0.16 * fScale);
      pushEuler('pOuter', px, fy + 0.09 * fScale, pz, fScale, fScale, fScale, petalHex, Math.sin(a) * 0.96, yaw, -Math.cos(a) * 0.96);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const [px, pz] = rotXZ(Math.cos(a) * 0.085 * fScale, Math.sin(a) * 0.085 * fScale);
      pushEuler('pInner', px, fy + 0.14 * fScale, pz, fScale, fScale, fScale, AQUATIC_GREEN_GARDEN_PALETTE.lotusInner, Math.sin(a) * 0.45, yaw, -Math.cos(a) * 0.45);
    }
    pushEuler('core', fx, fy + 0.11 * fScale, fz, fScale, fScale, fScale, AQUATIC_GREEN_GARDEN_PALETTE.lotusCore, 0, yaw, 0);
  };

  let idx = 0;
  for (const sp of specs) {
    if (!sp) continue;
    const type = sp.type || 'lotus';
    const x = sp.x || 0;
    const z = sp.z || 0;
    const wy = Number.isFinite(sp.waterY) ? sp.waterY : waterY;
    const sc = sp.scale || 1.0;
    const rotY = sp.rotY || 0;
    const rand = _seeded((sp.seed || 17) + idx * 31.7 + x * 13.1 + z * 7.9);
    const stagger = (idx % 6) * 0.005;
    idx++;

    if (type === 'reed') {
      const nStalks = 3 + (idx % 2);
      for (let i = 0; i < nStalks; i++) {
        const ang = (i / nStalks) * Math.PI * 2 + rand() * 0.8;
        const rad = (0.08 + rand() * 0.28) * sc;
        const rx = x + Math.cos(ang) * rad;
        const rz = z + Math.sin(ang) * rad;
        const h = (1.22 + rand() * 0.36) * sc;
        const baseY = wy - 0.24;
        _dir.set((rand() - 0.5) * 0.12, 1.0, (rand() - 0.5) * 0.12).normalize();
        const qStalk = new THREE.Quaternion().setFromUnitVectors(_up, _dir);
        const sCol = AQUATIC_GREEN_GARDEN_PALETTE.reedStalks[(idx + i) % AQUATIC_GREEN_GARDEN_PALETTE.reedStalks.length];
        pushQuat('stalk', rx, baseY, rz, sc, h, sc, sCol, qStalk);
        const headStart = h * 0.72;
        pushQuat('plume', rx + _dir.x * headStart, baseY + _dir.y * headStart, rz + _dir.z * headStart, sc, h * 0.20, sc, AQUATIC_GREEN_GARDEN_PALETTE.reedPlume, qStalk);
        for (let b = 0; b < 3; b++) {
          const yaw = (b / 3) * Math.PI * 2 + rand() * 1.4;
          const bh = h * (0.48 + rand() * 0.24);
          const lean = 0.22 + rand() * 0.26;
          const hw = (0.038 + rand() * 0.016) * sc;
          const bCol = AQUATIC_GREEN_GARDEN_PALETTE.reedBlades[(i + b) % AQUATIC_GREEN_GARDEN_PALETTE.reedBlades.length];
          pushEuler('blade', rx, baseY + 0.12, rz, hw, bh, lean * bh, bCol, 0, yaw, 0);
        }
      }
    } else if (type === 'wetland_grass' || type === 'iris') {
      const nBlades = 6;
      const baseY = wy - 0.10;
      for (let b = 0; b < nBlades; b++) {
        const angP = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * 0.28 * sc;
        const bx = x + Math.cos(angP) * dist;
        const bz = z + Math.sin(angP) * dist;
        const bh = (0.48 + rand() * 0.28) * sc;
        const hw = (0.048 + rand() * 0.036) * sc;
        const lean = 0.10 + rand() * 0.26;
        const yaw = rand() * Math.PI * 2;
        const gCol = AQUATIC_GREEN_GARDEN_PALETTE.wetlandGrass[Math.floor(rand() * AQUATIC_GREEN_GARDEN_PALETTE.wetlandGrass.length)];
        pushEuler('blade', bx, baseY, bz, hw, bh, lean * bh, gCol, 0, yaw, 0);
      }
    } else if (type === 'waterlily') {
      const nPads = 3;
      for (let k = 0; k < nPads; k++) {
        const a = rotY + (k / nPads) * Math.PI * 2 + rand() * 0.5;
        const d = k === 0 ? 0.0 : (0.42 + rand() * 0.28) * sc;
        const r = (0.36 + rand() * 0.16) * sc;
        const col = AQUATIC_GREEN_GARDEN_PALETTE.lilyPads[(idx + k) % AQUATIC_GREEN_GARDEN_PALETTE.lilyPads.length];
        pushEuler('pad', x + Math.cos(a) * d, wy + 0.020 + stagger + k * 0.004, z + Math.sin(a) * d, r, 1, r, col, 0, rand() * Math.PI * 2, 0);
      }
      emitLotusFlower(x, wy + 0.036 + stagger, z, 0.72 * sc, 0xfce6ee, rotY);
    } else {
      // 'lotus' — 绿园标志性 V 缺口翠绿荷叶 + 双层十瓣饱满粉白莲花
      const nPads = 3;
      for (let k = 0; k < nPads; k++) {
        const a = rotY + (k / nPads) * Math.PI * 2 + rand() * 0.6;
        const d = k === 0 ? 0.0 : (0.62 + rand() * 0.36) * sc;
        const r = (0.52 + rand() * 0.28) * sc;
        const col = AQUATIC_GREEN_GARDEN_PALETTE.lilyPads[(idx + k) % AQUATIC_GREEN_GARDEN_PALETTE.lilyPads.length];
        pushEuler('pad', x + Math.cos(a) * d, wy + 0.022 + stagger + k * 0.004, z + Math.sin(a) * d, r, 1, r, col, 0, rand() * Math.PI * 2, 0);
      }
      const pHex = AQUATIC_GREEN_GARDEN_PALETTE.lotusOuter[idx % AQUATIC_GREEN_GARDEN_PALETTE.lotusOuter.length];
      emitLotusFlower(x, wy + 0.042 + stagger, z, 0.96 * sc, pHex, rotY);
    }
  }

  const colObj = new THREE.Color();
  for (const [k, bk] of Object.entries(buckets)) {
    if (!bk.items.length) { bk.geo.dispose(); continue; }
    const inst = new THREE.InstancedMesh(bk.geo, bk.mat, bk.items.length);
    inst.name = `${namePrefix}_${k}`;
    inst.castShadow = bk.castShadow;
    inst.receiveShadow = false;
    for (let i = 0; i < bk.items.length; i++) {
      inst.setMatrixAt(i, bk.items[i].matrix);
      colObj.setHex(bk.items[i].color);
      inst.setColorAt(i, colObj);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return group;
}
