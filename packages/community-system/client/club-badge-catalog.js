/**
 * CampusSuite 小组 / 社团预设徽章目录（119 款 Solar Bold Duotone 手机皮肤风纯扁平双层矢量 × 10 套莫兰迪治愈底色）
 * - 纯结构化预设令牌 `preset:<iconId>:<paletteId>`，100% 向后兼容既有 91 款 + 新增 28 款科技赛博与艺术创作 ID
 * - 全部 119 枚专业设计师开源双层矢量（CC BY 4.0 · Iconify Solar Icons），经横纵轴严格几何对称居中 + 78% 档视觉面积校准
 * - 涵盖：社团徽章(21) + 自习读书(20) + 习惯目标(14) + 科技赛博(14) + 艺术创作(14) + 学科专业(10) + 校园特色(8) + 运动户外(10) + 校园日常(8)
 */
import { CLUB_BADGE_SOLAR_SVGS } from './club-badge-solar-svgs.js';

export const CLUB_BADGE_PALETTES = [
  { id: 'buaa_blue',   label: '雾海晴蓝', bg: '#659FE2', bg1: '#659FE2', fg: '#FFFDF9', accent: '#659FE2', border: '#8AB8EC', dark: true  },
  { id: 'tomato_red',  label: '奶霜珊瑚', bg: '#E87C73', bg1: '#E87C73', fg: '#FFFDF9', accent: '#E87C73', border: '#F09D96', dark: true  },
  { id: 'jade_mint',   label: '鼠尾草绿', bg: '#5FB896', bg1: '#5FB896', fg: '#FFFDF9', accent: '#5FB896', border: '#85CBAF', dark: true  },
  { id: 'amber_wood',  label: '暖杏曲奇', bg: '#EBA662', bg1: '#EBA662', fg: '#FFFDF9', accent: '#EBA662', border: '#F2BC87', dark: true  },
  { id: 'sakura_rose', label: '蔷薇豆沙', bg: '#DF82AE', bg1: '#DF82AE', fg: '#FFFDF9', accent: '#DF82AE', border: '#EAA2C4', dark: true  },
  { id: 'violet_star', label: '星雾紫罗', bg: '#8488DE', bg1: '#8488DE', fg: '#FFFDF9', accent: '#8488DE', border: '#A5A8E8', dark: true  },
  { id: 'slate_geek',  label: '静谧暮蓝', bg: '#455573', bg1: '#455573', fg: '#FFFDF9', accent: '#7CA6E8', border: '#6A7FA3', dark: true  },
  { id: 'sunset_glow', label: '焦糖橘奶', bg: '#E89166', bg1: '#E89166', fg: '#FFFDF9', accent: '#E89166', border: '#F0AD8C', dark: true  },
  { id: 'forest_pine', label: '青苔抹茶', bg: '#79B47E', bg1: '#79B47E', fg: '#FFFDF9', accent: '#79B47E', border: '#9BC89F', dark: true  },
  { id: 'ink_scroll',  label: '燕麦奶油', bg: '#F4EEE5', bg1: '#F4EEE5', fg: '#5B6880', accent: '#6F7D95', border: '#C9C0B3', dark: false },
];

export const CLUB_BADGE_PALETTE_MAP = new Map(CLUB_BADGE_PALETTES.map((p) => [p.id, p]));

export const CLUB_BADGE_CATEGORIES = [
  { id: 'all',      label: '全部' },
  { id: 'crest',    label: '社团徽章' },
  { id: 'study',    label: '自习读书' },
  { id: 'habit',    label: '习惯目标' },
  { id: 'cyber',    label: '科技赛博' },
  { id: 'art',      label: '艺术创作' },
  { id: 'subject',  label: '学科专业' },
  { id: 'buaa',     label: '校园特色' },
  { id: 'sport',    label: '运动户外' },
  { id: 'life',     label: '校园日常' },
];

/**
 * 119 款 Solar Bold Duotone 手机主题皮肤级徽标目录
 */
export const CLUB_BADGE_ICONS = [
  // ===== 0. 社团徽章（21 款 — 抽象多义 · 荣誉图腾 · 个性展示） =====
  { id: 'crest_medal',      label: '荣光星勋',     cat: 'crest',   defaultPalette: 'amber_wood'  },
  { id: 'crest_star_ring',  label: '闪耀星徽',     cat: 'crest',   defaultPalette: 'violet_star' },
  { id: 'crest_star_fall',  label: '流星追梦',     cat: 'crest',   defaultPalette: 'buaa_blue'   },
  { id: 'crest_moon',       label: '星月夜行',     cat: 'crest',   defaultPalette: 'slate_geek'  },
  { id: 'crest_compass',    label: '探索罗盘',     cat: 'crest',   defaultPalette: 'jade_mint'   },
  { id: 'crest_bonfire',    label: '篝火营地',     cat: 'crest',   defaultPalette: 'sunset_glow' },
  { id: 'crest_magic',      label: '星芒魔杖',     cat: 'crest',   defaultPalette: 'sakura_rose' },
  { id: 'crest_diamond',    label: '棱镜钻石',     cat: 'crest',   defaultPalette: 'buaa_blue'   },
  { id: 'crest_ghost',      label: '搞怪幽灵',     cat: 'crest',   defaultPalette: 'violet_star' },
  { id: 'crest_incognito',  label: '神秘侦探',     cat: 'crest',   defaultPalette: 'slate_geek'  },
  { id: 'crest_masks',      label: '双面戏剧',     cat: 'crest',   defaultPalette: 'tomato_red'  },
  { id: 'crest_butterfly',  label: '破茧蝴蝶',     cat: 'crest',   defaultPalette: 'sakura_rose' },
  { id: 'crest_flower',     label: '繁花徽记',     cat: 'crest',   defaultPalette: 'tomato_red'  },
  { id: 'crest_tree',       label: '常青之树',     cat: 'crest',   defaultPalette: 'forest_pine' },
  { id: 'crest_paw',        label: '萌爪印记',     cat: 'crest',   defaultPalette: 'amber_wood'  },
  { id: 'crest_dog',        label: '活力小狗',     cat: 'crest',   defaultPalette: 'sunset_glow' },
  { id: 'crest_puzzle',     label: '契合拼图',     cat: 'crest',   defaultPalette: 'jade_mint'   },
  { id: 'crest_bolt',       label: '高能闪电',     cat: 'crest',   defaultPalette: 'sunset_glow' },
  { id: 'crest_command',    label: '无限图腾',     cat: 'crest',   defaultPalette: 'buaa_blue'   },
  { id: 'crest_cloud_sun',  label: '晴云漫步',     cat: 'crest',   defaultPalette: 'jade_mint'   },
  { id: 'crest_hand_stars', label: '摘星之手',     cat: 'crest',   defaultPalette: 'violet_star' },

  // ===== 1. 自习读书（20 款 — 学习考试与阅读核心主力） =====
  { id: 'tomato_focus',     label: '番茄专注',     cat: 'study',   defaultPalette: 'tomato_red'  },
  { id: 'exam_pass',        label: '逢考必过',     cat: 'study',   defaultPalette: 'buaa_blue'   },
  { id: 'reading_book',     label: '静心读书',     cat: 'study',   defaultPalette: 'jade_mint'   },
  { id: 'library_books',    label: '文献 · 共读',  cat: 'study',   defaultPalette: 'amber_wood'  },
  { id: 'bookmark_read',    label: '书签 · 阅读',  cat: 'study',   defaultPalette: 'sakura_rose' },
  { id: 'flashcard_memo',   label: '背单词 · 记忆', cat: 'study',   defaultPalette: 'violet_star' },
  { id: 'checklist_plan',   label: '刷题 · 计划',  cat: 'study',   defaultPalette: 'slate_geek'  },
  { id: 'strive_flame',     label: '奋斗冲刺',     cat: 'study',   defaultPalette: 'sunset_glow' },
  { id: 'desk_lamp',        label: '挑灯夜读',     cat: 'study',   defaultPalette: 'slate_geek'  },
  { id: 'kaoyan_cap',       label: '考研 · 上岸',  cat: 'study',   defaultPalette: 'violet_star' },
  { id: 'early_bird',       label: '早八 · 打卡',  cat: 'study',   defaultPalette: 'tomato_red'  },
  { id: 'essay_pen',        label: '论文 · 笔记',  cat: 'study',   defaultPalette: 'sakura_rose' },
  { id: 'idea_eureka',      label: '灵感 · 攻坚',  cat: 'study',   defaultPalette: 'amber_wood'  },
  { id: 'hourglass_focus',  label: '沉浸 · 计时',  cat: 'study',   defaultPalette: 'buaa_blue'   },
  { id: 'podcast_listen',   label: '网课 · 听力',  cat: 'study',   defaultPalette: 'violet_star' },
  { id: 'mic_speech',       label: '口语 · 演讲',  cat: 'study',   defaultPalette: 'jade_mint'   },
  { id: 'trophy_award',     label: '保研 · 竞赛',  cat: 'study',   defaultPalette: 'amber_wood'  },
  { id: 'lucky_koi',        label: '锦鲤 · 祈福',  cat: 'study',   defaultPalette: 'sunset_glow' },
  { id: 'clover_luck',      label: '好运 · 打卡',  cat: 'study',   defaultPalette: 'buaa_blue'   },
  { id: 'target_goal',      label: '自律 · 目标',  cat: 'study',   defaultPalette: 'jade_mint'   },

  // ===== 2. 习惯目标（14 款 — 早起早睡与日常循环打卡） =====
  { id: 'wake_early',       label: '早起 · 晨光',  cat: 'habit',   defaultPalette: 'sunset_glow' },
  { id: 'sleep_early',      label: '早睡 · 晚安',  cat: 'habit',   defaultPalette: 'slate_geek'  },
  { id: 'daily_loop',       label: '每日循环',     cat: 'habit',   defaultPalette: 'sakura_rose' },
  { id: 'calendar_streak',  label: '日历 · 坚持',  cat: 'habit',   defaultPalette: 'violet_star' },
  { id: 'water_hydrate',    label: '每日喝水',     cat: 'habit',   defaultPalette: 'buaa_blue'   },
  { id: 'detox_phone',      label: '戒手机 · 勿扰', cat: 'habit',   defaultPalette: 'tomato_red'  },
  { id: 'diary_review',     label: '日记 · 复盘',  cat: 'habit',   defaultPalette: 'jade_mint'   },
  { id: 'meditation_calm',  label: '冥想 · 静心',  cat: 'habit',   defaultPalette: 'forest_pine' },
  { id: 'flag_milestone',   label: '阶段目标',     cat: 'habit',   defaultPalette: 'tomato_red'  },
  { id: 'crown_checkin',    label: '满勤 · 成就',  cat: 'habit',   defaultPalette: 'amber_wood'  },
  { id: 'piggy_saving',     label: '记账 · 攒钱',  cat: 'habit',   defaultPalette: 'sakura_rose' },
  { id: 'diet_salad',       label: '健康饮食',     cat: 'habit',   defaultPalette: 'forest_pine' },
  { id: 'tidy_room',        label: '宿舍 · 休憩',  cat: 'habit',   defaultPalette: 'buaa_blue'   },
  { id: 'mood_sunny',       label: '每日好心情',   cat: 'habit',   defaultPalette: 'amber_wood'  },

  // ===== 2.5 科技赛博（14 款 — 极客 / 赛博复古 / 硬件 / 太空信号） =====
  { id: 'cyber_terminal',   label: '极客终端',     cat: 'cyber',   defaultPalette: 'slate_geek'  },
  { id: 'cyber_code',       label: '代码环域',     cat: 'cyber',   defaultPalette: 'buaa_blue'   },
  { id: 'cyber_radar',      label: '赛博雷达',     cat: 'cyber',   defaultPalette: 'jade_mint'   },
  { id: 'cyber_satellite',  label: 'AI · 机器人',  cat: 'cyber',   defaultPalette: 'buaa_blue'   },
  { id: 'cyber_eye',        label: '赛博义眼',     cat: 'cyber',   defaultPalette: 'violet_star' },
  { id: 'cyber_shield',     label: '网安护盾',     cat: 'cyber',   defaultPalette: 'slate_geek'  },
  { id: 'cyber_server',     label: '算力集群',     cat: 'cyber',   defaultPalette: 'slate_geek'  },
  { id: 'cyber_bug',        label: '寻虫极客',     cat: 'cyber',   defaultPalette: 'tomato_red'  },
  { id: 'cyber_disk',       label: '复古软盘',     cat: 'cyber',   defaultPalette: 'violet_star' },
  { id: 'cyber_keyboard',   label: '机械键盘',     cat: 'cyber',   defaultPalette: 'slate_geek'  },
  { id: 'cyber_magnet',     label: '黑洞 · 奇点',  cat: 'cyber',   defaultPalette: 'slate_geek'  },
  { id: 'cyber_battery',    label: '满电超频',     cat: 'cyber',   defaultPalette: 'jade_mint'   },
  { id: 'cyber_radio',      label: '复古 · 磁带',  cat: 'cyber',   defaultPalette: 'tomato_red'  },
  { id: 'cyber_cloud_bolt', label: '赛博雷云',     cat: 'cyber',   defaultPalette: 'buaa_blue'   },

  // ===== 2.6 艺术创作（14 款 — 绘画 / 音乐黑胶 / 影像 / 美学 / 3D） =====
  { id: 'art_brush',        label: '画笔绘梦',     cat: 'art',     defaultPalette: 'sakura_rose' },
  { id: 'art_roller',       label: '油漆泼墨',     cat: 'art',     defaultPalette: 'sunset_glow' },
  { id: 'art_pentool',      label: '矢量钢笔',     cat: 'art',     defaultPalette: 'violet_star' },
  { id: 'art_layers',       label: '图层美学',     cat: 'art',     defaultPalette: 'buaa_blue'   },
  { id: 'art_vinyl',        label: '黑胶唱片',     cat: 'art',     defaultPalette: 'slate_geek'  },
  { id: 'art_turntable',    label: '复古唱机',     cat: 'art',     defaultPalette: 'tomato_red'  },
  { id: 'art_gallery',      label: '画廊影像',     cat: 'art',     defaultPalette: 'jade_mint'   },
  { id: 'art_film',         label: '影像录影',     cat: 'art',     defaultPalette: 'slate_geek'  },
  { id: 'art_pipette',      label: '色彩取样',     cat: 'art',     defaultPalette: 'sakura_rose' },
  { id: 'art_scissors',     label: '色彩融合',     cat: 'art',     defaultPalette: 'jade_mint'   },
  { id: 'art_perfume',      label: '香氛美学',     cat: 'art',     defaultPalette: 'sakura_rose' },
  { id: 'art_glasses',      label: '复古胶卷',     cat: 'art',     defaultPalette: 'tomato_red'  },
  { id: 'art_3d',           label: '立体构成',     cat: 'art',     defaultPalette: 'violet_star' },
  { id: 'art_tv',           label: '复古荧幕',     cat: 'art',     defaultPalette: 'buaa_blue'   },

  // ===== 3. 学科专业（10 款） =====
  { id: 'english_abc',      label: '英语 · 四六级', cat: 'subject', defaultPalette: 'amber_wood'  },
  { id: 'math_integral',    label: '数学 · 高数',   cat: 'subject', defaultPalette: 'sakura_rose' },
  { id: 'chinese_ink',      label: '语文 · 人文',   cat: 'subject', defaultPalette: 'violet_star' },
  { id: 'physics_atom',     label: '物理 · 力学',   cat: 'subject', defaultPalette: 'slate_geek'  },
  { id: 'chem_potion',      label: '化学 · 实验',   cat: 'subject', defaultPalette: 'sunset_glow' },
  { id: 'econ_coin',        label: '经管 · 财商',   cat: 'subject', defaultPalette: 'forest_pine' },
  { id: 'law_politics',     label: '法学 · 考公',   cat: 'subject', defaultPalette: 'buaa_blue'   },
  { id: 'med_bio',          label: '医学 · 生命',   cat: 'subject', defaultPalette: 'jade_mint'   },
  { id: 'geo_earth',        label: '地理 · 环科',   cat: 'subject', defaultPalette: 'forest_pine' },
  { id: 'design_ui',        label: '设计 · 建筑',   cat: 'subject', defaultPalette: 'sakura_rose' },

  // ===== 4. 校园特色（8 款） =====
  { id: 'hanggai_plane',    label: '航概 · 飞行器', cat: 'buaa',    defaultPalette: 'buaa_blue'   },
  { id: 'aero_rocket',      label: '宇航 · 火箭',   cat: 'buaa',    defaultPalette: 'buaa_blue'   },
  { id: 'computer_code',    label: '计算机 · 代码', cat: 'buaa',    defaultPalette: 'slate_geek'  },
  { id: 'circuit_chip',     label: '电子 · 芯片',   cat: 'buaa',    defaultPalette: 'jade_mint'   },
  { id: 'drone_uav',        label: '航模 · 无人机', cat: 'buaa',    defaultPalette: 'violet_star' },
  { id: 'gear_mech',        label: '机械 · 制造',   cat: 'buaa',    defaultPalette: 'slate_geek'  },
  { id: 'lab_flask',        label: '科研 · 冯如杯', cat: 'buaa',    defaultPalette: 'buaa_blue'   },
  { id: 'star_buaa',        label: '校园星穹',      cat: 'buaa',    defaultPalette: 'violet_star' },

  // ===== 5. 运动户外（10 款） =====
  { id: 'hiking_peak',      label: '爬山 · 徒步',   cat: 'sport',   defaultPalette: 'forest_pine' },
  { id: 'running_track',    label: '跑步 · TD',     cat: 'sport',   defaultPalette: 'tomato_red'  },
  { id: 'ball_sports',      label: '篮球 · 球类',   cat: 'sport',   defaultPalette: 'sunset_glow' },
  { id: 'cycling_bike',     label: '骑行 · 追风',   cat: 'sport',   defaultPalette: 'jade_mint'   },
  { id: 'badminton_birdie', label: '羽毛球',        cat: 'sport',   defaultPalette: 'amber_wood'  },
  { id: 'pingpong_paddle',  label: '乒乓球',        cat: 'sport',   defaultPalette: 'sakura_rose' },
  { id: 'ball_soccer',      label: '足球 · 绿茵',   cat: 'sport',   defaultPalette: 'forest_pine' },
  { id: 'fitness_gym',      label: '健身 · 减脂',   cat: 'sport',   defaultPalette: 'slate_geek'  },
  { id: 'swim_pool',        label: '游泳 · 水上',   cat: 'sport',   defaultPalette: 'buaa_blue'   },
  { id: 'campus_walk',      label: '散步 · 压马路', cat: 'sport',   defaultPalette: 'jade_mint'   },

  // ===== 6. 校园日常（8 款） =====
  { id: 'campus_cat',       label: '校园猫猫',      cat: 'life',    defaultPalette: 'amber_wood'  },
  { id: 'boba_tea',         label: '奶茶 · 干饭',   cat: 'life',    defaultPalette: 'sakura_rose' },
  { id: 'music_note',       label: '音乐 · 晨兴',   cat: 'life',    defaultPalette: 'sakura_rose' },
  { id: 'camera_lens',      label: '摄影 · 采风',   cat: 'life',    defaultPalette: 'buaa_blue'   },
  { id: 'coffee_chill',     label: '书咖 · 轻饮',   cat: 'life',    defaultPalette: 'jade_mint'   },
  { id: 'game_pad',         label: '桌游 · 游戏',   cat: 'life',    defaultPalette: 'violet_star' },
  { id: 'art_palette',      label: '绘画 · 手作',   cat: 'life',    defaultPalette: 'tomato_red'  },
  { id: 'movie_night',      label: '观影 · 追剧',   cat: 'life',    defaultPalette: 'slate_geek'  },
];

export const CLUB_BADGE_ICON_MAP = new Map(CLUB_BADGE_ICONS.map((x) => [x.id, x]));

export const DEFAULT_CLUB_BADGE_ICON = 'hanggai_plane';
export const DEFAULT_CLUB_BADGE_PALETTE = 'buaa_blue';

export function formatClubBadgePreset(iconId, paletteId) {
  const icon = CLUB_BADGE_ICON_MAP.get(String(iconId || '').trim()) || CLUB_BADGE_ICON_MAP.get(DEFAULT_CLUB_BADGE_ICON);
  const pal = CLUB_BADGE_PALETTE_MAP.get(String(paletteId || '').trim()) || CLUB_BADGE_PALETTE_MAP.get(icon.defaultPalette || DEFAULT_CLUB_BADGE_PALETTE);
  return `preset:${icon.id}:${pal.id}`;
}

export function parseClubBadgePreset(raw) {
  const m = /^preset:([a-z0-9_]{2,28}):([a-z0-9_]{2,24})$/.exec(String(raw || '').trim());
  if (!m) return null;
  const icon = CLUB_BADGE_ICON_MAP.get(m[1]);
  const palette = CLUB_BADGE_PALETTE_MAP.get(m[2]);
  if (!icon || !palette) return null;
  return { icon, palette, token: `preset:${icon.id}:${palette.id}` };
}

export function getFallbackClubBadgePreset(seed = 0) {
  const n = Math.abs(Number(seed) || 0);
  const icon = CLUB_BADGE_ICONS[n % CLUB_BADGE_ICONS.length];
  const palette = CLUB_BADGE_PALETTE_MAP.get(icon.defaultPalette) || CLUB_BADGE_PALETTES[0];
  return { icon, palette, token: `preset:${icon.id}:${palette.id}` };
}

/**
 * 渲染手机皮肤风纯扁平双层矢量社团徽标（莫兰迪治愈纯色底板 + 精确对称居中 Solar Bold Duotone SVG，无渐变无边框）
 */
export function renderClubBadgeSvg(iconId, paletteId) {
  const icon = CLUB_BADGE_ICON_MAP.get(iconId) || CLUB_BADGE_ICON_MAP.get(DEFAULT_CLUB_BADGE_ICON);
  const pal = CLUB_BADGE_PALETTE_MAP.get(paletteId) || CLUB_BADGE_PALETTE_MAP.get(icon.defaultPalette || DEFAULT_CLUB_BADGE_PALETTE);
  const spec = CLUB_BADGE_SOLAR_SVGS[icon.id] || CLUB_BADGE_SOLAR_SVGS[DEFAULT_CLUB_BADGE_ICON];

  const wrap = document.createElement('span');
  wrap.className = 'vc-club-badge-svg vc-club-badge-art';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.backgroundColor = pal.bg;
  wrap.style.color = pal.fg || '#FFFDF9';

  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${spec.vb}" width="100%" height="100%" focusable="false">${spec.b}</svg>`;
  return wrap;
}
