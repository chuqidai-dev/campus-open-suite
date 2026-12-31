/**
 * 开源 3D 校园/虚拟地图工具包 · 建筑与空间常识逻辑校验规则库（spatial_logic_rules.mjs v1.0）
 *
 * 专治 3D 建模中肉眼易漏的“反常识工程与空间缺陷”，既可供 Gate 2A 静态 CAD Plan 毫秒级校验，
 * 也可供 Gate 2B（tools/logic_gate.mjs）在真实 WebGL 3D 场景中复核：
 *   1. ROAD_POLYGONAL_KINK           ：道路/步径出现尖锐多边形硬折角（非路口转角 > 34° 或采样点过稀）
 *   2. PATH_DEAD_END_STRICT          ：步径端头未真实接驳路网/广场/桥/门（收紧严口容差，杜绝 3.5m 放过断头桩）
 *   3. PATH_ENDS_AT_BLANK_WALL       ：道路/步径尽头顶死在无出入口门洞的建筑实墙上
 *   4. PATH_OVERSHOOTS_ASPHALT       ：步道端头过冲刺入车行道沥青路面（应严止于人行道带外缘/中线，绝不扎进机动车道）
 *   5. ROAD_GRAPH_UNREACHABLE        ：图论 BFS 全局可达性检测（从主入口无法连续步行抵达建筑/桥/广场孤岛）
 *   6. PLATFORM_OVERLAPS_ROAD        ：景观平台/挑台与道路平面大面积重叠穿插（应为边缘相切贴合而非压路重叠）
 *   7. TREE_ON_HARDSCAPE_NO_PIT      ：乔木直接长在硬质铺装/道路上却无树池（须补树池或移回绿地）
 *   8. PROP_IN_ROAD_OR_WATER         ：路灯/垃圾桶/长椅/导视牌落进机动车道、入口车道或河湖水面中
 *   9. INTERSECTION_NO_ROUNDED_CORNER：十字路口/丁字路口/车行出入口人行道未做圆角倒角（严禁 90° 硬切或截断缺口）
 *  10. GREENERY_OFF_CENTER           ：受限空间（环形屋顶/方形庭院/广场槽）内绿化带边距不对称偏心
 *  11. PATH_HALF_DEAD_END            ：步径全幅双角半断头路（一角落硬地、另一角悬出草坪 > 0.42m）
 *  12. PATH_OVERLAPS_FACILITY        ：步道/车道/车行道与运动球场/围网设施重叠穿插
 *  13. BRIDGE_ABUTMENT_OVEREXTENDS_LAND：跨河桥台/护栏越出真实水岸线 > 7.5m 伸上干地人行道/草坪
 *  14. BENCH_OFF_PATH_OR_MISALIGNED  ：公园长椅远离步道草坪中央漂浮或与最近步道切线偏角 > 22°
 *  15. BUILDING_ENTRANCE_NO_PATH     ：登记主入口的建筑门前 5.5m 无任何步道/广场接入
 *  16. PLAZA_CIRCLE_CHOPS_RECT_OR_BRIDGE：实体圆盘广场硬叠桥梁或矩形广场边界导致圆环被切半
 */

function distPtSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export function distPtPolyline(px, pz, pts, closed = false) {
  if (!pts || pts.length < 2) return Infinity;
  let best = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = distPtSeg(px, pz, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

export function pointInPolyXZ(px, pz, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]; const zi = poly[i][1];
    const xj = poly[j][0]; const zj = poly[j][1];
    const intersect = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * 1) 道路/步径多边形硬折角检测（防曲线变生硬多边形！）
 *   对任意标为曲线（或含 >= 3 点的连续路径）计算每处内角偏折，若出现 > maxTurnDeg 的无圆角尖折角则告警/报错。
 */
export function auditPolylineSmoothness(polylines = [], { maxTurnDeg = 36, minPtsPer100m = 6 } = {}) {
  const errors = [];
  const warnings = [];

  for (const pl of polylines) {
    const pts = pl.sampled || pl.pts || [];
    if (pts.length < 3) continue;
    if (pl.intentionalPolygonal) continue;

    let totalLen = 0;
    let sharpCount = 0;
    let maxDeg = 0;
    let worstPt = null;

    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const ux = b[0] - a[0]; const uz = b[1] - a[1];
      const vx = c[0] - b[0]; const vz = c[1] - b[1];
      const lu = Math.hypot(ux, uz);
      const lv = Math.hypot(vx, vz);
      totalLen += lu;
      if (lu < 0.8 || lv < 0.8) continue;
      const cos = Math.max(-1, Math.min(1, (ux * vx + uz * vz) / (lu * lv)));
      const deg = (Math.acos(cos) * 180) / Math.PI;
      if (deg > maxDeg) { maxDeg = deg; worstPt = b; }
      if (deg > maxTurnDeg) sharpCount++;
    }
    totalLen += Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]);

    // 明显生硬折角（> 52° 为硬错误；36°~52° 为偏生硬预警）
    if (maxDeg > 52) {
      errors.push({
        code: 'ROAD_POLYGONAL_KINK',
        id: pl.id || 'unnamed_path',
        detail: `${pl.id} 存在生硬多边形折角 ${maxDeg.toFixed(1)}° @ (${worstPt[0].toFixed(1)}, ${worstPt[1].toFixed(1)})，请改用平滑样条或补圆角过渡`,
      });
    } else if (sharpCount > 0) {
      warnings.push({
        code: 'ROAD_SHARP_TURN_WARN',
        id: pl.id || 'unnamed_path',
        detail: `${pl.id} 有 ${sharpCount} 处偏急折角（最大 ${maxDeg.toFixed(1)}°），建议加密控制点或增设圆角 R≥5m`,
      });
    }

    // 长曲线道路控制点极度稀疏（呈现折线多边形感）
    if (!pl.sampled && totalLen > 60 && pts.length < Math.ceil((totalLen / 100) * minPtsPer100m)) {
      warnings.push({
        code: 'ROAD_SPARSE_POLYGON',
        id: pl.id || 'unnamed_path',
        detail: `${pl.id} 总长 ${totalLen.toFixed(0)}m 仅 ${pts.length} 个点，易呈多边形折线，建议加密采样`,
      });
    }
  }
  return { errors, warnings };
}


/**
 * 2) 严格防断头路 + 尽头撞无门实墙 + 图论 BFS 全局可达性检测
 */
export function auditRoadNetworkLogic({
  roads = [],      // [{ id, sampled|pts, width, sidewalkW }]
  internalDrives = [], // [{ id, sampled|pts, width }]
  paths = [],      // [{ id, sampled|pts, width }]
  bridges = [],    // [{ id, endA, endB }]
  buildings = [],  // [{ id, minX, maxX, minZ, maxZ, doors?: [[x,z], ...] }]
  plazas = [],     // [{ id, cx, cz, radius, poly?, minX?, maxX?, minZ?, maxZ? }]
  stoneTerraces = [], // [{ id, startXZ, endXZ, width }]
  waterPolys = [], // [ [[x,z], ...] ]
  strictTol = 1.6, // 严格接驳容差（大幅收紧原 3.5m 宽松缝隙！）
} = {}) {
  const errors = [];
  const warnings = [];

  const allRoadPts = roads.map((r) => ({
    ...r,
    line: r.sampled || r.pts || [],
    asphaltHalfW: (r.width || 6) * 0.5,
    halfW: (r.width || 6) * 0.5 + (r.sidewalkW || 0),
  }));
  const allDrivePts = internalDrives.map((d) => ({
    ...d,
    line: d.sampled || d.pts || [],
    asphaltHalfW: (d.width || 4.8) * 0.5,
    halfW: (d.width || 4.8) * 0.5,
  }));
  const allPathPts = paths.map((p) => ({ ...p, line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 }));
  const allDoors = [];
  for (const b of buildings) {
    if (Array.isArray(b.doors)) {
      for (const d of b.doors) allDoors.push({ bldgId: b.id, x: d[0], z: d[1] });
    }
  }

  function endpointCorners(line, isStart, halfW) {
    if (!line || line.length < 2) return null;
    const pt = isStart ? line[0] : line[line.length - 1];
    const nxt = isStart ? line[1] : line[line.length - 2];
    const dx = pt[0] - nxt[0];
    const dz = pt[1] - nxt[1];
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len;
    const pz = dx / len;
    return {
      pt,
      cL: [pt[0] + px * halfW, pt[1] + pz * halfW],
      cR: [pt[0] - px * halfW, pt[1] - pz * halfW],
    };
  }

  function plazaDist(x, z, pl) {
    if (Array.isArray(pl.poly) && pl.poly.length >= 3) {
      return pointInPolyXZ(x, z, pl.poly) ? 0 : distPtPolyline(x, z, pl.poly, true);
    }
    if (pl.minX != null && pl.maxX != null && pl.minZ != null && pl.maxZ != null) {
      const dx = Math.max(0, pl.minX - x, x - pl.maxX);
      const dz = Math.max(0, pl.minZ - z, z - pl.maxZ);
      return Math.hypot(dx, dz);
    }
    return Math.max(0, Math.hypot(x - (pl.cx ?? 0), z - (pl.cz ?? 0)) - (pl.radius || 8));
  }

  const terraceRects = (stoneTerraces || []).filter((st) => st.startXZ && st.endXZ).map((st) => {
    const dx = st.endXZ[0] - st.startXZ[0];
    const dz = st.endXZ[1] - st.startXZ[1];
    const len = Math.hypot(dx, dz) || 1;
    return {
      id: st.id || 'stone_terrace',
      cx: (st.startXZ[0] + st.endXZ[0]) * 0.5,
      cz: (st.startXZ[1] + st.endXZ[1]) * 0.5,
      ux: dx / len, uz: dz / len,
      nx: -dz / len, nz: dx / len,
      halfL: len * 0.5,
      halfW: (st.width || 6) * 0.5,
    };
  });

  function terraceDist(x, z, tr) {
    const rx = x - tr.cx;
    const rz = z - tr.cz;
    const lx = rx * tr.ux + rz * tr.uz;
    const lz = rx * tr.nx + rz * tr.nz;
    const dx = Math.max(0, Math.abs(lx) - tr.halfL);
    const dz = Math.max(0, Math.abs(lz) - tr.halfW);
    return Math.hypot(dx, dz);
  }

  function distToHardscape(x, z, selfId) {
    let best = Infinity;
    for (const pl of plazas) {
      const d = plazaDist(x, z, pl);
      if (d < best) best = d;
    }
    for (const r of allRoadPts) {
      if (r.id === selfId || r.line.length < 2) continue;
      const d = Math.max(0, distPtPolyline(x, z, r.line) - r.halfW);
      if (d < best) best = d;
    }
    for (const dDr of allDrivePts) {
      if (dDr.id === selfId || dDr.line.length < 2) continue;
      const d = Math.max(0, distPtPolyline(x, z, dDr.line) - dDr.halfW);
      if (d < best) best = d;
    }
    for (const p of allPathPts) {
      if (p.id === selfId || p.line.length < 2) continue;
      const d = Math.max(0, distPtPolyline(x, z, p.line) - p.halfW);
      if (d < best) best = d;
    }
    for (const br of bridges) {
      if (br.endA && br.endB) {
        const d = Math.max(0, distPtSeg(x, z, br.endA[0], br.endA[1], br.endB[0], br.endB[1]) - (br.width || 6) * 0.5);
        if (d < best) best = d;
      }
    }
    for (const tr of terraceRects) {
      const d = terraceDist(x, z, tr);
      if (d < best) best = d;
    }
    for (const dr of allDoors) {
      const d = Math.max(0, Math.hypot(x - dr.x, z - dr.z) - 2.0);
      if (d < best) best = d;
    }
    return best;
  }

  function classifyEndpoint(pt, selfId) {
    const [x, z] = pt;
    // 是否直接扎进水体悬崖
    for (const wp of waterPolys) {
      if (pointInPolyXZ(x, z, wp)) return { ok: false, reason: 'INTO_WATER' };
    }
    // 接桥梁端头
    for (const br of bridges) {
      if (br.endA && Math.hypot(x - br.endA[0], z - br.endA[1]) <= strictTol + 1.2) return { ok: true, target: `bridge:${br.id}` };
      if (br.endB && Math.hypot(x - br.endB[0], z - br.endB[1]) <= strictTol + 1.2) return { ok: true, target: `bridge:${br.id}` };
    }
    // 接已知建筑门洞
    for (const dr of allDoors) {
      if (Math.hypot(x - dr.x, z - dr.z) <= strictTol + 2.0) return { ok: true, target: `door:${dr.bldgId}` };
    }
    // 接另一条步径
    for (const p of allPathPts) {
      if (p.id === selfId || p.line.length < 2) continue;
      if (distPtPolyline(x, z, p.line) <= p.halfW + strictTol) return { ok: true, target: `path:${p.id}`, hitPath: p };
    }
    // 接主干道人行道边线（严格收紧，防止离路边 3m 多的断头桩蒙混过关！）
    for (const r of allRoadPts) {
      if (r.id === selfId || r.line.length < 2) continue;
      if (distPtPolyline(x, z, r.line) <= r.halfW + strictTol) return { ok: true, target: `road:${r.id}`, hitRoad: r };
    }
    // 接校内车行道
    for (const d of allDrivePts) {
      if (d.id === selfId || d.line.length < 2) continue;
      if (distPtPolyline(x, z, d.line) <= d.halfW + strictTol) return { ok: true, target: `drive:${d.id}`, hitDrive: d };
    }
    // 接明确广场（优先用真实 poly/AABB，避免用超大外接圆掩盖斜角半断头！）
    for (const pl of plazas) {
      if (plazaDist(x, z, pl) <= strictTol) return { ok: true, target: `plaza:${pl.id}`, hitPlaza: pl };
    }
    // 接干石阶梯观景台端头
    for (const tr of terraceRects) {
      if (terraceDist(x, z, tr) <= strictTol) return { ok: true, target: `terrace:${tr.id}` };
    }
    // 检查是否顶死在无门建筑外墙上！
    for (const b of buildings) {
      if (b.minX == null) continue;
      const nearX = Math.max(b.minX, Math.min(b.maxX, x));
      const nearZ = Math.max(b.minZ, Math.min(b.maxZ, z));
      const dWall = Math.hypot(x - nearX, z - nearZ);
      if (dWall <= 2.4) {
        const hasDoorNearby = (b.doors || []).some((d) => Math.hypot(x - d[0], z - d[1]) <= 4.5);
        if (!hasDoorNearby) return { ok: false, reason: `BLANK_WALL:${b.id}` };
        return { ok: true, target: `door:${b.id}` };
      }
    }
    return { ok: false, reason: 'DEAD_END' };
  }

  // 构建图论连通邻接表（道路 + 内部车道 + 步径 + 桥梁）
  const nodes = [];
  for (const r of allRoadPts) nodes.push({ id: `road:${r.id}`, kind: 'road', line: r.line, halfW: r.halfW });
  for (const d of allDrivePts) nodes.push({ id: `drive:${d.id}`, kind: 'drive', line: d.line, halfW: d.halfW });
  for (const p of allPathPts) nodes.push({ id: `path:${p.id}`, kind: 'path', line: p.line, halfW: p.halfW });
  for (const br of bridges) {
    if (br.endA && br.endB) nodes.push({ id: `bridge:${br.id}`, kind: 'bridge', line: [br.endA, br.endB], halfW: 2.5 });
  }

  for (const p of allPathPts) {
    if (p.line.length < 2) continue;
    const sRes = classifyEndpoint(p.line[0], p.id);
    const eRes = classifyEndpoint(p.line[p.line.length - 1], p.id);
    for (const [endTag, isStart, pt, res] of [
      ['起点', true, p.line[0], sRes],
      ['终点', false, p.line[p.line.length - 1], eRes],
    ]) {
      const ec = endpointCorners(p.line, isStart, p.halfW);

      // ★ 检查 1：步道端头是否过冲刺入机动车道沥青内部（人行步道只能止于人行道带，严禁冲进沥青机动车道！）
      for (const r of allRoadPts) {
        if (r.line.length < 2) continue;
        const dCenter = distPtPolyline(pt[0], pt[1], r.line);
        const dMinCorner = ec
          ? Math.min(dCenter, distPtPolyline(ec.cL[0], ec.cL[1], r.line), distPtPolyline(ec.cR[0], ec.cR[1], r.line))
          : dCenter;
        if (dMinCorner < r.asphaltHalfW - 0.15) {
          const invade = r.asphaltHalfW - dMinCorner;
          errors.push({
            code: 'PATH_OVERSHOOTS_ASPHALT',
            id: p.id,
            detail: `步道 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 过冲刺入车行道 ${r.id} 沥青路面 ${invade.toFixed(2)}m（应严止于人行道外侧缘！）`,
          });
          break;
        }
      }

      // ★ 检查 2：斜交丁字口双角端头缺口（一角进主道、另一角悬在草坪露三角缺口 / 断角！）
      if (res.ok && res.hitPath && ec) {
        const hp = res.hitPath;
        const dL = distPtPolyline(ec.cL[0], ec.cL[1], hp.line);
        const dR = distPtPolyline(ec.cR[0], ec.cR[1], hp.line);
        const dMin = Math.min(dL, dR);
        const dMax = Math.max(dL, dR);
        // 仅当未同时落在某个广场内，且端头一角切入另一条步径而另一角悬露在步径边缘之外 > 0.14m 时报断角缺口！
        const inPlaza = plazas.some((pl) => Math.hypot(pt[0] - pl.cx, pt[1] - pl.cz) <= (pl.radius || 8) + 1.0);
        if (!inPlaza && dMin <= hp.halfW + 0.05 && dMax > hp.halfW + 0.14) {
          errors.push({
            code: 'PATH_OBLIQUE_T_NOTCH',
            id: p.id,
            detail: `步道 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 斜交 ${hp.id} 时端头平切露三角缺口（内角距轴 ${dMin.toFixed(2)}m、外角悬露 ${(dMax - hp.halfW).toFixed(2)}m），请延伸至主步径中轴或改斜切/圆角收口`,
          });
        }
      }

      // ★ 检查 2B（v4.1 硬拦）：全幅双角半断头路检测（一侧角点落硬地、另一侧角点悬出草坪 > 0.42m，专治斜插广场/人行道角点！）
      if (res.ok && ec) {
        const dL = distToHardscape(ec.cL[0], ec.cL[1], p.id);
        const dR = distToHardscape(ec.cR[0], ec.cR[1], p.id);
        const dMin = Math.min(dL, dR);
        const dMax = Math.max(dL, dR);
        if (dMax > 0.42 && (dMax - dMin >= 0.30 || dMin <= 0.35 || (dL > 0.42 && dR > 0.42))) {
          errors.push({
            code: 'PATH_HALF_DEAD_END',
            id: p.id,
            detail: `步道 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 接驳 ${res.target} 呈半断头路（双角距硬地 ${dMin.toFixed(2)}m / ${dMax.toFixed(2)}m），请改顺滑连续绕行或正交全幅焊入硬地边界！`,
          });
        }
      }

      if (res.ok) continue;
      if (res.reason.startsWith('BLANK_WALL:')) {
        errors.push({
          code: 'PATH_ENDS_AT_BLANK_WALL',
          id: p.id,
          detail: `步径 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 顶死在建筑 ${res.reason.slice(11)} 无门实墙上，请补开门洞/门廊或改道接通主路`,
        });
      } else if (res.reason === 'INTO_WATER') {
        errors.push({
          code: 'PATH_DEAD_END_INTO_WATER',
          id: p.id,
          detail: `步径 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 直接扎进水域无亲水平台或桥梁衔接`,
        });
      } else {
        errors.push({
          code: 'PATH_DEAD_END_STRICT',
          id: p.id,
          detail: `步径 ${p.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) 为断头路（${strictTol}m 严口内未接通道路/桥梁/广场/门洞）`,
        });
      }
    }
  }

  // BFS 连通分量分析（检查是否存在孤岛断网路网）
  if (nodes.length >= 2) {
    const adj = new Map(nodes.map((n) => [n.id, new Set()]));
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]; const b = nodes[j];
        const tol = a.halfW + b.halfW + strictTol + 1.2;
        let connected = false;
        for (let k = 0; k < a.line.length; k++) {
          if (distPtPolyline(a.line[k][0], a.line[k][1], b.line) <= tol) { connected = true; break; }
        }
        if (!connected && a.line.length > 1) {
          const last = a.line[a.line.length - 1];
          if (distPtPolyline(last[0], last[1], b.line) <= tol) connected = true;
        }
        if (connected) {
          adj.get(a.id).add(b.id);
          adj.get(b.id).add(a.id);
        }
      }
    }
    const visited = new Set();
    const components = [];
    for (const n of nodes) {
      if (visited.has(n.id)) continue;
      const comp = [];
      const q = [n.id];
      visited.add(n.id);
      while (q.length) {
        const cur = q.shift();
        comp.push(cur);
        for (const nxt of adj.get(cur)) {
          if (!visited.has(nxt)) { visited.add(nxt); q.push(nxt); }
        }
      }
      components.push(comp);
    }
    if (components.length > 1) {
      components.sort((a, b) => b.length - a.length);
      for (let c = 1; c < components.length; c++) {
        warnings.push({
          code: 'ROAD_GRAPH_UNREACHABLE',
          id: components[c][0],
          detail: `发现孤立不可达路网子图（含 ${components[c].length} 段：${components[c].slice(0, 4).join(', ')}），与主路网未连通`,
        });
      }
    }
  }

  return { errors, warnings };
}


/**
 * 3) 景观平台/挑台与道路重叠检查（平台应贴着道路边缘相切，而非大面积压路重叠！）
 */
export function auditPlatformRoadRelations({ platforms = [], roads = [] } = {}) {
  const errors = [];
  const warnings = [];
  for (const pf of platforms) {
    const cx = pf.cx ?? ((pf.minX + pf.maxX) * 0.5);
    const cz = pf.cz ?? ((pf.minZ + pf.maxZ) * 0.5);
    const rEff = pf.radius ?? (Math.min(Math.abs((pf.maxX - pf.minX) || 4), Math.abs((pf.maxZ - pf.minZ) || 4)) * 0.5);
    for (const rd of roads) {
      const line = rd.sampled || rd.pts || [];
      if (line.length < 2) continue;
      const rdHalf = (rd.width || 6) * 0.5;
      const d = distPtPolyline(cx, cz, line);
      // 平台侵入车行道内部 > 0.65m（非贴边衔接而是压路重叠！）
      if (d < rdHalf + rEff - 0.65) {
        const overlap = (rdHalf + rEff) - d;
        errors.push({
          code: 'PLATFORM_OVERLAPS_ROAD',
          id: pf.id || 'platform',
          detail: `景观平台 ${pf.id} 与道路 ${rd.id} 平面重叠侵入 ${overlap.toFixed(2)}m（平台应贴着道路边缘衔接，而非与道路重叠共面）`,
        });
      }
    }
  }
  return { errors, warnings };
}


/**
 * 4) 硬质铺装上的树无树池检测（树真的长在花岗岩地砖上吗？有则补树池，无则移回绿地！）
 */
export function auditTreesOnHardscape({ trees = [], roads = [], plazas = [], lawns = [], treePits = [] } = {}) {
  const errors = [];
  const warnings = [];
  for (const tr of trees) {
    const [tx, tz] = Array.isArray(tr) ? tr : [tr.x, tr.z];
    if (lawns.some((lw) => pointInPolyXZ(tx, tz, lw.sampled || lw.outerPts || lw))) continue;
    const hasPit = treePits.some((pit) => Math.hypot(tx - pit.x, tz - pit.z) <= (pit.radius || 1.4));
    if (hasPit) continue;

    // 落在车行道中 = 绝对错误
    const hitRoad = roads.find((rd) => distPtPolyline(tx, tz, rd.sampled || rd.pts || []) <= (rd.width || 6) * 0.5 + 0.25);
    if (hitRoad) {
      errors.push({
        code: 'TREE_IN_VEHICLE_ROAD',
        id: tr.id || `tree(${tx.toFixed(1)},${tz.toFixed(1)})`,
        detail: `乔木 (${tx.toFixed(1)}, ${tz.toFixed(1)}) 落入车行道 ${hitRoad.id} 范围内，请移出道路！`,
      });
      continue;
    }
    // 落在广场硬质铺装上且无树池
    const hitPlaza = plazas.find((pl) =>
      pl.poly ? pointInPolyXZ(tx, tz, pl.poly) : (tx >= pl.minX && tx <= pl.maxX && tz >= pl.minZ && tz <= pl.maxZ)
    );
    if (hitPlaza) {
      warnings.push({
        code: 'TREE_ON_HARDSCAPE_NO_PIT',
        id: tr.id || `tree(${tx.toFixed(1)},${tz.toFixed(1)})`,
        detail: `乔木 (${tx.toFixed(1)}, ${tz.toFixed(1)}) 直接长在硬质铺装 ${hitPlaza.id} 上且未配树池（请核实实景：若真有树则补充石缘树池+泥土，否则移回绿地）`,
      });
    }
  }
  return { errors, warnings };
}


function segIntersectXZ(a, b, c, d) {
  const rX = b[0] - a[0]; const rZ = b[1] - a[1];
  const sX = d[0] - c[0]; const sZ = d[1] - c[1];
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = c[0] - a[0]; const qpz = c[1] - a[1];
  const t = (qpx * sZ - qpz * sX) / denom;
  const u = (qpx * rZ - qpz * rX) / denom;
  if (t > 0.03 && t < 0.97 && u > 0.03 && u < 0.97) {
    const lr = Math.hypot(rX, rZ) || 1;
    const ls = Math.hypot(sX, sZ) || 1;
    const sinA = Math.abs(denom) / (lr * ls);
    return { x: a[0] + t * rX, z: a[1] + t * rZ, sinAngle: sinA };
  }
  return null;
}

/**
 * 5) 十字路口 / 丁字路口 / 车行入口人行道圆角硬校验（所有路口人行道必须做圆角倒角，严禁 90° 硬切！）
 */
export function auditIntersectionRoundedCorners({
  roads = [],
  internalDrives = [],
  roundedCorners = [], // [{ x, z, radius }] 或 [{ cx, cz, r }]
  minRadius = 3.5,
  minDriveRadius = 2.0,
} = {}) {
  const errors = [];
  const warnings = [];

  const vehRoads = roads
    .filter((r) => !r.isElevated && !r.noIntersection && (r.width || 6) >= 7.0)
    .map((r) => ({ ...r, line: r.sampled || r.pts || [], halfW: (r.width || 6) * 0.5 }));
  const drives = internalDrives
    .filter((d) => !d.noIntersection)
    .map((d) => ({ ...d, line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 }));

  const junctions = [];
  const pushUnique = (x, z, kind, label, minR) => {
    if (junctions.some((j) => Math.hypot(j.x - x, j.z - z) < 11.0)) return;
    junctions.push({ x, z, kind, label, minR });
  };

  // A. 主干道 × 主干道（十字交叉 + 丁字交汇）
  for (let i = 0; i < vehRoads.length; i++) {
    for (let j = i + 1; j < vehRoads.length; j++) {
      const a = vehRoads[i]; const b = vehRoads[j];
      let foundCross = false;
      for (let ia = 0; ia < a.line.length - 1 && !foundCross; ia++) {
        for (let ib = 0; ib < b.line.length - 1; ib++) {
          const hit = segIntersectXZ(a.line[ia], a.line[ia + 1], b.line[ib], b.line[ib + 1]);
          if (hit && hit.sinAngle >= 0.42) {
            pushUnique(hit.x, hit.z, 'cross', `${a.id} × ${b.id}`, minRadius);
            foundCross = true;
            break;
          }
        }
      }
      if (!foundCross) {
        const tol = a.halfW + b.halfW + 3.0;
        for (const pt of [a.line[0], a.line[a.line.length - 1]]) {
          if (pt && distPtPolyline(pt[0], pt[1], b.line) <= tol) {
            pushUnique(pt[0], pt[1], 'tee', `${a.id} 丁字接 ${b.id}`, minRadius);
          }
        }
        for (const pt of [b.line[0], b.line[b.line.length - 1]]) {
          if (pt && distPtPolyline(pt[0], pt[1], a.line) <= tol) {
            pushUnique(pt[0], pt[1], 'tee', `${b.id} 丁字接 ${a.id}`, minRadius);
          }
        }
      }
    }
  }

  // B. 校内车行道 × 主干道（车行入口丁字口）
  for (const dr of drives) {
    if (dr.line.length < 2) continue;
    for (const rd of vehRoads) {
      const tol = dr.halfW + rd.halfW + (rd.sidewalkW || 2.0) + 2.5;
      for (const pt of [dr.line[0], dr.line[dr.line.length - 1]]) {
        if (distPtPolyline(pt[0], pt[1], rd.line) <= tol) {
          pushUnique(pt[0], pt[1], 'drive', `车口 ${dr.id} × ${rd.id}`, minDriveRadius);
        }
      }
    }
  }

  const normCorners = (roundedCorners || []).map((c) => ({
    x: c.x ?? c.cx ?? 0,
    z: c.z ?? c.cz ?? 0,
    r: c.radius ?? c.r ?? 0,
  }));

  for (const j of junctions) {
    const needCount = j.kind === 'cross' ? 4 : 2;
    const hits = normCorners.filter((c) => Math.hypot(c.x - j.x, c.z - j.z) <= Math.max(16.0, c.r + 12.0));
    const validHits = hits.filter((c) => c.r >= j.minR);
    if (validHits.length < needCount) {
      errors.push({
        code: 'INTERSECTION_NO_ROUNDED_CORNER',
        id: j.label,
        detail: `${j.label} @ (${j.x.toFixed(1)}, ${j.z.toFixed(1)}) 仅配 ${validHits.length}/${needCount} 处 R≥${j.minR}m 路口人行道圆角（所有十字/丁字/车口人行道必须做圆角倒角，严禁 90° 硬切）`,
      });
    }
  }
  return { errors, warnings, junctions };
}

/**
 * 6) 街具/路灯误插车行道与内部车道校验
 */
export function auditPropsInRoads({ props = [], roads = [], internalDrives = [] } = {}) {
  const errors = [];
  const allCarriageways = [
    ...roads.map((r) => ({ id: r.id || 'road', line: r.sampled || r.pts || [], halfW: (r.width || 6) * 0.5 })),
    ...internalDrives.map((d) => ({ id: d.id || 'drive', line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 })),
  ];
  for (const pr of props) {
    const px = pr.x ?? pr[0];
    const pz = pr.z ?? pr[1];
    if (typeof px !== 'number' || typeof pz !== 'number') continue;
    for (const cw of allCarriageways) {
      if (cw.line.length < 2) continue;
      const d = distPtPolyline(px, pz, cw.line);
      if (d < cw.halfW + 0.08) {
        errors.push({
          code: 'PROP_IN_VEHICLE_ROAD',
          id: pr.id || pr.kind || 'prop',
          detail: `街具/路灯 ${pr.id || pr.kind || 'prop'} @ (${px.toFixed(1)}, ${pz.toFixed(1)}) 直接落进车行道 ${cw.id} 路面（距中线 ${d.toFixed(2)}m < 半宽 ${cw.halfW.toFixed(2)}m），请外移至人行道或避让路口！`,
        });
        break;
      }
    }
  }
  return { errors };
}

/**
 * 7) 受限空间内绿化居中对称校验（环形屋顶绿地 / 庭院绿地 / 广场花池）
 */
export function auditGreeneryCentering({ annularGreenery = [], framedGreenery = [] } = {}) {
  const errors = [];
  const warnings = [];
  for (const ag of annularGreenery) {
    if (ag.intentionalAsymmetric) continue;
    const mIn = ag.rIn - ag.hostRIn;
    const mOut = ag.hostROut - ag.rOut;
    const diff = Math.abs(mIn - mOut);
    if (diff > 0.22) {
      errors.push({
        code: 'GREENERY_OFF_CENTER',
        id: ag.id || 'annular_lawn',
        detail: `环形绿化 ${ag.id} 径向未居中：内留白 ${mIn.toFixed(2)}m vs 外留白 ${mOut.toFixed(2)}m（差值 ${diff.toFixed(2)}m > 0.22m），请令内外留白对称相等`,
      });
    }
    if (typeof ag.expectedMidA === 'number' && typeof ag.startA === 'number' && typeof ag.endA === 'number') {
      const midA = (ag.startA + ag.endA) * 0.5;
      const angDiffDeg = Math.abs(((midA - ag.expectedMidA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * (180 / Math.PI);
      if (angDiffDeg > 3.0) {
        warnings.push({
          code: 'GREENERY_AXIS_OFF_CENTER',
          id: ag.id || 'annular_lawn',
          detail: `环形绿化 ${ag.id} 沿中轴角向偏移 ${angDiffDeg.toFixed(1)}°（未关于主轴对称）`,
        });
      }
    }
  }
  for (const fg of framedGreenery) {
    if (fg.intentionalAsymmetric) continue;
    const mL = fg.minX - fg.hostMinX;
    const mR = fg.hostMaxX - fg.maxX;
    const mN = fg.minZ - fg.hostMinZ;
    const mS = fg.hostMaxZ - fg.maxZ;
    const hostW = fg.hostMaxX - fg.hostMinX;
    const hostD = fg.hostMaxZ - fg.hostMinZ;
    if (Math.min(mL, mR) >= 0.15 && Math.abs(mL - mR) > Math.max(0.30, hostW * 0.08)) {
      errors.push({
        code: 'GREENERY_OFF_CENTER',
        id: fg.id || 'framed_lawn',
        detail: `空间内绿化 ${fg.id} 东西向未居中：左留白 ${mL.toFixed(2)}m vs 右留白 ${mR.toFixed(2)}m`,
      });
    }
    if (Math.min(mN, mS) >= 0.15 && Math.abs(mN - mS) > Math.max(0.30, hostD * 0.08)) {
      errors.push({
        code: 'GREENERY_OFF_CENTER',
        id: fg.id || 'framed_lawn',
        detail: `空间内绿化 ${fg.id} 南北向未居中：北留白 ${mN.toFixed(2)}m vs 南留白 ${mS.toFixed(2)}m`,
      });
    }
  }
  return { errors, warnings };
}

/**
 * 8) 步径/内部车道穿切阶梯观景台、跌水堰、桥梁本体校验（专治步径斜切台阶与翼墙！）
 */
export function auditPathsVsStructures({
  paths = [],
  internalDrives = [],
  stoneTerraces = [],
  cascades = [],
  bridges = [],
} = {}) {
  const errors = [];
  const structs = [];
  for (const st of stoneTerraces) {
    if (!st.startXZ || !st.endXZ) continue;
    const dx = st.endXZ[0] - st.startXZ[0];
    const dz = st.endXZ[1] - st.startXZ[1];
    const len = Math.hypot(dx, dz) || 1;
    structs.push({
      id: st.id || 'stone_terrace',
      kind: 'terrace',
      cx: (st.startXZ[0] + st.endXZ[0]) * 0.5,
      cz: (st.startXZ[1] + st.endXZ[1]) * 0.5,
      ux: dx / len, uz: dz / len,
      nx: -dz / len, nz: dx / len,
      halfL: len * 0.5,
      halfW: (st.width || 6) * 0.5 + 0.75, // 含两侧石翼墙
      roadId: null,
    });
  }
  for (const cs of cascades) {
    if (!cs.startXZ || !cs.endXZ) continue;
    const dx = cs.endXZ[0] - cs.startXZ[0];
    const dz = cs.endXZ[1] - cs.startXZ[1];
    const len = Math.hypot(dx, dz) || 1;
    structs.push({
      id: cs.id || 'cascade',
      kind: 'cascade',
      cx: (cs.startXZ[0] + cs.endXZ[0]) * 0.5,
      cz: (cs.startXZ[1] + cs.endXZ[1]) * 0.5,
      ux: dx / len, uz: dz / len,
      nx: -dz / len, nz: dx / len,
      halfL: len * 0.5,
      halfW: (cs.width || 4) * 0.5 + 0.55,
      roadId: null,
    });
  }
  for (const br of bridges) {
    if (!br.endA || !br.endB) continue;
    const dx = br.endB[0] - br.endA[0];
    const dz = br.endB[1] - br.endA[1];
    const len = Math.hypot(dx, dz) || 1;
    structs.push({
      id: br.id || 'bridge',
      kind: 'bridge',
      cx: (br.endA[0] + br.endB[0]) * 0.5,
      cz: (br.endA[1] + br.endB[1]) * 0.5,
      ux: dx / len, uz: dz / len,
      nx: -dz / len, nz: dx / len,
      halfL: len * 0.5,
      halfW: (br.width || 6) * 0.5 + 0.45,
      roadId: br.roadId || null,
      isRoad: br.isRoad !== false,
    });
  }

  const allLines = [
    ...paths.map((p) => ({ id: p.id || 'path', kind: '步道', line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 })),
    ...internalDrives.map((d) => ({ id: d.id || 'drive', kind: '内部车道', line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 })),
  ];

  for (const pl of allLines) {
    if (pl.line.length < 2) continue;
    for (const st of structs) {
      if (st.roadId && st.roadId === pl.id) continue;
      let hitPt = null;
      let worstDepth = 0;
      for (let i = 0; i < pl.line.length - 1; i++) {
        const a = pl.line[i];
        const b = pl.line[i + 1];
        const segDx = b[0] - a[0];
        const segDz = b[1] - a[1];
        const segL = Math.hypot(segDx, segDz);
        if (segL < 1e-4) continue;
        const pnx = -segDz / segL;
        const pnz = segDx / segL;
        const dotAxis = Math.abs((segDx / segL) * st.ux + (segDz / segL) * st.uz);
        const steps = Math.max(2, Math.ceil(segL / 0.8));
        for (let k = 0; k <= steps; k++) {
          const f = k / steps;
          const cx = a[0] + segDx * f;
          const cz = a[1] + segDz * f;
          for (const sideOff of [-pl.halfW, 0, pl.halfW]) {
            const px = cx + pnx * sideOff;
            const pz = cz + pnz * sideOff;
            const rx = px - st.cx;
            const rz = pz - st.cz;
            const lx = rx * st.ux + rz * st.uz;
            const lz = rx * st.nx + rz * st.nz;
            // 阶梯观景台/跌水堰：只要侵入台体/台阶/翼墙投影内部 (> 0.35m) 即为斜切穿模！
            // 桥梁：非顺桥轴对接而从侧面斜切侵入桥跨/栏杆即报错！
            const inBodyL = st.kind === 'bridge'
              ? (lx > -st.halfL + 0.75 && lx < st.halfL - 0.75 && (st.isRoad || dotAxis < 0.80))
              : (lx > -st.halfL + 0.35 && lx < st.halfL + 0.35);
            if (inBodyL && Math.abs(lz) < st.halfW + 0.12) {
              const depth = (st.halfW + 0.12) - Math.abs(lz);
              if (depth > worstDepth) {
                worstDepth = depth;
                hitPt = [px, pz];
              }
            }
          }
        }
      }
      if (hitPt) {
        errors.push({
          code: 'PATH_PIERCES_TERRACE_OR_BRIDGE',
          id: `${pl.id}->${st.id}`,
          detail: `${pl.kind} ${pl.id} 在 (${hitPt[0].toFixed(1)}, ${hitPt[1].toFixed(1)}) 直接斜切穿入 ${st.id}（台阶/翼墙/桥体，侵入 ${worstDepth.toFixed(2)}m），应改道绕行或在台口广场正规收口！`,
        });
      }
    }
  }
  return { errors };
}

/**
 * 9) 曲线步径汇合节点裸方端头/交叉乱缝校验（防止两条带收边条的步径钝角硬碰头形成“×”形乱缝！）
 */
export function auditPathJunctionJoints({ paths = [], plazas = [] } = {}) {
  const errors = [];
  const normPaths = paths
    .map((p) => ({ id: p.id || 'path', line: p.sampled || p.pts || [], width: p.width || 2.4 }))
    .filter((p) => p.line.length >= 2);

  const isCoveredByPlaza = (x, z, needR) => plazas.some((pl) => {
    if (pl.isAutoAnchor) return false; // 严禁拿虚拟锚点圆掩盖真实裸方头交错！
    if (pl.minX != null && pl.maxX != null && pl.minZ != null && pl.maxZ != null) {
      return x >= pl.minX + 0.5 && x <= pl.maxX - 0.5 && z >= pl.minZ + 0.5 && z <= pl.maxZ - 0.5;
    }
    if (pl.poly && pl.poly.length >= 3) return pointInPolyXZ(x, z, pl.poly);
    const r = pl.radius || 0;
    return r >= needR && Math.hypot(x - pl.cx, z - pl.cz) <= r - 0.4;
  });

  const endTangent = (line, isStart) => {
    const p0 = isStart ? line[0] : line[line.length - 1];
    const p1 = isStart ? line[Math.min(2, line.length - 1)] : line[Math.max(0, line.length - 3)];
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };

  for (let i = 0; i < normPaths.length; i++) {
    for (let j = i + 1; j < normPaths.length; j++) {
      const a = normPaths[i];
      const b = normPaths[j];
      const aEnds = [
        { pt: a.line[0], dir: endTangent(a.line, true) },
        { pt: a.line[a.line.length - 1], dir: endTangent(a.line, false) },
      ];
      const bEnds = [
        { pt: b.line[0], dir: endTangent(b.line, true) },
        { pt: b.line[b.line.length - 1], dir: endTangent(b.line, false) },
      ];
      let jointReported = false;
      for (const ea of aEnds) {
        for (const eb of bEnds) {
          const dist = Math.hypot(ea.pt[0] - eb.pt[0], ea.pt[1] - eb.pt[1]);
          if (dist > 1.6) continue;
          // 顺滑接续时两出射切向量反向（dot ≈ -1 → bendDeg ≈ 0°）；若偏折 > 30° 则两条方头带硬碰头露“×”乱缝！
          const cosTurn = Math.max(-1, Math.min(1, -(ea.dir[0] * eb.dir[0] + ea.dir[1] * eb.dir[1])));
          const bendDeg = (Math.acos(cosTurn) * 180) / Math.PI;
          const mx = (ea.pt[0] + eb.pt[0]) * 0.5;
          const mz = (ea.pt[1] + eb.pt[1]) * 0.5;
          const needR = Math.max(a.width, b.width) * 0.65;
          if (bendDeg > 30 && !isCoveredByPlaza(mx, mz, needR)) {
            errors.push({
              code: 'PATH_JOINT_EXPOSED_STUB',
              id: `${a.id}×${b.id}`,
              detail: `步径 ${a.id} 与 ${b.id} 在 (${mx.toFixed(1)}, ${mz.toFixed(1)}) 以 ${bendDeg.toFixed(0)}° 折角硬碰头且无实体节点广场收口，方切端头与双侧压边会交叉成“×”形乱缝！请合并为连续平滑样条或在汇合点设实心石材节点广场`,
            });
            jointReported = true;
            break;
          }
        }
        if (jointReported) break;
      }

      // 中段交叉未设节点广场
      if (!jointReported) {
        for (let ia = 1; ia < a.line.length - 2; ia++) {
          for (let ib = 1; ib < b.line.length - 2; ib++) {
            const hit = segIntersectXZ(a.line[ia], a.line[ia + 1], b.line[ib], b.line[ib + 1]);
            if (hit && hit.sinAngle > 0.30 && !isCoveredByPlaza(hit.x, hit.z, Math.max(a.width, b.width) * 0.65)) {
              errors.push({
                code: 'PATH_UNRESOLVED_CROSSING',
                id: `${a.id}×${b.id}`,
                detail: `步径 ${a.id} 与 ${b.id} 在 (${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}) 中段交叉叠加且无节点广场收口，易产生压边乱缝！`,
              });
              jointReported = true;
              break;
            }
          }
          if (jointReported) break;
        }
      }
    }
  }
  return { errors };
}

/**
 * 10) 观景台/干石阶梯顶口高程与相连广场/步径衔接校验（防 10cm 突兀裸台沿！）
 */
export function auditTerraceElevationStep({ stoneTerraces = [], defaultPlazaY = 0.145 } = {}) {
  const errors = [];
  for (const st of stoneTerraces) {
    if (st.hasEntrySteps) continue;
    const topY = st.topY ?? defaultPlazaY;
    const diff = Math.abs(topY - defaultPlazaY);
    if (diff > 0.055) {
      errors.push({
        code: 'TERRACE_ACCESS_STEP_MISMATCH',
        id: st.id || 'stone_terrace',
        detail: `观景台 ${st.id} 陆地顶面 y=${topY.toFixed(3)}m 与相连广场/步径 y=${defaultPlazaY.toFixed(3)}m 存在 ${(diff * 100).toFixed(1)}cm 突兀高差且无过渡踏步，请令台顶与广场平滑齐平（|Δy|≤4cm）或补设收口踏步！`,
      });
    }
  }
  return { errors };
}

/**
 * 11) 建筑间距通道与绿带收边常识校验（两栋非紧连建筑之间的空隙：
 *     - 宽度 >= 4.5m 可通行空间：必须有符合全校统一材质的道路/步径通行，且道路两侧至建筑边缘优先配带收边的绿化；
 *     - 宽度 2.0~4.5m 非通行窄缝：必须安排绿化隔离带+收边，禁止留空裸水泥/空白死角！）
 */
export function auditInterBuildingCorridors({
  buildings = [],
  roads = [],
  internalDrives = [],
  paths = [],
  lawns = [],
  plazas = [],
} = {}) {
  const warnings = [];
  const allWays = [
    ...roads.map((r) => ({ line: r.sampled || r.pts || [], halfW: (r.width || 6) * 0.5 + (r.sidewalkW || 0) })),
    ...internalDrives.map((d) => ({ line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 })),
    ...paths.map((p) => ({ line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 })),
  ].filter((w) => w.line.length >= 2);
  const lawnPolys = (Array.isArray(lawns) ? lawns : []).map((l) => l?.sampled || l?.outerPts || l?.pts || l).filter((p) => Array.isArray(p) && p.length >= 3);

  const bList = buildings.filter((b) => b.minX != null && b.maxX != null && (b.maxX - b.minX) >= 8 && (b.maxZ - b.minZ) >= 8);
  for (let i = 0; i < bList.length; i++) {
    for (let j = i + 1; j < bList.length; j++) {
      const a = bList[i];
      const b = bList[j];
      const ovX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const ovZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      const gapX = Math.max(b.minX - a.maxX, a.minX - b.maxX);
      const gapZ = Math.max(b.minZ - a.maxZ, a.minZ - b.maxZ);
      let gap = -1, overlap = 0, cx = 0, cz = 0;
      if (ovZ >= 8.0 && gapX >= 2.0 && gapX <= 34.0) {
        gap = gapX;
        overlap = ovZ;
        cx = (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) * 0.5;
        cz = (Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) * 0.5;
      } else if (ovX >= 8.0 && gapZ >= 2.0 && gapZ <= 34.0) {
        gap = gapZ;
        overlap = ovX;
        cx = (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) * 0.5;
        cz = (Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) * 0.5;
      }
      if (gap < 0) continue;

      const hasWay = allWays.some((w) => distPtPolyline(cx, cz, w.line) <= w.halfW + gap * 0.45);
      const hasPlaza = plazas.some((pl) => !pl.isAutoAnchor && Math.hypot(cx - (pl.cx ?? 0), cz - (pl.cz ?? 0)) <= (pl.radius || 8));
      const hasLawn = lawnPolys.some((poly) => pointInPolyXZ(cx, cz, poly));

      if (gap >= 4.5 && !hasWay && !hasPlaza && !hasLawn) {
        warnings.push({
          code: 'INTER_BUILDING_VOID_NO_PATH_OR_GREEN',
          id: `${a.id}~${b.id}`,
          detail: `建筑 ${a.id} 与 ${b.id} 间距 ${gap.toFixed(1)}m（平行长度 ${overlap.toFixed(0)}m）@ (${cx.toFixed(1)}, ${cz.toFixed(1)}) 无通行道路也无绿化隔离；按常识规范请补符合全校材质的步行通道并在路侧至建筑边缘增设带收边的绿化带！`,
        });
      } else if (gap >= 2.0 && gap < 4.5 && !hasLawn && !hasWay) {
        warnings.push({
          code: 'INTER_BUILDING_NARROW_NO_GREEN',
          id: `${a.id}~${b.id}`,
          detail: `建筑 ${a.id} 与 ${b.id} 窄缝 ${gap.toFixed(1)}m @ (${cx.toFixed(1)}, ${cz.toFixed(1)}) 不满足通行宽度且缺少绿化隔离带与收边！`,
        });
      }
    }
  }
  return { warnings };
}

/**
 * 12) 步径/跑道/内部车道与运动球场/围网设施重叠穿插硬校验（PATH_OVERLAPS_FACILITY）
 */
export function auditPathsVsFacilities({
  paths = [],
  internalDrives = [],
  roads = [],
  facilities = [], // [{ id, minX, maxX, minZ, maxZ } | { id, cx, cz, w, d, ry } | { id, poly }]
} = {}) {
  const errors = [];
  const normFacs = (facilities || []).map((f) => {
    if (Array.isArray(f.poly) && f.poly.length >= 3) {
      return { id: f.id || 'facility', kind: 'poly', poly: f.poly };
    }
    if (f.ry && Math.abs(f.ry) > 1e-4 && f.cx != null && f.cz != null) {
      return {
        id: f.id || 'facility',
        kind: 'obb',
        cx: f.cx,
        cz: f.cz,
        hw: (f.hw ?? (f.w || f.padW || 12) * 0.5),
        hd: (f.hd ?? (f.d || f.padD || 12) * 0.5),
        ry: f.ry,
      };
    }
    const minX = f.minX ?? (f.cx - (f.w || f.padW || 12) * 0.5);
    const maxX = f.maxX ?? (f.cx + (f.w || f.padW || 12) * 0.5);
    const minZ = f.minZ ?? (f.cz - (f.d || f.padD || 12) * 0.5);
    const maxZ = f.maxZ ?? (f.cz + (f.d || f.padD || 12) * 0.5);
    return { id: f.id || 'facility', kind: 'aabb', minX, maxX, minZ, maxZ };
  });

  const intrusionDepth = (px, pz, fac) => {
    if (fac.kind === 'poly') {
      if (!pointInPolyXZ(px, pz, fac.poly)) return 0;
      return distPtPolyline(px, pz, fac.poly, true);
    }
    if (fac.kind === 'obb') {
      const dx = px - fac.cx, dz = pz - fac.cz;
      const c = Math.cos(-fac.ry), s = Math.sin(-fac.ry);
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      const penX = fac.hw - Math.abs(lx);
      const penZ = fac.hd - Math.abs(lz);
      return (penX > 0 && penZ > 0) ? Math.min(penX, penZ) : 0;
    }
    const penX = Math.min(px - fac.minX, fac.maxX - px);
    const penZ = Math.min(pz - fac.minZ, fac.maxZ - pz);
    return (penX > 0 && penZ > 0) ? Math.min(penX, penZ) : 0;
  };

  const allWays = [
    ...paths.map((p) => ({ id: p.id || 'path', kind: '步道', line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 + (p.edgingW ?? 0.34) })),
    ...internalDrives.map((d) => ({ id: d.id || 'drive', kind: '内部车道', line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 })),
    ...roads.map((r) => ({ id: r.id || 'road', kind: '车行道', line: r.sampled || r.pts || [], halfW: (r.width || 8) * 0.5 + (r.sidewalkW || 0) })),
  ];

  for (const w of allWays) {
    if (w.line.length < 2) continue;
    for (const fac of normFacs) {
      let worst = 0;
      let hitPt = null;
      for (let i = 0; i < w.line.length - 1; i++) {
        const a = w.line[i], b = w.line[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const segL = Math.hypot(dx, dz);
        if (segL < 1e-4) continue;
        const nx = -dz / segL, nz = dx / segL;
        const steps = Math.max(1, Math.ceil(segL / 0.8));
        for (let k = 0; k <= steps; k++) {
          const f = k / steps;
          const cx = a[0] + dx * f, cz = a[1] + dz * f;
          for (const off of [-w.halfW, 0, w.halfW]) {
            const px = cx + nx * off, pz = cz + nz * off;
            const pen = intrusionDepth(px, pz, fac);
            if (pen > worst) {
              worst = pen;
              hitPt = [px, pz];
            }
          }
        }
      }
      if (worst > 0.12 && hitPt) {
        errors.push({
          code: 'PATH_OVERLAPS_FACILITY',
          id: `${w.id}->${fac.id}`,
          detail: `${w.kind} ${w.id} 在 (${hitPt[0].toFixed(1)}, ${hitPt[1].toFixed(1)}) 与运动场/围网设施 ${fac.id} 平面重叠穿插 ${worst.toFixed(2)}m，请调整步径走向或球场位置留出 ≥1.5m 净空！`,
        });
      }
    }
  }
  return { errors };
}

/**
 * 13) 跨河桥梁干地悬出长度硬校验（BRIDGE_ABUTMENT_OVEREXTENDS_LAND）
 */
export function auditBridgeDryLandOverhang({
  bridges = [],
  isInWater = null,
  waterPolys = [],
  islandPolys = [],
  maxDryOverhangM = 7.5,
} = {}) {
  const errors = [];
  const waterFn = typeof isInWater === 'function'
    ? isInWater
    : ((x, z) => waterPolys.some((wp) => pointInPolyXZ(x, z, wp)) && !islandPolys.some((ip) => pointInPolyXZ(x, z, ip)));

  if (!bridges.length) return { errors };
  if (typeof isInWater !== 'function' && (!waterPolys || !waterPolys.length)) return { errors };

  for (const br of bridges) {
    if (!br.endA || !br.endB) continue;
    const dx = br.endB[0] - br.endA[0];
    const dz = br.endB[1] - br.endA[1];
    const span = Math.hypot(dx, dz);
    if (span < 1.0) continue;
    const steps = Math.max(80, Math.ceil(span * 4));
    let firstW = null;
    let lastW = null;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const x = br.endA[0] + dx * f;
      const z = br.endA[1] + dz * f;
      if (waterFn(x, z)) {
        if (firstW === null) firstW = f * span;
        lastW = f * span;
      }
    }
    if (firstW === null || lastW === null) continue;
    const dryA = firstW;
    const dryB = span - lastW;
    const lim = br.maxDryOverhangM ?? (br.isRoad === false ? 7.0 : maxDryOverhangM);
    if (dryA > lim) {
      const recA = [
        +(br.endA[0] + (dx / span) * Math.max(0, firstW - 3.5)).toFixed(1),
        +(br.endA[1] + (dz / span) * Math.max(0, firstW - 3.5)).toFixed(1),
      ];
      errors.push({
        code: 'BRIDGE_ABUTMENT_OVEREXTENDS_LAND',
        id: `${br.id}:endA`,
        detail: `桥梁 ${br.id} endA (${br.endA[0].toFixed(1)}, ${br.endA[1].toFixed(1)}) 超出实际水岸线延伸至干地 ${dryA.toFixed(1)}m (> ${lim}m)，建议收短至 (${recA[0]}, ${recA[1]}) 附近`,
      });
    }
    if (dryB > lim) {
      const recB = [
        +(br.endA[0] + (dx / span) * Math.min(span, lastW + 3.5)).toFixed(1),
        +(br.endA[1] + (dz / span) * Math.min(span, lastW + 3.5)).toFixed(1),
      ];
      errors.push({
        code: 'BRIDGE_ABUTMENT_OVEREXTENDS_LAND',
        id: `${br.id}:endB`,
        detail: `桥梁 ${br.id} endB (${br.endB[0].toFixed(1)}, ${br.endB[1].toFixed(1)}) 超出实际水岸线延伸至干地 ${dryB.toFixed(1)}m (> ${lim}m)，建议收短至 (${recB[0]}, ${recB[1]}) 附近`,
      });
    }
  }
  return { errors };
}

/**
 * 14) 公园长椅临路切线对齐硬校验（BENCH_OFF_PATH_OR_MISALIGNED）
 */
export function auditBenchesAlignment({
  benches = [], // [{ id?, x, z, rotY }]
  paths = [],
  roads = [],
  plazas = [],
  maxEdgeDistM = 2.6,
  maxAngleDeg = 22,
} = {}) {
  const errors = [];
  const allWays = [
    ...paths.map((p) => ({ id: p.id || 'path', line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 + 0.34 })),
    ...roads.map((r) => ({ id: r.id || 'road', line: r.sampled || r.pts || [], halfW: (r.width || 8) * 0.5 + (r.sidewalkW || 0) })),
  ].filter((w) => w.line.length >= 2);

  for (let bi = 0; bi < benches.length; bi++) {
    const b = benches[bi];
    if (!Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
    const onPlaza = plazas.some((pl) => !pl.isAutoAnchor && Math.hypot(b.x - (pl.cx ?? 0), b.z - (pl.cz ?? 0)) <= (pl.radius || 6) + 1.8);
    if (onPlaza) continue;
    let bestEdgeDist = Infinity;
    let bestTang = null;
    let bestWayId = '';
    for (const w of allWays) {
      for (let i = 0; i < w.line.length - 1; i++) {
        const a = w.line[i], c = w.line[i + 1];
        const dx = c[0] - a[0], dz = c[1] - a[1], l2 = dx * dx + dz * dz;
        if (l2 < 1e-8) continue;
        const t = Math.max(0, Math.min(1, ((b.x - a[0]) * dx + (b.z - a[1]) * dz) / l2));
        const px = a[0] + dx * t, pz = a[1] + dz * t;
        const dCenter = Math.hypot(b.x - px, b.z - pz);
        const dEdge = Math.max(0, dCenter - w.halfW);
        if (dEdge < bestEdgeDist) {
          bestEdgeDist = dEdge;
          const l = Math.sqrt(l2);
          bestTang = [dx / l, dz / l];
          bestWayId = w.id;
        }
      }
    }
    if (bestEdgeDist > maxEdgeDistM) {
      errors.push({
        code: 'BENCH_OFF_PATH_OR_MISALIGNED',
        id: b.id || `bench_${bi}`,
        detail: `长椅 @ (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) 远离最近步径 ${bestWayId} 边缘达 ${bestEdgeDist.toFixed(2)}m (> ${maxEdgeDistM}m 孤立漂浮草坪中)，请紧贴路缘布置！`,
      });
    } else if (bestTang && Number.isFinite(b.rotY)) {
      const bx = Math.cos(b.rotY), bz = -Math.sin(b.rotY);
      const absDot = Math.min(1, Math.abs(bx * bestTang[0] + bz * bestTang[1]));
      const angDeg = (Math.acos(absDot) * 180) / Math.PI;
      if (angDeg > maxAngleDeg) {
        errors.push({
          code: 'BENCH_OFF_PATH_OR_MISALIGNED',
          id: b.id || `bench_${bi}`,
          detail: `长椅 @ (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) 与最近步径 ${bestWayId} 切线偏角达 ${angDeg.toFixed(1)}° (> ${maxAngleDeg}°)，应平行路边切线并面朝步道！`,
        });
      }
    }
  }
  return { errors };
}

/**
 * 15) 建筑主入口可达性 + 圆形节点广场叠压矩形广场/桥头硬校验
 */
export function auditDoorsAndPlazaOverlap({
  buildings = [],
  plazas = [],
  bridges = [],
  paths = [],
  roads = [],
  internalDrives = [],
} = {}) {
  const errors = [];
  const allWays = [
    ...paths.map((p) => ({ line: p.sampled || p.pts || [], halfW: (p.width || 2.4) * 0.5 + 0.34 })),
    ...roads.map((r) => ({ line: r.sampled || r.pts || [], halfW: (r.width || 8) * 0.5 + (r.sidewalkW || 0) })),
    ...internalDrives.map((d) => ({ line: d.sampled || d.pts || [], halfW: (d.width || 4.8) * 0.5 })),
  ].filter((w) => w.line.length >= 2);

  for (const b of buildings) {
    if (!Array.isArray(b.doors) || !b.doors.length) continue;
    for (const dr of b.doors) {
      const dx = dr[0], dz = dr[1];
      const nearWay = allWays.some((w) => distPtPolyline(dx, dz, w.line) <= w.halfW + 5.5);
      const nearPlaza = plazas.some((pl) => {
        if (Array.isArray(pl.poly) && pl.poly.length >= 3) {
          return pointInPolyXZ(dx, dz, pl.poly) || distPtPolyline(dx, dz, pl.poly, true) <= 5.5;
        }
        return Math.hypot(dx - (pl.cx ?? 0), dz - (pl.cz ?? 0)) <= (pl.radius || 5) + 5.5;
      });
      if (!nearWay && !nearPlaza) {
        errors.push({
          code: 'BUILDING_ENTRANCE_NO_PATH',
          id: b.id || 'bldg',
          detail: `建筑 ${b.id} 主入口 (${dx.toFixed(1)}, ${dz.toFixed(1)}) 5.5m 范围内无任何步径/广场/道路接入！`,
        });
      }
    }
  }

  const rectPlazas = plazas.filter((pl) => (Array.isArray(pl.poly) && pl.poly.length >= 3) || (pl.minX != null && pl.maxX != null));
  for (const pl of plazas) {
    if (pl.skipCircle || pl.isAutoAnchor || !pl.radius) continue;
    for (const br of bridges) {
      if (!br.endA || !br.endB) continue;
      const dBr = distPtSeg(pl.cx, pl.cz, br.endA[0], br.endA[1], br.endB[0], br.endB[1]);
      if (dBr < pl.radius + (br.width || 6) * 0.5 - 0.6) {
        errors.push({
          code: 'PLAZA_CIRCLE_CHOPS_RECT_OR_BRIDGE',
          id: `${pl.id}->${br.id}`,
          detail: `实体圆形广场 ${pl.id} (r=${pl.radius}m) 与桥梁 ${br.id} 叠压碰撞（距桥轴 ${dBr.toFixed(1)}m），请设 skipCircle:true！`,
        });
      }
    }
    for (const rp of rectPlazas) {
      if (rp.id === pl.id) continue;
      const dRect = Array.isArray(rp.poly)
        ? (pointInPolyXZ(pl.cx, pl.cz, rp.poly) ? 0 : distPtPolyline(pl.cx, pl.cz, rp.poly, true))
        : Math.hypot(Math.max(0, rp.minX - pl.cx, pl.cx - rp.maxX), Math.max(0, rp.minZ - pl.cz, pl.cz - rp.maxZ));
      if (dRect < pl.radius - 0.5) {
        errors.push({
          code: 'PLAZA_CIRCLE_CHOPS_RECT_OR_BRIDGE',
          id: `${pl.id}->${rp.id}`,
          detail: `实体圆形广场 ${pl.id} (r=${pl.radius}m) 硬叠在矩形广场 ${rp.id} 边界上（距边界 ${dRect.toFixed(1)}m），请设 skipCircle:true！`,
        });
      }
    }
  }
  return { errors };
}

/**
 * 16) 区块主轴与平行度楔形偏斜审计（CORRIDOR_FACADE_ROAD_WEDGE / CORRIDOR_BOUNDARY_ROAD_WEDGE / CORRIDOR_ROAD_PAIR_WEDGE）
 *
 * 自动捕获 OSM 描边与折线化简导致的 1.5°–9.0°“似平行实歪斜”长楔形错位，并输出主导正交基准轴 masterAxes[]。
 */
export function auditCorridorParallelism({
  roads = [],
  buildings = [],
  campusBoundary = [],
  outsideRoads = [],
  box = null,
  minRoadLen = 28,
  minBldgEdgeLen = 18,
  minBoundaryLen = 35,
  maxDistM = 34,
  minOverlapM = 14,
  minDriftDeg = 1.5,
  maxDriftDeg = 9.0,
} = {}) {
  const warnings = [];
  const inBox = (ax, az, bx, bz) => {
    if (!Array.isArray(box) || box.length !== 4) return true;
    const [x0, z0, x1, z1] = box;
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const pad = 25;
    return (
      (ax >= x0 - pad && ax <= x1 + pad && az >= z0 - pad && az <= z1 + pad) ||
      (bx >= x0 - pad && bx <= x1 + pad && bz >= z0 - pad && bz <= z1 + pad) ||
      (mx >= x0 - pad && mx <= x1 + pad && mz >= z0 - pad && mz <= z1 + pad)
    );
  };
  const normDeg180 = (dx, dz) => (((Math.atan2(dx, dz) * 180) / Math.PI) % 180 + 180) % 180;
  const angleDiff180 = (a, b) => {
    let d = Math.abs(a - b);
    return d > 90 ? 180 - d : d;
  };
  const makeSeg = (kind, id, label, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return null;
    return { kind, id, label: label || id, ax, az, bx, bz, len, ux: dx / len, uz: dz / len, deg180: normDeg180(dx, dz) };
  };

  const roadSegs = [];
  for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri];
    const pts = r?.pts || r?.sampled || [];
    const rid = r?.id || `road_${ri}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!a || !b || !inBox(a[0], a[1], b[0], b[1])) continue;
      const seg = makeSeg('road', rid, r?.name || rid, a[0], a[1], b[0], b[1]);
      if (seg && seg.len >= minRoadLen) roadSegs.push(seg);
    }
  }

  const bldgSegs = [];
  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    const pts = b?.polyPts || b?.poly || b?.pts || [];
    const bid = b?.id || `bldg_${bi}`;
    const bname = b?.name && b.name !== bid ? `${bid}(${b.name})` : bid;
    if (pts.length < 3) continue;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      if (!a || !c || !inBox(a[0], a[1], c[0], c[1])) continue;
      const seg = makeSeg('building', bid, bname, a[0], a[1], c[0], c[1]);
      if (seg && seg.len >= minBldgEdgeLen) bldgSegs.push(seg);
    }
  }

  const fenceSegs = [];
  if (Array.isArray(campusBoundary) && campusBoundary.length >= 3) {
    for (let i = 0; i < campusBoundary.length; i++) {
      const a = campusBoundary[i], c = campusBoundary[(i + 1) % campusBoundary.length];
      if (!a || !c || !inBox(a[0], a[1], c[0], c[1])) continue;
      const seg = makeSeg('boundary', `fence_${i}`, `campusBoundary[${i}]`, a[0], a[1], c[0], c[1]);
      if (seg && seg.len >= minBoundaryLen) fenceSegs.push(seg);
    }
  }

  const outRoadSegs = [];
  for (let oi = 0; oi < outsideRoads.length; oi++) {
    const r = outsideRoads[oi];
    const pts = r?.p || r?.pts || [];
    const oid = r?.id || `outsideRoad_${oi}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!a || !b || !inBox(a[0], a[1], b[0], b[1])) continue;
      const seg = makeSeg('outside_road', oid, oid, a[0], a[1], b[0], b[1]);
      if (seg && seg.len >= minRoadLen) outRoadSegs.push(seg);
    }
  }

  const bins = new Float64Array(45);
  const binSum = new Float64Array(45);
  for (const s of [...roadSegs, ...bldgSegs]) {
    const d90 = s.deg180 >= 90 ? s.deg180 - 90 : s.deg180;
    const bi = Math.min(44, Math.floor(d90 / 2));
    bins[bi] += s.len;
    binSum[bi] += d90 * s.len;
  }
  const masterAxes = [];
  for (let i = 0; i < 45; i++) {
    if (bins[i] < 25) continue;
    const prev = bins[(i + 44) % 45], next = bins[(i + 1) % 45];
    if (bins[i] >= prev && bins[i] >= next) {
      const wTot = bins[i] + prev * 0.5 + next * 0.5;
      const meanDeg = binSum[i] / bins[i];
      masterAxes.push({ thetaDeg: +meanDeg.toFixed(2), perpDeg: +(meanDeg + 90).toFixed(2), weightM: +wTot.toFixed(1) });
    }
  }
  masterAxes.sort((a, b) => b.weightM - a.weightM);

  const evalPair = (a, b, distLimit, ovLimit, minWedgeM) => {
    const diff = angleDiff180(a.deg180, b.deg180);
    if (diff < minDriftDeg || diff > maxDriftDeg) return null;
    const nx = a.uz, nz = -a.ux;
    const t0 = (b.ax - a.ax) * a.ux + (b.az - a.az) * a.uz;
    const t1 = (b.bx - a.ax) * a.ux + (b.bz - a.az) * a.uz;
    const p0 = (b.ax - a.ax) * nx + (b.az - a.az) * nz;
    const p1 = (b.bx - a.ax) * nx + (b.bz - a.az) * nz;
    const tLo = Math.max(0, Math.min(t0, t1));
    const tHi = Math.min(a.len, Math.max(t0, t1));
    const ov = tHi - tLo;
    if (ov < ovLimit) return null;
    const tMid = (tLo + tHi) * 0.5;
    const denom = Math.abs(t1 - t0) > 1e-4 ? (t1 - t0) : 1;
    const frac = Math.max(0, Math.min(1, (tMid - t0) / denom));
    const sepM = Math.abs(p0 + (p1 - p0) * frac);
    if (sepM > distLimit || sepM < 1.5) return null;
    const wedgeM = ov * Math.sin((diff * Math.PI) / 180);
    if (wedgeM < minWedgeM) return null;
    return {
      diffDeg: +diff.toFixed(2),
      sepM: +sepM.toFixed(1),
      overlapM: +ov.toFixed(1),
      wedgeM: +wedgeM.toFixed(2),
      mx: +(a.ax + a.ux * tMid).toFixed(1),
      mz: +(a.az + a.uz * tMid).toFixed(1),
    };
  };

  const bestByPair = new Map();
  const record = (code, key, item) => {
    const prev = bestByPair.get(key);
    if (!prev || item.wedgeM > prev.wedgeM) bestByPair.set(key, { code, ...item });
  };

  for (const bs of bldgSegs) {
    for (const rs of roadSegs) {
      const m = evalPair(rs, bs, maxDistM, minOverlapM, 0.75);
      if (!m) continue;
      record('CORRIDOR_FACADE_ROAD_WEDGE', `BR:${bs.id}|${rs.id}`, {
        id: `${bs.id}×${rs.id}`,
        ...m,
        detail: `建筑 ${bs.label} (${bs.deg180.toFixed(1)}°) 与相邻道路 ${rs.label} (${rs.deg180.toFixed(1)}°) 存在 ${m.diffDeg}° 平行偏斜（重迭 ${m.overlapM}m / 间距 ${m.sepM}m / 楔形挤差 ${m.wedgeM}m @ (${m.mx},${m.mz})），开工前请锁死同一区块基准轴！`,
      });
    }
  }
  for (const fs of fenceSegs) {
    for (const rs of roadSegs) {
      const m = evalPair(rs, fs, maxDistM, Math.max(24, minOverlapM), 1.0);
      if (!m) continue;
      record('CORRIDOR_BOUNDARY_ROAD_WEDGE', `FR:${fs.id}|${rs.id}`, {
        id: `${fs.id}×${rs.id}`,
        ...m,
        detail: `校园围墙 ${fs.label} (${fs.deg180.toFixed(1)}°) 与相邻道路 ${rs.label} (${rs.deg180.toFixed(1)}°) 存在 ${m.diffDeg}° 平行偏斜（重迭 ${m.overlapM}m / 间距 ${m.sepM}m / 楔形挤差 ${m.wedgeM}m @ (${m.mx},${m.mz})），请补插围墙平行锚点消除长楔形绿带！`,
      });
    }
  }
  const allParRoads = [...roadSegs, ...outRoadSegs];
  for (let i = 0; i < roadSegs.length; i++) {
    for (let j = i + 1; j < allParRoads.length; j++) {
      const a = roadSegs[i], b = allParRoads[j];
      if (a.id === b.id) continue;
      const m = evalPair(a, b, 46, 28, 1.2);
      if (!m) continue;
      record('CORRIDOR_ROAD_PAIR_WEDGE', `RR:${a.id}|${b.id}`, {
        id: `${a.id}×${b.id}`,
        ...m,
        detail: `平行道路 ${a.label} (${a.deg180.toFixed(1)}°) 与 ${b.label} (${b.deg180.toFixed(1)}°) 存在 ${m.diffDeg}° 平行偏斜（重迭 ${m.overlapM}m / 间距 ${m.sepM}m / 楔形挤差 ${m.wedgeM}m @ (${m.mx},${m.mz})），请对齐同一平行轴！`,
      });
    }
  }

  for (const w of bestByPair.values()) {
    warnings.push({ code: w.code, id: w.id, detail: w.detail, diffDeg: w.diffDeg, sepM: w.sepM, overlapM: w.overlapM, wedgeM: w.wedgeM, mx: w.mx, mz: w.mz });
  }
  warnings.sort((a, b) => b.wedgeM - a.wedgeM);
  return { warnings, masterAxes: masterAxes.slice(0, 3) };
}
