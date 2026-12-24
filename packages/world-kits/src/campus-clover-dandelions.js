import * as THREE from '../../../vendor/three/build/three.module.js';
import { PIXEL_SHADING_UNIFORMS } from '../../art-engine/src/pixel-shading.js';

/**
 * 绿园专属 · 四叶草与可吹散蒲公英草甸模块
 *
 * - 零修改 `zones/green-garden.js`：启动时在合批前精准定位并移除指定的 2 处灌木片植
 *   （`GreenGarden_Hedge_PlanMass_6` 与 `GreenGarden_Hedge_PlanMass_8`），原位替换为：
 *   1) 立体 3D 四叶草丛（1 DrawCall，叶心带经典淡绿 V 形纹，角色穿行自动拨草微晃）；
 *   2) 白色绒球蒲公英 + 零星金黄初开蒲公英（1 DrawCall 茎萼 + 1 DrawCall 柔白绒球）；
 *   3) 可吹散飘飞的伞状蒲公英种子池（1 DrawCall，无飘飞种子时自动 hidden=0 DrawCall）：
 *      · 玩家走过/跑过/骑车经过即“噗”地吹散成漫天降落伞绒毛，并带动花茎弹性回弹；
 *      · 鼠标点击/轻触蒲公英或草甸即刮起一阵微风，连锁吹散附近蒲公英；
 *      · 吹散后留下可爱的绿色光头花托，18~24 秒后弹性重新长出新绒球。
 */

// 待替换灌木在绿园中的精确多边形轮廓（含 2 片四叶草+蒲公英，及西区 4 片纯四叶草丛；叠加 placeZone offset (0, -56) 转为世界坐标）
const GG_OFFSET_Z = -56.0;
const toWorldPoly = (pts) => pts.map(([x, z]) => [x, z + GG_OFFSET_Z]);

/**
 * 生成自然有机圆润花团轮廓（16 顶点柔和花瓣/肾形微起伏，避免生硬正圆）
 */
export function makeOrganicClumpPoly(cx, cz, rx, rz, angleRad = 0, seed = 1) {
  const pts = [];
  const ca = Math.cos(angleRad);
  const sa = Math.sin(angleRad);
  const p1 = seed * 1.73;
  const p2 = seed * 2.91;
  const N = 16;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const mod = 1.0 + 0.13 * Math.sin(2 * t + p1) + 0.08 * Math.cos(3 * t + p2);
    const lx = Math.cos(t) * rx * mod;
    const lz = Math.sin(t) * rz * mod;
    pts.push([
      +(cx + lx * ca - lz * sa).toFixed(2),
      +(cz + lx * sa + lz * ca).toFixed(2),
    ]);
  }
  return pts;
}

export const REPLACED_HEDGE_NAMES = new Set([
  'GreenGarden_Hedge_PlanMass_0',
  'GreenGarden_Hedge_PlanMass_1',
  'GreenGarden_Hedge_PlanMass_2',
  'GreenGarden_Hedge_PlanMass_3',
  'GreenGarden_Hedge_PlanMass_4',
  'GreenGarden_Hedge_PlanMass_5',
  'GreenGarden_Hedge_PlanMass_6',
  'GreenGarden_Hedge_PlanMass_7',
  'GreenGarden_Hedge_PlanMass_8',
]);

const PATCH_POLYS_WORLD = [
  // ① 西区北缘（西门大广场北侧、思源楼西旁）→ 纯四叶草丛
  {
    id: 'plan_mass_0',
    hedgeName: 'GreenGarden_Hedge_PlanMass_0',
    cloverCount: 155,
    puffCount: 0,
    yellowCount: 0,
    poly: toWorldPoly([
      [-117.06,-384.14],[-116.91,-384.58],[-116.34,-384.95],[-115.43,-385.19],[-114.43,-385.28],
      [-113.50,-385.29],[-112.55,-385.29],[-111.46,-385.24],[-110.38,-385.03],[-109.67,-384.63],
      [-109.65,-384.14],[-110.22,-383.72],[-111.02,-383.43],[-111.79,-383.21],[-112.56,-383.00],
      [-113.50,-382.83],[-114.59,-382.81],[-115.62,-382.98],[-116.39,-383.31],[-116.87,-383.70],
    ]),
  },
  // ①B 2026-12-12 西南口袋广场南侧孤立椭圆灌木（PlanMass_1）→ 四叶草 + 可吹散蒲公英（与全园替换灌木统一）
  {
    id: 'plan_mass_1',
    hedgeName: 'GreenGarden_Hedge_PlanMass_1',
    cloverCount: 165,
    puffCount: 10,
    yellowCount: 4,
    poly: toWorldPoly([
      [-77.36,-314.40],[-76.73,-314.51],[-75.96,-314.36],[-75.13,-314.11],[-74.17,-313.70],
      [-73.05,-312.98],[-71.98,-311.90],[-71.33,-310.74],[-71.28,-309.86],[-71.62,-309.37],
      [-72.03,-309.07],[-72.40,-308.75],[-72.91,-308.48],[-73.75,-308.56],[-74.84,-309.15],
      [-75.90,-310.12],[-76.74,-311.20],[-77.31,-312.23],[-77.65,-313.17],[-77.69,-313.93],
    ]),
  },
  // ② 西门大广场东南角树丛旁 → 纯四叶草丛
  {
    id: 'plan_mass_2',
    hedgeName: 'GreenGarden_Hedge_PlanMass_2',
    cloverCount: 195,
    puffCount: 0,
    yellowCount: 0,
    poly: toWorldPoly([
      [-80.21,-351.02],[-80.79,-351.20],[-80.94,-351.85],[-80.45,-352.90],[-79.50,-354.01],
      [-78.46,-354.89],[-77.55,-355.52],[-76.71,-356.09],[-75.82,-356.65],[-74.94,-357.00],
      [-74.31,-356.93],[-74.09,-356.41],[-74.25,-355.61],[-74.68,-354.67],[-75.35,-353.66],
      [-76.24,-352.67],[-77.24,-351.88],[-78.15,-351.41],[-78.88,-351.22],[-79.53,-351.10],
    ]),
  },
  // ③ 思源楼东南树下环抱片区 → 纯四叶草丛（自动避让中央树干）
  {
    id: 'plan_mass_3',
    hedgeName: 'GreenGarden_Hedge_PlanMass_3',
    cloverCount: 165,
    puffCount: 0,
    yellowCount: 0,
    poly: toWorldPoly([
      [-76.07,-380.96],[-76.18,-381.50],[-76.14,-382.11],[-76.02,-382.78],[-75.74,-383.61],
      [-75.12,-384.56],[-74.21,-385.38],[-73.28,-385.79],[-72.58,-385.75],[-72.15,-385.49],
      [-71.79,-385.24],[-71.42,-384.97],[-71.16,-384.51],[-71.26,-383.75],[-71.78,-382.84],
      [-72.57,-382.00],[-73.43,-381.34],[-74.28,-380.87],[-75.07,-380.60],[-75.70,-380.62],
    ]),
  },
  // ④ 西南 S 形小路岔口树丛旁 → 纯四叶草丛
  {
    id: 'plan_mass_4',
    hedgeName: 'GreenGarden_Hedge_PlanMass_4',
    cloverCount: 135,
    puffCount: 0,
    yellowCount: 0,
    poly: toWorldPoly([
      [-94.02,-313.14],[-94.42,-313.00],[-94.85,-313.17],[-95.21,-313.78],[-95.41,-314.69],
      [-95.43,-315.68],[-95.32,-316.61],[-95.12,-317.43],[-94.81,-318.07],[-94.43,-318.40],
      [-94.02,-318.39],[-93.65,-318.17],[-93.30,-317.86],[-92.94,-317.42],[-92.60,-316.69],
      [-92.45,-315.68],[-92.57,-314.64],[-92.91,-313.90],[-93.31,-313.54],[-93.68,-313.34],
    ]),
  },
  // ⑤ 中轴东北草坪西侧（雪松北、红砖大道东旁，自动避让树干）→ 以四叶草为主 + 疏朗点缀可吹散蒲公英
  {
    id: 'plan_mass_5',
    hedgeName: 'GreenGarden_Hedge_PlanMass_5',
    cloverCount: 205,
    puffCount: 5,
    yellowCount: 2,
    poly: toWorldPoly([
      [-16.32,-374.87],[-16.18,-375.75],[-15.74,-376.69],[-15.29,-377.52],[-14.85,-378.35],
      [-14.23,-379.32],[-13.30,-380.33],[-12.22,-381.10],[-11.26,-381.45],[-10.54,-381.42],
      [-10.07,-381.12],[-9.86,-380.59],[-9.98,-379.81],[-10.46,-378.87],[-11.19,-377.93],
      [-11.98,-377.08],[-12.83,-376.24],[-13.83,-375.37],[-14.94,-374.65],[-15.89,-374.44],
    ]),
  },
  // ⑥ 中轴西侧前片 → 以四叶草为主 + 疏朗点缀可吹散蒲公英
  {
    id: 'plan_mass_6',
    hedgeName: 'GreenGarden_Hedge_PlanMass_6',
    cloverCount: 205,
    puffCount: 4,
    yellowCount: 2,
    poly: toWorldPoly([
      [-48.70,-329.11],[-48.99,-328.64],[-49.60,-328.21],[-50.53,-327.88],[-51.73,-327.70],
      [-52.98,-327.72],[-54.09,-327.86],[-55.10,-328.04],[-56.15,-328.27],[-57.16,-328.62],
      [-57.72,-329.11],[-57.49,-329.65],[-56.51,-330.06],[-55.23,-330.25],[-54.05,-330.33],
      [-52.98,-330.39],[-51.82,-330.43],[-50.54,-330.35],[-49.44,-330.06],[-48.80,-329.61],
    ]),
  },
  // ⑦ 中轴东北草坪东侧（海棠树与弯路旁）→ 以四叶草为主 + 疏朗点缀可吹散蒲公英
  {
    id: 'plan_mass_7',
    hedgeName: 'GreenGarden_Hedge_PlanMass_7',
    cloverCount: 205,
    puffCount: 5,
    yellowCount: 2,
    poly: toWorldPoly([
      [6.24,-376.51],[6.98,-376.44],[7.81,-376.10],[8.61,-375.68],[9.40,-375.19],
      [10.24,-374.54],[11.03,-373.72],[11.62,-372.84],[11.99,-372.01],[12.15,-371.28],
      [12.06,-370.69],[11.63,-370.40],[10.84,-370.57],[9.90,-371.16],[9.05,-371.93],
      [8.34,-372.65],[7.63,-373.36],[6.84,-374.21],[6.15,-375.21],[5.91,-376.07],
    ]),
  },
  // ⑧ 中轴西侧后片（海棠树旁）→ 以四叶草为主 + 疏朗点缀可吹散蒲公英
  {
    id: 'plan_mass_8',
    hedgeName: 'GreenGarden_Hedge_PlanMass_8',
    cloverCount: 220,
    puffCount: 5,
    yellowCount: 2,
    poly: toWorldPoly([
      [-35.26,-332.45],[-34.56,-332.59],[-33.89,-332.04],[-33.49,-330.88],[-33.43,-329.54],
      [-33.55,-328.38],[-33.69,-327.39],[-33.82,-326.35],[-34.08,-325.24],[-34.59,-324.37],
      [-35.26,-324.08],[-35.93,-324.42],[-36.47,-325.17],[-36.87,-326.11],[-37.15,-327.20],
      [-37.22,-328.38],[-37.07,-329.52],[-36.74,-330.46],[-36.32,-331.21],[-35.85,-331.89],
    ]),
  },

  // ---- 分团散落于全绿园多处大树荫下的四叶草自然小团（以四叶草为主，零星轻点蒲公英）----
  // 1) 西南草坪原两组周边树下伴生小团（自然散开成组团）
  { id: 'sw_g6_sat_nw',  cloverCount: 70, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-56.4, -381.2, 2.0, 1.4,  0.35, 11) },
  { id: 'sw_g6_sat_ne',  cloverCount: 54, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly(-49.8, -381.8, 1.6, 1.2, -0.42, 12) },
  { id: 'sw_g8_sat_se',  cloverCount: 66, puffCount: 1, yellowCount: 1, poly: makeOrganicClumpPoly(-28.4, -386.6, 1.9, 1.4,  0.58, 13) },
  { id: 'sw_g8_sat_nw',  cloverCount: 52, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly(-32.2, -380.6, 1.7, 1.2, -0.25, 14) },

  // 2) 正南门廊东西双侧广玉兰/法桐/海棠树荫团
  { id: 'sg_west_main',  cloverCount: 88, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-35.6, -369.0, 2.4, 1.7,  0.22, 21) },
  { id: 'sg_west_sat',   cloverCount: 54, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly(-30.2, -369.6, 1.7, 1.3, -0.60, 22) },
  { id: 'sg_east_main',  cloverCount: 80, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-15.6, -368.0, 2.2, 1.6, -0.30, 23) },
  { id: 'sg_east_sat',   cloverCount: 52, puffCount: 0, yellowCount: 1, poly: makeOrganicClumpPoly( -8.0, -367.6, 1.6, 1.2,  0.48, 24) },

  // 3) 中央雪松东南国槐/广玉兰与银杏树下团
  { id: 'cedar_se_main', cloverCount: 86, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( -9.4, -395.0, 2.4, 1.7,  0.40, 31) },
  { id: 'cedar_se_sat',  cloverCount: 54, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly( -4.8, -399.8, 1.7, 1.3, -0.52, 32) },
  { id: 'cedar_ginkgo',  cloverCount: 68, puffCount: 1, yellowCount: 1, poly: makeOrganicClumpPoly( -1.6, -376.2, 2.0, 1.4,  0.15, 33) },

  // 4) 中央雪松西北老国槐、广玉兰及北草坪元宝枫树下团
  { id: 'nw_gianthuai',  cloverCount: 86, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-49.2, -405.6, 2.4, 1.7, -0.28, 41) },
  { id: 'nw_mag_main',   cloverCount: 82, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-36.0, -420.6, 2.3, 1.6,  0.50, 42) },
  { id: 'nw_mag_sat',    cloverCount: 52, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly(-41.4, -417.6, 1.7, 1.3, -0.35, 43) },
  { id: 'nw_solo_maple', cloverCount: 70, puffCount: 1, yellowCount: 1, poly: makeOrganicClumpPoly(-35.0, -435.6, 2.1, 1.5,  0.18, 44) },

  // 5) 西岸临湖银杏海棠与东北花海棠树荫团
  { id: 'wlake_main',    cloverCount: 72, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( 20.6, -400.8, 2.0, 1.5,  0.32, 51) },
  { id: 'wlake_sat',     cloverCount: 50, puffCount: 0, yellowCount: 1, poly: makeOrganicClumpPoly( 23.8, -395.2, 1.6, 1.2, -0.45, 52) },
  { id: 'ne_haitang',    cloverCount: 66, puffCount: 1, yellowCount: 1, poly: makeOrganicClumpPoly( 14.2, -434.2, 2.0, 1.4,  0.62, 53) },

  // 6) 西林元宝枫与东岸临湖树荫团
  { id: 'west_maple',    cloverCount: 72, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-63.8, -401.2, 2.2, 1.5, -0.22, 61) },
  { id: 'elake_south',   cloverCount: 66, puffCount: 1, yellowCount: 1, poly: makeOrganicClumpPoly( 80.4, -409.5, 2.0, 1.4,  0.42, 62) },
  { id: 'elake_north',   cloverCount: 64, puffCount: 1, yellowCount: 0, poly: makeOrganicClumpPoly( 78.2, -427.0, 2.0, 1.4, -0.38, 63) },

  // 7) 2026-12-12 南北林带疏林透景后：保留主景大乔树荫下新增四叶草 + 可吹散蒲公英小团（林缘阳光草坪的前景点缀）
  { id: 'nbelt_ngate_w', cloverCount: 66, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-35.7, -456.7, 2.1, 1.5,  0.26, 71) },
  { id: 'nbelt_west',    cloverCount: 62, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-61.2, -467.2, 2.0, 1.4, -0.34, 72) },
  { id: 'nbelt_glade_e', cloverCount: 60, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( 12.3, -455.2, 1.9, 1.4,  0.48, 73) },
  { id: 'nbelt_east',    cloverCount: 64, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( 79.8, -461.2, 2.0, 1.4, -0.20, 74) },
  { id: 'sbelt_sw_west', cloverCount: 66, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-109.2, -363.3, 2.1, 1.5,  0.30, 75) },
  { id: 'sbelt_sw_mid',  cloverCount: 62, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-58.2, -361.8, 2.0, 1.4, -0.44, 76) },
  { id: 'sbelt_sgate_w', cloverCount: 58, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-37.0, -353.8, 1.8, 1.3,  0.12, 77) },
  { id: 'sbelt_sgate_e', cloverCount: 60, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( 11.8, -352.3, 1.9, 1.3, -0.28, 78) },
  { id: 'sbelt_bridge',  cloverCount: 62, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly( 28.8, -361.8, 2.0, 1.4,  0.40, 79) },
  { id: 'sbelt_far_w',   cloverCount: 60, puffCount: 2, yellowCount: 1, poly: makeOrganicClumpPoly(-133.7, -361.3, 1.9, 1.4, -0.16, 80) },
];

// 老主楼东立面南北两侧草坪（北京二号北坪 / 北京一号南坪）疏朗自然四叶草与可吹散蒲公英小团（世界坐标，World Z = Local Z - 56）
export const OLD_MAIN_CLOVER_DANDELION_PATCHES = [
  // 北侧草坪（World X∈[356.2,394.0], Z∈[-475.5,-428.0]，北京二号圆心 (381.5,-454.0)）
  { id: 'om_n_dand_1', cloverCount: 56, puffCount: 6, yellowCount: 3, poly: makeOrganicClumpPoly(374.2, -457.2, 2.1, 1.5,  0.30, 101) },
  { id: 'om_n_dand_2', cloverCount: 50, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(375.6, -446.6, 2.0, 1.4, -0.40, 102) },
  { id: 'om_n_dand_3', cloverCount: 48, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(384.6, -463.2, 1.9, 1.4,  0.52, 103) },
  { id: 'om_n_dand_4', cloverCount: 54, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(386.6, -438.4, 2.1, 1.5, -0.26, 104) },
  { id: 'om_n_dand_5', cloverCount: 52, puffCount: 5, yellowCount: 3, poly: makeOrganicClumpPoly(367.8, -463.2, 2.2, 1.5,  0.18, 105) },
  // 南侧草坪（World X∈[356.2,394.0], Z∈[-392.0,-345.2]，北京一号圆心 (381.5,-366.0)）
  { id: 'om_s_dand_1', cloverCount: 56, puffCount: 6, yellowCount: 3, poly: makeOrganicClumpPoly(374.4, -372.8, 2.1, 1.5, -0.32, 111) },
  { id: 'om_s_dand_2', cloverCount: 50, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(372.4, -361.4, 2.0, 1.4,  0.38, 112) },
  { id: 'om_s_dand_3', cloverCount: 48, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(384.8, -356.6, 1.9, 1.4, -0.48, 113) },
  { id: 'om_s_dand_4', cloverCount: 54, puffCount: 5, yellowCount: 2, poly: makeOrganicClumpPoly(386.6, -381.6, 2.1, 1.5,  0.24, 114) },
  { id: 'om_s_dand_5', cloverCount: 52, puffCount: 5, yellowCount: 3, poly: makeOrganicClumpPoly(367.8, -356.4, 2.2, 1.5, -0.20, 115) },
];

const OLD_MAIN_PATCH_AABBS = OLD_MAIN_CLOVER_DANDELION_PATCHES.map((p) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of p.poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
});

export function isInsideOldMainCloverPatch(wx, wz) {
  for (let i = 0; i < OLD_MAIN_CLOVER_DANDELION_PATCHES.length; i++) {
    const b = OLD_MAIN_PATCH_AABBS[i];
    if (wx < b.minX || wx > b.maxX || wz < b.minZ || wz > b.maxZ) continue;
    if (pointInPolyXZ(wx, wz, OLD_MAIN_CLOVER_DANDELION_PATCHES[i].poly)) return true;
  }
  return false;
}

const PATCH_AABBS_WORLD = PATCH_POLYS_WORLD.map((p) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of p.poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
    const abx = bx - ax, abz = bz - az;
    const len2 = abx * abx + abz * abz || 1e-9;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / len2));
    const dx = px - (ax + abx * t);
    const dz = pz - (az + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function polyBounds(poly) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * 供草签层调用：在四叶草蒲公英片区内留出纯净草甸（避免竖草签扎穿四叶草叶盘）
 */
export function isInsideCloverDandelionPatch(wx, wz) {
  for (let i = 0; i < PATCH_POLYS_WORLD.length; i++) {
    const b = PATCH_AABBS_WORLD[i];
    if (wx < b.minX || wx > b.maxX || wz < b.minZ || wz > b.maxZ) continue;
    const p = PATCH_POLYS_WORLD[i].poly;
    if (pointInPolyXZ(wx, wz, p)) return true;
  }
  return false;
}

/**
 * 在光栅化与静态合批前移除那两块目标修剪灌木网格（零改 green-garden.js）
 */
export function removeTargetHedgeMasses(greenZone) {
  if (!greenZone) return 0;
  const toRemove = [];
  greenZone.traverse((obj) => {
    if (obj && obj.name && REPLACED_HEDGE_NAMES.has(obj.name)) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.visible = false;
    if (obj.parent) obj.parent.remove(obj);
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      try { obj.geometry.dispose(); } catch {}
    }
  }
  return toRemove.length;
}

/**
 * 共享单例 128×128 极简吉卜力水彩心形四叶草单瓣贴图（全局复用 1 张 64KB 显存，丝滑圆润心形轮廓 + 干净双色水彩晕染）
 */
let _sharedCloverLeafTex = null;
function getSharedCloverLeafTexture() {
  if (_sharedCloverLeafTex) return _sharedCloverLeafTex;
  if (typeof document === 'undefined') return null;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // 1) 圆润饱满心形单叶轮廓（贝塞尔丝滑边缘，近看 0 折角！）
  const traceHeart = () => {
    ctx.beginPath();
    ctx.moveTo(64, 122);
    ctx.bezierCurveTo(36, 102, 8, 72, 12, 42);
    ctx.bezierCurveTo(16, 14, 52, 10, 64, 34);
    ctx.bezierCurveTo(76, 10, 112, 14, 116, 42);
    ctx.bezierCurveTo(120, 72, 92, 102, 64, 122);
    ctx.closePath();
  };

  // 2) 极简柔和吉卜力水彩渐变（去掉偏暗重底色，整体清柔透气、与浅绿小草和草坪温和融为一体）
  ctx.save();
  traceHeart();
  const grad = ctx.createLinearGradient(64, 122, 64, 16);
  grad.addColorStop(0.00, '#6db958');
  grad.addColorStop(0.48, '#7ec962');
  grad.addColorStop(1.00, '#8fd46c');
  ctx.fillStyle = grad;
  ctx.fill();

  // 3) 一笔极轻柔的向阳水彩淡光晕（柔和通透，零杂乱重色）
  ctx.clip();
  const blush = ctx.createRadialGradient(44, 46, 4, 48, 50, 44);
  blush.addColorStop(0.0, 'rgba(184, 234, 130, 0.22)');
  blush.addColorStop(1.0, 'rgba(184, 234, 130, 0.0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _sharedCloverLeafTex = tex;
  return tex;
}

/**
 * 极轻量 12 三角面立体 3D 水彩四叶草几何体（较 66 面旧版减面 5.5×，配合 128×128 丝滑水彩心叶贴图，极速满帧且轮廓极度圆润！）
 * - 十字轻细嫩绿叶柄（4 面）+ 4 片独立仰角微拱心形叶面片（8 面）= 总计仅 12 面
 */
function create3DFourLeafCloverGeometry() {
  const pos = [];
  const col = [];
  const luv = [];
  const pushTri = (a, b, c, ca, cb, cc, ua, ub, uc) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    luv.push(ua[0], ua[1], ua[2], ub[0], ub[1], ub[2], uc[0], uc[1], uc[2]);
  };

  const srgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

  // 1) 轻盈微倾十字嫩绿叶柄（仅 4 三角面，360° 视角均可见，柔和浅草绿自然融入草坪）
  const stemBot = srgb(0x62af52);
  const stemTop = srgb(0x76c25e);
  const hS = 0.64;
  const rB = 0.022, rT = 0.015, topX = 0.055;
  const uvStem = [0.0, 0.0, 0.0];
  for (let p = 0; p < 2; p++) {
    const a = p * Math.PI * 0.5 + 0.35;
    const dx = Math.cos(a), dz = Math.sin(a);
    const b0 = [-dx * rB, 0, -dz * rB];
    const b1 = [ dx * rB, 0,  dz * rB];
    const t0 = [topX - dx * rT, hS, -dz * rT];
    const t1 = [topX + dx * rT, hS,  dz * rT];
    pushTri(b0, b1, t1, stemBot, stemBot, stemTop, uvStem, uvStem, uvStem);
    pushTri(b0, t1, t0, stemBot, stemTop, stemTop, uvStem, uvStem, uvStem);
  }

  // 2) 4 片立体错落仰角心形叶面片（每瓣 2 三角面 = 8 面，丝滑水彩心形由贴图精确呈现）
  const cWhite = [1.0, 1.0, 1.0];
  const leafScales = [1.05, 0.96, 1.01, 0.92];
  const leafAngOff = [0.04, -0.05, 0.03, -0.03];
  const leafLift   = [0.048, -0.015, 0.024, -0.034];
  const leafPitch  = [0.22, 0.06, 0.15, -0.03];
  const leafRoll   = [0.06, -0.05, 0.05, -0.06];

  for (let li = 0; li < 4; li++) {
    const ang = (li / 4) * Math.PI * 2 + 0.35 + leafAngOff[li];
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rx = -sa, rz = ca;
    const ls = leafScales[li];
    const liftY = hS + leafLift[li];
    const pitch = leafPitch[li];
    const roll = leafRoll[li];

    const pt = (fwd, side, dy) => [
      topX + (ca * fwd + rx * side) * ls,
      liftY + (dy + fwd * pitch + side * roll) * ls,
      (sa * fwd + rz * side) * ls,
    ];

    const hw = 0.36;
    const fl = 0.62;
    const pBL = pt(0.00, -hw, 0.02);
    const pBR = pt(0.00,  hw, 0.02);
    const pTL = pt(fl,   -hw, 0.05);
    const pTR = pt(fl,    hw, 0.05);

    const uBL = [0.0, 0.0, 1.0];
    const uBR = [1.0, 0.0, 1.0];
    const uTL = [0.0, 1.0, 1.0];
    const uTR = [1.0, 1.0, 1.0];

    pushTri(pBL, pTL, pTR, cWhite, cWhite, cWhite, uBL, uTL, uTR);
    pushTri(pBL, pTR, pBR, cWhite, cWhite, cWhite, uBL, uTR, uBR);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(luv, 3));
  return geo;
}

/**
 * 构建蒲公英花茎 + 底部小托萼 + 吹散后保留的可爱浅褐光头花托（同步柔和草绿 + 平滑法线）
 */
function createDandelionStemGeometry() {
  const pos = [];
  const col = [];
  const pushTri = (a, b, c, ca, cb, cc) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };

  const srgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const cStemB = srgb(0x62ac50);
  const cStemT = srgb(0x84c864);
  const cCup   = srgb(0x6cb456);
  const cCore  = srgb(0xdfd6ad);

  // 1) 纤细挺拔花茎（y ∈ [0, 0.96]，按现实植物比例与雏菊/四叶草/草叶统一校准）
  const rB = 0.016, rT = 0.011, hS = 0.96;
  for (let s = 0; s < 4; s++) {
    const a0 = (s / 4) * Math.PI * 2;
    const a1 = ((s + 1) / 4) * Math.PI * 2;
    const b0 = [Math.cos(a0) * rB, 0, Math.sin(a0) * rB];
    const b1 = [Math.cos(a1) * rB, 0, Math.sin(a1) * rB];
    const t0 = [Math.cos(a0) * rT, hS, Math.sin(a0) * rT];
    const t1 = [Math.cos(a1) * rT, hS, Math.sin(a1) * rT];
    pushTri(b0, b1, t1, cStemB, cStemB, cStemT);
    pushTri(b0, t1, t0, cStemB, cStemT, cStemT);
  }

  // 2) 顶端小绿花萼 + 浅米圆顶花托（吹散绒球后留在枝头，等待重生）
  const rCup = 0.036, yCup = 0.942, yTop = 1.008;
  const topPt = [0, yTop, 0];
  for (let s = 0; s < 5; s++) {
    const a0 = (s / 5) * Math.PI * 2;
    const a1 = ((s + 1) / 5) * Math.PI * 2;
    const p0 = [Math.cos(a0) * rCup, yCup + 0.03, Math.sin(a0) * rCup];
    const p1 = [Math.cos(a1) * rCup, yCup + 0.03, Math.sin(a1) * rCup];
    const low = [0, yCup - 0.03, 0];
    pushTri(low, p1, p0, cCup, cCup, cCup);
    pushTri(p0, p1, topPt, cCup, cCup, cCore);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 程序化绘制 256×256 水彩毛茸茸蒲公英绒球贴图（白绒球 + 金黄初开蒲公英左右 2 格 = 512×256）
 */
function createDandelionHeadAtlasTexture() {
  if (typeof document === 'undefined') return null;
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // 左格 (0..256): 毛茸茸雪白蒲公英绒球（中心微暖奶白 + 26 束放射丝绒 + 蓬松云朵外沿）
  {
    const cx = 128, cy = 128;
    // 1) 最外层极轻柔的雪白羽毛晕
    const halo = ctx.createRadialGradient(cx - 10, cy - 12, 16, cx, cy, 112);
    halo.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
    halo.addColorStop(0.55, 'rgba(248, 252, 255, 0.94)');
    halo.addColorStop(0.80, 'rgba(235, 245, 250, 0.62)');
    halo.addColorStop(1.0, 'rgba(235, 245, 250, 0.0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fill();

    // 2) 外圈蓬松毛茸茸锯齿小绒团（营造棉球轮廓）
    const puffs = 24;
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2;
      const rad = 76 + (i % 3) * 8;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      const pr = 22 + (i % 2) * 5;
      // 左下微冷影、右上纯白暖阳立体球面光影
      const lit = Math.cos(a + 0.85) * 0.5 + 0.5;
      ctx.fillStyle = lit > 0.42 ? 'rgba(255,255,255,0.88)' : 'rgba(222,234,242,0.82)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) 细腻放射白色细绒丝（皮克敏同款微缩蒲公英质感）
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2 + 0.07;
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * 102, Math.sin(a) * 102);
      ctx.stroke();
      // 绒丝顶小伞点
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 100, Math.sin(a) * 100, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4) 中心温暖淡奶黄小花心（透过白绒隐约可见）
    const core = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 34);
    core.addColorStop(0.0, 'rgba(232, 218, 178, 0.78)');
    core.addColorStop(0.65, 'rgba(252, 250, 240, 0.55)');
    core.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    // 5) 右上纯白高光棉团
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(cx - 24, cy - 26, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // 右格 (256..512): 阳光金黄初开蒲公英花盘（点缀在白绒球旁）
  {
    const cx = 384, cy = 128;
    const drawLayer = (n, len, wid, col) => {
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * Math.PI * 2 + 0.14);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(len * 0.56, 0, len * 0.56, wid, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    };
    drawLayer(18, 96, 12.5, '#e8a818');
    drawLayer(16, 86, 11.0, '#ffd835');
    drawLayer(12, 58, 9.5,  '#ffea70');
    ctx.fillStyle = '#f29a10';
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 程序化绘制 128×128 蒲公英小降落伞种子贴图（雪白冠毛小伞 + 纤丝 + 暖褐小籽）
 */
function createDandelionSeedTexture() {
  if (typeof document === 'undefined') return null;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const cx = 64;
  // 1) 顶部轻盈张开的羽毛冠毛小伞（清晰扇形放射白丝 + 极轻微柔光，告别实心棒棒糖感）
  const glow = ctx.createRadialGradient(cx, 32, 2, cx, 32, 30);
  glow.addColorStop(0.0, 'rgba(255,255,255,0.52)');
  glow.addColorStop(0.65, 'rgba(248,252,255,0.22)');
  glow.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, 32, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.8;
  for (let i = -4; i <= 4; i++) {
    const a = -Math.PI * 0.5 + i * 0.28;
    const len = 36 - Math.abs(i) * 2.0;
    const ex = cx + Math.cos(a) * len;
    const ey = 54 + Math.sin(a) * len * 0.92;
    ctx.beginPath();
    ctx.moveTo(cx, 54);
    ctx.quadraticCurveTo(cx + Math.cos(a) * len * 0.52, 54 + Math.sin(a) * len * 0.68, ex, ey);
    ctx.stroke();
    // 冠毛末梢极细小白绒点
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) 中央极细垂直白丝
  ctx.strokeStyle = 'rgba(255,255,255,0.86)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, 54);
  ctx.lineTo(cx, 96);
  ctx.stroke();

  // 3) 底部水滴形暖褐小种子
  ctx.fillStyle = '#9c7b52';
  ctx.beginPath();
  ctx.ellipse(cx, 102, 4.8, 9.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8be92';
  ctx.beginPath();
  ctx.ellipse(cx - 1.3, 99, 1.9, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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

function createCloverMaterial(sharedUniforms, playerUniform) {
  const leafTex = getSharedCloverLeafTexture();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uLeafMap: { value: leafTex },
      uCamPos: sharedUniforms.uCamPos,
      uPlayerPos: playerUniform,
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uSnowAmount: PIXEL_SHADING_UNIFORMS.uSnowAmount,
      uPxPass: PIXEL_SHADING_UNIFORMS.uPxPass,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
      uPxShadowVals: PIXEL_SHADING_UNIFORMS.uPxShadowVals,
      uPxCalm: PIXEL_SHADING_UNIFORMS.uPxCalm,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aCloverMeta; // x: phase, y: shadeDay, z: shadeSun, w: snowHide
      attribute vec3 aLeafUv;     // x: u, y: v, z: isLeaf(0=stem, 1=leaf)
      varying vec3 vColor;
      varying vec3 vLeafUv;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vSnowVis;
      varying float vFogDepth;

      uniform vec3 uCamPos;
      uniform vec3 uPlayerPos;
      uniform float uSnowAmount;

      void main() {
        #ifdef USE_INSTANCING_COLOR
          vColor = color * instanceColor;
        #else
          vColor = color;
        #endif
        vLeafUv = aLeafUv;
        vShadeDay = aCloverMeta.y;
        vShadeSun = aCloverMeta.z;

        vec4 worldOrigin4 = modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        float distFade = 1.0 - smoothstep(42.0, 76.0, length(uCamPos - worldOrigin4.xyz));
        float snowFade = 1.0 - smoothstep(0.15, 0.72, uSnowAmount);
        float vis = snowFade * distFade;
        vSnowVis = vis;
        if (vis < 0.015) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec3 wp = (modelMatrix * instanceMatrix * vec4(position * vis, 1.0)).xyz;

        // 零微风摆动（极省算力），仅保留玩家踩过时的自然轻拨低伏交互
        vec2 toClover = worldOrigin4.xz - uPlayerPos.xz;
        float pDist2 = dot(toClover, toClover);
        if (pDist2 < 2.10) {
          float pDist = sqrt(pDist2);
          float hFrac = clamp(position.y, 0.0, 1.15);
          float push = (1.0 - smoothstep(0.25, 1.45, pDist)) * hFrac;
          vec2 pushDir = pDist > 1e-3 ? (toClover / pDist) : vec2(1.0, 0.0);
          wp.x += pushDir.x * push * 0.18;
          wp.z += pushDir.y * push * 0.18;
          wp.y -= push * 0.05;
        }

        vec4 mvPos = viewMatrix * vec4(wp, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLeafMap;
      varying vec3 vColor;
      varying vec3 vLeafUv;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vSnowVis;
      varying float vFogDepth;

      uniform vec3 uSunTint;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uPxPass;
      uniform vec3 uPxLitTint;
      uniform vec3 uPxBandVals;
      uniform vec2 uPxShadowVals;
      uniform float uPxCalm;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vSnowVis < 0.02) discard;

        // 极简吉卜力水彩着色：1 次贴图采样直接出清润柔和的圆心叶水彩渐层（0 复杂数学，硬件 Early-Z 满帧！）
        vec3 baseTint = vColor;
        if (vLeafUv.z > 0.5) {
          vec4 tex = texture2D(uLeafMap, vLeafUv.xy);
          if (tex.a < 0.45) discard;
          baseTint = tex.rgb * vColor;
        }

        float shadeAmt = mix(vShadeDay, vShadeSun, uSunsetFactor);
        float kMask = mix(1.0, 0.44, shadeAmt);
        float finalK = mix(uPxShadowVals.x * 1.66, uPxBandVals.z * 0.98, kMask);
        vec3 shTint = mix(vec3(0.84, 0.94, 0.98), vec3(0.68, 0.76, 1.16), uSunsetFactor);
        vec3 litTint = mix(uPxLitTint, vec3(1.08, 0.98, 0.86), uSunsetFactor);
        vec3 col = baseTint * finalK * mix(shTint, litTint, kMask);

        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.02, 0.34), mix(vec3(1.0), uSunTint * 1.14, 0.62), uSunsetFactor);
        vec3 dayEnv = mix(vec3(1.0), litSunEnv, kMask);
        vec3 nightEnv = mix(vec3(0.140, 0.192, 0.340), vec3(0.220, 0.292, 0.470), kMask);
        vec3 nightBounce = vec3(0.008, 0.015, 0.036) * (1.0 - uDayFactor);
        col = (col + nightBounce) * mix(nightEnv, dayEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        // pixelPass 下写 alpha=0.60 归入植物轻柔描边；高清直出严格写 1.0 杜绝发白混合！
        gl_FragColor = vec4(col, mix(1.0, 0.60, uPxPass));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    toneMapped: true,
    side: THREE.DoubleSide,
    vertexColors: true,
    transparent: false,
    depthTest: true,
    depthWrite: true,
  });
  mat.userData.noPixelShade = true;
  mat.userData._noVColBake = true;
  return mat;
}

function createDandelionPuffMaterial(atlasTex, sharedUniforms) {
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
    },
    vertexShader: /* glsl */ `
      attribute vec4 aPuffInfo; // x: radius, y: uOffset(0=白绒球, 0.5=黄花), z: shadeDay, w: shadeSun
      varying vec2 vUv;
      varying float vShadeDay;
      varying float vShadeSun;
      varying float vVis;
      varying float vFogDepth;

      uniform float uSnowAmount;

      void main() {
        vUv = vec2(aPuffInfo.y + uv.x * 0.5, uv.y);
        vShadeDay = aPuffInfo.z;
        vShadeSun = aPuffInfo.w;

        float snowFade = 1.0 - smoothstep(0.12, 0.58, uSnowAmount);
        // 由 instanceMatrix[0][0] 实时传入动态缩放（完好=1.0，吹散=0.0，重生弹性 0→1.18→1.0）
        float dynScale = length(instanceMatrix[0].xyz);
        vVis = snowFade * clamp(dynScale, 0.0, 1.35);

        vec3 centerW = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 camFwd   = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float r = aPuffInfo.x * dynScale * snowFade;
        // 沿镜头前向轻推 0.048m，自然包裹精致小绿花萼不穿帮（吹散后花托才露面！）
        vec3 wPos = centerW + camFwd * (0.048 * min(1.0, dynScale)) + (camRight * position.x + camUp * position.y) * (r * 2.0);

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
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
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uUseFog;

      void main() {
        if (vVis < 0.02) discard;
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * min(1.0, vVis);
        if (alpha < 0.04) discard;

        float shadeAmt = mix(vShadeDay, vShadeSun, uSunsetFactor);
        float kMask = mix(1.0, 0.52, shadeAmt);
        float finalK = mix(uPxShadowVals.x * 1.85, uPxBandVals.z * 1.05, kMask);
        vec3 shTint = mix(vec3(0.86, 0.91, 1.02), vec3(0.72, 0.76, 1.18), uSunsetFactor);
        vec3 litTint = mix(uPxLitTint, vec3(1.09, 0.98, 0.86), uSunsetFactor);
        vec3 col = tex.rgb * finalK * mix(shTint, litTint, kMask);

        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.36), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 nightEnv = vec3(0.24, 0.30, 0.48);
        col = (col + vec3(0.014, 0.018, 0.032) * (1.0 - uDayFactor)) * mix(nightEnv, mix(vec3(1.0), litSunEnv, kMask), uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    toneMapped: true,
    side: THREE.DoubleSide,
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

function createDandelionSeedMaterial(seedTex, sharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: seedTex },
      uFogColor: sharedUniforms.uFogColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uUseFog: sharedUniforms.uUseFog,
      uSunTint: PIXEL_SHADING_UNIFORMS.uSunTint,
      uDayFactor: PIXEL_SHADING_UNIFORMS.uDayFactor,
      uSunsetFactor: PIXEL_SHADING_UNIFORMS.uSunsetFactor,
      uPxLitTint: PIXEL_SHADING_UNIFORMS.uPxLitTint,
      uPxBandVals: PIXEL_SHADING_UNIFORMS.uPxBandVals,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeedDyn; // x: size, y: alpha, z: tiltRad, w: unused
      varying vec2 vUv;
      varying float vAlpha;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vAlpha = aSeedDyn.y;

        vec3 centerW = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

        float c = cos(aSeedDyn.z), s = sin(aSeedDyn.z);
        vec2 rp = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aSeedDyn.x;
        vec3 wPos = centerW + camRight * rp.x + camUp * rp.y;

        vec4 mvPos = viewMatrix * vec4(wPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vAlpha;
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
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.04) discard;

        vec3 litTint = mix(uPxLitTint, vec3(1.10, 0.98, 0.86), uSunsetFactor);
        vec3 col = tex.rgb * (uPxBandVals.z * 1.06) * litTint;
        vec3 litSunEnv = mix(mix(vec3(1.0), uSunTint * 1.04, 0.40), mix(vec3(1.0), uSunTint * 1.15, 0.64), uSunsetFactor);
        vec3 nightEnv = vec3(0.28, 0.35, 0.54);
        col = (col + vec3(0.018, 0.022, 0.036) * (1.0 - uDayFactor)) * mix(nightEnv, litSunEnv, uDayFactor);

        if (uUseFog > 0.5) {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    toneMapped: true,
    side: THREE.DoubleSide,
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

/**
 * 构建并挂载绿园两片四叶草 + 可吹散蒲公英草甸
 */
export function buildGreenGardenCloverDandelions({
  group,
  grid,
  sampleGrid,
  sharedUniforms,
  ggSphere,
  geometries,
  materials,
  textures,
  canvas = null,
  patches = PATCH_POLYS_WORLD,
  extraPatches = [],
  prefix = 'GreenGarden',
  regionBounds = { minX: -148, maxX: 100, minZ: -476, maxZ: -346 },
  seed = 20261211,
  maxSeeds = 480,
  minHeadGap = patches === PATCH_POLYS_WORLD ? 1.18 : 0.78,
  registerWindowHelper = true,
}) {
  const allPatches = (Array.isArray(extraPatches) && extraPatches.length > 0) ? [...patches, ...extraPatches] : patches;
  const rnd = mulberry32(seed);
  const playerUniform = { value: new THREE.Vector3(9999, 0, 9999) };

  const cloverItems = [];
  const dandelionNodes = []; // 包含白绒球（可吹散）与黄蒲公英花（装饰）

  // 极简柔和吉卜力水彩四叶草色板（去掉偏暗底色，微差轻柔透气如一笔水彩晕染）
  const cloverDeepPalette = [
    new THREE.Color(0xeef8ea), // 极柔和底层水彩淡绿
    new THREE.Color(0xf4faee), // 轻透柔嫩过渡
  ];
  const cloverBrightPalette = [
    new THREE.Color(0xffffff), // 基准柔和春日水彩绿
    new THREE.Color(0xfafee8), // 暖阳轻柔微黄绿
    new THREE.Color(0xf1faea), // 清柔水彩浅春绿
  ];

  const activeAabbs = allPatches.map((p) => polyBounds(p.poly));

  for (let pi = 0; pi < allPatches.length; pi++) {
    const spec = allPatches[pi];
    const bounds = activeAabbs[pi];

    // 1) 在有机椭圆内以「自然小草簇」轻量铺设 12 面水彩四叶草（全校总面数骤降 10×，满帧顺滑且比例和谐！）
    const targetCount = Math.round(spec.cloverCount * 1.38);
    const tuftAnchors = [];
    const anchorTarget = Math.max(7, Math.round(targetCount / 4.4));
    for (let att = 0; att < anchorTarget * 10 && tuftAnchors.length < anchorTarget; att++) {
      const ax = bounds.minX - 0.12 + rnd() * (bounds.maxX - bounds.minX + 0.24);
      const az = bounds.minZ - 0.12 + rnd() * (bounds.maxZ - bounds.minZ + 0.24);
      if (!pointInPolyXZ(ax, az, spec.poly)) continue;
      const cell = sampleGrid(grid, ax, az);
      if (!cell || cell.y < -100.0 || cell.b1) continue;
      if (Number.isFinite(spec.minY) && cell.y < spec.minY) continue;
      tuftAnchors.push([ax, az, 0.16 + rnd() * 0.22]);
    }

    let placedC = 0;
    for (let att = 0; att < targetCount * 8 && placedC < targetCount; att++) {
      let wx, wz;
      if (tuftAnchors.length > 0 && rnd() < 0.76) {
        const anc = tuftAnchors[Math.floor(rnd() * tuftAnchors.length)];
        const ang = rnd() * Math.PI * 2;
        const rad = Math.sqrt(rnd()) * anc[2];
        wx = anc[0] + Math.cos(ang) * rad;
        wz = anc[1] + Math.sin(ang) * rad;
      } else {
        wx = bounds.minX - 0.18 + rnd() * (bounds.maxX - bounds.minX + 0.36);
        wz = bounds.minZ - 0.18 + rnd() * (bounds.maxZ - bounds.minZ + 0.36);
      }
      if (!pointInPolyXZ(wx, wz, spec.poly)) continue;
      const cell = sampleGrid(grid, wx, wz);
      if (!cell || cell.y < -100.0 || cell.b1) continue;
      if (Number.isFinite(spec.minY) && cell.y < spec.minY) continue;

      const edgeD = distToPolyEdgeXZ(wx, wz, spec.poly);
      const mound = Math.min(1.0, edgeD / 1.15);
      const sc = Number.isFinite(spec.sizeScale) ? spec.sizeScale : 1.0;
      const tier = rnd();
      // 现实植物自然比例（锚定草甸白雏菊 Ø 0.21m）：四叶草叶盘 0.90~1.00×（Ø 0.14~0.26m），低伏高度 0.42×（0.08~0.16m）
      const isUnder = tier < 0.40;
      const isHero = tier > 0.82;
      const rScale = (isUnder
        ? (0.122 + mound * 0.026 + rnd() * 0.030)
        : isHero
          ? (0.184 + mound * 0.034 + rnd() * 0.030)
          : (0.148 + mound * 0.030 + rnd() * 0.032)) * sc;
      const h = (isUnder
        ? (0.078 + mound * 0.032 + rnd() * 0.026)
        : isHero
          ? (0.136 + mound * 0.046 + rnd() * 0.032)
          : (0.104 + mound * 0.038 + rnd() * 0.028)) * sc;
      const pal = isUnder ? cloverDeepPalette : cloverBrightPalette;
      const col = pal[Math.floor(rnd() * pal.length)];
      cloverItems.push({
        x: wx, y: cell.y - 0.008, z: wz,
        rx: (rnd() - 0.5) * 0.44,
        ry: rnd() * Math.PI * 2,
        rz: (rnd() - 0.5) * 0.44,
        sx: rScale, sy: h, sz: rScale,
        phase: rnd(),
        sd: cell.shadeDay,
        ss: cell.shadeSun,
        col,
      });
      placedC++;
    }

    // 2) 错落点缀白色可吹散蒲公英绒球（高出四叶草层，洁白蓬松）+ 少量金黄初开蒲公英
    const placedLocal = [];
    const totalHeads = spec.puffCount + spec.yellowCount;
    let made = 0;
    for (let att = 0; att < totalHeads * 28 && made < totalHeads; att++) {
      const wx = bounds.minX + rnd() * (bounds.maxX - bounds.minX);
      const wz = bounds.minZ + rnd() * (bounds.maxZ - bounds.minZ);
      if (!pointInPolyXZ(wx, wz, spec.poly)) continue;
      if (distToPolyEdgeXZ(wx, wz, spec.poly) < 0.26) continue;
      const cell = sampleGrid(grid, wx, wz);
      if (!cell || cell.y < -100.0 || cell.b1) continue;
      if (Number.isFinite(spec.minY) && cell.y < spec.minY) continue;

      let clash = false;
      const patchGap = Number.isFinite(spec.minHeadGap) ? spec.minHeadGap : minHeadGap;
      const minGapSq = patchGap * patchGap;
      for (let k = 0; k < placedLocal.length; k++) {
        const dx = placedLocal[k][0] - wx;
        const dz = placedLocal[k][1] - wz;
        if (dx * dx + dz * dz < minGapSq) { clash = true; break; }
      }
      if (clash) continue;
      placedLocal.push([wx, wz]);

      const isPuff = made < spec.puffCount;
      const sc = Number.isFinite(spec.sizeScale) ? spec.sizeScale : 1.0;
      // 现实植物统一比例尺（以已校准白雏菊花盘 Ø≈0.21m / 株高≈0.28m 为基准）：
      // - 白蒲公英绒球：现实约为雏菊 1.15× 且成熟抽茎探出草尖 → 直径 0.22~0.28m / 茎高 0.35~0.50m
      // - 黄蒲公英花：与草甸黄蒲公英 1:1 一致（约雏菊 0.98×） → 直径 0.18~0.23m / 茎高 0.24~0.34m
      const stemH = (isPuff ? (0.35 + rnd() * 0.15) : (0.24 + rnd() * 0.10)) * sc;
      const headR = (isPuff ? (0.108 + rnd() * 0.030) : (0.088 + rnd() * 0.024)) * sc;
      dandelionNodes.push({
        patchIdx: pi,
        x: wx,
        y: cell.y - 0.01,
        z: wz,
        stemH,
        headR,
        isPuff,
        phase: rnd(),
        sd: cell.shadeDay,
        ss: cell.shadeSun,
        // 互动状态
        state: 'intact', // 'intact' | 'blowing' | 'bare' | 'regrowing'
        timer: 0,
        delay: 0,
        pendingWindX: 1,
        pendingWindZ: 0.3,
        scale: 1.0,
        bendX: 0,
        bendZ: 0,
        bendVelX: 0,
        bendVelZ: 0,
      });
      made++;
    }
  }

  // ---------------- A) 3D 四叶草 InstancedMesh (1 DrawCall) ----------------
  if (cloverItems.length > 0) {
    const clGeo = create3DFourLeafCloverGeometry();
    const metaArr = new Float32Array(cloverItems.length * 4);
    for (let i = 0; i < cloverItems.length; i++) {
      const it = cloverItems[i];
      metaArr[i * 4 + 0] = it.phase;
      metaArr[i * 4 + 1] = it.sd;
      metaArr[i * 4 + 2] = it.ss;
      metaArr[i * 4 + 3] = 0;
    }
    clGeo.setAttribute('aCloverMeta', new THREE.InstancedBufferAttribute(metaArr, 4));
    clGeo.boundingSphere = ggSphere.clone();
    geometries.push(clGeo);

    const clMat = createCloverMaterial(sharedUniforms, playerUniform);
    materials.push(clMat);

    const clMesh = new THREE.InstancedMesh(clGeo, clMat, cloverItems.length);
    clMesh.name = `${prefix}_CloverBeds`;
    clMesh.castShadow = false;
    clMesh.receiveShadow = false;
    clMesh.frustumCulled = true;
    clMesh.boundingSphere = ggSphere.clone();
    clMesh.userData.dynamic = true;
    clMesh.userData.noPixelShade = true;
    clMesh.userData.noBuildingFade = true;
    clMesh.matrixAutoUpdate = false;

    const dObj = new THREE.Object3D();
    for (let i = 0; i < cloverItems.length; i++) {
      const it = cloverItems[i];
      dObj.position.set(it.x, it.y, it.z);
      dObj.rotation.set(it.rx, it.ry, it.rz);
      dObj.scale.set(it.sx, it.sy, it.sz);
      dObj.updateMatrix();
      clMesh.setMatrixAt(i, dObj.matrix);
      clMesh.setColorAt(i, it.col);
    }
    clMesh.instanceMatrix.needsUpdate = true;
    if (clMesh.instanceColor) clMesh.instanceColor.needsUpdate = true;
    clMesh.updateMatrix();
    group.add(clMesh);
  }

  // ---------------- B) 蒲公英茎萼 + 雪白绒球/黄花 (2 DrawCalls) ----------------
  let stemMesh = null;
  let puffMesh = null;
  if (dandelionNodes.length > 0) {
    const stemGeo = createDandelionStemGeometry();
    const sMeta = new Float32Array(dandelionNodes.length * 4);
    for (let i = 0; i < dandelionNodes.length; i++) {
      const d = dandelionNodes[i];
      sMeta[i * 4 + 0] = d.phase;
      sMeta[i * 4 + 1] = d.sd;
      sMeta[i * 4 + 2] = d.ss;
      sMeta[i * 4 + 3] = 0;
    }
    stemGeo.setAttribute('aCloverMeta', new THREE.InstancedBufferAttribute(sMeta, 4));
    stemGeo.boundingSphere = ggSphere.clone();
    geometries.push(stemGeo);

    const stemMat = createCloverMaterial(sharedUniforms, playerUniform);
    materials.push(stemMat);

    stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, dandelionNodes.length);
    stemMesh.name = `${prefix}_DandelionStems`;
    stemMesh.castShadow = false;
    stemMesh.receiveShadow = false;
    stemMesh.frustumCulled = true;
    stemMesh.boundingSphere = ggSphere.clone();
    stemMesh.userData.dynamic = true;
    stemMesh.userData.noPixelShade = true;
    stemMesh.userData.noBuildingFade = true;
    stemMesh.matrixAutoUpdate = false;

    const headTex = createDandelionHeadAtlasTexture();
    if (headTex) {
      textures.push(headTex);
      const puffGeo = createCenteredQuadGeo();
      const pInfo = new Float32Array(dandelionNodes.length * 4);
      for (let i = 0; i < dandelionNodes.length; i++) {
        const d = dandelionNodes[i];
        pInfo[i * 4 + 0] = d.headR;
        pInfo[i * 4 + 1] = d.isPuff ? 0.0 : 0.5;
        pInfo[i * 4 + 2] = d.sd;
        pInfo[i * 4 + 3] = d.ss;
      }
      puffGeo.setAttribute('aPuffInfo', new THREE.InstancedBufferAttribute(pInfo, 4));
      puffGeo.boundingSphere = ggSphere.clone();
      geometries.push(puffGeo);

      const puffMat = createDandelionPuffMaterial(headTex, sharedUniforms);
      materials.push(puffMat);

      puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, dandelionNodes.length);
      puffMesh.name = `${prefix}_DandelionPuffs`;
      puffMesh.castShadow = false;
      puffMesh.receiveShadow = false;
      puffMesh.renderOrder = 3;
      puffMesh.frustumCulled = true;
      puffMesh.boundingSphere = ggSphere.clone();
      puffMesh.userData.dynamic = true;
      puffMesh.userData.noPixelShade = true;
      puffMesh.userData.noBuildingFade = true;
      puffMesh.matrixAutoUpdate = false;
      group.add(puffMesh);
    }
    group.add(stemMesh);
  }

  // ---------------- C) 吹散飞舞的蒲公英小降落伞种子池 (空闲时 0 DrawCall) ----------------
  const MAX_SEEDS = maxSeeds;
  const seeds = Array.from({ length: MAX_SEEDS }, () => ({
    active: false,
    x: 0, y: -99, z: 0,
    vx: 0, vy: 0, vz: 0,
    age: 0, life: 5.0,
    size: 0.16, phase: 0,
  }));
  let seedCursor = 0;
  let activeSeedCount = 0;
  let seedMesh = null;
  let seedDynAttr = null;
  const seedDynArr = new Float32Array(MAX_SEEDS * 4);

  const seedTex = createDandelionSeedTexture();
  if (seedTex) {
    textures.push(seedTex);
    const seedGeo = createCenteredQuadGeo();
    seedDynAttr = new THREE.InstancedBufferAttribute(seedDynArr, 4);
    seedDynAttr.setUsage(THREE.DynamicDrawUsage);
    seedGeo.setAttribute('aSeedDyn', seedDynAttr);
    seedGeo.boundingSphere = ggSphere.clone();
    geometries.push(seedGeo);

    const seedMat = createDandelionSeedMaterial(seedTex, sharedUniforms);
    materials.push(seedMat);

    seedMesh = new THREE.InstancedMesh(seedGeo, seedMat, MAX_SEEDS);
    seedMesh.name = `${prefix}_DandelionSeeds`;
    seedMesh.castShadow = false;
    seedMesh.receiveShadow = false;
    seedMesh.renderOrder = 4;
    seedMesh.frustumCulled = true;
    seedMesh.boundingSphere = ggSphere.clone();
    seedMesh.visible = false; // 无吹散种子时完全关闭，0 DrawCall
    seedMesh.userData.dynamic = true;
    seedMesh.userData.noPixelShade = true;
    seedMesh.userData.noBuildingFade = true;
    seedMesh.matrixAutoUpdate = false;
    seedMesh.updateMatrix();
    group.add(seedMesh);
  }

  // ---------------- 吹散逻辑与辅助变换 ----------------
  const _mat = new THREE.Matrix4();
  const _obj = new THREE.Object3D();
  const _lastPlayer = new THREE.Vector3(9999, 0, 9999);
  let _hasLastPlayer = false;
  let _lastCam = null;

  const spawnSeedsFrom = (d, dirX, dirZ, count = 16) => {
    if (!seedMesh) return;
    const tipX = d.x + d.bendX * d.stemH;
    const tipY = d.y + d.stemH;
    const tipZ = d.z + d.bendZ * d.stemH;
    const dl = Math.hypot(dirX, dirZ) || 1;
    const ux = dirX / dl;
    const uz = dirZ / dl;
    for (let i = 0; i < count; i++) {
      const s = seeds[seedCursor];
      seedCursor = (seedCursor + 1) % MAX_SEEDS;
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * 1.4;
      const rad = Math.random() * d.headR * 0.9;
      s.active = true;
      s.x = tipX + Math.cos(a) * rad;
      s.y = tipY + (Math.random() - 0.35) * d.headR * 1.1;
      s.z = tipZ + Math.sin(a) * rad;
      const burstSpd = 0.85 + Math.random() * 1.55;
      s.vx = ux * (1.25 + Math.random() * 1.25) + Math.cos(a) * burstSpd;
      s.vy = 0.72 + Math.random() * 1.15 + Math.max(0, elev) * 0.45;
      s.vz = uz * (1.25 + Math.random() * 1.25) + Math.sin(a) * burstSpd;
      s.age = 0;
      s.life = 4.4 + Math.random() * 2.4;
      s.size = 0.105 + Math.random() * 0.050;
      s.phase = Math.random() * Math.PI * 2;
    }
  };

  const triggerBlowNode = (d, dirX, dirZ, delaySec = 0) => {
    if (!d.isPuff || d.state !== 'intact') return false;
    if (delaySec > 0.005) {
      d.state = 'pending';
      d.delay = delaySec;
      d.pendingWindX = dirX;
      d.pendingWindZ = dirZ;
      return true;
    }
    const dl = Math.hypot(dirX, dirZ) || 1;
    const ux = dirX / dl, uz = dirZ / dl;
    d.state = 'blowing';
    d.timer = 0;
    d.bendVelX += ux * 2.8;
    d.bendVelZ += uz * 2.8;
    spawnSeedsFrom(d, ux, uz, 16);
    return true;
  };

  const triggerGustAt = (wx, wz, dirX = 0.9, dirZ = 0.35, radius = 3.0) => {
    let blown = 0;
    for (let i = 0; i < dandelionNodes.length; i++) {
      const d = dandelionNodes[i];
      const dist = Math.hypot(d.x - wx, d.z - wz);
      if (dist <= radius) {
        if (d.isPuff && d.state === 'intact') {
          triggerBlowNode(d, dirX + (d.x - wx) * 0.35, dirZ + (d.z - wz) * 0.35, dist * 0.055);
          blown++;
        } else {
          const dl = Math.hypot(dirX, dirZ) || 1;
          d.bendVelX += (dirX / dl) * 1.8;
          d.bendVelZ += (dirZ / dl) * 1.8;
        }
      }
    }
    return blown;
  };

  const syncAllDandelionMatrices = () => {
    if (!stemMesh) return;
    for (let i = 0; i < dandelionNodes.length; i++) {
      const d = dandelionNodes[i];
      const swayX = d.bendX;
      const swayZ = d.bendZ;

      _obj.position.set(d.x, d.y, d.z);
      _obj.rotation.set(swayZ, d.phase * 6.28, -swayX);
      _obj.scale.set(1.0, d.stemH, 1.0);
      _obj.updateMatrix();
      stemMesh.setMatrixAt(i, _obj.matrix);

      if (puffMesh) {
        const tipX = d.x + swayX * d.stemH;
        const tipY = d.y + d.stemH * Math.max(0.75, 1.0 - 0.45 * (swayX * swayX + swayZ * swayZ)) + (d.isPuff ? 0.022 : 0.008);
        const tipZ = d.z + swayZ * d.stemH;
        const sc = d.isPuff ? d.scale : 1.0;
        _obj.position.set(tipX, tipY, tipZ);
        _obj.rotation.set(0, 0, 0);
        _obj.scale.set(sc, sc, sc);
        _obj.updateMatrix();
        puffMesh.setMatrixAt(i, _obj.matrix);
      }
    }
    stemMesh.instanceMatrix.needsUpdate = true;
    if (puffMesh) puffMesh.instanceMatrix.needsUpdate = true;
  };

  syncAllDandelionMatrices();

  // ---------------- 点击 / 轻触吹散交互（纯数学球体射线检测，0 额外开销） ----------------
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _ndc = new THREE.Vector3();
  let _downX = 0, _downY = 0, _downTime = 0;
  let _cleanupListeners = null;

  if (canvas && typeof canvas.addEventListener === 'function') {
    const onPointerDown = (e) => {
      _downX = e.clientX;
      _downY = e.clientY;
      _downTime = performance.now();
    };
    const onPointerUp = (e) => {
      if (!_lastCam) return;
      const moved = Math.hypot(e.clientX - _downX, e.clientY - _downY);
      if (moved > 8 || (performance.now() - _downTime) > 360) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (_lastCam.isOrthographicCamera) {
        _rayOrigin.set(nx, ny, -1).unproject(_lastCam);
        _rayDir.set(0, 0, -1).transformDirection(_lastCam.matrixWorld).normalize();
      } else {
        _rayOrigin.setFromMatrixPosition(_lastCam.matrixWorld);
        _ndc.set(nx, ny, 0.5).unproject(_lastCam);
        _rayDir.copy(_ndc).sub(_rayOrigin).normalize();
      }

      // 与地面平面 y = 0.55 求交，若落在任意蒲公英 2.2m 内即触发一阵连锁吹散风！
      if (Math.abs(_rayDir.y) > 1e-4) {
        const t = (0.55 - _rayOrigin.y) / _rayDir.y;
        if (t > 0 && t < 180) {
          const hx = _rayOrigin.x + _rayDir.x * t;
          const hz = _rayOrigin.z + _rayDir.z * t;
          let nearestDist = Infinity;
          for (let i = 0; i < dandelionNodes.length; i++) {
            const d = dandelionNodes[i];
            if (!d.isPuff) continue;
            const dist = Math.hypot(d.x - hx, d.z - hz);
            if (dist < nearestDist) nearestDist = dist;
          }
          if (nearestDist <= 2.3) {
            // 顺着相机视线水平前向吹散，视觉最有纵深感
            const wdx = _rayDir.x * 0.75 + 0.65;
            const wdz = _rayDir.z * 0.75 + 0.25;
            triggerGustAt(hx, hz, wdx, wdz, 3.2);
          }
        }
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
    canvas.addEventListener('pointerup', onPointerUp, { passive: true });
    _cleanupListeners = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
    };
  }

  // 暴露便于控制台/截图工具复验吹散瞬间的辅助接口
  if (registerWindowHelper && typeof window !== 'undefined') {
    window.__blowGreenGardenDandelions = (patchIdx = -1) => {
      let count = 0;
      for (let i = 0; i < dandelionNodes.length; i++) {
        const d = dandelionNodes[i];
        if (patchIdx >= 0 && d.patchIdx !== patchIdx) continue;
        if (d.isPuff && d.state === 'intact') {
          triggerBlowNode(d, 0.92, 0.35, 0);
          count++;
        }
      }
      return count;
    };
  }

  // 按片区预建空间桶（快速 AABB 筛选，玩家穿行任意树下四叶草团均 0 延迟吹散、其他位置 0 开销）
  const patchBuckets = allPatches.map((_, pi) => {
    const b = activeAabbs[pi];
    return {
      minX: b.minX - 2.6,
      maxX: b.maxX + 2.6,
      minZ: b.minZ - 2.6,
      maxZ: b.maxZ + 2.6,
      nodes: [],
    };
  });
  for (let i = 0; i < dandelionNodes.length; i++) {
    const d = dandelionNodes[i];
    if (patchBuckets[d.patchIdx]) patchBuckets[d.patchIdx].nodes.push(d);
  }

  let _breezeSkip = 0;
  const update = (elapsed, camera, playerPos, dtRaw = 0.016) => {
    _lastCam = camera || _lastCam;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw || 0.016));

    // 1) 玩家穿行检测（靠近/经过任意树下四叶草蒲公英团即吹散蒲公英 + 拨开四叶草）
    let vx = 0.9, vz = 0.35, pSpeed = 0;
    if (playerPos && Number.isFinite(playerPos.x)) {
      playerUniform.value.copy(playerPos);
      if (_hasLastPlayer) {
        const dx = playerPos.x - _lastPlayer.x;
        const dz = playerPos.z - _lastPlayer.z;
        pSpeed = Math.hypot(dx, dz) / dt;
        if (pSpeed > 0.25) {
          vx = dx / Math.max(1e-4, Math.hypot(dx, dz));
          vz = dz / Math.max(1e-4, Math.hypot(dx, dz));
        }
      }
      _lastPlayer.copy(playerPos);
      _hasLastPlayer = true;

      if (playerPos.x > regionBounds.minX && playerPos.x < regionBounds.maxX && playerPos.z > regionBounds.minZ && playerPos.z < regionBounds.maxZ) {
        for (let bi = 0; bi < patchBuckets.length; bi++) {
          const bk = patchBuckets[bi];
          if (playerPos.x < bk.minX || playerPos.x > bk.maxX || playerPos.z < bk.minZ || playerPos.z > bk.maxZ) continue;
          const nodes = bk.nodes;
          for (let i = 0; i < nodes.length; i++) {
            const d = nodes[i];
            if (Number.isFinite(playerPos.y) && Math.abs((d.y || 0) - playerPos.y) > 1.45) continue;
            const dist = Math.hypot(d.x - playerPos.x, d.z - playerPos.z);
            if (d.isPuff && d.state === 'intact') {
              if (dist < 1.25 || (dist < 1.95 && pSpeed > 0.25)) {
                const bx = pSpeed > 0.25 ? (vx * 0.75 + (d.x - playerPos.x) * 0.45) : (d.x - playerPos.x + 0.4);
                const bz = pSpeed > 0.25 ? (vz * 0.75 + (d.z - playerPos.z) * 0.45) : (d.z - playerPos.z + 0.2);
                triggerBlowNode(d, bx, bz, 0);
              }
            } else if (dist < 1.45 && pSpeed > 0.4) {
              d.bendVelX += vx * 1.4 * dt * 10;
              d.bendVelZ += vz * 1.4 * dt * 10;
            }
          }
        }
      }
    }

    // 2) 更新所有蒲公英状态机（延迟连锁吹散 → 瞬间爆散 → 光头等待 → 弹性重生）与花茎弹簧回弹
    let needStemSync = false;
    for (let i = 0; i < dandelionNodes.length; i++) {
      const d = dandelionNodes[i];
      if (d.state === 'pending') {
        d.delay -= dt;
        if (d.delay <= 0) {
          d.state = 'intact';
          triggerBlowNode(d, d.pendingWindX, d.pendingWindZ, 0);
        }
      } else if (d.state === 'blowing') {
        d.timer += dt;
        const u = Math.min(1.0, d.timer / 0.16);
        d.scale = Math.max(0.0, 1.0 - u * u);
        if (u >= 1.0) {
          d.state = 'bare';
          d.timer = 0;
          d.scale = 0.0;
          d.regrowWait = 18.0 + (i % 7) * 0.9;
        }
        needStemSync = true;
      } else if (d.state === 'bare') {
        d.timer += dt;
        if (d.timer >= (d.regrowWait || 20.0)) {
          d.state = 'regrowing';
          d.timer = 0;
        }
      } else if (d.state === 'regrowing') {
        d.timer += dt;
        const u = Math.min(1.0, d.timer / 0.75);
        // 弹性回弹曲线（0 → 1.16 → 1.0）
        const elastic = u < 1.0
          ? (1.0 - Math.pow(1.0 - u, 3.0) + Math.sin(u * Math.PI) * 0.16)
          : 1.0;
        d.scale = elastic;
        if (u >= 1.0) {
          d.state = 'intact';
          d.scale = 1.0;
        }
        needStemSync = true;
      }

      // 弹簧阻尼回弹
      const kSpring = 26.0, kDamp = 6.2;
      if (Math.abs(d.bendX) > 1e-4 || Math.abs(d.bendVelX) > 1e-4 || Math.abs(d.bendZ) > 1e-4 || Math.abs(d.bendVelZ) > 1e-4) {
        d.bendVelX += (-kSpring * d.bendX - kDamp * d.bendVelX) * dt;
        d.bendVelZ += (-kSpring * d.bendZ - kDamp * d.bendVelZ) * dt;
        d.bendX = THREE.MathUtils.clamp(d.bendX + d.bendVelX * dt, -0.52, 0.52);
        d.bendZ = THREE.MathUtils.clamp(d.bendZ + d.bendVelZ * dt, -0.52, 0.52);
        needStemSync = true;
      }
    }

    // 无日常摆动：仅在蒲公英被吹散/回弹/重生时才更新实例矩阵，静止期 0 CPU 矩阵计算与 0 显存上传！
    if (needStemSync) {
      syncAllDandelionMatrices();
    }

    // 3) 更新飘飞的蒲公英降落伞种子池（无活跃种子时 0 CPU / 0 DrawCall）
    if (seedMesh) {
      let alive = 0;
      const drag = Math.exp(-dt * 1.45);
      for (let i = 0; i < MAX_SEEDS; i++) {
        const s = seeds[i];
        if (!s.active) {
          seedDynArr[i * 4 + 1] = 0.0;
          continue;
        }
        s.age += dt;
        if (s.age >= s.life) {
          s.active = false;
          seedDynArr[i * 4 + 1] = 0.0;
          continue;
        }
        // 渐入春风稳态漂浮（轻缓向右上斜飘 + 柔和螺旋起伏）
        const breezeX = 0.88 + Math.sin(elapsed * 0.9 + s.phase) * 0.34;
        const breezeY = 0.24 + Math.cos(elapsed * 1.85 + s.phase * 1.7) * 0.26 - (s.age / s.life) * 0.22;
        const breezeZ = 0.32 + Math.cos(elapsed * 0.8 + s.phase * 1.3) * 0.28;
        s.vx = s.vx * drag + breezeX * (1.0 - drag);
        s.vy = s.vy * drag + breezeY * (1.0 - drag);
        s.vz = s.vz * drag + breezeZ * (1.0 - drag);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        const prog = s.age / s.life;
        const alpha = Math.min(1.0, s.age / 0.14) * (1.0 - THREE.MathUtils.smoothstep(prog, 0.72, 1.0));
        const tilt = Math.sin(elapsed * 2.6 + s.phase) * 0.28 - s.vx * 0.14;

        _mat.makeTranslation(s.x, s.y, s.z);
        seedMesh.setMatrixAt(i, _mat);
        seedDynArr[i * 4 + 0] = s.size;
        seedDynArr[i * 4 + 1] = alpha;
        seedDynArr[i * 4 + 2] = tilt;
        seedDynArr[i * 4 + 3] = 0;
        alive++;
      }
      activeSeedCount = alive;
      seedMesh.visible = alive > 0;
      if (alive > 0) {
        seedMesh.instanceMatrix.needsUpdate = true;
        seedDynAttr.needsUpdate = true;
      }
    }
  };

  const dispose = () => {
    if (_cleanupListeners) {
      _cleanupListeners();
      _cleanupListeners = null;
    }
    if (registerWindowHelper && typeof window !== 'undefined' && window.__blowGreenGardenDandelions) {
      delete window.__blowGreenGardenDandelions;
    }
  };

  return {
    update,
    dispose,
    stats: {
      clovers: cloverItems.length,
      dandelionPuffs: dandelionNodes.filter((d) => d.isPuff).length,
      dandelionYellows: dandelionNodes.filter((d) => !d.isPuff).length,
      getActiveSeeds: () => activeSeedCount,
    },
  };
}
