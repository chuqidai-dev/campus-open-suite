/**
 * 全站通用高校 · 卫星真色驱动建筑立面与洁净屋顶精修合批模块（maps/_shared/campus-arch-details.js）
 *
 * 严格遵循 AGENTS.md 全站红线：
 *   1. 简洁屋顶硬红线（零豁免）：仅保留主体屋面、挑檐、女儿墙压顶、坡屋顶瓦面与干净建筑采光天窗；
 *      严禁任何屋顶设备杂物（无建筑外观构件/太阳能/建筑外观构件/建筑外观构件/设备百叶/检修房/步道）。
 *   2. 哑光防闪硬锁：所有窗户玻璃条带一律 roughness=0.88, metalness=0.0, envMapIntensity=0.0，
 *      且按法线外推 +0.055m（裙座 +0.075m / 挑檐 +0.22m），彻底杜绝任何视距下的共面 Z-fighting。
 *   3. 极致性能合批：整校数百栋建筑的所有裙座/窗带/窗框/女儿墙/坡屋顶全部合并为仅 3~4 个
 *      vertexColors 静态 BufferGeometry Mesh（3~4 DrawCall，60 FPS 流畅）。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';

function signedAreaXZ(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

function cleanRing(pts, eps = 0.25) {
  if (!Array.isArray(pts)) return [];
  const out = [];
  for (const p of pts) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > eps) out.push(p);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < eps) {
    out.pop();
  }
  return out;
}

function ensureCCW(pts) {
  // In XZ plane (+X right, +Z down), signedArea > 0 corresponds to CW in screen view (outward normal = (dz, -dx) for positive area).
  return signedAreaXZ(pts) < 0 ? pts.slice().reverse() : pts;
}

function pushQuad(bkt, p0, p1, p2, p3, nx, ny, nz, cr, cg, cb) {
  // Compute geometric normal and auto-flip winding so front face strictly matches (nx, ny, nz)
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
  const gx = uy * vz - uz * vy;
  const gy = uz * vx - ux * vz;
  const gz = ux * vy - uy * vx;
  const dot = gx * nx + gy * ny + gz * nz;
  if (dot >= 0) {
    bkt.pos.push(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
    );
  } else {
    bkt.pos.push(
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p1[0], p1[1], p1[2],
      p0[0], p0[1], p0[2], p3[0], p3[1], p3[2], p2[0], p2[1], p2[2],
    );
  }
  for (let k = 0; k < 6; k++) {
    bkt.norm.push(nx, ny, nz);
    bkt.col.push(cr, cg, cb);
  }
}

function hexToLinRGB(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function tintHex(hex, mul = 1.0) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(mul);
  return c.getHex();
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

function buildOffsetRing(pts, off) {
  // Positive area in (x, z) -> outward normal of edge a->b (dx, dz) is (dz, -dx)/len.
  const n = pts.length;
  const segN = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    segN.push([dz / len, -dx / len]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const n0 = segN[(i - 1 + n) % n];
    const n1 = segN[i];
    let bx = n0[0] + n1[0], bz = n0[1] + n1[1];
    const bl = Math.hypot(bx, bz);
    let ox, oz;
    if (bl < 1e-4) { ox = n1[0]; oz = n1[1]; }
    else {
      bx /= bl; bz /= bl;
      const dot = bx * n1[0] + bz * n1[1];
      const sc = Math.min(1.9, 1.0 / Math.max(0.45, dot));
      ox = bx * sc; oz = bz * sc;
    }
    out.push([pts[i][0] + ox * off, pts[i][1] + oz * off]);
  }
  return out;
}

function pushPrismRingBand(bkt, outerRing, innerRing, yBot, yTop, rgbTop, rgbSide) {
  const n = outerRing.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0 = outerRing[i], o1 = outerRing[j];
    const i0 = innerRing[i], i1 = innerRing[j];
    const dx = o1[0] - o0[0], dz = o1[1] - o0[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len, nz = -dx / len;
    // Outer vertical face
    pushQuad(bkt, [o0[0], yBot, o0[1]], [o1[0], yBot, o1[1]], [o1[0], yTop, o1[1]], [o0[0], yTop, o0[1]], nx, 0, nz, rgbSide[0], rgbSide[1], rgbSide[2]);
    // Inner vertical face
    pushQuad(bkt, [i1[0], yBot, i1[1]], [i0[0], yBot, i0[1]], [i0[0], yTop, i0[1]], [i1[0], yTop, i1[1]], -nx, 0, -nz, rgbSide[0] * 0.92, rgbSide[1] * 0.92, rgbSide[2] * 0.92);
    // Top cap
    pushQuad(bkt, [o0[0], yTop, o0[1]], [o1[0], yTop, o1[1]], [i1[0], yTop, i1[1]], [i0[0], yTop, i0[1]], 0, 1, 0, rgbTop[0], rgbTop[1], rgbTop[2]);
    // Bottom soffit (for projecting cornices / eaves)
    pushQuad(bkt, [i0[0], yBot, i0[1]], [i1[0], yBot, i1[1]], [o1[0], yBot, o1[1]], [o0[0], yBot, o0[1]], 0, -1, 0, rgbSide[0] * 0.80, rgbSide[1] * 0.80, rgbSide[2] * 0.80);
  }
}

function buildSlopedCapGeo(pts, holes, yEave, ridgeH) {
  // Simple inset hipped roof for 4-vertex / convex-ish footprint (clean eaves overhang + pitched slopes)
  if (holes && holes.length > 0) return null;
  if (pts.length < 4 || pts.length > 10) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;
  const bw = maxX - minX, bd = maxZ - minZ;
  if (Math.min(bw, bd) < 5.0) return null;
  const outer = buildOffsetRing(pts, 0.36);

  // For clean rectangles (4 vertices), emit true hipped ridge cap!
  if (pts.length === 4) {
    const l0 = Math.hypot(outer[1][0] - outer[0][0], outer[1][1] - outer[0][1]);
    const l1 = Math.hypot(outer[2][0] - outer[1][0], outer[2][1] - outer[1][1]);
    const isLong0 = l0 >= l1;
    const e0 = isLong0 ? outer[0] : outer[1];
    const e1 = isLong0 ? outer[1] : outer[2];
    const e2 = isLong0 ? outer[2] : outer[3];
    const e3 = isLong0 ? outer[3] : outer[0];
    const longLen = Math.max(l0, l1);
    const shortLen = Math.min(l0, l1);
    const inset = Math.min(longLen * 0.42, shortLen * 0.52);
    const ux = (e1[0] - e0[0]) / (longLen || 1);
    const uz = (e1[1] - e0[1]) / (longLen || 1);
    const rA = [(e0[0] + e3[0]) * 0.5 + ux * inset, yEave + ridgeH, (e0[1] + e3[1]) * 0.5 + uz * inset];
    const rB = [(e1[0] + e2[0]) * 0.5 - ux * inset, yEave + ridgeH, (e1[1] + e2[1]) * 0.5 - uz * inset];
    const v0 = [e0[0], yEave, e0[1]];
    const v1 = [e1[0], yEave, e1[1]];
    const v2 = [e2[0], yEave, e2[1]];
    const v3 = [e3[0], yEave, e3[1]];
    const tris = [
      [v0, v1, rB], [v0, rB, rA],
      [v2, v3, rA], [v2, rA, rB],
      [v1, v2, rB],
      [v3, v0, rA],
    ];
    return tris;
  }

  // Fallback for 5-10 vertex simple polygons: low pyramidal inset skirt
  const insetRing = outer.map(([x, z]) => [x * 0.45 + cx * 0.55, yEave + ridgeH, z * 0.45 + cz * 0.55]);
  const tris = [];
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = [outer[i][0], yEave, outer[i][1]];
    const b = [outer[j][0], yEave, outer[j][1]];
    const c = insetRing[j];
    const d = insetRing[i];
    tris.push([a, b, c], [a, c, d]);
  }
  const topC = [cx, yEave + ridgeH + 0.12, cz];
  for (let i = 0; i < n; i++) {
    tris.push([insetRing[i], insetRing[(i + 1) % n], topC]);
  }
  return tris;
}

function pushTri(bkt, a, b, c, rgb) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  let nx = aby * acz - abz * acy;
  let ny = abz * acx - abx * acz;
  let nz = abx * acy - aby * acx;
  let p1 = b, p2 = c;
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; p1 = c; p2 = b; }
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  bkt.pos.push(a[0], a[1], a[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  for (let k = 0; k < 3; k++) {
    bkt.norm.push(nx, ny, nz);
    bkt.col.push(rgb[0], rgb[1], rgb[2]);
  }
}

/**
 * 为 Stage 3A 全部校内建筑批量生成「裙座 + 女儿墙压顶/坡屋顶 + 真实卫星屋顶色 + 哑光韵律窗带」
 * 返回挂载到 bldgGroup 的 3 个合批 Mesh（zero rooftop equipment!）
 */
export function buildSatelliteBuildingDetails(bldgGroup, buildings, {
  groundY = 0.0,
  roofBaseY = 0.310,
  excludedIds = new Set(),
  walkthroughGateIds = new Set(),
  streetFacades = null,
  prefix = 'Campus',
} = {}) {
  const trimBkt = { pos: [], norm: [], col: [] };   // 建筑裙座、挑檐、女儿墙、坡顶压脊
  const glassBkt = { pos: [], norm: [], col: [] };  // 哑光韵律窗带（低饱和蓝灰，zero glare）
  const slopeBkt = { pos: [], norm: [], col: [] };  // 卫星真色坡屋顶瓦面 + 屋面彩膜盖

  const WIN_PAL = {
    historic:    0x6e7d8c,
    academic:    0x6a869e,
    dorm:        0x798f9f,
    residential: 0x82909c,
    sports:      0x688ba6,
    service:     0x738896,
  };
  const PLINTH_PAL = {
    historic:    0x8f796c,
    academic:    0xa6a095,
    dorm:        0x9ca5a1,
    residential: 0xa69d8e,
    sports:      0x99a3ac,
    service:     0x9e9a92,
  };
  const COPING_PAL = {
    historic:    0xc8a998,
    academic:    0xd8d2c6,
    dorm:        0xc8d2cd,
    residential: 0xd5c9b6,
    sports:      0xcbd4dc,
    service:     0xcfcac2,
  };

  let detailedCount = 0;
  let slopedCount = 0;

  for (const b of (buildings || [])) {
    if (excludedIds.has(b.id) || walkthroughGateIds.has(b.id)) continue;
    const rawPts = cleanRing(b.polyPts || [], 0.25);
    if (rawPts.length < 3) continue;
    const area = Math.abs(signedAreaXZ(rawPts));
    if (area < 55) continue;

    const pts = ensureCCW(rawPts);
    const sf = streetFacades && b.id ? streetFacades[b.id] : null;
    const h = Math.max(3.6, Math.min(130, Number(sf?.height ?? b.height) || 12.0));
    const yTop = roofBaseY + h;
    const cat = WIN_PAL[b.category] ? b.category : 'academic';
    const roofKind = sf?.roofKind || b.satRoofKind || 'flat_parapet';
    const satHex = Number.isFinite(sf?.roofHex) ? sf.roofHex : (Number.isFinite(b.satRoofHex) ? b.satRoofHex : null);
    const plinthHex = Number.isFinite(sf?.plinthHex) ? sf.plinthHex : PLINTH_PAL[cat];
    const copingHex = Number.isFinite(sf?.trimHex) ? sf.trimHex : COPING_PAL[cat];
    const winHex = Number.isFinite(sf?.winHex) ? sf.winHex : WIN_PAL[cat];

    // 1) 地面石材勒脚裙座（高 0.90m，外扩 +0.075m）
    const plinthH = Math.min(1.6, Math.max(0.55, Number(sf?.plinthH) || (h * 0.10)));
    const pOuter = buildOffsetRing(pts, 0.075);
    const pInner = buildOffsetRing(pts, -0.02);
    pushPrismRingBand(
      trimBkt, pOuter, pInner,
      groundY, groundY + plinthH + 0.31,
      hexToLinRGB(tintHex(plinthHex, 1.06)),
      hexToLinRGB(plinthHex),
    );

    // 2) 洁净屋顶处理（100% 遵循简洁屋顶硬红线，零设备杂物！）
    const isSloped = /^hipped_/.test(roofKind);
    let slopedBuilt = false;
    if (isSloped && area >= 90 && area <= 7500) {
      const spanMin = Math.min(b.maxX - b.minX, b.maxZ - b.minZ);
      const ridgeH = Math.max(1.3, Math.min(4.6, spanMin * 0.18));
      const tris = buildSlopedCapGeo(pts, b.holes, yTop + 0.04, ridgeH);
      if (tris && tris.length) {
        const slopeHex = satHex ?? (
          roofKind === 'hipped_red' ? 0xb4624c
            : roofKind === 'hipped_blue' ? 0x5c809e
              : roofKind === 'hipped_green' ? 0x4f7f68
                : 0x7b8086
        );
        const slopeRGB = hexToLinRGB(slopeHex);
        const shadeRGB = [slopeRGB[0] * 0.90, slopeRGB[1] * 0.90, slopeRGB[2] * 0.90];
        for (let ti = 0; ti < tris.length; ti++) {
          const [a, c, d] = tris[ti];
          pushTri(slopeBkt, a, c, d, ti % 2 === 0 ? slopeRGB : shadeRGB);
        }
        // 洁净挑檐压边
        const eOuter = buildOffsetRing(pts, 0.42);
        const eInner = buildOffsetRing(pts, -0.05);
        pushPrismRingBand(
          trimBkt, eOuter, eInner,
          yTop - 0.18, yTop + 0.08,
          hexToLinRGB(copingHex),
          hexToLinRGB(tintHex(copingHex, 0.90)),
        );
        slopedBuilt = true;
        slopedCount++;
      }
    }

    if (!slopedBuilt) {
      // 现代建筑：干净空心女儿墙 + 微挑檐压顶 + 卫星真色屋面微沉帽（严禁放任何屋顶设备！）
      const paraH = h >= 8 ? 0.62 : 0.42;
      const paraOuter = buildOffsetRing(pts, 0.05);
      const paraInner = buildOffsetRing(pts, -0.40);
      const copeHex = satHex ? tintHex(satHex, 1.05) : copingHex;
      pushPrismRingBand(
        trimBkt, paraOuter, paraInner,
        yTop - 0.02, yTop + paraH,
        hexToLinRGB(copingHex),
        hexToLinRGB(copeHex),
      );
      // 顶部轻盈挑檐线脚（外挑 +0.20m，厚 0.22m，与女儿墙底保持 5mm 净距）
      if (h >= 7.0) {
        const cOuter = buildOffsetRing(pts, 0.20);
        const cInner = buildOffsetRing(pts, 0.02);
        pushPrismRingBand(
          trimBkt, cOuter, cInner,
          yTop - 0.245, yTop - 0.025,
          hexToLinRGB(copingHex),
          hexToLinRGB(tintHex(copingHex, 0.94)),
        );
      }
      // 卫星真实屋顶色薄膜层（抬高 +0.032m，严格保留中庭镂空，zero Z-fighting！）
      if (satHex && area >= 65) {
        const sh = new THREE.Shape();
        const rPts = buildOffsetRing(pts, -0.34);
        if (rPts.length >= 3 && Math.abs(signedAreaXZ(rPts)) > 12) {
          sh.moveTo(rPts[0][0], -rPts[0][1]);
          for (let i = 1; i < rPts.length; i++) sh.lineTo(rPts[i][0], -rPts[i][1]);
          sh.closePath();
          if (Array.isArray(b.holes)) {
            for (const hRaw of b.holes) {
              const hc = cleanRing(hRaw, 0.25);
              if (hc.length < 3 || Math.abs(signedAreaXZ(hc)) < 6) continue;
              const hp = new THREE.Path();
              hp.moveTo(hc[0][0], -hc[0][1]);
              for (let i = 1; i < hc.length; i++) hp.lineTo(hc[i][0], -hc[i][1]);
              hp.closePath();
              sh.holes.push(hp);
            }
          }
          const rg = new THREE.ShapeGeometry(sh, 1);
          rg.rotateX(-Math.PI * 0.5);
          rg.translate(0, yTop + 0.032, 0);
          const nrg = rg.index ? rg.toNonIndexed() : rg;
          const pos = nrg.getAttribute('position');
          const rgb = hexToLinRGB(satHex);
          for (let i = 0; i < pos.count; i++) {
            slopeBkt.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
            slopeBkt.norm.push(0, 1, 0);
            slopeBkt.col.push(rgb[0], rgb[1], rgb[2]);
          }
          if (nrg !== rg) nrg.dispose();
          rg.dispose();
        }
      }
    }

    // 3) 建筑立面水平哑光窗带、腰线与节律竖向窗间（外推 +0.055m 绝不闪烁；支持街景实证立面样式）
    if (h >= 5.5 && area >= 80 && (cat !== 'sports' || sf?.winStyle)) {
      const winStyle = sf?.winStyle || 'punched';
      const defaultFloorH = (cat === 'dorm' || cat === 'residential') ? 3.1 : 3.65;
      const numFloors = Number.isFinite(sf?.floors)
        ? Math.max(1, Math.min(30, Math.round(sf.floors)))
        : Math.max(1, Math.min(28, Math.floor((h - 1.6) / defaultFloorH)));
      const floorH = Number.isFinite(sf?.floors)
        ? Math.max(2.7, (h - 1.4) / numFloors)
        : defaultFloorH;
      const winH = winStyle === 'curtain'
        ? Math.min(floorH - 0.55, 2.35)
        : (winStyle === 'ribbon'
            ? Math.min(floorH - 1.15, 1.72)
            : ((cat === 'dorm' || cat === 'residential') ? 1.28 : 1.58));
      const winRGB = hexToLinRGB(winHex);
      const winDarkRGB = [winRGB[0] * 0.88, winRGB[1] * 0.88, winRGB[2] * 0.88];
      const trimRGB = hexToLinRGB(copingHex);
      const n = pts.length;
      const bayPitch = Number.isFinite(sf?.bayPitch)
        ? sf.bayPitch
        : (winStyle === 'ribbon' ? 8.5 : ((cat === 'dorm' || cat === 'residential') ? 4.4 : 5.2));
      const bayPad = winStyle === 'ribbon' ? 0.16 : (winStyle === 'curtain' ? 0.34 : 0.58);

      // 街景实证层间腰线 / 阳台挑板（仅针对已校准临街楼，外扩 +0.14m 零共面）
      if (sf && (sf.hasStringCourse || winStyle === 'ribbon' || winStyle === 'balcony')) {
        const scStep = numFloors > 10 ? 2 : 1;
        const scOuter = buildOffsetRing(pts, winStyle === 'balcony' ? 0.17 : 0.12);
        const scInner = buildOffsetRing(pts, 0.01);
        for (let f = 1; f < numFloors; f += scStep) {
          const sy = roofBaseY + 1.35 + f * floorH;
          if (sy > yTop - 1.2) break;
          pushPrismRingBand(
            trimBkt, scOuter, scInner,
            sy - 0.11, sy + 0.11,
            trimRGB,
            [trimRGB[0] * 0.92, trimRGB[1] * 0.92, trimRGB[2] * 0.92],
          );
        }
      }

      for (let i = 0; i < n; i++) {
        const a = pts[i], c = pts[(i + 1) % n];
        const dx = c[0] - a[0], dz = c[1] - a[1];
        const segLen = Math.hypot(dx, dz);
        if (segLen < 4.5) continue;
        const ux = dx / segLen, uz = dz / segLen;
        const nx = dz / segLen, nz = -dx / segLen;
        const off = 0.055;
        const bays = Math.max(1, Math.min(28, Math.floor((segLen - 1.2) / bayPitch)));
        const usedSpan = bays * bayPitch;
        const sStart = (segLen - usedSpan) * 0.5;
        for (let f = 0; f < numFloors; f++) {
          const wy0 = roofBaseY + 1.45 + f * floorH + (winStyle === 'curtain' ? 0.25 : 0.50);
          const wy1 = wy0 + winH;
          if (wy1 > yTop - 0.85) break;
          const rgb = (f % 2 === 0) ? winRGB : winDarkRGB;
          for (let bi = 0; bi < bays; bi++) {
            const s0 = sStart + bi * bayPitch + bayPad;
            const s1 = sStart + (bi + 1) * bayPitch - bayPad;
            if (s1 - s0 < 0.8) continue;
            pushQuad(
              glassBkt,
              [a[0] + ux * s0 + nx * off, wy0, a[1] + uz * s0 + nz * off],
              [a[0] + ux * s1 + nx * off, wy0, a[1] + uz * s1 + nz * off],
              [a[0] + ux * s1 + nx * off, wy1, a[1] + uz * s1 + nz * off],
              [a[0] + ux * s0 + nx * off, wy1, a[1] + uz * s0 + nz * off],
              nx, 0, nz, rgb[0], rgb[1], rgb[2],
            );
          }
        }
      }
    }

    detailedCount++;
  }

  let meshCount = 0;
  const trimGeo = makeVColGeo(trimBkt);
  if (trimGeo) {
    const m = new THREE.Mesh(trimGeo, new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.91, metalness: 0.0, envMapIntensity: 0.0,
    }));
    m.material.userData = { _disposableCampusMat: true };
    m.name = `${prefix}_3A_ArchTrim`;
    m.castShadow = false;
    m.receiveShadow = true;
    bldgGroup.add(m);
    meshCount++;
  }
  const slopeGeo = makeVColGeo(slopeBkt);
  if (slopeGeo) {
    const m = new THREE.Mesh(slopeGeo, new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.89, metalness: 0.0, envMapIntensity: 0.0,
    }));
    m.material.userData = { _disposableCampusMat: true };
    m.name = `${prefix}_3A_SatRoofCaps`;
    m.castShadow = false;
    m.receiveShadow = true;
    bldgGroup.add(m);
    meshCount++;
  }
  const winGeo = makeVColGeo(glassBkt);
  if (winGeo) {
    const winBandMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.0,
    });
    winBandMat.userData = { _disposableCampusMat: true };
    const m = new THREE.Mesh(winGeo, winBandMat);
    m.name = `${prefix}_3A_FacadeWindowBands`;
    m.castShadow = false;
    m.receiveShadow = true;
    bldgGroup.add(m);
    meshCount++;
  }

  return { detailedCount, slopedCount, meshCount };
}
