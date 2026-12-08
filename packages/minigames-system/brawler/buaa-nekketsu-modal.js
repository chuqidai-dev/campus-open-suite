/**
 * 北航热血大运动会 · HD-2D 青石玻璃风「实景集结休息室 + 房间聊天 + 三模块整备」大厅 & 手机横屏双区手柄
 *
 * 布局结构（严格遵循房间社交与整备动线）：
 * - 手机端进入自动横屏（Orientation Lock + 竖屏容器 90° 横置与摇杆向量重映射）
 * - 左侧主区（57%）：
 * 1. 沉浸式北航 HD-2D 赛前集结舞台（随所选模式实时切换北航实景背景、舞台聚光灯、最多 4 人同台、头顶实时聊天气泡、脚下 ID + 王者段位、空位脉冲等待与点击邀请好友/周围的人）
 * 2. 房间实时聊天面板（系统入房播报、快捷喊话词条、自由打字回车发送、队友互动回应气泡）
 * - 右侧整备区（43%，三大独立模块自上而下）：
 * 模块一【选择模式】：5 个紧凑方块（4 单项 + 铁人四项，图案+名称，选中彩色点亮并切换左侧赛场实景预览）
 * 模块二【属性 · 加点 · 大招 三合一构筑框】：4预存+2自定义方案 + 流派标签与紧凑核心属性 + 精简4行潜能加点（含每点含义）+ 框内底部折叠式单框必杀大招（拉开选招，选中即收回）
 * 模块三【右下角独立最终出口】：房间就绪提示 + 右下角醒目「▶ 开始游戏」主按钮
*/
import {
  CPU_RIVAL_POOL,
  DEFAULT_PRESETS,
  GUEST_RANK_INFO,
  SPECIAL_SKILLS,
  SPECIAL_SKILL_LIST,
  STAT_BUDGET,
  STAT_MAX,
  STAT_MIN,
  computeArchetypeInfo,
  computeDerivedStats,
  computeRankInfo,
  getSkillCooldownSec,
  isSpecialAllowedInEvent,
  normalizeStats,
} from './buaa-pvp-config.js';
import { BuaaNekketsuGame } from './buaa-game-engine.js';
import { drawBuaaPortrait2D } from './buaa-renderer-2d.js';
import { getExternalAtlasState } from './nekketsu-sprite-rig.js';
import { getSkillIconSvg } from './buaa-skill-icons.js';
import { preloadModeHd2dBgs } from './buaa-hd2d-bgs.js';
import * as THREE from '../../../vendor/three/build/three.module.js';
import { createPixelHuman3D, applyPixelHumanOutfit } from '../../avatar-studio/src/character.js';
// Optional flight plugin hook (excluded from open-source suite)
const BEIJING1_ROUTES = [{ id: 'disabled', name: 'N/A', shortName: 'N/A', tag: '', tagColor: '#666', stars: '', distanceKm: '', peakAltM: 0, windLabel: '', summary: '', waypoints: [] }];
const BEIJING1_ATTR_META = [];
const getBeijing1RouteById = () => BEIJING1_ROUTES[0];
const loadBeijing1Career = () => ({ flights: [] });
const computeBeijing1PilotProfile = () => ({ totalFlights: 0, successCount: 0, completionRate: 0, avgTotal100: 0, bestTotal100: 0, avgAttrs: {}, routeBest: {}, rank: { color: '#cd8c5c', bg: '#282018', tierId: 'bronze' } });
const gradeForAttrScore = () => 'C';
const createShowcaseBeijing1 = () => ({ group: new THREE.Group(), update() {} });

// 仿王者航空飞行段位飞翼徽章 SVG（青铜→王者 7 阶，与热血段位徽章同源一体化）
function getBj1RankBadgeSvg(rank, size = 34) {
  const c = rank?.color || '#cd8c5c';
  const bg = rank?.bg || '#282018';
  const isKing = rank?.tierId === 'king';
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M2 16 L12 13 L14 18 L5 22 Z M38 16 L28 13 L26 18 L35 22 Z" fill="${c}" opacity="0.86"/>
    <path d="M5 23 L13 20 L14 24 L8 27 Z M35 23 L27 20 L26 24 L32 27 Z" fill="${c}" opacity="0.58"/>
    <polygon points="20,5 30,11 28,26 20,35 12,26 10,11" fill="${bg}" stroke="${c}" stroke-width="2.1"/>
    <polygon points="20,9 26.5,13 25,24 20,30.5 15,24 13.5,13" fill="${c}" fill-opacity="0.22"/>
    ${isKing
      ? `<polygon points="13,10 16,4 20,8 24,4 27,10" fill="#ffdf6b" stroke="#5a3208" stroke-width="1"/>`
      : `<polygon points="20,12 22.1,17.2 27.6,17.6 23.3,21.2 24.7,26.6 20,23.6 15.3,26.6 16.7,21.2 12.4,17.6 17.9,17.2" fill="${c}"/>`}
  </svg>`;
}

// 仿王者五维能力雷达图 SVG（平稳 / 领航 / 接地 / 规程 / 操控）
function buildBj1RadarSvg(avgAttrs, totalFlights = 0) {
  const cx = 92, cy = 84, maxR = 54;
  const keys = BEIJING1_ATTR_META;
  const ptAt = (idx, ratio) => {
    const a = -Math.PI * 0.5 + (idx * Math.PI * 2) / keys.length;
    return [+(cx + Math.cos(a) * maxR * ratio).toFixed(1), +(cy + Math.sin(a) * maxR * ratio).toFixed(1)];
  };
  const rings = [0.33, 0.66, 1.0].map((r) => {
    const pts = keys.map((_, i) => ptAt(i, r).join(',')).join(' ');
    return `<polygon points="${pts}" fill="${r === 1 ? 'rgba(18,52,72,0.34)' : 'none'}" stroke="rgba(148,214,240,${r === 1 ? '0.42' : '0.20'})" stroke-width="${r === 1 ? '1.2' : '0.85'}"/>`;
  }).join('');
  const spokes = keys.map((_, i) => {
    const [x, y] = ptAt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(148,214,240,0.22)" stroke-width="0.9"/>`;
  }).join('');

  const vals = keys.map((k) => {
    const raw = totalFlights > 0 ? Number(avgAttrs?.[k.key] || 0) : 14;
    return Math.max(0.14, Math.min(1, raw / 100));
  });
  const dataPts = vals.map((r, i) => ptAt(i, r).join(',')).join(' ');
  const dots = vals.map((r, i) => {
    const [x, y] = ptAt(i, r);
    return `<circle cx="${x}" cy="${y}" r="3.2" fill="${keys[i].color}" stroke="#06141e" stroke-width="1.2"/>`;
  }).join('');

  const labels = keys.map((k, i) => {
    const [lx, ly] = ptAt(i, 1.28);
    const val = totalFlights > 0 ? Math.round(avgAttrs?.[k.key] || 0) : '—';
    const anchor = Math.abs(lx - cx) < 10 ? 'middle' : (lx < cx ? 'end' : 'start');
    return `<text x="${lx}" y="${ly - 1}" text-anchor="${anchor}" dominant-baseline="middle" fill="#dcf4ff" font-size="10.5" font-weight="800" font-family="Microsoft YaHei, sans-serif">${k.label}</text>
      <text x="${lx}" y="${ly + 10}" text-anchor="${anchor}" dominant-baseline="middle" fill="${k.color}" font-size="9.5" font-weight="900" font-family="Consolas, sans-serif">${val}</text>`;
  }).join('');

  return `<svg viewBox="0 0 184 168" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bj1RadarGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5ce1ff" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="#ffd458" stop-opacity="0.34"/>
      </linearGradient>
    </defs>
    ${rings}
    ${spokes}
    <polygon points="${dataPts}" fill="url(#bj1RadarGrad)" stroke="#7ce8ff" stroke-width="1.8" stroke-linejoin="round"/>
    ${dots}
    ${labels}
  </svg>`;
}

function formatBj1Date(ts) {
  try {
    const d = new Date(ts || Date.now());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi}`;
  } catch {
    return '刚刚';
  }
}

function formatBj1Dur(sec) {
  const s = Math.max(1, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}分${String(s % 60).padStart(2, '0')}秒`;
}

// 生成纯矢量航线预览 SVG（用于「北京1号」单人试飞大厅大预览图与 4 条航线缩略卡）
function buildBj1RouteSvg(route, w = 220, h = 152, detailed = true) {
  const wps = route?.waypoints || [];
  let minX = -220, maxX = 220, minZ = -1860, maxZ = 340;
  for (const wp of wps) {
    if (wp.x < minX) minX = wp.x;
    if (wp.x > maxX) maxX = wp.x;
    if (wp.z < minZ) minZ = wp.z;
    if (wp.z > maxZ) maxZ = wp.z;
  }
  const padW = 280;
  minX -= padW; maxX += padW; minZ -= padW; maxZ += padW;
  const spanX = Math.max(400, maxX - minX);
  const spanZ = Math.max(400, maxZ - minZ);
  const pad = detailed ? 14 : 6;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = pad + ((w - pad * 2) - spanX * scale) * 0.5;
  const oy = pad + ((h - pad * 2) - spanZ * scale) * 0.5;
  const mx = (x) => +(ox + (x - minX) * scale).toFixed(1);
  const my = (z) => +(oy + (z - minZ) * scale).toFixed(1);

  const pts = [[mx(0), my(205)], ...wps.map((wp) => [mx(wp.x), my(wp.z)]), [mx(0), my(205)]];
  const poly = pts.map(([x, y]) => `${x},${y}`).join(' ');
  const rx = mx(0), rwyS = my(280), rwyN = my(-1820);

  const dots = wps.map((wp, idx) => {
    const cx = mx(wp.x), cy = my(wp.z);
    const col = wp.kind === 'final' ? '#57ff9a' : (idx === 0 ? '#84e4ff' : '#ffd458');
    const r = detailed ? (idx === 0 ? 3.8 : 2.8) : 1.7;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" stroke="#081620" stroke-width="${detailed ? 1.2 : 0.7}"/>`;
  }).join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    ${detailed ? `<text x="${w - 10}" y="16" text-anchor="end" fill="rgba(162,216,236,0.62)" font-size="9" font-weight="800">N ▲</text>` : ''}
    <polyline points="${poly}" fill="none" stroke="rgba(5,14,24,0.72)" stroke-width="${detailed ? 5.2 : 3.2}" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${poly}" fill="none" stroke="#ffd458" stroke-width="${detailed ? 2.2 : 1.5}" stroke-linejoin="round" stroke-linecap="round" opacity="0.92"/>
    <line x1="${rx}" y1="${rwyS}" x2="${rx}" y2="${rwyN}" stroke="rgba(5,14,24,0.82)" stroke-width="${detailed ? 6.4 : 4.0}" stroke-linecap="round"/>
    <line x1="${rx}" y1="${rwyS}" x2="${rx}" y2="${rwyN}" stroke="#eaf6fc" stroke-width="${detailed ? 3.0 : 1.9}" stroke-linecap="round"/>
    ${dots}
    ${detailed ? `<text x="${rx}" y="${Math.min(h - 3, rwyS + 11)}" text-anchor="middle" fill="#eaf6fc" font-size="9" font-weight="900">36</text>` : ''}
  </svg>`;
}

function ensureStylesheet() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('buaa-nk-css')) return;
  const link = document.createElement('link');
  link.id = 'buaa-nk-css';
  link.rel = 'stylesheet';
  link.href = 'nekketsu/nekketsu.css';
  document.head.appendChild(link);
}

const bgUrl = (file) => new URL(`./assets/${file}`, import.meta.url).href;

// 紧凑四维加点配置（单行浓缩说明每点含义，省面积且直观）
const STAT_META = [
  {
    key: 'hp',
    label: '体力',
    color: '#52cf88',
    shortDesc: '每点 +生命上限与抗击退',
    icon: `<svg viewBox="0 0 20 20" width="13" height="13"><path d="M10 17.2 C10 17.2 3 12.4 3 7.3 C3 4.8 5 3 7.3 3 C8.7 3 9.6 3.7 10 4.6 C10.4 3.7 11.3 3 12.7 3 C15 3 17 4.8 17 7.3 C17 12.4 10 17.2 10 17.2 Z" fill="currentColor"/></svg>`,
  },
  {
    key: 'atk',
    label: '力量',
    color: '#f06b59',
    shortDesc: '每点 +普攻拳脚与球伤害',
    icon: `<svg viewBox="0 0 20 20" width="13" height="13"><path d="M15.8 3.2 L16.8 4.2 L14.5 9.2 L9.2 14.5 L6.5 13.5 L5.5 11 L10.8 5.5 Z M4.2 13.8 L6.2 15.8 L3.6 17.2 L2.8 16.4 Z" fill="currentColor"/></svg>`,
  },
  {
    key: 'tec',
    label: '技巧',
    color: '#b488f7',
    shortDesc: '每点 -大招冷却与强器械',
    icon: `<svg viewBox="0 0 20 20" width="13" height="13"><path d="M10 2 L12.2 7.6 L18 10 L12.2 12.4 L10 18 L7.8 12.4 L2 10 L7.8 7.6 Z" fill="currentColor"/></svg>`,
  },
  {
    key: 'spd',
    label: '敏捷',
    color: '#4fc3f7',
    shortDesc: '每点 +移速爬杆与出招快',
    icon: `<svg viewBox="0 0 20 20" width="13" height="13"><path d="M11.5 2 L4.5 11 H10 L8.5 18 L15.5 9 H10 Z" fill="currentColor"/></svg>`,
  },
];

// 模块一：比赛项目配置（默认仅展示当前选定项目，点击展开菜单可切换更多项目并联动左侧北航实景舞台）
const MODE_TILES = [
  {
    modeId: 0,
    title: '南路冲刺',
    tag: '竞速越野',
    tagColor: '#1d8db8',
    durationTag: '16房·禁必杀',
    ruleDesc: '从1公寓起跑穿越北航教室、屋顶、绿园双层桥、地下管廊等16房（原版规则·禁必杀）',
    venueLabel: '学院路全线 · 16房原版越野',
    stageBg: bgUrl('hd2d_bg_buaa_museum_sunrise.jpg'),
    themeBg: 'linear-gradient(155deg, #1b6fa8 0%, #2cb5d4 55%, #16496e 100%)',
    glow: '#5ce1ff',
    svg: `
      <svg viewBox="0 0 48 48" width="32" height="32">
        <path d="M8 35 H40 M12 39 H32" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
        <path d="M13 28 L21 16 H34 L28 24 H38 L22 33 L25 25 H16 Z" fill="#fff6b8" stroke="#102536" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="34" cy="12" r="3.2" fill="#ffffff"/>
      </svg>`,
  },
  {
    modeId: 1,
    title: '体能障碍',
    tag: '机关闯关',
    tagColor: '#c9691e',
    durationTag: '8房·禁必杀',
    ruleDesc: '5公寓出发连闯天花板弹簧、泳池长桥、滚动圆筒、逆向跑步机、暗室陷阱等8房（原版禁必杀）',
    venueLabel: '北区5公寓 · 8房原版障碍屋',
    stageBg: bgUrl('hd2d_bg_buaa_dorm5_wumart.jpg'),
    themeBg: 'linear-gradient(155deg, #b8561e 0%, #eb9434 55%, #6e3112 100%)',
    glow: '#ffc46b',
    svg: `
      <svg viewBox="0 0 48 48" width="32" height="32">
        <rect x="9" y="21" width="30" height="6" rx="2" fill="#fff3d6" stroke="#2c1608" stroke-width="1.8"/>
        <path d="M14 21 L19 27 M23 21 L28 27 M32 21 L37 27" stroke="#d95b26" stroke-width="2.2"/>
        <path d="M14 27 V38 M34 27 V38 M10 38 H18 M30 38 H38" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M18 15 L24 9 L30 15" fill="none" stroke="#ffe484" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
  },
  {
    modeId: 2,
    title: '爬杆打球',
    tag: '高空夺分',
    tagColor: '#8d3ec2',
    durationTag: '破球·禁必杀',
    ruleDesc: '奥运馆前双杆争高率先击破高空彩球，纯拳脚与抓摔对抗（原版规则·禁必杀）',
    venueLabel: '奥运举重体育馆北前坪',
    stageBg: bgUrl('hd2d_bg_buaa_gym_front.jpg'),
    themeBg: 'linear-gradient(155deg, #6b34a8 0%, #b84fd4 55%, #3d1c68 100%)',
    glow: '#f09eff',
    svg: `
      <svg viewBox="0 0 48 48" width="32" height="32">
        <path d="M14 10 V39 M34 10 V39" stroke="#e8dcff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="20" r="8.5" fill="#ffd95e" stroke="#2a1245" stroke-width="1.8"/>
        <path d="M20 17 L28 23 M28 17 L20 23" stroke="#d94568" stroke-width="1.8" stroke-linecap="round"/>
        <polygon points="24,6 25.5,9.5 29,10 26.2,12.2 27,15.5 24,13.6 21,15.5 21.8,12.2 19,10 22.5,9.5" fill="#ffffff"/>
      </svg>`,
  },
  {
    modeId: 3,
    title: '操场擂台',
    tag: '必杀解禁',
    tagColor: '#c93832',
    durationTag: '解锁必杀技',
    ruleDesc: '西看台中央擂台无差别格斗！唯一解禁全部角色必杀技的项目，按原版条件出招轰飞对手',
    venueLabel: '西看台体育场 · 格斗擂台赛',
    stageBg: bgUrl('hd2d_bg_buaa_west_stand.jpg'),
    themeBg: 'linear-gradient(155deg, #a82828 0%, #e6533c 55%, #5e1518 100%)',
    glow: '#ff8e7a',
    svg: `
      <svg viewBox="0 0 48 48" width="32" height="32">
        <path d="M9 36 L14 31 H34 L39 36 Z" fill="#ffd468" stroke="#361010" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M15 26 C13 21 16 15 22 15 C26 15 28 18 28 22 L25 28 L16 28 Z" fill="#ffffff" stroke="#361010" stroke-width="1.8"/>
        <path d="M33 26 C35 21 32 15 26 15 C23 15 21 17 21 20 L24 28 L32 28 Z" fill="#ffd8cf" stroke="#361010" stroke-width="1.8" opacity="0.92"/>
        <polygon points="24,8 26,13 31,12 27.5,16 30,20 24,18 18,20 20.5,16 17,12 22,13" fill="#ffe878"/>
      </svg>`,
  },
  {
    modeId: 4,
    title: '北京1号',
    tag: '3D 模拟试飞',
    tagColor: '#1e6eb8',
    durationTag: '首都试飞',
    ruleDesc: '驾驶1958北航师生研制的「北京一号」，正规跑道起降并翱翔北京上空',
    venueLabel: '老主楼东坪 · 首都36号试飞跑道',
    stageBg: bgUrl('hd2d_bg_buaa_old_east_gate.jpg'),
    themeBg: 'linear-gradient(155deg, #1a4d88 0%, #3688d1 52%, #a82a24 100%)',
    glow: '#7ad4ff',
    svg: `
      <svg viewBox="0 0 48 48" width="32" height="32">
        <path d="M24 6 L27.2 17.5 L42.5 22 L42.5 25.5 L27.2 24 L26.4 34.5 L32.5 38 L32.5 41 L24 39.2 L15.5 41 L15.5 38 L21.6 34.5 L20.8 24 L5.5 25.5 L5.5 22 L20.8 17.5 Z" fill="#f4f8fc" stroke="#10253c" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="15" cy="20.6" r="2.5" fill="#e03a32"/>
        <circle cx="33" cy="20.6" r="2.5" fill="#e03a32"/>
        <path d="M24 9 V32" stroke="#e03a32" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`,
  },
];

// 王者排位风格双翼立体段位徽章 SVG（高辨识度金属羽翼 + 宝石盾徽；游客显示简洁灰盾无翼无冠）
function getRankBadgeSvg(rank, size = 24) {
  const c = rank.color || '#6fe3e8';
  if (rank.tierId === 'guest') {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" style="flex-shrink:0;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.55))">
        <polygon points="16,5.5 23.5,10 21.8,21 16,27.5 10.2,21 8.5,10" fill="${rank.bg}" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="16" cy="14" r="3.1" fill="${c}" opacity="0.9"/>
        <path d="M11.6 21.5 C11.6 18.8 13.5 17.6 16 17.6 C18.5 17.6 20.4 18.8 20.4 21.5 Z" fill="${c}" opacity="0.85"/>
      </svg>`.trim();
  }
  const isKing = rank.tierId === 'king';
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" style="flex-shrink:0;display:block;filter:drop-shadow(0 1px 3px rgba(0,0,0,0.65))">
      <!-- 左右金属羽翼 -->
      <path d="M16 10 L3 7 L6 14 L3 17 L9 19 L12 23 Z" fill="${c}" opacity="0.85" stroke="#101a24" stroke-width="1"/>
      <path d="M16 10 L29 7 L26 14 L29 17 L23 19 L20 23 Z" fill="${c}" opacity="0.85" stroke="#101a24" stroke-width="1"/>
      <!-- 顶部王冠尖角 -->
      <polygon points="11,7 13.5,3 16,6 18.5,3 21,7" fill="${ isKing ? '#ffe875' : c }" stroke="#101a24" stroke-width="1" stroke-linejoin="round"/>
      <!-- 中央六棱段位主盾 -->
      <polygon points="16,5.5 23.5,10 21.8,21 16,27.5 10.2,21 8.5,10" fill="${rank.bg}" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
      <!-- 盾心切面高光宝石 -->
      <polygon points="16,8.8 20.4,12 19.2,19.4 16,23.5 12.8,19.4 11.6,12" fill="${c}"/>
      ${isKing
        ? '<polygon points="16,10.5 17.5,14.2 21.4,14.5 18.4,17 19.3,20.8 16,18.7 12.7,20.8 13.6,17 10.6,14.5 14.5,14.2" fill="#ffffff"/>'
        : '<polygon points="16,10.8 18.6,16 16,21.2 13.4,16" fill="#ffffff" opacity="0.92"/>'}
    </svg>`.trim();
}

const CAMPUS_FRIENDS_POOL = [
  { key: 'fr_0', rivalIdx: 3, name: '新主全能', hdCharId: 6, bonusStars: 14, status: '在线 · 图书馆广场', joinLine: '来啦！这把打哪个项目？' },
  { key: 'fr_1', rivalIdx: 4, name: '创客魔术师', hdCharId: 8, bonusStars: 19, status: '在线 · 新主楼创客间', joinLine: '道具魔术已就绪，随时开！' },
  { key: 'fr_2', rivalIdx: 5, name: '沙河气功师', hdCharId: 5, bonusStars: 11, status: '在线 · 奥运体育馆', joinLine: '远程消耗交给我！' },
  { key: 'fr_3', rivalIdx: 6, name: '晨兴鱼雷', hdCharId: 10, bonusStars: 24, status: '在线 · 晨兴音乐厅', joinLine: '鱼雷冲锋准备完毕！' },
];

const DEFAULT_NEARBY_PEERS = [
  { key: 'nb_0', rivalIdx: 0, name: '航小飞', hdCharId: 13, dist: 11, bonusStars: 9, joinLine: '刚在操场热完身，算我一个！' },
  { key: 'nb_1', rivalIdx: 1, name: '绿园风', hdCharId: 7, dist: 19, bonusStars: 15, joinLine: '比速度我可没输过！' },
  { key: 'nb_2', rivalIdx: 8, name: '知行岚风', hdCharId: 4, dist: 27, bonusStars: 12, joinLine: '嗨！一起冲把冠军！' },
  { key: 'nb_3', rivalIdx: 2, name: '老主铁壁', hdCharId: 3, dist: 35, bonusStars: 21, joinLine: '铁头功前排抗压就位！' },
];

const QUICK_CHAT_PHRASES = [
  '👋 三缺一速来！',
  '🥊 来把操场擂台！',
  '⚡ 等我调下加点',
  '👌 准备好了开吧！',
];

const TEAMMATE_REPLIES = [
  '收到，随时可以开！',
  '没问题，这把稳了！',
  '我也调好大招了，冲！',
  '好嘞，看我表现！',
];

export function initBuaaNekketsuHub(opts) {
  ensureStylesheet();
  // 预热 2D 高清人物精灵图集，确保首次打开房间即刻呈现人物立绘
  try { getExternalAtlasState('buaa_hd'); } catch {}
  const {
    getNickname,
    getOutfit,
    getNearbyPlayers,
    isGuest,
    getStorageSuffix,
    clearMovementKeys,
    showBanner,
  } = opts;
  const checkGuest = () => Boolean(isGuest ? isGuest() : false);

  let isOpen = false;
  let forceTouchPad = false;
  let previewFrame = 0;
  let previewRaf = null;
  let modeDrawerOpen = false;
  let skillDrawerOpen = false;
  let moveListOpen = false;
  let invitePopoverSlot = -1;
  let inviteTab = 'nearby';

  // 房间 4 席位（0=房主本人，1..3=受邀队友/对手）与头顶气泡状态
  const roomInvited = [null, null, null];
  const slotBubbles = [
    { text: '点击右侧空位可邀人开黑~', until: 0 },
    { text: '', until: 0 },
    { text: '', until: 0 },
    { text: '', until: 0 },
  ];
  const chatMessages = [
    { kind: 'sys', text: '已进入 #3701 赛前集结室，点击台上空位可邀请好友或周围的人。' },
  ];
  let replyTimer = null;

  const isMobileTouchMode = () =>
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 920 || window.innerHeight <= 520);

  // 严格确认玩家使用电脑桌面网页端登录游玩（排除一切手机/平板 UA、iPadOS 伪装桌面、粗触控主指针及窄小视口）
  const isConfirmedDesktopPC = () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|HarmonyOS/i.test(ua)) {
      return false;
    }
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) {
      return false;
    }
    const hasFineHover = Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
    const isCoarsePrimary = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    if (!hasFineHover || isCoarsePrimary) return false;
    if (window.innerWidth <= 920 || window.innerHeight <= 520) return false;
    return true;
  };

  const PC_EVENT_TIPS = {
    0: '🏃 越野(禁必杀)：双击A/D疾跑 · 爬楼过桥抢顺位',
    1: '🚧 障碍(禁必杀·60s/房)：逆向履带冲跳 · 暗坑起跳越过',
    2: '🎯 爬杆(禁必杀)：W/↑登顶砸球 · 跨杆拳脚踹落对手',
    3: '🥊 擂台(唯一解禁必杀)：左右铁丝网 · 轰下前缘悬崖淘汰',
  };

  const isPortraitViewport = () =>
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth && window.innerWidth <= 920;

  // ---- 1. 顶栏快捷入口按钮 ----
  const postHud = document.getElementById('post_hud') || document.getElementById('ui-tl');
  let topBtn = document.getElementById('buaa-nk-btn');
  if (!topBtn && postHud) {
    topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.id = 'buaa-nk-btn';
    topBtn.title = '北航热血大运动会（绿园越野 / 体能障碍 / 体育馆打球 / 操场擂台）';
    topBtn.textContent = '🏆 运动会';
    postHud.appendChild(topBtn);
  }

  // ---- 2. 全屏 HD-2D 房间大厅 & 2D 赛场弹窗 ----
  const overlay = document.createElement('div');
  overlay.id = 'buaa-nk-overlay';
  overlay.innerHTML = `
    <div class="nk-topbar" id="nk-topbar">
      <div class="nk-top-left">
        <button class="nk-btn back" id="nk-btn-close">← 返回校园</button>
        <button class="nk-btn back" id="nk-btn-backlobby" style="display:none">← 返回大厅</button>
      </div>
      <div class="nk-top-actions">
        <div class="nk-top-records" id="nk-records-strip"></div>
        <button class="nk-btn dark nk-movelist-btn" id="nk-btn-movelist" title="查看按键说明、原版规则与必杀技触发条件">📖 出招说明</button>
        <button class="nk-btn dark" id="nk-btn-touch" style="display:none" title="切换传统十字键 + 日式手柄触控">🎮 手柄</button>
        <button class="nk-btn dark" id="nk-btn-mute">🔊 音效</button>
      </div>
    </div>
    <button id="nk-float-movelist" title="打开出招说明">📖 出招</button>
    <button id="nk-float-menu">☰ 菜单</button>

    <div id="nk-lobby-view">
      <div class="nk-hd-lobby">
        <!-- ==================== 左侧主舞台区：实景等人大厅 + 房间实时聊天 ==================== -->
        <div class="nk-col-left">
          <!-- 1) 沉浸式赛前集结舞台 -->
          <div class="nk-glass-panel nk-room-diorama" id="nk-room-diorama">
            <div class="nk-stage-bg" id="nk-stage-bg"></div>
            <div class="nk-stage-vignette"></div>
            <div class="nk-stage-floor"></div>

            <div class="nk-diorama-top">
              <div class="nk-room-pill">
                <span class="nk-wait-dot" id="nk-wait-dot"></span>
                <span id="nk-room-status-txt">房间 #3701 · 等待伙伴加入 (1/4)</span>
              </div>
              <div class="nk-venue-pill" id="nk-venue-pill">📍 赛场：校园南路 · 航博晨兴段</div>
            </div>

            <div class="nk-room-stage" id="nk-room-slots">
              ${[0, 1, 2, 3].map((slot) => `
                <div class="nk-room-slot" data-slot="${slot}">
                  <div class="nk-spotlight"></div>
                  <div class="nk-slot-top">
                    <span class="nk-slot-tag" data-tag-slot="${slot}">${slot === 0 ? '👑 房主' : `${slot + 1}号空位`}</span>
                    ${slot > 0 ? `<button type="button" class="nk-slot-kick" data-kick="${slot}" title="移出房间" style="display:none">✕</button>` : ''}
                  </div>

                  <div class="nk-slot-body">
                    <div class="nk-stage-bubble" data-bubble-slot="${slot}" style="display:none"></div>
                    <canvas class="nk-slot-canvas" width="96" height="112" data-canvas-slot="${slot}"></canvas>
                    <div class="nk-slot-empty-cta" data-empty-slot="${slot}">
                      <div class="nk-pulse-ring">
                        <div class="nk-plus-diamond"><span>+</span></div>
                      </div>
                      <div class="nk-empty-txt">等待加入…</div>
                      <div class="nk-empty-sub">点击邀请好友 / 周围</div>
                    </div>
                    <svg class="nk-pedestal-svg" viewBox="0 0 120 32" aria-hidden="true">
                      <ellipse cx="60" cy="17" rx="48" ry="10" fill="rgba(68,186,226,0.18)"/>
                      <polygon points="60,3 114,16 60,29 6,16" fill="rgba(20,62,82,0.58)" stroke="rgba(166,226,246,0.75)" stroke-width="1.3"/>
                      <polygon points="60,7 96,16 60,25 24,16" fill="rgba(96,210,245,0.18)" stroke="rgba(166,226,246,0.40)" stroke-width="1"/>
                    </svg>
                  </div>

                  <div class="nk-slot-foot" data-foot-slot="${slot}"></div>
                </div>
              `).join('')}
            </div>

            <!-- 点击空位弹出的邀请面板（周围的人 / 校园好友） -->
            <div class="nk-floating-list nk-invite-popover" id="nk-invite-popover" style="display:none">
              <div class="nk-fl-head">
                <span id="nk-invite-title">邀请伙伴上台</span>
                <button type="button" class="nk-fl-close" id="nk-invite-close">✕</button>
              </div>
              <div class="nk-inv-tabs">
                <button type="button" class="nk-inv-tab active" data-itab="nearby">📍 周围的人</button>
                <button type="button" class="nk-inv-tab" data-itab="friends">👥 校园好友</button>
              </div>
              <div class="nk-fl-body" id="nk-invite-list"></div>
            </div>
          </div>

          <!-- 2) 房间实时聊天交流栏 -->
          <div class="nk-glass-panel nk-chat-panel" id="nk-chat-panel">
            <div class="nk-chat-header">
              <span class="nk-chat-title">💬 房间频道</span>
              <div class="nk-quick-phrases" id="nk-quick-phrases"></div>
            </div>
            <div class="nk-chat-feed" id="nk-chat-feed"></div>
            <div class="nk-chat-bar">
              <input
                type="text"
                id="nk-chat-input"
                maxlength="42"
                autocomplete="off"
                placeholder="输入消息与房间内伙伴聊天交流（回车发送）…"
              />
              <button type="button" id="nk-chat-send">发送</button>
            </div>
          </div>

          <!-- 3) 「北京1号」单人试飞专属左侧：HD-2D 老主楼停机坪 + 3D 停地北京一号 & 3D 主角站立展示 + 4 条航线选择 -->
          <div class="nk-glass-panel nk-bj1-solo-panel" id="nk-bj1-solo-panel" style="display:none">
            <div class="nk-bj1-3d-stage" id="nk-bj1-3d-stage">
              <div class="nk-bj1-stage-bg" id="nk-bj1-stage-bg"></div>
              <div class="nk-bj1-stage-vignette"></div>
              <canvas id="nk-bj1-stage-canvas"></canvas>
              <div class="nk-bj1-stage-top">
                <button type="button" class="nk-bj1-stage-pilot" id="nk-bj1-stage-pilot" title="点击查看飞行水平与历史战绩"></button>
                <div class="nk-bj1-stage-route" id="nk-bj1-stage-route"></div>
              </div>
              <div class="nk-bj1-stage-caption">
                <span>北航老主楼 · 1958「北京一号」停机坪展台</span>
                <small id="nk-bj1-stage-summary"></small>
              </div>
            </div>

            <div class="nk-bj1-routes-head">
              <span class="nk-bj1-routes-title">选择试飞航线</span>
              <span class="nk-bj1-routes-sub" id="nk-bj1-routes-sub">共 ${BEIJING1_ROUTES.length} 条首都 36 号跑道起降航线</span>
            </div>
            <div class="nk-bj1-routes-grid" id="nk-bj1-routes-grid"></div>
          </div>
        </div>

        <!-- ==================== 右侧三大独立模块：1.选模式(单选折叠展开菜单) -> 2.属性/加点/大招 -> 3.右下开始游戏 ==================== -->
        <div class="nk-col-right">
          <!-- 模块一：视觉化大型游戏切换入口卡（展示当前游戏实景底图 + 醒目金边「切换游戏」按钮，点击展开全部 5 款游戏） -->
          <div class="nk-glass-panel nk-mode-module">
            <button type="button" class="nk-ult-trigger nk-mode-trigger" id="nk-mode-trigger" title="点击切换其他校园小游戏">
              <div class="nk-mode-card-bg" id="nk-mode-card-bg"></div>
              <div class="nk-mode-card-scrim"></div>
              <div class="nk-mode-emblem" id="nk-mode-emblem"></div>
              <div class="nk-ult-main nk-mode-main">
                <div class="nk-ult-top nk-mode-top">
                  <span class="nk-mode-kicker">🎮 当前游戏</span>
                  <span class="nk-ult-tag" id="nk-mode-tag">竞速越野</span>
                  <span class="nk-mode-venue" id="nk-mode-venue">📍 校园南路 · 航博晨兴段</span>
                </div>
                <div class="nk-ult-name-row nk-mode-name-row">
                  <span class="nk-ult-name nk-mode-cur-name" id="nk-mode-cur-name">南路冲刺</span>
                </div>
                <div class="nk-mode-cur-desc" id="nk-mode-cur-desc">沿校园南路翻越障碍冲线，争夺分段冲刺高分</div>
              </div>
              <div class="nk-mode-switch-cta" id="nk-mode-arrow">
                <span class="nk-ms-top">⇄ 切换游戏 ▾</span>
              </div>
            </button>

            <div class="nk-floating-list nk-mode-drawer" id="nk-mode-drawer" style="display:none">
              <div class="nk-fl-head">
                <span>🎮 选择校园游戏</span>
                <button type="button" class="nk-fl-close" id="nk-mode-drawer-close">✕</button>
              </div>
              <div class="nk-fl-body" id="nk-modes-list"></div>
            </div>
          </div>

          <!-- 模块二：属性 · 加点 · 大招 三合一构筑模块（选「北京1号」时自动切换为试飞玩法与1958历史档案专版！） -->
          <div class="nk-glass-panel nk-build-module">
            <div class="nk-build-nekketsu-wrap" id="nk-nekketsu-build-wrap">
              <!-- (a) 4套预存 + 2套自定义存储 -->
              <div class="nk-schemes-bar">
                <div class="nk-schemes-group" id="nk-preset-tabs"></div>
                <div class="nk-schemes-sep"></div>
                <div class="nk-schemes-group nk-custom-group" id="nk-custom-tabs"></div>
              </div>

              <!-- (b) 单行属性摘要条：流派标签 + 核心属性同处一行 -->
              <div class="nk-attr-summary">
                <span class="nk-arch-badge" id="nk-arch-badge">❖ 潜能全能</span>
                <div class="nk-attr-chips" id="nk-derived-box"></div>
                <span class="nk-ap-budget has-rem" id="nk-remain-text" style="display:none"></span>
              </div>

              <!-- (c) 紧凑 4 行加点（单行附每点含义说明） -->
              <div class="nk-stats-compact" id="nk-stats-box"></div>

              <!-- (d) 框内底部：大招单选折叠槽（只展示选中那 1 个，拉开看全部，选中即跳回） -->
              <div class="nk-ult-inmodule-wrap">
                <button type="button" class="nk-ult-trigger" id="nk-skill-trigger">
                  <div class="nk-ult-emblem" id="nk-ult-emblem"></div>
                  <div class="nk-ult-main">
                    <div class="nk-ult-top">
                      <span class="nk-en-lbl">必杀大招</span>
                      <span class="nk-ult-tag" id="nk-ult-tag">范围 · 360°</span>
                      <span class="nk-ult-cd" id="nk-ult-cd">冷却 7.6s</span>
                    </div>
                    <div class="nk-ult-name-row">
                      <span class="nk-ult-name" id="nk-ult-name">龙尾岚风脚</span>
                      <span class="nk-ult-desc" id="nk-ult-desc">360°双脚旋风扫击，击飞身周对手</span>
                    </div>
                  </div>
                  <div class="nk-ult-expand" id="nk-ult-arrow">更换 ▴</div>
                </button>

                <div class="nk-floating-list nk-skill-drawer" id="nk-skill-drawer" style="display:none">
                  <div class="nk-fl-head">
                    <span>选择必杀大招（共 10 招）</span>
                    <button type="button" class="nk-fl-close" id="nk-skill-drawer-close">✕</button>
                  </div>
                  <div class="nk-fl-body" id="nk-skills-list"></div>
                </div>
              </div>
            </div>

            <!-- 「北京1号」专属右侧面板：仿王者飞行水平（五维能力评分/评级）+ 历史飞行成绩 + 精简玩法档案 -->
            <div class="nk-bj1-info-panel" id="nk-bj1-info-panel" style="display:none">
              <div class="nk-bj1-tabs" id="nk-bj1-tabs">
                <button type="button" class="nk-bj1-tab active" data-bj1-tab="career">飞行水平</button>
                <button type="button" class="nk-bj1-tab" data-bj1-tab="history">历史成绩 <span class="nk-bj1-tab-cnt" id="nk-bj1-hist-cnt">0</span></button>
                <button type="button" class="nk-bj1-tab" data-bj1-tab="guide">玩法档案</button>
              </div>

              <!-- 页签 1：仿王者飞行水平总览 + 五维雷达与各项评级 -->
              <div class="nk-bj1-pane active" id="nk-bj1-pane-career">
                <div class="nk-bj1-rank-hero" id="nk-bj1-rank-hero"></div>
                <div class="nk-bj1-radar-box">
                  <div class="nk-bj1-radar-svg" id="nk-bj1-radar-svg"></div>
                  <div class="nk-bj1-attr-list" id="nk-bj1-attr-list"></div>
                </div>
                <div class="nk-bj1-latest-bar" id="nk-bj1-latest-bar"></div>
              </div>

              <!-- 页签 2：完整历史飞行成绩记录 -->
              <div class="nk-bj1-pane" id="nk-bj1-pane-history">
                <div class="nk-bj1-hist-summary" id="nk-bj1-hist-summary"></div>
                <div class="nk-bj1-hist-list" id="nk-bj1-hist-list"></div>
              </div>

              <!-- 页签 3：精简试飞玩法 + 1958 历史档案（无按键提示） -->
              <div class="nk-bj1-pane" id="nk-bj1-pane-guide">
                <div class="nk-bj1-card nk-bj1-game-card">
                  <div class="nk-bj1-card-hd">
                    <span class="nk-bj1-pill game">试飞玩法</span>
                    <span class="nk-bj1-meta">单人 3D 蓝天试飞</span>
                  </div>
                  <p class="nk-bj1-p">
                    驾驶 1958「北京一号」从 36 号跑道起飞，依次穿越选定航线领航门并安全降落刹停。
                  </p>
                  <p class="nk-bj1-p nk-bj1-p-sub">
                    飞行越平稳、穿门与接地越精准，综合试飞评定越高；违规操作与失误会触发警报扣分。
                  </p>
                </div>

                <div class="nk-bj1-card nk-bj1-hist-card">
                  <div class="nk-bj1-card-hd">
                    <span class="nk-bj1-pill hist">「北京一号」历史档案 · 1958</span>
                  </div>
                  <div class="nk-bj1-specs">
                    <span>下单翼</span>
                    <span>双 АИ-14Р 活塞桨</span>
                    <span>2 机组 / 8 载客</span>
                    <span>极速约 300 km/h</span>
                    <span>航程约 172 km</span>
                  </div>
                  <p class="nk-bj1-p">
                    1958 年北航师生百日自主研制成新中国首架轻型旅客机，9 月 24 日于首都机场首飞并完成京沪试飞；原机现珍藏于北航航空航天博物馆。
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- 模块三：右下角独立最终决策出口【开始游戏】 -->
          <div class="nk-launch-dock">
            <div class="nk-launch-hint" id="nk-launch-hint">
              <span class="nk-hint-line1">房间已就绪 · 空位将自动补齐校园对手</span>
              <span class="nk-hint-line2">键位：空格跳 · J拳 · K踢 · E拾取 · U必杀</span>
            </div>
            <button type="button" class="nk-start-btn" id="nk-btn-start-game">
              <span class="nk-start-main">▶ 开始游戏</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div id="nk-stage-view">
      <div class="nk-canvas-wrap">
        <canvas id="nk-game-canvas"></canvas>
        <div id="nk-touch-layer">
          <!-- 左侧传统十字键（保留原左侧操作区位置，支持滑动4/8向 + 双击左/右疾跑！） -->
          <div class="nk-dpad-zone" id="nk-dpad-zone" aria-label="传统十字方向键">
            <div class="nk-dpad-cross">
              <div class="nk-dpad-arm up" data-dir="up"><span>▲</span></div>
              <div class="nk-dpad-arm down" data-dir="down"><span>▼</span></div>
              <div class="nk-dpad-arm left" data-dir="left"><span>◀</span></div>
              <div class="nk-dpad-arm right" data-dir="right"><span>▶</span></div>
              <div class="nk-dpad-center"></div>
            </div>
            <div class="nk-dpad-badge" id="nk-dpad-badge">十字键 · 双击疾跑</div>
          </div>

          <!-- 右侧传统日式手柄菱形布局（△必杀 / □拳 / ○踢 / ×跳，均带清晰中文动作提示 + 顶部肩键 拾取/防御） -->
          <div class="nk-pad-right">
            <div class="nk-shoulder-row">
              <button type="button" class="nk-shoulder-btn" id="nk-btn-pickup">
                <span class="nk-sh-key">L1</span>
                <span class="nk-sh-lbl" id="nk-pickup-lbl">拾取</span>
              </button>
              <button type="button" class="nk-shoulder-btn" id="nk-btn-guard">
                <span class="nk-sh-key">R1</span>
                <span class="nk-sh-lbl">防御</span>
              </button>
            </div>

            <!-- 上键：△ 必杀技（EV0/1/2 按原版规则锁定；EV3 按条件亮金可发/蓄力/CD） -->
            <button type="button" class="nk-tbtn nk-jp-btn jp-tri is-locked" id="nk-btn-special" aria-label="三角 必杀技">
              <div class="nk-sp-inner">
                <div id="nk-sp-sweep" class="nk-sp-sweep"></div>
                <svg class="nk-jp-sym" viewBox="0 0 40 40" aria-hidden="true">
                  <polygon points="20,6 35,32 5,32" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linejoin="round"/>
                </svg>
                <span class="nk-jp-hint" id="nk-sp-label">必杀</span>
                <span id="nk-sp-cd" class="nk-sp-cd-num"></span>
              </div>
              <span class="nk-sp-cond-pill" id="nk-sp-cond">擂台限定</span>
            </button>

            <!-- 左键：□ 拳 -->
            <button type="button" class="nk-tbtn nk-jp-btn jp-sq" id="nk-btn-punch" aria-label="方块 拳">
              <svg class="nk-jp-sym" viewBox="0 0 40 40" aria-hidden="true">
                <rect x="8" y="8" width="24" height="24" rx="2.5" fill="none" stroke="currentColor" stroke-width="4.2"/>
              </svg>
              <span class="nk-jp-hint">拳</span>
            </button>

            <!-- 右键：○ 踢 -->
            <button type="button" class="nk-tbtn nk-jp-btn jp-cir" id="nk-btn-kick" aria-label="圆圈 踢">
              <svg class="nk-jp-sym" viewBox="0 0 40 40" aria-hidden="true">
                <circle cx="20" cy="20" r="12.5" fill="none" stroke="currentColor" stroke-width="4.2"/>
              </svg>
              <span class="nk-jp-hint">踢</span>
            </button>

            <!-- 下键：× 跳 -->
            <button type="button" class="nk-tbtn nk-jp-btn jp-crs" id="nk-btn-jump" aria-label="叉 跳跃">
              <svg class="nk-jp-sym" viewBox="0 0 40 40" aria-hidden="true">
                <path d="M10 10 L30 30 M30 10 L10 30" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/>
              </svg>
              <span class="nk-jp-hint">跳</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 仅在确认电脑桌面网页端游玩时显示的底部常驻键盘操作指南（手机/平板端严格隐藏） -->
      <div id="nk-pc-controls-bar" style="display:none" aria-label="PC 键盘操作指南">
        <span class="nk-pc-guide-badge">⌨️ PC 操作指南</span>
        <div class="nk-pc-keys-group">
          <span class="nk-pc-kitem"><kbd>WASD</kbd>/<kbd>方向</kbd> 移动·爬梯</span>
          <span class="nk-pc-kitem"><kbd>双击A/D</kbd> 疾跑</span>
          <span class="nk-pc-kitem"><kbd>Space</kbd> 跳</span>
          <span class="nk-pc-kitem"><kbd>J</kbd> 拳</span>
          <span class="nk-pc-kitem"><kbd>K</kbd> 踢</span>
          <span class="nk-pc-kitem"><kbd>E</kbd> 拾/扔</span>
          <span class="nk-pc-kitem"><kbd>I</kbd> 防</span>
          <span class="nk-pc-kitem" id="nk-pc-sp-item"><kbd>U</kbd>/<kbd>Shift</kbd> <em id="nk-pc-sp-label">必杀(仅擂台)</em></span>
        </div>
        <button type="button" class="nk-pc-guide-btn" id="nk-pc-btn-movelist">📖 出招说明</button>
        <span class="nk-pc-mode-tip" id="nk-pc-mode-tip">🏃 越野(原版禁必杀)：双击A/D疾跑 · 落水Space游上岸</span>
      </div>
    </div>

    <!-- 全局「📖 出招说明」弹窗（局内打开自动暂停，详细展示传统按键、原版四项必杀限制与全部10招触发条件！） -->
    <div id="nk-movelist-modal" style="display:none" role="dialog" aria-modal="true" aria-label="北航热血大运动会出招说明">
      <div class="nk-ml-card">
        <div class="nk-ml-head">
          <div class="nk-ml-title">
            <span>📖 出招说明与原版规则指南</span>
            <small>1:1 复刻 1990 原版 FC《热血进行曲》</small>
          </div>
          <button type="button" class="nk-fl-close nk-ml-close" id="nk-ml-close">✕</button>
        </div>
        <div class="nk-ml-body" id="nk-ml-body"></div>
        <div class="nk-ml-foot">
          <span class="nk-ml-pause-tip" id="nk-ml-pause-tip">对局中打开本面板将自动暂停，关闭后立即继续</span>
          <button type="button" class="nk-ml-ok-btn" id="nk-ml-ok">我知道了</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // DOM 引用
  const topbar = overlay.querySelector('#nk-topbar');
  const floatMenuBtn = overlay.querySelector('#nk-float-menu');
  const floatMoveListBtn = overlay.querySelector('#nk-float-movelist');
  const btnMoveList = overlay.querySelector('#nk-btn-movelist');
  const btnBackLobby = overlay.querySelector('#nk-btn-backlobby');
  const btnTouch = overlay.querySelector('#nk-btn-touch');
  const btnMute = overlay.querySelector('#nk-btn-mute');
  const btnClose = overlay.querySelector('#nk-btn-close');
  const moveListModal = overlay.querySelector('#nk-movelist-modal');
  const moveListBody = overlay.querySelector('#nk-ml-body');
  const moveListCloseBtn = overlay.querySelector('#nk-ml-close');
  const moveListOkBtn = overlay.querySelector('#nk-ml-ok');
  const moveListPauseTip = overlay.querySelector('#nk-ml-pause-tip');
  const lobbyView = overlay.querySelector('#nk-lobby-view');
  const stageView = overlay.querySelector('#nk-stage-view');
  const gameCanvas = overlay.querySelector('#nk-game-canvas');
  const recordsStrip = overlay.querySelector('#nk-records-strip');

  const roomDioramaEl = overlay.querySelector('#nk-room-diorama');
  const chatPanelEl = overlay.querySelector('#nk-chat-panel');
  const bj1SoloPanel = overlay.querySelector('#nk-bj1-solo-panel');
  const bj1StageBgEl = overlay.querySelector('#nk-bj1-stage-bg');
  const bj1StageCanvas = overlay.querySelector('#nk-bj1-stage-canvas');
  const bj1StagePilotEl = overlay.querySelector('#nk-bj1-stage-pilot');
  const bj1StageRouteEl = overlay.querySelector('#nk-bj1-stage-route');
  const bj1StageSummaryEl = overlay.querySelector('#nk-bj1-stage-summary');
  const bj1RoutesSubEl = overlay.querySelector('#nk-bj1-routes-sub');
  const bj1RoutesGridEl = overlay.querySelector('#nk-bj1-routes-grid');
  const bj1TabBtns = [...overlay.querySelectorAll('.nk-bj1-tab')];
  const bj1HistCntEl = overlay.querySelector('#nk-bj1-hist-cnt');
  const bj1PaneCareer = overlay.querySelector('#nk-bj1-pane-career');
  const bj1PaneHistory = overlay.querySelector('#nk-bj1-pane-history');
  const bj1PaneGuide = overlay.querySelector('#nk-bj1-pane-guide');
  const bj1RankHeroEl = overlay.querySelector('#nk-bj1-rank-hero');
  const bj1RadarSvgEl = overlay.querySelector('#nk-bj1-radar-svg');
  const bj1AttrListEl = overlay.querySelector('#nk-bj1-attr-list');
  const bj1LatestBarEl = overlay.querySelector('#nk-bj1-latest-bar');
  const bj1HistSummaryEl = overlay.querySelector('#nk-bj1-hist-summary');
  const bj1HistListEl = overlay.querySelector('#nk-bj1-hist-list');
  let bj1ActiveTab = 'career';

  function setBj1RightTab(tabName) {
    bj1ActiveTab = ['career', 'history', 'guide'].includes(tabName) ? tabName : 'career';
    bj1TabBtns.forEach((b) => b.classList.toggle('active', b.dataset.bj1Tab === bj1ActiveTab));
    bj1PaneCareer?.classList.toggle('active', bj1ActiveTab === 'career');
    bj1PaneHistory?.classList.toggle('active', bj1ActiveTab === 'history');
    bj1PaneGuide?.classList.toggle('active', bj1ActiveTab === 'guide');
  }
  bj1TabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      game.audio.sfxSelect();
      setBj1RightTab(btn.dataset.bj1Tab);
    });
  });
  bj1StagePilotEl?.addEventListener('click', () => {
    game.audio.sfxSelect();
    setBj1RightTab(bj1ActiveTab === 'career' ? 'history' : 'career');
  });

  // ---- 「北京1号」3D 老主楼前坪停机坪展台（真实 3D 停地飞机 + 玩家本人 3D 主角小人站在飞机前） ----
  let bj1ScRenderer = null;
  let bj1ScScene = null;
  let bj1ScCam = null;
  let bj1ScPlane = null;
  let bj1ScHuman = null;
  let bj1ScRaf = null;
  let bj1ScLastT = 0;
  let bj1ScClock = 0;

  function makeRadialShadowTex() {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(4, 12, 20, 0.56)');
    g.addColorStop(0.55, 'rgba(6, 16, 26, 0.28)');
    g.addColorStop(1, 'rgba(6, 16, 26, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function ensureBj1Showcase3D() {
    if (bj1ScRenderer || !bj1StageCanvas) return;
    try {
      bj1ScRenderer = new THREE.WebGLRenderer({ canvas: bj1StageCanvas, alpha: true, antialias: true });
      bj1ScRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      bj1ScRenderer.outputColorSpace = THREE.SRGBColorSpace;
      bj1ScRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      bj1ScRenderer.toneMappingExposure = 1.08;
      bj1ScRenderer.setClearColor(0x000000, 0);

      bj1ScScene = new THREE.Scene();
      // 英雄近景微俯构图：镜头拉近突出高精度「北京一号」收藏级机体与紧贴机腹旁站立的 3D 飞行员主角，背景老主楼退作柔焦 HD-2D 景深层
      bj1ScCam = new THREE.PerspectiveCamera(28.5, 2.0, 0.3, 80);
      bj1ScCam.position.set(0.10, 1.66, 8.75);
      bj1ScCam.lookAt(0.28, 1.32, 0.08);

      // 晴空暖阳三点打光 + 高对比棚拍环境反射贴图：让拉丝铝合金金属光泽与暗部曲面立体感拉满
      const hemi = new THREE.HemisphereLight(0xeef6ff, 0x626c78, 1.05);
      bj1ScScene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff4de, 1.65);
      sun.position.set(6.0, 9.2, 8.6);
      bj1ScScene.add(sun);
      const rim = new THREE.DirectionalLight(0x88d4ff, 0.82);
      rim.position.set(-7.2, 4.2, -5.0);
      bj1ScScene.add(rim);

      // 老主楼前花岗岩石板大广场（y=0，柔和冷暖灰石板方格 + 远端雾气羽化无缝融入 HD-2D 景深背景）
      const apronCv = document.createElement('canvas');
      apronCv.width = 512; apronCv.height = 512;
      const actx = apronCv.getContext('2d');
      const ag = actx.createLinearGradient(0, 0, 0, 512);
      ag.addColorStop(0.00, 'rgba(182, 190, 198, 0.0)');
      ag.addColorStop(0.10, 'rgba(186, 192, 196, 0.90)');
      ag.addColorStop(0.55, 'rgba(174, 180, 184, 0.97)');
      ag.addColorStop(1.00, 'rgba(146, 152, 158, 1.0)');
      actx.fillStyle = ag;
      actx.fillRect(0, 0, 512, 512);
      actx.strokeStyle = 'rgba(84, 96, 108, 0.34)';
      actx.lineWidth = 4;
      for (let gx = 32; gx < 512; gx += 64) {
        actx.beginPath(); actx.moveTo(gx, 28); actx.lineTo(gx, 512); actx.stroke();
      }
      for (let gy = 48; gy < 512; gy += 64) {
        actx.beginPath(); actx.moveTo(0, gy); actx.lineTo(512, gy); actx.stroke();
      }
      actx.strokeStyle = 'rgba(106, 118, 130, 0.16)';
      actx.lineWidth = 1.5;
      for (let gx = 0; gx <= 512; gx += 32) {
        actx.beginPath(); actx.moveTo(gx, 28); actx.lineTo(gx, 512); actx.stroke();
      }
      for (let gy = 32; gy <= 512; gy += 32) {
        actx.beginPath(); actx.moveTo(0, gy); actx.lineTo(512, gy); actx.stroke();
      }
      actx.globalCompositeOperation = 'destination-in';
      const maskG = actx.createLinearGradient(0, 0, 0, 512);
      maskG.addColorStop(0.00, 'rgba(255,255,255,0.0)');
      maskG.addColorStop(0.12, 'rgba(255,255,255,1.0)');
      maskG.addColorStop(1.00, 'rgba(255,255,255,1.0)');
      actx.fillStyle = maskG;
      actx.fillRect(0, 0, 512, 512);
      const apronTex = new THREE.CanvasTexture(apronCv);
      apronTex.colorSpace = THREE.SRGBColorSpace;
      apronTex.anisotropy = 8;
      const apronMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 15.0),
        new THREE.MeshBasicMaterial({ map: apronTex, transparent: true, depthWrite: true })
      );
      apronMesh.rotation.x = -Math.PI * 0.5;
      apronMesh.position.set(0.0, 0.0, 1.3);
      bj1ScScene.add(apronMesh);

      // 1) 游戏大厅专用高精度收藏级 3D「北京一号」（与飞行玩法轻量化模型解耦，三轮精准落地 y=0.00）
      const PLANE_SCALE = 1.12;
      const PLANE_X = 0.18;
      const PLANE_Z = -0.35;
      const PLANE_ROTY = Math.PI - 0.58;
      bj1ScPlane = createShowcaseBeijing1(bj1ScRenderer);
      if (bj1ScPlane.envMap) bj1ScScene.environment = bj1ScPlane.envMap;
      bj1ScPlane.root.scale.setScalar(PLANE_SCALE);
      const groundLift = -(bj1ScPlane.groundLocalY ?? -1.42) * PLANE_SCALE;
      bj1ScPlane.root.position.set(PLANE_X, groundLift, PLANE_Z);
      bj1ScPlane.root.rotation.set(0, PLANE_ROTY, 0);
      bj1ScScene.add(bj1ScPlane.root);

      // 2) 真实航空比例 3D 主角小人（scale=0.66，紧贴机头前轮与右侧主轮之间的机身侧旁站立合影，安全避开螺旋桨）
      const HUMAN_X = 0.02;
      const HUMAN_Z = 2.08;
      const initOutfit = game.getPlayer1Outfit ? game.getPlayer1Outfit() : {};
      bj1ScHuman = createPixelHuman3D({ ...initOutfit, previewMode: true });
      bj1ScHuman.position.set(HUMAN_X, 0.005, HUMAN_Z);
      bj1ScHuman.rotation.y = -0.08;
      bj1ScHuman.scale.setScalar(0.66);
      bj1ScScene.add(bj1ScHuman);

      // 广场地面柔和整机投影 + 三点起落架轮胎精准接触暗影 + 主角双脚接触暗影
      const shTex = makeRadialShadowTex();
      const addGroundShadow = (sx, sz, w, d, opacity, yOff = 0.014, rotY = 0) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, d),
          new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity })
        );
        m.rotation.x = -Math.PI * 0.5;
        m.rotation.z = rotY;
        m.position.set(sx, yOff, sz);
        bj1ScScene.add(m);
      };
      // 机身与双翼柔和地面投影
      addGroundShadow(PLANE_X, PLANE_Z + 0.15, 9.4, 6.4, 0.56, 0.010, PLANE_ROTY);
      // 精准对齐高精度前起落架与左右主起落架橡胶轮胎落点的接触暗影
      const cosR = Math.cos(PLANE_ROTY), sinR = Math.sin(PLANE_ROTY);
      const gearWorldPos = (rx, rz) => [
        PLANE_X + (rx * cosR + rz * sinR) * PLANE_SCALE,
        PLANE_Z + (-rx * sinR + rz * cosR) * PLANE_SCALE,
      ];
      for (const wc of bj1ScPlane.wheelContacts || [
        { x: 0, z: -2.14, size: 1.05 },
        { x: -1.59, z: 0.06, size: 1.28 },
        { x: 1.59, z: 0.06, size: 1.28 },
      ]) {
        const [gx, gz] = gearWorldPos(wc.x, wc.z);
        addGroundShadow(gx, gz, wc.size, wc.size, 0.92, 0.016);
      }
      // 主角脚底扎实接触暗影
      addGroundShadow(HUMAN_X, HUMAN_Z, 0.92, 0.92, 0.92, 0.018);
    } catch {
      bj1ScRenderer = null;
    }
  }

  function syncBj1ShowcaseOutfit() {
    if (!bj1ScHuman) return;
    try {
      const outfit = game.getPlayer1Outfit ? game.getPlayer1Outfit() : null;
      if (outfit) applyPixelHumanOutfit(bj1ScHuman, outfit);
    } catch {}
  }

  function renderBj1ShowcaseFrame(dt) {
    if (!bj1ScRenderer || !bj1ScScene || !bj1ScCam || !bj1StageCanvas) return;
    const rect = bj1StageCanvas.getBoundingClientRect();
    const cw = Math.max(120, Math.round(rect.width));
    const ch = Math.max(80, Math.round(rect.height));
    if (bj1ScRenderer.domElement.width !== Math.round(cw * Math.min(window.devicePixelRatio || 1, 2)) ||
        bj1ScRenderer.domElement.height !== Math.round(ch * Math.min(window.devicePixelRatio || 1, 2))) {
      bj1ScRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      bj1ScRenderer.setSize(cw, ch, false);
    }
    const aspect = cw / Math.max(1, ch);
    if (Math.abs(bj1ScCam.aspect - aspect) > 0.005) {
      bj1ScCam.aspect = aspect;
      bj1ScCam.updateProjectionMatrix();
    }

    bj1ScClock += dt;
    // 双发 АИ-14Р 停机坪怠速慢转
    if (bj1ScPlane?.props) {
      bj1ScPlane.props[0].rotation.z += dt * 3.4;
      bj1ScPlane.props[1].rotation.z -= dt * 3.4;
    }
    // 3D 主角小人生动站立待机呼吸与挥手致意微动
    const lm = bj1ScHuman?.userData?.limbs;
    if (lm) {
      const breath = Math.sin(bj1ScClock * 2.3);
      if (lm.upperBody) lm.upperBody.position.y = (lm.upperBody.userData?.baseY ?? (lm.upperBody.userData.baseY = lm.upperBody.position.y)) + breath * 0.012;
      if (lm.headGroup) {
        lm.headGroup.rotation.y = Math.sin(bj1ScClock * 0.85) * 0.14;
        lm.headGroup.rotation.x = Math.sin(bj1ScClock * 1.4) * 0.035;
      }
      if (lm.armL) { lm.armL.rotation.x = 0.06 + breath * 0.04; lm.armL.rotation.z = 0.10; }
      if (lm.armR) { lm.armR.rotation.x = -0.14 - breath * 0.04; lm.armR.rotation.z = -0.12; }
      if (lm.forearmR) lm.forearmR.rotation.x = -0.22;
      if (lm.forearmL) lm.forearmL.rotation.x = -0.10;
    }
    // 极轻柔相机呼吸微移，保持近景主体饱满与老主楼广场地平线稳固贴合
    bj1ScCam.position.x = 0.10 + Math.sin(bj1ScClock * 0.55) * 0.10;
    bj1ScCam.position.y = 1.66 + Math.sin(bj1ScClock * 0.9) * 0.018;
    bj1ScCam.lookAt(0.28, 1.32, 0.08);

    bj1ScRenderer.render(bj1ScScene, bj1ScCam);
  }

  function startBj1ShowcaseLoop() {
    ensureBj1Showcase3D();
    syncBj1ShowcaseOutfit();
    if (!bj1ScRenderer || bj1ScRaf !== null) return;
    bj1ScLastT = performance.now();
    renderBj1ShowcaseFrame(0.016);
    const tick = (now) => {
      if (!isOpen || game.screen !== 'lobby' || (game.profile?.selectedMode ?? 0) !== 4) {
        bj1ScRaf = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - bj1ScLastT) / 1000));
      bj1ScLastT = now;
      renderBj1ShowcaseFrame(dt);
      bj1ScRaf = requestAnimationFrame(tick);
    };
    bj1ScRaf = requestAnimationFrame(tick);
  }

  function stopBj1ShowcaseLoop() {
    if (bj1ScRaf !== null) {
      cancelAnimationFrame(bj1ScRaf);
      bj1ScRaf = null;
    }
  }
  const stageBgEl = overlay.querySelector('#nk-stage-bg');
  const waitDotEl = overlay.querySelector('#nk-wait-dot');
  const roomStatusTxt = overlay.querySelector('#nk-room-status-txt');
  const venuePillEl = overlay.querySelector('#nk-venue-pill');
  const slotEls = [...overlay.querySelectorAll('.nk-room-slot')];
  const slotTags = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-tag-slot="${i}"]`));
  const slotBubblesEls = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-bubble-slot="${i}"]`));
  const slotCanvases = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-canvas-slot="${i}"]`));
  const slotEmptyCtas = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-empty-slot="${i}"]`));
  const slotFootEls = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-foot-slot="${i}"]`));
  const slotKickBtns = [0, 1, 2, 3].map((i) => overlay.querySelector(`[data-kick="${i}"]`));

  const invitePopover = overlay.querySelector('#nk-invite-popover');
  const inviteTitle = overlay.querySelector('#nk-invite-title');
  const inviteListEl = overlay.querySelector('#nk-invite-list');
  const inviteCloseBtn = overlay.querySelector('#nk-invite-close');
  const inviteTabBtns = [...overlay.querySelectorAll('.nk-inv-tab')];

  const quickPhrasesEl = overlay.querySelector('#nk-quick-phrases');
  const chatFeedEl = overlay.querySelector('#nk-chat-feed');
  const chatInputEl = overlay.querySelector('#nk-chat-input');
  const chatSendBtn = overlay.querySelector('#nk-chat-send');

  const modeTriggerBtn = overlay.querySelector('#nk-mode-trigger');
  const modeCardBgEl = overlay.querySelector('#nk-mode-card-bg');
  const modeEmblemEl = overlay.querySelector('#nk-mode-emblem');
  const modeTagEl = overlay.querySelector('#nk-mode-tag');
  const modeVenueEl = overlay.querySelector('#nk-mode-venue');
  const modeCurNameEl = overlay.querySelector('#nk-mode-cur-name');
  const modeCurDescEl = overlay.querySelector('#nk-mode-cur-desc');
  const modeArrowEl = overlay.querySelector('#nk-mode-arrow');
  const modeDrawer = overlay.querySelector('#nk-mode-drawer');
  const modesListEl = overlay.querySelector('#nk-modes-list');
  const modeDrawerCloseBtn = overlay.querySelector('#nk-mode-drawer-close');

  const nekketsuBuildWrap = overlay.querySelector('#nk-nekketsu-build-wrap');
  const bj1InfoPanel = overlay.querySelector('#nk-bj1-info-panel');
  const remainText = overlay.querySelector('#nk-remain-text');
  const presetTabsEl = overlay.querySelector('#nk-preset-tabs');
  const customTabsEl = overlay.querySelector('#nk-custom-tabs');
  const archBadge = overlay.querySelector('#nk-arch-badge');
  const derivedBox = overlay.querySelector('#nk-derived-box');
  const statsBox = overlay.querySelector('#nk-stats-box');

  const skillTriggerBtn = overlay.querySelector('#nk-skill-trigger');
  const ultEmblemEl = overlay.querySelector('#nk-ult-emblem');
  const ultTagEl = overlay.querySelector('#nk-ult-tag');
  const ultCdEl = overlay.querySelector('#nk-ult-cd');
  const ultNameEl = overlay.querySelector('#nk-ult-name');
  const ultDescEl = overlay.querySelector('#nk-ult-desc');
  const ultArrowEl = overlay.querySelector('#nk-ult-arrow');
  const skillDrawer = overlay.querySelector('#nk-skill-drawer');
  const skillsListEl = overlay.querySelector('#nk-skills-list');
  const skillDrawerCloseBtn = overlay.querySelector('#nk-skill-drawer-close');

  const launchHintEl = overlay.querySelector('#nk-launch-hint');
  const btnStartGame = overlay.querySelector('#nk-btn-start-game');

  const touchLayer = overlay.querySelector('#nk-touch-layer');
  const pcControlsBar = overlay.querySelector('#nk-pc-controls-bar');
  const pcModeTipEl = overlay.querySelector('#nk-pc-mode-tip');
  const pcSpLabelEl = overlay.querySelector('#nk-pc-sp-label');
  const pcBtnMoveList = overlay.querySelector('#nk-pc-btn-movelist');
  const dpadZone = overlay.querySelector('#nk-dpad-zone');
  const dpadBadge = overlay.querySelector('#nk-dpad-badge');
  const dpadArms = {
    up: overlay.querySelector('.nk-dpad-arm.up'),
    down: overlay.querySelector('.nk-dpad-arm.down'),
    left: overlay.querySelector('.nk-dpad-arm.left'),
    right: overlay.querySelector('.nk-dpad-arm.right'),
  };
  const btnSpecial = overlay.querySelector('#nk-btn-special');
  const spSweepEl = overlay.querySelector('#nk-sp-sweep');
  const spLabel = overlay.querySelector('#nk-sp-label');
  const spCd = overlay.querySelector('#nk-sp-cd');
  const spCondEl = overlay.querySelector('#nk-sp-cond');
  const btnPickupEl = overlay.querySelector('#nk-btn-pickup');
  const pickupLblEl = overlay.querySelector('#nk-pickup-lbl');
  let wasSpecialReady = false;

  function syncPcControlsGuide() {
    if (!pcControlsBar) return;
    const inStage = isOpen && game.screen !== 'lobby';
    const showPcGuide = inStage && !forceTouchPad && isConfirmedDesktopPC();
    pcControlsBar.style.display = showPcGuide ? 'flex' : 'none';
    if (showPcGuide) {
      const evId = game.ev?.eventId ?? game.currentEventId ?? (game.profile?.selectedMode ?? 0);
      if (pcModeTipEl) pcModeTipEl.textContent = PC_EVENT_TIPS[evId] || PC_EVENT_TIPS[0];
      if (pcSpLabelEl) {
        pcSpLabelEl.textContent = isSpecialAllowedInEvent(evId) ? '必杀(按条件)' : '必杀(仅擂台)';
      }
    }
    if (inStage && game.renderer && game.ev) {
      game.ev.viewWidth = game.renderer.updateCanvasSize();
    }
  }

  // ---- 3. 手机端自动横屏控制 ----
  function syncLandscapeOrientation() {
    if (!isOpen) {
      overlay.classList.remove('nk-portrait-rotated');
      if (pcControlsBar) pcControlsBar.style.display = 'none';
      return;
    }
    const rotated = isPortraitViewport();
    overlay.classList.toggle('nk-portrait-rotated', rotated);
    touchLayer.classList.toggle('visible', game.screen !== 'lobby' && (isMobileTouchMode() || forceTouchPad));
    syncPcControlsGuide();
    if (game.screen !== 'lobby' && game.renderer && game.ev) {
      game.ev.viewWidth = game.renderer.updateCanvasSize();
    }
  }
  window.addEventListener('resize', syncLandscapeOrientation);
  window.addEventListener('orientationchange', syncLandscapeOrientation);

  function requestMobileLandscape() {
    if (isMobileTouchMode()) {
      try {
        screen.orientation?.lock?.('landscape')?.catch?.(() => {});
      } catch {}
    }
    syncLandscapeOrientation();
  }

  // ---- 4. 初始化游戏引擎 ----
  const game = new BuaaNekketsuGame(gameCanvas, {
    initialNickname: getNickname?.() || '访客',
    initialOutfit: getOutfit?.(),
    isGuest: checkGuest(),
    storageSuffix: getStorageSuffix?.() || '',
    onScreenChange: (scr) => updateViewMode(scr),
    onMatchComplete: (summary) => {
      renderRecords();
      const rk = summary.rank || (summary.won ? 1 : 2);
      const medal = rk === 1 ? '🥇' : rk === 2 ? '🥈' : rk === 3 ? '🥉' : '🏁';
      const msg = rk === 1
        ? `🏆 恭喜 ${game.profile.nickname} 夺得【${summary.eventName}】第 1 名（${summary.score} 分）！`
        : `${medal} ${game.profile.nickname} 完成【${summary.eventName}】：第 ${rk} 名 · 得分 ${summary.score} 分`;
      pushRoomChat('sys', msg);
      if (showBanner) showBanner(msg);
    },
  });

  // ---- 5. 房间实时聊天与角色头顶气泡 ----
  function showSlotBubble(slotIdx, text, durationMs = 5200) {
    if (slotIdx < 0 || slotIdx > 3) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    slotBubbles[slotIdx] = { text: String(text || '').slice(0, 28), until: now + durationMs };
    syncBubbleDom();
  }

  function syncBubbleDom() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let i = 0; i < 4; i++) {
      const el = slotBubblesEls[i];
      if (!el) continue;
      const b = slotBubbles[i];
      const hasPerson = i === 0 || Boolean(roomInvited[i - 1]);
      if (hasPerson && b && b.text && now < b.until) {
        el.style.display = 'block';
        if (el.textContent !== b.text) el.textContent = b.text;
      } else {
        el.style.display = 'none';
      }
    }
  }

  function renderChatFeed() {
    chatFeedEl.innerHTML = '';
    chatMessages.slice(-24).forEach((m) => {
      const line = document.createElement('div');
      line.className = 'nk-chat-line ' + (m.kind || 'msg');
      if (m.kind === 'sys') {
        line.innerHTML = `<span class="nk-chat-sys-tag">系统</span><span>${escapeHtml(m.text)}</span>`;
      } else {
        line.innerHTML = `<span class="nk-chat-who" style="color:${m.color || '#7ee2ff'}">[${escapeHtml(m.sender)}]</span><span class="nk-chat-txt">${escapeHtml(m.text)}</span>`;
      }
      chatFeedEl.appendChild(line);
    });
    chatFeedEl.scrollTop = chatFeedEl.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function pushRoomChat(kind, text, sender = '', color = '#7ee2ff', slotIdx = -1) {
    chatMessages.push({ kind, text, sender, color });
    if (chatMessages.length > 40) chatMessages.shift();
    renderChatFeed();
    if (slotIdx >= 0 && text) showSlotBubble(slotIdx, text);
  }

  function sendPlayerRoomMessage(rawText) {
    const clean = String(rawText || '').trim().slice(0, 42);
    if (!clean) return;
    const myName = game.profile.nickname || '访客';
    pushRoomChat('msg', clean, myName, '#8ae6ff', 0);
    game.audio.sfxSelect();

    // 若房间内已有受邀伙伴，随机一位伙伴热情回应，营造真实等人开黑氛围
    const occupiedIndices = [1, 2, 3].filter((s) => Boolean(roomInvited[s - 1]));
    if (occupiedIndices.length > 0) {
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => {
        if (!isOpen || game.screen !== 'lobby') return;
        const pickSlot = occupiedIndices[Math.floor(Math.random() * occupiedIndices.length)];
        const mate = roomInvited[pickSlot - 1];
        if (!mate) return;
        const reply = TEAMMATE_REPLIES[Math.floor(Math.random() * TEAMMATE_REPLIES.length)];
        pushRoomChat('msg', reply, mate.name, '#ffd978', pickSlot);
      }, 650);
    }
  }

  // 渲染快捷喊话词条
  QUICK_CHAT_PHRASES.forEach((ph) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'nk-qchat-chip';
    chip.textContent = ph;
    chip.addEventListener('click', () => sendPlayerRoomMessage(ph));
    quickPhrasesEl.appendChild(chip);
  });

  chatSendBtn.addEventListener('click', () => {
    sendPlayerRoomMessage(chatInputEl.value);
    chatInputEl.value = '';
  });
  chatInputEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      sendPlayerRoomMessage(chatInputEl.value);
      chatInputEl.value = '';
    } else if (e.key === 'Escape') {
      e.preventDefault();
      chatInputEl.blur();
    }
  });
  chatInputEl.addEventListener('keyup', (e) => e.stopPropagation());

  function updateViewMode(screen) {
    const inStage = screen !== 'lobby';
    lobbyView.style.display = inStage ? 'none' : 'flex';
    stageView.classList.toggle('active', inStage);
    btnClose.style.display = inStage ? 'none' : 'inline-flex';
    btnBackLobby.style.display = inStage ? 'inline-flex' : 'none';
    btnTouch.style.display = inStage ? 'inline-flex' : 'none';
    if (recordsStrip) recordsStrip.style.display = inStage ? 'none' : '';

    const mobileMode = isMobileTouchMode();
    const autoCollapse = inStage && mobileMode;
    topbar.classList.toggle('collapsed', autoCollapse);
    floatMenuBtn.style.display = autoCollapse ? 'block' : 'none';
    if (floatMoveListBtn) floatMoveListBtn.style.display = autoCollapse ? 'block' : 'none';
    touchLayer.classList.toggle('visible', inStage && (mobileMode || forceTouchPad));
    syncLandscapeOrientation();

    if (!inStage) {
      if (moveListOpen) closeMoveList();
      resetAllTouchInputs();
      renderLobby();
      renderChatFeed();
      startPreviewLoop();
    } else {
      closeFloatingPanels();
      stopPreviewLoop();
    }
  }

  function setModeArrowVisual(open) {
    if (!modeArrowEl) return;
    modeArrowEl.classList.toggle('is-open', open);
    modeArrowEl.innerHTML = open
      ? `<span class="nk-ms-top">收起列表 ▴</span>`
      : `<span class="nk-ms-top">⇄ 切换游戏 ▾</span>`;
  }

  function closeFloatingPanels() {
    modeDrawerOpen = false;
    skillDrawerOpen = false;
    invitePopoverSlot = -1;
    if (modeDrawer) modeDrawer.style.display = 'none';
    if (skillDrawer) skillDrawer.style.display = 'none';
    if (invitePopover) invitePopover.style.display = 'none';
    setModeArrowVisual(false);
    if (ultArrowEl) ultArrowEl.textContent = '更换 ▴';
  }

  // ---- 6. 房间槽位与邀请逻辑 ----
  function buildCandidateList(tab) {
    const invitedKeys = new Set(roomInvited.filter(Boolean).map((m) => m.key));
    const invitedNames = new Set([game.profile.nickname, ...roomInvited.filter(Boolean).map((m) => m.name)]);
    if (tab === 'friends') {
      return CAMPUS_FRIENDS_POOL.map((f) => {
        const base = CPU_RIVAL_POOL[f.rivalIdx] || CPU_RIVAL_POOL[0];
        const rank = computeRankInfo({}, f.bonusStars);
        const arch = computeArchetypeInfo(base.stats);
        return {
          key: f.key,
          name: f.name,
          sub: f.status,
          joinLine: f.joinLine,
          hdCharId: f.hdCharId,
          outfit: { ...base.outfit },
          stats: { ...base.stats },
          skillId: base.skillId,
          ai: { ...base.ai },
          rank,
          archTag: arch.tag,
          alreadyInRoom: invitedKeys.has(f.key) || invitedNames.has(f.name),
        };
      });
    }

    const liveRemotes = (getNearbyPlayers?.() || []).slice(0, 6).map((rp, i) => {
      const fallback = CPU_RIVAL_POOL[i % CPU_RIVAL_POOL.length];
      const rpGuest = Boolean(rp.isGuest || !rp.name || rp.name === '访客');
      const rank = rpGuest ? GUEST_RANK_INFO : computeRankInfo({}, 8 + ((rp.id || i) * 3) % 16);
      const arch = computeArchetypeInfo(fallback.stats);
      const key = `live_${rp.id ?? i}_${rp.name}`;
      return {
        key,
        name: rp.name || '访客',
        sub: `距离 ${rp.dist ?? 12}m · 实时在线`,
        joinLine: '看到你的房间邀请啦，来战！',
        hdCharId: typeof rp.outfit?.hdCharId === 'number' ? rp.outfit.hdCharId : (i + 1) % 13,
        outfit: rp.outfit ? { ...fallback.outfit, ...rp.outfit } : { ...fallback.outfit },
        stats: { ...fallback.stats },
        skillId: fallback.skillId,
        ai: { ...fallback.ai },
        rank,
        archTag: arch.tag,
        alreadyInRoom: invitedKeys.has(key) || invitedNames.has(rp.name),
      };
    });

    const peers = DEFAULT_NEARBY_PEERS.map((nb) => {
      const base = CPU_RIVAL_POOL[nb.rivalIdx] || CPU_RIVAL_POOL[0];
      const rank = computeRankInfo({}, nb.bonusStars);
      const arch = computeArchetypeInfo(base.stats);
      return {
        key: nb.key,
        name: nb.name,
        sub: `距离 ${nb.dist}m · 操场热身中`,
        joinLine: nb.joinLine,
        hdCharId: nb.hdCharId,
        outfit: { ...base.outfit },
        stats: { ...base.stats },
        skillId: base.skillId,
        ai: { ...base.ai },
        rank,
        archTag: arch.tag,
        alreadyInRoom: invitedKeys.has(nb.key) || invitedNames.has(nb.name),
      };
    });

    return [...liveRemotes, ...peers];
  }

  function renderInvitePopover() {
    if (invitePopoverSlot < 1 || invitePopoverSlot > 3) {
      invitePopover.style.display = 'none';
      return;
    }
    invitePopover.style.display = 'flex';
    inviteTitle.textContent = `邀请伙伴加入 ${invitePopoverSlot + 1}号席位`;
    inviteTabBtns.forEach((b) => b.classList.toggle('active', b.dataset.itab === inviteTab));

    const list = buildCandidateList(inviteTab);
    inviteListEl.innerHTML = '';
    list.forEach((cand) => {
      const row = document.createElement('div');
      row.className = 'nk-fl-row' + (cand.alreadyInRoom ? ' disabled' : '');
      row.innerHTML = `
        <div class="nk-inv-info">
          <div class="nk-inv-name-row">
            <span class="nk-inv-name">${cand.name}</span>
            <span class="nk-inv-arch">${cand.archTag}</span>
            <span class="nk-rank-inline" style="color:${cand.rank.color}">${getRankBadgeSvg(cand.rank, 14)}${cand.rank.fullLabel}</span>
          </div>
          <div class="nk-inv-sub">${cand.sub}</div>
        </div>
        <button type="button" class="nk-inv-act" ${cand.alreadyInRoom ? 'disabled' : ''}>
          ${cand.alreadyInRoom ? '已在房间' : '邀请上台'}
        </button>
      `;
      if (!cand.alreadyInRoom) {
        row.querySelector('.nk-inv-act').addEventListener('click', (e) => {
          e.stopPropagation();
          const targetSlot = invitePopoverSlot;
          roomInvited[targetSlot - 1] = cand;
          invitePopoverSlot = -1;
          invitePopover.style.display = 'none';
          game.audio.sfxConfirm();
          renderLobby();
          pushRoomChat('sys', `${cand.name} 加入了 ${targetSlot + 1}号席位（已准备）`);
          pushRoomChat('msg', cand.joinLine || '准备就绪，随时开赛！', cand.name, '#ffd978', targetSlot);
        });
      }
      inviteListEl.appendChild(row);
    });
  }

  // ---- 7. 渲染大厅全部模块 ----
  function renderRoomSlots(activeModeObj) {
    const p = game.profile;
    const guest = checkGuest();
    const myRank = guest ? GUEST_RANK_INFO : computeRankInfo(game.records, 6);
    const presentCount = 1 + roomInvited.filter(Boolean).length;
    const isFull = presentCount >= 4;

    stageBgEl.style.backgroundImage = `url("${activeModeObj.stageBg}")`;
    venuePillEl.textContent = `📍 赛场预览：${activeModeObj.venueLabel}`;
    waitDotEl.classList.toggle('full', isFull);
    roomStatusTxt.textContent = isFull
      ? `房间 #3701 · 满员全员就绪 (4/4)`
      : `房间 #3701 · 等待伙伴加入 (${presentCount}/4)`;

    launchHintEl.querySelector('.nk-hint-line1').textContent = isFull
      ? `✓ 房间 4/4 满员就绪 · 即将同台竞技`
      : `⏳ 房间 ${presentCount}/4 人 · 空余席位开赛自动补齐对手`;

    for (let slot = 0; slot < 4; slot++) {
      const slotEl = slotEls[slot];
      const tagEl = slotTags[slot];
      const cv = slotCanvases[slot];
      const emptyCta = slotEmptyCtas[slot];
      const footEl = slotFootEls[slot];
      const kickBtn = slotKickBtns[slot];

      if (slot === 0) {
        slotEl.classList.add('occupied', 'is-host');
        slotEl.classList.remove('empty');
        tagEl.textContent = '👑 房主';
        cv.style.display = 'block';
        emptyCta.style.display = 'none';
        const starsTxt = (myRank.tierId === 'king' || myRank.tierId === 'guest') ? '' : '★'.repeat(Math.min(5, myRank.stars));
        footEl.innerHTML = `
          <div class="nk-foot-id">${guest ? '访客' : (p.nickname || '访客')}</div>
          <div class="nk-rank-plate" style="--rk-col:${myRank.color};--rk-bg:${myRank.bg}">
            ${getRankBadgeSvg(myRank, 24)}
            <div class="nk-rk-texts">
              <span class="nk-rk-name" style="color:${myRank.color}">${myRank.fullLabel}</span>
              ${starsTxt ? `<em class="nk-stars">${starsTxt}</em>` : ''}
            </div>
          </div>
        `;
      } else {
        const member = roomInvited[slot - 1];
        if (member) {
          slotEl.classList.add('occupied');
          slotEl.classList.remove('empty');
          tagEl.textContent = `✓ 已准备`;
          cv.style.display = 'block';
          emptyCta.style.display = 'none';
          if (kickBtn) kickBtn.style.display = 'inline-flex';
          const rk = member.rank || computeRankInfo({}, 10);
          const starsTxt = (rk.tierId === 'king' || rk.tierId === 'guest') ? '' : '★'.repeat(Math.min(5, rk.stars));
          footEl.innerHTML = `
            <div class="nk-foot-id">${member.name}</div>
            <div class="nk-rank-plate" style="--rk-col:${rk.color};--rk-bg:${rk.bg}">
              ${getRankBadgeSvg(rk, 24)}
              <div class="nk-rk-texts">
                <span class="nk-rk-name" style="color:${rk.color}">${rk.fullLabel}</span>
                ${starsTxt ? `<em class="nk-stars">${starsTxt}</em>` : ''}
              </div>
            </div>
          `;
        } else {
          slotEl.classList.remove('occupied');
          slotEl.classList.add('empty');
          tagEl.textContent = `${slot + 1}号待加入`;
          cv.style.display = 'none';
          emptyCta.style.display = 'flex';
          if (kickBtn) kickBtn.style.display = 'none';
          footEl.innerHTML = `
            <div class="nk-foot-id muted">虚席以待</div>
            <div class="nk-rank-plate empty-plate">
              <span class="nk-rk-empty">点击台座邀人</span>
            </div>
          `;
        }
      }
    }
    syncBubbleDom();
  }

  function renderLobby() {
    const p = game.profile;
    const activeSlot = game.getActivePreset();
    activeSlot.stats = normalizeStats(activeSlot.stats);
    const used = activeSlot.stats.hp + activeSlot.stats.atk + activeSlot.stats.tec + activeSlot.stats.spd;
    const remain = STAT_BUDGET - used;
    const derived = computeDerivedStats(activeSlot.stats);
    const arch = computeArchetypeInfo(activeSlot.stats);
    const skCd = getSkillCooldownSec(activeSlot.skillId, activeSlot.stats);

    const curMode = typeof p.selectedMode === 'number' && p.selectedMode >= 0 && p.selectedMode <= 4 ? p.selectedMode : 0;
    p.selectedMode = curMode;
    const isBj1Mode = curMode === 4;
    const activeModeObj = MODE_TILES.find((m) => m.modeId === curMode) || MODE_TILES[0];

    // 大厅整备期即按当前选定模式优先预解码全部预设关卡背景为 GPU ImageBitmap，赛中切房 0ms 瞬开
    if (!isBj1Mode) {
      preloadModeHd2dBgs(curMode);
    }

    // 1) 左侧面板：北京1号为单人模式 → 隐藏多人排队舞台与聊天栏，切换为专属单人航线选择面板
    const activeBj1Route = getBeijing1RouteById(p.bj1RouteId);
    p.bj1RouteId = activeBj1Route.id;
    if (roomDioramaEl) roomDioramaEl.style.display = isBj1Mode ? 'none' : 'flex';
    if (chatPanelEl) chatPanelEl.style.display = isBj1Mode ? 'none' : 'flex';
    if (bj1SoloPanel) bj1SoloPanel.style.display = isBj1Mode ? 'flex' : 'none';
    if (btnMoveList) btnMoveList.style.display = isBj1Mode ? 'none' : '';

    if (isBj1Mode) {
      const storageSuf = getStorageSuffix?.() || '';
      const career = loadBeijing1Career(storageSuf);
      const pilot = computeBeijing1PilotProfile(career);
      const pilotNick = checkGuest() ? '试飞访客' : (p.nickname || '北航机长');
      const rk = pilot.rank;
      const starStr = rk.tierId === 'king'
        ? `★${rk.stars}`
        : ('★'.repeat(Math.min(5, rk.stars)) + '☆'.repeat(Math.max(0, Math.min(5, rk.maxStars) - rk.stars)));

      // 左上 3D 老主楼停机坪展台背景 + 顶栏铭牌 & 当前航线角标
      if (bj1StageBgEl) bj1StageBgEl.style.backgroundImage = `url("${bgUrl('hd2d_bg_buaa_old_main.jpg')}")`;
      if (bj1StagePilotEl) {
        bj1StagePilotEl.innerHTML = `
          ${getBj1RankBadgeSvg(rk, 30)}
          <div class="nk-bj1-sp-meta">
            <div class="nk-bj1-sp-row1">
              <span class="nk-bj1-sp-name">${pilotNick}</span>
              <span class="nk-bj1-sp-tier" style="color:${rk.color}">${rk.fullLabel}</span>
            </div>
            <div class="nk-bj1-sp-row2">
              <span class="nk-bj1-sp-score">飞行分 ${pilot.pilotScore}</span>
              <span>评级 ${pilot.overallGrade}</span>
              <span>${pilot.totalFlights}次试飞</span>
            </div>
          </div>
        `;
      }
      if (bj1StageRouteEl) {
        bj1StageRouteEl.innerHTML = `
          <div class="nk-bj1-sr-badges">
            <span class="nk-bj1-route-tag" style="background:${activeBj1Route.tagColor}">${activeBj1Route.tag}</span>
            <span class="nk-bj1-route-stars">${activeBj1Route.stars}</span>
          </div>
          <div class="nk-bj1-sr-title">${activeBj1Route.name}</div>
          <div class="nk-bj1-sr-meta">${activeBj1Route.distanceKm} · ${activeBj1Route.waypoints.length}门 · 高${activeBj1Route.peakAltM}m · ${activeBj1Route.windLabel}</div>
        `;
      }
      if (bj1StageSummaryEl) bj1StageSummaryEl.textContent = activeBj1Route.summary;
      if (bj1RoutesSubEl) bj1RoutesSubEl.textContent = `${activeBj1Route.shortName} · ${activeBj1Route.summary}`;

      // 2×2 四航线选择卡（每卡附加该航线个人历史最佳评级章）
      if (bj1RoutesGridEl) {
        bj1RoutesGridEl.innerHTML = '';
        BEIJING1_ROUTES.forEach((rt) => {
          const isSel = rt.id === activeBj1Route.id;
          const rb = pilot.routeBest[rt.id];
          const bestTag = rb?.grade
            ? (rb.grade === '失败'
                ? `<span class="nk-bj1-rc-best" style="color:#ff9494">未通关</span>`
                : `<span class="nk-bj1-rc-best" style="color:${rb.grade === 'S' ? '#ffd458' : (rb.grade === 'A' ? '#7ef0a8' : '#84e4ff')}">最佳 ${rb.grade}</span>`)
            : `<span class="nk-bj1-rc-best" style="color:#78a2b8">待首飞</span>`;
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'nk-bj1-route-card' + (isSel ? ' active' : '');
          card.dataset.routeId = rt.id;
          card.innerHTML = `
            <div class="nk-bj1-rc-thumb">${buildBj1RouteSvg(rt, 84, 62, false)}</div>
            <div class="nk-bj1-rc-body">
              <div class="nk-bj1-rc-top">
                <span class="nk-bj1-rc-name">${isSel ? '❖ ' : ''}${rt.shortName}</span>
                <span class="nk-bj1-rc-stars">${rt.stars}</span>
              </div>
              <div class="nk-bj1-rc-meta">
                <span class="nk-bj1-rc-tag" style="background:${rt.tagColor}">${rt.tag}</span>
                <span>${rt.waypoints.length}门 · ${rt.distanceKm}</span>
                ${bestTag}
              </div>
            </div>
          `;
          card.addEventListener('click', () => {
            if (p.bj1RouteId === rt.id) return;
            p.bj1RouteId = rt.id;
            game.persistProfile();
            game.audio.sfxSelect();
            renderLobby();
          });
          bj1RoutesGridEl.appendChild(card);
        });
      }

      // 右侧页签 1：仿王者飞行水平总览 + 五维雷达与单项评级
      if (bj1HistCntEl) bj1HistCntEl.textContent = String(pilot.totalFlights);
      if (bj1RankHeroEl) {
        bj1RankHeroEl.innerHTML = `
          <div class="nk-bj1-rh-crest">${getBj1RankBadgeSvg(rk, 42)}</div>
          <div class="nk-bj1-rh-center">
            <div class="nk-bj1-rh-top">
              <span class="nk-bj1-rh-tier" style="color:${rk.color}">${rk.fullLabel}</span>
              <span class="nk-bj1-rh-stars">${starStr}</span>
            </div>
            <div class="nk-bj1-rh-score-row">
              <span class="nk-bj1-rh-score-lbl">飞行水平分</span>
              <span class="nk-bj1-rh-score-val">${pilot.pilotScore}</span>
            </div>
            <div class="nk-bj1-rh-sub">试飞 ${pilot.totalFlights} 次 · 通关率 ${pilot.completionRate}% · 均分 ${pilot.avgTotal100} · 最高 ${pilot.bestTotal100 || '—'}</div>
          </div>
          <div class="nk-bj1-rh-grade" style="border-color:${pilot.overallGradeColor}">
            <b style="color:${pilot.overallGradeColor}">${pilot.overallGrade}</b>
            <small>综合评级</small>
          </div>
        `;
      }
      if (bj1RadarSvgEl) {
        bj1RadarSvgEl.innerHTML = buildBj1RadarSvg(pilot.avgAttrs, pilot.totalFlights);
      }
      if (bj1AttrListEl) {
        bj1AttrListEl.innerHTML = BEIJING1_ATTR_META.map((m) => {
          const val = pilot.totalFlights > 0 ? pilot.avgAttrs[m.key] : 0;
          const ag = pilot.attrGrades[m.key];
          return `
            <div class="nk-bj1-attr-row">
              <span class="nk-bj1-attr-lbl">${m.full}</span>
              <div class="nk-bj1-attr-bar">
                <div class="nk-bj1-attr-fill" style="width:${val}%;background:${m.color}"></div>
              </div>
              <span class="nk-bj1-attr-val">${pilot.totalFlights > 0 ? val : '—'}</span>
              <span class="nk-bj1-attr-grd" style="color:${ag.color};background:${ag.bg}">${ag.grade}</span>
            </div>
          `;
        }).join('');
      }
      if (bj1LatestBarEl) {
        const latest = pilot.history[0];
        if (latest) {
          const gCol = latest.grade === 'S' ? '#ffd458' : (latest.grade === 'A' ? '#7ef0a8' : (latest.success ? '#84e4ff' : '#ff8585'));
          const latestLbl = latest.success ? `${latest.grade}级` : '试飞中止';
          bj1LatestBarEl.innerHTML = `
            <span class="nk-bj1-latest-txt">最近：<b style="color:${gCol}">${latestLbl}</b> · ${latest.routeName} · ${latest.total100}分（平稳${latest.smoothAvg}%）</span>
            <button type="button" class="nk-bj1-latest-btn" id="nk-bj1-go-hist">历史成绩 →</button>
          `;
        } else {
          bj1LatestBarEl.innerHTML = `
            <span class="nk-bj1-latest-txt">尚无试飞记录，完成首飞自动生成五维评分与飞行段位</span>
            <button type="button" class="nk-bj1-latest-btn" id="nk-bj1-go-hist">历史成绩 →</button>
          `;
        }
        bj1LatestBarEl.querySelector('#nk-bj1-go-hist')?.addEventListener('click', () => {
          game.audio.sfxSelect();
          setBj1RightTab('history');
        });
      }

      // 右侧页签 2：完整历史飞行成绩列表
      if (bj1HistSummaryEl) {
        bj1HistSummaryEl.innerHTML = `
          <span>共 ${pilot.totalFlights} 条试飞记录（通关 ${pilot.successCount} 次）</span>
          <span style="color:#ffe48a">最高综合 ${pilot.bestTotal100 || 0} 分 · 最高挑战 ${pilot.bestChallengeScore} 分</span>
        `;
      }
      if (bj1HistListEl) {
        if (!pilot.history.length) {
          bj1HistListEl.innerHTML = `
            <div class="nk-bj1-hist-empty">
              <b>暂无历史飞行成绩</b>
              <span>点击右下角「开始试飞」完成一次首都 36 号跑道起降，即可记录综合评分、五维属性评级与每趟航线战绩。</span>
            </div>
          `;
        } else {
          bj1HistListEl.innerHTML = pilot.history.map((rec) => {
            const gCol = rec.grade === 'S' ? '#ffd458' : (rec.grade === 'A' ? '#7ef0a8' : (rec.grade === 'B' ? '#84e4ff' : (rec.grade === 'C' ? '#c4b6ff' : '#ff7b7b')));
            const metricLine = rec.success
              ? `挑战 ${rec.score}分 · 平稳 ${rec.smoothAvg}% · ${rec.ringsCleared}/${rec.totalGates}门 · 接地 -${Number(rec.touchdownVs || 0).toFixed(2)}m/s · ${rec.violations || 0}违规`
              : `${rec.failTitle || '试飞中止'} · 挑战 ${rec.score}分 · 平稳 ${rec.smoothAvg}% · ${rec.ringsCleared}/${rec.totalGates}门 · ${rec.violations || 0}违规`;
            const attrsHtml = BEIJING1_ATTR_META.map((m) => {
              const av = Math.round(rec.attrs?.[m.key] ?? 0);
              const ag = gradeForAttrScore(av);
              return `<span class="nk-bj1-rec-apill">${m.label} <b style="color:${ag.color}">${av}·${ag.grade}</b></span>`;
            }).join('');
            return `
              <div class="nk-bj1-rec-item${rec.success ? '' : ' is-fail'}">
                <div class="nk-bj1-rec-badge" style="color:${gCol}">
                  <b>${rec.grade === '失败' ? '败' : rec.grade}</b>
                  <small>${rec.total100}分</small>
                </div>
                <div class="nk-bj1-rec-body">
                  <div class="nk-bj1-rec-top">
                    <span class="nk-bj1-rec-route">${rec.routeName || '标准五边首飞'} · ${formatBj1Dur(rec.durSec)}</span>
                    <span class="nk-bj1-rec-time">${formatBj1Date(rec.ts)}</span>
                  </div>
                  <div class="nk-bj1-rec-metrics">${metricLine}</div>
                  <div class="nk-bj1-rec-attrs">${attrsHtml}</div>
                </div>
              </div>
            `;
          }).join('');
        }
      }

      setBj1RightTab(bj1ActiveTab);
      if (isOpen && game.screen === 'lobby') startBj1ShowcaseLoop();
    } else {
      stopBj1ShowcaseLoop();
      renderRoomSlots(activeModeObj);
    }

    // 切换「热血四维加点构筑面板」与「北京1号精简玩法&历史面板」，并联动右下角出击提示（北京1号不含任何按键提示）
    if (nekketsuBuildWrap && bj1InfoPanel) {
      nekketsuBuildWrap.style.display = isBj1Mode ? 'none' : 'flex';
      bj1InfoPanel.style.display = isBj1Mode ? 'flex' : 'none';
    }
    const startMainSpan = btnStartGame?.querySelector('.nk-start-main');
    const hintL1 = launchHintEl.querySelector('.nk-hint-line1');
    const hintL2 = launchHintEl.querySelector('.nk-hint-line2');
    if (isBj1Mode) {
      if (hintL1) hintL1.textContent = `单人试飞 · 已选「${activeBj1Route.shortName}」`;
      if (hintL2) {
        hintL2.textContent = `${activeBj1Route.distanceKm} · ${activeBj1Route.waypoints.length} 座领航门 · 即刻起飞`;
        hintL2.style.display = '';
      }
      if (startMainSpan) startMainSpan.textContent = '▶ 开始试飞';
    } else if (curMode === 3) {
      if (hintL2) {
        hintL2.style.display = '';
        hintL2.textContent = isMobileTouchMode()
          ? '🥊 擂台解禁必杀！×跳 · □拳 · ○踢 · 满足条件按 △ 发动必杀（点上方「📖 出招说明」查看）'
          : '🥊 擂台解禁必杀！空格跳 · J拳 · K踢 · 满足条件按 U/△ 发动必杀（点上方「📖 出招说明」查看）';
      }
      if (startMainSpan) startMainSpan.textContent = '▶ 开始游戏';
    } else {
      if (hintL2) {
        hintL2.style.display = '';
        hintL2.textContent = isMobileTouchMode()
          ? '📜 原版规则：本项禁用个人必杀 · ×跳 · □拳 · ○踢 · L1拾取 · R1防（必杀仅擂台解禁）'
          : '📜 原版规则：本项禁用个人必杀 · 空格跳 · J拳 · K踢 · E拾取 · I防（必杀仅擂台解禁）';
      }
      if (startMainSpan) startMainSpan.textContent = '▶ 开始游戏';
    }

    // 2) 右上模块一：大型视觉化当前游戏入口卡（自带实景游戏背景图 + 醒目金边「⇄ 切换游戏」引导按钮）
    const cardArtUrl = activeModeObj.modeId === 4
      ? bgUrl('hd2d_bg_buaa_old_main.jpg')
      : activeModeObj.stageBg;
    if (modeCardBgEl) {
      modeCardBgEl.style.backgroundImage = `url("${cardArtUrl}")`;
    }
    if (modeTriggerBtn) {
      modeTriggerBtn.style.setProperty('--mode-glow', activeModeObj.glow);
    }
    modeEmblemEl.innerHTML = activeModeObj.svg;
    modeEmblemEl.style.background = activeModeObj.themeBg;
    modeEmblemEl.style.borderColor = activeModeObj.glow;
    modeEmblemEl.style.boxShadow = `0 0 14px ${activeModeObj.glow}55, inset 0 1px 0 rgba(255,255,255,0.40)`;
    modeTagEl.textContent = activeModeObj.tag;
    modeTagEl.style.background = activeModeObj.tagColor;
    modeVenueEl.textContent = `📍 ${activeModeObj.venueLabel}`;
    modeCurNameEl.textContent = activeModeObj.title;
    modeCurDescEl.textContent = activeModeObj.ruleDesc;
    setModeArrowVisual(modeDrawerOpen);

    modesListEl.innerHTML = '';
    MODE_TILES.forEach((m) => {
      const isSel = m.modeId === curMode;
      const optBg = m.modeId === 4 ? bgUrl('hd2d_bg_buaa_old_main.jpg') : m.stageBg;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'nk-fl-row nk-sk-opt nk-mode-opt' + (isSel ? ' active' : '');
      item.innerHTML = `
        <div class="nk-mode-opt-bg" style="background-image:url('${optBg}')"></div>
        <span class="nk-eq-cursor">${isSel ? '❖' : ''}</span>
        <div class="nk-mode-opt-ico" style="background:${m.themeBg};border-color:${m.glow}">
          ${m.svg}
        </div>
        <div class="nk-sk-opt-body">
          <div class="nk-sk-opt-top">
            <span class="nk-sk-opt-name">${m.title}</span>
            <span class="nk-sk-opt-tag" style="background:${m.tagColor}">${m.tag}</span>
            <span class="nk-mode-opt-venue">📍 ${m.venueLabel}</span>
          </div>
          <div class="nk-sk-opt-desc">${m.ruleDesc}</div>
        </div>
        <span class="nk-sk-opt-cd nk-mode-opt-badge">${isSel ? '当前已选' : m.durationTag}</span>
      `;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        p.selectedMode = m.modeId;
        game.persistProfile();
        modeDrawerOpen = false;
        modeDrawer.style.display = 'none';
        setModeArrowVisual(false);
        game.audio.sfxConfirm();
        renderLobby();
      });
      modesListEl.appendChild(item);
    });

    // 3) 右中模块二：【属性 · 加点 · 大招】三合一构筑框（仅在还有剩余未分配点数时轻提示）
    if (remain > 0) {
      remainText.style.display = 'inline-block';
      remainText.textContent = `余 ${remain} 点`;
    } else {
      remainText.style.display = 'none';
      remainText.textContent = '';
    }

    // (a) 4 系统方案 + 2 自定义（游客不可使用需要存档的自定义槽位）
    const guest = checkGuest();
    if (guest && p.activeSlotType === 'custom') {
      p.activeSlotType = 'preset';
    }
    presetTabsEl.innerHTML = '';
    DEFAULT_PRESETS.forEach((defP, idx) => {
      const isAct = p.activeSlotType !== 'custom' && p.activePresetIndex === idx;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nk-scheme-btn' + (isAct ? ' active' : '');
      b.innerHTML = `<small>系统${idx + 1}</small><span>${defP.shortLabel}</span>`;
      b.addEventListener('click', () => {
        p.activeSlotType = 'preset';
        p.activePresetIndex = idx;
        p.presets[idx] = {
          name: defP.name,
          shortLabel: defP.shortLabel,
          stats: { ...defP.stats },
          skillId: defP.skillId,
        };
        game.persistProfile();
        game.audio.sfxSelect();
        renderLobby();
      });
      presetTabsEl.appendChild(b);
    });

    customTabsEl.innerHTML = '';
    p.customPresets.forEach((cp, cIdx) => {
      const isAct = !guest && p.activeSlotType === 'custom' && p.activeCustomIndex === cIdx;
      const wrap = document.createElement('div');
      wrap.className = 'nk-custom-slot' + (isAct ? ' active' : '');
      if (guest) {
        wrap.style.opacity = '0.52';
        wrap.innerHTML = `
          <button type="button" class="nk-custom-load" title="游客无法使用自定义存档方案，请注册或登录">
            <small>需登录</small>
            <span>🔒自定${cIdx === 0 ? '一' : '二'}</span>
          </button>
          <button type="button" class="nk-custom-save" title="游客无法保存自定义方案">存</button>
        `;
        const warnGuest = (e) => {
          e.stopPropagation();
          if (showBanner) showBanner('🔒 游客无法保存自定义方案，请返回校园注册或登录');
        };
        wrap.querySelector('.nk-custom-load').addEventListener('click', warnGuest);
        wrap.querySelector('.nk-custom-save').addEventListener('click', warnGuest);
      } else {
        wrap.innerHTML = `
          <button type="button" class="nk-custom-load" title="切换到${cp.name}">
            <small>${cp.saved ? '已存' : '自定'}</small>
            <span>自定${cIdx === 0 ? '一' : '二'}</span>
          </button>
          <button type="button" class="nk-custom-save" title="将当前配点与大招存入【${cp.name}】">存</button>
        `;
        wrap.querySelector('.nk-custom-load').addEventListener('click', () => {
          p.activeSlotType = 'custom';
          p.activeCustomIndex = cIdx;
          game.persistProfile();
          game.audio.sfxSelect();
          renderLobby();
        });
        wrap.querySelector('.nk-custom-save').addEventListener('click', (e) => {
          e.stopPropagation();
          cp.stats = { ...activeSlot.stats };
          cp.skillId = activeSlot.skillId;
          cp.saved = true;
          p.activeSlotType = 'custom';
          p.activeCustomIndex = cIdx;
          game.persistProfile();
          game.audio.sfxConfirm();
          if (showBanner) showBanner(`💾 已存入【${cp.name}】`);
          renderLobby();
        });
      }
      customTabsEl.appendChild(wrap);
    });

    // (b) 单行合并展示：流派标签 + 核心属性芯片
    archBadge.textContent = `❖ ${arch.tag}`;
    archBadge.style.borderColor = arch.color;
    archBadge.style.boxShadow = `inset 0 0 12px ${arch.color}44`;

    derivedBox.innerHTML = `
      <div class="nk-achip"><span>生命</span><b>${derived.maxHp}</b></div>
      <div class="nk-achip"><span>普攻</span><b>${derived.normDmg}</b></div>
      <div class="nk-achip"><span>速移</span><b>${derived.moveSpd}</b></div>
      <div class="nk-achip"><span>抗退</span><b>${Math.round((1 - derived.kbResist) * 100 + 5)}%</b></div>
      <div class="nk-achip"><span>器械</span><b>${derived.weapMult}×</b></div>
    `;

    // (c) 紧凑 4 行潜能加点（单行附每点含义，省面积不臃肿）
    statsBox.innerHTML = '';
    STAT_META.forEach((m) => {
      const val = activeSlot.stats[m.key];
      const row = document.createElement('div');
      row.className = 'nk-stat-row-compact';
      let pipsHtml = '';
      for (let i = 1; i <= 10; i++) {
        const on = i <= val;
        const over = i > 6;
        pipsHtml += `<span class="nk-pip${on ? ' on' : ''}${over ? ' soft' : ''}" style="${on ? `--pip-col:${m.color}` : ''}"></span>`;
      }
      row.innerHTML = `
        <div class="nk-sc-left">
          <span class="nk-sc-name" style="color:${m.color}">${m.icon}${m.label}</span>
          <span class="nk-sc-desc">${m.shortDesc}</span>
        </div>
        <div class="nk-sc-right">
          <div class="nk-pips-bar" title="前 6 点满收益，7~10 点 0.6× 软递减">${pipsHtml}</div>
          <span class="nk-stat-num">${val}</span>
          <button type="button" class="nk-step-btn" data-act="dec">−</button>
          <button type="button" class="nk-step-btn" data-act="inc">+</button>
        </div>
      `;
      const btnDec = row.querySelector('[data-act="dec"]');
      const btnInc = row.querySelector('[data-act="inc"]');
      btnDec.disabled = val <= STAT_MIN;
      btnInc.disabled = val >= STAT_MAX || remain <= 0;
      const mutateStat = (nextVal) => {
        activeSlot.stats[m.key] = nextVal;
        if (!guest && p.activeSlotType === 'custom') activeSlot.saved = true;
        game.persistProfile();
        game.audio.sfxSelect();
        renderLobby();
      };
      btnDec.addEventListener('click', () => mutateStat(Math.max(STAT_MIN, val - 1)));
      btnInc.addEventListener('click', () => {
        if (remain <= 0) return;
        mutateStat(Math.min(STAT_MAX, val + 1));
      });
      statsBox.appendChild(row);
    });

    // (d) 构筑框内底部的必杀大招单选槽 & 浮动列表（展示原版触发条件）
    const activeSk = SPECIAL_SKILLS[activeSlot.skillId] || SPECIAL_SKILLS.dragon_feet;
    ultEmblemEl.innerHTML = getSkillIconSvg(activeSk.id, 42);
    ultTagEl.textContent = `条件：${activeSk.tag}`;
    ultTagEl.style.background = activeSk.color;
    ultCdEl.textContent = `擂台冷却 ${skCd}s`;
    ultNameEl.textContent = activeSk.name;
    ultDescEl.textContent = `${activeSk.conditionShort} · ${activeSk.desc}`;
    ultArrowEl.textContent = skillDrawerOpen ? '收起 ▾' : '更换 ▴';

    skillsListEl.innerHTML = '';
    SPECIAL_SKILL_LIST.forEach((sk) => {
      const isEq = sk.id === activeSk.id;
      const cd = getSkillCooldownSec(sk.id, activeSlot.stats);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'nk-fl-row nk-sk-opt' + (isEq ? ' active' : '');
      item.innerHTML = `
        <span class="nk-eq-cursor">${isEq ? '❖' : ''}</span>
        <div class="nk-sk-opt-ico">${getSkillIconSvg(sk.id, 34)}</div>
        <div class="nk-sk-opt-body">
          <div class="nk-sk-opt-top">
            <span class="nk-sk-opt-name">${sk.name}</span>
            <span class="nk-sk-opt-tag" style="background:${sk.color}">${sk.tag}</span>
          </div>
          <div class="nk-sk-opt-desc">${sk.conditionShort} · ${sk.desc}</div>
        </div>
        <span class="nk-sk-opt-cd">${cd}s</span>
      `;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        activeSlot.skillId = sk.id;
        if (!guest && p.activeSlotType === 'custom') activeSlot.saved = true;
        game.persistProfile();
        skillDrawerOpen = false;
        skillDrawer.style.display = 'none';
        game.audio.sfxConfirm();
        renderLobby();
      });
      skillsListEl.appendChild(item);
    });

    if (invitePopoverSlot >= 1) renderInvitePopover();
    renderRecords();
  }

  function renderRecords() {
    if ((game.profile?.selectedMode ?? 0) === 4) {
      const pilot = computeBeijing1PilotProfile(loadBeijing1Career(getStorageSuffix?.() || ''));
      const rk = pilot.rank;
      recordsStrip.innerHTML = `
        <span class="nk-rec-rank" style="color:${rk.color}">${getBj1RankBadgeSvg(rk, 16)}${rk.fullLabel}</span>
        <span style="color:#ffe48a">飞行分 ${pilot.pilotScore}</span>
        <span>综合评级 <b style="color:${pilot.overallGradeColor}">${pilot.overallGrade}</b></span>
        <span>通关 ${pilot.successCount}/${pilot.totalFlights}</span>
      `;
      return;
    }
    if (checkGuest()) {
      recordsStrip.innerHTML = `
        <span class="nk-rec-rank" style="color:${GUEST_RANK_INFO.color}">${getRankBadgeSvg(GUEST_RANK_INFO, 14)}段位：${GUEST_RANK_INFO.fullLabel}</span>
        <span>游客模式无段位 · 不存战绩</span>
      `;
      return;
    }
    const r = game.records;
    const rk = computeRankInfo(r, 6);
    recordsStrip.innerHTML = `
      <span class="nk-rec-rank" style="color:${rk.color}">${getRankBadgeSvg(rk, 14)}${rk.fullLabel}</span>
      <span>胜 ${r.wins}/${r.matches} 场</span>
      <span>击倒 ${r.totalKos || 0}</span>
    `;
  }

  // ---- 8. 房间舞台立绘动画与头顶气泡定时刷新 ----
  function startPreviewLoop() {
    if (previewRaf !== null) return;
    const tick = () => {
      if (!isOpen || game.screen !== 'lobby') {
        previewRaf = null;
        return;
      }
      previewFrame++;
      drawBuaaPortrait2D(
        slotCanvases[0],
        game.getPlayer1Outfit(),
        'buaa_hd',
        previewFrame,
        game.profile.classicCharId,
        game.profile.customOutfitIndex,
        game.profile.hdCharId,
        { transparent: true, calmIdle: true, teamId: 0, facing: 1 }
      );
      for (let s = 1; s <= 3; s++) {
        const m = roomInvited[s - 1];
        if (!m) continue;
        drawBuaaPortrait2D(
          slotCanvases[s],
          m.outfit,
          'buaa_hd',
          previewFrame + s * 19,
          0,
          0,
          m.hdCharId ?? s,
          { transparent: true, calmIdle: true, teamId: s, facing: s >= 2 ? -1 : 1 }
        );
      }
      if (previewFrame % 15 === 0) syncBubbleDom();
      previewRaf = requestAnimationFrame(tick);
    };
    previewRaf = requestAnimationFrame(tick);
  }

  function stopPreviewLoop() {
    if (previewRaf !== null) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
    stopBj1ShowcaseLoop();
  }

  // ---- 9. 绑定大厅交互事件 ----
  topBtn?.addEventListener('click', () => openModal(-1));
  btnClose.addEventListener('click', () => closeModal());
  btnBackLobby.addEventListener('click', () => {
    closeMoveList();
    resetAllTouchInputs();
    game.setPaused(false);
    game.audio.sfxSelect();
    game.openLobby();
  });
  btnMute.addEventListener('click', () => {
    const next = !game.audio.isMuted();
    game.audio.setMuted(next);
    btnMute.textContent = next ? '🔇 静音' : '🔊 音效';
  });
  btnTouch.addEventListener('click', () => {
    forceTouchPad = !forceTouchPad;
    touchLayer.classList.toggle('visible', game.screen !== 'lobby' && (isMobileTouchMode() || forceTouchPad));
    syncPcControlsGuide();
  });
  floatMenuBtn.addEventListener('click', () => {
    topbar.classList.toggle('collapsed');
  });

  slotEls.forEach((el, slot) => {
    if (slot === 0) return;
    el.addEventListener('click', (e) => {
      if (e.target.closest('.nk-slot-kick')) return;
      if (roomInvited[slot - 1]) return;
      e.stopPropagation();
      modeDrawerOpen = false;
      modeDrawer.style.display = 'none';
      setModeArrowVisual(false);
      skillDrawerOpen = false;
      skillDrawer.style.display = 'none';
      ultArrowEl.textContent = '更换 ▴';
      invitePopoverSlot = invitePopoverSlot === slot ? -1 : slot;
      game.audio.sfxSelect();
      renderInvitePopover();
    });
  });
  slotKickBtns.forEach((btn, slot) => {
    if (!btn || slot === 0) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const prev = roomInvited[slot - 1];
      roomInvited[slot - 1] = null;
      slotBubbles[slot] = { text: '', until: 0 };
      game.audio.sfxSelect();
      renderLobby();
      if (prev) pushRoomChat('sys', `${prev.name} 已离开 ${slot + 1}P 席位`);
    });
  });
  inviteTabBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      inviteTab = btn.dataset.itab || 'nearby';
      game.audio.sfxSelect();
      renderInvitePopover();
    });
  });
  inviteCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    invitePopoverSlot = -1;
    invitePopover.style.display = 'none';
  });

  modeTriggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    invitePopoverSlot = -1;
    invitePopover.style.display = 'none';
    skillDrawerOpen = false;
    skillDrawer.style.display = 'none';
    ultArrowEl.textContent = '更换 ▴';
    modeDrawerOpen = !modeDrawerOpen;
    modeDrawer.style.display = modeDrawerOpen ? 'flex' : 'none';
    setModeArrowVisual(modeDrawerOpen);
    game.audio.sfxSelect();
  });
  modeDrawerCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    modeDrawerOpen = false;
    modeDrawer.style.display = 'none';
    setModeArrowVisual(false);
  });

  skillTriggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    invitePopoverSlot = -1;
    invitePopover.style.display = 'none';
    modeDrawerOpen = false;
    modeDrawer.style.display = 'none';
    setModeArrowVisual(false);
    skillDrawerOpen = !skillDrawerOpen;
    skillDrawer.style.display = skillDrawerOpen ? 'flex' : 'none';
    ultArrowEl.textContent = skillDrawerOpen ? '收起 ▾' : '更换 ▴';
    game.audio.sfxSelect();
  });
  skillDrawerCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skillDrawerOpen = false;
    skillDrawer.style.display = 'none';
    ultArrowEl.textContent = '更换 ▴';
  });

  overlay.addEventListener('pointerdown', (e) => {
    if (modeDrawerOpen && !modeDrawer.contains(e.target) && !modeTriggerBtn.contains(e.target)) {
      modeDrawerOpen = false;
      modeDrawer.style.display = 'none';
      setModeArrowVisual(false);
    }
    if (skillDrawerOpen && !skillDrawer.contains(e.target) && !skillTriggerBtn.contains(e.target)) {
      skillDrawerOpen = false;
      skillDrawer.style.display = 'none';
      ultArrowEl.textContent = '更换 ▴';
    }
    if (invitePopoverSlot >= 1 && !invitePopover.contains(e.target) && !e.target.closest('.nk-room-slot')) {
      invitePopoverSlot = -1;
      invitePopover.style.display = 'none';
    }
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('buaa-bj1-career-updated', () => {
      if (isOpen && game.screen === 'lobby' && (game.profile?.selectedMode ?? 0) === 4) {
        renderLobby();
      }
    });
  }

  btnStartGame.addEventListener('click', () => {
    closeFloatingPanels();
    const selMode = game.profile.selectedMode ?? 0;
    if (selMode === 4) {
      const routeId = game.profile.bj1RouteId || BEIJING1_ROUTES[0].id;
      game.audio.sfxConfirm();
      closeModal();
      if (typeof window !== 'undefined' && (window.__beijing1Flight || window.__ensureBeijing1Flight)) {
        const launchOpts = {
          storageSuffix: getStorageSuffix?.() || '',
          onClose: () => openModal(4, false),
        };
        if (window.__beijing1Flight) {
          window.__beijing1Flight.open(routeId, launchOpts);
        } else {
          window.__ensureBeijing1Flight().then((fl) => fl?.open?.(routeId, launchOpts)).catch(() => {});
        }
      } else if (showBanner) {
        showBanner('请在校园漫游界面启动「北京一号」试飞模拟器');
      }
      return;
    }
    game.syncCampusIdentity(getNickname?.(), getOutfit?.());
    const mode = Math.max(0, Math.min(3, selMode));
    game.startQuickMatch(mode, roomInvited);
  });

  gameCanvas.addEventListener('pointerdown', () => {
    if (game.screen === 'event_intro' || game.screen === 'event_result' || game.screen === 'cup_result') {
      game.tapCanvasConfirm();
    }
  });

  // ---- 9.5 「📖 出招说明」弹窗渲染与开关（局内打开自动暂停，关闭恢复） ----
  function renderMoveListContent() {
    const activePreset = game.getActivePreset();
    const mySkillId = game.fighters?.[0]?.pvpSkillId || activePreset?.skillId || 'dragon_feet';
    const curEvId = game.screen === 'lobby'
      ? (game.profile?.selectedMode ?? 0)
      : (game.ev?.eventId ?? game.currentEventId ?? 0);
    const inBattleRoyal = isSpecialAllowedInEvent(curEvId);
    const evNames = ['南路冲刺 (16房越野)', '体能障碍 (8房障碍屋)', '爬杆打球 (奥运体育馆)', '操场擂台 (格斗淘汰赛)'];
    const curEvTitle = evNames[curEvId] || '北航热血大运动会';

    const isMobMoveList = isMobileTouchMode();
    const skillsHtml = SPECIAL_SKILL_LIST.map((sk) => {
      const isMine = sk.id === mySkillId;
      const condText = isMobMoveList
        ? String(sk.conditionFull || '').replace(/按U/g, '按 △').replace(/U\/J/g, '△/□')
        : sk.conditionFull;
      return `
        <div class="nk-ml-skill-item${isMine ? ' mine' : ''}">
          <div class="nk-ml-sk-ico">${getSkillIconSvg(sk.id, 30)}</div>
          <div class="nk-ml-sk-info">
            <div class="nk-ml-sk-top">
              <span class="nk-ml-sk-name">${sk.name}</span>
              ${isMine ? '<span class="nk-ml-eq-tag">★ 当前装备</span>' : ''}
              <span class="nk-ml-cond-tag" style="background:${sk.color}">${sk.tag}</span>
            </div>
            <div class="nk-ml-sk-cond">${condText}</div>
            <div class="nk-ml-sk-orig">${sk.fcOrigin || ''}</div>
          </div>
        </div>
      `;
    }).join('');

    const keysSectionHd = isMobMoveList
      ? '🎮 触控按键说明（左侧十字方向键 + 右侧 ○ × □ △ 手柄）'
      : '🎮 按键对照（左侧传统十字键 + 右侧日式 ○ × □ △ 手柄 / PC 键盘）';
    const keysGridHtml = isMobMoveList
      ? `
        <div class="nk-ml-kcard"><span class="nk-ml-sym dpad">✚</span><div><b>十字方向键</b><small>四向移动、贴近爬梯/爬杆按上攀爬；<b>双击左/右 = 疾跑冲刺</b></small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym crs">×</span><div><b>× 跳跃</b><small>起跳越障、落水连按游泳上岸、高台连跳</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym sq">□</span><div><b>□ 拳</b><small>三段直拳连击、疾跑冲拳、手持武器挥击；擂台赛可配合条件触发拳系必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym cir">○</span><div><b>○ 踢</b><small>飞踢、空中跃踢、疾跑飞踢；擂台赛可配合条件触发腿系必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym tri">△</span><div><b>△ 必杀技</b><small><b>仅擂台赛可用</b>：满足下方条件（空中/着地/蓄力/方向/疾跑）时发动个人必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym util">L1/R1</span><div><b>L1 拾取·扔下 / R1 防御</b><small>拾取/投掷武器、喝药回血、抓起倒地对手投掷；按住防御大幅减伤</small></div></div>
      `
      : `
        <div class="nk-ml-kcard"><span class="nk-ml-sym dpad">✚</span><div><b>十字键 / WASD·方向键</b><small>四向移动、贴近爬梯/爬杆按上攀爬；<b>双击左/右 = 疾跑冲刺</b></small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym crs">×</span><div><b>× 跳跃 / Space</b><small>起跳越障、落水连按游泳上岸、高台连跳</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym sq">□</span><div><b>□ 拳 / J</b><small>三段直拳连击、疾跑冲拳、手持武器挥击；擂台赛可配合条件触发拳系必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym cir">○</span><div><b>○ 踢 / K</b><small>飞踢、空中跃踢、疾跑飞踢；擂台赛可配合条件触发腿系必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym tri">△</span><div><b>△ 必杀技 / U·Shift</b><small><b>仅擂台赛可用</b>：满足下方条件（空中/着地/蓄力/方向/疾跑）时发动个人必杀</small></div></div>
        <div class="nk-ml-kcard"><span class="nk-ml-sym util">L1/R1</span><div><b>拾取·扔下 (E) / 防御 (I)</b><small>拾取/投掷武器、喝药回血、抓起倒地对手投掷；按住防御大幅减伤</small></div></div>
      `;

    moveListBody.innerHTML = `
      <div class="nk-ml-rule-banner ${inBattleRoyal ? 'unlocked' : 'locked'}">
        <div class="nk-ml-rb-icon">${inBattleRoyal ? '🔥' : '📜'}</div>
        <div class="nk-ml-rb-txt">
          <strong>原版 1990 FC《热血进行曲》核心规则 · 当前：${curEvTitle}</strong>
          <span>${
            inBattleRoyal
              ? '① 本项【格斗擂台赛】唯一解锁全部角色必杀技（须满足方向+拳/踢、着地瞬间、长按蓄力、空中按键或双击疾跑条件）！② 高台左右两侧为原版绿铁丝网护墙，前侧无绳为悬崖断口——将对手打至 0 血或摔下前缘高台即刻【淘汰】！'
              : '① 越野、障碍屋、爬杆打球【严禁使用个人必杀技】（仅第4项擂台赛可用）；② 全赛事通用原版铁律：任何选手体力被打到 0 即刻【淘汰】永久退出本场（切房不复活；若其余3人全淘汰则存活者直接获胜）！③ 爬杆赛双杆紧邻，可跨杆挥拳踹落隔壁对手！'
          }</span>
        </div>
      </div>

      <div class="nk-ml-section-hd">${keysSectionHd}</div>
      <div class="nk-ml-keys-grid">${keysGridHtml}</div>

      <div class="nk-ml-section-hd">⚡ 10 大原版必杀技触发条件表（仅限第 4 项【操场擂台赛】）</div>
      <div class="nk-ml-skills-grid">${skillsHtml}</div>
    `;

    if (moveListPauseTip) {
      moveListPauseTip.textContent = game.screen === 'playing'
        ? '⏸ 对局已自动暂停 · 关闭本弹窗后立即继续比赛'
        : '💡 局内随时可点击顶部「📖 出招说明」暂停查看';
    }
  }

  function openMoveList() {
    closeFloatingPanels();
    moveListOpen = true;
    renderMoveListContent();
    if (moveListModal) moveListModal.style.display = 'flex';
    if (game.screen === 'playing') {
      resetAllTouchInputs();
      game.setPaused(true);
    }
    game.audio.sfxSelect();
  }

  function closeMoveList() {
    if (!moveListOpen) return;
    moveListOpen = false;
    if (moveListModal) moveListModal.style.display = 'none';
    resetAllTouchInputs();
    game.setPaused(false);
  }

  btnMoveList?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (moveListOpen) closeMoveList();
    else openMoveList();
  });
  floatMoveListBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (moveListOpen) closeMoveList();
    else openMoveList();
  });
  pcBtnMoveList?.addEventListener('click', (e) => {
    e.stopPropagation();
    openMoveList();
  });
  moveListCloseBtn?.addEventListener('click', () => closeMoveList());
  moveListOkBtn?.addEventListener('click', () => closeMoveList());
  moveListModal?.addEventListener('pointerdown', (e) => {
    if (e.target === moveListModal) closeMoveList();
  });

  // ---- 10. 左侧传统十字键（4/8向触控 + 竖屏 90° 重映射 + 原版双击左/右疾跑） ----
  let dpadPointerId = null;
  let lastTapDir = '';
  let lastTapTime = 0;
  let dpadDashActive = false;
  let currentDpadDirX = '';

  function setDpadVisual(dirs) {
    dpadArms.up?.classList.toggle('active', !!dirs.up);
    dpadArms.down?.classList.toggle('active', !!dirs.down);
    dpadArms.left?.classList.toggle('active', !!dirs.left);
    dpadArms.right?.classList.toggle('active', !!dirs.right);
    dpadZone?.classList.toggle('sprinting', dpadDashActive);
    if (dpadBadge) {
      dpadBadge.textContent = dpadDashActive ? '⚡ 疾跑冲刺中' : '十字键 · 双击疾跑';
    }
  }

  function updateDpad(clientX, clientY, isInitialDown = false) {
    if (!dpadZone) return;
    const rect = dpadZone.getBoundingClientRect();
    const span = Math.max(rect.width, rect.height) || 128;
    const half = span * 0.5;
    const dead = Math.max(8, half * 0.16);
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const rotated = overlay.classList.contains('nk-portrait-rotated');
    const dx = rotated ? rawY : rawX;
    const dy = rotated ? -rawX : rawY;

    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const left = dx < -dead && absX >= absY * 0.42;
    const right = dx > dead && absX >= absY * 0.42;
    const up = dy < -dead && absY >= absX * 0.42;
    const down = dy > dead && absY >= absX * 0.42;

    const nextDirX = left ? 'left' : right ? 'right' : '';
    if (nextDirX && (isInitialDown || nextDirX !== currentDpadDirX)) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (lastTapDir === nextDirX && now - lastTapTime <= 340) {
        dpadDashActive = true;
      } else if (isInitialDown || currentDpadDirX !== nextDirX) {
        dpadDashActive = false;
      }
      lastTapDir = nextDirX;
      lastTapTime = now;
    } else if (!nextDirX && currentDpadDirX) {
      dpadDashActive = false;
    }
    currentDpadDirX = nextDirX;

    game.setVirtualKey('left', left);
    game.setVirtualKey('right', right);
    game.setVirtualKey('up', up);
    game.setVirtualKey('down', down);
    game.setVirtualDash(dpadDashActive && Boolean(nextDirX));
    setDpadVisual({ left, right, up, down });
  }

  function resetDpad() {
    dpadPointerId = null;
    dpadDashActive = false;
    currentDpadDirX = '';
    game.setVirtualKey('left', false);
    game.setVirtualKey('right', false);
    game.setVirtualKey('up', false);
    game.setVirtualKey('down', false);
    game.setVirtualDash(false);
    setDpadVisual({ left: false, right: false, up: false, down: false });
  }

  dpadZone?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dpadPointerId = e.pointerId;
    try { dpadZone.setPointerCapture?.(e.pointerId); } catch {}
    updateDpad(e.clientX, e.clientY, true);
  });
  dpadZone?.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dpadPointerId) return;
    e.preventDefault();
    updateDpad(e.clientX, e.clientY, false);
  });
  dpadZone?.addEventListener('pointerup', (e) => { if (e.pointerId === dpadPointerId) resetDpad(); });
  dpadZone?.addEventListener('pointercancel', (e) => { if (e.pointerId === dpadPointerId) resetDpad(); });

  const touchActionResetters = [];
  function resetAllTouchInputs() {
    resetDpad();
    for (const fn of touchActionResetters) fn();
  }

  function bindTouchAction(btnId, action) {
    const el = overlay.querySelector(btnId);
    if (!el) return;
    let activePtr = null;
    const clearBtn = () => {
      activePtr = null;
      el.classList.remove('pressed');
      game.setVirtualKey(action, false);
    };
    touchActionResetters.push(clearBtn);
    const down = (e) => {
      e.preventDefault();
      activePtr = e.pointerId;
      try { el.setPointerCapture?.(e.pointerId); } catch {}
      el.classList.add('pressed');
      if (game.screen === 'event_intro') {
        game.tapCanvasConfirm();
        return;
      }
      if (game.screen === 'event_result' || game.screen === 'cup_result') {
        if (action === 'jump' || action === 'kick_only' || action === 'punch') game.tapCanvasConfirm();
        return;
      }
      game.setVirtualKey(action, true);
    };
    const up = (e) => {
      if (activePtr !== null && e.pointerId !== undefined && e.pointerId !== activePtr) return;
      e.preventDefault();
      clearBtn();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  bindTouchAction('#nk-btn-jump', 'jump');
  bindTouchAction('#nk-btn-punch', 'punch');
  bindTouchAction('#nk-btn-kick', 'kick_only');
  bindTouchAction('#nk-btn-pickup', 'pickup');
  bindTouchAction('#nk-btn-guard', 'guard');
  bindTouchAction('#nk-btn-special', 'special');

  window.addEventListener('blur', () => {
    if (isOpen) resetAllTouchInputs();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen) {
      if (moveListOpen) {
        e.preventDefault();
        closeMoveList();
        return;
      }
      if (document.activeElement === chatInputEl) {
        chatInputEl.blur();
        return;
      }
      e.preventDefault();
      if (modeDrawerOpen || skillDrawerOpen || invitePopoverSlot >= 1) {
        closeFloatingPanels();
        return;
      }
      closeModal();
    }
  });

  function openModal(focusEventId = -1, directLaunch = false) {
    game.syncAuthState({
      isGuest: checkGuest(),
      storageSuffix: getStorageSuffix?.() || '',
      nickname: getNickname?.(),
      outfit: getOutfit?.(),
    });
    if (focusEventId >= 0 && focusEventId <= 4) {
      game.profile.selectedMode = focusEventId;
      game.persistProfile();
    }
    isOpen = true;
    clearMovementKeys?.();
    overlay.classList.add('open');
    requestMobileLandscape();
    game.setActive(true);
    if (directLaunch && focusEventId >= 0 && focusEventId <= 3) {
      game.startQuickMatch(focusEventId, roomInvited);
    } else {
      showSlotBubble(0, '欢迎来到运动会房间，一起热身吧！', 5500);
      game.openLobby();
    }
  }

  function closeModal() {
    isOpen = false;
    clearTimeout(replyTimer);
    closeMoveList();
    closeFloatingPanels();
    stopPreviewLoop();
    stopBj1ShowcaseLoop();
    resetAllTouchInputs();
    game.setPaused(false);
    game.setActive(false);
    overlay.classList.remove('open', 'nk-portrait-rotated');
    try {
      screen.orientation?.unlock?.();
    } catch {}
  }

  function update() {
    if (isOpen && game.screen === 'playing') {
      const snap = game.getHudSnapshot();
      if (snap) {
        const spAllowed = Boolean(snap.specialAllowed);
        const onCd = spAllowed && !snap.cdReady;
        const charging = spAllowed && snap.chargeRatio > 0.05;
        const readyNow = spAllowed && snap.ready;

        btnSpecial.classList.toggle('is-locked', !spAllowed);
        btnSpecial.classList.toggle('on-cd', onCd);
        btnSpecial.classList.toggle('is-charging', charging);
        btnSpecial.classList.toggle('is-ready', readyNow);

        if (!wasSpecialReady && readyNow) {
          btnSpecial.classList.remove('just-ready');
          void btnSpecial.offsetWidth;
          btnSpecial.classList.add('just-ready');
        }
        wasSpecialReady = readyNow;

        spLabel.textContent = '必杀';
        if (!spAllowed) {
          spCd.textContent = '';
          spSweepEl.style.background = 'none';
          if (spCondEl) spCondEl.textContent = '擂台限定';
        } else if (onCd) {
          spCd.textContent = snap.cdDisplay;
          const progDeg = Math.max(0, Math.min(360, snap.cdRatio * 360));
          const leadStart = Math.max(0, progDeg - 6).toFixed(1);
          const degStr = progDeg.toFixed(1);
          spSweepEl.style.background = `conic-gradient(from 0deg, rgba(255,255,255,0.12) 0deg ${leadStart}deg, rgba(235,248,255,0.78) ${degStr}deg, rgba(4,6,12,0.82) ${degStr}deg 360deg)`;
          if (spCondEl) spCondEl.textContent = snap.skillName || '冷却中';
        } else if (charging) {
          spCd.textContent = '';
          const deg = Math.round(snap.chargeRatio * 360);
          spSweepEl.style.background = `conic-gradient(from 0deg, rgba(255,232,102,0.62) 0deg ${deg}deg, rgba(16,28,40,0.45) ${deg}deg 360deg)`;
          if (spCondEl) spCondEl.textContent = snap.chargeRatio >= 1 ? '蓄满·松开!' : '蓄力中…';
        } else {
          spCd.textContent = '';
          spSweepEl.style.background = 'none';
          if (spCondEl) spCondEl.textContent = readyNow ? `${snap.skillName} 可发!` : (snap.conditionCue || snap.skillName);
        }

        if (pickupLblEl) pickupLblEl.textContent = snap.holdingItem ? '扔下' : '拾取';
        if (btnPickupEl) btnPickupEl.classList.toggle('holding', !!snap.holdingItem);
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.__buaaNekketsu = {
      openLobby: (evId = -1) => openModal(evId, false),
      startEvent: (evId = 0) => {
        openModal(evId, true);
        game.tapCanvasConfirm();
      },
      setTouchVisible: (v) => {
        forceTouchPad = !!v;
        touchLayer.classList.toggle('visible', game.screen !== 'lobby' && (isMobileTouchMode() || forceTouchPad));
        syncPcControlsGuide();
      },
      openMoveList: () => openMoveList(),
      closeMoveList: () => closeMoveList(),
      sendRoomChat: (txt) => sendPlayerRoomMessage(txt),
      close: () => closeModal(),
      getGame: () => game,
      getNearbyVenue: () => null,
    };
  }

  return {
    update,
    openLobby: (evId = -1) => openModal(evId, false),
    close: () => closeModal(),
    isOpen: () => isOpen,
    syncCampusOutfit: (outfit) => {
      game.syncCampusIdentity(null, outfit);
      if (isOpen && game.screen === 'lobby') renderLobby();
    },
    syncAuthState: () => {
      game.syncAuthState({
        isGuest: checkGuest(),
        storageSuffix: getStorageSuffix?.() || '',
        nickname: getNickname?.(),
        outfit: getOutfit?.(),
      });
      if (isOpen && game.screen === 'lobby') renderLobby();
    },
  };
}
