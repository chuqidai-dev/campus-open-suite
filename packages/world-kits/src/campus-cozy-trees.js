import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from './campus-foliage-3to2.js';

/**
 * 开源 3D 校园 · 统一清新水彩块面树木与灌木系统（严格守住既有《垂钓手记》雕塑多面体块面 + 三色手绘水彩画风）
 *
 * 优化核心（严守既有画风 × 简化材质与形状种类 × 风格和谐 × 清新水彩感）：
 * 1. 形状种类精简（沿用既有雕塑几何语言，30 套冗余几何 → 仅 6 套精选共享几何，削减 80%）：
 * - 阔叶多面体块面树（broadleaf × 2 经典原型）：保留正十二面体+正二十面体直线切面雕塑块面（flatMix=0.56）+ 同心两节简洁直圆柱树干 + 低面切面小树根块，统一覆盖国槐/银杏/校园南路法桐/白杨/元宝枫/海棠/垂柳；
 * - 棱锥层叠块面松柏（cypress / cedar / cedar_tall 各 1）：保留 6/7 棱折面叠层雕塑松柏语言，清透青岚四色阶；
 * - 雕塑多瓣水彩灌木球（shrub × 1，~184 tris）：复刻老主楼入口精雕黄杨灌木，6 瓣错落多面体雕塑叶团 + 清透亮顶 + 垂挂锯齿过渡边 + 透气青绿暗腹与细腻手绘竖叶笔触
 * 2. 材质极致简化（11 套独立 Shader/材质 → 仅 1 套全校统一水彩块面主材质，削减 91%，DrawCall 147 → ~23）：
 * - 逐实例 `aPalette(palId, barkMode)` 驱动 4 组同源吉卜力水彩色盘（清嫩青绿 / 奶油杏金 / 珊瑚秋枫 / 青岚松柏&雕塑黄杨灌木）与统一简洁深梅紫棕两节树干；
 * - 严格保留 #042「大块清透亮顶 cHi + 窄条垂挂手绘锯齿过渡带 cLit + 透气冷青/淡紫暗腹 cShd」三色手绘骨架，
 * 搭配清秀半透水彩短笔触与柔和纸感冷暖晕染。
*/

export const COZY_SPECIES_NOMINAL = {
  huai:       { height: 9.4,  crownRadius: 3.65, base: 0.31 },
  ginkgo:     { height: 9.8,  crownRadius: 3.55, base: 0.31 },
  sycamore:   { height: 9.8,  crownRadius: 3.55, base: 0.31 },
  poplar:     { height: 12.2, crownRadius: 2.48, base: 0.30 },
  willow:     { height: 8.8,  crownRadius: 3.95, base: 0.29 },
  cedar:      { height: 13.5, crownRadius: 4.10, base: 0.18 },
  cedar_tall: { height: 12.6, crownRadius: 2.15, base: 0.325 },
  cypress:    { height: 9.5,  crownRadius: 1.65, base: 0.12 },
  haitang:    { height: 6.8,  crownRadius: 2.95, base: 0.30 },
  maple:      { height: 8.2,  crownRadius: 3.45, base: 0.31 },
  shrub:      { height: 1.75, crownRadius: 1.40, base: 0.0 },
};

// 默认优先展示春季（'spring'）；所有原变黄/变红的落叶乔木均完整保留后台标记与秋季色盘，后续切换季节可零成本一键切换
export const DEFAULT_CAMPUS_SEASON = 'spring';

// 11 个逻辑树种 → 3 大精简原画风形状家族 × 后台物候分类（落叶乔木 / 常绿针叶 / 常绿灌木）× 春/秋双季水彩色盘映射（仅 6 套共享几何 + 1 套共享材质）
// 说明：ginkgo(银杏) / sycamore(法桐) 后台标记为「落叶乔木」且保留 autumnPal='autumn_gold' (palId=1)，maple(元宝枫) 标记为「落叶乔木」且保留 autumnPal='autumn_coral' (palId=2)；
// 春季默认 uSeasonAutumn=0.0 时均以清新嫩春绿渲染，既保持春天优先的统一度，又不丢失任何秋色乔木的后台标签
export const COZY_SHAPE_MAP = {
  huai:       { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.00, 1.00, 1.00] },
  poplar:     { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [0.98, 1.01, 1.03] },
  haitang:    { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.04, 1.03, 0.99] },
  willow:     { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.05, 1.04, 0.96] },
  ginkgo:     { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'fresh_green',    autumnPal: 'autumn_gold',    pal: 'fresh_green',    palId: 1, barkId: 0, tint: [1.02, 1.02, 0.99] },
  maple:      { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: true,  autumnColor: 'coral',     springPal: 'fresh_green',    autumnPal: 'autumn_coral',   pal: 'fresh_green',    palId: 2, barkId: 0, tint: [0.98, 1.01, 1.01] },
  sycamore:   { shape: 'broadleaf',  variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'fresh_green',    autumnPal: 'autumn_gold',    pal: 'fresh_green',    palId: 1, barkId: 0, tint: [1.01, 1.02, 0.99] },
  cypress:    { shape: 'cypress',    variants: 1, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [1.00, 1.00, 1.00] },
  cedar:      { shape: 'cedar',      variants: 1, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [0.96, 0.99, 1.04] },
  cedar_tall: { shape: 'cedar_tall', variants: 1, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [0.96, 0.99, 1.04] },
  shrub:      { shape: 'shrub',      variants: 1, foliageType: 'evergreen_shrub',   category: '常绿灌木', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'evergreen_jade', autumnPal: 'evergreen_jade', pal: 'evergreen_jade', palId: 3, barkId: 0, tint: [1.00, 1.00, 1.00] },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBuilder() {
  return { pos: [], norm: [], crown: [], lobe: [], meta: [], idx: [] };
}

function pushVert(b, x, y, z, nx, ny, nz, cx, cy, cz, lx, ly, lz, kind, ch, lobeId) {
  const i = b.pos.length / 3;
  b.pos.push(x, y, z);
  b.norm.push(nx, ny, nz);
  b.crown.push(cx, cy, cz);
  b.lobe.push(lx, ly, lz);
  b.meta.push(kind, ch, lobeId);
  return i;
}

// =========================================================================
// 1. 招牌同心两节圆柱树干 + 低面雕塑切面树根块（保留原画风同时单树狂省 ~140 面）
// =========================================================================
function addTrunkCylinder(b, x0, y0, z0, x1, y1, z1, r0, r1, segs, lobeId) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 1;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  const ux = Math.abs(ty) < 0.99 ? 0 : 1;
  const uy = Math.abs(ty) < 0.99 ? 1 : 0;
  const uz = 0;
  let rx = uy * tz - uz * ty, ry = uz * tx - ux * tz, rz = ux * ty - uy * tx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const fx = ty * rz - tz * ry, fy = tz * rx - tx * rz, fz = tx * ry - ty * rx;

  const baseIdx = b.pos.length / 3;
  const slope = (r0 - r1) / len;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const ox = rx * ca + fx * sa;
    const oy = ry * ca + fy * sa;
    const oz = rz * ca + fz * sa;
    let nx = ox + tx * slope, ny = oy + ty * slope, nz = oz + tz * slope;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pushVert(b, x0 + ox * r0, y0 + oy * r0, z0 + oz * r0, nx, ny, nz, nx, ny, nz, nx, ny, nz, 0.0, 0.0, lobeId);
    pushVert(b, x1 + ox * r1, y1 + oy * r1, z1 + oz * r1, nx, ny, nz, nx, ny, nz, nx, ny, nz, 0.0, 1.0, lobeId);
  }
  for (let i = 0; i < segs; i++) {
    const a = baseIdx + i * 2;
    const c = baseIdx + (i + 1) * 2;
    b.idx.push(a, c, a + 1, c, c + 1, a + 1);
  }
}

function addHorizontalCap(b, y, rOut, rIn, segs, lobeId) {
  const baseIdx = b.pos.length / 3;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pushVert(b, sa * rOut, y, ca * rOut, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0.0, 0.62, lobeId);
    pushVert(b, sa * rIn,  y, ca * rIn,  0, 1, 0, 0, 1, 0, 0, 1, 0, 0.0, 0.62, lobeId);
  }
  for (let i = 0; i < segs; i++) {
    const a = baseIdx + i * 2;
    const c = baseIdx + (i + 1) * 2;
    b.idx.push(a, c, a + 1, c, c + 1, a + 1);
  }
}

// 精简低面雕塑树根小块（每颗仅 10 tris × 3 = 30 tris，替代旧版 168 tris 高面球，更贴合多面体块面画风）
function addFacetedRootKnob(b, cx, cz, rx, ry, rz, lobeId) {
  const sides = 5;
  const baseIdx = b.pos.length / 3;
  // 底环 + 顶收冠
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pushVert(b, cx + ca * rx, -0.04, cz + sa * rz, ca, 0.25, sa, ca, 0.25, sa, ca, 0.25, sa, 0.5, 0.05, lobeId);
    pushVert(b, cx + ca * rx * 0.68, ry * 0.72, cz + sa * rz * 0.68, ca * 0.7, 0.72, sa * 0.7, ca * 0.7, 0.72, sa * 0.7, ca * 0.7, 0.72, sa * 0.7, 0.5, 0.5, lobeId);
  }
  const topId = pushVert(b, cx, ry * 1.05, cz, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0.5, 0.9, lobeId);
  for (let i = 0; i < sides; i++) {
    const a = baseIdx + i * 2;
    const c = baseIdx + (i + 1) * 2;
    b.idx.push(a, c, a + 1, c, c + 1, a + 1);
    b.idx.push(a + 1, c + 1, topId);
  }
}

function buildTwoTierTrunk(b, trunkH, rBase, rng, trunkTopY) {
  const rLower = rBase * 1.10;
  const rUpper = rLower * 0.68;
  const splitY = trunkH * (0.58 + rng() * 0.05);
  const topY = Math.max(trunkH + 1.0, trunkTopY ?? (trunkH + 2.2));
  addTrunkCylinder(b, 0, -0.10, 0, 0, splitY, 0, rLower, rLower * 0.96, 8, 1);
  addHorizontalCap(b, splitY, rLower * 0.96, rUpper * 0.95, 8, 1);
  addTrunkCylinder(b, 0, splitY - 0.02, 0, 0, topY, 0, rUpper, rUpper * 0.92, 8, 2);

  const rootRot = Math.PI * 0.15 + (rng() - 0.5) * 0.30;
  const rootDist = rLower * 0.88;
  for (let k = 0; k < 3; k++) {
    const a = rootRot + (k * Math.PI * 2) / 3;
    const sc = 0.92 + rng() * 0.14;
    addFacetedRootKnob(b, Math.cos(a) * rootDist, Math.sin(a) * rootDist, rLower * 0.42 * sc, rLower * 0.38 * sc, rLower * 0.42 * sc, 3 + k);
  }
  return [0, 0];
}

// =========================================================================
// 2. 既有绘画「块面理论」直线切面多面体雕塑树冠（正十二面体 + 正二十面体）
// =========================================================================
const UNIT_POLYHEDRA = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const rawV = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const icoVerts = rawV.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  const icoFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const dodecaVerts = icoFaces.map(([a, b, c]) => {
    const va = icoVerts[a], vb = icoVerts[b], vc = icoVerts[c];
    const x = va[0] + vb[0] + vc[0];
    const y = va[1] + vb[1] + vc[1];
    const z = va[2] + vb[2] + vc[2];
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  });
  const dodecaPolys = [];
  for (let vi = 0; vi < icoVerts.length; vi++) {
    const n = icoVerts[vi];
    const adj = [];
    for (let fi = 0; fi < icoFaces.length; fi++) {
      if (icoFaces[fi].includes(vi)) adj.push(fi);
    }
    const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let tx = ref[1] * n[2] - ref[2] * n[1];
    let ty = ref[2] * n[0] - ref[0] * n[2];
    let tz = ref[0] * n[1] - ref[1] * n[0];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    const bx = n[1] * tz - n[2] * ty;
    const by = n[2] * tx - n[0] * tz;
    const bz = n[0] * ty - n[1] * tx;
    adj.sort((fa, fb) => {
      const pa = dodecaVerts[fa], pb = dodecaVerts[fb];
      const angA = Math.atan2(pa[0] * bx + pa[1] * by + pa[2] * bz, pa[0] * tx + pa[1] * ty + pa[2] * tz);
      const angB = Math.atan2(pb[0] * bx + pb[1] * by + pb[2] * bz, pb[0] * tx + pb[1] * ty + pb[2] * tz);
      return angA - angB;
    });
    dodecaPolys.push(adj);
  }
  return {
    dodeca: { verts: dodecaVerts, polys: dodecaPolys },
    ico:    { verts: icoVerts,    polys: icoFaces },
  };
})();

function addFacetedPolyBlock(b, cx, cy, cz, rx, ry, rz, crownCenter, crownHMin, crownHMax, lobeId, rng, opts = {}) {
  const kind = opts.kind ?? 1.0;
  const flatMix = opts.flatMix ?? 0.56;
  const shape = opts.useIco ? UNIT_POLYHEDRA.ico : UNIT_POLYHEDRA.dodeca;
  const cx0 = crownCenter[0], cy0 = crownCenter[1], cz0 = crownCenter[2];
  const invSpan = 1 / Math.max(0.2, crownHMax - crownHMin);

  const yaw = rng() * Math.PI * 2;
  const pit = (rng() - 0.5) * 1.05;
  const rol = (rng() - 0.5) * 1.05;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pit), sp = Math.sin(pit);
  const cr = Math.cos(rol), sr = Math.sin(rol);

  const { verts, polys } = shape;
  const worldV = new Array(verts.length);
  const smoothN = new Array(verts.length);
  for (let i = 0; i < verts.length; i++) {
    const lx = verts[i][0] * rx;
    const ly = verts[i][1] * ry;
    const lz = verts[i][2] * rz;
    const x1 = lx * cr - ly * sr;
    const y1 = lx * sr + ly * cr;
    const y2 = y1 * cp - lz * sp;
    const z2 = y1 * sp + lz * cp;
    const x3 = x1 * cyw + z2 * syw;
    const z3 = -x1 * syw + z2 * cyw;
    const taper = y2 < 0 ? (1.0 + (y2 / Math.max(0.5, ry)) * 0.08) : 1.0;
    const wx = cx + x3 * taper;
    const wy = opts.yFloor !== undefined ? Math.max(opts.yFloor, cy + y2) : (cy + y2);
    const wz = cz + z3 * taper;
    worldV[i] = [wx, wy, wz];
    let snx = wx - cx, sny = wy - cy, snz = wz - cz;
    const snl = Math.hypot(snx, sny, snz) || 1;
    smoothN[i] = [snx / snl, sny / snl, snz / snl];
  }

  for (let pIdx = 0; pIdx < polys.length; pIdx++) {
    const poly = polys[pIdx];
    const p0 = worldV[poly[0]], p1 = worldV[poly[1]], p2 = worldV[poly[2]];
    const ex1 = p1[0] - p0[0], ey1 = p1[1] - p0[1], ez1 = p1[2] - p0[2];
    const ex2 = p2[0] - p0[0], ey2 = p2[1] - p0[1], ez2 = p2[2] - p0[2];
    let fnx = ey1 * ez2 - ez1 * ey2;
    let fny = ez1 * ex2 - ex1 * ez2;
    let fnz = ex1 * ey2 - ey1 * ex2;
    let mx = 0, my = 0, mz = 0;
    for (let k = 0; k < poly.length; k++) {
      mx += worldV[poly[k]][0]; my += worldV[poly[k]][1]; mz += worldV[poly[k]][2];
    }
    mx = mx / poly.length - cx; my = my / poly.length - cy; mz = mz / poly.length - cz;
    const flip = fnx * mx + fny * my + fnz * mz < 0;
    if (flip) { fnx = -fnx; fny = -fny; fnz = -fnz; }
    const fnl = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= fnl; fny /= fnl; fnz /= fnl;

    const emit = (vi) => {
      const p = worldV[vi];
      const sn = smoothN[vi];
      let lnx = sn[0] * (1.0 - flatMix) + fnx * flatMix;
      let lny = sn[1] * (1.0 - flatMix) + fny * flatMix;
      let lnz = sn[2] * (1.0 - flatMix) + fnz * flatMix;
      const lnl = Math.hypot(lnx, lny, lnz) || 1;
      lnx /= lnl; lny /= lnl; lnz /= lnl;

      let cnx = p[0] - cx0;
      let cny = (p[1] - cy0) * 1.02 + 0.12;
      let cnz = p[2] - cz0;
      const cnl = Math.hypot(cnx, cny, cnz) || 1;
      cnx /= cnl; cny /= cnl; cnz /= cnl;

      const ch = THREE.MathUtils.clamp((p[1] - crownHMin) * invSpan, 0, 1);
      return pushVert(b, p[0], p[1], p[2], lnx, lny, lnz, cnx, cny, cnz, lnx, lny, lnz, kind, ch, lobeId);
    };

    const emitted = poly.map(emit);
    for (let k = 1; k < emitted.length - 1; k++) {
      if (flip) b.idx.push(emitted[0], emitted[k + 1], emitted[k]);
      else b.idx.push(emitted[0], emitted[k], emitted[k + 1]);
    }
  }
}

function addOrganicPolyCanopy(b, baseX, baseY, baseZ, R, crownHMin, crownHMax, blocks, a0, baseLobeId, rng, opts = {}) {
  const ca = Math.cos(a0), sa = Math.sin(a0);
  const placed = [];
  let sumW = 0, wcx = 0, wcy = 0, wcz = 0;
  for (let i = 0; i < blocks.length; i++) {
    const [ox, oy, oz, rFac, yRat, zRat, useIco] = blocks[i];
    const jx = ox * R;
    const jz = oz * R;
    const rx = R * rFac;
    const ry = rx * (yRat ?? 1.06);
    const rz = rx * (zRat ?? 0.96);
    const wx = baseX + jx * ca - jz * sa;
    const wy = baseY + oy * R;
    const wz = baseZ + jx * sa + jz * ca;
    const w = rx * ry * rz;
    wcx += wx * w; wcy += wy * w; wcz += wz * w; sumW += w;
    placed.push({ wx, wy, wz, rx, ry, rz, useIco: useIco ?? (i % 3 === 2) });
  }
  const crownCenter = sumW > 0 ? [wcx / sumW, wcy / sumW, wcz / sumW] : [baseX, baseY, baseZ];
  for (let i = 0; i < placed.length; i++) {
    const s = placed[i];
    addFacetedPolyBlock(b, s.wx, s.wy, s.wz, s.rx, s.ry, s.rz, crownCenter, crownHMin, crownHMax, baseLobeId + i, rng, {
      flatMix: opts.flatMix ?? 0.56,
      useIco: s.useIco,
    });
  }
}

// =========================================================================
// 3. 既有《垂钓手记》6/7 棱折面层叠雕塑松柏（保留硬朗雕塑折面块感）
// =========================================================================
function addSteppedPineTier(b, yBot, yTop, rBot, rTop, sides, crownHMin, crownHMax, lobeId, rotOff, rng, opts = {}) {
  const invSpan = 1 / Math.max(0.2, crownHMax - crownHMin);
  const isApex = rTop < 0.02;
  const rJitter = [];
  for (let s = 0; s < sides; s++) rJitter.push(0.96 + rng() * 0.08);
  const topOx = (rng() - 0.5) * rBot * 0.03;
  const topOz = (rng() - 0.5) * rBot * 0.03;

  const rings = isApex
    ? [{ t: 0.00, r: rBot }, { t: 0.52, r: rBot * 0.56 }, { t: 1.00, r: 0.00 }]
    : [{ t: 0.00, r: rBot }, { t: 1.00, r: rTop }];

  const ringPt = (s, ring) => {
    const a = rotOff + (s / sides) * Math.PI * 2;
    const r = ring.r * (ring.r < 0.02 ? 1.0 : rJitter[s]);
    const y = yBot + (yTop - yBot) * ring.t;
    return [Math.cos(a) * r + topOx * ring.t, y, Math.sin(a) * r + topOz * ring.t];
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const R0 = rings[r], R1 = rings[r + 1];
    const segApex = isApex && r === rings.length - 2;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      const p00 = ringPt(s, R0), p10 = ringPt(sNext, R0);
      const p01 = ringPt(s, R1), p11 = ringPt(sNext, R1);

      const ex1 = p10[0] - p00[0], ey1 = p10[1] - p00[1], ez1 = p10[2] - p00[2];
      const ex2 = p01[0] - p00[0], ey2 = p01[1] - p00[1], ez2 = p01[2] - p00[2];
      let fnx = ey1 * ez2 - ez1 * ey2;
      let fny = ez1 * ex2 - ex1 * ez2;
      let fnz = ex1 * ey2 - ey1 * ex2;
      const mx = (p00[0] + p10[0] + p01[0] + p11[0]) * 0.25 - topOx * 0.5;
      const mz = (p00[2] + p10[2] + p01[2] + p11[2]) * 0.25 - topOz * 0.5;
      if (fnx * mx + fnz * mz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fnl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fnl; fny /= fnl; fnz /= fnl;

      const emit = (p, tVal) => {
        const ch = THREE.MathUtils.clamp((p[1] - crownHMin) * invSpan, 0, 1);
        const tierCode = opts.tierCode ?? 0.5;
        return pushVert(b, p[0], p[1], p[2], fnx, fny, fnz, tVal, isApex ? 1.0 : 0.0, tierCode, fnx, fny, fnz, 2.0, ch, lobeId);
      };

      const i00 = emit(p00, R0.t), i10 = emit(p10, R0.t), i01 = emit(p01, R1.t);
      const cx = (p10[1] - p00[1]) * (p01[2] - p00[2]) - (p10[2] - p00[2]) * (p01[1] - p00[1]);
      const cy = (p10[2] - p00[2]) * (p01[0] - p00[0]) - (p10[0] - p00[0]) * (p01[2] - p00[2]);
      const cz = (p10[0] - p00[0]) * (p01[1] - p00[1]) - (p10[1] - p00[1]) * (p01[0] - p00[0]);
      const ccw = cx * fnx + cy * fny + cz * fnz >= 0;
      if (segApex) {
        if (ccw) b.idx.push(i00, i10, i01);
        else b.idx.push(i00, i01, i10);
      } else {
        const i11 = emit(p11, R1.t);
        if (ccw) b.idx.push(i00, i10, i01, i10, i11, i01);
        else b.idx.push(i00, i01, i10, i10, i01, i11);
      }
    }
  }

  const cIdx = pushVert(b, 0, yBot + 0.02, 0, 0, -1, 0, 0.0, 0.0, opts.tierCode ?? 0.5, 0, -1, 0, 2.0, THREE.MathUtils.clamp((yBot - crownHMin) * invSpan, 0, 1), lobeId);
  const rim = [];
  for (let s = 0; s < sides; s++) {
    const p = ringPt(s, rings[0]);
    rim.push(pushVert(b, p[0], p[1], p[2], 0, -1, 0, 0.0, 0.0, opts.tierCode ?? 0.5, 0, -1, 0, 2.0, THREE.MathUtils.clamp((yBot - crownHMin) * invSpan, 0, 1), lobeId));
  }
  for (let s = 0; s < sides; s++) {
    b.idx.push(cIdx, rim[s], rim[(s + 1) % sides]);
  }
}

// =========================================================================
// 4. 简洁圆润扁球形水彩灌木（方案 B：单团 80 面二十面体细分扁球，较原 6 瓣 184 面省 56% 面数，保留全校统一三色水彩光影）
// =========================================================================
let _shrubSphereUnit = null;
function getShrubUnitSphereData() {
  if (_shrubSphereUnit) return _shrubSphereUnit;
  const g = new THREE.IcosahedronGeometry(1.0, 1);
  const posAttr = g.attributes.position;
  const verts = [];
  for (let i = 0; i < posAttr.count; i++) {
    verts.push([posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)]);
  }
  const idx = [];
  if (g.index) {
    for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i));
  } else {
    for (let i = 0; i < posAttr.count; i++) idx.push(i);
  }
  g.dispose();
  _shrubSphereUnit = { verts, idx };
  return _shrubSphereUnit;
}

function addSculptedCozyShrub(b, R, H, rng) {
  const { verts, idx } = getShrubUnitSphereData();
  const rx = R * 0.72;
  const ry = H * 0.44;
  const rz = R * 0.68;
  const cy = H * 0.36;
  const yFloor = -0.02;
  const hMax = Math.max(0.1, cy + ry);
  const invH = 1.0 / hMax;
  const flatMix = 0.22;
  const yaw = rng() * Math.PI * 2;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);

  const worldV = new Array(verts.length);
  const smoothN = new Array(verts.length);
  for (let i = 0; i < verts.length; i++) {
    const [vx, vy, vz] = verts[i];
    const x1 = vx * rx, y1 = vy * ry, z1 = vz * rz;
    const x2 = x1 * cyw + z1 * syw;
    const z2 = -x1 * syw + z1 * cyw;
    const wy = Math.max(yFloor, cy + y1);
    worldV[i] = [x2, wy, z2];
    let snx = x2, sny = (wy - cy) * 1.15, snz = z2;
    const snl = Math.hypot(snx, sny, snz) || 1;
    smoothN[i] = [snx / snl, sny / snl, snz / snl];
  }

  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
    const p0 = worldV[i0], p1 = worldV[i1], p2 = worldV[i2];
    const ex1 = p1[0] - p0[0], ey1 = p1[1] - p0[1], ez1 = p1[2] - p0[2];
    const ex2 = p2[0] - p0[0], ey2 = p2[1] - p0[1], ez2 = p2[2] - p0[2];
    let fnx = ey1 * ez2 - ez1 * ey2;
    let fny = ez1 * ex2 - ex1 * ez2;
    let fnz = ex1 * ey2 - ey1 * ex2;
    const mx = (p0[0] + p1[0] + p2[0]) / 3;
    const my = (p0[1] + p1[1] + p2[1]) / 3 - cy;
    const mz = (p0[2] + p1[2] + p2[2]) / 3;
    const flip = fnx * mx + fny * my + fnz * mz < 0;
    if (flip) { fnx = -fnx; fny = -fny; fnz = -fnz; }
    const fnl = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= fnl; fny /= fnl; fnz /= fnl;

    const emit = (vi) => {
      const p = worldV[vi];
      const sn = smoothN[vi];
      let lnx = sn[0] * (1.0 - flatMix) + fnx * flatMix;
      let lny = sn[1] * (1.0 - flatMix) + fny * flatMix;
      let lnz = sn[2] * (1.0 - flatMix) + fnz * flatMix;
      const lnl = Math.hypot(lnx, lny, lnz) || 1;
      lnx /= lnl; lny /= lnl; lnz /= lnl;

      let cnx = p[0], cny = (p[1] - cy) * 1.05 + 0.14, cnz = p[2];
      const cnl = Math.hypot(cnx, cny, cnz) || 1;
      cnx /= cnl; cny /= cnl; cnz /= cnl;

      const ch = THREE.MathUtils.clamp(p[1] * invH, 0, 1);
      return pushVert(b, p[0], p[1], p[2], lnx, lny, lnz, cnx, cny, cnz, lnx, lny, lnz, 1.0, ch, 18.0);
    };

    const e0 = emit(i0), e1 = emit(i1), e2 = emit(i2);
    if (flip) b.idx.push(e0, e2, e1);
    else b.idx.push(e0, e1, e2);
  }
}

// =========================================================================
// 5. 4 大精简原画风形状家族生成器（共仅 7 套共享几何，原版 30 套削减 77%）
// =========================================================================
export function generateCozyTreeVariant(speciesOrShape, seed = 1001) {
  const mapped = COZY_SHAPE_MAP[speciesOrShape];
  const shape = mapped ? mapped.shape : speciesOrShape;
  const nom = COZY_SPECIES_NOMINAL[shape === 'broadleaf' ? 'huai' : (COZY_SPECIES_NOMINAL[shape] ? shape : 'huai')];
  const rng = mulberry32(seed);
  const b = makeBuilder();
  const H = nom.height;
  const R = nom.crownRadius;

  if (shape === 'shrub') {
    // 原型 4 · 雕塑多瓣手绘水彩灌木球
    addSculptedCozyShrub(b, R, H, rng);
  } else if (shape === 'cypress') {
    // 原型 3a · 既有 6 棱 4 层瘦挺火焰雕塑塔柏（1 套共享几何，~98 tris）
    const yMax = H;
    const yMin = H * 0.11;
    const span = yMax - yMin;
    addTrunkCylinder(b, 0, -0.06, 0, 0, yMin + span * 0.35, 0, R * 0.19, R * 0.13, 6, 1);
    const rot0 = rng() * Math.PI * 2;
    const stag = (Math.PI / 6) * 0.78;
    addSteppedPineTier(b, yMin,               yMin + span * 0.34, R * 0.88, R * 0.76, 6, yMin, yMax, 20, rot0,            rng, { tierCode: 0.0 });
    addSteppedPineTier(b, yMin + span * 0.20, yMin + span * 0.56, R * 1.00, R * 0.62, 6, yMin, yMax, 21, rot0 + stag,     rng, { tierCode: 0.35 });
    addSteppedPineTier(b, yMin + span * 0.44, yMin + span * 0.78, R * 0.82, R * 0.38, 6, yMin, yMax, 22, rot0 + stag * 2, rng, { tierCode: 0.7 });
    addSteppedPineTier(b, yMin + span * 0.66, yMax,               R * 0.54, 0.00,     6, yMin, yMax, 23, rot0 + stag * 3, rng, { tierCode: 1.0 });
  } else if (shape === 'cedar' || shape === 'cedar_tall') {
    // 原型 3b · 既有 7 棱 5 层舒展喜马拉雅雕塑大雪松 / 高干雪松（各 1 套共享几何）
    const isTall = shape === 'cedar_tall';
    const yMax = H;
    const yMin = H * (isTall ? 0.325 : 0.18);
    const span = yMax - yMin;
    buildTwoTierTrunk(b, yMin * 1.03, isTall ? Math.max(0.24, R * 0.115) : R * 0.095, rng, yMin + span * 0.35);
    const rot0 = rng() * Math.PI * 2;
    const stag = (Math.PI / 7) * 0.85;
    const r0 = isTall ? 1.00 : 1.05;
    addSteppedPineTier(b, yMin,               yMin + span * 0.30, R * r0,   R * 0.50, 7, yMin, yMax, 20, rot0,            rng, { tierCode: 0.0 });
    addSteppedPineTier(b, yMin + span * 0.19, yMin + span * 0.50, R * 0.88, R * 0.38, 7, yMin, yMax, 21, rot0 + stag,     rng, { tierCode: 0.25 });
    addSteppedPineTier(b, yMin + span * 0.38, yMin + span * 0.68, R * 0.72, R * 0.26, 7, yMin, yMax, 22, rot0 + stag * 2, rng, { tierCode: 0.5 });
    addSteppedPineTier(b, yMin + span * 0.56, yMin + span * 0.85, R * 0.54, R * 0.14, 7, yMin, yMax, 23, rot0 + stag * 3, rng, { tierCode: 0.75 });
    addSteppedPineTier(b, yMin + span * 0.74, yMax,               R * 0.35, 0.00,     7, yMin, yMax, 24, rot0 + stag * 4, rng, { tierCode: 1.0 });
  } else {
    // 原型 1 · 既有绘画块面多面体阔叶乔木（精选最经典的 2 套多面体原型覆盖全校全部阔叶乔木与行道树）
    const variantIdx = Math.abs(seed) % 2;
    const trunkH = H * 0.31;
    const baseY  = Math.max(trunkH + R * 0.58, H * 0.62);
    const [lx, lz] = buildTwoTierTrunk(b, trunkH, R * 0.114, rng, baseY);
    const crownMin = baseY - R * 0.82;
    const crownMax = H * 1.05;
    const a0 = rng() * Math.PI * 2;

    const blocks = variantIdx === 0
      // 变体 A · 极简雕塑 3 块多面体（偏心主十二面体 + 对侧姐妹十二面体 + 前下挺括二十面体，~180 tris）
      ? [
          [ 0.22,  0.14,  0.08, 0.74, 1.08, 0.94, false],
          [-0.34, -0.04, -0.14, 0.62, 1.04, 1.10, false],
          [ 0.04, -0.14,  0.32, 0.56, 0.98, 0.90, true],
        ]
      // 变体 B · 经典双峰偏心 4 块多面体（双偏心立体主块 + 后稳重二十面体 + 前下灵动块，~216 tris）
      : [
          [ 0.26,  0.20,  0.08, 0.70, 1.12, 0.92, false],
          [-0.34,  0.14,  0.12, 0.64, 1.04, 1.08, false],
          [-0.04, -0.02, -0.32, 0.58, 1.08, 0.94, true],
          [ 0.14, -0.18,  0.34, 0.52, 0.98, 1.06, false],
        ];
    addOrganicPolyCanopy(b, lx, baseY, lz, R, crownMin, crownMax, blocks, a0, 60, rng, { flatMix: 0.56 });
  }

  const maxIdx = b.pos.length / 3;
  const indices = maxIdx > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx);
  return {
    positions: new Float32Array(b.pos),
    normals: new Float32Array(b.norm),
    crown: new Float32Array(b.crown),
    lobe: new Float32Array(b.lobe),
    meta: new Float32Array(b.meta),
    indices,
    tris: b.idx.length / 3,
  };
}

// =========================================================================
// 6. 全校唯一统一「既有三色手绘块面 + 清新水彩淡彩晕染」主着色器（1 Shader 统管全校）
// =========================================================================
const WC_VERT_PARS = /* glsl */ `
attribute vec3 aCrown;
attribute vec3 aLobeN;
attribute vec3 aMeta; // x=kind(0干/0.5根/1阔叶&灌木/2松柏), y=crownH, z=lobeId
#ifdef USE_INSTANCING
  attribute vec2 aPalette; // x=palId(0..4), y=barkMode(0深梅紫棕/1浅灰褐法桐)
#endif
uniform vec2 uCzFallbackPal;
varying vec3 vCzWPos;
varying vec3 vWcLocalPos;
varying vec3 vCzCrownN;
varying vec3 vCzLobeN;
varying vec3 vCzMeta;
varying vec3 vCzRoot;
varying vec2 vCzPal;
`;

const WC_VERT_PROJECT = /* glsl */ `
#include <project_vertex>
{
  mat4 czM = modelMatrix;
  #ifdef USE_INSTANCING
    czM = modelMatrix * instanceMatrix;
    vCzPal = aPalette;
  #else
    vCzPal = uCzFallbackPal;
  #endif
  vCzWPos = ( czM * vec4( transformed, 1.0 ) ).xyz;
  vCzRoot = ( czM * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vWcLocalPos = position;
  mat3 czNMat = mat3( czM );
  vCzCrownN = aMeta.x > 1.5 ? aCrown : normalize( czNMat * aCrown );
  vCzLobeN  = normalize( czNMat * aLobeN );
  vCzMeta   = aMeta;
}
`;

const WC_FRAG_PARS = /* glsl */ `
varying vec3 vCzWPos;
varying vec3 vWcLocalPos;
varying vec3 vCzCrownN;
varying vec3 vCzLobeN;
varying vec3 vCzMeta;
varying vec3 vCzRoot;
varying vec2 vCzPal;

uniform vec3 uCzSun;
uniform float uCzMix;
uniform float uCzOutAlpha;
uniform float uSeasonAutumn;
uniform float uSnowAmount;
uniform vec3 uSunTint;
uniform float uDayFactor;
uniform float uSunsetFactor;
uniform float uCamFocusDist;
uniform sampler2D uCzCurtainTex;
uniform sampler2D uCzStrokeTex;

float czHash21( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}

float wcHash3( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float wcNoise3( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix(
      mix( wcHash3( i + vec3( 0.0, 0.0, 0.0 ) ), wcHash3( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
      mix( wcHash3( i + vec3( 0.0, 1.0, 0.0 ) ), wcHash3( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ),
      f.y
    ),
    mix(
      mix( wcHash3( i + vec3( 0.0, 0.0, 1.0 ) ), wcHash3( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
      mix( wcHash3( i + vec3( 0.0, 1.0, 1.0 ) ), wcHash3( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ),
      f.y
    ),
    f.z
  );
}

// 极柔和物体空间水彩淡彩平涂晕色（不破坏既有 3 色块面骨架，只赋予纸面清新通透的水彩韵味！）
float wcTintWash( vec3 p ) {
  return ( wcNoise3( p * 0.55 ) * 0.65 + wcNoise3( p * 1.25 + vec3( 5.3, 9.1, 3.7 ) ) * 0.35 ) - 0.5;
}

// 无缝圆柱方位角硬件 Mipmap + 8× 各向异性预过滤采样（100% 严格竖直零斜切、零双平面交叉糊边、零 ±π 接缝、零闪烁！）：
// - angA 割缝在 -X 轴，angB 割缝在 +X 轴（相距 180°）；当 reps 为精确正整数(1/2/3)时两者在 x=0 处模 1 完全同值同导数；
// - 两路无分支同步采样后按 relPos.x >= 0 择优，彻底杜绝 2×2 四像素块导数跳变与接缝伪影！
vec3 czSampleCyl( sampler2D tex, vec3 relPos, float reps, float offU, float v ) {
  vec2 xz = relPos.xz;
  if ( dot( xz, xz ) < 1e-8 ) xz = vec2( 1e-4, 0.0 );
  float angA = atan(  xz.y,  xz.x ) * 0.15915494309;
  float angB = atan( -xz.y, -xz.x ) * 0.15915494309 + 0.5;
  vec3 sA = texture2D( tex, vec2( angA * reps + offU, v ) ).rgb;
  vec3 sB = texture2D( tex, vec2( angB * reps + offU, v ) ).rgb;
  return xz.x >= 0.0 ? sA : sB;
}

void wcGetPalette( float id, out vec3 cSun, out vec3 cHi, out vec3 cLit, out vec3 cShd, out vec3 cDeep ) {
  if ( id < 0.5 ) {
    // 0: fresh_green 吉卜力晴空水彩嫩青绿 + 暖阳块面光斑（国槐 / 毛白杨 / 海棠 / 垂柳）
    cSun  = vec3( 0.555, 0.855, 0.175 );
    cHi   = vec3( 0.365, 0.725, 0.145 );
    cLit  = vec3( 0.148, 0.468, 0.162 );
    cShd  = vec3( 0.052, 0.235, 0.218 );
    cDeep = vec3( 0.036, 0.175, 0.185 );
  } else if ( id < 1.5 ) {
    // 1: 落叶乔木（银杏 / 法桐）— 春季默认清新嫩芽春绿，切换秋季(uSeasonAutumn=1)自动转为吉卜力奶油杏金！
    cSun  = mix( vec3( 0.605, 0.875, 0.165 ), vec3( 1.06,  0.895, 0.275 ), uSeasonAutumn );
    cHi   = mix( vec3( 0.415, 0.748, 0.138 ), vec3( 0.91,  0.72,  0.145 ), uSeasonAutumn );
    cLit  = mix( vec3( 0.172, 0.492, 0.155 ), vec3( 0.64,  0.415, 0.095 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.058, 0.248, 0.212 ), vec3( 0.285, 0.185, 0.142 ), uSeasonAutumn );
    cDeep = mix( vec3( 0.038, 0.182, 0.182 ), vec3( 0.205, 0.135, 0.125 ), uSeasonAutumn );
  } else if ( id < 2.5 ) {
    // 2: 落叶乔木（元宝枫）— 春季默认醇润翡翠春绿，切换秋季(uSeasonAutumn=1)自动转为吉卜力珊瑚秋枫！
    cSun  = mix( vec3( 0.485, 0.812, 0.192 ), vec3( 1.04,  0.595, 0.215 ), uSeasonAutumn );
    cHi   = mix( vec3( 0.305, 0.672, 0.162 ), vec3( 0.88,  0.41,  0.150 ), uSeasonAutumn );
    cLit  = mix( vec3( 0.122, 0.428, 0.170 ), vec3( 0.58,  0.215, 0.120 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.045, 0.215, 0.222 ), vec3( 0.245, 0.112, 0.182 ), uSeasonAutumn );
    cDeep = mix( vec3( 0.030, 0.158, 0.186 ), vec3( 0.180, 0.082, 0.152 ), uSeasonAutumn );
  } else if ( id < 3.5 ) {
    // 3: evergreen_jade 吉卜力青岚水彩雕塑黄杨灌木（图 1 同源 + 暖翠块面光斑！）
    cSun  = vec3( 0.365, 0.685, 0.195 );
    cHi   = vec3( 0.215, 0.525, 0.182 );
    cLit  = vec3( 0.088, 0.325, 0.168 );
    cShd  = vec3( 0.038, 0.182, 0.178 );
    cDeep = vec3( 0.024, 0.128, 0.148 );
  } else {
    // 4: pine_deep 沉稳苍翠重色松柏（恢复经典重色压阵，与亮绿阔叶/草坪拉开醇厚明暗层次！）
    cSun  = vec3( 0.205, 0.430, 0.130 );
    cHi   = vec3( 0.128, 0.320, 0.112 );
    cLit  = vec3( 0.052, 0.195, 0.105 );
    cShd  = vec3( 0.018, 0.096, 0.092 );
    cDeep = vec3( 0.009, 0.056, 0.064 );
  }
}

vec3 wcShade( vec3 instTint, float sm, vec3 viewN, vec3 viewPos ) {
  float kind = vCzMeta.x;
  float palId = vCzPal.x;
  // 纯解析带限雕塑水彩树冠着色（彻底移除 atan 72 列随机锯齿、48 列离散像素亮点、dFdx/dFdy 四像素块跳变与阴影贴图自阴影雪花）：
  // 树体保留 castShadow=true 向地面/道路/建筑投射清晰阴影，自身以数学连续的 3D 多面体块面光照 + 低频平滑水彩晕染呈现，移动与旋转 100% 零闪烁！

  vec3 cSun, cHi, cLit, cShd, cDeep;
  wcGetPalette( palId, cSun, cHi, cLit, cShd, cDeep );
  vec3 outCol = cDeep;
  float litWeight = 0.0;

  // 1) 招牌同心两节圆柱树干（深梅紫棕 / 法桐浅灰褐 + 台阶棱线微亮，纯解析无自阴影噪点）
  if ( kind < 0.25 ) {
    vec3 n = normalize( vCzLobeN );
    vec3 bLit = mix( vec3( 0.165, 0.118, 0.142 ), vec3( 0.375, 0.345, 0.298 ), step( 0.5, vCzPal.y ) );
    vec3 bShd = mix( vec3( 0.074, 0.056, 0.092 ), vec3( 0.182, 0.172, 0.178 ), step( 0.5, vCzPal.y ) );
    float ndl = dot( n, uCzSun );
    float isStepCap = step( 0.65, n.y );
    float lit = max( smoothstep( 0.04, 0.24, ndl ), isStepCap );
    litWeight = lit;
    vec3 bc = mix( bShd, bLit, lit );
    if ( isStepCap > 0.5 ) bc = bLit * 1.12;
    outCol = bc;
  } else if ( kind < 0.75 ) {
    // 1b) 脚下 3 颗低面雕塑树根块
    vec3 n = normalize( vCzLobeN );
    vec3 rLit = mix( vec3( 0.340, 0.155, 0.088 ), vec3( 0.320, 0.292, 0.252 ), step( 0.5, vCzPal.y ) );
    vec3 rShd = mix( vec3( 0.085, 0.072, 0.112 ), vec3( 0.155, 0.148, 0.154 ), step( 0.5, vCzPal.y ) );
    float ndl = dot( n, uCzSun );
    litWeight = smoothstep( -0.04, 0.16, ndl );
    outCol = mix( rShd, rLit, litWeight );
  } else {
    // 100% 原版 v0.1.2 圆柱方位角垂挂帘幕 + 全暗腹/全松柏竖向手绘笔触（纯 GPU 硬件 8× 各向异性 Mipmap 预过滤，严格竖直零斜切、零接缝、0 闪烁！）：
    // - uCzCurtainTex（1024×256，32 列 × reps=3 = 96 列，精准对齐 v0.1.2 阈值 T_HI=0.58 / T_LO=0.48 / 松柏 0.52 & 0.76 & 0.87）；
    // - uCzStrokeTex（512×512，32 列 × reps=2 = 64 列，沿真实世界高度 Y=0.22/0.28 无缝平铺，完整覆盖青蓝暗腹底沿与松柏全棱面！）。
    vec3 relPos = vCzWPos - vCzRoot;
    float wash = wcTintWash( vWcLocalPos + vec3( vCzMeta.z * 1.3 ) );
    float lobeOff = fract( vCzMeta.z * 0.3713 );
    float poleFade = smoothstep( 0.08, 0.26, length( relPos.xz ) );

    if ( kind > 1.5 ) {
      // 2) 100% 还原 v0.1.2 6/7 棱折面雕塑松柏（四色阶精确阈值 0.52 / 0.76 / 0.87 + 锐利檐底影 + 全棱面竖向针叶笔触 + 0 闪烁！）
      vec3 n = normalize( vCzLobeN );
      vec3 keySun = normalize( vec3( uCzSun.x * 0.65, max( 0.78, uCzSun.y ), uCzSun.z * 0.65 ) );
      float ndl = dot( n, keySun );
      float h = vCzMeta.y;
      float tierT = vCzCrownN.x;

      // 精确还原 v0.1.2 层叠松柏上层伞檐在可见下层树裙(tierT∈[0.36,0.64])投下的立体分层暗影（纯解析零阴影贴图闪烁！）
      float eaveStart = mix( 0.34, 0.45, clamp( ndl * 0.5 + 0.5, 0.0, 1.0 ) );
      float underEaveM = ( 1.0 - smoothstep( 0.83, 0.87, vCzCrownN.z ) ) * smoothstep( eaveStart - 0.045, eaveStart + 0.045, tierT );
      float litBase = ndl + h * 0.15 + ( 1.0 - tierT ) * 0.09 + wash * 0.06;

      // 精确对齐 v0.1.2 的 0.52（中绿）/ 0.76（亮绿）/ 0.87（梢尖高光）三条垂挂锯齿边界（96 列严格竖直，GPU 8× 各向异性 Mipmap 零闪烁！）
      float pLitM   = czSampleCyl( uCzCurtainTex, relPos, 3.0, lobeOff, clamp( ( litBase - 0.27 ) / 0.50, 0.004, 0.996 ) ).g;
      float pHiBase = czSampleCyl( uCzCurtainTex, relPos, 3.0, lobeOff, clamp( ( litBase - 0.51 ) / 0.50, 0.004, 0.996 ) ).g;
      float pTipM   = czSampleCyl( uCzCurtainTex, relPos, 3.0, lobeOff + 0.19, clamp( ( h - 0.725 ) / 0.29, 0.004, 0.996 ) ).g * smoothstep( 0.23, 0.29, ndl );
      float pHiM    = max( pHiBase, pTipM );

      // 松柏全棱面 64 列严格竖直手绘针叶短笔触（沿世界高度 relPos.y * 0.28 无缝平铺，覆盖暗面/中面/亮面/高光面全部 4 档！）
      vec3 pSt = czSampleCyl( uCzStrokeTex, relPos, 2.0, lobeOff + 0.23, relPos.y * 0.28 );
      float pSide = ( 1.0 - smoothstep( 0.76, 0.94, abs( n.y ) ) ) * poleFade;

      vec3 pCoreCol = cDeep * mix( vec3( 0.58, 0.64, 0.86 ), vec3( 0.46, 0.50, 0.90 ), uSunsetFactor );
      vec3 pSkyBncDir = normalize( vec3( -uCzSun.x * 0.85, 0.08, -uCzSun.z * 0.85 ) );
      float pCoreBand = smoothstep( -0.34, 0.06, ndl ) * ( 1.0 - smoothstep( 0.22, 0.54, ndl ) );
      float pBncM = smoothstep( 0.71, 0.82, dot( n, pSkyBncDir ) + wash * 0.04 ) * smoothstep( 0.08, -0.28, ndl ) * ( 1.0 - smoothstep( 0.34, 0.66, h ) );
      vec3 pBounceCol = mix(
        cShd * vec3( 1.12, 1.07, 1.22 ) + vec3( 0.005, 0.003, 0.012 ),
        cShd * vec3( 1.22, 1.04, 1.34 ) + vec3( 0.012, 0.005, 0.022 ),
        uSunsetFactor
      );
      vec3 darkCol = mix( cDeep, cShd, 0.38 + 0.22 * h );
      darkCol = mix( darkCol, pCoreCol, pCoreBand * 0.82 );
      darkCol = mix( darkCol, pBounceCol, pBncM * ( 1.0 - pCoreBand * 0.75 ) * 0.36 );
      darkCol = mix( darkCol, cShd, pSt.b * pSide * smoothstep( 0.10, 0.18, h ) * 0.75 );

      vec3 midBandCol = mix( cShd, pCoreCol, pCoreBand * 0.72 );
      float nZone = smoothstep( 0.08, 0.86, h );
      midBandCol = mix( midBandCol, mix( cShd, cLit, 0.52 ), mix( pSt.b, pSt.g, nZone ) * pSide * 0.82 );

      vec3 litBandCol = mix( cLit, mix( cLit, cHi, 0.48 ), pSt.b * pSide * 0.75 );

      float cDap = wcNoise3( vWcLocalPos * 0.85 + vec3( vCzMeta.z * 1.9 ) );
      float cSpot = smoothstep( 0.86, 0.94, litBase * 0.82 + cDap * 0.36 + h * 0.12 );
      vec3 hiBandCol = mix( cHi, cSun, cSpot * 0.85 );
      hiBandCol = mix( hiBandCol, cLit, pSt.b * pSide * 0.75 );

      float pMidW = smoothstep( -0.18, -0.14, ndl );
      vec3 col = mix( darkCol, midBandCol, pMidW );
      col = mix( col, litBandCol, clamp( pLitM, 0.0, 1.0 ) );
      col = mix( col, hiBandCol, clamp( pHiM, 0.0, 1.0 ) );
      col = mix( col, mix( darkCol, cDeep, 0.45 ), underEaveM * 0.86 );
      float botM = smoothstep( -0.42, -0.48, n.y );
      col = mix( col, cDeep, botM );
      vec3 wcTint = mix( vec3( 0.96, 1.00, 1.04 ), vec3( 1.04, 1.02, 0.96 ), clamp( wash + 0.5 + h * 0.2, 0.0, 1.0 ) );
      litWeight = smoothstep( 0.45, 0.76, litBase ) * ( 1.0 - botM ) * mix( 1.0, 0.18, underEaveM );
      outCol = col * wcTint * ( 1.0 + wash * 0.06 ) * instTint;
      if ( uSnowAmount > 0.01 && vCzWPos.x < 1050.0 ) {
        // 松柏层叠伞檐厚实蓬松冬雪顶帽（向阳浅暖黄、背阴淡薰衣草紫，交界带轻微紫金光韵）
        float pSnowTop = smoothstep( 0.16, 0.50, n.y + wash * 0.16 + ( 1.0 - tierT ) * 0.22 ) * ( 1.0 - underEaveM * 0.82 );
        float pSnEdge = 4.0 * litWeight * ( 1.0 - litWeight );
        vec3 pSnowCol = mix( vec3( 0.78, 0.79, 0.99 ), vec3( 1.00, 0.984, 0.925 ), litWeight ) + vec3( 0.056, 0.022, 0.090 ) * pSnEdge;
        outCol = mix( outCol, pSnowCol, pSnowTop * uSnowAmount * 0.96 );
      }
    } else {
      // 3) 100% 还原 v0.1.2 经典好评《垂钓手记》雕塑多面体阔叶树冠 & 雕塑灌木：
      //    纯粹清透亮绿顶 + 96 列严格竖直垂挂锯齿帘幕（精准 T_LO=0.48 / T_HI=0.58）+ 全青蓝暗腹 64 列纤秀竖向手绘叶笔触（全硬件 8× 各向异性 Mipmap，0 闪烁！）
      vec3 nL = normalize( vCzLobeN );
      vec3 nC = normalize( vCzCrownN );
      vec3 n = normalize( nL * 0.66 + nC * 0.34 );
      vec3 keySun = normalize( vec3( uCzSun.x * 0.34, max( 0.91, uCzSun.y ), uCzSun.z * 0.34 ) );
      float ndl = dot( n, keySun );
      float h = vCzMeta.y;

      float tuck = 1.0 - smoothstep( 0.14, 0.72, dot( nL, nC ) );
      float litCore = ndl * 0.76 + n.y * 0.24 + ( h - 0.48 ) * 0.10 - tuck * 0.135;

      const float T_HI = 0.58;
      const float T_LO = 0.48;

      // 亮顶清透暖阳块面光斑（纯清透亮绿顶面，严格保持 v0.1.2 比例！）
      vec3 spotSun = normalize( vec3( uCzSun.x * 0.56, max( 0.80, uCzSun.y ), uCzSun.z * 0.56 ) );
      float facetSun = dot( nL, spotSun );
      float dapplePool = wcNoise3( vWcLocalPos * 0.92 + vec3( vCzMeta.z * 1.7 ) ) * 0.65
                       + wcNoise3( vWcLocalPos * 1.95 + vec3( 4.1, 7.3, 2.9 ) ) * 0.35;
      float spotScore = facetSun * 0.66 + dapplePool * 0.48 + h * 0.15;
      float sunSpotMask = smoothstep( 0.85, 0.93, spotScore );

      vec3 hiCol = mix( cHi, cSun, sunSpotMask * 0.88 )
                 * mix( vec3( 0.97, 0.99, 1.02 ), vec3( 1.04, 1.02, 0.96 ), clamp( wash + 0.55 + h * 0.18, 0.0, 1.0 ) );

      // 暗面五大调子（明暗交界重影 + 清澈青蓝暗腹 + 柔和背光反光切面，与 v0.1.2 完全一致！）
      float belowDistAll = clamp( ( T_LO - litCore ) / 0.58, 0.0, 1.0 );
      float facetAw = dot( nL, spotSun );
      float coreBand = 1.0 - smoothstep( 0.20, 0.52, belowDistAll );
      float coreTurn = smoothstep( 0.42, -0.02, facetAw ) * smoothstep( -0.78, -0.18, facetAw );
      float coreMask = clamp( coreBand * ( 0.66 + 0.48 * coreTurn ), 0.0, 1.0 );
      coreMask = max( coreMask, smoothstep( 0.56, 0.76, tuck ) * smoothstep( 0.02, 0.16, belowDistAll ) * 0.88 );

      vec3 cCore = cDeep * mix( vec3( 0.56, 0.62, 0.84 ), vec3( 0.44, 0.48, 0.88 ), uSunsetFactor );
      vec3 shdBase = mix( cDeep, cShd, 0.48 + 0.28 * clamp( h + wash * 0.20, 0.0, 1.0 ) );

      float bounceZone = smoothstep( 0.50, 0.78, belowDistAll ) * ( 1.0 - smoothstep( 0.28, 0.58, h ) );
      vec3 skyBncDir = normalize( vec3( -uCzSun.x * 0.84, -0.14, -uCzSun.z * 0.84 ) );
      vec3 gndBncDir = normalize( vec3(  uCzSun.x * 0.24, -0.92,  uCzSun.z * 0.24 ) );
      float bncSkyDot = dot( nL, skyBncDir ) + wash * 0.04;
      float bncGndDot = dot( nL, gndBncDir ) + wash * 0.03;
      float skyBncM = smoothstep( 0.73, 0.83, bncSkyDot ) * bounceZone;
      float gndBncM = smoothstep( 0.73, 0.83, bncGndDot ) * bounceZone;

      vec3 cBounceSky = mix(
        cShd * vec3( 1.12, 1.05, 1.20 ) + vec3( 0.007, 0.004, 0.014 ),
        cShd * vec3( 1.22, 1.02, 1.32 ) + vec3( 0.014, 0.006, 0.026 ),
        uSunsetFactor
      );
      vec3 cBounceGnd = mix(
        cShd * vec3( 1.15, 1.09, 1.06 ) + vec3( 0.008, 0.006, 0.008 ),
        cShd * vec3( 1.28, 1.05, 1.14 ) + vec3( 0.018, 0.008, 0.015 ),
        uSunsetFactor
      );

      vec3 shdCol = mix( shdBase, cCore, coreMask * 0.90 );
      shdCol = mix( shdCol, cBounceSky, skyBncM * ( 1.0 - coreMask * 0.82 ) * 0.42 );
      shdCol = mix( shdCol, cBounceGnd, gndBncM * ( 1.0 - coreMask * 0.80 ) * 0.36 );

      // ① 严格竖直 96 列垂挂锯齿帘幕（精准对齐 T_HI=0.58 / T_LO=0.48，零斜切、零双平面糊边！）
      float isShrubProto = step( 2.5, palId ) * ( 1.0 - step( 3.5, palId ) );
      float curtReps   = mix( 3.0, 2.0, isShrubProto );
      float strokeReps = mix( 2.0, 1.0, isShrubProto );
      float strokeVSc  = mix( 0.22, 0.34, isShrubProto );

      float vCur = clamp( ( litCore + wash * 0.045 - 0.28 ) / 0.50, 0.004, 0.996 );
      vec3 cov = czSampleCyl( uCzCurtainTex, relPos, curtReps, lobeOff, vCur );

      // ② 沿真实世界高度 Y 完整覆盖整个青蓝暗腹的 64 列严格竖直手绘叶笔触（一直覆盖至暗腹最底沿，绝不留空白面！）
      vec3 stCov = czSampleCyl( uCzStrokeTex, relPos, strokeReps, lobeOff + 0.23, relPos.y * strokeVSc );
      float sideMask = ( 1.0 - smoothstep( 0.74, 0.93, abs( nL.y ) ) ) * poleFade;
      float belowDist = clamp( ( T_LO - litCore ) / 0.52, 0.0, 1.0 );
      float stUpper = stCov.r * ( 1.0 - smoothstep( 0.05, 0.48, belowDist ) );
      float stMid   = stCov.g * ( 1.0 - smoothstep( 0.32, 0.88, belowDist ) );
      // 暗腹最底沿仍严格保留 stCov.b 稀疏优雅竖笔触（100% 复刻 v0.1.2 第 929 行 lnThr=0.88，永不归零！）
      float bellyStroke = max( stCov.b, max( stMid, stUpper ) ) * sideMask;
      shdCol = mix( shdCol, cLit, bellyStroke * 0.82 );

      // 亮顶下缘极少量清朗竖向过渡笔触（复刻 v0.1.2 第 934 行）
      float aboveDist = clamp( ( litCore - T_HI ) / 0.14, 0.0, 1.0 );
      float topStroke = stCov.b * ( 1.0 - smoothstep( 0.15, 0.72, aboveDist ) ) * sideMask;
      hiCol = mix( hiCol, cLit, topStroke * 0.72 );

      vec3 litMid = cLit * ( 1.0 + wash * 0.06 );
      float hiM  = clamp( cov.r, 0.0, 1.0 );
      float midM = clamp( cov.b, 0.0, 1.0 );
      vec3 col = mix( shdCol, litMid, midM );
      col = mix( col, hiCol, hiM );
      col *= ( 1.0 + wash * 0.055 );
      litWeight = clamp( hiM * 0.82 + midM * 0.18, 0.0, 1.0 );
      outCol = col * instTint;
      if ( uSnowAmount > 0.01 && vCzWPos.x < 1050.0 ) {
        // 阔叶与灌木树冠厚实蓬松顶雪帽（向阳面微暖奶黄，阴影与边缘带淡薰衣草紫光晕）
        float bSnowTop = smoothstep( 0.20, 0.56, n.y + wash * 0.18 + ( h - 0.42 ) * 0.18 );
        float bSnEdge = 4.0 * litWeight * ( 1.0 - litWeight );
        vec3 bSnowCol = mix( vec3( 0.79, 0.79, 0.99 ), vec3( 1.00, 0.985, 0.925 ), litWeight ) + vec3( 0.058, 0.024, 0.092 ) * bSnEdge;
        outCol = mix( outCol, outCol * vec3( 0.90, 0.92, 1.08 ) + vec3( 0.04, 0.04, 0.07 ), uSnowAmount * 0.28 );
        outCol = mix( outCol, bSnowCol, bSnowTop * uSnowAmount * 0.95 );
      }
    }
  }

  // 全图统一补色艺术光影 + 近淡远深规律（受光冠承接暖阳，暗腹独立承接天蓝/靛紫补色，黄昏冷暖对比极富绘画感！）
  float wcFar = smoothstep( -26.0, 48.0, viewPos.z - uCamFocusDist );
  vec3 wcLitEnv = mix( mix( vec3( 1.0 ), uSunTint * 1.04, 0.38 ), mix( vec3( 1.0 ), uSunTint * 1.18, 0.66 ), uSunsetFactor );
  vec3 wcShdNear = mix( vec3( 0.96, 0.96, 1.20 ), vec3( 0.80, 0.86, 1.28 ), uSunsetFactor );
  vec3 wcShdFar  = mix( vec3( 0.72, 0.76, 1.18 ), vec3( 0.54, 0.60, 1.18 ), uSunsetFactor );
  vec3 wcShdEnv  = mix( wcShdNear, wcShdFar, wcFar );
  vec3 wcDayEnv  = mix( wcShdEnv, wcLitEnv, litWeight );
  vec3 res = outCol * mix( vec3( 0.180, 0.242, 0.405 ), wcDayEnv, uDayFactor );
  // 树冠暗腹远近通透天蓝紫底晕与交界暖桃紫微光（仅白昼/黄昏生效，夜晚零发光；轻克制底晕以免冲淡明暗交界重影！）
  float wcTerm = 4.0 * litWeight * ( 1.0 - litWeight );
  vec3 wcRim = mix( vec3( 0.008, 0.007, 0.014 ), vec3( 0.032, 0.014, 0.026 ), uSunsetFactor ) * wcTerm;
  vec3 wcShdLift = mix( vec3( 0.003, 0.005, 0.018 ), vec3( 0.010, 0.009, 0.032 ), uSunsetFactor ) * ( 1.0 - litWeight ) * mix( 1.0, 0.60, wcFar );
  res += ( wcRim + wcShdLift ) * uDayFactor;

  // 夜景路灯与操场聚光灯柔和受光
  vec3 vn = normalize( viewN );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight wcPl;
    vec3 wcPacc = vec3( 0.0 );
    float wcPn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -viewPos, wcPl );
      wcPn = max( 0.0, dot( vn, wcPl.direction ) * 0.65 + 0.35 );
      wcPacc += wcPl.color * ( wcPn > 1e-4 ? ( 0.55 * pow( wcPn, 0.85 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    res += outCol * RECIPROCAL_PI * wcPacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight wcSl;
    vec3 wcSacc = vec3( 0.0 );
    float wcSn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -viewPos, wcSl );
      wcSn = max( 0.0, dot( vn, wcSl.direction ) * 0.65 + 0.35 );
      wcSacc += wcSl.color * ( wcSn > 1e-4 ? ( 0.58 * pow( wcSn, 0.85 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    res += outCol * RECIPROCAL_PI * wcSacc;
  #endif

  return res;
}
`;

let _cozyCurtainTex = null;
function getCozyCurtainTexture() {
  if (_cozyCurtainTex) return _cozyCurtainTex;
  const W = 1024, H = 256;
  const data = new Uint8Array(W * H * 4);
  const rng = mulberry32(42071);

  // 100% 复刻 v0.1.2 96 列（32 列 × reps=3）利落竖向垂挂锯齿帘幕（mip-0 锐利块面感，GPU 8× 各向异性 Mipmap 0 闪烁！）：
  // - R 通道：阔叶亮顶边界 T_HI=0.58（v = (litCore + wash*0.045 - 0.28) / 0.50 → v=0.60 - fringe*2.0）；
  // - B 通道：阔叶翡翠檐带 T_LO=0.48（v = 0.40 - fringe*2.0）；
  // - G 通道：松柏单边垂挂锯齿 jag=±0.06（v=0.50 - jag*2.0，精准复用至 0.52 / 0.76 / 0.87 三条松柏边界！）。
  const COLS = 32;
  const colTop = new Float32Array(COLS);
  const colMid = new Float32Array(COLS);
  const colPine = new Float32Array(COLS);
  const pairRand = new Float32Array(COLS >> 1);
  for (let p = 0; p < pairRand.length; p++) pairRand[p] = rng();
  for (let i = 0; i < COLS; i++) {
    const dripCol = rng();
    const dripPair = pairRand[i >> 1];
    const fringe = (dripCol * 0.62 + dripPair * 0.38 - 0.5) * 0.20;
    const pineJag = (rng() - 0.5) * 0.12;
    colTop[i]  = 0.60 - fringe * 2.0;
    colMid[i]  = 0.40 - fringe * 2.0;
    colPine[i] = 0.50 - pineJag * 2.0;
  }

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const uCol = (x / W) * COLS;
      const c0 = Math.floor(uCol) % COLS;
      const c1 = (c0 + 1) % COLS;
      const f = uCol - Math.floor(uCol);
      // 利落硬朗平头画笔竖列边缘（8% 微抗锯齿，完整保留 v0.1.2 块面艺术感！）
      const blend = smoothstep(0.92, 1.0, f);
      const topY  = colTop[c0]  * (1 - blend) + colTop[c1]  * blend;
      const midY  = colMid[c0]  * (1 - blend) + colMid[c1]  * blend;
      const pineY = colPine[c0] * (1 - blend) + colPine[c1] * blend;

      const idx = (y * W + x) * 4;
      data[idx]     = Math.round(smoothstep(topY  - 0.009, topY  + 0.009, v) * 255);
      data[idx + 1] = Math.round(smoothstep(pineY - 0.009, pineY + 0.009, v) * 255);
      data[idx + 2] = Math.round(smoothstep(midY  - 0.009, midY  + 0.009, v) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _cozyCurtainTex = tex;
  return tex;
}

let _cozyStrokeTex = null;
function getCozyStrokeTexture() {
  if (_cozyStrokeTex) return _cozyStrokeTex;
  // 512×512 双向无缝平铺「100% 原版 v0.1.2 64 列（32 列 × reps=2）纤秀竖向手绘叶笔触」GPU 8× 各向异性 Mipmap 贴图：
  // - ROWS=8 → 阔叶 v = relPos.y * 0.22 / 松柏 v = relPos.y * 0.28 与 v0.1.2 竖向比例 1:1 严格一致；
  // - R 密（紧贴帘幕）/ G 中（暗腹中段与松柏中面）/ B 疏（暗腹底沿永不空白 + 亮顶下缘 + 松柏亮/暗面）。
  const W = 1024, H = 512;
  const data = new Uint8Array(W * H * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const rng = mulberry32(93177);
  const COLS = 32, ROWS = 8;
  const cellW = W / COLS, cellH = H / ROWS;
  const clumpW = COLS >> 1, clumpH = ROWS >> 1;
  const clumpGrid = new Float32Array(clumpW * clumpH);
  for (let i = 0; i < clumpGrid.length; i++) clumpGrid[i] = rng();

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let ry = 0; ry < ROWS; ry++) {
    for (let cx = 0; cx < COLS; cx++) {
      const clump = clumpGrid[(ry >> 1) * clumpW + (cx >> 1)];
      const rHash = rng();
      const tier = rHash > (0.86 - clump * 0.08) ? 3
        : (rHash > (0.76 - clump * 0.14) ? 2
        : (rHash > (0.64 - clump * 0.18) ? 1 : 0));
      if (tier === 0) continue;
      const sx = (cx + 0.26 + rng() * 0.48) * cellW;
      const sy = (ry + 0.08 + rng() * 0.18) * cellH;
      const halfW = cellW * (0.135 + rng() * 0.032); // 复刻 v0.1.2 纤秀灵动竖向画笔宽度（1024px 高清烘焙零发胖！）
      const lenY = cellH * (0.42 + rng() * 0.34);    // 复刻 v0.1.2 lnLen=0.42..0.76
      const x0 = Math.floor(sx - halfW - 2);
      const x1 = Math.ceil(sx + halfW + 2);
      const y0 = Math.floor(sy - 2);
      const y1 = Math.ceil(sy + lenY + 2);
      for (let yy = y0; yy <= y1; yy++) {
        const dy = yy - sy;
        const my = smoothstep(-0.9, 0.9, dy) * (1.0 - smoothstep(lenY - 0.9, lenY + 0.9, dy));
        if (my <= 0) continue;
        const py = ((yy % H) + H) % H;
        for (let xx = x0; xx <= x1; xx++) {
          const dx = Math.abs(xx - sx);
          const mx = 1.0 - smoothstep(halfW - 0.85, halfW + 0.85, dx);
          const cov = Math.round(mx * my * 255);
          if (cov <= 0) continue;
          const px = ((xx % W) + W) % W;
          const idx = (py * W + px) * 4;
          if (cov > data[idx]) data[idx] = cov;
          if (tier >= 2 && cov > data[idx + 1]) data[idx + 1] = cov;
          if (tier >= 3 && cov > data[idx + 2]) data[idx + 2] = cov;
        }
      }
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _cozyStrokeTex = tex;
  return tex;
}

export function createCozyTreeMaterial(shared, species = 'huai') {
  const cfg = COZY_SHAPE_MAP[species] || COZY_SHAPE_MAP.huai;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  mat.userData._pxShade = 'tree';
  mat.customProgramCacheKey = () => 'campus_wc_tree_unified_v15';
  const curtainTex = getCozyCurtainTexture();
  const strokeTex = getCozyStrokeTexture();

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uCzSun: shared.uSunWorld,
      uCzMix: shared.uMix,
      uCzOutAlpha: shared.uOutAlpha,
      uSeasonAutumn: shared.uSeasonAutumn || { value: DEFAULT_CAMPUS_SEASON === 'autumn' ? 1.0 : 0.0 },
      uSnowAmount: CAMPUS_3TO2_UNIFORMS.uSnowAmount,
      uCzFallbackPal: { value: new THREE.Vector2(cfg.palId, cfg.barkId) },
      uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uSunsetFactor: CAMPUS_3TO2_UNIFORMS.uSunsetFactor,
      uCamFocusDist: CAMPUS_3TO2_UNIFORMS.uCamFocusDist,
      uCzCurtainTex: { value: curtainTex },
      uCzStrokeTex: { value: strokeTex },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WC_VERT_PARS)
      .replace('#include <project_vertex>', WC_VERT_PROJECT);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <shadowmap_pars_fragment>',
        '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n' + WC_FRAG_PARS
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 czRawInst = diffuseColor.rgb;
if ( uCzMix <= 0.01 ) {
  vec3 _pSun, _pHi, _pLit, _pShd, _pDeep;
  wcGetPalette( vCzPal.x, _pSun, _pHi, _pLit, _pShd, _pDeep );
  if ( vCzMeta.x < 0.25 ) {
    diffuseColor.rgb = mix( vec3( 0.165, 0.118, 0.142 ), vec3( 0.375, 0.345, 0.298 ), step( 0.5, vCzPal.y ) ) * 1.35;
  } else if ( vCzMeta.x < 0.75 ) {
    diffuseColor.rgb = mix( vec3( 0.340, 0.155, 0.088 ), vec3( 0.320, 0.292, 0.252 ), step( 0.5, vCzPal.y ) ) * 1.25;
  } else {
    diffuseColor.rgb = mix( _pLit, _pHi, clamp( vCzMeta.y * 0.45, 0.0, 0.45 ) ) * 1.25 * czRawInst;
  }
}`
      )
      .replace(
        '#include <opaque_fragment>',
        `if ( uCzMix > 0.01 ) outgoingLight = wcShade( czRawInst, getShadowMask(), normal, vViewPosition );
#include <opaque_fragment>
if ( uCzMix > 0.01 ) gl_FragColor.a = uCzOutAlpha;`
      );
  };
  return mat;
}

const _SHAPE_BASE_NOMINAL = {
  broadleaf:  COZY_SPECIES_NOMINAL.huai,
  cypress:    COZY_SPECIES_NOMINAL.cypress,
  cedar:      COZY_SPECIES_NOMINAL.cedar,
  cedar_tall: COZY_SPECIES_NOMINAL.cedar_tall,
  shrub:      COZY_SPECIES_NOMINAL.shrub,
};

function _hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * 开源标准入口：一键批量构建招牌「水彩多面体块面雕塑树与多瓣灌木」合批组（Campus_CozyTrees）
 *   - 全部乔木/松柏/灌木共享唯一 1 套水彩主材质（aPalette 逐实例选色盘 + 8×各向异性垂挂笔触覆膜）；
 *   - 强制 castShadow = true, receiveShadow = false（零自阴影闪烁）；
 *   - 返回 { group, shared, setSunDir, setSeason, stats }，支持一键切换春/秋色盘与动态太阳方向。
 */
export function createCozyTreeGroup(trees = [], { season = DEFAULT_CAMPUS_SEASON, name = 'Campus_CozyTrees' } = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.campusGeneratedTree = true;

  const shared = {
    uSunWorld: { value: new THREE.Vector3(110, 148, 82).normalize() },
    uMix: { value: 1.0 },
    uOutAlpha: { value: 0.6 },
    uSeasonAutumn: { value: season === 'autumn' ? 1.0 : 0.0 },
  };
  const unifiedMat = createCozyTreeMaterial(shared, 'huai');

  const shapeOrder = ['broadleaf', 'cypress', 'cedar', 'cedar_tall', 'shrub'];
  const baseGeoCache = new Map();
  const getBaseGeo = (shape, v) => {
    const key = `${shape}:${v}`;
    if (baseGeoCache.has(key)) return baseGeoCache.get(key);
    const seed = 3100 * (shapeOrder.indexOf(shape) + 1) + v * 7919 + 41;
    const data = generateCozyTreeVariant(shape, seed);
    const rec = {
      pos: new THREE.BufferAttribute(data.positions, 3),
      norm: new THREE.BufferAttribute(data.normals, 3),
      crown: new THREE.BufferAttribute(data.crown, 3),
      lobe: new THREE.BufferAttribute(data.lobe, 3),
      meta: new THREE.BufferAttribute(data.meta, 3),
      index: new THREE.BufferAttribute(data.indices, 1),
      tris: data.tris,
    };
    baseGeoCache.set(key, rec);
    return rec;
  };

  const buckets = new Map();
  for (const t of trees) {
    const sp = t.species || 'huai';
    const cfg = COZY_SHAPE_MAP[sp] || COZY_SHAPE_MAP.huai;
    const vCount = cfg.variants || 1;
    const v = vCount > 1 ? (Math.floor(_hash2(t.x * 0.37, t.z * 0.37) * vCount) % vCount) : 0;
    const key = `${cfg.shape}|${v}`;
    if (!buckets.has(key)) buckets.set(key, { shape: cfg.shape, v, list: [] });
    buckets.get(key).list.push(t);
  }

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  let meshCount = 0;

  for (const b of buckets.values()) {
    const rec = getBaseGeo(b.shape, b.v);
    const geoNom = _SHAPE_BASE_NOMINAL[b.shape] || COZY_SPECIES_NOMINAL.huai;
    const n = b.list.length;
    const chunkGeo = new THREE.BufferGeometry();
    chunkGeo.setAttribute('position', rec.pos);
    chunkGeo.setAttribute('normal', rec.norm);
    chunkGeo.setAttribute('aCrown', rec.crown);
    chunkGeo.setAttribute('aLobeN', rec.lobe);
    chunkGeo.setAttribute('aMeta', rec.meta);
    chunkGeo.setIndex(rec.index);

    const palArr = new Float32Array(n * 2);
    const mesh = new THREE.InstancedMesh(chunkGeo, unifiedMat, n);

    b.list.forEach((t, i) => {
      const sp = t.species || 'huai';
      const cfg = COZY_SHAPE_MAP[sp] || COZY_SHAPE_MAP.huai;
      const nom = COZY_SPECIES_NOMINAL[sp] || COZY_SPECIES_NOMINAL.huai;
      palArr[i * 2 + 0] = cfg.palId;
      palArr[i * 2 + 1] = cfg.barkId;

      const r1 = _hash2(t.x + 3.1, t.z - 7.7);
      const r2 = _hash2(t.z + 5.3, t.x - 2.9);
      quat.setFromAxisAngle(yAxis, Number.isFinite(t.rotY) ? t.rotY : r1 * Math.PI * 2);

      const targetH = Number.isFinite(t.height) ? t.height : nom.height * (t.scale || 1.0);
      const targetR = Number.isFinite(t.crownR) ? t.crownR : nom.crownRadius * (t.scale || 1.0);
      const sx = targetR / Math.max(0.1, geoNom.crownRadius);
      const sy = targetH / Math.max(0.1, geoNom.height);
      scl.set(sx, sy, sx);
      pos.set(t.x, (t.base ?? 0) - 0.04, t.z);
      m4.compose(pos, quat, scl);
      mesh.setMatrixAt(i, m4);

      const [tr, tg, tb] = cfg.tint;
      const warm = (r2 - 0.5) * (sp === 'shrub' ? 0.048 : 0.065);
      const bright = (sp === 'shrub' ? 0.98 : 0.975) + r1 * (sp === 'shrub' ? 0.048 : 0.06);
      col.setRGB(tr * bright * (1.0 + warm), tg * bright * (1.0 + warm * 0.22), tb * bright * (1.0 - warm * 0.45));
      mesh.setColorAt(i, col);
    });

    chunkGeo.setAttribute('aPalette', new THREE.InstancedBufferAttribute(palArr, 2));
    chunkGeo.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.userData.campusGeneratedTree = true;
    mesh.name = `wc_${b.shape}_${b.v}`;
    group.add(mesh);
    meshCount++;
  }

  return {
    group,
    shared,
    setSunDir: (v) => { if (v) shared.uSunWorld.value.copy(v).normalize(); },
    setSeason: (s) => { shared.uSeasonAutumn.value = s === 'autumn' ? 1.0 : 0.0; },
    stats: { trees: trees.length, meshes: meshCount },
  };
}
