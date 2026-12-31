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
  // 终稿 v3.0：连续不断档 · 去环化中式园林垒石驳岸体系（零 360° 统一人工灰圈 + 零裸露铺装断口！）
  // 核心手法：全湖 360° 统一由大小错落、进退呼吸、高低起伏的非对称大块面切石首尾咬合连成一体，
  // 突出矶头（3–4 阶叠石 + 局部绿顶切石崖 + 离岸孤卧石）与内收连岸卧石（2 阶低窄错角石）节奏交替，
  // 并与主入口下沉礼仪弧阶、亲水石阶、探水卧石及拱桥 0mm 咬合。
  edgeTypologies: {
    promontory_stone_cape:   { depRange: [2.0, 2.5], tiers: '3-4', desc: '突出叠石矶头（3-4 块大尺度非对称切石错落探水 2.2-2.6m，偶配绿顶切石崖）' },
    connecting_stone_bank:   { depRange: [1.3, 1.7], tiers: '2',   desc: '内收连岸卧石（2 块低窄错角切石首尾咬合各矶头与构筑物，保证 360° 驳岸不断档而绝不环化！）' },
    turf_capped_cliff:       { mossCap: true, desc: '绿顶切石折崖（草坪 CAMPUS_LAWN_MAT 直延至切石崖顶，草石咬合）' },
    sunken_ceremonial_steps: { maxShare: 0.20, tiers: '2-3', desc: '主入口下沉礼仪亲水石阶（铺装直入第一阶，台阶后绝无凸起灰条）' },
    architectural_and_reefs: { reefCountRange: [2, 5], desc: '桥堤/探水卧石与连续垒石 0mm 咬合 + 2-5 组宽幅呼吸白浪环水中孤卧石/覆绿微礁' },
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
    const slabTopY = topY + ((slabIdx % 3) * 0.022 - 0.022); // 22mm 砌筑微高差清零 coplanarH
    const slabBotY = botY != null ? botY : (waterY - 0.44 - (slabIdx % 7) * WATERFRONT_PARADIGM.antiFlicker.slabBotYStagger);
    slabIdx++;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const wPts = ptsLocal.map(([lx, lz]) => [cx + lx * cy - lz * sy, cz + lx * sy + lz * cy, slabTopY + lx * tiltX + lz * tiltZ]);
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

function chamferNonObtusePolyXZ(poly, {
  minDeg = 112,
  chamfer = 0.36,
  maxFrac = 0.34,
  minEdge = 0.18,
  passes = 2,
} = {}) {
  let cur = poly;
  const minRad = (minDeg * Math.PI) / 180;
  for (let pass = 0; pass < passes; pass++) {
    const N = cur.length;
    if (N < 3) return cur;
    const out = [];
    let changed = false;
    for (let i = 0; i < N; i++) {
      const prev = cur[(i - 1 + N) % N];
      const curr = cur[i];
      const next = cur[(i + 1) % N];
      const v1x = prev[0] - curr[0], v1z = prev[1] - curr[1];
      const v2x = next[0] - curr[0], v2z = next[1] - curr[1];
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < minEdge || l2 < minEdge) { out.push(curr); continue; }
      const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / (l1 * l2)));
      const ang = Math.acos(dot);
      if (ang < minRad) {
        const c1 = Math.min(chamfer, l1 * maxFrac);
        const c2 = Math.min(chamfer, l2 * maxFrac);
        out.push([curr[0] + (v1x / l1) * c1, curr[1] + (v1z / l1) * c1]);
        out.push([curr[0] + (v2x / l2) * c2, curr[1] + (v2z / l2) * c2]);
        changed = true;
      } else {
        out.push(curr);
      }
    }
    cur = out;
    if (!changed) break;
  }
  return cur;
}

/**
 * 绿园 v6.0 精髓同源 · 全站统一【③ 中国古典园林 · 大开大合多阶叠石驳岸】单一真源生成器（SSOT）
 *
 * 严格还原学院路绿园终稿（green-garden.js v6.0）的四大核心美学精髓，彻底告别「等距排骨链」「小碎石堆」「光草坡漏缝」：
 *   1. 100% 连续不断档（一圈皆石、零裸草接水）：自动沿 skipPred（桥洞/规整月台）切分开放/闭合岸段，端头 0mm 咬合；
 *   2. 大开大合【退让低平曲石湾 × 宏阔非对称多阶大岬】疏密大呼吸（打破等宽规整！）：
 *      - 约 36–42% 岸线为「安静退让低平曲石湾」（长短不一 4–8m 低矮非平行卧石，陆水双边柔和微变、绝非硬直路缘石）；
 *      - 约 58–64% 岸线骤然起伏舒展为「绿园 4 大非对称雕塑大岬原型（W2 阔台斜落 / N2 高低断阶悬崖 / W1 错位互咬中矶 / S1 重压冠石大矶）」
 *        + 随机左右镜像，相邻两岬绝不雷同！
 *   3. 真正上下重力压叠（3–4 阶立体跌落 + 1.5 层单侧半阶斜石打破死板两层套路 + 偶发绿顶切石崖 + 1–2 块池中留白孤卧石）：
 *      全部石块采用绿园同源弧长-法向曲线坐标 craftArcSlab（4–6 边干净大折面 + 112°–148° 钝角削棱 + 急弯曲率自适配零尖刺），
 *      上层厚重冠石稳稳骑压于下层阔台后半段并投出清晰叠影，陆侧与水侧各自独立起伏互不平行；
 *   4. 块块有别又高度和谐：全池严守绿园青灰水彩石色族与冷薰衣草影（上暖亮 → 中清雅 → 下湿冷），单池仅 2–3 DrawCall！
 */
export function buildContinuousChineseGardenBank({
  pondPts,
  isIsland = false,
  groundY = 0.08,
  waterY = -0.82,
  scale = 1.0,
  seed = 2026,
  skipPred = null,
  landProbeClear = null,
  maxLandOff = null,
  maxTopYAt = null,
  foam = true,
  mossCapRatio = 0.14,
  colorHex = null,
  namePrefix = 'GardenBank',
  rockTex = null,
} = {}) {
  const group = new THREE.Group();
  group.name = `${namePrefix}_ChineseGardenMasonry`;
  const footprints = [];
  if (!Array.isArray(pondPts) || pondPts.length < 4) {
    return { group, footprints, isInsideWaterfrontStructure: () => false };
  }

  const stoneTex = rockTex || createWatercolorStoneRimTexture();
  const rnd = mulberry32(seed);
  const outSign = computeSignedAreaXZ(pondPts) > 0 ? 1 : -1;
  // landSign = +1 表示多边形外侧为陆地（湖岸）；isIsland=true 时多边形内侧为陆地
  const landSign = isIsland ? -outSign : outSign;

  // 1) 闭合岸线弧长参数化 + 平滑切法向 + 微分曲率自适配（急弯零尖刺、零折叠！）
  const rawPts = [];
  for (const p of pondPts) {
    const prev = rawPts[rawPts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.25) rawPts.push(p);
  }
  if (rawPts.length >= 2 && Math.hypot(rawPts[0][0] - rawPts[rawPts.length - 1][0], rawPts[0][1] - rawPts[rawPts.length - 1][1]) <= 0.25) {
    rawPts.pop();
  }
  const nP = rawPts.length;
  if (nP < 4) return { group, footprints, isInsideWaterfrontStructure: () => false };

  const cumS = [0];
  for (let i = 0; i < nP; i++) {
    const a = rawPts[i], b = rawPts[(i + 1) % nP];
    cumS.push(cumS[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalS = cumS[nP];
  if (totalS < 8) return { group, footprints, isInsideWaterfrontStructure: () => false };

  const wrapS = (s) => ((s % totalS) + totalS) % totalS;
  const ptAtS = (sRaw) => {
    const s = wrapS(sRaw);
    let lo = 0, hi = nP;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumS[mid] <= s) lo = mid; else hi = mid;
    }
    const a = rawPts[lo], b = rawPts[(lo + 1) % nP];
    const segL = Math.max(1e-5, cumS[lo + 1] - cumS[lo]);
    const t = (s - cumS[lo]) / segL;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const frameAtS = (sRaw) => {
    const d = Math.min(1.45 * scale, totalS * 0.08);
    const p = ptAtS(sRaw);
    const pA = ptAtS(sRaw - d);
    const pB = ptAtS(sRaw + d);
    const ex = pB[0] - pA[0], ez = pB[1] - pA[1];
    const el = Math.hypot(ex, ez) || 1;
    const tx = ex / el, tz = ez / el;
    // +n 指向陆地，-n 指向水心
    const lnx = (ez / el) * landSign;
    const lnz = (-ex / el) * landSign;
    return { x: p[0], z: p[1], tx, tz, lnx, lnz };
  };
  // 计算局部曲率方向：dotLand < 0 表示向陆地凸尖（水侧 -n 法线收敛），dotLand > 0 表示凹湾（陆侧 +n 法线收敛）
  const curvLimitsAtS = (sRaw) => {
    const d = Math.min(1.6 * scale, totalS * 0.06);
    const f0 = frameAtS(sRaw);
    const fA = frameAtS(sRaw - d);
    const fB = frameAtS(sRaw + d);
    const dtx = fB.tx - fA.tx, dtz = fB.tz - fA.tz;
    const dotLand = dtx * f0.lnx + dtz * f0.lnz;
    const maxWater = dotLand < -0.04 ? Math.max(0.42 * scale, (0.58 * 2 * d) / (-dotLand)) : 9.0 * scale;
    const maxLand = dotLand > 0.04 ? Math.max(0.28 * scale, (0.58 * 2 * d) / dotLand) : 9.0 * scale;
    return { f: f0, maxWater, maxLand };
  };

  // 动态探测陆侧可用净空（逢宽草坪允许大岬舒展深嵌草坪 +1.4..1.85m 打破平直陆边，临近步径/广场处柔收不压路！）
  const dropH = Math.max(0.02, groundY - waterY);
  const isDeepBasin = dropH > 0.42;
  const defaultLandCap = isDeepBasin ? 1.85 * scale : 1.55 * scale;
  const hardLandCap = maxLandOff != null ? maxLandOff : defaultLandCap;
  const safeLandReach = (f, desired, curvMaxLand = 9.0) => {
    const target = Math.min(hardLandCap, curvMaxLand, desired);
    if (!landProbeClear || target <= 0.24 * scale) return target;
    let best = 0.20 * scale;
    for (let r = 0.32 * scale; r <= target + 1e-3; r += 0.20 * scale) {
      const rr = Math.min(target, r);
      if (landProbeClear(f.x + f.lnx * rr, f.z + f.lnz * rr)) best = rr;
      else break;
    }
    return best;
  };
  const ptSNClamped = (sRaw, nOff) => {
    const { f, maxWater, maxLand } = curvLimitsAtS(sRaw);
    const nSafe = nOff >= 0
      ? safeLandReach(f, nOff, maxLand)
      : -Math.min(-nOff, maxWater);
    return [f.x + f.lnx * nSafe, f.z + f.lnz * nSafe];
  };

  // 简易多边形自交守卫（N <= 14，杜绝急弯处任何自交反转三角面）
  const segsIntersect = (a, b, c, d) => {
    const ccw = (p, q, r) => (r[1] - p[1]) * (q[0] - p[0]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = ccw(a, b, c), d2 = ccw(a, b, d), d3 = ccw(c, d, a), d4 = ccw(c, d, b);
    return ((d1 > 1e-7 && d2 < -1e-7) || (d1 < -1e-7 && d2 > 1e-7)) &&
           ((d3 > 1e-7 && d4 < -1e-7) || (d3 < -1e-7 && d4 > 1e-7));
  };
  const isSimplePoly = (poly) => {
    const n = poly.length;
    if (n < 3) return false;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (segsIntersect(a, b, poly[j], poly[(j + 1) % n])) return false;
      }
    }
    return true;
  };

  // 2) 高程体系（严格遵守真实现代/古典园林水岸高程规律：
  //    驳岸石头高点与岸/步道基本齐平或仅柔和微高 4–14cm，绝不堆成 50cm 挡水高墙压低道路！多层叠石向水面方向逐级跌落！）
  const tierY = (kind, r = 0.5) => {
    if (isDeepBasin) {
      switch (kind) {
        case 'bayLow':     return groundY + 0.025 + r * 0.038;
        case 'bayCap':     return groundY + 0.082 + r * 0.045;
        case 'bayWetStep': return waterY  + 0.30  + r * 0.14;
        case 'upperLow':   return groundY + 0.045 + r * 0.042;
        case 'upperHigh':  return groundY + 0.098 + r * 0.062;
        case 'crownCap':   return groundY + 0.158 + r * 0.058;
        case 'midHalf':    return groundY - 0.045 - r * 0.105;
        case 'lowerLedge': return waterY  + 0.46  + r * 0.16;
        case 'toeReef':    return waterY  + 0.165 + r * 0.080;
        case 'isoRock':    return waterY  + 0.19  + r * 0.06;
        default:           return groundY + 0.06;
      }
    }
    // 浅盆（岸坡顶 ~0.134m、步道 ~0.16–0.18m）：主岸石块与岸/路齐平或微低/微高（0.15..0.24m），绝不盖住或高耸于道路之上，向水逐级跌落！
    switch (kind) {
      case 'bayLow':     return groundY + 0.008 + r * 0.028;
      case 'bayCap':     return groundY + 0.044 + r * 0.030;
      case 'bayWetStep': return waterY  + 0.036 + r * 0.024;
      case 'upperLow':   return groundY + 0.022 + r * 0.030;
      case 'upperHigh':  return groundY + 0.056 + r * 0.044;
      case 'crownCap':   return groundY + 0.098 + r * 0.044;
      case 'midHalf':    return waterY  + 0.066 + r * 0.028;
      case 'lowerLedge': return waterY  + 0.038 + r * 0.026;
      case 'toeReef':    return waterY  + 0.018 + r * 0.018;
      case 'isoRock':    return waterY  + 0.044 + r * 0.024;
      default:           return groundY + 0.03;
    }
  };
  // 深盆严封 -0.68m 绿草斜坡；浅盆中式园林深坑驳岸同样需扎实入水 0.64m，杜绝任何草边或空缝外露！
  const minBayWater = (isDeepBasin ? 0.80 : 0.64) * scale;

  // 3) 合批几何缓冲（单池仅 2–3 DrawCall：Stone + TopCap + OuterFoam）
  const cgPos = [], cgNorm = [], cgUv = [], cgCol = [];
  const cgTopCapPos = [], cgTopCapUv = [];
  const allStonePolys = [];
  const pendingFoam = [];
  let slabIdx = 0;

  const pushQuad = (a, b, c, d, u0, v0, u1, v1, desNx, desNy, desNz, cr, cg, cb) => {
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

  // 核心多边形石块写入器（与 green-garden.js addMonolithicStonePoly 100% 同源渲染质感）
  const emitStonePoly = ({
    rawPolyXZ,
    fMid,
    spanLen,
    yA,
    yB,
    waterDrop = 0.045,
    batter = 0.21 * scale,
    tone = 0.96,
    warmMix = 0.03,
    mossCap = false,
    foamW = 0.20 * scale,
    allowFoam = true,
    chamferScale = 1.0,
  }) => {
    const polyXZ = chamferNonObtusePolyXZ(rawPolyXZ, {
      minDeg: 112,
      chamfer: Math.min(0.42 * scale * chamferScale, Math.max(0.18, spanLen * 0.12)),
      maxFrac: 0.34,
      minEdge: 0.16 * scale,
      passes: 2,
    });
    if (polyXZ.length < 3 || Math.abs(computeSignedAreaXZ(polyXZ)) < 0.22) return false;
    if (!isSimplePoly(polyXZ)) return false;

    const polyIdx = allStonePolys.length;
    allStonePolys.push(polyXZ);
    footprints.push(polyXZ);

    let pcx = 0, pcz = 0;
    for (const [x, z] of polyXZ) { pcx += x; pcz += z; }
    pcx /= polyXZ.length; pcz /= polyXZ.length;

    const slabBotY = waterY - 0.56 - (slabIdx % 9) * 0.015;
    const yJitter = ((slabIdx % 7) - 3) * 0.011; // 保证相邻巨石 0 coplanarH
    const yMid = (yA + yB) * 0.5 + yJitter;
    const slopeT = (yB - yA) / Math.max(1.2, spanLen);
    const curSlabIdx = slabIdx++;

    // 路/石堤/栈道/桥台下穿连续压顶守卫：检测质心、顶点及边四分点，防止长石跨路拱起，同时保证驳岸石环 100% 不断档！
    let slabCapY = null;
    if (maxTopYAt) {
      const probeCap = (qx, qz) => {
        const c = maxTopYAt(qx, qz);
        if (c != null && (slabCapY == null || c < slabCapY)) slabCapY = c;
      };
      probeCap(pcx, pcz);
      for (let i = 0; i < polyXZ.length; i++) {
        const a = polyXZ[i], b = polyXZ[(i + 1) % polyXZ.length];
        probeCap(a[0], a[1]);
        probeCap((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5);
        probeCap(a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75);
        probeCap(a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25);
      }
    }
    const clampedCapY = slabCapY != null ? Math.max(waterY + 0.032, slabCapY - (curSlabIdx % 5) * 0.004) : null;
    const useMossCap = mossCap && clampedCapY == null;

    const wPts = polyXZ.map(([x, z]) => {
      const dx = x - pcx, dz = z - pcz;
      const projT = dx * fMid.tx + dz * fMid.tz;
      const projWater = -(dx * fMid.lnx + dz * fMid.lnz);
      let y = yMid + projT * slopeT - projWater * waterDrop;
      if (clampedCapY != null && y > clampedCapY) y = clampedCapY;
      return [x, z, y];
    });
    const N = wPts.length;
    const polyOut = computeSignedAreaXZ(polyXZ) > 0 ? 1 : -1;
    // 严格复用绿园青灰水彩石色族与冷薰衣草影（块块微差又高度和谐）
    const cr = Math.min(1, tone * (0.988 + warmMix * 0.060));
    const cg = Math.min(1, tone * (0.996 + warmMix * 0.030));
    const cb = Math.min(1, tone * (1.012 - warmMix * 0.040));

    // 顶面三角化
    const c2d = wPts.map(([x, z]) => new THREE.Vector2(x, -z));
    const tris = THREE.ShapeUtils.triangulateShape(c2d, []);
    for (const [ia, ib, ic] of tris) {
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
      if (useMossCap) {
        cgTopCapPos.push(a[0], a[1] + 0.015, a[2], b[0], b[1] + 0.015, b[2], c[0], c[1] + 0.015, c[2]);
        cgTopCapUv.push(a[0] * 0.25, a[2] * 0.25, b[0] * 0.25, b[2] * 0.25, c[0] * 0.25, c[2] * 0.25);
      } else {
        cgPos.push(...a, ...b, ...c);
        cgUv.push((a[0] + a[2]) / 8.5, 0.60, (b[0] + b[2]) / 8.5, 0.68, (c[0] + c[2]) / 8.5, 0.64);
        for (let k = 0; k < 3; k++) {
          cgNorm.push(nx, ny, nz);
          cgCol.push(Math.min(1, cr * 1.032), Math.min(1, cg * 1.032), Math.min(1, cb * 1.032));
        }
      }
    }

    // 立体斜削立壁（下宽上收 batter 赋予扎实重力感）+ 外缘水际白浪采集
    const eNorms = [];
    for (let i = 0; i < N; i++) {
      const p0 = wPts[i], p1 = wPts[(i + 1) % N];
      const ex = p1[0] - p0[0], ez = p1[1] - p0[1], el = Math.hypot(ex, ez) || 1;
      eNorms.push([(ez / el) * polyOut, (-ex / el) * polyOut]);
    }
    const vMiters = [];
    for (let i = 0; i < N; i++) {
      const eP = eNorms[(i - 1 + N) % N], eN = eNorms[i];
      let mx = eP[0] + eN[0], mz = eP[1] + eN[1];
      const ml = Math.hypot(mx, mz) || 1;
      vMiters.push([mx / ml, mz / ml]);
    }
    const segs = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const p0 = wPts[i], p1 = wPts[j];
      const [nx, nz] = eNorms[i];
      const t0 = [p0[0], p0[2], p0[1]], t1 = [p1[0], p1[2], p1[1]];
      const b0 = [p0[0] + vMiters[i][0] * batter, slabBotY, p0[1] + vMiters[i][1] * batter];
      const b1 = [p1[0] + vMiters[j][0] * batter, slabBotY, p1[1] + vMiters[j][1] * batter];
      const el = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      pushQuad(b0, b1, t1, t0, 0.0, 0.04, el / 6.0, 0.44, nx, 0.16, nz, cr * 0.91, cg * 0.91, cb * 0.95);
      if (foam && allowFoam && p0[2] > waterY + 0.022 && p1[2] > waterY + 0.022 && slabBotY < waterY - 0.022) {
        const wt0 = (t0[1] - waterY) / Math.max(1e-4, t0[1] - b0[1]);
        const wt1 = (t1[1] - waterY) / Math.max(1e-4, t1[1] - b1[1]);
        const fx0 = t0[0] + (b0[0] - t0[0]) * wt0, fz0 = t0[2] + (b0[2] - t0[2]) * wt0;
        const fx1 = t1[0] + (b1[0] - t1[0]) * wt1, fz1 = t1[2] + (b1[2] - t1[2]) * wt1;
        const fl = Math.hypot(fx1 - fx0, fz1 - fz0);
        const subs = Math.max(1, Math.ceil(fl / 0.50));
        for (let k = 0; k < subs; k++) {
          const aT = k / subs, bT = (k + 1) / subs;
          segs.push({
            ix0: fx0 + (fx1 - fx0) * aT, iz0: fz0 + (fz1 - fz0) * aT,
            ix1: fx0 + (fx1 - fx0) * bT, iz1: fz0 + (fz1 - fz0) * bT,
            nx, nz,
          });
        }
      }
    }
    if (foam && allowFoam && segs.length > 0) pendingFoam.push({ polyIdx, segs, foamW });
    return true;
  };

  // 绿园 craftSlab 同源曲线大折面雕塑石发射器：
  // 直接在真实弧长-法向 (s, n) 构造干净 4–6 边不对称大折面，陆侧与水侧峰值各自独立错开（绝不平行！），
  // 平缓段保持极简大直面雕塑感，急弯处自动增插 1–2 个折点贴弧绕行（零尖刺外冲、零折叠！）。
  const craftArcSlab = ({
    s0, s1,
    l0 = 0.24, lM = null, l1 = 0.24,
    w0 = -0.82, wM = null, w1 = -0.82,
    sh0 = 0, sh1 = 0,
    midT = 0.50,
    wMidT = null,
    yA, yB,
    waterDrop = 0.05,
    batter = 0.21 * scale,
    tone = 0.96,
    warmMix = 0.03,
    mossCap = false,
    foamW = 0.21 * scale,
    allowFoam = true,
    arcMin = -Infinity,
    arcMax = Infinity,
    isOpenArc = false,
    guaranteed = false,
  }) => {
    const a0 = isOpenArc ? Math.max(arcMin, Math.min(arcMax, s0)) : s0;
    const a1 = isOpenArc ? Math.max(arcMin, Math.min(arcMax, s1)) : s1;
    const span = a1 - a0;
    if (span < 0.75 * scale) return false;

    // 限制端头斜切幅值 <= 0.24*span，杜绝短弧段斜切自交或反转丢石！
    const maxSh = Math.min(0.24 * span, 0.72 * scale);
    const cSh0 = Math.max(-maxSh, Math.min(maxSh, sh0));
    const cSh1 = Math.max(-maxSh, Math.min(maxSh, sh1));
    const sw0 = isOpenArc ? Math.max(arcMin, Math.min(arcMax, a0 + cSh0)) : (a0 + cSh0);
    const sw1 = isOpenArc ? Math.max(arcMin, Math.min(arcMax, a1 + cSh1)) : (a1 + cSh1);
    if (sw1 - sw0 < 0.45 * scale) return false;

    // 统计本石弧段总转角，仅在急弯 (>24°) 处自适应加密站位，平缓段严守绿园 4–6 边极简大直面！
    let totalTurn = 0;
    const nChk = Math.max(2, Math.ceil(span / (1.4 * scale)));
    let prevF = frameAtS(a0);
    for (let k = 1; k <= nChk; k++) {
      const f = frameAtS(a0 + (span * k) / nChk);
      const dot = Math.max(-1, Math.min(1, prevF.tx * f.tx + prevF.tz * f.tz));
      totalTurn += Math.acos(dot);
      prevF = f;
    }
    const turnDeg = (totalTurn * 180) / Math.PI;
    const extraSubs = turnDeg >= 24 ? Math.min(6, Math.ceil(turnDeg / 22)) : 0;

    const evalPiecewise = (u, v0, vM, v1, mT) => {
      if (vM == null) return v0 + (v1 - v0) * u;
      if (u <= mT) return v0 + (vM - v0) * (u / Math.max(1e-4, mT));
      return vM + (v1 - vM) * ((u - mT) / Math.max(1e-4, 1 - mT));
    };
    const landMid = Math.max(0.22, Math.min(0.78, midT));
    const waterMid = Math.max(0.22, Math.min(0.78, wMidT != null ? wMidT : (1 - landMid * 0.42)));

    const buildStations = (hasMid, mT) => {
      const set = [0, 1];
      if (hasMid) set.push(mT);
      if (extraSubs > 0) {
        for (let k = 1; k < extraSubs; k++) set.push(k / extraSubs);
      }
      set.sort((p, q) => p - q);
      const dedup = [];
      for (const u of set) {
        if (!dedup.length || u - dedup[dedup.length - 1] > 0.08) dedup.push(u);
      }
      if (dedup[dedup.length - 1] < 0.999) dedup[dedup.length - 1] = 1;
      return dedup;
    };

    const uLand = buildStations(lM != null, landMid);
    const uWater = buildStations(wM != null, waterMid);
    const fMid = frameAtS((a0 + a1) * 0.5);

    const tryBuild = (wScale, noSlant = false) => {
      const useSw0 = noSlant ? a0 : sw0;
      const useSw1 = noSlant ? a1 : sw1;
      const rawPolyXZ = [];
      for (const u of uLand) {
        const s = a0 + span * u;
        const lVal = evalPiecewise(u, l0, lM, l1, landMid);
        rawPolyXZ.push(ptSNClamped(s, lVal));
      }
      for (let i = uWater.length - 1; i >= 0; i--) {
        const u = uWater[i];
        const s = useSw0 + (useSw1 - useSw0) * u;
        const wVal = evalPiecewise(u, w0, wM, w1, waterMid) * wScale;
        rawPolyXZ.push(ptSNClamped(s, wVal));
      }
      return emitStonePoly({
        rawPolyXZ, fMid, spanLen: span, yA, yB,
        waterDrop, batter, tone, warmMix, mossCap, foamW, allowFoam,
      });
    };
    if (tryBuild(1.0, false) || tryBuild(0.68, true)) return true;
    // 100% 闭环不断档兜底：主岸石块若在极急 140° 尖角仍自交，自动拆成 2–4 段贴弧短石严密围合，数学上 0 漏草断口！
    if (guaranteed) {
      const nSub = Math.max(2, Math.min(5, Math.ceil(span / (2.2 * scale))));
      const ov = 0.25 * scale;
      let anyOk = false;
      for (let k = 0; k < nSub; k++) {
        const sa = Math.max(a0, a0 + (span * k) / nSub - (k > 0 ? ov : 0));
        const sb = Math.min(a1, a0 + (span * (k + 1)) / nSub + (k < nSub - 1 ? ov : 0));
        const fm = frameAtS((sa + sb) * 0.5);
        const sm = (sa + sb) * 0.5;
        const rawSub = [
          ptSNClamped(sa, 0.24 * scale),
          ptSNClamped(sm, 0.30 * scale),
          ptSNClamped(sb, 0.24 * scale),
          ptSNClamped(sb, -minBayWater * 0.88),
          ptSNClamped(sm, -minBayWater * 0.96),
          ptSNClamped(sa, -minBayWater * 0.88),
        ];
        if (emitStonePoly({
          rawPolyXZ: rawSub, fMid: fm, spanLen: sb - sa,
          yA, yB, waterDrop: 0.035, batter: 0.18 * scale,
          tone, warmMix, mossCap: false, foamW: 0.18 * scale, allowFoam: true, chamferScale: 0.55,
        })) anyOk = true;
      }
      return anyOk;
    }
    return false;
  };

  // =========================================================================
  // 4) 按 skipPred 自动切分有效连续岸段（支持闭合整湖 & 桥洞/月台截断的开放弧段，端头 0mm 贴紧无缺口！）
  // =========================================================================
  const sampleDs = 0.50 * scale;
  const nSamp = Math.max(16, Math.ceil(totalS / sampleDs));
  const validFlags = new Array(nSamp);
  let validCount = 0;
  for (let i = 0; i < nSamp; i++) {
    const s = (i + 0.5) * (totalS / nSamp);
    const [x, z] = ptAtS(s);
    const ok = !(skipPred && skipPred(x, z));
    validFlags[i] = ok;
    if (ok) validCount++;
  }
  if (validCount < 4) return { group, footprints, isInsideWaterfrontStructure: () => false };

  const arcs = [];
  if (validCount === nSamp) {
    arcs.push({ start: 0, end: totalS, isOpen: false });
  } else {
    // 找第一个无效点作为切口，避免把一段连续弧劈成首尾两半
    const firstFalse = validFlags.indexOf(false);
    let inRun = false;
    let runStart = 0;
    const stepS = totalS / nSamp;
    for (let k = 0; k <= nSamp; k++) {
      const idx = (firstFalse + k) % nSamp;
      const ok = k < nSamp ? validFlags[idx] : false;
      if (ok && !inRun) {
        inRun = true;
        runStart = (firstFalse + k) * stepS;
      } else if (!ok && inRun) {
        inRun = false;
        const runEnd = (firstFalse + k) * stepS;
        if (runEnd - runStart >= 2.2 * scale) {
          arcs.push({ start: runStart, end: runEnd, isOpen: true });
        }
      }
    }
  }

  // =========================================================================
  // 5) 绿园 v6.0 精髓【非平行错落曲石湾 × 4 大非对称多阶叠石大岬】大开大合疏密编排！
  // =========================================================================
  const emitQuietRecessedBay = (sStart, sEnd, arcMin, arcMax, isOpenArc) => {
    const len = sEnd - sStart;
    if (len < 1.2 * scale) return;
    // 用 1–3 块长短/宽窄/高低明显跳变的低平卧石拼合，相邻块陆缘大胆错落进退（+0.18m vs +0.72m），彻底消灭「顺滑路缘石感」！
    const segCount = Math.max(1, Math.round(len / ((4.6 + rnd() * 2.4) * scale)));
    const weights = [];
    let wSum = 0;
    for (let i = 0; i < segCount; i++) {
      const wt = 0.62 + rnd() * 0.76; // 长短各异，拒绝均分！
      weights.push(wt);
      wSum += wt;
    }
    let cur = sStart;
    const ov = 0.45 * scale;
    let prevRaised = rnd() < 0.5;
    for (let i = 0; i < segCount; i++) {
      const segL = (len * weights[i]) / wSum;
      const a0 = i === 0 ? sStart : cur - ov;
      const a1 = i === segCount - 1 ? sEnd : cur + segL + ov * 0.48;
      // 交替安排「瘦退低石」与「微探宽石」，让陆侧与水侧都呈现自然石块砌筑错落进退！
      const isWideStone = !prevRaised;
      prevRaised = isWideStone;
      const l0 = (isWideStone ? (0.34 + rnd() * 0.24) : (0.14 + rnd() * 0.14)) * scale;
      const lM = (isWideStone ? (0.56 + rnd() * 0.42) : (0.20 + rnd() * 0.22)) * scale;
      const l1 = (isWideStone ? (0.28 + rnd() * 0.24) : (0.14 + rnd() * 0.14)) * scale;
      const w0 = -(minBayWater + (isWideStone ? 0.04 : 0.14) * scale + rnd() * 0.18 * scale);
      const wM = -(minBayWater + (isWideStone ? (0.12 + rnd() * 0.26) : (0.24 + rnd() * 0.36)) * scale);
      const w1 = -(minBayWater + rnd() * 0.22 * scale);
      const yA = tierY('bayLow', isWideStone ? (0.55 + rnd() * 0.45) : (0.05 + rnd() * 0.35));
      const yB = tierY('bayLow', isWideStone ? (0.45 + rnd() * 0.50) : (0.05 + rnd() * 0.35));
      craftArcSlab({
        s0: a0, s1: a1,
        l0, lM, l1, w0, wM, w1,
        sh0: (rnd() - 0.5) * 0.52 * scale,
        sh1: (rnd() - 0.5) * 0.52 * scale,
        midT: 0.28 + rnd() * 0.44,
        wMidT: 0.28 + rnd() * 0.44,
        yA, yB,
        waterDrop: 0.036 + rnd() * 0.022,
        batter: 0.20 * scale,
        tone: isWideStone ? (0.955 + rnd() * 0.035) : (0.915 + rnd() * 0.030),
        warmMix: isWideStone ? 0.03 : 0.005,
        mossCap: false,
        foamW: 0.18 * scale,
        allowFoam: true,
        arcMin, arcMax, isOpenArc,
        guaranteed: true,
      });
      // 约 42% 的宽湾石在其接缝后缘轻坐 1 块短厚压缝石（营造不经意间的上下压叠呼吸，绝非整齐双排！）
      if (isWideStone && segL > 3.2 * scale && rnd() < 0.44) {
        const capL = Math.min(segL * 0.56, (2.2 + rnd() * 1.4) * scale);
        const cap0 = cur + segL * (0.15 + rnd() * 0.30);
        craftArcSlab({
          s0: cap0, s1: Math.min(a1, cap0 + capL),
          l0: (0.46 + rnd() * 0.32) * scale, lM: (0.72 + rnd() * 0.38) * scale, l1: (0.34 + rnd() * 0.26) * scale,
          w0: -(0.32 * scale), wM: -(0.54 * scale), w1: -(0.28 * scale),
          sh0: 0.22 * scale, sh1: -0.26 * scale,
          midT: 0.35 + rnd() * 0.30,
          yA: tierY('bayCap', rnd()), yB: tierY('bayCap', rnd()),
          waterDrop: 0.04, batter: 0.18 * scale, tone: 0.992, warmMix: 0.04,
          foamW: 0.14 * scale, allowFoam: false, arcMin, arcMax, isOpenArc,
        });
      }
      // 约 45% 的湾段在水侧半段探出 1 块低亲水湿台，增加水面曲折变化
      if (segL > 3.2 * scale && rnd() < 0.45) {
        const sub0 = cur + segL * (0.10 + rnd() * 0.20);
        const sub1 = sub0 + segL * (0.46 + rnd() * 0.24);
        craftArcSlab({
          s0: sub0, s1: Math.min(a1, sub1),
          l0: -0.18 * scale, l1: -0.22 * scale,
          w0: -(minBayWater + (0.38 + rnd() * 0.28) * scale),
          wM: -(minBayWater + (0.64 + rnd() * 0.36) * scale),
          w1: -(minBayWater + (0.30 + rnd() * 0.24) * scale),
          sh0: 0.32 * scale, sh1: -0.36 * scale,
          midT: 0.38 + rnd() * 0.28,
          yA: tierY('bayWetStep', rnd()),
          yB: tierY('bayWetStep', rnd()),
          waterDrop: 0.038,
          batter: 0.19 * scale,
          tone: 0.892 + rnd() * 0.025,
          warmMix: 0.0,
          foamW: 0.23 * scale,
          allowFoam: true,
          arcMin, arcMax, isOpenArc,
        });
      }
      cur += segL;
    }
  };

  // 4 大绿园经典非对称大岬原型（大幅增强陆侧不规则深嵌咬合 + 后压肩石重力叠压 + 左右镜像！）
  const emitSculptedCape = (cStart, cEnd, archetype, flip, arcMin, arcMax, isOpenArc) => {
    const L = cEnd - cStart;
    if (L < 4.5 * scale) {
      emitQuietRecessedBay(cStart, cEnd, arcMin, arcMax, isOpenArc);
      return;
    }
    const mapSpan = (u0, u1) => {
      const a = flip > 0 ? u0 : (1 - u1);
      const b = flip > 0 ? u1 : (1 - u0);
      return [cStart + a * L, cStart + b * L];
    };
    const flipPair = (vA, vB) => (flip > 0 ? [vA, vB] : [vB, vA]);
    const flipMid = (m) => (flip > 0 ? m : (1 - m));
    const wCap = isDeepBasin ? 1.0 : 0.85;
    const baseW = minBayWater;

    if (archetype === 0) {
      // 【原型 A · 绿园 W2 阔台斜落三阶大岬】：
      // 整块宏阔主台深嵌草坪 + 后翼偏心「后压锚石」打破陆缘顺滑线 + 单侧 1.5 层半阶斜石 + 反向偏心下层阔台 + 远端水际低礁！
      const [u0, u1] = mapSpan(-0.04, 1.04);
      const [y0, y1] = flipPair(tierY('upperHigh', 0.50 + rnd() * 0.45), tierY('upperLow', 0.20 + rnd() * 0.45));
      craftArcSlab({
        s0: u0, s1: u1,
        l0: (0.48 + rnd() * 0.24) * scale, lM: (1.28 + rnd() * 0.46) * scale, l1: 0.20 * scale,
        w0: -(baseW + 0.08 * scale), wM: -(1.46 + rnd() * 0.28) * scale * wCap, w1: -(baseW + 0.04 * scale),
        sh0: 0.65 * scale, sh1: -0.60 * scale,
        midT: flipMid(0.34 + rnd() * 0.14),
        wMidT: flipMid(0.56 + rnd() * 0.14),
        yA: y0, yB: y1,
        waterDrop: 0.058, batter: 0.21 * scale, tone: 0.985, warmMix: 0.035,
        foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      // 陆侧高翼「后压叠石」（坐压在主台草坡后缘，把陆边彻底做成错落石砌而非弧线！）
      const [bk0, bk1] = mapSpan(0.06, 0.44);
      const [by0, by1] = flipPair(tierY('crownCap', 0.35 + rnd() * 0.45), tierY('upperHigh', 0.65));
      craftArcSlab({
        s0: bk0, s1: bk1,
        l0: (0.78 + rnd() * 0.30) * scale, lM: (1.58 + rnd() * 0.32) * scale, l1: (0.58 + rnd() * 0.24) * scale,
        w0: -(0.18 * scale), wM: -(0.46 * scale), w1: -(0.14 * scale),
        sh0: 0.28 * scale, sh1: -0.34 * scale,
        midT: flipMid(0.42),
        yA: by0, yB: by1,
        waterDrop: 0.042, batter: 0.20 * scale, tone: 1.015, warmMix: 0.05,
        foamW: 0.14 * scale, allowFoam: false, arcMin, arcMax, isOpenArc,
      });
      // 1.5 层半阶斜石（仅压于高翼一侧，彻底打破规整两层套路！）
      const [h0, h1] = mapSpan(0.02, 0.48 + rnd() * 0.08);
      const [hy0, hy1] = flipPair(tierY('midHalf', 0.20 + rnd() * 0.35), tierY('midHalf', 0.65 + rnd() * 0.30));
      craftArcSlab({
        s0: h0, s1: h1,
        l0: -0.10 * scale, l1: -0.16 * scale,
        w0: -(1.02 * scale * wCap), wM: -(1.68 + rnd() * 0.26) * scale * wCap, w1: -(1.28 * scale * wCap),
        sh0: 0.50 * scale, sh1: -0.45 * scale,
        midT: flipMid(0.56),
        yA: hy0, yB: hy1,
        waterDrop: 0.048, batter: 0.20 * scale, tone: 0.948, warmMix: 0.02,
        foamW: 0.24 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      // 下层阔面亲水石台（向另一翼偏心探水，承接上层主石重压并投出清晰叠影！）
      const [lo0, lo1] = mapSpan(0.24, 0.96);
      const [ly0, ly1] = flipPair(tierY('lowerLedge', 0.65 + rnd() * 0.30), tierY('lowerLedge', 0.15 + rnd() * 0.35));
      craftArcSlab({
        s0: lo0, s1: lo1,
        l0: -0.16 * scale, l1: -0.18 * scale,
        w0: -(1.24 * scale * wCap), wM: -(2.18 + rnd() * 0.36) * scale * wCap, w1: -(0.90 * scale * wCap),
        sh0: 0.78 * scale, sh1: -0.62 * scale,
        midT: flipMid(0.56),
        yA: ly0, yB: ly1,
        waterDrop: 0.064, batter: 0.22 * scale, tone: 0.916, warmMix: 0.01,
        foamW: 0.26 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      // 远翼贴水低礁（非对称斜探收尖入湖）
      const [t0, t1] = mapSpan(0.56, 1.02);
      const [ty0, ty1] = flipPair(tierY('toeReef', 0.80), tierY('toeReef', 0.18));
      craftArcSlab({
        s0: t0, s1: t1,
        l0: -0.80 * scale * wCap, l1: -0.46 * scale * wCap,
        w0: -(2.26 + rnd() * 0.30) * scale * wCap, w1: -(1.02 * scale * wCap),
        sh0: 0.58 * scale, sh1: -0.48 * scale,
        yA: ty0, yB: ty1,
        waterDrop: 0.036, batter: 0.19 * scale, tone: 0.884, warmMix: 0.0,
        foamW: 0.28 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
    } else if (archetype === 1) {
      // 【原型 B · 绿园 N2 高低断阶崖岬】：
      // 上层两块存在 18–26cm 干脆利落跌级断坎且陆侧形成鲜明台阶退缩（高块偶配绿顶切石崖！）+ 1.5 层斜楔 + 下层两阶不同深浅亲水石！
      const useMoss = mossCapRatio > 0 && rnd() < mossCapRatio * 3.0;
      const [uA0, uA1] = mapSpan(-0.04, 0.58);
      const [yA0, yA1] = flipPair(tierY('upperHigh', 0.45 + rnd() * 0.35), tierY('upperHigh', 0.78 + rnd() * 0.22));
      craftArcSlab({
        s0: uA0, s1: uA1,
        l0: (0.64 + rnd() * 0.28) * scale, lM: (1.42 + rnd() * 0.42) * scale, l1: (1.06 + rnd() * 0.28) * scale,
        w0: -(baseW + 0.08 * scale), wM: -(1.24 + rnd() * 0.26) * scale * wCap, w1: -(1.22 * scale * wCap),
        sh0: 0.52 * scale, sh1: -0.46 * scale,
        midT: flipMid(0.60), wMidT: flipMid(0.42),
        yA: useMoss ? yA0 + 0.06 : yA0, yB: useMoss ? yA1 + 0.06 : yA1,
        waterDrop: 0.045, batter: 0.22 * scale, tone: 1.008, warmMix: 0.045,
        mossCap: useMoss, foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      // 低肩邻块（陆侧大幅内退至 0.42m 且干脆跌落 20cm，露出高块清晰立面端影与陆侧大折角！）
      const [uB0, uB1] = mapSpan(0.51, 1.04);
      const [yB0, yB1] = flipPair(tierY('upperLow', 0.65), tierY('upperLow', 0.15));
      craftArcSlab({
        s0: uB0, s1: uB1,
        l0: 0.48 * scale, lM: 0.38 * scale, l1: 0.20 * scale,
        w0: -(1.08 * scale * wCap), wM: -(0.96 * scale * wCap), w1: -(baseW + 0.04 * scale),
        sh0: 0.30 * scale, sh1: -0.58 * scale,
        midT: flipMid(0.46),
        yA: yB0, yB: yB1,
        waterDrop: 0.032, batter: 0.19 * scale, tone: 0.942, warmMix: 0.015,
        foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      // 1.5 层断阶过渡斜楔（卡在高低断坎正下方）
      const [m0, m1] = mapSpan(0.30, 0.72);
      const [my0, my1] = flipPair(tierY('midHalf', 0.20), tierY('midHalf', 0.78));
      craftArcSlab({
        s0: m0, s1: m1,
        l0: -0.14 * scale, l1: -0.18 * scale,
        w0: -(1.52 * scale * wCap), w1: -(1.28 * scale * wCap),
        sh0: 0.48 * scale, sh1: -0.46 * scale,
        yA: my0, yB: my1,
        waterDrop: 0.045, batter: 0.20 * scale, tone: 0.955, warmMix: 0.02,
        foamW: 0.24 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      // 下层两阶呼应亲水石
      const [lA0, lA1] = mapSpan(0.14, 0.64);
      const [lyA0, lyA1] = flipPair(tierY('lowerLedge', 0.78), tierY('lowerLedge', 0.28));
      craftArcSlab({
        s0: lA0, s1: lA1,
        l0: -0.20 * scale, l1: -0.22 * scale,
        w0: -(1.10 * scale * wCap), wM: -(2.04 + rnd() * 0.28) * scale * wCap, w1: -(1.56 * scale * wCap),
        sh0: 0.66 * scale, sh1: -0.46 * scale,
        midT: flipMid(0.54),
        yA: lyA0, yB: lyA1,
        waterDrop: 0.058, batter: 0.22 * scale, tone: 0.914, warmMix: 0.01,
        foamW: 0.26 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      const [lB0, lB1] = mapSpan(0.56, 0.98);
      const [lyB0, lyB1] = flipPair(tierY('toeReef', 0.82), tierY('toeReef', 0.20));
      craftArcSlab({
        s0: lB0, s1: lB1,
        l0: -0.22 * scale, l1: -0.24 * scale,
        w0: -(1.88 * scale * wCap), w1: -(1.02 * scale * wCap),
        sh0: 0.40 * scale, sh1: -0.72 * scale,
        yA: lyB0, yB: lyB1,
        waterDrop: 0.038, batter: 0.19 * scale, tone: 0.886, warmMix: 0.0,
        foamW: 0.28 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
    } else if (archetype === 2) {
      // 【原型 C · 绿园 W1 错位互咬中石矶（体量刻意紧凑轻巧，一头陡起压肩、一头急速斜收！）】：
      const [u0, u1] = mapSpan(-0.04, 0.72);
      const [y0, y1] = flipPair(tierY('upperHigh', 0.35 + rnd() * 0.45), tierY('upperLow', 0.15 + rnd() * 0.30));
      craftArcSlab({
        s0: u0, s1: u1,
        l0: (0.86 + rnd() * 0.38) * scale, lM: (0.58 + rnd() * 0.30) * scale, l1: 0.18 * scale,
        w0: -(1.32 * scale * wCap), wM: -(1.10 * scale * wCap), w1: -(baseW + 0.04 * scale),
        sh0: 0.34 * scale, sh1: -0.44 * scale,
        midT: flipMid(0.34),
        yA: y0, yB: y1,
        waterDrop: 0.048, batter: 0.20 * scale, tone: 0.985, warmMix: 0.035,
        foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      const [tail0, tail1] = mapSpan(0.64, 1.04);
      craftArcSlab({
        s0: tail0, s1: tail1,
        l0: 0.20 * scale, l1: 0.22 * scale,
        w0: -(baseW + 0.10 * scale), w1: -(baseW + 0.04 * scale),
        yA: tierY('bayLow', 0.65), yB: tierY('bayLow', 0.15),
        waterDrop: 0.032, batter: 0.19 * scale, tone: 0.938, warmMix: 0.015,
        foamW: 0.18 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      // 宽翼侧独立宽挑台（截然止于中段露出利落垂直阶差！）
      const [p0, p1] = mapSpan(0.00, 0.44);
      const [py0, py1] = flipPair(tierY('lowerLedge', 0.85), tierY('lowerLedge', 0.50));
      craftArcSlab({
        s0: p0, s1: p1,
        l0: -0.14 * scale, l1: -0.16 * scale,
        w0: -(1.94 + rnd() * 0.28) * scale * wCap, w1: -(1.82 * scale * wCap),
        sh0: 0.28 * scale, sh1: -0.20 * scale,
        yA: py0, yB: py1,
        waterDrop: 0.044, batter: 0.21 * scale, tone: 0.935, warmMix: 0.02,
        foamW: 0.26 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      // 远翼低卧内收水礁
      const [r0, r1] = mapSpan(0.38, 0.98);
      const [ry0, ry1] = flipPair(tierY('toeReef', 0.85), tierY('toeReef', 0.18));
      craftArcSlab({
        s0: r0, s1: r1,
        l0: -0.16 * scale, l1: -0.20 * scale,
        w0: -(1.50 * scale * wCap), wM: -(1.14 * scale * wCap), w1: -(baseW + 0.04 * scale),
        sh0: 0.20 * scale, sh1: -0.40 * scale,
        midT: flipMid(0.48),
        yA: ry0, yB: ry1,
        waterDrop: 0.038, batter: 0.19 * scale, tone: 0.892, warmMix: 0.0,
        foamW: 0.26 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
    } else {
      // 【原型 D · 绿园 S1 重压冠石三阶大矶】：
      // 两块深嵌草坪的厚重基台石 + 正中骑缝高坐的「厚重主冠石」（深探草坪且全池最高，重力压叠影震撼鲜明！）
      // + 下层阔面大台 + 水际低礁！
      const [bA0, bA1] = mapSpan(-0.04, 0.58);
      craftArcSlab({
        s0: bA0, s1: bA1,
        l0: (0.42 + rnd() * 0.22) * scale, lM: (1.28 + rnd() * 0.42) * scale, l1: (0.86 + rnd() * 0.24) * scale,
        w0: -(baseW + 0.06 * scale), wM: -(1.42 * scale * wCap), w1: -(1.24 * scale * wCap),
        sh0: 0.68 * scale, sh1: -0.48 * scale,
        midT: flipMid(0.56), wMidT: flipMid(0.40),
        yA: tierY('upperLow', 0.55), yB: tierY('upperHigh', 0.40),
        waterDrop: 0.056, batter: 0.21 * scale, tone: 0.968, warmMix: 0.03,
        foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      const [bB0, bB1] = mapSpan(0.50, 1.04);
      craftArcSlab({
        s0: bB0, s1: bB1,
        l0: (0.76 + rnd() * 0.24) * scale, lM: 0.52 * scale, l1: 0.22 * scale,
        w0: -(1.22 * scale * wCap), wM: -(1.08 * scale * wCap), w1: -(baseW + 0.04 * scale),
        sh0: 0.36 * scale, sh1: -0.70 * scale,
        midT: flipMid(0.46),
        yA: tierY('upperHigh', 0.20), yB: tierY('upperLow', 0.22),
        waterDrop: 0.050, batter: 0.20 * scale, tone: 0.946, warmMix: 0.02,
        foamW: 0.20 * scale, allowFoam: true, arcMin, arcMax, isOpenArc, guaranteed: true,
      });
      // 重压主冠石（骑压于 bA/bB 接缝偏心处并深咬草坪，全池最高厚重锚石，向下层与草坪投出清晰重力叠影！）
      const [cr0, cr1] = mapSpan(0.24, 0.62);
      const [cy0, cy1] = flipPair(tierY('crownCap', 0.72 + rnd() * 0.28), tierY('crownCap', 0.20 + rnd() * 0.30));
      craftArcSlab({
        s0: cr0, s1: cr1,
        l0: (0.68 + rnd() * 0.32) * scale, lM: (1.52 + rnd() * 0.36) * scale, l1: (0.52 + rnd() * 0.28) * scale,
        w0: -(0.54 * scale * wCap), wM: -(0.96 * scale * wCap), w1: -(0.42 * scale * wCap),
        sh0: 0.38 * scale, sh1: -0.42 * scale,
        midT: flipMid(0.42), wMidT: flipMid(0.62),
        yA: cy0, yB: cy1,
        waterDrop: 0.052, batter: 0.23 * scale, tone: 1.022, warmMix: 0.055,
        foamW: 0.16 * scale, allowFoam: false, arcMin, arcMax, isOpenArc,
      });
      // 下层阔面亲水大台
      const [lo0, lo1] = mapSpan(0.18, 0.88);
      const [ly0, ly1] = flipPair(tierY('lowerLedge', 0.70), tierY('lowerLedge', 0.20));
      craftArcSlab({
        s0: lo0, s1: lo1,
        l0: -0.18 * scale, l1: -0.20 * scale,
        w0: -(1.50 * scale * wCap), wM: -(2.24 + rnd() * 0.32) * scale * wCap, w1: -(1.32 * scale * wCap),
        sh0: 0.72 * scale, sh1: -0.80 * scale,
        midT: flipMid(0.46),
        yA: ly0, yB: ly1,
        waterDrop: 0.066, batter: 0.22 * scale, tone: 0.912, warmMix: 0.01,
        foamW: 0.26 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
      // 远端贴水低礁
      const [t0, t1] = mapSpan(0.58, 0.98);
      craftArcSlab({
        s0: t0, s1: t1,
        l0: -0.78 * scale * wCap, l1: -0.66 * scale * wCap,
        w0: -(2.12 * scale * wCap), w1: -(1.32 * scale * wCap),
        sh0: 0.58 * scale, sh1: -0.66 * scale,
        yA: tierY('toeReef', 0.82), yB: tierY('toeReef', 0.20),
        waterDrop: 0.042, batter: 0.19 * scale, tone: 0.884, warmMix: 0.0,
        foamW: 0.28 * scale, allowFoam: true, arcMin, arcMax, isOpenArc,
      });
    }
  };

  // 逐段执行【错落曲石湾 ↔ 4 大非对称大岬】自然呼吸节律（相邻绝不重复原型，首尾紧凑收口咬合桥台/月台！）
  const bayCentersForIsoRocks = [];
  let lastArchetype = Math.floor(rnd() * 4);
  let lastFlip = rnd() < 0.5 ? 1 : -1;

  for (const arc of arcs) {
    const arcLen = arc.end - arc.start;
    if (arcLen < 8.5 * scale) {
      emitQuietRecessedBay(arc.start, arc.end, arc.start, arc.end, arc.isOpen);
      continue;
    }
    let cur = arc.start;
    // 开放弧段起首仅留极短柔收口（1.6–2.8m），随即迅速进入大岬雕塑节奏，杜绝半边岸线全平！
    if (arc.isOpen) {
      const leadBay = Math.min(arcLen * 0.12, (1.6 + rnd() * 1.4) * scale);
      emitQuietRecessedBay(cur, cur + leadBay, arc.start, arc.end, true);
      cur += leadBay;
    }

    let isCapeTurn = true;
    while (cur < arc.end - 0.1 * scale) {
      const rem = arc.end - cur;
      if (isCapeTurn) {
        const arch = (lastArchetype + 1 + Math.floor(rnd() * 3)) % 4;
        lastArchetype = arch;
        const flip = rnd() < 0.72 ? -lastFlip : lastFlip;
        lastFlip = flip;
        const baseCapeLen = arch === 2
          ? (8.6 + rnd() * 3.8) * scale    // 原型 C：刻意紧凑的中石矶
          : (12.4 + rnd() * 5.6) * scale;  // 原型 A/B/D：舒展宏阔的多阶大岬
        const reserveTail = arc.isOpen ? 1.5 * scale : 0;
        if (rem - reserveTail < 6.8 * scale) {
          emitQuietRecessedBay(cur, arc.end + (arc.isOpen ? 0 : 0.65 * scale), arc.start, arc.end, arc.isOpen);
          break;
        }
        const capeLen = Math.min(baseCapeLen, rem - reserveTail);
        emitSculptedCape(cur, cur + capeLen, arch, flip, arc.start, arc.end, arc.isOpen);
        cur += capeLen;
      } else {
        // 错落低平曲石湾（3.8m..9.8m 紧而不挤，让每段可视湖岸既有留白呼吸又有重磅大岬！）
        const bayLen = (3.8 + rnd() * 6.0) * scale;
        const isLastBay = rem < bayLen + 7.2 * scale;
        const endBay = isLastBay ? (arc.end + (arc.isOpen ? 0 : 0.65 * scale)) : (cur + bayLen);
        emitQuietRecessedBay(cur, endBay, arc.start, arc.end, arc.isOpen);
        if (endBay - cur >= 5.2 * scale) {
          bayCentersForIsoRocks.push((cur + endBay) * 0.5);
        }
        cur = isLastBay ? arc.end : endBay;
      }
      isCapeTurn = !isCapeTurn;
    }
  }

  // 6) 留白池中孤卧石（每池仅在最舒展的安静凹湾离岸处点缀 1–2 块低平雕塑卧石，如绿园南岸孤卧石点睛！）
  const isInsideWaterSide = (px, pz) => {
    const inside = pointInPolyXZ(px, pz, rawPts);
    return isIsland ? !inside : inside;
  };
  const isMaskedByOtherStone = (px, pz, skipIdx) => {
    for (let pi = 0; pi < allStonePolys.length; pi++) {
      if (pi === skipIdx) continue;
      if (pointInPolyXZ(px, pz, allStonePolys[pi])) return true;
    }
    return false;
  };
  if (!isIsland && bayCentersForIsoRocks.length > 0) {
    const maxIso = totalS > 160 ? 2 : 1;
    let placedIso = 0;
    for (let i = 0; i < bayCentersForIsoRocks.length && placedIso < maxIso; i++) {
      const sIso = bayCentersForIsoRocks[(i * 2 + Math.floor(rnd() * bayCentersForIsoRocks.length)) % bayCentersForIsoRocks.length];
      const { f, maxWater } = curvLimitsAtS(sIso);
      if (maxWater < 3.4 * scale) continue;
      const offW = (2.25 + rnd() * 0.85) * scale;
      const cx = f.x - f.lnx * offW;
      const cz = f.z - f.lnz * offW;
      if (!isInsideWaterSide(cx, cz) || (skipPred && skipPred(cx, cz))) continue;
      if (isMaskedByOtherStone(cx, cz, -1)) continue;
      // 确认四周 1.6m 均为开阔水面（不碰岸石、不撞窄湾对岸）
      let openOk = true;
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        const qx = cx + Math.cos(ang) * 1.6 * scale;
        const qz = cz + Math.sin(ang) * 1.6 * scale;
        if (!isInsideWaterSide(qx, qz) || isMaskedByOtherStone(qx, qz, -1)) { openOk = false; break; }
      }
      if (!openOk) continue;
      const hl = (1.35 + rnd() * 0.55) * scale;
      const hw = (0.68 + rnd() * 0.28) * scale;
      const yaw = (rnd() - 0.5) * 0.55;
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const tx = f.tx * cY - f.tz * sY, tz = f.tx * sY + f.tz * cY;
      const nx = -tz, nz = tx;
      const rawIso = [
        [cx - tx * hl * 0.96 + nx * hw * 0.32, cz - tz * hl * 0.96 + nz * hw * 0.32],
        [cx - tx * hl * 0.14 + nx * hw * 1.05, cz - tz * hl * 0.14 + nz * hw * 1.05],
        [cx + tx * hl * 0.98 + nx * hw * 0.18, cz + tz * hl * 0.98 + nz * hw * 0.18],
        [cx + tx * hl * 0.34 - nx * hw * 1.02, cz + tz * hl * 0.34 - nz * hw * 1.02],
        [cx - tx * hl * 0.72 - nx * hw * 0.80, cz - tz * hl * 0.72 - nz * hw * 0.80],
      ];
      const yIso = tierY('isoRock', rnd());
      if (emitStonePoly({
        rawPolyXZ: rawIso, fMid: f, spanLen: hl * 2,
        yA: yIso + 0.03, yB: yIso - 0.03,
        waterDrop: 0.04, batter: 0.18 * scale, tone: 0.925, warmMix: 0.015,
        mossCap: false, foamW: 0.24 * scale, allowFoam: true, chamferScale: 0.65,
      })) {
        placedIso++;
      }
    }
  }

  // 7) 仅外缘水际柔和呼吸白浪（严格过滤石间内边与陆侧边，零杂白边！）
  const cgFoamPos = [];
  if (foam && pendingFoam.length > 0) {
    const fY = waterY + WATERFRONT_PARADIGM.antiFlicker.foamOffsetY;
    for (const item of pendingFoam) {
      for (const seg of item.segs) {
        const mx = (seg.ix0 + seg.ix1) * 0.5;
        const mz = (seg.iz0 + seg.iz1) * 0.5;
        const px = mx + seg.nx * 0.24;
        const pz = mz + seg.nz * 0.24;
        if (!isInsideWaterSide(px, pz)) continue;
        if (isMaskedByOtherStone(px, pz, item.polyIdx)) continue;
        const fw = item.foamW * (0.80 + 0.40 * (0.5 + 0.5 * Math.sin(mx * 0.48 + mz * 0.41)));
        const a0 = [seg.ix0 - seg.nx * 0.02, fY, seg.iz0 - seg.nz * 0.02];
        const b0 = [seg.ix0 + seg.nx * fw,   fY, seg.iz0 + seg.nz * fw];
        const a1 = [seg.ix1 - seg.nx * 0.02, fY, seg.iz1 - seg.nz * 0.02];
        const b1 = [seg.ix1 + seg.nx * fw,   fY, seg.iz1 + seg.nz * fw];
        cgFoamPos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
      }
    }
  }

  if (cgPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgPos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(cgNorm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cgUv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cgCol, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: colorHex ?? WATERFRONT_PARADIGM.palette.rimLightHex,
      map: stoneTex,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.0,
      flatShading: false,
      emissive: WATERFRONT_PARADIGM.palette.shadowEmissiveHex,
      emissiveIntensity: WATERFRONT_PARADIGM.palette.shadowEmissiveIntensity,
    }));
    mesh.material.userData = { _disposableCampusMat: true };
    mesh.name = `${namePrefix}_ContinuousBank_Stone`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.noBatch = true;
    group.add(mesh);
  }
  if (cgTopCapPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgTopCapPos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cgTopCapUv, 2));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, CAMPUS_LAWN_MAT);
    mesh.name = `${namePrefix}_ContinuousBank_TopCap`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.noBatch = true;
    group.add(mesh);
  }
  if (cgFoamPos.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cgFoamPos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: WATERFRONT_PARADIGM.palette.foamHex,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    mesh.material.userData = { _disposableCampusMat: true };
    mesh.name = `${namePrefix}_ContinuousBank_Foam`;
    mesh.renderOrder = 3;
    mesh.userData.noBatch = true;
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
