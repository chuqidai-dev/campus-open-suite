/**
 * CampusSuite 自习室 & 目标番茄时钟后端模块（v2.0：SQLite 持久化 + 纯预设个人目标/循环习惯 + 顺手/严格双模式番茄 + 热力图与成就徽章 + 公共/搭子/小组自习室）
 * - 100% 纯结构化预设令牌（目标主题 / 行动后缀 / 循环习惯 / Solar 图标 / 莫兰迪底色 / 复盘标签），零自由输入文本、零违禁词风险
 * - 双模式专注：
 *   * standard（默认顺手专注）：可暂停、支持倒计时/正向专注、完成直推目标进度并展开非阻塞收获卡
 *   * strict（严格防切屏）：保留 8s 宽限、>=2 次或 >=30s 强制中断、0 走神授予金番茄（A 档）
 */
const crypto = require('crypto');

const STUDY_TAG_MAX = 3;
const VALID_STUDY_TAGS = new Set([
  'kaoyan', 'baoyan', 'gaokao', 'abroad',
  'cet', 'ielts_toefl', 'kaogong', 'cert_pro',
  'finals', 'homework', 'research', 'contest',
  'coding', 'reading', 'interest', 'focus_free',
]);
const STUDY_TAG_LABELS = {
  kaoyan: '考研', baoyan: '保研', gaokao: '高考', abroad: '留学申研',
  cet: '四六级', ielts_toefl: '雅思托福', kaogong: '考公考编', cert_pro: '专业考证',
  finals: '期末考试', homework: '日常课业', research: '论文科研', contest: '学科竞赛',
  coding: '编程开发', reading: '阅读写作', interest: '兴趣学习', focus_free: '自律打卡',
};
const VALID_THEMES = new Set(['general', 'kaoyan', 'exam']);
const THEME_NAMES = {
  general: '综合自习室',
  kaoyan: '考研冲刺室',
  exam: '期末考证室',
};
const PRIVATE_PRESET_TITLES = {
  kaoyan_desk: { title: '考研冲刺小桌', theme: 'kaoyan' },
  cet_desk: { title: '四六级结伴桌', theme: 'exam' },
  finals_desk: { title: '期末复习小桌', theme: 'exam' },
  research_desk: { title: '科研论文小桌', theme: 'kaoyan' },
  coding_desk: { title: '编程打卡小桌', theme: 'general' },
  cozy_desk: { title: '静心搭子小室', theme: 'general' },
};
const PUBLIC_ROOM_CAP = 12;
const PRIVATE_ROOM_MIN_CAP = 2;
const PRIVATE_ROOM_MAX_CAP = 4;
const AWAY_BREAK_COUNT = 2;
const AWAY_BREAK_TOTAL_SEC = 30;
const VALID_FOCUS_MIN = new Set([15, 25, 45, 50]);
const VALID_BREAK_MIN = new Set([5, 10]);

// ---- v2.0 纯预设白名单（与 demo3d/community/study-catalog.js & club-badge-catalog.js 严格同源） ----
const VALID_GOAL_PALETTES = new Set([
  'buaa_blue', 'tomato_red', 'jade_mint', 'amber_wood', 'sakura_rose',
  'violet_star', 'slate_geek', 'sunset_glow', 'forest_pine', 'ink_scroll',
]);

const VALID_GOAL_ICONS = new Set([
  'crest_medal', 'crest_star_ring', 'crest_star_fall', 'crest_moon', 'crest_compass',
  'crest_bonfire', 'crest_magic', 'crest_diamond', 'crest_ghost', 'crest_incognito',
  'crest_masks', 'crest_butterfly', 'crest_flower', 'crest_tree', 'crest_paw',
  'crest_dog', 'crest_puzzle', 'crest_bolt', 'crest_command', 'crest_cloud_sun', 'crest_hand_stars',
  'tomato_focus', 'exam_pass', 'reading_book', 'library_books', 'bookmark_read',
  'flashcard_memo', 'checklist_plan', 'strive_flame', 'desk_lamp', 'kaoyan_cap',
  'early_bird', 'essay_pen', 'idea_eureka', 'hourglass_focus', 'podcast_listen',
  'mic_speech', 'trophy_award', 'lucky_koi', 'clover_luck', 'target_goal',
  'wake_early', 'sleep_early', 'daily_loop', 'calendar_streak', 'water_hydrate',
  'detox_phone', 'diary_review', 'meditation_calm', 'flag_milestone', 'crown_checkin',
  'piggy_saving', 'diet_salad', 'tidy_room', 'mood_sunny',
  'cyber_terminal', 'cyber_code', 'cyber_radar', 'cyber_satellite', 'cyber_eye',
  'cyber_shield', 'cyber_server', 'cyber_bug', 'cyber_disk', 'cyber_keyboard',
  'cyber_magnet', 'cyber_battery', 'cyber_radio', 'cyber_cloud_bolt',
  'art_brush', 'art_roller', 'art_pentool', 'art_layers', 'art_vinyl',
  'art_turntable', 'art_gallery', 'art_film', 'art_pipette', 'art_scissors',
  'art_perfume', 'art_glasses', 'art_3d', 'art_tv',
  'english_abc', 'math_integral', 'chinese_ink', 'physics_atom', 'chem_potion',
  'econ_coin', 'law_politics', 'med_bio', 'geo_earth', 'design_ui',
  'hanggai_plane', 'aero_rocket', 'computer_code', 'circuit_chip',
  'drone_uav', 'gear_mech', 'lab_flask', 'star_buaa',
  'hiking_peak', 'running_track', 'ball_sports', 'cycling_bike', 'badminton_birdie',
  'pingpong_paddle', 'ball_soccer', 'fitness_gym', 'swim_pool', 'campus_walk',
  'campus_cat', 'boba_tea', 'music_note', 'camera_lens', 'coffee_chill',
  'game_pad', 'art_palette', 'movie_night',
]);

const TASK_PRESETS = {
  kaoyan_math:      { cat: 'exam',     iconId: 'math_integral',   paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 45, tag: 'kaoyan' },
  kaoyan_eng:       { cat: 'exam',     iconId: 'english_abc',     paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'kaoyan' },
  kaoyan_pol:       { cat: 'exam',     iconId: 'law_politics',    paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'kaoyan' },
  kaoyan_pro:       { cat: 'exam',     iconId: 'kaoyan_cap',      paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'kaoyan' },
  cet_prep:         { cat: 'exam',     iconId: 'english_abc',     paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'cet' },
  ielts_toefl_prep: { cat: 'exam',     iconId: 'podcast_listen',  paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'ielts_toefl' },
  finals_sprint:    { cat: 'exam',     iconId: 'exam_pass',       paletteId: 'tomato_red',  defaultPomos: 4, focusMin: 25, tag: 'finals' },
  kaogong_prep:     { cat: 'exam',     iconId: 'law_politics',    paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'kaogong' },
  cert_exam:        { cat: 'exam',     iconId: 'trophy_award',    paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'cert_pro' },
  baoyan_prep:      { cat: 'exam',     iconId: 'crest_star_ring', paletteId: 'violet_star', defaultPomos: 3, focusMin: 25, tag: 'baoyan' },
  math_course:      { cat: 'course',   iconId: 'math_integral',   paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 25, tag: 'finals' },
  physics_course:   { cat: 'course',   iconId: 'physics_atom',    paletteId: 'slate_geek',  defaultPomos: 3, focusMin: 25, tag: 'finals' },
  cs_course:        { cat: 'course',   iconId: 'computer_code',   paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'coding' },
  ee_course:        { cat: 'course',   iconId: 'circuit_chip',    paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 25, tag: 'finals' },
  aero_course:      { cat: 'course',   iconId: 'hanggai_plane',   paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'finals' },
  mech_course:      { cat: 'course',   iconId: 'gear_mech',       paletteId: 'slate_geek',  defaultPomos: 3, focusMin: 25, tag: 'finals' },
  chem_bio_course:  { cat: 'course',   iconId: 'chem_potion',     paletteId: 'sunset_glow', defaultPomos: 3, focusMin: 25, tag: 'finals' },
  econ_law_course:  { cat: 'course',   iconId: 'econ_coin',       paletteId: 'forest_pine', defaultPomos: 3, focusMin: 25, tag: 'finals' },
  homework_task:    { cat: 'course',   iconId: 'checklist_plan',  paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'homework' },
  course_preview:   { cat: 'course',   iconId: 'bookmark_read',   paletteId: 'jade_mint',   defaultPomos: 2, focusMin: 25, tag: 'homework' },
  paper_reading:    { cat: 'research', iconId: 'library_books',   paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 45, tag: 'research' },
  thesis_writing:   { cat: 'research', iconId: 'essay_pen',       paletteId: 'sakura_rose', defaultPomos: 4, focusMin: 45, tag: 'research' },
  lab_experiment:   { cat: 'research', iconId: 'lab_flask',       paletteId: 'buaa_blue',   defaultPomos: 4, focusMin: 45, tag: 'research' },
  data_analysis:    { cat: 'research', iconId: 'cyber_radar',     paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 25, tag: 'research' },
  slide_defense:    { cat: 'research', iconId: 'mic_speech',      paletteId: 'violet_star', defaultPomos: 3, focusMin: 25, tag: 'research' },
  contest_prep:     { cat: 'research', iconId: 'trophy_award',    paletteId: 'sunset_glow', defaultPomos: 4, focusMin: 45, tag: 'contest' },
  algo_practice:    { cat: 'code',     iconId: 'cyber_code',      paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'coding' },
  project_dev:      { cat: 'code',     iconId: 'cyber_terminal',  paletteId: 'slate_geek',  defaultPomos: 4, focusMin: 45, tag: 'coding' },
  debug_refactor:   { cat: 'code',     iconId: 'cyber_bug',       paletteId: 'tomato_red',  defaultPomos: 3, focusMin: 25, tag: 'coding' },
  ai_model:         { cat: 'code',     iconId: 'cyber_satellite', paletteId: 'violet_star', defaultPomos: 4, focusMin: 45, tag: 'coding' },
  tech_docs:        { cat: 'code',     iconId: 'cyber_keyboard',  paletteId: 'slate_geek',  defaultPomos: 2, focusMin: 25, tag: 'coding' },
  sys_design:       { cat: 'code',     iconId: 'cyber_server',    paletteId: 'jade_mint',   defaultPomos: 3, focusMin: 45, tag: 'coding' },
  deep_reading:     { cat: 'reading',  iconId: 'reading_book',    paletteId: 'jade_mint',   defaultPomos: 2, focusMin: 25, tag: 'reading' },
  vocab_sprint:     { cat: 'reading',  iconId: 'flashcard_memo',  paletteId: 'violet_star', defaultPomos: 2, focusMin: 15, tag: 'cet' },
  listening_speak:  { cat: 'reading',  iconId: 'podcast_listen',  paletteId: 'buaa_blue',   defaultPomos: 2, focusMin: 25, tag: 'cet' },
  writing_note:     { cat: 'reading',  iconId: 'diary_review',    paletteId: 'forest_pine', defaultPomos: 2, focusMin: 25, tag: 'reading' },
  online_course:    { cat: 'reading',  iconId: 'hourglass_focus', paletteId: 'amber_wood',  defaultPomos: 3, focusMin: 25, tag: 'interest' },
  plan_organize:    { cat: 'reading',  iconId: 'flag_milestone',  paletteId: 'tomato_red',  defaultPomos: 1, focusMin: 15, tag: 'focus_free' },
  art_drawing:      { cat: 'creative', iconId: 'art_brush',       paletteId: 'sakura_rose', defaultPomos: 3, focusMin: 25, tag: 'interest' },
  design_3d:        { cat: 'creative', iconId: 'design_ui',       paletteId: 'violet_star', defaultPomos: 3, focusMin: 45, tag: 'interest' },
  music_practice:   { cat: 'creative', iconId: 'music_note',      paletteId: 'tomato_red',  defaultPomos: 2, focusMin: 25, tag: 'interest' },
  video_photo:      { cat: 'creative', iconId: 'camera_lens',     paletteId: 'buaa_blue',   defaultPomos: 3, focusMin: 25, tag: 'interest' },
  workout_session:  { cat: 'creative', iconId: 'fitness_gym',     paletteId: 'sunset_glow', defaultPomos: 2, focusMin: 25, tag: 'focus_free' },
  deep_focus_free:  { cat: 'creative', iconId: 'tomato_focus',    paletteId: 'tomato_red',  defaultPomos: 4, focusMin: 25, tag: 'focus_free' },
};

const HABIT_PRESETS = {
  habit_wake_early:  { cat: 'habit', iconId: 'wake_early',      paletteId: 'sunset_glow', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_sleep_early: { cat: 'habit', iconId: 'sleep_early',     paletteId: 'slate_geek',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_vocab:       { cat: 'habit', iconId: 'flashcard_memo',  paletteId: 'violet_star', defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'cet' },
  habit_reading:     { cat: 'habit', iconId: 'reading_book',    paletteId: 'jade_mint',   defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'reading' },
  habit_drill:       { cat: 'habit', iconId: 'checklist_plan',  paletteId: 'buaa_blue',   defaultMode: 'pomodoro', targetPomos: 2, focusMin: 25, tag: 'finals' },
  habit_coding:      { cat: 'habit', iconId: 'cyber_code',      paletteId: 'slate_geek',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'coding' },
  habit_listening:   { cat: 'habit', iconId: 'podcast_listen',  paletteId: 'amber_wood',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'cet' },
  habit_review:      { cat: 'habit', iconId: 'diary_review',    paletteId: 'jade_mint',   defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_detox:       { cat: 'habit', iconId: 'detox_phone',     paletteId: 'tomato_red',  defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'focus_free' },
  habit_run:         { cat: 'habit', iconId: 'running_track',   paletteId: 'tomato_red',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 25, tag: 'focus_free' },
  habit_water:       { cat: 'habit', iconId: 'water_hydrate',   paletteId: 'buaa_blue',   defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_meditate:    { cat: 'habit', iconId: 'meditation_calm', paletteId: 'forest_pine', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_tidy:        { cat: 'habit', iconId: 'tidy_room',       paletteId: 'amber_wood',  defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
  habit_music_art:   { cat: 'habit', iconId: 'art_brush',       paletteId: 'sakura_rose', defaultMode: 'pomodoro', targetPomos: 1, focusMin: 25, tag: 'interest' },
  habit_paper:       { cat: 'habit', iconId: 'essay_pen',       paletteId: 'sakura_rose', defaultMode: 'pomodoro', targetPomos: 2, focusMin: 25, tag: 'research' },
  habit_saving:      { cat: 'habit', iconId: 'piggy_saving',    paletteId: 'sakura_rose', defaultMode: 'checkin',  targetPomos: 1, focusMin: 15, tag: 'focus_free' },
};

const VALID_TASK_ACTIONS = new Set([
  '', 'practice', 'lecture', 'memorize', 'mock_exam', 'mistakes',
  'writing', 'coding_lab', 'review', 'sprint', 'breakthrough', 'outline', 'summary',
]);
const VALID_PRIORITIES = new Set(['normal', 'high', 'urgent']);
const VALID_HORIZONS = new Set(['today', 'week', 'ongoing']);
const VALID_HABIT_MODES = new Set(['pomodoro', 'checkin']);
const VALID_HABIT_FREQS = new Set(['daily', 'weekdays', 'weekly_5', 'weekly_3']);
const VALID_REFLECT_TAGS = new Set([
  '', 'flow', 'breakthrough', 'steady', 'notes_done', 'need_review', 'tired_but_done',
]);

const STARTER_PACKS = {
  kaoyan_pack: [
    { kind: 'task',  presetId: 'kaoyan_math', actionId: 'practice',  targetPomos: 4, focusMin: 45, priority: 'high',   horizon: 'today' },
    { kind: 'task',  presetId: 'kaoyan_eng',  actionId: 'mock_exam', targetPomos: 2, focusMin: 25, priority: 'normal', horizon: 'today' },
    { kind: 'habit', presetId: 'habit_vocab', targetPomos: 1, focusMin: 25, habitMode: 'pomodoro', freq: 'daily' },
  ],
  finals_pack: [
    { kind: 'task',  presetId: 'finals_sprint', actionId: 'review',   targetPomos: 4, focusMin: 25, priority: 'urgent', horizon: 'today' },
    { kind: 'task',  presetId: 'homework_task', actionId: 'mistakes', targetPomos: 2, focusMin: 25, priority: 'high',   horizon: 'today' },
    { kind: 'habit', presetId: 'habit_sleep_early', targetPomos: 1, focusMin: 15, habitMode: 'checkin', freq: 'daily' },
  ],
  research_pack: [
    { kind: 'task',  presetId: 'paper_reading',  actionId: 'memorize', targetPomos: 3, focusMin: 45, priority: 'high',   horizon: 'today' },
    { kind: 'task',  presetId: 'thesis_writing', actionId: 'writing',  targetPomos: 4, focusMin: 45, priority: 'normal', horizon: 'week' },
    { kind: 'habit', presetId: 'habit_paper', targetPomos: 2, focusMin: 25, habitMode: 'pomodoro', freq: 'weekdays' },
  ],
  rhythm_pack: [
    { kind: 'task',  presetId: 'deep_reading', actionId: 'memorize', targetPomos: 2, focusMin: 25, priority: 'normal', horizon: 'today' },
    { kind: 'habit', presetId: 'habit_wake_early',  targetPomos: 1, focusMin: 15, habitMode: 'checkin', freq: 'daily' },
    { kind: 'habit', presetId: 'habit_sleep_early', targetPomos: 1, focusMin: 15, habitMode: 'checkin', freq: 'daily' },
    { kind: 'habit', presetId: 'habit_run',         targetPomos: 1, focusMin: 25, habitMode: 'checkin', freq: 'weekly_5' },
  ],
};

const ACHIEVEMENT_RULES = [
  { id: 'first_pomo',    target: 1,    metric: (m) => m.totalCompleted },
  { id: 'first_goal',    target: 1,    metric: (m) => m.completedGoals },
  { id: 'daily_sweep',   target: 1,    metric: (m) => m.dailySweeps },
  { id: 'streak_3',      target: 3,    metric: (m) => m.bestStreak },
  { id: 'streak_7',      target: 7,    metric: (m) => m.bestStreak },
  { id: 'streak_21',     target: 21,   metric: (m) => m.bestStreak },
  { id: 'goals_5',       target: 5,    metric: (m) => m.completedGoals },
  { id: 'goals_20',      target: 20,   metric: (m) => m.completedGoals },
  { id: 'strict_gold_5', target: 5,    metric: (m) => m.strictGradeA },
  { id: 'hours_10',      target: 600,  metric: (m) => m.totalMinutes },
  { id: 'hours_50',      target: 3000, metric: (m) => m.totalMinutes },
  { id: 'habit_hero_14', target: 14,   metric: (m) => m.totalHabitCheckins },
];

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

const STUDY_SHOP_ITEMS = {
  desk_banker_lamp: { id: 'desk_banker_lamp', cost: 60,  iconId: 'desk_lamp',      paletteId: 'jade_mint' },
  desk_pour_coffee: { id: 'desk_pour_coffee', cost: 100, iconId: 'coffee_chill',   paletteId: 'amber_wood' },
  desk_trophy_cup:  { id: 'desk_trophy_cup',  cost: 160, iconId: 'trophy_award',   paletteId: 'sunset_glow' },
  desk_star_globe:  { id: 'desk_star_globe',  cost: 240, iconId: 'crest_star_ring', paletteId: 'violet_star' },
};

const MILESTONE_PRESETS = {
  kaoyan_exam:   { label: '考研初试',     iconId: 'kaoyan_cap',     paletteId: 'violet_star' },
  finals_week:   { label: '期末考试周',   iconId: 'exam_pass',      paletteId: 'tomato_red' },
  cet_exam:      { label: '四六级考试',   iconId: 'english_abc',    paletteId: 'buaa_blue' },
  thesis_def:    { label: '毕业论文答辩', iconId: 'essay_pen',      paletteId: 'sakura_rose' },
  contest_ddl:   { label: '冯如杯 / 竞赛', iconId: 'trophy_award',  paletteId: 'amber_wood' },
  kaogong_exam:  { label: '考公 / 考编',  iconId: 'law_politics',   paletteId: 'slate_geek' },
  ielts_exam:    { label: '雅思 / 托福',  iconId: 'podcast_listen', paletteId: 'jade_mint' },
  custom_event:  { label: '重要目标日',   iconId: 'flag_milestone', paletteId: 'sunset_glow' },
};

const CLUB_SPARK_TIERS = [10, 25, 50, 100];

const HOURLY_SLOTS = [
  { id: 'morning',   label: '晨光', range: '06-11', match: (h) => h >= 6 && h < 11 },
  { id: 'noon',      label: '午间', range: '11-14', match: (h) => h >= 11 && h < 14 },
  { id: 'afternoon', label: '午后', range: '14-18', match: (h) => h >= 14 && h < 18 },
  { id: 'evening',   label: '晚间', range: '18-23', match: (h) => h >= 18 && h < 23 },
  { id: 'night',     label: '深夜', range: '23-06', match: (h) => h >= 23 || h < 6 },
];

function weekKeyShanghai(nowMs = Date.now()) {
  // 以北京时间周一为一周起点，返回该周周一 YYYY-MM-DD 作为唯一周键
  const d = new Date(Number(nowMs) + 8 * 3600 * 1000);
  const dow = d.getUTCDay();
  const monOff = dow === 0 ? -6 : (1 - dow);
  return dayKeyOffset(nowMs, monOff);
}

function shanghaiHourOf(tsMs) {
  const d = new Date(Number(tsMs) + 8 * 3600 * 1000);
  return d.getUTCHours();
}

function daysBetweenKeys(fromKey, toKey) {
  const a = Date.parse(`${fromKey}T00:00:00Z`);
  const b = Date.parse(`${toKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function normalizeStudyTags(raw) {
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
    if (!id || seen.has(id) || !VALID_STUDY_TAGS.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= STUDY_TAG_MAX) break;
  }
  return out;
}

function parseStudyTagsJson(raw) {
  return normalizeStudyTags(raw);
}

function todayKeyShanghai(nowMs = Date.now()) {
  const d = new Date(Number(nowMs) + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayKeyOffset(baseNowMs, offsetDays) {
  return todayKeyShanghai(Number(baseNowMs) + Number(offsetDays) * 86400 * 1000);
}

function getCurrentWeekDaysShanghai(nowMs = Date.now()) {
  const d = new Date(Number(nowMs) + 8 * 3600 * 1000);
  const dowSun0 = d.getUTCDay(); // 0=Sun..6=Sat
  const monOffset = dowSun0 === 0 ? -6 : (1 - dowSun0);
  const todayStr = todayKeyShanghai(nowMs);
  const yestStr = dayKeyOffset(nowMs, -1);
  const out = [];
  for (let i = 0; i < 7; i++) {
    const dk = dayKeyOffset(nowMs, monOffset + i);
    out.push({
      dayKey: dk,
      label: WEEKDAY_LABELS[i],
      isToday: dk === todayStr,
      isYesterday: dk === yestStr,
      isFuture: dk > todayStr,
    });
  }
  return out;
}

function computeStreakFromDaySet(daySet, todayStr, nowMs = Date.now()) {
  if (!daySet || !daySet.size) return { currentStreak: 0, bestStreak: 0 };
  // 当前连胜：若今天已有记录则从今天倒推，否则允许从昨天倒推（当天尚未打卡不算断签）
  let currentStreak = 0;
  const startOffset = daySet.has(todayStr) ? 0 : -1;
  if (daySet.has(dayKeyOffset(nowMs, startOffset))) {
    for (let off = startOffset; off >= -365; off--) {
      if (daySet.has(dayKeyOffset(nowMs, off))) currentStreak++;
      else break;
    }
  }
  // 历史最长连胜
  const sorted = Array.from(daySet).sort();
  let best = 0;
  let run = 0;
  let prevMs = null;
  for (const dk of sorted) {
    const t = Date.parse(`${dk}T00:00:00Z`);
    if (!Number.isFinite(t)) continue;
    if (prevMs !== null && Math.round((t - prevMs) / 86400000) === 1) run++;
    else run = 1;
    if (run > best) best = run;
    prevMs = t;
  }
  return { currentStreak, bestStreak: Math.max(best, currentStreak) };
}

function genInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[crypto.randomInt(0, chars.length)];
  return out;
}

function ensureColumn(db, tableName, colName, colDef) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
    if (!cols.some((c) => c.name === colName)) {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
    }
  } catch {}
}

function createStudyApi({
  db,
  json,
  fail,
  readBody,
  feishu,
  checkContent,
  moderateLlmQuery,
  moderateLlmResponse,
  getStudyLiveSnapshot,
  getFriendRemark,
  isFriendPair,
  getFriendRelation,
  onStudyTagsUpdated,
  onSendStudyCheer,
}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_daily_goals(
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      target_count INTEGER NOT NULL DEFAULT 4,
      focus_min INTEGER NOT NULL DEFAULT 25,
      break_min INTEGER NOT NULL DEFAULT 5,
      updated INTEGER NOT NULL,
      PRIMARY KEY(user_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS study_pomodoros(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      room_key TEXT NOT NULL DEFAULT '',
      primary_tag TEXT NOT NULL DEFAULT '',
      duration_min INTEGER NOT NULL DEFAULT 25,
      actual_sec INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'completed',
      grade TEXT NOT NULL DEFAULT 'B',
      distract_count INTEGER NOT NULL DEFAULT 0,
      distract_sec INTEGER NOT NULL DEFAULT 0,
      started_at INTEGER NOT NULL,
      ended_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS study_pomo_user_day ON study_pomodoros(user_id, day_key, ended_at DESC);
    CREATE INDEX IF NOT EXISTS study_pomo_user_status ON study_pomodoros(user_id, status);
    CREATE TABLE IF NOT EXISTS study_goals(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'task',
      preset_id TEXT NOT NULL,
      action_id TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'exam',
      icon_id TEXT NOT NULL DEFAULT 'tomato_focus',
      palette_id TEXT NOT NULL DEFAULT 'buaa_blue',
      priority TEXT NOT NULL DEFAULT 'normal',
      horizon TEXT NOT NULL DEFAULT 'today',
      target_pomos INTEGER NOT NULL DEFAULT 4,
      done_pomos INTEGER NOT NULL DEFAULT 0,
      focus_min INTEGER NOT NULL DEFAULT 25,
      habit_mode TEXT NOT NULL DEFAULT 'pomodoro',
      freq TEXT NOT NULL DEFAULT 'daily',
      status TEXT NOT NULL DEFAULT 'active',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      completed_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS study_goals_user_kind ON study_goals(user_id, kind, status, updated_at DESC);
    CREATE TABLE IF NOT EXISTS study_habit_logs(
      user_id INTEGER NOT NULL,
      goal_id INTEGER NOT NULL REFERENCES study_goals(id) ON DELETE CASCADE,
      day_key TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 1,
      source TEXT NOT NULL DEFAULT 'checkin',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(goal_id, day_key)
    );
    CREATE INDEX IF NOT EXISTS study_habit_logs_user_day ON study_habit_logs(user_id, day_key);
    CREATE TABLE IF NOT EXISTS study_achievements(
      user_id INTEGER NOT NULL,
      badge_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, badge_id)
    );
    CREATE TABLE IF NOT EXISTS study_ai_reviews(
      user_id INTEGER NOT NULL,
      period_key TEXT NOT NULL,
      content_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, period_key)
    );
    CREATE TABLE IF NOT EXISTS study_milestones(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      preset_id TEXT NOT NULL DEFAULT 'custom_event',
      custom_title TEXT NOT NULL DEFAULT '',
      target_date TEXT NOT NULL,
      icon_id TEXT NOT NULL DEFAULT 'flag_milestone',
      palette_id TEXT NOT NULL DEFAULT 'sunset_glow',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS study_milestones_user ON study_milestones(user_id, target_date ASC);
    CREATE TABLE IF NOT EXISTS study_shields(
      user_id INTEGER PRIMARY KEY,
      shields_count INTEGER NOT NULL DEFAULT 1,
      total_earned INTEGER NOT NULL DEFAULT 1,
      last_milestone INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS study_shield_uses(
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS study_wallets(
      user_id INTEGER PRIMARY KEY,
      stars_balance INTEGER NOT NULL DEFAULT 0,
      total_earned INTEGER NOT NULL DEFAULT 0,
      unlocked_items_json TEXT NOT NULL DEFAULT '[]',
      equipped_items_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS study_club_sparks(
      club_id INTEGER NOT NULL,
      week_key TEXT NOT NULL,
      total_pomos INTEGER NOT NULL DEFAULT 0,
      total_minutes INTEGER NOT NULL DEFAULT 0,
      contributors_json TEXT NOT NULL DEFAULT '[]',
      pet_fed_tier INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(club_id, week_key)
    );
    CREATE TABLE IF NOT EXISTS study_private_rooms(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      preset_id TEXT NOT NULL DEFAULT 'cozy_desk',
      title TEXT NOT NULL DEFAULT '静心搭子小室',
      theme TEXT NOT NULL DEFAULT 'general',
      owner_user_id INTEGER NOT NULL,
      max_seats INTEGER NOT NULL DEFAULT 4,
      tags_json TEXT NOT NULL DEFAULT '[]',
      created INTEGER NOT NULL,
      last_active INTEGER NOT NULL,
      closed INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS study_priv_owner ON study_private_rooms(owner_user_id, closed, last_active DESC);
    CREATE TABLE IF NOT EXISTS study_private_members(
      room_id INTEGER NOT NULL REFERENCES study_private_rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL,
      joined INTEGER NOT NULL,
      PRIMARY KEY(room_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS study_priv_mem_user ON study_private_members(user_id, joined DESC);
    CREATE TABLE IF NOT EXISTS study_cheers(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      room_key TEXT NOT NULL DEFAULT '',
      created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS study_cheers_to ON study_cheers(to_user_id, created DESC);
  `);

  // 安全增量扩展 study_pomodoros & study_goals 列（兼容既有数据库；custom_title/note/goal_title 严格仅本人可见）
  ensureColumn(db, 'study_pomodoros', 'goal_id', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'study_pomodoros', 'goal_preset', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_pomodoros', 'goal_action', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_pomodoros', 'goal_title', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_pomodoros', 'timer_mode', "TEXT NOT NULL DEFAULT 'countdown'");
  ensureColumn(db, 'study_pomodoros', 'guard_mode', "TEXT NOT NULL DEFAULT 'standard'");
  ensureColumn(db, 'study_pomodoros', 'reflect_tag', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_pomodoros', 'pomos_earned', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'study_goals', 'custom_title', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_goals', 'note', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_goals', 'due_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'study_goals', 'checklist_json', "TEXT NOT NULL DEFAULT '[]'");

  const S = {
    getUserRow: db.prepare('SELECT id, gid, pixel_id, skinh, vstatus, college, study_tags FROM users WHERE id = ?'),
    setUserTags: db.prepare('UPDATE users SET study_tags = ? WHERE id = ?'),
    getGoal: db.prepare('SELECT * FROM study_daily_goals WHERE user_id = ? AND day_key = ?'),
    upsertGoal: db.prepare(`
      INSERT INTO study_daily_goals(user_id, day_key, target_count, focus_min, break_min, updated)
      VALUES(?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, day_key) DO UPDATE SET
        target_count = excluded.target_count,
        focus_min = excluded.focus_min,
        break_min = excluded.break_min,
        updated = excluded.updated
    `),
    getLatestGoal: db.prepare('SELECT target_count, focus_min, break_min FROM study_daily_goals WHERE user_id = ? ORDER BY updated DESC LIMIT 1'),
    insertPomo: db.prepare(`
      INSERT INTO study_pomodoros(
        user_id, day_key, room_key, primary_tag, duration_min, actual_sec,
        status, grade, distract_count, distract_sec, started_at, ended_at,
        goal_id, goal_preset, goal_action, goal_title, timer_mode, guard_mode, reflect_tag, pomos_earned
      )
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    getPomoById: db.prepare('SELECT * FROM study_pomodoros WHERE id = ? AND user_id = ?'),
    updatePomoReflect: db.prepare('UPDATE study_pomodoros SET grade = ?, reflect_tag = ? WHERE id = ? AND user_id = ?'),
    listTodayPomos: db.prepare('SELECT * FROM study_pomodoros WHERE user_id = ? AND day_key = ? ORDER BY ended_at DESC, id DESC LIMIT 40'),
    sumUserStats: db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'completed' THEN COALESCE(pomos_earned, 1) ELSE 0 END), 0) AS total_completed,
        COUNT(CASE WHEN status = 'completed' AND grade = 'A' THEN 1 END) AS total_grade_a,
        COUNT(CASE WHEN status = 'completed' AND grade = 'A' AND (guard_mode = 'strict' OR guard_mode = '') THEN 1 END) AS strict_grade_a,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN duration_min ELSE 0 END), 0) AS total_minutes,
        COALESCE(SUM(CASE WHEN status = 'completed' AND day_key = ? THEN COALESCE(pomos_earned, 1) ELSE 0 END), 0) AS today_completed,
        COALESCE(SUM(CASE WHEN status = 'completed' AND day_key = ? THEN duration_min ELSE 0 END), 0) AS today_minutes
      FROM study_pomodoros
      WHERE user_id = ?
    `),
    listPomoDaysAgg: db.prepare(`
      SELECT day_key,
        COALESCE(SUM(duration_min), 0) AS minutes,
        COALESCE(SUM(COALESCE(pomos_earned, 1)), 0) AS pomos
      FROM study_pomodoros
      WHERE user_id = ? AND status = 'completed'
      GROUP BY day_key
    `),
    listGoalBreakdown30: db.prepare(`
      SELECT goal_preset, goal_action, goal_title,
        COALESCE(SUM(duration_min), 0) AS minutes,
        COALESCE(SUM(COALESCE(pomos_earned, 1)), 0) AS pomos
      FROM study_pomodoros
      WHERE user_id = ? AND status = 'completed' AND day_key >= ?
      GROUP BY goal_preset, goal_action, goal_title
      ORDER BY minutes DESC
      LIMIT 8
    `),
    countDailySweeps: db.prepare(`
      SELECT COUNT(*) AS n FROM (
        SELECT p.day_key,
          COALESCE(SUM(COALESCE(p.pomos_earned, 1)), 0) AS done_cnt,
          COALESCE((SELECT g.target_count FROM study_daily_goals g WHERE g.user_id = p.user_id AND g.day_key = p.day_key), 4) AS tgt_cnt
        FROM study_pomodoros p
        WHERE p.user_id = ? AND p.status = 'completed'
        GROUP BY p.day_key
        HAVING done_cnt >= tgt_cnt
      )
    `),

    // v2.0 目标与习惯
    listUserGoals: db.prepare(`
      SELECT * FROM study_goals
      WHERE user_id = ? AND status != 'archived'
      ORDER BY
        CASE status WHEN 'active' THEN 0 ELSE 1 END,
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
        CASE horizon WHEN 'today' THEN 0 WHEN 'week' THEN 1 ELSE 2 END,
        sort_order ASC,
        updated_at DESC
      LIMIT 80
    `),
    getGoalById: db.prepare('SELECT * FROM study_goals WHERE id = ? AND user_id = ? AND status != \'archived\''),
    countActiveGoalsByKind: db.prepare('SELECT COUNT(*) AS n FROM study_goals WHERE user_id = ? AND kind = ? AND status = \'active\''),
    findActiveDuplicateGoal: db.prepare('SELECT id FROM study_goals WHERE user_id = ? AND kind = ? AND preset_id = ? AND action_id = ? AND custom_title = ? AND status = \'active\' LIMIT 1'),
    countCompletedTasks: db.prepare('SELECT COUNT(*) AS n FROM study_goals WHERE user_id = ? AND kind = \'task\' AND status = \'completed\''),
    insertStudyGoal: db.prepare(`
      INSERT INTO study_goals(
        user_id, kind, preset_id, action_id, custom_title, note, category, icon_id, palette_id,
        priority, horizon, target_pomos, done_pomos, focus_min, habit_mode, freq,
        due_date, checklist_json,
        status, sort_order, created_at, updated_at, completed_at
      )
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'active', 0, ?, ?, 0)
    `),
    updateStudyGoal: db.prepare(`
      UPDATE study_goals
      SET action_id = ?, custom_title = ?, note = ?, icon_id = ?, palette_id = ?, priority = ?, horizon = ?,
          target_pomos = ?, focus_min = ?, habit_mode = ?, freq = ?, due_date = ?, checklist_json = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `),
    countOfflinePomosToday: db.prepare("SELECT COUNT(*) AS n FROM study_pomodoros WHERE user_id = ? AND day_key = ? AND timer_mode = 'offline'"),
    bumpTaskDonePomos: db.prepare('UPDATE study_goals SET done_pomos = done_pomos + ?, updated_at = ? WHERE id = ? AND user_id = ?'),
    setGoalStatus: db.prepare('UPDATE study_goals SET status = ?, completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?'),
    archiveGoal: db.prepare('UPDATE study_goals SET status = \'archived\', updated_at = ? WHERE id = ? AND user_id = ?'),

    // 习惯每日日志
    listHabitLogsForUser: db.prepare('SELECT goal_id, day_key, count, source FROM study_habit_logs WHERE user_id = ? ORDER BY day_key ASC'),
    getHabitLogToday: db.prepare('SELECT * FROM study_habit_logs WHERE goal_id = ? AND day_key = ?'),
    upsertHabitLog: db.prepare(`
      INSERT INTO study_habit_logs(user_id, goal_id, day_key, count, source, updated_at)
      VALUES(?, ?, ?, ?, ?, ?)
      ON CONFLICT(goal_id, day_key) DO UPDATE SET
        count = excluded.count,
        source = excluded.source,
        updated_at = excluded.updated_at
    `),
    deleteHabitLog: db.prepare('DELETE FROM study_habit_logs WHERE goal_id = ? AND day_key = ? AND user_id = ?'),
    countTotalHabitLogs: db.prepare('SELECT COUNT(*) AS n FROM study_habit_logs WHERE user_id = ? AND count > 0'),

    // 成就徽章
    listUnlockedBadges: db.prepare('SELECT badge_id, unlocked_at FROM study_achievements WHERE user_id = ?'),
    insertUnlockedBadge: db.prepare('INSERT OR IGNORE INTO study_achievements(user_id, badge_id, unlocked_at) VALUES(?, ?, ?)'),

    // v2.1 精细统计 / AI 复盘缓存 / 倒计时牌 / 连胜护盾 / 星砂钱包 / 小组共学星火
    listRecentCompletedPomos60: db.prepare(`
      SELECT started_at, ended_at, duration_min, grade, guard_mode, reflect_tag, pomos_earned
      FROM study_pomodoros
      WHERE user_id = ? AND status = 'completed' AND day_key >= ?
      ORDER BY ended_at DESC
      LIMIT 400
    `),
    listCompletedTasksEst: db.prepare(`
      SELECT target_pomos, done_pomos FROM study_goals
      WHERE user_id = ? AND kind = 'task' AND status = 'completed' AND done_pomos > 0
      ORDER BY completed_at DESC LIMIT 30
    `),
    getAiReview: db.prepare('SELECT content_json, created_at FROM study_ai_reviews WHERE user_id = ? AND period_key = ?'),
    upsertAiReview: db.prepare(`
      INSERT INTO study_ai_reviews(user_id, period_key, content_json, created_at)
      VALUES(?, ?, ?, ?)
      ON CONFLICT(user_id, period_key) DO UPDATE SET
        content_json = excluded.content_json,
        created_at = excluded.created_at
    `),
    listMilestones: db.prepare('SELECT * FROM study_milestones WHERE user_id = ? ORDER BY target_date ASC, id ASC LIMIT 6'),
    insertMilestone: db.prepare(`
      INSERT INTO study_milestones(user_id, preset_id, custom_title, target_date, icon_id, palette_id, created_at)
      VALUES(?, ?, ?, ?, ?, ?, ?)
    `),
    deleteMilestone: db.prepare('DELETE FROM study_milestones WHERE id = ? AND user_id = ?'),
    getShieldRow: db.prepare('SELECT * FROM study_shields WHERE user_id = ?'),
    upsertShieldRow: db.prepare(`
      INSERT INTO study_shields(user_id, shields_count, total_earned, last_milestone, updated_at)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        shields_count = excluded.shields_count,
        total_earned = excluded.total_earned,
        last_milestone = excluded.last_milestone,
        updated_at = excluded.updated_at
    `),
    listShieldUses: db.prepare('SELECT day_key FROM study_shield_uses WHERE user_id = ? ORDER BY day_key DESC LIMIT 30'),
    insertShieldUse: db.prepare('INSERT OR IGNORE INTO study_shield_uses(user_id, day_key, created_at) VALUES(?, ?, ?)'),
    getWalletRow: db.prepare('SELECT * FROM study_wallets WHERE user_id = ?'),
    upsertWalletRow: db.prepare(`
      INSERT INTO study_wallets(user_id, stars_balance, total_earned, unlocked_items_json, equipped_items_json, updated_at)
      VALUES(?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        stars_balance = excluded.stars_balance,
        total_earned = excluded.total_earned,
        unlocked_items_json = excluded.unlocked_items_json,
        equipped_items_json = excluded.equipped_items_json,
        updated_at = excluded.updated_at
    `),
    getClubSpark: db.prepare('SELECT * FROM study_club_sparks WHERE club_id = ? AND week_key = ?'),
    upsertClubSpark: db.prepare(`
      INSERT INTO study_club_sparks(club_id, week_key, total_pomos, total_minutes, contributors_json, pet_fed_tier, updated_at)
      VALUES(?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(club_id, week_key) DO UPDATE SET
        total_pomos = excluded.total_pomos,
        total_minutes = excluded.total_minutes,
        contributors_json = excluded.contributors_json,
        pet_fed_tier = excluded.pet_fed_tier,
        updated_at = excluded.updated_at
    `),

    // 互赞 & 搭子小室
    countCheersReceived: db.prepare('SELECT COUNT(*) AS n FROM study_cheers WHERE to_user_id = ?'),
    lastCheerBetween: db.prepare('SELECT created FROM study_cheers WHERE from_user_id = ? AND to_user_id = ? ORDER BY created DESC LIMIT 1'),
    insertCheer: db.prepare('INSERT INTO study_cheers(from_user_id, to_user_id, room_key, created) VALUES(?, ?, ?, ?)'),
    getPrivateRoomById: db.prepare('SELECT * FROM study_private_rooms WHERE id = ? AND closed = 0'),
    getPrivateRoomByCode: db.prepare('SELECT * FROM study_private_rooms WHERE code = ? AND closed = 0'),
    countOwnerActivePrivRooms: db.prepare('SELECT COUNT(*) AS n FROM study_private_rooms WHERE owner_user_id = ? AND closed = 0'),
    insertPrivateRoom: db.prepare(`
      INSERT INTO study_private_rooms(code, preset_id, title, theme, owner_user_id, max_seats, tags_json, created, last_active, closed)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `),
    touchPrivateRoom: db.prepare('UPDATE study_private_rooms SET last_active = ? WHERE id = ?'),
    closePrivateRoom: db.prepare('UPDATE study_private_rooms SET closed = 1 WHERE id = ?'),
    addPrivateMember: db.prepare('INSERT OR IGNORE INTO study_private_members(room_id, user_id, joined) VALUES(?, ?, ?)'),
    isPrivateMember: db.prepare('SELECT 1 FROM study_private_members WHERE room_id = ? AND user_id = ?'),
    countPrivateMembers: db.prepare('SELECT COUNT(*) AS n FROM study_private_members WHERE room_id = ?'),
    listMyPrivateRooms: db.prepare(`
      SELECT r.*, (SELECT COUNT(*) FROM study_private_members m2 WHERE m2.room_id = r.id) AS member_count
      FROM study_private_rooms r
      JOIN study_private_members m ON m.room_id = r.id
      WHERE m.user_id = ? AND r.closed = 0
      ORDER BY r.last_active DESC
      LIMIT 12
    `),
    pruneOldPrivateRooms: db.prepare('UPDATE study_private_rooms SET closed = 1 WHERE closed = 0 AND last_active < ?'),
  };

  function sanitizePrivateText(raw, maxLen = 28) {
    const cleaned = String(raw || '')
      .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
    if (!cleaned) return { ok: true, value: '' };
    if (typeof checkContent === 'function') {
      const hit = checkContent(cleaned);
      if (hit && hit.blocked) {
        return { ok: false, error: '目标名称包含不允许的词语，请调整后再试' };
      }
    }
    return { ok: true, value: cleaned };
  }

  function sanitizeChecklist(rawList) {
    if (!Array.isArray(rawList)) return { ok: true, value: [] };
    const out = [];
    const seen = new Set();
    for (let i = 0; i < rawList.length && out.length < 12; i++) {
      const it = rawList[i];
      if (!it || typeof it !== 'object') continue;
      const chk = sanitizePrivateText(it.text || '', 60);
      if (!chk.ok) return { ok: false, error: chk.error };
      if (!chk.value) continue;
      let id = String(it.id || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
      if (!id || seen.has(id)) id = `s_${out.length + 1}_${Date.now().toString(36).slice(-4)}`;
      seen.add(id);
      out.push({ id, text: chk.value, done: Boolean(it.done) });
    }
    return { ok: true, value: out };
  }

  function parseChecklistJson(raw) {
    try {
      const arr = JSON.parse(String(raw || '[]'));
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x) => x && typeof x === 'object' && String(x.text || '').trim())
        .slice(0, 12)
        .map((x, idx) => ({
          id: String(x.id || `s_${idx + 1}`).slice(0, 24),
          text: String(x.text || '').trim().slice(0, 60),
          done: Boolean(x.done),
        }));
    } catch {
      return [];
    }
  }

  function sanitizeGoalPayload(raw, existing = null) {
    const kind = existing ? existing.kind : (String(raw.kind || 'task').trim() === 'habit' ? 'habit' : 'task');
    const presetMap = kind === 'habit' ? HABIT_PRESETS : TASK_PRESETS;
    const defaultPresetId = kind === 'habit' ? 'habit_review' : 'deep_focus_free';

    const titleCheck = raw.customTitle !== undefined
      ? sanitizePrivateText(raw.customTitle, 28)
      : { ok: true, value: existing ? String(existing.custom_title || '') : '' };
    if (!titleCheck.ok) return { error: titleCheck.error };
    const customTitle = titleCheck.value;

    const noteCheck = raw.note !== undefined
      ? sanitizePrivateText(raw.note, 60)
      : { ok: true, value: existing ? String(existing.note || '') : '' };
    if (!noteCheck.ok) return { error: noteCheck.error };
    const note = noteCheck.value;

    let rawPreset = existing ? existing.preset_id : String(raw.presetId || '').trim();
    if (!presetMap[rawPreset]) {
      if (customTitle) rawPreset = defaultPresetId;
      else return { error: kind === 'habit' ? '请选择循环习惯预设或填写自定义名称' : '请选择目标主题预设或填写自定义名称' };
    }
    const presetMeta = presetMap[rawPreset];

    const rawAction = kind === 'task'
      ? String(raw.actionId !== undefined ? raw.actionId : (existing ? existing.action_id : '')).trim()
      : '';
    const actionId = VALID_TASK_ACTIONS.has(rawAction) ? rawAction : '';

    const rawIcon = String(raw.iconId || (existing ? existing.icon_id : presetMeta.iconId)).trim();
    const iconId = VALID_GOAL_ICONS.has(rawIcon) ? rawIcon : presetMeta.iconId;

    const rawPalette = String(raw.paletteId || (existing ? existing.palette_id : presetMeta.paletteId)).trim();
    const paletteId = VALID_GOAL_PALETTES.has(rawPalette) ? rawPalette : presetMeta.paletteId;

    const rawPriority = String(raw.priority || (existing ? existing.priority : 'normal')).trim();
    const priority = VALID_PRIORITIES.has(rawPriority) ? rawPriority : 'normal';

    const rawHorizon = String(raw.horizon || (existing ? existing.horizon : 'today')).trim();
    const horizon = VALID_HORIZONS.has(rawHorizon) ? rawHorizon : 'today';

    const maxPomos = kind === 'habit' ? 8 : 40;
    const defPomos = existing ? Number(existing.target_pomos) : (presetMeta.targetPomos || presetMeta.defaultPomos || 4);
    const targetPomos = Math.max(1, Math.min(maxPomos, Math.round(Number(raw.targetPomos !== undefined ? raw.targetPomos : defPomos) || defPomos)));

    const rawFocus = Math.round(Number(raw.focusMin !== undefined ? raw.focusMin : (existing ? existing.focus_min : presetMeta.focusMin)) || 25);
    const focusMin = VALID_FOCUS_MIN.has(rawFocus) ? rawFocus : (presetMeta.focusMin || 25);

    const rawHabitMode = String(raw.habitMode || (existing ? existing.habit_mode : (presetMeta.defaultMode || 'pomodoro'))).trim();
    const habitMode = VALID_HABIT_MODES.has(rawHabitMode) ? rawHabitMode : 'pomodoro';

    const rawFreq = String(raw.freq || (existing ? existing.freq : 'daily')).trim();
    const freq = VALID_HABIT_FREQS.has(rawFreq) ? rawFreq : 'daily';

    const rawDue = raw.dueDate !== undefined
      ? String(raw.dueDate || '').trim()
      : (existing ? String(existing.due_date || '') : '');
    const dueDate = (kind === 'task' && /^\d{4}-\d{2}-\d{2}$/.test(rawDue)) ? rawDue : '';

    let checklist = existing ? parseChecklistJson(existing.checklist_json) : [];
    if (kind === 'task' && raw.checklist !== undefined) {
      const ckRes = sanitizeChecklist(raw.checklist);
      if (!ckRes.ok) return { error: ckRes.error };
      checklist = ckRes.value;
    }

    return {
      kind,
      presetId: rawPreset,
      actionId,
      customTitle,
      note,
      category: presetMeta.cat || (kind === 'habit' ? 'habit' : 'exam'),
      iconId,
      paletteId,
      priority,
      horizon,
      targetPomos,
      focusMin,
      habitMode,
      freq,
      dueDate,
      checklistJson: JSON.stringify(checklist),
    };
  }

  function formatTaskRow(r, todayStr = todayKeyShanghai()) {
    const dueDate = String(r.due_date || '');
    const dueDaysLeft = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? daysBetweenKeys(todayStr, dueDate) : null;
    return {
      id: Number(r.id),
      kind: 'task',
      presetId: r.preset_id,
      actionId: r.action_id || '',
      customTitle: r.custom_title || '',
      note: r.note || '',
      category: r.category || 'exam',
      iconId: r.icon_id || 'tomato_focus',
      paletteId: r.palette_id || 'buaa_blue',
      priority: r.priority || 'normal',
      horizon: r.horizon || 'today',
      dueDate,
      dueDaysLeft,
      checklist: parseChecklistJson(r.checklist_json),
      targetPomos: Number(r.target_pomos || 4),
      donePomos: Number(r.done_pomos || 0),
      focusMin: Number(r.focus_min || 25),
      status: r.status || 'active',
      createdAt: Number(r.created_at || 0),
      updatedAt: Number(r.updated_at || 0),
      completedAt: Number(r.completed_at || 0),
    };
  }

  function parseJsonStringArray(raw) {
    try {
      const a = JSON.parse(String(raw || '[]'));
      return Array.isArray(a) ? a.map((x) => String(x || '')).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function getUserWallet(uid, nowMs = Date.now()) {
    const id = Number(uid);
    if (!Number.isInteger(id) || id <= 0) {
      return { balance: 0, totalEarned: 0, unlockedItems: [], equippedItems: [] };
    }
    let row = S.getWalletRow.get(id);
    if (!row) {
      // 首次初始化时，按已有历史番茄数温柔补发星砂，老玩家立刻有收获感
      const todayStr = todayKeyShanghai(nowMs);
      const st = S.sumUserStats.get(todayStr, todayStr, id) || {};
      const initStars = Math.min(200, Number(st.total_completed || 0) * 10);
      S.upsertWalletRow.run(id, initStars, initStars, '[]', '[]', nowMs);
      row = S.getWalletRow.get(id);
    }
    const unlockedItems = parseJsonStringArray(row?.unlocked_items_json).filter((k) => Boolean(STUDY_SHOP_ITEMS[k]));
    const equippedItems = parseJsonStringArray(row?.equipped_items_json).filter((k) => unlockedItems.includes(k));
    return {
      balance: Number(row?.stars_balance || 0),
      totalEarned: Number(row?.total_earned || 0),
      unlockedItems,
      equippedItems,
    };
  }

  function awardFocusStars(uid, delta, nowMs = Date.now()) {
    const id = Number(uid);
    const add = Math.max(0, Math.round(Number(delta) || 0));
    if (!Number.isInteger(id) || id <= 0 || add <= 0) return getUserWallet(id, nowMs);
    const cur = getUserWallet(id, nowMs);
    const nextBal = cur.balance + add;
    const nextTot = cur.totalEarned + add;
    S.upsertWalletRow.run(id, nextBal, nextTot, JSON.stringify(cur.unlockedItems), JSON.stringify(cur.equippedItems), nowMs);
    return { ...cur, balance: nextBal, totalEarned: nextTot };
  }

  function getClubSparkSnapshot(clubId, nowMs = Date.now()) {
    const cid = Number(clubId);
    if (!Number.isInteger(cid) || cid <= 0) return null;
    const wk = weekKeyShanghai(nowMs);
    const row = S.getClubSpark.get(cid, wk);
    const totalPomos = Number(row?.total_pomos || 0);
    const totalMinutes = Number(row?.total_minutes || 0);
    const contributors = parseJsonStringArray(row?.contributors_json);
    const petFedTier = Number(row?.pet_fed_tier || 0);
    const nextTier = CLUB_SPARK_TIERS.find((t) => t > totalPomos) || CLUB_SPARK_TIERS[CLUB_SPARK_TIERS.length - 1];
    let petName = '';
    try {
      const pRow = db.prepare('SELECT name FROM vc_club_pets WHERE club_id = ?').get(cid);
      if (pRow?.name) petName = String(pRow.name);
    } catch {}
    return {
      clubId: cid,
      weekKey: wk,
      totalPomos,
      totalMinutes,
      contributorCount: contributors.length,
      nextTier,
      petFedTier,
      petName,
    };
  }

  function bumpClubSparkAndFeedPet(clubId, userId, pomosEarned, durationMin, nowMs = Date.now()) {
    const cid = Number(clubId);
    if (!Number.isInteger(cid) || cid <= 0) return { clubSpark: null, petFed: null };
    const wk = weekKeyShanghai(nowMs);
    const row = S.getClubSpark.get(cid, wk);
    const prevPomos = Number(row?.total_pomos || 0);
    const nextPomos = prevPomos + Math.max(1, Number(pomosEarned) || 1);
    const nextMin = Number(row?.total_minutes || 0) + Math.max(1, Number(durationMin) || 0);
    const contribSet = new Set(parseJsonStringArray(row?.contributors_json));
    if (userId > 0) contribSet.add(String(userId));
    let petFedTier = Number(row?.pet_fed_tier || 0);
    let petFed = null;
    const reachedTier = CLUB_SPARK_TIERS.filter((t) => nextPomos >= t).pop() || 0;
    if (reachedTier > petFedTier) {
      petFedTier = reachedTier;
      try {
        const pRow = db.prepare('SELECT name, hunger, mood, exp FROM vc_club_pets WHERE club_id = ?').get(cid);
        if (pRow) {
          const nextHunger = Math.min(100, Number(pRow.hunger || 80) + 16);
          const nextMood = Math.min(100, Number(pRow.mood || 80) + 14);
          const nextExp = Number(pRow.exp || 0) + 25;
          db.prepare('UPDATE vc_club_pets SET hunger = ?, mood = ?, exp = ?, updated = ? WHERE club_id = ?')
            .run(nextHunger, nextMood, nextExp, nowMs, cid);
          db.prepare('INSERT INTO vc_club_pet_logs(club_id, user_id, user_name, action, note, created) VALUES(?, ?, ?, ?, ?, ?)')
            .run(cid, 0, '共学星火', 'feed', `本周小组共学突破 ${reachedTier} 颗番茄，自动为萌宠加餐！`, nowMs);
          petFed = { tier: reachedTier, petName: String(pRow.name || '社团萌宠') };
        }
      } catch {}
    }
    S.upsertClubSpark.run(cid, wk, nextPomos, nextMin, JSON.stringify(Array.from(contribSet)), petFedTier, nowMs);
    return { clubSpark: getClubSparkSnapshot(cid, nowMs), petFed };
  }

  function buildUserGoalAnalytics(userId, nowMs = Date.now(), { syncAchievements = true } = {}) {
    const uid = Number(userId);
    const todayStr = todayKeyShanghai(nowMs);
    const weekTemplate = getCurrentWeekDaysShanghai(nowMs);
    if (!Number.isInteger(uid) || uid <= 0) {
      return {
        tasks: [],
        habits: [],
        heatmap: [],
        weeklyBars: [],
        categoryBreakdown: [],
        hourlyProfile: { slots: HOURLY_SLOTS.map((s) => ({ id: s.id, label: s.label, range: s.range, minutes: 0, pomos: 0, gradeACount: 0, gradeARate: 0 })), peakSlotId: '' },
        estimationStats: { sampleCount: 0, avgPlanned: 0, avgActual: 0, ratio: 1, accuracyPct: 0 },
        reflectStats: { totalTagged: 0, strictGoldRate: 0, items: [] },
        stalledTasks: [],
        milestones: [],
        shields: { count: 1, max: 2, protectedYesterday: false, protectedDays: [] },
        wallet: { balance: 0, totalEarned: 0, unlockedItems: [], equippedItems: [] },
        cachedReviews: { today: null, week: null },
        streak: { currentStreak: 0, bestStreak: 0, activeDays30: 0 },
        achievements: { list: [], unlockedCount: 0, totalCount: ACHIEVEMENT_RULES.length, newlyUnlocked: [] },
        todayHabitDone: 0,
        todayHabitTotal: 0,
        completedGoals: 0,
      };
    }

    const goalRows = S.listUserGoals.all(uid);
    const habitLogs = S.listHabitLogsForUser.all(uid);
    const habitLogByGoal = new Map();
    const habitCheckinByDay = new Map();
    const activeDaySet = new Set();

    for (const l of habitLogs) {
      if (Number(l.count || 0) <= 0) continue;
      const gid = Number(l.goal_id);
      if (!habitLogByGoal.has(gid)) habitLogByGoal.set(gid, new Map());
      habitLogByGoal.get(gid).set(l.day_key, { count: Number(l.count), source: l.source });
      habitCheckinByDay.set(l.day_key, (habitCheckinByDay.get(l.day_key) || 0) + 1);
      activeDaySet.add(l.day_key);
    }

    const tasks = [];
    const habits = [];
    let todayHabitDone = 0;
    for (const r of goalRows) {
      if (r.kind === 'habit') {
        if (r.status !== 'active') continue;
        const targetPerDay = Math.max(1, Number(r.target_pomos || 1));
        const logMap = habitLogByGoal.get(Number(r.id)) || new Map();
        const doneDays = new Set();
        for (const [dk, info] of logMap.entries()) {
          if (info.count >= targetPerDay) doneDays.add(dk);
        }
        const yestKeyHabit = dayKeyOffset(nowMs, -1);
        const todayInfo = logMap.get(todayStr);
        const todayCount = todayInfo ? todayInfo.count : 0;
        const todayDone = todayCount >= targetPerDay;
        const yesterdayDone = doneDays.has(yestKeyHabit);
        if (todayDone) todayHabitDone++;
        const st = computeStreakFromDaySet(doneDays, todayStr, nowMs);
        habits.push({
          id: Number(r.id),
          kind: 'habit',
          presetId: r.preset_id,
          actionId: '',
          customTitle: r.custom_title || '',
          note: r.note || '',
          category: r.category || 'habit',
          iconId: r.icon_id || 'daily_loop',
          paletteId: r.palette_id || 'jade_mint',
          targetPomos: targetPerDay,
          focusMin: Number(r.focus_min || 25),
          habitMode: r.habit_mode || 'pomodoro',
          freq: r.freq || 'daily',
          status: r.status || 'active',
          todayCount,
          todayDone,
          yesterdayKey: yestKeyHabit,
          yesterdayDone,
          streak: st.currentStreak,
          bestStreak: st.bestStreak,
          totalCheckins: doneDays.size,
          weekDays: weekTemplate.map((w) => ({
            ...w,
            done: doneDays.has(w.dayKey),
          })),
          createdAt: Number(r.created_at || 0),
          updatedAt: Number(r.updated_at || 0),
        });
      } else {
        tasks.push(formatTaskRow(r, todayStr));
      }
    }

    // 每日专注聚合（热力图 + 近 7 天柱状图 + 连胜）
    const pomoDays = S.listPomoDaysAgg.all(uid);
    const pomoByDay = new Map();
    for (const p of pomoDays) {
      pomoByDay.set(p.day_key, { minutes: Number(p.minutes || 0), pomos: Number(p.pomos || 0) });
      if (Number(p.pomos || 0) > 0) activeDaySet.add(p.day_key);
    }

    const heatmap = [];
    for (let i = 55; i >= 0; i--) {
      const dk = dayKeyOffset(nowMs, -i);
      const pm = pomoByDay.get(dk) || { minutes: 0, pomos: 0 };
      const ch = habitCheckinByDay.get(dk) || 0;
      const score = pm.minutes + ch * 15;
      let level = 0;
      if (score >= 120) level = 4;
      else if (score >= 60) level = 3;
      else if (score >= 25) level = 2;
      else if (score > 0) level = 1;
      heatmap.push({ dayKey: dk, minutes: pm.minutes, pomos: pm.pomos, checkins: ch, level });
    }

    const weeklyBars = [];
    for (let i = 6; i >= 0; i--) {
      const dk = dayKeyOffset(nowMs, -i);
      const pm = pomoByDay.get(dk) || { minutes: 0, pomos: 0 };
      const d = new Date(`${dk}T00:00:00Z`);
      const wd = WEEKDAY_LABELS[(d.getUTCDay() + 6) % 7];
      weeklyBars.push({
        dayKey: dk,
        label: i === 0 ? '今' : wd,
        minutes: pm.minutes,
        pomos: pm.pomos,
      });
    }

    const day30Cutoff = dayKeyOffset(nowMs, -29);
    // 连胜护盾自动守护逻辑：每连续满 7 天自动补充 1 张护盾（上限 2）；若昨日恰好漏打卡但前天活跃，自动耗 1 盾保连胜！
    let shieldRow = S.getShieldRow.get(uid);
    if (!shieldRow && syncAchievements) {
      S.upsertShieldRow.run(uid, 1, 1, 0, nowMs);
      shieldRow = S.getShieldRow.get(uid);
    }
    const existingUses = new Set(S.listShieldUses.all(uid).map((x) => x.day_key));
    const yestKey = dayKeyOffset(nowMs, -1);
    const dayBeforeYest = dayKeyOffset(nowMs, -2);
    let shieldCount = Number(shieldRow?.shields_count ?? 1);
    let shieldTotalEarned = Number(shieldRow?.total_earned ?? 1);
    let shieldLastMilestone = Number(shieldRow?.last_milestone ?? 0);
    if (syncAchievements && !activeDaySet.has(yestKey) && !existingUses.has(yestKey)
      && (activeDaySet.has(dayBeforeYest) || existingUses.has(dayBeforeYest))
      && shieldCount > 0) {
      S.insertShieldUse.run(uid, yestKey, nowMs);
      existingUses.add(yestKey);
      shieldCount = Math.max(0, shieldCount - 1);
      S.upsertShieldRow.run(uid, shieldCount, shieldTotalEarned, shieldLastMilestone, nowMs);
    }
    const protectedDaySet = new Set([...activeDaySet, ...existingUses]);
    let activeDays30 = 0;
    for (const dk of activeDaySet) {
      if (dk >= day30Cutoff && dk <= todayStr) activeDays30++;
    }
    const overallStreak = computeStreakFromDaySet(protectedDaySet, todayStr, nowMs);
    const milestoneStep = Math.floor(overallStreak.currentStreak / 7);
    if (syncAchievements && milestoneStep > shieldLastMilestone) {
      const bonus = Math.min(2 - shieldCount, milestoneStep - shieldLastMilestone);
      if (bonus > 0) {
        shieldCount += bonus;
        shieldTotalEarned += bonus;
      }
      shieldLastMilestone = milestoneStep;
      S.upsertShieldRow.run(uid, shieldCount, shieldTotalEarned, shieldLastMilestone, nowMs);
    }
    const shields = {
      count: shieldCount,
      max: 2,
      protectedYesterday: existingUses.has(yestKey),
      protectedDays: Array.from(existingUses).slice(0, 7),
    };

    // 24 小时专注生物钟分布 & 复盘质量统计（近 60 天）
    const day60Cutoff = dayKeyOffset(nowMs, -59);
    const recentPomos60 = S.listRecentCompletedPomos60.all(uid, day60Cutoff);
    const slotMap = new Map(HOURLY_SLOTS.map((s) => [s.id, { id: s.id, label: s.label, range: s.range, minutes: 0, pomos: 0, gradeACount: 0, gradeARate: 0 }]));
    const reflectMap = new Map();
    let totalTagged = 0;
    let strictGoldCnt = 0;
    let totalPomoCnt60 = 0;
    for (const p of recentPomos60) {
      const hr = shanghaiHourOf(p.started_at || p.ended_at || nowMs);
      const slotDef = HOURLY_SLOTS.find((s) => s.match(hr)) || HOURLY_SLOTS[3];
      const bucket = slotMap.get(slotDef.id);
      bucket.minutes += Number(p.duration_min || 0);
      bucket.pomos += Number(p.pomos_earned || 1);
      if (p.grade === 'A') bucket.gradeACount += 1;
      totalPomoCnt60 += 1;
      if (p.grade === 'A' && p.guard_mode === 'strict') strictGoldCnt += 1;
      if (p.reflect_tag) {
        reflectMap.set(p.reflect_tag, (reflectMap.get(p.reflect_tag) || 0) + 1);
        totalTagged += 1;
      }
    }
    const slotsArr = Array.from(slotMap.values()).map((s) => ({
      ...s,
      gradeARate: s.pomos > 0 ? Math.round((s.gradeACount / s.pomos) * 100) : 0,
    }));
    const peakSlot = slotsArr.reduce((best, cur) => (cur.minutes > (best?.minutes || 0) ? cur : best), null);
    const hourlyProfile = { slots: slotsArr, peakSlotId: peakSlot && peakSlot.minutes > 0 ? peakSlot.id : '' };

    const reflectItems = Array.from(reflectMap.entries())
      .map(([id, count]) => ({ id, count, pct: totalTagged > 0 ? Math.round((count / totalTagged) * 100) : 0 }))
      .sort((a, b) => b.count - a.count);
    const reflectStats = {
      totalTagged,
      strictGoldRate: totalPomoCnt60 > 0 ? Math.round((strictGoldCnt / totalPomoCnt60) * 100) : 0,
      items: reflectItems,
    };

    // 预估 vs 实际校准（反哺潇潇学姐 AI 工作量预测）
    const estRows = S.listCompletedTasksEst.all(uid);
    let estimationStats = { sampleCount: 0, avgPlanned: 0, avgActual: 0, ratio: 1, accuracyPct: 0 };
    if (estRows.length) {
      let sumP = 0;
      let sumA = 0;
      let sumErr = 0;
      for (const er of estRows) {
        const p = Math.max(1, Number(er.target_pomos || 1));
        const a = Math.max(1, Number(er.done_pomos || 1));
        sumP += p;
        sumA += a;
        sumErr += Math.min(1, Math.abs(a - p) / Math.max(p, a));
      }
      estimationStats = {
        sampleCount: estRows.length,
        avgPlanned: Number((sumP / estRows.length).toFixed(1)),
        avgActual: Number((sumA / estRows.length).toFixed(1)),
        ratio: Number((sumA / Math.max(1, sumP)).toFixed(2)),
        accuracyPct: Math.max(10, Math.min(100, Math.round((1 - sumErr / estRows.length) * 100))),
      };
    }

    // 识别可能卡壳的阶段目标（创建超过 24 小时但进度 < 25%）
    const stalledTasks = tasks
      .filter((t) => t.status === 'active' && (nowMs - t.createdAt) >= 24 * 3600 * 1000 && t.donePomos <= Math.floor(t.targetPomos * 0.25))
      .slice(0, 3);

    // 重要日子倒计时牌
    const milestones = S.listMilestones.all(uid).map((ms) => {
      const pMeta = MILESTONE_PRESETS[ms.preset_id] || MILESTONE_PRESETS.custom_event;
      return {
        id: Number(ms.id),
        presetId: ms.preset_id,
        customTitle: ms.custom_title || '',
        label: ms.custom_title || pMeta.label,
        targetDate: ms.target_date,
        daysLeft: daysBetweenKeys(todayStr, ms.target_date),
        iconId: ms.icon_id || pMeta.iconId,
        paletteId: ms.palette_id || pMeta.paletteId,
      };
    });

    // 专注星砂钱包 + 已缓存的 AI 日/周复盘
    const wallet = getUserWallet(uid, nowMs);
    const readCachedRev = (pkey) => {
      const r = S.getAiReview.get(uid, pkey);
      if (!r?.content_json) return null;
      try { return { ...JSON.parse(r.content_json), createdAt: Number(r.created_at || 0), periodKey: pkey }; } catch { return null; }
    };
    const cachedReviews = {
      today: readCachedRev(`day:${todayStr}`),
      week: readCachedRev(`week:${weekKeyShanghai(nowMs)}`),
    };

    const breakdownRaw = S.listGoalBreakdown30.all(uid, day30Cutoff);
    const categoryBreakdown = breakdownRaw.map((b) => {
      const presetId = b.goal_preset || '';
      const meta = TASK_PRESETS[presetId] || HABIT_PRESETS[presetId] || null;
      return {
        presetId,
        actionId: b.goal_action || '',
        customTitle: b.goal_title || '',
        iconId: meta?.iconId || 'tomato_focus',
        paletteId: meta?.paletteId || 'buaa_blue',
        minutes: Number(b.minutes || 0),
        pomos: Number(b.pomos || 0),
      };
    });

    // 成就徽章计算与增量解锁
    const statRow = S.sumUserStats.get(todayStr, todayStr, uid) || {};
    const completedGoals = Number(S.countCompletedTasks.get(uid)?.n || 0);
    const dailySweeps = Number(S.countDailySweeps.get(uid)?.n || 0);
    const totalHabitCheckins = Number(S.countTotalHabitLogs.get(uid)?.n || 0);
    const metrics = {
      totalCompleted: Number(statRow.total_completed || 0),
      totalMinutes: Number(statRow.total_minutes || 0),
      strictGradeA: Number(statRow.strict_grade_a || 0),
      completedGoals,
      dailySweeps,
      bestStreak: overallStreak.bestStreak,
      totalHabitCheckins,
    };

    const existingBadges = new Map(S.listUnlockedBadges.all(uid).map((r) => [r.badge_id, Number(r.unlocked_at)]));
    const newlyUnlocked = [];
    const achList = ACHIEVEMENT_RULES.map((rule) => {
      const progress = Math.max(0, Number(rule.metric(metrics) || 0));
      let unlockedAt = existingBadges.get(rule.id) || 0;
      const reached = progress >= rule.target;
      if (reached && !unlockedAt && syncAchievements) {
        unlockedAt = nowMs;
        S.insertUnlockedBadge.run(uid, rule.id, unlockedAt);
        newlyUnlocked.push(rule.id);
      }
      return {
        id: rule.id,
        unlocked: Boolean(unlockedAt || reached),
        unlockedAt,
        progress: Math.min(progress, rule.target),
        target: rule.target,
      };
    });

    return {
      tasks,
      habits,
      heatmap,
      weeklyBars,
      categoryBreakdown,
      hourlyProfile,
      estimationStats,
      reflectStats,
      stalledTasks,
      milestones,
      shields,
      wallet,
      cachedReviews,
      streak: { ...overallStreak, activeDays30 },
      achievements: {
        list: achList,
        unlockedCount: achList.filter((a) => a.unlocked).length,
        totalCount: achList.length,
        newlyUnlocked,
      },
      todayHabitDone,
      todayHabitTotal: habits.length,
      completedGoals,
    };
  }

  function getUserStudySummary(userId) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) {
      return {
        totalCompleted: 0, totalGradeA: 0, totalMinutes: 0,
        todayCompleted: 0, todayMinutes: 0, cheersReceived: 0,
        completedGoals: 0, currentStreak: 0, unlockedBadges: 0,
      };
    }
    const nowMs = Date.now();
    const dayKey = todayKeyShanghai(nowMs);
    const row = S.sumUserStats.get(dayKey, dayKey, uid) || {};
    const ch = S.countCheersReceived.get(uid) || {};
    const completedGoals = Number(S.countCompletedTasks.get(uid)?.n || 0);
    const unlockedBadges = S.listUnlockedBadges.all(uid).length;
    const activeSet = new Set();
    for (const p of S.listPomoDaysAgg.all(uid)) {
      if (Number(p.pomos || 0) > 0) activeSet.add(p.day_key);
    }
    for (const h of S.listHabitLogsForUser.all(uid)) {
      if (Number(h.count || 0) > 0) activeSet.add(h.day_key);
    }
    const st = computeStreakFromDaySet(activeSet, dayKey, nowMs);
    return {
      totalCompleted: Number(row.total_completed || 0),
      totalGradeA: Number(row.total_grade_a || 0),
      totalMinutes: Number(row.total_minutes || 0),
      todayCompleted: Number(row.today_completed || 0),
      todayMinutes: Number(row.today_minutes || 0),
      cheersReceived: Number(ch.n || 0),
      completedGoals,
      currentStreak: st.currentStreak,
      unlockedBadges,
    };
  }

  function getGoalForUser(userId, dayKey = todayKeyShanghai()) {
    const g = S.getGoal.get(userId, dayKey);
    if (g) {
      return {
        dayKey,
        targetCount: Number(g.target_count || 4),
        focusMin: Number(g.focus_min || 25),
        breakMin: Number(g.break_min || 5),
      };
    }
    const last = S.getLatestGoal.get(userId);
    return {
      dayKey,
      targetCount: Number(last?.target_count || 4),
      focusMin: Number(last?.focus_min || 25),
      breakMin: Number(last?.break_min || 5),
    };
  }

  function formatPomoRow(r) {
    return {
      id: r.id,
      dayKey: r.day_key,
      roomKey: r.room_key || '',
      primaryTag: r.primary_tag || '',
      durationMin: Number(r.duration_min || 25),
      actualSec: Number(r.actual_sec || 0),
      status: r.status || 'completed',
      grade: r.grade || 'B',
      distractCount: Number(r.distract_count || 0),
      distractSec: Number(r.distract_sec || 0),
      startedAt: Number(r.started_at || 0),
      endedAt: Number(r.ended_at || 0),
      goalId: Number(r.goal_id || 0),
      goalPreset: r.goal_preset || '',
      goalAction: r.goal_action || '',
      goalTitle: r.goal_title || '',
      timerMode: r.timer_mode || 'countdown',
      guardMode: r.guard_mode || 'standard',
      reflectTag: r.reflect_tag || '',
      pomosEarned: (r.pomos_earned !== undefined && r.pomos_earned !== null) ? Number(r.pomos_earned) : 1,
    };
  }

  function formatPrivateRoom(r, liveMap) {
    const roomKey = `study:priv:${r.id}`;
    const onlineCount = liveMap ? (liveMap.roomCounts.get(roomKey) || 0) : 0;
    return {
      id: r.id,
      roomKey,
      code: r.code,
      presetId: r.preset_id || 'cozy_desk',
      title: r.title || '静心搭子小室',
      theme: r.theme || 'general',
      ownerUserId: Number(r.owner_user_id || 0),
      maxSeats: Number(r.max_seats || 4),
      tags: parseStudyTagsJson(r.tags_json),
      memberCount: Number(r.member_count || 1),
      onlineCount,
      created: Number(r.created || 0),
      lastActive: Number(r.last_active || 0),
    };
  }

  function getLiveMap() {
    const snap = typeof getStudyLiveSnapshot === 'function' ? getStudyLiveSnapshot() : null;
    const roomCounts = new Map();
    const members = Array.isArray(snap?.members) ? snap.members : [];
    for (const m of members) {
      roomCounts.set(m.room, (roomCounts.get(m.room) || 0) + 1);
    }
    return { roomCounts, members };
  }

  function buildPublicRoomsCatalog(liveMap) {
    const groups = [];
    for (const themeId of ['general', 'kaoyan', 'exam']) {
      let maxOccupied = 1;
      for (const rk of liveMap.roomCounts.keys()) {
        const m = new RegExp(`^study:pub:${themeId}:(\\d+)$`).exec(rk);
        if (m) {
          const idx = Number(m[1]);
          if (idx > maxOccupied) maxOccupied = idx;
        }
      }
      const rooms = [];
      for (let i = 1; i <= maxOccupied; i++) {
        const rk = `study:pub:${themeId}:${i}`;
        const count = liveMap.roomCounts.get(rk) || 0;
        rooms.push({ roomKey: rk, themeId, roomIndex: i, onlineCount: count, capacity: PUBLIC_ROOM_CAP });
      }
      if (rooms.every((r) => r.onlineCount >= PUBLIC_ROOM_CAP) && rooms.length < 20) {
        const nextIdx = rooms.length + 1;
        rooms.push({
          roomKey: `study:pub:${themeId}:${nextIdx}`,
          themeId,
          roomIndex: nextIdx,
          onlineCount: 0,
          capacity: PUBLIC_ROOM_CAP,
        });
      }
      const recommended = rooms.find((r) => r.onlineCount < PUBLIC_ROOM_CAP) || rooms[rooms.length - 1];
      groups.push({
        themeId,
        name: THEME_NAMES[themeId],
        capacity: PUBLIC_ROOM_CAP,
        totalOnline: rooms.reduce((s, r) => s + r.onlineCount, 0),
        recommendedRoomKey: recommended.roomKey,
        rooms,
      });
    }
    return groups;
  }

  const streakQuickCache = new Map();
  function getUserCurrentStreakQuick(uid, nowMs = Date.now()) {
    const id = Number(uid);
    if (!Number.isInteger(id) || id <= 0) return 0;
    const hit = streakQuickCache.get(id);
    if (hit && nowMs - hit.at < 60 * 1000) return hit.val;
    try {
      const todayStr = todayKeyShanghai(nowMs);
      const daySet = new Set();
      for (const p of S.listPomoDaysAgg.all(id)) {
        if (Number(p.pomos || 0) > 0) daySet.add(p.day_key);
      }
      for (const l of S.listHabitLogsForUser.all(id)) {
        if (Number(l.count || 0) > 0) daySet.add(l.day_key);
      }
      for (const s of S.listShieldUses.all(id)) daySet.add(s.day_key);
      const val = computeStreakFromDaySet(daySet, todayStr, nowMs).currentStreak;
      if (streakQuickCache.size > 800) streakQuickCache.clear();
      streakQuickCache.set(id, { val, at: nowMs });
      return val;
    } catch {
      return 0;
    }
  }

  function buildBuddiesList(viewerId, viewerTags, liveMap, filterTag = '', currentRoomKey = '') {
    const mySet = new Set(viewerTags);
    const out = [];
    const seenUsers = new Set();
    const nowMs = Date.now();
    for (const m of liveMap.members) {
      const uid = Number(m.userId || 0);
      if (!uid || seenUsers.has(uid)) continue;
      const isSelf = uid === Number(viewerId || 0);
      const friendStatus = (!isSelf && viewerId > 0 && typeof getFriendRelation === 'function')
        ? getFriendRelation(viewerId, uid)
        : ((!isSelf && viewerId > 0 && typeof isFriendPair === 'function' && isFriendPair(viewerId, uid)) ? 'friend' : 'none');
      const isFriend = friendStatus === 'friend';
      // 个人小屋/校园悬浮专注严格仅对已互加好友可见，陌生人零泄露
      if (m.isPrivateCabin && !isSelf && !isFriend) continue;
      seenUsers.add(uid);
      const uRow = S.getUserRow.get(uid);
      const dbTags = uRow ? parseStudyTagsJson(uRow.study_tags) : [];
      const liveTags = Array.isArray(m.study?.tags) && m.study.tags.length ? normalizeStudyTags(m.study.tags) : dbTags;
      if (filterTag && !liveTags.includes(filterTag)) continue;
      const isPriv = String(m.room || '').startsWith('study:priv:');
      const isClubHall = /^club:\d+$/.test(String(m.room || ''));
      if (isClubHall && m.room !== currentRoomKey && !isSelf) continue;
      const canShowRoom = (!isPriv && !isClubHall && !m.isPrivateCabin) || m.room === currentRoomKey || isSelf;
      const sharedTags = isSelf ? liveTags : liveTags.filter((t) => mySet.has(t));
      const remark = isFriend && typeof getFriendRemark === 'function' ? String(getFriendRemark(viewerId, uid) || '') : '';
      const streakDays = getUserCurrentStreakQuick(uid, nowMs);
      out.push({
        userId: uid,
        wsId: m.wsId,
        isSelf,
        isFriend,
        friendStatus,
        remark,
        pixelId: uRow?.pixel_id || '',
        pixelCodeSeed: uRow?.pixel_id || uRow?.gid || String(uid),
        skin: uRow?.skinh || null,
        college: uRow?.college || '',
        streakDays,
        inHomeCabin: Boolean(m.isPrivateCabin),
        bubbleId: String(m.study?.bubbleId || ''),
        roomKey: canShowRoom ? (m.isPrivateCabin ? '' : m.room) : '',
        inSameRoom: Boolean(currentRoomKey && !m.isPrivateCabin && m.room === currentRoomKey),
        isPrivateRoom: isPriv,
        isGroupHall: isClubHall,
        tags: liveTags,
        sharedTags,
        study: m.study || null,
      });
    }
    out.sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      if (a.inSameRoom !== b.inSameRoom) return a.inSameRoom ? -1 : 1;
      if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
      if (a.sharedTags.length !== b.sharedTags.length) return b.sharedTags.length - a.sharedTags.length;
      const aFocus = a.study?.phase === 'focus' ? 1 : 0;
      const bFocus = b.study?.phase === 'focus' ? 1 : 0;
      if (aFocus !== bFocus) return bFocus - aFocus;
      return a.userId - b.userId;
    });
    return out;
  }

  function canJoinStudyRoom(userId, userRole, roomKey) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return false;
    const raw = String(roomKey || '');
    if (/^study:pub:(general|kaoyan|exam):([1-9]\d?)$/.test(raw)) return true;
    const pm = /^study:priv:([1-9]\d{0,8})$/.exec(raw);
    if (!pm) return false;
    const rid = Number(pm[1]);
    const room = S.getPrivateRoomById.get(rid);
    if (!room) return false;
    if (userRole === 'admin' || Number(room.owner_user_id) === uid) return true;
    return Boolean(S.isPrivateMember.get(rid, uid));
  }

  function getAiQuotaSnapshotSafe(me, req) {
    if (!feishu || typeof feishu.getPublicAiQuota !== 'function') {
      return { configured: false, enabled: false, remaining: 0, limit: 0, used: 0 };
    }
    try {
      const q = feishu.getPublicAiQuota(me, req);
      return {
        configured: Boolean(q.configured),
        enabled: Boolean(q.enabled),
        remaining: Math.max(0, Number(q.remaining || 0)),
        limit: Math.max(0, Number(q.limit || 0)),
        used: Math.max(0, Number(q.used || 0)),
      };
    } catch {
      return { configured: false, enabled: false, remaining: 0, limit: 0, used: 0 };
    }
  }

  function extractJsonObjectFromLlm(raw) {
    const str = String(raw || '').trim();
    if (!str) return null;
    try { return JSON.parse(str); } catch {}
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(str);
    if (fence) {
      try { return JSON.parse(fence[1].trim()); } catch {}
    }
    const i0 = str.indexOf('{');
    const i1 = str.lastIndexOf('}');
    if (i0 >= 0 && i1 > i0) {
      try { return JSON.parse(str.slice(i0, i1 + 1)); } catch {}
    }
    return null;
  }

  async function callXiaoxiaoGoalPlanner(promptText, me, req) {
    const pub = feishu && typeof feishu.getPublicAiCfg === 'function' ? feishu.getPublicAiCfg() : null;
    if (!pub || !pub.configured || !pub.enabled) {
      return { ok: false, status: 503, unconfigured: true, error: '当前环境尚未启用潇潇学姐公共 AI 通道' };
    }
    const snap = getAiQuotaSnapshotSafe(me, req);
    if (snap.remaining <= 0) {
      return { ok: false, status: 429, error: `今日免费 AI 规划次数已用完（${snap.used}/${snap.limit}），明天 0 点自动刷新～`, aiQuota: snap };
    }
    if (typeof moderateLlmQuery === 'function') {
      const modIn = await moderateLlmQuery(promptText, { userId: me?.id || 0, userName: me?.name || '' });
      if (modIn && modIn.blocked) {
        return { ok: false, status: 400, error: modIn.error || '输入内容未通过安全检测，请换一种表达方式' };
      }
    }

    const endpoint = typeof feishu.resolveCompletionsEndpoint === 'function'
      ? feishu.resolveCompletionsEndpoint(pub.apiBase)
      : `${pub.apiBase.replace(/\/+$/, '')}/chat/completions`;

    const sysPrompt = [
      '你是校园校园游戏 CampusSuite 里温暖靠谱的「潇潇学姐」AI 目标与番茄规划师。',
      '用户会用自然语言告诉你ta近期的学习、考试、科研、生活或作息目标。',
      '请你准确判断工作量，将用户的陈述拆解为 1~6 项可直接执行的结构化计划，严格区分：',
      '1) kind="task"（一次性或阶段性目标，如考试复习某几章、写论文、刷题、做项目），需科学估算 targetPomos（1~16 颗）与 focusMin（仅限 15/25/45/50），以及 priority（urgent/high/normal）、horizon（today/week/ongoing）。',
      '2) kind="habit"（每日或每周循环打卡的小目标，如「每天晚上早睡」「每天背单词」「每天跑步」「每天读半小时书」），需给出 habitMode（需要专注计时的用 "pomodoro"，早起/早睡/喝水/运动等用 "checkin"）、freq（daily/weekdays/weekly_5/weekly_3）、targetPomos（每日 1~4 颗，轻打卡填 1）。',
      '输出严格遵守 JSON 格式（不要输出任何额外说明），字段如下：',
      '{"reply":"潇潇学姐给同学的一句温暖具体的鼓励与节奏建议（≤65字）","suggestedDailyTarget":4,"items":[{"kind":"task|habit","customTitle":"简洁具体的目标名（≤22字）","presetId":"从下方候选选最贴切的id","actionId":"仅task可选:practice|lecture|memorize|mock_exam|mistakes|writing|coding_lab|review|sprint|breakthrough|outline|summary或空串","iconId":"可选最贴切的图标id","paletteId":"buaa_blue|tomato_red|jade_mint|amber_wood|sakura_rose|violet_star|slate_geek|sunset_glow|forest_pine|ink_scroll","targetPomos":4,"focusMin":25,"priority":"normal|high|urgent","horizon":"today|week|ongoing","habitMode":"pomodoro|checkin","freq":"daily|weekdays|weekly_5|weekly_3","reason":"简短说明为什么这样估算番茄数或习惯频率（≤26字）"}]}',
      `task presetId 候选: ${Object.keys(TASK_PRESETS).join(',')}`,
      `habit presetId 候选: ${Object.keys(HABIT_PRESETS).join(',')}`,
    ].join('\n');

    // 若有历史预估/实际校准数据，反哺给潇潇学姐 AI 让估算更贴合用户真实速度
    let estHint = '';
    if (me?.id) {
      const an = buildUserGoalAnalytics(me.id, Date.now(), { syncAchievements: false });
      if (an.estimationStats.sampleCount >= 2) {
        estHint = `\n[该同学历史速度参考：过往完成目标实际耗时约为预估的 ${an.estimationStats.ratio} 倍，请据此更贴合地调整建议番茄数]`;
      }
    }

    const doFetch = async (useJsonMode) => {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 28000);
      try {
        const bodyObj = {
          model: pub.model,
          messages: [
            { role: 'system', content: sysPrompt + estHint },
            { role: 'user', content: `我的近期目标与想法：${promptText}` },
          ],
          max_tokens: 900,
          temperature: 0.45,
          stream: false,
        };
        if (useJsonMode) bodyObj.response_format = { type: 'json_object' };
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pub.apiKey}` },
          body: JSON.stringify(bodyObj),
          signal: ctrl.signal,
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return { ok: false, status: resp.status, error: data?.error?.message || `AI 服务繁忙 (${resp.status})` };
        }
        return {
          ok: true,
          content: String(data?.choices?.[0]?.message?.content || ''),
          totalTokens: Number(data?.usage?.total_tokens || 0),
        };
      } catch (err) {
        return { ok: false, status: 502, error: err?.name === 'AbortError' ? '潇潇学姐思考超时了，请再点一次试试' : (err?.message || 'AI 请求失败') };
      } finally {
        clearTimeout(tm);
      }
    };

    let res = await doFetch(true);
    if (!res.ok && res.status === 400) res = await doFetch(false);
    if (!res.ok) return res;

    if (typeof moderateLlmResponse === 'function') {
      const modOut = await moderateLlmResponse(res.content, { userId: me?.id || 0, userName: me?.name || '' });
      if (modOut && modOut.blocked) {
        return { ok: false, status: 400, error: '生成的计划未通过安全检测，请换个说法再试试' };
      }
    }

    const parsed = extractJsonObjectFromLlm(res.content);
    if (!parsed || !Array.isArray(parsed.items) || !parsed.items.length) {
      return { ok: false, status: 502, error: '学姐这次拆解格式有点小抖动，请再点一次生成～' };
    }

    const cleanItems = [];
    for (const rawItem of parsed.items.slice(0, 6)) {
      const norm = sanitizeGoalPayload(rawItem);
      if (norm.error) continue;
      const rCheck = sanitizePrivateText(rawItem.reason || '', 36);
      cleanItems.push({
        ...norm,
        reason: rCheck.ok ? rCheck.value : '',
      });
    }
    if (!cleanItems.length) {
      return { ok: false, status: 502, error: '没能拆出有效目标，试着把具体科目或每天想做的事写详细一点哦～' };
    }

    if (me?.id && feishu && typeof feishu.bumpPublicAiUsage === 'function') {
      try { feishu.bumpPublicAiUsage(me.id, res.totalTokens || 0); } catch {}
    }

    const replyCheck = sanitizePrivateText(parsed.reply || '计划已经帮你排好啦，勾上想做的就能一键开跑！', 90);
    const suggestedDailyTarget = Math.max(1, Math.min(12, Math.round(Number(parsed.suggestedDailyTarget) || 4)));
    return {
      ok: true,
      reply: replyCheck.ok && replyCheck.value ? replyCheck.value : '计划已经帮你拆好啦，按自己的节奏一颗一颗推进吧！',
      suggestedDailyTarget,
      items: cleanItems,
      aiQuota: getAiQuotaSnapshotSafe(me, req),
    };
  }

  // 潇潇学姐 AI 专属精细复盘（今日 / 本周努力翻译官 + 高能时段画像 + 卡壳任务温和拆解建议）
  async function callXiaoxiaoAiReview(period, me, req, { force = false } = {}) {
    const nowMs = Date.now();
    const todayStr = todayKeyShanghai(nowMs);
    const pKind = period === 'today' ? 'today' : 'week';
    const periodKey = pKind === 'today' ? `day:${todayStr}` : `week:${weekKeyShanghai(nowMs)}`;

    if (!force) {
      const cached = S.getAiReview.get(me.id, periodKey);
      if (cached?.content_json) {
        try {
          return {
            ok: true,
            cached: true,
            review: { ...JSON.parse(cached.content_json), createdAt: Number(cached.created_at || 0), periodKey, period: pKind },
            aiQuota: getAiQuotaSnapshotSafe(me, req),
          };
        } catch {}
      }
    }

    const pub = feishu && typeof feishu.getPublicAiCfg === 'function' ? feishu.getPublicAiCfg() : null;
    if (!pub || !pub.configured || !pub.enabled) {
      return { ok: false, status: 503, unconfigured: true, error: '当前环境尚未启用潇潇学姐公共 AI 通道' };
    }
    const snap = getAiQuotaSnapshotSafe(me, req);
    if (snap.remaining <= 0) {
      return { ok: false, status: 429, error: `今日免费 AI 次数已用完（${snap.used}/${snap.limit}），明天 0 点自动刷新～`, aiQuota: snap };
    }

    const an = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: false });
    const stats = getUserStudySummary(me.id);
    const weekMin = an.weeklyBars.reduce((s, d) => s + Number(d.minutes || 0), 0);
    const weekPomos = an.weeklyBars.reduce((s, d) => s + Number(d.pomos || 0), 0);
    const summaryData = {
      period: pKind,
      todayMinutes: stats.todayMinutes,
      todayPomos: stats.todayCompleted,
      weekMinutes: weekMin,
      weekPomos,
      currentStreak: an.streak.currentStreak,
      bestStreak: an.streak.bestStreak,
      completedGoalsTotal: stats.completedGoals,
      peakSlot: an.hourlyProfile.slots.find((s) => s.id === an.hourlyProfile.peakSlotId) || null,
      estimationStats: an.estimationStats,
      reflectTop: an.reflectStats.items.slice(0, 3),
      strictGoldRate: an.reflectStats.strictGoldRate,
      topGoals: an.categoryBreakdown.slice(0, 4).map((g) => ({ title: g.customTitle || g.presetId, minutes: g.minutes, pomos: g.pomos })),
      habits: an.habits.slice(0, 5).map((h) => ({ title: h.customTitle || h.presetId, streak: h.streak, todayDone: h.todayDone })),
      stalledTasks: an.stalledTasks.map((t) => ({ id: t.id, title: t.customTitle || t.presetId, focusMin: t.focusMin, donePomos: t.donePomos, targetPomos: t.targetPomos })),
    };

    const endpoint = typeof feishu.resolveCompletionsEndpoint === 'function'
      ? feishu.resolveCompletionsEndpoint(pub.apiBase)
      : `${pub.apiBase.replace(/\/+$/, '')}/chat/completions`;

    const sysPrompt = [
      '你是校园校园游戏 CampusSuite 里温暖敏锐的「潇潇学姐」AI 努力复盘官。',
      '请根据同学真实的行为统计数据，用温和有画面感、绝不居高临下说教的口吻，写出让ta真正感到「我的努力被看见了」的专属复盘卡片。',
      '严格只输出 JSON 对象（不要额外文字）：',
      '{"headline":"一句话点亮本次复盘称号或亮点（≤18字，如：越夜越稳的深潜型学者）","effortStory":"结合真实目标名/时长/连胜，把冷数字翻译成有画面感的进步回响（≤80字）","peakInsight":"基于专注时段与心境/金番茄占比给出的节奏洞察（≤50字）","nudge":"若存在卡壳目标给出零压力破冰或拆小建议，否则给予温和肯定（≤55字）","nextTip":"下一阶段一条极简可执行小建议（≤40字）","action":null或{"type":"split_focus_min"|"start_icebreaker","goalId":数字,"focusMin":25,"label":"一键执行按钮短文案(≤12字)"}}',
      '注意：只有当 stalledTasks 非空时才生成 action（goalId 必须来自 stalledTasks 中真实的 id）；数据还少时也要真诚鼓励第一步，绝不编造不存在的时长。',
    ].join('\n');

    const doFetch = async (useJsonMode) => {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 28000);
      try {
        const bodyObj = {
          model: pub.model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `同学真实专注统计 JSON：\n${JSON.stringify(summaryData)}` },
          ],
          max_tokens: 600,
          temperature: 0.55,
          stream: false,
        };
        if (useJsonMode) bodyObj.response_format = { type: 'json_object' };
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pub.apiKey}` },
          body: JSON.stringify(bodyObj),
          signal: ctrl.signal,
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) return { ok: false, status: resp.status, error: data?.error?.message || `AI 服务繁忙 (${resp.status})` };
        return { ok: true, content: String(data?.choices?.[0]?.message?.content || ''), totalTokens: Number(data?.usage?.total_tokens || 0) };
      } catch (err) {
        return { ok: false, status: 502, error: err?.name === 'AbortError' ? '学姐复盘超时了，请再点一次' : (err?.message || 'AI 请求失败') };
      } finally {
        clearTimeout(tm);
      }
    };

    let res = await doFetch(true);
    if (!res.ok && res.status === 400) res = await doFetch(false);
    if (!res.ok) return res;

    if (typeof moderateLlmResponse === 'function') {
      const modOut = await moderateLlmResponse(res.content, { userId: me.id, userName: me.name || '' });
      if (modOut && modOut.blocked) return { ok: false, status: 400, error: '复盘文案未通过安全检测，请重新生成' };
    }

    const parsed = extractJsonObjectFromLlm(res.content);
    if (!parsed || !parsed.effortStory) {
      return { ok: false, status: 502, error: '复盘格式小抖动，再点一次就好～' };
    }

    const cleanField = (v, max, fb) => {
      const r = sanitizePrivateText(v, max);
      return (r.ok && r.value) ? r.value : fb;
    };

    let cleanAction = null;
    if (parsed.action && typeof parsed.action === 'object') {
      const aid = Number(parsed.action.goalId || 0);
      const validStalled = an.stalledTasks.find((t) => t.id === aid);
      const atype = parsed.action.type === 'split_focus_min' ? 'split_focus_min' : (parsed.action.type === 'start_icebreaker' ? 'start_icebreaker' : '');
      if (validStalled && atype) {
        cleanAction = {
          type: atype,
          goalId: aid,
          focusMin: atype === 'split_focus_min' ? 25 : 5,
          label: cleanField(parsed.action.label, 14, atype === 'split_focus_min' ? '改 25 分轻启动' : '5 分钟破冰'),
        };
      }
    }

    const reviewObj = {
      period: pKind,
      periodKey,
      headline: cleanField(parsed.headline, 24, '稳步向前的专注者'),
      effortStory: cleanField(parsed.effortStory, 120, '每一次坐下来专注，都在把理想一点点变成现实。'),
      peakInsight: cleanField(parsed.peakInsight, 80, ''),
      nudge: cleanField(parsed.nudge, 90, ''),
      nextTip: cleanField(parsed.nextTip, 70, ''),
      action: cleanAction,
      createdAt: nowMs,
    };

    S.upsertAiReview.run(me.id, periodKey, JSON.stringify(reviewObj), nowMs);
    if (me?.id && feishu && typeof feishu.bumpPublicAiUsage === 'function') {
      try { feishu.bumpPublicAiUsage(me.id, res.totalTokens || 0); } catch {}
    }

    return {
      ok: true,
      cached: false,
      review: reviewObj,
      aiQuota: getAiQuotaSnapshotSafe(me, req),
    };
  }

  async function handle(req, res, pathname, me, urlObj) {
    if (!pathname.startsWith('/api/study')) return false;
    const m = req.method;

    try { S.pruneOldPrivateRooms.run(Date.now() - 72 * 3600 * 1000); } catch {}

    // GET /api/study/overview?room=...&tag=...
    if (pathname === '/api/study/overview' && m === 'GET') {
      const liveMap = getLiveMap();
      const nowMs = Date.now();
      const dayKey = todayKeyShanghai(nowMs);
      const currentRoom = String(urlObj.searchParams.get('room') || '').trim();
      const filterTag = String(urlObj.searchParams.get('tag') || '').trim().toLowerCase();
      let myTags = [];
      let goal = { dayKey, targetCount: 4, focusMin: 25, breakMin: 5 };
      let todayLog = [];
      let stats = getUserStudySummary(0);
      let myPrivateRooms = [];
      let analytics = buildUserGoalAnalytics(0, nowMs, { syncAchievements: false });
      if (me && me.id > 0) {
        const uRow = S.getUserRow.get(me.id);
        myTags = uRow ? parseStudyTagsJson(uRow.study_tags) : [];
        goal = getGoalForUser(me.id, dayKey);
        todayLog = S.listTodayPomos.all(me.id, dayKey).map(formatPomoRow);
        analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
        stats = getUserStudySummary(me.id);
        myPrivateRooms = S.listMyPrivateRooms.all(me.id).map((r) => formatPrivateRoom(r, liveMap));
      }
      const publicThemes = buildPublicRoomsCatalog(liveMap);
      const buddies = buildBuddiesList(me?.id || 0, myTags, liveMap, VALID_STUDY_TAGS.has(filterTag) ? filterTag : '', currentRoom);
      const aiQuota = getAiQuotaSnapshotSafe(me, req);
      const clubMatch = /^club:(\d{1,9})$/.exec(currentRoom);
      const clubSpark = clubMatch ? getClubSparkSnapshot(Number(clubMatch[1]), nowMs) : null;
      return json(res, 200, {
        ok: true,
        dayKey,
        myTags,
        goal,
        stats,
        todayLog,
        tasks: analytics.tasks,
        habits: analytics.habits,
        heatmap: analytics.heatmap,
        weeklyBars: analytics.weeklyBars,
        categoryBreakdown: analytics.categoryBreakdown,
        hourlyProfile: analytics.hourlyProfile,
        estimationStats: analytics.estimationStats,
        reflectStats: analytics.reflectStats,
        milestones: analytics.milestones,
        shields: analytics.shields,
        wallet: analytics.wallet,
        cachedReviews: analytics.cachedReviews,
        clubSpark,
        streak: analytics.streak,
        achievements: analytics.achievements,
        aiQuota,
        publicThemes,
        myPrivateRooms,
        buddies,
        totalStudyingOnline: buddies.length,
      }), true;
    }

    // POST /api/study/ai-review —— 潇潇学姐 AI 专属努力复盘卡片（每日/每周，自动缓存零重复消耗）
    if (pathname === '/api/study/ai-review' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后生成潇潇学姐专属复盘'), true;
      const b = await readBody(req, 4 * 1024);
      const period = String(b.period || 'week').trim() === 'today' ? 'today' : 'week';
      const force = Boolean(b.force);
      const r = await callXiaoxiaoAiReview(period, me, req, { force });
      if (!r.ok) {
        return json(res, r.status || 400, { ok: false, error: r.error, unconfigured: Boolean(r.unconfigured), aiQuota: r.aiQuota || getAiQuotaSnapshotSafe(me, req) }), true;
      }
      return json(res, 200, r), true;
    }

    // POST /api/study/milestones —— 新增重要日子倒计时牌（最多 3 个）
    if (pathname === '/api/study/milestones' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后添加重要日子倒计时'), true;
      const b = await readBody(req, 4 * 1024);
      const curList = S.listMilestones.all(me.id);
      if (curList.length >= 3) return fail(res, 400, '最多同时置顶 3 枚重要日子倒计时牌，可先删掉旧的再添'), true;
      const presetId = MILESTONE_PRESETS[b.presetId] ? String(b.presetId) : 'custom_event';
      const pMeta = MILESTONE_PRESETS[presetId];
      const titleCheck = sanitizePrivateText(b.customTitle || '', 20);
      if (!titleCheck.ok) return fail(res, 400, titleCheck.error), true;
      const targetDate = String(b.targetDate || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return fail(res, 400, '请选择有效的目标日期（YYYY-MM-DD）'), true;
      const iconId = VALID_GOAL_ICONS.has(String(b.iconId || '')) ? String(b.iconId) : pMeta.iconId;
      const paletteId = VALID_GOAL_PALETTES.has(String(b.paletteId || '')) ? String(b.paletteId) : pMeta.paletteId;
      const nowMs = Date.now();
      S.insertMilestone.run(me.id, presetId, titleCheck.value, targetDate, iconId, paletteId, nowMs);
      const an = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: false });
      return json(res, 200, { ok: true, milestones: an.milestones }), true;
    }

    // DELETE /api/study/milestones/:id
    const msDelM = /^\/api\/study\/milestones\/(\d{1,9})$/.exec(pathname);
    if (msDelM && m === 'DELETE') {
      if (!me) return fail(res, 401, '请先登录'), true;
      S.deleteMilestone.run(Number(msDelM[1]), me.id);
      const an = buildUserGoalAnalytics(me.id, Date.now(), { syncAchievements: false });
      return json(res, 200, { ok: true, milestones: an.milestones }), true;
    }

    // POST /api/study/shop/redeem —— 用专注星砂兑换 3D 小屋限定书桌纪念摆件
    if (pathname === '/api/study/shop/redeem' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后兑换纪念摆件'), true;
      const b = await readBody(req, 4 * 1024);
      const itemId = String(b.itemId || '').trim();
      const item = STUDY_SHOP_ITEMS[itemId];
      if (!item) return fail(res, 400, '找不到对应的纪念摆件'), true;
      const nowMs = Date.now();
      const wallet = getUserWallet(me.id, nowMs);
      if (wallet.unlockedItems.includes(itemId)) {
        return json(res, 200, { ok: true, alreadyUnlocked: true, wallet }), true;
      }
      if (wallet.balance < item.cost) {
        return fail(res, 400, `专注星砂还差 ${item.cost - wallet.balance} 颗，再完成几颗番茄就够啦！`), true;
      }
      const nextBal = wallet.balance - item.cost;
      const nextUnlocked = [...wallet.unlockedItems, itemId];
      const nextEquipped = wallet.equippedItems.includes(itemId) ? wallet.equippedItems : [...wallet.equippedItems, itemId];
      S.upsertWalletRow.run(me.id, nextBal, wallet.totalEarned, JSON.stringify(nextUnlocked), JSON.stringify(nextEquipped), nowMs);
      return json(res, 200, {
        ok: true,
        itemId,
        wallet: { balance: nextBal, totalEarned: wallet.totalEarned, unlockedItems: nextUnlocked, equippedItems: nextEquipped },
      }), true;
    }

    // POST /api/study/shop/toggle-equip —— 切换已解锁 3D 小屋书桌纪念摆件的展示开关
    if (pathname === '/api/study/shop/toggle-equip' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 4 * 1024);
      const itemId = String(b.itemId || '').trim();
      const nowMs = Date.now();
      const wallet = getUserWallet(me.id, nowMs);
      if (!wallet.unlockedItems.includes(itemId)) return fail(res, 400, '尚未解锁该摆件'), true;
      const nextEquipped = wallet.equippedItems.includes(itemId)
        ? wallet.equippedItems.filter((x) => x !== itemId)
        : [...wallet.equippedItems, itemId];
      S.upsertWalletRow.run(me.id, wallet.balance, wallet.totalEarned, JSON.stringify(wallet.unlockedItems), JSON.stringify(nextEquipped), nowMs);
      return json(res, 200, {
        ok: true,
        wallet: { ...wallet, equippedItems: nextEquipped },
      }), true;
    }

    // GET /api/study/ai-quota —— 查询潇潇学姐目标规划免费次数
    if (pathname === '/api/study/ai-quota' && m === 'GET') {
      return json(res, 200, { ok: true, aiQuota: getAiQuotaSnapshotSafe(me, req) }), true;
    }

    // POST /api/study/ai-plan —— 潇潇学姐 AI 自动拆解目标、评估工作量并生成番茄计划/循环习惯
    if (pathname === '/api/study/ai-plan' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后让潇潇学姐帮你规划目标'), true;
      const b = await readBody(req, 8 * 1024);
      const promptCheck = sanitizePrivateText(b.prompt || '', 360);
      if (!promptCheck.ok) return fail(res, 400, promptCheck.error), true;
      if (!promptCheck.value || promptCheck.value.length < 4) {
        return fail(res, 400, '多写几个字告诉学姐你的目标吧（例如：下周考高数，每晚想早睡）'), true;
      }
      const r = await callXiaoxiaoGoalPlanner(promptCheck.value, me, req);
      if (!r.ok) {
        return json(res, r.status || 400, { ok: false, error: r.error, unconfigured: Boolean(r.unconfigured), aiQuota: r.aiQuota || getAiQuotaSnapshotSafe(me, req) }), true;
      }
      return json(res, 200, r), true;
    }

    // POST /api/study/tags
    if (pathname === '/api/study/tags' && (m === 'POST' || m === 'PUT')) {
      if (!me) return fail(res, 401, '请先登录后设置自习身份标签'), true;
      const b = await readBody(req, 4 * 1024);
      const tags = normalizeStudyTags(b.tags);
      S.setUserTags.run(JSON.stringify(tags), me.id);
      if (typeof onStudyTagsUpdated === 'function') onStudyTagsUpdated(me.id, tags);
      return json(res, 200, { ok: true, studyTags: tags }), true;
    }

    // POST /api/study/goal —— 今日番茄目标颗数与默认时长
    if (pathname === '/api/study/goal' && (m === 'POST' || m === 'PUT')) {
      if (!me) return fail(res, 401, '请先登录后保存自习目标'), true;
      const b = await readBody(req, 4 * 1024);
      const targetCount = Math.max(1, Math.min(16, Math.round(Number(b.targetCount) || 4)));
      const focusMinRaw = Math.round(Number(b.focusMin) || 25);
      const breakMinRaw = Math.round(Number(b.breakMin) || 5);
      const focusMin = VALID_FOCUS_MIN.has(focusMinRaw) ? focusMinRaw : 25;
      const breakMin = VALID_BREAK_MIN.has(breakMinRaw) ? breakMinRaw : 5;
      const dayKey = todayKeyShanghai();
      S.upsertGoal.run(me.id, dayKey, targetCount, focusMin, breakMin, Date.now());
      return json(res, 200, { ok: true, goal: { dayKey, targetCount, focusMin, breakMin } }), true;
    }

    // POST /api/study/goals —— 新建纯预设个人阶段目标或日常循环习惯
    if (pathname === '/api/study/goals' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后创建个人目标'), true;
      const b = await readBody(req, 4 * 1024);
      const parsed = sanitizeGoalPayload(b);
      if (parsed.error) return fail(res, 400, parsed.error), true;
      const activeCnt = Number(S.countActiveGoalsByKind.get(me.id, parsed.kind)?.n || 0);
      const cap = parsed.kind === 'habit' ? 16 : 30;
      if (activeCnt >= cap) {
        return fail(res, 400, parsed.kind === 'habit' ? `进行中的循环习惯最多保留 ${cap} 项` : `进行中的阶段目标最多保留 ${cap} 项，可先完成或清理旧目标`), true;
      }
      const nowMs = Date.now();
      const ins = S.insertStudyGoal.run(
        me.id, parsed.kind, parsed.presetId, parsed.actionId, parsed.customTitle, parsed.note, parsed.category,
        parsed.iconId, parsed.paletteId, parsed.priority, parsed.horizon,
        parsed.targetPomos, parsed.focusMin, parsed.habitMode, parsed.freq,
        parsed.dueDate, parsed.checklistJson,
        nowMs, nowMs
      );
      const newId = Number(ins.lastInsertRowid);
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      const created = (parsed.kind === 'habit' ? analytics.habits : analytics.tasks).find((x) => x.id === newId) || null;
      return json(res, 200, {
        ok: true,
        goalItem: created,
        tasks: analytics.tasks,
        habits: analytics.habits,
        achievements: analytics.achievements,
        streak: analytics.streak,
      }), true;
    }

    // POST /api/study/goals/batch —— 批量导入（潇潇学姐 AI 规划结果一键加入清单）
    if (pathname === '/api/study/goals/batch' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后导入规划清单'), true;
      const b = await readBody(req, 16 * 1024);
      const rawItems = Array.isArray(b.items) ? b.items.slice(0, 8) : [];
      if (!rawItems.length) return fail(res, 400, '请至少勾选 1 项要加入清单的目标'), true;
      const nowMs = Date.now();
      let addedCount = 0;
      let firstTaskId = 0;
      for (const spec of rawItems) {
        const parsed = sanitizeGoalPayload(spec);
        if (parsed.error) continue;
        const dup = S.findActiveDuplicateGoal.get(me.id, parsed.kind, parsed.presetId, parsed.actionId, parsed.customTitle);
        if (dup) continue;
        const activeCnt = Number(S.countActiveGoalsByKind.get(me.id, parsed.kind)?.n || 0);
        if (activeCnt >= (parsed.kind === 'habit' ? 16 : 30)) continue;
        const ins = S.insertStudyGoal.run(
          me.id, parsed.kind, parsed.presetId, parsed.actionId, parsed.customTitle, parsed.note, parsed.category,
          parsed.iconId, parsed.paletteId, parsed.priority, parsed.horizon,
          parsed.targetPomos, parsed.focusMin, parsed.habitMode, parsed.freq,
          parsed.dueDate, parsed.checklistJson,
          nowMs, nowMs
        );
        if (parsed.kind === 'task' && !firstTaskId) firstTaskId = Number(ins.lastInsertRowid);
        addedCount++;
      }
      if (Number(b.suggestedDailyTarget) >= 1 && Number(b.suggestedDailyTarget) <= 16 && b.applyDailyTarget) {
        const dayKey = todayKeyShanghai(nowMs);
        const curG = getGoalForUser(me.id, dayKey);
        S.upsertGoal.run(me.id, dayKey, Math.round(Number(b.suggestedDailyTarget)), curG.focusMin, curG.breakMin, nowMs);
      }
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      const goal = getGoalForUser(me.id, todayKeyShanghai(nowMs));
      return json(res, 200, {
        ok: true,
        addedCount,
        firstTaskId,
        goal,
        tasks: analytics.tasks,
        habits: analytics.habits,
        achievements: analytics.achievements,
        streak: analytics.streak,
      }), true;
    }

    // POST /api/study/goals/starter-pack —— 一键导入目标预设包（自动去重）
    if (pathname === '/api/study/goals/starter-pack' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后导入目标包'), true;
      const b = await readBody(req, 4 * 1024);
      const packId = String(b.packId || '').trim();
      const items = STARTER_PACKS[packId];
      if (!items) return fail(res, 400, '目标预设包无效'), true;
      const nowMs = Date.now();
      let addedCount = 0;
      for (const spec of items) {
        const parsed = sanitizeGoalPayload(spec);
        if (parsed.error) continue;
        const dup = S.findActiveDuplicateGoal.get(me.id, parsed.kind, parsed.presetId, parsed.actionId, parsed.customTitle);
        if (dup) continue;
        const activeCnt = Number(S.countActiveGoalsByKind.get(me.id, parsed.kind)?.n || 0);
        if (activeCnt >= (parsed.kind === 'habit' ? 16 : 30)) continue;
        S.insertStudyGoal.run(
          me.id, parsed.kind, parsed.presetId, parsed.actionId, parsed.customTitle, parsed.note, parsed.category,
          parsed.iconId, parsed.paletteId, parsed.priority, parsed.horizon,
          parsed.targetPomos, parsed.focusMin, parsed.habitMode, parsed.freq,
          parsed.dueDate, parsed.checklistJson,
          nowMs, nowMs
        );
        addedCount++;
      }
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      return json(res, 200, {
        ok: true,
        addedCount,
        tasks: analytics.tasks,
        habits: analytics.habits,
        achievements: analytics.achievements,
        streak: analytics.streak,
      }), true;
    }

    // PUT /api/study/goals/:id —— 编辑已有目标/习惯参数
    const goalIdM = /^\/api\/study\/goals\/(\d{1,9})$/.exec(pathname);
    if (goalIdM && (m === 'PUT' || m === 'PATCH')) {
      if (!me) return fail(res, 401, '请先登录'), true;
      const gid = Number(goalIdM[1]);
      const row = S.getGoalById.get(gid, me.id);
      if (!row) return fail(res, 404, '找不到该目标'), true;
      const b = await readBody(req, 8 * 1024);
      const parsed = sanitizeGoalPayload(b, row);
      if (parsed.error) return fail(res, 400, parsed.error), true;
      const nowMs = Date.now();
      S.updateStudyGoal.run(
        parsed.actionId, parsed.customTitle, parsed.note, parsed.iconId, parsed.paletteId, parsed.priority, parsed.horizon,
        parsed.targetPomos, parsed.focusMin, parsed.habitMode, parsed.freq, parsed.dueDate, parsed.checklistJson, nowMs,
        gid, me.id
      );
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      return json(res, 200, {
        ok: true,
        tasks: analytics.tasks,
        habits: analytics.habits,
      }), true;
    }

    // DELETE /api/study/goals/:id —— 归档删除目标/习惯
    if (goalIdM && m === 'DELETE') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const gid = Number(goalIdM[1]);
      const row = S.getGoalById.get(gid, me.id);
      if (!row) return fail(res, 404, '找不到该目标'), true;
      const nowMs = Date.now();
      S.archiveGoal.run(nowMs, gid, me.id);
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      return json(res, 200, {
        ok: true,
        tasks: analytics.tasks,
        habits: analytics.habits,
        streak: analytics.streak,
      }), true;
    }

    // POST /api/study/goals/:id/toggle —— 勾选完成/恢复阶段目标，或一键打卡/取消今日/昨日循环习惯（支持早睡次日补打）
    const toggleM = /^\/api\/study\/goals\/(\d{1,9})\/toggle$/.exec(pathname);
    if (toggleM && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const gid = Number(toggleM[1]);
      const row = S.getGoalById.get(gid, me.id);
      if (!row) return fail(res, 404, '找不到该目标'), true;
      const b = await readBody(req, 2 * 1024);
      const nowMs = Date.now();
      const todayKey = todayKeyShanghai(nowMs);
      const yestKey = dayKeyOffset(nowMs, -1);
      let targetDayKey = todayKey;
      if (row.kind === 'habit' && b && b.dayKey) {
        const reqDk = String(b.dayKey).trim();
        if (reqDk !== todayKey && reqDk !== yestKey) {
          return fail(res, 400, '仅支持打卡今天或补打昨天的习惯哦～'), true;
        }
        targetDayKey = reqDk;
      }
      let celebration = null;

      let starsEarned = 0;
      if (row.kind === 'habit') {
        const targetPerDay = Math.max(1, Number(row.target_pomos || 1));
        const cur = S.getHabitLogToday.get(gid, targetDayKey);
        if (cur && Number(cur.count || 0) >= targetPerDay) {
          S.deleteHabitLog.run(gid, targetDayKey, me.id);
        } else {
          S.upsertHabitLog.run(me.id, gid, targetDayKey, targetPerDay, targetDayKey === yestKey ? 'backfill' : 'checkin', nowMs);
          starsEarned = 8;
          awardFocusStars(me.id, starsEarned, nowMs);
          celebration = {
            type: 'habit_done',
            goalId: gid,
            presetId: row.preset_id,
            customTitle: row.custom_title || '',
            iconId: row.icon_id,
            paletteId: row.palette_id,
            starsEarned,
            isBackfill: targetDayKey === yestKey,
          };
        }
      } else {
        const nextStatus = row.status === 'completed' ? 'active' : 'completed';
        S.setGoalStatus.run(nextStatus, nextStatus === 'completed' ? nowMs : 0, nowMs, gid, me.id);
        if (nextStatus === 'completed') {
          starsEarned = row.completed_at > 0 ? 0 : 25; // 防反复勾选刷星砂
          if (starsEarned > 0) awardFocusStars(me.id, starsEarned, nowMs);
          celebration = { type: 'goal_completed', goalId: gid, presetId: row.preset_id, actionId: row.action_id || '', customTitle: row.custom_title || '', iconId: row.icon_id, paletteId: row.palette_id, starsEarned };
        }
      }

      streakQuickCache.delete(Number(me.id));
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      const stats = getUserStudySummary(me.id);
      if (celebration && celebration.type === 'habit_done') {
        const updatedHabit = analytics.habits.find((h) => h.id === gid);
        if (updatedHabit) celebration.streak = updatedHabit.streak;
      }
      return json(res, 200, {
        ok: true,
        toggledDayKey: targetDayKey,
        starsEarned,
        celebration,
        newlyUnlocked: analytics.achievements.newlyUnlocked,
        tasks: analytics.tasks,
        habits: analytics.habits,
        heatmap: analytics.heatmap,
        weeklyBars: analytics.weeklyBars,
        hourlyProfile: analytics.hourlyProfile,
        estimationStats: analytics.estimationStats,
        reflectStats: analytics.reflectStats,
        shields: analytics.shields,
        wallet: analytics.wallet,
        streak: analytics.streak,
        achievements: analytics.achievements,
        stats,
      }), true;
    }

    // POST /api/study/goals/:id/manual-pomo —— 线下自习/纸质刷题手动 +1 颗番茄补录（每日上限 8 颗）
    const manualPomoM = /^\/api\/study\/goals\/(\d{1,9})\/manual-pomo$/.exec(pathname);
    if (manualPomoM && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const gid = Number(manualPomoM[1]);
      const row = S.getGoalById.get(gid, me.id);
      if (!row) return fail(res, 404, '找不到该目标'), true;
      const b = await readBody(req, 2 * 1024);
      const now = Date.now();
      const dayKey = todayKeyShanghai(now);
      const offlineToday = Number(S.countOfflinePomosToday.get(me.id, dayKey)?.n || 0);
      if (offlineToday >= 8) {
        return fail(res, 429, '今日线下补录已达 8 颗上限，剩下的用在线番茄钟打卡吧～'), true;
      }
      const durMin = Math.max(15, Math.min(50, Number(row.focus_min || 25)));
      const boundMeta = TASK_PRESETS[row.preset_id] || HABIT_PRESETS[row.preset_id] || null;
      const uRow = S.getUserRow.get(me.id);
      const myTags = uRow ? parseStudyTagsJson(uRow.study_tags) : [];
      const primaryTag = (boundMeta?.tag && VALID_STUDY_TAGS.has(boundMeta.tag)) ? boundMeta.tag : (myTags[0] || '');
      const roomKey = String(b?.roomKey || 'offline').slice(0, 48);

      const ins = S.insertPomo.run(
        me.id, dayKey, roomKey, primaryTag, durMin, durMin * 60,
        'completed', 'B', 0, 0, Math.max(0, now - durMin * 60 * 1000), now,
        row.id, row.preset_id, row.action_id || '', row.custom_title || '', 'offline', 'offline', '', 1
      );
      const starsEarned = 6;
      awardFocusStars(me.id, starsEarned, now);

      let clubSpark = null;
      let clubPetFed = null;
      const clubM = /^club:(\d{1,9})$/.exec(roomKey);
      if (clubM) {
        const spRes = bumpClubSparkAndFeedPet(Number(clubM[1]), me.id, 1, durMin, now);
        clubSpark = spRes.clubSpark;
        clubPetFed = spRes.petFed;
      }

      let celebration = null;
      if (row.kind === 'habit') {
        const curLog = S.getHabitLogToday.get(row.id, dayKey);
        const prevCnt = curLog ? Number(curLog.count || 0) : 0;
        const nextCnt = prevCnt + 1;
        const targetPerDay = Math.max(1, Number(row.target_pomos || 1));
        S.upsertHabitLog.run(me.id, row.id, dayKey, nextCnt, 'offline', now);
        if (prevCnt < targetPerDay && nextCnt >= targetPerDay) {
          celebration = { type: 'habit_done', goalId: row.id, presetId: row.preset_id, customTitle: row.custom_title || '', iconId: row.icon_id, paletteId: row.palette_id, starsEarned };
        }
      } else {
        const prevDone = Number(row.done_pomos || 0);
        const nextDone = prevDone + 1;
        const tgt = Math.max(1, Number(row.target_pomos || 4));
        S.bumpTaskDonePomos.run(1, now, row.id, me.id);
        if (row.status === 'active' && prevDone < tgt && nextDone >= tgt) {
          celebration = { type: 'goal_target_reached', goalId: row.id, presetId: row.preset_id, actionId: row.action_id || '', customTitle: row.custom_title || '', iconId: row.icon_id, paletteId: row.palette_id, starsEarned };
        }
      }

      streakQuickCache.delete(Number(me.id));
      streakQuickCache.delete(Number(me.id));
      const todayLog = S.listTodayPomos.all(me.id, dayKey).map(formatPomoRow);
      const analytics = buildUserGoalAnalytics(me.id, now, { syncAchievements: true });
      const stats = getUserStudySummary(me.id);
      return json(res, 200, {
        ok: true,
        recordId: Number(ins.lastInsertRowid),
        starsEarned,
        clubSpark,
        clubPetFed,
        celebration,
        newlyUnlocked: analytics.achievements.newlyUnlocked,
        todayLog,
        tasks: analytics.tasks,
        habits: analytics.habits,
        heatmap: analytics.heatmap,
        weeklyBars: analytics.weeklyBars,
        categoryBreakdown: analytics.categoryBreakdown,
        hourlyProfile: analytics.hourlyProfile,
        estimationStats: analytics.estimationStats,
        reflectStats: analytics.reflectStats,
        shields: analytics.shields,
        wallet: getUserWallet(me.id, now),
        streak: analytics.streak,
        achievements: analytics.achievements,
        stats,
      }), true;
    }

    // POST /api/study/pomodoro/complete —— 结算一颗番茄（支持绑定目标、顺手/严格双模式、倒计时/正向计时）
    if (pathname === '/api/study/pomodoro/complete' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后记录番茄打卡'), true;
      const b = await readBody(req, 6 * 1024);
      const now = Date.now();
      const dayKey = todayKeyShanghai(now);
      const rawTMode = String(b.timerMode || 'countdown').trim();
      const timerMode = rawTMode === 'countup' ? 'countup' : (rawTMode === 'icebreaker' ? 'icebreaker' : 'countdown');
      const guardMode = String(b.guardMode || 'standard').trim() === 'strict' ? 'strict' : 'standard';
      const distractCount = Math.max(0, Math.min(99, Math.round(Number(b.distractCount) || 0)));
      const distractSec = Math.max(0, Math.min(36000, Math.round(Number(b.distractSec) || 0)));
      const actualSec = Math.max(0, Math.min(180 * 60, Math.round(Number(b.actualSec) || 0)));

      let durationMin;
      if (timerMode === 'icebreaker') {
        durationMin = 5;
      } else if (timerMode === 'countup') {
        durationMin = Math.max(1, Math.min(180, Math.round((actualSec || 600) / 60)));
      } else {
        const durRaw = Math.round(Number(b.durationMin) || 25);
        durationMin = VALID_FOCUS_MIN.has(durRaw) ? durRaw : 25;
      }

      const rawStatus = String(b.status || 'completed').trim().toLowerCase();
      const roomKey = String(b.roomKey || '').slice(0, 48);
      const uRow = S.getUserRow.get(me.id);
      const myTags = uRow ? parseStudyTagsJson(uRow.study_tags) : [];

      // 校验绑定的个人目标 / 习惯
      const reqGoalId = Math.max(0, Math.round(Number(b.goalId) || 0));
      const boundGoal = reqGoalId > 0 ? S.getGoalById.get(reqGoalId, me.id) : null;
      const goalId = boundGoal ? Number(boundGoal.id) : 0;
      const goalPreset = boundGoal ? boundGoal.preset_id : '';
      const goalAction = boundGoal ? (boundGoal.action_id || '') : '';
      const goalTitle = boundGoal ? (boundGoal.custom_title || '') : '';
      const boundMeta = boundGoal ? (TASK_PRESETS[boundGoal.preset_id] || HABIT_PRESETS[boundGoal.preset_id]) : null;

      const reqTag = String(b.primaryTag || '').trim().toLowerCase();
      const primaryTag = VALID_STUDY_TAGS.has(reqTag)
        ? reqTag
        : (boundMeta?.tag && VALID_STUDY_TAGS.has(boundMeta.tag) ? boundMeta.tag : (myTags[0] || ''));

      const rawReflect = String(b.reflectTag || '').trim();
      const reflectTag = VALID_REFLECT_TAGS.has(rawReflect) ? rawReflect : '';

      // 服务端权威校验：严格模式执行原切屏中断铁律；顺手模式不因切屏破坏番茄
      let status = rawStatus === 'interrupted' ? 'interrupted' : 'completed';
      if (guardMode === 'strict' && (distractCount >= AWAY_BREAK_COUNT || distractSec >= AWAY_BREAK_TOTAL_SEC)) {
        status = 'interrupted';
      }

      let grade = String(b.grade || '').trim().toUpperCase();
      if (status !== 'completed') {
        grade = 'X';
      } else {
        if (!['A', 'B', 'C'].includes(grade)) {
          grade = (guardMode === 'strict' && distractCount === 0) ? 'A' : 'B';
        }
        if (guardMode === 'strict' && distractCount > 0 && grade === 'A') grade = 'B';
      }

      const pomosEarned = status !== 'completed'
        ? 0
        : (timerMode === 'icebreaker'
          ? 0
          : (timerMode === 'countup'
            ? Math.max(1, Math.min(4, Math.floor(durationMin / 25) || 1))
            : 1));

      const startedAt = Number.isFinite(Number(b.startedAt)) && Number(b.startedAt) > 0
        ? Math.min(now, Math.round(Number(b.startedAt)))
        : Math.max(0, now - actualSec * 1000);

      // 结算前先记录今日是否已达每日番茄目标，用于识别「首次达成今日满贯」
      const dailyGoalCfg = getGoalForUser(me.id, dayKey);
      const beforeTodayCompleted = Number((S.sumUserStats.get(dayKey, dayKey, me.id) || {}).today_completed || 0);

      const ins = S.insertPomo.run(
        me.id, dayKey, roomKey, primaryTag, durationMin, actualSec,
        status, grade, distractCount, distractSec, startedAt, now,
        goalId, goalPreset, goalAction, goalTitle, timerMode, guardMode, reflectTag, pomosEarned
      );

      // 发放专注星砂 + 累加小组本周共学星火（绝不泄露私人标题）
      let starsEarned = 0;
      let clubSpark = null;
      let clubPetFed = null;
      if (status === 'completed') {
        if (timerMode === 'icebreaker') {
          starsEarned = 4;
        } else {
          starsEarned = (guardMode === 'strict' && grade === 'A' ? 15 : 10) * Math.max(1, pomosEarned);
        }
        if (starsEarned > 0) awardFocusStars(me.id, starsEarned, now);
        const clubM = /^club:(\d{1,9})$/.exec(roomKey);
        if (clubM && pomosEarned > 0) {
          const spRes = bumpClubSparkAndFeedPet(Number(clubM[1]), me.id, pomosEarned, durationMin, now);
          clubSpark = spRes.clubSpark;
          clubPetFed = spRes.petFed;
        }
      }

      // 自动推进所绑定目标 / 习惯进度！（破冰 5 分钟仅计时长与星砂，不虚增整颗番茄）
      let goalProgress = null;
      let celebration = null;
      if (status === 'completed' && boundGoal && pomosEarned > 0) {
        if (boundGoal.kind === 'habit') {
          const curLog = S.getHabitLogToday.get(boundGoal.id, dayKey);
          const prevCnt = curLog ? Number(curLog.count || 0) : 0;
          const nextCnt = prevCnt + pomosEarned;
          const targetPerDay = Math.max(1, Number(boundGoal.target_pomos || 1));
          S.upsertHabitLog.run(me.id, boundGoal.id, dayKey, nextCnt, 'pomodoro', now);
          const justHitToday = prevCnt < targetPerDay && nextCnt >= targetPerDay;
          goalProgress = {
            id: Number(boundGoal.id),
            kind: 'habit',
            presetId: boundGoal.preset_id,
            actionId: '',
            customTitle: boundGoal.custom_title || '',
            iconId: boundGoal.icon_id,
            paletteId: boundGoal.palette_id,
            prevCount: prevCnt,
            nextCount: nextCnt,
            targetCount: targetPerDay,
            hitTarget: justHitToday,
          };
          if (justHitToday) {
            celebration = { type: 'habit_done', goalId: boundGoal.id, presetId: boundGoal.preset_id, customTitle: boundGoal.custom_title || '', iconId: boundGoal.icon_id, paletteId: boundGoal.palette_id };
          }
        } else {
          const prevDone = Number(boundGoal.done_pomos || 0);
          const nextDone = prevDone + pomosEarned;
          const tgt = Math.max(1, Number(boundGoal.target_pomos || 4));
          S.bumpTaskDonePomos.run(pomosEarned, now, boundGoal.id, me.id);
          const justHitTarget = boundGoal.status === 'active' && prevDone < tgt && nextDone >= tgt;
          goalProgress = {
            id: Number(boundGoal.id),
            kind: 'task',
            presetId: boundGoal.preset_id,
            actionId: boundGoal.action_id || '',
            customTitle: boundGoal.custom_title || '',
            iconId: boundGoal.icon_id,
            paletteId: boundGoal.palette_id,
            prevCount: prevDone,
            nextCount: nextDone,
            targetCount: tgt,
            hitTarget: justHitTarget,
            status: boundGoal.status,
          };
          if (justHitTarget) {
            celebration = {
              type: 'goal_target_reached',
              goalId: boundGoal.id,
              presetId: boundGoal.preset_id,
              actionId: boundGoal.action_id || '',
              customTitle: boundGoal.custom_title || '',
              iconId: boundGoal.icon_id,
              paletteId: boundGoal.palette_id,
            };
          }
        }
      }

      streakQuickCache.delete(Number(me.id));
      const todayLog = S.listTodayPomos.all(me.id, dayKey).map(formatPomoRow);
      const analytics = buildUserGoalAnalytics(me.id, now, { syncAchievements: true });
      const stats = getUserStudySummary(me.id);

      if (!celebration && status === 'completed'
        && beforeTodayCompleted < dailyGoalCfg.targetCount
        && stats.todayCompleted >= dailyGoalCfg.targetCount) {
        starsEarned += 30;
        awardFocusStars(me.id, 30, now);
        celebration = { type: 'daily_sweep', targetCount: dailyGoalCfg.targetCount, starsEarned: 30 };
      }
      const latestWallet = getUserWallet(me.id, now);

      return json(res, 200, {
        ok: true,
        starsEarned,
        clubSpark,
        clubPetFed,
        record: formatPomoRow({
          id: Number(ins.lastInsertRowid),
          day_key: dayKey,
          room_key: roomKey,
          primary_tag: primaryTag,
          duration_min: durationMin,
          actual_sec: actualSec,
          status,
          grade,
          distract_count: distractCount,
          distract_sec: distractSec,
          started_at: startedAt,
          ended_at: now,
          goal_id: goalId,
          goal_preset: goalPreset,
          goal_action: goalAction,
          goal_title: goalTitle,
          timer_mode: timerMode,
          guard_mode: guardMode,
          reflect_tag: reflectTag,
          pomos_earned: pomosEarned,
        }),
        goalProgress,
        celebration,
        newlyUnlocked: analytics.achievements.newlyUnlocked,
        todayLog,
        tasks: analytics.tasks,
        habits: analytics.habits,
        heatmap: analytics.heatmap,
        weeklyBars: analytics.weeklyBars,
        categoryBreakdown: analytics.categoryBreakdown,
        hourlyProfile: analytics.hourlyProfile,
        estimationStats: analytics.estimationStats,
        reflectStats: analytics.reflectStats,
        shields: analytics.shields,
        wallet: latestWallet,
        streak: analytics.streak,
        achievements: analytics.achievements,
        stats,
      }), true;
    }

    // POST /api/study/pomodoro/:id/reflect —— 结算后选填调整状态评档 / 预设复盘胶囊（不卡流程）
    const reflectM = /^\/api\/study\/pomodoro\/(\d{1,9})\/reflect$/.exec(pathname);
    if (reflectM && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const pid = Number(reflectM[1]);
      const row = S.getPomoById.get(pid, me.id);
      if (!row || row.status !== 'completed') return fail(res, 404, '找不到对应的番茄记录'), true;
      const b = await readBody(req, 2 * 1024);
      let nextGrade = String(b.grade || row.grade || 'B').trim().toUpperCase();
      if (!['A', 'B', 'C'].includes(nextGrade)) nextGrade = row.grade || 'B';
      if (row.guard_mode === 'strict' && Number(row.distract_count || 0) > 0 && nextGrade === 'A') {
        nextGrade = 'B';
      }
      const rawRef = b.reflectTag !== undefined ? String(b.reflectTag || '').trim() : (row.reflect_tag || '');
      const nextReflect = VALID_REFLECT_TAGS.has(rawRef) ? rawRef : '';
      S.updatePomoReflect.run(nextGrade, nextReflect, pid, me.id);
      const nowMs = Date.now();
      const dayKey = todayKeyShanghai(nowMs);
      const analytics = buildUserGoalAnalytics(me.id, nowMs, { syncAchievements: true });
      const todayLog = S.listTodayPomos.all(me.id, dayKey).map(formatPomoRow);
      const stats = getUserStudySummary(me.id);
      return json(res, 200, {
        ok: true,
        grade: nextGrade,
        reflectTag: nextReflect,
        newlyUnlocked: analytics.achievements.newlyUnlocked,
        achievements: analytics.achievements,
        todayLog,
        stats,
      }), true;
    }

    // POST /api/study/private-rooms —— 创建 2~4 人私密搭子小房间
    if (pathname === '/api/study/private-rooms' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后创建搭子小房间'), true;
      const b = await readBody(req, 4 * 1024);
      const ownCnt = Number(S.countOwnerActivePrivRooms.get(me.id)?.n || 0);
      if (ownCnt >= 3) {
        return fail(res, 400, '每人最多同时保留 3 间活跃搭子小室，可先关闭闲置房间'), true;
      }
      const presetId = PRIVATE_PRESET_TITLES[b.presetId] ? String(b.presetId) : 'cozy_desk';
      const preset = PRIVATE_PRESET_TITLES[presetId];
      const maxSeats = Math.max(PRIVATE_ROOM_MIN_CAP, Math.min(PRIVATE_ROOM_MAX_CAP, Math.round(Number(b.maxSeats) || 4)));
      const uRow = S.getUserRow.get(me.id);
      const tags = normalizeStudyTags(b.tags).length ? normalizeStudyTags(b.tags) : parseStudyTagsJson(uRow?.study_tags);
      let code = genInviteCode();
      for (let tries = 0; tries < 8; tries++) {
        if (!S.getPrivateRoomByCode.get(code)) break;
        code = genInviteCode();
      }
      const now = Date.now();
      const ins = S.insertPrivateRoom.run(
        code, presetId, preset.title, preset.theme, me.id, maxSeats, JSON.stringify(tags), now, now
      );
      const roomId = Number(ins.lastInsertRowid);
      S.addPrivateMember.run(roomId, me.id, now);
      const row = S.getPrivateRoomById.get(roomId);
      const liveMap = getLiveMap();
      return json(res, 200, { ok: true, room: formatPrivateRoom({ ...row, member_count: 1 }, liveMap) }), true;
    }

    // POST /api/study/private-rooms/join —— 凭 6 位邀请码加入 2~4 人私密搭子小室
    if (pathname === '/api/study/private-rooms/join' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后凭邀请码加入小室'), true;
      const b = await readBody(req, 4 * 1024);
      const code = String(b.code || '').replace(/[^a-z0-9]/gi, '').trim().toUpperCase().slice(0, 8);
      if (!code || code.length < 4) return fail(res, 400, '请输入 6 位搭子小室邀请码'), true;
      const room = S.getPrivateRoomByCode.get(code);
      if (!room) return fail(res, 404, '找不到该邀请码对应的搭子小室，可能已关闭'), true;
      const already = Boolean(S.isPrivateMember.get(room.id, me.id));
      const curCount = Number(S.countPrivateMembers.get(room.id)?.n || 0);
      if (!already && curCount >= Number(room.max_seats || 4)) {
        return fail(res, 409, `该搭子小室已满员（${room.max_seats}/${room.max_seats} 人）`), true;
      }
      const now = Date.now();
      S.addPrivateMember.run(room.id, me.id, now);
      S.touchPrivateRoom.run(now, room.id);
      const liveMap = getLiveMap();
      const nextCount = already ? curCount : curCount + 1;
      return json(res, 200, { ok: true, alreadyMember: already, room: formatPrivateRoom({ ...room, member_count: nextCount }, liveMap) }), true;
    }

    // POST /api/study/private-rooms/:id/close —— 房主关闭私密搭子小室
    const closeM = /^\/api\/study\/private-rooms\/(\d{1,9})\/close$/.exec(pathname);
    if (closeM && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const rid = Number(closeM[1]);
      const room = S.getPrivateRoomById.get(rid);
      if (!room) return fail(res, 404, '房间不存在或已关闭'), true;
      if (Number(room.owner_user_id) !== Number(me.id) && me.role !== 'admin') {
        return fail(res, 403, '仅房主可关闭该搭子小室'), true;
      }
      S.closePrivateRoom.run(rid);
      return json(res, 200, { ok: true }), true;
    }

    // POST /api/study/cheer —— 给自习搭子点一个安静的「👍 加油」（30 秒冷却）
    if (pathname === '/api/study/cheer' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后给搭子加油'), true;
      const b = await readBody(req, 4 * 1024);
      const targetUserId = Number(b.targetUserId || 0);
      const roomKey = String(b.roomKey || '').slice(0, 48);
      if (!Number.isInteger(targetUserId) || targetUserId <= 0 || targetUserId === Number(me.id)) {
        return fail(res, 400, '目标学习搭子无效'), true;
      }
      const now = Date.now();
      const last = S.lastCheerBetween.get(me.id, targetUserId);
      if (last && now - Number(last.created || 0) < 30 * 1000) {
        const waitSec = Math.ceil((30 * 1000 - (now - Number(last.created))) / 1000);
        return fail(res, 429, `刚给 TA 加过油啦，${waitSec} 秒后再点吧`), true;
      }
      S.insertCheer.run(me.id, targetUserId, roomKey, now);
      if (typeof onSendStudyCheer === 'function') {
        const fromRow = S.getUserRow.get(me.id);
        const fromTags = fromRow ? parseStudyTagsJson(fromRow.study_tags) : [];
        const fromTag = fromTags[0] ? (STUDY_TAG_LABELS[fromTags[0]] || '') : '';
        const fromIsFriend = typeof isFriendPair === 'function' ? Boolean(isFriendPair(targetUserId, me.id)) : false;
        const remarkForTarget = fromIsFriend && typeof getFriendRemark === 'function'
          ? String(getFriendRemark(targetUserId, me.id) || '')
          : '';
        const colShort = String(fromRow?.college || '').replace(/学院|书院/g, '').trim().slice(0, 6);
        const fromLabel = remarkForTarget
          || (colShort && fromTag ? `${colShort} · ${fromTag}同学`
            : (fromTag ? `${fromTag}自习同学`
              : (colShort ? `${colShort}同学` : `自习同学 #${String(me.id).slice(-4)}`)));
        const fromStreak = getUserCurrentStreakQuick(me.id, now);
        onSendStudyCheer({
          fromUserId: me.id,
          toUserId: targetUserId,
          roomKey,
          at: now,
          fromLabel,
          fromTag,
          fromStreak,
          fromIsFriend,
        });
      }
      return json(res, 200, { ok: true, at: now }), true;
    }

    return false;
  }

  return {
    handle,
    getUserStudySummary,
    canJoinStudyRoom,
    normalizeStudyTags,
    parseStudyTagsJson,
  };
}

module.exports = {
  createStudyApi,
  normalizeStudyTags,
  parseStudyTagsJson,
  STUDY_TAG_MAX,
  VALID_STUDY_TAGS,
  STUDY_TAG_LABELS,
};
