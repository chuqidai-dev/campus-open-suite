/**
 * 全站通用高校 · Stage 3A 多源卫星高精度 3D 校园基座构建引擎（maps/_shared/campus-base-world.js）
 *
 * 汇总学院路 / 清华 / 北大全部实测经验与 AGENTS.md 硬红线：
 *   1. 紧凑纯净矩形沙盘（紧贴 MAP_BOUNDS，无超大空旷地盘、无远山环）；
 *   2. 校外极简灰模（0xc5cbc7 底盘 + 0x9ca7b2/0xb1bcc7 纯几何体块，castShadow=false，零绿地、零树、零窗贴图）；
 *   3. 校内主地坪 + 官方飞地 + 4.0m 世界米制 UV + 自动开洞围墙（按校门与跨界道路自动切口）；
 *   4. 四源多时段卫星预编译尺规矢量草坪（CAMPUS_LAWN_MAT + 1.00m 等长花岗岩边石，0 盲撒绿篱）；
 *   5. 1.50m 精确建筑硬质散水带（消灭 1m 栅格啃墙锯齿与贴墙绿护城河）；
 *   6. 水彩生态水系（campus-water-shader 实时倒影 + 岸距水深 + 二阶斜接石砌驳岸 + 湖心岛）；
 *   7. 2D 布尔并集 + R=0.72m 步行圆角步径网（campus-ruler-paths.js）；
 *   8. hibuaa 标准一级道路编译器（campus-roads-builder.js v3.1：任意夹角圆角、12 段圆弧路缘与工字砖人行道、标准标线）；
 *   9. 自动跨水汉白玉栏杆石桥（按单侧真实过水区间裁切，绝不超伸上干地人行道）；
 *  10. 标准 3D 运动场馆（campus-sports-kit.js：体育场跑道/球门/角旗 + 篮/排/网球场）；
 *  11. Stage 3A 诚实真实多边形白模建筑（含院落镂空、法线拆墙/顶、剔除底面、零屋顶设备、支持 whiteboxExcludeIds 与穿门洞口）；
 *  12. 统一水彩雕塑树（campus-cozy-trees.js：等距法向行道树 + 校内四源卫星 SAT_TREES，严禁入 6.2m 行道树廊道与视线廊道）；
 *  13. 全程调用 ensureCampus3to2SharedMaterials(root) 与学院路/清华 100% 同源着色。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createCozyTreeGroup, computeWillowLeanRotY } from '../../../world-kits/src/campus-cozy-trees.js';
import { ensureCampus3to2SharedMaterials } from '../../../world-kits/src/campus-foliage-3to2.js';
import { resetCampusCarRegistry, finalizeCampusCarRegistry } from '../../../world-kits/src/campus-cars.js';
import { resetCampusBikeRegistry, finalizeCampusBikeRegistry } from '../../../world-kits/src/campus-bikes.js';
import {
  buildClosedMiterBandGeo,
  buildOpenMiterBandGeo,
  buildClosedSlopedBankGeo,
  buildOpenSlopedBankGeo,
} from '../../../world-kits/src/campus-water-kit.js';
import { createPrefabKitBuilder } from '../../../world-kits/src/campus-prefab-kit.js';
import { buildMeteredGraniteCurbGeo, buildBooleanFilletedFootwayNetwork } from '../../../world-kits/src/campus-ruler-paths.js';
import { createRoadClearanceIndex } from '../../../world-kits/src/campus-clearance-guard.js';
import { getSharedGraniteCurbMat } from '../../../world-kits/src/campus-lawn-curbs.js';
import { CAMPUS_ASPHALT_MAT, CAMPUS_CURB_GRAY_MAT } from '../../../world-kits/src/campus-materials.js';
import { sampleSatBiome } from '../../../world-kits/src/campus-sat-ground.js';
import {
  createCampusWaterController,
  getSharedUnderwaterGrassBedMat,
  buildMultiWaterDepthTex,
} from '../../../world-kits/src/campus-water-shader.js';
import {
  addCampusAquaticFloraBatch,
  generateLakeShoreAquaticSpecs,
} from '../../../world-kits/src/campus-aquatic-plants.js';
import { createCampusLakeWaterfowl } from '../../../world-kits/src/campus-waterfowl.js';
import {
  addStandardTrackStadium,
  addStandardBasketballCourt,
  addStandardTennisCourt,
  addStandardVolleyballCourt,
  addStandardSmallFootballPitch,
} from '../../../world-kits/src/campus-sports-kit.js';
import { createCampusBaseMaterials } from './campus-base-materials.js';
import { createCampusRoadScale, ROAD_CURB_W } from './campus-road-scale.js';
import { buildStandardRoadsV3, applyWorldPlanarUVTile } from './campus-roads-builder.js';
import { snapLawnsToParallelConstraints } from './campus-block-lawns.js';
import { buildSatelliteBuildingDetails } from './campus-arch-details.js';
import { buildCampusPerimeterKit, getSharedPerimeterMasonryTex } from './campus-perimeter-kit.js';
import { buildCampusStreetscapeKit } from './campus-streetscape-kit.js';
import { synthesizeMissingOuterBlocks } from './campus-outer-void-closure.js';
import { synthesizePass1PerimeterSpec } from './campus-auto-perimeter.js';
import { populateCampusAmbientLife } from './campus-ambient-life.js';
import {
  sanitizeCampusRoadsAgainstBuildings,
  sanitizeCampusRoadsAgainstStadiums,
  sanitizeCampusSportsLayout,
  sanitizeAndRegularizeCampusLawns,
} from './campus-layout-sanitizer.js';

// ========================
// 1. 通用几何与空间索引工具
// ========================
export function mergeStaticGeometries(geos, { keepColor = false } = {}) {
  const valid = [];
  let totalVerts = 0;
  for (const g of geos) {
    if (!g) continue;
    const ng = g.index ? g.toNonIndexed() : g;
    const pos = ng.getAttribute('position');
    if (!pos || pos.count === 0) {
      if (ng !== g) ng.dispose();
      continue;
    }
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    valid.push({ geo: ng, own: ng !== g, count: pos.count });
    totalVerts += pos.count;
  }
  if (!totalVerts) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = keepColor ? new Float32Array(totalVerts * 3) : null;
  let vOff = 0;

  for (const item of valid) {
    const pos = item.geo.getAttribute('position');
    const norm = item.geo.getAttribute('normal');
    const uv = item.geo.getAttribute('uv');
    const col = keepColor ? item.geo.getAttribute('color') : null;
    positions.set(pos.array, vOff * 3);
    if (norm && norm.array.length === item.count * 3) {
      normals.set(norm.array, vOff * 3);
    } else {
      for (let i = 0; i < item.count; i++) normals[(vOff + i) * 3 + 1] = 1;
    }
    if (uv && uv.array.length === item.count * 2) {
      uvs.set(uv.array, vOff * 2);
    } else {
      for (let i = 0; i < item.count; i++) {
        uvs[(vOff + i) * 2] = pos.getX(i) * 0.08;
        uvs[(vOff + i) * 2 + 1] = pos.getZ(i) * 0.08;
      }
    }
    if (colors) {
      if (col && col.array.length === item.count * 3) {
        colors.set(col.array, vOff * 3);
      } else {
        colors.fill(1, vOff * 3, (vOff + item.count) * 3);
      }
    }
    vOff += item.count;
    if (item.own) item.geo.dispose();
  }
  for (const g of geos) {
    if (g && typeof g.dispose === 'function') g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function paintGeoColor(geo, hex) {
  if (!geo) return null;
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  const c = new THREE.Color(hex);
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function addMergedLayer(parent, name, geos, mat, opts = {}) {
  const merged = mergeStaticGeometries(geos, { keepColor: !!opts.keepColor });
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = name;
  mesh.receiveShadow = opts.receiveShadow !== false;
  mesh.castShadow = !!opts.castShadow;
  if (opts.isWater) mesh.userData.isWater = true;
  if (opts.noBuildingFade) mesh.userData.noBuildingFade = true;
  parent.add(mesh);
  return mesh;
}

function signedAreaXZ(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

function ensurePositiveAreaXZ(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return pts;
  return signedAreaXZ(pts) < 0 ? pts.slice().reverse() : pts;
}

function cleanPolyPts(pts, minDist = 0.25) {
  if (!Array.isArray(pts)) return [];
  const out = [];
  for (const p of pts) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > minDist) out.push(p);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < minDist) {
    out.pop();
  }
  return out;
}

function smoothClosedPoly(pts, ratio = 0.20, minEdge = 2.8) {
  const clean = cleanPolyPts(pts, 0.35);
  const n = clean.length;
  if (n < 4) return clean;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = clean[(i - 1 + n) % n];
    const p1 = clean[i];
    const p2 = clean[(i + 1) % n];
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (l1 < minEdge || l2 < minEdge) { out.push(p1); continue; }
    const dot = ((p1[0] - p0[0]) * (p2[0] - p1[0]) + (p1[1] - p0[1]) * (p2[1] - p1[1])) / (l1 * l2);
    if (dot > 0.96 || dot < -0.55) { out.push(p1); continue; }
    const c1 = Math.min(ratio, 3.0 / l1);
    const c2 = Math.min(ratio, 3.0 / l2);
    out.push([p1[0] + (p0[0] - p1[0]) * c1, p1[1] + (p0[1] - p1[1]) * c1]);
    out.push([p1[0] + (p2[0] - p1[0]) * c2, p1[1] + (p2[1] - p1[1]) * c2]);
  }
  return out;
}

function simplifyPolylineDP(pts, tol = 0.45) {
  if (!Array.isArray(pts) || pts.length <= 2) return pts || [];
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a <= 1) continue;
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = pts[i];
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      const d = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx >= 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

function smoothOpenPolyline(pts, ratio = 0.22, minEdge = 3.0, straightDot = 0.965, maxCut = 3.5) {
  if (!Array.isArray(pts) || pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (l1 < minEdge || l2 < minEdge) { out.push(p1); continue; }
    const dot = ((p1[0] - p0[0]) * (p2[0] - p1[0]) + (p1[1] - p0[1]) * (p2[1] - p1[1])) / (l1 * l2);
    if (dot > straightDot || dot < -0.35) { out.push(p1); continue; }
    const c1 = Math.min(ratio, maxCut / l1);
    const c2 = Math.min(ratio, maxCut / l2);
    out.push([p1[0] + (p0[0] - p1[0]) * c1, p1[1] + (p0[1] - p1[1]) * c1]);
    out.push([p1[0] + (p2[0] - p1[0]) * c2, p1[1] + (p2[1] - p1[1]) * c2]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function buildFlatPolySlabGeo(outerRaw, holes, yTop, yBot = null) {
  const outerPts = cleanPolyPts(outerRaw, 0.12);
  if (outerPts.length < 3 || Math.abs(signedAreaXZ(outerPts)) < 0.05) return null;
  const shape = new THREE.Shape();
  shape.moveTo(outerPts[0][0], -outerPts[0][1]);
  for (let i = 1; i < outerPts.length; i++) shape.lineTo(outerPts[i][0], -outerPts[i][1]);
  shape.closePath();

  if (Array.isArray(holes)) {
    for (const hRaw of holes) {
      const h = cleanPolyPts(hRaw, 0.12);
      if (h.length < 3 || Math.abs(signedAreaXZ(h)) < 0.5) continue;
      const hp = new THREE.Path();
      hp.moveTo(h[0][0], -h[0][1]);
      for (let i = 1; i < h.length; i++) hp.lineTo(h[i][0], -h[i][1]);
      hp.closePath();
      shape.holes.push(hp);
    }
  }

  let geo;
  if (yBot != null && yTop - yBot > 0.005) {
    geo = new THREE.ExtrudeGeometry(shape, { depth: yTop - yBot, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI * 0.5);
    geo.translate(0, yBot, 0);
  } else {
    geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI * 0.5);
    geo.translate(0, yTop, 0);
  }

  const pos = geo.getAttribute('position');
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvArr[i * 2] = pos.getX(i) * 0.05;
    uvArr[i * 2 + 1] = pos.getZ(i) * 0.05;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return geo;
}

function appendSimpleRibbons(targetGeos, lines, getWidth, yTop, capSegs = 6, clipBounds = null) {
  const seenCaps = new Map();
  const clampX = (x) => (clipBounds ? Math.max(clipBounds.minX, Math.min(clipBounds.maxX, x)) : x);
  const clampZ = (z) => (clipBounds ? Math.max(clipBounds.minZ, Math.min(clipBounds.maxZ, z)) : z);
  const nearClipEdge = (x, z, r) => {
    if (!clipBounds) return false;
    const pad = r + 0.6;
    return (
      x <= clipBounds.minX + pad || x >= clipBounds.maxX - pad ||
      z <= clipBounds.minZ + pad || z >= clipBounds.maxZ - pad
    );
  };
  for (const ln of lines) {
    const pts = ln.pts || ln.p || [];
    if (pts.length < 2) continue;
    const hw = Math.max(0.6, getWidth(ln) * 0.5);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const nx = -dz / len, nz = dx / len;
      const p0x = clampX(x0 + nx * hw), p0z = clampZ(z0 + nz * hw);
      const p1x = clampX(x0 - nx * hw), p1z = clampZ(z0 - nz * hw);
      const p2x = clampX(x1 - nx * hw), p2z = clampZ(z1 - nz * hw);
      const p3x = clampX(x1 + nx * hw), p3z = clampZ(z1 + nz * hw);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        p0x, yTop, p0z, p2x, yTop, p2z, p1x, yTop, p1z,
        p0x, yTop, p0z, p3x, yTop, p3z, p2x, yTop, p2z,
      ], 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute([
        0, 1, 0, 0, 1, 0, 0, 1, 0,
        0, 1, 0, 0, 1, 0, 0, 1, 0,
      ], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([
        p0x * 0.05, p0z * 0.05, p2x * 0.05, p2z * 0.05, p1x * 0.05, p1z * 0.05,
        p0x * 0.05, p0z * 0.05, p3x * 0.05, p3z * 0.05, p2x * 0.05, p2z * 0.05,
      ], 2));
      targetGeos.push(geo);
    }
    for (const [x, z] of pts) {
      if (nearClipEdge(x, z, hw)) continue;
      const k = `${Math.round(x * 2)}_${Math.round(z * 2)}`;
      const prev = seenCaps.get(k);
      if (!prev || hw > prev.r) seenCaps.set(k, { x, z, r: hw });
    }
  }
  for (const cap of seenCaps.values()) {
    const cg = new THREE.CircleGeometry(cap.r, capSegs);
    cg.rotateX(-Math.PI * 0.5);
    cg.translate(cap.x, yTop, cap.z);
    targetGeos.push(cg);
  }
}

/**
 * 外围市政道路拓扑净化器 v3（图论级彻底根治悬空断头路、距边界断节、T 型出头短桩、微缝脱节、穿校侵入短桩与截断主干道）
 *   1. 近距吸附闭口：距离其它外围路 <= 11.5m 或校内路 <= 12m 的悬空端点自动延接至交点；
 *   2. 边界平齐延展：所有距 MAP_BOUNDS <= 28m 的未连接端点沿切线平滑延展至沙盘外框（0.0m 平齐），消灭距边 3–20m 悬空断头；
 *   3. 主干道延边补齐：宽 >= 8.5m 且指向 MAP_BOUNDS 外框（<= 125m）且不穿校内腹地的被截主干道沿切线延展至沙盘边缘；
 *   4. T 型出头短桩裁平 + 校内侵入短桩裁回 + 图论 12 轮收敛剪叶：彻底消灭穿过交叉口后伸出的出头路与悬空死胡同分支！
 */
export function cleanOutsideRoadsForStreetscape(rawRoads, mapBounds, planRoads = [], gates = [], campusPolys = []) {
  if (!Array.isArray(rawRoads) || !rawRoads.length) return [];
  const distToBorder = (pt) => {
    if (!mapBounds) return Infinity;
    return Math.min(
      Math.abs(pt[0] - mapBounds.minX), Math.abs(mapBounds.maxX - pt[0]),
      Math.abs(pt[1] - mapBounds.minZ), Math.abs(mapBounds.maxZ - pt[1]),
    );
  };
  const nearBorder = (pt, pad = 2.5) => distToBorder(pt) <= pad;
  const nearGate = (pt, tol = 18) => {
    for (const g of gates) {
      if (Number.isFinite(g?.x) && Number.isFinite(g?.z) && Math.hypot(pt[0] - g.x, pt[1] - g.z) <= tol) return true;
    }
    return false;
  };
  const closestOnSeg = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    if (l2 < 1e-8) return { d: Math.hypot(px - ax, pz - az), x: ax, z: az };
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const qx = ax + dx * t, qz = az + dz * t;
    return { d: Math.hypot(px - qx, pz - qz), x: qx, z: qz };
  };
  const rayToBorder = (pt, ux, uz, maxDist = 125) => {
    if (!mapBounds) return null;
    let bestT = Infinity;
    if (ux > 1e-4) { const t = (mapBounds.maxX - pt[0]) / ux; if (t > 0 && t < bestT) bestT = t; }
    if (ux < -1e-4) { const t = (mapBounds.minX - pt[0]) / ux; if (t > 0 && t < bestT) bestT = t; }
    if (uz > 1e-4) { const t = (mapBounds.maxZ - pt[1]) / uz; if (t > 0 && t < bestT) bestT = t; }
    if (uz < -1e-4) { const t = (mapBounds.minZ - pt[1]) / uz; if (t > 0 && t < bestT) bestT = t; }
    if (bestT > 0 && bestT <= maxDist) return [pt[0] + ux * bestT, pt[1] + uz * bestT];
    return null;
  };
  const projectNearestBorder = (pt) => {
    if (!mapBounds) return null;
    const cands = [
      [Math.abs(pt[0] - mapBounds.minX), [mapBounds.minX, pt[1]]],
      [Math.abs(mapBounds.maxX - pt[0]), [mapBounds.maxX, pt[1]]],
      [Math.abs(pt[1] - mapBounds.minZ), [pt[0], mapBounds.minZ]],
      [Math.abs(mapBounds.maxZ - pt[1]), [pt[0], mapBounds.maxZ]],
    ];
    cands.sort((a, b) => a[0] - b[0]);
    return cands[0][1];
  };
  const cPolys = (campusPolys || []).filter((p) => Array.isArray(p) && p.length >= 3);
  const cBBoxes = cPolys.map(polyBBox);
  const campusInteriorDepth = (px, pz) => {
    for (let i = 0; i < cPolys.length; i++) {
      const bb = cBBoxes[i];
      if (px < bb.minX || px > bb.maxX || pz < bb.minZ || pz > bb.maxZ) continue;
      if (ptInPolyXZ(px, pz, cPolys[i])) return distPtPolyEdgesXZ(px, pz, cPolys[i]);
    }
    return 0;
  };
  const segEntersCampusDeep = (a, b, minDepth = 6.0) => {
    if (!cPolys.length) return false;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(2, Math.ceil(len / 8));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (campusInteriorDepth(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) > minDepth) return true;
    }
    return false;
  };
  const inSegs = [];
  for (const r of (planRoads || [])) {
    const rp = r?.pts || r?.p;
    if (!Array.isArray(rp) || rp.length < 2) continue;
    const hw = Math.max(2.5, (Number(r.w || r.width) || 6.0) * 0.5);
    for (let i = 0; i < rp.length - 1; i++) inSegs.push([rp[i][0], rp[i][1], rp[i + 1][0], rp[i + 1][1], hw]);
  }
  const nearestInRoadDist = (pt) => {
    let best = Infinity;
    for (const s of inSegs) {
      const hit = closestOnSeg(pt[0], pt[1], s[0], s[1], s[2], s[3]);
      if (hit.d < best) best = hit.d;
    }
    return best;
  };

  const distToCampusPolys = (px, pz) => {
    let best = Infinity;
    for (let i = 0; i < cPolys.length; i++) {
      const bb = cBBoxes[i];
      if (px >= bb.minX && px <= bb.maxX && pz >= bb.minZ && pz <= bb.maxZ && ptInPolyXZ(px, pz, cPolys[i])) return 0;
      const d = distPtPolyEdgesXZ(px, pz, cPolys[i]);
      if (d < best) best = d;
    }
    return best;
  };

  // Pass 0: 全站校外极简收口滤网（10m 逐段采样）——仅保留真正沿校界/飞地围墙贴行或跨越主校与飞地的边界城市主干道，
  // 剔除远离校园（>34m，宽干道双向 40m）的散碎校外支路网与垂直向校外远景灰影区伸出的细长岔巷，杜绝“半成品碎路”！
  let list = rawRoads
    .filter((r) => Array.isArray(r?.p) && r.p.length >= 2)
    .map((r) => ({ ...r, w: Number(r.w) || 8.0, p: r.p.map((q) => [q[0], q[1]]) }));
  if (cPolys.length) {
    const scored = list.map((r) => {
      const pts = r.p;
      const borderBand = (r.w >= 9.5) ? 40.0 : 34.0;
      let minD = Infinity, maxD = 0, borderLen = 0, farLen = 0, totalLen = 0, hitGate = false;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1e-4) continue;
        totalLen += len;
        const steps = Math.max(1, Math.ceil(len / 10.0));
        const sl = len / steps;
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const mx = a[0] + (b[0] - a[0]) * t;
          const mz = a[1] + (b[1] - a[1]) * t;
          const d = distToCampusPolys(mx, mz);
          if (d < minD) minD = d;
          if (d > maxD) maxD = d;
          if (d <= borderBand + 2.0) borderLen += sl;
          if (d > borderBand + 20.0) farLen += sl;
          if (nearGate([mx, mz], 20)) hitGate = true;
        }
      }
      r._borderLen = borderLen;
      r._totalLen = totalLen;
      const ratio = borderLen / (totalLen || 1);
      // 剔除 <6.2m 校外住宅小区内部巷道/车库通道（仅保留直连校门的 <25m 短接驳），严留 >=6.2m 真正市政干道
      const isNarrowAlley = r.w < 6.2 && !(hitGate && totalLen <= 25.0);
      const keep = !isNarrowAlley
        && (minD <= borderBand)
        && !(farLen > 35.0 && borderLen < 90.0 && ratio < 0.52)
        && !(maxD > 55.0 && borderLen < 45.0 && ratio < 0.50);
      return { r, minD, keep };
    });
    list = scored.filter((x) => x.keep).map((x) => x.r);
    // 郊区/单进校干道兜底：若滤网后校外路为 0，则保底保留最贴校界（<=52m）的 1–2 条进校主干道，防孤岛失联
    if (!list.length && scored.length) {
      const nearest = scored.filter((x) => x.minD <= 52.0).sort((a, b) => a.minD - b.minD);
      if (nearest.length) list = nearest.slice(0, 2).map((x) => x.r);
    }
  }

  const findNearestOther = (pt, selfIdx, items, skipIdx = -1) => {
    let best = { d: Infinity, x: pt[0], z: pt[1], thr: 9.0, hitIdx: -1 };
    for (let j = 0; j < items.length; j++) {
      if (j === selfIdx || j === skipIdx) continue;
      const pj = items[j].p;
      const thr = Math.max(9.0, items[j].w * 0.72);
      for (let i = 0; i < pj.length - 1; i++) {
        const hit = closestOnSeg(pt[0], pt[1], pj[i][0], pj[i][1], pj[i + 1][0], pj[i + 1][1]);
        if (hit.d < best.d) best = { d: hit.d, x: hit.x, z: hit.z, thr, hitIdx: j };
      }
    }
    for (const s of inSegs) {
      const hit = closestOnSeg(pt[0], pt[1], s[0], s[1], s[2], s[3]);
      if (hit.d < best.d) best = { d: hit.d, x: hit.x, z: hit.z, thr: Math.max(11.0, s[4] + 5.5), hitIdx: -2 };
    }
    return best;
  };

  // Pass 1: 吸附延接近距微缝端点（<= 11.5m）+ 距沙盘边界 <= 28m 平齐延展 + 被截主干道延展至沙盘边缘
  for (let idx = 0; idx < list.length; idx++) {
    const r = list[idx];
    const pts = r.p;
    for (const isEnd of [false, true]) {
      const ep = isEnd ? pts[pts.length - 1] : pts[0];
      const prev = isEnd ? pts[pts.length - 2] : pts[1];
      const dB = distToBorder(ep);
      if (dB <= 1.2 || nearGate(ep, 18)) continue;
      const hit = findNearestOther(ep, idx, list);
      if (hit.d > 0.35 && hit.d <= Math.min(11.5, hit.thr)) {
        if (isEnd) pts.push([hit.x, hit.z]);
        else pts.unshift([hit.x, hit.z]);
        continue;
      }
      const dx = ep[0] - prev[0], dz = ep[1] - prev[1];
      const len = Math.hypot(dx, dz);
      if (len > 0.8) {
        const ux = dx / len, uz = dz / len;
        if (dB <= 28 && hit.d > 4.5) {
          const ext = rayToBorder(ep, ux, uz, 42);
          if (ext && !segEntersCampusDeep(ep, ext, 6.0)) {
            if (isEnd) pts.push(ext); else pts.unshift(ext);
            continue;
          }
          if (dB <= 14) {
            const proj = projectNearestBorder(ep);
            if (proj) {
              const pdx = proj[0] - ep[0], pdz = proj[1] - ep[1];
              const pLen = Math.hypot(pdx, pdz) || 1;
              if ((pdx * ux + pdz * uz) / pLen > 0.25 && !segEntersCampusDeep(ep, proj, 6.0)) {
                if (isEnd) pts.push(proj); else pts.unshift(proj);
                continue;
              }
            }
          }
        }
        if (hit.d > hit.thr && r.w >= 7.0 && (!cPolys.length || (r._borderLen || 0) >= 95.0)) {
          const ext = rayToBorder(ep, ux, uz, 148);
          if (ext && !segEntersCampusDeep(ep, ext, 6.0)) {
            if (isEnd) pts.push(ext); else pts.unshift(ext);
          }
        }
      }
    }
  }

  // Pass 2: T 型出头短桩裁平 + 穿校侵入短桩裁回 + 图论 12 轮迭代剪叶（直至 0 悬空断头、0 出头短桩）
  for (let iter = 0; iter < 12; iter++) {
    let changed = false;
    const next = [];
    for (let idx = 0; idx < list.length; idx++) {
      const r = list[idx];
      let pts = r.p;

      // 2a) 裁平校外路终端穿过另一条路后伸出的出头短桩（3m..35m）
      for (const isEnd of [false, true]) {
        if (pts.length < 2) break;
        const ep = isEnd ? pts[pts.length - 1] : pts[0];
        const prev = isEnd ? pts[pts.length - 2] : pts[1];
        if (nearBorder(ep, 2.5) || nearGate(ep, 18)) continue;
        let bestHit = null, bestTail = Infinity, bestCrossIdx = -1;
        for (let j = 0; j < list.length; j++) {
          if (j === idx) continue;
          const pj = list[j].p;
          for (let k = 0; k < pj.length - 1; k++) {
            const h = segIntersectXZ(prev, ep, pj[k], pj[k + 1]);
            if (h) {
              const tail = Math.hypot(ep[0] - h[0], ep[1] - h[1]);
              if (tail >= 2.5 && tail <= 35.0 && tail < bestTail) {
                bestTail = tail; bestHit = [h[0], h[1]]; bestCrossIdx = j;
              }
            }
          }
        }
        if (bestHit) {
          const otherAtEp = findNearestOther(ep, idx, list, bestCrossIdx);
          if (otherAtEp.d > 3.8) {
            if (isEnd) pts[pts.length - 1] = bestHit;
            else pts[0] = bestHit;
            changed = true;
          }
        }
      }

      // 2b) 裁回无校内路对接却直插校内腹地（>5.0m）的校外路孤立端头
      if (cPolys.length && pts.length >= 2) {
        for (const isEnd of [false, true]) {
          if (pts.length < 2) break;
          const ep = isEnd ? pts[pts.length - 1] : pts[0];
          const prev = isEnd ? pts[pts.length - 2] : pts[1];
          if (nearGate(ep, 18) || nearestInRoadDist(ep) <= 6.5) continue;
          if (campusInteriorDepth(ep[0], ep[1]) > 5.0) {
            let cutPt = null;
            for (const poly of cPolys) {
              for (let k = 0; k < poly.length; k++) {
                const h = segIntersectXZ(prev, ep, poly[k], poly[(k + 1) % poly.length]);
                if (h) { cutPt = [h[0], h[1]]; break; }
              }
              if (cutPt) break;
            }
            if (cutPt) {
              if (isEnd) pts[pts.length - 1] = cutPt;
              else pts[0] = cutPt;
              changed = true;
            } else {
              pts = isEnd ? pts.slice(0, -1) : pts.slice(1);
              changed = true;
            }
          }
        }
      }

      // 2c) 悬空死胡同逐顶点回退剪叶（严格收口至 <= 8.5m 真实连通，杜绝 9–12m 断缝）
      const isConn = (ep) => {
        if (nearBorder(ep, 2.5) || nearGate(ep, 18)) return true;
        const hit = findNearestOther(ep, idx, list);
        return hit.d <= Math.min(8.5, hit.thr);
      };
      while (pts.length >= 2 && !isConn(pts[0])) {
        pts = pts.slice(1);
        changed = true;
      }
      while (pts.length >= 2 && !isConn(pts[pts.length - 1])) {
        pts = pts.slice(0, -1);
        changed = true;
      }
      if (pts.length < 2) { changed = true; continue; }
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (totalLen < 6.0) { changed = true; continue; }
      // 剔除既未接沙盘外框也未接任何校外市政路、仅靠双端靠近校门勉强保留的孤立悬空短桩（<28m 断头黑舌）
      if (totalLen < 28.0) {
        const ep0 = pts[0], ep1 = pts[pts.length - 1];
        const b0 = nearBorder(ep0, 2.5), b1 = nearBorder(ep1, 2.5);
        if (!b0 && !b1) {
          const h0 = findNearestOther(ep0, idx, list);
          const h1 = findNearestOther(ep1, idx, list);
          const hasOuter0 = h0.hitIdx >= 0 && h0.d <= Math.min(8.5, h0.thr);
          const hasOuter1 = h1.hitIdx >= 0 && h1.d <= Math.min(8.5, h1.thr);
          if (!hasOuter0 && !hasOuter1) { changed = true; continue; }
        }
      }
      next.push({ ...r, p: pts });
    }
    list = next;
    if (!changed) break;
  }

  // Pass 3: 终轮边界平齐（收口残余 2.5..22m 距边悬空端头）
  for (let idx = 0; idx < list.length; idx++) {
    const r = list[idx];
    const pts = r.p;
    for (const isEnd of [false, true]) {
      const ep = isEnd ? pts[pts.length - 1] : pts[0];
      const prev = isEnd ? pts[pts.length - 2] : pts[1];
      const dB = distToBorder(ep);
      if (dB <= 1.2 || dB > 22.0 || nearGate(ep, 18)) continue;
      const hit = findNearestOther(ep, idx, list);
      if (hit.d <= 5.5) continue;
      const dx = ep[0] - prev[0], dz = ep[1] - prev[1];
      const len = Math.hypot(dx, dz);
      if (len > 0.5) {
        const ext = rayToBorder(ep, dx / len, dz / len, 36);
        if (ext && !segEntersCampusDeep(ep, ext, 6.0)) {
          if (isEnd) pts.push(ext); else pts.unshift(ext);
          continue;
        }
        const proj = projectNearestBorder(ep);
        if (proj && !segEntersCampusDeep(ep, proj, 6.0)) {
          if (isEnd) pts.push(proj); else pts.unshift(proj);
        }
      }
    }
  }
  return list;
}

function ptInPolyWithHolesXZ(x, z, outer, holes) {
  if (!ptInPolyXZ(x, z, outer)) return false;
  if (Array.isArray(holes)) {
    for (let i = 0; i < holes.length; i++) {
      if (ptInPolyXZ(x, z, holes[i])) return false;
    }
  }
  return true;
}

function distPtPolyEdgesXZ(px, pz, poly) {
  let bestSq = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const d2 = distSqPtSeg(px, pz, a[0], a[1], b[0], b[1]);
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

/**
 * 过滤被校外主干道/市政路或校内运动场穿过的校外灰模异常块（如地铁站/高架/地库/错位 OSM 大块覆盖车行道或跑道），彻底杜绝校外灰模穿模
 */
export function filterOutsideBuildingsAgainstRoads(rawBldgs, outRoads, sportsAreas = []) {
  if (!Array.isArray(rawBldgs) || !rawBldgs.length) {
    return rawBldgs || [];
  }
  const segs = [];
  for (const r of (outRoads || [])) {
    const pts = r?.p;
    const rw = Number(r?.w) || 8.0;
    if (!Array.isArray(pts) || pts.length < 2 || rw < 4.2) continue;
    const hw = rw * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      segs.push({
        ax: a[0], az: a[1], bx: b[0], bz: b[1], hw,
        minX: Math.min(a[0], b[0]) - hw, maxX: Math.max(a[0], b[0]) + hw,
        minZ: Math.min(a[1], b[1]) - hw, maxZ: Math.max(a[1], b[1]) + hw,
        len: Math.hypot(b[0] - a[0], b[1] - a[1]),
      });
    }
  }
  const spList = [];
  for (const sp of (sportsAreas || [])) {
    if (!sp) continue;
    if (Array.isArray(sp.polyPts) && sp.polyPts.length >= 3) {
      spList.push({ pts: sp.polyPts, bb: polyBBox(sp.polyPts) });
    } else if (Number.isFinite(sp.cx) && Number.isFinite(sp.cz)) {
      const w = Number(sp.outerW || sp.padW || sp.w) || 90;
      const d = Number(sp.outerD || sp.padD || sp.d) || 160;
      const rot = Number(sp.rotY) || 0;
      const ux = Math.cos(rot), uz = -Math.sin(rot);
      const nx = -uz, nz = ux;
      const hx = w * 0.5, hz = d * 0.5;
      const pts = [
        [sp.cx - ux * hx - nx * hz, sp.cz - uz * hx - nz * hz],
        [sp.cx + ux * hx - nx * hz, sp.cz + uz * hx - nz * hz],
        [sp.cx + ux * hx + nx * hz, sp.cz + uz * hx + nz * hz],
        [sp.cx - ux * hx + nx * hz, sp.cz - uz * hx + nz * hz],
      ];
      spList.push({ pts, bb: polyBBox(pts) });
    }
  }
  const kept = [];
  for (const b of rawBldgs) {
    if (!Array.isArray(b?.p) || b.p.length < 3) continue;
    const bb = polyBBox(b.p);
    let blockedRoad = false;
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si];
      if (s.maxX < bb.minX || s.minX > bb.maxX || s.maxZ < bb.minZ || s.minZ > bb.maxZ) continue;
      const clrPad = Math.max(1.8, s.hw * 0.85);
      const steps = Math.max(3, Math.ceil(s.len / 3.5));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const x = s.ax + (s.bx - s.ax) * t;
        const z = s.az + (s.bz - s.az) * t;
        if (x < bb.minX - clrPad || x > bb.maxX + clrPad || z < bb.minZ - clrPad || z > bb.maxZ + clrPad) continue;
        if (ptInPolyWithHolesXZ(x, z, b.p, b.o) || distPtPolyEdgesXZ(x, z, b.p) < clrPad) {
          blockedRoad = true;
          break;
        }
      }
      if (blockedRoad) break;
    }
    if (!blockedRoad && spList.length) {
      for (let si = 0; si < spList.length; si++) {
        const sp = spList[si];
        if (sp.bb.maxX < bb.minX || sp.bb.minX > bb.maxX || sp.bb.maxZ < bb.minZ || sp.bb.minZ > bb.maxZ) continue;
        const cxB = (bb.minX + bb.maxX) * 0.5, czB = (bb.minZ + bb.maxZ) * 0.5;
        if (ptInPolyXZ(cxB, czB, sp.pts) || b.p.some((q) => ptInPolyXZ(q[0], q[1], sp.pts))) {
          blockedRoad = true;
          break;
        }
      }
    }
    if (!blockedRoad) kept.push(b);
  }
  return kept;
}

function clipPolyHalfPlaneXZ(poly, nx, nz, threshold, keepAbove) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  const out = [];
  const val = (p) => p[0] * nx + p[1] * nz - threshold;
  const inside = (v) => (keepAbove ? v >= 0 : v <= 0);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const va = val(a), vb = val(b);
    const inA = inside(va), inB = inside(vb);
    if (inA && inB) {
      out.push(b);
    } else if (inA && !inB) {
      const t = va / (va - vb + 1e-12);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    } else if (!inA && inB) {
      const t = va / (va - vb + 1e-12);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      out.push(b);
    }
  }
  return cleanPolyPts(out, 0.25);
}

/**
 * 清理旧版稀疏 OSM 校内手工占位白模（spec_extra）压盖真实校内车行道的穿模：
 *   仅对非真实 OSM 轮廓（osmId 非 way/ 或 relation/）且被车行道中线深穿（>1.2m）的建筑，
 *   沿道路法向双侧半平面剖分退让（留出 路半宽 + 1.35m 净空），保留两侧规整分块（面积 >= 100m²、短边 >= 7.5m），
 *   既不删空建筑也不压占任何车行道！
 */
export function cleanSpecExtraBuildingsAgainstRoads(rawBldgs, roads) {
  if (!Array.isArray(rawBldgs) || !rawBldgs.length || !Array.isArray(roads) || !roads.length) {
    return rawBldgs || [];
  }
  const rSegs = [];
  for (const r of roads) {
    const pts = r?.pts || r?.p;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const hw = Math.max(2.6, (Number(r.width || r.w) || 6.5) * 0.5) + 2.4;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.8) continue;
      rSegs.push({
        ax: a[0], az: a[1], bx: b[0], bz: b[1], len, hw,
        ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len,
        minX: Math.min(a[0], b[0]) - hw, maxX: Math.max(a[0], b[0]) + hw,
        minZ: Math.min(a[1], b[1]) - hw, maxZ: Math.max(a[1], b[1]) + hw,
      });
    }
  }
  const findHitRoadSeg = (poly, bb) => {
    for (let i = 0; i < rSegs.length; i++) {
      const s = rSegs[i];
      if (s.maxX < bb.minX || s.minX > bb.maxX || s.maxZ < bb.minZ || s.minZ > bb.maxZ) continue;
      const steps = Math.max(3, Math.ceil(s.len / 2.5));
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const x = s.ax + (s.bx - s.ax) * t, z = s.az + (s.bz - s.az) * t;
        if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
        if (ptInPolyXZ(x, z, poly) && distPtPolyEdgesXZ(x, z, poly) > 1.1) return s;
      }
    }
    return null;
  };
  const out = [];
  for (const b of rawBldgs) {
    if (!b || !Array.isArray(b.polyPts) || b.polyPts.length < 3) { out.push(b); continue; }
    const oid = String(b.osmId || '');
    const isRealOsm = oid.startsWith('way/') || oid.startsWith('relation/');
    if (isRealOsm || b.isGate || /门|拱|牌坊|门楼|连廊|天桥/.test(b.name || '')) {
      out.push(b);
      continue;
    }
    const bb0 = polyBBox(b.polyPts);
    if (!findHitRoadSeg(b.polyPts, bb0)) {
      out.push(b);
      continue;
    }
    let pieces = [b.polyPts];
    for (let pass = 0; pass < 8; pass++) {
      const nextPieces = [];
      let anySplit = false;
      for (const poly of pieces) {
        const bb = polyBBox(poly);
        const s = findHitRoadSeg(poly, bb);
        if (!s) { nextPieces.push(poly); continue; }
        anySplit = true;
        const nx = -s.uz, nz = s.ux;
        const d0 = s.ax * nx + s.az * nz;
        const pL = clipPolyHalfPlaneXZ(poly, nx, nz, d0 + s.hw, true);
        const pR = clipPolyHalfPlaneXZ(poly, nx, nz, d0 - s.hw, false);
        for (const cand of [pL, pR]) {
          if (cand.length < 3) continue;
          const area = Math.abs(signedAreaXZ(cand));
          const cbb = polyBBox(cand);
          if (area >= 100 && Math.min(cbb.maxX - cbb.minX, cbb.maxZ - cbb.minZ) >= 7.5) {
            nextPieces.push(cand);
          }
        }
      }
      pieces = nextPieces;
      if (!anySplit || !pieces.length) break;
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const poly = ensurePositiveAreaXZ(pieces[pi]);
      const pbb = polyBBox(poly);
      out.push({
        ...b,
        id: pieces.length === 1 ? b.id : `${b.id}_c${pi}`,
        origId: b.id,
        polyPts: poly,
        holes: null,
        minX: pbb.minX, maxX: pbb.maxX, minZ: pbb.minZ, maxZ: pbb.maxZ,
        area: +Math.abs(signedAreaXZ(poly)).toFixed(1),
      });
    }
  }
  return out;
}

function splitWallAndRoof(geo, wallB, roofB) {
  if (!geo) return;
  const ng = geo.index ? geo.toNonIndexed() : geo;
  if (!ng.getAttribute('normal')) ng.computeVertexNormals();
  const pos = ng.getAttribute('position');
  const norm = ng.getAttribute('normal');
  const uv = ng.getAttribute('uv');
  const count = pos.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const ny = (norm.getY(i) + norm.getY(i + 1) + norm.getY(i + 2)) / 3;
    if (ny < -0.65) continue;
    const tgt = ny > 0.65 ? roofB : wallB;
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      tgt.pos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      tgt.norm.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
      if (uv) tgt.uv.push(uv.getX(idx), uv.getY(idx));
      else tgt.uv.push(pos.getX(idx) * 0.08, pos.getZ(idx) * 0.08);
    }
  }
  if (ng !== geo) ng.dispose();
  geo.dispose();
}

function makeBucketGeo(b) {
  if (!b.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

function polyBBox(pts) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

function ptInPolyXZ(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function distSqPtSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return (px - ax) ** 2 + (pz - az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const qx = ax + dx * t, qz = az + dz * t;
  return (px - qx) ** 2 + (pz - qz) ** 2;
}

function segIntersectXZ(a, b, c, d) {
  const rX = b[0] - a[0], rZ = b[1] - a[1];
  const sX = d[0] - c[0], sZ = d[1] - c[1];
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-8) return null;
  const qpX = c[0] - a[0], qpZ = c[1] - a[1];
  const t = (qpX * sZ - qpZ * sX) / denom;
  const u = (qpX * rZ - qpZ * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return [a[0] + t * rX, a[1] + t * rZ, t];
  }
  return null;
}

function buildSpatialSegIndex(polylines, getHalfW, cellSize = 25) {
  const cells = new Map();
  for (let pIdx = 0; pIdx < polylines.length; pIdx++) {
    const pl = polylines[pIdx];
    const pts = pl.pts || [];
    const hw = getHalfW(pl);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const rec = { pIdx, x0, z0, x1, z1, hw };
      const c0x = Math.floor((Math.min(x0, x1) - hw - 8) / cellSize);
      const c1x = Math.floor((Math.max(x0, x1) + hw + 8) / cellSize);
      const c0z = Math.floor((Math.min(z0, z1) - hw - 8) / cellSize);
      const c1z = Math.floor((Math.max(z0, z1) + hw + 8) / cellSize);
      for (let cx = c0x; cx <= c1x; cx++) {
        for (let cz = c0z; cz <= c1z; cz++) {
          const k = `${cx},${cz}`;
          let arr = cells.get(k);
          if (!arr) { arr = []; cells.set(k, arr); }
          arr.push(rec);
        }
      }
    }
  }
  return {
    nearAny(x, z, extraPad = 0, ignorePIdx = -1) {
      const arr = cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`);
      if (!arr) return false;
      const isSet = ignorePIdx instanceof Set;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (isSet ? ignorePIdx.has(s.pIdx) : (s.pIdx === ignorePIdx)) continue;
        const r = s.hw + extraPad;
        if (distSqPtSeg(x, z, s.x0, s.z0, s.x1, s.z1) < r * r) return true;
      }
      return false;
    },
    // R3-A：忽略「一整组」道路下标（Set，例如路网链 ch.roadIdxSet）；nearAny 的标量 ignorePIdx 对 Set 永远不命中，
    //       会把链自身路缘点 (hw+0.13m) 当成落在「别的路」禁区内 -> 路缘被误砍只剩人行道（0.26m 裸缝）。
    nearAnyExceptSet(x, z, extraPad = 0, ignoreSet = null) {
      const arr = cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`);
      if (!arr) return false;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (ignoreSet && ignoreSet.has(s.pIdx)) continue;
        const r = s.hw + extraPad;
        if (distSqPtSeg(x, z, s.x0, s.z0, s.x1, s.z1) < r * r) return true;
      }
      return false;
    },
  };
}

function buildCampusWallGeos(boundaryPts, yBot, wallH = 2.1, wallT = 0.44, openings = []) {
  const geos = [];
  if (!Array.isArray(boundaryPts) || boundaryPts.length < 3) return geos;
  const pushSeg = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1.0) return;
    const g = new THREE.BoxGeometry(len, wallH, wallT);
    g.rotateY(-Math.atan2(dz, dx));
    g.translate((ax + bx) * 0.5, yBot + wallH * 0.5, (az + bz) * 0.5);
    geos.push(g);
  };
  for (let i = 0; i < boundaryPts.length; i++) {
    const a = boundaryPts[i];
    const b = boundaryPts[(i + 1) % boundaryPts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.6) continue;
    const ux = dx / len, uz = dz / len;
    const cuts = [];
    for (const op of openings) {
      const t = (op.x - a[0]) * ux + (op.z - a[1]) * uz;
      if (t < -op.halfGap - 2 || t > len + op.halfGap + 2) continue;
      const px = a[0] + ux * t, pz = a[1] + uz * t;
      if (Math.hypot(op.x - px, op.z - pz) <= (op.distTol || 10.0)) {
        cuts.push([Math.max(0, t - op.halfGap), Math.min(len, t + op.halfGap)]);
      }
    }
    if (!cuts.length) { pushSeg(a[0], a[1], b[0], b[1]); continue; }
    cuts.sort((u, v) => u[0] - v[0]);
    let cur = 0;
    for (const [c0, c1] of cuts) {
      if (c0 > cur + 1.0) pushSeg(a[0] + ux * cur, a[1] + uz * cur, a[0] + ux * c0, a[1] + uz * c0);
      cur = Math.max(cur, c1);
    }
    if (len > cur + 1.0) pushSeg(a[0] + ux * cur, a[1] + uz * cur, b[0], b[1]);
  }
  return geos;
}

function appendStoneBridgeGeos(deckGeos, parapetGeos, x0, z0, x1, z1, width, roadY, deckY) {
  const dx = x1 - x0, dz = z1 - z0;
  const span = Math.hypot(dx, dz);
  if (span < 3.0) return;
  const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
  const ang = -Math.atan2(dz, dx);
  const ux = dx / span, uz = dz / span;
  const nx = -uz, nz = ux;
  const deckL = span + 1.6;
  const deckW = width + 0.80;
  const deckT = 0.22;

  const deck = new THREE.BoxGeometry(deckL, deckT, deckW);
  deck.rotateY(ang);
  deck.translate(cx, deckY - deckT * 0.5, cz);
  deckGeos.push(deck);

  const rampL = 2.0;
  const rampDrop = Math.max(0.05, deckY - roadY);
  const rampSlope = Math.atan2(rampDrop, rampL);
  for (const endSign of [-1, 1]) {
    const rDist = deckL * 0.5 + rampL * 0.48;
    const rx = cx + ux * endSign * rDist;
    const rz = cz + uz * endSign * rDist;
    const rg = new THREE.BoxGeometry(rampL, 0.14, width + 0.30);
    rg.rotateZ(-endSign * rampSlope);
    rg.rotateY(ang);
    rg.translate(rx, (deckY + roadY) * 0.5 - 0.05, rz);
    deckGeos.push(rg);
  }

  // 护栏严格收于真实过水区间 span 内，绝不超伸上干地人行道！
  const railL = Math.max(2.0, span + 0.4);
  const halfRailW = deckW * 0.5 - 0.18;
  const railH = 0.82;
  const postCount = Math.max(3, Math.round(railL / 2.6) + 1);
  for (const side of [-1, 1]) {
    const ox = nx * side * halfRailW;
    const oz = nz * side * halfRailW;
    const baseCurb = new THREE.BoxGeometry(railL, 0.20, 0.28);
    baseCurb.rotateY(ang);
    baseCurb.translate(cx + ox, deckY + 0.10, cz + oz);
    parapetGeos.push(baseCurb);
    const topRail = new THREE.BoxGeometry(railL, 0.12, 0.24);
    topRail.rotateY(ang);
    topRail.translate(cx + ox, deckY + railH, cz + oz);
    parapetGeos.push(topRail);
    const midPanel = new THREE.BoxGeometry(railL - 0.2, 0.38, 0.12);
    midPanel.rotateY(ang);
    midPanel.translate(cx + ox, deckY + 0.44, cz + oz);
    parapetGeos.push(midPanel);
    for (let k = 0; k < postCount; k++) {
      const f = postCount > 1 ? (k / (postCount - 1) - 0.5) : 0;
      const isEnd = k === 0 || k === postCount - 1;
      const px = cx + ox + ux * (f * railL);
      const pz = cz + oz + uz * (f * railL);
      const pw = isEnd ? 0.34 : 0.22;
      const ph = isEnd ? railH + 0.22 : railH + 0.12;
      const pg = new THREE.BoxGeometry(pw, ph, pw);
      pg.rotateY(ang);
      pg.translate(px, deckY + ph * 0.5, pz);
      parapetGeos.push(pg);
    }
  }
}

function buildWhiteboxGateArchGeos(b, baseY) {
  const w = Math.max(8, b.maxX - b.minX);
  const d = Math.max(2.6, b.maxZ - b.minZ);
  const cx = (b.minX + b.maxX) * 0.5;
  const cz = (b.minZ + b.maxZ) * 0.5;
  const h = Math.max(7.2, Number(b.height) || 8.2);
  const isEW = w >= d;
  const span = isEW ? w : d;
  const thick = Math.min(4.0, isEW ? d : w);
  const geos = [];
  const pushPart = (lx, ly, lz, pw, ph, pd) => {
    const g = new THREE.BoxGeometry(pw, ph, pd);
    if (!isEW) g.rotateY(Math.PI * 0.5);
    g.translate(isEW ? cx + lx : cx + lz, baseY + ly, isEW ? cz + lz : cz - lx);
    geos.push(g);
  };
  const mainOpenW = span * 0.36;
  const sideOpenW = span * 0.16;
  const pierT = Math.max(0.9, (span - mainOpenW - sideOpenW * 2) / 4);
  const xInner = mainOpenW * 0.5 + pierT * 0.5;
  const xOuter = mainOpenW * 0.5 + pierT + sideOpenW + pierT * 0.5;
  const sideH = h * 0.74;
  pushPart(-xInner, h * 0.5, 0, pierT, h, thick);
  pushPart(xInner, h * 0.5, 0, pierT, h, thick);
  pushPart(-xOuter, sideH * 0.5, 0, pierT, sideH, thick * 0.9);
  pushPart(xOuter, sideH * 0.5, 0, pierT, sideH, thick * 0.9);
  pushPart(0, h * 0.83, 0, mainOpenW + pierT * 2, h * 0.34, thick * 1.06);
  pushPart(-(xInner + xOuter) * 0.5, sideH * 0.85, 0, sideOpenW + pierT, sideH * 0.30, thick * 0.94);
  pushPart((xInner + xOuter) * 0.5, sideH * 0.85, 0, sideOpenW + pierT, sideH * 0.30, thick * 0.94);
  return geos;
}

function hash01(a, b) {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

// ========================
// 2. 主构建入口
// ========================
export function buildCampusBaseWorld({
  config,
  plan,
  satFoliage = null,
  blockLawns = null,
  outsideContext = null,
  mountRegisteredZones = null,
  perimeterSpec = null,
  options = {},
}) {
  const {
    MAP_ID,
    MAP_NAME,
    MAP_BOUNDS,
    MAP_MINIMAP_BOUNDS,
    DEFAULT_SPAWN,
    MAP_TELEPORTS,
    getZoneName,
  } = config;
  const prefix = MAP_ID.split(/[_-]+/).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join('');

  const root = new THREE.Group();
  root.name = `MapRoot_${prefix}`;
  const colliders = [];
  const addCollider = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });

  // 严格非共面高程阶梯（全校所有相邻可能重叠水平层间隔 >= 20mm，彻底杜绝 Z-fighting）
  const Y_OUTSIDE     = -0.180;
  const Y_OUT_WATER   = -0.120;
  const Y_OUT_ROAD    = -0.066;
  const Y_ENCLAVE     = -0.024;
  const Y_GROUND      =  0.000;
  const Y_LAWN        =  0.035;
  const Y_WATER_BED   =  0.060;
  const Y_APRON       =  0.062; // 仅绕建筑，与水底互斥
  const Y_WATER       =  0.086;
  const Y_LAWN_CURB   =  0.108;
  const Y_ISLAND      =  0.130;
  const Y_BANK_TOP    =  0.152;
  const Y_FOOTWAY     =  0.174;
  const Y_FOOT_CURB   =  0.194;
  const Y_ASPHALT     =  0.214;
  const Y_ROAD_MARK   =  0.233;
  const Y_PITCH       =  0.254;
  const Y_TRACK       =  0.278;
  const Y_SIDEWALK    =  0.300;
  const Y_COURT       =  0.322;
  const Y_COURT_GREEN =  0.344;
  const Y_COURT_BLUE  =  0.366;
  const Y_ROAD_CURB   =  0.386;
  const Y_BRIDGE      =  0.420;
  const Y_BLDG_ROOF_BASE = 0.310;

  resetCampusCarRegistry();
  resetCampusBikeRegistry();

  const mats = createCampusBaseMaterials({
    paletteOverrides: options.paletteOverrides || plan.meta?.paletteOverrides || null,
    wallColor: options.wallColor || 0x7c8086,
  });

  const roadScaleCfg = options.roadScale || plan.meta?.roadScale || {};
  const getSidewalkSpec = createCampusRoadScale(roadScaleCfg);
  const sidewalkAvenueNames = new Set([
    ...(roadScaleCfg.flagshipNames || []),
    ...(roadScaleCfg.secondaryNames || []),
  ]);

  // 校内全部红线多边形（主校区 + 飞地）
  const campusPolys = [];
  if (Array.isArray(plan.campusBoundary) && plan.campusBoundary.length >= 3) {
    campusPolys.push(plan.campusBoundary);
  }
  for (const enc of (plan.campusEnclaves || [])) {
    if (Array.isArray(enc?.polyPts) && enc.polyPts.length >= 3) campusPolys.push(enc.polyPts);
  }
  const campusPolyBBoxes = campusPolys.map(polyBBox);
  const isInsideAnyCampus = (x, z) => {
    for (let i = 0; i < campusPolys.length; i++) {
      const bb = campusPolyBBoxes[i];
      if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
      if (ptInPolyXZ(x, z, campusPolys[i])) return true;
    }
    return false;
  };

  // ========================
  // A. 紧凑矩形校外极简灰模底盘（零绿地、零树、零远山环）
  // ========================
  const outGroup = new THREE.Group();
  outGroup.name = `${prefix}_OutsideUrbanContext`;
  outGroup.userData.noBuildingFade = true;
  root.add(outGroup);

  const cx = (MAP_BOUNDS.minX + MAP_BOUNDS.maxX) * 0.5;
  const cz = (MAP_BOUNDS.minZ + MAP_BOUNDS.maxZ) * 0.5;
  const spanW = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
  const spanD = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
  const slabT = 0.60;
  const outerGeo = new THREE.BoxGeometry(spanW, slabT, spanD);
  const outerBase = new THREE.Mesh(outerGeo, mats.outsideGround);
  outerBase.name = `${prefix}_OutsideContextGround`;
  outerBase.position.set(cx, Y_OUTSIDE - slabT * 0.5, cz);
  outerBase.receiveShadow = true;
  outerBase.castShadow = false;
  outerBase.userData.noBuildingFade = true;
  outGroup.add(outerBase);

  // Phase B 全站第一遍完整外围兜底：若该校尚未配置专属 perimeterSpec，自动按真实经纬度与道路/水系几何合成区域化围墙/次级门/人行道/街景！
  const effectivePerimeterSpec = perimeterSpec || (
    options.noAutoPerimeter !== true
      ? synthesizePass1PerimeterSpec({ plan, outsideContext, config })
      : null
  );

  // 统一沙盘矩形裁切器（供校外湖海与校内跨界河渠复用，彻底杜绝河道悬空飘出沙盘外！）
  const clipPolyToMapBounds = (poly, inset = 0) => {
    if (!MAP_BOUNDS || !Array.isArray(poly) || poly.length < 3) return poly;
    let p = clipPolyHalfPlaneXZ(poly, 1, 0, MAP_BOUNDS.minX + inset, true);
    if (p.length >= 3) p = clipPolyHalfPlaneXZ(p, 1, 0, MAP_BOUNDS.maxX - inset, false);
    if (p.length >= 3) p = clipPolyHalfPlaneXZ(p, 0, 1, MAP_BOUNDS.minZ + inset, true);
    if (p.length >= 3) p = clipPolyHalfPlaneXZ(p, 0, 1, MAP_BOUNDS.maxZ - inset, false);
    return p;
  };
  const clipPolylineToMapBounds = (pts, inset = 0) => {
    if (!MAP_BOUNDS || !Array.isArray(pts) || pts.length < 2) return pts;
    const minX = MAP_BOUNDS.minX + inset, maxX = MAP_BOUNDS.maxX - inset;
    const minZ = MAP_BOUNDS.minZ + inset, maxZ = MAP_BOUNDS.maxZ - inset;
    const clipSeg = (x0, z0, x1, z1) => {
      let t0 = 0, t1 = 1;
      const dx = x1 - x0, dz = z1 - z0;
      const tests = [[-dx, x0 - minX], [dx, maxX - x0], [-dz, z0 - minZ], [dz, maxZ - z0]];
      for (const [p, q] of tests) {
        if (Math.abs(p) < 1e-9) { if (q < 0) return null; }
        else {
          const r = q / p;
          if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
          else { if (r < t0) return null; if (r < t1) t1 = r; }
        }
      }
      return [[x0 + t0 * dx, z0 + t0 * dz], [x0 + t1 * dx, z0 + t1 * dz]];
    };
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = clipSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (!seg) continue;
      if (!out.length || Math.hypot(out[out.length - 1][0] - seg[0][0], out[out.length - 1][1] - seg[0][1]) > 0.2) {
        out.push(seg[0]);
      }
      out.push(seg[1]);
    }
    return out;
  };

  let outBldgCount = 0;
  if (outsideContext) {
    // 校外紧邻水系（仅保留大尺度标志湖海/主河道作地理辨识，严格裁齐沙盘边界防悬空飘出，剔除 <3500m² 零散水洼碎块与 <8m 校外细沟，零校外绿地）
    const owGeos = [];
    for (const w of (outsideContext.waters || [])) {
      if (!Array.isArray(w?.p) || w.p.length < 3) continue;
      const clippedW = clipPolyToMapBounds(w.p);
      if (!Array.isArray(clippedW) || clippedW.length < 3) continue;
      if (Math.abs(signedAreaXZ(clippedW)) < 3500) continue;
      const g = buildFlatPolySlabGeo(clippedW, w.o || null, Y_OUT_WATER, null);
      if (g) owGeos.push(g);
    }
    const keptOutWaterways = (outsideContext.waterways || []).filter((w) => (Number(w?.w) || 6.0) >= 8.0);
    appendSimpleRibbons(owGeos, keptOutWaterways, (w) => w.w || 8.0, Y_OUT_WATER, 6, MAP_BOUNDS);
    addMergedLayer(outGroup, `${prefix}_OutsideWater`, owGeos, mats.outsideWater, {
      isWater: true, receiveShadow: false, noBuildingFade: true,
    });

    // 校外紧邻城市道路（统一走边界主干净化滤网：仅保留紧贴校墙/校门的城市边界干道，彻底剔除远景灰影区的散碎小巷与断头支路！）
    const useStreetscapeRoads = !!(effectivePerimeterSpec && effectivePerimeterSpec.streetscape !== false);
    const allGatesForRoadClean = [
      ...(plan.gates || []),
      ...((effectivePerimeterSpec && Array.isArray(effectivePerimeterSpec.secondaryGates)) ? effectivePerimeterSpec.secondaryGates : []),
    ];
    const cleanedOutRoads = cleanOutsideRoadsForStreetscape(outsideContext.roads || [], MAP_BOUNDS, plan.roads || [], allGatesForRoadClean, campusPolys);
    outsideContext._cleanedRoads = cleanedOutRoads;
    const orGeos = [];
    appendSimpleRibbons(orGeos, cleanedOutRoads, (r) => r.w || 9.0, Y_OUT_ROAD, useStreetscapeRoads ? 10 : 6, MAP_BOUNDS);
    addMergedLayer(outGroup, `${prefix}_OutsideRoads`, orGeos, useStreetscapeRoads ? CAMPUS_ASPHALT_MAT : mats.outsideRoad, {
      receiveShadow: useStreetscapeRoads, noBuildingFade: true,
    });

    // 校外极简灰模建筑（自动剔除覆盖在市政车行道或校内运动场跑道上的异常大块，castShadow=false，法线拆墙/顶，剔除底面）
    const baseKeptOutBuildings = filterOutsideBuildingsAgainstRoads(
      outsideContext.buildings || [],
      cleanedOutRoads,
      [...(plan.sportsFields || []), ...(plan.stadiumSpecs || [])],
    );
    // Phase A 360° 校外 OSM 空白街区闭环补全（严避水体/海洋/道路/校界/飞地/既有外楼，0 新增 DrawCall）
    const synthOuterBlocks = effectivePerimeterSpec?.skipOuterVoidClosure === true
      ? []
      : synthesizeMissingOuterBlocks({
          plan,
          outsideContext,
          mapBounds: MAP_BOUNDS,
          cleanedOutRoads,
          keptOutBuildings: baseKeptOutBuildings,
          campusPolys,
        });
    const keptOutBuildings = synthOuterBlocks.length
      ? [...baseKeptOutBuildings, ...synthOuterBlocks]
      : baseKeptOutBuildings;
    outsideContext._keptBuildings = keptOutBuildings;
    const nearW = { pos: [], norm: [], uv: [] }, nearR = { pos: [], norm: [], uv: [] };
    const farW = { pos: [], norm: [], uv: [] }, farR = { pos: [], norm: [], uv: [] };
    for (const b of keptOutBuildings) {
      if (!Array.isArray(b.p) || b.p.length < 3) continue;
      const bbb = polyBBox(b.p);
      const bw = bbb.maxX - bbb.minX, bd = bbb.maxZ - bbb.minZ;
      if (bw * bd < 90 || Math.min(bw, bd) < 5.5) continue;
      const h = Math.max(4.0, Math.min(120, Number(b.h) || 16.0));
      const g = buildFlatPolySlabGeo(b.p, b.o || null, Y_OUTSIDE + h, Y_OUTSIDE);
      if (!g) continue;
      if (b.t === 1) splitWallAndRoof(g, farW, farR);
      else splitWallAndRoof(g, nearW, nearR);
      outBldgCount++;
    }
    const addOutMesh = (name, bucket, mat) => {
      const geo = makeBucketGeo(bucket);
      if (!geo) return;
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noBuildingFade = true;
      outGroup.add(m);
    };
    addOutMesh(`${prefix}_OutsideGrayNearWalls`, nearW, mats.outsideWallNear);
    addOutMesh(`${prefix}_OutsideGrayNearRoofs`, nearR, mats.outsideRoofNear);
    addOutMesh(`${prefix}_OutsideGrayFarWalls`, farW, mats.outsideWallFar);
    addOutMesh(`${prefix}_OutsideGrayFarRoofs`, farR, mats.outsideRoofFar);
  }

  // ========================
  // B. 校内环境基座组
  // ========================
  const envGroup = new THREE.Group();
  envGroup.name = `${prefix}_Stage3A_Surroundings`;
  root.add(envGroup);

  if (Array.isArray(plan.campusBoundary) && plan.campusBoundary.length >= 3) {
    const cg = buildFlatPolySlabGeo(plan.campusBoundary, null, Y_GROUND, Y_OUTSIDE);
    if (cg) {
      applyWorldPlanarUVTile(cg, 4.0);
      const m = new THREE.Mesh(cg, mats.campusGround);
      m.name = `${prefix}_CampusBasePlate`;
      m.receiveShadow = true;
      m.userData.noBuildingFade = true;
      envGroup.add(m);
    }
  }
  const encGeos = [];
  for (const enc of (plan.campusEnclaves || [])) {
    const g = buildFlatPolySlabGeo(enc.polyPts, null, Y_ENCLAVE, Y_OUTSIDE);
    if (g) {
      applyWorldPlanarUVTile(g, 4.0);
      encGeos.push(g);
    }
  }
  addMergedLayer(envGroup, `${prefix}_CampusEnclavePlates`, encGeos, mats.enclaveGround, { noBuildingFade: true });

  // 平滑路网（3 阶清华道路光顺，端点锚定不变）与步径
  const smoothRoadPts = (raw) => {
    let pts = simplifyPolylineDP(raw, 0.45);
    if (pts.length >= 3) {
      pts = smoothOpenPolyline(pts, 0.25, 2.0, 0.9990, 14.0);
      pts = smoothOpenPolyline(pts, 0.25, 1.5, 0.9992, 9.0);
      pts = smoothOpenPolyline(pts, 0.22, 1.2, 0.9994, 5.5);
    }
    return pts;
  };
  const rawSmoothRoads = (plan.roads || [])
    .filter((r) => Array.isArray(r.pts) && r.pts.length >= 2)
    .map((r) => ({ ...r, pts: smoothRoadPts(r.pts) }));
  const smoothPaths = (plan.paths || [])
    .filter((p) => Array.isArray(p.pts) && p.pts.length >= 2)
    .map((p) => ({ ...p, pts: simplifyPolylineDP(p.pts, 0.35) }));
  const preExcludedIds = new Set(plan.whiteboxExcludeIds || []);
  const preWalkthroughGateIds = new Set(plan.walkthroughGateIds || []);
  // 自动清理旧版稀疏 OSM 手工占位白模（spec_extra）压盖真实校内车行道的穿模
  const rawCleanBuildings = cleanSpecExtraBuildingsAgainstRoads(plan.buildings || [], rawSmoothRoads);
  // 全局几何防重合自愈：车行道避让实心建筑 → 运动场/球场尺寸归一化与防穿楼/防互叠 → 清除误穿田径场的伪跑道道路
  const roadBldgClean = sanitizeCampusRoadsAgainstBuildings(rawSmoothRoads, rawCleanBuildings, {
    walkthroughGateIds: preWalkthroughGateIds,
    excludedIds: preExcludedIds,
  });
  const sportsSanitized = sanitizeCampusSportsLayout(plan, rawCleanBuildings, roadBldgClean.roads, {
    excludedIds: preExcludedIds,
  });
  const roadStadiumClean = sanitizeCampusRoadsAgainstStadiums(roadBldgClean.roads, sportsSanitized.stadiumSpecs);
  const smoothRoads = roadStadiumClean.roads;
  // 全校道路走廊净空索引（供步径 0.00mm 齐口防伸入车道、L1 建筑/门廊自动退让与街具净空校验统一复用）
  const roadClearance = createRoadClearanceIndex(smoothRoads);
  const suppressedStadiumBldgIds = sportsSanitized.suppressedStadiumBldgIds;
  const cleanPlanBuildings = suppressedStadiumBldgIds.size > 0
    ? rawCleanBuildings.filter((b) => !suppressedStadiumBldgIds.has(b.id) && !(b.origId && suppressedStadiumBldgIds.has(b.origId)))
    : rawCleanBuildings;
  const sanitizedStadiumSpecs = sportsSanitized.stadiumSpecs;
  const sanitizedCourtSpecs = sportsSanitized.courtSpecs;
  const sanitizedRawSportsFields = sportsSanitized.rawSportsFields;

  // 围墙自动开口（所有校门 + 所有穿过/抵近红线的校内外车行道/步径/河道，斜交按 1/sinθ 扩宽防穿墙）
  const wallOpenings = (plan.gates || []).map((g) => ({
    x: g.x, z: g.z, halfGap: g.halfGap || 11.0, distTol: 14.0,
  }));
  const collectCrossings = (poly, lines, getHalfW, getPts = (ln) => ln.pts) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const wdx = b[0] - a[0], wdz = b[1] - a[1];
      const wLen = Math.hypot(wdx, wdz) || 1;
      const wux = wdx / wLen, wuz = wdz / wLen;
      for (const ln of lines) {
        const pts = getPts(ln) || [];
        if (pts.length < 2) continue;
        const hw = getHalfW(ln);
        for (let k = 0; k < pts.length - 1; k++) {
          const p0 = pts[k], p1 = pts[k + 1];
          const rdx = p1[0] - p0[0], rdz = p1[1] - p0[1];
          const rLen = Math.hypot(rdx, rdz) || 1;
          const hit = segIntersectXZ(a, b, p0, p1);
          if (hit) {
            const sinTh = Math.max(0.28, Math.abs(wux * (rdz / rLen) - wuz * (rdx / rLen)));
            const halfGap = Math.min(30.0, (hw + 2.2) / sinTh);
            wallOpenings.push({ x: hit[0], z: hit[1], halfGap, distTol: Math.max(4.0, hw * 0.6) });
          } else if (k === 0 || k === pts.length - 2) {
            const ep = k === 0 ? p0 : p1;
            const t = Math.max(0, Math.min(wLen, (ep[0] - a[0]) * wux + (ep[1] - a[1]) * wuz));
            const px = a[0] + wux * t, pz = a[1] + wuz * t;
            const dWall = Math.hypot(ep[0] - px, ep[1] - pz);
            if (dWall <= Math.max(4.2, hw * 0.45)) {
              const sinTh = Math.max(0.32, Math.abs(wux * (rdz / rLen) - wuz * (rdx / rLen)));
              wallOpenings.push({ x: px, z: pz, halfGap: Math.min(28.0, (hw + 2.0) / sinTh), distTol: Math.max(4.5, hw * 0.6) });
            }
          }
        }
      }
    }
  };
  for (const poly of campusPolys) {
    collectCrossings(poly, smoothRoads, (r) => (r.width || 7.0) * 0.5 + 1.0);
    if (outsideContext?.roads?.length) {
      collectCrossings(poly, outsideContext.roads, (r) => (r.w || 8.0) * 0.5 + 0.8, (r) => r.p);
    }
    collectCrossings(poly, smoothPaths, (p) => (p.halfW || 1.3) + 0.6);
    collectCrossings(poly, plan.waterways || [], (w) => (w.width || 6.0) * 0.5 + 0.8);
  }
  if (effectivePerimeterSpec && Array.isArray(effectivePerimeterSpec.secondaryGates)) {
    for (const sg of effectivePerimeterSpec.secondaryGates) {
      if (!sg || !Number.isFinite(sg.x) || !Number.isFinite(sg.z)) continue;
      const hasSide = sg.hasSidePortals !== false;
      const hasGuard = sg.guardhouse !== false;
      const sidePad = hasSide ? (hasGuard ? 8.4 : 5.6) : (hasGuard ? 4.4 : 1.6);
      wallOpenings.push({
        x: sg.x,
        z: sg.z,
        halfGap: Math.max(11.0, (Number(sg.clearHalfW) || 6.5) + (Number(sg.pierW) || 1.6) + sidePad),
        distTol: 16.0,
      });
    }
  }
  let perimResult = null;
  if (effectivePerimeterSpec) {
    const allOpenings = Array.isArray(effectivePerimeterSpec.extraOpenings) && effectivePerimeterSpec.extraOpenings.length
      ? [...wallOpenings, ...effectivePerimeterSpec.extraOpenings]
      : wallOpenings;
    const allSportsAreas = [...sanitizedRawSportsFields, ...sanitizedStadiumSpecs];
    perimResult = buildCampusPerimeterKit({
      parent: envGroup,
      prefix,
      boundaryPts: plan.campusBoundary,
      enclaves: plan.campusEnclaves || [],
      wallOpenings: allOpenings,
      yGround: Y_GROUND,
      yEnclave: Y_ENCLAVE,
      perimeterSpec: effectivePerimeterSpec,
      collisionContext: {
        campusBuildings: cleanPlanBuildings,
        outsideBuildings: outsideContext?._keptBuildings || outsideContext?.buildings || [],
        planRoads: smoothRoads,
        outRoads: outsideContext?._cleanedRoads || outsideContext?.roads || [],
        sportsAreas: allSportsAreas,
        waters: [...(plan.waterBodies || []), ...(outsideContext?.waters || [])],
        waterways: [...(plan.waterways || []), ...(outsideContext?.waterways || [])],
      },
      addCollider,
    });
    if (effectivePerimeterSpec.streetscape !== false) {
      const allGatesForStreet = [
        ...(plan.gates || []),
        ...((Array.isArray(effectivePerimeterSpec.secondaryGates)) ? effectivePerimeterSpec.secondaryGates : []),
      ];
      buildCampusStreetscapeKit({
        parent: envGroup,
        prefix,
        boundaryPts: plan.campusBoundary,
        enclaves: plan.campusEnclaves || [],
        gates: allGatesForStreet,
        planRoads: smoothRoads,
        planWaterBodies: plan.waterBodies || [],
        planWaterways: plan.waterways || [],
        campusBuildings: cleanPlanBuildings,
        sportsAreas: allSportsAreas,
        arcadeEdgeIdxs: perimResult?.arcadeEdgeIdxs || null,
        wallOpenings: allOpenings,
        outsideContext,
        mapBounds: MAP_BOUNDS,
        streetscapeSpec: typeof effectivePerimeterSpec.streetscape === 'object' ? effectivePerimeterSpec.streetscape : null,
        season: options.season || 'spring',
        addCollider,
      });
    }
  } else {
    const wallGeos = [];
    if (Array.isArray(plan.campusBoundary) && plan.campusBoundary.length >= 3) {
      wallGeos.push(...buildCampusWallGeos(plan.campusBoundary, Y_GROUND, 2.0, 0.42, wallOpenings));
    }
    for (const enc of (plan.campusEnclaves || [])) {
      if (enc.walled === false) continue;
      wallGeos.push(...buildCampusWallGeos(enc.polyPts, Y_ENCLAVE, 2.0, 0.42, wallOpenings));
    }
    addMergedLayer(envGroup, `${prefix}_CampusBoundaryWall`, wallGeos, mats.campusWall, {
      castShadow: true, noBuildingFade: true,
    });
  }

  // 预计算水体记录（严格裁齐 MAP_BOUNDS，彻底杜绝如成都理工东风渠等 32 校跨界河渠悬空飘出沙盘外！）
  const waterRecords = (plan.waterBodies || [])
    .filter((wb) => Array.isArray(wb.shorePts) && wb.shorePts.length >= 3)
    .map((wb) => {
      const smoothed = ensurePositiveAreaXZ(smoothClosedPoly(wb.shorePts, 0.18, 3.0));
      const clipped = clipPolyToMapBounds(smoothed, 1.2);
      if (!Array.isArray(clipped) || clipped.length < 3 || Math.abs(signedAreaXZ(clipped)) < 4.0) return null;
      const shore = ensurePositiveAreaXZ(clipped);
      const islands = (wb.islands || [])
        .filter((isl) => isl.length >= 3)
        .map((isl) => clipPolyToMapBounds(ensurePositiveAreaXZ(smoothClosedPoly(isl, 0.18, 2.8)), 1.5))
        .filter((isl) => Array.isArray(isl) && isl.length >= 3 && Math.abs(signedAreaXZ(isl)) >= 2.0)
        .map(ensurePositiveAreaXZ);
      return { ...wb, shore, islands, bbox: polyBBox(shore), islandBBoxes: islands.map(polyBBox) };
    })
    .filter(Boolean);

  const isInWaterBody = (x, z, pad = 0) => {
    for (let i = 0; i < waterRecords.length; i++) {
      const w = waterRecords[i];
      if (x < w.bbox.minX - pad || x > w.bbox.maxX + pad || z < w.bbox.minZ - pad || z > w.bbox.maxZ + pad) continue;
      if (!ptInPolyXZ(x, z, w.shore)) continue;
      let onIsl = false;
      for (let j = 0; j < w.islands.length; j++) {
        const ib = w.islandBBoxes[j];
        if (x >= ib.minX && x <= ib.maxX && z >= ib.minZ && z <= ib.maxZ && ptInPolyXZ(x, z, w.islands[j])) {
          onIsl = true; break;
        }
      }
      if (!onIsl) return true;
    }
    return false;
  };

  const roadIndex = buildSpatialSegIndex(smoothRoads, (r) => (r.width || 7.0) * 0.5, 25);
  const pathIndex = buildSpatialSegIndex(smoothPaths, (p) => p.halfW || 1.30, 25);
  const waterwayIndex = buildSpatialSegIndex(plan.waterways || [], (w) => (w.width || 5.5) * 0.5, 25);

  const isWet = (x, z) => isInWaterBody(x, z) || waterwayIndex.nearAny(x, z, 0.2);

  // 自动跨水桥梁检测（仅取真实过水段，绝不超伸上干地）
  const detectBridges = (lines, getW) => {
    const out = [];
    for (const ln of lines) {
      const pts = ln.pts || [];
      const w = getW(ln);
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
        const len = Math.hypot(x1 - x0, z1 - z0);
        if (len < 1.5) continue;
        const steps = Math.max(4, Math.ceil(len / 1.8));
        let inRun = false, sT = 0;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const wet = isWet(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
          if (wet && !inRun) { inRun = true; sT = t; }
          else if ((!wet || k === steps) && inRun) {
            inRun = false;
            const eT = wet ? 1 : t;
            const bx0 = x0 + (x1 - x0) * sT, bz0 = z0 + (z1 - z0) * sT;
            const bx1 = x0 + (x1 - x0) * eT, bz1 = z0 + (z1 - z0) * eT;
            const span = Math.hypot(bx1 - bx0, bz1 - bz0);
            if (span >= 3.2 && span <= 48.0) out.push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1, w });
          }
        }
      }
    }
    return out;
  };
  const autoBridges = (waterRecords.length || (plan.waterways || []).length)
    ? detectBridges(smoothRoads, (r) => r.width || 7.0)
    : [];
  const pathBridges = (waterRecords.length || (plan.waterways || []).length)
    ? detectBridges(smoothPaths, (p) => Math.max(2.6, (p.halfW || 1.3) * 2.0))
    : [];

  // ========================
  // C. 预留草坪渲染入口（延后至 G 道路编译器输出实际人行道背缘后执行，保证 0.00m 平行偏移单一真源！）
  // ========================
  const lawnItemsRaw = Array.isArray(blockLawns?.lawns) ? blockLawns.lawns : (Array.isArray(blockLawns) ? blockLawns : []);
  let lawnSnapStats = null;
  let lawnSanitizeStats = null;
  let finalRegularizedLawns = lawnItemsRaw;
  const resolvedLawnPolys = [];
  const isOnCampusLawn = (x, z) => {
    for (let i = 0; i < resolvedLawnPolys.length; i++) {
      const lw = resolvedLawnPolys[i];
      if (x < lw.bb.minX || x > lw.bb.maxX || z < lw.bb.minZ || z > lw.bb.maxZ) continue;
      if (!ptInPolyXZ(x, z, lw.pts)) continue;
      let inHole = false;
      if (lw.holes) {
        for (let h = 0; h < lw.holes.length; h++) {
          if (ptInPolyXZ(x, z, lw.holes[h])) { inHole = true; break; }
        }
      }
      if (!inHole) return true;
    }
    return false;
  };
  const emitLawnsFromRoadBoundaries = (boundaryEdges = []) => {
    const lawnGeos = [];
    const lawnCurbGeos = [];
    // C1) 双幅路中央绿化隔离带：两条单行幅内侧道牙之间平滑矢量绿带
    const byDg = new Map();
    for (const r of (smoothRoads || [])) {
      if (!r || !r.dualGroup || r.oneway !== 'fwd' || !(r.medianWidth >= 1.8) || !Array.isArray(r.pts) || r.pts.length < 2) continue;
      if (!byDg.has(r.dualGroup)) byDg.set(r.dualGroup, []);
      byDg.get(r.dualGroup).push(r);
    }
    const crossRoads = (smoothRoads || []).filter((r) => !r.dualGroup && Array.isArray(r.pts) && r.pts.length >= 2);
    const lawnBBoxes = lawnItemsRaw.map((lw) => {
      const pts = lw.o || lw.outerPts || [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i][0] < minX) minX = pts[i][0];
        if (pts[i][0] > maxX) maxX = pts[i][0];
        if (pts[i][1] < minZ) minZ = pts[i][1];
        if (pts[i][1] > maxZ) maxZ = pts[i][1];
      }
      return { pts, minX, maxX, minZ, maxZ };
    }).filter((x) => x.pts.length >= 3);
    const ptDistSeg = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    };
    const ptHitsCross = (px, pz, pad) => {
      for (let i = 0; i < crossRoads.length; i++) {
        const cr = crossRoads[i];
        const hw = (cr.width || 6.0) * 0.5 + pad;
        for (let k = 0; k < cr.pts.length - 1; k++) {
          if (ptDistSeg(px, pz, cr.pts[k][0], cr.pts[k][1], cr.pts[k + 1][0], cr.pts[k + 1][1]) < hw) return true;
        }
      }
      return false;
    };
    const ptHitsBldg = (px, pz, pad = 0.5) => {
      for (let i = 0; i < (plan.buildings || []).length; i++) {
        const b = plan.buildings[i];
        if (!b || px < b.minX - pad || px > b.maxX + pad || pz < b.minZ - pad || pz > b.maxZ + pad) continue;
        if (ptInPolyXZ(px, pz, b.polyPts)) return true;
      }
      return false;
    };
    const ptInExistingLawn = (px, pz) => {
      for (let i = 0; i < lawnBBoxes.length; i++) {
        const lb = lawnBBoxes[i];
        if (px < lb.minX || px > lb.maxX || pz < lb.minZ || pz > lb.maxZ) continue;
        if (ptInPolyXZ(px, pz, lb.pts)) return true;
      }
      return false;
    };
    const sampleFrac = (pts, frac) => {
      let tot = 0;
      for (let i = 1; i < pts.length; i++) tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const tgt = tot * Math.max(0, Math.min(1, frac));
      let acc = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (acc + l >= tgt || i === pts.length - 2) {
          const t = l > 1e-6 ? Math.max(0, Math.min(1, (tgt - acc) / l)) : 0;
          return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
        }
        acc += l;
      }
      return pts[0];
    };
    for (const pair of byDg.values()) {
      if (pair.length < 2) continue;
      const a = pair[0], b = pair[1];
      let totA = 0;
      for (let i = 1; i < a.pts.length; i++) totA += Math.hypot(a.pts[i][0] - a.pts[i - 1][0], a.pts[i][1] - a.pts[i - 1][1]);
      const stepN = Math.max(8, Math.min(180, Math.ceil(totA / 2.6)));
      const insetA = (a.width || 7.0) * 0.5 + ROAD_CURB_W + 0.04;
      const insetB = (b.width || 7.0) * 0.5 + ROAD_CURB_W + 0.04;
      let runL = [], runR = [];
      const flushMedian = () => {
        if (runL.length >= 2) {
          const poly = [...runL, ...runR.slice().reverse()];
          if (Math.abs(signedAreaXZ(poly)) >= 4.0) {
            const g = buildFlatPolySlabGeo(poly, null, Y_LAWN, Y_GROUND - 0.02);
            if (g) lawnGeos.push(g);
          }
        }
        runL = [];
        runR = [];
      };
      for (let s = 1; s < stepN; s++) {
        const f = s / stepN;
        const pa = sampleFrac(a.pts, f);
        const pb = sampleFrac(b.pts, 1 - f);
        const vx = pb[0] - pa[0], vz = pb[1] - pa[1];
        const dist = Math.hypot(vx, vz);
        if (dist <= insetA + insetB + 0.9) { flushMedian(); continue; }
        const ux = vx / dist, uz = vz / dist;
        const qA = [pa[0] + ux * insetA, pa[1] + uz * insetA];
        const qB = [pb[0] - ux * insetB, pb[1] - uz * insetB];
        const mx = (qA[0] + qB[0]) * 0.5, mz = (qA[1] + qB[1]) * 0.5;
        if (ptHitsCross(mx, mz, 1.4) || ptHitsBldg(mx, mz, 0.8) || ptHitsBldg(qA[0], qA[1], 0.4) || ptHitsBldg(qB[0], qB[1], 0.4) || ptInExistingLawn(mx, mz) || isInWaterBody(mx, mz)) {
          flushMedian();
          continue;
        }
        runL.push(qA);
        runR.push(qB);
      }
      flushMedian();
    }

    // C2) Block-Lawn v6.5：先执行 CAD 尺规自愈（补齐树荫/楼影凹口、掐断细长残尾、去 1m 像素锯齿、清理浮空残碎绿块），
    //     再用真实建成人行道背缘 + 建筑散水外沿（1.74m）执行 0.00m 平行偏移吸附！
    let finalLawnItems = lawnItemsRaw;
    if (lawnItemsRaw.length > 0) {
      const regRes = sanitizeAndRegularizeCampusLawns(lawnItemsRaw, {
        buildings: cleanPlanBuildings,
        roads: smoothRoads,
        paths: smoothPaths,
        stadiumSpecs: sanitizedStadiumSpecs,
        courtSpecs: sanitizedCourtSpecs,
        rawSportsFields: sanitizedRawSportsFields,
        waterBodies: waterRecords,
        waterways: inWaterways,
        campusPolys,
        boundaryEdges,
        dominantAxisRad: plan.meta?.dominantAxisRad || 0,
      });
      finalLawnItems = regRes.lawns;
      lawnSanitizeStats = regRes.stats;
    }
    if (finalLawnItems.length > 0 && boundaryEdges.length > 0) {
      const snappedRes = snapLawnsToParallelConstraints(finalLawnItems, boundaryEdges, {
        buildings: cleanPlanBuildings,
        apronPad: 1.74,
        maxRoadDist: 3.6,
        maxApronDist: 2.6,
        minAlignCos: 0.85,
      });
      finalLawnItems = snappedRes.lawns;
      lawnSnapStats = snappedRes.stats;
    }
    finalRegularizedLawns = finalLawnItems;

    if (finalLawnItems.length > 0) {
      for (const item of finalLawnItems) {
        const outerRaw = item?.o || item;
        const holePolys = item?.h || null;
        if (!Array.isArray(outerRaw) || outerRaw.length < 3) continue;
        const outerPts = ensurePositiveAreaXZ(outerRaw);
        const absA = Math.abs(signedAreaXZ(outerPts));
        // 运行时同步过滤极小细碎浮空草皮残屑（area < 45m² 或 <120m² 且短边 <5.2m/紧致度 <0.25），覆盖全量 79 校底座
        if (absA < 45) continue;
        if (absA < 120) {
          let lx0 = Infinity, lx1 = -Infinity, lz0 = Infinity, lz1 = -Infinity, perim = 0;
          for (let k = 0; k < outerPts.length; k++) {
            const qa = outerPts[k], qb = outerPts[(k + 1) % outerPts.length];
            if (qa[0] < lx0) lx0 = qa[0]; if (qa[0] > lx1) lx1 = qa[0];
            if (qa[1] < lz0) lz0 = qa[1]; if (qa[1] > lz1) lz1 = qa[1];
            perim += Math.hypot(qb[0] - qa[0], qb[1] - qa[1]);
          }
          const minDim = Math.min(lx1 - lx0, lz1 - lz0);
          const comp = perim > 0 ? (4 * Math.PI * absA) / (perim * perim) : 0;
          if (minDim < 5.2 || comp < 0.25) continue;
        }
        const g = buildFlatPolySlabGeo(outerPts, holePolys, Y_LAWN, null);
        if (g) {
          lawnGeos.push(g);
          resolvedLawnPolys.push({ pts: outerPts, holes: holePolys, bb: polyBBox(outerPts) });
        }
        const curb = buildMeteredGraniteCurbGeo(outerPts, {
          closed: true, offL: 0.0, offR: 0.24, yBot: Y_GROUND, yTop: Y_LAWN_CURB, stoneLenM: 1.0,
        });
        if (curb) lawnCurbGeos.push(curb);
        if (holePolys) {
          for (const hp of holePolys) {
            const hpPos = ensurePositiveAreaXZ(hp);
            const hc = buildMeteredGraniteCurbGeo(hpPos, {
              closed: true, offL: -0.24, offR: 0.0, yBot: Y_GROUND, yTop: Y_LAWN_CURB, stoneLenM: 1.0,
            });
            if (hc) lawnCurbGeos.push(hc);
          }
        }
      }
    } else {
      for (const lw of (plan.complexLawns || [])) {
        const pts = ensurePositiveAreaXZ(smoothClosedPoly(lw.outerPts || [], 0.18, 3.2));
        if (pts.length < 3) continue;
        const g = buildFlatPolySlabGeo(pts, null, Y_LAWN, null);
        if (g) {
          lawnGeos.push(g);
          resolvedLawnPolys.push({ pts, holes: null, bb: polyBBox(pts) });
        }
        const curb = buildMeteredGraniteCurbGeo(pts, {
          closed: true, offL: 0.0, offR: 0.24, yBot: Y_GROUND, yTop: Y_LAWN_CURB, stoneLenM: 1.0,
        });
        if (curb) lawnCurbGeos.push(curb);
      }
    }
    addMergedLayer(envGroup, `${prefix}_OrganicLawns`, lawnGeos, mats.lawn, { noBuildingFade: true });
    addMergedLayer(envGroup, `${prefix}_LawnCurbs`, lawnCurbGeos, getSharedGraniteCurbMat(), { noBuildingFade: true });
  };

  // ========================
  // D. 1.50m 建筑精确矢量硬质散水带（清华 v5.0 规范，消除贴墙绿护城河）
  // ========================
  const excludedIds = new Set(plan.whiteboxExcludeIds || []);
  let _studioHideName = '';
  let _studioHideHasXY = false;
  let _studioHideX = 0;
  let _studioHideZ = 0;
  // 共创预览改模时自动隐藏被替换的原静态白模建筑与已有 L1 分区（覆盖全部 522 所预建高校，防止新 3D 蓝图被旧模/残留线框遮挡）
  try {
    const _spHide = (typeof window !== 'undefined' && window.location && window.location.search)
      ? new URLSearchParams(window.location.search)
      : null;
    if (_spHide && (_spHide.get('studio_bp_sid') || _spHide.get('studio_world_uid'))) {
      const hName = String(_spHide.get('studio_hide_name') || '').trim();
      const hxRaw = _spHide.get('studio_hide_x');
      const hzRaw = _spHide.get('studio_hide_z');
      const hasHxy = hxRaw !== null && hzRaw !== null && hxRaw !== '' && hzRaw !== '' && Number.isFinite(Number(hxRaw)) && Number.isFinite(Number(hzRaw));
      const hx = hasHxy ? Number(hxRaw) : 0;
      const hz = hasHxy ? Number(hzRaw) : 0;
      _studioHideName = hName;
      _studioHideHasXY = hasHxy;
      _studioHideX = hx;
      _studioHideZ = hz;
      if (hName || hasHxy) {
        for (const b of (plan.buildings || [])) {
          if (!b || !b.id) continue;
          const bx = (Number(b.minX) + Number(b.maxX)) * 0.5;
          const bz = (Number(b.minZ) + Number(b.maxZ)) * 0.5;
          const dist = (hasHxy && Number.isFinite(bx) && Number.isFinite(bz)) ? Math.hypot(bx - hx, bz - hz) : Infinity;
          const nameHit = Boolean(hName && b.name && (String(b.name).trim() === hName || String(b.name).trim().includes(hName)));
          if ((nameHit && (!hasHxy || dist < 95)) || (hasHxy && dist < 24)) {
            excludedIds.add(b.id);
          }
        }
      }
    }
  } catch {}
  const apronGeos = [];
  for (const b of cleanPlanBuildings) {
    if (excludedIds.has(b.id) || (b.origId && excludedIds.has(b.origId)) || !Array.isArray(b.polyPts) || b.polyPts.length < 3) continue;
    const pts = ensurePositiveAreaXZ(cleanPolyPts(b.polyPts, 0.25));
    if (pts.length < 3) continue;
    const band = buildClosedMiterBandGeo(pts, -1.50, 0.05, Y_GROUND, Y_APRON);
    if (band) apronGeos.push(band);
  }
  addMergedLayer(envGroup, `${prefix}_BuildingAprons`, apronGeos, mats.apronConcrete, { noBuildingFade: true });

  // ========================
  // E. 校内水系（campus-water-shader 实时倒影 + 阶梯石砌驳岸 + 绿园同源岸际水草与湖面鸭群）
  // ========================
  let waterCtrl = null;
  let waterfowlCtrl = null;
  let aquaticFloraCount = 0;
  const ownedDepthTexs = [];
  const inWaterways = (plan.waterways || [])
    .filter((w) => Array.isArray(w.pts) && w.pts.length >= 2)
    .map((w) => ({ ...w, pts: clipPolylineToMapBounds(w.pts, 1.2) }))
    .filter((w) => Array.isArray(w.pts) && w.pts.length >= 2);
  if (waterRecords.length > 0 || inWaterways.length > 0) {
    waterCtrl = createCampusWaterController({ fogNear: 1200.0, fogFar: 4600.0 });
    const waterGeos = [];
    const waterBedGeos = [];
    const islandGeos = [];
    const bankSlopeGeos = [];
    const formalTerraceGeos = [];

    // 严格三类水岸自动分治（0 假阳性）：
    //   ② 人工规整水池（无湖心岛 + 面积 60..4800m² 的规整矩形/L形镜面水池或圆形广场喷水池）→ 1.05m 宽青灰花岗岩铺装台地护岸；
    //   ① 其余全部自然湖泊/池塘/河道/明渠 → 丝滑无描边 C2 自然绿草生态水岸斜坡（顶高 0.134m 严格低于步径/车道/桥梁！）。
    const isFormalArtificialPool = (wb) => {
      if (!wb || !Array.isArray(wb.shore) || wb.shore.length < 4 || (wb.islands && wb.islands.length > 0)) return false;
      const pts = wb.shore;
      const n = pts.length;
      let area2 = 0, perim = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        area2 += a[0] * b[1] - b[0] * a[1];
        perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      const area = Math.abs(area2) * 0.5;
      if (area < 60 || area > 4800 || perim < 24) return false;
      const circularity = (4 * Math.PI * area) / (perim * perim);
      if (area <= 1800 && circularity >= 0.93) return true;
      // 提取转角 >= 14° 的实质拐角，校验最小面积旋转包围盒（OBB）填充率
      const corners = [];
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
        const ax = p1[0] - p0[0], az = p1[1] - p0[1];
        const bx = p2[0] - p1[0], bz = p2[1] - p1[1];
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 0.2 || lb < 0.2) continue;
        const cosT = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (la * lb)));
        if (cosT < 0.97) corners.push(p1); // > ~14°
      }
      if (corners.length < 4 || corners.length > 8) return false;
      let bestObbArea = Infinity, bestAspect = 99;
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i], b = corners[(i + 1) % corners.length];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;
        const ux = dx / len, uz = dz / len;
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
        for (const [px, pz] of pts) {
          const u = px * ux + pz * uz;
          const v = -px * uz + pz * ux;
          if (u < minU) minU = u; if (u > maxU) maxU = u;
          if (v < minV) minV = v; if (v > maxV) maxV = v;
        }
        const w = maxU - minU, h = maxV - minV;
        const obbA = w * h;
        if (obbA < bestObbArea) {
          bestObbArea = obbA;
          bestAspect = Math.max(w, h) / Math.max(0.5, Math.min(w, h));
        }
      }
      return bestObbArea > 1 && (area / bestObbArea) >= 0.89 && bestAspect <= 6.0;
    };

    const LAKE_SLOPE_PROFILE = [
      [ 2.60, Y_GROUND + 0.008],
      [ 1.85, Y_GROUND + 0.082],
      [ 1.00, 0.134],
      [ 0.42, 0.118],
      [ 0.00, Y_WATER],
      [-0.65, Y_WATER_BED + 0.003],
    ];
    // ③ 中式园林直壁深坑湖盆专用陆侧绿岸托裙（严守止于叠石中央 -0.08m 垂落水底，绝不斜坡入水、亦无陆侧暗缝！）
    const GARDEN_BASIN_LAND_PROFILE = [
      [ 2.60, Y_GROUND + 0.008],
      [ 1.85, Y_GROUND + 0.082],
      [ 1.00, 0.132],
      [ 0.00, 0.132],
      [-0.08, Y_WATER_BED + 0.003],
    ];
    const ISLAND_SLOPE_PROFILE = [
      [-0.45, Y_ISLAND],
      [-0.18, Y_ISLAND - 0.014],
      [ 0.00, Y_WATER],
      [ 0.58, Y_WATER_BED + 0.003],
    ];
    const CANAL_SLOPE_PROFILE = [
      [ 1.95, Y_GROUND + 0.008],
      [ 1.25, Y_GROUND + 0.082],
      [ 0.65, 0.132],
      [ 0.00, Y_WATER],
      [-0.48, Y_WATER_BED + 0.003],
    ];
    const cgWaterCfg = options.chineseGardenWaterIds || plan.meta?.chineseGardenWaterIds || null;
    const isAllChineseGarden = cgWaterCfg === 'all';
    const cgWaterSet = (!isAllChineseGarden && cgWaterCfg)
      ? (cgWaterCfg instanceof Set ? cgWaterCfg : new Set(Array.isArray(cgWaterCfg) ? cgWaterCfg : []))
      : null;
    const isChineseGardenWater = (wb) => isAllChineseGarden || (cgWaterSet ? cgWaterSet.has(wb.id) : false);
    const skipGardenShoreSkirt = Boolean(options.skipGardenShoreSkirt || plan.meta?.skipGardenShoreSkirt);

    let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
    for (const wb of waterRecords) {
      const wg = buildFlatPolySlabGeo(wb.shore, wb.islands.length ? wb.islands : null, Y_WATER, null);
      if (wg) waterGeos.push(wg);
      const bg = buildFlatPolySlabGeo(wb.shore, wb.islands.length ? wb.islands : null, Y_WATER_BED, null);
      if (bg) waterBedGeos.push(bg);
      if (isChineseGardenWater(wb)) {
        // ③ 中式园林直壁深坑湖盆：无入水绿草斜坡！水下湿石基脚严控于水面下方（绝不冒出暗灰线），陆侧绿岸严止于叠石下方！
        wb.deepPit = true;
        const basinLip = buildClosedMiterBandGeo(wb.shore, -0.35, 0.04, Y_WATER_BED - 0.08, Y_WATER - 0.008);
        if (basinLip) formalTerraceGeos.push(paintGeoColor(basinLip, 0x5c6a6e));
        if (!skipGardenShoreSkirt) {
          const landSkirt = buildClosedSlopedBankGeo(wb.shore, GARDEN_BASIN_LAND_PROFILE, {
            clampOuter: (px, pz, nx, nz) => {
              if (isInWaterBody(px + nx * 2.4, pz + nz * 2.4, 0) || !isInsideAnyCampus(px + nx * 2.4, pz + nz * 2.4)) {
                return 0.42;
              }
              return 1.0;
            },
          });
          if (landSkirt) bankSlopeGeos.push(landSkirt);
        }
      } else if (isFormalArtificialPool(wb)) {
        // ② 人工规整水池（与北大「方池」100% 同源）：深湿池壁 + 1.05m 宽幅青灰花岗岩铺装台地护岸
        const poolWetWall = buildClosedMiterBandGeo(wb.shore, -0.22, 0.20, Y_WATER_BED - 0.08, Y_WATER + 0.024);
        if (poolWetWall) formalTerraceGeos.push(paintGeoColor(poolWetWall, 0x5c6a6e));
        const poolTerrace = buildClosedMiterBandGeo(wb.shore, -0.04, 1.05, Y_WATER + 0.024, Y_BANK_TOP);
        if (poolTerrace) formalTerraceGeos.push(paintGeoColor(poolTerrace, 0xb8b7b0));
      } else {
        const slopeBank = buildClosedSlopedBankGeo(wb.shore, LAKE_SLOPE_PROFILE, {
          clampOuter: (px, pz, nx, nz) => {
            // 若邻近另一水体或临近校界红线，平滑收窄外坡裙防互相穿插
            if (isInWaterBody(px + nx * 2.4, pz + nz * 2.4, 0) || !isInsideAnyCampus(px + nx * 2.4, pz + nz * 2.4)) {
              return 0.42;
            }
            return 1.0;
          },
        });
        if (slopeBank) bankSlopeGeos.push(slopeBank);
      }
      for (const isl of wb.islands) {
        const ig = buildFlatPolySlabGeo(isl, null, Y_ISLAND, Y_WATER_BED);
        if (ig) islandGeos.push(ig);
        const islSlope = buildClosedSlopedBankGeo(isl, ISLAND_SLOPE_PROFILE);
        if (islSlope) bankSlopeGeos.push(islSlope);
      }
      if (wb.bbox.minX < wMinX) wMinX = wb.bbox.minX;
      if (wb.bbox.maxX > wMaxX) wMaxX = wb.bbox.maxX;
      if (wb.bbox.minZ < wMinZ) wMinZ = wb.bbox.minZ;
      if (wb.bbox.maxZ > wMaxZ) wMaxZ = wb.bbox.maxZ;
    }
    if (inWaterways.length) {
      appendSimpleRibbons(waterGeos, inWaterways, (w) => w.width || 5.5, Y_WATER, 8, MAP_BOUNDS);
      appendSimpleRibbons(waterBedGeos, inWaterways, (w) => w.width || 5.5, Y_WATER_BED, 8, MAP_BOUNDS);
      for (const ww of inWaterways) {
        const hw = (ww.width || 5.5) * 0.5;
        for (const [px, pz] of ww.pts) {
          if (px - hw < wMinX) wMinX = px - hw; if (px + hw > wMaxX) wMaxX = px + hw;
          if (pz - hw < wMinZ) wMinZ = pz - hw; if (pz + hw > wMaxZ) wMaxZ = pz + hw;
        }
        if (hw >= 1.8) {
          for (const side of [-1, 1]) {
            const sg = buildOpenSlopedBankGeo(ww.pts, hw, side, CANAL_SLOPE_PROFILE);
            if (sg) bankSlopeGeos.push(sg);
          }
        }
      }
    }
    const bedMesh = addMergedLayer(envGroup, `${prefix}_WaterBed`, waterBedGeos, getSharedUnderwaterGrassBedMat(), {
      receiveShadow: true, noBuildingFade: true,
    });
    addMergedLayer(envGroup, `${prefix}_PondIslands`, islandGeos, mats.islandLawn, { noBuildingFade: true });
    // 保留 WaterBank + Lawn 语义名且禁合批，既防止 road-xray 误判断头，又根治全站 862 校 foliageRecvShadow=1！
    const slopeMesh = addMergedLayer(envGroup, `${prefix}_WaterBankLawnSlope`, bankSlopeGeos, mats.lawn, {
      receiveShadow: true, noBuildingFade: true,
    });
    if (slopeMesh) slopeMesh.userData.noBatch = true;
    if (formalTerraceGeos.length > 0) {
      if (mats.waterBankVertex) mats.waterBankVertex.name = `${prefix}_WaterBankFormalTerrace_Mat`;
      const terraceMesh = addMergedLayer(envGroup, `${prefix}_WaterBankFormalTerrace`, formalTerraceGeos, mats.waterBankVertex, {
        keepColor: true, receiveShadow: true, noBuildingFade: true,
      });
      if (terraceMesh) terraceMesh.userData.noBatch = true;
    }
    const waterMerged = mergeStaticGeometries(waterGeos);
    if (waterMerged && Number.isFinite(wMinX)) {
      const wMesh = new THREE.Mesh(waterMerged, mats.water);
      wMesh.name = `${prefix}_WaterSystem`;
      wMesh.receiveShadow = false;
      wMesh.castShadow = false;
      wMesh.userData.isWater = true;
      wMesh.userData.noBuildingFade = true;
      envGroup.add(wMesh);
      const pad = 4.0;
      const bounds = {
        minX: wMinX - pad, minZ: wMinZ - pad,
        w: Math.max(10, (wMaxX - wMinX) + pad * 2),
        d: Math.max(10, (wMaxZ - wMinZ) + pad * 2),
      };
      const depthTex = buildMultiWaterDepthTex(`${MAP_ID}_water_depth_v2`, bounds, {
        waterRecords,
        waterways: inWaterways,
        bridges: [...autoBridges, ...pathBridges],
        texSize: 1024,
        foamScale: 0.18,
      });
      if (depthTex) ownedDepthTexs.push(depthTex);
      waterCtrl.registerWaterBody({
        id: 'main',
        mesh: wMesh,
        bedMesh,
        waterY: Y_WATER,
        centerX: bounds.minX + bounds.w * 0.5,
        centerZ: bounds.minZ + bounds.d * 0.5,
        radius: Math.max(bounds.w, bounds.d) * 0.6,
        bounds,
        depthTex,
        mode: 1.0,
      });

      // E2) 全站统一标准岸际水草/香蒲芦苇/浅湾荷花 + 湖面游弋水彩鸭群（100% 复用绿园模板，零手拼、极低 DrawCall）
      if (plan.skipAutoAquatic !== true) {
        const allWaterBridges = [...autoBridges, ...pathBridges];
        const aquaticSpecs = generateLakeShoreAquaticSpecs({
          waterRecords,
          waterways: inWaterways,
          bridges: allWaterBridges,
          isInWaterBody,
          focusPos: DEFAULT_SPAWN,
          seed: MAP_ID,
          maxSpecs: 560,
        });
        aquaticFloraCount = aquaticSpecs.length;
        if (aquaticSpecs.length > 0) {
          addCampusAquaticFloraBatch(envGroup, aquaticSpecs, {
            namePrefix: `${prefix}_LakeAquaticFlora`,
            waterY: Y_WATER,
            disposable: true,
          });
        }
        if (waterRecords.length > 0) {
          waterfowlCtrl = createCampusLakeWaterfowl(root, {
            waterRecords,
            bridges: allWaterBridges,
            waterY: Y_WATER,
            prefix,
            seed: MAP_ID,
            maxDucks: 14,
            scale: 0.72,
          });
        }
      }
    }
  }

  // 建筑空间网格（供人行道/树阵净空查询）
  const bldgCell = 30;
  const bldgGrid = new Map();
  for (const b of cleanPlanBuildings) {
    const c0x = Math.floor((b.minX - 6) / bldgCell), c1x = Math.floor((b.maxX + 6) / bldgCell);
    const c0z = Math.floor((b.minZ - 6) / bldgCell), c1z = Math.floor((b.maxZ + 6) / bldgCell);
    for (let bx = c0x; bx <= c1x; bx++) {
      for (let bz = c0z; bz <= c1z; bz++) {
        const k = `${bx},${bz}`;
        let arr = bldgGrid.get(k);
        if (!arr) { arr = []; bldgGrid.set(k, arr); }
        arr.push(b);
      }
    }
  }
  const nearAnyBuilding = (x, z, pad = 2.0) => {
    const arr = bldgGrid.get(`${Math.floor(x / bldgCell)},${Math.floor(z / bldgCell)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
      if (pad <= 0.1 && b.polyPts) {
        if (ptInPolyXZ(x, z, b.polyPts)) return true;
        continue;
      }
      if (b.polyPts && b.polyPts.length >= 3) {
        if (ptInPolyXZ(x, z, b.polyPts)) return true;
        const p2 = pad * pad;
        for (let k = 0; k < b.polyPts.length; k++) {
          const a = b.polyPts[k], c = b.polyPts[(k + 1) % b.polyPts.length];
          if (distSqPtSeg(x, z, a[0], a[1], c[0], c[1]) <= p2) return true;
        }
      } else {
        return true;
      }
    }
    return false;
  };

  // 运动场真实旋转多边形 / 旋转 OBB 判别（严禁斜向球场粗 AABB 溢出误砍平行主干道人行道！）
  const sportsShapes = [];
  for (const sp of sanitizedRawSportsFields) {
    if (sp.polyPts?.length >= 3) sportsShapes.push({ kind: 'poly', pts: sp.polyPts, bb: polyBBox(sp.polyPts) });
  }
  for (const st of sanitizedStadiumSpecs) {
    const hw = (st.outerW || 96) * 0.5, hd = (st.outerD || 170) * 0.5;
    const cornerR = Math.min(hw, st.outerR || hw * 0.92);
    const rad = Math.hypot(hw, hd);
    sportsShapes.push({ kind: 'capsule', cx: st.cx, cz: st.cz, hw, hd, cornerR, cosR: Math.cos(st.rotY || 0), sinR: Math.sin(st.rotY || 0), r: rad });
  }
  for (const cr of sanitizedCourtSpecs) {
    const hw = (cr.padW || cr.w || 20) * 0.5, hd = (cr.padD || cr.d || 32) * 0.5;
    const rad = Math.hypot(hw, hd);
    sportsShapes.push({ kind: 'obb', cx: cr.cx, cz: cr.cz, hw, hd, cosR: Math.cos(cr.rotY || 0), sinR: Math.sin(cr.rotY || 0), r: rad });
  }
  const inAnySports = (x, z, pad = 2.0) => {
    for (let i = 0; i < sportsShapes.length; i++) {
      const s = sportsShapes[i];
      if (s.kind === 'capsule') {
        const dx = x - s.cx, dz = z - s.cz;
        if (dx * dx + dz * dz > (s.r + pad) * (s.r + pad)) continue;
        const lx = Math.abs(dx * s.cosR - dz * s.sinR);
        const lz = Math.abs(dx * s.sinR + dz * s.cosR);
        if (lx > s.hw + pad || lz > s.hd + pad) continue;
        const straightHalf = Math.max(0, s.hd - s.cornerR);
        const innerW = Math.max(0, s.hw - s.cornerR);
        if (lz <= straightHalf || lx <= innerW) return true;
        const cxC = lx - innerW, czC = lz - straightHalf;
        if (cxC * cxC + czC * czC <= (s.cornerR + pad) * (s.cornerR + pad)) return true;
      } else if (s.kind === 'obb') {
        const dx = x - s.cx, dz = z - s.cz;
        if (dx * dx + dz * dz > (s.r + pad) * (s.r + pad)) continue;
        const lx = Math.abs(dx * s.cosR - dz * s.sinR);
        const lz = Math.abs(dx * s.sinR + dz * s.cosR);
        if (lx <= s.hw + pad && lz <= s.hd + pad) return true;
      } else {
        const b = s.bb;
        if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
        if (ptInPolyXZ(x, z, s.pts)) return true;
        if (pad > 0) {
          const p2 = pad * pad;
          for (let k = 0; k < s.pts.length; k++) {
            const p0 = s.pts[k], p1 = s.pts[(k + 1) % s.pts.length];
            if (distSqPtSeg(x, z, p0[0], p0[1], p1[0], p1[1]) <= p2) return true;
          }
        }
      }
    }
    return false;
  };

  // ========================
  // F. 2D 布尔并集 + R=0.72m 步行圆角步径网
  // ========================
  if (smoothPaths.length > 0) {
    buildBooleanFilletedFootwayNetwork(envGroup, smoothPaths, {
      paveName: `${prefix}_FootwayNetwork`,
      curbName: `${prefix}_FootwayCurbs`,
      paveMat: mats.footway,
      curbMat: getSharedGraniteCurbMat(),
      defaultWidth: 2.60,
      uniformWidth: true,
      filletR: 0.72,
      curbW: 0.20,
      yPave: Y_FOOTWAY,
      yBase: Y_GROUND,
      yCurbTop: Y_FOOT_CURB,
      uvScale: 0.3125,
      snapDist: 2.0,
      pruneStubLen: 0.6,
      roadClearance,
      roadStopAt: 'asphalt',
      isBlockedCurb: (mx, mz) => isWet(mx, mz) || roadIndex.nearAny(mx, mz, 0.4),
    });
  }

  // ========================
  // G. hibuaa 标准一级道路编译器 v3.1
  // ========================
  let roadBoundaryEdges = [];
  if (smoothRoads.length > 0) {
    const roadBuildRes = buildStandardRoadsV3({
      group: envGroup,
      prefix,
      smoothRoads,
      roadIndex,
      waterwayIndex,
      isInWaterBody,
      nearAnyBuilding,
      inAnySports,
      autoBridges,
      crosswalkSpecs: plan.crosswalkSpecs || [],
      sidewalkAvenueNames,
      getSidewalkSpec,
      inDedicatedPlaza: Array.isArray(plan.dedicatedPlazas) && plan.dedicatedPlazas.length
        ? (px, pz) => plan.dedicatedPlazas.some((b) => px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ)
        : undefined,
      enableCrossingPads: plan.meta?.roadScale?.enableCrossingPads !== false,
      Y: {
        ground: Y_GROUND,
        footway: Y_FOOTWAY,
        asphalt: Y_ASPHALT,
        roadMark: Y_ROAD_MARK,
        sidewalk: Y_SIDEWALK,
        roadCurb: Y_ROAD_CURB,
      },
    });
    roadBoundaryEdges = Array.isArray(roadBuildRes?.boundaryEdges) ? roadBuildRes.boundaryEdges : [];
    const roadDeadEnds = Array.isArray(roadBuildRes?.deadEnds) ? roadBuildRes.deadEnds : [];

    // G2. 下穿隧道洞口 + 仅对经 OSM turning_circle / 卫星实证的调头盘画圆；其余校内尽端路用 0mm 齐平花岗岩封头道牙，零假圆盘鼓包！
    const portalDarkMat = new THREE.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.0 });
    const distPtCampusWall = (px, pz) => {
      let best = Infinity;
      for (const poly of campusPolys) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
          const d = Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
          if (d < best) best = d;
        }
      }
      return best;
    };
    const isNearGate = (px, pz) => (plan.gates || []).some((g) => Math.hypot(px - g.x, pz - g.z) <= 16.0);
    const verifiedCulPts = [];
    const portalPts = [];
    let portalCnt = 0, culCnt = 0;
    const endGroups = [];
    for (const r of smoothRoads) {
      if (!r || !Array.isArray(r.pts) || r.pts.length < 2) continue;
      if (!r.tunnelPortalEnd && !r.culDeSacVerified) continue;
      const hw = Math.max(2.6, (r.width || 6.0) * 0.5);
      const ends = [];
      if (r.tunnelPortalEnd === 'start' || r.tunnelPortalEnd === 'both') ends.push({ kind: 'portal', pt: r.pts[0], next: r.pts[1] });
      if (r.tunnelPortalEnd === 'end' || r.tunnelPortalEnd === 'both') ends.push({ kind: 'portal', pt: r.pts[r.pts.length - 1], next: r.pts[r.pts.length - 2] });
      if (r.culDeSacVerified === 'start' || r.culDeSacVerified === 'both') ends.push({ kind: 'cul', pt: r.pts[0], next: r.pts[1] });
      if (r.culDeSacVerified === 'end' || r.culDeSacVerified === 'both') ends.push({ kind: 'cul', pt: r.pts[r.pts.length - 1], next: r.pts[r.pts.length - 2] });
      for (const e of ends) {
        const dx = e.pt[0] - e.next[0], dz = e.pt[1] - e.next[1];
        const l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l;
        const yaw = -Math.atan2(uz, ux);
        if (e.kind === 'portal') {
          portalPts.push(e.pt);
          const g = new THREE.Group();
          g.name = `${prefix}_TunnelPortal_${portalCnt++}`;
          g.position.set(e.pt[0], Y_ASPHALT, e.pt[1]);
          g.rotation.y = yaw;
          const span = hw * 2 + 1.4;
          const wallMat = CAMPUS_CURB_GRAY_MAT;
          const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, hw * 2 + 0.1), portalDarkMat);
          mouth.position.set(0.35, 1.9, 0);
          g.add(mouth);
          const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, span + 1.2), wallMat);
          beam.position.set(0.6, 4.3, 0);
          beam.castShadow = true; beam.receiveShadow = true;
          g.add(beam);
          for (const s of [-1, 1]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.8, 0.9), wallMat);
            pier.position.set(-0.3, 2.4, s * (hw + 0.55));
            pier.castShadow = true; pier.receiveShadow = true;
            g.add(pier);
          }
          envGroup.add(g);
          endGroups.push(g);
        } else if (e.kind === 'cul') {
          verifiedCulPts.push(e.pt);
          const rad = Math.min(8.5, hw + 2.1);
          const cx = e.pt[0] + ux * 0.3, cz = e.pt[1] + uz * 0.3;
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, Math.max(0.04, Y_ASPHALT - Y_GROUND), 18), CAMPUS_ASPHALT_MAT);
          disc.position.set(cx, (Y_ASPHALT - 0.004 + Y_GROUND) * 0.5, cz);
          disc.receiveShadow = true;
          disc.name = `${prefix}_CulDeSac_${culCnt++}`;
          envGroup.add(disc);
          const openHalf = Math.asin(Math.min(0.95, hw / Math.max(rad, hw + 0.1)));
          const arcPts = [];
          const arcN = 16;
          const baseAng = Math.atan2(uz, ux);
          for (let ai = 0; ai <= arcN; ai++) {
            const ang = baseAng + (openHalf - Math.PI) + (Math.PI * 2 - openHalf * 2) * (ai / arcN);
            arcPts.push([cx + Math.cos(ang) * (rad + ROAD_CURB_W * 0.5), cz + Math.sin(ang) * (rad + ROAD_CURB_W * 0.5)]);
          }
          const curbGeo = buildOpenMiterBandGeo(arcPts, -ROAD_CURB_W * 0.5, ROAD_CURB_W * 0.5, Y_GROUND, Y_ROAD_CURB);
          if (curbGeo) {
            const cm = new THREE.Mesh(curbGeo, getSharedGraniteCurbMat());
            cm.receiveShadow = true;
            envGroup.add(cm);
          }
        }
      }
    }
    // 校内普通尽端路：0mm 齐平矩形花岗岩封头道牙（排除红线跨界口、校门、隧道口、已实证调头盘、水面/桥头）
    // 同时对每个红线跨界/校门出口车行道补建 3.8m 顺滑沥青缓坡 + 2.6m 人行道/路缘缓坡，彻底消除 28cm 校界台阶断崖！
    const endCurbGeos = [];
    const boundaryRampRoadGeos = [];
    const boundaryRampSwGeos = [];
    const boundaryRampCurbGeos = [];
    const buildSlopedRampGeo = (x0, z0, dirX, dirZ, halfWStart, halfWEnd, latCenter, len, yStart, yEnd, yFloor, tileM = 2.4) => {
      const nx = -dirZ, nz = dirX;
      const p0L = [x0 + nx * (latCenter - halfWStart), z0 + nz * (latCenter - halfWStart)];
      const p0R = [x0 + nx * (latCenter + halfWStart), z0 + nz * (latCenter + halfWStart)];
      const p1L = [x0 + dirX * len + nx * (latCenter - halfWEnd), z0 + dirZ * len + nz * (latCenter - halfWEnd)];
      const p1R = [x0 + dirX * len + nx * (latCenter + halfWEnd), z0 + dirZ * len + nz * (latCenter + halfWEnd)];
      const pos = [], norm = [], uv = [];
      const inv = 1.0 / Math.max(0.1, tileM);
      const emitQ = (a, b, c, d, fnx, fny, fnz, u0, v0, u1, v1, u2, v2, u3, v3) => {
        pos.push(
          a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
          a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2],
        );
        for (let k = 0; k < 6; k++) norm.push(fnx, fny, fnz);
        uv.push(u0, v0, u1, v1, u2, v2, u0, v0, u2, v2, u3, v3);
      };
      const dy = yEnd - yStart;
      const sl = Math.hypot(len, dy) || 1;
      const tnx = (-dy / sl) * dirX, tny = len / sl, tnz = (-dy / sl) * dirZ;
      const aT = [p0L[0], yStart, p0L[1]], bT = [p0R[0], yStart, p0R[1]];
      const cT = [p1R[0], yEnd, p1R[1]],   dT = [p1L[0], yEnd, p1L[1]];
      const crossY = (bT[2] - aT[2]) * (cT[0] - aT[0]) - (bT[0] - aT[0]) * (cT[2] - aT[2]);
      if (crossY >= 0) {
        emitQ(aT, bT, cT, dT, tnx, tny, tnz, 0, 0, (halfWStart * 2) * inv, 0, (halfWEnd * 2) * inv, len * inv, 0, len * inv);
      } else {
        emitQ(aT, dT, cT, bT, tnx, tny, tnz, 0, 0, 0, len * inv, (halfWEnd * 2) * inv, len * inv, (halfWStart * 2) * inv, 0);
      }
      const aB = [p0L[0], yFloor, p0L[1]], bB = [p0R[0], yFloor, p0R[1]];
      const cB = [p1R[0], yFloor, p1R[1]], dB = [p1L[0], yFloor, p1L[1]];
      emitQ(aB, dB, dT, aT, -nx, 0, -nz, 0, 0, len * inv, 0, len * inv, 0.2, 0, 0.2);
      emitQ(cB, bB, bT, cT,  nx, 0,  nz, 0, 0, len * inv, 0, len * inv, 0.2, 0, 0.2);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return geo;
    };
    const outRoadsForRamp = outsideContext?._cleanedRoads || outsideContext?.roads || [];
    const findCollinearOuterHalfW = (x0, z0, ox, oz, fallbackHW) => {
      let bestHW = fallbackHW, bestD = Infinity;
      const qx = x0 + ox * 4.2, qz = z0 + oz * 4.2;
      for (const r of outRoadsForRamp) {
        const pts = r?.p;
        if (!Array.isArray(pts) || pts.length < 2) continue;
        const rhw = Math.max(2.2, (Number(r.w) || 9.0) * 0.5);
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
          const sl = Math.hypot(bx - ax, bz - az);
          if (sl < 1.0) continue;
          const dot = Math.abs(((bx - ax) / sl) * ox + ((bz - az) / sl) * oz);
          if (dot < 0.72) continue;
          const d = Math.sqrt(distSqPtSeg(qx, qz, ax, az, bx, bz));
          if (d < rhw + 2.5 && d < bestD) { bestD = d; bestHW = rhw; }
        }
      }
      return Math.abs(bestHW - fallbackHW) <= 3.8 ? bestHW : fallbackHW;
    };
    const endCurbH = Math.max(0.08, Y_ROAD_CURB - Y_GROUND);
    const hasOutStreet = Boolean(outsideContext && effectivePerimeterSpec && effectivePerimeterSpec.streetscape !== false);
    for (const de of roadDeadEnds) {
      if (de.width < 5.0 || de.isStone) continue;
      if (isInWaterBody(de.x, de.z)) continue;
      if (portalPts.some((pt) => Math.hypot(de.x - pt[0], de.z - pt[1]) <= 6.0)) continue;
      if (verifiedCulPts.some((pt) => Math.hypot(de.x - pt[0], de.z - pt[1]) <= 6.0)) continue;
      const isBoundaryExit = distPtCampusWall(de.x, de.z) <= 6.5 || isNearGate(de.x, de.z);
      if (isBoundaryExit) {
        if (hasOutStreet) {
          let ox = -de.ux, oz = -de.uz;
          if (isInsideAnyCampus(de.x + ox * 4.0, de.z + oz * 4.0) && !isInsideAnyCampus(de.x - ox * 4.0, de.z - oz * 4.0)) {
            ox = -ox; oz = -oz;
          }
          // 1) 车行道 3.8m 梯形宽度平滑衔接缓坡（同时消灭 28cm 竖向断崖与内外路宽错台！）
          const outHW = findCollinearOuterHalfW(de.x, de.z, ox, oz, de.hw);
          boundaryRampRoadGeos.push(buildSlopedRampGeo(de.x, de.z, ox, oz, de.hw, outHW, 0, 3.8, Y_ASPHALT, Y_OUT_ROAD + 0.002, Y_OUTSIDE, 2.4));
          // 2) 两侧人行道与路缘石 2.2m 利落缓坡（避开建筑与横向主路）
          if (de.swW >= 1.2) {
            const rNx = -oz, rNz = ox;
            for (const side of [-1, 1]) {
              const curbLat = side * (de.hw + ROAD_CURB_W * 0.5);
              const swLat = side * (de.hw + ROAD_CURB_W + de.swW * 0.5);
              const chkX = de.x + ox * 1.6 + rNx * swLat;
              const chkZ = de.z + oz * 1.6 + rNz * swLat;
              if (nearAnyBuilding(chkX, chkZ, 0.5)) continue;
              boundaryRampCurbGeos.push(buildSlopedRampGeo(de.x, de.z, ox, oz, ROAD_CURB_W * 0.5, ROAD_CURB_W * 0.5, curbLat, 2.2, Y_ROAD_CURB, -0.020, Y_OUTSIDE, 1.0));
              boundaryRampSwGeos.push(buildSlopedRampGeo(de.x, de.z, ox, oz, de.swW * 0.5, de.swW * 0.5, swLat, 2.2, Y_SIDEWALK, -0.022, Y_OUTSIDE, 2.4));
            }
          }
        }
        continue;
      }
      const g = new THREE.BoxGeometry(ROAD_CURB_W, endCurbH, de.hw * 2 + ROAD_CURB_W * 2);
      g.rotateY(-Math.atan2(de.uz, de.ux));
      g.translate(de.x - de.ux * (ROAD_CURB_W * 0.5), Y_GROUND + endCurbH * 0.5, de.z - de.uz * (ROAD_CURB_W * 0.5));
      endCurbGeos.push(g);
    }
    addMergedLayer(envGroup, `${prefix}_RoadEndCurbs`, endCurbGeos, getSharedGraniteCurbMat(), { receiveShadow: true, noBuildingFade: true });
    addMergedLayer(envGroup, `${prefix}_GateRoadRamps`, boundaryRampRoadGeos, CAMPUS_ASPHALT_MAT, { receiveShadow: true, noBuildingFade: true });
    addMergedLayer(envGroup, `${prefix}_GateSidewalkRamps`, boundaryRampSwGeos, mats.sidewalkPaver, { receiveShadow: true, noBuildingFade: true });
    addMergedLayer(envGroup, `${prefix}_GateCurbRamps`, boundaryRampCurbGeos, getSharedGraniteCurbMat(), { receiveShadow: true, noBuildingFade: true });
  }

  // C-exec. 道路/人行道背缘编译完成后统一输出精确平行偏移草坪与边石（Block-Lawn v6.0 单一真源）
  emitLawnsFromRoadBoundaries(roadBoundaryEdges);

  // ========================
  // H. 跨水汉白玉栏杆石桥
  // ========================
  const bridgeDeckGeos = [];
  const bridgeParapetGeos = [];
  for (const br of autoBridges) {
    appendStoneBridgeGeos(bridgeDeckGeos, bridgeParapetGeos, br.x0, br.z0, br.x1, br.z1, br.w, Y_ASPHALT, Y_BRIDGE);
  }
  for (const br of pathBridges) {
    appendStoneBridgeGeos(bridgeDeckGeos, bridgeParapetGeos, br.x0, br.z0, br.x1, br.z1, br.w, Y_FOOTWAY, Y_BRIDGE);
  }
  addMergedLayer(envGroup, `${prefix}_Bridges`, bridgeDeckGeos, mats.bridgeStone, { castShadow: true, noBuildingFade: true });
  addMergedLayer(envGroup, `${prefix}_BridgeParapets`, bridgeParapetGeos, mats.bridgeParapet, { castShadow: true, noBuildingFade: true });

  // ========================
  // I. 标准 3D 运动场馆（campus-sports-kit.js，已通过全局防重合自愈）
  // ========================
  const stadiumSpecs = sanitizedStadiumSpecs;
  for (let i = 0; i < stadiumSpecs.length; i++) {
    const st = stadiumSpecs[i];
    addStandardTrackStadium(envGroup, {
      cx: st.cx, cz: st.cz,
      outerW: st.outerW, outerD: st.outerD,
      outerR: st.outerR || st.outerW * 0.48,
      trackW: st.trackW || (st.outerD >= 150 ? 9.8 : 6.4),
      pitchW: st.pitchW || Math.max(20, st.outerW - (st.trackW || 9.0) * 2 - 12),
      pitchL: st.pitchL || Math.max(30, st.outerD - (st.trackW || 9.0) * 2 - 42),
      trackColor: st.trackColor || 'red',
      baseY: Y_TRACK,
      thick: 0.06,
      rotY: st.rotY || 0,
      withGoals: true,
      withFlags: true,
      disposable: true,
      name: st.name || `${prefix}_Stadium_${i + 1}`,
    });
  }
  const courtSpecs = sanitizedCourtSpecs;
  for (let i = 0; i < courtSpecs.length; i++) {
    const cr = courtSpecs[i];
    const effPadW = Number.isFinite(cr.padW) ? cr.padW : (Number.isFinite(cr.w) ? cr.w : undefined);
    const effPadD = Number.isFinite(cr.padD) ? cr.padD : (Number.isFinite(cr.d) ? cr.d : undefined);
    const common = {
      cx: cr.cx, cz: cr.cz,
      rotY: cr.rotY || 0,
      y: Y_COURT,
      disposable: true,
      name: cr.name || `${prefix}_Court_${i + 1}`,
    };
    if (cr.kind === 'basketball') {
      addStandardBasketballCourt(envGroup, {
        ...common,
        ...(Number.isFinite(effPadW) ? { padW: effPadW } : {}),
        ...(Number.isFinite(effPadD) ? { padD: effPadD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withHoops: true, withFence: false,
      });
    } else if (cr.kind === 'tennis') {
      addStandardTennisCourt(envGroup, {
        ...common,
        ...(Number.isFinite(effPadW) ? { padW: effPadW } : {}),
        ...(Number.isFinite(effPadD) ? { padD: effPadD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withNet: true, withChair: false,
      });
    } else if (cr.kind === 'volleyball') {
      addStandardVolleyballCourt(envGroup, {
        ...common,
        ...(Number.isFinite(effPadW) ? { padW: effPadW } : {}),
        ...(Number.isFinite(effPadD) ? { padD: effPadD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withNet: true,
      });
    } else if (cr.kind === 'football') {
      const fPadW = Number.isFinite(effPadW) ? effPadW : 28;
      const fPadD = Number.isFinite(effPadD) ? effPadD : 46;
      addStandardSmallFootballPitch(envGroup, {
        ...common,
        padW: fPadW,
        padD: fPadD,
        pitchW: Number.isFinite(cr.pitchW) ? cr.pitchW : Math.max(14, fPadW - 4),
        pitchL: Number.isFinite(cr.pitchL) ? cr.pitchL : Math.max(22, fPadD - 6),
      });
    }
  }
  // 其余未升级 OSM 副球场（零重叠渲染）
  const trackGeos = [], pitchGeos = [], courtBlueGeos = [], courtGreenGeos = [];
  for (const sp of sanitizedRawSportsFields) {
    if (!Array.isArray(sp.polyPts) || sp.polyPts.length < 3) continue;
    if (sp.kind === 'track') {
      const g = buildFlatPolySlabGeo(sp.polyPts, sp.holes || null, Y_TRACK, Y_PITCH);
      if (g) trackGeos.push(g);
    } else if (/tennis/i.test(sp.sport || '')) {
      const g = buildFlatPolySlabGeo(sp.polyPts, sp.holes || null, Y_COURT_GREEN, Y_GROUND);
      if (g) courtGreenGeos.push(g);
    } else if (/basketball|volleyball|badminton|skateboard|multi/i.test(sp.sport || '')) {
      const g = buildFlatPolySlabGeo(sp.polyPts, sp.holes || null, Y_COURT_BLUE, Y_GROUND);
      if (g) courtBlueGeos.push(g);
    } else {
      const g = buildFlatPolySlabGeo(sp.polyPts, sp.holes || null, Y_PITCH, Y_GROUND);
      if (g) pitchGeos.push(g);
    }
  }
  addMergedLayer(envGroup, `${prefix}_SportsPitches`, pitchGeos, mats.pitchGreen, { noBuildingFade: true });
  addMergedLayer(envGroup, `${prefix}_SportsTracks`, trackGeos, mats.trackRed, { noBuildingFade: true });
  addMergedLayer(envGroup, `${prefix}_SportsCourtsBlue`, courtBlueGeos, mats.courtBlue, { noBuildingFade: true });
  addMergedLayer(envGroup, `${prefix}_SportsCourtsGreen`, courtGreenGeos, mats.courtGreen, { noBuildingFade: true });

  // ========================
  // J. Stage 3A 诚实白模建筑（零屋顶设备，法线拆墙/顶，支持院落镂空与穿门洞口）
  // ========================
  const bldgGroup = new THREE.Group();
  bldgGroup.name = `${prefix}_Stage3A_Buildings`;
  root.add(bldgGroup);

  const walkthroughGateIds = new Set(plan.walkthroughGateIds || []);
  const matMap = {
    historic: mats.bldgHistoric,
    academic: mats.bldgAcademic,
    dorm: mats.bldgDorm,
    residential: mats.bldgResidential,
    sports: mats.bldgSports,
    service: mats.bldgService,
  };
  let builtCount = 0;
  let archDetailStats = { detailedCount: 0, slopedCount: 0, meshCount: 0 };

  const rebuildWhiteboxBuildings = (registerColliders = true) => {
    while (bldgGroup.children.length > 0) {
      const ch = bldgGroup.children[0];
      bldgGroup.remove(ch);
      ch.traverse((o) => {
        if (o.isMesh && o.geometry && typeof o.geometry.dispose === 'function') {
          try { o.geometry.dispose(); } catch {}
        }
      });
    }
    const wallBuckets = {
      historic:    { pos: [], norm: [], uv: [] },
      academic:    { pos: [], norm: [], uv: [] },
      dorm:        { pos: [], norm: [], uv: [] },
      residential: { pos: [], norm: [], uv: [] },
      sports:      { pos: [], norm: [], uv: [] },
      service:     { pos: [], norm: [], uv: [] },
    };
    const roofHistoric = { pos: [], norm: [], uv: [] };
    const roofModern = { pos: [], norm: [], uv: [] };
    const streetWallBkt = { pos: [], norm: [], uv: [], col: [] };
    const streetFacades = effectivePerimeterSpec?.streetFacades || null;
    const gateGeos = [];
    builtCount = 0;

    for (const b of cleanPlanBuildings) {
      if (excludedIds.has(b.id) || (b.origId && excludedIds.has(b.origId)) || !Array.isArray(b.polyPts) || b.polyPts.length < 3) continue;
      if (walkthroughGateIds.has(b.id) || (b.origId && walkthroughGateIds.has(b.origId))) {
        gateGeos.push(...buildWhiteboxGateArchGeos(b, Y_GROUND));
        builtCount++;
        continue;
      }
      const sf = streetFacades && (streetFacades[b.id] || (b.origId && streetFacades[b.origId])) || null;
      const h = Math.max(3.6, Math.min(130, Number(sf?.height ?? b.height) || 12.0));
      const cat = wallBuckets[b.category] ? b.category : 'academic';
      const bodyGeo = buildFlatPolySlabGeo(b.polyPts, b.holes || null, Y_BLDG_ROOF_BASE + h, Y_GROUND - 0.1);
      if (!bodyGeo) continue;
      if (sf && Number.isFinite(sf.wallHex)) {
        const tmpWall = { pos: [], norm: [], uv: [] };
        splitWallAndRoof(bodyGeo, tmpWall, cat === 'historic' ? roofHistoric : roofModern);
        const baseC = new THREE.Color(sf.wallHex);
        for (let vi = 0; vi < tmpWall.pos.length; vi += 3) {
          const vx = tmpWall.pos[vi], vy = tmpWall.pos[vi + 1], vz = tmpWall.pos[vi + 2];
          const nx = tmpWall.norm[vi], nz = tmpWall.norm[vi + 2];
          // 柔和垂直明暗与朝向水彩微调，叠加世界米制石材分缝 UV，杜绝平涂塑料感
          const hFrac = Math.max(0, Math.min(1, (vy - Y_GROUND) / Math.max(4, h)));
          const orientMul = 0.96 + 0.04 * (nx * 0.6 + nz * 0.4);
          const gradMul = (0.95 + 0.08 * hFrac) * orientMul;
          streetWallBkt.pos.push(vx, vy, vz);
          streetWallBkt.norm.push(nx, tmpWall.norm[vi + 1], nz);
          streetWallBkt.uv.push((Math.abs(nx) >= Math.abs(nz) ? vz : vx) * 0.42, (vy - Y_GROUND) * 0.42);
          streetWallBkt.col.push(
            Math.min(1, baseC.r * gradMul),
            Math.min(1, baseC.g * gradMul),
            Math.min(1, baseC.b * gradMul),
          );
        }
      } else {
        splitWallAndRoof(bodyGeo, wallBuckets[cat], cat === 'historic' ? roofHistoric : roofModern);
      }
      if (registerColliders) {
        // 斜向 / L 形 / U 形建筑自动拆解为紧贴轮廓内部的轴对齐碰撞条带，彻底消灭覆盖道路与中庭的巨大幽灵包围盒
        const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ;
        const bboxArea = Math.max(1e-3, bw * bd);
        const polyArea = Math.abs(signedAreaXZ(b.polyPts));
        const fillRatio = (b.holes && b.holes.length > 0) ? Math.min(0.65, polyArea / bboxArea) : (polyArea / bboxArea);
        if (fillRatio >= 0.72 || Math.max(bw, bd) < 10) {
          addCollider(b.minX, b.maxX, b.minZ, b.maxZ);
        } else {
          const step = Math.max(4.0, Math.min(8.0, Math.max(bw, bd) / 14));
          const nRows = Math.max(2, Math.min(20, Math.ceil(bd / step)));
          const nCols = Math.max(2, Math.min(20, Math.ceil(bw / step)));
          const dzS = bd / nRows, dxS = bw / nCols;
          const inBldg = (qx, qz) => {
            if (!ptInPolyXZ(qx, qz, b.polyPts)) return false;
            if (b.holes) {
              for (let hi = 0; hi < b.holes.length; hi++) {
                if (ptInPolyXZ(qx, qz, b.holes[hi])) return false;
              }
            }
            return true;
          };
          let addedStrips = 0;
          for (let ri = 0; ri < nRows && addedStrips < 32; ri++) {
            const cz = b.minZ + (ri + 0.5) * dzS;
            let runStart = -1;
            for (let ci = 0; ci <= nCols; ci++) {
              const hit = ci < nCols && inBldg(b.minX + (ci + 0.5) * dxS, cz);
              if (hit && runStart < 0) runStart = ci;
              else if (!hit && runStart >= 0) {
                addCollider(b.minX + runStart * dxS, b.minX + ci * dxS, b.minZ + ri * dzS, b.minZ + (ri + 1) * dzS);
                addedStrips++;
                runStart = -1;
              }
            }
          }
          if (addedStrips === 0) addCollider(b.minX, b.maxX, b.minZ, b.maxZ);
        }
      }
      builtCount++;
    }
    for (const [cat, bkt] of Object.entries(wallBuckets)) {
      const geo = makeBucketGeo(bkt);
      if (!geo) continue;
      const m = new THREE.Mesh(geo, matMap[cat]);
      m.name = `${prefix}_3A_Walls_${cat}`;
      m.castShadow = true;
      m.receiveShadow = true;
      bldgGroup.add(m);
    }
    if (streetWallBkt.pos.length) {
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(streetWallBkt.pos, 3));
      sGeo.setAttribute('normal', new THREE.Float32BufferAttribute(streetWallBkt.norm, 3));
      sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(streetWallBkt.uv, 2));
      sGeo.setAttribute('color', new THREE.Float32BufferAttribute(streetWallBkt.col, 3));
      sGeo.computeBoundingSphere();
      const sMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getSharedPerimeterMasonryTex(),
        vertexColors: true,
        roughness: 0.90,
        metalness: 0.0,
        envMapIntensity: 0.0,
      });
      sMat.userData = { _disposableCampusMat: true };
      const sm = new THREE.Mesh(sGeo, sMat);
      sm.name = `${prefix}_3A_StreetFacadeWalls`;
      sm.castShadow = true;
      sm.receiveShadow = true;
      bldgGroup.add(sm);
    }
    const rHGeo = makeBucketGeo(roofHistoric);
    if (rHGeo) {
      const m = new THREE.Mesh(rHGeo, mats.bldgCapHistoric);
      m.name = `${prefix}_3A_Roofs_historic`;
      m.receiveShadow = true;
      bldgGroup.add(m);
    }
    const rMGeo = makeBucketGeo(roofModern);
    if (rMGeo) {
      const m = new THREE.Mesh(rMGeo, mats.bldgCapModern);
      m.name = `${prefix}_3A_Roofs_modern`;
      m.receiveShadow = true;
      bldgGroup.add(m);
    }
    addMergedLayer(bldgGroup, `${prefix}_3A_CeremonialGates`, gateGeos, mats.bldgHistoric, { castShadow: true });

    // J2) 卫星真色洁净屋顶 + 勒脚裙座 + 女儿墙挑檐 + 哑光韵律窗带（严禁任何屋顶设备）
    const detailExcluded = new Set(excludedIds);
    for (const b of cleanPlanBuildings) {
      if (b.origId && excludedIds.has(b.origId)) detailExcluded.add(b.id);
    }
    archDetailStats = options.enableArchDetails === false
      ? { detailedCount: 0, slopedCount: 0, meshCount: 0 }
      : buildSatelliteBuildingDetails(bldgGroup, cleanPlanBuildings, {
          groundY: Y_GROUND,
          roofBaseY: Y_BLDG_ROOF_BASE,
          excludedIds: detailExcluded,
          walkthroughGateIds,
          streetFacades,
          prefix,
        });
  };
  rebuildWhiteboxBuildings(true);

  // ========================
  // K. 预制件（校门/旗舰道嵌入式树池）与统一水彩雕塑树
  // ========================
  const prefabs = createPrefabKitBuilder(envGroup, { name: `${prefix}_Prefabs`, addCollider });
  const cozyTreeSpecs = [];
  const _tmpTreeVec = new THREE.Vector3();
  const addCozyTree = (spec, localRoot = null) => {
    if (!spec) return;
    let wx = spec.x ?? 0, wz = spec.z ?? 0, base = spec.base ?? 0, rotY = spec.rotY;
    if (localRoot) {
      localRoot.updateMatrixWorld(true);
      _tmpTreeVec.set(wx, base, wz).applyMatrix4(localRoot.matrixWorld);
      wx = _tmpTreeVec.x; base = _tmpTreeVec.y; wz = _tmpTreeVec.z;
      if (Number.isFinite(rotY)) rotY += localRoot.rotation.y;
    }
    cozyTreeSpecs.push({ ...spec, x: wx, z: wz, base, rotY });
  };

  // 先挂载可选 L1 精雕分区（保留增量升级通道）；若当前处于共创预览隐藏目标，自动移除同位旧 L1 分区杜绝双楼重叠/残留线框！
  const preL1Children = new Set(root.children);
  const preL1TreeCount = cozyTreeSpecs.length;
  const waterShores = waterRecords.map((w) => ({ id: w.id, name: w.name, shore: w.shore }));
  const l1Zones = typeof mountRegisteredZones === 'function'
    ? mountRegisteredZones(root, { mats, addCollider, addCozyTree, excludedIds, roadClearance, waterShores })
    : { mounted: [] };
  // 挂载动态隐藏指定底图白模与旧 L1 分区接口：无论是否带 URL query，共创 Three.js / 蓝图挂载时都能 0 残影替换旧楼！
  const l1ZoneChildren = new Set([...root.children].filter((ch) => !preL1Children.has(ch)));
  root.userData.hideBaseBuildingsAt = (targets = []) => {
    const list = Array.isArray(targets) ? targets : [targets];
    let changed = false;
    const tmpBox = new THREE.Box3();
    const tmpCenter = new THREE.Vector3();
    for (const t of list) {
      if (!t || typeof t !== 'object') continue;
      const tid = String(t.siteBuildingId || '').trim();
      const tName = String(t.name || '').trim();
      const tx = Number(t.x);
      const tz = Number(t.z);
      const hasXY = Number.isFinite(tx) && Number.isFinite(tz);
      const rad = Math.max(24, Math.min(85, Number(t.radius || 32)));
      for (const b of (plan.buildings || [])) {
        if (!b || !b.id || excludedIds.has(b.id)) continue;
        if (tid && String(b.id) === tid) {
          excludedIds.add(b.id);
          changed = true;
          continue;
        }
        const bx = (Number(b.minX) + Number(b.maxX)) * 0.5;
        const bz = (Number(b.minZ) + Number(b.maxZ)) * 0.5;
        const dist = (hasXY && Number.isFinite(bx) && Number.isFinite(bz)) ? Math.hypot(bx - tx, bz - tz) : Infinity;
        const bnm = String(b.name || '').trim();
        const nameHit = Boolean(tName && bnm && (bnm === tName || bnm.includes(tName) || tName.includes(bnm)));
        if ((nameHit && (!hasXY || dist < 95)) || (hasXY && dist < rad)) {
          excludedIds.add(b.id);
          changed = true;
        }
      }
      // 同步移除同位既有 L1 分区，避免残留线框或双楼套娃
      for (const ch of [...l1ZoneChildren]) {
        if (!ch || !ch.parent) continue;
        tmpBox.setFromObject(ch);
        if (tmpBox.isEmpty()) continue;
        tmpBox.getCenter(tmpCenter);
        const dCh = hasXY ? Math.hypot(tmpCenter.x - tx, tmpCenter.z - tz) : Infinity;
        const cnm = String(ch.name || '').toLowerCase();
        const nmHit = Boolean(tName && cnm && (cnm.includes(tName.toLowerCase()) || (tName.includes('万林') && cnm.includes('wanlin'))));
        if (dCh < Math.max(45, rad) || nmHit) {
          root.remove(ch);
          l1ZoneChildren.delete(ch);
        }
      }
    }
    if (changed) {
      rebuildWhiteboxBuildings(false);
    }
    return changed;
  };

  if (_studioHideName || _studioHideHasXY) {
    try {
      const tmpBox = new THREE.Box3();
      const tmpCenter = new THREE.Vector3();
      for (const ch of [...root.children]) {
        if (preL1Children.has(ch)) continue;
        tmpBox.setFromObject(ch);
        if (tmpBox.isEmpty()) continue;
        tmpBox.getCenter(tmpCenter);
        const dHide = _studioHideHasXY ? Math.hypot(tmpCenter.x - _studioHideX, tmpCenter.z - _studioHideZ) : Infinity;
        const chName = String(ch.name || '').toLowerCase();
        const nameMatch = Boolean(_studioHideName && chName && (chName.includes(_studioHideName.toLowerCase()) || (_studioHideName.includes('万林') && chName.includes('wanlin'))));
        if (dHide < 55 || nameMatch) {
          root.remove(ch);
        }
      }
      if (_studioHideHasXY && cozyTreeSpecs.length > preL1TreeCount) {
        for (let ti = cozyTreeSpecs.length - 1; ti >= preL1TreeCount; ti--) {
          const ts = cozyTreeSpecs[ti];
          if (Math.hypot((ts.x || 0) - _studioHideX, (ts.z || 0) - _studioHideZ) < 42) {
            cozyTreeSpecs.splice(ti, 1);
          }
        }
      }
    } catch {}
  }

  const vistaClearZones = plan.vistaClearZones || [];
  const inVista = (x, z) => {
    for (const v of vistaClearZones) {
      if (x >= v.minX && x <= v.maxX && z >= v.minZ && z <= v.maxZ) return true;
    }
    return false;
  };
  const nearAnyGate = (x, z, pad = 12.0) => {
    for (const g of (plan.gates || [])) {
      if (Math.hypot(x - g.x, z - g.z) < pad) return true;
    }
    for (const sg of (effectivePerimeterSpec?.secondaryGates || [])) {
      if (!sg || !Number.isFinite(sg.x) || !Number.isFinite(sg.z)) continue;
      const sgPad = Math.max(pad, (Number(sg.clearHalfW) || 6.5) + (Number(sg.pierW) || 1.6) + (sg.hasSidePortals !== false ? 8.5 : 5.5));
      if (Math.hypot(x - sg.x, z - sg.z) < sgPad) return true;
    }
    return false;
  };
  const placedArcadeQuads = perimResult?.placedArcadeQuads || [];
  const nearAnyArcade = (x, z, pad = 2.4) => {
    for (let i = 0; i < placedArcadeQuads.length; i++) {
      const q = placedArcadeQuads[i];
      if (x < q.bb.minX - pad || x > q.bb.maxX + pad || z < q.bb.minZ - pad || z > q.bb.maxZ + pad) continue;
      if (ptInPolyXZ(x, z, q.pts) || distPtPolyEdgesXZ(x, z, q.pts) <= pad) return true;
    }
    return false;
  };

  const treeCell = 10;
  const placedTreeGrid = new Map();
  const bldgTreePad = Number(plan.meta?.treeBuildingPad) || 3.6;
  const canPlaceTree = (x, z, minD, roadPad, allowNearPath) => {
    if (!isInsideAnyCampus(x, z)) return false;
    if (inVista(x, z) || nearAnyGate(x, z, 11.5)) return false;
    if (isWet(x, z) || waterwayIndex.nearAny(x, z, 1.8)) return false;
    if (nearAnyBuilding(x, z, bldgTreePad)) return false;
    if (nearAnyArcade(x, z, 2.4)) return false;
    if (inAnySports(x, z, 2.8)) return false;
    if (roadPad > 0 && roadIndex.nearAny(x, z, roadPad)) return false;
    if (!allowNearPath && pathIndex.nearAny(x, z, 1.6)) return false;
    const cxT = Math.floor(x / treeCell), czT = Math.floor(z / treeCell);
    const md2 = minD * minD;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = placedTreeGrid.get(`${cxT + dx},${czT + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          if ((arr[i][0] - x) ** 2 + (arr[i][1] - z) ** 2 < md2) return false;
        }
      }
    }
    return true;
  };
  const commitTree = (spec, minD, roadPad = 1.8, allowNearPath = false) => {
    if (!canPlaceTree(spec.x, spec.z, minD, roadPad, allowNearPath)) return false;
    addCozyTree(spec);
    const k = `${Math.floor(spec.x / treeCell)},${Math.floor(spec.z / treeCell)}`;
    let arr = placedTreeGrid.get(k);
    if (!arr) { arr = []; placedTreeGrid.set(k, arr); }
    arr.push([spec.x, spec.z]);
    return true;
  };

  // K1) 等距法向行道树（一级旗舰/二级礼仪干道严格双侧镜像成对种植；非旗舰次级园路穿插花木海棠林荫与滨水垂柳！）
  const avePalette = options.avenuePalette || ['huai', 'ginkgo', 'sycamore'];
  let avePlaced = 0;
  let symDropped = 0;
  let blossomPlaced = 0;
  for (let ri = 0; ri < smoothRoads.length; ri++) {
    const r = smoothRoads[ri];
    const w = r.width || 7.0;
    if (w < 6.4) continue;
    const spec = getSidewalkSpec(r);
    const strictPair = spec.grade === 'flagship' || spec.grade === 'secondary_ave';
    const isBlossomLane = !strictPair && (ri % 5 === 2);
    const offset = w * 0.5 + ROAD_CURB_W + spec.treeOffsetFromCurb;
    const spacing = w >= 8.2 ? 13.5 : 15.5;
    const pts = r.pts || [];
    let acc = 9.0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 1.0) continue;
      const ux = dx / len, uz = dz / len;
      const nx = -uz, nz = ux;
      for (let d = acc; d < len - 5.0; d += spacing) {
        const bx = x0 + ux * d, bz = z0 + uz * d;
        const hPair = hash01(bx * 0.17, bz * 0.19);
        const nearWaterAve = waterwayIndex.nearAny(bx, bz, 12.0) || isInWaterBody(bx, bz, 12.0);
        const spPair = nearWaterAve
          ? 'weeping_willow'
          : (isBlossomLane ? 'haitang_bloom' : avePalette[Math.floor(hPair * avePalette.length) % avePalette.length]);
        const treeH = spPair === 'haitang_bloom'
          ? +(7.2 + hPair * 1.4).toFixed(2)
          : (spPair === 'weeping_willow' ? +(8.8 + hPair * 1.4).toFixed(2) : +(9.4 + hPair * 2.0).toFixed(2));
        const treeR = spPair === 'haitang_bloom'
          ? +(3.05 + hPair * 0.45).toFixed(2)
          : (spPair === 'weeping_willow' ? +(3.8 + hPair * 0.5).toFixed(2) : +(3.5 + hPair * 0.6).toFixed(2));
        const baseY = spec.treeInSidewalk ? Y_SIDEWALK : Y_LAWN;

        const rHasLeft = r.leftSidewalk !== false;
        const rHasRight = r.rightSidewalk !== false;
        // 与 campus-roads-builder.js 同口径：leftNormal = (uz, -ux)；若某侧为中分带内侧（无砖人行道），不栽行道树
        const treeSideOk = (sideSign) => {
          const isLeft = sideSign > 0;
          return isLeft ? rHasLeft : rHasRight;
        };
        if (strictPair && rHasLeft && rHasRight) {
          const txL = bx + uz * offset, tzL = bz - ux * offset;
          const txR = bx - uz * offset, tzR = bz + ux * offset;
          const okL = canPlaceTree(txL, tzL, 8.0, 1.4, true);
          const okR = canPlaceTree(txR, tzR, 8.0, 1.4, true);
          if (okL && okR) {
            for (const [tx, tz] of [[txL, tzL], [txR, tzR]]) {
              if (commitTree({ species: spPair, x: tx, z: tz, base: baseY, height: treeH, crownR: treeR }, 8.0, 1.4, true)) {
                avePlaced++;
                if (spPair === 'haitang_bloom') blossomPlaced++;
                if (spec.treeInSidewalk && typeof prefabs.placeTreePit === 'function') {
                  prefabs.placeTreePit(tx, Y_SIDEWALK, tz, { size: spec.treePitSize || 1.30 });
                }
              }
            }
          } else if (okL !== okR && len >= 24.0) {
            symDropped++;
          }
        } else {
          for (const side of [-1, 1]) {
            if (!treeSideOk(side)) continue;
            const tx = bx + uz * side * offset;
            const tz = bz - ux * side * offset;
            const ok = commitTree({
              species: spPair,
              x: tx, z: tz,
              base: baseY,
              height: treeH,
              crownR: treeR,
            }, 8.0, 1.4, true);
            if (ok) {
              avePlaced++;
              if (spPair === 'haitang_bloom') blossomPlaced++;
              if (spec.treeInSidewalk && typeof prefabs.placeTreePit === 'function') {
                prefabs.placeTreePit(tx, Y_SIDEWALK, tz, { size: spec.treePitSize || 1.30 });
              }
            }
          }
        }
        acc = d + spacing;
      }
      acc = Math.max(5.0, acc - len);
    }
  }
  if (symDropped > 0) {
    console.warn(`[SYMMETRIC_TREE_DROPPED] ${MAP_ID}: skipped ${symDropped} unpaired flagship/secondary avenue tree slots to preserve symmetry`);
  }

  // K2) 校内四源多时段卫星真实乔木（含自然成团花色树 haitang_bloom + 滨水垂柳 weeping_willow，严禁侵入道路双侧 6.2m 行道树廊道）
  let satPlaced = 0;
  const placedLawnTrees = [];
  const satBiome = typeof satFoliage?.getSatBiomeGrid === 'function' ? satFoliage.getSatBiomeGrid() : null;
  const satTrees = Array.isArray(satFoliage?.SAT_TREES) ? satFoliage.SAT_TREES : [];
  const satSpecies = satFoliage?.SAT_SPECIES || ['huai', 'ginkgo', 'cedar', 'oil_pine', 'willow', 'maple'];
  const spawnX0 = Number.isFinite(DEFAULT_SPAWN?.x) ? DEFAULT_SPAWN.x : 0;
  const spawnZ0 = Number.isFinite(DEFAULT_SPAWN?.z) ? DEFAULT_SPAWN.z : 0;

  for (let i = 0; i < satTrees.length; i++) {
    const [tx, tz, sc, spIdx] = satTrees[i];
    if (roadIndex.nearAny(tx, tz, 6.2)) continue;
    let sp = satSpecies[spIdx] || 'huai';
    const isConifer = sp === 'cedar' || sp === 'oil_pine' || sp === 'cypress';
    const inIsl = waterRecords.some((wb) => wb.islands.some((isl) => ptInPolyXZ(tx, tz, isl)));
    const nearWater = waterwayIndex.nearAny(tx, tz, 14.0) || isInWaterBody(tx, tz, 14.0);
    if (!isConifer && nearWater && (sp === 'willow' || hash01(tx * 0.21, tz * 0.17) > 0.52)) {
      sp = 'weeping_willow';
    } else if (!isConifer && sp !== 'weeping_willow') {
      // 以 46m 空间团块噪声自然织入 2–5 株海棠/樱花花色树群，并在出生点视野内确保可见花色树景
      const gCellX = Math.floor(tx / 46);
      const gCellZ = Math.floor(tz / 46);
      const groveH = hash01(gCellX * 0.73 + 3.1, gCellZ * 0.61 + 5.7);
      const nearSpawnArea = Math.hypot(tx - spawnX0, tz - spawnZ0) < 135;
      if ((groveH > 0.74 && hash01(tx * 0.13, tz * 0.17) > 0.24)
        || (nearSpawnArea && hash01(tx * 0.19, tz * 0.23) > 0.76)) {
        sp = 'haitang_bloom';
      }
    }
    const bm = satBiome ? sampleSatBiome(satBiome, tx, tz) : 1;
    const onLawn = inIsl || isOnCampusLawn(tx, tz);
    const baseY = inIsl ? Y_ISLAND : ((onLawn || bm >= 1) ? Y_LAWN : Y_GROUND);
    const hBase = isConifer ? 11.4 : (sp === 'haitang_bloom' ? 7.4 : (sp === 'willow' || sp === 'weeping_willow' ? 9.2 : 10.6));
    const rBase = sp === 'haitang_bloom' ? 3.25 : (sp === 'willow' || sp === 'weeping_willow' ? 4.0 : (isConifer ? 3.7 : 3.9));
    const minD = sc > 1.22 ? 6.2 : (sc > 1.04 ? 5.2 : 4.4);
    const ok = commitTree({
      species: sp,
      x: tx, z: tz,
      base: baseY,
      height: +(hBase * sc).toFixed(2),
      crownR: +(rBase * Math.pow(sc, 0.85)).toFixed(2),
    }, minD, 6.2, false);
    if (ok) {
      satPlaced++;
      if (sp === 'haitang_bloom') blossomPlaced++;
      if (onLawn) placedLawnTrees.push({ x: tx, z: tz, baseY, isBlossom: sp === 'haitang_bloom', dSpawn: Math.hypot(tx - spawnX0, tz - spawnZ0) });
    }
  }

  // 保底花色树：确保全站 860 所每所校园至少拥有 2–5 株真实 haitang_bloom 花树（供全校花瓣雨锚定）
  if (blossomPlaced < 2 && cozyTreeSpecs.length > 0) {
    const upgradeCands = [];
    for (let i = preL1TreeCount; i < cozyTreeSpecs.length; i++) {
      const sp = cozyTreeSpecs[i].species;
      if (sp === 'huai' || sp === 'ginkgo' || sp === 'sycamore' || sp === 'maple' || sp === 'haitang') {
        upgradeCands.push({ idx: i, d: Math.hypot((cozyTreeSpecs[i].x || 0) - spawnX0, (cozyTreeSpecs[i].z || 0) - spawnZ0) });
      }
    }
    upgradeCands.sort((a, b) => a.d - b.d);
    const targetUp = Math.min(4, upgradeCands.length);
    for (let k = 0; k < targetUp; k++) {
      const t = cozyTreeSpecs[upgradeCands[k].idx];
      t.species = 'haitang_bloom';
      t.height = +Math.min(8.6, Math.max(6.4, (t.height || 8.0) * 0.78)).toFixed(2);
      t.crownR = +Math.min(3.6, Math.max(2.8, (t.crownR || 3.4) * 0.90)).toFixed(2);
      blossomPlaced++;
    }
  }

  // K3) 林下与草坪边缘标准雕塑水彩灌木层次（100% 复用 Campus_CozyTrees: shrub / shrub_blossom / shrub_gold，0 额外 DrawCall！）
  const shrubCell = 6;
  const placedShrubGrid = new Map();
  let shrubPlaced = 0;
  const maxShrubs = Math.min(380, Math.max(28, Math.round((satPlaced + avePlaced) * 0.58)));
  const canPlaceShrub = (x, z) => {
    if (!isInsideAnyCampus(x, z)) return false;
    if (!isOnCampusLawn(x, z)) return false;
    if (inVista(x, z) || nearAnyGate(x, z, 10.5)) return false;
    if (Math.hypot(x - spawnX0, z - spawnZ0) < 7.2) return false;
    if (isWet(x, z) || waterwayIndex.nearAny(x, z, 2.0)) return false;
    if (nearAnyBuilding(x, z, 2.5) || nearAnyArcade(x, z, 2.1)) return false;
    if (inAnySports(x, z, 2.4)) return false;
    if (roadIndex.nearAny(x, z, 3.0) || pathIndex.nearAny(x, z, 1.5)) return false;
    // 避让乔木树干（>=1.65m）与相邻灌木（>=1.65m）
    const tcx = Math.floor(x / treeCell), tcz = Math.floor(z / treeCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = placedTreeGrid.get(`${tcx + dx},${tcz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          if ((arr[i][0] - x) ** 2 + (arr[i][1] - z) ** 2 < 1.65 * 1.65) return false;
        }
      }
    }
    const scx = Math.floor(x / shrubCell), scz = Math.floor(z / shrubCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = placedShrubGrid.get(`${scx + dx},${scz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          if ((arr[i][0] - x) ** 2 + (arr[i][1] - z) ** 2 < 1.65 * 1.65) return false;
        }
      }
    }
    return true;
  };
  const commitShrub = (x, z, baseY, nearBlossom) => {
    if (!canPlaceShrub(x, z)) return false;
    const h1 = hash01(x * 0.31 + 1.7, z * 0.29 + 2.3);
    const h2 = hash01(z * 0.23 + 4.1, x * 0.37 + 0.9);
    const blossomCut = nearBlossom ? 0.56 : 0.72;
    const sp = h1 > blossomCut ? 'shrub_blossom' : (h1 < 0.17 ? 'shrub_gold' : 'shrub');
    addCozyTree({
      species: sp,
      x: +x.toFixed(2),
      z: +z.toFixed(2),
      base: baseY,
      height: +(0.78 + h2 * 0.62).toFixed(2),
      crownR: +(0.68 + h2 * 0.48).toFixed(2),
    });
    const sk = `${Math.floor(x / shrubCell)},${Math.floor(z / shrubCell)}`;
    let arr = placedShrubGrid.get(sk);
    if (!arr) { arr = []; placedShrubGrid.set(sk, arr); }
    arr.push([x, z]);
    shrubPlaced++;
    return true;
  };

  // 按到出生点距离排序，优先丰盈入口与核心区林下灌木群，再铺展全校绿地
  placedLawnTrees.sort((a, b) => a.dSpawn - b.dSpawn);
  for (let i = 0; i < placedLawnTrees.length && shrubPlaced < maxShrubs; i++) {
    const tr = placedLawnTrees[i];
    const hSel = hash01(tr.x * 0.11, tr.z * 0.13);
    if (!tr.isBlossom && tr.dSpawn > 130 && hSel > 0.44) continue;
    const clusterN = tr.isBlossom ? 2 : (hSel < 0.16 ? 3 : (hSel < 0.36 ? 2 : 1));
    const baseAng = hash01(tr.x * 0.27, tr.z * 0.19) * Math.PI * 2;
    for (let k = 0; k < clusterN && shrubPlaced < maxShrubs; k++) {
      const ang = baseAng + k * (1.85 + hash01(tr.x + k, tr.z - k) * 0.65);
      const rad = 1.95 + hash01(tr.z + k * 3.1, tr.x - k * 2.7) * 1.15;
      commitShrub(tr.x + Math.cos(ang) * rad, tr.z + Math.sin(ang) * rad, tr.baseY, tr.isBlossom);
    }
  }
  // 极小/低密度校园兜底：若草坪乔木较少导致灌木偏少，直接从校内草坪多边形净空补种疏朗花境灌木群
  if (shrubPlaced < 16 && resolvedLawnPolys.length > 0) {
    const sortedLawns = [...resolvedLawnPolys].sort((a, b) => {
      const da = Math.hypot((a.bb.minX + a.bb.maxX) * 0.5 - spawnX0, (a.bb.minZ + a.bb.maxZ) * 0.5 - spawnZ0);
      const db = Math.hypot((b.bb.minX + b.bb.maxX) * 0.5 - spawnX0, (b.bb.minZ + b.bb.maxZ) * 0.5 - spawnZ0);
      return da - db;
    });
    for (let li = 0; li < sortedLawns.length && shrubPlaced < 24; li++) {
      const lw = sortedLawns[li];
      const step = Math.max(7.5, Math.min(14.0, Math.sqrt((lw.bb.maxX - lw.bb.minX) * (lw.bb.maxZ - lw.bb.minZ)) / 4));
      for (let gz = lw.bb.minZ + 3.0; gz <= lw.bb.maxZ - 3.0 && shrubPlaced < 24; gz += step) {
        for (let gx = lw.bb.minX + 3.0; gx <= lw.bb.maxX - 3.0 && shrubPlaced < 24; gx += step) {
          const jx = gx + (hash01(gx * 0.19, gz * 0.23) - 0.5) * 3.2;
          const jz = gz + (hash01(gz * 0.17, gx * 0.29) - 0.5) * 3.2;
          if (commitShrub(jx, jz, Y_LAWN, li % 2 === 0)) {
            if (shrubPlaced < 24) commitShrub(jx + 1.85, jz + 0.9, Y_LAWN, li % 2 === 0);
          }
        }
      }
    }
  }

  // 自动定向全校每一株滨水/临路垂柳，使其弯曲树干与探水长枝优雅向最近水面（优先）或路面倾斜！
  for (let i = 0; i < cozyTreeSpecs.length; i++) {
    const t = cozyTreeSpecs[i];
    if (t && t.species === 'weeping_willow' && !Number.isFinite(t.rotY)) {
      t.rotY = computeWillowLeanRotY(t.x, t.z, {
        waterBodies: waterRecords,
        waterways: inWaterways,
        roads: smoothRoads,
        paths: smoothPaths,
      });
    }
  }

  const { stats: prefabStats } = prefabs.flush();
  let cozyTrees = createCozyTreeGroup(cozyTreeSpecs, {
    season: options.season || 'spring',
    name: `${prefix}_CozyTrees`,
  });
  root.add(cozyTrees.group);
  // 允许共创单体蓝图挂载时按门前轴线走廊与建筑占地精准清除底图挡门错树（仅清理遮挡树，两侧夹道行道树完整保留！）
  root.userData.rebuildCozyTreesExcluding = (excludeFn) => {
    if (typeof excludeFn !== 'function') return 0;
    const kept = cozyTreeSpecs.filter((t) => !excludeFn(Number(t.x || 0), Number(t.z || 0)));
    if (kept.length === cozyTreeSpecs.length) return 0;
    if (cozyTrees && cozyTrees.group) {
      root.remove(cozyTrees.group);
      cozyTrees.group.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      });
    }
    cozyTrees = createCozyTreeGroup(kept, {
      season: options.season || 'spring',
      name: `${prefix}_CozyTrees`,
    });
    root.add(cozyTrees.group);
    return cozyTreeSpecs.length - kept.length;
  };

  // 汇总全校所有乔木与雕塑灌木（含 L1 共创区独立 addCozyTree 树、行道树、卫星树、K3 灌木），确保载具泊位 100% 严避每一棵树干与灌木！
  const allFoliageGrid = new Map();
  for (let i = 0; i < cozyTreeSpecs.length; i++) {
    const t = cozyTreeSpecs[i];
    if (!Number.isFinite(t?.x) || !Number.isFinite(t?.z)) continue;
    const k = `${Math.floor(t.x / treeCell)},${Math.floor(t.z / treeCell)}`;
    let arr = allFoliageGrid.get(k);
    if (!arr) { arr = []; allFoliageGrid.set(k, arr); }
    arr.push([t.x, t.z]);
  }

  const ambientLife = populateCampusAmbientLife({
    root,
    prefix,
    mapId: MAP_ID,
    smoothRoads,
    smoothPaths,
    buildings: cleanPlanBuildings,
    gates: plan.gates || [],
    crosswalkSpecs: plan.crosswalkSpecs || [],
    defaultSpawn: DEFAULT_SPAWN,
    getSidewalkSpec,
    isInsideAnyCampus,
    isOnCampusLawn,
    nearAnyBuilding,
    inAnySports,
    isWet,
    waterwayIndex,
    roadIndex,
    pathIndex,
    placedTreeGrid: allFoliageGrid,
    treeCell,
    noParkingZones: plan.noParkingZones || [],
    Y: { ground: Y_GROUND, footway: Y_FOOTWAY, asphalt: Y_ASPHALT, sidewalk: Y_SIDEWALK },
    enableCars: options.enableCars !== false,
    enableBikes: options.enableBikes !== false,
    enablePedestrians: options.enablePedestrians !== false,
  });

  const carRes = finalizeCampusCarRegistry(root, colliders);
  const registeredBikes = finalizeCampusBikeRegistry([root]);
  ensureCampus3to2SharedMaterials(root);

  // ========================
  // 自动从真实 OSM 建筑 / 校门 / 湖泊 / 运动场 / 道路提取大地图标注、分类导航与路名（全站 80 个底座即时复用）
  // ========================
  const extractBaseMapMeta = () => {
    const cleanLbl = (s) => String(s || '').trim().replace(/\s+/g, ' ');
    const isRealName = (s) => {
      if (!s || s.length < 2) return false;
      if (/^(bldg_|building_|water_|way_|relation_|node_|sport_|court_|park_|草坪|绿地|未命名|校门$|教学楼$|公寓$|宿舍$|住宅$|\d+$)/i.test(s)) return false;
      if (/^(武汉大学|北京大学|清华大学)?$/.test(s)) return false;
      if (MAP_NAME && s === MAP_NAME.replace(/[（(][^）)]*[）)]$/, '')) return false;
      if (MAP_NAME && s === MAP_NAME) return false;
      return true;
    };
    const classifyCat = (name, isGate = false, isSports = false) => {
      if (isGate) return 'service';
      if (isSports) return 'leisure';
      if (/(食堂|餐厅|美食|餐饮|饭堂|膳|面包|茶餐|清真|咖啡厅)/.test(name)) return 'dining';
      if (/(宿舍|公寓|留学生|博士生楼|研究生楼|舍$|\d+舍|\d+栋住宅|梅园|桂园|枫园|樱园|湖滨.*舍|桃园|李园|梨园|竹园|松园|青青)/.test(name) && !/(食堂|餐厅|体育|超市|医院|教学)/.test(name)) return 'dorm';
      if (/(行政|办公|党委|校长|机关|校办|综合楼|招生|财务|人事|纪检|档案|校友|会议中心)/.test(name)) return 'admin';
      if (/(超市|商店|便利店|菜市场|快递|驿站|打印|理发|洗衣|浴室|澡堂|山庄|宾馆|酒店|招待所|银行|邮局|教工住宅|住宅|家属)/.test(name)) return 'life';
      if (/(医院|校医院|门诊|保健|保卫|公安|派出所|服务大厅|学生大厅|服务中心|接待|交通|停车|校门|大门)/.test(name)) return 'service';
      if (/(体育馆|体育场|田径场|运动场|操场|游泳|篮球|网球|排球|羽毛球|足球|剧场|音乐厅|博物馆|艺术|美术|礼堂|会堂|校史|纪念馆|学生活动|文化中心|电影|俱乐部|公园|花园|咖啡)/.test(name)) return 'leisure';
      if (/(图书馆|教学|学院|实验|科研|科技|信息|计算|工程|理学|人文|法学|经管|管理|外语|软件|电子|物理|化学|生物|医学|药学|建筑|机电|材料|楼$|馆$|院$|系$|中心$|研究所|重点实验室|讲堂|报告厅)/.test(name)) return 'study';
      return 'study';
    };
    const classifyTier = (name, area, isGate = false, isSports = false) => {
      if (isGate) {
        if (/(正门|主门|南门|北门|东门|西门|凌波门|牌楼|二校门|凯旋门|南大门|北大门|东大门|西大门)/.test(name)) return 1;
        return 2;
      }
      if (isSports) return area >= 7000 ? 1 : 2;
      if (/(图书馆|行政楼|博物馆|大礼堂|礼堂|主体育馆|卓尔体育馆|主楼|标志|世纪馆|校史馆|音乐厅)/.test(name) && name.length <= 12) return 1;
      if (/(食堂|体育馆|教学楼|学院|科技楼|人文馆|实验楼|综合楼|医院|中心|讲堂)/.test(name) || area >= 3600) return 2;
      return 3;
    };
    const polyCenter = (pts) => {
      let sx = 0, sz = 0;
      for (let i = 0; i < pts.length; i++) { sx += pts[i][0]; sz += pts[i][1]; }
      return pts.length ? [sx / pts.length, sz / pts.length] : [0, 0];
    };
    const polyArea = (pts) => {
      let s = 0;
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        s += a[0] * b[1] - b[0] * a[1];
      }
      return Math.abs(s) * 0.5;
    };

    const landmarks = [];
    const seen = [];
    const pushItem = (item) => {
      const lbl = cleanLbl(item.label);
      if (!isRealName(lbl)) return;
      const dup = seen.find((e) => e.label === lbl && Math.hypot(e.lx - item.lx, e.lz - item.lz) < 110);
      if (dup) {
        if (item.tier < dup.tier) dup.tier = item.tier;
        return;
      }
      const rec = { ...item, label: lbl, fullName: item.fullName || lbl };
      seen.push(rec);
      landmarks.push(rec);
    };

    // 1) 优先导入 MAP_TELEPORTS（可一键传送）
    const tpEntries = Object.entries(MAP_TELEPORTS || {});
    const tpByName = new Map();
    for (const [k, tp] of tpEntries) {
      if (!tp || !Number.isFinite(tp.x) || !Number.isFinite(tp.z)) continue;
      const nm = cleanLbl(tp.name);
      if (nm) tpByName.set(nm, k);
      if (!isRealName(nm)) continue;
      const isGate = /gate/i.test(k) || /门$/.test(nm);
      const isSp = /stadium|field|court/i.test(k) || /(体育场|田径场|运动场|操场)/.test(nm);
      pushItem({
        id: `tp_${k}`,
        label: nm,
        lx: tp.x,
        lz: tp.z,
        tpKey: k,
        tier: 1,
        cat: classifyCat(nm, isGate, isSp),
      });
    }

    // 2) 全部具名校门
    for (let i = 0; i < (plan.gates || []).length; i++) {
      const g = plan.gates[i];
      if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.z)) continue;
      const nm = cleanLbl(g.name);
      if (!isRealName(nm) || !/门/.test(nm)) continue;
      pushItem({
        id: `gate_${i}`,
        label: nm,
        lx: Math.round(g.x * 10) / 10,
        lz: Math.round(g.z * 10) / 10,
        tpKey: tpByName.get(nm) || null,
        tier: classifyTier(nm, 0, true, false),
        cat: 'service',
      });
    }

    // 3) 全部具名体育场/馆
    for (let i = 0; i < sanitizedStadiumSpecs.length; i++) {
      const st = sanitizedStadiumSpecs[i];
      if (!st || !Number.isFinite(st.cx) || !Number.isFinite(st.cz)) continue;
      const nm = cleanLbl(st.name);
      if (!isRealName(nm) || /_Stadium_\d+$/i.test(nm)) continue;
      pushItem({
        id: `stad_${i}`,
        label: nm,
        lx: Math.round(st.cx * 10) / 10,
        lz: Math.round(st.cz * 10) / 10,
        tpKey: tpByName.get(nm) || null,
        tier: 1,
        cat: 'leisure',
      });
    }

    // 4) 全部真实具名建筑（按面积降序，避免小附楼挤占大主楼位置）
    const namedBldgs = (plan.buildings || [])
      .filter((b) => b && Array.isArray(b.polyPts) && b.polyPts.length >= 3 && isRealName(cleanLbl(b.name)))
      .map((b) => ({ b, area: polyArea(b.polyPts), c: polyCenter(b.polyPts) }))
      .sort((a, b) => b.area - a.area);
    for (let i = 0; i < namedBldgs.length; i++) {
      const { b, area, c } = namedBldgs[i];
      const nm = cleanLbl(b.name);
      const isGate = /(牌楼|牌坊|门楼)$/.test(nm);
      const isSp = /(体育馆|体育场|游泳馆)/.test(nm);
      pushItem({
        id: b.id || `b_${i}`,
        label: nm,
        lx: Math.round(c[0] * 10) / 10,
        lz: Math.round(c[1] * 10) / 10,
        tpKey: tpByName.get(nm) || null,
        tier: classifyTier(nm, area, isGate, isSp),
        cat: classifyCat(nm, isGate, isSp),
      });
    }

    // 5) 具名湖泊（放入休闲 + 蓝色水体标）
    const roadLabels = [];
    const seenWater = new Set();
    for (const wb of (plan.waterBodies || [])) {
      if (!wb || !Array.isArray(wb.shorePts) || wb.shorePts.length < 3) continue;
      const nm = cleanLbl(wb.name);
      if (!isRealName(nm) || seenWater.has(nm)) continue;
      seenWater.add(nm);
      const [wx, wz] = polyCenter(wb.shorePts);
      roadLabels.push({ text: nm, wx: Math.round(wx * 10) / 10, wz: Math.round(wz * 10) / 10, rot: 0, isWater: true });
    }

    // 6) 校内最长具名主干道路名（最多 24 条，字向自动归正朝左到右）
    const roadLenByName = new Map();
    for (const r of (plan.roads || [])) {
      const nm = cleanLbl(r.name);
      if (!isRealName(nm) || !Array.isArray(r.pts) || r.pts.length < 2) continue;
      let len = 0;
      let bestSeg = null, bestSegLen = 0;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const ax = r.pts[i][0], az = r.pts[i][1];
        const bx = r.pts[i + 1][0], bz = r.pts[i + 1][1];
        const sl = Math.hypot(bx - ax, bz - az);
        len += sl;
        if (sl > bestSegLen) { bestSegLen = sl; bestSeg = [ax, az, bx, bz]; }
      }
      const prev = roadLenByName.get(nm);
      if (!prev || len > prev.totalLen) {
        roadLenByName.set(nm, {
          name: nm,
          totalLen: (prev?.totalLen || 0) + len,
          seg: (!prev || bestSegLen > prev.segLen) ? bestSeg : prev.seg,
          segLen: Math.max(prev?.segLen || 0, bestSegLen),
        });
      } else {
        prev.totalLen += len;
      }
    }
    const topRoads = [...roadLenByName.values()]
      .filter((r) => r.seg && r.totalLen >= 120)
      .sort((a, b) => b.totalLen - a.totalLen)
      .slice(0, 24);
    for (const r of topRoads) {
      const [ax, az, bx, bz] = r.seg;
      let rot = Math.atan2(bz - az, bx - ax);
      if (rot > Math.PI * 0.5) rot -= Math.PI;
      if (rot < -Math.PI * 0.5) rot += Math.PI;
      roadLabels.push({
        text: r.name,
        wx: Math.round((ax + bx) * 5) / 10,
        wz: Math.round((az + bz) * 5) / 10,
        rot: Math.round(rot * 1000) / 1000,
      });
    }

    // 7) 分类聚合 pois（严格对齐 GTA_MAP_FILTERS 7 档分类）
    const pois = { dorm: [], admin: [], study: [], dining: [], leisure: [], service: [], life: [] };
    for (const lm of landmarks) {
      if (pois[lm.cat]) pois[lm.cat].push(lm);
    }
    return { landmarks, pois, roadLabels };
  };
  const mapMeta = extractBaseMapMeta();
  const _bgGrayMats = [mats.outsideWallNear, mats.outsideRoofNear, mats.outsideWallFar, mats.outsideRoofFar].filter(Boolean);
  const _bgDayMist = new THREE.Color(0xcdd8e3);
  const _bgSunsetMist = new THREE.Color(0xd6c4ba);
  const _bgTmpMist = new THREE.Color();
  let _bgLastDay = -1;
  let _bgLastSun = -1;

  return {
    root,
    mapId: MAP_ID,
    mapName: MAP_NAME,
    bounds: MAP_BOUNDS,
    minimapBounds: MAP_MINIMAP_BOUNDS || MAP_BOUNDS,
    defaultSpawn: DEFAULT_SPAWN,
    teleports: MAP_TELEPORTS,
    mapLandmarks: mapMeta.landmarks,
    mapPois: mapMeta.pois,
    mapRoadLabels: mapMeta.roadLabels,
    minimapVectorData: {
      campusBoundary: plan.campusBoundary || [],
      campusEnclaves: plan.campusEnclaves || [],
      lawns: finalRegularizedLawns.length ? finalRegularizedLawns : (plan.complexLawns || []),
      waterBodies: plan.waterBodies || [],
      waterways: plan.waterways || [],
      stadiumSpecs,
      courtSpecs,
      sportsFields: sanitizedRawSportsFields,
      roads: smoothRoads,
      paths: smoothPaths,
      buildings: cleanPlanBuildings,
      gates: plan.gates || [],
      outsideRoads: outsideContext?._cleanedRoads || outsideContext?.roads || [],
      outsideWaters: outsideContext?.waters || [],
      outsideWaterways: outsideContext?.waterways || [],
      outsideBuildings: outsideContext?._keptBuildings || outsideContext?.buildings || [],
    },
    lawnSnapStats,
    roadClearance,
    colliders,
    pedestrianRoutes: ambientLife.pedestrianRoutes,
    pedestrianChatClusters: ambientLife.pedestrianChatClusters,
    pedestrianSeed: ambientLife.pedestrianSeed,
    getPedGroundY: ambientLife.getPedGroundY,
    trackStats: {
      buildings: builtCount,
      outsideBuildings: outBldgCount,
      lawns: finalRegularizedLawns.length || (plan.complexLawns || []).length,
      roads: smoothRoads.length,
      paths: smoothPaths.length,
      waterBodies: waterRecords.length,
      waterways: inWaterways.length,
      aquaticFlora: aquaticFloraCount,
      waterfowl: waterfowlCtrl?.count || 0,
      bridges: autoBridges.length + pathBridges.length,
      stadiums: stadiumSpecs.length,
      courts: courtSpecs.length,
      layoutSanitizeStats: {
        roads: roadBldgClean.stats,
        stadiumRoads: roadStadiumClean.stats,
        sports: sportsSanitized.stats,
        lawns: lawnSanitizeStats,
      },
      aveTrees: avePlaced,
      symTreesDropped: symDropped,
      satTrees: satPlaced,
      parkedCars: carRes.count || ambientLife.carCount,
      parkedBikes: registeredBikes || (ambientLife.bikeCount + ambientLife.scooterCount),
      parkedScooters: ambientLife.scooterCount,
      pedestrianRoutes: ambientLife.pedestrianRoutes.length,
      archDetails: archDetailStats,
      prefabs: prefabStats,
      l1Zones: l1Zones.mounted,
    },
    cozyTrees,
    getGroundY: () => Y_ASPHALT,
    getZoneName: typeof getZoneName === 'function' ? getZoneName : () => MAP_NAME,
    preRender: (renderer, scene, camera, budget) => {
      if (waterCtrl) waterCtrl.preRender(renderer, scene, camera, budget);
    },
    update: (dt, elapsed, envState) => {
      if (waterCtrl) waterCtrl.update(dt, elapsed, envState);
      if (waterfowlCtrl) waterfowlCtrl.update(dt, elapsed);
      const sunInt = envState?.sunInt;
      if (typeof sunInt === 'number' && _bgGrayMats.length) {
        const dA = THREE.MathUtils.clamp((sunInt - 0.75) / 1.1, 0, 1);
        const sunY = envState?.sunDir?.y;
        const sA = typeof sunY === 'number' ? dA * THREE.MathUtils.clamp((105 - sunY) / 35, 0, 1) : 0;
        if (Math.abs(dA - _bgLastDay) > 0.01 || Math.abs(sA - _bgLastSun) > 0.01) {
          _bgLastDay = dA;
          _bgLastSun = sA;
          _bgTmpMist.copy(_bgDayMist).lerp(_bgSunsetMist, sA);
          for (let i = 0; i < _bgGrayMats.length; i++) {
            const m = _bgGrayMats[i];
            m.emissive.copy(_bgTmpMist);
            m.emissiveIntensity = (m.userData?._baseEmissiveInt ?? 0.17) * dA;
          }
        }
      }
    },
    dispose: () => {
      if (waterCtrl && typeof waterCtrl.dispose === 'function') {
        try { waterCtrl.dispose(); } catch {}
      }
      if (waterfowlCtrl && typeof waterfowlCtrl.dispose === 'function') {
        try { waterfowlCtrl.dispose(); } catch {}
      }
      for (const dt of ownedDepthTexs) {
        try { dt.dispose(); } catch {}
      }
      ownedDepthTexs.length = 0;
    },
  };
}
