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
  plazas = [],     // [{ id, cx, cz, radius }]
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
    // 接明确广场中心/入口
    for (const pl of plazas) {
      if (Math.hypot(x - pl.cx, z - pl.cz) <= (pl.radius || 8) + strictTol) return { ok: true, target: `plaza:${pl.id}` };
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
              ? (lx > -st.halfL + 0.75 && lx < st.halfL - 0.75 && dotAxis < 0.80)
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
