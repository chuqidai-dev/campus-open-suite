import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  CAMPUS_LAWN_MAT,
  CAMPUS_ASPHALT_MAT,
  CAMPUS_CURB_GRAY_MAT,
  CAMPUS_CURB_YELLOW_MAT,
  CAMPUS_PLAZA_STONE_MAT,
  CAMPUS_SIDEWALK_MAT,
  CAMPUS_RED_BRICK_MAT,
  CAMPUS_DARK_BRICK_WALK_MAT,
  CAMPUS_ROAD_WHITE_MAT,
  CAMPUS_ROAD_YELLOW_MAT,
  CAMPUS_HEDGE_MAT,
} from './campus-materials.js';

/**
 * 北航学院路 3D 校园 · 全校草坪统一连续花岗岩收边（Curb）生成与断口桥接系统 v2
 *
 * 思路（精确顶面矢量边界提取 + 4m 空间三角形网格 O(1) 毫米级同高程可见面裁决 + 连续折线倒角合批）：
 * 1. 扫描静态合批前的全校地面及可步行平台层（含新主楼 3.6m 庭院平台），按类别登记真实朝上顶部三角形（草坪 / 铺装 / 沥青 / 现有路缘 / 水体 / 建筑实体）；
 * 2. 同时提取草坪外边界与覆于草坪之上的铺装/沥青切口外边界（仅提取真实朝上顶面，杜绝底面翻转干扰，零栅格锯齿）；
 * 3. 沿每条候选边界按 0.14m 精细步长检查「一侧真实可见为草坪、另一侧真实可见为铺装/沥青/基座（非草坪、非水体、非上升墙体）且当前不被既有路缘石实体覆盖」，
 * 自动为所有裸边草坪（含绿园蜿蜒园路、新主楼庭院、宿舍区与各楼宇绿地）补齐连续花岗岩收边，同时无缝桥接既有路缘石转角断口（修复收边不连贯）；
 * 4. 将所有有效收边段按「草坪在左、外侧在右」统一方向串接成连续折线/闭合环，按斜接角（miter）一次合批为唯一 1 个 `BufferGeometry`（仅 1 次 DrawCall，零转角重叠闪烁、零缺口）。
*/

const CELL_SIZE = 4.0;
const CAT_NONE = 0;
const CAT_LAWN = 1;
const CAT_PAVING = 2;
const CAT_ASPHALT = 3;
const CAT_WATER = 4;
const CAT_BLDG = 5;

let _sharedGraniteCurbMat = null;
/**
 * 全图统一标准 1.00m 等长花岗岩路缘石材质（基础色严格对齐 CAMPUS_CURB_GRAY_MAT #c2c1ba，
 * 按弧长等分铺装模数：每块 ~1.00m 等长石块 + 细腻芝麻灰花岗岩微粒 + 两侧轻倒角高光 + 整齐 2.5cm 勾缝线，
 * 彻底告别长短不一、断断续续的素灰条！）
 */
export function getSharedGraniteCurbMat() {
  if (_sharedGraniteCurbMat) return _sharedGraniteCurbMat;
  const W = 128, H = 64;
  const data = new Uint8Array(W * H * 4);
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  // 基础花岗岩色 #c2c1ba = (194, 193, 186)
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    // 两侧倒角轻提亮 + 内收微暗，勾勒真实成品花岗岩路缘石棱线
    let edgeShift = 0;
    if (v < 0.12 || v > 0.88) edgeShift = 8;
    else if (v < 0.18 || v > 0.82) edgeShift = -5;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      // 确定性 2×2 像素芝麻灰花岗岩微粒（柔和克制 ±5，契合学院路水彩像素风）
      const gx = x >> 1, gy = y >> 1;
      const h1 = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
      const noise = ((h1 - Math.floor(h1)) - 0.5) * 10;
      let r = 194 + edgeShift + noise;
      let g = 193 + edgeShift + noise;
      let b = 186 + edgeShift + noise * 0.9;
      // 标准 1.00m 石块端头整齐勾缝（总宽 ~2.5cm，中心细缝 #8f8e86 + 两侧 1px 倒角微影）
      const dJoint = Math.min(u, 1.0 - u);
      if (dJoint < 0.012) {
        r = 143 + noise * 0.3;
        g = 142 + noise * 0.3;
        b = 134 + noise * 0.3;
      } else if (dJoint < 0.022) {
        r -= 14; g -= 14; b -= 13;
      } else if (dJoint < 0.036) {
        r += 5; g += 5; b += 4;
      }
      const off = (y * W + x) * 4;
      data[off]     = clamp(r);
      data[off + 1] = clamp(g);
      data[off + 2] = clamp(b);
      data[off + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  mat.name = 'Campus_StandardGraniteCurb_1m';
  mat.userData = { _isCurb: true, _noVColBake: true };
  _sharedGraniteCurbMat = mat;
  return mat;
}

const ALL_PAVING_HEX = new Set([
  'e7e1d2', 'c9c2b0', 'd8d1c2', 'd2cdc2', 'd6d0c0', 'cbc6b8', 'dad4c6',
  'b47f72', '8d6359', '8e9298', 'c8d0d6', 'd4dade', 'd9d4c7', 'b8b6ae',
  'b56b5a', 'dfe3dc', 'e6e6de', 'bcbab2', 'c6c4bc', 'd5d2c8', 'c2bfb5',
  'b9b7af', 'c9c7bf', 'd0cec6', 'a9a79f', 'b5b2a8', 'dcd7cc', 'd9d4c9',
  'c5c2ba', 'c8c5bc', 'd1cec4', 'bab7ae',
]);

function inSportsField(x, z) {
  return x > -145.5 && x < 28.5 && z > -78.5 && z < 102.5;
}

// 绿园内部园路与草地已自带与路面齐平的浅暖石平铺收边，严禁叠加高出地面的 3D 抬高路缘石
function inGreenGarden(x, z) {
  return x >= -148.5 && x <= 100.2 && z >= -476.2 && z <= -345.5;
}

function pointInTri2D(px, pz, ax, az, bx, bz, cx, cz) {
  const v0x = cx - ax, v0z = cz - az;
  const v1x = bx - ax, v1z = bz - az;
  const v2x = px - ax, v2z = pz - az;
  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-10) return false;
  const inv = 1.0 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  if (u < -1e-4) return false;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return v >= -1e-4 && (u + v) <= 1.0002;
}

function distSqPointSeg2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-10) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const qx = ax + t * dx, qz = az + t * dz;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

function distSqPointTri2D(px, pz, ax, az, bx, bz, cx, cz) {
  if (pointInTri2D(px, pz, ax, az, bx, bz, cx, cz)) return 0;
  const d1 = distSqPointSeg2D(px, pz, ax, az, bx, bz);
  const d2 = distSqPointSeg2D(px, pz, bx, bz, cx, cz);
  const d3 = distSqPointSeg2D(px, pz, cx, cz, ax, az);
  return Math.min(d1, d2, d3);
}

class SpatialTriGrid {
  constructor(cell = CELL_SIZE) {
    this.cell = cell;
    this.map = new Map();
    this.large = [];
    this.count = 0;
    this.minX = 1e9;
    this.maxX = -1e9;
    this.minZ = 1e9;
    this.maxZ = -1e9;
  }
  _key(ix, iz) { return (ix + 16384) * 32768 + (iz + 16384); }
  addTri(rec) {
    this.count++;
    if (rec.minX < this.minX) this.minX = rec.minX;
    if (rec.maxX > this.maxX) this.maxX = rec.maxX;
    if (rec.minZ < this.minZ) this.minZ = rec.minZ;
    if (rec.maxZ > this.maxZ) this.maxZ = rec.maxZ;
    const c = this.cell;
    const x0 = Math.floor(rec.minX / c);
    const x1 = Math.floor(rec.maxX / c);
    const z0 = Math.floor(rec.minZ / c);
    const z1 = Math.floor(rec.maxZ / c);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 1600) {
      this.large.push(rec);
      return;
    }
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const k = (ix + 16384) * 32768 + zOff;
        let arr = this.map.get(k);
        if (!arr) { arr = []; this.map.set(k, arr); }
        arr.push(rec);
      }
    }
  }
  queryCell(x, z) {
    const ix = Math.floor(x / this.cell);
    const iz = Math.floor(z / this.cell);
    return this.map.get((ix + 16384) * 32768 + (iz + 16384)) || null;
  }
  queryRadius(x, z, r) {
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    const out = [];
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const arr = this.map.get((ix + 16384) * 32768 + zOff);
        if (arr) for (let i = 0; i < arr.length; i++) out.push(arr[i]);
      }
    }
    return out;
  }
}

class SpatialSegGrid {
  constructor(cell = 4.0) {
    this.cell = cell;
    this.map = new Map();
  }
  addSeg(seg) {
    const c = this.cell;
    const pad = seg.r || 0.2;
    const x0 = Math.floor((Math.min(seg.ax, seg.bx) - pad) / c);
    const x1 = Math.floor((Math.max(seg.ax, seg.bx) + pad) / c);
    const z0 = Math.floor((Math.min(seg.az, seg.bz) - pad) / c);
    const z1 = Math.floor((Math.max(seg.az, seg.bz) + pad) / c);
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const k = (ix + 16384) * 32768 + zOff;
        let arr = this.map.get(k);
        if (!arr) { arr = []; this.map.set(k, arr); }
        arr.push(seg);
      }
    }
  }
  hasNear(px, pz, refY, maxDist, interiorOnly = false) {
    if (this.map.size === 0) return null;
    const c = this.cell;
    const x0 = Math.floor((px - maxDist) / c), x1 = Math.floor((px + maxDist) / c);
    const z0 = Math.floor((pz - maxDist) / c), z1 = Math.floor((pz + maxDist) / c);
    const d2 = maxDist * maxDist;
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const arr = this.map.get((ix + 16384) * 32768 + zOff);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          if (Math.abs(s.yTop - refY) > 0.65) continue;
          if (interiorOnly) {
            const dx = s.bx - s.ax, dz = s.bz - s.az;
            const l2 = dx * dx + dz * dz;
            if (l2 < 1e-8) continue;
            const t = ((px - s.ax) * dx + (pz - s.az) * dz) / l2;
            if (t < 0.04 || t > 0.96) continue;
            const qx = s.ax + t * dx, qz = s.az + t * dz;
            if ((px - qx) * (px - qx) + (pz - qz) * (pz - qz) <= d2) return s;
          } else {
            if (distSqPointSeg2D(px, pz, s.ax, s.az, s.bx, s.bz) <= d2) return s;
          }
        }
      }
    }
    return null;
  }
}

function isWaterMesh(obj, mats) {
  const nm = (obj.name || '').toLowerCase();
  if (nm.includes('pond') || nm.includes('water') || nm.includes('lake') || nm.includes('pool')) return true;
  return mats.some((m) => {
    if (!m) return false;
    if (m.isShaderMaterial && m.uniforms && (m.uniforms.uPondBounds || m.uniforms.uTime)) return true;
    if (m.color && m.roughness !== undefined && m.roughness < 0.45) {
      const c = m.color;
      if (c.b > c.r * 1.18 && c.b > c.g * 0.96 && c.b > 0.35) return true;
    }
    return false;
  });
}

function isHedgeOrFoliageMat(m) {
  if (!m) return false;
  if (m === CAMPUS_HEDGE_MAT || m === CAMPUS_LAWN_MAT) return true;
  const tag = String(m.userData?._campus3to2Patched || '');
  return tag.includes('hedge') || tag.includes('photinia') || tag.includes('bush') || tag.includes('cone') || tag.includes('bark') || tag.includes('lawn');
}

function isPavingMat(m, isFlatSlab = false) {
  if (!m || m.transparent || isHedgeOrFoliageMat(m) || m === CAMPUS_ASPHALT_MAT) return false;
  const tag = String(m.userData?._campus3to2Patched || '');
  if (
    m === CAMPUS_PLAZA_STONE_MAT ||
    m === CAMPUS_SIDEWALK_MAT ||
    m === CAMPUS_RED_BRICK_MAT ||
    m === CAMPUS_DARK_BRICK_WALK_MAT ||
    tag.startsWith('campus_t3_paving')
  ) return true;
  if (m.color && (m.roughness === undefined || m.roughness >= 0.70)) {
    if (ALL_PAVING_HEX.has(m.color.getHexString())) return true;
    // 贴图石板/花岗岩广场板（如求是广场/绿园东南入口/新主楼格纹广场，color=ffffff + map + 平铺薄板）
    if (isFlatSlab && m.map && !m.alphaMap && (m.metalness ?? 0) <= 0.15) return true;
  }
  return false;
}

function isCurbMat(m) {
  return m === CAMPUS_CURB_GRAY_MAT || m === CAMPUS_CURB_YELLOW_MAT || !!(m && m.userData && m.userData._isCurb);
}

function isSkipHelperName(obj) {
  let p = obj;
  for (let d = 0; d < 4 && p; d++, p = p.parent) {
    const n = p.name || '';
    if (
      n === 'Campus_UnifiedStreetTreePits' ||
      n === 'Campus_CozyTrees' ||
      n === 'Campus_UnifiedLawnCurbs' ||
      n === 'CampusPrimaryRoad_WhiteEdgeLines' ||
      n.includes('Bikes') ||
      n.includes('Cars') ||
      n.includes('Pedestrian')
    ) return true;
  }
  return false;
}

/**
 * 仅提取网格「朝上顶面（triN.y > 0.72）」的外边界有向半边
 * 返回 [{ ax, az, bx, bz, nx, nz, len, y }]，其中 (nx, nz) = (-dz/len, +dx/len) 严格指向该网格外部。
*/
function extractTopBoundaryEdges(geo, matWorld, yMin, yMax) {
  const pos = geo.attributes.position;
  if (!pos) return [];
  const idx = geo.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  if (triCount <= 0 || triCount > 60000) return [];

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), triN = new THREE.Vector3();

  const qv = (v) => Math.round(v * 500);
  const edgeMap = new Map();
  const out = [];

  const addDirected = (ax, az, bx, bz, yAvg) => {
    const ka = qv(ax) + ',' + qv(az);
    const kb = qv(bx) + ',' + qv(bz);
    if (ka === kb) return;
    const revKey = kb + '|' + ka;
    if (edgeMap.has(revKey)) {
      const cnt = edgeMap.get(revKey).cnt - 1;
      if (cnt <= 0) edgeMap.delete(revKey);
      else edgeMap.get(revKey).cnt = cnt;
      return;
    }
    const fwdKey = ka + '|' + kb;
    const cur = edgeMap.get(fwdKey);
    if (cur) cur.cnt++;
    else edgeMap.set(fwdKey, { ax, az, bx, bz, y: yAvg, cnt: 1 });
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    vA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
    vB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
    vC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);
    const yAvg = (vA.y + vB.y + vC.y) / 3;
    if (yAvg < yMin || yAvg > yMax) continue;
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    triN.crossVectors(e1, e2);
    const nl = triN.length();
    // 严格仅保留真实朝上顶面（triN.y > 0.72 * nl），彻底跳过 BoxGeometry / ExtrudeGeometry 的朝下底面
    if (nl < 1e-6 || triN.y < nl * 0.72) continue;

    addDirected(vA.x, vA.z, vB.x, vB.z, yAvg);
    addDirected(vB.x, vB.z, vC.x, vC.z, yAvg);
    addDirected(vC.x, vC.z, vA.x, vA.z, yAvg);
  }

  for (const e of edgeMap.values()) {
    const dx = e.bx - e.ax, dz = e.bz - e.az;
    const len = Math.hypot(dx, dz);
    if (len < 0.02) continue;
    out.push({
      ax: e.ax, az: e.az, bx: e.bx, bz: e.bz,
      nx: -dz / len, nz: dx / len,
      len, y: e.y,
    });
  }
  return out;
}

const _IDENTITY_MAT4 = new THREE.Matrix4();

export function createCampusLawnCurbBuilder(attachTarget, options = {}) {
  const meshName = options.meshName || 'Campus_UnifiedLawnCurbs';
  const surfGrid = new SpatialTriGrid(CELL_SIZE);
  const curbGrid = new SpatialTriGrid(CELL_SIZE);
  const waterGrid = new SpatialTriGrid(CELL_SIZE);
  const bldgGrid = new SpatialTriGrid(CELL_SIZE);

  const lawnSources = [];
  const pavingSources = [];
  const ingestedObjects = new WeakSet();
  let currentMesh = null;
  let dirty = false;
  let disposed = false;
  let rebuildGen = 0;
  let lastStats = null;

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), triN = new THREE.Vector3();
  const tmpBox = new THREE.Box3();
  const instM = new THREE.Matrix4();
  const instW = new THREE.Matrix4();

  const registerTopTris = (grid, geo, matW, cat, yMin, yMax, pad = 0, topOnly = true, yBounds = null) => {
    const pos = geo.attributes.position;
    if (!pos) return 0;
    const idx = geo.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    if (triCount <= 0 || triCount > 60000) return 0;
    let added = 0;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(matW);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matW);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matW);
      const yAvg = (vA.y + vB.y + vC.y) / 3;
      if (yAvg < yMin || yAvg > yMax) continue;
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      triN.crossVectors(e1, e2);
      const nl = triN.length();
      if (nl < 1e-6) continue;
      if (topOnly ? (triN.y < nl * 0.65) : (Math.abs(triN.y) < nl * 0.65)) continue;
      const rec = {
        ax: vA.x, az: vA.z, bx: vB.x, bz: vB.z, cx: vC.x, cz: vC.z,
        minX: Math.min(vA.x, vB.x, vC.x) - pad,
        maxX: Math.max(vA.x, vB.x, vC.x) + pad,
        minZ: Math.min(vA.z, vB.z, vC.z) - pad,
        maxZ: Math.max(vA.z, vB.z, vC.z) + pad,
        y: yAvg,
        cat,
      };
      if (yBounds) { rec.yMin = yBounds[0]; rec.yMax = yBounds[1]; }
      grid.addTri(rec);
      added++;
    }
    return added;
  };

  const registerBoxFootprint = (grid, minX, maxX, minZ, maxZ, yMinB, yMaxB, cat, pad = 0) => {
    const r1 = {
      ax: minX, az: minZ, bx: maxX, bz: minZ, cx: maxX, cz: maxZ,
      minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad,
      y: yMaxB, yMin: yMinB, yMax: yMaxB, cat,
    };
    const r2 = {
      ax: minX, az: minZ, bx: maxX, bz: maxZ, cx: minX, cz: maxZ,
      minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad,
      y: yMaxB, yMin: yMinB, yMax: yMaxB, cat,
    };
    grid.addTri(r1);
    grid.addTri(r2);
  };

  // Pass 1：收集地面及可步行平台层（含 3.6m 新主楼中庭）、现有路缘石、水体与上升建筑墙体（支持流式分批增量登记，在静态合批前提取世界坐标矢量边）
  const ingest = (scanRoot) => {
    if (!scanRoot) return;
    scanRoot.updateMatrixWorld(true);
    scanRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || !obj.geometry || !obj.material) return;
      if (ingestedObjects.has(obj)) return;
      if (isSkipHelperName(obj)) return;
      if (obj.userData && (obj.userData.campusGeneratedTree || obj.userData.dynamic || obj.userData.noAutoLawnCurb)) return;
      ingestedObjects.add(obj);
      dirty = true;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const geo = obj.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox) return;

      if (mats.some((m) => m === CAMPUS_ROAD_WHITE_MAT || m === CAMPUS_ROAD_YELLOW_MAT)) return;

      const handleOne = (matW) => {
        tmpBox.copy(geo.boundingBox).applyMatrix4(matW);
        const sx = tmpBox.max.x - tmpBox.min.x;
        const sy = tmpBox.max.y - tmpBox.min.y;
        const sz = tmpBox.max.z - tmpBox.min.z;
        const yMinB = tmpBox.min.y, yMaxB = tmpBox.max.y;

        // 1) 草坪（地面层及可步行平台 yMax ∈ [-0.20, 4.30]，排除操场球场、高空屋顶绿化与极小装饰绿垫）
        if (mats.includes(CAMPUS_LAWN_MAT)) {
          if (yMaxB < -0.20 || yMaxB > 4.30) return;
          const cx = (tmpBox.min.x + tmpBox.max.x) * 0.5;
          const cz = (tmpBox.min.z + tmpBox.max.z) * 0.5;
          if (inSportsField(cx, cz) && sx > 20 && sz > 20) return;
          registerTopTris(surfGrid, geo, matW, CAT_LAWN, -0.25, 4.35, 0, true);
          if (Math.max(sx, sz) >= 1.1 && Math.min(sx, sz) >= 0.55) {
            const edges = extractTopBoundaryEdges(geo, matW, -0.25, 4.35);
            if (edges.length > 0) {
              lawnSources.push({ edges, yTop: yMaxB, name: obj.name || obj.parent?.name || '' });
            }
          }
          return;
        }

        // 2) 既有路缘石 / 道牙 / 矮砖花坛边墙（仅认显式路缘材质或真实有厚度 >=7.5cm 的非铺装窄边墙，绝不误把绿园 2cm 鹅卵石平砖当路缘）
        const hasExplicitCurbMat = mats.some(isCurbMat);
        const isFlatSlab = sy <= 0.45 && Math.max(sx, sz) >= 1.4 && Math.min(sx, sz) >= 0.65;
        const hasPaving = mats.some((m) => isPavingMat(m, isFlatSlab));
        const nm = (obj.name || '').toLowerCase();
        const isNarrowLowBorder = (
          !hasPaving && !mats.some(isHedgeOrFoliageMat) && !mats.includes(CAMPUS_ASPHALT_MAT) &&
          yMaxB >= 0.06 && yMaxB <= 4.40 && sy >= 0.075 && sy <= 0.65 &&
          ((Math.min(sx, sz) <= 0.44 && Math.max(sx, sz) >= 0.45) || nm.includes('curb') || nm.includes('edging'))
        );
        if ((hasExplicitCurbMat && yMaxB <= 4.45) || isNarrowLowBorder) {
          registerTopTris(curbGrid, geo, matW, 1, -0.10, 4.50, 0.14, true);
          if (hasExplicitCurbMat) return;
        }

        // 3) 水体（绿园湖泊/水池自然驳岸，不加花岗岩硬路缘）
        if (isWaterMesh(obj, mats)) {
          if (yMaxB >= -1.2 && yMinB <= 0.5) {
            registerTopTris(waterGrid, geo, matW, CAT_WATER, -1.5, 0.6, 0.72, false);
          }
          return;
        }

        // 4) 沥青道路
        if (mats.includes(CAMPUS_ASPHALT_MAT)) {
          if (yMaxB < -0.20 || yMaxB > 4.20) return;
          registerTopTris(surfGrid, geo, matW, CAT_ASPHALT, -0.25, 4.25, 0, true);
          if (Math.max(sx, sz) >= 2.0 && Math.min(sx, sz) >= 1.2) {
            const edges = extractTopBoundaryEdges(geo, matW, -0.30, 4.35);
            if (edges.length > 0) {
              pavingSources.push({ edges, yTop: yMaxB, cat: CAT_ASPHALT, name: obj.name || obj.parent?.name || '' });
            }
          }
          return;
        }

        // 5) 石材/砖砌人行道、广场、贴图石板广场与园路铺装
        if (hasPaving) {
          if (yMaxB < -0.25 || yMaxB > 4.30 || sy > 0.85) return;
          const isHugeBase = sx > 260 && sz > 260 && !(obj.name || '').startsWith('Dayuncun_SiteGround_');
          registerTopTris(surfGrid, geo, matW, CAT_PAVING, -0.30, 4.35, 0, true);
          if (!isHugeBase && Math.max(sx, sz) >= 1.4 && Math.min(sx, sz) >= 0.75) {
            const edges = extractTopBoundaryEdges(geo, matW, -0.30, 4.35);
            if (edges.length > 0) {
              pavingSources.push({ edges, yTop: yMaxB, cat: CAT_PAVING, name: obj.name || obj.parent?.name || '' });
            }
          }
          return;
        }

        // 6) 实体建筑墙体（用真实顶面/底面三角形精准登记旋转/弧形建筑基底，彻底杜绝弧形楼 AABB 空角误截断周边草坪收边！）
        if (sy > 1.2 && Math.max(sx, sz) > 1.2 && Math.min(sx, sz) > 0.22 && !mats.some(isHedgeOrFoliageMat) && sx < 240 && sz < 240) {
          const triAdded = registerTopTris(bldgGrid, geo, matW, CAT_BLDG, yMinB - 0.10, yMaxB + 0.10, 0.10, true, [yMinB, yMaxB]);
          if (triAdded === 0) {
            registerBoxFootprint(bldgGrid, tmpBox.min.x, tmpBox.max.x, tmpBox.min.z, tmpBox.max.z, yMinB, yMaxB, CAT_BLDG, 0.10);
          }
        }
      };

      if (obj.isInstancedMesh) {
        const cnt = Math.min(obj.count || 0, 12000);
        for (let i = 0; i < cnt; i++) {
          obj.getMatrixAt(i, instM);
          if (Math.abs(instM.elements[0]) + Math.abs(instM.elements[5]) + Math.abs(instM.elements[10]) < 1e-4) continue;
          instW.multiplyMatrices(obj.matrixWorld, instM);
          handleOne(instW);
        }
      } else {
        handleOne(obj.matrixWorld);
      }
    });
  };

  const removeCurrentMesh = () => {
    if (!currentMesh) return;
    if (currentMesh.parent) currentMesh.parent.remove(currentMesh);
    try { currentMesh.geometry?.dispose(); } catch {}
    currentMesh = null;
  };

  // 同高程精确地面可见面查询（最高 y 胜出 = 真实 Z-buffer 可见材质；零临时数组/对象分配，消除 GC 抖动）
  const isNearWater = (x, z, refY, r = 0.68) => {
    if (refY > 1.0 || waterGrid.count === 0) return false;
    if (x < waterGrid.minX - r || x > waterGrid.maxX + r || z < waterGrid.minZ - r || z > waterGrid.maxZ + r) return false;
    const c = waterGrid.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    const r2 = r * r;
    const wMap = waterGrid.map;
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const arr = wMap.get((ix + 16384) * 32768 + zOff);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const t = arr[i];
          if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
          if (distSqPointTri2D(x, z, t.ax, t.az, t.bx, t.bz, t.cx, t.cz) <= r2) return true;
        }
      }
    }
    return false;
  };

  const isInsideBuildingAtY = (x, z, refY) => {
    if (bldgGrid.count === 0) return false;
    const arr = bldgGrid.queryCell(x, z);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const t = arr[i];
      // 仅当墙体真正从 refY 所在层向上升起 (> refY + 0.80) 时才算墙体阻挡
      if (t.yMin > refY + 0.40 || t.yMax < refY + 0.85) continue;
      if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
      if (pointInTri2D(x, z, t.ax, t.az, t.bx, t.bz, t.cx, t.cz)) return true;
    }
    return false;
  };

  const findExistingCurbNear = (x, z, refY, r = 0.08) => {
    if (curbGrid.count === 0) return null;
    const rq = r + 0.14;
    if (x < curbGrid.minX - rq || x > curbGrid.maxX + rq || z < curbGrid.minZ - rq || z > curbGrid.maxZ + rq) return null;
    const c = curbGrid.cell;
    const x0 = Math.floor((x - rq) / c), x1 = Math.floor((x + rq) / c);
    const z0 = Math.floor((z - rq) / c), z1 = Math.floor((z + rq) / c);
    const r2 = r * r;
    const cMap = curbGrid.map;
    let bestY = null, bestD2 = r2;
    for (let iz = z0; iz <= z1; iz++) {
      const zOff = iz + 16384;
      for (let ix = x0; ix <= x1; ix++) {
        const arr = cMap.get((ix + 16384) * 32768 + zOff);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const t = arr[i];
          if (Math.abs(t.y - refY) > 0.55) continue;
          if (x < t.minX - r || x > t.maxX + r || z < t.minZ - r || z > t.maxZ + r) continue;
          const d2 = distSqPointTri2D(x, z, t.ax, t.az, t.bx, t.bz, t.cx, t.cz);
          if (d2 <= bestD2) {
            bestD2 = d2;
            bestY = t.y;
          }
        }
      }
    }
    return bestY;
  };

  let _csCat = CAT_NONE;
  let _csY = 0;
  const classifySurfaceInto = (x, z, refY) => {
    if (isInsideBuildingAtY(x, z, refY)) { _csCat = CAT_BLDG; _csY = refY + 2.0; return; }
    if (isNearWater(x, z, refY, 0.58)) { _csCat = CAT_WATER; _csY = refY; return; }
    let bestCat = CAT_NONE;
    let bestY = -1e9;
    const testList = (arr) => {
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        const t = arr[i];
        if (Math.abs(t.y - refY) > 0.65) continue;
        if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
        if (!pointInTri2D(x, z, t.ax, t.az, t.bx, t.bz, t.cx, t.cz)) continue;
        if (t.y > bestY + 0.002 || (Math.abs(t.y - bestY) <= 0.002 && t.cat !== CAT_LAWN && bestCat === CAT_LAWN)) {
          bestY = t.y;
          bestCat = t.cat;
        }
      }
    };
    testList(surfGrid.queryCell(x, z));
    if (surfGrid.large.length > 0) testList(surfGrid.large);
    _csCat = bestCat;
    _csY = bestY > -1e8 ? bestY : refY;
  };
  const classifySurface = (x, z, refY) => {
    classifySurfaceInto(x, z, refY);
    return { cat: _csCat, y: _csY };
  };

  const createPass2State = () => ({
    t0: performance.now(),
    emittedSegGrid: new SpatialSegGrid(4.0),
    rawSegments: [],
    ggSegs: 0,
    nmSegs: 0,
    phase: 0, // 0 = lawnSources, 1 = pavingSources, 2 = done
    srcIdx: 0,
    edgeIdx: 0,
    srcSegs: [],
  });

  const STEP = 0.12;
  const PROBE = 0.13;

  const processEdge = (st, e, srcOutSegs, isLawnSrc = false) => {
    const steps = Math.max(1, Math.ceil(e.len / STEP));
    const dt = 1 / steps;
    let runStart = -1;
    let runDir = 0;
    let runMaxY = -1e9;
    let runMinY = 1e9;

    const flushRun = (endIdx) => {
      if (runStart < 0) return;
      const t0 = runStart * dt;
      const t1 = endIdx * dt;
      const segLen = (t1 - t0) * e.len;
      if (segLen >= 0.03) {
        let ax = e.ax + (e.bx - e.ax) * t0;
        let az = e.az + (e.bz - e.az) * t0;
        let bx = e.ax + (e.bx - e.ax) * t1;
        let bz = e.az + (e.bz - e.az) * t1;
        if (runDir < 0) {
          const tx = ax, tz = az;
          ax = bx; az = bz; bx = tx; bz = tz;
        }
        const yBase = Math.max(-0.08, Math.min(4.35, runMaxY));
        const yBot = Math.min(yBase - 0.08, runMinY - 0.08);
        const yTop = yBase + 0.052;
        const seg = { ax, az, bx, bz, yTop, yBot, r: 0.16 };
        st.rawSegments.push(seg);
        srcOutSegs.push(seg);
        if (ax > -150 && ax < 105 && az > -480 && az < -340) st.ggSegs++;
        if (yBase > 3.0) st.nmSegs++;
      }
      runStart = -1;
      runDir = 0;
      runMaxY = -1e9;
      runMinY = 1e9;
    };

    const emittedSegGrid = st.emittedSegGrid;
    for (let s = 0; s < steps; s++) {
      const tm = (s + 0.5) * dt;
      const mx = e.ax + (e.bx - e.ax) * tm;
      const mz = e.az + (e.bz - e.az) * tm;

      if (inSportsField(mx, mz) || inGreenGarden(mx, mz)) { flushRun(s); continue; }
      if (isNearWater(mx, mz, e.y, 0.72) || isInsideBuildingAtY(mx, mz, e.y)) { flushRun(s); continue; }
      // 紧容差 0.075m：精准避让既有路缘石实体本身，同时 100% 捕获并桥接哪怕 0.25~0.8m 的转角断口
      if (findExistingCurbNear(mx, mz, e.y, 0.075) !== null) { flushRun(s); continue; }
      // 下层草坪边线一旦被上层矢量铺装（如 y=0.114 园内小路圆角）直接压盖，立即 0mm 止步，杜绝两层并排错台！
      if (isLawnSrc) {
        classifySurfaceInto(mx, mz, e.y);
        if ((_csCat === CAT_PAVING || _csCat === CAT_ASPHALT) && _csY > e.y + 0.012) { flushRun(s); continue; }
      }
      // 0.065m 精去重（仅去重真正叠合的异源边，不再把距主路 <14cm 的切向圆角提前拦腰斩断！）
      if (emittedSegGrid.hasNear(mx, mz, e.y, 0.065, true)) { flushRun(s); continue; }

      const inX = mx - e.nx * PROBE, inZ = mz - e.nz * PROBE;
      const outX = mx + e.nx * PROBE, outZ = mz + e.nz * PROBE;
      classifySurfaceInto(inX, inZ, e.y);
      const cInCat = _csCat, cInY = _csY;
      classifySurfaceInto(outX, outZ, e.y);
      const cOutCat = _csCat, cOutY = _csY;

      let validDir = 0;
      let localMaxY = e.y;
      let localMinY = e.y;
      if (cInCat === CAT_LAWN && (cOutCat === CAT_PAVING || cOutCat === CAT_ASPHALT || cOutCat === CAT_NONE)) {
        if (cOutCat === CAT_NONE || Math.abs(cInY - cOutY) < 0.42) {
          validDir = 1;
          localMaxY = Math.max(cInY, cOutCat === CAT_NONE ? cInY : cOutY);
          localMinY = Math.min(cInY, cOutCat === CAT_NONE ? cInY : cOutY);
        }
      } else if (cOutCat === CAT_LAWN && (cInCat === CAT_PAVING || cInCat === CAT_ASPHALT)) {
        if (Math.abs(cInY - cOutY) < 0.42) {
          validDir = -1;
          localMaxY = Math.max(cInY, cOutY);
          localMinY = Math.min(cInY, cOutY);
        }
      }

      if (validDir !== 0) {
        if (runStart < 0) {
          runStart = s;
          runDir = validDir;
          runMaxY = localMaxY;
          runMinY = localMinY;
        } else if (runDir !== validDir) {
          flushRun(s);
          runStart = s;
          runDir = validDir;
          runMaxY = localMaxY;
          runMinY = localMinY;
        } else {
          if (localMaxY > runMaxY) runMaxY = localMaxY;
          if (localMinY < runMinY) runMinY = localMinY;
        }
      } else {
        flushRun(s);
      }
    }
    flushRun(steps);
  };

  const stepPass2 = (st, budgetMs = 0) => {
    const sliceT0 = budgetMs > 0 ? performance.now() : 0;
    while (st.phase < 2) {
      const list = st.phase === 0 ? lawnSources : pavingSources;
      const isLawn = st.phase === 0;
      if (st.srcIdx >= list.length) {
        st.phase++;
        st.srcIdx = 0;
        st.edgeIdx = 0;
        st.srcSegs = [];
        continue;
      }
      const edges = list[st.srcIdx].edges;
      while (st.edgeIdx < edges.length) {
        processEdge(st, edges[st.edgeIdx], st.srcSegs, isLawn);
        st.edgeIdx++;
        if (budgetMs > 0 && (st.edgeIdx & 3) === 0 && (performance.now() - sliceT0) >= budgetMs) {
          return false;
        }
      }
      for (let j = 0; j < st.srcSegs.length; j++) st.emittedSegGrid.addSeg(st.srcSegs[j]);
      st.srcSegs = [];
      st.srcIdx++;
      st.edgeIdx = 0;
      if (budgetMs > 0 && (performance.now() - sliceT0) >= budgetMs) {
        return false;
      }
    }
    return true;
  };

  const finishRebuildFromPass2 = (st) => {
    removeCurrentMesh();
    const { t0, rawSegments, ggSegs, nmSegs } = st;

  // Pass 3：严格同点双向串接（SNAP_R=0.075m 且禁止盲目侧向吸附！）+ 链间断口/切向平行错台 Hermite 顺接，从架构根源杜绝切口 14cm 阶梯错台！
  const SNAP_R = 0.075;
  const startBuckets = new Map();
  const endBuckets = new Map();
  const bKey = (x, z) => (Math.floor(x / 0.4) + 32768) * 65536 + (Math.floor(z / 0.4) + 32768);
  for (let i = 0; i < rawSegments.length; i++) {
    const s = rawSegments[i];
    const ks = bKey(s.ax, s.az);
    let aS = startBuckets.get(ks);
    if (!aS) { aS = []; startBuckets.set(ks, aS); }
    aS.push(i);
    const ke = bKey(s.bx, s.bz);
    let aE = endBuckets.get(ke);
    if (!aE) { aE = []; endBuckets.set(ke, aE); }
    aE.push(i);
  }
  const used = new Uint8Array(rawSegments.length);
  const findSegNear = (buckets, x, z, prevY, isStart, dirX, dirZ) => {
    const ix0 = Math.floor(x / 0.4), iz0 = Math.floor(z / 0.4);
    let best = -1, bestD2 = SNAP_R * SNAP_R;
    for (let dz = -1; dz <= 1; dz++) {
      const zOff = iz0 + dz + 32768;
      for (let dx = -1; dx <= 1; dx++) {
        const arr = buckets.get((ix0 + dx + 32768) * 65536 + zOff);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const idx = arr[k];
          if (used[idx]) continue;
          const s = rawSegments[idx];
          if (Math.abs(s.yTop - prevY) > 0.22) continue;
          const px = isStart ? s.ax : s.bx;
          const pz = isStart ? s.az : s.bz;
          const gx = px - x, gz = pz - z;
          const d2 = gx * gx + gz * gz;
          if (d2 > bestD2) continue;
          // 超过 2.5cm 的非重合端头严禁盲目侧向强吸（留给 Pass 3B-3 Hermite 切向顺接），从根源杜绝阶梯小牙！
          if (d2 > 0.025 * 0.025) {
            const d = Math.sqrt(d2);
            const dotG = isStart ? ((gx * dirX + gz * dirZ) / d) : (-(gx * dirX + gz * dirZ) / d);
            if (dotG < 0.45) continue;
          }
          bestD2 = d2; best = idx;
        }
      }
    }
    return best;
  };

  const rawChains = [];
  for (let i = 0; i < rawSegments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const s0 = rawSegments[i];
    const pts = [{ x: s0.ax, z: s0.az, yTop: s0.yTop, yBot: s0.yBot }, { x: s0.bx, z: s0.bz, yTop: s0.yTop, yBot: s0.yBot }];
    let closed = false;

    // 1) 正向延伸
    for (let guard = 0; guard < 3000; guard++) {
      const tail = pts[pts.length - 1];
      const prevT = pts[pts.length - 2];
      if (pts.length >= 3) {
        const dStart2 = (tail.x - pts[0].x) * (tail.x - pts[0].x) + (tail.z - pts[0].z) * (tail.z - pts[0].z);
        if (dStart2 <= SNAP_R * SNAP_R) {
          pts.pop();
          closed = true;
          break;
        }
      }
      const tdx = tail.x - prevT.x, tdz = tail.z - prevT.z, tl = Math.hypot(tdx, tdz) || 1;
      const nxt = findSegNear(startBuckets, tail.x, tail.z, tail.yTop, true, tdx / tl, tdz / tl);
      if (nxt < 0) break;
      used[nxt] = 1;
      const sn = rawSegments[nxt];
      tail.x = (tail.x + sn.ax) * 0.5;
      tail.z = (tail.z + sn.az) * 0.5;
      tail.yTop = Math.max(tail.yTop, sn.yTop);
      tail.yBot = Math.min(tail.yBot, sn.yBot);
      pts.push({ x: sn.bx, z: sn.bz, yTop: sn.yTop, yBot: sn.yBot });
    }

    // 2) 反向延伸（避免在平滑弧线中间强行截断成两个平头端盖！）
    if (!closed) {
      for (let guard = 0; guard < 3000; guard++) {
        const head = pts[0];
        const nextH = pts[1];
        const tail = pts[pts.length - 1];
        if (pts.length >= 3) {
          const dEnd2 = (head.x - tail.x) * (head.x - tail.x) + (head.z - tail.z) * (head.z - tail.z);
          if (dEnd2 <= SNAP_R * SNAP_R) {
            pts.pop();
            closed = true;
            break;
          }
        }
        const hdx = nextH.x - head.x, hdz = nextH.z - head.z, hl = Math.hypot(hdx, hdz) || 1;
        const prv = findSegNear(endBuckets, head.x, head.z, head.yTop, false, hdx / hl, hdz / hl);
        if (prv < 0) break;
        used[prv] = 1;
        const sp = rawSegments[prv];
        head.x = (head.x + sp.bx) * 0.5;
        head.z = (head.z + sp.bz) * 0.5;
        head.yTop = Math.max(head.yTop, sp.yTop);
        head.yBot = Math.min(head.yBot, sp.yBot);
        pts.unshift({ x: sp.ax, z: sp.az, yTop: sp.yTop, yBot: sp.yBot });
      }
    }

    rawChains.push({ pts, closed });
  }

  // Pass 3B：共线微小断口直连焊合（仅限侧向偏移 <=0.055m 的严格共线断口；凡带 6–28cm 平行侧移的均留给 Pass 3B-3 Hermite 顺滑过渡！）
  const canBridgeGap = (pA, pPrevA, pB, pNextB) => {
    const gdx = pB.x - pA.x, gdz = pB.z - pA.z;
    const gLen = Math.hypot(gdx, gdz);
    if (gLen > 0.42) return false;
    if (Math.abs(pA.yTop - pB.yTop) > 0.14) return false;
    if (gLen > 0.05) {
      const gx = gdx / gLen, gz = gdz / gLen;
      const adx = pA.x - pPrevA.x, adz = pA.z - pPrevA.z, al = Math.hypot(adx, adz) || 1;
      const bdx = pNextB.x - pB.x, bdz = pNextB.z - pB.z, bl = Math.hypot(bdx, bdz) || 1;
      const uAx = adx / al, uAz = adz / al, uBx = bdx / bl, uBz = bdz / bl;
      if (uAx * gx + uAz * gz < 0.72) return false;
      if (uBx * gx + uBz * gz < 0.72) return false;
      // 侧向偏移 >5.5cm 禁止直连（避免拉出斜台阶），交由 Pass 3B-3 裁肩做 C1 Hermite 顺滑融合！
      let mxD = uAx + uBx, mzD = uAz + uBz;
      const mlD = Math.hypot(mxD, mzD) || 1;
      mxD /= mlD; mzD /= mlD;
      const perp = Math.abs(gdx * (-mzD) + gdz * mxD);
      if (perp > 0.055) return false;
      const mx = (pA.x + pB.x) * 0.5, mz = (pA.z + pB.z) * 0.5;
      const my = (pA.yTop + pB.yTop) * 0.5 - 0.052;
      if (inSportsField(mx, mz) || inGreenGarden(mx, mz)) return false;
      if (isNearWater(mx, mz, my, 0.72) || isInsideBuildingAtY(mx, mz, my)) return false;
      if (findExistingCurbNear(mx, mz, my, 0.075) !== null) return false;
      // 左法线为草坪侧 (dz/l, -dx/l)
      const lnx = gdz / gLen, lnz = -gdx / gLen;
      const cLeft = classifySurface(mx + lnx * PROBE, mz + lnz * PROBE, my);
      const cRight = classifySurface(mx - lnx * PROBE, mz - lnz * PROBE, my);
      if (cLeft.cat !== CAT_LAWN || (cRight.cat !== CAT_PAVING && cRight.cat !== CAT_ASPHALT && cRight.cat !== CAT_NONE)) return false;
    }
    return true;
  };
  let mergedAny = true;
  for (let pass = 0; pass < 4 && mergedAny; pass++) {
    mergedAny = false;
    for (let i = 0; i < rawChains.length; i++) {
      const ci = rawChains[i];
      if (!ci || ci.closed || ci.pts.length < 2) continue;
      const tail = ci.pts[ci.pts.length - 1];
      const prevTail = ci.pts[ci.pts.length - 2];
      // 先查自身能否闭环
      if (ci.pts.length >= 3 && canBridgeGap(tail, prevTail, ci.pts[0], ci.pts[1])) {
        if (Math.hypot(tail.x - ci.pts[0].x, tail.z - ci.pts[0].z) < 0.08) ci.pts.pop();
        ci.closed = true;
        mergedAny = true;
        continue;
      }
      let bestJ = -1, bestD2 = 0.42 * 0.42;
      for (let j = 0; j < rawChains.length; j++) {
        if (j === i) continue;
        const cj = rawChains[j];
        if (!cj || cj.closed || cj.pts.length < 2) continue;
        const head = cj.pts[0];
        const d2 = (tail.x - head.x) * (tail.x - head.x) + (tail.z - head.z) * (tail.z - head.z);
        if (d2 <= bestD2 && canBridgeGap(tail, prevTail, head, cj.pts[1])) {
          bestD2 = d2;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        const cj = rawChains[bestJ];
        if (bestD2 < 0.08 * 0.08) {
          tail.x = (tail.x + cj.pts[0].x) * 0.5;
          tail.z = (tail.z + cj.pts[0].z) * 0.5;
          ci.pts.push(...cj.pts.slice(1));
        } else {
          ci.pts.push(...cj.pts);
        }
        rawChains[bestJ] = null;
        mergedAny = true;
      }
    }
  }

  // Pass 3B-2：转角几何精确拼角焊合（90°/钝角严格交点斜接拼死；<75° 锐角草坪尖头按二次贝塞尔自然圆顺石鼻，杜绝双棍交叉、尖刺与针眼漏绿！）
  const tryWeldCorner = (ci, cj, isSelf) => {
    const pA = ci.pts[ci.pts.length - 1];
    const pPrevA = ci.pts[ci.pts.length - 2];
    const pB = cj.pts[0];
    const pNextB = cj.pts[1];
    if (Math.abs(pA.yTop - pB.yTop) > 0.14) return null;
    const endDist = Math.hypot(pB.x - pA.x, pB.z - pA.z);
    if (endDist > 1.25) return null;
    let dAx = pA.x - pPrevA.x, dAz = pA.z - pPrevA.z;
    const lA = Math.hypot(dAx, dAz);
    let dBx = pNextB.x - pB.x, dBz = pNextB.z - pB.z;
    const lB = Math.hypot(dBx, dBz);
    if (lA < 1e-4 || lB < 1e-4) return null;
    dAx /= lA; dAz /= lA;
    dBx /= lB; dBz /= lB;
    const det = dAx * dBz - dAz * dBx;
    if (Math.abs(det) < 0.14) return null;
    const rx = pB.x - pA.x, rz = pB.z - pA.z;
    const tA = (rx * dBz - rz * dBx) / det;
    const tB = (dAx * rz - dAz * rx) / det;
    if (tA < -0.14 || tA > 0.95 || tB < -0.14 || tB > 0.95) return null;
    const ix = pA.x + tA * dAx;
    const iz = pA.z + tA * dAz;
    const dToA = Math.hypot(ix - pA.x, iz - pA.z);
    const dToB = Math.hypot(ix - pB.x, iz - pB.z);
    if (dToA > 0.95 || dToB > 0.95) return null;
    const my = (pA.yTop + pB.yTop) * 0.5 - 0.052;
    if (inSportsField(ix, iz) || inGreenGarden(ix, iz)) return null;
    if (isNearWater(ix, iz, my, 0.72) || isInsideBuildingAtY(ix, iz, my)) return null;
    if (findExistingCurbNear(ix, iz, my, 0.08) !== null) return null;
    // 验证草坪侧角平分线确实落于草坪内（避免跨过步径口误焊！）
    const nAx = dAz, nAz = -dAx;
    const nBx = dBz, nBz = -dBx;
    let bx = nAx + nBx, bz = nAz + nBz;
    const bl = Math.hypot(bx, bz);
    if (bl > 0.15) {
      bx /= bl; bz /= bl;
      const mx = (pA.x + pB.x) * 0.5, mz = (pA.z + pB.z) * 0.5;
      if (classifySurface(mx + bx * 0.22, mz + bz * 0.22, my).cat !== CAT_LAWN) return null;
    }
    const yTop = Math.max(pA.yTop, pB.yTop);
    const yBot = Math.min(pA.yBot, pB.yBot);
    const turnDot = dAx * dBx + dAz * dBz;
    // 切向平行汇合（<52° 且间距 <=0.65m）交由下方 Pass 3B-3 裁肩做 C1 Hermite 顺滑融合，禁止提前交点折接留错台！
    if (turnDot > 0.62 && endDist <= 0.65) return null;
    if (turnDot > 0.52) {
      // 平缓相切衔接（<58° 弧口顺接）：不锁死尖角，交由后续圆弧自适应细分平滑过渡！
      return {
        score: endDist + Math.abs(tA) + Math.abs(tB),
        trimTail: tA < 0.04 && ci.pts.length > 2,
        trimHead: tB < 0.04 && cj.pts.length > 2,
        bridge: [{ x: ix, z: iz, yTop, yBot, keepArc: true }],
      };
    }
    if (turnDot > -0.25) {
      // 标准 90°/建筑直转角：精确交点斜接拼角
      return {
        score: endDist + Math.abs(tA) + Math.abs(tB),
        trimTail: tA < 0.04 && ci.pts.length > 2,
        trimHead: tB < 0.04 && cj.pts.length > 2,
        bridge: [{ x: ix, z: iz, yTop, yBot, cornerLock: true }],
      };
    }
    // 锐角草坪尖鼻（转角 >105°）：按二次贝塞尔生成 3 点圆润花岗岩石鼻，零尖刺、零交错！
    const tCl = Math.min(0.40, Math.max(0.10, (Math.max(0, tA) + Math.max(0, tB)) * 0.5));
    const cx = (pA.x + dAx * tCl + pB.x - dBx * tCl) * 0.5;
    const cz = (pA.z + dAz * tCl + pB.z - dBz * tCl) * 0.5;
    const bridge = [];
    for (const t of [0.25, 0.5, 0.75]) {
      const u = 1 - t;
      bridge.push({
        x: u * u * pA.x + 2 * u * t * cx + t * t * pB.x,
        z: u * u * pA.z + 2 * u * t * cz + t * t * pB.z,
        yTop, yBot, keepArc: true,
      });
    }
    return { score: endDist + 0.15, trimTail: false, trimHead: false, bridge };
  };

  let weldedCorner = true;
  for (let pass = 0; pass < 4 && weldedCorner; pass++) {
    weldedCorner = false;
    for (let i = 0; i < rawChains.length; i++) {
      const ci = rawChains[i];
      if (!ci || ci.closed || ci.pts.length < 2) continue;
      if (ci.pts.length >= 3) {
        const selfRes = tryWeldCorner(ci, ci, true);
        if (selfRes) {
          if (selfRes.trimTail) ci.pts.pop();
          if (selfRes.trimHead) ci.pts.shift();
          ci.pts.push(...selfRes.bridge);
          ci.closed = true;
          weldedCorner = true;
          continue;
        }
      }
      let bestJ = -1, bestRes = null;
      for (let j = 0; j < rawChains.length; j++) {
        if (j === i) continue;
        const cj = rawChains[j];
        if (!cj || cj.closed || cj.pts.length < 2) continue;
        const res = tryWeldCorner(ci, cj, false);
        if (res && (!bestRes || res.score < bestRes.score)) {
          bestRes = res;
          bestJ = j;
        }
      }
      if (bestJ >= 0 && bestRes) {
        const cj = rawChains[bestJ];
        if (bestRes.trimTail) ci.pts.pop();
        const cjRest = bestRes.trimHead ? cj.pts.slice(1) : cj.pts;
        ci.pts.push(...bestRes.bridge, ...cjRest);
        rawChains[bestJ] = null;
        weldedCorner = true;
      }
    }
  }

  // Pass 3B-3：平行切向接缝错台消弭（如主路 0.45m 栅格路缘与矢量小路圆角相切汇合时出现的 8–24cm 平行阶梯错台/短重叠，裁除错台肩部并以 C1 Hermite 弧线丝滑顺接！）
  const trimChainTail = (pts, dist) => {
    let rem = dist;
    while (pts.length > 2 && rem > 1e-4) {
      const a = pts[pts.length - 2], b = pts[pts.length - 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l <= rem + 1e-4) {
        pts.pop();
        rem -= l;
      } else {
        const f = 1 - rem / l;
        pts[pts.length - 1] = {
          x: a.x + (b.x - a.x) * f,
          z: a.z + (b.z - a.z) * f,
          yTop: a.yTop + (b.yTop - a.yTop) * f,
          yBot: a.yBot + (b.yBot - a.yBot) * f,
        };
        break;
      }
    }
  };
  const trimChainHead = (pts, dist) => {
    let rem = dist;
    while (pts.length > 2 && rem > 1e-4) {
      const a = pts[0], b = pts[1];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l <= rem + 1e-4) {
        pts.shift();
        rem -= l;
      } else {
        const f = rem / l;
        pts[0] = {
          x: a.x + (b.x - a.x) * f,
          z: a.z + (b.z - a.z) * f,
          yTop: a.yTop + (b.yTop - a.yTop) * f,
          yBot: a.yBot + (b.yBot - a.yBot) * f,
        };
        break;
      }
    }
  };
  const tryBlendParallelSeam = (ci, cj) => {
    const pA = ci.pts[ci.pts.length - 1];
    const pPrevA = ci.pts[ci.pts.length - 2];
    const pB = cj.pts[0];
    const pNextB = cj.pts[1];
    if (Math.abs(pA.yTop - pB.yTop) > 0.14) return null;
    const gdx = pB.x - pA.x, gdz = pB.z - pA.z;
    const endDist = Math.hypot(gdx, gdz);
    if (endDist > 0.65) return null;
    let dAx = pA.x - pPrevA.x, dAz = pA.z - pPrevA.z;
    const lA = Math.hypot(dAx, dAz);
    let dBx = pNextB.x - pB.x, dBz = pNextB.z - pB.z;
    const lB = Math.hypot(dBx, dBz);
    if (lA < 1e-4 || lB < 1e-4) return null;
    dAx /= lA; dAz /= lA;
    dBx /= lB; dBz /= lB;
    if (dAx * dBx + dAz * dBz < 0.62) return null;
    let mxDir = dAx + dBx, mzDir = dAz + dBz;
    const mlDir = Math.hypot(mxDir, mzDir) || 1;
    mxDir /= mlDir; mzDir /= mlDir;
    const along = gdx * mxDir + gdz * mzDir;
    const perp = Math.abs(gdx * (-mzDir) + gdz * mxDir);
    if (along < -0.35 || along > 0.65 || perp > 0.28) return null;
    const mx = (pA.x + pB.x) * 0.5, mz = (pA.z + pB.z) * 0.5;
    const my = (pA.yTop + pB.yTop) * 0.5 - 0.052;
    if (inSportsField(mx, mz) || inGreenGarden(mx, mz)) return null;
    if (isNearWater(mx, mz, my, 0.72) || isInsideBuildingAtY(mx, mz, my)) return null;
    if (findExistingCurbNear(mx, mz, my, 0.075) !== null) return null;
    return { score: endDist + perp, trimDist: Math.max(0.38, Math.max(0, -along) * 0.75 + perp * 1.6) };
  };
  let blendedSeam = true;
  for (let pass = 0; pass < 4 && blendedSeam; pass++) {
    blendedSeam = false;
    for (let i = 0; i < rawChains.length; i++) {
      const ci = rawChains[i];
      if (!ci || ci.closed || ci.pts.length < 2) continue;
      // 也检查自身首尾是否正好落于切向平行错台（如独立草坪岛闭环口）
      if (ci.pts.length >= 4) {
        const selfRes = tryBlendParallelSeam(ci, ci);
        if (selfRes) {
          trimChainTail(ci.pts, selfRes.trimDist * 0.5);
          trimChainHead(ci.pts, selfRes.trimDist * 0.5);
          const a1 = ci.pts[ci.pts.length - 1], a0 = ci.pts[ci.pts.length - 2];
          const b0 = ci.pts[0], b1 = ci.pts[1];
          const span = Math.max(0.25, Math.hypot(b0.x - a1.x, b0.z - a1.z));
          const taL = Math.hypot(a1.x - a0.x, a1.z - a0.z) || 1;
          const tbL = Math.hypot(b1.x - b0.x, b1.z - b0.z) || 1;
          const mAx = ((a1.x - a0.x) / taL) * span, mAz = ((a1.z - a0.z) / taL) * span;
          const mBx = ((b1.x - b0.x) / tbL) * span, mBz = ((b1.z - b0.z) / tbL) * span;
          for (const t of [0.25, 0.5, 0.75]) {
            const t2 = t * t, t3 = t2 * t;
            const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t;
            const h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
            ci.pts.push({
              x: h00 * a1.x + h10 * mAx + h01 * b0.x + h11 * mBx,
              z: h00 * a1.z + h10 * mAz + h01 * b0.z + h11 * mBz,
              yTop: a1.yTop + (b0.yTop - a1.yTop) * t,
              yBot: a1.yBot + (b0.yBot - a1.yBot) * t,
              keepArc: true,
            });
          }
          ci.closed = true;
          blendedSeam = true;
          continue;
        }
      }
      let bestJ = -1, bestRes = null;
      for (let j = 0; j < rawChains.length; j++) {
        if (j === i) continue;
        const cj = rawChains[j];
        if (!cj || cj.closed || cj.pts.length < 2) continue;
        const res = tryBlendParallelSeam(ci, cj);
        if (res && (!bestRes || res.score < bestRes.score)) { bestRes = res; bestJ = j; }
      }
      if (bestJ >= 0 && bestRes) {
        const cj = rawChains[bestJ];
        trimChainTail(ci.pts, bestRes.trimDist);
        trimChainHead(cj.pts, bestRes.trimDist);
        const a1 = ci.pts[ci.pts.length - 1], a0 = ci.pts[ci.pts.length - 2];
        const b0 = cj.pts[0], b1 = cj.pts[1];
        const span = Math.max(0.25, Math.hypot(b0.x - a1.x, b0.z - a1.z));
        const taL = Math.hypot(a1.x - a0.x, a1.z - a0.z) || 1;
        const tbL = Math.hypot(b1.x - b0.x, b1.z - b0.z) || 1;
        const mAx = ((a1.x - a0.x) / taL) * span, mAz = ((a1.z - a0.z) / taL) * span;
        const mBx = ((b1.x - b0.x) / tbL) * span, mBz = ((b1.z - b0.z) / tbL) * span;
        const bridge = [];
        for (const t of [0.25, 0.5, 0.75]) {
          const t2 = t * t, t3 = t2 * t;
          const h00 = 2 * t3 - 3 * t2 + 1;
          const h10 = t3 - 2 * t2 + t;
          const h01 = -2 * t3 + 3 * t2;
          const h11 = t3 - t2;
          bridge.push({
            x: h00 * a1.x + h10 * mAx + h01 * b0.x + h11 * mBx,
            z: h00 * a1.z + h10 * mAz + h01 * b0.z + h11 * mBz,
            yTop: a1.yTop + (b0.yTop - a1.yTop) * t,
            yBot: a1.yBot + (b0.yBot - a1.yBot) * t,
            keepArc: true,
          });
        }
        ci.pts.push(...bridge, ...cj.pts);
        rawChains[bestJ] = null;
        blendedSeam = true;
      }
    }
  }

  // Pass 3C：舒适恒曲率弧线光顺（Taubin 保半径滤波）+ 每段按 1.00m 标准模数等弧长、等偏转角重采样！
  const fairAndResampleSpan = (spanPts, isClosedLoop) => {
    const m = spanPts.length;
    if (m < 2) return { pts: spanPts, uInc: 0 };
    // 检测是否为纯直线段（最大偏离弦高 <= 0.045m 且无 keepArc 圆鼻点；严禁把首尾重合的闭环误判为直线而坍缩清零！）
    let maxDev = 0;
    const hasKeepArc = spanPts.some((p) => p.keepArc);
    const chordAB = Math.hypot(spanPts[m - 1].x - spanPts[0].x, spanPts[m - 1].z - spanPts[0].z);
    const isClosedSingleSpan = m > 2 && chordAB <= 0.05;
    if (isClosedSingleSpan) {
      maxDev = Infinity;
    } else if (!isClosedLoop && m > 2 && !hasKeepArc) {
      const a = spanPts[0], b = spanPts[m - 1];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      for (let k = 1; k < m - 1; k++) {
        const dev = Math.abs((spanPts[k].x - a.x) * (-dz / l) + (spanPts[k].z - a.z) * (dx / l));
        if (dev > maxDev) maxDev = dev;
      }
    }
    if (!isClosedLoop && !isClosedSingleSpan && (m === 2 || (!hasKeepArc && maxDev <= 0.045))) {
      const a = spanPts[0], b = spanPts[m - 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      const nBlocks = Math.max(1, Math.round(l / 1.00));
      return { pts: [a, b], uArr: [0, nBlocks] };
    }

    // 曲线段：先标出高曲率小圆角（R < 2.8m，如人行小路 R=0.65–0.90m 弯道倒圆），Taubin 只光顺大缓弧而不磨平小圆角！
    const work = spanPts.map((p) => ({ ...p }));
    const origX = spanPts.map((p) => p.x);
    const origZ = spanPts.map((p) => p.z);
    const segCnt = isClosedLoop ? m : (m - 1);
    let rawLen = 0;
    for (let k = 0; k < segCnt; k++) {
      const p0 = work[k], p1 = work[(k + 1) % m];
      rawLen += Math.hypot(p1.x - p0.x, p1.z - p0.z);
    }
    const isTight = new Uint8Array(m);
    for (let k = 0; k < m; k++) {
      if (!isClosedLoop && (k === 0 || k === m - 1)) continue;
      const prev = work[(k - 1 + m) % m];
      const curr = work[k];
      const next = work[(k + 1) % m];
      const d1x = curr.x - prev.x, d1z = curr.z - prev.z;
      const d2x = next.x - curr.x, d2z = next.z - curr.z;
      const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
      if (l1 > 1e-4 && l2 > 1e-4) {
        const c = Math.max(-1, Math.min(1, (d1x * d2x + d1z * d2z) / (l1 * l2)));
        const ang = Math.acos(c);
        const avgL = Math.max(0.05, 0.5 * (l1 + l2));
        if (ang / avgL > 0.36) { // 等效曲率半径 R < 2.8m
          isTight[k] = 1;
          if (k > 0) isTight[k - 1] = 1;
          if (k + 1 < m) isTight[k + 1] = 1;
        }
      }
    }
    if (m >= 4 && rawLen >= 1.8 && !hasKeepArc) {
      const taubinStep = (fac) => {
        const nx = new Float64Array(m);
        const nz = new Float64Array(m);
        for (let k = 0; k < m; k++) {
          if (isTight[k] || (!isClosedLoop && (k === 0 || k === m - 1))) {
            nx[k] = work[k].x; nz[k] = work[k].z; continue;
          }
          const prev = work[(k - 1 + m) % m];
          const curr = work[k];
          const next = work[(k + 1) % m];
          let cx = curr.x + fac * (0.5 * (prev.x + next.x) - curr.x);
          let cz = curr.z + fac * (0.5 * (prev.z + next.z) - curr.z);
          const ox = cx - origX[k], oz = cz - origZ[k];
          const od = Math.hypot(ox, oz);
          if (od > 0.11) {
            cx = origX[k] + (ox / od) * 0.11;
            cz = origZ[k] + (oz / od) * 0.11;
          }
          nx[k] = cx; nz[k] = cz;
        }
        for (let k = 0; k < m; k++) { work[k].x = nx[k]; work[k].z = nz[k]; }
      };
      for (let it = 0; it < 8; it++) {
        taubinStep(0.44);
        taubinStep(-0.36);
      }
    }

    // 计算光顺后弧长，直线/大缓弧严格保持 1.00m 等长等偏角标准石，高曲率小圆角区自动以 <=16°（~0.22–0.32m 弧形弯石）圆润细分，彻底杜绝把 R=0.65–0.90m 小圆角压回硬角！
    const cumS = new Float64Array(segCnt + 1);
    for (let k = 0; k < segCnt; k++) {
      const p0 = work[k], p1 = work[(k + 1) % m];
      cumS[k + 1] = cumS[k] + Math.hypot(p1.x - p0.x, p1.z - p0.z);
    }
    const L = cumS[segCnt];
    if (L < 0.05) return { pts: work, uArr: work.map(() => 0) };
    const evalWorkAtS = (targetS) => {
      let lo = 0, hi = segCnt - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cumS[mid] <= targetS) lo = mid; else hi = mid - 1;
      }
      const s0 = cumS[lo], s1 = cumS[lo + 1];
      const f = s1 > s0 + 1e-6 ? Math.max(0, Math.min(1, (targetS - s0) / (s1 - s0))) : 0;
      const p0 = work[lo], p1 = work[(lo + 1) % m];
      return {
        x: p0.x + (p1.x - p0.x) * f,
        z: p0.z + (p1.z - p0.z) * f,
        yTop: p0.yTop + (p1.yTop - p0.yTop) * f,
        yBot: p0.yBot + (p1.yBot - p0.yBot) * f,
      };
    };

    const hasTightZone = isTight.some((v) => v > 0);
    if (!hasTightZone && !(hasKeepArc && L < 1.8)) {
      const stoneBlocks = Math.max(isClosedLoop ? 4 : 1, Math.round(L / 1.00));
      const sampleSegs = Math.max(isClosedLoop ? 4 : 2, stoneBlocks);
      const outPts = [];
      const outU = [];
      for (let j = 0; j < (isClosedLoop ? sampleSegs : sampleSegs + 1); j++) {
        const frac = j / sampleSegs;
        outPts.push(evalWorkAtS(frac * L));
        outU.push(frac * stoneBlocks);
      }
      return { pts: outPts, uArr: outU, totalBlocks: stoneBlocks };
    }

    // 含高曲率圆角段：沿弧长以 0.08m 细步推进，直/缓弧每 ~1.00m 落 1 块标准石，紧弯道每累计转角 >=16°（且步长 >=0.20m）落 1 节弯道弧石！
    const stepProbe = 0.08;
    const nProbe = Math.max(4, Math.ceil(L / stepProbe));
    const probePts = [];
    const probeS = [];
    for (let j = 0; j <= nProbe; j++) {
      const s = (j / nProbe) * L;
      probeS.push(s);
      probePts.push(evalWorkAtS(s));
    }
    const outPts = [probePts[0]];
    const outS = [0];
    let lastEmitIdx = 0;
    let accumTurn = 0;
    let prevDx = probePts[1].x - probePts[0].x;
    let prevDz = probePts[1].z - probePts[0].z;
    let prevLen = Math.hypot(prevDx, prevDz) || 1;
    prevDx /= prevLen; prevDz /= prevLen;
    for (let j = 1; j < nProbe; j++) {
      const dx = probePts[j + 1].x - probePts[j].x;
      const dz = probePts[j + 1].z - probePts[j].z;
      const dl = Math.hypot(dx, dz) || 1;
      const ux = dx / dl, uz = dz / dl;
      const dot = Math.max(-1, Math.min(1, prevDx * ux + prevDz * uz));
      accumTurn += Math.acos(dot);
      prevDx = ux; prevDz = uz;
      const ds = probeS[j] - outS[outS.length - 1];
      const rem = L - probeS[j];
      if ((ds >= 0.98 && rem >= 0.45) || (accumTurn >= 0.26 && ds >= 0.20 && rem >= 0.16)) {
        outPts.push(probePts[j]);
        outS.push(probeS[j]);
        lastEmitIdx = j;
        accumTurn = 0;
      }
    }
    if (!isClosedLoop && lastEmitIdx < nProbe) {
      outPts.push(probePts[nProbe]);
      outS.push(L);
    }
    const totalBlocks = Math.max(isClosedLoop ? 4 : 1, Math.round(L / 1.00));
    const outU = outS.map((s) => (s / L) * totalBlocks);
    return { pts: outPts, uArr: outU, totalBlocks };
  };

  const chains = [];
  for (let ci = 0; ci < rawChains.length; ci++) {
    const ch = rawChains[ci];
    if (!ch || ch.pts.length < 2) continue;
    const pts = ch.pts;
    const closed = ch.closed;

    // 自由端头沿切线微延长至刚好顶入既有路缘石中线（严禁越过既有路缘探出尖角！）
    if (!closed && pts.length >= 2) {
      const extendEnd = (pEnd, pAdj) => {
        const dx = pEnd.x - pAdj.x, dz = pEnd.z - pAdj.z;
        const l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l;
        for (let step = 0.06; step <= 0.30; step += 0.06) {
          const cy = findExistingCurbNear(pEnd.x + ux * step, pEnd.z + uz * step, pEnd.yTop, 0.12);
          if (cy !== null) {
            pEnd.x += ux * Math.min(step, 0.24);
            pEnd.z += uz * Math.min(step, 0.24);
            if (Math.abs(cy - pEnd.yTop) < 0.12) {
              pEnd.yTop = Math.max(pEnd.yBot + 0.06, Math.min(cy - 0.002, pEnd.yTop + 0.06));
            }
            break;
          }
        }
      };
      extendEnd(pts[0], pts[1]);
      extendEnd(pts[pts.length - 1], pts[pts.length - 2]);
    }

    // 简化共线冗余中间点
    const simp = [];
    const nPts = pts.length;
    for (let k = 0; k < nPts; k++) {
      if (!closed && (k === 0 || k === nPts - 1)) { simp.push(pts[k]); continue; }
      const prev = simp.length > 0 ? simp[simp.length - 1] : pts[(k - 1 + nPts) % nPts];
      const curr = pts[k];
      const next = pts[(k + 1) % nPts];
      const d1x = curr.x - prev.x, d1z = curr.z - prev.z;
      const d2x = next.x - curr.x, d2z = next.z - curr.z;
      const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
      if (l1 < 0.04) continue;
      if (l2 >= 0.04 && !curr.cornerLock && !curr.keepArc) {
        const dot = (d1x * d2x + d1z * d2z) / (l1 * l2);
        if (dot > 0.9992 && Math.abs(curr.yTop - prev.yTop) < 0.015 && Math.abs(next.yTop - curr.yTop) < 0.015) {
          continue;
        }
      }
      simp.push(curr);
    }
    if (simp.length < (closed ? 3 : 2)) continue;

    // 丢弃极短孤立碎渣（<0.32m 且非闭环）
    let chainLen = 0;
    const sc0 = closed ? simp.length : simp.length - 1;
    for (let k = 0; k < sc0; k++) {
      const a = simp[k], b = simp[(k + 1) % simp.length];
      chainLen += Math.hypot(b.x - a.x, b.z - a.z);
    }
    if (!closed && chainLen < 0.32) continue;

    // 消弭链内微小 Z 字形错台（如 0.45m 栅格与矢量小路衔接处 <=0.34m 的横向阶梯折步）并柔化 <=0.055m 的层间顶面高差，防止把微错台锁死为硬折角！
    for (let jPass = 0; jPass < 2; jPass++) {
      const mJ = simp.length;
      if (mJ < 4) break;
      const limit = closed ? mJ : (mJ - 3);
      for (let k = 0; k < limit; k++) {
        const p0 = simp[k];
        const p1 = simp[(k + 1) % mJ];
        const p2 = simp[(k + 2) % mJ];
        const p3 = simp[(k + 3) % mJ];
        const stepL = Math.hypot(p2.x - p1.x, p2.z - p1.z);
        if (stepL > 0.34 || stepL < 0.02) continue;
        const d0x = p1.x - p0.x, d0z = p1.z - p0.z, l0 = Math.hypot(d0x, d0z);
        const d1x = p2.x - p1.x, d1z = p2.z - p1.z;
        const d2x = p3.x - p2.x, d2z = p3.z - p2.z, l2 = Math.hypot(d2x, d2z);
        if (l0 < 0.08 || l2 < 0.08) continue;
        const dotOuter = (d0x * d2x + d0z * d2z) / (l0 * l2);
        const dotStep1 = (d0x * d1x + d0z * d1z) / (l0 * stepL);
        const dotStep2 = (d1x * d2x + d1z * d2z) / (stepL * l2);
        if (dotOuter > 0.60 && (dotStep1 < 0.72 || dotStep2 < 0.72)) {
          // Z 字形小错台：将两个错台点平滑拉回 p0→p3 顺滑过渡线，彻底消灭小台阶！
          const mx = (p1.x + p2.x) * 0.5, mz = (p1.z + p2.z) * 0.5;
          p1.x = p0.x * 0.35 + mx * 0.65; p1.z = p0.z * 0.35 + mz * 0.65; p1.cornerLock = false; p1.keepArc = true;
          p2.x = p3.x * 0.35 + mx * 0.65; p2.z = p3.z * 0.35 + mz * 0.65; p2.cornerLock = false; p2.keepArc = true;
        }
      }
    }
    // 柔化相邻 <=0.055m 的微小铺装厚度差（如 SiteGround 0.132 ↔ ParkPath 0.166），避免层间出现 3.4cm 陡坎并误锁硬转角！
    for (let yPass = 0; yPass < 3; yPass++) {
      const mY = simp.length;
      const ny = new Float64Array(mY);
      for (let k = 0; k < mY; k++) {
        if (!closed && (k === 0 || k === mY - 1)) { ny[k] = simp[k].yTop; continue; }
        const yp = simp[(k - 1 + mY) % mY].yTop;
        const yc = simp[k].yTop;
        const yn = simp[(k + 1) % mY].yTop;
        if (Math.abs(yc - yp) <= 0.055 && Math.abs(yn - yc) <= 0.055) {
          ny[k] = 0.25 * yp + 0.5 * yc + 0.25 * yn;
        } else {
          ny[k] = yc;
        }
      }
      for (let k = 0; k < mY; k++) simp[k].yTop = ny[k];
    }

    // 识别所有锁死建筑转角（转角 >=38° 或显著高程突变 >0.06m 或 cornerLock）并分段光顺 + 等长等偏角重采样
    const m = simp.length;
    const cornerIndices = [];
    for (let k = 0; k < m; k++) {
      if (!closed && (k === 0 || k === m - 1)) { cornerIndices.push(k); continue; }
      const pPrev = simp[(k - 1 + m) % m];
      const pCurr = simp[k];
      const pNext = simp[(k + 1) % m];
      const d1x = pCurr.x - pPrev.x, d1z = pCurr.z - pPrev.z;
      const d2x = pNext.x - pCurr.x, d2z = pNext.z - pCurr.z;
      const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
      const dot = (l1 > 1e-4 && l2 > 1e-4) ? (d1x * d2x + d1z * d2z) / (l1 * l2) : 1;
      if (pCurr.cornerLock || (!pCurr.keepArc && dot < 0.79) || Math.abs(pCurr.yTop - pPrev.yTop) > 0.060 || Math.abs(pNext.yTop - pCurr.yTop) > 0.060) {
        cornerIndices.push(k);
      }
    }

    if (closed && cornerIndices.length === 0) {
      // 无棱角闭合平滑圆环/椭圆岛：整环周期光顺 + 等长等偏角重采样
      const res = fairAndResampleSpan(simp, true);
      if (res.pts.length >= 3) chains.push({ pts: res.pts, uArr: res.uArr, closed: true, totalU: res.totalBlocks });
    } else {
      const finalPts = [];
      const finalU = [];
      let uBase = 0;
      const spanCount = closed ? cornerIndices.length : (cornerIndices.length - 1);
      for (let si = 0; si < spanCount; si++) {
        const iStart = cornerIndices[si];
        const iEnd = cornerIndices[(si + 1) % cornerIndices.length];
        const span = [];
        let k = iStart;
        for (let guard = 0; guard <= m; guard++) {
          span.push(simp[k]);
          if (k === iEnd && guard > 0) break;
          k = (k + 1) % m;
        }
        const res = fairAndResampleSpan(span, false);
        const startEmit = si === 0 ? 0 : 1;
        const endEmit = (closed && si === spanCount - 1) ? (res.pts.length - 1) : res.pts.length;
        for (let j = startEmit; j < endEmit; j++) {
          finalPts.push(res.pts[j]);
          finalU.push(uBase + res.uArr[j]);
        }
        uBase += res.uArr[res.uArr.length - 1];
      }
      if (finalPts.length >= (closed ? 3 : 2)) {
        chains.push({ pts: finalPts, uArr: finalU, closed, totalU: uBase });
      }
    }
  }

  // Pass 4：沿每条连续折线/闭环生成斜接（miter）无重叠 3D 标准 1.00m 等长、等偏角花岗岩路缘石带！
  const OFF_IN = 0.125;  // 草坪侧偏距
  const OFF_OUT = 0.055; // 铺装/路侧偏距（总宽 0.18m 标准花岗岩侧石）
  const positions = [];
  const normals = [];
  const uvs = [];

  const pushQuad = (a, b, c, d, nx, ny, nz, ua, ub, uc, ud) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const adx = d[0] - a[0], ady = d[1] - a[1], adz = d[2] - a[2];
    const cx = aby * adz - abz * ady;
    const cy = abz * adx - abx * adz;
    const cz = abx * ady - aby * adx;
    if (cx * nx + cy * ny + cz * nz >= 0) {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], ua[0], ua[1], uc[0], uc[1], ud[0], ud[1]);
    } else {
      positions.push(a[0], a[1], a[2], d[0], d[1], d[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
      uvs.push(ua[0], ua[1], ud[0], ud[1], uc[0], uc[1], ua[0], ua[1], uc[0], uc[1], ub[0], ub[1]);
    }
    for (let k = 0; k < 6; k++) normals.push(nx, ny, nz);
  };

  for (let ci = 0; ci < chains.length; ci++) {
    const { pts, uArr, closed, totalU } = chains[ci];
    const n = pts.length;
    const segCount = closed ? n : (n - 1);
    if (segCount <= 0) continue;

    const segN = new Array(segCount);
    for (let i = 0; i < segCount; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % n];
      const dx = p1.x - p0.x, dz = p1.z - p0.z;
      const l = Math.hypot(dx, dz) || 1;
      segN[i] = [dz / l, -dx / l];
    }

    const inPts = new Array(n);
    const outPts = new Array(n);
    for (let i = 0; i < n; i++) {
      let nx, nz, miter = 1.0;
      if (!closed && i === 0) {
        nx = segN[0][0]; nz = segN[0][1];
      } else if (!closed && i === n - 1) {
        nx = segN[segCount - 1][0]; nz = segN[segCount - 1][1];
      } else {
        const nPrev = segN[(i - 1 + segCount) % segCount];
        const nNext = segN[i % segCount];
        let mx = nPrev[0] + nNext[0], mz = nPrev[1] + nNext[1];
        const ml = Math.hypot(mx, mz);
        if (ml < 1e-4) {
          nx = nNext[0]; nz = nNext[1];
        } else {
          mx /= ml; mz /= ml;
          const dot = mx * nNext[0] + mz * nNext[1];
          miter = dot > 0.40 ? Math.min(1.85, 1.0 / dot) : 1.0;
          nx = mx; nz = mz;
        }
      }
      const p = pts[i];
      inPts[i] = [p.x + nx * OFF_IN * miter, p.z + nz * OFF_IN * miter];
      outPts[i] = [p.x - nx * OFF_OUT * miter, p.z - nz * OFF_OUT * miter];
    }

    for (let i = 0; i < segCount; i++) {
      const i1 = (i + 1) % n;
      const u0 = uArr[i];
      const u1 = (closed && i === segCount - 1) ? totalU : uArr[i1];
      const yT0 = pts[i].yTop, yB0 = pts[i].yBot;
      const yT1 = pts[i1].yTop, yB1 = pts[i1].yBot;
      const in0 = inPts[i], in1 = inPts[i1];
      const out0 = outPts[i], out1 = outPts[i1];
      const [snx, snz] = segN[i];

      const ti0 = [in0[0], yT0, in0[1]], ti1 = [in1[0], yT1, in1[1]];
      const to0 = [out0[0], yT0, out0[1]], to1 = [out1[0], yT1, out1[1]];
      const bi0 = [in0[0], yB0, in0[1]], bi1 = [in1[0], yB1, in1[1]];
      const bo0 = [out0[0], yB0, out0[1]], bo1 = [out1[0], yB1, out1[1]];

      pushQuad(ti0, ti1, to1, to0, 0, 1, 0, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
      pushQuad(ti0, bi0, bi1, ti1, snx, 0, snz, [u0, 0.14], [u0, 0.86], [u1, 0.86], [u1, 0.14]);
      pushQuad(to0, to1, bo1, bo0, -snx, 0, -snz, [u0, 0.14], [u1, 0.14], [u1, 0.86], [u0, 0.86]);

      if (!closed && i === 0) {
        const dx = pts[1].x - pts[0].x, dz = pts[1].z - pts[0].z;
        const l = Math.hypot(dx, dz) || 1;
        pushQuad(ti0, to0, bo0, bi0, -dx / l, 0, -dz / l, [0.15, 0.14], [0.85, 0.14], [0.85, 0.86], [0.15, 0.86]);
      }
      if (!closed && i === segCount - 1) {
        const dx = pts[n - 1].x - pts[n - 2].x, dz = pts[n - 1].z - pts[n - 2].z;
        const l = Math.hypot(dx, dz) || 1;
        pushQuad(ti1, bi1, bo1, to1, dx / l, 0, dz / l, [0.15, 0.14], [0.15, 0.86], [0.85, 0.86], [0.85, 0.14]);
      }
    }
  }

  const stats = {
    lawnSources: lawnSources.length,
    pavingSources: pavingSources.length,
    rawSegments: rawSegments.length,
    chains: chains.length,
    ggSegs,
    nmSegs,
    tris: positions.length / 9,
    ms: +(performance.now() - t0).toFixed(1),
  };

  let mesh = null;
  if (positions.length > 0 && attachTarget) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // 顶点在世界坐标空间生成；若挂载目标存在非单位矩阵（如 placeZone 偏移分区），反变换回其局部坐标，彻底杜绝双重偏移！
    attachTarget.updateMatrixWorld(true);
    if (!attachTarget.matrixWorld.equals(_IDENTITY_MAT4)) {
      geo.applyMatrix4(attachTarget.matrixWorld.clone().invert());
    }
    geo.computeBoundingSphere();
    mesh = new THREE.Mesh(geo, getSharedGraniteCurbMat());
    mesh.name = meshName;
    mesh.userData.curbStats = stats;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    attachTarget.add(mesh);
    currentMesh = mesh;
  }

  lastStats = stats;
  return { mesh, stats };
  };

  const rebuild = (force = false) => {
    if (disposed) return { mesh: currentMesh, stats: lastStats };
    if (!force && !dirty && currentMesh) {
      return { mesh: currentMesh, stats: lastStats };
    }
    rebuildGen++;
    dirty = false;
    const st = createPass2State();
    stepPass2(st, 0);
    return finishRebuildFromPass2(st);
  };

  // 分帧时间片异步重建（每帧仅执行 ≤budgetMs 的 Pass 2 边界采样，期间保留旧路缘零闪烁，完成后再整块替换）
  const rebuildAsync = ({ budgetMs = 5, force = false } = {}) => {
    if (disposed) return Promise.resolve(null);
    if (!force && !dirty && currentMesh) {
      return Promise.resolve({ mesh: currentMesh, stats: lastStats });
    }
    const gen = ++rebuildGen;
    dirty = false;
    const st = createPass2State();
    return new Promise((resolve) => {
      const pump = () => {
        if (disposed || gen !== rebuildGen) { resolve(null); return; }
        const done = stepPass2(st, Math.max(2, budgetMs));
        if (!done) {
          setTimeout(pump, 0);
          return;
        }
        setTimeout(() => {
          if (disposed || gen !== rebuildGen) { resolve(null); return; }
          try {
            resolve(finishRebuildFromPass2(st));
          } catch (err) {
            console.warn('[CampusLawnCurbs] rebuildAsync failed:', err);
            resolve(null);
          }
        }, 0);
      };
      setTimeout(pump, 0);
    });
  };

  const dispose = ({ removeMesh = false } = {}) => {
    disposed = true;
    rebuildGen++;
    if (removeMesh) removeCurrentMesh();
    surfGrid.map.clear();
    surfGrid.large.length = 0;
    surfGrid.count = 0;
    curbGrid.map.clear();
    curbGrid.large.length = 0;
    curbGrid.count = 0;
    waterGrid.map.clear();
    waterGrid.large.length = 0;
    waterGrid.count = 0;
    bldgGrid.map.clear();
    bldgGrid.large.length = 0;
    bldgGrid.count = 0;
    lawnSources.length = 0;
    pavingSources.length = 0;
  };

  return { ingest, rebuild, rebuildAsync, dispose, getMesh: () => currentMesh };
}

export function buildUnifiedCampusLawnCurbs(root, options = {}) {
  const target = options.attachTarget || root;
  const builder = createCampusLawnCurbBuilder(target);
  builder.ingest(root);
  const res = builder.rebuild();
  builder.dispose();
  return res;
}
