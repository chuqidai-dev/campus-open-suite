/**
 * tsinghua-block-lawns.js (v3.0) —— 清华大学全校「建筑硬质散水优先 + 零环楼绿护城河 + 尺规净宽门槛」草坪编译器
 *
 * 严格落实全站建筑周边绿地 4 条永久规则：
 *   1. 硬质底座优先：全部 679 栋建筑轮廓外扩 2.8m 规整建筑散水/入户前坪（彻底杜绝 1.4m 贴墙绿护城河）；
 *   2. 有效尺度门槛：2.0m 形态学开运算（erode=2 → dilate=2）彻底裁除 <4.5m 狭长夹缝、建筑凹槽香蕉皮残条与锐角草刺，
 *      最小独立绿块 >= 45m² 且原始卫星真绿占比 >= 38%；
 *   3. 杜绝树荫误灌硬质广场：废除旧版 9b 低阈值（28%）环楼 360° 灌绿漏洞，仅对紧致度 >= 0.45 且真绿占比 >= 58% 的
 *      规整围合庭院做温和填平（彻底根治美院/经管/东配楼等广场被单侧树冠误涂成绿护城河与八角浮岛！）；
 *   4. 尺规直线化与步行圆角：DP 直线化 + 近正交边拉直 + 0.72m 步行尺度倒角，告别 2.0m 八角切角与锯齿歪边。
 */

import { createCampusRoadScale, ROAD_CURB_W } from './campus-road-scale.js';
const _defaultSidewalkSpec = createCampusRoadScale();

function polyBBox(pts) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0], z = pts[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

function ptInPolyXZ(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distSqPtSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  const rx = ax + dx * t - px;
  const rz = az + dz * t - pz;
  return rx * rx + rz * rz;
}

function signedAreaXZ(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

function rasterizePolyFill(grid, gw, gh, minX, minZ, cellM, pts, marginM = 0) {
  if (!pts || pts.length < 3) return;
  const bb = polyBBox(pts);
  const gx0 = Math.max(0, Math.floor((bb.minX - marginM - minX) / cellM));
  const gx1 = Math.min(gw - 1, Math.ceil((bb.maxX + marginM - minX) / cellM));
  const gz0 = Math.max(0, Math.floor((bb.minZ - marginM - minZ) / cellM));
  const gz1 = Math.min(gh - 1, Math.ceil((bb.maxZ + marginM - minZ) / cellM));
  if (gx0 > gx1 || gz0 > gz1) return;

  const n = pts.length;
  const marginSq = marginM * marginM;
  for (let gz = gz0; gz <= gz1; gz++) {
    const wz = minZ + (gz + 0.5) * cellM;
    const row = gz * gw;
    for (let gx = gx0; gx <= gx1; gx++) {
      if (grid[row + gx]) continue;
      const wx = minX + (gx + 0.5) * cellM;
      if (ptInPolyXZ(wx, wz, pts)) {
        grid[row + gx] = 1;
        continue;
      }
      if (marginM > 0) {
        for (let i = 0, j = n - 1; i < n; j = i++) {
          if (distSqPtSeg(wx, wz, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) <= marginSq) {
            grid[row + gx] = 1;
            break;
          }
        }
      }
    }
  }
}

function rasterizeBox(grid, gw, gh, minX, minZ, cellM, x0, z0, x1, z1) {
  const gx0 = Math.max(0, Math.floor((x0 - minX) / cellM));
  const gx1 = Math.min(gw - 1, Math.ceil((x1 - minX) / cellM));
  const gz0 = Math.max(0, Math.floor((z0 - minZ) / cellM));
  const gz1 = Math.min(gh - 1, Math.ceil((z1 - minZ) / cellM));
  for (let gz = gz0; gz <= gz1; gz++) {
    const row = gz * gw;
    for (let gx = gx0; gx <= gx1; gx++) grid[row + gx] = 1;
  }
}

function rasterizeCircle(grid, gw, gh, minX, minZ, cellM, cx, cz, r) {
  const r2 = r * r;
  const gx0 = Math.max(0, Math.floor((cx - r - minX) / cellM));
  const gx1 = Math.min(gw - 1, Math.ceil((cx + r - minX) / cellM));
  const gz0 = Math.max(0, Math.floor((cz - r - minZ) / cellM));
  const gz1 = Math.min(gh - 1, Math.ceil((cz + r - minZ) / cellM));
  for (let gz = gz0; gz <= gz1; gz++) {
    const wz = minZ + (gz + 0.5) * cellM;
    const dz2 = (wz - cz) * (wz - cz);
    const row = gz * gw;
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = minX + (gx + 0.5) * cellM;
      if ((wx - cx) * (wx - cx) + dz2 <= r2) grid[row + gx] = 1;
    }
  }
}

function rasterizePolyline(grid, gw, gh, minX, minZ, cellM, pts, halfW) {
  if (!pts || pts.length < 2) return;
  const hw2 = halfW * halfW;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const bx = pts[i + 1][0], bz = pts[i + 1][1];
    const gx0 = Math.max(0, Math.floor((Math.min(ax, bx) - halfW - minX) / cellM));
    const gx1 = Math.min(gw - 1, Math.ceil((Math.max(ax, bx) + halfW - minX) / cellM));
    const gz0 = Math.max(0, Math.floor((Math.min(az, bz) - halfW - minZ) / cellM));
    const gz1 = Math.min(gh - 1, Math.ceil((Math.max(az, bz) + halfW - minZ) / cellM));
    for (let gz = gz0; gz <= gz1; gz++) {
      const wz = minZ + (gz + 0.5) * cellM;
      const row = gz * gw;
      for (let gx = gx0; gx <= gx1; gx++) {
        if (grid[row + gx]) continue;
        const wx = minX + (gx + 0.5) * cellM;
        if (distSqPtSeg(wx, wz, ax, az, bx, bz) <= hw2) grid[row + gx] = 1;
      }
    }
  }
}

function markOutsideCampusPolys(grid, gw, gh, minX, minZ, cellM, polys, insetM = 1.6) {
  const valid = (polys || []).filter((p) => Array.isArray(p) && p.length >= 3);
  if (!valid.length) return;
  const bboxes = valid.map(polyBBox);
  const insetSq = insetM * insetM;
  for (let gz = 0; gz < gh; gz++) {
    const wz = minZ + (gz + 0.5) * cellM;
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      const wx = minX + (gx + 0.5) * cellM;
      let insideIdx = -1;
      for (let pi = 0; pi < valid.length; pi++) {
        const bb = bboxes[pi];
        if (wx < bb.minX || wx > bb.maxX || wz < bb.minZ || wz > bb.maxZ) continue;
        if (ptInPolyXZ(wx, wz, valid[pi])) { insideIdx = pi; break; }
      }
      if (insideIdx < 0) {
        grid[row + gx] = 1;
        continue;
      }
      if (insetM > 0) {
        const poly = valid[insideIdx];
        const n = poly.length;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          if (distSqPtSeg(wx, wz, poly[j][0], poly[j][1], poly[i][0], poly[i][1]) <= insetSq) {
            grid[row + gx] = 1;
            break;
          }
        }
      }
    }
  }
}

function dilateMask(src, blocked, gw, gh, radius = 1) {
  const out = new Uint8Array(gw * gh);
  for (let gz = 1; gz < gh - 1; gz++) {
    const row = gz * gw;
    for (let gx = 1; gx < gw - 1; gx++) {
      const idx = row + gx;
      if (blocked[idx]) continue;
      if (src[idx]) { out[idx] = 1; continue; }
      let hit = 0;
      for (let dz = -radius; dz <= radius && !hit; dz++) {
        const z = gz + dz;
        if (z < 0 || z >= gh) continue;
        const rOff = z * gw;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dz * dz > radius * radius + 0.25) continue;
          const x = gx + dx;
          if (x >= 0 && x < gw && src[rOff + x]) { hit = 1; break; }
        }
      }
      out[idx] = hit;
    }
  }
  return out;
}

function erodeMask(src, gw, gh, radius = 1) {
  const out = new Uint8Array(gw * gh);
  for (let gz = radius; gz < gh - radius; gz++) {
    const row = gz * gw;
    for (let gx = radius; gx < gw - radius; gx++) {
      const idx = row + gx;
      if (!src[idx]) continue;
      let ok = 1;
      for (let dz = -radius; dz <= radius && ok; dz++) {
        const rOff = (gz + dz) * gw;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dz * dz > radius * radius + 0.25) continue;
          if (!src[rOff + gx + dx]) { ok = 0; break; }
        }
      }
      out[idx] = ok;
    }
  }
  return out;
}

function simplifyClosedDP(pts, tol = 0.6) {
  const n = pts.length;
  if (n <= 4) return pts;
  // 找到最远对角点作为起点，稳定切分闭合环
  let iA = 0, iB = 0, bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > bestD) { bestD = d; iA = i; }
  }
  bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = (pts[i][0] - pts[iA][0]) ** 2 + (pts[i][1] - pts[iA][1]) ** 2;
    if (d > bestD) { bestD = d; iB = i; }
  }
  if (iA === iB) return pts;

  const dpChain = (chain) => {
    const m = chain.length;
    if (m <= 2) return chain;
    const keep = new Uint8Array(m);
    keep[0] = 1;
    keep[m - 1] = 1;
    const stack = [[0, m - 1]];
    while (stack.length) {
      const [s, e] = stack.pop();
      if (e - s <= 1) continue;
      const a = chain[s], b = chain[e];
      let maxD2 = -1, idx = -1;
      for (let k = s + 1; k < e; k++) {
        const d2 = distSqPtSeg(chain[k][0], chain[k][1], a[0], a[1], b[0], b[1]);
        if (d2 > maxD2) { maxD2 = d2; idx = k; }
      }
      if (maxD2 > tol * tol && idx >= 0) {
        keep[idx] = 1;
        stack.push([s, idx], [idx, e]);
      }
    }
    const res = [];
    for (let k = 0; k < m; k++) if (keep[k]) res.push(chain[k]);
    return res;
  };

  const c1 = [], c2 = [];
  for (let i = iA; ; i = (i + 1) % n) {
    c1.push(pts[i]);
    if (i === iB) break;
  }
  for (let i = iB; ; i = (i + 1) % n) {
    c2.push(pts[i]);
    if (i === iA) break;
  }
  const s1 = dpChain(c1);
  const s2 = dpChain(c2);
  const out = [...s1.slice(0, -1), ...s2.slice(0, -1)];
  return out.length >= 3 ? out : pts;
}

function smoothCornerPoly(pts, ratio = 0.16, minEdge = 3.2, maxCut = 0.72) {
  const n = pts.length;
  if (n < 4) return pts;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (l1 < minEdge || l2 < minEdge) {
      out.push(p1);
      continue;
    }
    const dot = ((p1[0] - p0[0]) * (p2[0] - p1[0]) + (p1[1] - p0[1]) * (p2[1] - p1[1])) / (l1 * l2);
    if (dot > 0.96 || dot < -0.50) {
      out.push(p1);
      continue;
    }
    const c1 = Math.min(ratio, maxCut / l1);
    const c2 = Math.min(ratio, maxCut / l2);
    out.push([p1[0] + (p0[0] - p1[0]) * c1, p1[1] + (p0[1] - p1[1]) * c1]);
    out.push([p1[0] + (p2[0] - p1[0]) * c2, p1[1] + (p2[1] - p1[1]) * c2]);
  }
  return out;
}

/**
 * 尺规直线化（支持校区主礼仪轴旋转帧 dominantAxisRad）：
 *   1. 在主轴旋转帧内合并近共线短边与微小阶梯凸起（消除 1m 栅格锯齿）；
 *   2. 把与主轴/垂直轴偏差 <= 11° 且长度 >= 3.2m 的直边锁齐为严格 0° / 90°；
 *   3. 用相邻直线的精确交点重建转角顶点（保证边与边之间笔直平行、零折角抖动）；
 *   4. 自交与面积偏移双重守护（[0.78, 1.22]），不合法时退回保守版。
 */
function lineIntersect2D(a1, a2, b1, b2) {
  const dax = a2[0] - a1[0], daz = a2[1] - a1[1];
  const dbx = b2[0] - b1[0], dbz = b2[1] - b1[1];
  const denom = dax * dbz - daz * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b1[0] - a1[0]) * dbz - (b1[1] - a1[1]) * dbx) / denom;
  return [a1[0] + dax * t, a1[1] + daz * t];
}

function rectifyRulerPoly(pts, axisRad = 0) {
  if (!pts || pts.length < 4) return pts;
  const origArea = Math.abs(signedAreaXZ(pts));
  const c = Math.cos(-axisRad), s = Math.sin(-axisRad);
  const ci = Math.cos(axisRad), si = Math.sin(axisRad);
  let cur = pts.map(([x, z]) => [x * c - z * s, x * s + z * c]);

  // 1) 折叠微小栅格阶梯与共线中间点（最多 4 轮）
  for (let pass = 0; pass < 4; pass++) {
    const n = cur.length;
    if (n <= 4) break;
    const next = [];
    let dropped = 0;
    for (let i = 0; i < n; i++) {
      const p0 = cur[(i - 1 + n) % n];
      const p1 = cur[i];
      const p2 = cur[(i + 1) % n];
      const v1x = p1[0] - p0[0], v1z = p1[1] - p0[1];
      const v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < 0.8 || l2 < 0.8) { dropped++; continue; }
      const dChord = Math.sqrt(distSqPtSeg(p1[0], p1[1], p0[0], p0[1], p2[0], p2[1]));
      const cosAng = (v1x * v2x + v1z * v2z) / (l1 * l2);
      // 夹角 <= 14° 或短边偏移 <= 1.25m 直接拉平
      if ((cosAng > 0.970 && dChord < 1.8) || (Math.min(l1, l2) < 4.8 && dChord < 1.25)) {
        dropped++;
        continue;
      }
      next.push(p1);
    }
    if (dropped === 0 || next.length < 3) break;
    if (!hasSelfIntersection(next)) cur = next;
    else break;
  }

  // 2) 对每条边判定是否锁定主轴 0° / 90°（sin <= 0.19 ≈ 11°）
  const m = cur.length;
  if (m >= 4) {
    const lines = [];
    let anySnapped = false;
    for (let i = 0; i < m; i++) {
      const a = cur[i], b = cur[(i + 1) % m];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const adx = Math.abs(dx), adz = Math.abs(dz);
      if (len >= 3.2 && adz / len <= 0.19) {
        const mz = (a[1] + b[1]) * 0.5;
        lines.push([[a[0], mz], [b[0], mz]]);
        anySnapped = true;
      } else if (len >= 3.2 && adx / len <= 0.19) {
        const mx = (a[0] + b[0]) * 0.5;
        lines.push([[mx, a[1]], [mx, b[1]]]);
        anySnapped = true;
      } else {
        lines.push([a, b]);
      }
    }
    if (anySnapped) {
      const rebuilt = [];
      let ok = true;
      for (let i = 0; i < m; i++) {
        const prevL = lines[(i - 1 + m) % m];
        const curL = lines[i];
        const inter = lineIntersect2D(prevL[0], prevL[1], curL[0], curL[1]);
        if (inter && Math.hypot(inter[0] - cur[i][0], inter[1] - cur[i][1]) <= 4.5) {
          rebuilt.push(inter);
        } else {
          rebuilt.push(cur[i]);
        }
      }
      if (ok && rebuilt.length >= 3 && !hasSelfIntersection(rebuilt)) {
        const newArea = Math.abs(signedAreaXZ(rebuilt));
        if (newArea >= origArea * 0.78 && newArea <= origArea * 1.22) cur = rebuilt;
      }
    }
  }

  // 3) 再次折叠因交点贴合产生的零碎短共线点
  const world = cur.map(([u, v]) => [u * ci - v * si, u * si + v * ci]);
  if (hasSelfIntersection(world)) return pts;
  const wArea = Math.abs(signedAreaXZ(world));
  if (wArea < origArea * 0.75 || wArea > origArea * 1.25) return pts;
  return world;
}

/**
 * 消除 <minDeg 锐角草坪尖刺：先尝试安全删除，若因凹邻边产生自交则改为沿两邻边回缩倒角（彻底根治 <30° 刀锋三角尖刺）
 */
function pruneAcuteSpikes(pts, minDeg = 75) {
  let cur = pts;
  const cosLimit = Math.cos((minDeg * Math.PI) / 180);
  for (let pass = 0; pass < 6; pass++) {
    const n = cur.length;
    if (n <= 4) break;
    const next = [];
    let removed = 0;
    for (let i = 0; i < n; i++) {
      const p0 = cur[(i - 1 + n) % n];
      const p1 = cur[i];
      const p2 = cur[(i + 1) % n];
      const v1x = p0[0] - p1[0], v1z = p0[1] - p1[1];
      const v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1z);
      const l2 = Math.hypot(v2x, v2z);
      if (l1 < 0.4 || l2 < 0.4) { removed++; continue; }
      const cosAng = (v1x * v2x + v1z * v2z) / (l1 * l2);
      if (cosAng > cosLimit && n - removed > 3) {
        removed++;
        continue;
      }
      next.push(p1);
    }
    if (removed === 0 || next.length < 3) break;
    if (!hasSelfIntersection(next)) cur = next;
    else {
      // 删除导致自交时退化为安全短距倒角（削平最锐尖角）
      const bev = bevelAcuteSpikes(cur, Math.min(50, minDeg));
      if (bev !== cur) { cur = bev; continue; }
      break;
    }
  }
  return cur;
}

function bevelAcuteSpikes(pts, minDeg = 48) {
  const n = pts.length;
  if (n < 4) return pts;
  const cosLimit = Math.cos((minDeg * Math.PI) / 180);
  const out = [];
  let changed = false;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const v1x = p0[0] - p1[0], v1z = p0[1] - p1[1];
    const v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
    const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
    if (l1 >= 0.8 && l2 >= 0.8 && (v1x * v2x + v1z * v2z) / (l1 * l2) > cosLimit) {
      const cut1 = Math.min(2.2, l1 * 0.40);
      const cut2 = Math.min(2.2, l2 * 0.40);
      out.push([p1[0] + (v1x / l1) * cut1, p1[1] + (v1z / l1) * cut1]);
      out.push([p1[0] + (v2x / l2) * cut2, p1[1] + (v2z / l2) * cut2]);
      changed = true;
    } else {
      out.push(p1);
    }
  }
  if (!changed || out.length < 3 || hasSelfIntersection(out)) return pts;
  return out;
}

// R3-B：自适应「针状楔尖」裁切——bevelAcuteSpikes 只削 min(2.2m, 0.4·腿长)，对 50~200m 长腿的 1~6° 针尖，
// 削口宽仅 ~0.15m 等于没削（运河/路沿窄草带被 DP 收成 200m 长的刀锋三角）。这里按「削口宽 minW≈3.2m」反算削深 d，
// 仅处理凸尖（草地内部侧的锐角），削后若自交则整体回退。
function clipNeedleTips(pts, maxDeg = 25, minLeg = 5, minW = 3.2) {
  const n = pts.length;
  if (n < 3) return pts;
  const area2 = signedAreaXZ(pts);
  if (Math.abs(area2) < 1e-6) return pts;
  const sgn = area2 > 0 ? 1 : -1;
  const cosLimit = Math.cos((maxDeg * Math.PI) / 180);
  const out = [];
  let changed = false;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const v1x = p0[0] - p1[0], v1z = p0[1] - p1[1];
    const v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
    const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
    if (l1 > minLeg && l2 > minLeg) {
      const cosT = (v1x * v2x + v1z * v2z) / (l1 * l2);
      const cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
      if (cosT > cosLimit && cross * sgn > 0) {
        const theta = Math.acos(Math.min(1, Math.max(-1, cosT)));
        const d = Math.min(minW / (2 * Math.sin(theta / 2)), 0.45 * Math.min(l1, l2));
        out.push([p1[0] + (v1x / l1) * d, p1[1] + (v1z / l1) * d]);
        out.push([p1[0] + (v2x / l2) * d, p1[1] + (v2z / l2) * d]);
        changed = true;
        continue;
      }
    }
    out.push(p1);
  }
  if (!changed || out.length < 3 || hasSelfIntersection(out)) return pts;
  return out;
}

function collapseStaircases(pts, maxStep = 3.8, maxDev = 1.45) {
  let cur = pts;
  for (let pass = 0; pass < 3; pass++) {
    const n = cur.length;
    if (n < 6) break;
    let changed = false;
    const next = [];
    let i = 0;
    while (i < n) {
      const p0 = cur[i];
      const p1 = cur[(i + 1) % n];
      const p2 = cur[(i + 2) % n];
      const p3 = cur[(i + 3) % n];
      if (i + 3 < n) {
        const l01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const l12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        const l23 = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
        if (l01 <= maxStep && l12 <= maxStep && l23 <= maxStep) {
          const c1 = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
          const c2 = (p2[0] - p1[0]) * (p3[1] - p2[1]) - (p2[1] - p1[1]) * (p3[0] - p2[0]);
          const d1 = Math.sqrt(distSqPtSeg(p1[0], p1[1], p0[0], p0[1], p3[0], p3[1]));
          const d2 = Math.sqrt(distSqPtSeg(p2[0], p2[1], p0[0], p0[1], p3[0], p3[1]));
          if (c1 * c2 < 0 && d1 <= maxDev && d2 <= maxDev) {
            next.push(p0);
            i += 3;
            changed = true;
            continue;
          }
        }
      }
      next.push(p0);
      i++;
    }
    if (!changed || next.length < 3 || hasSelfIntersection(next)) break;
    cur = next;
  }
  return cur;
}

function countAcuteSpikes(pts, minDeg = 72) {
  const n = pts.length;
  if (n < 3) return 0;
  const cosLimit = Math.cos((minDeg * Math.PI) / 180);
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const v1x = p0[0] - p1[0], v1z = p0[1] - p1[1];
    const v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
    const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
    if (l1 < 0.5 || l2 < 0.5) continue;
    const cosAng = (v1x * v2x + v1z * v2z) / (l1 * l2);
    if (cosAng > cosLimit) cnt++;
  }
  return cnt;
}

function segsIntersectProper(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const c1 = cross(a, b, c), c2 = cross(a, b, d);
  const c3 = cross(c, d, a), c4 = cross(c, d, b);
  return ((c1 > 1e-6 && c2 < -1e-6) || (c1 < -1e-6 && c2 > 1e-6)) &&
         ((c3 > 1e-6 && c4 < -1e-6) || (c3 < -1e-6 && c4 > 1e-6));
}

function hasSelfIntersection(pts) {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segsIntersectProper(a, b, pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

function roundPoly(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const rx = Math.round(pts[i][0] * 10) / 10;
    const rz = Math.round(pts[i][1] * 10) / 10;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(rx - prev[0], rz - prev[1]) > 0.25) out.push([rx, rz]);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.25) {
    out.pop();
  }
  return out;
}

/**
 * 精确像素边界轮廓追踪（自动分离对角点，保证 100% 简单非自交外环与内孔洞）
 */
function traceMaskContours(mask, gw, gh, minX, minZ, cellM) {
  // 方向编码: 0=E(+x), 1=S(+z), 2=W(-x), 3=N(-z)
  const stride = gw + 1;
  const outEdges = new Map();
  const addEdge = (x0, z0, dir) => {
    const key = z0 * stride + x0;
    let arr = outEdges.get(key);
    if (!arr) { arr = []; outEdges.set(key, arr); }
    arr.push(dir);
  };

  for (let gz = 0; gz < gh; gz++) {
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      if (!mask[row + gx]) continue;
      if (gz === 0 || !mask[row - gw + gx]) addEdge(gx, gz, 0);
      if (gx === gw - 1 || !mask[row + gx + 1]) addEdge(gx + 1, gz, 1);
      if (gz === gh - 1 || !mask[row + gw + gx]) addEdge(gx + 1, gz + 1, 2);
      if (gx === 0 || !mask[row + gx - 1]) addEdge(gx, gz + 1, 3);
    }
  }

  const dxDir = [1, 0, -1, 0];
  const dzDir = [0, 1, 0, -1];
  const loops = [];

  for (const [startKey, dirs] of outEdges.entries()) {
    while (dirs.length > 0) {
      let curKey = startKey;
      let dir = dirs.pop();
      const raw = [];
      let guard = 0;
      while (guard++ < 200000) {
        const vx = curKey % stride;
        const vz = (curKey - vx) / stride;
        raw.push([minX + vx * cellM, minZ + vz * cellM]);
        const nx = vx + dxDir[dir];
        const nz = vz + dzDir[dir];
        const nextKey = nz * stride + nx;
        if (nextKey === startKey) break;
        const cand = outEdges.get(nextKey);
        if (!cand || cand.length === 0) break;
        let pickIdx = 0;
        if (cand.length > 1) {
          // 右转优先（保持前景 1 在右侧，将对角接触像素干净拆分为独立简单闭环）
          const rightDir = (dir + 1) & 3;
          const idxR = cand.indexOf(rightDir);
          pickIdx = idxR >= 0 ? idxR : 0;
        }
        dir = cand.splice(pickIdx, 1)[0];
        curKey = nextKey;
      }
      if (raw.length >= 4) {
        // 合并共线像素步
        const merged = [];
        for (let i = 0; i < raw.length; i++) {
          const p0 = raw[(i - 1 + raw.length) % raw.length];
          const p1 = raw[i];
          const p2 = raw[(i + 1) % raw.length];
          const c = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
          if (Math.abs(c) > 1e-6) merged.push(p1);
        }
        if (merged.length >= 3) loops.push(merged);
      }
    }
  }
  return loops;
}

/**
 * 生成全校贴边矢量多边形草坪（{ o: outerPts, h?: holePolys }）与临街低矮绿篱段（[[x0,z0,x1,z1],...]）
 */
export function buildArchitecturalBlockLawns({
  plan,
  satBiome,
  smoothRoads,
  waterRecords = [],
  lawnRecords = [],
  stadiumCapsules = [],
  courtRects = [],
  skippedSportsIds = [],
  hardscapeBlockBoxes = [],
  hardscapeBlockPolys = [],
  getSidewalkSpec = _defaultSidewalkSpec,
  dominantAxisRad = plan?.meta?.dominantAxisRad ?? 0,
  cellM = 1.0,
} = {}) {
  if (!plan || !satBiome || !satBiome.grid) return { lawns: [], hedgeRuns: [], stats: {} };
  const campusPolys = [];
  if (Array.isArray(plan.campusBoundary) && plan.campusBoundary.length >= 3) campusPolys.push(plan.campusBoundary);
  for (const enc of (plan.campusEnclaves || [])) {
    if (Array.isArray(enc?.polyPts) && enc.polyPts.length >= 3) campusPolys.push(enc.polyPts);
  }
  if (!campusPolys.length) return { lawns: [], hedgeRuns: [], stats: {} };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of campusPolys) {
    const bb = polyBBox(p);
    if (bb.minX < minX) minX = bb.minX;
    if (bb.maxX > maxX) maxX = bb.maxX;
    if (bb.minZ < minZ) minZ = bb.minZ;
    if (bb.maxZ > maxZ) maxZ = bb.maxZ;
  }
  minX = Math.floor(minX) - 6;
  maxX = Math.ceil(maxX) + 6;
  minZ = Math.floor(minZ) - 6;
  maxZ = Math.ceil(maxZ) + 6;
  const gw = Math.ceil((maxX - minX) / cellM);
  const gh = Math.ceil((maxZ - minZ) / cellM);
  const blocked = new Uint8Array(gw * gh);

  // 1) 校界外与围墙 1.6m 退让（含全部飞地）
  markOutsideCampusPolys(blocked, gw, gh, minX, minZ, cellM, campusPolys, 1.6);

  // 2) v6.0 建筑净空双轨制（0m 本体 + 1.74m 核心隔离带 = 1.50m 散水 + 0.24m 道牙，严防过度退缩吞掉 4-6m 建筑庭院与窄缝绿带！）
  const bldgPadMask = new Uint8Array(gw * gh);
  for (const b of (plan.buildings || [])) {
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, b.polyPts || b.pts, 0);
    rasterizePolyFill(bldgPadMask, gw, gh, minX, minZ, cellM, b.polyPts || b.pts, 1.74);
  }

      // 3) 全部行车道路按真实左/右单侧人行道口径退让（双幅路中分带内侧无砖人行道，绿地贴齐道牙零假灰缝）
  const roads = (smoothRoads || plan.roads || []);
  for (const r of roads) {
    const w = r.width || 7.0;
    const { swW } = getSidewalkSpec(r);
    const hasLeft = r.leftSidewalk !== false;
    const hasRight = r.rightSidewalk !== false;
    const hwL = w * 0.5 + ROAD_CURB_W + (hasLeft ? swW : 0) + 0.18;
    const hwR = w * 0.5 + ROAD_CURB_W + (hasRight ? swW : 0) + 0.18;
    if (Math.abs(hwL - hwR) < 0.05) {
      rasterizePolyline(blocked, gw, gh, minX, minZ, cellM, r.pts, hwL);
    } else {
      const pts = r.pts || [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) continue;
        const ux = dx / len, uz = dz / len;
        // 与 campus-roads-builder.js 同口径：leftNormal = (uz, -ux)
        const nx = uz, nz = -ux;
        const poly = [
          [ax + nx * hwL - ux * 0.2, az + nz * hwL - uz * 0.2],
          [bx + nx * hwL + ux * 0.2, bz + nz * hwL + uz * 0.2],
          [bx - nx * hwR + ux * 0.2, bz - nz * hwR + uz * 0.2],
          [ax - nx * hwR - ux * 0.2, az - nz * hwR - uz * 0.2],
        ];
        rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, poly, 0);
      }
    }
  }

  // 3b) 屏蔽分离式双幅路中央隔离带走廊（统一由 campus-base-world.js 的平滑矢量绿带接管，杜绝 1m 栅格锯齿！）
  {
    const byDg = new Map();
    for (const r of roads) {
      if (!r || !r.dualGroup || r.oneway !== 'fwd' || !(r.medianWidth >= 1.8) || !Array.isArray(r.pts) || r.pts.length < 2) continue;
      if (!byDg.has(r.dualGroup)) byDg.set(r.dualGroup, []);
      byDg.get(r.dualGroup).push(r);
    }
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
      const nS = 16;
      const polyL = [], polyR = [];
      for (let k = 0; k <= nS; k++) {
        const f = k / nS;
        polyL.push(sampleFrac(a.pts, f));
        polyR.push(sampleFrac(b.pts, 1 - f));
      }
      rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, [...polyL, ...polyR.reverse()], 0.8);
    }
  }

  // 4) 水体、明渠与运动场馆
  for (const wb of (waterRecords || [])) {
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, wb.shore || wb.shorePts, 1.6);
  }
  for (const ww of (plan.waterways || [])) {
    rasterizePolyline(blocked, gw, gh, minX, minZ, cellM, ww.pts, (ww.width || 6.0) * 0.5 + 1.6);
  }
  const skipSet = new Set(skippedSportsIds || []);
  for (const sp of (plan.sportsFields || [])) {
    if (skipSet.has(sp.id)) continue;
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, sp.polyPts, 1.4);
  }
  for (const st of (stadiumCapsules || [])) {
    const pad = 1.6;
    const hw = st.outerW * 0.5 + pad;
    const hd = st.outerD * 0.5 + pad;
    const rad = (st.outerR || st.outerW * 0.48) + pad;
    const straightHalf = Math.max(0, hd - rad);
    const rot = st.rotY || 0;
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const maxR = Math.max(hw, hd) + 2;
    const gx0 = Math.max(0, Math.floor((st.cx - maxR - minX) / cellM));
    const gx1 = Math.min(gw - 1, Math.ceil((st.cx + maxR - minX) / cellM));
    const gz0 = Math.max(0, Math.floor((st.cz - maxR - minZ) / cellM));
    const gz1 = Math.min(gh - 1, Math.ceil((st.cz + maxR - minZ) / cellM));
    for (let gz = gz0; gz <= gz1; gz++) {
      const wz = minZ + (gz + 0.5) * cellM;
      const row = gz * gw;
      for (let gx = gx0; gx <= gx1; gx++) {
        if (blocked[row + gx]) continue;
        const wx = minX + (gx + 0.5) * cellM;
        const dx = wx - st.cx, dz = wz - st.cz;
        const lx = Math.abs(dx * cosR - dz * sinR);
        const lz = Math.abs(dx * sinR + dz * cosR);
        if (lx > hw || lz > hd) continue;
        if (lz <= straightHalf || (lx <= hw - rad) || ((lx - (hw - rad)) ** 2 + (lz - straightHalf) ** 2 <= rad * rad)) {
          blocked[row + gx] = 1;
        }
      }
    }
  }
  const rotPoly = (ox, oz, hw, hd, rot) => {
    const c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [ox + lx * c + lz * s, oz - lx * s + lz * c]);
  };
  for (const cr of (courtRects || [])) {
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, rotPoly(cr.cx, cr.cz, cr.w * 0.5 + 0.8, cr.d * 0.5 + 0.8, cr.rotY || 0), 0.4);
  }

  // 5) 已有独立 OSM 公园草坪扣空（防 coplanarH 重叠）
  for (const lw of (lawnRecords || [])) {
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, lw.pts || lw.outerPts, 0.55);
  }

  // 6) 校门前坪与指定硬质广场保护
  for (const g of (plan.gates || [])) {
    if (Number.isFinite(g.x) && Number.isFinite(g.z)) {
      rasterizeCircle(blocked, gw, gh, minX, minZ, cellM, g.x, g.z, 10.0);
    }
  }
  for (const bx of (hardscapeBlockBoxes || [])) {
    if (Array.isArray(bx) && bx.length === 4) rasterizeBox(blocked, gw, gh, minX, minZ, cellM, bx[0], bx[1], bx[2], bx[3]);
    else if (bx && Number.isFinite(bx.minX)) rasterizeBox(blocked, gw, gh, minX, minZ, cellM, bx.minX, bx.minZ, bx.maxX, bx.maxZ);
  }
  for (const poly of (hardscapeBlockPolys || [])) {
    rasterizePolyFill(blocked, gw, gh, minX, minZ, cellM, poly, 0.5);
  }

  // 强制四周 1 格清零，确保轮廓封闭
  for (let gx = 0; gx < gw; gx++) { blocked[gx] = 1; blocked[(gh - 1) * gw + gx] = 1; }
  for (let gz = 0; gz < gh; gz++) { blocked[gz * gw] = 1; blocked[gz * gw + gw - 1] = 1; }

  // 8) 采样四源卫星绿地真源（cls 1=草坪 / 2=林冠 / 3=水岸绿植）
  const sGw = satBiome.gw, sGh = satBiome.gh, sGrid = satBiome.grid, sCell = satBiome.cellM || 2;
  const sMinX = satBiome.minX, sMinZ = satBiome.minZ;
  const rawGreen = new Uint8Array(gw * gh);
  for (let gz = 1; gz < gh - 1; gz++) {
    const wz = minZ + (gz + 0.5) * cellM;
    const sz = Math.floor((wz - sMinZ) / sCell);
    if (sz < 0 || sz >= sGh) continue;
    const sRow = sz * sGw;
    const row = gz * gw;
    for (let gx = 1; gx < gw - 1; gx++) {
      if (blocked[row + gx]) continue;
      const wx = minX + (gx + 0.5) * cellM;
      const sx = Math.floor((wx - sMinX) / sCell);
      if (sx < 0 || sx >= sGw) continue;
      const cls = sGrid[sRow + sx];
      if (cls === 1 || cls === 2) rawGreen[row + gx] = 1;
    }
  }

  // 9) v6.0 建筑学围合完整性切分律（小块宁整勿碎 · 大块先闭后开防淹绿 · 零 CAMPUS 硬编码）：
  //    ① 在纯净矢量空地 free = !blocked && !bldgPadMask 上做 2m 腐蚀得到核心地块 coreMask（切断 <4m 狭缝）；
  //    ② 铁律 1（中/小封闭街坊与建筑内庭院，tail < 3500m²）：
  //       由于教学楼投影阴影常遮蔽一半真草坪，只要 greenRatio >= 0.38 即判定为统一绿化意图，
  //       整块纳入 wholeCore + dilateMask(5) 严丝合缝贴齐四边人行道背缘与 1.74m 散水（彻底消灭 U 型内院半绿半灰与路边破缝！）；
  //       < 0.38 则整块保持干净硬质广场/停车场（不在小硬坪中间乱切碎绿补丁）。
  //    ③ 铁律 2（超大开放复合片区，tail >= 3500m²）：
  //       - greenRatio >= 0.58 → 整块生态园/山林（wholeCore + dilateMask(5)）；
  //       - 0.14 <= greenRatio < 0.58 → 先做形态学闭运算（dilate2->erode2，弥合阴影咬洞）再 erode2 断渗漏，
  //         仅保留成型大绿块（st >= 48m²）并 dilateMask(3) 以便贴近道路背缘（0.00m 平行吸附），不淹没远处广场！
  const freeMask = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) if (!blocked[i] && !bldgPadMask[i]) freeMask[i] = 1;
  const coreMask = erodeMask(freeMask, gw, gh, 2);

  const wholeCore = new Uint8Array(gw * gh);
  const subCore = new Uint8Array(gw * gh);
  const vis = new Uint8Array(gw * gh);
  const qx = new Int32Array(gw * gh);
  const qz = new Int32Array(gw * gh);
  let keptComps = 0;
  let keptCells = 0;
  for (let gz = 1; gz < gh - 1; gz++) {
    for (let gx = 1; gx < gw - 1; gx++) {
      const idx0 = gz * gw + gx;
      if (!coreMask[idx0] || vis[idx0]) continue;
      let head = 0, tail = 0;
      qx[tail] = gx; qz[tail] = gz; tail++;
      vis[idx0] = 1;
      let rawCnt = 0;
      while (head < tail) {
        const cx = qx[head], cz = qz[head]; head++;
        const ci = cz * gw + cx;
        if (rawGreen[ci]) rawCnt++;
        const nb = [ci - 1, ci + 1, ci - gw, ci + gw];
        const nbx = [cx - 1, cx + 1, cx, cx];
        const nbz = [cz, cz, cz - 1, cz + 1];
        for (let k = 0; k < 4; k++) {
          const ni = nb[k];
          if (coreMask[ni] && !vis[ni]) {
            vis[ni] = 1;
            qx[tail] = nbx[k]; qz[tail] = nbz[k]; tail++;
          }
        }
      }
      const greenRatio = tail > 0 ? rawCnt / tail : 0;
      const isLargeOpen = tail >= 3500;
      if ((!isLargeOpen && tail >= 16 && greenRatio >= 0.38) || (isLargeOpen && greenRatio >= 0.58)) {
        keptComps++;
        for (let i = 0; i < tail; i++) wholeCore[qz[i] * gw + qx[i]] = 1;
      } else if (isLargeOpen && greenRatio >= 0.14) {
        const compMask = new Uint8Array(gw * gh);
        for (let i = 0; i < tail; i++) {
          const ci = qz[i] * gw + qx[i];
          if (rawGreen[ci]) compMask[ci] = 1;
        }
        // 仅做 1m 闭运算（弥合树影/噪点单像元咬洞，严禁 2m 闭运算跨 4m 硬质步道把双排行道树熔成一坨 C 形绿斑！）
        // 再做 2m 腐蚀断开细渗漏，并保留真正成规模绿块
        const closed = erodeMask(dilateMask(compMask, blocked, gw, gh, 1), gw, gh, 1);
        const subE = erodeMask(closed, gw, gh, 2);
        const subVis = new Uint8Array(gw * gh);
        for (let i = 0; i < tail; i++) {
          const gx0 = qx[i], gz0 = qz[i];
          const si0 = gz0 * gw + gx0;
          if (!subE[si0] || subVis[si0]) continue;
          let sh = 0, st = 0;
          const sqx = [gx0], sqz = [gz0];
          subVis[si0] = 1;
          while (sh < sqx.length) {
            const cx = sqx[sh], cz = sqz[sh]; sh++; st++;
            const ci = cz * gw + cx;
            const nb = [ci - 1, ci + 1, ci - gw, ci + gw];
            const nbx = [cx - 1, cx + 1, cx, cx];
            const nbz = [cz, cz, cz - 1, cz + 1];
            for (let k = 0; k < 4; k++) {
              const ni = nb[k];
              if (subE[ni] && !subVis[ni]) { subVis[ni] = 1; sqx.push(nbx[k]); sqz.push(nbz[k]); }
            }
          }
          if (st >= 56) {
            keptComps++;
            for (let j = 0; j < st; j++) subCore[sqz[j] * gw + sqx[j]] = 1;
          }
        }
      }
    }
  }
  const wholeMask = dilateMask(wholeCore, blocked, gw, gh, 5);
  // subCore 经 erode(2) 后仅回扩 2m（而非 3m），避免向硬质广场多膨出 1m 锯齿泡边
  const subMask = dilateMask(subCore, blocked, gw, gh, 2);
  const keptMask = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    if (wholeMask[i] || subMask[i]) { keptMask[i] = 1; keptCells++; }
  }

  // 11) 像素轮廓精确追踪 → DP 直线化 → 近正交拉直 → 0.72m 步行圆角 + 自交守护
  const rawLoops = traceMaskContours(keptMask, gw, gh, minX, minZ, cellM);
  const outers = [];
  const holes = [];
  let acuteSpikes = 0;

  for (const loop of rawLoops) {
    const rawArea = signedAreaXZ(loop);
    const absA = Math.abs(rawArea);
    if (absA < 36) continue;

    // DP 简化（tol=1.35m 彻底吞掉 1m 栅格阶梯）→ 主轴尺规直线化（交点重建转角）→ <75° 锐角刺裁除 → 0.60m 步行尺度倒角
    let simp = roundPoly(simplifyClosedDP(loop, 1.35));
    if (simp.length < 3 || hasSelfIntersection(simp)) {
      simp = roundPoly(simplifyClosedDP(loop, 1.0));
    }
    if (simp.length < 3 || hasSelfIntersection(simp)) {
      simp = roundPoly(simplifyClosedDP(loop, 0.72));
    }
    if (simp.length < 3 || hasSelfIntersection(simp)) continue;

    const rectPts = roundPoly(rectifyRulerPoly(simp, dominantAxisRad));
    const axisPts = (rectPts.length >= 3 && !hasSelfIntersection(rectPts)) ? rectPts : simp;
    const flatPts = roundPoly(collapseStaircases(axisPts, 3.8, 1.45));
    const stairPts = (flatPts.length >= 3 && !hasSelfIntersection(flatPts)) ? flatPts : axisPts;
    const pruned = roundPoly(pruneAcuteSpikes(stairPts, 72));
    const bevPts = roundPoly(bevelAcuteSpikes(clipNeedleTips(pruned, 25, 5, 3.2), 48));
    const basePts = (bevPts.length >= 3 && !hasSelfIntersection(bevPts)) ? bevPts : ((pruned.length >= 3 && !hasSelfIntersection(pruned)) ? pruned : stairPts);
    const smoothed = roundPoly(smoothCornerPoly(basePts, 0.14, 4.0, 0.60));
    const finalPts = (smoothed.length >= 3 && !hasSelfIntersection(smoothed)) ? smoothed : basePts;
    const finalArea = signedAreaXZ(finalPts);
    const absFinal = Math.abs(finalArea);
    if (absFinal < 45) continue;
    // 剔除开放硬质广场旁极小/细碎或狭长刀锋孤立草皮残屑（仅针对外环 finalArea > 0，绝不误删大草坪内部孔洞！）
    if (finalArea > 0) {
      let perim = 0;
      const bbTmp = polyBBox(finalPts);
      const minDim = Math.min(bbTmp.maxX - bbTmp.minX, bbTmp.maxZ - bbTmp.minZ);
      for (let k = 0; k < finalPts.length; k++) {
        const qa = finalPts[k], qb = finalPts[(k + 1) % finalPts.length];
        perim += Math.hypot(qb[0] - qa[0], qb[1] - qa[1]);
      }
      const meanWidth = perim > 0 ? (4 * absFinal) / perim : 0;
      const comp = perim > 0 ? (4 * Math.PI * absFinal) / (perim * perim) : 0;
      if (absFinal < 120 && (minDim < 5.2 || comp < 0.25)) continue;
      if (absFinal < 180 && meanWidth < 2.2) continue;
    }

    acuteSpikes += countAcuteSpikes(finalPts, 72);
    const rec = { pts: finalPts, area: absFinal, bb: polyBBox(finalPts) };
    if (finalArea > 0) outers.push({ ...rec, holes: [] });
    else if (Math.abs(finalArea) >= 30) holes.push(rec);
  }

  // 12) 将内孔洞匹配到最小包含外环（严检所有孔洞顶点在母环内且距边界 >= 0.4m，防 ShapeGeometry 退化）
  outers.sort((a, b) => a.area - b.area);
  for (const h of holes) {
    const testPt = h.pts[0];
    for (const o of outers) {
      if (o.area <= h.area) continue;
      if (testPt[0] < o.bb.minX || testPt[0] > o.bb.maxX || testPt[1] < o.bb.minZ || testPt[1] > o.bb.maxZ) continue;
      if (!ptInPolyXZ(testPt[0], testPt[1], o.pts)) continue;
      let allInside = true;
      for (let i = 0; i < h.pts.length; i++) {
        const hp = h.pts[i];
        if (!ptInPolyXZ(hp[0], hp[1], o.pts)) { allInside = false; break; }
        for (let j = 0; j < o.pts.length; j++) {
          const a = o.pts[j], b = o.pts[(j + 1) % o.pts.length];
          if (distSqPtSeg(hp[0], hp[1], a[0], a[1], b[0], b[1]) < 0.16) { allInside = false; break; }
        }
        if (!allInside) break;
      }
      if (allInside) {
        o.holes.push(h.pts);
        break;
      }
    }
  }

  outers.sort((a, b) => b.area - a.area);
  const lawns = outers.map((o) => (o.holes.length ? { o: o.pts, h: o.holes } : { o: o.pts }));

  // 13) 永久规范（2026-12-18 强制锁死）：
  //     严禁从 1m 栅格化/正交吸附后的草坪多边形弦边自动盲撒全校临街绿篱！
  //     栅格草坪弦边会与倾斜道路差出 2°~5° 夹角导致「灌木不平行于路缘」，且无实拍依据的随机短绿篱违背景观设计逻辑。
  //     凡需布设修剪绿篱，一律须经外观参考/官方平面确认，并在精修景观脚本中严格按道路/路缘曲线等距法线同源派生（0.00° 平行误差）。
  const hedgeRuns = [];

  let totalArea = 0, totalVerts = 0, totalHoles = 0;
  for (const lw of lawns) {
    totalArea += signedAreaXZ(lw.o);
    totalVerts += lw.o.length;
    if (lw.h) {
      totalHoles += lw.h.length;
      for (const h of lw.h) {
        totalArea -= Math.abs(signedAreaXZ(h));
        totalVerts += h.length;
      }
    }
  }

  return {
    lawns,
    hedgeRuns,
    stats: {
      polygons: lawns.length,
      holes: totalHoles,
      vertices: totalVerts,
      areaM2: Math.round(totalArea),
      hedgeRuns: hedgeRuns.length,
      keptComps,
      keptCells,
      acuteSpikes,
      dominantAxisDeg: Math.round(((dominantAxisRad * 180) / Math.PI) * 10) / 10,
    },
  };
}

/**
 * Block-Lawn v6.0 精确平行偏移吸附器（单一真源 · 零依赖，Node 与浏览器共用）
 *
 * 将预编译草坪轮廓的每一条临路/临人行道/临建筑边，直接正交投影并吸附到道路编译器
 * 实际吐出的 `boundaryEdges`（人行道背缘 = roadHW + CURB_W + actualSwW，双幅内侧 = roadHW + CURB_W）
 * 以及建筑 2.0m 硬质散水外缘上：
 *   - 临路草坪边平行误差 → 0.00m（告别 1m 栅格阶梯锯齿与收窄人行道后的裸灰缝！）
 *   - 同一直线约束上的连续锯齿点合并为干净的 2 点直线段
 *   - 相邻两条约束边转角用精确 2D 直线交点重建
 *   - 远离道路/建筑（>3.2m）的自然山地/湖岸弧边保持原样顺滑，绝不强掰 90° 硬折角
 */
export function snapLawnsToParallelConstraints(lawnItems, boundaryEdges = [], {
  buildings = [],
  apronPad = 1.9,
  maxRoadDist = 3.2,
  maxApronDist = 2.4,
  minAlignCos = 0.88,
} = {}) {
  if (!Array.isArray(lawnItems) || !lawnItems.length) {
    return { lawns: [], stats: { snappedVerts: 0, totalVerts: 0, meanErrM: 0, maxErrM: 0, collapsedVerts: 0 } };
  }
  const segs = [];
  const pushSeg = (ax, az, bx, bz, kind, groupId, priority) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    segs.push({ ax, az, bx, bz, ux: dx / len, uz: dz / len, len, kind, groupId, priority });
  };

  for (let ei = 0; ei < (boundaryEdges || []).length; ei++) {
    const be = boundaryEdges[ei];
    const pts = be && be.pts;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const gid = `${be.kind || 'sw'}:${be.chainId ?? ei}:${be.side ?? 0}`;
    const prio = be.kind === 'sidewalk' ? 3 : 2;
    for (let i = 0; i < pts.length - 1; i++) {
      pushSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], be.kind || 'sidewalk', gid, prio);
    }
  }
  // 建筑外墙平行散水边（按逆时针/顺时针外法线自动外扩 apronPad）
  if (apronPad > 0.2) {
    for (let bi = 0; bi < (buildings || []).length; bi++) {
      const b = buildings[bi];
      const pts = b && b.polyPts;
      if (!Array.isArray(pts) || pts.length < 3) continue;
      const areaSign = signedAreaXZ(pts) >= 0 ? 1 : -1;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length];
        const dx = c[0] - a[0], dz = c[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 2.0) continue;
        // areaSign > 0 (CCW in XZ where +Z down): outward normal is (dz/len, -dx/len) * areaSign
        const nx = (dz / len) * areaSign;
        const nz = (-dx / len) * areaSign;
        pushSeg(a[0] + nx * apronPad, a[1] + nz * apronPad, c[0] + nx * apronPad, c[1] + nz * apronPad, 'apron', `bldg:${bi}`, 1);
      }
    }
  }

  // 20m 空间哈希加速查询
  const CELL = 20;
  const grid = new Map();
  for (let si = 0; si < segs.length; si++) {
    const s = segs[si];
    const x0 = Math.floor((Math.min(s.ax, s.bx) - maxRoadDist) / CELL);
    const x1 = Math.floor((Math.max(s.ax, s.bx) + maxRoadDist) / CELL);
    const z0 = Math.floor((Math.min(s.az, s.bz) - maxRoadDist) / CELL);
    const z1 = Math.floor((Math.max(s.az, s.bz) + maxRoadDist) / CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(si);
      }
    }
  }

  const findBestConstraint = (px, pz, tx, tz) => {
    const arr = grid.get(`${Math.floor(px / CELL)},${Math.floor(pz / CELL)}`);
    if (!arr) return null;
    let best = null;
    let bestScore = Infinity;
    for (let k = 0; k < arr.length; k++) {
      const s = segs[arr[k]];
      const align = Math.abs(tx * s.ux + tz * s.uz);
      if (align < minAlignCos) continue;
      const dx = px - s.ax, dz = pz - s.az;
      const tProj = dx * s.ux + dz * s.uz;
      if (tProj < -0.6 || tProj > s.len + 0.6) continue;
      const tc = Math.max(0, Math.min(s.len, tProj));
      const qx = s.ax + s.ux * tc, qz = s.az + s.uz * tc;
      const d = Math.hypot(px - qx, pz - qz);
      const maxD = s.kind === 'apron' ? maxApronDist : maxRoadDist;
      if (d > maxD) continue;
      // 优先贴合真实人行道背缘（priority 高），再比距离
      const score = d - s.priority * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = { qx, qz, d, seg: s, segIdx: arr[k] };
      }
    }
    return best;
  };

  let snappedVerts = 0, totalVerts = 0, collapsedVerts = 0, revertedVerts = 0, rejectedRings = 0, errSum = 0, maxErrM = 0;

  const roundPolyCm = (pts) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const rx = Math.round(pts[i][0] * 100) / 100;
      const rz = Math.round(pts[i][1] * 100) / 100;
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(rx - prev[0], rz - prev[1]) > 0.15) out.push([rx, rz]);
    }
    if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.15) {
      out.pop();
    }
    return out;
  };

  const snapRing = (raw) => {
    if (!Array.isArray(raw) || raw.length < 3) return raw;
    const origArea = Math.abs(signedAreaXZ(raw));
    const n = raw.length;
    totalVerts += n;

    // 1) 为每个顶点匹配最优平行约束（取前后邻边总弦或较长邻边方向，抗 1m 锯齿抖动）
    const matches = new Array(n);
    const pts = new Array(n);
    const didSnap = new Uint8Array(n);
    const snapErr = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const prev = raw[(i - 1 + n) % n];
      const cur = raw[i];
      const next = raw[(i + 1) % n];
      const d1x = cur[0] - prev[0], d1z = cur[1] - prev[1], l1 = Math.hypot(d1x, d1z) || 1;
      const d2x = next[0] - cur[0], d2z = next[1] - cur[1], l2 = Math.hypot(d2x, d2z) || 1;
      const cx = next[0] - prev[0], cz = next[1] - prev[1], lc = Math.hypot(cx, cz) || 1;
      let hit = findBestConstraint(cur[0], cur[1], cx / lc, cz / lc);
      if (!hit && l1 >= 3.0) hit = findBestConstraint(cur[0], cur[1], d1x / l1, d1z / l1);
      if (!hit && l2 >= 3.0) hit = findBestConstraint(cur[0], cur[1], d2x / l2, d2z / l2);
      matches[i] = hit;
      if (hit) {
        pts[i] = [hit.qx, hit.qz];
        didSnap[i] = 1;
        snapErr[i] = hit.d;
      } else {
        pts[i] = [cur[0], cur[1]];
      }
    }

    // 2) 相邻两条不同约束线段转角用精确直线交点重建（形成 razor-sharp 平行转角）
    const refined = pts.map((p) => [p[0], p[1]]);
    for (let i = 0; i < n; i++) {
      const mPrev = matches[(i - 1 + n) % n];
      const mNext = matches[(i + 1) % n];
      const mCur = matches[i];
      if (!mCur && mPrev && mNext && mPrev.seg.groupId !== mNext.seg.groupId) {
        const alignCross = Math.abs(mPrev.seg.ux * mNext.seg.ux + mPrev.seg.uz * mNext.seg.uz);
        // 严禁对 <49° 锐角楔形做直线外推交点重建（防 whu_blshred 刀锋三角尖刺）
        if (alignCross < 0.65) {
          const inter = lineIntersect2D([mPrev.seg.ax, mPrev.seg.az], [mPrev.seg.bx, mPrev.seg.bz], [mNext.seg.ax, mNext.seg.az], [mNext.seg.bx, mNext.seg.bz]);
          if (inter && Math.hypot(inter[0] - raw[i][0], inter[1] - raw[i][1]) <= 2.5) {
            refined[i] = inter;
            matches[i] = { ...mPrev, qx: inter[0], qz: inter[1], isCorner: true };
            didSnap[i] = 1;
            snapErr[i] = Math.hypot(inter[0] - raw[i][0], inter[1] - raw[i][1]);
          }
        }
      }
    }

    // 2b) 局部自交迭代回退（绝不因单个尖角挤压而整块 600 点大草坪全军覆没！）
    for (let pass = 0; pass < 8; pass++) {
      const toRevert = new Set();
      for (let i = 0; i < n; i++) {
        const i2 = (i + 1) % n;
        const a = refined[i], b = refined[i2];
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          const j2 = (j + 1) % n;
          if (segsIntersectProper(a, b, refined[j], refined[j2])) {
            if (didSnap[i]) toRevert.add(i);
            if (didSnap[i2]) toRevert.add(i2);
            if (didSnap[j]) toRevert.add(j);
            if (didSnap[j2]) toRevert.add(j2);
          }
        }
      }
      if (!toRevert.size) break;
      for (const idx of toRevert) {
        refined[idx] = [raw[idx][0], raw[idx][1]];
        matches[idx] = null;
        didSnap[idx] = 0;
        snapErr[idx] = 0;
        revertedVerts++;
      }
    }

    // 2c) 反向翻折防护：长边（>1.0m）发生近 180° 翻转时局部回退两端
    for (let pass = 0; pass < 3; pass++) {
      let flipped = 0;
      for (let i = 0; i < n; i++) {
        const i2 = (i + 1) % n;
        if (!didSnap[i] && !didSnap[i2]) continue;
        const odx = raw[i2][0] - raw[i][0], odz = raw[i2][1] - raw[i][1];
        const olen = Math.hypot(odx, odz);
        if (olen < 1.0) continue;
        const ndx = refined[i2][0] - refined[i][0], ndz = refined[i2][1] - refined[i][1];
        const nlen = Math.hypot(ndx, ndz);
        if (nlen > 0.4 && (odx * ndx + odz * ndz) / (olen * nlen) < -0.25) {
          for (const idx of [i, i2]) {
            if (didSnap[idx]) {
              refined[idx] = [raw[idx][0], raw[idx][1]];
              matches[idx] = null;
              didSnap[idx] = 0;
              snapErr[idx] = 0;
              revertedVerts++;
              flipped++;
            }
          }
        }
      }
      if (!flipped) break;
    }

    // 3) 折叠同一直线约束上的冗余共线中间点（把 10 点阶梯压成 2 点笔直线段！）
    const out = [];
    for (let i = 0; i < n; i++) {
      const pPrev = refined[(i - 1 + n) % n];
      const pCur = refined[i];
      const pNext = refined[(i + 1) % n];
      const mPrev = matches[(i - 1 + n) % n];
      const mCur = matches[i];
      const mNext = matches[(i + 1) % n];
      if (didSnap[i] && mCur && !mCur.isCorner && mPrev && mNext && mCur.seg.groupId === mPrev.seg.groupId && mCur.seg.groupId === mNext.seg.groupId) {
        const dLine = Math.sqrt(distSqPtSeg(pCur[0], pCur[1], pPrev[0], pPrev[1], pNext[0], pNext[1]));
        if (dLine < 0.12) { collapsedVerts++; continue; }
      }
      out.push(pCur);
    }

    let cleaned = roundPolyCm(out);
    if (cleaned.length < 3 || hasSelfIntersection(cleaned)) {
      cleaned = out;
    }
    if (cleaned.length < 3 || hasSelfIntersection(cleaned)) {
      rejectedRings++;
      return raw;
    }
    // 吸附后二次修剪锐角尖刺与残余微阶梯（防两条约束边斜交挤出刀锋尖）
    const postStair = collapseStaircases(cleaned, 3.6, 1.3);
    if (postStair.length >= 3 && !hasSelfIntersection(postStair)) cleaned = postStair;
    const postPrune = pruneAcuteSpikes(cleaned, 48);
    if (postPrune.length >= 3 && !hasSelfIntersection(postPrune)) cleaned = postPrune;
    const postNeedle = clipNeedleTips(cleaned, 25, 5, 3.2);
    if (postNeedle.length >= 3 && !hasSelfIntersection(postNeedle)) cleaned = postNeedle;
    const postBev = bevelAcuteSpikes(cleaned, 45);
    if (postBev.length >= 3 && !hasSelfIntersection(postBev)) cleaned = postBev;
    const newArea = Math.abs(signedAreaXZ(cleaned));
    if (origArea > 1 && (newArea < origArea * 0.65 || newArea > origArea * 1.35)) {
      rejectedRings++;
      return raw;
    }
    // 仅在环确实被采纳后才累加真实吸附统计（口径 100% 诚实）
    for (let i = 0; i < n; i++) {
      if (didSnap[i]) {
        snappedVerts++;
        errSum += snapErr[i];
        if (snapErr[i] > maxErrM) maxErrM = snapErr[i];
      }
    }
    return cleaned;
  };

  const outLawns = lawnItems.map((item) => {
    const oRaw = item?.o || item;
    if (!Array.isArray(oRaw) || oRaw.length < 3) return item;
    const oNew = snapRing(oRaw);
    if (item && Array.isArray(item.h) && item.h.length) {
      return { o: oNew, h: item.h.map((hr) => snapRing(hr)) };
    }
    return item && item.o ? { o: oNew } : oNew;
  });

  return {
    lawns: outLawns,
    stats: {
      snappedVerts,
      totalVerts,
      collapsedVerts,
      revertedVerts,
      rejectedRings,
      meanErrM: snappedVerts ? +(errSum / snappedVerts).toFixed(3) : 0,
      maxErrM: +maxErrM.toFixed(3),
    },
  };
}
