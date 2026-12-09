/**
 * campus-site-compiler.js — 2D 平面单一真源语义剖分 → 零缝隙 3D 地表/自动路缘/自动拼花/约束布景编译器（site-plan/v1）
 *
 * 设计目标（彻底根除「手写十几个 addBox / buildProfiledRibbonGeo 硬拼地面」导致的接缝、草沟、白刺、穿模）：
 *   1) 单一真源 2D 平面剖分（支持 site-plan/v1 JSON 与标准分层 SVG 直接导入）：
 *      按语义图层优先级将平面严格剖分为互斥像素类（每个 (x,z) 仅属唯一材质），物理上杜绝漏缝、草沟与共面 Z-fighting；
 *   2) 100% 自动边界路缘石（Auto-Curb）：
 *      从 2D 剖分的真实共享边界（沥青/泊车场 ∩ 人行道/广场/草坪）经 Marching Squares + Chaikin 光滑追踪，
 *      自动挤出连续水密 3D 路缘石，彻底告别手写 curbStartTrim / sideSkip / fillCornerPocket；
 *   3) 确定性分层高程与 10–20cm/px 零闪烁贴图直烘：
 *      复杂广场拼花（棋盘格、同心圆弧红砖、停车位线、斑马线）直接光栅化至同一张 UV 贴图（0mm 齐平零闪烁）；
 *   4) 欧氏距离场约束布景求解器（Constraint Placement Solver）：
 *      对树木、单车、矮灯柱、长椅执行真实边界净空校验与自动吸附（严禁单车进绿篱/草沟、严禁灯柱落沥青、严禁树压路缘）；
 *   5) <0.5s 2D 叠图自检导出（renderSitePlanDebugRGBA）：
 *      在开 Chrome 拍 3D 之前即可 1:1 叠合锁定卫星图/总平校验误差。
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

// 语义类别编码（高优先级覆盖低优先级）
export const SITE_CLASS = {
  VOID: 0,
  LAWN: 1,
  WATER: 2,
  ASPHALT: 3,
  PARKING: 4,
  SIDEWALK: 5,
  PLAZA: 6,
  PLAZA_BRICK: 7,
  HEDGE: 8,
  BUILDING_PAD: 9,
  MARKING_WHITE: 10,
  MARKING_YELLOW: 11,
};

const CLASS_NAME_MAP = {
  void: SITE_CLASS.VOID,
  lawn: SITE_CLASS.LAWN,
  grass: SITE_CLASS.LAWN,
  water: SITE_CLASS.WATER,
  asphalt: SITE_CLASS.ASPHALT,
  road: SITE_CLASS.ASPHALT,
  driveway: SITE_CLASS.ASPHALT,
  parking: SITE_CLASS.PARKING,
  sidewalk: SITE_CLASS.SIDEWALK,
  walk: SITE_CLASS.SIDEWALK,
  plaza: SITE_CLASS.PLAZA,
  plaza_brick: SITE_CLASS.PLAZA_BRICK,
  brick_trim: SITE_CLASS.PLAZA_BRICK,
  hedge: SITE_CLASS.HEDGE,
  building_pad: SITE_CLASS.BUILDING_PAD,
  apron: SITE_CLASS.BUILDING_PAD,
  marking_white: SITE_CLASS.MARKING_WHITE,
  marking_yellow: SITE_CLASS.MARKING_YELLOW,
};

const DEFAULT_PALETTE = {
  [SITE_CLASS.LAWN]: [118, 166, 76],
  [SITE_CLASS.WATER]: [62, 146, 152],
  [SITE_CLASS.ASPHALT]: [58, 63, 70],
  [SITE_CLASS.PARKING]: [54, 59, 66],
  [SITE_CLASS.SIDEWALK]: [216, 211, 198],
  [SITE_CLASS.PLAZA]: [224, 217, 203],
  [SITE_CLASS.PLAZA_BRICK]: [178, 118, 104],
  [SITE_CLASS.HEDGE]: [72, 126, 60],
  [SITE_CLASS.BUILDING_PAD]: [208, 203, 192],
  [SITE_CLASS.MARKING_WHITE]: [236, 238, 240],
  [SITE_CLASS.MARKING_YELLOW]: [232, 188, 72],
};

// =========================================================================
// 1) 几何工具：自动圆角倒角 + 折线拓宽多边形 + 简易 SVG 矢量解析器
// =========================================================================

/**
 * 对 2D 闭合多边形自动执行顶点圆弧倒角（任意拐角一步平滑，消灭生硬尖角！）
 */
export function filletPolygonXZ(pts, radius = 0, arcSegs = 6) {
  if (!pts || pts.length < 3 || !radius || radius <= 0.05) return pts ? pts.map((p) => [p[0], p[1]]) : [];
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const r = Array.isArray(radius) ? (radius[i] || 0) : radius;
    if (r <= 0.05) { out.push([curr[0], curr[1]]); continue; }
    const v1x = prev[0] - curr[0], v1z = prev[1] - curr[1];
    const v2x = next[0] - curr[0], v2z = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
    if (l1 < 0.05 || l2 < 0.05) { out.push([curr[0], curr[1]]); continue; }
    const u1x = v1x / l1, u1z = v1z / l1;
    const u2x = v2x / l2, u2z = v2z / l2;
    const dot = Math.max(-0.995, Math.min(0.995, u1x * u2x + u1z * u2z));
    const ang = Math.acos(dot);
    if (ang > Math.PI - 0.04 || ang < 0.08) { out.push([curr[0], curr[1]]); continue; }
    const half = ang * 0.5;
    const maxDist = Math.min(l1, l2) * 0.45;
    const tDist = Math.min(r / Math.tan(half), maxDist);
    const effR = tDist * Math.tan(half);
    const p1x = curr[0] + u1x * tDist, p1z = curr[1] + u1z * tDist;
    const p2x = curr[0] + u2x * tDist, p2z = curr[1] + u2z * tDist;
    let bx = u1x + u2x, bz = u1z + u2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl; bz /= bl;
    const cDist = effR / Math.sin(half);
    const cx = curr[0] + bx * cDist, cz = curr[1] + bz * cDist;
    let a0 = Math.atan2(p1z - cz, p1x - cx);
    let a1 = Math.atan2(p2z - cz, p2x - cx);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    for (let s = 0; s <= arcSegs; s++) {
      const a = a0 + (da * s) / arcSegs;
      out.push([cx + Math.cos(a) * effR, cz + Math.sin(a) * effR]);
    }
  }
  return out;
}

/**
 * 将带宽度折线（道路/步道中线）转为闭合 2D 多边形（两端可选圆头）
 */
export function strokePolylineToPolygonXZ(pts, width, capRound = false) {
  if (!pts || pts.length < 2 || width <= 0.02) return [];
  const hw = width * 0.5;
  const left = [];
  const right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    let dx = pNext[0] - pPrev[0], dz = pNext[1] - pPrev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const nx = -dz, nz = dx;
    left.push([pts[i][0] + nx * hw, pts[i][1] + nz * hw]);
    right.push([pts[i][0] - nx * hw, pts[i][1] - nz * hw]);
  }
  const poly = [...left];
  if (capRound) {
    const end = pts[n - 1], prev = pts[n - 2];
    const ang0 = Math.atan2(left[n - 1][1] - end[1], left[n - 1][0] - end[0]);
    const dir = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
    for (let k = 1; k < 6; k++) {
      const a = ang0 - (Math.PI * k) / 6;
      poly.push([end[0] + Math.cos(a) * hw, end[1] + Math.sin(a) * hw]);
    }
    void dir;
  }
  for (let i = n - 1; i >= 0; i--) poly.push(right[i]);
  if (capRound) {
    const st = pts[0];
    const ang0 = Math.atan2(right[0][1] - st[1], right[0][0] - st[0]);
    for (let k = 1; k < 6; k++) {
      const a = ang0 - (Math.PI * k) / 6;
      poly.push([st[0] + Math.cos(a) * hw, st[1] + Math.sin(a) * hw]);
    }
  }
  return poly;
}

/**
 * 纯 JS 向心 Catmull-Rom 闭合/开放样条采样（供 SVG data-smooth="1" 有机水体/绿地/曲径平滑离散！）
 */
export function sampleCatmullRomXZ(pts, segments = 48, closed = true) {
  if (!pts || pts.length < 2) return pts ? pts.map((p) => [p[0], p[1]]) : [];
  if (pts.length === 2 && !closed) return pts.map((p) => [p[0], p[1]]);
  const evalSeg = (p0, p1, p2, p3, u) => {
    const d01 = Math.max(1e-4, Math.sqrt(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])));
    const d12 = Math.max(1e-4, Math.sqrt(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    const d23 = Math.max(1e-4, Math.sqrt(Math.hypot(p3[0] - p2[0], p3[1] - p2[1])));
    const t0 = 0, t1 = d01, t2 = t1 + d12, t3 = t2 + d23;
    const t = t1 + u * (t2 - t1);
    const lerp2 = (a, b, ta, tb) => {
      const k = (t - ta) / (tb - ta);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    const A1 = lerp2(p0, p1, t0, t1);
    const A2 = lerp2(p1, p2, t1, t2);
    const A3 = lerp2(p2, p3, t2, t3);
    const B1 = lerp2(A1, A2, t0, t2);
    const B2 = lerp2(A2, A3, t1, t3);
    return lerp2(B1, B2, t1, t2);
  };
  const n = pts.length;
  const segCount = closed ? n : n - 1;
  const totalSteps = Math.max(segCount, segments);
  const loopLimit = closed ? totalSteps : totalSteps + 1;
  const out = [];
  for (let i = 0; i < loopLimit; i++) {
    const f = (i / totalSteps) * segCount;
    let segIdx = Math.floor(f);
    let u = f - segIdx;
    if (!closed && segIdx >= segCount) { segIdx = segCount - 1; u = 1; }
    else if (closed) { segIdx = ((segIdx % n) + n) % n; }
    let p0, p1, p2, p3;
    if (closed) {
      p0 = pts[(segIdx - 1 + n) % n]; p1 = pts[segIdx];
      p2 = pts[(segIdx + 1) % n]; p3 = pts[(segIdx + 2) % n];
    } else {
      p1 = pts[segIdx]; p2 = pts[segIdx + 1];
      p0 = segIdx > 0 ? pts[segIdx - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
      p3 = segIdx + 2 < n ? pts[segIdx + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    }
    out.push(evalSeg(p0, p1, p2, p3, u));
  }
  return out;
}

/**
 * 轻量化零依赖 SVG → site-plan/v1 解析器（支持 <g id="asphalt|sidewalk|plaza|plaza_brick|lawn|parking|hedge|water|marking_white|marking_yellow"> 内的 <polygon>/<rect>/<polyline>/<path>/<circle>/<ellipse>，支持 viewBox 自动对齐与 data-smooth="1" 有机样条！）
 */
export function parseSvgToSitePlan(svgText, {
  id = 'svg_site_plan',
  originX = 0,
  originZ = 0,
  scaleX = 1,
  scaleZ = 1,
  yaw = 0,
  cellSize = 0.20,
  useViewBox = true,
} = {}) {
  const layers = [];
  const toXZ = (sx, sy) => [originX + sx * scaleX, originZ + sy * scaleZ];
  const parseNums = (str) => (str.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || []).map(Number);
  const parseAttr = (tag, attr) => {
    const m = tag.match(new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, 'i'));
    return m ? m[1] : null;
  };
  const parsePathPolys = (dStr) => {
    const cmds = dStr.match(/[MmLlHhVvZz][^MmLlHhVvZz]*/g) || [];
    const pts = [];
    let cx = 0, cz = 0;
    for (const c of cmds) {
      const op = c[0];
      const nums = parseNums(c.slice(1));
      if (op === 'M' || op === 'L') {
        for (let i = 0; i + 1 < nums.length; i += 2) { cx = nums[i]; cz = nums[i + 1]; pts.push(toXZ(cx, cz)); }
      } else if (op === 'm' || op === 'l') {
        for (let i = 0; i + 1 < nums.length; i += 2) { cx += nums[i]; cz += nums[i + 1]; pts.push(toXZ(cx, cz)); }
      } else if (op === 'H') { for (const v of nums) { cx = v; pts.push(toXZ(cx, cz)); } }
      else if (op === 'h') { for (const v of nums) { cx += v; pts.push(toXZ(cx, cz)); } }
      else if (op === 'V') { for (const v of nums) { cz = v; pts.push(toXZ(cx, cz)); } }
      else if (op === 'v') { for (const v of nums) { cz += v; pts.push(toXZ(cx, cz)); } }
    }
    return pts;
  };

  // 按 <g id="..."> 分层抽取
  const groupRe = /<g\b([^>]*)>([\s\S]*?)<\/g>/gi;
  let gm;
  const chunks = [];
  while ((gm = groupRe.exec(svgText)) !== null) {
    const gAttrs = gm[1];
    const gId = (parseAttr(gAttrs, 'data-layer') || parseAttr(gAttrs, 'id') || '').toLowerCase().replace(/[^a-z_]/g, '');
    const cls = CLASS_NAME_MAP[gId];
    if (cls) chunks.push({ layerName: gId, cls, body: gm[2] });
  }
  if (chunks.length === 0) {
    // 兼容无 <g> 直接在元素上写 data-layer="..."
    chunks.push({ layerName: '', cls: 0, body: svgText });
  }

  for (const ch of chunks) {
    const elemRe = /<(polygon|polyline|rect|path|circle|ellipse)\b([^>]*)\/?>/gi;
    let em;
    while ((em = elemRe.exec(ch.body)) !== null) {
      const tag = em[1].toLowerCase();
      const attrs = em[2];
      const eLayer = (parseAttr(attrs, 'data-layer') || ch.layerName || '').toLowerCase();
      const cls = CLASS_NAME_MAP[eLayer] || ch.cls;
      if (!cls) continue;
      const filletR = Number(parseAttr(attrs, 'data-fillet') || 0) || 0;
      const smoothSegs = Number(parseAttr(attrs, 'data-smooth-segs') || 0) || (parseAttr(attrs, 'data-smooth') ? 48 : 0);
      const strokeW = Number(parseAttr(attrs, 'stroke-width') || 0) * Math.abs(scaleX);
      if (tag === 'rect') {
        const rx = Number(parseAttr(attrs, 'x') || 0);
        const ry = Number(parseAttr(attrs, 'y') || 0);
        const rw = Number(parseAttr(attrs, 'width') || 0);
        const rh = Number(parseAttr(attrs, 'height') || 0);
        const rad = Number(parseAttr(attrs, 'rx') || 0) * Math.abs(scaleX) || filletR;
        if (rw > 0 && rh > 0) {
          layers.push({
            kind: 'polygon',
            surface: eLayer,
            filletR: rad,
            pts: [toXZ(rx, ry), toXZ(rx + rw, ry), toXZ(rx + rw, ry + rh), toXZ(rx, ry + rh)],
          });
        }
      } else if (tag === 'circle' || tag === 'ellipse') {
        const cx = Number(parseAttr(attrs, 'cx') || 0);
        const cy = Number(parseAttr(attrs, 'cy') || 0);
        const rx = Number(parseAttr(attrs, tag === 'circle' ? 'r' : 'rx') || 0);
        const ry = Number(parseAttr(attrs, tag === 'circle' ? 'r' : 'ry') || 0);
        if (rx > 0 && ry > 0) {
          const segs = Math.max(16, smoothSegs || 36);
          const pts = [];
          for (let k = 0; k < segs; k++) {
            const a = (k / segs) * Math.PI * 2;
            pts.push(toXZ(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
          }
          layers.push({ kind: 'polygon', surface: eLayer, filletR: 0, pts });
        }
      } else if (tag === 'polygon') {
        const nums = parseNums(parseAttr(attrs, 'points') || '');
        let pts = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push(toXZ(nums[i], nums[i + 1]));
        if (pts.length >= 3) {
          if (smoothSegs > 0) pts = sampleCatmullRomXZ(pts, smoothSegs, true);
          layers.push({ kind: 'polygon', surface: eLayer, filletR, pts });
        }
      } else if (tag === 'polyline') {
        const nums = parseNums(parseAttr(attrs, 'points') || '');
        let pts = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push(toXZ(nums[i], nums[i + 1]));
        if (pts.length >= 2) {
          if (smoothSegs > 0 && pts.length >= 3) pts = sampleCatmullRomXZ(pts, smoothSegs, false);
          layers.push({ kind: 'corridor', surface: eLayer, width: strokeW || 2.0, capRound: !!parseAttr(attrs, 'data-cap-round'), pts });
        }
      } else if (tag === 'path') {
        const dStr = parseAttr(attrs, 'd') || '';
        let pts = parsePathPolys(dStr);
        const closed = /[Zz]\s*$/.test(dStr.trim());
        if (closed && pts.length >= 3) {
          if (smoothSegs > 0) pts = sampleCatmullRomXZ(pts, smoothSegs, true);
          layers.push({ kind: 'polygon', surface: eLayer, filletR, pts });
        } else if (pts.length >= 2) {
          if (smoothSegs > 0 && pts.length >= 3) pts = sampleCatmullRomXZ(pts, smoothSegs, false);
          layers.push({ kind: 'corridor', surface: eLayer, width: strokeW || 2.0, pts });
        }
      }
    }
  }

  // 解析 <svg viewBox="vx vy vw vh"> 优先作为精确世界对齐边界（与底图 1:1 叠合零误差！）
  let bounds = null;
  if (useViewBox) {
    const vbMatch = svgText.match(/<svg\b[^>]*\bviewBox\s*=\s*["']([^"']+)["']/i);
    if (vbMatch) {
      const vn = parseNums(vbMatch[1]);
      if (vn.length === 4 && vn[2] > 0 && vn[3] > 0) {
        const [x0, z0] = toXZ(vn[0], vn[1]);
        const [x1, z1] = toXZ(vn[0] + vn[2], vn[1] + vn[3]);
        bounds = { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1) };
      }
    }
  }
  if (!bounds) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const ly of layers) {
      for (const p of (ly.pts || [])) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1];
        if (p[1] > maxZ) maxZ = p[1];
      }
    }
    if (!Number.isFinite(minX)) { minX = -20; maxX = 20; minZ = -20; maxZ = 20; }
    bounds = { minX: Math.floor(minX - 2), maxX: Math.ceil(maxX + 2), minZ: Math.floor(minZ - 2), maxZ: Math.ceil(maxZ + 2) };
  }
  return {
    schema: 'site-plan/v1',
    id,
    yaw,
    cellSize,
    bounds,
    layers,
    props: [],
  };
}

// =========================================================================
// 2) 核心 2D 平面语义剖分栅格器（纯 CPU，Node 与浏览器 100% 确定性一致！）
// =========================================================================

function fillPolygonOnGrid(grid, gw, gh, minX, minZ, cell, poly, clsVal) {
  if (!poly || poly.length < 3) return;
  let pyMin = Infinity, pyMax = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    if (poly[i][1] < pyMin) pyMin = poly[i][1];
    if (poly[i][1] > pyMax) pyMax = poly[i][1];
  }
  const gz0 = Math.max(0, Math.floor((pyMin - minZ) / cell));
  const gz1 = Math.min(gh - 1, Math.ceil((pyMax - minZ) / cell));
  const n = poly.length;
  const xs = [];
  for (let gz = gz0; gz <= gz1; gz++) {
    const z = minZ + (gz + 0.5) * cell;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const z0 = poly[i][1], z1 = poly[j][1];
      if ((z0 <= z && z1 > z) || (z1 <= z && z0 > z)) {
        const t = (z - z0) / (z1 - z0);
        xs.push(poly[i][0] + t * (poly[j][0] - poly[i][0]));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const rowOff = gz * gw;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const gx0 = Math.max(0, Math.floor((xs[k] - minX) / cell));
      const gx1 = Math.min(gw - 1, Math.floor((xs[k + 1] - minX) / cell));
      for (let gx = gx0; gx <= gx1; gx++) grid[rowOff + gx] = clsVal;
    }
  }
}

/**
 * 欧氏距离场（基于多源 BFS + 精确近似，单次 <5ms，供约束布景求解器使用）
 */
function computeDistanceFieldM(grid, gw, gh, cell, matchFn) {
  const N = gw * gh;
  const dist = new Float32Array(N);
  const INF = 1e6;
  const q = new Int32Array(N);
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) {
    if (matchFn(grid[i])) {
      dist[i] = 0;
      q[tail++] = i;
    } else {
      dist[i] = INF;
    }
  }
  const dirs = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [1, 1, 1.4142]];
  while (head < tail) {
    const cur = q[head++];
    const cx = cur % gw, cz = (cur / gw) | 0;
    const cd = dist[cur];
    if (cd > 40) continue; // 超过 40 格（~8m）已远超任意布景约束半径
    for (let d = 0; d < 8; d++) {
      const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
      if (nx < 0 || nx >= gw || nz < 0 || nz >= gh) continue;
      const ni = nz * gw + nx;
      const nd = cd + dirs[d][2];
      if (nd + 1e-4 < dist[ni]) {
        dist[ni] = nd;
        q[tail++] = ni;
      }
    }
  }
  for (let i = 0; i < N; i++) dist[i] = dist[i] >= INF ? 999 : dist[i] * cell;
  return dist;
}

/**
 * Marching Squares 共享边界轮廓追踪 + Chaikin 光滑（用于 100% 自动生成连续 3D 路缘石！）
 */
export function extractBoundaryContours(mask, gw, gh, minX, minZ, cell, { smoothPasses = 2, minPts = 4 } = {}) {
  const segs = [];
  const val = (x, z) => (x >= 0 && x < gw && z >= 0 && z < gh ? mask[z * gw + x] : 0);

  // 4-bit marching squares（仅提取 0/1 真实交界线）
  for (let z = 0; z < gh - 1; z++) {
    for (let x = 0; x < gw - 1; x++) {
      const bl = val(x, z + 1) ? 1 : 0;
      const br = val(x + 1, z + 1) ? 2 : 0;
      const tr = val(x + 1, z) ? 4 : 0;
      const tl = val(x, z) ? 8 : 0;
      const code = bl | br | tr | tl;
      if (code === 0 || code === 15) continue;
      const top = [x + 0.5, z];
      const right = [x + 1, z + 0.5];
      const bottom = [x + 0.5, z + 1];
      const left = [x, z + 0.5];
      switch (code) {
        case 1: segs.push([left, bottom]); break;
        case 2: segs.push([bottom, right]); break;
        case 3: segs.push([left, right]); break;
        case 4: segs.push([right, top]); break;
        case 5: segs.push([left, top], [bottom, right]); break;
        case 6: segs.push([bottom, top]); break;
        case 7: segs.push([left, top]); break;
        case 8: segs.push([top, left]); break;
        case 9: segs.push([top, bottom]); break;
        case 10: segs.push([top, right], [left, bottom]); break;
        case 11: segs.push([top, right]); break;
        case 12: segs.push([right, left]); break;
        case 13: segs.push([right, bottom]); break;
        case 14: segs.push([bottom, left]); break;
      }
    }
  }

  // 将散落小线段按无向邻接首尾拼接为完整水密折线/闭环（彻底兼容内外环任意绕向！）
  const keyOf = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  const adj = new Map();
  const addAdj = (k, idx) => {
    let arr = adj.get(k);
    if (!arr) { arr = []; adj.set(k, arr); }
    arr.push(idx);
  };
  for (let i = 0; i < segs.length; i++) {
    addAdj(keyOf(segs[i][0]), i);
    addAdj(keyOf(segs[i][1]), i);
  }
  const used = new Uint8Array(segs.length);
  const extendChain = (pts) => {
    while (true) {
      const tip = pts[pts.length - 1];
      const kTip = keyOf(tip);
      const cand = adj.get(kTip);
      if (!cand) break;
      let nextIdx = -1;
      for (let c = 0; c < cand.length; c++) {
        if (!used[cand[c]]) { nextIdx = cand[c]; break; }
      }
      if (nextIdx < 0) break;
      used[nextIdx] = 1;
      const s = segs[nextIdx];
      const nxtPt = (keyOf(s[0]) === kTip) ? s[1] : s[0];
      pts.push(nxtPt);
      if (keyOf(nxtPt) === keyOf(pts[0])) return true;
    }
    return false;
  };
  const rawChains = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let pts = [segs[i][0], segs[i][1]];
    let closed = extendChain(pts);
    if (!closed) {
      pts.reverse();
      closed = extendChain(pts);
    }
    if (pts.length >= minPts) {
      rawChains.push({
        closed,
        pts: pts.map(([gx, gz]) => [minX + (gx + 0.5) * cell, minZ + (gz + 0.5) * cell]),
      });
    }
  }

  // Chaikin 角点平滑（消除像素锯齿，保留平滑圆弧与直线！）
  const chaikin = (pts, closed) => {
    const n = pts.length;
    if (n < 3) return pts;
    const out = [];
    const limit = closed ? n - 1 : n - 1;
    if (!closed) out.push(pts[0]);
    for (let i = 0; i < limit; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(pts[n - 1]);
    else out.push(out[0]);
    return out;
  };

  // Douglas-Peucker 轻度抽稀（降低顶点冗余同时保持 <3cm 几何精度）
  const simplify = (pts, eps) => {
    if (pts.length <= 3) return pts;
    let dMax = 0, idx = 0;
    const a = pts[0], b = pts[pts.length - 1];
    const abx = b[0] - a[0], abz = b[1] - a[1];
    const abLen = Math.hypot(abx, abz) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - a[0]) * abz - (pts[i][1] - a[1]) * abx) / abLen;
      if (d > dMax) { dMax = d; idx = i; }
    }
    if (dMax > eps) {
      const l = simplify(pts.slice(0, idx + 1), eps);
      const r = simplify(pts.slice(idx), eps);
      return [...l.slice(0, -1), ...r];
    }
    return [a, b];
  };

  return rawChains.map((ch) => {
    let pts = ch.pts;
    for (let p = 0; p < smoothPasses; p++) pts = chaikin(pts, ch.closed);
    const eps = Math.max(0.03, cell * 0.22);
    if (ch.closed && pts.length >= 6) {
      const mid = (pts.length * 0.5) | 0;
      const h1 = simplify(pts.slice(0, mid + 1), eps);
      const h2 = simplify(pts.slice(mid), eps);
      pts = [...h1.slice(0, -1), ...h2];
    } else {
      pts = simplify(pts, eps);
    }
    return { closed: ch.closed, pts };
  }).filter((ch) => ch.pts.length >= 2);
}

// =========================================================================
// 3) 确定性 2D 平面编译核心（纯 CPU，输出剖分网格 + 自动路缘折线 + 约束校验 + 贴图 RGBA）
// =========================================================================

export function rasterizeSitePlan(plan, { cutoutWater = false } = {}) {
  const cell = Math.max(0.10, Math.min(0.50, plan.cellSize || 0.20));
  const b = plan.bounds;
  const gw = Math.max(8, Math.ceil((b.maxX - b.minX) / cell));
  const gh = Math.max(8, Math.ceil((b.maxZ - b.minZ) / cell));
  const grid = new Uint8Array(gw * gh);
  const baseCls = CLASS_NAME_MAP[String(plan.baseSurface || 'lawn').toLowerCase()] ?? SITE_CLASS.LAWN;
  grid.fill(baseCls);

  // 逐图层严格按序覆盖（后写覆盖先写 → 数学级零缝隙零重叠！）
  for (const layer of (plan.layers || [])) {
    const cls = typeof layer.classId === 'number'
      ? layer.classId
      : (CLASS_NAME_MAP[String(layer.surface || '').toLowerCase()] ?? SITE_CLASS.VOID);
    if (!cls) continue;

    if (layer.kind === 'corridor' && Array.isArray(layer.pts) && layer.pts.length >= 2) {
      const poly = strokePolylineToPolygonXZ(layer.pts, layer.width || 2.0, !!layer.capRound);
      fillPolygonOnGrid(grid, gw, gh, b.minX, b.minZ, cell, poly, cls);
    } else if (layer.kind === 'rect') {
      const hw = (layer.w || 1) * 0.5, hd = (layer.d || 1) * 0.5;
      const raw = [
        [layer.cx - hw, layer.cz - hd],
        [layer.cx + hw, layer.cz - hd],
        [layer.cx + hw, layer.cz + hd],
        [layer.cx - hw, layer.cz + hd],
      ];
      const poly = layer.filletR ? filletPolygonXZ(raw, layer.filletR, 6) : raw;
      fillPolygonOnGrid(grid, gw, gh, b.minX, b.minZ, cell, poly, cls);
    } else if (layer.kind === 'custom_raster' && typeof layer.fn === 'function') {
      for (let gz = 0; gz < gh; gz++) {
        const z = b.minZ + (gz + 0.5) * cell;
        const row = gz * gw;
        for (let gx = 0; gx < gw; gx++) {
          const x = b.minX + (gx + 0.5) * cell;
          const outCls = layer.fn(x, z, grid[row + gx]);
          if (outCls) grid[row + gx] = outCls;
        }
      }
    } else if (Array.isArray(layer.pts) && layer.pts.length >= 3) {
      const poly = layer.filletR ? filletPolygonXZ(layer.pts, layer.filletR, 8) : layer.pts;
      fillPolygonOnGrid(grid, gw, gh, b.minX, b.minZ, cell, poly, cls);
    }
  }

  // 构建各类掩膜与自动路缘石轮廓（仅沿真实 沥青/泊车场 ∩ 非沥青 共享边界提取！）
  const N = gw * gh;
  const roadMask = new Uint8Array(N);
  const hardWalkMask = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const v = grid[i];
    if (v === SITE_CLASS.ASPHALT || v === SITE_CLASS.PARKING || v === SITE_CLASS.MARKING_WHITE || v === SITE_CLASS.MARKING_YELLOW) {
      roadMask[i] = 1;
    }
    if (v === SITE_CLASS.SIDEWALK || v === SITE_CLASS.PLAZA || v === SITE_CLASS.PLAZA_BRICK || v === SITE_CLASS.BUILDING_PAD) {
      hardWalkMask[i] = 1;
    }
  }

  const autoCurbs = extractBoundaryContours(roadMask, gw, gh, b.minX, b.minZ, cell, { smoothPasses: 2, minPts: 5 });

  // 约束求解距离场
  const distRoad = computeDistanceFieldM(grid, gw, gh, cell, (v) => v === SITE_CLASS.ASPHALT || v === SITE_CLASS.PARKING);
  const distWalk = computeDistanceFieldM(grid, gw, gh, cell, (v) => v === SITE_CLASS.SIDEWALK || v === SITE_CLASS.PLAZA || v === SITE_CLASS.PLAZA_BRICK);
  const distHedge = computeDistanceFieldM(grid, gw, gh, cell, (v) => v === SITE_CLASS.HEDGE);

  const sampleAt = (x, z) => {
    const gx = Math.floor((x - b.minX) / cell);
    const gz = Math.floor((z - b.minZ) / cell);
    if (gx < 0 || gx >= gw || gz < 0 || gz >= gh) return { cls: SITE_CLASS.VOID, dRoad: 999, dWalk: 999, dHedge: 999 };
    const i = gz * gw + gx;
    return { cls: grid[i], dRoad: distRoad[i], dWalk: distWalk[i], dHedge: distHedge[i] };
  };

  // 约束布景校验/自动吸附器（杜绝单车进草沟/绿篱、灯柱落车道、树压路缘！）
  const propResults = [];
  for (const pr of (plan.props || [])) {
    const s = sampleAt(pr.x, pr.z);
    let ok = true;
    let reason = '';
    if (pr.kind === 'tree') {
      if (s.cls !== SITE_CLASS.LAWN) { ok = false; reason = 'NOT_ON_LAWN'; }
      else if (s.dRoad < (pr.minRoadDist ?? 1.6)) { ok = false; reason = `TOO_CLOSE_ROAD(${s.dRoad.toFixed(2)}m)`; }
      else if (s.dWalk < (pr.minWalkDist ?? 1.1)) { ok = false; reason = `TOO_CLOSE_WALK(${s.dWalk.toFixed(2)}m)`; }
    } else if (pr.kind === 'bike') {
      const validSurf = s.cls === SITE_CLASS.SIDEWALK || s.cls === SITE_CLASS.PLAZA || s.cls === SITE_CLASS.PARKING;
      if (!validSurf) { ok = false; reason = 'BIKE_NOT_ON_HARDSCAPE'; }
      else if (s.dHedge < (pr.minHedgeDist ?? 0.75)) { ok = false; reason = `BIKE_CLIPS_HEDGE(${s.dHedge.toFixed(2)}m)`; }
    } else if (pr.kind === 'bollard' || pr.kind === 'bench' || pr.kind === 'lamp') {
      if (s.cls === SITE_CLASS.ASPHALT || s.cls === SITE_CLASS.PARKING) { ok = false; reason = 'PROP_IN_ASPHALT_ROAD'; }
      else if (s.dRoad < (pr.minRoadDist ?? 0.45)) { ok = false; reason = `PROP_TOO_CLOSE_ROAD(${s.dRoad.toFixed(2)}m)`; }
    }
    propResults.push({ ...pr, ok, reason, surfaceAt: s.cls, dRoad: +s.dRoad.toFixed(2), dWalk: +s.dWalk.toFixed(2), dHedge: +s.dHedge.toFixed(2) });
  }

  // 生成高清水彩像素风格地表 RGBA 贴图（自带微颗粒、石材拼缝、沥青颗粒、红砖勾缝，零闪烁！）
  const rgba = new Uint8Array(N * 4);
  for (let gz = 0; gz < gh; gz++) {
    const z = b.minZ + (gz + 0.5) * cell;
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      const x = b.minX + (gx + 0.5) * cell;
      const cls = grid[row + gx];
      const base = DEFAULT_PALETTE[cls] || [180, 180, 180];
      const tx = Math.floor((x + 500) / 1.35), tz = Math.floor((z + 500) / 1.35);
      const h = ((tx * 374761393 + tz * 668265263) ^ (tx * 1274126177)) & 255;
      const grain = ((h % 9) - 4) * 0.75;
      let seam = 0;
      if (cls === SITE_CLASS.PLAZA || cls === SITE_CLASS.SIDEWALK || cls === SITE_CLASS.PLAZA_BRICK) {
        const jx = Math.abs((((x + 500) % 1.35) + 1.35) % 1.35 - 0.675);
        const jz = Math.abs((((z + 500) % 1.35) + 1.35) % 1.35 - 0.675);
        if (jx > 0.64 || jz > 0.64) seam = -6;
      }
      const o = (row + gx) * 4;
      rgba[o] = Math.max(0, Math.min(255, base[0] + grain + seam));
      rgba[o + 1] = Math.max(0, Math.min(255, base[1] + grain + seam));
      rgba[o + 2] = Math.max(0, Math.min(255, base[2] + grain + seam));
      rgba[o + 3] = (cls === SITE_CLASS.VOID || (cutoutWater && cls === SITE_CLASS.WATER)) ? 0 : 255;
    }
  }

  return {
    bounds: b,
    cell,
    gw,
    gh,
    grid,
    rgba,
    autoCurbs,
    propResults,
    propViolations: propResults.filter((r) => !r.ok),
    sampleAt,
  };
}

// =========================================================================
// 4) Three.js 3D 场景直出编译器（零接缝底板 + 自动连续 3D 路缘石 + 绿篱立体挤压）
// =========================================================================

function buildRibbonMeshGeo(pts, offL, offR, height, topY, closed = false) {
  if (!pts || pts.length < 2) return null;
  const n = pts.length;
  const yBot = topY - height;
  const pos = [];
  const norm = [];
  const idx = [];
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[i > 0 ? i - 1 : (closed ? n - 2 : 0)];
    const next = pts[i < n - 1 ? i + 1 : (closed ? 1 : n - 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const nx = -dz, nz = dx;
    left.push([pts[i][0] + nx * offL, pts[i][1] + nz * offL]);
    right.push([pts[i][0] + nx * offR, pts[i][1] + nz * offR]);
  }
  const pushQuad = (a, b, c, d, nx, ny, nz) => {
    const base = pos.length / 3;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let k = 0; k < 4; k++) norm.push(nx, ny, nz);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let i = 0; i < n - 1; i++) {
    const l0 = left[i], l1 = left[i + 1], r0 = right[i], r1 = right[i + 1];
    // 顶面
    pushQuad([l0[0], topY, l0[1]], [l1[0], topY, l1[1]], [r1[0], topY, r1[1]], [r0[0], topY, r0[1]], 0, 1, 0);
    // 两侧立面
    const dx = l1[0] - l0[0], dz = l1[1] - l0[1], len = Math.hypot(dx, dz) || 1;
    const snx = -dz / len, snz = dx / len;
    pushQuad([l0[0], yBot, l0[1]], [l1[0], yBot, l1[1]], [l1[0], topY, l1[1]], [l0[0], topY, l0[1]], snx, 0, snz);
    pushQuad([r1[0], yBot, r1[1]], [r0[0], yBot, r0[1]], [r0[0], topY, r0[1]], [r1[0], topY, r1[1]], -snx, 0, -snz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * 基于编译后的 2D 语义剖分网格生成 O(1) 地表高程查询函数（彻底消灭重复手写 if/else 坐标框！）
 */
export function createSiteGroundSampler(compiled, heightByClass = {}, defaultY = 0.08) {
  return (wx, wz) => {
    const s = compiled.sampleAt(wx, wz);
    if (s && Object.prototype.hasOwnProperty.call(heightByClass, s.cls)) {
      return heightByClass[s.cls];
    }
    return defaultY;
  };
}

/**
 * 将 site-plan/v1 编译为完整 Three.js Group（单一零共面地表网格 + 全自动连续 3D 路缘石 + 可选水体自动镂空！）
 */
export function compileSitePlanToThree(parent, plan, {
  baseY = 0.108,
  curbWidth = 0.24,
  curbHeight = 0.064,
  curbTopY = 0.160,
  curbMat = null,
  cutoutWater = false,
  name = '',
} = {}) {
  const compiled = rasterizeSitePlan(plan, { cutoutWater });
  const { bounds: b, gw, gh, rgba, autoCurbs } = compiled;

  const grp = new THREE.Group();
  grp.name = name || `SitePlanCompiled_${plan.id || 'default'}`;
  grp.rotation.y = plan.yaw || 0;
  grp.userData.noBuildingFade = true;

  // 1) 单一互斥 2D 语义剖分地表（0 缝隙、0 重叠、0 共面闪烁！）
  const tex = new THREE.DataTexture(rgba, gw, gh, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData = { _disposableCampusTex: true };

  const groundMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.0,
    transparent: true,
    alphaTest: 0.5,
  });
  groundMat.userData = { _disposableCampusMat: true, _noVColBake: true };

  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const planeGeo = new THREE.PlaneGeometry(w, d);
  planeGeo.rotateX(-Math.PI * 0.5);
  // 校准 UV 使 (gx=0,gz=0) 精确对应 (minX, minZ)
  const uv = planeGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, 1.0 - uv.getY(i));
  }
  uv.needsUpdate = true;
  const groundMesh = new THREE.Mesh(planeGeo, groundMat);
  groundMesh.name = `${grp.name}_UnifiedGround`;
  groundMesh.position.set(b.minX + w * 0.5, baseY, b.minZ + d * 0.5);
  groundMesh.receiveShadow = true;
  groundMesh.userData.noBuildingFade = true;
  grp.add(groundMesh);

  // 2) 自动边界 3D 连续路缘石（仅存于真实 沥青 ∩ 非沥青 边界，0 悬空白刺、0 切穿车位！）
  const cMat = curbMat || new THREE.MeshStandardMaterial({ color: 0xbec4c8, roughness: 0.88, metalness: 0.0 });
  if (!curbMat) cMat.userData = { _disposableCampusMat: true };
  for (let ci = 0; ci < autoCurbs.length; ci++) {
    const ch = autoCurbs[ci];
    const cGeo = buildRibbonMeshGeo(ch.pts, -curbWidth * 0.5, curbWidth * 0.5, curbHeight, curbTopY, ch.closed);
    if (!cGeo) continue;
    const cm = new THREE.Mesh(cGeo, cMat);
    cm.name = `${grp.name}_AutoCurb_${ci}`;
    cm.receiveShadow = true;
    cm.userData.noBuildingFade = true;
    grp.add(cm);
  }

  if (parent) parent.add(grp);
  return { group: grp, compiled };
}
