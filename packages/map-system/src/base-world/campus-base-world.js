/**
 * 全站通用高校 · Stage 3A 多源卫星高精度 3D 校园基座构建引擎（maps/_shared/campus-base-world.js）
 *
 * 汇总多校实测建校经验与 AGENTS.md 硬红线：
 *   1. 紧凑纯净矩形沙盘（紧贴 MAP_BOUNDS，无超大空旷地盘、无远山环）；
 *   2. 校外极简灰模（0xc5cbc7 底盘 + 0x9ca7b2/0xb1bcc7 纯几何体块，castShadow=false，零绿地、零树、零窗贴图）；
 *   3. 校内主地坪 + 官方飞地 + 4.0m 世界米制 UV + 自动开洞围墙（按校门与跨界道路自动切口）；
 *   4. 四源多时段卫星预编译尺规矢量草坪（CAMPUS_LAWN_MAT + 1.00m 等长花岗岩边石，0 盲撒绿篱）；
 *   5. 1.50m 精确建筑硬质散水带（消灭 1m 栅格啃墙锯齿与贴墙绿护城河）；
 *   6. 水彩生态水系（campus-water-shader 实时倒影 + 岸距水深 + 二阶斜接石砌驳岸 + 湖心岛）；
 *   7. 2D 布尔并集 + R=0.72m 步行圆角步径网（campus-ruler-paths.js）；
 *   8. Campus Open Suite 标准一级道路编译器（campus-roads-builder.js v3.1：任意夹角圆角、12 段圆弧路缘与工字砖人行道、标准标线）；
 *   9. 自动跨水汉白玉栏杆石桥（按单侧真实过水区间裁切，绝不超伸上干地人行道）；
 *  10. 标准 3D 运动场馆（campus-sports-kit.js：体育场跑道/球门/角旗 + 篮/排/网球场）；
 *  11. Stage 3A 诚实真实多边形白模建筑（含院落镂空、法线拆墙/顶、剔除底面、零屋顶设备、支持 whiteboxExcludeIds 与穿门洞口）；
 *  12. 统一水彩雕塑树（campus-cozy-trees.js：等距法向行道树 + 校内四源卫星 SAT_TREES，严禁入 6.2m 行道树廊道与视线廊道）；
 *  13. 全程调用 ensureCampus3to2SharedMaterials(root) 与学院路/清华 100% 同源着色。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createCozyTreeGroup } from '../../../world-kits/src/campus-cozy-trees.js';
import { ensureCampus3to2SharedMaterials } from '../../../world-kits/src/campus-foliage-3to2.js';
import { resetCampusCarRegistry, finalizeCampusCarRegistry } from '../../../world-kits/src/campus-cars.js';
import { resetCampusBikeRegistry, finalizeCampusBikeRegistry } from '../../../world-kits/src/campus-bikes.js';
import { buildClosedMiterBandGeo, buildOpenMiterBandGeo } from '../../../world-kits/src/campus-water-kit.js';
import { createPrefabKitBuilder } from '../../../world-kits/src/campus-prefab-kit.js';
import { buildMeteredGraniteCurbGeo, buildBooleanFilletedFootwayNetwork } from '../../../world-kits/src/campus-ruler-paths.js';
import { getSharedGraniteCurbMat } from '../../../world-kits/src/campus-lawn-curbs.js';
import { CAMPUS_ASPHALT_MAT, CAMPUS_CURB_GRAY_MAT } from '../../../world-kits/src/campus-materials.js';
import { sampleSatBiome } from '../../../world-kits/src/campus-sat-ground.js';
import {
  createCampusWaterController,
  getSharedUnderwaterGrassBedMat,
  buildMultiWaterDepthTex,
} from '../../../world-kits/src/campus-water-shader.js';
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
import { buildCampusPerimeterKit } from './campus-perimeter-kit.js';
import { populateCampusAmbientLife } from './campus-ambient-life.js';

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

function appendSimpleRibbons(targetGeos, lines, getWidth, yTop, capSegs = 6) {
  const seenCaps = new Map();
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
      const p0x = x0 + nx * hw, p0z = z0 + nz * hw;
      const p1x = x0 - nx * hw, p1z = z0 - nz * hw;
      const p2x = x1 - nx * hw, p2z = z1 - nz * hw;
      const p3x = x1 + nx * hw, p3z = z1 + nz * hw;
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
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (s.pIdx === ignorePIdx) continue;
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

  let outBldgCount = 0;
  if (outsideContext) {
    // 校外紧邻水系（仅作地理辨识，零校外绿地）
    const owGeos = [];
    for (const w of (outsideContext.waters || [])) {
      const g = buildFlatPolySlabGeo(w.p, w.o || null, Y_OUT_WATER, null);
      if (g) owGeos.push(g);
    }
    appendSimpleRibbons(owGeos, outsideContext.waterways || [], (w) => w.w || 6.0, Y_OUT_WATER, 6);
    addMergedLayer(outGroup, `${prefix}_OutsideWater`, owGeos, mats.outsideWater, {
      isWater: true, receiveShadow: false, noBuildingFade: true,
    });

    // 校外紧邻城市道路（严格裁切于 MAP_BOUNDS）
    const orGeos = [];
    appendSimpleRibbons(orGeos, outsideContext.roads || [], (r) => r.w || 9.0, Y_OUT_ROAD, 6);
    addMergedLayer(outGroup, `${prefix}_OutsideRoads`, orGeos, mats.outsideRoad, {
      receiveShadow: false, noBuildingFade: true,
    });

    // 校外极简灰模建筑（castShadow=false，近/远 2 档，法线拆墙/顶，剔除底面）
    const nearW = { pos: [], norm: [], uv: [] }, nearR = { pos: [], norm: [], uv: [] };
    const farW = { pos: [], norm: [], uv: [] }, farR = { pos: [], norm: [], uv: [] };
    for (const b of (outsideContext.buildings || [])) {
      if (!Array.isArray(b.p) || b.p.length < 3) continue;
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
  const smoothRoads = (plan.roads || [])
    .filter((r) => Array.isArray(r.pts) && r.pts.length >= 2)
    .map((r) => ({ ...r, pts: smoothRoadPts(r.pts) }));
  const smoothPaths = (plan.paths || [])
    .filter((p) => Array.isArray(p.pts) && p.pts.length >= 2)
    .map((p) => ({ ...p, pts: simplifyPolylineDP(p.pts, 0.35) }));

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
  if (perimeterSpec && Array.isArray(perimeterSpec.secondaryGates)) {
    for (const sg of perimeterSpec.secondaryGates) {
      if (!sg || !Number.isFinite(sg.x) || !Number.isFinite(sg.z)) continue;
      wallOpenings.push({
        x: sg.x,
        z: sg.z,
        halfGap: Math.max(11.0, (Number(sg.clearHalfW) || 6.5) + (Number(sg.pierW) || 1.6) + (sg.hasSidePortals !== false ? 4.8 : 1.5)),
        distTol: 16.0,
      });
    }
  }
  if (perimeterSpec) {
    buildCampusPerimeterKit({
      parent: envGroup,
      prefix,
      boundaryPts: plan.campusBoundary,
      enclaves: plan.campusEnclaves || [],
      wallOpenings,
      yGround: Y_GROUND,
      yEnclave: Y_ENCLAVE,
      perimeterSpec,
      addCollider,
    });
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

  // 预计算水体记录
  const waterRecords = (plan.waterBodies || [])
    .filter((wb) => Array.isArray(wb.shorePts) && wb.shorePts.length >= 3)
    .map((wb) => {
      const shore = ensurePositiveAreaXZ(smoothClosedPoly(wb.shorePts, 0.18, 3.0));
      const islands = (wb.islands || []).filter((isl) => isl.length >= 3).map((isl) => ensurePositiveAreaXZ(smoothClosedPoly(isl, 0.18, 2.8)));
      return { ...wb, shore, islands, bbox: polyBBox(shore), islandBBoxes: islands.map(polyBBox) };
    });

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

    // C2) Block-Lawn v6.0：用真实建成人行道背缘 + 建筑散水外沿（1.50m 散水 + 0.24m 道牙 = 1.74m）对全部街坊草坪做 0.00m 平行偏移吸附！
    let finalLawnItems = lawnItemsRaw;
    if (lawnItemsRaw.length > 0 && boundaryEdges.length > 0) {
      const snappedRes = snapLawnsToParallelConstraints(lawnItemsRaw, boundaryEdges, {
        buildings: plan.buildings || [],
        apronPad: 1.74,
        maxRoadDist: 3.4,
        maxApronDist: 2.5,
        minAlignCos: 0.86,
      });
      finalLawnItems = snappedRes.lawns;
      lawnSnapStats = snappedRes.stats;
    }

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
        if (g) lawnGeos.push(g);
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
        if (g) lawnGeos.push(g);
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
  for (const b of (plan.buildings || [])) {
    if (excludedIds.has(b.id) || !Array.isArray(b.polyPts) || b.polyPts.length < 3) continue;
    const pts = ensurePositiveAreaXZ(cleanPolyPts(b.polyPts, 0.25));
    if (pts.length < 3) continue;
    const band = buildClosedMiterBandGeo(pts, -1.50, 0.05, Y_GROUND, Y_APRON);
    if (band) apronGeos.push(band);
  }
  addMergedLayer(envGroup, `${prefix}_BuildingAprons`, apronGeos, mats.apronConcrete, { noBuildingFade: true });

  // ========================
  // E. 校内水系（campus-water-shader 实时倒影 + 阶梯石砌驳岸）
  // ========================
  let waterCtrl = null;
  const ownedDepthTexs = [];
  const inWaterways = (plan.waterways || []).filter((w) => Array.isArray(w.pts) && w.pts.length >= 2);
  if (waterRecords.length > 0 || inWaterways.length > 0) {
    waterCtrl = createCampusWaterController({ fogNear: 1200.0, fogFar: 4600.0 });
    const waterGeos = [];
    const waterBedGeos = [];
    const islandGeos = [];
    const bankGeos = [];
    let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
    for (const wb of waterRecords) {
      const wg = buildFlatPolySlabGeo(wb.shore, wb.islands.length ? wb.islands : null, Y_WATER, null);
      if (wg) waterGeos.push(wg);
      const bg = buildFlatPolySlabGeo(wb.shore, wb.islands.length ? wb.islands : null, Y_WATER_BED, null);
      if (bg) waterBedGeos.push(bg);
      const lower = buildClosedMiterBandGeo(wb.shore, -0.30, 0.42, Y_GROUND - 0.1, Y_WATER + 0.02);
      if (lower) bankGeos.push(paintGeoColor(lower, 0x7e888d));
      const cap = buildClosedMiterBandGeo(wb.shore, -0.04, 0.42, Y_WATER + 0.02, Y_BANK_TOP);
      if (cap) bankGeos.push(paintGeoColor(cap, 0xd8d3c8));
      for (const isl of wb.islands) {
        const ig = buildFlatPolySlabGeo(isl, null, Y_ISLAND, Y_WATER);
        if (ig) islandGeos.push(ig);
        const ib = buildClosedMiterBandGeo(isl, -0.32, 0.10, Y_GROUND - 0.1, Y_BANK_TOP);
        if (ib) bankGeos.push(paintGeoColor(ib, 0xcac5ba));
      }
      if (wb.bbox.minX < wMinX) wMinX = wb.bbox.minX;
      if (wb.bbox.maxX > wMaxX) wMaxX = wb.bbox.maxX;
      if (wb.bbox.minZ < wMinZ) wMinZ = wb.bbox.minZ;
      if (wb.bbox.maxZ > wMaxZ) wMaxZ = wb.bbox.maxZ;
    }
    if (inWaterways.length) {
      appendSimpleRibbons(waterGeos, inWaterways, (w) => w.width || 5.5, Y_WATER, 8);
      appendSimpleRibbons(waterBedGeos, inWaterways, (w) => w.width || 5.5, Y_WATER_BED, 8);
      for (const ww of inWaterways) {
        const hw = (ww.width || 5.5) * 0.5;
        for (const [px, pz] of ww.pts) {
          if (px - hw < wMinX) wMinX = px - hw; if (px + hw > wMaxX) wMaxX = px + hw;
          if (pz - hw < wMinZ) wMinZ = pz - hw; if (pz + hw > wMaxZ) wMaxZ = pz + hw;
        }
        if (hw >= 1.8) {
          for (const side of [-1, 1]) {
            const lOff = side > 0 ? hw : -(hw + 0.38);
            const rOff = side > 0 ? hw + 0.38 : -hw;
            const bg = buildOpenMiterBandGeo(ww.pts, lOff, rOff, Y_GROUND - 0.1, Y_BANK_TOP);
            if (bg) bankGeos.push(paintGeoColor(bg, 0xc8c3b8));
          }
        }
      }
    }
    const bedMesh = addMergedLayer(envGroup, `${prefix}_WaterBed`, waterBedGeos, getSharedUnderwaterGrassBedMat(), {
      receiveShadow: true, noBuildingFade: true,
    });
    addMergedLayer(envGroup, `${prefix}_PondIslands`, islandGeos, mats.islandLawn, { noBuildingFade: true });
    addMergedLayer(envGroup, `${prefix}_WaterBankRevetment`, bankGeos, mats.waterBankVertex, {
      keepColor: true, noBuildingFade: true,
    });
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
      const depthTex = buildMultiWaterDepthTex(`${MAP_ID}_water_depth_v1`, bounds, {
        waterRecords,
        waterways: inWaterways,
        bridges: [...autoBridges, ...pathBridges],
        texSize: 1024,
        foamScale: 0.24,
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
    }
  }

  // 建筑空间网格（供人行道/树阵净空查询）
  const bldgCell = 30;
  const bldgGrid = new Map();
  for (const b of (plan.buildings || [])) {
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

  // 运动场包围盒
  const sportsBBoxes = [];
  for (const sp of (plan.sportsFields || [])) {
    if (sp.polyPts?.length >= 3) sportsBBoxes.push(polyBBox(sp.polyPts));
  }
  for (const st of (plan.stadiumSpecs || [])) {
    const r = Math.max(st.outerW || 96, st.outerD || 170) * 0.55;
    sportsBBoxes.push({ minX: st.cx - r, maxX: st.cx + r, minZ: st.cz - r, maxZ: st.cz + r });
  }
  for (const cr of (plan.courtSpecs || [])) {
    const r = Math.max(cr.padW || cr.w || 20, cr.padD || cr.d || 32) * 0.55;
    sportsBBoxes.push({ minX: cr.cx - r, maxX: cr.cx + r, minZ: cr.cz - r, maxZ: cr.cz + r });
  }
  const inAnySports = (x, z, pad = 2.0) => {
    for (let i = 0; i < sportsBBoxes.length; i++) {
      const s = sportsBBoxes[i];
      if (x >= s.minX - pad && x <= s.maxX + pad && z >= s.minZ - pad && z <= s.maxZ + pad) return true;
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
      isBlockedCurb: (mx, mz) => isWet(mx, mz) || roadIndex.nearAny(mx, mz, 0.4),
    });
  }

  // ========================
  // G. Campus Open Suite 标准一级道路编译器 v3.1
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
    const endCurbGeos = [];
    const endCurbH = Math.max(0.08, Y_ROAD_CURB - Y_GROUND);
    for (const de of roadDeadEnds) {
      if (de.width < 5.0 || de.isStone) continue;
      if (distPtCampusWall(de.x, de.z) <= 5.5) continue;
      if (isNearGate(de.x, de.z)) continue;
      if (isInWaterBody(de.x, de.z)) continue;
      if (portalPts.some((pt) => Math.hypot(de.x - pt[0], de.z - pt[1]) <= 6.0)) continue;
      if (verifiedCulPts.some((pt) => Math.hypot(de.x - pt[0], de.z - pt[1]) <= 6.0)) continue;
      const g = new THREE.BoxGeometry(ROAD_CURB_W, endCurbH, de.hw * 2 + ROAD_CURB_W * 2);
      g.rotateY(-Math.atan2(de.uz, de.ux));
      g.translate(de.x - de.ux * (ROAD_CURB_W * 0.5), Y_GROUND + endCurbH * 0.5, de.z - de.uz * (ROAD_CURB_W * 0.5));
      endCurbGeos.push(g);
    }
    addMergedLayer(envGroup, `${prefix}_RoadEndCurbs`, endCurbGeos, getSharedGraniteCurbMat(), { receiveShadow: true, noBuildingFade: true });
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
  // I. 标准 3D 运动场馆（campus-sports-kit.js）
  // ========================
  const upgradedSportsIds = new Set(plan.upgradedSportsIds || []);
  const stadiumSpecs = plan.stadiumSpecs || [];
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
  const courtSpecs = plan.courtSpecs || [];
  for (let i = 0; i < courtSpecs.length; i++) {
    const cr = courtSpecs[i];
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
        ...(Number.isFinite(cr.padW) ? { padW: cr.padW } : {}),
        ...(Number.isFinite(cr.padD) ? { padD: cr.padD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withHoops: true, withFence: false,
      });
    } else if (cr.kind === 'tennis') {
      addStandardTennisCourt(envGroup, {
        ...common,
        ...(Number.isFinite(cr.padW) ? { padW: cr.padW } : {}),
        ...(Number.isFinite(cr.padD) ? { padD: cr.padD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withNet: true, withChair: false,
      });
    } else if (cr.kind === 'volleyball') {
      addStandardVolleyballCourt(envGroup, {
        ...common,
        ...(Number.isFinite(cr.padW) ? { padW: cr.padW } : {}),
        ...(Number.isFinite(cr.padD) ? { padD: cr.padD } : {}),
        ...(Number.isFinite(cr.courtW) ? { courtW: cr.courtW } : {}),
        ...(Number.isFinite(cr.courtL) ? { courtL: cr.courtL } : {}),
        withNet: true,
      });
    } else if (cr.kind === 'football') {
      const fPadW = Number.isFinite(cr.padW) ? cr.padW : 28;
      const fPadD = Number.isFinite(cr.padD) ? cr.padD : 46;
      addStandardSmallFootballPitch(envGroup, {
        ...common,
        padW: fPadW,
        padD: fPadD,
        pitchW: Number.isFinite(cr.pitchW) ? cr.pitchW : Math.max(16, fPadW - 4),
        pitchL: Number.isFinite(cr.pitchL) ? cr.pitchL : Math.max(26, fPadD - 6),
      });
    }
  }
  // 其余未升级 OSM 副球场（零重叠渲染）
  const trackGeos = [], pitchGeos = [], courtBlueGeos = [], courtGreenGeos = [];
  for (const sp of (plan.sportsFields || [])) {
    if (upgradedSportsIds.has(sp.id) || !Array.isArray(sp.polyPts) || sp.polyPts.length < 3) continue;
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
    const streetWallBkt = { pos: [], norm: [], col: [] };
    const streetFacades = perimeterSpec?.streetFacades || null;
    const gateGeos = [];
    builtCount = 0;

    for (const b of (plan.buildings || [])) {
      if (excludedIds.has(b.id) || !Array.isArray(b.polyPts) || b.polyPts.length < 3) continue;
      if (walkthroughGateIds.has(b.id)) {
        gateGeos.push(...buildWhiteboxGateArchGeos(b, Y_GROUND));
        builtCount++;
        continue;
      }
      const sf = streetFacades && b.id ? streetFacades[b.id] : null;
      const h = Math.max(3.6, Math.min(130, Number(sf?.height ?? b.height) || 12.0));
      const cat = wallBuckets[b.category] ? b.category : 'academic';
      const bodyGeo = buildFlatPolySlabGeo(b.polyPts, b.holes || null, Y_BLDG_ROOF_BASE + h, Y_GROUND - 0.1);
      if (!bodyGeo) continue;
      if (sf && Number.isFinite(sf.wallHex)) {
        const tmpWall = { pos: [], norm: [], uv: [] };
        splitWallAndRoof(bodyGeo, tmpWall, cat === 'historic' ? roofHistoric : roofModern);
        const baseC = new THREE.Color(sf.wallHex);
        for (let vi = 0; vi < tmpWall.pos.length; vi += 3) {
          const vy = tmpWall.pos[vi + 1];
          const nx = tmpWall.norm[vi], nz = tmpWall.norm[vi + 2];
          // 柔和垂直明暗与朝向水彩微调，杜绝平涂塑料感
          const hFrac = Math.max(0, Math.min(1, (vy - Y_GROUND) / Math.max(4, h)));
          const orientMul = 0.96 + 0.04 * (nx * 0.6 + nz * 0.4);
          const gradMul = (0.94 + 0.09 * hFrac) * orientMul;
          streetWallBkt.pos.push(tmpWall.pos[vi], vy, tmpWall.pos[vi + 2]);
          streetWallBkt.norm.push(nx, tmpWall.norm[vi + 1], nz);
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
      sGeo.setAttribute('color', new THREE.Float32BufferAttribute(streetWallBkt.col, 3));
      sGeo.computeBoundingSphere();
      const sMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.0,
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
    archDetailStats = options.enableArchDetails === false
      ? { detailedCount: 0, slopedCount: 0, meshCount: 0 }
      : buildSatelliteBuildingDetails(bldgGroup, plan.buildings, {
          groundY: Y_GROUND,
          roofBaseY: Y_BLDG_ROOF_BASE,
          excludedIds,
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
  const l1Zones = typeof mountRegisteredZones === 'function'
    ? mountRegisteredZones(root, { mats, addCollider, addCozyTree, excludedIds })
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
    return false;
  };

  const treeCell = 10;
  const placedTreeGrid = new Map();
  const canPlaceTree = (x, z, minD, roadPad, allowNearPath) => {
    if (!isInsideAnyCampus(x, z)) return false;
    if (inVista(x, z) || nearAnyGate(x, z, 11.5)) return false;
    if (isWet(x, z) || waterwayIndex.nearAny(x, z, 1.8)) return false;
    if (nearAnyBuilding(x, z, 3.6)) return false;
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

  // K1) 等距法向行道树（一级旗舰/二级礼仪干道严格双侧镜像成对种植，单侧受阻不静默破对称）
  const avePalette = options.avenuePalette || ['huai', 'ginkgo', 'sycamore'];
  let avePlaced = 0;
  let symDropped = 0;
  for (const r of smoothRoads) {
    const w = r.width || 7.0;
    if (w < 6.4) continue;
    const spec = getSidewalkSpec(r);
    const strictPair = spec.grade === 'flagship' || spec.grade === 'secondary_ave';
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
        const spPair = avePalette[Math.floor(hPair * avePalette.length) % avePalette.length];
        const treeH = +(9.4 + hPair * 2.0).toFixed(2);
        const treeR = +(3.5 + hPair * 0.6).toFixed(2);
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

  // K2) 校内四源多时段卫星真实乔木（严禁侵入道路双侧 6.2m 行道树廊道）
  let satPlaced = 0;
  const satBiome = typeof satFoliage?.getSatBiomeGrid === 'function' ? satFoliage.getSatBiomeGrid() : null;
  const satTrees = Array.isArray(satFoliage?.SAT_TREES) ? satFoliage.SAT_TREES : [];
  const satSpecies = satFoliage?.SAT_SPECIES || ['huai', 'ginkgo', 'cedar', 'oil_pine', 'willow', 'maple'];
  for (let i = 0; i < satTrees.length; i++) {
    const [tx, tz, sc, spIdx] = satTrees[i];
    if (roadIndex.nearAny(tx, tz, 6.2)) continue;
    const sp = satSpecies[spIdx] || 'huai';
    const isConifer = sp === 'cedar' || sp === 'oil_pine' || sp === 'cypress';
    const inIsl = waterRecords.some((wb) => wb.islands.some((isl) => ptInPolyXZ(tx, tz, isl)));
    const bm = satBiome ? sampleSatBiome(satBiome, tx, tz) : 1;
    const baseY = inIsl ? Y_ISLAND : (bm >= 1 ? Y_LAWN : Y_GROUND);
    const hBase = isConifer ? 11.4 : (sp === 'willow' ? 9.4 : 10.6);
    const rBase = sp === 'willow' ? 4.0 : (isConifer ? 3.7 : 3.9);
    const minD = sc > 1.22 ? 6.2 : (sc > 1.04 ? 5.2 : 4.4);
    const ok = commitTree({
      species: sp,
      x: tx, z: tz,
      base: baseY,
      height: +(hBase * sc).toFixed(2),
      crownR: +(rBase * Math.pow(sc, 0.85)).toFixed(2),
    }, minD, 6.2, false);
    if (ok) satPlaced++;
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

  const ambientLife = populateCampusAmbientLife({
    root,
    prefix,
    mapId: MAP_ID,
    smoothRoads,
    smoothPaths,
    gates: plan.gates || [],
    crosswalkSpecs: plan.crosswalkSpecs || [],
    defaultSpawn: DEFAULT_SPAWN,
    getSidewalkSpec,
    isInsideAnyCampus,
    nearAnyBuilding,
    inAnySports,
    isWet,
    waterwayIndex,
    roadIndex,
    pathIndex,
    placedTreeGrid,
    treeCell,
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
    for (let i = 0; i < (plan.stadiumSpecs || []).length; i++) {
      const st = plan.stadiumSpecs[i];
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
    lawnSnapStats,
    colliders,
    pedestrianRoutes: ambientLife.pedestrianRoutes,
    pedestrianChatClusters: ambientLife.pedestrianChatClusters,
    pedestrianSeed: ambientLife.pedestrianSeed,
    getPedGroundY: ambientLife.getPedGroundY,
    trackStats: {
      buildings: builtCount,
      outsideBuildings: outBldgCount,
      lawns: lawnItemsRaw.length || (plan.complexLawns || []).length,
      roads: smoothRoads.length,
      paths: smoothPaths.length,
      waterBodies: waterRecords.length,
      waterways: inWaterways.length,
      bridges: autoBridges.length + pathBridges.length,
      stadiums: stadiumSpecs.length,
      courts: courtSpecs.length,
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
      for (const dt of ownedDepthTexs) {
        try { dt.dispose(); } catch {}
      }
      ownedDepthTexs.length = 0;
    },
  };
}
