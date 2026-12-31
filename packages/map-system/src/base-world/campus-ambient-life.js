/**
 * 全站通用高校 Stage 3A · 真实交通规划级载具泊位（汽车 / 共享单车 / 电动踏板车）与动态行人生成器
 * (demo3d/maps/_shared/campus-ambient-life.js · v2.0 真实泊车规则重构版)
 *
 * 严格遵循中国高校真实交通组织与停车规则（CJJ 37 / GB 51149 + 清华/北航实景规范）：
 * 1. 【机动车（汽车）三大真实泊车规则】：
 *    - 严禁在 <7.8m 双向窄车行道中间违停堵路！严禁逆向停放！严禁距路口/斑马线/校门过近！
 *    - Mode A（宽干道路侧平行泊位）：仅限 width >= 7.8m 宽敞道路平直段，车身严格紧贴右侧路缘内侧
 *      （latOffset = hw - 1.15m，外轮距路缘仅 ~0.23m，保留 >=5.5m 双向会车净宽），严格遵守中国靠右顺向停放
 *      （右缘 side=+1 车头朝 +u，左缘 side=-1 车头朝 -u），2–4 车位成组并自动绘制白色路侧停车泊位框！
 *    - Mode B（建筑侧翼 / 硬化空坪 90° 垂直停车排）：沿教学楼/办公楼/体育馆/食堂等建筑长直外墙外硬化空坪
 *      成排布置 3–6 个 90° 垂直车位（2.50m×5.20m 白色 U 型标线），全部「倒车入库、车头统一朝外面向出车通道」；
 *      这也是 5.4m 窄路与零车行道院校的主力合法停车区！
 *    - Mode C（紧凑院校入口侧翼泊车坪兜底）：确保全站每校都有合法白线停车位与可驾驶车辆，零路中违停。
 *
 * 2. 【非机动车（自行车 & 电动踏板车）真实并排停放规则】：
 *    - 彻底废除「一字长蛇纵排堵在窄人行道中间」！全面采用「并排横停 / 60° 鱼骨斜停 + 白色非机动车停放框」！
 *    - Mode 1（主力 65–75% · 建筑前坪/侧翼集中停放区）：读取真实建筑长直外墙（避开墙中入口门与 1.5m 散水），
 *      在硬化地坪划出 2.10m 深白色非机动车停放区框，单车（0.78m 横距）与电动车（0.98m 横距）分框独立成排，
 *      90° 垂直并排、车尾靠建筑侧、车头（+Z 车把/车篮/前大灯）统一朝外面向广场与通道！
 *    - Mode 2（补充 25–35% · 宽人行道外缘设施带 60° 鱼骨斜停）：仅限 swW >= 2.50m 的宽人行道（绝不堵窄人行道！），
 *      紧贴人行道外侧树池/绿化带一侧划出 1.45m 宽白色停车框，保证内侧 >=1.45m 畅通步行带；车尾靠外缘、
 *      车头统一 60° 鱼骨斜向通道/行进侧，单车与电摩分排分区！
 *    - Mode 3（紧凑无宽路无建筑空坪兜底）：在步径/广场侧翼硬化面划设 90° 并排白线非机动车框，100% 同时保障单车与电动车。
 *
 * 3. 【合批性能与防闪红线】：
 *    - 汽车复用 createCampusCar（finalizeCampusCarRegistry 合批 9 DC）；
 *    - 单车/电摩复用 addCampusBikesBatch（4–8 DC）；
 *    - 全校所有白色停车位标线合批为单一静态 Mesh（1 DrawCall，抬高 19mm 非共面防闪）。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createCampusCar, CAMPUS_CAR_PALETTE } from '../../../world-kits/src/campus-cars.js';
import {
  addCampusBikesBatch,
  CAMPUS_BIKE_PALETTE,
  CAMPUS_SCOOTER_PALETTE,
} from '../../../world-kits/src/campus-bikes.js';
import { XYL_ROAD_MARKING_WHITE_MAT } from '../../../world-kits/src/campus-materials.js';
import { ROAD_CURB_W } from './campus-road-scale.js';

function hashStr(s) {
  let h = 2166136261 >>> 0;
  const str = String(s || 'campus');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 20261219;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ptInPolyXZ(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function distSqPtSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function buildRoadSegList(roads) {
  const list = [];
  for (let ri = 0; ri < (roads || []).length; ri++) {
    const r = roads[ri];
    const pts = r.pts || [];
    const halfW = (r.width || 7.0) * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      list.push({
        ri,
        ax: a[0],
        az: a[1],
        bx: b[0],
        bz: b[1],
        minX: Math.min(a[0], b[0]),
        maxX: Math.max(a[0], b[0]),
        minZ: Math.min(a[1], b[1]),
        maxZ: Math.max(a[1], b[1]),
        halfW,
        len,
      });
    }
  }
  return list;
}

// =========================================================================
// 轻量级白色停车位标线收集器（全校合批为 1 个 Mesh / 1 DrawCall，零 Z-fighting）
// =========================================================================
function createParkingMarkingBuilder() {
  const pos = [];
  const norm = [];
  const uv = [];

  // 沿 (x0,z0)→(x1,z1) 绘制宽 lineW、高程 y 的水平白漆标线带（严格 +Y 法线）
  const addLineSeg = (x0, z0, x1, z1, y, lineW = 0.11) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) return;
    const hw = lineW * 0.5;
    const nx = (-dz / len) * hw;
    const nz = (dx / len) * hw;
    const ax = x0 + nx, az = z0 + nz;
    const bx = x0 - nx, bz = z0 - nz;
    const cx = x1 - nx, cz = z1 - nz;
    const ex = x1 + nx, ez = z1 + nz;
    // 确保逆时针绕序向上 (+Y)
    const crossY = (cz - az) * (bx - ax) - (cx - ax) * (bz - az);
    if (crossY >= 0) {
      pos.push(ax, y, az, cx, y, cz, bx, y, bz, ax, y, az, ex, y, ez, cx, y, cz);
    } else {
      pos.push(ax, y, az, bx, y, bz, cx, y, cz, ax, y, az, cx, y, cz, ex, y, ez);
    }
    for (let k = 0; k < 6; k++) norm.push(0, 1, 0);
    uv.push(0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1);
  };

  // 绘制旋转矩形白框（中心 cx,cz，沿 tangent (tx,tz) 半长 hL，沿 outward (nx,nz) 半宽 hW）
  const addRectFrame = (cx, cz, tx, tz, nx, nz, hL, hW, y, lineW = 0.11, openFront = false) => {
    const p00x = cx - tx * hL - nx * hW, p00z = cz - tz * hL - nz * hW; // 后左
    const p10x = cx + tx * hL - nx * hW, p10z = cz + tz * hL - nz * hW; // 后右
    const p11x = cx + tx * hL + nx * hW, p11z = cz + tz * hL + nz * hW; // 前右
    const p01x = cx - tx * hL + nx * hW, p01z = cz - tz * hL + nz * hW; // 前左
    addLineSeg(p00x, p00z, p10x, p10z, y, lineW); // 后沿底线
    addLineSeg(p00x, p00z, p01x, p01z, y, lineW); // 左侧边线
    addLineSeg(p10x, p10z, p11x, p11z, y, lineW); // 右侧边线
    if (!openFront) {
      addLineSeg(p01x, p01z, p11x, p11z, y, lineW); // 前沿封口线
    }
  };

  // 绘制一排 90° 垂直机动车停车位 U 型标线（沿 tangent 方向 count 个车位，每个宽 stallW、深 stallD，开口朝向 +n）
  const addPerpCarRow = (startX, startZ, tx, tz, nx, nz, count, stallW, stallD, y) => {
    const totalW = count * stallW;
    const hD = stallD * 0.5;
    const bx0 = startX - nx * hD, bz0 = startZ - nz * hD;
    const bx1 = bx0 + tx * totalW, bz1 = bz0 + tz * totalW;
    addLineSeg(bx0, bz0, bx1, bz1, y, 0.12); // 后沿连通底线
    for (let i = 0; i <= count; i++) {
      const sx = bx0 + tx * (i * stallW);
      const sz = bz0 + tz * (i * stallW);
      addLineSeg(sx, sz, sx + nx * stallD, sz + nz * stallD, y, 0.12); // 垂直分隔线
    }
  };

  // 绘制路侧平行机动车停车泊位框（单车位 5.80m×2.15m，靠路缘侧为底线、车道侧为分段虚线感）
  const addParallelCarStall = (cx, cz, ux, uz, curbNx, curbNz, stallL, stallW, y) => {
    const hL = stallL * 0.5;
    const hW = stallW * 0.5;
    // 路缘侧与两端实线
    const c0x = cx - ux * hL + curbNx * hW, c0z = cz - uz * hL + curbNz * hW;
    const c1x = cx + ux * hL + curbNx * hW, c1z = cz + uz * hL + curbNz * hW;
    const r0x = cx - ux * hL - curbNx * hW, r0z = cz - uz * hL - curbNz * hW;
    const r1x = cx + ux * hL - curbNx * hW, r1z = cz + uz * hL - curbNz * hW;
    addLineSeg(c0x, c0z, r0x, r0z, y, 0.11); // 后端白线
    addLineSeg(c1x, c1z, r1x, r1z, y, 0.11); // 前端白线
    // 临车道侧三段清晰白色泊位边线
    for (const [f0, f1] of [[0.0, 0.28], [0.36, 0.64], [0.72, 1.0]]) {
      addLineSeg(
        r0x + (r1x - r0x) * f0, r0z + (r1z - r0z) * f0,
        r0x + (r1x - r0x) * f1, r0z + (r1z - r0z) * f1,
        y, 0.11
      );
    }
  };

  const flush = (parent, name) => {
    if (pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, XYL_ROAD_MARKING_WHITE_MAT);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.noBuildingFade = true;
    parent.add(mesh);
    return mesh;
  };

  return { addLineSeg, addRectFrame, addPerpCarRow, addParallelCarStall, flush };
}

export function populateCampusAmbientLife({
  root,
  prefix,
  mapId,
  smoothRoads = [],
  smoothPaths = [],
  buildings = [],
  gates = [],
  crosswalkSpecs = [],
  defaultSpawn = null,
  getSidewalkSpec,
  isInsideAnyCampus,
  isOnCampusLawn = null,
  nearAnyBuilding,
  inAnySports,
  isWet,
  waterwayIndex,
  roadIndex,
  pathIndex,
  placedTreeGrid,
  treeCell = 10,
  noParkingZones = [],
  Y = {},
  hasRaisedSidewalks = true,
  enableCars = true,
  enableBikes = true,
  enablePedestrians = true,
}) {
  const Y_GROUND = Y.ground ?? 0.0;
  const Y_FOOTWAY = Y.footway ?? 0.174;
  const Y_ASPHALT = Y.asphalt ?? 0.214;
  const Y_SIDEWALK = Y.sidewalk ?? 0.300;
  const MARK_LIFT = 0.019; // 与全站 Y_ROAD_MARK - Y_ASPHALT 严格一致的 19mm 非共面防闪间距

  const seed = hashStr(mapId || prefix || 'campus');
  const rnd = mulberry32(seed);

  const ambientGrp = new THREE.Group();
  ambientGrp.name = `${prefix}_AmbientVehicles`;
  ambientGrp.userData.noBuildingFade = true;
  root.add(ambientGrp);

  const markBuilder = createParkingMarkingBuilder();

  const allRoadSegs = buildRoadSegList(smoothRoads);
  const segGrid = new Map();
  const SEG_CELL = 30;
  for (const seg of allRoadSegs) {
    const x0 = Math.floor((seg.minX - 18) / SEG_CELL);
    const x1 = Math.floor((seg.maxX + 18) / SEG_CELL);
    const z0 = Math.floor((seg.minZ - 18) / SEG_CELL);
    const z1 = Math.floor((seg.maxZ + 18) / SEG_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = `${cx},${cz}`;
        let arr = segGrid.get(k);
        if (!arr) { arr = []; segGrid.set(k, arr); }
        arr.push(seg);
      }
    }
  }

  const nearOtherRoad = (ownRi, x, z, pad = 7.0) => {
    const arr = segGrid.get(`${Math.floor(x / SEG_CELL)},${Math.floor(z / SEG_CELL)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.ri === ownRi) continue;
      const lim = s.halfW + pad;
      if (x < s.minX - lim || x > s.maxX + lim || z < s.minZ - lim || z > s.maxZ + lim) continue;
      if (distSqPtSeg(x, z, s.ax, s.az, s.bx, s.bz) <= lim * lim) return true;
    }
    return false;
  };

  const nearTree = (x, z, minD = 2.0) => {
    if (!placedTreeGrid) return false;
    const cx = Math.floor(x / treeCell);
    const cz = Math.floor(z / treeCell);
    const r2 = minD * minD;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = placedTreeGrid.get(`${cx + dx},${cz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const ddx = arr[i][0] - x;
          const ddz = arr[i][1] - z;
          if (ddx * ddx + ddz * ddz < r2) return true;
        }
      }
    }
    return false;
  };

  const nearGate = (x, z, pad = 14.0) => {
    const p2 = pad * pad;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const dx = x - g.x;
      const dz = z - g.z;
      if (dx * dx + dz * dz < p2) return true;
    }
    return false;
  };

  const nearCrosswalk = (x, z, pad = 8.0) => {
    const p2 = pad * pad;
    for (let i = 0; i < crosswalkSpecs.length; i++) {
      const c = crosswalkSpecs[i];
      if (!c) continue;
      const cx = Array.isArray(c) ? c[0] : (Number.isFinite(c.x) ? c.x : c.cx);
      const cz = Array.isArray(c) ? c[1] : (Number.isFinite(c.z) ? c.z : c.cz);
      if (!Number.isFinite(cx) || !Number.isFinite(cz)) continue;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < p2) return true;
    }
    return false;
  };

  const nearSpawn = (x, z, pad = 7.5) => {
    if (!defaultSpawn || !Number.isFinite(defaultSpawn.x) || !Number.isFinite(defaultSpawn.z)) return false;
    const dx = x - defaultSpawn.x;
    const dz = z - defaultSpawn.z;
    return dx * dx + dz * dz < pad * pad;
  };

  const distToSpawn = (x, z) => (defaultSpawn && Number.isFinite(defaultSpawn.x) && Number.isFinite(defaultSpawn.z))
    ? Math.hypot(x - defaultSpawn.x, z - defaultSpawn.z)
    : 9999;

  // 预提取全校建筑精确多边形空间索引（消除斜向/L形建筑 AABB 误拦自身门前广场与泊车坪！）与长直外墙边
  const bldgPolyGrid = new Map();
  const BLDG_CELL = 30;
  const buildingEdges = [];
  for (let bi = 0; bi < (buildings || []).length; bi++) {
    const b = buildings[bi];
    const poly = b?.polyPts;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
    for (let k = 0; k < poly.length; k++) {
      if (poly[k][0] < bMinX) bMinX = poly[k][0];
      if (poly[k][0] > bMaxX) bMaxX = poly[k][0];
      if (poly[k][1] < bMinZ) bMinZ = poly[k][1];
      if (poly[k][1] > bMaxZ) bMaxZ = poly[k][1];
    }
    const rec = { poly, minX: bMinX, maxX: bMaxX, minZ: bMinZ, maxZ: bMaxZ };
    const cx0 = Math.floor((bMinX - 6) / BLDG_CELL), cx1 = Math.floor((bMaxX + 6) / BLDG_CELL);
    const cz0 = Math.floor((bMinZ - 6) / BLDG_CELL), cz1 = Math.floor((bMaxZ + 6) / BLDG_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = `${cx},${cz}`;
        let arr = bldgPolyGrid.get(k);
        if (!arr) { arr = []; bldgPolyGrid.set(k, arr); }
        arr.push(rec);
      }
    }

    const cat = String(b.category || '').toLowerCase();
    // 优先教学楼/图书馆/宿舍/食堂/体育馆/办公楼
    const prio = /(academic|dorm|historic|service|sports)/.test(cat) ? 1.0 : 0.6;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const dx = c[0] - a[0];
      const dz = c[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 12.0) continue;
      const tx = dx / len;
      const tz = dz / len;
      const mx = (a[0] + c[0]) * 0.5;
      const mz = (a[1] + c[1]) * 0.5;
      // 与绕序无关的外法线自动判定
      let outX = -tz;
      let outZ = tx;
      if (ptInPolyXZ(mx + outX * 0.45, mz + outZ * 0.45, poly)) {
        outX = -outX;
        outZ = -outZ;
      }
      // 再次验证外侧 0.45m 确实在建筑外部（防退化凹边）
      if (ptInPolyXZ(mx + outX * 0.45, mz + outZ * 0.45, poly)) continue;
      const dSpawn = distToSpawn(mx, mz);
      buildingEdges.push({
        bi, ax: a[0], az: a[1], bx: c[0], bz: c[1], mx, mz, tx, tz, outX, outZ, len, cat, prio, dSpawn,
      });
    }
  }
  const nearExactBuilding = (x, z, pad = 1.6) => {
    if (bldgPolyGrid.size === 0) return nearAnyBuilding(x, z, pad);
    const arr = bldgPolyGrid.get(`${Math.floor(x / BLDG_CELL)},${Math.floor(z / BLDG_CELL)}`);
    if (!arr) return false;
    const p2 = pad * pad;
    for (let i = 0; i < arr.length; i++) {
      const r = arr[i];
      if (x < r.minX - pad || x > r.maxX + pad || z < r.minZ - pad || z > r.maxZ + pad) continue;
      if (ptInPolyXZ(x, z, r.poly)) return true;
      const poly = r.poly;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k];
        const b = poly[(k + 1) % poly.length];
        if (distSqPtSeg(x, z, a[0], a[1], b[0], b[1]) <= p2) return true;
      }
    }
    return false;
  };
  // 优先排序：贴近出生点视野 + 教学/宿舍/服务大建筑长边
  buildingEdges.sort((u, v) => (u.dSpawn - u.prio * 60) - (v.dSpawn - v.prio * 60));

  const roadOrder = smoothRoads.map((r, ri) => {
    const pts = r.pts || [];
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) bestD = Math.min(bestD, distToSpawn(pts[i][0], pts[i][1]));
    return { r, ri, bestD };
  }).sort((a, b) => a.bestD - b.bestD);

  let totalWideRoadLen = 0;
  let totalSidewalkLen = 0;
  for (const r of smoothRoads) {
    const pts = r.pts || [];
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if ((r.width || 7.0) >= 7.8) totalWideRoadLen += len;
    const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2 };
    if (hasRaisedSidewalks && (spec.swW || 0) >= 2.5) totalSidewalkLen += len;
  }

  // 共享占用区列表（防止汽车泊位与非机动车停放框互相叠加）与调试记录
  const occupiedBoxes = []; // { cx, cz, r }
  const parkingDebug = { parallelCars: [], perpCars: [], bldgBikes: [], bldgScooters: [], swBikes: [], swScooters: [] };
  ambientGrp.userData.parkingDebug = parkingDebug;
  const hitsOccupiedBox = (x, z, pad = 2.0) => {
    for (let i = 0; i < occupiedBoxes.length; i++) {
      const o = occupiedBoxes[i];
      const lim = o.r + pad;
      const dx = x - o.cx;
      const dz = z - o.cz;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  };

  // 辅助：检查一个矩形泊位（中心 cx,cz，沿 tangent 半长 hL，沿 outward 半深 hD）所有采样点是否全落在安全硬化面上（绝对零草坪！）
  const isHardscapeRectClean = (cx, cz, tx, tz, nx, nz, hL, hD, opts = {}) => {
    const bldgPad = opts.bldgPad ?? 1.55;
    const roadPad = opts.roadPad ?? 3.4;
    const pathPad = opts.pathPad ?? 0.85;
    const treePad = opts.treePad ?? 2.1;
    const gatePad = opts.gatePad ?? 17.5;
    const checkLawn = opts.checkLawn !== false;
    const checkRoad = opts.checkRoad !== false;
    const checkPath = opts.checkPath !== false;
    const nL = Math.max(2, Math.ceil((hL * 2) / 2.2));
    const nD = Math.max(2, Math.ceil((hD * 2) / 1.8));
    for (let il = 0; il <= nL; il++) {
      const u = -hL + (il / nL) * (hL * 2);
      for (let id = 0; id <= nD; id++) {
        const v = -hD + (id / nD) * (hD * 2);
        const px = cx + tx * u + nx * v;
        const pz = cz + tz * u + nz * v;
        if (!isInsideAnyCampus(px, pz)) return false;
        if (noParkingZones.length > 0 && noParkingZones.some((z) => px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ)) return false;
        if (checkLawn && isOnCampusLawn && isOnCampusLawn(px, pz)) return false;
        if (isWet(px, pz) || (waterwayIndex && waterwayIndex.nearAny(px, pz, 2.0))) return false;
        if (nearExactBuilding(px, pz, bldgPad)) return false;
        if (inAnySports(px, pz, 1.5)) return false;
        if (nearGate(px, pz, gatePad)) return false;
        if (nearCrosswalk(px, pz, 7.5)) return false;
        if (nearSpawn(px, pz, 7.5)) return false;
        if (checkRoad && roadIndex && roadIndex.nearAny(px, pz, roadPad)) return false;
        if (checkPath && pathIndex && pathIndex.nearAny(px, pz, pathPad)) return false;
        if (nearTree(px, pz, treePad)) return false;
      }
    }
    return true;
  };

  // =========================================================================
  // 1. 机动车（汽车）真实停放系统（Mode B 建筑旁 90° 倒车入库车位排 + Mode A 宽路贴右顺向平行泊位 + Mode C 兜底）
  // =========================================================================
  const roadCarKinds = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'mini'];
  const parkedCarsPos = [];
  let carCount = 0;
  let carBayCount = 0;
  const maxCars = Math.max(10, Math.min(36, Math.round(totalWideRoadLen / 95) + Math.min(14, Math.floor(buildingEdges.length / 8)) + 6));

  const spawnCar = (bx, bz, yPos, yaw) => {
    const hex = CAMPUS_CAR_PALETTE[Math.floor(rnd() * CAMPUS_CAR_PALETTE.length)];
    const kind = roadCarKinds[Math.floor(rnd() * roadCarKinds.length)];
    const car = createCampusCar(hex, kind);
    car.position.set(bx, yPos, bz);
    car.rotation.y = yaw;
    car.name = `${prefix}_Car_${carCount}`;
    ambientGrp.add(car);
    parkedCarsPos.push([bx, bz]);
    carCount++;
  };

  if (enableCars) {
    // --- Mode A: 宽干道（w >= 7.8m）右侧路缘贴边顺向平行停车泊位（2–4 连排白线框，严禁在窄路违停！） ---
    const canPlaceParallelCar = (cx, cz, ux, uz, ownRi) => {
      for (const t of [-2.8, 0, 2.8]) {
        const px = cx + ux * t;
        const pz = cz + uz * t;
        if (!isInsideAnyCampus(px, pz)) return false;
        if (isWet(px, pz) || (waterwayIndex && waterwayIndex.nearAny(px, pz, 3.0))) return false;
        if (nearAnyBuilding(px, pz, 1.8)) return false;
        if (inAnySports(px, pz, 1.5)) return false;
        if (nearGate(px, pz, 18.0)) return false;
        if (nearCrosswalk(px, pz, 10.5)) return false;
        if (nearSpawn(px, pz, 8.5)) return false;
        if (nearOtherRoad(ownRi, px, pz, 8.5)) return false;
      }
      for (let i = 0; i < parkedCarsPos.length; i++) {
        const dx = cx - parkedCarsPos[i][0];
        const dz = cz - parkedCarsPos[i][1];
        if (dx * dx + dz * dz < 5.6 * 5.6) return false;
      }
      return true;
    };

    const maxRoadsideCars = Math.floor(maxCars * 0.58);
    for (let oi = 0; oi < roadOrder.length && carCount < maxRoadsideCars; oi++) {
      const { r, ri } = roadOrder[oi];
      const w = r.width || 7.0;
      // 严守中国交规：仅 width >= 7.5m 的宽敞校道才允许单侧划设路侧平行泊位（保留 >=5.4m 双向会车净宽），杜绝 5.4–7.0m 窄道堵路！
      if (w < 7.5) continue;
      const pts = r.pts || [];
      // 车身紧贴路缘内侧：轿车半宽 0.92m，中心距路缘 1.12m（外轮距路缘仅 0.20m），绝不悬在车道中间压黄线！
      const latOffset = Math.max(w * 0.5 - 1.12, w * 0.28);
      for (let i = 0; i < pts.length - 1 && carCount < maxRoadsideCars; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 28.0) continue; // 仅在足够长的平直段划设泊位组
        const ux = dx / len;
        const uz = dz / len;
        // 右手法线：沿 (ux, uz) 行进时的右侧路缘方向
        const rx = -uz;
        const rz = ux;
        // 交替选用道路右侧 (+1，顺向 +u) 或对向右侧 (-1，顺向 -u)，100% 符合右侧通行靠边顺向停车！
        const side = ((oi + i) % 2 === 0) ? 1 : -1;
        const curbNx = rx * side;
        const curbNz = rz * side;
        const travelUx = ux * side;
        const travelUz = uz * side;
        const carYaw = Math.atan2(travelUx, travelUz);

        const stallL = 5.75;
        const stallPitch = 6.00;
        const groupSlots = Math.min(4, Math.max(2, Math.floor((len - 21.0) / stallPitch)));
        const startD = 10.5 + rnd() * Math.max(0.5, (len - 21.0 - groupSlots * stallPitch) * 0.5);

        // 先验整组车位净空
        const validSlots = [];
        for (let k = 0; k < groupSlots; k++) {
          const d = startD + k * stallPitch + stallL * 0.5;
          if (d > len - 10.5) break;
          const bx = x0 + ux * d + curbNx * latOffset;
          const bz = z0 + uz * d + curbNz * latOffset;
          if (canPlaceParallelCar(bx, bz, ux, uz, ri)) {
            validSlots.push({ bx, bz });
          }
        }
        if (validSlots.length >= 2) {
          // 为整组连续泊位绘制清晰白色虚实线框，并留 1 个空车位或全停（更真实）
          const emptyIdx = validSlots.length >= 3 ? Math.floor(rnd() * validSlots.length) : -1;
          for (let s = 0; s < validSlots.length && carCount < maxRoadsideCars; s++) {
            const { bx, bz } = validSlots[s];
            markBuilder.addParallelCarStall(bx, bz, ux, uz, curbNx, curbNz, stallL, 2.10, Y_ASPHALT + MARK_LIFT);
            if (s !== emptyIdx) {
              spawnCar(bx, bz, Y_ASPHALT, carYaw + (rnd() - 0.5) * 0.025);
            }
          }
          const midSlot = validSlots[Math.floor(validSlots.length * 0.5)];
          occupiedBoxes.push({ cx: midSlot.bx, cz: midSlot.bz, r: validSlots.length * 3.1 });
          parkingDebug.parallelCars.push([+midSlot.bx.toFixed(1), +midSlot.bz.toFixed(1), +(-curbNx).toFixed(3), +(-curbNz).toFixed(3)]);
          carBayCount++;
          break; // 每条路先落 1 组整齐泊位，再轮转到其他干道均匀分布
        }
      }
    }

    // --- Mode B: 建筑侧翼 / 硬化空坪「90° 垂直倒车入库车位排」（窄路校主力，全校均有标准停车场感！） ---
    const stallW = 2.60;
    const stallD = 5.20;
    const maxOffStreetLots = Math.max(4, Math.min(8, Math.ceil((maxCars - carCount) / 3)));
    let offStreetLots = 0;
    const usedCarBldg = new Set();

    for (let ei = 0; ei < buildingEdges.length && carCount < maxCars && offStreetLots < maxOffStreetLots; ei++) {
      const e = buildingEdges[ei];
      if (usedCarBldg.has(e.bi) || e.len < 15.0) continue;
      // 车位排后沿紧贴 1.50m 建筑散水外侧（距墙 1.95m）→ 中心距墙 4.55m，采样半深 stallD*0.5=2.60m → 后沿在 1.95m > bldgPad(1.55m) 绝不误拒自身建筑！
      const lotSlots = Math.min(5, Math.max(3, Math.floor((e.len - 3.5) / stallW)));
      const lotW = lotSlots * stallW;
      // 避开建筑边正中主门位置，优先偏置到建筑侧翼段
      const shiftSign = (ei % 2 === 0) ? 1 : -1;
      const offsetAlong = Math.max(0, Math.min(e.len * 0.5 - lotW * 0.5 - 1.2, e.len * 0.22)) * shiftSign;
      const cx = e.mx + e.tx * offsetAlong + e.outX * (1.95 + stallD * 0.5);
      const cz = e.mz + e.tz * offsetAlong + e.outZ * (1.95 + stallD * 0.5);
      if (noParkingZones.some((z) => cx >= z.minX && cx <= z.maxX && cz >= z.minZ && cz <= z.maxZ)) continue;
      if (hitsOccupiedBox(cx, cz, lotW * 0.5 + 3.0)) continue;

      // 校验车位本身 100% 落于非草坪硬化空坪（绝不压草坪/建筑/树/路），且车前 3.2m 出车通道净空无墙无树无水！
      const bayOk = isHardscapeRectClean(cx, cz, e.tx, e.tz, e.outX, e.outZ, lotW * 0.5 + 0.2, stallD * 0.5, {
        bldgPad: 1.55, roadPad: 2.6, pathPad: 0.75, treePad: 2.2, gatePad: 17.5, checkLawn: true,
      });
      if (!bayOk) continue;
      const aisleCx = cx + e.outX * (stallD * 0.5 + 1.8);
      const aisleCz = cz + e.outZ * (stallD * 0.5 + 1.8);
      const aisleOk = isHardscapeRectClean(aisleCx, aisleCz, e.tx, e.tz, e.outX, e.outZ, lotW * 0.5, 1.4, {
        bldgPad: 1.5, checkRoad: false, checkPath: false, checkLawn: false, treePad: 1.9, gatePad: 14.0,
      });
      if (!aisleOk) continue;

      // 绘制标准 90° 白色 U 型垂直停车位标线（开口朝向 e.out），全部车辆倒车入库车头朝外面向出车通道！
      const startX = cx - e.tx * (lotW * 0.5);
      const startZ = cz - e.tz * (lotW * 0.5);
      markBuilder.addPerpCarRow(startX, startZ, e.tx, e.tz, e.outX, e.outZ, lotSlots, stallW, stallD, Y_GROUND + MARK_LIFT);
      const outYaw = Math.atan2(e.outX, e.outZ);
      const emptySlot = lotSlots >= 4 ? Math.floor(rnd() * lotSlots) : -1;
      for (let s = 0; s < lotSlots && carCount < maxCars; s++) {
        if (s === emptySlot) continue;
        const sx = startX + e.tx * ((s + 0.5) * stallW);
        const sz = startZ + e.tz * ((s + 0.5) * stallW);
        spawnCar(sx, sz, Y_GROUND, outYaw + (rnd() - 0.5) * 0.04);
      }
      occupiedBoxes.push({ cx, cz, r: Math.max(lotW, stallD) * 0.55 + 1.5 });
      parkingDebug.perpCars.push([+cx.toFixed(1), +cz.toFixed(1), +e.outX.toFixed(3), +e.outZ.toFixed(3)]);
      usedCarBldg.add(e.bi);
      offStreetLots++;
      carBayCount++;
    }

    // --- Mode C: 紧凑/零路院校入口外围非草坪硬化泊车位兜底（100% 严禁压草坪、绝不在窄路违停！） ---
    if (carCount < 3) {
      const anchorX = Number.isFinite(defaultSpawn?.x) ? defaultSpawn.x : (gates[0]?.x || 0);
      const anchorZ = Number.isFinite(defaultSpawn?.z) ? defaultSpawn.z : (gates[0]?.z || 0);
      for (const [slots, gPad] of [[3, 17.5], [2, 12.0]]) {
        if (carCount >= 3) break;
        const lotW = slots * stallW;
        for (let ring = 16; ring <= 160 && carCount < 4; ring += 10) {
          for (let aIdx = 0; aIdx < 24 && carCount < 4; aIdx++) {
            const ang = (aIdx / 24) * Math.PI * 2 + ring * 0.13;
            const cx = anchorX + Math.cos(ang) * ring;
            const cz = anchorZ + Math.sin(ang) * ring;
            const outX = -Math.cos(ang);
            const outZ = -Math.sin(ang);
            const tx = -outZ;
            const tz = outX;
            if (hitsOccupiedBox(cx, cz, lotW * 0.5 + 2.5)) continue;
            if (!isHardscapeRectClean(cx, cz, tx, tz, outX, outZ, lotW * 0.5 + 0.2, stallD * 0.5 + 0.1, {
              bldgPad: 1.65, roadPad: 2.5, pathPad: 0.9, treePad: 2.2, gatePad: gPad, checkLawn: true,
            })) continue;

            const startX = cx - tx * (lotW * 0.5);
            const startZ = cz - tz * (lotW * 0.5);
            markBuilder.addPerpCarRow(startX, startZ, tx, tz, outX, outZ, slots, stallW, stallD, Y_GROUND + MARK_LIFT);
            const outYaw = Math.atan2(outX, outZ);
            for (let s = 0; s < slots && carCount < 4; s++) {
              const sx = startX + tx * ((s + 0.5) * stallW);
              const sz = startZ + tz * ((s + 0.5) * stallW);
              spawnCar(sx, sz, Y_GROUND, outYaw + (rnd() - 0.5) * 0.04);
            }
            occupiedBoxes.push({ cx, cz, r: lotW * 0.55 + 1.8 });
            parkingDebug.perpCars.push([+cx.toFixed(1), +cz.toFixed(1), +outX.toFixed(3), +outZ.toFixed(3)]);
            carBayCount++;
            break;
          }
        }
      }
    }
  }

  // =========================================================================
  // 2. 非机动车（自行车 & 电动踏板车）真实并排停放系统（全站彻底废除一字纵排堵路！）
  //    Mode 1: 建筑前坪/侧翼 90° 垂直并排 + 白色停放框（单车/电摩分区）
  //    Mode 2: 宽人行道 (>=2.50m) 外缘设施带 60° 鱼骨斜停 + 白色停放框（留足 >=1.45m 行人通行道）
  //    Mode 3: 紧凑院校步径/广场侧翼 90° 并排白线停放框兜底
  // =========================================================================
  const bikeItems = [];
  let scooterCount = 0;
  let bikeBayCount = 0;
  const maxBikes = Math.max(24, Math.min(92, Math.round(totalSidewalkLen / 38) + Math.min(48, buildingEdges.length * 2) + 16));

  if (enableBikes) {
    const bikePos = [];
    const checkBikeSpotFree = (x, z) => {
      for (let i = 0; i < parkedCarsPos.length; i++) {
        const dx = x - parkedCarsPos[i][0];
        const dz = z - parkedCarsPos[i][1];
        if (dx * dx + dz * dz < 3.0 * 3.0) return false;
      }
      for (let i = 0; i < bikePos.length; i++) {
        const dx = x - bikePos[i][0];
        const dz = z - bikePos[i][1];
        if (dx * dx + dz * dz < 0.64 * 0.64) return false;
      }
      return true;
    };

    // 统一横向并排/斜排非机动车停放框发射器（单车与电摩分框停放，车头方向 100% 整齐一致！）
    const emitNonMotorBay = ({
      cx, cz, tx, tz, outX, outZ,
      count, isScooterBay, pitch, bayDepth,
      yBase, yawDirX, yawDirZ,
      drawFrame = true,
    }) => {
      const rowLen = (count - 1) * pitch + 1.10;
      const hL = rowLen * 0.5;
      const hD = bayDepth * 0.5;
      const baseYaw = Math.atan2(yawDirX, yawDirZ);
      const pal = isScooterBay ? CAMPUS_SCOOTER_PALETTE : CAMPUS_BIKE_PALETTE;
      // 共享单车 3–5 辆同色品牌成簇停放（美团黄 / 哈啰蓝 / 青桔青），电动车则多色混搭
      const sharedBrandColor = !isScooterBay ? pal[Math.floor(rnd() * Math.min(3, pal.length))] : null;

      const added = [];
      for (let k = 0; k < count && bikeItems.length + added.length < maxBikes; k++) {
        const u = -(count - 1) * 0.5 * pitch + k * pitch;
        const bx = cx + tx * u;
        const bz = cz + tz * u;
        if (!checkBikeSpotFree(bx, bz)) continue;
        // 车位内留少量真实空隙（约 12% 概率空位，避免机械满格）
        if (count >= 7 && k > 1 && k < count - 2 && rnd() < 0.12) continue;
        const col = (sharedBrandColor !== null && rnd() < 0.65)
          ? sharedBrandColor
          : pal[Math.floor(rnd() * pal.length)];
        added.push({
          x: +bx.toFixed(2),
          y: yBase,
          z: +bz.toFixed(2),
          yaw: +(baseYaw + (rnd() - 0.5) * 0.08).toFixed(3),
          color: col,
          isScooter: isScooterBay,
          lean: +(0.045 + (rnd() - 0.5) * 0.025).toFixed(3),
        });
      }
      if (added.length < 3) return 0;

      for (const it of added) {
        bikeItems.push(it);
        if (it.isScooter) scooterCount++;
        bikePos.push([it.x, it.z]);
      }
      if (drawFrame) {
        // 绘制标准白色非机动车停放区矩形白框（后沿实线、左右实线、前沿带开口提示线）
        markBuilder.addRectFrame(cx, cz, tx, tz, outX, outZ, hL, hD, yBase + MARK_LIFT, 0.095, false);
      }
      occupiedBoxes.push({ cx, cz, r: Math.max(hL, hD) + 1.2 });
      bikeBayCount++;
      return added.length;
    };

    // --- Mode 1 (主力 65–75%): 教学楼 / 图书馆 / 宿舍 / 食堂侧翼「90° 垂直并排非机动车停放区」 ---
    const targetBuildingBikes = Math.floor(maxBikes * 0.72);
    const usedBikeBldg = new Set();
    for (let ei = 0; ei < buildingEdges.length && bikeItems.length < targetBuildingBikes; ei++) {
      const e = buildingEdges[ei];
      if (usedBikeBldg.has(e.bi) || e.len < 13.0) continue;
      // 每 3 个建筑停放区固定 1 个电动车专属停放区（第 2 个起即出电动车，确定性双品类！）
      const isScooterBay = (bikeBayCount % 3 === 1);
      const pitch = isScooterBay ? 0.98 : 0.78;
      const bayDepth = 2.05;
      const maxN = isScooterBay ? 7 : 10;
      const count = Math.min(maxN, Math.max(4, Math.floor((e.len - 5.5) / pitch)));
      const rowLen = (count - 1) * pitch + 1.2;

      // 避开建筑边正中大门，向一侧翼平移，后沿距墙 1.90m（严避 1.50m 散水，全落硬化地坪，且 1.90m > bldgPad=1.55m 零误拒！）
      const shiftSign = ((ei + 1) % 2 === 0) ? 1 : -1;
      const maxShift = Math.max(0, e.len * 0.5 - rowLen * 0.5 - 1.2);
      const alongShift = Math.min(maxShift, Math.max(2.2, e.len * 0.18)) * shiftSign;
      const cx = e.mx + e.tx * alongShift + e.outX * (1.90 + bayDepth * 0.5);
      const cz = e.mz + e.tz * alongShift + e.outZ * (1.90 + bayDepth * 0.5);
      if (hitsOccupiedBox(cx, cz, rowLen * 0.5 + 1.8)) continue;

      const clean = isHardscapeRectClean(cx, cz, e.tx, e.tz, e.outX, e.outZ, rowLen * 0.5 + 0.2, bayDepth * 0.5, {
        bldgPad: 1.55, roadPad: 2.6, pathPad: 0.75, treePad: 2.0, gatePad: 17.5, checkLawn: true,
      });
      if (!clean) continue;

      // 90° 垂直建筑墙面并排停放：车尾靠墙，车头 (+Z) 统一朝外面向广场/通道 (e.outX, e.outZ)！
      const placed = emitNonMotorBay({
        cx, cz, tx: e.tx, tz: e.tz, outX: e.outX, outZ: e.outZ,
        count, isScooterBay, pitch, bayDepth,
        yBase: Y_GROUND, yawDirX: e.outX, yawDirZ: e.outZ,
        drawFrame: true,
      });
      if (placed > 0) {
        usedBikeBldg.add(e.bi);
        (isScooterBay ? parkingDebug.bldgScooters : parkingDebug.bldgBikes).push([+cx.toFixed(1), +cz.toFixed(1), +e.outX.toFixed(3), +e.outZ.toFixed(3)]);
      }
    }

    // --- Mode 2 (补充 25–35%): 宽人行道（swW >= 2.20m）外缘设施带「60°/45° 鱼骨斜停非机动车框」 ---
    // 严格仅限 >=2.20m 人行道（3.20/2.60m 用 60° 鱼骨，2.20m 用紧凑 45° 鱼骨），严守外缘留足 >=1.10–1.75m 净行人步道，绝不堵窄道！
    if (hasRaisedSidewalks && smoothRoads.length > 0 && bikeItems.length < maxBikes) {
      const runSidewalkPass = (minSwW, angleDeg) => {
        const rad = (angleDeg * Math.PI) / 180;
        const sinA = Math.sin(rad);
        const cosA = Math.cos(rad);
        const bayDepth = angleDeg >= 58 ? 1.42 : 1.12;
        for (let oi = 0; oi < roadOrder.length && bikeItems.length < maxBikes; oi++) {
          const { r, ri } = roadOrder[oi];
          const w = r.width || 7.0;
          const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2, treeInSidewalk: false };
          const swW = spec.swW || 0;
          if (swW < minSwW) continue;

          // 紧贴人行道外侧（靠近草坪/树池一侧），内侧完整留出畅通无阻的行人通道！
          const fromCurb = swW - bayDepth * 0.5 - 0.08;
          const latDist = w * 0.5 + ROAD_CURB_W + fromCurb;
          const pts = r.pts || [];
          for (let i = 0; i < pts.length - 1 && bikeItems.length < maxBikes; i++) {
            const [x0, z0] = pts[i];
            const [x1, z1] = pts[i + 1];
            const dx = x1 - x0;
            const dz = z1 - z0;
            const len = Math.hypot(dx, dz);
            if (len < 24.0) continue;
            const ux = dx / len;
            const uz = dz / len;
            const rx = -uz;
            const rz = ux;
            const side = ((oi + i) % 2 === 0) ? 1 : -1;
            const outX = rx * side; // 指向人行道外侧（绿化带方向）
            const outZ = rz * side;
            if (side > 0 && r.rightSidewalk === false) continue;
            if (side < 0 && r.leftSidewalk === false) continue;

            const isScooterBay = (bikeBayCount % 3 === 1);
            const pitch = isScooterBay ? (angleDeg >= 58 ? 1.06 : 1.18) : (angleDeg >= 58 ? 0.86 : 0.96);
            const count = isScooterBay ? 5 : 7;
            const rowLen = (count - 1) * pitch + 1.2;
            const midD = 11.0 + rnd() * Math.max(2.0, len - 22.0 - rowLen) + rowLen * 0.5;
            if (midD + rowLen * 0.5 > len - 9.0) continue;

            const cx = x0 + ux * midD + outX * latDist;
            const cz = z0 + uz * midD + outZ * latDist;
            if (hitsOccupiedBox(cx, cz, rowLen * 0.5 + 1.5)) continue;

            let ok = true;
            for (const frac of [-0.5, -0.25, 0, 0.25, 0.5]) {
              const px = cx + ux * (frac * rowLen);
              const pz = cz + uz * (frac * rowLen);
              if (!isInsideAnyCampus(px, pz)
                || (isOnCampusLawn && isOnCampusLawn(px, pz))
                || isWet(px, pz)
                || (waterwayIndex && waterwayIndex.nearAny(px, pz, 1.8))
                || nearExactBuilding(px, pz, 1.9)
                || inAnySports(px, pz, 1.2)
                || nearGate(px, pz, 14.0)
                || nearCrosswalk(px, pz, 7.5)
                || nearSpawn(px, pz, 6.5)
                || nearOtherRoad(ri, px, pz, 9.0)
                || nearTree(px, pz, 2.25)) {
                ok = false;
                break;
              }
            }
            if (!ok) continue;

            // 鱼骨斜停朝向：车尾靠外缘草坪边石，车头统一斜向步行通道与行进侧！
            const yawDirX = -outX * sinA + (ux * side) * cosA;
            const yawDirZ = -outZ * sinA + (uz * side) * cosA;
            const placed = emitNonMotorBay({
              cx, cz, tx: ux, tz: uz, outX: -outX, outZ: -outZ,
              count, isScooterBay, pitch, bayDepth,
              yBase: Y_SIDEWALK, yawDirX, yawDirZ,
              drawFrame: true,
            });
            if (placed > 0) {
              (isScooterBay ? parkingDebug.swScooters : parkingDebug.swBikes).push([+cx.toFixed(1), +cz.toFixed(1), +(-outX).toFixed(3), +(-outZ).toFixed(3)]);
              break;
            }
          }
        }
      };
      runSidewalkPass(2.50, 60);
      if (bikeItems.length < Math.min(24, maxBikes)) runSidewalkPass(2.15, 45);
    }

    // --- Mode 3: 紧凑院校兜底（严格 checkLawn: true 100% 禁停草坪！全校硬化空坪搜寻并排白线非机动车框） ---
    if (bikeItems.length < 10 || scooterCount < 3) {
      const anchorX = Number.isFinite(defaultSpawn?.x) ? defaultSpawn.x : (gates[0]?.x || 0);
      const anchorZ = Number.isFinite(defaultSpawn?.z) ? defaultSpawn.z : (gates[0]?.z || 0);
      for (const gPad of [17.5, 11.5]) {
        if (bikeItems.length >= 14 && scooterCount >= 4) break;
        for (let ring = 14; ring <= 150 && (bikeItems.length < 14 || scooterCount < 4); ring += 9) {
          for (let aIdx = 0; aIdx < 24 && (bikeItems.length < 14 || scooterCount < 4); aIdx++) {
            const ang = (aIdx / 24) * Math.PI * 2 + ring * 0.19;
            const cx = anchorX + Math.cos(ang) * ring;
            const cz = anchorZ + Math.sin(ang) * ring;
            const outX = -Math.cos(ang);
            const outZ = -Math.sin(ang);
            const tx = -outZ;
            const tz = outX;
            const needScooter = scooterCount < 4;
            const pitch = needScooter ? 0.98 : 0.78;
            const count = needScooter ? 4 : 5;
            const bayDepth = 2.05;
            const rowLen = (count - 1) * pitch + 1.2;
            if (hitsOccupiedBox(cx, cz, rowLen * 0.5 + 1.6)) continue;
            if (!isHardscapeRectClean(cx, cz, tx, tz, outX, outZ, rowLen * 0.5 + 0.15, bayDepth * 0.5, {
              bldgPad: 1.55, roadPad: 2.4, pathPad: 0.85, treePad: 2.0, gatePad: gPad, checkLawn: true,
            })) continue;
            const placed = emitNonMotorBay({
              cx, cz, tx, tz, outX, outZ,
              count, isScooterBay: needScooter, pitch, bayDepth,
              yBase: Y_GROUND, yawDirX: outX, yawDirZ: outZ,
              drawFrame: true,
            });
            if (placed > 0) {
              (needScooter ? parkingDebug.bldgScooters : parkingDebug.bldgBikes).push([+cx.toFixed(1), +cz.toFixed(1), +outX.toFixed(3), +outZ.toFixed(3)]);
            }
          }
        }
      }
    }

    // 终审双品类兜底（保证全站 100% 院校同时具备自行车与电动车，且按整排保持分区整齐！）
    if (bikeItems.length >= 6 && scooterCount === 0) {
      const convN = Math.max(3, Math.floor(bikeItems.length * 0.35));
      for (let i = bikeItems.length - convN; i < bikeItems.length; i++) {
        bikeItems[i].isScooter = true;
        bikeItems[i].color = CAMPUS_SCOOTER_PALETTE[i % CAMPUS_SCOOTER_PALETTE.length];
        scooterCount++;
      }
    } else if (bikeItems.length >= 6 && scooterCount === bikeItems.length) {
      const convN = Math.max(3, Math.floor(bikeItems.length * 0.5));
      for (let i = 0; i < convN; i++) {
        bikeItems[i].isScooter = false;
        bikeItems[i].color = CAMPUS_BIKE_PALETTE[i % CAMPUS_BIKE_PALETTE.length];
        scooterCount--;
      }
    }

    if (bikeItems.length > 0) {
      addCampusBikesBatch(ambientGrp, bikeItems, { name: `${prefix}_Unified_Bikes` });
    }
  }

  // 合批挂载全校所有白色机动车/非机动车停车泊位标线（仅 1 DrawCall！）
  markBuilder.flush(ambientGrp, `${prefix}_ParkingBayMarkings`);

  // =========================================================================
  // 3. 动态师生步行路线与轻聊小组（供 main.js 的 CampusPedestrians 挂载）
  // =========================================================================
  const pedestrianRoutes = [];
  const pedestrianChatClusters = [];
  const pedGroundFn = (x, z) => {
    if (roadIndex && roadIndex.nearAny(x, z, 0.0)) return Y_ASPHALT;
    if (hasRaisedSidewalks && roadIndex && roadIndex.nearAny(x, z, ROAD_CURB_W + 2.8)) return Y_SIDEWALK;
    if (pathIndex && pathIndex.nearAny(x, z, 0.4)) return Y_FOOTWAY;
    return Y_GROUND;
  };

  if (enablePedestrians) {
    const clipCleanRun = (pts, latOff = 0, padBldg = 1.0, minLen = 22.0) => {
      const runs = [];
      let cur = [];
      const flush = () => {
        if (cur.length >= 2) {
          let total = 0;
          for (let i = 0; i < cur.length - 1; i++) total += Math.hypot(cur[i + 1][0] - cur[i][0], cur[i + 1][1] - cur[i][1]);
          if (total >= minLen) runs.push({ pts: cur, len: total });
        }
        cur = [];
      };
      for (let i = 0; i < pts.length; i++) {
        let px = pts[i][0];
        let pz = pts[i][1];
        if (latOff !== 0) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next[0] - prev[0];
          const dz = next[1] - prev[1];
          const ll = Math.hypot(dx, dz);
          if (ll > 1e-4) {
            px += (-dz / ll) * latOff;
            pz += (dx / ll) * latOff;
          }
        }
        const ok = isInsideAnyCampus(px, pz)
          && !isWet(px, pz)
          && !(waterwayIndex && waterwayIndex.nearAny(px, pz, 0.8))
          && !(roadIndex && roadIndex.nearAny(px, pz, 0.25))
          && !nearAnyBuilding(px, pz, padBldg);
        if (ok) cur.push([+px.toFixed(2), +pz.toFixed(2)]);
        else flush();
      }
      flush();
      return runs;
    };

    const candidateRoutes = [];
    // 3a) 主/次干道与院系支路人行道步行线（宽人行道走内侧畅通步行带，严避外侧非机动车停放框！）
    for (let ri = 0; ri < smoothRoads.length; ri++) {
      const r = smoothRoads[ri];
      const pts = r.pts || [];
      if (pts.length < 2) continue;
      const w = r.width || 7.0;
      const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2, treeInSidewalk: false };
      const swW = spec.swW || 0;
      if (hasRaisedSidewalks && swW < 1.5) continue;
      const isWide = hasRaisedSidewalks && swW >= 2.2;
      // 宽人行道将非机动车框设在外侧(swW-1.45..swW)，因此行人稳走内侧畅通带 0.72..1.05m 零穿车！
      const walkFromCurb = hasRaisedSidewalks
        ? (swW >= 2.5 ? 0.82 : swW * 0.46)
        : 1.05;
      const walkOff = w * 0.5 + ROAD_CURB_W + walkFromCurb;
      const side = ri % 2 === 0 ? 1 : -1;
      for (const run of clipCleanRun(pts, side * walkOff, 1.3, 22.0)) {
        let minD = Infinity;
        for (const p of run.pts) minD = Math.min(minD, distToSpawn(p[0], p[1]));
        candidateRoutes.push({ src: isWide ? 'sidewalk' : 'service_walk', wide: isWide, len: run.len, dSpawn: minD, pts: run.pts });
      }
    }
    // 3b) 校内林荫步径步行线
    for (let pi = 0; pi < smoothPaths.length; pi++) {
      const p = smoothPaths[pi];
      const pts = p.pts || [];
      if (pts.length < 2) continue;
      for (const run of clipCleanRun(pts, 0, 1.1, 18.0)) {
        let minD = Infinity;
        for (const pt of run.pts) minD = Math.min(minD, distToSpawn(pt[0], pt[1]));
        candidateRoutes.push({ src: 'path', wide: false, len: run.len, dSpawn: minD, pts: run.pts });
      }
    }
    // 3b2) 紧凑校园短段兜底
    if (candidateRoutes.length < 6) {
      for (let ri = 0; ri < smoothRoads.length; ri++) {
        const r = smoothRoads[ri];
        const pts = r.pts || [];
        if (pts.length < 2) continue;
        const w = r.width || 5.4;
        const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 1.5, treeInSidewalk: false };
        const swW = Math.max(1.2, spec.swW || 1.2);
        const walkOff = w * 0.5 + ROAD_CURB_W + Math.min(0.85, swW * 0.45);
        for (const side of [1, -1]) {
          for (const run of clipCleanRun(pts, side * walkOff, 1.1, 9.0)) {
            let minD = Infinity;
            for (const p of run.pts) minD = Math.min(minD, distToSpawn(p[0], p[1]));
            candidateRoutes.push({ src: 'compact_walk', wide: swW >= 1.8, len: run.len, dSpawn: minD, pts: run.pts });
          }
        }
      }
      for (let pi = 0; pi < smoothPaths.length; pi++) {
        const p = smoothPaths[pi];
        const pts = p.pts || [];
        if (pts.length < 2) continue;
        for (const run of clipCleanRun(pts, 0, 1.0, 8.0)) {
          let minD = Infinity;
          for (const pt of run.pts) minD = Math.min(minD, distToSpawn(pt[0], pt[1]));
          candidateRoutes.push({ src: 'short_path', wide: false, len: run.len, dSpawn: minD, pts: run.pts });
        }
      }
    }
    // 3b3) 极简零路校园庭院散步兜底
    if (candidateRoutes.length < 4) {
      const anchorX = Number.isFinite(defaultSpawn?.x) ? defaultSpawn.x : (gates[0]?.x || 0);
      const anchorZ = Number.isFinite(defaultSpawn?.z) ? defaultSpawn.z : (gates[0]?.z || 0);
      for (let aIdx = 0; aIdx < 16 && candidateRoutes.length < 6; aIdx++) {
        const ang = (aIdx / 16) * Math.PI * 2 + 0.25;
        const startR = 10 + (aIdx % 3) * 10;
        const sx = anchorX + Math.cos(ang) * startR;
        const sz = anchorZ + Math.sin(ang) * startR;
        const tx = -Math.sin(ang);
        const tz = Math.cos(ang);
        const rawPts = [];
        for (let s = -12; s <= 16; s += 2.5) rawPts.push([sx + tx * s, sz + tz * s]);
        for (const run of clipCleanRun(rawPts, 0, 1.5, 10.0)) {
          let minD = Infinity;
          for (const pt of run.pts) minD = Math.min(minD, distToSpawn(pt[0], pt[1]));
          candidateRoutes.push({ src: 'courtyard_walk', wide: true, len: run.len, dSpawn: minD, pts: run.pts });
        }
      }
    }

    const nearPool = [...candidateRoutes].filter((c) => c.dSpawn <= 85).sort((a, b) => a.dSpawn - b.dSpawn);
    const farPool = [...candidateRoutes].sort((a, b) => b.len - a.len);
    const maxRoutes = Math.max(10, Math.min(28, Math.round(candidateRoutes.length * 0.45) + 8));
    const chosenCenters = [];
    const usedSet = new Set();
    let jogCount = 0;

    const pushCandidate = (c, nearGateFirst) => {
      if (usedSet.has(c) || pedestrianRoutes.length >= maxRoutes) return;
      const mid = c.pts[Math.floor(c.pts.length * 0.5)];
      const minGap = nearGateFirst ? 12 : 22;
      if (!nearGateFirst && chosenCenters.some((p) => (p[0] - mid[0]) ** 2 + (p[1] - mid[1]) ** 2 < minGap * minGap) && candidateRoutes.length > maxRoutes + 4) {
        return;
      }
      usedSet.add(c);
      chosenCenters.push(mid);
      const isJog = jogCount < 3 && c.wide && c.len >= 65.0 && pedestrianRoutes.length % 5 === 2;
      const isPair = !isJog && c.wide && pedestrianRoutes.length % 3 === 1;
      if (isJog) jogCount++;
      let t0 = 0.12 + rnd() * 0.76;
      if (nearGateFirst && defaultSpawn) {
        let bestIdx = 0;
        let bestD = Infinity;
        for (let k = 0; k < c.pts.length; k++) {
          const dk = Math.hypot(c.pts[k][0] - defaultSpawn.x, c.pts[k][1] - defaultSpawn.z);
          if (dk < bestD) { bestD = dk; bestIdx = k; }
        }
        t0 = Math.max(0.08, Math.min(0.92, bestIdx / Math.max(1, c.pts.length - 1)));
      }
      pedestrianRoutes.push({
        id: `${mapId}_ped_${pedestrianRoutes.length}`,
        mode: isJog ? 'jog' : (isPair ? 'pair' : 'walk'),
        speed: isJog ? +(2.75 + rnd() * 0.45).toFixed(2) : (isPair ? +(1.22 + rnd() * 0.18).toFixed(2) : +(1.38 + rnd() * 0.24).toFixed(2)),
        t0: +t0.toFixed(2),
        loop: false,
        pts: c.pts,
      });
    };

    for (let i = 0; i < nearPool.length && pedestrianRoutes.length < 5; i++) pushCandidate(nearPool[i], true);
    for (let i = 0; i < farPool.length && pedestrianRoutes.length < maxRoutes; i++) pushCandidate(farPool[i], false);

    // 3c) 2–4 组人行道/步径驻足轻聊同学（避开非机动车停放框与汽车泊位）
    const clusterPts = [];
    const maxClusters = Math.max(1, Math.min(4, Math.floor(pedestrianRoutes.length / 4) + 1));
    const clusterPool = [...nearPool, ...farPool];
    for (let pass = 0; pass < 2 && pedestrianChatClusters.length < maxClusters; pass++) {
      const requireWide = pass === 0;
      for (let i = 0; i < clusterPool.length && pedestrianChatClusters.length < maxClusters; i++) {
        const c = clusterPool[i];
        if ((requireWide && !c.wide) || c.pts.length < 2) continue;
        let cx = c.pts[0][0], cz = c.pts[0][1];
        let picked = false;
        for (let idx = 0; idx < c.pts.length; idx++) {
          const [tx, tz] = c.pts[idx];
          if (nearGate(tx, tz, 9.5) || nearSpawn(tx, tz, 6.0) || nearCrosswalk(tx, tz, 6.0)) continue;
          if (nearTree(tx, tz, 2.2) || nearAnyBuilding(tx, tz, 1.6) || (roadIndex && roadIndex.nearAny(tx, tz, 0.25))) continue;
          if (hitsOccupiedBox(tx, tz, 1.8)) continue;
          if (clusterPts.some((p) => (p[0] - tx) ** 2 + (p[1] - tz) ** 2 < 22 * 22)) continue;
          if (parkedCarsPos.some((p) => (p[0] - tx) ** 2 + (p[1] - tz) ** 2 < 3.6 * 3.6)) continue;
          cx = tx; cz = tz; picked = true;
          break;
        }
        if (!picked) continue;
        clusterPts.push([cx, cz]);
        const n = 2 + (rnd() < 0.45 ? 1 : 0);
        const members = [];
        for (let m = 0; m < n; m++) {
          const ang = (m / n) * Math.PI * 2 + rnd() * 0.4;
          const mx = +(cx + Math.cos(ang) * 0.65).toFixed(2);
          const mz = +(cz + Math.sin(ang) * 0.65).toFixed(2);
          if (!nearAnyBuilding(mx, mz, 1.2) && !isWet(mx, mz) && !(roadIndex && roadIndex.nearAny(mx, mz, 0.25))) {
            members.push({ x: mx, z: mz });
          }
        }
        if (members.length >= 2) {
          pedestrianChatClusters.push({
            id: `${mapId}_chat_${pedestrianChatClusters.length}`,
            members,
          });
        }
      }
    }
  }

  return {
    carCount,
    carBayCount,
    bikeCount: bikeItems.length - scooterCount,
    scooterCount,
    bikeBayCount,
    pedestrianRoutes,
    pedestrianChatClusters,
    pedestrianSeed: seed,
    getPedGroundY: pedGroundFn,
  };
}
