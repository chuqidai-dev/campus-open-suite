// hibuaa · 运营数据分析引擎（无第三方依赖，共用 node:sqlite WAL 库）
// 职责：
//   1. 全站访问量（PV / UV / 游客与登录拆解 / 设备端型分布）
//   2. 注册量趋势与转化（直接复用 users 表全历史 + 认证率/邮箱绑定率）
//   3. 在线时间分布（24 小时分时段活跃/峰值曲线 + 单次在线时长区间分布 + 实时在线与区域热度）
//   4. 用户留存率（Cohort 次日/3日/7日/14日/30日队列留存热力矩阵 + DAU/WAU/MAU 粘性比）
//   5. 功能点击量与交互热度（前后端白名单埋点 PV/UV 排行 + 分类筛选）
//   6. 面向 300~1000+ 并发的内存批量缓冲 + 单事务 5 秒落盘 + 定时清理，绝不阻塞主循环
const crypto = require('crypto');

const BJT_OFFSET_MS = 8 * 3600 * 1000;
const DAY_MS = 86400 * 1000;
const VID_RE = /^[A-Za-z0-9_-]{8,40}$/;

const FEATURE_CATEGORIES = [
  { id: 'all', label: '全部功能' },
  { id: 'nav', label: '导航与面板' },
  { id: 'game', label: '小游戏玩法' },
  { id: 'campus', label: '3D 校园交互' },
  { id: 'social', label: '社交与 AI' },
  { id: 'account', label: '账号与反馈' },
];

const FEATURE_CATALOG = {
  // 导航与面板
  ui_map:            { label: '全校大地图',         cat: 'nav' },
  ui_map_teleport:   { label: '大地图传送',         cat: 'nav' },
  ui_events_panel:   { label: '校园活动查看',       cat: 'nav' },
  ui_profile:        { label: '个人主页 / 学生卡',  cat: 'nav' },
  ui_friends:        { label: '在线·好友面板',      cat: 'nav' },
  ui_community:      { label: '进入虚拟社区',       cat: 'nav' },
  ui_xiaoxiao:       { label: '打开肖肖学姐',       cat: 'nav' },
  ui_settings:       { label: '系统设置面板',       cat: 'nav' },
  ui_keybinds:       { label: '自定义按键',         cat: 'nav' },
  ui_lang_switch:    { label: '切换界面语言',       cat: 'nav' },
  ui_minigame_tip:   { label: '小游戏引导气泡',     cat: 'nav' },
  // 小游戏玩法
  game_shooter:      { label: '无畏北航入口',       cat: 'game' },
  shooter_match:     { label: '无畏北航进房开战',   cat: 'game' },
  game_beijing1:     { label: '北京一号试飞',       cat: 'game' },
  game_nekketsu:     { label: '热血北航运动会',     cat: 'game' },
  game_td_kiosk:     { label: 'TD 线路打卡选关',    cat: 'game' },
  td_run_start:      { label: 'TD 线路劲舞团开跑',  cat: 'game' },
  td_run_finish:     { label: 'TD 线路通关入榜',    cat: 'game' },
  // 3D 校园交互
  campus_vehicle:    { label: '骑车 / 开车 / 搭车', cat: 'campus' },
  campus_interior:   { label: '进入建筑室内',       cat: 'campus' },
  campus_npc_talk:   { label: '校园 NPC 对话',      cat: 'campus' },
  ui_action_emote:   { label: '角色动作表情',       cat: 'campus' },
  campus_view_toggle:{ label: '切换 2.5D/3D 与透视', cat: 'campus' },
  campus_click_move: { label: '鼠标点击位移',       cat: 'campus' },
  // 社交与 AI
  ui_chat_open:      { label: '打开校园聊天框',     cat: 'social' },
  chat_campus:       { label: '全校实时聊天发言',   cat: 'social' },
  chat_pm:           { label: '私聊好友发言',       cat: 'social' },
  chat_sign:         { label: '举牌互动',           cat: 'social' },
  vc_chat:           { label: '社区实时发言',       cat: 'social' },
  vc_club_create:    { label: '创建社区社团',       cat: 'social' },
  vc_club_join:      { label: '加入社区社团',       cat: 'social' },
  vc_ai_design:      { label: 'AI 社团建筑师',      cat: 'social' },
  xiaoxiao_chat:     { label: '肖肖学姐 AI 对话',   cat: 'social' },
  friend_request:    { label: '发送好友申请',       cat: 'social' },
  forum_post:        { label: '论坛发帖 / 留言',    cat: 'social' },
  // 账号与反馈
  ui_avatar_skin:    { label: '3D 换装 / 头像保存', cat: 'account' },
  profile_edit:      { label: '编辑个人档案',       cat: 'account' },
  auth_verify:       { label: '申请北航身份认证',   cat: 'account' },
  event_submit:      { label: '投稿校园活动',       cat: 'account' },
  ui_bug_report:     { label: '打开提 BUG 弹窗',    cat: 'account' },
  bug_report:        { label: '提交 BUG 反馈',      cat: 'account' },
};

const DURATION_BUCKETS = [
  { key: 'lt1m',   label: '1 分钟内',    maxSec: 60 },
  { key: '1_5m',   label: '1–5 分钟',    maxSec: 300 },
  { key: '5_15m',  label: '5–15 分钟',   maxSec: 900 },
  { key: '15_30m', label: '15–30 分钟',  maxSec: 1800 },
  { key: '30_60m', label: '30–60 分钟',  maxSec: 3600 },
  { key: 'gt60m',  label: '60 分钟以上', maxSec: Infinity },
];

const RETENTION_OFFSETS = [1, 2, 3, 5, 7, 14, 30];

function bjtDayKey(ts = Date.now()) {
  const d = new Date(Number(ts) + BJT_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function bjtHour(ts = Date.now()) {
  return new Date(Number(ts) + BJT_OFFSET_MS).getUTCHours();
}

function bjtDayStartMs(dayKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayKey || ''));
  if (!m) return Date.now();
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - BJT_OFFSET_MS;
}

function shiftDayKey(dayKey, deltaDays) {
  return bjtDayKey(bjtDayStartMs(dayKey) + deltaDays * DAY_MS + 43200000);
}

function detectDevice(rawDevice, ua = '') {
  const s = String(rawDevice || '').trim().toLowerCase();
  if (s === 'mobile' || s === 'tablet' || s === 'desktop') return s;
  const u = String(ua || '');
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(u)) return 'tablet';
  if (/iphone|ipod|android.*mobile|windows phone|blackberry|micromessenger|harmonyos|mobile/i.test(u)) return 'mobile';
  return 'desktop';
}

function bucketForDuration(sec) {
  const s = Math.max(0, Number(sec) || 0);
  for (const b of DURATION_BUCKETS) {
    if (s < b.maxSec) return b.key;
  }
  return 'gt60m';
}

function fmtDurationCn(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s}秒`;
  if (s < 3600) return `${Math.floor(s / 60)}分${s % 60 ? (s % 60) + '秒' : ''}`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}小时${m}分`;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function createAnalytics({ db, hooks, ipOf, json, fail, readBody }) {
  const bootAt = Date.now();

  db.exec(`
CREATE TABLE IF NOT EXISTS app_meta(key TEXT PRIMARY KEY, val TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS analytics_daily(
  day TEXT PRIMARY KEY,
  pv INTEGER NOT NULL DEFAULT 0,
  uv INTEGER NOT NULL DEFAULT 0,
  guest_uv INTEGER NOT NULL DEFAULT 0,
  login_uv INTEGER NOT NULL DEFAULT 0,
  ws_sessions INTEGER NOT NULL DEFAULT 0,
  online_sec INTEGER NOT NULL DEFAULT 0,
  peak_online INTEGER NOT NULL DEFAULT 0,
  peak_at INTEGER NOT NULL DEFAULT 0,
  mobile_uv INTEGER NOT NULL DEFAULT 0,
  desktop_uv INTEGER NOT NULL DEFAULT 0,
  tablet_uv INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS analytics_daily_visitors(
  day TEXT NOT NULL,
  visitor_key TEXT NOT NULL,
  user_id INTEGER NOT NULL DEFAULT 0,
  device TEXT NOT NULL DEFAULT 'desktop',
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  online_sec INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, visitor_key)
);
CREATE INDEX IF NOT EXISTS analytics_dv_day ON analytics_daily_visitors(day);
CREATE TABLE IF NOT EXISTS analytics_user_daily(
  day TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  online_sec INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, user_id)
);
CREATE INDEX IF NOT EXISTS analytics_ud_user ON analytics_user_daily(user_id, day);
CREATE TABLE IF NOT EXISTS analytics_hourly(
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  pv INTEGER NOT NULL DEFAULT 0,
  active_uv INTEGER NOT NULL DEFAULT 0,
  peak_online INTEGER NOT NULL DEFAULT 0,
  avg_online_sum INTEGER NOT NULL DEFAULT 0,
  samples INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  online_sec INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, hour)
);
CREATE TABLE IF NOT EXISTS analytics_hourly_visitors(
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  visitor_key TEXT NOT NULL,
  PRIMARY KEY(day, hour, visitor_key)
);
CREATE TABLE IF NOT EXISTS analytics_duration_daily(
  day TEXT NOT NULL,
  bucket TEXT NOT NULL,
  cnt INTEGER NOT NULL DEFAULT 0,
  total_sec INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, bucket)
);
CREATE TABLE IF NOT EXISTS analytics_feature_daily(
  day TEXT NOT NULL,
  feature TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  uniq_users INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, feature)
);
CREATE TABLE IF NOT EXISTS analytics_feature_actors(
  day TEXT NOT NULL,
  feature TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  PRIMARY KEY(day, feature, actor_key)
);
CREATE TABLE IF NOT EXISTS analytics_realtime_log(
  ts INTEGER PRIMARY KEY,
  day TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  logged_in INTEGER NOT NULL DEFAULT 0,
  campus INTEGER NOT NULL DEFAULT 0,
  community INTEGER NOT NULL DEFAULT 0,
  shooter INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS analytics_rt_day ON analytics_realtime_log(day, ts);`);

  const Q = {
    getMeta: db.prepare('SELECT val FROM app_meta WHERE key = ?'),
    setMeta: db.prepare('INSERT OR REPLACE INTO app_meta(key, val) VALUES(?, ?)'),

    upsertDailyPv: db.prepare(`INSERT INTO analytics_daily(day, pv, updated) VALUES(?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET pv = pv + excluded.pv, updated = excluded.updated`),
    upsertDailyOnline: db.prepare(`INSERT INTO analytics_daily(day, online_sec, updated) VALUES(?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET online_sec = online_sec + excluded.online_sec, updated = excluded.updated`),
    upsertDailySession: db.prepare(`INSERT INTO analytics_daily(day, ws_sessions, updated) VALUES(?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET ws_sessions = ws_sessions + excluded.ws_sessions, updated = excluded.updated`),
    upsertDailyPeak: db.prepare(`INSERT INTO analytics_daily(day, peak_online, peak_at, updated) VALUES(?, ?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET
        peak_at = CASE WHEN excluded.peak_online > analytics_daily.peak_online THEN excluded.peak_at ELSE analytics_daily.peak_at END,
        peak_online = MAX(analytics_daily.peak_online, excluded.peak_online),
        updated = excluded.updated`),
    syncDailyUvStats: db.prepare(`UPDATE analytics_daily SET
        uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ?),
        login_uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ? AND user_id > 0),
        guest_uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ? AND user_id = 0),
        mobile_uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ? AND device = 'mobile'),
        desktop_uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ? AND device = 'desktop'),
        tablet_uv = (SELECT COUNT(*) FROM analytics_daily_visitors WHERE day = ? AND device = 'tablet'),
        updated = ?
      WHERE day = ?`),
    ensureDailyRow: db.prepare('INSERT OR IGNORE INTO analytics_daily(day, updated) VALUES(?, ?)'),

    upsertDailyVisitor: db.prepare(`INSERT INTO analytics_daily_visitors(day, visitor_key, user_id, device, first_at, last_at, visits, online_sec)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(day, visitor_key) DO UPDATE SET
        user_id = CASE WHEN excluded.user_id > 0 THEN excluded.user_id ELSE analytics_daily_visitors.user_id END,
        device = CASE WHEN excluded.device != 'desktop' OR analytics_daily_visitors.device = '' THEN excluded.device ELSE analytics_daily_visitors.device END,
        first_at = MIN(analytics_daily_visitors.first_at, excluded.first_at),
        last_at = MAX(analytics_daily_visitors.last_at, excluded.last_at),
        visits = analytics_daily_visitors.visits + excluded.visits,
        online_sec = analytics_daily_visitors.online_sec + excluded.online_sec`),

    upsertUserDaily: db.prepare(`INSERT INTO analytics_user_daily(day, user_id, first_at, last_at, visits, online_sec, clicks)
      VALUES(?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(day, user_id) DO UPDATE SET
        first_at = MIN(analytics_user_daily.first_at, excluded.first_at),
        last_at = MAX(analytics_user_daily.last_at, excluded.last_at),
        visits = analytics_user_daily.visits + excluded.visits,
        online_sec = analytics_user_daily.online_sec + excluded.online_sec,
        clicks = analytics_user_daily.clicks + excluded.clicks`),

    upsertHourly: db.prepare(`INSERT INTO analytics_hourly(day, hour, pv, clicks, online_sec)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(day, hour) DO UPDATE SET
        pv = pv + excluded.pv,
        clicks = clicks + excluded.clicks,
        online_sec = online_sec + excluded.online_sec`),
    upsertHourlySample: db.prepare(`INSERT INTO analytics_hourly(day, hour, peak_online, avg_online_sum, samples)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(day, hour) DO UPDATE SET
        peak_online = MAX(analytics_hourly.peak_online, excluded.peak_online),
        avg_online_sum = analytics_hourly.avg_online_sum + excluded.avg_online_sum,
        samples = analytics_hourly.samples + excluded.samples`),
    addHourlyVisitor: db.prepare('INSERT OR IGNORE INTO analytics_hourly_visitors(day, hour, visitor_key) VALUES(?, ?, ?)'),
    syncHourlyUv: db.prepare(`UPDATE analytics_hourly SET
        active_uv = (SELECT COUNT(*) FROM analytics_hourly_visitors WHERE day = ? AND hour = ?)
      WHERE day = ? AND hour = ?`),
    ensureHourlyRow: db.prepare('INSERT OR IGNORE INTO analytics_hourly(day, hour) VALUES(?, ?)'),

    upsertDuration: db.prepare(`INSERT INTO analytics_duration_daily(day, bucket, cnt, total_sec)
      VALUES(?, ?, ?, ?)
      ON CONFLICT(day, bucket) DO UPDATE SET
        cnt = cnt + excluded.cnt,
        total_sec = total_sec + excluded.total_sec`),

    upsertFeature: db.prepare(`INSERT INTO analytics_feature_daily(day, feature, clicks)
      VALUES(?, ?, ?)
      ON CONFLICT(day, feature) DO UPDATE SET clicks = clicks + excluded.clicks`),
    addFeatureActor: db.prepare('INSERT OR IGNORE INTO analytics_feature_actors(day, feature, actor_key) VALUES(?, ?, ?)'),
    syncFeatureUniq: db.prepare(`UPDATE analytics_feature_daily SET
        uniq_users = (SELECT COUNT(*) FROM analytics_feature_actors WHERE day = ? AND feature = ?)
      WHERE day = ? AND feature = ?`),

    addRealtimeLog: db.prepare(`INSERT OR REPLACE INTO analytics_realtime_log(ts, day, total, logged_in, campus, community, shooter)
      VALUES(?, ?, ?, ?, ?, ?, ?)`),

    // Queries
    dailyRange: db.prepare('SELECT * FROM analytics_daily WHERE day >= ? AND day <= ? ORDER BY day ASC'),
    hourlyRange: db.prepare('SELECT * FROM analytics_hourly WHERE day >= ? AND day <= ? ORDER BY day ASC, hour ASC'),
    durationRange: db.prepare('SELECT bucket, SUM(cnt) AS cnt, SUM(total_sec) AS total_sec FROM analytics_duration_daily WHERE day >= ? AND day <= ? GROUP BY bucket'),
    featureRange: db.prepare('SELECT feature, SUM(clicks) AS clicks FROM analytics_feature_daily WHERE day >= ? AND day <= ? GROUP BY feature ORDER BY clicks DESC'),
    featureToday: db.prepare('SELECT feature, clicks FROM analytics_feature_daily WHERE day = ?'),
    featureUniqPeriod: db.prepare('SELECT feature, COUNT(DISTINCT actor_key) AS uv FROM analytics_feature_actors WHERE day >= ? AND day <= ? GROUP BY feature'),
    dauByDay: db.prepare('SELECT day, COUNT(*) AS dau, SUM(online_sec) AS online_sec FROM analytics_user_daily WHERE day >= ? AND day <= ? GROUP BY day'),
    activeUserDistinct: db.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM analytics_user_daily WHERE day >= ? AND day <= ?'),
    periodVisitorStats: db.prepare(`SELECT
        COUNT(DISTINCT visitor_key) AS uv,
        COUNT(DISTINCT CASE WHEN user_id > 0 THEN visitor_key END) AS login_uv,
        COUNT(DISTINCT CASE WHEN device = 'mobile' THEN visitor_key END) AS mobile_uv,
        COUNT(DISTINCT CASE WHEN device = 'tablet' THEN visitor_key END) AS tablet_uv,
        COUNT(DISTINCT CASE WHEN device = 'desktop' THEN visitor_key END) AS desktop_uv
      FROM analytics_daily_visitors WHERE day >= ? AND day <= ?`),
    visitorCoveredDays: db.prepare('SELECT DISTINCT day FROM analytics_daily_visitors WHERE day >= ? AND day <= ?'),
    recentRealtime: db.prepare('SELECT ts, total, logged_in, campus, community, shooter FROM analytics_realtime_log WHERE ts >= ? ORDER BY ts ASC LIMIT 360'),
    userTotals: db.prepare(`SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN vstatus = 'student' THEN 1 ELSE 0 END) AS students,
        SUM(CASE WHEN vstatus = 'alumni' THEN 1 ELSE 0 END) AS alumni,
        SUM(CASE WHEN email IS NOT NULL AND email != '' THEN 1 ELSE 0 END) AS email_bound,
        SUM(CASE WHEN banned = 1 THEN 1 ELSE 0 END) AS banned
      FROM users`),
    usersSince: db.prepare('SELECT id, created FROM users WHERE created >= ? ORDER BY created ASC'),
    userActivitySince: db.prepare('SELECT user_id, day FROM analytics_user_daily WHERE day >= ?'),
    clicksByDay: db.prepare('SELECT day, SUM(clicks) AS clicks FROM analytics_feature_daily WHERE day >= ? AND day <= ? GROUP BY day'),
  };

  // 首次初始化时记录上线基准日，并从既有业务表无损回填历史用户活跃天（让留存率与老用户历史数据立即可用）
  if (!Q.getMeta.get('analytics_tracking_since')) {
    Q.setMeta.run('analytics_tracking_since', bjtDayKey(Date.now()));
  }
  if (!Q.getMeta.get('analytics_backfill_v1')) {
    try {
      const seeds = new Map();
      const touchSeed = (uid, tsOrDay) => {
        const id = Number(uid);
        if (!Number.isInteger(id) || id <= 0) return;
        let day = '';
        let ts = Date.now();
        if (typeof tsOrDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tsOrDay)) {
          day = tsOrDay;
          ts = bjtDayStartMs(day) + 43200000;
        } else {
          const n = Number(tsOrDay);
          if (!Number.isFinite(n) || n <= 1000000000000) return;
          ts = n;
          day = bjtDayKey(n);
        }
        const k = `${day}:${id}`;
        const prev = seeds.get(k);
        if (!prev) seeds.set(k, { day, uid: id, first: ts, last: ts });
        else {
          if (ts < prev.first) prev.first = ts;
          if (ts > prev.last) prev.last = ts;
        }
      };
      const safeAll = (sql) => { try { return db.prepare(sql).all(); } catch { return []; } };
      for (const r of safeAll('SELECT id AS uid, created AS t FROM users')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, created AS t FROM posts')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, created AS t FROM replies')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, updated AS t FROM corridor_scores')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, updated AS t FROM corridor_scores_diff')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, day AS t FROM xiaoxiao_usage')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, created AS t FROM vc_messages')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT user_id AS uid, joined_at AS t FROM vc_club_members')) touchSeed(r.uid, r.t);
      for (const r of safeAll('SELECT requester_id AS uid, created AS t FROM friendships')) touchSeed(r.uid, r.t);

      db.exec('BEGIN IMMEDIATE');
      try {
        for (const s of seeds.values()) {
          Q.upsertUserDaily.run(s.day, s.uid, s.first, s.last, 1, 0, 0);
        }
        Q.setMeta.run('analytics_backfill_v1', String(Date.now()));
        db.exec('COMMIT');
      } catch (e) {
        try { db.exec('ROLLBACK'); } catch {}
        throw e;
      }
    } catch (err) {
      console.warn('[analytics] historical backfill skipped:', err.message);
    }
  }

  // ---------- 内存批量缓冲（5 秒单事务落盘，300~1000+ 并发零写锁冲突） ----------
  const bufDailyPv = new Map();       // day -> count
  const bufDailyOnline = new Map();   // day -> sec
  const bufDailySessions = new Map(); // day -> count
  const bufDailyPeak = new Map();     // day -> { peak, peakAt }
  const bufVisitors = new Map();      // `${day}\t${visitorKey}` -> { day, visitorKey, userId, device, firstAt, lastAt, visits, onlineSec }
  const bufUsers = new Map();         // `${day}\t${userId}` -> { day, userId, firstAt, lastAt, visits, onlineSec, clicks }
  const bufHourly = new Map();        // `${day}\t${hour}` -> { day, hour, pv, clicks, onlineSec }
  const bufHourlySample = new Map();  // `${day}\t${hour}` -> { day, hour, peak, sum, samples }
  const bufHourlyVis = new Set();     // `${day}\t${hour}\t${visitorKey}`
  const bufDurations = new Map();     // `${day}\t${bucket}` -> { day, bucket, cnt, totalSec }
  const bufFeatures = new Map();      // `${day}\t${feature}` -> { day, feature, clicks }
  const bufFeatActors = new Set();    // `${day}\t${feature}\t${actorKey}`
  let bufferedOps = 0;

  function bumpMap(map, key, delta) {
    map.set(key, (map.get(key) || 0) + delta);
  }

  function resolveVisitorKey(rawVid, ip = '', ua = '', day = '') {
    const clean = String(rawVid || '').trim();
    if (VID_RE.test(clean)) return `v:${clean}`;
    const d = day || bjtDayKey();
    const h = crypto.createHash('sha256').update(`${d}|${ip}|${String(ua).slice(0, 120)}`).digest('base64url').slice(0, 16);
    return `v:a_${h}`;
  }

  function queueVisitorTouch({ ts = Date.now(), visitorKey, userId = 0, device = 'desktop', visits = 0, onlineSec = 0 }) {
    const day = bjtDayKey(ts);
    const hour = bjtHour(ts);
    const uid = Number.isInteger(Number(userId)) && Number(userId) > 0 ? Number(userId) : 0;
    const dev = detectDevice(device);
    const vk = String(visitorKey || '');
    if (vk) {
      const k = `${day}\t${vk}`;
      let rec = bufVisitors.get(k);
      if (!rec) {
        rec = { day, visitorKey: vk, userId: uid, device: dev, firstAt: ts, lastAt: ts, visits: 0, onlineSec: 0 };
        bufVisitors.set(k, rec);
      }
      if (uid > 0) rec.userId = uid;
      if (dev !== 'desktop') rec.device = dev;
      if (ts < rec.firstAt) rec.firstAt = ts;
      if (ts > rec.lastAt) rec.lastAt = ts;
      rec.visits += visits;
      rec.onlineSec += onlineSec;
      bufHourlyVis.add(`${day}\t${hour}\t${vk}`);
    }
    if (visits > 0) {
      bumpMap(bufDailyPv, day, visits);
      const hk = `${day}\t${hour}`;
      let hr = bufHourly.get(hk);
      if (!hr) { hr = { day, hour, pv: 0, clicks: 0, onlineSec: 0 }; bufHourly.set(hk, hr); }
      hr.pv += visits;
    }
    if (onlineSec > 0) {
      bumpMap(bufDailyOnline, day, onlineSec);
      const hk = `${day}\t${hour}`;
      let hr = bufHourly.get(hk);
      if (!hr) { hr = { day, hour, pv: 0, clicks: 0, onlineSec: 0 }; bufHourly.set(hk, hr); }
      hr.onlineSec += onlineSec;
    }
    if (uid > 0) {
      queueUserTouch({ ts, userId: uid, visits, onlineSec, clicks: 0 });
    }
    bufferedOps++;
  }

  function queueUserTouch({ ts = Date.now(), userId, visits = 0, onlineSec = 0, clicks = 0 }) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return;
    const day = bjtDayKey(ts);
    const k = `${day}\t${uid}`;
    let rec = bufUsers.get(k);
    if (!rec) {
      rec = { day, userId: uid, firstAt: ts, lastAt: ts, visits: 0, onlineSec: 0, clicks: 0 };
      bufUsers.set(k, rec);
    }
    if (ts < rec.firstAt) rec.firstAt = ts;
    if (ts > rec.lastAt) rec.lastAt = ts;
    rec.visits += visits;
    rec.onlineSec += onlineSec;
    rec.clicks += clicks;
    bufferedOps++;
  }

  function recordVisit({ vid, userId = 0, device = '', ip = '', ua = '', ts = Date.now() }) {
    const day = bjtDayKey(ts);
    const visitorKey = resolveVisitorKey(vid, ip, ua, day);
    queueVisitorTouch({ ts, visitorKey, userId, device: detectDevice(device, ua), visits: 1, onlineSec: 0 });
    if (bufferedOps >= 800) flushNow();
  }

  function recordFeature(featureKey, { userId = 0, vid = '', ip = '', ua = '', count = 1, ts = Date.now() } = {}) {
    const key = String(featureKey || '').trim();
    if (!FEATURE_CATALOG[key]) return false;
    const n = Math.max(1, Math.min(20, Math.round(Number(count) || 1)));
    const day = bjtDayKey(ts);
    const hour = bjtHour(ts);
    const uid = Number.isInteger(Number(userId)) && Number(userId) > 0 ? Number(userId) : 0;
    const actorKey = uid > 0 ? `u:${uid}` : resolveVisitorKey(vid, ip, ua, day);

    const fk = `${day}\t${key}`;
    let fr = bufFeatures.get(fk);
    if (!fr) { fr = { day, feature: key, clicks: 0 }; bufFeatures.set(fk, fr); }
    fr.clicks += n;
    bufFeatActors.add(`${day}\t${key}\t${actorKey}`);

    const hk = `${day}\t${hour}`;
    let hr = bufHourly.get(hk);
    if (!hr) { hr = { day, hour, pv: 0, clicks: 0, onlineSec: 0 }; bufHourly.set(hk, hr); }
    hr.clicks += n;

    if (uid > 0) queueUserTouch({ ts, userId: uid, clicks: n });
    bufferedOps++;
    if (bufferedOps >= 800) flushNow();
    return true;
  }

  function recordActiveUser(userId, ts = Date.now()) {
    queueUserTouch({ ts, userId, visits: 0, onlineSec: 0, clicks: 0 });
  }

  function recordWsConnect({ userId = 0, vid = '', ip = '', ua = '', device = '', ts = Date.now() }) {
    const day = bjtDayKey(ts);
    const visitorKey = resolveVisitorKey(vid, ip, ua, day);
    queueVisitorTouch({ ts, visitorKey, userId, device: detectDevice(device, ua), visits: 0, onlineSec: 0 });
  }

  function recordWsDisconnect({ userId = 0, vid = '', ip = '', ua = '', device = '', remSec = 0, totalSessionSec = 0, code = 1000, ts = Date.now() }) {
    const day = bjtDayKey(ts);
    const visitorKey = resolveVisitorKey(vid, ip, ua, day);
    const safeRem = Math.max(0, Math.min(180, Math.round(Number(remSec) || 0)));
    if (safeRem > 0) {
      queueVisitorTouch({ ts, visitorKey, userId, device: detectDevice(device, ua), visits: 0, onlineSec: safeRem });
    }
    const safeTotal = Math.max(1, Math.min(43200, Math.round(Number(totalSessionSec) || 0)));
    // 同账号顶号重连(4001)且不足 5 秒不记为独立会话，避免拉低平均在线时长
    if (code === 4001 && safeTotal < 5) return;
    const bucket = bucketForDuration(safeTotal);
    const dk = `${day}\t${bucket}`;
    let rec = bufDurations.get(dk);
    if (!rec) { rec = { day, bucket, cnt: 0, totalSec: 0 }; bufDurations.set(dk, rec); }
    rec.cnt += 1;
    rec.totalSec += safeTotal;
    bumpMap(bufDailySessions, day, 1);
    bufferedOps++;
    if (bufferedOps >= 800) flushNow();
  }

  function flushNow() {
    if (
      !bufDailyPv.size && !bufDailyOnline.size && !bufDailySessions.size && !bufDailyPeak.size &&
      !bufVisitors.size && !bufUsers.size && !bufHourly.size && !bufHourlySample.size &&
      !bufHourlyVis.size && !bufDurations.size && !bufFeatures.size && !bufFeatActors.size
    ) {
      return;
    }
    const now = Date.now();
    const touchedDays = new Set();
    const touchedHours = new Set();
    const touchedFeatures = new Set();

    try {
      db.exec('BEGIN IMMEDIATE');
      for (const [day, n] of bufDailyPv) { Q.upsertDailyPv.run(day, n, now); touchedDays.add(day); }
      for (const [day, sec] of bufDailyOnline) { Q.upsertDailyOnline.run(day, sec, now); touchedDays.add(day); }
      for (const [day, n] of bufDailySessions) { Q.upsertDailySession.run(day, n, now); touchedDays.add(day); }
      for (const [day, pk] of bufDailyPeak) { Q.upsertDailyPeak.run(day, pk.peak, pk.peakAt, now); touchedDays.add(day); }

      for (const r of bufVisitors.values()) {
        Q.upsertDailyVisitor.run(r.day, r.visitorKey, r.userId, r.device, r.firstAt, r.lastAt, r.visits, r.onlineSec);
        Q.ensureDailyRow.run(r.day, now);
        touchedDays.add(r.day);
      }
      for (const r of bufUsers.values()) {
        Q.upsertUserDaily.run(r.day, r.userId, r.firstAt, r.lastAt, r.visits, r.onlineSec, r.clicks);
      }
      for (const r of bufHourly.values()) {
        Q.upsertHourly.run(r.day, r.hour, r.pv, r.clicks, r.onlineSec);
      }
      for (const r of bufHourlySample.values()) {
        Q.upsertHourlySample.run(r.day, r.hour, r.peak, r.sum, r.samples);
      }
      for (const item of bufHourlyVis) {
        const [day, hourStr, vk] = item.split('\t');
        const hr = Number(hourStr);
        Q.ensureHourlyRow.run(day, hr);
        Q.addHourlyVisitor.run(day, hr, vk);
        touchedHours.add(`${day}\t${hr}`);
      }
      for (const r of bufDurations.values()) {
        Q.upsertDuration.run(r.day, r.bucket, r.cnt, r.totalSec);
      }
      for (const r of bufFeatures.values()) {
        Q.upsertFeature.run(r.day, r.feature, r.clicks);
        touchedFeatures.add(`${r.day}\t${r.feature}`);
      }
      for (const item of bufFeatActors) {
        const [day, feat, act] = item.split('\t');
        Q.addFeatureActor.run(day, feat, act);
        touchedFeatures.add(`${day}\t${feat}`);
      }
      // 同步受影响天/小时/功能的去重 UV 计数
      for (const day of touchedDays) {
        Q.syncDailyUvStats.run(day, day, day, day, day, day, now, day);
      }
      for (const hk of touchedHours) {
        const [day, hStr] = hk.split('\t');
        const hr = Number(hStr);
        Q.syncHourlyUv.run(day, hr, day, hr);
      }
      for (const fk of touchedFeatures) {
        const [day, feat] = fk.split('\t');
        Q.syncFeatureUniq.run(day, feat, day, feat);
      }
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      console.error('[analytics] flush error:', err.message);
      return;
    }

    bufDailyPv.clear();
    bufDailyOnline.clear();
    bufDailySessions.clear();
    bufDailyPeak.clear();
    bufVisitors.clear();
    bufUsers.clear();
    bufHourly.clear();
    bufHourlySample.clear();
    bufHourlyVis.clear();
    bufDurations.clear();
    bufFeatures.clear();
    bufFeatActors.clear();
    bufferedOps = 0;
  }

  // ---------- 实时在线采样器（每 60 秒统计同时在线峰值、累计在线时长；每 2 分钟记录实时曲线点） ----------
  let sampleTickCount = 0;
  function readLiveSnapshot(accrueLiveDuration = false) {
    const now = Date.now();
    const campusBrk = hooks && typeof hooks.getOnlineBreakdown === 'function'
      ? hooks.getOnlineBreakdown(accrueLiveDuration ? now : 0)
      : { total: 0, loggedIn: 0, guests: 0, campus: 0, community: 0, zones: [], accrued: [] };
    const shooterBrk = hooks && typeof hooks.getShooterStats === 'function'
      ? hooks.getShooterStats()
      : { clients: 0, rooms: 0, playingHumans: 0 };

    const shooterClients = Number(shooterBrk.clients || 0);
    // 无畏北航玩家开启游戏时通常同时保持或暂停校园连接，按主校园+社区+无畏独立人数汇总显示
    const total = Number(campusBrk.total || 0);
    const loggedIn = Number(campusBrk.loggedIn || 0);
    const guests = Math.max(0, total - loggedIn);
    const campus = Number(campusBrk.campus || 0);
    const community = Number(campusBrk.community || 0);

    if (accrueLiveDuration && Array.isArray(campusBrk.accrued) && campusBrk.accrued.length) {
      const day = bjtDayKey(now);
      for (const item of campusBrk.accrued) {
        if (!item || item.sec <= 0) continue;
        const vk = resolveVisitorKey(item.vid, item.ip, item.ua, day);
        queueVisitorTouch({
          ts: now,
          visitorKey: vk,
          userId: item.userId || 0,
          device: item.device || 'desktop',
          visits: 0,
          onlineSec: item.sec,
        });
      }
    }

    const zones = Array.isArray(campusBrk.zones) ? campusBrk.zones.slice() : [];
    if (shooterClients > 0) {
      zones.push({ name: '无畏北航对战', count: shooterClients });
      zones.sort((a, b) => b.count - a.count);
    }

    return {
      ts: now,
      total: Math.max(total, shooterClients),
      campusTotal: total,
      loggedIn,
      guests,
      campus,
      community,
      shooter: shooterClients,
      shooterRooms: Number(shooterBrk.rooms || 0),
      zones: zones.slice(0, 12),
    };
  }

  function sampleOnlineTick() {
    sampleTickCount++;
    const now = Date.now();
    const day = bjtDayKey(now);
    const hour = bjtHour(now);
    const snap = readLiveSnapshot(true);

    const prevPk = bufDailyPeak.get(day);
    if (!prevPk || snap.total > prevPk.peak) {
      bufDailyPeak.set(day, { peak: snap.total, peakAt: now });
    }
    const hk = `${day}\t${hour}`;
    let hs = bufHourlySample.get(hk);
    if (!hs) { hs = { day, hour, peak: 0, sum: 0, samples: 0 }; bufHourlySample.set(hk, hs); }
    if (snap.total > hs.peak) hs.peak = snap.total;
    hs.sum += snap.total;
    hs.samples += 1;

    if (sampleTickCount % 2 === 1) {
      try {
        Q.addRealtimeLog.run(now, day, snap.total, snap.loggedIn, snap.campus, snap.community, snap.shooter);
      } catch {}
    }

    // 每小时自动清理超期明细表，保持 SQLite 体积常年精简（日汇总表永久保留）
    if (sampleTickCount % 60 === 0) {
      try {
        const cutRt = now - 72 * 3600 * 1000;
        const cut35d = shiftDayKey(day, -35);
        const cut90d = shiftDayKey(day, -90);
        db.prepare('DELETE FROM analytics_realtime_log WHERE ts < ?').run(cutRt);
        db.prepare('DELETE FROM analytics_hourly_visitors WHERE day < ?').run(cut35d);
        db.prepare('DELETE FROM analytics_feature_actors WHERE day < ?').run(cut90d);
        db.prepare('DELETE FROM analytics_daily_visitors WHERE day < ?').run(cut90d);
      } catch {}
    }
  }

  const flushTimer = setInterval(flushNow, 5000);
  flushTimer.unref();
  const sampleTimer = setInterval(sampleOnlineTick, 60000);
  sampleTimer.unref();

  // ---------- 客户端批量上报限流（防恶意刷库） ----------
  const trackHits = new Map();
  function isTrackRateLimited(ip) {
    const key = String(ip || 'unknown');
    const now = Date.now();
    let rec = trackHits.get(key);
    if (!rec || now - rec.t0 > 60000) {
      rec = { t0: now, n: 0 };
      trackHits.set(key, rec);
      if (trackHits.size > 6000) {
        for (const [k, v] of trackHits) if (now - v.t0 > 60000) trackHits.delete(k);
      }
    }
    rec.n++;
    return rec.n > 60;
  }

  async function handleTrack(req, res, me) {
    const ip = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');
    if (isTrackRateLimited(ip)) return json(res, 200, { ok: true, throttled: true });
    const b = await readBody(req, 16 * 1024).catch(() => ({}));
    const ua = String(req.headers['user-agent'] || '');
    const vid = String(b.vid || '').trim();
    const device = detectDevice(b.device, ua);
    const uid = me && me.id ? Number(me.id) : 0;
    const now = Date.now();

    if (b.visit) {
      recordVisit({ vid, userId: uid, device, ip, ua, ts: now });
    } else if (uid > 0) {
      recordActiveUser(uid, now);
    }

    const events = Array.isArray(b.events) ? b.events.slice(0, 40) : [];
    let accepted = 0;
    for (const ev of events) {
      if (!ev) continue;
      const key = typeof ev === 'string' ? ev : String(ev.k || ev.key || '');
      const cnt = typeof ev === 'object' ? Math.max(1, Math.min(20, Math.round(Number(ev.c || ev.count || 1)))) : 1;
      if (recordFeature(key, { userId: uid, vid, ip, ua, count: cnt, ts: now })) {
        accepted += cnt;
      }
    }
    return json(res, 200, { ok: true, accepted });
  }

  // ---------- 运营大盘聚合查询 ----------
  function getDashboard({ days: rawDays = 14 } = {}) {
    flushNow();
    const days = [1, 7, 14, 30].includes(Number(rawDays)) ? Number(rawDays) : 14;
    const now = Date.now();
    const today = bjtDayKey(now);
    const yesterday = shiftDayKey(today, -1);
    const startDay = shiftDayKey(today, -(days - 1));
    const prevEndDay = shiftDayKey(startDay, -1);
    const prevStartDay = shiftDayKey(prevEndDay, -(days - 1));

    // 1. 实时在线状态
    const live = readLiveSnapshot(false);
    const recentSeries = Q.recentRealtime.all(now - 24 * 3600 * 1000).map((r) => ({
      ts: r.ts,
      total: r.total,
      loggedIn: r.logged_in,
      campus: r.campus,
      community: r.community,
      shooter: r.shooter,
    }));
    // 追加此刻实时点
    recentSeries.push({
      ts: now,
      total: live.total,
      loggedIn: live.loggedIn,
      campus: live.campus,
      community: live.community,
      shooter: live.shooter,
    });

    // 2. 日序列（含上一对比周期用于环比）
    const dailyRowsAll = Q.dailyRange.all(prevStartDay, today);
    const dailyMap = new Map(dailyRowsAll.map((r) => [r.day, r]));
    const dauRowsAll = Q.dauByDay.all(prevStartDay, today);
    const dauMap = new Map(dauRowsAll.map((r) => [r.day, r]));
    const clickRowsAll = Q.clicksByDay.all(prevStartDay, today);
    const clickMap = new Map(clickRowsAll.map((r) => [r.day, Number(r.clicks || 0)]));

    // 注册按日统计（直接从 users 表实时聚合，覆盖全历史）
    const regLookbackDays = Math.max(days * 2 + 2, 46);
    const regSinceDay = shiftDayKey(today, -regLookbackDays);
    const regSinceMs = bjtDayStartMs(regSinceDay);
    const recentUsers = Q.usersSince.all(regSinceMs);
    const regCountByDay = new Map();
    const cohortUsers = new Map();
    for (const u of recentUsers) {
      const d = bjtDayKey(u.created);
      regCountByDay.set(d, (regCountByDay.get(d) || 0) + 1);
      let set = cohortUsers.get(d);
      if (!set) { set = new Set(); cohortUsers.set(d, set); }
      set.add(u.id);
    }

    const dailySeries = [];
    let periodPv = 0, periodReg = 0, periodOnlineSec = 0, periodClicks = 0, periodPeak = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = shiftDayKey(today, -i);
      const row = dailyMap.get(d) || {};
      const dauRow = dauMap.get(d) || {};
      const reg = regCountByDay.get(d) || 0;
      const clicks = clickMap.get(d) || 0;
      const pv = Number(row.pv || 0);
      const uv = Number(row.uv || 0);
      const dau = Number(dauRow.dau || 0);
      const onlineSec = Math.max(Number(row.online_sec || 0), Number(dauRow.online_sec || 0));
      let peakOnline = Number(row.peak_online || 0);
      if (d === today && live.total > peakOnline) peakOnline = live.total;
      const denomUsers = Math.max(uv, dau, 1);
      dailySeries.push({
        day: d,
        label: d.slice(5),
        pv,
        uv,
        guestUv: Number(row.guest_uv || 0),
        loginUv: Number(row.login_uv || 0),
        dau,
        reg,
        peakOnline,
        onlineSec,
        avgUserSec: Math.round(onlineSec / denomUsers),
        clicks,
      });
      periodPv += pv;
      periodReg += reg;
      periodOnlineSec += onlineSec;
      periodClicks += clicks;
      if (peakOnline > periodPeak) periodPeak = peakOnline;
    }

    let prevPeriodPv = 0, prevPeriodReg = 0, prevPeriodClicks = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = shiftDayKey(prevEndDay, -i);
      const row = dailyMap.get(d) || {};
      prevPeriodPv += Number(row.pv || 0);
      prevPeriodReg += regCountByDay.get(d) || 0;
      prevPeriodClicks += clickMap.get(d) || 0;
    }

    const todayRow = dailyMap.get(today) || {};
    const yestRow = dailyMap.get(yesterday) || {};
    const todayDauRow = dauMap.get(today) || {};
    const yestDauRow = dauMap.get(yesterday) || {};
    const todayPeak = Math.max(Number(todayRow.peak_online || 0), live.total);
    const todayPeakAt = live.total > Number(todayRow.peak_online || 0) ? now : Number(todayRow.peak_at || 0);

    const periodVis = Q.periodVisitorStats.get(startDay, today) || {};
    const prevPeriodVis = Q.periodVisitorStats.get(prevStartDay, prevEndDay) || {};
    const visCovered = new Set(Q.visitorCoveredDays.all(startDay, today).map((r) => r.day));
    const prevVisCovered = new Set(Q.visitorCoveredDays.all(prevStartDay, prevEndDay).map((r) => r.day));
    let periodUv = Number(periodVis.uv || 0);
    let devDesktop = Number(periodVis.desktop_uv || 0);
    let devMobile = Number(periodVis.mobile_uv || 0);
    let devTablet = Number(periodVis.tablet_uv || 0);
    for (const r of dailySeries) {
      if (!visCovered.has(r.day) && r.uv > 0) {
        const rawRow = dailyMap.get(r.day) || {};
        periodUv += Number(r.uv || 0);
        devDesktop += Number(rawRow.desktop_uv || 0);
        devMobile += Number(rawRow.mobile_uv || 0);
        devTablet += Number(rawRow.tablet_uv || 0);
      }
    }
    let prevPeriodUv = Number(prevPeriodVis.uv || 0);
    for (let i = days - 1; i >= 0; i--) {
      const d = shiftDayKey(prevEndDay, -i);
      if (!prevVisCovered.has(d)) {
        prevPeriodUv += Number(dailyMap.get(d)?.uv || 0);
      }
    }

    const wau = Number(Q.activeUserDistinct.get(shiftDayKey(today, -6), today)?.n || 0);
    const mau = Number(Q.activeUserDistinct.get(shiftDayKey(today, -29), today)?.n || 0);
    const todayDau = Number(todayDauRow.dau || 0);
    const yesterdayDau = Number(yestDauRow.dau || 0);
    const stickiness = mau > 0 ? +((todayDau * 100) / mau).toFixed(1) : 0;

    // 3. 24 小时分时段分布（今日 + 所选周期均值）
    const hourlyRows = Q.hourlyRange.all(startDay, today);
    const hourlyToday = Array.from({ length: 24 }, (_, h) => ({
      hour: h, label: `${String(h).padStart(2, '0')}:00`, pv: 0, activeUv: 0, peakOnline: 0, avgOnline: 0, clicks: 0, onlineSec: 0,
    }));
    const hourlyAgg = Array.from({ length: 24 }, (_, h) => ({
      hour: h, label: `${String(h).padStart(2, '0')}:00`, pv: 0, activeUv: 0, peakOnline: 0, avgOnlineSum: 0, samples: 0, clicks: 0, onlineSec: 0,
    }));
    for (const r of hourlyRows) {
      const h = Number(r.hour);
      if (h < 0 || h > 23) continue;
      const avg = r.samples > 0 ? +(r.avg_online_sum / r.samples).toFixed(1) : r.peak_online;
      if (r.day === today) {
        hourlyToday[h] = {
          hour: h,
          label: `${String(h).padStart(2, '0')}:00`,
          pv: Number(r.pv || 0),
          activeUv: Number(r.active_uv || 0),
          peakOnline: Number(r.peak_online || 0),
          avgOnline: avg,
          clicks: Number(r.clicks || 0),
          onlineSec: Number(r.online_sec || 0),
        };
      }
      const a = hourlyAgg[h];
      a.pv += Number(r.pv || 0);
      a.activeUv += Number(r.active_uv || 0);
      if (Number(r.peak_online || 0) > a.peakOnline) a.peakOnline = Number(r.peak_online || 0);
      a.avgOnlineSum += Number(r.avg_online_sum || 0);
      a.samples += Number(r.samples || 0);
      a.clicks += Number(r.clicks || 0);
      a.onlineSec += Number(r.online_sec || 0);
    }
    const curH = bjtHour(now);
    if (live.total > hourlyToday[curH].peakOnline) {
      hourlyToday[curH].peakOnline = live.total;
      if (hourlyToday[curH].avgOnline === 0) hourlyToday[curH].avgOnline = live.total;
    }
    if (live.total > hourlyAgg[curH].peakOnline) hourlyAgg[curH].peakOnline = live.total;
    const hourlyPeriodAvg = hourlyAgg.map((a) => ({
      hour: a.hour,
      label: a.label,
      pv: +(a.pv / days).toFixed(1),
      activeUv: +(a.activeUv / days).toFixed(1),
      peakOnline: a.peakOnline,
      avgOnline: a.samples > 0 ? +(a.avgOnlineSum / a.samples).toFixed(1) : a.peakOnline,
      clicks: +(a.clicks / days).toFixed(1),
      onlineSec: Math.round(a.onlineSec / days),
    }));

    // 4. 在线时长区间分布 + 端型分布
    const durMap = new Map(Q.durationRange.all(startDay, today).map((r) => [r.bucket, r]));
    let totalSessions = 0;
    let totalSessionSec = 0;
    for (const r of durMap.values()) {
      totalSessions += Number(r.cnt || 0);
      totalSessionSec += Number(r.total_sec || 0);
    }
    const durationDist = DURATION_BUCKETS.map((b) => {
      const r = durMap.get(b.key);
      const count = Number(r?.cnt || 0);
      const totalSec = Number(r?.total_sec || 0);
      return {
        key: b.key,
        label: b.label,
        count,
        totalSec,
        pct: totalSessions > 0 ? +((count * 100) / totalSessions).toFixed(1) : 0,
      };
    });
    const avgSessionSec = totalSessions > 0 ? Math.round(totalSessionSec / totalSessions) : 0;

    const devSum = devDesktop + devMobile + devTablet;
    const deviceDist = [
      { key: 'desktop', label: '桌面端 (PC/Mac)', count: devDesktop, pct: devSum > 0 ? +((devDesktop * 100) / devSum).toFixed(1) : 0 },
      { key: 'mobile',  label: '手机移动端',      count: devMobile,  pct: devSum > 0 ? +((devMobile * 100) / devSum).toFixed(1) : 0 },
      { key: 'tablet',  label: '平板端',          count: devTablet,  pct: devSum > 0 ? +((devTablet * 100) / devSum).toFixed(1) : 0 },
    ];

    // 5. 用户留存率队列矩阵（严格排除未满窗口期的队列，保证指标口径准确）
    const activeByUser = new Map();
    for (const r of Q.userActivitySince.all(regSinceDay)) {
      let s = activeByUser.get(r.user_id);
      if (!s) { s = new Set(); activeByUser.set(r.user_id, s); }
      s.add(r.day);
    }

    const retentionSummary = {};
    for (const off of RETENTION_OFFSETS) {
      let cohortTotal = 0;
      let retainedTotal = 0;
      let daysCount = 0;
      const lookback = Math.min(regLookbackDays, Math.max(days, 14) + off);
      for (let i = off; i <= lookback; i++) {
        const cDay = shiftDayKey(today, -i);
        const targetDay = shiftDayKey(cDay, off);
        if (targetDay > today) continue;
        const usersSet = cohortUsers.get(cDay);
        if (!usersSet || !usersSet.size) continue;
        cohortTotal += usersSet.size;
        daysCount++;
        for (const uid of usersSet) {
          if (activeByUser.get(uid)?.has(targetDay)) retainedTotal++;
        }
      }
      retentionSummary[off] = {
        offset: off,
        cohort: cohortTotal,
        retained: retainedTotal,
        daysCount,
        rate: cohortTotal > 0 ? +((retainedTotal * 100) / cohortTotal).toFixed(1) : null,
      };
    }

    const matrixDays = Math.min(Math.max(days, 14), 14);
    const cohorts = [];
    for (let i = 0; i < matrixDays; i++) {
      const cDay = shiftDayKey(today, -i);
      const usersSet = cohortUsers.get(cDay);
      const reg = usersSet ? usersSet.size : 0;
      const cells = {};
      for (const off of RETENTION_OFFSETS) {
        const targetDay = shiftDayKey(cDay, off);
        if (targetDay > today) {
          cells[off] = { matured: false, retained: 0, rate: null };
        } else {
          let retained = 0;
          if (usersSet && reg > 0) {
            for (const uid of usersSet) {
              if (activeByUser.get(uid)?.has(targetDay)) retained++;
            }
          }
          cells[off] = {
            matured: true,
            retained,
            rate: reg > 0 ? +((retained * 100) / reg).toFixed(1) : null,
          };
        }
      }
      cohorts.push({ day: cDay, label: cDay.slice(5), reg, cells });
    }

    // 6. 功能点击量排行
    const featClicksRows = Q.featureRange.all(startDay, today);
    const featTodayMap = new Map(Q.featureToday.all(today).map((r) => [r.feature, Number(r.clicks || 0)]));
    const featUvMap = new Map(Q.featureUniqPeriod.all(startDay, today).map((r) => [r.feature, Number(r.uv || 0)]));
    const featClicksMap = new Map(featClicksRows.map((r) => [r.feature, Number(r.clicks || 0)]));
    let totalFeatureClicks = 0;
    for (const v of featClicksMap.values()) totalFeatureClicks += v;

    const featureItems = Object.entries(FEATURE_CATALOG)
      .map(([key, meta]) => {
        const clicks = featClicksMap.get(key) || 0;
        const uv = featUvMap.get(key) || 0;
        const todayClicks = featTodayMap.get(key) || 0;
        return {
          key,
          label: meta.label,
          cat: meta.cat,
          clicks,
          uv,
          todayClicks,
          clicksPerUser: uv > 0 ? +(clicks / uv).toFixed(1) : 0,
          sharePct: totalFeatureClicks > 0 ? +((clicks * 100) / totalFeatureClicks).toFixed(1) : 0,
        };
      })
      .sort((a, b) => (b.clicks - a.clicks) || (b.uv - a.uv) || a.key.localeCompare(b.key));

    // 7. 用户大盘存量指标
    const uTot = Q.userTotals.get() || {};
    const totalUsers = Number(uTot.total || 0);
    const studentUsers = Number(uTot.students || 0);
    const alumniUsers = Number(uTot.alumni || 0);
    const verifiedUsers = studentUsers + alumniUsers;
    const emailBoundUsers = Number(uTot.email_bound || 0);
    const bannedUsers = Number(uTot.banned || 0);

    const todayPv = Number(todayRow.pv || 0);
    const yesterdayPv = Number(yestRow.pv || 0);
    const todayUv = Number(todayRow.uv || 0);
    const yesterdayUv = Number(yestRow.uv || 0);
    const todayReg = regCountByDay.get(today) || 0;
    const yesterdayReg = regCountByDay.get(yesterday) || 0;
    const todayOnlineSec = Math.max(Number(todayRow.online_sec || 0), Number(todayDauRow.online_sec || 0));
    const avgDailyUserSec = Math.round(todayOnlineSec / Math.max(todayUv, todayDau, 1));
    const todayClicks = clickMap.get(today) || 0;
    const trackingSince = Q.getMeta.get('analytics_tracking_since')?.val || today;
    let trackedPeriodReg = 0;
    for (const r of dailySeries) {
      if (r.day >= trackingSince || r.uv > 0) trackedPeriodReg += Number(r.reg || 0);
    }
    const regConversionRate = periodUv > 0 ? +((Math.min(trackedPeriodReg, periodUv) * 100) / periodUv).toFixed(1) : 0;

    return {
      meta: {
        generatedAt: now,
        today,
        startDay,
        days,
        trackingSince,
        uptimeSec: Math.round((now - bootAt) / 1000),
        rssMB: Math.round(process.memoryUsage().rss / 1048576),
      },
      realtime: {
        ...live,
        todayPeak,
        todayPeakAt,
        periodPeak,
        recentSeries,
      },
      summary: {
        todayPv,
        yesterdayPv,
        periodPv,
        prevPeriodPv,
        todayUv,
        yesterdayUv,
        periodUv,
        prevPeriodUv,
        todayLoginUv: Number(todayRow.login_uv || 0),
        todayGuestUv: Number(todayRow.guest_uv || 0),
        todayReg,
        yesterdayReg,
        periodReg,
        prevPeriodReg,
        totalUsers,
        verifiedUsers,
        studentUsers,
        alumniUsers,
        verifiedRate: totalUsers > 0 ? +((verifiedUsers * 100) / totalUsers).toFixed(1) : 0,
        emailBoundUsers,
        emailBoundRate: totalUsers > 0 ? +((emailBoundUsers * 100) / totalUsers).toFixed(1) : 0,
        bannedUsers,
        todayDau,
        yesterdayDau,
        wau,
        mau,
        stickiness,
        todayOnlineSec,
        periodOnlineSec,
        avgDailyUserSec,
        avgSessionSec,
        totalSessions,
        todayClicks,
        periodClicks,
        prevPeriodClicks,
        regConversionRate,
        d1Retention: retentionSummary[1],
        d3Retention: retentionSummary[3],
        d7Retention: retentionSummary[7],
        d14Retention: retentionSummary[14],
        d30Retention: retentionSummary[30],
      },
      dailySeries,
      hourlyToday,
      hourlyPeriodAvg,
      durationDist,
      deviceDist,
      retention: {
        offsets: RETENTION_OFFSETS,
        summary: retentionSummary,
        cohorts,
      },
      features: {
        categories: FEATURE_CATEGORIES,
        totalClicks: totalFeatureClicks,
        items: featureItems,
      },
    };
  }

  function buildCsvReport(days = 14) {
    const d = getDashboard({ days });
    const lines = [];
    lines.push(['hibuaa · 运营数据报表', `统计范围: ${d.meta.startDay} ~ ${d.meta.today} (${d.meta.days}天)`, `导出时间(北京时间): ${bjtDayKey(d.meta.generatedAt)} ${String(bjtHour(d.meta.generatedAt)).padStart(2, '0')}:00`].map(csvCell).join(','));
    lines.push('');

    lines.push('【一、每日趋势明细】');
    lines.push(['日期', '访问量(PV)', '独立访客(UV)', '登录访客', '游客访客', '活跃注册用户(DAU)', '新增注册', '最高同时在线', '累计在线时长(秒)', '人均在线时长(秒)', '功能点击量'].map(csvCell).join(','));
    for (const r of d.dailySeries) {
      lines.push([r.day, r.pv, r.uv, r.loginUv, r.guestUv, r.dau, r.reg, r.peakOnline, r.onlineSec, r.avgUserSec, r.clicks].map(csvCell).join(','));
    }
    lines.push('');

    lines.push('【二、24小时活跃与在线时段分布（今日 vs 周期日均）】');
    lines.push(['时段', '今日PV', '今日活跃UV', '今日峰值在线', '周期日均PV', '周期日均活跃UV', '周期峰值在线', '周期日均在线均值'].map(csvCell).join(','));
    for (let h = 0; h < 24; h++) {
      const t = d.hourlyToday[h];
      const a = d.hourlyPeriodAvg[h];
      lines.push([t.label, t.pv, t.activeUv, t.peakOnline, a.pv, a.activeUv, a.peakOnline, a.avgOnline].map(csvCell).join(','));
    }
    lines.push('');

    lines.push('【三、单次在线时长区间分布】');
    lines.push(['时长区间', '会话数', '占比(%)', '累计秒数'].map(csvCell).join(','));
    for (const b of d.durationDist) {
      lines.push([b.label, b.count, b.pct, b.totalSec].map(csvCell).join(','));
    }
    lines.push('');

    lines.push('【四、用户留存率队列矩阵】');
    lines.push(['注册日期', '新增注册', ...d.retention.offsets.map((o) => `D${o}留存率(%)`)].map(csvCell).join(','));
    for (const c of d.retention.cohorts) {
      lines.push([
        c.day,
        c.reg,
        ...d.retention.offsets.map((o) => {
          const cell = c.cells[o];
          return (!cell || !cell.matured || cell.rate == null) ? '-' : `${cell.rate}% (${cell.retained}/${c.reg})`;
        }),
      ].map(csvCell).join(','));
    }
    lines.push('');

    lines.push('【五、功能点击量排行】');
    lines.push(['功能标识', '功能名称', '分类', '周期总点击(PV)', '周期使用人数(UV)', '人均点击', '占比(%)', '今日点击'].map(csvCell).join(','));
    const catMap = new Map(FEATURE_CATEGORIES.map((c) => [c.id, c.label]));
    for (const f of d.features.items) {
      lines.push([f.key, f.label, catMap.get(f.cat) || f.cat, f.clicks, f.uv, f.clicksPerUser, f.sharePct, f.todayClicks].map(csvCell).join(','));
    }
    return '\ufeff' + lines.join('\r\n');
  }

  function buildFeishuSummaryFields(days = 7) {
    const d = getDashboard({ days });
    const s = d.summary;
    const rt = d.realtime;
    const topFeats = d.features.items.filter((x) => x.clicks > 0).slice(0, 5);
    const fmtRet = (r) => (r && r.rate != null ? `${r.rate}% (${r.retained}/${r.cohort})` : '暂无满期数据');
    const lines = [
      `**统计基准**：北京时间 ${d.meta.today}（实时在线 **${rt.total}** 人 · 今日峰值 **${rt.todayPeak}** 人）`,
      `**访问量**：今日 PV **${s.todayPv}** / UV **${s.todayUv}**（昨日 ${s.yesterdayPv}/${s.yesterdayUv}）｜近${days}天 PV **${s.periodPv}** / UV **${s.periodUv}**`,
      `**注册与存量**：今日新增 **${s.todayReg}** 人（昨日 ${s.yesterdayReg}）｜累计注册 **${s.totalUsers}** 人（北航认证 ${s.verifiedRate}% · 邮箱绑定 ${s.emailBoundRate}%）`,
      `**活跃与时长**：DAU **${s.todayDau}** / WAU **${s.wau}** / MAU **${s.mau}**（粘性 ${s.stickiness}%）｜平均单次在线 **${fmtDurationCn(s.avgSessionSec)}**`,
      `**留存率**：次日 D1 **${fmtRet(s.d1Retention)}** ｜ 3日 D3 **${fmtRet(s.d3Retention)}** ｜ 7日 D7 **${fmtRet(s.d7Retention)}**`,
      topFeats.length
        ? `**近${days}天热门功能 TOP5**：${topFeats.map((f, i) => `${i + 1}.${f.label}(${f.clicks})`).join(' · ')}`
        : '**功能点击量**：开始采集中',
    ];
    return {
      title: `📊 hibuaa · 运营数据日报（${d.meta.today}）`,
      template: 'wathet',
      fields: [{ content: lines.join('\n') }],
      note: `服务器内存 ${d.meta.rssMB}MB · 运行 ${fmtDurationCn(d.meta.uptimeSec)} · 点击下方按钮进入后台查看完整趋势图与留存矩阵`,
    };
  }

  return {
    FEATURE_CATALOG,
    FEATURE_CATEGORIES,
    bjtDayKey,
    bjtHour,
    recordVisit,
    recordFeature,
    recordActiveUser,
    recordWsConnect,
    recordWsDisconnect,
    flushNow,
    sampleOnlineTick,
    handleTrack,
    getDashboard,
    buildCsvReport,
    buildFeishuSummaryFields,
  };
}

module.exports = { createAnalytics, FEATURE_CATALOG, FEATURE_CATEGORIES, bjtDayKey, bjtHour };
