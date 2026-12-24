/**
 * 全站室内通用 CAD 级自动转角咬合墙体编译器 (zones/interior-kit/interior-wall-compiler.js)
 *
 * 沉淀自图书馆 / 5公寓生活服务配套 / 知行北楼实测 0 闪烁工艺：
 * - 同层全墙严格等高，暖米白 wallCap（0xe4ddd0）连续一体贯通（零门洞拼接重叠、零黑墙顶）；
 * - 自动编译全部 90° L/T/X 转角（同时兼容 0°/90° 轴向墙与 ±45° 斜墙），0mm 缝隙、0 共面闪烁；
 * - 内置 135° 真斜接（addMiterCorner135）、45° 锐角顶接斜墙（addAcuteWallEnd45）与全高落地玻璃幕墙外墙（addCurtainWallRun）；
 * - 内置均匀法向外扩底盘多边形生成器（makeUniformPlinthShape），根治斜边底盘错角。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { INTERIOR_STANDARDS, getInteriorMaterials } from './interior-materials.js';

/**
 * 对任意闭合 2D 多边形（[u, v] 顺/逆时针均可）沿真实外法线均匀外扩 pad 米（精确斜接交点）
 */
export function makeUniformPlinthShape(polyPts, pad = INTERIOR_STANDARDS.PLINTH_PAD, holes = []) {
  const sh = new THREE.Shape();
  const n = polyPts.length;
  if (n < 3) return sh;
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = polyPts[i];
    const [x1, y1] = polyPts[(i + 1) % n];
    area2 += x0 * y1 - x1 * y0;
  }
  const sign = area2 >= 0 ? 1 : -1; // 在 (u, v) 平面中确定外法线方向
  const outPts = [];
  for (let i = 0; i < n; i++) {
    const pPrev = polyPts[(i - 1 + n) % n];
    const pCurr = polyPts[i];
    const pNext = polyPts[(i + 1) % n];
    if (pad <= 0) {
      outPts.push([pCurr[0], pCurr[1]]);
      continue;
    }
    const e1x = pCurr[0] - pPrev[0], e1y = pCurr[1] - pPrev[1];
    const l1 = Math.hypot(e1x, e1y) || 1;
    const t1x = e1x / l1, t1y = e1y / l1;
    const n1x = sign * t1y, n1y = -sign * t1x;

    const e2x = pNext[0] - pCurr[0], e2y = pNext[1] - pCurr[1];
    const l2 = Math.hypot(e2x, e2y) || 1;
    const t2x = e2x / l2, t2y = e2y / l2;
    const n2x = sign * t2y, n2y = -sign * t2x;

    const bx = n1x + n2x, by = n1y + n2y;
    const denom = bx * n1x + by * n1y;
    if (Math.abs(denom) < 1e-3) {
      outPts.push([pCurr[0] + n1x * pad, pCurr[1] + n1y * pad]);
    } else {
      const k = Math.min(pad * 2.5, pad / denom);
      outPts.push([pCurr[0] + bx * k, pCurr[1] + by * k]);
    }
  }
  outPts.forEach(([uu, vv], idx) => {
    if (idx === 0) sh.moveTo(uu, -vv);
    else sh.lineTo(uu, -vv);
  });
  sh.closePath();
  for (const holePts of holes) {
    if (!Array.isArray(holePts) || holePts.length < 3) continue;
    const hp = new THREE.Path();
    holePts.forEach(([hu, hv], idx) => {
      if (idx === 0) hp.moveTo(hu, -hv);
      else hp.lineTo(hu, -hv);
    });
    hp.closePath();
    sh.holes.push(hp);
  }
  return sh;
}

export function createInteriorWallCompiler({
  group,
  ox = 0,
  oz = 0,
  floorY = 0.08,
  wallH = INTERIOR_STANDARDS.WALL_H_PRESETS.office,
  defaultThick = 0.16,
  mats = null,
  pushBox = null,
  wallSegments = null,
  floorPlanCapture = null,
  mapX = (x) => x,
  mapZ = (z) => z,
  scaleXZ = 1,
} = {}) {
  const M = mats || getInteriorMaterials();
  const CAP_OV = INTERIOR_STANDARDS.CAP_OVERHANG;
  const CAP_H = INTERIOR_STANDARDS.CAP_HEIGHT;
  const pendingWalls = [];

  const emitBox = pushBox || ((mat, x, y, z, sx, sy, sz, rotY = 0, cast = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });

  const extrudeFlatPoly = (pts, yBot, depth, mat, recv = true) => {
    const sh = new THREE.Shape();
    pts.forEach(([pu, pv], i) => { if (i === 0) sh.moveTo(pu, -pv); else sh.lineTo(pu, -pv); });
    sh.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(ox, yBot, oz);
    mesh.receiveShadow = recv;
    group.add(mesh);
    return mesh;
  };

  /** 135° 真斜接墙角（零圆柱凸起、零缝隙、同高暖米白压顶） */
  const addMiterCorner135 = (u, v, uA, vA, uB, vB, thick = defaultThick, h = wallH, mat = M.wallWarm) => {
    const mkQuad = (r) => {
      const d = r * (Math.SQRT2 - 1);
      const bx = uA + uB, bz = vA + vB;
      let nAx = -vA, nAz = uA;
      if (nAx * bx + nAz * bz < 0) { nAx = -nAx; nAz = -nAz; }
      let nBx = -vB, nBz = uB;
      if (nBx * bx + nBz * bz < 0) { nBx = -nBx; nBz = -nBz; }
      return [
        [u + uA * d + nAx * r, v + vA * d + nAz * r],
        [u + uA * d - nAx * r, v + vA * d - nAz * r],
        [u - uA * d - nAx * r, v - vA * d - nAz * r],
        [u + uB * d - nBx * r, v + vB * d - nBz * r],
      ];
    };
    extrudeFlatPoly(mkQuad(thick * 0.5), floorY, h, mat, true);
    extrudeFlatPoly(mkQuad(thick * 0.5 + CAP_OV), floorY + h, CAP_H, M.wallCap, false);
  };

  /** 水平墙顶接 45° 斜墙（u + v = diagSum）内面的真三角斜接件 */
  const addAcuteWallEnd45 = (vCenter, thick = defaultThick, h = wallH, mat = M.wallWarm, diagSum = 45.60, diagThick = 0.24) => {
    const inner = diagSum - (diagThick * 0.5) * Math.SQRT2;
    const capInner = diagSum - (diagThick * 0.5 + CAP_OV) * Math.SQRT2;
    const r = thick * 0.5;
    const uS = inner - (vCenter + r);
    const uN = inner - (vCenter - r);
    extrudeFlatPoly([[uS, vCenter - r], [uN, vCenter - r], [uS, vCenter + r]], floorY, h, mat, true);
    const rc = r + CAP_OV;
    const uSc = capInner - (vCenter + rc);
    const uNc = capInner - (vCenter - rc);
    extrudeFlatPoly([[uSc, vCenter - rc], [uNc, vCenter - rc], [uSc, vCenter + rc]], floorY + h, CAP_H, M.wallCap, false);
  };

  /** 全高落地玻璃幕墙外墙（窗台实墙 + 石材窗台板 + 哑光高透窗格 + 顶部过梁 + 整段连续暖米白压顶） */
  const addCurtainWallRun = (u0, v0, u1, v1, {
    h = wallH,
    thick = 0.24,
    mat = M.wallWarm,
    matBase = M.baseDark,
    openings = [],
    trimStart = 0,
    trimEnd = 0,
    capTrimStart = 0,
    capTrimEnd = 0,
  } = {}) => {
    const du = u1 - u0, dv = v1 - v0;
    const totalL = Math.hypot(du, dv);
    if (totalL < 0.08) return;
    const tx = du / totalL, tz = dv / totalL;
    const nx = tz, nz = -tx;
    const rotY = Math.atan2(du, dv);
    const sStart = trimStart, sEnd = totalL - trimEnd;

    pendingWalls.push({
      u0, v0, u1, v1, tx, tz, totalL, h, thick, mat, matBase,
      doors: [], hasBase: false, hasCap: false, collide: false, dadoSide: 0,
      skipEmit: true,
    });

    const sorted = [...openings].sort((a, b) => a.s0 - b.s0);
    let cursor = sStart;
    const emitPier = (a, b) => {
      const len = b - a;
      if (len < 0.04) return;
      const sm = (a + b) * 0.5;
      const cx = ox + u0 + tx * sm, cz = oz + v0 + tz * sm;
      emitBox(mat, cx, floorY + h * 0.5, cz, thick, h, len, rotY, true);
      const baseL = Math.max(0.04, len - 0.04);
      emitBox(matBase, cx + nx * (thick * 0.5 + 0.012), floorY + 0.065, cz + nz * (thick * 0.5 + 0.012), 0.024, 0.13, baseL, rotY);
      emitBox(matBase, cx - nx * (thick * 0.5 + 0.012), floorY + 0.065, cz - nz * (thick * 0.5 + 0.012), 0.024, 0.13, baseL, rotY);
      if (wallSegments) wallSegments.push({ x0: ox + u0 + tx * a, z0: oz + v0 + tz * a, x1: ox + u0 + tx * b, z1: oz + v0 + tz * b, halfT: thick * 0.5 + 0.02 });
      if (floorPlanCapture) floorPlanCapture.walls.push([mapX(ox + u0 + tx * a), mapZ(oz + v0 + tz * a), mapX(ox + u0 + tx * b), mapZ(oz + v0 + tz * b), thick * scaleXZ]);
    };

    for (const op of sorted) {
      const a = Math.max(cursor, op.s0), b = Math.min(sEnd, op.s1);
      emitPier(cursor, a);
      const len = b - a;
      if (len >= 0.08) {
        const sm = (a + b) * 0.5;
        const cx = ox + u0 + tx * sm, cz = oz + v0 + tz * sm;
        if (op.type === 'door') {
          const doorH = op.doorH ?? INTERIOR_STANDARDS.DOOR_H;
          const headH = Math.max(0.20, h - doorH);
          emitBox(mat, cx, floorY + doorH + headH * 0.5, cz, thick, headH, len, rotY);
          for (const s of [a + 0.04, b - 0.04]) {
            emitBox(M.steel, ox + u0 + tx * s, floorY + doorH * 0.5, oz + v0 + tz * s, thick + 0.05, doorH, 0.08, rotY);
          }
          emitBox(M.steel, cx, floorY + doorH - 0.04, cz, thick + 0.05, 0.08, len, rotY);
          emitBox(M.steel, cx, floorY + 0.010, cz, thick + 0.02, 0.012, len - 0.08, rotY);
          if (floorPlanCapture) floorPlanCapture.doors.push([mapX(ox + u0 + tx * a), mapZ(oz + v0 + tz * a), mapX(ox + u0 + tx * b), mapZ(oz + v0 + tz * b)]);
        } else {
          const sillH = op.sillH ?? 0.94;
          const headY = op.headY ?? (h - 0.24);
          const winH = headY - sillH - 0.05;
          emitBox(mat, cx, floorY + sillH * 0.5, cz, thick, sillH, len, rotY, true);
          emitBox(M.windowSill, cx, floorY + sillH + 0.025, cz, thick + 0.04, 0.05, len, rotY);
          emitBox(matBase, cx + nx * (thick * 0.5 + 0.012), floorY + 0.065, cz + nz * (thick * 0.5 + 0.012), 0.024, 0.13, Math.max(0.04, len - 0.04), rotY);
          emitBox(matBase, cx - nx * (thick * 0.5 + 0.012), floorY + 0.065, cz - nz * (thick * 0.5 + 0.012), 0.024, 0.13, Math.max(0.04, len - 0.04), rotY);
          const lintelH = h - headY;
          emitBox(mat, cx, floorY + headY + lintelH * 0.5, cz, thick, lintelH, len, rotY);
          emitBox(M.darkMetal, cx, floorY + headY - 0.025, cz, 0.09, 0.05, len, rotY);
          emitBox(M.glassClear, cx, floorY + sillH + 0.05 + winH * 0.5, cz, 0.045, Math.max(0.2, winH - 0.04), Math.max(0.1, len - 0.06), rotY);
          const nMul = Math.max(1, Math.round(len / 2.2));
          for (let mi = 1; mi < nMul; mi++) {
            const ms = a + (mi / nMul) * len;
            emitBox(M.darkMetal, ox + u0 + tx * ms, floorY + sillH + 0.05 + winH * 0.5, oz + v0 + tz * ms, 0.075, winH, 0.055, rotY);
          }
          if (wallSegments) wallSegments.push({ x0: ox + u0 + tx * a, z0: oz + v0 + tz * a, x1: ox + u0 + tx * b, z1: oz + v0 + tz * b, halfT: thick * 0.5 + 0.02 });
          if (floorPlanCapture) floorPlanCapture.walls.push([mapX(ox + u0 + tx * a), mapZ(oz + v0 + tz * a), mapX(ox + u0 + tx * b), mapZ(oz + v0 + tz * b), thick * scaleXZ]);
        }
      }
      cursor = b;
    }
    emitPier(cursor, sEnd);

    const cs0 = capTrimStart, cs1 = totalL - capTrimEnd;
    if (cs1 - cs0 > 0.04) {
      const cm = (cs0 + cs1) * 0.5;
      emitBox(M.wallCap, ox + u0 + tx * cm, floorY + h + CAP_H * 0.5, oz + v0 + tz * cm, thick + CAP_OV * 2, CAP_H, cs1 - cs0, rotY);
    }
  };

  /** 登记一段标准等高实墙（支持门洞、双面踢脚、走廊护墙腰线，flush 时自动编译 90° L/T/X 转角） */
  const addWallRun = (u0, v0, u1, v1, {
    h = wallH,
    thick = defaultThick,
    mat = M.wallWarm,
    matBase = M.baseDark,
    doors = [],
    hasBase = true,
    hasCap = true,
    collide = true,
    dadoSide = 0,
    trimStart = null,
    trimEnd = null,
    capTrimStart = null,
    capTrimEnd = null,
  } = {}) => {
    const du = u1 - u0, dv = v1 - v0;
    const totalL = Math.hypot(du, dv);
    if (totalL < 0.08) return;
    pendingWalls.push({
      u0, v0, u1, v1, tx: du / totalL, tz: dv / totalL, totalL,
      h, thick, mat, matBase, doors, hasBase, hasCap, collide, dadoSide,
      trimStart, trimEnd, capTrimStart, capTrimEnd,
      skipEmit: false,
    });
  };

  /** 编译并输出全部登记墙体（自动咬合全部 90° L/T/X 转角与连续暖米白压顶） */
  const flush = () => {
    const EPS = 0.16;
    const queryEnd = (idx, endIdx) => {
      const s = pendingWalls[idx];
      const ex = endIdx === 0 ? s.u0 : s.u1;
      const ez = endIdx === 0 ? s.v0 : s.v1;
      const outDirX = endIdx === 0 ? -s.tx : s.tx;
      const outDirZ = endIdx === 0 ? -s.tz : s.tz;
      let hasPerpThrough = false;
      let throughRef = null;
      let perpPosEnd = null, perpNegEnd = null;
      let perpCorner = null;
      let hasCollinear = false;

      for (let j = 0; j < pendingWalls.length; j++) {
        if (j === idx) continue;
        const o = pendingWalls[j];
        if (Math.abs(o.h - s.h) > 0.25) continue;
        const dot = Math.abs(s.tx * o.tx + s.tz * o.tz);
        if (dot > 0.98) {
          if (Math.hypot(ex - o.u0, ez - o.v0) < EPS || Math.hypot(ex - o.u1, ez - o.v1) < EPS) hasCollinear = true;
        } else if (dot < 0.03) {
          const rx = ex - o.u0, rz = ez - o.v0;
          const proj = rx * o.tx + rz * o.tz;
          const px = o.u0 + o.tx * proj, pz = o.v0 + o.tz * proj;
          if (Math.hypot(ex - px, ez - pz) > o.thick * 0.5 + 0.05) continue;
          const dSigned = (px - ex) * outDirX + (pz - ez) * outDirZ;
          if (proj > 0.08 && proj < o.totalL - 0.08) {
            hasPerpThrough = true;
            if (!throughRef || o.thick > throughRef.o.thick) throughRef = { o, dSigned };
          } else if (proj >= -EPS && proj <= o.totalL + EPS) {
            if (proj < o.totalL * 0.5) perpPosEnd = { o, dSigned };
            else perpNegEnd = { o, dSigned };
            if (!perpCorner || o.thick > perpCorner.o.thick) perpCorner = { o, dSigned };
          }
        }
      }
      if (!hasPerpThrough && perpPosEnd && perpNegEnd) {
        hasPerpThrough = true;
        throughRef = perpPosEnd.o.thick >= perpNegEnd.o.thick ? perpPosEnd : perpNegEnd;
      }
      if (hasPerpThrough && throughRef) {
        return { trim: -(throughRef.dSigned - throughRef.o.thick * 0.5), capTrim: -(throughRef.dSigned - (throughRef.o.thick * 0.5 + CAP_OV)) };
      }
      if (hasCollinear) return { trim: 0, capTrim: 0 };
      if (perpCorner) {
        const { o, dSigned } = perpCorner;
        let isPrimary = false;
        if (Math.abs(s.thick - o.thick) > 0.01) isPrimary = s.thick > o.thick;
        else if (Math.abs(Math.abs(s.tx) - Math.abs(o.tx)) > 0.02) isPrimary = Math.abs(s.tx) > Math.abs(o.tx);
        else isPrimary = (s.tx * s.tz > 0);
        if (isPrimary) {
          return { trim: -(dSigned + o.thick * 0.5), capTrim: -(dSigned + o.thick * 0.5 + CAP_OV) };
        }
        return { trim: -(dSigned - o.thick * 0.5), capTrim: -(dSigned - (o.thick * 0.5 + CAP_OV)) };
      }
      return { trim: 0, capTrim: 0 };
    };

    const doorH = INTERIOR_STANDARDS.DOOR_H;
    for (let i = 0; i < pendingWalls.length; i++) {
      const w = pendingWalls[i];
      if (w.skipEmit) continue;
      const { u0, v0, tx, tz, totalL, h, thick, mat, matBase, doors, hasBase, hasCap, collide, dadoSide } = w;
      const nx = tz, nz = -tx;
      const rotY = Math.atan2(tx, tz);
      const auto0 = (w.trimStart === null || w.capTrimStart === null) ? queryEnd(i, 0) : { trim: 0, capTrim: 0 };
      const auto1 = (w.trimEnd === null || w.capTrimEnd === null) ? queryEnd(i, 1) : { trim: 0, capTrim: 0 };
      const bodyStart = w.trimStart !== null ? w.trimStart : auto0.trim;
      const bodyEnd = totalL - (w.trimEnd !== null ? w.trimEnd : auto1.trim);
      const capStart = w.capTrimStart !== null ? w.capTrimStart : auto0.capTrim;
      const capEnd = totalL - (w.capTrimEnd !== null ? w.capTrimEnd : auto1.capTrim);
      const fullCapContinuous = hasCap && (doors.length === 0 || h > doorH + 0.06);

      const sorted = [...doors].sort((a, b) => a.pos - b.pos);
      let cursor = bodyStart;
      const emitSolidSeg = (s0, s1) => {
        const segL = s1 - s0;
        if (segL < 0.04) return;
        const sm = (s0 + s1) * 0.5;
        const cx = ox + u0 + tx * sm, cz = oz + v0 + tz * sm;
        emitBox(mat, cx, floorY + h * 0.5, cz, thick, h, segL, rotY, h > 1.5);
        if (hasCap && !fullCapContinuous) {
          emitBox(M.wallCap, cx, floorY + h + CAP_H * 0.5, cz, thick + CAP_OV * 2, CAP_H, segL, rotY);
        }
        if (hasBase) {
          const baseL = Math.max(0.04, segL - 0.04);
          emitBox(matBase, cx + nx * (thick * 0.5 + 0.012), floorY + 0.065, cz + nz * (thick * 0.5 + 0.012), 0.024, 0.13, baseL, rotY);
          emitBox(matBase, cx - nx * (thick * 0.5 + 0.012), floorY + 0.065, cz - nz * (thick * 0.5 + 0.012), 0.024, 0.13, baseL, rotY);
        }
        if (dadoSide && h >= 2.2) {
          const dOff = thick * 0.5 + 0.014;
          emitBox(M.dadoRail, cx + nx * dadoSide * dOff, floorY + 1.12, cz + nz * dadoSide * dOff, 0.026, 0.06, Math.max(0.04, segL - 0.04), rotY);
        }
        if (collide && wallSegments) {
          wallSegments.push({ x0: ox + u0 + tx * s0, z0: oz + v0 + tz * s0, x1: ox + u0 + tx * s1, z1: oz + v0 + tz * s1, halfT: thick * 0.5 + 0.02 });
        }
        if (floorPlanCapture) {
          floorPlanCapture.walls.push([mapX(ox + u0 + tx * s0), mapZ(oz + v0 + tz * s0), mapX(ox + u0 + tx * s1), mapZ(oz + v0 + tz * s1), thick * scaleXZ]);
        }
      };

      for (const d of sorted) {
        const dw = d.w ?? (d.double ? 2.10 : 1.40);
        const a = Math.max(cursor, d.pos - dw * 0.5);
        const b = Math.min(bodyEnd, d.pos + dw * 0.5);
        emitSolidSeg(cursor, a);
        const dCx = ox + u0 + tx * d.pos, dCz = oz + v0 + tz * d.pos;
        const headH = Math.max(0.24, h - doorH);
        if (h > doorH + 0.06) emitBox(mat, dCx, floorY + doorH + headH * 0.5, dCz, thick, headH, dw, rotY);
        const fMat = d.steelFrame ? M.steel : M.doorFrame;
        for (const s of [a + 0.04, b - 0.04]) emitBox(fMat, ox + u0 + tx * s, floorY + doorH * 0.5, oz + v0 + tz * s, thick + 0.05, doorH, 0.08, rotY);
        emitBox(fMat, dCx, floorY + doorH - 0.04, dCz, thick + 0.05, 0.08, dw, rotY);
        emitBox(d.steelFrame ? M.steel : M.baseDark, dCx, floorY + 0.010, dCz, thick + 0.02, 0.012, dw - 0.08, rotY);
        if (!d.noLeaf) {
          const swingDir = d.swingSign ?? 1;
          const openRad = ((d.openDeg ?? 74) * Math.PI) / 180;
          const addLeaf = (hingeS, leafW, flipSide) => {
            const hx = ox + u0 + tx * hingeS, hz = oz + v0 + tz * hingeS;
            const alongSign = flipSide ? -1 : 1;
            const dirX = tx * alongSign * Math.cos(openRad) + nx * swingDir * Math.sin(openRad);
            const dirZ = tz * alongSign * Math.cos(openRad) + nz * swingDir * Math.sin(openRad);
            const lx = hx + dirX * (leafW * 0.5), lz = hz + dirZ * (leafW * 0.5);
            const leafRot = Math.atan2(dirX, dirZ);
            emitBox(d.whiteDoor ? M.cabinetWhite : M.doorOak, lx, floorY + (doorH - 0.06) * 0.5, lz, 0.055, doorH - 0.08, leafW - 0.04, leafRot, true);
            const hdlX = hx + dirX * (leafW - 0.14), hdlZ = hz + dirZ * (leafW - 0.14);
            emitBox(M.steel, hdlX, floorY + 1.00, hdlZ, 0.12, 0.032, 0.10, leafRot);
            if (d.hasGlass) emitBox(M.glassClear, lx, floorY + 1.36, lz, 0.072, 0.86, 0.18, leafRot);
          };
          if (d.double) { addLeaf(a + 0.06, dw * 0.48, false); addLeaf(b - 0.06, dw * 0.48, true); }
          else addLeaf(a + 0.06, Math.min(0.92, dw - 0.12), false);
        }
        if (floorPlanCapture) {
          floorPlanCapture.doors.push([mapX(ox + u0 + tx * a), mapZ(oz + v0 + tz * a), mapX(ox + u0 + tx * b), mapZ(oz + v0 + tz * b)]);
        }
        cursor = b;
      }
      emitSolidSeg(cursor, bodyEnd);
      if (fullCapContinuous && capEnd - capStart > 0.04) {
        const cm = (capStart + capEnd) * 0.5;
        emitBox(M.wallCap, ox + u0 + tx * cm, floorY + h + CAP_H * 0.5, oz + v0 + tz * cm, thick + CAP_OV * 2, CAP_H, capEnd - capStart, rotY);
      }
    }
    pendingWalls.length = 0;
  };

  return {
    addWallRun,
    addCurtainWallRun,
    addMiterCorner135,
    addAcuteWallEnd45,
    flush,
  };
}
