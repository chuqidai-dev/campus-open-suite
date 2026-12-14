/**
 * campus-waterfront-kit.js —— 中式园林水面围合 × 极简折面雕塑艺术表达可复用引擎套件（SSOT）
 *
 * 视觉底座：例图极简折面微缩地景语法（大块面切石 + 暖阳/冷薰衣草影切分 + 绿顶切石崖台 + 宽窄呼吸图形白浪环 + 极简稀疏提点）
 * 空间哲学：拙政园 / 狮子林 / 网师园「理水驳岸六境」水面围合系统（疏密、曲直、虚实、高低、藏露、规整 vs 自然）
 *
 * 工程铁律：
 * 1) 零新增着色器变体（仅标准 MeshStandardMaterial + 共享 CAMPUS_LAWN_MAT + 基础透明白水际，全部矶石/微礁合批为 3 DrawCall）；
 * 2) 零闪烁防线：连续主沿保证 |offWater| - maxDev >= 0.20m 严封深色湖盆壁；各石板顶/底标高微错开杜绝 coplanarH/coplanarV；
 *    草顶网格严用 *_TopCap 命名（禁用 Grass/Leaf 避免 foliageRecvShadow 误判）；
 * 3) 自动输出 footprints 与 isInsideWaterfrontStructure(x, z, pad)，供荷叶/芦苇/香蒲 1 行代码自动避让零穿石！
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_LAWN_MAT } from './campus-materials.js';

export const WATERFRONT_PARADIGM = Object.freeze({
  // 真正彻底去环化 · 360° 零圈带五类真边界咬合系统（严禁任何 360° 连续凸起压边圈带，哪怕 0.5m 细圈也不允许！）
  edgeTypologies: {
    monolithic_stone_bank:   { targetShare: [0.35, 0.45], wOffLandAnchor: [0.18, 0.38], desc: '图2式大块面叠石直接成岸（顶层大石板直接锚入铺装/草坪，石后零圈带！）' },
    flush_paving_dropoff:    { targetShare: [0.20, 0.30], overhangWater: 0.04, desc: '铺装 100% 齐平直抵水际（将铺装洞口吸附至湖岸并向水微悬 4cm，直接落于同源青灰水彩盆壁，彻底零压边条！）' },
    turf_capped_cliff:       { targetShare: [0.15, 0.25], mossCap: true, desc: '绿顶切石折崖直切入水（草坪 CAMPUS_LAWN_MAT 直延至切石崖顶，草石咬合藏岸于绿）' },
    sunken_ceremonial_steps: { maxShare: 0.20, tiers: '2-3', desc: '礼仪下沉亲水石阶（仅主入口弧湾，铺装齐平向下沉出 2-3 阶引水入怀，台阶后绝无挡圈！）' },
    architectural_and_reefs: { reefCountRange: [2, 5], desc: '桥堤/卧石构筑直插水体 + 2-5 组离岸水中孤卧石/覆绿微礁（宽幅呼吸白浪环，消解外框封闭感）' },
  },
  // 同水系视觉统一铁律：湖盆直落壁、主湖、桥下连通小水湾、亲水假山叠石与水中步汀 100% 共享同套青灰水彩石色与冷薰衣草影
  palette: {
    basinWallHex: 0xbec6d1,
    rimLightHex: 0xd4dae2,
    tierMidHex: 0xc2c9d4,
    tierLowHex: 0xb2bac6,
    shadowEmissiveHex: 0x4e556b,
    shadowEmissiveIntensity: 0.16,
    foamHex: 0xf0f8ff,
    foamOpacity: 0.88,
  },
  antiFlicker: {
    rimWaterMinMargin: 0.16,
    slabBotYStagger: 0.015,
    foamOffsetY: 0.017,
    collarInnerOffset: 0.13,
  },
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function computeSignedAreaXZ(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return a * 0.5;
}

export function pointInPolyXZ(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i];
    const [xj, zj] = pts[j];
    const hit = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distPointToSegXZ(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/**
 * 共享水彩浅灰切石贴图工厂（上带 45° 迎光亮棱 + 中带水彩晕染踏面 + 下带冷灰立面，8× 各向异性零闪烁）
 */
let _cachedRimTex = null;
export function createWatercolorStoneRimTexture(seed = 202694) {
  if (_cachedRimTex) return _cachedRimTex;
  if (typeof document === 'undefined') return null;
  const W = 512, H = 256, GX = 64, GY = 32;
  const cellW = W / GX, cellH = H / GY;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const rnd = mulberry32(seed);

  const fillCell = (gx, gy, bw, bh, hex) => {
    ctx.fillStyle = hex;
    for (let dy = 0; dy < bh; dy++) {
      const y = gy + dy;
      if (y < 0 || y >= GY) continue;
      for (let dx = 0; dx < bw; dx++) {
        const x = ((gx + dx) % GX + GX) % GX;
        ctx.fillRect(Math.round(x * cellW), Math.round(y * cellH), Math.ceil(cellW), Math.ceil(cellH));
      }
    }
  };
  const drawPeriodicWash = (cx, cy, rx, ry, rgbaInner) => {
    for (const ox of [-W, 0, W]) {
      ctx.save();
      ctx.translate(cx + ox, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, rgbaInner);
      grad.addColorStop(1, 'rgba(216,220,226,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // ① 上带（迎光亮棱）
  ctx.fillStyle = '#e7eaee';
  ctx.fillRect(0, 0, W, 48);
  for (let i = 0; i < 6; i++) {
    drawPeriodicWash(rnd() * W, 10 + rnd() * 28, 36 + rnd() * 48, 12 + rnd() * 14,
      i % 2 === 0 ? 'rgba(244,246,249,0.45)' : 'rgba(210,215,222,0.32)');
  }
  // ② 中带（水彩浅灰踏面 + 稀疏像素色块）
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 48, W, 88); ctx.clip();
  const treadGrad = ctx.createLinearGradient(0, 48, 0, 136);
  treadGrad.addColorStop(0.0, '#dce0e5');
  treadGrad.addColorStop(0.76, '#d4d9df');
  treadGrad.addColorStop(1.0, '#c8ced6');
  ctx.fillStyle = treadGrad;
  ctx.fillRect(0, 48, W, 88);
  for (let i = 0; i < 14; i++) {
    drawPeriodicWash(rnd() * W, 56 + rnd() * 72, 38 + rnd() * 68, 22 + rnd() * 34,
      rnd() < 0.52 ? 'rgba(238,241,245,0.36)' : 'rgba(182,189,198,0.28)');
  }
  const treadBlocks = [[1, 1], [2, 1], [3, 1], [2, 2], [1, 2], [4, 2]];
  for (let i = 0; i < 18; i++) {
    const [bw, bh] = treadBlocks[Math.floor(rnd() * treadBlocks.length)];
    const hex = i < 9 ? ['#c2c8d1', '#bcc3cd', '#c7cdd5'][i % 3] : ['#e3e6eb', '#ebedf1', '#dce0e6'][i % 3];
    fillCell(Math.floor(rnd() * GX), 6 + Math.floor(rnd() * Math.max(1, 10 - bh)), bw, bh, hex);
  }
  ctx.restore();

  // ③ 下带（切石立面）
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 136, W, 120); ctx.clip();
  const wallGrad = ctx.createLinearGradient(0, 136, 0, 256);
  wallGrad.addColorStop(0.0, '#c0c6ce');
  wallGrad.addColorStop(0.68, '#b2b9c3');
  wallGrad.addColorStop(1.0, '#a2aab5');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 136, W, 120);
  for (let i = 0; i < 16; i++) {
    drawPeriodicWash(rnd() * W, 146 + rnd() * 100, 44 + rnd() * 76, 26 + rnd() * 40,
      rnd() < 0.48 ? 'rgba(216,221,228,0.32)' : 'rgba(146,154,166,0.26)');
  }
  const wallBlocks = [[2, 1], [3, 1], [4, 2], [2, 2], [1, 1], [5, 2], [3, 2]];
  for (let i = 0; i < 23; i++) {
    const [bw, bh] = wallBlocks[Math.floor(rnd() * wallBlocks.length)];
    const hex = i < 12 ? ['#a1a8b3', '#99a1ad', '#a8afb9'][i % 3] : ['#cbd0d7', '#d3d7de', '#c2c8d0'][i % 3];
    fillCell(Math.floor(rnd() * GX), 17 + Math.floor(rnd() * Math.max(1, 14 - bh)), bw, bh, hex);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  _cachedRimTex = tex;
  return tex;
}

/**
 * 不对称中式大卧石 6 边形轮廓生成器（长宽收尖、自然斜棱，彻底避免呆板矩形方砖）
 */
export function makeAsymmetricSlabPoly(len, dep, taper = 0.74, skew = 0.14) {
  return [
    [-len * 0.50, -dep * 0.42],
    [ len * 0.32, -dep * 0.50],
    [ len * 0.52, -dep * (0.10 - skew)],
    [ len * (0.44 * taper + 0.14), dep * 0.46],
    [-len * 0.24,  dep * 0.50],
    [-len * 0.54,  dep * (0.14 + skew * 0.5)],
  ];
}

/**
 * 一键构建【中式园林水面围合 × 极简折面雕塑驳岸体系】
 *
 * @param {object} opts
 * @param {Array<[number,number]>} opts.pondPts 闭合湖岸世界 XZ 多边形顶点序列
 * @param {number} [opts.groundY=0.16] 岸坪基准标高
 * @param {number} [opts.waterY=-0.72] 静水面标高
 * @param {Array<object>} [opts.ribbons=[]] 连续折面石岸/礼仪阶梯带配置（参考 terraceSpecs）
 * @param {Array<{wx:number, wz:number, slabs:Array<object>}>} [opts.capes=[]] 依岸布设的叠石矶头与低卧亲水石台
 * @param {Array<object>} [opts.reefs=[]] 独立坐标的水中孤卧石 / 覆绿微礁（{ cx, cz, yaw, len, dep, topY, mossCap, foamW, ... }）
 * @param {THREE.Texture|null} [opts.rockTex=null] 可选外部石材贴图（默认复用 createWatercolorStoneRimTexture）
 * @param {string} [opts.namePrefix='Waterfront'] 网格命名前缀（严禁在实体草顶名含 Grass/Leaf，统一用 TopCap）
 */
export function buildChineseGardenWaterfront({
  pondPts,
  groundY = 0.16,
  waterY = -0.72,
  ribbons = [], // 仅用于局部下沉礼仪弧阶（<=20%），严禁传 360° 全湖圈带！
  openWaterlineFoam = true, // 为无圈直落水铺装/草崖段自动贴合清脆白浪线
  capes = [],
  reefs = [],
  rockTex = null,
  namePrefix = 'Waterfront',
}) {
  const group = new THREE.Group();
  group.name = `${namePrefix}_ChineseGardenEnclosure`;
  const stoneTex = rockTex || createWatercolorStoneRimTexture();
  const outSign = computeSignedAreaXZ(pondPts) > 0 ? 1 : -1;
  const nP = pondPts.length;
  const footprints = [];

  const nearestIdx = (wx, wz) => {
    let best = 0, bestD2 = Infinity;
    for (let i = 0; i < nP; i++) {
      const dx = pondPts[i][0] - wx, dz = pondPts[i][1] - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  };

  // A) 误差有界大块面折线石岸 / 礼仪弧阶带构建器（内置防深色湖盆壁穿出安全锁）
  const sampleRibbon = (idxStart, idxEnd, stepArc = 4.2, maxDev = 0.16) => {
    const pts = [];
    const getTan = (i) => {
      const k = ((i % nP) + nP) % nP;
      const prev = pondPts[(k - 1 + nP) % nP];
      const next = pondPts[(k + 1) % nP];
      const ex = next[0] - prev[0], ez = next[1] - prev[1];
      const el = Math.hypot(ex, ez) || 1;
      return [ex / el, ez / el];
    };
    const pushStation = (i, sArc) => {
      const k = ((i % nP) + nP) % nP;
      const curr = pondPts[k];
      const [tx, tz] = getTan(i);
      pts.push({ x: curr[0], z: curr[1], nx: tz * outSign, nz: -tx * outSign, tx, tz, s: sArc, idx: k });
    };
    const cumS = [0];
    for (let i = idxStart + 1; i <= idxEnd; i++) {
      const p0 = pondPts[((i - 1) % nP + nP) % nP];
      const p1 = pondPts[((i % nP) + nP) % nP];
      cumS.push(cumS[cumS.length - 1] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
    }
    pushStation(idxStart, 0);
    let aIdx = idxStart;
    while (aIdx < idxEnd) {
      let best = Math.min(idxEnd, aIdx + 1);
      const sStart = cumS[aIdx - idxStart];
      const A = pondPts[((aIdx % nP) + nP) % nP];
      for (let j = aIdx + 1; j <= idxEnd; j++) {
        const B = pondPts[((j % nP) + nP) % nP];
        const dx = B[0] - A[0], dz = B[1] - A[1];
        const len = Math.hypot(dx, dz) || 1;
        let md = 0;
        for (let k = aIdx + 1; k < j; k++) {
          const P = pondPts[((k % nP) + nP) % nP];
          const d = Math.abs((P[0] - A[0]) * dz - (P[1] - A[1]) * dx) / len;
          if (d > md) md = d;
        }
        if (md > maxDev && j > aIdx + 1) break;
        best = j;
        if ((cumS[j - idxStart] - sStart) >= stepArc) break;
      }
      if (best < idxEnd && (cumS[idxEnd - idxStart] - cumS[best - idxStart]) < 1.6) best = idxEnd;
      pushStation(best, cumS[best - idxStart]);
      aIdx = best;
    }
    return pts;
  };

  for (const spec of ribbons) {
    const safeMaxDev = Math.min(spec.maxDev ?? 0.16, Math.max(0.10, Math.abs(spec.offWater ?? -0.34) - 0.16));
    const stations = sampleRibbon(spec.idxStart, spec.idxEnd, spec.stepArc ?? 4.2, safeMaxDev);
    if (stations.length < 3) continue;
    const pos = [], norm = [], uv = [], col = [], foamSegs = [];
    const pushQuad = (a, b, c, d, ua, va, ub, vb, uc, vc, ud, vd, desNx, desNy, desNz, tone = 1.0) => {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const adx = d[0] - a[0], ady = d[1] - a[1], adz = d[2] - a[2];
      let fnx = aby * adz - abz * ady, fny = abz * adx - abx * adz, fnz = abx * ady - aby * adx;
      const flip = (fnx * desNx + fny * desNy + fnz * desNz) < 0;
      if (flip) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fl; fny /= fl; fnz /= fl;
      if (!flip) {
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        uv.push(ua, va, ub, vb, uc, vc, ua, va, uc, vc, ud, vd);
      } else {
        pos.push(...a, ...c, ...b, ...a, ...d, ...c);
        uv.push(ua, va, uc, vc, ub, vb, ua, va, ud, vd, uc, vc);
      }
      for (let k = 0; k < 6; k++) {
        norm.push(fnx, fny, fnz);
        col.push(Math.min(1, tone * 0.992), Math.min(1, tone), Math.min(1, tone * 1.012));
      }
    };
    const M = stations.length, nBlocks = M - 1;
    const offLand = spec.offLand ?? 0.24, endLand = spec.endLand ?? offLand;
    const offWater = spec.offWater ?? -0.28, endWater = spec.endWater ?? offWater;
    const topY = spec.topY ?? (groundY + 0.060), botY = spec.botY ?? (waterY - 0.24);
    const batter = spec.batter ?? 0.05;
    for (let i = 0; i < nBlocks; i++) {
      const s0 = stations[i], s1 = stations[i + 1];
      const f0 = i / (M - 1), f1 = (i + 1) / (M - 1);
      const t0 = smoothstep01(Math.min(f0, 1 - f0) / 0.08);
      const t1 = smoothstep01(Math.min(f1, 1 - f1) / 0.08);
      const segEx = s1.x - s0.x, segEz = s1.z - s0.z, segEl = Math.hypot(segEx, segEz) || 1;
      const segNx = (segEz / segEl) * outSign, segNz = (-segEx / segEl) * outSign;
      const oL0 = offLand * t0 + (1 - t0) * endLand, oL1 = offLand * t1 + (1 - t1) * endLand;
      const oW0 = offWater * t0 + (1 - t0) * endWater, oW1 = offWater * t1 + (1 - t1) * endWater;
      const bevW = Math.min(0.11, Math.abs(oL0 - oW0) * 0.18);
      const yLip = topY - 0.045;
      const nW0x = s0.nx * 0.45 + segNx * 0.55, nW0z = s0.nz * 0.45 + segNz * 0.55, nW0l = Math.hypot(nW0x, nW0z) || 1;
      const nW1x = s1.nx * 0.45 + segNx * 0.55, nW1z = s1.nz * 0.45 + segNz * 0.55, nW1l = Math.hypot(nW1x, nW1z) || 1;
      const wx0 = nW0x / nW0l, wz0 = nW0z / nW0l, wx1 = nW1x / nW1l, wz1 = nW1z / nW1l;
      const inTop0 = [s0.x + s0.nx * oL0, topY, s0.z + s0.nz * oL0];
      const inTop1 = [s1.x + s1.nx * oL1, topY, s1.z + s1.nz * oL1];
      const lipIn0 = [s0.x + wx0 * (oW0 + bevW), topY, s0.z + wz0 * (oW0 + bevW)];
      const lipIn1 = [s1.x + wx1 * (oW1 + bevW), topY, s1.z + wz1 * (oW1 + bevW)];
      const lipOut0 = [s0.x + wx0 * oW0, yLip, s0.z + wz0 * oW0];
      const lipOut1 = [s1.x + wx1 * oW1, yLip, s1.z + wz1 * oW1];
      const outBot0 = [s0.x + wx0 * (oW0 - batter), botY, s0.z + wz0 * (oW0 - batter)];
      const outBot1 = [s1.x + wx1 * (oW1 - batter), botY, s1.z + wz1 * (oW1 - batter)];
      const inBot0 = [s0.x + s0.nx * oL0, botY, s0.z + s0.nz * oL0];
      const inBot1 = [s1.x + s1.nx * oL1, botY, s1.z + s1.nz * oL1];
      const u0 = s0.s / 9.5, u1 = s1.s / 9.5;
      pushQuad(inTop0, inTop1, inBot1, inBot0, u0, 0.44, u1, 0.44, u1, 0.14, u0, 0.14, segNx, 0.06, segNz, 0.98);
      pushQuad(inTop0, inTop1, lipIn1, lipIn0, u0, 0.50, u1, 0.50, u1, 0.78, u0, 0.78, 0, 1, 0, 1.0);
      pushQuad(lipIn0, lipIn1, lipOut1, lipOut0, u0, 0.82, u1, 0.82, u1, 0.98, u0, 0.98, -segNx * 0.65, 0.76, -segNz * 0.65, 1.03);
      pushQuad(lipOut0, lipOut1, outBot1, outBot0, u0, 0.46, u1, 0.46, u1, 0.02, u0, 0.02, -segNx, 0.12, -segNz, 0.97);
      if (i === 0) pushQuad(inTop0, lipOut0, outBot0, inBot0, 0, 0.46, 0.28, 0.46, 0.28, 0.02, 0, 0.02, s0.x - s1.x, 0, s0.z - s1.z, 0.94);
      if (i === nBlocks - 1) pushQuad(inTop1, lipOut1, outBot1, inBot1, 0, 0.46, 0.28, 0.46, 0.28, 0.02, 0, 0.02, s1.x - s0.x, 0, s1.z - s0.z, 0.94);
      if (topY > waterY + 0.02 && botY < waterY - 0.02) {
        const wt0 = (lipOut0[1] - waterY) / Math.max(1e-4, lipOut0[1] - outBot0[1]);
        const wt1 = (lipOut1[1] - waterY) / Math.max(1e-4, lipOut1[1] - outBot1[1]);
        foamSegs.push({
          ix0: lipOut0[0] + (outBot0[0] - lipOut0[0]) * wt0, iz0: lipOut0[2] + (outBot0[2] - lipOut0[2]) * wt0,
          ix1: lipOut1[0] + (outBot1[0] - lipOut1[0]) * wt1, iz1: lipOut1[2] + (outBot1[2] - lipOut1[2]) * wt1,
          nx: -segNx, nz: -segNz,
        });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({
      color: spec.colorHex ?? WATERFRONT_PARADIGM.palette.rimLightHex,
      map: stoneTex, vertexColors: true, roughness: 0.90, metalness: 0.0, flatShading: false,
      emissive: WATERFRONT_PARADIGM.palette.shadowEmissiveHex,
      emissiveIntensity: WATERFRONT_PARADIGM.palette.shadowEmissiveIntensity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = spec.name || `${namePrefix}_Ribbon`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (foamSegs.length > 0) {
      const wPos = [], fY = waterY + WATERFRONT_PARADIGM.antiFlicker.foamOffsetY, fW = spec.foamW ?? 0.22;
      for (const fs of foamSegs) {
        const a0 = [fs.ix0 - fs.nx * 0.03, fY, fs.iz0 - fs.nz * 0.03];
        const b0 = [fs.ix0 + fs.nx * fW,   fY, fs.iz0 + fs.nz * fW];
        const a1 = [fs.ix1 - fs.nx * 0.03, fY, fs.iz1 - fs.nz * 0.03];
        const b1 = [fs.ix1 + fs.nx * fW,   fY, fs.iz1 + fs.nz * fW];
        wPos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      fGeo.computeVertexNormals();
      const fMesh = new THREE.Mesh(fGeo, new THREE.MeshBasicMaterial({
        color: WATERFRONT_PARADIGM.palette.foamHex, transparent: true, opacity: WATERFRONT_PARADIGM.palette.foamOpacity,
        side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      fMesh.name = `${mesh.name}_Foam`;
      fMesh.renderOrder = 3;
      mesh.add(fMesh);
    }
    group.add(mesh);
  }

  // A2) 无圈开阔直落水段贴水白浪轮廓线（自动避开已自带白浪线的 ribbons 弧段）
  if (openWaterlineFoam && nP >= 3) {
    const covered = new Set();
    for (const sp of ribbons) {
      for (let s = sp.idxStart; s <= sp.idxEnd; s++) covered.add(((s % nP) + nP) % nP);
    }
    const ofPos = [];
    const fY = waterY + WATERFRONT_PARADIGM.antiFlicker.foamOffsetY - 0.002;
    const fW = 0.22;
    for (let i = 0; i < nP; i++) {
      if (covered.has(i)) continue;
      const a = pondPts[i], b = pondPts[(i + 1) % nP];
      const ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez) || 1;
      const wnx = -(ez / el) * outSign, wnz = -(-ex / el) * outSign;
      const a0 = [a[0] - wnx * 0.03, fY, a[1] - wnz * 0.03];
      const f0 = [a[0] + wnx * fW,   fY, a[1] + wnz * fW];
      const a1 = [b[0] - wnx * 0.03, fY, b[1] - wnz * 0.03];
      const f1 = [b[0] + wnx * fW,   fY, b[1] + wnz * fW];
      ofPos.push(...a0, ...a1, ...f1, ...a0, ...f1, ...f0);
    }
    if (ofPos.length > 0) {
      const ofGeo = new THREE.BufferGeometry();
      ofGeo.setAttribute('position', new THREE.Float32BufferAttribute(ofPos, 3));
      ofGeo.computeVertexNormals();
      const ofMesh = new THREE.Mesh(ofGeo, new THREE.MeshBasicMaterial({
        color: WATERFRONT_PARADIGM.palette.foamHex, transparent: true, opacity: WATERFRONT_PARADIGM.palette.foamOpacity,
        side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      ofMesh.name = `${namePrefix}_OpenWaterlineFoam`;
      ofMesh.renderOrder = 3;
      group.add(ofMesh);
    }
  }

  // B) 全部叠石矶头 / 低卧平矶 / 水中孤礁与覆绿微礁合批（仅 3 DrawCall：Stone + TopCap + BreathingFoam）
  const cgPos = [], cgNorm = [], cgUv = [], cgCol = [];
  const cgTopCapPos = [], cgTopCapUv = [], cgFoamPos = [];
  let slabIdx = 0;

  const pushSlabQuad = (a, b, c, d, u0, v0, u1, v1, desNx, desNy, desNz, cr, cg, cb) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const adx = d[0] - a[0], ady = d[1] - a[1], adz = d[2] - a[2];
    let fnx = aby * adz - abz * ady, fny = abz * adx - abx * adz, fnz = abx * ady - aby * adx;
    const flip = (fnx * desNx + fny * desNy + fnz * desNz) < 0;
    if (flip) { fnx = -fnx; fny = -fny; fnz = -fnz; }
    const fl = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= fl; fny /= fl; fnz /= fl;
    if (!flip) {
      cgPos.push(...a, ...b, ...c, ...a, ...c, ...d);
      cgUv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    } else {
      cgPos.push(...a, ...c, ...b, ...a, ...d, ...c);
      cgUv.push(u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1);
    }
    for (let k = 0; k < 6; k++) { cgNorm.push(fnx, fny, fnz); cgCol.push(cr, cg, cb); }
  };

  const emitSlab = ({ cx, cz, yaw = 0, ptsLocal, topY, tiltX = 0, tiltZ = 0, botY = null, batter = 0.12, tone = 1.0, warmMix = 0.0, mossCap = false, foam = true, foamW = 0.24 }) => {
    const slabBotY = botY != null ? botY : (waterY - 0.44 - (slabIdx % 7) * WATERFRONT_PARADIGM.antiFlicker.slabBotYStagger);
    slabIdx++;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const wPts = ptsLocal.map(([lx, lz]) => [cx + lx * cy - lz * sy, cz + lx * sy + lz * cy, topY + lx * tiltX + lz * tiltZ]);
    const xzPoly = wPts.map(([x, z]) => [x, z]);
    footprints.push(xzPoly);
    const N = wPts.length;
    const polySign = computeSignedAreaXZ(xzPoly) > 0 ? 1 : -1;
    const cr = Math.min(1, tone * (0.985 + warmMix * 0.085));
    const cg = Math.min(1, tone * (0.995 + warmMix * 0.045));
    const cb = Math.min(1, tone * (1.012 - warmMix * 0.055));

    const c2d = wPts.map(([x, z]) => new THREE.Vector2(x, -z));
    for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(c2d, [])) {
      const p0 = wPts[ia], p1 = wPts[ib], p2 = wPts[ic];
      const v0 = [p0[0], p0[2], p0[1]], v1 = [p1[0], p1[2], p1[1]], v2 = [p2[0], p2[2], p2[1]];
      const abx = v1[0] - v0[0], aby = v1[1] - v0[1], abz = v1[2] - v0[2];
      const acx = v2[0] - v0[0], acy = v2[1] - v0[1], acz = v2[2] - v0[2];
      let nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
      const flip = ny < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const a = v0, b = flip ? v2 : v1, c = flip ? v1 : v2;
      if (mossCap) {
        cgTopCapPos.push(...a, ...b, ...c);
        cgTopCapUv.push(a[0] * 0.16, -a[2] * 0.16, b[0] * 0.16, -b[2] * 0.16, c[0] * 0.16, -c[2] * 0.16);
      } else {
        cgPos.push(...a, ...b, ...c);
        cgUv.push((a[0] + a[2]) / 8.5, 0.62, (b[0] + b[2]) / 8.5, 0.68, (c[0] + c[2]) / 8.5, 0.65);
        for (let k = 0; k < 3; k++) { cgNorm.push(nx, ny, nz); cgCol.push(Math.min(1, cr * 1.03), Math.min(1, cg * 1.03), Math.min(1, cb * 1.03)); }
      }
    }
    const fY = waterY + WATERFRONT_PARADIGM.antiFlicker.foamOffsetY;
    const edges = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const p0 = wPts[i], p1 = wPts[j];
      const ex = p1[0] - p0[0], ez = p1[1] - p0[1], el = Math.hypot(ex, ez) || 1;
      const nx = (ez / el) * polySign, nz = (-ex / el) * polySign;
      const t0 = [p0[0], p0[2], p0[1]], t1 = [p1[0], p1[2], p1[1]];
      const b0 = [p0[0] + nx * batter, slabBotY, p0[1] + nz * batter];
      const b1 = [p1[0] + nx * batter, slabBotY, p1[1] + nz * batter];
      pushSlabQuad(b0, b1, t1, t0, 0, 0.04, el / 6.0, 0.44, nx, 0.12, nz, cr * 0.95, cg * 0.95, cb * 0.97);
      if (foam && p0[2] > waterY + 0.04 && p1[2] > waterY + 0.04 && slabBotY < waterY - 0.04) {
        const wt0 = (t0[1] - waterY) / Math.max(1e-4, t0[1] - b0[1]);
        const wt1 = (t1[1] - waterY) / Math.max(1e-4, t1[1] - b1[1]);
        const breath = 0.84 + 0.32 * (0.5 + 0.5 * Math.sin(i * 2.1 + cx * 0.7 + cz * 0.5));
        edges.push({
          ix0: t0[0] + (b0[0] - t0[0]) * wt0, iz0: t0[2] + (b0[2] - t0[2]) * wt0,
          ix1: t1[0] + (b1[0] - t1[0]) * wt1, iz1: t1[2] + (b1[2] - t1[2]) * wt1,
          nx, nz, fw: foamW * breath,
        });
      }
    }
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const prev = edges[(i - 1 + edges.length) % edges.length];
      const next = edges[(i + 1) % edges.length];
      let mx0 = e.nx + prev.nx, mz0 = e.nz + prev.nz; const ml0 = Math.hypot(mx0, mz0) || 1; mx0 /= ml0; mz0 /= ml0;
      let mx1 = e.nx + next.nx, mz1 = e.nz + next.nz; const ml1 = Math.hypot(mx1, mz1) || 1; mx1 /= ml1; mz1 /= ml1;
      const w0 = (e.fw + prev.fw) * 0.5, w1 = (e.fw + next.fw) * 0.5;
      const a0 = [e.ix0 - e.nx * 0.03, fY, e.iz0 - e.nz * 0.03], f0 = [e.ix0 + mx0 * w0, fY, e.iz0 + mz0 * w0];
      const a1 = [e.ix1 - e.nx * 0.03, fY, e.iz1 - e.nz * 0.03], f1 = [e.ix1 + mx1 * w1, fY, e.iz1 + mz1 * w1];
      cgFoamPos.push(...a0, ...a1, ...f1, ...a0, ...f1, ...f0);
    }
  };

  for (const cape of capes) {
    const k = nearestIdx(cape.wx, cape.wz);
    const pPrev = pondPts[(k - 1 + nP) % nP], pCurr = pondPts[k], pNext = pondPts[(k + 1) % nP];
    const ex = pNext[0] - pPrev[0], ez = pNext[1] - pPrev[1], el = Math.hypot(ex, ez) || 1;
    const tx = ex / el, tz = ez / el;
    const waterNx = -(ez / el) * outSign, waterNz = -(-ex / el) * outSign;
    const baseYaw = Math.atan2(tz, tx);
    for (const sp of cape.slabs) {
      emitSlab({
        cx: pCurr[0] + tx * (sp.sOff || 0) + waterNx * (sp.wOff || 0),
        cz: pCurr[1] + tz * (sp.sOff || 0) + waterNz * (sp.wOff || 0),
        yaw: baseYaw + (sp.dYaw || 0),
        ptsLocal: sp.ptsLocal || makeAsymmetricSlabPoly(sp.len, sp.dep, sp.taper ?? 0.74, sp.skew ?? 0.14),
        topY: sp.topY, tiltX: sp.tiltX || 0, tiltZ: sp.tiltZ || 0, batter: sp.batter ?? 0.12,
        tone: sp.tone ?? 1.0, warmMix: sp.warmMix ?? 0.0, mossCap: !!sp.mossCap,
        foam: sp.foam !== false, foamW: sp.foamW ?? 0.24,
      });
    }
  }
  for (const r of reefs) {
    emitSlab({
      cx: r.cx, cz: r.cz, yaw: r.yaw || 0,
      ptsLocal: r.ptsLocal || makeAsymmetricSlabPoly(r.len ?? 2.4, r.dep ?? 1.45, r.taper ?? 0.72, r.skew ?? 0.16),
      topY: r.topY ?? (waterY + (r.mossCap ? 0.34 : 0.20)),
      tiltX: r.tiltX || 0, tiltZ: r.tiltZ ?? -0.025, batter: r.batter ?? 0.16,
      tone: r.tone ?? 0.95, warmMix: r.warmMix ?? 0.16, mossCap: !!r.mossCap,
      foam: r.foam !== false, foamW: r.foamW ?? 0.42,
    });
  }

  if (cgPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgPos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(cgNorm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cgUv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cgCol, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: WATERFRONT_PARADIGM.palette.rimLightHex, map: stoneTex, vertexColors: true,
      roughness: 0.90, metalness: 0.0, flatShading: false,
      emissive: WATERFRONT_PARADIGM.palette.shadowEmissiveHex,
      emissiveIntensity: WATERFRONT_PARADIGM.palette.shadowEmissiveIntensity,
    }));
    mesh.name = `${namePrefix}_ShoreCapes_Stone`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (cgTopCapPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgTopCapPos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cgTopCapUv, 2));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, CAMPUS_LAWN_MAT);
    mesh.name = `${namePrefix}_ShoreCapes_TopCap`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (cgFoamPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgFoamPos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: WATERFRONT_PARADIGM.palette.foamHex, transparent: true, opacity: WATERFRONT_PARADIGM.palette.foamOpacity,
      side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.name = `${namePrefix}_ShoreCapes_Foam`;
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  const isInsideWaterfrontStructure = (wx, wz, pad = 0.45) => {
    for (const poly of footprints) {
      if (pointInPolyXZ(wx, wz, poly)) return true;
      if (pad > 0) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          if (distPointToSegXZ(wx, wz, a[0], a[1], b[0], b[1]) < pad) return true;
        }
      }
    }
    return false;
  };

  return { group, footprints, isInsideWaterfrontStructure };
}
