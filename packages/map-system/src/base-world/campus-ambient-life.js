/**
 * 全站通用高校 Stage 3A · 共享载具（汽车 / 共享单车 / 电动踏板车）与动态行人路线生成器
 * (demo3d/maps/_shared/campus-ambient-life.js)
 *
 * 100% 复用全站共享单例（遵守 AGENTS.md 硬锁）：
 *   - 汽车：createCampusCar(hex, 'sedan' | 'suv' | 'mini') + CAMPUS_CAR_PALETTE
 *   - 自行车 / 电动踏板车：addCampusBikesBatch(parent, items) + CAMPUS_BIKE_PALETTE / CAMPUS_SCOOTER_PALETTE
 *   - 动态行人：生成安全校内人行道/步径路线与轻聊小组，交由 main.js 复用 CampusPedestrians 挂载与回收
 *
 * 空间安全约束：
 *   - 严格落于校界内（isInsideAnyCampus）且避开建筑、水体、运动场、校门、交叉口、斑马线、出生点与已种乔木；
 *   - 汽车靠主/次干道右侧并行停放于沥青路面（y = Y_ASPHALT），前后保险杠双端检碰，绝不压路缘或堵路口；
 *   - 单车/电摩沿宽人行道整齐停放（y = Y_SIDEWALK），车身顺路方向仅占 ~0.55m 宽，绝不越界入车行道或草坪；
 *   - 全部位置按 MAP_ID 确定性种子生成，零随机抖动。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createCampusCar, CAMPUS_CAR_PALETTE } from '../../../world-kits/src/campus-cars.js';
import {
  addCampusBikesBatch,
  CAMPUS_BIKE_PALETTE,
  CAMPUS_SCOOTER_PALETTE,
} from '../../../world-kits/src/campus-bikes.js';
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

export function populateCampusAmbientLife({
  root,
  prefix,
  mapId,
  smoothRoads = [],
  smoothPaths = [],
  gates = [],
  crosswalkSpecs = [],
  defaultSpawn = null,
  getSidewalkSpec,
  isInsideAnyCampus,
  nearAnyBuilding,
  inAnySports,
  isWet,
  waterwayIndex,
  roadIndex,
  pathIndex,
  placedTreeGrid,
  treeCell = 10,
  Y = {},
  enableCars = true,
  enableBikes = true,
  enablePedestrians = true,
}) {
  const Y_GROUND = Y.ground ?? 0.0;
  const Y_FOOTWAY = Y.footway ?? 0.174;
  const Y_ASPHALT = Y.asphalt ?? 0.214;
  const Y_SIDEWALK = Y.sidewalk ?? 0.300;

  const seed = hashStr(mapId || prefix || 'campus');
  const rnd = mulberry32(seed);

  const ambientGrp = new THREE.Group();
  ambientGrp.name = `${prefix}_AmbientVehicles`;
  ambientGrp.userData.noBuildingFade = true;
  root.add(ambientGrp);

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

  const nearGate = (x, z, pad = 12.0) => {
    const p2 = pad * pad;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const dx = x - g.x;
      const dz = z - g.z;
      if (dx * dx + dz * dz < p2) return true;
    }
    return false;
  };

  const nearCrosswalk = (x, z, pad = 6.5) => {
    const p2 = pad * pad;
    for (let i = 0; i < crosswalkSpecs.length; i++) {
      const c = crosswalkSpecs[i];
      const cx = Number.isFinite(c.x) ? c.x : c.cx;
      const cz = Number.isFinite(c.z) ? c.z : c.cz;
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

  const roadCarKinds = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'mini'];
  const parkedCarsPos = [];
  let totalWideLen = 0;
  let totalSidewalkLen = 0;
  for (const r of smoothRoads) {
    const pts = r.pts || [];
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const w = r.width || 7.0;
    if (w >= 6.8) totalWideLen += len;
    const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2 };
    if (spec.swW >= 2.2) totalSidewalkLen += len;
  }

  // 按到出生点距离分级排序（优先在主入口视野内投放，再均匀铺开全校）
  const distToSpawn = (x, z) => (defaultSpawn && Number.isFinite(defaultSpawn.x) && Number.isFinite(defaultSpawn.z))
    ? Math.hypot(x - defaultSpawn.x, z - defaultSpawn.z)
    : 9999;
  const roadOrder = smoothRoads.map((r, ri) => {
    const pts = r.pts || [];
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) bestD = Math.min(bestD, distToSpawn(pts[i][0], pts[i][1]));
    return { r, ri, bestD };
  }).sort((a, b) => a.bestD - b.bestD);

  // 1) 路侧停放可驾驶汽车（右侧靠边顺向平行，双端防撞检核）
  let carCount = 0;
  const maxCars = Math.max(8, Math.min(34, Math.round(totalWideLen / 110)));
  if (enableCars && smoothRoads.length > 0) {
    const canPlaceCar = (x, z, ux, uz, ownRi) => {
      for (const t of [-2.4, 0, 2.4]) {
        const px = x + ux * t;
        const pz = z + uz * t;
        if (!isInsideAnyCampus(px, pz)) return false;
        if (isWet(px, pz) || (waterwayIndex && waterwayIndex.nearAny(px, pz, 2.5))) return false;
        if (nearAnyBuilding(px, pz, 1.8)) return false;
        if (inAnySports(px, pz, 1.4)) return false;
        if (nearGate(px, pz, 13.5)) return false;
        if (nearCrosswalk(px, pz, 7.0)) return false;
        if (nearSpawn(px, pz, 7.5)) return false;
        if (nearOtherRoad(ownRi, px, pz, 8.5)) return false;
      }
      for (let i = 0; i < parkedCarsPos.length; i++) {
        const p = parkedCarsPos[i];
        const dx = x - p[0];
        const dz = z - p[1];
        if (dx * dx + dz * dz < 16.5 * 16.5) return false;
      }
      return true;
    };

    for (let oi = 0; oi < roadOrder.length && carCount < maxCars; oi++) {
      const { r, ri } = roadOrder[oi];
      const w = r.width || 7.0;
      if (w < 6.8) continue;
      const pts = r.pts || [];
      const latOffset = w * 0.5 - 1.32;
      for (let i = 0; i < pts.length - 1 && carCount < maxCars; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 18.0) continue;
        const ux = dx / len;
        const uz = dz / len;
        const nx = -uz;
        const nz = ux;
        const yaw = Math.atan2(ux, uz);
        const step = 22.0 + rnd() * 14.0;
        for (let d = 10.0; d < len - 10.0 && carCount < maxCars; d += step) {
          if (oi > 2 && rnd() < 0.28) continue;
          const bx = x0 + ux * d + nx * latOffset;
          const bz = z0 + uz * d + nz * latOffset;
          if (!canPlaceCar(bx, bz, ux, uz, ri)) continue;
          const hex = CAMPUS_CAR_PALETTE[Math.floor(rnd() * CAMPUS_CAR_PALETTE.length)];
          const kind = roadCarKinds[Math.floor(rnd() * roadCarKinds.length)];
          const car = createCampusCar(hex, kind);
          car.position.set(bx, Y_ASPHALT, bz);
          car.rotation.y = yaw;
          car.name = `${prefix}_Car_${carCount}`;
          ambientGrp.add(car);
          parkedCarsPos.push([bx, bz]);
          carCount++;
        }
      }
    }
  }

  // 2) 人行道整齐成排停放可骑行共享单车 / 电动踏板车
  const bikeItems = [];
  let scooterCount = 0;
  const maxBikes = Math.max(18, Math.min(72, Math.round(totalSidewalkLen / 42)));
  if (enableBikes && smoothRoads.length > 0) {
    const bikePos = [];
    const canPlaceBike = (x, z, ownRi) => {
      if (!isInsideAnyCampus(x, z)) return false;
      if (isWet(x, z) || (waterwayIndex && waterwayIndex.nearAny(x, z, 1.5))) return false;
      if (nearAnyBuilding(x, z, 1.9)) return false;
      if (inAnySports(x, z, 1.0)) return false;
      if (nearGate(x, z, 9.0)) return false;
      if (nearCrosswalk(x, z, 5.2)) return false;
      if (nearSpawn(x, z, 5.5)) return false;
      if (nearOtherRoad(ownRi, x, z, 6.2)) return false;
      if (nearTree(x, z, 2.0)) return false;
      for (let i = 0; i < parkedCarsPos.length; i++) {
        const dx = x - parkedCarsPos[i][0];
        const dz = z - parkedCarsPos[i][1];
        if (dx * dx + dz * dz < 3.0 * 3.0) return false;
      }
      for (let i = 0; i < bikePos.length; i++) {
        const dx = x - bikePos[i][0];
        const dz = z - bikePos[i][1];
        if (dx * dx + dz * dz < 0.72 * 0.72) return false;
      }
      return true;
    };

    for (let oi = 0; oi < roadOrder.length && bikeItems.length < maxBikes; oi++) {
      const { r, ri } = roadOrder[oi];
      const w = r.width || 7.0;
      const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2, treeInSidewalk: false };
      if ((spec.swW || 0) < 2.2) continue;
      // 顺路方向停放（仅占 ~0.55m 宽），避开树池与净通行带
      const fromCurb = spec.treeInSidewalk ? 0.95 : Math.max(0.85, spec.swW - 0.70);
      const latDist = w * 0.5 + ROAD_CURB_W + fromCurb;
      const pts = r.pts || [];
      for (let i = 0; i < pts.length - 1 && bikeItems.length < maxBikes; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 18.0) continue;
        const ux = dx / len;
        const uz = dz / len;
        const nx = -uz;
        const nz = ux;
        const side = rnd() < 0.5 ? 1 : -1;
        const baseYaw = Math.atan2(ux, uz) + (rnd() - 0.5) * 0.14;
        const rackStart = 9.0 + rnd() * Math.max(4.0, len * 0.35);
        const rackN = 4 + Math.floor(rnd() * 4);
        const isScooterRack = rnd() < 0.30;
        const stepAlong = isScooterRack ? 1.15 : 0.92;
        const palette = isScooterRack ? CAMPUS_SCOOTER_PALETTE : CAMPUS_BIKE_PALETTE;
        const sharedColor = isScooterRack ? null : palette[Math.floor(rnd() * palette.length)];

        let placedInRack = 0;
        for (let k = 0; k < rackN && bikeItems.length < maxBikes; k++) {
          const d = rackStart + k * stepAlong;
          if (d > len - 8.5) break;
          const bx = x0 + ux * d + nx * side * latDist;
          const bz = z0 + uz * d + nz * side * latDist;
          if (!canPlaceBike(bx, bz, ri)) continue;
          const col = sharedColor !== null && rnd() < 0.72
            ? sharedColor
            : palette[Math.floor(rnd() * palette.length)];
          bikeItems.push({
            x: +bx.toFixed(2),
            y: Y_SIDEWALK,
            z: +bz.toFixed(2),
            yaw: +(baseYaw + (rnd() - 0.5) * 0.12).toFixed(3),
            color: col,
            isScooter: isScooterRack,
          });
          if (isScooterRack) scooterCount++;
          bikePos.push([bx, bz]);
          placedInRack++;
        }
        if (placedInRack > 0 && len < 70) break;
      }
    }
    if (bikeItems.length > 0) {
      addCampusBikesBatch(ambientGrp, bikeItems, { name: `${prefix}_Unified_Bikes` });
    }
  }

  // 3) 动态师生步行路线与轻聊小组（供 main.js 的 CampusPedestrians 挂载）
  const pedestrianRoutes = [];
  const pedestrianChatClusters = [];
  const pedGroundFn = (x, z) => {
    if (roadIndex && roadIndex.nearAny(x, z, 0.0)) return Y_ASPHALT;
    if (roadIndex && roadIndex.nearAny(x, z, ROAD_CURB_W + 2.8)) return Y_SIDEWALK;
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
    // 3a) 主/次干道与院系支路人行道步行线（swW >= 1.50m；宽人行道支持双人结伴与慢跑）
    for (let ri = 0; ri < smoothRoads.length; ri++) {
      const r = smoothRoads[ri];
      const pts = r.pts || [];
      if (pts.length < 2) continue;
      const w = r.width || 7.0;
      const spec = getSidewalkSpec ? getSidewalkSpec(r) : { swW: 2.2, treeInSidewalk: false };
      if ((spec.swW || 0) < 1.5) continue;
      const isWide = (spec.swW || 0) >= 2.2;
      const walkOff = w * 0.5 + ROAD_CURB_W + (spec.treeInSidewalk ? 1.50 : spec.swW * 0.46);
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

    // 先保底挑 4 条贴近出生点 mainGate 的活跃路线（玩家进校立即可见师生），其余按长度均匀铺开全校（上限 28 条）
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
      // 若路线跨度很长且紧邻出生点，让初始位置 t0 落在距离出生点最近的采样点，进校即见行人！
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

    // 3c) 2–4 组人行道驻足轻聊同学（优先在出生点可见范围放 1 组）
    const clusterPts = [];
    const maxClusters = Math.max(1, Math.min(4, Math.floor(pedestrianRoutes.length / 5)));
    const clusterPool = [...nearPool, ...farPool];
    for (let i = 0; i < clusterPool.length && pedestrianChatClusters.length < maxClusters; i++) {
      const c = clusterPool[i];
      if (!c.wide || c.pts.length < 2) continue;
      let cx = c.pts[0][0], cz = c.pts[0][1];
      let picked = false;
      for (let idx = 0; idx < c.pts.length; idx++) {
        const [tx, tz] = c.pts[idx];
        if (nearGate(tx, tz, 9.5) || nearSpawn(tx, tz, 6.0) || nearCrosswalk(tx, tz, 6.0)) continue;
        if (nearTree(tx, tz, 2.2) || nearAnyBuilding(tx, tz, 1.6) || (roadIndex && roadIndex.nearAny(tx, tz, 0.25))) continue;
        if (clusterPts.some((p) => (p[0] - tx) ** 2 + (p[1] - tz) ** 2 < 24 * 24)) continue;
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

  return {
    carCount,
    bikeCount: bikeItems.length - scooterCount,
    scooterCount,
    pedestrianRoutes,
    pedestrianChatClusters,
    pedestrianSeed: seed,
    getPedGroundY: pedGroundFn,
  };
}
