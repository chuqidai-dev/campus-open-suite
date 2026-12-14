/**
 * 《猫鼠校园 · BUAA CAT & MOUSE》核心静态配置
 * - 双经典模式：经典猫鼠·泡泡营救 (classic) + 变猫狂欢·感染追逐 (infection)
 * - 阵营参数：猫（追捕者 / 猫皇）vs 鼠（躲藏与营救者 / 鼠王爆发）
 * - 饮料机系统：6 款校园常驻属性饮品（1:1 对齐 campus-vending.js 6 色瓶身）+ 2 款金光空投超级特饮
 * - 趣味北航 MVP 勋章评价体系
 */

export const CATMOUSE_MODES = {
  classic: {
    id: 'classic',
    name: '经典猫鼠 · 泡泡营救',
    shortName: '泡泡营救',
    enName: 'CLASSIC RESCUE',
    desc: '抓入泡泡 · 队友拍破',
    hideSec: 15,
    roundSec: 180,
    finaleSec: 45,
    bubbleExpireSec: 35,
    maxCapturesPerMouse: 2,
    rescueSec: 2.0,
    rescueBoostSec: 2.8,
    catRatio: { 6: 2, 10: 3 },
  },
  infection: {
    id: 'infection',
    name: '变猫狂欢 · 感染追逐',
    shortName: '变猫狂欢',
    enName: 'CAT INFECTION',
    desc: '被抓变猫 · 撑到终场',
    hideSec: 12,
    roundSec: 160,
    finaleSec: 40,
    infectDelaySec: 2.4,
    lastMiceThreshold: { 6: 1, 10: 2 },
    catRatio: { 6: 1, 10: 1 },
  },
};

export const MODE_LIST = ['classic', 'infection'];

export const MATCH_SIZES = [
  { id: 6, label: '6 人', classicTag: '2猫 4鼠', infectionTag: '1猫 5鼠' },
  { id: 10, label: '10 人', classicTag: '3猫 7鼠', infectionTag: '1猫 9鼠' },
];

export const AI_DIFFICULTIES = {
  recruit: {
    id: 'recruit',
    label: '休闲',
    senseRange: 20,
    reactionSec: 0.42,
    moveSpeedMul: 0.90,
    skillChance: 0.38,
    drinkDesire: 0.45,
    rescueChance: 0.65,
    pounceAccuracy: 0.68,
  },
  veteran: {
    id: 'veteran',
    label: '标准',
    senseRange: 27,
    reactionSec: 0.24,
    moveSpeedMul: 1.00,
    skillChance: 0.72,
    drinkDesire: 0.78,
    rescueChance: 0.85,
    pounceAccuracy: 0.86,
  },
  radiant: {
    id: 'radiant',
    label: '困难',
    senseRange: 34,
    reactionSec: 0.14,
    moveSpeedMul: 1.07,
    skillChance: 0.92,
    drinkDesire: 0.94,
    rescueChance: 0.96,
    pounceAccuracy: 0.96,
  },
};

export const ROLE_CONFIG = {
  cat: {
    id: 'cat',
    name: '大橘猫',
    shortName: '猫',
    teamName: '猫猫追捕队',
    accent: '#ff9d3b',
    accentSoft: 'rgba(255, 157, 59, 0.22)',
    ringHex: 0xff9d3b,
    baseSpeed: 7.35,
    walkSpeed: 4.20,
    crouchSpeed: 3.85,
    jumpSpeed: 7.45,
    pounceRange: 2.55,
    pounceAngleCos: 0.34,
    pounceCd: 0.65,
    missStunSec: 0.52,
    sonarCd: 13.0,
    sonarDur: 3.0,
    dashCd: 11.0,
    dashSpeed: 15.8,
    dashDur: 0.36,
    alphaSpeedMul: 1.07,
    alphaPounceRange: 2.75,
  },
  mouse: {
    id: 'mouse',
    name: '干饭鼠',
    shortName: '鼠',
    teamName: '鼠鼠逃生队',
    accent: '#42e0a4',
    accentSoft: 'rgba(66, 224, 164, 0.22)',
    ringHex: 0x42e0a4,
    baseSpeed: 6.15,
    walkSpeed: 3.40,
    crouchSpeed: 3.20,
    jumpSpeed: 6.95,
    evadeCd: 12.0,
    dashSpeed: 16.5,
    dashDur: 0.28,
    tauntCd: 8.0,
    rescueRange: 2.65,
    mouseKingSpeedMul: 1.12,
    mouseKingDrinkMul: 1.25,
    heartbeatRange: 20.0,
  },
};

export const TEAM_META = {
  cat: ROLE_CONFIG.cat,
  mouse: ROLE_CONFIG.mouse,
};

/**
 * 校园自动贩卖机规则常量
 * - 日常自助：6 台实景宿舍贩卖机均可按 F 刷校园卡取 1 瓶随机基础饮品揣进兜里
 * - 定时空投：每 35s（终局 20s）全图随机 1 台机器亮金光柱掉落 2~3 瓶超级特饮（无视个人冷却）
 */
export const VENDING_RULES = {
  personalCdSec: 22,
  machineCdSec: 18,
  interactDist: 2.9,
  pickupDist: 1.75,
  airdropIdleSec: 27,
  airdropWarnSec: 8,
  finaleIdleSec: 14,
  finaleWarnSec: 6,
};

/**
 * 6 款校园常驻属性饮品（颜色 1:1 匹配 campus-vending.js 橱窗瓶身）+ 2 款金光空投超级特饮
 */
export const DRINK_CATALOG = {
  speed: {
    id: 'speed',
    tier: 'normal',
    name: '闪电运动水',
    shortName: '闪电运动水',
    badge: '疾跑',
    icon: '',
    colorHex: '#52c8f2',
    meshHex: 0x3696e4,
    emissiveHex: 0x104372,
    durationSec: 8.5,
    speedMul: 1.34,
    immuneSlow: true,
    summary: '移速 +34%，免疫减速',
    catDesc: '移速 +34%，免疫减速',
    mouseDesc: '移速 +34%，免疫减速',
  },
  invis: {
    id: 'invis',
    tier: 'normal',
    name: '隐形苏打',
    shortName: '隐形苏打',
    badge: '隐身',
    icon: '',
    colorHex: '#9beeff',
    meshHex: 0xaef2ff,
    emissiveHex: 0x2a768e,
    durationSec: 7.5,
    nearRevealDist: 2.5,
    breakOnAction: true,
    summary: '隐身 7.5s，动作或贴脸显形',
    catDesc: '隐身 7.5s，扑抓显形',
    mouseDesc: '隐身 7.5s，救人显形',
  },
  jump: {
    id: 'jump',
    tier: 'normal',
    name: '维C弹跳汁',
    shortName: '维C弹跳汁',
    badge: '高跳',
    icon: '',
    colorHex: '#e6a856',
    meshHex: 0xf0962c,
    emissiveHex: 0x5c3008,
    durationSec: 10.0,
    jumpMul: 1.72,
    speedMul: 1.07,
    summary: '跳高 ×1.72，可上车顶',
    catDesc: '跳高 ×1.72，可上车顶',
    mouseDesc: '跳高 ×1.72，可上车顶',
  },
  size: {
    id: 'size',
    tier: 'normal',
    name: '变身奶茶',
    shortName: '变身奶茶',
    badge: '体型',
    icon: '',
    colorHex: '#e6c999',
    meshHex: 0xe6c999,
    emissiveHex: 0x4f3e24,
    durationSec: 9.5,
    mouseScale: 0.56,
    mouseSpeedMul: 1.10,
    catScale: 1.24,
    catPounceMul: 1.42,
    summary: '鼠 缩小隐蔽 / 猫 扑抓 +42%',
    catDesc: '体型增大，扑抓 +42%',
    mouseDesc: '缩小隐蔽，移速 +10%',
  },
  radar: {
    id: 'radar',
    tier: 'normal',
    name: '雷达可乐',
    shortName: '雷达可乐',
    badge: '声呐',
    icon: '',
    colorHex: '#e06c75',
    meshHex: 0xe24a42,
    emissiveHex: 0x581410,
    durationSec: 6.5,
    scanRadius: 52.0,
    summary: '52m 两轮声呐穿墙标位',
    catDesc: '52m 声呐穿墙标位',
    mouseDesc: '52m 声呐标出猫位',
  },
  trick: {
    id: 'trick',
    tier: 'normal',
    name: '青苹果汽水',
    shortName: '青苹果汽水',
    badge: '战术',
    icon: '',
    colorHex: '#52d69a',
    meshHex: 0x3ac46e,
    emissiveHex: 0x104c24,
    durationSec: 6.0,
    summary: '鼠 浓雾+假影 / 猫 减速果冻',
    catDesc: '前方生成减速果冻区',
    mouseDesc: '浓雾并放出奔跑假影',
  },
  shield_gold: {
    id: 'shield_gold',
    tier: 'airdrop',
    name: '航天金特调',
    shortName: '航天金特调',
    badge: '空投',
    icon: '',
    colorHex: '#e6c268',
    meshHex: 0xf6c84c,
    emissiveHex: 0x6b4b08,
    durationSec: 10.5,
    mouseSpeedMul: 1.25,
    catSpeedMul: 1.18,
    summary: '鼠 护盾反震 / 猫 全图扫描+减冷却',
    catDesc: '移速 +18%，全图扫描',
    mouseDesc: '移速 +25%，护盾弹开猫',
  },
  disguise_rainbow: {
    id: 'disguise_rainbow',
    tier: 'airdrop',
    name: '奇幻盲盒饮',
    shortName: '奇幻盲盒饮',
    badge: '空投',
    icon: '',
    colorHex: '#b996f2',
    meshHex: 0xd48cff,
    emissiveHex: 0x532078,
    durationSec: 12.0,
    catSpeedMul: 1.34,
    summary: '鼠 静止伪装道具 / 猫 极速无硬直',
    catDesc: '移速 +34%，扑空无硬直',
    mouseDesc: '静止伪装成校园道具',
  },
};

export const NORMAL_DRINK_IDS = ['speed', 'invis', 'jump', 'size', 'radar', 'trick'];
export const AIRDROP_DRINK_IDS = ['shield_gold', 'disguise_rainbow'];
export const ALL_DRINK_IDS = [...NORMAL_DRINK_IDS, ...AIRDROP_DRINK_IDS];

export const DISGUISE_PROPS = [
  { id: 'bush', name: '草坪方块灌木' },
  { id: 'bin', name: '校园分类垃圾桶' },
  { id: 'box', name: '宿舍快递纸箱' },
];

export const CAT_OUTFIT_IDS = [0, 3, 6, 8, 12];
export const MOUSE_OUTFIT_IDS = [1, 2, 4, 5, 7, 9, 10, 11];

export const BOT_NAMES_CAT = ['大橘巡逻·AI', '三花学长·AI', '狸花捕手·AI', '奶牛猫·AI', '布偶喵·AI'];
export const BOT_NAMES_MOUSE = ['学二干饭鼠·AI', '银杏鼠·AI', '知行卷鼠·AI', '早八鼠·AI', '夜宵鼠·AI', '绿园鼠·AI', '航模鼠·AI', '奶茶鼠·AI', '单车鼠·AI'];

export const TAUNT_LINES_MOUSE = ['来抓我呀~', '略略略 >_<', '我在草丛哟！', '先喝口奶茶~', '溜猫大师在此！'];
export const TAUNT_LINES_CAT = ['喵呜！站住！', '小老鼠别跑~', '发现目标喵！', '让我贴贴！'];

// 兼容旧导入别名
export const SHOOTER_MODES = CATMOUSE_MODES;
export const AGENTS = {
  cat_orange: { id: 'cat_orange', name: '大橘猫', accent: '#ff9d3b', outfitId: 3 },
  mouse_mint: { id: 'mouse_mint', name: '干饭鼠', accent: '#42e0a4', outfitId: 2 },
};
export const AGENT_LIST = Object.keys(AGENTS);
export const WEAPONS = {};
export const WEAPON_LIST = [];
export const ARMOR_ITEMS = {};
export const ECONOMY_CONFIG = { startCreds: 0, maxCreds: 0 };
