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
  }
  _key(ix, iz) { return ix + ',' + iz; }
  addTri(rec) {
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
      for (let ix = x0; ix <= x1; ix++) {
        const k = this._key(ix, iz);
        let arr = this.map.get(k);
        if (!arr) { arr = []; this.map.set(k, arr); }
        arr.push(rec);
      }
    }
  }
  queryCell(x, z) {
    return this.map.get(this._key(Math.floor(x / this.cell), Math.floor(z / this.cell))) || null;
  }
  queryRadius(x, z, r) {
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    const out = [];
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const arr = this.map.get(this._key(ix, iz));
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
      for (let ix = x0; ix <= x1; ix++) {
        const k = ix + ',' + iz;
        let arr = this.map.get(k);
        if (!arr) { arr = []; this.map.set(k, arr); }
        arr.push(seg);
      }
    }
  }
  hasNear(px, pz, refY, maxDist) {
    const c = this.cell;
    const x0 = Math.floor((px - maxDist) / c), x1 = Math.floor((px + maxDist) / c);
    const z0 = Math.floor((pz - maxDist) / c), z1 = Math.floor((pz + maxDist) / c);
    const d2 = maxDist * maxDist;
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const arr = this.map.get(ix + ',' + iz);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          if (Math.abs(s.yTop - refY) > 0.65) continue;
          if (distSqPointSeg2D(px, pz, s.ax, s.az, s.bx, s.bz) <= d2) return s;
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
  return m === CAMPUS_CURB_GRAY_MAT || m === CAMPUS_CURB_YELLOW_MAT;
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
    if (len < 0.10) continue;
    out.push({
      ax: e.ax, az: e.az, bx: e.bx, bz: e.bz,
      nx: -dz / len, nz: dx / len,
      len, y: e.y,
    });
  }
  return out;
}

export function buildUnifiedCampusLawnCurbs(root) {
  const t0 = performance.now();
  root.updateMatrixWorld(true);

  const surfGrid = new SpatialTriGrid(CELL_SIZE);
  const curbGrid = new SpatialTriGrid(CELL_SIZE);
  const waterGrid = new SpatialTriGrid(CELL_SIZE);
  const bldgGrid = new SpatialTriGrid(CELL_SIZE);

  const lawnSources = [];
  const pavingSources = [];

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), triN = new THREE.Vector3();
  const tmpBox = new THREE.Box3();
  const instM = new THREE.Matrix4();
  const instW = new THREE.Matrix4();

  const registerTopTris = (grid, geo, matW, cat, yMin, yMax, pad = 0, topOnly = true) => {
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
      grid.addTri({
        ax: vA.x, az: vA.z, bx: vB.x, bz: vB.z, cx: vC.x, cz: vC.z,
        minX: Math.min(vA.x, vB.x, vC.x) - pad,
        maxX: Math.max(vA.x, vB.x, vC.x) + pad,
        minZ: Math.min(vA.z, vB.z, vC.z) - pad,
        maxZ: Math.max(vA.z, vB.z, vC.z) + pad,
        y: yAvg,
        cat,
      });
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

  // Pass 1：收集全校地面及可步行平台层（含 3.6m 新主楼中庭）、现有路缘石、水体与上升建筑墙体
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible || !obj.geometry || !obj.material) return;
    if (isSkipHelperName(obj)) return;
    if (obj.userData && (obj.userData.campusGeneratedTree || obj.userData.dynamic)) return;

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
          lawnSources.push({ geo, matW: matW.clone(), yTop: yMaxB, name: obj.name || obj.parent?.name || '' });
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
          pavingSources.push({ geo, matW: matW.clone(), yTop: yMaxB, cat: CAT_ASPHALT, name: obj.name || obj.parent?.name || '' });
        }
        return;
      }

      // 5) 石材/砖砌人行道、广场、贴图石板广场与园路铺装
      if (hasPaving) {
        if (yMaxB < -0.25 || yMaxB > 4.30 || sy > 0.85) return;
        const isHugeBase = sx > 260 && sz > 260;
        registerTopTris(surfGrid, geo, matW, CAT_PAVING, -0.30, 4.35, 0, true);
        if (!isHugeBase && Math.max(sx, sz) >= 1.4 && Math.min(sx, sz) >= 0.75) {
          pavingSources.push({ geo, matW: matW.clone(), yTop: yMaxB, cat: CAT_PAVING, name: obj.name || obj.parent?.name || '' });
        }
        return;
      }

      // 6) 实体建筑墙体（记录 [yMin, yMax]，仅阻挡与墙体同一高度层上的草坪收边，绝不误挡 3.6m 平台层草坪）
      if (sy > 1.2 && Math.max(sx, sz) > 1.2 && Math.min(sx, sz) > 0.22 && !mats.some(isHedgeOrFoliageMat) && sx < 240 && sz < 240) {
        registerBoxFootprint(bldgGrid, tmpBox.min.x, tmpBox.max.x, tmpBox.min.z, tmpBox.max.z, yMinB, yMaxB, CAT_BLDG, 0.10);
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

  // 同高程精确地面可见面查询（最高 y 胜出 = 真实 Z-buffer 可见材质）
  const isNearWater = (x, z, refY, r = 0.68) => {
    if (refY > 1.0) return false;
    const arr = waterGrid.queryRadius(x, z, r);
    const r2 = r * r;
    for (let i = 0; i < arr.length; i++) {
      const t = arr[i];
      if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
      if (distSqPointTri2D(x, z, t.ax, t.az, t.bx, t.bz, t.cx, t.cz) <= r2) return true;
    }
    return false;
  };

  const isInsideBuildingAtY = (x, z, refY) => {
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
    const arr = curbGrid.queryRadius(x, z, r + 0.14);
    const r2 = r * r;
    let bestY = null, bestD2 = r2;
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
    return bestY;
  };

  const classifySurface = (x, z, refY) => {
    if (isInsideBuildingAtY(x, z, refY)) return { cat: CAT_BLDG, y: refY + 2.0 };
    if (isNearWater(x, z, refY, 0.58)) return { cat: CAT_WATER, y: refY };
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
    return { cat: bestCat, y: bestY > -1e8 ? bestY : refY };
  };

  // Pass 2：扫描矢量边界，提取所有「草坪 ↔ 铺装/沥青/基座」且无既有路缘覆盖的精确收边段
  const emittedSegGrid = new SpatialSegGrid(4.0);
  const rawSegments = [];
  const STEP = 0.14;
  const PROBE = 0.24;
  let ggSegs = 0, nmSegs = 0;

  const processEdge = (e, srcName) => {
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
      if (segLen >= 0.10) {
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
        const seg = { ax, az, bx, bz, yTop, yBot, r: 0.18 };
        rawSegments.push(seg);
        emittedSegGrid.addSeg(seg);
        if (ax > -150 && ax < 105 && az > -480 && az < -340) ggSegs++;
        if (yBase > 3.0) nmSegs++;
      }
      runStart = -1;
      runDir = 0;
      runMaxY = -1e9;
      runMinY = 1e9;
    };

    for (let s = 0; s < steps; s++) {
      const tm = (s + 0.5) * dt;
      const mx = e.ax + (e.bx - e.ax) * tm;
      const mz = e.az + (e.bz - e.az) * tm;

      if (inSportsField(mx, mz) || inGreenGarden(mx, mz)) { flushRun(s); continue; }
      if (isNearWater(mx, mz, e.y, 0.72) || isInsideBuildingAtY(mx, mz, e.y)) { flushRun(s); continue; }
      // 紧容差 0.075m：精准避让既有路缘石实体本身，同时 100% 捕获并桥接哪怕 0.25~0.8m 的转角断口
      if (findExistingCurbNear(mx, mz, e.y, 0.075) !== null) { flushRun(s); continue; }
      if (emittedSegGrid.hasNear(mx, mz, e.y, 0.19)) { flushRun(s); continue; }

      const inX = mx - e.nx * PROBE, inZ = mz - e.nz * PROBE;
      const outX = mx + e.nx * PROBE, outZ = mz + e.nz * PROBE;
      const cIn = classifySurface(inX, inZ, e.y);
      const cOut = classifySurface(outX, outZ, e.y);

      let validDir = 0;
      let localMaxY = e.y;
      let localMinY = e.y;
      if (cIn.cat === CAT_LAWN && (cOut.cat === CAT_PAVING || cOut.cat === CAT_ASPHALT || cOut.cat === CAT_NONE)) {
        if (cOut.cat === CAT_NONE || Math.abs(cIn.y - cOut.y) < 0.42) {
          validDir = 1;
          localMaxY = Math.max(cIn.y, cOut.cat === CAT_NONE ? cIn.y : cOut.y);
          localMinY = Math.min(cIn.y, cOut.cat === CAT_NONE ? cIn.y : cOut.y);
        }
      } else if (cOut.cat === CAT_LAWN && (cIn.cat === CAT_PAVING || cIn.cat === CAT_ASPHALT)) {
        if (Math.abs(cIn.y - cOut.y) < 0.42) {
          validDir = -1;
          localMaxY = Math.max(cIn.y, cOut.y);
          localMinY = Math.min(cIn.y, cOut.y);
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

  for (let i = 0; i < lawnSources.length; i++) {
    const src = lawnSources[i];
    const edges = extractTopBoundaryEdges(src.geo, src.matW, -0.25, 4.35);
    for (let j = 0; j < edges.length; j++) processEdge(edges[j], src.name);
  }
  for (let i = 0; i < pavingSources.length; i++) {
    const src = pavingSources[i];
    const edges = extractTopBoundaryEdges(src.geo, src.matW, -0.30, 4.35);
    for (let j = 0; j < edges.length; j++) processEdge(edges[j], src.name);
  }

  // Pass 3：端点吸附串接成连续折线 / 闭合环，并无缝延长自由端头严缝对接既有路缘石
  const SNAP_R = 0.20;
  const startBuckets = new Map();
  const bKey = (x, z) => Math.floor(x / 0.4) + ',' + Math.floor(z / 0.4);
  for (let i = 0; i < rawSegments.length; i++) {
    const s = rawSegments[i];
    const k = bKey(s.ax, s.az);
    let arr = startBuckets.get(k);
    if (!arr) { arr = []; startBuckets.set(k, arr); }
    arr.push(i);
  }
  const used = new Uint8Array(rawSegments.length);
  const findNextSeg = (x, z, prevY) => {
    const ix0 = Math.floor(x / 0.4), iz0 = Math.floor(z / 0.4);
    let best = -1, bestD2 = SNAP_R * SNAP_R;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = startBuckets.get((ix0 + dx) + ',' + (iz0 + dz));
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const idx = arr[k];
          if (used[idx]) continue;
          const s = rawSegments[idx];
          if (Math.abs(s.yTop - prevY) > 0.22) continue;
          const d2 = (s.ax - x) * (s.ax - x) + (s.az - z) * (s.az - z);
          if (d2 <= bestD2) { bestD2 = d2; best = idx; }
        }
      }
    }
    return best;
  };

  const chains = [];
  for (let i = 0; i < rawSegments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const s0 = rawSegments[i];
    const pts = [{ x: s0.ax, z: s0.az, yTop: s0.yTop, yBot: s0.yBot }, { x: s0.bx, z: s0.bz, yTop: s0.yTop, yBot: s0.yBot }];
    let curX = s0.bx, curZ = s0.bz, curY = s0.yTop;
    let closed = false;

    for (let guard = 0; guard < 2500; guard++) {
      if (pts.length >= 3) {
        const dStart2 = (curX - pts[0].x) * (curX - pts[0].x) + (curZ - pts[0].z) * (curZ - pts[0].z);
        if (dStart2 <= SNAP_R * SNAP_R) {
          pts.pop();
          closed = true;
          break;
        }
      }
      const nxt = findNextSeg(curX, curZ, curY);
      if (nxt < 0) break;
      used[nxt] = 1;
      const sn = rawSegments[nxt];
      const last = pts[pts.length - 1];
      last.x = (last.x + sn.ax) * 0.5;
      last.z = (last.z + sn.az) * 0.5;
      last.yTop = Math.max(last.yTop, sn.yTop);
      last.yBot = Math.min(last.yBot, sn.yBot);
      pts.push({ x: sn.bx, z: sn.bz, yTop: sn.yTop, yBot: sn.yBot });
      curX = sn.bx; curZ = sn.bz; curY = sn.yTop;
    }

    // 自由端头沿切线微延长至零缝严密顶接既有路缘石
    if (!closed && pts.length >= 2) {
      const extendEnd = (pEnd, pAdj) => {
        const dx = pEnd.x - pAdj.x, dz = pEnd.z - pAdj.z;
        const l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l;
        for (let step = 0.08; step <= 0.52; step += 0.08) {
          const cy = findExistingCurbNear(pEnd.x + ux * step, pEnd.z + uz * step, pEnd.yTop, 0.14);
          if (cy !== null) {
            pEnd.x += ux * Math.min(step + 0.06, 0.42);
            pEnd.z += uz * Math.min(step + 0.06, 0.42);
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
      if (l2 >= 0.04) {
        const dot = (d1x * d2x + d1z * d2z) / (l1 * l2);
        if (dot > 0.9992 && Math.abs(curr.yTop - prev.yTop) < 0.015 && Math.abs(next.yTop - curr.yTop) < 0.015) {
          continue;
        }
      }
      simp.push(curr);
    }
    if (simp.length >= (closed ? 3 : 2)) {
      chains.push({ pts: simp, closed });
    }
  }

  // Pass 4：沿每条连续折线/闭环生成斜接（miter）无重叠 3D 花岗岩收边带，合并为唯一 1 个 BufferGeometry
  const OFF_IN = 0.125;  // 草坪侧偏距
  const OFF_OUT = 0.055; // 铺装/路侧偏距（总宽 0.18m 标准花岗岩侧石）
  const positions = [];
  const normals = [];

  const pushQuad = (a, b, c, d, nx, ny, nz) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const adx = d[0] - a[0], ady = d[1] - a[1], adz = d[2] - a[2];
    const cx = aby * adz - abz * ady;
    const cy = abz * adx - abx * adz;
    const cz = abx * ady - aby * adx;
    if (cx * nx + cy * ny + cz * nz >= 0) {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    } else {
      positions.push(a[0], a[1], a[2], d[0], d[1], d[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
    }
    for (let k = 0; k < 6; k++) normals.push(nx, ny, nz);
  };

  for (let ci = 0; ci < chains.length; ci++) {
    const { pts, closed } = chains[ci];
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
          miter = dot > 0.45 ? Math.min(1.65, 1.0 / dot) : 1.0;
          nx = mx; nz = mz;
        }
      }
      const p = pts[i];
      inPts[i] = [p.x + nx * OFF_IN * miter, p.z + nz * OFF_IN * miter];
      outPts[i] = [p.x - nx * OFF_OUT * miter, p.z - nz * OFF_OUT * miter];
    }

    for (let i = 0; i < segCount; i++) {
      const i1 = (i + 1) % n;
      const yT0 = pts[i].yTop, yB0 = pts[i].yBot;
      const yT1 = pts[i1].yTop, yB1 = pts[i1].yBot;
      const in0 = inPts[i], in1 = inPts[i1];
      const out0 = outPts[i], out1 = outPts[i1];
      const [snx, snz] = segN[i];

      const ti0 = [in0[0], yT0, in0[1]], ti1 = [in1[0], yT1, in1[1]];
      const to0 = [out0[0], yT0, out0[1]], to1 = [out1[0], yT1, out1[1]];
      const bi0 = [in0[0], yB0, in0[1]], bi1 = [in1[0], yB1, in1[1]];
      const bo0 = [out0[0], yB0, out0[1]], bo1 = [out1[0], yB1, out1[1]];

      pushQuad(ti0, ti1, to1, to0, 0, 1, 0);
      pushQuad(ti0, bi0, bi1, ti1, snx, 0, snz);
      pushQuad(to0, to1, bo1, bo0, -snx, 0, -snz);

      if (!closed && i === 0) {
        const dx = pts[1].x - pts[0].x, dz = pts[1].z - pts[0].z;
        const l = Math.hypot(dx, dz) || 1;
        pushQuad(ti0, to0, bo0, bi0, -dx / l, 0, -dz / l);
      }
      if (!closed && i === segCount - 1) {
        const dx = pts[n - 1].x - pts[n - 2].x, dz = pts[n - 1].z - pts[n - 2].z;
        const l = Math.hypot(dx, dz) || 1;
        pushQuad(ti1, bi1, bo1, to1, dx / l, 0, dz / l);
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
  if (positions.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeBoundingSphere();
    mesh = new THREE.Mesh(geo, CAMPUS_CURB_GRAY_MAT);
    mesh.name = 'Campus_UnifiedLawnCurbs';
    mesh.userData.curbStats = stats;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
  }

  return { mesh, stats };
}
