/**
 * 全站通用高校 · 街景实证外围围墙 / 铁艺栏杆 / 次级校门合批构建器（maps/_shared/campus-perimeter-kit.js）
 *
 * 设计原则：
 *   1. 100% 合批静态 BufferGeometry（每校整个 3–6km 校界围墙 + 铁艺栏杆 + 绿篱仅占 3–4 个 DrawCall，60 FPS 流畅）；
 *   2. 支持按东/南/西/北四面或局部矩形框（zoneBoxes）分样式配置真实围墙形制：
 *        - 'stone_iron_fence'   : 砖石矮基座 + 压顶石条 + 定期方柱墩与柱帽 + 深色铁艺上下横梁与竖杆（可选顶部圆环/绿篱）
 *        - 'brick_pier_wall'    : 实心砖/粉刷墙 + 勒脚基座 + 周期方柱墩与柱帽 + 坡面/平顶压顶（可选顶部传统镂空花格窗带）
 *        - 'white_pillar_wall'  : 浅暖白/米白墙段 + 对比色深灰方柱墩 + 青灰双坡瓦压顶
 *        - 'open_hedge_bollards': 敞开式修剪绿篱（CAMPUS_HEDGE_MAT, receiveShadow=false）+ 路缘石 + 等距石/钢阻车柱
 *   3. 严格避让全部校门与跨界道路/步径/水系开口（wallOpenings），次级校门仅在两侧门柱与值班亭设碰撞盒，绝不侵占车行道；
 *   4. 严格遵守全站合规与防闪红线：无商业标识、无路牌/宣传栏文字、无监控/消防/配电构件、零屋顶设备、哑光防闪材质。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { CAMPUS_HEDGE_MAT } from '../../../world-kits/src/campus-materials.js';

function hexToLinRGB(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function shadeRGB(rgb, mul) {
  return [
    Math.min(1, rgb[0] * mul),
    Math.min(1, rgb[1] * mul),
    Math.min(1, rgb[2] * mul),
  ];
}

function pushOrientedBox(bkt, cx, cy, cz, lenX, hY, thickZ, ux, uz, rgb) {
  // Local axes: X along (ux, 0, uz), Y along (0, 1, 0), Z along (-uz, 0, ux)
  const hx = lenX * 0.5, hy = hY * 0.5, hz = thickZ * 0.5;
  const nx = -uz, nz = ux;
  const pt = (lx, ly, lz) => [
    cx + ux * lx + nx * lz,
    cy + ly,
    cz + uz * lx + nz * lz,
  ];
  const emitQuad = (p0, p1, p2, p3, fnx, fny, fnz, fMul = 1.0) => {
    const col = fMul === 1.0 ? rgb : shadeRGB(rgb, fMul);
    bkt.pos.push(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
    );
    for (let k = 0; k < 6; k++) {
      bkt.norm.push(fnx, fny, fnz);
      bkt.col.push(col[0], col[1], col[2]);
    }
  };
  const v000 = pt(-hx, -hy, -hz), v100 = pt(hx, -hy, -hz), v110 = pt(hx, hy, -hz), v010 = pt(-hx, hy, -hz);
  const v001 = pt(-hx, -hy, hz),  v101 = pt(hx, -hy, hz),  v111 = pt(hx, hy, hz),  v011 = pt(-hx, hy, hz);
  // +Z face (normal = +n)
  emitQuad(v001, v101, v111, v011, nx, 0, nz, 1.00);
  // -Z face (normal = -n)
  emitQuad(v100, v000, v010, v110, -nx, 0, -nz, 0.94);
  // +Y top face
  emitQuad(v011, v111, v110, v010, 0, 1, 0, 1.06);
  // +X end face
  emitQuad(v101, v100, v110, v111, ux, 0, uz, 0.96);
  // -X end face
  emitQuad(v000, v001, v011, v010, -ux, 0, -uz, 0.96);
}

function makeVColGeo(bkt) {
  if (!bkt.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(bkt.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(bkt.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(bkt.col, 3));
  g.computeBoundingSphere();
  return g;
}

function splitWallByOpenings(a, b, openings) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.8) return [];
  const ux = dx / len, uz = dz / len;
  const cuts = [];
  for (const op of openings) {
    const t = (op.x - a[0]) * ux + (op.z - a[1]) * uz;
    if (t < -op.halfGap - 2 || t > len + op.halfGap + 2) continue;
    const px = a[0] + ux * t, pz = a[1] + uz * t;
    if (Math.hypot(op.x - px, op.z - pz) <= (op.distTol || 10.5)) {
      cuts.push([Math.max(0, t - op.halfGap), Math.min(len, t + op.halfGap)]);
    }
  }
  if (!cuts.length) return [[a[0], a[1], b[0], b[1]]];
  cuts.sort((u, v) => u[0] - v[0]);
  const out = [];
  let cur = 0;
  for (const [c0, c1] of cuts) {
    if (c0 > cur + 1.0) {
      out.push([a[0] + ux * cur, a[1] + uz * cur, a[0] + ux * c0, a[1] + uz * c0]);
    }
    cur = Math.max(cur, c1);
  }
  if (len > cur + 1.0) {
    out.push([a[0] + ux * cur, a[1] + uz * cur, b[0], b[1]]);
  }
  return out;
}

function resolveSegmentStyle(mx, mz, cx, cz, perimeterSpec) {
  const def = perimeterSpec.defaultWall || {
    style: 'stone_iron_fence',
    plinthHex: 0xa89f92,
    pierHex: 0xb6aea0,
    capHex: 0xcdc6ba,
    ironHex: 0x262b32,
    wallHex: 0xc2b9aa,
    wallH: 2.15,
    plinthH: 0.72,
    pierSpacing: 4.2,
    withHedge: false,
  };
  // 1) Check explicit zoneBoxes overrides first
  for (const zb of (perimeterSpec.wallZones || [])) {
    if (mx >= zb.minX && mx <= zb.maxX && mz >= zb.minZ && mz <= zb.maxZ) {
      return { ...def, ...zb };
    }
  }
  // 2) Check cardinal sector overrides (N / E / S / W)
  const rx = mx - cx, rz = mz - cz;
  const sec = Math.abs(rx) >= Math.abs(rz) ? (rx >= 0 ? 'E' : 'W') : (rz >= 0 ? 'S' : 'N');
  const secStyle = perimeterSpec.sectorWalls?.[sec];
  return secStyle ? { ...def, ...secStyle } : def;
}

function emitWallRun(masonryBkt, metalBkt, hedgeGeos, x0, z0, x1, z1, yBot, st) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.0) return;
  const ux = dx / len, uz = dz / len;
  const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
  const style = st.style || 'stone_iron_fence';
  const wallH = Math.max(1.2, Math.min(3.2, Number(st.wallH) || 2.15));
  const pierSpacing = Math.max(2.8, Math.min(7.0, Number(st.pierSpacing) || 4.2));
  const nBays = Math.max(1, Math.round(len / pierSpacing));
  const bayLen = len / nBays;

  const plinthRGB = hexToLinRGB(st.plinthHex ?? 0x9e978b);
  const pierRGB = hexToLinRGB(st.pierHex ?? st.plinthHex ?? 0xb2aaa0);
  const capRGB = hexToLinRGB(st.capHex ?? 0xcfc9be);
  const wallRGB = hexToLinRGB(st.wallHex ?? 0xc4b9aa);
  const ironRGB = hexToLinRGB(st.ironHex ?? 0x252a32);

  if (style === 'open_hedge_bollards') {
    // Low granite curb + continuous trimmed hedge + spaced bollards
    pushOrientedBox(masonryBkt, mx, yBot + 0.14, mz, len, 0.28, 0.72, ux, uz, plinthRGB);
    if (len >= 1.5) {
      const hg = new THREE.BoxGeometry(len - 0.12, 0.78, 0.62);
      hg.rotateY(-Math.atan2(dz, dx));
      hg.translate(mx, yBot + 0.28 + 0.39, mz);
      hedgeGeos.push(hg);
    }
    const bCount = Math.max(2, Math.floor(len / 2.6));
    for (let i = 0; i <= bCount; i++) {
      const d = (i / bCount) * len;
      pushOrientedBox(metalBkt, x0 + ux * d, yBot + 0.42, z0 + uz * d, 0.16, 0.84, 0.16, ux, uz, capRGB);
    }
    return;
  }

  if (style === 'stone_iron_fence') {
    const plinthH = Math.max(0.35, Math.min(1.15, Number(st.plinthH) || 0.72));
    // Continuous masonry base plinth + beveled stone sill
    pushOrientedBox(masonryBkt, mx, yBot + plinthH * 0.5, mz, len, plinthH, 0.44, ux, uz, plinthRGB);
    pushOrientedBox(masonryBkt, mx, yBot + plinthH + 0.055, mz, len + 0.04, 0.11, 0.52, ux, uz, capRGB);

    // Periodic piers with stepped stone caps
    const pierH = wallH + 0.14;
    const pierW = 0.52;
    for (let i = 0; i <= nBays; i++) {
      const d = i * bayLen;
      const px = x0 + ux * d, pz = z0 + uz * d;
      pushOrientedBox(masonryBkt, px, yBot + pierH * 0.5, pz, pierW, pierH, 0.54, ux, uz, pierRGB);
      pushOrientedBox(masonryBkt, px, yBot + pierH + 0.075, pz, pierW + 0.14, 0.15, 0.68, ux, uz, capRGB);
    }

    // Iron fence horizontal rails & vertical pickets inside each bay
    const fenceBotY = yBot + plinthH + 0.14;
    const fenceTopY = yBot + wallH - 0.08;
    const fenceMidY = (fenceBotY + fenceTopY) * 0.5;
    const fenceH = Math.max(0.55, fenceTopY - fenceBotY);
    const picketPitch = Math.max(0.32, Math.min(0.55, Number(st.picketPitch) || 0.42));

    for (let bi = 0; bi < nBays; bi++) {
      const s0 = bi * bayLen + pierW * 0.5;
      const s1 = (bi + 1) * bayLen - pierW * 0.5;
      const span = s1 - s0;
      if (span < 0.4) continue;
      const sm = (s0 + s1) * 0.5;
      const bx = x0 + ux * sm, bz = z0 + uz * sm;
      // Top & bottom iron rails (+ mid accent rail if tall)
      pushOrientedBox(metalBkt, bx, fenceTopY, bz, span + 0.04, 0.065, 0.065, ux, uz, ironRGB);
      pushOrientedBox(metalBkt, bx, fenceBotY + 0.05, bz, span + 0.04, 0.06, 0.06, ux, uz, ironRGB);
      if (fenceH >= 1.1) {
        pushOrientedBox(metalBkt, bx, fenceTopY - 0.24, bz, span + 0.04, 0.045, 0.05, ux, uz, ironRGB);
      }
      // Vertical pickets
      const nPick = Math.max(2, Math.floor(span / picketPitch));
      for (let pi = 1; pi < nPick; pi++) {
        const pd = s0 + (pi / nPick) * span;
        pushOrientedBox(metalBkt, x0 + ux * pd, fenceMidY, z0 + uz * pd, 0.042, fenceH, 0.042, ux, uz, ironRGB);
      }
    }
  } else {
    // 'brick_pier_wall' or 'white_pillar_wall' — solid masonry/plaster bays + piers + coping (+ optional pierced lattice top!)
    const plinthH = Math.max(0.32, Math.min(0.75, Number(st.plinthH) || 0.46));
    const hasLattice = st.openTopLattice === true;
    const solidH = hasLattice ? Math.max(1.2, wallH - 0.52) : wallH;

    // Continuous base plinth
    pushOrientedBox(masonryBkt, mx, yBot + plinthH * 0.5, mz, len, plinthH, 0.48, ux, uz, plinthRGB);
    // Main wall body
    pushOrientedBox(masonryBkt, mx, yBot + plinthH + (solidH - plinthH) * 0.5, mz, len, Math.max(0.5, solidH - plinthH), 0.36, ux, uz, wallRGB);

    // Optional traditional pierced lattice frieze at top (e.g. RUC red wall with white/grey pierced parapet!)
    if (hasLattice) {
      const latY0 = yBot + solidH;
      const latH = 0.42;
      const latRGB = hexToLinRGB(st.latticeHex ?? st.capHex ?? 0xded9cf);
      // Bottom & top stringer of lattice band
      pushOrientedBox(masonryBkt, mx, latY0 + 0.05, mz, len, 0.10, 0.42, ux, uz, capRGB);
      pushOrientedBox(masonryBkt, mx, latY0 + latH + 0.06, mz, len + 0.04, 0.12, 0.46, ux, uz, capRGB);
      // Spaced vertical lattice mullions
      for (let bi = 0; bi < nBays; bi++) {
        const s0 = bi * bayLen + 0.32;
        const s1 = (bi + 1) * bayLen - 0.32;
        const span = s1 - s0;
        if (span < 0.6) continue;
        const nM = Math.max(2, Math.floor(span / 0.62));
        for (let mi = 1; mi < nM; mi++) {
          const md = s0 + (mi / nM) * span;
          pushOrientedBox(masonryBkt, x0 + ux * md, latY0 + 0.10 + (latH - 0.10) * 0.5, z0 + uz * md, 0.10, latH - 0.10, 0.24, ux, uz, latRGB);
        }
      }
    } else {
      // Coping cornice (flat or stepped pitched-style tile cap)
      const capY = yBot + solidH;
      pushOrientedBox(masonryBkt, mx, capY + 0.07, mz, len + 0.04, 0.14, 0.50, ux, uz, capRGB);
      if (style === 'white_pillar_wall' || st.pitchedCap) {
        const ridgeRGB = hexToLinRGB(st.ridgeHex ?? st.capHex ?? 0x4b515a);
        pushOrientedBox(masonryBkt, mx, capY + 0.19, mz, len + 0.02, 0.11, 0.32, ux, uz, ridgeRGB);
      }
    }

    // Proud masonry piers with caps
    const pierH = wallH + 0.16;
    const pierW = 0.54;
    for (let i = 0; i <= nBays; i++) {
      const d = i * bayLen;
      const px = x0 + ux * d, pz = z0 + uz * d;
      pushOrientedBox(masonryBkt, px, yBot + pierH * 0.5, pz, pierW, pierH, 0.54, ux, uz, pierRGB);
      pushOrientedBox(masonryBkt, px, yBot + pierH + 0.08, pz, pierW + 0.14, 0.16, 0.68, ux, uz, capRGB);
    }
  }

  // Optional tidy inner/outer green hedge ribbon (receiveShadow=false via CAMPUS_HEDGE_MAT)
  if (st.withHedge && len >= 3.0) {
    const hOff = Number(st.hedgeOffset) || 0.62;
    const nx = -uz, nz = ux;
    const hg = new THREE.BoxGeometry(len - 0.30, 0.72, 0.56);
    hg.rotateY(-Math.atan2(dz, dx));
    hg.translate(mx + nx * hOff, yBot + 0.36, mz + nz * hOff);
    hedgeGeos.push(hg);
  }
}

/**
 * 构建街景实证次级校门（无文字牌匾/无Logo/无监控/零遮挡沥青主路）
 */
function emitSecondaryGate(masonryBkt, metalBkt, glassBkt, g, yBot, addCollider) {
  const gx = Number(g.x), gz = Number(g.z);
  if (!Number.isFinite(gx) || !Number.isFinite(gz)) return;
  const rotY = Number(g.rotY) || 0;
  // Local +X runs ALONG the gate width (across the road); local +Z runs perpendicular (through the gate)
  const ux = Math.cos(rotY), uz = -Math.sin(rotY);
  const nx = -uz, nz = ux;

  const clearHalfW = Math.max(4.5, Math.min(16.0, Number(g.clearHalfW) || 6.5));
  const pierH = Math.max(3.4, Math.min(9.5, Number(g.pierH) || 5.2));
  const pierW = Math.max(1.1, Math.min(3.0, Number(g.pierW) || 1.6));
  const pierD = Math.max(1.0, Math.min(2.8, Number(g.pierD) || 1.5));
  const mainRGB = hexToLinRGB(g.pierHex ?? 0xc4b9a8);
  const baseRGB = hexToLinRGB(g.baseHex ?? 0x7e7a74);
  const capRGB = hexToLinRGB(g.capHex ?? 0xdcd5c9);
  const accentRGB = hexToLinRGB(g.accentHex ?? 0x3b424c);
  const glassRGB = hexToLinRGB(0x6b8499);

  const worldPt = (lx, lz) => [gx + ux * lx + nx * lz, gz + uz * lx + nz * lz];
  const pushLocal = (bkt, lx, ly, lz, sx, sy, sz, rgb) => {
    const [wx, wz] = worldPt(lx, lz);
    pushOrientedBox(bkt, wx, yBot + ly, wz, sx, sy, sz, ux, uz, rgb);
  };

  // Symmetrical main gate piers (strictly outside clearHalfW so asphalt & sidewalk pass 100% cleanly)
  const mainPierX = clearHalfW + pierW * 0.5;
  for (const s of [-1, 1]) {
    const px = s * mainPierX;
    // Plinth
    pushLocal(masonryBkt, px, 0.45, 0, pierW + 0.24, 0.90, pierD + 0.24, baseRGB);
    // Shaft
    pushLocal(masonryBkt, px, pierH * 0.5, 0, pierW, pierH, pierD, mainRGB);
    // Stepped crown cap
    pushLocal(masonryBkt, px, pierH + 0.16, 0, pierW + 0.36, 0.32, pierD + 0.36, capRGB);
    pushLocal(masonryBkt, px, pierH + 0.38, 0, pierW + 0.12, 0.16, pierD + 0.12, accentRGB);

    // Optional pedestrian side portal pier
    if (g.hasSidePortals !== false) {
      const sideClear = Number(g.sidePortalW) || 3.2;
      const outerX = s * (mainPierX + pierW * 0.5 + sideClear + pierW * 0.38);
      const outerH = pierH * 0.78;
      pushLocal(masonryBkt, outerX, 0.38, 0, pierW * 0.85, 0.76, pierD * 0.85, baseRGB);
      pushLocal(masonryBkt, outerX, outerH * 0.5, 0, pierW * 0.72, outerH, pierD * 0.72, mainRGB);
      pushLocal(masonryBkt, outerX, outerH + 0.12, 0, pierW * 0.94, 0.24, pierD * 0.94, capRGB);
      // Connecting low side lintel over pedestrian bay
      if (g.style === 'lintel_gate' || g.sideBeam) {
        const beamX = (px + outerX) * 0.5;
        const beamSpan = Math.abs(outerX - px);
        pushLocal(masonryBkt, beamX, outerH - 0.30, 0, beamSpan + 0.2, 0.52, pierD * 0.86, capRGB);
      }
    }

    // Pier collider only (never blocks road)
    if (typeof addCollider === 'function') {
      const [wx, wz] = worldPt(px, 0);
      const r = Math.max(pierW, pierD) * 0.55;
      addCollider(wx - r, wx + r, wz - r, wz + r);
    }
  }

  // Optional overhead lintel / modern cantilevered canopy (only for 'lintel_gate' / 'canopy_gate')
  if (g.style === 'lintel_gate' || g.style === 'canopy_gate') {
    const beamSpan = mainPierX * 2 + pierW + 1.4;
    const beamH = g.style === 'canopy_gate' ? 0.68 : 1.05;
    const beamY = pierH - beamH * 0.35;
    pushLocal(masonryBkt, 0, beamY, 0, beamSpan, beamH, pierD + 0.65, g.beamHex ? hexToLinRGB(g.beamHex) : capRGB);
    pushLocal(masonryBkt, 0, beamY + beamH * 0.5 + 0.14, 0, beamSpan + 0.6, 0.28, pierD + 1.05, accentRGB);
  }

  // Optional tidy architectural guardhouse tucked behind one pier (clean flat roof, zero rooftop gear)
  if (g.guardhouse !== false) {
    const gs = g.guardSide === -1 ? -1 : 1;
    const ghW = 3.2, ghD = 2.6, ghH = 3.1;
    const ghX = gs * (mainPierX + pierW * 0.5 + 1.9);
    const ghZ = (Number(g.inwardSign) || 1) * (pierD * 0.5 + ghD * 0.5 + 0.5);
    pushLocal(masonryBkt, ghX, 0.22, ghZ, ghW + 0.18, 0.44, ghD + 0.18, baseRGB);
    pushLocal(masonryBkt, ghX, ghH * 0.5, ghZ, ghW, ghH, ghD, mainRGB);
    pushLocal(masonryBkt, ghX, ghH + 0.16, ghZ, ghW + 0.55, 0.28, ghD + 0.55, capRGB);
    // Matte recessed window band on guardhouse front
    pushLocal(glassBkt, ghX, 1.75, ghZ - (Number(g.inwardSign) || 1) * (ghD * 0.5 + 0.04), ghW * 0.68, 1.05, 0.06, glassRGB);
    if (typeof addCollider === 'function') {
      const [wx, wz] = worldPt(ghX, ghZ);
      addCollider(wx - 1.8, wx + 1.8, wz - 1.5, wz + 1.5);
    }
  }

  // Low granite bollards flanking road edge (strictly outside vehicle lanes)
  const bollardOffZ = (Number(g.inwardSign) || 1) * -1.4;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const bx = s * (clearHalfW - 0.35 - k * 1.15);
      if (Math.abs(bx) < Math.max(3.6, clearHalfW - 2.6)) continue;
      pushLocal(metalBkt, bx, 0.38, bollardOffZ, 0.22, 0.76, 0.22, capRGB);
    }
  }
}

export function buildCampusPerimeterKit({
  parent,
  prefix,
  boundaryPts,
  enclaves = [],
  wallOpenings = [],
  yGround = 0.25,
  yEnclave = 0.24,
  perimeterSpec,
  addCollider = null,
}) {
  if (!perimeterSpec || !Array.isArray(boundaryPts) || boundaryPts.length < 3) return null;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of boundaryPts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;

  const masonryBkt = { pos: [], norm: [], col: [] };
  const metalBkt = { pos: [], norm: [], col: [] };
  const glassBkt = { pos: [], norm: [], col: [] };
  const hedgeGeos = [];

  const processPolygon = (poly, yBot) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const runs = splitWallByOpenings(a, b, wallOpenings);
      for (const [x0, z0, x1, z1] of runs) {
        const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        const st = resolveSegmentStyle(mx, mz, cx, cz, perimeterSpec);
        emitWallRun(masonryBkt, metalBkt, hedgeGeos, x0, z0, x1, z1, yBot, st);
      }
    }
  };

  processPolygon(boundaryPts, yGround);
  for (const enc of enclaves) {
    if (enc?.walled === false || !Array.isArray(enc?.polyPts) || enc.polyPts.length < 3) continue;
    processPolygon(enc.polyPts, yEnclave);
  }

  let gateCount = 0;
  for (const g of (perimeterSpec.secondaryGates || [])) {
    emitSecondaryGate(masonryBkt, metalBkt, glassBkt, g, yGround, addCollider);
    gateCount++;
  }

  const group = new THREE.Group();
  group.name = `${prefix}_StreetViewPerimeter`;
  group.userData.noBuildingFade = true;

  const masonryGeo = makeVColGeo(masonryBkt);
  if (masonryGeo) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.0,
    });
    mat.userData = { _disposableCampusMat: true };
    const m = new THREE.Mesh(masonryGeo, mat);
    m.name = `${prefix}_PerimeterMasonry`;
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    group.add(m);
  }

  const metalGeo = makeVColGeo(metalBkt);
  if (metalGeo) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.68, metalness: 0.22, envMapIntensity: 0.0,
    });
    mat.userData = { _disposableCampusMat: true };
    const m = new THREE.Mesh(metalGeo, mat);
    m.name = `${prefix}_PerimeterIronwork`;
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    group.add(m);
  }

  const glassGeo = makeVColGeo(glassBkt);
  if (glassGeo) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.0,
    });
    mat.userData = { _disposableCampusMat: true, _isWindowGlass: true };
    const m = new THREE.Mesh(glassGeo, mat);
    m.name = `${prefix}_PerimeterGuardGlass`;
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    group.add(m);
  }

  if (hedgeGeos.length) {
    // Merge all hedge BoxGeometries into 1 static mesh sharing CAMPUS_HEDGE_MAT (receiveShadow=false hard lock!)
    const pos = [], norm = [], uv = [];
    for (const raw of hedgeGeos) {
      const g = raw.index ? raw.toNonIndexed() : raw;
      const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        norm.push(n.getX(i), n.getY(i), n.getZ(i));
        uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      }
      if (g !== raw) g.dispose();
      raw.dispose();
    }
    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    hGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    hGeo.computeBoundingSphere();
    const hm = new THREE.Mesh(hGeo, CAMPUS_HEDGE_MAT);
    hm.name = `${prefix}_PerimeterHedges`;
    hm.castShadow = true;
    hm.receiveShadow = false; // AGENTS.md hard lock for CAMPUS_HEDGE_MAT
    hm.userData.noBuildingFade = true;
    group.add(hm);
  }

  parent.add(group);
  return { group, gateCount };
}
