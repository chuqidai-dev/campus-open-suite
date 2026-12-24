/**
 * campus-ruler-paths.js —— 全站通用「尺规 · 等宽 · 全收边 · 步行圆角」园林步径标准模板
 *
 * 严格遵循 ART_STYLE_GUIDE.md 与 AGENTS.md 硬规范：
 *   1. 单一真源局部坐标系 toWorld(lx, lz)：保证礼仪中轴 0.00mm 居中、左右精确镜像、零斜楔歪扭；
 *   2. 严格等宽正交步径网（标准园路宽度 3.40m，同高程同材质零台阶落差）；
 *   3. 全部草砖边界自动生成 0.22m 标准 1.00m 等长花岗岩路缘石（复用 campus-lawn-curbs.js `getSharedGraniteCurbMat()`，
 *      沿弧长严格按 1.00m 模数展 UV，每块石材等长、勾缝整齐）；
 *   4. 所有 90° 步行交口自动生成 R=0.72m 步行尺度 C1 相切圆角收边 + 外侧铺装圆角填片，零锐角草刺、零共面重叠！
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { getSharedGraniteCurbMat } from './campus-lawn-curbs.js';

function _mergeStaticLocal(geos) {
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
    valid.push(ng);
    totalVerts += pos.count;
  }
  if (!valid.length) return null;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const g of valid) {
    const pos = g.getAttribute('position');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const n = pos.count;
    posArr.set(pos.array, off * 3);
    normArr.set(norm.array, off * 3);
    if (uv) uvArr.set(uv.array, off * 2);
    off += n;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  merged.computeBoundingSphere();
  return merged;
}

function _buildSlabLocal(pts, yTop, yBot, uvTileM = 3.2) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
  shape.closePath();
  const depth = Math.max(0.012, yTop - yBot);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, yBot, 0);
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.25, uvTileM);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * inv;
    uv[i * 2 + 1] = pos.getZ(i) * inv;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * 沿任意折线/闭环生成严格 1.00m 等长石块 UV 的斜接花岗岩收边石几何体（零错台、零断裂、零拉伸）
 * - pts: [[wx, wz], ...]（若 closed=true 则首尾自动闭合斜接）
 * - offL, offR: 相对折线法向 (-uz, ux) 的左右偏移（米），总宽 |offR - offL| 通常为 0.22m
 */
export function buildMeteredGraniteCurbGeo(pts, {
  closed = false,
  offL = -0.11,
  offR = 0.11,
  yBot = 0.0,
  yTop = 0.318,
  stoneLenM = 1.0,
} = {}) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  // 去重相邻极近点
  const clean = [];
  for (const p of pts) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.02) clean.push(p);
  }
  if (closed && clean.length > 2) {
    const first = clean[0], last = clean[clean.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.02) clean.pop();
  }
  const n = clean.length;
  if (n < (closed ? 3 : 2)) return null;

  const segCount = closed ? n : n - 1;
  const segU = [];
  const segN = [];
  for (let i = 0; i < segCount; i++) {
    const a = clean[i], b = clean[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    segU.push([ux, uz, len]);
    segN.push([-uz, ux]);
  }

  const oL = Math.min(offL, offR);
  const oR = Math.max(offL, offR);
  // 计算每个顶点的斜接偏移向量（钳制斜接倍数 <= 2.4 防极锐角飞尖）
  const miterL = [];
  const miterR = [];
  const cumS = [0];
  for (let i = 0; i < n; i++) {
    let nx, nz, scale = 1.0;
    if (!closed && i === 0) {
      [nx, nz] = segN[0];
    } else if (!closed && i === n - 1) {
      [nx, nz] = segN[segCount - 1];
    } else {
      const nPrev = segN[(i - 1 + segCount) % segCount];
      const nNext = segN[i % segCount];
      let bx = nPrev[0] + nNext[0];
      let bz = nPrev[1] + nNext[1];
      const bl = Math.hypot(bx, bz);
      if (bl < 1e-4) {
        nx = nNext[0]; nz = nNext[1];
      } else {
        bx /= bl; bz /= bl;
        const dot = bx * nNext[0] + bz * nNext[1];
        scale = Math.min(2.4, 1.0 / Math.max(0.35, dot));
        nx = bx; nz = bz;
      }
    }
    const px = clean[i][0], pz = clean[i][1];
    miterL.push([px + nx * oL * scale, pz + nz * oL * scale]);
    miterR.push([px + nx * oR * scale, pz + nz * oR * scale]);
    if (i > 0) cumS.push(cumS[i - 1] + segU[i - 1][2]);
  }
  const totalS = closed ? (cumS[n - 1] + segU[segCount - 1][2]) : cumS[n - 1];

  const pos = [];
  const norm = [];
  const uv = [];
  const pushQuadUV = (a, b, c, d, nx, ny, nz, ua, va, ub, vb, uc, vc, ud, vd) => {
    pos.push(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2],
    );
    for (let k = 0; k < 6; k++) norm.push(nx, ny, nz);
    uv.push(
      ua, va, ub, vb, uc, vc,
      ua, va, uc, vc, ud, vd,
    );
  };

  for (let i = 0; i < segCount; i++) {
    const j = (i + 1) % n;
    const s0 = cumS[i];
    const s1 = (closed && i === segCount - 1) ? totalS : cumS[j];
    const u0 = s0 / stoneLenM;
    const u1 = s1 / stoneLenM;

    const L0 = miterL[i], L1 = miterL[j];
    const R0 = miterR[i], R1 = miterR[j];
    const [fnx, fnz] = segN[i];

    // 顶面（右手系 CCW 法向严格朝 +Y，u 沿石材弧长 1.00m 模数，v 沿路缘宽）
    pushQuadUV(
      [L0[0], yTop, L0[1]], [R0[0], yTop, R0[1]],
      [R1[0], yTop, R1[1]], [L1[0], yTop, L1[1]],
      0, 1, 0, u0, 0, u0, 1, u1, 1, u1, 0
    );
    // 左侧立面（法向严格朝 -segN）
    pushQuadUV(
      [L0[0], yTop, L0[1]], [L1[0], yTop, L1[1]],
      [L1[0], yBot, L1[1]], [L0[0], yBot, L0[1]],
      -fnx, 0, -fnz, u0, 0, u1, 0, u1, 0.35, u0, 0.35
    );
    // 右侧立面（法向严格朝 +segN）
    pushQuadUV(
      [R1[0], yTop, R1[1]], [R0[0], yTop, R0[1]],
      [R0[0], yBot, R0[1]], [R1[0], yBot, R1[1]],
      fnx, 0, fnz, u1, 0, u0, 0, u0, 0.35, u1, 0.35
    );
  }
  // 开放折线补齐首尾端面封盖（实体石块零中空）
  if (!closed) {
    const L0 = miterL[0], R0 = miterR[0];
    const [u0x, u0z] = segU[0];
    pushQuadUV(
      [R0[0], yTop, R0[1]], [L0[0], yTop, L0[1]],
      [L0[0], yBot, L0[1]], [R0[0], yBot, R0[1]],
      -u0x, 0, -u0z, 0, 0, 0.22, 0, 0.22, 0.35, 0, 0.35
    );
    const L1 = miterL[n - 1], R1 = miterR[n - 1];
    const [u1x, u1z] = segU[segCount - 1];
    pushQuadUV(
      [L1[0], yTop, L1[1]], [R1[0], yTop, R1[1]],
      [R1[0], yBot, R1[1]], [L1[0], yBot, L1[1]],
      u1x, 0, u1z, 0, 0, 0.22, 0, 0.22, 0.35, 0, 0.35
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * 构建带 R 步行圆角的标准绿地单元收边环 + 4 角铺装圆角填片（0 重叠、0 锐角、1.00m 规范石块）
 * - cell: { x0, z0, x1, z1, rNW, rNE, rSE, rSW, skipN, skipS, skipW, skipE }
 */
function _appendCurbedLawnCell(paveGeos, curbGeos, toWorld, cell, {
  filletR = 0.72,
  curbW = 0.22,
  yPave = 0.286,
  yBase = 0.0,
  yCurbTop = 0.318,
  paveUvTile = 3.2,
  arcSegs = 6,
}) {
  const { x0, z0, x1, z1 } = cell;
  const maxR = Math.min(filletR, (x1 - x0) * 0.35, (z1 - z0) * 0.35);
  const rNW = (cell.skipN || cell.skipW) ? 0 : (cell.rNW != null ? cell.rNW : maxR);
  const rNE = (cell.skipN || cell.skipE) ? 0 : (cell.rNE != null ? cell.rNE : maxR);
  const rSE = (cell.skipS || cell.skipE) ? 0 : (cell.rSE != null ? cell.rSE : maxR);
  const rSW = (cell.skipS || cell.skipW) ? 0 : (cell.rSW != null ? cell.rSW : maxR);

  // 为每个圆角补一块严格不重叠的三角形扇形外角铺装填片（使 90° 步径路口平滑过渡成圆角！）
  const addCornerSpandrel = (cx, cz, cornerX, cornerZ, r, aStart, aEnd) => {
    if (r < 0.08) return;
    const pts = [toWorld(cornerX, cornerZ)];
    for (let i = 0; i <= arcSegs; i++) {
      const a = aStart + (i / arcSegs) * (aEnd - aStart);
      pts.push(toWorld(cx + Math.cos(a) * r, cz + Math.sin(a) * r));
    }
    const g = _buildSlabLocal(pts, yPave, yBase, paveUvTile);
    if (g) paveGeos.push(g);
  };
  addCornerSpandrel(x0 + rNW, z0 + rNW, x0, z0, rNW, Math.PI, Math.PI * 1.5);
  addCornerSpandrel(x1 - rNE, z0 + rNE, x1, z0, rNE, Math.PI * 1.5, Math.PI * 2.0);
  addCornerSpandrel(x1 - rSE, z1 - rSE, x1, z1, rSE, 0, Math.PI * 0.5);
  addCornerSpandrel(x0 + rSW, z1 - rSW, x0, z1, rSW, Math.PI * 0.5, Math.PI);

  // 四边若全围合，则生成一整条 0 断缝闭合圆角收边环；若局部开口（如外侧接非铺装草地），则按有效连续链分段生成！
  const allClosed = !cell.skipN && !cell.skipS && !cell.skipW && !cell.skipE;
  const arcPts = (cx, cz, r, a0, a1) => {
    const out = [];
    if (r < 0.08) {
      out.push(toWorld(cx, cz));
      return out;
    }
    for (let i = 0; i <= arcSegs; i++) {
      const a = a0 + (i / arcSegs) * (a1 - a0);
      out.push(toWorld(cx + Math.cos(a) * r, cz + Math.sin(a) * r));
    }
    return out;
  };

  if (allClosed) {
    const ring = [
      ...arcPts(x0 + rNW, z0 + rNW, rNW, Math.PI, Math.PI * 1.5),
      ...arcPts(x1 - rNE, z0 + rNE, rNE, Math.PI * 1.5, Math.PI * 2.0),
      ...arcPts(x1 - rSE, z1 - rSE, rSE, 0, Math.PI * 0.5),
      ...arcPts(x0 + rSW, z1 - rSW, rSW, Math.PI * 0.5, Math.PI),
    ];
    // 顺时针（+X -> +Z）折线的法向 (-uz, ux) 指向草坪内部：取 offL=0..offR=curbW 使收边石稳落草坪边沿 0 侵步径！
    const cg = buildMeteredGraniteCurbGeo(ring, {
      closed: true,
      offL: -0.02,
      offR: curbW - 0.02,
      yBot: yBase,
      yTop: yCurbTop,
      stoneLenM: 1.0,
    });
    if (cg) curbGeos.push(cg);
  } else {
    // 按 N / E / S / W 顺序拼接连续有收边的边段与圆角
    const sides = [
      { key: 'N', ok: !cell.skipN, pts: [toWorld(x0 + rNW, z0), toWorld(x1 - rNE, z0)], cornerAfter: rNE > 0 ? arcPts(x1 - rNE, z0 + rNE, rNE, Math.PI * 1.5, Math.PI * 2.0) : null },
      { key: 'E', ok: !cell.skipE, pts: [toWorld(x1, z0 + rNE), toWorld(x1, z1 - rSE)], cornerAfter: rSE > 0 ? arcPts(x1 - rSE, z1 - rSE, rSE, 0, Math.PI * 0.5) : null },
      { key: 'S', ok: !cell.skipS, pts: [toWorld(x1 - rSE, z1), toWorld(x0 + rSW, z1)], cornerAfter: rSW > 0 ? arcPts(x0 + rSW, z1 - rSW, rSW, Math.PI * 0.5, Math.PI) : null },
      { key: 'W', ok: !cell.skipW, pts: [toWorld(x0, z1 - rSW), toWorld(x0, z0 + rNW)], cornerAfter: rNW > 0 ? arcPts(x0 + rNW, z0 + rNW, rNW, Math.PI, Math.PI * 1.5) : null },
    ];
    // 找到第一个 skip 边作为起点，把剩余连续 ok 边串成长链，避免在有圆角处断开
    const startIdx = sides.findIndex((s) => !s.ok);
    const ordered = startIdx >= 0 ? [...sides.slice(startIdx), ...sides.slice(0, startIdx)] : sides;
    let chain = [];
    const flushChain = () => {
      if (chain.length >= 2) {
        const cg = buildMeteredGraniteCurbGeo(chain, {
          closed: false,
          offL: -0.02,
          offR: curbW - 0.02,
          yBot: yBase,
          yTop: yCurbTop,
          stoneLenM: 1.0,
        });
        if (cg) curbGeos.push(cg);
      }
      chain = [];
    };
    for (let i = 0; i < ordered.length; i++) {
      const s = ordered[i];
      if (!s.ok) {
        flushChain();
        continue;
      }
      chain.push(...s.pts);
      const next = ordered[(i + 1) % ordered.length];
      if (next.ok && s.cornerAfter) chain.push(...s.cornerAfter);
    }
    flushChain();
  }
}

/**
 * 全站标准尺规等宽收边园林步径网一键构建器（2 DrawCalls：铺装合批 + 1.00m 等长花岗岩收边石合批！）
 */
export function buildRulerCurbedPathNetwork(parent, {
  namePrefix = 'Campus_RulerPaths',
  toWorld,
  yPave = 0.286,
  yBase = 0.0,
  yCurbTop = 0.318,
  curbW = 0.22,
  filletR = 0.72,
  paveMat,
  curbMat = null,
  paveUvTile = 3.2,
  walkwayRects = [],
  extraPavePolys = [],
  lawnCells = [],
  extraCurbRuns = [],
}) {
  const paveGeos = [];
  const curbGeos = [];

  for (const [x0, z0, x1, z1] of walkwayRects) {
    const g = _buildSlabLocal([toWorld(x0, z0), toWorld(x1, z0), toWorld(x1, z1), toWorld(x0, z1)], yPave, yBase, paveUvTile);
    if (g) paveGeos.push(g);
  }
  for (const poly of extraPavePolys) {
    const g = _buildSlabLocal(poly, yPave, yBase, paveUvTile);
    if (g) paveGeos.push(g);
  }
  for (const cell of lawnCells) {
    _appendCurbedLawnCell(paveGeos, curbGeos, toWorld, cell, {
      filletR,
      curbW,
      yPave,
      yBase,
      yCurbTop,
      paveUvTile,
    });
  }
  for (const run of extraCurbRuns) {
    const cg = buildMeteredGraniteCurbGeo(run.pts, {
      closed: Boolean(run.closed),
      offL: run.offL != null ? run.offL : -0.11,
      offR: run.offR != null ? run.offR : 0.11,
      yBot: run.yBot != null ? run.yBot : yBase,
      yTop: run.yTop != null ? run.yTop : yCurbTop,
      stoneLenM: 1.0,
    });
    if (cg) curbGeos.push(cg);
  }

  const mergedPave = _mergeStaticLocal(paveGeos);
  if (mergedPave) {
    const pm = new THREE.Mesh(mergedPave, paveMat);
    pm.name = `${namePrefix}_Paving`;
    pm.receiveShadow = true;
    parent.add(pm);
  }
  const mergedCurb = _mergeStaticLocal(curbGeos);
  if (mergedCurb) {
    const cm = new THREE.Mesh(mergedCurb, curbMat || getSharedGraniteCurbMat());
    cm.name = `${namePrefix}_GraniteCurbs`;
    cm.receiveShadow = true;
    parent.add(cm);
  }
  return { paveMesh: Boolean(mergedPave), curbMesh: Boolean(mergedCurb) };
}

// =========================================================================
// 2D 平面拓扑布尔并集 + 自动剪耳去探头 + R=0.72m 步行圆角 + 连续花岗岩路缘编译器
// （供清华及全站任意规模园路网统一复用，彻底根除 appendRibbonPolylines 半圆突出、
//   粗步长路缘缺口阶梯与交口不等宽错台！）
// =========================================================================

function _trimPolylineArc(pts, trimStart, trimEnd) {
  if (!pts || pts.length < 2) return [];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  const s0 = Math.max(0, trimStart);
  const s1 = Math.min(total, total - Math.max(0, trimEnd));
  if (s1 - s0 < 0.08) return [];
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
    if (cum[i] > s0 + 0.05 && cum[i] < s1 - 0.05) out.push([pts[i][0], pts[i][1]]);
  }
  out.push(sampleAt(s1));
  return out;
}

function _buildFlatMiterBandGeo(pts, hw, yTop, uvScale = 0.3125) {
  if (!pts || pts.length < 2) return null;
  const n = pts.length;
  const segN = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dx, dz) || 1;
    segN.push([-dz / l, dx / l]);
  }
  const L = [];
  const R = [];
  for (let i = 0; i < n; i++) {
    let nx, nz, sc = 1.0;
    if (i === 0) { [nx, nz] = segN[0]; }
    else if (i === n - 1) { [nx, nz] = segN[n - 2]; }
    else {
      const a = segN[i - 1], b = segN[i];
      let bx = a[0] + b[0], bz = a[1] + b[1];
      const bl = Math.hypot(bx, bz);
      if (bl < 1e-4) { nx = b[0]; nz = b[1]; }
      else {
        bx /= bl; bz /= bl;
        sc = Math.min(2.0, 1.0 / Math.max(0.45, bx * b[0] + bz * b[1]));
        nx = bx; nz = bz;
      }
    }
    L.push([pts[i][0] + nx * hw * sc, pts[i][1] + nz * hw * sc]);
    R.push([pts[i][0] - nx * hw * sc, pts[i][1] - nz * hw * sc]);
  }
  const pos = [];
  const norm = [];
  const uv = [];
  const pushTri = (a, b, c) => {
    const cy = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    if (cy >= 0) {
      pos.push(a[0], yTop, a[1], b[0], yTop, b[1], c[0], yTop, c[1]);
      uv.push(a[0] * uvScale, a[1] * uvScale, b[0] * uvScale, b[1] * uvScale, c[0] * uvScale, c[1] * uvScale);
    } else {
      pos.push(a[0], yTop, a[1], c[0], yTop, c[1], b[0], yTop, b[1]);
      uv.push(a[0] * uvScale, a[1] * uvScale, c[0] * uvScale, c[1] * uvScale, b[0] * uvScale, b[1] * uvScale);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  };
  for (let i = 0; i < n - 1; i++) {
    pushTri(L[i], R[i], R[i + 1]);
    pushTri(L[i], R[i + 1], L[i + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

function _buildFlatFanPolyGeo(cx, cz, ringPts, yTop, uvScale = 0.3125) {
  if (!ringPts || ringPts.length < 3) return null;
  const pos = [];
  const norm = [];
  const uv = [];
  const m = ringPts.length;
  for (let i = 0; i < m; i++) {
    const a = ringPts[i];
    const b = ringPts[(i + 1) % m];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) continue;
    const cy = (a[1] - cz) * (b[0] - cx) - (a[0] - cx) * (b[1] - cz);
    if (Math.abs(cy) < 1e-6) continue;
    if (cy > 0) {
      pos.push(cx, yTop, cz, a[0], yTop, a[1], b[0], yTop, b[1]);
      uv.push(cx * uvScale, cz * uvScale, a[0] * uvScale, a[1] * uvScale, b[0] * uvScale, b[1] * uvScale);
    } else {
      pos.push(cx, yTop, cz, b[0], yTop, b[1], a[0], yTop, a[1]);
      uv.push(cx * uvScale, cz * uvScale, b[0] * uvScale, b[1] * uvScale, a[0] * uvScale, a[1] * uvScale);
    }
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * 全校通用 2D 平面拓扑布尔并集步径网编译器（buildBooleanFilletedFootwayNetwork）：
 *   1. 精确 2D 线段求交 + 1.65m T 口吸附；
 *   2. 自动剪除一切挂在路口外侧的 <3.6m 探头残耳（0 半圆突点！）；
 *   3. 所有步径统一严格等宽（defaultWidth = 2.60m），交口处以精确边缘交点多边形 + 凹侧 R=0.72m 圆角扇片
 *      实现零重叠、零缝隙 2D 布尔并集；
 *   4. 所有草砖边界由同一拓扑精确切至圆角切点 T_A/T_B，自动生成 0.00mm 相切闭合的 1.00m 等长花岗岩路缘石！
 */
export function buildBooleanFilletedFootwayNetwork(parent, paths, {
  paveName = 'Campus_FootwayNetwork',
  curbName = 'Campus_FootwayCurbs',
  paveMat,
  curbMat = null,
  defaultWidth = 2.60,
  uniformWidth = true,
  filletR = 0.72,
  curbW = 0.20,
  yPave = 0.140,
  yBase = 0.0,
  yCurbTop = 0.160,
  uvScale = 0.3125,
  snapDist = 1.65,
  pruneStubLen = 3.6,
  isBlockedCurb = null,
} = {}) {
  // 1) 提取原子线段
  const rawSegs = [];
  for (let pIdx = 0; pIdx < (paths || []).length; pIdx++) {
    const p = paths[pIdx];
    const pts = p?.pts || [];
    const width = uniformWidth ? defaultWidth : Math.max(1.4, (p.halfW || defaultWidth * 0.5) * 2.0);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.20) continue;
      rawSegs.push({ id: rawSegs.length, pIdx, segIdx: i, width, hw: width * 0.5, ax, az, bx, bz, len, splits: [0, 1] });
    }
  }
  if (!rawSegs.length) return { paveMesh: false, curbMesh: false, prunedStubs: 0, fillets: 0 };

  // 2) 28m 空间网格精确 2D 求交 + T 口端点吸附
  const cellSz = 28;
  const grid = new Map();
  for (const s of rawSegs) {
    const gx0 = Math.floor((Math.min(s.ax, s.bx) - snapDist - 1) / cellSz);
    const gx1 = Math.floor((Math.max(s.ax, s.bx) + snapDist + 1) / cellSz);
    const gz0 = Math.floor((Math.min(s.az, s.bz) - snapDist - 1) / cellSz);
    const gz1 = Math.floor((Math.max(s.az, s.bz) + snapDist + 1) / cellSz);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(s);
      }
    }
  }
  const checked = new Set();
  const snapSq = snapDist * snapDist;
  for (const arr of grid.values()) {
    const m = arr.length;
    for (let i = 0; i < m; i++) {
      const a = arr[i];
      for (let j = i + 1; j < m; j++) {
        const b = arr[j];
        if (a.pIdx === b.pIdx && Math.abs(a.segIdx - b.segIdx) <= 1) continue;
        const pk = a.id < b.id ? (a.id * 100000 + b.id) : (b.id * 100000 + a.id);
        if (checked.has(pk)) continue;
        checked.add(pk);
        if (Math.max(a.ax, a.bx) + snapDist < Math.min(b.ax, b.bx)) continue;
        if (Math.max(b.ax, b.bx) + snapDist < Math.min(a.ax, a.bx)) continue;
        if (Math.max(a.az, a.bz) + snapDist < Math.min(b.az, b.bz)) continue;
        if (Math.max(b.az, b.bz) + snapDist < Math.min(a.az, a.bz)) continue;

        const dax = a.bx - a.ax, daz = a.bz - a.az;
        const dbx = b.bx - b.ax, dbz = b.bz - b.az;
        const det = dax * dbz - daz * dbx;
        if (Math.abs(det) > a.len * b.len * 0.03) {
          const rx = b.ax - a.ax, rz = b.az - a.az;
          const tA = (rx * dbz - rz * dbx) / det;
          const tB = (rx * daz - rz * dax) / det;
          const padA = snapDist / a.len, padB = snapDist / b.len;
          if (tA >= -padA && tA <= 1 + padA && tB >= -padB && tB <= 1 + padB) {
            const cA = Math.max(0, Math.min(1, tA));
            const cB = Math.max(0, Math.min(1, tB));
            const pxA = a.ax + dax * cA, pzA = a.az + daz * cA;
            const pxB = b.ax + dbx * cB, pzB = b.az + dbz * cB;
            if ((pxA - pxB) ** 2 + (pzA - pzB) ** 2 <= snapSq * 1.44) {
              if (cA > 0.004 && cA < 0.996) a.splits.push(cA);
              if (cB > 0.004 && cB < 0.996) b.splits.push(cB);
            }
          }
        }
      }
    }
  }

  // 3) 节点聚类与建图
  const nodes = [];
  const nodeCellSz = 3.0;
  const nodeGrid = new Map();
  const clusterR = 0.88;
  const clusterRSq = clusterR * clusterR;
  const getOrCreateNode = (x, z) => {
    const cx = Math.floor(x / nodeCellSz), cz = Math.floor(z / nodeCellSz);
    let best = null, bestD2 = clusterRSq;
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
      best.sumX += x; best.sumZ += z; best.cnt++;
      best.x = best.sumX / best.cnt; best.z = best.sumZ / best.cnt;
      return best.id;
    }
    const id = nodes.length;
    const node = { id, x, z, sumX: x, sumZ: z, cnt: 1, adj: [] };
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
    for (let i = 0; i < uniq.length - 1; i++) {
      const t0 = uniq[i], t1 = uniq[i + 1];
      const x0 = s.ax + (s.bx - s.ax) * t0, z0 = s.az + (s.bz - s.az) * t0;
      const x1 = s.ax + (s.bx - s.ax) * t1, z1 = s.az + (s.bz - s.az) * t1;
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 0.25) continue;
      const u = getOrCreateNode(x0, z0);
      const v = getOrCreateNode(x1, z1);
      if (u === v) continue;
      const ek = u < v ? `${u}_${v}` : `${v}_${u}`;
      const ex = edgeMap.get(ek);
      if (ex) {
        if (s.width > ex.width) { ex.width = s.width; ex.hw = s.hw; }
      } else {
        const edge = { id: edges.length, u, v, width: s.width, hw: s.hw, len: segLen, pruned: false, used: false };
        edgeMap.set(ek, edge);
        edges.push(edge);
        nodes[u].adj.push(edge.id);
        nodes[v].adj.push(edge.id);
      }
    }
  }

  // 4) 自动剪除全部 T/X 口外探残耳（degree=1 自由端挂在 degree>=3 路口上且总长 < pruneStubLen！）
  let prunedStubs = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (let nid = 0; nid < nodes.length; nid++) {
      const live = nodes[nid].adj.filter((eid) => !edges[eid].pruned);
      if (live.length !== 1) continue;
      // 顺着度-2 链回溯直到遇到路口节点或累计超长
      const stubEdges = [];
      let cur = nid;
      let prevEid = -1;
      let accLen = 0;
      let hitJunction = false;
      while (accLen < pruneStubLen) {
        const adjLive = nodes[cur].adj.filter((eid) => !edges[eid].pruned && eid !== prevEid);
        if (adjLive.length === 0) break;
        if (adjLive.length >= 2) { hitJunction = true; break; }
        const eid = adjLive[0];
        const e = edges[eid];
        accLen += Math.hypot(nodes[e.u].x - nodes[e.v].x, nodes[e.u].z - nodes[e.v].z);
        stubEdges.push(eid);
        prevEid = eid;
        cur = e.u === cur ? e.v : e.u;
        const nextLive = nodes[cur].adj.filter((x) => !edges[x].pruned);
        if (nextLive.length >= 3) { hitJunction = true; break; }
      }
      if (hitJunction && accLen < pruneStubLen && stubEdges.length > 0) {
        for (const eid of stubEdges) edges[eid].pruned = true;
        prunedStubs++;
        changed = true;
      }
    }
  }

  // 5) 判定路口节点并合并度-2 连续链
  const liveAdj = (nid) => nodes[nid].adj.filter((eid) => !edges[eid].pruned);
  const isJunction = new Uint8Array(nodes.length);
  for (let nid = 0; nid < nodes.length; nid++) {
    const la = liveAdj(nid);
    if (la.length === 0) continue;
    if (la.length !== 2) { isJunction[nid] = 1; continue; }
    const e0 = edges[la[0]], e1 = edges[la[1]];
    if (Math.abs(e0.width - e1.width) > 0.25) { isJunction[nid] = 1; continue; }
    const o0 = nodes[e0.u === nid ? e0.v : e0.u];
    const o1 = nodes[e1.u === nid ? e1.v : e1.u];
    const d0x = o0.x - nodes[nid].x, d0z = o0.z - nodes[nid].z;
    const d1x = o1.x - nodes[nid].x, d1z = o1.z - nodes[nid].z;
    const l0 = Math.hypot(d0x, d0z) || 1, l1 = Math.hypot(d1x, d1z) || 1;
    const cosA = (d0x * d1x + d0z * d1z) / (l0 * l1);
    if (cosA > -0.848) isJunction[nid] = 1; // 折角 > 32° 视为转向路口自动生圆角
  }

  const chains = [];
  const traceChain = (startNode, firstEid) => {
    const ef = edges[firstEid];
    if (ef.pruned || ef.used) return;
    ef.used = true;
    const pts = [[nodes[startNode].x, nodes[startNode].z]];
    let cur = ef.u === startNode ? ef.v : ef.u;
    pts.push([nodes[cur].x, nodes[cur].z]);
    while (!isJunction[cur]) {
      const nextEid = liveAdj(cur).find((eid) => !edges[eid].used);
      if (nextEid == null) break;
      const ne = edges[nextEid];
      ne.used = true;
      cur = ne.u === cur ? ne.v : ne.u;
      pts.push([nodes[cur].x, nodes[cur].z]);
    }
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (totalLen < 0.25) return;
    chains.push({
      id: chains.length,
      startNode,
      endNode: cur,
      pts,
      totalLen,
      width: ef.width,
      hw: ef.hw,
      // 铺装净退距（防路口重叠）
      paveTrimStart: 0,
      paveTrimEnd: 0,
      // 路缘石沿 +segN (-uz, ux) 与 -segN (uz, -ux) 两侧的精确切点退距
      curbStartPos: 0,
      curbStartNeg: 0,
      curbEndPos: 0,
      curbEndNeg: 0,
    });
  };
  for (let nid = 0; nid < nodes.length; nid++) {
    if (!isJunction[nid]) continue;
    for (const eid of liveAdj(nid)) if (!edges[eid].used) traceChain(nid, eid);
  }
  for (const e of edges) if (!e.pruned && !e.used) traceChain(e.u, e.id);

  // 6) 路口出射臂排序 + 精确 2D 边缘交点 V_i + R=0.72m 圆角求解（零重叠零探头！）
  const nodeArms = Array.from({ length: nodes.length }, () => []);
  for (const ch of chains) {
    {
      const dx = ch.pts[1][0] - ch.pts[0][0], dz = ch.pts[1][1] - ch.pts[0][1];
      const l = Math.hypot(dx, dz) || 1;
      nodeArms[ch.startNode].push({ chain: ch, isStart: true, ux: dx / l, uz: dz / l, firstSegLen: l, theta: Math.atan2(dz, dx), hw: ch.hw });
    }
    {
      const n = ch.pts.length;
      const dx = ch.pts[n - 2][0] - ch.pts[n - 1][0], dz = ch.pts[n - 2][1] - ch.pts[n - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      nodeArms[ch.endNode].push({ chain: ch, isStart: false, ux: dx / l, uz: dz / l, firstSegLen: l, theta: Math.atan2(dz, dx), hw: ch.hw });
    }
  }

  // armA 进入楔区方向 nAx=(-uz, ux) 对应的 chain 侧：isStart -> +segN (StartPos), !isStart -> -segN (EndNeg)
  const setArmATrim = (arm, d) => {
    if (arm.isStart) arm.chain.curbStartPos = Math.max(arm.chain.curbStartPos, d);
    else arm.chain.curbEndNeg = Math.max(arm.chain.curbEndNeg, d);
  };
  // armB 进入楔区方向 nBx=(uz, -ux) 对应的 chain 侧：isStart -> -segN (StartNeg), !isStart -> +segN (EndPos)
  const setArmBTrim = (arm, d) => {
    if (arm.isStart) arm.chain.curbStartNeg = Math.max(arm.chain.curbStartNeg, d);
    else arm.chain.curbEndPos = Math.max(arm.chain.curbEndPos, d);
  };
  const setArmPaveTrim = (arm, d) => {
    const cap = arm.chain.totalLen * 0.44;
    const v = Math.min(cap, Math.max(0, d));
    if (arm.isStart) arm.chain.paveTrimStart = Math.max(arm.chain.paveTrimStart, v);
    else arm.chain.paveTrimEnd = Math.max(arm.chain.paveTrimEnd, v);
  };

  const fillets = [];
  const outerArcs = [];
  const hubPolys = [];

  for (let nid = 0; nid < nodes.length; nid++) {
    const arms = nodeArms[nid];
    if (arms.length < 2) continue;
    const node = nodes[nid];
    arms.sort((a, b) => a.theta - b.theta);
    const kCount = arms.length;
    const wedgeInfo = [];

    for (let i = 0; i < kCount; i++) {
      const armA = arms[i];
      const armB = arms[(i + 1) % kCount];
      let dTheta = armB.theta - armA.theta;
      if (dTheta <= 0) dTheta += Math.PI * 2;
      const nAx = -armA.uz, nAz = armA.ux;
      const nBx = armB.uz, nBz = -armB.ux;

      if (dTheta > Math.PI + 0.035) {
        // 凸侧外弯：顺滑圆弧收边，绝无突出圆耳！
        const angAOut = Math.atan2(nAz, nAx);
        const dAngOut = dTheta - Math.PI;
        outerArcs.push({ node, armA, armB, rA: armA.hw, rB: armB.hw, angA: angAOut, dAng: dAngOut });
        wedgeInfo.push({ kind: 'outer', angAOut, dAngOut, rA: armA.hw, rB: armB.hw });
        continue;
      }
      if (dTheta > Math.PI - 0.035) {
        // 严格平直贯通边（178°..182°）：0 退距、0 断点！
        wedgeInfo.push({ kind: 'straight' });
        continue;
      }

      const pAx = node.x + nAx * armA.hw, pAz = node.z + nAz * armA.hw;
      const pBx = node.x + nBx * armB.hw, pBz = node.z + nBz * armB.hw;
      const det = armA.ux * armB.uz - armA.uz * armB.ux;
      if (det < 0.03) {
        const sr = Math.min(armA.chain.totalLen * 0.42, (armA.hw + armB.hw) / Math.max(0.30, Math.sin(Math.max(0.15, dTheta))));
        setArmATrim(armA, sr);
        setArmBTrim(armB, Math.min(armB.chain.totalLen * 0.42, sr));
        setArmPaveTrim(armA, sr);
        setArmPaveTrim(armB, sr);
        wedgeInfo.push({ kind: 'acute' });
        continue;
      }
      const rx = pBx - pAx, rz = pBz - pAz;
      const sA = (rx * armB.uz - rz * armB.ux) / det;
      const sB = (rx * armA.uz - rz * armA.ux) / det;
      const vx = pAx + armA.ux * sA, vz = pAz + armA.uz * sA;
      setArmPaveTrim(armA, sA);
      setArmPaveTrim(armB, sB);

      const isMild = dTheta > 2.70;
      const wantR = isMild ? 12.0 : filletR;
      const cotHalf = 1.0 / Math.tan(dTheta * 0.5);
      const limA = Math.min(armA.chain.totalLen * 0.44, armA.chain.pts.length > 2 ? Math.max(0, armA.firstSegLen - 0.08) : armA.chain.totalLen * 0.44);
      const limB = Math.min(armB.chain.totalLen * 0.44, armB.chain.pts.length > 2 ? Math.max(0, armB.firstSegLen - 0.08) : armB.chain.totalLen * 0.44);
      const maxTan = Math.min(limA - Math.max(0, sA), limB - Math.max(0, sB));

      let filletObj = null;
      if (maxTan > 0.14) {
        const effR = Math.min(wantR, maxTan / Math.max(0.02, cotHalf));
        if (effR >= 0.18) {
          const tanDist = effR * cotHalf;
          const tA = sA + tanDist;
          const tB = sB + tanDist;
          if (tA > 0.02 && tB > 0.02) {
            const tAx = vx + armA.ux * tanDist, tAz = vz + armA.uz * tanDist;
            const tBx = vx + armB.ux * tanDist, tBz = vz + armB.uz * tanDist;
            const cx = tAx + nAx * effR, cz = tAz + nAz * effR;
            if (Math.abs(Math.hypot(tBx - cx, tBz - cz) - effR) <= 0.06) {
              const angA = Math.atan2(tAz - cz, tAx - cx);
              const dAng = -(Math.PI - dTheta);
              setArmATrim(armA, tA);
              setArmBTrim(armB, tB);
              filletObj = { node, vx, vz, cx, cz, R: effR, angA, dAng, armA, armB };
              fillets.push(filletObj);
            }
          }
        }
      }
      if (!filletObj) {
        setArmATrim(armA, Math.max(0, sA));
        setArmBTrim(armB, Math.max(0, sB));
      }
      wedgeInfo.push({ kind: 'concave', vx, vz, sA, sB });
    }

    // 收集该路口严格无重叠的中心多边形（连接各臂 paveTrim 截断角点与边缘交点 V_i！）
    const ring = [];
    for (let i = 0; i < kCount; i++) {
      const armA = arms[i];
      const armB = arms[(i + 1) % kCount];
      const pTrimA = armA.isStart ? armA.chain.paveTrimStart : armA.chain.paveTrimEnd;
      const pTrimB = armB.isStart ? armB.chain.paveTrimStart : armB.chain.paveTrimEnd;
      const nRightA = [armA.uz, -armA.ux];
      const nLeftA = [-armA.uz, armA.ux];
      const nRightB = [armB.uz, -armB.ux];
      const ptRA = [node.x + armA.ux * pTrimA + nRightA[0] * armA.hw, node.z + armA.uz * pTrimA + nRightA[1] * armA.hw];
      const ptLA = [node.x + armA.ux * pTrimA + nLeftA[0] * armA.hw, node.z + armA.uz * pTrimA + nLeftA[1] * armA.hw];
      const ptRB = [node.x + armB.ux * pTrimB + nRightB[0] * armB.hw, node.z + armB.uz * pTrimB + nRightB[1] * armB.hw];
      if (i === 0) ring.push(ptRA);
      ring.push(ptLA);
      const wi = wedgeInfo[i];
      if (wi.kind === 'concave') {
        ring.push([wi.vx, wi.vz]);
      } else if (wi.kind === 'outer') {
        const segs = Math.max(4, Math.ceil(wi.dAngOut / 0.28));
        for (let s = 1; s < segs; s++) {
          const f = s / segs;
          const a = wi.angAOut + wi.dAngOut * f;
          const r = wi.rA + (wi.rB - wi.rA) * f;
          ring.push([node.x + Math.cos(a) * r, node.z + Math.sin(a) * r]);
        }
      }
      if (i < kCount - 1) ring.push(ptRB);
    }
    hubPolys.push({ cx: node.x, cz: node.z, ring });
  }

  // 7) 构筑零重叠 2D 布尔铺装层（Tsinghua_FootwayNetwork）+ 0.00mm 相切花岗岩路缘层（Tsinghua_FootwayCurbs）
  const paveGeos = [];
  const curbGeos = [];

  for (const ch of chains) {
    // 7a) 裁剪至路口边缘交点的直/缓弯步径带（0 重叠、0 突出半圆头！）
    const pPts = _trimPolylineArc(ch.pts, ch.paveTrimStart, ch.paveTrimEnd);
    if (pPts.length >= 2) {
      const g = _buildFlatMiterBandGeo(pPts, ch.hw, yPave, uvScale);
      if (g) paveGeos.push(g);
    }
    // 7b) 双侧精准裁切至圆角切点 T_A/T_B 的 1.00m 等长花岗岩路缘石
    for (const side of [1, -1]) {
      const trimS = side > 0 ? ch.curbStartPos : ch.curbStartNeg;
      const trimE = side > 0 ? ch.curbEndPos : ch.curbEndNeg;
      const cPts = _trimPolylineArc(ch.pts, trimS, trimE);
      if (cPts.length < 2) continue;
      // side > 0 -> 沿 +segN (-uz, ux) 外侧草坪边 [hw, hw + curbW]
      // side < 0 -> 沿 -segN (uz, -ux) 外侧草坪边 [-(hw + curbW), -hw]
      const offL = side > 0 ? ch.hw : -(ch.hw + curbW);
      const offR = side > 0 ? (ch.hw + curbW) : -ch.hw;
      if (!isBlockedCurb) {
        const cg = buildMeteredGraniteCurbGeo(cPts, { closed: false, offL, offR, yBot: yBase, yTop: yCurbTop, stoneLenM: 1.0 });
        if (cg) curbGeos.push(cg);
      } else {
        // 仅在水体处干净断口（绝不用粗步长误切步径路口！）
        let run = [];
        const flush = () => {
          if (run.length >= 2) {
            const cg = buildMeteredGraniteCurbGeo(run, { closed: false, offL, offR, yBot: yBase, yTop: yCurbTop, stoneLenM: 1.0 });
            if (cg) curbGeos.push(cg);
          }
          run = [];
        };
        const offMid = side * (ch.hw + curbW * 0.5);
        for (let i = 0; i < cPts.length - 1; i++) {
          const [ax, az] = cPts[i], [bx, bz] = cPts[i + 1];
          const sl = Math.hypot(bx - ax, bz - az);
          if (sl < 0.04) continue;
          const nx = -(bz - az) / sl, nz = (bx - ax) / sl;
          const steps = Math.max(1, Math.ceil(sl / 2.0));
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps, t1 = (s + 1) / steps, tm = (t0 + t1) * 0.5;
            const mx = ax + (bx - ax) * tm + nx * offMid;
            const mz = az + (bz - az) * tm + nz * offMid;
            if (isBlockedCurb(mx, mz)) {
              flush();
            } else {
              const q0 = [ax + (bx - ax) * t0, az + (bz - az) * t0];
              const q1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
              if (!run.length) run.push(q0);
              run.push(q1);
            }
          }
        }
        flush();
      }
    }
  }

  // 7c) 中心路口无重叠填充多边形
  for (const hp of hubPolys) {
    const g = _buildFlatFanPolyGeo(hp.cx, hp.cz, hp.ring, yPave, uvScale);
    if (g) paveGeos.push(g);
  }

  // 7d) 凹侧 R=0.72m 步行圆角：铺装凹角扇片 + 8 段 1.00m 等长圆弧花岗岩路缘石（0.00mm 相切焊接！）
  for (const f of fillets) {
    const segs = 8;
    const arcPts = [];
    for (let i = 0; i <= segs; i++) {
      const a = f.angA + f.dAng * (i / segs);
      arcPts.push([f.cx + Math.cos(a) * f.R, f.cz + Math.sin(a) * f.R]);
    }
    // 凹角铺装扇片（以交点 V 为扇心，无缝填满两直步径外边与 R 圆弧之间！）
    const spPos = [];
    const spNorm = [];
    const spUv = [];
    for (let i = 0; i < segs; i++) {
      const a = arcPts[i], b = arcPts[i + 1];
      const cy = (a[1] - f.vz) * (b[0] - f.vx) - (a[0] - f.vx) * (b[1] - f.vz);
      if (cy >= 0) {
        spPos.push(f.vx, yPave, f.vz, a[0], yPave, a[1], b[0], yPave, b[1]);
        spUv.push(f.vx * uvScale, f.vz * uvScale, a[0] * uvScale, a[1] * uvScale, b[0] * uvScale, b[1] * uvScale);
      } else {
        spPos.push(f.vx, yPave, f.vz, b[0], yPave, b[1], a[0], yPave, a[1]);
        spUv.push(f.vx * uvScale, f.vz * uvScale, b[0] * uvScale, b[1] * uvScale, a[0] * uvScale, a[1] * uvScale);
      }
      spNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
    spGeo.setAttribute('normal', new THREE.Float32BufferAttribute(spNorm, 3));
    spGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
    paveGeos.push(spGeo);

    // 圆弧花岗岩路缘石（f.dAng < 0 顺时针沿草坪外缘走，其左侧法向 -segN 指向圆心/草坪内部！）
    // 验证：arcPts 从 angA 按 dAng < 0 步进，切向 u = (sin a, -cos a)，segN = (-uz, ux) = (+cos a, +sin a) 朝外（铺装侧）！
    // 因此草坪侧（朝向圆心 f.cx, f.cz）严格在 [-curbW, 0]！
    const midA = f.angA + f.dAng * 0.5;
    const mx = f.cx + Math.cos(midA) * (f.R - curbW * 0.5);
    const mz = f.cz + Math.sin(midA) * (f.R - curbW * 0.5);
    if (!isBlockedCurb || !isBlockedCurb(mx, mz)) {
      const cg = buildMeteredGraniteCurbGeo(arcPts, {
        closed: false,
        offL: -curbW,
        offR: 0,
        yBot: yBase,
        yTop: yCurbTop,
        stoneLenM: 1.0,
      });
      if (cg) curbGeos.push(cg);
    }
  }

  // 7e) 凸侧外弯圆弧花岗岩路缘石（无缝闭合 L 型外拐角）
  for (const oa of outerArcs) {
    const segs = Math.max(6, Math.ceil(oa.dAng / 0.22));
    const arcPts = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const a = oa.angA + oa.dAng * f;
      const r = oa.rA + (oa.rB - oa.rA) * f;
      arcPts.push([oa.node.x + Math.cos(a) * r, oa.node.z + Math.sin(a) * r]);
    }
    // dAng > 0，切向 u = (-sin a, cos a)，segN = (-uz, ux) = (-cos a, -sin a) 朝圆心（铺装侧）；外侧草坪在 [-curbW, 0]！
    const midA = oa.angA + oa.dAng * 0.5;
    const rMid = (oa.rA + oa.rB) * 0.5 + curbW * 0.5;
    if (!isBlockedCurb || !isBlockedCurb(oa.node.x + Math.cos(midA) * rMid, oa.node.z + Math.sin(midA) * rMid)) {
      const cg = buildMeteredGraniteCurbGeo(arcPts, {
        closed: false,
        offL: -curbW,
        offR: 0,
        yBot: yBase,
        yTop: yCurbTop,
        stoneLenM: 1.0,
      });
      if (cg) curbGeos.push(cg);
    }
  }

  const mergedPave = _mergeStaticLocal(paveGeos);
  if (mergedPave) {
    const pm = new THREE.Mesh(mergedPave, paveMat);
    pm.name = paveName;
    pm.receiveShadow = true;
    parent.add(pm);
  }
  const mergedCurb = _mergeStaticLocal(curbGeos);
  if (mergedCurb) {
    const cm = new THREE.Mesh(mergedCurb, curbMat || getSharedGraniteCurbMat());
    cm.name = curbName;
    cm.receiveShadow = true;
    parent.add(cm);
  }
  return {
    paveMesh: Boolean(mergedPave),
    curbMesh: Boolean(mergedCurb),
    chains: chains.length,
    fillets: fillets.length,
    outerArcs: outerArcs.length,
    prunedStubs,
  };
}
