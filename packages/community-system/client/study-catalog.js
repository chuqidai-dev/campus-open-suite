/**
 * CampusSuite 自习室公共目录与常量（前后端统一规范，纯结构化预设选项，零违禁风险）
 * - 自习身份标签：4 大类共 16 个常见考试与学习目标，每人最多选择 3 个（第 1 个为主标签）
 * - 公共小自习室：按 12 座一间自动分室（综合自习室 / 考研冲刺室 / 期末考证室）
 * - 私密搭子小房间：2~4 人专属温馨对坐小包间（邀请码进入）
 * - 双轨评档 + 8 秒离屏宽限防摸鱼规则
 */

export const STUDY_TAG_MAX = 3;

export const STUDY_TAG_GROUPS = [
  {
    id: 'advancement',
    label: '升学深造',
    tags: [
      { id: 'kaoyan', label: '考研', color: '#f08252', theme: 'kaoyan' },
      { id: 'baoyan', label: '保研', color: '#f0a642', theme: 'kaoyan' },
      { id: 'gaokao', label: '高考', color: '#ec6474', theme: 'exam' },
      { id: 'abroad', label: '留学申研', color: '#58b8ec', theme: 'exam' },
    ],
  },
  {
    id: 'cert',
    label: '语言考证',
    tags: [
      { id: 'cet', label: '四六级', color: '#4cc9a6', theme: 'exam' },
      { id: 'ielts_toefl', label: '雅思托福', color: '#50aee8', theme: 'exam' },
      { id: 'kaogong', label: '考公考编', color: '#df8258', theme: 'exam' },
      { id: 'cert_pro', label: '专业考证', color: '#a88cf0', theme: 'exam' },
    ],
  },
  {
    id: 'academic',
    label: '校内学业',
    tags: [
      { id: 'finals', label: '期末考试', color: '#f29548', theme: 'exam' },
      { id: 'homework', label: '日常课业', color: '#64c28a', theme: 'general' },
      { id: 'research', label: '论文科研', color: '#7ea2f2', theme: 'kaoyan' },
      { id: 'contest', label: '学科竞赛', color: '#e6b244', theme: 'general' },
    ],
  },
  {
    id: 'interest',
    label: '技能兴趣',
    tags: [
      { id: 'coding', label: '编程开发', color: '#52c8f2', theme: 'general' },
      { id: 'reading', label: '阅读写作', color: '#7ec88a', theme: 'general' },
      { id: 'interest', label: '兴趣学习', color: '#dc84ec', theme: 'general' },
      { id: 'focus_free', label: '自律打卡', color: '#8ab8ce', theme: 'general' },
    ],
  },
];

export const STUDY_TAG_LIST = STUDY_TAG_GROUPS.flatMap((g) => g.tags.map((t) => ({ ...t, groupId: g.id, groupLabel: g.label })));
export const STUDY_TAG_MAP = new Map(STUDY_TAG_LIST.map((t) => [t.id, t]));

export function normalizeStudyTags(raw) {
  let arr = [];
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
      else arr = raw.split(/[,，\s]+/);
    } catch {
      arr = raw.split(/[,，\s]+/);
    }
  }
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const id = String(item || '').trim().toLowerCase();
    if (!id || seen.has(id) || !STUDY_TAG_MAP.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= STUDY_TAG_MAX) break;
  }
  return out;
}

export function getStudyTagMeta(id) {
  return STUDY_TAG_MAP.get(String(id || '').trim().toLowerCase()) || null;
}

export function formatStudyTagLabel(id) {
  return getStudyTagMeta(id)?.label || '';
}

export const STUDY_ROOM_STYLES = [
  {
    id: 'warm_library',
    name: '暖木书咖',
    badge: '暖阳木屋',
    accent: '#e49a4c',
    swatch: ['#c69666', '#f2dcb2'],
    desc: '胡桃木静音卡座、琥珀台灯、暖串灯与拐角茶水吧',
  },
  {
    id: 'midnight_focus',
    name: '深夜台灯',
    badge: '沉浸夜读',
    accent: '#f0a642',
    swatch: ['#2d433e', '#ffb84d'],
    desc: '深松墨绿护墙、星空夜窗、复古绿罩台灯与深夜咖啡水吧',
  },
  {
    id: 'nordic_sunlight',
    name: '森光木屋',
    badge: '清新森系',
    accent: '#58b484',
    swatch: ['#d8c3a2', '#82b488'],
    desc: '北欧白桦原木、浅豆绿灰泥、垂吊绿植与鲜果茶水角',
  },
  {
    id: 'japanese_zen',
    name: '和风书斋',
    badge: '静谧禅意',
    accent: '#d88c52',
    swatch: ['#c9b484', '#f6d294'],
    desc: '温润榻榻米木地、障子暖光格栅、纸灯壁灯与原木茶水角',
  },
];

export const STUDY_ROOM_STYLE_MAP = new Map(STUDY_ROOM_STYLES.map((s) => [s.id, s]));

export function getDefaultStyleForTheme(themeId) {
  if (themeId === 'kaoyan') return 'midnight_focus';
  if (themeId === 'exam') return 'nordic_sunlight';
  return 'warm_library';
}

export const STUDY_PUBLIC_THEMES = [
  {
    id: 'general',
    name: '综合自习室',
    short: '综合室',
    defaultStyle: 'warm_library',
    styleLabel: '暖木书咖风',
    desc: '暖木书咖风 · 独立卡座 + 窗边阅读位 + 静音水吧',
    accent: '#e49a4c',
    capacity: 12,
  },
  {
    id: 'kaoyan',
    name: '考研冲刺室',
    short: '考研室',
    defaultStyle: 'midnight_focus',
    styleLabel: '深夜台灯风',
    desc: '深夜台灯风 · 深绿护墙 + 复古绿罩灯 + 深夜续命水吧',
    accent: '#f08252',
    capacity: 12,
  },
  {
    id: 'exam',
    name: '期末考证室',
    short: '考证室',
    defaultStyle: 'nordic_sunlight',
    styleLabel: '森光木屋风',
    desc: '森光木屋风 · 浅桦木绿意 + 斜阳长桌 + 清新茶水吧',
    accent: '#4cc9a6',
    capacity: 12,
  },
];

export const STUDY_PUBLIC_THEME_MAP = new Map(STUDY_PUBLIC_THEMES.map((t) => [t.id, t]));

export const STUDY_PRIVATE_PRESETS = [
  { id: 'kaoyan_desk', title: '考研冲刺小桌', theme: 'kaoyan', defaultTags: ['kaoyan'] },
  { id: 'cet_desk', title: '四六级结伴桌', theme: 'exam', defaultTags: ['cet'] },
  { id: 'finals_desk', title: '期末复习小桌', theme: 'exam', defaultTags: ['finals'] },
  { id: 'research_desk', title: '科研论文小桌', theme: 'kaoyan', defaultTags: ['research'] },
  { id: 'coding_desk', title: '编程打卡小桌', theme: 'general', defaultTags: ['coding'] },
  { id: 'cozy_desk', title: '静心搭子小室', theme: 'general', defaultTags: ['focus_free'] },
];

export const STUDY_FOCUS_DURATIONS = [
  { min: 15, label: '15 分', hint: '轻启动' },
  { min: 25, label: '25 分', hint: '经典番茄' },
  { min: 45, label: '45 分', hint: '深度专注' },
  { min: 50, label: '50 分', hint: '长时沉浸' },
];

export const STUDY_BREAK_DURATIONS = [
  { min: 5, label: '休 5 分' },
  { min: 10, label: '休 10 分' },
];

export const STUDY_AWAY_GRACE_SEC = 8;
export const STUDY_AWAY_BREAK_COUNT = 2;
export const STUDY_AWAY_BREAK_TOTAL_SEC = 30;

export const STUDY_GRADES = {
  A: {
    id: 'A',
    label: 'A 档 · 深度沉浸',
    short: 'A·沉浸',
    badge: '金番茄',
    color: '#f2c14e',
    bg: 'rgba(242, 193, 78, 0.18)',
    border: 'rgba(242, 193, 78, 0.52)',
    desc: '全程 0 次有效切屏，高效专注完成',
  },
  B: {
    id: 'B',
    label: 'B 档 · 正常推进',
    short: 'B·稳进',
    badge: '红番茄',
    color: '#f0785a',
    bg: 'rgba(240, 120, 90, 0.16)',
    border: 'rgba(240, 120, 90, 0.48)',
    desc: '稳步完成本颗番茄，略有分神',
  },
  C: {
    id: 'C',
    label: 'C 档 · 勉强过关',
    short: 'C·过关',
    badge: '青番茄',
    color: '#5ec4a8',
    bg: 'rgba(94, 196, 168, 0.16)',
    border: 'rgba(94, 196, 168, 0.44)',
    desc: '状态一般但坚持坐到了结束',
  },
  X: {
    id: 'X',
    label: '中断 · 番茄碎裂',
    short: '中断',
    badge: '碎番茄',
    color: '#9aa8b6',
    bg: 'rgba(130, 148, 164, 0.16)',
    border: 'rgba(130, 148, 164, 0.36)',
    desc: '切屏超限或提前放弃，未计入完成',
  },
};

export function formatStudyTimer(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function getSuggestedPublicThemeForTags(tags) {
  const list = normalizeStudyTags(tags);
  if (!list.length) return 'general';
  const primary = getStudyTagMeta(list[0]);
  return primary?.theme || 'general';
}

export function parseStudyRoomKey(roomKey) {
  const raw = String(roomKey || '').trim();
  const pm = /^study:pub:(general|kaoyan|exam):([1-9]\d?)$/.exec(raw);
  if (pm) {
    const theme = STUDY_PUBLIC_THEME_MAP.get(pm[1]);
    const idx = Number(pm[2]);
    return {
      kind: 'public',
      roomKey: raw,
      themeId: pm[1],
      roomIndex: idx,
      capacity: 12,
      title: `${theme?.name || '综合自习室'} · ${idx}号室`,
      shortTitle: `${theme?.short || '综合室'}${idx}`,
      accent: theme?.accent || '#52c8f2',
    };
  }
  const prm = /^study:priv:([1-9]\d{0,8})$/.exec(raw);
  if (prm) {
    return {
      kind: 'private',
      roomKey: raw,
      privateId: Number(prm[1]),
      capacity: 4,
      title: '搭子专属小室',
      shortTitle: '搭子小室',
      accent: '#f0b848',
    };
  }
  return null;
}

// =========================================================================
// v2.0 目标 × 番茄时钟 × 日常习惯 × 成就徽章（纯结构化预设目录，零自由文本风险）
// =========================================================================

export const STUDY_TASK_CATEGORIES = [
  { id: 'exam',     label: '考试冲刺' },
  { id: 'course',   label: '学科课程' },
  { id: 'research', label: '论文科研' },
  { id: 'code',     label: '编程开发' },
  { id: 'reading',  label: '阅读成长' },
  { id: 'creative', label: '艺术生活' },
];

export const STUDY_TASK_PRESETS = [
  // 考试冲刺
  { id: 'kaoyan_math',      label: '考研数学',       cat: 'exam',     iconId: 'math_integral',   paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 45, tag: 'kaoyan' },
  { id: 'kaoyan_eng',       label: '考研英语',       cat: 'exam',     iconId: 'english_abc',     paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'kaoyan' },
  { id: 'kaoyan_pol',       label: '考研政治',       cat: 'exam',     iconId: 'law_politics',    paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'kaoyan' },
  { id: 'kaoyan_pro',       label: '考研专业课',     cat: 'exam',     iconId: 'kaoyan_cap',      paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'kaoyan' },
  { id: 'cet_prep',         label: '四六级备考',     cat: 'exam',     iconId: 'english_abc',     paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'cet' },
  { id: 'ielts_toefl_prep', label: '雅思 / 托福',    cat: 'exam',     iconId: 'podcast_listen',  paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'ielts_toefl' },
  { id: 'finals_sprint',    label: '期末复习冲刺',   cat: 'exam',     iconId: 'exam_pass',       paletteId: 'tomato_red',  defaultPomos: 4, focusMin: 25, tag: 'finals' },
  { id: 'kaogong_prep',     label: '考公 / 考编',    cat: 'exam',     iconId: 'law_politics',    paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'kaogong' },
  { id: 'cert_exam',        label: '专业考证',       cat: 'exam',     iconId: 'trophy_award',    paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'cert_pro' },
  { id: 'baoyan_prep',      label: '保研面试 / 材料', cat: 'exam',     iconId: 'crest_star_ring', paletteId: 'violet_star', defaultPomos: 3, focusMin: 25, tag: 'baoyan' },
  // 学科课程
  { id: 'math_course',      label: '高数 / 线代 / 概率', cat: 'course', iconId: 'math_integral',   paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 25, tag: 'finals' },
  { id: 'physics_course',   label: '大学物理 / 力学', cat: 'course',   iconId: 'physics_atom',    paletteId: 'slate_geek',  defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'cs_course',        label: '计算机 / 数据结构', cat: 'course', iconId: 'computer_code',   paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'coding' },
  { id: 'ee_course',        label: '电子电路 / 信号', cat: 'course',   iconId: 'circuit_chip',    paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'aero_course',      label: '航空航天专业课', cat: 'course',   iconId: 'hanggai_plane',   paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'mech_course',      label: '机械 / 制图建模', cat: 'course',   iconId: 'gear_mech',       paletteId: 'slate_geek',  defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'chem_bio_course',  label: '化学 / 生命科学', cat: 'course',   iconId: 'chem_potion',     paletteId: 'sunset_glow', defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'econ_law_course',  label: '经管 / 人文法学', cat: 'course',   iconId: 'econ_coin',       paletteId: 'forest_pine', defaultPomos: 3, focusMin: 25, tag: 'finals' },
  { id: 'homework_task',    label: '课程作业与习题', cat: 'course',   iconId: 'checklist_plan',  paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'homework' },
  { id: 'course_preview',   label: '课前预习与笔记', cat: 'course',   iconId: 'bookmark_read',   paletteId: 'jade_mint',   defaultPomos: 2, focusMin: 25, tag: 'homework' },
  // 论文科研
  { id: 'paper_reading',    label: '文献精读与笔记', cat: 'research', iconId: 'library_books',   paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 45, tag: 'research' },
  { id: 'thesis_writing',   label: '论文 / 毕设撰写', cat: 'research', iconId: 'essay_pen',       paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 45, tag: 'research' },
  { id: 'lab_experiment',   label: '科研实验与仿真', cat: 'research', iconId: 'lab_flask',       paletteId: 'buaa_blue',   defaultPomos: 4, focusMin: 45, tag: 'research' },
  { id: 'data_analysis',    label: '数据处理与画图', cat: 'research', iconId: 'cyber_radar',     paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 25, tag: 'research' },
  { id: 'slide_defense',    label: '组会 / 答辩 PPT', cat: 'research', iconId: 'mic_speech',      paletteId: 'violet_star', defaultPomos: 3, focusMin: 25, tag: 'research' },
  { id: 'contest_prep',     label: '冯如杯 / 学科竞赛', cat: 'research', iconId: 'trophy_award',  paletteId: 'sunset_glow', defaultPomos: 4, focusMin: 45, tag: 'contest' },
  // 编程开发
  { id: 'algo_practice',    label: '算法刷题练习',   cat: 'code',     iconId: 'cyber_code',      paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'coding' },
  { id: 'project_dev',      label: '项目开发写代码', cat: 'code',     iconId: 'cyber_terminal',  paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'coding' },
  { id: 'debug_refactor',   label: '排错调试与重构', cat: 'code',     iconId: 'cyber_bug',       paletteId: 'tomato_red',  defaultPomos: 3, focusMin: 25, tag: 'coding' },
  { id: 'ai_model',         label: 'AI 模型与实验',  cat: 'code',     iconId: 'cyber_satellite', paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'coding' },
  { id: 'tech_docs',        label: '技术文档与总结', cat: 'code',     iconId: 'cyber_keyboard',  paletteId: 'slate_geek',  defaultPomos: 2, focusMin: 25, tag: 'coding' },
  { id: 'sys_design',       label: '架构与系统学习', cat: 'code',     iconId: 'cyber_server',    paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 45, tag: 'coding' },
  // 阅读成长
  { id: 'deep_reading',     label: '静心精读好书',   cat: 'reading',  iconId: 'reading_book',    paletteId: 'jade_mint',   defaultPomos: 2, focusMin: 25, tag: 'reading' },
  { id: 'vocab_sprint',     label: '英语词汇突破',   cat: 'reading',  iconId: 'flashcard_memo',  paletteId: 'violet_star', defaultPomos: 2, focusMin: 15, tag: 'cet' },
  { id: 'listening_speak',  label: '英语听力与口语', cat: 'reading',  iconId: 'podcast_listen',  paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'cet' },
  { id: 'writing_note',     label: '写作输出与复盘', cat: 'reading',  iconId: 'diary_review',    paletteId: 'forest_pine', defaultPomos: 2, focusMin: 25, tag: 'reading' },
  { id: 'online_course',    label: '网课跟学打卡',   cat: 'reading',  iconId: 'hourglass_focus', paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'interest' },
  { id: 'plan_organize',    label: '阶段计划梳理',   cat: 'reading',  iconId: 'flag_milestone',  paletteId: 'tomato_red',  defaultPomos: 1, focusMin: 15, tag: 'focus_free' },
  // 艺术生活
  { id: 'art_drawing',      label: '手绘 / 插画创作', cat: 'creative', iconId: 'art_brush',      paletteId: 'sakura_rose', defaultPomos: 3, focusMin: 25, tag: 'interest' },
  { id: 'design_3d',        label: '平面 / UI / 3D 设计', cat: 'creative', iconId: 'design_ui',  paletteId: 'violet_star', defaultPomos: 3, focusMin: 45, tag: 'interest' },
  { id: 'music_practice',   label: '乐器练习与声乐', cat: 'creative', iconId: 'music_note',      paletteId: 'tomato_red',  defaultPomos: 2, focusMin: 25, tag: 'interest' },
  { id: 'video_photo',      label: '摄影后期与剪辑', cat: 'creative', iconId: 'camera_lens',     paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'interest' },
  { id: 'workout_session',  label: '体能 / 健身训练', cat: 'creative', iconId: 'fitness_gym',    paletteId: 'sunset_glow', defaultPomos: 2, focusMin: 25, tag: 'focus_free' },
  { id: 'deep_focus_free',  label: '自由深度专注',   cat: 'creative', iconId: 'tomato_focus',    paletteId: 'tomato_red',  defaultPomos: 4, focusMin: 25, tag: 'focus_free' },
];

export const STUDY_TASK_PRESET_MAP = new Map(STUDY_TASK_PRESETS.map((p) => [p.id, p]));

export const STUDY_TASK_ACTIONS = [
  { id: '',             label: '不限动作' },
  { id: 'practice',     label: '刷题练习' },
  { id: 'lecture',      label: '听课笔记' },
  { id: 'memorize',     label: '精读背诵' },
  { id: 'mock_exam',    label: '真题模考' },
  { id: 'mistakes',     label: '整理错题' },
  { id: 'writing',      label: '撰写输出' },
  { id: 'coding_lab',   label: '代码实战' },
  { id: 'review',       label: '章节复习' },
  { id: 'sprint',       label: '冲刺通关' },
  { id: 'breakthrough', label: '难点攻坚' },
  { id: 'outline',      label: '梳理框架' },
  { id: 'summary',      label: '阶段复盘' },
];

export const STUDY_TASK_ACTION_MAP = new Map(STUDY_TASK_ACTIONS.map((a) => [a.id, a]));

export const STUDY_HABIT_PRESETS = [
  { id: 'habit_wake_early',  label: '早起打卡',       cat: 'habit', iconId: 'wake_early',      paletteId: 'sunset_glow', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_sleep_early', label: '早睡不熬夜',     cat: 'habit', iconId: 'sleep_early',     paletteId: 'slate_geek',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_vocab',       label: '每日背单词',     cat: 'habit', iconId: 'flashcard_memo',  paletteId: 'violet_star', defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'cet' },
  { id: 'habit_reading',     label: '每日静心读书',   cat: 'habit', iconId: 'reading_book',    paletteId: 'jade_mint',   defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'reading' },
  { id: 'habit_drill',       label: '每日刷题保持手感', cat: 'habit', iconId: 'checklist_plan', paletteId: 'buaa_blue',   defaultMode: 'pomodoro', targetPomos: 2, focusMin: 25, tag: 'finals' },
  { id: 'habit_coding',      label: '每日代码 / 算法', cat: 'habit', iconId: 'cyber_code',      paletteId: 'slate_geek',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'coding' },
  { id: 'habit_listening',   label: '每日英语听力',   cat: 'habit', iconId: 'podcast_listen',  paletteId: 'amber_wood',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'cet' },
  { id: 'habit_review',      label: '睡前今日复盘',   cat: 'habit', iconId: 'diary_review',    paletteId: 'jade_mint',   defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_detox',       label: '远离手机专注',   cat: 'habit', iconId: 'detox_phone',     paletteId: 'tomato_red',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'focus_free' },
  { id: 'habit_run',         label: '每日跑步 / 运动', cat: 'habit', iconId: 'running_track',   paletteId: 'tomato_red',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 25, tag: 'focus_free' },
  { id: 'habit_water',       label: '每日规律喝水',   cat: 'habit', iconId: 'water_hydrate',   paletteId: 'buaa_blue',   defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_meditate',    label: '冥想静心放松',   cat: 'habit', iconId: 'meditation_calm', paletteId: 'forest_pine', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_tidy',        label: '整理书桌与小屋', cat: 'habit', iconId: 'tidy_room',       paletteId: 'amber_wood',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  { id: 'habit_music_art',   label: '每日练琴 / 速写', cat: 'habit', iconId: 'art_brush',       paletteId: 'sakura_rose', defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'interest' },
  { id: 'habit_paper',       label: '每日科研 / 论文', cat: 'habit', iconId: 'essay_pen',       paletteId: 'sakura_rose', defaultMode: 'pomodoro', targetPomos: 2, focusMin: 25, tag: 'research' },
  { id: 'habit_saving',      label: '每日记账自律',   cat: 'habit', iconId: 'piggy_saving',    paletteId: 'sakura_rose', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
];

export const STUDY_HABIT_PRESET_MAP = new Map(STUDY_HABIT_PRESETS.map((p) => [p.id, p]));

export const STUDY_GOAL_PRIORITIES = [
  { id: 'normal', label: '常规', color: '#7ea8c4' },
  { id: 'high',   label: '重要', color: '#eba662' },
  { id: 'urgent', label: '冲刺', color: '#e87c73' },
];

export const STUDY_GOAL_HORIZONS = [
  { id: 'today',   label: '今日计划' },
  { id: 'week',    label: '本周目标' },
  { id: 'ongoing', label: '长期推进' },
];

export const STUDY_HABIT_FREQS = [
  { id: 'daily',    label: '每天' },
  { id: 'weekdays', label: '工作日' },
  { id: 'weekly_5', label: '每周 5 天' },
  { id: 'weekly_3', label: '每周 3 天' },
];

export const STUDY_STARTER_PACKS = [
  {
    id: 'kaoyan_pack',
    title: '考研冲刺包',
    desc: '考研数学 · 考研英语 · 每日背单词',
    iconId: 'kaoyan_cap',
    paletteId: 'violet_star',
  },
  {
    id: 'finals_pack',
    title: '期末通关包',
    desc: '期末复习 · 作业错题 · 早睡不熬夜',
    iconId: 'exam_pass',
    paletteId: 'tomato_red',
  },
  {
    id: 'research_pack',
    title: '论文科研包',
    desc: '文献精读 · 论文撰写 · 每日科研',
    iconId: 'lab_flask',
    paletteId: 'buaa_blue',
  },
  {
    id: 'rhythm_pack',
    title: '规律自律包',
    desc: '静心读书 · 早起打卡 · 早睡 · 运动',
    iconId: 'wake_early',
    paletteId: 'jade_mint',
  },
];

export const STUDY_REFLECT_TAGS = [
  { id: 'flow',           label: '心流拉满' },
  { id: 'breakthrough',   label: '攻克难点' },
  { id: 'steady',         label: '节奏稳健' },
  { id: 'notes_done',     label: '笔记落袋' },
  { id: 'need_review',    label: '还需巩固' },
  { id: 'tired_but_done', label: '稳稳顶住' },
];

export const STUDY_REFLECT_MAP = new Map(STUDY_REFLECT_TAGS.map((t) => [t.id, t]));

export const STUDY_ACHIEVEMENTS = [
  { id: 'first_pomo',    title: '初启番茄',   desc: '完成第 1 颗有效番茄专注',   iconId: 'tomato_focus',    paletteId: 'tomato_red' },
  { id: 'first_goal',    title: '初尝胜果',   desc: '首次达成 1 项个人阶段目标', iconId: 'flag_milestone',  paletteId: 'amber_wood' },
  { id: 'daily_sweep',   title: '今日满贯',   desc: '单日达成设定番茄目标颗数', iconId: 'crown_checkin',   paletteId: 'amber_wood' },
  { id: 'streak_3',      title: '三日成韵',   desc: '连续 3 天专注或完成习惯',   iconId: 'strive_flame',    paletteId: 'sunset_glow' },
  { id: 'streak_7',      title: '七日连胜',   desc: '连续 7 天专注或完成习惯',   iconId: 'calendar_streak', paletteId: 'violet_star' },
  { id: 'streak_21',     title: '习惯养成',   desc: '连续 21 天坚持专注与自律',  iconId: 'crest_star_ring', paletteId: 'jade_mint' },
  { id: 'goals_5',       title: '目标收割者', desc: '累计达成 5 项个人阶段目标', iconId: 'target_goal',     paletteId: 'buaa_blue' },
  { id: 'goals_20',      title: '计划大师',   desc: '累计达成 20 项个人阶段目标', iconId: 'crest_medal',     paletteId: 'violet_star' },
  { id: 'strict_gold_5', title: '金番茄守望', desc: '严格模式拿下 5 颗金番茄',   iconId: 'crest_diamond',   paletteId: 'amber_wood' },
  { id: 'hours_10',      title: '十时深潜',   desc: '累计有效专注满 10 小时',    iconId: 'hourglass_focus', paletteId: 'buaa_blue' },
  { id: 'hours_50',      title: '半百沉淀',   desc: '累计有效专注满 50 小时',    iconId: 'crest_hand_stars', paletteId: 'slate_geek' },
  { id: 'habit_hero_14', title: '自律节拍器', desc: '累计完成 14 次循环习惯打卡', iconId: 'daily_loop',      paletteId: 'forest_pine' },
];

export const STUDY_ACHIEVEMENT_MAP = new Map(STUDY_ACHIEVEMENTS.map((a) => [a.id, a]));

export const STUDY_SHOP_CATALOG = [
  {
    id: 'desk_banker_lamp',
    title: '复古绿罩学者台灯',
    desc: '放在 3D 小屋书桌右角，散发温润图书馆暖光',
    cost: 60,
    iconId: 'desk_lamp',
    paletteId: 'jade_mint',
  },
  {
    id: 'desk_pour_coffee',
    title: '手冲咖啡伴读组',
    desc: '铜壶配白瓷手冲杯，陪你度过每一个专注午后',
    cost: 100,
    iconId: 'coffee_chill',
    paletteId: 'amber_wood',
  },
  {
    id: 'desk_trophy_cup',
    title: '金番茄成就纪念杯',
    desc: '铭刻真实自律的金色荣誉杯，摆在书桌触手可及',
    cost: 160,
    iconId: 'trophy_award',
    paletteId: 'sunset_glow',
  },
  {
    id: 'desk_star_globe',
    title: '深夜星穹书桌仪',
    desc: '桌面缓缓自转的深蓝鎏金星图仪，越夜越沉静',
    cost: 240,
    iconId: 'crest_star_ring',
    paletteId: 'violet_star',
  },
];

export const STUDY_MILESTONE_PRESETS = [
  { id: 'kaoyan_exam',  label: '考研初试',     iconId: 'kaoyan_cap',     paletteId: 'violet_star' },
  { id: 'finals_week',  label: '期末考试周',   iconId: 'exam_pass',      paletteId: 'tomato_red' },
  { id: 'cet_exam',     label: '四六级考试',   iconId: 'english_abc',    paletteId: 'buaa_blue' },
  { id: 'thesis_def',   label: '毕业论文答辩', iconId: 'essay_pen',      paletteId: 'sakura_rose' },
  { id: 'contest_ddl',  label: '冯如杯 / 竞赛', iconId: 'trophy_award',  paletteId: 'amber_wood' },
  { id: 'kaogong_exam', label: '考公 / 考编',  iconId: 'law_politics',   paletteId: 'slate_geek' },
  { id: 'ielts_exam',   label: '雅思 / 托福',  iconId: 'podcast_listen', paletteId: 'jade_mint' },
  { id: 'custom_event', label: '重要目标日',   iconId: 'flag_milestone', paletteId: 'sunset_glow' },
];

export function getGoalPresetMeta(presetId, kind = 'task') {
  const id = String(presetId || '').trim();
  if (kind === 'habit') return STUDY_HABIT_PRESET_MAP.get(id) || STUDY_TASK_PRESET_MAP.get(id) || null;
  return STUDY_TASK_PRESET_MAP.get(id) || STUDY_HABIT_PRESET_MAP.get(id) || null;
}

export function formatStudyGoalTitle(goal) {
  if (!goal) return '自由专注';
  const custom = String(goal.customTitle || goal.goalTitle || '').trim();
  if (custom) return custom;
  const preset = getGoalPresetMeta(goal.presetId, goal.kind);
  const base = preset?.label || (goal.kind === 'habit' ? '日常习惯' : '学习目标');
  const act = goal.actionId ? STUDY_TASK_ACTION_MAP.get(goal.actionId) : null;
  return act && act.id ? `${base} · ${act.label}` : base;
}

export function formatDurationShort(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  if (m < 60) return `${m} 分`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r > 0 ? `${h}h ${r}m` : `${h} 小时`;
}

export function formatEtaTime(remainingSec) {
  const ms = Date.now() + Math.max(0, Number(remainingSec) || 0) * 1000;
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 轻量 Web Audio 温润木琴/风铃提示音（零外部文件、完全静音友好）
 */
let _studyAudioCtx = null;
export function playStudyChime(kind = 'pomo_done') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_studyAudioCtx) _studyAudioCtx = new AudioCtx();
    if (_studyAudioCtx.state === 'suspended') _studyAudioCtx.resume().catch(() => {});
    const ctx = _studyAudioCtx;
    const now = ctx.currentTime;
    const seqs = {
      pomo_done:   [[523.25, 0, 0.22], [659.25, 0.14, 0.24], [783.99, 0.28, 0.36]],
      break_done:  [[659.25, 0, 0.2], [587.33, 0.14, 0.2], [783.99, 0.28, 0.32]],
      celebrate:   [[523.25, 0, 0.16], [659.25, 0.11, 0.16], [783.99, 0.22, 0.2], [1046.5, 0.34, 0.45]],
      check:       [[587.33, 0, 0.12], [880.0, 0.08, 0.22]],
    };
    const notes = seqs[kind] || seqs.pomo_done;
    for (const [freq, delay, dur] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.11, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.03);
    }
  } catch {}
}

// =========================================================================
// v2.2 零流量原生 Web Audio 轻白噪音（窗外细雨 / 静谧书馆 / 绿园晚风）
// =========================================================================
export const STUDY_AMBIENT_TRACKS = [
  { id: 'off',     label: '静音',     ico: '🔇', desc: '关闭环境白噪音' },
  { id: 'rain',    label: '窗外细雨', ico: '🌧', desc: '轻柔低频雨幕声，屏蔽杂音' },
  { id: 'library', label: '静谧书馆', ico: '📚', desc: '温润书馆空气底噪，适合深度阅读' },
  { id: 'breeze',  label: '绿园晚风', ico: '🍃', desc: '缓慢起伏的林间微风，放松心神' },
];

let _ambientState = { trackId: 'off', volume: 0.35 };
let _ambientNodes = null;

function buildNoiseBuffer(ctx, kind = 'pink', seconds = 3) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      out[i] = Math.max(-1, Math.min(1, last * 3.2));
    }
  } else {
    // Paul Kellet 近似粉红噪声（温润不刺耳）
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.055));
      b6 = w * 0.115926;
    }
  }
  return buf;
}

export function stopStudyAmbientSound() {
  if (_ambientNodes) {
    try {
      const { ctx, master, srcs, lfos } = _ambientNodes;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.0001, now, 0.08);
      setTimeout(() => {
        try { srcs.forEach((s) => s.stop()); } catch {}
        try { lfos.forEach((l) => l.stop()); } catch {}
        try { master.disconnect(); } catch {}
      }, 260);
    } catch {}
    _ambientNodes = null;
  }
  _ambientState = { ..._ambientState, trackId: 'off' };
}

export function setStudyAmbientSound(trackId, volume = _ambientState.volume) {
  const cleanId = STUDY_AMBIENT_TRACKS.some((t) => t.id === trackId) ? trackId : 'off';
  const vol = Math.max(0.05, Math.min(1, Number(volume) || 0.35));
  _ambientState = { trackId: cleanId, volume: vol };
  if (cleanId === 'off') {
    stopStudyAmbientSound();
    return _ambientState;
  }
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return _ambientState;
    if (!_studyAudioCtx) _studyAudioCtx = new AudioCtx();
    if (_studyAudioCtx.state === 'suspended') _studyAudioCtx.resume().catch(() => {});
    const ctx = _studyAudioCtx;

    // 仅调音量时不重建音频图
    if (_ambientNodes && _ambientNodes.trackId === cleanId) {
      const targetGain = _ambientNodes.baseGain * vol;
      _ambientNodes.master.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
      return _ambientState;
    }

    stopStudyAmbientSound();
    _ambientState = { trackId: cleanId, volume: vol };

    const master = ctx.createGain();
    const baseGain = cleanId === 'rain' ? 0.22 : (cleanId === 'breeze' ? 0.20 : 0.16);
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.setTargetAtTime(baseGain * vol, ctx.currentTime, 0.25);
    master.connect(ctx.destination);

    const srcs = [];
    const lfos = [];

    if (cleanId === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = buildNoiseBuffer(ctx, 'pink', 3.5);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1650;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 220;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(master);
      src.start();
      srcs.push(src);

      // 细微屋檐低频雨幕
      const sub = ctx.createBufferSource();
      sub.buffer = buildNoiseBuffer(ctx, 'brown', 4.0);
      sub.loop = true;
      const subLp = ctx.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.value = 340;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.45;
      sub.connect(subLp);
      subLp.connect(subGain);
      subGain.connect(master);
      sub.start();
      srcs.push(sub);
    } else if (cleanId === 'library') {
      const src = ctx.createBufferSource();
      src.buffer = buildNoiseBuffer(ctx, 'brown', 4.0);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 900;
      shelf.gain.value = -10;
      src.connect(lp);
      lp.connect(shelf);
      shelf.connect(master);
      src.start();
      srcs.push(src);
    } else if (cleanId === 'breeze') {
      const src = ctx.createBufferSource();
      src.buffer = buildNoiseBuffer(ctx, 'pink', 4.0);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 1.1;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 190;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      src.connect(bp);
      bp.connect(master);
      src.start();
      lfo.start();
      srcs.push(src);
      lfos.push(lfo);
    }

    _ambientNodes = { ctx, trackId: cleanId, baseGain, master, srcs, lfos };
  } catch {}
  return _ambientState;
}

export function getStudyAmbientState() {
  return { ..._ambientState };
}

// =========================================================================
// v2.2 休息时段安全预设破冰气泡 & 搭子温暖称呼 & 截止日徽标
// =========================================================================
export const STUDY_BREAK_BUBBLES = [
  { id: 'break_next',  ico: '☕', label: '休息中 · 下颗一起冲' },
  { id: 'break_water', ico: '💧', label: '喝口水伸个懒腰' },
  { id: 'need_buddy',  ico: '🤝', label: '求同频搭子一起学' },
  { id: 'fighting',    ico: '🔥', label: '稳住，拿下这一颗' },
  { id: 'done_today',  ico: '🎉', label: '今日目标达标收工' },
];
export const STUDY_BREAK_BUBBLE_MAP = new Map(STUDY_BREAK_BUBBLES.map((b) => [b.id, b]));

export function formatStudyBuddyLabel(b) {
  if (!b) return '自习同学';
  if (b.isSelf) return '我自己';
  if (b.remark) return b.remark;
  const col = String(b.college || '').replace(/学院|书院/g, '').trim().slice(0, 6);
  const firstTagId = Array.isArray(b.tags) && b.tags.length ? b.tags[0] : '';
  const tagMeta = firstTagId ? getStudyTagMeta(firstTagId) : null;
  const tagLbl = tagMeta ? tagMeta.label : '';
  if (col && tagLbl) return `${col} · ${tagLbl}同学`;
  if (tagLbl) return `${tagLbl}自习同学`;
  if (col) return `${col}同学`;
  return `自习同学 #${String(b.userId || '').slice(-4)}`;
}

export function formatDueDateBadge(dueDate, dueDaysLeft) {
  if (!dueDate) return null;
  const d = Number(dueDaysLeft);
  if (!Number.isFinite(d)) return { text: dueDate.slice(5), cls: 'normal' };
  if (d < 0) return { text: `已过 ${Math.abs(d)} 天`, cls: 'overdue' };
  if (d === 0) return { text: '今天截止', cls: 'urgent' };
  if (d === 1) return { text: '明天截止', cls: 'soon' };
  if (d <= 3) return { text: `${d} 天后截止`, cls: 'soon' };
  return { text: `${dueDate.slice(5)} 截止`, cls: 'normal' };
}
