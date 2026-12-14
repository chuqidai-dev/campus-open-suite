import * as THREE from '../../../vendor/three/build/three.module.js';
const PHOTO_SPOTS_GROUP_NAME = 'Campus_PhotoSpotsFlora';
const mountCampusPhotoSpotsFlora = null;

/**
 * 绿园专属 · 皮克敏风格「平头渐隐竖草签 + 局部重要节点小花簇」系统
 *
 * 设计要点（严格独立于 green-garden.js，零并发改文件冲突）：
 * 1. 仅作用于学院路校区 `Zone_GreenGarden` 内部真实草坪（自动避让道路/广场/湖面/假山石/绿篱/树干/思源楼与雪松石环，绝不波及操场或其他区域）；
 * 2. 竖草签：平头细矩形微缩草签（1 矩形 = 2 三角形），Y 轴圆柱广告牌 + 根部柔和透明渐隐融入草坪 + 顶部微幅随风轻摆，全园仅 1 DrawCall；
 * 3. 小花簇：仅在绿园 8 处核心景观节点（南门白色花架、中央百年雪松环、汉白玉拱桥头、北/西岸假山长椅、湖心岛、东南入口/东岸亲水阶、西南圆广场/西门广场）
 *    聚簇点缀白雏菊、矢车菊蓝/薰衣草紫野菊、黄蒲公英、小蕨叶与三叶草（1 张 1024×512 水彩图集，仅 1 DrawCall）；
 * 4. 渲染安全：`depthWrite=false` + `CustomBlending`（保持帧缓冲 Alpha 通道 0 改动），彻底绕开深度描边 Pass 杜绝黑边噪点，且 `receiveShadow=false` 零自阴影闪烁；
 *    `boundingSphere` 严格收束于绿园范围，离开绿园视锥即 0 DrawCall 零消耗。
 */

const FLORA_GROUP_NAME = 'GreenGarden_PikminFlora';

// 绿园世界坐标包络（local X ∈ [-148, 100], local Z ∈ [-420, -290]，placeZone offset = (0, -56)）
const GG_MIN_X = -148.0;
const GG_MAX_X = 100.0;
const GG_MIN_Z = -476.0;
const GG_MAX_Z = -346.0;
const GRID_CELL = 0.40;
const GRID_W = Math.ceil((GG_MAX_X - GG_MIN_X) / GRID_CELL); // 620
const GRID_H = Math.ceil((GG_MAX_Z - GG_MIN_Z) / GRID_CELL); // 325

// 绿园局部重要景观节点（世界坐标，仅在这些节点周围的草坪聚簇绽放手绘小花簇）
// types: 0=白雏菊, 1=矢车菊蓝, 2=薰衣草紫, 3=金黄蒲公英, 4=双朵小白花, 5=小蕨叶, 6=三叶草, 7=淡粉小花
const GREEN_GARDEN_FLOWER_NODES = [
  // 1. 正南白色花架大门广场左右迎宾草坪角
  { name: 'south_gate_west',  x: -35.2, z: -361.5, rMin: 0.6, rMax: 5.8, clusters: 4, palette: [0, 7, 1, 3, 4] },
  { name: 'south_gate_east',  x: -10.2, z: -361.5, rMin: 0.6, rMax: 5.8, clusters: 4, palette: [0, 7, 2, 3, 4] },
  // 2. 中央百年大雪松圆环正圆外缘草坪（正圆外径 11.65m + 15cm 收边 = 11.80m，花丛疏朗散落于收边外侧草地）
  { name: 'central_cedar_ring', x: -22.6, z: -409.6, rMin: 12.25, rMax: 15.8, clusters: 14, palette: [0, 7, 1, 2, 3, 4] },
  // 3. 汉白玉单孔拱桥西侧亲水半岛 & 桥南岸草角
  { name: 'arch_bridge_west', x: 45.2,  z: -359.2, rMin: 0.6, rMax: 5.8, clusters: 5, palette: [1, 0, 3, 2, 4] },
  { name: 'arch_bridge_south', x: 59.5, z: -354.5, rMin: 0.6, rMax: 4.8, clusters: 3, palette: [0, 3, 1, 7, 4] },
  // 4. 北岸 H1 假山阶梯口、山顶西肩 & 北背坡叠台转折口袋花簇
  { name: 'north_hill_benches',       x: 45.2, z: -432.5, rMin: 0.8, rMax: 7.4, clusters: 5, palette: [2, 1, 0, 7, 4] },
  { name: 'north_hill_back_terraces', x: 46.2, z: -451.2, rMin: 0.8, rMax: 6.2, clusters: 4, palette: [0, 7, 2, 1, 4] },
  // 5. 西岸 H2 假山阶梯口、山顶北肩 & 西坡林荫转折台花簇
  { name: 'west_hill_plaza',          x: 39.8, z: -395.5, rMin: 0.8, rMax: 6.4, clusters: 4, palette: [3, 0, 1, 2, 4] },
  { name: 'west_hill_back_terraces',  x: 33.4, z: -397.8, rMin: 0.6, rMax: 4.8, clusters: 3, palette: [1, 0, 7, 3, 4] },
  // 6. 湖心水禽小岛绿顶
  { name: 'lake_island',      x: 66.8,  z: -388.8, rMin: 0.4, rMax: 4.6, clusters: 3, palette: [0, 3, 1, 4] },
  // 7. 东南入口拼花广场 & 东岸三阶亲水石台草缘
  { name: 'se_entrance_lawn', x: 83.2,  z: -361.5, rMin: 0.8, rMax: 5.8, clusters: 4, palette: [7, 0, 1, 3, 4] },
  { name: 'east_water_steps', x: 79.8,  z: -412.5, rMin: 0.8, rMax: 5.8, clusters: 4, palette: [1, 0, 7, 2, 4] },
  // 8. 西南圆形广场外缘 & 西门大广场东缘迎宾草角
  { name: 'sw_circle_east',   x: 10.8,  z: -379.2, rMin: 9.6, rMax: 14.2, clusters: 4, palette: [0, 3, 2, 1, 4] },
  { name: 'west_gate_lawn',   x: -82.5, z: -414.0, rMin: 0.8, rMax: 6.4, clusters: 4, palette: [0, 1, 3, 7, 4] },
];

// 绿园林荫成片野花甸（世界坐标有机多边形，自然色带群落 + 羽化花缘 + 蕨叶三叶草衬底，与节点花共用 1 DrawCall）
// types: 0=白雏菊, 1=矢车菊蓝, 2=薰衣草紫, 3=金黄蒲公英, 4=双朵小白花, 5=小蕨叶, 6=三叶草, 7=淡粉小花
// 弧形野花缘有机月牙多边形构造器（顺沿圆环广场外收边自然起伏收尖，两端留白避让路口）
function makeArcBorderPolyXZ(cx, cz, rIn, rOutBase, a0Deg, a1Deg, waveSeed = 1, segs = 12) {
  const a0 = (a0Deg * Math.PI) / 180;
  const a1 = (a1Deg * Math.PI) / 180;
  const outPts = [];
  const inPts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = a0 + (a1 - a0) * t;
    const taper = Math.sin(t * Math.PI); // 两端柔和收窄、中段自然丰满
    const undul = 0.5 + 0.5 * Math.sin(t * Math.PI * 3.0 + waveSeed * 1.9);
    const rO = rIn + 0.45 + (rOutBase - rIn - 0.45) * (0.38 + 0.62 * taper) * (0.78 + 0.28 * undul);
    const rI = rIn + 0.12 * (1.0 - taper);
    outPts.push([cx + Math.cos(a) * rO, cz + Math.sin(a) * rO]);
    inPts.push([cx + Math.cos(a) * rI, cz + Math.sin(a) * rI]);
  }
  return [...outPts, ...inPts.reverse()];
}

const GREEN_GARDEN_FLOWER_MEADOWS = [
  {
    name: 'north_woodland_glade',
    // 北门广场东侧至东北林荫空地（疏朗自然色带花境，留出林下绿草呼吸感，自动避让全部树干与北门广场）
    step: 0.64,
    density: 0.60,
    rimFeather: 1.75,
    outerScatter: 0.72,
    poly: [
      [-17.8, -455.6],
      [-17.2, -452.8],
      [-14.6, -451.8],
      [-11.8, -452.1],
      [-8.8,  -450.2],
      [-4.8,  -449.8],
      [-1.4,  -450.4],
      [1.2,   -452.2],
      [3.4,   -454.2],
      [4.2,   -457.5],
      [3.2,   -461.2],
      [0.8,   -464.2],
      [-2.2,  -466.2],
      [-5.4,  -465.0],
      [-8.2,  -462.6],
      [-11.6, -462.2],
      [-14.2, -459.4],
      [-16.4, -458.4],
    ],
  },
  // 中央雪松圆环外正圆收边（R=11.80m）外侧四象限疏朗自然花境（NW/NE/SE/SW，清雅呼吸感、避让四路口与庭院灯，0 新增 DrawCall）
  {
    name: 'central_ring_border_nw',
    step: 0.56,
    density: 0.72,
    rimFeather: 0.90,
    outerScatter: 0.70,
    poly: makeArcBorderPolyXZ(-22.6048, -409.6350, 12.05, 14.95, 194, 255, 1.3),
  },
  {
    name: 'central_ring_border_ne',
    step: 0.56,
    density: 0.72,
    rimFeather: 0.90,
    outerScatter: 0.70,
    poly: makeArcBorderPolyXZ(-22.6048, -409.6350, 12.05, 15.00, 285, 352, 2.7),
  },
  {
    name: 'central_ring_border_se',
    step: 0.56,
    density: 0.78,
    rimFeather: 0.90,
    outerScatter: 0.75,
    poly: makeArcBorderPolyXZ(-22.6048, -409.6350, 12.05, 14.95, 15, 75, 4.1),
  },
  {
    name: 'central_ring_border_sw',
    step: 0.56,
    density: 0.78,
    rimFeather: 0.90,
    outerScatter: 0.75,
    poly: makeArcBorderPolyXZ(-22.6048, -409.6350, 12.05, 15.00, 105, 171, 5.5),
  },
  // 2026-12-13 两座临湖山顶观景平台「山顶精致小花境」（sizeScale=0.68 严格控制在座椅座面 0.42m 以下的精致比例，自动避让石台/长椅/四叶草蒲公英团，0 新增 DrawCall）
  {
    name: 'h1_summit_bench_garden_west',
    step: 0.46,
    density: 0.68,
    sizeScale: 0.68,
    rimFeather: 0.45,
    outerScatter: 0.32,
    poly: [
      [36.8, -444.6], [39.8, -448.0], [44.5, -447.4],
      [44.4, -443.4], [38.6, -442.8],
    ],
  },
  {
    name: 'h1_summit_overlook_garden_east',
    step: 0.46,
    density: 0.66,
    sizeScale: 0.68,
    rimFeather: 0.42,
    outerScatter: 0.30,
    poly: [
      [46.8, -446.8], [48.4, -446.8], [49.7, -443.2],
      [47.0, -441.8],
    ],
  },
  {
    name: 'h2_summit_bench_garden_north',
    step: 0.46,
    density: 0.68,
    sizeScale: 0.68,
    rimFeather: 0.42,
    outerScatter: 0.30,
    poly: [
      [34.8, -400.0], [37.4, -402.0], [40.4, -400.2],
      [39.4, -398.4], [35.4, -398.4],
    ],
  },
  {
    name: 'h2_summit_overlook_garden_south',
    step: 0.46,
    density: 0.66,
    sizeScale: 0.68,
    rimFeather: 0.42,
    outerScatter: 0.30,
    poly: [
      [34.6, -395.8], [36.4, -393.2], [40.2, -393.5],
      [39.8, -395.4], [35.6, -396.0],
    ],
  },
];

// 2026-12-12 南北林带疏林透景后：外围绿篱内侧「林缘花境」断续自然花带（7–16m 一段、间隔 3–8m 留绿呼吸，前缘波浪起伏，自动避让园路/门广场/树干）
// zEdge = 绿篱内缘世界 Z，inward = 朝园内方向（北沿 +1、南沿 -1）
function makeBorderDriftPolys(x0, x1, zEdge, inward, seed) {
  const rr = mulberry32(seed);
  const out = [];
  let x = x0 + 1.0 + rr() * 3.0;
  while (x < x1 - 4.0) {
    const len = 7.0 + rr() * 9.0;
    const xe = Math.min(x1 - 0.8, x + len);
    if (xe - x < 4.0) break;
    const depth = 1.9 + rr() * 1.3;
    const ph = rr() * 6.28;
    const N = 12;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const px = x + (xe - x) * t;
      const taper = Math.pow(Math.sin(Math.PI * t), 0.55);
      const d = 0.35 + depth * taper * (0.82 + 0.26 * Math.sin(t * 8.5 + ph));
      pts.push([px, zEdge + inward * d]);
    }
    for (let i = N; i >= 0; i--) {
      const t = i / N;
      pts.push([x + (xe - x) * t, zEdge + inward * 0.22]);
    }
    out.push({ name: `perimeter_border_${seed}_${out.length}`, step: 0.40, density: 1.0, rimFeather: 0.60, outerScatter: 0.45, poly: pts });
    x = xe + 3.0 + rr() * 5.0;
  }
  return out;
}
GREEN_GARDEN_FLOWER_MEADOWS.push(
  // 北沿绿篱内缘 Z=-471.90（让开北门广场 X∈[-34,-11.2] 与东北小径口）
  ...makeBorderDriftPolys(-68.5, -36.0, -471.90, 1, 9101),
  ...makeBorderDriftPolys(-9.0, 30.0, -471.90, 1, 9102),
  ...makeBorderDriftPolys(37.0, 86.0, -471.90, 1, 9103),
  // 南沿绿篱内缘 Z=-348.08（让开正南花架门广场 X∈[-34,-11.2] 与拱桥南口）
  ...makeBorderDriftPolys(-131.0, -36.0, -348.08, -1, 9104),
  ...makeBorderDriftPolys(-9.0, 45.0, -348.08, -1, 9105),
  ...makeBorderDriftPolys(53.0, 89.0, -348.08, -1, 9106),
);

// 休憩座椅背后新月形小花境（读取 green-garden.js 导出的 restSpots，座椅局部帧：t 沿椅长、n 指向椅背后草坪）
function makeRestSpotBedPoly(cx, cz, tx, tz, nx, nz) {
  const N = 12;
  const half = 2.5;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = -half + 2 * half * u;
    const d = 0.62 + 1.55 * Math.pow(Math.sin(Math.PI * u), 0.8);
    pts.push([cx + tx * a + nx * d, cz + tz * a + nz * d]);
  }
  for (let i = N; i >= 0; i--) {
    const u = i / N;
    const a = -(half - 0.4) + 2 * (half - 0.4) * u;
    pts.push([cx + tx * a + nx * 0.55, cz + tz * a + nz * 0.55]);
  }
  return pts;
}

function pointInPolyXZ(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const hit = ((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / ((zj - zi) || 1e-9) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distToPolyEdgeXZ(px, pz, poly) {
  let minD2 = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0], az = poly[j][1];
    const bx = poly[i][0], bz = poly[i][1];
    const vx = bx - ax, vz = bz - az;
    const len2 = vx * vx + vz * vz;
    let t = len2 > 1e-9 ? ((px - ax) * vx + (pz - az) * vz) / len2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = px - (ax + vx * t);
    const dz = pz - (az + vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

const MEADOW_BOUNDS = GREEN_GARDEN_FLOWER_MEADOWS.map((m) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of m.poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
});

function isInFlowerMeadowCore(px, pz) {
  for (let i = 0; i < GREEN_GARDEN_FLOWER_MEADOWS.length; i++) {
    const b = MEADOW_BOUNDS[i];
    if (px < b.minX || px > b.maxX || pz < b.minZ || pz > b.maxZ) continue;
    const m = GREEN_GARDEN_FLOWER_MEADOWS[i];
    if (pointInPolyXZ(px, pz, m.poly) && distToPolyEdgeXZ(px, pz, m.poly) > 0.65) return true;
  }
  return false;
}

// 绿园重要节点花瓣雨锚点（覆盖正南白色花架门廊、中央雪松环、汉白玉拱桥、北/西岸假山长椅、湖心岛、东南入口/东岸亲水阶、西南圆/西门广场；
// 此外运行时还会自动探测绿园内全部 palId=5 粉红海棠花树，在每株海棠树冠下额外生成专属飘落花瓣！）
const GREEN_GARDEN_PETAL_NODES = [
  { name: 'south_gate_pergola', x: -22.6, z: -355.5, baseY: 0.18, radius: 8.8, height: 6.8, count: 72 },
  { name: 'central_cedar_ring', x: -22.6, z: -409.6, baseY: 0.18, radius: 9.2, height: 7.4, count: 52 },
  { name: 'arch_bridge_vista',  x: 49.5,  z: -364.5, baseY: 0.15, radius: 8.2, height: 6.8, count: 58 },
  { name: 'north_hill_benches', x: 45.5,  z: -431.5, baseY: 0.35, radius: 7.8, height: 6.8, count: 48 },
  { name: 'north_hill_summit',  x: 44.2,  z: -443.6, baseY: 3.35, radius: 6.2, height: 5.2, count: 38 },
  { name: 'west_hill_plaza',    x: 40.5,  z: -395.0, baseY: 0.25, radius: 7.2, height: 6.6, count: 40 },
  { name: 'west_hill_summit',   x: 38.0,  z: -397.4, baseY: 3.25, radius: 5.4, height: 5.0, count: 34 },
  { name: 'lake_island',        x: 66.8,  z: -388.8, baseY: 0.25, radius: 5.0, height: 5.8, count: 26 },
  { name: 'se_entrance_lawn',   x: 84.0,  z: -360.5, baseY: 0.18, radius: 7.2, height: 6.6, count: 42 },
  { name: 'east_water_steps',   x: 78.0,  z: -412.5, baseY: 0.18, radius: 6.8, height: 6.4, count: 38 },
  { name: 'sw_circle_plaza',    x: 10.8,  z: -379.2, baseY: 0.18, radius: 7.8, height: 6.4, count: 38 },
  { name: 'west_gate_lawn',     x: -82.5, z: -414.0, baseY: 0.18, radius: 7.2, height: 6.4, count: 38 },
];

// 老主楼东立面两侧绿化（北坪北京二号 / 南坪北京一号）世界坐标包络与局部节点花簇
const OM_MIN_X = 355.0;
const OM_MAX_X = 396.0;
const OM_MIN_Z = -477.0;
const OM_MAX_Z = -344.0;
const OM_GRID_W = Math.ceil((OM_MAX_X - OM_MIN_X) / GRID_CELL);
const OM_GRID_H = Math.ceil((OM_MAX_Z - OM_MIN_Z) / GRID_CELL);

// 老主楼两侧草坪克制雅致的小花点缀节点（世界坐标，留足绿草呼吸感，与可吹散蒲公英团呼应）
const OLD_MAIN_FLOWER_NODES = [
  // 北侧草坪（北京二号圆庭 (381.5,-454.0) 周边与树荫草缘）
  { name: 'om_n_bj2_nw',  x: 374.8, z: -459.4, rMin: 0.4, rMax: 3.4, clusters: 3, palette: [0, 3, 1, 4] },
  { name: 'om_n_bj2_sw',  x: 374.4, z: -449.2, rMin: 0.4, rMax: 3.4, clusters: 3, palette: [0, 7, 3, 4] },
  { name: 'om_n_bj2_ne',  x: 385.4, z: -461.8, rMin: 0.4, rMax: 3.2, clusters: 3, palette: [1, 0, 2, 4] },
  { name: 'om_n_tree_w',  x: 369.6, z: -439.8, rMin: 1.0, rMax: 4.4, clusters: 3, palette: [0, 2, 1, 3, 4] },
  { name: 'om_n_diag_e',  x: 385.8, z: -437.4, rMin: 0.6, rMax: 4.0, clusters: 3, palette: [0, 3, 7, 4] },
  { name: 'om_n_nw_lawn', x: 368.0, z: -466.0, rMin: 0.6, rMax: 4.4, clusters: 3, palette: [0, 1, 3, 4] },
  { name: 'om_n_wing_w',  x: 363.2, z: -442.5, rMin: 0.4, rMax: 3.0, clusters: 2, palette: [0, 7, 4] },
  // 南侧草坪（北京一号圆庭 (381.5,-366.0) 周边与树荫草缘）
  { name: 'om_s_bj1_nw',  x: 374.6, z: -371.6, rMin: 0.4, rMax: 3.4, clusters: 3, palette: [0, 3, 1, 4] },
  { name: 'om_s_bj1_sw',  x: 373.4, z: -361.4, rMin: 0.4, rMax: 3.4, clusters: 3, palette: [0, 7, 3, 4] },
  { name: 'om_s_bj1_se',  x: 384.8, z: -357.8, rMin: 0.4, rMax: 3.2, clusters: 3, palette: [1, 0, 2, 4] },
  { name: 'om_s_tree_w',  x: 369.6, z: -380.2, rMin: 1.0, rMax: 4.4, clusters: 3, palette: [0, 2, 1, 3, 4] },
  { name: 'om_s_diag_e',  x: 385.8, z: -382.6, rMin: 0.6, rMax: 4.0, clusters: 3, palette: [0, 3, 7, 4] },
  { name: 'om_s_sw_lawn', x: 368.0, z: -354.5, rMin: 0.6, rMax: 4.2, clusters: 3, palette: [0, 1, 3, 4] },
  { name: 'om_s_wing_w',  x: 363.2, z: -377.5, rMin: 0.4, rMax: 3.0, clusters: 2, palette: [0, 7, 4] },
];

// 确定性伪随机（保证跨刷新 100% 稳定复现）
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function hasAncestorMatching(obj, re) {
  let cur = obj;
  while (cur) {
    if (cur.name && re.test(cur.name)) return true;
    cur = cur.parent;
  }
  return false;
}

function isHiddenInHierarchy(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return true;
    cur = cur.parent;
  }
  return false;
}

function createSingleQuadGeo() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array([
    -0.5, 0.0, 0.0,
     0.5, 0.0, 0.0,
     0.5, 1.0, 0.0,
    -0.5, 1.0, 0.0,
  ]);
  const uv = new Float32Array([
    0.0, 0.0,
    1.0, 0.0,
    1.0, 1.0,
    0.0, 1.0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

/**
 * 栅格化实时场景中的 Zone_GreenGarden，精确提取：
 * - lawnY: 真实草坪与 H1/H2/湖心岛草坡高程
 * - blocked1: 退让 0.40m 的安全草坪掩码（自动避开全部道路/广场/水池/假山石/绿篱/长椅/树干/陡崖）
 * - blocked2: 退让 0.80m 的花簇中心掩码
 * - shade: 树冠投影斑驳柔阴掩码
 */
function rasterizeGreenGardenGrid(scene, greenZone) {
  const N = GRID_W * GRID_H;
  const lawnY = new Float32Array(N);
  lawnY.fill(-999.0);
  const blocked = new Uint8Array(N);
  // 白天太阳(118,130,86)与黄昏太阳(-152,54,78)真实斜投影树影/构筑影掩码（0..255），让影内草签与地面阴影 1:1 融合且无需 receiveShadow=true
  const shadeDayRaw = new Uint8Array(N);
  const shadeSunRaw = new Uint8Array(N);
  const DAY_SX = -118.0 / 130.0;
  const DAY_SZ = -86.0 / 130.0;
  const SUN_SX = 152.0 / 54.0;
  const SUN_SZ = -78.0 / 54.0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const sA = new THREE.Vector3();
  const sB = new THREE.Vector3();
  const sC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const box3 = new THREE.Box3();
  const ggBox = new THREE.Box3(
    new THREE.Vector3(GG_MIN_X - 24, -10, GG_MIN_Z - 24),
    new THREE.Vector3(GG_MAX_X + 24, 42, GG_MAX_Z + 24)
  );

  const rasterShadowTri = (pA, pB, pC, targetArr, sx, sz) => {
    const hA = Math.max(0.0, pA.y - 0.16);
    const hB = Math.max(0.0, pB.y - 0.16);
    const hC = Math.max(0.0, pC.y - 0.16);
    sA.set(pA.x + hA * sx, 0, pA.z + hA * sz);
    sB.set(pB.x + hB * sx, 0, pB.z + hB * sz);
    sC.set(pC.x + hC * sx, 0, pC.z + hC * sz);
    const minX = Math.min(sA.x, sB.x, sC.x);
    const maxX = Math.max(sA.x, sB.x, sC.x);
    const minZ = Math.min(sA.z, sB.z, sC.z);
    const maxZ = Math.max(sA.z, sB.z, sC.z);
    if (maxX < GG_MIN_X || minX > GG_MAX_X || maxZ < GG_MIN_Z || minZ > GG_MAX_Z) return;
    const ix0 = Math.max(0, Math.floor((minX - GG_MIN_X) / GRID_CELL));
    const ix1 = Math.min(GRID_W - 1, Math.floor((maxX - GG_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((minZ - GG_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(GRID_H - 1, Math.floor((maxZ - GG_MIN_Z) / GRID_CELL));
    const denom = (sB.z - sC.z) * (sA.x - sC.x) + (sC.x - sB.x) * (sA.z - sC.z);
    if (Math.abs(denom) < 1e-6) return;
    const invDenom = 1.0 / denom;
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = GG_MIN_Z + (iz + 0.5) * GRID_CELL;
      const rowOff = iz * GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = GG_MIN_X + (ix + 0.5) * GRID_CELL;
        const w0 = ((sB.z - sC.z) * (wx - sC.x) + (sC.x - sB.x) * (wz - sC.z)) * invDenom;
        if (w0 < -1e-4) continue;
        const w1 = ((sC.z - sA.z) * (wx - sC.x) + (sA.x - sC.x) * (wz - sC.z)) * invDenom;
        if (w1 < -1e-4) continue;
        if (1.0 - w0 - w1 < -1e-4) continue;
        targetArr[rowOff + ix] = 255;
      }
    }
  };

  const rasterTri = (mode, castShadowFlag) => {
    const minX = Math.min(vA.x, vB.x, vC.x);
    const maxX = Math.max(vA.x, vB.x, vC.x);
    const minZ = Math.min(vA.z, vB.z, vC.z);
    const maxZ = Math.max(vA.z, vB.z, vC.z);

    if (mode === 1 && castShadowFlag && Math.max(vA.y, vB.y, vC.y) > 0.65) {
      rasterShadowTri(vA, vB, vC, shadeDayRaw, DAY_SX, DAY_SZ);
      rasterShadowTri(vA, vB, vC, shadeSunRaw, SUN_SX, SUN_SZ);
    }

    if (maxX < GG_MIN_X || minX > GG_MAX_X || maxZ < GG_MIN_Z || minZ > GG_MAX_Z) return;

    const ix0 = Math.max(0, Math.floor((minX - GG_MIN_X) / GRID_CELL));
    const ix1 = Math.min(GRID_W - 1, Math.floor((maxX - GG_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((minZ - GG_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(GRID_H - 1, Math.floor((maxZ - GG_MIN_Z) / GRID_CELL));

    const denom = (vB.z - vC.z) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.z - vC.z);
    if (Math.abs(denom) < 1e-7) return;
    const invDenom = 1.0 / denom;

    const triMinY = Math.min(vA.y, vB.y, vC.y);
    const triMaxY = Math.max(vA.y, vB.y, vC.y);
    const eps = -1e-4;

    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = GG_MIN_Z + (iz + 0.5) * GRID_CELL;
      const rowOff = iz * GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = GG_MIN_X + (ix + 0.5) * GRID_CELL;
        const w0 = ((vB.z - vC.z) * (wx - vC.x) + (vC.x - vB.x) * (wz - vC.z)) * invDenom;
        if (w0 < eps) continue;
        const w1 = ((vC.z - vA.z) * (wx - vC.x) + (vA.x - vC.x) * (wz - vC.z)) * invDenom;
        if (w1 < eps) continue;
        const w2 = 1.0 - w0 - w1;
        if (w2 < eps) continue;

        const idx = rowOff + ix;
        if (mode === 0) {
          const y = w0 * vA.y + w1 * vB.y + w2 * vC.y;
          if (y > lawnY[idx]) lawnY[idx] = y;
        } else if (mode === 1) {
          const ly = lawnY[idx];
          if (ly > -100.0 && triMaxY >= ly - 0.16 && triMinY <= ly + 2.35) {
            blocked[idx] = 1;
          }
        }
      }
    }
  };

  const visitMeshTriangles = (obj, matPred, mode) => {
    const geo = obj.geometry;
    if (!geo) return;
    const posAttr = geo.attributes && geo.attributes.position;
    if (!posAttr) return;
    const idxAttr = geo.index;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

    // 收集需要光栅化的索引区段
    const ranges = [];
    if (Array.isArray(obj.material) && geo.groups && geo.groups.length > 0) {
      for (let gi = 0; gi < geo.groups.length; gi++) {
        const g = geo.groups[gi];
        const m = mats[g.materialIndex];
        if (matPred(m)) {
          const start = g.start;
          const end = g.count === Infinity
            ? (idxAttr ? idxAttr.count : posAttr.count)
            : (g.start + g.count);
          ranges.push([start, end]);
        }
      }
    } else if (matPred(mats[0])) {
      ranges.push([0, idxAttr ? idxAttr.count : posAttr.count]);
    }
    if (!ranges.length) return;

    const count = obj.isInstancedMesh ? obj.count : 1;
    if (!obj.isInstancedMesh) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (geo.boundingBox) {
        box3.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
        if (!box3.intersectsBox(ggBox)) return;
      }
    }

    const castShadowFlag = !!obj.castShadow;
    for (let ii = 0; ii < count; ii++) {
      if (obj.isInstancedMesh) {
        obj.getMatrixAt(ii, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
      } else {
        worldMat.copy(obj.matrixWorld);
      }

      for (let ri = 0; ri < ranges.length; ri++) {
        const [start, end] = ranges[ri];
        for (let k = start; k + 2 < end; k += 3) {
          const i0 = idxAttr ? idxAttr.getX(k) : k;
          const i1 = idxAttr ? idxAttr.getX(k + 1) : (k + 1);
          const i2 = idxAttr ? idxAttr.getX(k + 2) : (k + 2);
          vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
          vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
          vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);

          if (mode === 0) {
            // 仅收集朝上草坪顶面，排除底面和立崖
            e1.subVectors(vB, vA);
            e2.subVectors(vC, vA);
            fn.crossVectors(e1, e2);
            const len = fn.length();
            if (len < 1e-7) continue;
            if ((fn.y / len) < 0.65) continue;
            if (Math.max(vA.y, vB.y, vC.y) < -0.10) continue;
          }
          rasterTri(mode, castShadowFlag);
        }
      }
    }
  };

  greenZone.updateMatrixWorld(true);

  const SKIP_LAWN_RE = /CentralCedarRing|Waterfowl|Bird|Koi|Lotus|Reed|Foam|Reflection|GrassTufts/i;
  const SKIP_BLOCK_RE = /Waterfowl|Bird|Koi|Reflection|GrassTufts|Leaf|Leaves/i;

  // Pass 1：提取全部真实草坪顶面与草坡高程
  greenZone.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh) return;
    if (isHiddenInHierarchy(obj)) return;
    if (hasAncestorMatching(obj, SKIP_LAWN_RE)) return;
    visitMeshTriangles(obj, (m) => m === CAMPUS_LAWN_MAT, 0);
  });

  // Pass 2：所有非草坪实体（铺装/步石/广场/路缘/水池壁/假山石/绿篱/花架/长椅/思源楼/灯杆/单车等）标记为阻挡并同步斜投日/暮阴影
  greenZone.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh) return;
    if (isHiddenInHierarchy(obj)) return;
    if (hasAncestorMatching(obj, SKIP_BLOCK_RE)) return;
    const forceBlockAll = hasAncestorMatching(obj, /CentralCedarRing/i);
    visitMeshTriangles(obj, (m) => forceBlockAll || m !== CAMPUS_LAWN_MAT, 1);
  });

  // Pass 3：读取 Campus_CozyTrees（树干避让 + 精确沿太阳光线斜投影树冠阴影）与树池避让
  const markDisc = (arr, wx, wz, rad, val = 1) => {
    const r2 = rad * rad;
    const ix0 = Math.max(0, Math.floor((wx - rad - GG_MIN_X) / GRID_CELL));
    const ix1 = Math.min(GRID_W - 1, Math.floor((wx + rad - GG_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((wz - rad - GG_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(GRID_H - 1, Math.floor((wz + rad - GG_MIN_Z) / GRID_CELL));
    for (let iz = iz0; iz <= iz1; iz++) {
      const cz = GG_MIN_Z + (iz + 0.5) * GRID_CELL;
      const dz = cz - wz;
      const rowOff = iz * GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const cx = GG_MIN_X + (ix + 0.5) * GRID_CELL;
        const dx = cx - wx;
        if (dx * dx + dz * dz <= r2) arr[rowOff + ix] = val;
      }
    }
  };

  const markShadowCapsule = (arr, x0, z0, x1, z1, rad) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.min(18, Math.ceil(len / Math.max(0.65, rad * 0.65))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markDisc(arr, x0 + dx * t, z0 + dz * t, rad, 255);
    }
  };

  const cozyTrees = scene.getObjectByName('Campus_CozyTrees');
  const blossomTrees = [];
  if (cozyTrees) {
    cozyTrees.updateMatrixWorld(true);
    const tmpP = new THREE.Vector3();
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    cozyTrees.traverse((obj) => {
      if (!obj.isInstancedMesh || !obj.visible || obj.count <= 0) return;
      const geo = obj.geometry;
      if (!geo) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const geoMinY = bb ? bb.min.y : 0.0;
      const geoMaxY = bb ? bb.max.y : 4.0;
      const geoHalfXZ = bb ? Math.max(Math.abs(bb.max.x - bb.min.x), Math.abs(bb.max.z - bb.min.z)) * 0.5 : 1.0;
      const isCanopy = /canopy|foliage|leaf|crown/i.test(obj.name || '') || geoMinY > 0.65;
      const palAttr = geo.attributes && geo.attributes.aPalette;

      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        worldMat.decompose(tmpP, tmpQ, tmpS);
        // 放宽 22m 收集周边高树斜投进绿园的阴影
        if (tmpP.x < GG_MIN_X - 22 || tmpP.x > GG_MAX_X + 22 || tmpP.z < GG_MIN_Z - 22 || tmpP.z > GG_MAX_Z + 22) continue;
        const sy = Math.abs(tmpS.y);
        const yBot = Math.max(0.0, tmpP.y + geoMinY * sy - 0.16);
        const yTop = Math.max(yBot + 0.5, tmpP.y + geoMaxY * sy - 0.16);
        const rEst = geoHalfXZ * Math.max(Math.abs(tmpS.x), Math.abs(tmpS.z));
        // 自动探测绿园内全部 palId=5 粉红海棠花树（haitang_bloom），作为花瓣雨天然发射树冠
        if (
          palAttr &&
          Math.round(palAttr.getX(i)) === 5 &&
          tmpP.x >= GG_MIN_X && tmpP.x <= GG_MAX_X &&
          tmpP.z >= GG_MIN_Z && tmpP.z <= GG_MAX_Z
        ) {
          blossomTrees.push({
            x: tmpP.x,
            z: tmpP.z,
            baseY: Math.max(0.20, tmpP.y),
            topY: Math.max(3.6, tmpP.y + geoMaxY * sy),
            radius: Math.max(2.6, Math.min(5.2, rEst * 1.18)),
          });
        }
        const isUnifiedCozy = /^wc_/i.test(obj.name || '');
        if (!isCanopy) {
          if (tmpP.x >= GG_MIN_X - 2 && tmpP.x <= GG_MAX_X + 2 && tmpP.z >= GG_MIN_Z - 2 && tmpP.z <= GG_MAX_Z + 2) {
            if (yTop < 2.35) {
              markDisc(blocked, tmpP.x, tmpP.z, Math.min(1.6, Math.max(0.75, rEst * 0.92)), 1);
            } else {
              markDisc(blocked, tmpP.x, tmpP.z, 0.68, 1);
            }
          }
          // 细树干斜影
          if (yTop > 1.2) {
            const tr = Math.max(0.26, Math.min(0.55, rEst * 0.22));
            markShadowCapsule(shadeDayRaw, tmpP.x, tmpP.z, tmpP.x + yTop * DAY_SX, tmpP.z + yTop * DAY_SZ, tr);
            markShadowCapsule(shadeSunRaw, tmpP.x, tmpP.z, tmpP.x + Math.min(yTop, 10.0) * SUN_SX, tmpP.z + Math.min(yTop, 10.0) * SUN_SZ, tr);
          }
          // 合并型水彩树（wc_broadleaf / wc_conifer / wc_slender）自带树冠：同步按实际冠区斜投影阴影
          if (isUnifiedCozy && yTop >= 2.35) {
            const cr = Math.min(4.8, Math.max(1.25, rEst * 0.80));
            const yLow = yTop * 0.42;
            const yHigh = yTop * 0.88;
            markShadowCapsule(
              shadeDayRaw,
              tmpP.x + yLow * DAY_SX, tmpP.z + yLow * DAY_SZ,
              tmpP.x + yHigh * DAY_SX, tmpP.z + yHigh * DAY_SZ,
              cr
            );
            markShadowCapsule(
              shadeSunRaw,
              tmpP.x + yLow * SUN_SX, tmpP.z + yLow * SUN_SZ,
              tmpP.x + Math.min(yHigh, 12.0) * SUN_SX, tmpP.z + Math.min(yHigh, 12.0) * SUN_SZ,
              cr
            );
          }
        } else {
          // 树冠主体斜投影（从冠底至冠顶多段连成完整椭圆投影，与 sunLight 阴影位置精准重合！）
          const cr = Math.min(5.2, Math.max(1.15, rEst * 0.88));
          const yLow = yBot + (yTop - yBot) * 0.22;
          const yHigh = yBot + (yTop - yBot) * 0.82;
          markShadowCapsule(
            shadeDayRaw,
            tmpP.x + yLow * DAY_SX, tmpP.z + yLow * DAY_SZ,
            tmpP.x + yHigh * DAY_SX, tmpP.z + yHigh * DAY_SZ,
            cr
          );
          markShadowCapsule(
            shadeSunRaw,
            tmpP.x + yLow * SUN_SX, tmpP.z + yLow * SUN_SZ,
            tmpP.x + Math.min(yHigh, 12.0) * SUN_SX, tmpP.z + Math.min(yHigh, 12.0) * SUN_SZ,
            cr
          );
        }
      }
    });
  }

  const treePits = scene.getObjectByName('Campus_UnifiedStreetTreePits');
  if (treePits) {
    treePits.updateMatrixWorld(true);
    const tmpP = new THREE.Vector3();
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    treePits.traverse((obj) => {
      if (!obj.isInstancedMesh || !obj.visible || obj.count <= 0) return;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        worldMat.decompose(tmpP, tmpQ, tmpS);
        if (tmpP.x < GG_MIN_X - 2 || tmpP.x > GG_MAX_X + 2 || tmpP.z < GG_MIN_Z - 2 || tmpP.z > GG_MAX_Z + 2) continue;
        markDisc(blocked, tmpP.x, tmpP.z, 1.05, 1);
      }
    });
  }

  // 3×3 柔和半影滤波（消除阴影边缘生硬台阶）
  const blurShade = (src) => {
    const dst = new Uint8Array(N);
    for (let iz = 1; iz < GRID_H - 1; iz++) {
      const row = iz * GRID_W;
      for (let ix = 1; ix < GRID_W - 1; ix++) {
        const sum =
          src[row - GRID_W + ix - 1] + src[row - GRID_W + ix] + src[row - GRID_W + ix + 1] +
          src[row + ix - 1] + src[row + ix] * 2 + src[row + ix + 1] +
          src[row + GRID_W + ix - 1] + src[row + GRID_W + ix] + src[row + GRID_W + ix + 1];
        dst[row + ix] = Math.round(sum / 10);
      }
    }
    return dst;
  };
  const shadeDay = blurShade(shadeDayRaw);
  const shadeSun = blurShade(shadeSunRaw);

  // Pass 4：安全边界、思源楼基底、中央雪松石环与陡崖边沿保护（防任何草签悬空或探出围墙/路缘）
  const cliffBlock = new Uint8Array(N);
  for (let iz = 0; iz < GRID_H; iz++) {
    const wz = GG_MIN_Z + (iz + 0.5) * GRID_CELL;
    const rowOff = iz * GRID_W;
    for (let ix = 0; ix < GRID_W; ix++) {
      const idx = rowOff + ix;
      const ly = lawnY[idx];
      if (ly < -100.0) {
        cliffBlock[idx] = 1;
        continue;
      }
      const wx = GG_MIN_X + (ix + 0.5) * GRID_CELL;
      if (wx < -144.4 || wx > 98.4 || wz < -473.2 || wz > -347.2) {
        blocked[idx] = 1;
        continue;
      }
      if (wx < -74.5 && wz < -445.5) {
        blocked[idx] = 1;
        continue;
      }
      if (Math.hypot(wx - (-22.60), wz - (-409.64)) < 6.2) {
        blocked[idx] = 1;
        continue;
      }
      // 8 邻域存在无草坪陡崖或高差 > 0.35m（湖岸/假山峭壁边）时，自动退让 1 格
      let nearCliff = false;
      for (let dz = -1; dz <= 1 && !nearCliff; dz++) {
        const nz = iz + dz;
        if (nz < 0 || nz >= GRID_H) { nearCliff = true; break; }
        const nRow = nz * GRID_W;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = ix + dx;
          if (nx < 0 || nx >= GRID_W) { nearCliff = true; break; }
          const ny = lawnY[nRow + nx];
          if (ny < -100.0 || Math.abs(ny - ly) > 0.36) {
            nearCliff = true;
            break;
          }
        }
      }
      if (nearCliff) cliffBlock[idx] = 1;
    }
  }

  const dilate = (src, extra) => {
    const dst = new Uint8Array(N);
    for (let iz = 0; iz < GRID_H; iz++) {
      const rowOff = iz * GRID_W;
      for (let ix = 0; ix < GRID_W; ix++) {
        const idx = rowOff + ix;
        if (src[idx] || (extra && extra[idx])) {
          dst[idx] = 1;
          continue;
        }
        let hit = 0;
        for (let dz = -1; dz <= 1 && !hit; dz++) {
          const nz = iz + dz;
          if (nz < 0 || nz >= GRID_H) continue;
          const nRow = nz * GRID_W;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = ix + dx;
            if (nx < 0 || nx >= GRID_W) continue;
            if (src[nRow + nx]) { hit = 1; break; }
          }
        }
        dst[idx] = hit;
      }
    }
    return dst;
  };

  const blocked1 = dilate(blocked, cliffBlock);
  const blocked2 = dilate(blocked1, null);

  return { lawnY, blocked1, blocked2, shadeDay, shadeSun, blossomTrees };
}

function sampleGrid(grid, wx, wz) {
  const ix = Math.floor((wx - GG_MIN_X) / GRID_CELL);
  const iz = Math.floor((wz - GG_MIN_Z) / GRID_CELL);
  if (ix < 1 || ix >= GRID_W - 1 || iz < 1 || iz >= GRID_H - 1) return null;
  const idx = iz * GRID_W + ix;
  return {
    idx,
    y: grid.lawnY[idx],
    b1: grid.blocked1[idx],
    b2: grid.blocked2[idx],
    shadeDay: grid.shadeDay[idx] / 255.0,
    shadeSun: grid.shadeSun[idx] / 255.0,
  };
}

/**
 * 栅格化老主楼东立面两侧草坪（OldMain_EastLawn_North_BJ2 / OldMain_EastLawn_South_BJ1）：
 * 自动避让全部礼仪花岗岩道路、收边、星航圆庭广场、北京一/二号雕塑、景观巨石、绿篱、路灯与树干，
 * 并同步烘焙老主楼建筑本体与周边乔木的真实白天/黄昏斜投影阴影，实现与绿园 100% 同款清透草签表现！
 */
function rasterizeOldMainLawnsGrid(scene, omGardensZone, omBldgZone) {
  const N = OM_GRID_W * OM_GRID_H;
  const lawnY = new Float32Array(N);
  lawnY.fill(-999.0);
  const blocked = new Uint8Array(N);
  const shadeDayRaw = new Uint8Array(N);
  const shadeSunRaw = new Uint8Array(N);
  const DAY_SX = -118.0 / 130.0;
  const DAY_SZ = -86.0 / 130.0;
  const SUN_SX = 152.0 / 54.0;
  const SUN_SZ = -78.0 / 54.0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const sA = new THREE.Vector3();
  const sB = new THREE.Vector3();
  const sC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const box3 = new THREE.Box3();
  const omBox = new THREE.Box3(
    new THREE.Vector3(OM_MIN_X - 32, -10, OM_MIN_Z - 32),
    new THREE.Vector3(OM_MAX_X + 32, 42, OM_MAX_Z + 32)
  );

  const rasterShadowTri = (pA, pB, pC, targetArr, sx, sz) => {
    const hA = Math.max(0.0, pA.y - 0.10);
    const hB = Math.max(0.0, pB.y - 0.10);
    const hC = Math.max(0.0, pC.y - 0.10);
    sA.set(pA.x + hA * sx, 0, pA.z + hA * sz);
    sB.set(pB.x + hB * sx, 0, pB.z + hB * sz);
    sC.set(pC.x + hC * sx, 0, pC.z + hC * sz);
    const minX = Math.min(sA.x, sB.x, sC.x);
    const maxX = Math.max(sA.x, sB.x, sC.x);
    const minZ = Math.min(sA.z, sB.z, sC.z);
    const maxZ = Math.max(sA.z, sB.z, sC.z);
    if (maxX < OM_MIN_X || minX > OM_MAX_X || maxZ < OM_MIN_Z || minZ > OM_MAX_Z) return;
    const ix0 = Math.max(0, Math.floor((minX - OM_MIN_X) / GRID_CELL));
    const ix1 = Math.min(OM_GRID_W - 1, Math.floor((maxX - OM_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((minZ - OM_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(OM_GRID_H - 1, Math.floor((maxZ - OM_MIN_Z) / GRID_CELL));
    const denom = (sB.z - sC.z) * (sA.x - sC.x) + (sC.x - sB.x) * (sA.z - sC.z);
    if (Math.abs(denom) < 1e-6) return;
    const invDenom = 1.0 / denom;
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = OM_MIN_Z + (iz + 0.5) * GRID_CELL;
      const rowOff = iz * OM_GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = OM_MIN_X + (ix + 0.5) * GRID_CELL;
        const w0 = ((sB.z - sC.z) * (wx - sC.x) + (sC.x - sB.x) * (wz - sC.z)) * invDenom;
        if (w0 < -1e-4) continue;
        const w1 = ((sC.z - sA.z) * (wx - sC.x) + (sA.x - sC.x) * (wz - sC.z)) * invDenom;
        if (w1 < -1e-4) continue;
        if (1.0 - w0 - w1 < -1e-4) continue;
        targetArr[rowOff + ix] = 255;
      }
    }
  };

  const rasterTri = (mode, castShadowFlag) => {
    const minX = Math.min(vA.x, vB.x, vC.x);
    const maxX = Math.max(vA.x, vB.x, vC.x);
    const minZ = Math.min(vA.z, vB.z, vC.z);
    const maxZ = Math.max(vA.z, vB.z, vC.z);

    if (mode === 1 && castShadowFlag && Math.max(vA.y, vB.y, vC.y) > 0.65) {
      rasterShadowTri(vA, vB, vC, shadeDayRaw, DAY_SX, DAY_SZ);
      rasterShadowTri(vA, vB, vC, shadeSunRaw, SUN_SX, SUN_SZ);
    }

    if (maxX < OM_MIN_X || minX > OM_MAX_X || maxZ < OM_MIN_Z || minZ > OM_MAX_Z) return;

    const ix0 = Math.max(0, Math.floor((minX - OM_MIN_X) / GRID_CELL));
    const ix1 = Math.min(OM_GRID_W - 1, Math.floor((maxX - OM_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((minZ - OM_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(OM_GRID_H - 1, Math.floor((maxZ - OM_MIN_Z) / GRID_CELL));

    const denom = (vB.z - vC.z) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.z - vC.z);
    if (Math.abs(denom) < 1e-7) return;
    const invDenom = 1.0 / denom;
    const triMinY = Math.min(vA.y, vB.y, vC.y);
    const triMaxY = Math.max(vA.y, vB.y, vC.y);
    const eps = -1e-4;

    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = OM_MIN_Z + (iz + 0.5) * GRID_CELL;
      const rowOff = iz * OM_GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = OM_MIN_X + (ix + 0.5) * GRID_CELL;
        const w0 = ((vB.z - vC.z) * (wx - vC.x) + (vC.x - vB.x) * (wz - vC.z)) * invDenom;
        if (w0 < eps) continue;
        const w1 = ((vC.z - vA.z) * (wx - vC.x) + (vA.x - vC.x) * (wz - vC.z)) * invDenom;
        if (w1 < eps) continue;
        const w2 = 1.0 - w0 - w1;
        if (w2 < eps) continue;

        const idx = rowOff + ix;
        if (mode === 0) {
          const y = w0 * vA.y + w1 * vB.y + w2 * vC.y;
          if (y > lawnY[idx]) lawnY[idx] = y;
        } else if (mode === 1) {
          const ly = lawnY[idx];
          if (ly > -100.0 && triMaxY >= ly - 0.14 && triMinY <= ly + 2.35) {
            blocked[idx] = 1;
          }
        }
      }
    }
  };

  const visitMeshTriangles = (obj, matPred, mode) => {
    const geo = obj.geometry;
    if (!geo) return;
    const posAttr = geo.attributes && geo.attributes.position;
    if (!posAttr) return;
    const idxAttr = geo.index;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

    const ranges = [];
    if (Array.isArray(obj.material) && geo.groups && geo.groups.length > 0) {
      for (let gi = 0; gi < geo.groups.length; gi++) {
        const g = geo.groups[gi];
        const m = mats[g.materialIndex];
        if (matPred(m)) {
          const start = g.start;
          const end = g.count === Infinity
            ? (idxAttr ? idxAttr.count : posAttr.count)
            : (g.start + g.count);
          ranges.push([start, end]);
        }
      }
    } else if (matPred(mats[0])) {
      ranges.push([0, idxAttr ? idxAttr.count : posAttr.count]);
    }
    if (!ranges.length) return;

    const count = obj.isInstancedMesh ? obj.count : 1;
    if (!obj.isInstancedMesh) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (geo.boundingBox) {
        box3.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
        if (!box3.intersectsBox(omBox)) return;
      }
    }

    const castShadowFlag = !!obj.castShadow;
    for (let ii = 0; ii < count; ii++) {
      if (obj.isInstancedMesh) {
        obj.getMatrixAt(ii, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
      } else {
        worldMat.copy(obj.matrixWorld);
      }
      for (let ri = 0; ri < ranges.length; ri++) {
        const [start, end] = ranges[ri];
        for (let k = start; k + 2 < end; k += 3) {
          const i0 = idxAttr ? idxAttr.getX(k) : k;
          const i1 = idxAttr ? idxAttr.getX(k + 1) : (k + 1);
          const i2 = idxAttr ? idxAttr.getX(k + 2) : (k + 2);
          vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
          vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
          vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);
          if (mode === 0) {
            e1.subVectors(vB, vA);
            e2.subVectors(vC, vA);
            fn.crossVectors(e1, e2);
            const len = fn.length();
            if (len < 1e-7) continue;
            if ((fn.y / len) < 0.65) continue;
            if (Math.max(vA.y, vB.y, vC.y) < -0.10) continue;
          }
          rasterTri(mode, castShadowFlag);
        }
      }
    }
  };

  if (omGardensZone) omGardensZone.updateMatrixWorld(true);
  if (omBldgZone) omBldgZone.updateMatrixWorld(true);

  const TARGET_LAWN_NAMES = new Set(['OldMain_EastLawn_North_BJ2', 'OldMain_EastLawn_South_BJ1']);
  // Pass 1：仅提取老主楼两侧 L 形草坪顶面高程
  if (omGardensZone) {
    omGardensZone.traverse((obj) => {
      if (!obj.isMesh && !obj.isInstancedMesh) return;
      if (isHiddenInHierarchy(obj)) return;
      if (!TARGET_LAWN_NAMES.has(obj.name)) return;
      visitMeshTriangles(obj, (m) => m === CAMPUS_LAWN_MAT, 0);
    });
  }

  // Pass 2：老主楼园林道路/圆庭/雕塑/巨石/绿篱/路灯 + 老主楼建筑本体/大树全部标记阻挡并斜投阴影
  for (const rootObj of [omGardensZone, omBldgZone]) {
    if (!rootObj) continue;
    rootObj.traverse((obj) => {
      if (!obj.isMesh && !obj.isInstancedMesh) return;
      if (isHiddenInHierarchy(obj)) return;
      if (TARGET_LAWN_NAMES.has(obj.name)) return;
      visitMeshTriangles(obj, (m) => m !== CAMPUS_LAWN_MAT, 1);
    });
  }

  // Pass 3：Campus_CozyTrees 树干避让与精确树冠斜阴影
  const markDisc = (arr, wx, wz, rad, val = 1) => {
    const r2 = rad * rad;
    const ix0 = Math.max(0, Math.floor((wx - rad - OM_MIN_X) / GRID_CELL));
    const ix1 = Math.min(OM_GRID_W - 1, Math.floor((wx + rad - OM_MIN_X) / GRID_CELL));
    const iz0 = Math.max(0, Math.floor((wz - rad - OM_MIN_Z) / GRID_CELL));
    const iz1 = Math.min(OM_GRID_H - 1, Math.floor((wz + rad - OM_MIN_Z) / GRID_CELL));
    for (let iz = iz0; iz <= iz1; iz++) {
      const cz = OM_MIN_Z + (iz + 0.5) * GRID_CELL;
      const dz = cz - wz;
      const rowOff = iz * OM_GRID_W;
      for (let ix = ix0; ix <= ix1; ix++) {
        const cx = OM_MIN_X + (ix + 0.5) * GRID_CELL;
        const dx = cx - wx;
        if (dx * dx + dz * dz <= r2) arr[rowOff + ix] = val;
      }
    }
  };
  const markShadowCapsule = (arr, x0, z0, x1, z1, rad) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.min(18, Math.ceil(len / Math.max(0.65, rad * 0.65))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markDisc(arr, x0 + dx * t, z0 + dz * t, rad, 255);
    }
  };

  const cozyTrees = scene.getObjectByName('Campus_CozyTrees');
  if (cozyTrees) {
    cozyTrees.updateMatrixWorld(true);
    const tmpP = new THREE.Vector3();
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    cozyTrees.traverse((obj) => {
      if (!obj.isInstancedMesh || !obj.visible || obj.count <= 0) return;
      const geo = obj.geometry;
      if (!geo) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const geoMinY = bb ? bb.min.y : 0.0;
      const geoMaxY = bb ? bb.max.y : 4.0;
      const geoHalfXZ = bb ? Math.max(Math.abs(bb.max.x - bb.min.x), Math.abs(bb.max.z - bb.min.z)) * 0.5 : 1.0;
      const isCanopy = /canopy|foliage|leaf|crown/i.test(obj.name || '') || geoMinY > 0.65;
      const isUnifiedCozy = /^wc_/i.test(obj.name || '');

      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        worldMat.decompose(tmpP, tmpQ, tmpS);
        if (tmpP.x < OM_MIN_X - 24 || tmpP.x > OM_MAX_X + 24 || tmpP.z < OM_MIN_Z - 24 || tmpP.z > OM_MAX_Z + 24) continue;
        const sy = Math.abs(tmpS.y);
        const yBot = Math.max(0.0, tmpP.y + geoMinY * sy - 0.10);
        const yTop = Math.max(yBot + 0.5, tmpP.y + geoMaxY * sy - 0.10);
        const rEst = geoHalfXZ * Math.max(Math.abs(tmpS.x), Math.abs(tmpS.z));
        if (!isCanopy) {
          if (tmpP.x >= OM_MIN_X - 2 && tmpP.x <= OM_MAX_X + 2 && tmpP.z >= OM_MIN_Z - 2 && tmpP.z <= OM_MAX_Z + 2) {
            markDisc(blocked, tmpP.x, tmpP.z, yTop < 2.35 ? Math.min(1.6, Math.max(0.75, rEst * 0.92)) : 0.72, 1);
          }
          if (yTop > 1.2) {
            const tr = Math.max(0.26, Math.min(0.55, rEst * 0.22));
            markShadowCapsule(shadeDayRaw, tmpP.x, tmpP.z, tmpP.x + yTop * DAY_SX, tmpP.z + yTop * DAY_SZ, tr);
            markShadowCapsule(shadeSunRaw, tmpP.x, tmpP.z, tmpP.x + Math.min(yTop, 10.0) * SUN_SX, tmpP.z + Math.min(yTop, 10.0) * SUN_SZ, tr);
          }
          if (isUnifiedCozy && yTop >= 2.35) {
            const cr = Math.min(5.2, Math.max(1.25, rEst * 0.80));
            const yLow = yTop * 0.42, yHigh = yTop * 0.88;
            markShadowCapsule(shadeDayRaw, tmpP.x + yLow * DAY_SX, tmpP.z + yLow * DAY_SZ, tmpP.x + yHigh * DAY_SX, tmpP.z + yHigh * DAY_SZ, cr);
            markShadowCapsule(shadeSunRaw, tmpP.x + yLow * SUN_SX, tmpP.z + yLow * SUN_SZ, tmpP.x + Math.min(yHigh, 12.0) * SUN_SX, tmpP.z + Math.min(yHigh, 12.0) * SUN_SZ, cr);
          }
        } else {
          const cr = Math.min(5.4, Math.max(1.15, rEst * 0.88));
          const yLow = yBot + (yTop - yBot) * 0.22;
          const yHigh = yBot + (yTop - yBot) * 0.82;
          markShadowCapsule(shadeDayRaw, tmpP.x + yLow * DAY_SX, tmpP.z + yLow * DAY_SZ, tmpP.x + yHigh * DAY_SX, tmpP.z + yHigh * DAY_SZ, cr);
          markShadowCapsule(shadeSunRaw, tmpP.x + yLow * SUN_SX, tmpP.z + yLow * SUN_SZ, tmpP.x + Math.min(yHigh, 12.0) * SUN_SX, tmpP.z + Math.min(yHigh, 12.0) * SUN_SZ, cr);
        }
      }
    });
  }

  // 显式保护两座星航圆庭广场安全半径 (6.08m) 防任何草签靠近圆庭收边外沿
  markDisc(blocked, 381.5, -454.0, 6.08, 1);
  markDisc(blocked, 381.5, -366.0, 6.08, 1);

  const blurShade = (src) => {
    const dst = new Uint8Array(N);
    for (let iz = 1; iz < OM_GRID_H - 1; iz++) {
      const row = iz * OM_GRID_W;
      for (let ix = 1; ix < OM_GRID_W - 1; ix++) {
        const sum =
          src[row - OM_GRID_W + ix - 1] + src[row - OM_GRID_W + ix] + src[row - OM_GRID_W + ix + 1] +
          src[row + ix - 1] + src[row + ix] * 2 + src[row + ix + 1] +
          src[row + OM_GRID_W + ix - 1] + src[row + OM_GRID_W + ix] + src[row + OM_GRID_W + ix + 1];
        dst[row + ix] = Math.round(sum / 10);
      }
    }
    return dst;
  };
  const shadeDay = blurShade(shadeDayRaw);
  const shadeSun = blurShade(shadeSunRaw);

  const cliffBlock = new Uint8Array(N);
  for (let iz = 0; iz < OM_GRID_H; iz++) {
    const rowOff = iz * OM_GRID_W;
    for (let ix = 0; ix < OM_GRID_W; ix++) {
      const idx = rowOff + ix;
      const ly = lawnY[idx];
      if (ly < -100.0) { cliffBlock[idx] = 1; continue; }
      let nearEdge = false;
      for (let dz = -1; dz <= 1 && !nearEdge; dz++) {
        const nz = iz + dz;
        if (nz < 0 || nz >= OM_GRID_H) { nearEdge = true; break; }
        const nRow = nz * OM_GRID_W;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = ix + dx;
          if (nx < 0 || nx >= OM_GRID_W) { nearEdge = true; break; }
          if (lawnY[nRow + nx] < -100.0) { nearEdge = true; break; }
        }
      }
      if (nearEdge) cliffBlock[idx] = 1;
    }
  }

  const dilate = (src, extra) => {
    const dst = new Uint8Array(N);
    for (let iz = 0; iz < OM_GRID_H; iz++) {
      const rowOff = iz * OM_GRID_W;
      for (let ix = 0; ix < OM_GRID_W; ix++) {
        const idx = rowOff + ix;
        if (src[idx] || (extra && extra[idx])) { dst[idx] = 1; continue; }
        let hit = 0;
        for (let dz = -1; dz <= 1 && !hit; dz++) {
          const nz = iz + dz;
          if (nz < 0 || nz >= OM_GRID_H) continue;
          const nRow = nz * OM_GRID_W;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = ix + dx;
            if (nx < 0 || nx >= OM_GRID_W) continue;
            if (src[nRow + nx]) { hit = 1; break; }
          }
        }
        dst[idx] = hit;
      }
    }
    return dst;
  };

  const blocked1 = dilate(blocked, cliffBlock);
  const blocked2 = dilate(blocked1, null);
  return { lawnY, blocked1, blocked2, shadeDay, shadeSun };
}

function sampleOldMainGrid(grid, wx, wz) {
  const ix = Math.floor((wx - OM_MIN_X) / GRID_CELL);
  const iz = Math.floor((wz - OM_MIN_Z) / GRID_CELL);
  if (ix < 1 || ix >= OM_GRID_W - 1 || iz < 1 || iz >= OM_GRID_H - 1) return null;
  const idx = iz * OM_GRID_W + ix;
  return {
    idx,
    y: grid.lawnY[idx],
    b1: grid.blocked1[idx],
    b2: grid.blocked2[idx],
    shadeDay: grid.shadeDay[idx] / 255.0,
    shadeSun: grid.shadeSun[idx] / 255.0,
  };
}

/**
 * 程序化绘制 1024×512（4×2 格）皮克敏风格手绘野花与蕨叶精灵图集：
 *  0: 白雏菊      1: 矢车菊蓝野菊  2: 薰衣草紫野菊  3: 金黄蒲公英
 *  4: 双朵小白花  5: 翠绿小蕨叶    6: 四叶/三叶草   7: 淡粉海棠小花
 */
function createPikminFlowerAtlasTexture() {
  if (typeof document === 'undefined') return null;
  const W = 1024;
  const H = 512;
  const CW = 256;
  const CH = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const drawStem = (cx, botY, topX, topY, width = 12, col = '#4f9c37') => {
    ctx.save();
    ctx.lineCap = 'round';
    const grad = ctx.createLinearGradient(cx, botY, topX, topY);
    grad.addColorStop(0.0, 'rgba(79,156,55,0.0)');
    grad.addColorStop(0.22, 'rgba(79,156,55,0.92)');
    grad.addColorStop(1.0, col);
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(cx, botY);
    ctx.quadraticCurveTo((cx + topX) * 0.5 + (topX >= cx ? -9 : 9), (botY + topY) * 0.54, topX, topY);
    ctx.stroke();
    ctx.restore();
  };

  const drawTinyLeaf = (x, y, ang, len, wid, col = '#5caf3f') => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
    ctx.fill();
    ctx.restore();
  };

  const drawRadialFlower = (cx, cy, count, rx, ry, petalCol, innerCol, centerCol, centerR, squashY = 0.84) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.0, squashY);

    // 底层微暗轮廓衬托，让亮色花瓣在浅绿草坪上更清爽利落
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.18;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = innerCol;
      ctx.beginPath();
      ctx.ellipse(rx * 0.62, 0, rx * 0.62, ry * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.18;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = petalCol;
      ctx.beginPath();
      ctx.ellipse(rx * 0.64, 0, rx * 0.56, ry * 0.90, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 温暖花蕊 + 柔和中心高光
    ctx.fillStyle = centerCol;
    ctx.beginPath();
    ctx.arc(0, 0, centerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,210,0.68)';
    ctx.beginPath();
    ctx.arc(-centerR * 0.25, -centerR * 0.25, centerR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const cellOrigin = (idx) => [(idx % 4) * CW, Math.floor(idx / 4) * CH];

  // 0: 白雏菊（皮克敏同款清爽 11 瓣白雏菊 + 暖金花心）
  {
    const [ox, oy] = cellOrigin(0);
    drawStem(ox + 128, oy + 244, ox + 126, oy + 110, 10, '#62b346');
    drawTinyLeaf(ox + 126, oy + 190, -0.58, 36, 13, '#72c44d');
    drawTinyLeaf(ox + 128, oy + 178, -2.55, 32, 12, '#64b545');
    drawRadialFlower(ox + 126, oy + 96, 11, 66, 15.5, '#ffffff', '#dce9da', '#f4c52b', 22, 0.85);
  }

  // 1: 矢车菊蓝野菊（参考图中央标志性晴蓝细瓣小雏菊）
  {
    const [ox, oy] = cellOrigin(1);
    drawStem(ox + 128, oy + 244, ox + 130, oy + 108, 9.5, '#5fa845');
    drawTinyLeaf(ox + 128, oy + 186, -0.65, 34, 12, '#6ec04c');
    drawRadialFlower(ox + 130, oy + 94, 13, 66, 13.0, '#78b4ff', '#538ee0', '#f5cb32', 23, 0.86);
  }

  // 2: 薰衣草紫野菊（参考图中右紫罗兰细瓣野菊）
  {
    const [ox, oy] = cellOrigin(2);
    drawStem(ox + 128, oy + 244, ox + 124, oy + 108, 9.5, '#5ca644');
    drawTinyLeaf(ox + 126, oy + 184, -2.45, 35, 12, '#6dbd4b');
    drawRadialFlower(ox + 124, oy + 94, 12, 66, 14.0, '#a880ff', '#7d59d4', '#f7cb31', 23, 0.86);
  }

  // 3: 金黄蒲公英花（参考图右下毛茸茸多瓣金黄蒲公英）
  {
    const [ox, oy] = cellOrigin(3);
    drawStem(ox + 128, oy + 244, ox + 128, oy + 108, 10, '#62b046');
    drawTinyLeaf(ox + 128, oy + 188, -0.50, 38, 13, '#6fbd49');
    drawTinyLeaf(ox + 128, oy + 182, -2.62, 36, 12, '#65b444');
    drawRadialFlower(ox + 128, oy + 96, 15, 65, 12.5, '#ffd93d', '#e5a71a', '#f29e12', 18, 0.86);
    drawRadialFlower(ox + 128, oy + 94, 11, 44, 9.5, '#ffea75', '#f5be26', '#f2a418', 13, 0.86);
  }

  // 4: 双朵小白碎花（填补花簇低处空隙，还原参考图里零星点缀的 5 瓣小白花）
  {
    const [ox, oy] = cellOrigin(4);
    drawStem(ox + 114, oy + 244, ox + 86, oy + 132, 8.5, '#66b54a');
    drawStem(ox + 138, oy + 244, ox + 174, oy + 150, 8.0, '#60ad45');
    drawRadialFlower(ox + 86, oy + 118, 5, 42, 16.5, '#ffffff', '#dde8dc', '#f6ca30', 14, 0.90);
    drawRadialFlower(ox + 174, oy + 138, 5, 36, 14.5, '#fffdf5', '#dbe6d8', '#f5c42b', 12, 0.90);
  }

  // 5: 翠绿羽状小蕨叶（参考图左中/右中小花簇旁的锯齿小蕨叶，极其点睛！）
  {
    const [ox, oy] = cellOrigin(5);
    const drawFern = (bx, by, tilt, sc) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(tilt);
      ctx.scale(sc, sc);
      // 主叶轴
      const g = ctx.createLinearGradient(0, 0, 0, -175);
      g.addColorStop(0.0, 'rgba(104,184,72,0.0)');
      g.addColorStop(0.22, 'rgba(104,184,72,0.92)');
      g.addColorStop(1.0, '#96de64');
      ctx.strokeStyle = g;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(10, -88, 22, -172);
      ctx.stroke();
      // 左右对称圆润小羽片
      const pairs = 6;
      for (let i = 0; i < pairs; i++) {
        const t = 0.24 + (i / (pairs - 1)) * 0.68;
        const px = 22 * t * t + 4 * t;
        const py = -172 * t;
        const leafL = (1.0 - t * 0.52) * 50;
        const leafW = (1.0 - t * 0.42) * 16.5;
        const col = i >= 4 ? '#80cf52' : '#5fb03e';
        drawTinyLeaf(px, py, -0.42, leafL, leafW, col);
        drawTinyLeaf(px, py, -2.72, leafL * 0.92, leafW * 0.94, '#529f36');
      }
      drawTinyLeaf(22, -172, -1.45, 26, 11, '#8bd85b');
      ctx.restore();
    };
    drawFern(ox + 108, oy + 242, -0.24, 1.02);
    drawFern(ox + 152, oy + 244,  0.28, 0.84);
  }

  // 6: 圆润三叶草/四叶草小丛（花簇底座嫩绿点缀）
  {
    const [ox, oy] = cellOrigin(6);
    const drawClover = (cx, cy, r, col, rim) => {
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI * 0.5;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.arc(0, -r * 0.62, r * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, -r * 0.60, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#c9f28b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawStem(ox + 104, oy + 244, ox + 88, oy + 162, 7.5, '#59a640');
    drawStem(ox + 148, oy + 244, ox + 168, oy + 152, 7.5, '#59a640');
    drawStem(ox + 126, oy + 244, ox + 126, oy + 194, 7.0, '#559e3c');
    drawClover(ox + 88,  oy + 156, 36, '#7cd150', '#5ca83d');
    drawClover(ox + 168, oy + 146, 38, '#8add5a', '#64b243');
    drawClover(ox + 126, oy + 186, 30, '#93e366', '#6ab848');
  }

  // 7: 淡粉海棠风小花（绿园南门与湖畔海棠树下的柔粉点缀）
  {
    const [ox, oy] = cellOrigin(7);
    drawStem(ox + 128, oy + 244, ox + 126, oy + 110, 9.5, '#5ea844');
    drawTinyLeaf(ox + 126, oy + 188, -0.58, 34, 12, '#6ec04c');
    drawRadialFlower(ox + 126, oy + 96, 6, 60, 21.0, '#ffacc9', '#e882a6', '#ffd64d', 19, 0.86);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPikminGrassMaterial(sharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uCamPos: sharedUniforms.uCamPos,
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uSnowAmount: PIXEL_SHADING_UNIFORMS.uSnowAmount,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
      uPxShadowVals: PIXEL_SHADING_UNIFORMS.uPxShadowVals,
      uPxCalm: PIXEL_SHADING_UNIFORMS.uPxCalm,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSpec;  // x: width, y: height, z: phase, w: shadeDay(0..1)
      attribute float aShadeSun;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vVis;
      varying float vFogDepth;

      uniform float uTime;
      uniform vec3 uCamPos;
      uniform float uSnowAmount;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.32, 0.56, 0.16);
        #endif
        vShadeDay = aSpec.w;
        vShadeSun = aShadeSun;

        vec3 iOrigin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        float distCam = length(uCamPos - iOrigin);
        float distFade = 1.0 - smoothstep(46.0, 84.0, distCam);
        float snowFade = 1.0 - smoothstep(0.14, 0.70, uSnowAmount);
        float vis = distFade * snowFade;
        vVis = vis;
        if (vis < 0.015) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // 水平 Y 轴圆柱广告牌（严格竖直，任何旋转角度都呈现规整利落的平头像素草签）
        vec3 camRightXZ = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
        float rLen = length(camRightXZ);
        camRightXZ = rLen > 1e-4 ? (camRightXZ / rLen) : vec3(1.0, 0.0, 0.0);

        float wave1 = sin(uTime * 1.42 + iOrigin.x * 0.24 + iOrigin.z * 0.19 + aSpec.z * 6.28318);
        float wave2 = sin(uTime * 0.66 + iOrigin.x * 0.08 - iOrigin.z * 0.11);
        float sway = (wave1 * 0.64 + wave2 * 0.36) * 0.048 * position.y * position.y * vis;

        vec3 wPos = iOrigin
          + camRightXZ * (position.x * aSpec.x * (0.45 + 0.55 * vis))
          + vec3(0.0, position.y * aSpec.y * vis, 0.0)
          + vec3(sway, 0.0, sway * 0.42);

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vVis;
      varying float vFogDepth;

      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform vec3 uPxLitTint;
      uniform vec3 uPxBandVals;
      uniform vec2 uPxShadowVals;
      uniform float uPxCalm;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vVis < 0.015) discard;
        // 皮克敏核心视觉特征：根部柔和渐隐融入草坪，中上部清脆平头绿签
        float alpha = smoothstep(0.0, 0.54, vUv.y) * 0.92 * vVis;
        if (alpha < 0.015) discard;

        // 丰润草绿渐变（杜绝泛黄泛白碎点感）
        vec3 rootTint = vColor * 0.66;
        vec3 tipTint = vColor * (1.00 + 0.06 * smoothstep(0.70, 1.0, vUv.y));
        vec3 albedo = mix(rootTint, tipTint, smoothstep(0.06, 0.86, vUv.y));

        float shadeAmt = mix(vShadeDay, vShadeSun, uSunsetFactor);
        float kMask = mix(1.0, 0.08, shadeAmt);
        float finalK = mix(uPxShadowVals.x * 1.16, uPxBandVals.z, kMask);
        vec3 shTint = mix(vec3(0.66, 0.79, 1.24), vec3(0.56, 0.64, 1.32), uSunsetFactor);
        vec3 litTint = mix(uPxLitTint, vec3(1.08, 0.99, 0.86), uSunsetFactor);
        vec3 finalTint = mix(shTint, litTint, kMask);

        float l = dot(albedo, vec3(0.299, 0.587, 0.114));
        vec3 base = mix(vec3(l), albedo, uPxCalm);
        vec3 col = base * finalK * finalTint;

        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.40), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 dayEnv = mix(vec3(1.0), litSunEnv, kMask);
        vec3 nightEnv = mix(vec3(0.140, 0.192, 0.340), vec3(0.220, 0.292, 0.470), kMask);
        vec3 nightBounce = vec3(0.008, 0.015, 0.036) * (1.0 - uDayFactor);
        col = (col + nightBounce) * mix(nightEnv, dayEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  mat.userData._noVColBake = true;
  return mat;
}

function createPikminFlowerMaterial(atlasTex, sharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
      uTime: sharedUniforms.uTime,
      uCamPos: sharedUniforms.uCamPos,
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uSnowAmount: PIXEL_SHADING_UNIFORMS.uSnowAmount,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
      uPxShadowVals: PIXEL_SHADING_UNIFORMS.uPxShadowVals,
      uPxCalm: PIXEL_SHADING_UNIFORMS.uPxCalm,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSpec;   // x: width, y: height, z: phase, w: shadeDay(0..1)
      attribute float aShadeSun;
      attribute vec4 aUvRect; // x: u0, y: v0, z: du, w: dv
      varying vec2 vAtlasUv;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vVis;
      varying float vFogDepth;

      uniform float uTime;
      uniform vec3 uCamPos;
      uniform float uSnowAmount;

      void main() {
        vAtlasUv = aUvRect.xy + uv * aUvRect.zw;
        vShadeDay = aSpec.w;
        vShadeSun = aShadeSun;

        vec3 iOrigin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        float distCam = length(uCamPos - iOrigin);
        float distFade = 1.0 - smoothstep(50.0, 90.0, distCam);
        float snowFade = 1.0 - smoothstep(0.10, 0.55, uSnowAmount);
        float vis = distFade * snowFade;
        vVis = vis;
        if (vis < 0.015) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Y 轴圆柱广告牌 + 轻微朝天仰角（13°），保证 45° 校园俯视视角下花盘开阔饱满
        vec3 camRightXZ = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
        float rLen = length(camRightXZ);
        camRightXZ = rLen > 1e-4 ? (camRightXZ / rLen) : vec3(1.0, 0.0, 0.0);
        vec3 camBackXZ = normalize(vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]) + vec3(0.0, 0.0, 1e-5));
        vec3 upTilt = normalize(vec3(0.0, 0.965, 0.0) - camBackXZ * 0.26);

        float sway = sin(uTime * 1.55 + iOrigin.x * 0.31 + iOrigin.z * 0.27 + aSpec.z * 6.28318)
          * 0.036 * position.y * position.y * vis;

        vec3 wPos = iOrigin
          + camRightXZ * (position.x * aSpec.x * vis)
          + upTilt * (position.y * aSpec.y * vis)
          + camRightXZ * sway;

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vAtlasUv;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vVis;
      varying float vFogDepth;

      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform vec3 uPxLitTint;
      uniform vec3 uPxBandVals;
      uniform vec2 uPxShadowVals;
      uniform float uPxCalm;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vVis < 0.015) discard;
        vec4 tex = texture2D(uMap, vAtlasUv);
        float alpha = tex.a * vVis;
        if (alpha < 0.04) discard;

        vec3 albedo = tex.rgb;
        float shadeAmt = mix(vShadeDay, vShadeSun, uSunsetFactor);
        float kMask = mix(1.0, 0.20, shadeAmt);
        float finalK = mix(uPxShadowVals.x * 1.24, uPxBandVals.z * 1.04, kMask);
        vec3 shTint = mix(vec3(0.70, 0.81, 1.22), vec3(0.60, 0.66, 1.28), uSunsetFactor);
        vec3 litTint = mix(uPxLitTint, vec3(1.08, 0.99, 0.86), uSunsetFactor);
        vec3 finalTint = mix(shTint, litTint, kMask);

        float l = dot(albedo, vec3(0.299, 0.587, 0.114));
        // 花瓣比草坪保留略多一份清甜鲜度，白雏菊/蓝紫野菊在绿草上清透不发灰
        vec3 base = mix(vec3(l), albedo, min(1.0, uPxCalm + 0.10));
        vec3 col = base * finalK * finalTint;

        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.40), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 dayEnv = mix(vec3(1.0), litSunEnv, kMask);
        vec3 nightEnv = mix(vec3(0.140, 0.192, 0.340), vec3(0.220, 0.292, 0.470), kMask);
        vec3 nightBounce = vec3(0.010, 0.016, 0.036) * (1.0 - uDayFactor);
        col = (col + nightBounce) * mix(nightEnv, dayEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  mat.userData._noVColBake = true;
  return mat;
}

function createCenteredQuadGeo() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array([
    -0.5, -0.5, 0.0,
     0.5, -0.5, 0.0,
     0.5,  0.5, 0.0,
    -0.5,  0.5, 0.0,
  ]);
  const uv = new Float32Array([
    0.0, 0.0,
    1.0, 0.0,
    1.0, 1.0,
    0.0, 1.0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

function createPikminPetalRainMaterial(sharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uCamPos: sharedUniforms.uCamPos,
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uSnowAmount: PIXEL_SHADING_UNIFORMS.uSnowAmount,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aPetalA; // x: fallHeight, y: fallSpeed, z: phase, w: size
      attribute vec4 aPetalB; // x: swayAmp, y: swayFreq, z: spinSpeed, w: windDrift
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vLit;
      varying float vFogDepth;

      uniform float uTime;
      uniform vec3 uCamPos;
      uniform float uSnowAmount;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.78, 0.86);
        #endif

        vec3 basePos = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        float distCam = length(uCamPos - basePos);
        float distFade = 1.0 - smoothstep(82.0, 148.0, distCam);
        float snowFade = 1.0 - smoothstep(0.10, 0.55, uSnowAmount);
        float vis = distFade * snowFade;

        // 0 → 1 明确向下单调飘落（顶起柔入、全程清晰下落、临地最后 9% 轻盈消融，绝非半空雾漫乱飘）
        float fallH = aPetalA.x;
        float prog = fract(aPetalA.z + uTime * aPetalA.y);
        float envAlpha = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.91, 1.0, prog));
        vAlpha = envAlpha * vis;

        float ph = aPetalA.z * 6.283185;
        float tt = uTime * aPetalB.y + ph;
        // 统一斜向微风下落轨线 + 极克制纸片轻晃（幅度 0.12~0.24m，纯粹往下飘落、不横冲直撞）
        float flutter = sin(tt) * aPetalB.x;
        float driftX = prog * aPetalB.w + flutter;
        float driftZ = prog * (aPetalB.w * 0.32) + cos(tt * 0.9 + ph) * (aPetalB.x * 0.45);
        float py = basePos.y + fallH * (1.0 - prog);

        // 随下落轻摇翻飞（与纸片左右轻摆同频，自然飘落感）
        float aY = uTime * aPetalB.z + ph * 1.7;
        float aX = 0.55 + sin(tt) * 0.58;
        float aZ = cos(tt) * 0.52;
        float cy = cos(aY), sy = sin(aY);
        float cx = cos(aX), sx = sin(aX);
        float cz = cos(aZ), sz = sin(aZ);

        vec3 lp = vec3(position.x * aPetalA.w, position.y * aPetalA.w * 1.38, 0.0);
        // Rz → Rx → Ry
        vec3 p1 = vec3(lp.x * cz - lp.y * sz, lp.x * sz + lp.y * cz, lp.z);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
        vec3 p3 = vec3(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);

        // 极轻微朝向镜头兜底分量，确保任何角度都能捕捉到清晰花瓣轮廓
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 bbOff = (camRight * position.x + camUp * position.y) * (aPetalA.w * 0.28);

        vec3 wPos = vec3(basePos.x + driftX, py, basePos.z + driftZ) + mix(p3, bbOff, 0.20) * vis;
        // 翻转受光轻闪烁（阳面粉白透亮、背翻柔和玫瑰粉）
        vLit = 0.86 + 0.18 * abs(cx * cy);

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vLit;
      varying float vFogDepth;

      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform vec3 uPxLitTint;
      uniform vec3 uPxBandVals;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vAlpha < 0.02) discard;

        // 解析樱花/海棠花瓣轮廓（边缘干脆利落，零雾化模糊）
        vec2 p = vUv * 2.0 - 1.0;
        p.x /= mix(0.62, 1.04, smoothstep(-0.85, 0.55, p.y));
        float notch = 0.14 * exp(-p.x * p.x * 16.0) * smoothstep(0.15, 0.88, p.y);
        float d = length(vec2(p.x, p.y + notch * 0.85));
        float mask = 1.0 - smoothstep(0.76, 0.94, d);
        float alpha = mask * vAlpha * 0.96;
        if (alpha < 0.03) discard;

        // 中心暖粉白透光、边缘柔粉水彩渐变
        vec3 coreBoost = mix(vec3(1.0), vec3(1.06, 1.04, 1.05), smoothstep(0.75, 0.10, d));
        vec3 albedo = vColor * coreBoost * vLit;

        vec3 litTint = mix(uPxLitTint, vec3(1.10, 0.97, 0.88), uSunsetFactor);
        vec3 col = albedo * (uPxBandVals.z * 1.04) * litTint;
        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.40), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 nightEnv = vec3(0.24, 0.30, 0.48);
        col = (col + vec3(0.014, 0.016, 0.028) * (1.0 - uDayFactor)) * mix(nightEnv, litSunEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  mat.userData._noVColBake = true;
  return mat;
}

function createAvenueFallingLeavesMaterial(sharedUniforms, seasonAutumnUniform) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uCamPos: sharedUniforms.uCamPos,
      uSeasonAutumn: seasonAutumnUniform,
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uSnowAmount: PIXEL_SHADING_UNIFORMS.uSnowAmount,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aPetalA; // x: fallHeight, y: fallSpeed, z: phase, w: size
      attribute vec4 aPetalB; // x: swayAmp, y: swayFreq, z: spinSpeed, w: windDrift
      varying vec2 vUv;
      varying vec3 vColorSpring;
      varying float vPhase;
      varying float vAlpha;
      varying float vLit;
      varying float vFogDepth;

      uniform float uTime;
      uniform vec3 uCamPos;
      uniform float uSnowAmount;

      void main() {
        vUv = uv;
        vPhase = aPetalA.z;
        #ifdef USE_INSTANCING_COLOR
          vColorSpring = instanceColor;
        #else
          vColorSpring = vec3(0.45, 0.76, 0.26);
        #endif

        vec3 basePos = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        float distCam = length(uCamPos - basePos);
        float distFade = 1.0 - smoothstep(82.0, 145.0, distCam);
        float snowFade = 1.0 - smoothstep(0.10, 0.55, uSnowAmount);
        float vis = distFade * snowFade;

        // 明确向下单调飘落（顶起柔入、全程稳降、贴地 9% 轻盈消融）
        float fallH = aPetalA.x;
        float prog = fract(aPetalA.z + uTime * aPetalA.y);
        float envAlpha = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.91, 1.0, prog));
        vAlpha = envAlpha * vis;

        float ph = aPetalA.z * 6.283185;
        float tt = uTime * aPetalB.y + ph;
        float flutter = sin(tt) * aPetalB.x;
        float driftX = prog * aPetalB.w + flutter;
        float driftZ = prog * (aPetalB.w * 0.34) + cos(tt * 0.9 + ph) * (aPetalB.x * 0.45);
        float py = basePos.y + fallH * (1.0 - prog);

        float aY = uTime * aPetalB.z + ph * 1.7;
        float aX = 0.52 + sin(tt) * 0.62;
        float aZ = cos(tt) * 0.56;
        float cy = cos(aY), sy = sin(aY);
        float cx = cos(aX), sx = sin(aX);
        float cz = cos(aZ), sz = sin(aZ);

        vec3 lp = vec3(position.x * aPetalA.w, position.y * aPetalA.w * 1.32, 0.0);
        vec3 p1 = vec3(lp.x * cz - lp.y * sz, lp.x * sz + lp.y * cz, lp.z);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
        vec3 p3 = vec3(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);

        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 bbOff = (camRight * position.x + camUp * position.y) * (aPetalA.w * 0.28);

        vec3 wPos = vec3(basePos.x + driftX, py, basePos.z + driftZ) + mix(p3, bbOff, 0.22) * vis;
        vLit = 0.84 + 0.20 * abs(cx * cy);

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColorSpring;
      varying float vPhase;
      varying float vAlpha;
      varying float vLit;
      varying float vFogDepth;

      uniform float uSeasonAutumn;
      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform vec3 uPxLitTint;
      uniform vec3 uPxBandVals;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vAlpha < 0.02) discard;

        // 风格化银杏扇叶/嫩叶轮廓（下收叶柄、上宽微豁口，干脆无模糊）
        vec2 p = vUv * 2.0 - 1.0;
        float wid = mix(0.24, 1.05, smoothstep(-0.92, 0.45, p.y));
        float xNorm = p.x / max(0.18, wid);
        float topNotch = 0.14 * exp(-p.x * p.x * 18.0) * smoothstep(0.18, 0.88, p.y);
        float d = length(vec2(xNorm, p.y + topNotch * 0.8));
        float mask = 1.0 - smoothstep(0.76, 0.94, d);
        float alpha = mask * vAlpha * 0.96;
        if (alpha < 0.03) discard;

        // 春季自动匹配大道嫩绿树冠，秋季切季自动转为暖金银杏黄叶！
        vec3 autumnGold = mix(vec3(0.84, 0.56, 0.04), vec3(0.96, 0.78, 0.14), fract(vPhase * 3.7));
        vec3 leafCol = mix(vColorSpring, autumnGold, uSeasonAutumn);
        // 轻微叶脉明暗层次
        float vein = 1.0 + 0.07 * smoothstep(0.18, 0.0, abs(p.x));
        vec3 albedo = leafCol * vein * vLit;

        vec3 litTint = mix(uPxLitTint, vec3(1.10, 0.97, 0.86), uSunsetFactor);
        vec3 col = albedo * (uPxBandVals.z * 1.02) * litTint;
        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.40), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 nightEnv = vec3(0.20, 0.27, 0.44);
        col = (col + vec3(0.012, 0.016, 0.028) * (1.0 - uDayFactor)) * mix(nightEnv, litSunEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  mat.userData._noVColBake = true;
  return mat;
}

let _floraState = null;
let _photoSpotsHandle = null;

const PHOTO_SPOT_HELPERS = {
  createSingleQuadGeo,
  createCenteredQuadGeo,
  createPikminFlowerAtlasTexture,
  createPikminGrassMaterial,
  createPikminFlowerMaterial,
  createPikminPetalRainMaterial,
  createAvenueFallingLeavesMaterial,
  mulberry32,
  valueNoise2D,
  pointInPolyXZ,
  distToPolyEdgeXZ,
  isHiddenInHierarchy,
  hasAncestorMatching,
};

export function disposeGreenGardenPikminFlora(scene) {
  if (_photoSpotsHandle) {
    try { _photoSpotsHandle.dispose(scene); } catch {}
    _photoSpotsHandle = null;
  } else if (scene) {
    const stalePhoto = scene.getObjectByName(PHOTO_SPOTS_GROUP_NAME);
    if (stalePhoto && stalePhoto.parent) stalePhoto.parent.remove(stalePhoto);
  }
  if (!_floraState) {
    const stale = scene && scene.getObjectByName(FLORA_GROUP_NAME);
    if (stale && stale.parent) stale.parent.remove(stale);
    return;
  }
  const { group, geometries, materials, textures, cloverDandelions, oldMainCloverDandelions } = _floraState;
  if (cloverDandelions && typeof cloverDandelions.dispose === 'function') {
    try { cloverDandelions.dispose(); } catch {}
  }
  if (oldMainCloverDandelions && typeof oldMainCloverDandelions.dispose === 'function') {
    try { oldMainCloverDandelions.dispose(); } catch {}
  }
  if (group && group.parent) group.parent.remove(group);
  for (const g of geometries) { try { g.dispose(); } catch {} }
  for (const m of materials) { try { m.dispose(); } catch {} }
  for (const t of textures) { try { t.dispose(); } catch {} }
  _floraState = null;
}

export function mountGreenGardenPikminFlora(scene, { campusId = 'xueyuanlu', canvas = null } = {}) {
  disposeGreenGardenPikminFlora(scene);
  if (campusId === 'hangzhou' || campusId === 'shahe') {
    _photoSpotsHandle = (typeof options?.photoSpotsMount === "function" ? options.photoSpotsMount : mountCampusPhotoSpotsFlora)?.(scene, {
      campusId,
      canvas,
      helpers: PHOTO_SPOT_HELPERS,
    });
    return _photoSpotsHandle ? _photoSpotsHandle.stats : null;
  }
  if (campusId !== 'xueyuanlu') return null;

  const greenZone = scene.getObjectByName('Zone_GreenGarden');
  if (!greenZone) return null;

  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  // 先移除指定的 2 片林缘修剪灌木（PlanMass_6 / PlanMass_8），再光栅化绿园草坪与树影，零修改 green-garden.js
  const removedHedges = removeTargetHedgeMasses(greenZone);
  const grid = rasterizeGreenGardenGrid(scene, greenZone);

  const rnd = mulberry32(20261210);
  const sharedUniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3(-22, 18, -360) },
    uFogColor: { value: new THREE.Color(0xc8dcf2) },
    uFogNear: { value: 140 },
    uFogFar: { value: 460 },
    uUseFog: { value: 0 },
  };

  // ------------------------------------------------------------------
  // 1) 全绿园草坪：皮克敏风平头渐隐竖草签（稀疏有呼吸感、微缩像素美学）
  // ------------------------------------------------------------------
  const grassPalette = [
    new THREE.Color(0x66b442), // 丰润春草绿（参考图主调，不泛黄泛白）
    new THREE.Color(0x5ca93b), // 清爽草青绿
    new THREE.Color(0x73bf49), // 向阳柔嫩绿
    new THREE.Color(0x55a037), // 沉稳苔绿
    new THREE.Color(0x7bc64f), // 轻亮嫩芽绿
  ];

  // 山顶四团精致四叶草 + 可吹散蒲公英片区（提前定义以便竖草签与野花境同步避让零穿插，且严格使用 0.62 精致比例！）
  const SUMMIT_CLOVER_PATCHES = [
    {
      id: 'h1_summit_clover_west',
      cloverCount: 54,
      puffCount: 4,
      yellowCount: 2,
      minHeadGap: 0.52,
      sizeScale: 0.62,
      minY: 2.95,
      poly: makeOrganicClumpPoly(40.70, -442.05, 1.85, 1.25, 0.20, 701),
    },
    {
      id: 'h1_summit_clover_east',
      cloverCount: 48,
      puffCount: 4,
      yellowCount: 2,
      minHeadGap: 0.52,
      sizeScale: 0.62,
      minY: 2.95,
      poly: makeOrganicClumpPoly(48.10, -443.90, 1.55, 1.45, -0.30, 702),
    },
    {
      id: 'h2_summit_clover_north',
      cloverCount: 46,
      puffCount: 4,
      yellowCount: 2,
      minHeadGap: 0.48,
      sizeScale: 0.62,
      minY: 2.85,
      poly: makeOrganicClumpPoly(39.75, -399.30, 1.35, 1.20, 0.30, 703),
    },
    {
      id: 'h2_summit_clover_south',
      cloverCount: 48,
      puffCount: 4,
      yellowCount: 2,
      minHeadGap: 0.48,
      sizeScale: 0.62,
      minY: 2.85,
      poly: makeOrganicClumpPoly(36.30, -394.45, 1.65, 1.15, -0.18, 704),
    },
  ];
  const isInsideSummitCloverPatch = (wx, wz) => (
    SUMMIT_CLOVER_PATCHES.some((p) => pointInPolyXZ(wx, wz, p.poly))
  );

  const grassItems = [];
  const STEP = 0.72; // 稀疏均匀节奏，绝不糊成一片
  for (let wz0 = GG_MIN_Z + 0.8; wz0 < GG_MAX_Z - 0.8; wz0 += STEP) {
    for (let wx0 = GG_MIN_X + 0.8; wx0 < GG_MAX_X - 0.8; wx0 += STEP) {
      const wx = wx0 + (rnd() - 0.5) * 0.56;
      const wz = wz0 + (rnd() - 0.5) * 0.56;
      const cell = sampleGrid(grid, wx, wz);
      if (!cell || cell.y < -100.0 || cell.b1) continue;
      if (isInsideCloverDandelionPatch(wx, wz) || isInsideSummitCloverPatch(wx, wz)) continue;
      // 成片花甸核心区略微稀疏竖草签（保留 ~55% 与野花交错共生），让色彩更通透
      if (isInFlowerMeadowCore(wx, wz) && rnd() < 0.45) continue;

      // 用低频噪声营造自然疏密呼吸感（留白 ~30% 柔和草坪）
      const densityN = valueNoise2D(wx * 0.085, wz * 0.085);
      if (rnd() > (0.48 + densityN * 0.40)) continue;

      const hTier = rnd();
      const height = hTier < 0.28
        ? (0.24 + rnd() * 0.08)
        : (hTier < 0.74 ? (0.32 + rnd() * 0.10) : (0.42 + rnd() * 0.10));
      const width = 0.056 + rnd() * 0.022;
      const phase = rnd();
      const col = grassPalette[Math.floor(rnd() * grassPalette.length)];
      grassItems.push({ x: wx, y: cell.y - 0.015, z: wz, w: width, h: height, p: phase, sd: cell.shadeDay, ss: cell.shadeSun, col });

      // 约 18% 概率在身旁生出一根高低错落的伴生短草签（还原参考图的自然成对节奏）
      if (rnd() < 0.18) {
        const ang = rnd() * Math.PI * 2;
        const dist = 0.14 + rnd() * 0.14;
        const tx = wx + Math.cos(ang) * dist;
        const tz = wz + Math.sin(ang) * dist;
        const tCell = sampleGrid(grid, tx, tz);
        if (tCell && tCell.y > -100.0 && !tCell.b1) {
          grassItems.push({
            x: tx,
            y: tCell.y - 0.015,
            z: tz,
            w: 0.050 + rnd() * 0.018,
            h: Math.max(0.20, height * (0.58 + rnd() * 0.28)),
            p: rnd(),
            sd: tCell.shadeDay,
            ss: tCell.shadeSun,
            col: grassPalette[Math.floor(rnd() * grassPalette.length)],
          });
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 2) 绿园 8 处局部重要景观节点：皮克敏手绘小花 + 蕨叶 + 三叶草聚簇
  // ------------------------------------------------------------------
  const flowerItems = [];
  const flowerCenters = [];

  for (const node of GREEN_GARDEN_FLOWER_NODES) {
    let placedClusters = 0;
    const maxAttempts = node.clusters * 24;
    for (let att = 0; att < maxAttempts && placedClusters < node.clusters; att++) {
      const ang = rnd() * Math.PI * 2;
      const rad = node.rMin + Math.sqrt(rnd()) * Math.max(0.4, node.rMax - node.rMin);
      const cx = node.x + Math.cos(ang) * rad;
      const cz = node.z + Math.sin(ang) * rad;
      const cCell = sampleGrid(grid, cx, cz);
      if (!cCell || cCell.y < -100.0 || cCell.b2) continue;

      // 节点内各小花簇之间保持自然间距（≥ 1.85m），形成散落岛状花丛
      let tooClose = false;
      for (let k = 0; k < flowerCenters.length; k++) {
        const dx = flowerCenters[k][0] - cx;
        const dz = flowerCenters[k][1] - cz;
        if (dx * dx + dz * dz < 1.85 * 1.85) { tooClose = true; break; }
      }
      if (tooClose) continue;

      flowerCenters.push([cx, cz]);
      placedClusters++;

      // 每个小花簇选 2~3 种和谐花色 + 底座蕨叶/三叶草（1:1 复刻参考图花束结构）
      const pal = node.palette;
      const cA = pal[Math.floor(rnd() * pal.length)];
      const cB = pal[(pal.indexOf(cA) + 1 + Math.floor(rnd() * Math.max(1, pal.length - 1))) % pal.length];
      const cC = pal[Math.floor(rnd() * pal.length)];
      const bouquetTypes = [cA, cA, cB, cB, cC];

      // 2a) 先放 3~4 株翠绿小蕨叶 & 三叶草衬托底座（让每簇花扎实扎根于草坪）
      const foliageCount = 3 + Math.floor(rnd() * 2);
      for (let fi = 0; fi < foliageCount; fi++) {
        const fa = (fi / foliageCount) * Math.PI * 2 + rnd() * 1.1;
        const fr = 0.22 + rnd() * 0.58;
        const fx = cx + Math.cos(fa) * fr;
        const fz = cz + Math.sin(fa) * fr;
        const fCell = sampleGrid(grid, fx, fz);
        if (!fCell || fCell.y < -100.0 || fCell.b1) continue;
        const isFern = rnd() < 0.62;
        const size = isFern ? (0.40 + rnd() * 0.14) : (0.34 + rnd() * 0.11);
        flowerItems.push({
          x: fx, y: fCell.y - 0.012, z: fz,
          w: size, h: size,
          p: rnd(), sd: fCell.shadeDay, ss: fCell.shadeSun,
          type: isFern ? 5 : 6,
        });
      }

      // 2b) 再放 6~9 朵错落高低的皮克敏野花（间隔分布，无死板堆叠）
      const flowerCount = 6 + Math.floor(rnd() * 4);
      const localPlaced = [];
      for (let fi = 0; fi < flowerCount; fi++) {
        let fx = cx, fz = cz, fCell = null;
        for (let tries = 0; tries < 8; tries++) {
          const fa = rnd() * Math.PI * 2;
          const fr = Math.sqrt(rnd()) * 0.88;
          const tx = cx + Math.cos(fa) * fr;
          const tz = cz + Math.sin(fa) * fr;
          const tc = sampleGrid(grid, tx, tz);
          if (!tc || tc.y < -100.0 || tc.b1) continue;
          let clash = false;
          for (let j = 0; j < localPlaced.length; j++) {
            const dx = localPlaced[j][0] - tx;
            const dz = localPlaced[j][1] - tz;
            if (dx * dx + dz * dz < 0.22 * 0.22) { clash = true; break; }
          }
          if (!clash) { fx = tx; fz = tz; fCell = tc; break; }
        }
        if (!fCell) continue;
        localPlaced.push([fx, fz]);

        const type = bouquetTypes[Math.floor(rnd() * bouquetTypes.length)];
        const baseSz = type === 4 ? (0.34 + rnd() * 0.09) : (0.39 + rnd() * 0.15);
        flowerItems.push({
          x: fx, y: fCell.y - 0.012, z: fz,
          w: baseSz, h: baseSz * (1.02 + rnd() * 0.18),
          p: rnd(), sd: fCell.shadeDay, ss: fCell.shadeSun,
          type,
        });
      }
    }
  }

  // ------------------------------------------------------------------
  // 2.1) 休憩打卡座椅背后新月小花境（运行时读取 green-garden.js 导出的 restSpots，局部→世界坐标）
  // ------------------------------------------------------------------
  const ALL_MEADOWS = GREEN_GARDEN_FLOWER_MEADOWS.slice();
  const ALL_MEADOW_BOUNDS = MEADOW_BOUNDS.slice();
  {
    const spots = (greenZone.userData && Array.isArray(greenZone.userData.restSpots)) ? greenZone.userData.restSpots : [];
    const ox = greenZone.position.x, oz = greenZone.position.z;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const poly = makeRestSpotBedPoly(sp.x + ox, sp.z + oz, sp.tx, sp.tz, sp.nx, sp.nz);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of poly) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      ALL_MEADOWS.push({ name: `rest_spot_bed_${i}`, step: 0.34, density: 1.0, rimFeather: 0.50, outerScatter: 0.35, poly });
      ALL_MEADOW_BOUNDS.push({ minX, maxX, minZ, maxZ });
    }
  }

  // ------------------------------------------------------------------
  // 2.2) 绿园林荫大片花甸（有机色带野花群落 + 羽化边界 + 蕨叶三叶草衬底，零新增 DrawCall）
  // ------------------------------------------------------------------
  for (let mi = 0; mi < ALL_MEADOWS.length; mi++) {
    const meadow = ALL_MEADOWS[mi];
    const b = ALL_MEADOW_BOUNDS[mi];
    const step = meadow.step || 0.48;
    const rimFeather = meadow.rimFeather || 1.35;
    const outerScatter = meadow.outerScatter || 0.55;
    const meadowPlaced = [];

    // 五组和谐自然色带（借鉴皮克敏花海的流动群落感：白雏菊、矢车菊蓝紫、向阳金黄、淡粉海棠、混色过渡）
    const pickDriftBloomType = (wx, wz, shadeDay) => {
      const driftA = valueNoise2D(wx * 0.19 + 3.7, wz * 0.19 - 1.9);
      const driftB = valueNoise2D(wx * 0.31 - 5.1, wz * 0.31 + 4.3);
      const r = rnd();
      // 树荫偏深处略偏爱清雅蓝紫与白花，阳光林隙多现暖黄与粉白
      const shadeShift = shadeDay * 0.16;
      const v = driftA + shadeShift;
      if (v > 0.68) {
        // 蓝紫野菊色带（矢车菊蓝 1 + 薰衣草紫 2 + 点缀小白花 4）
        return r < 0.44 ? 1 : (r < 0.78 ? 2 : (r < 0.92 ? 4 : 0));
      }
      if (driftB > 0.62 && v > 0.36) {
        // 柔粉春花色带（淡粉海棠风 7 + 白雏菊 0 + 薰衣草紫 2）
        return r < 0.52 ? 7 : (r < 0.80 ? 0 : (r < 0.92 ? 2 : 4));
      }
      if (v < 0.36) {
        // 暖阳金黄雏菊带（金黄蒲公英 3 + 白雏菊 0 + 双朵小白花 4）
        return r < 0.48 ? 3 : (r < 0.80 ? 0 : (r < 0.94 ? 4 : 7));
      }
      if (driftB < 0.38) {
        // 清新白雏菊主带（白雏菊 0 + 双朵小白花 4 + 少量金黄 3 / 蓝花 1）
        return r < 0.48 ? 0 : (r < 0.74 ? 4 : (r < 0.88 ? 3 : 1));
      }
      // 过渡混色自然花群
      const mixPal = [0, 3, 1, 7, 2, 4];
      return mixPal[Math.floor(r * mixPal.length)];
    };

    const canPlaceMeadowPt = (tx, tz, minGap) => {
      const g2 = minGap * minGap;
      for (let k = meadowPlaced.length - 1; k >= 0; k--) {
        const p = meadowPlaced[k];
        if (tz - p[1] > minGap + 0.6) break; // 按 Z 升序扫描，早停加速
        const dx = tx - p[0];
        const dz = tz - p[1];
        if (dx * dx + dz * dz < g2) return false;
      }
      return true;
    };

    for (let wz0 = b.minZ - outerScatter; wz0 <= b.maxZ + outerScatter; wz0 += step) {
      for (let wx0 = b.minX - outerScatter; wx0 <= b.maxX + outerScatter; wx0 += step) {
        const wx = wx0 + (rnd() - 0.5) * step * 0.86;
        const wz = wz0 + (rnd() - 0.5) * step * 0.86;
        const inside = pointInPolyXZ(wx, wz, meadow.poly);
        const edgeDist = distToPolyEdgeXZ(wx, wz, meadow.poly);
        if (!inside && edgeDist > outerScatter) continue;

        // 有机羽化概率：核心区 76% 茂密铺展（带自然疏密呼吸），近缘柔和渐隐，外缘零星散落先锋花朵
        const breath = valueNoise2D(wx * 0.42 + 9.2, wz * 0.42 + 2.4);
        const densityScale = meadow.density != null ? meadow.density : 1.0;
        let fillProb;
        if (!inside) {
          fillProb = 0.22 * (1.0 - edgeDist / outerScatter) * densityScale;
        } else {
          const coreFactor = Math.min(1.0, edgeDist / rimFeather);
          fillProb = (0.34 + 0.54 * coreFactor) * (0.72 + 0.44 * breath) * densityScale;
        }
        if (rnd() > fillProb) continue;

        const fCell = sampleGrid(grid, wx, wz);
        if (!fCell || fCell.y < -100.0 || fCell.b1) continue;
        if (isInsideCloverDandelionPatch(wx, wz) || isInsideSummitCloverPatch(wx, wz)) continue;

        // 约 22% 布置翠绿蕨叶 & 三叶草衬底，其余 78% 为错落高低的色带野花
        const isFoliage = rnd() < (0.20 + fCell.shadeDay * 0.08);
        const minGap = isFoliage ? 0.24 : 0.29;
        if (!canPlaceMeadowPt(wx, wz, minGap)) continue;
        meadowPlaced.push([wx, wz]);

        const meadowSizeScale = Number.isFinite(meadow.sizeScale) ? meadow.sizeScale : 1.0;
        const edgeScale = (inside ? (0.88 + 0.20 * Math.min(1.0, edgeDist / rimFeather)) : 0.82) * meadowSizeScale;
        if (isFoliage) {
          const isFern = rnd() < 0.60;
          const sz = (isFern ? (0.40 + rnd() * 0.14) : (0.34 + rnd() * 0.12)) * edgeScale;
          flowerItems.push({
            x: wx, y: fCell.y - 0.014, z: wz,
            w: sz, h: sz,
            p: rnd(), sd: fCell.shadeDay, ss: fCell.shadeSun,
            type: isFern ? 5 : 6,
          });
        } else {
          const type = pickDriftBloomType(wx, wz, fCell.shadeDay);
          const baseSz = (type === 4 ? (0.36 + rnd() * 0.10) : (0.42 + rnd() * 0.17)) * edgeScale;
          flowerItems.push({
            x: wx, y: fCell.y - 0.012, z: wz,
            w: baseSz, h: baseSz * (1.03 + rnd() * 0.20),
            p: rnd(), sd: fCell.shadeDay, ss: fCell.shadeSun,
            type,
          });

          // 核心花群按密度缩放概率生出伴生小花或嫩蕨（保留自然簇感而不拥挤）
          if (inside && edgeDist > 0.45 && rnd() < 0.34 * densityScale) {
            const ca = rnd() * Math.PI * 2;
            const cr = 0.24 + rnd() * 0.14;
            const cx = wx + Math.cos(ca) * cr;
            const cz = wz + Math.sin(ca) * cr;
            const cc = sampleGrid(grid, cx, cz);
            if (cc && cc.y > -100.0 && !cc.b1 && !isInsideCloverDandelionPatch(cx, cz) && !isInsideSummitCloverPatch(cx, cz) && canPlaceMeadowPt(cx, cz, 0.22)) {
              meadowPlaced.push([cx, cz]);
              const compIsFern = rnd() < 0.26;
              const compType = compIsFern ? (rnd() < 0.6 ? 5 : 6) : (rnd() < 0.65 ? type : 4);
              const cSz = (compIsFern ? (0.34 + rnd() * 0.10) : (0.34 + rnd() * 0.12)) * meadowSizeScale;
              flowerItems.push({
                x: cx, y: cc.y - 0.012, z: cz,
                w: cSz, h: cSz * (1.00 + rnd() * 0.16),
                p: rnd(), sd: cc.shadeDay, ss: cc.shadeSun,
                type: compType,
              });
            }
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 2.5) 绿园重要节点 + 全部粉红海棠树冠：轻盈飘落花瓣雨（全 GPU 动画，1 DrawCall）
  // ------------------------------------------------------------------
  const petalPalette = [
    new THREE.Color(0xffb4d0), // 海棠娇粉（在亮白天光与白花架前清晰柔美）
    new THREE.Color(0xff9ac0), // 樱瓣蜜粉
    new THREE.Color(0xffcfe1), // 樱花浅粉
    new THREE.Color(0xff89b5), // 玫瑰海棠红点缀
    new THREE.Color(0xffeaf2), // 透光粉白
    new THREE.Color(0xffbfd8), // 暖霞柔粉
  ];
  const petalItems = [];
  const pushPetalPocket = (cx, cz, baseY, radius, height, count) => {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * radius;
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      const pH = height * (0.85 + rnd() * 0.26);
      const speed = 0.175 + rnd() * 0.085; // 稳定清晰的向下飘落速度（约 1.2~1.8 m/s，4~5.5 秒落一程）
      const phase = rnd();
      const size = 0.105 + rnd() * 0.055;
      const swayAmp = 0.12 + rnd() * 0.13; // 轻巧纸片左右轻晃（0.12~0.25m），绝不散漫乱飞
      const swayFreq = 2.0 + rnd() * 1.1;
      const spinSpeed = (rnd() > 0.5 ? 1 : -1) * (1.8 + rnd() * 1.6);
      const windDrift = 1.45 + rnd() * 0.65; // 统一柔和 ~16° 微风斜落
      const col = petalPalette[Math.floor(rnd() * petalPalette.length)];
      petalItems.push({ x: px, y: baseY, z: pz, pH, speed, phase, size, swayAmp, swayFreq, spinSpeed, windDrift, col });
    }
  };

  for (const node of GREEN_GARDEN_PETAL_NODES) {
    pushPetalPocket(node.x, node.z, node.baseY, node.radius, node.height, node.count);
  }
  // 每株实存粉红海棠花树冠下自动追加专属飘落花瓣（紧密贴合花冠垂直下落）
  if (grid.blossomTrees && grid.blossomTrees.length > 0) {
    for (const bt of grid.blossomTrees) {
      pushPetalPocket(bt.x, bt.z, bt.baseY, bt.radius * 0.92, Math.max(4.4, bt.topY - bt.baseY + 0.4), 24);
    }
  }
  // 配有粉红海棠的打卡座椅上方再补一缕轻盈飘瓣，让花瓣柔缓拂过长椅与花境（0 新增 DrawCall）
  {
    const spots = (greenZone.userData && Array.isArray(greenZone.userData.restSpots)) ? greenZone.userData.restSpots : [];
    const ox = greenZone.position.x, oz = greenZone.position.z;
    for (const sp of spots) {
      if (!sp.haitangPos) continue;
      const mx = (sp.x + sp.haitangPos[0]) * 0.5 + ox;
      const mz = (sp.z + sp.haitangPos[1]) * 0.5 + oz;
      pushPetalPocket(mx, mz, 0.18, 2.6, 4.4, 22);
    }
  }

  // ------------------------------------------------------------------
  // 3) 装配仅 3 个 InstancedMesh（1 DrawCall 草签 + 1 DrawCall 节点小花 + 1 DrawCall 节点花瓣雨）
  // ------------------------------------------------------------------
  const group = new THREE.Group();
  group.name = FLORA_GROUP_NAME;
  group.userData.dynamic = true;
  group.userData.noBuildingFade = true;
  group.userData.noPixelShade = true;

  const ggSubGroup = new THREE.Group();
  ggSubGroup.name = 'GreenGarden_PikminFlora_GG';
  ggSubGroup.matrixAutoUpdate = false;
  ggSubGroup.updateMatrix();
  group.add(ggSubGroup);

  const omSubGroup = new THREE.Group();
  omSubGroup.name = 'GreenGarden_PikminFlora_OldMain';
  omSubGroup.matrixAutoUpdate = false;
  omSubGroup.updateMatrix();
  group.add(omSubGroup);

  const aveSubGroup = new THREE.Group();
  aveSubGroup.name = 'GreenGarden_PikminFlora_GinkgoAve';
  aveSubGroup.matrixAutoUpdate = false;
  aveSubGroup.updateMatrix();
  group.add(aveSubGroup);

  const geometries = [];
  const materials = [];
  const textures = [];
  const dummy = new THREE.Matrix4();
  const ggSphere = new THREE.Sphere(new THREE.Vector3(-24.0, 2.0, -411.0), 152.0);
  let sharedGrassMat = null;
  let sharedFlowerMat = null;

  if (grassItems.length > 0) {
    const grassGeo = createSingleQuadGeo();
    const specArr = new Float32Array(grassItems.length * 4);
    const shadeSunArr = new Float32Array(grassItems.length);
    for (let i = 0; i < grassItems.length; i++) {
      const it = grassItems[i];
      specArr[i * 4 + 0] = it.w;
      specArr[i * 4 + 1] = it.h;
      specArr[i * 4 + 2] = it.p;
      specArr[i * 4 + 3] = it.sd;
      shadeSunArr[i] = it.ss;
    }
    grassGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
    grassGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(shadeSunArr, 1));
    grassGeo.boundingSphere = ggSphere.clone();
    geometries.push(grassGeo);

    const grassMat = createPikminGrassMaterial(sharedUniforms);
    sharedGrassMat = grassMat;
    materials.push(grassMat);

    const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassItems.length);
    grassMesh.name = 'GreenGarden_PikminGrass';
    grassMesh.castShadow = false;
    grassMesh.receiveShadow = false;
    grassMesh.renderOrder = 1;
    grassMesh.frustumCulled = true;
    grassMesh.boundingSphere = ggSphere.clone();
    grassMesh.userData.dynamic = true;
    grassMesh.userData.noPixelShade = true;
    grassMesh.userData.noBuildingFade = true;
    grassMesh.matrixAutoUpdate = false;

    for (let i = 0; i < grassItems.length; i++) {
      const it = grassItems[i];
      dummy.makeTranslation(it.x, it.y, it.z);
      grassMesh.setMatrixAt(i, dummy);
      grassMesh.setColorAt(i, it.col);
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.updateMatrix();
    ggSubGroup.add(grassMesh);
  }

  if (flowerItems.length > 0) {
    const atlasTex = createPikminFlowerAtlasTexture();
    if (atlasTex) {
      textures.push(atlasTex);
      const flGeo = createSingleQuadGeo();
      const specArr = new Float32Array(flowerItems.length * 4);
      const shadeSunArr = new Float32Array(flowerItems.length);
      const uvRectArr = new Float32Array(flowerItems.length * 4);
      for (let i = 0; i < flowerItems.length; i++) {
        const it = flowerItems[i];
        specArr[i * 4 + 0] = it.w;
        specArr[i * 4 + 1] = it.h;
        specArr[i * 4 + 2] = it.p;
        specArr[i * 4 + 3] = it.sd;
        shadeSunArr[i] = it.ss;

        const col = it.type % 4;
        const row = Math.floor(it.type / 4);
        // Canvas 顶部 row=0 对应 WebGL flipY=true 的 v ∈ [0.5, 1.0]，row=1 对应 v ∈ [0.0, 0.5]
        const u0 = col * 0.25 + 0.004;
        const v0 = (row === 0 ? 0.5 : 0.0) + 0.008;
        uvRectArr[i * 4 + 0] = u0;
        uvRectArr[i * 4 + 1] = v0;
        uvRectArr[i * 4 + 2] = 0.25 - 0.008;
        uvRectArr[i * 4 + 3] = 0.50 - 0.016;
      }
      flGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
      flGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(shadeSunArr, 1));
      flGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRectArr, 4));
      flGeo.boundingSphere = ggSphere.clone();
      geometries.push(flGeo);

      const flMat = createPikminFlowerMaterial(atlasTex, sharedUniforms);
      sharedFlowerMat = flMat;
      materials.push(flMat);

      const flMesh = new THREE.InstancedMesh(flGeo, flMat, flowerItems.length);
      flMesh.name = 'GreenGarden_PikminNodeFlowers';
      flMesh.castShadow = false;
      flMesh.receiveShadow = false;
      flMesh.renderOrder = 2;
      flMesh.frustumCulled = true;
      flMesh.boundingSphere = ggSphere.clone();
      flMesh.userData.dynamic = true;
      flMesh.userData.noPixelShade = true;
      flMesh.userData.noBuildingFade = true;
      flMesh.matrixAutoUpdate = false;

      for (let i = 0; i < flowerItems.length; i++) {
        const it = flowerItems[i];
        dummy.makeTranslation(it.x, it.y, it.z);
        flMesh.setMatrixAt(i, dummy);
      }
      flMesh.instanceMatrix.needsUpdate = true;
      flMesh.updateMatrix();
      ggSubGroup.add(flMesh);
    }
  }

  if (petalItems.length > 0) {
    const ptGeo = createCenteredQuadGeo();
    const arrA = new Float32Array(petalItems.length * 4);
    const arrB = new Float32Array(petalItems.length * 4);
    for (let i = 0; i < petalItems.length; i++) {
      const it = petalItems[i];
      arrA[i * 4 + 0] = it.pH;
      arrA[i * 4 + 1] = it.speed;
      arrA[i * 4 + 2] = it.phase;
      arrA[i * 4 + 3] = it.size;
      arrB[i * 4 + 0] = it.swayAmp;
      arrB[i * 4 + 1] = it.swayFreq;
      arrB[i * 4 + 2] = it.spinSpeed;
      arrB[i * 4 + 3] = it.windDrift;
    }
    ptGeo.setAttribute('aPetalA', new THREE.InstancedBufferAttribute(arrA, 4));
    ptGeo.setAttribute('aPetalB', new THREE.InstancedBufferAttribute(arrB, 4));
    ptGeo.boundingSphere = ggSphere.clone();
    geometries.push(ptGeo);

    const ptMat = createPikminPetalRainMaterial(sharedUniforms);
    materials.push(ptMat);

    const ptMesh = new THREE.InstancedMesh(ptGeo, ptMat, petalItems.length);
    ptMesh.name = 'GreenGarden_PikminPetalRain';
    ptMesh.castShadow = false;
    ptMesh.receiveShadow = false;
    ptMesh.renderOrder = 3;
    ptMesh.frustumCulled = true;
    ptMesh.boundingSphere = ggSphere.clone();
    ptMesh.userData.dynamic = true;
    ptMesh.userData.noPixelShade = true;
    ptMesh.userData.noBuildingFade = true;
    ptMesh.matrixAutoUpdate = false;

    for (let i = 0; i < petalItems.length; i++) {
      const it = petalItems[i];
      dummy.makeTranslation(it.x, it.y, it.z);
      ptMesh.setMatrixAt(i, dummy);
      ptMesh.setColorAt(i, it.col);
    }
    ptMesh.instanceMatrix.needsUpdate = true;
    if (ptMesh.instanceColor) ptMesh.instanceColor.needsUpdate = true;
    ptMesh.updateMatrix();
    ggSubGroup.add(ptMesh);
  }

  // ------------------------------------------------------------------
  // 4) 原位替换与林下四叶草 + 可吹散蒲公英草甸（同步为休憩座椅一侧补伴生小丛，坐下/路过即吹散飞絮，0 新增 DrawCall）
  // ------------------------------------------------------------------
  const benchCloverPatches = [];
  {
    const spots = (greenZone.userData && Array.isArray(greenZone.userData.restSpots)) ? greenZone.userData.restSpots : [];
    const ox = greenZone.position.x, oz = greenZone.position.z;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      // 若座椅一侧种了小海棠，则四叶草蒲公英落在另一侧形成左右呼应；否则左右择一落于净空草坪
      const prefSide = sp.haitangSide ? -sp.haitangSide : (i % 2 === 0 ? -1 : 1);
      for (const side of [prefSide, -prefSide]) {
        const cx = sp.x + ox + sp.tx * (1.85 * side) + sp.nx * 0.95;
        const cz = sp.z + oz + sp.tz * (1.85 * side) + sp.nz * 0.95;
        if (isInsideCloverDandelionPatch(cx, cz)) continue;
        const cCell = sampleGrid(grid, cx, cz);
        if (!cCell || cCell.y < -100.0 || cCell.b1) continue;
        benchCloverPatches.push({
          id: `rest_bench_clover_${i}`,
          cloverCount: 44,
          puffCount: 3,
          yellowCount: 2,
          minHeadGap: 0.72,
          poly: makeOrganicClumpPoly(cx, cz, 1.38, 1.02, sp.yaw + 0.25 * side, 210 + i),
        });
        break;
      }
    }
    // 2026-12-13 两座山顶观湖平台专属「精致比例立体四叶草 + 可吹散蒲公英」（已与山顶花境错开零重叠！）
    benchCloverPatches.push(...SUMMIT_CLOVER_PATCHES);
  }
  const cloverDandelions = buildGreenGardenCloverDandelions({
    group: ggSubGroup,
    grid,
    sampleGrid,
    sharedUniforms,
    ggSphere,
    geometries,
    materials,
    textures,
    canvas,
    extraPatches: benchCloverPatches,
  });

  // ------------------------------------------------------------------
  // 4B) 老主楼东立面两侧绿化：绿园同款随风轻摆竖草签 + 疏朗雅致小花簇 + 互动可吹散蒲公英四叶草团
  //     （独立紧凑视锥包围球，离开老主楼 0 DrawCall；自动避让全部花岗岩园路、圆庭与雕塑，同步烘焙老主楼及乔木斜影）
  // ------------------------------------------------------------------
  let oldMainCloverDandelions = null;
  let omGrassCount = 0;
  let omFlowerCount = 0;
  const omGardensZone = scene.getObjectByName('Zone_OldMainGardens');
  const omBldgZone = scene.getObjectByName('Zone_OldMainBuildings');
  if (omGardensZone) {
    const omGrid = rasterizeOldMainLawnsGrid(scene, omGardensZone, omBldgZone);
    const omRnd = mulberry32(20261212);
    const omSphere = new THREE.Sphere(new THREE.Vector3(375.5, 2.0, -410.5), 74.0);

    // 1) 绿园同款平头渐隐竖草签
    const omGrassItems = [];
    for (let wz0 = OM_MIN_Z + 0.6; wz0 < OM_MAX_Z - 0.6; wz0 += STEP) {
      for (let wx0 = OM_MIN_X + 0.6; wx0 < OM_MAX_X - 0.6; wx0 += STEP) {
        const wx = wx0 + (omRnd() - 0.5) * 0.56;
        const wz = wz0 + (omRnd() - 0.5) * 0.56;
        const cell = sampleOldMainGrid(omGrid, wx, wz);
        if (!cell || cell.y < -100.0 || cell.b1) continue;
        if (isInsideOldMainCloverPatch(wx, wz)) continue;
        const densityN = valueNoise2D(wx * 0.085, wz * 0.085);
        if (omRnd() > (0.50 + densityN * 0.38)) continue;

        const hTier = omRnd();
        const height = hTier < 0.28
          ? (0.24 + omRnd() * 0.08)
          : (hTier < 0.74 ? (0.32 + omRnd() * 0.10) : (0.41 + omRnd() * 0.10));
        const width = 0.056 + omRnd() * 0.022;
        const col = grassPalette[Math.floor(omRnd() * grassPalette.length)];
        omGrassItems.push({ x: wx, y: cell.y - 0.015, z: wz, w: width, h: height, p: omRnd(), sd: cell.shadeDay, ss: cell.shadeSun, col });

        if (omRnd() < 0.18) {
          const ang = omRnd() * Math.PI * 2;
          const dist = 0.14 + omRnd() * 0.14;
          const tx = wx + Math.cos(ang) * dist;
          const tz = wz + Math.sin(ang) * dist;
          const tCell = sampleOldMainGrid(omGrid, tx, tz);
          if (tCell && tCell.y > -100.0 && !tCell.b1 && !isInsideOldMainCloverPatch(tx, tz)) {
            omGrassItems.push({
              x: tx, y: tCell.y - 0.015, z: tz,
              w: 0.050 + omRnd() * 0.018,
              h: Math.max(0.20, height * (0.58 + omRnd() * 0.28)),
              p: omRnd(), sd: tCell.shadeDay, ss: tCell.shadeSun,
              col: grassPalette[Math.floor(omRnd() * grassPalette.length)],
            });
          }
        }
      }
    }

    if (omGrassItems.length > 0) {
      omGrassCount = omGrassItems.length;
      const gGeo = createSingleQuadGeo();
      const specArr = new Float32Array(omGrassItems.length * 4);
      const sunArr = new Float32Array(omGrassItems.length);
      for (let i = 0; i < omGrassItems.length; i++) {
        const it = omGrassItems[i];
        specArr[i * 4 + 0] = it.w;
        specArr[i * 4 + 1] = it.h;
        specArr[i * 4 + 2] = it.p;
        specArr[i * 4 + 3] = it.sd;
        sunArr[i] = it.ss;
      }
      gGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
      gGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(sunArr, 1));
      gGeo.boundingSphere = omSphere.clone();
      geometries.push(gGeo);

      const gMat = sharedGrassMat || createPikminGrassMaterial(sharedUniforms);
      if (!sharedGrassMat) materials.push(gMat);

      const gMesh = new THREE.InstancedMesh(gGeo, gMat, omGrassItems.length);
      gMesh.name = 'OldMainLawns_PikminGrass';
      gMesh.castShadow = false;
      gMesh.receiveShadow = false;
      gMesh.renderOrder = 1;
      gMesh.frustumCulled = true;
      gMesh.boundingSphere = omSphere.clone();
      gMesh.userData.dynamic = true;
      gMesh.userData.noPixelShade = true;
      gMesh.userData.noBuildingFade = true;
      gMesh.matrixAutoUpdate = false;
      for (let i = 0; i < omGrassItems.length; i++) {
        const it = omGrassItems[i];
        dummy.makeTranslation(it.x, it.y, it.z);
        gMesh.setMatrixAt(i, dummy);
        gMesh.setColorAt(i, it.col);
      }
      gMesh.instanceMatrix.needsUpdate = true;
      if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
      gMesh.updateMatrix();
      omSubGroup.add(gMesh);
    }

    // 2) 疏朗克制的节点手绘小花簇（12 处圆庭缘与树荫点位，恰到好处不杂乱）
    const omFlowerItems = [];
    const omFlowerCenters = [];
    for (const node of OLD_MAIN_FLOWER_NODES) {
      let placed = 0;
      for (let att = 0; att < node.clusters * 24 && placed < node.clusters; att++) {
        const ang = omRnd() * Math.PI * 2;
        const rad = node.rMin + Math.sqrt(omRnd()) * Math.max(0.4, node.rMax - node.rMin);
        const cx = node.x + Math.cos(ang) * rad;
        const cz = node.z + Math.sin(ang) * rad;
        const cCell = sampleOldMainGrid(omGrid, cx, cz);
        if (!cCell || cCell.y < -100.0 || cCell.b2 || isInsideOldMainCloverPatch(cx, cz)) continue;
        let clash = false;
        for (let k = 0; k < omFlowerCenters.length; k++) {
          const dx = omFlowerCenters[k][0] - cx, dz = omFlowerCenters[k][1] - cz;
          if (dx * dx + dz * dz < 2.2 * 2.2) { clash = true; break; }
        }
        if (clash) continue;
        omFlowerCenters.push([cx, cz]);
        placed++;

        const pal = node.palette;
        const cA = pal[Math.floor(omRnd() * pal.length)];
        const cB = pal[(pal.indexOf(cA) + 1 + Math.floor(omRnd() * Math.max(1, pal.length - 1))) % pal.length];
        const bouquetTypes = [cA, cA, cB, cB, 4];

        // 底座 2~3 株翠绿蕨叶/三叶草
        const folCount = 2 + Math.floor(omRnd() * 2);
        for (let fi = 0; fi < folCount; fi++) {
          const fa = (fi / folCount) * Math.PI * 2 + omRnd() * 1.1;
          const fr = 0.20 + omRnd() * 0.48;
          const fx = cx + Math.cos(fa) * fr, fz = cz + Math.sin(fa) * fr;
          const fCell = sampleOldMainGrid(omGrid, fx, fz);
          if (!fCell || fCell.y < -100.0 || fCell.b1) continue;
          const isFern = omRnd() < 0.6;
          const sz = isFern ? (0.36 + omRnd() * 0.12) : (0.32 + omRnd() * 0.10);
          omFlowerItems.push({ x: fx, y: fCell.y - 0.012, z: fz, w: sz, h: sz, p: omRnd(), sd: fCell.shadeDay, ss: fCell.shadeSun, type: isFern ? 5 : 6 });
        }
        // 4~6 朵清新小花（克制优雅、富有呼吸感）
        const flCount = 4 + Math.floor(omRnd() * 3);
        const localPts = [];
        for (let fi = 0; fi < flCount; fi++) {
          let fx = cx, fz = cz, fCell = null;
          for (let tries = 0; tries < 8; tries++) {
            const fa = omRnd() * Math.PI * 2;
            const fr = Math.sqrt(omRnd()) * 0.82;
            const tx = cx + Math.cos(fa) * fr, tz = cz + Math.sin(fa) * fr;
            const tc = sampleOldMainGrid(omGrid, tx, tz);
            if (!tc || tc.y < -100.0 || tc.b1) continue;
            let hit = false;
            for (let j = 0; j < localPts.length; j++) {
              if ((localPts[j][0] - tx) ** 2 + (localPts[j][1] - tz) ** 2 < 0.24 * 0.24) { hit = true; break; }
            }
            if (!hit) { fx = tx; fz = tz; fCell = tc; break; }
          }
          if (!fCell) continue;
          localPts.push([fx, fz]);
          const type = bouquetTypes[Math.floor(omRnd() * bouquetTypes.length)];
          const baseSz = type === 4 ? (0.32 + omRnd() * 0.09) : (0.36 + omRnd() * 0.13);
          omFlowerItems.push({ x: fx, y: fCell.y - 0.012, z: fz, w: baseSz, h: baseSz * (1.02 + omRnd() * 0.16), p: omRnd(), sd: fCell.shadeDay, ss: fCell.shadeSun, type });
        }
      }
    }

    if (omFlowerItems.length > 0) {
      omFlowerCount = omFlowerItems.length;
      let fMat = sharedFlowerMat;
      if (!fMat) {
        const atlas = createPikminFlowerAtlasTexture();
        if (atlas) {
          textures.push(atlas);
          fMat = createPikminFlowerMaterial(atlas, sharedUniforms);
          materials.push(fMat);
        }
      }
      if (fMat) {
        const fGeo = createSingleQuadGeo();
        const specArr = new Float32Array(omFlowerItems.length * 4);
        const sunArr = new Float32Array(omFlowerItems.length);
        const uvArr = new Float32Array(omFlowerItems.length * 4);
        for (let i = 0; i < omFlowerItems.length; i++) {
          const it = omFlowerItems[i];
          specArr[i * 4 + 0] = it.w;
          specArr[i * 4 + 1] = it.h;
          specArr[i * 4 + 2] = it.p;
          specArr[i * 4 + 3] = it.sd;
          sunArr[i] = it.ss;
          const colIdx = it.type % 4;
          const rowIdx = Math.floor(it.type / 4);
          uvArr[i * 4 + 0] = colIdx * 0.25 + 0.004;
          uvArr[i * 4 + 1] = (rowIdx === 0 ? 0.5 : 0.0) + 0.008;
          uvArr[i * 4 + 2] = 0.25 - 0.008;
          uvArr[i * 4 + 3] = 0.50 - 0.016;
        }
        fGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
        fGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(sunArr, 1));
        fGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvArr, 4));
        fGeo.boundingSphere = omSphere.clone();
        geometries.push(fGeo);

        const fMesh = new THREE.InstancedMesh(fGeo, fMat, omFlowerItems.length);
        fMesh.name = 'OldMainLawns_PikminNodeFlowers';
        fMesh.castShadow = false;
        fMesh.receiveShadow = false;
        fMesh.renderOrder = 2;
        fMesh.frustumCulled = true;
        fMesh.boundingSphere = omSphere.clone();
        fMesh.userData.dynamic = true;
        fMesh.userData.noPixelShade = true;
        fMesh.userData.noBuildingFade = true;
        fMesh.matrixAutoUpdate = false;
        for (let i = 0; i < omFlowerItems.length; i++) {
          const it = omFlowerItems[i];
          dummy.makeTranslation(it.x, it.y, it.z);
          fMesh.setMatrixAt(i, dummy);
        }
        fMesh.instanceMatrix.needsUpdate = true;
        fMesh.updateMatrix();
        omSubGroup.add(fMesh);
      }
    }

    // 3) 互动四叶草与可吹散白色绒球 / 金黄蒲公英团（穿行或轻点即吹散漫天降落伞绒毛）
    oldMainCloverDandelions = buildGreenGardenCloverDandelions({
      group: omSubGroup,
      grid: omGrid,
      sampleGrid: sampleOldMainGrid,
      sharedUniforms,
      ggSphere: omSphere,
      geometries,
      materials,
      textures,
      canvas,
      patches: OLD_MAIN_CLOVER_DANDELION_PATCHES,
      prefix: 'OldMainLawns',
      regionBounds: { minX: 354, maxX: 398, minZ: -478, maxZ: -342 },
      seed: 20261212,
      maxSeeds: 220,
      registerWindowHelper: false,
    });
  }

  // ------------------------------------------------------------------
  // 5) 9/10公寓银杏大道（直通绿园正南门）专属飘落树叶（随春秋自动切换嫩绿/金黄，1 DrawCall）
  // ------------------------------------------------------------------
  const seasonAutumnUniform = { value: 0.0 };
  const cozyRootForSeason = scene.getObjectByName('Campus_CozyTrees');
  if (cozyRootForSeason && cozyRootForSeason.userData && cozyRootForSeason.userData.season === 'autumn') {
    seasonAutumnUniform.value = 1.0;
  }
  {
    const leafPaletteSpring = [
      new THREE.Color(0x74c64b), // 春日嫩绿叶
      new THREE.Color(0x8ad45a), // 向阳亮青绿
      new THREE.Color(0x62b442), // 清爽树冠绿
      new THREE.Color(0x9ce066), // 新芽浅绿
      new THREE.Color(0xb0e878), // 透光嫩叶尖
    ];
    // 10 株大道树（世界 X = -30.42 / -14.78, Z = -327.4 .. -306.4）+ 大道上空柔和覆盖
    const aveLeaves = [];
    const aveTreeXs = [-30.42, -14.78];
    const aveTreeZs = [-327.4, -323.6, -315.2, -310.8, -306.4];
    for (const tx of aveTreeXs) {
      for (const tz of aveTreeZs) {
        for (let k = 0; k < 10; k++) {
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * 3.8;
          // 轻微向车道内侧偏移，令落叶优雅飘过银杏大道上方
          const inward = tx < -22.6 ? (0.8 + rnd() * 2.4) : -(0.8 + rnd() * 2.4);
          aveLeaves.push({
            x: tx + Math.cos(a) * r + inward,
            y: 0.14,
            z: tz + Math.sin(a) * r,
            pH: 6.4 + rnd() * 2.2,
            speed: 0.165 + rnd() * 0.080, // ~1.2~1.8 m/s 清晰斜落
            phase: rnd(),
            size: 0.135 + rnd() * 0.065,
            swayAmp: 0.14 + rnd() * 0.14,
            swayFreq: 1.9 + rnd() * 1.1,
            spinSpeed: (rnd() > 0.5 ? 1 : -1) * (1.7 + rnd() * 1.6),
            windDrift: 1.55 + rnd() * 0.70,
            col: leafPaletteSpring[Math.floor(rnd() * leafPaletteSpring.length)],
          });
        }
      }
    }
    const lfGeo = createCenteredQuadGeo();
    const arrA = new Float32Array(aveLeaves.length * 4);
    const arrB = new Float32Array(aveLeaves.length * 4);
    for (let i = 0; i < aveLeaves.length; i++) {
      const it = aveLeaves[i];
      arrA[i * 4 + 0] = it.pH;
      arrA[i * 4 + 1] = it.speed;
      arrA[i * 4 + 2] = it.phase;
      arrA[i * 4 + 3] = it.size;
      arrB[i * 4 + 0] = it.swayAmp;
      arrB[i * 4 + 1] = it.swayFreq;
      arrB[i * 4 + 2] = it.spinSpeed;
      arrB[i * 4 + 3] = it.windDrift;
    }
    lfGeo.setAttribute('aPetalA', new THREE.InstancedBufferAttribute(arrA, 4));
    lfGeo.setAttribute('aPetalB', new THREE.InstancedBufferAttribute(arrB, 4));
    const aveSphere = new THREE.Sphere(new THREE.Vector3(-22.6, 4.0, -317.0), 25.0);
    lfGeo.boundingSphere = aveSphere.clone();
    geometries.push(lfGeo);

    const lfMat = createAvenueFallingLeavesMaterial(sharedUniforms, seasonAutumnUniform);
    materials.push(lfMat);

    const lfMesh = new THREE.InstancedMesh(lfGeo, lfMat, aveLeaves.length);
    lfMesh.name = 'GinkgoAve_FallingLeaves';
    lfMesh.castShadow = false;
    lfMesh.receiveShadow = false;
    lfMesh.renderOrder = 3;
    lfMesh.frustumCulled = true;
    lfMesh.boundingSphere = aveSphere.clone();
    lfMesh.userData.dynamic = true;
    lfMesh.userData.noPixelShade = true;
    lfMesh.userData.noBuildingFade = true;
    lfMesh.matrixAutoUpdate = false;

    for (let i = 0; i < aveLeaves.length; i++) {
      const it = aveLeaves[i];
      dummy.makeTranslation(it.x, it.y, it.z);
      lfMesh.setMatrixAt(i, dummy);
      lfMesh.setColorAt(i, it.col);
    }
    lfMesh.instanceMatrix.needsUpdate = true;
    if (lfMesh.instanceColor) lfMesh.instanceColor.needsUpdate = true;
    lfMesh.updateMatrix();
    aveSubGroup.add(lfMesh);
  }

  group.matrixAutoUpdate = false;
  group.updateMatrix();
  scene.add(group);

  const buildMs = typeof performance !== 'undefined' ? +(performance.now() - t0).toFixed(1) : 0;
  _floraState = {
    group,
    ggSubGroup,
    omSubGroup,
    aveSubGroup,
    cozyTreesScene: scene,
    cozyTreesRef: cozyRootForSeason || null,
    sharedUniforms,
    seasonAutumnUniform,
    geometries,
    materials,
    textures,
    cloverDandelions,
    oldMainCloverDandelions,
    stats: {
      grassBlades: grassItems.length,
      flowerSprites: flowerItems.length,
      flowerClusters: flowerCenters.length,
      oldMainGrassBlades: omGrassCount,
      oldMainFlowerSprites: omFlowerCount,
      oldMainDandelionPuffs: oldMainCloverDandelions?.stats?.dandelionPuffs || 0,
      oldMainDandelionYellows: oldMainCloverDandelions?.stats?.dandelionYellows || 0,
      petalCount: petalItems.length,
      aveFallingLeaves: 100,
      blossomTrees: grid.blossomTrees ? grid.blossomTrees.length : 0,
      removedHedges,
      ...(cloverDandelions ? cloverDandelions.stats : {}),
      buildMs,
    },
  };
  return _floraState.stats;
}

export function updateGreenGardenPikminFlora(elapsed, camera, scene, playerPos = null, dt = 0.016) {
  if (_photoSpotsHandle) {
    _photoSpotsHandle.update(elapsed, camera, scene, playerPos, dt);
    return;
  }
  if (!_floraState) return;
  const u = _floraState.sharedUniforms;
  u.uTime.value = elapsed;
  if (camera) u.uCamPos.value.copy(camera.position);
  if (_floraState.seasonAutumnUniform && scene) {
    if (_floraState.cozyTreesScene !== scene || !_floraState.cozyTreesRef || !_floraState.cozyTreesRef.parent) {
      _floraState.cozyTreesScene = scene;
      _floraState.cozyTreesRef = scene.getObjectByName('Campus_CozyTrees') || null;
    }
    const cozy = _floraState.cozyTreesRef;
    _floraState.seasonAutumnUniform.value = (cozy && cozy.userData && cozy.userData.season === 'autumn') ? 1.0 : 0.0;
  }
  // 分区距离休眠：离开绿园 / 老主楼 / 银杏大道时直接整组隐藏，彻底消除跨校区 158k 三角无效提交
  const refP = playerPos || (camera ? camera.position : null);
  let ggVis = true, omVis = true, aveVis = true;
  if (refP) {
    const ggDx = refP.x - (-24.0), ggDz = refP.z - (-411.0);
    ggVis = (ggDx * ggDx + ggDz * ggDz) <= 170 * 170;
    const omDx = refP.x - 375.5, omDz = refP.z - (-410.5);
    omVis = (omDx * omDx + omDz * omDz) <= 135 * 135;
    const avDx = refP.x - (-22.6), avDz = refP.z - (-317.0);
    aveVis = (avDx * avDx + avDz * avDz) <= 95 * 95;
  }
  if (_floraState.ggSubGroup && _floraState.ggSubGroup.visible !== ggVis) _floraState.ggSubGroup.visible = ggVis;
  if (_floraState.omSubGroup && _floraState.omSubGroup.visible !== omVis) _floraState.omSubGroup.visible = omVis;
  if (_floraState.aveSubGroup && _floraState.aveSubGroup.visible !== aveVis) _floraState.aveSubGroup.visible = aveVis;
  const fog = scene && scene.fog;
  if (fog && fog.isFog) {
    u.uUseFog.value = 1.0;
    u.uFogColor.value.copy(fog.color);
    u.uFogNear.value = fog.near;
    u.uFogFar.value = fog.far;
  } else {
    u.uUseFog.value = 0.0;
  }
  if (ggVis && _floraState.cloverDandelions) {
    _floraState.cloverDandelions.update(elapsed, camera, playerPos, dt);
  }
  if (omVis && _floraState.oldMainCloverDandelions) {
    _floraState.oldMainCloverDandelions.update(elapsed, camera, playerPos, dt);
  }
}

export function getGreenGardenPikminFloraStats() {
  if (_photoSpotsHandle) return { ..._photoSpotsHandle.stats };
  return _floraState ? { ..._floraState.stats } : null;
}

export {
  createSingleQuadGeo,
  createSingleQuadGeo as createBladeGeo,
  createSingleQuadGeo as createFlowerQuadGeo,
  createCenteredQuadGeo,
  createPikminFlowerAtlasTexture,
  createPikminFlowerAtlasTexture as createFlowerAtlasTexture,
  createPikminGrassMaterial,
  createPikminGrassMaterial as createGrassBladeMaterial,
  createPikminFlowerMaterial,
  createPikminFlowerMaterial as createFlowerSpriteMaterial,
  createPikminPetalRainMaterial,
  createPikminPetalRainMaterial as createFallingPetalMaterial,
  createAvenueFallingLeavesMaterial,
  mulberry32,
  valueNoise2D,
  pointInPolyXZ,
  distToPolyEdgeXZ,
  isHiddenInHierarchy,
  hasAncestorMatching,
};
