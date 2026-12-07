import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_PALETTE } from '../../world-kits/src/campus-materials.js';
import { generateCozyTreeVariant, createCozyTreeMaterial } from '../../world-kits/src/campus-cozy-trees.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';

/**
 * hibuaa 虚拟社区 · 3D 校园同源建筑与 4 套社团教室模板工厂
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
    name: '标准社团教室',
    badge: '老主楼风',
    accent: '#d89b48',
    previewBg: 'linear-gradient(135deg, #d8ccb8 0%, #9ab4a0 52%, #5b6d7c 100%)',
    desc: '经典砂岩格窗、暖木地板、墨绿黑板与课桌椅，适合大多数校园社团日常活动。',
    defaultItems: [
      { id: 'c_board',  type: 'blackboard',     x:  0.0, z: -4.95, rot: 0 },
      { id: 'c_podium', type: 'podium',         x:  0.0, z: -3.55, rot: 0 },
      { id: 'c_bull',   type: 'bulletin_board', x: -6.45, z: -1.6, rot: Math.PI / 2 },
      { id: 'c_flag',   type: 'banner_flag',    x: -4.6, z: -4.85, rot: 0 },
      { id: 'c_shelf',  type: 'bookshelf',      x:  4.9, z: -4.65, rot: 0 },
      { id: 'c_desk1',  type: 'desk_set',       x: -2.6, z: -0.9,  rot: 0 },
      { id: 'c_desk2',  type: 'desk_set',       x:  2.2, z: -0.9,  rot: 0 },
      { id: 'c_desk3',  type: 'desk_set',       x: -2.6, z:  1.8,  rot: 0 },
      { id: 'c_desk4',  type: 'desk_set',       x:  2.2, z:  1.8,  rot: 0 },
      { id: 'c_plant',  type: 'potted_plant',   x:  5.4, z:  3.4,  rot: 0 },
    ],
  },
  {
    id: 'aero_lab',
    name: '创客实验室',
    badge: '科技工坊风',
    accent: '#4cc8f0',
    previewBg: 'linear-gradient(135deg, #2b5478 0%, #4b7496 55%, #b9c5d0 100%)',
    desc: '落地玻璃幕墙、模型装配工作台、双屏电脑桌与机柜，适合飞行社、机器人社等科技社团。',
    defaultItems: [
      { id: 'a_sign',   type: 'club_sign',      x:  0.0, z: -4.95, rot: 0 },
      { id: 'a_bench',  type: 'aero_workbench', x:  0.0, z: -0.4,  rot: 0 },
      { id: 'a_plane',  type: 'model_plane',    x:  0.0, z: -0.4,  rot: 0.25 },
      { id: 'a_code1',  type: 'code_station',   x: -4.2, z: -3.5,  rot: 0 },
      { id: 'a_code2',  type: 'code_station',   x:  4.2, z: -3.5,  rot: 0 },
      { id: 'a_rack',   type: 'server_rack',    x: -5.8, z: -0.6,  rot: Math.PI / 2 },
      { id: 'a_case',   type: 'display_case',   x:  5.2, z:  1.4,  rot: -Math.PI / 2 },
      { id: 'a_desk',   type: 'desk_set',       x: -3.6, z:  2.6,  rot: 0 },
      { id: 'a_plant',  type: 'potted_plant',   x:  5.4, z: -4.2,  rot: 0 },
    ],
  },
  {
    id: 'haitang_salon',
    name: '暖木活动室',
    badge: '休闲休息室风',
    accent: '#e89068',
    previewBg: 'linear-gradient(135deg, #e7d4b8 0%, #c68d60 55%, #5c7a62 100%)',
    desc: '原木格栅墙与木地板、L形沙发、饮品吧台、黑胶唱片机与书架，适合动漫社、读书社、桌游社。',
    defaultItems: [
      { id: 'h_sign',   type: 'club_sign',      x: -0.4, z: -4.95, rot: 0 },
      { id: 'h_bar',    type: 'coffee_bar',     x:  3.6, z: -3.7,  rot: 0 },
      { id: 'h_shelf',  type: 'bookshelf',      x: -4.6, z: -4.65, rot: 0 },
      { id: 'h_sofa',   type: 'sofa_l',         x: -3.2, z:  0.8,  rot: 0 },
      { id: 'h_table',  type: 'coffee_table',   x: -0.8, z:  1.4,  rot: 0 },
      { id: 'h_vinyl',  type: 'vinyl_player',   x: -6.0, z: -1.8,  rot: Math.PI / 2 },
      { id: 'h_bean1',  type: 'beanbag',        x:  2.8, z:  2.4,  rot: 0 },
      { id: 'h_lamp',   type: 'study_lamp',     x: -5.5, z:  3.3,  rot: 0 },
      { id: 'h_plant1', type: 'potted_plant',   x:  5.4, z: -0.2,  rot: 0 },
      { id: 'h_plant2', type: 'potted_plant',   x:  5.2, z:  3.5,  rot: 0 },
    ],
  },
  {
    id: 'starlight_studio',
    name: '天台画室',
    badge: '露台艺术风',
    accent: '#8c9cff',
    previewBg: 'linear-gradient(135deg, #2d3e64 0%, #6a86b6 50%, #d4b08c 100%)',
    desc: '木质露台与采光玻璃花架、画架与颜料车、望远镜、串灯与花箱，适合画社、天文社、摄影社。',
    defaultItems: [
      { id: 's_board',  type: 'blackboard',     x:  0.0, z: -4.95, rot: 0 },
      { id: 's_easel1', type: 'easel',          x: -3.4, z: -1.2,  rot: 0.35 },
      { id: 's_easel2', type: 'easel',          x:  0.2, z: -1.6,  rot: 0.05 },
      { id: 's_easel3', type: 'easel',          x:  3.5, z: -1.1,  rot: -0.35 },
      { id: 's_cart',   type: 'paint_cart',     x: -1.6, z: -1.9,  rot: 0 },
      { id: 's_scope',  type: 'telescope',      x:  4.9, z:  2.5,  rot: -0.6 },
      { id: 's_bench1', type: 'campus_bench',   x: -3.2, z:  2.8,  rot: 0 },
      { id: 's_bean',   type: 'beanbag',        x:  1.4, z:  2.8,  rot: 0 },
      { id: 's_lights', type: 'string_lights',  x:  0.0, z:  0.0,  rot: 0 },
      { id: 's_plant',  type: 'potted_plant',   x: -5.4, z: -3.8,  rot: 0 },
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
      { id: 'st_plant',  type: 'potted_plant',   x: -5.4, z: -3.6,  rot: 0 },
    ],
  },
];

// 个人小屋专属 4 套温馨主题模板（精准匹配 XS 8×7m 温馨单间初始比例，也可随升级扩建到 S / M）
export const CABIN_TEMPLATES = [
  {
    id: 'cozy_wood_home',
    name: '原木风温馨小家',
    badge: '原木治愈风',
    accent: '#d89a5a',
    previewBg: 'linear-gradient(135deg, #f0dfc4 0%, #c89460 54%, #7e9b76 100%)',
    desc: '人字拼木地板、暖米木饰墙、原木落地窗与垂帘、实木单人床、衣柜、黑胶唱片机、懒人豆袋与花瓶，充满家的松弛治愈感。',
    defaultShell: { spaceMode: 'indoor', wallStyle: 'warm_wood', floorStyle: 'herringbone', windowStyle: 'wood_full', backWallFeature: 'wood_slats', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'cw_rug', kind: 'rug', x: 0.45, z: 0.85, w: 3.4, d: 2.5, color: '#e8d8c2' },
    ],
    defaultItems: [
      { id: 'cw_bed',   type: 'cozy_bed',       x: -2.10, z: -1.85, rot: 0 },
      { id: 'cw_ward',  type: 'wardrobe_chest', x:  0.85, z: -2.95, rot: 0 },
      { id: 'cw_shelf', type: 'bookshelf',      x:  2.75, z: -2.95, rot: 0 },
      { id: 'cw_vinyl', type: 'vinyl_player',   x: -3.25, z:  1.15, rot: Math.PI / 2 },
      { id: 'cw_table', type: 'coffee_table',   x:  0.55, z:  0.75, rot: 0 },
      { id: 'cw_bean',  type: 'beanbag',        x:  2.25, z:  0.95, rot: -0.7 },
      { id: 'cw_cat',   type: 'cat_bed',        x: -1.75, z:  2.05, rot: 0.3 },
      { id: 'cw_lamp',  type: 'study_lamp',     x:  3.25, z: -1.25, rot: 0 },
      { id: 'cw_vase',  type: 'flower_vase',    x:  3.15, z:  2.30, rot: 0, flowerId: 'begonia', vessel: 'vase' },
    ],
  },
  {
    id: 'research_lab',
    name: '科研实验室',
    badge: '精密科研风',
    accent: '#4aa8dc',
    previewBg: 'linear-gradient(135deg, #2d4c66 0%, #5c84a4 54%, #cfd8df 100%)',
    desc: '现代落地幕墙与水磨石地、显微与示波器精密实验台、双屏代码站、个人算力机柜、文献书柜与原型标本柜，专注科研每一刻。',
    defaultShell: { spaceMode: 'indoor', wallStyle: 'modern_gray', floorStyle: 'aero_concrete', windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe', gardenStyle: 'minimal' },
    defaultZones: [
      { id: 'rl_rug', kind: 'rug', x: 0.35, z: 0.85, w: 3.4, d: 2.2, color: '#cbd4dc' },
    ],
    defaultItems: [
      { id: 'rl_bench', type: 'lab_bench',     x: -1.45, z: -2.68, rot: 0 },
      { id: 'rl_shelf', type: 'bookshelf',     x:  1.25, z: -2.95, rot: 0 },
      { id: 'rl_rack',  type: 'server_rack',   x:  2.95, z: -2.80, rot: 0 },
      { id: 'rl_code',  type: 'code_station',  x: -2.85, z:  0.55, rot: Math.PI / 2 },
      { id: 'rl_case',  type: 'display_case',  x:  3.10, z:  0.55, rot: -Math.PI / 2 },
      { id: 'rl_table', type: 'coffee_table',  x:  0.55, z:  0.80, rot: 0 },
      { id: 'rl_bean',  type: 'beanbag',       x:  2.20, z:  2.15, rot: -0.6 },
      { id: 'rl_plant', type: 'potted_plant',  x: -3.15, z:  2.45, rot: 0 },
    ],
  },
  {
    id: 'geek_station',
    name: '极客硬件工坊',
    badge: '硬核极客风',
    accent: '#e8a23a',
    previewBg: 'linear-gradient(135deg, #323c48 0%, #9b5e46 54%, #dfa944 100%)',
    desc: '复古红砖配暖木格栅、三屏发光主机电竞桌、家用算力机柜、硬件焊接调试台、外设收藏柜与休憩小床，硬核设备满满。',
    defaultShell: { spaceMode: 'indoor', wallStyle: 'brick_red', floorStyle: 'oak_planks', windowStyle: 'classic_grid', backWallFeature: 'wood_slats', gardenStyle: 'trees' },
    defaultZones: [
      { id: 'gk_rug', kind: 'rug', x: -0.15, z: 0.65, w: 3.6, d: 2.4, color: '#55606c' },
    ],
    defaultItems: [
      { id: 'gk_rig',   type: 'geek_rig',        x: -1.35, z: -2.68, rot: 0 },
      { id: 'gk_rack',  type: 'server_rack',     x:  0.95, z: -2.85, rot: 0 },
      { id: 'gk_bed',   type: 'cozy_bed',        x:  2.65, z: -1.80, rot: 0 },
      { id: 'gk_lab',   type: 'lab_bench',       x: -2.85, z:  0.85, rot: Math.PI / 2 },
      { id: 'gk_case',  type: 'figure_showcase', x:  3.05, z:  1.45, rot: -Math.PI / 2 },
      { id: 'gk_bean',  type: 'beanbag',         x: -0.35, z:  1.50, rot: 0.4 },
      { id: 'gk_lamp',  type: 'study_lamp',      x: -3.25, z: -2.75, rot: 0 },
      { id: 'gk_amp',   type: 'guitar_amp',      x:  1.45, z:  2.40, rot: -0.5 },
    ],
  },
  {
    id: 'otaku_room',
    name: '二次元宅人小屋',
    badge: '手办收藏室',
    accent: '#e284a8',
    previewBg: 'linear-gradient(135deg, #f2d8df 0%, #a896d4 54%, #6cb8dc 100%)',
    desc: '温润榻榻米与画廊挂轨、双座发光手办玻璃展示柜、满墙漫画海报书架、三屏追番桌、软床与懒人豆袋，打造梦想二次元秘密基地。',
    defaultShell: { spaceMode: 'indoor', wallStyle: 'sandstone', floorStyle: 'tatami_warm', windowStyle: 'wood_full', backWallFeature: 'gallery_rail', gardenStyle: 'flowers' },
    defaultZones: [
      { id: 'ot_rug', kind: 'rug', x: 0.25, z: 0.75, w: 3.5, d: 2.4, color: '#ead4da' },
    ],
    defaultItems: [
      { id: 'ot_fig1',  type: 'figure_showcase',  x: -2.90, z: -2.92, rot: 0 },
      { id: 'ot_fig2',  type: 'figure_showcase',  x: -1.45, z: -2.92, rot: 0 },
      { id: 'ot_manga', type: 'otaku_wall_shelf', x:  0.55, z: -2.95, rot: 0 },
      { id: 'ot_bed',   type: 'cozy_bed',         x:  2.70, z: -1.80, rot: 0 },
      { id: 'ot_rig',   type: 'geek_rig',         x: -2.85, z:  0.60, rot: Math.PI / 2 },
      { id: 'ot_table', type: 'coffee_table',     x:  0.35, z:  0.75, rot: 0 },
      { id: 'ot_bean',  type: 'beanbag',          x:  2.20, z:  1.10, rot: -0.6 },
      { id: 'ot_cat',   type: 'cat_bed',          x: -0.95, z:  2.25, rot: 0.2 },
      { id: 'ot_lamp',  type: 'study_lamp',       x:  3.25, z:  2.25, rot: 0 },
      { id: 'ot_vase',  type: 'flower_vase',      x: -3.20, z:  2.35, rot: 0, flowerId: 'begonia', vessel: 'vase' },
    ],
  },
];

// 个人小屋成长户型档位（开局统一为 XS 温馨单间；通过整理打卡/装修/留言升级后自愿扩建，也可保持原面积不变，最高封顶 M）
export const CABIN_SIZE_TIERS = [
  { id: 'XS', name: 'XS 温馨单间', grid: '8×7m · 56格',   w: 8.0,  d: 7.0,  area: 56,  minLevel: 1, minExp: 0,   camBaseH: 13.6, camMinW: 16.2, cabinOnly: true, desc: '开通即享 56 格温馨单间（升至 Lv.2 解锁 S 宽敞一居）' },
  { id: 'S',  name: 'S 宽敞一居',  grid: '12×10m · 120格', w: 12.0, d: 10.0, area: 120, minLevel: 2, minExp: 100, camBaseH: 17.4, camMinW: 21.2, desc: '小屋升至 Lv.2 解锁 120 格宽敞一居（升至 Lv.3 解锁 M）' },
  { id: 'M',  name: 'M 复式大居',  grid: '14×11m · 154格', w: 14.0, d: 11.0, area: 154, minLevel: 3, minExp: 260, desc: '小屋升至 Lv.3 解锁 154 格个人小屋最大上限' },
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

export function getRoomSizeTier(id) {
  const k = String(id || 'M').trim().toUpperCase();
  if (k === 'XS') return CABIN_SIZE_TIERS[0];
  return ROOM_SIZE_TIERS.find((t) => t.id === k) || CABIN_SIZE_TIERS.find((t) => t.id === k) || ROOM_SIZE_TIERS[1];
}

// 室内家具可绑定的交互功能目录（如书架 → 社团公共知识库）
export const INTERACT_CATALOG = [
  { kind: 'knowledge_base', icon: '📚', short: '知识库', label: '社团公共知识库', accent: '#3d98cc', desc: '打开书架资料库（大厅 AI 管家自动同步问答）' },
  { kind: 'announcements',  icon: '📌', short: '公告栏', label: '社团公告栏',     accent: '#d49a38', desc: '快速查阅社团重要通知与招新公告' },
  { kind: 'guestbook',      icon: '☕', short: '留言簿', label: '打卡留言簿',     accent: '#c87452', desc: '在此签到打卡、给社团或屋主留句暖心话' },
  { kind: 'room_portal',    icon: '🚪', short: '串门',   label: '社员小屋走廊',   accent: '#4e9c74', desc: '一键浏览全社团独立小屋并前往串门' },
];

// 三面体全屋建筑外壳与局部饰面目录（地板 / 双墙面 / 窗型 / 局部墙饰，顶面保持完全敞开无天花板构筑物）
export const FLOOR_STYLE_OPTIONS = [
  { id: 'oak_planks',     label: '暖橡木地板' },
  { id: 'herringbone',    label: '人字拼木板' },
  { id: 'aero_concrete',  label: '浅灰水磨石' },
  { id: 'tatami_warm',    label: '温润榻榻米' },
  { id: 'plaza_stone',    label: '校园石板地' },
  { id: 'rooftop_deck',   label: '露台防腐木' },
  { id: 'street_asphalt', label: '林荫柏油街' },
  { id: 'grass_park',     label: '绿园草坪地' },
];

export const WALL_STYLE_OPTIONS = [
  { id: 'sandstone',     label: '砂岩米黄墙' },
  { id: 'warm_wood',     label: '暖米木饰墙' },
  { id: 'modern_gray',   label: '现代冷灰墙' },
  { id: 'brick_red',     label: '复古红砖墙' },
  { id: 'sage_plaster',  label: '豆沙绿灰泥' },
  { id: 'rooftop_stone', label: '浅石露台墙' },
];

export const WINDOW_STYLE_OPTIONS = [
  { id: 'classic_grid',  label: '经典三联格窗' },
  { id: 'curtain_glass', label: '现代落地幕墙' },
  { id: 'wood_full',     label: '原木全景大窗' },
  { id: 'open_terrace',  label: '敞开露台花架' },
  { id: 'solid',         label: '实心墙(自由开窗)' },
];

export const BACK_FEATURE_OPTIONS = [
  { id: 'none',         label: '极简净墙' },
  { id: 'wainscot',     label: '经典护墙板' },
  { id: 'wood_slats',   label: '原木竖格栅' },
  { id: 'blue_stripe',  label: '航宇蓝腰线' },
  { id: 'gallery_rail', label: '画廊挂画轨' },
];

export const WALL_PANEL_CATALOG = [
  { kind: 'wood_slats', icon: '🪵', label: '木格栅',   defaultColor: '#c89b6e' },
  { kind: 'paint',      icon: '🎨', label: '撞色墙面', defaultColor: '#9db2a2' },
  { kind: 'brick',      icon: '🧱', label: '文化红砖', defaultColor: '#c87452' },
  { kind: 'chalkboard', icon: '🖍️', label: '壁挂黑板', defaultColor: '#3a424c' },
  { kind: 'poster',     icon: '🖼️', label: '装饰画框', defaultColor: '#2b78b8' },
  { kind: 'shelf',      icon: '📚', label: '壁挂书架', defaultColor: '#7a5434' },
];

// 社团室外庭院花卉目录（与服务端 community-api.js 保持一致）
export const FLOWER_CATALOG = [
  { id: 'sunflower', name: '北航向日葵', icon: '🌻', growSec: 360,  yieldQty: 5, color: '#f2b830', hex: 0xf2b830, desc: '成长快、向阳金黄' },
  { id: 'tulip',     name: '学院路郁金香', icon: '🌷', growSec: 720,  yieldQty: 6, color: '#e86878', hex: 0xe86878, desc: '清新珊瑚红花杯' },
  { id: 'begonia',   name: '绿园海棠',   icon: '🌸', growSec: 1200, yieldQty: 7, color: '#f29ab4', hex: 0xf29ab4, desc: '北航招牌粉白海棠' },
  { id: 'lavender',  name: '星夜薰衣草', icon: '🌺', growSec: 1800, yieldQty: 8, color: '#9c7ce0', hex: 0x9c7ce0, desc: '淡紫清香花穗' },
  { id: 'rose',      name: '红砖玫瑰',   icon: '🌹', growSec: 2700, yieldQty: 9, color: '#d44252', hex: 0xd44252, desc: '浓郁红砖色层叠玫瑰' },
  { id: 'bluebell',  name: '空天蓝风铃', icon: '💠', growSec: 3600, yieldQty: 10, color: '#58b8f0', hex: 0x58b8f0, desc: '稀有晴空蓝铃花' },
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
    return { kind: 'return_hall', icon: '🏛️', short: '回大厅', label: '返回公共大厅', accent: '#3d98cc' };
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
      return [
        mk(-0.55,  0.60, Math.PI, 'bench', '左侧课桌椅', -0.55, 1.28),
        mk( 0.55,  0.60, Math.PI, 'bench', '右侧课桌椅',  0.55, 1.28),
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
  // 公共大厅默认智能绑定：让书架天然就是知识库、公告板天然连公告栏、咖啡吧天然可打卡！
  if (roomKind === 'hall') {
    if (item?.type === 'bookshelf' || item?.type === 'projector_screen') {
      return { kind: 'knowledge_base', icon: '📚', short: '知识库', title: '📚 社团公共知识库', accent: '#3d98cc', explicit: false };
    }
    if (item?.type === 'bulletin_board') {
      return { kind: 'announcements', icon: '📌', short: '公告栏', title: '📌 社团公告栏', accent: '#d49a38', explicit: false };
    }
    if (item?.type === 'coffee_bar' || item?.type === 'snack_cart') {
      return { kind: 'guestbook', icon: '☕', short: '留言簿', title: '☕ 大厅打卡留言簿', accent: '#c87452', explicit: false };
    }
  } else if (roomKind === 'cabin') {
    if (item?.type === 'bulletin_board' || item?.type === 'coffee_bar') {
      return { kind: 'guestbook', icon: '☕', short: '留言簿', title: '☕ 小屋访客留言簿', accent: '#c87452', explicit: false };
    }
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
    name: '玻璃隔断复式咖啡角',
    desc: '抬高木地台+台阶、哑光玻璃隔断、咖啡吧与定制猫爬架',
    layout: {
      templateId: 'haitang_salon',
      sizeTier: 'M',
      slogan: '慢慢喝杯咖啡，猫猫陪你画图～',
      shell: {
        wallStyle: 'warm_wood',
        floorStyle: 'herringbone',
        windowStyle: 'wood_full',
        backWallFeature: 'wood_slats',
        gardenStyle: 'flowers',
      },
      zones: [
        { id: 'z_loft', kind: 'platform', x: -3.5, z: -1.4, w: 5.4, d: 6.4, h: 0.34, color: 'warm_wood', steps: 'east' },
        { id: 'z_rug', kind: 'rug', x: 3.3, z: 1.8, w: 4.4, d: 3.4, h: 0.03, color: 'cream' },
      ],
      partitions: [
        { id: 'p_glass', kind: 'glass_wall', x: -0.5, z: -2.2, len: 4.4, h: 2.55, rot: 1.571, color: 'deep_wood' },
        { id: 'p_arch', kind: 'arch_frame', x: -0.5, z: 1.4, len: 2.4, h: 2.45, rot: 1.571, color: 'deep_wood' },
      ],
      items: [
        { id: 'cf_bar', type: 'coffee_bar', x: 3.3, z: -3.8, rot: 0 },
        { id: 'cf_sign', type: 'club_sign', x: 3.3, z: -4.85, rot: 0, label: '北航猫咖手作角' },
        { id: 'cf_shelf', type: 'bookshelf', x: -4.2, z: -4.4, rot: 0 },
        { id: 'cf_sofa', type: 'sofa_l', x: 3.3, z: 1.6, rot: -1.571, color: 'sage_green' },
        { id: 'cf_tbl', type: 'coffee_table', x: 2.1, z: 1.4, rot: 0 },
        { id: 'cf_cat', type: 'cat_bed', x: -4.5, z: 0.2, rot: 0.3, color: 'sage_green' },
        { id: 'cf_bean', type: 'beanbag', x: -2.6, z: -1.8, rot: 0, color: 'terracotta' },
        { id: 'cf_lamp', type: 'study_lamp', x: -5.5, z: -3.2, rot: 0 },
        { id: 'cf_plant', type: 'potted_plant', x: 5.6, z: -0.6, rot: 0 },
      ],
      customProps: [
        {
          id: 'cp_cat_tower',
          name: '多层实木猫爬架',
          x: -5.1, z: 2.8, rot: 0.2,
          parts: [
            { shape: 'box', w: 1.0, h: 0.1, d: 0.9, x: 0, y: 0.05, z: 0, color: 'warm_wood' },
            { shape: 'cyl', rTop: 0.07, rBot: 0.07, h: 0.9, x: -0.32, y: 0.5, z: -0.22, color: 'cream' },
            { shape: 'cyl', rTop: 0.07, rBot: 0.07, h: 1.45, x: 0.28, y: 0.78, z: 0.12, color: 'cream' },
            { shape: 'box', w: 0.62, h: 0.42, d: 0.52, x: -0.24, y: 1.12, z: -0.18, color: 'terracotta' },
            { shape: 'box', w: 0.56, h: 0.08, d: 0.52, x: 0.28, y: 1.54, z: 0.12, color: 'warm_wood' },
            { shape: 'sphere', r: 0.16, x: 0.28, y: 1.72, z: 0.12, color: 'ginkgo_gold' },
            { shape: 'sign', w: 0.85, h: 0.26, x: 0, y: 1.98, z: 0, color: 'deep_wood', text: '猫猫观察塔' },
          ],
        },
      ],
    },
  },
  {
    id: 'aero_hangar',
    name: '航模与机器人大厅',
    desc: '16×13m 宽敞工坊、实验玻璃隔断与长征迷你火箭展台',
    layout: {
      templateId: 'aero_lab',
      sizeTier: 'L',
      slogan: '空天报国 · 航模与机器人联合工坊',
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
        { id: 'ah_sign', type: 'club_sign', x: -2.4, z: -5.85, rot: 0, label: '北航飞行与机甲工坊' },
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
      slogan: '周末傍晚天台不插电 Live！',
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
    name: 'XL 社团公共大礼堂',
    hallOnly: true,
    desc: '20×16m 超大公共大厅：演讲舞台地台、书架知识库阅读角、咖啡打卡吧与讨论区',
    layout: {
      templateId: 'haitang_salon',
      sizeTier: 'XL',
      slogan: '欢迎来到社团大礼堂 · 书架可查知识库',
      shell: {
        wallStyle: 'sandstone',
        floorStyle: 'herringbone',
        windowStyle: 'classic_grid',
        backWallFeature: 'wainscot',
        gardenStyle: 'trees',
      },
      zones: [
        { id: 'z_stage', kind: 'platform', x: -4.4, z: -4.4, w: 6.4, d: 4.0, h: 0.32, color: 'warm_wood', steps: 'south' },
        { id: 'z_read', kind: 'rug', x: 4.8, z: -4.0, w: 5.6, d: 4.4, color: 'cream' },
        { id: 'z_lounge', kind: 'rug', x: -3.2, z: 3.4, w: 6.2, d: 4.2, color: 'sage_green' },
      ],
      partitions: [
        { id: 'p_div1', kind: 'wood_slats', x: 1.4, z: -4.2, len: 3.2, h: 2.55, rot: 1.571, color: 'deep_wood' },
        { id: 'p_div2', kind: 'glass_wall', x: 4.6, z: 1.2, len: 3.8, h: 2.35, rot: 0, color: 'slate_blue' },
      ],
      items: [
        { id: 'xl_board', type: 'blackboard', x: -4.4, z: -7.4, rot: 0, label: '社团公共大礼堂' },
        { id: 'xl_pod', type: 'podium', x: -4.4, z: -5.4, rot: 0 },
        { id: 'xl_flag', type: 'banner_flag', x: -8.2, z: -7.1, rot: 0 },
        { id: 'xl_shelf1', type: 'bookshelf', x: 4.2, z: -7.1, rot: 0, interact: { kind: 'knowledge_base', title: '📚 社团公共知识库' } },
        { id: 'xl_shelf2', type: 'bookshelf', x: 6.6, z: -7.1, rot: 0, interact: { kind: 'knowledge_base', title: '📚 社团公共知识库' } },
        { id: 'xl_bull', type: 'bulletin_board', x: -9.3, z: -0.6, rot: 1.571, interact: { kind: 'announcements', title: '📌 社团公告栏' } },
        { id: 'xl_bar', type: 'coffee_bar', x: 5.2, z: 4.2, rot: 0, interact: { kind: 'guestbook', title: '☕ 大厅打卡留言簿' } },
        { id: 'xl_sofa', type: 'sofa_l', x: -4.4, z: 3.2, rot: 0 },
        { id: 'xl_ct', type: 'coffee_table', x: -1.8, z: 3.6, rot: 0 },
        { id: 'xl_desk1', type: 'desk_set', x: 4.6, z: -3.2, rot: 0 },
        { id: 'xl_bean1', type: 'beanbag', x: 0.4, z: 4.8, rot: 0, color: 'ginkgo_gold' },
        { id: 'xl_plant1', type: 'potted_plant', x: 8.2, z: -5.6, rot: 0 },
        { id: 'xl_plant2', type: 'potted_plant', x: -8.0, z: 5.4, rot: 0 },
        { id: 'xl_lamp', type: 'study_lamp', x: -7.0, z: 3.0, rot: 0 },
      ],
      customProps: [
        {
          id: 'cp_hall_kiosk',
          name: '迎新导览牌',
          x: -0.6,
          z: -1.0,
          rot: 0,
          interact: { kind: 'room_portal', title: '🚪 社员小屋走廊' },
          parts: [
            { shape: 'box', w: 0.82, h: 0.14, d: 0.52, x: 0, y: 0.07, z: 0, color: 'deep_wood' },
            { shape: 'cyl', rTop: 0.05, rBot: 0.06, h: 1.35, x: 0, y: 0.78, z: 0, color: 'deep_wood' },
            { shape: 'sign', w: 1.24, h: 0.46, x: 0, y: 1.52, z: 0, color: 'buaa_blue', text: '社员小屋串门区' },
            { shape: 'sphere', r: 0.09, x: 0, y: 1.88, z: 0, color: 'ginkgo_gold', emissive: true },
          ],
        },
      ],
    },
  },
];

export const DECORATION_CATALOG = [
  { type: 'desk_set',       name: '校园课桌椅',   icon: '🪑' },
  { type: 'podium',         name: '木质讲台',     icon: '🎙️' },
  { type: 'blackboard',     name: '社团大黑板',   icon: '📋' },
  { type: 'club_sign',      name: '社团灯牌',     icon: '✨' },
  { type: 'bookshelf',      name: '实木书柜',     icon: '📚' },
  { type: 'bulletin_board', name: '蓝底公告栏',   icon: '📌' },
  { type: 'banner_flag',    name: '社团荣誉旗',   icon: '🚩' },
  { type: 'aero_workbench', name: '航模工作台',   icon: '🛠️' },
  { type: 'model_plane',    name: '北京一号航模', icon: '✈️' },
  { type: 'code_station',   name: '双屏代码站',   icon: '💻' },
  { type: 'server_rack',    name: '算力机柜',     icon: '🖥️' },
  { type: 'display_case',   name: '模型展示柜',   icon: '🏆' },
  { type: 'sofa_l',         name: 'L形布艺沙发',  icon: '🛋️' },
  { type: 'coffee_bar',     name: '海棠咖啡吧',   icon: '☕' },
  { type: 'coffee_table',   name: '原木矮茶几',   icon: '🍵' },
  { type: 'vinyl_player',   name: '黑胶唱片机',   icon: '🎵' },
  { type: 'beanbag',        name: '懒人豆袋',     icon: '🟣' },
  { type: 'study_lamp',     name: '暖光落地灯',   icon: '💡' },
  { type: 'easel',          name: '木质画架',     icon: '🎨' },
  { type: 'paint_cart',     name: '颜料推车',     icon: '🖌️' },
  { type: 'telescope',      name: '天文望远镜',   icon: '🔭' },
  { type: 'campus_bench',   name: '校园长木椅',   icon: '🪵' },
  { type: 'potted_plant',   name: '水彩绿植盆栽', icon: '🌿' },
  { type: 'flower_vase',    name: '鲜花花瓶',     icon: '🏺' },
  { type: 'flower_pot',     name: '鲜花花盆',     icon: '🌼' },
  { type: 'stage_deck',       name: '表演小舞台',   icon: '🎤' },
  { type: 'guitar_amp',       name: '吉他与音箱',   icon: '🎸' },
  { type: 'arcade_table',     name: '桌游棋牌桌',   icon: '🎲' },
  { type: 'cat_bed',          name: '社团猫窝垫',   icon: '🐱' },
  { type: 'long_table',       name: '多人长桌套装', icon: '🍽️' },
  { type: 'piano_upright',    name: '立式木质钢琴', icon: '🎹' },
  { type: 'cat_tree',         name: '多层实木猫爬架', icon: '🐾' },
  { type: 'cafe_umbrella',    name: '外摆遮阳伞桌', icon: '⛱️' },
  { type: 'projector_screen', name: '落地投影幕布', icon: '📽️' },
  { type: 'snack_cart',       name: '复古饮品小推车', icon: '🛒' },
  { type: 'bonsai_tree',      name: '室内景观树盆', icon: '🌳' },
  { type: 'street_lamp',      name: '复古校园路灯', icon: '💡' },
  { type: 'cozy_bed',         name: '原木温馨单人床', icon: '🛏️' },
  { type: 'wardrobe_chest',   name: '原木收纳衣柜', icon: '🚪' },
  { type: 'figure_showcase',  name: '手办玻璃展示柜', icon: '🎎' },
  { type: 'otaku_wall_shelf', name: '漫画海报书架', icon: '📚' },
  { type: 'geek_rig',         name: '三屏极客主机桌', icon: '🖥️' },
  { type: 'lab_bench',        name: '科研精密实验台', icon: '🔬' },
];

export function getTemplateById(id) {
  return CLASSROOM_TEMPLATES.find((t) => t.id === id)
    || CABIN_TEMPLATES.find((t) => t.id === id)
    || CLASSROOM_TEMPLATES[0];
}

// =========================================================================
// 通用几何/材质工具（每次切换场景自动收集待释放资源，零显存泄漏）
// =========================================================================
function createDisposalBag() {
  const geos = [];
  const mats = [];
  const texs = [];
  const matCache = new Map();
  const cozyTreeMatCache = new Map();
  return {
    trackGeo(g) { geos.push(g); return g; },
    trackMat(m) { mats.push(m); return m; },
    trackTex(t) { texs.push(t); return t; },
    cozyTreeMat(treeShared, species) {
      const k = String(species || 'huai');
      if (cozyTreeMatCache.has(k)) return cozyTreeMatCache.get(k);
      const m = createCozyTreeMaterial(treeShared, species);
      mats.push(m);
      cozyTreeMatCache.set(k, m);
      return m;
    },
    mat(hex, extra = {}) {
      const key = `${hex}_${extra.roughness ?? 0.86}_${extra.metalness ?? 0}_${extra.emissive ?? 0}_${extra.transparent ? extra.opacity : 1}_${extra.side ?? 0}`;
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
      for (const t of texs) try { t.dispose(); } catch {}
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
function batchStaticSubtree(targetRoot, bag, { skipNode = null } = {}) {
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

// 通用手绘木纹贴图（用于抬高地台、吧台、家具、门窗线脚，彻底告别纯色塑料方块！）
function makeWoodPlankTex(bag, hexInt = 0xc89b6e, { planks = 8, seed = 41 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return makeTextCanvasTexture(bag, 512, 512, (ctx, W, H) => {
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
      // 柔和木纤维长条笔触
      for (let k = 0; k < 14; k++) {
        const gy = y + 3 + rnd() * (rh - 6);
        const gx = rnd() * W * 0.7;
        const gw = 70 + rnd() * 220;
        const dark = rnd() > 0.42;
        ctx.fillStyle = dark ? 'rgba(58,36,18,0.065)' : 'rgba(255,244,224,0.065)';
        ctx.fillRect(gx, gy, gw, 1.5 + rnd() * 2.2);
      }
      // 错缝拼接端缝（柔和微暗，绝不刺眼）
      const jointX = ((r * 173 + 64) % (W - 60)) + 30;
      ctx.fillStyle = 'rgba(54,34,16,0.16)';
      ctx.fillRect(jointX, y + 1, 2, rh - 2);
      // 板间微细接缝 + 暖色微高光倒角
      ctx.fillStyle = 'rgba(54,34,16,0.20)';
      ctx.fillRect(0, y, W, 1.8);
      ctx.fillStyle = 'rgba(255,248,232,0.10)';
      ctx.fillRect(0, y + 2, W, 1.2);
    }
  }, { repeat: true });
}

// 柔和手绘织物/地毯/沙发肌理贴图
function makeFabricTex(bag, hexInt = 0x528096, { border = false, seed = 77 } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return makeTextCanvasTexture(bag, 256, 256, (ctx, W, H) => {
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    ctx.fillStyle = shiftRgb(R, G, B, 0);
    ctx.fillRect(0, 0, W, H);
    // 温润斜纹/亚麻手绘笔触
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,250,240,0.055)' : 'rgba(30,24,18,0.045)';
      ctx.fillRect(0, y, W, 2);
    }
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,242,0.06)' : 'rgba(28,24,20,0.05)';
      ctx.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 24, 2 + rnd() * 3);
    }
    if (border) {
      ctx.strokeStyle = shiftRgb(R, G, B, -28, -26, -24);
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, W - 16, H - 16);
      ctx.strokeStyle = 'rgba(255,248,236,0.26)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(18, 18, W - 36, H - 36);
    }
  }, { repeat: !border });
}

// 建筑墙面水彩肌理贴图（砂岩抹灰 / 清水混凝土 / 暖木护墙板 / 复古红砖 / 鼠尾草灰泥 / 白石）
function makeWallTexture(bag, wallStyle, hexInt) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return makeTextCanvasTexture(bag, 512, 512, (ctx, W, H) => {
    let s = (hexInt ^ 0x9e3779b9) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    // 自下而上极柔和的暖光墙面渐变（底部自然微沉，顶部透亮立体！）
    const grd = ctx.createLinearGradient(0, H, 0, 0);
    grd.addColorStop(0, shiftRgb(R, G, B, -12, -11, -9));
    grd.addColorStop(0.28, shiftRgb(R, G, B, -2, -2, -1));
    grd.addColorStop(1, shiftRgb(R, G, B, 9, 8, 6));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    if (wallStyle === 'brick_red') {
      const rows = 16;
      const rh = H / rows;
      const bw = W / 6;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= 6; c++) {
          const d = (rnd() - 0.5) * 18;
          ctx.fillStyle = shiftRgb(R, G, B, d, d * 0.78, d * 0.65);
          ctx.fillRect(c * bw + off + 2.5, r * rh + 2.5, bw - 5, rh - 5);
        }
      }
      // 柔和米白灰缝叠加
      ctx.fillStyle = 'rgba(235,226,210,0.22)';
      for (let r = 0; r < rows; r++) ctx.fillRect(0, r * rh, W, 2.2);
    } else if (wallStyle === 'modern_gray') {
      // 清水混凝土大板微缝 + 对拉螺栓孔点缀（致敬新主楼）
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(248,252,255,0.06)' : 'rgba(62,74,88,0.05)';
        ctx.beginPath();
        ctx.arc(rnd() * W, rnd() * H, 20 + rnd() * 44, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(72,84,98,0.14)';
      ctx.fillRect(0, H * 0.5, W, 2);
      for (const bx of [W * 0.25, W * 0.75]) {
        for (const by of [H * 0.25, H * 0.75]) {
          ctx.fillStyle = 'rgba(64,76,90,0.24)';
          ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else {
      // 水彩手绘抹灰柔和云团肌理（sandstone / warm_wood / rooftop_stone / sage_plaster）
      for (let i = 0; i < 72; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const rad = 18 + rnd() * 52;
        ctx.fillStyle = i % 2 ? 'rgba(255,250,240,0.065)' : 'rgba(92,82,68,0.045)';
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,248,236,0.05)' : 'rgba(76,68,58,0.035)';
        ctx.fillRect(rnd() * W, rnd() * H, 45 + rnd() * 90, 2 + rnd() * 3);
      }
    }
  }, { repeat: true });
}

// 悬浮微缩地台建筑切面土石肌理（拒绝光秃单色厚块！）
function makeSlabCrossTex(bag, hexInt, { strata = true } = {}) {
  const [R, G, B] = hexToRgbTuple(hexInt);
  return makeTextCanvasTexture(bag, 512, 128, (ctx, W, H) => {
    let s = (hexInt ^ 0x51f23) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, shiftRgb(R, G, B, 10));
    grd.addColorStop(0.55, shiftRgb(R, G, B, 0));
    grd.addColorStop(1, shiftRgb(R, G, B, -18));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    if (strata) {
      for (let i = 0; i < 6; i++) {
        const y = (i + 0.5) * (H / 6);
        ctx.fillStyle = i % 2 ? 'rgba(255,246,230,0.06)' : 'rgba(24,18,12,0.09)';
        ctx.fillRect(0, y, W, 4 + rnd() * 6);
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,246,232,0.08)' : 'rgba(24,18,14,0.11)';
        ctx.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 14, 2 + rnd() * 5);
      }
    }
  }, { repeat: true });
}

// 柔和地面-墙根/地台根部烘焙 Contact-AO 渐变阴影带（零开销立体接地感！）
function addContactAOStrip(parent, bag, w, d, x, y, z, rotY = 0, strength = 0.24) {
  const tex = makeTextCanvasTexture(bag, 16, 64, (ctx, W, H) => {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, `rgba(18, 28, 42, ${strength})`);
    grd.addColorStop(0.45, `rgba(18, 28, 42, ${(strength * 0.42).toFixed(3)})`);
    grd.addColorStop(1, 'rgba(18, 28, 42, 0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
  });
  if (!tex) return;
  const mat = bag.trackMat(new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  }));
  const geo = bag.trackGeo(new THREE.PlaneGeometry(w, d));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ';
  m.rotation.x = -Math.PI / 2;
  m.rotation.y = rotY;
  m.position.set(x, y, z);
  m.renderOrder = 2;
  parent.add(m);
}

function makeFloorTexture(bag, style) {
  if (style === 'oak_planks') return makeWoodPlankTex(bag, 0xc99f70, { planks: 10, seed: 101 });
  if (style === 'herringbone') return makeWoodPlankTex(bag, 0xd8b990, { planks: 12, seed: 202 });
  if (style === 'rooftop_deck') return makeWoodPlankTex(bag, 0xb88c62, { planks: 12, seed: 303 });
  return makeTextCanvasTexture(bag, 512, 512, (ctx, W, H) => {
    let s = 8811;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    if (style === 'plaza_stone') {
      // 严守 美术规范.md #416/#426：无缝哑光浅米花岗岩，细腻矿点云纹无刺眼砖缝
      ctx.fillStyle = '#dad3c4';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 72; i++) {
        const r = 24 + rnd() * 48;
        ctx.fillStyle = i % 2 ? 'rgba(255,250,240,0.09)' : 'rgba(148,140,128,0.07)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,252,244,0.14)' : 'rgba(122,116,106,0.10)';
        ctx.fillRect(rnd() * W, rnd() * H, 2.5, 2.5);
      }
    } else if (style === 'aero_concrete') {
      // 严守 美术规范.md #426：建筑微水泥 / 细水磨石地坪，零方格瓷砖缝
      ctx.fillStyle = '#c4cbd2';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 64; i++) {
        const r = 28 + rnd() * 54;
        ctx.fillStyle = i % 2 ? 'rgba(244,248,252,0.085)' : 'rgba(116,128,142,0.065)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(248,252,255,0.16)' : 'rgba(102,114,128,0.11)';
        ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 2, 2 + rnd() * 2);
      }
    } else if (style === 'street_asphalt') {
      // 北航学院路哑光灰青柏油路面（无反光油腻感，带柔和骨料颗粒与温润日晒层次）
      ctx.fillStyle = '#5c646d';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 84; i++) {
        const r = 20 + rnd() * 44;
        ctx.fillStyle = i % 2 ? 'rgba(130,140,152,0.085)' : 'rgba(54,60,68,0.09)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(218,224,230,0.12)' : 'rgba(42,48,54,0.14)';
        ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 2, 2 + rnd() * 2);
      }
    } else if (style === 'grass_park') {
      // 北航绿园阳光水彩草坪（柔和黄绿/翠绿叠刷，自然小草簇）
      ctx.fillStyle = '#85b266';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 76; i++) {
        const r = 24 + rnd() * 52;
        ctx.fillStyle = i % 2 ? 'rgba(166,204,116,0.14)' : 'rgba(92,142,76,0.11)';
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 160; i++) {
        const x = rnd() * W, y = rnd() * H;
        ctx.fillStyle = i % 2 ? 'rgba(192,222,132,0.22)' : 'rgba(72,118,62,0.18)';
        ctx.fillRect(x, y, 2.5, 6);
      }
    } else {
      // tatami_warm：温润编织蔺草榻榻米 + 深棕织布滚边
      ctx.fillStyle = '#dbd0aa';
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? 'rgba(176,162,118,0.14)' : 'rgba(255,250,234,0.10)';
        ctx.fillRect(0, y, W, 3);
      }
      for (let x = 0; x < W; x += 18) {
        ctx.fillStyle = 'rgba(162,148,108,0.06)';
        ctx.fillRect(x, 0, 2, H);
      }
      ctx.strokeStyle = 'rgba(108,92,66,0.28)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }
  }, { repeat: true });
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

// 统一悬浮立体微缩地台底座（建筑剖面石土纹理 + 精致压顶与阴影展示托座）
function addDioramaBaseSlab(parent, bag, w, d, topY = 0.08, thickness = 1.85) {
  const capH = 0.24;
  const midH = thickness * 0.54;
  const botH = thickness - capH - midH;
  const capTex = makeSlabCrossTex(bag, 0xd4cec2, { strata: false });
  const earthTex = makeSlabCrossTex(bag, 0x7b6a58, { strata: true });
  if (capTex) capTex.repeat.set(Math.max(2, Math.round(w / 6)), 1);
  if (earthTex) earthTex.repeat.set(Math.max(2, Math.round(w / 5)), 1);
  const capM = capTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: capTex, roughness: 0.85, metalness: 0 }))
    : bag.mat(0xcfc9be, { roughness: 0.86 });
  const earthM = earthTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: earthTex, roughness: 0.92, metalness: 0 }))
    : bag.mat(0x786958, { roughness: 0.92 });
  const trimM = bag.mat(0x3a424d, { roughness: 0.86 });
  const plinthM = bag.mat(0x233344, { roughness: 0.88 });

  // 顶沿石板厚度层（带外挑微阴影唇边）
  bag.box(parent, w + 0.24, capH, d + 0.24, capM, 0, topY - capH * 0.5, 0, 0, 0, 0, true, true);
  bag.box(parent, w + 0.14, 0.05, d + 0.14, trimM, 0, topY - capH - 0.02, 0, 0, 0, 0, false, true);
  // 中层建筑切面土石厚壁
  bag.box(parent, w + 0.06, midH, d + 0.06, earthM, 0, topY - capH - midH * 0.5, 0, 0, 0, 0, true, true);
  // 精致暗线腰槽
  bag.box(parent, w + 0.12, 0.10, d + 0.12, trimM, 0, topY - capH - midH, 0, 0, 0, 0, false, true);
  // 底层深青灰展示基座
  bag.box(parent, w - 0.12, botH, d - 0.12, plinthM, 0, topY - capH - midH - botH * 0.5, 0, 0, 0, 0, true, true);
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
        icon: '🪑',
        short: '坐下',
        title: '🪑 广场石座（点击坐下）',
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

  const clubTitle = clubInfo?.name || '北航社团教室';
  const slogan = item.label || clubInfo?.roomLayout?.slogan || clubInfo?.tagline || '欢迎来到我们的虚拟社团空间';

  switch (item.type) {
    case 'blackboard': {
      bag.box(g, 4.6, 1.65, 0.12, woodDk, 0, 1.95, 0);
      const tex = makeTextCanvasTexture(bag, 512, 184, (ctx, W, H) => {
        ctx.fillStyle = '#244738';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 3;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.fillStyle = '#f8f5e6';
        ctx.font = 'bold 40px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(clubTitle.slice(0, 14), W / 2, 66);
        ctx.fillStyle = '#cde8d8';
        ctx.font = '22px "Microsoft YaHei", sans-serif';
        ctx.fillText(slogan.slice(0, 26), W / 2, 126);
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
        ctx.fillStyle = '#f2fbff';
        ctx.font = 'bold 40px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${clubInfo?.icon || '🏛️'} ${clubTitle.slice(0, 13)}`, W / 2, 58);
        ctx.fillStyle = '#9fe2fa';
        ctx.font = '22px "Microsoft YaHei", sans-serif';
        ctx.fillText(slogan.slice(0, 26), W / 2, 112);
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
      // 双人校园课桌 + 2 把靠背椅
      bag.box(g, 2.2, 0.1, 0.8, woodM, 0, 0.76, 0);
      bag.box(g, 2.05, 0.24, 0.65, woodDk, 0, 0.6, 0);
      for (const lx of [-0.98, 0.98]) {
        for (const lz of [-0.32, 0.32]) bag.box(g, 0.08, 0.74, 0.08, darkM, lx, 0.37, lz);
      }
      for (const cx of [-0.55, 0.55]) {
        bag.box(g, 0.5, 0.07, 0.44, woodM, cx, 0.44, 0.62);
        bag.box(g, 0.48, 0.34, 0.07, woodM, cx, 0.68, 0.82);
        bag.box(g, 0.06, 0.44, 0.06, darkM, cx - 0.2, 0.22, 0.46);
        bag.box(g, 0.06, 0.44, 0.06, darkM, cx + 0.2, 0.22, 0.46);
        bag.box(g, 0.06, 0.74, 0.06, darkM, cx - 0.2, 0.37, 0.82);
        bag.box(g, 0.06, 0.74, 0.06, darkM, cx + 0.2, 0.37, 0.82);
      }
      // 桌上书本小细节
      bag.box(g, 0.32, 0.06, 0.24, blueM, -0.5, 0.84, -0.05, 0, 0.15, 0);
      bag.box(g, 0.28, 0.05, 0.22, bag.mat(0xe8a842), 0.48, 0.835, 0.04, 0, -0.1, 0);
      colRadius = { hw: 1.15, hd: 0.72 };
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
      // 双层原木倒角矮茶几（木纹台面 + 下层书报格 + 木托盘茶具 + 摊开画册）
      bag.box(g, 1.58, 0.08, 0.96, woodM, 0, 0.46, 0);
      bag.box(g, 1.34, 0.05, 0.72, woodDk, 0, 0.18, 0);
      for (const lx of [-0.66, 0.66]) for (const lz of [-0.36, 0.36]) bag.cyl(g, 0.042, 0.032, 0.45, 6, woodDk, lx, 0.225, lz);
      // 木托盘 + 陶瓷茶壶与双杯
      bag.box(g, 0.58, 0.03, 0.40, woodDk, -0.32, 0.515, 0.06);
      bag.cyl(g, 0.11, 0.13, 0.16, 10, whiteM, -0.42, 0.61, 0.04);
      bag.cyl(g, 0.06, 0.05, 0.09, 8, bag.mat(0x7ca296), -0.18, 0.575, 0.12);
      bag.cyl(g, 0.06, 0.05, 0.09, 8, bag.mat(0xe0986c), -0.18, 0.575, -0.04);
      // 翻开的彩绘杂志
      bag.box(g, 0.44, 0.035, 0.30, whiteM, 0.34, 0.52, -0.06, 0, 0.22, 0);
      bag.box(g, 0.18, 0.04, 0.22, bag.mat(0xe0aa48), 0.24, 0.525, -0.08, 0, 0.22, 0);
      colRadius = { hw: 0.84, hd: 0.54 };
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
      bag.cyl(g, 0.22, 0.26, 0.06, 10, brassM, 0, 0.03, 0);
      bag.cyl(g, 0.032, 0.038, 1.76, 8, darkM, 0, 0.91, 0);
      bag.cyl(g, 0.19, 0.34, 0.36, 12, bag.mat(0xffebd0, { roughness: 0.90, emissive: 0xffce74, emissiveIntensity: 0.56 }), 0, 1.85, 0);
      bag.cyl(g, 0.20, 0.20, 0.03, 12, brassM, 0, 2.03, 0);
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
      // 四角暖光串灯立柱 + 清晰水平灯线与悬挂暖金灯珠（按当前地块 S/M/L 尺寸自适应！）
      const sx = +(roomW * 0.5 - 0.9).toFixed(2);
      const szN = +(-(roomD * 0.5 - 0.9)).toFixed(2);
      const szS = +(roomD * 0.5 - 1.1).toFixed(2);
      const corners = [[-sx, szN], [sx, szN], [-sx, szS], [sx, szS]];
      for (const [px, pz] of corners) {
        bag.cyl(g, 0.045, 0.055, 3.35, 6, darkM, px, 1.675, pz);
      }
      bag.box(g, sx * 2, 0.04, 0.04, darkM, 0, 3.28, szN, 0, 0, 0, false, false);
      bag.box(g, sx * 2, 0.04, 0.04, darkM, 0, 3.28, szS, 0, 0, 0, false, false);
      const bulbM = bag.mat(0xfff0b2, { emissive: 0xffd268, emissiveIntensity: 0.72 });
      const bGeo = bag.trackGeo(new THREE.OctahedronGeometry(0.10, 0));
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        for (const zSpan of [szN, szS]) {
          const m = new THREE.Mesh(bGeo, bulbM);
          m.position.set(-sx + t * (sx * 2), 3.16, zSpan);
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
        ctx.fillRect(0, 0, W, 62);
        ctx.fillStyle = '#f6fbff';
        ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(clubTitle.slice(0, 14), 24, 32);
        ctx.fillStyle = '#2d4459';
        ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
        ctx.fillText(slogan.slice(0, 22), 26, 102);
        // 简约图表与要点示意块
        const bars = [0.68, 0.92, 0.56, 0.84];
        const bCols = ['#4c98c8', '#dfa944', '#6ea87a', '#d98496'];
        for (let i = 0; i < bars.length; i++) {
          const bh = Math.round(bars[i] * 110);
          ctx.fillStyle = bCols[i];
          ctx.fillRect(36 + i * 54, 258 - bh, 34, bh);
        }
        ctx.fillStyle = '#6c7c8c';
        ctx.fillRect(272, 138, 200, 14);
        ctx.fillRect(272, 170, 168, 14);
        ctx.fillRect(272, 202, 186, 14);
        ctx.fillRect(272, 234, 140, 14);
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
      // 原木风温馨单人床（实木栅格床头 + 柔软床垫 + 暖色织物盖被 + 双抱枕 + 原木床头柜与暖光小台灯）
      const bedWood = bag.woodMat(0xc49462, 0.84);
      const bedWoodDk = bag.woodMat(0x8a5e38, 0.86);
      const sheetM = bag.fabricMat(0xf4ede0, 0.94);
      const quiltHex = item.color ? resolveCampusColorInt(item.color, 0xd8a87e) : 0xd8a87e;
      const quiltM = bag.fabricMat(quiltHex, 0.94);
      const pil1M = bag.fabricMat(0xf8f3ea, 0.95);
      const pil2M = bag.fabricMat(0xc98268, 0.94);
      const lampShadeM = bag.mat(0xfff1d2, { roughness: 0.55, emissive: 0xffd27a, emissiveIntensity: 0.72, noPixelShade: true });

      // 床架四角实木腿 + 主框架 + 栅格床头板
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.98, 0.98]) {
          bag.box(g, 0.09, 0.28, 0.09, bedWoodDk, lx, 0.14, lz);
        }
      }
      bag.box(g, 1.38, 0.18, 2.08, bedWood, 0, 0.29, 0);
      // 床头立柱 + 顶横梁 + 竖栅条
      bag.box(g, 0.09, 1.02, 0.10, bedWoodDk, -0.64, 0.51, -1.01);
      bag.box(g, 0.09, 1.02, 0.10, bedWoodDk,  0.64, 0.51, -1.01);
      bag.box(g, 1.38, 0.12, 0.10, bedWood, 0, 0.96, -1.01);
      for (let i = -3; i <= 3; i++) {
        bag.box(g, 0.07, 0.58, 0.05, bedWood, i * 0.17, 0.62, -1.01);
      }
      // 柔和床垫 + 下半折叠暖被 + 翻折被边
      bag.box(g, 1.28, 0.20, 1.94, sheetM, 0, 0.46, 0.02);
      bag.box(g, 1.33, 0.23, 1.30, quiltM, 0, 0.49, 0.34);
      bag.box(g, 1.34, 0.07, 0.22, sheetM, 0, 0.61, -0.24);
      // 双软枕头（轻微仰角）
      bag.box(g, 0.56, 0.15, 0.36, pil1M, -0.24, 0.63, -0.68, 0.18, 0.05, 0);
      bag.box(g, 0.44, 0.14, 0.32, pil2M,  0.30, 0.62, -0.64, 0.22, -0.10, 0);
      // 左侧迷你床头柜 + 暖光布艺小台灯 + 睡前书本
      const nx = -0.96;
      const nz = -0.76;
      bag.box(g, 0.44, 0.48, 0.42, bedWood, nx, 0.24, nz);
      bag.box(g, 0.48, 0.05, 0.46, bedWoodDk, nx, 0.49, nz);
      bag.box(g, 0.34, 0.15, 0.03, bedWoodDk, nx, 0.33, nz + 0.21);
      bag.cyl(g, 0.02, 0.02, 0.04, 6, brassM, nx, 0.33, nz + 0.23, Math.PI / 2, 0, 0);
      bag.cyl(g, 0.05, 0.07, 0.16, 8, brassM, nx - 0.06, 0.60, nz - 0.04);
      bag.cyl(g, 0.11, 0.15, 0.20, 10, lampShadeM, nx - 0.06, 0.76, nz - 0.04, 0, 0, 0, false, false);
      bag.box(g, 0.18, 0.03, 0.24, bag.mat(0x5288a8), nx + 0.10, 0.53, nz + 0.08, 0, 0.22, 0);
      colRadius = { hw: 1.05, hd: 1.12 };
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
      // 支架与中屏
      bag.box(g, 0.08, 0.34, 0.06, frameIron, -0.14, 0.96, -0.26);
      bag.box(g, 0.76, 0.44, 0.05, frameIron, -0.14, 1.16, -0.22);
      bag.box(g, 0.70, 0.38, 0.06, scrMid, -0.14, 1.16, -0.21, 0, 0, 0, false, false);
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

// 社团空间走廊传送门廊（独立外挑在东侧剖面边缘，绝不与任何室内家具/地台重叠！）
function addRoomPortalDoor(group, bag, W, D, roomKind = 'hall', roomCount = 0) {
  const pz = Math.min(2.1, +(D * 0.16).toFixed(2));
  const px = +(W * 0.5 + 0.42).toFixed(2);
  const g = new THREE.Group();
  g.position.set(px, 0, pz);
  const isCabin = roomKind === 'cabin';
  const interact = isCabin
    ? { kind: 'return_hall', icon: '🏛️', short: '回大厅', title: '🚪 返回公共活动大厅', accent: '#3d98cc' }
    : { kind: 'room_portal', icon: '🚪', short: roomCount > 0 ? `串门(${roomCount})` : '串门走廊', title: `🚪 社员小屋走廊 (${roomCount}间)`, accent: '#4e9c74' };
  g.userData.vcInteract = interact;
  g.userData.vcPortalDoor = true;

  const stoneM = bag.mat(0xdfd8ca, { roughness: 0.86 });
  const earthM = bag.mat(0x8e6f52, { roughness: 0.94 });
  const woodM = bag.mat(0x6e4a2e, { roughness: 0.82 });
  const woodLt = bag.mat(0x9a6c44, { roughness: 0.84 });
  const brassM = bag.mat(0xd8ad52, { roughness: 0.46, metalness: 0.28 });
  const matM = bag.mat(isCabin ? 0x4e7aa0 : 0x5c9270, { roughness: 0.94 });
  const glowM = bag.mat(isCabin ? 0xc8ebff : 0xd2f5dc, {
    emissive: isCabin ? 0x62b8e8 : 0x56c68a,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.36,
    noPixelShade: true,
  });
  const lanternM = bag.mat(0xfff1c4, { emissive: 0xffce6b, emissiveIntensity: 0.9 });

  // 外挑微型玄关石台（与主地台底厚严格齐平，箱庭剖面浑然一体）
  const deckMat = isCabin ? bag.woodMat(0xba8b5c, 0.84) : stoneM;
  bag.box(g, 0.96, 0.18, 2.02, deckMat, 0.08, 0.02, 0);
  bag.box(g, 0.88, 1.56, 1.90, earthM, 0.08, -0.85, 0, 0, 0, 0, false, true);

  if (isCabin) {
    // 私人小屋：温馨公寓原木入户门（暖棕编织欢迎门垫 + 奶油实木门框 + 半开原木门扇带黄铜球形门把手 + 暖光小壁灯 + 小信箱）
    const doorCreamM = bag.mat(0xf2eadc, { roughness: 0.84 });
    const homeWoodM = bag.woodMat(0xb67e4c, 0.82);
    const homeWoodDk = bag.woodMat(0x7c5230, 0.84);
    const welcomeMatM = bag.fabricMat(0xc97b54, 0.94);
    const matTrimM = bag.fabricMat(0xf0e4ce, 0.95);
    const warmGlassM = bag.mat(0xfff0cc, { emissive: 0xffcc70, emissiveIntensity: 0.42, transparent: true, opacity: 0.65, noPixelShade: true });

    // 编织入户欢迎门垫
    bag.box(g, 0.58, 0.026, 1.06, matTrimM, -0.10, 0.123, 0, 0, 0, 0, false, true);
    bag.box(g, 0.48, 0.032, 0.92, welcomeMatM, -0.10, 0.126, 0, 0, 0, 0, false, true);

    // 精致实木入户门框（高 2.14m，低矮温馨家用尺度）
    const dH = 2.14;
    for (const sz of [-0.66, 0.66]) {
      bag.box(g, 0.18, dH, 0.16, doorCreamM, 0.16, 0.11 + dH * 0.5, sz);
    }
    bag.box(g, 0.22, 0.18, 1.52, doorCreamM, 0.16, 0.11 + dH, 0);
    bag.box(g, 0.34, 0.07, 1.66, homeWoodDk, 0.16, 0.11 + dH + 0.12, 0);
    // 门顶磨砂透光气窗
    bag.box(g, 0.05, 0.24, 1.14, warmGlassM, 0.16, 0.11 + dH - 0.16, 0, 0, 0, 0, false, false);

    // 半掩微开的原木入户门扇（向东微开 32°，带实木雕框与黄铜圆门把手）
    const leaf = new THREE.Group();
    leaf.position.set(0.18, 0.11, -0.57);
    leaf.rotation.y = 0.54;
    bag.box(leaf, 0.07, 1.84, 1.12, homeWoodM, 0, 0.92, 0.56);
    bag.box(leaf, 0.09, 0.64, 0.82, homeWoodDk, 0, 1.32, 0.56);
    bag.box(leaf, 0.09, 0.56, 0.82, homeWoodDk, 0, 0.52, 0.56);
    bag.cyl(leaf, 0.045, 0.045, 0.12, 8, brassM, -0.05, 0.92, 0.98, 0, 0, Math.PI / 2);
    g.add(leaf);

    // 门侧暖光圆球壁灯 + 迷你家用信箱
    bag.box(g, 0.08, 0.14, 0.08, homeWoodDk, 0.04, 1.72, 0.66);
    const porchLamp = new THREE.Mesh(bag.trackGeo(new THREE.IcosahedronGeometry(0.10, 1)), lanternM);
    porchLamp.position.set(-0.04, 1.72, 0.66);
    g.add(porchLamp);
    bag.box(g, 0.12, 0.24, 0.18, bag.mat(0x52829c), 0.14, 1.28, -0.82);

    addInteractBadgeSprite(g, bag, interact, dH + 0.55);
  } else {
    // 公共活动大厅：踏脚门垫 + 原木拱形走廊传送门框
    bag.box(g, 0.56, 0.03, 1.12, matM, -0.10, 0.125, 0, 0, 0, 0, false, true);
    const dH = 2.24;
    for (const sz of [-0.74, 0.74]) {
      bag.box(g, 0.24, 0.16, 0.24, stoneM, 0.16, 0.19, sz);
      bag.box(g, 0.18, dH, 0.18, woodM, 0.16, 0.11 + dH * 0.5, sz);
      bag.box(g, 0.22, 0.06, 0.22, woodLt, 0.16, 0.11 + dH - 0.18, sz);
    }
    bag.box(g, 0.28, 0.20, 1.82, woodM, 0.16, 0.11 + dH, 0);
    bag.box(g, 0.38, 0.08, 1.98, woodLt, 0.16, 0.11 + dH + 0.13, 0);
    bag.box(g, 0.04, dH - 0.18, 1.32, glowM, 0.18, 0.11 + (dH - 0.14) * 0.5, 0, 0, 0, 0, false, false);
    bag.cyl(g, 0.02, 0.02, 0.16, 6, woodM, 0.02, 0.11 + dH - 0.14, 0);
    bag.cyl(g, 0.09, 0.07, 0.16, 8, lanternM, 0.02, 0.11 + dH - 0.26, 0, 0, 0, 0, false, false);
    bag.cyl(g, 0.11, 0.11, 0.03, 8, brassM, 0.02, 0.11 + dH - 0.18, 0);
    addInteractBadgeSprite(g, bag, interact, dH + 0.68);
  }
  group.add(g);

  return {
    id: isCabin ? '__portal_return_hall' : '__portal_corridor',
    kind: interact.kind,
    title: interact.title,
    icon: interact.icon,
    short: interact.short,
    x: px - 0.35,
    y: 0.11,
    z: pz,
    radius: 2.15,
    mesh: g,
  };
}

// 模板默认建筑外壳映射（向后兼容未指定 shell 的旧社团；模板仅作快捷预设，地块可随时切纯室外/室内）
const TEMPLATE_DEFAULT_SHELL = {
  buaa_classic:     { spaceMode: 'indoor',   wallStyle: 'sandstone',     floorStyle: 'oak_planks',     windowStyle: 'classic_grid',  backWallFeature: 'wainscot',     gardenStyle: 'trees' },
  aero_lab:         { spaceMode: 'indoor',   wallStyle: 'modern_gray',   floorStyle: 'aero_concrete',  windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe',  gardenStyle: 'trees' },
  haitang_salon:    { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'herringbone',    windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'trees' },
  starlight_studio: { spaceMode: 'indoor',   wallStyle: 'rooftop_stone', floorStyle: 'rooftop_deck',   windowStyle: 'open_terrace',  backWallFeature: 'none',         gardenStyle: 'flowers' },
  campus_street:    { spaceMode: 'open_air', wallStyle: 'sandstone',     floorStyle: 'street_asphalt', windowStyle: 'solid',         backWallFeature: 'none',         gardenStyle: 'trees' },
  // 个人小屋 4 套专属温馨主题外壳
  cozy_wood_home:   { spaceMode: 'indoor',   wallStyle: 'warm_wood',     floorStyle: 'herringbone',    windowStyle: 'wood_full',     backWallFeature: 'wood_slats',   gardenStyle: 'flowers' },
  research_lab:     { spaceMode: 'indoor',   wallStyle: 'modern_gray',   floorStyle: 'aero_concrete',  windowStyle: 'curtain_glass', backWallFeature: 'blue_stripe',  gardenStyle: 'minimal' },
  geek_station:     { spaceMode: 'indoor',   wallStyle: 'brick_red',     floorStyle: 'oak_planks',     windowStyle: 'classic_grid',  backWallFeature: 'wood_slats',   gardenStyle: 'trees' },
  otaku_room:       { spaceMode: 'indoor',   wallStyle: 'sandstone',     floorStyle: 'tatami_warm',    windowStyle: 'wood_full',     backWallFeature: 'gallery_rail', gardenStyle: 'flowers' },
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
  extraNeg = 0, extraPos = 0, windows = [],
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

  const validWins = (windows || [])
    .map((w) => {
      const ww = Math.max(0.85, Math.min(5.2, Number(w.width ?? w.w) || 2.0));
      const pos = Math.max(-span * 0.5 + ww * 0.5 + 0.18, Math.min(span * 0.5 - ww * 0.5 - 0.18, Number(w.pos) || 0));
      const wy0 = Math.max(0.28, Math.min(wallH - 1.1, Number(w.y) || 1.05));
      const wh = Math.max(0.8, Math.min(wallH - wy0 - 0.22, Number(w.height ?? w.h) || 2.0));
      return { ...w, u0: pos - ww * 0.5, u1: pos + ww * 0.5, y0: wy0, y1: wy0 + wh, ww, wh, pos };
    })
    .sort((a, b) => a.u0 - b.u0);

  let cursor = start;
  let winIdx = 0;
  for (const w of validWins) {
    if (w.u0 < cursor + 0.04) continue;
    // 窗前实体墙柱 + 窗下槛墙 + 窗上过梁
    addSlab(cursor, w.u0, 0, wallH);
    addSlab(w.u0, w.u1, 0, w.y0);
    addSlab(w.u0, w.u1, w.y1, wallH);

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
        ctx.fillText('✦ 自由编辑立面 · 欢迎留言 ✦', CW / 2, CH * 0.72);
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
    let iconTxt = '🌱';
    let accent = '#58b468';
    let showBadge = false;
    if (p.stage === 'blooming') {
      iconTxt = p.canSteal ? '🧤' : (p.flowerIcon || '🌻');
      shortTxt = p.canSteal ? '可偷' : (p.canHarvest ? '可采' : '盛开');
      accent = p.canSteal ? '#e88a38' : '#e6b83e';
      showBadge = Boolean(p.canSteal || p.canHarvest);
    } else if (p.stage === 'seedling' || p.stage === 'budding') {
      iconTxt = '💧';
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
    icon: petData ? (petData.species === 'dog' ? '🐶' : '🐱') : '🐾',
    short: petData ? petData.name.slice(0, 5) : '领养宠物',
    title: petData ? `${petData.speciesIcon || '🐾'} ${petData.name}` : '🐾 领养宠物',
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
  const effectiveClubInfo = opts.roomTitle
    ? { ...(clubInfo || {}), name: opts.roomTitle }
    : (clubInfo || {});
  const tpl = getTemplateById(templateId);
  const tier = getRoomSizeTier(roomLayout?.sizeTier || (isCabin ? 'XS' : 'M'));
  const bag = createDisposalBag();
  const group = new THREE.Group();
  const colliders = [];
  const interactables = [];

  const W = tier.w;
  const D = tier.d;
  const defShell = TEMPLATE_DEFAULT_SHELL[tpl.id] || (isCabin ? TEMPLATE_DEFAULT_SHELL.cozy_wood_home : TEMPLATE_DEFAULT_SHELL.buaa_classic);
  const sh = { ...defShell, ...(roomLayout?.shell || {}) };
  const isOpenAir = sh.spaceMode === 'open_air';
  const isTerrace = sh.windowStyle === 'open_terrace';
  const H = isTerrace
    ? (isCabin ? 3.05 : 3.20)
    : (isCabin ? (tier.id === 'XS' ? 3.24 : (tier.id === 'S' ? 3.40 : 3.55)) : 4.35);

  // 公共大厅升级为「室内活动大厅 + 室外阳光庭院花圃」双区域悬浮箱庭；个人小屋改为「紧凑居家卧室/工作室 + 左侧温馨木质小阳台」
  const hasYard = roomKind === 'hall';
  const YARD_D = hasYard ? 5.2 : 0.0;
  const GARDEN_W = isCabin ? 1.48 : 3.4;
  const SLAB_W = W + GARDEN_W + 0.5;
  const SLAB_D = D + YARD_D + 0.6;
  const slabGrp = new THREE.Group();
  slabGrp.position.set(-GARDEN_W * 0.5, 0, YARD_D * 0.5);
  addDioramaBaseSlab(slabGrp, bag, SLAB_W, SLAB_D, 0.08, isCabin ? 1.35 : 1.75);
  group.add(slabGrp);
  if (isCabin) {
    // 个人小屋左侧窗外：温馨木质阳光小阳台（防腐木地板 + 奶油矮栏杆 + 花箱绿植，告别大校园草坪感）
    const balcDeckM = bag.woodMat(0xb88b5a, 0.85);
    const balcRailM = bag.mat(0xefe8da, { roughness: 0.84 });
    const balcPostM = bag.woodMat(0x8a603c, 0.86);
    const bxCenter = -W / 2 - GARDEN_W * 0.5 - 0.16;
    const bxOuter = -W / 2 - GARDEN_W - 0.06;
    bag.box(group, GARDEN_W + 0.04, 0.06, D + 0.12, balcDeckM, bxCenter, 0.08, 0, 0, 0, 0, false, true);
    // 阳台外沿低矮围栏（高 0.78m，保持俯视角清爽通透）
    bag.box(group, 0.07, 0.07, D + 0.06, balcPostM, bxOuter, 0.82, 0);
    bag.box(group, 0.05, 0.05, D + 0.04, balcRailM, bxOuter, 0.24, 0);
    bag.box(group, GARDEN_W, 0.07, 0.07, balcPostM, bxCenter, 0.82, -D / 2 - 0.02);
    bag.box(group, GARDEN_W, 0.07, 0.07, balcPostM, bxCenter, 0.82,  D / 2 + 0.02);
    const balN = Math.max(5, Math.round(D * 1.1));
    for (let i = 0; i <= balN; i++) {
      const bz = -D / 2 + (i / balN) * D;
      const isCorner = i === 0 || i === balN;
      bag.box(group, isCorner ? 0.09 : 0.045, 0.74, isCorner ? 0.09 : 0.045, isCorner ? balcPostM : balcRailM, bxOuter, 0.45, bz);
    }
    for (const sz of [-D / 2 - 0.02, D / 2 + 0.02]) {
      bag.box(group, 0.045, 0.74, 0.045, balcRailM, bxCenter, 0.45, sz);
    }
  } else {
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

  // 地板纹理
  const fTex = makeFloorTexture(bag, sh.floorStyle || defShell.floorStyle);
  if (fTex) {
    fTex.wrapS = fTex.wrapT = THREE.RepeatWrapping;
    fTex.repeat.set(Math.max(3, Math.round(W / 3.5)), Math.max(3, Math.round(D / 3.5)));
  }
  const floorMat = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fTex,
    roughness: 0.86,
    metalness: 0.0,
  }));
  bag.box(group, W, 0.06, D, floorMat, 0, 0.08, 0, 0, 0, 0, false, true);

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
    modern_gray: CAMPUS_PALETTE.wallLightGray,
    warm_wood: 0xefe7d8,
    rooftop_stone: 0xece6da,
    brick_red: 0xc27b62,
    sage_plaster: 0xc5d3c3,
  };
  const wallHex = sh.wallColor
    ? resolveCampusColorInt(sh.wallColor, wallHexByStyle[sh.wallStyle] || CAMPUS_PALETTE.wallSandstone)
    : (wallHexByStyle[sh.wallStyle] || CAMPUS_PALETTE.wallSandstone);
  const wTex = makeWallTexture(bag, sh.wallStyle || defShell.wallStyle, wallHex);
  if (wTex) wTex.repeat.set(Math.max(2, Math.round(W / 4.2)), 1);
  const wallM = wTex
    ? bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: wTex, roughness: 0.87, metalness: 0 }))
    : bag.mat(wallHex, { roughness: 0.87 });
  const accentHex = sh.accentColor
    ? resolveCampusColorInt(sh.accentColor, 0x2878b8)
    : (/^#[0-9a-fA-F]{6}$/.test(clubInfo?.accent || '') ? parseInt(clubInfo.accent.slice(1), 16) : 0x2878b8);
  const accentLineM = bag.mat(accentHex, { roughness: 0.78 });
  const skirtM = sh.wallStyle === 'modern_gray' ? slateM : (isTerrace ? copeM : slatDkM);

  const allCustomWins = Array.isArray(sh.windows) ? sh.windows : [];
  const backWins = allCustomWins.filter((w) => w && w.wall === 'back_wall');
  const leftWins = allCustomWins.filter((w) => w && w.wall === 'left_wall');

  const addWindowSillPlant = (wx, wy, wz, variant = 0) => {
    const potM = bag.mat(variant % 2 ? 0xc87452 : 0xe4dcc8, { roughness: 0.88 });
    bag.cyl(group, 0.11, 0.08, 0.16, 8, potM, wx, wy + 0.08, wz);
    const leafGeo = bag.trackGeo(new THREE.IcosahedronGeometry(0.13, 1));
    const lm = new THREE.Mesh(leafGeo, bag.mat(variant % 2 ? 0x569a5c : 0x68ab58, { roughness: 0.88 }));
    lm.position.set(wx, wy + 0.22, wz);
    lm.scale.set(1.0, 0.9, 1.0);
    lm.castShadow = true;
    lm.receiveShadow = false;
    group.add(lm);
  };

  // 供室内后墙壁灯与室外/室内拱门灯球共用（必须在 !isOpenAir 之前声明，避免纯室外使用 arch_frame 报错！）
  const sconceGlow = bag.mat(0xffefc4, { emissive: 0xffce70, emissiveIntensity: 0.82 });

  // 后墙与左墙建筑体（纯室外模式 spaceMode === 'open_air' 完全去除墙体与吊顶，改为校园林荫街道/公园矮路缘与路灯！）
  if (!isOpenAir) {
  // 后墙主体（Z = -D/2；支持自定义实穿窗洞剖分！）+ 实木/石材踢脚线 + 双层顶沿线脚 + 转角壁柱
  if (backWins.length > 0) {
    buildSlicedWall({
      parent: group, bag, axis: 'x', span: W, wallH: H, wallT,
      fixedCenter: -D / 2 - wallT / 2, extraNeg: 0.22, extraPos: 0.18,
      windows: backWins, wallM, frameM, whiteM, slatM, slatDkM, glassM, addWindowSillPlant,
    });
  } else {
    bag.box(group, W + 0.40, H, wallT, wallM, -0.02, H / 2, -D / 2 - wallT / 2);
  }
  bag.box(group, W + 0.08, 0.16, 0.07, skirtM, 0, 0.19, -D / 2 + 0.035);
  bag.box(group, W + 0.12, 0.04, 0.09, whiteM, 0, 0.28, -D / 2 + 0.04, 0, 0, 0, false, true);
  const topCapM = sh.wallStyle === 'modern_gray' ? slateM : (sh.wallStyle === 'warm_wood' ? slatM : (isTerrace ? copeM : whiteM));
  bag.box(group, W + 0.50, 0.12, 0.46, topCapM, 0, H - 0.02, -D / 2 - wallT / 2);
  bag.box(group, W + 0.56, 0.18, 0.56, topCapM, 0, H + 0.12, -D / 2 - wallT / 2);
  bag.box(group, 0.22, H, 0.22, topCapM, -W / 2 + 0.05, H / 2, -D / 2 + 0.05);
  bag.box(group, 0.20, H, 0.20, topCapM,  W / 2 + 0.02, H / 2, -D / 2 - 0.08);

  // 墙根柔和 Contact-AO 烘焙阴影带（消除墙与地面的塑料拼接感！）
  addContactAOStrip(group, bag, W, 0.78, 0, 0.114, -D / 2 + 0.39, 0, 0.24);
  addContactAOStrip(group, bag, D, 0.72, -W / 2 + 0.36, 0.114, 0, Math.PI / 2, 0.22);

  // 后墙装饰特征 + 精致暖光壁灯（自动避让后墙自定义窗洞）
  const backWinHolesAtY = (yLow, yHigh) => backWins
    .filter((w) => (Number(w.y) || 1.05) < yHigh && ((Number(w.y) || 1.05) + (Number(w.height ?? w.h) || 2.0)) > yLow)
    .map((w) => [Number(w.pos) - (Number(w.width ?? w.w) || 2.0) * 0.5 - 0.12, Number(w.pos) + (Number(w.width ?? w.w) || 2.0) * 0.5 + 0.12]);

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
    const holes = backWinHolesAtY(0.25, H - 0.25);
    let idxS = 0;
    for (let sx = -(W * 0.5 - 0.45); sx <= (W * 0.5 - 0.45); sx += 0.34) {
      if (!holes.some(([a, b]) => sx >= a && sx <= b)) {
        bag.box(group, 0.12, H - 0.52, 0.09, idxS % 3 === 0 ? slatAltM : slatM, sx, H / 2 + 0.02, -D / 2 + 0.045);
      }
      idxS++;
    }
    bag.box(group, W, 0.10, 0.12, slatDkM, 0, H - 0.22, -D / 2 + 0.06);
  } else if (sh.backWallFeature === 'gallery_rail') {
    const holesTop = backWinHolesAtY(2.45, 2.66);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.2, W / 2 - 0.2, holesTop)) {
      bag.box(group, b - a, 0.10, 0.12, slatM, (a + b) * 0.5, 2.55, -D / 2 + 0.06);
    }
    const holesBot = backWinHolesAtY(1.08, 1.24);
    for (const [a, b] of segmentsOutside(-W / 2 + 0.2, W / 2 - 0.2, holesBot)) {
      bag.box(group, b - a, 0.07, 0.05, accentLineM, (a + b) * 0.5, 1.15, -D / 2 + 0.03);
    }
  }

  // 后墙双侧精致暖光壁灯（自动避让自定义后墙窗洞；个人小屋随层高自动压低，营造床头/居家柔和氛围）
  const sconceY = Math.min(H - 0.58, isTerrace ? 2.55 : (isCabin ? 2.48 : 3.45));
  const sconceHoles = backWinHolesAtY(sconceY - 0.28, sconceY + 0.28);
  for (const sx of [-(W * 0.38), W * 0.38]) {
    if (sconceHoles.some(([a, b]) => sx >= a - 0.12 && sx <= b + 0.12)) continue;
    bag.box(group, 0.14, 0.22, 0.06, frameM, sx, sconceY, -D / 2 + 0.04);
    bag.cyl(group, 0.08, 0.13, 0.18, 8, brassM, sx, sconceY + 0.02, -D / 2 + 0.14);
    bag.cyl(group, 0.06, 0.06, 0.12, 8, sconceGlow, sx, sconceY - 0.06, -D / 2 + 0.14, 0, 0, 0, false, false);
  }

  // 左墙踢脚线 + 自定义/模板窗洞与窗台绿植
  bag.box(group, 0.07, 0.16, D + 0.08, skirtM, -W / 2 + 0.035, 0.19, 0);

  if (sh.customWindows || leftWins.length > 0 || sh.windowStyle === 'solid') {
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

  // 个人小屋居家细节：左侧窗框上方实木窗帘杆 + 双侧垂坠亚麻布艺窗帘 + 束带（立即呈现私人卧室/家居温暖感）
  if (isCabin && !isTerrace && sh.windowStyle !== 'solid' && leftWins.length === 0) {
    const curtainHexMap = {
      cozy_wood_home: 0xf2e8d6,
      research_lab:   0xdbe4ec,
      geek_station:   0x9c9288,
      otaku_room:     0xf4dfe5,
    };
    const curtainM = bag.fabricMat(curtainHexMap[tpl.id] || 0xf0e6d6, 0.95);
    const tieM = bag.fabricMat(0xc89a6a, 0.94);
    const rodY = H - 0.30;
    const rodX = -W / 2 + 0.13;
    const rodLen = Math.max(2.6, D - 0.55);
    bag.cyl(group, 0.022, 0.022, rodLen, 8, slatDkM, rodX, rodY, 0, Math.PI / 2, 0, 0);
    bag.cyl(group, 0.044, 0.044, 0.06, 8, brassM, rodX, rodY, -rodLen * 0.5 - 0.03, Math.PI / 2, 0, 0);
    bag.cyl(group, 0.044, 0.044, 0.06, 8, brassM, rodX, rodY,  rodLen * 0.5 + 0.03, Math.PI / 2, 0, 0);
    const curtH = Math.max(1.5, rodY - 0.32);
    const curtCy = 0.32 + curtH * 0.5;
    for (const side of [-1, 1]) {
      const cz = side * (rodLen * 0.5 - 0.28);
      // 三道立体布艺褶皱（柔化窗边，零穿模）
      bag.box(group, 0.09, curtH, 0.22, curtainM, rodX, curtCy, cz - 0.14 * side);
      bag.box(group, 0.11, curtH, 0.22, curtainM, rodX + 0.02, curtCy, cz);
      bag.box(group, 0.09, curtH, 0.20, curtainM, rodX, curtCy, cz + 0.13 * side);
      // 中部窗帘束带
      bag.box(group, 0.13, 0.08, 0.54, tieM, rodX + 0.01, 1.18, cz);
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

  // 左侧窗外庭院景观（个人小屋为紧凑木质小阳台花箱与盆栽；公共大厅为宽阔校园花境与乔木）
  if (isCabin) {
    const balcX = -W / 2 - GARDEN_W * 0.5 - 0.16;
    const planW = 0.52;
    const planLen = Math.min(1.65, D * 0.25);
    const fb1 = addCampusFlowerBed(group, bag, balcX - 0.12, -D * 0.25, planW, planLen, 71);
    fb1.position.y = 0.09;
    const fb2 = addCampusFlowerBed(group, bag, balcX - 0.12,  D * 0.25, planW, planLen, 83);
    fb2.position.y = 0.09;
    // 中央一盆居家小绿植盆栽
    bag.cyl(group, 0.22, 0.16, 0.30, 8, bag.mat(0xc87452, { roughness: 0.86 }), balcX - 0.06, 0.25, 0);
    addCozyTree(group, bag, treeShared, 'shrub', balcX - 0.06, 0.38, 0, 0.38, 1.1, 419);
  } else {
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
  const zones = Array.isArray(roomLayout?.zones) && roomLayout.zones.length > 0
    ? roomLayout.zones.slice(0, 8)
    : (Array.isArray(tpl.defaultZones) && !roomLayout?.zones ? tpl.defaultZones.slice(0, 8) : []);
  const platforms = [];
  for (const z of zones) {
    const zCol = resolveCampusColorInt(z.color, z.kind === 'rug' ? 0xe6d4bc : 0xc89b6e);
    if (z.kind === 'platform') {
      const ph = Math.max(0.16, Math.min(0.50, Number(z.h) || 0.30));
      const [pr, pg, pb] = hexToRgbTuple(zCol);
      const isWarmWood = (pr - pb) > 18;
      const pTex = isWarmWood
        ? makeWoodPlankTex(bag, zCol, { planks: 8, seed: 611 + Math.round((z.x + z.z) * 11) })
        : makeWallTexture(bag, 'modern_gray', zCol);
      if (pTex) pTex.repeat.set(Math.max(1, Math.round(z.w / 2.2)), Math.max(1, Math.round(z.d / 2.2)));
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

      // 精细木工实体楼梯台阶（带两侧木帮板 stringers + 每级微挑踏步鼻沿 nosing！）
      const stepN = ph >= 0.30 ? 3 : 2;
      const stepSide = z.steps || 'south';
      const stepSpan = Math.min(stepSide === 'east' || stepSide === 'west' ? z.d * 0.52 : z.w * 0.52, 2.2);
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
    || zones.length > 0
    || partitions.length > 0;
  const items = hasAnyCustom
    ? (Array.isArray(roomLayout?.items) ? roomLayout.items : [])
    : tpl.defaultItems;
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
      const vIco = vessel === 'pot' ? '🌼' : '🏺';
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
      } else if (seatSpots.length) {
        const isPiano = it.type === 'piano_upright';
        const seatInteract = {
          kind: 'seat_spot',
          itemId: it.id,
          seatType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          seats: seatSpots,
          icon: isPiano ? '🎹' : '🪑',
          short: isPiano ? '弹钢琴' : '坐下',
          title: isPiano ? '🎹 点击坐下弹钢琴' : '🪑 点击坐在这里',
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
          icon: '🎸',
          short: '表演',
          title: '🎸 上台表演 / 跳舞',
        };
        meshGrp.userData.vcInteract = stageInteract;
        interactables.push({
          id: it.id,
          ...stageInteract,
          y: iy,
          radius: 2.3,
          mesh: meshGrp,
        });
      } else if (['vinyl_player', 'easel', 'telescope', 'cat_bed', 'cat_tree', 'blackboard', 'podium', 'aero_workbench', 'model_plane', 'display_case', 'coffee_table', 'study_lamp', 'street_lamp'].includes(it.type)) {
        const propInteract = {
          kind: 'prop_fun',
          itemId: it.id,
          propType: it.type,
          x: it.x || 0,
          z: it.z || 0,
          rot: it.rot || 0,
          icon: '✨',
          short: '互动',
          title: '✨ 点击互动',
        };
        meshGrp.userData.vcInteract = propInteract;
        interactables.push({
          id: it.id,
          ...propInteract,
          y: iy,
          radius: 2.1,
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

  // 东侧空间传送门廊（公共大厅 → 串门走廊 / 社员小屋 → 返回大厅）
  const portalTarget = addRoomPortalDoor(group, bag, W, D, roomKind, roomCount);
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
      icon: '🪑',
      short: '坐下',
      title: '🪑 庭院休闲长椅（点击坐下）',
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
    skipNode: (o) => o === decoGroup || Boolean(o.userData?.vcInteract || o.userData?.vcDecoId),
  });
  applyCampusPixelShading(group);

  const bMaxX = +(W * 0.5 - 0.65).toFixed(2);
  const bMaxZ = +(D * 0.5 - 0.7).toFixed(2);
  const walkMaxZ = hasYard ? +(D * 0.5 + YARD_D - 0.65).toFixed(2) : bMaxZ;
  const effCamBaseH = hasYard ? +(tier.camBaseH * 1.18).toFixed(2) : tier.camBaseH;
  const effCamMinW = hasYard ? +(tier.camMinW * 1.14).toFixed(2) : tier.camMinW;

  return {
    group,
    decoGroup,
    decoMeshes,
    interactables,
    roomKind,
    templateId: tpl.id,
    sizeTier: tier.id,
    spaceMode: isOpenAir ? 'open_air' : 'indoor',
    yardMeta,
    roomDims: { w: W, d: D, h: H, camBaseH: effCamBaseH, camMinW: effCamMinW, camTargetX: isCabin ? -0.25 : -0.9, camTargetZ: hasYard ? 1.55 : -0.15 },
    getFloorY,
    items: items.map((x) => ({ ...x, ...(x.interact ? { interact: { ...x.interact } } : {}) })),
    customProps: customProps.map((x) => ({ ...x, ...(x.interact ? { interact: { ...x.interact } } : {}), parts: (x.parts || []).map((p) => ({ ...p })) })),
    bounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: walkMaxZ },
    indoorBounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: bMaxZ },
    colliders,
    spawnPoint: { x: 0.4, z: +(D * 0.5 - 1.45).toFixed(2) },
    roamAnchors: [
      { x: -bMaxX * 0.5, z:  bMaxZ * 0.55 }, { x:  bMaxX * 0.5, z:  bMaxZ * 0.55 },
      { x:  0.0,         z:  bMaxZ * 0.16 }, { x: -bMaxX * 0.45, z: -bMaxZ * 0.36 },
      { x:  bMaxX * 0.48, z: -bMaxZ * 0.36 }, { x:  0.2,         z: -bMaxZ * 0.44 },
      { x: -bMaxX * 0.2, z:  bMaxZ * 0.55 }, { x:  bMaxX * 0.32, z:  bMaxZ * 0.14 },
    ],
    dispose: () => bag.dispose(),
  };
}
