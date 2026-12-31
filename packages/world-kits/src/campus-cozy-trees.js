import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from './campus-foliage-3to2.js';
import { PIXEL_SHADING_UNIFORMS } from '../../art-engine/src/pixel-shading.js';
import { CAMPUS_HEDGE_MAT, ULTRA_TREE_LOOK, getUltraCartoonLeafTileTexture, getAcnhLeafTexture, getAcnhSingleLeafAtlasTexture, getAcnhSingleLeafNormalTexture, getAcnhBoxwoodLeafTexture, getAcnhHedgeLeafAtlasTexture, getAcnhHedgeLeafNormalTexture } from './campus-materials.js';

/**
 * 北航学院� 3D 校园 · 统一清新水彩块面树木与灌木系统（严格守住既有《垂钓手记》雕塑多面体块面 + 三色手绘水彩画风，v2.0 固化定稿�  *
 * 定稿固化标准（7 大形状家族 × 1 套全校唯一水彩块面主材质 × 1:1 实物尺寸按需缩放 × 0 闪烁 0 悬空阴影）：
 * 1. 7 大定稿共享几何原型（均支持按实物照片或推算高度/冠幅在 campus-vegetation.js 中自由缩放）：
 * - broadleaf × 2（阔叶多面体乔木）：正十二/二十面体直线切面雕塑块面（flatMix=0.56）+ 同心两节紫棕直圆柱树干 + 低面树根块，覆盖国槐/银杏/法桐/白杨/元宝枫/海棠/垂柳；
 * - magnolia × 1（直立卵形常绿广玉兰）：饱满低裙直立多面体玉绿华盖（evergreen_jade 色盘）；
 * - cypress × 1（塔柏）与 cedar / cedar_tall 各 1（雪松 / 高干雪松）：6/7 棱外扩折面层叠雕塑松柏（kind=2.0 + pine_deep 色盘）；
 * - oil_pine × 2（平展伞冠油松 · 定稿）：5 片黄金角错层 7 棱外扩平伞雕塑松云 + 两节紫棕松干与 4 根零穿帮托枝，100% 同源 kind=2.0 松柏水彩着色与 64 列竖向针叶笔触（高度约 3.7–10.7m 按需缩放）；
 * - shrub × 1（雕塑球状灌木 · 定稿，仅 36 tris）：单颗底面五边形水平对齐的 12 面非对称大块面正十二面体（flatMix=0.90），着地宽平底座占最大球宽 ~72% 稳扎地下 yFloor=-0.18m，左右四周底部对称向内微收，中上部微倾非对称大块面，配平滑 nC+h 驱动大落差竖向锯齿帘幕与笔直竖向叶笔触（高度约 0.5–2.3m 按需缩放）。
 * 2. 材质与阴影红线（1 Shader 统管全校，0 额外 DrawCall）：
 * - 逐实�
`aPalette(palId, barkMode)` 驱动 5 组同源吉卜力水彩色盘�
 * - 全校植被严格 `receiveShadow = false`（零自阴影雪花闪烁）+ 主材质强制 **`shadowSide: THREE.DoubleSide`**（消除 Three.js 默认背面剔除叠加 normalBias 导致的底边阴影脱节/白缝，阴影 0mm 紧贴物品底边）。
*/

export const COZY_SPECIES_NOMINAL = {
  huai:       { height: 9.4,  crownRadius: 3.65, base: 0.31 },
  ginkgo:     { height: 9.8,  crownRadius: 3.55, base: 0.31 },
  sycamore:   { height: 9.8,  crownRadius: 3.55, base: 0.31 },
  poplar:     { height: 12.2, crownRadius: 2.48, base: 0.30 },
  willow:     { height: 8.8,  crownRadius: 3.95, base: 0.29 },
  cedar:      { height: 13.5, crownRadius: 4.10, base: 0.18 },
  cedar_tall: { height: 12.6, crownRadius: 2.15, base: 0.325 },
  oil_pine:   { height: 7.4,  crownRadius: 3.15, base: 0.34 },
  magnolia:   { height: 9.2,  crownRadius: 2.35, base: 0.24 },
  cypress:    { height: 9.5,  crownRadius: 1.65, base: 0.12 },
  haitang:    { height: 6.8,  crownRadius: 2.95, base: 0.30 },
  haitang_bloom: { height: 6.8, crownRadius: 2.95, base: 0.30 },
  maple:      { height: 8.2,  crownRadius: 3.45, base: 0.31 },
  slender:    { height: 9.4,  crownRadius: 3.65, base: 0.32 },
  shrub:      { height: 1.75, crownRadius: 1.40, base: 0.0 },
  shrub_blossom:  { height: 1.55, crownRadius: 1.35, base: 0.0 },
  shrub_gold:     { height: 1.55, crownRadius: 1.35, base: 0.0 },
  bamboo:         { height: 7.2,  crownRadius: 2.20, base: 0.15 },
  palm:           { height: 10.2, crownRadius: 3.10, base: 0.65 },
  cycad:          { height: 1.80, crownRadius: 1.70, base: 0.12 },
  weeping_willow: { height: 8.8,  crownRadius: 4.15, base: 0.28 },
};

// 默认优先展示春季（'spring'）；所有原变黄/变红的落叶乔木均完整保留后台标记与秋季色盘，后续切换季节可零成本一键切换
export const DEFAULT_CAMPUS_SEASON = 'spring';

// 11 个逻辑树种 → 3 大精简原画风形状家族 × 后台物候分类（落叶乔木 / 常绿针叶 / 常绿灌木）× 春/秋双季水彩色盘映射（仅 6 套共享几何 + 1 套共享材质）
// 说明：ginkgo(银杏) / sycamore(法桐) 后台标记为「落叶乔木」且保留 autumnPal='autumn_gold' (palId=1)，maple(元宝�  标记为「落叶乔木」且保留 autumnPal='autumn_coral' (palId=2)� // 春季默认 uSeasonAutumn=0.0 时均以清新嫩春绿渲染，既保持春天优先的统一度，又不丢失任何秋色乔木的后台标�
export const COZY_SHAPE_MAP = {
  huai:       { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.00, 1.00, 1.00] },
  poplar:     { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [0.98, 1.01, 1.03] },
  haitang:    { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.04, 1.03, 0.99] },
  haitang_bloom: { shape: 'broadleaf', variants: 4, foliageType: 'deciduous',       category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'blossom_pink',   autumnPal: 'blossom_pink',   pal: 'blossom_pink',   palId: 5, barkId: 0, tint: [1.00, 1.00, 1.00] },
  willow:     { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.05, 1.04, 0.96] },
  ginkgo:     { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'fresh_green',    autumnPal: 'autumn_gold',    pal: 'fresh_green',    palId: 1, barkId: 0, tint: [1.02, 1.02, 0.99] },
  maple:      { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: true,  autumnColor: 'coral',     springPal: 'fresh_green',    autumnPal: 'autumn_coral',   pal: 'fresh_green',    palId: 2, barkId: 0, tint: [0.98, 1.01, 1.01] },
  sycamore:   { shape: 'broadleaf',  variants: 4, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'fresh_green',    autumnPal: 'autumn_gold',    pal: 'fresh_green',    palId: 1, barkId: 0, tint: [1.01, 1.02, 0.99] },
  cypress:    { shape: 'cypress',    variants: 2, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [1.00, 1.00, 1.00] },
  cedar:      { shape: 'cedar',      variants: 2, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [0.96, 0.99, 1.04] },
  cedar_tall: { shape: 'cedar_tall', variants: 2, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [0.96, 0.99, 1.04] },
  oil_pine:   { shape: 'oil_pine',   variants: 2, foliageType: 'evergreen_conifer', category: '常绿针叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'pine_deep',      autumnPal: 'pine_deep',      pal: 'pine_deep',      palId: 4, barkId: 0, tint: [1.02, 1.03, 1.01] },
  magnolia:   { shape: 'magnolia',   variants: 2, foliageType: 'evergreen_conifer', category: '常绿阔叶', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'evergreen_jade', autumnPal: 'evergreen_jade', pal: 'evergreen_jade', palId: 3, barkId: 0, tint: [1.00, 1.03, 1.00] },
  slender:    { shape: 'slender',    variants: 2, foliageType: 'deciduous',         category: '落叶乔木', deciduous: true,  wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'green',     springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [1.01, 1.01, 0.99] },
  shrub:      { shape: 'shrub',      variants: 4, foliageType: 'evergreen_shrub',   category: '常绿灌木', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'evergreen_jade', autumnPal: 'evergreen_jade', pal: 'evergreen_jade', palId: 3, barkId: 0, tint: [1.00, 1.00, 1.00] },
  shrub_blossom:  { shape: 'shrub',          variants: 4, foliageType: 'evergreen_shrub',   category: '花境灌木', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'pink',      springPal: 'blossom_pink',   autumnPal: 'blossom_pink',   pal: 'blossom_pink',   palId: 5, barkId: 0, tint: [1.00, 1.00, 1.00] },
  shrub_gold:     { shape: 'shrub',          variants: 4, foliageType: 'evergreen_shrub',   category: '花境灌木', deciduous: false, wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'fresh_green',    autumnPal: 'autumn_gold',    pal: 'fresh_green',    palId: 1, barkId: 0, tint: [1.04, 1.02, 0.96] },
  bamboo:         { shape: 'bamboo',         variants: 3, foliageType: 'evergreen_broad',   category: '江南竹丛', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'fresh_green',    autumnPal: 'fresh_green',    pal: 'fresh_green',    palId: 0, barkId: 0, tint: [0.98, 1.04, 0.96] },
  palm:           { shape: 'palm',           variants: 2, foliageType: 'evergreen_broad',   category: '南方棕榈', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'evergreen_jade', autumnPal: 'evergreen_jade', pal: 'evergreen_jade', palId: 3, barkId: 0, tint: [1.02, 1.04, 0.98] },
  cycad:          { shape: 'cycad',          variants: 2, foliageType: 'evergreen_shrub',   category: '苏铁矮棕', deciduous: false, wasAutumnYellow: false, wasAutumnColored: false, autumnColor: 'evergreen', springPal: 'evergreen_jade', autumnPal: 'evergreen_jade', pal: 'evergreen_jade', palId: 3, barkId: 0, tint: [0.96, 1.02, 0.98] },
  weeping_willow: { shape: 'weeping_willow', variants: 5, foliageType: 'deciduous',         category: '滨水垂柳', deciduous: true,  wasAutumnYellow: true,  wasAutumnColored: true,  autumnColor: 'yellow',    springPal: 'willow_tender',  autumnPal: 'autumn_gold',    pal: 'willow_tender',  palId: 6, barkId: 0, tint: [1.00, 1.00, 1.00] },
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

// 统一圆润半球树根装饰块（保留既有 2 节圆柱树干不变，以饱满平滑低面半球替代旧版零碎尖小根疙瘩，4 套离散方位×大小变化预设，与主干 100% 同色暖木着色）
function addHemisphereRootMound(b, cx, cz, rx, ry, rz, yaw, yBase, yBot, lobeId) {
  const segs = 10;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // 4 层平滑半球纬圈：底裙埋地 yBot → 赤道贴地 yBase → 中拱 38° → 上拱 70° → 圆顶极点
  const rings = [
    { r: 1.00, y: yBot,               ny: 0.14, nr: 0.99, ch: 0.02 },
    { r: 1.00, y: yBase,              ny: 0.24, nr: 0.97, ch: 0.20 },
    { r: 0.80, y: yBase + ry * 0.62,  ny: 0.60, nr: 0.80, ch: 0.58 },
    { r: 0.38, y: yBase + ry * 0.92,  ny: 0.90, nr: 0.43, ch: 0.88 },
  ];
  const baseIdx = b.pos.length / 3;
  const cols = segs + 1;
  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a);
      // 局部椭圆（沿径向略伸展 1.16×）旋转至 yaw 方位
      const lx = sa * rx * rg.r;
      const lz = ca * rz * rg.r;
      const wx = cx + lx * cy + lz * sy;
      const wz = cz - lx * sy + lz * cy;
      // 对应平滑法线
      const lnx = sa * rg.nr;
      const lnz = ca * rg.nr;
      let nx = lnx * cy + lnz * sy;
      let ny = rg.ny;
      let nz = -lnx * sy + lnz * cy;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      pushVert(b, wx, rg.y, wz, nx, ny, nz, nx, ny, nz, nx, ny, nz, 0.5, rg.ch, lobeId);
    }
  }
  const topId = pushVert(b, cx, yBase + ry, cz, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0.5, 1.0, lobeId);

  for (let ri = 0; ri < rings.length - 1; ri++) {
    const r0 = baseIdx + ri * cols;
    const r1 = baseIdx + (ri + 1) * cols;
    for (let i = 0; i < segs; i++) {
      b.idx.push(r0 + i, r0 + i + 1, r1 + i);
      b.idx.push(r0 + i + 1, r1 + i + 1, r1 + i);
    }
  }
  const topRing = baseIdx + (rings.length - 1) * cols;
  for (let i = 0; i < segs; i++) {
    b.idx.push(topRing + i, topRing + i + 1, topId);
  }
}

// 4 套离散变化半球树根组合（[方位角°, 中心距/rLower, 径向半长/rLower, 切向半宽/rLower, 球高/rLower]）：
// 饱满圆润主半球紧抱圆柱底部 + 大小错落/略微外移的离散小球，同时严格守住 rOuter <= 1.62*rLower 适配全部方石树池
const ROOT_HEMI_PRESETS = [
  // 0 · 4 颗大小错落（双大主球 + 1 中球 + 1 略外探离散小球）
  [
    [  0, 0.92, 0.66, 0.56, 0.68],
    [ 68, 0.88, 0.45, 0.41, 0.46],
    [176, 0.94, 0.62, 0.53, 0.62],
    [282, 1.12, 0.42, 0.38, 0.40],
  ],
  // 1 · 3 颗疏朗饱满大圆球（非等距 106°/132°/122°，简洁治愈）
  [
    [  0, 0.92, 0.68, 0.58, 0.70],
    [106, 0.92, 0.54, 0.48, 0.56],
    [238, 1.00, 0.48, 0.43, 0.48],
  ],
  // 2 · 5 颗饱满错落圆球（紧贴示例图丰润可爱围脚，大小高低各异）
  [
    [  0, 0.91, 0.64, 0.54, 0.66],
    [ 62, 0.90, 0.44, 0.39, 0.44],
    [134, 0.94, 0.66, 0.56, 0.68],
    [214, 1.10, 0.42, 0.37, 0.40],
    [292, 0.92, 0.54, 0.47, 0.54],
  ],
  // 3 · 双簇 4 颗 + 1 颗空隙外探离散小球（疏密节奏最明显）
  [
    [  0, 0.92, 0.64, 0.54, 0.66],
    [ 56, 0.89, 0.46, 0.41, 0.48],
    [186, 0.93, 0.60, 0.51, 0.60],
    [248, 0.88, 0.45, 0.40, 0.46],
    [122, 1.16, 0.37, 0.34, 0.35],
  ],
];

function addHemisphereRootBase(b, rLower, rng, opts = {}) {
  const nPresets = ROOT_HEMI_PRESETS.length;
  const pIdx = ((opts.preset ?? Math.floor(rng() * nPresets)) % nPresets + nPresets) % nPresets;
  const items = ROOT_HEMI_PRESETS[pIdx];
  const reachScale = opts.reachScale ?? 1.0;
  const sizeScale = opts.sizeScale ?? 1.0;
  // campus-vegetation.js 落位下沉 -0.04m，将半球赤道抬至 yBase=+0.03m（底裙深扎 yBot=-0.10m），保证圆润完整半球清晰贴地不埋土！
  const yBase = opts.yBase ?? 0.03;
  const yBot = opts.yBot ?? -0.10;
  const minH = opts.minHeight ?? (rLower < 0.36 ? 0.21 : 0.0);
  const rot0 = rng() * Math.PI * 2;
  const deg = Math.PI / 180;

  let lobeId = 3;
  for (const [angDeg, distMul, rRadMul, rTanMul, hMul] of items) {
    const a = rot0 + (angDeg + (rng() - 0.5) * 14) * deg;
    const sc = (0.90 + rng() * 0.20) * sizeScale;
    const dist = rLower * distMul * (0.94 + rng() * 0.12) * reachScale;
    const rz = rLower * rRadMul * sc;
    const rx = rLower * rTanMul * sc;
    const ry = Math.max(minH * (hMul / 0.56), rLower * hMul * sc);
    // addHemisphereRootMound 局部 +Z 轴朝向 (sin(yaw), cos(yaw))，故令 yaw = Math.atan2(cos(a), sin(a)) 使径向长轴对准 a
    const dirX = Math.cos(a), dirZ = Math.sin(a);
    const yaw = Math.atan2(dirX, dirZ);
    addHemisphereRootMound(b, dirX * dist, dirZ * dist, rx, ry, rz, yaw, yBase, yBot, lobeId++);
  }
}

function buildTwoTierTrunk(b, trunkH, rBase, rng, trunkTopY, rootOpts = null) {
  const rLower = rBase * 1.10;
  const rUpper = rLower * 0.68;
  const splitY = trunkH * (0.58 + rng() * 0.05);
  const topY = Math.max(trunkH + 1.0, trunkTopY ?? (trunkH + 2.2));
  addTrunkCylinder(b, 0, -0.10, 0, 0, splitY, 0, rLower, rLower * 0.96, 8, 1);
  addHorizontalCap(b, splitY, rLower * 0.96, rUpper * 0.95, 8, 1);
  addTrunkCylinder(b, 0, splitY - 0.02, 0, 0, topY, 0, rUpper, rUpper * 0.92, 8, 2);

  addHemisphereRootBase(b, rLower, rng, rootOpts || {});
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
      kind: opts.kind,
      flatMix: opts.flatMix ?? 0.56,
      useIco: s.useIco,
      yFloor: opts.yFloor,
    });
  }
}

// =========================================================================
// 3. 既有《垂钓手记� /7 棱折面层叠雕塑松柏（保留硬朗雕塑折面块感� // =========================================================================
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

// 3b. 东方平展伞云【油松】专属雕塑松云层（严格继承雪松同源 7 棱外扩利落松檐基因：零蘑菇/南瓜腹、零尖塔圣诞树、零碎肉丸！
//     底部平阔外扩为锐利松针檐边 + 43° 折面松裙（全幅呈现 64 列手绘竖向针叶笔触）+ 17° 宽平微穹暖阳伞顶 + 封闭深松暗底）
function addOilPineUmbrellaPad(b, cx, cz, yBot, padH, padR, sides, crownHMin, crownHMax, lobeId, rotOff, rng, opts = {}) {
  const invSpan = 1 / Math.max(0.2, crownHMax - crownHMin);
  const jitterAmp = opts.jitterAmp ?? 0.08;
  const rxScale = opts.rxScale ?? 1.06;
  const rzScale = opts.rzScale ?? 0.94;
  const tiltX = opts.tiltX ?? 0;
  const tiltZ = opts.tiltZ ?? 0;
  const shoulderT = opts.shoulderT ?? 0.58;
  const shoulderR = opts.shoulderR ?? 0.68;
  const rJitter = [];
  for (let s = 0; s < sides; s++) {
    const wave = Math.sin(s * 2.0 + lobeId * 1.7) * (jitterAmp * 0.45);
    rJitter.push(1.0 + wave + (rng() - 0.5) * jitterAmp);
  }

  // 3 圈利落平伞松云剖面（底檐最宽外飘、中裙 ~43° 承光显针叶笔触、顶冠 ~17° 宽平缓穹沐暖阳）：
  const rings = [
    { t: 0.00,      r: padR * 1.00 },
    { t: shoulderT, r: padR * shoulderR },
    { t: 1.00,      r: 0.00 },
  ];

  const ringPt = (s, ring) => {
    const a = rotOff + (s / sides) * Math.PI * 2;
    const rad = ring.r * (ring.r < 0.02 ? 1.0 : rJitter[s]);
    const lx = Math.cos(a) * rad * rxScale;
    const lz = Math.sin(a) * rad * rzScale;
    const y = yBot + padH * ring.t + lx * tiltX + lz * tiltZ;
    return [cx + lx, y, cz + lz];
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const R0 = rings[r], R1 = rings[r + 1];
    const segApex = r === rings.length - 2;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      const p00 = ringPt(s, R0), p10 = ringPt(sNext, R0);
      const p01 = ringPt(s, R1), p11 = ringPt(sNext, R1);

      const ex1 = p10[0] - p00[0], ey1 = p10[1] - p00[1], ez1 = p10[2] - p00[2];
      const ex2 = p01[0] - p00[0], ey2 = p01[1] - p00[1], ez2 = p01[2] - p00[2];
      let fnx = ey1 * ez2 - ez1 * ey2;
      let fny = ez1 * ex2 - ex1 * ez2;
      let fnz = ex1 * ey2 - ey1 * ex2;
      const mx = (p00[0] + p10[0] + p01[0] + p11[0]) * 0.25 - cx;
      const my = (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25 - (yBot + padH * 0.28);
      const mz = (p00[2] + p10[2] + p01[2] + p11[2]) * 0.25 - cz;
      if (fnx * mx + fny * my + fnz * mz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fnl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fnl; fny /= fnl; fnz /= fnl;

      const emit = (p, tVal) => {
        const ch = THREE.MathUtils.clamp((p[1] - crownHMin) * invSpan, 0, 1);
        return pushVert(b, p[0], p[1], p[2], fnx, fny, fnz, tVal, 1.0, 1.0, fnx, fny, fnz, 2.0, ch, lobeId);
      };

      const i00 = emit(p00, R0.t), i10 = emit(p10, R0.t), i01 = emit(p01, R1.t);
      const crx = (p10[1] - p00[1]) * (p01[2] - p00[2]) - (p10[2] - p00[2]) * (p01[1] - p00[1]);
      const cry = (p10[2] - p00[2]) * (p01[0] - p00[0]) - (p10[0] - p00[0]) * (p01[2] - p00[2]);
      const crz = (p10[0] - p00[0]) * (p01[1] - p00[1]) - (p10[1] - p00[1]) * (p01[0] - p00[0]);
      const ccw = crx * fnx + cry * fny + crz * fnz >= 0;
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

  // 封闭平直深松暗底（仰视利落如雪松檐底、零漏缝零南瓜腹！）
  const cIdx = pushVert(b, cx, yBot + 0.02, cz, 0, -1, 0, 0.0, 0.0, 1.0, 0, -1, 0, 2.0, THREE.MathUtils.clamp((yBot - crownHMin) * invSpan, 0, 1), lobeId);
  const rim = [];
  for (let s = 0; s < sides; s++) {
    const p = ringPt(s, rings[0]);
    rim.push(pushVert(b, p[0], p[1], p[2], 0, -1, 0, 0.0, 0.0, 1.0, 0, -1, 0, 2.0, THREE.MathUtils.clamp((yBot - crownHMin) * invSpan, 0, 1), lobeId));
  }
  for (let s = 0; s < sides; s++) {
    b.idx.push(cIdx, rim[s], rim[(s + 1) % sides]);
  }
}

// 3c. 水彩像素风【垂柳】v4.5 专属原语（柔顺曲干古柳皮 × 流云拱顶阔笔水彩垂幔，100% 同源全校水彩语言，0 新增 DrawCall 0 闪烁）：
//     - addWillowCurvedLimb：无扭转 10 棱柔顺雕塑曲干与自然外张根基 + 柔弧拱枝领口（flatMix=0.04 彻底清零竖向硬棱折缝！）
//     - addWillowWatercolorDrape：6 棱柔滑弯月「阔笔水彩垂幔」（宽肩自然叠合 + flatMix=0.08 温润水彩体积，告别折纸斜折！）
//     - addWillowPixelBar：柔和外缘拂风细柳丝（紧贴外幕点缀灵动垂梢，零悬空散条！）
function addWillowCurvedLimb(b, rawPts, rawRadii, sides = 10, lobeStart = 1, opts = {}) {
  if (!rawPts || rawPts.length < 2) return;
  const subdiv = opts.subdiv ?? 3;
  const chStart = opts.chStart ?? 0.0;
  const chEnd = opts.chEnd ?? 1.0;
  const kindVal = opts.kind ?? 0.14;
  const flatMix = opts.flatMix ?? 0.04;
  const baseFlute = opts.baseFlute ?? 0.0;
  const flutePhase = opts.flutePhase ?? 0.4;

  // Catmull-Rom 加密平滑脊线与半径（全程无扭转平行传输标架，彻底杜绝折纸斜缝与分段台阶！）
  const ctrlPts = [];
  const radii = [];
  const chVals = [];
  const fracs = [];
  const nRaw = rawPts.length;
  for (let seg = 0; seg < nRaw - 1; seg++) {
    const p0 = rawPts[Math.max(0, seg - 1)];
    const p1 = rawPts[seg];
    const p2 = rawPts[seg + 1];
    const p3 = rawPts[Math.min(nRaw - 1, seg + 2)];
    const r0 = rawRadii[Math.max(0, seg - 1)];
    const r1 = rawRadii[seg];
    const r2 = rawRadii[seg + 1];
    const r3 = rawRadii[Math.min(nRaw - 1, seg + 2)];
    const steps = (seg === nRaw - 2) ? subdiv : subdiv - 1;
    for (let k = 0; k <= steps; k++) {
      const t = k / subdiv;
      const t2 = t * t, t3 = t2 * t;
      const px = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const py = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      const pz = 0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3);
      const rr = Math.max(0.025, 0.5 * ((2 * r1) + (-r0 + r2) * t + (2 * r0 - 5 * r1 + 4 * r2 - r3) * t2 + (-r0 + 3 * r1 - 3 * r2 + r3) * t3));
      const frac = (seg + t) / (nRaw - 1);
      ctrlPts.push([px, py, pz]);
      radii.push(rr);
      chVals.push(chStart + (chEnd - chStart) * frac);
      fracs.push(frac);
    }
  }

  const nPts = ctrlPts.length;
  const tangents = [];
  for (let i = 0; i < nPts; i++) {
    const pPrev = ctrlPts[Math.max(0, i - 1)];
    const pNext = ctrlPts[Math.min(nPts - 1, i + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tangents.push([tx / tl, ty / tl, tz / tl]);
  }
  const t0 = tangents[0];
  let refX = Math.abs(t0[1]) < 0.92 ? 0 : 1, refY = Math.abs(t0[1]) < 0.92 ? 1 : 0, refZ = 0;
  let ux = t0[1] * refZ - t0[2] * refY;
  let uy = t0[2] * refX - t0[0] * refZ;
  let uz = t0[0] * refY - t0[1] * refX;
  const ul0 = Math.hypot(ux, uy, uz) || 1;
  ux /= ul0; uy /= ul0; uz /= ul0;

  const rings = [];
  for (let i = 0; i < nPts; i++) {
    const t = tangents[i];
    const dotUT = ux * t[0] + uy * t[1] + uz * t[2];
    ux -= t[0] * dotUT; uy -= t[1] * dotUT; uz -= t[2] * dotUT;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const vx = t[1] * uz - t[2] * uy;
    const vy = t[2] * ux - t[0] * uz;
    const vz = t[0] * uy - t[1] * ux;

    const p = ctrlPts[i];
    const r = radii[i];
    const baseT = Math.max(0, 1.0 - fracs[i] / 0.28);
    const fluteAmp = baseFlute * baseT * baseT;
    const ring = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = ux * ca + vx * sa;
      const ny = uy * ca + vy * sa;
      const nz = uz * ca + vz * sa;
      // 仅贴地 28% 处柔顺外张 4 股树根微楞，主干与分枝零折纸起皱！
      const rEff = r * (1.0 + fluteAmp * Math.cos(a * 4.0 + flutePhase));
      ring.push([p[0] + nx * rEff, p[1] + ny * rEff, p[2] + nz * rEff, nx, ny, nz]);
    }
    rings.push(ring);
  }

  for (let i = 0; i < nPts - 1; i++) {
    const rA = rings[i], rB = rings[i + 1];
    const chA = chVals[i], chB = chVals[i + 1];
    const lobeId = lobeStart + i;
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      const a0 = rA[s], a1 = rA[sn], b0 = rB[s], b1 = rB[sn];
      const ex1 = a1[0] - a0[0], ey1 = a1[1] - a0[1], ez1 = a1[2] - a0[2];
      const ex2 = b0[0] - a0[0], ey2 = b0[1] - a0[1], ez2 = b0[2] - a0[2];
      let fnx = ey1 * ez2 - ez1 * ey2, fny = ez1 * ex2 - ex1 * ez2, fnz = ex1 * ey2 - ey1 * ex2;
      const mx = a0[3] + a1[3] + b0[3] + b1[3], my = a0[4] + a1[4] + b0[4] + b1[4], mz = a0[5] + a1[5] + b0[5] + b1[5];
      const flip = (fnx * mx + fny * my + fnz * mz) < 0;
      if (flip) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fl; fny /= fl; fnz /= fl;
      const emitV = (v, chv) => {
        let lnx = v[3] * (1 - flatMix) + fnx * flatMix;
        let lny = v[4] * (1 - flatMix) + fny * flatMix;
        let lnz = v[5] * (1 - flatMix) + fnz * flatMix;
        const ll = Math.hypot(lnx, lny, lnz) || 1;
        lnx /= ll; lny /= ll; lnz /= ll;
        return pushVert(b, v[0], v[1], v[2], lnx, lny, lnz, v[3], v[4], v[5], lnx, lny, lnz, kindVal, chv, lobeId);
      };
      const i00 = emitV(a0, chA), i10 = emitV(a1, chA), i01 = emitV(b0, chB), i11 = emitV(b1, chB);
      if (!flip) b.idx.push(i00, i10, i01, i10, i11, i01);
      else b.idx.push(i00, i01, i10, i10, i01, i11);
    }
  }
  const lastPt = ctrlPts[nPts - 1];
  const lastT = tangents[nPts - 1];
  const lastRing = rings[nPts - 1];
  const lastCh = chVals[nPts - 1];
  const cIdx = pushVert(b, lastPt[0], lastPt[1], lastPt[2], lastT[0], lastT[1], lastT[2], lastT[0], lastT[1], lastT[2], lastT[0], lastT[1], lastT[2], kindVal, lastCh, lobeStart + nPts);
  const rimIdxs = lastRing.map((v) => pushVert(b, v[0], v[1], v[2], lastT[0], lastT[1], lastT[2], lastT[0], lastT[1], lastT[2], lastT[0], lastT[1], lastT[2], kindVal, lastCh, lobeStart + nPts));
  for (let s = 0; s < sides; s++) {
    const sn = (s + 1) % sides;
    const p0 = lastRing[s], p1 = lastRing[sn];
    const ex1 = p0[0] - lastPt[0], ey1 = p0[1] - lastPt[1], ez1 = p0[2] - lastPt[2];
    const ex2 = p1[0] - lastPt[0], ey2 = p1[1] - lastPt[1], ez2 = p1[2] - lastPt[2];
    const crx = ey1 * ez2 - ez1 * ey2, cry = ez1 * ex2 - ex1 * ez2, crz = ex1 * ey2 - ey1 * ex2;
    if (crx * lastT[0] + cry * lastT[1] + crz * lastT[2] >= 0) b.idx.push(cIdx, rimIdxs[s], rimIdxs[sn]);
    else b.idx.push(cIdx, rimIdxs[sn], rimIdxs[s]);
  }
}

function addWillowWatercolorDrape(b, rootPt, dirAng, {
  archOut = 1.05,
  archUp = 0.55,
  dropH = 3.2,
  windX = 0.36,
  windZ = 0.12,
  sideDrift = 0.14,
  halfW = 0.34,
  halfT = 0.17,
  kind = 1.13,
  flatMix = 0.08,
}, crownCenter, crownHMin, crownHMax, lobeId) {
  const invSpan = 1 / Math.max(0.2, crownHMax - crownHMin);
  const ux0 = Math.cos(dirAng), uz0 = Math.sin(dirAng);
  const px0 = -uz0, pz0 = ux0;

  // 7 站柔美喷泉拱瀑曲线：宽肩自然叠合形成连续流云拱顶 → 中段温润垂幕 → 水彩阔笔柔顺收梢
  const centers = [
    [rootPt[0] - ux0 * archOut * 0.18, Math.max(crownHMin, rootPt[1] + archUp * 0.24), rootPt[2] - uz0 * archOut * 0.18],
    [rootPt[0] + ux0 * archOut * 0.26, Math.max(crownHMin, rootPt[1] + archUp * 1.02), rootPt[2] + uz0 * archOut * 0.26],
    [rootPt[0] + ux0 * archOut * 0.68 + windX * 0.06, Math.max(crownHMin, rootPt[1] + archUp * 0.62 - dropH * 0.06), rootPt[2] + uz0 * archOut * 0.68 + windZ * 0.06],
    [rootPt[0] + ux0 * archOut * 0.96 + windX * 0.20 + px0 * sideDrift * 0.24, Math.max(crownHMin, rootPt[1] - dropH * 0.30), rootPt[2] + uz0 * archOut * 0.96 + windZ * 0.20 + pz0 * sideDrift * 0.24],
    [rootPt[0] + ux0 * archOut * 1.03 + windX * 0.46 + px0 * sideDrift * 0.54, Math.max(crownHMin, rootPt[1] - dropH * 0.58), rootPt[2] + uz0 * archOut * 1.03 + windZ * 0.46 + pz0 * sideDrift * 0.54],
    [rootPt[0] + ux0 * archOut * 1.06 + windX * 0.78 + px0 * sideDrift * 0.82, Math.max(crownHMin, rootPt[1] - dropH * 0.83), rootPt[2] + uz0 * archOut * 1.06 + windZ * 0.78 + pz0 * sideDrift * 0.82],
    [rootPt[0] + ux0 * archOut * 1.07 + windX * 1.02 + px0 * sideDrift * 1.00, Math.max(crownHMin, rootPt[1] - dropH), rootPt[2] + uz0 * archOut * 1.07 + windZ * 1.02 + pz0 * sideDrift * 1.00],
  ];
  const wProf = [0.78, 1.24, 1.22, 0.98, 0.74, 0.48, 0.24];
  const tProf = [0.68, 1.02, 0.96, 0.80, 0.60, 0.40, 0.20];

  const tangents = [];
  for (let s = 0; s < centers.length; s++) {
    const pPrev = centers[Math.max(0, s - 1)];
    const pNext = centers[Math.min(centers.length - 1, s + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tangents.push([tx / tl, ty / tl, tz / tl]);
  }

  let ax = px0, ay = 0, az = pz0;
  const rings = [];
  // 6 棱柔和弯月叶簇截面：外脊饱满受光、两侧柔翼过渡、内腹轻收含青蓝阴影（零生硬方棒！）
  const prof6 = [
    [ 0.00,  1.00],
    [ 0.86,  0.34],
    [ 0.74, -0.52],
    [ 0.00, -0.88],
    [-0.74, -0.52],
    [-0.86,  0.34],
  ];
  for (let s = 0; s < centers.length; s++) {
    const T = tangents[s];
    const dot = ax * T[0] + ay * T[1] + az * T[2];
    ax -= T[0] * dot; ay -= T[1] * dot; az -= T[2] * dot;
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    // 确保 bx/by/bz 始终朝向树冠外上方（拱顶向上、垂面朝外）
    let bx = T[1] * az - T[2] * ay;
    let by = T[2] * ax - T[0] * az;
    let bz = T[0] * ay - T[1] * ax;
    const outRefX = ux0 * 0.75, outRefY = s <= 2 ? 0.85 : 0.15, outRefZ = uz0 * 0.75;
    if (bx * outRefX + by * outRefY + bz * outRefZ < 0) { bx = -bx; by = -by; bz = -bz; }

    const c = centers[s];
    const hw = halfW * wProf[s];
    const ht = halfT * tProf[s];
    const ring = [];
    for (let k = 0; k < 6; k++) {
      const u = prof6[k][0] * hw;
      const v = prof6[k][1] * ht;
      ring.push([c[0] + ax * u + bx * v, c[1] + ay * u + by * v, c[2] + az * u + bz * v]);
    }
    rings.push(ring);
  }

  const emitFaceVert = (p, ctr, fnx, fny, fnz) => {
    let snx = p[0] - ctr[0], sny = p[1] - ctr[1], snz = p[2] - ctr[2];
    const snl = Math.hypot(snx, sny, snz) || 1;
    snx /= snl; sny /= snl; snz /= snl;
    let lnx = snx * (1 - flatMix) + fnx * flatMix;
    let lny = sny * (1 - flatMix) + fny * flatMix;
    let lnz = snz * (1 - flatMix) + fnz * flatMix;
    const lnl = Math.hypot(lnx, lny, lnz) || 1;
    lnx /= lnl; lny /= lnl; lnz /= lnl;

    let cnx = p[0] - crownCenter[0];
    let cny = (p[1] - crownCenter[1]) * 0.78 + 0.34;
    let cnz = p[2] - crownCenter[2];
    const cnl = Math.hypot(cnx, cny, cnz) || 1;
    cnx /= cnl; cny /= cnl; cnz /= cnl;

    const ch = THREE.MathUtils.clamp((p[1] - crownHMin) * invSpan, 0, 1);
    return pushVert(b, p[0], p[1], p[2], lnx, lny, lnz, cnx, cny, cnz, lnx, lny, lnz, kind, ch, lobeId);
  };

  for (let s = 0; s < rings.length - 1; s++) {
    const rA = rings[s], rB = rings[s + 1];
    const cA = centers[s], cB = centers[s + 1];
    for (let k = 0; k < 6; k++) {
      const kn = (k + 1) % 6;
      const p00 = rA[k], p10 = rA[kn], p01 = rB[k], p11 = rB[kn];
      const ex1 = p10[0] - p00[0], ey1 = p10[1] - p00[1], ez1 = p10[2] - p00[2];
      const ex2 = p01[0] - p00[0], ey2 = p01[1] - p00[1], ez2 = p01[2] - p00[2];
      let fnx = ey1 * ez2 - ez1 * ey2, fny = ez1 * ex2 - ex1 * ez2, fnz = ex1 * ey2 - ey1 * ex2;
      const mx = (p00[0] + p10[0] + p01[0] + p11[0]) * 0.25 - (cA[0] + cB[0]) * 0.5;
      const my = (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25 - (cA[1] + cB[1]) * 0.5;
      const mz = (p00[2] + p10[2] + p01[2] + p11[2]) * 0.25 - (cA[2] + cB[2]) * 0.5;
      if (fnx * mx + fny * my + fnz * mz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fnl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fnl; fny /= fnl; fnz /= fnl;
      const i00 = emitFaceVert(p00, cA, fnx, fny, fnz);
      const i10 = emitFaceVert(p10, cA, fnx, fny, fnz);
      const i01 = emitFaceVert(p01, cB, fnx, fny, fnz);
      const i11 = emitFaceVert(p11, cB, fnx, fny, fnz);
      const crx = ey1 * ez2 - ez1 * ey2, cry = ez1 * ex2 - ex1 * ez2, crz = ex1 * ey2 - ey1 * ex2;
      if (crx * fnx + cry * fny + crz * fnz >= 0) b.idx.push(i00, i10, i01, i10, i11, i01);
      else b.idx.push(i00, i01, i10, i10, i01, i11);
    }
  }
  const emitCap6 = (ring, ctr, outDir) => {
    const cIdx = emitFaceVert(ctr, ctr, outDir[0], outDir[1], outDir[2]);
    const rIdxs = ring.map((p) => emitFaceVert(p, ctr, outDir[0], outDir[1], outDir[2]));
    for (let k = 0; k < 6; k++) {
      const kn = (k + 1) % 6;
      const ex1 = ring[k][0] - ctr[0], ey1 = ring[k][1] - ctr[1], ez1 = ring[k][2] - ctr[2];
      const ex2 = ring[kn][0] - ctr[0], ey2 = ring[kn][1] - ctr[1], ez2 = ring[kn][2] - ctr[2];
      const crx = ey1 * ez2 - ez1 * ey2, cry = ez1 * ex2 - ex1 * ez2, crz = ex1 * ey2 - ey1 * ex2;
      if (crx * outDir[0] + cry * outDir[1] + crz * outDir[2] >= 0) b.idx.push(cIdx, rIdxs[k], rIdxs[kn]);
      else b.idx.push(cIdx, rIdxs[kn], rIdxs[k]);
    }
  };
  emitCap6(rings[0], centers[0], [-tangents[0][0], -tangents[0][1], -tangents[0][2]]);
  emitCap6(rings[rings.length - 1], centers[centers.length - 1], tangents[tangents.length - 1]);
}

function addWillowPixelBar(b, rootPt, dirAng, {
  archOut = 0.85,
  archUp = 0.28,
  dropH = 3.4,
  windX = 0.42,
  windZ = 0.14,
  sideDrift = 0.14,
  halfS = 0.115,
  kind = 1.12,
  flatMix = 0.42,
}, crownCenter, crownHMin, crownHMax, lobeId) {
  const invSpan = 1 / Math.max(0.2, crownHMax - crownHMin);
  const ux0 = Math.cos(dirAng), uz0 = Math.sin(dirAng);
  const px0 = -uz0, pz0 = ux0;

  // 7 站轻盈拂风外缘柳丝：柔和外扬收细，点缀阔笔水彩垂幔外轮廓的灵动飘逸感！
  const centers = [
    [rootPt[0], rootPt[1], rootPt[2]],
    [rootPt[0] + ux0 * archOut * 0.30, Math.max(crownHMin, rootPt[1] + archUp * 0.88), rootPt[2] + uz0 * archOut * 0.30],
    [rootPt[0] + ux0 * archOut * 0.68 + windX * 0.06, Math.max(crownHMin, rootPt[1] + archUp * 0.68 - dropH * 0.05), rootPt[2] + uz0 * archOut * 0.68 + windZ * 0.06],
    [rootPt[0] + ux0 * archOut * 0.94 + windX * 0.18 + px0 * sideDrift * 0.24, Math.max(crownHMin, rootPt[1] - dropH * 0.26), rootPt[2] + uz0 * archOut * 0.94 + windZ * 0.18 + pz0 * sideDrift * 0.24],
    [rootPt[0] + ux0 * archOut * 1.00 + windX * 0.44 + px0 * sideDrift * 0.56, Math.max(crownHMin, rootPt[1] - dropH * 0.54), rootPt[2] + uz0 * archOut * 1.00 + windZ * 0.44 + pz0 * sideDrift * 0.56],
    [rootPt[0] + ux0 * archOut * 1.03 + windX * 0.76 + px0 * sideDrift * 0.84, Math.max(crownHMin, rootPt[1] - dropH * 0.80), rootPt[2] + uz0 * archOut * 1.03 + windZ * 0.76 + pz0 * sideDrift * 0.84],
    [rootPt[0] + ux0 * archOut * 1.05 + windX * 1.05 + px0 * sideDrift * 1.05, Math.max(crownHMin, rootPt[1] - dropH), rootPt[2] + uz0 * archOut * 1.05 + windZ * 1.05 + pz0 * sideDrift * 1.05],
  ];
  const widthProfile = [0.76, 1.04, 0.96, 0.82, 0.64, 0.46, 0.30];

  const segDirs = [];
  for (let s = 0; s < centers.length - 1; s++) {
    const dx = centers[s + 1][0] - centers[s][0];
    const dy = centers[s + 1][1] - centers[s][1];
    const dz = centers[s + 1][2] - centers[s][2];
    const l = Math.hypot(dx, dy, dz) || 1;
    segDirs.push([dx / l, dy / l, dz / l]);
  }
  const tangents = [];
  const miterScales = [];
  for (let s = 0; s < centers.length; s++) {
    if (s === 0) {
      tangents.push(segDirs[0]);
      miterScales.push(1.0);
    } else if (s === centers.length - 1) {
      tangents.push(segDirs[segDirs.length - 1]);
      miterScales.push(1.0);
    } else {
      const d0 = segDirs[s - 1], d1 = segDirs[s];
      let tx = d0[0] + d1[0], ty = d0[1] + d1[1], tz = d0[2] + d1[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      tangents.push([tx, ty, tz]);
      const cosHalf = Math.max(0.88, tx * d1[0] + ty * d1[1] + tz * d1[2]);
      miterScales.push(1.0 / cosHalf);
    }
  }

  let ax = px0, ay = 0, az = pz0;
  const rings = [];
  for (let s = 0; s < centers.length; s++) {
    const T = tangents[s];
    const dot = ax * T[0] + ay * T[1] + az * T[2];
    ax -= T[0] * dot; ay -= T[1] * dot; az -= T[2] * dot;
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    const bx = T[1] * az - T[2] * ay;
    const by = T[2] * ax - T[0] * az;
    const bz = T[0] * ay - T[1] * ax;

    const c = centers[s];
    const wScale = widthProfile[s];
    const hw = halfS * wScale * 1.06;
    const ht = halfS * wScale * 0.90 * miterScales[s];
    rings.push([
      [c[0] + ax * hw + bx * ht, c[1] + ay * hw + by * ht, c[2] + az * hw + bz * ht],
      [c[0] - ax * hw + bx * ht, c[1] - ay * hw + by * ht, c[2] - az * hw + bz * ht],
      [c[0] - ax * hw - bx * ht, c[1] - ay * hw - by * ht, c[2] - az * hw - bz * ht],
      [c[0] + ax * hw - bx * ht, c[1] + ay * hw - by * ht, c[2] + az * hw - bz * ht],
    ]);
  }

  const emitFaceVert = (p, ctr, fnx, fny, fnz) => {
    let snx = p[0] - ctr[0], sny = p[1] - ctr[1], snz = p[2] - ctr[2];
    const snl = Math.hypot(snx, sny, snz) || 1;
    snx /= snl; sny /= snl; snz /= snl;
    let lnx = snx * (1 - flatMix) + fnx * flatMix;
    let lny = sny * (1 - flatMix) + fny * flatMix;
    let lnz = snz * (1 - flatMix) + fnz * flatMix;
    const lnl = Math.hypot(lnx, lny, lnz) || 1;
    lnx /= lnl; lny /= lnl; lnz /= lnl;

    let cnx = p[0] - crownCenter[0];
    let cny = (p[1] - crownCenter[1]) * 0.72 + 0.30;
    let cnz = p[2] - crownCenter[2];
    const cnl = Math.hypot(cnx, cny, cnz) || 1;
    cnx /= cnl; cny /= cnl; cnz /= cnl;

    const ch = THREE.MathUtils.clamp((p[1] - crownHMin) * invSpan, 0, 1);
    return pushVert(b, p[0], p[1], p[2], lnx, lny, lnz, cnx, cny, cnz, lnx, lny, lnz, kind, ch, lobeId);
  };

  const emitQuad = (p00, p10, p01, p11, cA, cB) => {
    const ex1 = p10[0] - p00[0], ey1 = p10[1] - p00[1], ez1 = p10[2] - p00[2];
    const ex2 = p01[0] - p00[0], ey2 = p01[1] - p00[1], ez2 = p01[2] - p00[2];
    let fnx = ey1 * ez2 - ez1 * ey2;
    let fny = ez1 * ex2 - ex1 * ez2;
    let fnz = ex1 * ey2 - ey1 * ex2;
    const mx = (p00[0] + p10[0] + p01[0] + p11[0]) * 0.25 - (cA[0] + cB[0]) * 0.5;
    const my = (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25 - (cA[1] + cB[1]) * 0.5;
    const mz = (p00[2] + p10[2] + p01[2] + p11[2]) * 0.25 - (cA[2] + cB[2]) * 0.5;
    if (fnx * mx + fny * my + fnz * mz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
    const fnl = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= fnl; fny /= fnl; fnz /= fnl;

    const i00 = emitFaceVert(p00, cA, fnx, fny, fnz);
    const i10 = emitFaceVert(p10, cA, fnx, fny, fnz);
    const i01 = emitFaceVert(p01, cB, fnx, fny, fnz);
    const i11 = emitFaceVert(p11, cB, fnx, fny, fnz);
    const crx = ey1 * ez2 - ez1 * ey2;
    const cry = ez1 * ex2 - ex1 * ez2;
    const crz = ex1 * ey2 - ey1 * ex2;
    if (crx * fnx + cry * fny + crz * fnz >= 0) {
      b.idx.push(i00, i10, i01, i10, i11, i01);
    } else {
      b.idx.push(i00, i01, i10, i10, i01, i11);
    }
  };

  for (let s = 0; s < rings.length - 1; s++) {
    const rA = rings[s], rB = rings[s + 1];
    const cA = centers[s], cB = centers[s + 1];
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      emitQuad(rA[k], rA[kn], rB[k], rB[kn], cA, cB);
    }
  }
  // 顶/底双端利落平切方头封盖（100% 像素积木体块收口！）
  const emitCap = (ring, ctr, outDir) => {
    const c0 = emitFaceVert(ring[0], ctr, outDir[0], outDir[1], outDir[2]);
    const c1 = emitFaceVert(ring[1], ctr, outDir[0], outDir[1], outDir[2]);
    const c2 = emitFaceVert(ring[2], ctr, outDir[0], outDir[1], outDir[2]);
    const c3 = emitFaceVert(ring[3], ctr, outDir[0], outDir[1], outDir[2]);
    const ex1 = ring[1][0] - ring[0][0], ey1 = ring[1][1] - ring[0][1], ez1 = ring[1][2] - ring[0][2];
    const ex2 = ring[2][0] - ring[0][0], ey2 = ring[2][1] - ring[0][1], ez2 = ring[2][2] - ring[0][2];
    const crx = ey1 * ez2 - ez1 * ey2, cry = ez1 * ex2 - ex1 * ez2, crz = ex1 * ey2 - ey1 * ex2;
    if (crx * outDir[0] + cry * outDir[1] + crz * outDir[2] >= 0) b.idx.push(c0, c1, c2, c0, c2, c3);
    else b.idx.push(c0, c2, c1, c0, c3, c2);
  };
  emitCap(rings[0], centers[0], [-tangents[0][0], -tangents[0][1], -tangents[0][2]]);
  emitCap(rings[rings.length - 1], centers[centers.length - 1], tangents[tangents.length - 1]);
}

// =========================================================================
// 4. 实拍大叶黄杨球比� · 4 套与乔木 100% 同源的「大小多瓣错落多面体」灌木原型（零尖刺零变形、单面大小自然错落、高低宽扁与枝干长短/粗细/造型各异！）� //    - 核心规律（完全对� broadleaf 乔木）：3�  颗不同半径（0.36..0.62）的正十二面体（五边形）+ 正二十面体（三角形）以不� 3D 倾角紧抱相交成圆润球� //    - 下方 4 套差异化简约深紫棕圆柱枝干（严格控短露干高� ~10%� 6% 杜绝“踩高跷”过长腿感，并拉开粗细与造型变化：纯� Y � / 低矮细双� / 细单� 显眼 Y � / 偏心� Y � 细萌蘖）
//    - 色彩 100% 保持已定稿老版清润松翠渐变 + 放射/竖向叶纹（kind = 1.30，绝不改色！� // =========================================================================
function addSculptedCozyShrub(b, R, H, rng, variantIdx = 0) {
  const v = ((variantIdx % 4) + 4) % 4;
  const yaw = rng() * Math.PI * 2;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const rotPt = (lx, ly, lz) => [lx * cyw + lz * syw, ly, -lx * syw + lz * cyw];
  const emitSeg = (p0, p1, r0, r1, lobeId) => {
    const a = rotPt(p0[0], p0[1], p0[2]);
    const c = rotPt(p1[0], p1[1], p1[2]);
    addTrunkCylinder(b, a[0], a[1], a[2], c[0], c[1], c[2], r0, r1, 6, lobeId);
  };

  // ① 下方 4 套差异化枝干（长短、粗细、单 Y 叉 / 双枝组合均明显区分，整体更纤巧克制、绝不显得腿长）
  if (v === 0) {
    // v0 · 纯单 Y 叉（只有一个利落 Y 叉，中细匀称，露干约 13%–14%）
    const r0 = Math.max(0.022, R * 0.024);
    const fk = [0.015 * R, H * 0.078, 0.008 * R];
    emitSeg([-0.012 * R, -0.14, 0.0],       fk,                               r0,        r0 * 0.86, 1);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],  [-0.17 * R, H * 0.36,  0.07 * R], r0 * 0.80, r0 * 0.48, 2);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],  [ 0.16 * R, H * 0.34, -0.06 * R], r0 * 0.74, r0 * 0.44, 3);
  } else if (v === 1) {
    // v1 · 低矮贴地超细双枝（露干最短 ~9%–11%，极细微 Y 叉 + 贴地斜副枝，呼应宽扁球冠）
    const rMain = Math.max(0.017, R * 0.019);
    const rSide = Math.max(0.014, R * 0.016);
    const fk = [-0.045 * R, H * 0.052, 0.018 * R];
    emitSeg([-0.050 * R, -0.14,  0.015 * R], fk,                               rMain,        rMain * 0.86, 1);
    emitSeg([fk[0], fk[1] - 0.010, fk[2]],   [-0.20 * R, H * 0.30,  0.08 * R], rMain * 0.78, rMain * 0.46, 2);
    emitSeg([fk[0], fk[1] - 0.010, fk[2]],   [ 0.05 * R, H * 0.28, -0.10 * R], rMain * 0.70, rMain * 0.42, 3);
    emitSeg([ 0.055 * R, -0.14, -0.025 * R], [ 0.21 * R, H * 0.29,  0.06 * R], rSide,        rSide * 0.50, 4);
  } else if (v === 2) {
    // v2 · 纤细斜单枝 + 清晰显眼 Y 叉（按用户红线比例：细挺有韵律，露干控短至 ~15%–16% 彻底告别过长高跷）
    const rSolo = Math.max(0.018, R * 0.020);
    const rFork = Math.max(0.020, R * 0.022);
    // 左细斜独枝
    emitSeg([-0.060 * R, -0.14,  0.010 * R], [-0.15 * R, H * 0.38,  0.05 * R], rSolo, rSolo * 0.56, 1);
    // 右细挺清晰 Y 叉（分叉点落在露干中段清晰可见，两臂一竖一斜展开入冠）
    const fk = [0.052 * R, H * 0.092, -0.015 * R];
    emitSeg([ 0.032 * R, -0.14, -0.020 * R], fk,                               rFork,        rFork * 0.86, 2);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],   [ 0.08 * R, H * 0.39, -0.07 * R], rFork * 0.78, rFork * 0.48, 3);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],   [ 0.22 * R, H * 0.33,  0.09 * R], rFork * 0.72, rFork * 0.44, 4);
  } else {
    // v3 · 偏心略粗老干斜 Y 叉 + 极细短侧萌枝（粗细反差鲜明，露干约 12%–13%）
    const rMain = Math.max(0.025, R * 0.027);
    const rTwig = Math.max(0.013, R * 0.015);
    const fk = [0.042 * R, H * 0.072, -0.012 * R];
    emitSeg([ 0.012 * R, -0.14, -0.018 * R], fk,                               rMain,        rMain * 0.84, 1);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],   [ 0.19 * R, H * 0.34, -0.09 * R], rMain * 0.76, rMain * 0.46, 2);
    emitSeg([fk[0], fk[1] - 0.012, fk[2]],   [-0.08 * R, H * 0.35,  0.11 * R], rMain * 0.72, rMain * 0.44, 3);
    emitSeg([-0.068 * R, -0.14,  0.030 * R], [-0.18 * R, H * 0.29,  0.09 * R], rTwig,        rTwig * 0.52, 4);
  }

  // ② 上方 4 套乔木同源多瓣球冠（[ox, oy, oz, rFac, yRat, zRat, useIco]）
  //    整体压低 baseY 收短露干，4 变体高低宽扁与下方枝干长短/粗细/造型精准呼应！
  const presets = [
    // v0: 经典图一饱满圆球（配纯单 Y 叉）
    {
      baseY: H * 0.49, crownMin: H * 0.13, crownMax: H * 0.92,
      blocks: [
        [ 0.08,  0.03,  0.04, 0.58, 0.94, 0.95, false],
        [-0.20, -0.02,  0.10, 0.48, 0.90, 0.98, true],
        [ 0.10, -0.05, -0.18, 0.42, 0.88, 0.92, false],
      ],
    },
    // v1: 低矮舒展宽扁球（配最短极细双枝）
    {
      baseY: H * 0.43, crownMin: H * 0.09, crownMax: H * 0.79,
      blocks: [
        [ 0.00,  0.02,  0.02, 0.62, 0.76, 0.96, true],
        [-0.24, -0.03, -0.06, 0.50, 0.74, 0.94, false],
        [ 0.24, -0.04,  0.08, 0.46, 0.74, 0.92, false],
      ],
    },
    // v2: 略高挺雕塑灌木（配细单枝 + 显眼 Y 叉，baseY 由 0.63H 压降至 0.52H 消除过长腿感）
    {
      baseY: H * 0.52, crownMin: H * 0.15, crownMax: H * 0.98,
      blocks: [
        [ 0.04,  0.06, -0.04, 0.54, 1.00, 0.94, false],
        [-0.18, -0.05,  0.14, 0.46, 0.92, 0.98, true],
        [ 0.16, -0.04, -0.16, 0.42, 0.94, 0.92, true],
      ],
    },
    // v3: 非对称 4 瓣有机丛球（配偏心略粗斜 Y 叉 + 极细短萌枝）
    {
      baseY: H * 0.47, crownMin: H * 0.12, crownMax: H * 0.89,
      blocks: [
        [-0.10,  0.04,  0.06, 0.56, 0.90, 0.94, false],
        [ 0.22,  0.00, -0.08, 0.48, 0.88, 0.96, true],
        [ 0.02, -0.06,  0.22, 0.40, 0.86, 0.92, false],
        [-0.14, -0.05, -0.20, 0.36, 0.88, 0.96, true],
      ],
    },
  ];
  const cfg = presets[v];
  addOrganicPolyCanopy(b, 0, cfg.baseY, 0, R, cfg.crownMin, cfg.crownMax, cfg.blocks, yaw, 18, rng, {
    kind: 1.30,
    flatMix: 0.56,
  });
}

// =========================================================================
// 5. 4 大精简原画风形状家族生成器（共� 7 套共享几何，原版 30 套削� 77%� // =========================================================================
export function generateCozyTreeVariant(speciesOrShape, seed = 1001, explicitVariant = -1) {
  const mapped = COZY_SHAPE_MAP[speciesOrShape];
  const shape = mapped ? mapped.shape : speciesOrShape;
  const nom = COZY_SPECIES_NOMINAL[shape === 'broadleaf' ? 'huai' : (COZY_SPECIES_NOMINAL[shape] ? shape : 'huai')];
  const rng = mulberry32(seed);
  const b = makeBuilder();
  const H = nom.height;
  const R = nom.crownRadius;

  if (shape === 'shrub') {
    // 原型 4 · 4 套差异化多面体块面灌木球（高低/宽扁/面构成各不相同，均配下方简约双叉圆柱枝干）
    addSculptedCozyShrub(b, R, H, rng, Math.abs(seed) % 4);
  } else if (shape === 'cypress') {
    // 原型 3a · 既有 6 棱 4 层瘦挺火焰雕塑塔柏（统一圆润半球树根块）
    const yMax = H;
    const yMin = H * 0.11;
    const span = yMax - yMin;
    const rCyp = R * 0.19;
    addTrunkCylinder(b, 0, -0.06, 0, 0, yMin + span * 0.35, 0, rCyp, R * 0.13, 6, 1);
    addHemisphereRootBase(b, rCyp, rng, { preset: Math.abs(seed) % 4, reachScale: 0.92, sizeScale: 0.88, yBot: -0.08, minHeight: 0.15 });
    const rot0 = rng() * Math.PI * 2;
    const stag = (Math.PI / 6) * 0.78;
    addSteppedPineTier(b, yMin,               yMin + span * 0.34, R * 0.88, R * 0.76, 6, yMin, yMax, 20, rot0,            rng, { tierCode: 0.0 });
    addSteppedPineTier(b, yMin + span * 0.20, yMin + span * 0.56, R * 1.00, R * 0.62, 6, yMin, yMax, 21, rot0 + stag,     rng, { tierCode: 0.35 });
    addSteppedPineTier(b, yMin + span * 0.44, yMin + span * 0.78, R * 0.82, R * 0.38, 6, yMin, yMax, 22, rot0 + stag * 2, rng, { tierCode: 0.7 });
    addSteppedPineTier(b, yMin + span * 0.66, yMax,               R * 0.54, 0.00,     6, yMin, yMax, 23, rot0 + stag * 3, rng, { tierCode: 1.0 });
  } else if (shape === 'cedar' || shape === 'cedar_tall') {
    // 原型 3b · 既有 7 棱 5 层舒展喜马拉雅雕塑大雪松 / 高干雪松（2 套离散半球树根变体）
    const isTall = shape === 'cedar_tall';
    const yMax = H;
    const yMin = H * (isTall ? 0.325 : 0.18);
    const span = yMax - yMin;
    buildTwoTierTrunk(b, yMin * 1.03, isTall ? Math.max(0.24, R * 0.115) : R * 0.095, rng, yMin + span * 0.35, { preset: Math.abs(seed) % 4 });
    const rot0 = rng() * Math.PI * 2;
    const stag = (Math.PI / 7) * 0.85;
    const r0 = isTall ? 1.00 : 1.05;
    addSteppedPineTier(b, yMin,               yMin + span * 0.30, R * r0,   R * 0.50, 7, yMin, yMax, 20, rot0,            rng, { tierCode: 0.0 });
    addSteppedPineTier(b, yMin + span * 0.19, yMin + span * 0.50, R * 0.88, R * 0.38, 7, yMin, yMax, 21, rot0 + stag,     rng, { tierCode: 0.25 });
    addSteppedPineTier(b, yMin + span * 0.38, yMin + span * 0.68, R * 0.72, R * 0.26, 7, yMin, yMax, 22, rot0 + stag * 2, rng, { tierCode: 0.5 });
    addSteppedPineTier(b, yMin + span * 0.56, yMin + span * 0.85, R * 0.54, R * 0.14, 7, yMin, yMax, 23, rot0 + stag * 3, rng, { tierCode: 0.75 });
    addSteppedPineTier(b, yMin + span * 0.74, yMax,               R * 0.35, 0.00,     7, yMin, yMax, 24, rot0 + stag * 4, rng, { tierCode: 1.0 });
  } else if (shape === 'oil_pine') {
    // 原型 3c · 东方平展伞云【油松】v9c（去掉最顶第 6 片大伞帽，保留黄金角 137.5° 螺旋错层 5 片扁薄 7 棱外扩平伞松云 + 粗壮两节紫棕松干与 4 根零穿帮承托松枝，
    //          100% 复用与雪松同源的 kind=2.0 青岚松柏水彩着色器与 64 列竖向针叶笔触，更舒展低平、绝无高帽笨重感！）
    const variantIdx = Math.abs(seed) % 2;
    const yMax = H * 0.86;
    const yMin = H * 0.34;
    const crownMin = yMin;
    const rot0 = rng() * Math.PI * 2;
    const dir = variantIdx === 0 ? 1 : -1;
    const angBias = variantIdx === 0 ? 0 : 28;
    const polar = (deg, dist) => {
      const a = rot0 + ((deg + angBias) * Math.PI / 180) * dir;
      return [Math.cos(a) * dist, Math.sin(a) * dist];
    };

    // 1) 5 片黄金角自然螺旋上升 7 棱平伞松云（去掉最顶大帽，顶部双肩错落舒展、360° 层层叠影透气！）
    const pads = [
      // [deg, distR, yBotH, padHH, padRR, shoulderT, shoulderR, rxScale, rzScale, rotAdd]
      [  0, 0.42, 0.34, 0.145, 0.64, 0.58, 0.68, 1.07, 0.94, 0.15], // P1 低探迎客主侧云（外延 1.06R）
      [138, 0.38, 0.42, 0.145, 0.65, 0.58, 0.68, 1.05, 0.95, 1.12], // P2 对侧舒展低中云（外延 1.03R）
      [275, 0.34, 0.50, 0.145, 0.65, 0.58, 0.68, 0.95, 1.06, 2.24], // P3 第三向饱满承托云（外延 0.99R）
      [ 52, 0.28, 0.60, 0.155, 0.69, 0.58, 0.68, 1.06, 0.95, 0.68], // P4 中上宽阔主云台（外延 0.97R）
      [192, 0.22, 0.70, 0.155, 0.67, 0.58, 0.68, 1.04, 0.96, 1.86], // P5 顶翼舒展平衡云台（外延 0.89R）
    ];
    const centers = pads.map(([deg, distR]) => polar(deg, R * distR));
    const topX = centers[4][0] * 0.65;
    const topZ = centers[4][1] * 0.65;

    // 2) 粗壮招牌两节紫棕松干 + 统一离散半球树根 + 微倾树心干（严收于 P5 云底内零露头）+ 4 根严格避让下层松云的苍劲托枝（0 穿帮！）
    buildTwoTierTrunk(b, H * 0.29, Math.max(0.24, R * 0.095), rng, H * 0.38, { preset: (Math.abs(seed) + 2) % 4 });
    addTrunkCylinder(b, 0, H * 0.33, 0, topX, H * 0.725, topZ, R * 0.068, R * 0.036, 7, 10);
    const branchStartH = [0.26, 0.31, 0.39, 0.51];
    for (let i = 0; i < 4; i++) {
      const [px, pz] = centers[i];
      const yBot = pads[i][2] * H;
      const startY = branchStartH[i] * H;
      const frac = Math.min(1, Math.max(0, (startY - H * 0.33) / (H * 0.395)));
      const sx = topX * frac, sz = topZ * frac;
      const reach = i < 3 ? 0.72 : 0.64;
      const r0 = R * (0.058 - i * 0.004);
      const r1 = R * (0.030 - i * 0.002);
      addTrunkCylinder(b, sx, startY, sz, px * reach, yBot + H * 0.025, pz * reach, r0, r1, 6, 11 + i);
    }

    // 3) 逐层生成 5 片扁薄利落 7 棱平伞松云
    for (let i = 0; i < pads.length; i++) {
      const [, , yBotH, padHH, padRR, shoulderT, shoulderR, rxScale, rzScale, rotAdd] = pads[i];
      const [px, pz] = centers[i];
      addOilPineUmbrellaPad(
        b, px, pz, H * yBotH, H * padHH, R * padRR, 7, crownMin, yMax,
        30 + i, rot0 + rotAdd, rng,
        { jitterAmp: i === 4 ? 0.06 : 0.08, rxScale, rzScale, shoulderT, shoulderR }
      );
    }
  } else if (shape === 'magnolia') {
    // 原型 2b · 饱满直立卵形常绿【广玉兰】（低冠丰满直立多面体玉绿华盖，全校同源 evergreen_jade 水彩色盘！）
    const trunkH = H * 0.24;
    const baseY  = H * 0.54;
    const a0 = rng() * Math.PI * 2;
    buildTwoTierTrunk(b, trunkH, Math.max(0.22, R * 0.115), rng, H * 0.72, { preset: Math.abs(seed) % 4, sizeScale: 1.08, minHeight: 0.18 });
    const crownMin = H * 0.24;
    const crownMax = H * 1.02;
    const blocks = [
      // 丰满低垂浓绿裙摆
      [ 0.34, -0.44,  0.22, 0.66, 0.96, 0.94, false],
      [-0.36, -0.42,  0.18, 0.66, 0.94, 0.96, false],
      [ 0.04, -0.40, -0.38, 0.64, 0.96, 0.92, true],
      // 饱满直立中腹主冠
      [ 0.30,  0.12, -0.18, 0.68, 1.12, 0.94, false],
      [-0.30,  0.16,  0.22, 0.68, 1.10, 0.96, false],
      [ 0.00,  0.20,  0.00, 0.76, 1.20, 0.98, true],
      // 圆润卵形冠顶（紧贴中腹无缝收圆）
      [ 0.04,  0.66, -0.04, 0.64, 1.04, 0.94, false],
    ];
    addOrganicPolyCanopy(b, 0, baseY, 0, R, crownMin, crownMax, blocks, a0, 80, rng, { flatMix: 0.56 });
  } else if (shape === 'slender') {
    // 原型 1b · 纤细斜生多干/双干临水阔叶乔木（无粗笨两节底座与臃肿树根包，单一流畅纤细微锥树干深扎地下 -0.28m，适配 15°~22° 倾斜零悬空，树冠 100% 复用既有阔叶水彩多面体）
    const variantIdx = Math.abs(seed) % 2;
    const trunkH = H * 0.32;
    const baseY  = Math.max(trunkH + R * 0.56, H * 0.62);
    const rSl = R * 0.034;
    addTrunkCylinder(b, 0, -0.28, 0, 0, baseY + R * 0.04, 0, rSl, R * 0.023, 8, 1);
    addHemisphereRootBase(b, rSl, rng, { preset: Math.abs(seed) % 4, reachScale: 0.90, sizeScale: 0.92, yBase: -0.02, yBot: -0.26, minHeight: 0.09 });
    const crownMin = baseY - R * 0.80;
    const crownMax = H * 1.04;
    const a0 = rng() * Math.PI * 2;
    const blocks = variantIdx === 0
      ? [
          [ 0.22,  0.14,  0.08, 0.72, 1.06, 0.94, false],
          [-0.32, -0.04, -0.14, 0.60, 1.02, 1.08, false],
          [ 0.04, -0.14,  0.30, 0.54, 0.96, 0.90, true],
        ]
      : [
          [ 0.24,  0.18,  0.08, 0.68, 1.10, 0.92, false],
          [-0.32,  0.12,  0.12, 0.62, 1.02, 1.06, false],
          [-0.04, -0.02, -0.30, 0.56, 1.06, 0.94, true],
          [ 0.14, -0.16,  0.32, 0.50, 0.96, 1.04, false],
        ];
    addOrganicPolyCanopy(b, 0, baseY, 0, R, crownMin, crownMax, blocks, a0, 60, rng, { flatMix: 0.56 });
  } else if (shape === 'bamboo') {
    // 原型 5 · 江南剑叶水墨翠竹 v2.0（3 套高低疏密生态竹丛 × 青翠分节立体竹节环竹竿 × 6 面实体微拱折面剑叶簇，100% 复用 Campus_CozyTrees 单一 InstancedMesh、0 新增 DrawCall、~900 面/丛！）
    const vIdx = (Number.isInteger(explicitVariant) && explicitVariant >= 0)
      ? (explicitVariant % 3)
      : (Math.abs(seed) % 3);
    const rot0 = rng() * Math.PI * 2;
    const crownMin = H * 0.42;
    const crownMax = H * 1.06;

    // 1) 辅助：青翠分节竹竿段（kind=0.60）+ 立体微鼓浅青竹节环（kind=0.68），全 5 棱平滑着色、0 棕色木棍！
    const emitBambooTube = (x0, y0, z0, x1, y1, z1, r0, r1, kindVal, ch0, ch1, lobeId) => {
      const segs = 5;
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const ux = dx / dl, uy = dy / dl, uz = dz / dl;
      const ref = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let tx = ref[1] * uz - ref[2] * uy;
      let ty = ref[2] * ux - ref[0] * uz;
      let tz = ref[0] * uy - ref[1] * ux;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      const bx = uy * tz - uz * ty, by = uz * tx - ux * tz, bz = ux * ty - uy * tx;
      const base = b.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = tx * ca + bx * sa, ny = ty * ca + by * sa, nz = tz * ca + bz * sa;
        pushVert(b, x0 + nx * r0, y0 + ny * r0, z0 + nz * r0, nx, ny, nz, nx, ny, nz, nx, ny, nz, kindVal, ch0, lobeId);
        pushVert(b, x1 + nx * r1, y1 + ny * r1, z1 + nz * r1, nx, ny, nz, nx, ny, nz, nx, ny, nz, kindVal, ch1, lobeId);
      }
      for (let i = 0; i < segs; i++) {
        const a0 = base + i * 2, a1 = a0 + 1, b0 = a0 + 2, b1 = a0 + 3;
        b.idx.push(a0, a1, b0, b0, a1, b1);
      }
    };

    // 2) 辅助：实体双面 6 三角微拱立体剑形竹叶（4 面折脊受光顶面 + 2 面清黛暗底面，FrontSide 全角度无缺失、无 alphaTest 过绘！）
    const emitSwordLeaf = (ox, oy, oz, yaw, pitch, roll, len, wid, droop, chFrac, lobeId) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const toW = (lx, ly, lz) => {
        // 先绕 Z 滚转、再绕 X 俯仰、最后绕 Y 偏航
        const rx = lx * cr - ly * sr;
        const ry = lx * sr + ly * cr;
        const px = rx;
        const py = ry * cp - lz * sp;
        const pz = ry * sp + lz * cp;
        return [ox + px * cy + pz * sy, oy + py, oz - px * sy + pz * cy];
      };
      const p0 = toW(0, 0, 0);                        // 叶柄根
      const pL = toW(-wid * 0.5, 0.03, len * 0.42);   // 左肩
      const pM = toW(0,          0.08, len * 0.44);   // 立体中脊（微拱防扁平！）
      const pR = toW( wid * 0.5, 0.03, len * 0.42);   // 右肩
      const pT = toW(0,         -droop, len);         // 柔垂尖梢
      const pB = toW(0,          0.01, len * 0.42);   // 底面薄脊（微偏移防前后共面闪烁！）

      const pushTri = (a, c, d, flipN = false) => {
        const ex1 = c[0] - a[0], ey1 = c[1] - a[1], ez1 = c[2] - a[2];
        const ex2 = d[0] - a[0], ey2 = d[1] - a[1], ez2 = d[2] - a[2];
        let nx = ey1 * ez2 - ez1 * ey2;
        let ny = ez1 * ex2 - ex1 * ez2;
        let nz = ex1 * ey2 - ey1 * ex2;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (flipN) { nx = -nx; ny = -ny; nz = -nz; }
        const crN = flipN ? [0, -0.85, 0] : [0, 0.85, 0];
        const i0 = pushVert(b, a[0], a[1], a[2], nx, ny, nz, nx, ny, nz, crN[0], crN[1], crN[2], 0.88, chFrac, lobeId);
        const i1 = pushVert(b, c[0], c[1], c[2], nx, ny, nz, nx, ny, nz, crN[0], crN[1], crN[2], 0.88, chFrac, lobeId);
        const i2 = pushVert(b, d[0], d[1], d[2], nx, ny, nz, nx, ny, nz, crN[0], crN[1], crN[2], 0.88, chFrac, lobeId);
        b.idx.push(i0, i1, i2);
      };
      // 4 片折脊向阳顶面（法线朝 +Y，迎太阳呈清亮嫩翠）
      pushTri(p0, pM, pL, false);
      pushTri(p0, pR, pM, false);
      pushTri(pL, pM, pT, false);
      pushTri(pM, pR, pT, false);
      // 2 片青黛背阴底面（法线朝 -Y，仰视与背光呈温润青黛影）
      pushTri(p0, pL, pB, false);
      pushTri(p0, pB, pR, false);
      pushTri(pL, pT, pB, false);
      pushTri(pB, pT, pR, false);
    };

    // 3) 3 套差异化生态竹丛编排（V0 挺拔庭院竹丛 6 竿 / V1 宽舒滨水竹林 7 竿 / V2 纤秀亭畔新竹 5 竿）
    const culmPresets = [
      // V0 · 庭院挺拔主竹丛（6 竿高低错落）
      [
        [ 0.02,  0.00,  0.05, -0.03, 1.00, 0.078],
        [-0.17,  0.08, -0.38,  0.22, 0.90, 0.070],
        [ 0.16,  0.10,  0.39,  0.24, 0.84, 0.066],
        [-0.05, -0.15, -0.14, -0.38, 0.95, 0.074],
        [ 0.20, -0.11,  0.46, -0.24, 0.75, 0.060],
        [-0.21, -0.09, -0.46, -0.19, 0.70, 0.056],
      ],
      // V1 · 滨水宽舒茂密竹丛（7 竿微展外倾）
      [
        [ 0.00,  0.02,  0.06, -0.04, 1.04, 0.080],
        [-0.18,  0.10, -0.44,  0.25, 0.92, 0.072],
        [ 0.18,  0.11,  0.44,  0.26, 0.86, 0.068],
        [-0.06, -0.16, -0.16, -0.42, 0.96, 0.074],
        [ 0.22, -0.12,  0.50, -0.26, 0.78, 0.062],
        [-0.23, -0.10, -0.50, -0.20, 0.72, 0.058],
        [ 0.04,  0.19,  0.12,  0.46, 0.80, 0.064],
      ],
      // V2 · 纤秀年轻小竹丛（5 竿清瘦通透）
      [
        [ 0.00,  0.00,  0.04,  0.02, 0.86, 0.066],
        [-0.15,  0.09, -0.34,  0.20, 0.78, 0.060],
        [ 0.15,  0.08,  0.34,  0.20, 0.74, 0.058],
        [-0.04, -0.14, -0.12, -0.34, 0.82, 0.062],
        [ 0.16, -0.10,  0.36, -0.22, 0.66, 0.054],
      ],
    ];
    const culms = culmPresets[vIdx];
    const cR0 = Math.cos(rot0), sR0 = Math.sin(rot0);
    const rotXZ = (lx, lz) => [lx * cR0 + lz * sR0, -lx * sR0 + lz * cR0];
    let lobe = 1;

    for (let ci = 0; ci < culms.length; ci++) {
      const [bxF, bzF, txF, tzF, hF, rBase] = culms[ci];
      const [bx, bz] = rotXZ(bxF * R, bzF * R);
      const [tx, tz] = rotXZ(txF * R, tzF * R);
      const chH = H * hF;
      const rTop = rBase * 0.48;
      const nSegs = 5;

      // 逐节生成微拱抛物线青竹竿 + 浅青凸起竹节环（梢顶严收于最高叶簇下 0.06m，0 裸棍戳出！）
      for (let si = 0; si < nSegs; si++) {
        const t0 = si / nSegs, t1 = (si + 1) / nSegs;
        const b0 = t0 * t0, b1 = t1 * t1;
        const px0 = bx + (tx - bx) * b0, pz0 = bz + (tz - bz) * b0, py0 = si === 0 ? -0.12 : t0 * chH;
        const px1 = bx + (tx - bx) * b1, pz1 = bz + (tz - bz) * b1, py1 = t1 * chH;
        const sr0 = rBase + (rTop - rBase) * t0;
        const sr1 = rBase + (rTop - rBase) * t1;
        emitBambooTube(px0, py0, pz0, px1, py1, pz1, sr0, sr1, 0.60, t0, t1, lobe++);
        if (si > 0) {
          const ringR = sr0 * 1.24;
          emitBambooTube(px0, py0 - 0.032, pz0, px0 + (px1 - px0) * 0.04, py0 + 0.032, pz0 + (pz1 - pz0) * 0.04, ringR, ringR, 0.68, t0, t0, lobe++);
        }
      }

      // 沿竹竿中上段 4 个竹节位伸出放射立体剑形竹叶扇簇（下深翠、中清绿、梢顶嫩黄绿，灵动飘逸！）
      const nodeFracs = [0.50, 0.68, 0.84, 0.99];
      for (let ni = 0; ni < nodeFracs.length; ni++) {
        const u = nodeFracs[ni];
        const b2 = u * u;
        const nx = bx + (tx - bx) * b2;
        const nz = bz + (tz - bz) * b2;
        const ny = chH * u;
        const chFrac = THREE.MathUtils.clamp((ny - crownMin) / Math.max(0.2, crownMax - crownMin), 0.0, 1.0);
        const leafCnt = ni === 3 ? 5 : 4;
        const baseYaw = rng() * Math.PI * 2;
        const lenScale = (ni >= 2 ? 0.54 : 0.42) * R;
        const widScale = (ni >= 2 ? 0.135 : 0.112) * R;
        for (let k = 0; k < leafCnt; k++) {
          const lyaw = baseYaw + (k / leafCnt) * Math.PI * 2 + (rng() - 0.5) * 0.42;
          const lpitch = 0.16 + (3 - ni) * 0.08 + (rng() - 0.5) * 0.16;
          const lroll = (rng() - 0.5) * 0.24;
          const llen = lenScale * (0.86 + rng() * 0.28);
          const lwid = widScale * (0.88 + rng() * 0.24);
          const ldroop = llen * (0.20 + rng() * 0.10);
          emitSwordLeaf(nx, ny, nz, lyaw, lpitch, lroll, llen, lwid, ldroop, chFrac, lobe++);
        }
      }
    }
  } else if (shape === 'palm' || shape === 'cycad') {
    // 原型 6 · 南方棕榈 / 大王椰子 / 苏铁矮棕（弧曲折面水彩羽叶冠 + 分节微弧棕榈干，100% 同源 Campus_CozyTrees 水彩主着色器）
    const isCycad = shape === 'cycad';
    const rot0 = rng() * Math.PI * 2;
    const crownY = isCycad ? H * 0.32 : H * 0.72;
    const rTrunk = isCycad ? R * 0.16 : R * 0.095;
    if (isCycad) {
      addTrunkCylinder(b, 0, -0.10, 0, 0, crownY + 0.08, 0, rTrunk * 1.15, rTrunk * 0.92, 7, 1);
      addHemisphereRootBase(b, rTrunk, rng, { preset: Math.abs(seed) % 4, reachScale: 0.92, sizeScale: 0.80, yBot: -0.10, minHeight: 0.10 });
    } else {
      const leanA = rot0 + 0.4;
      const lx1 = Math.cos(leanA) * R * 0.07, lz1 = Math.sin(leanA) * R * 0.07;
      const lx2 = Math.cos(leanA) * R * 0.11, lz2 = Math.sin(leanA) * R * 0.11;
      addTrunkCylinder(b, 0, -0.12, 0, lx1, crownY * 0.48, lz1, rTrunk * 1.18, rTrunk * 0.88, 8, 1);
      addTrunkCylinder(b, lx1, crownY * 0.46, lz1, lx2, crownY * 0.96, lz2, rTrunk * 0.88, rTrunk * 0.68, 8, 2);
      addHemisphereRootBase(b, rTrunk * 1.18, rng, { preset: Math.abs(seed) % 4, reachScale: 1.0, sizeScale: 0.95, yBot: -0.12, minHeight: 0.16 });
    }
    const cx0 = isCycad ? 0 : Math.cos(rot0 + 0.4) * R * 0.11;
    const cz0 = isCycad ? 0 : Math.sin(rot0 + 0.4) * R * 0.11;
    const crownMin = isCycad ? H * 0.14 : crownY - H * 0.12;
    const crownMax = H * 1.04;
    const crownCenter = [cx0, crownY + (crownMax - crownY) * 0.35, cz0];
    const addArchFrond = (ang, len, width, liftH, dropH, segs, lobeId) => {
      const dx = Math.cos(ang), dz = Math.sin(ang);
      const px = -dz, pz = dx;
      const invSpan = 1 / Math.max(0.2, crownMax - crownMin);
      const spine = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const dist = len * t;
        const wy = crownY + Math.sin(t * Math.PI * 0.72) * liftH - Math.pow(t, 2.2) * dropH;
        const w = width * Math.sin(Math.pow(t, 0.68) * Math.PI) * (1.0 - t * 0.18);
        const thick = Math.max(0.06, width * 0.24 * (1.0 - t * 0.65));
        spine.push({ x: cx0 + dx * dist, y: wy, z: cz0 + dz * dist, w: Math.max(0.05, w), th: thick });
      }
      const rings = [];
      for (let s = 0; s <= segs; s++) {
        const pt = spine[s];
        const ch = THREE.MathUtils.clamp((pt.y - crownMin) * invSpan, 0, 1);
        const pts4 = [
          [pt.x, pt.y + pt.th, pt.z, 0, 1, 0],
          [pt.x + px * pt.w, pt.y - pt.th * 0.35, pt.z + pz * pt.w, px * 0.85, 0.35, pz * 0.85],
          [pt.x, pt.y - pt.th * 0.9, pt.z, 0, -1, 0],
          [pt.x - px * pt.w, pt.y - pt.th * 0.35, pt.z - pz * pt.w, -px * 0.85, 0.35, -pz * 0.85],
        ];
        const row = [];
        for (const [vx, vy, vz, nx, ny, nz] of pts4) {
          let cnx = vx - crownCenter[0], cny = (vy - crownCenter[1]) * 1.05 + 0.15, cnz = vz - crownCenter[2];
          const cl = Math.hypot(cnx, cny, cnz) || 1;
          cnx /= cl; cny /= cl; cnz /= cl;
          row.push(pushVert(b, vx, vy, vz, nx, ny, nz, cnx, cny, cnz, nx, ny, nz, 1.0, ch, lobeId));
        }
        rings.push(row);
      }
      for (let s = 0; s < segs; s++) {
        const rA = rings[s], rB = rings[s + 1];
        for (let k = 0; k < 4; k++) {
          const kn = (k + 1) % 4;
          b.idx.push(rA[k], rB[k], rB[kn], rA[k], rB[kn], rA[kn]);
        }
      }
    };
    const nOuter = isCycad ? 8 : 7;
    const nInner = isCycad ? 5 : 4;
    let lobe = 85;
    for (let i = 0; i < nOuter; i++) {
      const a = rot0 + (i / nOuter) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      addArchFrond(a, R * (0.94 + rng() * 0.12), R * (isCycad ? 0.17 : 0.19), H * (isCycad ? 0.36 : 0.17), H * (isCycad ? 0.18 : 0.15), 4, lobe++);
    }
    for (let i = 0; i < nInner; i++) {
      const a = rot0 + ((i + 0.5) / nInner) * Math.PI * 2 + (rng() - 0.5) * 0.20;
      addArchFrond(a, R * (0.64 + rng() * 0.10), R * (isCycad ? 0.15 : 0.17), H * (isCycad ? 0.56 : 0.28), H * (isCycad ? 0.08 : 0.08), 3, lobe++);
    }
    // 中心丰满叶心块（杜绝顶部空洞）
    addFacetedPolyBlock(b, cx0, crownY + (isCycad ? H * 0.18 : H * 0.08), cz0, R * 0.24, H * (isCycad ? 0.16 : 0.08), R * 0.24, crownCenter, crownMin, crownMax, lobe++, rng, { flatMix: 0.64 });
  } else if (shape === 'weeping_willow') {
    // 原型 7 · 水彩像素画风【5 套斜干探水 × 长斜展 8 棱圆柱大枝 × 半球树根 × v4.6 水彩垂幔】v4.8
    //   - 严格响应用户双重要求：① 树干/大枝 100% 统一为全站 CozyTrees 8 棱阶梯圆柱 + 圆润半球树根 + 暖木着色（kind=0.0/0.5）；
    //     ② 注入垂柳独有的「14°–24° 斜干探水 + 30°–42° 长斜展圆柱主枝（枝下疏朗垂帘、长臂横逸构图）」独特东方园林美感！
    const variantIdx = (Number.isInteger(explicitVariant) && explicitVariant >= 0)
      ? (explicitVariant % 5)
      : (Math.abs(seed) % 5);

    const archScales = [
      { hM: 0.96, rM: 1.14, rFac: 0.102, minLeadY: 0.14, minBackY: 0.20, breeze: 0.15, capScale: 1.04, drapeW: 1.06 }, // V0 临水斜干探水古柳（24°斜干）
      { hM: 1.10, rM: 0.94, rFac: 0.094, minLeadY: 0.34, minBackY: 0.40, breeze: 0.10, capScale: 0.94, drapeW: 0.96 }, // V1 高干微倾庭院柳（14°斜干）
      { hM: 0.96, rM: 1.12, rFac: 0.100, minLeadY: 0.20, minBackY: 0.26, breeze: 0.12, capScale: 0.94, drapeW: 0.98 }, // V2 双臂斜展拱门柳（左右长斜主枝！）
      { hM: 0.78, rM: 0.76, rFac: 0.088, minLeadY: 0.24, minBackY: 0.30, breeze: 0.11, capScale: 0.84, drapeW: 0.92 }, // V3 纤秀斜倾年轻小柳（18°斜干）
      { hM: 1.04, rM: 1.04, rFac: 0.098, minLeadY: 0.18, minBackY: 0.24, breeze: 0.12, capScale: 1.02, drapeW: 1.02 }, // V4 盛年斜展圆冠柳（16°斜干）
    ];
    const sc = archScales[variantIdx];
    const wH = H * sc.hM;
    const wR = R * sc.rM;
    const rBase = Math.max(0.14, wR * sc.rFac);
    const rootPreset = (Math.abs(seed) + variantIdx) % 4;

    const breezeX = wR * sc.breeze;
    const breezeZ = wR * (variantIdx === 2 ? -0.04 : 0.04);

    // 垂直于斜干轴向的 8 棱阶梯领口环（让 CozyTrees 招牌两节圆柱阶台 0mm 严贴斜干！）
    const addTiltedCollar = (p0, p1, rOut, rIn, segs, lid) => {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      const tx = dx / len, ty = dy / len, tz = dz / len;
      const ux = Math.abs(ty) < 0.99 ? 0 : 1, uy = Math.abs(ty) < 0.99 ? 1 : 0;
      let rx = uy * tz, ry = -ux * tz, rz = ux * ty - uy * tx;
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      const fx = ty * rz - tz * ry, fy = tz * rx - tx * rz, fz = tx * ry - ty * rx;
      const baseIdx = b.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const ox = rx * ca + fx * sa, oy = ry * ca + fy * sa, oz = rz * ca + fz * sa;
        pushVert(b, p1[0] + ox * rOut, p1[1] + oy * rOut, p1[2] + oz * rOut, tx, ty, tz, tx, ty, tz, tx, ty, tz, 0.0, 0.62, lid);
        pushVert(b, p1[0] + ox * rIn,  p1[1] + oy * rIn,  p1[2] + oz * rIn,  tx, ty, tz, tx, ty, tz, tx, ty, tz, 0.0, 0.62, lid);
      }
      for (let i = 0; i < segs; i++) {
        const a = baseIdx + i * 2, c = baseIdx + (i + 1) * 2;
        b.idx.push(a, c, a + 1, c, c + 1, a + 1);
      }
    };

    // 连续微拱圆柱大枝链（每节均为全站同源 addTrunkCylinder，节间微重叠 0.07m 零裂缝；末段内收 72% 严藏于垂帘内部，绝不露棕头！）
    const addCylChain = (pts, radii, segs, lidStart) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1];
        const isLast = i === pts.length - 2;
        const frac = isLast ? 0.72 : 1.0;
        const ex = a[0] + (c[0] - a[0]) * frac;
        const ey = a[1] + (c[1] - a[1]) * frac;
        const ez = a[2] + (c[2] - a[2]) * frac;
        const dx = ex - a[0], dy = ey - a[1], dz = ez - a[2];
        const dl = Math.hypot(dx, dy, dz) || 1;
        const back = i > 0 ? Math.min(0.08, dl * 0.14) : 0;
        addTrunkCylinder(
          b,
          a[0] - (dx / dl) * back, a[1] - (dy / dl) * back, a[2] - (dz / dl) * back,
          ex, ey, ez,
          radii[i], isLast ? radii[i + 1] * 0.70 : radii[i + 1], segs, lidStart + i
        );
      }
    };

    // 统一两段阶梯斜干基座 + 圆润半球树根
    const buildInclinedSteppedTrunk = (pMid, pTop, rLo, rUp, rootScale = 1.0) => {
      const pBot = [0, -0.10, 0];
      addTrunkCylinder(b, pBot[0], pBot[1], pBot[2], pMid[0], pMid[1], pMid[2], rLo, rLo * 0.95, 8, 1);
      addTiltedCollar(pBot, pMid, rLo * 0.95, rUp * 0.94, 8, 1);
      const dx = pTop[0] - pMid[0], dy = pTop[1] - pMid[1], dz = pTop[2] - pMid[2];
      const dl = Math.hypot(dx, dy, dz) || 1;
      addTrunkCylinder(
        b,
        pMid[0] - (dx / dl) * 0.05, pMid[1] - (dy / dl) * 0.05, pMid[2] - (dz / dl) * 0.05,
        pTop[0], pTop[1], pTop[2],
        rUp, rUp * 0.84, 8, 2
      );
      addHemisphereRootBase(b, rLo, rng, { preset: rootPreset, sizeScale: rootScale });
    };

    let limbList = [];
    let crownCenter = [wR * 0.22, wH * 0.56, 0];
    let domeBillows = [];

    if (variantIdx === 0) {
      // V0 · 临水斜干探水古柳（24° 优雅斜干 + 远伸探水圆柱长主枝 + 反拱平衡侧枝！）
      const rLo = rBase * 1.12, rUp = rLo * 0.70;
      const pMid = [wR * 0.16, wH * 0.24, wR * 0.02];
      const pTop = [wR * 0.36, wH * 0.42, wR * 0.03];
      buildInclinedSteppedTrunk(pMid, pTop, rLo, rUp, 1.06);

      // 探水长主臂（沿 +X 斜伸至 0.92wR，清晰展现斜枝横水之韵！）
      const bWater = [pTop, [wR * 0.64, wH * 0.53, wR * 0.02], [wR * 0.92, wH * 0.55, 0]];
      // 反拱背岸主臂（自斜干上肩向左上方斜扬平衡重心！）
      const bBack  = [[wR * 0.26, wH * 0.34, wR * 0.02], [-wR * 0.02, wH * 0.50, -wR * 0.03], [-wR * 0.34, wH * 0.57, -wR * 0.06]];
      // 中顶主冠枝 + 两侧翼枝
      const bTop   = [pTop, [wR * 0.44, wH * 0.57, -wR * 0.02], [wR * 0.58, wH * 0.63, 0]];
      const bSideF = [[wR * 0.32, wH * 0.39, wR * 0.03], [wR * 0.24, wH * 0.52,  wR * 0.28], [wR * 0.12, wH * 0.55,  wR * 0.54]];
      const bSideB = [[wR * 0.30, wH * 0.38, wR * 0.02], [wR * 0.14, wH * 0.51, -wR * 0.26], [-wR * 0.08, wH * 0.55, -wR * 0.50]];

      addCylChain(bWater, [rUp * 0.80, rUp * 0.52, rUp * 0.22], 7, 14);
      addCylChain(bBack,  [rUp * 0.72, rUp * 0.46, rUp * 0.20], 7, 18);
      addCylChain(bTop,   [rUp * 0.62, rUp * 0.38, rUp * 0.18], 6, 22);
      addCylChain(bSideF, [rUp * 0.58, rUp * 0.36, rUp * 0.18], 6, 26);
      addCylChain(bSideB, [rUp * 0.58, rUp * 0.36, rUp * 0.18], 6, 30);

      crownCenter = [wR * 0.28, wH * 0.54, 0];
      domeBillows = [
        [ wR * 0.34, wH * 0.65,  wR * 0.02, wR * 0.48, wR * 0.17, wR * 0.44, 1.158],
        [ wR * 0.66, wH * 0.58,  wR * 0.03, wR * 0.38, wR * 0.14, wR * 0.35, 1.152],
        [-wR * 0.06, wH * 0.61, -wR * 0.04, wR * 0.38, wR * 0.14, wR * 0.36, 1.142],
      ];
      limbList = [
        { pts: bWater, drapes: 6, bars: 5, archR: 0.27, dropMin: 0.34, dropMax: 0.52, isLead: true,  tStart: 0.20 },
        { pts: bTop,   drapes: 5, bars: 4, archR: 0.30, dropMin: 0.30, dropMax: 0.48, isLead: true,  tStart: 0.20 },
        { pts: bBack,  drapes: 5, bars: 4, archR: 0.27, dropMin: 0.28, dropMax: 0.44, isLead: false, tStart: 0.26 },
        { pts: bSideF, drapes: 5, bars: 3, archR: 0.27, dropMin: 0.28, dropMax: 0.44, isLead: false, tStart: 0.24 },
        { pts: bSideB, drapes: 5, bars: 3, archR: 0.27, dropMin: 0.28, dropMax: 0.44, isLead: false, tStart: 0.24 },
      ];
    } else if (variantIdx === 1) {
      // V1 · 高干微倾庭院柳（14° 优雅斜干 52% × 高悬宽展斜枝伞瀑 48%，行道与亭廊绝佳！）
      const rLo = rBase * 1.08, rUp = rLo * 0.68;
      const pMid = [wR * 0.10, wH * 0.30, 0];
      const pTop = [wR * 0.24, wH * 0.54, wR * 0.02];
      buildInclinedSteppedTrunk(pMid, pTop, rLo, rUp, 0.96);

      const bWater = [pTop, [wR * 0.46, wH * 0.66, wR * 0.02], [wR * 0.68, wH * 0.69, 0]];
      const bBack  = [[wR * 0.19, wH * 0.47, 0], [wR * 0.00, wH * 0.63, -wR * 0.02], [-wR * 0.28, wH * 0.69, -wR * 0.04]];
      const bTop   = [pTop, [wR * 0.28, wH * 0.69, -wR * 0.02], [wR * 0.40, wH * 0.76, 0]];
      const bSideF = [pTop, [wR * 0.16, wH * 0.66,  wR * 0.24], [wR * 0.04, wH * 0.69,  wR * 0.46]];
      const bSideB = [pTop, [wR * 0.10, wH * 0.66, -wR * 0.24], [-wR * 0.10, wH * 0.68, -wR * 0.44]];

      addCylChain(bWater, [rUp * 0.76, rUp * 0.48, rUp * 0.20], 7, 14);
      addCylChain(bBack,  [rUp * 0.68, rUp * 0.42, rUp * 0.18], 7, 18);
      addCylChain(bTop,   [rUp * 0.56, rUp * 0.34, rUp * 0.16], 6, 22);
      addCylChain(bSideF, [rUp * 0.54, rUp * 0.34, rUp * 0.16], 6, 26);
      addCylChain(bSideB, [rUp * 0.54, rUp * 0.34, rUp * 0.16], 6, 30);

      crownCenter = [wR * 0.20, wH * 0.68, 0];
      domeBillows = [
        [ wR * 0.24, wH * 0.78,  wR * 0.01, wR * 0.44, wR * 0.16, wR * 0.40, 1.158],
        [ wR * 0.46, wH * 0.73,  wR * 0.03, wR * 0.34, wR * 0.13, wR * 0.32, 1.150],
        [-wR * 0.06, wH * 0.74, -wR * 0.02, wR * 0.36, wR * 0.13, wR * 0.34, 1.144],
      ];
      limbList = [
        { pts: bWater, drapes: 5, bars: 4, archR: 0.26, dropMin: 0.22, dropMax: 0.36, isLead: true,  tStart: 0.22 },
        { pts: bTop,   drapes: 5, bars: 4, archR: 0.28, dropMin: 0.20, dropMax: 0.34, isLead: true,  tStart: 0.24 },
        { pts: bBack,  drapes: 4, bars: 3, archR: 0.26, dropMin: 0.20, dropMax: 0.32, isLead: false, tStart: 0.26 },
        { pts: bSideF, drapes: 4, bars: 3, archR: 0.26, dropMin: 0.20, dropMax: 0.32, isLead: false, tStart: 0.26 },
        { pts: bSideB, drapes: 4, bars: 3, archR: 0.26, dropMin: 0.19, dropMax: 0.31, isLead: false, tStart: 0.28 },
      ];
    } else if (variantIdx === 2) {
      // V2 · 双臂斜展拱门柳（直接致敬实拍：低位斜干分出左右两根舒展长斜圆柱主臂 + 中央高冠主干，枝下通透飘逸！）
      const rLo = rBase * 1.14, rUp = rLo * 0.70;
      const pBot = [0, -0.10, 0];
      const pMid = [wR * 0.07, wH * 0.21, 0];
      addTrunkCylinder(b, pBot[0], pBot[1], pBot[2], pMid[0], pMid[1], pMid[2], rLo, rLo * 0.95, 8, 1);
      addTiltedCollar(pBot, pMid, rLo * 0.95, rUp * 0.94, 8, 1);
      addHemisphereRootBase(b, rLo, rng, { preset: rootPreset, sizeScale: 1.04 });

      // 右长探水斜臂（~36° 舒展探出至 +0.94wR，垂帘沿长臂如瀑垂落！）
      const bRight = [pMid, [wR * 0.38, wH * 0.39, wR * 0.04], [wR * 0.70, wH * 0.52, wR * 0.04], [wR * 0.94, wH * 0.53, 0]];
      // 左长反拱斜臂（~34° 舒展伸出至 -0.74wR，左右呼应形成园林画框！）
      const bLeft  = [pMid, [-wR * 0.20, wH * 0.40, -wR * 0.06], [-wR * 0.50, wH * 0.55, -wR * 0.12], [-wR * 0.74, wH * 0.57, -wR * 0.16]];
      // 中央主冠枝（撑起高耸饱满中峰！）
      const bMid   = [[wR * 0.16, wH * 0.27, wR * 0.01], [wR * 0.18, wH * 0.50, -wR * 0.02], [wR * 0.30, wH * 0.65, -wR * 0.03]];
      // 侧向深度支臂
      const bSideR = [[wR * 0.42, wH * 0.42, wR * 0.04], [wR * 0.50, wH * 0.54,  wR * 0.28], [wR * 0.58, wH * 0.56,  wR * 0.46]];
      const bSideL = [[-wR * 0.18, wH * 0.40, -wR * 0.05], [-wR * 0.24, wH * 0.56,  wR * 0.20], [-wR * 0.32, wH * 0.60,  wR * 0.42]];

      addCylChain(bRight, [rUp * 0.96, rUp * 0.72, rUp * 0.46, rUp * 0.20], 8, 10);
      addCylChain(bLeft,  [rUp * 0.86, rUp * 0.62, rUp * 0.40, rUp * 0.18], 8, 16);
      addCylChain(bMid,   [rUp * 0.68, rUp * 0.46, rUp * 0.20], 7, 22);
      addCylChain(bSideR, [rUp * 0.52, rUp * 0.34, rUp * 0.16], 6, 26);
      addCylChain(bSideL, [rUp * 0.50, rUp * 0.32, rUp * 0.16], 6, 30);

      crownCenter = [wR * 0.10, wH * 0.57, 0];
      domeBillows = [
        [ wR * 0.24, wH * 0.67,  wR * 0.01, wR * 0.40, wR * 0.15, wR * 0.36, 1.158],
        [ wR * 0.64, wH * 0.58,  wR * 0.04, wR * 0.36, wR * 0.13, wR * 0.34, 1.152],
        [-wR * 0.44, wH * 0.62, -wR * 0.08, wR * 0.38, wR * 0.14, wR * 0.34, 1.146],
      ];
      limbList = [
        { pts: bRight, drapes: 6, bars: 5, archR: 0.26, dropMin: 0.28, dropMax: 0.46, isLead: true,  tStart: 0.30 },
        { pts: bLeft,  drapes: 6, bars: 4, archR: 0.26, dropMin: 0.26, dropMax: 0.44, isLead: false, tStart: 0.32 },
        { pts: bMid,   drapes: 5, bars: 4, archR: 0.28, dropMin: 0.25, dropMax: 0.41, isLead: true,  tStart: 0.26 },
        { pts: bSideR, drapes: 4, bars: 3, archR: 0.25, dropMin: 0.24, dropMax: 0.39, isLead: true,  tStart: 0.24 },
        { pts: bSideL, drapes: 4, bars: 3, archR: 0.25, dropMin: 0.24, dropMax: 0.39, isLead: false, tStart: 0.26 },
      ];
    } else if (variantIdx === 3) {
      // V3 · 纤秀斜倾年轻小垂柳（18° 纤柔斜干 × 轻盈双斜枝，0.78× 灵动小体量）
      const rLo = rBase * 1.06, rUp = rLo * 0.66;
      const pMid = [wR * 0.12, wH * 0.26, wR * 0.01];
      const pTop = [wR * 0.28, wH * 0.48, wR * 0.02];
      buildInclinedSteppedTrunk(pMid, pTop, rLo, rUp, 0.86);

      const bWater = [pTop, [wR * 0.48, wH * 0.61, wR * 0.01], [wR * 0.70, wH * 0.64, 0]];
      const bBack  = [[wR * 0.22, wH * 0.42, 0], [wR * 0.02, wH * 0.58, -wR * 0.02], [-wR * 0.26, wH * 0.64, -wR * 0.04]];
      const bSideF = [pTop, [wR * 0.14, wH * 0.61,  wR * 0.24], [-wR * 0.06, wH * 0.65,  wR * 0.44]];
      const bSideB = [pTop, [wR * 0.08, wH * 0.60, -wR * 0.24], [-wR * 0.18, wH * 0.63, -wR * 0.42]];

      addCylChain(bWater, [rUp * 0.76, rUp * 0.48, rUp * 0.20], 7, 14);
      addCylChain(bBack,  [rUp * 0.68, rUp * 0.42, rUp * 0.18], 7, 18);
      addCylChain(bSideF, [rUp * 0.56, rUp * 0.34, rUp * 0.16], 6, 22);
      addCylChain(bSideB, [rUp * 0.56, rUp * 0.34, rUp * 0.16], 6, 26);

      crownCenter = [wR * 0.22, wH * 0.62, 0];
      domeBillows = [
        [ wR * 0.24, wH * 0.73,  0,         wR * 0.42, wR * 0.16, wR * 0.38, 1.158],
        [ wR * 0.48, wH * 0.67,  wR * 0.02, wR * 0.32, wR * 0.12, wR * 0.30, 1.148],
      ];
      limbList = [
        { pts: bWater, drapes: 4, bars: 4, archR: 0.26, dropMin: 0.26, dropMax: 0.42, isLead: true,  tStart: 0.22 },
        { pts: bBack,  drapes: 4, bars: 3, archR: 0.27, dropMin: 0.24, dropMax: 0.38, isLead: false, tStart: 0.24 },
        { pts: bSideF, drapes: 4, bars: 3, archR: 0.26, dropMin: 0.23, dropMax: 0.37, isLead: false, tStart: 0.26 },
        { pts: bSideB, drapes: 4, bars: 3, archR: 0.26, dropMin: 0.23, dropMax: 0.37, isLead: false, tStart: 0.26 },
      ];
    } else {
      // V4 · 盛年斜展圆冠柳（16° 稳健斜干 + 舒展三叉斜枝 × 丰满圆瀑！）
      const rLo = rBase * 1.10, rUp = rLo * 0.68;
      const pMid = [wR * 0.11, wH * 0.24, -wR * 0.01];
      const pTop = [wR * 0.26, wH * 0.44,  wR * 0.01];
      buildInclinedSteppedTrunk(pMid, pTop, rLo, rUp, 1.02);

      const bWater = [pTop, [wR * 0.52, wH * 0.56, wR * 0.01], [wR * 0.78, wH * 0.58, wR * 0.02]];
      const bBack  = [[wR * 0.20, wH * 0.37, 0], [-wR * 0.04, wH * 0.54, wR * 0.02], [-wR * 0.36, wH * 0.61, wR * 0.06]];
      const bTop   = [pTop, [wR * 0.30, wH * 0.60, 0], [wR * 0.44, wH * 0.68, -wR * 0.02]];
      const bSideF = [pTop, [wR * 0.16, wH * 0.56,  wR * 0.26], [-wR * 0.06, wH * 0.59,  wR * 0.50]];
      const bSideB = [pTop, [wR * 0.10, wH * 0.55, -wR * 0.26], [-wR * 0.16, wH * 0.58, -wR * 0.48]];

      addCylChain(bWater, [rUp * 0.80, rUp * 0.50, rUp * 0.20], 7, 14);
      addCylChain(bBack,  [rUp * 0.72, rUp * 0.44, rUp * 0.18], 7, 18);
      addCylChain(bTop,   [rUp * 0.60, rUp * 0.36, rUp * 0.16], 6, 22);
      addCylChain(bSideF, [rUp * 0.56, rUp * 0.34, rUp * 0.16], 6, 26);
      addCylChain(bSideB, [rUp * 0.56, rUp * 0.34, rUp * 0.16], 6, 30);

      crownCenter = [wR * 0.22, wH * 0.58, 0];
      domeBillows = [
        [ wR * 0.24, wH * 0.71,  wR * 0.02, wR * 0.48, wR * 0.19, wR * 0.45, 1.158],
        [ wR * 0.50, wH * 0.64,  wR * 0.04, wR * 0.38, wR * 0.15, wR * 0.36, 1.150],
        [-wR * 0.10, wH * 0.65, -wR * 0.04, wR * 0.40, wR * 0.15, wR * 0.38, 1.142],
      ];
      limbList = [
        { pts: bWater, drapes: 5, bars: 4, archR: 0.27, dropMin: 0.30, dropMax: 0.47, isLead: true,  tStart: 0.20 },
        { pts: bTop,   drapes: 5, bars: 4, archR: 0.30, dropMin: 0.27, dropMax: 0.44, isLead: true,  tStart: 0.22 },
        { pts: bBack,  drapes: 5, bars: 4, archR: 0.27, dropMin: 0.25, dropMax: 0.41, isLead: false, tStart: 0.24 },
        { pts: bSideF, drapes: 5, bars: 3, archR: 0.27, dropMin: 0.26, dropMax: 0.42, isLead: false, tStart: 0.24 },
        { pts: bSideB, drapes: 4, bars: 3, archR: 0.27, dropMin: 0.26, dropMax: 0.42, isLead: false, tStart: 0.24 },
      ];
    }

    const crownMin = wH * sc.minLeadY;
    const crownMax = wH * 0.94;
    let lobe = 52;

    const sampleLimbPt = (pts, u) => {
      const segs = pts.length - 1;
      const sF = Math.max(0, Math.min(segs - 1e-5, u * segs));
      const si = Math.floor(sF);
      const lt = sF - si;
      const a = pts[si], c = pts[si + 1];
      return {
        pt: [a[0] + (c[0] - a[0]) * lt, a[1] + (c[1] - a[1]) * lt, a[2] + (c[2] - a[2]) * lt],
        ang: Math.atan2(c[2] - a[2], c[0] - a[0]),
      };
    };

    const clampOutAng = (sAng, pt) => {
      const radX = pt[0] - crownCenter[0] * 0.72;
      const radZ = pt[2] - crownCenter[2];
      if (Math.hypot(radX, radZ) > wR * 0.14) {
        const outAng = Math.atan2(radZ, radX);
        let dAng = sAng - outAng;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        if (Math.abs(dAng) > 1.28) return outAng + Math.sign(dAng || 1) * (0.72 + rng() * 0.34);
      }
      return sAng;
    };

    // 2) 低伏扁弧流云冠芯（按各体态特征定制单峰/双峰/圆冠起伏，彻底消灭 45° 鸟瞰裂隙！）
    for (let bi = 0; bi < domeBillows.length; bi++) {
      const [bx, by, bz, brx, bry, brz, bk] = domeBillows[bi];
      addFacetedPolyBlock(
        b, bx, by, bz, brx * sc.capScale, bry * sc.capScale, brz * sc.capScale,
        crownCenter, crownMin, crownMax, lobe++, rng,
        { kind: bk, flatMix: 0.14, useIco: bi === 1 }
      );
    }

    // 3) 柔滑弯月「阔笔水彩垂幔」：随 5 套体态呈现从低拂水长帘到高挑轻盈短瀑的丰富生态节律！
    for (let li = 0; li < limbList.length; li++) {
      const lm = limbList[li];
      const nD = lm.drapes;
      for (let di = 0; di < nD; di++) {
        const frac = nD > 1 ? di / (nD - 1) : 1.0;
        const u = lm.tStart + Math.pow(frac, 0.88) * (1.0 - lm.tStart);
        const samp = sampleLimbPt(lm.pts, u);
        const sideSign = (di % 2 === 0 ? 1 : -1);
        const isTip = di === nD - 1;
        const isCrownCap = (di === 0 || di === 1);
        const fanOff = isTip
          ? ((rng() - 0.5) * 0.34)
          : (sideSign * (0.56 + rng() * 0.44));
        const sAng = clampOutAng(samp.ang + fanOff, samp.pt);

        const rootPt = [
          samp.pt[0] + Math.cos(sAng) * wR * 0.02,
          samp.pt[1] + (isCrownCap ? wH * 0.024 : wH * 0.010),
          samp.pt[2] + Math.sin(sAng) * wR * 0.02,
        ];

        const tierRhythm = isTip ? (0.94 + rng() * 0.12) : (di % 2 === 0 ? (0.76 + rng() * 0.14) : (0.54 + rng() * 0.16));
        const rawDrop = wH * (lm.dropMin + (lm.dropMax - lm.dropMin) * tierRhythm);
        const minClearY = wH * (lm.isLead ? sc.minLeadY : sc.minBackY);
        const dropH = Math.min(rawDrop, Math.max(wH * 0.16, rootPt[1] - minClearY));

        const archOut = wR * (lm.archR * (0.86 + rng() * 0.30));
        const archUp = wH * (isCrownCap ? (0.080 + rng() * 0.024) : (0.054 + rng() * 0.020));
        const halfW = wR * sc.drapeW * (isCrownCap ? (0.122 + rng() * 0.016) : (0.100 + rng() * 0.016));
        const halfT = halfW * (0.46 + rng() * 0.06);
        const windMul = 0.70 + rng() * 0.30;
        const sideDrift = wR * (0.024 + rng() * 0.024) * sideSign;

        const isShadowTier = (di % 3 === 1 && !isTip);
        const radDist = Math.hypot(rootPt[0] - crownCenter[0], rootPt[2] - crownCenter[2]) / Math.max(0.2, wR);
        const outerBias = THREE.MathUtils.clamp(radDist * 0.70 + (lm.isLead ? 0.20 : 0.0), 0.0, 1.0);
        const kindTone = isShadowTier
          ? (1.080 + outerBias * 0.024 + rng() * 0.010)
          : (1.134 + outerBias * 0.028 + rng() * 0.010);

        addWillowWatercolorDrape(b, rootPt, sAng, {
          archOut,
          archUp,
          dropH,
          windX: breezeX * windMul,
          windZ: breezeZ * windMul,
          sideDrift,
          halfW,
          halfT,
          kind: kindTone,
          flatMix: 0.08,
        }, crownCenter, crownMin, crownMax, lobe++);
      }

      // 4) 紧贴外幕的轻盈拂风细柳丝
      const nB = lm.bars;
      for (let bi = 0; bi < nB; bi++) {
        const frac = nB > 1 ? bi / (nB - 1) : 1.0;
        const u = Math.min(0.94, lm.tStart + 0.16 + frac * (0.78 - lm.tStart));
        const samp = sampleLimbPt(lm.pts, u);
        const sideSign = (bi % 2 === 0 ? -1 : 1);
        const fanOff = frac > 0.75
          ? ((bi % 3 - 1) * 0.44 + (rng() - 0.5) * 0.20)
          : (sideSign * (0.64 + rng() * 0.42));
        const sAng = clampOutAng(samp.ang + fanOff, samp.pt);

        const rootPt = [
          samp.pt[0] + Math.cos(sAng) * wR * (0.02 + rng() * 0.03),
          samp.pt[1] + (rng() - 0.35) * wH * 0.016,
          samp.pt[2] + Math.sin(sAng) * wR * (0.02 + rng() * 0.03),
        ];

        const rhythm = (bi % 2 === 0) ? (0.96 + rng() * 0.10) : (0.68 + rng() * 0.14);
        const rawDrop = wH * (lm.dropMin + (lm.dropMax - lm.dropMin) * rhythm * 1.02);
        const minClearY = wH * (lm.isLead ? Math.max(0.12, sc.minLeadY - 0.02) : Math.max(0.18, sc.minBackY - 0.02));
        const dropH = Math.min(rawDrop, Math.max(wH * 0.16, rootPt[1] - minClearY));

        const archOut = wR * (lm.archR * (0.94 + rng() * 0.24));
        const archUp = wH * (0.026 + rng() * 0.018);
        const halfS = wR * (0.021 + rng() * 0.004);
        const windMul = 0.80 + rng() * 0.28;
        const sideDrift = wR * (0.028 + rng() * 0.024) * sideSign;
        const kindTone = (bi % 3 === 1) ? (1.086 + rng() * 0.014) : (1.138 + rng() * 0.024);

        addWillowPixelBar(b, rootPt, sAng, {
          archOut,
          archUp,
          dropH,
          windX: breezeX * windMul,
          windZ: breezeZ * windMul,
          sideDrift,
          halfS,
          kind: kindTone,
          flatMix: 0.16,
        }, crownCenter, crownMin, crownMax, lobe++);
      }
    }
  } else {
    // 原型 1 · 既有绘画块面多面体阔叶乔木（2 套经典多面体树冠 × 4 套离散变化半球树根，覆盖全校全部阔叶乔木与行道树）
    const variantIdx = Math.abs(seed) % 2;
    const rootPreset = Math.abs(seed) % 4;
    const trunkH = H * 0.31;
    const baseY  = Math.max(trunkH + R * 0.58, H * 0.62);
    const [lx, lz] = buildTwoTierTrunk(b, trunkH, R * 0.114, rng, baseY, { preset: rootPreset });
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
// 6. 全校唯一统一「既有三色手绘块� + 清新水彩淡彩晕染」主着色器�  Shader 统管全校� // =========================================================================
const WC_VERT_PARS = /* glsl */ `
attribute vec3 aCrown;
attribute vec3 aLobeN;
attribute vec3 aMeta; // x=kind(0干/0.5根/1阔叶&灌木/2松柏), y=crownH, z=lobeId
#ifdef USE_INSTANCING
  attribute vec2 aPalette; // x=palId(0..5), y=barkMode(0深梅紫棕/1浅灰褐法桐)
#endif
uniform vec2 uCzFallbackPal;
uniform float uCzHideCanopy;
uniform float uCzUltraMat;
uniform float uCzTreeLook;
varying vec3 vCzWPos;
varying vec3 vWcLocalPos;
varying vec3 vCzCrownN;
varying vec3 vCzLobeN;
varying vec3 vCzMeta;
varying vec3 vCzRoot;
varying vec2 vCzPal;
`;

const WC_VERT_PROJECT = /* glsl */ `
if ( uCzUltraMat > 0.5 && uCzTreeLook > 2.5 && aMeta.x >= 0.75 && !( aMeta.x >= 1.06 && aMeta.x <= 1.18 ) ) {
  vec3 _inDir = normalize( ( aMeta.x > 1.5 ? aLobeN : aCrown ) + vec3( 1e-4 ) );
  transformed -= _inDir * 0.24;
}
#include <project_vertex>
if ( uCzHideCanopy > 0.5 && aMeta.x >= 0.75 && !( aMeta.x >= 1.06 && aMeta.x <= 1.18 ) ) {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}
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
uniform float uCzStyleMix;
uniform float uCzUltraMat;
uniform float uCzTreeLook;
uniform sampler2D uCzCurtainTex;
uniform sampler2D uCzStrokeTex;
uniform sampler2D uCzUltraLeafTex;

float czHash21( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}

float czNoise2( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( czHash21( i ), czHash21( i + vec2( 1.0, 0.0 ) ), f.x ),
    mix( czHash21( i + vec2( 0.0, 1.0 ) ), czHash21( i + vec2( 1.0, 1.0 ) ), f.x ),
    f.y
  );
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

// 无缝圆柱方位角硬� Mipmap + 8× 各向异性预过滤采样� 00% 严格竖直零斜切、零双平面交叉糊边、零 ±π 接缝、零闪烁！）� // - angA 割缝� -X 轴，angB 割缝� +X 轴（相距 180°）；� reps 为精确正整数(1/2/3)时两者在 x=0 处模 1 完全同值同导数� // - 两路无分支同步采样后� relPos.x >= 0 择优，彻底杜� 2×2 四像素块导数跳变与接缝伪影！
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
    // 1: 落叶乔木（银杏 / 法桐）— 春季默认通透暖阳芽黄嫩绿（与国槐/垂柳拉开自然油画冷暖色差），切换秋季(uSeasonAutumn=1)自动燃为吉卜力灿金法桐！
    cSun  = mix( vec3( 0.745, 0.895, 0.175 ), vec3( 1.06,  0.895, 0.275 ), uSeasonAutumn );
    cHi   = mix( vec3( 0.545, 0.775, 0.138 ), vec3( 0.91,  0.72,  0.145 ), uSeasonAutumn );
    cLit  = mix( vec3( 0.235, 0.518, 0.148 ), vec3( 0.64,  0.415, 0.095 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.078, 0.268, 0.205 ), vec3( 0.285, 0.185, 0.142 ), uSeasonAutumn );
    cDeep = mix( vec3( 0.048, 0.194, 0.176 ), vec3( 0.205, 0.135, 0.125 ), uSeasonAutumn );
  } else if ( id < 2.5 ) {
    // 2: 落叶乔木（元宝枫）— 春季默认温润醇翠暖橄榄绿（暗腹微带清雅蓝绿，与亮黄法桐并置层次分明！），切换秋季(uSeasonAutumn=1)自动燃为吉卜力珊瑚秋枫！
    cSun  = mix( vec3( 0.595, 0.785, 0.205 ), vec3( 1.04,  0.595, 0.215 ), uSeasonAutumn );
    cHi   = mix( vec3( 0.375, 0.635, 0.172 ), vec3( 0.88,  0.41,  0.150 ), uSeasonAutumn );
    cLit  = mix( vec3( 0.155, 0.405, 0.175 ), vec3( 0.58,  0.215, 0.120 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.052, 0.212, 0.228 ), vec3( 0.245, 0.112, 0.182 ), uSeasonAutumn );
    cDeep = mix( vec3( 0.032, 0.152, 0.192 ), vec3( 0.180, 0.082, 0.152 ), uSeasonAutumn );
  } else if ( id < 3.5 ) {
    // 3: evergreen_jade 与全校松柏同色系、略浅一度的清润苍翠绿（既比原深墨绿浅、又绝不发薄荷白，与松树和谐统一！）
    cSun  = vec3( 0.365, 0.645, 0.145 );
    cHi   = vec3( 0.222, 0.490, 0.128 );
    cLit  = vec3( 0.105, 0.338, 0.125 );
    cShd  = vec3( 0.045, 0.198, 0.118 );
    cDeep = vec3( 0.024, 0.132, 0.095 );
  } else if ( id < 4.5 ) {
    // 4: pine_deep 沉稳苍翠重色松柏（恢复经典重色压阵，与亮绿阔叶/草坪拉开醇厚明暗层次！）
    cSun  = vec3( 0.205, 0.430, 0.130 );
    cHi   = vec3( 0.128, 0.320, 0.112 );
    cLit  = vec3( 0.052, 0.195, 0.105 );
    cShd  = vec3( 0.018, 0.096, 0.092 );
    cDeep = vec3( 0.009, 0.056, 0.064 );
  } else if ( id < 5.5 ) {
    // 5: blossom_pink 春季海棠花开（仅绿园湖畔/南门少量点缀树使用）— 迎光粉白、中段柔粉、暗腹带一点清雅青绿叶影，保持水彩块面明暗节奏
    cSun  = vec3( 1.000, 0.880, 0.905 );
    cHi   = vec3( 0.975, 0.705, 0.775 );
    cLit  = vec3( 0.860, 0.505, 0.615 );
    cShd  = vec3( 0.395, 0.325, 0.385 );
    cDeep = vec3( 0.205, 0.215, 0.240 );
  } else {
    // 6: willow_tender 滨水垂柳专属鲜润水彩嫩柳绿（向阳暖芽金绿 → 鲜活嫩柳翠 → 春溪碧玉绿 → 水彩清澈青翠暗影 → 靛蓝深腹！）
    cSun  = mix( vec3( 0.810, 0.912, 0.232 ), vec3( 1.035, 0.905, 0.272 ), uSeasonAutumn );
    cHi   = mix( vec3( 0.525, 0.802, 0.182 ), vec3( 0.885, 0.720, 0.155 ), uSeasonAutumn );
    cLit  = mix( vec3( 0.238, 0.595, 0.182 ), vec3( 0.615, 0.435, 0.108 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.078, 0.332, 0.215 ), vec3( 0.278, 0.194, 0.132 ), uSeasonAutumn );
    cDeep = mix( vec3( 0.036, 0.178, 0.178 ), vec3( 0.170, 0.124, 0.108 ), uSeasonAutumn );
  }
}

vec4 wcSampleCartoonLeafTri( vec3 wp, vec3 nAbs, float freq ) {
  vec3 w = pow( max( nAbs, vec3( 0.001 ) ), vec3( 6.0 ) );
  w /= ( w.x + w.y + w.z );
  // 侧面全部 -wp.y 重力垂挂映射：确保每一片圆润卡通小叶在树冠与灌木侧面都自然朝下叠压铺满�
  vec4 tx = texture2D( uCzUltraLeafTex, vec2( wp.z, -wp.y ) * freq );
  vec4 ty = texture2D( uCzUltraLeafTex, wp.xz * freq );
  vec4 tz = texture2D( uCzUltraLeafTex, vec2( wp.x, -wp.y ) * freq );
  return tx * w.x + ty * w.y + tz * w.z;
}

void wcGetUltraCartoonPal( float id, out vec3 cCrev, out vec3 cShd, out vec3 cMid, out vec3 cSun ) {
  if ( id < 0.5 ) {
    // 0: 阔叶主行道树 � 《星布谷地》清新哑光卡通绿（深翠叠叶投影缝 � 浓郁森绿 � 苹果� � 奶油嫩绿向阳叶尖�
    cCrev = vec3( 0.048, 0.180, 0.068 );
    cShd  = vec3( 0.115, 0.340, 0.102 );
    cMid  = vec3( 0.270, 0.568, 0.145 );
    cSun  = vec3( 0.540, 0.775, 0.195 );
  } else if ( id < 1.5 ) {
    // 1: 银杏 / 法桐 � 春清新嫩芽苹果绿 / 秋奶油鎏�
    cCrev = mix( vec3( 0.058, 0.198, 0.065 ), vec3( 0.245, 0.132, 0.042 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.142, 0.372, 0.100 ), vec3( 0.495, 0.285, 0.062 ), uSeasonAutumn );
    cMid  = mix( vec3( 0.322, 0.620, 0.148 ), vec3( 0.825, 0.565, 0.105 ), uSeasonAutumn );
    cSun  = mix( vec3( 0.610, 0.820, 0.215 ), vec3( 1.000, 0.885, 0.265 ), uSeasonAutumn );
  } else if ( id < 2.5 ) {
    // 2: 元宝� � 春温润草� / 秋珊瑚暖橘红
    cCrev = mix( vec3( 0.052, 0.175, 0.072 ), vec3( 0.225, 0.068, 0.065 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.125, 0.322, 0.108 ), vec3( 0.475, 0.155, 0.095 ), uSeasonAutumn );
    cMid  = mix( vec3( 0.280, 0.542, 0.152 ), vec3( 0.815, 0.285, 0.145 ), uSeasonAutumn );
    cSun  = mix( vec3( 0.530, 0.735, 0.212 ), vec3( 1.000, 0.585, 0.245 ), uSeasonAutumn );
  } else if ( id < 3.5 ) {
    // 3: 广玉� & 圆润灌木（与绿篱 CAMPUS_HEDGE_MAT 100% 同源对齐！）
    cCrev = vec3( 0.055, 0.190, 0.068 );
    cShd  = vec3( 0.118, 0.345, 0.102 );
    cMid  = vec3( 0.265, 0.565, 0.142 );
    cSun  = vec3( 0.505, 0.745, 0.188 );
  } else if ( id < 4.5 ) {
    // 4: 松柏 � 醇厚卡通松�
    cCrev = vec3( 0.028, 0.112, 0.065 );
    cShd  = vec3( 0.068, 0.222, 0.098 );
    cMid  = vec3( 0.152, 0.382, 0.135 );
    cSun  = vec3( 0.345, 0.578, 0.190 );
  } else if ( id < 5.5 ) {
    // 5: 春季海棠/樱花 � 绿叶基底 + 表面点缀星布谷地五瓣粉花�
    cCrev = vec3( 0.048, 0.180, 0.068 );
    cShd  = vec3( 0.115, 0.340, 0.102 );
    cMid  = vec3( 0.270, 0.568, 0.145 );
    cSun  = vec3( 0.540, 0.775, 0.195 );
  } else {
    // 6: 滨水垂柳 — 通透嫩柳芽绿（春季轻盈亮嫩绿 / 秋季浅金柳丝）
    cCrev = mix( vec3( 0.052, 0.215, 0.082 ), vec3( 0.230, 0.140, 0.048 ), uSeasonAutumn );
    cShd  = mix( vec3( 0.135, 0.395, 0.118 ), vec3( 0.465, 0.310, 0.072 ), uSeasonAutumn );
    cMid  = mix( vec3( 0.335, 0.655, 0.165 ), vec3( 0.795, 0.595, 0.125 ), uSeasonAutumn );
    cSun  = mix( vec3( 0.645, 0.855, 0.225 ), vec3( 0.990, 0.895, 0.270 ), uSeasonAutumn );
  }
}

vec3 wcShadeUltraCartoon( vec3 instTint, vec3 viewN, vec3 viewPos ) {
  float kind = vCzMeta.x;
  float palId = vCzPal.x;
  float h = vCzMeta.y;
  vec3 sDir = normalize( uCzSun );
  vec3 toCam = cameraPosition - vCzWPos;
  float camD = length( toCam );
  vec3 vDir = isOrthographic
    ? normalize( vec3( viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2] ) )
    : ( toCam / max( camD, 1e-4 ) );
  float nearD = 1.0 - smoothstep( 28.0, 115.0, camD );
  float treeSeed = czHash21( floor( vCzRoot.xz * 0.5 ) + vec2( 17.3, 41.9 ) );

  vec3 outCol;
  float litVal = 0.5;

  // 1) 原版树干与树根（100% 保持原模型形状！升级为温润哑光烤栗子卡通木� + 冠下接触阴影，零塑料反光�
  if ( kind < 0.75 ) {
    vec3 n = normalize( vCzLobeN );
    float isPale = step( 0.5, vCzPal.y );
    float isRoot = step( 0.25, kind );
    vec3 bShd = mix( vec3( 0.155, 0.088, 0.064 ), vec3( 0.208, 0.132, 0.094 ), isPale );
    vec3 bMid = mix( vec3( 0.295, 0.178, 0.118 ), vec3( 0.375, 0.248, 0.168 ), isPale );
    vec3 bLit = mix( vec3( 0.435, 0.275, 0.172 ), vec3( 0.515, 0.365, 0.242 ), isPale );
    vec3 trRel = vCzWPos - vCzRoot;
    float trunkY = max( 0.0, trRel.y );
    float ang01 = atan( trRel.z, trRel.x ) * 0.15915494309 + 0.5;
    float softTone = ( czNoise2( vec2( ( trRel.x * 0.72 + trRel.z * 0.69 ) * 1.4 + treeSeed * 7.3, trunkY * 0.85 ) ) - 0.5 ) * 0.11;
    float ndl = dot( n, sDir );
    float isStepCap = step( 0.65, n.y ) * ( 1.0 - isRoot );
    litVal = clamp( ndl * 0.54 + 0.46 + softTone + isStepCap * 0.16, 0.0, 1.0 );
    vec3 bc = mix( bShd, bMid, smoothstep( 0.08, 0.52, litVal ) );
    bc = mix( bc, bLit, smoothstep( 0.52, 0.92, litVal ) );

    float uLineVis = ( 1.0 - smoothstep( 16.0, 42.0, camD ) ) * ( 1.0 - isStepCap ) * ( 1.0 - isRoot * 0.85 ) * smoothstep( 0.04, 0.10, length( trRel.xz ) );
    if ( uLineVis > 0.01 ) {
      float uCol = ang01 * 24.0;
      float cId = mod( floor( uCol ), 24.0 );
      float cFrac = fract( uCol );
      float cH = czHash21( vec2( cId + treeSeed * 37.0, 3.17 ) );
      float yCoord = trunkY * ( 0.74 + cH * 0.90 ) + cH * 15.7;
      float sId = floor( yCoord );
      float sF = fract( yCoord );
      float sH1 = czHash21( vec2( cId + treeSeed * 53.0, sId + 11.3 ) );
      float sH2 = czHash21( vec2( cId * 1.7 + 7.1, sId * 2.3 + treeSeed * 19.0 ) );
      float ctr = 0.20 + sH2 * 0.60 + sin( trunkY * 2.2 + sH1 * 6.28 ) * 0.032;
      float halfW = 0.048 + fract( sH1 * 7.3 ) * 0.026;
      float aa = max( 0.034, camD * 0.0046 );
      float xM = 1.0 - smoothstep( halfW, halfW + aa, abs( cFrac - ctr ) );
      float y0 = 0.08 + fract( sH2 * 5.1 ) * 0.24;
      float y1 = min( 0.94, y0 + 0.26 + fract( sH1 * 3.7 ) * 0.44 );
      float yM = smoothstep( y0, y0 + 0.09, sF ) * ( 1.0 - smoothstep( y1 - 0.09, y1, sF ) );
      float stroke = step( 0.52, sH1 ) * xM * yM * uLineVis;
      bc = mix( bc, bc * 0.76, stroke * 0.56 );
    }

    float crownHangAO = mix( 1.0, 0.58, smoothstep( 0.48, 0.96, h ) * ( 1.0 - isRoot ) );
    float footAO = mix( 0.84, 1.0, smoothstep( -0.02, 0.36, trunkY ) );
    outCol = bc * crownHangAO * footAO;

    vec3 litEnv = mix( vec3( 1.04, 1.01, 0.94 ), mix( vec3( 1.0 ), uSunTint * 1.30, 0.74 ), uSunsetFactor );
    vec3 shdEnv = mix( vec3( 0.84, 0.89, 1.05 ), vec3( 0.76, 0.74, 1.06 ), uSunsetFactor );
    vec3 res = outCol * mix( vec3( 0.095, 0.125, 0.215 ), mix( shdEnv, litEnv, smoothstep( 0.14, 0.76, litVal ) ), uDayFactor );
    return res;
  }

  // 2) 原版树冠 & 原版灌木球（100% 保留原有形状！表面铺满《星布谷地》一片一片圆润卡通叠叶！�
  bool isConifer = kind > 1.5;
  float isShrubProto = clamp(
    step( 1.20, kind ) * ( 1.0 - step( 1.50, kind ) ) +
    step( 2.5, palId ) * ( 1.0 - step( 3.5, palId ) ) * step( 17.5, vCzMeta.z ),
    0.0, 1.0
  );
  vec3 nL = normalize( vCzLobeN );
  vec3 nC = isConifer ? nL : normalize( vCzCrownN );
  // 柔滑宏观法线：完全保留原树体块与凹缝层次，同时消除生硬多边形折棱，让一片片卡通叶子平滑铺满整棵树�
  vec3 nMacro = isConifer ? normalize( nL * 0.72 + vec3( 0.0, 0.28, 0.0 ) ) : normalize( nC * 0.68 + nL * 0.32 );
  float tuck = isConifer ? 0.0 : ( 1.0 - smoothstep( 0.14, 0.78, dot( nL, nC ) ) );

  // 局部三平面重力垂挂采样《星布谷地》一片一片圆润叠叶贴图（树冠叶片� 0.30m，灌木叶片约 0.18m 对齐绿篱！）
  float leafFreq = isShrubProto > 0.5 ? 0.80 : ( isConifer ? 0.58 : 0.48 );
  vec3 sampleP = ( vCzWPos - vCzRoot ) + vec3( treeSeed * 3.7, 0.0, vCzMeta.z * 0.41 );
  vec4 lf = wcSampleCartoonLeafTri( sampleP, abs( nMacro ), leafFreq );

  // 每一片圆润卡通叶拥有独立枕形凸起法线，单独响� 3D 太阳光！
  vec3 upRef = abs( nMacro.y ) < 0.90 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
  vec3 tU = normalize( cross( upRef, nMacro ) );
  vec3 tV = cross( nMacro, tU );
  vec2 ln = ( lf.rg * 2.0 - 1.0 ) * ( 0.66 * ( 0.42 + 0.58 * nearD ) );
  vec3 nLeaf = normalize( nMacro + tU * ln.x + tV * ln.y );

  float ndlMacro = dot( nMacro, sDir );
  float ndlLeaf = dot( nLeaf, sDir );
  float softLit = clamp( ( ndlMacro * 0.54 + ndlLeaf * 0.46 ) * 0.56 + 0.48, 0.0, 1.0 );

  // 核心质感：每片圆润小叶的饱满凸面 + 下缘清晰深翠压影（lf.b），远近皆清晰读出「一片一片铺满表面」！
  float leafRelief = mix( 0.56, 1.24, lf.b );
  float crevAO = clamp( ( 1.0 - tuck * 0.46 ) * ( 0.68 + 0.34 * h ) * ( 0.74 + 0.26 * clamp( nMacro.y * 0.5 + 0.5, 0.0, 1.0 ) ), 0.24, 1.0 );
  litVal = clamp( softLit * mix( 1.0, leafRelief, 0.68 + 0.24 * nearD ) * crevAO, 0.0, 1.0 );

  vec3 cCrev, cShd, cMid, cSun;
  wcGetUltraCartoonPal( palId, cCrev, cShd, cMid, cSun );
  vec3 col = mix( cCrev, cShd, smoothstep( 0.06, 0.32, litVal ) );
  col = mix( col, cMid, smoothstep( 0.28, 0.60, litVal ) );
  col = mix( col, cSun, smoothstep( 0.58, 0.90, litVal ) );
  // 每片向阳小叶圆润顶缘的清新亮边提�
  col += cSun * lf.a * 0.11 * smoothstep( 0.26, 0.82, litVal ) * ( 0.45 + 0.55 * nearD );

  // 春季海棠/樱花树（palId=5）：在绿叶表面点缀可爱的五瓣粉红小花与黄花蕊！
  if ( palId > 4.5 && palId < 5.5 ) {
    vec2 fCell = floor( sampleP.xz * 1.15 + vec2( sampleP.y * 0.95 ) );
    vec2 fLocal = fract( sampleP.xz * 1.15 + vec2( sampleP.y * 0.95 ) ) * 2.0 - 1.0;
    float fRnd = czHash21( fCell + vec2( 3.1, 7.7 ) );
    if ( fRnd > 0.68 ) {
      float fr = length( fLocal );
      float fang = atan( fLocal.y, fLocal.x ) + fRnd * 6.28;
      float petal = 0.52 + 0.20 * cos( fang * 5.0 );
      float fMask = 1.0 - smoothstep( petal - 0.08, petal + 0.04, fr );
      float cMask = 1.0 - smoothstep( 0.14, 0.22, fr );
      vec3 flCol = mix( vec3( 0.98, 0.68, 0.77 ), vec3( 1.00, 0.90, 0.93 ), smoothstep( 0.20, 0.60, fr ) );
      flCol = mix( flCol, vec3( 0.98, 0.82, 0.24 ), cMask ) * ( 0.78 + 0.28 * softLit );
      col = mix( col, flCol, fMask );
    }
  }

  vec3 ecoVar = mix( vec3( 0.95, 1.03, 0.95 ), vec3( 1.05, 0.99, 0.91 ), treeSeed );
  // 作为 3D 动森曲面叠叶背后的「深幽森绿暗影内芯」（绝不发黄发褐！），让叶片缝隙呈现出星布谷地般的深邃阴影层次！
  col *= instTint * ecoVar * vec3( 0.28, 0.36, 0.30 );

  // 柔和丝绒暖阳边光 + 夕阳逆光透亮暖边（让黄昏逆光下的每一片小叶依然清晰通透！�
  float ndv = clamp( dot( nMacro, vDir ), 0.001, 1.0 );
  float rimF = pow( 1.0 - ndv, 2.3 ) * smoothstep( -0.45, 0.65, ndlMacro );
  float backSun = pow( clamp( dot( vDir, -sDir ), 0.0, 1.0 ), 2.4 );
  vec3 rimCol = mix( cSun * 0.36 + vec3( 0.08, 0.18, 0.04 ), vec3( 0.92, 0.54, 0.16 ), uSunsetFactor );
  col += rimCol * ( rimF * 0.46 + backSun * pow( 1.0 - ndv, 1.9 ) * 0.48 ) * crevAO * uDayFactor;

  // 夕阳地面暖反光补亮树冠下腹，告别发黑脏块
  float gndBounce = clamp( -nMacro.y * 0.6 + 0.4, 0.0, 1.0 ) * ( 1.0 - litVal );
  col += mix( vec3( 0.020, 0.040, 0.022 ), vec3( 0.140, 0.075, 0.030 ), uSunsetFactor ) * gndBounce * uDayFactor;

  // 冬雪顶帽
  if ( uSnowAmount > 0.01 && vCzWPos.x < 1050.0 ) {
    float snTop = smoothstep( 0.20, 0.56, nLeaf.y + ( h - 0.42 ) * 0.18 ) * uSnowAmount;
    vec3 snCol = mix( vec3( 0.79, 0.82, 0.99 ), vec3( 1.00, 0.99, 0.93 ), softLit );
    col = mix( col, snCol, clamp( snTop * 0.94, 0.0, 0.95 ) );
  }

  vec3 litEnv = mix( vec3( 1.04, 1.02, 0.95 ), mix( vec3( 1.0 ), uSunTint * 1.30, 0.74 ), uSunsetFactor );
  vec3 shdEnv = mix( vec3( 0.86, 0.92, 1.06 ), vec3( 0.92, 0.86, 1.08 ), uSunsetFactor );
  vec3 dayEnv = mix( shdEnv, litEnv, smoothstep( 0.14, 0.76, litVal ) );
  vec3 res = col * mix( vec3( 0.075, 0.115, 0.205 ), dayEnv, uDayFactor );

  // 夜景路灯与聚光灯柔和受光
  vec3 vn = normalize( viewN );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight uPl;
    vec3 uPacc = vec3( 0.0 );
    float uPn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -viewPos, uPl );
      uPn = max( 0.0, dot( vn, uPl.direction ) * 0.65 + 0.35 );
      uPacc += uPl.color * ( uPn > 1e-4 ? ( 0.55 * pow( uPn, 0.85 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    res += col * RECIPROCAL_PI * uPacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight uSl;
    vec3 uSacc = vec3( 0.0 );
    float uSn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -viewPos, uSl );
      uSn = max( 0.0, dot( vn, uSl.direction ) * 0.65 + 0.35 );
      uSacc += uSl.color * ( uSn > 1e-4 ? ( 0.58 * pow( uSn, 0.85 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    res += col * RECIPROCAL_PI * uSacc;
  #endif
  return res;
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

  // 1) 树干、半球树根与青翠分节竹竿着色（kind 0.56..0.72 专属青翠竹竿与淡黄绿竹节环，绝不发棕！）
  if ( kind < 0.75 ) {
    vec3 n = normalize( vCzLobeN );
    float isBambooCulm = step( 0.56, kind ) * ( 1.0 - step( 0.72, kind ) );
    if ( isBambooCulm > 0.5 ) {
      float isBambooNode = step( 0.64, kind );
      float bH = clamp( vCzMeta.y, 0.0, 1.0 );
      float ndlB = dot( n, uCzSun );
      float bLit = smoothstep( -0.32, 0.56, ndlB );
      litWeight = bLit;
      vec3 cBotShd = vec3( 0.042, 0.165, 0.108 );
      vec3 cTopShd = vec3( 0.075, 0.255, 0.125 );
      vec3 cBotLit = vec3( 0.125, 0.365, 0.128 );
      vec3 cTopLit = vec3( 0.265, 0.565, 0.162 );
      vec3 culmCol = mix( mix( cBotShd, cTopShd, bH ), mix( cBotLit, cTopLit, bH ), bLit );
      vec3 nodeCol = mix( vec3( 0.245, 0.435, 0.185 ), vec3( 0.615, 0.785, 0.335 ), bLit );
      vec3 bRes = mix( culmCol, nodeCol, isBambooNode );
      float gFade = smoothstep( -0.02, 0.35, max( 0.0, vCzWPos.y - vCzRoot.y ) );
      bRes *= mix( 0.78, 1.0, gFade );
      outCol = bRes * instTint;
    } else {
    float isPale = step( 0.5, vCzPal.y );
    float isWillowBark = step( 0.08, kind ) * ( 1.0 - step( 0.22, kind ) );
    float isRoot = step( 0.25, kind );
    float tSeed = czHash21( floor( vCzRoot.xz * 0.45 ) + vec2( 13.7, 29.3 ) );
    vec3 trRel = vCzWPos - vCzRoot;
    float trunkY = max( 0.0, trRel.y );
    float trDiag = ( trRel.x * 0.72 + trRel.z * 0.69 ) * 1.55 + tSeed * 9.3;

    // 轻量化 2 次 2D 柔色微晕（克制冷暖振幅，仅留一丝不枯燥的木质水彩呼吸感）
    float pool1 = czNoise2( vec2( trDiag * 0.72, trunkY * 0.78 + tSeed * 4.7 ) );
    float pool2 = czNoise2( vec2( trDiag * 1.45 + pool1 * 0.55, trunkY * 1.35 - pool1 * 0.35 ) + vec2( 4.1, 8.7 ) );
    float wash = clamp( pool1 * 0.65 + pool2 * 0.35, 0.0, 1.0 );

    // 统一清润暖木色盘（线性空间）— 老柳树干与全校乔木同源对齐（仅微调古木灰褐温润倾向与冠内微影，不再额外叠加粗重条纹！）
    vec3 dLitWarm = mix( vec3( 0.478, 0.298, 0.168 ), vec3( 0.452, 0.292, 0.184 ), isWillowBark );
    vec3 dLitCool = mix( vec3( 0.348, 0.218, 0.142 ), vec3( 0.322, 0.216, 0.156 ), isWillowBark );
    vec3 dShdWarm = mix( vec3( 0.194, 0.120, 0.086 ), vec3( 0.178, 0.124, 0.104 ), isWillowBark );
    vec3 dShdCool = mix( vec3( 0.136, 0.092, 0.082 ), vec3( 0.120, 0.092, 0.098 ), isWillowBark );

    vec3 pLitWarm = vec3( 0.548, 0.468, 0.362 );
    vec3 pLitCool = vec3( 0.436, 0.388, 0.320 );
    vec3 pShdWarm = vec3( 0.258, 0.222, 0.192 );
    vec3 pShdCool = vec3( 0.194, 0.178, 0.174 );

    vec3 bLit = mix( mix( dLitCool, dLitWarm, smoothstep( 0.18, 0.82, wash ) ),
                     mix( pLitCool, pLitWarm, smoothstep( 0.18, 0.82, wash ) ), isPale * ( 1.0 - isWillowBark ) );
    vec3 bShd = mix( mix( dShdCool, dShdWarm, smoothstep( 0.18, 0.82, pool2 ) ),
                     mix( pShdCool, pShdWarm, smoothstep( 0.18, 0.82, pool2 ) ), isPale * ( 1.0 - isWillowBark ) );

    float ndl = dot( n, uCzSun );
    float isStepCap = step( 0.65, n.y ) * ( 1.0 - isRoot ) * ( 1.0 - isWillowBark );
    float lit = max( smoothstep( -0.34, 0.54, ndl + ( pool1 - 0.5 ) * 0.18 ), isStepCap * 0.70 );
    litWeight = lit;
    vec3 bc = mix( bShd, bLit, lit );

    // 老柳仅保留克制温润的明暗交界水彩晕边与高枝入冠柔影（树皮装饰细线 100% 统一走下方全校同源 26+20 极细木纹！）
    if ( isWillowBark > 0.5 ) {
      float wbTerm = 4.0 * lit * ( 1.0 - lit );
      bc = mix( bc, bc * vec3( 0.92, 0.90, 1.03 ), wbTerm * 0.16 );
      float boughShd = smoothstep( 0.50, 0.94, vCzMeta.y );
      bc *= mix( vec3( 1.0 ), vec3( 0.62, 0.68, 0.74 ), boughShd * 0.52 );
    }

    // 轻柔暖阳纸面微提亮（让柱面有一点点温润水彩起伏，不枯燥也不抢眼）
    vec3 softGlow = mix( vec3( 0.525, 0.340, 0.192 ), vec3( 0.600, 0.515, 0.392 ), isPale );
    bc = mix( bc, softGlow, smoothstep( 0.54, 0.86, wash ) * lit * 0.18 );

    // 极细不规则竖向手绘装饰木纹（全校所有乔木与垂柳 100% 统一：无缝 26 列极细主丝 + 20 列稀疏受光细丝，无 dFdx 导数块，随距平滑淡出零闪烁！）
    float trCamD = length( viewPos );
    float radXZ = max( length( trRel.xz ), isWillowBark * 0.16 );
    float lineVis = ( 1.0 - smoothstep( 16.0, 44.0, trCamD ) ) * ( 1.0 - isStepCap ) * ( 1.0 - isRoot * 0.90 ) * smoothstep( 0.04, 0.10, radXZ );
    if ( lineVis > 0.01 ) {
      float ang01 = isWillowBark > 0.5
        ? ( atan( vCzCrownN.z, vCzCrownN.x ) * 0.15915494309 + 0.5 )
        : ( atan( trRel.z, trRel.x ) * 0.15915494309 + 0.5 );
      // 层 A：26 列极细深栗断续竖线（纤细如插画细描，不规则列内偏移 + 随机长度 + 轻微波浪）
      float uA = ang01 * 26.0;
      float cA = mod( floor( uA ), 26.0 );
      float fA = fract( uA );
      float cHA = czHash21( vec2( cA + tSeed * 37.0, 3.17 ) );
      float yCA = trunkY * ( 0.78 + cHA * 0.96 ) + cHA * 17.3;
      float sA = floor( yCA );
      float syA = fract( yCA );
      float sHA1 = czHash21( vec2( cA + tSeed * 53.0, sA + 11.7 ) );
      float sHA2 = czHash21( vec2( cA * 1.7 + 7.3, sA * 2.3 + tSeed * 19.0 ) );
      float ctrA = 0.20 + sHA2 * 0.60 + sin( trunkY * 2.3 + sHA1 * 6.28 ) * 0.030;
      float hwA = 0.038 + fract( sHA1 * 7.3 ) * 0.022;
      float aaA = max( 0.030, trCamD * 0.0044 );
      float xMA = 1.0 - smoothstep( hwA, hwA + aaA, abs( fA - ctrA ) );
      float y0A = 0.06 + fract( sHA2 * 5.1 ) * 0.24;
      float y1A = min( 0.94, y0A + 0.24 + fract( sHA1 * 3.7 ) * 0.46 );
      float yMA = smoothstep( y0A, y0A + 0.09, syA ) * ( 1.0 - smoothstep( y1A - 0.09, y1A, syA ) );
      float darkLine = step( 0.48, sHA1 ) * xMA * yMA * lineVis;

      // 层 B：20 列稀疏细长受光暖丝（打破单一暗线，更像插画木质细描）
      float uB = ang01 * 20.0 + 0.37;
      float cB = mod( floor( uB ), 20.0 );
      float fB = fract( uB );
      float cHB = czHash21( vec2( cB + tSeed * 29.0, 19.41 ) );
      float yCB = trunkY * ( 0.62 + cHB * 0.72 ) + cHB * 23.1;
      float sB = floor( yCB );
      float syB = fract( yCB );
      float sHB1 = czHash21( vec2( cB + tSeed * 41.0, sB + 5.9 ) );
      float sHB2 = czHash21( vec2( cB * 2.1 + 3.7, sB * 1.9 + tSeed * 13.0 ) );
      float ctrB = 0.22 + sHB2 * 0.56 + sin( trunkY * 1.8 + sHB1 * 6.28 ) * 0.026;
      float hwB = 0.034 + fract( sHB1 * 6.1 ) * 0.018;
      float aaB = max( 0.028, trCamD * 0.0042 );
      float xMB = 1.0 - smoothstep( hwB, hwB + aaB, abs( fB - ctrB ) );
      float y0B = 0.10 + fract( sHB2 * 4.3 ) * 0.22;
      float y1B = min( 0.92, y0B + 0.22 + fract( sHB1 * 5.3 ) * 0.38 );
      float yMB = smoothstep( y0B, y0B + 0.09, syB ) * ( 1.0 - smoothstep( y1B - 0.09, y1B, syB ) );
      float hiLine = step( 0.64, sHB1 ) * xMB * yMB * lineVis * smoothstep( 0.28, 0.78, lit );

      vec3 lineDarkCol = bc * vec3( 0.74, 0.70, 0.68 );
      vec3 lineHiCol = bc * vec3( 1.14, 1.11, 1.06 ) + vec3( 0.020, 0.013, 0.006 );
      bc = mix( bc, lineDarkCol, darkLine * mix( 0.42, 0.58, lit ) );
      bc = mix( bc, lineHiCol, hiLine * 0.46 );
    }

    // 柔和接地暖土压影（仅贴地 0..0.32m 微压，彻底告别高饱和绿苔染！）
    float hBase = smoothstep( -0.02, 0.32, trunkY );
    vec3 earthFoot = mix( vec3( 0.165, 0.118, 0.088 ), vec3( 0.245, 0.215, 0.185 ), isPale );
    bc = mix( mix( bc * 0.87, earthFoot, 0.10 ), bc, hBase );

    // 冠下微柔过渡阴影（仅作用主干上部，不影响根部）
    float collarStr = uCzUltraMat > 0.5 ? 0.26 : 0.18;
    float uCollar = smoothstep( 2.2, 4.4, trunkY ) * ( 1.0 - isRoot );
    bc *= mix( 1.0, 1.0 - collarStr, uCollar * uCollar );

    // 邻树极克制自然木色微差（±5%，协调不杂乱）
    bc *= mix( vec3( 0.96, 0.97, 1.01 ), vec3( 1.05, 1.01, 0.96 ), tSeed );
    outCol = bc;
    }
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

      float isShrubProto = clamp(
        step( 1.20, kind ) * ( 1.0 - step( 1.50, kind ) ) +
        step( 2.5, palId ) * ( 1.0 - step( 3.5, palId ) ) * step( 17.5, vCzMeta.z ),
        0.0, 1.0
      );
      float isWillowProto = step( 1.06, kind ) * ( 1.0 - step( 1.18, kind ) );
      float isBambooLeaf  = step( 0.80, kind ) * ( 1.0 - step( 0.96, kind ) );
      float tuck = 1.0 - smoothstep( 0.14, 0.72, dot( nL, nC ) );
      float litCore = ndl * 0.76 + n.y * 0.24 + ( h - 0.48 ) * 0.10 - tuck * 0.135;
      float litEff = litCore;

      const float T_HI = 0.58;
      const float T_LO = 0.48;

      // 亮顶清透暖阳块面光斑（纯清透亮绿顶面，严格保持 v0.1.2 比例！）
      vec3 spotSun = normalize( vec3( uCzSun.x * 0.56, max( 0.80, uCzSun.y ), uCzSun.z * 0.56 ) );
      float facetSun = dot( nL, spotSun );
      float dapplePool = wcNoise3( vWcLocalPos * 0.92 + vec3( vCzMeta.z * 1.7 ) ) * 0.65
                       + wcNoise3( vWcLocalPos * 1.95 + vec3( 4.1, 7.3, 2.9 ) ) * 0.35;
      float spotScore = facetSun * 0.66 + dapplePool * 0.48 + h * 0.15 + isShrubProto * 0.12;
      float sunSpotMask = smoothstep( 0.85, 0.93, spotScore );

      vec3 hiCol = mix( cHi, cSun, sunSpotMask * 0.88 )
                 * mix( vec3( 0.97, 0.99, 1.02 ), vec3( 1.04, 1.02, 0.96 ), clamp( wash + 0.55 + h * 0.18, 0.0, 1.0 ) );

      // 暗面五大调子（明暗交界重影 + 清澈青蓝暗腹 + 柔和背光反光切面，与 v0.1.2 完全一致！）
      float belowDistAll = clamp( ( T_LO - litEff ) / 0.58, 0.0, 1.0 );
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

      // ① 灌木专属复刻最早【顶部放射状叶纹 + 双层垂挂竖向浅绿手绘叶笔触】，阔叶乔木 100% 保持原经典垂挂锯齿帘幕！
      vec3 litMid = cLit * ( 1.0 + wash * 0.06 );
      vec3 col;
      if ( isShrubProto > 0.5 ) {
        // 1:1 复刻最早经典双层多瓣手绘灌木画风（更清亮鲜活的纯正草翠绿！）：
        // 顶部自顶心向外辐射的修长嫩绿叶纹 + 饱满鲜翠绿主体（零发白薄荷感）+ 侧面垂挂清晰纤长浅绿叶条！
        vec3 sCovTop  = czSampleCyl( uCzStrokeTex, relPos, 2.0, 0.13, h * 0.55 );
        vec3 sCovSide = czSampleCyl( uCzStrokeTex, relPos, 2.0, 0.59, relPos.y * 0.22 );
        vec3 cCov     = czSampleCyl( uCzCurtainTex, relPos, 2.0, 0.07, clamp( ( litCore + wash * 0.05 - 0.22 ) / 0.52, 0.004, 0.996 ) );

        // 鲜润立体层次基底（上冠向阳鲜翠、中下叶团清朗深翠、瓣间轻 tucked 叠影，杜绝死黑也不发奶白！）
        float domeLit = clamp( n.y * 0.54 + 0.38 + ndl * 0.26 + ( h - 0.45 ) * 0.28 - tuck * 0.22, 0.0, 1.0 );
        vec3 baseGreen = mix( cDeep, cShd, smoothstep( 0.10, 0.52, domeLit ) );
        baseGreen = mix( baseGreen, cLit, smoothstep( 0.46, 0.88, domeLit ) * 0.85 );
        baseGreen = mix( baseGreen, cHi, clamp( cCov.r * 0.45 * smoothstep( 0.52, 0.90, h ), 0.0, 1.0 ) );

        // 顶冠清晰修长放射状嫩绿手绘叶条（自顶心向外自然辐射垂挂过肩，1:1 复刻原画风！）
        float radPole = smoothstep( 0.02, 0.12, length( relPos.xz ) );
        float topRadMask = smoothstep( 0.40, 0.84, h ) * radPole;
        float topStreakA = max( sCovTop.r, sCovTop.b ) * topRadMask;
        float topStreakB = sCovTop.g * smoothstep( 0.58, 0.92, h ) * radPole;
        float apexGlow   = ( 1.0 - smoothstep( 0.03, 0.16, length( relPos.xz ) ) ) * smoothstep( 0.82, 0.98, h );

        // 上下双层侧面修长竖向浅绿手绘叶条（鲜明通透，与丰富翠绿底色拉开清晰质感！）
        float sideFade = ( 1.0 - smoothstep( 0.72, 0.94, abs( nL.y ) ) ) * radPole;
        float sideStrHi  = max( sCovSide.r, sCovSide.g ) * smoothstep( 0.42, 0.78, h ) * sideFade;
        float sideStrMid = max( sCovSide.g, sCovSide.b ) * ( 1.0 - smoothstep( 0.44, 0.62, h ) ) * sideFade;

        col = mix( baseGreen, cLit * 1.18, clamp( sideStrMid * 0.90, 0.0, 1.0 ) );
        col = mix( col, cHi, clamp( max( topStreakA * 0.92, sideStrHi * 0.86 ), 0.0, 1.0 ) );
        col = mix( col, cSun, clamp( max( topStreakB * 0.86, apexGlow * 0.60 ), 0.0, 1.0 ) );
        col *= ( 1.0 + wash * 0.05 );
        litWeight = clamp( domeLit * 0.62 + max( topStreakA, sideStrHi ) * 0.38, 0.0, 1.0 );
      } else if ( isWillowProto > 0.5 ) {
        // ② 水彩像素风「阔笔水彩垂柳幕」v4.4 专属着色（100% 接入全校水彩核心语言：uCzCurtainTex 竖向水彩晕染垂挂锯齿边界 + uCzStrokeTex 竖向手绘垂柳叶笔触 + 清澈青蓝暗腹 + 梢尖暖阳水彩透光，0 闪烁！）：
        vec3 wSun = normalize( vec3( uCzSun.x * 0.46, max( 0.84, uCzSun.y * 0.96 ), uCzSun.z * 0.46 ) );
        vec3 nW = normalize( nL * 0.58 + nC * 0.42 );
        float wNdl = dot( nW, wSun );
        float depthTone = clamp( ( kind - 1.07 ) / 0.10, 0.0, 1.0 );
        float wStrandVar = ( fract( vCzMeta.z * 0.381966 ) - 0.5 ) * 0.09;
        float wWashPool = dapplePool * 0.55 + ( wash + 0.5 ) * 0.45;

        // 柔和湿画法立体受光场（拱顶流云受暖阳、中段鲜翠垂落、内层与暗腹沉入水彩清澈青蓝！）
        float wLit = clamp( wNdl * 0.50 + 0.18 + ( depthTone - 0.46 ) * 0.28 + ( h - 0.46 ) * 0.28 + nW.y * 0.18 + wStrandVar + ( wWashPool - 0.5 ) * 0.14, 0.0, 1.0 );

        // 与全校阔叶树完全同源的竖向水彩滴流锯齿边界（uCzCurtainTex，全硬件 8× 各向异性 Mipmap，0 闪烁！）
        float wVCur = clamp( ( wLit + wash * 0.05 - 0.20 ) / 0.56, 0.004, 0.996 );
        vec3 wCur = czSampleCyl( uCzCurtainTex, relPos, 3.0, lobeOff, wVCur );
        float wHiM  = clamp( mix( smoothstep( 0.52, 0.72, wLit ), wCur.r, 0.78 ), 0.0, 1.0 );
        float wMidM = clamp( mix( smoothstep( 0.24, 0.46, wLit ), wCur.b, 0.72 ), 0.0, 1.0 );
        float wTermEdge = 4.0 * wHiM * ( 1.0 - wHiM );

        // 垂柳专属温润竖向手绘水彩叶笔触（与阔叶树同频 reps=2.0，克制自然不显机械排线，0 闪烁！）
        vec3 wSt = czSampleCyl( uCzStrokeTex, relPos, 2.0, lobeOff + 0.21, relPos.y * 0.20 );
        float wSide = ( 1.0 - smoothstep( 0.76, 0.94, abs( nL.y ) ) ) * poleFade;
        float wShdStr = clamp( wSt.g * 0.68 + wSt.b * 0.42, 0.0, 1.0 ) * wSide;
        float wLitStr = wSt.b * wSide;

        // 清澈水彩青蓝暗腹 + 天水反光 + 柔和竖向手绘垂叶笔触
        vec3 wCore = cDeep * mix( vec3( 0.62, 0.74, 1.08 ), vec3( 0.48, 0.56, 1.12 ), uSunsetFactor );
        vec3 wDeep = mix( wCore, cShd * vec3( 0.88, 0.98, 1.06 ), 0.46 + 0.34 * clamp( h + wash * 0.18, 0.0, 1.0 ) );
        wDeep = mix( wDeep, cBounceSky, skyBncM * 0.42 );
        wDeep = mix( wDeep, cLit * vec3( 0.96, 1.04, 0.96 ), wShdStr * 0.56 );

        // 鲜嫩春溪柳绿中调 + 明暗交界水彩沉淀
        vec3 wMid = mix( cLit, cHi, 0.18 + wWashPool * 0.16 );
        wMid = mix( wMid, cHi * 1.04, wLitStr * 0.38 );
        wMid = mix( wMid, cShd * vec3( 0.84, 0.98, 1.06 ), wTermEdge * 0.22 );

        // 暖阳芽黄绿顶冠光斑 + 极轻盈清爽垂丝笔意
        float wSpot = smoothstep( 0.74, 0.91, wLit + dapplePool * 0.26 + smoothstep( 0.56, 0.94, h ) * 0.16 );
        vec3 wHi = mix( cHi, cSun, clamp( wSpot * 0.86 + sunSpotMask * 0.26, 0.0, 1.0 ) );
        wHi = mix( wHi, cLit, wSt.b * wSide * 0.32 );

        col = mix( wDeep, wMid, wMidM );
        col = mix( col, wHi, wHiM );

        // 临水垂柳下梢水彩透光感（外幕下梢泛出清透春芽嫩黄绿，映水更显轻盈！）
        float tipAiry = ( 1.0 - smoothstep( 0.14, 0.44, h ) ) * smoothstep( 0.40, 0.86, depthTone );
        col = mix( col, mix( cHi, cSun, 0.44 ), tipAiry * 0.28 * ( 0.45 + 0.55 * wMidM ) );

        // 水彩纸面温润冷暖呼吸晕染
        col *= mix( vec3( 0.96, 1.00, 1.04 ), vec3( 1.05, 1.02, 0.95 ), clamp( wash + 0.54 + h * 0.16, 0.0, 1.0 ) );
        litWeight = clamp( wHiM * 0.76 + wMidM * 0.24 + tipAiry * 0.10, 0.0, 1.0 );
      } else if ( isBambooLeaf > 0.5 ) {
        // ③ 江南剑叶水墨翠竹专属三阶水彩着色（100% 复用全校清润翠绿色盘 cSun/cHi/cLit/cShd/cDeep，迎阳嫩黄翠、中段竹青绿、背阴清黛影，零锯齿裁剪！）
        vec3 bSun = normalize( vec3( uCzSun.x * 0.48, max( 0.84, uCzSun.y ), uCzSun.z * 0.48 ) );
        float bNdl = dot( nL, bSun );
        float bVar = ( fract( vCzMeta.z * 0.4173 ) - 0.5 ) * 0.12;
        float bLit = clamp( bNdl * 0.46 + nL.y * 0.24 + ( h - 0.42 ) * 0.36 + wash * 0.10 + bVar, 0.0, 1.0 );
        float bMidM = smoothstep( 0.24, 0.52, bLit );
        float bHiM  = smoothstep( 0.60, 0.86, bLit );
        vec3 bDeep = mix( cDeep * vec3( 0.86, 0.96, 1.04 ), cShd * vec3( 0.92, 1.02, 1.00 ), 0.35 + 0.45 * h );
        vec3 bMid  = mix( cLit * vec3( 0.92, 1.05, 0.94 ), cHi * vec3( 0.94, 1.00, 0.92 ), 0.20 + h * 0.20 );
        vec3 bHi   = mix( cHi, cSun, smoothstep( 0.72, 0.96, bLit + h * 0.18 ) * 0.72 );
        col = mix( bDeep, bMid, bMidM );
        col = mix( col, bHi, bHiM );
        col *= ( 1.0 + wash * 0.05 );
        litWeight = clamp( bHiM * 0.78 + bMidM * 0.22, 0.0, 1.0 );
      } else {
        float curtReps   = 3.0;
        float strokeReps = 2.0;
        float strokeVSc  = 0.22;

        float vCur = clamp( ( litEff + wash * 0.045 - 0.28 ) / 0.50, 0.004, 0.996 );
        vec3 cov = czSampleCyl( uCzCurtainTex, relPos, curtReps, lobeOff, vCur );

        // ② 阔叶树暗腹稀疏手绘竖笔触
        vec3 stCov = czSampleCyl( uCzStrokeTex, relPos, strokeReps, lobeOff + 0.23, relPos.y * strokeVSc );
        float sideMask = ( 1.0 - smoothstep( 0.74, 0.93, abs( nL.y ) ) ) * poleFade;
        float belowDist = clamp( ( T_LO - litEff ) / 0.52, 0.0, 1.0 );
        float stUpper = stCov.r * ( 1.0 - smoothstep( 0.05, 0.48, belowDist ) );
        float stMid   = stCov.g * ( 1.0 - smoothstep( 0.32, 0.88, belowDist ) );
        float bellyStroke = max( stCov.b, max( stMid, stUpper ) ) * sideMask;
        shdCol = mix( shdCol, cLit, bellyStroke * 0.82 );

        // 亮顶下缘极少量清朗竖向过渡笔触
        float aboveDist = clamp( ( litEff - T_HI ) / 0.14, 0.0, 1.0 );
        float topStroke = stCov.b * ( 1.0 - smoothstep( 0.15, 0.72, aboveDist ) ) * sideMask;
        hiCol = mix( hiCol, cLit, topStroke * 0.72 );

        float hiM  = clamp( cov.r, 0.0, 1.0 );
        float midM = clamp( cov.b, 0.0, 1.0 );
        col = mix( shdCol, litMid, midM );
        col = mix( col, hiCol, hiM );
        col *= ( 1.0 + wash * 0.055 );
        litWeight = clamp( hiM * 0.82 + midM * 0.18, 0.0, 1.0 );
      }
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

  // 全校树木鲜润饱和水彩光影（统一远近景深由 pixel-pass.js 对全场景树/水/草地/地面/路灯协同生效，树体自身绝不提前发淡！）：
  float camDist = length( viewPos );
  float nearFresh = 1.0 - smoothstep( 18.0, 48.0, camDist );
  float isCanopyMask = step( 0.75, kind );
  // 极致动画电影光影（uCzStyleMix < 0.90）：收敛树冠过艳青蓝，转为深沉温润森绿 + 受光透叶暖金 SSS，夜景压实树影凸显楼宇灯火！
  float ultraTreeW = clamp( ( 1.0 - uCzStyleMix ) * 2.38, 0.0, 1.0 );
  vec3 wcLitEnv = mix( mix( vec3( 1.0 ), uSunTint * 1.06, 0.42 ), mix( vec3( 1.0 ), uSunTint * 1.18, 0.66 ), uSunsetFactor );
  vec3 wcShdEnv = mix( vec3( 0.90, 0.94, 1.16 ), vec3( 0.78, 0.84, 1.26 ), uSunsetFactor );
  vec3 wcDayEnv = mix( wcShdEnv, wcLitEnv, litWeight );
  vec3 nightTreeEnv = mix( vec3( 0.180, 0.242, 0.405 ), vec3( 0.068, 0.105, 0.195 ), ultraTreeW );
  vec3 res = outCol * mix( nightTreeEnv, wcDayEnv, uDayFactor );

  // 近处树冠鲜亮饱和微提振 + 受光冠顶暖阳透光感（确保近树鲜艳欲滴、绝不发淡！）
  float nearCrownGlow = nearFresh * litWeight * smoothstep( 0.42, 0.92, vCzMeta.y ) * isCanopyMask;
  vec3 sunLeafTrans = mix( vec3( 0.038, 0.056, 0.008 ), vec3( 0.075, 0.044, 0.014 ), uSunsetFactor );
  res += sunLeafTrans * nearCrownGlow * uDayFactor;

  // 明暗交界轻盈暖桃紫笔意微光 + 清澈天蓝暗腹底晕
  float wcTerm = 4.0 * litWeight * ( 1.0 - litWeight );
  vec3 wcRim = mix( vec3( 0.008, 0.007, 0.014 ), vec3( 0.032, 0.014, 0.026 ), uSunsetFactor ) * wcTerm;
  vec3 wcShdLift = mix( vec3( 0.003, 0.005, 0.016 ), vec3( 0.010, 0.009, 0.032 ), uSunsetFactor ) * ( 1.0 - litWeight );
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

  // ===== 极致档经典系美术方案（仅 uCzUltraMat=1 生效；普� 优质 100% 原貌� ====
  if ( uCzUltraMat > 0.5 && kind >= 0.75 ) {
    if ( uCzTreeLook > 0.5 && uCzTreeLook < 1.5 ) {
      // 方案 1「经典·绒面」：配色与笔� 100% 保留，只换成绒布/毛毯般的材质响应
      vec3 vToCam = cameraPosition - vCzWPos;
      float vCd = length( vToCam );
      vec3 vD = vToCam / max( vCd, 1e-4 );
      vec3 vnL = normalize( vCzLobeN );
      vec3 vnC = kind > 1.5 ? vnL : normalize( vCzCrownN );
      vec3 vnS = normalize( vnL * 0.45 + vnC * 0.55 );
      float vNdv = clamp( dot( vnS, vD ), 0.0, 1.0 );
      float vTuck = 1.0 - smoothstep( 0.14, 0.78, dot( vnL, vnC ) );
      float vBelly = smoothstep( 0.10, -0.70, vnC.y );
      float vNear = 1.0 - smoothstep( 20.0, 80.0, vCd );
      // 纤维微绒（约 8� 3 cm 的柔和毛毯颗粒，远处自动淡出�
      float vFib = wcNoise3( vCzWPos * 7.5 ) * 0.6 + wcNoise3( vCzWPos * 17.0 + vec3( 3.1 ) ) * 0.4;
      res *= mix( 1.0, 0.90 + 0.20 * vFib, vNear * 0.85 );
      // 块面交界缝与树冠下腹的柔和接触暗�
      res *= ( 1.0 - vTuck * 0.32 ) * ( 1.0 - vBelly * 0.24 );
      // 绒布掠射绒光（轮廓边缘泛起一层柔亮的绒毛光）
      float vSheen = pow( 1.0 - vNdv, 3.0 ) * ( 0.35 + 0.65 * litWeight );
      res += ( res * 0.60 + vec3( 0.02, 0.035, 0.02 ) ) * vSheen * uDayFactor;
      // 逆光薄边透亮
      float vBack = pow( clamp( dot( vD, -normalize( uCzSun ) ), 0.0, 1.0 ), 3.0 ) * pow( 1.0 - vNdv, 1.5 );
      res += mix( vec3( 0.05, 0.09, 0.02 ), vec3( 0.16, 0.10, 0.03 ), uSunsetFactor ) * vBack * uDayFactor;
    } else if ( uCzTreeLook > 2.5 && !( kind >= 1.06 && kind <= 1.18 ) ) {
      // 方案 3「经典·满铺叠叶」：原树冠内缩为同色系深青暗芯，叶缝里只透出深青�
      res *= vec3( 0.40, 0.47, 0.52 );
    }
  }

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

let _cozyUltraLeafReliefTex = null;
function getCozyUltraLeafReliefTexture() {
  if (_cozyUltraLeafReliefTex) return _cozyUltraLeafReliefTex;
  // 512×512 四向无缝平铺「手绘植物叶簇微浮雕」贴图（RG=叶片中脉与曲面微法线, B=层叠叶隙深度AO, A=迎阳叶梢透光与蜡质高光掩膜）：
  // 贴在原优质雕塑树冠表面（三平面投影 + 8×各向异性 Mipmap 0 闪烁），不改模型却呈现立体细腻的手绘植物叶群与树皮肌理！
  const S = 512;
  const nxF = new Float32Array(S * S);
  const nyF = new Float32Array(S * S);
  const depF = new Float32Array(S * S);
  const tipF = new Float32Array(S * S);
  const zBuf = new Float32Array(S * S);
  nxF.fill(0.5);
  nyF.fill(0.5);
  depF.fill(0.24);
  tipF.fill(0.18);
  const rnd = mulberry32(20261229);

  const leaves = [];
  // 340 片错落手绘尖卵叶，按 3 层景深无缝铺满整张贴图（底层暗隙 → 中层丰润叶簇 → 顶层受光亮叶）
  for (let i = 0; i < 340; i++) {
    const layer = i < 110 ? 0 : (i < 240 ? 1 : 2);
    const z = layer === 0 ? (0.15 + rnd() * 0.25) : (layer === 1 ? (0.42 + rnd() * 0.28) : (0.72 + rnd() * 0.28));
    const sz = (layer === 0 ? 1.15 : (layer === 1 ? 1.00 : 0.88)) * (0.82 + rnd() * 0.36);
    const ang = rnd() * Math.PI * 2;
    leaves.push({
      cx: rnd(),
      cy: rnd(),
      ang,
      rx: 0.056 * sz,
      ry: 0.030 * sz,
      nx: Math.cos(ang) * 0.32 + (rnd() - 0.5) * 0.88,
      ny: Math.sin(ang) * 0.32 + (rnd() - 0.5) * 0.88,
      z,
    });
  }
  leaves.sort((a, b) => a.z - b.z);

  for (let li = 0; li < leaves.length; li++) {
    const lf = leaves[li];
    const cosA = Math.cos(lf.ang), sinA = Math.sin(lf.ang);
    const pad = Math.max(lf.rx, lf.ry) * 1.24;
    const x0 = Math.floor((lf.cx - pad) * S);
    const x1 = Math.ceil((lf.cx + pad) * S);
    const y0 = Math.floor((lf.cy - pad) * S);
    const y1 = Math.ceil((lf.cy + pad) * S);
    for (let py = y0; py <= y1; py++) {
      const dy = (py + 0.5) / S - lf.cy;
      const wy = ((py % S) + S) % S;
      const row = wy * S;
      for (let px = x0; px <= x1; px++) {
        const dx = (px + 0.5) / S - lf.cx;
        const u = (dx * cosA + dy * sinA) / lf.rx;
        const v = (-dx * sinA + dy * cosA) / lf.ry;
        const pinch = Math.max(0.28, 1.0 - Math.abs(u) * 0.48);
        const d2 = u * u + (v / pinch) * (v / pinch);
        const wx = ((px % S) + S) % S;
        const idx = row + wx;
        if (d2 < 1.0) {
          // 叶片本体：中脉 V 型折光法线 + 叶柄暗→叶尖亮立体层次
          const vFold = (v >= 0 ? 0.36 : -0.36) * (1.0 - Math.abs(u) * 0.45);
          const lnx = Math.max(-1, Math.min(1, lf.nx + u * 0.34));
          const lny = Math.max(-1, Math.min(1, lf.ny + vFold));
          nxF[idx] = lnx * 0.5 + 0.5;
          nyF[idx] = lny * 0.5 + 0.5;
          const midrib = Math.exp(-v * v * 18.0) * 0.12;
          const tipG = Math.max(0, u * 0.5 + 0.5);
          const baseDepth = 0.22 + lf.z * 0.62 + tipG * 0.18 + midrib - d2 * 0.14;
          depF[idx] = Math.max(0.12, Math.min(1.0, baseDepth));
          tipF[idx] = Math.max(0.08, Math.min(1.0, lf.z * 0.58 + tipG * 0.42 - d2 * 0.18));
          zBuf[idx] = lf.z;
        } else if (d2 < 1.38 && lf.z > zBuf[idx] + 0.08) {
          // 柔和的叠压叶下投影暗圈（真实层叠植物自遮蔽 AO！）
          const halo = 1.0 - (d2 - 1.0) / 0.38;
          depF[idx] = Math.max(0.08, depF[idx] * (1.0 - halo * 0.34));
        }
      }
    }
  }

  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const o = i * 4;
    data[o + 0] = Math.max(0, Math.min(255, Math.round(nxF[i] * 255)));
    data[o + 1] = Math.max(0, Math.min(255, Math.round(nyF[i] * 255)));
    data[o + 2] = Math.max(0, Math.min(255, Math.round(depF[i] * 255)));
    data[o + 3] = Math.max(0, Math.min(255, Math.round(tipF[i] * 255)));
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _cozyUltraLeafReliefTex = tex;
  return tex;
}

export function createCozyTreeMaterial(shared, species = 'huai') {
  const cfg = COZY_SHAPE_MAP[species] || COZY_SHAPE_MAP.huai;
  if (!shared.uUltraMat) shared.uUltraMat = { value: 0.0 };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.FrontSide,
    shadowSide: THREE.DoubleSide, // 树冠/灌木均为 receiveShadow=false，启用正面写入阴影图彻底根除底部阴影偏移脱节（0 悬空感！）
  });
  mat.userData._pxShade = 'tree';
  mat.customProgramCacheKey = () => 'campus_wc_tree_unified_v32';
  const curtainTex = getCozyCurtainTexture();
  const strokeTex = getCozyStrokeTexture();
  const ultraLeafTex = getUltraCartoonLeafTileTexture();

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uCzSun: shared.uSunWorld,
      uCzMix: shared.uMix,
      uCzOutAlpha: shared.uOutAlpha,
      uCzHideCanopy: shared.uHideCanopy || { value: 0.0 },
      uCzUltraMat: shared.uUltraMat,
      uCzTreeLook: ULTRA_TREE_LOOK,
      uSeasonAutumn: shared.uSeasonAutumn || { value: DEFAULT_CAMPUS_SEASON === 'autumn' ? 1.0 : 0.0 },
      uSnowAmount: CAMPUS_3TO2_UNIFORMS.uSnowAmount,
      uCzFallbackPal: { value: new THREE.Vector2(cfg.palId, cfg.barkId) },
      uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uSunsetFactor: CAMPUS_3TO2_UNIFORMS.uSunsetFactor,
      uCamFocusDist: CAMPUS_3TO2_UNIFORMS.uCamFocusDist,
      uCzStyleMix: CAMPUS_3TO2_UNIFORMS.uStyleMix,
      uCzCurtainTex: { value: curtainTex },
      uCzStrokeTex: { value: strokeTex },
      uCzUltraLeafTex: { value: ultraLeafTex },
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

export function createCozyTreeDepthMaterial(shared) {
  if (!shared.uUltraMat) shared.uUltraMat = { value: 0.0 };
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  depthMat.customProgramCacheKey = () => 'campus_wc_tree_depth_v6';
  depthMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCzHideCanopy = shared.uHideCanopy;
    sh.uniforms.uCzUltraMat = shared.uUltraMat;
    sh.uniforms.uCzTreeLook = ULTRA_TREE_LOOK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aCrown;\nattribute vec3 aLobeN;\nattribute vec3 aMeta;\nuniform float uCzHideCanopy;\nuniform float uCzUltraMat;\nuniform float uCzTreeLook;')
      .replace(
        '#include <project_vertex>',
        `if ( uCzUltraMat > 0.5 && uCzTreeLook > 2.5 && aMeta.x >= 0.75 && !( aMeta.x >= 1.06 && aMeta.x <= 1.18 ) ) {
          vec3 _dIn = normalize( ( aMeta.x > 1.5 ? aLobeN : aCrown ) + vec3( 1e-4 ) );
          transformed -= _dIn * 0.28;
        }
        #include <project_vertex>
        if ( uCzHideCanopy > 0.5 && aMeta.x >= 0.75 && !( aMeta.x >= 1.06 && aMeta.x <= 1.18 ) ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`
      );
  };
  return depthMat;
}

const _SHADOW_PROXY_GEO_CACHE = new WeakMap();
let _SHARED_TREE_SHADOW_PROXY_MAT = null;

function getCozyTreeShadowProxyMat() {
  if (!_SHARED_TREE_SHADOW_PROXY_MAT) {
    _SHARED_TREE_SHADOW_PROXY_MAT = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
    });
    _SHARED_TREE_SHADOW_PROXY_MAT.userData.noPixelShade = true;
    _SHARED_TREE_SHADOW_PROXY_MAT.userData._sharedSingleton = true;
  }
  return _SHARED_TREE_SHADOW_PROXY_MAT;
}

/**
 * 为高精多瓣水彩树生成 18~38 面的极简轮廓阴影代理几何（实测与 526 面主树冠投影一致，阴影面数直降 ~93%）。
 * 仅挂于 Layer 7，并由 sunLight.shadow.camera.layers.enable(7) 单独渲染，主相机 0 DrawCall、0 顶点开销。
 */
export function buildCozyTreeShadowProxyGeometry(baseRec, shape = 'broadleaf') {
  if (!baseRec || !baseRec.pos) return null;
  const cached = _SHADOW_PROXY_GEO_CACHE.get(baseRec);
  if (cached) return cached;

  const pArr = baseRec.pos.array;
  const mArr = baseRec.meta ? baseRec.meta.array : null;
  const vCnt = Math.floor(pArr.length / 3);

  let canMinX = Infinity, canMaxX = -Infinity;
  let canMinY = Infinity, canMaxY = -Infinity;
  let canMinZ = Infinity, canMaxZ = -Infinity;
  let trMinY = Infinity, trMaxY = -Infinity, trMaxR = 0;

  for (let i = 0; i < vCnt; i++) {
    const x = pArr[i * 3 + 0];
    const y = pArr[i * 3 + 1];
    const z = pArr[i * 3 + 2];
    const isCanopy = !mArr || mArr[i * 3] >= 0.75;
    if (isCanopy) {
      if (x < canMinX) canMinX = x;
      if (x > canMaxX) canMaxX = x;
      if (y < canMinY) canMinY = y;
      if (y > canMaxY) canMaxY = y;
      if (z < canMinZ) canMinZ = z;
      if (z > canMaxZ) canMaxZ = z;
    } else {
      if (y < trMinY) trMinY = y;
      if (y > trMaxY) trMaxY = y;
      const r = Math.hypot(x, z);
      if (r > trMaxR) trMaxR = r;
    }
  }
  if (!Number.isFinite(canMinY) || canMaxY <= canMinY) return null;

  const cx = (canMinX + canMaxX) * 0.5;
  const cz = (canMinZ + canMaxZ) * 0.5;
  const rx = Math.max(0.18, (canMaxX - canMinX) * 0.5);
  const rz = Math.max(0.18, (canMaxZ - canMinZ) * 0.5);
  const h = Math.max(0.25, canMaxY - canMinY);

  const pos = [];
  const crown = [];
  const lobe = [];
  const meta = [];
  const idx = [];
  let vc = 0;

  const pushV = (x, y, z, isCan) => {
    pos.push(x, y, z);
    const dx = x - cx, dy = y - (canMinY + h * 0.5), dz = z - cz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    crown.push(dx / dl, dy / dl, dz / dl);
    lobe.push(dx / dl, dy / dl, dz / dl);
    meta.push(isCan ? 1.0 : 0.0, 0.0, 0.0);
    return vc++;
  };

  const addLathe = (ox, oz, rings, segs, isCan) => {
    const ringStarts = [];
    for (let ri = 0; ri < rings.length; ri++) {
      const [ry, rrx, rrz] = rings[ri];
      if (rrx <= 1e-4 && rrz <= 1e-4) {
        ringStarts.push({ apex: pushV(ox, ry, oz, isCan) });
      } else {
        const start = vc;
        for (let s = 0; s < segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          pushV(ox + Math.cos(a) * rrx, ry, oz + Math.sin(a) * rrz, isCan);
        }
        ringStarts.push({ start });
      }
    }
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const a = ringStarts[ri];
      const b = ringStarts[ri + 1];
      if (a.apex !== undefined && b.start !== undefined) {
        for (let s = 0; s < segs; s++) {
          const s1 = (s + 1) % segs;
          idx.push(a.apex, b.start + s1, b.start + s);
        }
      } else if (a.start !== undefined && b.apex !== undefined) {
        for (let s = 0; s < segs; s++) {
          const s1 = (s + 1) % segs;
          idx.push(a.start + s, a.start + s1, b.apex);
        }
      } else if (a.start !== undefined && b.start !== undefined) {
        for (let s = 0; s < segs; s++) {
          const s1 = (s + 1) % segs;
          idx.push(a.start + s, a.start + s1, b.start + s1);
          idx.push(a.start + s, b.start + s1, b.start + s);
        }
      }
    }
  };

  // 1) 极简 5 棱柱树干（10 面），保证树干落地斜影不断裂
  if (shape !== 'shrub' && Number.isFinite(trMinY) && trMaxY > trMinY + 0.08) {
    const trR = THREE.MathUtils.clamp(trMaxR * 0.85, 0.10, 0.42);
    const trTop = Math.max(trMinY + 0.2, Math.min(trMaxY, canMinY + h * 0.25));
    addLathe(0, 0, [
      [trMinY, trR, trR],
      [trTop, trR * 0.78, trR * 0.78],
    ], 5, false);
  }

  // 2) 按树种轮廓匹配极简封闭树冠（18~28 面）
  if (shape === 'cypress') {
    addLathe(cx, cz, [
      [canMinY, rx * 0.56, rz * 0.56],
      [canMinY + h * 0.34, rx * 0.94, rz * 0.94],
      [canMaxY, 0, 0],
    ], 6, true);
  } else if (shape === 'cedar' || shape === 'cedar_tall') {
    addLathe(cx, cz, [
      [canMinY, rx * 0.96, rz * 0.96],
      [canMinY + h * 0.56, rx * 0.44, rz * 0.44],
    ], 6, true);
    addLathe(cx, cz, [
      [canMinY + h * 0.44, rx * 0.78, rz * 0.78],
      [canMaxY, 0, 0],
    ], 6, true);
  } else if (shape === 'shrub') {
    addLathe(cx, cz, [
      [canMinY, rx * 0.86, rz * 0.86],
      [canMinY + h * 0.56, rx * 0.96, rz * 0.96],
      [canMaxY, 0, 0],
    ], 6, true);
  } else {
    addLathe(cx, cz, [
      [canMinY, 0, 0],
      [canMinY + h * 0.26, rx * 0.92, rz * 0.92],
      [canMinY + h * 0.72, rx * 0.95, rz * 0.95],
      [canMaxY, 0, 0],
    ], 7, true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aCrown', new THREE.Float32BufferAttribute(crown, 3));
  geo.setAttribute('aLobeN', new THREE.Float32BufferAttribute(lobe, 3));
  geo.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  _SHADOW_PROXY_GEO_CACHE.set(baseRec, geo);
  return geo;
}

export function attachCozyTreeShadowProxy(parentGroup, srcMesh, baseRec, shape, depthMat) {
  if (!parentGroup || !srcMesh || !baseRec || !srcMesh.count) return null;
  const proxyGeo = buildCozyTreeShadowProxyGeometry(baseRec, shape);
  if (!proxyGeo) return null;
  const shadowMesh = new THREE.InstancedMesh(proxyGeo, getCozyTreeShadowProxyMat(), srcMesh.count);
  // 零内存拷贝共享全部实例矩阵
  shadowMesh.instanceMatrix = srcMesh.instanceMatrix;
  if (srcMesh.boundingSphere) {
    shadowMesh.boundingSphere = srcMesh.boundingSphere.clone();
  } else {
    shadowMesh.computeBoundingSphere();
  }
  shadowMesh.layers.set(7);
  shadowMesh.castShadow = true;
  shadowMesh.receiveShadow = false;
  shadowMesh.customDepthMaterial = depthMat;
  shadowMesh.matrixAutoUpdate = false;
  shadowMesh.updateMatrix();
  shadowMesh.userData.campusGeneratedTree = true;
  shadowMesh.userData.isTreeShadowProxy = true;
  shadowMesh.userData.noPixelShade = true;
  shadowMesh.name = `TreeShadowProxy_${srcMesh.name}`;
  srcMesh.castShadow = false;
  parentGroup.add(shadowMesh);
  return shadowMesh;
}

export function createUltraLeafControllerForMeshes(rootGroup, shared, getBaseGeo, wcRecords = []) {
  if (!shared.uUltraMat) shared.uUltraMat = { value: 0.0 };
  let ultraGroup = null;
  let ultraEnabled = false;
  const shapeIdxMap = { broadleaf: 1, slender: 2, cypress: 3, cedar: 4, cedar_tall: 5, oil_pine: 6, magnolia: 7, shrub: 8 };

  function ensureBuilt() {
    if (ultraGroup) return ultraGroup;
    ultraGroup = new THREE.Group();
    ultraGroup.name = `${rootGroup.name || 'Campus_CozyTrees'}_CartoonLeavesUltra`;
    ultraGroup.visible = false;
    ultraGroup.userData.campusGeneratedTree = true;
    ultraGroup.userData.noPixelShade = true;

    const shellMat = createCartoonLeafShellMaterial(shared);
    const shellDepthMat = createCartoonLeafShellDepthMaterial();
    const geoCache = new Map();
    const getShellGeo = (shape, v) => {
      const key = `${shape}:${v}`;
      if (geoCache.has(key)) return geoCache.get(key);
      const baseRec = getBaseGeo(shape, v);
      const seed = 9101 + v * 3571 + (shapeIdxMap[shape] || 1) * 997;
      const geo = buildCartoonLeafShellFromBase(baseRec, shape, v, seed);
      geoCache.set(key, geo);
      return geo;
    };

    for (let k = 0; k < wcRecords.length; k++) {
      const rec = wcRecords[k];
      const srcMesh = rec.mesh;
      if (!srcMesh || !srcMesh.count) continue;
      const tmplGeo = getShellGeo(rec.shape, rec.v);
      if (!tmplGeo) continue;
      const chunkGeo = tmplGeo.clone();
      const srcPal = srcMesh.geometry?.getAttribute?.('aPalette');
      if (srcPal) chunkGeo.setAttribute('aPalette', srcPal);
      const mesh = new THREE.InstancedMesh(chunkGeo, shellMat, srcMesh.count);
      mesh.instanceMatrix = srcMesh.instanceMatrix;
      if (srcMesh.instanceColor) mesh.instanceColor = srcMesh.instanceColor;
      mesh.boundingSphere = srcMesh.boundingSphere;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.customDepthMaterial = shellDepthMat;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.campusGeneratedTree = true;
      mesh.userData.noPixelShade = true;
      mesh.name = `cl_ultra_${rec.shape}_${rec.v}_${k}`;
      ultraGroup.add(mesh);
    }

    // 同步为全校路边条形绿篱（CAMPUS_HEDGE_MAT）合批铺� 1 DrawCall � 3D 卡通星形大叶表皮！
    const hedgeShell = buildUltraHedgeLeafShell(rootGroup, shellMat, shellDepthMat);
    if (hedgeShell) ultraGroup.add(hedgeShell);

    ultraGroup.matrixAutoUpdate = false;
    ultraGroup.updateMatrix();
    rootGroup.add(ultraGroup);
    return ultraGroup;
  }

  function setUltraFoliage(enabled) {
    const next = !!enabled;
    ultraEnabled = next;
    // 100% 保留原有树木与树干造型（uHideCanopy 恒为 0）！极致档在原树冠与绿篱表皮铺满 3D 卡通独立大叶，普� 优质 100% 原样不变�
    if (shared.uHideCanopy) shared.uHideCanopy.value = next ? 1.0 : 0.0;
    if (shared.uUltraMat) shared.uUltraMat.value = next ? 1.0 : 0.0;
    if (next) {
      const grp = ensureBuilt();
      grp.visible = true;
    } else if (ultraGroup) {
      ultraGroup.visible = false;
    }
  }
  return { setUltraFoliage, isUltraFoliage: () => ultraEnabled };
}

const _SHAPE_BASE_NOMINAL = {
  broadleaf:      COZY_SPECIES_NOMINAL.huai,
  cypress:        COZY_SPECIES_NOMINAL.cypress,
  cedar:          COZY_SPECIES_NOMINAL.cedar,
  cedar_tall:     COZY_SPECIES_NOMINAL.cedar_tall,
  oil_pine:       COZY_SPECIES_NOMINAL.oil_pine,
  magnolia:       COZY_SPECIES_NOMINAL.magnolia,
  slender:        COZY_SPECIES_NOMINAL.slender,
  shrub:          COZY_SPECIES_NOMINAL.shrub,
  bamboo:         COZY_SPECIES_NOMINAL.bamboo,
  palm:           COZY_SPECIES_NOMINAL.palm,
  cycad:          COZY_SPECIES_NOMINAL.cycad,
  weeping_willow: COZY_SPECIES_NOMINAL.weeping_willow,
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
/**
 * 自动计算垂柳「向水面或路面优雅探斜」的实例旋转角 rotY：
 *   - 垂柳原型 v3.0 规范倾角朝向局部 +X（世界方向 = (cos(rotY), -sin(rotY))）；
 *   - 优先瞄准 32m 内最近水岸/河道（临水拂波），次选 22m 内最近车行道/步道（临路成荫），
 *     附加 ±12°~15° 确定性自然微偏，避免整排垂柳机械齐刷。
 */
export function computeWillowLeanRotY(x, z, {
  waterBodies = [],
  waterways = [],
  roads = [],
  paths = [],
  maxWaterDist = 32.0,
  maxRoadDist = 22.0,
} = {}) {
  const nearestOnPolyline = (pts, closed = false) => {
    let bestD2 = Infinity, qx = x, qz = z;
    if (!Array.isArray(pts) || pts.length < 2) return null;
    const lim = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < lim; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
      const px = a[0] + dx * t, pz = a[1] + dz * t;
      const d2 = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d2 < bestD2) { bestD2 = d2; qx = px; qz = pz; }
    }
    return bestD2 < Infinity ? { d2: bestD2, qx, qz } : null;
  };

  const jitter = (_hash2(x * 0.41 + 1.7, z * 0.43 - 2.9) - 0.5) * 0.42; // ±12 deg natural variation

  // Priority 1: Water shore / waterway
  let bestW = null;
  const maxW2 = maxWaterDist * maxWaterDist;
  for (let i = 0; i < (waterBodies || []).length; i++) {
    const wb = waterBodies[i];
    const shore = wb?.shore || wb?.shorePts || (Array.isArray(wb) ? wb : null);
    const hit = nearestOnPolyline(shore, true);
    if (hit && hit.d2 <= maxW2 && (!bestW || hit.d2 < bestW.d2)) bestW = hit;
    if (Array.isArray(wb?.islands)) {
      for (let k = 0; k < wb.islands.length; k++) {
        const ih = nearestOnPolyline(wb.islands[k], true);
        if (ih && ih.d2 <= maxW2 && (!bestW || ih.d2 < bestW.d2)) bestW = ih;
      }
    }
  }
  for (let i = 0; i < (waterways || []).length; i++) {
    const ww = waterways[i];
    const pts = ww?.pts || (Array.isArray(ww) ? ww : null);
    const hit = nearestOnPolyline(pts, false);
    if (hit && hit.d2 <= maxW2 && (!bestW || hit.d2 < bestW.d2)) bestW = hit;
  }
  if (bestW && bestW.d2 > 0.04) {
    return Math.atan2(-(bestW.qz - z), bestW.qx - x) + jitter;
  }

  // Priority 2: Road / footway path
  let bestR = null;
  const maxR2 = maxRoadDist * maxRoadDist;
  for (let i = 0; i < (roads || []).length; i++) {
    const rd = roads[i];
    const pts = rd?.pts || rd?.p || (Array.isArray(rd) ? rd : null);
    const hit = nearestOnPolyline(pts, false);
    if (hit && hit.d2 <= maxR2 && (!bestR || hit.d2 < bestR.d2)) bestR = hit;
  }
  for (let i = 0; i < (paths || []).length; i++) {
    const pt = paths[i];
    const pts = pt?.pts || (Array.isArray(pt) ? pt : null);
    const hit = nearestOnPolyline(pts, false);
    if (hit && hit.d2 <= maxR2 && (!bestR || hit.d2 < bestR.d2)) bestR = hit;
  }
  if (bestR && bestR.d2 > 0.04) {
    return Math.atan2(-(bestR.qz - z), bestR.qx - x) + jitter * 1.15;
  }

  return _hash2(x + 3.1, z - 7.7) * Math.PI * 2;
}

export function createCozyTreeGroup(trees = [], { season = DEFAULT_CAMPUS_SEASON, name = 'Campus_CozyTrees' } = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.campusGeneratedTree = true;

  const shared = {
    uSunWorld: { value: new THREE.Vector3(110, 148, 82).normalize() },
    uMix: { value: 1.0 },
    uOutAlpha: { value: 0.6 },
    uHideCanopy: { value: 0.0 },
    uSeasonAutumn: { value: season === 'autumn' ? 1.0 : 0.0 },
  };
  const unifiedMat = createCozyTreeMaterial(shared, 'huai');
  // 同步深度材质：ultra 档整树切换为分叉手绘树时隐藏原雕塑树阴影，让位给新树干与斑驳叶影！
  const unifiedDepthMat = createCozyTreeDepthMaterial(shared);

  const shapeOrder = ['broadleaf', 'cypress', 'cedar', 'cedar_tall', 'oil_pine', 'magnolia', 'slender', 'shrub', 'bamboo', 'palm', 'cycad', 'weeping_willow'];
  const baseGeoCache = new Map();
  const getBaseGeo = (shape, v) => {
    const key = `${shape}:${v}`;
    if (baseGeoCache.has(key)) return baseGeoCache.get(key);
    const seed = 3100 * (shapeOrder.indexOf(shape) + 1) + v * 7919 + 41;
    const data = generateCozyTreeVariant(shape, seed, v);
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
    const v = Number.isInteger(t.variant)
      ? (((t.variant % vCount) + vCount) % vCount)
      : (vCount > 1 ? (Math.floor(_hash2(t.x * 0.37, t.z * 0.37) * vCount) % vCount) : 0);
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
    mesh.customDepthMaterial = unifiedDepthMat;
    mesh.userData.campusGeneratedTree = true;
    mesh.name = `wc_${b.shape}_${b.v}`;
    group.add(mesh);
    attachCozyTreeShadowProxy(group, mesh, rec, b.shape, unifiedDepthMat);
    meshCount++;
  }

  // =========================================================================
  // 7. 极致档（ultra）专属《动物森友会 / 星布谷地》蓬松云团树 & 圆润灌木懒构建系�
  // =========================================================================
  let ultraLeafGroup = null;
  let ultraEnabled = false;

  function ensureUltraLeafGroup() {
    if (ultraLeafGroup) return ultraLeafGroup;
    ultraLeafGroup = new THREE.Group();
    ultraLeafGroup.name = `${name}_CartoonLeavesUltra`;
    ultraLeafGroup.visible = false;
    ultraLeafGroup.userData.campusGeneratedTree = true;
    ultraLeafGroup.userData.noPixelShade = true;

    const shellMat = createCartoonLeafShellMaterial(shared);
    const shellDepthMat = createCartoonLeafShellDepthMaterial();
    const geoCache = new Map();
    const getShellGeo = (shape, v) => {
      const key = `${shape}:${v}`;
      if (geoCache.has(key)) return geoCache.get(key);
      const baseRec = getBaseGeo(shape, v);
      const seed = 9101 + v * 3571 + shapeOrder.indexOf(shape) * 997;
      const geo = buildCartoonLeafShellFromBase(baseRec, shape, v, seed);
      geoCache.set(key, geo);
      return geo;
    };

    for (const b of buckets.values()) {
      const tmplGeo = getShellGeo(b.shape, b.v);
      if (!tmplGeo) continue;
      const geoNom = _SHAPE_BASE_NOMINAL[b.shape] || COZY_SPECIES_NOMINAL.huai;
      const n = b.list.length;
      const chunkGeo = tmplGeo.clone();
      const palArr = new Float32Array(n * 2);
      const mesh = new THREE.InstancedMesh(chunkGeo, shellMat, n);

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
      mesh.customDepthMaterial = shellDepthMat;
      mesh.userData.campusGeneratedTree = true;
      mesh.userData.noPixelShade = true;
      mesh.name = `cl_ultra_${b.shape}_${b.v}`;
      ultraLeafGroup.add(mesh);
    }

    const hedgeShell = buildUltraHedgeLeafShell(group, shellMat, shellDepthMat);
    if (hedgeShell) ultraLeafGroup.add(hedgeShell);

    group.add(ultraLeafGroup);
    return ultraLeafGroup;
  }

  function setUltraFoliage(enabled) {
    const next = !!enabled;
    ultraEnabled = next;
    // 100% 保留原树与树干形状（uHideCanopy 恒为 0）！仅极致档激� 3D 卡通独立大叶表皮层
    shared.uHideCanopy.value = next ? 1.0 : 0.0;
    if (shared.uUltraMat) shared.uUltraMat.value = next ? 1.0 : 0.0;
    if (next) {
      const grp = ensureUltraLeafGroup();
      grp.visible = true;
    } else if (ultraLeafGroup) {
      ultraLeafGroup.visible = false;
    }
  }

  return {
    group,
    shared,
    setSunDir: (v) => { if (v) shared.uSunWorld.value.copy(v).normalize(); },
    setSeason: (s) => { shared.uSeasonAutumn.value = s === 'autumn' ? 1.0 : 0.0; },
    setUltraFoliage,
    isUltraFoliage: () => ultraEnabled,
    stats: { trees: trees.length, meshes: meshCount },
  };
}

// =========================================================================
// 8. 极致档 1:1 复刻《集合啦！动物森友会（ACNH）》树木、雪松、灌木与树篱围栏系统
//    - 仅 ultra 档懒加载（普通/优质 0 显存、0 构建耗时、100% 保持原经典风格）；
//    - 阔叶树 & 灌木：5–7 颗饱满圆润云团穹顶 + 逐顶点球面参数化 3×3 弯曲三裂叶（叶根内收 0.96、中腹微拱 1.04、
//      三裂叶尖外翘 1.13，顶冠 6 叶花环紧密收口零悬空飞片、底部 2 圈内卷收腹零裸芯）+ 深幽森绿实心内球；
//    - 重叠遮挡阴影：直接烘焙在素材 B 通道（上排左右错位三裂叶的柔和深绿遮挡影）+ 逐顶点球团间解析遮挡 AO
//      + 顶部球团向下垂落投下的厚实软影（零浮空透明脏影卡、零黑墨描边锯齿！）；
//    - 树干：1:1 动森胖萌蜂蜜肉桂色圆润锥干 + 5 条圆润外扩抓地树根 + 柔和竖向手绘木纹 + 冠下深色领口投影；
//    - 松柏：1:1 动森 5 层叠伞圆锥雪松（深冷松绿 + 层下深影带 + 扇贝下垂枝裙）；
//    - 绿篱：配合 CAMPUS_HEDGE_MAT 无缝动森三裂叶叠瓦贴图 + 顶檐与外侧 3D 垂挂三裂叶裙边（1 DrawCall）！
// =========================================================================
function _acnhMakeSink() {
  return { verts: [], norms: [], lobeNs: [], localRefs: [], metas: [], meta2s: [], uvs: [], idxs: [], count: 0 };
}

function _acnhSinkToGeo(sink) {
  if (!sink.count) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sink.verts, 3));
  geo.setAttribute('aCrownN', new THREE.Float32BufferAttribute(sink.norms, 3));
  geo.setAttribute('aLobeN', new THREE.Float32BufferAttribute(sink.lobeNs, 3));
  geo.setAttribute('aLocalRef', new THREE.Float32BufferAttribute(sink.localRefs, 3));
  geo.setAttribute('aLeafMeta', new THREE.Float32BufferAttribute(sink.metas, 4)); // (partKind, ch/hNorm, crevAO, leafSeed)
  geo.setAttribute('aLeafMeta2', new THREE.Float32BufferAttribute(sink.meta2s, 4)); // (ovMask, sideTint, localRowFrac, modeFlag)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(sink.uvs, 2));
  geo.setIndex(sink.count > 65535
    ? new THREE.Uint32BufferAttribute(sink.idxs, 1)
    : new THREE.Uint16BufferAttribute(sink.idxs, 1));
  geo.computeBoundingSphere();
  return geo;
}

// 从经典原版嵌套多面体网格（baseRec）按 lobeId 提取每个独立多面体的精确三角面、无偏质心与外法线，
// 供射线投射算法直接把每一片三裂叶严丝合缝地铺贴到原版不规则多面体表面（而非替换成光滑圆球）！
function _acnhBuildPolyLobes(baseRec) {
  const posArr = baseRec.pos.array;
  const crownArr = baseRec.crown.array;
  const lobeArr = baseRec.lobe.array;
  const metaArr = baseRec.meta.array;
  const idxArr = baseRec.index ? baseRec.index.array : null;
  const triCount = idxArr ? (idxArr.length / 3) : (baseRec.pos.count / 3);
  const byLobe = new Map();

  for (let t = 0; t < triCount; t++) {
    const i0 = idxArr ? idxArr[t * 3] : t * 3;
    if (metaArr[i0 * 3] < 0.75) continue;
    const i1 = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
    const i2 = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;
    const lid = Math.round(metaArr[i0 * 3 + 2]);
    let lb = byLobe.get(lid);
    if (!lb) {
      lb = {
        lid, tris: [], uniq: new Map(),
        minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9,
        cx: 0, cy: 0, cz: 0, meanR: 0.5, maxR: 0.5, maxHR: 0.5,
      };
      byLobe.set(lid, lb);
    }
    const p0x = posArr[i0 * 3], p0y = posArr[i0 * 3 + 1], p0z = posArr[i0 * 3 + 2];
    const p1x = posArr[i1 * 3], p1y = posArr[i1 * 3 + 1], p1z = posArr[i1 * 3 + 2];
    const p2x = posArr[i2 * 3], p2y = posArr[i2 * 3 + 1], p2z = posArr[i2 * 3 + 2];
    const addV = (x, y, z) => {
      if (x < lb.minX) lb.minX = x; if (x > lb.maxX) lb.maxX = x;
      if (y < lb.minY) lb.minY = y; if (y > lb.maxY) lb.maxY = y;
      if (z < lb.minZ) lb.minZ = z; if (z > lb.maxZ) lb.maxZ = z;
      const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
      if (!lb.uniq.has(key)) lb.uniq.set(key, [x, y, z]);
    };
    addV(p0x, p0y, p0z); addV(p1x, p1y, p1z); addV(p2x, p2y, p2z);
    lb.tris.push({
      p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z,
      e1x: p1x - p0x, e1y: p1y - p0y, e1z: p1z - p0z,
      e2x: p2x - p0x, e2y: p2y - p0y, e2z: p2z - p0z,
      fnx: 0, fny: 1, fnz: 0,
      c0x: crownArr[i0 * 3], c0y: crownArr[i0 * 3 + 1], c0z: crownArr[i0 * 3 + 2],
      c1x: crownArr[i1 * 3], c1y: crownArr[i1 * 3 + 1], c1z: crownArr[i1 * 3 + 2],
      c2x: crownArr[i2 * 3], c2y: crownArr[i2 * 3 + 1], c2z: crownArr[i2 * 3 + 2],
      l0x: lobeArr[i0 * 3], l0y: lobeArr[i0 * 3 + 1], l0z: lobeArr[i0 * 3 + 2],
      l1x: lobeArr[i1 * 3], l1y: lobeArr[i1 * 3 + 1], l1z: lobeArr[i1 * 3 + 2],
      l2x: lobeArr[i2 * 3], l2y: lobeArr[i2 * 3 + 1], l2z: lobeArr[i2 * 3 + 2],
      ch0: metaArr[i0 * 3 + 1], ch1: metaArr[i1 * 3 + 1], ch2: metaArr[i2 * 3 + 1],
    });
  }

  const lobes = Array.from(byLobe.values()).sort((a, b) => a.lid - b.lid);
  for (const lb of lobes) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const v of lb.uniq.values()) { sx += v[0]; sy += v[1]; sz += v[2]; n++; }
    if (n > 0) { lb.cx = sx / n; lb.cy = sy / n; lb.cz = sz / n; }
    let rSum = 0, rMax = 0, hrMax = 0;
    for (const v of lb.uniq.values()) {
      const dx = v[0] - lb.cx, dy = v[1] - lb.cy, dz = v[2] - lb.cz;
      const d = Math.hypot(dx, dy, dz);
      const hd = Math.hypot(dx, dz);
      rSum += d;
      if (d > rMax) rMax = d;
      if (hd > hrMax) hrMax = hd;
    }
    lb.meanR = n > 0 ? Math.max(0.22, rSum / n) : 0.5;
    lb.maxR = Math.max(0.25, rMax);
    lb.maxHR = Math.max(0.22, hrMax);
    lb.uniq = null;
    for (const tr of lb.tris) {
      let fnx = tr.e1y * tr.e2z - tr.e1z * tr.e2y;
      let fny = tr.e1z * tr.e2x - tr.e1x * tr.e2z;
      let fnz = tr.e1x * tr.e2y - tr.e1y * tr.e2x;
      const mx = (tr.p0x + tr.p1x + tr.p2x) / 3 - lb.cx;
      const my = (tr.p0y + tr.p1y + tr.p2y) / 3 - lb.cy;
      const mz = (tr.p0z + tr.p1z + tr.p2z) / 3 - lb.cz;
      if (fnx * mx + fny * my + fnz * mz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
      const fl = Math.hypot(fnx, fny, fnz) || 1;
      tr.fnx = fnx / fl; tr.fny = fny / fl; tr.fnz = fnz / fl;
    }
  }
  return lobes;
}

// Möller–Trumbore 射线-三角形精确求交：从多面体质心 lb.C 沿单位方向 D 射向多面体表面，
// 返回精确交点、几何面法线 fn，以及重心插值后的经典原版 aCrownN / aLobeN / ch！
function _acnhRaycastLobe(lb, dx, dy, dz) {
  const tris = lb.tris;
  const ox = lb.cx, oy = lb.cy, oz = lb.cz;
  const EPS = 1e-4;
  let bestT = 1e9, bestTr = null, bestU = 0, bestV = 0;
  for (let i = 0; i < tris.length; i++) {
    const tr = tris[i];
    const hx = dy * tr.e2z - dz * tr.e2y;
    const hy = dz * tr.e2x - dx * tr.e2z;
    const hz = dx * tr.e2y - dy * tr.e2x;
    const a = tr.e1x * hx + tr.e1y * hy + tr.e1z * hz;
    if (a > -1e-7 && a < 1e-7) continue;
    const f = 1.0 / a;
    const sx = ox - tr.p0x, sy = oy - tr.p0y, sz = oz - tr.p0z;
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < -EPS || u > 1.0 + EPS) continue;
    const qx = sy * tr.e1z - sz * tr.e1y;
    const qy = sz * tr.e1x - sx * tr.e1z;
    const qz = sx * tr.e1y - sy * tr.e1x;
    const v = f * (dx * qx + dy * qy + dz * qz);
    if (v < -EPS || u + v > 1.0 + EPS) continue;
    const t = f * (tr.e2x * qx + tr.e2y * qy + tr.e2z * qz);
    if (t > 1e-4 && t < bestT) {
      bestT = t; bestTr = tr; bestU = u; bestV = v;
    }
  }
  if (!bestTr) return null;
  const u = Math.max(0, Math.min(1, bestU));
  const v = Math.max(0, Math.min(1 - u, bestV));
  const w = 1.0 - u - v;
  let cnx = w * bestTr.c0x + u * bestTr.c1x + v * bestTr.c2x;
  let cny = w * bestTr.c0y + u * bestTr.c1y + v * bestTr.c2y;
  let cnz = w * bestTr.c0z + u * bestTr.c1z + v * bestTr.c2z;
  const cl = Math.hypot(cnx, cny, cnz) || 1;
  cnx /= cl; cny /= cl; cnz /= cl;
  let lnx = w * bestTr.l0x + u * bestTr.l1x + v * bestTr.l2x;
  let lny = w * bestTr.l0y + u * bestTr.l1y + v * bestTr.l2y;
  let lnz = w * bestTr.l0z + u * bestTr.l1z + v * bestTr.l2z;
  const ll = Math.hypot(lnx, lny, lnz) || 1;
  lnx /= ll; lny /= ll; lnz /= ll;
  return {
    t: bestT,
    px: ox + dx * bestT, py: oy + dy * bestT, pz: oz + dz * bestT,
    fnx: bestTr.fnx, fny: bestTr.fny, fnz: bestTr.fnz,
    cnx, cny, cnz, lnx, lny, lnz,
    ch: Math.max(0, Math.min(1, w * bestTr.ch0 + u * bestTr.ch1 + v * bestTr.ch2)),
  };
}

// 精确判断某 3D 点在其它嵌套经典多面体上的真实嵌合关系：返回 { buried, ao }
function _acnhPolyInterAO(x, y, z, selfIdx, lobes) {
  let ao = 1.0;
  for (let q = 0; q < lobes.length; q++) {
    if (q === selfIdx) continue;
    const op = lobes[q];
    const vx = x - op.cx, vy = y - op.cy, vz = z - op.cz;
    const dist = Math.hypot(vx, vy, vz);
    if (dist < 1e-4) return { buried: true, ao: 0.2 };
    if (dist < op.maxR * 1.42) {
      const hit = _acnhRaycastLobe(op, vx / dist, vy / dist, vz / dist);
      if (hit) {
        const ratio = dist / hit.t;
        if (ratio < 0.980) return { buried: true, ao: 0.22 };
        if (ratio < 1.38) {
          const t = (ratio - 0.980) / 0.400;
          const s = t * t * (3 - 2 * t);
          ao *= (0.36 + 0.64 * s);
        }
      }
    }
    // 上方嵌套多面体对下方接缝投下的柔和叠压软影
    if (op.cy > y + op.meanR * 0.14) {
      const hd = Math.hypot(vx, vz);
      if (hd < op.maxHR * 1.18) {
        const ht = Math.max(0, Math.min(1, (hd - op.maxHR * 0.42) / (op.maxHR * 0.76)));
        const hs = ht * ht * (3 - 2 * ht);
        ao *= (0.56 + 0.44 * hs);
      }
    }
  }
  return { buried: false, ao: Math.max(0.26, Math.min(1.0, ao)) };
}

// 在精确的经典不规则多面体表面发射一片 3×3=9 顶点 8 三角形的贴合叠瓦三裂叶：
// - 方向沿多面体球面演化经线（-V0，自顶心向下向外放射）+ 每片独立 rot / liftAngle / bank；
// - 9 个顶点均沿射线半贴合回多面体真实三角面（rFinal），100% 守住原版不规则棱面与外轮廓；
// - 顶点携带原版精确插值的 aCrownN / aLobeN / aLocalRef / ch（80% 锚点 + 20% 顶点），
//   保证每片叶整体色调统一且整树亮面 / 明暗交界线 / 暗腹 / 天光地面反光与原版完全一致！
function _acnhEmitPolyLeaf(sink, lb, lbIdx, lobes, theta, phi, anchorHit, anchorAO, hLen, hW, rot, droop, bank, rowFrac, colAlt, seed, ovMask, stemExtra, modeFlag, tileIdx = 0, mirrorU = false) {
  const baseV = sink.count;
  const cP = Math.cos(phi), sP = Math.sin(phi);
  // 水平径向单位向量 radH（背离团块竖轴向外）与水平切向 tanH
  const radHx = cP, radHz = sP;
  const tanHx = -sP, tanHz = cP;

  // 真实动森堆叠方向：droop 为「相对水平面向下的垂角」
  // 顶冠 droop≈8° 近水平如伞顶；赤道 droop≈44° 骄傲向外下方伸出（而非死贴球面 90° 下垂！）；
  // 下腹 droop≈66°–80° 顺重力优雅向下轻垂，绝不向树干内侧卷回包成一颗圆球！
  const cd = Math.cos(droop), sd = Math.sin(droop);
  // tipDir：从叶茎(cv=+1) 指向三裂叶尖(cv=-1) 的真实 3D 外伸方向
  const tipX = radHx * cd, tipY = -sd, tipZ = radHz * cd;
  // leafUpN：垂直于叶片向上外侧的法线
  const ln0x = radHx * sd, ln0y = cd, ln0z = radHz * sd;

  // 1) 绕 leafUpN 独立左右轻微偏转 rot（像真实嫩枝上自然错开的叶片）
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const ux1 = tanHx * cr - tipX * sr, uy1 = -tipY * sr, uz1 = tanHz * cr - tipZ * sr;
  const tx1 = tanHx * sr + tipX * cr, ty1 = tipY * cr, tz1 = tanHz * sr + tipZ * cr;
  // 2) 轻微侧倾翻卷 bank
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const lux = ux1 * cb + ln0x * sb, luy = uy1 * cb + ln0y * sb, luz = uz1 * cb + ln0z * sb;
  const bnx = -ux1 * sb + ln0x * cb, bny = -uy1 * sb + ln0y * cb, bnz = -uz1 * sb + ln0z * cb;

  // 严格「上排在外、下排在内」叠瓦顺序（r_top > r_bottom），彻底消除相邻叶互相穿刺！
  // 同排仅用 ±0.012 的柔微交替错层，实现动森标志性的干净丰盈屋瓦式立体堆叠！
  const tNorm = Math.min(1.0, theta / 2.38);
  const stemR = Math.max(0.75, Math.min(0.93, 0.90 - tNorm * 0.13 + (colAlt ? 0.012 : -0.012) + (seed - 0.5) * 0.010 + stemExtra));
  const stemX = lb.cx + (anchorHit.px - lb.cx) * stemR;
  const stemY = lb.cy + (anchorHit.py - lb.cy) * stemR;
  const stemZ = lb.cz + (anchorHit.pz - lb.cz) * stemR;
  const fullLen = hLen * 2.0;

  const sideTint = (seed - 0.5) * 0.10;
  const uTile0 = (tileIdx & 1) * 0.5 + 0.006;
  const vTile0 = (tileIdx >> 1) * 0.5 + 0.006;
  const uvSpan = 0.488;

  for (let iv = 0; iv < 3; iv++) {
    const cv = iv - 1; // -1 (外伸三尖叶尖 v=0) .. +1 (内埋叶茎 v=1)
    const s = 1.0 - iv * 0.5; // 1.0 = 叶尖最远端, 0.5 = 叶腹中段, 0.0 = 叶茎锚点
    const v = vTile0 + (iv * 0.5) * uvSpan;
    // 柔润饱满的动森微拱叶面（中段微抬 +0.08、尖端顺垂 -0.03，绝不折成纸壳！）
    const archLen = (iv === 1 ? 0.08 : (iv === 0 ? -0.03 : 0.0)) * fullLen;
    // 干净清爽的径向明暗层次（叶茎 0.54 → 叶腹 0.92 → 外缘叶尖 1.04）
    const radialAO = iv === 2 ? 0.54 : (iv === 1 ? 0.92 : 1.04);

    for (let iu = 0; iu < 3; iu++) {
      const cu = iu - 1; // -1 (左) .. +1 (右)
      const uRaw = mirrorU ? (1.0 - iu * 0.5) : (iu * 0.5);
      const u = uTile0 + uRaw * uvSpan;
      const cupW = -(cu * cu) * 0.10 * hW;
      const nOff = archLen + cupW;

      let vx = stemX + tx1 * (s * fullLen) + lux * (cu * hW) + bnx * nOff;
      let vy = stemY + ty1 * (s * fullLen) + luy * (cu * hW) + bny * nOff;
      let vz = stemZ + tz1 * (s * fullLen) + luz * (cu * hW) + bnz * nOff;

      // 仅防叶尖意外埋进 0.70 暗芯，绝不压扁自由外伸的立体叶片
      const rx = vx - lb.cx, ry = vy - lb.cy, rz = vz - lb.cz;
      const dq = Math.hypot(rx, ry, rz) || 1e-4;
      const dqx = rx / dq, dqy = ry / dq, dqz = rz / dq;
      const hq = (iu === 1 && iv === 2) ? anchorHit : (_acnhRaycastLobe(lb, dqx, dqy, dqz) || anchorHit);
      if (iv < 2 && dq < hq.t * 0.74) {
        const push = hq.t * 0.74;
        vx = lb.cx + dqx * push;
        vy = lb.cy + dqy * push;
        vz = lb.cz + dqz * push;
      }

      // 76% 锚点 + 24% 顶点插值经典原版法线与参考位置，守住五调子同时让各团块饱满立体
      let cnx = anchorHit.cnx * 0.76 + hq.cnx * 0.24;
      let cny = anchorHit.cny * 0.76 + hq.cny * 0.24;
      let cnz = anchorHit.cnz * 0.76 + hq.cnz * 0.24;
      const cLen = Math.hypot(cnx, cny, cnz) || 1;
      cnx /= cLen; cny /= cLen; cnz /= cLen;

      let lnxOut = anchorHit.lnx * 0.76 + hq.lnx * 0.24;
      let lnyOut = anchorHit.lny * 0.76 + hq.lny * 0.24;
      let lnzOut = anchorHit.lnz * 0.76 + hq.lnz * 0.24;
      const lLen = Math.hypot(lnxOut, lnyOut, lnzOut) || 1;
      lnxOut /= lLen; lnyOut /= lLen; lnzOut /= lLen;

      const refX = anchorHit.px * 0.76 + hq.px * 0.24;
      const refY = anchorHit.py * 0.76 + hq.py * 0.24;
      const refZ = anchorHit.pz * 0.76 + hq.pz * 0.24;
      const ch = anchorHit.ch * 0.76 + hq.ch * 0.24;

      let crevAO = anchorAO * radialAO * (colAlt ? 1.04 : 0.90);
      crevAO = Math.max(0.24, Math.min(1.16, crevAO));

      sink.verts.push(vx, vy, vz);
      sink.norms.push(cnx, cny, cnz);
      sink.lobeNs.push(lnxOut, lnyOut, lnzOut);
      sink.localRefs.push(refX, refY, refZ);
      sink.metas.push(1.0, ch, crevAO, seed);
      sink.meta2s.push(ovMask, sideTint, rowFrac, modeFlag);
      sink.uvs.push(u, v);
      sink.count++;
    }
  }
  for (let iv = 0; iv < 2; iv++) {
    for (let iu = 0; iu < 2; iu++) {
      const i00 = baseV + iv * 3 + iu;
      const i01 = i00 + 1;
      const i10 = i00 + 3;
      const i11 = i10 + 1;
      sink.idxs.push(i00, i01, i10, i01, i11, i10);
    }
  }
}

// 发射内缩 0.90 的经典原版多面体兜底内芯（直接沿用原版真实三角面，零圆球化、零露天空缝！）
function _acnhEmitPolyInnerCore(sink, lb, modeFlag) {
  const rIn = 0.70;
  for (let i = 0; i < lb.tris.length; i++) {
    const tr = lb.tris[i];
    const base = sink.count;
    const pts = [
      [tr.p0x, tr.p0y, tr.p0z, tr.c0x, tr.c0y, tr.c0z, tr.l0x, tr.l0y, tr.l0z, tr.ch0],
      [tr.p1x, tr.p1y, tr.p1z, tr.c1x, tr.c1y, tr.c1z, tr.l1x, tr.l1y, tr.l1z, tr.ch1],
      [tr.p2x, tr.p2y, tr.p2z, tr.c2x, tr.c2y, tr.c2z, tr.l2x, tr.l2y, tr.l2z, tr.ch2],
    ];
    for (let k = 0; k < 3; k++) {
      const [px, py, pz, cx, cy, cz, lx, ly, lz, ch] = pts[k];
      sink.verts.push(lb.cx + (px - lb.cx) * rIn, lb.cy + (py - lb.cy) * rIn, lb.cz + (pz - lb.cz) * rIn);
      sink.norms.push(cx, cy, cz);
      sink.lobeNs.push(lx, ly, lz);
      sink.localRefs.push(px, py, pz);
      sink.metas.push(3.0, ch, 0.45, 0.0);
      sink.meta2s.push(0, 0, 1, modeFlag);
      sink.uvs.push(0.5, 0.5);
      sink.count++;
    }
    sink.idxs.push(base, base + 1, base + 2);
  }
}

// 1:1 动森胖萌蜂蜜肉桂色树干 + 5 条圆润外扩抓地树根 + 冠下深色领口投影（partKind = 0）
function _acnhEmitTrunk(sink, baseR, trunkTopY, crownMinY, leanX, leanZ, seed) {
  const sides = 16, rings = 8;
  const baseV = sink.count;
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    const y = -0.10 + (trunkTopY + 0.10) * t;
    const px = leanX * Math.sin(t * Math.PI * 0.85);
    const pz = leanZ * Math.sin(t * Math.PI * 0.85);
    // 底部圆润 5 瓣树根外扩（1.52x）→ 饱满顺滑微锥收腰向上藏入下层叶团（0.62x）
    const rootT = Math.exp(-t * 5.8);
    const radBase = baseR * (1.0 - 0.36 * Math.pow(t, 0.88) + rootT * 0.32);
    // 树冠正下方厚实的深色领口阴影（1:1 复刻 树干顶部深影！）
    const collarT = Math.max(0, Math.min(1, (y - (crownMinY - 1.55)) / 1.85));
    const ao = 1.0 - collarT * collarT * 0.84;
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 5 条软萌圆润凸起树根棱（仅底部明显，向上顺滑消融！）
      const rootWave = 1.0 + rootT * 0.20 * Math.pow(Math.max(0, Math.cos(a * 5.0 + seed * 6.28)), 1.6);
      const rad = radBase * rootWave;
      sink.verts.push(px + ca * rad, y, pz + sa * rad);
      sink.norms.push(ca, 0.08 + rootT * 0.25, sa);
      sink.metas.push(0.0, t, ao, j / sides); // partKind = 0 树干
      sink.meta2s.push(0, 0, t, seed);
      sink.uvs.push(j / sides, t);
      sink.count++;
    }
  }
  for (let r = 0; r < rings - 1; r++) {
    const r0 = baseV + r * sides, r1 = baseV + (r + 1) * sides;
    for (let j = 0; j < sides; j++) {
      const jn = (j + 1) % sides;
      sink.idxs.push(r0 + j, r1 + j, r1 + jn, r0 + j, r1 + jn, r0 + jn);
    }
  }
}

// 1:1 动森 5 层叠伞圆锥雪松 / 塔柏（复刻 右侧雪松！partKind = 2）
function _acnhEmitCedarTier(sink, yBot, yTop, rBot, rTop, sides, tierFrac, rotOff, gMinY, crownSpanY, seed) {
  const rings = 5;
  const baseV = sink.count;
  for (let r = 0; r < rings; r++) {
    const v = r / (rings - 1); // 0=底裙, 1=上缘
    const y = yBot + (yTop - yBot) * v;
    // 微微向下优雅外撇的动森松裙弧线
    const flare = Math.pow(1.0 - v, 1.35);
    const rad0 = rTop + (rBot - rTop) * flare;
    // 顶缘藏入上一层伞裙下方，自带浓郁烘焙遮挡阴影（最顶层尖端除外！）
    const underShadow = tierFrac > 0.92 ? 1.0 : (1.0 - Math.pow(Math.max(0, (v - 0.35) / 0.65), 1.4) * 0.68);
    const hNorm = Math.max(0, Math.min(1, (y - gMinY) / crownSpanY));
    for (let j = 0; j <= sides; j++) {
      const u = j / sides;
      const a = rotOff + u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 柔和的 10–12 瓣扇贝松枝裙摆起伏（越靠近底缘越明显！）
      const scallop = Math.cos(u * Math.PI * 2 * (sides * 0.5));
      const rad = rad0 * (1.0 + flare * 0.13 * scallop);
      const yDip = y - flare * (yTop - yBot) * 0.10 * scallop;
      let nx = ca * 0.78, ny = 0.62, nz = sa * 0.78;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;
      sink.verts.push(ca * rad, yDip, sa * rad);
      sink.norms.push(nx, ny, nz);
      sink.lobeNs.push(nx, ny, nz);
      sink.localRefs.push(ca * rad, yDip, sa * rad);
      sink.metas.push(2.0, hNorm, underShadow, seed); // partKind = 2 雪松/塔柏松裙
      sink.meta2s.push(v, scallop * 0.5 + 0.5, tierFrac, seed);
      sink.uvs.push(u * (sides * 0.5), v);
      sink.count++;
    }
  }
  const stride = sides + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let j = 0; j < sides; j++) {
      const i00 = baseV + r * stride + j;
      sink.idxs.push(i00, i00 + stride, i00 + stride + 1, i00, i00 + stride + 1, i00 + 1);
    }
  }
  // 封闭暗底盖板，防止仰视穿帮
  const cIdx = sink.count;
  sink.verts.push(0, yBot + (yTop - yBot) * 0.12, 0);
  sink.norms.push(0, -1, 0);
  sink.lobeNs.push(0, -1, 0);
  sink.localRefs.push(0, yBot + (yTop - yBot) * 0.12, 0);
  sink.metas.push(2.0, Math.max(0, (yBot - gMinY) / crownSpanY), 0.16, seed);
  sink.meta2s.push(0, 0, tierFrac, seed);
  sink.uvs.push(0.5, 0);
  sink.count++;
  for (let j = 0; j < sides; j++) {
    sink.idxs.push(cIdx, baseV + j + 1, baseV + j);
  }
}

function buildCartoonLeafShellFromBase(baseRec, shape, v, seed) {
  // 滨水垂柳 v3.0 专属水墨画立体弯曲柳条在普通/高/极致全画质均直接保留本体，不裹动森圆叶团！
  if (shape === 'weeping_willow') return null;
  const isShrub = shape === 'shrub';
  const isOilPine = shape === 'oil_pine';
  const isConifer = shape === 'cypress' || shape === 'cedar' || shape === 'cedar_tall';
  const isCypress = shape === 'cypress';
  const modeFlag = isShrub ? 1.0 : 0.0;

  // 1) 从原版经典雕塑树提取全部嵌套多面体的真实三角面（经典树干/根包/托枝/灌木 Y 叉枝干直接保留原网格！）
  const lobes = _acnhBuildPolyLobes(baseRec);
  if (!lobes.length) return null;

  let gMinY = 1e9, gMaxY = -1e9;
  for (const lb of lobes) {
    if (lb.minY < gMinY) gMinY = lb.minY;
    if (lb.maxY > gMaxY) gMaxY = lb.maxY;
  }
  const crownSpanY = Math.max(0.5, gMaxY - gMinY);
  const rnd = mulberry32(seed ^ 0x6a09e6);
  const sink = _acnhMakeSink();

  // 2) 雪松 / 塔柏：严格沿用经典版逐层伞裙（塔柏 4 层 / 雪松 5 层），原树干 100% 保留！
  if (isConifer) {
    const tiers = lobes.slice().sort((a, b) => a.minY - b.minY);
    const tierN = tiers.length;
    const sides = isCypress ? 16 : 20;
    const rot0 = rnd() * Math.PI * 2;
    for (let i = 0; i < tierN; i++) {
      const lb = tiers[i];
      const f = tierN > 1 ? i / (tierN - 1) : 1.0;
      const rBot = Math.max(0.22, Math.max(lb.maxX - lb.minX, lb.maxZ - lb.minZ) * 0.52);
      const rTop = i === tierN - 1 ? 0.03 : rBot * 0.40;
      _acnhEmitCedarTier(sink, lb.minY, lb.maxY, rBot, rTop, sides, f, rot0 + i * 0.52, gMinY, crownSpanY, rnd());
    }
    return _acnhSinkToGeo(sink);
  }

  // 3) 1:1 动森原样叠法：每团仅 5–6 圈（正面约 4–4.5 层、4–5 叶宽），上排严格覆在下排外侧零穿刺！
  let avgLobeR = 0;
  for (const lb of lobes) avgLobeR += lb.meanR;
  avgLobeR /= Math.max(1, lobes.length);
  // [visW_R, visH_R, overlapU, overlapV]（宽:高≈1.21:1 参考外观设计）
  const [visWR, visHR, ovU, ovV] = isShrub
    ? [0.49, 0.42, 0.22, 0.34]
    : (isOilPine ? [0.44, 0.38, 0.22, 0.34] : [0.46, 0.40, 0.22, 0.36]);
  const targetVisW = avgLobeR * visWR;
  const targetVisH = avgLobeR * visHR;
  const baseHW = targetVisW / 1.76;
  const baseHLen = targetVisH / 1.56;
  const stepV = targetVisH * (1.0 - ovV);
  const stepU = targetVisW * (1.0 - ovU);
  const maxTheta = isShrub ? 2.15 : 2.38; // 停在自然伞裙下缘 ~136°，清晰露出团块立体暗谷！

  for (let pi = 0; pi < lobes.length; pi++) {
    const lb = lobes[pi];
    _acnhEmitPolyInnerCore(sink, lb, modeFlag);
    const phase0 = rnd() * Math.PI * 2;
    const rows = Math.max(isShrub ? 5 : 6, Math.min(9, Math.round((maxTheta - 0.20) * lb.meanR / Math.max(0.26, stepV)) + 1));

    for (let r = 0; r < rows; r++) {
      const rowFrac = rows > 1 ? r / (rows - 1) : 0.0;
      // 轻凹分布：让 r=0 与 r=1 衔接更紧实，彻底堵住阳光树冠顶那个暗隙！
      const thetaBase = 0.16 + Math.pow(rowFrac, 1.08) * (maxTheta - 0.16);
      const isCap = r === 0;
      const isBot = r === rows - 1;
      const ovMask = r === 0 ? 0.12 : (r === 1 ? 0.52 : 0.90);
      const circ = 2 * Math.PI * lb.meanR * Math.max(0.24, Math.sin(thetaBase));
      const nLeaves = isCap ? 7 : (isBot ? Math.max(6, Math.round(circ / (stepU * 1.08))) : Math.max(6, Math.round(circ / Math.max(0.32, stepU))));
      const phase = phase0 + (r % 2) * (Math.PI / nLeaves) + (rnd() - 0.5) * 0.08;

      for (let k = 0; k < nLeaves; k++) {
        const alt = ((k + r) & 1) === 0 ? 1 : -1;
        const phiJitter = isCap ? (rnd() - 0.5) * 0.16 : (rnd() - 0.5) * (0.14 / nLeaves) * Math.PI * 2;
        const phi = phase + (k / nLeaves) * Math.PI * 2 + phiJitter;
        const rowWave = isCap ? 0.0 : (Math.sin(phi * 3.0 + r * 1.7 + phase0) * 0.036);
        const thJitter = isCap ? (rnd() - 0.5) * 0.025 : (rnd() - 0.5) * 0.045;
        const theta = Math.max(0.08, Math.min(2.48, thetaBase + rowWave + thJitter));

        const dx = Math.sin(theta) * Math.cos(phi);
        const dy = Math.cos(theta);
        const dz = Math.sin(theta) * Math.sin(phi);
        const hit = _acnhRaycastLobe(lb, dx, dy, dz);
        if (!hit) continue;

        const inter = _acnhPolyInterAO(hit.px, hit.py, hit.pz, pi, lobes);
        if (inter.buried) continue;

        const sz = (isCap ? 1.14 : (r === 1 ? 1.04 : 0.95)) + rnd() * 0.14;
        const hLen = baseHLen * sz;
        const hW = baseHW * sz * (0.96 + rnd() * 0.08);

        const tNorm = Math.min(1.0, theta / 2.38);
        // 动森经典欢快外展放射角：左右交替 ±16°–30° 绽放，告别整齐死板屋瓦！
        const droop = Math.max(0.22, Math.min(1.38, 0.36 + Math.pow(tNorm, 0.88) * 0.92 + (rnd() - 0.5) * 0.16));
        const rot = alt * (0.26 + rnd() * 0.20) + (rnd() - 0.5) * 0.16;
        const bank = (rnd() - 0.5) * 0.16;
        const stemExtra = isCap ? (0.025 + (k % 2) * 0.010) : (isBot ? -0.010 : 0.0);
        const tileIdx = Math.floor(rnd() * 4);
        const mirrorU = rnd() > 0.5;

        _acnhEmitPolyLeaf(
          sink, lb, pi, lobes, theta, phi, hit, inter.ao,
          hLen, hW, rot, droop, bank,
          rowFrac, (k & 1) === 0, rnd(), ovMask, stemExtra, modeFlag, tileIdx, mirrorU
        );
      }
    }
    // 冠顶正中追加 3 片平展交错封口叶（俯视极点零露芯）
    for (let c = 0; c < 3; c++) {
      const cPhi = phase0 + (c / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
      const tTop = 0.06;
      const hTop = _acnhRaycastLobe(lb, Math.sin(tTop) * Math.cos(cPhi), Math.cos(tTop), Math.sin(tTop) * Math.sin(cPhi));
      if (hTop) {
        const iTop = _acnhPolyInterAO(hTop.px, hTop.py, hTop.pz, pi, lobes);
        if (!iTop.buried) {
          _acnhEmitPolyLeaf(
            sink, lb, pi, lobes, tTop, cPhi, hTop, iTop.ao,
            baseHLen * 0.98, baseHW * 1.00, (rnd() - 0.5) * 0.36, 0.28 + rnd() * 0.08, (rnd() - 0.5) * 0.14,
            0.0, c % 2 === 0, rnd(), 0.08, 0.055 + c * 0.010, modeFlag, c, c === 1
          );
        }
      }
    }
  }

  return _acnhSinkToGeo(sink);
}

let _ultraHedgeLeafMat = null;
let _ultraHedgeLeafDepthMat = null;

function _getUltraHedgeLeafMaterial() {
  if (_ultraHedgeLeafMat) return _ultraHedgeLeafMat;
  const leafTex = getAcnhHedgeLeafAtlasTexture() || getAcnhBoxwoodLeafTexture();
  const leafNormTex = getAcnhHedgeLeafNormalTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    side: THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
  });
  mat.extensions = { derivatives: true };
  mat.userData._noVColBake = true;
  mat.userData._watercolorFoliage = true;
  mat.customProgramCacheKey = () => 'campus_acnh_hedge_boxwood_v15';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBoxwoodLeafTex = { value: leafTex };
    sh.uniforms.uBoxwoodNormTex = { value: leafNormTex };
    sh.uniforms.uPxPass = PIXEL_SHADING_UNIFORMS.uPxPass;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aHbUv;\nattribute vec4 aLeafMeta;\nattribute vec4 aLeafMeta2;\nvarying vec2 vHbUv;\nvarying vec3 vHbWPos;\nvarying vec3 vHbWNorm;\nvarying vec3 vHbViewN;\nvarying vec4 vHbMeta;\nvarying vec4 vHbMeta2;'
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vHbUv = aHbUv;
        vHbMeta = aLeafMeta;
        vHbMeta2 = aLeafMeta2;
        vec4 _hbWp = modelMatrix * vec4(transformed, 1.0);
        vHbWPos = _hbWp.xyz;
        vec3 _hbWn = normalize(mat3(modelMatrix) * objectNormal);
        vHbWNorm = _hbWn;
        vHbViewN = normalize((viewMatrix * vec4(_hbWn, 0.0)).xyz);`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uBoxwoodLeafTex;
        uniform sampler2D uBoxwoodNormTex;
        uniform float uPxPass;
        varying vec2 vHbUv;
        varying vec3 vHbWPos;
        varying vec3 vHbWNorm;
        varying vec3 vHbViewN;
        varying vec4 vHbMeta;
        varying vec4 vHbMeta2;
        float _hbH2(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float _hbN2(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(_hbH2(i), _hbH2(i + vec2(1.0, 0.0)), u.x), mix(_hbH2(i + vec2(0.0, 1.0)), _hbH2(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        vec3 _hbPerturb(vec3 viewN, vec3 wPos, vec2 uv, vec2 mapXY, float strength) {
          vec3 p = -vViewPosition;
          vec3 q0 = dFdx(p);
          vec3 q1 = dFdy(p);
          vec2 st0 = dFdx(uv);
          vec2 st1 = dFdy(uv);
          vec3 q1perp = cross(q1, viewN);
          vec3 q0perp = cross(viewN, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x;
          vec3 B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          if (det < 1e-10) return viewN;
          float sc = inversesqrt(det);
          return normalize(viewN + (T * (mapXY.x * strength * sc) + B * (mapXY.y * strength * sc)));
        }`
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        {
          // 厚实圆倒角叶片切空间法线（strength 0.85 让圆边斜面真实捕获天空与太阳反光！）
          vec4 _hbNt = texture2D(uBoxwoodNormTex, vHbUv);
          vec2 _hbNxy = _hbNt.rg * 2.0 - 1.0;
          normal = _hbPerturb(normalize(vHbViewN), vHbWPos, vHbUv, _hbNxy, 0.86);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec4 lf = texture2D(uBoxwoodLeafTex, vHbUv);
          if (lf.a < 0.48) discard;
          vec4 nt = texture2D(uBoxwoodNormTex, vHbUv);
          vec3 hn = normalize(vHbWNorm);
          float hFrac = clamp(vHbMeta.y, 0.0, 1.0);
          float topMask = smoothstep(-0.20, 0.92, hn.y);
          float fbmRaw = _hbN2(vHbWPos.xz * 0.55 + vec2(vHbWPos.y * 0.70, -4.3)) * 0.52
                       + _hbN2(vHbWPos.xz * 1.48 + vec2(-9.1, vHbWPos.y * 1.35)) * 0.48;
          float fbmH = smoothstep(0.20, 0.80, fbmRaw);
          // 柔和奶绿团簇起伏（绝不把暗部压到 sat=100% 毒菠菜绿！）
          float clump = 0.88 + 0.22 * fbmH;
          float sunDot = clamp(dot(hn, normalize(vec3(0.45, 0.85, 0.32))) * 0.5 + 0.5, 0.0, 1.0);
          // 1:1 像素标定动森 left_clump.png（保留 v15 亮度，收紧 R/B 消除发白粉笔感，回归 P50 #6DBF53 / P95 #91ED64 / sat 52–60%！）
          vec3 cDeep = vec3(0.052, 0.258, 0.044);
          vec3 cMid  = vec3(0.132, 0.505, 0.064);
          vec3 cLit  = vec3(0.242, 0.725, 0.096);
          vec3 cTop  = vec3(0.350, 0.865, 0.118);
          float dyeT = clamp(hFrac * 0.42 + topMask * 0.24 + sunDot * 0.14 + (fbmH - 0.5) * 0.24 + vHbMeta2.y * 0.26, 0.0, 1.0);
          vec3 dyed = mix(cDeep, cMid, smoothstep(0.04, 0.36, dyeT));
          dyed = mix(dyed, cLit, smoothstep(0.28, 0.68, dyeT));
          dyed = mix(dyed, cTop, smoothstep(0.62, 0.96, dyeT));
          float mHue = nt.b;
          vec3 hueShift = mix(vec3(0.92, 0.98, 0.94), vec3(1.06, 1.04, 0.90), mHue);
          float leafHue = vHbMeta.w;
          vec3 perLeaf = mix(vec3(0.93, 0.98, 0.94), vec3(1.07, 1.05, 0.88), smoothstep(0.20, 0.82, leafHue));
          vec3 hCol = dyed * clump * hueShift * perLeaf * (0.86 + 0.28 * lf.r);
          // 暖嫩黄绿「厚叶圆倒角反光色」（高饱和果汁黄绿，拒绝发白粉笔描边！）
          vec3 bevelCol = mix(vec3(0.30, 0.78, 0.13), vec3(0.46, 0.94, 0.18), smoothstep(0.12, 0.86, dyeT));
          hCol = mix(hCol, bevelCol, lf.g * 0.28 * (0.40 + 0.60 * sunDot));
          // 清透鼠尾草绿接触影（底限 0.50，既有深浅呼吸又不发黑脏污）
          float ovSh = clamp(mix(1.0, mix(0.56, 1.0, lf.b), vHbMeta2.x) * mix(0.72, 1.08, clamp((vHbMeta.z - 0.55) / 0.58, 0.0, 1.0)), 0.50, 1.12);
          vec3 shTint = mix(vec3(0.74, 0.90, 0.76), vec3(1.0), min(1.0, ovSh));
          float footAO = mix(0.74, 1.0, smoothstep(0.0, 0.26, hFrac));
          vec3 litOut = hCol * shTint * footAO;
          diffuseColor.rgb = ovSh <= 1.0 ? (litOut * ovSh) : mix(litOut, litOut * 1.08 + vec3(0.024, 0.045, 0.008), ovSh - 1.0);
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float _ht = smoothstep(-0.15, 0.92, normalize(vHbWNorm).y);
          reflectedLight.indirectDiffuse *= mix(1.56, 1.06, _ht);
          reflectedLight.directDiffuse *= mix(1.00, 0.82, _ht);
          // 暖嫩果冻「厚叶圆边反光 + 柔和蜡质高光」（保持 sat 52–60%，绝不漂白！）
          vec4 _hLf = texture2D(uBoxwoodLeafTex, vHbUv);
          vec3 _hVd = normalize(vViewPosition);
          vec3 _hSunV = normalize((viewMatrix * vec4(normalize(vec3(0.42, 0.86, 0.30)), 0.0)).xyz);
          vec3 _hHalf = normalize(_hSunV + _hVd);
          float _hSpec = pow(max(dot(normal, _hHalf), 0.0), 11.0);
          float _hFr = pow(1.0 - clamp(abs(dot(normal, _hVd)), 0.0, 1.0), 2.2);
          float _bevelGlow = _hLf.g * (0.35 + 0.65 * _hFr);
          reflectedLight.directSpecular += vec3(0.55, 0.94, 0.16) * _hSpec * (0.30 + 0.70 * _hLf.g) * 0.26;
          reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, vec3(0.42, 0.88, 0.14), 0.45) * (_bevelGlow * 0.26 + _hFr * 0.14);
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        // 0.86：关闭 pixel-pass 1px 黑墨描边，同时与结构 1.00 MSAA 混合永落 [0.86, 1.00]，根除假 isBike/foliage 描边频闪！
        gl_FragColor.a = (uPxPass > 0.5) ? 0.86 : 1.0;`
      );
  };
  _ultraHedgeLeafMat = mat;
  return mat;
}

function _getUltraHedgeLeafDepthMaterial() {
  if (_ultraHedgeLeafDepthMat) return _ultraHedgeLeafDepthMat;
  const leafTex = getAcnhHedgeLeafAtlasTexture() || getAcnhBoxwoodLeafTexture();
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => 'campus_acnh_hedge_boxwood_depth_v14';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBoxwoodLeafTex = { value: leafTex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aHbUv;\nvarying vec2 vHbdUv;')
      .replace('#include <project_vertex>', 'vHbdUv = aHbUv;\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uBoxwoodLeafTex;\nvarying vec2 vHbdUv;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(uBoxwoodLeafTex, vHbdUv).a < 0.48) discard;');
  };
  _ultraHedgeLeafDepthMat = mat;
  return mat;
}

// 发射一片 2×3（6 顶点 4 三角形）纵向柔拱「修长杏仁黄杨单叶」（1:1 复刻 丝滑垂帘！），
// 支持 2×2 图集 4 款单叶 + 随机水平镜像（8 种形态）；仅拦截中轴落入树干圆柱的叶片，零穿模零秃斑！
function _acnhEmitSleekHedgeLeaf(sink, cx, cy, cz, wnx, wnz, yBot, yTop, hl, hw, flare, rot, bank, arch, ovMask, reliefAO, tileIdx, mirrorU, normPitchBias, seed, rejectXZ) {
  let ux = wnz, uz = -wnx;
  const ul = Math.hypot(ux, uz) || 1;
  ux /= ul; uz /= ul;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const rux = ux * cr, ruy = sr, ruz = uz * cr;
  const rvx = -ux * sr, rvy = cr, rvz = -uz * sr;
  const cf = Math.cos(flare), sf = Math.sin(flare);
  const tvx = rvx * cf - wnx * sf;
  const tvy = rvy * cf;
  const tvz = rvz * cf - wnz * sf;
  const lnx = rvx * sf + wnx * cf;
  const lny = rvy * sf;
  const lnz = rvz * sf + wnz * cf;
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const lux = rux * cb + lnx * sb;
  const luy = ruy * cb + lny * sb;
  const luz = ruz * cb + lnz * sb;
  const bnx = -rux * sb + lnx * cb;
  const bny = -ruy * sb + lny * cb;
  const bnz = -ruz * sb + lnz * cb;

  if (rejectXZ) {
    // 拦截中心或内侧 3cm 落入树干内的叶片，既消除树干旁裸切绿盒、又绝不让叶尖钻进紫色树皮！
    if (rejectXZ(cx, cz)) return false;
    if (rejectXZ(cx - tvx * hl * 0.25, cz - tvz * hl * 0.25)) return false;
    if (rejectXZ(cx + tvx * hl * 0.25, cz + tvz * hl * 0.25)) return false;
  }

  const base = sink.count;
  const sideTint = (seed - 0.5) * 0.28; // 柔和微调，主要体积明暗由灌木团簇 fBM 与 reliefAO 主导
  const invSpan = 1.0 / Math.max(0.20, yTop - yBot);
  const u0 = (tileIdx & 1) * 0.5 + 0.008;
  const v0 = (tileIdx >> 1) * 0.5 + 0.008;
  const span = 0.484;
  for (let iy = 0; iy < 3; iy++) {
    const cv = iy - 1; // -1(底尖) / 0(拱腹) / +1(顶茎)
    const archN = cv === 0 ? arch : (cv === 1 ? -arch * 0.65 : -arch * 0.25);
    const vUv = v0 + (iy * 0.5) * span;
    for (let ix = 0; ix < 2; ix++) {
      const cu = ix === 0 ? -1 : 1;
      const vx = cx + lux * cu * hw + tvx * cv * hl + bnx * archN;
      const vy = cy + luy * cu * hw + tvy * cv * hl + bny * archN;
      const vz = cz + luz * cu * hw + tvz * cv * hl + bnz * archN;
      const vh = Math.max(0, Math.min(1, (vy - yBot) * invSpan));
      const ang = Math.max(-0.42, Math.min(1.52, -0.28 + Math.pow(vh, 1.15) * 1.76 + normPitchBias));
      const snx = wnx * Math.cos(ang), sny = Math.sin(ang), snz = wnz * Math.cos(ang);
      sink.verts.push(vx, vy, vz);
      sink.norms.push(snx, sny, snz);
      sink.lobeNs.push(snx, sny, snz);
      sink.localRefs.push(vx, vy, vz);
      sink.metas.push(1.0, vh, (0.94 - cv * 0.06) * reliefAO, seed);
      sink.meta2s.push(ovMask, sideTint, 1.0 - vh, 2.0);
      const uRaw = mirrorU ? (1 - ix) : ix;
      sink.uvs.push(u0 + uRaw * span, vUv);
      sink.count++;
    }
  }
  sink.idxs.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 5, base + 2, base + 5, base + 4);
  return true;
}

/**
 * 极致档：1:1 复刻动森「全高朝下垂叠圆枕灌木/树篱」（1 DrawCall）：
 * - 从顶脊一路铺到底缘（4–6 层错缝叠瓦），每一片都是真实的 3D 朝下垂叠水滴叶（v）；
 * - 顶排叶基锚在顶面脊线，顺滑翻卷垂过圆肩；侧面各排叶基内收藏入上排之下、叶尖外翘逐层收紧；
 * - 最底排尖叶尖(v)垂落轻触草坪/路缘形成柔美扇贝底边；两端转角向外扇开包覆 90° 硬立棱；
 * - 整篱采用连续圆枕法线与同源经典色阶，彻底告别「平面砖块 + 顶部假发条」；自动避让全部树干！
 */
function buildUltraHedgeLeafShell(rootGroup) {
  let scanRoot = rootGroup.parent;
  while (scanRoot && scanRoot.parent) {
    scanRoot = scanRoot.parent;
  }
  if (!scanRoot) return null;
  let hasLiveShell = false;
  scanRoot.traverse((o) => { if (o?.name === 'acnh_ultra_hedges') hasLiveShell = true; });
  if (!hasLiveShell || !scanRoot.userData._shelledHedgeMeshes) {
    scanRoot.userData._shelledHedgeMeshes = new WeakSet();
  }
  const shelledMeshes = scanRoot.userData._shelledHedgeMeshes;
  const isHedgeMat = (m) => m === CAMPUS_HEDGE_MAT || (m?.customProgramCacheKey && String(m.customProgramCacheKey()).startsWith('campus_hedge_watercolor_'));
  const pendingHedgeObjs = [];
  scanRoot.traverse((obj) => {
    if (!obj || !obj.isMesh || !obj.visible || obj.userData?.campusGeneratedTree || shelledMeshes.has(obj)) return;
    const mat = obj.material;
    const isArr = Array.isArray(mat);
    if ((isArr ? mat.some(isHedgeMat) : isHedgeMat(mat)) && obj.geometry?.getAttribute?.('position')?.count >= 3) {
      pendingHedgeObjs.push(obj);
    }
  });
  if (!pendingHedgeObjs.length) return null;

  scanRoot.updateMatrixWorld(true);
  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();

  const trunkBuckets = new Map();
  const mTmp = new THREE.Matrix4();
  const vTmp = new THREE.Vector3();
  const addTrunk = (x, z, r) => {
    const gx = Math.floor(x * 0.5), gz = Math.floor(z * 0.5);
    const key = (gx + 4096) * 8192 + (gz + 4096);
    let arr = trunkBuckets.get(key);
    if (!arr) { arr = []; trunkBuckets.set(key, arr); }
    arr.push(x, z, r * r);
  };
  scanRoot.traverse((obj) => {
    if (!obj || !obj.isInstancedMesh || !obj.count || !obj.userData?.campusGeneratedTree) return;
    if (obj.name && (obj.name.includes('shrub') || obj.name.includes('Ultra') || obj.name.includes('cl_ultra_'))) return;
    const gPos = obj.geometry?.getAttribute?.('position');
    const gMeta = obj.geometry?.getAttribute?.('aMeta');
    if (!gPos || !gMeta) return;
    const isSl = obj.name && obj.name.includes('slender');
    let geomTrunkR = isSl ? 0.24 : 0.46;
    let maxR2 = 0;
    for (let k = 0; k < gPos.count; k++) {
      if (gMeta.getX(k) >= 0.75) continue;
      const py = gPos.getY(k);
      if (py < 0.35 || py > 2.4) continue;
      const r2 = gPos.getX(k) * gPos.getX(k) + gPos.getZ(k) * gPos.getZ(k);
      if (r2 > maxR2) maxR2 = r2;
    }
    if (maxR2 > 0.01) geomTrunkR = Math.max(0.20, Math.sqrt(maxR2));
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, mTmp);
      const e = mTmp.elements;
      const sx = Math.hypot(e[0], e[1], e[2]) || 1.0;
      const sz = Math.hypot(e[8], e[9], e[10]) || 1.0;
      const sXZ = Math.max(sx, sz);
      vTmp.setFromMatrixPosition(mTmp);
      if (obj.matrixWorld) vTmp.applyMatrix4(obj.matrixWorld).applyMatrix4(invRoot);
      addTrunk(vTmp.x, vTmp.z, Math.max(0.16, geomTrunkR * sXZ - 0.01));
    }
  });
  const hitsTrunk = (x, z) => {
    const gx = Math.floor(x * 0.5), gz = Math.floor(z * 0.5);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = trunkBuckets.get((gx + dx + 4096) * 8192 + (gz + dz + 4096));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 3) {
          const ex = x - arr[i], ez = z - arr[i + 1];
          if (ex * ex + ez * ez < arr[i + 2]) return true;
        }
      }
    }
    return false;
  };

  // 低频域扭曲非周期 2D fBM：营造 1.4–3.2m 宽广柔润的缓丘起伏（像实拍那样顺滑圆润，绝非碎坑疙瘩或规律香肠！）
  const h2 = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vn2 = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbmRaw = (x, y) => (
    vn2(x * 0.34 + 11.3, y * 0.34 - 7.1) * 0.56 +
    vn2(x * 0.82 - 23.7, y * 0.82 + 19.4) * 0.30 +
    vn2(x * 1.75 + 5.2,  y * 1.75 + 31.8) * 0.14
  );
  const fbm2 = (x, y) => {
    const wx = (vn2(x * 0.28 + 3.1, y * 0.28 + 14.7) - 0.5) * 1.6;
    const wy = (vn2(x * 0.28 - 19.2, y * 0.28 - 6.4) - 0.5) * 1.6;
    const t = Math.max(0, Math.min(1, (fbmRaw(x + wx, y + wy) - 0.24) / 0.52));
    return t * t * (3 - 2 * t);
  };
  const sampleWallRelief = (sW, yW, faceSeed) => {
    const h = fbm2(sW * 0.58 + faceSeed, yW * 0.90 - faceSeed * 0.6);
    const eps = 0.14;
    const ds = (fbm2((sW + eps) * 0.58 + faceSeed, yW * 0.90 - faceSeed * 0.6) - fbm2((sW - eps) * 0.58 + faceSeed, yW * 0.90 - faceSeed * 0.6)) / (2 * eps);
    const dy = (fbm2(sW * 0.58 + faceSeed, (yW + eps) * 0.90 - faceSeed * 0.6) - fbm2(sW * 0.58 + faceSeed, (yW - eps) * 0.90 - faceSeed * 0.6)) / (2 * eps);
    return { h, ds, dy };
  };
  const sampleTopRelief = (wx, wz) => {
    const h = fbm2(wx * 0.82 + 41.2, wz * 0.82 - 17.8);
    const eps = 0.14;
    const dx = (fbm2((wx + eps) * 0.82 + 41.2, wz * 0.82 - 17.8) - fbm2((wx - eps) * 0.82 + 41.2, wz * 0.82 - 17.8)) / (2 * eps);
    const dz = (fbm2(wx * 0.82 + 41.2, (wz + eps) * 0.82 - 17.8) - fbm2(wx * 0.82 + 41.2, (wz - eps) * 0.82 - 17.8)) / (2 * eps);
    return { h, dx, dz };
  };

  const sink = _acnhMakeSink();
  const rnd = mulberry32(0x73e12d);
  // v15 动森「软萌厚叶圆枕灌木」（饱满可爱比例 + 圆倒角边缘反光 + 柔和奶油鼠尾草色阶！）：
  const HL = 0.132, HW = 0.114;
  const MAX_VERTS = 4400000;
  let edgeCount = 0, skippedCap = 0;
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const mInst = new THREE.Matrix4(), mFull = new THREE.Matrix4();
  const topSeen = new Set();
  const edgeSeen = new Set();

  // 顶脊柔和横展叶丛（3 叶弧形铺过圆肩，z 层严格递增零互穿）
  const emitCrestRosette = (hx, hy, hz, ex, ez, nx, nz, yBot, yTop, baseFlare, baseYaw, baseTilt, scale, endYawBias, aoBase, ovBase) => {
    const offsets = [
      { s: -0.095, y: 0.002, z: -0.010, rot: -1.06, yaw: -0.42, fl:  0.04, sc: 0.90, ao: 0.88, st: -0.06 },
      { s:  0.095, y: 0.004, z: -0.004, rot:  1.06, yaw:  0.42, fl:  0.04, sc: 0.92, ao: 0.92, st: -0.02 },
      { s:  0.000, y: 0.014, z:  0.018, rot:  0.00, yaw:  0.00, fl: -0.04, sc: 1.04, ao: 1.04, st:  0.14 },
    ];
    for (let i = 0; i < offsets.length; i++) {
      if (sink.count >= MAX_VERTS) { skippedCap++; return; }
      const o = offsets[i];
      const yaw = Math.max(-1.08, Math.min(1.08, baseYaw + endYawBias + o.yaw + (rnd() - 0.5) * 0.28));
      const cnx = nx * Math.cos(yaw) + ex * Math.sin(yaw);
      const cnz = nz * Math.cos(yaw) + ez * Math.sin(yaw);
      const rot = Math.max(-1.32, Math.min(1.32, baseTilt + o.rot + (rnd() - 0.5) * 0.26));
      const flare = Math.max(0.56, Math.min(1.52, baseFlare + o.fl + (rnd() - 0.5) * 0.16));
      const sc = scale * o.sc * (0.90 + rnd() * 0.22);
      const cx = hx + ex * o.s * scale + cnx * o.z;
      const cz = hz + ez * o.s * scale + cnz * o.z;
      const cy = Math.max(yBot + 0.12, Math.min(yTop + 0.22, hy + o.y * scale + (rnd() - 0.5) * 0.020));
      const bank = (rnd() - 0.5) * 0.10;
      _acnhEmitSleekHedgeLeaf(
        sink, cx, cy, cz, cnx, cnz, yBot, yTop + 0.22,
        HL * sc, HW * sc, flare, rot, bank, 0.026 + (rnd() * 0.008), ovBase, aoBase * o.ao,
        Math.floor(rnd() * 4), rnd() > 0.5, o.st + (rnd() - 0.5) * 0.16, rnd(), hitsTrunk
      );
    }
  };

  // 采样灌木侧面中频球团起伏（波长 ~0.65–1.05m）与水平斜率（左坡 <0 / 右坡 >0 用于自然包覆方向！）
  const sampleClump = (sW, faceSeed) => {
    const c0 = fbm2(sW * 1.48 + faceSeed, 2.3 + faceSeed * 0.17);
    const eps = 0.12;
    const cL = fbm2((sW - eps) * 1.48 + faceSeed, 2.3 + faceSeed * 0.17);
    const cR = fbm2((sW + eps) * 1.48 + faceSeed, 2.3 + faceSeed * 0.17);
    return { val: c0, slope: (cR - cL) / (2 * eps) };
  };

  const emitTopEdge = (P0, P1, nx, nz, yBot, yTop, hSpan) => {
    const dx = P1[0] - P0[0], dz = P1[2] - P0[2];
    const len = Math.hypot(dx, dz);
    if (len < 0.20) return;
    if (sink.count >= MAX_VERTS) { skippedCap++; return; }
    const ax = Math.round(P0[0] * 10), az = Math.round(P0[2] * 10);
    const bx = Math.round(P1[0] * 10), bz = Math.round(P1[2] * 10);
    const ek = (ax < bx || (ax === bx && az <= bz))
      ? `${ax},${az}:${bx},${bz}:${Math.round(yTop * 10)}:${Math.round(nx * 4)},${Math.round(nz * 4)}`
      : `${bx},${bz}:${ax},${az}:${Math.round(yTop * 10)}:${Math.round(nx * 4)},${Math.round(nz * 4)}`;
    if (edgeSeen.has(ek)) return;
    edgeSeen.add(ek);
    edgeCount++;
    const ex = dx / len, ez = dz / len;
    const uSign = (ex * nz - ez * nx) >= 0 ? 1 : -1;
    const faceSeed = Math.round(nx * 3) * 13.7 + Math.round(nz * 3) * 29.3;

    // 1) 柔和起伏顶脊：前带直接跨压圆肩前唇（lat=0.02），彻底消除刀切顶棱与水平断线！
    const latBands = len >= 0.72 ? [0.02, 0.29] : [0.07];
    for (let bi = 0; bi < latBands.length; bi++) {
      let sTop = 0.10 + (bi % 2) * 0.14 + rnd() * 0.08;
      while (sTop < len - 0.05 && sink.count < MAX_VERTS) {
        const f = sTop / len;
        const lat = latBands[bi] + (rnd() - 0.5) * 0.06;
        const rx = P0[0] + dx * f - nx * lat;
        const rz = P0[2] + dz * f - nz * lat;
        const key = `${Math.round(rx * 4.0)},${Math.round(yTop * 2.5)},${Math.round(rz * 4.0)}`;
        if (!topSeen.has(key)) {
          topSeen.add(key);
          const sW = rx * ex + rz * ez;
          const topR = sampleTopRelief(rx, rz);
          const cl = sampleClump(sW, faceSeed);
          const ry = yTop + (bi === 0 ? -0.012 : 0.026) + topR.h * 0.058 + cl.val * 0.042;
          const baseFlare = bi === 0 ? (0.68 + (1.0 - cl.val) * 0.16) : 1.32;
          const nearS = f * len < 0.26, nearE = (1 - f) * len < 0.26;
          const endY = nearS ? -0.45 : (nearE ? 0.45 : 0.0);
          emitCrestRosette(
            rx, ry, rz, ex, ez, nx, nz, yBot, yTop,
            baseFlare, (rnd() - 0.5) * 0.36 - cl.slope * 0.22,
            -cl.slope * 0.42 * uSign + (rnd() - 0.5) * 0.34,
            0.90 + rnd() * 0.24 + cl.val * 0.10, endY,
            0.78 + 0.30 * Math.max(topR.h, cl.val), 0.28
          );
        }
        sTop += 0.22 + rnd() * 0.10;
      }
    }

    // 2) 有机错相「灌木球团垂簇」侧面（饱满软叶 + 充足顶点数余量，零触顶裁剪）
    const colStep = 0.168;
    const nCols = Math.max(2, Math.round(len / colStep));
    const nRowsBase = Math.max(4, Math.min(6, Math.ceil(hSpan / 0.165)));
    for (let c = 0; c < nCols; c++) {
      if (sink.count >= MAX_VERTS) { skippedCap++; return; }
      // 每列独立随机水平抖动与垂直错相（彻底粉碎鱼鳞横排与规则网格！）
      const tBase = (c + 0.5 + (rnd() - 0.5) * 0.62) / nCols;
      const tk = Math.max(0.03, Math.min(0.97, tBase));
      const px = P0[0] + dx * tk, pz = P0[2] + dz * tk;
      const sW = px * ex + pz * ez;
      const topR = sampleTopRelief(px, pz);
      const cl = sampleClump(sW, faceSeed);
      const wallR = sampleWallRelief(sW, 0.5, faceSeed);
      const moundVal = cl.val * 0.68 + wallR.h * 0.32;
      const topLift = 0.008 + topR.h * 0.056 + cl.val * 0.038;
      // 关键：每列纵向相位大幅错开 (±0.48 行距)，再配合不同列数 (4..5) 打破任何水平齐线！
      const colPhase = (rnd() - 0.5) * 0.92 + (cl.val - 0.5) * 0.65;
      const nearStart = tk * len < 0.26, nearEnd = (1 - tk) * len < 0.26;
      const endBias = nearStart ? -0.58 * (1 - (tk * len) / 0.26) : (nearEnd ? 0.58 * (1 - ((1 - tk) * len) / 0.26) : 0.0);
      const altCol = (c & 1) === 0 ? 1 : -1;

      const yTopC = Math.max(yBot + 0.16, yTop + topLift - 0.075);
      const yBotC = yBot + 0.11 + (rnd() - 0.5) * 0.045;
      const ySpanC = Math.max(0.14, yTopC - yBotC);
      const stepY = ySpanC / Math.max(1, nRowsBase - 0.8);

      for (let r = 0; r < nRowsBase; r++) {
        if (sink.count >= MAX_VERTS) { skippedCap++; return; }
        // 每列垂直高度由 colPhase 整体错位，并在首尾自然收进圆肩/草根
        const yOff = (r + (r === 0 ? 0.0 : (r === nRowsBase - 1 ? 0.0 : colPhase * 0.42))) * stepY;
        const hyRaw = yTopC - yOff + (rnd() - 0.5) * 0.042;
        const vFrac = Math.max(0, Math.min(1, (yTopC - hyRaw) / ySpanC));
        const hy = r === 0
          ? Math.max(yTop - 0.068, Math.min(yTop + topLift - 0.028, hyRaw))
          : Math.max(yBot + 0.095, Math.min(yTop + topLift - 0.065, hyRaw));

        // 严格「上排在外、下排在内」+ 明显球团外鼓/凹谷内收 + 奇偶列 8mm 微错，零黑三角穿腹！
        const dDepth = 0.022 + (1.0 - vFrac) * 0.056 + moundVal * 0.052 + (c & 1) * 0.008;
        // 方向由球团斜率自然决定：左坡向左展、右坡向右展、团心交替轻摆，顶部肩区弧度放大！
        const slopeFollow = -Math.max(-0.95, Math.min(0.95, cl.slope * 0.62));
        const shoulderBoost = 1.0 + (1.0 - vFrac) * 0.55;
        const sway = (altCol * (0.14 + rnd() * 0.22) + (rnd() - 0.5) * 0.20);
        const rot = Math.max(-1.12, Math.min(1.12, (slopeFollow * 0.68 * uSign + sway * 0.66) * shoulderBoost));
        const yaw = Math.max(-0.98, Math.min(0.98, endBias + slopeFollow * 0.38 + (rnd() - 0.5) * 0.32));
        const flare = r === 0
          ? Math.max(0.36, Math.min(0.88, 0.56 + (1.0 - moundVal) * 0.14 + (rnd() - 0.5) * 0.16))
          : Math.max(0.10, Math.min(0.76, 0.16 + (1.0 - vFrac) * 0.28 + moundVal * 0.16 + (rnd() - 0.5) * 0.12));

        const cnx = nx * Math.cos(yaw) + ex * Math.sin(yaw);
        const cnz = nz * Math.cos(yaw) + ez * Math.sin(yaw);
        const sc = (0.78 + rnd() * 0.36) * (0.90 + moundVal * 0.20);
        // 强球团明暗：谷底深翠(0.62..0.76)、鼓包嫩亮(1.02..1.14)，打破鱼鳞平铺！
        const aoClump = r === 0
          ? (0.86 + 0.26 * moundVal)
          : (0.62 + 0.44 * moundVal) * (0.80 + 0.24 * (1.0 - vFrac));
        const ovBase = r === 0 ? 0.30 : 0.72;
        const normBias = (moundVal - 0.45) * 0.42 + (rnd() - 0.5) * 0.18;

        _acnhEmitSleekHedgeLeaf(
          sink, px + nx * dDepth, hy, pz + nz * dDepth, cnx, cnz, yBot, yTop + 0.22,
          HL * sc, HW * sc, flare, rot, (rnd() - 0.5) * 0.09, 0.025 + moundVal * 0.014,
          ovBase, aoClump, Math.floor(rnd() * 4), rnd() > 0.5, normBias, rnd(), hitsTrunk
        );
      }
    }
  };

  for (let oi = 0; oi < pendingHedgeObjs.length; oi++) {
    const obj = pendingHedgeObjs[oi];
    shelledMeshes.add(obj);
    if (sink.count >= MAX_VERTS) { skippedCap++; continue; }
    const mat = obj.material;
    const isArr = Array.isArray(mat);
    const pos = obj.geometry.getAttribute('position');
    if (!pos || pos.count < 3) return;
    const idx = obj.geometry.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    const ranges = [];
    if (isArr && obj.geometry.groups && obj.geometry.groups.length) {
      for (const g of obj.geometry.groups) {
        if (isHedgeMat(mat[g.materialIndex])) {
          const t0 = Math.floor(g.start / 3);
          const t1 = Math.min(triCount, Math.floor((g.start + (g.count === Infinity ? triCount * 3 : g.count)) / 3));
          if (t1 > t0) ranges.push([t0, t1]);
        }
      }
    } else {
      ranges.push([0, triCount]);
    }
    if (!ranges.length) continue;

    const processMatrix = (matWorld) => {
      mFull.multiplyMatrices(invRoot, matWorld);
      for (let ri = 0; ri < ranges.length; ri++) {
        const [t0, t1] = ranges[ri];
        for (let t = t0; t < t1; t++) {
          if (sink.count >= MAX_VERTS) { skippedCap++; return; }
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          vA.fromBufferAttribute(pos, i0).applyMatrix4(mFull);
          vB.fromBufferAttribute(pos, i1).applyMatrix4(mFull);
          vC.fromBufferAttribute(pos, i2).applyMatrix4(mFull);
          const e1x = vB.x - vA.x, e1y = vB.y - vA.y, e1z = vB.z - vA.z;
          const e2x = vC.x - vA.x, e2y = vC.y - vA.y, e2z = vC.z - vA.z;
          let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
          const nl = Math.hypot(nx, ny, nz);
          if (nl < 1e-4) continue;
          nx /= nl; ny /= nl; nz /= nl;
          if (Math.abs(ny) > 0.35) continue;
          const triMinY = Math.min(vA.y, vB.y, vC.y);
          const triMaxY = Math.max(vA.y, vB.y, vC.y);
          const hSpan = triMaxY - triMinY;
          if (hSpan < 0.25 || hSpan > 3.0) continue;
          const pts = [[vA.x, vA.y, vA.z], [vB.x, vB.y, vB.z], [vC.x, vC.y, vC.z]];
          const topPts = pts.filter((p) => p[1] >= triMaxY - 0.04);
          const botPts = pts.filter((p) => p[1] <= triMinY + 0.04);
          if (topPts.length === 2 && botPts.length === 1) {
            const hl2 = Math.hypot(nx, nz) || 1;
            emitTopEdge(topPts[0], topPts[1], nx / hl2, nz / hl2, triMinY, triMaxY, hSpan);
          }
        }
      }
    };

    if (obj.isInstancedMesh) {
      const cnt = Math.min(obj.count || 0, 2500);
      for (let i = 0; i < cnt; i++) {
        obj.getMatrixAt(i, mInst);
        mInst.premultiply(obj.matrixWorld);
        processMatrix(mInst);
      }
    } else {
      processMatrix(obj.matrixWorld);
    }
  }

  const geo = _acnhSinkToGeo(sink);
  if (!geo) return null;
  // 为 MeshStandardMaterial 提供平滑圆枕法线，与 CAMPUS_HEDGE_MAT v7 共享完全一致的光照管线！
  geo.setAttribute('normal', geo.getAttribute('aCrownN'));
  geo.setAttribute('aHbUv', geo.getAttribute('uv'));
  geo.deleteAttribute('aLobeN');
  geo.deleteAttribute('aLocalRef');
  const mesh = new THREE.Mesh(geo, _getUltraHedgeLeafMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.customDepthMaterial = _getUltraHedgeLeafDepthMaterial();
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.userData.campusGeneratedTree = true;
  mesh.userData._hedgeStats = { verts: sink.count, edges: edgeCount, skippedCap };
  mesh.name = 'acnh_ultra_hedges';
  return mesh;
}

const ACNH_TREE_VAR_GLSL = /* glsl */ `
float _acHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// 严格 0mm 对齐经典版 instanceMatrix（原位置/原旋转/原高宽缩放），仅输出 treeSeed 供单棵树柔和生态色差！
vec3 _acApplyVar(vec3 localPos, vec2 rootXZ, out float treeSeed) {
  treeSeed = _acHash(floor(rootXZ * 0.5) + vec2(13.7, 29.1));
  return localPos;
}
`;

function createCartoonLeafShellDepthMaterial() {
  const leafTex = getAcnhSingleLeafAtlasTexture() || getAcnhLeafTexture();
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => 'campus_acnh_1to1_depth_v3';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAcnhLeafTex = { value: leafTex };
    sh.uniforms.uClTime = CAMPUS_3TO2_UNIFORMS.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLeafMeta;\nuniform float uClTime;\nvarying vec2 vAcUv;\nvarying float vAcKind;\n' + ACNH_TREE_VAR_GLSL)
      .replace(
        '#include <project_vertex>',
        `vAcUv = uv;
        vAcKind = aLeafMeta.x;
        mat4 _acM = modelMatrix;
        vec3 _acP = transformed;
        #ifdef USE_INSTANCING
          _acM = modelMatrix * instanceMatrix;
          float _acSeed = 0.0;
          _acP = _acApplyVar(transformed, _acM[3].xz, _acSeed);
        #endif
        vec3 _acWp = (_acM * vec4(_acP, 1.0)).xyz;
        if (aLeafMeta.x > 0.5 && aLeafMeta.x < 2.5) {
          float _wAmp = 0.022 * (0.25 + 0.75 * aLeafMeta.y);
          _acWp.x += sin(uClTime * 1.5 + _acWp.x * 0.42 + _acWp.z * 0.36 + aLeafMeta.w * 6.28) * _wAmp;
          _acWp.z += cos(uClTime * 1.25 + _acWp.z * 0.40 + aLeafMeta.w * 4.71) * _wAmp * 0.7;
        }
        vec4 mvPosition = viewMatrix * vec4(_acWp, 1.0);
        gl_Position = projectionMatrix * mvPosition;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uAcnhLeafTex;\nvarying vec2 vAcUv;\nvarying float vAcKind;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (vAcKind > 0.5 && vAcKind < 1.5) {
          if (texture2D(uAcnhLeafTex, vAcUv).a < 0.48) discard;
        }`
      );
  };
  return mat;
}

const _ACNH_WC_NOISE_GLSL = (WC_FRAG_PARS.match(/float wcHash3[\s\S]*?float wcTintWash[\s\S]*?\r?\n}\r?\n/) || [''])[0];
const _ACNH_WC_PALETTE_GLSL = (WC_FRAG_PARS.match(/void wcGetPalette[\s\S]*?\r?\n}\r?\n/) || [''])[0];

function createCartoonLeafShellMaterial(shared) {
  const leafTex = getAcnhSingleLeafAtlasTexture() || getAcnhLeafTexture();
  const leafNormTex = getAcnhSingleLeafNormalTexture();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    uniforms: {
      uAcnhLeafTex: { value: leafTex },
      uAcnhLeafNormTex: { value: leafNormTex },
      uSunDir: shared.uSunWorld,
      uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uSunsetFactor: CAMPUS_3TO2_UNIFORMS.uSunsetFactor,
      uSeasonAutumn: shared.uSeasonAutumn,
      uSnowAmount: CAMPUS_3TO2_UNIFORMS.uSnowAmount,
      uTime: CAMPUS_3TO2_UNIFORMS.uTime,
      uPxPass: PIXEL_SHADING_UNIFORMS.uPxPass,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCrownN;
      attribute vec3 aLobeN;
      attribute vec3 aLocalRef;
      attribute vec4 aLeafMeta;
      attribute vec4 aLeafMeta2;
      #ifdef USE_INSTANCING
        attribute vec2 aPalette;
      #endif
      uniform float uTime;
      varying vec3 vWPos;
      varying vec3 vLocalRef;
      varying vec3 vCrownN;
      varying vec3 vLobeN;
      varying vec4 vMeta;
      varying vec4 vMeta2;
      varying vec2 vUv;
      varying vec2 vPal;
      varying vec3 vInstCol;
      varying float vCamDist;
      ${ACNH_TREE_VAR_GLSL}
      void main() {
        vMeta = aLeafMeta;
        vMeta2 = aLeafMeta2;
        vUv = uv;
        vLocalRef = aLocalRef;
        mat4 mW = modelMatrix;
        vec3 p = position;
        float tSeed = 0.25;
        #ifdef USE_INSTANCING
          mW = modelMatrix * instanceMatrix;
          vPal = aPalette;
          p = _acApplyVar(position, mW[3].xz, tSeed);
        #else
          vPal = vec2(0.0, 0.0);
        #endif
        #ifdef USE_INSTANCING_COLOR
          vInstCol = instanceColor;
        #else
          vInstCol = vec3(1.0);
        #endif
        vec3 wp = (mW * vec4(p, 1.0)).xyz;
        if (aLeafMeta.x > 0.5 && aLeafMeta.x < 2.5) {
          float wAmp = 0.020 * (0.25 + 0.75 * aLeafMeta.y);
          wp.x += sin(uTime * 1.5 + wp.x * 0.42 + wp.z * 0.36 + aLeafMeta.w * 6.28) * wAmp;
          wp.z += cos(uTime * 1.25 + wp.z * 0.40 + aLeafMeta.w * 4.71) * wAmp * 0.7;
        }
        vWPos = wp;
        mat3 nMat = mat3(mW);
        vCrownN = normalize(nMat * aCrownN);
        vLobeN = normalize(nMat * aLobeN);
        vec4 mvPos = viewMatrix * vec4(wp, 1.0);
        vCamDist = length(mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAcnhLeafTex;
      uniform sampler2D uAcnhLeafNormTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uSeasonAutumn;
      uniform float uSnowAmount;
      uniform float uPxPass;
      varying vec3 vWPos;
      varying vec3 vLocalRef;
      varying vec3 vCrownN;
      varying vec3 vLobeN;
      varying vec4 vMeta;
      varying vec4 vMeta2;
      varying vec2 vUv;
      varying vec2 vPal;
      varying vec3 vInstCol;
      varying float vCamDist;

      float _acN2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // 直接复用经典版 wcHash3 / wcNoise3 / wcTintWash / wcGetPalette，确保五调子色彩与原版 1:1 严格一致！
      ${_ACNH_WC_NOISE_GLSL}
      ${_ACNH_WC_PALETTE_GLSL}

      // 经典原版昼夜/夕阳环境融合 + 明暗交界桃紫笔意 + 暗腹天蓝底晕（与 wcShade 完全同源！）
      vec3 _acApplyClassicEnv(vec3 outCol, float litWeight, float h) {
        vec3 wcLitEnv = mix(mix(vec3(1.0), uSunTint * 1.06, 0.42), mix(vec3(1.0), uSunTint * 1.18, 0.66), uSunsetFactor);
        vec3 wcShdEnv = mix(vec3(0.90, 0.94, 1.16), vec3(0.78, 0.84, 1.26), uSunsetFactor);
        vec3 wcDayEnv = mix(wcShdEnv, wcLitEnv, litWeight);
        vec3 res = outCol * mix(vec3(0.068, 0.105, 0.195), wcDayEnv, uDayFactor);
        float nearFresh = 1.0 - smoothstep(18.0, 48.0, vCamDist);
        float nearCrownGlow = nearFresh * litWeight * smoothstep(0.42, 0.92, h);
        vec3 sunLeafTrans = mix(vec3(0.032, 0.048, 0.006), vec3(0.068, 0.040, 0.012), uSunsetFactor);
        res += sunLeafTrans * nearCrownGlow * uDayFactor;
        float wcTerm = 4.0 * litWeight * (1.0 - litWeight);
        vec3 wcRim = mix(vec3(0.008, 0.007, 0.014), vec3(0.032, 0.014, 0.026), uSunsetFactor) * wcTerm;
        vec3 wcShdLift = mix(vec3(0.003, 0.005, 0.016), vec3(0.010, 0.009, 0.032), uSunsetFactor) * (1.0 - litWeight);
        res += (wcRim + wcShdLift) * uDayFactor;
        return res;
      }

      void main() {
        float partKind = vMeta.x;
        float h = vMeta.y;
        float crevAO = vMeta.z;
        vec3 nL = normalize(vLobeN);
        vec3 nC = normalize(vCrownN);
        vec3 sDir = normalize(uSunDir);
        float modeFlag = vMeta2.w;

        // 1) 绿篱 3D 顶檐叠叶裙边（modeFlag > 1.5，与 CAMPUS_HEDGE_MAT v6 同步）
        if (modeFlag > 1.5) {
          vec4 tex = texture2D(uAcnhLeafTex, vUv);
          if (tex.a < 0.48) discard;
          vec3 cSun, cHi, cLit, cShd, cDeep;
          wcGetPalette(0.0, cSun, cHi, cLit, cShd, cDeep);
          float gradT = clamp(h * 0.62 + max(0.0, nL.y) * 0.42 + vMeta2.y * 0.45, 0.0, 1.0);
          vec3 col = mix(cShd, cLit, smoothstep(0.05, 0.48, gradT));
          col = mix(col, cHi, smoothstep(0.45, 0.82, gradT));
          col = mix(col, cSun, smoothstep(0.78, 1.00, gradT) * 0.55);
          col *= (0.56 + 0.60 * tex.r);
          vec3 edgeCol = mix(cLit * 1.24, cSun, smoothstep(0.20, 0.80, gradT));
          col = mix(col, edgeCol, tex.g * 0.48 * (0.38 + 0.62 * gradT));
          float ovAO = mix(1.0, 0.34 + 0.66 * tex.b, vMeta2.x);
          col = mix(cDeep * vec3(0.56, 0.66, 0.74), col, clamp(ovAO * crevAO, 0.24, 1.0));
          gl_FragColor = vec4(_acApplyClassicEnv(col, gradT, h), (uPxPass > 0.5) ? 0.86 : 1.0);
          return;
        }

        // 2) 雪松 / 塔柏（partKind ≈ 2.0，沿用经典松柏五调子：亮面/明暗交界/檐底重影/天光反光）
        if (partKind > 1.5 && partKind < 2.5) {
          vec3 cSun, cHi, cLit, cShd, cDeep;
          wcGetPalette(4.0, cSun, cHi, cLit, cShd, cDeep);
          vec3 keySun = normalize(vec3(sDir.x * 0.65, max(0.78, sDir.y), sDir.z * 0.65));
          float ndl = dot(nL, keySun);
          float tierT = vMeta2.x;
          float wash = wcTintWash(vLocalRef);
          float needle = (_acN2(vec2(vUv.x * 4.5, vUv.y * 3.0)) - 0.5) * 0.16;
          float litBase = ndl + h * 0.15 + (1.0 - tierT) * 0.09 + wash * 0.06 + needle;
          vec3 pCoreCol = cDeep * mix(vec3(0.58, 0.64, 0.86), vec3(0.46, 0.50, 0.90), uSunsetFactor);
          float pCoreBand = smoothstep(-0.34, 0.06, ndl) * (1.0 - smoothstep(0.22, 0.54, ndl));
          vec3 pSkyBncDir = normalize(vec3(-sDir.x * 0.85, 0.08, -sDir.z * 0.85));
          float pBncM = smoothstep(0.71, 0.82, dot(nL, pSkyBncDir) + wash * 0.04) * smoothstep(0.08, -0.28, ndl);
          vec3 pBounceCol = cShd * mix(vec3(1.12, 1.07, 1.22), vec3(1.22, 1.04, 1.34), uSunsetFactor);
          vec3 darkCol = mix(cDeep, cShd, 0.38 + 0.22 * h);
          darkCol = mix(darkCol, pCoreCol, pCoreBand * 0.65);
          darkCol = mix(darkCol, pBounceCol, pBncM * 0.45);
          float pLitM = smoothstep(0.32, 0.58, litBase);
          float pHiM = smoothstep(0.62, 0.84, litBase);
          vec3 col = mix(darkCol, cLit, pLitM);
          col = mix(col, mix(cHi, cSun, smoothstep(0.74, 0.96, litBase) * 0.65), pHiM);
          col = mix(col, cHi, (1.0 - smoothstep(0.0, 0.20, tierT)) * 0.16);
          col = mix(mix(darkCol, cDeep, 0.45), col, crevAO);
          float litW = clamp(pLitM * 0.55 + pHiM * 0.45, 0.0, 1.0) * mix(0.22, 1.0, crevAO);
          vec3 outCol = col * vInstCol;
          if (uSnowAmount > 0.01 && vWPos.x < 1050.0) {
            float snTop = smoothstep(0.16, 0.50, nL.y + wash * 0.16 + (1.0 - tierT) * 0.22) * crevAO;
            vec3 snCol = mix(vec3(0.78, 0.79, 0.99), vec3(1.00, 0.984, 0.925), litW);
            outCol = mix(outCol, snCol, snTop * uSnowAmount * 0.96);
          }
          gl_FragColor = vec4(_acApplyClassicEnv(outCol, litW, h), (uPxPass > 0.5) ? 0.86 : 1.0);
          return;
        }

        // 3) 阔叶 & 灌木：直接 1:1 复刻经典 wcShade 五大调子（亮面 / 暖阳块面光斑 / 过渡中绿 / 明暗交界线 / 青蓝暗腹 / 天光反光 / 地面反光）！
        bool isLeaf = partKind < 2.5;
        vec4 tex = vec4(0.5, 0.0, 1.0, 1.0);
        if (isLeaf) {
          tex = texture2D(uAcnhLeafTex, vUv);
          if (tex.a < 0.48) discard;
        }

        vec3 cSun, cHi, cLit, cShd, cDeep;
        wcGetPalette(vPal.x, cSun, cHi, cLit, cShd, cDeep);
        // 1:1 原样还原动森样图实测鲜亮草木色阶（ACNH_TRUE_PALETTE；设 false 一行切回经典青绿）
        if (vPal.x < 3.5) {
          cSun  = vec3(0.407, 0.896, 0.138); // #ABF368
          cHi   = vec3(0.292, 0.776, 0.122); // #93E462
          cLit  = vec3(0.210, 0.515, 0.095); // #7EC058 明快鲜嫩春绿
          cShd  = vec3(0.115, 0.295, 0.072); // #60944A 暗部保持清朗活力，绝不沉闷！
          cDeep = vec3(0.042, 0.135, 0.040); // #386839 仅深谷留重影
        }

        vec3 n = normalize(nL * 0.66 + nC * 0.34);
        vec3 nTex = vec3(0.5, 0.5, 0.5);
        vec3 nLeaf = n;
        if (isLeaf) {
          vec4 ntRaw = texture2D(uAcnhLeafNormTex, vUv);
          nTex = ntRaw.rgb;
          vec2 nmXY = ntRaw.rg * 2.0 - 1.0;
          // 屏幕导数余切空间法线贴图（自动兼容 mirrorU 与双面叶片！零额外顶点属性！）
          vec3 dp1 = dFdx(vWPos), dp2 = dFdy(vWPos);
          vec2 duv1 = dFdx(vUv), duv2 = dFdy(vUv);
          vec3 dp2perp = cross(dp2, n);
          vec3 dp1perp = cross(n, dp1);
          vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
          vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
          float det = max(dot(T, T), dot(B, B));
          if (det > 1e-10) {
            float sc = inversesqrt(det);
            nLeaf = normalize(n + (T * (nmXY.x * 0.58 * sc) + B * (nmXY.y * 0.58 * sc)));
          }
          nTex.z = ntRaw.a; // 薄缘透光遮罩
        }
        vec3 keySun = normalize(vec3(sDir.x * 0.34, max(0.91, sDir.y), sDir.z * 0.34));
        float ndlMacro = dot(n, keySun);
        float ndlLeaf = dot(nLeaf, keySun);
        float ndl = ndlMacro + (ndlLeaf - ndlMacro) * 0.36;
        float wash = wcTintWash(vLocalRef);
        float isShrubProto = step(0.5, modeFlag) * (1.0 - step(1.5, modeFlag));
        float tuck = 1.0 - smoothstep(0.14, 0.72, dot(nL, nC));
        float litEff = ndl * 0.74 + n.y * 0.22 + (nLeaf.y - n.y) * 0.14 + (h - 0.48) * 0.10 - tuck * 0.14;

        const float T_HI = 0.56;
        const float T_LO = 0.42;

        // ① 亮面 + 暖阳块面光斑
        vec3 spotSun = normalize(vec3(sDir.x * 0.56, max(0.80, sDir.y), sDir.z * 0.56));
        float facetSun = dot(nL, spotSun);
        float dapplePool = wcNoise3(vLocalRef * 0.92 + vec3(1.7)) * 0.65
                         + wcNoise3(vLocalRef * 1.95 + vec3(4.1, 7.3, 2.9)) * 0.35;
        float spotScore = facetSun * 0.66 + dapplePool * 0.48 + h * 0.15 + isShrubProto * 0.12;
        float sunSpotMask = smoothstep(0.85, 0.93, spotScore);
        vec3 hiCol = mix(cHi, cSun, sunSpotMask * 0.88)
                   * mix(vec3(0.97, 0.99, 1.02), vec3(1.04, 1.02, 0.96), clamp(wash + 0.55 + h * 0.18, 0.0, 1.0));

        // ② 暗面五大调子（明暗交界重影 cCore + 清澈青蓝暗腹 shdBase + 天光反光 cBounceSky + 地面反光 cBounceGnd）
        float belowDistAll = clamp((T_LO - litEff) / 0.58, 0.0, 1.0);
        float coreBand = 1.0 - smoothstep(0.20, 0.52, belowDistAll);
        float coreTurn = smoothstep(0.42, -0.02, facetSun) * smoothstep(-0.78, -0.18, facetSun);
        float coreMask = clamp(coreBand * (0.66 + 0.48 * coreTurn), 0.0, 1.0);
        coreMask = max(coreMask, smoothstep(0.56, 0.76, tuck) * smoothstep(0.02, 0.16, belowDistAll) * 0.88);

        vec3 cCore = cDeep * mix(vec3(0.56, 0.62, 0.84), vec3(0.44, 0.48, 0.88), uSunsetFactor);
        vec3 shdBase = mix(cDeep, cShd, 0.48 + 0.28 * clamp(h + wash * 0.20, 0.0, 1.0));

        float bounceZone = smoothstep(0.50, 0.78, belowDistAll) * (1.0 - smoothstep(0.28, 0.58, h));
        vec3 skyBncDir = normalize(vec3(-sDir.x * 0.84, -0.14, -sDir.z * 0.84));
        vec3 gndBncDir = normalize(vec3( sDir.x * 0.24, -0.92,  sDir.z * 0.24));
        float skyBncM = smoothstep(0.73, 0.83, dot(nL, skyBncDir) + wash * 0.04) * bounceZone;
        float gndBncM = smoothstep(0.73, 0.83, dot(nL, gndBncDir) + wash * 0.03) * bounceZone;

        vec3 cBounceSky = mix(
          cShd * vec3(1.12, 1.05, 1.20) + vec3(0.007, 0.004, 0.014),
          cShd * vec3(1.22, 1.02, 1.32) + vec3(0.014, 0.006, 0.026),
          uSunsetFactor
        );
        vec3 cBounceGnd = mix(
          cShd * vec3(1.15, 1.09, 1.06) + vec3(0.008, 0.006, 0.008),
          cShd * vec3(1.28, 1.05, 1.14) + vec3(0.018, 0.008, 0.015),
          uSunsetFactor
        );

        vec3 shdCol = mix(shdBase, cCore, coreMask * 0.90);
        shdCol = mix(shdCol, cBounceSky, skyBncM * (1.0 - coreMask * 0.82) * 0.54);
        shdCol = mix(shdCol, cBounceGnd, gndBncM * (1.0 - coreMask * 0.80) * 0.46);

        vec3 litMid = cLit * (1.0 + wash * 0.06);
        vec3 col;
        float litWeight;
        float hiM = 0.0;
        float midM = 0.0;
        float sideTint = vMeta2.y;

        if (isShrubProto > 0.5) {
          float domeLit = clamp(n.y * 0.54 + 0.38 + ndl * 0.26 + (h - 0.45) * 0.28 - tuck * 0.22 + sideTint * 0.35, 0.0, 1.0);
          col = mix(cDeep, cShd, smoothstep(0.10, 0.52, domeLit));
          midM = smoothstep(0.46, 0.88, domeLit) * 0.85;
          col = mix(col, cLit, midM);
          hiM = smoothstep(0.62, 0.94, domeLit) * smoothstep(0.42, 0.85, h);
          col = mix(col, cHi, hiM);
          col = mix(col, cSun, smoothstep(0.84, 1.00, domeLit) * 0.50);
          col *= (1.0 + wash * 0.05);
          litWeight = clamp(domeLit * 0.72 + hiM * 0.28, 0.0, 1.0);
        } else {
          // 叠加各团块自身顶→底微光 + 柔和环境提亮（背阴面同样鲜嫩饱满，只留深谷重影！）
          float litLeaf = litEff + nL.y * 0.16 + 0.10 + wash * 0.055 + sideTint * 0.26 + (tex.b - 0.78) * 0.06;
          midM = smoothstep(T_LO - 0.15, T_LO + 0.10, litLeaf);
          hiM  = smoothstep(T_HI - 0.14, T_HI + 0.12, litLeaf);
          col = mix(shdCol, litMid, midM);
          col = mix(col, hiCol, hiM);
          float accentLeaf = smoothstep(0.025, 0.065, sideTint) * (1.0 - midM) * (1.0 - coreMask * 0.70);
          col = mix(col, cLit, accentLeaf * 0.16);
          col *= (1.0 + wash * 0.055);
          litWeight = clamp(hiM * 0.80 + midM * 0.20, 0.0, 1.0);
        }

        if (!isLeaf) {
          // 1:1 动森深森林绿内芯（清晰拉开子团块暗谷，绝非死灰蓝雾！）
          float coreMot = 0.78 + 0.32 * wcNoise3(vLocalRef * 3.8);
          vec3 coreDark = cDeep * vec3(0.55, 0.72, 0.52);
          vec3 coreLit = cShd * 0.62;
          col = mix(coreDark, coreLit, clamp(hiM * 0.65 + midM * 0.35, 0.0, 1.0)) * coreMot;
        } else {
          float val = tex.r;
          float edgeG = tex.g;
          float thinRim = nTex.z;
          // 1) 1:1 还原动森叶内浓郁苔藓斑驳对比（暗斑深橄榄绿 ↔ 亮面鲜嫩春绿！）
          float mHue = clamp((val - 0.50) * 1.90 + 0.5, 0.0, 1.0);
          vec3 hueMod = mix(
            vec3(0.68, 0.84, 0.66),
            vec3(1.16, 1.10, 0.86),
            mHue
          );
          col *= hueMod * (0.68 + 0.62 * val);
          // 2) 每片叶立体鼓面柔光（细腻哑光天鹅绒感）
          vec3 vDir = normalize(cameraPosition - vWPos);
          float fresnel = pow(1.0 - clamp(abs(dot(nLeaf, vDir)), 0.0, 1.0), 2.5);
          float leafSheen = (0.35 + 0.65 * clamp(dot(nLeaf, normalize(vec3(0.25, 0.92, 0.28))), 0.0, 1.0)) * fresnel;
          col += mix(cLit * 0.48, cHi * 0.42, litWeight) * leafSheen * 0.24;
          // 3) 利落鲜亮窄外缘描光（ref_leaf_grid.png 核心辨识特征：片片鲜明弹出！）
          vec3 rimDark = mix(cLit * 1.08, cHi * 0.90, 0.32 * (1.0 - coreMask * 0.55));
          vec3 rimLit = mix(cHi * 1.06, cSun * 1.04, hiM * 0.65);
          vec3 rimCol = mix(rimDark, rimLit, clamp(midM * 0.55 + hiM * 0.45, 0.0, 1.0));
          col = mix(col, rimCol, edgeG * 0.72);
          col += vec3(0.032, 0.068, 0.012) * thinRim * (0.35 + 0.65 * litWeight);
          // 4) 干净浓郁的森林绿上邻叶叠压投影（P5 #386437！）
          vec3 cOvShd = mix(cDeep * vec3(0.68, 0.80, 0.62), cShd * 0.78, clamp(hiM * 0.65 + midM * 0.35, 0.0, 1.0));
          float ovAO = mix(1.0, 0.38 + 0.62 * tex.b, vMeta2.x);
          float depthK = clamp(ovAO * crevAO, 0.30, mix(1.06, 1.00, hiM));
          col = depthK <= 1.0 ? mix(cOvShd, col, depthK) : (col * depthK);
        }

        vec3 outCol = col * vInstCol;
        if (uSnowAmount > 0.01 && vWPos.x < 1050.0) {
          float bSnowTop = smoothstep(0.20, 0.56, n.y + wash * 0.18 + (h - 0.42) * 0.18);
          float bSnEdge = 4.0 * litWeight * (1.0 - litWeight);
          vec3 bSnowCol = mix(vec3(0.79, 0.79, 0.99), vec3(1.00, 0.985, 0.925), litWeight) + vec3(0.058, 0.024, 0.092) * bSnEdge;
          outCol = mix(outCol, outCol * vec3(0.90, 0.92, 1.08) + vec3(0.04, 0.04, 0.07), uSnowAmount * 0.28);
          outCol = mix(outCol, bSnowCol, bSnowTop * uSnowAmount * 0.95);
        }

        // alpha = 0.86：关闭 pixel-pass 重叠叶片黑墨线，同时 MSAA 与结构 1.00 混合永落 [0.86, 1.00]，根除假描边频闪！
        gl_FragColor = vec4(_acApplyClassicEnv(outCol, litWeight, h), (uPxPass > 0.5) ? 0.86 : 1.0);
      }
    `,
  });
  mat.extensions = { derivatives: true };
  mat.userData.noPixelShade = true;
  return mat;
}
