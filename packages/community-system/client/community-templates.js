import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_PALETTE } from '../../world-kits/src/campus-materials.js';
import { generateCozyTreeVariant, createCozyTreeMaterial } from '../../world-kits/src/campus-cozy-trees.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';

/**
 * CampusSuite 虚拟社区 · 3D 校园同源建筑与 4 套社团教室模板工厂
 *
 * 画风严格与主校园 100% 同源：
 * - 共享 CAMPUS_PALETTE（老主楼砂岩米黄/青灰瓦顶、新主楼冷灰/晴空蓝幕墙、合一楼原木格栅、图书馆花岗岩与四季花境）；
 * - 共享 campus-cozy-trees.js 的吉卜力水彩三色手绘雕塑块面树与黄杨灌木；
 * - 共享 pixel-shading.js 三色阶暖阳冷影卡通像素着色与 CampusPixelPass 1px 建筑描边；
 * - 所有社团教室装饰严格数据驱动（items JSON），支持未来任意自由编辑/增删/拖拽！
 */

export const CLASSROOM_TEMPLATES = [
  {
    id: 'buaa_classic',
    name: '暖木书咖自习室',
    badge: '暖木书房风',
    accent: '#d89b48',
    previewBg: 'linear-gradient(135deg, #e2cfb6 0%, #b58354 54%, #4f6c58 100%)',
    desc: '以学习为主导的温馨暖木自习室：独立静音卡座、双人台灯书桌、满墙书柜、暖串灯与拐角静音水吧。',
    defaultItems: [
      { id: 'c_shelf1',  type: 'bookshelf',       x: -4.85, z: -5.13, rot: 0 },
      { id: 'c_arch',    type: 'wood_arch_shelf', x: -2.25, z: -5.20, rot: 0 },
      { id: 'c_plant_s', type: 'plant_sun_shelf', x: -0.25, z: -5.23, rot: 0 },
      { id: 'c_wbar',    type: 'water_bar',       x:  2.55, z: -4.97, rot: 0 },
      { id: 'c_car1',    type: 'study_carrel',    x: -2.6,  z: -1.1,  rot: 0 },
      { id: 'c_car2',    type: 'study_carrel',    x:  1.4,  z: -1.1,  rot: 0 },
      { id: 'c_desk3',   type: 'desk_set',        x: -2.6,  z:  2.0,  rot: 0 },
      { id: 'c_desk4',   type: 'desk_set',        x:  1.4,  z:  2.0,  rot: 0 },
      { id: 'c_lamp',    type: 'study_lamp',      x:  5.5,  z:  2.8,  rot: 0 },
      { id: 'c_lights',  type: 'string_lights',   x:  0.0,  z:  0.0,  rot: 0 },
      { id: 'c_plant',   type: 'potted_plant',    x:  5.4,  z:  0.6,  rot: 0 },
    ],
  },
  {
    id: 'aero_lab',
    name: '科创研习自习室',
    badge: '极客研习风',
    accent: '#4cc8f0',
    previewBg: 'linear-gradient(135deg, #2b5478 0%, #4b7496 55%, #b9c5d0 100%)',
    desc: '落地玻璃幕墙、双屏代码研习位、多人讨论长桌、静音学习卡座与补给水吧，兼顾编码与科研自习。',
    defaultItems: [
      { id: 'a_rack',   type: 'server_rack',    x: -6.05, z: -5.01, rot: 0 },
      { id: 'a_code1',  type: 'code_station',   x: -4.05, z: -4.98, rot: 0 },
      { id: 'a_code2',  type: 'code_station',   x: -1.75, z: -4.98, rot: 0 },
      { id: 'a_case',   type: 'display_case',   x:  0.25, z: -5.04, rot: 0 },
      { id: 'a_wbar',   type: 'water_bar',      x:  2.65, z: -4.97, rot: 0 },
      { id: 'a_long',   type: 'long_table',     x: -1.2,  z:  0.4,  rot: 0 },
      { id: 'a_car1',   type: 'study_carrel',   x:  3.6,  z:  1.8,  rot: 0 },
      { id: 'a_lamp',   type: 'study_lamp',     x:  5.6,  z:  3.2,  rot: 0 },
      { id: 'a_plant',  type: 'potted_plant',   x:  5.5,  z: -0.6,  rot: 0 },
    ],
  },
  {
    id: 'haitang_salon',
    name: '静谧夜读自习馆',
    badge: '沉浸暗调风',
    accent: '#e89068',
    previewBg: 'linear-gradient(135deg, #3c4d44 0%, #986742 54%, #f0b85c 100%)',
    desc: '主打沉浸专注的静谧付费自习馆风格：3 组木格台灯卡座 + 6 座研习长桌 + 暖光壁炉书柜 + 独立咖啡茶水吧。',
    defaultItems: [
      { id: 'h_shelf1', type: 'bookshelf',        x: -4.85, z: -5.13, rot: 0 },
      { id: 'h_hearth', type: 'hearth_fireplace', x: -2.15, z: -5.15, rot: 0 },
      { id: 'h_arch',   type: 'wood_arch_shelf',  x: -0.05, z: -5.20, rot: 0 },
      { id: 'h_wbar',   type: 'water_bar',        x:  2.55, z: -4.97, rot: 0 },
      { id: 'h_car1',   type: 'study_carrel',     x: -2.8,  z: -1.2,  rot: 0 },
      { id: 'h_car2',   type: 'study_carrel',     x:  0.8,  z: -1.2,  rot: 0 },
      { id: 'h_car3',   type: 'study_carrel',     x: -2.8,  z:  2.2,  rot: 0 },
      { id: 'h_long',   type: 'long_table',       x:  2.2,  z:  2.0,  rot: 0 },
      { id: 'h_lamp1',  type: 'study_lamp',       x: -5.4,  z:  3.2,  rot: 0 },
      { id: 'h_lamp2',  type: 'study_lamp',       x:  5.6,  z:  3.2,  rot: 0 },
      { id: 'h_lights', type: 'string_lights',    x:  0.0,  z:  0.0,  rot: 0 },
      { id: 'h_plant1', type: 'potted_plant',     x:  5.5,  z: -0.4,  rot: 0 },
    ],
  },
  {
    id: 'starlight_studio',
    name: '森光露台自习阁',
    badge: '文艺森光风',
    accent: '#7ca882',
    previewBg: 'linear-gradient(135deg, #4b6e5c 0%, #8eb48c 50%, #e8cfa6 100%)',
    desc: '木质露台暖串灯下专注阅读写作：双组木格自习卡座、多人原木阅读长桌、阶梯花架、静音茶水吧与绿植花境。',
    defaultItems: [
      { id: 's_shelf',  type: 'bookshelf',       x: -4.85, z: -5.13, rot: 0 },
      { id: 's_pl1',    type: 'plant_sun_shelf', x: -2.25, z: -5.23, rot: 0 },
      { id: 's_arch',   type: 'wood_arch_shelf', x: -0.15, z: -5.20, rot: 0 },
      { id: 's_wbar',   type: 'water_bar',       x:  2.55, z: -4.97, rot: 0 },
      { id: 's_car1',   type: 'study_carrel',    x: -2.8,  z: -1.2,  rot: 0 },
      { id: 's_car2',   type: 'study_carrel',    x:  1.2,  z: -1.2,  rot: 0 },
      { id: 's_long',   type: 'long_table',      x: -0.6,  z:  2.2,  rot: 0 },
      { id: 's_scope',  type: 'telescope',       x:  5.2,  z:  2.6,  rot: -0.6 },
      { id: 's_lamp',   type: 'study_lamp',      x: -5.5,  z:  2.8,  rot: 0 },
      { id: 's_lights', type: 'string_lights',   x:  0.0,  z:  0.0,  rot: 0 },
      { id: 's_plant',  type: 'potted_plant',    x:  5.4,  z: -0.4,  rot: 0 },
    ],
  },
  {
    id: 'campus_street',
    name: '学院路林荫街区',
    badge: '纯室外街景',
    accent: '#68b478',
    previewBg: 'linear-gradient(135deg, #4f6368 0%, #7aa878 52%, #e2c996 100%)',
    desc: '无墙无顶纯室外地块：林荫柏油街、石板人行道、路灯长椅、街角咖啡摊与鲜花花瓶/花盆，适合街舞/滑板/市集/露营社团。',
    defaultItems: [
      { id: 'st_sign',   type: 'club_sign',      x:  0.0, z: -4.65, rot: 0 },
      { id: 'st_cafe',   type: 'coffee_bar',     x: -4.2, z: -4.2,  rot: 0 },
      { id: 'st_board',  type: 'bulletin_board', x:  4.3, z: -4.55, rot: 0 },
      { id: 'st_bench1', type: 'campus_bench',   x: -3.6, z:  2.7,  rot: 0 },
      { id: 'st_bench2', type: 'campus_bench',   x:  3.5, z:  2.7,  rot: 0 },
      { id: 'st_vase1',  type: 'flower_vase',    x: -1.65, z: -3.65, rot: 0, flowerId: 'sunflower', vessel: 'vase' },
      { id: 'st_vase2',  type: 'flower_pot',     x:  1.75, z: -3.65, rot: 0, flowerId: 'begonia',   vessel: 'pot' },
      { id: 'st_guitar', type: 'guitar_amp',     x:  4.9, z: -0.6,  rot: -0.6 },
      { id: 'st_lights', type: 'string_lights',  x:  0.0, z:  0.0,  rot: 0 },
      { id: 'st_plant',  type: 'potted_plant',   x: -6.15, z: -3.6,  rot: 0 },
    ],
  },
];

// 各类靠墙家具本地中心到背面实心墙贴合面的精确半深（米），确保北墙/西墙 0mm 严丝合缝贴墙不悬空！
const FURN_BACK_OFFSET = {
  starry_canopy_bed: 1.06,
  cozy_bed: 1.07,
  personal_desk: 0.39,
  wide_study_desk: 0.44,
  gaming_esports_desk: 0.44,
  walnut_executive_desk: 0.43,
  l_corner_workstation: 0.44,
  giant_mecha_showcase: 0.28,
  skateboard_sport_rack: 0.26,
  vinyl_hifi_wall: 0.30,
  tech_gadget_wall: 0.28,
  road_bike_rack: 0.34,
  magic_study_desk: 0.42,
  hearth_fireplace: 0.28,
  wood_arch_shelf: 0.23,
  plant_sun_shelf: 0.20,
  mini_kitchen_bar: 0.33,
  potion_apothecary: 0.24,
  bookshelf: 0.30,
  water_bar: 0.46,
  bay_window_nook: 0.43,
  vanity_mirror: 0.29,
  piano_upright: 0.35,
  full_mirror_rack: 0.20,
  low_tv_console: 0.25,
  figure_showcase: 0.27,
  otaku_wall_shelf: 0.21,
  geek_rig: 0.43,
  server_rack: 0.42,
  lab_bench: 0.43,
  code_station: 0.45,
  display_case: 0.39,
  vinyl_player: 0.28,
  study_lamp: 0.24,
  plushie_basket: 0.24,
};
const WALL_FLUSH_PAD = 0.065; // 严密贴紧 7cm 墙面踢脚线/木格栅表面，零悬空缝、零穿墙

// 个人小屋专属 18 套真实卧室尺度（开局 XS 6.0×5.0m=30格）理想个人空间主题（覆盖手办潮玩/骑行滑板/黑胶唱片/数码极客/电竞桌搭/北航航模与治愈系全谱系！）
// 严守三大建筑法则：① 北实墙家具 0mm 严丝合缝贴墙且避让东北入户门；② 西侧大采光窗前 100% 留白通透；③ 沙发/座椅全部面向茶几或室内中心且留足行走落座动线！
export const CABIN_TEMPLATES = [
  {
    id: 'collector_hobby_den',
    name: '巨型手办潮玩电竞屋',
    badge: '手办潮玩风',
    accent: '#4cc8f0',
    previewBg: 'linear-gradient(135deg, #18202c 0%, #344456 54%, #e8a43e 100%)',
    desc: '收藏控男生梦想基地：2.0m 巨型背光玻璃手办机甲盲盒大展柜、2.0m 赛博双屏电竞桌、落地巨型潮玩机甲熊摆件、深灰单人沙发茶几与机甲辉光管飘窗。',
    balconyStyle: 'esports_bay',
    wallAccent: 'esports_slat_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0b0f17, sunColor: 0xb4cef0, sunInt: 1.16, sunDir: [-98, 118, 56],
      hemiSky: 0x98b2d4, hemiGnd: 0x5c4c3e, hemiInt: 0.78,
      glowColor: 0x6ec8ff, glowInt: 1.65, rimInt: 0.32, exp: 1.06, pixelMood: 'night',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'cyber_hex_wall', floorStyle: 'dark_herringbone', windowStyle: 'curtain_glass', backWallFeature: 'rgb_marquee_strip', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ch_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#3b444f' },
    ],
    defaultItems: [
      { id: 'ch_show',  type: 'giant_mecha_showcase', x: -1.88, z: -2.16, rot: 0, wall: 'north' },
      { id: 'ch_desk',  type: 'gaming_esports_desk',  x:  0.34, z: -2.00, rot: 0, wall: 'north', color: '#46c8f4' },
      { id: 'ch_chair', type: 'cozy_armchair',        x: -0.68, z:  1.76, rot: 3.04, color: '#46505c' },
      { id: 'ch_table', type: 'coffee_table',         x: -0.06, z:  0.62, rot: 0 },
      { id: 'ch_pouf',  type: 'book_stack_pouf',      x:  0.66, z:  1.74, rot: -2.85, color: '#4c6478' },
      { id: 'ch_toy',   type: 'cool_designer_toy',    x: -2.32, z:  2.00, rot: 0.65, color: '#364454' },
      { id: 'ch_amp',   type: 'guitar_amp',           x:  2.36, z:  0.10, rot: -Math.PI * 0.5 },
      { id: 'ch_cat',   type: 'cat_bed',              x:  2.08, z:  1.72, rot: -0.35, color: '#4f5d6c' },
    ],
  },
  {
    id: 'street_sport_loft',
    name: '骑行滑板运动潮玩屋',
    badge: '运动骑行风',
    accent: '#e27c3e',
    previewBg: 'linear-gradient(135deg, #2e3a46 0%, #7a8896 54%, #e68242 100%)',
    desc: '运动男孩活力私房：3块街头涂装滑板与球鞋篮球哑铃收纳架、室内碳纤维公路自行车与头盔架、1.9m 超大双区学习桌、潮玩机甲熊摆件与阳光大飘窗。',
    balconyStyle: 'esports_bay',
    wallAccent: 'sport_shelf_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x12151a, sunColor: 0xfff0d4, sunInt: 1.66, sunDir: [116, 122, 54],
      hemiSky: 0xecf2f8, hemiGnd: 0x9c866e, hemiInt: 0.90,
      glowColor: 0xffc472, glowInt: 1.45, rimInt: 0.34, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'industrial_concrete', floorStyle: 'oak_planks', windowStyle: 'curtain_glass', backWallFeature: 'none', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ss_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.12, d: 2.04, color: '#c4cbd2' },
    ],
    defaultItems: [
      { id: 'ss_skate', type: 'skateboard_sport_rack', x: -2.02, z: -2.18, rot: 0, wall: 'north' },
      { id: 'ss_desk',  type: 'wide_study_desk',       x:  0.26, z: -2.00, rot: 0, wall: 'north', color: '#b88656' },
      { id: 'ss_bike',  type: 'road_bike_rack',        x:  2.42, z:  0.62, rot: -Math.PI * 0.5, color: '#d85842' },
      { id: 'ss_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#586674' },
      { id: 'ss_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'ss_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#d87842' },
      { id: 'ss_toy',   type: 'cool_designer_toy',     x: -2.32, z:  2.00, rot: 0.65, color: '#d86c3e' },
      { id: 'ss_lamp',  type: 'study_lamp',            x:  2.24, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'vinyl_hifi_den',
    name: '黑胶唱片发烧书房',
    badge: '唱片发烧风',
    accent: '#d49248',
    previewBg: 'linear-gradient(135deg, #2a201b 0%, #6d4a30 54%, #e2a452 100%)',
    desc: '黑胶唱片与 Hi-Fi 音乐爱好者理想房：满墙胡桃木黑胶唱片柜配直驱唱机、暖橙胆机功放与双落地音箱、1.85m 胡桃木大书桌、焦糖皮沙发、吉他音箱与手冲咖啡飘窗。',
    balconyStyle: 'walnut_bay',
    wallAccent: 'walnut_minimal_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x120f0d, sunColor: 0xffd8a4, sunInt: 1.44, sunDir: [108, 104, 60],
      hemiSky: 0xeee2d2, hemiGnd: 0x8e6646, hemiInt: 0.84,
      glowColor: 0xffb252, glowInt: 1.72, rimInt: 0.32, exp: 1.07, pixelMood: 'sunset',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'olive_plaster', floorStyle: 'dark_herringbone', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'vh_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#6b5e52' },
    ],
    defaultItems: [
      { id: 'vh_wall',  type: 'vinyl_hifi_wall',       x: -1.90, z: -2.14, rot: 0, wall: 'north' },
      { id: 'vh_desk',  type: 'walnut_executive_desk', x:  0.34, z: -2.01, rot: 0, wall: 'north', color: '#6b482e' },
      { id: 'vh_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#9c623c' },
      { id: 'vh_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'vh_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#7a5c44' },
      { id: 'vh_amp',   type: 'guitar_amp',            x:  2.36, z:  0.66, rot: -Math.PI * 0.5 },
      { id: 'vh_lamp',  type: 'study_lamp',            x:  2.36, z:  2.00, rot: 0 },
      { id: 'vh_plant', type: 'potted_plant',          x: -2.28, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'tech_gadget_den',
    name: '数码极客硬件发烧屋',
    badge: '数码硬件风',
    accent: '#48b8e8',
    previewBg: 'linear-gradient(135deg, #1b2430 0%, #3d5268 54%, #52c4ee 100%)',
    desc: '数码发烧友的梦幻装备室：背光数码硬件收藏墙（客制化机械键盘阵列/航拍无人机/复古微单镜头/VR头显/游戏掌机）、1.9m 超大双区学习桌、公路车架与潮流机甲熊。',
    balconyStyle: 'modern',
    wallAccent: 'esports_slat_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0d121a, sunColor: 0xeaf4ff, sunInt: 1.56, sunDir: [112, 122, 54],
      hemiSky: 0xdcebf8, hemiGnd: 0x7c8a98, hemiInt: 0.86,
      glowColor: 0x6ac8f8, glowInt: 1.48, rimInt: 0.34, exp: 1.06, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'charcoal_slate', floorStyle: 'cyber_grid_floor', windowStyle: 'curtain_glass', backWallFeature: 'neon_tube_lines', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'tg_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.12, d: 2.04, color: '#586472' },
    ],
    defaultItems: [
      { id: 'tg_wall',  type: 'tech_gadget_wall',  x: -1.94, z: -2.16, rot: 0, wall: 'north' },
      { id: 'tg_desk',  type: 'wide_study_desk',   x:  0.30, z: -2.00, rot: 0, wall: 'north', color: '#5a6674' },
      { id: 'tg_bike',  type: 'road_bike_rack',    x:  2.42, z:  0.62, rot: -Math.PI * 0.5, color: '#3b88c4' },
      { id: 'tg_chair', type: 'cozy_armchair',     x: -0.68, z:  1.76, rot: 3.04, color: '#4c5a68' },
      { id: 'tg_table', type: 'coffee_table',      x: -0.06, z:  0.62, rot: 0 },
      { id: 'tg_pouf',  type: 'book_stack_pouf',   x:  0.66, z:  1.74, rot: -2.85, color: '#3c78a8' },
      { id: 'tg_toy',   type: 'cool_designer_toy', x: -2.32, z:  2.00, rot: 0.65, color: '#2e6a9c' },
      { id: 'tg_lamp',  type: 'study_lamp',        x:  2.24, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'cyber_esports_den',
    name: '黑武士电竞书房',
    badge: '男生电竞风',
    accent: '#4cc8f0',
    previewBg: 'linear-gradient(135deg, #1b222c 0%, #3a4654 54%, #42b8e8 100%)',
    desc: '男生理想黑武士电竞卧室：深岩灰护墙板配胡桃木格栅与冰蓝氛围灯带、2.0m 双屏侧透水冷电竞桌+屏幕挂灯、极简深灰软床、真皮单人沙发茶几与机甲辉光管飘窗。',
    balconyStyle: 'esports_bay',
    wallAccent: 'esports_slat_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0b0f17, sunColor: 0xaec8ec, sunInt: 1.08, sunDir: [-98, 118, 56],
      hemiSky: 0x94aecf, hemiGnd: 0x5c4a3c, hemiInt: 0.74,
      glowColor: 0x6ec8ff, glowInt: 1.68, rimInt: 0.30, exp: 1.06, pixelMood: 'night',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'dark_acoustic_panel', floorStyle: 'rgb_edge_floor', windowStyle: 'curtain_glass', backWallFeature: 'nanoleaf_rgb', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ce_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#3b444f' },
    ],
    defaultItems: [
      { id: 'ce_bed',   type: 'cozy_bed',            x: -2.18, z: -1.36, rot: 0, wall: 'north', color: '#3b4a5c' },
      { id: 'ce_desk',  type: 'gaming_esports_desk', x:  0.24, z: -2.00, rot: 0, wall: 'north', color: '#46c8f4' },
      { id: 'ce_chair', type: 'cozy_armchair',       x: -0.68, z:  1.76, rot: 3.04, color: '#46505c' },
      { id: 'ce_table', type: 'coffee_table',        x: -0.06, z:  0.62, rot: 0 },
      { id: 'ce_pouf',  type: 'book_stack_pouf',     x:  0.66, z:  1.74, rot: -2.85, color: '#4c6478' },
      { id: 'ce_amp',   type: 'guitar_amp',          x:  2.36, z:  0.10, rot: -Math.PI * 0.5 },
      { id: 'ce_cat',   type: 'cat_bed',             x:  2.08, z:  1.72, rot: -0.35, color: '#4f5d6c' },
      { id: 'ce_plant', type: 'potted_plant',        x: -2.28, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'walnut_geek_study',
    name: '胡桃木质感大书房',
    badge: '男生桌搭风',
    accent: '#c48448',
    previewBg: 'linear-gradient(135deg, #2d2622 0%, #6d4c36 54%, #c98a52 100%)',
    desc: '百万桌搭同款男生质感卧室：深胡桃木地板配冷灰微水泥墙、1.85m 胡桃木大书桌（屏幕挂灯+复古监听音箱+折叠护眼台灯）、焦糖皮质沙发面向矮茶几、黑胶唱片机与手冲咖啡飘窗。',
    balconyStyle: 'walnut_bay',
    wallAccent: 'walnut_minimal_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x121010, sunColor: 0xffdeb2, sunInt: 1.48, sunDir: [110, 108, 58],
      hemiSky: 0xebe4d8, hemiGnd: 0x8f6b4e, hemiInt: 0.84,
      glowColor: 0xffb85c, glowInt: 1.62, rimInt: 0.32, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'modern_gray', floorStyle: 'dark_walnut', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'wg_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#645c54' },
    ],
    defaultItems: [
      { id: 'wg_bed',   type: 'cozy_bed',              x: -2.18, z: -1.36, rot: 0, wall: 'north', color: '#58665c' },
      { id: 'wg_desk',  type: 'walnut_executive_desk', x:  0.28, z: -2.01, rot: 0, wall: 'north', color: '#6b482e' },
      { id: 'wg_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#9c623c' },
      { id: 'wg_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'wg_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#7a5c44' },
      { id: 'wg_vinyl', type: 'vinyl_player',          x:  2.38, z:  0.68, rot: -Math.PI * 0.5 },
      { id: 'wg_lamp',  type: 'study_lamp',            x:  2.36, z:  2.00, rot: 0 },
      { id: 'wg_plant', type: 'potted_plant',          x: -2.28, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'wide_desk_scholar',
    name: '超大书桌沉浸学霸房',
    badge: '1.9m大书桌',
    accent: '#4a88b8',
    previewBg: 'linear-gradient(135deg, #e8e2d6 0%, #8ea8bc 54%, #c69866 100%)',
    desc: '专为爱大桌子的自习党打造：1.96m 超宽双区实木大书桌（左侧护眼长臂台灯+摊开教材，右侧27寸屏+屏幕挂灯+机械键盘）、清爽蓝灰落地软床与通透阳光阅读飘窗。',
    balconyStyle: 'walnut_bay',
    wallAccent: 'walnut_minimal_wall',
    lightingMood: {
      bg: 0x14171c, sunColor: 0xfff0d4, sunInt: 1.72, sunDir: [118, 122, 54],
      hemiSky: 0xf4f6f8, hemiGnd: 0xb69c80, hemiInt: 0.92,
      glowColor: 0xffd284, glowInt: 1.42, rimInt: 0.34, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'cream_microcement', floorStyle: 'oak_planks', windowStyle: 'wood_full', backWallFeature: 'gallery_rail', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ws_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#d4dce2' },
    ],
    defaultItems: [
      { id: 'ws_bed',   type: 'cozy_bed',        x: -2.18, z: -1.36, rot: 0, wall: 'north', color: '#587894' },
      { id: 'ws_desk',  type: 'wide_study_desk', x:  0.26, z: -2.00, rot: 0, wall: 'north', color: '#b88656' },
      { id: 'ws_chair', type: 'cozy_armchair',   x: -0.68, z:  1.76, rot: 3.04, color: '#c8d2da' },
      { id: 'ws_table', type: 'coffee_table',    x: -0.06, z:  0.62, rot: 0 },
      { id: 'ws_pouf',  type: 'book_stack_pouf', x:  0.66, z:  1.74, rot: -2.85, color: '#6c8aa2' },
      { id: 'ws_lamp',  type: 'study_lamp',      x:  2.36, z:  2.00, rot: 0 },
      { id: 'ws_cat',   type: 'cat_bed',         x:  2.26, z:  0.62, rot: -0.35 },
      { id: 'ws_plant', type: 'potted_plant',    x: -2.28, z:  2.02, rot: 0 },
    ],
  },
  {
    id: 'buaa_aerospace_loft',
    name: '北航硬核航模工坊',
    badge: '男生硬核风',
    accent: '#2f82c4',
    previewBg: 'linear-gradient(135deg, #1d334c 0%, #4b6e8e 54%, #d8e2ea 100%)',
    desc: '北航理工男生梦想私房：L型超大转角工程师书桌（主屏代码+侧翼翼型图纸与护眼长臂灯）、航宇蓝腰线与翼型蓝图挂板、深海蓝落地床、长征火箭与辉光管飘窗。',
    balconyStyle: 'modern',
    wallAccent: 'hangar_blueprint_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0d131c, sunColor: 0xf4f6fc, sunInt: 1.66, sunDir: [116, 126, 52],
      hemiSky: 0xe2eef8, hemiGnd: 0x8696a6, hemiInt: 0.90,
      glowColor: 0xffd082, glowInt: 1.38, rimInt: 0.34, exp: 1.06, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'navy_blueprint', floorStyle: 'aero_concrete', windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ba_rug', kind: 'rug', x: -0.14, z: 1.24, w: 3.12, d: 1.98, color: '#bcc6d0' },
    ],
    defaultItems: [
      { id: 'ba_bed',   type: 'cozy_bed',             x: -2.20, z: -1.36, rot: 0, wall: 'north', color: '#3b5c7c' },
      { id: 'ba_desk',  type: 'l_corner_workstation', x:  0.38, z: -2.00, rot: 0, wall: 'north', color: '#46586a' },
      { id: 'ba_chair', type: 'cozy_armchair',        x: -0.68, z:  1.76, rot: 3.04, color: '#586c80' },
      { id: 'ba_table', type: 'coffee_table',         x: -0.06, z:  0.64, rot: 0 },
      { id: 'ba_pouf',  type: 'book_stack_pouf',      x:  0.66, z:  1.74, rot: -2.85, color: '#3d6a92' },
      { id: 'ba_lamp',  type: 'study_lamp',           x:  2.36, z:  2.00, rot: 0 },
      { id: 'ba_plant', type: 'potted_plant',         x: -2.28, z:  2.02, rot: 0 },
      { id: 'ba_vase',  type: 'flower_vase',          x:  2.32, z:  0.64, rot: 0, flowerId: 'bluebell', vessel: 'vase' },
    ],
  },
  {
    id: 'whisper_cottage',
    name: '呓语小镇手作屋',
    badge: '呓语治愈风',
    accent: '#d8945e',
    previewBg: 'linear-gradient(135deg, #f6e7cf 0%, #d49866 54%, #7ea07c 100%)',
    desc: '《呓语小镇》式真实卧室尺度的治愈小家：星梦幔帐软床配暖灯床头柜、护眼长臂台灯书桌、满载软垫与绿植花瓶的阳光大飘窗、对坐沙发茶几与北墙实木入户门。',
    balconyStyle: 'bistro',
    wallAccent: 'whisper_wall',
    lightingMood: {
      bg: 0x17120f, sunColor: 0xffdfaa, sunInt: 1.56, sunDir: [110, 104, 62],
      hemiSky: 0xfff0d4, hemiGnd: 0xd09866, hemiInt: 0.90,
      glowColor: 0xffb858, glowInt: 1.72, rimInt: 0.34, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'herringbone', windowStyle: 'wood_full', backWallFeature: 'wainscot', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'wc_rug',  kind: 'rug',      x: -0.14, z:  1.22, w: 3.16, d: 2.04, color: '#eddac4' },
    ],
    defaultItems: [
      { id: 'wc_bed',   type: 'starry_canopy_bed',     x: -2.06, z: -1.37, rot: 0, wall: 'north', color: '#e6b8a2' },
      { id: 'wc_desk',  type: 'personal_desk',         x:  0.52, z: -2.04, rot: 0, wall: 'north' },
      { id: 'wc_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#efe3d2' },
      { id: 'wc_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'wc_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85 },
      { id: 'wc_plush', type: 'plushie_basket',        x: -2.28, z:  2.02, rot: 0.38 },
      { id: 'wc_cat',   type: 'cat_bed',               x:  2.12, z:  0.38, rot: -0.35 },
      { id: 'wc_lant',  type: 'lantern_floor_cluster', x:  2.14, z:  1.90, rot: -0.30 },
      { id: 'wc_vase',  type: 'flower_vase',           x:  2.38, z: -0.82, rot: 0, flowerId: 'begonia', vessel: 'vase' },
    ],
  },
  {
    id: 'magic_academy',
    name: '魔法学院星光阁',
    badge: '乌奇魔法风',
    accent: '#9a7ee6',
    previewBg: 'linear-gradient(135deg, #1b1636 0%, #523b7a 54%, #efb452 100%)',
    desc: '《乌奇魔法学院》式奇幻治愈私房：空中悬浮魔法烛火、星象挂毯、暖火壁炉、落地星梦软床配暖灯床头柜、对坐软糯会客区与望远镜魔药飘窗。',
    balconyStyle: 'stargaze',
    wallAccent: 'magic_wall',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0b0918, sunColor: 0x9ba8e8, sunInt: 0.80, sunDir: [-96, 118, 56],
      hemiSky: 0x8682ca, hemiGnd: 0x624644, hemiInt: 0.66,
      glowColor: 0xffb64e, glowInt: 2.18, rimInt: 0.28, exp: 1.05, pixelMood: 'night',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'oak_planks', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'ma_rug',  kind: 'rug',      x: -0.14, z:  1.22, w: 3.16, d: 2.04, color: '#5c527a' },
    ],
    defaultItems: [
      { id: 'ma_bed',    type: 'starry_canopy_bed',     x: -2.06, z: -1.37, rot: 0, wall: 'north', color: '#5a5082' },
      { id: 'ma_hearth', type: 'hearth_fireplace',      x:  0.34, z: -2.15, rot: 0, wall: 'north' },
      { id: 'ma_chair',  type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#7c6496' },
      { id: 'ma_table',  type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'ma_pouf',   type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#d89a56' },
      { id: 'ma_cat',    type: 'cat_bed',               x:  2.10, z:  0.42, rot: -0.35, color: '#6b6288' },
      { id: 'ma_plush',  type: 'plushie_basket',        x: -2.26, z:  2.04, rot:  0.40 },
      { id: 'ma_lant',   type: 'lantern_floor_cluster', x:  2.14, z:  1.90, rot: -0.40, color: '#8a76b4' },
      { id: 'ma_vase',   type: 'flower_vase',           x:  2.38, z: -0.82, rot: 0, flowerId: 'lavender', vessel: 'vase' },
    ],
  },
  {
    id: 'cozy_wood_home',
    name: '原木治愈小家',
    badge: '原木动森风',
    accent: '#d89a5a',
    previewBg: 'linear-gradient(135deg, #f3e2c6 0%, #c89460 54%, #7e9b76 100%)',
    desc: '《动物之森》般满满生活感的暖木卧室：原木暖灯软床、护眼台灯书桌、零遮挡通透阳光飘窗、对坐沙发茶几、玩偶篮与橘猫。',
    balconyStyle: 'bistro',
    wallAccent: 'cozy_ledge',
    lightingMood: {
      bg: 0x161210, sunColor: 0xffe4b2, sunInt: 1.62, sunDir: [112, 108, 62],
      hemiSky: 0xfff0d4, hemiGnd: 0xd09e6c, hemiInt: 0.92,
      glowColor: 0xffba5c, glowInt: 1.66, rimInt: 0.34, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'herringbone', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'cw_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#ebd9c2' },
    ],
    defaultItems: [
      { id: 'cw_bed',   type: 'cozy_bed',              x: -2.06, z: -1.36, rot: 0, wall: 'north' },
      { id: 'cw_desk',  type: 'personal_desk',         x:  0.52, z: -2.04, rot: 0, wall: 'north' },
      { id: 'cw_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04 },
      { id: 'cw_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'cw_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85 },
      { id: 'cw_cat',   type: 'cat_bed',               x:  2.12, z:  0.38, rot: -0.30 },
      { id: 'cw_plush', type: 'plushie_basket',        x: -2.28, z:  2.02, rot: 0.32 },
      { id: 'cw_lant',  type: 'lantern_floor_cluster', x:  2.14, z:  1.90, rot: -0.30 },
      { id: 'cw_vase',  type: 'flower_vase',           x:  2.38, z: -0.82, rot: 0, flowerId: 'tulip', vessel: 'vase' },
    ],
  },
  {
    id: 'cream_atelier',
    name: '奶油法式画室',
    badge: '法式奶油风',
    accent: '#e2a2a8',
    previewBg: 'linear-gradient(135deg, #f8eee2 0%, #e4b8be 54%, #cfa478 100%)',
    desc: '浪漫细腻的法式奶油卧室画室：星梦幔帐软床、香薰壁炉、迎光水彩画架、颜料推车、对坐奶油沙发茶几与玫瑰花大飘窗。',
    balconyStyle: 'bistro',
    wallAccent: 'french_gallery',
    lightingMood: {
      bg: 0x1a1618, sunColor: 0xffeed0, sunInt: 1.72, sunDir: [124, 118, 50],
      hemiSky: 0xfff6ea, hemiGnd: 0xdab8a0, hemiInt: 0.96,
      glowColor: 0xffcc88, glowInt: 1.54, rimInt: 0.36, exp: 1.08, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'sandstone', floorStyle: 'herringbone', windowStyle: 'classic_grid', backWallFeature: 'wainscot', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'ca_rug', kind: 'rug', x: 0.16, z: 1.22, w: 3.04, d: 2.04, color: '#f0dfd2' },
    ],
    defaultItems: [
      { id: 'ca_bed',    type: 'starry_canopy_bed',     x: -2.06, z: -1.37, rot: 0, wall: 'north', color: '#e6b8b8' },
      { id: 'ca_hearth', type: 'hearth_fireplace',      x:  0.48, z: -2.15, rot: 0, wall: 'north' },
      { id: 'ca_easel',  type: 'easel',                 x:  2.14, z: -0.22, rot: -0.82 },
      { id: 'ca_cart',   type: 'paint_cart',            x:  2.24, z:  0.86, rot: -0.20 },
      { id: 'ca_chair',  type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#f4e4e6' },
      { id: 'ca_table',  type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'ca_pouf',   type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#e8c4b8' },
      { id: 'ca_plush',  type: 'plushie_basket',        x: -2.26, z:  2.02, rot:  0.35 },
      { id: 'ca_lant',   type: 'lantern_floor_cluster', x:  2.14, z:  2.00, rot: -0.30 },
    ],
  },
  {
    id: 'kyoto_tatami',
    name: '京都和风茶居',
    badge: '京都禅意风',
    accent: '#c48c4e',
    previewBg: 'linear-gradient(135deg, #3c2e22 0%, #a87b4c 54%, #769470 100%)',
    desc: '黄昏暖灯下的静谧京都栖居：落地和风软床配暖灯床头柜、护眼台灯书桌、中央和风矮茶席、松柏盆景与茶具盆栽飘窗。',
    balconyStyle: 'zen',
    wallAccent: 'kyoto_scroll',
    lightingMood: {
      bg: 0x18130e, sunColor: 0xffc684, sunInt: 1.26, sunDir: [-108, 86, 62],
      hemiSky: 0xffe4bc, hemiGnd: 0xb68658, hemiInt: 0.84,
      glowColor: 0xffb24c, glowInt: 1.88, rimInt: 0.28, exp: 1.05, pixelMood: 'sunset',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'tatami_warm', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'zen_bamboo' },
    defaultZones: [
      { id: 'kt_rug',  kind: 'rug',      x:  0.10, z:  1.28, w: 3.10, d: 1.92, color: '#d4c8a6' },
    ],
    defaultItems: [
      { id: 'kt_bed',    type: 'cozy_bed',              x: -2.06, z: -1.36, rot: 0, wall: 'north', color: '#7a9484' },
      { id: 'kt_desk',   type: 'personal_desk',         x:  0.52, z: -2.04, rot: 0, wall: 'north', color: '#7a9484' },
      { id: 'kt_tea',    type: 'tea_chabudai',          x: -0.18, z:  0.84, rot: 0 },
      { id: 'kt_cat',    type: 'cat_bed',               x:  2.10, z:  0.46, rot: -0.30, color: '#8c9e8a' },
      { id: 'kt_pouf',   type: 'book_stack_pouf',       x: -0.18, z:  1.98, rot: 3.14, color: '#849e88' },
      { id: 'kt_bonsai', type: 'bonsai_tree',           x: -2.18, z:  1.92, rot: 0 },
      { id: 'kt_lant1',  type: 'lantern_floor_cluster', x:  2.12, z:  1.92, rot: -0.20, color: '#849e88' },
      { id: 'kt_vase',   type: 'flower_pot',            x:  2.36, z: -0.96, rot: 0, flowerId: 'begonia', vessel: 'pot' },
    ],
  },
  {
    id: 'starry_loft',
    name: '星空阁楼书房',
    badge: '星夜治愈风',
    accent: '#7c96e0',
    previewBg: 'linear-gradient(135deg, #1b2442 0%, #4b5c8c 54%, #e8a856 100%)',
    desc: '静谧星夜与壁炉暖火交织的秘密阁楼卧室：星梦幔帐软床、燃烧壁炉、对坐沙发茶几、暖光纸灯与观星望远镜飘窗。',
    balconyStyle: 'stargaze',
    wallAccent: 'starry_fairy',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x090c18, sunColor: 0x8eaee2, sunInt: 0.84, sunDir: [-96, 118, 56],
      hemiSky: 0x7c96ca, hemiGnd: 0x5c4638, hemiInt: 0.64,
      glowColor: 0xffb24c, glowInt: 2.12, rimInt: 0.24, exp: 1.04, pixelMood: 'night',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'oak_planks', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'sl_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#6b6884' },
    ],
    defaultItems: [
      { id: 'sl_bed',    type: 'starry_canopy_bed',     x: -2.06, z: -1.37, rot: 0, wall: 'north', color: '#586c8e' },
      { id: 'sl_hearth', type: 'hearth_fireplace',      x:  0.48, z: -2.15, rot: 0, wall: 'north' },
      { id: 'sl_chair',  type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#8a92b0' },
      { id: 'sl_table',  type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'sl_pouf',   type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#d89a56' },
      { id: 'sl_cat',    type: 'cat_bed',               x:  2.10, z:  0.42, rot: -0.30 },
      { id: 'sl_plush',  type: 'plushie_basket',        x: -2.26, z:  2.04, rot:  0.30 },
      { id: 'sl_lant',   type: 'lantern_floor_cluster', x:  2.14, z:  1.90, rot: -0.30 },
      { id: 'sl_lamp',   type: 'study_lamp',            x:  2.38, z: -0.82, rot: 0 },
    ],
  },
  {
    id: 'sunlit_greenhouse',
    name: '森系阳光花房',
    badge: '森系花房风',
    accent: '#68a472',
    previewBg: 'linear-gradient(135deg, #d8ead8 0%, #6ea478 54%, #d8b46c 100%)',
    desc: '被繁茂绿植与晨光拥抱的植物系卧室：豆沙绿灰泥墙、空中垂藤花架、护眼台灯书桌、通透绿植大飘窗、对坐沙发与猫爬架。',
    balconyStyle: 'bistro',
    wallAccent: 'botanical_vine',
    lightingMood: {
      bg: 0x101916, sunColor: 0xfff3d4, sunInt: 1.72, sunDir: [122, 126, 48],
      hemiSky: 0xecf9ee, hemiGnd: 0x9ab892, hemiInt: 0.94,
      glowColor: 0xffcf72, glowInt: 1.48, rimInt: 0.36, exp: 1.07, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'sage_plaster', floorStyle: 'oak_planks', windowStyle: 'wood_full', backWallFeature: 'none', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'sg_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#dce4d2' },
    ],
    defaultItems: [
      { id: 'sg_bed',   type: 'cozy_bed',              x: -2.06, z: -1.36, rot: 0, wall: 'north', color: '#86ab8c' },
      { id: 'sg_desk',  type: 'personal_desk',         x:  0.52, z: -2.04, rot: 0, wall: 'north', color: '#5c9468' },
      { id: 'sg_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#e6eee2' },
      { id: 'sg_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'sg_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#dfa944' },
      { id: 'sg_cat',   type: 'cat_tree',              x: -2.26, z:  1.96, rot: 0.25 },
      { id: 'sg_plush', type: 'plushie_basket',        x:  2.28, z:  0.66, rot: -0.20 },
      { id: 'sg_lant',  type: 'lantern_floor_cluster', x:  2.30, z:  1.98, rot: -0.30 },
      { id: 'sg_vase',  type: 'flower_pot',            x:  2.42, z: -0.32, rot: 0, flowerId: 'sunflower', vessel: 'pot' },
    ],
  },
  {
    id: 'otaku_room',
    name: '二次元秘密基地',
    badge: '手办收藏室',
    accent: '#e284a8',
    previewBg: 'linear-gradient(135deg, #f2d8df 0%, #a896d4 54%, #6cb8dc 100%)',
    desc: '暮色粉紫梦幻氛围灯下的收藏家卧室：星梦幔帐软床、靠墙漫画展柜、对坐会客沙发、玩偶篮、橘猫与毛绒立牌飘窗。',
    balconyStyle: 'pastel',
    wallAccent: 'otaku_fairy',
    lightingMood: {
      bg: 0x14101e, sunColor: 0xf4d2e8, sunInt: 1.24, sunDir: [104, 112, 54],
      hemiSky: 0xded4f4, hemiGnd: 0x8e7294, hemiInt: 0.82,
      glowColor: 0xffb8d4, glowInt: 1.78, rimInt: 0.30, exp: 1.06, pixelMood: 'sunset',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'sandstone', floorStyle: 'tatami_warm', windowStyle: 'wood_full', backWallFeature: 'none', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'ot_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#ead4da' },
    ],
    defaultItems: [
      { id: 'ot_bed',   type: 'starry_canopy_bed',     x: -2.06, z: -1.37, rot: 0, wall: 'north', color: '#e298b2' },
      { id: 'ot_manga', type: 'otaku_wall_shelf',      x:  0.48, z: -2.22, rot: 0, wall: 'north' },
      { id: 'ot_chair', type: 'cozy_armchair',         x: -0.68, z:  1.76, rot: 3.04, color: '#f4dce6' },
      { id: 'ot_table', type: 'coffee_table',          x: -0.06, z:  0.62, rot: 0 },
      { id: 'ot_pouf',  type: 'book_stack_pouf',       x:  0.66, z:  1.74, rot: -2.85, color: '#a896d4' },
      { id: 'ot_cat',   type: 'cat_bed',               x:  2.10, z:  0.42, rot: -0.25 },
      { id: 'ot_plush', type: 'plushie_basket',        x: -2.26, z:  2.04, rot:  0.25 },
      { id: 'ot_lant',  type: 'lantern_floor_cluster', x:  2.14, z:  1.90, rot: -0.30 },
      { id: 'ot_vase',  type: 'flower_vase',           x:  2.38, z: -0.82, rot: 0, flowerId: 'tulip', vessel: 'vase' },
    ],
  },
  {
    id: 'geek_station',
    name: '极客红砖工坊',
    badge: '工业红砖风',
    accent: '#e8a23a',
    previewBg: 'linear-gradient(135deg, #222a38 0%, #9b5e46 54%, #4cc8f0 100%)',
    desc: '深夜红砖与暖光反差拉满的工业风卧室：靠实墙三屏水冷主机桌、深灰软床、火箭辉光管飘窗、音箱吉他与对坐会客角。',
    balconyStyle: 'modern',
    wallAccent: 'geek_pegboard',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0b0e16, sunColor: 0xa0bce4, sunInt: 0.94, sunDir: [-102, 116, 52],
      hemiSky: 0x8ca4c8, hemiGnd: 0x624b3d, hemiInt: 0.68,
      glowColor: 0xffb452, glowInt: 1.92, rimInt: 0.28, exp: 1.05, pixelMood: 'night',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'brick_red', floorStyle: 'slate_tile', windowStyle: 'classic_grid', backWallFeature: 'pixel_eq_bars', gardenStyle: 'trees' },
    defaultZones: [
      { id: 'gk_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#55606c' },
    ],
    defaultItems: [
      { id: 'gk_bed',   type: 'cozy_bed',         x: -2.18, z: -1.36, rot: 0, wall: 'north', color: '#4c5c6e' },
      { id: 'gk_rig',   type: 'geek_rig',         x:  0.24, z: -2.00, rot: 0, wall: 'north' },
      { id: 'gk_chair', type: 'cozy_armchair',    x: -0.68, z:  1.76, rot: 3.04, color: '#6b7582' },
      { id: 'gk_table', type: 'coffee_table',     x: -0.06, z:  0.62, rot: 0 },
      { id: 'gk_pouf',  type: 'book_stack_pouf',  x:  0.66, z:  1.74, rot: -2.85, color: '#d88c48' },
      { id: 'gk_lamp',  type: 'study_lamp',       x: -2.26, z:  1.96, rot: 0 },
      { id: 'gk_amp',   type: 'guitar_amp',       x:  2.36, z:  0.10, rot: -Math.PI * 0.5 },
      { id: 'gk_cat',   type: 'cat_bed',          x:  2.08, z:  1.72, rot: -0.25 },
    ],
  },
  {
    id: 'research_lab',
    name: '精密科研私塾',
    badge: '精密科研风',
    accent: '#4aa8dc',
    previewBg: 'linear-gradient(135deg, #2d4c66 0%, #5c84a4 54%, #cfd8df 100%)',
    desc: '通透落地幕墙与水磨石地的个人科研小间：靠墙显微示波实验台、护眼台灯论文书桌、无遮挡全景采光飘窗与对坐沙发。',
    balconyStyle: 'modern',
    wallAccent: 'aero_chart',
    doorTheme: 'dark_cool',
    lightingMood: {
      bg: 0x0e141c, sunColor: 0xfff6e6, sunInt: 1.82, sunDir: [118, 128, 52],
      hemiSky: 0xeaf4fc, hemiGnd: 0x9aa6b4, hemiInt: 0.94,
      glowColor: 0xffd288, glowInt: 1.30, rimInt: 0.34, exp: 1.06, pixelMood: 'day',
    },
    defaultShell: { spaceMode: 'indoor', wallStyle: 'modern_gray', floorStyle: 'aero_concrete', windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'rl_rug', kind: 'rug', x: -0.14, z: 1.22, w: 3.16, d: 2.04, color: '#cbd4dc' },
    ],
    defaultItems: [
      { id: 'rl_bench', type: 'lab_bench',        x: -1.88, z: -2.00, rot: 0, wall: 'north' },
      { id: 'rl_desk',  type: 'personal_desk',    x:  0.42, z: -2.04, rot: 0, wall: 'north', color: '#4c789a' },
      { id: 'rl_chair', type: 'cozy_armchair',    x: -0.68, z:  1.76, rot: 3.04, color: '#9eb2c2' },
      { id: 'rl_table', type: 'coffee_table',     x: -0.06, z:  0.62, rot: 0 },
      { id: 'rl_pouf',  type: 'book_stack_pouf',  x:  0.66, z:  1.74, rot: -2.85, color: '#58829a' },
      { id: 'rl_plant', type: 'potted_plant',     x: -2.28, z:  2.02, rot: 0 },
      { id: 'rl_lamp',  type: 'study_lamp',       x:  2.34, z:  2.00, rot: 0 },
      { id: 'rl_vase',  type: 'flower_vase',      x:  2.38, z:  0.64, rot: 0, flowerId: 'bluebell', vessel: 'vase' },
    ],
  },
];

// 将按真实卧室尺度 XS (6.0×5.0m) 编排的个人小屋主题严丝合缝贴墙自适应至 S (7.6×6.2m) / M (9.2×7.4m)：
// 全部新增靠墙高柜严格只沿北实墙排列（绝不挡西侧采光窗！），并自动避让东北角实木入户门玄关！
export function adaptCabinTemplateToTier(tpl, tierId = 'XS') {
  if (!tpl) return { items: [], zones: [] };
  const tier = getRoomSizeTier(tierId || 'XS', 'cabin');
  const baseW = 6.0, baseD = 5.0;
  const W = tier.w, D = tier.d;
  const dx = Math.max(0, (W - baseW) * 0.5);
  const dz = Math.max(0, (D - baseD) * 0.5);
  const scaleX = W / baseW;
  const scaleZ = D / baseD;
  const doorLeftLimit = W * 0.5 - 1.62; // 东北角实木入户门框与门扇内开净空区左边界

  const flushNorthZ = (type) => +(-D * 0.5 + (FURN_BACK_OFFSET[type] || 0.34) + WALL_FLUSH_PAD).toFixed(2);

  const items = (tpl.defaultItems || []).map((it) => {
    const out = { ...it };
    const wallTag = it.wall || null;
    delete out.wall;
    let nx = Number(it.x) || 0;
    let nz = Number(it.z) || 0;

    if (wallTag === 'north') {
      nz = flushNorthZ(it.type);
      // 升级至 S/M 时，把北墙中位书桌/壁炉顺势左移，在它与入户门之间腾出宽敞的北实墙位供新增高柜 0mm 贴墙！
      if (dx > 0.05) {
        if (nx <= -1.1) {
          nx = nx - dx;
        } else {
          nx = Math.max(-W * 0.5 + 3.28, nx - dx * 0.90);
        }
      }
    } else if (dx > 0.05 || dz > 0.05) {
      if (nx >= 1.8) nx = nx + dx * 0.76;
      else if (nx <= -1.6) nx = nx - dx * 0.52;
      else nx = nx * (1 + (scaleX - 1) * 0.48);
      if (nz >= 1.8) nz = nz + dz * 0.72;
      else nz = nz * (1 + (scaleZ - 1) * 0.45);
    }

    const padEdge = it.type === 'cat_bed' ? 0.86 : (it.type === 'lantern_floor_cluster' ? 0.62 : 0.24);
    const limX = W * 0.5 - padEdge;
    const limZ = D * 0.5 - padEdge;
    out.x = +Math.max(-limX, Math.min(limX, nx)).toFixed(2);
    out.z = +Math.max(-limZ, Math.min(limZ, nz)).toFixed(2);
    return out;
  });

  // S (7.6×6.2m) / M (9.2×7.4m) 升级户型只在北实墙增设 0mm 贴墙高精家具 + 室内低矮点缀，西侧窗前永远保持 100% 通透采光！
  if (dx >= 0.75) {
    // 依据北墙书桌右缘与东北门框左侧实时计算安全空位，杜绝 S/M 升级时新增高柜与宽书桌/门扇冲突！
    const deskHalfByType = {
      gaming_esports_desk: 1.04, wide_study_desk: 1.00, walnut_executive_desk: 0.96,
      l_corner_workstation: 0.96, geek_rig: 1.00, personal_desk: 0.74, hearth_fireplace: 0.94,
      otaku_wall_shelf: 0.74,
    };
    const extraHalfByType = {
      tech_gadget_wall: 0.96, giant_mecha_showcase: 1.00, bookshelf: 0.98, vinyl_hifi_wall: 0.98,
      mini_kitchen_bar: 0.86, wood_arch_shelf: 0.68, potion_apothecary: 0.80,
      plant_sun_shelf: 0.64, figure_showcase: 0.64, server_rack: 0.52,
    };
    const northCenterMaxX = items
      .filter((p) => (p.z || 0) < -D * 0.5 + 1.3 && (p.x || 0) > -1.3)
      .reduce((mx, p) => Math.max(mx, (p.x || 0) + (deskHalfByType[p.type] || 0.78)), -W * 0.5 + 2.5);
    const slotLeft = northCenterMaxX + 0.14;
    const slotRight = doorLeftLimit - 0.14;
    const slotW = slotRight - slotLeft;
    const pickBayExtra = (id, preferredType, compactType) => {
      const prefHalf = extraHalfByType[preferredType] || 0.75;
      const useType = (slotW >= prefHalf * 2.0) ? preferredType : compactType;
      const hw = extraHalfByType[useType] || 0.64;
      const bx = +Math.min(slotRight - hw, Math.max(slotLeft + hw, (slotLeft + slotRight) * 0.5)).toFixed(2);
      return { id, type: useType, x: bx, z: flushNorthZ(useType), rot: 0 };
    };
    const extraByTpl = {
      collector_hobby_den: [
        pickBayExtra('ch_ex_tech', 'tech_gadget_wall', 'figure_showcase'),
      ],
      street_sport_loft: [
        pickBayExtra('ss_ex_show', 'giant_mecha_showcase', 'figure_showcase'),
      ],
      vinyl_hifi_den: [
        pickBayExtra('vh_ex_shelf', 'bookshelf', 'wood_arch_shelf'),
      ],
      tech_gadget_den: [
        pickBayExtra('tg_ex_show', 'giant_mecha_showcase', 'figure_showcase'),
      ],
      cyber_esports_den: [
        pickBayExtra('ce_ex_fig', 'giant_mecha_showcase', 'figure_showcase'),
      ],
      walnut_geek_study: [
        pickBayExtra('wg_ex_vinyl', 'vinyl_hifi_wall', 'wood_arch_shelf'),
      ],
      wide_desk_scholar: [
        pickBayExtra('ws_ex_shelf', 'bookshelf', 'wood_arch_shelf'),
      ],
      buaa_aerospace_loft: [
        pickBayExtra('ba_ex_tech', 'tech_gadget_wall', 'server_rack'),
      ],
      whisper_cottage: [
        pickBayExtra('wc_ex_kitch', 'mini_kitchen_bar', 'wood_arch_shelf'),
        { id: 'wc_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      magic_academy: [
        pickBayExtra('ma_ex_pot1', 'potion_apothecary', 'wood_arch_shelf'),
        { id: 'ma_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      cozy_wood_home: [
        pickBayExtra('cw_ex_kitch', 'mini_kitchen_bar', 'wood_arch_shelf'),
        { id: 'cw_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      cream_atelier: [
        pickBayExtra('ca_ex_arch', 'wood_arch_shelf', 'wood_arch_shelf'),
        { id: 'ca_ex_vase',   type: 'flower_vase',       x: +(0.35).toFixed(2), z: +(D * 0.5 - 0.58).toFixed(2), rot: 0, flowerId: 'begonia', vessel: 'vase' },
      ],
      kyoto_tatami: [
        pickBayExtra('kt_ex_arch', 'wood_arch_shelf', 'wood_arch_shelf'),
        { id: 'kt_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      starry_loft: [
        pickBayExtra('sl_ex_shelf', 'wood_arch_shelf', 'wood_arch_shelf'),
        { id: 'sl_ex_vase',   type: 'flower_vase',       x: +(0.35).toFixed(2), z: +(D * 0.5 - 0.58).toFixed(2), rot: 0, flowerId: 'lavender', vessel: 'vase' },
      ],
      sunlit_greenhouse: [
        pickBayExtra('sg_ex_plant', 'plant_sun_shelf', 'plant_sun_shelf'),
        { id: 'sg_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      otaku_room: [
        pickBayExtra('ot_ex_fig', 'figure_showcase', 'figure_showcase'),
        { id: 'ot_ex_lamp',   type: 'study_lamp',        x: +(-W * 0.5 + 1.15).toFixed(2), z: +(D * 0.5 - 0.68).toFixed(2), rot: 0 },
      ],
      geek_station: [
        pickBayExtra('gk_ex_rack', 'server_rack', 'server_rack'),
      ],
      research_lab: [
        pickBayExtra('rl_ex_kitch', 'mini_kitchen_bar', 'wood_arch_shelf'),
      ],
    };
    const extras = extraByTpl[tpl.id] || [];
    for (const ex of extras) {
      const clash = items.some((p) => Math.hypot((p.x || 0) - ex.x, (p.z || 0) - ex.z) < 1.15);
      if (!clash) items.push({ ...ex });
    }
  }

  const zones = (tpl.defaultZones || []).map((z) => {
    const out = { ...z };
    if (z.kind === 'platform') {
      out.w = +((Number(z.w) || 2.36) + (dx >= 0.75 ? 0.36 : 0)).toFixed(2);
      out.d = +((Number(z.d) || 2.28) + (dz >= 0.55 ? 0.24 : 0)).toFixed(2);
      out.x = +(-W * 0.5 + out.w * 0.5 + 0.04).toFixed(2);
      out.z = +(-D * 0.5 + out.d * 0.5 + 0.04).toFixed(2);
    } else if (dx > 0.05 || dz > 0.05) {
      out.w = +Math.min(W - 2.4, (Number(z.w) || 3.1) * (1 + (scaleX - 1) * 0.70)).toFixed(2);
      out.d = +Math.min(D - 2.5, (Number(z.d) || 1.96) * (1 + (scaleZ - 1) * 0.68)).toFixed(2);
      out.x = +((Number(z.x) || 0) * (1 + (scaleX - 1) * 0.36)).toFixed(2);
      out.z = +((Number(z.z) || 0) * (1 + (scaleZ - 1) * 0.45)).toFixed(2);
    }
    return out;
  });

  return { items, zones };
}

// 个人小屋成长户型档位（开局统一为真实卧室尺度 XS 6.0×5.0m=30格；通过整理打卡/装修升级解锁 S/M，最高封顶 9.2×7.4m）
export const CABIN_SIZE_TIERS = [
  { id: 'XS', name: 'XS 温馨卧室', grid: '6.0×5.0m · 30格', w: 6.0, d: 5.0, area: 30, minLevel: 1, minExp: 0,   camBaseH: 9.8,  camMinW: 11.4, cabinOnly: true, desc: '开通即享 30 格温馨卧室（升至 Lv.2 解锁 S 舒适一居）' },
  { id: 'S',  name: 'S 舒适一居',  grid: '7.6×6.2m · 47格', w: 7.6, d: 6.2, area: 47, minLevel: 2, minExp: 100, camBaseH: 11.8, camMinW: 14.0, desc: '小屋升至 Lv.2 解锁 47 格舒适一居（升至 Lv.3 解锁 M）' },
  { id: 'M',  name: 'M 梦想大居',  grid: '9.2×7.4m · 68格', w: 9.2, d: 7.4, area: 68, minLevel: 3, minExp: 260, camBaseH: 13.8, camMinW: 16.6, desc: '小屋升至 Lv.3 解锁 68 格个人小屋最大上限' },
];

export function computeCabinLandProgress(currentTierRaw, levelRaw = 1, expRaw = 0, checkedInToday = false) {
  const curId = String(currentTierRaw || 'XS').trim().toUpperCase();
  const curIdx0 = CABIN_SIZE_TIERS.findIndex((t) => t.id === curId);
  const curIdx = curIdx0 >= 0 ? curIdx0 : 0;
  const curTier = CABIN_SIZE_TIERS[curIdx];
  const exp = Math.max(0, Math.floor(Number(expRaw) || 0));
  let expLevel = 1;
  for (const t of CABIN_SIZE_TIERS) {
    if (exp >= t.minExp) expLevel = t.minLevel;
  }
  const level = Math.max(curTier.minLevel, Math.max(1, Math.floor(Number(levelRaw) || 1)), expLevel);
  let unlockedIdx = curIdx;
  for (let i = 0; i < CABIN_SIZE_TIERS.length; i++) {
    if (level >= CABIN_SIZE_TIERS[i].minLevel && i > unlockedIdx) unlockedIdx = i;
  }
  const nextObj = curIdx < CABIN_SIZE_TIERS.length - 1 ? CABIN_SIZE_TIERS[curIdx + 1] : null;
  const nextLvObj = CABIN_SIZE_TIERS.find((t) => t.minLevel === level + 1) || null;
  const curLvObj = CABIN_SIZE_TIERS.find((t) => t.minLevel === level) || CABIN_SIZE_TIERS[0];
  const upgradeOptions = [];
  for (let i = curIdx + 1; i <= unlockedIdx; i++) {
    const t = CABIN_SIZE_TIERS[i];
    upgradeOptions.push({ id: t.id, label: t.name, grid: t.grid, area: t.area, minLevel: t.minLevel });
  }
  const maxObj = CABIN_SIZE_TIERS[CABIN_SIZE_TIERS.length - 1];
  return {
    currentTier: curTier.id,
    currentLabel: curTier.name,
    currentGrid: curTier.grid,
    currentArea: curTier.area,
    level,
    maxLevel: maxObj.minLevel,
    exp,
    curLevelExp: curLvObj.minExp,
    nextLevelExp: nextLvObj ? nextLvObj.minExp : maxObj.minExp,
    needMoreExp: nextLvObj ? Math.max(0, nextLvObj.minExp - exp) : 0,
    checkedInToday: Boolean(checkedInToday),
    unlockedTier: CABIN_SIZE_TIERS[unlockedIdx].id,
    unlockedLabel: CABIN_SIZE_TIERS[unlockedIdx].name,
    nextTier: nextObj ? nextObj.id : null,
    nextLabel: nextObj ? nextObj.name : null,
    nextGrid: nextObj ? nextObj.grid : null,
    nextMinLevel: nextObj ? nextObj.minLevel : null,
    canUpgrade: upgradeOptions.length > 0,
    isMaxTier: curIdx >= CABIN_SIZE_TIERS.length - 1,
    maxTier: maxObj.id,
    maxGrid: maxObj.grid,
    upgradeOptions,
    tiers: CABIN_SIZE_TIERS.map((t, idx) => ({
      id: t.id,
      label: t.name,
      grid: t.grid,
      area: t.area,
      minLevel: t.minLevel,
      minExp: t.minExp,
      unlocked: idx <= unlockedIdx,
      isCurrent: idx === curIdx,
    })),
  };
}

// 标准化单位地块档位（1m×1m 网格：社团分到的地块格子有上限，公共大厅最高 XL 20×16m=320格；个人小屋独立走 CABIN_SIZE_TIERS XS/S/M）
export const ROOM_SIZE_TIERS = [
  { id: 'S',  name: 'S 精巧地块',  grid: '12×10m · 120格', w: 12.0, d: 10.0, area: 120, minMembers: 1,  camBaseH: 18.0, camMinW: 22.0, desc: '建社即享 120 格初始公共地（满 5 人解锁 M）' },
  { id: 'M',  name: 'M 标准地块',  grid: '14×11m · 154格', w: 14.0, d: 11.0, area: 154, minMembers: 5,  camBaseH: 19.8, camMinW: 24.4, desc: '成员满 5 人解锁 154 格标准公共地（满 15 人解锁 L）' },
  { id: 'L',  name: 'L 宽敞地块',  grid: '16×13m · 208格', w: 16.0, d: 13.0, area: 208, minMembers: 15, camBaseH: 22.6, camMinW: 28.0, hallOnly: true, desc: '成员满 15 人解锁 208 格宽敞大厅（满 30 人封顶 XL）' },
  { id: 'XL', name: 'XL 最大地块', grid: '20×16m · 320格', w: 20.0, d: 16.0, area: 320, minMembers: 30, camBaseH: 26.8, camMinW: 33.4, hallOnly: true, desc: '成员满 30 人解锁 320 格公共地最大上限' },
];

export function computeHallLandProgress(currentTierRaw, memberCountRaw) {
  const memberCount = Math.max(1, Math.floor(Number(memberCountRaw) || 1));
  const curTier = getRoomSizeTier(currentTierRaw || 'S');
  const curIdx = ROOM_SIZE_TIERS.findIndex((t) => t.id === curTier.id);
  let unlockedIdx = 0;
  for (let i = 0; i < ROOM_SIZE_TIERS.length; i++) {
    if (memberCount >= ROOM_SIZE_TIERS[i].minMembers) unlockedIdx = i;
  }
  const nextObj = curIdx < ROOM_SIZE_TIERS.length - 1 ? ROOM_SIZE_TIERS[curIdx + 1] : null;
  const upgradeOptions = [];
  for (let i = curIdx + 1; i <= unlockedIdx; i++) {
    const t = ROOM_SIZE_TIERS[i];
    upgradeOptions.push({ id: t.id, label: t.name, grid: t.grid, area: t.area, minMembers: t.minMembers });
  }
  const maxObj = ROOM_SIZE_TIERS[ROOM_SIZE_TIERS.length - 1];
  return {
    currentTier: curTier.id,
    currentLabel: curTier.name,
    currentGrid: curTier.grid,
    currentArea: curTier.area,
    memberCount,
    unlockedTier: ROOM_SIZE_TIERS[unlockedIdx].id,
    unlockedLabel: ROOM_SIZE_TIERS[unlockedIdx].name,
    nextTier: nextObj ? nextObj.id : null,
    nextLabel: nextObj ? nextObj.name : null,
    nextGrid: nextObj ? nextObj.grid : null,
    nextMinMembers: nextObj ? nextObj.minMembers : null,
    needMoreMembers: nextObj ? Math.max(0, nextObj.minMembers - memberCount) : 0,
    canUpgrade: upgradeOptions.length > 0,
    isMaxTier: curIdx >= ROOM_SIZE_TIERS.length - 1,
    maxTier: maxObj.id,
    maxGrid: maxObj.grid,
    upgradeOptions,
    tiers: ROOM_SIZE_TIERS.map((t, idx) => ({
      id: t.id,
      label: t.name,
      grid: t.grid,
      area: t.area,
      minMembers: t.minMembers,
      unlocked: idx <= unlockedIdx,
      isCurrent: idx === curIdx,
    })),
  };
}

export function getRoomSizeTier(id, roomKind = 'hall') {
  const k = String(id || (roomKind === 'cabin' ? 'XS' : 'M')).trim().toUpperCase();
  if (roomKind === 'cabin' || k === 'XS') {
    return CABIN_SIZE_TIERS.find((t) => t.id === k) || CABIN_SIZE_TIERS[0];
  }
  return ROOM_SIZE_TIERS.find((t) => t.id === k) || CABIN_SIZE_TIERS.find((t) => t.id === k) || ROOM_SIZE_TIERS[1];
}

// 室内家具可绑定的交互功能目录（仅保留小屋串门传送，已取消知识库/公告栏/留言簿）
export const INTERACT_CATALOG = [
  { kind: 'room_portal',    icon: '', short: '串门',   label: '社员小屋走廊',   accent: '#4e9c74', desc: '一键浏览全社团独立小屋并前往串门' },
];

// 三面体全屋建筑外壳与局部饰面目录（地板 / 双墙面 / 窗型 / 局部墙饰，顶面保持完全敞开无天花板构筑物）
export const FLOOR_STYLE_OPTIONS = [
  { id: 'oak_planks',       label: '暖橡木地板' },
  { id: 'herringbone',      label: '人字拼木板' },
  { id: 'dark_walnut',      label: '深胡桃实木板' },
  { id: 'dark_herringbone', label: '深胡桃人字拼' },
  { id: 'aero_concrete',    label: '浅灰水磨石' },
  { id: 'cream_terrazzo',   label: '奶油彩点水磨石' },
  { id: 'slate_tile',       label: '极简深岩大砖' },
  { id: 'checkered_retro',  label: '复古黑白棋盘格' },
  { id: 'cyber_grid_floor', label: '赛博冰蓝格栅地' },
  { id: 'rgb_edge_floor',   label: 'RGB流光灯带地板' },
  { id: 'tatami_warm',      label: '温润榻榻米' },
  { id: 'plaza_stone',      label: '校园石板地' },
  { id: 'rooftop_deck',     label: '露台防腐木' },
  { id: 'street_asphalt',   label: '林荫柏油街' },
  { id: 'grass_park',       label: '绿园草坪地' },
  { id: 'starry_wood',      label: '星夜胡桃木' },
];

export const WALL_STYLE_OPTIONS = [
  { id: 'sandstone',           label: '砂岩米黄墙' },
  { id: 'cream_microcement',   label: '奶油微水泥墙' },
  { id: 'warm_wood',           label: '暖米木饰墙' },
  { id: 'modern_gray',         label: '现代冷灰墙' },
  { id: 'industrial_concrete', label: '清水工业模板墙' },
  { id: 'charcoal_slate',      label: '深岩灰水泥墙' },
  { id: 'dark_acoustic_panel', label: '黑胡桃吸音木墙' },
  { id: 'cyber_hex_wall',      label: '赛博碳纤六边墙' },
  { id: 'navy_blueprint',      label: '深海蓝极简墙' },
  { id: 'olive_plaster',       label: '复古墨绿灰泥墙' },
  { id: 'brick_red',           label: '复古红砖墙' },
  { id: 'sage_plaster',        label: '豆沙绿灰泥' },
  { id: 'rooftop_stone',       label: '浅石露台墙' },
  { id: 'sakura_plaster',      label: '海棠樱花墙' },
];

export const WINDOW_STYLE_OPTIONS = [
  { id: 'classic_grid',  label: '经典三联格窗' },
  { id: 'curtain_glass', label: '现代落地幕墙' },
  { id: 'wood_full',     label: '原木全景大窗' },
  { id: 'open_terrace',  label: '敞开露台花架' },
  { id: 'solid',         label: '实心墙(自由开窗)' },
];

export const BACK_FEATURE_OPTIONS = [
  { id: 'none',              label: '极简净墙' },
  { id: 'wainscot',          label: '经典护墙板' },
  { id: 'wood_slats',        label: '原木竖格栅' },
  { id: 'blue_stripe',       label: '航宇蓝腰线' },
  { id: 'gallery_rail',      label: '画廊挂画轨' },
  { id: 'rgb_marquee_strip', label: 'RGB幻彩跑马灯带' },
  { id: 'nanoleaf_rgb',      label: '六边形量子RGB灯板' },
  { id: 'cyber_slats_rgb',   label: '暗黑木格栅+流光灯槽' },
  { id: 'pixel_eq_bars',     label: '像素频谱律动光墙' },
  { id: 'neon_tube_lines',   label: '赛博线性霓虹灯管' },
];

export const WALL_PANEL_CATALOG = [
  { kind: 'wood_slats', icon: '', label: '木格栅',   defaultColor: '#c89b6e' },
  { kind: 'paint',      icon: '', label: '撞色墙面', defaultColor: '#9db2a2' },
  { kind: 'brick',      icon: '', label: '文化红砖', defaultColor: '#c87452' },
  { kind: 'chalkboard', icon: '', label: '壁挂黑板', defaultColor: '#3a424c' },
  { kind: 'poster',     icon: '', label: '装饰画框', defaultColor: '#2b78b8' },
  { kind: 'shelf',      icon: '', label: '壁挂书架', defaultColor: '#7a5434' },
];

// 社团室外庭院花卉目录（与服务端 community-api.js 保持一致）
export const FLOWER_CATALOG = [
  { id: 'sunflower', name: '北航向日葵', icon: '', growSec: 360,  yieldQty: 5, color: '#f2b830', hex: 0xf2b830, desc: '成长快、向阳金黄' },
  { id: 'tulip',     name: '学院路郁金香', icon: '', growSec: 720,  yieldQty: 6, color: '#e86878', hex: 0xe86878, desc: '清新珊瑚红花杯' },
  { id: 'begonia',   name: '绿园海棠',   icon: '', growSec: 1200, yieldQty: 7, color: '#f29ab4', hex: 0xf29ab4, desc: '北航招牌粉白海棠' },
  { id: 'lavender',  name: '星夜薰衣草', icon: '', growSec: 1800, yieldQty: 8, color: '#9c7ce0', hex: 0x9c7ce0, desc: '淡紫清香花穗' },
  { id: 'rose',      name: '红砖玫瑰',   icon: '', growSec: 2700, yieldQty: 9, color: '#d44252', hex: 0xd44252, desc: '浓郁红砖色层叠玫瑰' },
  { id: 'bluebell',  name: '空天蓝风铃', icon: '', growSec: 3600, yieldQty: 10, color: '#58b8f0', hex: 0x58b8f0, desc: '稀有晴空蓝铃花' },
];

// 社团萌宠（猫 / 狗）毛色配置
export const PET_COATS = {
  cat: [
    { id: 'orange',  label: '大橘猫', body: 0xdf954c, accent: 0xf4e4cb, ear: 0xf2b4b8, stripe: 0xb86a28 },
    { id: 'calico',  label: '三花猫', body: 0xf2eadc, accent: 0xd87d42, ear: 0xf2b4b8, stripe: 0x3b3838 },
    { id: 'tuxedo',  label: '奶牛猫', body: 0x323842, accent: 0xf2f0ea, ear: 0xd69ea4, stripe: 0x22262e },
    { id: 'ragdoll', label: '布偶猫', body: 0xf0e9df, accent: 0x8e7f72, ear: 0x7c6e62, stripe: 0x9d8d7e },
  ],
  dog: [
    { id: 'corgi',   label: '小柯基', body: 0xd9954c, accent: 0xf6efe4, ear: 0xb86e30, stripe: 0xc27a38 },
    { id: 'shiba',   label: '赤柴犬', body: 0xce7d3c, accent: 0xf4e6cf, ear: 0xa65e26, stripe: 0xb86b2e },
    { id: 'golden',  label: '小金毛', body: 0xdfb668, accent: 0xf5e4b8, ear: 0xc69848, stripe: 0xd0a454, floppy: true },
    { id: 'husky',   label: '哈士奇', body: 0x6e7b88, accent: 0xf0f3f6, ear: 0x4b5662, stripe: 0x45505c },
  ],
};

export function getInteractMeta(kind) {
  if (kind === 'return_hall') {
    return { kind: 'return_hall', icon: '', short: '回大厅', label: '返回公共大厅', accent: '#3d98cc' };
  }
  return INTERACT_CATALOG.find((x) => x.kind === kind) || null;
}

// 为所有带座位的 3D 家具计算精准世界坐标落座点与离座安全位（支持 L形沙发5座/吧台双高脚凳/课桌双椅/长桌6椅/桌游4凳/咖啡伞双椅/钢琴凳/豆袋/长椅）
export function buildWorldSeatSpots(item, floorY = 0.11) {
  if (!item || !item.type) return [];
  const ix = Number(item.x) || 0;
  const iz = Number(item.z) || 0;
  const rot = Number(item.rot) || 0;
  const sc = Math.max(0.72, Math.min(1.35, Number(item.scale) || 1.0));
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const toWorld = (lx, lz) => ({
    x: +(ix + (lx * cosR + lz * sinR) * sc).toFixed(3),
    z: +(iz + (-lx * sinR + lz * cosR) * sc).toFixed(3),
  });
  const mk = (lx, lz, yawOffset, seatMode, label, exLx, exLz) => {
    const p = toWorld(lx, lz);
    const ex = toWorld(exLx, exLz);
    return {
      x: p.x,
      y: floorY,
      z: p.z,
      yaw: rot + yawOffset,
      seatMode,
      label,
      exitX: ex.x,
      exitZ: ex.z,
    };
  };

  switch (item.type) {
    case 'sofa_l':
      return [
        mk(-0.90, -0.34, 0,             'sofa', '沙发左座',     -0.90,  0.46),
        mk( 0.00, -0.34, 0,             'sofa', '沙发中座',      0.00,  0.46),
        mk( 0.90, -0.34, 0,             'sofa', '沙发右座',      0.90,  0.46),
        mk(-0.84,  0.56, Math.PI * 0.5, 'sofa', '沙发贵妃座',    0.04,  0.56),
        mk(-0.84,  1.38, Math.PI * 0.5, 'sofa', '沙发贵妃尾座',  0.04,  1.38),
      ];
    case 'coffee_bar':
      return [
        mk(-0.62,  0.74, Math.PI, 'barstool', '左侧高脚吧椅', -0.62, 1.38),
        mk( 0.62,  0.74, Math.PI, 'barstool', '右侧高脚吧椅',  0.62, 1.38),
      ];
    case 'campus_bench':
      return [
        mk(-0.46,  0.04, 0, 'bench', '长椅左座', -0.46, 0.72),
        mk( 0.46,  0.04, 0, 'bench', '长椅右座',  0.46, 0.72),
      ];
    case 'beanbag':
      return [
        mk( 0.00,  0.04, 0, 'beanbag', '豆袋沙发', 0.00, 0.88),
      ];
    case 'desk_set':
    case 'study_carrel':
      return [
        mk(-0.58,  0.66, Math.PI, 'study_desk', '左侧自习座', -0.58, 1.32),
        mk( 0.58,  0.66, Math.PI, 'study_desk', '右侧自习座',  0.58, 1.32),
      ];
    case 'water_bar':
      return [
        mk(-0.56,  0.76, Math.PI, 'barstool', '水吧左高脚凳', -0.56, 1.40),
        mk( 0.56,  0.76, Math.PI, 'barstool', '水吧右高脚凳',  0.56, 1.40),
      ];
    case 'code_station':
      return [
        mk( 0.00,  0.69, Math.PI, 'bench', '电脑工学椅', 0.00, 1.42),
      ];
    case 'long_table':
      return [
        mk(-1.04,  0.69, Math.PI, 'bench', '长桌南排左椅', -1.04,  1.36),
        mk( 0.00,  0.69, Math.PI, 'bench', '长桌南排中椅',  0.00,  1.36),
        mk( 1.04,  0.69, Math.PI, 'bench', '长桌南排右椅',  1.04,  1.36),
        mk(-1.04, -0.69, 0,       'bench', '长桌北排左椅', -1.04, -1.36),
        mk( 0.00, -0.69, 0,       'bench', '长桌北排中椅',  0.00, -1.36),
        mk( 1.04, -0.69, 0,       'bench', '长桌北排右椅',  1.04, -1.36),
      ];
    case 'cafe_umbrella':
      return [
        mk(-0.80,  0.00,  Math.PI * 0.5, 'bench', '遮阳伞左椅', -1.46, 0.00),
        mk( 0.80,  0.00, -Math.PI * 0.5, 'bench', '遮阳伞右椅',  1.46, 0.00),
      ];
    case 'arcade_table':
      return [
        mk( 0.00, -1.04,  0,             'bench', '桌游北凳',  0.00, -1.66),
        mk( 0.00,  1.04,  Math.PI,       'bench', '桌游南凳',  0.00,  1.66),
        mk(-1.04,  0.00,  Math.PI * 0.5, 'bench', '桌游西凳', -1.66,  0.00),
        mk( 1.04,  0.00, -Math.PI * 0.5, 'bench', '桌游东凳',  1.66,  0.00),
      ];
    case 'piano_upright':
      return [
        mk( 0.00,  0.76, Math.PI, 'piano', '立式钢琴琴凳', 0.00, 1.40),
      ];
    case 'cozy_bed':
      return [
        mk( 0.25,  0.35, Math.PI * 0.5, 'sofa', '床边小憩', 1.15, 0.35),
      ];
    case 'geek_rig':
      return [
        mk( 0.00,  0.74, Math.PI, 'bench', '极客电竞椅', 0.00, 1.46),
      ];
    case 'lab_bench':
      return [
        mk( 0.00,  0.72, Math.PI, 'barstool', '实验台转凳', 0.00, 1.40),
      ];
    case 'cloud_sofa':
      return [
        mk(-0.48,  0.14, 0, 'sofa', '云朵沙发左座', -0.48, 1.05),
        mk( 0.48,  0.14, 0, 'sofa', '云朵沙发右座',  0.48, 1.05),
      ];
    case 'golden_piano':
      return [
        mk( 0.00,  0.86, Math.PI, 'chair', '星光琴凳', 0.00, 1.50),
      ];
    case 'personal_desk':
      return [
        mk( 0.00,  0.64, Math.PI, 'study_desk', '护眼台灯原木书桌', 0.00, 1.30),
      ];
    case 'wide_study_desk':
      return [
        mk( 0.00,  0.72, Math.PI, 'study_desk', '1.9m超宽双区大书桌', 0.00, 1.40),
      ];
    case 'gaming_esports_desk':
      return [
        mk(-0.14,  0.74, Math.PI, 'study_desk', '2.0m双屏电竞桌', -0.14, 1.42),
      ];
    case 'walnut_executive_desk':
      return [
        mk( 0.00,  0.72, Math.PI, 'study_desk', '1.85m胡桃木大书桌', 0.00, 1.38),
      ];
    case 'l_corner_workstation':
      return [
        mk( 0.20,  0.68, Math.PI, 'study_desk', 'L型转角工程师书桌', 0.20, 1.36),
      ];
    case 'bay_window_nook':
      return [
        mk(-0.18,  0.06, 0, 'sofa', '飘窗阅读榻', -0.18, 0.88),
      ];
    case 'tea_chabudai':
      return [
        mk(-0.82,  0.00,  Math.PI * 0.5, 'beanbag', '茶席左座垫', -1.38, 0.00),
        mk( 0.82,  0.00, -Math.PI * 0.5, 'beanbag', '茶席右座垫',  1.38, 0.00),
      ];
    case 'vanity_mirror':
      return [
        mk( 0.00,  0.58, Math.PI, 'bench', '法式梳妆圆凳', 0.00, 1.22),
      ];
    case 'cozy_armchair':
      return [
        mk( 0.00,  0.06, 0, 'sofa', '软糯单人沙发', 0.00, 0.58),
      ];
    case 'book_stack_pouf':
      return [
        mk(-0.16,  0.04, 0, 'beanbag', '针织坐墩', -0.16, 0.50),
      ];
    case 'magic_study_desk':
      return [
        mk( 0.00,  0.66, Math.PI, 'study_desk', '魔法星象书桌', 0.00, 1.34),
      ];
    case 'starry_canopy_bed':
      return [
        mk( 0.25,  0.35, Math.PI * 0.5, 'sofa', '星梦幔帐软床', 1.22, 0.35),
      ];
    default:
      return [];
  }
}

export function resolveEffectiveInteract(item, roomKind = 'hall') {
  if (item?.interact && item.interact.kind) {
    const meta = getInteractMeta(item.interact.kind);
    if (meta) {
      return {
        kind: meta.kind,
        icon: meta.icon,
        short: meta.short,
        title: item.interact.title || `${meta.icon} ${meta.label}`,
        accent: meta.accent,
        explicit: true,
      };
    }
  }
  // 社团已取消知识库、公告栏、留言簿，不再把书架/公告板/咖啡吧绑定到文字交互
  if (item?.type === 'coffee_bar') {
    return { kind: 'guestbook', icon: '', short: '吧台', title: '咖啡吧', accent: '#c87452', explicit: false };
  }
  return null;
}

export const CAMPUS_COLOR_TOKENS = {
  sandstone: '#d8ccb8',
  wall_white: '#ebe7dd',
  slate_blue: '#4d6478',
  concrete: '#c5cbd1',
  warm_wood: '#c89b6e',
  deep_wood: '#7a5434',
  sage_green: '#9db2a2',
  terracotta: '#c87452',
  charcoal: '#3a424c',
  buaa_blue: '#2b78b8',
  sky_cyan: '#58b4dc',
  ginkgo_gold: '#dfa944',
  cherry_pink: '#d98496',
  maple_red: '#c95e54',
  forest_green: '#4e8c58',
  lavender: '#8a82ba',
  cream: '#f0e4cc',
  espresso: '#4e3a2c',
  dark_steel: '#2e3a46',
};

export function resolveCampusColorInt(raw, fallbackInt = 0xc89b6e) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (!raw) return fallbackInt;
  const s = String(raw).trim().toLowerCase();
  const mapped = CAMPUS_COLOR_TOKENS[s] || s;
  if (/^#[0-9a-f]{6}$/.test(mapped)) return parseInt(mapped.slice(1), 16);
  if (/^#[0-9a-f]{3}$/.test(mapped)) {
    const h = mapped[1] + mapped[1] + mapped[2] + mapped[2] + mapped[3] + mapped[3];
    return parseInt(h, 16);
  }
  return fallbackInt;
}

// 4 套可直接一键套用的 3 层蓝图范例（展示：单位地块 + 复式地台/台阶 + 玻璃隔断 + AI 安全积木定制摆件！）
export const CURATED_BLUEPRINTS = [
  {
    id: 'cafe_loft',
    name: '复式暖木书咖自习厅',
    desc: '抬高木地台静音卡座区 + 哑光玻璃隔断 + 拐角茶水吧与氛围暖灯',
    layout: {
      templateId: 'haitang_salon',
      sizeTier: 'M',
      slogan: '',
      shell: {
        wallStyle: 'warm_wood',
        floorStyle: 'herringbone',
        windowStyle: 'wood_full',
        backWallFeature: 'wood_slats',
        gardenStyle: 'flowers',
      },
      zones: [
        { id: 'z_loft', kind: 'platform', x: -2.8, z: -0.6, w: 7.4, d: 7.4, h: 0.28, color: 'warm_wood', steps: 'east' },
        { id: 'z_rug', kind: 'rug', x: 3.8, z: -2.4, w: 3.8, d: 4.0, h: 0.03, color: 'cream' },
      ],
      partitions: [
        { id: 'p_glass', kind: 'glass_wall', x: 1.4, z: -2.4, len: 4.2, h: 2.45, rot: 1.571, color: 'deep_wood' },
      ],
      items: [
        { id: 'cf_wbar', type: 'water_bar', x: 4.1, z: -3.9, rot: 0 },
        { id: 'cf_sign', type: 'club_sign', x: -2.6, z: -4.85, rot: 0 },
        { id: 'cf_shelf', type: 'bookshelf', x: -5.4, z: -4.4, rot: 0 },
        { id: 'cf_car1', type: 'study_carrel', x: -3.6, z: -1.6, rot: 0 },
        { id: 'cf_car2', type: 'study_carrel', x: -0.6, z: -1.6, rot: 0 },
        { id: 'cf_car3', type: 'study_carrel', x: -3.6, z:  1.6, rot: 0 },
        { id: 'cf_desk', type: 'desk_set', x: -0.6, z:  1.6, rot: 0 },
        { id: 'cf_lamp', type: 'study_lamp', x: 5.2, z:  2.8, rot: 0 },
        { id: 'cf_lights', type: 'string_lights', x: 0.0, z: 0.0, rot: 0 },
        { id: 'cf_plant', type: 'potted_plant', x: 5.5, z: -0.2, rot: 0 },
      ],
      customProps: [],
    },
  },
  {
    id: 'aero_hangar',
    name: '航模与机器人大厅',
    desc: '16×13m 宽敞工坊、实验玻璃隔断与长征迷你火箭展台',
    layout: {
      templateId: 'aero_lab',
      sizeTier: 'L',
      slogan: '',
      shell: {
        wallStyle: 'modern_gray',
        floorStyle: 'aero_concrete',
        windowStyle: 'curtain_glass',
        backWallFeature: 'blue_stripe',
        gardenStyle: 'trees',
      },
      zones: [
        { id: 'z_pad', kind: 'platform', x: 4.5, z: -1.6, w: 5.2, d: 5.2, h: 0.28, color: 'slate_blue', steps: 'west' },
      ],
      partitions: [
        { id: 'p_lab', kind: 'glass_wall', x: 1.4, z: -2.4, len: 5.2, h: 2.65, rot: 1.571, color: 'dark_steel' },
      ],
      items: [
        { id: 'ah_sign', type: 'club_sign', x: -2.4, z: -5.85, rot: 0 },
        { id: 'ah_wb', type: 'aero_workbench', x: -2.6, z: -1.6, rot: 0 },
        { id: 'ah_plane', type: 'model_plane', x: -2.6, z: -1.6, rot: 0.25 },
        { id: 'ah_c1', type: 'code_station', x: -5.4, z: -4.4, rot: 0 },
        { id: 'ah_c2', type: 'code_station', x: -1.6, z: -4.4, rot: 0 },
        { id: 'ah_rack', type: 'server_rack', x: -6.8, z: -0.6, rot: 1.571 },
        { id: 'ah_case', type: 'display_case', x: 6.4, z: 2.6, rot: -1.571 },
        { id: 'ah_tbl', type: 'arcade_table', x: -3.2, z: 3.2, rot: 0 },
        { id: 'ah_pl', type: 'potted_plant', x: 6.5, z: -5.0, rot: 0 },
      ],
      customProps: [
        {
          id: 'cp_rocket',
          name: '迷你运载火箭展台',
          x: 4.6, z: -1.6, rot: 0,
          parts: [
            { shape: 'cyl', rTop: 0.88, rBot: 0.98, h: 0.26, x: 0, y: 0.13, z: 0, color: 'dark_steel' },
            { shape: 'cyl', rTop: 0.24, rBot: 0.28, h: 1.55, x: 0, y: 1.03, z: 0, color: 'wall_white' },
            { shape: 'cyl', rTop: 0.25, rBot: 0.25, h: 0.22, x: 0, y: 1.45, z: 0, color: 'buaa_blue' },
            { shape: 'cone', r: 0.24, h: 0.52, x: 0, y: 2.06, z: 0, color: 'maple_red' },
            { shape: 'cyl', rTop: 0.1, rBot: 0.12, h: 0.72, x: -0.34, y: 0.62, z: 0, color: 'wall_white' },
            { shape: 'cyl', rTop: 0.1, rBot: 0.12, h: 0.72, x: 0.34, y: 0.62, z: 0, color: 'wall_white' },
            { shape: 'cyl', rTop: 0.1, rBot: 0.12, h: 0.72, x: 0, y: 0.62, z: -0.34, color: 'wall_white' },
            { shape: 'cyl', rTop: 0.1, rBot: 0.12, h: 0.72, x: 0, y: 0.62, z: 0.34, color: 'wall_white' },
            { shape: 'sign', w: 1.2, h: 0.3, x: 0, y: 0.44, z: 0.95, color: 'buaa_blue', text: '北航一号展台' },
          ],
        },
      ],
    },
  },
  {
    id: 'live_terrace',
    name: '露台木质演出角',
    desc: '12×10m 精致天台、木格栅隔断、表演小舞台与吉他音箱',
    layout: {
      templateId: 'starlight_studio',
      sizeTier: 'S',
      slogan: '',
      shell: {
        wallStyle: 'rooftop_stone',
        floorStyle: 'rooftop_deck',
        windowStyle: 'open_terrace',
        backWallFeature: 'gallery_rail',
        gardenStyle: 'flowers',
      },
      zones: [
        { id: 'z_stage', kind: 'platform', x: -1.8, z: -2.2, w: 5.4, d: 3.4, h: 0.32, color: 'deep_wood', steps: 'south' },
      ],
      partitions: [
        { id: 'p_slat', kind: 'wood_slats', x: 2.2, z: -2.2, len: 3.4, h: 2.1, rot: 1.571, color: 'warm_wood' },
      ],
      items: [
        { id: 'lt_stage', type: 'stage_deck', x: -1.8, z: -2.2, rot: 0 },
        { id: 'lt_amp', type: 'guitar_amp', x: -3.6, z: -2.4, rot: 0.35 },
        { id: 'lt_vinyl', type: 'vinyl_player', x: 4.1, z: -3.6, rot: 0 },
        { id: 'lt_bench', type: 'campus_bench', x: -2.0, z: 2.2, rot: 0 },
        { id: 'lt_bean', type: 'beanbag', x: 2.8, z: 2.0, rot: 0, color: 'ginkgo_gold' },
        { id: 'lt_lights', type: 'string_lights', x: 0, z: 0, rot: 0 },
        { id: 'lt_pl', type: 'potted_plant', x: 4.4, z: 0.2, rot: 0 },
      ],
      customProps: [
        {
          id: 'cp_live_sign',
          name: '露台暖光立牌',
          x: 3.8, z: -1.2, rot: -0.35,
          parts: [
            { shape: 'box', w: 0.72, h: 0.12, d: 0.44, x: 0, y: 0.06, z: 0, color: 'deep_wood' },
            { shape: 'cyl', rTop: 0.04, rBot: 0.04, h: 1.45, x: -0.26, y: 0.8, z: 0, color: 'charcoal' },
            { shape: 'cyl', rTop: 0.04, rBot: 0.04, h: 1.45, x: 0.26, y: 0.8, z: 0, color: 'charcoal' },
            { shape: 'sign', w: 1.05, h: 0.42, x: 0, y: 1.45, z: 0, color: 'terracotta', text: '天台声场 LIVE' },
            { shape: 'sphere', r: 0.09, x: -0.38, y: 1.72, z: 0, color: 'ginkgo_gold', emissive: true },
            { shape: 'sphere', r: 0.09, x: 0.38, y: 1.72, z: 0, color: 'ginkgo_gold', emissive: true },
          ],
        },
      ],
    },
  },
  {
    id: 'grand_union_XL',
    name: 'XL 旗舰综合自习馆',
    hallOnly: true,
    desc: '20×16m 超大旗舰公共自习馆：8 座静音卡座区 + 12 座研习长桌 + 独立静音水吧区与满墙书柜',
    layout: {
      templateId: 'haitang_salon',
      sizeTier: 'XL',
      slogan: '',
      shell: {
        wallStyle: 'warm_wood',
        floorStyle: 'herringbone',
        windowStyle: 'wood_full',
        backWallFeature: 'wood_slats',
        gardenStyle: 'trees',
      },
      zones: [
        { id: 'z_carrel', kind: 'rug', x: -4.2, z: -0.8, w: 8.6, d: 9.2, color: 'cream' },
        { id: 'z_long', kind: 'rug', x: 4.8, z: 2.2, w: 6.6, d: 6.4, color: 'sage_green' },
        { id: 'z_bar', kind: 'platform', x: 5.6, z: -4.8, w: 5.8, d: 4.2, h: 0.18, color: 'warm_wood', steps: 'south' },
      ],
      partitions: [
        { id: 'p_div1', kind: 'wood_slats', x: 1.8, z: -4.8, len: 4.0, h: 2.45, rot: 1.571, color: 'deep_wood' },
        { id: 'p_div2', kind: 'glass_wall', x: 0.8, z: 1.4, len: 4.4, h: 2.25, rot: 1.571, color: 'deep_wood' },
      ],
      items: [
        { id: 'xl_hearth', type: 'hearth_fireplace', x: -3.8, z: -7.1, rot: 0 },
        { id: 'xl_shelf1', type: 'bookshelf', x: -7.6, z: -7.1, rot: 0 },
        { id: 'xl_shelf2', type: 'bookshelf', x: -0.6, z: -7.1, rot: 0 },
        { id: 'xl_wbar', type: 'water_bar', x: 5.6, z: -6.4, rot: 0 },
        { id: 'xl_car1', type: 'study_carrel', x: -6.0, z: -3.2, rot: 0 },
        { id: 'xl_car2', type: 'study_carrel', x: -2.4, z: -3.2, rot: 0 },
        { id: 'xl_car3', type: 'study_carrel', x: -6.0, z:  0.8, rot: 0 },
        { id: 'xl_car4', type: 'study_carrel', x: -2.4, z:  0.8, rot: 0 },
        { id: 'xl_long1', type: 'long_table', x: 4.8, z:  0.6, rot: 0 },
        { id: 'xl_long2', type: 'long_table', x: 4.8, z:  4.2, rot: 0 },
        { id: 'xl_code1', type: 'code_station', x: -5.8, z: 4.8, rot: 0 },
        { id: 'xl_code2', type: 'code_station', x: -2.4, z: 4.8, rot: 0 },
        { id: 'xl_lamp1', type: 'study_lamp', x: -8.6, z:  4.8, rot: 0 },
        { id: 'xl_lamp2', type: 'study_lamp', x:  8.4, z:  5.2, rot: 0 },
        { id: 'xl_lights', type: 'string_lights', x: 0.0, z: 0.0, rot: 0 },
        { id: 'xl_plant1', type: 'potted_plant', x: 8.6, z: -2.0, rot: 0 },
        { id: 'xl_plant2', type: 'potted_plant', x: -8.6, z: -2.4, rot: 0 },
      ],
      customProps: [],
    },
  },
];

export const DECORATION_CATALOG = [
  { type: 'wide_study_desk',       name: '1.9m超大双区学习桌',   icon: '' },
  { type: 'gaming_esports_desk',   name: '2.0m双屏电竞桌',       icon: '' },
  { type: 'walnut_executive_desk', name: '1.85m胡桃木大书桌',    icon: '' },
  { type: 'l_corner_workstation',  name: 'L型转角工程师书桌',    icon: '' },
  { type: 'giant_mecha_showcase',  name: '2.0m巨型手办机甲展柜', icon: '' },
  { type: 'cool_designer_toy',     name: '巨型潮玩机甲熊摆件',   icon: '' },
  { type: 'road_bike_rack',        name: '公路自行车与装备架',   icon: '' },
  { type: 'skateboard_sport_rack', name: '滑板球鞋运动收纳架',   icon: '' },
  { type: 'vinyl_hifi_wall',       name: '黑胶唱片墙与HiFi音箱', icon: '' },
  { type: 'tech_gadget_wall',      name: '数码极客硬件收藏墙',   icon: '' },
  { type: 'starry_canopy_bed',     name: '星梦幔帐软床',         icon: '' },
  { type: 'personal_desk',         name: '护眼台灯原木书桌',   icon: '' },
  { type: 'magic_study_desk',      name: '魔法星象书桌',   icon: '' },
  { type: 'potion_apothecary',     name: '魔法魔药藏书柜', icon: '' },
  { type: 'mini_kitchen_bar',      name: '迷你烘焙茶饮角', icon: '' },
  { type: 'cozy_armchair',         name: '软糯单人沙发',   icon: '' },
  { type: 'bay_window_nook',       name: '飘窗阅读榻',     icon: '' },
  { type: 'wood_arch_shelf',       name: '圆弧拱门展示柜', icon: '' },
  { type: 'hearth_fireplace',      name: '壁炉书香壁龛',   icon: '' },
  { type: 'tea_chabudai',          name: '和风矮茶席',     icon: '' },
  { type: 'vanity_mirror',         name: '法式圆镜梳妆台', icon: '' },
  { type: 'full_mirror_rack',      name: '穿衣镜与挂衣架', icon: '' },
  { type: 'low_tv_console',        name: '复古影音收纳柜', icon: '' },
  { type: 'plushie_basket',        name: '毛绒玩偶收纳篮', icon: '' },
  { type: 'book_stack_pouf',       name: '针织坐墩读物堆', icon: '' },
  { type: 'cozy_screen_divider',   name: '木格布艺屏风',   icon: '' },
  { type: 'lantern_floor_cluster', name: '暖光纸灯抱枕角', icon: '' },
  { type: 'plant_sun_shelf',       name: '森系阶梯花架',   icon: '' },
  { type: 'study_carrel',          name: '静音自习卡座',   icon: '' },
  { type: 'desk_set',       name: '暖灯自习桌椅', icon: '' },
  { type: 'water_bar',      name: '自习静音水吧', icon: '' },
  { type: 'podium',         name: '木质讲台',     icon: '' },
  { type: 'blackboard',     name: '社团大黑板',   icon: '' },
  { type: 'club_sign',      name: '社团灯牌',     icon: '' },
  { type: 'bookshelf',      name: '实木书柜',     icon: '' },
  { type: 'bulletin_board', name: '蓝底公告栏',   icon: '' },
  { type: 'banner_flag',    name: '社团荣誉旗',   icon: '' },
  { type: 'aero_workbench', name: '航模工作台',   icon: '' },
  { type: 'model_plane',    name: '北京一号航模', icon: '' },
  { type: 'code_station',   name: '双屏代码站',   icon: '' },
  { type: 'server_rack',    name: '算力机柜',     icon: '' },
  { type: 'display_case',   name: '模型展示柜',   icon: '' },
  { type: 'sofa_l',         name: 'L形布艺沙发',  icon: '' },
  { type: 'coffee_bar',     name: '海棠咖啡吧',   icon: '' },
  { type: 'coffee_table',   name: '原木矮茶几',   icon: '' },
  { type: 'vinyl_player',   name: '黑胶唱片机',   icon: '' },
  { type: 'beanbag',        name: '懒人豆袋',     icon: '' },
  { type: 'study_lamp',     name: '暖光落地灯',   icon: '' },
  { type: 'easel',          name: '木质画架',     icon: '' },
  { type: 'paint_cart',     name: '颜料推车',     icon: '' },
  { type: 'telescope',      name: '天文望远镜',   icon: '' },
  { type: 'campus_bench',   name: '校园长木椅',   icon: '' },
  { type: 'potted_plant',   name: '水彩绿植盆栽', icon: '' },
  { type: 'flower_vase',    name: '鲜花花瓶',     icon: '' },
  { type: 'flower_pot',     name: '鲜花花盆',     icon: '' },
  { type: 'stage_deck',       name: '表演小舞台',   icon: '' },
  { type: 'guitar_amp',       name: '吉他与音箱',   icon: '' },
  { type: 'arcade_table',     name: '桌游棋牌桌',   icon: '' },
  { type: 'cat_bed',          name: '社团猫窝垫',   icon: '' },
  { type: 'long_table',       name: '多人长桌套装', icon: '' },
  { type: 'piano_upright',    name: '立式木质钢琴', icon: '' },
  { type: 'cat_tree',         name: '多层实木猫爬架', icon: '' },
  { type: 'cafe_umbrella',    name: '外摆遮阳伞桌', icon: '' },
  { type: 'projector_screen', name: '落地投影幕布', icon: '' },
  { type: 'snack_cart',       name: '复古饮品小推车', icon: '' },
  { type: 'bonsai_tree',      name: '室内景观树盆', icon: '' },
  { type: 'street_lamp',      name: '复古校园路灯', icon: '' },
  { type: 'cozy_bed',         name: '原木温馨单人床', icon: '' },
  { type: 'wardrobe_chest',   name: '原木收纳衣柜', icon: '' },
  { type: 'figure_showcase',  name: '手办玻璃展示柜', icon: '' },
  { type: 'otaku_wall_shelf', name: '漫画海报书架', icon: '' },
  { type: 'geek_rig',           name: '三屏极客主机桌', icon: '' },
  { type: 'lab_bench',          name: '科研精密实验台', icon: '' },
  { type: 'tomato_clock_stand', name: '番茄专注落地钟', icon: '' },
  { type: 'cloud_sofa',         name: '云朵双人沙发',   icon: '' },
  { type: 'study_trophy_shelf', name: '学霸荣誉书架',   icon: '' },
  { type: 'sakura_bonsai',      name: '海棠花枝盆景',   icon: '' },
  { type: 'star_projector',     name: '星空氛围投影仪', icon: '' },
  { type: 'buaa_rocket_model',  name: '长征火箭模型架', icon: '' },
  { type: 'golden_piano',       name: '星光三角钢琴',   icon: '' },
  { type: 'astro_cat_capsule',  name: '太空舱猫爬架',   icon: '' },
];

export function getTemplateById(id) {
  return CLASSROOM_TEMPLATES.find((t) => t.id === id)
    || CABIN_TEMPLATES.find((t) => t.id === id)
    || CLASSROOM_TEMPLATES[0];
}

// =========================================================================
// 通用几何/材质工具（每次切换场景自动收集待释放资源，零显存泄漏）
// =========================================================================
const SHARED_TEX_CACHE = new Map();
const SHARED_TEX_CORE_KEYS = new Set();
const SHARED_TEX_MAX = 96;

function getCachedCanvasTexture(cacheKey, w, h, drawFn, { repeat = false, repeatX = 1, repeatY = 1, core = false } = {}) {
  if (typeof document === 'undefined') return null;
  const fullKey = `${cacheKey}|${w}x${h}|${repeat ? `${repeatX}x${repeatY}` : 'clamp'}`;
  if (SHARED_TEX_CACHE.has(fullKey)) {
    const hit = SHARED_TEX_CACHE.get(fullKey);
    SHARED_TEX_CACHE.delete(fullKey);
    SHARED_TEX_CACHE.set(fullKey, hit);
    return hit;
  }
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (repeatX !== 1 || repeatY !== 1) tex.repeat.set(repeatX, repeatY);
  }
  tex.userData._sharedCached = true;
  if (core) SHARED_TEX_CORE_KEYS.add(fullKey);
  SHARED_TEX_CACHE.set(fullKey, tex);
  if (SHARED_TEX_CACHE.size > SHARED_TEX_MAX) {
    for (const [k, oldTex] of SHARED_TEX_CACHE.entries()) {
      if (SHARED_TEX_CORE_KEYS.has(k)) continue;
      SHARED_TEX_CACHE.delete(k);
      try { oldTex.dispose(); } catch {}
      if (SHARED_TEX_CACHE.size <= SHARED_TEX_MAX) break;
    }
  }
  return tex;
}

export function createDisposalBag() {
  const geos = [];
  const mats = [];
  const texs = [];
  const matCache = new Map();
  const cozyTreeMatCache = new Map();
  return {
    trackGeo(g) { geos.push(g); return g; },
    trackMat(m) { mats.push(m); return m; },
    trackTex(t) { if (t && !t.userData?._sharedCached) texs.push(t); return t; },
    cozyTreeMat(treeShared, species) {
      const k = String(species || 'huai');
      if (cozyTreeMatCache.has(k)) return cozyTreeMatCache.get(k);
      const m = createCozyTreeMaterial(treeShared, species);
      mats.push(m);
      cozyTreeMatCache.set(k, m);
      return m;
    },
    mat(hex, extra = {}) {
      const key = `${hex}_${extra.roughness ?? 0.86}_${extra.metalness ?? 0}_${extra.emissive ?? 0}_${extra.emissiveIntensity ?? 0.45}_${extra.transparent ? extra.opacity : 1}_${extra.side ?? 0}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: extra.roughness ?? 0.86,
        metalness: extra.metalness ?? 0.0,
        ...(extra.emissive ? { emissive: extra.emissive, emissiveIntensity: extra.emissiveIntensity ?? 0.45 } : {}),
        ...(extra.transparent ? { transparent: true, opacity: extra.opacity ?? 0.65 } : {}),
        ...(extra.side !== undefined ? { side: extra.side } : {}),
      });
      if (extra.noPixelShade) m.userData.noPixelShade = true;
      mats.push(m);
      matCache.set(key, m);
      return m;
    },
    woodMat(hex, roughness = 0.84) {
      const key = `wood_${hex}_${roughness}`;
      if (matCache.has(key)) return matCache.get(key);
      const tex = makeWoodPlankTex(this, hex, { planks: 8, seed: (hex ^ 0x45d9f3b) >>> 0 });
      const m = new THREE.MeshStandardMaterial({
        color: tex ? 0xffffff : hex,
        ...(tex ? { map: tex } : {}),
        roughness,
        metalness: 0.0,
      });
      mats.push(m);
      matCache.set(key, m);
      return m;
    },
    fabricMat(hex, roughness = 0.94) {
      const key = `fab_${hex}_${roughness}`;
      if (matCache.has(key)) return matCache.get(key);
      const tex = makeFabricTex(this, hex, { border: false, seed: (hex ^ 0x27d4eb2d) >>> 0 });
      const m = new THREE.MeshStandardMaterial({
        color: tex ? 0xffffff : hex,
        ...(tex ? { map: tex } : {}),
        roughness,
        metalness: 0.0,
      });
      mats.push(m);
      matCache.set(key, m);
      return m;
    },
    cachedDecalMat(key, factory) {
      if (matCache.has(key)) return matCache.get(key);
      const m = factory();
      if (m) {
        mats.push(m);
        matCache.set(key, m);
      }
      return m;
    },
    box(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, recv = true) {
      const g = new THREE.BoxGeometry(w, h, d);
      geos.push(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = recv;
      parent.add(m);
      return m;
    },
    cyl(parent, rTop, rBot, h, segs, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, recv = true) {
      const g = new THREE.CylinderGeometry(rTop, rBot, h, segs);
      geos.push(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = recv;
      parent.add(m);
      return m;
    },
    dispose() {
      for (const g of geos) try { g.dispose(); } catch {}
      for (const m of mats) try { m.dispose(); } catch {}
      for (const t of texs) if (!t?.userData?._sharedCached) try { t.dispose(); } catch {}
    },
  };
}

// 用主校园同源吉卜力水彩雕塑树系统构建单棵树/灌木（按树种共享材质，消除重复 Shader 编译）
function addCozyTree(parent, bag, treeShared, species, x, y, z, scale = 1.0, rotY = 0, seed = 101) {
  const v = generateCozyTreeVariant(species, seed);
  const geo = bag.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(v.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(v.normals, 3));
  geo.setAttribute('aCrown', new THREE.BufferAttribute(v.crown, 3));
  geo.setAttribute('aLobeN', new THREE.BufferAttribute(v.lobe, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(v.meta, 3));
  geo.setIndex(new THREE.BufferAttribute(v.indices, 1));
  const mat = bag.cozyTreeMat(treeShared, species);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(scale);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = false; // 遵守 #451：块面树禁自阴影防树冠闪烁
  parent.add(mesh);
  return mesh;
}

// 静态网格顶点色 + 同材质合批器：将广场/社团教室数百个碎块箱体与花球合并为极少数静态网格，大幅削减 Draw Calls（0 外观变化，完全保留可点击交互组）
export function batchStaticSubtree(targetRoot, bag, { skipNode = null } = {}) {
  if (!targetRoot || !bag) return;
  targetRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(targetRoot.matrixWorld).invert();
  const buckets = new Map();
  const vcMats = new Map();

  const getVColInfo = (m) => {
    if (!m || !m.isMeshStandardMaterial) return null;
    if (m.map || m.alphaMap || m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap || m.emissiveMap) return null;
    if (m.transparent || (m.opacity ?? 1) < 0.999 || (m.alphaTest ?? 0) > 0) return null;
    if (m.userData && (m.userData.noPixelShade || m.userData._noVColBake)) return null;
    if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
    if (m.emissive && (m.emissive.r > 0.005 || m.emissive.g > 0.005 || m.emissive.b > 0.005) && (m.emissiveIntensity ?? 1) > 0.01) {
      return null;
    }
    const rough = Math.round((m.roughness ?? 0.86) * 20) / 20;
    const metal = Math.round((m.metalness ?? 0.0) * 20) / 20;
    const key = `VC|${rough}|${metal}|${m.flatShading ? 1 : 0}|${m.side}`;
    let shared = vcMats.get(key);
    if (!shared) {
      shared = bag.trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: rough,
        metalness: metal,
        flatShading: !!m.flatShading,
        side: m.side,
        vertexColors: true,
      }));
      vcMats.set(key, shared);
    }
    return { key, mat: shared };
  };

  const collect = (node) => {
    if (node !== targetRoot && skipNode && skipNode(node)) return;
    if (!node.visible) return;
    if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh) {
      const geo = node.geometry;
      const mat = node.material;
      if (geo && mat && !Array.isArray(mat) && geo.attributes?.position?.itemSize === 3 && !geo.attributes.aCrown) {
        const vc = getVColInfo(mat);
        const castSh = !!node.castShadow;
        const recvSh = !!node.receiveShadow;
        const ro = node.renderOrder || 0;
        const bucketKey = vc
          ? `${vc.key}|${castSh ? 1 : 0}|${recvSh ? 1 : 0}|${ro}`
          : `M:${mat.uuid}|${castSh ? 1 : 0}|${recvSh ? 1 : 0}|${ro}`;
        let b = buckets.get(bucketKey);
        if (!b) {
          b = { mat: vc ? vc.mat : mat, bakeColor: !!vc, castShadow: castSh, receiveShadow: recvSh, renderOrder: ro, parts: [] };
          buckets.set(bucketKey, b);
        }
        const localMat = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
        b.parts.push({ node, geo, localMat, srcMat: mat });
      }
      return;
    }
    const ch = node.children;
    for (let i = 0; i < ch.length; i++) collect(ch[i]);
  };
  collect(targetRoot);

  const v3 = new THREE.Vector3();
  const n3 = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (const b of buckets.values()) {
    if (b.parts.length < 2) continue;
    const needUV = !!(b.mat.map || b.mat.alphaMap || b.mat.normalMap || b.mat.bumpMap || b.mat.roughnessMap || b.mat.emissiveMap);
    const needCol = b.bakeColor;
    let totalVerts = 0;
    const prepared = [];

    for (let pi = 0; pi < b.parts.length; pi++) {
      const p = b.parts[pi];
      const g = p.geo;
      const pos = g.attributes.position;
      let nor = g.attributes.normal;
      if (!nor || nor.itemSize !== 3) {
        g.computeVertexNormals();
        nor = g.attributes.normal;
      }
      const uv = needUV && g.attributes.uv && g.attributes.uv.itemSize === 2 ? g.attributes.uv : null;
      const idx = g.index;
      const rawCount = idx ? idx.count : pos.count;
      const triCount = rawCount - (rawCount % 3);
      if (triCount <= 0) continue;
      prepared.push({ pos, nor, uv, idx, triCount, localMat: p.localMat, srcMat: p.srcMat, node: p.node });
      totalVerts += triCount;
    }
    if (prepared.length < 2 || totalVerts <= 0) continue;

    const posOut = new Float32Array(totalVerts * 3);
    const norOut = new Float32Array(totalVerts * 3);
    const uvOut = needUV ? new Float32Array(totalVerts * 2) : null;
    const colOut = needCol ? new Float32Array(totalVerts * 3) : null;
    let vOff = 0;

    for (let pi = 0; pi < prepared.length; pi++) {
      const p = prepared[pi];
      const flipped = p.localMat.determinant() < 0;
      nMat.getNormalMatrix(p.localMat);
      const mr = p.srcMat.color ? p.srcMat.color.r : 1;
      const mg = p.srcMat.color ? p.srcMat.color.g : 1;
      const mb = p.srcMat.color ? p.srcMat.color.b : 1;

      for (let i = 0; i < p.triCount; i += 3) {
        const o0 = vOff + i;
        const o1 = vOff + (flipped ? i + 2 : i + 1);
        const o2 = vOff + (flipped ? i + 1 : i + 2);
        const outs = [o0, o1, o2];
        for (let k = 0; k < 3; k++) {
          const vi = p.idx ? p.idx.getX(i + k) : (i + k);
          const oi = outs[k];
          v3.fromBufferAttribute(p.pos, vi).applyMatrix4(p.localMat);
          posOut[oi * 3] = v3.x;
          posOut[oi * 3 + 1] = v3.y;
          posOut[oi * 3 + 2] = v3.z;

          n3.fromBufferAttribute(p.nor, vi).applyMatrix3(nMat).normalize();
          norOut[oi * 3] = n3.x;
          norOut[oi * 3 + 1] = n3.y;
          norOut[oi * 3 + 2] = n3.z;

          if (uvOut && p.uv) {
            uvOut[oi * 2] = p.uv.getX(vi);
            uvOut[oi * 2 + 1] = p.uv.getY(vi);
          }
          if (colOut) {
            colOut[oi * 3] = mr;
            colOut[oi * 3 + 1] = mg;
            colOut[oi * 3 + 2] = mb;
          }
        }
      }
      vOff += p.triCount;
      if (p.node.parent) p.node.parent.remove(p.node);
    }

    const mergedGeo = bag.trackGeo(new THREE.BufferGeometry());
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
    if (uvOut) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
    if (colOut) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, b.mat);
    mergedMesh.castShadow = b.castShadow;
    mergedMesh.receiveShadow = b.receiveShadow;
    mergedMesh.renderOrder = b.renderOrder;
    mergedMesh.name = 'VC_StaticBatch';
    targetRoot.add(mergedMesh);
  }
}

// 均等圆润花球四季花境（与主校园老主楼/图书馆广场 #407/#410 花境完全同源）
function addCampusFlowerBed(parent, bag, x, z, w, d, seed = 17) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const curbM = bag.mat(CAMPUS_PALETTE.curbGray, { roughness: 0.85 });
  const soilM = bag.mat(CAMPUS_PALETTE.soil, { roughness: 0.96 });
  const leafM = bag.mat(0x4b9850, { roughness: 0.90 });
  const cols = [0xe85a82, 0xf4a434, 0xf8e9c4, 0xec6d62, 0x62b458];
  const flowerMats = cols.map((c) => bag.mat(c, { roughness: 0.88 }));

  bag.box(g, w, 0.28, d, curbM, 0, 0.14, 0, 0, 0, 0, true, true);
  bag.box(g, w - 0.34, 0.24, d - 0.34, soilM, 0, 0.19, 0, 0, 0, 0, false, true);

  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const sph = bag.trackGeo(new THREE.IcosahedronGeometry(0.16, 1));
  const nx = Math.max(2, Math.floor((w - 0.5) / 0.34));
  const nz = Math.max(2, Math.floor((d - 0.5) / 0.34));
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const fx = -((nx - 1) * 0.5) * 0.32 + ix * 0.32 + (rnd() - 0.5) * 0.08;
      const fz = -((nz - 1) * 0.5) * 0.32 + iz * 0.32 + (rnd() - 0.5) * 0.08;
      const isLeaf = rnd() < 0.34;
      const m = new THREE.Mesh(sph, isLeaf ? leafM : flowerMats[Math.floor(rnd() * flowerMats.length)]);
      const sc = 0.82 + rnd() * 0.36;
      m.position.set(fx, 0.33 + (isLeaf ? -0.02 : rnd() * 0.08), fz);
      m.scale.set(sc, sc * 0.92, sc);
      m.castShadow = false;
      m.receiveShadow = true;
      g.add(m);
    }
  }
  parent.add(g);
  return g;
}

// 清晰像素水彩风 Canvas 贴图工厂（启用三线性 Mipmap + 4× 各向异性，近锐远不闪）
function makeTextCanvasTexture(bag, w, h, drawFn, { repeat = false } = {}) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = bag.trackTex(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function hexToRgbTuple(hexInt) {
  return [(hexInt >> 16) & 255, (hexInt >> 8) & 255, hexInt & 255];
}

function shiftRgb(r, g, b, dr, dg = dr, db = dr) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c(r + dr)},${c(g + dg)},${c(b + db)})`;
}

// 通用手绘木纹贴图（LRU 跨切换共享缓存，256×256 显存省 75%，彻底告别纯色塑料方块！）
export function makeWoodPlankTex(bag, hexInt = 0xc89b6e, { planks = 8, seed = 41, repeatX = 1, repeatY = 1 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return getCachedCanvasTexture(`wood:${hexInt}:${planks}:${seed}`, 256, 256, (ctx, W, H) => {
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    ctx.fillStyle = shiftRgb(R, G, B, 0);
    ctx.fillRect(0, 0, W, H);
    const rh = H / planks;
    for (let r = 0; r < planks; r++) {
      const y = r * rh;
      const tone = (rnd() - 0.5) * 18;
      ctx.fillStyle = shiftRgb(R, G, B, tone, tone * 0.88, tone * 0.72);
      ctx.fillRect(0, y, W, rh);
      for (let k = 0; k < 10; k++) {
        const gy = y + 2 + rnd() * (rh - 4);
        const gx = rnd() * W * 0.72;
        const gw = 38 + rnd() * 110;
        const dark = rnd() > 0.42;
        ctx.fillStyle = dark ? 'rgba(58,36,18,0.068)' : 'rgba(255,244,224,0.07)';
        ctx.fillRect(gx, gy, gw, 1.2 + rnd() * 1.4);
      }
      if (r % 3 === 1) {
        const kx = 28 + rnd() * (W - 56);
        ctx.fillStyle = 'rgba(72,46,24,0.09)';
        ctx.beginPath();
        ctx.ellipse(kx, y + rh * 0.52, 7, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const jointX = ((r * 89 + 34) % (W - 36)) + 18;
      ctx.fillStyle = 'rgba(54,34,16,0.16)';
      ctx.fillRect(jointX, y + 1, 1.4, rh - 2);
      ctx.fillStyle = 'rgba(54,34,16,0.19)';
      ctx.fillRect(0, y, W, 1.3);
      ctx.fillStyle = 'rgba(255,248,232,0.11)';
      ctx.fillRect(0, y + 1.4, W, 1.0);
    }
  }, { repeat: true, repeatX, repeatY });
}

// 精品人字拼（Herringbone）温润实木地板贴图（0 额外三角形，立刻提升居室精致度！）
export function makeHerringboneTex(bag, hexInt = 0xd8b990, { seed = 202, repeatX = 1, repeatY = 1 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return getCachedCanvasTexture(`herringbone:${hexInt}:${seed}`, 256, 256, (ctx, W, H) => {
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    ctx.fillStyle = shiftRgb(R, G, B, 0);
    ctx.fillRect(0, 0, W, H);
    const colW = 32;
    const rowH = 32;
    const drawChevron = (x0, y0, dir, toneShift) => {
      ctx.save();
      ctx.beginPath();
      if (dir > 0) {
        ctx.moveTo(x0, y0 + rowH * 0.5);
        ctx.lineTo(x0 + colW, y0);
        ctx.lineTo(x0 + colW, y0 + rowH);
        ctx.lineTo(x0, y0 + rowH * 1.5);
      } else {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + colW, y0 + rowH * 0.5);
        ctx.lineTo(x0 + colW, y0 + rowH * 1.5);
        ctx.lineTo(x0, y0 + rowH);
      }
      ctx.closePath();
      ctx.fillStyle = shiftRgb(R, G, B, toneShift, toneShift * 0.88, toneShift * 0.72);
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = toneShift >= 0 ? 'rgba(68,42,20,0.07)' : 'rgba(255,248,232,0.08)';
      ctx.lineWidth = 1.2;
      for (let g = 0; g < 3; g++) {
        const gy = y0 + 6 + g * 9;
        ctx.beginPath();
        if (dir > 0) { ctx.moveTo(x0, gy + rowH * 0.5); ctx.lineTo(x0 + colW, gy); }
        else { ctx.moveTo(x0, gy); ctx.lineTo(x0 + colW, gy + rowH * 0.5); }
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(62,38,18,0.17)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (dir > 0) {
        ctx.moveTo(x0, y0 + rowH * 0.5);
        ctx.lineTo(x0 + colW, y0);
        ctx.lineTo(x0 + colW, y0 + rowH);
      } else {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + colW, y0 + rowH * 0.5);
        ctx.lineTo(x0 + colW, y0 + rowH * 1.5);
      }
      ctx.stroke();
    };
    const tones = [-9, 6, -3, 11, -7, 4, -10, 8];
    for (let c = 0; c < W / colW; c++) {
      const dir = c % 2 === 0 ? 1 : -1;
      for (let r = -1; r <= H / rowH; r++) {
        const idx = ((r + 8) * 3 + c * 5) % tones.length;
        const jitter = (rnd() - 0.5) * 4;
        drawChevron(c * colW, r * rowH, dir, tones[idx] + jitter);
      }
    }
  }, { repeat: true, repeatX, repeatY });
}

// 柔和手绘织物/地毯/沙发肌理贴图（border=true 时绘制精品编织双滚边、四角菱纹与两侧短流苏，0 额外三角形！）
export function makeFabricTex(bag, hexInt = 0x528096, { border = false, seed = 77 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return getCachedCanvasTexture(`fab:${hexInt}:${border ? 1 : 0}:${seed}`, 256, 256, (ctx, W, H) => {
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    ctx.fillStyle = shiftRgb(R, G, B, 0);
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(30,24,18,0.045)';
      ctx.fillRect(0, y, W, 2);
    }
    for (let x = 0; x < W; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? 'rgba(255,250,242,0.035)' : 'rgba(28,22,16,0.03)';
      ctx.fillRect(x, 0, 2, H);
    }
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,242,0.065)' : 'rgba(28,24,20,0.05)';
      ctx.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 24, 2 + rnd() * 3);
    }
    if (border) {
      const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, 16, W * 0.5, H * 0.5, W * 0.56);
      rg.addColorStop(0, 'rgba(255,250,240,0.10)');
      rg.addColorStop(1, 'rgba(36,28,20,0.08)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = shiftRgb(R, G, B, 22, 20, 16);
      for (let y = 14; y < H - 14; y += 7) {
        ctx.fillRect(1, y, 7, 3);
        ctx.fillRect(W - 8, y, 7, 3);
      }
      ctx.strokeStyle = shiftRgb(R, G, B, -30, -28, -26);
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 10, W - 24, H - 20);
      ctx.strokeStyle = 'rgba(255,248,236,0.34)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(21, 19, W - 42, H - 38);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = shiftRgb(R, G, B, -22, -20, -18);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(28, 26, W - 56, H - 52);
      ctx.setLineDash([]);
      ctx.fillStyle = shiftRgb(R, G, B, -32, -26, -22);
      for (const [cx, cy] of [[36, 34], [W - 36, 34], [36, H - 34], [W - 36, H - 34]]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx - 6, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }, { repeat: !border });
}

// 建筑墙面水彩肌理贴图（砂岩抹灰 / 清水混凝土 / 暖木护墙板 / 复古红砖 / 鼠尾草灰泥 / 海棠樱花墙 / 白石）
export function makeWallTexture(bag, wallStyle, hexInt, { repeatX = 1, repeatY = 1 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return getCachedCanvasTexture(`wall:${wallStyle}:${hexInt}`, 256, 256, (ctx, W, H) => {
    let s = (hexInt ^ 0x9e3779b9) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const grd = ctx.createLinearGradient(0, H, 0, 0);
    grd.addColorStop(0, shiftRgb(R, G, B, -13, -12, -10));
    grd.addColorStop(0.32, shiftRgb(R, G, B, -2, -2, -1));
    grd.addColorStop(1, shiftRgb(R, G, B, 10, 9, 7));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    if (wallStyle === 'brick_red') {
      const rows = 12;
      const rh = H / rows;
      const bw = W / 5;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= 5; c++) {
          const d = (rnd() - 0.5) * 18;
          ctx.fillStyle = shiftRgb(R, G, B, d, d * 0.78, d * 0.65);
          ctx.fillRect(c * bw + off + 1.8, r * rh + 1.8, bw - 3.6, rh - 3.6);
        }
      }
      ctx.fillStyle = 'rgba(235,226,210,0.22)';
      for (let r = 0; r < rows; r++) ctx.fillRect(0, r * rh, W, 1.6);
    } else if (wallStyle === 'modern_gray' || wallStyle === 'charcoal_slate') {
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(248,252,255,0.055)' : 'rgba(22,28,36,0.08)';
        ctx.beginPath();
        ctx.arc(rnd() * W, rnd() * H, 12 + rnd() * 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = wallStyle === 'charcoal_slate' ? 'rgba(18,22,28,0.22)' : 'rgba(72,84,98,0.14)';
      ctx.fillRect(0, H * 0.5, W, 1.5);
      for (const bx of [W * 0.25, W * 0.75]) {
        for (const by of [H * 0.25, H * 0.75]) {
          ctx.fillStyle = wallStyle === 'charcoal_slate' ? 'rgba(210,220,235,0.14)' : 'rgba(64,76,90,0.24)';
          ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (wallStyle === 'dark_acoustic_panel') {
      // 极客桌面爆款：黑胡桃吸音木格栅护墙板（深炭吸音毛毡底 + 温润深胡桃垂直条板 + 木纹微影）
      ctx.fillStyle = '#202329';
      ctx.fillRect(0, 0, W, H);
      const slats = 12;
      const step = W / slats;
      for (let i = 0; i < slats; i++) {
        const sx = i * step + 3.2;
        const sw = step - 6.4;
        const tone = (rnd() - 0.5) * 14;
        ctx.fillStyle = shiftRgb(96, 68, 48, tone, tone * 0.85, tone * 0.72);
        ctx.fillRect(sx, 0, sw, H);
        ctx.fillStyle = 'rgba(255,232,204,0.09)';
        ctx.fillRect(sx, 0, 2.2, H);
        ctx.fillStyle = 'rgba(18,14,12,0.22)';
        ctx.fillRect(sx + sw - 2.0, 0, 2.0, H);
        for (let k = 0; k < 10; k++) {
          ctx.fillStyle = k % 2 ? 'rgba(42,26,16,0.12)' : 'rgba(220,180,140,0.06)';
          ctx.fillRect(sx + 2 + rnd() * (sw - 4), rnd() * H, 1.4, 18 + rnd() * 44);
        }
      }
      ctx.fillStyle = 'rgba(14,18,24,0.20)';
      ctx.fillRect(0, H * 0.5, W, 1.4);
    } else if (wallStyle === 'cyber_hex_wall') {
      // 赛博碳纤六边形吸音壁板（无缝六边形网格 + 哑光斜切高光 + 极微冰蓝科技接缝）
      ctx.fillStyle = '#232934';
      ctx.fillRect(0, 0, W, H);
      const cols = 4;
      const rows = 4;
      const dx = W / cols;
      const dy = H / rows;
      const rad = dx * 0.52;
      const drawHex = (cx, cy, tone) => {
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI / 3) * a + Math.PI / 6;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = shiftRgb(46, 54, 66, tone, tone, tone + 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(98,176,226,0.18)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        // 内侧微妙立体斜角高光
        ctx.beginPath();
        for (let a = 0; a < 3; a++) {
          const ang = (Math.PI / 3) * a - Math.PI / 2;
          const px = cx + Math.cos(ang) * (rad * 0.80);
          const py = cy + Math.sin(ang) * (rad * 0.80);
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(220,238,255,0.09)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      };
      for (let r = -1; r <= rows + 1; r++) {
        for (let c = -1; c <= cols + 1; c++) {
          const cx = c * dx + ((r & 1) ? dx * 0.5 : 0);
          const cy = r * dy;
          drawHex(cx, cy, ((r * 3 + c * 5) % 5 - 2) * 3.2);
        }
      }
    } else if (wallStyle === 'navy_blueprint') {
      // 深海蓝极简航空壁纸：深海哑光蓝灰底 + 细腻水彩云纹 + 极细工程蓝图十字标线
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(130,184,232,0.055)' : 'rgba(14,24,38,0.08)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 14 + rnd() * 28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(136,198,244,0.10)';
      ctx.lineWidth = 1.0;
      for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(168,220,255,0.22)';
      ctx.lineWidth = 1.2;
      for (let x = 32; x < W; x += 64) {
        for (let y = 32; y < H; y += 64) {
          ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke();
        }
      }
    } else if (wallStyle === 'olive_plaster') {
      // 复古墨绿威尼斯灰泥墙（配黑胶唱片/胡桃木高级质感拉满）
      for (let i = 0; i < 56; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(168,192,158,0.075)' : 'rgba(34,46,36,0.085)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 14 + rnd() * 34, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(210,224,198,0.05)' : 'rgba(28,38,30,0.06)';
        ctx.fillRect(rnd() * W, rnd() * H, 32 + rnd() * 58, 2 + rnd() * 2.5);
      }
    } else if (wallStyle === 'cream_microcement') {
      // 奶油微水泥极简墙（丝绒柔雾肌理，清透高质感）
      for (let i = 0; i < 52; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,253,246,0.10)' : 'rgba(162,150,132,0.045)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 18 + rnd() * 36, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = 'rgba(148,136,120,0.035)';
        ctx.fillRect(rnd() * W, rnd() * H, 36 + rnd() * 64, 1.5);
      }
    } else if (wallStyle === 'industrial_concrete') {
      // 清水工业模板混凝土墙（安藤忠雄风格大板拼缝 + 经典对拉螺栓孔 + 细腻水泥云雾）
      for (let i = 0; i < 46; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(232,238,244,0.07)' : 'rgba(42,48,56,0.08)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 14 + rnd() * 28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(38,44,52,0.24)';
      ctx.fillRect(0, H * 0.33, W, 1.8);
      ctx.fillRect(0, H * 0.66, W, 1.8);
      ctx.fillRect(W * 0.5, 0, 1.8, H);
      for (const bx of [W * 0.16, W * 0.34, W * 0.66, W * 0.84]) {
        for (const by of [H * 0.165, H * 0.50, H * 0.835]) {
          ctx.fillStyle = 'rgba(30,36,42,0.34)';
          ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(225,232,238,0.18)';
          ctx.beginPath(); ctx.arc(bx - 0.8, by - 0.8, 1.1, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (wallStyle === 'sakura_plaster') {
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,246,250,0.11)' : 'rgba(222,162,182,0.07)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 14 + rnd() * 30, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(244,174,198,0.16)' : 'rgba(255,250,252,0.20)';
        ctx.beginPath();
        ctx.ellipse(rnd() * W, rnd() * H, 4.5, 2.2, rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (let i = 0; i < 48; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const rad = 12 + rnd() * 32;
        ctx.fillStyle = i % 2 ? 'rgba(255,250,240,0.07)' : 'rgba(92,82,68,0.045)';
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,248,236,0.055)' : 'rgba(76,68,58,0.035)';
        ctx.fillRect(rnd() * W, rnd() * H, 28 + rnd() * 54, 1.5 + rnd() * 2);
      }
    }
  }, { repeat: true, repeatX, repeatY });
}

// 悬浮微缩地台建筑切面土石肌理（拒绝光秃单色厚块！）
function makeSlabCrossTex(bag, hexInt, { strata = true, repeatX = 1, repeatY = 1 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return getCachedCanvasTexture(`slab:${hexInt}:${strata ? 1 : 0}`, 256, 64, (ctx, W, H) => {
    let s = (hexInt ^ 0x51f23) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, shiftRgb(R, G, B, 10));
    grd.addColorStop(0.55, shiftRgb(R, G, B, 0));
    grd.addColorStop(1, shiftRgb(R, G, B, -18));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    if (strata) {
      for (let i = 0; i < 5; i++) {
        const y = (i + 0.5) * (H / 5);
        ctx.fillStyle = i % 2 ? 'rgba(255,246,230,0.06)' : 'rgba(24,18,12,0.09)';
        ctx.fillRect(0, y, W, 2.5 + rnd() * 3.5);
      }
      for (let i = 0; i < 56; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,246,232,0.08)' : 'rgba(24,18,14,0.11)';
        ctx.fillRect(rnd() * W, rnd() * H, 3 + rnd() * 9, 1.5 + rnd() * 3);
      }
    }
  }, { repeat: true, repeatX, repeatY });
}

// 柔和地面-墙根/内墙角烘焙 Contact-AO 渐变阴影带（全局共享 1 张 16×64 贴图 + 同材质合批 = 1 DrawCall 立体接地感！）
export function addContactAOStrip(parent, bag, w, d, x, y, z, rotY = 0, strength = 0.24, { vertical = false } = {}) {
  const tex = getCachedCanvasTexture('decal:ao_strip', 16, 64, (ctx, W, H) => {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, 'rgba(16, 26, 40, 1.0)');
    grd.addColorStop(0.45, 'rgba(16, 26, 40, 0.42)');
    grd.addColorStop(1, 'rgba(16, 26, 40, 0.0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
  }, { core: true });
  if (!tex) return;
  const op = Math.max(0.05, Math.min(0.6, Number(strength) || 0.24));
  const matKey = `decal_ao_${Math.round(op * 100)}`;
  const mat = bag.cachedDecalMat
    ? bag.cachedDecalMat(matKey, () => new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }))
    : bag.trackMat(new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }));
  const geo = bag.trackGeo(new THREE.PlaneGeometry(w, d));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ';
  if (vertical) {
    m.rotation.y = rotY;
    m.rotation.z = vertical === 'neg' ? -Math.PI / 2 : Math.PI / 2;
  } else {
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = rotY;
  }
  m.position.set(x, y, z);
  m.renderOrder = 2;
  parent.add(m);
  return m;
}

// 家具/地台底部柔和椭圆接触阴影（全局共享 1 张 64×64 径向阴影，彻底消除家具“飘在木地板上”的塑料感！）
export function addSoftShadowPad(parent, bag, w, d, x, y, z, opacity = 0.22) {
  const tex = getCachedCanvasTexture('decal:soft_shadow', 64, 64, (ctx, W, H) => {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 4, W * 0.5, H * 0.5, W * 0.48);
    g.addColorStop(0, 'rgba(18, 24, 34, 0.92)');
    g.addColorStop(0.58, 'rgba(18, 24, 34, 0.48)');
    g.addColorStop(1, 'rgba(18, 24, 34, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }, { core: true });
  if (!tex) return;
  const op = Math.max(0.05, Math.min(0.55, Number(opacity) || 0.22));
  const matKey = `decal_sh_${Math.round(op * 100)}`;
  const mat = bag.cachedDecalMat
    ? bag.cachedDecalMat(matKey, () => new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }))
    : bag.trackMat(new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }));
  const geo = bag.trackGeo(new THREE.PlaneGeometry(w, d));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 2;
  parent.add(m);
  return m;
}

// 零动态光源暖光晕贴片（壁灯洗墙暖光 / 落地灯与台灯桌面暖光斑，共享 64×64 贴图 + AdditiveBlending，0 PointLight 开销！）
export function addWarmGlowHalo(parent, bag, w, h, x, y, z, { rotX = 0, rotY = 0, opacity = 0.30, color = 0xffcf78 } = {}) {
  const tex = getCachedCanvasTexture('decal:warm_glow', 64, 64, (ctx, W, H) => {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 2, W * 0.5, H * 0.5, W * 0.48);
    g.addColorStop(0, 'rgba(255, 244, 212, 1.0)');
    g.addColorStop(0.38, 'rgba(255, 212, 134, 0.52)');
    g.addColorStop(0.74, 'rgba(255, 186, 98, 0.16)');
    g.addColorStop(1, 'rgba(255, 178, 86, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }, { core: true });
  if (!tex) return;
  const op = Math.max(0.04, Math.min(0.9, Number(opacity) || 0.30));
  const matKey = `decal_glow_${color}_${Math.round(op * 100)}`;
  const mat = bag.cachedDecalMat
    ? bag.cachedDecalMat(matKey, () => {
      const m = new THREE.MeshBasicMaterial({
        color, map: tex, transparent: true, opacity: op, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
      });
      m.userData.noPixelShade = true;
      m.userData.vcWarmGlow = { baseOpacity: op, baseColor: color };
      return m;
    })
    : bag.trackMat(new THREE.MeshBasicMaterial({
      color, map: tex, transparent: true, opacity: op, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    }));
  const geo = bag.trackGeo(new THREE.PlaneGeometry(w, h));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ';
  m.rotation.x = rotX;
  m.rotation.y = rotY;
  m.position.set(x, y, z);
  m.renderOrder = 4;
  parent.add(m);
  return m;
}

// 窗边斜阳落地光斑（共享 1 张 128×128 柔焦窗格光影，0 光源、1 DrawCall 瞬间点亮整个房间的午后治愈氛围！）
export function addWindowSunbeam(parent, bag, w, d, x, y, z, rotY = 0, opacity = 0.24) {
  const tex = getCachedCanvasTexture('decal:window_sunbeam', 128, 128, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0.0, 'rgba(255, 246, 214, 0.92)');
    grd.addColorStop(0.45, 'rgba(255, 236, 186, 0.56)');
    grd.addColorStop(0.82, 'rgba(255, 224, 158, 0.16)');
    grd.addColorStop(1.0, 'rgba(255, 218, 146, 0.0)');
    ctx.fillStyle = grd;
    const panes = [
      [10, 6, 48, 52],
      [70, 6, 48, 52],
      [10, 64, 48, 56],
      [70, 64, 48, 56],
    ];
    for (const [px, py, pw, ph] of panes) {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, 8);
      else ctx.rect(px, py, pw, ph);
      ctx.fill();
    }
    const halo = ctx.createRadialGradient(W * 0.5, H * 0.35, 10, W * 0.5, H * 0.45, W * 0.54);
    halo.addColorStop(0, 'rgba(255, 242, 204, 0.26)');
    halo.addColorStop(1, 'rgba(255, 236, 188, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
  }, { core: true });
  if (!tex) return;
  const op = Math.max(0.04, Math.min(0.65, Number(opacity) || 0.24));
  const matKey = `decal_sunbeam_${Math.round(op * 100)}`;
  const mat = bag.cachedDecalMat
    ? bag.cachedDecalMat(matKey, () => {
      const m = new THREE.MeshBasicMaterial({
        color: 0xffe8b0, map: tex, transparent: true, opacity: op, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
      });
      m.userData.noPixelShade = true;
      m.userData.vcSunbeam = { baseOpacity: op };
      return m;
    })
    : bag.trackMat(new THREE.MeshBasicMaterial({
      color: 0xffe8b0, map: tex, transparent: true, opacity: op, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    }));
  const geo = bag.trackGeo(new THREE.PlaneGeometry(w, d));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ';
  m.rotation.x = -Math.PI / 2;
  m.rotation.y = rotY;
  m.position.set(x, y, z);
  m.renderOrder = 3;
  parent.add(m);
  return m;
}

// 极客赛博冰蓝格栅地板自发光贴图（暗面不发灰、科技线条清晰发光，零额外网格！）
function makeCyberFloorEmissiveTex(bag, { repeatX = 1, repeatY = 1 } = {}) {
  return getCachedCanvasTexture('floor:cyber_grid_emissive', 256, 256, (ctx, W, H) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(72, 212, 255, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.strokeStyle = 'rgba(64, 184, 245, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 0); ctx.lineTo(W * 0.5, H);
    ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5);
    ctx.stroke();
    // 交叉节点高亮发光小方块 + 短电路走线
    ctx.fillStyle = '#8ef0ff';
    for (const [nx, ny] of [[0, 0], [W * 0.5, H * 0.5], [W * 0.5, 0], [0, H * 0.5]]) {
      ctx.fillRect(nx - 3, ny - 3, 6, 6);
    }
    ctx.strokeStyle = 'rgba(130, 148, 255, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(W * 0.20, H * 0.25); ctx.lineTo(W * 0.35, H * 0.25); ctx.lineTo(W * 0.42, H * 0.32);
    ctx.moveTo(W * 0.78, H * 0.75); ctx.lineTo(W * 0.64, H * 0.75); ctx.lineTo(W * 0.58, H * 0.68);
    ctx.stroke();
    ctx.fillStyle = '#c48eff';
    ctx.fillRect(W * 0.20 - 2.5, H * 0.25 - 2.5, 5, 5);
    ctx.fillRect(W * 0.78 - 2.5, H * 0.75 - 2.5, 5, 5);
  }, { repeat: true, repeatX, repeatY });
}

// 实时滚动 RGB 跑马灯带无缝循环渐变贴图（每间房独占实例以独立滚动 offset，dispose 自动释放，0 每帧内存分配！）
function makeRgbMarqueeTexture(bag, palette = 'rainbow', { vertical = false, repeat = 1.0 } = {}) {
  if (typeof document === 'undefined') return null;
  const W = vertical ? 16 : 256;
  const H = vertical ? 256 : 16;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const grd = vertical
    ? ctx.createLinearGradient(0, 0, 0, H)
    : ctx.createLinearGradient(0, 0, W, 0);
  const stops = palette === 'cyber'
    ? [[0.00, '#2ce6ff'], [0.22, '#4a8cff'], [0.46, '#ae54ff'], [0.70, '#ff48a8'], [0.88, '#4a8cff'], [1.00, '#2ce6ff']]
    : palette === 'aurora'
      ? [[0.00, '#36f4aa'], [0.28, '#32d8ff'], [0.56, '#6476ff'], [0.80, '#b458ff'], [1.00, '#36f4aa']]
      : [[0.00, '#ff4898'], [0.16, '#ff9838'], [0.32, '#ffe04a'], [0.48, '#3ef09a'], [0.64, '#36d6ff'], [0.80, '#6a78ff'], [0.92, '#cf58ff'], [1.00, '#ff4898']];
  for (const [p, col] of stops) grd.addColorStop(p, col);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
  // 中心灯珠亮芯 + 像素 LED 灯珠微颗粒感（让跑马灯肉眼一眼就能看清在高速流动！）
  const core = vertical
    ? ctx.createLinearGradient(0, 0, W, 0)
    : ctx.createLinearGradient(0, 0, 0, H);
  core.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  core.addColorStop(0.5, 'rgba(255,255,255,0.42)');
  core.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, W, H);
  // 流光脉冲节点（高亮白色追踪光点，使跑马动态极度清晰）
  for (let i = 0; i < 4; i++) {
    const pos = ((i + 0.35) / 4) * (vertical ? H : W);
    const rg = vertical
      ? ctx.createRadialGradient(W * 0.5, pos, 1, W * 0.5, pos, 22)
      : ctx.createRadialGradient(pos, H * 0.5, 1, pos, H * 0.5, 22);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }
  const tex = bag.trackTex(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  if (vertical) tex.repeat.set(1, repeat);
  else tex.repeat.set(repeat, 1);
  return tex;
}

export function makeFloorTexture(bag, style, { repeatX = 1, repeatY = 1 } = {}) {
  if (style === 'oak_planks') return makeWoodPlankTex(bag, 0xc99f70, { planks: 10, seed: 101, repeatX, repeatY });
  if (style === 'herringbone') return makeHerringboneTex(bag, 0xd8b990, { seed: 202, repeatX, repeatY });
  if (style === 'dark_walnut') return makeWoodPlankTex(bag, 0x76553c, { planks: 10, seed: 309, repeatX, repeatY });
  if (style === 'dark_herringbone') return makeHerringboneTex(bag, 0x6b4b34, { seed: 247, repeatX, repeatY });
  if (style === 'rgb_edge_floor') return makeWoodPlankTex(bag, 0x434048, { planks: 10, seed: 355, repeatX, repeatY });
  if (style === 'rooftop_deck') return makeWoodPlankTex(bag, 0xb88c62, { planks: 12, seed: 303, repeatX, repeatY });
  if (style === 'slate_tile') {
    return getCachedCanvasTexture('floor:slate_tile', 256, 256, (ctx, W, H) => {
      let s = 6123;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      ctx.fillStyle = '#2d333c';
      ctx.fillRect(0, 0, W, H);
      const rows = 2, cols = 2;
      const tw = W / cols, th = H / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (tw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * tw + off;
          const y = r * th;
          const d = (rnd() - 0.5) * 14;
          ctx.fillStyle = shiftRgb(64, 72, 82, d, d, d + 2);
          ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
          ctx.fillStyle = 'rgba(220,234,248,0.06)';
          ctx.fillRect(x + 3, y + 3, tw - 6, 3);
        }
      }
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(210,224,238,0.05)' : 'rgba(20,24,30,0.07)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 10 + rnd() * 24, 0, Math.PI * 2); ctx.fill();
      }
    }, { repeat: true, repeatX, repeatY });
  }
  if (style === 'checkered_retro') {
    return getCachedCanvasTexture('floor:checkered_retro', 256, 256, (ctx, W, H) => {
      let s = 7331;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const cells = 4;
      const cw = W / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const dark = (r + c) % 2 === 1;
          const d = (rnd() - 0.5) * 8;
          ctx.fillStyle = dark ? shiftRgb(58, 64, 74, d) : shiftRgb(234, 228, 214, d);
          ctx.fillRect(c * cw, r * cw, cw, cw);
          ctx.strokeStyle = 'rgba(92,90,86,0.22)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(c * cw + 0.8, r * cw + 0.8, cw - 1.6, cw - 1.6);
        }
      }
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,252,244,0.06)' : 'rgba(32,36,42,0.055)';
        ctx.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 10, 2 + rnd() * 4);
      }
    }, { repeat: true, repeatX, repeatY });
  }
  if (style === 'cream_terrazzo') {
    return getCachedCanvasTexture('floor:cream_terrazzo', 256, 256, (ctx, W, H) => {
      let s = 9187;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,252,246,0.12)' : 'rgba(192,182,166,0.07)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 12 + rnd() * 24, 0, Math.PI * 2); ctx.fill();
      }
      const chipCols = ['#d28668', '#7ea088', '#dfb462', '#7a9ab2', '#8e7c72', '#c8b498', '#525c68'];
      for (let i = 0; i < 120; i++) {
        const cx = rnd() * W, cy = rnd() * H;
        const rad = 2.4 + rnd() * 5.2;
        ctx.fillStyle = chipCols[Math.floor(rnd() * chipCols.length)];
        ctx.beginPath();
        const sides = 4 + Math.floor(rnd() * 3);
        for (let k = 0; k < sides; k++) {
          const ang = (k / sides) * Math.PI * 2 + rnd() * 0.4;
          const rr = rad * (0.65 + rnd() * 0.45);
          const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(156,148,136,0.22)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(0.7, 0.7, W - 1.4, H - 1.4);
    }, { repeat: true, repeatX, repeatY });
  }
  if (style === 'cyber_grid_floor') {
    return getCachedCanvasTexture('floor:cyber_grid_floor', 256, 256, (ctx, W, H) => {
      let s = 5519;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      ctx.fillStyle = '#242b36';
      ctx.fillRect(0, 0, W, H);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const d = (rnd() - 0.5) * 10;
          ctx.fillStyle = shiftRgb(42, 50, 62, d, d, d + 3);
          ctx.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
        }
      }
      ctx.strokeStyle = 'rgba(72, 212, 255, 0.46)';
      ctx.lineWidth = 2.0;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      ctx.strokeStyle = 'rgba(72, 186, 240, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, 0); ctx.lineTo(W * 0.5, H);
      ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 232, 255, 0.62)';
      for (const [nx, ny] of [[10, 10], [118, 10], [10, 118], [118, 118], [138, 138], [246, 138], [138, 246], [246, 246]]) {
        ctx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
      }
    }, { repeat: true, repeatX, repeatY });
  }
  if (style === 'starry_wood') {
    return getCachedCanvasTexture('floor:starry_wood', 256, 256, (ctx, W, H) => {
      let s = 4421;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const planks = 8;
      const rh = H / planks;
      for (let r = 0; r < planks; r++) {
        const y = r * rh;
        const tone = (rnd() - 0.5) * 14;
        ctx.fillStyle = shiftRgb(78, 62, 84, tone, tone * 0.85, tone);
        ctx.fillRect(0, y, W, rh);
        ctx.fillStyle = 'rgba(28,20,38,0.28)';
        ctx.fillRect(0, y, W, 1.4);
        const jx = ((r * 83 + 28) % (W - 34)) + 16;
        ctx.fillRect(jx, y + 1, 1.4, rh - 2);
      }
      for (let i = 0; i < 28; i++) {
        const sx = rnd() * W;
        const sy = rnd() * H;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(244,212,118,0.48)' : 'rgba(220,234,252,0.30)';
        ctx.fillRect(sx, sy, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
      }
    }, { repeat: true, repeatX, repeatY });
  }
  return getCachedCanvasTexture(`floor:${style || 'tatami_warm'}`, 256, 256, (ctx, W, H) => {
    let s = 8811;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    if (style === 'plaza_stone') {
      ctx.fillStyle = '#dad3c4';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 48; i++) {
        const r = 14 + rnd() * 26;
        ctx.fillStyle = i % 2 ? 'rgba(255,250,240,0.09)' : 'rgba(148,140,128,0.07)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 110; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,252,244,0.14)' : 'rgba(122,116,106,0.10)';
        ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
    } else if (style === 'aero_concrete') {
      ctx.fillStyle = '#c4cbd2';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 44; i++) {
        const r = 16 + rnd() * 30;
        ctx.fillStyle = i % 2 ? 'rgba(244,248,252,0.085)' : 'rgba(116,128,142,0.065)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 96; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(248,252,255,0.16)' : 'rgba(102,114,128,0.11)';
        ctx.fillRect(rnd() * W, rnd() * H, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
      }
    } else if (style === 'street_asphalt') {
      ctx.fillStyle = '#5c646d';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 54; i++) {
        const r = 12 + rnd() * 24;
        ctx.fillStyle = i % 2 ? 'rgba(130,140,152,0.085)' : 'rgba(54,60,68,0.09)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 150; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(218,224,230,0.12)' : 'rgba(42,48,54,0.14)';
        ctx.fillRect(rnd() * W, rnd() * H, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
      }
    } else if (style === 'grass_park') {
      ctx.fillStyle = '#85b266';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 52; i++) {
        const r = 14 + rnd() * 28;
        ctx.fillStyle = i % 2 ? 'rgba(166,204,116,0.14)' : 'rgba(92,142,76,0.11)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 110; i++) {
        const x = rnd() * W, y = rnd() * H;
        ctx.fillStyle = i % 2 ? 'rgba(192,222,132,0.22)' : 'rgba(72,118,62,0.18)';
        ctx.fillRect(x, y, 2, 4.5);
      }
    } else {
      ctx.fillStyle = '#dbd0aa';
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(176,162,118,0.15)' : 'rgba(255,250,234,0.11)';
        ctx.fillRect(0, y, W, 2);
      }
      for (let x = 0; x < W; x += 14) {
        ctx.fillStyle = 'rgba(162,148,108,0.07)';
        ctx.fillRect(x, 0, 1.5, H);
      }
      ctx.strokeStyle = 'rgba(108,92,66,0.28)';
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, W - 6, H - 6);
    }
  }, { repeat: true, repeatX, repeatY });
}

// 求是广场 / 图书馆前广场 1:1 复刻 6.20m 主格 / 3.10m 子格花岗岩铺装贴图（取自 zones/library-plaza.js）
function createQiushiMainGridTex(bag) {
  return makeTextCanvasTexture(bag, 512, 512, (ctx, W, H) => {
    let seed = 15680;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    ctx.fillStyle = '#dad4c8';
    ctx.fillRect(0, 0, W, H);
    const majHalf = 16;
    const minHalf = 11;
    const mid = 256;
    const spans = [[majHalf, mid - minHalf], [mid + minHalf, W - majHalf]];
    const bayTint = [[3, 2, 0], [-2, -2, -1], [-1, -1, 0], [2, 1, -1]];
    const subN = 5;
    for (let br = 0; br < 2; br++) {
      for (let bc = 0; bc < 2; bc++) {
        const [x0, x1] = spans[bc];
        const [y0, y1] = spans[br];
        const bw = (x1 - x0) / subN;
        const bh = (y1 - y0) / subN;
        const [tr, tg, tb] = bayTint[br * 2 + bc];
        for (let r = 0; r < subN; r++) {
          for (let c = 0; c < subN; c++) {
            const sx = x0 + c * bw;
            const sy = y0 + r * bh;
            const d = Math.floor((rnd() - 0.5) * 10);
            const R = Math.min(242, Math.max(198, 219 + tr + d));
            const G = Math.min(238, Math.max(194, 214 + tg + d));
            const B = Math.min(230, Math.max(186, 203 + tb + d));
            ctx.fillStyle = `rgb(${R},${G},${B})`;
            ctx.fillRect(sx + 0.9, sy + 0.9, bw - 1.8, bh - 1.8);
            ctx.strokeStyle = 'rgba(138, 134, 126, 0.28)';
            ctx.lineWidth = 1.0;
            ctx.strokeRect(sx + 0.6, sy + 0.6, bw - 1.2, bh - 1.2);
          }
        }
      }
    }
    const drawBandH = (y0, h, rgb) => {
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.fillRect(0, y0, W, h);
    };
    const drawBandV = (x0, w, rgb) => {
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.fillRect(x0, 0, w, H);
    };
    drawBandH(mid - minHalf, minHalf * 2, [170, 168, 161]);
    drawBandV(mid - minHalf, minHalf * 2, [170, 168, 161]);
    drawBandH(0, majHalf, [154, 152, 146]);
    drawBandH(H - majHalf, majHalf, [154, 152, 146]);
    drawBandV(0, majHalf, [154, 152, 146]);
    drawBandV(W - majHalf, majHalf, [154, 152, 146]);
    ctx.fillStyle = '#92908a';
    for (const [cx, cy] of [[0, 0], [W - majHalf, 0], [0, H - majHalf], [W - majHalf, H - majHalf]]) {
      ctx.fillRect(cx, cy, majHalf, majHalf);
    }
    ctx.fillStyle = '#a09e97';
    ctx.fillRect(mid - minHalf, mid - minHalf, minHalf * 2, minHalf * 2);
  });
}

// 图书馆南阶前标志蓝灰花岗岩铺装贴图（精准复刻图 2 绿框顶沿蓝灰方格带）
function createQiushiApronTex(bag) {
  return makeTextCanvasTexture(bag, 512, 128, (ctx, W, H) => {
    ctx.fillStyle = '#5e7086';
    ctx.fillRect(0, 0, W, H);
    const cols = 12;
    const rows = 2;
    const cw = W / cols;
    const ch = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = ((r * 7 + c * 13) % 5 - 2) * 3;
        ctx.fillStyle = `rgb(${94 + d},${112 + d},${134 + d})`;
        ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
        ctx.strokeStyle = 'rgba(42, 54, 70, 0.48)';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * cw + 1, r * ch + 1, cw - 2, ch - 2);
      }
    }
  });
}

// 统一悬浮立体微缩地台底座（建筑剖面石土纹理 + 精致压顶与微光展示托座）
export function addDioramaBaseSlab(parent, bag, w, d, topY = 0.08, thickness = 1.85) {
  const capH = 0.24;
  const midH = thickness * 0.54;
  const botH = thickness - capH - midH;
  const capTex = makeSlabCrossTex(bag, 0xd4cec2, { strata: false, repeatX: Math.max(2, Math.round(w / 6)), repeatY: 1 });
  const earthTex = makeSlabCrossTex(bag, 0x7b6a58, { strata: true, repeatX: Math.max(2, Math.round(w / 5)), repeatY: 1 });
  const capM = capTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: capTex, roughness: 0.85, metalness: 0 }))
    : bag.mat(0xcfc9be, { roughness: 0.86 });
  const earthM = earthTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: earthTex, roughness: 0.92, metalness: 0 }))
    : bag.mat(0x786958, { roughness: 0.92 });
  const trimM = bag.mat(0x3a424d, { roughness: 0.86 });
  const plinthM = bag.mat(0x233344, { roughness: 0.88 });
  const brassLipM = bag.mat(0xb89662, { roughness: 0.62, metalness: 0.22 });

  // 顶沿石板厚度层（带外挑微阴影唇边 + 纤细暖铜装饰嵌线）
  bag.box(parent, w + 0.24, capH, d + 0.24, capM, 0, topY - capH * 0.5, 0, 0, 0, 0, true, true);
  bag.box(parent, w + 0.26, 0.028, d + 0.26, brassLipM, 0, topY - 0.02, 0, 0, 0, 0, false, true);
  bag.box(parent, w + 0.14, 0.05, d + 0.14, trimM, 0, topY - capH - 0.02, 0, 0, 0, 0, false, true);
  // 中层建筑切面土石厚壁
  bag.box(parent, w + 0.06, midH, d + 0.06, earthM, 0, topY - capH - midH * 0.5, 0, 0, 0, 0, true, true);
  // 精致暗线腰槽
  bag.box(parent, w + 0.12, 0.10, d + 0.12, trimM, 0, topY - capH - midH, 0, 0, 0, 0, false, true);
  // 底层深青灰展示基座
  bag.box(parent, w - 0.12, botH, d - 0.12, plinthM, 0, topY - capH - midH - botH * 0.5, 0, 0, 0, 0, true, true);
  // 悬浮沙盘底座下沿柔和环境晕光（极轻冷蓝托底光晕，增强悬浮微缩盒子的层次感）
  addWarmGlowHalo(parent, bag, w * 1.18, d * 1.18, 0, topY - thickness - 0.05, 0, {
    rotX: -Math.PI / 2, opacity: 0.14, color: 0x4b82b8,
  });
}

// =========================================================================
// 1. 北航图书馆前广场（求是广场北坪 · 1:1 实景截取 + 带厚度的悬浮立体像素微缩地块）
// =========================================================================
export function buildVirtualPlazaScene(treeShared) {
  const bag = createDisposalBag();
  const group = new THREE.Group();
  const colliders = []; // { x, z, hw, hd }
  const addCol = (x, z, hw, hd) => colliders.push({ x, z, hw, hd });

  // 严格按用户圈选的图书馆前广场比例：
  // - 中央 5 跨 6.20m 花岗岩主广场 = 31.0m 宽；左右各 4.3m 草坪树阵带 → 总宽 W = 39.6m
  // - 北侧 3.2m 蓝灰石材台沿 + 27.5m 花岗岩主坪 + 2.5m 南侧花坛收口 → 总深 D = 33.2m
  const W = 39.6;
  const D = 33.2;
  const TOP_Y = 0.08;

  // 1) 带分层厚度的悬浮立体微缩箱庭地台（无无限绿地，悬浮于深青背景！）
  addDioramaBaseSlab(group, bag, W, D, TOP_Y, 2.65);

  const lawnM     = bag.mat(CAMPUS_PALETTE.lawn, { roughness: 0.92 });
  const curbM     = bag.mat(CAMPUS_PALETTE.curbGray, { roughness: 0.85 });
  const curbDkM   = bag.mat(0x8c8d8a, { roughness: 0.86 });
  const soilM     = bag.mat(CAMPUS_PALETTE.soil, { roughness: 0.96 });
  const apronTex  = createQiushiApronTex(bag);
  const apronM    = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: apronTex,
    roughness: 0.86,
    metalness: 0.0,
  }));
  const benchM    = bag.mat(0x3a414a, { roughness: 0.84 }); // 广场两侧深灰方石座/展台
  const lampPostM = bag.mat(0x282e36, { roughness: 0.72 });
  const lampHeadM = bag.mat(0xfff2cc, { emissive: 0xffe096, emissiveIntensity: 0.42 });

  // 2) 中央 1:1 图书馆前广场 6.20m/3.10m 双层级花岗岩网格主地坪（31.0m × 30.0m）
  const gridTex = createQiushiMainGridTex(bag);
  if (gridTex) {
    gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
    gridTex.repeat.set(5.0, 4.85); // 严对齐 6.20m 建筑模数（5×6.2=31.0m）
  }
  const gridMat = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: gridTex,
    roughness: 0.88,
    metalness: 0.0,
  }));
  // 广场底面满铺花岗岩（Z ∈ [-13.4, +16.6]）
  bag.box(group, 31.2, 0.06, 30.0, gridMat, 0, TOP_Y + 0.02, 1.6, 0, 0, 0, false, true);

  // 3) 北沿蓝灰方格花岗岩礼仪台沿（精准呼应图 2 绿框顶沿蓝灰铺装，无任何笨重房屋！）
  bag.box(group, W, 0.09, 3.2, apronM, 0, TOP_Y + 0.035, -D / 2 + 1.6, 0, 0, 0, false, true);
  // 阶前细长花岗岩收边条
  bag.box(group, W, 0.05, 0.24, curbM, 0, TOP_Y + 0.055, -D / 2 + 3.25, 0, 0, 0, false, true);

  // 4) 东西两侧对称抬升矩形草坪花池 + 花岗岩压顶石沿 + 吉卜力雕塑大树（1:1 复刻图 2 左右树阵！）
  const addLawnStrip = (cx, cz, lw, ld) => {
    bag.box(group, lw + 0.36, 0.16, ld + 0.36, curbM, cx, TOP_Y + 0.07, cz, 0, 0, 0, true, true);
    bag.box(group, lw, 0.14, ld, lawnM, cx, TOP_Y + 0.09, cz, 0, 0, 0, false, true);
    addCol(cx, cz, lw / 2 + 0.22, ld / 2 + 0.22);
  };
  for (const side of [-1, 1]) {
    const sx = side * 17.65; // X ∈ [-19.8, -15.5] 与 [15.5, 19.8]
    // 北段草坪（3 株乔木）
    addLawnStrip(sx, -7.2, 3.7, 9.2);
    // 中段草坪（2 株乔木，中间留出横穿通道）
    addLawnStrip(sx,  3.2, 3.7, 7.6);
    // 南段草坪（2 株乔木）
    addLawnStrip(sx, 12.6, 3.7, 7.0);

    // 两侧过道铺装衔接（Z ∈ [-13.4, +16.6] 严齐主地坪）
    bag.box(group, 4.3, 0.06, 30.0, gridMat, sx, TOP_Y + 0.015, 1.6, 0, 0, 0, false, true);
  }

  // 两侧对称 14 株北航同款吉卜力雕塑大树（与图 2 树冠造型、朝向与阴影完全一致！）
  const sideTrees = [
    ['huai',   -17.6, -10.2, 0.86, 0.4, 501],
    ['ginkgo', -17.6,  -6.8, 0.84, 1.3, 502],
    ['huai',   -17.6,  -3.6, 0.82, 2.2, 503],
    ['ginkgo', -17.6,   1.6, 0.85, 0.8, 504],
    ['huai',   -17.6,   5.2, 0.84, 1.9, 505],
    ['huai',   -17.6,  11.0, 0.82, 0.6, 506],
    ['ginkgo', -17.6,  14.2, 0.86, 2.5, 507],
    ['ginkgo',  17.6, -10.2, 0.86, 1.1, 511],
    ['huai',    17.6,  -6.8, 0.84, 2.4, 512],
    ['ginkgo',  17.6,  -3.6, 0.82, 0.5, 513],
    ['huai',    17.6,   1.6, 0.85, 1.7, 514],
    ['ginkgo',  17.6,   5.2, 0.84, 2.9, 515],
    ['ginkgo',  17.6,  11.0, 0.82, 0.9, 516],
    ['huai',    17.6,  14.2, 0.86, 2.1, 517],
  ];
  for (const [sp, tx, tz, sc, ry, sd] of sideTrees) {
    addCozyTree(group, bag, treeShared, sp, tx, TOP_Y + 0.14, tz, sc, ry, sd);
  }

  // 5) 精准复刻图 2 左右两侧对称 4 座深灰石材休憩座/宣传台 & 10 根纤细黑杆庭院灯！
  const plazaInteractables = [];
  for (const side of [-1, 1]) {
    // 中段与南段 2 座深灰石座/宣传展示台（点击即可就坐休憩！）
    for (const bz of [0.2, 9.6]) {
      const bx = side * 13.6;
      const bg = new THREE.Group();
      bg.position.set(bx, TOP_Y, bz);
      bag.box(bg, 1.75, 0.52, 1.45, benchM, 0, 0.28, 0);
      bag.box(bg, 1.88, 0.08, 1.58, curbDkM, 0, 0.56, 0);
      const faceYaw = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const exX = side < 0 ? bx + 1.45 : bx - 1.45;
      const pSeat = {
        kind: 'seat_spot',
        itemId: `plaza_bench_${side}_${bz}`,
        seatType: 'plaza_bench',
        x: bx,
        z: bz,
        rot: faceYaw,
        icon: '',
        short: '坐下',
        title: '广场石座（点击坐下）',
        seats: [
          { x: bx - side * 0.32, y: TOP_Y, z: bz - 0.32, yaw: faceYaw, seatMode: 'bench', label: '广场石座', exitX: exX, exitZ: bz - 0.32 },
          { x: bx - side * 0.32, y: TOP_Y, z: bz + 0.32, yaw: faceYaw, seatMode: 'bench', label: '广场石座', exitX: exX, exitZ: bz + 0.32 },
        ],
      };
      bg.userData.vcInteract = pSeat;
      group.add(bg);
      plazaInteractables.push({ id: pSeat.itemId, ...pSeat, y: TOP_Y, radius: 2.3, mesh: bg });
      addCol(bx, bz, 1.0, 0.85);
    }
    // 沿广场东西边线的纤细黑色校园庭院路灯（每侧 5 根，完美呼应图 2 细长灯影！）
    for (const lz of [-12.2, -9.2, -1.2, 8.6, 10.6]) {
      const lx = side * 14.95;
      bag.cyl(group, 0.055, 0.085, 3.6, 6, lampPostM, lx, TOP_Y + 1.82, lz);
      bag.cyl(group, 0.24, 0.14, 0.22, 8, lampPostM, lx, TOP_Y + 3.68, lz);
      bag.cyl(group, 0.18, 0.18, 0.12, 8, lampHeadM, lx, TOP_Y + 3.55, lz);
      addCol(lx, lz, 0.25, 0.25);
    }
  }

  // 6) 南沿 1:1 复刻求是广场干喷泉北侧【对称玫红花团锦簇花坛带】（精准对应图 2 绿框底边！）
  const addLibraryFlowerStrip = (cx, cz, fw, fd, seed) => {
    const wt = 0.14, ch = 0.22;
    bag.box(group, fw + wt * 2, ch, fd + wt * 2, curbDkM, cx, TOP_Y + ch * 0.5, cz, 0, 0, 0, true, true);
    bag.box(group, fw, 0.14, fd, soilM, cx, TOP_Y + 0.12, cz, 0, 0, 0, false, true);
    const cols = [0xe8287c, 0xf75ca2, 0xc91e6b, 0x459944];
    const mats = cols.map((c) => bag.mat(c, { roughness: 0.86 }));
    const sph = bag.trackGeo(new THREE.IcosahedronGeometry(0.18, 1));
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const nx = Math.max(3, Math.round(fw / 0.34));
    const nz = Math.max(2, Math.round(fd / 0.34));
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const px = cx - fw * 0.5 + ((ix + 0.5) / nx) * fw + (rnd() - 0.5) * 0.06;
        const pz = cz - fd * 0.5 + ((iz + 0.5) / nz) * fd + (rnd() - 0.5) * 0.06;
        const isLeaf = rnd() < 0.22;
        const m = new THREE.Mesh(sph, isLeaf ? mats[3] : mats[Math.floor(rnd() * 3)]);
        const sc = 0.88 + rnd() * 0.28;
        m.position.set(px, TOP_Y + 0.27 + (isLeaf ? -0.02 : rnd() * 0.07), pz);
        m.scale.set(sc, sc * 0.78, sc);
        m.receiveShadow = true;
        group.add(m);
      }
    }
    addCol(cx, cz, fw / 2 + 0.2, fd / 2 + 0.2);
  };
  // 左右对称两道玫红花坛（正中留出 3.6m 礼仪通道，与图 2 严丝合缝！）
  addLibraryFlowerStrip(-5.6, 14.8, 6.4, 1.35, 701);
  addLibraryFlowerStrip( 5.6, 14.8, 6.4, 1.35, 709);

  batchStaticSubtree(group, bag, { skipNode: (o) => Boolean(o.userData?.vcInteract) });
  applyCampusPixelShading(group);

  return {
    group,
    bounds: { minX: -14.2, maxX: 14.2, minZ: -12.6, maxZ: 13.6 },
    colliders,
    spawnPoint: { x: 0, z: 0.6 },
    recruitAnchors: [
      { x:  -9.8, z: -6.2 }, { x:   9.8, z: -6.2 },
      { x:  -9.8, z:  4.2 }, { x:   9.8, z:  4.2 },
      { x:  -5.5, z: -9.5 }, { x:   5.5, z: -9.5 },
      { x:  -9.6, z: 10.2 }, { x:   9.6, z: 10.2 },
      { x:  -4.8, z: -1.8 }, { x:   4.8, z: -1.8 },
      { x:  -4.8, z:  7.8 }, { x:   4.8, z:  7.8 },
    ],
    roamAnchors: [
      { x:   0.0, z: -5.5 }, { x:   0.0, z:  7.2 },
      { x:  -6.2, z:  2.2 }, { x:   6.2, z:  2.2 },
      { x:  -3.2, z: -8.2 }, { x:   3.2, z: -8.2 },
      { x:  -6.8, z: 10.6 }, { x:   6.8, z: 10.6 },
    ],
    interactables: plazaInteractables,
    dispose: () => bag.dispose(),
  };
}

// =========================================================================
// 2. 模块化 3D 教室家具/装饰构建工厂（面向未来自由编辑教室装饰）
// =========================================================================
export function buildDecorationMesh(item, clubInfo, bag, treeShared, opts = {}) {
  const baseY = typeof opts.baseY === 'number' ? opts.baseY : 0.11;
  const roomW = typeof opts.roomW === 'number' ? opts.roomW : 14.0;
  const roomD = typeof opts.roomD === 'number' ? opts.roomD : 11.0;
  const isOpenAir = !!opts.isOpenAir;
  const g = new THREE.Group();
  g.position.set(item.x || 0, baseY, item.z || 0);
  g.rotation.y = item.rot || 0;
  const itemScale = Math.max(0.72, Math.min(1.35, Number(item.scale) || 1.0));
  if (itemScale !== 1) g.scale.setScalar(itemScale);
  g.userData.vcDecoId = item.id;
  g.userData.vcDecoType = item.type;

  const woodM   = bag.woodMat(0xbe8d5a, 0.84);
  const woodDk  = bag.woodMat(0x7c5534, 0.86);
  const brassM  = bag.mat(0xd4a958, { roughness: 0.45, metalness: 0.28 });
  const whiteM  = bag.mat(CAMPUS_PALETTE.wallWhite, { roughness: 0.84 });
  const slateM  = bag.mat(CAMPUS_PALETTE.wallSlateBlue, { roughness: 0.82 });
  const darkM   = bag.mat(CAMPUS_PALETTE.frameDark, { roughness: 0.78 });
  const steelM  = bag.mat(CAMPUS_PALETTE.steel, { roughness: 0.45, metalness: 0.35 });
  const blueM   = bag.mat(0x2a76b4, { roughness: 0.78 });
  const accentHex = item.color
    ? resolveCampusColorInt(item.color, 0x4cc8f0)
    : (/^#[0-9a-fA-F]{6}$/.test(clubInfo?.accent || '') ? parseInt(clubInfo.accent.slice(1), 16) : 0x4cc8f0);
  const accentM = bag.mat(accentHex, { roughness: 0.78 });
  let colRadius = { hw: 0.7, hd: 0.6 };

  // 屋子与社团均不设名字/标语：黑板、墙牌、投影幕保持纯装饰画面，不渲染任何房名或口号文字
  const clubTitle = '';
  const slogan = '';

  switch (item.type) {
    case 'blackboard': {
      bag.box(g, 4.6, 1.65, 0.12, woodDk, 0, 1.95, 0);
      const tex = makeTextCanvasTexture(bag, 512, 184, (ctx, W, H) => {
        ctx.fillStyle = '#244738';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 3;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        // 简约粉笔线条装饰（无任何文字/房名）
        ctx.strokeStyle = 'rgba(248,245,230,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(48, 56); ctx.lineTo(220, 56);
        ctx.moveTo(48, 92); ctx.lineTo(176, 92);
        ctx.moveTo(48, 128); ctx.lineTo(204, 128);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(380, 92, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(318, 128); ctx.lineTo(442, 128);
        ctx.stroke();
      });
      const bm = tex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })) : bag.mat(0x244738);
      bag.box(g, 4.35, 1.44, 0.06, bm, 0, 1.95, 0.06, 0, 0, 0, false, true);
      bag.box(g, 4.4, 0.08, 0.22, woodM, 0, 1.12, 0.1);
      if (isOpenAir) {
        for (const px of [-2.18, 2.18]) {
          bag.box(g, 0.12, 2.82, 0.14, woodDk, px, 1.41, 0);
          bag.box(g, 0.26, 0.12, 0.36, darkM, px, 0.06, 0);
        }
      }
      colRadius = { hw: 2.3, hd: 0.25 };
      break;
    }
    case 'club_sign': {
      bag.box(g, 4.2, 1.3, 0.14, darkM, 0, 2.1, 0);
      const tex = makeTextCanvasTexture(bag, 512, 156, (ctx, W, H) => {
        const grd = ctx.createLinearGradient(0, 0, W, H);
        grd.addColorStop(0, '#10283d');
        grd.addColorStop(1, '#1c4464');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = clubInfo?.accent || '#6ce0ff';
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, W - 12, H - 12);
        ctx.strokeStyle = 'rgba(159,226,250,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(20, 20, W - 40, H - 40);
        ctx.fillStyle = '#f2fbff';
        ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(clubInfo?.icon || '', W / 2, H / 2);
      });
      const sm = tex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 })) : slateM;
      bag.box(g, 4.0, 1.12, 0.05, sm, 0, 2.1, 0.08, 0, 0, 0, false, true);
      if (isOpenAir) {
        // 纯室外模式自动落地为街区迎宾立柱牌坊，绝不悬空！
        const stoneBaseM = bag.mat(0xd8d0c0, { roughness: 0.86 });
        for (const px of [-1.92, 1.92]) {
          bag.box(g, 0.13, 2.86, 0.13, darkM, px, 1.43, 0);
          bag.box(g, 0.30, 0.24, 0.30, stoneBaseM, px, 0.12, 0);
          bag.box(g, 0.19, 0.06, 0.19, brassM, px, 2.88, 0);
        }
        bag.box(g, 4.24, 0.08, 0.20, woodDk, 0, 2.82, 0);
      }
      colRadius = { hw: 2.1, hd: 0.25 };
      break;
    }
    case 'podium': {
      bag.box(g, 2.2, 0.18, 1.1, woodDk, 0, 0.09, 0);
      bag.box(g, 1.35, 0.92, 0.65, woodM, 0, 0.64, -0.05);
      bag.box(g, 1.48, 0.09, 0.76, woodDk, 0, 1.12, -0.05);
      bag.box(g, 0.36, 0.06, 0.26, whiteM, -0.35, 1.19, -0.06);
      colRadius = { hw: 1.1, hd: 0.58 };
      break;
    }
    case 'desk_set': {
      // 升级：温馨双人暖灯自习桌（原木矮隔板 + 双黄铜暖光护眼台灯 + 桌面暖光池 + 精装书杯 + 软垫靠背椅）
      const brassM = bag.mat(0xd8ae58, { roughness: 0.42, metalness: 0.30 });
      const shadeM = bag.mat(0xf7dca8, { roughness: 0.48, emissive: 0xffc05c, emissiveIntensity: 0.56 });
      const bulbM = bag.mat(0xfff5ce, { emissive: 0xffd26e, emissiveIntensity: 1.05, noPixelShade: true });
      const cushM = bag.mat(0x5f8274, { roughness: 0.86 });
      bag.box(g, 2.36, 0.08, 0.84, woodM, 0, 0.74, 0);
      bag.box(g, 2.28, 0.24, 0.05, woodDk, 0, 0.89, -0.39, 0, 0, 0, false, true);
      bag.box(g, 0.05, 0.20, 0.72, woodDk, 0, 0.87, -0.02, 0, 0, 0, false, true);
      for (const lx of [-1.04, 1.04]) {
        for (const lz of [-0.33, 0.33]) bag.box(g, 0.075, 0.74, 0.075, woodDk, lx, 0.37, lz);
      }
      for (const cx of [-0.58, 0.58]) {
        // 桌椅（带柔软坐垫）
        bag.box(g, 0.48, 0.055, 0.44, woodM, cx, 0.44, 0.66);
        bag.box(g, 0.42, 0.036, 0.38, cushM, cx, 0.48, 0.66, 0, 0, 0, false, true);
        bag.box(g, 0.46, 0.24, 0.055, woodM, cx, 0.74, 0.85);
        for (const dx of [-0.19, 0.19]) {
          bag.box(g, 0.05, 0.44, 0.05, woodDk, cx + dx, 0.22, 0.49);
          bag.box(g, 0.05, 0.82, 0.05, woodDk, cx + dx, 0.41, 0.85);
        }
        // 黄铜护眼暖光台灯 + 零光源暖琥珀桌面光斑
        const lx = cx - 0.32;
        bag.cyl(g, 0.07, 0.08, 0.026, 8, darkM, lx, 0.793, -0.18, 0, 0, 0, false, true);
        bag.cyl(g, 0.015, 0.018, 0.28, 6, brassM, lx, 0.94, -0.18, 0, 0, 0, false, true);
        bag.cyl(g, 0.058, 0.11, 0.11, 8, shadeM, lx + 0.04, 1.09, -0.14, 0, 0, 0, false, false);
        bag.cyl(g, 0.05, 0.05, 0.025, 8, bulbM, lx + 0.04, 1.035, -0.14, 0, 0, 0, false, false);
        addWarmGlowHalo(g, bag, 1.02, 0.78, cx - 0.06, 0.788, 0.02, { rotX: -Math.PI / 2, opacity: 0.40, color: 0xffca68 });
        // 翻开教材与陶瓷热饮杯
        bag.box(g, 0.34, 0.022, 0.23, cx < 0 ? blueM : bag.mat(0xe09850), cx + 0.04, 0.792, 0.04, 0, cx < 0 ? 0.08 : -0.08, 0, false, true);
        bag.box(g, 0.30, 0.025, 0.20, whiteM, cx + 0.04, 0.798, 0.04, 0, cx < 0 ? 0.08 : -0.08, 0, false, true);
        bag.cyl(g, 0.045, 0.04, 0.10, 8, whiteM, cx + 0.34, 0.83, -0.12, 0, 0, 0, false, true);
      }
      colRadius = { hw: 1.24, hd: 0.76 };
      break;
    }
    case 'study_carrel': {
      // 精品付费自习室同款：半包围实木静音卡座（高隔音侧翼 + 顶部暖光灯带书格 + 双复古台灯与暖光池 + 便利贴 + 双软垫椅）
      const brassM = bag.mat(0xd8ae58, { roughness: 0.42, metalness: 0.30 });
      const ledM = bag.mat(0xfff0be, { emissive: 0xffc45a, emissiveIntensity: 1.02, noPixelShade: true });
      const shadeM = bag.mat(0x328258, { roughness: 0.48, emissive: 0x4db87c, emissiveIntensity: 0.52 });
      const cushM = bag.mat(0x4c7466, { roughness: 0.86 });
      const Wc = 2.52, Dc = 0.88, Hc = 0.74, hudH = 0.46;
      bag.box(g, Wc, 0.08, Dc, woodM, 0, Hc, 0);
      bag.box(g, Wc, hudH, 0.055, woodDk, 0, Hc + hudH * 0.5 + 0.02, -Dc * 0.5 + 0.028, 0, 0, 0, false, true);
      for (const sx of [-Wc * 0.5 + 0.028, 0, Wc * 0.5 - 0.028]) {
        bag.box(g, 0.055, hudH, Dc * 0.78, woodDk, sx, Hc + hudH * 0.5 + 0.02, -Dc * 0.11, 0, 0, 0, false, true);
      }
      bag.box(g, Wc - 0.06, 0.045, 0.24, woodM, 0, Hc + hudH + 0.02, -Dc * 0.5 + 0.14, 0, 0, 0, false, true);
      bag.box(g, Wc - 0.20, 0.018, 0.03, ledM, 0, Hc + hudH - 0.012, -Dc * 0.5 + 0.20, 0, 0, 0, false, false);
      bag.box(g, 0.18, 0.14, 0.018, bag.mat(0xf8e39c), -0.45, Hc + 0.25, -Dc * 0.5 + 0.064, 0, 0, 0.05, false, false);
      bag.box(g, 0.16, 0.13, 0.018, bag.mat(0xbfe4cc),  0.46, Hc + 0.26, -Dc * 0.5 + 0.064, 0, 0, -0.05, false, false);
      for (const lx of [-Wc * 0.5 + 0.14, Wc * 0.5 - 0.14]) {
        for (const lz of [-Dc * 0.5 + 0.10, Dc * 0.5 - 0.10]) bag.box(g, 0.075, Hc, 0.075, woodDk, lx, Hc * 0.5, lz);
      }
      for (const cx of [-0.60, 0.60]) {
        bag.box(g, 0.48, 0.055, 0.44, woodM, cx, 0.44, 0.68);
        bag.box(g, 0.42, 0.036, 0.38, cushM, cx, 0.48, 0.68, 0, 0, 0, false, true);
        bag.box(g, 0.46, 0.24, 0.055, woodM, cx, 0.74, 0.87);
        for (const dx of [-0.19, 0.19]) {
          bag.box(g, 0.05, 0.44, 0.05, woodDk, cx + dx, 0.22, 0.51);
          bag.box(g, 0.05, 0.82, 0.05, woodDk, cx + dx, 0.41, 0.87);
        }
        const lx = cx - 0.34;
        bag.cyl(g, 0.07, 0.08, 0.026, 8, darkM, lx, Hc + 0.053, -0.16, 0, 0, 0, false, true);
        bag.cyl(g, 0.015, 0.018, 0.28, 6, brassM, lx, Hc + 0.20, -0.16, 0, 0, 0, false, true);
        bag.box(g, 0.20, 0.085, 0.11, shadeM, lx + 0.04, Hc + 0.35, -0.12, 0, 0.14, 0, false, false);
        bag.cyl(g, 0.05, 0.05, 0.024, 8, ledM, lx + 0.04, Hc + 0.295, -0.12, 0, 0, 0, false, false);
        addWarmGlowHalo(g, bag, 1.10, 0.84, cx - 0.06, Hc + 0.048, 0.02, { rotX: -Math.PI / 2, opacity: 0.46, color: 0xffc460 });
        bag.box(g, 0.35, 0.022, 0.23, cx < 0 ? blueM : bag.mat(0xd87654), cx + 0.04, Hc + 0.052, 0.04, 0, 0.05, 0, false, true);
        bag.box(g, 0.31, 0.025, 0.20, whiteM, cx + 0.04, Hc + 0.058, 0.04, 0, 0.05, 0, false, true);
        bag.cyl(g, 0.045, 0.04, 0.10, 8, whiteM, cx + 0.34, Hc + 0.09, -0.12, 0, 0, 0, false, true);
      }
      colRadius = { hw: 1.32, hd: 0.82 };
      break;
    }
    case 'water_bar': {
      // 自习室专属静音水吧台（竖槽原木吧台 + 底部暖光带 + 冷热直饮水机 + 意式咖啡机/手冲壶 + 甜品罩 + 上方暖光茶架 + 双高脚凳）
      const ledM = bag.mat(0xffe6aa, { emissive: 0xffba4e, emissiveIntensity: 0.96, noPixelShade: true });
      const glassDomeM = bag.mat(0xc0e2f4, { roughness: 0.3, transparent: true, opacity: 0.32, noPixelShade: true });
      bag.box(g, 2.74, 0.10, 0.76, darkM, 0, 0.05, 0);
      bag.box(g, 2.82, 0.86, 0.82, woodDk, 0, 0.53, 0);
      for (let fx = -1.26; fx <= 1.27; fx += 0.16) {
        bag.box(g, 0.075, 0.78, 0.045, woodM, fx, 0.53, 0.425, 0, 0, 0, false, true);
      }
      bag.box(g, 2.66, 0.022, 0.03, ledM, 0, 0.11, 0.415, 0, 0, 0, false, false);
      bag.box(g, 2.96, 0.085, 0.96, whiteM, 0, 1.00, 0.03);
      // 左侧冷热直饮水机 + 红蓝指示灯
      bag.box(g, 0.44, 0.64, 0.42, whiteM, -1.04, 1.36, -0.05);
      bag.box(g, 0.30, 0.24, 0.12, darkM, -1.04, 1.26, 0.12);
      bag.box(g, 0.04, 0.04, 0.03, bag.mat(0xff6b52), -1.12, 1.50, 0.165, 0, 0, 0, false, false);
      bag.box(g, 0.04, 0.04, 0.03, bag.mat(0x52c4f0), -0.96, 1.50, 0.165, 0, 0, 0, false, false);
      // 中央咖啡机 + 手冲细口壶
      bag.box(g, 0.62, 0.46, 0.42, darkM, -0.10, 1.27, -0.06);
      bag.box(g, 0.54, 0.08, 0.36, steelM, -0.10, 1.54, -0.06);
      bag.cyl(g, 0.08, 0.10, 0.18, 10, darkM, 0.44, 1.14, 0.04);
      // 右侧玻璃能量点心罩 + 马克杯
      bag.cyl(g, 0.24, 0.26, 0.045, 10, woodM, 1.02, 1.07, 0.02);
      bag.cyl(g, 0.20, 0.20, 0.22, 10, glassDomeM, 1.02, 1.20, 0.02, 0, 0, 0, false, false);
      bag.box(g, 0.18, 0.09, 0.12, bag.mat(0xe2a854), 1.02, 1.14, 0.02, 0, 0.4, 0);
      bag.cyl(g, 0.055, 0.05, 0.10, 8, bag.mat(0x6c9c78), 0.72, 1.10, 0.22);
      // 上方双层悬浮茶水架 + 暖光灯带 + 柔和暖光晕
      bag.box(g, 2.52, 0.055, 0.24, woodDk, 0, 1.94, -0.34);
      bag.box(g, 2.38, 0.02, 0.03, ledM, 0, 1.90, -0.26, 0, 0, 0, false, false);
      for (const [jx, col] of [[-0.86, 0x6c9c78], [-0.42, 0xd89854], [0.02, 0xf2ead8], [0.46, 0xc86e58], [0.88, 0x5c8ea8]]) {
        bag.cyl(g, 0.068, 0.068, 0.18, 8, bag.mat(col), jx, 2.07, -0.32, 0, 0, 0, false, true);
      }
      addWarmGlowHalo(g, bag, 2.75, 1.35, 0, 1.48, -0.18, { opacity: 0.40, color: 0xffc666 });
      addWarmGlowHalo(g, bag, 2.70, 1.02, 0, 1.05, 0.06, { rotX: -Math.PI / 2, opacity: 0.40, color: 0xffc666 });
      [-0.56, 0.56].forEach((sx, sIdx) => {
        const stoolG = new THREE.Group();
        stoolG.userData.vcSubSeatIndex = sIdx;
        bag.cyl(stoolG, 0.20, 0.19, 0.065, 10, woodM, sx, 0.66, 0.74);
        bag.cyl(stoolG, 0.035, 0.045, 0.64, 6, darkM, sx, 0.32, 0.74);
        bag.cyl(stoolG, 0.17, 0.19, 0.03, 10, darkM, sx, 0.02, 0.74);
        g.add(stoolG);
      });
      colRadius = { hw: 1.52, hd: 0.78 };
      break;
    }
    case 'bookshelf': {
      // 精致实木凹槽书柜（背板 + 侧壁 + 顶冠线脚 + 错落斜靠彩书 + 顶部绿萝盆栽）
      bag.box(g, 1.88, 2.36, 0.08, woodDk, 0, 1.18, -0.25);
      bag.box(g, 0.10, 2.36, 0.56, woodDk, -0.89, 1.18, 0);
      bag.box(g, 0.10, 2.36, 0.56, woodDk,  0.89, 1.18, 0);
      bag.box(g, 1.94, 0.10, 0.62, woodDk, 0, 0.05, 0.01);
      bag.box(g, 1.98, 0.10, 0.64, woodDk, 0, 2.38, 0.02);
      const bookCols = [0x4274a2, 0xc86252, 0xdfb24c, 0x589468, 0x7c6aa2, 0xe8e0ce, 0xba7c52];
      for (let row = 0; row < 4; row++) {
        const ry = 0.36 + row * 0.52;
        bag.box(g, 1.72, 0.06, 0.50, woodM, 0, ry - 0.18, 0.02);
        for (let b = 0; b < 7; b++) {
          if (row === 2 && b === 5) continue; // 留白摆放陶瓷小饰品
          const bh = 0.25 + ((row * 3 + b * 5) % 4) * 0.045;
          const tilt = (b === 6 && row % 2 === 0) ? -0.18 : 0;
          bag.box(g, 0.15, bh, 0.34, bag.mat(bookCols[(row * 2 + b) % bookCols.length]), -0.66 + b * 0.215, ry - 0.15 + bh / 2, 0.05, 0, 0, tilt);
        }
        if (row === 2) {
          bag.cyl(g, 0.09, 0.11, 0.20, 8, bag.mat(0xe4dcc8, { roughness: 0.85 }), 0.42, ry - 0.05, 0.05);
        }
      }
      // 书柜顶层迷你垂吊绿萝
      bag.cyl(g, 0.15, 0.11, 0.20, 8, bag.mat(0xc87452, { roughness: 0.88 }), -0.58, 2.53, 0.05);
      const ivyGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.15, 1));
      const ivyM = bag.mat(0x529a58, { roughness: 0.88 });
      for (const [ix, iy, iz, isc] of [[-0.58, 2.68, 0.05, 1.1], [-0.46, 2.56, 0.24, 0.82], [-0.40, 2.36, 0.32, 0.65], [-0.70, 2.62, 0.18, 0.78]]) {
        const im = new THREE.Mesh(ivyGeo, ivyM);
        im.position.set(ix, iy, iz);
        im.scale.setScalar(isc);
        im.receiveShadow = false;
        g.add(im);
      }
      colRadius = { hw: 0.98, hd: 0.36 };
      break;
    }
    case 'bulletin_board': {
      bag.box(g, 2.2, 1.3, 0.1, woodM, 0, 1.85, 0);
      bag.box(g, 2.02, 1.12, 0.05, blueM, 0, 1.85, 0.05);
      bag.box(g, 0.48, 0.56, 0.03, bag.mat(0xfff1b0), -0.58, 1.94, 0.08);
      bag.box(g, 0.52, 0.44, 0.03, whiteM, 0.02, 1.98, 0.08);
      bag.box(g, 0.44, 0.52, 0.03, bag.mat(0xb8ecff), 0.58, 1.88, 0.08);
      if (isOpenAir) {
        // 校园室外立式宣传橱窗（双木立柱 + 小挑檐防雨顶）
        for (const px of [-1.04, 1.04]) {
          bag.box(g, 0.11, 2.58, 0.11, woodDk, px, 1.29, 0);
          bag.box(g, 0.24, 0.12, 0.28, darkM, px, 0.06, 0);
        }
        bag.box(g, 2.52, 0.09, 0.48, slateM, 0, 2.58, 0.04, 0.08, 0, 0);
      }
      colRadius = { hw: 1.1, hd: 0.24 };
      break;
    }
    case 'banner_flag': {
      bag.cyl(g, 0.04, 0.04, 2.7, 6, steelM, 0, 1.35, 0);
      bag.box(g, 0.9, 0.06, 0.06, woodM, 0.45, 2.55, 0);
      bag.box(g, 0.84, 1.15, 0.04, accentM, 0.45, 1.95, 0);
      bag.box(g, 0.42, 0.42, 0.05, bag.mat(0xffdf78), 0.45, 2.08, 0.01);
      colRadius = { hw: 0.4, hd: 0.3 };
      break;
    }
    case 'aero_workbench': {
      bag.box(g, 3.6, 0.12, 1.5, bag.mat(0xdce2e8), 0, 0.88, 0);
      bag.box(g, 3.5, 0.06, 1.4, blueM, 0, 0.95, 0);
      bag.box(g, 3.3, 0.08, 1.25, bag.mat(0x28547a), 0, 0.99, 0); // 切割垫
      for (const lx of [-1.62, 1.62]) {
        for (const lz of [-0.62, 0.62]) bag.box(g, 0.11, 0.86, 0.11, darkM, lx, 0.43, lz);
      }
      bag.box(g, 3.2, 0.06, 1.1, slateM, 0, 0.28, 0);
      colRadius = { hw: 1.85, hd: 0.82 };
      break;
    }
    case 'model_plane': {
      // 精致迷你像素风「北京一号」航模展示
      const pg = new THREE.Group();
      pg.position.set(0, 1.24, 0);
      bag.cyl(pg, 0.04, 0.08, 0.24, 6, darkM, 0, -0.14, 0);
      bag.cyl(pg, 0.13, 0.16, 1.85, 8, whiteM, 0, 0.04, 0, Math.PI / 2, 0, 0);
      bag.box(pg, 2.25, 0.06, 0.46, bag.mat(0x2a76b4), 0, 0.02, -0.12);
      bag.box(pg, 0.82, 0.05, 0.26, whiteM, 0, 0.08, 0.72);
      bag.box(pg, 0.06, 0.44, 0.34, bag.mat(0xd84642), 0, 0.25, 0.72);
      bag.cyl(pg, 0.08, 0.08, 0.38, 6, steelM, -0.52, 0.0, -0.25, Math.PI / 2, 0, 0);
      bag.cyl(pg, 0.08, 0.08, 0.38, 6, steelM,  0.52, 0.0, -0.25, Math.PI / 2, 0, 0);
      g.add(pg);
      colRadius = { hw: 0.5, hd: 0.5 };
      break;
    }
    case 'code_station': {
      bag.box(g, 2.0, 0.09, 0.9, bag.mat(0xd2d8de), 0, 0.78, 0);
      for (const lx of [-0.9, 0.9]) {
        bag.box(g, 0.08, 0.76, 0.78, darkM, lx, 0.38, 0);
      }
      // 双显示器（发柔和蓝绿代码光）
      const scrM = bag.mat(0x224c68, { emissive: 0x3aaae0, emissiveIntensity: 0.35 });
      bag.box(g, 0.72, 0.46, 0.05, darkM, -0.38, 1.14, -0.24, 0, 0.14, 0);
      bag.box(g, 0.64, 0.38, 0.03, scrM,  -0.38, 1.14, -0.21, 0, 0.14, 0);
      bag.box(g, 0.72, 0.46, 0.05, darkM,  0.38, 1.14, -0.24, 0, -0.14, 0);
      bag.box(g, 0.64, 0.38, 0.03, scrM,   0.38, 1.14, -0.21, 0, -0.14, 0);
      bag.box(g, 0.56, 0.04, 0.2, darkM, 0, 0.84, 0.14);
      // 电竞/工学椅
      bag.box(g, 0.54, 0.09, 0.52, slateM, 0, 0.48, 0.72);
      bag.box(g, 0.52, 0.54, 0.09, slateM, 0, 0.80, 0.96);
      bag.cyl(g, 0.06, 0.06, 0.44, 6, darkM, 0, 0.22, 0.72);
      colRadius = { hw: 1.05, hd: 0.82 };
      break;
    }
    case 'server_rack': {
      bag.box(g, 0.95, 2.2, 0.85, darkM, 0, 1.1, 0);
      for (let i = 0; i < 6; i++) {
        bag.box(g, 0.8, 0.22, 0.06, slateM, 0, 0.35 + i * 0.31, 0.42);
        bag.box(g, 0.1, 0.06, 0.07, bag.mat(i % 2 ? 0x4ce0ff : 0x5ce088, { emissive: i % 2 ? 0x38b8e0 : 0x40c870, emissiveIntensity: 0.65 }), 0.28, 0.35 + i * 0.31, 0.43);
      }
      colRadius = { hw: 0.55, hd: 0.5 };
      break;
    }
    case 'display_case': {
      bag.box(g, 1.44, 0.76, 0.74, slateM, 0, 0.38, 0);
      bag.box(g, 1.48, 0.06, 0.78, darkM, 0, 0.03, 0);
      bag.box(g, 1.46, 0.04, 0.76, brassM, 0, 0.77, 0);
      // 四角纤细展示框柱 + 哑光纯净玻璃罩 + 顶沿柔光灯条
      for (const lx of [-0.67, 0.67]) for (const lz of [-0.33, 0.33]) {
        bag.box(g, 0.05, 1.16, 0.05, darkM, lx, 1.36, lz);
      }
      bag.box(g, 1.34, 1.14, 0.64, bag.mat(0x98cce6, { roughness: 0.85, metalness: 0, transparent: true, opacity: 0.28, noPixelShade: true }), 0, 1.36, 0, 0, 0, 0, false, false);
      bag.box(g, 1.44, 0.09, 0.74, darkM, 0, 1.97, 0);
      bag.box(g, 1.12, 0.03, 0.12, bag.mat(0xfff2cc, { emissive: 0xffdf8e, emissiveIntensity: 0.75 }), 0, 1.91, 0, 0, 0, 0, false, false);
      // 分层展台 + 金杯 + 蓝白模型摆件
      bag.box(g, 0.44, 0.14, 0.36, whiteM, -0.32, 0.86, 0);
      bag.cyl(g, 0.15, 0.07, 0.34, 10, bag.mat(0xeec048, { roughness: 0.42, metalness: 0.35 }), -0.32, 1.10, 0);
      bag.box(g, 0.38, 0.24, 0.32, accentM, 0.32, 0.91, 0);
      bag.cyl(g, 0.08, 0.12, 0.36, 8, whiteM, 0.32, 1.20, 0);
      colRadius = { hw: 0.75, hd: 0.42 };
      break;
    }
    case 'sofa_l': {
      // 精品布艺 L 形沙发（实木锥腿 + 织物贴图 + 分体厚坐垫/靠垫 + 抱枕 + 搭放针织盖毯）
      const fabHex = item.color ? resolveCampusColorInt(item.color, 0x5c8599) : 0x5c8599;
      const fabM = bag.fabricMat(fabHex, 0.94);
      const [fr, fg, fb] = hexToRgbTuple(fabHex);
      const fabDk = bag.fabricMat(((Math.max(20, fr - 24) << 16) | (Math.max(20, fg - 22) << 8) | Math.max(20, fb - 20)), 0.95);
      const cushM = bag.fabricMat(0xe8d9c2, 0.95);
      const throwM = bag.fabricMat(0xdc9368, 0.96);
      // 实木沙发脚
      for (const [lx, lz] of [[-1.32, -0.82], [1.32, -0.82], [1.32, -0.06], [-1.32, 1.66], [-0.52, 1.66]]) {
        bag.cyl(g, 0.04, 0.03, 0.14, 6, woodDk, lx, 0.07, lz);
      }
      // 实木底座框架
      bag.box(g, 2.84, 0.14, 0.96, fabDk, 0, 0.20, -0.44);
      bag.box(g, 0.98, 0.14, 2.15, fabDk, -0.92, 0.20, 0.68);
      // 分体饱满坐垫（留出柔和缝隙与圆润厚度！）
      for (const sx of [-0.92, 0.0, 0.92]) {
        bag.box(g, 0.88, 0.19, 0.82, fabM, sx, 0.365, -0.38);
      }
      bag.box(g, 0.86, 0.19, 0.94, fabM, -0.88, 0.365, 0.56);
      bag.box(g, 0.86, 0.19, 0.72, fabM, -0.88, 0.365, 1.42);
      // 厚实靠背框架 + 分体靠垫 + 两侧厚扶手
      bag.box(g, 2.86, 0.60, 0.22, fabDk, 0, 0.58, -0.84);
      bag.box(g, 0.22, 0.60, 2.22, fabDk, -1.32, 0.58, 0.64);
      bag.box(g, 0.20, 0.44, 0.96, fabDk,  1.34, 0.46, -0.44);
      for (const sx of [-0.84, 0.0, 0.84]) {
        bag.box(g, 0.80, 0.38, 0.16, fabM, sx, 0.65, -0.68, -0.10, 0, 0);
      }
      // 3 只斜靠抱枕 + 搭在贵妃榻扶手上的暖色毛毯
      bag.box(g, 0.40, 0.34, 0.16, cushM, -0.68, 0.64, -0.52, -0.15, 0.22, 0.08);
      bag.box(g, 0.38, 0.32, 0.15, throwM,  0.72, 0.63, -0.52, -0.12, -0.25, -0.06);
      bag.box(g, 0.36, 0.32, 0.15, bag.fabricMat(0xdfa944, 0.95), -1.04, 0.62, 0.52, 0, 1.32, -0.14);
      bag.box(g, 0.58, 0.05, 0.48, throwM, -0.88, 0.48, 1.38, 0, 0.08, 0);
      bag.box(g, 0.56, 0.32, 0.05, throwM, -0.88, 0.34, 1.76);
      colRadius = { hw: 1.46, hd: 1.32 };
      break;
    }
    case 'coffee_bar': {
      // 精品竖槽原木咖啡吧（竖条木饰面 + 暗踢脚 + 大理石台面 + 意式双头咖啡机 + 甜品玻璃罩 + 双高脚吧椅）
      bag.box(g, 2.74, 0.12, 0.78, darkM, 0, 0.06, 0);
      bag.box(g, 2.82, 0.90, 0.84, woodDk, 0, 0.56, 0);
      // 正面精致竖槽木格栅饰面
      for (let fx = -1.28; fx <= 1.28; fx += 0.16) {
        bag.box(g, 0.08, 0.82, 0.05, woodM, fx, 0.56, 0.43);
      }
      // 外挑奶白水磨石/大理石吧台面
      bag.box(g, 2.98, 0.09, 1.02, whiteM, 0, 1.055, 0.03);
      // 双头意式咖啡机 + 压力表 + 萃取手柄 + 温杯架
      bag.box(g, 0.68, 0.52, 0.46, darkM, -0.86, 1.36, -0.06);
      bag.box(g, 0.58, 0.10, 0.40, steelM, -0.86, 1.65, -0.06);
      bag.box(g, 0.22, 0.20, 0.16, steelM, -0.96, 1.30, 0.18);
      bag.box(g, 0.22, 0.20, 0.16, steelM, -0.68, 1.30, 0.18);
      bag.cyl(g, 0.06, 0.05, 0.10, 8, whiteM, -0.96, 1.15, 0.20);
      bag.cyl(g, 0.06, 0.05, 0.10, 8, bag.mat(0xe69468), -0.68, 1.15, 0.20);
      // 玻璃甜品展示罩 + 迷你可颂/蛋糕
      bag.cyl(g, 0.28, 0.30, 0.05, 12, woodM, 0.12, 1.125, 0.04);
      bag.cyl(g, 0.24, 0.24, 0.26, 12, bag.mat(0xb0dcf2, { roughness: 0.84, metalness: 0, transparent: true, opacity: 0.28, noPixelShade: true }), 0.12, 1.28, 0.04, 0, 0, 0, false, false);
      bag.box(g, 0.22, 0.11, 0.14, bag.mat(0xdfa452), 0.12, 1.20, 0.04, 0, 0.4, 0);
      // 迷你桌立黑板菜单 + 叠放马克杯
      bag.box(g, 0.48, 0.42, 0.05, woodDk, 0.88, 1.31, -0.10, -0.15, -0.2, 0);
      bag.box(g, 0.40, 0.34, 0.06, bag.mat(0x243b32), 0.88, 1.31, -0.09, -0.15, -0.2, 0);
      bag.cyl(g, 0.07, 0.06, 0.12, 8, whiteM, 0.56, 1.16, 0.18);
      bag.cyl(g, 0.07, 0.06, 0.12, 8, bag.mat(0x6ea4be), 0.56, 1.28, 0.18);
      // 吧台前双原木高脚吧凳（独立子组标记 vcSubSeatIndex，点击任意吧椅立即坐上！）
      [-0.62, 0.62].forEach((sx, sIdx) => {
        const stoolG = new THREE.Group();
        stoolG.userData.vcSubSeatIndex = sIdx;
        bag.cyl(stoolG, 0.21, 0.20, 0.07, 10, woodM, sx, 0.68, 0.72);
        bag.cyl(stoolG, 0.035, 0.045, 0.66, 6, darkM, sx, 0.33, 0.72);
        bag.cyl(stoolG, 0.18, 0.20, 0.03, 10, darkM, sx, 0.02, 0.72);
        g.add(stoolG);
      });
      colRadius = { hw: 1.52, hd: 0.78 };
      break;
    }
    case 'coffee_table': {
      // 双层原木倒角矮茶几（精巧卧室比例 1.44×0.78m + 下层书报格 + 木托盘茶具 + 摊开画册）
      bag.box(g, 1.44, 0.075, 0.78, woodM, 0, 0.45, 0);
      bag.box(g, 1.22, 0.045, 0.58, woodDk, 0, 0.18, 0);
      for (const lx of [-0.60, 0.60]) for (const lz of [-0.28, 0.28]) bag.cyl(g, 0.038, 0.028, 0.44, 6, woodDk, lx, 0.22, lz);
      // 木托盘 + 陶瓷茶壶与双杯
      bag.box(g, 0.52, 0.028, 0.36, woodDk, -0.30, 0.505, 0.04);
      bag.cyl(g, 0.10, 0.12, 0.15, 10, whiteM, -0.39, 0.59, 0.02);
      bag.cyl(g, 0.055, 0.048, 0.085, 8, bag.mat(0x7ca296), -0.17, 0.56, 0.09);
      bag.cyl(g, 0.055, 0.048, 0.085, 8, bag.mat(0xe0986c), -0.17, 0.56, -0.05);
      // 翻开的彩绘杂志
      bag.box(g, 0.40, 0.032, 0.28, whiteM, 0.30, 0.505, -0.04, 0, 0.22, 0);
      bag.box(g, 0.16, 0.038, 0.20, bag.mat(0xe0aa48), 0.21, 0.51, -0.06, 0, 0.22, 0);
      colRadius = { hw: 0.74, hd: 0.42 };
      break;
    }
    case 'vinyl_player': {
      // 中古胡桃木黑胶唱片柜（锥形细腿 + 彩色黑胶封套格 + 转盘唱臂）
      for (const lx of [-0.50, 0.50]) for (const lz of [-0.22, 0.22]) bag.cyl(g, 0.03, 0.022, 0.22, 6, woodDk, lx, 0.11, lz);
      bag.box(g, 1.20, 0.62, 0.56, woodM, 0, 0.52, 0);
      bag.box(g, 1.08, 0.44, 0.48, woodDk, 0, 0.52, 0.05);
      const lpCols = [0xd86858, 0x4e8eb8, 0xe2b44c, 0x629c6e, 0xe8dfd0, 0x9078b4];
      for (let i = 0; i < 6; i++) {
        bag.box(g, 0.06, 0.36, 0.38, bag.mat(lpCols[i]), -0.42 + i * 0.10, 0.49, 0.08, 0, 0, i === 5 ? -0.18 : 0);
      }
      bag.box(g, 0.66, 0.11, 0.48, woodDk, 0, 0.885, 0);
      bag.cyl(g, 0.20, 0.20, 0.028, 16, darkM, -0.05, 0.955, 0);
      bag.cyl(g, 0.065, 0.065, 0.036, 10, bag.mat(0xdc624e), -0.05, 0.962, 0);
      bag.box(g, 0.03, 0.03, 0.28, steelM, 0.19, 0.97, -0.02, 0, -0.32, 0);
      colRadius = { hw: 0.64, hd: 0.34 };
      break;
    }
    case 'beanbag': {
      const bbHex = item.color ? resolveCampusColorInt(item.color, 0xdf9e6e) : 0xdf9e6e;
      const bbM = bag.fabricMat(bbHex, 0.95);
      const sph = bag.trackGeo(new THREE.IcosahedronGeometry(0.58, 1));
      const m = new THREE.Mesh(sph, bbM);
      m.position.set(0, 0.34, 0);
      m.scale.set(1.12, 0.68, 1.12);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      bag.cyl(g, 0.10, 0.14, 0.05, 8, bag.mat(0xefe4d0, { roughness: 0.95 }), 0, 0.69, 0);
      colRadius = { hw: 0.62, hd: 0.62 };
      break;
    }
    case 'study_lamp': {
      const bulbM = bag.mat(0xfff5ce, { emissive: 0xffd674, emissiveIntensity: 1.08, noPixelShade: true });
      bag.cyl(g, 0.22, 0.26, 0.06, 10, brassM, 0, 0.03, 0);
      bag.cyl(g, 0.030, 0.036, 1.76, 8, darkM, 0, 0.91, 0);
      bag.cyl(g, 0.19, 0.34, 0.38, 12, bag.mat(0xffefd6, { roughness: 0.78, emissive: 0xffcc6a, emissiveIntensity: 0.72 }), 0, 1.85, 0);
      bag.cyl(g, 0.11, 0.11, 0.04, 10, bulbM, 0, 1.69, 0, 0, 0, 0, false, false);
      bag.cyl(g, 0.20, 0.20, 0.03, 12, brassM, 0, 2.04, 0);
      addWarmGlowHalo(g, bag, 2.35, 2.35, 0, 0.014, 0, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffce6e });
      colRadius = { hw: 0.28, hd: 0.28 };
      break;
    }
    case 'easel': {
      // A字实木画架 + 精细手绘北航老主楼水彩风景画布 + 调色盘
      bag.box(g, 0.07, 1.96, 0.07, woodM, -0.34, 0.96, 0, -0.14, 0, -0.12);
      bag.box(g, 0.07, 1.96, 0.07, woodM,  0.34, 0.96, 0, -0.14, 0,  0.12);
      bag.box(g, 0.07, 1.86, 0.07, woodM,  0.0,  0.90, -0.45, 0.32, 0, 0);
      bag.box(g, 1.06, 0.07, 0.14, woodDk, 0, 0.87, 0.09);
      bag.box(g, 0.98, 0.80, 0.04, woodDk, 0, 1.29, 0.02, -0.14, 0, 0);
      const artTex = makeTextCanvasTexture(bag, 192, 148, (ctx, W, H) => {
        const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
        sky.addColorStop(0, '#6bb8e8'); sky.addColorStop(1, '#cbe8fa');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H * 0.62);
        ctx.fillStyle = 'rgba(255,252,245,0.85)';
        ctx.fillRect(W * 0.10, H * 0.14, 34, 12); ctx.fillRect(W * 0.62, H * 0.18, 42, 11);
        ctx.fillStyle = '#76af4a'; ctx.fillRect(0, H * 0.62, W, H * 0.38);
        ctx.fillStyle = '#d8ccb8'; ctx.fillRect(W * 0.24, H * 0.34, 68, 44);
        ctx.fillStyle = '#5e6b78'; ctx.fillRect(W * 0.19, H * 0.25, 86, 13);
        ctx.fillStyle = '#e4b448'; ctx.beginPath(); ctx.arc(W * 0.80, H * 0.44, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5c8c4a'; ctx.beginPath(); ctx.arc(W * 0.14, H * 0.50, 16, 0, Math.PI * 2); ctx.fill();
      });
      const cm = artTex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.88 })) : whiteM;
      bag.box(g, 0.92, 0.74, 0.04, cm, 0, 1.29, 0.05, -0.14, 0, 0);
      colRadius = { hw: 0.56, hd: 0.48 };
      break;
    }
    case 'paint_cart': {
      bag.box(g, 0.9, 0.78, 0.55, whiteM, 0, 0.46, 0);
      bag.cyl(g, 0.08, 0.08, 0.16, 8, bag.mat(0xe85a68), -0.24, 0.93, 0);
      bag.cyl(g, 0.08, 0.08, 0.16, 8, bag.mat(0x4cb8ec),  0.0,  0.93, 0.06);
      bag.cyl(g, 0.08, 0.08, 0.16, 8, bag.mat(0xf4c442),  0.24, 0.93, -0.05);
      colRadius = { hw: 0.5, hd: 0.34 };
      break;
    }
    case 'telescope': {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        bag.cyl(g, 0.03, 0.03, 1.35, 6, darkM, Math.cos(a) * 0.24, 0.64, Math.sin(a) * 0.24, Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
      }
      bag.cyl(g, 0.11, 0.15, 1.35, 10, bag.mat(0x2a4f78, { metalness: 0.25 }), 0, 1.45, 0, 0.92, 0, 0);
      bag.cyl(g, 0.13, 0.13, 0.12, 10, bag.mat(0xe6b84c, { metalness: 0.35 }), 0, 1.84, -0.52, 0.92, 0, 0);
      colRadius = { hw: 0.52, hd: 0.52 };
      break;
    }
    case 'string_lights': {
      // 四角纤细暖铜串灯立柱 + 柔和弧垂暖光灯线与自发光琥珀灯珠（按当前地块 S/M/L 尺寸自适应！）
      const sx = +(roomW * 0.5 - 0.34).toFixed(2);
      const szN = +(-(roomD * 0.5 - 0.28)).toFixed(2);
      const szS = +(roomD * 0.5 - 0.72).toFixed(2);
      const poleM = bag.mat(0x6e5540, { roughness: 0.55, metalness: 0.25 });
      const wireM = bag.mat(0x5c4636, { roughness: 0.72 });
      const corners = [[-sx, szN], [sx, szN], [-sx, szS], [sx, szS]];
      for (const [px, pz] of corners) {
        bag.cyl(g, 0.026, 0.032, 3.35, 6, poleM, px, 1.675, pz, 0, 0, 0, false, true);
      }
      bag.box(g, sx * 2, 0.022, 0.022, wireM, 0, 3.30, szN, 0, 0, 0, false, false);
      bag.box(g, sx * 2, 0.022, 0.022, wireM, 0, 3.30, szS, 0, 0, 0, false, false);
      const bulbM = bag.mat(0xfff4c4, { emissive: 0xffcf64, emissiveIntensity: 1.08, noPixelShade: true });
      const bGeo = bag.trackGeo(new THREE.OctahedronGeometry(0.088, 0));
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const sag = Math.sin(t * Math.PI) * 0.20;
        for (const zSpan of [szN, szS]) {
          const m = new THREE.Mesh(bGeo, bulbM);
          m.position.set(-sx + t * (sx * 2), 3.20 - sag, zSpan);
          g.add(m);
        }
      }
      colRadius = { hw: 0, hd: 0 };
      break;
    }
    case 'campus_bench': {
      bag.box(g, 2.0, 0.09, 0.52, woodM, 0, 0.44, 0);
      bag.box(g, 2.0, 0.34, 0.08, woodM, 0, 0.70, -0.22, -0.14, 0, 0);
      bag.box(g, 0.1, 0.44, 0.48, darkM, -0.78, 0.22, 0);
      bag.box(g, 0.1, 0.44, 0.48, darkM,  0.78, 0.22, 0);
      colRadius = { hw: 1.05, hd: 0.35 };
      break;
    }
    case 'stage_deck': {
      // 表演小舞台（深胡桃木地台 + 暖金灯边 + 落地立麦）
      bag.box(g, 3.2, 0.22, 2.0, woodDk, 0, 0.11, 0);
      bag.box(g, 3.26, 0.05, 0.08, accentM, 0, 0.22, 1.0);
      // 舞台话筒架
      bag.cyl(g, 0.16, 0.18, 0.04, 8, darkM, 0, 0.24, 0.25);
      bag.cyl(g, 0.025, 0.025, 1.25, 6, steelM, 0, 0.88, 0.25);
      bag.cyl(g, 0.05, 0.035, 0.16, 8, darkM, 0, 1.50, 0.32, 0.5, 0, 0);
      // 两侧暖光脚灯
      const footLamp = bag.mat(0xffe6a4, { emissive: 0xffc864, emissiveIntensity: 0.62 });
      bag.box(g, 0.24, 0.12, 0.18, darkM, -1.25, 0.28, 0.82);
      bag.box(g, 0.18, 0.08, 0.04, footLamp, -1.25, 0.29, 0.72);
      bag.box(g, 0.24, 0.12, 0.18, darkM,  1.25, 0.28, 0.82);
      bag.box(g, 0.18, 0.08, 0.04, footLamp,  1.25, 0.29, 0.72);
      colRadius = { hw: 1.62, hd: 1.02 };
      break;
    }
    case 'guitar_amp': {
      // 复古吉他音箱 + A字支架木吉他
      bag.box(g, 0.76, 0.72, 0.42, darkM, -0.32, 0.36, 0);
      bag.box(g, 0.64, 0.50, 0.04, bag.mat(0xc8b48e, { roughness: 0.92 }), -0.32, 0.32, 0.21);
      bag.box(g, 0.64, 0.09, 0.05, bag.mat(0xd8a848, { roughness: 0.55 }), -0.32, 0.64, 0.21);
      // 支架与木吉他
      const gCol = item.color ? resolveCampusColorInt(item.color, 0xc87452) : 0xc87452;
      bag.cyl(g, 0.22, 0.24, 0.10, 10, bag.mat(gCol, { roughness: 0.78 }), 0.44, 0.44, 0.04, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.16, 0.18, 0.10, 10, bag.mat(gCol, { roughness: 0.78 }), 0.44, 0.72, 0.04, Math.PI / 2, 0, 0);
      bag.box(g, 0.09, 0.68, 0.05, woodDk, 0.44, 1.15, 0.04);
      bag.box(g, 0.14, 0.18, 0.06, woodDk, 0.44, 1.54, 0.04);
      bag.box(g, 0.06, 0.52, 0.06, darkM, 0.44, 0.26, -0.14, 0.3, 0, 0);
      colRadius = { hw: 0.78, hd: 0.34 };
      break;
    }
    case 'arcade_table': {
      // 方形桌游/棋牌木桌 + 4 张矮凳 + 桌游版图
      bag.box(g, 1.55, 0.10, 1.55, woodM, 0, 0.76, 0);
      bag.box(g, 1.15, 0.03, 1.15, bag.mat(0x4b7862, { roughness: 0.94 }), 0, 0.825, 0);
      for (const lx of [-0.66, 0.66]) for (const lz of [-0.66, 0.66]) bag.box(g, 0.09, 0.74, 0.09, woodDk, lx, 0.37, lz);
      const stoolCols = [0xd88858, 0x5898b8, 0xd8b454, 0x72a278];
      const sp = [[0, -1.06], [0, 1.06], [-1.06, 0], [1.06, 0]];
      sp.forEach(([sx, sz], idx) => {
        bag.cyl(g, 0.22, 0.22, 0.08, 10, bag.mat(stoolCols[idx], { roughness: 0.88 }), sx, 0.46, sz);
        bag.cyl(g, 0.05, 0.08, 0.44, 6, darkM, sx, 0.22, sz);
      });
      // 桌面棋子小细节
      bag.box(g, 0.18, 0.04, 0.24, whiteM, -0.25, 0.85, -0.15, 0, 0.3, 0);
      bag.box(g, 0.16, 0.06, 0.16, accentM, 0.22, 0.86, 0.18);
      colRadius = { hw: 1.25, hd: 1.25 };
      break;
    }
    case 'cat_bed': {
      // 编织厚围边猫窝 + 斑纹蜷睡像素大橘猫
      const padHex = item.color ? resolveCampusColorInt(item.color, 0x9db2a2) : 0x9db2a2;
      const padM = bag.fabricMat(padHex, 0.95);
      bag.cyl(g, 0.58, 0.64, 0.18, 14, padM, 0, 0.09, 0);
      bag.cyl(g, 0.46, 0.46, 0.09, 14, bag.fabricMat(0xf4ead8, 0.96), 0, 0.16, 0);
      const catM = bag.mat(0xe09648, { roughness: 0.90 });
      const stripeM = bag.mat(0xb86d2e, { roughness: 0.92 });
      const catCream = bag.mat(0xf7ecd8, { roughness: 0.92 });
      bag.box(g, 0.46, 0.22, 0.34, catM, -0.05, 0.28, 0.02);
      bag.box(g, 0.08, 0.23, 0.35, stripeM, -0.14, 0.285, 0.02);
      bag.box(g, 0.08, 0.23, 0.35, stripeM,  0.02, 0.285, 0.02);
      bag.box(g, 0.25, 0.22, 0.25, catM, 0.21, 0.32, 0.04);
      bag.box(g, 0.13, 0.11, 0.19, catCream, 0.29, 0.27, 0.04);
      bag.box(g, 0.05, 0.04, 0.05, bag.mat(0xdc828a), 0.35, 0.29, 0.04); // 粉鼻头
      bag.box(g, 0.14, 0.07, 0.10, catCream, 0.25, 0.21,  0.14); // 揣手白爪
      bag.box(g, 0.14, 0.07, 0.10, catCream, 0.25, 0.21, -0.06);
      bag.box(g, 0.07, 0.09, 0.06, catM, 0.21, 0.46, -0.04);
      bag.box(g, 0.07, 0.09, 0.06, catM, 0.21, 0.46,  0.12);
      bag.box(g, 0.28, 0.07, 0.07, stripeM, -0.26, 0.24, 0.18, 0, 0.45, 0);
      colRadius = { hw: 0.66, hd: 0.66 };
      break;
    }
    case 'flower_pot':
    case 'flower_vase': {
      // 双形态鲜花器皿：🏺 高脚釉陶鲜花花瓶（切花束） OR 🌼 红陶/彩釉鲜花花盆（带泥土与丛生花株），点击均可一键换花/切换花瓶花盆！
      const fl = FLOWER_CATALOG.find((x) => x.id === item.flowerId) || FLOWER_CATALOG[0];
      const isPot = item.type === 'flower_pot' || item.vessel === 'pot';
      const stemM = bag.mat(0x4b8f48, { roughness: 0.88 });
      const leafM = bag.mat(0x3f8444, { roughness: 0.88 });
      const petalM = bag.mat(fl.hex, { roughness: 0.72 });
      const petalLtM = bag.mat(0xfff4d8, { roughness: 0.76 });
      const brownCenterM = bag.mat(0x523418, { roughness: 0.90 });

      const sphGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.11, 1));
      const budGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.068, 1));
      const spikeGeo = bag.trackGeo(new THREE.ConeGeometry(0.055, 0.24, 6));

      let baseFlowerY = 0.76;
      let stems = [];
      if (isPot) {
        // 🌼 矮胖红陶/釉陶大口花盆（浅石接水盘 + 锥形厚陶盆 + 卷边盆口 + 湿润营养土 + 丰茂贴盆绿叶）
        const potHex = item.color ? resolveCampusColorInt(item.color, 0xc87452) : 0xc87452;
        const potM = bag.mat(potHex, { roughness: 0.84 });
        const rimM = bag.mat(item.color ? potHex : 0xb26242, { roughness: 0.82 });
        const saucerM = bag.mat(0xdcd3c2, { roughness: 0.86 });
        const soilM = bag.mat(CAMPUS_PALETTE.soil, { roughness: 0.96 });
        bag.cyl(g, 0.34, 0.32, 0.055, 12, saucerM, 0, 0.028, 0);
        bag.cyl(g, 0.34, 0.23, 0.42, 12, potM, 0, 0.26, 0);
        bag.cyl(g, 0.38, 0.36, 0.095, 12, rimM, 0, 0.48, 0);
        bag.cyl(g, 0.33, 0.33, 0.05, 12, soilM, 0, 0.50, 0);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.15;
          const rad = i % 2 === 0 ? 0.22 : 0.14;
          const lm = new THREE.Mesh(sphGeo, leafM);
          lm.position.set(Math.cos(ang) * rad, 0.56 + (i % 2) * 0.04, Math.sin(ang) * rad);
          lm.scale.set(1.18, 0.66, 1.18);
          g.add(lm);
        }
        baseFlowerY = 0.53;
        stems = [
          { x:  0.00, z:  0.00, h: 0.40, tiltX:  0.00, tiltZ:  0.00 },
          { x: -0.18, z:  0.10, h: 0.32, tiltX:  0.14, tiltZ:  0.18 },
          { x:  0.18, z:  0.09, h: 0.34, tiltX:  0.12, tiltZ: -0.18 },
          { x: -0.15, z: -0.14, h: 0.30, tiltX: -0.16, tiltZ:  0.14 },
          { x:  0.16, z: -0.13, h: 0.31, tiltX: -0.15, tiltZ: -0.15 },
          { x:  0.01, z:  0.17, h: 0.28, tiltX:  0.20, tiltZ:  0.02 },
        ];
      } else {
        // 🏺 原木花几底座 + 青瓷/釉陶高脚束腰花瓶 + 鎏金瓶口 + 瓶口绿叶
        const vaseHex = item.color ? resolveCampusColorInt(item.color, 0xdce8ea) : 0xdce8ea;
        const vaseM = bag.mat(vaseHex, { roughness: 0.36, metalness: 0.06 });
        bag.cyl(g, 0.30, 0.32, 0.08, 12, woodM, 0, 0.04, 0);
        bag.cyl(g, 0.22, 0.16, 0.16, 12, vaseM, 0, 0.16, 0);
        bag.cyl(g, 0.25, 0.22, 0.24, 12, vaseM, 0, 0.36, 0);
        bag.cyl(g, 0.13, 0.24, 0.18, 12, vaseM, 0, 0.56, 0);
        bag.cyl(g, 0.16, 0.13, 0.11, 12, vaseM, 0, 0.69, 0);
        bag.cyl(g, 0.175, 0.175, 0.035, 12, brassM, 0, 0.75, 0);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3;
          const lm = new THREE.Mesh(sphGeo, leafM);
          lm.position.set(Math.cos(ang) * 0.16, 0.82 + (i % 2) * 0.04, Math.sin(ang) * 0.16);
          lm.scale.set(1.0, 0.68, 1.0);
          g.add(lm);
        }
        baseFlowerY = 0.76;
        stems = [
          { x:  0.00, z:  0.00, h: 0.44, tiltX:  0.00, tiltZ:  0.00 },
          { x: -0.14, z:  0.08, h: 0.36, tiltX:  0.16, tiltZ:  0.22 },
          { x:  0.15, z:  0.07, h: 0.38, tiltX:  0.15, tiltZ: -0.22 },
          { x: -0.10, z: -0.12, h: 0.34, tiltX: -0.20, tiltZ:  0.16 },
          { x:  0.11, z: -0.11, h: 0.35, tiltX: -0.18, tiltZ: -0.16 },
        ];
      }

      stems.forEach((st, idx) => {
        const spread = isPot ? 1.18 : 1.45;
        const topX = st.x * spread;
        const topY = baseFlowerY + st.h;
        const topZ = st.z * spread;
        bag.cyl(g, 0.018, 0.022, st.h, 5, stemM, st.x * (isPot ? 0.95 : 0.7), baseFlowerY - 0.01 + st.h * 0.48, st.z * (isPot ? 0.95 : 0.7), st.tiltX, 0, st.tiltZ);
        if (fl.id === 'sunflower') {
          bag.cyl(g, 0.135, 0.135, 0.042, 8, petalM, topX, topY, topZ, 0.55 + st.tiltX, idx * 0.6, st.tiltZ);
          bag.cyl(g, 0.076, 0.076, 0.056, 8, brownCenterM, topX, topY + 0.012, topZ + 0.02, 0.55 + st.tiltX, idx * 0.6, st.tiltZ);
        } else if (fl.id === 'lavender') {
          const sp = new THREE.Mesh(spikeGeo, petalM);
          sp.position.set(topX, topY + 0.08, topZ);
          sp.rotation.set(st.tiltX * 0.6, 0, st.tiltZ * 0.6);
          sp.castShadow = true;
          g.add(sp);
        } else if (fl.id === 'bluebell') {
          const b1 = new THREE.Mesh(sphGeo, petalM);
          b1.position.set(topX, topY + 0.02, topZ);
          b1.scale.set(0.95, 1.15, 0.95);
          b1.castShadow = true;
          g.add(b1);
          const b2 = new THREE.Mesh(budGeo, petalLtM);
          b2.position.set(topX + 0.05, topY - 0.03, topZ + 0.04);
          g.add(b2);
        } else {
          const bl = new THREE.Mesh(sphGeo, petalM);
          bl.position.set(topX, topY + 0.02, topZ);
          bl.scale.set(1.12, 0.94, 1.12);
          bl.castShadow = true;
          g.add(bl);
          const core = new THREE.Mesh(budGeo, petalLtM);
          core.position.set(topX, topY + 0.06, topZ);
          core.scale.setScalar(0.54);
          g.add(core);
        }
      });
      g.userData.vcFlowerId = fl.id;
      g.userData.vcVessel = isPot ? 'pot' : 'vase';
      colRadius = isPot ? { hw: 0.42, hd: 0.42 } : { hw: 0.36, hd: 0.36 };
      break;
    }
    case 'long_table': {
      // 多人实木长桌套装（3.20m × 1.04m × 0.74m 人体工学桌高 + 6 把靠背餐椅 + 桌上笔电/书本/咖啡）
      const topM = item.color ? bag.woodMat(resolveCampusColorInt(item.color, 0xc89b6e), 0.84) : woodM;
      const seatFab = bag.fabricMat(accentHex, 0.92);
      bag.box(g, 3.20, 0.09, 1.04, topM, 0, 0.74, 0);
      bag.box(g, 2.94, 0.12, 0.82, woodDk, 0, 0.64, 0);
      bag.box(g, 2.74, 0.07, 0.12, woodDk, 0, 0.24, 0);
      for (const lx of [-1.42, 0, 1.42]) {
        for (const lz of [-0.40, 0.40]) {
          bag.box(g, 0.09, 0.70, 0.09, woodDk, lx, 0.35, lz);
        }
      }
      // 两侧共 6 把人因高度餐椅（座高 0.45m）
      for (const side of [-1, 1]) {
        const cz = side * 0.70;
        const backZ = side * 0.90;
        for (const cx of [-1.04, 0, 1.04]) {
          bag.box(g, 0.46, 0.055, 0.44, woodM, cx, 0.44, cz);
          bag.box(g, 0.40, 0.04, 0.38, seatFab, cx, 0.48, cz);
          bag.box(g, 0.44, 0.36, 0.06, woodM, cx, 0.69, backZ);
          bag.box(g, 0.055, 0.44, 0.055, woodDk, cx - 0.19, 0.22, cz - side * 0.17);
          bag.box(g, 0.055, 0.44, 0.055, woodDk, cx + 0.19, 0.22, cz - side * 0.17);
          bag.box(g, 0.055, 0.84, 0.055, woodDk, cx - 0.19, 0.42, backZ);
          bag.box(g, 0.055, 0.84, 0.055, woodDk, cx + 0.19, 0.42, backZ);
        }
      }
      // 桌面生活感摆件：打开的笔记本 + 彩皮书叠 + 陶瓷马克杯 + 小托盘
      bag.box(g, 0.40, 0.025, 0.28, darkM, -0.92, 0.798, -0.04, 0, 0.14, 0);
      bag.box(g, 0.38, 0.26, 0.025, darkM, -0.94, 0.92, -0.18, -0.22, 0.14, 0);
      bag.box(g, 0.34, 0.21, 0.015, bag.mat(0x88c8e8, { emissive: 0x4ca4d8, emissiveIntensity: 0.42 }), -0.94, 0.92, -0.165, -0.22, 0.14, 0, false, false);
      bag.box(g, 0.44, 0.04, 0.28, woodDk, 0.0, 0.805, 0.0);
      bag.cyl(g, 0.065, 0.055, 0.11, 8, whiteM, -0.09, 0.87, 0.02);
      bag.cyl(g, 0.075, 0.060, 0.12, 8, bag.mat(0xc87452, { roughness: 0.85 }), 0.10, 0.88, -0.02);
      bag.box(g, 0.30, 0.05, 0.22, blueM, 0.88, 0.81, 0.08, 0, -0.18, 0);
      bag.box(g, 0.26, 0.045, 0.20, bag.mat(0xdfa944), 0.90, 0.858, 0.07, 0, 0.08, 0);
      colRadius = { hw: 1.66, hd: 0.94 };
      break;
    }
    case 'piano_upright': {
      // 胡桃木立式钢琴（琴箱 + 88键黑白琴键 + 三铜踏板 + 乐谱架曲谱 + 软包琴凳）
      const pWood = item.color ? bag.woodMat(resolveCampusColorInt(item.color, 0x563826), 0.62) : bag.woodMat(0x563826, 0.62);
      const pTrim = bag.mat(0x3e2618, { roughness: 0.58 });
      const ivoryM = bag.mat(0xf5f1e6, { roughness: 0.42 });
      const ebonyM = bag.mat(0x222428, { roughness: 0.45 });
      bag.box(g, 1.54, 1.24, 0.48, pWood, 0, 0.62, -0.10);
      bag.box(g, 1.60, 0.07, 0.54, pTrim, 0, 1.26, -0.08);
      bag.box(g, 1.56, 0.12, 0.52, pTrim, 0, 0.06, -0.08);
      // 键床与侧托腿
      bag.box(g, 1.54, 0.09, 0.34, pWood, 0, 0.72, 0.24);
      bag.box(g, 0.09, 0.68, 0.14, pTrim, -0.71, 0.34, 0.32);
      bag.box(g, 0.09, 0.68, 0.14, pTrim,  0.71, 0.34, 0.32);
      bag.box(g, 0.08, 0.16, 0.30, pWood, -0.72, 0.80, 0.23);
      bag.box(g, 0.08, 0.16, 0.30, pWood,  0.72, 0.80, 0.23);
      // 白键与黑键组
      bag.box(g, 1.34, 0.045, 0.24, ivoryM, 0, 0.785, 0.26, 0, 0, 0, false, true);
      for (let i = 0; i < 13; i++) {
        if (i % 7 === 2 || i % 7 === 6) continue;
        const kx = -0.58 + i * 0.096;
        bag.box(g, 0.042, 0.042, 0.14, ebonyM, kx, 0.815, 0.20, 0, 0, 0, false, false);
      }
      // 三枚黄铜踏板
      for (const px of [-0.13, 0, 0.13]) {
        bag.box(g, 0.045, 0.03, 0.11, brassM, px, 0.07, 0.18);
      }
      // 乐谱架与手绘五线谱
      bag.box(g, 0.66, 0.04, 0.08, pTrim, 0, 0.94, 0.17);
      const sheetTex = makeTextCanvasTexture(bag, 256, 160, (ctx, W, H) => {
        ctx.fillStyle = '#fbf7ec';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#c8bfb0';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(W / 2, 8); ctx.lineTo(W / 2, H - 8); ctx.stroke();
        ctx.strokeStyle = '#564c42';
        ctx.lineWidth = 1.6;
        for (let row = 0; row < 4; row++) {
          const y0 = 24 + row * 34;
          for (let l = 0; l < 4; l++) {
            ctx.beginPath(); ctx.moveTo(16, y0 + l * 4); ctx.lineTo(W - 16, y0 + l * 4); ctx.stroke();
          }
          ctx.fillStyle = '#2d2824';
          for (let n = 0; n < 6; n++) {
            ctx.beginPath(); ctx.arc(34 + n * 36, y0 + ((row + n) % 4) * 4, 3.6, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
      const sheetM = sheetTex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.9 })) : ivoryM;
      bag.box(g, 0.50, 0.30, 0.025, sheetM, 0, 1.09, 0.15, -0.18, 0, 0, false, true);
      // 软包琴凳
      bag.box(g, 0.78, 0.07, 0.36, pWood, 0, 0.44, 0.76);
      bag.box(g, 0.74, 0.06, 0.32, bag.fabricMat(0x4e3a2c, 0.90), 0, 0.495, 0.76);
      for (const bx of [-0.33, 0.33]) {
        for (const bz of [0.62, 0.90]) bag.box(g, 0.06, 0.44, 0.06, pTrim, bx, 0.22, bz);
      }
      colRadius = { hw: 0.86, hd: 0.76 };
      break;
    }
    case 'cat_tree': {
      // 多层实木剑麻猫爬架（实木底盘 + 剑麻抓柱 + 双层观景台 + 拱门猫屋 + 垂吊毛线球）
      const sisalM = bag.mat(0xd5c29d, { roughness: 0.96 });
      const plushM = bag.fabricMat(0xf4ead8, 0.95);
      const condoM = item.color ? bag.woodMat(resolveCampusColorInt(item.color, 0xc89b6e), 0.84) : woodM;
      bag.box(g, 1.12, 0.08, 0.88, condoM, 0, 0.04, 0);
      bag.box(g, 1.04, 0.03, 0.80, plushM, 0, 0.09, 0, 0, 0, 0, false, true);
      // 3 根剑麻缠绳柱
      bag.cyl(g, 0.075, 0.075, 0.68, 10, sisalM, -0.34, 0.42,  0.18);
      bag.cyl(g, 0.075, 0.075, 1.12, 10, sisalM,  0.34, 0.64,  0.14);
      bag.cyl(g, 0.080, 0.080, 1.56, 10, sisalM, -0.02, 0.86, -0.20);
      // 中层跳台
      bag.box(g, 0.56, 0.06, 0.46, condoM, -0.30, 0.78, 0.18);
      bag.box(g, 0.50, 0.04, 0.40, plushM, -0.30, 0.825, 0.18);
      // 实木拱门小猫屋
      bag.box(g, 0.52, 0.44, 0.46, condoM, 0.30, 1.38, 0.10);
      bag.box(g, 0.24, 0.26, 0.06, bag.mat(0x2a2420, { roughness: 0.95 }), 0.30, 1.30, 0.32, 0, 0, 0, false, true);
      bag.box(g, 0.56, 0.05, 0.50, woodDk, 0.30, 1.61, 0.10);
      // 顶层瞭望圆垫（带挡边 + 悬吊小球）
      bag.cyl(g, 0.30, 0.28, 0.07, 14, condoM, -0.02, 1.66, -0.20);
      bag.cyl(g, 0.26, 0.26, 0.05, 14, plushM, -0.02, 1.71, -0.20);
      bag.cyl(g, 0.012, 0.012, 0.26, 5, sisalM, -0.24, 1.50, -0.18);
      const toy = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.065, 1)), accentM);
      toy.position.set(-0.24, 1.35, -0.18);
      toy.castShadow = true;
      g.add(toy);
      colRadius = { hw: 0.62, hd: 0.50 };
      break;
    }
    case 'cafe_umbrella': {
      // 校园外摆遮阳伞咖啡桌（圆桌 + 2 把咖啡椅 + 双人拿铁甜点 + 落地条纹阳伞）
      const canopyCol = item.color ? resolveCampusColorInt(item.color, 0xc87452) : (accentHex || 0xc87452);
      const canopyTex = makeTextCanvasTexture(bag, 256, 64, (ctx, W, H) => {
        const stripes = 8;
        const sw = W / stripes;
        const hexStr = '#' + canopyCol.toString(16).padStart(6, '0');
        for (let i = 0; i < stripes; i++) {
          ctx.fillStyle = i % 2 === 0 ? hexStr : '#f4eee0';
          ctx.fillRect(i * sw, 0, sw + 1, H);
        }
      });
      const canopyM = canopyTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.88, side: THREE.DoubleSide }))
        : bag.mat(canopyCol, { roughness: 0.88, side: THREE.DoubleSide });
      // 圆桌
      bag.cyl(g, 0.30, 0.34, 0.06, 12, darkM, 0, 0.03, 0);
      bag.cyl(g, 0.055, 0.065, 0.70, 10, darkM, 0, 0.38, 0);
      bag.cyl(g, 0.56, 0.54, 0.065, 16, woodM, 0, 0.74, 0);
      // 桌上两杯咖啡 + 甜点小碟
      bag.cyl(g, 0.055, 0.045, 0.09, 8, whiteM, -0.24, 0.815, 0.14);
      bag.cyl(g, 0.055, 0.045, 0.09, 8, whiteM,  0.24, 0.815, -0.12);
      bag.cyl(g, 0.12, 0.10, 0.025, 10, whiteM, 0.16, 0.785, 0.18);
      // 两把外摆咖啡椅（座高 0.45m）
      for (const sx of [-0.82, 0.82]) {
        const dir = sx < 0 ? -1 : 1;
        bag.box(g, 0.42, 0.05, 0.42, woodM, sx, 0.44, 0);
        bag.box(g, 0.055, 0.34, 0.42, woodM, sx + dir * 0.19, 0.68, 0);
        bag.box(g, 0.05, 0.44, 0.05, darkM, sx - dir * 0.16, 0.22, -0.16);
        bag.box(g, 0.05, 0.44, 0.05, darkM, sx - dir * 0.16, 0.22,  0.16);
        bag.box(g, 0.05, 0.82, 0.05, darkM, sx + dir * 0.19, 0.41, -0.16);
        bag.box(g, 0.05, 0.82, 0.05, darkM, sx + dir * 0.19, 0.41,  0.16);
      }
      // 中心落地伞杆 + 八角条纹遮阳伞顶
      bag.cyl(g, 0.032, 0.036, 2.38, 8, woodDk, 0, 1.24, 0);
      const umb = new THREE.Mesh(bag.trackGeo(new THREE.ConeGeometry(1.36, 0.42, 8, 1, true)), canopyM);
      umb.position.set(0, 2.34, 0);
      umb.castShadow = true;
      umb.receiveShadow = false;
      g.add(umb);
      bag.cyl(g, 1.36, 1.36, 0.11, 8, canopyM, 0, 2.08, 0, 0, 0, 0, true, false);
      bag.cyl(g, 0.07, 0.09, 0.10, 8, woodDk, 0, 2.56, 0);
      colRadius = { hw: 1.06, hd: 0.72 };
      break;
    }
    case 'projector_screen': {
      // 落地三脚架便携投影幕布（自带精美水彩社团分享 PPT 画面）
      bag.cyl(g, 0.04, 0.045, 2.48, 8, darkM, 0, 1.24, -0.06);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
        bag.box(g, 0.055, 0.78, 0.055, darkM, Math.cos(ang) * 0.28, 0.26, -0.06 + Math.sin(ang) * 0.28, Math.sin(ang) * 0.78, 0, -Math.cos(ang) * 0.78);
      }
      // 上下卷轴金属盒
      bag.box(g, 2.58, 0.09, 0.10, steelM, 0, 0.90, 0.02);
      bag.box(g, 2.58, 0.08, 0.09, steelM, 0, 2.44, 0.02);
      const slideTex = makeTextCanvasTexture(bag, 512, 300, (ctx, W, H) => {
        ctx.fillStyle = '#f6f3ea';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#1f4f78';
        ctx.fillRect(0, 0, W, 52);
        // 简约图表与要点示意块（无房名/标语文字）
        const bars = [0.68, 0.92, 0.56, 0.84];
        const bCols = ['#4c98c8', '#dfa944', '#6ea87a', '#d98496'];
        for (let i = 0; i < bars.length; i++) {
          const bh = Math.round(bars[i] * 130);
          ctx.fillStyle = bCols[i];
          ctx.fillRect(36 + i * 54, 258 - bh, 34, bh);
        }
        ctx.fillStyle = '#6c7c8c';
        ctx.fillRect(272, 118, 200, 14);
        ctx.fillRect(272, 154, 168, 14);
        ctx.fillRect(272, 190, 186, 14);
        ctx.fillRect(272, 226, 140, 14);
      });
      const scrM = slideTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: slideTex, roughness: 0.72, emissive: 0xffffff, emissiveMap: slideTex, emissiveIntensity: 0.16 }))
        : whiteM;
      bag.box(g, 2.46, 1.46, 0.04, darkM, 0, 1.67, 0.01);
      bag.box(g, 2.38, 1.38, 0.03, scrM, 0, 1.67, 0.035, 0, 0, 0, false, true);
      colRadius = { hw: 1.32, hd: 0.45 };
      break;
    }
    case 'snack_cart': {
      // 复古校园饮品/文创小推车（木车厢 + 双辐条木轮 + 推手 + 饮品罐/点心罩 + 条纹布篷）
      const cartCol = item.color ? resolveCampusColorInt(item.color, 0xc87452) : (accentHex || 0xc87452);
      const awningTex = makeTextCanvasTexture(bag, 256, 64, (ctx, W, H) => {
        const hexStr = '#' + cartCol.toString(16).padStart(6, '0');
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 === 0 ? hexStr : '#f5efe2';
          ctx.fillRect(i * (W / 8), 0, W / 8 + 1, H);
        }
      });
      const awningM = awningTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.88 }))
        : bag.mat(cartCol, { roughness: 0.88 });
      // 车体与台面
      bag.box(g, 1.56, 0.76, 0.78, woodM, 0, 0.62, 0);
      bag.box(g, 1.48, 0.62, 0.81, bag.mat(0xf4ead8, { roughness: 0.88 }), 0, 0.62, 0);
      bag.box(g, 1.72, 0.08, 0.88, woodDk, 0, 1.02, 0);
      // 推车手把 + 支撑腿 + 大木轮
      bag.box(g, 0.24, 0.05, 0.05, darkM, -0.94, 0.94, -0.26);
      bag.box(g, 0.24, 0.05, 0.05, darkM, -0.94, 0.94,  0.26);
      bag.cyl(g, 0.03, 0.03, 0.62, 8, woodDk, -1.04, 0.94, 0, Math.PI / 2, 0, 0);
      bag.box(g, 0.08, 0.30, 0.08, darkM, -0.62, 0.15, -0.28);
      bag.box(g, 0.08, 0.30, 0.08, darkM, -0.62, 0.15,  0.28);
      for (const wz of [-0.42, 0.42]) {
        bag.cyl(g, 0.28, 0.28, 0.06, 14, woodDk, 0.44, 0.28, wz, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.20, 0.20, 0.07, 12, woodM, 0.44, 0.28, wz, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.05, 0.05, 0.09, 8, brassM, 0.44, 0.28, wz, Math.PI / 2, 0, 0);
      }
      // 台面摆件：冷萃壶 + 纸杯 + 点心盒 + 小黑板招牌
      bag.cyl(g, 0.12, 0.13, 0.28, 10, bag.mat(0xd8eef6, { roughness: 0.25, transparent: true, opacity: 0.72, noPixelShade: true }), -0.44, 1.20, -0.10);
      bag.cyl(g, 0.09, 0.10, 0.16, 10, bag.mat(0xdfa944, { roughness: 0.6 }), -0.44, 1.14, -0.10);
      bag.box(g, 0.42, 0.22, 0.32, bag.mat(0xeef6fa, { roughness: 0.25, transparent: true, opacity: 0.62, noPixelShade: true }), 0.12, 1.17, -0.04);
      bag.cyl(g, 0.06, 0.05, 0.12, 8, whiteM, 0.56, 1.12, 0.14);
      bag.cyl(g, 0.06, 0.05, 0.12, 8, bag.mat(0xd98496), 0.42, 1.12, 0.18);
      // 4 根木立柱 + 坡面条纹布篷
      for (const px of [-0.76, 0.76]) {
        for (const pz of [-0.36, 0.36]) bag.box(g, 0.065, 1.18, 0.065, woodDk, px, 1.63, pz);
      }
      bag.box(g, 1.88, 0.08, 0.64, awningM, 0, 2.28, -0.22, -0.28, 0, 0);
      bag.box(g, 1.88, 0.08, 0.64, awningM, 0, 2.28,  0.22,  0.28, 0, 0);
      bag.box(g, 1.88, 0.14, 0.04, awningM, 0, 2.12,  0.50);
      colRadius = { hw: 0.98, hd: 0.56 };
      break;
    }
    case 'bonsai_tree': {
      // 室内高挑水彩景观树盆（原木方槽花箱 + 扭曲枝干 + 蓬松三色水彩树冠，严格 receiveShadow=false 防黑斑！）
      const boxM = item.color ? bag.woodMat(resolveCampusColorInt(item.color, 0xb88656), 0.84) : woodM;
      bag.box(g, 0.94, 0.54, 0.94, boxM, 0, 0.27, 0);
      bag.box(g, 1.00, 0.08, 1.00, woodDk, 0, 0.54, 0);
      bag.box(g, 0.86, 0.04, 0.86, bag.mat(CAMPUS_PALETTE.soil, { roughness: 0.96 }), 0, 0.56, 0, 0, 0, 0, false, true);
      // 雕塑感弯曲树干与分枝
      const trunkM = bag.mat(0x6e4e34, { roughness: 0.92 });
      bag.cyl(g, 0.065, 0.095, 0.92, 8, trunkM, 0, 0.98, 0, 0.06, 0, 0.05);
      bag.cyl(g, 0.040, 0.060, 0.62, 7, trunkM, -0.18, 1.48, 0.08, 0.14, 0, 0.48);
      bag.cyl(g, 0.040, 0.058, 0.66, 7, trunkM,  0.20, 1.54, -0.06, -0.12, 0, -0.44);
      bag.cyl(g, 0.036, 0.050, 0.54, 7, trunkM,  0.02, 1.62, -0.16, -0.34, 0, 0.04);
      // 吉卜力水彩三色低模团簇树冠（严格 receiveShadow=false, castShadow=true）
      const leafGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.32, 1));
      const lfDark = bag.mat(0x3f7c4c, { roughness: 0.88 });
      const lfMid  = bag.mat(0x55985c, { roughness: 0.86 });
      const lfLt   = bag.mat(0x78b86e, { roughness: 0.84 });
      const clusters = [
        [ 0.00, 2.02,  0.00, 1.32, lfMid],
        [-0.36, 1.78,  0.18, 1.05, lfDark],
        [ 0.38, 1.84, -0.14, 1.08, lfMid],
        [ 0.08, 1.92, -0.32, 0.96, lfDark],
        [-0.14, 2.24,  0.10, 0.92, lfLt],
        [ 0.24, 2.16,  0.20, 0.86, lfLt],
      ];
      for (const [cx, cy, cz, csc, cm] of clusters) {
        const m = new THREE.Mesh(leafGeo, cm);
        m.position.set(cx, cy, cz);
        m.scale.set(csc * 1.12, csc * 0.84, csc * 1.12);
        m.castShadow = true;
        m.receiveShadow = false;
        g.add(m);
      }
      colRadius = { hw: 0.54, hd: 0.54 };
      break;
    }
    case 'street_lamp': {
      // 复古学院路铸铁路灯（阶梯铸铁基座 + 细长铁杆 + 黄铜颈环 + 暖光玻璃球灯 + 尖顶灯帽）
      const ironM = bag.mat(0x333c46, { roughness: 0.62, metalness: 0.28 });
      const globeM = bag.mat(0xfff4cf, { roughness: 0.28, emissive: 0xffcf6e, emissiveIntensity: 0.78, noPixelShade: true });
      bag.cyl(g, 0.22, 0.26, 0.14, 8, ironM, 0, 0.07, 0);
      bag.cyl(g, 0.13, 0.19, 0.36, 8, ironM, 0, 0.30, 0);
      bag.cyl(g, 0.048, 0.072, 2.40, 8, ironM, 0, 1.66, 0);
      bag.cyl(g, 0.09, 0.08, 0.08, 8, brassM, 0, 2.86, 0);
      bag.cyl(g, 0.14, 0.09, 0.08, 8, ironM, 0, 2.94, 0);
      const globe = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.22, 2)), globeM);
      globe.position.set(0, 3.16, 0);
      globe.castShadow = false;
      globe.receiveShadow = false;
      g.add(globe);
      bag.cyl(g, 0.05, 0.26, 0.16, 8, ironM, 0, 3.40, 0);
      bag.cyl(g, 0.02, 0.045, 0.14, 6, brassM, 0, 3.53, 0);
      colRadius = { hw: 0.30, hd: 0.30 };
      break;
    }
    case 'cozy_bed': {
      // 精致升级：原木风温馨单人床（栅格床头 + 隐藏式床头暖光灯带 + 双层暖被与床尾针织盖毯 + 三层软枕 + 床头柜/闹钟/布艺暖灯与暖琥珀光池）
      const bedWood = bag.woodMat(0xc49462, 0.84);
      const bedWoodDk = bag.woodMat(0x8a5e38, 0.86);
      const sheetM = bag.fabricMat(0xf5eee2, 0.94);
      const quiltHex = item.color ? resolveCampusColorInt(item.color, 0xd8a87e) : 0xd8a87e;
      const quiltM = bag.fabricMat(quiltHex, 0.94);
      const throwM = bag.fabricMat(0xe8d9c4, 0.95);
      const pil1M = bag.fabricMat(0xf8f3ea, 0.95);
      const pil2M = bag.fabricMat(0xc98268, 0.94);
      const pil3M = bag.fabricMat(0x7c9c8e, 0.94);
      const lampShadeM = bag.mat(0xfff1d2, { roughness: 0.50, emissive: 0xffcc6c, emissiveIntensity: 0.88, noPixelShade: true });

      // 床架四角实木腿 + 主框架 + 栅格床头板 + 床头隐藏暖光灯条
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.98, 0.98]) {
          bag.box(g, 0.09, 0.28, 0.09, bedWoodDk, lx, 0.14, lz);
        }
      }
      bag.box(g, 1.38, 0.18, 2.08, bedWood, 0, 0.29, 0);
      bag.box(g, 0.09, 1.06, 0.10, bedWoodDk, -0.64, 0.53, -1.01);
      bag.box(g, 0.09, 1.06, 0.10, bedWoodDk,  0.64, 0.53, -1.01);
      bag.box(g, 1.38, 0.12, 0.12, bedWood, 0, 1.00, -1.01);
      bag.box(g, 1.18, 0.022, 0.024, lampShadeM, 0, 0.92, -0.95, 0, 0, 0, false, false);
      for (let i = -3; i <= 3; i++) {
        bag.box(g, 0.07, 0.60, 0.05, bedWood, i * 0.17, 0.64, -1.01);
      }
      // 柔和床垫 + 下半折叠暖被 + 翻折被边 + 床尾松弛搭放针织盖毯
      bag.box(g, 1.28, 0.20, 1.94, sheetM, 0, 0.46, 0.02);
      bag.box(g, 1.33, 0.23, 1.32, quiltM, 0, 0.49, 0.34);
      bag.box(g, 1.35, 0.075, 0.24, sheetM, 0, 0.615, -0.24);
      bag.box(g, 1.37, 0.055, 0.42, throwM, 0, 0.625, 0.74, 0, 0.04, 0);
      bag.box(g, 0.05, 0.30, 0.40, throwM, 0.675, 0.47, 0.74);
      // 三层软枕（米白大枕 + 焦糖靠枕 + 鼠尾草腰枕）
      bag.box(g, 0.56, 0.16, 0.36, pil1M, -0.25, 0.64, -0.68, 0.20, 0.05, 0);
      bag.box(g, 0.50, 0.15, 0.34, pil2M,  0.28, 0.63, -0.66, 0.22, -0.08, 0);
      bag.box(g, 0.38, 0.13, 0.22, pil3M,  0.02, 0.62, -0.46, 0.24, 0.06, 0);
      // 右侧原木床头柜（放在床体东侧正对镜头，清晰可见！）+ 暖光百褶小台灯 + 复古小闹钟 + 睡前书本 + 陶瓷杯
      const nx = 0.96;
      const nz = -0.80;
      bag.box(g, 0.46, 0.48, 0.44, bedWood, nx, 0.24, nz);
      bag.box(g, 0.50, 0.05, 0.48, bedWoodDk, nx, 0.49, nz);
      bag.box(g, 0.36, 0.14, 0.03, bedWoodDk, nx, 0.36, nz + 0.22);
      bag.box(g, 0.36, 0.14, 0.03, bedWoodDk, nx, 0.17, nz + 0.22);
      bag.cyl(g, 0.022, 0.022, 0.04, 6, brassM, nx, 0.36, nz + 0.24, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.022, 0.022, 0.04, 6, brassM, nx, 0.17, nz + 0.24, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.05, 0.07, 0.17, 8, brassM, nx + 0.06, 0.60, nz - 0.06);
      bag.cyl(g, 0.11, 0.16, 0.21, 10, lampShadeM, nx + 0.06, 0.77, nz - 0.06, 0, 0, 0, false, false);
      // 复古小圆闹钟 + 睡前读物 + 热茶杯
      bag.cyl(g, 0.048, 0.048, 0.032, 10, brassM, nx - 0.12, 0.56, nz - 0.10, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.036, 0.036, 0.036, 10, whiteM, nx - 0.12, 0.56, nz - 0.095, Math.PI / 2, 0, 0);
      bag.box(g, 0.18, 0.03, 0.24, bag.mat(0x5288a8), nx - 0.07, 0.53, nz + 0.09, 0, -0.18, 0);
      bag.cyl(g, 0.036, 0.032, 0.07, 8, whiteM, nx + 0.11, 0.55, nz + 0.12);
      addWarmGlowHalo(g, bag, 1.35, 1.35, nx + 0.02, 0.525, nz - 0.02, { rotX: -Math.PI / 2, opacity: 0.44, color: 0xffc868 });
      colRadius = { hw: 1.05, hd: 1.12 };
      break;
    }
    case 'personal_desk': {
      // 理想个人空间核心件：护眼折叠台灯原木书桌（实木书桌 + 右侧两抽屉柜 + 洞洞板相片搁架 + 专业折叠长臂护眼学习台灯 + 笔记本/摊开习题本 + 软垫木椅）
      const dWood = bag.woodMat(0xb88456, 0.84);
      const dWoodDk = bag.woodMat(0x7c5332, 0.86);
      const ledWarm = bag.mat(0xfff2c6, { emissive: 0xffc862, emissiveIntensity: 1.02, noPixelShade: true });
      const studyLed = bag.mat(0xfffaf0, { emissive: 0xffefc6, emissiveIntensity: 1.15, noPixelShade: true });
      const lampMetal = bag.mat(0x2f3740, { roughness: 0.56, metalness: 0.30 });
      const cushM = bag.fabricMat(item.color ? resolveCampusColorInt(item.color, 0x6c8e7c) : 0x6c8e7c, 0.92);
      const lapScrM = bag.mat(0xdceeff, { emissive: 0x8cc2ec, emissiveIntensity: 0.55, noPixelShade: true });
      // 桌面 + 左侧双锥腿 + 右侧双层抽屉柜
      bag.box(g, 1.56, 0.065, 0.78, dWood, 0, 0.74, 0);
      for (const lz of [-0.30, 0.30]) {
        bag.cyl(g, 0.032, 0.024, 0.72, 6, dWoodDk, -0.68, 0.36, lz);
      }
      bag.box(g, 0.44, 0.70, 0.68, dWood, 0.52, 0.35, 0.02);
      for (const dy of [0.22, 0.50]) {
        bag.box(g, 0.38, 0.22, 0.03, whiteM, 0.52, dy, 0.37);
        bag.box(g, 0.10, 0.024, 0.03, brassM, 0.52, dy, 0.39);
      }
      // 后置洞洞板收纳书架 + 隐藏暖光灯带 + 拍立得/便利贴 + 顶层书本与垂吊小绿植
      bag.box(g, 1.48, 0.52, 0.045, dWoodDk, 0, 1.03, -0.36, 0, 0, 0, false, true);
      bag.box(g, 1.48, 0.045, 0.22, dWood, 0, 1.29, -0.28, 0, 0, 0, false, true);
      bag.box(g, 1.32, 0.018, 0.026, ledWarm, 0, 1.255, -0.22, 0, 0, 0, false, false);
      bag.box(g, 0.15, 0.18, 0.018, whiteM, -0.42, 1.04, -0.325, 0, 0, 0.08, false, false);
      bag.box(g, 0.12, 0.12, 0.022, bag.mat(0x6ea8cc), -0.42, 1.06, -0.323, 0, 0, 0.08, false, false);
      bag.box(g, 0.15, 0.18, 0.018, whiteM, -0.22, 1.01, -0.325, 0, 0, -0.06, false, false);
      bag.box(g, 0.12, 0.12, 0.022, bag.mat(0xe6a278), -0.22, 1.03, -0.323, 0, 0, -0.06, false, false);
      bag.box(g, 0.13, 0.12, 0.018, bag.mat(0xf8e29c), 0.38, 1.03, -0.325, 0, 0, 0.05, false, false);
      for (const [bx, col, bh] of [[-0.50, 0x4e82a8, 0.22], [-0.42, 0xd87c5c, 0.20], [-0.34, 0xe4b854, 0.24], [-0.26, 0x629c72, 0.19]]) {
        bag.box(g, 0.055, bh, 0.16, bag.mat(col), bx, 1.31 + bh * 0.5, -0.27);
      }
      bag.cyl(g, 0.065, 0.052, 0.10, 8, bag.mat(0xc87452), 0.54, 1.36, -0.27);
      const sucM = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.085, 1)), bag.mat(0x5aa062));
      sucM.position.set(0.54, 1.46, -0.27);
      g.add(sucM);
      // 桌面：纤薄发光笔记本电脑 + 摊开学习笔记本与中性笔 + 笔筒 + 陶瓷咖啡杯
      bag.box(g, 0.36, 0.016, 0.24, steelM, 0.02, 0.782, -0.05);
      bag.box(g, 0.36, 0.23, 0.016, steelM, 0.02, 0.895, -0.165, -0.18, 0, 0);
      bag.box(g, 0.32, 0.19, 0.018, lapScrM, 0.02, 0.895, -0.158, -0.18, 0, 0, false, false);
      bag.box(g, 0.30, 0.018, 0.22, whiteM, -0.30, 0.784, 0.12, 0, 0.08, 0);
      bag.box(g, 0.012, 0.014, 0.15, bag.mat(0x2f68a0), -0.14, 0.794, 0.14, 0, -0.22, 0);
      bag.cyl(g, 0.042, 0.038, 0.095, 8, bag.mat(0x5288a8), 0.54, 0.82, -0.12);
      bag.cyl(g, 0.042, 0.036, 0.08, 8, whiteM, 0.34, 0.81, -0.10);
      // 左侧专业折叠长臂护眼学习台灯（加重圆底座 + 双段折叠金属支臂 + 黄铜关节 + 宽幅长条护眼 LED 灯头直照书本！）
      bag.cyl(g, 0.072, 0.082, 0.026, 10, lampMetal, -0.60, 0.785, -0.14);
      bag.cyl(g, 0.014, 0.016, 0.26, 6, lampMetal, -0.62, 0.91, -0.15, 0.08, 0, 0.24);
      bag.cyl(g, 0.022, 0.022, 0.036, 8, brassM, -0.65, 1.03, -0.16, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.013, 0.014, 0.28, 6, lampMetal, -0.54, 1.12, -0.07, 0.42, 0, -0.78);
      bag.box(g, 0.24, 0.026, 0.068, lampMetal, -0.40, 1.18, 0.02, 0.10, -0.16, -0.06);
      bag.box(g, 0.21, 0.014, 0.046, studyLed, -0.40, 1.164, 0.02, 0.10, -0.16, -0.06, false, false);
      addWarmGlowHalo(g, bag, 1.18, 0.82, -0.24, 0.778, 0.06, { rotX: -Math.PI / 2, opacity: 0.44, color: 0xffe49c });
      // 配套软垫弧背实木椅
      bag.box(g, 0.48, 0.055, 0.44, dWood, 0, 0.44, 0.64);
      bag.box(g, 0.42, 0.04, 0.38, cushM, 0, 0.485, 0.64);
      bag.box(g, 0.46, 0.26, 0.055, dWood, 0, 0.76, 0.83);
      for (const dx of [-0.19, 0.19]) {
        bag.box(g, 0.048, 0.44, 0.048, dWoodDk, dx, 0.22, 0.47);
        bag.box(g, 0.048, 0.84, 0.048, dWoodDk, dx, 0.42, 0.83);
      }
      colRadius = { hw: 0.84, hd: 0.72 };
      break;
    }
    case 'wide_study_desk': {
      // 1.96m 超大实木双区学习桌（左书写阅读区：长臂护眼台灯+摊开大教材与笔记本；右屏幕区：胡桃增高架+27寸屏+顶部护眼屏幕挂灯+机械键盘+满排立书；配人体工学转椅）
      const topHex = item.color ? resolveCampusColorInt(item.color, 0xb88656) : 0xb88656;
      const dWood = bag.woodMat(topHex, 0.82);
      const dWoodDk = bag.woodMat(0x6e4a2e, 0.85);
      const ironM = bag.mat(0x2a313a, { roughness: 0.62, metalness: 0.28 });
      const padM = bag.fabricMat(0x4a5562, 0.94);
      const studyLed = bag.mat(0xfffaf0, { emissive: 0xfff0c8, emissiveIntensity: 1.18, noPixelShade: true });
      const scrTex = makeTextCanvasTexture(bag, 256, 144, (ctx, W, H) => {
        ctx.fillStyle = '#f5f7fa';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#2b5f8c';
        ctx.fillRect(0, 0, W, 24);
        ctx.fillStyle = '#dbe4ec';
        ctx.fillRect(10, 34, 72, H - 44);
        ctx.fillStyle = '#4c6680';
        for (let i = 0; i < 6; i++) ctx.fillRect(94, 40 + i * 15, 96 + ((i * 29) % 52), 7);
      });
      const scrM = scrTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: scrTex, roughness: 0.45, emissive: 0xdceeff, emissiveIntensity: 0.24 }))
        : bag.mat(0xdceeff);

      // 厚实 1.96×0.88m 超大桌面 + 钢木双框架腿 + 右侧三层实木抽屉柜
      bag.box(g, 1.96, 0.068, 0.88, dWood, 0, 0.75, 0);
      bag.box(g, 0.06, 0.72, 0.76, ironM, -0.90, 0.36, 0);
      bag.box(g, 1.80, 0.06, 0.06, ironM, 0, 0.66, -0.34);
      bag.box(g, 0.46, 0.71, 0.74, dWoodDk, 0.70, 0.355, 0.01);
      for (const dy of [0.16, 0.38, 0.60]) {
        bag.box(g, 0.40, 0.18, 0.03, dWood, 0.70, dy, 0.39);
        bag.box(g, 0.14, 0.022, 0.03, ironM, 0.70, dy, 0.41);
      }
      // 左侧书写学习区：深灰大桌垫 + 摊开双页大教材 + 笔记本 + 笔筒 + 专业折叠长臂护眼台灯
      bag.box(g, 0.76, 0.012, 0.48, padM, -0.50, 0.790, 0.10, 0, 0, 0, false, true);
      bag.box(g, 0.38, 0.026, 0.26, whiteM, -0.52, 0.806, 0.10, 0, 0.06, 0);
      bag.box(g, 0.02, 0.028, 0.26, bag.mat(0x8896a4), -0.52, 0.808, 0.10, 0, 0.06, 0);
      bag.box(g, 0.20, 0.020, 0.24, bag.mat(0xf2e8c8), -0.22, 0.802, 0.16, 0, -0.16, 0);
      bag.cyl(g, 0.044, 0.038, 0.10, 8, ironM, -0.82, 0.835, 0.18);
      // 专业折叠长臂护眼学习台灯（左后角斜探向教材正上方，配银/黄铜精致关节与长条宽幅灯头）
      bag.cyl(g, 0.078, 0.088, 0.028, 10, ironM, -0.82, 0.798, -0.22);
      bag.cyl(g, 0.015, 0.017, 0.34, 6, ironM, -0.84, 0.96, -0.24, 0.10, 0, 0.22);
      bag.cyl(g, 0.026, 0.026, 0.042, 8, brassM, -0.87, 1.12, -0.26, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.014, 0.015, 0.38, 6, ironM, -0.70, 1.25, -0.14, 0.42, 0, -0.82);
      bag.box(g, 0.32, 0.030, 0.076, ironM, -0.52, 1.32, -0.02, 0.08, -0.18, -0.06);
      bag.box(g, 0.28, 0.012, 0.080, brassM, -0.52, 1.335, -0.02, 0.08, -0.18, -0.06);
      bag.box(g, 0.28, 0.016, 0.050, studyLed, -0.52, 1.304, -0.02, 0.08, -0.18, -0.06, false, false);
      addWarmGlowHalo(g, bag, 1.18, 0.82, -0.48, 0.794, 0.06, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffe8a8 });

      // 右侧效率屏幕区：胡桃木增高架 + 27寸超窄边显示器 + 顶部护眼屏幕挂灯 + 机械键盘 + 鼠标 + 6本专业书立 + 保温杯
      bag.box(g, 0.96, 0.04, 0.26, dWoodDk, 0.24, 0.87, -0.24);
      bag.box(g, 0.04, 0.09, 0.24, ironM, -0.20, 0.825, -0.24);
      bag.box(g, 0.04, 0.09, 0.24, ironM,  0.68, 0.825, -0.24);
      bag.box(g, 0.07, 0.22, 0.05, ironM, 0.16, 1.00, -0.28);
      bag.box(g, 0.72, 0.42, 0.042, ironM, 0.16, 1.18, -0.24);
      bag.box(g, 0.67, 0.37, 0.046, scrM, 0.16, 1.18, -0.236, 0, 0, 0, false, false);
      // 顶部护眼屏幕挂灯（Monitor Light Bar）
      bag.box(g, 0.06, 0.04, 0.08, ironM, 0.16, 1.40, -0.24);
      bag.cyl(g, 0.017, 0.017, 0.48, 8, ironM, 0.16, 1.41, -0.19, 0, 0, Math.PI / 2);
      bag.box(g, 0.44, 0.012, 0.022, studyLed, 0.16, 1.394, -0.186, 0, 0, 0, false, false);
      addWarmGlowHalo(g, bag, 0.96, 0.66, 0.16, 0.794, 0.08, { rotX: -Math.PI / 2, opacity: 0.34, color: 0xffecc0 });
      // 机械键盘 + 无线鼠标 + 竖排立书 + 保温杯
      bag.box(g, 0.40, 0.026, 0.15, ironM, 0.12, 0.80, 0.14);
      bag.box(g, 0.36, 0.014, 0.11, whiteM, 0.12, 0.815, 0.14);
      bag.box(g, 0.07, 0.024, 0.11, ironM, 0.42, 0.80, 0.14);
      bag.cyl(g, 0.038, 0.036, 0.14, 8, bag.mat(0x4b789c), 0.56, 0.86, 0.16);
      for (const [bx, col, bh] of [[0.66, 0x3b6c94, 0.25], [0.73, 0x5c8a72, 0.22], [0.80, 0xd8964c, 0.26], [0.87, 0x4c5866, 0.23]]) {
        bag.box(g, 0.058, bh, 0.19, bag.mat(col), bx, 0.79 + bh * 0.5, -0.18);
      }
      // 人体工学网布学习转椅
      const meshChairM = bag.fabricMat(0x424c58, 0.92);
      bag.cyl(g, 0.038, 0.044, 0.34, 8, ironM, 0, 0.21, 0.72);
      bag.cyl(g, 0.26, 0.28, 0.045, 8, ironM, 0, 0.045, 0.72);
      bag.box(g, 0.52, 0.08, 0.48, meshChairM, 0, 0.43, 0.72);
      bag.box(g, 0.48, 0.54, 0.07, meshChairM, 0, 0.74, 0.93, -0.10, 0, 0);
      bag.box(g, 0.05, 0.20, 0.32, ironM, -0.27, 0.56, 0.72);
      bag.box(g, 0.05, 0.20, 0.32, ironM,  0.27, 0.56, 0.72);
      colRadius = { hw: 1.02, hd: 0.80 };
      break;
    }
    case 'gaming_esports_desk': {
      // 2.02m 赛博双屏电竞桌（哑光碳黑钢架桌面 + 后沿氛围灯带 + 34寸带鱼主屏+屏幕挂灯 + 左24寸竖屏 + 侧透三风扇RGB全塔主机 + RGB机械键盘 + 头戴耳机架 + 电竞工学椅）
      const rgbHex = item.color ? resolveCampusColorInt(item.color, 0x46c8f4) : 0x46c8f4;
      const carbonM = bag.mat(0x282f38, { roughness: 0.72, metalness: 0.14 });
      const legIron = bag.mat(0x1e242c, { roughness: 0.62, metalness: 0.32 });
      const deskPad = bag.mat(0x20262e, { roughness: 0.94 });
      const rgbGlow = bag.mat(rgbHex, { emissive: rgbHex, emissiveIntensity: 1.05, noPixelShade: true });
      const rgbWarm = bag.mat(0xffaa48, { emissive: 0xff9228, emissiveIntensity: 0.92, noPixelShade: true });
      const studyLed = bag.mat(0xf4f9ff, { emissive: 0xdceeff, emissiveIntensity: 1.12, noPixelShade: true });
      const glassPC = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.82, metalness: 0.0, transparent: true, opacity: 0.28, noPixelShade: true });

      // 2.02×0.88m 碳纤维质感大桌面 + 硬朗 K 型双钢腿 + 桌后沿氛围灯条
      bag.box(g, 2.02, 0.062, 0.88, carbonM, 0, 0.75, 0);
      bag.box(g, 1.92, 0.022, 0.026, rgbGlow, 0, 0.76, -0.438, 0, 0, 0, false, false);
      for (const lx of [-0.90, 0.90]) {
        bag.box(g, 0.07, 0.055, 0.78, legIron, lx, 0.03, 0);
        bag.box(g, 0.065, 0.72, 0.10, legIron, lx, 0.38, -0.16);
        bag.box(g, 0.055, 0.56, 0.07, legIron, lx, 0.38, 0.12, -0.42, 0, 0);
      }
      bag.box(g, 1.80, 0.065, 0.055, legIron, 0, 0.66, -0.32);
      // XL 电竞全幅桌垫
      bag.box(g, 1.24, 0.012, 0.46, deskPad, -0.14, 0.788, 0.12, 0, 0, 0, false, true);

      // 34寸带鱼主屏 + 24寸左竖副屏（精致深色赛博/代码/雷达界面）
      const mkCyberScr = (w, h, mode) => {
        const tx = makeTextCanvasTexture(bag, w, h, (ctx, W, H) => {
          ctx.fillStyle = '#0f1824';
          ctx.fillRect(0, 0, W, H);
          if (mode === 'ultra') {
            ctx.fillStyle = '#18283a';
            ctx.fillRect(10, 10, 86, H - 20);
            ctx.fillStyle = '#48c8f4';
            for (let i = 0; i < 6; i++) ctx.fillRect(18, 22 + i * 16, 42 + ((i * 23) % 28), 7);
            ctx.strokeStyle = '#48c8f4';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(178, H * 0.52, 34, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = '#ffaa44';
            ctx.beginPath(); ctx.moveTo(114, H - 24); ctx.lineTo(156, H - 52); ctx.lineTo(202, H - 34); ctx.lineTo(246, H - 68); ctx.stroke();
          } else {
            ctx.fillStyle = '#58d8a2';
            for (let i = 0; i < 9; i++) ctx.fillRect(12, 14 + i * 20, 34 + ((i * 31) % 72), 8);
            ctx.fillStyle = '#48c8f4';
            ctx.fillRect(12, H - 28, W - 24, 14);
          }
        });
        return tx
          ? bag.trackMat(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.42, emissive: 0x1c3850, emissiveIntensity: 0.44 }))
          : bag.mat(0x1f3c54);
      };
      const ultraScrM = mkCyberScr(256, 112, 'ultra');
      const vertScrM = mkCyberScr(128, 224, 'vert');
      // 34寸超宽主屏 + 顶部护眼屏幕挂灯
      bag.box(g, 0.08, 0.34, 0.06, legIron, -0.10, 0.96, -0.26);
      bag.box(g, 0.90, 0.40, 0.046, legIron, -0.10, 1.15, -0.22);
      bag.box(g, 0.85, 0.35, 0.052, ultraScrM, -0.10, 1.15, -0.215, 0, 0, 0, false, false);
      bag.box(g, 0.06, 0.04, 0.08, legIron, -0.10, 1.36, -0.22);
      bag.cyl(g, 0.017, 0.017, 0.52, 8, legIron, -0.10, 1.375, -0.17, 0, 0, Math.PI / 2);
      bag.box(g, 0.48, 0.012, 0.022, studyLed, -0.10, 1.36, -0.166, 0, 0, 0, false, false);
      // 左斜 24寸竖屏
      bag.box(g, 0.33, 0.50, 0.046, legIron, -0.74, 1.18, -0.12, 0, 0.36, 0);
      bag.box(g, 0.28, 0.45, 0.052, vertScrM, -0.73, 1.18, -0.115, 0, 0.36, 0, false, false);

      // RGB 背光机械键盘 + 电竞鼠标 + 头戴耳机架 + 桌灯柔光池
      bag.box(g, 0.44, 0.028, 0.15, legIron, -0.18, 0.805, 0.16);
      bag.box(g, 0.40, 0.014, 0.11, rgbGlow, -0.18, 0.820, 0.16, 0, 0, 0, false, false);
      bag.box(g, 0.075, 0.026, 0.11, legIron, 0.20, 0.805, 0.16);
      bag.box(g, 0.03, 0.012, 0.04, rgbGlow, 0.20, 0.818, 0.14, 0, 0, 0, false, false);
      // 左侧耳机支架 + 头戴式电竞耳机
      bag.cyl(g, 0.06, 0.07, 0.02, 8, legIron, -0.84, 0.79, 0.20);
      bag.cyl(g, 0.014, 0.014, 0.24, 6, legIron, -0.84, 0.91, 0.20);
      bag.box(g, 0.14, 0.024, 0.04, legIron, -0.84, 1.03, 0.20);
      bag.cyl(g, 0.044, 0.044, 0.038, 10, rgbGlow, -0.90, 0.94, 0.20, 0, 0, Math.PI / 2);
      bag.cyl(g, 0.044, 0.044, 0.038, 10, rgbGlow, -0.78, 0.94, 0.20, 0, 0, Math.PI / 2);
      // 右端侧透海景房全塔主机（3 枚发光 RGB 风扇 + 发光冷头显卡）
      bag.box(g, 0.26, 0.50, 0.48, legIron, 0.82, 1.03, -0.06);
      bag.box(g, 0.022, 0.43, 0.40, glassPC, 0.685, 1.03, -0.06, 0, 0, 0, false, false);
      for (const [fy, fz, fm] of [[1.16, -0.15, rgbGlow], [1.02, -0.15, rgbGlow], [0.89, -0.15, rgbWarm]]) {
        bag.cyl(g, 0.056, 0.056, 0.02, 10, fm, 0.72, fy, fz, 0, 0, Math.PI / 2, false, false);
      }
      bag.box(g, 0.15, 0.055, 0.28, bag.mat(0x465260), 0.80, 1.00, 0.02);
      bag.box(g, 0.02, 0.018, 0.26, rgbGlow, 0.71, 1.00, 0.02, 0, 0, 0, false, false);
      addWarmGlowHalo(g, bag, 1.45, 0.88, -0.06, 0.792, 0.04, { rotX: -Math.PI / 2, opacity: 0.36, color: rgbHex });

      // 高背电竞工学椅（侧翼护腰 + 头枕 + 主题色饰条）
      const chairM = bag.mat(0x2a313b, { roughness: 0.82 });
      bag.cyl(g, 0.04, 0.048, 0.34, 8, legIron, -0.14, 0.21, 0.74);
      bag.cyl(g, 0.27, 0.29, 0.048, 8, legIron, -0.14, 0.048, 0.74);
      bag.box(g, 0.54, 0.095, 0.50, chairM, -0.14, 0.43, 0.74);
      bag.box(g, 0.50, 0.72, 0.095, chairM, -0.14, 0.82, 0.95, -0.10, 0, 0);
      bag.box(g, 0.06, 0.62, 0.05, rgbGlow, -0.37, 0.80, 0.92, -0.10, 0, 0, false, false);
      bag.box(g, 0.06, 0.62, 0.05, rgbGlow,  0.09, 0.80, 0.92, -0.10, 0, 0, false, false);
      bag.box(g, 0.28, 0.11, 0.06, bag.mat(0x465260), -0.14, 1.09, 0.90);
      colRadius = { hw: 1.04, hd: 0.84 };
      break;
    }
    case 'walnut_executive_desk': {
      // 1.88m 胡桃木质感大书桌（深胡桃实木厚板 + 极简黑钢桌腿 + 整幅胡桃木增高架 + 27寸屏与屏幕挂灯 + 双复古监听音箱 + 黄铜黑臂护眼学习台灯 + 真皮桌垫 + 质感工学椅）
      const walHex = item.color ? resolveCampusColorInt(item.color, 0x6b482e) : 0x6b482e;
      const walM = bag.woodMat(walHex, 0.78);
      const walDk = bag.woodMat(0x482f1d, 0.82);
      const blkSteel = bag.mat(0x262a30, { roughness: 0.58, metalness: 0.34 });
      const leatherPad = bag.fabricMat(0x363230, 0.90);
      const studyLed = bag.mat(0xfff9e8, { emissive: 0xffebc0, emissiveIntensity: 1.16, noPixelShade: true });
      const scrTex = makeTextCanvasTexture(bag, 256, 144, (ctx, W, H) => {
        ctx.fillStyle = '#1c2026';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#2d343e';
        ctx.fillRect(10, 10, 142, H - 20);
        ctx.fillStyle = '#e6b86a';
        for (let i = 0; i < 5; i++) ctx.fillRect(18, 22 + i * 20, 66 + ((i * 29) % 58), 8);
        ctx.fillStyle = '#8aa8c2';
        ctx.fillRect(164, 16, 80, 52);
        ctx.fillStyle = '#c8844c';
        ctx.fillRect(164, 78, 80, 50);
      });
      const scrM = scrTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: scrTex, roughness: 0.44, emissive: 0x26221c, emissiveIntensity: 0.34 }))
        : bag.mat(0x282c32);

      // 1.88×0.86m 深胡桃厚实桌面 + 极简黑钢口字腿
      bag.box(g, 1.88, 0.068, 0.86, walM, 0, 0.75, 0);
      for (const lx of [-0.84, 0.84]) {
        bag.box(g, 0.055, 0.72, 0.055, blkSteel, lx, 0.36, -0.34);
        bag.box(g, 0.055, 0.72, 0.055, blkSteel, lx, 0.36,  0.34);
        bag.box(g, 0.055, 0.045, 0.74, blkSteel, lx, 0.03, 0);
      }
      bag.box(g, 1.70, 0.055, 0.05, blkSteel, 0, 0.67, -0.34);
      // 整幅胡桃木桌搭增高架 + 真皮桌垫
      bag.box(g, 1.18, 0.038, 0.25, walDk, 0.04, 0.875, -0.24);
      bag.box(g, 0.04, 0.09, 0.22, blkSteel, -0.48, 0.828, -0.24);
      bag.box(g, 0.04, 0.09, 0.22, blkSteel,  0.56, 0.828, -0.24);
      bag.box(g, 0.96, 0.012, 0.42, leatherPad, 0.04, 0.790, 0.12, 0, 0, 0, false, true);

      // 27寸质感显示器 + 顶部护眼屏幕挂灯 + 左右胡桃黄铜复古监听音箱
      bag.box(g, 0.07, 0.22, 0.05, blkSteel, 0.04, 1.00, -0.28);
      bag.box(g, 0.74, 0.42, 0.042, blkSteel, 0.04, 1.19, -0.24);
      bag.box(g, 0.69, 0.37, 0.046, scrM, 0.04, 1.19, -0.235, 0, 0, 0, false, false);
      bag.cyl(g, 0.017, 0.017, 0.48, 8, blkSteel, 0.04, 1.415, -0.19, 0, 0, Math.PI / 2);
      bag.box(g, 0.44, 0.012, 0.022, studyLed, 0.04, 1.40, -0.186, 0, 0, 0, false, false);
      for (const [sx, syaw] of [[-0.50, 0.22], [0.58, -0.22]]) {
        bag.box(g, 0.16, 0.26, 0.18, walDk, sx, 1.02, -0.22, 0, syaw, 0);
        bag.cyl(g, 0.052, 0.052, 0.02, 10, brassM, sx + (sx < 0 ? 0.02 : -0.02), 0.98, -0.13, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.028, 0.028, 0.02, 10, blkSteel, sx + (sx < 0 ? 0.02 : -0.02), 1.08, -0.13, Math.PI / 2, 0, 0);
      }
      // 左侧黑金长臂建筑师护眼台灯 + 精装书与咖啡杯
      bag.cyl(g, 0.072, 0.082, 0.025, 10, blkSteel, -0.78, 0.796, -0.12);
      bag.cyl(g, 0.014, 0.016, 0.28, 6, brassM, -0.80, 0.93, -0.13, 0.08, 0, 0.20);
      bag.cyl(g, 0.013, 0.014, 0.32, 6, blkSteel, -0.68, 1.15, -0.04, 0.36, 0, -0.76);
      bag.cyl(g, 0.048, 0.105, 0.13, 10, blkSteel, -0.54, 1.19, 0.04, 0.16, 0, -0.26);
      bag.cyl(g, 0.075, 0.075, 0.015, 10, studyLed, -0.53, 1.14, 0.05, 0.16, 0, -0.26, false, false);
      bag.box(g, 0.26, 0.024, 0.20, whiteM, -0.54, 0.80, 0.16, 0, 0.12, 0);
      bag.box(g, 0.40, 0.026, 0.14, blkSteel, 0.02, 0.802, 0.14);
      bag.box(g, 0.36, 0.012, 0.10, bag.mat(0xd8cbb8), 0.02, 0.816, 0.14);
      bag.box(g, 0.07, 0.024, 0.11, blkSteel, 0.32, 0.802, 0.14);
      bag.cyl(g, 0.042, 0.036, 0.09, 8, blkSteel, 0.74, 0.83, 0.16);
      addWarmGlowHalo(g, bag, 1.38, 0.84, -0.06, 0.794, 0.06, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffda94 });

      // 焦糖皮质/黑钢质感工学转椅
      const seatM = bag.fabricMat(0x7c4f32, 0.88);
      bag.cyl(g, 0.038, 0.044, 0.34, 8, blkSteel, 0, 0.21, 0.72);
      bag.cyl(g, 0.26, 0.28, 0.045, 8, blkSteel, 0, 0.045, 0.72);
      bag.box(g, 0.52, 0.085, 0.48, seatM, 0, 0.43, 0.72);
      bag.box(g, 0.48, 0.54, 0.08, seatM, 0, 0.75, 0.93, -0.10, 0, 0);
      colRadius = { hw: 0.98, hd: 0.80 };
      break;
    }
    case 'l_corner_workstation': {
      // L型超大转角工程师书桌（主翼 1.92×0.76m 贴北墙 + 左翼 0.62×1.16m 向前延伸，形成超大双面学习/绘图/代码环抱工位，右侧留出宽敞入户门通道！）
      const topHex = item.color ? resolveCampusColorInt(item.color, 0x46586a) : 0x46586a;
      const topM = bag.mat(topHex, { roughness: 0.76 });
      const oakAccent = bag.woodMat(0xb68658, 0.84);
      const steelLeg = bag.mat(0x28313c, { roughness: 0.60, metalness: 0.30 });
      const studyLed = bag.mat(0xfffaf0, { emissive: 0xffeec8, emissiveIntensity: 1.16, noPixelShade: true });
      const cadTex = makeTextCanvasTexture(bag, 256, 144, (ctx, W, H) => {
        ctx.fillStyle = '#14263a';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(110,196,244,0.22)';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.strokeStyle = '#68d4ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(32, 84); ctx.quadraticCurveTo(120, 26, 224, 78); ctx.quadraticCurveTo(126, 102, 32, 84);
        ctx.stroke();
      });
      const cadM = cadTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: cadTex, roughness: 0.44, emissive: 0x1b3c58, emissiveIntensity: 0.40 }))
        : bag.mat(0x244a6a);

      // 主桌面（贴北墙 z:-0.44..+0.32）+ 左侧转角延展翼桌面（z:+0.32..+1.12 零重叠严丝合缝拼接！）+ 工业钢架腿
      bag.box(g, 1.80, 0.064, 0.76, topM, 0.02, 0.75, -0.06);
      bag.box(g, 0.58, 0.064, 0.80, oakAccent, -0.59, 0.75, 0.72);
      for (const [lx, lz] of [[-0.84, -0.38], [0.88, -0.38], [0.88, 0.26], [-0.84, 1.08], [-0.34, 1.08]]) {
        bag.box(g, 0.055, 0.72, 0.055, steelLeg, lx, 0.36, lz);
      }
      bag.box(g, 1.68, 0.055, 0.05, steelLeg, 0.02, 0.66, -0.38);

      // 主翼：27寸 CAD 翼型屏 + 屏幕挂灯 + 铝支架笔记本 + 机械键盘
      bag.box(g, 0.07, 0.28, 0.05, steelLeg, 0.16, 0.92, -0.32);
      bag.box(g, 0.74, 0.42, 0.044, steelLeg, 0.16, 1.14, -0.28);
      bag.box(g, 0.69, 0.37, 0.048, cadM, 0.16, 1.14, -0.275, 0, 0, 0, false, false);
      bag.cyl(g, 0.017, 0.017, 0.48, 8, steelLeg, 0.16, 1.365, -0.23, 0, 0, Math.PI / 2);
      bag.box(g, 0.44, 0.012, 0.022, studyLed, 0.16, 1.35, -0.226, 0, 0, 0, false, false);
      // 右侧笔记本支架 + 键盘鼠标
      bag.box(g, 0.30, 0.016, 0.22, steelM, 0.68, 0.83, -0.14, 0.18, -0.25, 0);
      bag.box(g, 0.30, 0.20, 0.016, steelM, 0.71, 0.93, -0.24, -0.18, -0.25, 0);
      bag.box(g, 0.42, 0.026, 0.15, steelLeg, 0.14, 0.798, 0.10);
      bag.box(g, 0.38, 0.012, 0.11, bag.mat(0xdce6f0), 0.14, 0.812, 0.10);
      bag.box(g, 0.07, 0.024, 0.11, steelLeg, 0.44, 0.798, 0.10);

      // 左转角副翼：宽大 A3 绿色切割垫 + 工程图纸与丁字尺 + 折叠长臂护眼台灯 + 教材立书
      bag.box(g, 0.44, 0.012, 0.56, bag.mat(0x3a6c5a, { roughness: 0.90 }), -0.59, 0.788, 0.62, 0, 0, 0, false, true);
      bag.box(g, 0.32, 0.016, 0.40, whiteM, -0.58, 0.798, 0.62, 0, 0.08, 0);
      bag.box(g, 0.03, 0.014, 0.36, brassM, -0.46, 0.808, 0.64, 0, -0.10, 0);
      // 折叠长臂护眼台灯（照亮整个左转角读写翼！）
      bag.cyl(g, 0.072, 0.080, 0.026, 10, steelLeg, -0.76, 0.796, 0.16);
      bag.cyl(g, 0.014, 0.016, 0.30, 6, steelLeg, -0.76, 0.94, 0.16, 0.22, 0, -0.14);
      bag.cyl(g, 0.022, 0.022, 0.036, 8, brassM, -0.74, 1.09, 0.22, 0, 0, Math.PI / 2);
      bag.cyl(g, 0.013, 0.014, 0.34, 6, steelLeg, -0.68, 1.18, 0.36, 0.58, 0, -0.35);
      bag.box(g, 0.072, 0.028, 0.26, steelLeg, -0.60, 1.26, 0.50, 0.08, 0.10, 0.06);
      bag.box(g, 0.048, 0.014, 0.22, studyLed, -0.60, 1.245, 0.50, 0.08, 0.10, 0.06, false, false);
      for (const [bz, col] of [[0.94, 0x2b6ea2], [1.01, 0xd88844], [1.07, 0x526478]]) {
        bag.box(g, 0.22, 0.20, 0.055, bag.mat(col), -0.68, 0.88, bz);
      }
      addWarmGlowHalo(g, bag, 1.25, 1.15, -0.18, 0.794, 0.24, { rotX: -Math.PI / 2, opacity: 0.36, color: 0xffe8b0 });

      // L型转角内侧人体工学网布椅
      const engChair = bag.fabricMat(0x3a4654, 0.90);
      bag.cyl(g, 0.038, 0.044, 0.34, 8, steelLeg, 0.20, 0.21, 0.68);
      bag.cyl(g, 0.26, 0.28, 0.045, 8, steelLeg, 0.20, 0.045, 0.68);
      bag.box(g, 0.52, 0.085, 0.48, engChair, 0.20, 0.43, 0.68);
      bag.box(g, 0.48, 0.56, 0.075, engChair, 0.20, 0.75, 0.89, -0.10, 0, 0);
      colRadius = { hw: 0.98, hd: 0.96 };
      break;
    }
    case 'bay_window_nook': {
      // 治愈系飘窗阅读榻（三格木书柜座箱 + 奶油厚软垫 + 三抱枕与搭毯 + 茶盘书本 + 侧柱阅读暖灯与光晕）
      const nWood = bag.woodMat(0xc49462, 0.84);
      const nWoodDk = bag.woodMat(0x885d38, 0.86);
      const padHex = item.color ? resolveCampusColorInt(item.color, 0xefe4d2) : 0xefe4d2;
      const padM = bag.fabricMat(padHex, 0.95);
      const pilA = bag.fabricMat(0xd48566, 0.94);
      const pilB = bag.fabricMat(0x7c9c88, 0.94);
      const throwM = bag.fabricMat(0xe2b878, 0.94);
      const lampM = bag.mat(0xfff1cc, { emissive: 0xffca68, emissiveIntensity: 0.96, noPixelShade: true });
      // 座箱主体 + 三格开放藏书区
      bag.box(g, 2.04, 0.36, 0.82, nWood, 0, 0.20, 0);
      bag.box(g, 2.08, 0.05, 0.86, nWoodDk, 0, 0.40, 0);
      bag.box(g, 1.92, 0.26, 0.04, nWoodDk, 0, 0.20, 0.39);
      const cubbyBookCols = [0x4c7ea2, 0xd4725a, 0xe2b452, 0x5c966e, 0x907cb4, 0xe8ded0];
      for (let i = 0; i < 6; i++) {
        bag.box(g, 0.08, 0.20, 0.14, bag.mat(cubbyBookCols[i]), -0.72 + i * 0.28, 0.18, 0.38, 0, 0, i % 2 ? 0.08 : -0.05);
      }
      // 两侧低矮围栏扶手 + 背后靠垫围沿
      bag.box(g, 0.08, 0.44, 0.84, nWood, -0.99, 0.62, 0);
      bag.box(g, 0.08, 0.44, 0.84, nWood,  0.99, 0.62, 0);
      bag.box(g, 2.04, 0.34, 0.07, nWood, 0, 0.58, -0.38);
      // 厚实软垫 + 搭毯 + 3 个蓬松抱枕
      bag.box(g, 1.90, 0.12, 0.76, padM, 0, 0.47, 0.02);
      bag.box(g, 0.56, 0.045, 0.78, throwM, 0.54, 0.54, 0.04, 0, 0.06, 0);
      bag.box(g, 0.54, 0.28, 0.045, throwM, 0.54, 0.39, 0.42);
      bag.box(g, 0.36, 0.32, 0.18, pilA, -0.72, 0.68, -0.16, 0.22, 0.26, 0);
      bag.box(g, 0.34, 0.30, 0.16, pilB, -0.44, 0.67, -0.22, 0.18, 0.08, 0);
      bag.box(g, 0.36, 0.30, 0.16, padM,  0.66, 0.67, -0.18, 0.20, -0.24, 0);
      // 软垫一侧木托盘（热茶杯 + 摊开小说）
      bag.box(g, 0.38, 0.025, 0.28, nWoodDk, 0.44, 0.548, 0.12);
      bag.cyl(g, 0.042, 0.036, 0.08, 8, whiteM, 0.35, 0.59, 0.10);
      bag.box(g, 0.18, 0.024, 0.22, bag.mat(0x5288a8), 0.52, 0.57, 0.12, 0, 0.16, 0);
      // 左侧扶手黄铜阅读壁灯 + 温暖阅读光晕
      bag.cyl(g, 0.018, 0.020, 0.48, 6, brassM, -0.96, 1.06, -0.24);
      bag.cyl(g, 0.068, 0.12, 0.15, 10, lampM, -0.90, 1.32, -0.20, 0, 0, -0.18, false, false);
      addWarmGlowHalo(g, bag, 1.25, 0.92, -0.52, 0.54, -0.02, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffc864 });
      colRadius = { hw: 1.08, hd: 0.48 };
      break;
    }
    case 'hearth_fireplace': {
      // 壁炉书香壁龛（奶油石材壁炉框 + 暖木壁炉台 + 温暖炭火与发光柴薪 + 炉前地板火光晕 + 台面挂画/复古座钟/暖烛/垂吊绿萝）
      const stoneCream = bag.mat(0xf0e8da, { roughness: 0.86 });
      const stoneShade = bag.mat(0xd8cebe, { roughness: 0.88 });
      const mantleWood = bag.woodMat(0x885c38, 0.84);
      const fireboxM = bag.mat(0x28262a, { roughness: 0.94 });
      const emberM = bag.mat(0xff9c42, { emissive: 0xff6e24, emissiveIntensity: 1.15, noPixelShade: true });
      const flameM = bag.mat(0xffe896, { emissive: 0xffb83c, emissiveIntensity: 1.20, noPixelShade: true });
      // 底座踏石 + 左右石柱 + 上横额 + 实木壁炉台面
      bag.box(g, 1.72, 0.09, 0.62, stoneShade, 0, 0.045, 0.03);
      bag.box(g, 0.36, 1.04, 0.50, stoneCream, -0.62, 0.61, 0);
      bag.box(g, 0.36, 1.04, 0.50, stoneCream,  0.62, 0.61, 0);
      bag.box(g, 1.60, 0.26, 0.50, stoneCream, 0, 1.00, 0);
      bag.box(g, 0.92, 0.80, 0.38, fireboxM, 0, 0.49, -0.05);
      bag.box(g, 1.76, 0.085, 0.58, mantleWood, 0, 1.16, 0.02);
      // 炉膛内柴薪 + 暖红炭床 + 层次火苗
      bag.cyl(g, 0.055, 0.06, 0.54, 7, mantleWood, 0, 0.16, 0.02, 0, 0.14, Math.PI / 2);
      bag.cyl(g, 0.05, 0.055, 0.48, 7, mantleWood, 0.04, 0.23, -0.02, 0, -0.35, Math.PI / 2);
      bag.box(g, 0.56, 0.06, 0.26, emberM, 0, 0.13, 0.02, 0, 0, 0, false, false);
      bag.box(g, 0.16, 0.26, 0.12, emberM, -0.10, 0.34, 0.03, 0, 0.25, 0.10, false, false);
      bag.box(g, 0.18, 0.32, 0.12, flameM,  0.04, 0.37, 0.04, 0, -0.18, -0.08, false, false);
      bag.box(g, 0.12, 0.22, 0.10, flameM,  0.17, 0.31, 0.02, 0, 0.12, 0.06, false, false);
      // 炉膛内外双层暖橙火光晕（零动态光源、温馨氛围爆棚！）
      addWarmGlowHalo(g, bag, 1.75, 1.25, 0, 0.016, 0.72, { rotX: -Math.PI / 2, opacity: 0.46, color: 0xffa648 });
      addWarmGlowHalo(g, bag, 1.05, 0.82, 0, 0.42, 0.18, { opacity: 0.46, color: 0xffa648 });
      // 壁炉台面精装摆设：暖风景油画框 + 黄铜座钟 + 3 支发光香薰蜡烛 + 垂吊绿萝
      bag.box(g, 0.62, 0.48, 0.04, mantleWood, -0.06, 1.44, -0.12, -0.08, 0, 0);
      bag.box(g, 0.52, 0.38, 0.045, bag.mat(0xd8b482), -0.06, 1.44, -0.11, -0.08, 0, 0);
      bag.box(g, 0.52, 0.16, 0.05, bag.mat(0x6e9868), -0.06, 1.33, -0.105, -0.08, 0, 0);
      bag.cyl(g, 0.095, 0.095, 0.05, 10, brassM, 0.44, 1.30, -0.04, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.075, 0.075, 0.055, 10, whiteM, 0.44, 1.30, -0.035, Math.PI / 2, 0, 0);
      for (const [cx, ch, cz] of [[-0.56, 0.18, 0.06], [-0.46, 0.13, 0.12], [-0.64, 0.11, 0.13]]) {
        bag.cyl(g, 0.032, 0.034, ch, 8, whiteM, cx, 1.20 + ch * 0.5, cz);
        bag.box(g, 0.024, 0.042, 0.024, flameM, cx, 1.22 + ch, cz, 0, 0.4, 0, false, false);
      }
      bag.cyl(g, 0.09, 0.07, 0.12, 8, bag.mat(0xc87452), 0.68, 1.26, 0.04);
      const fIvyGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.11, 1));
      const fIvyM = bag.mat(0x529a58, { roughness: 0.88 });
      for (const [ix, iy, iz, sc] of [[0.68, 1.36, 0.04, 1.0], [0.76, 1.24, 0.16, 0.78], [0.80, 1.08, 0.22, 0.64]]) {
        const im = new THREE.Mesh(fIvyGeo, fIvyM);
        im.position.set(ix, iy, iz);
        im.scale.setScalar(sc);
        g.add(im);
      }
      colRadius = { hw: 0.88, hd: 0.36 };
      break;
    }
    case 'tea_chabudai': {
      // 京都和风矮茶席（编织茶席垫 + 杉木矮几 + 铸铁急须茶壶/抹茶碗/和菓子盘 + 发光和纸灯笼 + 双厚坐垫）
      const cedarM = bag.woodMat(0xb88450, 0.84);
      const cedarDk = bag.woodMat(0x744d2d, 0.86);
      const zabHex = item.color ? resolveCampusColorInt(item.color, 0x5c7c72) : 0x5c7c72;
      const zabM = bag.fabricMat(zabHex, 0.95);
      const washiM = bag.mat(0xfff0c8, { emissive: 0xffc054, emissiveIntensity: 0.96, noPixelShade: true });
      // 编织席面底垫 + 矮茶几
      bag.box(g, 1.96, 0.022, 1.28, bag.fabricMat(0xd4c69e, 0.95), 0, 0.012, 0, 0, 0, 0, false, true);
      bag.box(g, 1.12, 0.055, 0.82, cedarM, 0, 0.34, 0);
      for (const lx of [-0.46, 0.46]) {
        for (const lz of [-0.30, 0.30]) {
          bag.box(g, 0.07, 0.32, 0.07, cedarDk, lx, 0.16, lz);
        }
      }
      // 铸铁茶壶 + 双青瓷抹茶碗 + 和菓子木碟 + 迷你和纸桌灯
      bag.cyl(g, 0.10, 0.12, 0.11, 10, darkM, -0.22, 0.425, 0.04);
      bag.cyl(g, 0.055, 0.048, 0.065, 8, bag.mat(0x6e9e82), 0.08, 0.40, 0.16);
      bag.cyl(g, 0.055, 0.048, 0.065, 8, bag.mat(0x6e9e82), 0.08, 0.40, -0.14);
      bag.box(g, 0.24, 0.02, 0.16, cedarDk, 0.26, 0.38, 0.02);
      bag.cyl(g, 0.04, 0.04, 0.032, 8, bag.mat(0xf2a6ba), 0.22, 0.405, 0.02);
      bag.cyl(g, 0.04, 0.04, 0.032, 8, bag.mat(0x90ba74), 0.31, 0.405, 0.02);
      // 迷你和纸座灯 + 温柔桌面暖光晕
      bag.box(g, 0.14, 0.025, 0.14, cedarDk, -0.34, 0.385, -0.22);
      bag.box(g, 0.12, 0.22, 0.12, washiM, -0.34, 0.505, -0.22, 0, 0, 0, false, false);
      bag.box(g, 0.14, 0.02, 0.14, cedarDk, -0.34, 0.62, -0.22);
      addWarmGlowHalo(g, bag, 1.18, 0.92, -0.06, 0.378, -0.04, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffc05c });
      // 左右双厚蒲团坐垫（可交互入座）
      for (const sx of [-0.82, 0.82]) {
        bag.box(g, 0.52, 0.11, 0.52, zabM, sx, 0.075, 0, 0, sx < 0 ? 0.06 : -0.06, 0);
        bag.box(g, 0.42, 0.03, 0.42, bag.fabricMat(0xefe5d2, 0.96), sx, 0.132, 0, 0, sx < 0 ? 0.06 : -0.06, 0);
      }
      colRadius = { hw: 1.05, hd: 0.62 };
      break;
    }
    case 'vanity_mirror': {
      // 法式奶油圆镜梳妆台（奶油雕线双抽台 + 发光柔光大圆镜 + 香水/首饰盘/郁金香花瓶 + 丝绒圆凳）
      const creamM = bag.mat(0xf4ece0, { roughness: 0.84 });
      const oakTrim = bag.woodMat(0xc89a6a, 0.84);
      const velHex = item.color ? resolveCampusColorInt(item.color, 0xe4b2ba) : 0xe4b2ba;
      const velvetM = bag.fabricMat(velHex, 0.94);
      const ringGlow = bag.mat(0xfff5d8, { emissive: 0xffd27c, emissiveIntensity: 1.05, noPixelShade: true });
      const mirGlass = bag.mat(0xdcecf6, { roughness: 0.25, metalness: 0.22, noPixelShade: true });
      // 桌腿 + 奶油双抽柜体 + 暖橡木桌沿
      for (const lx of [-0.54, 0.54]) {
        for (const lz of [-0.22, 0.22]) bag.cyl(g, 0.026, 0.018, 0.72, 6, oakTrim, lx, 0.36, lz);
      }
      bag.box(g, 1.24, 0.18, 0.54, creamM, 0, 0.67, 0);
      bag.box(g, 1.28, 0.045, 0.58, oakTrim, 0, 0.77, 0);
      for (const dx of [-0.30, 0.30]) {
        bag.box(g, 0.52, 0.13, 0.025, whiteM, dx, 0.67, 0.28);
        bag.cyl(g, 0.022, 0.022, 0.03, 8, brassM, dx, 0.67, 0.30, Math.PI / 2, 0, 0);
      }
      // 发光法式大圆镜（外暖金光环 + 镜面 + 底部黄铜托座）
      bag.box(g, 0.24, 0.06, 0.08, brassM, 0, 0.82, -0.18);
      bag.cyl(g, 0.34, 0.34, 0.045, 18, ringGlow, 0, 1.18, -0.18, Math.PI / 2, 0, 0, false, false);
      bag.cyl(g, 0.295, 0.295, 0.052, 18, mirGlass, 0, 1.18, -0.175, Math.PI / 2, 0, 0, false, false);
      addWarmGlowHalo(g, bag, 1.24, 0.86, 0, 0.80, 0.02, { rotX: -Math.PI / 2, opacity: 0.40, color: 0xffd284 });
      // 桌面香水瓶 + 刷具杯 + 粉郁金香小瓶
      bag.box(g, 0.075, 0.11, 0.055, bag.mat(0xf0b8c8), -0.42, 0.85, -0.06);
      bag.cyl(g, 0.022, 0.022, 0.04, 8, brassM, -0.42, 0.92, -0.06);
      bag.box(g, 0.065, 0.09, 0.05, bag.mat(0xf2d288), -0.32, 0.84, 0.04);
      bag.cyl(g, 0.042, 0.038, 0.09, 8, whiteM, 0.36, 0.84, -0.06);
      bag.cyl(g, 0.038, 0.046, 0.13, 8, whiteM, 0.48, 0.86, 0.06);
      bag.box(g, 0.055, 0.055, 0.055, bag.mat(0xf28ea6), 0.48, 0.98, 0.06, 0.2, 0.4, 0);
      // 丝绒圆凳（可入座）
      bag.cyl(g, 0.22, 0.22, 0.14, 14, velvetM, 0, 0.42, 0.58);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        bag.cyl(g, 0.018, 0.014, 0.36, 6, brassM, Math.cos(a) * 0.15, 0.18, 0.58 + Math.sin(a) * 0.15);
      }
      colRadius = { hw: 0.68, hd: 0.56 };
      break;
    }
    case 'plant_sun_shelf': {
      // 森系阶梯绿植花架（三层人字原木花架 + 垂吊绿萝/龟背竹/红陶多肉/玻璃生态瓶/黄铜浇水壶 + 顶杆暖星灯）
      const sWood = bag.woodMat(0xc29260, 0.84);
      const sWoodDk = bag.woodMat(0x885e38, 0.86);
      const leaf1 = bag.mat(0x4c9454, { roughness: 0.88 });
      const leaf2 = bag.mat(0x68ab5e, { roughness: 0.88 });
      const terraM = bag.mat(0xc87452, { roughness: 0.88 });
      const bulbM = bag.mat(0xfff2c6, { emissive: 0xffcc68, emissiveIntensity: 1.0, noPixelShade: true });
      // A 字双侧立柱 + 三层木搁板 + 顶部挂杆
      for (const sx of [-0.58, 0.58]) {
        bag.box(g, 0.05, 1.54, 0.05, sWoodDk, sx, 0.77, -0.14, 0.08, 0, 0);
        bag.box(g, 0.05, 1.54, 0.05, sWoodDk, sx, 0.77,  0.14, -0.08, 0, 0);
      }
      bag.box(g, 1.24, 0.045, 0.40, sWood, 0, 0.24, 0);
      bag.box(g, 1.22, 0.045, 0.34, sWood, 0, 0.76, 0);
      bag.box(g, 1.18, 0.045, 0.26, sWood, 0, 1.24, 0);
      bag.cyl(g, 0.018, 0.018, 1.22, 6, sWoodDk, 0, 1.54, 0, 0, 0, Math.PI / 2);
      // 顶杆 5 颗微光暖灯泡
      for (let i = 0; i < 5; i++) {
        bag.box(g, 0.042, 0.042, 0.042, bulbM, -0.44 + i * 0.22, 1.48, 0.02, 0, 0.5, 0, false, false);
      }
      const pGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.14, 1));
      const addPotBush = (px, py, pz, rPot, hPot, potMat, leafMat, sc = 1.0) => {
        bag.cyl(g, rPot, rPot * 0.76, hPot, 8, potMat, px, py + hPot * 0.5, pz);
        const lm = new THREE.Mesh(pGeo, leafMat);
        lm.position.set(px, py + hPot + 0.09 * sc, pz);
        lm.scale.set(sc * 1.05, sc * 0.88, sc * 1.05);
        lm.castShadow = true;
        lm.receiveShadow = false;
        g.add(lm);
      };
      // 顶层垂吊绿萝（左右垂藤）+ 中间花盆
      addPotBush(-0.36, 1.26, 0, 0.09, 0.14, whiteM, leaf2, 0.92);
      addPotBush( 0.04, 1.26, 0, 0.08, 0.12, terraM, leaf1, 0.82);
      addPotBush( 0.38, 1.26, 0, 0.09, 0.14, bag.mat(0x88a898), leaf2, 0.92);
      for (const [vx, vy, vz, vsc] of [[-0.46, 1.16, 0.10, 0.56], [-0.50, 0.98, 0.13, 0.48], [0.46, 1.14, 0.10, 0.56], [0.50, 0.96, 0.13, 0.46]]) {
        const vm = new THREE.Mesh(pGeo, leaf2);
        vm.position.set(vx, vy, vz);
        vm.scale.setScalar(vsc);
        vm.receiveShadow = false;
        g.add(vm);
      }
      // 中层龟背竹 + 多肉 + 玻璃生态罩
      addPotBush(-0.34, 0.78, 0.02, 0.11, 0.16, terraM, leaf1, 1.08);
      addPotBush( 0.04, 0.78, 0.02, 0.08, 0.11, whiteM, leaf2, 0.74);
      bag.cyl(g, 0.10, 0.11, 0.03, 10, sWoodDk, 0.36, 0.80, 0.02);
      bag.cyl(g, 0.085, 0.085, 0.16, 10, bag.mat(0xc0e4f6, { transparent: true, opacity: 0.34, noPixelShade: true }), 0.36, 0.90, 0.02, 0, 0, 0, false, false);
      const miniM = new THREE.Mesh(pGeo, leaf1);
      miniM.position.set(0.36, 0.87, 0.02);
      miniM.scale.setScalar(0.42);
      g.add(miniM);
      // 底层编织盆栽 + 黄铜长嘴浇水壶
      addPotBush(-0.28, 0.26, 0.02, 0.15, 0.22, bag.mat(0xd8b47c), leaf1, 1.24);
      bag.cyl(g, 0.08, 0.095, 0.16, 10, brassM, 0.28, 0.35, 0.04);
      bag.cyl(g, 0.015, 0.022, 0.20, 6, brassM, 0.42, 0.40, 0.04, 0, 0, -0.78);
      colRadius = { hw: 0.66, hd: 0.28 };
      break;
    }
    case 'cozy_armchair': {
      // 中古实木背框软糯单人沙发（背靠南墙面朝室内茶几/书桌/床/入户门，360°背面带实木横撑与搭毯，一眼可辨前后朝向！）
      const chairHex = item.color ? resolveCampusColorInt(item.color, 0xefe3d2) : 0xefe3d2;
      const chairM = bag.fabricMat(chairHex, 0.95);
      const throwM = bag.fabricMat(0xd48562, 0.94);
      const pilM = bag.fabricMat(0x7c9c88, 0.94);
      const cWoodDk = bag.woodMat(0x6e4a2e, 0.86);
      const cWoodMid = bag.woodMat(0x9b6e46, 0.84);
      // 四只实木锥腿 + 实木外露围框与后背木横梁（从后方 3/4 视角也能清晰看出精致家具背面结构！）
      for (const lx of [-0.36, 0.36]) {
        for (const lz of [-0.32, 0.32]) bag.cyl(g, 0.028, 0.020, 0.22, 6, cWoodDk, lx, 0.11, lz);
      }
      bag.box(g, 0.90, 0.06, 0.82, cWoodDk, 0, 0.21, 0);
      bag.box(g, 0.86, 0.22, 0.80, chairM, 0, 0.33, 0.01);
      // 略矮通透的中古微倾靠背（高至 0.82m，不遮挡前方茶几与抱枕）+ 背面实木竖撑与横梁
      bag.box(g, 0.80, 0.46, 0.18, chairM, 0, 0.60, -0.32, -0.14, 0, 0);
      bag.box(g, 0.86, 0.055, 0.045, cWoodMid, 0, 0.79, -0.43, -0.14, 0, 0);
      bag.box(g, 0.84, 0.045, 0.04, cWoodDk, 0, 0.46, -0.41);
      for (const bx of [-0.34, 0.34]) {
        bag.box(g, 0.055, 0.60, 0.055, cWoodDk, bx, 0.50, -0.40, -0.10, 0, 0);
      }
      // 双侧圆润实木扶手包布
      bag.box(g, 0.14, 0.32, 0.78, chairM, -0.40, 0.46, 0);
      bag.box(g, 0.14, 0.32, 0.78, chairM,  0.40, 0.46, 0);
      bag.box(g, 0.15, 0.036, 0.78, cWoodMid, -0.40, 0.635, 0);
      bag.box(g, 0.15, 0.036, 0.78, cWoodMid,  0.40, 0.635, 0);
      // 搭在左侧（面北时朝东南主视角！）的暖橘针织毯 + 清晰露出的鼠尾草绿靠枕
      bag.box(g, 0.18, 0.04, 0.44, throwM, -0.40, 0.66, 0.04, 0, -0.06, 0);
      bag.box(g, 0.045, 0.30, 0.42, throwM, -0.49, 0.49, 0.04);
      bag.box(g, 0.36, 0.30, 0.15, pilM, 0.04, 0.57, -0.16, 0.22, -0.14, 0);
      colRadius = { hw: 0.48, hd: 0.46 };
      break;
    }
    case 'mini_kitchen_bar': {
      // 《呓语小镇》灵魂个人烘焙茶饮角（奶油木纹下柜 + 暖橡木台面 + 复古小烤箱/电水壶/饼干罐 + 上方暖灯挂架与彩色马克杯 + 小迷迭香盆栽）
      const kWood = bag.woodMat(0xc49462, 0.84);
      const kWoodDk = bag.woodMat(0x885d38, 0.86);
      const creamCab = bag.mat(0xf2eadc, { roughness: 0.86 });
      const pastelMint = bag.mat(0x8ab8a4, { roughness: 0.65 });
      const ledWarm = bag.mat(0xfff2c6, { emissive: 0xffc862, emissiveIntensity: 1.0, noPixelShade: true });
      // 下柜主体 + 三格奶油雕线门 + 暖橡木厚台面
      bag.box(g, 1.66, 0.82, 0.62, creamCab, 0, 0.43, 0);
      bag.box(g, 1.72, 0.065, 0.68, kWood, 0, 0.87, 0.02);
      for (const dx of [-0.52, 0, 0.52]) {
        bag.box(g, 0.46, 0.54, 0.03, whiteM, dx, 0.38, 0.315);
        bag.box(g, 0.46, 0.16, 0.03, whiteM, dx, 0.74, 0.315);
        bag.cyl(g, 0.018, 0.018, 0.03, 6, brassM, dx, 0.74, 0.335, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.018, 0.018, 0.03, 6, brassM, dx + 0.14, 0.48, 0.335, Math.PI / 2, 0, 0);
      }
      // 台面左侧：薄荷绿复古小烤箱（发光暖灯烤面包窗口！）
      bag.box(g, 0.44, 0.28, 0.32, pastelMint, -0.54, 1.04, -0.04);
      bag.box(g, 0.28, 0.14, 0.03, ledWarm, -0.58, 1.05, 0.125, 0, 0, 0, false, false);
      bag.cyl(g, 0.022, 0.022, 0.025, 8, brassM, -0.38, 1.09, 0.125, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.022, 0.022, 0.025, 8, brassM, -0.38, 1.01, 0.125, Math.PI / 2, 0, 0);
      // 台面中央：鹅颈电水壶 + 叠放小盘 + 木砧板与牛角面包
      bag.cyl(g, 0.09, 0.11, 0.20, 10, whiteM, -0.04, 1.00, -0.06);
      bag.box(g, 0.28, 0.022, 0.20, kWoodDk, 0.28, 0.915, 0.06);
      bag.box(g, 0.14, 0.065, 0.08, bag.mat(0xdc9a4c), 0.28, 0.955, 0.06, 0, 0.35, 0);
      // 右侧玻璃饼干罐 + 小香草盆栽
      bag.cyl(g, 0.075, 0.075, 0.16, 10, bag.mat(0xd8c094), 0.58, 0.98, -0.06);
      bag.cyl(g, 0.078, 0.078, 0.03, 10, kWoodDk, 0.58, 1.07, -0.06);
      bag.cyl(g, 0.065, 0.052, 0.10, 8, bag.mat(0xc87452), 0.68, 0.95, 0.14);
      const herb = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.085, 1)), bag.mat(0x5aa25e));
      herb.position.set(0.68, 1.05, 0.14);
      g.add(herb);
      // 上方悬浮木搁板 + 隐藏暖光灯带 + 挂杆 4 只彩色马克杯 + 罐子
      bag.box(g, 1.56, 0.045, 0.22, kWood, 0, 1.62, -0.22);
      bag.box(g, 1.44, 0.018, 0.024, ledWarm, 0, 1.585, -0.15, 0, 0, 0, false, false);
      bag.cyl(g, 0.012, 0.012, 1.38, 6, brassM, 0, 1.48, -0.18, 0, 0, Math.PI / 2);
      const mugCols = [0xe8a298, 0xf2d278, 0x82b29a, 0x82acc8];
      for (let i = 0; i < 4; i++) {
        bag.cyl(g, 0.044, 0.040, 0.085, 8, bag.mat(mugCols[i]), -0.45 + i * 0.30, 1.42, -0.18);
      }
      for (const [jx, col] of [[-0.52, 0x72a286], [-0.18, 0xe4aa62], [0.18, 0xf2ead8], [0.52, 0xd87c68]]) {
        bag.cyl(g, 0.062, 0.062, 0.15, 8, bag.mat(col), jx, 1.72, -0.22);
      }
      addWarmGlowHalo(g, bag, 1.68, 0.88, 0, 0.91, 0.02, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffc864 });
      colRadius = { hw: 0.88, hd: 0.38 };
      break;
    }
    case 'plushie_basket': {
      // 《动物之森》毛绒玩偶收纳篮（藤编圆篮 + 卷毯 + 泰迪小熊 & 垂耳兔玩偶 + 侧边精装绘本堆）
      const wickerM = bag.mat(0xc89a64, { roughness: 0.92 });
      const wickerDk = bag.mat(0x9a7042, { roughness: 0.92 });
      const bearM = bag.fabricMat(0xb87c4a, 0.95);
      const bunnyM = bag.fabricMat(0xf4ece2, 0.95);
      bag.cyl(g, 0.34, 0.28, 0.36, 12, wickerM, -0.06, 0.18, 0);
      bag.cyl(g, 0.35, 0.35, 0.04, 12, wickerDk, -0.06, 0.36, 0);
      // 篮内卷放的莫兰迪毛毯
      bag.cyl(g, 0.09, 0.09, 0.34, 8, bag.fabricMat(0xe6b4a4, 0.95), -0.20, 0.38, 0.06, 0.25, 0, 0.35);
      bag.cyl(g, 0.085, 0.085, 0.32, 8, bag.fabricMat(0x88a898, 0.95), -0.14, 0.40, -0.12, -0.22, 0, 0.25);
      // 探头的像素泰迪小熊（圆耳 + 奶油小嘴 + 红蝴蝶结）
      bag.box(g, 0.18, 0.18, 0.16, bearM, 0.04, 0.45, 0.06, 0, -0.2, 0);
      bag.box(g, 0.06, 0.06, 0.04, bearM, -0.03, 0.55, 0.05);
      bag.box(g, 0.06, 0.06, 0.04, bearM,  0.11, 0.55, 0.07);
      bag.box(g, 0.08, 0.06, 0.04, bunnyM, 0.05, 0.42, 0.15);
      bag.box(g, 0.09, 0.04, 0.04, bag.mat(0xd45858), 0.05, 0.35, 0.14);
      // 旁边的奶油垂耳兔玩偶
      bag.box(g, 0.14, 0.16, 0.14, bunnyM, -0.04, 0.43, -0.10, 0, 0.25, 0);
      bag.box(g, 0.04, 0.15, 0.035, bunnyM, -0.11, 0.48, -0.10, 0, 0, 0.32);
      bag.box(g, 0.04, 0.15, 0.035, bunnyM,  0.03, 0.48, -0.10, 0, 0, -0.32);
      // 篮外侧叠放 3 本彩色绘本
      for (const [by, col, rotY] of [[0.03, 0x5c8eb2, 0.12], [0.08, 0xe4b252, -0.08], [0.13, 0xd87664, 0.22]]) {
        bag.box(g, 0.28, 0.048, 0.22, bag.mat(col), 0.38, by, 0.12, 0, rotY, 0);
      }
      colRadius = { hw: 0.56, hd: 0.44 };
      break;
    }
    case 'book_stack_pouf': {
      // 针织圆坐墩 + 温馨读物堆与发光香薰烛（可入座的小确幸角落！）
      const pHex = item.color ? resolveCampusColorInt(item.color, 0xdca478) : 0xdca478;
      const poufM = bag.fabricMat(pHex, 0.95);
      const candleFlame = bag.mat(0xfff0b2, { emissive: 0xffc658, emissiveIntensity: 1.08, noPixelShade: true });
      bag.cyl(g, 0.34, 0.36, 0.28, 14, poufM, -0.16, 0.15, 0);
      bag.cyl(g, 0.30, 0.30, 0.04, 14, bag.fabricMat(0xf4ead8, 0.96), -0.16, 0.30, 0);
      // 旁边错落叠放 4 本厚精装书 + 马克杯 + 暖光小香薰蜡烛
      for (const [by, col, ry] of [[0.03, 0x52829c, 0.1], [0.09, 0x729c78, -0.15], [0.15, 0xe0a856, 0.08], [0.21, 0xc86e64, -0.22]]) {
        bag.box(g, 0.30, 0.055, 0.24, bag.mat(col), 0.34, by, -0.04, 0, ry, 0);
      }
      bag.cyl(g, 0.045, 0.04, 0.08, 8, whiteM, 0.30, 0.28, 0.02);
      bag.cyl(g, 0.035, 0.038, 0.075, 8, bag.mat(0xf2e4cc), 0.40, 0.28, -0.08);
      bag.box(g, 0.024, 0.036, 0.024, candleFlame, 0.40, 0.335, -0.08, 0, 0.4, 0, false, false);
      addWarmGlowHalo(g, bag, 1.05, 1.05, 0.34, 0.015, -0.04, { rotX: -Math.PI / 2, opacity: 0.36, color: 0xffc864 });
      colRadius = { hw: 0.58, hd: 0.44 };
      break;
    }
    case 'full_mirror_rack': {
      // 全身拱形原木穿衣镜（带微光星灯）+ A 字木挂衣架（挂毛衣/围巾 + 底部编织包篮）
      const mWood = bag.woodMat(0xc49462, 0.84);
      const mWoodDk = bag.woodMat(0x885d38, 0.86);
      const mirM = bag.mat(0xdceef8, { roughness: 0.22, metalness: 0.22, noPixelShade: true });
      const bulbM = bag.mat(0xfff2c6, { emissive: 0xffcc68, emissiveIntensity: 1.02, noPixelShade: true });
      // 左侧：A 字实木挂衣架 + 2 件针织外套 + 底部鞋包篮
      for (const sx of [-0.66, -0.06]) {
        bag.box(g, 0.042, 1.56, 0.042, mWoodDk, sx, 0.78, -0.14, 0.08, 0, 0);
        bag.box(g, 0.042, 1.56, 0.042, mWoodDk, sx, 0.78,  0.14, -0.08, 0, 0);
      }
      bag.cyl(g, 0.018, 0.018, 0.68, 6, mWood, -0.36, 1.48, 0, 0, 0, Math.PI / 2);
      bag.box(g, 0.62, 0.035, 0.34, mWood, -0.36, 0.16, 0);
      bag.box(g, 0.22, 0.56, 0.09, bag.fabricMat(0xe4b8a8, 0.95), -0.48, 1.14, 0);
      bag.box(g, 0.22, 0.62, 0.09, bag.fabricMat(0x88a898, 0.95), -0.24, 1.11, 0);
      bag.cyl(g, 0.15, 0.12, 0.18, 10, bag.mat(0xc89a64), -0.36, 0.27, 0);
      // 右侧：靠墙倾斜全身实木穿衣镜 + 顶角微光小灯泡
      bag.box(g, 0.58, 1.66, 0.06, mWood, 0.42, 0.84, -0.04, -0.10, 0, 0);
      bag.box(g, 0.48, 1.54, 0.068, mirM, 0.42, 0.84, -0.035, -0.10, 0, 0, false, false);
      for (const [bx, by] of [[0.16, 1.62], [0.30, 1.66], [0.42, 1.67], [0.54, 1.66], [0.68, 1.62]]) {
        bag.box(g, 0.036, 0.036, 0.036, bulbM, bx, by, -0.08, 0, 0.4, 0, false, false);
      }
      colRadius = { hw: 0.78, hd: 0.34 };
      break;
    }
    case 'low_tv_console': {
      // 复古胡桃木影音收纳柜（圆角奶油复古迷你电视/游戏屏 + 卡带书格 + 蘑菇小暖灯 + 垂吊小盆栽）
      const tWood = bag.woodMat(0xb68252, 0.84);
      const tWoodDk = bag.woodMat(0x7c5332, 0.86);
      const scrGlow = bag.mat(0xffe6b8, { emissive: 0xffba68, emissiveIntensity: 0.68, noPixelShade: true });
      const lampWarm = bag.mat(0xfff2c6, { emissive: 0xffcc68, emissiveIntensity: 1.0, noPixelShade: true });
      for (const lx of [-0.66, 0.66]) for (const lz of [-0.20, 0.20]) bag.cyl(g, 0.026, 0.020, 0.18, 6, tWoodDk, lx, 0.09, lz);
      bag.box(g, 1.54, 0.42, 0.50, tWood, 0, 0.39, 0);
      bag.box(g, 0.56, 0.32, 0.04, whiteM, -0.44, 0.39, 0.245);
      bag.box(g, 0.46, 0.30, 0.42, tWoodDk, 0.14, 0.39, 0.03);
      for (const [kx, col] of [[-0.02, 0xd86858], [0.06, 0x5292bc], [0.14, 0xe4b852], [0.22, 0x64a272]]) {
        bag.box(g, 0.05, 0.22, 0.28, bag.mat(col), kx, 0.37, 0.06);
      }
      // 复古奶油圆角电视/游戏机显示屏
      bag.box(g, 0.72, 0.48, 0.22, bag.mat(0xf2eadc), -0.10, 0.86, -0.02);
      bag.box(g, 0.56, 0.36, 0.03, scrGlow, -0.14, 0.87, 0.09, 0, 0, 0, false, false);
      bag.box(g, 0.46, 0.12, 0.035, bag.mat(0x649a6c), -0.14, 0.76, 0.094, 0, 0, 0, false, false);
      bag.cyl(g, 0.024, 0.024, 0.03, 8, brassM, 0.20, 0.94, 0.09, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.024, 0.024, 0.03, 8, brassM, 0.20, 0.85, 0.09, Math.PI / 2, 0, 0);
      // 右侧可爱蘑菇暖台灯 + 左侧小盆栽
      bag.cyl(g, 0.045, 0.055, 0.12, 8, whiteM, 0.54, 0.66, 0.04);
      bag.cyl(g, 0.04, 0.13, 0.10, 12, lampWarm, 0.54, 0.76, 0.04, 0, 0, 0, false, false);
      bag.cyl(g, 0.075, 0.06, 0.11, 8, bag.mat(0xc87452), -0.60, 0.66, 0.06);
      const tvPlant = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.10, 1)), bag.mat(0x529c5a));
      tvPlant.position.set(-0.60, 0.77, 0.06);
      g.add(tvPlant);
      addWarmGlowHalo(g, bag, 1.35, 0.85, 0.12, 0.62, 0.12, { rotX: -Math.PI / 2, opacity: 0.38, color: 0xffc864 });
      colRadius = { hw: 0.80, hd: 0.30 };
      break;
    }
    case 'potion_apothecary': {
      // 《乌奇魔法学院》魔药藏书柜（深胡桃拱顶木柜 + 发光翠蓝/玫粉/琥珀/星紫魔法药水瓶 + 魔法卷轴 + 黄铜天平 + 魔典）
      const mWood = bag.woodMat(0x5e4030, 0.84);
      const mWoodLt = bag.woodMat(0x7c553e, 0.84);
      const backM = bag.mat(0x3a2c38, { roughness: 0.90 });
      const glowCyan = bag.mat(0x8ef2ff, { emissive: 0x3ec8e8, emissiveIntensity: 1.05, noPixelShade: true });
      const glowGold = bag.mat(0xffe898, { emissive: 0xffb844, emissiveIntensity: 1.05, noPixelShade: true });
      const glowPink = bag.mat(0xffa8dc, { emissive: 0xe862b4, emissiveIntensity: 1.02, noPixelShade: true });
      bag.box(g, 1.56, 2.04, 0.06, backM, 0, 1.04, -0.20);
      bag.box(g, 0.09, 2.08, 0.46, mWood, -0.74, 1.04, 0);
      bag.box(g, 0.09, 2.08, 0.46, mWood,  0.74, 1.04, 0);
      bag.box(g, 1.62, 0.10, 0.50, mWood, 0, 0.05, 0.01);
      bag.box(g, 1.68, 0.12, 0.52, mWood, 0, 2.10, 0.02);
      // 顶部魔法尖拱木饰冠 + 发光星辰徽章
      bag.box(g, 0.94, 0.16, 0.12, mWoodLt, 0, 2.22, 0.08);
      bag.box(g, 0.14, 0.14, 0.04, glowGold, 0, 2.22, 0.16, 0, 0, Math.PI / 4, false, false);
      const sYs = [0.46, 0.96, 1.46, 1.92];
      for (const sy of sYs) bag.box(g, 1.46, 0.045, 0.42, mWoodLt, 0, sy, 0.01);
      // 第 3–4 层：发光彩色魔法药水瓶与水晶簇
      const pots = [
        [-0.50, 1.49, glowCyan, 0.065, 0.16], [-0.28, 1.49, glowPink, 0.055, 0.19], [-0.04, 1.49, glowGold, 0.070, 0.15],
        [ 0.22, 1.49, glowCyan, 0.052, 0.18], [ 0.46, 1.49, glowPink, 0.065, 0.17],
        [-0.46, 0.99, glowGold, 0.062, 0.17], [-0.20, 0.99, glowCyan, 0.068, 0.16],
      ];
      for (const [px, py, pm, r, h] of pots) {
        bag.cyl(g, r * 0.72, r, h, 8, pm, px, py + h * 0.5, 0.04, 0, 0, 0, false, false);
        bag.cyl(g, r * 0.36, r * 0.42, 0.05, 8, mWoodLt, px, py + h + 0.025, 0.04);
      }
      // 中层右侧：黄铜天平 + 卷轴
      bag.cyl(g, 0.02, 0.024, 0.24, 6, brassM, 0.34, 1.12, 0.04);
      bag.box(g, 0.30, 0.02, 0.02, brassM, 0.34, 1.24, 0.04);
      bag.cyl(g, 0.06, 0.04, 0.02, 8, brassM, 0.20, 1.16, 0.04);
      bag.cyl(g, 0.06, 0.04, 0.02, 8, brassM, 0.48, 1.16, 0.04);
      // 下两层：厚重皮革魔典与古老卷轴
      const tomeCols = [0x4c3464, 0x2e5874, 0x8a3a44, 0x3a6452, 0x7c5432, 0x524278];
      for (let i = 0; i < 6; i++) {
        bag.box(g, 0.11, 0.28 + (i % 3) * 0.03, 0.28, bag.mat(tomeCols[i]), -0.52 + i * 0.18, 0.62, 0.04);
        bag.box(g, 0.11, 0.26 + ((i + 1) % 3) * 0.03, 0.28, bag.mat(tomeCols[(i + 2) % 6]), -0.48 + i * 0.18, 0.24, 0.04);
      }
      addWarmGlowHalo(g, bag, 1.52, 1.48, 0, 1.32, 0.16, { opacity: 0.38, color: 0xffcf78 });
      colRadius = { hw: 0.82, hd: 0.30 };
      break;
    }
    case 'magic_study_desk': {
      // 《乌奇魔法学院》星象魔法书桌（雕花胡桃书桌 + 黄铜浑天仪星象仪 + 发光古魔法书 + 三头黄铜烛台 + 绒布魔法学者椅）
      const mWood = bag.woodMat(0x644330, 0.84);
      const mWoodDk = bag.woodMat(0x462e20, 0.86);
      const runnerM = bag.fabricMat(item.color ? resolveCampusColorInt(item.color, 0x5c4474) : 0x5c4474, 0.92);
      const glowWarm = bag.mat(0xfff2ba, { emissive: 0xffc654, emissiveIntensity: 1.15, noPixelShade: true });
      const glowRune = bag.mat(0xa8e8ff, { emissive: 0x56c6f4, emissiveIntensity: 0.88, noPixelShade: true });
      // 桌面 + 四雕花方腿 + 绒布桌旗
      bag.box(g, 1.62, 0.075, 0.82, mWood, 0, 0.74, 0);
      bag.box(g, 0.56, 0.015, 0.84, runnerM, 0, 0.785, 0);
      for (const lx of [-0.72, 0.72]) for (const lz of [-0.32, 0.32]) bag.box(g, 0.08, 0.74, 0.08, mWoodDk, lx, 0.37, lz);
      bag.box(g, 0.44, 0.48, 0.68, mWood, 0.54, 0.46, 0);
      // 中央：摊开发光符文古魔法书 + 羽毛笔墨水瓶
      bag.box(g, 0.40, 0.036, 0.28, bag.mat(0x6c3838), 0, 0.80, 0.04, 0, 0.05, 0);
      bag.box(g, 0.35, 0.042, 0.24, bag.mat(0xf4ead4), 0, 0.81, 0.04, 0, 0.05, 0);
      bag.box(g, 0.14, 0.046, 0.16, glowRune, 0.06, 0.812, 0.04, 0, 0.05, 0, false, false);
      bag.cyl(g, 0.032, 0.038, 0.06, 8, darkM, 0.32, 0.81, 0.08);
      bag.box(g, 0.02, 0.22, 0.04, whiteM, 0.35, 0.92, 0.06, 0, 0, -0.32);
      // 右后方：黄铜浑天仪星象球
      bag.cyl(g, 0.08, 0.10, 0.04, 10, brassM, 0.54, 0.80, -0.18);
      bag.cyl(g, 0.02, 0.02, 0.16, 8, brassM, 0.54, 0.88, -0.18);
      const orbG = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.13, 1)), bag.mat(0x3a5a8c, { roughness: 0.45 }));
      orbG.position.set(0.54, 1.04, -0.18);
      g.add(orbG);
      bag.cyl(g, 0.16, 0.16, 0.016, 14, brassM, 0.54, 1.04, -0.18, 0.45, 0, 0.35);
      // 左后方：三头黄铜魔法烛台 + 发光蜡烛 + 温暖烛光池
      bag.cyl(g, 0.075, 0.09, 0.035, 10, brassM, -0.54, 0.80, -0.16);
      bag.cyl(g, 0.018, 0.022, 0.22, 6, brassM, -0.54, 0.92, -0.16);
      bag.box(g, 0.26, 0.02, 0.02, brassM, -0.54, 1.02, -0.16);
      for (const [cx, ch] of [[-0.65, 0.13], [-0.54, 0.18], [-0.43, 0.13]]) {
        bag.cyl(g, 0.022, 0.024, ch, 8, whiteM, cx, 1.03 + ch * 0.5, -0.16);
        bag.box(g, 0.026, 0.048, 0.026, glowWarm, cx, 1.05 + ch, -0.16, 0, 0.4, 0, false, false);
      }
      addWarmGlowHalo(g, bag, 1.48, 0.96, -0.16, 0.795, 0.0, { rotX: -Math.PI / 2, opacity: 0.48, color: 0xffc458 });
      // 高背丝绒魔法椅
      bag.box(g, 0.50, 0.07, 0.46, runnerM, 0, 0.45, 0.66);
      bag.box(g, 0.48, 0.52, 0.07, runnerM, 0, 0.76, 0.86);
      for (const dx of [-0.20, 0.20]) {
        bag.box(g, 0.05, 0.44, 0.05, mWoodDk, dx, 0.22, 0.48);
        bag.box(g, 0.05, 1.02, 0.05, mWoodDk, dx, 0.51, 0.86);
      }
      colRadius = { hw: 0.86, hd: 0.76 };
      break;
    }
    case 'starry_canopy_bed': {
      // 梦想级四柱星梦幔帐软床（实木四立柱 + 柔纱顶幔与垂帘 + 缠绕暖星灯串 + 软糯多层被枕与小熊玩偶 + 发光床头灯）
      const bWood = bag.woodMat(0xb68254, 0.84);
      const bWoodDk = bag.woodMat(0x7c5332, 0.86);
      const qHex = item.color ? resolveCampusColorInt(item.color, 0xe8b8c0) : 0xe8b8c0;
      const quiltM = bag.fabricMat(qHex, 0.94);
      const sheetM = bag.fabricMat(0xf8f3eb, 0.95);
      const sheerM = bag.mat(0xfaf4ea, { roughness: 0.92, transparent: true, opacity: 0.76, noPixelShade: true });
      const bulbM = bag.mat(0xfff2c2, { emissive: 0xffcc64, emissiveIntensity: 1.05, noPixelShade: true });
      // 四根通顶细木柱 + 顶部木框
      for (const lx of [-0.68, 0.68]) {
        for (const lz of [-1.02, 1.02]) bag.box(g, 0.075, 2.12, 0.075, bWoodDk, lx, 1.06, lz);
      }
      bag.box(g, 1.44, 0.065, 0.065, bWood, 0, 2.10, -1.02);
      bag.box(g, 1.44, 0.065, 0.065, bWood, 0, 2.10,  1.02);
      bag.box(g, 0.065, 0.065, 2.12, bWood, -0.68, 2.10, 0);
      bag.box(g, 0.065, 0.065, 2.12, bWood,  0.68, 2.10, 0);
      // 柔和半透纱帘顶幔 + 四角束起床幔垂帘
      bag.box(g, 1.38, 0.16, 0.04, sheerM, 0, 2.00, -1.00, 0, 0, 0, false, false);
      bag.box(g, 1.38, 0.16, 0.04, sheerM, 0, 2.00,  1.00, 0, 0, 0, false, false);
      bag.box(g, 0.04, 0.16, 2.04, sheerM, -0.66, 2.00, 0, 0, 0, 0, false, false);
      for (const [cx, cz] of [[-0.64, -0.96], [0.64, -0.96], [-0.64, 0.96]]) {
        bag.box(g, 0.16, 1.65, 0.14, sheerM, cx, 1.18, cz, 0, 0, 0, false, false);
      }
      // 顶框四周发光星光灯串（9 颗暖灯珠！）
      for (let i = 0; i < 5; i++) {
        const fx = -0.54 + i * 0.27;
        bag.box(g, 0.046, 0.046, 0.046, bulbM, fx, 2.02, -0.98, 0, 0.5, 0, false, false);
        bag.box(g, 0.046, 0.046, 0.046, bulbM, fx, 2.02,  0.98, 0, 0.5, 0, false, false);
      }
      // 柔软床体 + 多层软被 + 3 抱枕 + 床头小泰迪熊
      bag.box(g, 1.38, 0.18, 2.08, bWood, 0, 0.28, 0);
      bag.box(g, 1.34, 0.56, 0.06, bWood, 0, 0.68, -1.00);
      bag.box(g, 1.30, 0.20, 1.96, sheetM, 0, 0.46, 0.02);
      bag.box(g, 1.35, 0.23, 1.34, quiltM, 0, 0.49, 0.34);
      bag.box(g, 1.36, 0.075, 0.24, sheetM, 0, 0.615, -0.24);
      bag.box(g, 0.54, 0.16, 0.34, sheetM, -0.26, 0.64, -0.68, 0.20, 0.06, 0);
      bag.box(g, 0.50, 0.15, 0.34, quiltM,  0.26, 0.64, -0.66, 0.22, -0.06, 0);
      // 靠在枕头边的迷你小熊玩偶
      bag.box(g, 0.16, 0.20, 0.14, bag.fabricMat(0xb87c4a, 0.95), 0.02, 0.68, -0.52, -0.15, 0.12, 0);
      bag.box(g, 0.14, 0.14, 0.13, bag.fabricMat(0xb87c4a, 0.95), 0.02, 0.82, -0.54);
      // 右侧精致双抽实木床头柜（清晰展现在床边，带暖灯、复古小闹钟、睡前书与马克杯！）
      const nx = 0.96, nz = -0.80;
      bag.box(g, 0.46, 0.48, 0.44, bWood, nx, 0.24, nz);
      bag.box(g, 0.50, 0.05, 0.48, bWoodDk, nx, 0.49, nz);
      bag.box(g, 0.36, 0.14, 0.03, bWoodDk, nx, 0.36, nz + 0.22);
      bag.box(g, 0.36, 0.14, 0.03, bWoodDk, nx, 0.17, nz + 0.22);
      bag.cyl(g, 0.022, 0.022, 0.04, 6, brassM, nx, 0.36, nz + 0.24, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.022, 0.022, 0.04, 6, brassM, nx, 0.17, nz + 0.24, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.05, 0.07, 0.17, 8, brassM, nx + 0.06, 0.60, nz - 0.06);
      bag.cyl(g, 0.11, 0.16, 0.21, 10, bulbM, nx + 0.06, 0.77, nz - 0.06, 0, 0, 0, false, false);
      bag.cyl(g, 0.046, 0.046, 0.032, 10, brassM, nx - 0.12, 0.56, nz - 0.10, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.034, 0.034, 0.036, 10, whiteM, nx - 0.12, 0.56, nz - 0.095, Math.PI / 2, 0, 0);
      bag.box(g, 0.18, 0.03, 0.24, bag.mat(0x7c8ea8), nx - 0.07, 0.53, nz + 0.09, 0, -0.18, 0);
      bag.cyl(g, 0.036, 0.032, 0.07, 8, whiteM, nx + 0.11, 0.55, nz + 0.12);
      addWarmGlowHalo(g, bag, 1.45, 1.45, nx + 0.02, 0.52, nz - 0.02, { rotX: -Math.PI / 2, opacity: 0.44, color: 0xffc868 });
      colRadius = { hw: 1.08, hd: 1.12 };
      break;
    }
    case 'wood_arch_shelf': {
      // 奶油原木拱门展示柜（圆弧拱门壁龛 + 内嵌暖光灯带 + 陶罐/地球仪/明信片/精装书/编织篮/垂藤绿植）
      const archBody = bag.mat(0xf0e7d8, { roughness: 0.86 });
      const archBack = bag.mat(0xdfd3be, { roughness: 0.90 });
      const sWood = bag.woodMat(0xc29260, 0.84);
      const ledWarm = bag.mat(0xfff2c6, { emissive: 0xffc862, emissiveIntensity: 0.96, noPixelShade: true });
      bag.box(g, 1.28, 1.88, 0.06, archBack, 0, 0.96, -0.19);
      bag.box(g, 0.10, 1.94, 0.44, archBody, -0.60, 0.97, 0);
      bag.box(g, 0.10, 1.94, 0.44, archBody,  0.60, 0.97, 0);
      bag.box(g, 1.32, 0.10, 0.46, archBody, 0, 0.05, 0);
      // 顶部圆弧拱冠（用分层梯级木框营造精致拱门轮廓）
      bag.box(g, 1.30, 0.14, 0.46, archBody, 0, 1.96, 0);
      bag.box(g, 0.96, 0.12, 0.46, archBody, 0, 2.08, 0);
      bag.box(g, 0.62, 0.08, 0.46, archBody, 0, 2.16, 0);
      bag.box(g, 0.96, 0.02, 0.026, ledWarm, 0, 1.86, 0.06, 0, 0, 0, false, false);
      for (const sy of [0.54, 1.02, 1.48]) bag.box(g, 1.12, 0.045, 0.38, sWood, 0, sy, 0.01);
      // 底层编织收纳篮 + 精装大书
      bag.box(g, 0.44, 0.28, 0.30, bag.mat(0xc89a64), -0.26, 0.24, 0.04);
      bag.box(g, 0.44, 0.28, 0.30, bag.mat(0xc89a64),  0.26, 0.24, 0.04);
      // 中层：陶艺花瓶 + 相框 + 彩色书
      bag.cyl(g, 0.06, 0.10, 0.24, 10, bag.mat(0xc87452), -0.34, 0.68, 0.04);
      bag.box(g, 0.22, 0.26, 0.03, sWood, 0.02, 0.69, -0.02, -0.10, 0, 0);
      bag.box(g, 0.16, 0.20, 0.036, bag.mat(0x88b4cc), 0.02, 0.69, -0.016, -0.10, 0, 0);
      for (const [bx, col] of [[0.24, 0x5282a2], [0.33, 0xe4b252], [0.42, 0x729c78]]) {
        bag.box(g, 0.07, 0.24, 0.22, bag.mat(col), bx, 0.68, 0.04);
      }
      // 上层：迷你黄铜地球仪 + 陶瓷杯 + 垂藤小绿萝
      const miniGlobe = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.11, 1)), bag.mat(0x689eb8));
      miniGlobe.position.set(-0.28, 1.20, 0.04);
      g.add(miniGlobe);
      bag.cyl(g, 0.06, 0.08, 0.04, 8, brassM, -0.28, 1.06, 0.04);
      bag.cyl(g, 0.08, 0.065, 0.13, 8, whiteM, 0.34, 1.56, 0.04);
      const aIvy = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.12, 1)), bag.mat(0x529c5a));
      aIvy.position.set(0.34, 1.68, 0.06);
      g.add(aIvy);
      addWarmGlowHalo(g, bag, 1.18, 1.38, 0, 1.24, 0.14, { opacity: 0.34, color: 0xffd07a });
      colRadius = { hw: 0.68, hd: 0.26 };
      break;
    }
    case 'cozy_screen_divider': {
      // 三折原木格栅亚麻布艺屏风（柔性划分睡眠巢与客厅区 + 夹挂明信片与干花束）
      const sWood = bag.woodMat(0xb88656, 0.84);
      const sFabric = bag.fabricMat(item.color ? resolveCampusColorInt(item.color, 0xf2e8d8) : 0xf2e8d8, 0.95);
      const panels = [[-0.56, 0.08, 0.22], [0, 0, 0], [0.56, 0.08, -0.22]];
      for (const [px, pz, ry] of panels) {
        const pg = new THREE.Group();
        pg.position.set(px, 0, pz);
        pg.rotation.y = ry;
        bag.box(pg, 0.54, 1.56, 0.045, sWood, 0, 0.82, 0);
        bag.box(pg, 0.44, 0.88, 0.052, sFabric, 0, 0.56, 0);
        // 上半透气木格栅
        for (let gx = -0.16; gx <= 0.17; gx += 0.11) bag.box(pg, 0.025, 0.48, 0.05, sWood, gx, 1.28, 0);
        bag.box(pg, 0.46, 0.03, 0.05, sWood, 0, 1.28, 0);
        g.add(pg);
      }
      // 中扇夹挂两张彩色明信片
      bag.box(g, 0.14, 0.18, 0.015, bag.mat(0x88b4cc), -0.08, 0.84, 0.035, 0, 0, 0.08);
      bag.box(g, 0.14, 0.16, 0.015, bag.mat(0xe6a888),  0.10, 0.78, 0.035, 0, 0, -0.06);
      colRadius = { hw: 0.88, hd: 0.22 };
      break;
    }
    case 'lantern_floor_cluster': {
      // 暖光纸灯抱枕角（三盏错落高矮和纸/藤编地灯 + 软糯圆形坐垫 + 小木托盘点心茶杯 + 地板柔暖光池）
      const washiM = bag.mat(0xfff1c6, { emissive: 0xffc65c, emissiveIntensity: 1.02, noPixelShade: true });
      const lWood = bag.woodMat(0x885d38, 0.86);
      const pilM = bag.fabricMat(item.color ? resolveCampusColorInt(item.color, 0xe2a878) : 0xe2a878, 0.95);
      // 3 盏错落暖光落地纸灯笼
      for (const [lx, lz, r, h] of [[-0.24, -0.14, 0.16, 0.52], [0.06, -0.22, 0.13, 0.36], [-0.34, 0.14, 0.11, 0.26]]) {
        bag.cyl(g, r + 0.02, r + 0.02, 0.025, 10, lWood, lx, 0.015, lz);
        bag.cyl(g, r, r, h, 10, washiM, lx, 0.03 + h * 0.5, lz, 0, 0, 0, false, false);
        bag.cyl(g, r + 0.015, r + 0.015, 0.02, 10, lWood, lx, 0.04 + h, lz);
      }
      // 旁边圆形软垫 + 小木茶盘与曲奇茶杯
      bag.cyl(g, 0.28, 0.30, 0.10, 12, pilM, 0.26, 0.06, 0.14);
      bag.cyl(g, 0.16, 0.16, 0.02, 10, lWood, -0.02, 0.02, 0.22);
      bag.cyl(g, 0.04, 0.035, 0.07, 8, whiteM, -0.06, 0.065, 0.20);
      bag.cyl(g, 0.045, 0.045, 0.02, 8, bag.mat(0xdc9a4c), 0.04, 0.04, 0.24);
      addWarmGlowHalo(g, bag, 1.95, 1.95, -0.06, 0.016, -0.04, { rotX: -Math.PI / 2, opacity: 0.46, color: 0xffc660 });
      colRadius = { hw: 0.56, hd: 0.48 };
      break;
    }
    case 'wardrobe_chest': {
      // 原木双门收纳衣柜 + 抽屉斗柜 + 叠放毛衣、相框与香薰瓶
      const wBody = bag.woodMat(0xc49566, 0.84);
      const wTrim = bag.woodMat(0x885e3a, 0.86);
      const creamDoor = bag.mat(0xefe7d8, { roughness: 0.86 });
      bag.box(g, 1.28, 0.10, 0.54, wTrim, 0, 0.05, 0);
      // 左侧高柜体
      bag.box(g, 0.66, 1.62, 0.50, wBody, -0.30, 0.91, 0);
      bag.box(g, 0.56, 1.46, 0.04, creamDoor, -0.30, 0.91, 0.25);
      bag.box(g, 0.03, 0.24, 0.04, brassM, -0.08, 0.94, 0.28);
      // 右侧三层抽屉斗柜（顶面可摆放温馨小物）
      bag.box(g, 0.60, 0.96, 0.50, wBody, 0.33, 0.58, 0);
      for (const dy of [0.26, 0.56, 0.86]) {
        bag.box(g, 0.50, 0.22, 0.04, creamDoor, 0.33, dy, 0.25);
        bag.box(g, 0.12, 0.025, 0.03, brassM, 0.33, dy, 0.28);
      }
      // 顶檐板
      bag.box(g, 0.72, 0.06, 0.56, wTrim, -0.30, 1.75, 0);
      bag.box(g, 0.64, 0.05, 0.54, wTrim,  0.33, 1.08, 0);
      // 右侧斗柜顶面温馨小物：叠放毛衣 + 实木相框 + 香薰扩香瓶
      bag.box(g, 0.26, 0.08, 0.24, bag.fabricMat(0x89a89a, 0.94), 0.22, 1.14, 0.02, 0, 0.08, 0);
      bag.box(g, 0.24, 0.07, 0.22, bag.fabricMat(0xdca97a, 0.94), 0.22, 1.21, 0.02, 0, -0.05, 0);
      bag.box(g, 0.18, 0.24, 0.04, wTrim, 0.48, 1.22, -0.10, -0.14, -0.22, 0);
      bag.box(g, 0.13, 0.18, 0.05, bag.mat(0x88b4cc), 0.48, 1.22, -0.09, -0.14, -0.22, 0);
      bag.cyl(g, 0.045, 0.055, 0.11, 8, bag.mat(0xe6dcc8), 0.48, 1.16, 0.12);
      bag.cyl(g, 0.008, 0.008, 0.18, 5, wTrim, 0.46, 1.26, 0.12, 0.18, 0, 0.18);
      bag.cyl(g, 0.008, 0.008, 0.18, 5, wTrim, 0.50, 1.26, 0.12, -0.12, 0, -0.22);
      colRadius = { hw: 0.68, hd: 0.34 };
      break;
    }
    case 'figure_showcase': {
      // 二次元手办发光玻璃展示柜（哑光纯蓝灰玻璃 + 3 层暖白灯带展架 + 6 款精致像素手办与机甲模型）
      const cabM = item.color ? bag.mat(resolveCampusColorInt(item.color, 0xede7dc), { roughness: 0.80 }) : whiteM;
      const cabTrim = bag.mat(0x3a434e, { roughness: 0.72 });
      const glassShowcase = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0.24, noPixelShade: true });
      const ledBar = bag.mat(0xfff5db, { roughness: 0.4, emissive: 0xffe29a, emissiveIntensity: 0.85, noPixelShade: true });

      // 实心底座 + 顶帽 + 背板 + 4 根细立柱
      bag.box(g, 1.18, 0.26, 0.50, cabM, 0, 0.13, 0);
      bag.box(g, 1.22, 0.10, 0.54, cabTrim, 0, 1.98, 0);
      bag.box(g, 1.12, 1.66, 0.04, bag.mat(0xf5f2eb, { roughness: 0.88 }), 0, 1.09, -0.22);
      for (const px of [-0.55, 0.55]) {
        for (const pz of [-0.22, 0.22]) {
          bag.box(g, 0.05, 1.68, 0.05, cabTrim, px, 1.10, pz);
        }
      }
      // 3 层透明搁板 + 顶部暖光灯条
      const shelfYs = [0.27, 0.80, 1.34];
      for (const sy of shelfYs) {
        if (sy > 0.30) bag.box(g, 1.08, 0.03, 0.42, cabM, 0, sy, 0);
      }
      bag.box(g, 0.96, 0.03, 0.06, ledBar, 0, 1.91, 0.04, 0, 0, 0, false, false);

      // 精致像素风二次元手办 / 机甲小雕像工厂（全部坐落于收藏圆底座上）
      const addFig = (fx, fy, fz, optsFig) => {
        const baseM = bag.mat(optsFig.base || 0x2c343e, { roughness: 0.70 });
        const skinM = bag.mat(0xf6dcc8, { roughness: 0.84 });
        const hairM = bag.mat(optsFig.hair, { roughness: 0.80 });
        const bodyM = bag.mat(optsFig.body, { roughness: 0.80 });
        const accM  = bag.mat(optsFig.acc, { roughness: 0.72 });
        bag.cyl(g, 0.11, 0.12, 0.035, 10, baseM, fx, fy + 0.018, fz);
        if (optsFig.mecha) {
          // 经典红白蓝机甲模型（双腿 + 胸甲 + 肩盾 + 头部 V 形天线 + 光束刃）
          bag.box(g, 0.055, 0.14, 0.06, bodyM, fx - 0.045, fy + 0.10, fz);
          bag.box(g, 0.055, 0.14, 0.06, bodyM, fx + 0.045, fy + 0.10, fz);
          bag.box(g, 0.15, 0.14, 0.09, accM, fx, fy + 0.23, fz);
          bag.box(g, 0.06, 0.12, 0.06, bodyM, fx - 0.11, fy + 0.24, fz, 0, 0, 0.18);
          bag.box(g, 0.06, 0.12, 0.06, bodyM, fx + 0.11, fy + 0.24, fz, 0, 0, -0.18);
          bag.box(g, 0.09, 0.09, 0.09, bodyM, fx, fy + 0.34, fz);
          bag.box(g, 0.14, 0.025, 0.02, bag.mat(0xe4b242), fx, fy + 0.40, fz + 0.04);
          bag.box(g, 0.04, 0.18, 0.12, bag.mat(0xc8524a), fx - 0.15, fy + 0.21, fz + 0.04);
          bag.box(g, 0.02, 0.22, 0.02, bag.mat(0x8be4ff, { emissive: 0x52c8f4, emissiveIntensity: 0.65, noPixelShade: true }), fx + 0.14, fy + 0.28, fz + 0.06, 0.25, 0, -0.2);
        } else {
          // 动漫角色手办（裙摆/外套 + 头部 + 双马尾/长发 + 配饰）
          bag.cyl(g, 0.04, 0.095, 0.17, 8, bodyM, fx, fy + 0.12, fz);
          bag.box(g, 0.10, 0.10, 0.07, accM, fx, fy + 0.23, fz);
          bag.box(g, 0.10, 0.10, 0.10, skinM, fx, fy + 0.33, fz);
          bag.box(g, 0.115, 0.07, 0.115, hairM, fx, fy + 0.365, fz - 0.01);
          if (optsFig.twintails) {
            bag.box(g, 0.045, 0.20, 0.05, hairM, fx - 0.085, fy + 0.27, fz - 0.01, 0, 0, 0.18);
            bag.box(g, 0.045, 0.20, 0.05, hairM, fx + 0.085, fy + 0.27, fz - 0.01, 0, 0, -0.18);
          } else {
            bag.box(g, 0.11, 0.18, 0.045, hairM, fx, fy + 0.26, fz - 0.06);
          }
          if (optsFig.cape) {
            bag.box(g, 0.14, 0.20, 0.03, accM, fx, fy + 0.20, fz - 0.07, 0.15, 0, 0);
          }
        }
      };

      // 顶层：红白蓝经典机甲 + 樱花粉魔法偶像双马尾
      addFig(-0.27, 1.355, 0.02, { mecha: true, body: 0xeeeae2, acc: 0x2f74b4, hair: 0xeeeae2 });
      addFig( 0.27, 1.355, 0.02, { hair: 0xe68aa8, body: 0xf0cad6, acc: 0xe4b054, twintails: true });
      // 中层：葱绿虚拟歌姬双马尾 + 金甲骑士手办
      addFig(-0.27, 0.815, 0.02, { hair: 0x4ec4c0, body: 0x38424e, acc: 0x56ccd0, twintails: true });
      addFig( 0.27, 0.815, 0.02, { hair: 0xe6c064, body: 0x2f5e98, acc: 0xdcb04c, cape: true });
      // 底层：黑金剑士 + 软萌圆团子吉祥物
      addFig(-0.27, 0.27,  0.02, { hair: 0x2c3038, body: 0x2e3440, acc: 0xd8a848, cape: true });
      bag.cyl(g, 0.11, 0.12, 0.035, 10, bag.mat(0x3a434e), 0.27, 0.29, 0.02);
      const plush = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.14, 1)), bag.fabricMat(0xf2d2a2, 0.94));
      plush.position.set(0.27, 0.43, 0.02);
      plush.scale.set(1.05, 0.92, 1.0);
      g.add(plush);
      bag.box(g, 0.04, 0.08, 0.04, bag.fabricMat(0xe8a49c), 0.20, 0.56, 0.02, 0, 0, 0.25);
      bag.box(g, 0.04, 0.08, 0.04, bag.fabricMat(0xe8a49c), 0.34, 0.56, 0.02, 0, 0, -0.25);

      // 三面纯净哑光蓝灰玻璃门板（不遮挡手办色彩，零反光斜杠）
      bag.box(g, 1.06, 1.64, 0.022, glassShowcase, 0, 1.10, 0.22, 0, 0, 0, false, false);
      bag.box(g, 0.022, 1.64, 0.42, glassShowcase, -0.55, 1.10, 0, 0, 0, 0, false, false);
      bag.box(g, 0.022, 1.64, 0.42, glassShowcase,  0.55, 1.10, 0, 0, 0, 0, false, false);
      colRadius = { hw: 0.64, hd: 0.32 };
      break;
    }
    case 'giant_mecha_showcase': {
      // 2.0m 巨型背光玻璃手办机甲盲盒大展柜（三联深灰铝框 + 暖白/冰蓝层板灯带 + 9 款机甲/潮玩熊/宇航员/F1模型/盲盒阶梯展架 + 哑光蓝灰透明玻璃门）
      const cabDk = bag.mat(0x28303a, { roughness: 0.66, metalness: 0.24 });
      const backM = bag.mat(0x4c5868, { roughness: 0.84 });
      const shelfM = bag.mat(0x44505e, { roughness: 0.72 });
      const ledTop = bag.mat(0xfff6e0, { emissive: 0xffe6a8, emissiveIntensity: 1.12, noPixelShade: true });
      const ledCyan = bag.mat(0x7ae2ff, { emissive: 0x42c4f0, emissiveIntensity: 1.02, noPixelShade: true });
      const glassDoor = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.84, metalness: 0, transparent: true, opacity: 0.16, noPixelShade: true });

      // 底座存储柜 + 顶冠 + 背板 + 4 根竖向立柱 + 2 层通长搁板 + 隐藏灯带
      bag.box(g, 1.96, 0.28, 0.50, cabDk, 0, 0.14, 0);
      bag.box(g, 2.00, 0.08, 0.54, cabDk, 0, 2.04, 0);
      bag.box(g, 1.90, 1.72, 0.04, backM, 0, 1.14, -0.22);
      for (const px of [-0.95, -0.32, 0.32, 0.95]) {
        bag.box(g, 0.048, 1.74, 0.048, cabDk, px, 1.15, 0.22);
        bag.box(g, 0.048, 1.74, 0.048, cabDk, px, 1.15, -0.22);
      }
      for (const sy of [0.80, 1.32]) {
        bag.box(g, 1.88, 0.032, 0.42, shelfM, 0, sy, 0);
        bag.box(g, 1.80, 0.018, 0.030, ledTop, 0, sy - 0.022, 0.14, 0, 0, 0, false, false);
      }
      bag.box(g, 1.80, 0.022, 0.036, ledCyan, 0, 1.98, 0.14, 0, 0, 0, false, false);

      // 顶层中格（C位主角）：0.50m 大比例红白蓝经典机甲高达雕像（完整露出头部金色 V 型天线、双翼背包、盾牌与光束剑！）
      bag.cyl(g, 0.16, 0.18, 0.035, 10, cabDk, 0, 1.355, 0.03);
      bag.box(g, 0.075, 0.17, 0.08, whiteM, -0.065, 1.455, 0.03);
      bag.box(g, 0.075, 0.17, 0.08, whiteM,  0.065, 1.455, 0.03);
      bag.box(g, 0.20, 0.16, 0.11, bag.mat(0x286cb0), 0, 1.62, 0.03);
      bag.box(g, 0.08, 0.14, 0.08, whiteM, -0.145, 1.64, 0.03, 0, 0, 0.16);
      bag.box(g, 0.08, 0.14, 0.08, whiteM,  0.145, 1.64, 0.03, 0, 0, -0.16);
      bag.box(g, 0.11, 0.11, 0.11, whiteM, 0, 1.76, 0.03);
      bag.box(g, 0.19, 0.028, 0.024, brassM, 0, 1.83, 0.075);
      bag.box(g, 0.24, 0.06, 0.03, bag.mat(0x286cb0), -0.18, 1.73, -0.05, 0, 0, 0.42);
      bag.box(g, 0.24, 0.06, 0.03, bag.mat(0x286cb0),  0.18, 1.73, -0.05, 0, 0, -0.42);
      bag.box(g, 0.045, 0.24, 0.14, bag.mat(0xc84e48), -0.20, 1.59, 0.07);
      bag.box(g, 0.022, 0.28, 0.022, ledCyan, 0.19, 1.69, 0.09, 0.24, 0, -0.22, false, false);

      // 顶层左格：黑金潮流机甲熊公仔（Bearbrick 风格）
      bag.cyl(g, 0.12, 0.13, 0.03, 10, cabDk, -0.64, 1.35, 0.03);
      bag.box(g, 0.055, 0.13, 0.06, bag.mat(0x3a4654), -0.68, 1.43, 0.03);
      bag.box(g, 0.055, 0.13, 0.06, bag.mat(0x3a4654), -0.60, 1.43, 0.03);
      bag.box(g, 0.15, 0.15, 0.10, brassM, -0.64, 1.57, 0.03);
      bag.box(g, 0.14, 0.12, 0.12, bag.mat(0x3a4654), -0.64, 1.71, 0.03);
      bag.cyl(g, 0.035, 0.035, 0.03, 8, brassM, -0.71, 1.78, 0.03, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.035, 0.035, 0.03, 8, brassM, -0.57, 1.78, 0.03, Math.PI / 2, 0, 0);

      // 顶层右格：橙白太空宇航员潮玩公仔（金面罩）
      bag.cyl(g, 0.12, 0.13, 0.03, 10, cabDk, 0.64, 1.35, 0.03);
      bag.box(g, 0.14, 0.14, 0.10, whiteM, 0.64, 1.44, 0.03);
      bag.box(g, 0.17, 0.16, 0.11, bag.mat(0xe0783c), 0.64, 1.58, 0.03);
      bag.box(g, 0.15, 0.14, 0.14, whiteM, 0.64, 1.73, 0.03);
      bag.box(g, 0.12, 0.08, 0.03, brassM, 0.64, 1.73, 0.105);

      // 中层左格：亚克力阶梯盲盒收藏阵（6 只彩色像素潮玩盲盒）
      bag.box(g, 0.48, 0.08, 0.16, shelfM, -0.64, 0.855, -0.05);
      const bbCols = [0x4cc4ee, 0xf2a648, 0xe86c7a, 0x62b878, 0xa882e4, 0xf0e4c8];
      for (let i = 0; i < 6; i++) {
        const bx = -0.80 + (i % 3) * 0.16;
        const row = Math.floor(i / 3);
        const by = row === 0 ? 0.95 : 0.87;
        const bz = row === 0 ? -0.05 : 0.10;
        bag.box(g, 0.09, 0.11, 0.08, bag.mat(bbCols[i]), bx, by, bz);
        bag.box(g, 0.08, 0.075, 0.075, whiteM, bx, by + 0.09, bz);
      }

      // 中层中格：红白 F1 赛车比例模型车模
      bag.box(g, 0.44, 0.035, 0.22, cabDk, 0, 0.835, 0.03);
      bag.box(g, 0.36, 0.065, 0.11, bag.mat(0xd44842), 0, 0.89, 0.03);
      bag.box(g, 0.14, 0.055, 0.09, whiteM, -0.04, 0.935, 0.03);
      bag.box(g, 0.05, 0.08, 0.18, cabDk, 0.17, 0.94, 0.03);
      for (const [wx, wz] of [[-0.13, -0.07], [-0.13, 0.13], [0.12, -0.07], [0.12, 0.13]]) {
        bag.cyl(g, 0.04, 0.04, 0.04, 8, cabDk, wx, 0.88, wz, Math.PI / 2, 0, 0);
      }

      // 中层右格：青黑赛博武士手办 + 光刃
      bag.cyl(g, 0.12, 0.13, 0.03, 10, cabDk, 0.64, 0.83, 0.03);
      bag.box(g, 0.14, 0.24, 0.10, bag.mat(0x465668), 0.64, 0.97, 0.03);
      bag.box(g, 0.12, 0.11, 0.11, bag.mat(0x526478), 0.64, 1.14, 0.03);
      bag.box(g, 0.11, 0.03, 0.03, ledCyan, 0.64, 1.15, 0.09, 0, 0, 0, false, false);
      bag.box(g, 0.02, 0.28, 0.02, ledCyan, 0.78, 1.06, 0.07, 0.2, 0, -0.32, false, false);

      // 底层三格：大号湖蓝潮玩熊 + 机甲头盔展台 + 限量原盒收藏盒
      bag.cyl(g, 0.14, 0.15, 0.03, 10, cabDk, -0.64, 0.295, 0.02);
      bag.box(g, 0.18, 0.22, 0.13, bag.mat(0x3e98b8), -0.64, 0.43, 0.02);
      bag.box(g, 0.17, 0.14, 0.14, bag.mat(0x3e98b8), -0.64, 0.60, 0.02);
      bag.cyl(g, 0.04, 0.04, 0.035, 8, whiteM, -0.72, 0.68, 0.02, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.04, 0.04, 0.035, 8, whiteM, -0.56, 0.68, 0.02, Math.PI / 2, 0, 0);
      // 中格机甲头盔展台
      bag.cyl(g, 0.12, 0.14, 0.10, 10, cabDk, 0, 0.33, 0.02);
      bag.box(g, 0.24, 0.24, 0.22, bag.mat(0xd85848), 0, 0.50, 0.02);
      bag.box(g, 0.20, 0.08, 0.04, brassM, 0, 0.52, 0.13);
      // 右格限量收藏原盒
      bag.box(g, 0.42, 0.24, 0.26, bag.mat(0x3c5268), 0.64, 0.40, 0.02);
      bag.box(g, 0.34, 0.18, 0.22, bag.mat(0xd88844), 0.64, 0.61, 0.02, 0, 0.10, 0);

      // 前面与双侧哑光蓝灰透明玻璃门板
      bag.box(g, 1.88, 1.72, 0.02, glassDoor, 0, 1.14, 0.22, 0, 0, 0, false, false);
      bag.box(g, 0.02, 1.72, 0.42, glassDoor, -0.95, 1.14, 0, 0, 0, 0, false, false);
      bag.box(g, 0.02, 1.72, 0.42, glassDoor,  0.95, 1.14, 0, 0, 0, 0, false, false);
      addWarmGlowHalo(g, bag, 1.95, 1.65, 0, 1.14, 0.18, { opacity: 0.28, color: 0x9cd8ff });
      colRadius = { hw: 1.02, hd: 0.32 };
      break;
    }
    case 'cool_designer_toy': {
      // 1.06m 落地巨型潮玩机甲熊摆件（Bearbrick 潮玩风格：发光圆展台 + 拼接撞色几何熊身 + 发光护目镜 + 迷你盲盒伴偶）
      const bodyHex = item.color ? resolveCampusColorInt(item.color, 0x364454) : 0x364454;
      const bodyM = bag.mat(bodyHex, { roughness: 0.48, metalness: 0.16 });
      const baseM = bag.mat(0x242a32, { roughness: 0.64, metalness: 0.24 });
      const visorM = bag.mat(0x7ae4ff, { emissive: 0x42c8f4, emissiveIntensity: 1.05, noPixelShade: true });
      const goldTrim = bag.mat(0xe4b448, { roughness: 0.38, metalness: 0.38 });

      // 发光圆形展台
      bag.cyl(g, 0.34, 0.37, 0.10, 16, baseM, 0, 0.05, 0);
      bag.cyl(g, 0.31, 0.31, 0.02, 16, visorM, 0, 0.105, 0, 0, 0, 0, false, false);
      // 几何双腿 + 胸腹拼接色块 + 发光核心 + 粗壮双臂
      bag.box(g, 0.13, 0.28, 0.15, bodyM, -0.095, 0.25, 0);
      bag.box(g, 0.13, 0.28, 0.15, goldTrim, 0.095, 0.25, 0);
      bag.box(g, 0.32, 0.32, 0.20, bodyM, 0, 0.54, 0);
      bag.box(g, 0.15, 0.28, 0.21, goldTrim, 0.08, 0.54, 0);
      bag.box(g, 0.09, 0.09, 0.03, visorM, 0, 0.58, 0.11, 0, 0, Math.PI / 4, false, false);
      bag.box(g, 0.10, 0.28, 0.11, bodyM, -0.22, 0.52, 0.02, -0.18, 0, 0.14);
      bag.box(g, 0.10, 0.28, 0.11, goldTrim, 0.22, 0.52, 0.02, 0.16, 0, -0.14);
      // 大熊头 + 发光护目镜面罩 + 标志性双圆耳
      bag.box(g, 0.32, 0.24, 0.26, bodyM, 0, 0.83, 0);
      bag.box(g, 0.26, 0.075, 0.04, visorM, 0, 0.84, 0.135, 0, 0, 0, false, false);
      bag.box(g, 0.10, 0.06, 0.04, whiteM, 0, 0.77, 0.135);
      bag.cyl(g, 0.075, 0.075, 0.06, 12, bodyM, -0.15, 0.98, 0, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.075, 0.075, 0.06, 12, goldTrim, 0.15, 0.98, 0, Math.PI / 2, 0, 0);
      // 展台边迷你伴偶盲盒
      bag.box(g, 0.09, 0.11, 0.08, whiteM, 0.24, 0.165, 0.14, 0, -0.3, 0);
      bag.box(g, 0.09, 0.08, 0.08, bag.mat(0xe47842), 0.24, 0.255, 0.14, 0, -0.3, 0);
      addWarmGlowHalo(g, bag, 1.10, 1.10, 0, 0.015, 0, { rotX: -Math.PI / 2, opacity: 0.26, color: 0x58c8f4 });
      colRadius = { hw: 0.42, hd: 0.38 };
      break;
    }
    case 'road_bike_rack': {
      // 室内碳纤维公路自行车与骑行装备展示架（胡桃实木底台 + 气动公路车 + 侧边头盔/骑行鞋/打气筒架，通透低矮零遮挡！）
      const frameHex = item.color ? resolveCampusColorInt(item.color, 0xd85842) : 0xd85842;
      const bikeFrameM = bag.mat(frameHex, { roughness: 0.46, metalness: 0.22 });
      const tireM = bag.mat(0x22262c, { roughness: 0.88 });
      const rimM = bag.mat(0x3a424c, { roughness: 0.55, metalness: 0.30 });
      const standWood = bag.woodMat(0x885c3a, 0.84);
      const standIron = bag.mat(0x2a313a, { roughness: 0.62, metalness: 0.28 });

      // 实木防滑停放底板 + 后轮卡槽支架
      bag.box(g, 1.66, 0.045, 0.50, standWood, 0, 0.022, 0);
      bag.box(g, 0.42, 0.04, 0.26, standIron, -0.50, 0.06, 0);
      bag.box(g, 0.04, 0.46, 0.04, standIron, -0.50, 0.28, -0.11);
      bag.box(g, 0.04, 0.46, 0.04, standIron, -0.50, 0.28,  0.11);

      // 公路车前后轮（Torus 轮胎 + 轮圈 + 十字辐条）
      const tireGeo = bag.trackGeo(new THREE.TorusGeometry(0.31, 0.032, 8, 20));
      const rimGeo = bag.trackGeo(new THREE.TorusGeometry(0.265, 0.018, 6, 20));
      for (const wx of [-0.46, 0.52]) {
        const tm = new THREE.Mesh(tireGeo, tireM);
        tm.position.set(wx, 0.38, 0.04);
        tm.castShadow = true;
        g.add(tm);
        const rm = new THREE.Mesh(rimGeo, rimM);
        rm.position.set(wx, 0.38, 0.04);
        g.add(rm);
        bag.cyl(g, 0.025, 0.025, 0.07, 8, standIron, wx, 0.38, 0.04, Math.PI / 2, 0, 0);
        for (let a = 0; a < 4; a++) {
          bag.box(g, 0.010, 0.52, 0.010, steelM, wx, 0.38, 0.04, 0, 0, (a * Math.PI) / 4);
        }
      }
      // 经典菱形气动车架（上管/下管/立管/后三角/前叉）+ 坐垫 + 弯把 + 水壶
      bag.cyl(g, 0.022, 0.024, 0.54, 6, bikeFrameM,  0.04, 0.80, 0.04, 0, 0, Math.PI / 2 - 0.06); // 上管
      bag.cyl(g, 0.026, 0.026, 0.62, 6, bikeFrameM,  0.11, 0.58, 0.04, 0, 0, -0.78);             // 下管
      bag.cyl(g, 0.022, 0.024, 0.56, 6, bikeFrameM, -0.12, 0.62, 0.04, 0, 0, 0.22);              // 立管
      bag.cyl(g, 0.016, 0.016, 0.48, 6, bikeFrameM, -0.32, 0.58, 0.04, 0, 0, -0.68);             // 后上叉
      bag.cyl(g, 0.016, 0.016, 0.42, 6, bikeFrameM, -0.28, 0.39, 0.04, 0, 0, Math.PI / 2);       // 后下叉
      bag.cyl(g, 0.022, 0.018, 0.56, 6, bikeFrameM,  0.42, 0.62, 0.04, 0, 0, 0.32);              // 前叉
      // 坐管与竞技坐垫 + 气动弯把 + 牙盘 + 水壶
      bag.cyl(g, 0.016, 0.016, 0.18, 6, standIron, -0.19, 0.94, 0.04, 0, 0, 0.22);
      bag.box(g, 0.24, 0.045, 0.11, tireM, -0.21, 1.03, 0.04);
      bag.box(g, 0.09, 0.032, 0.032, standIron, 0.38, 0.89, 0.04);
      bag.cyl(g, 0.018, 0.018, 0.38, 6, tireM, 0.42, 0.89, 0.04, Math.PI / 2, 0, 0);
      bag.box(g, 0.11, 0.12, 0.03, tireM, 0.47, 0.82, -0.14);
      bag.box(g, 0.11, 0.12, 0.03, tireM, 0.47, 0.82,  0.22);
      bag.cyl(g, 0.09, 0.09, 0.025, 10, standIron, -0.06, 0.38, 0.09, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.034, 0.034, 0.15, 8, whiteM, 0.06, 0.55, 0.04, 0, 0, -0.78);

      // 侧后方极简装备柱（气动骑行头盔 + 落地打气筒 + 锁鞋）
      bag.box(g, 0.045, 1.02, 0.045, standIron, -0.74, 0.55, -0.14);
      bag.box(g, 0.26, 0.035, 0.22, standWood, -0.66, 0.98, -0.14);
      const helmGeo = bag.trackGeo(new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56));
      const helm = new THREE.Mesh(helmGeo, bikeFrameM);
      helm.position.set(-0.66, 1.01, -0.14);
      helm.scale.set(1.18, 0.88, 0.96);
      g.add(helm);
      bag.cyl(g, 0.022, 0.024, 0.52, 8, standIron, 0.72, 0.30, -0.14);
      bag.box(g, 0.16, 0.03, 0.03, bikeFrameM, 0.72, 0.57, -0.14);
      colRadius = { hw: 0.86, hd: 0.32 };
      break;
    }
    case 'skateboard_sport_rack': {
      // 滑板球鞋运动收纳架（1.34m×1.78m 工业钢木架：左侧 3 块街头涂装滑板板面 + 完整巡航滑板；右侧 3 个透明球鞋盒 + 篮球 + 哑铃架！）
      const frameBlk = bag.mat(0x282f38, { roughness: 0.64, metalness: 0.28 });
      const oakSh = bag.woodMat(0xb88656, 0.84);
      const boxGlass = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.84, transparent: true, opacity: 0.26, noPixelShade: true });

      // 工业黑钢主框 + 橡木层板
      for (const lx of [-0.64, 0.02, 0.64]) {
        bag.box(g, 0.045, 1.76, 0.045, frameBlk, lx, 0.88, -0.18);
        bag.box(g, 0.045, 1.76, 0.045, frameBlk, lx, 0.88,  0.18);
      }
      bag.box(g, 1.34, 0.045, 0.42, oakSh, 0, 1.76, 0);
      bag.box(g, 1.34, 0.045, 0.42, oakSh, 0, 0.12, 0);
      bag.box(g, 0.62, 0.038, 0.40, oakSh, 0.33, 0.56, 0);
      bag.box(g, 0.62, 0.038, 0.40, oakSh, 0.33, 1.00, 0);
      bag.box(g, 0.62, 0.038, 0.40, oakSh, 0.33, 1.42, 0);
      bag.box(g, 0.66, 0.04, 0.04, frameBlk, -0.31, 1.16, -0.16);
      bag.box(g, 0.66, 0.04, 0.04, frameBlk, -0.31, 0.56, -0.16);

      // 左侧竖挂 3 块高颜值街头涂装滑板板面（火焰橙/赛博青/橄榄金）
      const decks = [
        [-0.51, 0xe06a3c, 0xf6e8c8],
        [-0.31, 0x3894c8, 0x1e2a38],
        [-0.11, 0x567c5c, 0xe8b84c],
      ];
      for (const [dx, c1, c2] of decks) {
        bag.box(g, 0.155, 0.82, 0.022, bag.mat(c1), dx, 1.06, -0.06, -0.14, 0, 0);
        bag.box(g, 0.12, 0.24, 0.026, bag.mat(c2), dx, 1.10, -0.055, -0.14, 0, 0);
        bag.box(g, 0.10, 0.08, 0.026, whiteM, dx, 0.84, -0.02, -0.14, 0, 0);
      }
      // 左侧底层：一块带桥与亮橙轮子的完整滑板横置待出发！
      bag.box(g, 0.56, 0.024, 0.17, oakSh, -0.31, 0.22, 0.04, 0, 0.06, 0);
      for (const [wx, wz] of [[-0.48, -0.03], [-0.48, 0.11], [-0.14, -0.03], [-0.14, 0.11]]) {
        bag.cyl(g, 0.032, 0.032, 0.036, 8, bag.mat(0xe87c38), wx, 0.175, wz, Math.PI / 2, 0, 0);
      }

      // 右侧上中两层：3 个透明亚克力潮鞋收藏展示盒（红白 / 蓝白 / 黑金 高帮篮球鞋！）
      const addSneakerBox = (sx, sy, mainHex, accHex) => {
        bag.box(g, 0.48, 0.28, 0.32, boxGlass, sx, sy + 0.15, 0, 0, 0, 0, false, false);
        bag.box(g, 0.48, 0.022, 0.32, frameBlk, sx, sy + 0.012, 0);
        // 双鞋轮廓（白鞋底 + 高帮撞色鞋身）
        for (const ox of [-0.10, 0.11]) {
          bag.box(g, 0.14, 0.032, 0.24, whiteM, sx + ox, sy + 0.04, 0);
          bag.box(g, 0.13, 0.095, 0.21, bag.mat(mainHex), sx + ox, sy + 0.095, -0.01);
          bag.box(g, 0.125, 0.07, 0.10, bag.mat(accHex), sx + ox, sy + 0.155, -0.06);
        }
      };
      addSneakerBox(0.33, 1.02, 0xd44642, 0xf2f0ea);
      addSneakerBox(0.33, 0.58, 0x2f74b8, 0xf2f0ea);
      // 顶层篮球 + 复古鸭舌帽
      const bball = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.135, 2)), bag.mat(0xdc7232, { roughness: 0.78 }));
      bball.position.set(0.22, 1.57, 0);
      bball.castShadow = true;
      g.add(bball);
      bag.cyl(g, 0.09, 0.10, 0.04, 10, frameBlk, 0.22, 1.45, 0);
      bag.box(g, 0.18, 0.10, 0.20, bag.mat(0x2e4a6e), 0.48, 1.49, 0.02);
      // 底层哑铃健身组（双六角黑钢哑铃）
      for (const dz of [-0.08, 0.09]) {
        bag.cyl(g, 0.018, 0.018, 0.28, 8, steelM, 0.33, 0.21, dz, 0, 0, Math.PI / 2);
        bag.cyl(g, 0.068, 0.068, 0.065, 6, frameBlk, 0.21, 0.21, dz, 0, 0, Math.PI / 2);
        bag.cyl(g, 0.068, 0.068, 0.065, 6, frameBlk, 0.45, 0.21, dz, 0, 0, Math.PI / 2);
      }
      colRadius = { hw: 0.70, hd: 0.30 };
      break;
    }
    case 'vinyl_hifi_wall': {
      // 黑胶唱片发烧墙与 Hi-Fi 音箱（1.88m 宽：中央胡桃木四格满墙黑胶唱片柜 + 直驱唱机 + 暖橙发光胆机功放 + 上方三幅黑胶唱片封面展示槽 + 左右双落地 Hi-Fi 塔式音箱！）
      const walM = bag.woodMat(0x6e4a30, 0.80);
      const walDk = bag.woodMat(0x4a301e, 0.84);
      const spkBaffle = bag.mat(0x262b32, { roughness: 0.76 });
      const tubeGlow = bag.mat(0xffba52, { emissive: 0xff8c24, emissiveIntensity: 1.15, noPixelShade: true });

      // 左右双落地 Hi-Fi 塔式音箱（高 1.16m，胡桃箱体 + 哑光黑障板 + 双黄铜低音振膜 + 高音球顶）
      for (const sx of [-0.77, 0.77]) {
        bag.box(g, 0.30, 1.14, 0.36, walM, sx, 0.59, -0.02);
        bag.box(g, 0.32, 0.05, 0.38, spkBaffle, sx, 0.025, -0.02);
        bag.box(g, 0.25, 1.06, 0.03, spkBaffle, sx, 0.60, 0.16);
        bag.cyl(g, 0.082, 0.082, 0.026, 14, brassM, sx, 0.42, 0.175, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.052, 0.052, 0.032, 12, spkBaffle, sx, 0.42, 0.178, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.078, 0.078, 0.026, 14, brassM, sx, 0.68, 0.175, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.048, 0.048, 0.032, 12, spkBaffle, sx, 0.68, 0.178, Math.PI / 2, 0, 0);
        bag.cyl(g, 0.038, 0.038, 0.026, 10, steelM, sx, 0.94, 0.175, Math.PI / 2, 0, 0);
      }

      // 中央四格胡桃木黑胶唱片柜（正面敞开，装满 32 张清晰醒目的彩色黑胶唱片脊！）
      bag.box(g, 1.14, 0.72, 0.04, walDk, 0, 0.46, -0.23);
      bag.box(g, 0.05, 0.72, 0.46, walM, -0.55, 0.46, -0.02);
      bag.box(g, 0.05, 0.72, 0.46, walM,  0.55, 0.46, -0.02);
      bag.box(g, 1.14, 0.045, 0.46, walM, 0, 0.12, -0.02);
      bag.box(g, 1.18, 0.055, 0.50, walDk, 0, 0.84, -0.02);
      bag.box(g, 1.08, 0.04, 0.44, walM, 0, 0.47, -0.01);
      bag.box(g, 0.04, 0.68, 0.44, walM, 0, 0.47, -0.01);
      for (const lx of [-0.50, 0.50]) {
        for (const lz of [-0.18, 0.18]) bag.cyl(g, 0.026, 0.020, 0.12, 6, spkBaffle, lx, 0.06, lz);
      }
      const lpCols = [0xe4624c, 0xf0be4c, 0x4ca2dc, 0x62b476, 0xf4ece0, 0x9c7ed4, 0x4c5a68, 0xe88e4e];
      for (const [ry, rowSeed] of [[0.295, 0], [0.65, 3]]) {
        for (const [gx0, gx1] of [[-0.50, -0.05], [0.05, 0.50]]) {
          let x = gx0;
          let k = rowSeed;
          while (x < gx1) {
            bag.box(g, 0.040, 0.27, 0.36, bag.mat(lpCols[k % lpCols.length]), x + 0.02, ry, 0.05);
            x += 0.050;
            k++;
          }
        }
      }

      // 台面左侧：直驱发烧黑胶转盘
      bag.box(g, 0.52, 0.075, 0.40, spkBaffle, -0.26, 0.905, 0);
      bag.cyl(g, 0.165, 0.165, 0.022, 18, bag.mat(0x1c1e22), -0.30, 0.955, 0);
      bag.cyl(g, 0.055, 0.055, 0.026, 12, bag.mat(0xd85842), -0.30, 0.960, 0);
      bag.box(g, 0.022, 0.022, 0.24, brassM, -0.09, 0.97, -0.02, 0, -0.28, 0);

      // 台面右侧：暖橙发光真空管胆机功放（4 支发光电子管 + 黄铜旋钮）
      bag.box(g, 0.42, 0.11, 0.34, spkBaffle, 0.28, 0.92, -0.02);
      bag.box(g, 0.40, 0.08, 0.02, steelM, 0.28, 0.92, 0.155);
      bag.cyl(g, 0.024, 0.024, 0.025, 10, brassM, 0.16, 0.92, 0.17, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.024, 0.024, 0.025, 10, brassM, 0.40, 0.92, 0.17, Math.PI / 2, 0, 0);
      for (let t = 0; t < 4; t++) {
        bag.cyl(g, 0.022, 0.024, 0.085, 8, tubeGlow, 0.16 + t * 0.08, 1.015, 0.02, 0, 0, 0, false, false);
      }
      addWarmGlowHalo(g, bag, 1.25, 0.85, 0.24, 0.89, 0.06, { rotX: -Math.PI / 2, opacity: 0.42, color: 0xffa842 });

      // 上方悬浮胡桃木黑胶封面展示槽（3 张经典黑胶唱片封套！）
      bag.box(g, 1.26, 0.04, 0.12, walDk, 0, 1.26, -0.18);
      const sleeves = [
        [-0.38, 0x264b6e, 0xe8b24c, 'circle'],
        [ 0.00, 0xc85442, 0xf2ead8, 'diag'],
        [ 0.38, 0x2d343e, 0x52c4e8, 'prism'],
      ];
      for (const [ax, bgC, fgC, motif] of sleeves) {
        bag.box(g, 0.32, 0.32, 0.025, bag.mat(bgC), ax, 1.44, -0.18, -0.10, 0, 0);
        if (motif === 'circle') bag.cyl(g, 0.09, 0.09, 0.032, 14, bag.mat(fgC), ax, 1.44, -0.17, Math.PI / 2 - 0.10, 0, 0);
        else if (motif === 'diag') bag.box(g, 0.24, 0.09, 0.032, bag.mat(fgC), ax, 1.44, -0.17, -0.10, 0, 0.42);
        else bag.box(g, 0.16, 0.16, 0.032, bag.mat(fgC), ax, 1.44, -0.17, -0.10, 0, Math.PI / 4);
      }
      colRadius = { hw: 0.96, hd: 0.34 };
      break;
    }
    case 'tech_gadget_wall': {
      // 数码极客硬件收藏墙（1.76m×1.88m：下层黑钢收纳柜 + 上层背光洞洞板 + 3把客制化机械键盘阵 + 四旋翼无人机 + 复古微单镜头 + VR头显 + 掌机底座 + 音频耳放！）
      const steelDk = bag.mat(0x262d36, { roughness: 0.62, metalness: 0.30 });
      const pegM = bag.mat(0x323b46, { roughness: 0.78 });
      const walSh = bag.woodMat(0x7c5638, 0.82);
      const ledIce = bag.mat(0x7ae2ff, { emissive: 0x3ec4f0, emissiveIntensity: 0.96, noPixelShade: true });
      const ledAmber = bag.mat(0xffc668, { emissive: 0xf4a234, emissiveIntensity: 0.95, noPixelShade: true });

      // 下层抽屉收纳台 + 上层背光金属洞洞板 + 两层实木展架
      bag.box(g, 1.74, 0.56, 0.46, steelDk, 0, 0.28, 0);
      bag.box(g, 1.78, 0.05, 0.50, walSh, 0, 0.585, 0);
      for (const dx of [-0.54, 0, 0.54]) {
        bag.box(g, 0.50, 0.20, 0.025, pegM, dx, 0.42, 0.235);
        bag.box(g, 0.50, 0.20, 0.025, pegM, dx, 0.17, 0.235);
        bag.box(g, 0.14, 0.02, 0.03, steelM, dx, 0.42, 0.25);
        bag.box(g, 0.14, 0.02, 0.03, steelM, dx, 0.17, 0.25);
      }
      bag.box(g, 1.70, 1.24, 0.05, pegM, 0, 1.24, -0.20);
      bag.box(g, 1.64, 0.024, 0.032, ledIce, 0, 1.84, -0.16, 0, 0, 0, false, false);
      bag.box(g, 0.52, 0.036, 0.22, walSh, -0.56, 1.46, -0.08);
      bag.box(g, 0.52, 0.036, 0.22, walSh,  0.56, 1.46, -0.08);
      bag.box(g, 0.52, 0.036, 0.20, walSh, -0.56, 1.02, -0.09);
      bag.box(g, 0.52, 0.036, 0.20, walSh,  0.56, 1.02, -0.09);

      // 中央竖排 3 把客制化机械键盘收藏阵（复古米橙 / 赛博青蓝 / 黑金客制化）
      const kbs = [
        [1.56, 0xebe2d0, 0xe0743c],
        [1.24, 0x263444, 0x4cc8f4],
        [0.92, 0x24282e, 0xe4b448],
      ];
      for (const [ky, frameC, capC] of kbs) {
        bag.box(g, 0.44, 0.16, 0.036, bag.mat(frameC), 0, ky, -0.14, -0.24, 0, 0);
        bag.box(g, 0.36, 0.11, 0.044, bag.mat(capC), -0.02, ky, -0.135, -0.24, 0, 0);
        bag.box(g, 0.05, 0.11, 0.044, whiteM, 0.17, ky, -0.135, -0.24, 0, 0);
      }

      // 左上搁板：折叠四旋翼航拍无人机
      bag.box(g, 0.16, 0.065, 0.14, bag.mat(0xdce2e8), -0.56, 1.52, -0.06);
      for (const [rx, rz] of [[-0.68, -0.14], [-0.44, -0.14], [-0.68, 0.02], [-0.44, 0.02]]) {
        bag.box(g, 0.12, 0.018, 0.024, steelDk, (rx - 0.56) * 0.5, 1.52, (rz - 0.06) * 0.5, 0, rx < -0.56 ? 0.6 : -0.6, 0);
        bag.cyl(g, 0.065, 0.065, 0.012, 10, steelDk, rx, 1.55, rz);
      }
      // 右上搁板：复古银黑微单相机 + 长焦大炮镜头
      bag.box(g, 0.16, 0.11, 0.08, steelDk, 0.46, 1.54, -0.06);
      bag.box(g, 0.16, 0.035, 0.082, steelM, 0.46, 1.59, -0.06);
      bag.cyl(g, 0.042, 0.046, 0.10, 10, steelDk, 0.46, 1.54, 0.02, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.048, 0.046, 0.16, 10, whiteM, 0.68, 1.56, -0.06);
      bag.cyl(g, 0.049, 0.049, 0.022, 10, bag.mat(0xd44842), 0.68, 1.61, -0.06);

      // 左中搁板：VR 头显支架；右中搁板：复古游戏机/镜头组
      bag.box(g, 0.22, 0.11, 0.12, whiteM, -0.56, 1.12, -0.06);
      bag.box(g, 0.19, 0.07, 0.025, steelDk, -0.56, 1.12, 0.005);
      bag.box(g, 0.18, 0.09, 0.12, bag.mat(0x4c5a68), 0.56, 1.09, -0.06);
      bag.box(g, 0.08, 0.02, 0.02, ledIce, 0.56, 1.11, 0.005, 0, 0, 0, false, false);

      // 下层台面：左侧游戏掌机充电座（发光彩色屏幕+红蓝手柄）+ 中间发烧音频解码耳放（暖橙VU表）+ 右侧监听耳机架
      bag.box(g, 0.28, 0.06, 0.10, steelDk, -0.52, 0.64, 0.02);
      bag.box(g, 0.20, 0.13, 0.025, bag.mat(0x64c8f4, { emissive: 0x3ea8e4, emissiveIntensity: 0.72, noPixelShade: true }), -0.52, 0.72, 0.02, -0.10, 0, 0, false, false);
      bag.box(g, 0.045, 0.13, 0.028, bag.mat(0x44b8f0), -0.64, 0.72, 0.02, -0.10, 0, 0);
      bag.box(g, 0.045, 0.13, 0.028, bag.mat(0xe85a52), -0.40, 0.72, 0.02, -0.10, 0, 0);
      // 中间发烧 DAC/耳放（双暖橙 VU 指针表头）
      bag.box(g, 0.36, 0.11, 0.24, steelDk, 0, 0.665, 0.02);
      bag.box(g, 0.10, 0.055, 0.02, ledAmber, -0.07, 0.675, 0.145, 0, 0, 0, false, false);
      bag.box(g, 0.10, 0.055, 0.02, ledAmber,  0.07, 0.675, 0.145, 0, 0, 0, false, false);
      // 右侧监听头戴耳机支架
      bag.cyl(g, 0.06, 0.07, 0.02, 8, steelDk, 0.54, 0.62, 0.04);
      bag.cyl(g, 0.014, 0.014, 0.24, 6, steelM, 0.54, 0.74, 0.04);
      bag.box(g, 0.14, 0.024, 0.04, steelDk, 0.54, 0.86, 0.04);
      bag.cyl(g, 0.044, 0.044, 0.036, 10, brassM, 0.48, 0.77, 0.04, 0, 0, Math.PI / 2);
      bag.cyl(g, 0.044, 0.044, 0.036, 10, brassM, 0.60, 0.77, 0.04, 0, 0, Math.PI / 2);
      addWarmGlowHalo(g, bag, 1.75, 1.25, 0, 1.22, -0.08, { opacity: 0.26, color: 0x5cc8f4 });
      colRadius = { hw: 0.90, hd: 0.30 };
      break;
    }
    case 'otaku_wall_shelf': {
      // 二次元漫画海报书架（开放式双侧立板 + 背板 + 4 层满排彩脊漫画单行本 + 顶部动漫水彩海报挂画 + 迷你手办与小音箱）
      const shWood = bag.woodMat(0xc49464, 0.84);
      const shDk = bag.woodMat(0x7c5432, 0.86);
      // 开放式书柜外框（左右侧立板 + 浅米背板 + 5 层搁板，正面完全敞开露出全部彩色漫画书脊！）
      bag.box(g, 0.06, 1.62, 0.40, shWood, -0.83, 0.81, 0);
      bag.box(g, 0.06, 1.62, 0.40, shWood,  0.83, 0.81, 0);
      bag.box(g, 1.64, 1.56, 0.05, bag.mat(0xf0e7d8, { roughness: 0.90 }), 0, 0.80, -0.17);
      bag.box(g, 1.72, 0.08, 0.42, shDk, 0, 0.04, 0);
      for (const sy of [0.10, 0.46, 0.82, 1.18, 1.56]) {
        bag.box(g, 1.68, 0.045, 0.41, shDk, 0, sy, 0);
      }
      // 4 排彩色漫画单行本（每套连贯色系书脊，靠前齐平展示）
      const mangaPal = [0xe07884, 0x5ca4d4, 0xe4b856, 0x7ab47e, 0xa288cc, 0xeb9462, 0x56b4b8, 0xd4789c];
      const rowYs = [0.27, 0.63, 0.99, 1.35];
      for (let r = 0; r < rowYs.length; r++) {
        let bx = -0.74;
        let idx = r * 5;
        while (bx < 0.72) {
          const bw = 0.056 + ((idx % 3) * 0.014);
          const bh = 0.25 + ((idx % 4) * 0.018);
          const col = mangaPal[Math.floor(idx / 3) % mangaPal.length];
          bag.box(g, bw, bh, 0.28, bag.mat(col, { roughness: 0.82 }), bx + bw * 0.5, rowYs[r] - 0.145 + bh * 0.5, 0.03);
          bx += bw + 0.012;
          idx++;
        }
      }
      // 顶层摆件：立式动漫收藏画板 + 迷你圆团子 + 头戴耳机
      const posterTex = makeTextCanvasTexture(bag, 256, 176, (ctx, W, H) => {
        const grd = ctx.createLinearGradient(0, 0, W, H);
        grd.addColorStop(0, '#5a94c8');
        grd.addColorStop(0.55, '#a890d2');
        grd.addColorStop(1, '#f0b8c8');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,250,232,0.85)';
        ctx.beginPath(); ctx.arc(54, 48, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(14, 118, W - 28, 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('STARLIGHT CLUB', W / 2, 146);
      });
      const posterM = posterTex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.78 })) : bag.mat(0x8898cc);
      bag.box(g, 0.88, 0.60, 0.05, shDk, 0, 1.94, -0.10);
      bag.box(g, 0.80, 0.52, 0.06, posterM, 0, 1.94, -0.09, 0, 0, 0, false, true);
      // 左侧迷你手办 + 右侧小音箱
      bag.cyl(g, 0.08, 0.09, 0.03, 8, darkM, -0.60, 1.60, 0.04);
      bag.cyl(g, 0.04, 0.07, 0.18, 8, bag.mat(0x52c2be), -0.60, 1.71, 0.04);
      bag.box(g, 0.16, 0.22, 0.16, darkM, 0.62, 1.70, 0.02);
      bag.cyl(g, 0.05, 0.05, 0.02, 8, brassM, 0.62, 1.72, 0.10, Math.PI / 2, 0, 0);
      colRadius = { hw: 0.90, hd: 0.28 };
      break;
    }
    case 'geek_rig': {
      // 三屏极客硬件主机桌（宽幅胡桃木桌 + 三联代码/波形屏 + 侧透发光风扇水冷机箱 + 机械键盘 + 双监听音箱 + 电竞椅）
      const deskTopM = bag.woodMat(0x5e4330, 0.82);
      const frameIron = bag.mat(0x28303a, { roughness: 0.66, metalness: 0.28 });
      const matDesk = bag.mat(0x2d3540, { roughness: 0.92 });
      const rgbCyan = bag.mat(0x7be0ff, { roughness: 0.35, emissive: 0x44b8f0, emissiveIntensity: 0.75, noPixelShade: true });
      const rgbAmber = bag.mat(0xffd27a, { roughness: 0.35, emissive: 0xf09c38, emissiveIntensity: 0.70, noPixelShade: true });
      const glassPC = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0.28, noPixelShade: true });

      // 桌腿钢架 + 桌面 + 超大桌垫
      for (const lx of [-0.94, 0.94]) {
        bag.box(g, 0.06, 0.74, 0.72, frameIron, lx, 0.37, 0);
      }
      bag.box(g, 1.94, 0.08, 0.06, frameIron, 0, 0.68, -0.34);
      bag.box(g, 2.06, 0.06, 0.86, deskTopM, 0, 0.76, 0);
      bag.box(g, 1.18, 0.015, 0.44, matDesk, -0.12, 0.798, 0.12, 0, 0, 0, false, true);

      // 三联显示器（中主屏 + 左竖屏代码 + 右监控波形屏）
      const mkScrMat = (bg, col1, col2, lines) => {
        const tx = makeTextCanvasTexture(bag, 256, 144, (ctx, W, H) => {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = col1;
          for (let i = 0; i < lines; i++) {
            ctx.fillRect(14, 16 + i * 18, 52 + ((i * 37) % 148), 9);
          }
          ctx.strokeStyle = col2;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(14, H - 22);
          ctx.lineTo(68, H - 48);
          ctx.lineTo(126, H - 28);
          ctx.lineTo(186, H - 62);
          ctx.lineTo(W - 16, H - 36);
          ctx.stroke();
        });
        return tx
          ? bag.trackMat(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45, emissive: 0x1e384e, emissiveIntensity: 0.35 }))
          : bag.mat(0x284a66);
      };
      const scrMid = mkScrMat('#142230', '#58c4f4', '#f2b84b', 5);
      const scrSide = mkScrMat('#19242e', '#68d49c', '#58b8e8', 6);
      // 支架与中屏 + 顶部护眼屏幕挂灯
      bag.box(g, 0.08, 0.34, 0.06, frameIron, -0.14, 0.96, -0.26);
      bag.box(g, 0.76, 0.44, 0.05, frameIron, -0.14, 1.16, -0.22);
      bag.box(g, 0.70, 0.38, 0.06, scrMid, -0.14, 1.16, -0.21, 0, 0, 0, false, false);
      bag.cyl(g, 0.016, 0.016, 0.46, 8, frameIron, -0.14, 1.395, -0.18, 0, 0, Math.PI / 2);
      bag.box(g, 0.42, 0.012, 0.022, bag.mat(0xfff6e4, { emissive: 0xffe8b8, emissiveIntensity: 1.05, noPixelShade: true }), -0.14, 1.38, -0.175, 0, 0, 0, false, false);
      // 左斜竖屏
      bag.box(g, 0.34, 0.50, 0.05, frameIron, -0.72, 1.18, -0.12, 0, 0.34, 0);
      bag.box(g, 0.29, 0.44, 0.06, scrSide, -0.71, 1.18, -0.11, 0, 0.34, 0, false, false);
      // 右斜副屏
      bag.box(g, 0.46, 0.34, 0.05, frameIron, 0.42, 1.14, -0.12, 0, -0.32, 0);
      bag.box(g, 0.41, 0.29, 0.06, scrSide, 0.41, 1.14, -0.11, 0, -0.32, 0, false, false);

      // 机械键盘 + 鼠标 + 监听音箱
      bag.box(g, 0.46, 0.032, 0.16, frameIron, -0.16, 0.815, 0.16);
      bag.box(g, 0.42, 0.015, 0.11, rgbCyan, -0.16, 0.832, 0.16, 0, 0, 0, false, false);
      bag.box(g, 0.08, 0.03, 0.12, frameIron, 0.22, 0.815, 0.16);
      bag.box(g, 0.15, 0.24, 0.17, frameIron, -0.92, 0.91, -0.22, 0, 0.2, 0);
      bag.cyl(g, 0.05, 0.05, 0.02, 8, rgbAmber, -0.90, 0.88, -0.13, Math.PI / 2, 0, 0);

      // 侧透水冷全塔主机（右端桌面，内部双发光风扇环 + 显卡块）
      bag.box(g, 0.26, 0.52, 0.48, frameIron, 0.84, 1.05, -0.06);
      bag.box(g, 0.025, 0.44, 0.40, glassPC, 0.70, 1.05, -0.06, 0, 0, 0, false, false);
      bag.cyl(g, 0.065, 0.065, 0.02, 10, rgbCyan, 0.74, 1.16, -0.14, 0, 0, Math.PI / 2, false, false);
      bag.cyl(g, 0.065, 0.065, 0.02, 10, rgbAmber, 0.74, 0.96, -0.14, 0, 0, Math.PI / 2, false, false);
      bag.box(g, 0.16, 0.06, 0.30, bag.mat(0x4a5562), 0.82, 1.02, -0.04);

      // 电竞工学椅（面向屏幕）
      const chairM = bag.mat(0x323b46, { roughness: 0.82 });
      bag.cyl(g, 0.04, 0.05, 0.34, 8, frameIron, 0, 0.22, 0.74);
      bag.cyl(g, 0.26, 0.28, 0.05, 8, frameIron, 0, 0.05, 0.74);
      bag.box(g, 0.54, 0.10, 0.50, chairM, 0, 0.44, 0.74);
      bag.box(g, 0.50, 0.68, 0.10, chairM, 0, 0.80, 0.95, -0.10, 0, 0);
      bag.box(g, 0.28, 0.10, 0.06, accentM, 0, 1.06, 0.90);
      colRadius = { hw: 1.06, hd: 0.95 };
      break;
    }
    case 'lab_bench': {
      // 科研精密实验台（耐腐蚀深灰台面 + 上层试剂架 + 双目光学显微镜 + 绿屏示波器 + 彩色试剂试管架 + 电路焊接板 + 转凳）
      const topM = bag.mat(0x3a444e, { roughness: 0.72 });
      const labCab = bag.mat(0xe6e9ec, { roughness: 0.80 });
      const labMetal = bag.mat(0x7c8a98, { roughness: 0.52, metalness: 0.32 });
      const glassTube = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0.42, noPixelShade: true });

      // 主柜架 + 实验台面 + 顶层试剂架
      bag.box(g, 1.88, 0.74, 0.78, labCab, 0, 0.37, 0);
      bag.box(g, 1.96, 0.07, 0.86, topM, 0, 0.78, 0);
      for (const dx of [-0.56, 0.0, 0.56]) {
        bag.box(g, 0.50, 0.22, 0.03, whiteM, dx, 0.52, 0.40);
        bag.box(g, 0.14, 0.025, 0.03, labMetal, dx, 0.52, 0.42);
        bag.box(g, 0.50, 0.30, 0.03, whiteM, dx, 0.22, 0.40);
        bag.box(g, 0.14, 0.025, 0.03, labMetal, dx, 0.22, 0.42);
      }
      // 上层试剂架（背侧双立柱 + 隔板 + 琥珀/透明试剂瓶）
      for (const px of [-0.88, 0.88]) {
        bag.box(g, 0.06, 0.78, 0.06, labMetal, px, 1.20, -0.34);
      }
      bag.box(g, 1.86, 0.05, 0.28, labCab, 0, 1.46, -0.26);
      const bottleCols = [0xa86434, 0x529cc8, 0xd8a84a, 0x5ea678, 0xc86e74, 0xa86434];
      for (let i = 0; i < bottleCols.length; i++) {
        const bx = -0.68 + i * 0.27;
        bag.cyl(g, 0.055, 0.06, 0.17, 8, bag.mat(bottleCols[i], { roughness: 0.62 }), bx, 1.57, -0.26);
        bag.cyl(g, 0.028, 0.028, 0.05, 8, darkM, bx, 1.67, -0.26);
      }

      // 左侧：数字示波器（清晰绿波屏幕 + 旋钮）
      const oscTex = makeTextCanvasTexture(bag, 192, 128, (ctx, W, H) => {
        ctx.fillStyle = '#12241c';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(84,180,120,0.22)';
        ctx.lineWidth = 1;
        for (let gx = 24; gx < W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
        for (let gy = 24; gy < H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
        ctx.strokeStyle = '#5ee896';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let x = 6; x < W - 6; x += 4) {
          const y = H / 2 + Math.sin(x * 0.085) * 32;
          if (x === 6) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      const oscScr = oscTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ map: oscTex, roughness: 0.42, emissive: 0x1c5c36, emissiveIntensity: 0.42 }))
        : bag.mat(0x286844);
      bag.box(g, 0.46, 0.28, 0.26, labCab, -0.64, 0.96, -0.10);
      bag.box(g, 0.30, 0.20, 0.03, oscScr, -0.70, 0.97, 0.03, 0, 0, 0, false, false);
      bag.cyl(g, 0.024, 0.024, 0.03, 8, darkM, -0.47, 1.01, 0.04, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.024, 0.024, 0.03, 8, brassM, -0.47, 0.92, 0.04, Math.PI / 2, 0, 0);

      // 中间：精密双目光学显微镜 + 绿色 PCB 电路板
      bag.box(g, 0.22, 0.04, 0.26, labCab, -0.02, 0.84, 0.02);
      bag.box(g, 0.07, 0.28, 0.08, labCab, -0.02, 0.99, -0.08, 0.16, 0, 0);
      bag.box(g, 0.16, 0.02, 0.16, darkM, -0.02, 0.95, 0.04);
      bag.cyl(g, 0.028, 0.032, 0.16, 8, darkM, -0.02, 1.15, 0.02, -0.42, 0, 0);
      bag.box(g, 0.28, 0.02, 0.20, bag.mat(0x2e7a4c), 0.32, 0.83, 0.18, 0, 0.12, 0);
      bag.box(g, 0.07, 0.03, 0.07, darkM, 0.32, 0.85, 0.18);

      // 右侧：彩色试剂试管架（5 支彩色试剂管）
      bag.box(g, 0.42, 0.04, 0.12, woodM, 0.64, 0.84, -0.06);
      bag.box(g, 0.42, 0.03, 0.10, woodM, 0.64, 0.98, -0.06);
      for (const tx of [0.46, 0.82]) bag.box(g, 0.03, 0.16, 0.09, woodM, tx, 0.91, -0.06);
      const liqCols = [0x4cc4e8, 0xe8a444, 0xe46c84, 0x5ec884, 0x9c82dc];
      for (let i = 0; i < 5; i++) {
        const rx = 0.50 + i * 0.07;
        bag.cyl(g, 0.018, 0.018, 0.20, 8, glassTube, rx, 0.96, -0.06, 0, 0, 0, false, false);
        bag.cyl(g, 0.014, 0.014, 0.09, 8, bag.mat(liqCols[i], { roughness: 0.55 }), rx, 0.90, -0.06);
      }

      // 前方实验圆转凳
      bag.cyl(g, 0.20, 0.22, 0.05, 10, labMetal, 0, 0.05, 0.72);
      bag.cyl(g, 0.035, 0.045, 0.44, 8, labMetal, 0, 0.27, 0.72);
      bag.cyl(g, 0.19, 0.19, 0.07, 12, bag.mat(0x3a4856), 0, 0.52, 0.72);
      colRadius = { hw: 1.00, hd: 0.92 };
      break;
    }
    case 'tomato_clock_stand': {
      // 番茄专注落地钟（原木落地钟柜 + 复古番茄红圆盘表盘 + 绿叶顶饰 + 黄铜钟摆）
      const bodyM = item.color ? bag.mat(resolveCampusColorInt(item.color, 0xc89b6e)) : woodM;
      const tomM = bag.mat(0xd85c48, { roughness: 0.72 });
      const dialM = bag.mat(0xf8f5ec, { roughness: 0.82 });
      const goldM = bag.mat(0xe6be54, { roughness: 0.42, metalness: 0.35 });
      const leafM = bag.mat(0x52a85e, { roughness: 0.80 });
      bag.box(g, 0.64, 0.14, 0.44, darkM, 0, 0.07, 0);
      bag.box(g, 0.54, 1.38, 0.36, bodyM, 0, 0.83, 0);
      bag.box(g, 0.34, 0.72, 0.06, bag.mat(0x283240), 0, 0.68, 0.16);
      bag.cyl(g, 0.02, 0.02, 0.44, 6, goldM, 0, 0.76, 0.19);
      bag.cyl(g, 0.09, 0.09, 0.05, 10, goldM, 0, 0.50, 0.19, Math.PI / 2);
      // 顶部圆润番茄钟头
      bag.cyl(g, 0.32, 0.34, 0.28, 12, tomM, 0, 1.72, 0, Math.PI / 2);
      bag.cyl(g, 0.23, 0.23, 0.04, 12, dialM, 0, 1.72, 0.14, Math.PI / 2);
      bag.box(g, 0.03, 0.14, 0.03, darkM, 0, 1.77, 0.17);
      bag.box(g, 0.12, 0.03, 0.03, tomM, 0.05, 1.72, 0.17);
      bag.box(g, 0.24, 0.08, 0.18, leafM, 0, 2.06, 0);
      bag.box(g, 0.10, 0.12, 0.10, leafM, 0, 2.13, 0);
      colRadius = { hw: 0.42, hd: 0.34 };
      break;
    }
    case 'cloud_sofa': {
      // 云朵软糯双人沙发（圆润奶油云朵靠背与扶手 + 暖木短腿 + 星光抱枕）
      const cloudHex = item.color ? resolveCampusColorInt(item.color, 0xe4eef8) : 0xe4eef8;
      const cloudM = bag.fabricMat(cloudHex, 0.90);
      const cushionM = bag.fabricMat(0xf4d26c, 0.88);
      const cushion2M = bag.fabricMat(0x8cb8e4, 0.88);
      for (const lx of [-0.76, 0.76]) for (const lz of [-0.30, 0.30]) {
        bag.cyl(g, 0.055, 0.045, 0.16, 8, woodM, lx, 0.08, lz);
      }
      bag.box(g, 1.78, 0.32, 0.86, cloudM, 0, 0.30, 0.04);
      // 云朵波浪靠背（3 朵蓬松云瓣）
      bag.box(g, 0.68, 0.68, 0.28, cloudM, -0.54, 0.66, -0.28);
      bag.box(g, 0.74, 0.80, 0.30, cloudM,  0.00, 0.72, -0.28);
      bag.box(g, 0.68, 0.68, 0.28, cloudM,  0.54, 0.66, -0.28);
      // 圆润扶手
      bag.box(g, 0.26, 0.44, 0.82, cloudM, -0.84, 0.50, 0.04);
      bag.box(g, 0.26, 0.44, 0.82, cloudM,  0.84, 0.50, 0.04);
      // 双色软抱枕
      bag.box(g, 0.34, 0.30, 0.14, cushionM, -0.44, 0.58, -0.06, -0.18, 0.22, 0.08);
      bag.box(g, 0.32, 0.28, 0.14, cushion2M, 0.46, 0.56, -0.06, -0.16, -0.20, -0.06);
      colRadius = { hw: 1.00, hd: 0.54 };
      break;
    }
    case 'study_trophy_shelf': {
      // 学霸荣誉书架（实木三层展柜 + 顶层金色星辉奖杯 + 彩色学科教材 + 番茄小立牌）
      const frameM = item.color ? bag.woodMat(resolveCampusColorInt(item.color, 0xa87648), 0.85) : woodM;
      const goldM = bag.mat(0xefc444, { roughness: 0.38, metalness: 0.42 });
      bag.box(g, 1.38, 0.08, 0.44, frameM, 0, 0.04, 0);
      bag.box(g, 0.08, 1.66, 0.42, frameM, -0.65, 0.87, 0);
      bag.box(g, 0.08, 1.66, 0.42, frameM,  0.65, 0.87, 0);
      bag.box(g, 1.34, 1.66, 0.05, bag.mat(0xeadcc6), 0, 0.87, -0.19);
      for (const sy of [0.56, 1.08, 1.66]) bag.box(g, 1.38, 0.06, 0.44, frameM, 0, sy, 0);
      // 顶层金色荣誉奖杯
      bag.box(g, 0.22, 0.08, 0.18, darkM, 0, 1.15, 0);
      bag.cyl(g, 0.04, 0.07, 0.16, 8, goldM, 0, 1.26, 0);
      bag.cyl(g, 0.14, 0.08, 0.20, 10, goldM, 0, 1.42, 0);
      bag.box(g, 0.18, 0.16, 0.16, bag.mat(0xd85c48), -0.38, 1.20, 0);
      bag.box(g, 0.18, 0.24, 0.16, bag.mat(0x2b78b8),  0.38, 1.24, 0);
      // 下两层彩色典藏书排
      const bCols = [0x2b78b8, 0xd85c48, 0x4e8c58, 0xdfa944, 0x8a82ba, 0xc87452];
      for (const rowY of [0.24, 0.74]) {
        for (let i = 0; i < 6; i++) {
          bag.box(g, 0.14, 0.32 + (i % 2) * 0.06, 0.26, bag.mat(bCols[(i + (rowY > 0.5 ? 2 : 0)) % bCols.length]), -0.45 + i * 0.18, rowY, 0.02);
        }
      }
      colRadius = { hw: 0.74, hd: 0.30 };
      break;
    }
    case 'sakura_bonsai': {
      // 海棠花枝盆景（青瓷素雅方盆 + 苍劲古枝 + 层叠北航海棠粉花簇）
      const petalHex = item.color ? resolveCampusColorInt(item.color, 0xf2a4bc) : 0xf2a4bc;
      const potM = bag.mat(0xeef2f4, { roughness: 0.72 });
      const potRimM = bag.mat(0x76a2b8, { roughness: 0.76 });
      const trunkM = bag.mat(0x5c3e2a, { roughness: 0.90 });
      const pink1M = bag.mat(petalHex, { roughness: 0.82 });
      const pink2M = bag.mat(0xfce0ea, { roughness: 0.80 });
      bag.box(g, 0.64, 0.36, 0.64, potM, 0, 0.18, 0);
      bag.box(g, 0.70, 0.07, 0.70, potRimM, 0, 0.37, 0);
      bag.box(g, 0.54, 0.05, 0.54, bag.mat(0x584638), 0, 0.39, 0);
      bag.cyl(g, 0.06, 0.09, 0.72, 8, trunkM, -0.04, 0.72, 0, 0, 0, -0.14);
      bag.cyl(g, 0.04, 0.06, 0.52, 7, trunkM,  0.18, 1.04, 0.06, 0.10, 0, -0.58);
      bag.cyl(g, 0.04, 0.05, 0.44, 7, trunkM, -0.22, 1.12, -0.04, -0.08, 0, 0.48);
      const clusters = [
        [ 0.00, 1.38,  0.00, 0.34, pink1M],
        [ 0.36, 1.24,  0.12, 0.28, pink2M],
        [-0.36, 1.30, -0.08, 0.26, pink1M],
        [ 0.14, 1.54, -0.14, 0.24, pink2M],
        [-0.14, 1.12,  0.22, 0.22, pink1M],
      ];
      for (const [cx, cy, cz, cr, cm] of clusters) {
        const ico = bag.trackGeo(new THREE.IcosahedronGeometry(cr, 1));
        const m = new THREE.Mesh(ico, cm);
        m.position.set(cx, cy, cz);
        g.add(m);
      }
      colRadius = { hw: 0.44, hd: 0.44 };
      break;
    }
    case 'star_projector': {
      // 星空氛围投影仪（原木三脚托座 + 星蓝光学球罩 + 暖金星光环）
      const domeHex = item.color ? resolveCampusColorInt(item.color, 0x4b5ca8) : 0x4b5ca8;
      const domeM = bag.mat(domeHex, { roughness: 0.45, metalness: 0.18 });
      const glowM = bag.mat(0xffe688, { roughness: 0.3, emissive: 0xdca830, emissiveIntensity: 0.45 });
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        bag.cyl(g, 0.03, 0.035, 0.56, 6, woodM, Math.cos(a) * 0.16, 0.26, Math.sin(a) * 0.16, Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24);
      }
      bag.cyl(g, 0.22, 0.18, 0.14, 12, darkM, 0, 0.56, 0);
      const sph = bag.trackGeo(new THREE.IcosahedronGeometry(0.24, 1));
      const sm = new THREE.Mesh(sph, domeM);
      sm.position.set(0, 0.80, 0);
      g.add(sm);
      // 环绕金色星环 + 浮空像素星点
      bag.box(g, 0.62, 0.035, 0.62, glowM, 0, 0.80, 0, 0.26, 0.4, 0.12);
      for (const [sx, sy, sz] of [[-0.22, 1.18, 0.12], [0.24, 1.24, -0.08], [0.02, 1.36, 0.06]]) {
        bag.box(g, 0.07, 0.07, 0.07, glowM, sx, sy, sz, 0.4, 0.4, 0.4);
      }
      addWarmGlowHalo(g, bag, 2.05, 2.05, 0, 0.012, 0, { rotX: -Math.PI / 2, opacity: 0.26, color: 0x86b6ff });
      colRadius = { hw: 0.36, hd: 0.36 };
      break;
    }
    case 'buaa_rocket_model': {
      // 长征火箭模型架（北航特色发射台底座 + 白色箭体 + 蓝金涂装 + 4 枚助推器 + 红色整流罩）
      const accentHex = item.color ? resolveCampusColorInt(item.color, 0x2b78b8) : 0x2b78b8;
      const bodyW = bag.mat(0xf2f4f8, { roughness: 0.72 });
      const accM = bag.mat(accentHex, { roughness: 0.65 });
      const redM = bag.mat(0xc95248, { roughness: 0.68 });
      const padM = bag.mat(0x323d4a, { roughness: 0.80 });
      bag.cyl(g, 0.52, 0.58, 0.16, 12, padM, 0, 0.08, 0);
      bag.cyl(g, 0.42, 0.46, 0.06, 12, accM, 0, 0.19, 0);
      // 核心箭体
      bag.cyl(g, 0.15, 0.17, 1.36, 10, bodyW, 0, 0.90, 0);
      bag.cyl(g, 0.16, 0.16, 0.18, 10, accM, 0, 1.24, 0);
      // 整流罩圆锥
      const noseGeo = bag.trackGeo(new THREE.ConeGeometry(0.155, 0.40, 10));
      const nose = new THREE.Mesh(noseGeo, redM);
      nose.position.set(0, 1.78, 0);
      g.add(nose);
      // 4 枚对称助推器
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const bx = Math.cos(a) * 0.22;
        const bz = Math.sin(a) * 0.22;
        bag.cyl(g, 0.065, 0.075, 0.68, 8, bodyW, bx, 0.58, bz);
        const bc = bag.trackGeo(new THREE.ConeGeometry(0.068, 0.16, 8));
        const bm = new THREE.Mesh(bc, accM);
        bm.position.set(bx, 1.00, bz);
        g.add(bm);
      }
      // 发射塔侧架
      bag.box(g, 0.08, 1.50, 0.14, bag.mat(0x526478), -0.38, 0.92, -0.06);
      bag.box(g, 0.24, 0.06, 0.08, bag.mat(0xdfa944), -0.24, 1.40, -0.06);
      colRadius = { hw: 0.60, hd: 0.60 };
      break;
    }
    case 'golden_piano': {
      // 星光纪念三角钢琴（典雅蓝黑漆面琴身 + 金色滚边 + 支起琴盖 + 黑白琴键 + 琴凳）
      const bodyHex = item.color ? resolveCampusColorInt(item.color, 0x243452) : 0x243452;
      const bodyM = bag.mat(bodyHex, { roughness: 0.42, metalness: 0.12 });
      const goldM = bag.mat(0xe8bf52, { roughness: 0.36, metalness: 0.38 });
      // 三根琴腿
      for (const [lx, lz] of [[-0.64, 0.34], [0.64, 0.34], [-0.26, -0.62]]) {
        bag.cyl(g, 0.055, 0.045, 0.68, 8, bodyM, lx, 0.34, lz);
      }
      // 琴身主箱体与弧尾
      bag.box(g, 1.42, 0.28, 0.86, bodyM, 0, 0.78, 0.04);
      bag.box(g, 0.86, 0.28, 0.56, bodyM, -0.26, 0.78, -0.52);
      bag.box(g, 1.46, 0.04, 0.90, goldM, 0, 0.66, 0.04);
      // 微启斜撑琴盖 + 金撑杆
      bag.box(g, 1.38, 0.04, 1.12, bodyM, 0.06, 1.12, -0.14, 0, 0, -0.28);
      bag.cyl(g, 0.018, 0.018, 0.44, 6, goldM, 0.52, 1.06, -0.10);
      // 琴键与谱架
      bag.box(g, 1.24, 0.06, 0.24, bag.mat(0xf8f8f5), 0, 0.74, 0.50);
      for (let i = -5; i <= 5; i++) {
        if (i % 3 === 0) continue;
        bag.box(g, 0.05, 0.03, 0.14, darkM, i * 0.10, 0.78, 0.46);
      }
      // 琴凳
      bag.box(g, 0.66, 0.08, 0.32, bodyM, 0, 0.46, 0.86);
      for (const sx of [-0.26, 0.26]) bag.box(g, 0.06, 0.44, 0.26, bodyM, sx, 0.22, 0.86);
      colRadius = { hw: 0.88, hd: 0.98 };
      break;
    }
    case 'astro_cat_capsule': {
      // 太空舱猫爬架（原木底座 + 航空天蓝立柱 + 透明圆顶观星太空舱 + 暖软猫垫 + 小行星挂球）
      const podHex = item.color ? resolveCampusColorInt(item.color, 0x58b4dc) : 0x58b4dc;
      const podM = bag.mat(podHex, { roughness: 0.55 });
      const domeM = bag.mat(0xc8ecff, { roughness: 0.22, transparent: true, opacity: 0.46 });
      bag.box(g, 0.92, 0.08, 0.78, woodM, 0, 0.04, 0);
      bag.cyl(g, 0.08, 0.08, 0.96, 8, bag.mat(0xd8c49e), -0.24, 0.52, -0.12);
      bag.cyl(g, 0.08, 0.08, 0.56, 8, bag.mat(0xd8c49e),  0.26, 0.32,  0.14);
      bag.box(g, 0.44, 0.06, 0.44, woodM, 0.26, 0.62, 0.14);
      // 顶层太空舱底座 + 透明玻璃罩 + 暖黄小软垫
      bag.cyl(g, 0.38, 0.34, 0.18, 12, podM, -0.16, 1.04, -0.08);
      bag.cyl(g, 0.30, 0.30, 0.06, 12, bag.mat(0xf4d47c), -0.16, 1.14, -0.08);
      const capGeo = bag.trackGeo(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55));
      const cap = new THREE.Mesh(capGeo, domeM);
      cap.position.set(-0.16, 1.12, -0.08);
      g.add(cap);
      colRadius = { hw: 0.52, hd: 0.46 };
      break;
    }
    case 'potted_plant':
    default: {
      const potM = bag.mat(0xc87452, { roughness: 0.88 });
      const rimM = bag.mat(0xb26242, { roughness: 0.86 });
      bag.cyl(g, 0.33, 0.23, 0.44, 10, potM, 0, 0.22, 0);
      bag.cyl(g, 0.37, 0.35, 0.09, 10, rimM, 0, 0.44, 0);
      bag.cyl(g, 0.31, 0.31, 0.04, 10, bag.mat(CAMPUS_PALETTE.soil, { roughness: 0.96 }), 0, 0.46, 0);
      if (treeShared) {
        addCozyTree(g, bag, treeShared, 'shrub', 0, 0.45, 0, 0.48, 0.4, 301 + Math.round((item.x || 0) * 13));
      } else {
        const sph = bag.trackGeo(new THREE.IcosahedronGeometry(0.42, 1));
        const m = new THREE.Mesh(sph, bag.mat(0x4c9e54));
        m.position.set(0, 0.72, 0);
        g.add(m);
      }
      colRadius = { hw: 0.42, hd: 0.42 };
      break;
    }
  }

  // 自动为全部落地家具补充柔和接触阴影贴片（共享 64×64 径向影，彻底消除家具飘浮感）
  const NO_FLOOR_SHADOW_TYPES = new Set(['blackboard', 'bulletin_board', 'club_sign', 'banner_flag', 'string_lights', 'otaku_wall_shelf', 'arch_frame', 'model_plane']);
  if (!NO_FLOOR_SHADOW_TYPES.has(item.type) && colRadius.hw > 0.15 && colRadius.hd > 0.15) {
    addSoftShadowPad(g, bag, colRadius.hw * 2.15, colRadius.hd * 2.15, 0, 0.009, 0, 0.26);
  }

  batchStaticSubtree(g, bag, {
    skipNode: (o) => Number.isInteger(o.userData?.vcSubSeatIndex) || Boolean(o.userData?.vcInteract),
  });
  g.userData.vcCol = {
    hw: +(colRadius.hw * itemScale).toFixed(2),
    hd: +(colRadius.hd * itemScale).toFixed(2),
  };
  return g;
}

// =========================================================================
// 2.5 第 3 层：AI 安全积木定制 3D 摆件渲染器（纯 JSON 几何原语 + 自动接地 + 校园画风同化）
// =========================================================================
export function buildCustomPropMesh(prop, bag, baseY = 0.11) {
  const g = new THREE.Group();
  const sc = Math.max(0.65, Math.min(1.4, Number(prop.scale) || 1.0));
  g.position.set(prop.x || 0, baseY, prop.z || 0);
  g.rotation.y = prop.rot || 0;
  if (sc !== 1) g.scale.setScalar(sc);
  g.userData.vcDecoId = prop.id;
  g.userData.vcDecoType = 'custom_prop';
  g.userData.vcIsCustomProp = true;
  g.userData.vcPropName = prop.name || '定制摆件';

  const parts = Array.isArray(prop.parts) ? prop.parts.slice(0, 24) : [];
  let minY = Infinity;
  let maxX = 0.25;
  let maxZ = 0.25;

  for (const p of parts) {
    const halfH = p.shape === 'sphere' ? (Number(p.r) || 0.2) : ((Number(p.h) || 0.2) * 0.5);
    const bot = (Number(p.y) || 0.2) - halfH;
    if (bot < minY) minY = bot;
  }
  const groundLift = Number.isFinite(minY) ? -minY : 0;

  for (const p of parts) {
    const colInt = resolveCampusColorInt(p.color, 0xc89b6e);
    const mat = p.emissive
      ? bag.mat(colInt, { roughness: 0.65, emissive: colInt, emissiveIntensity: 0.55 })
      : bag.mat(colInt, { roughness: 0.86 });
    const px = Number(p.x) || 0;
    const py = (Number(p.y) || 0.2) + groundLift;
    const pz = Number(p.z) || 0;
    const rx = Number(p.rx) || 0;
    const ry = Number(p.ry) || 0;
    const rz = Number(p.rz) || 0;

    if (p.shape === 'cyl') {
      const rt = Math.max(0.03, Math.min(1.2, Number(p.rTop ?? p.r) || 0.16));
      const rb = Math.max(0.03, Math.min(1.2, Number(p.rBot ?? p.r) || 0.16));
      const hh = Math.max(0.04, Math.min(3.0, Number(p.h) || 0.5));
      bag.cyl(g, rt, rb, hh, 10, mat, px, py, pz, rx, ry, rz);
      maxX = Math.max(maxX, Math.abs(px) + Math.max(rt, rb));
      maxZ = Math.max(maxZ, Math.abs(pz) + Math.max(rt, rb));
    } else if (p.shape === 'sphere') {
      const r = Math.max(0.04, Math.min(1.0, Number(p.r) || 0.2));
      const geo = bag.trackGeo(new THREE.IcosahedronGeometry(r, 1));
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      maxX = Math.max(maxX, Math.abs(px) + r);
      maxZ = Math.max(maxZ, Math.abs(pz) + r);
    } else if (p.shape === 'cone') {
      const r = Math.max(0.04, Math.min(1.1, Number(p.r) || 0.24));
      const hh = Math.max(0.06, Math.min(2.4, Number(p.h) || 0.5));
      const geo = bag.trackGeo(new THREE.ConeGeometry(r, hh, 10));
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      maxX = Math.max(maxX, Math.abs(px) + r);
      maxZ = Math.max(maxZ, Math.abs(pz) + r);
    } else if (p.shape === 'sign') {
      const sw = Math.max(0.3, Math.min(2.8, Number(p.w) || 1.0));
      const sh = Math.max(0.18, Math.min(1.2, Number(p.h) || 0.34));
      const frameM = bag.mat(CAMPUS_PALETTE.frameDark, { roughness: 0.78 });
      const bgHex = '#' + colInt.toString(16).padStart(6, '0');
      const labelTxt = String(p.text || prop.name || '社团标志').slice(0, 18);
      const tex = makeTextCanvasTexture(bag, 320, 110, (ctx, W, H) => {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,250,235,0.55)';
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        ctx.fillStyle = '#faf8f2';
        ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelTxt, W / 2, H / 2);
      });
      const signM = tex ? bag.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 })) : mat;
      bag.box(g, sw + 0.08, sh + 0.08, 0.08, frameM, px, py, pz, rx, ry, rz);
      bag.box(g, sw, sh, 0.095, signM, px, py, pz, rx, ry, rz, false, true);
      maxX = Math.max(maxX, Math.abs(px) + sw * 0.5);
      maxZ = Math.max(maxZ, Math.abs(pz) + 0.16);
    } else {
      const bw = Math.max(0.04, Math.min(5.5, Number(p.w) || 0.4));
      const bh = Math.max(0.04, Math.min(3.0, Number(p.h) || 0.4));
      const bd = Math.max(0.04, Math.min(5.5, Number(p.d) || 0.4));
      bag.box(g, bw, bh, bd, mat, px, py, pz, rx, ry, rz);
      maxX = Math.max(maxX, Math.abs(px) + bw * 0.5);
      maxZ = Math.max(maxZ, Math.abs(pz) + bd * 0.5);
    }
  }

  batchStaticSubtree(g, bag, {
    skipNode: (o) => Boolean(o.userData?.vcInteract),
  });
  g.userData.vcCol = {
    hw: +(Math.min(2.8, maxX) * sc).toFixed(2),
    hd: +(Math.min(2.8, maxZ) * sc).toFixed(2),
  };
  return g;
}

// 3D 场景保持清爽，不再在家具/门廊/花圃/宠物屋上方悬浮标题徽章（点击 3D 物体交互照常生效）
function addInteractBadgeSprite() {
  return null;
}

// 室内真实嵌入式北墙入户实木门（带温暖外走廊壁龛、左合页内开动画门扇、欢迎门垫、毛绒拖鞋与门廊暖光壁灯！）
// 纯室外地块（open_air）则保留北侧街边简洁原木小拱门，彻底告别早期剖面边突兀悬空的侧门！
function addRoomPortalDoor(group, bag, W, D, roomKind = 'hall', roomCount = 0, opts = {}) {
  const isCabin = roomKind === 'cabin';
  const isOpenAir = Boolean(opts.isOpenAir);
  const wallT = Number(opts.wallT) || 0.38;
  const doorW = Number(opts.doorW) || (isCabin ? 1.00 : 1.14);
  const doorH = Number(opts.doorH) || (isCabin ? 2.08 : 2.20);
  const doorX = Number.isFinite(Number(opts.doorX))
    ? Number(opts.doorX)
    : (isCabin ? +(W * 0.5 - 0.96).toFixed(2) : +(W * 0.5 - 1.25).toFixed(2));
  const interact = isCabin
    ? { kind: 'return_hall', icon: '', short: '出门', title: '推门走出小屋', accent: '#3d98cc' }
    : { kind: 'room_portal', icon: '', short: roomCount > 0 ? `串门(${roomCount})` : '串门走廊', title: `社员小屋走廊 (${roomCount}间)`, accent: '#4e9c74' };

  const g = new THREE.Group();
  g.userData.vcInteract = interact;
  g.userData.vcPortalDoor = true;

  const isDarkCoolDoor = opts.doorTheme === 'dark_cool';
  const brassM = bag.mat(isDarkCoolDoor ? 0x9aa6b2 : 0xd8ad52, { roughness: 0.44, metalness: 0.34 });
  const lanternM = bag.mat(0xfff1c4, { emissive: 0xffce6b, emissiveIntensity: 0.95, noPixelShade: true });
  const woodM = bag.woodMat(isCabin ? (isDarkCoolDoor ? 0x4f443c : 0xb8814e) : 0x7b5434, 0.82);
  const woodDk = bag.woodMat(isCabin ? (isDarkCoolDoor ? 0x2e2a28 : 0x7c5330) : 0x563920, 0.84);
  const casingM = bag.mat(isCabin ? (isDarkCoolDoor ? 0x3b424b : 0xf3ebdd) : 0xdfd6c5, { roughness: 0.84 });

  if (isOpenAir) {
    // 纯室外街景地块：北侧林荫人行道简洁实木门廊
    const px = doorX;
    const pz = +(-D * 0.5 + 0.45).toFixed(2);
    g.position.set(px, 0, pz);
    const dH = 2.20;
    for (const sx of [-0.66, 0.66]) {
      bag.box(g, 0.16, dH, 0.16, woodDk, sx, 0.11 + dH * 0.5, 0);
    }
    bag.box(g, 1.56, 0.18, 0.24, woodM, 0, 0.11 + dH, 0);
    bag.box(g, 1.72, 0.08, 0.34, woodDk, 0, 0.11 + dH + 0.12, 0);
    bag.cyl(g, 0.08, 0.06, 0.14, 8, lanternM, 0, 0.11 + dH - 0.16, 0.02, 0, 0, 0, false, false);
    group.add(g);
    return {
      interactTarget: {
        id: isCabin ? '__portal_return_hall' : '__portal_corridor',
        kind: interact.kind,
        title: interact.title,
        icon: interact.icon,
        short: interact.short,
        x: px,
        y: 0.11,
        z: pz + 0.65,
        radius: 2.15,
        mesh: g,
      },
      entryDoor: null,
    };
  }

  // 室内实墙嵌入式入户门：锚定于北墙内表面 (doorX, 0, -D/2)
  const wallZ = -D * 0.5;
  g.position.set(doorX, 0, wallZ);

  // 1) 温暖外走廊壁龛（紧凑 0.44m 进深 + 0.38m 实墙厚 = 0.82m 门厅深度，45° 等轴视角 100% 隐于北墙剪影之后绝不外露！）
  const alcD = 0.44;
  const alcW = doorW + 0.14;
  const alcH = doorH + 0.08;
  const alcWallM = bag.mat(0xe6d8c2, { roughness: 0.90 });
  const alcBackGlowM = bag.mat(0xfff0cc, { emissive: 0xffcf74, emissiveIntensity: 0.56, noPixelShade: true });
  const alcFloorM = bag.woodMat(isCabin ? 0x9e744e : 0x8a7d6d, 0.88);
  // 走廊地面与门槛木条（与室内 y=0.11 严丝合缝齐平）
  bag.box(g, alcW, 0.06, wallT + alcD, alcFloorM, 0, 0.08, -(wallT + alcD) * 0.5, 0, 0, 0, false, true);
  bag.box(g, doorW + 0.04, 0.016, wallT + 0.06, woodDk, 0, 0.116, -wallT * 0.5 + 0.01, 0, 0, 0, false, true);
  // 壁龛后墙、双侧墙与低矮顶盖（严丝合缝藏于北墙之后）
  bag.box(g, alcW + 0.08, alcH + 0.06, 0.06, alcWallM, 0, 0.11 + alcH * 0.5, -(wallT + alcD), 0, 0, 0, false, true);
  bag.box(g, 0.06, alcH + 0.06, alcD + 0.04, alcWallM, -alcW * 0.5, 0.11 + alcH * 0.5, -wallT - alcD * 0.5, 0, 0, 0, false, true);
  bag.box(g, 0.06, alcH + 0.06, alcD + 0.04, alcWallM,  alcW * 0.5, 0.11 + alcH * 0.5, -wallT - alcD * 0.5, 0, 0, 0, false, true);
  bag.box(g, alcW + 0.10, 0.06, alcD + 0.08, woodDk, 0, 0.11 + alcH + 0.02, -wallT - alcD * 0.5, 0, 0, 0, false, true);
  // 走廊内侧暖光漫射壁灯条（开门瞬间柔和暖光洒入玄关！）
  bag.box(g, doorW * 0.68, 0.12, 0.025, alcBackGlowM, 0, 0.11 + doorH * 0.78, -(wallT + alcD - 0.042), 0, 0, 0, false, false);

  // 2) 实木门套与精致墙面门框线脚（嵌入墙厚 + 室内侧微挑立体包边）
  const jambW = 0.08;
  const trimW = 0.095;
  const innerW = doorW - jambW * 2;
  const innerH = doorH - 0.06;
  // 门洞左右竖框（贯通墙厚）+ 室内装饰门套线
  for (const s of [-1, 1]) {
    bag.box(g, jambW, doorH, wallT + 0.04, casingM, s * (doorW * 0.5 - jambW * 0.5), 0.11 + doorH * 0.5, -wallT * 0.5);
    bag.box(g, trimW, doorH + trimW, 0.045, casingM, s * (doorW * 0.5 + trimW * 0.35), 0.11 + (doorH + trimW) * 0.5, 0.028);
  }
  // 顶部过梁门套 + 优雅挑檐
  bag.box(g, doorW + trimW * 2.2, 0.11, wallT + 0.06, casingM, 0, 0.11 + doorH + 0.02, -wallT * 0.5 + 0.01);
  bag.box(g, doorW + trimW * 2.5, 0.12, 0.055, casingM, 0, 0.11 + doorH + 0.06, 0.034);
  bag.box(g, doorW + trimW * 2.9, 0.055, 0.10, woodDk, 0, 0.11 + doorH + 0.14, 0.052);

  // 门顶上方温馨黄铜门廊小壁灯 + 柔光晕
  const lampY = 0.11 + doorH + 0.30;
  bag.box(g, 0.16, 0.12, 0.04, woodDk, 0, lampY, 0.03);
  bag.cyl(g, 0.075, 0.095, 0.11, 10, brassM, 0, lampY + 0.02, 0.10);
  const bulb = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.068, 1)), lanternM);
  bulb.position.set(0, lampY - 0.05, 0.10);
  g.add(bulb);
  addWarmGlowHalo(g, bag, 1.35, 1.25, 0, lampY - 0.16, 0.06, { opacity: 0.34, color: 0xffd27a });

  // 3) 可实时开合动画的实木入户门扇（左合页铰接，向室内 +Z 左侧平稳内开 78°，45° 等轴镜头 0 遮挡角色！）
  const leafW = innerW - 0.015;
  const leafH = innerH - 0.01;
  const doorPivot = new THREE.Group();
  doorPivot.name = 'VC_EntryDoorPivot';
  doorPivot.userData.vcDoorPivot = true;
  doorPivot.position.set(-innerW * 0.5, 0.115, -0.02);
  doorPivot.rotation.y = 0;

  const midX = leafW * 0.5;
  // 门扇主体
  bag.box(doorPivot, leafW, leafH, 0.056, woodM, midX, leafH * 0.5, 0);
  // 上半部精致小磨砂玻璃窗格（小屋更显通透温馨）+ 下半部实木浮雕腰板
  const paneM = bag.mat(0xfff1cc, { emissive: 0xffcf78, emissiveIntensity: 0.34, transparent: true, opacity: 0.72, noPixelShade: true });
  bag.box(doorPivot, leafW * 0.66, leafH * 0.28, 0.068, woodDk, midX, leafH * 0.73, 0);
  bag.box(doorPivot, leafW * 0.54, leafH * 0.22, 0.072, paneM, midX, leafH * 0.73, 0, 0, 0, 0, false, false);
  bag.box(doorPivot, 0.024, leafH * 0.22, 0.076, woodDk, midX, leafH * 0.73, 0);
  bag.box(doorPivot, leafW * 0.54, 0.024, 0.076, woodDk, midX, leafH * 0.73, 0);
  // 下方双框实木线板（拉开 7mm 纵深台阶，彻底杜绝 Z-fighting！）
  bag.box(doorPivot, leafW * 0.68, leafH * 0.34, 0.062, woodDk, midX, leafH * 0.28, 0);
  bag.box(doorPivot, leafW * 0.56, leafH * 0.26, 0.076, woodM, midX, leafH * 0.28, 0);
  // 门把手（位于右侧锁舌端，室内外双面黄铜球形锁）
  const knobX = leafW - 0.115;
  const knobY = 0.94;
  bag.cyl(doorPivot, 0.044, 0.044, 0.018, 10, brassM, knobX, knobY, 0.036, Math.PI / 2, 0, 0);
  bag.cyl(doorPivot, 0.036, 0.036, 0.09, 10, brassM, knobX, knobY, 0.00, Math.PI / 2, 0, 0);
  const knobIn = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.042, 1)), brassM);
  knobIn.position.set(knobX, knobY, 0.078);
  doorPivot.add(knobIn);
  const knobOut = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.042, 1)), brassM);
  knobOut.position.set(knobX, knobY, -0.078);
  doorPivot.add(knobOut);
  g.add(doorPivot);

  // 4) 门内编织欢迎门垫 + 齐整居家拖鞋（随房间冷暖风自动配色，齐整摆放于玄关一侧！）
  const matTrimM = bag.fabricMat(isDarkCoolDoor ? 0x56606c : 0xf0e4ce, 0.95);
  const welcomeMatM = bag.fabricMat(isCabin ? (isDarkCoolDoor ? 0x38414c : 0xc97b54) : 0x5c8c72, 0.94);
  bag.box(g, doorW + 0.04, 0.018, 0.56, matTrimM, 0, 0.120, 0.43, 0, 0, 0, false, true);
  bag.box(g, doorW - 0.08, 0.014, 0.44, welcomeMatM, 0, 0.132, 0.43, 0, 0, 0, false, true);
  if (isCabin) {
    const slipM = bag.fabricMat(isDarkCoolDoor ? 0x55606e : 0xeed8bc, 0.95);
    const slipSoleM = bag.mat(isDarkCoolDoor ? 0x2c323b : 0x9a704a, { roughness: 0.90 });
    // 齐整玄关浅托垫 + 并排居家拖鞋（脚尖朝室内整齐摆放）
    bag.box(g, 0.30, 0.012, 0.30, woodDk, doorW * 0.5 + 0.21, 0.116, 0.42, 0, 0, 0, false, true);
    for (const sx of [doorW * 0.5 + 0.15, doorW * 0.5 + 0.27]) {
      bag.box(g, 0.085, 0.018, 0.22, slipSoleM, sx, 0.129, 0.42, 0, 0, 0, false, true);
      bag.box(g, 0.082, 0.036, 0.10, slipM, sx, 0.148, 0.44, 0, 0, 0, false, true);
    }
  }

  group.add(g);

  return {
    interactTarget: {
      id: isCabin ? '__portal_return_hall' : '__portal_corridor',
      kind: interact.kind,
      title: interact.title,
      icon: interact.icon,
      short: interact.short,
      x: doorX,
      y: 0.11,
      z: +(wallZ + 0.72).toFixed(2),
      radius: 2.05,
      mesh: g,
    },
    entryDoor: {
      doorX,
      doorZ: wallZ,
      pivot: doorPivot,
      closedYaw: 0,
      openYaw: -1.36,
      outsideX: doorX,
      outsideZ: +(wallZ - 0.48).toFixed(2),
      insideX: doorX,
      insideZ: +(wallZ + 1.08).toFixed(2),
      settleYaw: -0.42,
    },
  };
}

// 模板默认建筑外壳映射（向后兼容未指定 shell 的旧社团；模板仅作快捷预设，地块可随时切纯室外/室内）
const TEMPLATE_DEFAULT_SHELL = {
  buaa_classic:     { spaceMode: 'indoor',   wallStyle: 'sandstone',     floorStyle: 'oak_planks',     windowStyle: 'classic_grid',  backWallFeature: 'wainscot',     gardenStyle: 'trees' },
  aero_lab:         { spaceMode: 'indoor',   wallStyle: 'modern_gray',   floorStyle: 'aero_concrete',  windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe',  gardenStyle: 'trees' },
  haitang_salon:    { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'herringbone',    windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'trees' },
  starlight_studio: { spaceMode: 'indoor',   wallStyle: 'rooftop_stone', floorStyle: 'rooftop_deck',   windowStyle: 'open_terrace',  backWallFeature: 'none',         gardenStyle: 'flowers' },
  campus_street:    { spaceMode: 'open_air', wallStyle: 'sandstone',     floorStyle: 'street_asphalt', windowStyle: 'solid',         backWallFeature: 'none',         gardenStyle: 'trees' },
  // 个人小屋 18 套专属理想空间外壳
  collector_hobby_den: { spaceMode: 'indoor', wallStyle: 'cyber_hex_wall',      floorStyle: 'dark_herringbone', windowStyle: 'curtain_glass', backWallFeature: 'rgb_marquee_strip', gardenStyle: 'minimal' },
  street_sport_loft:   { spaceMode: 'indoor', wallStyle: 'industrial_concrete', floorStyle: 'oak_planks',       windowStyle: 'curtain_glass', backWallFeature: 'none',              gardenStyle: 'minimal' },
  vinyl_hifi_den:      { spaceMode: 'indoor', wallStyle: 'olive_plaster',       floorStyle: 'dark_herringbone', windowStyle: 'wood_full',     backWallFeature: 'wood_slats',        gardenStyle: 'minimal' },
  tech_gadget_den:     { spaceMode: 'indoor', wallStyle: 'charcoal_slate',      floorStyle: 'cyber_grid_floor', windowStyle: 'curtain_glass', backWallFeature: 'neon_tube_lines',   gardenStyle: 'minimal' },
  cyber_esports_den:   { spaceMode: 'indoor', wallStyle: 'dark_acoustic_panel', floorStyle: 'rgb_edge_floor',   windowStyle: 'curtain_glass', backWallFeature: 'nanoleaf_rgb',      gardenStyle: 'minimal' },
  walnut_geek_study:   { spaceMode: 'indoor', wallStyle: 'modern_gray',         floorStyle: 'dark_walnut',      windowStyle: 'wood_full',     backWallFeature: 'wood_slats',        gardenStyle: 'minimal' },
  wide_desk_scholar:   { spaceMode: 'indoor', wallStyle: 'cream_microcement',   floorStyle: 'oak_planks',       windowStyle: 'wood_full',     backWallFeature: 'gallery_rail',      gardenStyle: 'minimal' },
  buaa_aerospace_loft: { spaceMode: 'indoor', wallStyle: 'navy_blueprint',      floorStyle: 'aero_concrete',    windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe',       gardenStyle: 'minimal' },
  whisper_cottage:     { spaceMode: 'indoor', wallStyle: 'warm_wood',      floorStyle: 'herringbone',   windowStyle: 'wood_full',     backWallFeature: 'wainscot',     gardenStyle: 'flowers' },
  magic_academy:     { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'oak_planks',     windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'minimal' },
  cozy_wood_home:    { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'herringbone',    windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'flowers' },
  starry_loft:       { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'oak_planks',     windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'minimal' },
  cream_atelier:     { spaceMode: 'indoor',   wallStyle: 'sandstone',     floorStyle: 'herringbone',    windowStyle: 'classic_grid',  backWallFeature: 'wainscot',     gardenStyle: 'flowers' },
  kyoto_tatami:      { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'tatami_warm',    windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'zen_bamboo' },
  sunlit_greenhouse: { spaceMode: 'indoor',   wallStyle: 'sage_plaster',  floorStyle: 'oak_planks',     windowStyle: 'wood_full',     backWallFeature: 'none',         gardenStyle: 'flowers' },
  research_lab:      { spaceMode: 'indoor',   wallStyle: 'modern_gray',   floorStyle: 'aero_concrete',  windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe',  gardenStyle: 'minimal' },
  geek_station:      { spaceMode: 'indoor',   wallStyle: 'brick_red',     floorStyle: 'slate_tile',     windowStyle: 'classic_grid',  backWallFeature: 'pixel_eq_bars', gardenStyle: 'trees' },
  otaku_room:        { spaceMode: 'indoor',   wallStyle: 'sandstone',     floorStyle: 'tatami_warm',    windowStyle: 'wood_full',     backWallFeature: 'none',         gardenStyle: 'flowers' },
};

// 从一维区间 [start, end] 中剔除若干窗洞 [a, b]，返回未被窗洞遮挡的实体墙段，防饰条横穿窗洞
function segmentsOutside(start, end, holes) {
  if (!holes || !holes.length) return [[start, end]];
  const sorted = holes
    .map(([a, b]) => [Math.max(start, a), Math.min(end, b)])
    .filter(([a, b]) => b > a + 0.02)
    .sort((x, y) => x[0] - y[0]);
  const segs = [];
  let cur = start;
  for (const [a, b] of sorted) {
    if (a > cur + 0.04) segs.push([cur, a]);
    if (b > cur) cur = b;
  }
  if (end > cur + 0.04) segs.push([cur, end]);
  return segs;
}

// 真实 3D 剖分墙体与开窗工厂（支持 back_wall / left_wall 任意自定义窗洞，透光、窗台、窗格与窗台绿植一气呵成）
function buildSlicedWall({
  parent, bag, axis, span, wallH, wallT, fixedCenter,
  extraNeg = 0, extraPos = 0, windows = [], doorOpening = null,
  wallM, frameM, whiteM, slatM, slatDkM, glassM, addWindowSillPlant,
}) {
  const start = -span * 0.5 - extraNeg;
  const end = span * 0.5 + extraPos;
  const addSlab = (u0, u1, y0, y1, mat = wallM, thick = wallT, normalOff = 0, cast = true, recv = true) => {
    const len = u1 - u0;
    const h = y1 - y0;
    if (len <= 0.02 || h <= 0.02) return;
    const uMid = (u0 + u1) * 0.5;
    const yMid = (y0 + y1) * 0.5;
    if (axis === 'x') {
      bag.box(parent, len, h, thick, mat, uMid, yMid, fixedCenter + normalOff, 0, 0, 0, cast, recv);
    } else {
      bag.box(parent, thick, h, len, mat, fixedCenter + normalOff, yMid, uMid, 0, 0, 0, cast, recv);
    }
  };

  let validWins = (windows || [])
    .map((w) => {
      const ww = Math.max(0.85, Math.min(5.2, Number(w.width ?? w.w) || 2.0));
      const pos = Math.max(-span * 0.5 + ww * 0.5 + 0.18, Math.min(span * 0.5 - ww * 0.5 - 0.18, Number(w.pos) || 0));
      const wy0 = Math.max(0.28, Math.min(wallH - 1.1, Number(w.y) || 1.05));
      const wh = Math.max(0.8, Math.min(wallH - wy0 - 0.22, Number(w.height ?? w.h) || 2.0));
      return { ...w, u0: pos - ww * 0.5, u1: pos + ww * 0.5, y0: wy0, y1: wy0 + wh, ww, wh, pos };
    })
    .sort((a, b) => a.u0 - b.u0);

  if (doorOpening && Number.isFinite(doorOpening.u0) && Number.isFinite(doorOpening.u1)) {
    const du0 = doorOpening.u0;
    const du1 = doorOpening.u1;
    validWins = validWins.filter((w) => w.u1 <= du0 - 0.08 || w.u0 >= du1 + 0.08);
    validWins.push({
      isDoor: true,
      u0: du0,
      u1: du1,
      y0: Number.isFinite(doorOpening.y0) ? doorOpening.y0 : 0.11,
      y1: Number.isFinite(doorOpening.y1) ? doorOpening.y1 : 2.19,
      ww: du1 - du0,
      wh: (doorOpening.y1 ?? 2.19) - (doorOpening.y0 ?? 0.11),
      pos: (du0 + du1) * 0.5,
    });
    validWins.sort((a, b) => a.u0 - b.u0);
  }

  let cursor = start;
  let winIdx = 0;
  for (const w of validWins) {
    if (w.u0 < cursor + 0.04) continue;
    // 窗/门前实体墙柱 + 下槛 + 上过梁
    addSlab(cursor, w.u0, 0, wallH);
    addSlab(w.u0, w.u1, 0, w.y0);
    addSlab(w.u0, w.u1, w.y1, wallH);
    if (w.isDoor) {
      cursor = w.u1;
      continue;
    }

    // 真实透光哑光蓝灰玻璃（遵守 美术规范.md：noPixelShade: true，绝不加反光斜杠）
    addSlab(w.u0 + 0.04, w.u1 - 0.04, w.y0 + 0.04, w.y1 - 0.04, glassM, 0.055, 0.0, false, false);

    const isWood = w.style === 'wood_full' || w.style === 'arch';
    const sillMat = isWood ? slatM : whiteM;
    const mullMat = isWood ? slatDkM : frameM;

    // 窗台板（略向室内挑出）与窗楣饰条
    addSlab(w.u0 - 0.10, w.u1 + 0.10, w.y0 - 0.05, w.y0 + 0.06, sillMat, wallT + 0.16, 0.06);
    addSlab(w.u0 - 0.08, w.u1 + 0.08, w.y1 - 0.02, w.y1 + 0.08, sillMat, wallT + 0.08, 0.02);
    // 窗洞四周外框
    addSlab(w.u0, w.u0 + 0.09, w.y0 + 0.04, w.y1 - 0.02, mullMat, 0.14, 0.02);
    addSlab(w.u1 - 0.09, w.u1, w.y0 + 0.04, w.y1 - 0.02, mullMat, 0.14, 0.02);
    addSlab(w.u0 + 0.06, w.u1 - 0.06, w.y1 - 0.09, w.y1 - 0.01, mullMat, 0.14, 0.02);

    if (w.style === 'curtain_glass') {
      const divs = Math.max(2, Math.round(w.ww / 1.1));
      for (let i = 1; i < divs; i++) {
        const u = w.u0 + (i / divs) * w.ww;
        addSlab(u - 0.04, u + 0.04, w.y0 + 0.05, w.y1 - 0.05, frameM, 0.16, 0.02);
      }
      addSlab(w.u0 + 0.05, w.u1 - 0.05, w.y0 + w.wh * 0.56 - 0.035, w.y0 + w.wh * 0.56 + 0.035, frameM, 0.14, 0.02);
    } else if (w.style === 'arch') {
      // 欧式暖木拱肩挑角与双格竖棂
      addSlab(w.u0 + 0.08, w.u0 + 0.38, w.y1 - 0.24, w.y1 - 0.06, mullMat, 0.16, 0.02);
      addSlab(w.u1 - 0.38, w.u1 - 0.08, w.y1 - 0.24, w.y1 - 0.06, mullMat, 0.16, 0.02);
      addSlab(w.pos - 0.045, w.pos + 0.045, w.y0 + 0.06, w.y1 - 0.06, mullMat, 0.12, 0.02);
      addSlab(w.u0 + 0.06, w.u1 - 0.06, w.y0 + w.wh * 0.65 - 0.04, w.y0 + w.wh * 0.65 + 0.04, mullMat, 0.12, 0.02);
    } else {
      // classic_grid / wood_full：精致田字格窗棂
      const vDivs = w.ww >= 2.8 ? 3 : (w.ww >= 1.35 ? 2 : 1);
      for (let i = 1; i < vDivs; i++) {
        const u = w.u0 + (i / vDivs) * w.ww;
        addSlab(u - 0.045, u + 0.045, w.y0 + 0.05, w.y1 - 0.05, mullMat, 0.12, 0.02);
      }
      if (w.wh >= 1.25) {
        const hy = w.y0 + w.wh * 0.62;
        addSlab(w.u0 + 0.05, w.u1 - 0.05, hy - 0.04, hy + 0.04, mullMat, 0.12, 0.02);
      }
    }

    // 窗台迷你小盆栽（离地高度充足时自动点缀，增加建筑生活感）
    if (addWindowSillPlant && w.y0 >= 0.68 && w.ww >= 1.15) {
      const plantU = w.pos + (winIdx % 2 === 0 ? 0.32 : -0.32) * Math.min(1, w.ww * 0.42);
      if (axis === 'x') {
        addWindowSillPlant(plantU, w.y0 + 0.06, fixedCenter + wallT * 0.5 + 0.03, winIdx);
      } else {
        addWindowSillPlant(fixedCenter + wallT * 0.5 + 0.03, w.y0 + 0.06, plantU, winIdx);
      }
    }
    cursor = w.u1;
    winIdx++;
  }
  addSlab(cursor, end, 0, wallH);
}

// 渲染自定义双墙立面局部装饰面（木格栅 / 撞色漆面 / 文化红砖 / 壁挂黑板 / 装饰画框 / 壁挂书架）
function addWallPanels(group, bag, wallPanels, { W, D, H, slatM, slatDkM, frameM, whiteM }) {
  if (!Array.isArray(wallPanels) || !wallPanels.length) return;
  for (let idx = 0; idx < wallPanels.length; idx++) {
    const wp = wallPanels[idx];
    if (!wp || typeof wp !== 'object') continue;
    const isLeft = wp.wall === 'left_wall';
    const w = Math.max(0.75, Math.min(8.0, Number(wp.w) || 2.0));
    const h = Math.max(0.55, Math.min(H - 0.2, Number(wp.h) || 1.8));
    const pg = new THREE.Group();
    if (isLeft) {
      pg.position.set(-W / 2 + 0.028, Number(wp.y) || 1.8, Number(wp.pos) || 0);
      pg.rotation.y = Math.PI / 2;
    } else {
      pg.position.set(Number(wp.pos) || 0, Number(wp.y) || 1.8, -D / 2 + 0.028);
    }

    const colHex = resolveCampusColorInt(wp.color, wp.kind === 'brick' ? 0xc87452 : (wp.kind === 'chalkboard' ? 0x3a424c : 0xc89b6e));
    const [cr, cg, cb] = hexToRgbTuple(colHex);
    const colLtM = bag.mat(((Math.min(248, cr + 20) << 16) | (Math.min(248, cg + 18) << 8) | Math.min(248, cb + 14)), { roughness: 0.85 });
    const colM = bag.mat(colHex, { roughness: 0.86 });

    if (wp.kind === 'wood_slats') {
      bag.box(pg, w, h, 0.03, slatDkM, 0, 0, 0.015, 0, 0, 0, false, true);
      const nSlats = Math.max(3, Math.floor(w / 0.22));
      const gap = w / nSlats;
      for (let i = 0; i < nSlats; i++) {
        const sx = -w * 0.5 + (i + 0.5) * gap;
        bag.box(pg, Math.min(0.11, gap * 0.56), h - 0.08, 0.065, i % 2 === 0 ? colM : colLtM, sx, 0, 0.045);
      }
      bag.box(pg, w + 0.04, 0.06, 0.08, slatDkM, 0,  h * 0.5 - 0.02, 0.05);
      bag.box(pg, w + 0.04, 0.06, 0.08, slatDkM, 0, -h * 0.5 + 0.02, 0.05);
    } else if (wp.kind === 'brick') {
      const bTex = makeWallTexture(bag, 'brick_red', colHex);
      if (bTex) bTex.repeat.set(Math.max(1, Math.round(w * 0.65)), Math.max(1, Math.round(h * 0.55)));
      const bMat = bTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bTex, roughness: 0.90, metalness: 0 }))
        : colM;
      bag.box(pg, w, h, 0.055, bMat, 0, 0, 0.028, 0, 0, 0, true, true);
      bag.box(pg, w + 0.04, 0.05, 0.08, whiteM, 0, h * 0.5 + 0.015, 0.04, 0, 0, 0, false, true);
    } else if (wp.kind === 'chalkboard') {
      const text = String(wp.text || '创意涂鸦墙').slice(0, 20);
      const tex = makeTextCanvasTexture(bag, 384, 224, (ctx, CW, CH) => {
        ctx.fillStyle = '#2d473d';
        ctx.fillRect(0, 0, CW, CH);
        ctx.strokeStyle = 'rgba(255,250,236,0.18)';
        ctx.lineWidth = 4;
        ctx.strokeRect(12, 12, CW - 24, CH - 24);
        ctx.fillStyle = '#f6f1df';
        ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, CW / 2, CH * 0.44);
        ctx.fillStyle = 'rgba(246,241,223,0.62)';
        ctx.font = '20px "Microsoft YaHei", sans-serif';
        ctx.fillText('自由编辑立面 · 欢迎留言', CW / 2, CH * 0.72);
      });
      const boardM = tex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.92, metalness: 0 }))
        : bag.mat(0x2d473d, { roughness: 0.92 });
      bag.box(pg, w, h, 0.05, slatM, 0, 0, 0.025);
      bag.box(pg, Math.max(0.4, w - 0.14), Math.max(0.35, h - 0.14), 0.03, boardM, 0, 0, 0.052, 0, 0, 0, false, true);
      bag.box(pg, w - 0.10, 0.055, 0.12, slatDkM, 0, -h * 0.5 + 0.04, 0.085);
      bag.box(pg, 0.12, 0.03, 0.03, whiteM, -w * 0.18, -h * 0.5 + 0.08, 0.105, 0, 0.2, 0, false, false);
    } else if (wp.kind === 'poster') {
      const title = String(wp.text || '校园时光').slice(0, 14);
      const tex = makeTextCanvasTexture(bag, 320, 320, (ctx, CW, CH) => {
        ctx.fillStyle = '#f6f0e2';
        ctx.fillRect(0, 0, CW, CH);
        const pad = 22;
        const iw = CW - pad * 2, ih = CH - pad * 2;
        const gSky = ctx.createLinearGradient(0, pad, 0, pad + ih);
        gSky.addColorStop(0, shiftRgb(cr, cg, cb, 22, 20, 18));
        gSky.addColorStop(0.65, '#f2d9b1');
        gSky.addColorStop(1, '#c98862');
        ctx.fillStyle = gSky;
        ctx.fillRect(pad, pad, iw, ih);
        // 暖阳与远山剪影
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath(); ctx.arc(CW * 0.68, CH * 0.34, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(46,66,86,0.72)';
        ctx.beginPath();
        ctx.moveTo(pad, pad + ih);
        ctx.lineTo(pad + iw * 0.32, pad + ih * 0.56);
        ctx.lineTo(pad + iw * 0.62, pad + ih * 0.72);
        ctx.lineTo(pad + iw * 0.84, pad + ih * 0.48);
        ctx.lineTo(pad + iw, pad + ih * 0.66);
        ctx.lineTo(pad + iw, pad + ih);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff9ec';
        ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(title, CW / 2, pad + ih - 22);
      });
      const artM = tex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.86, metalness: 0 }))
        : colM;
      bag.box(pg, w, h, 0.055, slatDkM, 0, 0, 0.028);
      bag.box(pg, Math.max(0.35, w - 0.14), Math.max(0.35, h - 0.14), 0.025, artM, 0, 0, 0.056, 0, 0, 0, false, true);
    } else if (wp.kind === 'shelf') {
      const tiers = h >= 1.15 ? 2 : 1;
      const bookCols = [0xc95e54, 0x2b78b8, 0xdfa944, 0x4e8c58, 0x8a82ba, 0xe6d4bc];
      for (let t = 0; t < tiers; t++) {
        const ty = tiers === 2 ? (t === 0 ? -h * 0.24 : h * 0.22) : -h * 0.10;
        bag.box(pg, w, 0.065, 0.28, colM, 0, ty, 0.14);
        // 铁艺托架
        for (const bx of [-w * 0.36, w * 0.36]) {
          bag.box(pg, 0.05, 0.16, 0.04, frameM, bx, ty - 0.10, 0.03);
          bag.box(pg, 0.05, 0.04, 0.22, frameM, bx, ty - 0.05, 0.12);
        }
        // 书架小书与迷你多肉
        const nBooks = Math.max(3, Math.min(10, Math.floor((w - 0.35) / 0.14)));
        let bxCur = -w * 0.42;
        for (let b = 0; b < nBooks; b++) {
          const bh = 0.22 + ((b + t * 3 + idx) % 3) * 0.05;
          const bw = 0.075 + (b % 2) * 0.025;
          bag.box(pg, bw, bh, 0.17, bag.mat(bookCols[(b + t * 2 + idx) % bookCols.length], { roughness: 0.88 }), bxCur + bw * 0.5, ty + 0.032 + bh * 0.5, 0.13);
          bxCur += bw + 0.025;
        }
        if (w >= 1.15) {
          const px = w * 0.34;
          bag.cyl(pg, 0.065, 0.05, 0.11, 7, bag.mat(0xc87452, { roughness: 0.88 }), px, ty + 0.09, 0.15);
          const lGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.085, 1));
          const lm = new THREE.Mesh(lGeo, bag.mat(0x5aa05c, { roughness: 0.88 }));
          lm.position.set(px, ty + 0.18, 0.15);
          lm.castShadow = true;
          lm.receiveShadow = false;
          pg.add(lm);
        }
      }
    } else {
      // paint：水彩涂刷撞色装饰面 + 暖木细线收边
      const pTex = makeWallTexture(bag, 'sandstone', colHex);
      const pMat = pTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: pTex, roughness: 0.86, metalness: 0 }))
        : colM;
      bag.box(pg, w, h, 0.04, pMat, 0, 0, 0.02, 0, 0, 0, false, true);
      bag.box(pg, w + 0.04, 0.045, 0.055, whiteM, 0,  h * 0.5, 0.028, 0, 0, 0, false, true);
      bag.box(pg, w + 0.04, 0.045, 0.055, whiteM, 0, -h * 0.5, 0.028, 0, 0, 0, false, true);
      bag.box(pg, 0.045, h, 0.055, whiteM, -w * 0.5, 0, 0.028, 0, 0, 0, false, true);
      bag.box(pg, 0.045, h, 0.055, whiteM,  w * 0.5, 0, 0.028, 0, 0, 0, false, true);
    }

    group.add(pg);
  }
}

// =========================================================================
// 2.8 社团室外庭院花圃动态 3D 花床 + 宠物饮食站 + 可动像素猫/狗 3D 模型
// =========================================================================
export function buildClubPetMesh(petData) {
  const bag = createDisposalBag();
  const root = new THREE.Group();
  const species = petData?.species === 'dog' ? 'dog' : 'cat';
  const coats = PET_COATS[species] || PET_COATS.cat;
  const coat = coats.find((c) => c.id === petData?.coat) || coats[0];

  const bodyM = bag.mat(coat.body, { roughness: 0.88 });
  const accM = bag.mat(coat.accent, { roughness: 0.90 });
  const earM = bag.mat(coat.ear, { roughness: 0.88 });
  const stripeM = bag.mat(coat.stripe, { roughness: 0.90 });
  const eyeM = bag.mat(0x1e2228, { roughness: 0.4 });
  const noseM = bag.mat(species === 'dog' ? 0x262426 : 0xe88ca0, { roughness: 0.55 });
  const collarM = bag.mat(species === 'dog' ? 0xc84848 : 0x3b8ac4, { roughness: 0.65 });
  const bellM = bag.mat(0xeec448, { roughness: 0.35, metalness: 0.35 });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const mkLeg = (x, y, z, w, h, d, footMat = accM) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    bag.box(p, w, h * 0.72, d, bodyM, 0, -h * 0.36, 0);
    bag.box(p, w * 1.04, h * 0.30, d * 1.08, footMat, 0, -h * 0.85, 0.01);
    bodyPivot.add(p);
    return p;
  };

  let fl, fr, bl, br, tailPivot, headPivot;

  if (species === 'cat') {
    // 萌系北航校园像素猫咪（高约 0.46m，与 1.70m 人物真实比例协调）
    bag.box(bodyPivot, 0.25, 0.21, 0.42, bodyM, 0, 0.25, 0);
    bag.box(bodyPivot, 0.20, 0.14, 0.34, accM, 0, 0.19, 0.03);
    // 背部花纹
    bag.box(bodyPivot, 0.26, 0.05, 0.07, stripeM, 0, 0.35, -0.07);
    bag.box(bodyPivot, 0.26, 0.05, 0.07, stripeM, 0, 0.35, 0.07);
    // 蓝项圈 + 小金铃铛
    bag.box(bodyPivot, 0.21, 0.05, 0.07, collarM, 0, 0.29, 0.19);
    const bell = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.032, 1)), bellM);
    bell.position.set(0, 0.25, 0.235);
    bodyPivot.add(bell);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.35, 0.24);
    bag.box(headPivot, 0.25, 0.22, 0.23, bodyM, 0, 0.04, 0.03);
    bag.box(headPivot, 0.15, 0.09, 0.06, accM, 0, -0.01, 0.145);
    // 尖尖三角猫耳（外耳 + 粉红内耳）
    const earGeo = bag.trackGeo(new THREE.ConeGeometry(0.058, 0.12, 4));
    const inEarGeo = bag.trackGeo(new THREE.ConeGeometry(0.032, 0.07, 4));
    for (const sx of [-0.078, 0.078]) {
      const e = new THREE.Mesh(earGeo, coat.id === 'ragdoll' ? accM : bodyM);
      e.position.set(sx, 0.19, 0.02);
      e.rotation.y = Math.PI * 0.25;
      e.castShadow = true;
      headPivot.add(e);
      const ie = new THREE.Mesh(inEarGeo, earM);
      ie.position.set(sx, 0.18, 0.042);
      ie.rotation.y = Math.PI * 0.25;
      headPivot.add(ie);
    }
    // 黑亮像素眼 + 粉鼻
    bag.box(headPivot, 0.036, 0.042, 0.02, eyeM, -0.062, 0.065, 0.146, 0, 0, 0, false, false);
    bag.box(headPivot, 0.036, 0.042, 0.02, eyeM,  0.062, 0.065, 0.146, 0, 0, 0, false, false);
    bag.box(headPivot, 0.038, 0.026, 0.024, noseM, 0, 0.015, 0.175, 0, 0, 0, false, false);
    bodyPivot.add(headPivot);

    fl = mkLeg(-0.085, 0.16,  0.14, 0.068, 0.16, 0.072);
    fr = mkLeg( 0.085, 0.16,  0.14, 0.068, 0.16, 0.072);
    bl = mkLeg(-0.085, 0.16, -0.14, 0.072, 0.16, 0.080);
    br = mkLeg( 0.085, 0.16, -0.14, 0.072, 0.16, 0.080);

    // 翘起微弯猫尾巴
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.30, -0.21);
    bag.box(tailPivot, 0.056, 0.22, 0.056, coat.id === 'ragdoll' ? accM : bodyM, 0, 0.10, -0.05, -0.32, 0, 0);
    bag.box(tailPivot, 0.052, 0.15, 0.052, accM, 0, 0.25, -0.09, -0.06, 0, 0);
    bodyPivot.add(tailPivot);
  } else {
    // 萌系北航校园像素小狗（高约 0.54m）
    bag.box(bodyPivot, 0.30, 0.25, 0.48, bodyM, 0, 0.30, 0);
    bag.box(bodyPivot, 0.24, 0.18, 0.16, accM, 0, 0.28, 0.20); // 白胸毛
    bag.box(bodyPivot, 0.24, 0.055, 0.08, collarM, 0, 0.35, 0.21);
    bag.box(bodyPivot, 0.048, 0.055, 0.025, bellM, 0, 0.30, 0.265); // 金牌

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.41, 0.26);
    bag.box(headPivot, 0.27, 0.24, 0.25, bodyM, 0, 0.05, 0.03);
    // 立体口吻 + 黑鼻 + 开心粉舌头
    bag.box(headPivot, 0.14, 0.11, 0.15, accM, 0, 0.00, 0.18);
    bag.box(headPivot, 0.06, 0.044, 0.035, noseM, 0, 0.045, 0.255);
    bag.box(headPivot, 0.055, 0.05, 0.02, bag.mat(0xe87b8e, { roughness: 0.7 }), 0, -0.048, 0.225, 0.2, 0, 0, false, false);
    // 眼睛 + 浅色眉毛点（柴犬/柯基/哈士奇超萌！）
    bag.box(headPivot, 0.040, 0.044, 0.02, eyeM, -0.072, 0.078, 0.156, 0, 0, 0, false, false);
    bag.box(headPivot, 0.040, 0.044, 0.02, eyeM,  0.072, 0.078, 0.156, 0, 0, 0, false, false);
    bag.box(headPivot, 0.044, 0.024, 0.02, accM, -0.072, 0.116, 0.156, 0, 0, 0, false, false);
    bag.box(headPivot, 0.044, 0.024, 0.02, accM,  0.072, 0.116, 0.156, 0, 0, 0, false, false);
    // 耳朵（金毛垂耳 / 柯基柴犬哈士奇立耳）
    if (coat.floppy) {
      bag.box(headPivot, 0.06, 0.16, 0.11, earM, -0.155, 0.04, 0.02, 0, 0, 0.18);
      bag.box(headPivot, 0.06, 0.16, 0.11, earM,  0.155, 0.04, 0.02, 0, 0, -0.18);
    } else {
      const earGeo = bag.trackGeo(new THREE.ConeGeometry(0.065, 0.14, 4));
      for (const sx of [-0.088, 0.088]) {
        const e = new THREE.Mesh(earGeo, earM);
        e.position.set(sx, 0.21, 0.02);
        e.rotation.y = Math.PI * 0.25;
        e.castShadow = true;
        headPivot.add(e);
      }
    }
    bodyPivot.add(headPivot);

    const legH = coat.id === 'corgi' ? 0.16 : 0.21;
    fl = mkLeg(-0.10, legH,  0.16, 0.082, legH, 0.086);
    fr = mkLeg( 0.10, legH,  0.16, 0.082, legH, 0.086);
    bl = mkLeg(-0.10, legH, -0.16, 0.086, legH, 0.094);
    br = mkLeg( 0.10, legH, -0.16, 0.086, legH, 0.094);

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.36, -0.24);
    if (coat.id === 'corgi') {
      bag.box(tailPivot, 0.10, 0.09, 0.10, accM, 0, 0.02, -0.04);
    } else {
      bag.box(tailPivot, 0.072, 0.22, 0.072, bodyM, 0, 0.09, -0.06, -0.45, 0, 0);
      bag.box(tailPivot, 0.065, 0.10, 0.065, accM, 0, 0.19, -0.10, -0.15, 0, 0);
    }
    bodyPivot.add(tailPivot);
  }

  applyCampusPixelShading(root);
  root.userData.vcPet = true;
  root.userData.petLimbs = { bodyPivot, headPivot, tailPivot, fl, fr, bl, br, species };
  root.userData.disposePet = () => bag.dispose();
  return root;
}

export function animateClubPetMesh(petMesh, walkPhase, moving, wagPhase, hopOffset = 0, interactState = null) {
  const L = petMesh?.userData?.petLimbs;
  if (!L) return;
  const amp = moving ? 0.58 : 0.0;
  const s = Math.sin(walkPhase) * amp;
  L.fl.rotation.x = s;
  L.br.rotation.x = s;
  L.fr.rotation.x = -s;
  L.bl.rotation.x = -s;
  L.bodyPivot.scale.set(1, 1, 1);
  if (L.tailPivot) L.tailPivot.rotation.x = 0;

  if (interactState && interactState.kind) {
    const it = Number(interactState.t || 0);
    if (interactState.kind === 'pet') {
      // 被摸摸时的陶醉蹭手动作：微微仰头迎合抚摸、身体呼噜起伏、尾巴高翘快摇！
      const purr = Math.sin(it * 7.2);
      L.bodyPivot.position.y = Math.max(0, hopOffset * 0.2) + Math.abs(purr) * 0.012;
      L.bodyPivot.scale.set(1 + purr * 0.045, 1 - purr * 0.04, 1 + purr * 0.03);
      if (L.headPivot) {
        L.headPivot.rotation.x = -0.26 + purr * 0.11;
        L.headPivot.rotation.z = Math.sin(it * 3.8) * 0.20;
      }
      if (L.tailPivot) {
        L.tailPivot.rotation.x = 0.24;
        L.tailPivot.rotation.z = Math.sin(it * 9.2) * 0.52;
      }
      return;
    }
    if (interactState.kind === 'feed' || interactState.kind === 'water') {
      // 低头干饭/喝水动作：有节奏低头舔食 + 开心摇尾
      const nibble = Math.abs(Math.sin(it * 8.6));
      L.bodyPivot.position.y = nibble * 0.014;
      if (L.headPivot) {
        L.headPivot.rotation.x = 0.34 + nibble * 0.16;
        L.headPivot.rotation.z = Math.sin(it * 4.5) * 0.08;
      }
      if (L.tailPivot) {
        L.tailPivot.rotation.z = Math.sin(it * 8.0) * 0.44;
      }
      return;
    }
    if (interactState.kind === 'play') {
      // 陪玩撒欢动作：前爪抬起连续蹦跳 + 欢快甩尾
      const bounce = Math.abs(Math.sin(it * 9.5));
      L.bodyPivot.position.y = bounce * 0.26;
      L.fl.rotation.x = -0.65 * bounce;
      L.fr.rotation.x = -0.65 * bounce;
      L.bl.rotation.x =  0.42 * bounce;
      L.br.rotation.x =  0.42 * bounce;
      if (L.headPivot) {
        L.headPivot.rotation.x = -0.16 * bounce;
        L.headPivot.rotation.z = Math.sin(it * 6.5) * 0.22;
      }
      if (L.tailPivot) {
        L.tailPivot.rotation.z = Math.sin(it * 13.0) * 0.62;
      }
      return;
    }
  }

  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 0.028 : Math.sin(wagPhase * 0.65) * 0.008;
  L.bodyPivot.position.y = bob + Math.max(0, hopOffset);
  if (L.tailPivot) {
    L.tailPivot.rotation.z = Math.sin(wagPhase * (L.species === 'dog' ? 3.2 : 1.7)) * (L.species === 'dog' ? 0.42 : 0.26);
  }
  if (L.headPivot) {
    L.headPivot.rotation.z = Math.sin(wagPhase * 0.55) * 0.06;
    L.headPivot.rotation.x = moving ? -0.04 : Math.sin(wagPhase * 0.8) * 0.04;
  }
}

export function buildOutdoorGardenPlotsGroup(plots = [], yardMeta = null) {
  const bag = createDisposalBag();
  const group = new THREE.Group();
  group.name = 'VC_OutdoorGardenPlots';
  const interactables = [];
  if (!yardMeta || !Array.isArray(yardMeta.plotCenters)) {
    return { group, interactables, dispose: () => bag.dispose() };
  }

  const woodM = bag.woodMat(0x9a6b42, 0.84);
  const woodDkM = bag.mat(0x6c472a, { roughness: 0.86 });
  const soilDryM = bag.mat(0x6e533c, { roughness: 0.96 });
  const soilWetM = bag.mat(0x4c3726, { roughness: 0.94 });
  const stemM = bag.mat(0x4b8f48, { roughness: 0.88 });
  const sproutM = bag.mat(0x6db852, { roughness: 0.86 });
  const leafM = bag.mat(0x3f8444, { roughness: 0.88 });
  const brownCenterM = bag.mat(0x52341c, { roughness: 0.90 });
  const sphGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.11, 1));
  const budGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.075, 1));
  const spikeGeo = bag.trackGeo(new THREE.ConeGeometry(0.052, 0.22, 6));

  const plotMap = new Map((plots || []).map((p) => [Number(p.slot), p]));
  const pw = 1.48;
  const pd = 1.14;

  yardMeta.plotCenters.forEach((pt, idx) => {
    const p = plotMap.get(idx) || { slot: idx, stage: 'empty' };
    const pg = new THREE.Group();
    pg.position.set(pt.x, 0.11, pt.z);
    pg.userData.vcGardenSlot = idx;

    // 抬高防腐木花床边框 + 四角木桩 + 泥土
    bag.box(pg, pw, 0.22, 0.09, woodM, 0, 0.11, -pd * 0.5 + 0.045);
    bag.box(pg, pw, 0.22, 0.09, woodM, 0, 0.11,  pd * 0.5 - 0.045);
    bag.box(pg, 0.09, 0.22, pd, woodM, -pw * 0.5 + 0.045, 0.11, 0);
    bag.box(pg, 0.09, 0.22, pd, woodM,  pw * 0.5 - 0.045, 0.11, 0);
    for (const [cx, cz] of [[-pw * 0.5 + 0.05, -pd * 0.5 + 0.05], [pw * 0.5 - 0.05, -pd * 0.5 + 0.05], [-pw * 0.5 + 0.05, pd * 0.5 - 0.05], [pw * 0.5 - 0.05, pd * 0.5 - 0.05]]) {
      bag.box(pg, 0.12, 0.27, 0.12, woodDkM, cx, 0.135, cz);
    }
    const soilM = p.isMoist ? soilWetM : soilDryM;
    bag.box(pg, pw - 0.16, 0.17, pd - 0.16, soilM, 0, 0.095, 0, 0, 0, 0, false, true);

    // 柔和土垄线条
    for (const rz of [-0.24, 0, 0.24]) {
      bag.box(pg, pw - 0.28, 0.04, 0.12, soilM, 0, 0.19, rz, 0, 0, 0, false, true);
    }

    const flMeta = FLOWER_CATALOG.find((f) => f.id === p.flowerId) || FLOWER_CATALOG[0];
    const petalM = bag.mat(flMeta.hex, { roughness: 0.80 });
    const petalLtM = bag.mat(0xfff4d8, { roughness: 0.82 });

    const spots = [
      [-0.42, -0.24], [0.0, -0.26], [0.42, -0.22],
      [-0.40,  0.22], [0.02, 0.24], [0.40,  0.22],
    ];

    if (p.stage === 'seedling') {
      for (const [fx, fz] of spots) {
        bag.cyl(pg, 0.018, 0.022, 0.14, 5, stemM, fx, 0.26, fz, 0, 0, 0, false, true);
        bag.box(pg, 0.11, 0.032, 0.06, sproutM, fx - 0.04, 0.33, fz, 0, 0.3, 0.35, false, true);
        bag.box(pg, 0.11, 0.032, 0.06, sproutM, fx + 0.04, 0.33, fz, 0, -0.3, -0.35, false, true);
      }
    } else if (p.stage === 'budding') {
      for (let i = 0; i < spots.length; i++) {
        const [fx, fz] = spots[i];
        const h = 0.28 + (i % 2) * 0.06;
        bag.cyl(pg, 0.022, 0.026, h, 5, stemM, fx, 0.19 + h * 0.5, fz);
        const lf = new THREE.Mesh(sphGeo, leafM);
        lf.position.set(fx, 0.28, fz);
        lf.scale.set(1.05, 0.65, 1.05);
        pg.add(lf);
        const bd = new THREE.Mesh(budGeo, petalM);
        bd.position.set(fx, 0.22 + h, fz);
        pg.add(bd);
      }
    } else if (p.stage === 'blooming') {
      const ratio = Math.max(0.25, Math.min(1, (p.remaining || 1) / Math.max(1, p.yieldTotal || 5)));
      const showN = Math.max(2, Math.round(spots.length * ratio));
      for (let i = 0; i < spots.length; i++) {
        const [fx, fz] = spots[i];
        const lf = new THREE.Mesh(sphGeo, leafM);
        lf.position.set(fx, 0.27, fz);
        lf.scale.set(1.25, 0.72, 1.25);
        pg.add(lf);
        if (i >= showN) continue;
        const h = (p.flowerId === 'sunflower' ? 0.56 : 0.42) + (i % 3) * 0.06;
        bag.cyl(pg, 0.024, 0.030, h, 5, stemM, fx, 0.19 + h * 0.5, fz);
        if (p.flowerId === 'sunflower') {
          bag.cyl(pg, 0.15, 0.15, 0.05, 8, petalM, fx, 0.21 + h, fz, 0.45, i * 0.4, 0);
          bag.cyl(pg, 0.085, 0.085, 0.065, 8, brownCenterM, fx, 0.22 + h, fz + 0.02, 0.45, i * 0.4, 0);
        } else if (p.flowerId === 'lavender') {
          const sp = new THREE.Mesh(spikeGeo, petalM);
          sp.position.set(fx, 0.28 + h, fz);
          sp.castShadow = true;
          pg.add(sp);
          const sp2 = new THREE.Mesh(spikeGeo, petalM);
          sp2.position.set(fx + 0.05, 0.24 + h, fz - 0.04);
          sp2.scale.setScalar(0.8);
          pg.add(sp2);
        } else if (p.flowerId === 'bluebell') {
          const b1 = new THREE.Mesh(sphGeo, petalM);
          b1.position.set(fx, 0.24 + h, fz);
          b1.scale.set(1.05, 1.15, 1.05);
          pg.add(b1);
          const b2 = new THREE.Mesh(budGeo, petalLtM);
          b2.position.set(fx + 0.07, 0.19 + h, fz + 0.05);
          pg.add(b2);
        } else {
          // 郁金香 / 海棠 / 玫瑰 饱满花球簇
          const bl = new THREE.Mesh(sphGeo, petalM);
          bl.position.set(fx, 0.23 + h, fz);
          bl.scale.set(1.22, 0.95, 1.22);
          bl.castShadow = true;
          pg.add(bl);
          const core = new THREE.Mesh(budGeo, petalLtM);
          core.position.set(fx, 0.28 + h, fz);
          core.scale.setScalar(0.58);
          pg.add(core);
        }
      }
    }

    // 交互元数据：仅在盛开可采/可偷时显示轻巧 3D 提示徽章，空地与生长期保持画面干净
    let shortTxt = `${idx + 1}号花床`;
    let iconTxt = '';
    let accent = '#58b468';
    let showBadge = false;
    if (p.stage === 'blooming') {
      iconTxt = p.canSteal ? '' : (p.flowerIcon || '');
      shortTxt = p.canSteal ? '可偷' : (p.canHarvest ? '可采' : '盛开');
      accent = p.canSteal ? '#e88a38' : '#e6b83e';
      showBadge = Boolean(p.canSteal || p.canHarvest);
    } else if (p.stage === 'seedling' || p.stage === 'budding') {
      iconTxt = '';
      shortTxt = `${Math.round((p.progress || 0) * 100)}%`;
      accent = '#4cb2e0';
    }
    const interact = {
      kind: 'garden_plot',
      slot: idx,
      icon: iconTxt,
      short: shortTxt,
      title: `${iconTxt} ${idx + 1}号花床`,
      accent,
    };
    pg.userData.vcInteract = interact;
    if (showBadge) {
      const sp = addInteractBadgeSprite(pg, bag, interact, 1.12);
      if (sp) sp.scale.set(1.18, 0.36, 1);
    }

    group.add(pg);
    interactables.push({
      id: `__garden_plot_${idx}`,
      kind: 'garden_plot',
      slot: idx,
      title: interact.title,
      icon: interact.icon,
      short: interact.short,
      x: pt.x,
      y: 0.11,
      z: pt.z,
      radius: 1.85,
      mesh: pg,
    });
  });

  applyCampusPixelShading(group);
  return { group, interactables, dispose: () => bag.dispose() };
}

export function buildOutdoorPetStationGroup(petData = null, yardMeta = null) {
  const bag = createDisposalBag();
  const group = new THREE.Group();
  group.name = 'VC_OutdoorPetStation';
  const interactables = [];
  if (!yardMeta || !yardMeta.petStationPos) {
    return { group, interactables, dispose: () => bag.dispose() };
  }

  const { x, z } = yardMeta.petStationPos;
  const g = new THREE.Group();
  g.position.set(x, 0.11, z);

  const woodM = bag.woodMat(0xc49262, 0.84);
  const roofM = bag.mat(petData?.species === 'dog' ? 0xc25e4a : 0x5c8ab0, { roughness: 0.85 });
  const trimM = bag.mat(0xefe8da, { roughness: 0.86 });
  const cushM = bag.fabricMat(petData?.species === 'dog' ? 0xd9a858 : 0x7eb29a, 0.94);
  const bowlWaterM = bag.mat(0x3a82b4, { roughness: 0.65 });
  const bowlFoodM = bag.mat(0xc87452, { roughness: 0.68 });
  const waterM = bag.mat(0x6ed4ff, { roughness: 0.25, transparent: true, opacity: 0.85, noPixelShade: true });
  const kibbleM = bag.mat(0x7c4e2a, { roughness: 0.92 });

  // 温馨实木宠物小窝（带软垫与人字小屋顶）
  bag.box(g, 0.96, 0.08, 0.88, trimM, 0, 0.04, 0);
  bag.box(g, 0.84, 0.56, 0.76, woodM, 0, 0.36, 0);
  bag.box(g, 0.44, 0.40, 0.08, bag.mat(0x2a2420, { roughness: 0.95 }), 0, 0.28, 0.36, 0, 0, 0, false, true);
  // 坡顶屋檐
  bag.box(g, 0.64, 0.08, 0.92, roofM, -0.24, 0.78, 0, 0, 0, 0.52);
  bag.box(g, 0.64, 0.08, 0.92, roofM,  0.24, 0.78, 0, 0, 0, -0.52);
  bag.box(g, 0.10, 0.10, 0.94, trimM, 0, 0.92, 0);
  // 门前软垫
  bag.box(g, 0.68, 0.05, 0.46, cushM, 0, 0.03, 0.68, 0, 0, 0, false, true);

  // 水碗与粮碗（水量与粮堆高度实时反映宠物 thirst / hunger！）
  const thirstRatio = petData ? Math.max(0, Math.min(1, Number(petData.thirst ?? 80) / 100)) : 0.45;
  const hungerRatio = petData ? Math.max(0, Math.min(1, Number(petData.hunger ?? 80) / 100)) : 0.45;
  // 左：水碗
  bag.cyl(g, 0.16, 0.19, 0.10, 10, bowlWaterM, -0.78, 0.05, 0.52);
  if (thirstRatio > 0.08) {
    bag.cyl(g, 0.135, 0.135, 0.02 + thirstRatio * 0.055, 10, waterM, -0.78, 0.045 + thirstRatio * 0.028, 0.52, 0, 0, 0, false, false);
  }
  // 右：粮碗
  bag.cyl(g, 0.16, 0.19, 0.10, 10, bowlFoodM, -0.78, 0.05, 0.08);
  if (hungerRatio > 0.08) {
    const mound = new THREE.Mesh(bag.trackGeo(new THREE.ConeGeometry(0.125, 0.05 + hungerRatio * 0.09, 8)), kibbleM);
    mound.position.set(-0.78, 0.08 + hungerRatio * 0.035, 0.08);
    g.add(mound);
  }

  const interact = {
    kind: 'club_pet',
    icon: petData ? (petData.species === 'dog' ? '' : '') : '',
    short: petData ? petData.name.slice(0, 5) : '领养宠物',
    title: petData ? `${petData.speciesIcon || ''} ${petData.name}` : '领养宠物',
    accent: '#e09a44',
  };
  g.userData.vcInteract = interact;
  // 已有活体 3D 宠物自带头顶名牌时，不再在小屋上重复叠牌；未领养时展示「🐾 领养宠物」引导！
  if (!petData) {
    const sp = addInteractBadgeSprite(g, bag, interact, 1.32);
    if (sp) sp.scale.set(1.36, 0.42, 1);
  }

  group.add(g);
  applyCampusPixelShading(group);

  interactables.push({
    id: '__pet_station',
    kind: 'club_pet',
    title: interact.title,
    icon: interact.icon,
    short: interact.short,
    x,
    y: 0.11,
    z,
    radius: 2.35,
    mesh: g,
  });

  return { group, interactables, dispose: () => bag.dispose() };
}

// =========================================================================
// 3. 构建 3 层纯代码 3D 社团教室场景（单位化地块 S/M/L/XL + 四面体外壳 + 公共大厅室外庭院花圃）
// =========================================================================
export function buildClassroomScene(templateId, roomLayout, clubInfo, treeShared, opts = {}) {
  const roomKind = opts.roomKind === 'cabin' ? 'cabin' : 'hall';
  const isCabin = roomKind === 'cabin';
  const roomCount = Math.max(0, Number(opts.roomCount) || 0);
  const effectiveClubInfo = { ...(clubInfo || {}), name: '' };
  const tpl = getTemplateById(templateId);
  const tier = getRoomSizeTier(roomLayout?.sizeTier || (isCabin ? 'XS' : 'M'), roomKind);
  const bag = createDisposalBag();
  const group = new THREE.Group();
  const colliders = [];
  const interactables = [];
  const animUpdaters = [];

  const W = tier.w;
  const D = tier.d;
  const defShell = TEMPLATE_DEFAULT_SHELL[tpl.id] || (isCabin ? TEMPLATE_DEFAULT_SHELL.cozy_wood_home : TEMPLATE_DEFAULT_SHELL.buaa_classic);
  const sh = { ...defShell, ...(roomLayout?.shell || {}) };
  const isOpenAir = sh.spaceMode === 'open_air';
  const isTerrace = sh.windowStyle === 'open_terrace';
  const H = isTerrace
    ? (isCabin ? 2.95 : 3.20)
    : (isCabin ? (tier.id === 'XS' ? 3.08 : (tier.id === 'S' ? 3.24 : 3.42)) : 4.35);
  const entryDoorW = isCabin ? 1.00 : 1.14;
  const entryDoorH = isCabin ? 2.08 : 2.20;
  const entryDoorX = isCabin ? +(W * 0.5 - 0.96).toFixed(2) : +(W * 0.5 - 1.25).toFixed(2);
  const entryDoorOpening = !isOpenAir
    ? { u0: entryDoorX - entryDoorW * 0.5, u1: entryDoorX + entryDoorW * 0.5, y0: 0.11, y1: 0.11 + entryDoorH }
    : null;

  const allCustomWins = Array.isArray(sh.windows) ? sh.windows : [];
  const backWins = allCustomWins.filter((w) => w && w.wall === 'back_wall');
  const leftWins = allCustomWins.filter((w) => w && w.wall === 'left_wall');
  const useCabinBayWindow = isCabin && !isOpenAir && !isTerrace && !sh.customWindows && leftWins.length === 0 && sh.windowStyle !== 'solid';

  // 公共大厅升级为「室内活动大厅 + 室外阳光庭院花圃」双区域悬浮箱庭；个人小屋彻底去掉人去不了的悬空阳台，改为紧凑精致「外凸大飘窗卧室箱庭」！
  const hasYard = roomKind === 'hall';
  const YARD_D = hasYard ? 5.2 : 0.0;
  const GARDEN_W = isCabin ? (useCabinBayWindow ? 0.22 : 0.10) : 3.4;
  const SLAB_W = W + GARDEN_W + (isCabin ? 0.44 : 0.5);
  const SLAB_D = D + YARD_D + 0.6;
  const slabGrp = new THREE.Group();
  slabGrp.position.set(-GARDEN_W * 0.5, 0, YARD_D * 0.5);
  addDioramaBaseSlab(slabGrp, bag, SLAB_W, SLAB_D, 0.08, isCabin ? 1.35 : 1.75);
  group.add(slabGrp);
  const cabinBalcStyle = tpl.balconyStyle || 'bistro';
  const cabinWallAccent = tpl.wallAccent || 'cozy_ledge';
  if (!isCabin) {
    // 左侧窗外精致小草坪带（公共大厅自动顺延至南侧室外庭院，融为一体！）
    bag.box(
      group,
      GARDEN_W,
      0.06,
      D + YARD_D + 0.1,
      bag.mat(CAMPUS_PALETTE.lawn, { roughness: 0.92 }),
      -W / 2 - GARDEN_W * 0.5 - 0.18,
      0.08,
      YARD_D * 0.5,
      0, 0, 0, false, true
    );
  }

  // 地板纹理（带 repeat 维度参与 LRU 缓存，切地板 0 顿卡且永不互串 repeat）
  const effFloorStyle = sh.floorStyle || defShell.floorStyle;
  const fRepX = Math.max(3, Math.round(W / 3.5));
  const fRepY = Math.max(3, Math.round(D / 3.5));
  const fTex = makeFloorTexture(bag, effFloorStyle, { repeatX: fRepX, repeatY: fRepY });
  const floorMatCfg = {
    color: 0xffffff,
    map: fTex,
    roughness: (effFloorStyle === 'cyber_grid_floor' || effFloorStyle === 'slate_tile') ? 0.68 : 0.86,
    metalness: effFloorStyle === 'cyber_grid_floor' ? 0.08 : 0.0,
  };
  if (effFloorStyle === 'cyber_grid_floor') {
    const fEmTex = makeCyberFloorEmissiveTex(bag, { repeatX: fRepX, repeatY: fRepY });
    if (fEmTex) {
      floorMatCfg.emissive = new THREE.Color(0x52dcff);
      floorMatCfg.emissiveMap = fEmTex;
      floorMatCfg.emissiveIntensity = 0.82;
    }
  }
  const floorMat = bag.trackMat(new THREE.MeshStandardMaterial(floorMatCfg));
  const floorMesh = bag.box(group, W, 0.06, D, floorMat, 0, 0.08, 0, 0, 0, 0, false, true);
  if (effFloorStyle === 'cyber_grid_floor') {
    floorMesh.userData.vcAnimNode = true;
    animUpdaters.push((t) => {
      floorMat.emissiveIntensity = 0.64 + 0.30 * Math.sin(t * 2.1);
    });
  } else if (effFloorStyle === 'rgb_edge_floor') {
    // 极客四边环绕 RGB 流光跑马灯带地板（自动避让东北角入户门门槛，零动态光源、60fps 无缝流动！）
    const floorRgbTex = makeRgbMarqueeTexture(bag, 'rainbow', { repeat: 2.2 });
    const floorRgbM = bag.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: floorRgbTex, toneMapped: false }));
    floorRgbM.userData.noPixelShade = true;
    const trimRailM = bag.mat(0x1f242c, { roughness: 0.55, metalness: 0.2 });
    const doorFloorHole = (!isOpenAir && entryDoorOpening) ? [[entryDoorOpening.u0 - 0.14, entryDoorOpening.u1 + 0.14]] : [];
    const nInsetZ = -D / 2 + 0.13;
    for (const [a, b] of segmentsOutside(-W / 2 + 0.16, W / 2 - 0.16, doorFloorHole)) {
      const sw = b - a, cx = (a + b) * 0.5;
      if (sw < 0.18) continue;
      bag.box(group, sw, 0.012, 0.105, trimRailM, cx, 0.114, nInsetZ, 0, 0, 0, false, true);
      const st = bag.box(group, sw, 0.022, 0.068, floorRgbM, cx, 0.121, nInsetZ, 0, 0, 0, false, false);
      st.userData.vcAnimNode = true;
    }
    if (!hasYard) {
      const sLen = W - 0.32;
      bag.box(group, sLen, 0.012, 0.105, trimRailM, 0, 0.114, D / 2 - 0.15, 0, 0, 0, false, true);
      const stS = bag.box(group, sLen, 0.022, 0.068, floorRgbM, 0, 0.121, D / 2 - 0.15, 0, 0, 0, false, false);
      stS.userData.vcAnimNode = true;
    }
    const wInsetX = -W / 2 + (useCabinBayWindow ? 0.21 : 0.14);
    const sideLen = D - 0.30;
    bag.box(group, 0.105, 0.012, sideLen, trimRailM, wInsetX, 0.114, 0, 0, 0, 0, false, true);
    const stW = bag.box(group, sideLen, 0.022, 0.068, floorRgbM, wInsetX, 0.121, 0, 0, Math.PI / 2, 0, false, false);
    stW.userData.vcAnimNode = true;
    bag.box(group, 0.105, 0.012, sideLen, trimRailM, W / 2 - 0.15, 0.114, 0, 0, 0, 0, false, true);
    const stE = bag.box(group, sideLen, 0.022, 0.068, floorRgbM, W / 2 - 0.15, 0.121, 0, 0, -Math.PI / 2, 0, false, false);
    stE.userData.vcAnimNode = true;
    animUpdaters.push((t) => {
      if (floorRgbTex) floorRgbTex.offset.x = -((t * 0.28) % 1);
    });
  }

  // 前/右低矮剖面收口镶边（社员小屋四边收口；公共大厅南侧改为室内→室外宽敞木栈道出入口！）
  const edgeMat = bag.mat(isTerrace ? CAMPUS_PALETTE.curbGray : 0xe4ddd0, { roughness: 0.82 });
  const edgeTrimM = bag.mat(isTerrace ? 0x5c646d : 0x9b7952, { roughness: 0.85 });
  if (!hasYard) {
    bag.box(group, W + 0.34, 0.16, 0.16, edgeMat, 0, 0.12, D / 2 + 0.08);
    bag.box(group, W + 0.38, 0.05, 0.20, edgeTrimM, 0, 0.21, D / 2 + 0.08, 0, 0, 0, false, true);
  }
  bag.box(group, 0.16, 0.16, D + 0.34, edgeMat, W / 2 + 0.08, 0.12, 0);
  bag.box(group, 0.20, 0.05, D + 0.38, edgeTrimM, W / 2 + 0.08, 0.21, 0, 0, 0, 0, false, true);

  // 建筑外壳通用材质（严格遵守 美术规范.md：哑光蓝灰纯净玻璃 + 水彩手绘墙面贴图）
  const wallT = 0.38;
  const glassM = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0.32, noPixelShade: true });
  const frameM = bag.mat(CAMPUS_PALETTE.frameDark, { roughness: 0.72 });
  const whiteM = bag.mat(CAMPUS_PALETTE.wallWhite, { roughness: 0.84 });
  const slateM = bag.mat(CAMPUS_PALETTE.wallSlateBlue, { roughness: 0.82 });
  const woodSlatTex = makeWoodPlankTex(bag, 0xb6824e, { planks: 6, seed: 511 });
  const slatM = woodSlatTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodSlatTex, roughness: 0.82, metalness: 0 }))
    : bag.mat(0xb88654, { roughness: 0.84 });
  const slatDkM = bag.mat(0x7c5432, { roughness: 0.85 });
  const copeM  = bag.mat(CAMPUS_PALETTE.curbGray, { roughness: 0.84 });
  const brassM = bag.mat(0xd4a958, { roughness: 0.45, metalness: 0.28 });

  const wallHexByStyle = {
    sandstone: CAMPUS_PALETTE.wallSandstone,
    cream_microcement: 0xf0e9dc,
    modern_gray: CAMPUS_PALETTE.wallLightGray,
    industrial_concrete: 0x808890,
    charcoal_slate: 0x4b535e,
    dark_acoustic_panel: 0x3b3532,
    cyber_hex_wall: 0x2e3540,
    navy_blueprint: 0x2c445c,
    olive_plaster: 0x5c6e5d,
    warm_wood: 0xefe7d8,
    rooftop_stone: 0xece6da,
    brick_red: 0xc27b62,
    sage_plaster: 0xc5d3c3,
    sakura_plaster: 0xf0d6df,
  };
  const isDarkWall = ['charcoal_slate', 'dark_acoustic_panel', 'cyber_hex_wall', 'navy_blueprint', 'olive_plaster'].includes(sh.wallStyle);
  const isModernWall = isDarkWall || sh.wallStyle === 'modern_gray' || sh.wallStyle === 'industrial_concrete';
  const wallHex = sh.wallColor
    ? resolveCampusColorInt(sh.wallColor, wallHexByStyle[sh.wallStyle] || CAMPUS_PALETTE.wallSandstone)
    : (wallHexByStyle[sh.wallStyle] || CAMPUS_PALETTE.wallSandstone);
  const wTex = makeWallTexture(bag, sh.wallStyle || defShell.wallStyle, wallHex, { repeatX: Math.max(2, Math.round(W / 4.2)), repeatY: 1 });
  const wallM = wTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: wTex, roughness: 0.87, metalness: 0 }))
    : bag.mat(wallHex, { roughness: 0.87 });
  const accentHex = sh.accentColor
    ? resolveCampusColorInt(sh.accentColor, 0x2878b8)
    : (/^#[0-9a-fA-F]{6}$/.test(clubInfo?.accent || '') ? parseInt(clubInfo.accent.slice(1), 16) : 0x2878b8);
  const accentLineM = bag.mat(accentHex, { roughness: 0.78 });
  const skirtM = isModernWall ? frameM : (isTerrace ? copeM : slatDkM);

  const addWindowSillPlant = (wx, wy, wz, variant = 0) => {
    const potM = bag.mat(variant % 2 ? 0xc87452 : 0xe4dcc8, { roughness: 0.88 });
    const saucerM = bag.mat(variant % 2 ? 0xaa5e40 : 0xcfc4ae, { roughness: 0.88 });
    bag.cyl(group, 0.13, 0.12, 0.025, 8, saucerM, wx, wy + 0.012, wz, 0, 0, 0, false, true);
    bag.cyl(group, 0.11, 0.08, 0.16, 8, potM, wx, wy + 0.095, wz);
    const leafGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.135, 1));
    const lm = new THREE.Mesh(leafGeo, bag.mat(variant % 2 ? 0x569a5c : 0x68ab58, { roughness: 0.88 }));
    lm.position.set(wx, wy + 0.235, wz);
    lm.scale.set(1.04, 0.90, 1.04);
    lm.castShadow = true;
    lm.receiveShadow = false;
    group.add(lm);
    // 窗台绿植顶部点缀微花苞
    const bloomM = bag.mat(variant % 2 ? 0xf4a4be : 0xf6d46c, { roughness: 0.82 });
    bag.box(group, 0.055, 0.055, 0.055, bloomM, wx + 0.05, wy + 0.34, wz + 0.04, 0.3, 0.4, 0, false, false);
    bag.box(group, 0.048, 0.048, 0.048, bloomM, wx - 0.05, wy + 0.32, wz - 0.04, 0.2, 0.8, 0, false, false);
  };

  // 供室内后墙壁灯与室外/室内拱门灯球共用（必须在 !isOpenAir 之前声明，避免纯室外使用 arch_frame 报错！）
  const sconceGlow = bag.mat(0xffefc4, { emissive: 0xffce70, emissiveIntensity: 0.82 });

  // 后墙与左墙建筑体（纯室外模式 spaceMode === 'open_air' 完全去除墙体与吊顶，改为校园林荫街道/公园矮路缘与路灯！）
  if (!isOpenAir) {
  // 后墙主体（Z = -D/2；实穿切开东北角实木入户门洞与自定义窗洞！）+ 自动避让门洞的踢脚线 + 双层顶沿线脚 + 转角壁柱
  buildSlicedWall({
    parent: group, bag, axis: 'x', span: W, wallH: H, wallT,
    fixedCenter: -D / 2 - wallT / 2, extraNeg: 0.22, extraPos: 0.18,
    windows: backWins, doorOpening: entryDoorOpening,
    wallM, frameM, whiteM, slatM, slatDkM, glassM, addWindowSillPlant,
  });
  const doorBaseHole = entryDoorOpening ? [[entryDoorOpening.u0 - 0.10, entryDoorOpening.u1 + 0.10]] : [];
  for (const [a, b] of segmentsOutside(-W / 2 - 0.04, W / 2 + 0.04, doorBaseHole)) {
    const sw = b - a, cx = (a + b) * 0.5;
    bag.box(group, sw, 0.16, 0.07, skirtM, cx, 0.19, -D / 2 + 0.035);
    bag.box(group, sw + 0.02, 0.04, 0.09, whiteM, cx, 0.28, -D / 2 + 0.04, 0, 0, 0, false, true);
  }
  const topCapM = isDarkWall ? frameM : ((sh.wallStyle === 'modern_gray' || sh.wallStyle === 'industrial_concrete') ? slateM : (sh.wallStyle === 'warm_wood' ? slatM : (isTerrace ? copeM : whiteM)));
  bag.box(group, W + 0.50, 0.12, 0.46, topCapM, 0, H - 0.02, -D / 2 - wallT / 2);
  bag.box(group, W + 0.56, 0.18, 0.56, topCapM, 0, H + 0.12, -D / 2 - wallT / 2);
  bag.box(group, 0.22, H, 0.22, topCapM, -W / 2 + 0.05, H / 2, -D / 2 + 0.05);
  bag.box(group, 0.20, H, 0.20, topCapM,  W / 2 + 0.02, H / 2, -D / 2 - 0.08);

  // 墙根 + 内墙角柔和 Contact-AO 烘焙阴影带（全部合批为 1 DrawCall，立体接地感拉满！）
  addContactAOStrip(group, bag, W, 0.82, 0, 0.114, -D / 2 + 0.41, 0, 0.24);
  addContactAOStrip(group, bag, D, 0.78, -W / 2 + 0.39, 0.114, 0, Math.PI / 2, 0.22);
  // 后墙与左墙内折角垂直柔影（强化手绘箱庭的空间纵深）
  addContactAOStrip(group, bag, H - 0.24, 0.54, -W / 2 + 0.28, H * 0.5, -D / 2 + 0.055, 0, 0.16, { vertical: 'pos' });
  addContactAOStrip(group, bag, H - 0.24, 0.54, -W / 2 + 0.055, H * 0.5, -D / 2 + 0.28, Math.PI / 2, 0.16, { vertical: 'neg' });

  // 后墙装饰特征 + 精致暖光壁灯（同时自动避让东北角入户门洞与自定义后墙窗洞！）
  const backWinHolesAtY = (yLow, yHigh) => {
    const out = backWins
      .filter((w) => (Number(w.y) || 1.05) < yHigh && ((Number(w.y) || 1.05) + (Number(w.height ?? w.h) || 2.0)) > yLow)
      .map((w) => [Number(w.pos) - (Number(w.width ?? w.w) || 2.0) * 0.5 - 0.12, Number(w.pos) + (Number(w.width ?? w.w) || 2.0) * 0.5 + 0.12]);
    if (entryDoorOpening && yLow < entryDoorOpening.y1 + 0.48) {
      out.push([entryDoorOpening.u0 - 0.14, entryDoorOpening.u1 + 0.14]);
    }
    return out;
  };

  const isRgbWallFeature = ['rgb_marquee_strip', 'nanoleaf_rgb', 'cyber_slats_rgb', 'pixel_eq_bars', 'neon_tube_lines'].includes(sh.backWallFeature);
  const featLeftMin = -W * 0.5 + 0.36;
  const featRightMax = entryDoorOpening ? (entryDoorOpening.u0 - 0.18) : (W * 0.5 - 0.36);
  const featCenter = (featLeftMin + featRightMax) * 0.5;
  const featSpan = Math.max(2.4, featRightMax - featLeftMin);
  const makeRgbStripMat = (tex) => {
    const m = bag.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: tex, toneMapped: false }));
    m.userData.noPixelShade = true;
    return m;
  };
  const addAnimRgbBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = bag.box(group, w, h, d, mat, x, y, z, rx, ry, rz, false, false);
    m.userData.vcAnimNode = true;
    return m;
  };
  const makeRgbGlowHalo = (w, h, x, y, z, color, opacity = 0.28) => {
    const hm = addWarmGlowHalo(group, bag, w, h, x, y, z, { opacity, color });
    if (hm) {
      // 克隆轻量 BasicMaterial 以便独立随跑马灯相位变色，绝不污染全局暖光共享材质！
      hm.material = bag.trackMat(hm.material.clone());
      hm.material.userData.noPixelShade = true;
      hm.userData.vcAnimNode = true;
    }
    return hm;
  };

  if (sh.backWallFeature === 'wainscot') {
    const wPanelM = bag.mat(0xa8b8ae, { roughness: 0.86 });
    const holes = backWinHolesAtY(0.15, 1.42);
    for (const [a, b] of segmentsOutside(-W / 2, W / 2, holes)) {
      const sw = b - a, cx = (a + b) * 0.5;
      bag.box(group, sw, 1.18, 0.05, wPanelM, cx, 0.74, -D / 2 + 0.025);
      bag.box(group, sw + 0.04, 0.08, 0.10, whiteM, cx, 1.35, -D / 2 + 0.045);
    }
    const segN = Math.max(4, Math.round(W / 2.2));
    for (let i = 1; i < segN; i++) {
      const wx = -W / 2 + (i / segN) * W;
      if (holes.some(([a, b]) => wx >= a && wx <= b)) continue;
      bag.box(group, 0.07, 1.05, 0.07, whiteM, wx, 0.74, -D / 2 + 0.035, 0, 0, 0, false, true);
    }
  } else if (sh.backWallFeature === 'blue_stripe') {
    const holes = backWinHolesAtY(H - 0.90, H - 0.55);
    for (const [a, b] of segmentsOutside(-W / 2, W / 2, holes)) {
      const sw = b - a, cx = (a + b) * 0.5;
      bag.box(group, sw, 0.16, 0.06, accentLineM, cx, H - 0.68, -D / 2 + 0.03);
      bag.box(group, sw, 0.05, 0.05, whiteM, cx, H - 0.82, -D / 2 + 0.025, 0, 0, 0, false, true);
    }
  } else if (sh.backWallFeature === 'wood_slats') {
    const slatAltM = bag.mat(0xc89562, { roughness: 0.84 });
    const slatBackM = bag.mat(0x6d5038, { roughness: 0.90 });
    const holes = backWinHolesAtY(0.25, H - 0.25);
    // 柔和深胡桃木吸音底板 + 无高频阴影噪点的精致竖格栅（彻底消除蓝灰条纹斑马感！）
    for (const [a, b] of segmentsOutside(-W / 2 + 0.22, W / 2 - 0.22, holes)) {
      bag.box(group, b - a, H - 0.48, 0.025, slatBackM, (a + b) * 0.5, H / 2 + 0.02, -D / 2 + 0.02, 0, 0, 0, false, true);
    }
    let idxS = 0;
    for (let sx = -(W * 0.5 - 0.45); sx <= (W * 0.5 - 0.45); sx += 0.34) {
      if (!holes.some(([a, b]) => sx >= a && sx <= b)) {
        bag.box(group, 0.14, H - 0.52, 0.065, idxS % 3 === 0 ? slatAltM : slatM, sx, H / 2 + 0.02, -D / 2 + 0.052, 0, 0, 0, false, true);
      }
      idxS++;
    }
    bag.box(group, W, 0.10, 0.12, slatDkM, 0, H - 0.22, -D / 2 + 0.06, 0, 0, 0, false, true);
  } else if (sh.backWallFeature === 'gallery_rail') {
    const holesTop = backWinHolesAtY(2.45, 2.66);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.2, W / 2 - 0.2, holesTop)) {
      bag.box(group, b - a, 0.10, 0.12, slatM, (a + b) * 0.5, 2.55, -D / 2 + 0.06);
    }
    const holesBot = backWinHolesAtY(1.08, 1.24);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.2, W / 2 - 0.2, holesBot)) {
      bag.box(group, b - a, 0.07, 0.05, accentLineM, (a + b) * 0.5, 1.15, -D / 2 + 0.03);
    }
  } else if (sh.backWallFeature === 'rgb_marquee_strip') {
    // 1) 极客全景 RGB 幻彩跑马灯带（北/西顶沿双通道铝槽跑马 + 书桌背后腰线反向流光 + 墙角立式灯柱！）
    const texA = makeRgbMarqueeTexture(bag, 'rainbow', { repeat: 1.5 });
    const texB = makeRgbMarqueeTexture(bag, 'cyber', { repeat: 1.4 });
    const matA = makeRgbStripMat(texA);
    const matB = makeRgbStripMat(texB);
    const chanM = bag.mat(0x1c2129, { roughness: 0.52, metalness: 0.24 });
    // 北墙顶部全景流光灯槽
    bag.box(group, W - 0.26, 0.078, 0.052, chanM, 0, H - 0.15, -D / 2 + 0.032, 0, 0, 0, false, true);
    addAnimRgbBox(W - 0.30, 0.046, 0.034, matA, 0, H - 0.15, -D / 2 + 0.058);
    // 西墙顶部同步流光灯槽（位于大飘窗/西窗上方，零遮挡！）
    bag.box(group, 0.052, 0.074, D - 0.30, chanM, -W / 2 + 0.032, H - 0.22, 0, 0, 0, 0, false, true);
    addAnimRgbBox(D - 0.34, 0.044, 0.034, matA, -W / 2 + 0.058, H - 0.22, 0, 0, Math.PI / 2, 0);
    // 北墙桌面背后反向流光腰线（自动避让入户门与窗洞）
    const midHoles = backWinHolesAtY(1.14, 1.38);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.18, W / 2 - 0.18, midHoles)) {
      const sw = b - a, cx = (a + b) * 0.5;
      if (sw < 0.35) continue;
      bag.box(group, sw, 0.062, 0.036, chanM, cx, 1.24, -D / 2 + 0.022, 0, 0, 0, false, true);
      addAnimRgbBox(sw - 0.04, 0.034, 0.026, matB, cx, 1.24, -D / 2 + 0.042);
    }
    // 西北内折角 & 门框前立式垂直极客氛围灯柱（Govee 角灯效果，光线垂直奔流！）
    const colH = H - 0.44;
    bag.box(group, 0.056, colH + 0.04, 0.056, chanM, -W / 2 + 0.13, 0.24 + colH * 0.5, -D / 2 + 0.13, 0, 0, 0, false, true);
    addAnimRgbBox(colH, 0.038, 0.038, matB, -W / 2 + 0.155, 0.24 + colH * 0.5, -D / 2 + 0.155, 0, 0, Math.PI / 2);
    const rColX = featRightMax + 0.06;
    bag.box(group, 0.052, colH, 0.046, chanM, rColX, 0.26 + colH * 0.5, -D / 2 + 0.032, 0, 0, 0, false, true);
    addAnimRgbBox(colH - 0.04, 0.034, 0.030, matA, rColX, 0.26 + colH * 0.5, -D / 2 + 0.056, 0, 0, Math.PI / 2);
    // 3 组实时随跑马相位变色的洗墙氛围光晕（0 PointLight 开销）
    const halos = [
      makeRgbGlowHalo(1.85, 1.25, featLeftMin + featSpan * 0.18, H - 0.46, -D / 2 + 0.09, 0x3ce0ff, 0.28),
      makeRgbGlowHalo(1.85, 1.25, featCenter,                  H - 0.46, -D / 2 + 0.09, 0xb65aff, 0.28),
      makeRgbGlowHalo(1.85, 1.25, featRightMax - featSpan * 0.18, H - 0.46, -D / 2 + 0.09, 0xff52a8, 0.28),
    ].filter(Boolean);
    animUpdaters.push((t) => {
      if (texA) texA.offset.x = -((t * 0.28) % 1);
      if (texB) texB.offset.x = ((t * 0.34) % 1);
      for (let i = 0; i < halos.length; i++) {
        halos[i].material.color.setHSL(((t * 0.18 + i * 0.32) % 1), 0.92, 0.60);
      }
    });
  } else if (sh.backWallFeature === 'nanoleaf_rgb') {
    // 2) 极客标志性「六边形量子 RGB 灯板阵列」（11 块蜂巢六边形灯板实时彩虹波浪流动 + 顶沿赛博流光灯带！）
    const texTop = makeRgbMarqueeTexture(bag, 'cyber', { repeat: 1.5 });
    const matTop = makeRgbStripMat(texTop);
    const chanM = bag.mat(0x1c2129, { roughness: 0.52, metalness: 0.24 });
    bag.box(group, W - 0.26, 0.072, 0.048, chanM, 0, H - 0.15, -D / 2 + 0.030, 0, 0, 0, false, true);
    addAnimRgbBox(W - 0.30, 0.042, 0.032, matTop, 0, H - 0.15, -D / 2 + 0.056);

    const baseY = Math.min(H - 0.86, 2.22);
    const hexR = Math.min(0.225, featSpan * 0.056);
    const dx = hexR * 1.94;
    const dy = hexR * 1.66;
    const hexSlots = [
      [-2.8,  0.48], [-1.8,  0.48], [-2.3, -0.48], [-1.3, -0.48],
      [-0.8,  0.48], [ 0.2,  0.48], [-0.3, -0.48], [ 0.7, -0.48],
      [ 1.2,  0.48], [ 1.7, -0.48], [ 2.2,  0.48],
    ];
    const backGeo = bag.trackGeo(new THREE.CylinderGeometry(hexR * 1.08, hexR * 1.08, 0.026, 6));
    const faceGeo = bag.trackGeo(new THREE.CylinderGeometry(hexR * 0.93, hexR * 0.93, 0.034, 6));
    const hexMats = [];
    const holes = backWinHolesAtY(baseY - 0.45, baseY + 0.45);
    for (let i = 0; i < hexSlots.length; i++) {
      const [cxu, cyu] = hexSlots[i];
      const hx = featCenter + cxu * dx;
      const hy = baseY + cyu * dy;
      if (hx < featLeftMin + 0.12 || hx > featRightMax - 0.12) continue;
      if (holes.some(([a, b]) => hx >= a - hexR && hx <= b + hexR)) continue;
      // 哑光黑背框（清晰勾出像素 1px 描边轮廓）
      const bm = new THREE.Mesh(backGeo, chanM);
      bm.rotation.x = Math.PI / 2;
      bm.position.set(hx, hy, -D / 2 + 0.026);
      group.add(bm);
      // 独立发光六边形面板（实时 HSL 彩虹波浪扫光）
      const fmMat = bag.trackMat(new THREE.MeshBasicMaterial({ color: 0x48dcff, toneMapped: false }));
      fmMat.userData.noPixelShade = true;
      const fm = new THREE.Mesh(faceGeo, fmMat);
      fm.rotation.x = Math.PI / 2;
      fm.position.set(hx, hy, -D / 2 + 0.044);
      fm.userData.vcAnimNode = true;
      group.add(fm);
      hexMats.push({ mat: fmMat, phase: (cxu + 3.0) / 5.5 + cyu * 0.08 });
    }
    const halos = [
      makeRgbGlowHalo(1.65, 1.35, featCenter - featSpan * 0.24, baseY, -D / 2 + 0.08, 0x38dcff, 0.30),
      makeRgbGlowHalo(1.65, 1.35, featCenter,                  baseY, -D / 2 + 0.08, 0xa858ff, 0.30),
      makeRgbGlowHalo(1.65, 1.35, featCenter + featSpan * 0.24, baseY, -D / 2 + 0.08, 0xff4ca8, 0.30),
    ].filter(Boolean);
    animUpdaters.push((t) => {
      if (texTop) texTop.offset.x = -((t * 0.26) % 1);
      for (let i = 0; i < hexMats.length; i++) {
        const h = (((hexMats[i].phase * 0.72 - t * 0.24) % 1) + 1) % 1;
        hexMats[i].mat.color.setHSL(h, 0.92, 0.62);
      }
      for (let i = 0; i < halos.length; i++) {
        const h = (((i * 0.26 - t * 0.24) % 1) + 1) % 1;
        halos[i].material.color.setHSL(h, 0.92, 0.58);
      }
    });
  } else if (sh.backWallFeature === 'cyber_slats_rgb') {
    // 3) 暗黑胡桃木格栅 + 垂直嵌入式 RGB 流光灯槽（B站桌搭顶配氛围壁面！）
    const darkFeltM = bag.mat(0x1b1e24, { roughness: 0.92 });
    const darkSlatM = bag.mat(0x4b382b, { roughness: 0.80 });
    const darkSlatAltM = bag.mat(0x5c4636, { roughness: 0.80 });
    const chanM = bag.mat(0x1c2129, { roughness: 0.52, metalness: 0.24 });
    const holes = backWinHolesAtY(0.25, H - 0.25);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.20, W / 2 - 0.20, holes)) {
      bag.box(group, b - a, H - 0.44, 0.024, darkFeltM, (a + b) * 0.5, H / 2 + 0.02, -D / 2 + 0.018, 0, 0, 0, false, true);
    }
    const texTop = makeRgbMarqueeTexture(bag, 'cyber', { repeat: 1.5 });
    const texUp = makeRgbMarqueeTexture(bag, 'cyber', { repeat: 1.2 });
    const texDn = makeRgbMarqueeTexture(bag, 'aurora', { repeat: 1.2 });
    const matTop = makeRgbStripMat(texTop);
    const matUp = makeRgbStripMat(texUp);
    const matDn = makeRgbStripMat(texDn);
    let idxS = 0;
    const stripH = H - 0.52;
    for (let sx = -(W * 0.5 - 0.42); sx <= (W * 0.5 - 0.42); sx += 0.30) {
      if (!holes.some(([a, b]) => sx >= a && sx <= b)) {
        if (idxS % 4 === 1) {
          // 嵌入式垂直发光 RGB 追光灯槽！
          bag.box(group, 0.068, stripH, 0.044, chanM, sx, H / 2 + 0.02, -D / 2 + 0.036, 0, 0, 0, false, true);
          addAnimRgbBox(stripH - 0.04, 0.040, 0.032, (idxS % 8 === 1) ? matUp : matDn, sx, H / 2 + 0.02, -D / 2 + 0.056, 0, 0, Math.PI / 2);
        } else {
          bag.box(group, 0.13, stripH, 0.062, idxS % 2 === 0 ? darkSlatM : darkSlatAltM, sx, H / 2 + 0.02, -D / 2 + 0.050, 0, 0, 0, false, true);
        }
      }
      idxS++;
    }
    bag.box(group, W - 0.24, 0.084, 0.10, chanM, 0, H - 0.16, -D / 2 + 0.054, 0, 0, 0, false, true);
    addAnimRgbBox(W - 0.28, 0.044, 0.034, matTop, 0, H - 0.16, -D / 2 + 0.098);
    const halos = [
      makeRgbGlowHalo(1.80, 1.80, featCenter - featSpan * 0.24, H * 0.58, -D / 2 + 0.09, 0x38dcff, 0.24),
      makeRgbGlowHalo(1.80, 1.80, featCenter + featSpan * 0.24, H * 0.58, -D / 2 + 0.09, 0xc258ff, 0.24),
    ].filter(Boolean);
    animUpdaters.push((t) => {
      if (texTop) texTop.offset.x = -((t * 0.26) % 1);
      if (texUp) texUp.offset.x = -((t * 0.36) % 1);
      if (texDn) texDn.offset.x = ((t * 0.30) % 1);
      for (let i = 0; i < halos.length; i++) {
        halos[i].material.color.setHSL(((0.52 + 0.28 * Math.sin(t * 1.2 + i * 2.1)) % 1 + 1) % 1, 0.90, 0.58);
      }
    });
  } else if (sh.backWallFeature === 'pixel_eq_bars') {
    // 4) 像素频谱律动光墙（16 列 × 10 行实时律动 LED 音乐频谱矩阵 + 白色峰值坠落灯珠，仅增 1 DrawCall！）
    const texTop = makeRgbMarqueeTexture(bag, 'rainbow', { repeat: 1.5 });
    const matTop = makeRgbStripMat(texTop);
    const chanM = bag.mat(0x1a1f27, { roughness: 0.50, metalness: 0.26 });
    bag.box(group, W - 0.26, 0.072, 0.048, chanM, 0, H - 0.15, -D / 2 + 0.030, 0, 0, 0, false, true);
    addAnimRgbBox(W - 0.30, 0.042, 0.032, matTop, 0, H - 0.15, -D / 2 + 0.056);

    const eqY = Math.min(H - 0.84, 2.22);
    const eqW = Math.min(2.76, featSpan - 0.38);
    const eqH = 0.86;
    const bz = -D / 2 + 0.032;
    // 哑光拉丝铝金属外框 + 下缘同步跑马流光条
    bag.box(group, eqW + 0.14, eqH + 0.14, 0.056, chanM, featCenter, eqY, bz, 0, 0, 0, true, true);
    addAnimRgbBox(eqW + 0.04, 0.026, 0.028, matTop, featCenter, eqY - eqH * 0.5 - 0.044, bz + 0.036);

    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 160;
      cv.height = 64;
      const ctx = cv.getContext('2d');
      const eqTex = bag.trackTex(new THREE.CanvasTexture(cv));
      eqTex.colorSpace = THREE.SRGBColorSpace;
      eqTex.minFilter = THREE.NearestFilter;
      eqTex.magFilter = THREE.NearestFilter;
      eqTex.generateMipmaps = false;
      const eqMat = bag.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: eqTex, toneMapped: false }));
      eqMat.userData.noPixelShade = true;
      const eqScreen = new THREE.Mesh(bag.trackGeo(new THREE.PlaneGeometry(eqW, eqH)), eqMat);
      eqScreen.position.set(featCenter, eqY, bz + 0.033);
      eqScreen.userData.vcAnimNode = true;
      group.add(eqScreen);

      const cols = 16;
      const rows = 9;
      const colPalette = [
        '#28e6ff', '#2cd4ff', '#38beff', '#48a4ff', '#5c8cff', '#7478ff', '#8e68ff', '#aa5cff',
        '#c654ff', '#e250e8', '#f854c4', '#ff5ca0', '#ff6c7c', '#ff865a', '#ffaa46', '#ffd248',
      ];
      let lastDrawT = -999;
      const drawEqFrame = (t) => {
        ctx.fillStyle = '#0a0e16';
        ctx.fillRect(0, 0, 160, 64);
        const padX = 4, padY = 4;
        const cellW = (160 - padX * 2) / cols;
        const cellH = (64 - padY * 2) / rows;
        for (let c = 0; c < cols; c++) {
          const wave = 0.50
            + 0.28 * Math.sin(t * 4.4 + c * 0.58)
            + 0.18 * Math.cos(t * 7.1 - c * 0.92)
            + 0.10 * Math.sin(t * 2.3 + c * 1.35);
          const lit = Math.max(1, Math.min(rows - 1, Math.round(wave * (rows - 1))));
          const peak = Math.min(rows - 1, lit + 1);
          const colHex = colPalette[(c + Math.floor(t * 2.2)) % cols];
          for (let r = 0; r < rows; r++) {
            const x = Math.round(padX + c * cellW + 1);
            const y = Math.round(64 - padY - (r + 1) * cellH + 1);
            const bw = Math.max(2, Math.floor(cellW - 2));
            const bh = Math.max(2, Math.floor(cellH - 2));
            if (r < lit) {
              ctx.fillStyle = colHex;
              ctx.fillRect(x, y, bw, bh);
              ctx.fillStyle = 'rgba(255,255,255,0.24)';
              ctx.fillRect(x, y, bw, 1);
            } else if (r === peak) {
              ctx.fillStyle = '#e8fbff';
              ctx.fillRect(x, y, bw, bh);
            } else {
              ctx.fillStyle = 'rgba(42, 54, 74, 0.42)';
              ctx.fillRect(x, y, bw, bh);
            }
          }
        }
        eqTex.needsUpdate = true;
      };
      drawEqFrame(0);
      const eqHalo = makeRgbGlowHalo(eqW + 1.1, eqH + 0.9, featCenter, eqY, bz + 0.05, 0x58a8ff, 0.28);
      animUpdaters.push((t) => {
        if (texTop) texTop.offset.x = -((t * 0.26) % 1);
        if (Math.abs(t - lastDrawT) >= 0.045 || lastDrawT < 0) {
          lastDrawT = t;
          drawEqFrame(t);
        }
        if (eqHalo) eqHalo.material.color.setHSL(((t * 0.16) % 1), 0.90, 0.60);
      });
    }
  } else if (sh.backWallFeature === 'neon_tube_lines') {
    // 5) 赛博线性霓虹灯管（Govee Glide 风格几何折线流光灯管 + 极光顶沿跑马灯带！）
    const texTop = makeRgbMarqueeTexture(bag, 'aurora', { repeat: 1.5 });
    const texTubeA = makeRgbMarqueeTexture(bag, 'cyber', { repeat: 1.0 });
    const texTubeB = makeRgbMarqueeTexture(bag, 'rainbow', { repeat: 0.85 });
    const matTop = makeRgbStripMat(texTop);
    const matTubeA = makeRgbStripMat(texTubeA);
    const matTubeB = makeRgbStripMat(texTubeB);
    const chanM = bag.mat(0x1b2028, { roughness: 0.50, metalness: 0.25 });
    bag.box(group, W - 0.26, 0.072, 0.048, chanM, 0, H - 0.15, -D / 2 + 0.030, 0, 0, 0, false, true);
    addAnimRgbBox(W - 0.30, 0.042, 0.032, matTop, 0, H - 0.15, -D / 2 + 0.056);

    const midY = Math.min(H - 0.86, 2.22);
    const spanW = Math.min(3.15, featSpan - 0.36);
    const spanH = 0.72;
    const bz = -D / 2 + 0.036;
    const addNeonChain = (pts, matTube, thick = 0.048) => {
      for (let i = 0; i < pts.length; i++) {
        const [ux, uy] = pts[i];
        const px = featCenter + ux * spanW;
        const py = midY + uy * spanH;
        // 哑光黑拐角接头圆柱
        bag.cyl(group, thick * 0.76, thick * 0.76, 0.042, 10, chanM, px, py, bz, Math.PI / 2, 0, 0, false, false);
        if (i < pts.length - 1) {
          const [nx, ny] = pts[i + 1];
          const qx = featCenter + nx * spanW;
          const qy = midY + ny * spanH;
          const mx = (px + qx) * 0.5;
          const my = (py + qy) * 0.5;
          const len = Math.hypot(qx - px, qy - py);
          const ang = Math.atan2(qy - py, qx - px);
          bag.box(group, len + 0.01, thick * 1.28, 0.028, chanM, mx, my, bz - 0.008, 0, 0, ang, false, false);
          addAnimRgbBox(len, thick, 0.034, matTube, mx, my, bz + 0.014, 0, 0, ang);
        }
      }
    };
    // 主赛博脉冲折线灯管
    addNeonChain([
      [-0.48, -0.24], [-0.28, -0.24], [-0.16,  0.28], [0.06,  0.28],
      [ 0.18, -0.22], [ 0.36, -0.22], [ 0.48,  0.24],
    ], matTubeA, 0.050);
    // 副平行流光细灯管（零交叉平行回声折线，Govee Glide 建筑级赛博层次！）
    addNeonChain([
      [-0.46,  0.10], [-0.30,  0.10], [-0.22,  0.34],
    ], matTubeB, 0.036);
    addNeonChain([
      [ 0.18,  0.18], [ 0.32,  0.18], [ 0.40,  0.38],
    ], matTubeB, 0.036);
    addNeonChain([
      [-0.12, -0.20], [ 0.08, -0.20],
    ], matTubeB, 0.034);
    const halos = [
      makeRgbGlowHalo(1.80, 1.25, featCenter - spanW * 0.26, midY, bz + 0.05, 0x36e0ff, 0.28),
      makeRgbGlowHalo(1.80, 1.25, featCenter + spanW * 0.26, midY, bz + 0.05, 0xc854ff, 0.28),
    ].filter(Boolean);
    animUpdaters.push((t) => {
      if (texTop) texTop.offset.x = -((t * 0.24) % 1);
      if (texTubeA) texTubeA.offset.x = -((t * 0.36) % 1);
      if (texTubeB) texTubeB.offset.x = ((t * 0.30) % 1);
      for (let i = 0; i < halos.length; i++) {
        halos[i].material.color.setHSL(((0.50 + 0.35 * Math.sin(t * 1.4 + i * 2.2)) % 1 + 1) % 1, 0.92, 0.60);
      }
    });
  }

  // 后墙双侧精致暖光壁灯（极客 RGB 氛围灯墙模式下自动收起复古壁灯，避免穿模冲突！）
  if (!isRgbWallFeature) {
    const sconceY = Math.min(H - 0.58, isTerrace ? 2.55 : (isCabin ? 2.48 : 3.45));
    const sconceHoles = backWinHolesAtY(sconceY - 0.28, sconceY + 0.28);
    for (const sx of [-(W * 0.38), W * 0.38]) {
      if (sconceHoles.some(([a, b]) => sx >= a - 0.12 && sx <= b + 0.12)) continue;
      bag.box(group, 0.14, 0.22, 0.06, frameM, sx, sconceY, -D / 2 + 0.04);
      bag.cyl(group, 0.08, 0.13, 0.18, 8, brassM, sx, sconceY + 0.02, -D / 2 + 0.14);
      bag.cyl(group, 0.06, 0.06, 0.12, 8, sconceGlow, sx, sconceY - 0.06, -D / 2 + 0.14, 0, 0, 0, false, false);
      // 零动态光源洗墙暖光晕（自动随白昼/黄昏/夜晚调节明暗，1 DrawCall）
      addWarmGlowHalo(group, bag, 1.65, 1.85, sx, sconceY - 0.14, -D / 2 + 0.09, { opacity: 0.35, color: 0xffd27a });
    }
  }

  // 左墙踢脚线 + 个人小屋专属「外凸式真飘窗 & 主题窗台软装」或公共大厅经典采光窗
  bag.box(group, 0.07, 0.16, D + 0.08, skirtM, -W / 2 + 0.035, 0.19, 0);

  if (useCabinBayWindow) {
    // =========================================================================
    // 个人小屋专属：外凸式建筑大飘窗（深 0.64m 实木窗台 + 窗帘 + 串灯 + 软垫抱枕可坐 + 满满主题窗台小物件！）
    // =========================================================================
    const bayOut = 0.50;
    const bayIn = 0.14;
    const bayZ0 = -D * 0.5 + 0.38;
    const bayZ1 =  D * 0.5 - 0.38;
    const bayLen = bayZ1 - bayZ0;
    const sillH = 0.58;
    const topBandH = 0.40;
    const winH = Math.max(1.25, H - sillH - topBandH);
    const winCy = sillH + winH * 0.5;
    const isModernBay = sh.windowStyle === 'curtain_glass' || isModernWall;
    const bayWallM = isDarkWall ? wallM : (isModernBay ? slateM : wallM);
    const bayMullM = isModernBay ? frameM : (sh.windowStyle === 'classic_grid' ? whiteM : slatDkM);
    const baySillM = isDarkWall ? slatDkM : (isModernBay ? whiteM : slatM);

    // 1) 左墙南北两段实心端墙柱 + 窗顶连续过梁 + 顶沿收口
    const pierLen = bayZ0 - (-D * 0.5);
    bag.box(group, wallT, H, pierLen + 0.08, bayWallM, -W / 2 - wallT / 2, H / 2, -D / 2 + pierLen * 0.5);
    bag.box(group, wallT, H, pierLen + 0.08, bayWallM, -W / 2 - wallT / 2, H / 2,  D / 2 - pierLen * 0.5);
    bag.box(group, wallT, topBandH, D + 0.10, bayWallM, -W / 2 - wallT / 2, H - topBandH * 0.5, 0);
    bag.box(group, 0.54, 0.18, D + 0.52, topCapM, -W / 2 - wallT / 2, H + 0.09, 0);

    // 2) 外凸飘窗基座柜体（落于箱庭底板 y=0.08..sillH，零悬空）+ 宽大 0.64m 实木飘窗台面 + 飘窗顶部小挑檐
    const baseDepth = bayOut + bayIn;
    const baseCx = -W / 2 - bayOut * 0.5 + bayIn * 0.5;
    bag.box(group, baseDepth - 0.06, sillH - 0.05, bayLen + 0.08, bayWallM, baseCx - 0.02, 0.05 + (sillH - 0.05) * 0.5, 0);
    // 室内飘窗底座饰面板（深色极客墙自动配哑光深灰，亮色墙配白/原木）
    bag.box(group, 0.03, sillH - 0.14, bayLen - 0.10, isDarkWall ? frameM : (isModernBay ? whiteM : bag.mat(0xf2eadc, { roughness: 0.86 })), -W / 2 + bayIn - 0.03, 0.11 + (sillH - 0.14) * 0.5, 0, 0, 0, 0, false, true);
    // 宽大温润实木飘窗台面（顶面 y = sillH + 0.03 = 0.61m）
    bag.box(group, baseDepth + 0.04, 0.06, bayLen + 0.16, baySillM, baseCx, sillH, 0, 0, 0, 0, true, true);
    // 飘窗外凸顶檐（与主墙檐口齐平衔接，层次感拉满！）
    bag.box(group, bayOut + 0.24, 0.16, bayLen + 0.28, topCapM, -W / 2 - bayOut * 0.5 - 0.06, H - topBandH + 0.10, 0);

    // 3) 飘窗三面通透哑光玻璃 + 精致竖向窗框与上气窗横棂
    const outerX = -W / 2 - bayOut + 0.04;
    bag.box(group, 0.05, winH, bayLen - 0.08, glassM, outerX, winCy, 0, 0, 0, 0, false, false);
    // 飘窗左右外凸侧窗玻璃与边框
    for (const sz of [bayZ0 + 0.02, bayZ1 - 0.02]) {
      bag.box(group, bayOut - 0.08, winH, 0.05, glassM, -W / 2 - bayOut * 0.5, winCy, sz, 0, 0, 0, false, false);
      bag.box(group, 0.11, winH + 0.06, 0.11, bayMullM, outerX, winCy, sz);
      bag.box(group, bayOut, 0.08, 0.09, bayMullM, -W / 2 - bayOut * 0.5, sillH + winH - 0.04, sz);
    }
    const panes = D <= 5.6 ? 3 : 4;
    for (let i = 1; i < panes; i++) {
      const mz = bayZ0 + (i / panes) * bayLen;
      bag.box(group, 0.09, winH, 0.085, bayMullM, outerX, winCy, mz);
    }
    // 顶部横棂与窗上缘框
    bag.box(group, 0.09, 0.075, bayLen, bayMullM, outerX, sillH + winH * 0.72, 0);
    bag.box(group, 0.11, 0.09, bayLen + 0.08, bayMullM, outerX, sillH + winH - 0.03, 0);

    // 4) 飘窗顶部温柔垂弧暖星串灯（低开销零光源，给窗景镶上治愈光边！）
    const bayFairyM = bag.mat(0xfff1c6, { emissive: 0xffd06e, emissiveIntensity: 0.96, noPixelShade: true });
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const fz = bayZ0 + 0.25 + t * (bayLen - 0.50);
      const sag = Math.sin(t * Math.PI) * 0.14;
      bag.box(group, 0.045, 0.045, 0.045, bayFairyM, -W / 2 - 0.16, sillH + winH - 0.14 - sag, fz, 0, 0.5, 0, false, false);
    }

    // 5) 飘窗南半区：松软可坐飘窗坐垫 + 双色斜靠抱枕 + 搭边针织盖毯 + 迷你木托盘茶点（点击即可坐上飘窗！）
    const sillTopY = sillH + 0.03;
    const sillMidX = -W / 2 - bayOut * 0.5 + bayIn * 0.5;
    const seatZ = bayZ1 - 1.02;
    const seatLen = 1.38;
    const cushColMap = {
      collector_hobby_den: [0x36404c, 0x46b8e4, 0xe0a244],
      street_sport_loft:   [0x485664, 0xe0783c, 0x52b0dc],
      vinyl_hifi_den:      [0x5e5246, 0xa8643a, 0xd8a24c],
      tech_gadget_den:     [0x3c4854, 0x46b8e4, 0x62b488],
      cyber_esports_den:   [0x36404c, 0x46b8e4, 0xd88c42],
      walnut_geek_study:   [0x5c524a, 0x9c623c, 0x5a7060],
      wide_desk_scholar:   [0xd6dee4, 0x527a9c, 0xc89a64],
      buaa_aerospace_loft: [0x506274, 0x2f78b4, 0xdca248],
      whisper_cottage:     [0xf2e4ce, 0xd89c78, 0x8ea88c],
      magic_academy:     [0x544a78, 0x8b74b4, 0xe0b25c],
      cozy_wood_home:    [0xf0e4d0, 0xc98c64, 0x82a086],
      cream_atelier:     [0xf6e6ea, 0xe4a8b4, 0xdcc4a2],
      kyoto_tatami:      [0xd8ccb0, 0x7c9884, 0xc29258],
      starry_loft:       [0x5a688c, 0x9aa4c2, 0xe4aa5c],
      sunlit_greenhouse: [0xdce6d4, 0x7aa47c, 0xe6be68],
      otaku_room:        [0xf4dce8, 0xb496d8, 0x7cc4e4],
      geek_station:      [0x566270, 0xd88c48, 0x52b6dc],
      research_lab:      [0xd2dce4, 0x5c8ab0, 0xe4b868],
    };
    const [cMain, cPil1, cPil2] = cushColMap[tpl.id] || [0xf0e4d0, 0xd49672, 0x82a086];
    const baySeatG = new THREE.Group();
    baySeatG.position.set(sillMidX + 0.02, sillTopY, seatZ);
    // 软垫本体 + 侧缘垂挂针织小盖毯
    bag.box(baySeatG, 0.52, 0.072, seatLen, bag.fabricMat(cMain, 0.95), 0, 0.036, 0, 0, 0, 0, false, true);
    bag.box(baySeatG, 0.055, 0.24, 0.42, bag.fabricMat(cPil2, 0.96), 0.27, -0.05, -0.22, 0, 0, 0, false, true);
    bag.box(baySeatG, 0.24, 0.032, 0.42, bag.fabricMat(cPil2, 0.96), 0.14, 0.082, -0.22, 0, 0, 0, false, true);
    // 靠窗南角两只松软大抱枕
    bag.box(baySeatG, 0.34, 0.26, 0.12, bag.fabricMat(cPil1, 0.95), -0.02, 0.18, seatLen * 0.5 - 0.16, -0.26, 0.08, 0);
    bag.box(baySeatG, 0.28, 0.22, 0.11, bag.fabricMat(cPil2, 0.95),  0.04, 0.15, seatLen * 0.5 - 0.34, -0.32, -0.18, 0);
    // 垫上迷你原木小茶盘 + 陶瓷热茶杯 + 翻开的睡前小书
    bag.box(baySeatG, 0.26, 0.022, 0.34, slatM, 0.02, 0.082, -0.42, 0, 0.08, 0);
    bag.cyl(baySeatG, 0.038, 0.032, 0.075, 8, whiteM, -0.02, 0.128, -0.48);
    bag.box(baySeatG, 0.15, 0.024, 0.20, bag.mat(0xf4efe4), 0.03, 0.104, -0.33, 0, -0.15, 0);
    const baySeatInteract = {
      kind: 'seat_spot',
      itemId: '__bay_window_seat',
      seatType: 'bay_window',
      x: +(-W / 2 + 0.04).toFixed(2),
      z: +seatZ.toFixed(2),
      rot: Math.PI / 2,
      icon: '',
      short: '坐飘窗',
      title: '坐上飘窗发呆看书',
      seats: [
        { x: +(-W / 2 - 0.02).toFixed(3), y: 0.26, z: +(seatZ - 0.06).toFixed(3), yaw: Math.PI / 2, seatMode: 'sofa', label: '飘窗软垫', exitX: +(-W / 2 + 0.72).toFixed(3), exitZ: +seatZ.toFixed(3) },
      ],
    };
    baySeatG.userData.vcInteract = baySeatInteract;
    group.add(baySeatG);
    interactables.push({ id: '__bay_window_seat', ...baySeatInteract, y: sillTopY, radius: 2.1, mesh: baySeatG });

    // 6) 飘窗中北段窗台：按 10 套风格量身定制的治愈微缩软装小景（绿植/垂藤/小熊/望远镜/魔药/盆景/手办/火箭！）
    const addSillMiniPot = (px, pz, potHex, leafHex, bloomHex = null, trail = false) => {
      bag.cyl(group, 0.085, 0.068, 0.13, 8, bag.mat(potHex, { roughness: 0.86 }), px, sillTopY + 0.065, pz);
      const lg = bag.trackGeo(new THREE.IcosahedronGeometry(0.115, 1));
      const lm = new THREE.Mesh(lg, bag.mat(leafHex, { roughness: 0.88 }));
      lm.position.set(px, sillTopY + 0.19, pz);
      lm.scale.set(1.06, 0.88, 1.06);
      lm.receiveShadow = false;
      group.add(lm);
      if (bloomHex) {
        const bm = bag.mat(bloomHex, { roughness: 0.82 });
        bag.box(group, 0.052, 0.052, 0.052, bm, px + 0.04, sillTopY + 0.28, pz + 0.03, 0.3, 0.4, 0, false, false);
        bag.box(group, 0.046, 0.046, 0.046, bm, px - 0.04, sillTopY + 0.26, pz - 0.04, 0.2, 0.8, 0, false, false);
      }
      if (trail) {
        for (const [dx, dy, dz, sc] of [[0.14, 0.05, 0.04, 0.62], [0.22, -0.09, 0.07, 0.52], [0.24, -0.24, 0.09, 0.44]]) {
          const tm = new THREE.Mesh(lg, bag.mat(leafHex, { roughness: 0.88 }));
          tm.position.set(px + dx, sillTopY + dy, pz + dz);
          tm.scale.setScalar(sc);
          tm.receiveShadow = false;
          group.add(tm);
        }
      }
    };
    const addSillBookStack = (px, pz, cols) => {
      cols.forEach((hex, idx) => {
        bag.box(group, 0.22 - idx * 0.015, 0.042, 0.16, bag.mat(hex), px, sillTopY + 0.022 + idx * 0.042, pz, 0, (idx - 1) * 0.14, 0);
      });
    };
    const addSillJarLamp = (px, pz, glowHex = 0xffcf72) => {
      bag.cyl(group, 0.072, 0.072, 0.17, 10, bag.mat(0xfff4d4, { emissive: glowHex, emissiveIntensity: 0.92, noPixelShade: true }), px, sillTopY + 0.088, pz, 0, 0, 0, false, false);
      bag.cyl(group, 0.058, 0.065, 0.032, 10, slatDkM, px, sillTopY + 0.185, pz);
      addWarmGlowHalo(group, bag, 0.95, 0.95, px, sillTopY + 0.015, pz, { rotX: -Math.PI / 2, opacity: 0.34, color: glowHex });
    };

    const nZ1 = bayZ0 + 0.38;   // 窗台最北端（床头旁）
    const nZ2 = bayZ0 + 1.02;   // 窗台中北段
    const nZ3 = seatZ - seatLen * 0.5 - 0.38; // 靠垫北侧紧邻小景

    if (cabinBalcStyle === 'stargaze') {
      // 魔法学院 / 星空阁楼：窗台黄铜观星望远镜 + 发光魔药瓶组 + 魔法厚书叠 + 发光星灯罐 + 小盆栽
      bag.cyl(group, 0.016, 0.018, 0.36, 6, slatDkM, sillMidX - 0.02, sillTopY + 0.18, nZ3, 0, 0, 0.20);
      bag.cyl(group, 0.016, 0.018, 0.36, 6, slatDkM, sillMidX + 0.08, sillTopY + 0.18, nZ3 - 0.08, 0.18, 0, -0.18);
      bag.cyl(group, 0.016, 0.018, 0.36, 6, slatDkM, sillMidX + 0.08, sillTopY + 0.18, nZ3 + 0.08, -0.18, 0, -0.18);
      bag.cyl(group, 0.048, 0.036, 0.52, 10, brassM, sillMidX - 0.02, sillTopY + 0.42, nZ3, 0, 0, 1.05);
      // 3 只发光彩色魔药瓶 + 魔法古籍
      const potCols = [0xc478ff, 0x58d8c8, 0xffb858];
      potCols.forEach((col, pi) => {
        bag.cyl(group, 0.042, 0.052, 0.12 + (pi % 2) * 0.03, 8, bag.mat(col, { emissive: col, emissiveIntensity: 0.72, noPixelShade: true }), sillMidX - 0.06 + pi * 0.08, sillTopY + 0.07, nZ2 + (pi - 1) * 0.12, 0, 0, 0, false, false);
        bag.cyl(group, 0.020, 0.020, 0.04, 6, slatDkM, sillMidX - 0.06 + pi * 0.08, sillTopY + 0.15, nZ2 + (pi - 1) * 0.12);
      });
      addSillBookStack(sillMidX + 0.04, nZ1 + 0.12, [0x4c3a6e, 0x7c4a58, 0x3a5476]);
      addSillJarLamp(sillMidX - 0.06, nZ1 - 0.10, 0xffc668);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0x6c5e84, 0x588e64, 0xc4a4f0, true);
    } else if (cabinBalcStyle === 'zen') {
      // 京都和风茶居：窗台微型松柏盆景 + 陶制急须茶壶茶杯 + 发光和纸方灯 + 招财猫小摆件
      bag.box(group, 0.34, 0.07, 0.24, bag.mat(0x6e685e), sillMidX, sillTopY + 0.035, nZ3);
      bag.cyl(group, 0.028, 0.042, 0.24, 6, slatDkM, sillMidX, sillTopY + 0.16, nZ3, 0, 0, 0.22);
      const bGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.13, 1));
      for (const [dx, dy, dz, sc] of [[-0.08, 0.28, -0.04, 1.0], [0.06, 0.33, 0.05, 0.85], [-0.02, 0.24, 0.08, 0.72]]) {
        const bm = new THREE.Mesh(bGeo, bag.mat(0x4f7e52, { roughness: 0.88 }));
        bm.position.set(sillMidX + dx, sillTopY + dy, nZ3 + dz);
        bm.scale.set(sc * 1.25, sc * 0.65, sc * 1.1);
        bm.receiveShadow = false;
        group.add(bm);
      }
      // 发光和纸小台灯 + 陶壶茶杯
      bag.box(group, 0.15, 0.24, 0.15, bayFairyM, sillMidX - 0.04, sillTopY + 0.13, nZ2, 0, 0, 0, false, false);
      bag.box(group, 0.17, 0.022, 0.17, slatDkM, sillMidX - 0.04, sillTopY + 0.255, nZ2);
      bag.box(group, 0.17, 0.022, 0.17, slatDkM, sillMidX - 0.04, sillTopY + 0.012, nZ2);
      addWarmGlowHalo(group, bag, 0.95, 0.95, sillMidX - 0.04, sillTopY + 0.015, nZ2, { rotX: -Math.PI / 2, opacity: 0.35, color: 0xffc668 });
      bag.cyl(group, 0.065, 0.075, 0.09, 10, bag.mat(0x524a44), sillMidX + 0.04, sillTopY + 0.05, nZ1);
      addSillMiniPot(sillMidX, bayZ1 - 0.16, 0x8e867a, 0x5c8f58, null, true);
    } else if (cabinBalcStyle === 'pastel') {
      // 二次元秘密基地：窗台毛绒小熊与小兔玩偶 + 粉蓝透光立牌 + 漫画叠 + 粉光小夜灯
      // 迷你小熊与白兔玩偶（面朝室内超治愈！）
      bag.box(group, 0.14, 0.18, 0.14, bag.fabricMat(0xd49a6a, 0.95), sillMidX, sillTopY + 0.09, nZ3 - 0.12);
      bag.box(group, 0.13, 0.12, 0.13, bag.fabricMat(0xd49a6a, 0.95), sillMidX, sillTopY + 0.23, nZ3 - 0.12);
      bag.box(group, 0.13, 0.16, 0.13, bag.fabricMat(0xf8f0f4, 0.95), sillMidX + 0.02, sillTopY + 0.08, nZ3 + 0.12);
      bag.box(group, 0.11, 0.11, 0.11, bag.fabricMat(0xf8f0f4, 0.95), sillMidX + 0.02, sillTopY + 0.20, nZ3 + 0.12);
      bag.box(group, 0.03, 0.11, 0.03, bag.fabricMat(0xf4c4d4, 0.95), sillMidX + 0.02, sillTopY + 0.30, nZ3 + 0.09);
      bag.box(group, 0.03, 0.11, 0.03, bag.fabricMat(0xf4c4d4, 0.95), sillMidX + 0.02, sillTopY + 0.30, nZ3 + 0.15);
      // 亚克力角色立牌 + 漫画书叠 + 粉暖星灯
      bag.box(group, 0.025, 0.24, 0.16, bag.mat(0xffb4d4, { emissive: 0xff9ec8, emissiveIntensity: 0.35 }), sillMidX - 0.04, sillTopY + 0.13, nZ2 - 0.08, 0, 0.15, 0);
      bag.box(group, 0.025, 0.22, 0.14, bag.mat(0x88d4f4, { emissive: 0x66c4ee, emissiveIntensity: 0.35 }), sillMidX + 0.04, sillTopY + 0.12, nZ2 + 0.12, 0, -0.18, 0);
      addSillBookStack(sillMidX, nZ1 + 0.08, [0xf0a6c4, 0xa898e0, 0x86c8e8]);
      addSillJarLamp(sillMidX - 0.05, nZ1 - 0.16, 0xffb8d8);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0xf2d4dc, 0x62a46c, 0xf8a6c4, true);
    } else if (cabinBalcStyle === 'esports_bay') {
      // 黑武士电竞书房飘窗：亚克力机甲/潮鞋透明展示盒 + 发光暖橙辉光管桌钟 + 冰蓝氛围条 + 极简深灰仙人掌
      const cubeGlass = bag.mat(CAMPUS_PALETTE.glassBlue, { roughness: 0.82, transparent: true, opacity: 0.28, noPixelShade: true });
      bag.box(group, 0.28, 0.03, 0.28, frameM, sillMidX, sillTopY + 0.015, nZ3);
      bag.box(group, 0.26, 0.30, 0.26, cubeGlass, sillMidX, sillTopY + 0.18, nZ3, 0, 0, 0, false, false);
      // 展示盒内经典红白蓝像素机甲
      bag.box(group, 0.10, 0.14, 0.08, whiteM, sillMidX, sillTopY + 0.12, nZ3);
      bag.box(group, 0.12, 0.08, 0.09, bag.mat(0x2f78b8), sillMidX, sillTopY + 0.20, nZ3);
      bag.box(group, 0.07, 0.07, 0.07, whiteM, sillMidX, sillTopY + 0.27, nZ3);
      bag.box(group, 0.02, 0.14, 0.02, bag.mat(0x58dcff, { emissive: 0x3ec4f0, emissiveIntensity: 0.9, noPixelShade: true }), sillMidX + 0.07, sillTopY + 0.19, nZ3 + 0.05, 0.2, 0, 0, false, false);
      // 暖橙辉光管桌钟
      bag.box(group, 0.12, 0.05, 0.28, slatDkM, sillMidX, sillTopY + 0.028, nZ2);
      for (const dz of [-0.08, 0, 0.08]) {
        bag.cyl(group, 0.022, 0.022, 0.095, 8, bag.mat(0xffaa44, { emissive: 0xff8822, emissiveIntensity: 0.95, noPixelShade: true }), sillMidX, sillTopY + 0.095, nZ2 + dz, 0, 0, 0, false, false);
      }
      addSillBookStack(sillMidX, nZ1 + 0.08, [0x2e3a48, 0x3c6c94, 0x4a5460]);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0x3a424c, 0x4e8c58, null, false);
    } else if (cabinBalcStyle === 'walnut_bay') {
      // 胡桃木桌搭 / 学霸房飘窗：手冲咖啡壶与滤杯托盘 + 复古黑胶/设计画册叠 + 哑光黑陶绿植盆 + 暖光玻璃灯罐
      bag.box(group, 0.26, 0.022, 0.34, slatDkM, sillMidX, sillTopY + 0.012, nZ3);
      bag.cyl(group, 0.06, 0.075, 0.13, 10, frameM, sillMidX - 0.02, sillTopY + 0.085, nZ3 - 0.07);
      bag.cyl(group, 0.055, 0.048, 0.09, 10, bag.mat(0xdce8f0, { transparent: true, opacity: 0.56, noPixelShade: true }), sillMidX + 0.03, sillTopY + 0.065, nZ3 + 0.08, 0, 0, 0, false, false);
      bag.cyl(group, 0.058, 0.022, 0.06, 10, whiteM, sillMidX + 0.03, sillTopY + 0.13, nZ3 + 0.08);
      addSillBookStack(sillMidX, nZ2, [0x5e4634, 0x3c586e, 0xd4c4a8]);
      addSillJarLamp(sillMidX - 0.04, nZ1 - 0.10, 0xffca6a);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0x343a42, 0x4f8a56, null, true);
    } else if (cabinBalcStyle === 'modern') {
      // 极客工坊 / 科研私塾：微型长征火箭模型 + 辉光管暖橙桌灯 + 极简水泥多肉盆栽 + 专业期刊叠
      bag.cyl(group, 0.055, 0.055, 0.025, 10, frameM, sillMidX, sillTopY + 0.015, nZ3);
      bag.cyl(group, 0.036, 0.042, 0.30, 10, whiteM, sillMidX, sillTopY + 0.17, nZ3);
      bag.cyl(group, 0.004, 0.036, 0.11, 10, bag.mat(0xd85848), sillMidX, sillTopY + 0.37, nZ3);
      // 暖橙辉光管桌钟
      bag.box(group, 0.12, 0.05, 0.26, slatDkM, sillMidX, sillTopY + 0.028, nZ2);
      for (const dz of [-0.075, 0, 0.075]) {
        bag.cyl(group, 0.022, 0.022, 0.095, 8, bag.mat(0xffaa44, { emissive: 0xff8822, emissiveIntensity: 0.92, noPixelShade: true }), sillMidX, sillTopY + 0.095, nZ2 + dz, 0, 0, 0, false, false);
      }
      addSillBookStack(sillMidX, nZ1 + 0.10, [0x4c789a, 0xd89c52, 0x606e7c]);
      addSillMiniPot(sillMidX - 0.02, nZ1 - 0.18, 0x9aa4ae, 0x589660, null, false);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0x86909a, 0x6aa866, null, true);
    } else {
      // 呓语手作 / 原木治愈 / 奶油法式 / 森系花房：繁茂垂藤花盆 + 盛开花朵 + 黄铜浇水壶 + 暖光玻璃瓶灯 + 靠窗小画框 + 书叠！
      addSillMiniPot(sillMidX + 0.02, nZ3, 0xc87452, 0x589a5c, tpl.id === 'sunlit_greenhouse' ? 0xf6d052 : 0xf4a4be, true);
      addSillMiniPot(sillMidX - 0.05, nZ2 + 0.16, 0xe8e0d0, 0x68aa5c, 0xf6d46c, false);
      // 黄铜迷你浇水壶
      bag.cyl(group, 0.055, 0.065, 0.11, 8, brassM, sillMidX + 0.06, sillTopY + 0.058, nZ2 - 0.10);
      bag.cyl(group, 0.012, 0.018, 0.14, 6, brassM, sillMidX + 0.11, sillTopY + 0.10, nZ2 - 0.16, -0.75, 0, 0);
      // 斜倚窗框的温馨水彩明信片小画框 + 叠放精装书 + 暖光星星罐灯
      bag.box(group, 0.025, 0.22, 0.18, slatDkM, sillMidX - 0.08, sillTopY + 0.11, nZ1 + 0.18, 0, 0.22, 0.16);
      bag.box(group, 0.030, 0.17, 0.13, bag.mat(0x9ec0d4), sillMidX - 0.075, sillTopY + 0.11, nZ1 + 0.18, 0, 0.22, 0.16, false, false);
      addSillBookStack(sillMidX + 0.04, nZ1 - 0.02, [0xd8946e, 0x84a88c, 0xe6c888]);
      addSillJarLamp(sillMidX - 0.04, nZ1 - 0.22, 0xffce6e);
      addSillMiniPot(sillMidX + 0.02, bayZ1 - 0.16, 0xd48462, 0x569a5c, 0xf4a4be, true);
    }
  } else if (sh.customWindows || leftWins.length > 0 || sh.windowStyle === 'solid') {
    buildSlicedWall({
      parent: group, bag, axis: 'z', span: D, wallH: H, wallT,
      fixedCenter: -W / 2 - wallT / 2, extraNeg: 0.0, extraPos: 0.0,
      windows: leftWins, wallM, frameM, whiteM, slatM, slatDkM, glassM, addWindowSillPlant,
    });
    bag.box(group, 0.54, 0.20, D + 0.50, topCapM, -W / 2 - wallT / 2, H + 0.10, 0);
  } else if (sh.windowStyle === 'classic_grid') {
    const sillH = isCabin ? 0.94 : 1.15;
    const topBandH = isCabin ? 0.52 : 0.85;
    const winH = Math.max(1.15, H - sillH - topBandH);
    const winCy = sillH + winH * 0.5;
    bag.box(group, wallT, sillH, D, wallM, -W / 2 - wallT / 2, sillH * 0.5, 0);
    bag.box(group, wallT, topBandH, D, wallM, -W / 2 - wallT / 2, H - topBandH * 0.5, 0);
    const bays = D <= 8.5 ? 2 : 3;
    const pierW = D <= 8.5 ? 0.62 : 0.78;
    const baySpan = D / bays;
    for (let i = 0; i <= bays; i++) {
      const wz = -D / 2 + i * baySpan;
      bag.box(group, wallT, H, pierW, wallM, -W / 2 - wallT / 2, H / 2, wz);
    }
    for (let i = 0; i < bays; i++) {
      const cz = -D / 2 + (i + 0.5) * baySpan;
      const gw = Math.max(1.35, baySpan - pierW - 0.04);
      bag.box(group, 0.06, winH, gw, glassM, -W / 2 - 0.18, winCy, cz, 0, 0, 0, false, false);
      bag.box(group, 0.52, 0.11, gw + 0.22, whiteM, -W / 2 - 0.10, sillH + 0.02, cz);
      bag.box(group, 0.44, 0.10, gw + 0.18, whiteM, -W / 2 - 0.14, sillH + winH, cz);
      bag.box(group, 0.12, winH, 0.10, frameM, -W / 2 - 0.15, winCy, cz);
      bag.box(group, 0.12, 0.09, gw, frameM, -W / 2 - 0.15, sillH + winH * 0.64, cz);
      bag.box(group, 0.12, winH, 0.09, frameM, -W / 2 - 0.15, winCy, cz - gw * 0.49);
      bag.box(group, 0.12, winH, 0.09, frameM, -W / 2 - 0.15, winCy, cz + gw * 0.49);
      if (bays === 2 || i !== 1) addWindowSillPlant(-W / 2 + 0.04, sillH + 0.075, cz + (i === 0 ? 0.45 : -0.45), i);
    }
    bag.box(group, 0.56, 0.24, D + 0.54, whiteM, -W / 2 - wallT / 2, H + 0.1, 0);
  } else if (sh.windowStyle === 'curtain_glass') {
    const lowH = isCabin ? 0.54 : 0.58;
    const hiH = isCabin ? 0.40 : 0.45;
    bag.box(group, wallT, lowH, D, slateM, -W / 2 - wallT / 2, lowH * 0.5, 0);
    bag.box(group, wallT + 0.12, 0.08, D + 0.06, whiteM, -W / 2 - wallT / 2 + 0.04, lowH + 0.02, 0);
    bag.box(group, wallT, hiH, D, slateM, -W / 2 - wallT / 2, H - hiH * 0.5, 0);
    bag.box(group, 0.06, H - lowH - hiH, D - 0.4, glassM, -W / 2 - 0.18, lowH + (H - lowH - hiH) * 0.5, 0, 0, 0, 0, false, false);
    const cols = D <= 8.5 ? 3 : 4;
    for (let i = 0; i <= cols; i++) {
      const mz = -D / 2 + 0.12 + (i / cols) * (D - 0.24);
      bag.box(group, 0.26, H, 0.18, frameM, -W / 2 - 0.16, H / 2, mz);
    }
    bag.box(group, 0.22, 0.11, D, frameM, -W / 2 - 0.16, Math.min(2.65, H - 0.85), 0);
    bag.box(group, 0.20, 0.08, D, frameM, -W / 2 - 0.16, Math.min(1.45, lowH + (H - lowH - hiH) * 0.36), 0);
    bag.box(group, 0.50, 0.18, D + 0.48, slateM, -W / 2 - wallT / 2, H + 0.08, 0);
  } else if (sh.windowStyle === 'wood_full') {
    const lowH = isCabin ? 0.72 : 0.78;
    const hiH = isCabin ? 0.46 : 0.62;
    bag.box(group, wallT, lowH, D, wallM, -W / 2 - wallT / 2, lowH * 0.5, 0);
    bag.box(group, wallT + 0.16, 0.10, D + 0.06, slatM, -W / 2 - wallT / 2 + 0.06, lowH + 0.02, 0);
    bag.box(group, wallT, hiH, D, wallM, -W / 2 - wallT / 2, H - hiH * 0.5, 0);
    bag.box(group, 0.06, H - lowH - hiH, D - 0.8, glassM, -W / 2 - 0.18, lowH + (H - lowH - hiH) * 0.5, 0, 0, 0, 0, false, false);
    const cols = D <= 8.5 ? 2 : 3;
    for (let i = 0; i <= cols; i++) {
      const wz = -D / 2 + 0.22 + (i / cols) * (D - 0.44);
      bag.box(group, 0.28, H, 0.24, slatDkM, -W / 2 - 0.16, H / 2, wz);
    }
    bag.box(group, 0.16, 0.10, D - 0.4, slatDkM, -W / 2 - 0.16, Math.min(2.75, H - 0.76), 0);
    bag.box(group, 0.54, 0.20, D + 0.50, slatM, -W / 2 - wallT / 2, H + 0.10, 0);
    addWindowSillPlant(-W / 2 + 0.02, lowH + 0.07, -D * 0.22, 0);
    addWindowSillPlant(-W / 2 + 0.02, lowH + 0.07,  D * 0.26, 1);
  } else {
    // open_terrace：低矮白石女儿墙 + 窗台迷你盆栽（顶面完全通透，不渲染任何悬挑棚顶或横梁）
    bag.box(group, wallT, 1.22, D, wallM, -W / 2 - wallT / 2, 0.61, 0);
    bag.box(group, 0.52, 0.14, D + 0.24, copeM, -W / 2 - wallT / 2, 1.29, 0);
    addWindowSillPlant(-W / 2 - 0.14, 1.36, -D * 0.24, 0);
    addWindowSillPlant(-W / 2 - 0.14, 1.36,  D * 0.22, 1);
  }

  // 个人小屋居家细节：左侧窗框上方实木窗帘杆 + 双侧垂坠亚麻布艺窗帘 + 束带 + 后墙隐藏顶灯槽与风格墙面故事装饰
  if (isCabin && !isTerrace && sh.windowStyle !== 'solid' && leftWins.length === 0) {
    const curtainHexMap = {
      collector_hobby_den: 0x38414c,
      street_sport_loft:   0x586674,
      vinyl_hifi_den:      0x6b5c50,
      tech_gadget_den:     0x3e4b58,
      cyber_esports_den:   0x38414c,
      walnut_geek_study:   0x6d6862,
      wide_desk_scholar:   0xe4e8ec,
      buaa_aerospace_loft: 0x526478,
      whisper_cottage:     0xf4e8d4,
      magic_academy:     0x5c4e82,
      cozy_wood_home:    0xf2e8d6,
      starry_loft:       0x6d7aa0,
      cream_atelier:     0xf6e6e8,
      kyoto_tatami:      0xeae0c8,
      sunlit_greenhouse: 0xe6efe2,
      research_lab:      0xdbe4ec,
      geek_station:      0x888488,
      otaku_room:        0xf4dce6,
    };
    const curtainM = bag.fabricMat(curtainHexMap[tpl.id] || 0xf0e6d6, 0.95);
    const tieM = bag.fabricMat(0xc89a6a, 0.94);
    const rodY = H - 0.30;
    const rodX = -W / 2 + 0.13;
    const rodLen = Math.max(2.6, D - 0.55);
    bag.cyl(group, 0.022, 0.022, rodLen, 8, slatDkM, rodX, rodY, 0, Math.PI / 2, 0, 0);
    bag.cyl(group, 0.044, 0.044, 0.06, 8, brassM, rodX, rodY, -rodLen * 0.5 - 0.03, Math.PI / 2, 0, 0);
    bag.cyl(group, 0.044, 0.044, 0.06, 8, brassM, rodX, rodY,  rodLen * 0.5 + 0.03, Math.PI / 2, 0, 0);
    const curtH = Math.max(1.5, rodY - (useCabinBayWindow ? 0.62 : 0.32));
    const curtCy = (useCabinBayWindow ? 0.62 : 0.32) + curtH * 0.5;
    for (const side of [-1, 1]) {
      const cz = useCabinBayWindow ? side * (D * 0.5 - 0.30) : side * (rodLen * 0.5 - 0.28);
      // 三道立体布艺褶皱（柔化窗边，零穿模）
      bag.box(group, 0.09, curtH, 0.22, curtainM, rodX, curtCy, cz - 0.14 * side);
      bag.box(group, 0.11, curtH, 0.22, curtainM, rodX + 0.02, curtCy, cz);
      bag.box(group, 0.09, curtH, 0.20, curtainM, rodX, curtCy, cz + 0.13 * side);
      // 中部窗帘束带
      bag.box(group, 0.13, 0.08, 0.54, tieM, rodX + 0.01, 1.18, cz);
    }
  }

  // 个人小屋专属墙面层次（当已启用六边形RGB/频谱光墙/线性霓虹/暗黑格栅流光等主角级 RGB 灯墙时，自动避让以免与模板挂画重影！）
  const suppressCabinWallCenterpiece = ['nanoleaf_rgb', 'cyber_slats_rgb', 'pixel_eq_bars', 'neon_tube_lines'].includes(sh.backWallFeature);
  if (isCabin && backWins.length === 0 && !suppressCabinWallCenterpiece) {
    const coveLedM = bag.mat(0xfff1c6, { emissive: 0xffd06e, emissiveIntensity: 0.96, noPixelShade: true });
    const bz = -D / 2 + 0.08;
    const accentRightMax = entryDoorOpening ? (entryDoorOpening.u0 - 0.18) : (W * 0.5 - 0.42);
    const accentLeftMin = -W * 0.5 + 0.42;
    const accentCenter = (accentLeftMin + accentRightMax) * 0.5;
    const accentSpan = Math.max(2.6, accentRightMax - accentLeftMin);
    // 顶部隐藏洗墙暖光灯槽（RGB 跑马灯带已占据顶沿时自动让位，0 重叠闪烁！）
    if (!isRgbWallFeature) {
      bag.box(group, W - 0.72, 0.024, 0.032, coveLedM, 0, H - 0.16, bz, 0, 0, 0, false, false);
    }
    if (cabinWallAccent === 'whisper_wall' || cabinWallAccent === 'cozy_ledge') {
      // 《呓语小镇》×《动物之森》满载生活气息的立体墙面：三角彩旗串灯 + 复古圆挂钟 + 原木画架搁板 + 软木拍立得板（完美避让门框！）
      const ly = Math.min(H - 0.88, 2.16);
      const flagCols = [0xe8b498, 0xf2dfb8, 0x9ab89c, 0xe8c4c8, 0xd8b482];
      const fCount = 7;
      for (let i = 0; i < fCount; i++) {
        const t = i / (fCount - 1);
        const fx = accentLeftMin + t * accentSpan;
        const fy = H - 0.30 - Math.sin(t * Math.PI) * 0.18;
        bag.box(group, 0.052, 0.052, 0.052, coveLedM, fx, fy, bz + 0.04, 0, 0.5, 0, false, false);
        if (i < fCount - 1) {
          const mx = fx + accentSpan / ((fCount - 1) * 2);
          bag.box(group, 0.15, 0.16, 0.02, bag.fabricMat(flagCols[i % flagCols.length], 0.95), mx, fy - 0.11, bz + 0.03, 0, 0, Math.PI / 4, false, false);
        }
      }
      // 左侧：复古实木圆挂钟
      const clkX = accentLeftMin + 0.45;
      bag.cyl(group, 0.20, 0.20, 0.04, 16, slatDkM, clkX, ly + 0.16, bz + 0.02, Math.PI / 2, 0, 0);
      bag.cyl(group, 0.16, 0.16, 0.046, 16, whiteM, clkX, ly + 0.16, bz + 0.024, Math.PI / 2, 0, 0, false, true);
      bag.box(group, 0.02, 0.10, 0.05, frameM, clkX, ly + 0.20, bz + 0.028, 0, 0, 0.15, false, false);
      bag.box(group, 0.08, 0.02, 0.05, frameM, clkX + 0.035, ly + 0.16, bz + 0.028, 0, 0, -0.20, false, false);
      // 中段：原木悬浮画架搁板 + 双幅水彩插画
      const ledgeX = accentCenter - 0.15;
      bag.box(group, 1.56, 0.042, 0.15, slatM, ledgeX, ly, bz + 0.04, 0, 0, 0, false, true);
      for (const [ox, aw, ah, cTop, cBot] of [[-0.40, 0.46, 0.38, 0x8eb8c8, 0xe8c47a], [0.28, 0.52, 0.42, 0xd8a682, 0x6c9c72]]) {
        const ax = ledgeX + ox;
        bag.box(group, aw + 0.05, ah + 0.05, 0.035, slatDkM, ax, ly + ah * 0.5 + 0.04, bz + 0.02, -0.06, 0, 0);
        bag.box(group, aw, ah, 0.04, whiteM, ax, ly + ah * 0.5 + 0.04, bz + 0.024, -0.06, 0, 0, false, true);
        bag.box(group, aw - 0.08, ah * 0.46, 0.044, bag.mat(cTop), ax, ly + ah * 0.65 + 0.04, bz + 0.028, -0.06, 0, 0, false, true);
        bag.box(group, aw - 0.08, ah * 0.32, 0.044, bag.mat(cBot), ax, ly + ah * 0.28 + 0.04, bz + 0.028, -0.06, 0, 0, false, true);
      }
      // 书桌正上方：软木回忆照片墙（严守 accentRightMax 边界绝不碰门框！）
      const corkX = accentRightMax - 0.52;
      bag.box(group, 0.88, 0.62, 0.035, slatM, corkX, ly + 0.12, bz + 0.02);
      bag.box(group, 0.78, 0.52, 0.04, bag.mat(0xc89a68), corkX, ly + 0.12, bz + 0.024, 0, 0, 0, false, true);
      for (const [px, py, col, rz] of [[-0.22, 0.10, 0x82b4cc, 0.08], [0.02, 0.12, 0xe6a888, -0.06], [0.22, 0.08, 0x82b28a, 0.05], [-0.14, -0.12, 0xf2d282, -0.08], [0.14, -0.10, 0xd89cb4, 0.10]]) {
        bag.box(group, 0.17, 0.20, 0.044, whiteM, corkX + px, ly + 0.12 + py, bz + 0.028, 0, 0, rz, false, false);
        bag.box(group, 0.12, 0.12, 0.048, bag.mat(col), corkX + px, ly + 0.14 + py, bz + 0.030, 0, 0, rz, false, false);
      }
    } else if (cabinWallAccent === 'magic_wall') {
      // 《乌奇魔法学院》星光魔法墙：空中悬浮魔法蜡烛 + 刺绣星象挂毯
      const tapY = Math.min(H - 0.96, 2.12);
      const tapX = accentCenter + 0.15;
      bag.cyl(group, 0.022, 0.022, 1.24, 8, brassM, tapX, tapY + 0.50, bz + 0.04, 0, 0, Math.PI / 2);
      bag.box(group, 1.04, 0.94, 0.03, bag.fabricMat(0x2d244c, 0.94), tapX, tapY, bz + 0.02, 0, 0, 0, false, true);
      bag.box(group, 0.92, 0.82, 0.034, bag.mat(0x3a2f62), tapX, tapY, bz + 0.022, 0, 0, 0, false, true);
      bag.cyl(group, 0.18, 0.18, 0.04, 16, coveLedM, tapX, tapY + 0.09, bz + 0.026, Math.PI / 2, 0, 0, false, false);
      bag.cyl(group, 0.135, 0.135, 0.046, 16, bag.mat(0x3a2f62), tapX + 0.07, tapY + 0.13, bz + 0.028, Math.PI / 2, 0, 0, false, false);
      for (const [sx, sy] of [[-0.22, 0.24], [0.26, -0.20], [-0.26, -0.22], [0.02, -0.26], [0.30, 0.22]]) {
        bag.box(group, 0.05, 0.05, 0.046, coveLedM, tapX + sx, tapY + sy, bz + 0.028, 0, 0, Math.PI / 4, false, false);
      }
      const floatCandles = [
        [accentLeftMin + 0.35, H - 0.48, bz + 0.30, 0.20],
        [accentCenter - 0.65,  H - 0.36, bz + 0.42, 0.18],
        [accentCenter + 0.85,  H - 0.42, bz + 0.36, 0.22],
        [-W * 0.5 + 0.34, H - 0.46, -D * 0.14, 0.19],
        [-W * 0.5 + 0.38, H - 0.58,  D * 0.16, 0.20],
        [-W * 0.5 + 0.34, H - 0.42,  D * 0.34, 0.17],
      ];
      for (const [cx, cy, cz, ch] of floatCandles) {
        bag.cyl(group, 0.026, 0.030, ch, 8, whiteM, cx, cy, cz, 0, 0, 0, false, false);
        bag.box(group, 0.040, 0.068, 0.040, coveLedM, cx, cy + ch * 0.5 + 0.042, cz, 0, 0.4, 0, false, false);
      }
      addWarmGlowHalo(group, bag, 1.55, 1.65, tapX, tapY + 0.08, bz + 0.04, { opacity: 0.35, color: 0xffd27a });
    } else if (cabinWallAccent === 'starry_fairy' || cabinWallAccent === 'otaku_fairy') {
      const fCount = 7;
      for (let i = 0; i < fCount; i++) {
        const t = i / (fCount - 1);
        const fx = accentLeftMin + t * accentSpan;
        const fy = H - 0.30 - Math.sin(t * Math.PI) * 0.22;
        bag.box(group, 0.058, 0.058, 0.058, coveLedM, fx, fy, bz + 0.04, 0, 0.45, 0, false, false);
      }
      const moonY = Math.min(H - 0.86, 2.22);
      bag.cyl(group, 0.22, 0.22, 0.036, 16, coveLedM, accentCenter, moonY, bz + 0.02, Math.PI / 2, 0, 0, false, false);
      bag.cyl(group, 0.17, 0.17, 0.044, 16, bag.mat(cabinWallAccent === 'starry_fairy' ? 0x3b445e : 0x9c82b8), accentCenter + 0.09, moonY + 0.04, bz + 0.025, Math.PI / 2, 0, 0, false, false);
      addWarmGlowHalo(group, bag, 1.55, 1.65, accentCenter, moonY, bz + 0.04, { opacity: 0.35, color: 0xffd27a });
    } else if (cabinWallAccent === 'french_gallery') {
      const gy = Math.min(H - 0.88, 2.18);
      const frames = [
        [accentLeftMin + 0.52, 0.50, 0.60, 0xd8a8b4, 0x8ea88c],
        [accentCenter,         0.60, 0.52, 0x9ec0d8, 0xe8cfa2],
        [accentRightMax - 0.52,0.48, 0.58, 0xe6c298, 0x7a9a84],
      ];
      for (const [fx, fw, fh, c1, c2] of frames) {
        bag.box(group, fw + 0.07, fh + 0.07, 0.04, brassM, fx, gy, bz + 0.02);
        bag.box(group, fw, fh, 0.046, whiteM, fx, gy, bz + 0.024, 0, 0, 0, false, true);
        bag.box(group, fw - 0.09, fh * 0.44, 0.05, bag.mat(c1), fx, gy + fh * 0.18, bz + 0.028, 0, 0, 0, false, true);
        bag.box(group, fw - 0.09, fh * 0.36, 0.05, bag.mat(c2), fx, gy - fh * 0.20, bz + 0.028, 0, 0, 0, false, true);
        bag.box(group, 0.22, 0.026, 0.08, brassM, fx, gy + fh * 0.5 + 0.09, bz + 0.06);
      }
    } else if (cabinWallAccent === 'kyoto_scroll') {
      const sy = Math.min(H - 0.88, 2.14);
      bag.box(group, W - 0.4, 0.08, 0.09, slatDkM, 0, H - 0.48, bz + 0.02, 0, 0, 0, false, true);
      const scX = accentCenter - 0.20;
      bag.box(group, 0.64, 0.96, 0.028, bag.mat(0xd8ccb4), scX, sy, bz + 0.016, 0, 0, 0, false, true);
      bag.box(group, 0.50, 0.72, 0.032, bag.mat(0xf2ece0), scX, sy, bz + 0.020, 0, 0, 0, false, true);
      bag.box(group, 0.38, 0.20, 0.036, bag.mat(0x64746e), scX, sy - 0.14, bz + 0.024, 0, 0, 0, false, true);
      bag.box(group, 0.26, 0.16, 0.036, bag.mat(0x88988e), scX - 0.06, sy - 0.04, bz + 0.024, 0, 0, 0, false, true);
      bag.box(group, 0.075, 0.075, 0.038, bag.mat(0xc85248), scX + 0.16, sy + 0.22, bz + 0.026, 0, 0, 0, false, false);
      bag.cyl(group, 0.022, 0.022, 0.72, 8, slatDkM, scX, sy + 0.49, bz + 0.03, 0, 0, Math.PI / 2);
      bag.cyl(group, 0.026, 0.026, 0.72, 8, slatDkM, scX, sy - 0.49, bz + 0.03, 0, 0, Math.PI / 2);
      const shX = accentRightMax - 0.42;
      bag.box(group, 0.22, 0.32, 0.11, coveLedM, shX, sy + 0.08, bz + 0.06, 0, 0, 0, false, false);
      bag.box(group, 0.25, 0.028, 0.13, slatDkM, shX, sy + 0.25, bz + 0.06);
      bag.box(group, 0.25, 0.028, 0.13, slatDkM, shX, sy - 0.09, bz + 0.06);
    } else if (cabinWallAccent === 'botanical_vine') {
      const by = Math.min(H - 0.80, 2.24);
      const bvW = Math.min(2.35, accentSpan - 0.35);
      bag.box(group, bvW, 0.048, 0.17, slatM, accentCenter, by, bz + 0.05, 0, 0, 0, false, true);
      const vGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.105, 1));
      const vMat1 = bag.mat(0x4e9654, { roughness: 0.88 });
      const vMat2 = bag.mat(0x6ab060, { roughness: 0.88 });
      for (const [ox, col] of [[-0.86, 0xc87452], [-0.24, 0xe8e0d0], [0.36, 0x88a894], [0.88, 0xc87452]]) {
        const px = accentCenter + ox;
        bag.cyl(group, 0.075, 0.062, 0.12, 8, bag.mat(col), px, by + 0.085, bz + 0.05);
        for (const [dx, dy, sc] of [[0, 0.17, 1.0], [0.06, 0.0, 0.72], [0.09, -0.17, 0.56]]) {
          const vm = new THREE.Mesh(vGeo, dy < 0 ? vMat2 : vMat1);
          vm.position.set(px + dx, by + dy, bz + 0.10);
          vm.scale.setScalar(sc);
          vm.receiveShadow = false;
          group.add(vm);
        }
      }
      for (let i = 0; i < 6; i++) {
        bag.box(group, 0.046, 0.046, 0.046, coveLedM, accentCenter - 0.95 + i * 0.38, by - 0.05, bz + 0.11, 0, 0.5, 0, false, false);
      }
    } else if (cabinWallAccent === 'esports_slat_wall') {
      // 男生电竞黑武士墙面：哑光黑钢洞洞板（挂手柄/耳机/模型小搁板）+ 冰蓝线性霓虹氛围灯条
      const py = Math.min(H - 0.86, 2.18);
      const gx = accentCenter + 0.12;
      const neonCyan = bag.mat(0x7ae2ff, { emissive: 0x3ec4f0, emissiveIntensity: 1.05, noPixelShade: true });
      const neonAmber = bag.mat(0xffbe62, { emissive: 0xf49830, emissiveIntensity: 0.90, noPixelShade: true });
      bag.box(group, 1.80, 0.72, 0.04, frameM, gx, py, bz + 0.02);
      bag.box(group, 1.72, 0.024, 0.032, neonCyan, gx, py + 0.40, bz + 0.04, 0, 0, 0, false, false);
      bag.box(group, 0.90, 0.022, 0.032, neonAmber, accentLeftMin + 0.56, py + 0.24, bz + 0.04, 0, 0, 0, false, false);
      // 洞洞板搁架 + 游戏手柄模型 + 装饰画框
      bag.box(group, 0.42, 0.038, 0.13, slatDkM, gx - 0.44, py - 0.08, bz + 0.08);
      bag.box(group, 0.44, 0.038, 0.13, slatDkM, gx + 0.38, py + 0.08, bz + 0.08);
      bag.box(group, 0.18, 0.09, 0.05, whiteM, gx - 0.44, py + 0.00, bz + 0.09);
      bag.box(group, 0.12, 0.18, 0.08, bag.mat(0x2f78b8), gx + 0.38, py + 0.20, bz + 0.09);
      addWarmGlowHalo(group, bag, 1.95, 1.15, gx, py + 0.12, bz + 0.05, { opacity: 0.30, color: 0x52c8f4 });
    } else if (cabinWallAccent === 'sport_shelf_wall') {
      // 运动房右上方书桌浮板装饰（完全避让左侧 1.78m 滑板球鞋架，零遮挡穿模！）
      const gy = Math.min(H - 0.88, 2.16);
      const rx = accentCenter + 0.36;
      bag.box(group, 1.48, 0.048, 0.18, slatDkM, rx, gy - 0.18, bz + 0.07);
      bag.box(group, 0.28, 0.18, 0.12, frameM, rx - 0.42, gy - 0.06, bz + 0.08);
      bag.box(group, 0.24, 0.12, 0.13, brassM, rx - 0.42, gy - 0.06, bz + 0.085);
      bag.box(group, 0.32, 0.32, 0.03, bag.mat(0xe0743c), rx + 0.02, gy + 0.02, bz + 0.05, -0.08, 0, 0);
      bag.box(group, 0.28, 0.28, 0.03, bag.mat(0x3a6e98), rx + 0.40, gy, bz + 0.05, -0.08, 0, 0);
    } else if (cabinWallAccent === 'walnut_minimal_wall') {
      // 胡桃木质感 / 包豪斯极简墙面：大幅几何艺术挂画 + 胡桃木长浮板（复古蓝牙音箱+胶片相机+精装画册）
      const gy = Math.min(H - 0.88, 2.16);
      const lx = accentLeftMin + 0.62;
      const rx = accentCenter + 0.28;
      // 左侧包豪斯几何画框
      bag.box(group, 0.72, 0.82, 0.04, frameM, lx, gy, bz + 0.02);
      bag.box(group, 0.64, 0.74, 0.045, whiteM, lx, gy, bz + 0.024, 0, 0, 0, false, true);
      bag.cyl(group, 0.16, 0.16, 0.048, 16, bag.mat(0xc86442), lx - 0.06, gy + 0.10, bz + 0.028, Math.PI / 2, 0, 0, false, false);
      bag.box(group, 0.36, 0.20, 0.048, bag.mat(0x2d4862), lx + 0.08, gy - 0.16, bz + 0.028, 0, 0, 0, false, false);
      // 右侧胡桃木浮板 + 复古音箱 + 黑胶封套 + 绿植
      bag.box(group, 1.48, 0.048, 0.18, slatDkM, rx, gy - 0.18, bz + 0.07);
      bag.box(group, 0.28, 0.18, 0.12, frameM, rx - 0.42, gy - 0.06, bz + 0.08);
      bag.box(group, 0.24, 0.12, 0.13, brassM, rx - 0.42, gy - 0.06, bz + 0.085);
      bag.box(group, 0.32, 0.32, 0.03, bag.mat(0xd8a254), rx + 0.02, gy + 0.02, bz + 0.05, -0.08, 0, 0);
      bag.box(group, 0.28, 0.28, 0.03, bag.mat(0x4a6a7c), rx + 0.40, gy, bz + 0.05, -0.08, 0, 0);
    } else if (cabinWallAccent === 'hangar_blueprint_wall') {
      // 北航硬核航模工坊墙面：大幅航空翼型技术蓝图框 + 拉丝铝洞洞板 + 悬挂航模机翼展架
      const ay = Math.min(H - 0.88, 2.18);
      const bx = accentCenter - 0.18;
      bag.box(group, 1.44, 0.72, 0.04, frameM, bx, ay, bz + 0.02);
      bag.box(group, 1.34, 0.62, 0.046, bag.mat(0x1f4770), bx, ay, bz + 0.024, 0, 0, 0, false, true);
      bag.box(group, 1.04, 0.024, 0.05, whiteM, bx, ay + 0.10, bz + 0.028, 0, 0, 0.14, false, false);
      bag.box(group, 1.04, 0.024, 0.05, whiteM, bx, ay - 0.08, bz + 0.028, 0, 0, -0.10, false, false);
      bag.cyl(group, 0.12, 0.12, 0.05, 14, bag.mat(0x6ec6f0), bx, ay, bz + 0.028, Math.PI / 2, 0, 0, false, false);
      // 右侧拉丝铝工程挂架
      const tx = accentRightMax - 0.46;
      bag.box(group, 0.72, 0.62, 0.035, bag.mat(0x7c8a98), tx, ay, bz + 0.02);
      bag.box(group, 0.56, 0.04, 0.12, frameM, tx, ay - 0.12, bz + 0.07);
      bag.box(group, 0.42, 0.03, 0.10, bag.mat(0xe05248), tx, ay + 0.14, bz + 0.07, 0, 0, 0.08);
    } else if (cabinWallAccent === 'geek_pegboard') {
      const py = Math.min(H - 0.86, 2.20);
      const gx = accentCenter + 0.15;
      bag.box(group, 1.65, 0.70, 0.04, frameM, gx, py, bz + 0.02);
      bag.box(group, 1.54, 0.024, 0.03, bag.mat(0x7be0ff, { emissive: 0x44b8f0, emissiveIntensity: 0.90, noPixelShade: true }), gx, py + 0.39, bz + 0.04, 0, 0, 0, false, false);
      bag.box(group, 0.34, 0.04, 0.13, slatM, gx - 0.38, py - 0.09, bz + 0.08);
      bag.box(group, 0.38, 0.04, 0.13, slatM, gx + 0.36, py + 0.08, bz + 0.08);
      bag.cyl(group, 0.065, 0.065, 0.04, 10, brassM, gx + 0.36, py + 0.18, bz + 0.08, Math.PI / 2, 0, 0);
    } else if (cabinWallAccent === 'aero_chart') {
      const ay = Math.min(H - 0.88, 2.18);
      bag.box(group, 1.32, 0.68, 0.04, frameM, accentCenter, ay, bz + 0.02);
      bag.box(group, 1.22, 0.58, 0.046, bag.mat(0x284e74), accentCenter, ay, bz + 0.024, 0, 0, 0, false, true);
      bag.box(group, 0.90, 0.02, 0.05, whiteM, accentCenter, ay + 0.09, bz + 0.028, 0, 0, 0.16, false, false);
      bag.box(group, 0.90, 0.02, 0.05, whiteM, accentCenter, ay - 0.07, bz + 0.028, 0, 0, -0.14, false, false);
      bag.cyl(group, 0.11, 0.11, 0.05, 14, bag.mat(0x6ec6f0), accentCenter, ay, bz + 0.028, Math.PI / 2, 0, 0, false, false);
    }
  }

  // 左侧采光窗午后斜阳落地光斑（0 动态光源、1 DrawCall 合批，随白昼/黄昏/月夜自动变色！）
  if (sh.windowStyle !== 'solid' && leftWins.length === 0) {
    const beamBays = D <= 8.5 ? 2 : 3;
    const beamSpan = Math.min(2.45, (D - 1.1) / beamBays);
    const beamDepth = Math.min(3.15, W * 0.36);
    for (let i = 0; i < beamBays; i++) {
      const bz = -D * 0.5 + ((i + 0.5) / beamBays) * D;
      addWindowSunbeam(group, bag, beamSpan * 0.88, beamDepth, -W * 0.5 + beamDepth * 0.5 + 0.18, 0.118, bz + 0.12, Math.PI / 2, isCabin ? 0.30 : 0.26);
    }
  }

  // 自定义双墙面局部饰面（木格栅 / 撞色漆 / 文化红砖 / 壁挂黑板 / 装饰画框 / 壁挂书架）
  addWallPanels(group, bag, sh.wallPanels, { W, D, H, slatM, slatDkM, frameM, whiteM });
  } else {
    // =========================================================================
    // 纯室外地块模式（无墙无顶：可自由搭建校园林荫街道、市集、绿园草坪广场）
    // =========================================================================
    const curbStoneM = bag.mat(0xd8d1c2, { roughness: 0.86 });
    const curbEdgeM = bag.mat(0xb8b0a0, { roughness: 0.88 });
    const streetPostM = bag.mat(0x36424e, { roughness: 0.62, metalness: 0.22 });
    const streetGlobeM = bag.mat(0xfff2c6, { emissive: 0xffd272, emissiveIntensity: 0.92 });
    const effFloor = sh.floorStyle || defShell.floorStyle;

    // 北侧与西侧低矮花岗岩路缘石（勾勒地块格子边界、零视线遮挡）
    bag.box(group, W + 0.36, 0.14, 0.20, curbStoneM, 0, 0.13, -D / 2 - 0.10);
    bag.box(group, 0.20, 0.14, D + 0.36, curbStoneM, -W / 2 - 0.10, 0.13, 0);

    if (effFloor === 'street_asphalt') {
      // 北侧 1.9m 暖砂岩校园林荫人行道（可自由摆放灯牌、咖啡摊、橱窗与鲜花花瓶）
      const swD = Math.min(2.1, Math.max(1.65, D * 0.19));
      const swZ = -D / 2 + swD * 0.5;
      const walkM = bag.mat(0xded6c6, { roughness: 0.88 });
      bag.box(group, W - 0.04, 0.036, swD, walkM, 0, 0.116, swZ, 0, 0, 0, false, true);
      bag.box(group, W - 0.02, 0.055, 0.14, curbEdgeM, 0, 0.125, -D / 2 + swD + 0.05, 0, 0, 0, false, true);

      // 路面白色斑马线（贯通人行道与南侧庭院花圃）+ 东西向暖白/琥珀虚线车道中心线
      const paintM = bag.mat(0xf2eee4, { roughness: 0.90 });
      const laneYellowM = bag.mat(0xe6be5c, { roughness: 0.88 });
      const roadZ0 = -D / 2 + swD + 0.35;
      const roadZ1 = D / 2 - 0.35;
      const roadMidZ = (roadZ0 + roadZ1) * 0.5;
      // 中央斑马线（x = 0，5 道白漆）
      const zebraCount = 5;
      for (let i = 0; i < zebraCount; i++) {
        const zz = roadZ0 + 0.45 + (i / Math.max(1, zebraCount - 1)) * Math.max(1.2, roadZ1 - roadZ0 - 0.9);
        bag.box(group, 1.85, 0.014, 0.28, paintM, 0, 0.114, zz, 0, 0, 0, false, true);
      }
      // 东西双侧道路虚线（避让中央斑马线）
      for (let lx = -W * 0.5 + 0.9; lx <= W * 0.5 - 0.9; lx += 1.65) {
        if (Math.abs(lx) < 1.55) continue;
        bag.box(group, 0.95, 0.014, 0.14, laneYellowM, lx, 0.114, roadMidZ, 0, 0, 0, false, true);
      }

      // 北侧人行道双盏经典学院路铸铁圆球路灯（高 2.75m）
      for (const lx of [-W * 0.34, W * 0.34]) {
        const lz = -D / 2 + 0.32;
        bag.cyl(group, 0.14, 0.17, 0.32, 8, streetPostM, lx, 0.26, lz);
        bag.cyl(group, 0.055, 0.075, 2.35, 8, streetPostM, lx, 1.52, lz);
        bag.cyl(group, 0.12, 0.08, 0.08, 8, brassM, lx, 2.70, lz);
        const globe = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.19, 1)), streetGlobeM);
        globe.position.set(lx, 2.90, lz);
        group.add(globe);
        colliders.push({ x: lx, z: lz, hw: 0.20, hd: 0.20 });
      }
    } else {
      // 其他纯室外地面（绿园草坪 / 石板广场）：双盏校园低矮花园立灯
      for (const lx of [-W * 0.38, W * 0.38]) {
        const lz = -D / 2 + 0.34;
        bag.cyl(group, 0.11, 0.14, 0.24, 8, streetPostM, lx, 0.22, lz);
        bag.cyl(group, 0.045, 0.06, 2.05, 8, streetPostM, lx, 1.32, lz);
        const globe = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.16, 1)), streetGlobeM);
        globe.position.set(lx, 2.46, lz);
        group.add(globe);
        colliders.push({ x: lx, z: lz, hw: 0.18, hd: 0.18 });
      }
    }
  }

  // 兼容旧模板默认装饰（仅当未自定义 zones 时保留老模板标志性地贴）
  const hasCustomZones = Array.isArray(roomLayout?.zones) && roomLayout.zones.length > 0;
  if (!hasCustomZones) {
    if (tpl.id === 'aero_lab' && !roomLayout?.shell) {
      const pad = new THREE.Mesh(bag.trackGeo(new THREE.RingGeometry(1.1, 1.32, 24)), bag.mat(0x2b7cb8, { side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(2.4, 0.125, 2.6);
      group.add(pad);
    } else if (tpl.id === 'haitang_salon' && !roomLayout?.shell) {
      const defRugTex = makeFabricTex(bag, 0xe6d4bc, { border: true, seed: 91 });
      const defRugM = defRugTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: defRugTex, roughness: 0.94, metalness: 0 }))
        : bag.mat(0xe6d4bc, { roughness: 0.96 });
      bag.box(group, 4.8, 0.032, 3.6, defRugM, -1.8, 0.126, 1.2, 0, 0, 0, false, true);
    }
  }

  // 左侧窗外庭院景观（仅公共大厅带宽阔校园花境与乔木；个人小屋已升级为外凸大飘窗，零闲置外部阳台！）
  if (!isCabin) {
    const gx = -W / 2 - 1.65;
    const treeX = -W / 2 - 2.48;
    if (sh.gardenStyle === 'flowers') {
      const fbLen = Math.max(2.6, D * 0.34);
      const fb1 = addCampusFlowerBed(group, bag, gx, -D * 0.24, 1.5, fbLen, 71);
      fb1.position.y = 0.09;
      const fb2 = addCampusFlowerBed(group, bag, gx,  D * 0.24, 1.5, fbLen, 83);
      fb2.position.y = 0.09;
      addCozyTree(group, bag, treeShared, 'ginkgo', treeX, 0.10, 0.0, 0.44, 1.5, 441);
    } else if (sh.gardenStyle === 'zen_bamboo') {
      const bamM = bag.mat(0x5c8f58, { roughness: 0.86 });
      for (let i = 0; i < 9; i++) {
        const bz = -D * 0.38 + (i / 8) * (D * 0.76);
        const bx = gx + ((i % 3) - 1) * 0.28;
        const bh = 2.6 + (i % 3) * 0.65;
        bag.cyl(group, 0.055, 0.065, bh, 6, bamM, bx, 0.1 + bh * 0.5, bz);
      }
      addCozyTree(group, bag, treeShared, 'shrub', gx, 0.10, -D * 0.26, 0.54, 0.6, 451);
      addCozyTree(group, bag, treeShared, 'shrub', gx, 0.10,  D * 0.26, 0.54, 2.0, 452);
    } else if (sh.gardenStyle === 'minimal') {
      addCozyTree(group, bag, treeShared, 'shrub', gx, 0.10, -D * 0.24, 0.56, 0.8, 461);
      addCozyTree(group, bag, treeShared, 'shrub', gx, 0.10,  D * 0.24, 0.56, 2.2, 462);
    } else {
      const sp1 = tpl.id === 'aero_lab' ? 'cypress' : (tpl.id === 'haitang_salon' ? 'huai' : 'ginkgo');
      const sp2 = tpl.id === 'haitang_salon' ? 'shrub' : 'huai';
      const sc1 = sp1 === 'cypress' ? 0.52 : 0.46;
      const sc2 = sp2 === 'shrub' ? 0.56 : 0.44;
      addCozyTree(group, bag, treeShared, sp1, treeX, 0.10, -D * 0.27, sc1, 0.8, 411);
      addCozyTree(group, bag, treeShared, sp2, sp2 === 'shrub' ? gx : treeX, 0.10, D * 0.27, sc2, 2.1, 412);
      addCozyTree(group, bag, treeShared, 'shrub', gx, 0.10, 0.05, 0.52, 1.2, 413);
    }
  }

  // =========================================================================
  // 第 1 层 B：功能分区 / 带木纹与精细收口楼梯的抬高地台 / 织物地毯 / 室内花床
  // =========================================================================
  const cabinAdapted = isCabin ? adaptCabinTemplateToTier(tpl, tier.id) : null;
  const zones = Array.isArray(roomLayout?.zones) && roomLayout.zones.length > 0
    ? roomLayout.zones.slice(0, 8)
    : (!roomLayout?.zones
      ? ((cabinAdapted ? cabinAdapted.zones : (tpl.defaultZones || [])).slice(0, 8))
      : []);
  const platforms = [];
  for (const z of zones) {
    const zCol = resolveCampusColorInt(z.color, z.kind === 'rug' ? 0xe6d4bc : 0xc89b6e);
    if (z.kind === 'platform') {
      const ph = Math.max(0.16, Math.min(0.50, Number(z.h) || 0.30));
      const [pr, pg, pb] = hexToRgbTuple(zCol);
      const isWarmWood = (pr - pb) > 18;
      const pRepX = Math.max(1, Math.round(z.w / 2.2));
      const pRepY = Math.max(1, Math.round(z.d / 2.2));
      const pTex = isWarmWood
        ? makeWoodPlankTex(bag, zCol, { planks: 8, seed: 611 + Math.round((z.x + z.z) * 11), repeatX: pRepX, repeatY: pRepY })
        : makeWallTexture(bag, 'modern_gray', zCol, { repeatX: pRepX, repeatY: pRepY });
      const pTopM = pTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: pTex, roughness: 0.84, metalness: 0 }))
        : bag.mat(zCol, { roughness: 0.86 });
      const pSideHex = ((Math.max(20, pr - 34) << 16) | (Math.max(20, pg - 32) << 8) | Math.max(20, pb - 28));
      const pSideM = bag.mat(pSideHex, { roughness: 0.88 });
      const trimM = bag.mat(((Math.max(16, pr - 52) << 16) | (Math.max(16, pg - 48) << 8) | Math.max(16, pb - 42)), { roughness: 0.90 });

      bag.box(group, z.w - 0.06, Math.max(0.06, ph - 0.06), z.d - 0.06, pSideM, z.x, 0.11 + (ph - 0.06) * 0.5, z.z, 0, 0, 0, true, true);
      bag.box(group, z.w + 0.04, 0.065, z.d + 0.04, pTopM, z.x, 0.11 + ph - 0.032, z.z, 0, 0, 0, true, true);
      bag.box(group, z.w + 0.02, 0.05, z.d + 0.02, trimM, z.x, 0.11 + 0.025, z.z, 0, 0, 0, false, true);

      addContactAOStrip(group, bag, z.w + 0.12, 0.42, z.x, 0.113, z.z + z.d * 0.5 + 0.20, 0, 0.22);
      addContactAOStrip(group, bag, z.d + 0.12, 0.42, z.x + z.w * 0.5 + 0.20, 0.113, z.z, Math.PI / 2, 0.22);

      // 单步低地台（steps:'none' 或 <=0.18m）：保持完整利落矩形地台零缺角，并在悬浮挑檐下藏一道温柔暖光灯带！
      const stepSide = z.steps === 'none' ? 'none' : (z.steps || (ph <= 0.18 ? 'none' : 'south'));
      if (stepSide === 'none') {
        const platGlowM = bag.mat(0xfff0c4, { emissive: 0xffc864, emissiveIntensity: 0.78, noPixelShade: true });
        bag.box(group, z.w - 0.10, 0.018, 0.018, platGlowM, z.x, 0.11 + ph - 0.072, z.z + z.d * 0.5 - 0.025, 0, 0, 0, false, false);
        bag.box(group, 0.018, 0.018, z.d - 0.10, platGlowM, z.x + z.w * 0.5 - 0.025, 0.11 + ph - 0.072, z.z, 0, 0, 0, false, false);
      } else {
        // 较高复式地台：精细木工实体楼梯台阶（带两侧木帮板 stringers + 每级微挑踏步鼻沿 nosing！）
        const stepN = ph >= 0.30 ? 3 : 2;
        const stepSpan = Math.min(stepSide === 'east' || stepSide === 'west' ? z.d * 0.62 : z.w * 0.62, 2.2);
        const tread = 0.34;
        const totalRun = stepN * tread;
        for (let s = 0; s < stepN; s++) {
          const shCur = ph * ((stepN - s) / (stepN + 0.32));
          const off = (s + 0.5) * tread;
          if (stepSide === 'south') {
            bag.box(group, stepSpan, Math.max(0.04, shCur - 0.04), tread - 0.02, pSideM, z.x, 0.11 + (shCur - 0.04) * 0.5, z.z + z.d * 0.5 + off);
            bag.box(group, stepSpan + 0.04, 0.048, tread + 0.04, pTopM, z.x, 0.11 + shCur - 0.024, z.z + z.d * 0.5 + off + 0.01);
          } else if (stepSide === 'north') {
            bag.box(group, stepSpan, Math.max(0.04, shCur - 0.04), tread - 0.02, pSideM, z.x, 0.11 + (shCur - 0.04) * 0.5, z.z - z.d * 0.5 - off);
            bag.box(group, stepSpan + 0.04, 0.048, tread + 0.04, pTopM, z.x, 0.11 + shCur - 0.024, z.z - z.d * 0.5 - off - 0.01);
          } else if (stepSide === 'east') {
            bag.box(group, tread - 0.02, Math.max(0.04, shCur - 0.04), stepSpan, pSideM, z.x + z.w * 0.5 + off, 0.11 + (shCur - 0.04) * 0.5, z.z);
            bag.box(group, tread + 0.04, 0.048, stepSpan + 0.04, pTopM, z.x + z.w * 0.5 + off + 0.01, 0.11 + shCur - 0.024, z.z);
          } else if (stepSide === 'west') {
            bag.box(group, tread - 0.02, Math.max(0.04, shCur - 0.04), stepSpan, pSideM, z.x - z.w * 0.5 - off, 0.11 + (shCur - 0.04) * 0.5, z.z);
            bag.box(group, tread + 0.04, 0.048, stepSpan + 0.04, pTopM, z.x - z.w * 0.5 - off - 0.01, 0.11 + shCur - 0.024, z.z);
          }
        }
        if (stepSide === 'south' || stepSide === 'north') {
          const sgn = stepSide === 'south' ? 1 : -1;
          for (const sx of [-stepSpan * 0.5 - 0.05, stepSpan * 0.5 + 0.05]) {
            bag.box(group, 0.08, ph * 0.72, totalRun + 0.06, trimM, z.x + sx, 0.11 + ph * 0.36, z.z + sgn * (z.d * 0.5 + totalRun * 0.5));
          }
        } else if (stepSide === 'east' || stepSide === 'west') {
          const sgn = stepSide === 'east' ? 1 : -1;
          for (const sz of [-stepSpan * 0.5 - 0.05, stepSpan * 0.5 + 0.05]) {
            bag.box(group, totalRun + 0.06, ph * 0.72, 0.08, trimM, z.x + sgn * (z.w * 0.5 + totalRun * 0.5), 0.11 + ph * 0.36, z.z + sz);
          }
        }
      }
      platforms.push({ minX: z.x - z.w * 0.5, maxX: z.x + z.w * 0.5, minZ: z.z - z.d * 0.5, maxZ: z.z + z.d * 0.5, topY: 0.11 + ph });
    } else if (z.kind === 'indoor_garden') {
      const fb = addCampusFlowerBed(group, bag, z.x, z.z, z.w, z.d, 109 + Math.round((z.x + z.z) * 7));
      fb.position.y = 0.09;
      colliders.push({ x: z.x, z: z.z, hw: z.w * 0.5, hd: z.d * 0.5 });
    } else {
      const rTex = z.kind === 'deck'
        ? makeWoodPlankTex(bag, zCol, { planks: 8, seed: 717 })
        : makeFabricTex(bag, zCol, { border: true, seed: 719 + Math.round((z.x + z.z) * 5) });
      const rMat = rTex
        ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rTex, roughness: 0.94, metalness: 0 }))
        : bag.mat(zCol, { roughness: 0.95 });
      bag.box(group, z.w, 0.032, z.d, rMat, z.x, 0.126, z.z, 0, 0, 0, false, true);
    }
  }

  // 查询任意室内坐标 (x, z) 对应的地板顶面高程（角色、AI 分身、家具和积木均可自然站在复式地台上！）
  const getFloorY = (x, z) => {
    let y = 0.11;
    for (const p of platforms) {
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && p.topY > y) y = p.topY;
    }
    return y;
  };

  // =========================================================================
  // 第 1 层 C：精致木工/钢框自由室内隔断（落地玻璃隔断带拉手 / 格栅 / 护墙半墙 / 拱门）
  // =========================================================================
  const partitions = Array.isArray(roomLayout?.partitions) ? roomLayout.partitions.slice(0, 12) : [];
  for (const pt of partitions) {
    const pg = new THREE.Group();
    const baseP = getFloorY(pt.x, pt.z);
    pg.position.set(pt.x, baseP, pt.z);
    pg.rotation.y = pt.rot || 0;
    const len = Math.max(0.8, Math.min(8.6, Number(pt.len) || 3.0));
    const ph = Math.max(0.75, Math.min(3.2, Number(pt.h) || 2.45));
    const pHex = resolveCampusColorInt(pt.color, 0x7a5434);
    const pCol = bag.mat(pHex, { roughness: 0.80 });
    const [pr, pgc, pb] = hexToRgbTuple(pHex);
    const pLt = bag.mat(((Math.min(245, pr + 22) << 16) | (Math.min(245, pgc + 18) << 8) | Math.min(245, pb + 14)), { roughness: 0.84 });

    if (pt.kind === 'glass_wall') {
      bag.box(pg, len + 0.04, 0.24, 0.16, pCol, 0, 0.12, 0);
      bag.box(pg, len + 0.06, 0.14, 0.18, pCol, 0, ph - 0.07, 0);
      const segs = Math.max(2, Math.round(len / 1.25));
      for (let i = 0; i <= segs; i++) {
        const lx = -len * 0.5 + (i / segs) * len;
        const isEdge = i === 0 || i === segs;
        bag.box(pg, isEdge ? 0.13 : 0.09, ph, isEdge ? 0.16 : 0.13, pCol, lx, ph * 0.5, 0);
      }
      bag.box(pg, len - 0.12, 0.09, 0.12, pCol, 0, ph * 0.44, 0);
      bag.box(pg, len - 0.12, 0.07, 0.11, pCol, 0, ph * 0.80, 0);
      bag.box(pg, len - 0.14, ph - 0.34, 0.045, glassM, 0, ph * 0.5 + 0.04, 0, 0, 0, 0, false, false);
      if (len >= 2.0) {
        const hx = -len * 0.5 + (len / segs) * 0.86;
        bag.cyl(pg, 0.018, 0.018, 0.36, 6, brassM, hx, 1.05,  0.10);
        bag.cyl(pg, 0.018, 0.018, 0.36, 6, brassM, hx, 1.05, -0.10);
      }
    } else if (pt.kind === 'wood_slats') {
      bag.box(pg, len + 0.04, 0.12, 0.16, pCol, 0, 0.06, 0);
      bag.box(pg, len + 0.06, 0.12, 0.18, pCol, 0, ph - 0.06, 0);
      bag.box(pg, 0.12, ph, 0.15, pCol, -len * 0.5, ph * 0.5, 0);
      bag.box(pg, 0.12, ph, 0.15, pCol,  len * 0.5, ph * 0.5, 0);
      const count = Math.max(4, Math.floor(len / 0.24));
      for (let i = 1; i < count; i++) {
        const lx = -len * 0.5 + (i / count) * len;
        bag.box(pg, 0.075, ph - 0.22, 0.10, i % 2 === 0 ? pLt : pCol, lx, ph * 0.5, 0);
      }
    } else if (pt.kind === 'half_wall') {
      bag.box(pg, len, ph, 0.22, pCol, 0, ph * 0.5, 0);
      bag.box(pg, len + 0.04, 0.12, 0.26, frameM, 0, 0.06, 0);
      bag.box(pg, len + 0.12, 0.09, 0.34, whiteM, 0, ph + 0.03, 0);
      const panels = Math.max(2, Math.round(len / 1.1));
      const pw = (len - 0.24) / panels;
      for (let i = 0; i < panels; i++) {
        const px = -len * 0.5 + 0.12 + (i + 0.5) * pw;
        bag.box(pg, pw - 0.12, ph - 0.34, 0.25, pLt, px, ph * 0.5 + 0.04, 0, 0, 0, 0, false, true);
      }
    } else if (pt.kind === 'arch_frame') {
      for (const sx of [-len * 0.5 + 0.10, len * 0.5 - 0.10]) {
        bag.box(pg, 0.24, 0.16, 0.26, frameM, sx, 0.08, 0);
        bag.box(pg, 0.18, ph, 0.20, pCol, sx, ph * 0.5, 0);
      }
      bag.box(pg, len + 0.18, 0.20, 0.26, pCol, 0, ph - 0.10, 0);
      bag.box(pg, len + 0.24, 0.07, 0.30, pLt, 0, ph + 0.02, 0);
      bag.box(pg, 0.42, 0.09, 0.14, pLt, -len * 0.5 + 0.32, ph - 0.32, 0, 0, 0,  0.75);
      bag.box(pg, 0.42, 0.09, 0.14, pLt,  len * 0.5 - 0.32, ph - 0.32, 0, 0, 0, -0.75);
      bag.cyl(pg, 0.015, 0.015, 0.22, 6, frameM, 0, ph - 0.30, 0);
      const lSph = bag.trackGeo(new THREE.IcosahedronGeometry(0.10, 1));
      const lm = new THREE.Mesh(lSph, sconceGlow);
      lm.position.set(0, ph - 0.43, 0);
      pg.add(lm);
    }
    group.add(pg);

    // 精确旋转分段碰撞盒（支持任意朝向不误挡走道）
    if (pt.kind !== 'arch_frame') {
      const c = Math.cos(pt.rot || 0);
      const s = Math.sin(pt.rot || 0);
      const segs = Math.max(2, Math.ceil(len / 1.1));
      const segHalf = (len / segs) * 0.5;
      for (let i = 0; i < segs; i++) {
        const u = -len * 0.5 + (i + 0.5) * (len / segs);
        const wx = pt.x + u * c;
        const wz = pt.z - u * s;
        colliders.push({
          x: wx,
          z: wz,
          hw: Math.max(0.16, Math.abs(c) * segHalf + Math.abs(s) * 0.14),
          hd: Math.max(0.16, Math.abs(s) * segHalf + Math.abs(c) * 0.14),
        });
      }
    }
  }

  // =========================================================================
  // 第 2 层 + 第 3 层：高精家具 & AI 积木定制摆件（均挂进 decoGroup 支持点击编辑！）
  // =========================================================================
  const hasAnyCustom = (Array.isArray(roomLayout?.items) && roomLayout.items.length > 0)
    || (Array.isArray(roomLayout?.customProps) && roomLayout.customProps.length > 0)
    || (Array.isArray(roomLayout?.zones) && roomLayout.zones.length > 0)
    || (Array.isArray(roomLayout?.partitions) && roomLayout.partitions.length > 0);
  const items = hasAnyCustom
    ? (Array.isArray(roomLayout?.items) ? roomLayout.items : [])
    : (cabinAdapted ? cabinAdapted.items : tpl.defaultItems);
  const customProps = Array.isArray(roomLayout?.customProps) ? roomLayout.customProps.slice(0, 10) : [];

  const decoGroup = new THREE.Group();
  decoGroup.name = 'VC_RoomDecorations';
  const decoMeshes = new Map();

  for (const it of items) {
    const iy = it.type === 'string_lights' ? 0.11 : getFloorY(it.x || 0, it.z || 0);
    const meshGrp = buildDecorationMesh(it, effectiveClubInfo, bag, treeShared, { baseY: iy, roomW: W, roomD: D, isOpenAir });
    if (it.type === 'flower_vase' || it.type === 'flower_pot') {
      const fl = FLOWER_CATALOG.find((x) => x.id === it.flowerId) || FLOWER_CATALOG[0];
      const vessel = (it.type === 'flower_pot' || it.vessel === 'pot') ? 'pot' : 'vase';
      const vLabel = vessel === 'pot' ? '花盆' : '花瓶';
      const vIco = vessel === 'pot' ? '' : '';
      const vaseInteract = {
        kind: 'flower_vase',
        itemId: it.id,
        flowerId: fl.id,
        vessel,
        icon: fl.icon,
        short: `${fl.name.slice(0, 3)}${vLabel}`,
        title: `${vIco} ${fl.icon} ${fl.name}${vLabel}（点击换花/换器皿）`,
        accent: fl.color,
      };
      meshGrp.userData.vcInteract = vaseInteract;
      interactables.push({
        id: it.id,
        kind: 'flower_vase',
        itemId: it.id,
        flowerId: fl.id,
        vessel,
        title: vaseInteract.title,
        icon: vaseInteract.icon,
        short: vaseInteract.short,
        x: it.x || 0,
        y: iy,
        z: it.z || 0,
        radius: 1.9,
        mesh: meshGrp,
      });
    } else {
      const effInteract = resolveEffectiveInteract(it, roomKind);
      const seatSpots = buildWorldSeatSpots(it, iy);
      if (effInteract) {
        const bound = {
          ...effInteract,
          itemId: it.id,
          decoType: it.type,
          ...(seatSpots.length ? { seats: seatSpots, seatType: it.type } : {}),
        };
        meshGrp.userData.vcInteract = bound;
        const badgeY = (it.type === 'bookshelf' || it.type === 'bulletin_board' || it.type === 'display_case') ? 2.42 : 1.78;
        addInteractBadgeSprite(meshGrp, bag, effInteract, badgeY);
        interactables.push({
          id: it.id,
          ...bound,
          x: it.x || 0,
          y: iy,
          z: it.z || 0,
          rot: it.rot || 0,
          radius: 2.35,
          mesh: meshGrp,
        });
      } else if (['cozy_bed', 'starry_canopy_bed'].includes(it.type)) {
        const bedInteract = {
          kind: 'prop_fun',
          itemId: it.id,
          propType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          seats: seatSpots,
          icon: '',
          short: '躺下/坐床边',
          title: '点击躺下小憩或坐床边',
        };
        meshGrp.userData.vcInteract = bedInteract;
        interactables.push({
          id: it.id,
          ...bedInteract,
          y: iy,
          radius: 2.45,
          mesh: meshGrp,
        });
      } else if (seatSpots.length) {
        const isPiano = it.type === 'piano_upright' || it.type === 'golden_piano';
        const isDesk = ['personal_desk', 'wide_study_desk', 'gaming_esports_desk', 'walnut_executive_desk', 'l_corner_workstation', 'geek_rig', 'magic_study_desk', 'code_station'].includes(it.type);
        const seatInteract = {
          kind: 'seat_spot',
          itemId: it.id,
          seatType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          seats: seatSpots,
          icon: '',
          short: isPiano ? '弹钢琴' : (isDesk ? '坐下学习/开黑' : '坐下'),
          title: isPiano ? '点击坐下弹钢琴' : (isDesk ? '点击就坐书桌（可切换专注/游戏/小歇）' : '点击坐在这里'),
        };
        meshGrp.userData.vcInteract = seatInteract;
        interactables.push({
          id: it.id,
          ...seatInteract,
          y: iy,
          radius: 2.35,
          mesh: meshGrp,
        });
      } else if (it.type === 'stage_deck' || it.type === 'guitar_amp') {
        const stageInteract = {
          kind: 'stage_spot',
          itemId: it.id,
          stageType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          icon: '',
          short: '弹唱表演',
          title: '上台弹唱 / 律动表演',
        };
        meshGrp.userData.vcInteract = stageInteract;
        interactables.push({
          id: it.id,
          ...stageInteract,
          y: iy,
          radius: 2.3,
          mesh: meshGrp,
        });
      } else if ([
        'vinyl_player', 'vinyl_hifi_wall', 'giant_mecha_showcase', 'cool_designer_toy',
        'road_bike_rack', 'skateboard_sport_rack', 'tech_gadget_wall',
        'easel', 'telescope', 'cat_bed', 'cat_tree', 'plushie_basket',
        'hearth_fireplace', 'lantern_floor_cluster', 'mini_kitchen_bar', 'water_bar',
        'bookshelf', 'figure_showcase', 'otaku_wall_shelf', 'wood_arch_shelf', 'potion_apothecary',
        'server_rack', 'blackboard', 'podium', 'aero_workbench', 'model_plane', 'display_case',
        'coffee_table', 'study_lamp', 'street_lamp', 'star_projector', 'tomato_clock_stand',
      ].includes(it.type)) {
        const propShortMap = {
          vinyl_player: '放黑胶', vinyl_hifi_wall: '听黑胶HiFi',
          giant_mecha_showcase: '赏手办/打卡', figure_showcase: '赏手办/开灯',
          cool_designer_toy: '潮玩合影', road_bike_rack: '整备夜骑',
          skateboard_sport_rack: '滑板/撸铁', tech_gadget_wall: '玩外设/VR',
          cat_bed: '蹲下撸猫', cat_tree: '逗猫玩', plushie_basket: '抱抱玩偶',
          coffee_table: '泡茶/翻书', study_lamp: '开关暖灯', lantern_floor_cluster: '开关纸灯',
          hearth_fireplace: '围炉取暖', easel: '提笔画画', telescope: '观星许愿',
          mini_kitchen_bar: '做手冲咖啡', water_bar: '倒杯热茶',
          bookshelf: '翻阅藏书', wood_arch_shelf: '赏摆件', potion_apothecary: '调配魔药',
          otaku_wall_shelf: '看漫画', server_rack: '巡检算力', star_projector: '星空开关',
        };
        const propInteract = {
          kind: 'prop_fun',
          itemId: it.id,
          propType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          icon: '',
          short: propShortMap[it.type] || '互动',
          title: `点击「${propShortMap[it.type] || '互动'}」`,
        };
        meshGrp.userData.vcInteract = propInteract;
        interactables.push({
          id: it.id,
          ...propInteract,
          y: iy,
          radius: 2.25,
          mesh: meshGrp,
        });
      }
    }
    decoGroup.add(meshGrp);
    decoMeshes.set(it.id, meshGrp);
    const col = meshGrp.userData.vcCol;
    if (col && col.hw > 0.05 && col.hd > 0.05) {
      const rot = Math.abs(Math.sin(it.rot || 0)) > 0.5;
      colliders.push({ x: it.x, z: it.z, hw: rot ? col.hd : col.hw, hd: rot ? col.hw : col.hd });
    }
  }

  for (const cp of customProps) {
    const cy = getFloorY(cp.x || 0, cp.z || 0);
    const meshGrp = buildCustomPropMesh(cp, bag, cy);
    const effInteract = resolveEffectiveInteract(cp, roomKind);
    if (effInteract) {
      meshGrp.userData.vcInteract = effInteract;
      addInteractBadgeSprite(meshGrp, bag, effInteract, 2.05);
      interactables.push({
        id: cp.id,
        kind: effInteract.kind,
        title: effInteract.title,
        icon: effInteract.icon,
        short: effInteract.short,
        x: cp.x || 0,
        y: cy,
        z: cp.z || 0,
        radius: 2.35,
        mesh: meshGrp,
      });
    }
    decoGroup.add(meshGrp);
    decoMeshes.set(cp.id, meshGrp);
    const col = meshGrp.userData.vcCol;
    if (col && col.hw > 0.05 && col.hd > 0.05) {
      const rot = Math.abs(Math.sin(cp.rot || 0)) > 0.5;
      colliders.push({ x: cp.x, z: cp.z, hw: rot ? col.hd : col.hw, hd: rot ? col.hw : col.hd });
    }
  }
  group.add(decoGroup);

  // 北墙实木嵌入式入户门（带暖光走廊壁龛、左合页内开动画门扇、欢迎门垫与齐整拖鞋；纯室外则用街边木拱门）
  const portalRes = addRoomPortalDoor(group, bag, W, D, roomKind, roomCount, {
    isOpenAir,
    wallT,
    doorX: entryDoorX,
    doorW: entryDoorW,
    doorH: entryDoorH,
    doorTheme: tpl.doorTheme || 'warm',
  });
  const portalTarget = portalRes?.interactTarget || null;
  const entryDoor = portalRes?.entryDoor || null;
  if (portalTarget) interactables.push(portalTarget);

  // =========================================================================
  // 公共大厅专属：南侧阳光宠物庭院（连通木廊入口 + 宠物小窝与草坪游乐角 + 庭院石径与矮木栅栏）
  // =========================================================================
  let yardMeta = null;
  if (hasYard) {
    const yardZ0 = D * 0.5;
    const yardZ1 = yardZ0 + YARD_D;
    const lawnM = bag.mat(CAMPUS_PALETTE.lawn, { roughness: 0.92 });
    const deckWoodM = bag.woodMat(0xb68454, 0.84);
    const fenceM = bag.mat(0xc8a47a, { roughness: 0.84 });
    const fenceDkM = bag.mat(0x7c5836, { roughness: 0.86 });
    const stoneM = bag.mat(0xddd6c6, { roughness: 0.88 });
    const lampGlowM = bag.mat(0xfff0be, { emissive: 0xffcf6a, emissiveIntensity: 0.92 });

    // 室外整片草坪底面（y 顶面与室内 0.11 严丝合缝齐平，无缝漫步！）
    bag.box(group, W + 0.26, 0.06, YARD_D + 0.10, lawnM, 0.02, 0.08, yardZ0 + YARD_D * 0.5, 0, 0, 0, false, true);

    // 室内外过渡：有房时铺阳光木廊栈道 + 分界矮栏；纯室外街区直接与南侧宠物草坪无缝贯通！
    const doorHalf = 2.2;
    const railZ = yardZ0 + 0.04;
    if (!isOpenAir) {
      bag.box(group, W + 0.08, 0.036, 1.08, deckWoodM, 0, 0.122, yardZ0 + 0.54, 0, 0, 0, false, true);
      const railSpanL = Math.max(0.6, W * 0.5 - doorHalf - 0.15);
      const railSpanR = railSpanL;
      // 左段矮栏
      const lCx = -W * 0.5 + railSpanL * 0.5 + 0.08;
      bag.box(group, railSpanL, 0.10, 0.10, fenceM, lCx, 0.52, railZ);
      bag.box(group, railSpanL, 0.07, 0.08, fenceM, lCx, 0.26, railZ);
      const lPosts = Math.max(2, Math.round(railSpanL / 1.15));
      for (let i = 0; i <= lPosts; i++) {
        bag.box(group, 0.10, 0.52, 0.10, fenceDkM, -W * 0.5 + 0.12 + (i / lPosts) * (railSpanL - 0.08), 0.36, railZ);
      }
      colliders.push({ x: lCx, z: railZ, hw: railSpanL * 0.5, hd: 0.12 });
      // 右段矮栏
      const rCx = W * 0.5 - railSpanR * 0.5 - 0.08;
      bag.box(group, railSpanR, 0.10, 0.10, fenceM, rCx, 0.52, railZ);
      bag.box(group, railSpanR, 0.07, 0.08, fenceM, rCx, 0.26, railZ);
      for (let i = 0; i <= lPosts; i++) {
        bag.box(group, 0.10, 0.52, 0.10, fenceDkM, W * 0.5 - 0.12 - (i / lPosts) * (railSpanR - 0.08), 0.36, railZ);
      }
      colliders.push({ x: rCx, z: railZ, hw: railSpanR * 0.5, hd: 0.12 });
    } else {
      // 纯室外南侧：平整砂岩路缘过渡带，全幅敞开走入宠物草坪区
      bag.box(group, W + 0.08, 0.030, 0.72, stoneM, 0, 0.118, yardZ0 + 0.36, 0, 0, 0, false, true);
    }

    // 出入口两侧暖光庭院立灯柱（高度 1.28m，低矮温馨不挡俯视）
    for (const lx of [-doorHalf - 0.06, doorHalf + 0.06]) {
      bag.box(group, 0.18, 0.16, 0.18, stoneM, lx, 0.19, railZ);
      bag.box(group, 0.13, 1.05, 0.13, fenceDkM, lx, 0.72, railZ);
      bag.box(group, 0.22, 0.06, 0.22, fenceDkM, lx, 1.26, railZ);
      bag.box(group, 0.14, 0.16, 0.14, lampGlowM, lx, 1.36, railZ, 0, 0, 0, false, false);
      bag.box(group, 0.26, 0.06, 0.26, fenceDkM, lx, 1.46, railZ);
    }

    // 庭院南边与东边低矮清爽木栅栏（高 0.46m，勾勒箱庭边界）
    const southFenceZ = yardZ1 - 0.10;
    bag.box(group, W + 0.18, 0.06, 0.06, fenceM, 0, 0.42, southFenceZ);
    bag.box(group, W + 0.18, 0.05, 0.05, fenceM, 0, 0.24, southFenceZ);
    const sPosts = Math.max(8, Math.round(W / 1.15));
    for (let i = 0; i <= sPosts; i++) {
      bag.box(group, 0.075, 0.46, 0.075, fenceDkM, -W * 0.5 + (i / sPosts) * W, 0.33, southFenceZ);
    }
    const eastFenceX = W * 0.5 + 0.06;
    bag.box(group, 0.06, 0.06, YARD_D, fenceM, eastFenceX, 0.42, yardZ0 + YARD_D * 0.5);
    bag.box(group, 0.05, 0.05, YARD_D, fenceM, eastFenceX, 0.24, yardZ0 + YARD_D * 0.5);
    const ePosts = 5;
    for (let i = 0; i <= ePosts; i++) {
      bag.box(group, 0.075, 0.46, 0.075, fenceDkM, eastFenceX, 0.33, yardZ0 + (i / ePosts) * (YARD_D - 0.12));
    }

    // 纯宠物阳光草坪布局：中央石径 + 右侧宠物小屋与休闲长椅 + 左侧宠物游乐草坪角（已移除花圃玩法）
    const pathX = 0;
    const petStationPos = {
      x: +(W * 0.5 - 1.75).toFixed(2),
      z: +(yardZ0 + 2.35).toFixed(2),
    };
    const petPlayPos = {
      x: +(-W * 0.26).toFixed(2),
      z: +(yardZ0 + 2.75).toFixed(2),
    };

    // 暖石庭院汀步小径（从室内出口笔直延伸进草坪，并分叉通向右侧宠物小屋与左侧游乐垫）
    for (let i = 0; i < 4; i++) {
      bag.box(group, 0.92, 0.032, 0.62, stoneM, pathX, 0.122, yardZ0 + 1.48 + i * 0.92, 0, (i % 2 ? 0.04 : -0.04), 0, false, true);
    }
    for (let s = 1; s <= 3; s++) {
      const sx = pathX + ((petStationPos.x - 0.9 - pathX) * (s / 3.2));
      bag.box(group, 0.64, 0.030, 0.54, stoneM, sx, 0.121, yardZ0 + 2.72, 0, 0.03, 0, false, true);
    }
    for (let s = 1; s <= 2; s++) {
      const sx = pathX + ((petPlayPos.x + 0.9 - pathX) * (s / 2.2));
      bag.box(group, 0.64, 0.030, 0.54, stoneM, sx, 0.121, yardZ0 + 2.75, 0, -0.03, 0, false, true);
    }

    // 左侧宠物游乐角：可踩踏的暖色草坪垫 + 小型实木猫爬/逗宠木桩 + 彩色玩球（纯装饰，让大草坪温馨饱满）
    const playMatM = bag.fabricMat(0xe8d5b2, 0.94);
    const playBorderM = bag.fabricMat(0xc99c68, 0.92);
    const sisalM = bag.mat(0xd7ba8a, { roughness: 0.95 });
    const ballM = bag.mat(0xe67c52, { roughness: 0.62 });
    bag.cyl(group, 1.15, 1.18, 0.024, 14, playBorderM, petPlayPos.x, 0.122, petPlayPos.z, 0, 0, 0, false, true);
    bag.cyl(group, 0.98, 1.00, 0.028, 14, playMatM, petPlayPos.x, 0.125, petPlayPos.z, 0, 0, 0, false, true);
    // 逗宠小木架（轻量化，低矮不遮挡）
    const postX = petPlayPos.x - 0.52;
    const postZ = petPlayPos.z - 0.36;
    bag.box(group, 0.44, 0.06, 0.44, deckWoodM, postX, 0.14, postZ);
    bag.cyl(group, 0.08, 0.08, 0.54, 8, sisalM, postX, 0.42, postZ);
    bag.box(group, 0.42, 0.06, 0.36, deckWoodM, postX, 0.71, postZ);
    bag.box(group, 0.34, 0.04, 0.28, playMatM, postX, 0.75, postZ, 0, 0, 0, false, true);
    // 草坪玩球
    const toyBall = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.14, 1)), ballM);
    toyBall.position.set(petPlayPos.x + 0.46, 0.25, petPlayPos.z + 0.28);
    toyBall.castShadow = true;
    group.add(toyBall);
    colliders.push({ x: postX, z: postZ, hw: 0.26, hd: 0.26 });

    // 庭院休闲原木长椅（放置在东南角草坪边，点击即可坐下陪宠物晒太阳！）
    const benchX = +(W * 0.5 - 1.95).toFixed(2);
    const benchZ = +(yardZ1 - 1.02).toFixed(2);
    const yardBenchG = new THREE.Group();
    yardBenchG.position.set(benchX, 0.11, benchZ);
    bag.box(yardBenchG, 1.55, 0.07, 0.44, deckWoodM, 0, 0.39, 0);
    bag.box(yardBenchG, 1.55, 0.28, 0.06, deckWoodM, 0, 0.61, 0.19, 0.12, 0, 0);
    for (const bx of [-0.62, 0.62]) {
      bag.box(yardBenchG, 0.08, 0.40, 0.36, fenceDkM, bx, 0.19, 0);
    }
    const yardBenchInteract = {
      kind: 'seat_spot',
      itemId: '__yard_bench',
      seatType: 'yard_bench',
      x: benchX,
      z: benchZ,
      rot: Math.PI,
      icon: '',
      short: '坐下',
      title: '庭院休闲长椅（点击坐下）',
      seats: [
        { x: +(benchX - 0.38).toFixed(3), y: 0.11, z: +(benchZ - 0.03).toFixed(3), yaw: Math.PI, seatMode: 'bench', label: '庭院左座', exitX: +(benchX - 0.38).toFixed(3), exitZ: +(benchZ - 0.68).toFixed(3) },
        { x: +(benchX + 0.38).toFixed(3), y: 0.11, z: +(benchZ - 0.03).toFixed(3), yaw: Math.PI, seatMode: 'bench', label: '庭院右座', exitX: +(benchX + 0.38).toFixed(3), exitZ: +(benchZ - 0.68).toFixed(3) },
      ],
    };
    yardBenchG.userData.vcInteract = yardBenchInteract;
    group.add(yardBenchG);
    interactables.push({ id: '__yard_bench', ...yardBenchInteract, y: 0.11, radius: 2.2, mesh: yardBenchG });
    colliders.push({ x: benchX, z: benchZ, hw: 0.78, hd: 0.26 });

    // 西南角增添两丛水彩小灌木，与西侧庭院树木融为一体
    addCozyTree(group, bag, treeShared, 'shrub', -W / 2 - 1.75, 0.10, yardZ0 + YARD_D * 0.42, 0.52, 1.1, 471);
    addCozyTree(group, bag, treeShared, 'shrub', -W / 2 - 1.70, 0.10, yardZ0 + YARD_D * 0.78, 0.44, 2.4, 472);

    // 宠物小屋主体轻量碰撞盒（留出前方宽敞互动空地）
    colliders.push({ x: petStationPos.x, z: petStationPos.z, hw: 0.52, hd: 0.46 });

    yardMeta = {
      hasYard: true,
      W,
      D,
      yardD: YARD_D,
      yardZ0,
      yardZ1,
      plotCenters: [],
      petStationPos,
      petPlayPos,
      pathX,
    };
  }

  batchStaticSubtree(group, bag, {
    skipNode: (o) => o === decoGroup || Boolean(o.userData?.vcInteract || o.userData?.vcDecoId || o.userData?.vcDoorPivot || o.userData?.vcAnimNode),
  });
  applyCampusPixelShading(group);

  const bMaxX = +(W * 0.5 - 0.45).toFixed(2);
  const bMaxZ = +(D * 0.5 - 0.48).toFixed(2);
  const decoMaxX = +(W * 0.5 - 0.20).toFixed(2);
  const decoMaxZ = +(D * 0.5 - 0.20).toFixed(2);
  const walkMaxZ = hasYard ? +(D * 0.5 + YARD_D - 0.65).toFixed(2) : bMaxZ;
  const effCamBaseH = hasYard ? +(tier.camBaseH * 1.18).toFixed(2) : tier.camBaseH;
  const effCamMinW = hasYard ? +(tier.camMinW * 1.14).toFixed(2) : tier.camMinW;
  const spawnPoint = entryDoor
    ? { x: entryDoor.insideX, z: entryDoor.insideZ }
    : { x: 0.4, z: +(D * 0.5 - 1.45).toFixed(2) };

  return {
    group,
    decoGroup,
    decoMeshes,
    interactables,
    entryDoor,
    roomKind,
    templateId: tpl.id,
    sizeTier: tier.id,
    spaceMode: isOpenAir ? 'open_air' : 'indoor',
    lightingMood: isCabin ? (tpl.lightingMood || null) : null,
    yardMeta,
    roomDims: { w: W, d: D, h: H, camBaseH: effCamBaseH, camMinW: effCamMinW, camTargetX: isCabin ? -0.14 : -0.9, camTargetZ: hasYard ? 1.55 : -0.08 },
    getFloorY,
    items: items.map((x) => ({ ...x, ...(x.interact ? { interact: { ...x.interact } } : {}) })),
    customProps: customProps.map((x) => ({ ...x, ...(x.interact ? { interact: { ...x.interact } } : {}), parts: (x.parts || []).map((p) => ({ ...p })) })),
    bounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: walkMaxZ },
    indoorBounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: bMaxZ },
    decoBounds: { minX: -decoMaxX, maxX: decoMaxX, minZ: -decoMaxZ, maxZ: decoMaxZ },
    colliders,
    spawnPoint,
    roamAnchors: [
      { x: -bMaxX * 0.5, z:  bMaxZ * 0.55 }, { x:  bMaxX * 0.5, z:  bMaxZ * 0.55 },
      { x:  0.0,         z:  bMaxZ * 0.16 }, { x: -bMaxX * 0.45, z: -bMaxZ * 0.36 },
      { x:  bMaxX * 0.48, z: -bMaxZ * 0.36 }, { x:  0.2,         z: -bMaxZ * 0.44 },
      { x: -bMaxX * 0.2, z:  bMaxZ * 0.55 }, { x:  bMaxX * 0.32, z:  bMaxZ * 0.14 },
    ],
    hasAnimatedVisuals: animUpdaters.length > 0,
    tickVisuals: (elapsedSec) => {
      for (let i = 0; i < animUpdaters.length; i++) animUpdaters[i](elapsedSec);
    },
    dispose: () => bag.dispose(),
  };
}
