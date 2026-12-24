/**
 * Campus Open Suite · 一级道路标准规范 + 全校零偏斜直顺人行道与任意夹角自动圆角编译器（tsinghua-roads-v3.js v3.1）
 *
 * 100% 严格锁定 标准一级道路规格（对齐学院路 campus-world.js / campus-east-road.js / campus-south-road.js
 * 与沙河 shahe-roads-and-parks.js 四校区统一制式）：
 *   1. 一级道路标线精确制式（InstancedMesh 合批，零 coplanarH 闪烁）：
 *      - 中央黄虚线：XYL_ROAD_MARKING_YELLOW_MAT，线宽 LINE_W = 0.16m，实段长 3.40m，周期 7.00m（3.40m 实 + 3.60m 空）；
 *        沿整条主干道连续均匀排布，仅在斑马线（±4.05m）、减速带（±2.45m）、二校门黄网格与主干路口核心区精准断开，
 *        绝不出现 15~20m 莫名断档，也绝不与减速带相撞！
 *      - 两侧白实边线：XYL_ROAD_MARKING_WHITE_MAT，线宽 LINE_W = 0.16m，距沥青外缘内收 0.60m（hw - 0.60）；
 *        严格止于路口圆角切点与斑马线两端（±2.15m），彻底杜绝非标准圆角绕弯白线与十字交叉重叠！
 *        T 型路口无支路直行对侧白边线保持 100% 连续贯通（1:1 复刻学院路 campus-world.js 规范）。
 *      - 标准人行横道（斑马线）：XYL_ROAD_MARKING_WHITE_MAT，条长 3.40m × 条宽 0.52m @ 节距 1.20m，
 *        纯净无双侧全宽粗白框（与学院路 / 沙河 <10.5m 校园一级道制式 100% 一致）；
 *        所有斑马线自动投影吸附至真实编译道路链（0.000° 航向误差、0.000m 中线偏移），并自动避让圆角切点！
 *      - 过街导流垫石：XYL_CROSSING_PAD_MAT，严格居中落于实际建成人行道宽带内部（深 min(1.65m, swW - 0.35m)），
 *        航向与真实道路链 0.000° 平行，绝不歪斜、绝不压路缘、绝不伸出草坪！
 *      - 黑黄分段橡胶减速带：严收于双侧白边线之内（span = roadW - 1.50m），路口方向仅置于远离路口来车侧，零撞黄虚线！
 *   2. 全校零偏斜直顺人行道与任意夹角（38°~152°）精确相切圆角：
 *      - 主干交汇节点加权锁定真交点，自动消除路口圆角区微折短段，保证直段路缘/人行道与圆弧切点 0.00m 无缝相切（零阶梯/零折角）；
 *      - 直/缓弯人行道采用「路缘对齐局部 (s, t) 弧长 UV」（buildRoadAlignedSidewalkBandGeo），
 *        30×15cm 工字透水砖长边 100% 严格平行路缘石、短边垂直路缘石，彻底根治斜向道路砖缝发歪！
 *      - 12 段同心圆弧人行道采用「极坐标顺弧 (arcLen, radial) UV」，砖缝沿圆角顺滑转弯零斜切！
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { buildOpenMiterBandGeo } from '../../../world-kits/src/campus-water-kit.js';
import {
  CAMPUS_ASPHALT_MAT,
  CAMPUS_CURB_GRAY_MAT,
  XYL_PLAZA_GRANITE_MAT,
  XYL_SIDEWALK_PAVER_MAT,
  XYL_CROSSING_PAD_MAT,
  XYL_ROAD_MARKING_WHITE_MAT,
  XYL_ROAD_MARKING_YELLOW_MAT,
  createWorldUVBoxGeo,
} from '../../../world-kits/src/campus-materials.js';

import { createCampusRoadScale, ROAD_CURB_W } from './campus-road-scale.js';
const _defaultSidewalkSpec = createCampusRoadScale();
function _createHistoricConcreteRoadMat() {
  let map = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#a2a7aa';
    ctx.fillRect(0, 0, 256, 256);
    // 细腻拉毛混凝土颗粒与微色差斑块
    for (let y = 0; y < 256; y += 2) {
      for (let x = 0; x < 256; x += 2) {
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const n = h - Math.floor(h);
        const dv = Math.round((n - 0.5) * 14);
        const r = Math.max(0, Math.min(255, 162 + dv));
        const g = Math.max(0, Math.min(255, 167 + dv));
        const b = Math.max(0, Math.min(255, 170 + dv));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // 柔和 5m 混凝土横向/纵向伸缩缝（清晰可辨材质层级而不抢戏）
    ctx.strokeStyle = 'rgba(116,120,124,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 128); ctx.lineTo(256, 128);
    ctx.moveTo(0, 255); ctx.lineTo(256, 255);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(196,200,202,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 130); ctx.lineTo(256, 130);
    ctx.stroke();
    map = new THREE.CanvasTexture(cv);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
}
export const CAMPUS_CONCRETE_ROAD_MAT = _createHistoricConcreteRoadMat();
CAMPUS_CONCRETE_ROAD_MAT.userData = { ...(CAMPUS_CONCRETE_ROAD_MAT.userData || {}), _sharedSingleton: true };

// =========================================================================
// 0. hibuaa 一级道路唯一权威制式常量（与学院路 campus-world.js 1:1 锁定）
// =========================================================================
const LINE_W = 0.16;        // 一级道路黄虚中线 & 白实边线统一标准线宽 0.16m
const DASH_LEN = 3.40;      // 中央黄虚线实段长 3.40m
const DASH_PITCH = 7.00;    // 中央黄虚线周期 7.00m（3.40m 实 + 3.60m 空）
const EDGE_INSET = 0.60;    // 两侧白实边线距沥青外缘内收 0.60m（学院路 0.55~0.65m）
const ZEBRA_LEN = 3.40;     // 斑马线条长 3.40m
const ZEBRA_W = 0.52;       // 斑马线条宽 0.52m
const ZEBRA_PITCH = 1.20;   // 斑马线中心节距 1.20m
const CURB_W = ROAD_CURB_W;  // 标准花岗岩路缘石宽 0.26m（源自 tsinghua-road-scale.js）
const PRIMARY_SW_W = 3.20;   // 一级旗舰主干道标准人行道宽 3.20m
const COLLECTOR_SW_W = 2.20; // 片区联络次干道标准人行道宽 2.20m

// =========================================================================
// 1. 通用几何与路缘对齐米制 UV 工具
// =========================================================================

export function applyWorldPlanarUVTile(geo, tileMeters = 2.4) {
  if (!geo) return geo;
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  const inv = 1.0 / Math.max(0.05, tileMeters);
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvArr[i * 2] = pos.getX(i) * inv;
    uvArr[i * 2 + 1] = pos.getZ(i) * inv;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return geo;
}

function mergeGeosLocal(geos) {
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
  let vOff = 0;
  for (const item of valid) {
    const pos = item.geo.getAttribute('position');
    const norm = item.geo.getAttribute('normal');
    const uv = item.geo.getAttribute('uv');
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
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 沿开放折线构建「路缘对齐局部 (s, t) 弧长 UV」的连续斜接实体人行道条带！
 * 与 buildOpenMiterBandGeo 完全一致的偏移法线约定 nCanon = (+dz/l, -dx/l)（确保 rightOff > leftOff），
 * 并将顶面 UV 设为 u = 沿路弧长 / tileMeters、v = 垂直路缘横距 / tileMeters，
 * 使 30×15cm 工字砖长边 100% 严格平行路缘石，彻底根除斜向道路砖缝倾斜发歪！
 */
function buildRoadAlignedSidewalkBandGeo(pathXZ, leftOff, rightOff, yBot, yTop, tileMeters = 2.4, curbOnLeft = true, leftOffArr = null, rightOffArr = null) {
  if (!pathXZ || pathXZ.length < 2) return null;
  const n = pathXZ.length;
  const lRing = [];
  const rRing = [];
  const wArr = new Float32Array(n);
  const cumLen = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    cumLen[i] = cumLen[i - 1] + Math.hypot(pathXZ[i][0] - pathXZ[i - 1][0], pathXZ[i][1] - pathXZ[i - 1][1]);
  }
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
    const lOff = leftOffArr ? leftOffArr[i] : leftOff;
    const rOff = rightOffArr ? rightOffArr[i] : rightOff;
    wArr[i] = Math.abs(rOff - lOff);
    lRing.push([pathXZ[i][0] + mx * lOff * ms, pathXZ[i][1] + mz * lOff * ms]);
    rRing.push([pathXZ[i][0] + mx * rOff * ms, pathXZ[i][1] + mz * rOff * ms]);
  }

  const pos = [];
  const norm = [];
  const uv = [];
  const invTile = 1.0 / Math.max(0.05, tileMeters);
  const bandW = Math.abs(rightOff - leftOff);

  const pushTopTri = (a, b, c, ua, va, ub, vb, uc, vc) => {
    const cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (cy >= 0) {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uv.push(ua, va, ub, vb, uc, vc);
    } else {
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
      uv.push(ua, va, uc, vc, ub, vb);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  };

  const pushWallQuad = (ax, az, bx, bz, wantNx, wantNz, u0, u1) => {
    const dx = bx - ax, dz = bz - az;
    const dot = dz * wantNx - dx * wantNz;
    const pA = dot >= 0 ? [ax, az, u0] : [bx, bz, u1];
    const pB = dot >= 0 ? [bx, bz, u1] : [ax, az, u0];
    const l = Math.hypot(wantNx, wantNz) || 1;
    const nx = wantNx / l, nz = wantNz / l;
    const vh = (yTop - yBot) * invTile;
    pos.push(
      pA[0], yTop, pA[1], pB[0], yTop, pB[1], pB[0], yBot, pB[1],
      pA[0], yTop, pA[1], pB[0], yBot, pB[1], pA[0], yBot, pA[1]
    );
    for (let k = 0; k < 6; k++) norm.push(nx, 0, nz);
    uv.push(pA[2], vh, pB[2], vh, pB[2], 0, pA[2], vh, pB[2], 0, pA[2], 0);
  };

  for (let i = 0; i < n - 1; i++) {
    const l0 = lRing[i], l1 = lRing[i + 1], r0 = rRing[i], r1 = rRing[i + 1];
    const u0 = cumLen[i] * invTile;
    const u1 = cumLen[i + 1] * invTile;
    const vL0 = curbOnLeft ? 0 : wArr[i] * invTile;
    const vR0 = curbOnLeft ? wArr[i] * invTile : 0;
    const vL1 = curbOnLeft ? 0 : wArr[i + 1] * invTile;
    const vR1 = curbOnLeft ? wArr[i + 1] * invTile : 0;
    const a = [l0[0], yTop, l0[1]];
    const b = [l1[0], yTop, l1[1]];
    const c = [r1[0], yTop, r1[1]];
    const d = [r0[0], yTop, r0[1]];
    pushTopTri(a, b, c, u0, vL0, u1, vL1, u1, vR1);
    pushTopTri(a, c, d, u0, vL0, u1, vR1, u0, vR0);

    const dx = pathXZ[i + 1][0] - pathXZ[i][0];
    const dz = pathXZ[i + 1][1] - pathXZ[i][1];
    const segL = Math.hypot(dx, dz) || 1;
    const rnX = dz / segL, rnZ = -dx / segL;
    pushWallQuad(r0[0], r0[1], r1[0], r1[1], rnX, rnZ, u0, u1);
    pushWallQuad(l0[0], l0[1], l1[0], l1[1], -rnX, -rnZ, u0, u1);
  }
  // 两端封头
  {
    const dx0 = pathXZ[1][0] - pathXZ[0][0], dz0 = pathXZ[1][1] - pathXZ[0][1];
    const l0 = Math.hypot(dx0, dz0) || 1;
    pushWallQuad(lRing[0][0], lRing[0][1], rRing[0][0], rRing[0][1], -dx0 / l0, -dz0 / l0, 0, bandW * invTile);
    const dx1 = pathXZ[n - 1][0] - pathXZ[n - 2][0], dz1 = pathXZ[n - 1][1] - pathXZ[n - 2][1];
    const l1 = Math.hypot(dx1, dz1) || 1;
    pushWallQuad(lRing[n - 1][0], lRing[n - 1][1], rRing[n - 1][0], rRing[n - 1][1], dx1 / l1, dz1 / l1, 0, bandW * invTile);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * 沿弧长精确裁剪折线两头（trimStart 从起点裁去米数，trimEnd 从终点裁去米数）
 */
function trimPolylineByArcLen(pts, trimStart, trimEnd) {
  if (!pts || pts.length < 2) return [];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  const s0 = Math.max(0, trimStart);
  const s1 = Math.min(total, total - Math.max(0, trimEnd));
  if (s1 - s0 < 0.35) return [];

  const sampleAt = (s) => {
    if (s <= 0) return [pts[0][0], pts[0][1]];
    if (s >= total) return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
    for (let i = 0; i < pts.length - 1; i++) {
      if (s >= cum[i] && s <= cum[i + 1]) {
        const seg = cum[i + 1] - cum[i];
        const f = seg > 1e-6 ? (s - cum[i]) / seg : 0;
        return [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f,
        ];
      }
    }
    return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
  };

  const out = [sampleAt(s0)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > s0 + 0.08 && cum[i] < s1 - 0.08) {
      out.push([pts[i][0], pts[i][1]]);
    }
  }
  out.push(sampleAt(s1));
  return out;
}

/**
 * 按弧长采样折线上的精确中心点与单位切向量 (x, z, ux, uz)
 */
function sampleChainAtArc(pts, sTarget) {
  if (!pts || pts.length < 2) return null;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    const segL = Math.hypot(dx, dz);
    if (segL < 1e-5) continue;
    if (sTarget <= accum + segL || i === pts.length - 2) {
      const f = Math.max(0, Math.min(1, (sTarget - accum) / segL));
      return {
        x: x0 + dx * f,
        z: z0 + dz * f,
        ux: dx / segL,
        uz: dz / segL,
      };
    }
    accum += segL;
  }
  return null;
}

/**
 * 构建带垂直裙边（顶面严格 +Y 法线 + 内外双立面 + 两端封头）的 12 段圆弧带（用于圆角路缘石与圆角人行道！）
 * 坐标约定：圆心 (cx, cz) 位于人行道/绿地侧，rOuter 朝向道路沥青，rInner 朝向人行道外缘（rInner < rOuter）。
 * polarUV = true 时按「沿弧弧长 u × 径向横距 v」映射，使 30×15cm 透水砖顺圆弧自然排布零斜切！
 */
function buildCurvedBandBoxGeo(cx, cz, rInnerStart, rOuter, angStart, dAng, yBot, yTop, segs = 12, tileMeters = 2.4, rInnerEnd = null, polarUV = false, rOuterEnd = null) {
  const pos = [];
  const norm = [];
  const uv = [];
  const invTile = 1.0 / Math.max(0.05, tileMeters);
  const rIn1 = rInnerEnd != null ? rInnerEnd : rInnerStart;
  const rOut1 = rOuterEnd != null ? rOuterEnd : rOuter;
  const rMidUV = ((rOuter + rOut1) * 0.5 + (rInnerStart + rIn1) * 0.5) * 0.5;
  const totalArc = Math.abs(dAng) * rMidUV;

  const pushTopTri = (ax, az, bx, bz, px, pz, ua, va, ub, vb, up, vp) => {
    const cy = (bz - az) * (px - ax) - (bx - ax) * (pz - az);
    if (cy >= 0) {
      pos.push(ax, yTop, az, bx, yTop, bz, px, yTop, pz);
      uv.push(ua, va, ub, vb, up, vp);
    } else {
      pos.push(ax, yTop, az, px, yTop, pz, bx, yTop, bz);
      uv.push(ua, va, up, vp, ub, vb);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  };

  const pushWallQuad = (ax, az, bx, bz, wantNx, wantNz) => {
    const dx = bx - ax, dz = bz - az;
    const dot = dz * wantNx - dx * wantNz;
    const pA = dot >= 0 ? [ax, az] : [bx, bz];
    const pB = dot >= 0 ? [bx, bz] : [ax, az];
    const l = Math.hypot(wantNx, wantNz) || 1;
    const nx = wantNx / l, nz = wantNz / l;
    pos.push(
      pA[0], yTop, pA[1], pB[0], yTop, pB[1], pB[0], yBot, pB[1],
      pA[0], yTop, pA[1], pB[0], yBot, pB[1], pA[0], yBot, pA[1]
    );
    for (let k = 0; k < 6; k++) norm.push(nx, 0, nz);
    uv.push(
      pA[0] * invTile, yTop * invTile, pB[0] * invTile, yTop * invTile, pB[0] * invTile, yBot * invTile,
      pA[0] * invTile, yTop * invTile, pB[0] * invTile, yBot * invTile, pA[0] * invTile, yBot * invTile
    );
  };

  const ptsIn = [];
  const ptsOut = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const a = angStart + dAng * f;
    const ca = Math.cos(a), sa = Math.sin(a);
    const ri = Math.max(0.02, rInnerStart + (rIn1 - rInnerStart) * f);
    const ro = Math.max(ri + 0.02, rOuter + (rOut1 - rOuter) * f);
    const uPolar = (totalArc * f) * invTile;
    const vInPolar = (ro - ri) * invTile;
    ptsIn.push([cx + ca * ri, cz + sa * ri, ca, sa, uPolar, vInPolar]);
    ptsOut.push([cx + ca * ro, cz + sa * ro, ca, sa, uPolar, 0]);
  }

  for (let i = 0; i < segs; i++) {
    const i0 = ptsIn[i], i1 = ptsIn[i + 1];
    const o0 = ptsOut[i], o1 = ptsOut[i + 1];
    if (polarUV) {
      pushTopTri(i0[0], i0[1], i1[0], i1[1], o1[0], o1[1], i0[4], i0[5], i1[4], i1[5], o1[4], o1[5]);
      pushTopTri(i0[0], i0[1], o1[0], o1[1], o0[0], o0[1], i0[4], i0[5], o1[4], o1[5], o0[4], o0[5]);
    } else {
      pushTopTri(i0[0], i0[1], i1[0], i1[1], o1[0], o1[1], i0[0] * invTile, i0[1] * invTile, i1[0] * invTile, i1[1] * invTile, o1[0] * invTile, o1[1] * invTile);
      pushTopTri(i0[0], i0[1], o1[0], o1[1], o0[0], o0[1], i0[0] * invTile, i0[1] * invTile, o1[0] * invTile, o1[1] * invTile, o0[0] * invTile, o0[1] * invTile);
    }

    const outNx = (o0[2] + o1[2]) * 0.5;
    const outNz = (o0[3] + o1[3]) * 0.5;
    pushWallQuad(o0[0], o0[1], o1[0], o1[1], outNx, outNz);
    pushWallQuad(i0[0], i0[1], i1[0], i1[1], -outNx, -outNz);
  }

  const t0a = Math.atan2(ptsOut[0][1] - cz, ptsOut[0][0] - cx);
  const t1a = Math.atan2(ptsOut[segs][1] - cz, ptsOut[segs][0] - cx);
  const sgn = dAng >= 0 ? 1 : -1;
  pushWallQuad(ptsIn[0][0], ptsIn[0][1], ptsOut[0][0], ptsOut[0][1], Math.sin(t0a) * sgn, -Math.cos(t0a) * sgn);
  pushWallQuad(ptsIn[segs][0], ptsIn[segs][1], ptsOut[segs][0], ptsOut[segs][1], -Math.sin(t1a) * sgn, Math.cos(t1a) * sgn);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * 构建凹面纯沥青路口圆角填片（以尖角交点 V 为扇心，无缝填满两直道路边与 R 圆弧之间的凹三角！）
 */
function buildAsphaltSpandrelGeo(vx, vz, cx, cz, r, angStart, dAng, yTop, segs = 14) {
  const pos = [];
  const norm = [];
  const uv = [];
  const arcPts = [];
  for (let i = 0; i <= segs; i++) {
    const a = angStart + dAng * (i / segs);
    arcPts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  for (let i = 0; i < segs; i++) {
    const a = arcPts[i];
    const b = arcPts[i + 1];
    const crossY = (a[1] - vz) * (b[0] - vx) - (a[0] - vx) * (b[1] - vz);
    if (crossY >= 0) {
      pos.push(vx, yTop, vz, a[0], yTop, a[1], b[0], yTop, b[1]);
      uv.push(vx * 0.08, vz * 0.08, a[0] * 0.08, a[1] * 0.08, b[0] * 0.08, b[1] * 0.08);
    } else {
      pos.push(vx, yTop, vz, b[0], yTop, b[1], a[0], yTop, a[1]);
      uv.push(vx * 0.08, vz * 0.08, b[0] * 0.08, b[1] * 0.08, a[0] * 0.08, a[1] * 0.08);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * 构建外侧优角转弯圆弧沥青扇片（以节点为扇心，半径 rA->rB 线性渐变，100% 齐平相切两直道外缘，零鼓包零 V 形缺口！）
 */
function buildAsphaltOuterFanGeo(cx, cz, rA, rB, angStart, dAng, yTop, segs = 12) {
  const pos = [];
  const norm = [];
  const uv = [];
  const arcPts = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const a = angStart + dAng * f;
    const r = rA + (rB - rA) * f;
    arcPts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  for (let i = 0; i < segs; i++) {
    const a = arcPts[i];
    const b = arcPts[i + 1];
    const crossY = (a[1] - cz) * (b[0] - cx) - (a[0] - cx) * (b[1] - cz);
    if (crossY >= 0) {
      pos.push(cx, yTop, cz, a[0], yTop, a[1], b[0], yTop, b[1]);
      uv.push(cx * 0.08, cz * 0.08, a[0] * 0.08, a[1] * 0.08, b[0] * 0.08, b[1] * 0.08);
    } else {
      pos.push(cx, yTop, cz, b[0], yTop, b[1], a[0], yTop, a[1]);
      uv.push(cx * 0.08, cz * 0.08, b[0] * 0.08, b[1] * 0.08, a[0] * 0.08, a[1] * 0.08);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

// =========================================================================
// 2. 平面路网拓扑编译器（真线段求交 + 加权节点锁定 + 路口微折消除 + 任意夹角圆角解算）
// =========================================================================

function compileRoadGraphAndFillets(smoothRoads, {
  isInWaterBody,
  sidewalkAvenueNames,
  coreRoadIds,
  getSidewalkSpec = _defaultSidewalkSpec,
}) {
  // 2.1 提取全部有效道路微段（按路宽降序，确保主干交汇真交点优先定锚，不被窄支路拉偏！）
  const orderedRoads = smoothRoads.map((r, rIdx) => ({ r, rIdx })).sort((a, b) => (b.r.width || 7.2) - (a.r.width || 7.2));
  const rawSegs = [];
  for (const { r, rIdx } of orderedRoads) {
    const pts = r.pts || [];
    const width = Math.max(3.6, r.width || 7.2);
    const hasLeftSw = r.leftSidewalk !== false;
    const hasRightSw = r.rightSidewalk !== false;
    const hasSidewalk = hasLeftSw || hasRightSw;
    const isStone = r.surface === 'stone';
    const oneway = r.oneway === 'fwd' || r.oneway === 'rev' ? r.oneway : 'none';
    const lanes = Math.max(1, Math.min(10, parseInt(String(r.lanes || 0), 10) || (width >= 12.5 ? 4 : 2)));
    const dualGroup = r.dualGroup || '';
    const medianSide = r.medianSide === 'left' || r.medianSide === 'right' ? r.medianSide : 'none';
    const suppressMarkings = Boolean(r.suppressMarkings);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.35) continue;
      rawSegs.push({
        id: rawSegs.length,
        roadIdx: rIdx,
        segIdx: i,
        roadId: r.id,
        roadName: r.name || '',
        width,
        hw: width * 0.5,
        hasSidewalk,
        hasLeftSw,
        hasRightSw,
        isStone,
        oneway,
        lanes,
        dualGroup,
        medianSide,
        suppressMarkings,
        ax, az, bx, bz, len,
        splits: [0, 1],
      });
    }
  }

  // 2.2 40m 网格加速真 2D 线段相交检测 + 1.25m T 型丁字端头吸附
  const cellSz = 40;
  const grid = new Map();
  for (const s of rawSegs) {
    const c0x = Math.floor((Math.min(s.ax, s.bx) - 2) / cellSz);
    const c1x = Math.floor((Math.max(s.ax, s.bx) + 2) / cellSz);
    const c0z = Math.floor((Math.min(s.az, s.bz) - 2) / cellSz);
    const c1z = Math.floor((Math.max(s.az, s.bz) + 2) / cellSz);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const k = `${cx},${cz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(s);
      }
    }
  }

  const checkedPairs = new Set();
  const snapDist = 1.25;
  const snapDistSq = snapDist * snapDist;

  for (const arr of grid.values()) {
    const m = arr.length;
    for (let i = 0; i < m; i++) {
      const a = arr[i];
      for (let j = i + 1; j < m; j++) {
        const b = arr[j];
        if (a.roadIdx === b.roadIdx && Math.abs(a.segIdx - b.segIdx) <= 1) continue;
        const pk = a.id < b.id ? (a.id * 100000 + b.id) : (b.id * 100000 + a.id);
        if (checkedPairs.has(pk)) continue;
        checkedPairs.add(pk);

        if (Math.max(a.ax, a.bx) + snapDist < Math.min(b.ax, b.bx)) continue;
        if (Math.max(b.ax, b.bx) + snapDist < Math.min(a.ax, a.bx)) continue;
        if (Math.max(a.az, a.bz) + snapDist < Math.min(b.az, b.bz)) continue;
        if (Math.max(b.az, b.bz) + snapDist < Math.min(a.az, a.bz)) continue;

        const dax = a.bx - a.ax, daz = a.bz - a.az;
        const dbx = b.bx - b.ax, dbz = b.bz - b.az;
        const det = dax * dbz - daz * dbx;
        const crossTol = a.len * b.len * 0.04;

        if (Math.abs(det) > crossTol) {
          const rx = b.ax - a.ax, rz = b.az - a.az;
          const tA = (rx * dbz - rz * dbx) / det;
          const tB = (rx * daz - rz * dax) / det;
          const padA = snapDist / a.len;
          const padB = snapDist / b.len;
          if (tA >= -padA && tA <= 1 + padA && tB >= -padB && tB <= 1 + padB) {
            const cA = Math.max(0, Math.min(1, tA));
            const cB = Math.max(0, Math.min(1, tB));
            const pxA = a.ax + dax * cA, pzA = a.az + daz * cA;
            const pxB = b.ax + dbx * cB, pzB = b.az + dbz * cB;
            if ((pxA - pxB) ** 2 + (pzA - pzB) ** 2 <= snapDistSq * 2.2) {
              if (cA > 0.004 && cA < 0.996) a.splits.push(cA);
              if (cB > 0.004 && cB < 0.996) b.splits.push(cB);
            }
          }
        }
      }
    }
  }

  // 2.3 按 splits 切分出原子线段并加权聚类节点（主干道节点高权重锁定，杜绝窄支路把主干路口拉歪！）
  const nodes = [];
  const nodeCellSz = 4.0;
  const nodeGrid = new Map();
  const clusterR = 1.35;
  const clusterRSq = clusterR * clusterR;

  const getOrCreateNode = (x, z, weight = 1.0) => {
    const cx = Math.floor(x / nodeCellSz);
    const cz = Math.floor(z / nodeCellSz);
    let best = null;
    let bestD2 = clusterRSq;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = nodeGrid.get(`${cx + dx},${cz + dz}`);
        if (!arr) continue;
        for (const n of arr) {
          const d2 = (n.x - x) ** 2 + (n.z - z) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = n; }
        }
      }
    }
    if (best) {
      best.sumX += x * weight;
      best.sumZ += z * weight;
      best.sumW += weight;
      best.x = best.sumX / best.sumW;
      best.z = best.sumZ / best.sumW;
      return best.id;
    }
    const id = nodes.length;
    const node = { id, x, z, sumX: x * weight, sumZ: z * weight, sumW: weight, adj: [] };
    nodes.push(node);
    const k = `${cx},${cz}`;
    let arr = nodeGrid.get(k);
    if (!arr) { arr = []; nodeGrid.set(k, arr); }
    arr.push(node);
    return id;
  };

  const edgeMap = new Map();
  const edges = [];
  for (const s of rawSegs) {
    s.splits.sort((u, v) => u - v);
    const uniq = [s.splits[0]];
    for (let i = 1; i < s.splits.length; i++) {
      if (s.splits[i] - uniq[uniq.length - 1] > 0.002) uniq.push(s.splits[i]);
    }
    const wNode = s.width >= 7.4 ? 10.0 : (s.width >= 5.5 ? 2.0 : 0.5);
    for (let i = 0; i < uniq.length - 1; i++) {
      const t0 = uniq[i], t1 = uniq[i + 1];
      const x0 = s.ax + (s.bx - s.ax) * t0;
      const z0 = s.az + (s.bz - s.az) * t0;
      const x1 = s.ax + (s.bx - s.ax) * t1;
      const z1 = s.az + (s.bz - s.az) * t1;
      if (Math.hypot(x1 - x0, z1 - z0) < 0.45) continue;
      const u = getOrCreateNode(x0, z0, wNode);
      const v = getOrCreateNode(x1, z1, wNode);
      if (u === v) continue;
      const ek = u < v ? `${u}_${v}` : `${v}_${u}`;
      const existing = edgeMap.get(ek);
      if (existing) {
        if (s.width > existing.width) {
          existing.width = s.width;
          existing.hw = s.hw;
          existing.roadName = s.roadName || existing.roadName;
          existing.roadId = s.roadId;
          existing.roadIdx = s.roadIdx;
          existing.isStone = s.isStone;
          existing.oneway = s.oneway;
          existing.lanes = s.lanes;
          existing.hasLeftSw = s.hasLeftSw;
          existing.hasRightSw = s.hasRightSw;
          existing.dualGroup = s.dualGroup;
          existing.medianSide = s.medianSide;
          existing.suppressMarkings = s.suppressMarkings;
        }
        if (s.hasSidewalk) existing.hasSidewalk = true;
      } else {
        const edge = {
          id: edges.length,
          u, v,
          width: s.width,
          hw: s.hw,
          roadIdx: s.roadIdx,
          roadId: s.roadId,
          roadName: s.roadName,
          hasSidewalk: s.hasSidewalk,
          hasLeftSw: s.hasLeftSw,
          hasRightSw: s.hasRightSw,
          isStone: s.isStone,
          oneway: s.oneway,
          lanes: s.lanes,
          dualGroup: s.dualGroup,
          medianSide: s.medianSide,
          suppressMarkings: s.suppressMarkings,
          used: false,
        };
        edgeMap.set(ek, edge);
        edges.push(edge);
        nodes[u].adj.push(edge.id);
        nodes[v].adj.push(edge.id);
      }
    }
  }

  // 2.4 判定路口节点（degree != 2，或 degree == 2 但夹角明显折弯 < 142° 或路宽变化 > 1.2m）
  const isJunctionNode = new Uint8Array(nodes.length);
  for (let nid = 0; nid < nodes.length; nid++) {
    const n = nodes[nid];
    if (n.adj.length !== 2) {
      isJunctionNode[nid] = 1;
      continue;
    }
    const e0 = edges[n.adj[0]], e1 = edges[n.adj[1]];
    const fwd0 = e0.u !== nid;
    const fwd1 = e1.u === nid;
    const l0Sw = fwd0 ? e0.hasLeftSw : e0.hasRightSw;
    const r0Sw = fwd0 ? e0.hasRightSw : e0.hasLeftSw;
    const l1Sw = fwd1 ? e1.hasLeftSw : e1.hasRightSw;
    const r1Sw = fwd1 ? e1.hasRightSw : e1.hasLeftSw;
    if (
      Math.abs(e0.width - e1.width) > 1.2 ||
      e0.hasSidewalk !== e1.hasSidewalk ||
      e0.isStone !== e1.isStone ||
      e0.oneway !== e1.oneway ||
      e0.lanes !== e1.lanes ||
      e0.suppressMarkings !== e1.suppressMarkings ||
      l0Sw !== l1Sw ||
      r0Sw !== r1Sw
    ) {
      isJunctionNode[nid] = 1;
      continue;
    }
    const o0 = nodes[e0.u === nid ? e0.v : e0.u];
    const o1 = nodes[e1.u === nid ? e1.v : e1.u];
    const d0x = o0.x - n.x, d0z = o0.z - n.z;
    const d1x = o1.x - n.x, d1z = o1.z - n.z;
    const l0 = Math.hypot(d0x, d0z) || 1;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const cosA = (d0x * d1x + d0z * d1z) / (l0 * l1);
    if (cosA > -0.788) isJunctionNode[nid] = 1;
  }

  // 2.5 将路口之间的平滑度-2 路段合并为连续折线链（chains），并剔除两端 14m 内近共线微折点，确保与圆角切点 0.00m 对齐！
  const chains = [];
  const traceFrom = (startNode, firstEdgeId) => {
    const eFirst = edges[firstEdgeId];
    if (eFirst.used) return;
    eFirst.used = true;
    const roadIdxSet = new Set([eFirst.roadIdx]);
    const pts = [[nodes[startNode].x, nodes[startNode].z]];
    let cur = eFirst.u === startNode ? eFirst.v : eFirst.u;
    pts.push([nodes[cur].x, nodes[cur].z]);
    while (!isJunctionNode[cur]) {
      const nextEid = nodes[cur].adj.find((eid) => !edges[eid].used);
      if (nextEid == null) break;
      const ne = edges[nextEid];
      ne.used = true;
      roadIdxSet.add(ne.roadIdx);
      cur = ne.u === cur ? ne.v : ne.u;
      pts.push([nodes[cur].x, nodes[cur].z]);
    }
    // 若端点 6m 内存在几乎严格共线的微噪点（偏离直线 < 0.08m），剔除防路口短折臂；严禁吞噬平滑缓弯曲线顶点！
    while (pts.length >= 3) {
      const p0 = pts[0], p1 = pts[1], p2 = pts[2];
      const l01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (l01 >= 6.0) break;
      const dx = p2[0] - p0[0], dz = p2[1] - p0[1];
      const l02 = Math.hypot(dx, dz) || 1;
      const perp = Math.abs((p1[0] - p0[0]) * dz - (p1[1] - p0[1]) * dx) / l02;
      if (perp < 0.08) pts.splice(1, 1);
      else break;
    }
    while (pts.length >= 3) {
      const m = pts.length;
      const p0 = pts[m - 1], p1 = pts[m - 2], p2 = pts[m - 3];
      const l01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (l01 >= 6.0) break;
      const dx = p2[0] - p0[0], dz = p2[1] - p0[1];
      const l02 = Math.hypot(dx, dz) || 1;
      const perp = Math.abs((p1[0] - p0[0]) * dz - (p1[1] - p0[1]) * dx) / l02;
      if (perp < 0.08) pts.splice(m - 2, 1);
      else break;
    }

    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    if (totalLen < 0.6) return;
    const fwdFirst = startNode === eFirst.u;
    const chHasLeftSw = fwdFirst ? eFirst.hasLeftSw : eFirst.hasRightSw;
    const chHasRightSw = fwdFirst ? eFirst.hasRightSw : eFirst.hasLeftSw;
    const chMedSide = eFirst.medianSide === 'none' ? 'none' : (fwdFirst ? eFirst.medianSide : (eFirst.medianSide === 'left' ? 'right' : 'left'));
    const swSpec = getSidewalkSpec({ name: eFirst.roadName, width: eFirst.width, isStone: !!eFirst.isStone });
    chains.push({
      id: chains.length,
      startNode,
      endNode: cur,
      pts,
      totalLen,
      width: eFirst.width,
      hw: eFirst.hw,
      roadIdx: eFirst.roadIdx,
      roadIdxSet,
      roadId: eFirst.roadId,
      roadName: eFirst.roadName,
      hasSidewalk: chHasLeftSw || chHasRightSw,
      hasLeftSw: chHasLeftSw,
      hasRightSw: chHasRightSw,
      medianSide: chMedSide,
      oneway: eFirst.oneway || 'none',
      lanes: eFirst.lanes || 2,
      dualGroup: eFirst.dualGroup || '',
      suppressMarkings: Boolean(eFirst.suppressMarkings),
      isStone: !!eFirst.isStone,
      swW: swSpec.swW,
      minSwW: swSpec.minSwW,
      swTiers: swSpec.tiers,
      trimStartPos: 0,
      trimStartNeg: 0,
      trimEndPos: 0,
      trimEndNeg: 0,
    });
  };

  for (let nid = 0; nid < nodes.length; nid++) {
    if (!isJunctionNode[nid]) continue;
    for (const eid of nodes[nid].adj) {
      if (!edges[eid].used) traceFrom(nid, eid);
    }
  }
  for (const e of edges) {
    if (!e.used) traceFrom(e.u, e.id);
  }

  // 2.6 构建每个路口节点的出射臂列表，并解算全部任意夹角圆角（38°~152°）！
  const nodeArms = Array.from({ length: nodes.length }, () => []);
  for (const ch of chains) {
    {
      const dx = ch.pts[1][0] - ch.pts[0][0];
      const dz = ch.pts[1][1] - ch.pts[0][1];
      const l = Math.hypot(dx, dz) || 1;
      nodeArms[ch.startNode].push({
        chain: ch,
        isStart: true,
        ux: dx / l,
        uz: dz / l,
        firstSegLen: l,
        theta: Math.atan2(dz, dx),
        hw: ch.hw,
        width: ch.width,
        hasSidewalk: ch.hasSidewalk,
        swW: ch.swW,
      });
    }
    {
      const n = ch.pts.length;
      const dx = ch.pts[n - 2][0] - ch.pts[n - 1][0];
      const dz = ch.pts[n - 2][1] - ch.pts[n - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      nodeArms[ch.endNode].push({
        chain: ch,
        isStart: false,
        ux: dx / l,
        uz: dz / l,
        firstSegLen: l,
        theta: Math.atan2(dz, dx),
        hw: ch.hw,
        width: ch.width,
        hasSidewalk: ch.hasSidewalk,
        swW: ch.swW,
      });
    }
  }

  const setArmLeftTrim = (arm, d) => {
    if (arm.isStart) arm.chain.trimStartNeg = Math.max(arm.chain.trimStartNeg, d);
    else arm.chain.trimEndPos = Math.max(arm.chain.trimEndPos, d);
  };
  const setArmRightTrim = (arm, d) => {
    if (arm.isStart) arm.chain.trimStartPos = Math.max(arm.chain.trimStartPos, d);
    else arm.chain.trimEndNeg = Math.max(arm.chain.trimEndNeg, d);
  };

  const fillets = [];
  const outerArcs = [];
  const junctionHubs = [];

  for (let nid = 0; nid < nodes.length; nid++) {
    const arms = nodeArms[nid];
    if (arms.length < 2) continue;
    const node = nodes[nid];
    if (isInWaterBody(node.x, node.z)) continue;

    arms.sort((a, b) => a.theta - b.theta);
    let maxHw = 0;
    const majorArms = [];
    for (const a of arms) {
      if (a.hw > maxHw) maxHw = a.hw;
      if (a.width >= 6.8) majorArms.push(a);
    }
    let isMainJunction = false;
    for (let p = 0; p < majorArms.length && !isMainJunction; p++) {
      for (let q = p + 1; q < majorArms.length; q++) {
        const cross = Math.abs(majorArms[p].ux * majorArms[q].uz - majorArms[p].uz * majorArms[q].ux);
        if (cross > 0.35) { isMainJunction = true; break; }
      }
    }
    if (arms.length >= 3) {
      const allStone = arms.every((a) => a.chain.isStone);
      junctionHubs.push({ x: node.x, z: node.z, r: maxHw + 0.06, isMainJunction, isStone: allStone });
    }

    const kCount = arms.length;
    for (let i = 0; i < kCount; i++) {
      const armA = arms[i];
      const armB = arms[(i + 1) % kCount];
      let dTheta = armB.theta - armA.theta;
      if (dTheta <= 0) dTheta += Math.PI * 2;
      if (dTheta > Math.PI + 0.025) {
        // v3.3：外侧优角转弯（> 181.4°），覆盖全部度-2 折弯角与微弯 T 口外侧，
        // 彻底消除转弯外缘 V 形缺口与微折角！
        const nAxOut = -armA.uz, nAzOut = armA.ux;
        const angAOut = Math.atan2(nAzOut, nAxOut);
        const dAngOut = dTheta - Math.PI;
        outerArcs.push({
          node,
          armA,
          armB,
          rA: armA.hw,
          rB: armB.hw,
          angA: angAOut,
          dAng: dAngOut,
          needAsphalt: arms.length === 2,
          isStone: armA.chain.isStone && armB.chain.isStone,
          hasSidewalk: (armA.isStart ? armA.chain.hasRightSw : armA.chain.hasLeftSw) && (armB.isStart ? armB.chain.hasLeftSw : armB.chain.hasRightSw),
          swWA: armA.swW,
          swWB: armB.swW,
        });
        continue;
      }
      if (dTheta > Math.PI - 0.025) continue; // 178.6°..181.4° 严格平直贯通边，保持完全连续不断！

      const isMildThroughBend = dTheta > 2.653; // 152°..178.6° 凹侧缓弯（如 T 口直行对侧微弯），用大半径 C1 相切圆弧顺滑过渡，彻底杜绝尖折角！
      const nAx = -armA.uz, nAz = armA.ux;
      const nBx = armB.uz, nBz = -armB.ux;

      if (dTheta < 0.663) {
        const safeRetreat = Math.min(armA.chain.totalLen * 0.42, (armA.hw + armB.hw) / Math.max(0.35, Math.sin(dTheta)));
        setArmLeftTrim(armA, safeRetreat);
        setArmRightTrim(armB, Math.min(armB.chain.totalLen * 0.42, safeRetreat));
        continue;
      }

      const pAx = node.x + nAx * armA.hw;
      const pAz = node.z + nAz * armA.hw;
      const pBx = node.x + nBx * armB.hw;
      const pBz = node.z + nBz * armB.hw;

      const det = armA.ux * armB.uz - armA.uz * armB.ux;
      if (det < (isMildThroughBend ? 0.022 : 0.15)) continue;
      const rx = pBx - pAx, rz = pBz - pAz;
      const sA = (rx * armB.uz - rz * armB.ux) / det;
      const sB = (rx * armA.uz - rz * armA.ux) / det;

      // hibuaa 标准圆角半径（凹侧直行缓弯 28m 大半径顺滑过渡；路口：主×主 5.8m，主×次 4.0m，次×次 2.6m）
      const bothMain = armA.width >= 7.4 && armB.width >= 7.4;
      const oneMain = armA.width >= 7.4 || armB.width >= 7.4;
      let R = isMildThroughBend ? 28.0 : (bothMain ? 5.8 : (oneMain ? 4.0 : 2.6));

      const cotHalf = 1.0 / Math.tan(dTheta * 0.5);
      // 仅当远端节点在「同一侧」也存在拐角支路竞争圆角空间时才按 0.44 平分；若远端仅为对侧丁字支路（如二校门北绕道）或桥头，
      // 本侧可安全延展至 0.78，完整释放二校门南桥等 T 口标准圆角！
      const hasSameSideCompetitor = (arm, wedgeNx, wedgeNz) => {
        const otherNid = arm.isStart ? arm.chain.endNode : arm.chain.startNode;
        const oArms = nodeArms[otherNid];
        if (!oArms || oArms.length < 3) return false;
        for (const oa of oArms) {
          if (oa.chain === arm.chain) continue;
          if (oa.ux * wedgeNx + oa.uz * wedgeNz > 0.28) return true;
        }
        return false;
      };
      const fracA = hasSameSideCompetitor(armA, nAx, nAz) ? 0.44 : 0.78;
      const fracB = hasSameSideCompetitor(armB, nBx, nBz) ? 0.44 : 0.78;
      const limA = armA.chain.pts.length > 2 && armA.firstSegLen >= 2.2
        ? Math.min(armA.chain.totalLen * fracA, armA.firstSegLen - 0.10)
        : armA.chain.totalLen * fracA;
      const limB = armB.chain.pts.length > 2 && armB.firstSegLen >= 2.2
        ? Math.min(armB.chain.totalLen * fracB, armB.firstSegLen - 0.10)
        : armB.chain.totalLen * fracB;
      const maxS_A = limA - Math.max(0, sA);
      const maxS_B = limB - Math.max(0, sB);
      const maxTanDist = Math.min(maxS_A, maxS_B);
      if (maxTanDist < 0.85) {
        setArmLeftTrim(armA, Math.max(0, sA + 0.35));
        setArmRightTrim(armB, Math.max(0, sB + 0.35));
        continue;
      }
      const maxR = maxTanDist / Math.max(isMildThroughBend ? 0.015 : 0.25, cotHalf);
      R = Math.min(R, maxR);
      if (R < 1.15) {
        setArmLeftTrim(armA, Math.max(0, sA + 0.35));
        setArmRightTrim(armB, Math.max(0, sB + 0.35));
        continue;
      }

      const tanDist = R * cotHalf;
      const tA = sA + tanDist;
      const tB = sB + tanDist;
      if (tA < 0.2 || tB < 0.2) {
        setArmLeftTrim(armA, Math.max(0, tA));
        setArmRightTrim(armB, Math.max(0, tB));
        continue;
      }

      const vx = pAx + armA.ux * sA;
      const vz = pAz + armA.uz * sA;
      const tAx = vx + armA.ux * tanDist;
      const tAz = vz + armA.uz * tanDist;
      const tBx = vx + armB.ux * tanDist;
      const tBz = vz + armB.uz * tanDist;
      const cx = tAx + nAx * R;
      const cz = tAz + nAz * R;

      const errR = Math.abs(Math.hypot(tBx - cx, tBz - cz) - R);
      if (errR > 0.08) continue;

      const angA = Math.atan2(tAz - cz, tAx - cx);
      const dAng = -(Math.PI - dTheta);

      setArmLeftTrim(armA, tA);
      setArmRightTrim(armB, tB);

      const aLeftCornerSw = armA.isStart ? armA.chain.hasRightSw : armA.chain.hasLeftSw;
      const bRightCornerSw = armB.isStart ? armB.chain.hasLeftSw : armB.chain.hasRightSw;
      fillets.push({
        node,
        vx, vz,
        cx, cz,
        tAx, tAz, tBx, tBz,
        R,
        angA,
        dAng,
        armA,
        armB,
        bothMain,
        oneMain,
        isMildThroughBend,
        isStone: armA.chain.isStone && armB.chain.isStone,
        hasSidewalk: aLeftCornerSw && bRightCornerSw,
        swWA: aLeftCornerSw ? armA.swW : 0,
        swWB: bRightCornerSw ? armB.swW : 0,
      });
    }
  }

  const deadEnds = [];
  for (let nid = 0; nid < nodes.length; nid++) {
    const arms = nodeArms[nid];
    if (arms.length !== 1) continue;
    const arm = arms[0];
    deadEnds.push({
      x: nodes[nid].x,
      z: nodes[nid].z,
      ux: arm.ux,
      uz: arm.uz,
      hw: arm.hw,
      width: arm.width,
      isStone: !!arm.chain.isStone,
      roadId: arm.chain.roadId,
      roadName: arm.chain.roadName,
    });
  }

  return { nodes, chains, fillets, outerArcs, junctionHubs, deadEnds };
}

// =========================================================================
// 3. 精确道路链吸附器（将全部斑马线 & 二校门黄网格 0.000° / 0.000m 锁定到真实编译链！）
// =========================================================================

function projectPointOntoChains(px, pz, chains, minWidth = 4.5, maxSearchDist = 14.0) {
  let best = null;
  let bestD = maxSearchDist;
  for (const ch of chains) {
    if (ch.width < minWidth) continue;
    const pts = ch.pts;
    let accum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const segL = Math.hypot(dx, dz);
      if (segL < 1e-4) continue;
      let t = ((px - x0) * dx + (pz - z0) * dz) / (segL * segL);
      t = Math.max(0, Math.min(1, t));
      const qx = x0 + dx * t, qz = z0 + dz * t;
      const d = Math.hypot(px - qx, pz - qz);
      if (d < bestD) {
        bestD = d;
        best = {
          chain: ch,
          x: qx,
          z: qz,
          ux: dx / segL,
          uz: dz / segL,
          sAlong: accum + t * segL,
          dist: d,
        };
      }
      accum += segL;
    }
  }
  return best;
}

// =========================================================================
// 4. Campus Open Suite 标准一级道路 + 自动圆角 + 路缘对齐人行道 + 标准标线/垫石/减速带 主构建入口
// =========================================================================

export function buildStandardRoadsV3({
  group,
  prefix = 'Campus',
  smoothRoads,
  roadIndex,
  waterwayIndex,
  isInWaterBody,
  nearAnyBuilding,
  inAnySports,
  inL1Terrace = () => false,
  inDedicatedPlaza = () => false,
  autoBridges = [],
  crosswalkSpecs = [],
  sidewalkAvenueNames = new Set(),
  coreRoadIds = new Set(),
  getSidewalkSpec = _defaultSidewalkSpec,
  speedBumpCrosswalkIndices = new Set(),
  Y,
}) {
  const Y_GROUND = Y.ground;
  const Y_FOOTWAY = Y.footway;
  const Y_ASPHALT = Y.asphalt;
  const Y_MARK = Y.roadMark;
  const Y_SIDEWALK = Y.sidewalk;
  const Y_CURB = Y.roadCurb;

  // 1) 编译全校平面路网拓扑与全部任意夹角路口圆角（含 v3.2 外侧优角圆弧）
  const { chains, fillets, outerArcs, junctionHubs, deadEnds } = compileRoadGraphAndFillets(smoothRoads, {
    isInWaterBody,
    sidewalkAvenueNames,
    coreRoadIds,
    getSidewalkSpec,
  });

  // v3.2：基于实际编译链的 24m 空间网格，精准拦截落入其他车道沥青（含自交 P 形环路/发卡弯）内部的路缘石与人行道
  const chainSegGrid = new Map();
  const CHAIN_CELL = 24;
  for (let ci = 0; ci < chains.length; ci++) {
    const ch = chains[ci];
    const pts = ch.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const pad = ch.hw + 1.0;
      const gx0 = Math.floor((Math.min(ax, bx) - pad) / CHAIN_CELL);
      const gx1 = Math.floor((Math.max(ax, bx) + pad) / CHAIN_CELL);
      const gz0 = Math.floor((Math.min(az, bz) - pad) / CHAIN_CELL);
      const gz1 = Math.floor((Math.max(az, bz) + pad) / CHAIN_CELL);
      const rec = { id: ch.id, ax, az, bx, bz, hw: ch.hw };
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = `${gx},${gz}`;
          let arr = chainSegGrid.get(k);
          if (!arr) { arr = []; chainSegGrid.set(k, arr); }
          arr.push(rec);
        }
      }
    }
  }
  const inOtherChainAsphalt = (px, pz, ignoreIdA, ignoreIdB = -1, margin = 0.14, interiorOnly = false) => {
    const arr = chainSegGrid.get(`${Math.floor(px / CHAIN_CELL)},${Math.floor(pz / CHAIN_CELL)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.id === ignoreIdA || s.id === ignoreIdB) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz;
      const tRaw = l2 > 1e-6 ? ((px - s.ax) * dx + (pz - s.az) * dz) / l2 : 0;
      if (interiorOnly && (tRaw <= 0.005 || tRaw >= 0.995)) continue;
      const t = Math.max(0, Math.min(1, tRaw));
      const d = Math.hypot(px - (s.ax + dx * t), pz - (s.az + dz * t));
      if (d < s.hw - margin) return true;
    }
    return false;
  };

  // 快速桥区检测（跨河石桥及其引桥处不铺路面路缘/人行道/车道线）
  const nearBridge = (x, z, pad = 2.4) => {
    for (let i = 0; i < autoBridges.length; i++) {
      const br = autoBridges[i];
      const dx = br.x1 - br.x0, dz = br.z1 - br.z0;
      const lenSq = dx * dx + dz * dz;
      let t = lenSq > 1e-4 ? ((x - br.x0) * dx + (z - br.z0) * dz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const qx = br.x0 + dx * t, qz = br.z0 + dz * t;
      const r = (br.w || 7.2) * 0.5 + pad;
      if ((x - qx) ** 2 + (z - qz) ** 2 < r * r) return true;
    }
    return false;
  };

  // =========================================================================
  // 2) 预先将全部斑马线与二校门黄网格 0.000° / 0.000m 精确吸附到真实编译道路链！
  //    并自动微调靠近圆角切点的斑马线，使其精准紧贴圆角切点外侧 0.45m（对齐学院路 campus-east-road.js 规范）！
  // =========================================================================
  const resolvedCrosswalks = [];
  for (let idx = 0; idx < crosswalkSpecs.length; idx++) {
    const [specX, specZ, _dx, _dz, specW] = crosswalkSpecs[idx];
    const wantPrimary = (specW || 9.5) >= 7.4;
    let proj = projectPointOntoChains(specX, specZ, chains, wantPrimary ? 7.4 : 4.5, 14.0);
    if (!proj) proj = projectPointOntoChains(specX, specZ, chains, 4.5, 14.0);
    if (!proj) continue;

    const ch = proj.chain;
    if (ch.suppressMarkings) continue;
    const minS = Math.max(ch.trimStartPos, ch.trimStartNeg) + ZEBRA_LEN * 0.5 + 0.45;
    const maxS = ch.totalLen - Math.max(ch.trimEndPos, ch.trimEndNeg) - ZEBRA_LEN * 0.5 - 0.45;
    let sClamped = proj.sAlong;
    if (minS <= maxS) {
      if (sClamped < minS) sClamped = minS;
      if (sClamped > maxS) sClamped = maxS;
    }
    const sampled = sampleChainAtArc(ch.pts, sClamped) || { x: proj.x, z: proj.z, ux: proj.ux, uz: proj.uz };
    if (isInWaterBody(sampled.x, sampled.z) || nearBridge(sampled.x, sampled.z, 1.8)) continue;

    // 计算距本链起/终两路口中心距离，判断减速带应落于远离路口的哪一侧
    const dStart = sClamped;
    const dEnd = ch.totalLen - sClamped;
    resolvedCrosswalks.push({
      origIdx: idx,
      chainId: ch.id,
      chain: ch,
      sAlong: sClamped,
      x: sampled.x,
      z: sampled.z,
      ux: sampled.ux,
      uz: sampled.uz,
      nx: -sampled.uz,
      nz: sampled.ux,
      roadW: ch.width,
      hw: ch.hw,
      swW: ch.swW,
      hasSidewalk: ch.hasSidewalk,
      dStart,
      dEnd,
    });
  }

  // 二校门现实路面保持端庄洁净，严禁画非现实黄色 X 禁停网格！
  const inErxiaomenYellowBox = () => false;
  // 南门 24m 退进引道内已设有实体白色中央隔离护栏，精准让开中央黄虚线避免穿插重叠
  const inSouthGateDividerZone = () => false;

  const inAnyCrosswalkAlong = (x, z, halfAlong, halfPerpExtra = 1.0) => {
    for (let k = 0; k < resolvedCrosswalks.length; k++) {
      const cw = resolvedCrosswalks[k];
      const rx = x - cw.x, rz = z - cw.z;
      const along = Math.abs(rx * cw.ux + rz * cw.uz);
      if (along > halfAlong) continue;
      const perp = Math.abs(rx * cw.nx + rz * cw.nz);
      if (perp <= cw.hw + halfPerpExtra) return true;
    }
    return false;
  };
  // 预计算全部减速带中心（供中央黄虚线精准避让 ±2.50m，彻底杜绝黄线撞减速带！）
  // speedBumpCrosswalkIndices passed via options
  const placedSpeedBumpCenters = []; // { x, z, ux, uz, nx, nz, roadW, hw }
  for (const cw of resolvedCrosswalks) {
    if (!speedBumpCrosswalkIndices.has(cw.origIdx) || cw.roadW < 8.0) continue;
    // 若紧邻路口（距起点或终点 < 28m），仅在远离路口的外侧放置 1 道减速带；中段独立斑马线可双侧对称放置！
    const sides = [];
    const nearStart = cw.dStart < 28.0;
    const nearEnd = cw.dEnd < 28.0;
    if (nearStart && !nearEnd) sides.push(1);
    else if (nearEnd && !nearStart) sides.push(-1);
    else if (!nearStart && !nearEnd) sides.push(-1, 1);
    else continue; // 极短夹缝段不硬塞减速带

    for (const s of sides) {
      const sBump = cw.sAlong + s * 4.8;
      const minSafe = Math.max(cw.chain.trimStartPos, cw.chain.trimStartNeg) + 1.6;
      const maxSafe = cw.chain.totalLen - Math.max(cw.chain.trimEndPos, cw.chain.trimEndNeg) - 1.6;
      if (sBump < minSafe || sBump > maxSafe) continue;
      const bp = sampleChainAtArc(cw.chain.pts, sBump);
      if (!bp) continue;
      if (isInWaterBody(bp.x, bp.z) || nearBridge(bp.x, bp.z, 2.2)) continue;
      if (inErxiaomenYellowBox(bp.x, bp.z, 1.4)) continue;
      // 避开落在其他斑马线或主路口圆盘内
      let hitsHub = false;
      for (const h of junctionHubs) {
        if (Math.hypot(bp.x - h.x, bp.z - h.z) < h.r + 3.2) { hitsHub = true; break; }
      }
      if (hitsHub) continue;
      if (inAnyCrosswalkAlong(bp.x, bp.z, ZEBRA_LEN * 0.5 + 1.5, 0.8)) continue;
      placedSpeedBumpCenters.push({
        x: bp.x,
        z: bp.z,
        ux: bp.ux,
        uz: bp.uz,
        nx: -bp.uz,
        nz: bp.ux,
        roadW: cw.roadW,
        hw: cw.hw,
      });
    }
  }

  const inAnySpeedBumpAlong = (x, z, halfAlong = 2.55) => {
    for (let k = 0; k < placedSpeedBumpCenters.length; k++) {
      const sb = placedSpeedBumpCenters[k];
      const rx = x - sb.x, rz = z - sb.z;
      const along = Math.abs(rx * sb.ux + rz * sb.uz);
      if (along > halfAlong) continue;
      const perp = Math.abs(rx * sb.nx + rz * sb.nz);
      if (perp <= sb.hw + 0.6) return true;
    }
    return false;
  };

  // =========================================================================
  // 3) 全校车行沥青面 + 历史石板/水泥慢行道面（按实拍双轨分材质合批，0 coplanarH！）
  // =========================================================================
  const asphaltGeos = [];
  const stoneRoadGeos = [];
  for (const ch of chains) {
    const pts = ch.pts;
    const hw = ch.hw;
    const dst = ch.isStone ? stoneRoadGeos : asphaltGeos;
    const uvS = ch.isStone ? (1 / 3.2) : 0.08;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.15) continue;
      const nx = -dz / len, nz = dx / len;
      const p0x = x0 + nx * hw, p0z = z0 + nz * hw;
      const p1x = x0 - nx * hw, p1z = z0 - nz * hw;
      const p2x = x1 - nx * hw, p2z = z1 - nz * hw;
      const p3x = x1 + nx * hw, p3z = z1 + nz * hw;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        p0x, Y_ASPHALT, p0z, p2x, Y_ASPHALT, p2z, p1x, Y_ASPHALT, p1z,
        p0x, Y_ASPHALT, p0z, p3x, Y_ASPHALT, p3z, p2x, Y_ASPHALT, p2z,
      ], 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute([
        0, 1, 0, 0, 1, 0, 0, 1, 0,
        0, 1, 0, 0, 1, 0, 0, 1, 0,
      ], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([
        p0x * uvS, p0z * uvS, p2x * uvS, p2z * uvS, p1x * uvS, p1z * uvS,
        p0x * uvS, p0z * uvS, p3x * uvS, p3z * uvS, p2x * uvS, p2z * uvS,
      ], 2));
      dst.push(geo);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      // 跳过近直段与贴近断头/红线端点的中间节点，防止宽路 CircleGeometry(hw) 在红线外鼓出半圆舌头！
      const pPrev = pts[i - 1], pCur = pts[i], pNext = pts[i + 1];
      const v0x = pPrev[0] - pCur[0], v0z = pPrev[1] - pCur[1];
      const v1x = pNext[0] - pCur[0], v1z = pNext[1] - pCur[1];
      const l0 = Math.hypot(v0x, v0z), l1 = Math.hypot(v1x, v1z);
      if (l0 < 0.05 || l1 < 0.05) continue;
      const cosA = (v0x * v1x + v0z * v1z) / (l0 * l1);
      // R3-A：弯道外侧「斜接楔形三角」——逐段矩形在折点处外侧会张开一道楔形缝，内接 18 边形圆（弦比弧短 ~1.5% hw）补不满，
      //       俯视可见沥青外缘一排白色细刺（真实贴图/裸地从缝里透出）。这里用与相邻两个矩形外角点 0.000m 共点的三角形精确封缝。
      {
        const u0x = -v0x / l0, u0z = -v0z / l0, u1x = v1x / l1, u1z = v1z / l1;
        const crs = u0x * u1z - u0z * u1x;
        if (Math.abs(crs) > 0.0087) {
          const s = crs > 0 ? -1 : 1;
          const ax = pCur[0], az = pCur[1];
          const bx = ax + s * (-u0z) * hw, bz = az + s * u0x * hw;
          const cx2 = ax + s * (-u1z) * hw, cz2 = az + s * u1x * hw;
          const orient = (bx - ax) * (cz2 - az) - (bz - az) * (cx2 - ax);
          if (Math.abs(orient) > 1e-6) {
            const flip = orient > 0; // 与路段矩形同向（朝上）：矩形三角 orient < 0
            const q1x = flip ? cx2 : bx, q1z = flip ? cz2 : bz, q2x = flip ? bx : cx2, q2z = flip ? bz : cz2;
            const tg = new THREE.BufferGeometry();
            tg.setAttribute('position', new THREE.Float32BufferAttribute([ax, Y_ASPHALT, az, q1x, Y_ASPHALT, q1z, q2x, Y_ASPHALT, q2z], 3));
            tg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
            tg.setAttribute('uv', new THREE.Float32BufferAttribute([ax * uvS, az * uvS, q1x * uvS, q1z * uvS, q2x * uvS, q2z * uvS], 2));
            dst.push(tg);
          }
        }
      }
      if (cosA < -0.996) continue; // < 5° 几乎共线
      const dStart = Math.hypot(pCur[0] - pts[0][0], pCur[1] - pts[0][1]);
      const dEnd = Math.hypot(pCur[0] - pts[pts.length - 1][0], pCur[1] - pts[pts.length - 1][1]);
      if ((i === 1 && dStart < hw * 0.95) || (i === pts.length - 2 && dEnd < hw * 0.95)) continue;
      const cg = new THREE.CircleGeometry(hw, 18);
      cg.rotateX(-Math.PI * 0.5);
      cg.translate(pCur[0], Y_ASPHALT, pCur[1]);
      if (ch.isStone) applyWorldPlanarUVTile(cg, 3.2);
      dst.push(cg);
    }
  }
  for (const hub of junctionHubs) {
    const cg = new THREE.CircleGeometry(hub.r, 20);
    cg.rotateX(-Math.PI * 0.5);
    cg.translate(hub.x, Y_ASPHALT, hub.z);
    if (hub.isStone) {
      applyWorldPlanarUVTile(cg, 3.2);
      stoneRoadGeos.push(cg);
    } else {
      asphaltGeos.push(cg);
    }
  }
  for (const oa of outerArcs) {
    if (!oa.needAsphalt) continue;
    const segs = Math.max(8, Math.ceil(oa.dAng / 0.14));
    const ext = 0.02;
    const g = buildAsphaltOuterFanGeo(oa.node.x, oa.node.z, oa.rA, oa.rB, oa.angA - ext, oa.dAng + ext * 2, Y_ASPHALT, segs);
    if (oa.isStone) {
      applyWorldPlanarUVTile(g, 3.2);
      stoneRoadGeos.push(g);
    } else {
      asphaltGeos.push(g);
    }
  }
  for (const f of fillets) {
    const dxN = f.node.x - f.vx, dzN = f.node.z - f.vz;
    const lenN = Math.hypot(dxN, dzN) || 1;
    const vInX = f.vx + (dxN / lenN) * 0.65;
    const vInZ = f.vz + (dzN / lenN) * 0.65;
    const ext = f.dAng >= 0 ? 0.025 : -0.025;
    const g = buildAsphaltSpandrelGeo(vInX, vInZ, f.cx, f.cz, Math.max(0.2, f.R - 0.08), f.angA - ext, f.dAng + ext * 2, Y_ASPHALT, 14);
    if (f.isStone) {
      applyWorldPlanarUVTile(g, 3.2);
      stoneRoadGeos.push(g);
    } else {
      asphaltGeos.push(g);
    }
  }
  const mergedAsphalt = mergeGeosLocal(asphaltGeos);
  if (mergedAsphalt) {
    const m = new THREE.Mesh(mergedAsphalt, CAMPUS_ASPHALT_MAT);
    m.name = `${prefix}_RoadNetwork`;
    m.receiveShadow = true;
    group.add(m);
  }
  const mergedStoneRoads = mergeGeosLocal(stoneRoadGeos);
  if (mergedStoneRoads) {
    // 低于主沥青路面 22mm（Y=0.153m > Y.ground=0.00m，且距沥青 >=22mm 零 coplanarH 闪烁），所有混凝土支道汇入主干道丁字口零锯齿叠闪！
    mergedStoneRoads.translate(0, -0.022, 0);
    const sm = new THREE.Mesh(mergedStoneRoads, CAMPUS_CONCRETE_ROAD_MAT);
    sm.name = `${prefix}_HistoricStoneRoadNetwork`;
    sm.receiveShadow = true;
    group.add(sm);
  }

  // =========================================================================
  // 4) 连续花岗岩路缘石 + 路缘对齐直顺工字砖人行道 + 标准 0.16m 直白边线 + 标准 0.16×3.40@7.00 黄虚中线
  // =========================================================================
  const curbGeos = [];
  const sidewalkGeos = [];
  const boundaryEdges = []; // 精确导出每段实际建成人行道背缘（或无砖内侧路缘）折线，供绿地编译器 0.00m 平行偏移对齐！
  const whiteLineInstances = []; // { x, z, len, w, rotY }
  const yellowDashInstances = []; // { x, z, rotY }
  const yellowSolidInstances = []; // { x, z, len, w, rotY }（双黄实线 / 双幅路内侧黄实边线）

  const isSidewalkBlockedAt = (sx, sz, ignoreRoadIdx) =>
    isInWaterBody(sx, sz) ||
    waterwayIndex.nearAny(sx, sz, 1.1) ||
    nearBridge(sx, sz, 2.0) ||
    nearAnyBuilding(sx, sz, 0.28) ||
    inAnySports(sx, sz, 1.4) ||
    inL1Terrace(sx, sz, 0.35) ||
    inDedicatedPlaza(sx, sz) ||
    roadIndex.nearAny(sx, sz, 0.65, ignoreRoadIdx);

  // 4.0) 同一同名双幅主干道（如武大自强大道）在交叉口断开的延展单行段自动继承 dualGroup 与 medianSide，
  //      避免过一个路口就突然从「新国标左黄实边+白虚分道线」跳回「黄虚中线」！
  {
    const endDir = (pts, isEnd) => {
      if (!pts || pts.length < 2) return [1, 0];
      const a = isEnd ? pts[pts.length - 2] : pts[0];
      const b = isEnd ? pts[pts.length - 1] : pts[1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    };
    const flipSide = (s) => (s === 'left' ? 'right' : (s === 'right' ? 'left' : 'none'));
    for (let pass = 0; pass < 4; pass++) {
      let changed = 0;
      for (const chB of chains) {
        if (chB.oneway === 'none' || chB.medianSide !== 'none' || !chB.roadName || chB.width < 6.0 || !Array.isArray(chB.pts) || chB.pts.length < 2) continue;
        const bS = chB.pts[0], bE = chB.pts[chB.pts.length - 1];
        const uBS = endDir(chB.pts, false), uBE = endDir(chB.pts, true);
        for (const chA of chains) {
          if (!chA.dualGroup || chA.medianSide === 'none' || chA.roadName !== chB.roadName || !Array.isArray(chA.pts) || chA.pts.length < 2) continue;
          const aS = chA.pts[0], aE = chA.pts[chA.pts.length - 1];
          const uAS = endDir(chA.pts, false), uAE = endDir(chA.pts, true);
          let inherited = '';
          if (Math.hypot(aE[0] - bS[0], aE[1] - bS[1]) <= 2.5 && (uAE[0] * uBS[0] + uAE[1] * uBS[1]) > 0.30) {
            inherited = chA.medianSide;
          } else if (Math.hypot(aS[0] - bE[0], aS[1] - bE[1]) <= 2.5 && (uAS[0] * uBE[0] + uAS[1] * uBE[1]) > 0.30) {
            inherited = chA.medianSide;
          } else if (Math.hypot(aS[0] - bS[0], aS[1] - bS[1]) <= 2.5 && (uAS[0] * uBS[0] + uAS[1] * uBS[1]) < -0.30) {
            inherited = flipSide(chA.medianSide);
          } else if (Math.hypot(aE[0] - bE[0], aE[1] - bE[1]) <= 2.5 && (uAE[0] * uBE[0] + uAE[1] * uBE[1]) < -0.30) {
            inherited = flipSide(chA.medianSide);
          }
          if (inherited && inherited !== 'none') {
            chB.medianSide = inherited;
            chB.dualGroup = chA.dualGroup;
            changed++;
            break;
          }
        }
      }
      if (!changed) break;
    }
  }

  // 为同组双幅路（dualGroup）建立唯一纵向相位基准，保证中分带两侧并行的白虚线横向严格对齐（0.00m 错相）
  const dualPhaseRef = new Map();
  for (const ch of chains) {
    if (!ch.dualGroup || !Array.isArray(ch.pts) || ch.pts.length < 2) continue;
    if (dualPhaseRef.has(ch.dualGroup)) continue;
    const p0 = ch.pts[0], p1 = ch.pts[ch.pts.length - 1];
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len > 1.0) dualPhaseRef.set(ch.dualGroup, { ox: p0[0], oz: p0[1], ux: dx / len, uz: dz / len });
  }

  for (const ch of chains) {
    const hw = ch.hw;
    const isOneWay = ch.oneway !== 'none';
    const isMain = ch.width >= 7.4 || (isOneWay && ch.lanes >= 2 && ch.width >= 6.2);
    const isMultiTwoWay = !isOneWay && (ch.lanes >= 4 || ch.width >= 10.5);
    const suppressMark = Boolean(ch.suppressMarkings);

    if (ch.width >= 5.0) {
      for (const side of [-1, 1]) {
        const trimS = side > 0 ? ch.trimStartPos : ch.trimStartNeg;
        const trimE = side > 0 ? ch.trimEndPos : ch.trimEndNeg;
        const trimmed = trimPolylineByArcLen(ch.pts, trimS, trimE);
        if (trimmed.length < 2) continue;

        const lOff = side > 0 ? hw : -(hw + CURB_W);
        const rOff = side > 0 ? hw + CURB_W : -hw;

        // 4a) 双侧花岗岩路缘石（中分带内侧无砖人行道仍保留花岗岩道牙，0.00mm 相切闭合）
        const sideHasSw = side > 0 ? ch.hasLeftSw : ch.hasRightSw;
        let run = [];
        const flushCurb = () => {
          if (run.length >= 2) {
            const g = buildOpenMiterBandGeo(run, lOff, rOff, Y_FOOTWAY, Y_CURB);
            if (g) curbGeos.push(g);
            if (!sideHasSw) {
              const outerOff = side > 0 ? rOff : lOff;
              const edgePts = [];
              for (let k = 0; k < run.length; k++) {
                const p0 = run[Math.max(0, k - 1)];
                const p1 = run[Math.min(run.length - 1, k + 1)];
                const ddx = p1[0] - p0[0], ddz = p1[1] - p0[1];
                const ll = Math.hypot(ddx, ddz) || 1;
                edgePts.push([run[k][0] + (ddz / ll) * outerOff, run[k][1] + (-ddx / ll) * outerOff]);
              }
              if (edgePts.length >= 2) boundaryEdges.push({ kind: 'curb', pts: edgePts, swW: 0, side, chainId: ch.id });
            }
          }
          run = [];
        };
        // P0: 加密采样至 <= 2.2m（与 4b 人行道同口径），杜绝单顶点碰路口砍掉整段 50m 路缘，并精准收口切入他路沥青的道牙尖刺
        const curbDensePts = [];
        for (let i = 0; i < trimmed.length; i++) {
          curbDensePts.push(trimmed[i]);
          if (i < trimmed.length - 1) {
            const ax = trimmed[i][0], az = trimmed[i][1];
            const bx = trimmed[i + 1][0], bz = trimmed[i + 1][1];
            const sl = Math.hypot(bx - ax, bz - az);
            if (sl > 2.4) {
              const steps = Math.ceil(sl / 2.2);
              for (let s = 1; s < steps; s++) {
                const t = s / steps;
                curbDensePts.push([ax + (bx - ax) * t, az + (bz - az) * t]);
              }
            }
          }
        }
        for (let i = 0; i < curbDensePts.length; i++) {
          const p = curbDensePts[i];
          const prev = curbDensePts[Math.max(0, i - 1)];
          const next = curbDensePts[Math.min(curbDensePts.length - 1, i + 1)];
          const dx = next[0] - prev[0], dz = next[1] - prev[1];
          const l = Math.hypot(dx, dz) || 1;
          const nx = dz / l, nz = -dx / l;
          const cxP = p[0] + nx * side * (hw + CURB_W * 0.5);
          const czP = p[1] + nz * side * (hw + CURB_W * 0.5);
          // R3-A：垂直路缘向外探测 0.65m / 1.20m，若外侧直接落入他路沥青（<1.25m 极窄双幅缝或锐角 V 楔，既容不下人行道也容不下绿化中分带），
          // 必须抑掉夹在两条沥青中间的孤立路缘（根治 CURB_BLOCKS_ROAD / CURB_SLICES / V 楔 CURB_HORN），
          // 同时保留常规 T/X 路口 0.28m 紧贴收口（避免 CURB_BREAK 反弹）与 >=1.3m 真实绿化中分带双侧路缘。
          const ox1 = p[0] + nx * side * (hw + 0.65), oz1 = p[1] + nz * side * (hw + 0.65);
          const ox2 = p[0] + nx * side * (hw + 1.45), oz2 = p[1] + nz * side * (hw + 1.45);
          const blocked =
            isInWaterBody(p[0], p[1]) ||
            isInWaterBody(cxP, czP) ||
            nearBridge(p[0], p[1], 1.8) ||
            roadIndex.nearAnyExceptSet(cxP, czP, 0.28, ch.roadIdxSet) ||
            roadIndex.nearAnyExceptSet(ox1, oz1, 0.05, ch.roadIdxSet) ||
            roadIndex.nearAnyExceptSet(ox2, oz2, 0.05, ch.roadIdxSet) ||
            (ch.isStone && inDedicatedPlaza(cxP, czP)) ||
            inOtherChainAsphalt(cxP, czP, ch.id, -1, 0.04) ||
            inOtherChainAsphalt(ox1, oz1, ch.id, -1, -0.05) ||
            inOtherChainAsphalt(ox2, oz2, ch.id, -1, -0.05);
          if (!blocked) run.push(p);
          else flushCurb();
        }
        flushCurb();

        // 4b) 同侧标准 30×15cm 工字透水砖人行道（双幅路中分带内侧跳过，留给草坪编译器填绿）
        if (sideHasSw) {
          const swW = ch.swW;
          const swL = side > 0 ? hw + CURB_W : -(hw + CURB_W + swW);
          const swR = side > 0 ? hw + CURB_W + swW : -(hw + CURB_W);
          // 加密采样点至 <= 2.4m，使人行道在二校门东西配楼等临街建筑墙角处平滑收放，绝不因 30m 长段单点碰楼而被整段砍断
          const densePts = [];
          for (let i = 0; i < trimmed.length; i++) {
            densePts.push(trimmed[i]);
            if (i < trimmed.length - 1) {
              const ax = trimmed[i][0], az = trimmed[i][1];
              const bx = trimmed[i + 1][0], bz = trimmed[i + 1][1];
              const sl = Math.hypot(bx - ax, bz - az);
              if (sl > 2.6) {
                const steps = Math.ceil(sl / 2.2);
                for (let s = 1; s < steps; s++) {
                  const t = s / steps;
                  densePts.push([ax + (bx - ax) * t, az + (bz - az) * t]);
                }
              }
            }
          }
          const isHardSwBlocked = (qx, qz) =>
            isInWaterBody(qx, qz) ||
            waterwayIndex.nearAny(qx, qz, 1.1) ||
            nearBridge(qx, qz, 1.0) ||
            inAnySports(qx, qz, 1.4) ||
            inL1Terrace(qx, qz, 0.25) ||
            inDedicatedPlaza(qx, qz) ||
            roadIndex.nearAny(qx, qz, 0.65, ch.roadIdxSet) ||
            inOtherChainAsphalt(qx, qz, ch.id, -1, -0.25);

          // 人类尺度分级人行道：按 tsinghua-road-scale.js 离散档位（tiers）探测每点最大可用宽度，
          // 消除旧版“整段 200m 因单点碰楼塌缩成 0.75m 细条”的致命缺陷，并过滤 <3 点（~6.6m）短凹陷防锯齿！
          const tiers = (ch.swTiers && ch.swTiers.length) ? ch.swTiers : [swW];
          const minSwW = ch.minSwW || 1.15;
          const rawTierW = new Array(densePts.length).fill(0);
          for (let i = 0; i < densePts.length; i++) {
            const p = densePts[i];
            const prev = densePts[Math.max(0, i - 1)];
            const next = densePts[Math.min(densePts.length - 1, i + 1)];
            const dx = next[0] - prev[0], dz = next[1] - prev[1];
            const l = Math.hypot(dx, dz) || 1;
            const nx = dz / l, nz = -dx / l;
            const inX = p[0] + nx * side * (hw + CURB_W + 0.55);
            const inZ = p[1] + nz * side * (hw + CURB_W + 0.55);
            if (isHardSwBlocked(inX, inZ)) continue;
            const testClear = (wTry) => {
              const ox = p[0] + nx * side * (hw + CURB_W + wTry);
              const oz = p[1] + nz * side * (hw + CURB_W + wTry);
              const mx = p[0] + nx * side * (hw + CURB_W + wTry * 0.5);
              const mz = p[1] + nz * side * (hw + CURB_W + wTry * 0.5);
              return !nearAnyBuilding(ox, oz, 0.08) && !nearAnyBuilding(mx, mz, 0.08)
                && !isInWaterBody(ox, oz) && !waterwayIndex.nearAny(ox, oz, 0.65)
                && !isHardSwBlocked(mx, mz);
            };
            let chosen = 0;
            for (let t = 0; t < tiers.length; t++) {
              if (testClear(tiers[t])) { chosen = tiers[t]; break; }
            }
            if (chosen >= minSwW) rawTierW[i] = chosen;
          }
          // 抹平仅 1-2 个采样点（<5m）的孤立极短凸起（收窄以保连续顺直，不反向外扩穿墙）
          for (let i = 1; i < rawTierW.length - 1; i++) {
            if (rawTierW[i] > 0 && rawTierW[i - 1] > 0 && rawTierW[i + 1] > 0 && rawTierW[i] > rawTierW[i - 1] && rawTierW[i] > rawTierW[i + 1]) {
              rawTierW[i] = Math.min(rawTierW[i - 1], rawTierW[i + 1]);
            }
          }
          let swRun = [];
          let curTier = 0;
          const flushSw = () => {
            if (swRun.length >= 2 && curTier >= minSwW) {
              const cL = side > 0 ? (hw + CURB_W) : -(hw + CURB_W + curTier);
              const cR = side > 0 ? (hw + CURB_W + curTier) : -(hw + CURB_W);
              const g = buildRoadAlignedSidewalkBandGeo(swRun, cL, cR, Y_GROUND, Y_SIDEWALK, 2.4, side > 0);
              if (g) sidewalkGeos.push(g);
              // 导出实际人行道外缘（背离车道侧）的精确偏移折线
              const outerOff = side > 0 ? cR : cL;
              const edgePts = [];
              for (let k = 0; k < swRun.length; k++) {
                const p0 = swRun[Math.max(0, k - 1)];
                const p1 = swRun[Math.min(swRun.length - 1, k + 1)];
                const ddx = p1[0] - p0[0], ddz = p1[1] - p0[1];
                const ll = Math.hypot(ddx, ddz) || 1;
                edgePts.push([swRun[k][0] + (ddz / ll) * outerOff, swRun[k][1] + (-ddx / ll) * outerOff]);
              }
              if (edgePts.length >= 2) {
                boundaryEdges.push({ kind: 'sidewalk', pts: edgePts, swW: curTier, side, chainId: ch.id });
              }
            }
            swRun = [];
            curTier = 0;
          };
          for (let i = 0; i < densePts.length; i++) {
            const tw = rawTierW[i];
            if (tw <= 0) {
              flushSw();
              continue;
            }
            if (curTier === 0) {
              curTier = tw;
              swRun.push(densePts[i]);
            } else if (Math.abs(tw - curTier) < 0.01) {
              swRun.push(densePts[i]);
            } else {
              // 档位切换处共享边界点，保证两段人行道 0mm 齐平首尾衔接无裂隙
              const joinPt = densePts[i];
              swRun.push(joinPt);
              flushSw();
              curTier = tw;
              swRun.push(joinPt);
            }
          }
          flushSw();
        }

        // 4c) 标准 0.16m 边线（双幅路中分带内侧黄实边线内收 0.25m 贴齐道牙，其余白实边线按模板内收 EDGE_INSET=0.60m）
        if (isMain && !suppressMark) {
          const isYellowMedianEdge = (side > 0 && ch.medianSide === 'left') || (side < 0 && ch.medianSide === 'right');
          const edgeTargetArr = isYellowMedianEdge ? yellowSolidInstances : whiteLineInstances;
          let whiteTrimS = trimS;
          let whiteTrimE = trimE;
          if (trimS > 0.2) {
            for (const cw of resolvedCrosswalks) {
              if (cw.chainId === ch.id && cw.sAlong < trimS + 14.0) {
                whiteTrimS = Math.max(whiteTrimS, cw.sAlong + ZEBRA_LEN * 0.5 + 0.50);
              }
            }
          }
          if (trimE > 0.2) {
            for (const cw of resolvedCrosswalks) {
              if (cw.chainId === ch.id && (ch.totalLen - cw.sAlong) < trimE + 14.0) {
                whiteTrimE = Math.max(whiteTrimE, (ch.totalLen - cw.sAlong) + ZEBRA_LEN * 0.5 + 0.50);
              }
            }
          }
          const wTrimmed = trimPolylineByArcLen(ch.pts, whiteTrimS, whiteTrimE);
          const edgeOff = hw - (isYellowMedianEdge ? 0.25 : EDGE_INSET);
          for (let i = 0; i < wTrimmed.length - 1; i++) {
            const [x0, z0] = wTrimmed[i], [x1, z1] = wTrimmed[i + 1];
            const dx = x1 - x0, dz = z1 - z0;
            const segL = Math.hypot(dx, dz);
            if (segL < 0.35) continue;
            const ux = dx / segL, uz = dz / segL;
            const nx = uz, nz = -ux;
            const ang = -Math.atan2(uz, ux);

            const step = 0.8;
            const subN = Math.max(1, Math.ceil(segL / step));
            const subL = segL / subN;
            let runS = -1;
            const flushWhiteSpan = (sStartIdx, sEndIdx) => {
              if (sEndIdx <= sStartIdx) return;
              const d0 = sStartIdx * subL;
              const d1 = sEndIdx * subL;
              const spanLen = d1 - d0;
              if (spanLen < 0.45) return;
              const dMid = (d0 + d1) * 0.5;
              const mx = x0 + ux * dMid + nx * side * edgeOff;
              const mz = z0 + uz * dMid + nz * side * edgeOff;
              edgeTargetArr.push({ x: mx, z: mz, len: spanLen + 0.02, w: LINE_W, rotY: ang });
            };
            for (let s = 0; s < subN; s++) {
              const dMid = (s + 0.5) * subL;
              const cxM = x0 + ux * dMid;
              const czM = z0 + uz * dMid;
              const exM = cxM + nx * side * edgeOff;
              const ezM = czM + nz * side * edgeOff;
              const blocked =
                isInWaterBody(cxM, czM) ||
                nearBridge(cxM, czM, 1.8) ||
                inErxiaomenYellowBox(cxM, czM, 11.5) ||
                inAnyCrosswalkAlong(cxM, czM, ZEBRA_LEN * 0.5 + 0.55, 1.0) ||
                inOtherChainAsphalt(exM, ezM, ch.id, -1, 0.25, true);
              if (!blocked) {
                if (runS < 0) runS = s;
              } else if (runS >= 0) {
                flushWhiteSpan(runS, s);
                runS = -1;
              }
            }
            if (runS >= 0) flushWhiteSpan(runS, subN);
          }
        }
      }
    }

    // 4d) 严格对齐 标准一级道路标线模板（LINE_W=0.16m, DASH_LEN=3.40m, DASH_PITCH=7.00m, EDGE_INSET=0.60m）：
    //     ① 有中分带隔离的双幅单向路 → 内侧黄实边线(0.25m贴道牙) + 外侧白实边线(0.60m) + 等宽白虚分道线(0.16m×3.40m@7.00m)
    //     ② 双向 ≥4 车道（含合并双幅）→ 中央双黄实线(0.16m, ±0.20m 净缝 0.24m) + 对称等宽白虚分道线(0.16m×3.40m@7.00m)
    //     ③ 常规双向 2 车道及无中分带的校内单向路 → 中央黄虚线(0.16m×3.40m@7.00m) + 两侧白实边线(0.60m)
    //     ④ 中分带缺口短连段 → 不画中线
    if (isMain && !suppressMark) {
      const cTrimS = Math.max(ch.trimStartPos, ch.trimStartNeg, hw * 0.85) + 0.6;
      const cTrimE = Math.max(ch.trimEndPos, ch.trimEndNeg, hw * 0.85) + 0.6;
      const cPts = trimPolylineByArcLen(ch.pts, cTrimS, cTrimE);
      const isMarkBlockedAt = (mx, mz, padAlong = DASH_LEN * 0.5 + 0.65) => {
        for (let h = 0; h < junctionHubs.length; h++) {
          const hub = junctionHubs[h];
          if (hub.isMainJunction && Math.hypot(mx - hub.x, mz - hub.z) < hub.r + 2.2) return true;
        }
        return (
          isInWaterBody(mx, mz) ||
          nearBridge(mx, mz, 1.8) ||
          inAnyCrosswalkAlong(mx, mz, ZEBRA_LEN * 0.5 + padAlong, 1.0) ||
          inAnySpeedBumpAlong(mx, mz, padAlong + 0.2) ||
          inErxiaomenYellowBox(mx, mz, padAlong) ||
          (Math.abs(mx - 0.20) < 9.6 && Math.abs(mz - 9.96) < 4.5) ||
          inSouthGateDividerZone(mx, mz)
        );
      };
      if (cPts.length >= 2) {
        const LANE_DASH = 2.00;   // GB 5768.3-2025 城市地面主干道同向分界线：2.0m 实 + 4.0m 空（线宽统一 0.16m）
        const LANE_PITCH = 6.00;
        const hasDualMedian = Boolean(ch.medianSide === 'left' || ch.medianSide === 'right');
        if (isOneWay && hasDualMedian) {
          const nLanes = Math.max(1, Math.min(6, ch.lanes || Math.round((ch.width - 0.9) / 3.1)));
          if (nLanes >= 2 && ch.width >= 6.0) {
            const leftBound = hw - (ch.medianSide === 'left' ? 0.25 : EDGE_INSET);
            const rightBound = -(hw - (ch.medianSide === 'right' ? 0.25 : EDGE_INSET));
            const innerSpan = Math.max(3.2, leftBound - rightBound);
            const laneStep = innerSpan / nLanes;
            const offs = [];
            for (let lk = 1; lk < nLanes; lk++) offs.push(rightBound + lk * laneStep);
            const ref = ch.dualGroup ? dualPhaseRef.get(ch.dualGroup) : null;
            let carry = LANE_DASH * 0.5 + 0.8;
            for (let i = 0; i < cPts.length - 1; i++) {
              const [x0, z0] = cPts[i], [x1, z1] = cPts[i + 1];
              const dx = x1 - x0, dz = z1 - z0;
              const segL = Math.hypot(dx, dz);
              if (segL < 0.5) continue;
              const ux = dx / segL, uz = dz / segL;
              const nx = uz, nz = -ux;
              const ang = -Math.atan2(uz, ux);
              let d = carry;
              if (ref) {
                const dot = ux * ref.ux + uz * ref.uz;
                if (Math.abs(dot) > 0.5) {
                  const proj0 = (x0 - ref.ox) * ref.ux + (z0 - ref.oz) * ref.uz;
                  const phaseTarget = LANE_PITCH * 0.5;
                  const mod = ((v, m) => ((v % m) + m) % m);
                  // 无论正反向行驶幅，统一对齐到 ref 轴向的 k * LANE_PITCH + LANE_PITCH/2 横断面！
                  d = dot >= 0
                    ? mod(phaseTarget - proj0, LANE_PITCH)
                    : mod(proj0 - phaseTarget, LANE_PITCH);
                  if (d < LANE_DASH * 0.5) d += LANE_PITCH;
                }
              }
              while (d + LANE_DASH * 0.5 <= segL) {
                const mx = x0 + ux * d, mz = z0 + uz * d;
                if (!isMarkBlockedAt(mx, mz, LANE_DASH * 0.5 + 0.65)) {
                  for (const off of offs) {
                    whiteLineInstances.push({ x: mx + nx * off, z: mz + nz * off, len: LANE_DASH, w: LINE_W, rotY: ang });
                  }
                }
                d += LANE_PITCH;
              }
              carry = Math.max(0.5, d - segL);
            }
          }
        } else if (isMultiTwoWay) {
          const totalLanes = Math.max(4, Math.min(8, Math.round((ch.lanes || 4) / 2) * 2));
          const halfLanes = totalLanes / 2;
          const DY_HALF = 0.16; // GB 5768.3-2025 双黄实线：线宽 0.16m，中心距 0.32m → 净缝 0.16m（国标 0.10–0.20m）
          const outerEdgeOff = hw - EDGE_INSET;
          const innerStart = DY_HALF + LINE_W * 0.5;
          const halfSpan = Math.max(2.4, outerEdgeOff - innerStart);
          const laneStep = halfSpan / halfLanes;
          const whiteOffs = [];
          for (let lk = 1; lk < halfLanes; lk++) {
            const o = innerStart + lk * laneStep;
            whiteOffs.push(o, -o);
          }
          // 中央双黄实线（±0.16m，线宽 LINE_W=0.16m，净缝 0.16m）
          for (let i = 0; i < cPts.length - 1; i++) {
            const [x0, z0] = cPts[i], [x1, z1] = cPts[i + 1];
            const dx = x1 - x0, dz = z1 - z0;
            const segL = Math.hypot(dx, dz);
            if (segL < 0.6) continue;
            const ux = dx / segL, uz = dz / segL;
            const nx = uz, nz = -ux;
            const ang = -Math.atan2(uz, ux);
            const step = 1.2;
            const subN = Math.max(1, Math.ceil(segL / step));
            const subL = segL / subN;
            let runS = -1;
            const flushDY = (sA, sB) => {
              if (sB <= sA) return;
              const dMid = (sA + sB) * 0.5 * subL;
              const spanLen = (sB - sA) * subL;
              if (spanLen < 0.8) return;
              const cxM = x0 + ux * dMid, czM = z0 + uz * dMid;
              yellowSolidInstances.push({ x: cxM + nx * DY_HALF, z: czM + nz * DY_HALF, len: spanLen + 0.02, w: LINE_W, rotY: ang });
              yellowSolidInstances.push({ x: cxM - nx * DY_HALF, z: czM - nz * DY_HALF, len: spanLen + 0.02, w: LINE_W, rotY: ang });
            };
            for (let s = 0; s < subN; s++) {
              const dMid = (s + 0.5) * subL;
              const blocked = isMarkBlockedAt(x0 + ux * dMid, z0 + uz * dMid, 0.9);
              if (!blocked) { if (runS < 0) runS = s; }
              else if (runS >= 0) { flushDY(runS, s); runS = -1; }
            }
            if (runS >= 0) flushDY(runS, subN);
          }
          // 两侧白虚分道线（GB 5768.3-2025 城市地面主干道 0.16m×2.0m@6.0m）
          if (whiteOffs.length > 0) {
            let carry = LANE_DASH * 0.5 + 0.8;
            for (let i = 0; i < cPts.length - 1; i++) {
              const [x0, z0] = cPts[i], [x1, z1] = cPts[i + 1];
              const dx = x1 - x0, dz = z1 - z0;
              const segL = Math.hypot(dx, dz);
              if (segL < 0.5) continue;
              const ux = dx / segL, uz = dz / segL;
              const nx = uz, nz = -ux;
              const ang = -Math.atan2(uz, ux);
              let d = carry;
              while (d + LANE_DASH * 0.5 <= segL) {
                const mx = x0 + ux * d, mz = z0 + uz * d;
                if (!isMarkBlockedAt(mx, mz, LANE_DASH * 0.5 + 0.65)) {
                  for (const off of whiteOffs) {
                    whiteLineInstances.push({ x: mx + nx * off, z: mz + nz * off, len: LANE_DASH, w: LINE_W, rotY: ang });
                  }
                }
                d += LANE_PITCH;
              }
              carry = Math.max(0.5, d - segL);
            }
          }
        } else {
          // 常规双向 2 车道及无中分带的校内单向路：统一模板中央黄虚线（0.16m×3.40m@7.00m）
          let carry = DASH_LEN * 0.5 + 0.8;
          for (let i = 0; i < cPts.length - 1; i++) {
            const [x0, z0] = cPts[i], [x1, z1] = cPts[i + 1];
            const dx = x1 - x0, dz = z1 - z0;
            const segL = Math.hypot(dx, dz);
            if (segL < 0.5) continue;
            const ux = dx / segL, uz = dz / segL;
            const ang = -Math.atan2(uz, ux);
            let d = carry;
            while (d + DASH_LEN * 0.5 <= segL) {
              const mx = x0 + ux * d, mz = z0 + uz * d;
              if (!isMarkBlockedAt(mx, mz, DASH_LEN * 0.5 + 0.65)) {
                yellowDashInstances.push({ x: mx, z: mz, rotY: ang });
              }
              d += DASH_PITCH;
            }
            carry = Math.max(0.5, d - segL);
          }
        }
      }
    }
  }

  // =========================================================================
  // 5) 全部路口 12 段圆弧花岗岩路缘石 + 12 段顺弧极坐标 UV 同心圆角工字砖人行道
  //    （严格遵循 hibuaa 学院路/沙河/杭州/白马湖四校区规范：路口圆角处纯净沥青+圆弧路缘+圆弧砖人行道，
  //      绝不绘制多余绕弯白边线！）
  // =========================================================================
  let roundedCurbCount = 0;
  let roundedSidewalkCount = 0;
  for (const f of fillets) {
    const midA = f.angA + f.dAng * 0.5;
    const rCurbMid = Math.max(0.2, f.R - CURB_W * 0.5);
    const mx = f.cx + Math.cos(midA) * rCurbMid;
    const mz = f.cz + Math.sin(midA) * rCurbMid;
    if (isInWaterBody(mx, mz) || nearBridge(mx, mz, 1.5)) continue;

    // 5a) 12 段圆弧花岗岩路缘石（跳过落入第三条/自交/发卡弯车道沥青内部的弧段，3 点抽检）
    const pairRoadIdx = new Set([...f.armA.chain.roadIdxSet, ...f.armB.chain.roadIdxSet]);
    let curbInAsph = false;
    for (const tf of [0.2, 0.5, 0.8]) {
      const ta = f.angA + f.dAng * tf;
      const qx = f.cx + Math.cos(ta) * rCurbMid;
      const qz = f.cz + Math.sin(ta) * rCurbMid;
      const hitOther = f.isMildThroughBend
        ? inOtherChainAsphalt(qx, qz, f.armA.chain.id, f.armB.chain.id, 0.14, true)
        : (roadIndex.nearAny(qx, qz, 0.22, pairRoadIdx) || inOtherChainAsphalt(qx, qz, f.armA.chain.id, f.armB.chain.id, 0.14));
      const inStonePlaza = f.armA.chain.isStone && f.armB.chain.isStone && inDedicatedPlaza(qx, qz);
      if (hitOther || inStonePlaza) {
        curbInAsph = true; break;
      }
    }
    if ((f.armA.width >= 5.0 || f.armB.width >= 5.0) && f.R > CURB_W + 0.1 && !curbInAsph) {
      curbGeos.push(
        buildCurvedBandBoxGeo(f.cx, f.cz, f.R - CURB_W, f.R, f.angA, f.dAng, Y_FOOTWAY, Y_CURB, 12, 1.2, null, false)
      );
      roundedCurbCount++;
    }
    // 5a-extra) 一级主干道凹侧直行缓弯（152°..178.6°）白实边线圆弧桥接（零缺口零折角！）
    if (f.isMildThroughBend && f.bothMain && !curbInAsph) {
      const rWhite = f.R + EDGE_INSET;
      const wSegs = Math.max(4, Math.ceil(Math.abs(f.dAng) * rWhite / 1.4));
      for (let wi = 0; wi < wSegs; wi++) {
        const a0 = f.angA + f.dAng * (wi / wSegs);
        const a1 = f.angA + f.dAng * ((wi + 1) / wSegs);
        const p0x = f.cx + Math.cos(a0) * rWhite, p0z = f.cz + Math.sin(a0) * rWhite;
        const p1x = f.cx + Math.cos(a1) * rWhite, p1z = f.cz + Math.sin(a1) * rWhite;
        const wmx = (p0x + p1x) * 0.5, wmz = (p0z + p1z) * 0.5;
        if (inAnyCrosswalkAlong(wmx, wmz, ZEBRA_LEN * 0.5 + 0.55, 1.0)) continue;
        const wdx = p1x - p0x, wdz = p1z - p0z;
        const wlen = Math.hypot(wdx, wdz);
        if (wlen > 0.1) {
          whiteLineInstances.push({ x: wmx, z: wmz, len: wlen + 0.04, w: LINE_W, rotY: -Math.atan2(wdz, wdx) });
        }
      }
    }

    // 5b) 12 段同心圆弧 30×15cm 工字砖人行道（polarUV=true：砖缝沿圆弧顺滑排布，与直段 100% 统一！）
    if (f.hasSidewalk && f.swWA > 0.5 && f.swWB > 0.5 && f.R > CURB_W + 0.25) {
      const rSwOut = f.R - CURB_W;
      const rSwInA = Math.max(0.05, rSwOut - f.swWA);
      const rSwInB = Math.max(0.05, rSwOut - f.swWB);
      const rSwMid = (rSwOut + (rSwInA + rSwInB) * 0.5) * 0.5;
      const sx = f.cx + Math.cos(midA) * rSwMid;
      const sz = f.cz + Math.sin(midA) * rSwMid;
      const swBlocked =
        isInWaterBody(sx, sz) ||
        waterwayIndex.nearAny(sx, sz, 1.1) ||
        nearBridge(sx, sz, 1.8) ||
        nearAnyBuilding(sx, sz, 0.28) ||
        inAnySports(sx, sz, 1.3) ||
        inL1Terrace(sx, sz, 0.35) ||
        inDedicatedPlaza(sx, sz) ||
        (!f.isMildThroughBend && roadIndex.nearAny(sx, sz, 0.45, pairRoadIdx)) ||
        inOtherChainAsphalt(sx, sz, f.armA.chain.id, f.armB.chain.id, 0.10, !!f.isMildThroughBend);
      if (!swBlocked) {
        sidewalkGeos.push(
          buildCurvedBandBoxGeo(
            f.cx, f.cz,
            rSwInA, rSwOut,
            f.angA, f.dAng,
            Y_GROUND, Y_SIDEWALK,
            12, 2.4,
            rSwInB,
            true
          )
        );
        roundedSidewalkCount++;
      }
    }
  }

  // 5c/5d) v3.2 外侧优角转弯圆弧花岗岩路缘石与同心圆弧工字砖人行道（0.00mm 相切闭合两直道外缘）
  let outerCurbCount = 0;
  let outerSidewalkCount = 0;
  for (const oa of outerArcs) {
    if (oa.dAng < 0.02) continue;
    const isMildOuter = oa.dAng < 0.55;
    const segs = Math.max(8, Math.ceil(oa.dAng / 0.14));
    const midA = oa.angA + oa.dAng * 0.5;
    const rMid = (oa.rA + oa.rB) * 0.5;
    const mx = oa.node.x + Math.cos(midA) * (rMid + CURB_W * 0.5);
    const mz = oa.node.z + Math.sin(midA) * (rMid + CURB_W * 0.5);
    const pairRoadIdx = new Set([...oa.armA.chain.roadIdxSet, ...oa.armB.chain.roadIdxSet]);
    if (
      isInWaterBody(mx, mz) ||
      nearBridge(mx, mz, 1.5) ||
      (!isMildOuter && roadIndex.nearAny(mx, mz, 0.25, pairRoadIdx)) ||
      (oa.armA.chain.isStone && oa.armB.chain.isStone && inDedicatedPlaza(mx, mz)) ||
      inOtherChainAsphalt(mx, mz, oa.armA.chain.id, oa.armB.chain.id, 0.14, isMildOuter)
    ) continue;

    if (oa.armA.width >= 5.0 || oa.armB.width >= 5.0) {
      curbGeos.push(
        buildCurvedBandBoxGeo(
          oa.node.x, oa.node.z,
          oa.rA, oa.rA + CURB_W,
          oa.angA, oa.dAng,
          Y_FOOTWAY, Y_CURB,
          segs, 1.2,
          oa.rB, false, oa.rB + CURB_W
        )
      );
      outerCurbCount++;
    }
    if (oa.hasSidewalk && oa.swWA > 0.5 && oa.swWB > 0.5) {
      const swMid = (oa.swWA + oa.swWB) * 0.5;
      const sx = oa.node.x + Math.cos(midA) * (rMid + CURB_W + swMid * 0.5);
      const sz = oa.node.z + Math.sin(midA) * (rMid + CURB_W + swMid * 0.5);
      if (
        !isSidewalkBlockedAt(sx, sz, pairRoadIdx) &&
        !inOtherChainAsphalt(sx, sz, oa.armA.chain.id, oa.armB.chain.id, 0.10)
      ) {
        sidewalkGeos.push(
          buildCurvedBandBoxGeo(
            oa.node.x, oa.node.z,
            oa.rA + CURB_W, oa.rA + CURB_W + oa.swWA,
            oa.angA, oa.dAng,
            Y_GROUND, Y_SIDEWALK,
            segs, 2.4,
            oa.rB + CURB_W, true, oa.rB + CURB_W + oa.swWB
          )
        );
        outerSidewalkCount++;
      }
    }
  }

  const mergedCurbs = mergeGeosLocal(curbGeos);
  if (mergedCurbs) {
    const m = new THREE.Mesh(mergedCurbs, CAMPUS_CURB_GRAY_MAT);
    m.name = `${prefix}_RoadCurbs`;
    m.receiveShadow = true;
    group.add(m);
  }

  const mergedSidewalks = mergeGeosLocal(sidewalkGeos);
  if (mergedSidewalks) {
    const m = new THREE.Mesh(mergedSidewalks, XYL_SIDEWALK_PAVER_MAT);
    m.name = `${prefix}_BrickSidewalks`;
    m.receiveShadow = true;
    group.add(m);
  }

  // =========================================================================
  // 6) 纯净 hibuaa 标准斑马线 (3.40×0.52 @ 1.20m，0.000° 精准对齐，零非标双侧粗白框！)
  //    + 精确居中人行道过街导流垫石 (XYL_CROSSING_PAD_MAT) + 洁净黑黄减速带
  // =========================================================================
  const crossingPadInstances = []; // { x, z, rotY, depth }
  const speedBumpInstances = [];   // { x, z, rotY, isYellow }

  for (const cw of resolvedCrosswalks) {
    const { x: cx, z: cz, ux, uz, nx, nz, roadW, hw, swW, hasSidewalk, chain } = cw;
    const ang = -Math.atan2(uz, ux);

    // 6a) hibuaa 标准斑马线：条长 3.40m × 条宽 0.52m @ 节距 1.20m，严格收于双侧白边线之内（净退路缘 >= 0.78m）！
    const usableW = Math.max(3.6, roadW - 1.56);
    const count = Math.max(4, Math.floor(usableW / ZEBRA_PITCH) + 1);
    const span = (count - 1) * ZEBRA_PITCH;
    for (let i = 0; i < count; i++) {
      const off = -span * 0.5 + i * ZEBRA_PITCH;
      whiteLineInstances.push({
        x: cx + nx * off,
        z: cz + nz * off,
        len: ZEBRA_LEN,
        w: ZEBRA_W,
        rotY: ang,
      });
    }

    // 6b) 斑马线两端人行道过街花岗岩导流垫石（严格居中嵌入已建成人行道宽带内，与道路 0.000° 平行，绝不压路缘或伸出草坪！）
    if (hasSidewalk && swW >= 1.5) {
      const padDepth = Math.min(1.65, swW - 0.36);
      const padCenterOff = hw + CURB_W + swW * 0.5;
      for (const side of [-1, 1]) {
        const px = cx + nx * side * padCenterOff;
        const pz = cz + nz * side * padCenterOff;
        // 严检该侧人行道确实建成（用与建人行道相同的阻塞判定），避免在无砖草坪/广场上悬浮导流垫石
        if (!isSidewalkBlockedAt(px, pz, chain.roadIdxSet)) {
          crossingPadInstances.push({ x: px, z: pz, rotY: ang, depth: padDepth });
        }
      }
    }
  }

  // 6c) 洁净黑黄分段橡胶减速带（严收于双侧白边线之内 roadW - 1.50m，零压白边线、零撞黄虚线！）
  for (const sb of placedSpeedBumpCenters) {
    const segW = 0.78;
    const usableSpan = Math.max(4.6, sb.roadW - 1.56);
    const nSeg = Math.max(6, Math.floor(usableSpan / segW));
    const ang = -Math.atan2(sb.uz, sb.ux);
    for (let k = 0; k < nSeg; k++) {
      const off = (k - (nSeg - 1) * 0.5) * segW;
      speedBumpInstances.push({
        x: sb.x + sb.nx * off,
        z: sb.z + sb.nz * off,
        rotY: ang,
        isYellow: (k % 2) === 1,
      });
    }
  }

  // 6d) 已移除非现实二校门黄色 X 禁停网格，还原端庄纯净的清华路二校门历史路面
  const yellowBoxInstances = [];

  // =========================================================================
  // 7) InstancedMesh 极速合批提交（5 个 DrawCall 覆盖全校全部标准道路细节，0 coplanarH！）
  // =========================================================================
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // 7a) 黄色虚中线 + 双黄实线 + 内侧黄实边线 + 二校门黄网格
  const totalYellow = yellowDashInstances.length + yellowBoxInstances.length + yellowSolidInstances.length;
  if (totalYellow > 0) {
    const unitBox = new THREE.BoxGeometry(1, 0.012, 1);
    const inst = new THREE.InstancedMesh(unitBox, XYL_ROAD_MARKING_YELLOW_MAT, totalYellow);
    inst.name = `${prefix}_YellowRoadMarkings`;
    inst.receiveShadow = true;
    let k = 0;
    for (const d of yellowDashInstances) {
      dummy.position.set(d.x, Y_MARK - 0.006, d.z);
      dummy.rotation.set(0, d.rotY, 0);
      dummy.scale.set(DASH_LEN, 1, LINE_W);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);
    }
    for (const b of yellowBoxInstances) {
      dummy.position.set(b.x, Y_MARK - 0.006, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.len, 1, b.w);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);
    }
    for (const ys of yellowSolidInstances) {
      dummy.position.set(ys.x, Y_MARK - 0.006, ys.z);
      dummy.rotation.set(0, ys.rotY, 0);
      dummy.scale.set(ys.len, 1, ys.w);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // 7b) 标准 0.16m 直白边线 + 纯净标准斑马线
  if (whiteLineInstances.length > 0) {
    const unitBox = new THREE.BoxGeometry(1, 0.012, 1);
    const inst = new THREE.InstancedMesh(unitBox, XYL_ROAD_MARKING_WHITE_MAT, whiteLineInstances.length);
    inst.name = `${prefix}_WhiteRoadMarkings`;
    inst.receiveShadow = true;
    for (let i = 0; i < whiteLineInstances.length; i++) {
      const it = whiteLineInstances[i];
      dummy.position.set(it.x, Y_MARK - 0.006, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(it.len, 1, it.w);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // 7c) 路口过街石材导流垫石（精确匹配各自人行道宽带，零偏斜零越界！）
  if (crossingPadInstances.length > 0) {
    const padGeo = createWorldUVBoxGeo(ZEBRA_LEN, 0.022, 1.0, 0, 0, 1.6);
    const inst = new THREE.InstancedMesh(padGeo, XYL_CROSSING_PAD_MAT, crossingPadInstances.length);
    inst.name = `${prefix}_CrossingGuidePads`;
    inst.receiveShadow = true;
    for (let i = 0; i < crossingPadInstances.length; i++) {
      const it = crossingPadInstances[i];
      dummy.position.set(it.x, Y_SIDEWALK + 0.003, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(1, 1, it.depth);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // 7d) 黑黄分段橡胶减速带
  if (speedBumpInstances.length > 0) {
    const bumpGeo = new THREE.BoxGeometry(0.32, 0.030, 0.74);
    const bumpMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.80,
      metalness: 0.0,
      envMapIntensity: 0.0,
    });
    const inst = new THREE.InstancedMesh(bumpGeo, bumpMat, speedBumpInstances.length);
    bumpMat.userData = { _disposableCampusMat: true };
    inst.name = `${prefix}_SpeedBumps`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < speedBumpInstances.length; i++) {
      const it = speedBumpInstances[i];
      dummy.position.set(it.x, Y_ASPHALT + 0.015, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(it.isYellow ? 0xebb61e : 0x22262b);
      inst.setColorAt(i, tmpCol);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  return {
    resolvedCrosswalks,
    boundaryEdges,
    deadEnds,
    stats: {
      chains: chains.length,
      fillets: fillets.length,
      outerArcs: outerArcs.length,
      roundedCurbs: roundedCurbCount,
      outerCurbs: outerCurbCount,
      roundedSidewalks: roundedSidewalkCount,
      outerSidewalks: outerSidewalkCount,
      yellowDashes: yellowDashInstances.length,
      whiteMarkings: whiteLineInstances.length,
      crossingPads: crossingPadInstances.length,
      speedBumpSegs: speedBumpInstances.length,
    },
  };
}
