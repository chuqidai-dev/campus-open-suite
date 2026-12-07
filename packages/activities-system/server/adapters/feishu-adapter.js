// 飞书群机器人通知 + 加密签名手机审核工作台 + 肖肖学姐飞书多维表格知识库同步
// 密钥全部通过环境变量读取（仅放服务器 /opt/campus/campus.env，绝不写进代码或日志）：
//   FEISHU_WEBHOOK_URL     飞书群自定义机器人 Webhook 地址
//   FEISHU_WEBHOOK_SECRET  （可选）飞书机器人安全设置签名校验密钥
//   FEISHU_ADMIN_SECRET    审核直链 HMAC-SHA256 签名密钥（至少 16 字节随机串）
//   PUBLIC_BASE_URL        公网访问基址，如 http://127.0.0.1
//   FEISHU_APP_ID          （可选）飞书自建应用 App ID（用于读取飞书多维表格知识库）
//   FEISHU_APP_SECRET      （可选）飞书自建应用 App Secret
//   FEISHU_KB_APP_TOKEN    （可选）飞书多维表格 app_token
//   FEISHU_KB_TABLE_ID     （可选）飞书多维表格 table_id
//   FEISHU_KB_CACHE_SEC    （可选）多维表格缓存秒数，默认 180 秒
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createNpcDialoguesApi } = require('../../../avatar-studio/server/npc-dialogues');
const { createXiaoxiaoMemory } = require('../../../community-system/server/xiaoxiao-memory');
// Optional private CI/ops hooks are intentionally decoupled from the open-source core;
// pass custom queue adapters or mount your own webhook worker externally.
const _noopQueue = () => new Proxy({}, { get: (_t, prop) => (prop === 'then' ? undefined : () => ({ ok: false, disabled: true, items: [] })) });
const createBugAiQueue = () => _noopQueue();
const createReleaseQueue = () => _noopQueue();
const { detectAttackPayload, detectAttackInFields } = require('../../../community-system/server/content-filter');

const BUG_MEDIA_NAME_RE = /^bug_[0-9a-f]{24}\.(jpg|png|webp)$/;
const MAT_MEDIA_NAME_RE = /^mat_[0-9a-f]{24}\.(jpg|png|webp)$/;
const BUG_MIME_BY_EXT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const BUG_CATEGORIES = new Set(['提交BUG', '提交建议', '画面/穿模', '操作/卡顿', '联机/载具', '虚拟社区', '其他']);
function isProbePayload(str, mode = 'strict') {
  return !!detectAttackPayload(str, { mode });
}

const EVENT_VENUE_PRESETS = [
  { id: 'zhixingNorth', campus: 'xueyuanlu', venue: '知行北楼',       lx: 72,   lz: -272, tpKey: 'zhixing' },
  { id: 'zhixing',      campus: 'xueyuanlu', venue: '知行楼',         lx: 78,   lz: -254, tpKey: 'zhixing' },
  { id: 'newMain',      campus: 'xueyuanlu', venue: '新主楼',         lx: 373,  lz: -8,   tpKey: 'newMain' },
  { id: 'oldMain',      campus: 'xueyuanlu', venue: '老主楼',         lx: 326,  lz: -412, tpKey: 'oldMain' },
  { id: 'library',      campus: 'xueyuanlu', venue: '图书馆',         lx: 180,  lz: -410, tpKey: 'library' },
  { id: 'sunriseHall',  campus: 'xueyuanlu', venue: '晨兴音乐厅',     lx: 382,  lz: -168, tpKey: 'sunriseHall' },
  { id: 'museum',       campus: 'xueyuanlu', venue: '航空航天博物馆', lx: 312,  lz: -232, tpKey: 'museum' },
  { id: 'gymFront',     campus: 'xueyuanlu', venue: '体育馆',         lx: 206,  lz: -42,  tpKey: 'gymFront' },
  { id: 'playground',   campus: 'xueyuanlu', venue: '体育场',         lx: -46,  lz: -12,  tpKey: 'playground' },
  { id: 'greenGarden',  campus: 'xueyuanlu', venue: '绿园',           lx: -54,  lz: -412, tpKey: 'greenGarden' },
  { id: 'haitangCafe',  campus: 'xueyuanlu', venue: '海棠咖啡厅',     lx: 266,  lz: -238, tpKey: 'haitangGarden' },
  { id: 'ruxin',        campus: 'xueyuanlu', venue: '如心楼',         lx: 208,  lz: -152, tpKey: 'ruxin' },
  { id: 'yifuHall',     campus: 'xueyuanlu', venue: '逸夫馆',         lx: 256,  lz: -182, tpKey: 'yifuHall' },
  { id: 'bldg6',        campus: 'xueyuanlu', venue: '六号楼',         lx: 174,  lz: -256, tpKey: 'library' },
  { id: 'bldg5',        campus: 'xueyuanlu', venue: '五号楼',         lx: 174,  lz: -508, tpKey: 'building5' },
  { id: 'northCanteen', campus: 'xueyuanlu', venue: '新北食堂',       lx: -114, lz: -572, tpKey: 'northCanteen' },
  { id: 'southCanteen', campus: 'xueyuanlu', venue: '学二食堂',       lx: 78,   lz: -195, tpKey: 'southCanteen' },
  { id: 'heyi',         campus: 'xueyuanlu', venue: '合一楼',         lx: -114, lz: -225, tpKey: 'heyiEast' },
  { id: 'shahe',        campus: 'shahe',     venue: '沙河校区',       lx: null, lz: null, tpKey: null },
];

function extractFeishuFieldText(val) {
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val
      .map((item) => {
        if (item == null) return '';
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        if (typeof item === 'object') return item.text || item.name || item.link || '';
        return '';
      })
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.value)) return extractFeishuFieldText(val.value);
    return String(val.text || val.name || val.link || '').trim();
  }
  return '';
}

function parseBitableRecord(rec) {
  const fields = (rec && rec.fields && typeof rec.fields === 'object') ? rec.fields : {};
  const entries = Object.entries(fields)
    .map(([k, v]) => [String(k).trim(), extractFeishuFieldText(v)])
    .filter(([, v]) => Boolean(v));
  if (!entries.length) return null;

  const pick = (patterns) => {
    for (const [k, v] of entries) {
      const kl = k.toLowerCase();
      if (patterns.some((p) => kl === p || kl.includes(p))) return { key: k, val: v };
    }
    return null;
  };

  const statusHit = pick(['状态', '启用', 'status', 'enabled', 'active']);
  if (statusHit && /^(停用|禁用|关闭|下线|隐藏|否|false|0|off|disabled)$/i.test(statusHit.val)) {
    return null;
  }

  const catHit = pick(['分类', '类别', '模块', 'category', 'type', '板块']);
  const titleHit = pick(['问题', '标题', '主题', '名称', '词条', 'question', 'title', 'topic', 'name']);
  const ansHit = pick(['回答', '内容', '答案', '详情', '说明', '介绍', '攻略', 'answer', 'content', 'detail', 'desc']);
  const tagHit = pick(['标签', '关键词', 'tag', 'keyword']);

  const usedKeys = new Set([statusHit?.key, catHit?.key, titleHit?.key, ansHit?.key, tagHit?.key].filter(Boolean));
  const extraParts = entries
    .filter(([k]) => !usedKeys.has(k))
    .map(([k, v]) => `${k}：${v}`);

  const title = titleHit ? titleHit.val : (entries[0] ? entries[0][1] : '');
  const contentParts = [];
  if (ansHit && ansHit.val !== title) contentParts.push(ansHit.val);
  if (extraParts.length) contentParts.push(extraParts.join('；'));
  const content = contentParts.join('\n') || (entries[1] ? entries[1][1] : title);
  if (!title && !content) return null;

  return {
    id: `fs_${rec.record_id || crypto.randomBytes(6).toString('hex')}`,
    source: 'feishu',
    category: (catHit ? catHit.val : '校园知识').slice(0, 30),
    title: title.slice(0, 120),
    content: content.slice(0, 1200),
    tags: (tagHit ? tagHit.val : '').slice(0, 120),
  };
}

function tokenizeQuery(str) {
  const s = String(str || '').toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]+/g, ' ').trim();
  if (!s) return [];
  const tokens = new Set();
  for (const seg of s.split(/\s+/)) {
    if (!seg) continue;
    if (/^[a-z0-9]+$/.test(seg)) {
      if (seg.length >= 2) tokens.add(seg);
    } else {
      if (seg.length <= 4) tokens.add(seg);
      for (let i = 0; i < seg.length - 1; i++) {
        tokens.add(seg.slice(i, i + 2));
      }
      if (seg.length === 1) tokens.add(seg);
    }
  }
  return Array.from(tokens).slice(0, 36);
}

function createFeishuBridge({ db, dbPath, ipOf, cleanText, badWord, moderateText, moderateImage, moderateLlmQuery, moderateLlmResponse, json, fail, readBody, getDeps }) {
  const dbBaseDir = dbPath ? path.dirname(dbPath) : path.join(__dirname, '..', 'db');
  const bugUploadsDir = path.join(dbBaseDir, 'bug_uploads');
  const materialUploadsDir = path.join(dbBaseDir, 'material_uploads');
  fs.mkdirSync(bugUploadsDir, { recursive: true });
  fs.mkdirSync(materialUploadsDir, { recursive: true });
  const webhookUrl = () => String(process.env.FEISHU_WEBHOOK_URL || '').trim();
  const webhookSecret = () => String(process.env.FEISHU_WEBHOOK_SECRET || '').trim();
  const baseUrl = () => String(process.env.PUBLIC_BASE_URL || 'http://127.0.0.1').trim().replace(/\/+$/, '');
  const kbCfg = () => ({
    appId: String(process.env.FEISHU_APP_ID || '').trim(),
    appSecret: String(process.env.FEISHU_APP_SECRET || '').trim(),
    appToken: String(process.env.FEISHU_KB_APP_TOKEN || '').trim(),
    tableId: String(process.env.FEISHU_KB_TABLE_ID || '').trim(),
    cacheMs: Math.max(30, Number(process.env.FEISHU_KB_CACHE_SEC) || 180) * 1000,
  });

  // 自动确保签发审核直链的密钥存在（优先读 FEISHU_ADMIN_SECRET，否则持久化生成进 app_meta）
  db.exec(`
CREATE TABLE IF NOT EXISTS app_meta(key TEXT PRIMARY KEY, val TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS xiaoxiao_kb(
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL DEFAULT '校园常识',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS xiaoxiao_usage(
  day TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  cnt INTEGER NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, user_id)
);
CREATE INDEX IF NOT EXISTS xiaoxiao_usage_day ON xiaoxiao_usage(day);
CREATE TABLE IF NOT EXISTS bug_reports(
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  submitter_name TEXT NOT NULL DEFAULT '访客',
  submitter_gid TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '其他',
  content TEXT NOT NULL,
  images TEXT NOT NULL DEFAULT '[]',
  meta TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open',
  admin_note TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bug_reports_status ON bug_reports(status, created DESC);
CREATE INDEX IF NOT EXISTS bug_reports_user ON bug_reports(user_id, created DESC);
CREATE TABLE IF NOT EXISTS bug_replies(
  id INTEGER PRIMARY KEY,
  bug_id INTEGER NOT NULL REFERENCES bug_reports(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT '官方运维',
  content TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bug_replies_bug ON bug_replies(bug_id, created ASC);
CREATE TABLE IF NOT EXISTS material_submissions(
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  submitter_name TEXT NOT NULL DEFAULT '访客',
  submitter_gid TEXT NOT NULL DEFAULT '',
  zone TEXT NOT NULL DEFAULT '',
  pos_x REAL,
  pos_y REAL,
  pos_z REAL,
  yaw REAL,
  description TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT NOT NULL DEFAULT '',
  reviewer_name TEXT NOT NULL DEFAULT '',
  reviewed_at INTEGER NOT NULL DEFAULT 0,
  reply_read_at INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  receipt_token TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS material_submissions_status ON material_submissions(status, created DESC);
CREATE INDEX IF NOT EXISTS material_submissions_user ON material_submissions(user_id, created DESC);
CREATE TABLE IF NOT EXISTS violation_reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL DEFAULT 0,
  reporter_name TEXT NOT NULL DEFAULT '',
  reporter_gid TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'chat',
  target_name TEXT NOT NULL DEFAULT '',
  target_user_id INTEGER NOT NULL DEFAULT 0,
  evidence TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  campus TEXT NOT NULL DEFAULT 'xueyuanlu',
  incident_key TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  rewarded INTEGER NOT NULL DEFAULT 0,
  admin_note TEXT NOT NULL DEFAULT '',
  reviewer_name TEXT NOT NULL DEFAULT '',
  reviewed_at INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS violation_reports_status ON violation_reports(status, created DESC);
CREATE INDEX IF NOT EXISTS violation_reports_user ON violation_reports(reporter_id, created DESC);
CREATE INDEX IF NOT EXISTS violation_reports_incident ON violation_reports(incident_key, status);`);

  // 无损增量补齐 BUG 回执令牌、回复已读时间戳与采纳发奖标记列（兼容历史老表）
  for (const [col, def] of [
    ['receipt_token', "TEXT NOT NULL DEFAULT ''"],
    ['replied_at', 'INTEGER NOT NULL DEFAULT 0'],
    ['reply_read_at', 'INTEGER NOT NULL DEFAULT 0'],
    ['rewarded_bounce', 'INTEGER NOT NULL DEFAULT 0'],
    ['rewarded_point', 'INTEGER NOT NULL DEFAULT 0'],
    ['plan_module_id', "TEXT NOT NULL DEFAULT ''"],
    ['plan_task_id', 'INTEGER NOT NULL DEFAULT 0'],
  ]) {
    if (!db.prepare("SELECT 1 FROM pragma_table_info('bug_reports') WHERE name = ?").get(col)) {
      db.exec('ALTER TABLE bug_reports ADD COLUMN ' + col + ' ' + def);
    }
  }
  for (const [col, def] of [
    ['rewarded_bounce', 'INTEGER NOT NULL DEFAULT 0'],
    ['rewarded_point', 'INTEGER NOT NULL DEFAULT 0'],
    ['plan_module_id', "TEXT NOT NULL DEFAULT ''"],
    ['plan_task_id', 'INTEGER NOT NULL DEFAULT 0'],
  ]) {
    if (!db.prepare("SELECT 1 FROM pragma_table_info('material_submissions') WHERE name = ?").get(col)) {
      db.exec('ALTER TABLE material_submissions ADD COLUMN ' + col + ' ' + def);
    }
  }

  const Q = {
    getMeta: db.prepare('SELECT val FROM app_meta WHERE key = ?'),
    setMeta: db.prepare('INSERT OR REPLACE INTO app_meta(key, val) VALUES(?, ?)'),
    listLocalKb: db.prepare('SELECT * FROM xiaoxiao_kb ORDER BY updated DESC, id DESC LIMIT 300'),
    addLocalKb: db.prepare('INSERT INTO xiaoxiao_kb(category, title, content, tags, updated) VALUES(?, ?, ?, ?, ?)'),
    delLocalKb: db.prepare('DELETE FROM xiaoxiao_kb WHERE id = ?'),
    getUserUsage: db.prepare('SELECT cnt, tokens, last_at FROM xiaoxiao_usage WHERE day = ? AND user_id = ?'),
    getDayGlobalUsage: db.prepare('SELECT COALESCE(SUM(cnt), 0) AS cnt, COALESCE(SUM(tokens), 0) AS tokens, COUNT(*) AS users FROM xiaoxiao_usage WHERE day = ?'),
    bumpUserUsage: db.prepare(`INSERT INTO xiaoxiao_usage(day, user_id, cnt, tokens, last_at) VALUES(?, ?, 1, ?, ?)
      ON CONFLICT(day, user_id) DO UPDATE SET cnt = cnt + 1, tokens = tokens + excluded.tokens, last_at = excluded.last_at`),
    addBug: db.prepare(`INSERT INTO bug_reports
      (user_id, submitter_name, submitter_gid, contact, category, content, images, meta, status, admin_note, ip, receipt_token, created, updated)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?, ?, ?)`),
    bugById: db.prepare('SELECT * FROM bug_reports WHERE id = ?'),
    listBugs: db.prepare("SELECT * FROM bug_reports ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, created DESC, id DESC LIMIT 200"),
    listUserBugs: db.prepare('SELECT * FROM bug_reports WHERE user_id = ? ORDER BY created DESC, id DESC LIMIT 40'),
    countOpenBugs: db.prepare("SELECT COUNT(*) n FROM bug_reports WHERE status = 'open'"),
    updateBug: db.prepare('UPDATE bug_reports SET status = ?, admin_note = ?, updated = ? WHERE id = ?'),
    setBugRewardBounce: db.prepare('UPDATE bug_reports SET rewarded_bounce = 1, updated = ? WHERE id = ?'),
    setBugRewardPoint: db.prepare('UPDATE bug_reports SET rewarded_point = 1, updated = ? WHERE id = ?'),
    setBugPlan: db.prepare("UPDATE bug_reports SET plan_module_id = ?, plan_task_id = ?, status = CASE WHEN status = 'open' THEN 'todo' ELSE status END, updated = ? WHERE id = ?"),
    delBug: db.prepare('DELETE FROM bug_reports WHERE id = ?'),
    listBugRepliesByBug: db.prepare('SELECT id, bug_id, author_name, content, created FROM bug_replies WHERE bug_id = ? ORDER BY created ASC, id ASC'),
    listRecentBugReplies: db.prepare('SELECT id, bug_id, author_name, content, created FROM bug_replies ORDER BY created ASC, id ASC'),
    addBugReply: db.prepare('INSERT INTO bug_replies(bug_id, author_name, content, created) VALUES(?, ?, ?, ?)'),
    delBugReply: db.prepare('DELETE FROM bug_replies WHERE id = ? AND bug_id = ?'),
    maxBugReplyTime: db.prepare('SELECT COALESCE(MAX(created), 0) AS t FROM bug_replies WHERE bug_id = ?'),
    setBugReplied: db.prepare('UPDATE bug_reports SET replied_at = ?, updated = ? WHERE id = ?'),
    setBugRepliedWithStatus: db.prepare('UPDATE bug_reports SET status = ?, admin_note = ?, replied_at = ?, updated = ? WHERE id = ?'),
    markBugReplyRead: db.prepare('UPDATE bug_reports SET reply_read_at = MAX(reply_read_at, ?) WHERE id = ?'),
    addMaterial: db.prepare(`INSERT INTO material_submissions
      (user_id, submitter_name, submitter_gid, zone, pos_x, pos_y, pos_z, yaw, description, images, status, review_note, reviewer_name, reviewed_at, reply_read_at, ip, receipt_token, created, updated)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', 0, 0, ?, ?, ?, ?)`),
    materialById: db.prepare('SELECT * FROM material_submissions WHERE id = ?'),
    listMaterials: db.prepare("SELECT * FROM material_submissions ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, created DESC, id DESC LIMIT 200"),
    listUserMaterials: db.prepare('SELECT * FROM material_submissions WHERE user_id = ? ORDER BY created DESC, id DESC LIMIT 40'),
    countPendingMaterials: db.prepare("SELECT COUNT(*) n FROM material_submissions WHERE status = 'pending'"),
    countTotalMaterials: db.prepare('SELECT COUNT(*) n FROM material_submissions'),
    reviewMaterial: db.prepare('UPDATE material_submissions SET status = ?, review_note = ?, reviewer_name = ?, reviewed_at = ?, updated = ? WHERE id = ?'),
    setMaterialRewardBounce: db.prepare('UPDATE material_submissions SET rewarded_bounce = 1, updated = ? WHERE id = ?'),
    setMaterialRewardPoint: db.prepare('UPDATE material_submissions SET rewarded_point = 1, updated = ? WHERE id = ?'),
    setMaterialPlan: db.prepare("UPDATE material_submissions SET plan_module_id = ?, plan_task_id = ?, status = CASE WHEN status = 'pending' THEN 'todo' ELSE status END, updated = ? WHERE id = ?"),
    markMaterialRead: db.prepare('UPDATE material_submissions SET reply_read_at = MAX(reply_read_at, ?) WHERE id = ?'),
    delMaterial: db.prepare('DELETE FROM material_submissions WHERE id = ?'),
    addViolation: db.prepare(`INSERT INTO violation_reports
      (reporter_id, reporter_name, reporter_gid, category, target_name, target_user_id, evidence, images, campus, incident_key, status, rewarded, admin_note, reviewer_name, reviewed_at, ip, created, updated)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, '', '', 0, ?, ?, ?)`),
    violationById: db.prepare('SELECT * FROM violation_reports WHERE id = ?'),
    listViolations: db.prepare("SELECT * FROM violation_reports ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created DESC, id DESC LIMIT 200"),
    listUserViolations: db.prepare('SELECT * FROM violation_reports WHERE reporter_id = ? ORDER BY created DESC, id DESC LIMIT 50'),
    countPendingViolations: db.prepare("SELECT COUNT(*) n FROM violation_reports WHERE status = 'pending'"),
    findRewardedByIncident: db.prepare("SELECT id, reporter_name FROM violation_reports WHERE incident_key = ? AND rewarded = 1 LIMIT 1"),
    reviewViolation: db.prepare('UPDATE violation_reports SET status = ?, rewarded = ?, admin_note = ?, reviewer_name = ?, reviewed_at = ?, updated = ? WHERE id = ?'),
    delViolation: db.prepare('DELETE FROM violation_reports WHERE id = ?'),
  };

  const VIOLATION_CAT_LABELS = { chat: '违规发言', bad_id: '违规 ID', cheat: '游戏内作弊' };
  function buildViolationIncidentKey(category, targetUserId, targetName, evidence, createdMs) {
    const tKey = targetUserId > 0 ? `u:${targetUserId}` : `n:${String(targetName || '').trim().toLowerCase().slice(0, 32)}`;
    if (category === 'bad_id') {
      return `bad_id:${tKey}:${String(targetName || '').trim().toLowerCase().slice(0, 24)}`;
    }
    if (category === 'chat') {
      const normEv = String(evidence || '').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase().slice(0, 28);
      const bucket = Math.floor((Number(createdMs) || Date.now()) / (30 * 60 * 1000));
      return `chat:${tKey}:${normEv || bucket}`;
    }
    const bucket = Math.floor((Number(createdMs) || Date.now()) / (30 * 60 * 1000));
    return `cheat:${tKey}:${bucket}`;
  }
  function formatViolationRow(r) {
    let imgs = [];
    try { const arr = JSON.parse(r.images || '[]'); if (Array.isArray(arr)) imgs = arr.filter((x) => typeof x === 'string' && x); } catch {}
    const rewardedOwner = r.incident_key ? Q.findRewardedByIncident.get(r.incident_key) : null;
    return {
      id: r.id,
      reporterId: r.reporter_id,
      reporterName: r.reporter_name || '同学',
      reporterGid: r.reporter_gid || '',
      category: r.category || 'chat',
      categoryLabel: VIOLATION_CAT_LABELS[r.category] || '违规行为',
      targetName: r.target_name || '',
      targetUserId: r.target_user_id || 0,
      evidence: r.evidence || '',
      imageUrls: imgs.map((f) => `/api/violation-report/media/${r.id}/${f}`),
      campus: r.campus || 'xueyuanlu',
      incidentKey: r.incident_key || '',
      status: r.status || 'pending',
      rewarded: Number(r.rewarded) === 1,
      firstRewardedId: rewardedOwner ? rewardedOwner.id : 0,
      firstRewardedName: rewardedOwner ? rewardedOwner.reporter_name : '',
      adminNote: r.admin_note || '',
      reviewerName: r.reviewer_name || '',
      reviewedAt: r.reviewed_at || 0,
      created: r.created || 0,
    };
  }

  // BUG 提交限流：登录用户同 IP 10 分钟最多 6 条；未登录访客收紧为最多 2 条，防止刷爆飞书群与磁盘
  const bugSubmitHits = new Map();
  function bugSubmitLimited(ip, isGuest = false) {
    const key = String(ip || 'unknown');
    const now = Date.now();
    const list = (bugSubmitHits.get(key) || []).filter((t) => now - t < 600000);
    const limit = isGuest ? 2 : 6;
    if (list.length >= limit) return true;
    list.push(now);
    bugSubmitHits.set(key, list);
    if (bugSubmitHits.size > 4000) {
      for (const [k, v] of bugSubmitHits) {
        if (!v.some((t) => now - t < 600000)) bugSubmitHits.delete(k);
      }
    }
    return false;
  }

  function decodeBugImageDataUrl(raw) {
    const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(raw || '').trim());
    if (!m) return null;
    if (m[2].length > 2.2 * 1024 * 1024) return null;
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 24 || buf.length > 1.6 * 1024 * 1024) return null;
    let ext = null;
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      ext = 'jpg';
    } else if (buf.length >= 8 && buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
      ext = 'png';
    } else if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
      ext = 'webp';
    }
    if (!ext) return null;
    return { buf, ext };
  }

  function saveBugImage(rawDataUrl) {
    const decoded = decodeBugImageDataUrl(rawDataUrl);
    if (!decoded) return null;
    const fname = `bug_${crypto.randomBytes(12).toString('hex')}.${decoded.ext}`;
    fs.writeFileSync(path.join(bugUploadsDir, fname), decoded.buf);
    return { fname, buf: decoded.buf, ext: decoded.ext };
  }

  function safeParseBugImages(raw) {
    try {
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.filter((f) => typeof f === 'string' && BUG_MEDIA_NAME_RE.test(f)) : [];
    } catch {
      return [];
    }
  }

  function removeBugImageFiles(list) {
    for (const f of list || []) {
      if (f && BUG_MEDIA_NAME_RE.test(f)) {
        try { fs.unlinkSync(path.join(bugUploadsDir, f)); } catch {}
      }
    }
  }

  // 素材提交限流：登录用户同 IP 10 分钟最多 8 次；未登录访客最多 2 次
  const matSubmitHits = new Map();
  function materialSubmitLimited(ip, isGuest = false) {
    const key = String(ip || 'unknown');
    const now = Date.now();
    const list = (matSubmitHits.get(key) || []).filter((t) => now - t < 600000);
    const limit = isGuest ? 2 : 8;
    if (list.length >= limit) return true;
    list.push(now);
    matSubmitHits.set(key, list);
    if (matSubmitHits.size > 4000) {
      for (const [k, v] of matSubmitHits) {
        if (!v.some((t) => now - t < 600000)) matSubmitHits.delete(k);
      }
    }
    return false;
  }

  // 肖肖免费 AI 按 IP 每日硬上限（防止单 IP 批量注册小号刷光全校公共额度池）
  const xiaoxiaoIpDaily = new Map();
  function getXiaoxiaoIpDailyLimit() {
    return Math.max(10, Number(process.env.XIAOXIAO_DAILY_IP) || 25);
  }
  function isXiaoxiaoIpLimited(day, ip) {
    const key = `${day}|${String(ip || 'unknown')}`;
    return (xiaoxiaoIpDaily.get(key) || 0) >= getXiaoxiaoIpDailyLimit();
  }
  function bumpXiaoxiaoIpDaily(day, ip) {
    const key = `${day}|${String(ip || 'unknown')}`;
    xiaoxiaoIpDaily.set(key, (xiaoxiaoIpDaily.get(key) || 0) + 1);
    if (xiaoxiaoIpDaily.size > 6000) {
      for (const k of xiaoxiaoIpDaily.keys()) {
        if (!k.startsWith(day + '|')) xiaoxiaoIpDaily.delete(k);
      }
    }
  }

  function saveMaterialImage(rawDataUrl) {
    const decoded = decodeBugImageDataUrl(rawDataUrl);
    if (!decoded) return null;
    const fname = `mat_${crypto.randomBytes(12).toString('hex')}.${decoded.ext}`;
    fs.writeFileSync(path.join(materialUploadsDir, fname), decoded.buf);
    return { fname, buf: decoded.buf, ext: decoded.ext };
  }

  function safeParseMaterialImages(raw) {
    try {
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.filter((f) => typeof f === 'string' && MAT_MEDIA_NAME_RE.test(f)) : [];
    } catch {
      return [];
    }
  }

  function removeMaterialImageFiles(list) {
    for (const f of list || []) {
      if (f && MAT_MEDIA_NAME_RE.test(f)) {
        try { fs.unlinkSync(path.join(materialUploadsDir, f)); } catch {}
      }
    }
  }

  function formatMaterialRow(r) {
    const imgs = safeParseMaterialImages(r.images);
    return {
      id: r.id,
      userId: r.user_id || null,
      submitterName: r.submitter_name || '访客',
      submitterGid: r.submitter_gid || '',
      zone: r.zone || '',
      posX: r.pos_x != null ? Number(r.pos_x) : null,
      posY: r.pos_y != null ? Number(r.pos_y) : null,
      posZ: r.pos_z != null ? Number(r.pos_z) : null,
      yaw: r.yaw != null ? Number(r.yaw) : null,
      description: r.description || '',
      images: imgs,
      imageUrls: imgs.map((f) => `/api/feishu/material-media/${f}`),
      status: r.status || 'pending',
      rewardedBounce: Number(r.rewarded_bounce) === 1,
      rewardedPoint: Number(r.rewarded_point) === 1,
      planModuleId: r.plan_module_id || '',
      planTaskId: Number(r.plan_task_id || 0),
      reviewNote: r.review_note || '',
      reviewerName: r.reviewer_name || '',
      reviewedAt: Number(r.reviewed_at || 0),
      created: r.created,
      updated: r.updated,
    };
  }

  function formatUserMaterialRow(r, receiptParam = '') {
    const imgs = safeParseMaterialImages(r.images);
    const reviewedAt = Number(r.reviewed_at || 0);
    const replyReadAt = Number(r.reply_read_at || 0);
    const qs = receiptParam ? `?r=${encodeURIComponent(receiptParam)}` : '';
    return {
      id: r.id,
      kind: 'material',
      zone: r.zone || '',
      posX: r.pos_x != null ? Number(r.pos_x) : null,
      posY: r.pos_y != null ? Number(r.pos_y) : null,
      posZ: r.pos_z != null ? Number(r.pos_z) : null,
      description: r.description || '',
      status: r.status || 'pending',
      rewardedBounce: Number(r.rewarded_bounce) === 1,
      rewardedPoint: Number(r.rewarded_point) === 1,
      planModuleId: r.plan_module_id || '',
      planTaskId: Number(r.plan_task_id || 0),
      reviewNote: r.review_note || '',
      reviewerName: r.reviewer_name || '',
      reviewedAt,
      hasUnreadReply: reviewedAt > 0 && reviewedAt > replyReadAt && r.status !== 'pending',
      imageCount: imgs.length,
      imageUrls: imgs.map((f) => `/api/materials/media/${r.id}/${f}${qs}`),
      created: r.created,
      updated: r.updated,
    };
  }

  function collectOwnedMaterialRows(me, rawReceipts = []) {
    const byId = new Map();
    const receiptById = new Map();
    if (me && me.id) {
      for (const row of Q.listUserMaterials.all(me.id)) {
        byId.set(row.id, row);
      }
    }
    const list = Array.isArray(rawReceipts) ? rawReceipts.slice(0, 30) : [];
    for (const rec of list) {
      if (!rec || typeof rec !== 'object') continue;
      const mid = Number(rec.id);
      const tok = String(rec.token || '').trim();
      if (!Number.isInteger(mid) || mid <= 0 || !tok || tok.length > 64) continue;
      const row = byId.get(mid) || Q.materialById.get(mid);
      if (row && safeReceiptMatch(row.receipt_token, tok)) {
        byId.set(row.id, row);
        receiptById.set(row.id, tok);
      }
    }
    const rows = Array.from(byId.values())
      .sort((a, b) => (b.created - a.created) || (b.id - a.id))
      .slice(0, 40);
    return { rows, receiptById };
  }

  function safeReceiptMatch(stored, provided) {
    const a = String(stored || '').trim();
    const b = String(provided || '').trim();
    if (!a || !b || a.length !== b.length || b.length > 64) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
    } catch {
      return false;
    }
  }

  function formatBugReplyRow(rr) {
    return {
      id: rr.id,
      bugId: rr.bug_id,
      authorName: rr.author_name || '官方运维',
      content: rr.content || '',
      created: rr.created,
    };
  }

  function getBugRepliesMap() {
    const map = new Map();
    for (const rr of Q.listRecentBugReplies.all()) {
      let arr = map.get(rr.bug_id);
      if (!arr) { arr = []; map.set(rr.bug_id, arr); }
      arr.push(formatBugReplyRow(rr));
    }
    return map;
  }

  function formatBugReport(r, repliesList = null) {
    const imgs = safeParseBugImages(r.images);
    let meta = {};
    try { meta = JSON.parse(r.meta || '{}') || {}; } catch {}
    const replies = Array.isArray(repliesList)
      ? repliesList
      : Q.listBugRepliesByBug.all(r.id).map(formatBugReplyRow);
    return {
      id: r.id,
      userId: r.user_id || null,
      submitterName: r.submitter_name || '访客',
      submitterGid: r.submitter_gid || '',
      contact: r.contact || '',
      category: r.category || '其他',
      content: r.content || '',
      images: imgs,
      imageUrls: imgs.map((f) => `/api/feishu/bug-media/${f}`),
      meta,
      status: r.status || 'open',
      rewardedBounce: Number(r.rewarded_bounce) === 1,
      rewardedPoint: Number(r.rewarded_point) === 1,
      planModuleId: r.plan_module_id || '',
      planTaskId: Number(r.plan_task_id || 0),
      adminNote: r.admin_note || '',
      replies,
      repliedAt: Number(r.replied_at || 0),
      created: r.created,
      updated: r.updated,
    };
  }

  function formatUserBugReport(r, receiptParam = '') {
    const imgs = safeParseBugImages(r.images);
    const replies = Q.listBugRepliesByBug.all(r.id).map(formatBugReplyRow);
    const repliedAt = Number(r.replied_at || 0);
    const replyReadAt = Number(r.reply_read_at || 0);
    const qs = receiptParam ? `?r=${encodeURIComponent(receiptParam)}` : '';
    return {
      id: r.id,
      category: r.category || '其他',
      content: r.content || '',
      status: r.status || 'open',
      rewardedBounce: Number(r.rewarded_bounce) === 1,
      rewardedPoint: Number(r.rewarded_point) === 1,
      imageCount: imgs.length,
      imageUrls: imgs.map((f) => `/api/bug-report/media/${r.id}/${f}${qs}`),
      replies,
      repliedAt,
      hasUnreadReply: repliedAt > 0 && repliedAt > replyReadAt,
      created: r.created,
      updated: r.updated,
    };
  }

  function collectOwnedBugRows(me, rawReceipts = []) {
    const byId = new Map();
    const receiptById = new Map();
    if (me && me.id) {
      for (const row of Q.listUserBugs.all(me.id)) {
        byId.set(row.id, row);
      }
    }
    const list = Array.isArray(rawReceipts) ? rawReceipts.slice(0, 30) : [];
    for (const rec of list) {
      if (!rec || typeof rec !== 'object') continue;
      const bid = Number(rec.id);
      const tok = String(rec.token || '').trim();
      if (!Number.isInteger(bid) || bid <= 0 || !tok || tok.length > 64) continue;
      const row = byId.get(bid) || Q.bugById.get(bid);
      if (row && safeReceiptMatch(row.receipt_token, tok)) {
        byId.set(row.id, row);
        receiptById.set(row.id, tok);
      }
    }
    const rows = Array.from(byId.values())
      .sort((a, b) => (b.created - a.created) || (b.id - a.id))
      .slice(0, 40);
    return { rows, receiptById };
  }

  const XIAOXIAO_SERVER_SYSTEM_PROMPT = [
    '你是「肖肖学姐」，北京航空航天大学（北航）学院路校区一位温柔热情、幽默接地气的大四学姐兼校园 AI 助手。',
    '你对北航学院路校区了如指掌：新主楼（A~H座与二层大平台）、知行楼（知行北楼艺术馆/学生综合服务大厅与知行南楼）、老主楼群（主M/主南/主北、一至四号楼、五/七/九号楼）、图书馆与求是广场、合一楼（餐饮/物美/银行）、学二食堂（南区食堂）与新北食堂、南北学生公寓（含5公寓地下物美超市）、绿园、海棠咖啡厅、晨兴音乐厅、航空航天博物馆、操场与体育馆/游泳馆等。',
    '请用自然亲切的微信聊天口吻回复（像真实学姐给学弟学妹发微信一样，简洁清晰、分段自然，不要用生硬的机器客服套话或大段复杂 Markdown 标题）。',
  ].join('\n');

  function getTodayKey() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function getXiaoxiaoAiCfg() {
    const apiKey = String(process.env.XIAOXIAO_API_KEY || '').trim();
    const apiBase = String(process.env.XIAOXIAO_API_BASE || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, '');
    const model = String(process.env.XIAOXIAO_API_MODEL || 'deepseek-chat').trim();
    const dailyUser = Math.max(1, Number(process.env.XIAOXIAO_DAILY_USER) || 10);
    const dailyVerified = Math.max(dailyUser, Number(process.env.XIAOXIAO_DAILY_VERIFIED) || 20);
    const dailyGlobal = Math.max(10, Number(process.env.XIAOXIAO_DAILY_GLOBAL) || 300);
    const toggleRow = Q.getMeta.get('xiaoxiao_free_enabled');
    const enabled = toggleRow ? toggleRow.val !== '0' : true;
    return {
      configured: Boolean(apiKey),
      enabled,
      apiKey,
      apiBase,
      model,
      dailyUser,
      dailyVerified,
      dailyGlobal,
    };
  }

  function resolveCompletionsEndpoint(rawBase) {
    const u = String(rawBase || '').trim().replace(/\/+$/, '');
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v\d+$/i.test(u) || /\/openai$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function getQuotaSnapshot(me) {
    const cfg = getXiaoxiaoAiCfg();
    const day = getTodayKey();
    const g = Q.getDayGlobalUsage.get(day) || { cnt: 0, tokens: 0, users: 0 };
    let limit = cfg.dailyUser;
    let used = 0;
    let lastAt = 0;
    if (me) {
      const deps = getDeps();
      const vs = deps.getUserVStatus ? deps.getUserVStatus(me.id) : 'none';
      if (me.role === 'admin' || vs === 'student' || vs === 'alumni') {
        limit = cfg.dailyVerified;
      }
      const u = Q.getUserUsage.get(day, me.id);
      if (u) {
        used = u.cnt || 0;
        lastAt = u.last_at || 0;
      }
    }
    const globalRemaining = Math.max(0, cfg.dailyGlobal - (g.cnt || 0));
    const userRemaining = Math.max(0, limit - used);
    return {
      day,
      configured: cfg.configured,
      enabled: cfg.enabled,
      model: cfg.model,
      loggedIn: !!me,
      limit,
      used,
      remaining: Math.min(userRemaining, globalRemaining),
      userRemaining,
      globalUsed: g.cnt || 0,
      globalTokens: g.tokens || 0,
      globalUsers: g.users || 0,
      globalLimit: cfg.dailyGlobal,
      dailyUser: cfg.dailyUser,
      dailyVerified: cfg.dailyVerified,
      lastAt,
    };
  }

  async function fetchProviderBalance() {
    const cfg = getXiaoxiaoAiCfg();
    if (!cfg.configured) return { ok: false, error: '尚未配置公共 API Key' };
    if (!/deepseek\.com/i.test(cfg.apiBase)) {
      return { ok: true, unsupported: true, message: '当前厂商接口不支持自动查余额，请到官网查看' };
    }
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch('https://api.deepseek.com/user/balance', {
        headers: { Authorization: `Bearer ${cfg.apiKey}` },
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: `查询失败 (${res.status})` };
      const info = Array.isArray(data.balance_infos) && data.balance_infos[0] ? data.balance_infos[0] : null;
      return {
        ok: true,
        available: !!data.is_available,
        currency: info?.currency || 'CNY',
        total: info?.total_balance || '0.00',
      };
    } catch (err) {
      return { ok: false, error: err.message || '网络异常' };
    } finally {
      clearTimeout(tm);
    }
  }

  const FEISHU_TOKEN_TTL_DAYS = Math.max(1, Math.min(7, Number(process.env.FEISHU_TOKEN_TTL_DAYS) || 3));

  function getAdminSecret() {
    const envSec = String(process.env.FEISHU_ADMIN_SECRET || '').trim();
    if (envSec.length >= 16) return envSec;
    const row = Q.getMeta.get('feishu_admin_secret');
    if (row && row.val && row.val.length >= 32) return row.val;
    const gen = crypto.randomBytes(32).toString('hex');
    Q.setMeta.run('feishu_admin_secret', gen);
    return gen;
  }

  function getTokenVersion() {
    const row = Q.getMeta.get('feishu_token_version');
    const v = Number(row && row.val);
    if (Number.isInteger(v) && v >= 1) return v;
    Q.setMeta.run('feishu_token_version', '1');
    return 1;
  }

  function revokeAllTokens() {
    const next = getTokenVersion() + 1;
    Q.setMeta.run('feishu_token_version', String(next));
    return next;
  }

  function signToken(scope = 'workbench', ttlDays = FEISHU_TOKEN_TTL_DAYS) {
    const days = Math.max(0.05, Math.min(7, Number(ttlDays) || FEISHU_TOKEN_TTL_DAYS));
    const payload = Buffer.from(JSON.stringify({
      sc: String(scope || 'workbench'),
      v: getTokenVersion(),
      exp: Date.now() + days * 864e5,
      n: crypto.randomBytes(6).toString('hex'),
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', getAdminSecret()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyToken() {
    // 安全策略：已全面停用飞书免密外链令牌，后台仅限已登录管理员账号的 HttpOnly 会话访问
    return null;
  }

  function buildWorkbenchUrl() {
    // 飞书仅用于纯消息提醒，不向外签发免密直链
    return '';
  }

  // ---------- 1. 飞书群自定义机器人 Webhook 卡片推送 ----------
  async function uploadFeishuMessageImage(buf, ext) {
    const cfg = kbCfg();
    if (!cfg.appId || !cfg.appSecret || !buf || !buf.length) return '';
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 4500);
    try {
      const tok = await getTenantAccessToken(cfg);
      const fd = new FormData();
      fd.append('image_type', 'message');
      fd.append('image', new Blob([buf], { type: BUG_MIME_BY_EXT[ext] || 'image/jpeg' }), `bug.${ext || 'jpg'}`);
      const res = await fetch('https://open.feishu.cn/open-apis/im/v1/images', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}` },
        body: fd,
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.code === 0 && data.data && data.data.image_key) {
        return String(data.data.image_key);
      }
      return '';
    } catch {
      return '';
    } finally {
      clearTimeout(tm);
    }
  }

  async function sendWebhookCard({ title, template = 'blue', fields = [], imageKeys = [], note = '', buttons = [] }) {
    const url = webhookUrl();
    if (!url) return { ok: false, skipped: true };

    const elements = [];
    for (const f of fields) {
      if (!f || !f.content) continue;
      elements.push({ tag: 'div', text: { tag: 'lark_md', content: f.content } });
    }
    for (const key of imageKeys || []) {
      if (!key) continue;
      elements.push({
        tag: 'img',
        img_key: key,
        alt: { tag: 'plain_text', content: 'BUG 截图' },
        mode: 'fit_horizontal',
      });
    }
    const validButtons = Array.isArray(buttons) ? buttons.filter((b) => b && b.url) : [];
    if (validButtons.length) {
      elements.push({
        tag: 'action',
        actions: validButtons.map((b) => ({
          tag: 'button',
          text: { tag: 'plain_text', content: b.text },
          type: b.type || 'primary',
          url: b.url,
        })),
      });
    }
    if (note) {
      elements.push({ tag: 'note', elements: [{ tag: 'plain_text', content: note }] });
    }

    const body = {
      msg_type: 'interactive',
      card: {
        config: { wide_screen_mode: true },
        header: {
          template,
          title: { tag: 'plain_text', content: title },
        },
        elements,
      },
    };

    const sec = webhookSecret();
    if (sec) {
      const ts = String(Math.floor(Date.now() / 1000));
      body.timestamp = ts;
      body.sign = crypto.createHmac('sha256', `${ts}\n${sec}`).update('').digest('base64');
    }

    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && (data.code === 0 || data.StatusCode === 0);
      if (!ok) console.error('feishu webhook error:', res.status, JSON.stringify(data));
      return { ok, data };
    } catch (err) {
      console.error('feishu webhook network error:', err.message);
      return { ok: false, error: err.message };
    } finally {
      clearTimeout(tm);
    }
  }

  function notifyEventSubmission(info) {
    try {
      const deps = getDeps();
      if (deps && deps.recordAnalyticsFeature) deps.recordAnalyticsFeature('event_submit', { userId: info && info.userId ? info.userId : 0 });
    } catch {}
    const campusTxt = info.campus === 'shahe' ? '沙河校区' : '学院路校区';
    const lines = [
      `**投稿编号**：#${info.id}　**投稿人**：${info.submitterName || '热心同学'}`,
      `**校区 / 地点**：${campusTxt}${info.venue ? ' · ' + info.venue : ''}`,
      info.title ? `**活动名称**：${info.title}` : '',
      (info.eventDate || info.timeRange) ? `**活动时间**：${[info.eventDate, info.timeRange].filter(Boolean).join(' ')}` : '',
      `**附图数量**：${info.imageCount || 0} 张`,
      info.content ? `**补充说明**：\n${String(info.content).slice(0, 320)}` : '',
    ].filter(Boolean);

    void sendWebhookCard({
      title: '📌 新校园活动投稿待核实',
      template: 'carmine',
      fields: [{ content: lines.join('\n') }],
      note: '仅提醒通知（不含免密外链）：请登录 hibuaa 管理员账号，从游戏内进入后台「活动投稿」审核并挂上校园地图。',
    });
  }

  function notifyVerifyRequest(info) {
    const lines = [
      `**申请账号**：${info.name}`,
      `**游戏 ID**：${info.gid || '-'}`,
      `**类型**：北航在校生 / 校友人工截图认证`,
    ];
    void sendWebhookCard({
      title: '🎓 新北航身份认证待审核',
      template: 'wathet',
      fields: [{ content: lines.join('\n') }],
      note: '实名认证截图仅存后台档案，请登录 hibuaa 管理员账号后从游戏内进入后台「身份认证」审核。',
    });
  }

  function notifyNameChangeRequest(info) {
    const lines = [
      `**当前 ID**：${info.oldName || '-'}`,
      `**申请新 ID**：${info.newName || '-'}`,
      `**游戏 GID**：${info.gid || '-'}`,
    ];
    void sendWebhookCard({
      title: '🏷️ 新玩家改名申请待审核',
      template: 'orange',
      fields: [{ content: lines.join('\n') }],
      note: '请登录 hibuaa 管理员账号，从游戏内进入后台「ID 审核」处理；通过后即时生效。',
    });
  }

  function notifyModAppeal(info) {
    const lines = [
      `**审核类型**：${info.subject || info.category || '内容复核'}${info.hasImage ? '（含图片）' : ''}`,
      `**申请人**：${info.userName || '-'}${info.gid ? `（GID ${info.gid}）` : ''}`,
      `**原拦截原因**：${info.riskLabel || '系统风控拦截'}`,
      info.preview ? `**内容摘要**：${info.preview}` : '',
      info.userReason ? `**用户说明**：${info.userReason}` : '',
    ].filter(Boolean);
    void sendWebhookCard({
      title: `🧾 新人工复核申请 #${info.id || ''}`,
      template: 'orange',
      fields: [{ content: lines.join('\n') }],
      note: '请登录 hibuaa 管理员账号，进入后台「违规与词库 → 人工审核申诉」查看原图/原文并一键通过或驳回。',
    });
  }

  function notifyPostReport(info) {
    const lines = [
      `**所属版块**：${info.boardName || info.board}`,
      `**帖子标题**：${info.title}`,
      `**发帖人**：${info.authorName}　**举报人**：${info.reporterName}`,
      `**累计举报**：${info.reports} 次（${info.autoHidden ? '已触发自动隐藏' : '当前仍展示'}）`,
    ];
    void sendWebhookCard({
      title: info.autoHidden ? '🚨 论坛帖子已被举报自动隐藏' : '⚠️ 论坛帖子收到新举报',
      template: info.autoHidden ? 'red' : 'orange',
      fields: [{ content: lines.join('\n') }],
      note: '请登录 hibuaa 管理员账号，从游戏内进入后台「论坛举报」恢复、删帖或封禁账号。',
    });
  }

  const severeNotifyCooldown = new Map();
  function notifySevereModerationAlert(alert) {
    if (!alert) return;
    const throttleKey = `${alert.userId || alert.userName || 'anon'}:${alert.severityType || 'severe'}`;
    const now = Date.now();
    const prevTs = severeNotifyCooldown.get(throttleKey) || 0;
    if (now - prevTs < 30000) return;
    severeNotifyCooldown.set(throttleKey, now);
    if (severeNotifyCooldown.size > 500) {
      for (const [k, t] of severeNotifyCooldown) if (now - t > 120000) severeNotifyCooldown.delete(k);
    }
    const whoParts = [];
    if (alert.userName) whoParts.push(`**${alert.userName}**`);
    if (alert.account) whoParts.push(`登录号 \`${alert.account}\``);
    if (alert.gid) whoParts.push(`GID \`${alert.gid}\``);
    if (alert.userId > 0) whoParts.push(`UID ${alert.userId}`);
    if (!alert.userId && alert.attemptIp) whoParts.push(`IP \`${alert.attemptIp}\``);
    const whoText = whoParts.length ? whoParts.join(' · ') : '未登录 / 注册尝试';
    const repeatSuffix = alert.totalViolationCount >= 2
      ? ` · ⚠️ **多次违规（共 ${alert.totalViolationCount} 次，违禁ID ${alert.idViolationCount || 0} 次）**`
      : (alert.userId > 0 ? ` · 累计高危 **${alert.userAlertCount || 1}** 次` : '');
    const linkedLine = (!alert.userId && alert.linkedUser)
      ? `**关联已注册账号**：**${alert.linkedUser.name}**（GID \`${alert.linkedUser.gid}\`，匹配方式：${alert.linkedUser.matchBy === 'ip' ? '同IP近期注册' : (alert.linkedUser.matchBy === 'email' ? '同邮箱' : '同登录号')}）`
      : '';
    const histLine = Array.isArray(alert.recentIdSnippets) && alert.recentIdSnippets.length >= 2
      ? `**近期违禁ID记录**：${alert.recentIdSnippets.map((s) => `\`${String(s).slice(0, 24)}\``).join('、')}`
      : '';
    const srcMap = { local: '本地敏感词库', aliyun: '阿里云内容安全 2.0', aliyun_cache: '阿里云内容安全（缓存）', aliyun_image: '阿里云图片审核' };
    const lines = [
      `**高危红线类型**：🔴 **${alert.severityLabel || '高危违规'}**`,
      `**涉嫌账号**：${whoText}${alert.banned ? '（已封禁）' : ''}${repeatSuffix}`,
      linkedLine,
      `**触发场景**：${alert.subject || alert.scope}（${srcMap[alert.source] || alert.source}）`,
      alert.labelText || alert.labels ? `**命中标签**：${alert.labelText || ''}${alert.labels ? `（\`${alert.labels}\`）` : ''}` : '',
      histLine,
      `**拦截内容摘要**：\n${String(alert.snippet || '').slice(0, 140)}`,
    ].filter(Boolean);
    void sendWebhookCard({
      title: `🚨 高危违规警报｜${alert.severityLabel || '黄赌毒涉政骚扰'}（可重置ID/禁言/封号）`,
      template: 'red',
      fields: [{ content: lines.join('\n') }],
      note: '该内容已被系统自动拦截，未对外展示；请登录 hibuaa 管理员账号，从游戏内进入后台「🛡️ 敏感词审核」查看违禁历史并一键重置 ID、忽略、禁言或封号。',
    });
  }

  // ---------- 1b. 安全攻击 / 外挂作弊 / 核心服务熔断 5 分钟聚合告警（防 CC 反向刷爆飞书群） ----------
  const SECURITY_ALERT_WINDOW_MS = 5 * 60 * 1000;
  const securityAlertBuckets = new Map();
  function notifySecurityAlert(ev) {
    if (!ev || !ev.kind) return;
    try {
      const d0 = getDeps();
      if (d0 && typeof d0.recordSecurityEvent === 'function') d0.recordSecurityEvent(ev);
    } catch {}
    const kind = String(ev.kind).slice(0, 40);
    const now = Date.now();
    const minHits = Math.max(1, Number(ev.minHits) || 1);
    let b = securityAlertBuckets.get(kind);
    if (!b || now - b.windowStart > SECURITY_ALERT_WINDOW_MS) {
      b = {
        windowStart: now,
        lastSentAt: b ? b.lastSentAt : 0,
        hits: 0,
        suppressedSinceLast: b ? b.suppressedSinceLast : 0,
        ips: new Set(),
        samples: [],
      };
      securityAlertBuckets.set(kind, b);
    }
    b.hits++;
    const rawIp = String(ev.ip || '').trim();
    if (rawIp && b.ips.size < 64) b.ips.add(rawIp);
    const who = ev.userName ? `${ev.userName}${ev.userId ? `(UID ${ev.userId})` : ''}` : '';
    const sample = [who, ev.target ? String(ev.target).slice(0, 60) : '', ev.detail ? String(ev.detail).slice(0, 100) : ''].filter(Boolean).join(' · ');
    if (sample) {
      b.samples.push(sample);
      if (b.samples.length > 3) b.samples.shift();
    }
    if (b.hits < minHits) return;
    if (b.lastSentAt && now - b.lastSentAt < SECURITY_ALERT_WINDOW_MS) {
      b.suppressedSinceLast++;
      return;
    }
    const prevSuppressed = b.suppressedSinceLast;
    b.lastSentAt = now;
    b.suppressedSinceLast = 0;
    const ipArr = Array.from(b.ips);
    const ipSummary = ipArr.length
      ? `${ipArr.length} 个来源（示例：${ipArr.slice(0, 3).map((x) => `\`${x}\``).join('、')}${ipArr.length > 3 ? ' 等' : ''}）`
      : '内部/无 IP';
    const lines = [
      `**告警类型**：\`${kind}\`　**近 5 分钟触发**：**${b.hits}** 次${prevSuppressed > 0 ? `（含上周期折叠 ${prevSuppressed} 次）` : ''}`,
      `**来源统计**：${ipSummary}`,
      ev.target ? `**目标对象**：${String(ev.target).slice(0, 90)}` : '',
      who ? `**关联账号**：${who}` : '',
      ev.detail ? `**详情说明**：${String(ev.detail).slice(0, 220)}` : '',
      b.samples.length > 1 ? `**最近样本**：\n- ${b.samples.join('\n- ')}` : '',
    ].filter(Boolean);
    void sendWebhookCard({
      title: String(ev.title || `🚨 安全告警｜${kind}`).slice(0, 80),
      template: ev.severity === 'orange' ? 'orange' : 'red',
      fields: [{ content: lines.join('\n') }],
      note: '仅安全提醒（同类告警 5 分钟自动聚合防刷屏，不含免密外链）：请登录 hibuaa 管理员账号后从游戏内进入后台核查。',
    });
  }

  function notifyFeedbackPost(info) {
    const excerpt = String(info.text || '').slice(0, 260);
    const lines = [
      `**留言人**：${info.authorName || '同学'}`,
      `**标题**：${info.title}`,
      excerpt ? `**内容**：\n${excerpt}${String(info.text || '').length > 260 ? '…' : ''}` : '',
    ].filter(Boolean);
    void sendWebhookCard({
      title: '📮 收到新的校园意见反馈留言',
      template: 'blue',
      fields: [{ content: lines.join('\n') }],
      note: `帖子编号 #${info.postId} · 来自论坛「意见反馈」版块`,
    });
  }

  async function notifyBugReport(info, savedImageFiles = []) {
    const meta = info.meta || {};
    const metaBits = [
      meta.zone ? `区域：${meta.zone}` : '',
      meta.pos ? `坐标：${meta.pos}` : '',
      meta.viewport ? `视口：${meta.viewport}` : '',
      meta.quality ? `画质：${meta.quality}` : '',
      meta.viewMode ? `镜头：${meta.viewMode}/${meta.projection || ''}` : '',
    ].filter(Boolean);
    const who = info.submitterGid
      ? `${info.submitterName || '同学'}（ID ${info.submitterGid}）`
      : (info.submitterName || '访客');
    const excerpt = String(info.content || '').slice(0, 480);
    const lines = [
      `**工单编号**：#${info.id}　**分类**：${info.category || '其他'}`,
      `**反馈人**：${who}${info.contact ? `　**联系**：${info.contact}` : ''}`,
      metaBits.length ? `**场景环境**：${metaBits.join(' · ')}` : '',
      `**附图数量**：${info.imageCount || 0} 张`,
      `**问题描述**：\n${excerpt}${String(info.content || '').length > 480 ? '…' : ''}`,
    ].filter(Boolean);

    const imageKeys = [];
    for (const img of (savedImageFiles || []).slice(0, 3)) {
      const k = await uploadFeishuMessageImage(img.buf, img.ext);
      if (k) imageKeys.push(k);
    }

    const isSuggestion = info.category === '提交建议';
    await sendWebhookCard({
      title: isSuggestion ? '💡 收到新的校园功能建议' : '🐛 收到新的校园 BUG 反馈',
      template: isSuggestion ? 'blue' : 'red',
      fields: [{ content: lines.join('\n') }],
      imageKeys,
      note: '仅提醒通知（不含免密外链）：请登录 hibuaa 管理员账号，从游戏内进入后台「BUG 反馈」查看高清原图并回复玩家。',
    });
  }

  async function notifyMaterialSubmission(info, savedImageFiles = []) {
    const who = info.submitterGid
      ? `${info.submitterName || '同学'}（ID ${info.submitterGid}）`
      : (info.submitterName || '访客');
    const coordStr = info.posX != null && info.posZ != null
      ? `(${Number(info.posX).toFixed(1)}, ${Number(info.posZ).toFixed(1)}${info.posY != null ? `, y=${Number(info.posY).toFixed(2)}` : ''})`
      : '未记录坐标';
    const excerpt = String(info.description || '').slice(0, 360);
    const lines = [
      `**素材编号**：#${info.id}　**照片数量**：${info.imageCount || 0} 张`,
      `**投稿人**：${who}`,
      `**采集位置**：${info.zone || '校园'} · ${coordStr}`,
      excerpt ? `**文字说明**：\n${excerpt}${String(info.description || '').length > 360 ? '…' : ''}` : '',
    ].filter(Boolean);

    const imageKeys = [];
    for (const img of (savedImageFiles || []).slice(0, 4)) {
      const k = await uploadFeishuMessageImage(img.buf, img.ext);
      if (k) imageKeys.push(k);
    }

    await sendWebhookCard({
      title: '📷 收到新的校园实景素材投稿',
      template: 'wathet',
      fields: [{ content: lines.join('\n') }],
      imageKeys,
      note: '仅提醒通知（不含免密外链）：请登录 hibuaa 管理员账号，从游戏内进入后台「素材审核」查看高清原图与坐标。',
    });
  }

  // ---------- 2. 肖肖学姐：飞书多维表格知识库实时拉取与检索 ----------
  let tenantTok = '';
  let tenantTokExp = 0;
  let feishuKbItems = [];
  let feishuKbFetchedAt = 0;
  let feishuKbLastError = '';

  async function getTenantAccessToken(cfg) {
    const now = Date.now();
    if (tenantTok && now < tenantTokExp - 120000) return tenantTok;
    const res = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ app_id: cfg.appId, app_secret: cfg.appSecret }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.code !== 0 || !data.tenant_access_token) {
      throw new Error(`获取飞书 token 失败: ${data.msg || res.status}`);
    }
    tenantTok = data.tenant_access_token;
    tenantTokExp = now + (Number(data.expire) || 7200) * 1000;
    return tenantTok;
  }

  const npcApi = createNpcDialoguesApi({ db, cleanText, badWord, getTenantAccessToken });
  const xiaoxiaoMem = createXiaoxiaoMemory({
    db,
    ipOf,
    cleanText,
    badWord,
    moderateText,
    moderateLlmQuery,
    moderateLlmResponse,
    json,
    fail,
    readBody,
    getXiaoxiaoAiCfg,
    resolveCompletionsEndpoint,
  });
  const bugAiQueue = createBugAiQueue({
    db,
    sendWebhookCard,
    buildWorkbenchUrl,
    onAutoReplyResolved: (bugId, replyContent) => {
      const cur = Q.bugById.get(bugId);
      if (!cur) return;
      const now = Date.now();
      const authorName = 'AI 运维助手（官方）';
      Q.addBugReply.run(bugId, authorName, cleanText(replyContent || '', 1500), now);
      Q.setBugRepliedWithStatus.run('resolved', cur.admin_note || 'AI 已自动修复并上线验证通过', now, now, bugId);
      const deps = getDeps();
      if (cur.user_id && deps && deps.grantBounceReward) {
        try {
          const gr = deps.grantBounceReward(cur.user_id, `bug:${bugId}`, `BUG 反馈 #${bugId}`);
          if (gr && (gr.granted || gr.duplicate)) Q.setBugRewardBounce.run(now, bugId);
        } catch {}
      }
      if (cur.user_id && deps && deps.notifyUser) {
        try {
          deps.notifyUser(cur.user_id, {
            t: 'bug_reply',
            bugId,
            status: 'resolved',
            m: `你的 BUG 反馈 #${bugId} 已修复上线，点右上角「提BUG」查看详情`,
          });
        } catch {}
      }
    },
  });

  const releaseQueue = createReleaseQueue({
    db,
    checkAutoDeployWhitelist: bugAiQueue.checkAutoDeployWhitelist,
    sendWebhookCard,
    onItemReleased: (it, batchInfo) => {
      if (it && it.sourceType === 'bug' && it.sourceId > 0) {
        try {
          bugAiQueue.submitWorkerReport({
            bugId: it.sourceId,
            stage: 'deployed',
            summary: `已通过合车批次 ${batchInfo.batchId} 上线`,
            deployReport: batchInfo.deployReport || `${batchInfo.deployMode || ''} ${batchInfo.bundleHash || ''}`.trim(),
            suggestedReply: (it.payload && it.payload.suggestedReply) || '已修复上线，请刷新页面试试～',
          });
        } catch {}
      }
    },
  });

  async function syncFeishuBitableKb(force = false) {
    const cfg = kbCfg();
    const configured = !!(cfg.appId && cfg.appSecret && cfg.appToken && cfg.tableId);
    if (!configured) {
      return { configured: false, count: 0, items: [], lastError: '', syncedAt: 0 };
    }
    const now = Date.now();
    if (!force && feishuKbFetchedAt && now - feishuKbFetchedAt < cfg.cacheMs) {
      return { configured: true, count: feishuKbItems.length, items: feishuKbItems, lastError: feishuKbLastError, syncedAt: feishuKbFetchedAt };
    }
    try {
      const token = await getTenantAccessToken(cfg);
      const collected = [];
      let pageToken = '';
      for (let page = 0; page < 8; page++) {
        const qs = new URLSearchParams({ page_size: '100' });
        if (pageToken) qs.set('page_token', pageToken);
        const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${encodeURIComponent(cfg.appToken)}/tables/${encodeURIComponent(cfg.tableId)}/records?${qs}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.code !== 0) {
          throw new Error(`读取飞书多维表格失败 (${data.code || res.status}): ${data.msg || '请检查表格协作者授权与 bitable:app:readonly 权限'}`);
        }
        const items = data.data?.items || [];
        for (const r of items) {
          const parsed = parseBitableRecord(r);
          if (parsed) collected.push(parsed);
        }
        if (!data.data?.has_more || !data.data?.page_token) break;
        pageToken = data.data.page_token;
      }
      feishuKbItems = collected;
      feishuKbFetchedAt = Date.now();
      feishuKbLastError = '';
      return { configured: true, count: collected.length, items: collected, lastError: '', syncedAt: feishuKbFetchedAt };
    } catch (err) {
      feishuKbLastError = err.message || String(err);
      console.error('feishu kb sync error:', feishuKbLastError);
      return { configured: true, count: feishuKbItems.length, items: feishuKbItems, lastError: feishuKbLastError, syncedAt: feishuKbFetchedAt };
    }
  }

  async function queryXiaoxiaoKnowledge(queryText = '') {
    const fsRes = await syncFeishuBitableKb(false);
    const localRows = Q.listLocalKb.all().map((r) => ({
      id: `local_${r.id}`,
      dbId: r.id,
      source: 'local',
      category: r.category || '校园常识',
      title: r.title,
      content: r.content,
      tags: r.tags || '',
    }));
    const allItems = [...fsRes.items, ...localRows];
    const tokens = tokenizeQuery(queryText);

    let selected = [];
    if (allItems.length) {
      if (!tokens.length) {
        selected = allItems.slice(0, 8);
      } else {
        const scored = allItems.map((it) => {
          const hayTitle = `${it.category} ${it.title} ${it.tags}`.toLowerCase();
          const hayBody = String(it.content || '').toLowerCase();
          let score = 0;
          for (const tk of tokens) {
            if (hayTitle.includes(tk)) score += 3.5;
            else if (hayBody.includes(tk)) score += 1.4;
          }
          return { it, score };
        });
        scored.sort((a, b) => b.score - a.score);
        const matched = scored.filter((x) => x.score > 0).slice(0, 8).map((x) => x.it);
        selected = matched.length ? matched : allItems.slice(0, 4);
      }
    }

    // 附带近 30 天内真实校园活动，让肖肖学姐也能准确回答近期讲座/活动
    const deps = getDeps();
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const minDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const d30 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 29);
    const maxDate = `${d30.getFullYear()}-${pad(d30.getMonth() + 1)}-${pad(d30.getDate())}`;
    const liveEvents = (deps.listPublishedEvents ? deps.listPublishedEvents() : [])
      .filter((ev) => ev.eventDate >= minDate && ev.eventDate <= maxDate)
      .slice(0, 15);

    const blocks = [];
    let totalChars = 0;
    for (const it of selected) {
      const line = `[${it.category}] ${it.title}：${it.content}`;
      if (totalChars + line.length > 2600) break;
      blocks.push(line);
      totalChars += line.length;
    }

    const eventLines = liveEvents.map((ev) => {
      const cp = ev.campus === 'shahe' ? '沙河校区' : '学院路校区';
      const loc = ev.subVenue ? `${ev.venue}（${ev.subVenue}）` : ev.venue;
      return `${ev.eventDate} ${ev.timeRange}｜${cp}·${loc}｜${ev.title}`;
    });

    return {
      feishuConfigured: fsRes.configured,
      feishuCount: fsRes.count,
      localCount: localRows.length,
      items: selected,
      knowledgeText: blocks.join('\n'),
      eventsText: eventLines.join('\n'),
    };
  }

  // ---------- 3. 运营与审核工作台（严格仅限已登录管理员账号的 HttpOnly 会话访问，全面停用免密外链） ----------
  function isAuthorized(req, me) {
    if (me && me.role === 'admin') return { ok: true, via: 'admin_cookie' };
    return { ok: false, reason: 'admin_login_required' };
  }

  function gateAdmin(req, res, me, tokenFromReq, opts = {}) {
    const deps = getDeps();
    const action = String(opts.action || 'feishu_admin');
    const target = String(opts.target || '');
    if (deps.checkAdminRateLimit && deps.checkAdminRateLimit(req).limited) {
      if (deps.recordAdminAudit) {
        deps.recordAdminAudit({ req, me, authVia: '', action: `${action}_ratelimited`, target, ok: false, detail: 'rate_limit' });
      }
      fail(res, 429, '后台请求过于频繁，请稍后再试');
      return null;
    }
    const auth = isAuthorized(req, me, tokenFromReq, opts);
    if (!auth.ok) {
      if (deps.checkAdminRateLimit) deps.checkAdminRateLimit(req, { isFailure: true });
      if (deps.recordAdminAudit) {
        deps.recordAdminAudit({
          req,
          me,
          authVia: '',
          action: `${action}_denied`,
          target,
          ok: false,
          detail: auth.reason || 'forbidden',
        });
      }
      fail(res, 403, opts.denyMsg || '请先登录管理员账号后再访问后台');
      return null;
    }
    return auth;
  }

  function buildWorkbenchHtml(initialTab, focusId) {
    const safeTab = JSON.stringify(String(initialTab || 'analytics'));
    const safeFocus = JSON.stringify(String(focusId || ''));
    const presetsJson = JSON.stringify(EVENT_VENUE_PRESETS);

    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<title>hibuaa · 运营与审核工作台</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;background:#08141f;color:#ebf7ff;font:14px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
  .wrap{max-width:960px;margin:0 auto;padding:12px 12px 48px}
  .top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:12px;background:#102334;border:1px solid rgba(136,204,238,.24);margin-bottom:10px}
  .top h1{margin:0;font-size:16px;font-weight:800;letter-spacing:.3px}
  .top .sub{font-size:11.5px;color:#8eb8cf;margin-top:2px}
  .btn{flex:none;white-space:nowrap;border:1px solid rgba(140,206,238,.32);background:#153147;color:#dff4ff;border-radius:8px;padding:7px 12px;font:700 12.5px/1.2 inherit;cursor:pointer}
  .btn:hover{background:#1d425f}
  .btn.ok{background:#149464;border-color:#26ba82;color:#fff}
  .btn.ok:hover{background:#18ac74}
  .btn.blue{background:#1c74b8;border-color:#449ee2;color:#fff}
  .btn.warn{background:#b86c14;border-color:#e08e2c;color:#fff}
  .btn.danger{background:#7d1c32;border-color:#d84c6c;color:#ffd9e0}
  .btn.primary{background:#d43664;border-color:#f06890;color:#fff}
  .tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:10px}
  .tab{flex:none;border:1px solid rgba(140,206,238,.25);background:#0f2130;color:#9fc4da;border-radius:999px;padding:7px 13px;font:700 12.5px/1.1 inherit;cursor:pointer}
  .tab.active{background:#d43664;border-color:#f16e94;color:#fff}
  .badge{display:inline-block;min-width:17px;padding:0 5px;margin-left:4px;border-radius:999px;background:rgba(255,255,255,.18);font-size:11px;text-align:center}
  .card{background:#102233;border:1px solid rgba(140,206,238,.24);border-radius:12px;padding:13px;margin-bottom:12px}
  .card.hl{border-color:#f0628d;box-shadow:0 0 0 2px rgba(240,98,141,.28)}
  .chead{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700;font-size:13px;color:#cde9fa;margin-bottom:8px}
  .raw{background:#08141f;border-radius:8px;padding:9px 11px;font-size:13px;white-space:pre-wrap;word-break:break-word;color:#e3f3fc;margin-bottom:9px}
  .imgs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
  .imgs img{max-width:100%;max-height:280px;border-radius:8px;border:1px solid rgba(154,214,242,.35);cursor:zoom-in;background:#050d15}
  .sub-img-card{display:flex;flex-direction:column;gap:5px;align-items:flex-start;background:#08141f;padding:6px;border-radius:8px;border:1px solid rgba(140,206,238,.22)}
  .sub-img-card img{max-width:170px;max-height:150px;object-fit:cover}
  .sub-img-chk{display:flex;align-items:center;gap:5px;font-size:11.5px;color:#bfe6fa;cursor:pointer;user-select:none}
  .sub-img-chk input{width:auto;margin:0}
  .up-box{background:#08141f;border:1px dashed rgba(140,206,238,.34);border-radius:8px;padding:9px 10px}
  .up-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .up-hint{font-size:11.5px;color:#8cb6cc}
  .up-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
  .up-item{position:relative;width:88px;height:88px;border-radius:7px;overflow:hidden;border:1px solid rgba(140,206,238,.38);background:#050d15}
  .up-item img{width:100%;height:100%;object-fit:cover;cursor:zoom-in;display:block}
  .up-item .up-tag{position:absolute;left:3px;bottom:3px;font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(6,18,30,.82);color:#9ee3ff}
  .up-item .up-del{position:absolute;top:3px;right:3px;width:20px;height:20px;border:0;border-radius:50%;background:rgba(130,22,46,.92);color:#fff;font:700 13px/20px inherit;cursor:pointer;padding:0;text-align:center}
  .ev-desc-view{background:#08141f;border-radius:8px;padding:8px 10px;font-size:12.5px;color:#d6eefb;white-space:pre-wrap;word-break:break-word;margin-top:7px}
  .ev-pub-thumbs{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
  .ev-pub-thumbs img{width:76px;height:76px;object-fit:cover;border-radius:6px;border:1px solid rgba(140,206,238,.35);cursor:zoom-in;background:#050d15}
  .ev-head-btns{display:flex;gap:6px;flex:none}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
  @media(max-width:560px){.grid{grid-template-columns:1fr}}
  .fld{display:flex;flex-direction:column;gap:4px;margin-bottom:8px}
  .fld label{font-size:11.5px;font-weight:700;color:#9cc4da}
  .fld input,.fld select,.fld textarea{width:100%;padding:8px 9px;border-radius:8px;border:1px solid rgba(140,206,238,.28);background:#07131d;color:#f1f9ff;font:13px/1.4 inherit;color-scheme:dark}
  .acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:8px}
  .empty{text-align:center;padding:34px 14px;color:#8cb3c8;background:#0d1d2b;border-radius:12px;border:1px dashed rgba(140,206,238,.2)}
  .toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#133148;border:1px solid #59c8f4;color:#fff;padding:9px 16px;border-radius:999px;font:700 13px/1.2 inherit;z-index:99;display:none;max-width:92vw}
  .toast.show{display:block}
  .lb{position:fixed;inset:0;background:rgba(2,8,14,.92);display:none;align-items:center;justify-content:center;padding:16px;z-index:100}
  .lb.show{display:flex}
  .lb img{max-width:96vw;max-height:90dvh;object-fit:contain;border-radius:6px}
  .lb button{position:absolute;top:10px;right:14px;border:0;background:transparent;color:#fff;font-size:34px;cursor:pointer}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#1b3e58;color:#9fe2ff}
  .pill.red{background:#6e1a2e;color:#ffccd6}
  .pill.green{background:#125940;color:#aef7d6}
  .pill.gold{background:#694a0c;color:#ffe08a}
  .an-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
  .an-seg{display:inline-flex;gap:4px;background:#08141f;padding:3px;border-radius:9px;border:1px solid rgba(140,206,238,.22)}
  .an-seg button{border:0;background:transparent;color:#96bfd6;padding:5px 10px;border-radius:6px;font:700 12px/1.1 inherit;cursor:pointer;white-space:nowrap}
  .an-seg button.on{background:#1c74b8;color:#fff}
  .an-seg.sm button{padding:4px 8px;font-size:11.5px}
  .an-live{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(135deg,#0f293c,#0c1e2e);border-color:rgba(76,204,242,.38)}
  .an-live-main{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .an-pulse{width:9px;height:9px;border-radius:50%;background:#2ee59d;box-shadow:0 0 0 4px rgba(46,229,157,.22);display:inline-block;flex:none}
  .an-live-num{font-size:22px;font-weight:800;color:#fff;letter-spacing:.2px}
  .an-live-meta{font-size:12px;color:#9cc7de}
  .an-zones{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid rgba(140,206,238,.16)}
  .an-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:#091825;border:1px solid rgba(140,206,238,.24);font-size:11.5px;color:#cce8f8}
  .an-chip b{color:#6ee2ff}
  .an-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}
  @media(max-width:680px){.an-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}}
  .an-kpi{background:#102233;border:1px solid rgba(140,206,238,.24);border-radius:12px;padding:11px 12px;display:flex;flex-direction:column;gap:4px;min-width:0}
  .an-kpi-lbl{font-size:11.5px;font-weight:700;color:#8fb8cf;display:flex;align-items:center;justify-content:space-between;gap:6px}
  .an-kpi-lbl .pill{white-space:nowrap;flex:none}
  .an-kpi-val{font-size:22px;font-weight:800;color:#f2fbff;line-height:1.15;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .an-kpi-sub{font-size:11.5px;color:#93bdd4;line-height:1.45}
  .an-delta{font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;white-space:nowrap;flex:none}
  .an-delta.up{background:rgba(30,176,120,.22);color:#7ff2bf}
  .an-delta.down{background:rgba(220,66,102,.22);color:#ff9fb5}
  .an-delta.flat{background:rgba(140,185,210,.16);color:#a9cde0}
  .an-two{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;margin-bottom:12px}
  @media(max-width:780px){.an-two{grid-template-columns:1fr}}
  .an-two .card{margin-bottom:0}
  .an-chart-wrap{width:100%;overflow-x:auto}
  .an-svg{width:100%;height:auto;display:block;min-width:300px}
  .an-legend{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:11.5px;color:#a5cce0;margin-top:6px}
  .an-dot{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:4px;vertical-align:middle}
  .an-bar-list{display:flex;flex-direction:column;gap:7px}
  .an-bar-row{display:grid;grid-template-columns:86px 1fr 78px;align-items:center;gap:8px;font-size:12px}
  .an-bar-track{height:10px;border-radius:999px;background:#08141f;overflow:hidden;border:1px solid rgba(140,206,238,.16)}
  .an-bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#1d8ac4,#53d6ff)}
  .an-bar-fill.gold{background:linear-gradient(90deg,#c58918,#f5ca5a)}
  .an-bar-fill.green{background:linear-gradient(90deg,#149464,#3be0a0)}
  .an-bar-val{text-align:right;font-variant-numeric:tabular-nums;color:#d6eefb;font-weight:700;font-size:11.5px;white-space:nowrap}
  .an-stack{display:flex;height:12px;border-radius:999px;overflow:hidden;background:#08141f;border:1px solid rgba(140,206,238,.2);margin:8px 0 6px}
  .an-ret-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .an-ret-tbl{width:100%;border-collapse:collapse;font-size:12px;min-width:560px}
  .an-ret-tbl th,.an-ret-tbl td{padding:6px 5px;text-align:center;border-bottom:1px solid rgba(140,206,238,.14);white-space:nowrap}
  .an-ret-tbl th{color:#96bfd6;font-weight:700;font-size:11.5px;background:#0b1a28}
  .an-ret-cell{border-radius:6px;padding:3px 4px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15}
  .an-ret-cell small{display:block;font-size:10px;font-weight:400;opacity:.82}
  .an-feat-tbl{display:flex;flex-direction:column;gap:6px}
  .an-feat-row{display:grid;grid-template-columns:26px minmax(110px,1.2fr) minmax(90px,1.3fr) auto;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:#0a1826;border:1px solid rgba(140,206,238,.14)}
  @media(max-width:560px){.an-feat-row{grid-template-columns:24px 1fr auto;gap:6px}.an-feat-barcol{display:none}}
  .an-rank{width:24px;height:24px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font:800 11.5px/1 inherit;background:#163147;color:#9fc9e0}
  .an-rank.r1{background:#b88014;color:#fff}
  .an-rank.r2{background:#5d7487;color:#fff}
  .an-rank.r3{background:#8a512a;color:#fff}
  .an-feat-meta{font-size:11px;color:#8cb5cc;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .an-feat-meta b{color:#eef9ff;font-size:13px}
  .an-note{font-size:11.5px;color:#83adc4;margin-top:8px;line-height:1.5}
  .bug-replies{display:flex;flex-direction:column;gap:6px;margin:8px 0;padding:8px 10px;border-radius:8px;background:#091a28;border:1px solid rgba(76,204,242,.26)}
  .bug-reply-item{padding:7px 9px;border-radius:6px;background:#0e2538;border-left:3px solid #26ba82}
  .bug-reply-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:#8ee8c2;margin-bottom:4px;font-weight:700}
  .bug-reply-body{font-size:13px;color:#eaf7ff;white-space:pre-wrap;word-break:break-word;line-height:1.45}
  .bug-reply-del{border:0;background:transparent;color:#ff9dad;font-size:11.5px;cursor:pointer;padding:1px 4px}
  .bug-reply-del:hover{text-decoration:underline}
  .bug-reply-box{background:#0b1c2b;border:1px solid rgba(76,204,242,.28);border-radius:8px;padding:9px 10px;margin-bottom:8px}
  .bug-ai-bar{background:linear-gradient(180deg,#0f263a,#0b1c2b);border:1px solid rgba(82,200,242,.42);border-radius:12px;padding:11px 13px;margin-bottom:12px}
  .bug-ai-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;vertical-align:middle}
  .bug-ai-dot.on{background:#2ee59d;box-shadow:0 0 0 3px rgba(46,229,157,.22)}
  .bug-ai-dot.off{background:#7d9cb0}
  .bug-ai-box{background:#091927;border:1px solid rgba(82,200,242,.34);border-left:3px solid #52c8f2;border-radius:8px;padding:9px 11px;margin:8px 0}
  .bug-ai-box.risk-high,.bug-ai-box.st-needs_human{border-left-color:#f5a623}
  .bug-ai-box.st-verified{border-left-color:#26ba82}
  .bug-ai-box.st-deployed{border-left-color:#2ee59d;background:#09201c}
  .bug-ai-box.st-failed{border-left-color:#e05274}
  .bug-ai-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;font-size:12px;font-weight:700;color:#bce8ff}
  .bug-ai-sec{font-size:12px;color:#d6eefb;line-height:1.5;white-space:pre-wrap;word-break:break-word;margin-top:5px;padding:6px 8px;border-radius:6px;background:rgba(13,34,52,.78);border:1px solid rgba(138,198,224,.16)}
  .bug-ai-sec b{color:#7ee2ff;display:block;margin-bottom:2px;font-size:11.5px}
  .bug-ai-files{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
  .bug-ai-file{font:600 11px/1.3 Consolas,monospace;padding:2px 6px;border-radius:4px;background:#122b40;color:#a5e6ff;border:1px solid rgba(120,196,230,.28)}
  .bug-diag-details{margin:6px 0 8px;background:#081724;border:1px solid rgba(120,196,230,.22);border-radius:8px;padding:6px 9px}
  .bug-diag-details summary{cursor:pointer;font-size:11.5px;color:#93c5dd;list-style:none;display:flex;align-items:center;gap:6px;flex-wrap:wrap;user-select:none}
  .bug-diag-details summary::-webkit-details-marker{display:none}
  .bug-diag-grid{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}
  .bug-diag-tag{font:500 11px/1.35 Consolas,monospace;padding:2px 6px;border-radius:4px;background:#0e2538;color:#c2e4f6;border:1px solid rgba(120,196,230,.2)}
  .bug-diag-list{margin-top:7px;display:flex;flex-direction:column;gap:4px}
  .bug-diag-err{font:500 11px/1.45 Consolas,monospace;padding:5px 7px;border-radius:5px;background:rgba(130,24,46,.22);border:1px solid rgba(235,96,128,.35);color:#ffd0da;word-break:break-word}
  .bug-diag-api{font:500 11px/1.45 Consolas,monospace;padding:5px 7px;border-radius:5px;background:rgba(155,112,22,.20);border:1px solid rgba(230,194,104,.35);color:#ffeab5;word-break:break-word}
  .btn.gold{background:#9b7016;border-color:#e6c268;color:#fff9e4}
  .btn.gold:hover{background:#b5841d}
  .btn.sm{padding:5px 9px;font-size:11.5px;border-radius:7px}
  .na-prog-bar{height:8px;border-radius:999px;background:#08141f;border:1px solid rgba(140,206,238,.2);overflow:hidden;margin:6px 0 8px}
  .na-prog-fill{height:100%;background:linear-gradient(90deg,#149464,#3be0a0);border-radius:999px;transition:width .25s ease}
  .na-bulk{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid rgba(140,206,238,.16)}
  .na-bulk label{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#bfe6fa;cursor:pointer;user-select:none}
  .na-list{display:flex;flex-direction:column;gap:6px}
  .na-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 11px;border-radius:10px;background:#0e2030;border:1px solid rgba(140,206,238,.22)}
  .na-row.risk{border-color:#e05274;background:rgba(110,24,46,.22)}
  .na-row.warn{border-color:#e09a2c;background:rgba(118,74,14,.22)}
  .na-row.verified{border-color:rgba(38,186,130,.32)}
  .pill.orange{background:#7d490d;color:#ffdca3}
  .na-ai-box{margin-top:6px;padding:7px 9px;border-radius:7px;background:#081623;border-left:3px solid #4cc4f2;font-size:12px;line-height:1.48;color:#d8effc}
  .na-ai-box.high{border-left-color:#e84b70;background:rgba(92,16,36,.42)}
  .na-ai-box.medium{border-left-color:#e89b2c;background:rgba(96,58,10,.36)}
  .na-ai-box.low{border-left-color:#e6c268;background:rgba(76,62,14,.26)}
  .na-ai-box.safe{border-left-color:#26ba82;background:rgba(12,56,42,.28);color:#b7e8d4;font-size:11.5px;padding:5px 8px}
  .na-ai-src{margin-top:5px;font-size:11px;color:#8db9d1}
  .na-ai-src summary{cursor:pointer;color:#7ed2f7;user-select:none;font-weight:700}
  .na-ai-src-item{margin-top:4px;padding:4px 6px;border-radius:5px;background:rgba(6,16,26,.65);border:1px solid rgba(140,206,238,.14)}
  .na-ai-src-item a{color:#7cd8ff;text-decoration:none;font-weight:700}
  .na-ai-src-item a:hover{text-decoration:underline}
  .na-left{display:flex;align-items:flex-start;gap:9px;min-width:0;flex:1 1 240px}
  .na-chk{width:16px;height:16px;margin-top:3px;flex:none;accent-color:#18ac74;cursor:pointer}
  .na-info{min-width:0;flex:1}
  .na-name-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px}
  .na-name{font-size:14.5px;font-weight:800;color:#ffffff;letter-spacing:.2px;word-break:break-all}
  .na-sub{font-size:11.5px;color:#8db6cc;line-height:1.45;word-break:break-word}
  .na-acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:0 1 auto}
  .na-pager{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px;padding:9px 12px;border-radius:10px;background:#0d1e2d;border:1px solid rgba(140,206,238,.2);font-size:12px;color:#a5cce0}
  .na-req-arrow{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:14px;font-weight:800}
  .na-req-old{color:#9fc4da;text-decoration:line-through;font-weight:600}
  .na-req-new{color:#ffe08a;background:rgba(230,194,104,.16);border:1px solid rgba(230,194,104,.45);padding:2px 8px;border-radius:6px}
  .act-more{margin-top:8px;border:1px solid rgba(140,206,238,.18);border-radius:8px;background:#091724;padding:6px 10px}
  .act-more>summary{cursor:pointer;font-size:12px;font-weight:700;color:#8ec5e0;list-style:none;display:flex;align-items:center;justify-content:space-between;user-select:none}
  .act-more>summary::-webkit-details-marker{display:none}
  .act-more>summary::after{content:"▾";opacity:.7;font-size:12px}
  .act-more[open]>summary::after{content:"▴"}
  .act-more-body{margin-top:8px;padding-top:8px;border-top:1px solid rgba(140,206,238,.14)}
  .mute-inline{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;padding:3px 6px;border-radius:8px;background:#0a1c2b;border:1px solid rgba(230,174,78,.36)}
  .mute-inline input{width:68px;padding:4px 7px;border-radius:6px;border:1px solid rgba(140,206,238,.28);background:#07131e;color:#eef9ff;font:700 12.5px/1.2 inherit;text-align:center}
  .mute-inline select{width:auto;padding:4px 6px;border-radius:6px;border:1px solid rgba(140,206,238,.28);background:#07131e;color:#dff4ff;font:600 12px/1.2 inherit}
  .reply-inline{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px}
  .reply-inline select{width:auto;min-width:155px;padding:6px 9px;border-radius:7px;border:1px solid rgba(140,206,238,.28);background:#081623;color:#dff4ff;font:600 12px/1.2 inherit}
  .reward-chks{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:#d6f1ff}
  .reward-chk{display:inline-flex;align-items:center;gap:4px;cursor:pointer;user-select:none;padding:3px 7px;border-radius:6px;background:rgba(16,42,62,.75);border:1px solid rgba(114,205,244,.25)}
  .reward-chk input{width:13px;height:13px;margin:0;accent-color:#26ba82}
  .triage-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;padding-top:8px;border-top:1px solid rgba(140,206,238,.16)}
  .link-btn{border:0;background:transparent;color:#7ed8ff;font:600 11.5px/1.2 inherit;cursor:pointer;padding:0 2px;text-decoration:underline}
  .link-btn:hover{color:#c0ecff}
  .ai-bar-mini{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:9px 12px;border-radius:10px;background:#0d2133;border:1px solid rgba(82,200,242,.34);margin-bottom:10px;font-size:12px}
  .plan-bridge-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:8px 0 2px;padding:7px 10px;border-radius:8px;background:rgba(16,44,62,.76);border:1px solid rgba(72,208,162,.34)}
  .plan-bridge-bar select{flex:1 1 220px;min-width:180px;max-width:340px;padding:5px 8px;border-radius:7px;border:1px solid rgba(114,205,244,.32);background:#07141f;color:#e5f7ff;font:600 12px/1.25 inherit}
  .subtab-bar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;padding:8px 10px;border-radius:10px;background:#0c1e2e;border:1px solid rgba(140,206,238,.2)}
  .subtab-btn{border:1px solid rgba(140,206,238,.24);background:#0a1927;color:#b8dbee;border-radius:8px;padding:6px 12px;font:700 12.5px/1.2 inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
  .subtab-btn:hover{border-color:rgba(140,206,238,.5);color:#fff}
  .subtab-btn.active{background:linear-gradient(180deg,#1c7eb8,#135e8f);border-color:#5ec4ff;color:#fff}
  .rescan-box{border:1px solid rgba(90,196,255,.32);border-radius:10px;padding:12px 13px;background:#0b1c2b;margin-bottom:10px}
  .rescan-hit{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 11px;border-radius:8px;border:1px solid rgba(235,96,120,.38);background:rgba(120,24,46,.16);margin-top:8px}
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div>
      <h1>hibuaa · 运营后台</h1>
    </div>
    <div style="display:flex;gap:6px;align-items:center;flex:none;flex-wrap:wrap">
      <a class="btn sm ok" href="/api/studio-cloud/page" target="_blank" rel="noopener" style="text-decoration:none">🏗️ 共创工作台</a>
      <button type="button" class="btn sm" id="btn-refresh">刷新</button>
    </div>
  </div>
  <div class="tabs" id="tabs"></div>
  <div id="app"><div class="empty">正在读取后台数据…</div></div>
</div>
<div class="toast" id="toast"></div>
<div class="lb" id="lb"><button type="button" id="lb-x">×</button><img id="lb-img" alt="原图"></div>
<script>
try {
  const u0 = new URL(location.href);
  if (u0.searchParams.has('t')) {
    u0.searchParams.delete('t');
    history.replaceState(null, '', u0.pathname + (u0.searchParams.toString() ? '?' + u0.searchParams.toString() : '') + u0.hash);
  }
} catch {}
function adminFetch(url, opts) {
  return fetch(url, opts || {});
}
function withTok(url) {
  return url;
}
let CUR_TAB = ${safeTab};
if (CUR_TAB === 'names') { CUR_TAB = 'users'; window.__userSubTab = 'risk'; }
else if (CUR_TAB === 'published') { CUR_TAB = 'events'; window.__evSubTab = 'published'; }
else if (CUR_TAB === 'reports' || CUR_TAB === 'violations') { CUR_TAB = 'moderation'; window.__modSubTab = 'violations'; }
else if (CUR_TAB === 'materials') { CUR_TAB = 'bugs'; window.__bugSubTab = 'materials'; }
else if (CUR_TAB === 'corridor') { CUR_TAB = 'security'; window.__secSubTab = 'corridor'; }
else if (CUR_TAB === 'audit') { CUR_TAB = 'security'; window.__secSubTab = 'audit'; }
else if (CUR_TAB === 'npcs' || CUR_TAB === 'kb') { CUR_TAB = 'analytics'; }
let AUDIT_DATA = null;
let AUDIT_LOADING = false;
const FOCUS_ID = ${safeFocus};
const PRESETS = ${presetsJson};
let DATA = null;

const esc = (s) => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmtTs = (t) => { if (!t) return ''; const d = new Date(t); const p = (n) => String(n).padStart(2,'0'); return p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes()); };
const todayStr = () => { const d = new Date(); const p = (n) => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__tt);
  window.__tt = setTimeout(() => el.classList.remove('show'), 2600);
}

function openLb(src) {
  document.getElementById('lb-img').src = src;
  document.getElementById('lb').classList.add('show');
}
document.getElementById('lb-x').onclick = () => document.getElementById('lb').classList.remove('show');
document.getElementById('lb').onclick = (e) => { if (e.target.id === 'lb') document.getElementById('lb').classList.remove('show'); };

function compressImgFile(file, maxDim, quality) {
  maxDim = maxDim || 1280;
  quality = quality || 0.82;
  return new Promise((resolve, reject) => {
    if (!file || !/^image\\/(jpeg|jpg|png|webp)$/i.test(file.type || '')) {
      reject(new Error('仅支持 JPG / PNG / WebP 图片'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const w0 = img.naturalWidth || img.width;
        const h0 = img.naturalHeight || img.height;
        if (!w0 || !h0) { reject(new Error('图片尺寸无效')); return; }
        if (w0 <= maxDim && h0 <= maxDim && rawUrl.length < 750 * 1024 && /^data:image\\/(jpeg|png|webp);base64,/.test(rawUrl)) {
          resolve(rawUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w0, h0));
        const cw = Math.max(1, Math.round(w0 * scale));
        const ch = Math.max(1, Math.round(h0 * scale));
        const cv = document.createElement('canvas');
        cv.width = cw;
        cv.height = ch;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        let out = cv.toDataURL('image/jpeg', quality);
        if (out.length > 1.8 * 1024 * 1024) out = cv.toDataURL('image/jpeg', 0.68);
        resolve(out);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function bindImageUploader(boxEl, opts) {
  opts = opts || {};
  const maxCount = opts.max || 3;
  const keepList = (opts.initialKeep || []).map((x) => ({ name: x.name, url: x.url }));
  const newList = [];
  const inp = boxEl.querySelector('input[type="file"]');
  const listEl = boxEl.querySelector('.up-list');
  const cntEl = boxEl.querySelector('.up-cnt');
  const pickBtn = boxEl.querySelector('.up-pick');

  function render() {
    const total = keepList.length + newList.length;
    if (cntEl) cntEl.textContent = '已选 ' + total + '/' + maxCount + ' 张（JPG/PNG/WebP，自动压缩）';
    if (pickBtn) pickBtn.disabled = total >= maxCount;
    const html = [];
    keepList.forEach((it, i) => {
      html.push(
        '<div class="up-item">' +
          '<img src="' + esc(it.url) + '" alt="已有配图" data-lb="' + esc(it.url) + '">' +
          '<span class="up-tag">已有</span>' +
          '<button type="button" class="up-del" data-rm-keep="' + i + '" title="移除此图">×</button>' +
        '</div>'
      );
    });
    newList.forEach((dataUrl, i) => {
      html.push(
        '<div class="up-item">' +
          '<img src="' + esc(dataUrl) + '" alt="新上传配图" data-lb="' + esc(dataUrl) + '">' +
          '<span class="up-tag">新增</span>' +
          '<button type="button" class="up-del" data-rm-new="' + i + '" title="移除此图">×</button>' +
        '</div>'
      );
    });
    listEl.innerHTML = html.join('');
    listEl.querySelectorAll('img[data-lb]').forEach((im) => { im.onclick = () => openLb(im.dataset.lb); });
    listEl.querySelectorAll('[data-rm-keep]').forEach((b) => {
      b.onclick = () => { keepList.splice(Number(b.dataset.rmKeep), 1); render(); };
    });
    listEl.querySelectorAll('[data-rm-new]').forEach((b) => {
      b.onclick = () => { newList.splice(Number(b.dataset.rmNew), 1); render(); };
    });
  }

  async function addFiles(files) {
    for (const f of Array.from(files || [])) {
      if (keepList.length + newList.length >= maxCount) {
        toast('每条活动最多上传 ' + maxCount + ' 张配图');
        break;
      }
      try {
        const dataUrl = await compressImgFile(f, 1280, 0.82);
        newList.push(dataUrl);
      } catch (err) {
        toast(err.message || '图片处理失败');
      }
    }
    render();
  }

  if (pickBtn && inp) pickBtn.onclick = () => inp.click();
  if (inp) {
    inp.onchange = async () => {
      const files = Array.from(inp.files || []);
      inp.value = '';
      if (files.length) await addFiles(files);
    };
  }
  boxEl.addEventListener('paste', async (e) => {
    const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
    const imgs = items.filter((it) => it.type && it.type.indexOf('image/') === 0).map((it) => it.getAsFile()).filter(Boolean);
    if (imgs.length) {
      e.preventDefault();
      await addFiles(imgs);
    }
  });

  render();
  return {
    getState: () => ({
      keepImages: keepList.map((x) => x.name),
      newImages: newList.slice(),
      total: keepList.length + newList.length,
    }),
    clear: () => {
      keepList.length = 0;
      newList.length = 0;
      render();
    },
  };
}

function uploaderBoxHtml(labelText) {
  return '<div class="fld"><label>' + esc(labelText) + '</label>' +
    '<div class="up-box" tabindex="0">' +
      '<div class="up-bar">' +
        '<button type="button" class="btn blue up-pick">📷 选择 / 上传图片</button>' +
        '<span class="up-hint up-cnt">已选 0/3 张（JPG/PNG/WebP，自动压缩）</span>' +
      '</div>' +
      '<input type="file" accept="image/jpeg,image/png,image/webp" multiple style="display:none">' +
      '<div class="up-list"></div>' +
    '</div></div>';
}

async function callAction(action, payload = {}) {
  const hdrs = { 'Content-Type': 'application/json', 'x-campus': '1' };
  const bodyObj = Object.assign({ action }, payload);
  const res = await fetch('/api/feishu/action', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify(bodyObj),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || '操作失败 (' + res.status + ')');
  return d;
}

let ANALYTICS = null;
let AN_DAYS = 14;
let AN_TREND_MODE = 'traffic';
let AN_HOUR_SCOPE = 'today';
let AN_HOUR_METRIC = 'peak';
let AN_FEAT_CAT = 'all';
let AN_FEAT_ALL = false;
let AN_AUTO = false;
let AN_TIMER = null;
let AN_LOADING = false;
let NA_DATA = null;
let NA_FILTER = 'unverified';
let NA_Q = '';
let NA_PAGE = 1;
let NA_PAGE_SIZE = 60;
let NA_LOADING = false;
let NA_SHOW_HISTORY = false;
let NA_SEARCH_TIMER = null;
let VF_DATA = null;
let VF_FILTER = 'pending';
let VF_Q = '';
let VF_PAGE = 1;
let VF_PAGE_SIZE = 20;
let VF_LOADING = false;
let VF_SEARCH_TIMER = null;
let VC_DATA = null;
let VC_SUBTAB = 'clubs';
let VC_Q = '';
let VC_LOADING = false;
let VC_REQ_SEQ = 0;

const fmtNum = (n) => Number(n || 0).toLocaleString('zh-CN');
function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return s + '秒';
  if (s < 3600) {
    const m = Math.floor(s / 60), r = s % 60;
    return m + '分' + (r ? r + '秒' : '');
  }
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h + '小时' + m + '分';
}
function fmtClock(ts) {
  if (!ts) return '-';
  const d = new Date(Number(ts) + 8 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
function fmtDeltaBadge(cur, prev) {
  const c = Number(cur || 0), p = Number(prev || 0);
  if (p <= 0 && c <= 0) return '<span class="an-delta flat">持平</span>';
  if (p <= 0) return '<span class="an-delta up">新增</span>';
  const pct = ((c - p) * 100) / p;
  if (Math.abs(pct) < 0.5) return '<span class="an-delta flat">0%</span>';
  return pct > 0
    ? '<span class="an-delta up">↑ ' + pct.toFixed(1) + '%</span>'
    : '<span class="an-delta down">↓ ' + Math.abs(pct).toFixed(1) + '%</span>';
}
function retCellBg(rate) {
  if (rate == null) return 'background:rgba(120,160,185,.08);color:#66879c';
  if (rate >= 50) return 'background:rgba(24,185,126,.46);color:#eafff6';
  if (rate >= 30) return 'background:rgba(24,168,142,.34);color:#c8fff0';
  if (rate >= 15) return 'background:rgba(36,142,204,.30);color:#c9eeff';
  if (rate > 0)   return 'background:rgba(44,114,164,.22);color:#a7d8f5';
  return 'background:rgba(95,125,145,.14);color:#7ea1b6';
}

function syncAnalyticsTimer() {
  if (AN_TIMER) { clearInterval(AN_TIMER); AN_TIMER = null; }
  if (AN_AUTO && CUR_TAB === 'analytics') {
    AN_TIMER = setInterval(() => { if (CUR_TAB === 'analytics') loadAnalytics(AN_DAYS, true); }, 30000);
  }
}

async function loadAnalytics(days, silent) {
  AN_DAYS = days || AN_DAYS || 14;
  AN_LOADING = true;
  if (!silent && CUR_TAB === 'analytics' && !ANALYTICS) renderBody();
  try {
    const res = await adminFetch('/api/feishu/analytics?days=' + encodeURIComponent(AN_DAYS));
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || '加载运营数据失败');
    ANALYTICS = d;
    if (DATA && DATA.counts && d.realtime) {
      DATA.counts.liveOnline = d.realtime.total || 0;
      renderTabs();
    }
  } catch (err) {
    if (!silent) toast(err.message || '加载运营数据失败');
  } finally {
    AN_LOADING = false;
    if (CUR_TAB === 'analytics') renderBody();
  }
}

let WB_IME_COMPOSING = false;
let WB_PENDING_RENDER = false;
let NA_REQ_SEQ = 0;
let VF_REQ_SEQ = 0;

function bindImeSearch(el, onCommit, delayMs) {
  if (!el) return;
  let composing = false;
  let timer = null;
  const trigger = (val, immediate) => {
    clearTimeout(timer);
    if (!immediate && delayMs > 0) {
      timer = setTimeout(() => {
        if (composing || WB_IME_COMPOSING) return;
        onCommit(val);
      }, delayMs);
    } else {
      onCommit(val);
    }
  };
  el.addEventListener('compositionstart', () => {
    composing = true;
    WB_IME_COMPOSING = true;
    clearTimeout(timer);
  });
  el.addEventListener('compositionend', () => {
    composing = false;
    WB_IME_COMPOSING = false;
    const hadPending = WB_PENDING_RENDER;
    WB_PENDING_RENDER = false;
    const val = el.value;
    trigger(val, false);
    if (hadPending && !(delayMs > 0)) renderBody();
  });
  el.addEventListener('blur', () => {
    if (composing) {
      composing = false;
      WB_IME_COMPOSING = false;
      if (WB_PENDING_RENDER) {
        WB_PENDING_RENDER = false;
        renderBody();
      }
    }
  });
  el.addEventListener('input', (e) => {
    if (composing || WB_IME_COMPOSING || (e && e.isComposing)) return;
    trigger(el.value, false);
  });
}

async function loadNameAudit(opts, silent) {
  if (opts) {
    if (opts.filter !== undefined) NA_FILTER = opts.filter;
    if (opts.q !== undefined) NA_Q = opts.q;
    if (opts.page !== undefined) NA_PAGE = Math.max(1, Number(opts.page) || 1);
    if (opts.pageSize !== undefined) NA_PAGE_SIZE = Math.max(10, Math.min(200, Number(opts.pageSize) || 60));
  }
  const reqSeq = ++NA_REQ_SEQ;
  NA_LOADING = true;
  if (!silent && (CUR_TAB === 'names' || (CUR_TAB === 'users' && window.__userSubTab === 'risk')) && !NA_DATA) renderBody();
  try {
    const qs = 'filter=' + encodeURIComponent(NA_FILTER) +
      '&q=' + encodeURIComponent(String(NA_Q || '').trim()) +
      '&page=' + encodeURIComponent(NA_PAGE) +
      '&pageSize=' + encodeURIComponent(NA_PAGE_SIZE);
    const res = await adminFetch('/api/feishu/name-audit?' + qs);
    const d = await res.json().catch(() => ({}));
    if (reqSeq !== NA_REQ_SEQ) return;
    if (!res.ok) throw new Error(d.error || '加载 ID 核验队列失败');
    NA_DATA = d;
    if (DATA && DATA.counts && d.stats) {
      DATA.counts.totalUsers = d.stats.totalUsers;
      DATA.counts.verifiedUsers = d.stats.verifiedUsers;
      DATA.counts.unverifiedUsers = d.stats.unverifiedUsers;
      renderTabs();
    }
  } catch (err) {
    if (reqSeq !== NA_REQ_SEQ) return;
    if (!silent) toast(err.message || '加载 ID 核验队列失败');
  } finally {
    if (reqSeq === NA_REQ_SEQ) {
      NA_LOADING = false;
      if (CUR_TAB === 'names' || (CUR_TAB === 'users' && window.__userSubTab === 'risk')) renderBody();
    }
  }
}

async function loadVerifArchive(opts, silent) {
  if (opts) {
    if (opts.filter !== undefined) VF_FILTER = opts.filter;
    if (opts.q !== undefined) VF_Q = opts.q;
    if (opts.page !== undefined) VF_PAGE = Math.max(1, Number(opts.page) || 1);
    if (opts.pageSize !== undefined) VF_PAGE_SIZE = Math.max(5, Math.min(100, Number(opts.pageSize) || 20));
  }
  const reqSeq = ++VF_REQ_SEQ;
  VF_LOADING = true;
  if (!silent && CUR_TAB === 'verifs' && !VF_DATA) renderBody();
  try {
    const qs = 'filter=' + encodeURIComponent(VF_FILTER) +
      '&q=' + encodeURIComponent(String(VF_Q || '').trim()) +
      '&page=' + encodeURIComponent(VF_PAGE) +
      '&pageSize=' + encodeURIComponent(VF_PAGE_SIZE);
    const res = await adminFetch('/api/feishu/verifs?' + qs);
    const d = await res.json().catch(() => ({}));
    if (reqSeq !== VF_REQ_SEQ) return;
    if (!res.ok) throw new Error(d.error || '加载实名认证档案失败');
    VF_DATA = d;
    if (DATA && DATA.counts && d.stats) {
      DATA.counts.pendingVerifs = d.stats.pending;
      DATA.counts.totalVerifArchive = d.stats.total;
      renderTabs();
    }
  } catch (err) {
    if (reqSeq !== VF_REQ_SEQ) return;
    if (!silent) toast(err.message || '加载实名认证档案失败');
  } finally {
    if (reqSeq === VF_REQ_SEQ) {
      VF_LOADING = false;
      if (CUR_TAB === 'verifs') renderBody();
    }
  }
}

async function loadAuditLogs(silent) {
  if (AUDIT_LOADING) return;
  AUDIT_LOADING = true;
  if (!silent && CUR_TAB === 'security' && window.__secSubTab === 'audit' && !AUDIT_DATA) renderBody();
  try {
    const res = await adminFetch('/api/feishu/audit-logs?limit=150');
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || '加载审计日志失败');
    AUDIT_DATA = Array.isArray(d.logs) ? d.logs : [];
  } catch (err) {
    if (!silent) toast(err.message || '加载审计日志失败');
  } finally {
    AUDIT_LOADING = false;
    if (CUR_TAB === 'security' && window.__secSubTab === 'audit') renderBody();
  }
}

async function loadCommunityAdmin(opts, silent) {
  if (opts && opts.q !== undefined) VC_Q = opts.q;
  const reqSeq = ++VC_REQ_SEQ;
  VC_LOADING = true;
  if (!silent && CUR_TAB === 'community' && !VC_DATA) renderBody();
  try {
    const res = await adminFetch('/api/feishu/community?q=' + encodeURIComponent(String(VC_Q || '').trim()));
    const d = await res.json().catch(() => ({}));
    if (reqSeq !== VC_REQ_SEQ) return;
    if (!res.ok) throw new Error(d.error || '加载虚拟社区监管数据失败');
    VC_DATA = d;
    if (DATA && DATA.counts && d.counts) {
      DATA.counts.communityClubs = d.counts.clubs || 0;
      renderTabs();
    }
  } catch (err) {
    if (reqSeq !== VC_REQ_SEQ) return;
    if (!silent) toast(err.message || '加载虚拟社区监管数据失败');
  } finally {
    if (reqSeq === VC_REQ_SEQ) {
      VC_LOADING = false;
      if (CUR_TAB === 'community') renderBody();
    }
  }
}

function computeBugStateSig(d) {
  if (!d) return '';
  const ai = d.bugAi || {};
  const list = Array.isArray(d.bugReports) ? d.bugReports : [];
  return String(!!ai.workerOnline) + '|' + String(ai.mode || '') + '|' + list.map((b) =>
    b.id + ':' + b.status + ':' + (b.replies ? b.replies.length : 0) + ':' + (b.aiJob ? (b.aiJob.phase + '@' + (b.aiJob.updated || 0)) : '')
  ).join(',');
}

function scheduleBugAiPollIfNeeded() {
  if (window.__bugAiPollTimer) { clearTimeout(window.__bugAiPollTimer); window.__bugAiPollTimer = null; }
  if (CUR_TAB !== 'bugs' || !DATA) return;
  const allBugs = DATA.bugReports || [];
  const hasRunningJob = allBugs.some((x) => x.aiJob && ['queued_investigate', 'investigating', 'queued_fix', 'fixing', 'queued_deploy', 'deploying'].includes(x.aiJob.phase));
  if (!hasRunningJob) return;
  window.__bugAiPollTimer = setTimeout(() => {
    if (CUR_TAB !== 'bugs') return;
    loadAll({ silent: true });
  }, 8000);
}

async function loadAll(opts) {
  const silent = !!(opts && opts.silent);
  const prevBugSig = computeBugStateSig(DATA);
  try {
    const res = await adminFetch('/api/feishu/data');
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || '加载失败');
    DATA = d;
    const isFirstInit = !window.__tabsInited;
    window.__tabsInited = true;
    renderTabs(isFirstInit);
    if (CUR_TAB === 'analytics') {
      await loadAnalytics(AN_DAYS, true);
    } else if (CUR_TAB === 'security' && window.__secSubTab === 'audit') {
      await loadAuditLogs(true);
    } else if (CUR_TAB === 'names' || (CUR_TAB === 'users' && window.__userSubTab === 'risk')) {
      await loadNameAudit(null, true);
    } else if (CUR_TAB === 'verifs') {
      await loadVerifArchive(null, true);
    } else if (CUR_TAB === 'community') {
      await loadCommunityAdmin(null, true);
    } else if (silent && CUR_TAB === 'bugs') {
      const nextBugSig = computeBugStateSig(d);
      const ae = document.activeElement;
      const typing = !!(ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT'));
      const hasDraft = Array.from(document.querySelectorAll('[data-bug-reply]')).some((el) => el.value && el.value.trim().length > 0);
      const hasOpenDetail = !!document.querySelector('#app details[open]');
      if (nextBugSig === prevBugSig || typing || hasDraft || hasOpenDetail) {
        scheduleBugAiPollIfNeeded();
        return;
      }
      renderBody();
    } else {
      renderBody();
    }
  } catch (err) {
    if (!silent) {
      document.getElementById('app').innerHTML = '<div class="empty">' + esc(err.message) + '</div>';
    } else if (CUR_TAB === 'bugs') {
      scheduleBugAiPollIfNeeded();
    }
  }
}

function presetOptions(campus, curVenue) {
  const list = PRESETS.filter((p) => p.campus === campus);
  const hit = list.find((p) => p.venue === curVenue || (curVenue && curVenue.includes(p.venue)));
  return '<option value="">-- 选择预设建筑（自动定位坐标） --</option>' +
    list.map((p) => '<option value="' + esc(p.id) + '"' + (hit && hit.id === p.id ? ' selected' : '') + '>' + esc(p.venue) + '</option>').join('');
}

function studioModuleOptionsHtml(selectedId, onlyBuildings) {
  const mods = Array.isArray(DATA && DATA.studioModules) ? DATA.studioModules : [];
  const blds = mods.filter((m) => m.kind === 'building');
  const syss = onlyBuildings ? [] : mods.filter((m) => m.kind !== 'building');
  const opt = (m) => '<option value="' + esc(m.id) + '"' + (m.id === selectedId ? ' selected' : '') + '>' + esc(m.label || m.name) + '</option>';
  let html = '<option value="">-- 选择归属模块 --</option>';
  if (syss.length) html += '<optgroup label="🎮 玩法与系统模块">' + syss.map(opt).join('') + '</optgroup>';
  if (blds.length) html += '<optgroup label="🏛️ 建筑与校园空间">' + blds.map(opt).join('') + '</optgroup>';
  return html;
}

function studioModuleLabel(modId) {
  const mods = Array.isArray(DATA && DATA.studioModules) ? DATA.studioModules : [];
  const hit = mods.find((m) => m.id === modId);
  return hit ? (hit.label || hit.name) : String(modId || '');
}

async function runFullNameRescan(opts) {
  const scope = (opts && opts.scope) || window.__rescanScope || 'all';
  const useWordList = (opts && opts.useWordList !== undefined) ? !!opts.useWordList : (window.__rescanUseWords !== false);
  const customPattern = (opts && opts.customPattern !== undefined) ? String(opts.customPattern) : String(window.__rescanPattern || '');
  window.__rescanScope = scope;
  window.__rescanUseWords = useWordList;
  window.__rescanPattern = customPattern;
  window.__rescanLoading = true;
  renderBody();
  try {
    const r = await callAction('user_rescan_names', { scope, useWordList, customPattern });
    window.__rescanResult = r;
    toast('🔎 全库重筛完成：共扫描 ' + r.scanned + ' 个账号，命中 ' + r.hitCount + ' 个风险 ID');
  } catch (err) {
    toast(err.message || '全库重筛失败');
  } finally {
    window.__rescanLoading = false;
    renderBody();
  }
}

function renderTabs(centerActive) {
  const c = DATA.counts || {};
  const liveTxt = (c.liveOnline || 0) + '在线';
  const sec24 = (c.security24h || 0);
  const userBadge = (c.pendingNameReqs || 0) > 0
    ? (c.pendingNameReqs + '改名')
    : ((c.unverifiedUsers || 0) > 0 ? (c.unverifiedUsers + '待查') : (c.totalUsers || 0));
  const verifBadge = (c.pendingVerifs || 0) > 0
    ? (c.pendingVerifs + '待审')
    : ((c.totalVerifArchive || 0) > 0 ? (c.totalVerifArchive + '留存') : 0);
  const modAlertTotal = (c.pendingAppeals || 0) + (c.pendingSevereAlerts || 0) + (c.pendingViolations || 0);
  const modBadge = modAlertTotal > 0 ? (modAlertTotal + '待审') : (c.moderationWords || 0);
  const bugMatTotal = (c.openBugs || 0) + (c.pendingMaterials || 0);
  const evBadge = (c.pendingEvents || 0) > 0
    ? (c.pendingEvents + '待审')
    : ((c.publishedEvents || 0) + '在线');
  const rqCounts = (DATA.releaseQueue && DATA.releaseQueue.counts) || {};
  const rqReady = rqCounts.ready || 0;
  const rqActive = (rqCounts.building || 0) + (rqCounts.queuedBuild || 0) + (rqCounts.releasing || 0) + (rqCounts.queuedRelease || 0);
  const rqBadge = rqReady > 0 ? (rqReady + '就绪') : (rqActive > 0 ? (rqActive + '进行中') : 0);
  const defs = [
    ['analytics', '📊 运营数据', liveTxt],
    ['security', '🛡️ 攻击与反作弊', sec24 > 0 ? (sec24 + '条/24h') : 0, sec24 > 0],
    ['moderation', '⚖️ 违规与词库', modBadge, modAlertTotal > 0],
    ['users', '👥 账号与 ID', userBadge, (c.pendingNameReqs || 0) > 0],
    ['verifs', '🎓 身份认证', verifBadge],
    ['bugs', '🐛 BUG/素材', bugMatTotal],
    ['community', '🏠 社区监管', c.communityClubs || 0],
    ['events', '📌 校园活动', evBadge, (c.pendingEvents || 0) > 0],
    ['releases', '📦 待发版', rqBadge, rqReady > 0],
  ];
  const el = document.getElementById('tabs');
  const prevLeft = el.scrollLeft;
  el.innerHTML = defs.map(([id, label, n, hot]) =>
    '<button type="button" class="tab' + (CUR_TAB === id ? ' active' : '') + '" data-tab="' + id + '">' +
    label + '<span class="badge"' + (hot ? ' style="background:#dc2626;color:#fff;font-weight:700"' : '') + '>' + esc(n) + '</span></button>'
  ).join('');
  el.querySelectorAll('.tab').forEach((b) => {
    b.onclick = () => {
      CUR_TAB = b.dataset.tab;
      window.__resetScrollOnRender = true;
      renderTabs(true);
      syncAnalyticsTimer();
      if (CUR_TAB === 'analytics' && !ANALYTICS) {
        renderBody();
        loadAnalytics(AN_DAYS, false);
      } else if (CUR_TAB === 'security' && window.__secSubTab === 'audit') {
        renderBody();
        loadAuditLogs(false);
      } else if (CUR_TAB === 'users' && window.__userSubTab === 'risk') {
        renderBody();
        loadNameAudit(null, !NA_DATA ? false : true);
      } else if (CUR_TAB === 'verifs') {
        renderBody();
        loadVerifArchive(null, !VF_DATA ? false : true);
      } else if (CUR_TAB === 'community') {
        renderBody();
        loadCommunityAdmin(null, !VC_DATA ? false : true);
      } else {
        renderBody();
      }
    };
  });
  const actTab = el.querySelector('.tab.active');
  if (centerActive && actTab) {
    el.scrollLeft = Math.max(0, actTab.offsetLeft - Math.max(0, (el.clientWidth - actTab.offsetWidth) / 2));
  } else {
    el.scrollLeft = prevLeft;
  }
}

function buildRealtimeCurveSvg(points) {
  const W = 760, H = 210, padL = 42, padR = 16, padT = 16, padB = 28;
  const cw = W - padL - padR, ch = H - padT - padB;
  const list = Array.isArray(points) && points.length ? points : [{ ts: Date.now(), total: 0, loggedIn: 0 }];
  let maxY = 4;
  list.forEach((p) => { if ((p.total || 0) > maxY) maxY = p.total; });
  maxY = Math.ceil(maxY * 1.15);
  const xAt = (i) => list.length <= 1 ? padL + cw / 2 : padL + (i / (list.length - 1)) * cw;
  const yAt = (v) => padT + ch - (Math.max(0, Number(v || 0)) / maxY) * ch;

  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const val = Math.round((maxY * g) / 4);
    const y = yAt(val).toFixed(1);
    grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(140,206,238,0.14)" stroke-dasharray="3,3"/>';
    grid += '<text x="' + (padL - 6) + '" y="' + (Number(y) + 4) + '" text-anchor="end" fill="#7da7bf" font-size="10.5">' + val + '</text>';
  }
  const totPts = list.map((p, i) => xAt(i).toFixed(1) + ',' + yAt(p.total).toFixed(1));
  const logPts = list.map((p, i) => xAt(i).toFixed(1) + ',' + yAt(p.loggedIn).toFixed(1));
  const areaD = list.length >= 2
    ? 'M ' + xAt(0).toFixed(1) + ',' + (padT + ch) + ' L ' + totPts.join(' L ') + ' L ' + xAt(list.length - 1).toFixed(1) + ',' + (padT + ch) + ' Z'
    : '';
  let xTicks = '';
  const step = Math.max(1, Math.floor(list.length / 6));
  for (let i = 0; i < list.length; i += step) {
    xTicks += '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#7da7bf" font-size="10.5">' + fmtClock(list[i].ts) + '</text>';
  }
  if (list.length > 1) {
    xTicks += '<text x="' + xAt(list.length - 1).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="end" fill="#9bd8f5" font-size="10.5">此刻</text>';
  }
  const last = list[list.length - 1];
  const lastDot = '<circle cx="' + xAt(list.length - 1).toFixed(1) + '" cy="' + yAt(last.total).toFixed(1) + '" r="4" fill="#53d6ff" stroke="#08141f" stroke-width="1.5"><title>' + fmtClock(last.ts) + ' 总在线 ' + last.total + ' / 登录 ' + last.loggedIn + '</title></circle>';
  return '<svg class="an-svg" viewBox="0 0 ' + W + ' ' + H + '">' +
    grid +
    (areaD ? '<path d="' + areaD + '" fill="rgba(76,204,242,0.16)"/>' : '') +
    (list.length >= 2 ? '<polyline fill="none" stroke="#53d6ff" stroke-width="2.2" points="' + totPts.join(' ') + '"/>' : '') +
    (list.length >= 2 ? '<polyline fill="none" stroke="#3be0a0" stroke-width="1.8" stroke-dasharray="4,2" points="' + logPts.join(' ') + '"/>' : '') +
    lastDot + xTicks + '</svg>' +
    '<div class="an-legend"><span><i class="an-dot" style="background:#53d6ff"></i>总同时在线（近24小时采样）</span><span><i class="an-dot" style="background:#3be0a0"></i>已登录在线</span></div>';
}

function buildTrendSvg(series, mode) {
  const W = 760, H = 220, padL = 44, padR = 44, padT = 18, padB = 30;
  const cw = W - padL - padR, ch = H - padT - padB;
  const list = Array.isArray(series) ? series : [];
  if (!list.length) return '<div class="empty">暂无趋势数据</div>';

  const cfg = mode === 'users'
    ? { k1: 'dau', l1: '活跃用户 (DAU)', c1: '#23b981', k2: 'reg', l2: '新增注册', c2: '#f26b95' }
    : (mode === 'online'
      ? { k1: 'clicks', l1: '功能点击量', c1: '#2d8bd4', k2: 'peakOnline', l2: '最高同时在线', c2: '#f5ca5a' }
      : { k1: 'pv', l1: '访问量 (PV)', c1: '#2889c8', k2: 'uv', l2: '独立访客 (UV)', c2: '#f5ca5a' });

  let max1 = 1, max2 = 1;
  list.forEach((r) => {
    if (Number(r[cfg.k1] || 0) > max1) max1 = Number(r[cfg.k1] || 0);
    if (Number(r[cfg.k2] || 0) > max2) max2 = Number(r[cfg.k2] || 0);
  });
  const dualAxis = max1 > max2 * 2.5 || max2 > max1 * 2.5;
  const top1 = Math.max(4, Math.ceil((dualAxis ? max1 : Math.max(max1, max2)) * 1.18));
  const top2 = dualAxis ? Math.max(4, Math.ceil(max2 * 1.18)) : top1;

  const slotW = cw / list.length;
  const barW = Math.max(6, Math.min(28, slotW * 0.56));
  const cxAt = (i) => padL + slotW * (i + 0.5);
  const y1At = (v) => padT + ch - (Math.max(0, Number(v || 0)) / top1) * ch;
  const y2At = (v) => padT + ch - (Math.max(0, Number(v || 0)) / top2) * ch;

  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const v1 = Math.round((top1 * g) / 4);
    const v2 = Math.round((top2 * g) / 4);
    const y = (padT + ch - (ch * g) / 4).toFixed(1);
    grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(140,206,238,0.13)" stroke-dasharray="3,3"/>';
    grid += '<text x="' + (padL - 6) + '" y="' + (Number(y) + 4) + '" text-anchor="end" fill="' + cfg.c1 + '" font-size="10.5">' + v1 + '</text>';
    if (dualAxis) {
      grid += '<text x="' + (W - padR + 6) + '" y="' + (Number(y) + 4) + '" text-anchor="start" fill="' + cfg.c2 + '" font-size="10.5">' + v2 + '</text>';
    }
  }

  let bars = '', linePts = [], dots = '', xLbls = '';
  const lblStep = list.length > 16 ? 3 : (list.length > 9 ? 2 : 1);
  list.forEach((r, i) => {
    const cx = cxAt(i);
    const v1 = Number(r[cfg.k1] || 0);
    const v2 = Number(r[cfg.k2] || 0);
    const y1 = y1At(v1);
    const y2 = y2At(v2);
    const bh = Math.max(1, padT + ch - y1);
    const tip = esc(r.day + ' | ' + cfg.l1 + ': ' + v1 + ' | ' + cfg.l2 + ': ' + v2);
    bars += '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + cfg.c1 + '" fill-opacity="0.62"><title>' + tip + '</title></rect>';
    linePts.push(cx.toFixed(1) + ',' + y2.toFixed(1));
    dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="3.6" fill="' + cfg.c2 + '" stroke="#08141f" stroke-width="1.4"><title>' + tip + '</title></circle>';
    if (i % lblStep === 0 || i === list.length - 1) {
      xLbls += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#89b4cb" font-size="10.5">' + esc(r.label) + '</text>';
    }
  });

  return '<svg class="an-svg" viewBox="0 0 ' + W + ' ' + H + '">' +
    grid + bars +
    (linePts.length >= 2 ? '<polyline fill="none" stroke="' + cfg.c2 + '" stroke-width="2.4" points="' + linePts.join(' ') + '"/>' : '') +
    dots + xLbls + '</svg>' +
    '<div class="an-legend">' +
      '<span><i class="an-dot" style="background:' + cfg.c1 + '"></i>' + cfg.l1 + (dualAxis ? '（左轴）' : '') + '</span>' +
      '<span><i class="an-dot" style="background:' + cfg.c2 + '"></i>' + cfg.l2 + (dualAxis ? '（右轴）' : '') + '</span>' +
      '<span style="color:#789fb5">悬停柱条/圆点可查看精确数值</span>' +
    '</div>';
}

function buildHourlySvg(rows, metric) {
  const W = 520, H = 200, padL = 36, padR = 10, padT = 16, padB = 26;
  const cw = W - padL - padR, ch = H - padT - padB;
  const list = Array.isArray(rows) && rows.length === 24 ? rows : [];
  const field = metric === 'pv' ? 'pv' : (metric === 'uv' ? 'activeUv' : 'peakOnline');
  const label = metric === 'pv' ? '访问 PV' : (metric === 'uv' ? '活跃 UV' : '同时在线峰值');
  let maxV = 1, peakH = -1, peakVal = 0;
  list.forEach((r) => {
    const v = Number(r[field] || 0);
    if (v > maxV) maxV = v;
    if (v > peakVal) { peakVal = v; peakH = r.hour; }
  });
  const top = Math.max(4, Math.ceil(maxV * 1.18));
  const slotW = cw / 24;
  const barW = Math.max(8, slotW * 0.68);

  let grid = '';
  for (let g = 0; g <= 3; g++) {
    const val = Math.round((top * g) / 3);
    const y = (padT + ch - (ch * g) / 3).toFixed(1);
    grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(140,206,238,0.13)" stroke-dasharray="3,3"/>';
    grid += '<text x="' + (padL - 5) + '" y="' + (Number(y) + 4) + '" text-anchor="end" fill="#7da7bf" font-size="10">' + val + '</text>';
  }
  let bars = '', xLbls = '';
  list.forEach((r, i) => {
    const v = Number(r[field] || 0);
    const cx = padL + slotW * (i + 0.5);
    const y = padT + ch - (v / top) * ch;
    const bh = Math.max(v > 0 ? 3 : 1, padT + ch - y);
    const isPeak = peakVal > 0 && r.hour === peakH;
    const fill = isPeak ? '#f5ca5a' : '#35a9e0';
    const tip = esc(r.label + '–' + String(r.hour).padStart(2, '0') + ':59 | 峰值在线: ' + r.peakOnline + ' | 活跃UV: ' + r.activeUv + ' | PV: ' + r.pv + ' | 点击: ' + r.clicks);
    bars += '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2.5" fill="' + fill + '" fill-opacity="' + (v > 0 ? '0.88' : '0.2') + '"><title>' + tip + '</title></rect>';
    if (i % 3 === 0 || i === 23) {
      xLbls += '<text x="' + cx.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" fill="#89b4cb" font-size="10">' + String(i).padStart(2, '0') + '</text>';
    }
  });
  const peakInfo = peakVal > 0
    ? '<span class="pill gold">高峰 ' + String(peakH).padStart(2, '0') + ':00–' + String(peakH).padStart(2, '0') + ':59 (' + peakVal + ')</span>'
    : '<span class="pill">等待时段数据累积</span>';
  return '<svg class="an-svg" viewBox="0 0 ' + W + ' ' + H + '">' + grid + bars + xLbls + '</svg>' +
    '<div class="an-legend" style="justify-content:space-between"><span><i class="an-dot" style="background:#35a9e0"></i>' + label + '（北京时间 00–23 点）</span>' + peakInfo + '</div>';
}

function renderAnalyticsTab(app) {
  if (!ANALYTICS) {
    app.innerHTML = '<div class="empty">' + (AN_LOADING ? '正在聚合运营数据…' : '暂无运营数据，请点刷新') + '</div>';
    return;
  }
  const an = ANALYTICS;
  const s = an.summary || {};
  const rt = an.realtime || {};
  const meta = an.meta || {};
  const daysLbl = AN_DAYS === 1 ? '今日' : ('近' + AN_DAYS + '天');
  const fmtRetShort = (r) => (r && r.rate != null ? r.rate + '%' : '—');
  const fmtRetDetail = (r) => (r && r.rate != null ? (r.retained + '/' + r.cohort + '人') : '未满窗口期');

  const toolbarHtml = '<div class="card" style="padding:10px 13px">' +
    '<div class="an-toolbar">' +
      '<div class="an-seg" id="an-days-seg">' +
        [1, 7, 14, 30].map((d) => '<button type="button" data-andays="' + d + '" class="' + (AN_DAYS === d ? 'on' : '') + '">' + (d === 1 ? '今日' : '近 ' + d + ' 天') + '</button>').join('') +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
        '<button type="button" class="btn' + (AN_AUTO ? ' ok' : '') + '" id="btn-an-auto">' + (AN_AUTO ? '⏱️ 自动刷新中 (30s)' : '⏱️ 自动刷新') + '</button>' +
        '<a class="btn blue" style="text-decoration:none" href="' + esc(withTok('/api/feishu/analytics.csv?days=' + encodeURIComponent(AN_DAYS))) + '">📥 导出 CSV</a>' +
        '<button type="button" class="btn primary" id="btn-an-push">📣 推飞书日报</button>' +
      '</div>' +
    '</div>' +
  '</div>';

  const zonesHtml = (rt.zones && rt.zones.length)
    ? '<div class="an-zones"><span style="font-size:11.5px;color:#8bb6cd;align-self:center">📍 实时区域分布：</span>' +
        rt.zones.map((z) => '<span class="an-chip">' + esc(z.name) + ' <b>' + z.count + '</b></span>').join('') + '</div>'
    : '';

  const liveHtml = '<div class="card an-live">' +
    '<div class="an-live-main">' +
      '<span class="an-pulse"></span>' +
      '<div>' +
        '<div style="font-size:11.5px;color:#8fc7e3;font-weight:700">当前实时同时在线</div>' +
        '<div class="an-live-num">' + fmtNum(rt.total) + ' <span style="font-size:13px;font-weight:600;color:#8fe3ff">人</span></div>' +
      '</div>' +
      '<div class="an-live-meta">' +
        '已登录 <b>' + fmtNum(rt.loggedIn) + '</b> · 游客 <b>' + fmtNum(rt.guests) + '</b><br>' +
        '主校园 <b>' + fmtNum(rt.campus) + '</b> · 虚拟社区 <b>' + fmtNum(rt.community) + '</b> · 无畏北航 <b>' + fmtNum(rt.shooter) + '</b>' +
      '</div>' +
    '</div>' +
    '<div class="an-live-meta" style="text-align:right">' +
      '今日最高峰值 <b style="color:#ffe08a">' + fmtNum(rt.todayPeak) + ' 人</b>' + (rt.todayPeakAt ? '（' + fmtClock(rt.todayPeakAt) + '）' : '') + '<br>' +
      '内存 <b>' + (meta.rssMB || 0) + ' MB</b> · 运行 ' + fmtDur(meta.uptimeSec || 0) +
    '</div>' +
    zonesHtml +
  '</div>';

  const kpisHtml = '<div class="an-kpis">' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>🌐 ' + daysLbl + '访问量 (PV / UV)</span>' + fmtDeltaBadge(AN_DAYS === 1 ? s.todayPv : s.periodPv, AN_DAYS === 1 ? s.yesterdayPv : s.prevPeriodPv) + '</div>' +
      '<div class="an-kpi-val">' + fmtNum(AN_DAYS === 1 ? s.todayPv : s.periodPv) + ' <span style="font-size:14px;color:#7ecdf2">/ ' + fmtNum(AN_DAYS === 1 ? s.todayUv : s.periodUv) + '</span></div>' +
      '<div class="an-kpi-sub">今日 PV ' + fmtNum(s.todayPv) + ' · UV ' + fmtNum(s.todayUv) + '（登录 ' + fmtNum(s.todayLoginUv) + ' / 游客 ' + fmtNum(s.todayGuestUv) + '）</div>' +
    '</div>' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>📝 ' + daysLbl + '新增注册</span>' + fmtDeltaBadge(AN_DAYS === 1 ? s.todayReg : s.periodReg, AN_DAYS === 1 ? s.yesterdayReg : s.prevPeriodReg) + '</div>' +
      '<div class="an-kpi-val">' + fmtNum(AN_DAYS === 1 ? s.todayReg : s.periodReg) + ' <span style="font-size:13px;color:#93bdd4">/ 累计 ' + fmtNum(s.totalUsers) + '</span></div>' +
      '<div class="an-kpi-sub">今日 +' + fmtNum(s.todayReg) + ' · 北航认证 ' + (s.verifiedRate || 0) + '% · 绑邮箱 ' + (s.emailBoundRate || 0) + '%</div>' +
    '</div>' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>🔥 活跃用户 (DAU / WAU / MAU)</span>' + fmtDeltaBadge(s.todayDau, s.yesterdayDau) + '</div>' +
      '<div class="an-kpi-val">' + fmtNum(s.todayDau) + ' <span style="font-size:13px;color:#93bdd4">/ ' + fmtNum(s.wau) + ' / ' + fmtNum(s.mau) + '</span></div>' +
      '<div class="an-kpi-sub">昨日 DAU ' + fmtNum(s.yesterdayDau) + ' · 粘性 DAU/MAU <b>' + (s.stickiness || 0) + '%</b></div>' +
    '</div>' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>⏱️ 平均单次在线时长</span><span class="pill">' + fmtNum(s.totalSessions) + ' 次会话</span></div>' +
      '<div class="an-kpi-val">' + fmtDur(s.avgSessionSec) + '</div>' +
      '<div class="an-kpi-sub">今日人均 ' + fmtDur(s.avgDailyUserSec) + ' · ' + daysLbl + '累计 ' + ((Number(s.periodOnlineSec || 0) / 3600).toFixed(1)) + ' 小时</div>' +
    '</div>' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>🧲 核心留存率 (D1 / D7)</span><span class="pill green">Cohort</span></div>' +
      '<div class="an-kpi-val">' + fmtRetShort(s.d1Retention) + ' <span style="font-size:14px;color:#8be9b8">/ ' + fmtRetShort(s.d7Retention) + '</span></div>' +
      '<div class="an-kpi-sub">D1 ' + fmtRetDetail(s.d1Retention) + ' · D3 ' + fmtRetShort(s.d3Retention) + ' · D7 ' + fmtRetDetail(s.d7Retention) + '</div>' +
    '</div>' +
    '<div class="an-kpi">' +
      '<div class="an-kpi-lbl"><span>🖱️ ' + daysLbl + '功能点击量</span>' + fmtDeltaBadge(AN_DAYS === 1 ? s.todayClicks : s.periodClicks, AN_DAYS === 1 ? 0 : s.prevPeriodClicks) + '</div>' +
      '<div class="an-kpi-val">' + fmtNum(AN_DAYS === 1 ? s.todayClicks : s.periodClicks) + '</div>' +
      '<div class="an-kpi-sub">今日点击 ' + fmtNum(s.todayClicks) + ' 次 · 访客注册转化 ' + (s.regConversionRate || 0) + '%</div>' +
    '</div>' +
  '</div>';

  const trendCardHtml = '<div class="card">' +
    '<div class="chead" style="flex-wrap:wrap">' +
      '<span>📈 ' + (AN_DAYS === 1 ? '近 24 小时实时在线趋势' : daysLbl + '核心增长趋势') + '</span>' +
      (AN_DAYS > 1 ? '<div class="an-seg sm" id="an-trend-seg">' +
        '<button type="button" data-tmode="traffic" class="' + (AN_TREND_MODE === 'traffic' ? 'on' : '') + '">访问 PV/UV</button>' +
        '<button type="button" data-tmode="users" class="' + (AN_TREND_MODE === 'users' ? 'on' : '') + '">DAU / 注册</button>' +
        '<button type="button" data-tmode="online" class="' + (AN_TREND_MODE === 'online' ? 'on' : '') + '">点击 / 峰值在线</button>' +
      '</div>' : '<span class="pill">每 2 分钟自动采样</span>') +
    '</div>' +
    '<div class="an-chart-wrap">' + (AN_DAYS === 1 ? buildRealtimeCurveSvg(rt.recentSeries) : buildTrendSvg(an.dailySeries, AN_TREND_MODE)) + '</div>' +
  '</div>';

  const hourRows = AN_HOUR_SCOPE === 'period' ? (an.hourlyPeriodAvg || []) : (an.hourlyToday || []);
  const hourlyCardHtml = '<div class="card">' +
    '<div class="chead" style="flex-wrap:wrap">' +
      '<span>🕒 24 小时在线与活跃时段分布</span>' +
      '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
        '<div class="an-seg sm" id="an-hscope-seg">' +
          '<button type="button" data-hscope="today" class="' + (AN_HOUR_SCOPE === 'today' ? 'on' : '') + '">今日</button>' +
          '<button type="button" data-hscope="period" class="' + (AN_HOUR_SCOPE === 'period' ? 'on' : '') + '">' + daysLbl + '均值</button>' +
        '</div>' +
        '<div class="an-seg sm" id="an-hmet-seg">' +
          '<button type="button" data-hmet="peak" class="' + (AN_HOUR_METRIC === 'peak' ? 'on' : '') + '">峰值在线</button>' +
          '<button type="button" data-hmet="uv" class="' + (AN_HOUR_METRIC === 'uv' ? 'on' : '') + '">活跃UV</button>' +
          '<button type="button" data-hmet="pv" class="' + (AN_HOUR_METRIC === 'pv' ? 'on' : '') + '">PV</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="an-chart-wrap">' + buildHourlySvg(hourRows, AN_HOUR_METRIC) + '</div>' +
  '</div>';

  const durList = an.durationDist || [];
  const durMaxPct = Math.max(10, ...durList.map((b) => Number(b.pct || 0)));
  const durBarsHtml = durList.map((b) => {
    const w = b.count > 0 ? Math.max(4, Math.min(100, (b.pct / durMaxPct) * 100)) : 0;
    const fillCls = (b.key === '30_60m' || b.key === 'gt60m') ? ' gold' : ((b.key === '5_15m' || b.key === '15_30m') ? ' green' : '');
    return '<div class="an-bar-row">' +
      '<span style="color:#b7d9ec">' + esc(b.label) + '</span>' +
      '<div class="an-bar-track"><div class="an-bar-fill' + fillCls + '" style="width:' + w.toFixed(1) + '%"></div></div>' +
      '<span class="an-bar-val">' + b.count + '次 (' + b.pct + '%)</span>' +
    '</div>';
  }).join('');

  const devs = an.deviceDist || [];
  const devColors = { desktop: '#38bdf8', mobile: '#34d399', tablet: '#f5ca5a' };
  const devStackHtml = '<div class="an-stack">' +
    devs.map((dv) => dv.pct > 0 ? '<div style="width:' + dv.pct + '%;background:' + (devColors[dv.key] || '#53d6ff') + '" title="' + esc(dv.label + ': ' + dv.count + '人 (' + dv.pct + '%)') + '"></div>' : '').join('') +
  '</div>' +
  '<div class="an-legend">' +
    devs.map((dv) => '<span><i class="an-dot" style="background:' + (devColors[dv.key] || '#53d6ff') + '"></i>' + esc(dv.label) + ' <b>' + dv.count + '</b> (' + dv.pct + '%)</span>').join('') +
  '</div>';

  const durCardHtml = '<div class="card">' +
    '<div class="chead"><span>⏳ 单次在线时长分布</span><span class="pill">均值 ' + fmtDur(s.avgSessionSec) + '</span></div>' +
    '<div class="an-bar-list">' + durBarsHtml + '</div>' +
    '<div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(140,206,238,.16)">' +
      '<div style="font-size:12px;font-weight:700;color:#cde9fa">📱 访问终端分布（' + daysLbl + '去重访客）</div>' +
      devStackHtml +
    '</div>' +
  '</div>';

  const ret = an.retention || { offsets: [1, 2, 3, 5, 7, 14, 30], summary: {}, cohorts: [] };
  const retChips = ret.offsets.map((o) => {
    const r = ret.summary[o];
    return '<span class="an-chip">D' + o + ' <b>' + (r && r.rate != null ? r.rate + '%' : '—') + '</b>' + (r && r.cohort > 0 ? ' <span style="opacity:.7">(' + r.retained + '/' + r.cohort + ')</span>' : '') + '</span>';
  }).join('');
  const retRows = (ret.cohorts || []).map((c) => {
    const tds = ret.offsets.map((o) => {
      const cell = c.cells[o];
      if (!cell || !cell.matured) return '<td><div class="an-ret-cell" style="' + retCellBg(null) + '">—</div></td>';
      if (c.reg <= 0 || cell.rate == null) return '<td><div class="an-ret-cell" style="' + retCellBg(null) + '">0</div></td>';
      return '<td><div class="an-ret-cell" style="' + retCellBg(cell.rate) + '" title="' + esc(c.day + ' 注册 ' + c.reg + ' 人，第 ' + o + ' 天活跃 ' + cell.retained + ' 人') + '">' + cell.rate + '%<small>' + cell.retained + '人</small></div></td>';
    }).join('');
    return '<tr><td style="font-weight:700;color:#cde9fa">' + esc(c.label) + '</td><td style="font-weight:700;color:#ffe08a">' + c.reg + '</td>' + tds + '</tr>';
  }).join('');

  const retentionCardHtml = '<div class="card">' +
    '<div class="chead" style="flex-wrap:wrap"><span>🧲 用户留存率队列矩阵（Cohort Retention）</span><span class="pill">按北京时间注册日分组</span></div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">' + retChips + '</div>' +
    '<div class="an-ret-wrap"><table class="an-ret-tbl"><thead><tr><th>注册日期</th><th>新增</th>' +
      ret.offsets.map((o) => '<th>D' + o + '</th>').join('') +
    '</tr></thead><tbody>' + retRows + '</tbody></table></div>' +
    '<div class="an-note">口径说明：D1 为次日留存、D7 为 7 日留存；未满对应天数的队列显示「—」且不计入平均留存分母。已自动无损回填历史用户的发帖/TD/社区/肖肖活跃记录，即日起登录/联机/点击均实时记录。</div>' +
  '</div>';

  const featData = an.features || { categories: [], items: [], totalClicks: 0 };
  const catMap = {};
  (featData.categories || []).forEach((c) => { catMap[c.id] = c.label; });
  const filteredFeats = (featData.items || []).filter((f) => AN_FEAT_CAT === 'all' || f.cat === AN_FEAT_CAT);
  const nonZeroFeats = filteredFeats.filter((f) => f.clicks > 0);
  const visibleFeats = AN_FEAT_ALL ? filteredFeats : (nonZeroFeats.length >= 10 ? nonZeroFeats : filteredFeats.slice(0, 12));
  const maxClicks = Math.max(1, ...filteredFeats.map((f) => Number(f.clicks || 0)));

  const featCatSeg = '<div class="an-seg sm" id="an-fcat-seg" style="flex-wrap:wrap">' +
    (featData.categories || []).map((c) => '<button type="button" data-fcat="' + esc(c.id) + '" class="' + (AN_FEAT_CAT === c.id ? 'on' : '') + '">' + esc(c.label) + '</button>').join('') +
  '</div>';
  const featRowsHtml = visibleFeats.map((f, idx) => {
    const rkCls = idx === 0 && f.clicks > 0 ? ' r1' : (idx === 1 && f.clicks > 0 ? ' r2' : (idx === 2 && f.clicks > 0 ? ' r3' : ''));
    const barW = f.clicks > 0 ? Math.max(3, Math.min(100, (f.clicks / maxClicks) * 100)) : 0;
    return '<div class="an-feat-row">' +
      '<span class="an-rank' + rkCls + '">' + (idx + 1) + '</span>' +
      '<div style="min-width:0"><div style="font-weight:700;color:#e8f6ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(f.label) + '</div>' +
        '<div style="font-size:11px;color:#7da6bd">' + esc(catMap[f.cat] || f.cat) + ' · 今日 ' + fmtNum(f.todayClicks) + '</div></div>' +
      '<div class="an-feat-barcol"><div class="an-bar-track"><div class="an-bar-fill" style="width:' + barW.toFixed(1) + '%"></div></div></div>' +
      '<div class="an-feat-meta"><b>' + fmtNum(f.clicks) + '</b> 次 · ' + fmtNum(f.uv) + ' 人<br>人均 ' + f.clicksPerUser + ' · 占 ' + f.sharePct + '%</div>' +
    '</div>';
  }).join('');

  const featCardHtml = '<div class="card">' +
    '<div class="chead" style="flex-wrap:wrap"><span>🖱️ 功能点击量与模块热度排行（' + daysLbl + '累计 ' + fmtNum(featData.totalClicks) + ' 次）</span>' + featCatSeg + '</div>' +
    '<div class="an-feat-tbl">' + (featRowsHtml || '<div class="empty">该分类暂无功能数据</div>') + '</div>' +
    (filteredFeats.length > visibleFeats.length || AN_FEAT_ALL
      ? '<div class="acts" style="justify-content:center;margin-top:10px"><button type="button" class="btn" id="btn-an-feat-all">' +
          (AN_FEAT_ALL ? '收起零点击项' : '展开全部 ' + filteredFeats.length + ' 项监测功能') +
        '</button></div>'
      : '') +
    '<div class="an-note">数据基准起始日：' + esc(meta.trackingSince || '-') + '（前端自动批量异步上报 + 后端核心动作直记，零卡顿、防刷限流）。</div>' +
  '</div>';

  app.innerHTML = toolbarHtml + liveHtml + kpisHtml + trendCardHtml +
    '<div class="an-two">' + hourlyCardHtml + durCardHtml + '</div>' +
    retentionCardHtml + featCardHtml;

  app.querySelectorAll('[data-andays]').forEach((b) => {
    b.onclick = () => { loadAnalytics(Number(b.dataset.andays), false); };
  });
  const autoBtn = document.getElementById('btn-an-auto');
  if (autoBtn) autoBtn.onclick = () => {
    AN_AUTO = !AN_AUTO;
    syncAnalyticsTimer();
    toast(AN_AUTO ? '已开启 30 秒自动刷新' : '已关闭自动刷新');
    renderBody();
  };
  const pushBtn = document.getElementById('btn-an-push');
  if (pushBtn) pushBtn.onclick = async () => {
    try {
      pushBtn.disabled = true;
      await callAction('analytics_push_feishu', { days: AN_DAYS });
      toast('✅ 运营数据简报已推送到飞书群');
    } catch (err) {
      toast(err.message || '推送失败');
    } finally {
      pushBtn.disabled = false;
    }
  };
  app.querySelectorAll('[data-tmode]').forEach((b) => {
    b.onclick = () => { AN_TREND_MODE = b.dataset.tmode; renderBody(); };
  });
  app.querySelectorAll('[data-hscope]').forEach((b) => {
    b.onclick = () => { AN_HOUR_SCOPE = b.dataset.hscope; renderBody(); };
  });
  app.querySelectorAll('[data-hmet]').forEach((b) => {
    b.onclick = () => { AN_HOUR_METRIC = b.dataset.hmet; renderBody(); };
  });
  app.querySelectorAll('[data-fcat]').forEach((b) => {
    b.onclick = () => { AN_FEAT_CAT = b.dataset.fcat; renderBody(); };
  });
  const featAllBtn = document.getElementById('btn-an-feat-all');
  if (featAllBtn) featAllBtn.onclick = () => { AN_FEAT_ALL = !AN_FEAT_ALL; renderBody(); };
}

function renderBody() {
  const app = document.getElementById('app');
  if (!DATA || !app) return;
  if (WB_IME_COMPOSING) {
    WB_PENDING_RENDER = true;
    return;
  }
  const ae = document.activeElement;
  const restoreSearch = (ae && ae.tagName === 'INPUT' && ae.id && ae.id.endsWith('-search-inp'))
    ? { id: ae.id, start: ae.selectionStart, end: ae.selectionEnd }
    : null;
  const resetScroll = !!window.__resetScrollOnRender;
  window.__resetScrollOnRender = false;
  const savedY = resetScroll ? 0 : window.scrollY;
  const prevH = app.offsetHeight;
  if (!resetScroll && prevH > 120) app.style.minHeight = prevH + 'px';
  try {
    renderBodyCore(app);
  } finally {
    app.style.minHeight = '';
    if (restoreSearch && !WB_IME_COMPOSING) {
      const ni = document.getElementById(restoreSearch.id);
      if (ni && document.activeElement !== ni) {
        try { ni.focus({ preventScroll: true }); } catch { ni.focus(); }
        try {
          const len = ni.value.length;
          const s = typeof restoreSearch.start === 'number' ? Math.min(restoreSearch.start, len) : len;
          const e = typeof restoreSearch.end === 'number' ? Math.min(restoreSearch.end, len) : len;
          ni.setSelectionRange(s, e);
        } catch {}
      }
    }
    if (resetScroll) {
      window.scrollTo(0, 0);
    } else if (savedY > 0 && Math.abs(window.scrollY - savedY) > 2) {
      window.scrollTo(0, savedY);
    }
  }
}

function renderBodyCore(app) {

  if (CUR_TAB === 'analytics') {
    renderAnalyticsTab(app);
    return;
  }

  if (CUR_TAB === 'security') {
    const sec = DATA.securityData || { events: [], total24h: 0, uniqueIps24h: 0, catCounts: {} };
    const corr = DATA.corridorData || { boards: { easy: [], medium: [], hard: [] }, techBoards: { easy: [], medium: [], hard: [] }, cheatLogs: [], cheatCount24h: 0 };
    const secSub = ['attacks', 'corridor', 'audit'].includes(window.__secSubTab) ? window.__secSubTab : 'attacks';
    const secSubBar = '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn' + (secSub === 'attacks' ? ' active' : '') + '" data-secsub="attacks">🚨 攻击与拦截 (' + (sec.total24h || 0) + '/24h)</button>' +
      '<button type="button" class="subtab-btn' + (secSub === 'corridor' ? ' active' : '') + '" data-secsub="corridor">🏃 走廊反作弊与双榜 (' + (corr.cheatCount24h || 0) + '/24h)</button>' +
      '<button type="button" class="subtab-btn' + (secSub === 'audit' ? ' active' : '') + '" data-secsub="audit">📜 管理员审计</button>' +
    '</div>';

    if (secSub === 'attacks') {
      const cat = window.__secCat || 'all';
      const kw = String(window.__secKw || '').trim().toLowerCase();
      const cc = sec.catCounts || {};
      const catLabels = { injection: '注入/SSRF', bruteforce: '爆破/限流', scrape: '爬虫/遍历', cheat: '外挂反作弊', circuit: '服务熔断' };
      const allEvs = Array.isArray(sec.events) ? sec.events : [];
      const shown = allEvs.filter((ev) => {
        if (cat !== 'all' && ev.category !== cat) return false;
        if (!kw) return true;
        return String(ev.ip || '').toLowerCase().includes(kw) ||
          String(ev.userName || '').toLowerCase().includes(kw) ||
          String(ev.kind || '').toLowerCase().includes(kw) ||
          String(ev.title || '').toLowerCase().includes(kw) ||
          String(ev.target || '').toLowerCase().includes(kw) ||
          String(ev.detail || '').toLowerCase().includes(kw);
      });
      const kpiHtml = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px">' +
        '<div class="card" style="margin:0;padding:10px 12px"><div style="font-size:11px;color:#8cb8ce">24h 安全拦截</div><div style="font-size:22px;font-weight:800;color:' + ((sec.total24h || 0) > 0 ? '#ff7d95' : '#6be8b0') + '">' + (sec.total24h || 0) + '</div></div>' +
        '<div class="card" style="margin:0;padding:10px 12px"><div style="font-size:11px;color:#8cb8ce">24h 涉事 IP</div><div style="font-size:22px;font-weight:800;color:#ffd875">' + (sec.uniqueIps24h || 0) + '</div></div>' +
        '<div class="card" style="margin:0;padding:10px 12px"><div style="font-size:11px;color:#8cb8ce">注入 / 爆破 / 爬虫</div><div style="font-size:22px;font-weight:800;color:#7ed8ff">' + ((cc.injection || 0) + (cc.bruteforce || 0) + (cc.scrape || 0)) + '</div></div>' +
        '<div class="card" style="margin:0;padding:10px 12px"><div style="font-size:11px;color:#8cb8ce">24h 反作弊</div><div style="font-size:22px;font-weight:800;color:#c596ff">' + (cc.cheat || 0) + '</div></div>' +
      '</div>';
      const filterBar = '<div class="card" style="padding:10px 12px">' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:8px">' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
            [['all', '全部 (' + allEvs.length + ')'], ['injection', '注入/SSRF (' + (cc.injection || 0) + ')'], ['bruteforce', '爆破/限流 (' + (cc.bruteforce || 0) + ')'], ['scrape', '爬虫/遍历 (' + (cc.scrape || 0) + ')'], ['cheat', '外挂作弊 (' + (cc.cheat || 0) + ')'], ['circuit', '熔断 (' + (cc.circuit || 0) + ')']]
              .map(([k, lbl]) => '<button type="button" class="btn sm' + (cat === k ? ' primary' : '') + '" data-seccat="' + k + '">' + lbl + '</button>').join('') +
          '</div>' +
          '<input id="sec-search-inp" value="' + esc(window.__secKw || '') + '" placeholder="搜 IP / 账号 / 类型 / 详情…" style="width:220px">' +
        '</div>' +
      '</div>';
      const rowsHtml = shown.map((ev) => {
        const sevCls = (ev.severity === 'red' || ev.severity === 'high') ? 'red' : (ev.severity === 'orange' ? 'orange' : 'blue');
        return '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:8px 10px;border-top:1px solid rgba(255,255,255,.06);font-size:12px">' +
          '<div style="min-width:0">' +
            '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-bottom:3px">' +
              '<span class="pill ' + sevCls + '">' + esc(catLabels[ev.category] || ev.category) + '</span>' +
              '<code>' + esc(ev.kind) + '</code>' +
              '<b>' + esc(ev.title) + '</b>' +
              (ev.ip ? '<span class="pill">IP ' + esc(ev.ip) + '</span>' : '') +
              (ev.userName ? '<span class="pill blue">' + esc(ev.userName) + (ev.userId ? ' #' + ev.userId : '') + '</span>' : '') +
            '</div>' +
            '<div style="color:#9cc4da;word-break:break-all">' +
              (ev.target ? '目标：<code>' + esc(ev.target) + '</code> · ' : '') +
              esc(ev.detail || '') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">' +
            '<span style="font-size:11px;color:#8cb8ce">' + fmtTs(ev.created) + '</span>' +
            (ev.userId > 0 ? '<button type="button" class="btn sm danger" data-secban="' + ev.userId + '" data-secname="' + esc(ev.userName || ('UID ' + ev.userId)) + '">🚫 封禁</button>' : '') +
          '</div>' +
        '</div>';
      }).join('') || '<div class="empty" style="padding:20px">暂无安全拦截记录</div>';
      app.innerHTML = secSubBar + kpiHtml + filterBar + '<div class="card" style="padding:0;overflow:hidden">' + rowsHtml + '</div>';
      app.querySelectorAll('[data-seccat]').forEach((b) => { b.onclick = () => { window.__secCat = b.dataset.seccat; renderBody(); }; });
      const secInp = document.getElementById('sec-search-inp');
      if (secInp) bindImeSearch(secInp, (val) => { window.__secKw = val; renderBody(); }, 160);
      app.querySelectorAll('[data-secban]').forEach((b) => {
        b.onclick = async () => {
          const userId = Number(b.dataset.secban);
          const uname = b.dataset.secname || ('UID ' + userId);
          const reason = prompt('确认封禁账号「' + uname + '」？', '存在严重攻击或作弊行为，经安全审计核实封禁');
          if (reason === null) return;
          try { await callAction('user_set_banned', { userId, banned: true, reason }); toast('已封禁：' + uname); loadAll(); } catch (e) { toast(e.message); }
        };
      });
    } else if (secSub === 'corridor') {
      const corrDiff = ['easy', 'medium', 'hard'].includes(window.__corrDiff) ? window.__corrDiff : 'hard';
      const corrDiv = window.__corrDiv === 'tech' ? 'tech' : 'craft';
      const corrDiffLabel = { easy: '初窥门径', medium: '小试牛刀', hard: '略有小成' };
      const srcBoards = corrDiv === 'tech' ? (corr.techBoards || {}) : (corr.boards || {});
      const corrBoard = srcBoards[corrDiff] || [];
      const corrBoardRows = corrBoard.map((r) =>
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-top:1px solid rgba(255,255,255,.06);font-size:12px">' +
          '<span><b>#' + r.rank + '</b> ' + esc(r.name) + ' <span style="color:#8cb8ce">(UID ' + r.userId + ' · ' + r.runs + '局)</span></span>' +
          '<span style="display:flex;align-items:center;gap:5px;flex-shrink:0">' +
            '<b style="color:' + (corrDiv === 'tech' ? '#d4b4ff' : '#6ce0b8') + ';font-variant-numeric:tabular-nums">' + (Number(r.bestMs || 0) / 1000).toFixed(2) + 's</b>' +
            '<button type="button" class="btn sm blue" data-corr-move="' + r.userId + '" data-corr-diff="' + corrDiff + '" data-corr-to="' + (corrDiv === 'tech' ? 'craft' : 'tech') + '" data-corr-name="' + esc(r.name) + '">' + (corrDiv === 'tech' ? '→ 手艺组' : '→ 科技组') + '</button>' +
            '<button type="button" class="btn sm warn" data-corr-del="' + r.userId + '" data-corr-diff="' + corrDiff + '" data-corr-name="' + esc(r.name) + '">删本榜</button>' +
            '<button type="button" class="btn sm danger" data-corr-del="' + r.userId + '" data-corr-diff="all" data-corr-name="' + esc(r.name) + '">清三榜</button>' +
          '</span>' +
        '</div>'
      ).join('') || '<div style="font-size:12px;color:#8cb8ce;padding:12px">当前榜单为空</div>';
      const corrCheatRows = (corr.cheatLogs || []).slice(0, 40).map((l) =>
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-top:1px solid rgba(255,255,255,.06);font-size:11.5px">' +
          '<span style="min-width:0;word-break:break-all"><span class="pill red" style="margin-right:4px">' + esc(l.reason) + '</span>' +
            '<b>' + esc(l.userName || 'guest') + '</b> (UID ' + (l.userId || 0) + ') · ' +
            esc(corrDiffLabel[l.difficulty] || l.difficulty) + ' · ' +
            (l.cumMs ? ((l.cumMs / 1000).toFixed(2) + 's · ') : '') +
            (l.ip ? 'IP ' + esc(l.ip) + ' · ' : '') +
            '<span style="color:#9cc4da">' + esc(l.detail || '') + '</span></span>' +
          '<span style="display:flex;align-items:center;gap:6px;flex-shrink:0">' +
            '<span style="color:#8cb8ce">' + fmtTs(l.created) + '</span>' +
            (l.userId > 0 ? '<button type="button" class="btn sm danger" data-secban="' + l.userId + '" data-secname="' + esc(l.userName || '') + '">封禁</button>' : '') +
          '</span>' +
        '</div>'
      ).join('') || '<div style="font-size:12px;color:#8cb8ce;padding:12px">暂无反作弊拦截记录</div>';
      app.innerHTML = secSubBar +
        '<div class="card">' +
          '<div class="chead" style="flex-wrap:wrap;margin-bottom:8px">' +
            '<span>🏆 走廊双榜管理（' + esc(corrDiffLabel[corrDiff]) + ' · ' + (corrDiv === 'tech' ? '科技组' : '手艺组') + '）</span>' +
            '<span style="display:flex;gap:5px;flex-wrap:wrap">' +
              '<button type="button" class="btn sm' + (corrDiv === 'craft' ? ' ok' : '') + '" data-corr-div="craft">手艺组</button>' +
              '<button type="button" class="btn sm' + (corrDiv === 'tech' ? ' primary' : '') + '" data-corr-div="tech">科技组</button>' +
              '<span style="opacity:.35">|</span>' +
              '<button type="button" class="btn sm' + (corrDiff === 'easy' ? ' blue' : '') + '" data-corr-tab="easy">初窥门径</button>' +
              '<button type="button" class="btn sm' + (corrDiff === 'medium' ? ' blue' : '') + '" data-corr-tab="medium">小试牛刀</button>' +
              '<button type="button" class="btn sm' + (corrDiff === 'hard' ? ' blue' : '') + '" data-corr-tab="hard">略有小成</button>' +
            '</span>' +
          '</div>' +
          '<div style="border:1px solid rgba(255,255,255,.08);border-radius:8px;overflow:hidden">' + corrBoardRows + '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="chead"><span>🛡️ 体能走廊反作弊取证日志（最近 40 条）</span><span class="pill ' + ((corr.cheatCount24h || 0) > 0 ? 'red' : 'green') + '">24h: ' + (corr.cheatCount24h || 0) + '</span></div>' +
          '<div style="border:1px solid rgba(255,255,255,.08);border-radius:8px;overflow:hidden">' + corrCheatRows + '</div>' +
        '</div>';
      app.querySelectorAll('[data-corr-tab]').forEach((b) => { b.onclick = () => { window.__corrDiff = b.dataset.corrTab; renderBody(); }; });
      app.querySelectorAll('[data-corr-div]').forEach((b) => { b.onclick = () => { window.__corrDiv = b.dataset.corrDiv; renderBody(); }; });
      app.querySelectorAll('[data-corr-move]').forEach((b) => {
        b.onclick = async () => {
          const uid = Number(b.dataset.corrMove);
          const diff = b.dataset.corrDiff;
          const toDiv = b.dataset.corrTo;
          const uname = b.dataset.corrName || ('UID ' + uid);
          if (!confirm('确认将「' + uname + '」的【' + (corrDiffLabel[diff] || diff) + '】成绩移入【' + (toDiv === 'tech' ? '科技组' : '手艺组') + '】吗？')) return;
          try {
            await callAction('corridor_move_score', { userId: uid, difficulty: diff, toDiv });
            toast('已移入' + (toDiv === 'tech' ? '科技组' : '手艺组'));
            loadAll();
          } catch (err) { toast(err.message); }
        };
      });
      app.querySelectorAll('[data-corr-del]').forEach((b) => {
        b.onclick = async () => {
          const uid = Number(b.dataset.corrDel);
          const diff = b.dataset.corrDiff || 'all';
          const uname = b.dataset.corrName || ('UID ' + uid);
          const lbl = diff === 'all' ? '全部难度' : (corrDiffLabel[diff] || diff);
          if (!confirm('确认删除「' + uname + '」的【' + lbl + '】成绩吗？')) return;
          try {
            const r = await callAction('corridor_delete_score', { userId: uid, difficulty: diff });
            toast('已删除 ' + (r.deleted || 0) + ' 条成绩');
            loadAll();
          } catch (err) { toast(err.message); }
        };
      });
      app.querySelectorAll('[data-secban]').forEach((b) => {
        b.onclick = async () => {
          const userId = Number(b.dataset.secban);
          const uname = b.dataset.secname || ('UID ' + userId);
          const reason = prompt('确认封禁作弊账号「' + uname + '」？', '体能走廊严重外挂作弊');
          if (reason === null) return;
          try { await callAction('user_set_banned', { userId, banned: true, reason }); toast('已封禁：' + uname); loadAll(); } catch (e) { toast(e.message); }
        };
      });
    } else {
      if (!AUDIT_DATA && !AUDIT_LOADING) loadAuditLogs(false);
      const logs = Array.isArray(AUDIT_DATA) ? AUDIT_DATA : [];
      const rowsHtml = AUDIT_LOADING && !AUDIT_DATA
        ? '<div class="empty">加载审计日志…</div>'
        : (logs.map((l) =>
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-top:1px solid rgba(255,255,255,.06);font-size:11.5px">' +
              '<span style="min-width:0;word-break:break-all"><span class="pill ' + (l.ok ? 'green' : 'red') + '">' + (l.ok ? 'OK' : '拒绝') + '</span> ' +
                '<code>' + esc(l.action) + '</code> ' +
                '<b>' + esc(l.actorName || '-') + '</b> ' +
                (l.ip ? '<span style="color:#8cb8ce">IP ' + esc(l.ip) + '</span> ' : '') +
                (l.target ? '· 目标 <code>' + esc(l.target) + '</code> ' : '') +
                (l.detail ? '· <span style="color:#9cc4da">' + esc(l.detail) + '</span>' : '') +
              '</span>' +
              '<span style="color:#8cb8ce;flex-shrink:0">' + fmtTs(l.ts) + '</span>' +
            '</div>'
          ).join('') || '<div class="empty">暂无审计记录</div>');
      app.innerHTML = secSubBar + '<div class="card" style="padding:0;overflow:hidden"><div class="chead" style="padding:10px 12px;margin:0"><span>📜 管理员操作与越权访问审计（最近 150 条）</span><button type="button" class="btn sm" id="btn-audit-ref">刷新</button></div>' + rowsHtml + '</div>';
      const refBtn = document.getElementById('btn-audit-ref');
      if (refBtn) refBtn.onclick = () => loadAuditLogs(false);
    }

    app.querySelectorAll('[data-secsub]').forEach((b) => {
      b.onclick = () => {
        window.__secSubTab = b.dataset.secsub;
        if (window.__secSubTab === 'audit' && !AUDIT_DATA) loadAuditLogs(false);
        renderBody();
      };
    });
    return;
  }

  if (CUR_TAB === 'releases') {
    const rq = DATA.releaseQueue || { items: [], batches: [], counts: {} };
    const aiCfg = DATA.bugAiSettings || { workerOnline: false, workerLastSeenAt: 0, secretConfigured: false };
    const items = Array.isArray(rq.items) ? rq.items : [];
    const batches = Array.isArray(rq.batches) ? rq.batches : [];
    const readyItems = items.filter((x) => x.status === 'ready');
    const activeItems = items.filter((x) => ['queued_build', 'building', 'queued_release', 'releasing'].includes(x.status));
    const issueItems = items.filter((x) => ['needs_human', 'failed'].includes(x.status));
    const doneItems = items.filter((x) => x.status === 'released').slice(0, 20);
    if (!window.__rqSelMap) window.__rqSelMap = {};
    readyItems.forEach((it) => {
      if (window.__rqSelMap[it.id] === undefined) window.__rqSelMap[it.id] = (it.riskLevel !== 'high');
    });
    const checkedIds = readyItems.filter((it) => window.__rqSelMap[it.id]).map((it) => it.id);
    const checkedItems = readyItems.filter((it) => window.__rqSelMap[it.id]);
    const checkedHasBackend = checkedItems.some((it) => it.backendTouched);
    const aiAgo = aiCfg.workerLastSeenAt ? (Math.max(0, Math.round((Date.now() - aiCfg.workerLastSeenAt) / 1000)) + 's前') : '离线';
    const srcTag = (it) => it.sourceType === 'bug'
      ? '<span class="pill blue">🐛 BUG #' + it.sourceId + '</span>'
      : (it.sourceType === 'studio_proposal'
        ? '<span class="pill gold">🏗️ 共创提案 #' + it.sourceId + '</span>'
        : '<span class="pill">✍️ 手动任务</span>');
    const stTag = (st) => ({
      queued_build: '<span class="pill gold">⏳ 排队建分支</span>',
      building: '<span class="pill blue">⚙️ Worktree 并行施工中</span>',
      ready: '<span class="pill green">✅ 已校验就绪</span>',
      queued_release: '<span class="pill gold">🚀 等待合车上线</span>',
      releasing: '<span class="pill blue">🚀 正在合并发版…</span>',
      released: '<span class="pill green">🎉 已上线</span>',
      needs_human: '<span class="pill orange">⚠️ 需人工复核</span>',
      failed: '<span class="pill red">❌ 施工失败</span>',
    }[st] || '<span class="pill">' + esc(st) + '</span>');

    const topHead = '<div class="card">' +
      '<div class="chead" style="flex-wrap:wrap">' +
        '<span>📦 统一待发版检查台（并行分支施工 · 校验放行 · 一趟车上线）</span>' +
        '<span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
          '<span class="pill ' + (aiCfg.workerOnline ? 'green' : '') + '">AI守卫' + (aiCfg.workerOnline ? '在线(' + esc(aiAgo) + ')' : '离线') + '</span>' +
          '<span class="pill green">就绪 ' + readyItems.length + '</span>' +
          '<span class="pill blue">施工中 ' + activeItems.length + '</span>' +
          (issueItems.length ? '<span class="pill red">需处理 ' + issueItems.length + '</span>' : '') +
        '</span>' +
      '</div>' +
      '<div style="font-size:12px;color:#9cc4da;margin-bottom:10px;line-height:1.5">BUG 派单、共创采纳提案与待发版分支都会汇集在这里，独立 <code>git worktree</code> 分支自动校验通过后进入下方「已校验就绪」队列；纯前端改动走 ⚡ <b>0 秒无感静态热更新</b>，含后端改动自动备份线上 DB 并平滑重启。</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 11px;border-radius:9px;background:' + (checkedItems.length ? (checkedHasBackend ? 'rgba(130,84,20,.24)' : 'rgba(18,86,66,.26)') : 'rgba(12,30,46,.65)') + ';border:1px solid ' + (checkedItems.length ? (checkedHasBackend ? 'rgba(240,178,66,.48)' : 'rgba(58,210,146,.48)') : 'rgba(140,206,238,.2)') + '">' +
        '<div style="font-size:12.5px;font-weight:700;color:#eef9ff">' +
          (checkedItems.length
            ? (checkedHasBackend
              ? '🔄 本趟车已选 ' + checkedItems.length + ' 项（含后端改动）：上线将自动备份线上 DB 并平滑重启约 2–3 秒'
              : '⚡ 本趟车已选 ' + checkedItems.length + ' 项（纯前端改动）：将走 0 秒无感静态热更新，不重启、不踢玩家下线！')
            : '当前暂无已勾选的就绪发版项（下方「已校验就绪」队列勾选后可一键合车上线）') +
        '</div>' +
        '<button type="button" class="btn ok" id="btn-rq-launch-batch"' + (checkedItems.length ? '' : ' disabled') + '>🚀 合并已选 (' + checkedItems.length + ' 项) 并统一上线</button>' +
      '</div>' +
    '</div>';

    const renderItemCard = (it, showChk) => {
      const files = Array.isArray(it.touchedFiles) ? it.touchedFiles : [];
      const modePill = it.backendTouched
        ? '<span class="pill orange">⚙️ 含后端(需重启)</span>'
        : '<span class="pill green">⚡ 纯前端(0秒热更)</span>';
      const riskPill = it.riskLevel === 'high'
        ? '<span class="pill red">🔴 高风险</span>'
        : (it.riskLevel === 'medium' ? '<span class="pill orange">🟠 中风险</span>' : (it.riskLevel === 'low' ? '<span class="pill green">🟢 低风险</span>' : ''));
      return '<div class="card" style="padding:11px 13px;border-color:' + (it.status === 'ready' ? 'rgba(58,210,146,.42)' : (it.status === 'needs_human' || it.status === 'failed' ? 'rgba(235,88,112,.45)' : 'rgba(140,206,238,.22)')) + '">' +
        '<div class="chead" style="flex-wrap:wrap;margin-bottom:6px">' +
          '<label style="display:inline-flex;align-items:center;gap:7px;cursor:' + (showChk ? 'pointer' : 'default') + '">' +
            (showChk ? '<input type="checkbox" class="rq-chk" data-rq-chk="' + it.id + '" style="width:16px;height:16px;accent-color:#26ba82"' + (window.__rqSelMap[it.id] ? ' checked' : '') + '>' : '') +
            '<span>#' + it.id + ' ' + esc(it.title) + '</span>' +
          '</label>' +
          '<span style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
            srcTag(it) + stTag(it.status) + (files.length || it.status === 'ready' ? modePill : '') + riskPill +
          '</span>' +
        '</div>' +
        '<div style="font-size:11.5px;color:#9cc4da;margin-bottom:5px;display:flex;gap:10px;flex-wrap:wrap">' +
          (it.moduleName ? '<span>归属：<b>' + esc(it.moduleName) + '</b></span>' : '') +
          (it.branchName ? '<span>分支：<code>' + esc(it.branchName) + '</code>' + (it.commitSha ? ' @ <code>' + esc(it.commitSha.slice(0, 7)) + '</code>' : '') + '</span>' : '') +
          '<span>更新：' + fmtTs(it.updatedAt) + '</span>' +
        '</div>' +
        (it.summary ? '<div class="raw" style="margin-bottom:6px">' + esc(it.summary) + '</div>' : '') +
        (files.length ? '<div style="font-size:11.5px;color:#b8e6ff;margin-bottom:5px">改动文件（' + files.length + '）：' + files.map((f) => '<code style="margin-right:5px">' + esc(f) + '</code>').join('') + '</div>' : '') +
        (it.checkReport ? '<div style="font-size:11.5px;color:#8ef0c4;margin-bottom:5px;white-space:pre-wrap">校验摘要：' + esc(it.checkReport) + '</div>' : '') +
        (it.errorMsg ? '<div style="font-size:11.5px;color:#ff9eb0;margin-bottom:5px">异常说明：' + esc(it.errorMsg) + '</div>' : '') +
        '<div class="acts" style="margin-top:4px;justify-content:flex-start">' +
          (['ready', 'needs_human', 'failed'].includes(it.status) ? '<button type="button" class="btn sm blue" data-rq-retry="' + it.id + '">🔄 重新派分支施工</button>' : '') +
          (it.status !== 'releasing' && it.status !== 'released' ? '<button type="button" class="btn sm danger" data-rq-drop="' + it.id + '">🗑️ 移出检查台</button>' : '') +
        '</div>' +
      '</div>';
    };

    const readySec = '<div style="font-weight:700;font-size:13px;color:#8ef0c4;margin:10px 0 6px">✅ 已校验就绪 · 待勾选合车上线（' + readyItems.length + '）</div>' +
      (readyItems.length ? readyItems.map((it) => renderItemCard(it, true)).join('') : '<div class="empty" style="padding:14px">暂无已就绪待上线的改动分支</div>');

    const activeSec = activeItems.length
      ? '<div style="font-weight:700;font-size:13px;color:#7ed8ff;margin:12px 0 6px">⚙️ AI 并行分支施工中（' + activeItems.length + '）</div>' +
        activeItems.map((it) => renderItemCard(it, false)).join('')
      : '';

    const issueSec = issueItems.length
      ? '<div style="font-weight:700;font-size:13px;color:#ff9eb0;margin:12px 0 6px">⚠️ 需人工复核 / 失败（' + issueItems.length + '）</div>' +
        issueItems.map((it) => renderItemCard(it, false)).join('')
      : '';

    const addManualBox = '<details class="act-more" style="margin-top:10px"><summary>➕ 手动加入一条待发版任务（进队列）</summary><div class="act-more-body">' +
      '<form id="rq-manual-form">' +
        '<div class="grid">' +
          '<div class="fld"><label>任务标题 *</label><input name="title" required maxlength="120" placeholder="例如：把操场北门路灯亮度提高 15%"></div>' +
          '<div class="fld"><label>归属模块（防同模块冲突）</label><select name="moduleId">' + studioModuleOptionsHtml('', false) + '</select></div>' +
        '</div>' +
        '<div class="fld"><label>详细说明（发给并行 AI 分支执行）</label><textarea name="summary" rows="2" maxlength="500" placeholder="描述期望改动点与验收要求…"></textarea></div>' +
        '<div style="display:flex;justify-content:flex-end"><button type="submit" class="btn sm ok">📥 加入队列</button></div>' +
      '</form></div></details>';

    const batchSec = batches.length
      ? '<details class="act-more" style="margin-top:10px" open><summary>📜 近期合车发版记录（' + batches.length + ' 趟）</summary><div class="act-more-body">' +
          batches.slice(0, 12).map((b) =>
            '<div style="padding:8px 10px;border-radius:8px;border:1px solid rgba(140,206,238,.16);background:#091724;margin-bottom:6px;font-size:12px">' +
              '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:3px">' +
                '<span><b>' + esc(b.batchId) + '</b> ' +
                  (b.status === 'released' ? '<span class="pill green">✅ 已上线</span>' : (b.status === 'failed' ? '<span class="pill red">❌ 失败</span>' : '<span class="pill blue">⏳ ' + esc(b.status) + '</span>')) + ' ' +
                  (b.deployMode === 'HOT_RELOAD_0S' ? '<span class="pill green">⚡ 0秒热更新</span>' : (b.deployMode ? '<span class="pill orange">🔄 ' + esc(b.deployMode) + '</span>' : '')) +
                  (b.bundleHash ? ' <span class="pill">' + esc(b.bundleHash) + '</span>' : '') +
                '</span>' +
                '<span style="color:#8cb8ce">' + fmtTs(b.updatedAt || b.createdAt) + '</span>' +
              '</div>' +
              '<div style="color:#bfe6fa">' + esc(b.summary || '') + '</div>' +
              (b.deployReport ? '<div style="color:#8ef0c4;font-size:11px;margin-top:3px">' + esc(b.deployReport) + '</div>' : '') +
              (b.errorMsg ? '<div style="color:#ff9eb0;font-size:11px;margin-top:3px">' + esc(b.errorMsg) + '</div>' : '') +
            '</div>'
          ).join('') +
        '</div></details>'
      : '';

    const doneSec = doneItems.length
      ? '<details class="act-more" style="margin-top:10px"><summary>🎉 已上线历史改动项（最近 ' + doneItems.length + ' 项）</summary><div class="act-more-body">' +
          doneItems.map((it) => '<div style="font-size:12px;padding:5px 8px;border-bottom:1px solid rgba(255,255,255,.06)">#' + it.id + ' ' + esc(it.title) + ' · <span style="color:#8cb8ce">' + esc(it.batchId || '-') + ' · ' + fmtTs(it.updatedAt) + '</span></div>').join('') +
        '</div></details>'
      : '';

    app.innerHTML = topHead + readySec + activeSec + issueSec + addManualBox + batchSec + doneSec;

    app.querySelectorAll('[data-rq-chk]').forEach((chk) => {
      chk.onchange = () => {
        window.__rqSelMap[Number(chk.dataset.rqChk)] = chk.checked;
        renderBody();
      };
    });
    const launchBtn = document.getElementById('btn-rq-launch-batch');
    if (launchBtn) {
      launchBtn.onclick = async () => {
        if (!checkedIds.length) return;
        const modeDesc = checkedHasBackend ? '将备份线上 DB 并平滑重启约 2–3 秒' : '纯前端改动将走 ⚡ 0 秒热重载不断线';
        if (!confirm('确认合并这 ' + checkedIds.length + ' 项已校验改动并统一发版上线吗？\\n（' + modeDesc + '）')) return;
        launchBtn.disabled = true;
        try {
          const r = await callAction('release_queue_batch', { itemIds: checkedIds });
          toast('🚀 已创建合车批次 ' + (r.batch ? r.batch.batchId : '') + '，AI 守卫将自动合并并上线！');
          loadAll();
        } catch (err) {
          toast(err.message || '合车派发失败');
          launchBtn.disabled = false;
        }
      };
    }
    app.querySelectorAll('[data-rq-retry]').forEach((b) => {
      b.onclick = async () => {
        try {
          await callAction('release_item_retry', { id: Number(b.dataset.rqRetry) });
          toast('🔄 已重新加入并行分支施工队列');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-rq-drop]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('确认将发版项 #' + b.dataset.rqDrop + ' 移出待发版检查台吗？')) return;
        try {
          await callAction('release_item_drop', { id: Number(b.dataset.rqDrop) });
          toast('已移出检查台');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    const mForm = document.getElementById('rq-manual-form');
    if (mForm) {
      mForm.onsubmit = async (e) => {
        e.preventDefault();
        const modSel = mForm.querySelector('[name="moduleId"]');
        const moduleId = modSel ? modSel.value : '';
        try {
          await callAction('release_item_add_manual', {
            title: mForm.querySelector('[name="title"]').value.trim(),
            moduleId,
            moduleName: moduleId ? studioModuleLabel(moduleId) : '',
            summary: mForm.querySelector('[name="summary"]').value.trim(),
          });
          toast('📥 已加入并行分支施工队列');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    }
    return;
  }

  if (CUR_TAB === 'events' || CUR_TAB === 'published') {
    const pendList = DATA.pendingEvents || [];
    const pubList = DATA.publishedEvents || [];
    const evSub = window.__evSubTab || (CUR_TAB === 'published' ? 'published' : (pendList.length > 0 ? 'pending' : 'published'));
    const evSubBar = '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn' + (evSub === 'pending' ? ' active' : '') + '" data-evsub="pending">⏳ 待审核投稿 (' + pendList.length + ')</button>' +
      '<button type="button" class="subtab-btn' + (evSub === 'published' ? ' active' : '') + '" data-evsub="published">🗺️ 已上线活动 & 直接发布 (' + pubList.length + ')</button>' +
      '<a class="btn sm ok" href="/api/studio-cloud/page#content=event" target="_blank" rel="noopener" style="text-decoration:none;margin-left:auto">🏗️ 共创工作台也可协助起草活动</a>' +
    '</div>';
    if (evSub === 'pending') {
      const list = pendList;
      if (!list.length) {
        app.innerHTML = evSubBar + '<div class="empty">当前没有待审核的活动投稿 🎉（可切换右侧「已上线活动 & 直接发布」）</div>';
        app.querySelectorAll('[data-evsub]').forEach((b) => { b.onclick = () => { window.__evSubTab = b.dataset.evsub; renderBody(); }; });
        return;
      }
      app.innerHTML = evSubBar + list.map((s) => {
        const cp = s.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
        const vn = s.venue || (cp === 'shahe' ? '沙河校区' : '知行北楼');
        const hl = String(s.id) === String(FOCUS_ID) ? ' hl' : '';
        const imgs = (s.imageUrls || []).map((u, idx) =>
          '<div class="sub-img-card">' +
            '<img src="' + esc(withTok(u)) + '" alt="投稿截图' + (idx + 1) + '">' +
            '<label class="sub-img-chk"><input type="checkbox" name="attachSubImg" value="' + idx + '"' + (idx === 0 ? ' checked' : '') + '> 随活动公开展示</label>' +
          '</div>'
        ).join('');
        return '<form class="card' + hl + '" data-ev-form="' + s.id + '">' +
          '<div class="chead"><span>活动投稿 #' + s.id + ' · ' + esc(s.submitterName) + '</span><span>' + fmtTs(s.created) + '</span></div>' +
          (s.content ? '<div class="raw">' + esc(s.content) + '</div>' : '') +
          (imgs ? '<div class="imgs">' + imgs + '</div>' : '') +
          '<div class="grid">' +
            '<div class="fld"><label>校区</label><select name="campus"><option value="xueyuanlu"' + (cp==='xueyuanlu'?' selected':'') + '>学院路校区</option><option value="shahe"' + (cp==='shahe'?' selected':'') + '>沙河校区</option></select></div>' +
            '<div class="fld"><label>预设建筑（自动带坐标）</label><select name="preset">' + presetOptions(cp, vn) + '</select></div>' +
            '<div class="fld"><label>显示建筑名 *</label><input name="venue" required value="' + esc(vn) + '"></div>' +
            '<div class="fld"><label>细分场地/教室（选填）</label><input name="subVenue" placeholder="如：晨兴剧场（知行北楼2层）"></div>' +
            '<div class="fld"><label>活动日期 *</label><input type="date" name="eventDate" required value="' + esc(s.eventDate || todayStr()) + '"></div>' +
            '<div class="fld"><label>时间段</label><input name="timeRange" value="' + esc(s.timeRange || '') + '" placeholder="如：14:00–15:30"></div>' +
          '</div>' +
          '<div class="fld"><label>上线活动名称 *</label><input name="title" required value="' + esc(s.title || '') + '" placeholder="填写核实后的正式活动名"></div>' +
          '<div class="fld"><label>活动详细内容 / 简介（可编辑，最多 2000 字）</label><textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、参与方式、报名说明等">' + esc(s.content || '') + '</textarea></div>' +
          uploaderBoxHtml('补充上传活动海报 / 配图（与上方勾选投稿图合计最多 3 张）') +
          '<div class="acts">' +
            '<button type="button" class="btn danger" data-rej="' + s.id + '">驳回</button>' +
            '<button type="submit" class="btn ok">✅ 核实通过并挂上地图</button>' +
          '</div></form>';
      }).join('');
      app.querySelectorAll('[data-evsub]').forEach((b) => { b.onclick = () => { window.__evSubTab = b.dataset.evsub; renderBody(); }; });

      app.querySelectorAll('.imgs img').forEach((im) => { im.onclick = () => openLb(im.src); });
      app.querySelectorAll('form[data-ev-form]').forEach((f) => {
        const id = Number(f.dataset.evForm);
        const cpSel = f.querySelector('[name="campus"]');
        const preSel = f.querySelector('[name="preset"]');
        const vnInp = f.querySelector('[name="venue"]');
        const upBox = f.querySelector('.up-box');
        const upCtrl = upBox ? bindImageUploader(upBox, { max: 3 }) : null;
        cpSel.onchange = () => {
          preSel.innerHTML = presetOptions(cpSel.value, cpSel.value === 'shahe' ? '沙河校区' : vnInp.value);
          if (cpSel.value === 'shahe') vnInp.value = '沙河校区';
          else if (vnInp.value === '沙河校区') vnInp.value = '知行北楼';
        };
        preSel.onchange = () => {
          const p = PRESETS.find((x) => x.id === preSel.value);
          if (p) vnInp.value = p.venue;
        };
        f.querySelector('[data-rej]').onclick = async () => {
          if (!confirm('确认驳回投稿 #' + id + ' 吗？')) return;
          try { await callAction('event_reject', { id }); toast('已驳回投稿 #' + id); loadAll(); } catch (e) { toast(e.message); }
        };
        f.onsubmit = async (e) => {
          e.preventDefault();
          const campus = cpSel.value;
          const venue = vnInp.value.trim();
          const preset = PRESETS.find((x) => x.id === preSel.value) || PRESETS.find((x) => x.campus === campus && (venue.includes(x.venue) || x.venue === venue));
          const attachPosterIndices = Array.from(f.querySelectorAll('input[name="attachSubImg"]:checked')).map((el) => Number(el.value));
          const newImages = upCtrl ? upCtrl.getState().newImages : [];
          if (attachPosterIndices.length + newImages.length > 3) {
            toast('勾选投稿图与补充上传图合计不能超过 3 张');
            return;
          }
          try {
            await callAction('event_approve', {
              id, campus, venue,
              subVenue: f.querySelector('[name="subVenue"]').value.trim(),
              lx: preset ? preset.lx : null,
              lz: preset ? preset.lz : null,
              tpKey: preset ? preset.tpKey : null,
              title: f.querySelector('[name="title"]').value.trim(),
              eventDate: f.querySelector('[name="eventDate"]').value.trim(),
              timeRange: f.querySelector('[name="timeRange"]').value.trim(),
              description: f.querySelector('[name="description"]').value.trim(),
              attachPosterIndices,
              newImages,
            });
            toast('✅ 已核实并挂上校园地图！');
            loadAll();
          } catch (err) { toast(err.message); }
        };
      });
      return;
    }
    window.__evSubBarHtml = evSubBar;
  }

  if (CUR_TAB === 'bugs' || CUR_TAB === 'materials') {
    const bugSub = window.__bugSubTab === 'materials' || CUR_TAB === 'materials' ? 'materials' : 'bugs';
    const cbm = DATA.counts || {};
    const bmSubBar = '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn' + (bugSub === 'bugs' ? ' active' : '') + '" data-bmsub="bugs">🐛 BUG/建议 (' + (cbm.openBugs || 0) + '待办)</button>' +
      '<button type="button" class="subtab-btn' + (bugSub === 'materials' ? ' active' : '') + '" data-bmsub="materials">📷 实景素材 (' + (cbm.pendingMaterials || 0) + '待审)</button>' +
    '</div>';
    if (bugSub === 'materials') {
      window.__bmSubBarHtml = bmSubBar;
    } else {
    const allBugs = DATA.bugReports || [];
    const aiCfg = DATA.bugAiSettings || { mode: 'manual', autoReplyOnDeploy: true, workerOnline: false, workerLastSeenAt: 0, secretConfigured: false };
    const isAutoInv = aiCfg.mode === 'investigate_only' || aiCfg.mode === 'semi_auto' || aiCfg.mode === 'full_auto';
    const curFilter = window.__bugFilter || (window.__bugShowAll ? 'all' : 'open');
    const kwRaw = String(window.__bugSearchKw || '').trim();
    const kw = kwRaw.toLowerCase();
    const openCnt = allBugs.filter((x) => x.status === 'open').length;
    const todoCnt = allBugs.filter((x) => x.status === 'todo').length;
    const doneCnt = allBugs.filter((x) => x.status === 'resolved').length;
    const aiWaitCnt = allBugs.filter((x) => x.aiJob && ['investigated', 'verified', 'needs_human', 'queued_investigate', 'investigating', 'queued_fix', 'fixing', 'queued_deploy', 'deploying'].includes(x.aiJob.phase)).length;
    let list = allBugs.filter((x) => {
      if (String(x.id) === String(FOCUS_ID)) return true;
      if (curFilter === 'open') return x.status === 'open';
      if (curFilter === 'todo') return x.status === 'todo';
      if (curFilter === 'resolved') return x.status === 'resolved';
      if (curFilter === 'ai') return Boolean(x.aiJob && !['idle', 'deployed', 'not_a_bug'].includes(x.aiJob.phase));
      return true;
    });
    if (kw) {
      list = list.filter((x) =>
        String(x.id).includes(kw) ||
        String(x.submitterName || '').toLowerCase().includes(kw) ||
        String(x.submitterGid || '').toLowerCase().includes(kw) ||
        String(x.content || '').toLowerCase().includes(kw) ||
        String(x.aiJob?.summary || '').toLowerCase().includes(kw) ||
        String(x.aiJob?.adminGuidance || '').toLowerCase().includes(kw) ||
        (x.replies || []).some((r) => String(r.content || '').toLowerCase().includes(kw))
      );
    }
    const aiAgo = aiCfg.workerLastSeenAt
      ? (Math.max(0, Math.round((Date.now() - aiCfg.workerLastSeenAt) / 1000)) + 's前')
      : '离线';
    const workerDot = '<span class="pill ' + (aiCfg.workerOnline ? 'green' : '') + '"><span class="bug-ai-dot ' + (aiCfg.workerOnline ? 'on' : 'off') + '"></span>AI守卫' + (aiCfg.workerOnline ? '在线(' + esc(aiAgo) + ')' : '离线') + '</span>';
    const aiBar = '<div class="ai-bar-mini">' +
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
        workerDot +
        (!aiCfg.secretConfigured ? '<span class="pill red">未配密钥</span>' : '') +
        '<span style="color:#9cc7de">策略（所有修复均须点「同意修复」才执行）：</span>' +
        '<button type="button" class="btn sm' + (!isAutoInv ? ' primary' : '') + '" data-aimode="manual">手动</button>' +
        '<button type="button" class="btn sm' + (isAutoInv ? ' primary' : '') + '" data-aimode="investigate_only">新单自动查因</button>' +
      '</div>' +
      '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#bfe6fa;cursor:pointer">' +
        '<input type="checkbox" id="bug-ai-autoreply" style="width:14px;height:14px;accent-color:#26ba82"' + (aiCfg.autoReplyOnDeploy ? ' checked' : '') + '> 上线后自动回复' +
      '</label>' +
    '</div>';
    const filterBar = bmSubBar + aiBar + '<div class="card" style="padding:9px 12px">' +
      '<div class="chead" style="flex-wrap:wrap;margin-bottom:7px"><span>🐛 BUG / 建议反馈</span>' +
      '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap">' +
        '<button type="button" class="btn sm' + (curFilter === 'open' ? ' primary' : '') + '" data-bfilter="open">待处理 (' + openCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'todo' ? ' primary' : '') + '" data-bfilter="todo">📋 待办清单 (' + todoCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'resolved' ? ' primary' : '') + '" data-bfilter="resolved">✅ 处理完成 (' + doneCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'ai' ? ' primary' : '') + '" data-bfilter="ai">AI进度 (' + aiWaitCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'all' ? ' primary' : '') + '" data-bfilter="all">全部 (' + allBugs.length + ')</button>' +
      '</div></div>' +
      '<div class="fld" style="margin-bottom:0"><input id="bug-search-inp" value="' + esc(window.__bugSearchKw || '') + '" placeholder="搜索编号、提交人、描述、修复要求或回复…"></div>' +
      '</div>';
    const aiPhaseMeta = {
      idle: ['待审批', ''],
      queued_investigate: ['⏳ 排队查验', 'blue'],
      investigating: ['🔎 AI 查验中…', 'gold'],
      investigated: ['📋 已查因·待同意修复', 'blue'],
      queued_fix: ['⏳ 已同意·排队修复', 'blue'],
      fixing: ['🛠️ AI 修复验证中…', 'gold'],
      verified: ['✅ 已验证·待上线', 'green'],
      queued_deploy: ['⏳ 排队上线', 'gold'],
      deploying: ['🚀 上线复验中…', 'gold'],
      deployed: ['🚀 已上线修复', 'green'],
      needs_human: ['⚠️ 需你指定思路', 'red'],
      not_a_bug: ['ℹ️ 未复现/非BUG', ''],
      failed: ['❌ 执行异常', 'red'],
    };
    const riskPill = (r) => r === 'low'
      ? '<span class="pill green">低风险</span>'
      : (r === 'medium' ? '<span class="pill gold">中风险</span>' : (r === 'high' ? '<span class="pill red">高风险</span>' : ''));
    if (!list.length) {
      app.innerHTML = filterBar + '<div class="empty">' + (allBugs.length ? '当前筛选下无 BUG / 建议记录' : '暂无 BUG / 建议反馈 🎉') + '</div>';
    } else {
      const stBadge = (st) => st === 'resolved'
        ? '<span class="pill green">✅ 处理完成</span>'
        : (st === 'todo'
          ? '<span class="pill blue">📋 待办清单</span>'
          : (st === 'ignored' ? '<span class="pill">⚪ 忽略/非问题</span>' : '<span class="pill red">待处理</span>'));
      app.innerHTML = filterBar + list.map((b) => {
        const hl = String(b.id) === String(FOCUS_ID) ? ' hl' : '';
        const m = b.meta || {};
        const diag = [
          m.zone ? m.zone : '',
          m.pos ? m.pos : '',
          m.viewport ? m.viewport : '',
          m.bundleHash ? m.bundleHash : '',
        ].filter(Boolean).join(' · ');
        const jsErrs = Array.isArray(m.jsErrors) ? m.jsErrors : [];
        const apiFails = Array.isArray(m.apiFails) ? m.apiFails : [];
        const accSnap = (m.accountAtSubmit && typeof m.accountAtSubmit === 'object') ? m.accountAtSubmit : null;
        const hasRichDiag = Boolean(jsErrs.length || apiFails.length || m.sceneMode || m.bundleHash || m.vehicle || accSnap || (Array.isArray(m.openUi) && m.openUi.length) || m.ua);
        const diagTags = [
          accSnap ? ('账号: ' + (accSnap.loggedIn ? (accSnap.vstatus || 'none') : '游客')) : '',
          m.sceneMode ? ('场景: ' + m.sceneMode) : '',
          m.vehicle && m.vehicle !== 'foot' ? ('载具: ' + m.vehicle) : '',
          m.device ? ('设备: ' + m.device) : '',
          m.bundleHash ? ('包: ' + m.bundleHash) : '',
        ].filter(Boolean);
        const diagDetailsHtml = hasRichDiag
          ? '<details class="bug-diag-details">' +
              '<summary><span>🔬 现场诊断快照</span>' +
                (jsErrs.length ? '<span class="pill red">JS错 ' + jsErrs.length + '</span>' : '') +
                (apiFails.length ? '<span class="pill gold">接口错 ' + apiFails.length + '</span>' : '') +
              '</summary>' +
              (diagTags.length ? '<div class="bug-diag-grid">' + diagTags.map((tg) => '<span class="bug-diag-tag">' + esc(tg) + '</span>').join('') + '</div>' : '') +
              (jsErrs.length ? '<div class="bug-diag-list">' + jsErrs.map((er) =>
                '<div class="bug-diag-err">[' + esc(er.kind || 'err') + '] ' + esc(er.msg || '') + (er.src ? ' @ ' + esc(er.src) + (er.line ? ':' + er.line : '') : '') + '</div>'
              ).join('') + '</div>' : '') +
              (apiFails.length ? '<div class="bug-diag-list">' + apiFails.map((af) =>
                '<div class="bug-diag-api">' + esc((af.method || 'GET') + ' ' + (af.path || '') + ' → ' + (af.status || 0)) + '</div>'
              ).join('') + '</div>' : '') +
            '</details>'
          : '';
        const imgs = (b.imageUrls || []).map((u, idx) =>
          '<img src="' + esc(withTok(u)) + '" alt="BUG截图' + (idx + 1) + '">'
        ).join('');
        const who = esc(b.submitterName || '访客') + (b.submitterGid ? ' (' + esc(b.submitterGid) + ')' : '') + (b.contact ? ' · ' + esc(b.contact) : '');
        const reps = Array.isArray(b.replies) ? b.replies : [];
        const aj = b.aiJob || null;
        const ajPhase = aj ? (aj.phase || 'idle') : 'idle';
        const pm = aiPhaseMeta[ajPhase] || [ajPhase, ''];
        const isQueued = ajPhase.startsWith('queued_');
        const isRunning = ['investigating', 'fixing', 'deploying'].includes(ajPhase);
        const canDeploy = Boolean(aj && (ajPhase === 'verified' || ((ajPhase === 'failed' || ajPhase === 'needs_human') && aj.fixReport)));
        const filesHtml = aj && aj.touchedFiles && aj.touchedFiles.length
          ? '<div class="bug-ai-files">' + aj.touchedFiles.map((f) => '<span class="bug-ai-file">' + esc(f) + '</span>').join('') + '</div>'
          : '';
        const aiActionBtns = isRunning
          ? '<span style="font-size:12px;color:#ffd28c">⏳ 本地 AI 正在执行中，请稍候…</span>'
          : (isQueued
            ? '<button type="button" class="btn sm warn" data-aidisp="cancel" data-bid="' + b.id + '">⏹ 取消排队</button>'
            : (canDeploy
              ? '<button type="button" class="btn sm ok" data-aidisp="deploy" data-bid="' + b.id + '">🚀 确认上线</button>' +
                '<button type="button" class="btn sm" data-aidisp="fix" data-bid="' + b.id + '">🛠️ 按新思路重修</button>'
              : '<button type="button" class="btn sm ok" data-aidisp="fix" data-bid="' + b.id + '">✅ 同意修复</button>' +
                '<button type="button" class="btn sm" data-aidisp="investigate" data-bid="' + b.id + '">🔍 先查原因</button>'));
        const aiBoxHtml = '<div class="bug-ai-box st-' + esc(ajPhase) + (aj && aj.riskLevel ? ' risk-' + esc(aj.riskLevel) : '') + '">' +
          '<div class="bug-ai-head">' +
            '<span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">🛠️ 修复审批 ' +
              '<span class="pill ' + pm[1] + '">' + pm[0] + '</span>' +
              (aj ? riskPill(aj.riskLevel) : '') +
            '</span>' +
            (aj && aj.updated ? '<span style="font-weight:400;font-size:11px;color:#83adc4">' + fmtTs(aj.updated) + '</span>' : '') +
          '</div>' +
          (aj && aj.summary ? '<div class="bug-ai-sec"><b>📌 AI 结论</b>' + esc(aj.summary) + '</div>' : '') +
          (aj && aj.diagnosis ? '<details class="bug-diag-details" style="margin:5px 0"><summary>🔎 查看根因与方案详情</summary><div class="bug-ai-sec" style="margin-top:5px">' + esc(aj.diagnosis) + (aj.fixPlan ? '\\n\\n【拟定方案】\\n' + esc(aj.fixPlan) : '') + '</div></details>' : '') +
          (aj && aj.fixReport ? '<div class="bug-ai-sec"><b>🛠️ 修复与验证</b>' + esc(aj.fixReport) + filesHtml + '</div>' : filesHtml) +
          (aj && aj.deployReport ? '<div class="bug-ai-sec"><b>🚀 上线复验</b>' + esc(aj.deployReport) + '</div>' : '') +
          (aj && aj.errorMsg ? '<div class="bug-ai-sec" style="border-color:rgba(245,166,35,.45);color:#ffd28c"><b>⚠️ 提示</b>' + esc(aj.errorMsg) + '</div>' : '') +
          '<div class="fld" style="margin:7px 0 6px"><label>怎么修（选填：输入你的修复思路或要求，点「同意修复」后 AI 将严格按此执行）</label>' +
            '<textarea data-bug-guide="' + b.id + '" rows="2" maxlength="2000" placeholder="例如：把按钮位置挪到右侧、或者改用 XXX 方案；留空则按 AI 排查方案修…">' + esc(aj && aj.adminGuidance ? aj.adminGuidance : '') + '</textarea></div>' +
          '<div class="acts" style="margin-top:4px;justify-content:flex-start">' + aiActionBtns + '</div>' +
        '</div>';
        const repsHtml = reps.length
          ? '<div class="bug-replies">' +
              reps.map((rp) =>
                '<div class="bug-reply-item">' +
                  '<div class="bug-reply-head"><span>💬 ' + esc(rp.authorName || '官方') + ' · ' + fmtTs(rp.created) + '</span>' +
                    '<button type="button" class="bug-reply-del" data-brep-del="' + rp.id + '" data-brep-bid="' + b.id + '">删除</button></div>' +
                  '<div class="bug-reply-body">' + esc(rp.content) + '</div>' +
                '</div>'
              ).join('') +
            '</div>'
          : '';
        const rewardPills = (b.rewardedBounce ? '<span class="pill green">🦘 已奖弹跳</span>' : '') +
          (b.rewardedPoint ? '<span class="pill gold">⭐ 已奖积分</span>' : '');
        const canRewardUser = Boolean(b.userId);
        const replyRewardChks = canRewardUser
          ? '<span class="reward-chks">' +
              (!b.rewardedBounce ? '<label class="reward-chk"><input type="checkbox" data-bug-rb="' + b.id + '"> 🦘 +30s弹跳</label>' : '') +
              (!b.rewardedPoint ? '<label class="reward-chk"><input type="checkbox" data-bug-rp="' + b.id + '"> ⭐ +1积分</label>' : '') +
            '</span>'
          : '';
        return '<div class="card' + hl + '" data-bug-card="' + b.id + '">' +
          '<div class="chead" style="flex-wrap:wrap"><span>#' + b.id + ' [' + esc(b.category || '其他') + '] ' + who + '</span><span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">' + stBadge(b.status) + rewardPills + '<span style="font-weight:400;color:#8cb8ce">' + fmtTs(b.created) + '</span></span></div>' +
          (diag ? '<div style="font-size:11px;color:#8cb8ce;margin-bottom:6px">' + esc(diag) + '</div>' : '') +
          '<div class="raw">' + esc(b.content) + '</div>' +
          (imgs ? '<div class="imgs">' + imgs + '</div>' : '') +
          diagDetailsHtml +
          aiBoxHtml +
          repsHtml +
          '<div class="bug-reply-box">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">' +
              '<span style="font-size:11.5px;color:#9cc4da;font-weight:700">💬 回复玩家</span>' +
              (aj && aj.suggestedReply ? '<button type="button" class="link-btn" data-aifill="' + b.id + '">填入AI草稿</button>' : '') +
            '</div>' +
            '<textarea data-bug-reply="' + b.id + '" rows="2" maxlength="1500" placeholder="输入给玩家的回复（玩家在共创记录可见）…"></textarea>' +
            '<div class="reply-inline">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
                '<select data-bug-reply-st="' + b.id + '">' +
                  '<option value="">仅发送回复</option>' +
                  '<option value="resolved">回复并标为「✅ 处理完成」</option>' +
                  '<option value="todo">回复并「📋 加入待办清单」</option>' +
                  '<option value="ignored">回复并「⚪ 忽略/非问题」</option>' +
                '</select>' +
                replyRewardChks +
              '</div>' +
              '<button type="button" class="btn sm blue" data-breply="' + b.id + '">💬 发送回复</button>' +
            '</div>' +
          '</div>' +
          '<div class="plan-bridge-bar">' +
            '<span style="font-size:12px;color:#9df2d0;font-weight:700">🏗️ 转入共创工作台：</span>' +
            '<select data-bug-plan-mod="' + b.id + '">' + studioModuleOptionsHtml(b.planModuleId || b.suggestedModuleId, false) + '</select>' +
            '<button type="button" class="btn sm ok" data-bug-plan="' + b.id + '">' + (b.planModuleId ? '📌 再派发/更新模块' : '📌 列入共创计划') + '</button>' +
            (b.planModuleId
              ? '<span class="pill green">已列入 → ' + esc(studioModuleLabel(b.planModuleId)) + '</span>' +
                '<a class="btn sm blue" style="text-decoration:none" href="/api/studio-cloud/page#mod=' + encodeURIComponent(b.planModuleId) + '" target="_blank" rel="noopener">↗ 去共创台修</a>'
              : '') +
          '</div>' +
          '<div class="triage-bar">' +
            (canRewardUser && !b.rewardedBounce ? '<button type="button" class="btn sm ok" data-breward="bounce" data-bid="' + b.id + '" data-bcur="' + esc(b.status) + '">🦘 采纳奖弹跳(+30s)</button>' : '') +
            (canRewardUser && !b.rewardedPoint ? '<button type="button" class="btn sm gold" data-breward="point" data-bid="' + b.id + '" data-bcur="' + esc(b.status) + '">⭐ 采纳奖积分(+1)</button>' : '') +
            (b.status !== 'todo' ? '<button type="button" class="btn sm blue" data-bact="todo" data-bid="' + b.id + '">📋 加入待办</button>' : '') +
            (b.status !== 'resolved' ? '<button type="button" class="btn sm" data-bact="resolved" data-bid="' + b.id + '">✅ 处理完成</button>' : '') +
            (b.status !== 'ignored' ? '<button type="button" class="btn sm warn" data-bact="ignored" data-bid="' + b.id + '">⚪ 忽略/非问题</button>' : '') +
          '</div>' +
          '<details class="act-more"><summary>⚙️ 更多操作（内部备注 / 重新打开 / 删除）</summary><div class="act-more-body">' +
            '<div class="fld" style="margin-bottom:7px"><label>内部备注（仅管理员可见）</label><input data-bug-note="' + b.id + '" value="' + esc(b.adminNote || '') + '" placeholder="记录内部备注…"></div>' +
            '<div class="acts" style="margin-top:0;justify-content:flex-start">' +
              (b.status !== 'open' ? '<button type="button" class="btn sm blue" data-bact="open" data-bid="' + b.id + '">🔄 重新打开</button>' : '') +
              '<button type="button" class="btn sm danger" data-bdel="' + b.id + '">🗑️ 删除工单</button>' +
            '</div>' +
          '</div></details>' +
        '</div>';
      }).join('');
    }
    app.querySelectorAll('[data-bmsub]').forEach((b) => {
      b.onclick = () => { CUR_TAB = 'bugs'; window.__bugSubTab = b.dataset.bmsub; renderBody(); };
    });
    app.querySelectorAll('[data-aimode]').forEach((btn) => {
      btn.onclick = async () => {
        const mode = btn.dataset.aimode;
        try {
          await callAction('bug_ai_settings', { mode });
          toast(mode === 'investigate_only' ? '🔍 已开启：新 BUG 自动查因，须你点同意才修' : '🖐️ 已切为纯手动模式');
          loadAll();
        } catch (e) { toast(e.message || '切换失败'); }
      };
    });
    const autoReplyChk = document.getElementById('bug-ai-autoreply');
    if (autoReplyChk) {
      autoReplyChk.onchange = async () => {
        try {
          await callAction('bug_ai_settings', { autoReplyOnDeploy: autoReplyChk.checked });
          toast(autoReplyChk.checked ? '✅ 已开启上线后自动回复' : '已关闭上线后自动回复');
        } catch (e) { toast(e.message || '保存失败'); }
      };
    }
    app.querySelectorAll('[data-aidisp]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.bid);
        const op = btn.dataset.aidisp;
        const guideEl = app.querySelector('[data-bug-guide="' + id + '"]');
        const guidance = guideEl ? guideEl.value.trim() : '';
        if (op === 'deploy' && !confirm('确认上线 BUG #' + id + ' 的修复吗？')) return;
        btn.disabled = true;
        try {
          await callAction('bug_ai_dispatch', { id, op, guidance });
          const tip = {
            investigate: '🔍 已派发 AI 查验 BUG #' + id,
            fix: guidance ? '✅ 已同意修复 BUG #' + id + '（已附带你的修复思路）' : '✅ 已同意修复 BUG #' + id,
            deploy: '🚀 已批准上线 BUG #' + id,
            cancel: '⏹ 已取消 BUG #' + id + ' 排队',
          }[op] || '操作成功';
          toast(tip);
          loadAll();
        } catch (e) {
          toast(e.message || '派发失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-aifill]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.dataset.aifill);
        const item = allBugs.find((x) => x.id === id);
        const taEl = app.querySelector('[data-bug-reply="' + id + '"]');
        if (item && item.aiJob && item.aiJob.suggestedReply && taEl) {
          taEl.value = item.aiJob.suggestedReply;
          taEl.focus();
          toast('已填入 AI 建议回复');
        }
      };
    });
    scheduleBugAiPollIfNeeded();
    app.querySelectorAll('[data-bfilter]').forEach((btn) => {
      btn.onclick = () => {
        window.__bugFilter = btn.dataset.bfilter;
        window.__bugShowAll = (window.__bugFilter === 'all');
        renderBody();
      };
    });
    const bugSearchInp = document.getElementById('bug-search-inp');
    if (bugSearchInp) {
      bindImeSearch(bugSearchInp, (val) => {
        window.__bugSearchKw = val;
        renderBody();
      }, 160);
    }
    app.querySelectorAll('.imgs img').forEach((im) => { im.onclick = () => openLb(im.src); });
    app.querySelectorAll('[data-bug-plan]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.bugPlan);
        const sel = app.querySelector('[data-bug-plan-mod="' + id + '"]');
        const moduleId = sel ? sel.value : '';
        if (!moduleId) { toast('请先选择归属的建筑或玩法模块'); return; }
        btn.disabled = true;
        try {
          const r = await callAction('bug_plan_to_studio', { id, moduleId });
          toast('✅ 已列入共创计划 → ' + (r.moduleName || moduleId) + (r.copiedPhotos ? '（同步 ' + r.copiedPhotos + ' 张截图）' : ''));
          loadAll();
        } catch (err) {
          toast(err.message || '列入共创计划失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-breply]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.breply);
        const stSel = app.querySelector('[data-bug-reply-st="' + id + '"]');
        const st = stSel ? stSel.value : '';
        const taEl = app.querySelector('[data-bug-reply="' + id + '"]');
        const noteEl = app.querySelector('[data-bug-note="' + id + '"]');
        const rbChk = app.querySelector('[data-bug-rb="' + id + '"]');
        const rpChk = app.querySelector('[data-bug-rp="' + id + '"]');
        const grantBounce = !!(rbChk && rbChk.checked);
        const grantPoint = !!(rpChk && rpChk.checked);
        const content = taEl ? taEl.value.trim() : '';
        if (!content) { toast('请先输入回复内容'); if (taEl) taEl.focus(); return; }
        btn.disabled = true;
        try {
          const r = await callAction('bug_reply', {
            id,
            content,
            status: st || undefined,
            adminNote: noteEl ? noteEl.value.trim() : undefined,
            grantBounce,
            grantPoint,
          });
          const rTips = [];
          if (r.grantedBounce) rTips.push('+30s弹跳');
          if (r.grantedPoint) rTips.push('+1积分');
          const stTxt = st === 'resolved' ? '已处理完成' : (st === 'todo' ? '已加入待办清单' : (st === 'ignored' ? '已忽略/非问题' : '回复已发送'));
          toast('💬 ' + stTxt + (rTips.length ? '（已发奖：' + rTips.join(' + ') + '）' : ''));
          loadAll();
        } catch (e) {
          toast(e.message || '发送回复失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-brep-del]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.brepBid);
        const replyId = Number(btn.dataset.brepDel);
        if (!confirm('确认删除这条官方回复吗？')) return;
        try {
          await callAction('bug_reply_delete', { id, replyId });
          toast('已删除回复');
          loadAll();
        } catch (e) { toast(e.message || '删除失败'); }
      };
    });
    app.querySelectorAll('[data-breward]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.bid);
        const kind = btn.dataset.breward;
        const curSt = btn.dataset.bcur || 'open';
        const noteEl = app.querySelector('[data-bug-note="' + id + '"]');
        const nextSt = curSt === 'open' ? 'resolved' : curSt;
        btn.disabled = true;
        try {
          const r = await callAction('bug_status', {
            id,
            status: nextSt,
            adminNote: noteEl ? noteEl.value.trim() : undefined,
            grantBounce: kind === 'bounce',
            grantPoint: kind === 'point',
          });
          if (kind === 'bounce') {
            toast(r.grantedBounce ? '🦘 已采纳并发放 +30s 弹跳动作！' : '该工单弹跳奖励此前已发放');
          } else {
            toast(r.grantedPoint ? '⭐ 已采纳并发放 +1 执法积分！' : '该工单积分奖励此前已发放');
          }
          loadAll();
        } catch (e) {
          toast(e.message || '发奖失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-bact]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.bid);
        const nextSt = btn.dataset.bact;
        const noteEl = app.querySelector('[data-bug-note="' + id + '"]');
        btn.disabled = true;
        try {
          await callAction('bug_status', {
            id,
            status: nextSt,
            adminNote: noteEl ? noteEl.value.trim() : undefined,
            grantBounce: false,
            grantPoint: false,
          });
          const lbl = nextSt === 'todo' ? '📋 已加入待办清单' : (nextSt === 'resolved' ? '✅ 已标为处理完成' : (nextSt === 'ignored' ? '⚪ 已标为忽略/非问题' : '🔄 已重新打开'));
          toast(lbl + ' #' + id);
          loadAll();
        } catch (e) {
          toast(e.message || '操作失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-bdel]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.bdel);
        if (!confirm('确认彻底删除 BUG #' + id + ' 及关联截图吗？')) return;
        try {
          await callAction('bug_delete', { id });
          toast('已删除 BUG #' + id);
          loadAll();
        } catch (e) { toast(e.message); }
      };
    });
    return;
    }
  }

  if (CUR_TAB === 'violations' || (CUR_TAB === 'moderation' && window.__modSubTab === 'violations')) {
    const cmod = DATA.counts || {};
    const modSubBarV = '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn" data-modsub="words">🛡️ 人工复核与高危 (' + ((cmod.pendingAppeals || 0) + (cmod.pendingSevereAlerts || 0)) + '待审)</button>' +
      '<button type="button" class="subtab-btn active" data-modsub="violations">📢 玩家举报 (' + (cmod.pendingViolations || 0) + '待核实)</button>' +
    '</div>';
    const allV = DATA.violationReports || [];
    const curFilter = window.__vrFilter || 'pending';
    const kw = String(window.__vrSearchKw || '').trim().toLowerCase();
    const pendCnt = allV.filter((x) => x.status === 'pending').length;
    const verCnt = allV.filter((x) => x.status === 'verified').length;
    const rejCnt = allV.filter((x) => x.status === 'rejected').length;
    let list = allV.filter((x) => {
      if (curFilter === 'pending') return x.status === 'pending';
      if (curFilter === 'verified') return x.status === 'verified';
      if (curFilter === 'rejected') return x.status === 'rejected';
      return true;
    });
    if (kw) {
      list = list.filter((x) =>
        String(x.id).includes(kw) ||
        String(x.targetName || '').toLowerCase().includes(kw) ||
        String(x.reporterName || '').toLowerCase().includes(kw) ||
        String(x.evidence || '').toLowerCase().includes(kw) ||
        String(x.categoryLabel || '').toLowerCase().includes(kw)
      );
    }
    const filterBar = modSubBarV + '<div class="card" style="padding:10px 13px">' +
      '<div class="chead" style="flex-wrap:wrap;margin-bottom:8px"><span>🚨 玩家违规举报审核（发言 / 违规ID / 作弊 · 仅首位核实执法者获 +1 金点）</span>' +
      '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap">' +
        '<button type="button" class="btn' + (curFilter === 'pending' ? ' primary' : '') + '" data-vrfilter="pending">⏳ 待核实 (' + pendCnt + ')</button>' +
        '<button type="button" class="btn' + (curFilter === 'verified' ? ' primary' : '') + '" data-vrfilter="verified">✅ 已核实 (' + verCnt + ')</button>' +
        '<button type="button" class="btn' + (curFilter === 'rejected' ? ' primary' : '') + '" data-vrfilter="rejected">❌ 已驳回 (' + rejCnt + ')</button>' +
        '<button type="button" class="btn' + (curFilter === 'all' ? ' primary' : '') + '" data-vrfilter="all">全部 (' + allV.length + ')</button>' +
      '</div></div>' +
      '<div class="fld" style="margin-bottom:0"><input id="vr-search-inp" value="' + esc(window.__vrSearchKw || '') + '" placeholder="搜索举报编号、被举报人ID、举报人或违规证据…"></div>' +
      '</div>';
    const stBadge = (v) => v.status === 'verified'
      ? (v.rewarded ? '<span class="pill green">已核实 · 已奖 +1 金点</span>' : '<span class="pill blue">已核实 · 同事件不重复奖</span>')
      : (v.status === 'rejected' ? '<span class="pill red">已驳回</span>' : '<span class="pill gold">待核实</span>');
    if (!list.length) {
      app.innerHTML = filterBar + '<div class="empty">当前筛选条件下暂无违规举报记录 🛡️</div>';
    } else {
      app.innerHTML = filterBar + list.map((v) => {
        const imgs = (v.imageUrls || []).map((u, idx) =>
          '<img src="' + esc(withTok(u)) + '" alt="举报截图' + (idx + 1) + '">'
        ).join('');
        const dupWarn = (!v.rewarded && v.firstRewardedId && v.firstRewardedId !== v.id)
          ? '<div style="margin:6px 0;padding:5px 8px;border-radius:4px;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.45);color:#fde68a;font-size:12px">⚠️ 同一起违规事件已由首位举报人「' + esc(v.firstRewardedName || '同学') + '」(#' + v.firstRewardedId + ') 领取 +1 金点，本条核实不会重复发奖。</div>'
          : '';
        return '<div class="card" data-vr-card="' + v.id + '">' +
          '<div class="chead" style="flex-wrap:wrap"><span>🚨 举报 #' + v.id + ' · <b style="color:#ff8a94">' + esc(v.categoryLabel) + '</b> · 被举报人：<b>' + esc(v.targetName || '未填') + '</b></span>' +
            '<span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">' + stBadge(v) +
            '<span style="font-weight:400;color:#8cb8ce">' + fmtTs(v.created) + '</span></span></div>' +
          '<div style="font-size:12px;color:#b8dced;margin-bottom:6px">举报人：<b>' + esc(v.reporterName) + '</b>' + (v.reporterGid ? ' (GID ' + esc(v.reporterGid) + ')' : '') + ' · 校区：' + esc(v.campus) + '</div>' +
          dupWarn +
          '<div class="raw">' + esc(v.evidence || '') + '</div>' +
          (imgs ? '<div class="imgs">' + imgs + '</div>' : '') +
          '<div class="fld" style="margin:6px 0"><label>后台核实备注（举报人可见）</label>' +
            '<input data-vr-note="' + v.id + '" value="' + esc(v.adminNote || '') + '" placeholder="例如：已核实该发言违规并处理，作为首位举报人已发放 +1 执法金点"></div>' +
          '<div class="acts">' +
            (v.status !== 'verified' ? '<button type="button" class="btn ok" data-vract="verified" data-vrgrant="1" data-vrid="' + v.id + '">✅ 核实属实（首位奖 +1 金点）</button>' : '') +
            (v.status !== 'verified' ? '<button type="button" class="btn blue" data-vract="verified" data-vrgrant="0" data-vrid="' + v.id + '">✅ 核实归档（重复举报不发奖）</button>' : '') +
            (v.status !== 'rejected' ? '<button type="button" class="btn warn" data-vract="rejected" data-vrgrant="0" data-vrid="' + v.id + '">❌ 驳回</button>' : '') +
            '<button type="button" class="btn danger" data-vrdel="' + v.id + '">🗑️ 删除</button>' +
          '</div></div>';
      }).join('');
    }
    app.querySelectorAll('[data-modsub]').forEach((b) => {
      b.onclick = () => { CUR_TAB = 'moderation'; window.__modSubTab = b.dataset.modsub; renderBody(); };
    });
    app.querySelectorAll('[data-vrfilter]').forEach((btn) => {
      btn.onclick = () => { window.__vrFilter = btn.dataset.vrfilter; renderBody(); };
    });
    const vrInp = document.getElementById('vr-search-inp');
    if (vrInp) {
      bindImeSearch(vrInp, (val) => {
        window.__vrSearchKw = val;
        renderBody();
      }, 160);
    }
    app.querySelectorAll('.imgs img').forEach((im) => { im.onclick = () => openLb(im.src); });
    app.querySelectorAll('[data-vract]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.vrid);
        const status = btn.dataset.vract;
        const grantReward = btn.dataset.vrgrant === '1';
        const noteEl = app.querySelector('[data-vr-note="' + id + '"]');
        btn.disabled = true;
        try {
          const r = await callAction('violation_review', { id, status, grantReward, adminNote: noteEl ? noteEl.value.trim() : '' });
          if (status === 'verified') {
            toast(r.rewarded ? '✅ 已核实属实，已向首位举报人发放 +1 执法金点！' : (r.duplicateReward ? '✅ 已核实归档（同事件奖励已由首位举报人领取）' : '✅ 已核实归档（未重复发奖）'));
          } else {
            toast('❌ 已驳回举报 #' + id);
          }
          loadAll();
        } catch (e) {
          toast(e.message || '操作失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-vrdel]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.vrdel);
        if (!confirm('确认删除举报记录 #' + id + ' 吗？')) return;
        try { await callAction('violation_delete', { id }); toast('🗑️ 已删除举报 #' + id); loadAll(); } catch (e) { toast(e.message); }
      };
    });
    return;
  }

  if (CUR_TAB === 'materials' || (CUR_TAB === 'bugs' && window.__bugSubTab === 'materials')) {
    const bmSubBarM = window.__bmSubBarHtml || '';
    window.__bmSubBarHtml = '';
    const allMats = DATA.materials || [];
    const curFilter = window.__matFilter || 'pending';
    const kwRaw = String(window.__matSearchKw || '').trim();
    const kw = kwRaw.toLowerCase();
    const pendCnt = allMats.filter((x) => x.status === 'pending').length;
    const todoCnt = allMats.filter((x) => x.status === 'todo').length;
    const okCnt = allMats.filter((x) => x.status === 'approved').length;
    const rejCnt = allMats.filter((x) => x.status === 'rejected').length;
    let list = allMats.filter((x) => {
      if (String(x.id) === String(FOCUS_ID)) return true;
      if (curFilter === 'pending') return x.status === 'pending';
      if (curFilter === 'todo') return x.status === 'todo';
      if (curFilter === 'approved') return x.status === 'approved';
      if (curFilter === 'rejected') return x.status === 'rejected';
      return true;
    });
    if (kw) {
      list = list.filter((x) =>
        String(x.id).includes(kw) ||
        String(x.submitterName || '').toLowerCase().includes(kw) ||
        String(x.submitterGid || '').toLowerCase().includes(kw) ||
        String(x.zone || '').toLowerCase().includes(kw) ||
        String(x.description || '').toLowerCase().includes(kw) ||
        String(x.reviewNote || '').toLowerCase().includes(kw)
      );
    }
    const filterBar = bmSubBarM + '<div class="card" style="padding:10px 13px">' +
      '<div class="chead" style="flex-wrap:wrap;margin-bottom:8px"><span>📷 校园共创 · 玩家实景素材审核队列</span>' +
      '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap">' +
        '<button type="button" class="btn sm' + (curFilter === 'pending' ? ' primary' : '') + '" data-mfilter="pending">⏳ 待审核 (' + pendCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'todo' ? ' primary' : '') + '" data-mfilter="todo">📋 待办清单 (' + todoCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'approved' ? ' primary' : '') + '" data-mfilter="approved">✅ 已采纳/完成 (' + okCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'rejected' ? ' primary' : '') + '" data-mfilter="rejected">❌ 已驳回 (' + rejCnt + ')</button>' +
        '<button type="button" class="btn sm' + (curFilter === 'all' ? ' primary' : '') + '" data-mfilter="all">全部 (' + allMats.length + ')</button>' +
      '</div></div>' +
      '<div class="fld" style="margin-bottom:0"><input id="mat-search-inp" value="' + esc(window.__matSearchKw || '') + '" placeholder="搜索素材编号、投稿人、GID、校园区域或说明…"></div>' +
      '</div>';
    const stBadge = (st) => st === 'approved'
      ? '<span class="pill green">✅ 已采纳/完成</span>'
      : (st === 'todo'
        ? '<span class="pill blue">📋 待办清单</span>'
        : (st === 'rejected' ? '<span class="pill red">❌ 已驳回</span>' : '<span class="pill gold">⏳ 待审核</span>'));
    if (!list.length) {
      app.innerHTML = filterBar + '<div class="empty">' + (allMats.length ? '当前筛选条件下没有素材记录（可点「全部」查看历史）' : '暂无玩家提交的校园实景素材 📷') + '</div>';
    } else {
      app.innerHTML = filterBar + list.map((mt) => {
        const hl = String(mt.id) === String(FOCUS_ID) ? ' hl' : '';
        const who = esc(mt.submitterName || '访客') + (mt.submitterGid ? ' (ID ' + esc(mt.submitterGid) + ')' : '');
        const hasPos = mt.posX != null && mt.posZ != null;
        const coordText = hasPos
          ? ('X=' + mt.posX + ', Z=' + mt.posZ + (mt.posY != null ? ', Y=' + mt.posY : ''))
          : '未记录坐标';
        const copyVal = hasPos
          ? JSON.stringify({ x: mt.posX, y: mt.posY != null ? mt.posY : 0.08, z: mt.posZ, zone: mt.zone || '' })
          : '';
        const imgs = (mt.imageUrls || []).map((u, idx) =>
          '<img src="' + esc(withTok(u)) + '" alt="素材照片' + (idx + 1) + '">'
        ).join('');
        const matRewardPills = (mt.rewardedBounce ? '<span class="pill green">🦘 已奖弹跳</span>' : '') +
          (mt.rewardedPoint ? '<span class="pill gold">⭐ 已奖积分</span>' : '');
        const canRewardMat = Boolean(mt.userId);
        return '<div class="card' + hl + '" data-mat-card="' + mt.id + '">' +
          '<div class="chead" style="flex-wrap:wrap"><span>📷 素材 #' + mt.id + ' · ' + who + '</span>' +
            '<span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">' + stBadge(mt.status) + matRewardPills +
            '<span class="pill blue">' + (mt.imageUrls ? mt.imageUrls.length : 0) + ' 张照片</span>' +
            '<span style="font-weight:400;color:#8cb8ce">' + fmtTs(mt.created) + '</span></span></div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;padding:6px 9px;border-radius:6px;background:rgba(12,35,52,.72);border:1px solid rgba(114,205,244,.22)">' +
            '<span style="font-size:12px;color:#bfe6fa">📍 采集位置：<b>' + esc(mt.zone || '校园') + '</b> · <code>' + esc(coordText) + '</code></span>' +
            (copyVal ? '<button type="button" class="btn sm" data-mcopy="' + esc(copyVal) + '">📋 复制坐标</button>' : '') +
          '</div>' +
          (mt.description ? '<div class="raw">' + esc(mt.description) + '</div>' : '') +
          (imgs ? '<div class="imgs">' + imgs + '</div>' : '') +
          (mt.reviewedAt ? '<div style="font-size:11.5px;color:#8cb8ce;margin:6px 0">审核记录：' + esc(mt.reviewerName || '官方') + ' · ' + fmtTs(mt.reviewedAt) + '</div>' : '') +
          '<div class="fld" style="margin-bottom:6px"><label>审核反馈 / 备注（玩家在「共创 → 提交记录」可见）</label>' +
            '<input data-mat-note="' + mt.id + '" value="' + esc(mt.reviewNote || '') + '" placeholder="例如：已采纳，后续将按此组照片精修建模 / 照片不完整请补拍…"></div>' +
          '<div class="plan-bridge-bar">' +
            '<span style="font-size:12px;color:#9df2d0;font-weight:700">🏛️ 同步到建筑图库：</span>' +
            '<select data-mat-plan-mod="' + mt.id + '">' + studioModuleOptionsHtml(mt.planModuleId || mt.suggestedModuleId, true) + '</select>' +
            '<button type="button" class="btn sm ok" data-mat-plan="' + mt.id + '">' + (mt.planModuleId ? '📌 再入库到其他建筑' : '📌 一键入库建筑图库') + '</button>' +
            (mt.planModuleId
              ? '<span class="pill green">已入库 → ' + esc(studioModuleLabel(mt.planModuleId)) + '</span>' +
                '<a class="btn sm blue" style="text-decoration:none" href="/api/studio-cloud/page#mod=' + encodeURIComponent(mt.planModuleId) + '" target="_blank" rel="noopener">↗ 去建筑图库看</a>'
              : '') +
          '</div>' +
          '<div class="triage-bar">' +
            (canRewardMat && !mt.rewardedBounce ? '<button type="button" class="btn sm ok" data-mreward="bounce" data-mid="' + mt.id + '" data-mcur="' + esc(mt.status) + '">🦘 采纳奖弹跳(+30s)</button>' : '') +
            (canRewardMat && !mt.rewardedPoint ? '<button type="button" class="btn sm gold" data-mreward="point" data-mid="' + mt.id + '" data-mcur="' + esc(mt.status) + '">⭐ 采纳奖积分(+1)</button>' : '') +
            (mt.status !== 'todo' ? '<button type="button" class="btn sm blue" data-mact="todo" data-mid="' + mt.id + '">📋 加入待办</button>' : '') +
            (mt.status !== 'approved' ? '<button type="button" class="btn sm" data-mact="approved" data-mid="' + mt.id + '">✅ 处理完成</button>' : '') +
            (mt.status !== 'rejected' ? '<button type="button" class="btn sm warn" data-mact="rejected" data-mid="' + mt.id + '">❌ 驳回/忽略</button>' : '') +
          '</div>' +
          '<details class="act-more"><summary>⚙️ 更多操作（恢复待审 / 删除）</summary><div class="act-more-body"><div class="acts" style="margin-top:0;justify-content:flex-start">' +
            (mt.status !== 'pending' ? '<button type="button" class="btn sm blue" data-mact="pending" data-mid="' + mt.id + '">🔄 恢复待审</button>' : '') +
            '<button type="button" class="btn sm danger" data-mdel="' + mt.id + '">🗑️ 删除素材</button>' +
          '</div></div></details>' +
        '</div>';
      }).join('');
    }
    app.querySelectorAll('[data-bmsub]').forEach((b) => {
      b.onclick = () => { CUR_TAB = 'bugs'; window.__bugSubTab = b.dataset.bmsub; renderBody(); };
    });
    app.querySelectorAll('[data-mfilter]').forEach((btn) => {
      btn.onclick = () => {
        window.__matFilter = btn.dataset.mfilter;
        renderBody();
      };
    });
    const matSearchInp = document.getElementById('mat-search-inp');
    if (matSearchInp) {
      bindImeSearch(matSearchInp, (val) => {
        window.__matSearchKw = val;
        renderBody();
      }, 160);
    }
    app.querySelectorAll('.imgs img').forEach((im) => { im.onclick = () => openLb(im.src); });
    app.querySelectorAll('[data-mcopy]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.mcopy || '');
          toast('📋 已复制坐标 JSON');
        } catch {
          toast('坐标：' + (btn.dataset.mcopy || ''));
        }
      };
    });
    app.querySelectorAll('[data-mat-plan]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.matPlan);
        const sel = app.querySelector('[data-mat-plan-mod="' + id + '"]');
        const moduleId = sel ? sel.value : '';
        if (!moduleId) { toast('请先选择目标建筑模块'); return; }
        btn.disabled = true;
        try {
          const r = await callAction('material_plan_to_studio', { id, moduleId });
          toast('✅ 已入库 ' + (r.addedPhotos || 0) + ' 张实拍图到「' + (r.moduleName || moduleId) + '」');
          loadAll();
        } catch (err) {
          toast(err.message || '入库失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-mreward]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.mid);
        const kind = btn.dataset.mreward;
        const curSt = btn.dataset.mcur || 'pending';
        const noteEl = app.querySelector('[data-mat-note="' + id + '"]');
        const nextSt = curSt === 'pending' ? 'approved' : curSt;
        btn.disabled = true;
        try {
          const r = await callAction('material_review', {
            id,
            status: nextSt,
            reviewNote: noteEl ? noteEl.value.trim() : '',
            grantBounce: kind === 'bounce',
            grantPoint: kind === 'point',
          });
          if (kind === 'bounce') {
            toast(r.grantedBounce ? '🦘 已采纳并发放 +30s 弹跳动作！' : '该素材弹跳奖励此前已发放');
          } else {
            toast(r.grantedPoint ? '⭐ 已采纳并发放 +1 执法积分！' : '该素材积分奖励此前已发放');
          }
          loadAll();
        } catch (e) {
          toast(e.message || '发奖失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-mact]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.mid);
        const status = btn.dataset.mact;
        const noteEl = app.querySelector('[data-mat-note="' + id + '"]');
        btn.disabled = true;
        try {
          await callAction('material_review', {
            id,
            status,
            reviewNote: noteEl ? noteEl.value.trim() : '',
            grantBounce: false,
            grantPoint: false,
          });
          const lbl = status === 'approved' ? '✅ 已标为处理完成' : (status === 'todo' ? '📋 已加入待办清单' : (status === 'rejected' ? '❌ 已驳回素材' : '🔄 已恢复待审'));
          toast(lbl + ' #' + id);
          loadAll();
        } catch (e) {
          toast(e.message || '操作失败');
          btn.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-mdel]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.mdel);
        if (!confirm('确认彻底删除素材 #' + id + ' 及关联照片吗？')) return;
        try {
          await callAction('material_delete', { id });
          toast('已删除素材 #' + id);
          loadAll();
        } catch (e) { toast(e.message || '删除失败'); }
      };
    });
    return;
  }

  const renderUsersSubBar = (sub) => {
    const c = DATA.counts || {};
    const pendReqs = Number(c.pendingNameReqs || 0);
    const unvCnt = Number(c.unverifiedUsers || 0);
    const autoCnt = Array.isArray(DATA.recentAutoUsers) ? DATA.recentAutoUsers.length : 0;
    const hitBadge = window.__rescanResult ? (' (' + window.__rescanResult.hitCount + '命中)') : '';
    return '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn' + (sub === 'all' ? ' active' : '') + '" data-usub="all">🔍 全部账号 & 授权 (' + fmtNum(c.totalUsers || 0) + ')</button>' +
      '<button type="button" class="subtab-btn' + (sub === 'risk' ? ' active' : '') + '" data-usub="risk">🚨 待复查 / 改名队列' + (pendReqs > 0 ? ' (' + pendReqs + '改名)' : (unvCnt > 0 ? ' (' + unvCnt + '待查)' : '')) + '</button>' +
      '<button type="button" class="subtab-btn' + (sub === 'rescan' ? ' active' : '') + '" data-usub="rescan">🔄 新标准全库重筛' + hitBadge + '</button>' +
      '<button type="button" class="subtab-btn' + (sub === 'auto' ? ' active' : '') + '" data-usub="auto">📜 自动放行抽查 (' + autoCnt + ')</button>' +
    '</div>';
  };
  const bindUsersSubBar = () => {
    app.querySelectorAll('[data-usub]').forEach((b) => {
      b.onclick = () => {
        CUR_TAB = 'users';
        window.__userSubTab = b.dataset.usub;
        if (window.__userSubTab === 'risk' && !NA_DATA) {
          renderBody();
          loadNameAudit(null, false);
        } else {
          renderBody();
        }
      };
    });
  };

  if (CUR_TAB === 'names' || (CUR_TAB === 'users' && window.__userSubTab === 'risk')) {
    const pendingReqs = DATA.pendingNameReqs || [];
    const recentReqs = DATA.recentNameReqs || [];
    const na = NA_DATA || {
      users: [],
      total: 0,
      page: NA_PAGE,
      pageSize: NA_PAGE_SIZE,
      totalPages: 1,
      filter: NA_FILTER,
      aiStatus: { configured: false, webEnabled: true },
      stats: {
        totalUsers: Number((DATA.counts && DATA.counts.totalUsers) || 0),
        verifiedUsers: Number((DATA.counts && DATA.counts.verifiedUsers) || 0),
        unverifiedUsers: Number((DATA.counts && DATA.counts.unverifiedUsers) || 0),
        riskCount: 0,
        aiRiskCount: 0,
        aiCheckedCount: 0,
      },
    };
    const st = na.stats || { totalUsers: 0, verifiedUsers: 0, unverifiedUsers: 0, riskCount: 0, aiRiskCount: 0, aiCheckedCount: 0 };
    const aiCfgStatus = na.aiStatus || { configured: false, webEnabled: true };
    const pct = st.totalUsers > 0 ? Math.round((st.verifiedUsers * 1000) / st.totalUsers) / 10 : 100;
    const vLabel = (v) => v === 'student' ? '在校生' : (v === 'alumni' ? '校友' : '未认证');
    const isAiRisky = (a) => !!(a && (a.riskLevel === 'high' || a.riskLevel === 'medium'));

    const renderAiPills = (ai) => {
      if (!ai) return '';
      const lv = ai.riskLevel || 'safe';
      const mainPill = lv === 'high'
        ? '<span class="pill red">🔴 AI高风险</span>'
        : (lv === 'medium'
          ? '<span class="pill orange">🟠 AI中风险</span>'
          : (lv === 'low'
            ? '<span class="pill gold">🟡 AI梗提示</span>'
            : '<span class="pill green">🟢 AI合规</span>'));
      const cats = (Array.isArray(ai.categories) ? ai.categories : [])
        .filter((c) => c && c !== '正常合规')
        .slice(0, 3)
        .map((c) => '<span class="pill ' + (lv === 'high' ? 'red' : (lv === 'medium' ? 'orange' : 'gold')) + '">' + esc(c) + '</span>')
        .join('');
      return mainPill + cats;
    };

    const renderAiBox = (ai) => {
      if (!ai) return '';
      const lv = ai.riskLevel || 'safe';
      const srcs = Array.isArray(ai.webSources) ? ai.webSources : [];
      const metaTag = '<span style="color:#80acc4;font-size:11px">' + (ai.webUsed ? '🌐 已联网查证' : '🧠 AI知识研判') + ' · ' + fmtTs(ai.checkedAt) + '</span>';
      if (lv === 'safe' && !ai.isMeme && !ai.memeMeaning) {
        return '<div class="na-ai-box safe">🤖 AI 研判：' + esc(ai.reason || '未发现网络烂梗、地域攻击或敏感风险') + ' · ' + metaTag + '</div>';
      }
      const srcHtml = srcs.length
        ? '<details class="na-ai-src"><summary>🌐 查看联网参考摘要（' + srcs.length + ' 条）</summary>' +
            srcs.map((s) =>
              '<div class="na-ai-src-item">' +
                (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' : '<b>' + esc(s.title) + '</b>') +
                '<div style="color:#b4d6e8;margin-top:2px">' + esc(s.snippet) + '</div>' +
              '</div>'
            ).join('') +
          '</details>'
        : '';
      return '<div class="na-ai-box ' + esc(lv) + '">' +
        (ai.memeMeaning ? '<div style="margin-bottom:3px"><b style="color:#ffe291">🧩 网络梗/含义：</b>' + esc(ai.memeMeaning) + '</div>' : '') +
        '<div><b>⚖️ 风险研判：</b>' + esc(ai.reason || '') + ' ' + metaTag + '</div>' +
        srcHtml +
      '</div>';
    };

    // 模块 1：玩家改名申请审核队列
    const uncheckedPendingNames = pendingReqs.filter((r) => !r.aiAudit).map((r) => r.newName);
    const reqListHtml = pendingReqs.length
      ? pendingReqs.map((r) => {
          const hl = String(r.id) === String(FOCUS_ID) ? ' hl' : '';
          const aiBorder = r.aiAudit && r.aiAudit.riskLevel === 'high'
            ? ';border-color:#e05274;background:rgba(110,24,46,.18)'
            : (r.aiAudit && r.aiAudit.riskLevel === 'medium' ? ';border-color:#e09a2c;background:rgba(118,74,14,.18)' : '');
          return '<div class="card' + hl + '" style="margin-bottom:8px;padding:11px 12px' + aiBorder + '" data-nreq="' + r.id + '">' +
            '<div class="chead" style="flex-wrap:wrap;margin-bottom:6px">' +
              '<span class="na-req-arrow"><span class="na-req-old">' + esc(r.currentName || r.oldName) + '</span><span>→</span><span class="na-req-new">' + esc(r.newName) + '</span></span>' +
              '<span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">' +
                (r.newNameRisk ? '<span class="pill red">⚠️ ' + esc(r.newNameRisk) + '</span>' : '<span class="pill green">词库预检通过</span>') +
                renderAiPills(r.aiAudit) +
                (r.online ? '<span class="pill green">● 在线</span>' : '') +
                '<span style="font-weight:400;color:#8cb8ce">' + fmtTs(r.created) + '</span>' +
              '</span>' +
            '</div>' +
            '<div class="na-sub" style="margin-bottom:6px">GID ' + esc(r.gid || '-') + (r.account ? ' · 登录号 ' + esc(r.account) : '') + ' · 认证：' + vLabel(r.vstatus) + '</div>' +
            renderAiBox(r.aiAudit) +
            '<div class="grid" style="margin-top:7px;margin-bottom:0">' +
              '<div class="fld" style="margin-bottom:0"><input data-nreq-note="' + r.id + '" maxlength="200" placeholder="审核备注 / 驳回原因（选填，驳回后会展示给玩家）"></div>' +
              '<div class="acts" style="align-items:center;margin-top:0;justify-content:flex-start">' +
                '<button type="button" class="btn gold sm" data-ai-name="' + esc(r.newName) + '" data-ai-force="' + (r.aiAudit ? '1' : '0') + '">' + (r.aiAudit ? '🔄 AI重查' : '🤖 AI联网查梗') + '</button>' +
                '<button type="button" class="btn ok sm" data-nreq-ok="' + r.id + '">✅ 通过改名（自动标合法）</button>' +
                '<button type="button" class="btn danger sm" data-nreq-no="' + r.id + '">❌ 驳回</button>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('')
      : '<div style="font-size:12.5px;color:#8cb3c8;padding:8px 2px">当前没有待审核的玩家改名申请 🎉</div>';

    const recentHtml = NA_SHOW_HISTORY
      ? (recentReqs.length
          ? '<div style="margin-top:8px;display:flex;flex-direction:column;gap:5px">' + recentReqs.map((r) =>
              '<div style="font-size:12px;padding:6px 9px;border-radius:7px;background:#091724;border:1px solid rgba(140,206,238,.15);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
                '<span>' + (r.status === 'approved' ? '<span class="pill green">已通过</span>' : '<span class="pill red">已驳回</span>') + ' ' +
                  esc(r.oldName) + ' → <b>' + esc(r.newName) + '</b> (GID ' + esc(r.gid || '-') + ')' +
                  (r.reviewNote ? ' · 备注：' + esc(r.reviewNote) : '') + '</span>' +
                '<span style="color:#86afc5">' + esc(r.reviewerName || '管理员') + ' · ' + fmtTs(r.reviewedAt) + '</span>' +
              '</div>'
            ).join('') + '</div>'
          : '<div style="font-size:12px;color:#84acc2;margin-top:6px">暂无历史改名审核记录</div>')
      : '';

    const reqSection = '<div class="card">' +
      '<div class="chead" style="flex-wrap:wrap">' +
        '<span>🔄 玩家改名申请待审核（' + pendingReqs.length + ' 条 · 提交时自动触发 AI 联网查梗）</span>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
          (uncheckedPendingNames.length ? '<button type="button" class="btn gold sm" id="btn-ai-check-reqs">🤖 AI查全部待审改名 (' + uncheckedPendingNames.length + ')</button>' : '') +
          '<button type="button" class="btn sm" id="btn-toggle-nreq-hist">' + (NA_SHOW_HISTORY ? '收起审核历史' : '查看近期审核记录 (' + recentReqs.length + ')') + '</button>' +
        '</div>' +
      '</div>' +
      reqListHtml + recentHtml +
    '</div>';

    // 模块 2：全库已注册 ID 合法性逐一核验（词库 + AI 联网查梗双引擎）
    const auditUsers = na.users || [];
    const safePageIds = auditUsers.filter((u) => !u.nameVerified && !u.nameRisk && !isAiRisky(u.aiAudit)).map((u) => u.id);
    const uncheckedPageNames = auditUsers.filter((u) => !u.aiAudit).map((u) => u.name).slice(0, 15);
    const auditHead = '<div class="card">' +
      '<div class="chead" style="flex-wrap:wrap">' +
        '<span>🔍 已注册 ID（昵称）合法性核验 · AI 联网查梗与地域黑排查</span>' +
        '<span class="pill ' + (st.unverifiedUsers === 0 ? 'green' : 'gold') + '">已验证合法 ' + fmtNum(st.verifiedUsers) + ' / ' + fmtNum(st.totalUsers) + '（' + pct + '% · 待查 ' + fmtNum(st.unverifiedUsers) + '）</span>' +
      '</div>' +
      '<div class="na-prog-bar"><div class="na-prog-fill" style="width:' + Math.min(100, pct) + '%"></div></div>' +
      '<div style="font-size:11.5px;color:#93bdd4;margin-bottom:8px">AI 联网引擎：' +
        (aiCfgStatus.configured
          ? '<b style="color:#8af0c4">已就绪</b>（' + esc(aiCfgStatus.model || 'AI') + (aiCfgStatus.webEnabled ? ' + 实时联网搜索' : ' · 仅模型知识') + ' · 本队列已 AI 核查 ' + fmtNum(st.aiCheckedCount || 0) + ' 个，自动排查网络烂梗/地域攻击/键政谐音/色情低俗并置顶标红）'
          : '<b style="color:#ffb0c4">未配置 API Key</b>（配置 XIAOXIAO_API_KEY 或 NAME_AUDIT_API_KEY 后自动启用）') +
      '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
        '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap">' +
          '<button type="button" class="btn sm' + (NA_FILTER === 'unverified' ? ' primary' : '') + '" data-nafilter="unverified">⏳ 待检查 (' + fmtNum(st.unverifiedUsers) + ')</button>' +
          '<button type="button" class="btn sm' + (NA_FILTER === 'risk' ? ' primary' : (st.riskCount > 0 ? ' danger' : '')) + '" data-nafilter="risk">⚠️ 疑似违规 (' + fmtNum(st.riskCount) + ')</button>' +
          '<button type="button" class="btn sm' + (NA_FILTER === 'ai_risk' ? ' primary' : ((st.aiRiskCount || 0) > 0 ? ' warn' : '')) + '" data-nafilter="ai_risk">🤖 AI标红/中危 (' + fmtNum(st.aiRiskCount || 0) + ')</button>' +
          '<button type="button" class="btn sm' + (NA_FILTER === 'verified' ? ' primary' : '') + '" data-nafilter="verified">✅ 已验证合法 (' + fmtNum(st.verifiedUsers) + ')</button>' +
          '<button type="button" class="btn sm' + (NA_FILTER === 'all' ? ' primary' : '') + '" data-nafilter="all">全部 ID (' + fmtNum(st.totalUsers) + ')</button>' +
        '</div>' +
        '<select id="na-pagesize" style="width:auto;padding:5px 8px;border-radius:7px;border:1px solid rgba(140,206,238,.28);background:#07131d;color:#dff4ff;font:700 12px/1.2 inherit">' +
          [50, 60, 100, 200].map((sz) => '<option value="' + sz + '"' + (NA_PAGE_SIZE === sz ? ' selected' : '') + '>每页 ' + sz + ' 条</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="fld" style="margin-bottom:0"><input id="na-search-inp" value="' + esc(NA_Q) + '" placeholder="全库搜索昵称、登录账号、8 位 GID 或邮箱（翻页遍历全部已注册账号）…"></div>' +
      (NA_FILTER !== 'verified'
        ? '<div class="na-bulk">' +
            '<label><input type="checkbox" id="na-chk-all" style="width:15px;height:15px;accent-color:#18ac74"> 全选本页安全 ID（自动跳过词库与 AI 标红项）</label>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
              '<button type="button" class="btn gold sm" id="btn-na-ai-page"' + (uncheckedPageNames.length ? '' : ' disabled') + '>🤖 AI联网查本页未查 (' + uncheckedPageNames.length + ')</button>' +
              '<button type="button" class="btn gold sm" id="btn-na-ai-sel">🤖 AI查选中</button>' +
              '<button type="button" class="btn ok sm" id="btn-na-batch-sel">✅ 标记选中为合法 ID</button>' +
              '<button type="button" class="btn blue sm" id="btn-na-batch-page"' + (safePageIds.length ? '' : ' disabled') + '>✅ 本页安全 ID 全标合法 (' + safePageIds.length + ')</button>' +
            '</div>' +
          '</div>'
        : '') +
    '</div>';

    let listBody = '';
    if (NA_LOADING && !NA_DATA) {
      listBody = '<div class="empty">正在读取全库 ID 核验队列…</div>';
    } else if (!auditUsers.length) {
      listBody = '<div class="empty">' + (NA_FILTER === 'unverified' ? '🎉 全部已注册 ID 均已完成合法性核验！' : (NA_FILTER === 'ai_risk' ? '当前队列还没有 AI 标红的高/中风险 ID（可点上方「🤖 AI联网查本页未查」扫描）' : '当前筛选条件下没有账号记录')) + '</div>';
    } else {
      listBody = '<div class="na-list">' + auditUsers.map((u) => {
        const ai = u.aiAudit || null;
        const aiHigh = ai && ai.riskLevel === 'high';
        const aiMed = ai && ai.riskLevel === 'medium';
        const cls = (u.nameRisk || aiHigh) ? ' risk' : (aiMed ? ' warn' : (u.nameVerified ? ' verified' : ''));
        const canBatch = !u.nameVerified && !u.nameRisk && !aiHigh && !aiMed;
        return '<div class="na-row' + cls + '" data-na-uid="' + u.id + '" data-na-name="' + esc(u.name) + '">' +
          '<div class="na-left">' +
            (NA_FILTER !== 'verified' ? '<input type="checkbox" class="na-chk" data-nachk="' + u.id + '" data-nachk-name="' + esc(u.name) + '"' + (canBatch ? '' : ' disabled') + '>' : '') +
            '<div class="na-info">' +
              '<div class="na-name-line">' +
                '<span class="na-name">' + esc(u.name) + '</span>' +
                (u.nameRisk ? '<span class="pill red">⚠️ ' + esc(u.nameRisk) + '</span>' : '') +
                renderAiPills(ai) +
                (u.nameVerified ? '<span class="pill green">✅ 已验证合法</span>' : '<span class="pill gold">⏳ 待检查</span>') +
                (u.pendingNewName ? '<span class="pill">申请改为: ' + esc(u.pendingNewName) + '</span>' : '') +
                (u.online ? '<span class="pill green">● 在线</span>' : '') +
                (u.banned ? '<span class="pill red">已封禁</span>' : '') +
              '</div>' +
              '<div class="na-sub">GID ' + esc(u.gid || '-') +
                (u.account && u.account !== u.name ? ' · 登录号 ' + esc(u.account) : '') +
                ' · ' + vLabel(u.vstatus) + ' · 注册 ' + fmtTs(u.created) +
                (u.nameVerified && u.nameVerifiedBy ? ' · 核验：' + esc(u.nameVerifiedBy) + ' ' + fmtTs(u.nameVerifiedAt) : '') +
              '</div>' +
              renderAiBox(ai) +
            '</div>' +
          '</div>' +
          '<div class="na-acts">' +
            '<button type="button" class="btn gold sm" data-ai-name="' + esc(u.name) + '" data-ai-force="' + (ai ? '1' : '0') + '">' + (ai ? '🔄 重查' : '🤖 AI查梗') + '</button>' +
            (u.nameVerified
              ? '<button type="button" class="btn sm" data-nav="0" data-nauid="' + u.id + '">↩️ 撤销合法</button>'
              : '<button type="button" class="btn ok sm" data-nav="1" data-nauid="' + u.id + '">✅ 合法</button>') +
            '<button type="button" class="btn blue sm" data-na-edit="' + u.id + '">🏷️ 改定</button>' +
            '<button type="button" class="btn warn sm" data-na-reset="' + u.id + '">🧹 重置</button>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
    }

    const pagerHtml = '<div class="na-pager">' +
      '<span>第 <b>' + na.page + '</b> / ' + na.totalPages + ' 页 · 本筛选共 <b>' + fmtNum(na.total) + '</b> 个账号</span>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button type="button" class="btn sm" data-napage="1"' + (na.page <= 1 ? ' disabled' : '') + '>« 首页</button>' +
        '<button type="button" class="btn sm" data-napage="' + Math.max(1, na.page - 1) + '"' + (na.page <= 1 ? ' disabled' : '') + '>‹ 上一页</button>' +
        '<button type="button" class="btn sm" data-napage="' + Math.min(na.totalPages, na.page + 1) + '"' + (na.page >= na.totalPages ? ' disabled' : '') + '>下一页 ›</button>' +
        '<button type="button" class="btn sm" data-napage="' + na.totalPages + '"' + (na.page >= na.totalPages ? ' disabled' : '') + '>末页 »</button>' +
      '</div>' +
    '</div>';

    app.innerHTML = renderUsersSubBar('risk') + reqSection + auditHead + listBody + pagerHtml;
    bindUsersSubBar();

    const togHist = document.getElementById('btn-toggle-nreq-hist');
    if (togHist) togHist.onclick = () => { NA_SHOW_HISTORY = !NA_SHOW_HISTORY; renderBody(); };

    const runBatchAi = async (namesList, triggerBtn, reloadFull) => {
      if (!namesList || !namesList.length) { toast('没有需要 AI 核查的昵称'); return; }
      const origTxt = triggerBtn ? triggerBtn.textContent : '';
      if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '⏳ AI联网检索中…'; }
      try {
        const r = await callAction('name_ai_audit_batch', { names: namesList, force: false, useWeb: true });
        const riskyCnt = (r.results || []).filter((x) => x.audit && (x.audit.riskLevel === 'high' || x.audit.riskLevel === 'medium')).length;
        toast('🤖 AI 联网查完 ' + (r.checkedCount + r.cachedCount) + ' 个 ID' + (riskyCnt ? '（发现 ' + riskyCnt + ' 个高/中风险已置顶标红！）' : '（暂未发现高/中风险）') + (r.failedCount ? ' · 失败 ' + r.failedCount : ''));
        if (reloadFull) await loadAll();
        else await loadNameAudit(null, true);
      } catch (err) {
        toast(err.message || 'AI 批量查梗失败');
        if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = origTxt; }
      }
    };

    const btnAiReqs = document.getElementById('btn-ai-check-reqs');
    if (btnAiReqs) btnAiReqs.onclick = () => runBatchAi(uncheckedPendingNames, btnAiReqs, true);

    const btnAiPage = document.getElementById('btn-na-ai-page');
    if (btnAiPage) btnAiPage.onclick = () => runBatchAi(uncheckedPageNames, btnAiPage, false);

    const btnAiSel = document.getElementById('btn-na-ai-sel');
    if (btnAiSel) {
      btnAiSel.onclick = () => {
        const names = Array.from(app.querySelectorAll('.na-chk:checked')).map((c) => c.dataset.nachkName).filter(Boolean).slice(0, 15);
        if (!names.length) { toast('请先勾选要让 AI 联网查梗的账号'); return; }
        runBatchAi(names, btnAiSel, false);
      };
    }

    app.querySelectorAll('[data-ai-name]').forEach((btn) => {
      btn.onclick = async () => {
        const nm = btn.dataset.aiName;
        const force = btn.dataset.aiForce === '1';
        const origTxt = btn.textContent;
        btn.disabled = true;
        btn.textContent = '⏳ 联网查梗中…';
        try {
          const r = await callAction('name_ai_audit', { name: nm, force, useWeb: true });
          const lv = r.audit ? r.audit.riskLevel : 'safe';
          const lvTxt = lv === 'high' ? '🔴 高风险' : (lv === 'medium' ? '🟠 中风险' : (lv === 'low' ? '🟡 有梗提示' : '🟢 合规'));
          toast('🤖 「' + nm + '」研判完成：' + lvTxt);
          await loadAll();
        } catch (err) {
          toast(err.message || 'AI 查梗失败');
          btn.disabled = false;
          btn.textContent = origTxt;
        }
      };
    });

    app.querySelectorAll('[data-nreq-ok]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.nreqOk);
        const noteEl = app.querySelector('[data-nreq-note="' + id + '"]');
        btn.disabled = true;
        try {
          const r = await callAction('name_req_approve', { id, note: noteEl ? noteEl.value.trim() : '' });
          toast('✅ 已通过改名：' + r.oldName + ' → ' + r.newName + '（已标为合法ID）');
          await loadAll();
        } catch (err) { toast(err.message); btn.disabled = false; }
      };
    });
    app.querySelectorAll('[data-nreq-no]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.nreqNo);
        const noteEl = app.querySelector('[data-nreq-note="' + id + '"]');
        const note = noteEl ? noteEl.value.trim() : '';
        if (!confirm('确认驳回这条改名申请吗？' + (note ? '（原因：' + note + '）' : ''))) return;
        btn.disabled = true;
        try {
          const r = await callAction('name_req_reject', { id, note });
          toast('已驳回改名申请「' + r.newName + '」');
          await loadAll();
        } catch (err) { toast(err.message); btn.disabled = false; }
      };
    });

    app.querySelectorAll('[data-nafilter]').forEach((btn) => {
      btn.onclick = () => { loadNameAudit({ filter: btn.dataset.nafilter, page: 1 }, false); };
    });
    const psEl = document.getElementById('na-pagesize');
    if (psEl) psEl.onchange = () => { loadNameAudit({ pageSize: Number(psEl.value) || 60, page: 1 }, false); };

    const naSearch = document.getElementById('na-search-inp');
    if (naSearch) {
      bindImeSearch(naSearch, (val) => {
        NA_Q = val;
        loadNameAudit({ q: val, page: 1 }, true);
      }, 260);
    }

    const chkAll = document.getElementById('na-chk-all');
    if (chkAll) {
      chkAll.onchange = () => {
        app.querySelectorAll('.na-chk:not(:disabled)').forEach((c) => { c.checked = chkAll.checked; });
      };
    }
    const btnBatchSel = document.getElementById('btn-na-batch-sel');
    if (btnBatchSel) {
      btnBatchSel.onclick = async () => {
        const ids = Array.from(app.querySelectorAll('.na-chk:checked')).map((c) => Number(c.dataset.nachk));
        if (!ids.length) { toast('请先勾选要标记为合法 ID 的账号'); return; }
        btnBatchSel.disabled = true;
        try {
          const r = await callAction('user_verify_batch', { userIds: ids });
          toast('✅ 已批量验证 ' + r.verifiedCount + ' 个合法 ID' + (r.skippedRisk && r.skippedRisk.length ? '（已自动跳过 ' + r.skippedRisk.length + ' 个疑似违规/AI标红项）' : ''));
          await loadNameAudit(null, true);
        } catch (err) { toast(err.message); btnBatchSel.disabled = false; }
      };
    }
    const btnBatchPage = document.getElementById('btn-na-batch-page');
    if (btnBatchPage) {
      btnBatchPage.onclick = async () => {
        if (!safePageIds.length) return;
        if (!confirm('确认将本页全部 ' + safePageIds.length + ' 个未命中敏感词与 AI 标红的 ID 一次性标记为「已验证合法ID」吗？（词库命中及 AI 高/中风险项已自动排除）')) return;
        btnBatchPage.disabled = true;
        try {
          const r = await callAction('user_verify_batch', { userIds: safePageIds });
          toast('✅ 本页已标记 ' + r.verifiedCount + ' 个合法 ID');
          await loadNameAudit(null, true);
        } catch (err) { toast(err.message); btnBatchPage.disabled = false; }
      };
    }

    app.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = async () => {
        const userId = Number(btn.dataset.nauid);
        const verified = btn.dataset.nav === '1';
        btn.disabled = true;
        try {
          const r = await callAction('user_verify_name', { userId, verified });
          toast(verified ? '✅ 已验证合法 ID：' + r.name : '↩️ 已撤销合法标记：' + r.name);
          await loadNameAudit(null, true);
        } catch (err) { toast(err.message); btn.disabled = false; }
      };
    });
    app.querySelectorAll('[data-na-edit]').forEach((btn) => {
      btn.onclick = async () => {
        const userId = Number(btn.dataset.naEdit);
        const row = btn.closest('[data-na-uid]');
        const curName = row ? row.dataset.naName : '';
        const custom = prompt('为玩家「' + curName + '」设置新 ID（2～12 字；设置后自动标为合法 ID，留空则取消）：', '');
        if (custom === null || !custom.trim()) return;
        try {
          const r = await callAction('user_reset_name', { userId, name: custom.trim() });
          toast('✅ 已改定并验证合法：' + r.oldName + ' → ' + r.name);
          await loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-na-reset]').forEach((btn) => {
      btn.onclick = async () => {
        const userId = Number(btn.dataset.naReset);
        const row = btn.closest('[data-na-uid]');
        const curName = row ? row.dataset.naName : '';
        if (!confirm('确认将违规 ID「' + curName + '」一键重置为和谐默认名（北航同学_xxxx）并标为合法 ID 吗？')) return;
        try {
          const r = await callAction('user_reset_name', { userId, name: '' });
          toast('✅ 已重置并验证合法：' + r.oldName + ' → ' + r.name);
          await loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-napage]').forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        loadNameAudit({ page: Number(btn.dataset.napage) || 1 }, false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
    return;
  }

  if (CUR_TAB === 'verifs') {
    if (!VF_DATA && VF_LOADING) {
      app.innerHTML = '<div class="empty">正在加载实名认证档案…</div>';
      return;
    }
    if (!VF_DATA) {
      loadVerifArchive(null, false);
      app.innerHTML = '<div class="empty">正在加载实名认证档案…</div>';
      return;
    }
    const st = VF_DATA.stats || { pending: 0, approved: 0, rejected: 0, superseded: 0, total: 0 };
    const list = VF_DATA.records || [];
    const total = Number(VF_DATA.total || 0);
    const curPage = Number(VF_DATA.page || 1);
    const totalPages = Math.max(1, Number(VF_DATA.totalPages || 1));
    const vStPill = (s) => {
      if (s === 'pending') return '<span class="pill gold">⏳ 待审核</span>';
      if (s === 'student') return '<span class="pill green">🎓 在校生 · 已归档</span>';
      if (s === 'alumni') return '<span class="pill green">🏅 校友 · 已归档</span>';
      if (s === 'rejected') return '<span class="pill red">❌ 已驳回 · 原图留存</span>';
      return '<span class="pill">🔁 已重新提交 · 历史留存</span>';
    };
    const uVLabel = (v) => v === 'student' ? '在校生' : (v === 'alumni' ? '校友' : (v === 'pending' ? '审核中' : '未认证'));
    const topCard = '<div class="card">' +
      '<div class="chead" style="flex-wrap:wrap"><span>🎓 北航实名身份认证与档案留存（原图永久留存备查 · 绝不自动删除）</span>' +
        '<span class="pill">待审 ' + st.pending + ' · 已通过 ' + st.approved + ' · 驳回/历史 ' + (st.rejected + st.superseded) + ' · 总留存 ' + st.total + '</span></div>' +
      '<div style="font-size:12px;color:#9cc4da;margin-bottom:8px">所有实名认证截图均保存在受保护后台目录，审核通过、驳回或用户改用北航邮箱后均永久留存供实名溯源备查（仅管理员可见）。</div>' +
      '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap;margin-bottom:8px">' +
        '<button type="button" class="btn sm' + (VF_FILTER === 'pending' ? ' primary' : '') + '" data-vfilter="pending">⏳ 待审核 (' + st.pending + ')</button>' +
        '<button type="button" class="btn sm' + (VF_FILTER === 'approved' ? ' primary' : '') + '" data-vfilter="approved">✅ 已通过归档 (' + st.approved + ')</button>' +
        '<button type="button" class="btn sm' + (VF_FILTER === 'rejected' ? ' primary' : '') + '" data-vfilter="rejected">❌ 已驳回/历史 (' + (st.rejected + st.superseded) + ')</button>' +
        '<button type="button" class="btn sm' + (VF_FILTER === 'all' ? ' primary' : '') + '" data-vfilter="all">🗂️ 全部实名留存 (' + st.total + ')</button>' +
      '</div>' +
      '<div class="fld" style="margin-bottom:0"><input id="verif-search-inp" value="' + esc(VF_Q) + '" placeholder="搜索实名档案：输入玩家 ID（昵称）、登录账号、8 位 GID 或邮箱…"></div>' +
      '</div>';
    const pager = totalPages > 1
      ? '<div class="card" style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
          '<span style="font-size:12px;color:#9cc4da">共 ' + total + ' 条实名记录 · 第 ' + curPage + ' / ' + totalPages + ' 页</span>' +
          '<div class="acts" style="margin-top:0">' +
            '<button type="button" class="btn sm" id="vf-prev"' + (curPage <= 1 ? ' disabled' : '') + '>‹ 上一页</button>' +
            '<button type="button" class="btn sm" id="vf-next"' + (curPage >= totalPages ? ' disabled' : '') + '>下一页 ›</button>' +
          '</div></div>'
      : '';
    const cardsHtml = list.length ? list.map((v) => {
      const hl = String(v.userId) === String(FOCUS_ID) ? ' hl' : '';
      const imgUrl = withTok('/api/feishu/verif-media/' + encodeURIComponent(v.id));
      return '<div class="card' + hl + '">' +
        '<div class="chead" style="flex-wrap:wrap"><span>#' + v.id + ' · ' + esc(v.name) + ' <span style="font-weight:400;color:#8cb8ce">GID ' + esc(v.gid) + (v.account && v.account !== v.name ? ' · 登录号 ' + esc(v.account) : '') + '</span></span>' +
          '<span style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
            vStPill(v.status) +
            (v.banned ? '<span class="pill red">已封禁</span>' : '') +
          '</span></div>' +
        '<div style="font-size:12px;color:#9cc4da;margin-bottom:8px">提交：' + fmtTs(v.created) +
          (v.reviewedAt ? (' ｜ 审核：' + fmtTs(v.reviewedAt) + (v.reviewedBy ? '（' + esc(v.reviewedBy) + '）' : '')) : '') +
          ' ｜ 当前认证态：' + uVLabel(v.vstatus) +
          (v.email ? (' ｜ 邮箱：' + esc(v.email)) : '') + '</div>' +
        '<div class="imgs"><img loading="lazy" src="' + imgUrl + '" alt="实名认证截图 #' + v.id + '"></div>' +
        '<div class="acts">' +
          (v.status === 'pending'
            ? '<button type="button" class="btn danger" data-vact="reject" data-vname="' + esc(v.name) + '">❌ 驳回（保留原图）</button>' +
              '<button type="button" class="btn blue" data-vact="alumni" data-vname="' + esc(v.name) + '">🏅 通过为校友</button>' +
              '<button type="button" class="btn ok" data-vact="student" data-vname="' + esc(v.name) + '">🎓 通过为在校生</button>'
            : '<span class="pill">🔒 实名认证凭据已永久归档留存</span>') +
        '</div></div>';
    }).join('') : ('<div class="empty">' + (VF_FILTER === 'pending' ? '当前没有待审核的北航身份认证 🎉（可切至上方「已通过归档 / 全部实名留存」查阅历史实名材料）' : '没有匹配的实名认证留存记录') + '</div>');
    app.innerHTML = topCard + pager + cardsHtml + pager;
    app.querySelectorAll('[data-vfilter]').forEach((b) => {
      b.onclick = () => loadVerifArchive({ filter: b.dataset.vfilter, page: 1 }, false);
    });
    const vfPrev = document.getElementById('vf-prev');
    if (vfPrev) vfPrev.onclick = () => loadVerifArchive({ page: Math.max(1, curPage - 1) }, false);
    const vfNext = document.getElementById('vf-next');
    if (vfNext) vfNext.onclick = () => loadVerifArchive({ page: Math.min(totalPages, curPage + 1) }, false);
    const vfInp = document.getElementById('verif-search-inp');
    if (vfInp) {
      bindImeSearch(vfInp, (val) => {
        VF_Q = val;
        loadVerifArchive({ q: val, page: 1 }, true);
      }, 260);
    }
    app.querySelectorAll('.imgs img').forEach((im) => { im.onclick = () => openLb(im.src); });
    app.querySelectorAll('[data-vact]').forEach((b) => {
      b.onclick = async () => {
        try {
          await callAction('verify_decide', { name: b.dataset.vname, result: b.dataset.vact });
          toast('已完成身份审核并永久归档原图：' + b.dataset.vname);
          await loadAll();
        } catch (e) { toast(e.message); }
      };
    });
    return;
  }

  if (CUR_TAB === 'users') {
    const uSub = ['all', 'risk', 'rescan', 'auto'].includes(window.__userSubTab) ? window.__userSubTab : 'all';
    const subBarHtml = renderUsersSubBar(uSub);
    const vLabel = (v) => v === 'student' ? '在校生' : (v === 'alumni' ? '校友' : '未认证');

    if (uSub === 'rescan') {
      const rScope = window.__rescanScope || 'all';
      const rUseWords = window.__rescanUseWords !== false;
      const rPat = window.__rescanPattern || '';
      const rBusy = !!window.__rescanLoading;
      const rr = window.__rescanResult || null;
      const adMode = window.__adhocAiMode || 'recent';
      const adLimit = Number(window.__adhocAiLimit || 12);
      const adCrit = window.__adhocAiCriteria || '';
      const adBusy = !!window.__adhocAiLoading;
      const adr = window.__adhocAiResult || null;

      let rescanOutHtml = '';
      if (rBusy) {
        rescanOutHtml = '<div class="empty" style="padding:18px">⏳ 正在扫描全库玩家 ID…</div>';
      } else if (rr) {
        const hits = Array.isArray(rr.hits) ? rr.hits : [];
        const verifiedHitIds = hits.filter((h) => h.nameVerified).map((h) => h.id);
        rescanOutHtml = '<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(140,206,238,.18)">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
            '<span style="font-size:12.5px;font-weight:700;color:' + (hits.length ? '#ffb2c0' : '#8ef0c4') + '">本次共扫描 ' + fmtNum(rr.scanned || 0) + ' 个未封账号，命中 ' + fmtNum(rr.hitCount || 0) + ' 个风险 ID' + (rr.hitCount > hits.length ? '（展示前 ' + hits.length + ' 条）' : '') + '</span>' +
            (hits.length
              ? '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
                  '<label style="font-size:12px;color:#bfe6fa;display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="rs-chk-all" style="width:14px;height:14px;accent-color:#e05274"> 全选</label>' +
                  '<button type="button" class="btn sm warn" id="btn-rs-unverify-sel">↩️ 批量撤回合法标记</button>' +
                  (verifiedHitIds.length ? '<button type="button" class="btn sm danger" id="btn-rs-unverify-all">↩️ 命中项全撤回合法 (' + verifiedHitIds.length + ')</button>' : '') +
                '</div>'
              : '') +
          '</div>' +
          (hits.length
            ? hits.map((h) =>
                '<div class="rescan-hit">' +
                  '<div style="display:flex;gap:8px;align-items:flex-start;flex:1;min-width:220px">' +
                    '<input type="checkbox" class="rs-chk" data-rsuid="' + h.id + '" style="width:15px;height:15px;margin-top:2px;accent-color:#e05274">' +
                    '<div>' +
                      '<div style="font-weight:700;font-size:13.5px;display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
                        '<span>' + esc(h.name) + '</span>' +
                        '<span style="font-weight:400;font-size:11.5px;color:#8cb8ce">GID ' + esc(h.gid || '-') + '</span>' +
                        (h.nameVerified ? '<span class="pill green">此前已标合法</span>' : '<span class="pill gold">待查</span>') +
                      '</div>' +
                      '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">' +
                        (h.reasons || []).map((rs) => '<span class="pill red">⚠️ ' + esc(rs) + '</span>').join('') +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
                    '<button type="button" class="btn sm gold" data-rs-ai="' + esc(h.name) + '">🤖 AI查梗</button>' +
                    (h.nameVerified ? '<button type="button" class="btn sm" data-rs-unv="' + h.id + '">↩️ 撤回合法</button>' : '') +
                    '<button type="button" class="btn sm warn" data-rs-reset="' + h.id + '" data-rs-name="' + esc(h.name) + '">🧹 强制重置 ID</button>' +
                  '</div>' +
                '</div>'
              ).join('')
            : '<div style="font-size:12.5px;color:#8ef0c4;padding:8px 2px">🎉 当前条件下未命中任何违规/敏感 ID！</div>') +
        '</div>';
      }

      let adhocOutHtml = '';
      if (adBusy) {
        adhocOutHtml = '<div class="empty" style="padding:18px">🤖 AI 正在按你的临时标准联网抽检昵称（约 8–15 秒）…</div>';
      } else if (adr) {
        const items = Array.isArray(adr.items) ? adr.items : [];
        adhocOutHtml = '<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(140,206,238,.18)">' +
          '<div style="font-size:12px;color:#9cd4f0;margin-bottom:6px">已完成抽检 <b>' + items.length + '</b> 人' + (adr.customCriteria ? ' · 临时标准：<b>' + esc(adr.customCriteria) + '</b>' : '') + '</div>' +
          items.map((it) => {
            const a = it.audit || null;
            const lv = a ? (a.riskLevel || 'safe') : 'safe';
            const pill = lv === 'high' ? '<span class="pill red">🔴 高风险</span>' : (lv === 'medium' ? '<span class="pill orange">🟠 中风险</span>' : (lv === 'low' ? '<span class="pill gold">🟡 梗提示</span>' : '<span class="pill green">🟢 合规</span>'));
            const bd = lv === 'high' ? 'rgba(235,82,116,.55)' : (lv === 'medium' ? 'rgba(235,160,48,.48)' : 'rgba(140,206,238,.18)');
            return '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;border:1px solid ' + bd + ';background:#091724;margin-top:6px">' +
              '<div style="flex:1;min-width:220px">' +
                '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center"><b>' + esc(it.name) + '</b> <span style="font-size:11.5px;color:#8cb8ce">GID ' + esc(it.gid || '-') + '</span> ' + pill + (it.nameVerified ? '<span class="pill green">已标合法</span>' : '<span class="pill gold">待查</span>') + '</div>' +
                (a ? '<div style="font-size:11.5px;color:#b8dbee;margin-top:4px">' + (a.memeMeaning ? '<span style="color:#ffe291">🧩 ' + esc(a.memeMeaning) + ' · </span>' : '') + esc(a.reason || '') + '</div>' : '<div style="font-size:11.5px;color:#8cb8ce;margin-top:4px">未返回研判结果</div>') +
              '</div>' +
              '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
                (it.nameVerified ? '<button type="button" class="btn sm" data-rs-unv="' + it.id + '">↩️ 撤回合法</button>' : '') +
                '<button type="button" class="btn sm warn" data-rs-reset="' + it.id + '" data-rs-name="' + esc(it.name) + '">🧹 强制重置 ID</button>' +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>';
      }

      app.innerHTML = subBarHtml +
        '<div class="rescan-box">' +
          '<div class="chead" style="margin-bottom:6px"><span>🔎 新标准 / 新敏感词 · 全库历史 ID 瞬间重筛</span><span class="pill blue">含此前已自动放行账号</span></div>' +
          '<div style="font-size:12px;color:#9cc4da;margin-bottom:10px">添加新敏感词或临时新增规则后，随时一键把全库未封账号（包括曾经已标「合法 ID」的存量账号）全部重新过筛，命中后可批量撤回合法标记或直接强制重置违规 ID。</div>' +
          '<div class="grid">' +
            '<div class="fld" style="margin-bottom:0"><label>扫描范围</label><select id="rs-scope">' +
              '<option value="all"' + (rScope === 'all' ? ' selected' : '') + '>全库未封账号（含已标合法）</option>' +
              '<option value="verified"' + (rScope === 'verified' ? ' selected' : '') + '>仅已标「合法 ID」的存量账号</option>' +
              '<option value="unverified"' + (rScope === 'unverified' ? ' selected' : '') + '>仅待检查账号</option>' +
              '<option value="recent7d"' + (rScope === 'recent7d' ? ' selected' : '') + '>近 7 天新注册账号</option>' +
            '</select></div>' +
            '<div class="fld" style="margin-bottom:0"><label>临时新增排查词或正则（选填，逗号分隔，或写 /正则/i）</label><input id="rs-pattern" value="' + esc(rPat) + '" placeholder="例如：代刷, 广告, 辅导员, 或 /官方|客服/i"></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px">' +
            '<label style="font-size:12px;color:#d6f1ff;display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" id="rs-use-words" style="width:14px;height:14px;accent-color:#26ba82"' + (rUseWords ? ' checked' : '') + '> 启用最新敏感词库（含刚热添加的词条与谐音规则）</label>' +
            '<button type="button" class="btn sm ok" id="btn-run-rescan"' + (rBusy ? ' disabled' : '') + '>' + (rBusy ? '⏳ 扫描中…' : '🔎 立即重筛全库') + '</button>' +
          '</div>' +
          rescanOutHtml +
        '</div>' +
        '<div class="rescan-box" style="border-color:rgba(240,184,74,.38)">' +
          '<div class="chead" style="margin-bottom:6px"><span>🤖 临时自定义标准 · AI 联网抽检复查</span><span class="pill gold">查新梗 / 暗语 / 假冒官方</span></div>' +
          '<div style="font-size:12px;color:#9cc4da;margin-bottom:10px">除了刚性词库，你也可以随时临时输入一条新标准，让 AI 带着这条临时规则联网抽检最新注册或已放行存量 ID。</div>' +
          '<div class="grid">' +
            '<div class="fld" style="margin-bottom:0"><label>抽检对象</label><select id="ad-mode">' +
              '<option value="recent"' + (adMode === 'recent' ? ' selected' : '') + '>最新注册的账号</option>' +
              '<option value="verified_random"' + (adMode === 'verified_random' ? ' selected' : '') + '>已标合法存量账号随机抽检</option>' +
            '</select></div>' +
            '<div class="fld" style="margin-bottom:0"><label>抽检人数</label><select id="ad-limit">' +
              [6, 10, 12, 15].map((n) => '<option value="' + n + '"' + (adLimit === n ? ' selected' : '') + '>' + n + ' 人</option>').join('') +
            '</select></div>' +
          '</div>' +
          '<div class="fld" style="margin-top:8px;margin-bottom:8px"><label>临时补充 AI 排查标准（选填，最多 240 字）</label><input id="ad-criteria" maxlength="240" value="' + esc(adCrit) + '" placeholder="例如：重点排查冒充北航官方/教务处、近期恶俗谐音梗或兼职引流暗语"></div>' +
          '<div class="acts" style="margin-top:0;justify-content:flex-end">' +
            '<button type="button" class="btn sm gold" id="btn-run-adhoc-ai"' + (adBusy ? ' disabled' : '') + '>' + (adBusy ? '⏳ AI 抽检中…' : '🤖 发起临时 AI 抽检') + '</button>' +
          '</div>' +
          adhocOutHtml +
        '</div>';
      bindUsersSubBar();
      const btnRun = document.getElementById('btn-run-rescan');
      if (btnRun) {
        btnRun.onclick = () => {
          runFullNameRescan({
            scope: document.getElementById('rs-scope')?.value || 'all',
            useWordList: !!document.getElementById('rs-use-words')?.checked,
            customPattern: document.getElementById('rs-pattern')?.value || '',
          });
        };
      }
      const chkAll = document.getElementById('rs-chk-all');
      if (chkAll) chkAll.onchange = () => { app.querySelectorAll('.rs-chk').forEach((c) => { c.checked = chkAll.checked; }); };
      const btnUnvSel = document.getElementById('btn-rs-unverify-sel');
      if (btnUnvSel) {
        btnUnvSel.onclick = async () => {
          const ids = Array.from(app.querySelectorAll('.rs-chk:checked')).map((c) => Number(c.dataset.rsuid)).filter(Boolean);
          if (!ids.length) { toast('请先勾选要撤回合法标记的账号'); return; }
          btnUnvSel.disabled = true;
          try {
            const r = await callAction('user_unverify_batch', { userIds: ids });
            toast('↩️ 已撤回 ' + (r.count || 0) + ' 个账号的「合法 ID」标记，已重新纳入待查队列');
            await loadAll();
            await runFullNameRescan();
          } catch (err) { toast(err.message); btnUnvSel.disabled = false; }
        };
      }
      const btnUnvAll = document.getElementById('btn-rs-unverify-all');
      if (btnUnvAll && rr && Array.isArray(rr.hits)) {
        btnUnvAll.onclick = async () => {
          const ids = rr.hits.filter((h) => h.nameVerified).map((h) => h.id);
          if (!ids.length) return;
          if (!confirm('确认把本次命中的全部 ' + ids.length + ' 个已标合法账号统一撤回为「待检查」吗？')) return;
          btnUnvAll.disabled = true;
          try {
            const r = await callAction('user_unverify_batch', { userIds: ids });
            toast('↩️ 已撤回 ' + (r.count || 0) + ' 个账号的合法标记');
            await loadAll();
            await runFullNameRescan();
          } catch (err) { toast(err.message); btnUnvAll.disabled = false; }
        };
      }
      app.querySelectorAll('[data-rs-unv]').forEach((b) => {
        b.onclick = async () => {
          const userId = Number(b.dataset.rsUnv);
          b.disabled = true;
          try {
            await callAction('user_verify_name', { userId, verified: false });
            toast('↩️ 已撤回合法标记，重新进入待查队列');
            await loadAll();
            if (window.__rescanResult) await runFullNameRescan();
          } catch (err) { toast(err.message); b.disabled = false; }
        };
      });
      app.querySelectorAll('[data-rs-reset]').forEach((b) => {
        b.onclick = async () => {
          const userId = Number(b.dataset.rsReset);
          const nm = b.dataset.rsName || String(userId);
          if (!confirm('确认将违规 ID「' + nm + '」强制重置为和谐默认名（北航同学_xxxx）吗？')) return;
          b.disabled = true;
          try {
            const r = await callAction('user_reset_name', { userId, name: '' });
            toast('✅ 已重置 ID：' + r.oldName + ' → ' + r.name);
            await loadAll();
            if (window.__rescanResult) await runFullNameRescan();
          } catch (err) { toast(err.message); b.disabled = false; }
        };
      });
      app.querySelectorAll('[data-rs-ai]').forEach((b) => {
        b.onclick = async () => {
          const nm = b.dataset.rsAi;
          b.disabled = true;
          b.textContent = '⏳ 查梗中…';
          try {
            const r = await callAction('name_ai_audit', { name: nm, force: true, useWeb: true });
            const lv = r.audit ? r.audit.riskLevel : 'safe';
            toast('🤖 「' + nm + '」研判：' + lv + (r.audit && r.audit.reason ? ' · ' + r.audit.reason : ''));
          } catch (err) { toast(err.message || 'AI 查梗失败'); }
          b.disabled = false;
          b.textContent = '🤖 AI查梗';
        };
      });
      const btnAd = document.getElementById('btn-run-adhoc-ai');
      if (btnAd) {
        btnAd.onclick = async () => {
          window.__adhocAiMode = document.getElementById('ad-mode')?.value || 'recent';
          window.__adhocAiLimit = Number(document.getElementById('ad-limit')?.value || 12);
          window.__adhocAiCriteria = document.getElementById('ad-criteria')?.value || '';
          window.__adhocAiLoading = true;
          renderBody();
          try {
            const r = await callAction('name_ai_adhoc_sample', {
              mode: window.__adhocAiMode,
              limit: window.__adhocAiLimit,
              customCriteria: window.__adhocAiCriteria,
            });
            window.__adhocAiResult = r;
            toast('🤖 AI 临时抽检完成：共查 ' + (r.total || 0) + ' 个 ID');
          } catch (err) {
            toast(err.message || 'AI 抽检失败');
          } finally {
            window.__adhocAiLoading = false;
            renderBody();
          }
        };
      }
      return;
    }

    if (uSub === 'auto') {
      const autoKw = String(window.__autoSearchKw || '').trim().toLowerCase();
      const rawAuto = Array.isArray(DATA.recentAutoUsers) ? DATA.recentAutoUsers : [];
      const autoList = autoKw
        ? rawAuto.filter((u) => String(u.name || '').toLowerCase().includes(autoKw) || String(u.gid || '').toLowerCase().includes(autoKw))
        : rawAuto;
      app.innerHTML = subBarHtml +
        '<div class="card">' +
          '<div class="chead" style="flex-wrap:wrap"><span>📜 自动放行 / 近期新增 ID 抽查（按最新时间倒序，最近 ' + rawAuto.length + ' 人）</span><button type="button" class="btn sm blue" id="btn-auto-goto-rescan">🔄 去用新规则重筛全库</button></div>' +
          '<div style="font-size:12px;color:#9cc4da;margin-bottom:8px">系统自动放行改名/注册后，可随时来这里扫一眼最新通过的昵称；发现漏网谐音梗或冒充名，点右侧按钮一键撤回合法标记或强制重置。</div>' +
          '<div class="fld" style="margin-bottom:0"><input id="auto-search-inp" value="' + esc(window.__autoSearchKw || '') + '" placeholder="筛选昵称或 GID…"></div>' +
        '</div>' +
        (autoList.length
          ? '<div class="na-list">' + autoList.map((u) => {
              const ai = u.aiAudit || null;
              return '<div class="na-row' + (u.nameRisk ? ' risk' : (u.nameVerified ? ' verified' : '')) + '">' +
                '<div class="na-left"><div class="na-info">' +
                  '<div class="na-name-line"><span class="na-name">' + esc(u.name) + '</span>' +
                    (u.nameRisk ? '<span class="pill red">⚠️ ' + esc(u.nameRisk) + '</span>' : '') +
                    (u.nameVerified ? '<span class="pill green">✅ 已标合法</span>' : '<span class="pill gold">⏳ 待查</span>') +
                    (u.online ? '<span class="pill green">● 在线</span>' : '') +
                  '</div>' +
                  '<div class="na-sub">GID ' + esc(u.gid || '-') + ' · ' + vLabel(u.vstatus) + ' · 注册 ' + fmtTs(u.created) + (u.nameVerifiedBy ? ' · 核验：' + esc(u.nameVerifiedBy) + ' ' + fmtTs(u.nameVerifiedAt) : '') + '</div>' +
                  (ai && ai.reason ? '<div style="font-size:11.5px;color:#9cc4da;margin-top:3px">🤖 ' + esc(ai.riskLevel || 'safe') + ' · ' + esc(ai.reason) + '</div>' : '') +
                '</div></div>' +
                '<div class="na-acts">' +
                  '<button type="button" class="btn sm gold" data-auto-ai="' + esc(u.name) + '">🤖 AI查梗</button>' +
                  (u.nameVerified ? '<button type="button" class="btn sm" data-auto-unv="' + u.id + '">↩️ 撤回合法</button>' : '<button type="button" class="btn sm ok" data-auto-ver="' + u.id + '">✅ 标合法</button>') +
                  '<button type="button" class="btn sm warn" data-auto-reset="' + u.id + '" data-auto-name="' + esc(u.name) + '">🧹 强制重置</button>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>'
          : '<div class="empty">当前没有匹配的近期账号</div>');
      bindUsersSubBar();
      const goRs = document.getElementById('btn-auto-goto-rescan');
      if (goRs) goRs.onclick = () => { window.__userSubTab = 'rescan'; renderBody(); };
      const autoSearch = document.getElementById('auto-search-inp');
      if (autoSearch) bindImeSearch(autoSearch, (val) => { window.__autoSearchKw = val; renderBody(); }, 160);
      app.querySelectorAll('[data-auto-ai]').forEach((b) => {
        b.onclick = async () => {
          const nm = b.dataset.autoAi;
          b.disabled = true; b.textContent = '⏳ 查梗中…';
          try {
            const r = await callAction('name_ai_audit', { name: nm, force: true, useWeb: true });
            toast('🤖 「' + nm + '」研判：' + (r.audit ? r.audit.riskLevel : 'safe'));
            await loadAll();
          } catch (err) { toast(err.message || '查梗失败'); b.disabled = false; b.textContent = '🤖 AI查梗'; }
        };
      });
      app.querySelectorAll('[data-auto-unv], [data-auto-ver]').forEach((b) => {
        b.onclick = async () => {
          const verified = b.hasAttribute('data-auto-ver');
          const userId = Number(verified ? b.dataset.autoVer : b.dataset.autoUnv);
          b.disabled = true;
          try {
            await callAction('user_verify_name', { userId, verified });
            toast(verified ? '✅ 已标为合法 ID' : '↩️ 已撤回合法标记');
            await loadAll();
          } catch (err) { toast(err.message); b.disabled = false; }
        };
      });
      app.querySelectorAll('[data-auto-reset]').forEach((b) => {
        b.onclick = async () => {
          const userId = Number(b.dataset.autoReset);
          const nm = b.dataset.autoName || String(userId);
          if (!confirm('确认将「' + nm + '」强制重置为和谐默认 ID（北航同学_xxxx）吗？')) return;
          b.disabled = true;
          try {
            const r = await callAction('user_reset_name', { userId, name: '' });
            toast('✅ 已重置：' + r.oldName + ' → ' + r.name);
            await loadAll();
          } catch (err) { toast(err.message); b.disabled = false; }
        };
      });
      return;
    }

    const kwRaw = String(window.__userSearchKw || '').trim();
    const kw = kwRaw.toLowerCase();
    const uFilter = window.__userVerifyFilter || 'all';
    const totalReg = Number((DATA.counts && DATA.counts.totalUsers) || (DATA.users || []).length || 0);
    const totalVerified = Number((DATA.counts && DATA.counts.verifiedUsers) || 0);
    const totalUnverified = Number((DATA.counts && DATA.counts.unverifiedUsers) || Math.max(0, totalReg - totalVerified));
    const hasServerHit = !!(kwRaw && window.__userSearchCache && window.__userSearchCache.q === kwRaw);
    const allUsers = hasServerHit ? (window.__userSearchCache.list || []) : (DATA.users || []);
    const boundCnt = allUsers.filter((u) => u.emailBound).length;
    const onlineCnt = allUsers.filter((u) => u.online).length;
    const staffCnt = (DATA.users || []).filter((u) => u.role !== 'admin' && (u.cocreator || u.studioReviewer)).length;
    let list = (kw && !hasServerHit)
      ? allUsers.filter((u) =>
          String(u.name || '').toLowerCase().includes(kw) ||
          String(u.account || '').toLowerCase().includes(kw) ||
          String(u.gid || '').toLowerCase().includes(kw) ||
          String(u.email || '').toLowerCase().includes(kw)
        )
      : allUsers;
    if (uFilter === 'unverified') list = list.filter((u) => !u.nameVerified);
    else if (uFilter === 'verified') list = list.filter((u) => !!u.nameVerified);
    else if (uFilter === 'staff') list = list.filter((u) => u.role === 'admin' || !!u.cocreator || !!u.studioReviewer);
    const lastReset = window.__lastUserReset || null;
    const lastNameReset = window.__lastNameReset || null;
    const topCard = subBarHtml + '<div class="card">' +
      '<div class="chead" style="flex-wrap:wrap"><span>👥 玩家账号管理 & 共创者 / 审批者授权</span><span class="pill">总注册 ' + totalReg + ' · 共创/审批成员 ' + staffCnt + ' · 在线 ' + onlineCnt + ' · 已绑邮箱 ' + boundCnt + '</span></div>' +
      '<div style="font-size:12px;color:#9cc4da;margin-bottom:8px">支持全库搜索昵称、登录账号、8 位 GID 或邮箱；可直接在账号卡片上授予/撤销 <b>✨ 共创者</b> 与 <b>🛡️ 高级审批者</b> 权限。</div>' +
      '<div class="ev-head-btns" style="flex:0 1 auto;max-width:100%;flex-wrap:wrap;margin-bottom:8px">' +
        '<button type="button" class="btn sm' + (uFilter === 'all' ? ' primary' : '') + '" data-ufilter="all">全部账号</button>' +
        '<button type="button" class="btn sm' + (uFilter === 'staff' ? ' primary' : '') + '" data-ufilter="staff">✨ 共创与审批成员 (' + staffCnt + ')</button>' +
        '<button type="button" class="btn sm' + (uFilter === 'unverified' ? ' primary' : '') + '" data-ufilter="unverified">⏳ 待查 ID (' + totalUnverified + ')</button>' +
        '<button type="button" class="btn sm' + (uFilter === 'verified' ? ' primary' : '') + '" data-ufilter="verified">✅ 已验证合法 ID</button>' +
      '</div>' +
      '<div class="fld" style="margin-bottom:0"><input id="user-search-inp" value="' + esc(window.__userSearchKw || '') + '" placeholder="全库搜索：输入玩家 ID（昵称）、登录账号、8 位 GID 或脱敏邮箱…"></div>' +
      '</div>';
    const nameResetNotice = lastNameReset
      ? '<div class="card hl" id="last-name-reset-box">' +
          '<div class="chead"><span>✅ 已重置玩家 ID（昵称）</span><span class="pill green">在线名牌已即时同步 · 已标合法ID</span></div>' +
          '<div class="raw">原 ID：' + esc(lastNameReset.oldName) + '  →  新 ID：' + esc(lastNameReset.name) + '（GID ' + esc(lastNameReset.gid || '-') + '）</div>' +
        '</div>'
      : '';
    const resetNotice = lastReset
      ? '<div class="card hl" id="last-reset-box">' +
          '<div class="chead"><span>✅ 已为「' + esc(lastReset.name) + '」重置密码</span><span class="pill green">仅本页可见</span></div>' +
          '<div class="raw" id="last-reset-txt">账号昵称：' + esc(lastReset.name) + '（ID ' + esc(lastReset.gid) + '）\\n临时新密码：' + esc(lastReset.password) + '\\n登录入口：' + esc(location.origin + '/') + ' （登录后建议在「系统设置」绑定邮箱）</div>' +
          '<div class="acts"><button type="button" class="btn ok" id="btn-copy-reset">📋 复制账号与临时密码发给玩家</button></div>' +
        '</div>'
      : '';
    const rowsHtml = list.map((u) => {
      const ai = u.aiAudit || null;
      const aiPill = ai
        ? (ai.riskLevel === 'high'
          ? '<span class="pill red">🔴 AI高风险' + (ai.categories && ai.categories.length ? '·' + esc(ai.categories[0]) : '') + '</span>'
          : (ai.riskLevel === 'medium'
            ? '<span class="pill orange">🟠 AI中风险' + (ai.categories && ai.categories.length ? '·' + esc(ai.categories[0]) : '') + '</span>'
            : (ai.riskLevel === 'low' ? '<span class="pill gold">🟡 AI梗提示</span>' : '<span class="pill green">🟢 AI合规</span>')))
        : '';
      const aiNoteLine = (ai && (ai.riskLevel !== 'safe' || ai.memeMeaning))
        ? '<div class="na-ai-box ' + esc(ai.riskLevel || 'low') + '" style="margin-bottom:8px">' +
            (ai.memeMeaning ? '<div><b style="color:#ffe291">🧩 梗义：</b>' + esc(ai.memeMeaning) + '</div>' : '') +
            '<div><b>⚖️ AI研判：</b>' + esc(ai.reason || '') + '</div>' +
          '</div>'
        : '';
      const isMutedNow = Boolean(u.isMuted && u.mutedUntil > Date.now());
      return '<form class="card" data-ureset="' + u.id + '" data-uname="' + esc(u.name) + '" data-ugid="' + esc(u.gid) + '">' +
        '<div class="chead" style="flex-wrap:wrap"><span>' + esc(u.name) + ' <span style="font-weight:400;color:#8cb8ce">GID ' + esc(u.gid) + (u.account && u.account !== u.name ? ' · ' + esc(u.account) : '') + '</span></span>' +
          '<span style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">' +
            (u.nameRisk ? '<span class="pill red">⚠️ ' + esc(u.nameRisk) + '</span>' : '') +
            aiPill +
            (u.nameVerified ? '<span class="pill green">合法ID</span>' : '<span class="pill gold">待查ID</span>') +
            (u.online ? '<span class="pill green">在线</span>' : '') +
            (u.role === 'admin'
              ? '<span class="pill green">👑 总管理员</span>'
              : ((u.studioReviewer ? '<span class="pill gold">🛡️ 高级审批者</span>' : '') + (u.cocreator ? '<span class="pill blue">✨ 共创者</span>' : ''))) +
            (isMutedNow ? '<span class="pill orange">🔇 禁言至 ' + fmtTs(u.mutedUntil) + '</span>' : '') +
            (u.banned ? '<span class="pill red">已封禁</span>' : '') +
          '</span></div>' +
        '<div style="font-size:11.5px;color:#9cc4da;margin-bottom:8px">认证：' + vLabel(u.vstatus) + ' ｜ 邮箱：' + esc(u.email || '未绑定') + ' ｜ 注册：' + fmtTs(u.created) + (isMutedNow && u.muteReason ? ' ｜ 禁言原因：' + esc(u.muteReason) : '') + '</div>' +
        aiNoteLine +
        '<div class="acts" style="margin-top:0;justify-content:flex-start">' +
          (u.role !== 'admin'
            ? '<button type="button" class="btn sm ' + (u.cocreator ? 'warn' : 'ok') + '" data-ucc="' + u.id + '" data-uccval="' + (u.cocreator ? '0' : '1') + '">' + (u.cocreator ? '撤销共创' : '✨ 授权共创') + '</button>' +
              '<button type="button" class="btn sm ' + (u.studioReviewer ? 'warn' : 'gold') + '" data-urev="' + u.id + '" data-urevval="' + (u.studioReviewer ? '0' : '1') + '">' + (u.studioReviewer ? '撤销审批者' : '🛡️ 设为审批者') + '</button>'
            : '') +
          (u.role !== 'admin'
            ? '<span class="mute-inline">' +
                '<input type="number" min="1" max="3650" value="60" data-umute-val="' + u.id + '" aria-label="禁言时长">' +
                '<select data-umute-unit="' + u.id + '"><option value="1">分钟</option><option value="60">小时</option><option value="1440">天</option></select>' +
                '<button type="button" class="btn sm warn" data-umute="' + u.id + '">🔇 禁言</button>' +
                (isMutedNow ? '<button type="button" class="btn sm" data-uunmute="' + u.id + '">解禁</button>' : '') +
              '</span>'
            : '') +
          (u.role !== 'admin' ? '<button type="button" class="btn sm ' + (u.banned ? 'blue' : 'danger') + '" data-uban="' + u.id + '" data-ubval="' + (u.banned ? '0' : '1') + '">' + (u.banned ? '解封' : '🚫 封禁') + '</button>' : '') +
          (!u.nameVerified ? '<button type="button" class="btn sm ok" data-uverify="1" data-uvuid="' + u.id + '">✅ 标合法ID</button>' : '') +
        '</div>' +
        '<details class="act-more"><summary>⚙️ 更多账号操作（改名 / 重置密码 / 查梗' + (u.verifCount > 0 ? ' / 实名材料' : '') + '）</summary><div class="act-more-body">' +
          '<div class="grid" style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(110,175,210,.16)">' +
            '<div class="fld" style="margin-bottom:0"><label>改定 / 重置玩家 ID（2～12 字，留空一键重置）</label><input name="newName" maxlength="12" placeholder="输入新 ID 或留空"></div>' +
            '<div class="acts" style="align-items:flex-end;margin-top:0;justify-content:flex-start">' +
              '<button type="button" class="btn sm blue" data-setname="' + u.id + '">改定 ID</button>' +
              '<button type="button" class="btn sm warn" data-autoname="' + u.id + '">重置违规 ID</button>' +
              '<button type="button" class="btn sm gold" data-u-ai="' + esc(u.name) + '" data-u-aiforce="' + (ai ? '1' : '0') + '">' + (ai ? 'AI重查' : 'AI查梗') + '</button>' +
              (u.nameVerified ? '<button type="button" class="btn sm" data-uverify="0" data-uvuid="' + u.id + '">取消合法ID</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="grid" style="margin-bottom:0">' +
            '<div class="fld" style="margin-bottom:0"><label>重置临时密码（6～32 位）</label><input name="password" minlength="6" maxlength="32" required placeholder="输入或生成临时密码"></div>' +
            '<div class="acts" style="align-items:flex-end;margin-top:0;justify-content:flex-start">' +
              '<button type="button" class="btn sm" data-genpw="' + u.id + '">随机8位</button>' +
              '<button type="submit" class="btn sm ok">重置密码</button>' +
              (u.verifCount > 0 ? '<button type="button" class="btn sm blue" data-viewverif="' + esc(u.gid || u.name) + '">实名材料(' + u.verifCount + ')</button>' : '') +
            '</div>' +
          '</div>' +
        '</div></details>' +
      '</form>';
    }).join('');
    app.innerHTML = topCard + nameResetNotice + resetNotice + (rowsHtml || '<div class="empty">没有匹配的账号</div>');
    bindUsersSubBar();

    app.querySelectorAll('[data-ufilter]').forEach((b) => {
      b.onclick = () => {
        window.__userVerifyFilter = b.dataset.ufilter;
        renderBody();
      };
    });
    app.querySelectorAll('[data-viewverif]').forEach((b) => {
      b.onclick = () => {
        CUR_TAB = 'verifs';
        renderTabs();
        loadVerifArchive({ filter: 'all', q: b.dataset.viewverif || '', page: 1 }, false);
      };
    });
    const sInp = document.getElementById('user-search-inp');
    if (sInp) {
      bindImeSearch(sInp, (nextKw) => {
        window.__userSearchKw = nextKw;
        const trimmed = nextKw.trim();
        clearTimeout(window.__userSearchTimer);
        if (!trimmed) {
          window.__userSearchCache = null;
          renderBody();
          return;
        }
        renderBody();
        window.__userSearchTimer = setTimeout(async () => {
          try {
            const res = await adminFetch('/api/feishu/users?q=' + encodeURIComponent(trimmed));
            const d = await res.json().catch(() => ({}));
            if (res.ok && String(window.__userSearchKw || '').trim() === trimmed) {
              window.__userSearchCache = { q: trimmed, list: d.users || [] };
              renderBody();
            }
          } catch {}
        }, 220);
      }, 180);
    }
    const copyBtn = document.getElementById('btn-copy-reset');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const txt = document.getElementById('last-reset-txt')?.textContent || '';
        try {
          await navigator.clipboard.writeText(txt);
          toast('✅ 已复制，直接粘贴发给同学即可');
        } catch {
          toast('请长按上方文字框手动复制');
        }
      };
    }
    const genTempPw = () => {
      const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
      let s = '';
      for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
      return s;
    };
    const refreshUsersView = async () => {
      const curQ = String(window.__userSearchKw || '').trim();
      window.__userSearchCache = null;
      await loadAll();
      if (curQ) {
        try {
          const res = await adminFetch('/api/feishu/users?q=' + encodeURIComponent(curQ));
          const d = await res.json().catch(() => ({}));
          if (res.ok && String(window.__userSearchKw || '').trim() === curQ) {
            window.__userSearchCache = { q: curQ, list: d.users || [] };
            renderBody();
          }
        } catch {}
      }
    };
    app.querySelectorAll('[data-u-ai]').forEach((b) => {
      b.onclick = async () => {
        const nm = b.dataset.uAi;
        const force = b.dataset.uAiforce === '1';
        const origTxt = b.textContent;
        b.disabled = true;
        b.textContent = '⏳ 联网查梗中…';
        try {
          const r = await callAction('name_ai_audit', { name: nm, force, useWeb: true });
          const lv = r.audit ? r.audit.riskLevel : 'safe';
          const lvTxt = lv === 'high' ? '🔴 高风险' : (lv === 'medium' ? '🟠 中风险' : (lv === 'low' ? '🟡 有梗提示' : '🟢 合规'));
          toast('🤖 「' + nm + '」研判完成：' + lvTxt);
          await refreshUsersView();
        } catch (err) {
          toast(err.message || 'AI 查梗失败');
          b.disabled = false;
          b.textContent = origTxt;
        }
      };
    });
    app.querySelectorAll('[data-uverify]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.uvuid);
        const verified = b.dataset.uverify === '1';
        b.disabled = true;
        try {
          const r = await callAction('user_verify_name', { userId, verified });
          toast(verified ? '✅ 已验证合法 ID：' + r.name : '↩️ 已取消合法 ID 标记：' + r.name);
          await refreshUsersView();
        } catch (err) { toast(err.message); b.disabled = false; }
      };
    });
    app.querySelectorAll('[data-setname], [data-autoname]').forEach((b) => {
      b.onclick = async () => {
        const isAuto = b.hasAttribute('data-autoname');
        const userId = Number(b.dataset.setname || b.dataset.autoname);
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        const inp = form ? form.querySelector('[name="newName"]') : null;
        const customName = isAuto ? '' : String(inp ? inp.value : '').trim();
        const confirmMsg = customName
          ? '确认将玩家「' + uname + '」的 ID（昵称）改为「' + customName + '」吗？（在线头顶名牌将立即生效）'
          : '确认一键将玩家「' + uname + '」的违规 ID 重置为默认和谐昵称（北航同学_xxxx）吗？（在线头顶名牌将立即生效）';
        if (!confirm(confirmMsg)) return;
        try {
          const r = await callAction('user_reset_name', { userId, name: customName });
          window.__lastNameReset = { oldName: r.oldName, name: r.name, gid: r.gid };
          toast('✅ 已重置 ID：' + r.oldName + ' → ' + r.name);
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-genpw]').forEach((b) => {
      b.onclick = () => {
        const form = b.closest('form[data-ureset]');
        const inp = form && form.querySelector('[name="password"]');
        if (inp) inp.value = genTempPw();
      };
    });
    app.querySelectorAll('form[data-ureset]').forEach((f) => {
      const userId = Number(f.dataset.ureset);
      const uname = f.dataset.uname || '';
      const ugid = f.dataset.ugid || '';
      f.onsubmit = async (e) => {
        e.preventDefault();
        const password = f.querySelector('[name="password"]').value.trim();
        if (password.length < 6 || password.length > 32) { toast('新密码需为 6～32 位'); return; }
        if (!confirm('确认把账号「' + uname + '」的密码重置为：' + password + ' 吗？')) return;
        try {
          await callAction('user_reset_password', { userId, password });
          window.__lastUserReset = { name: uname, gid: ugid, password };
          toast('✅ 已重置「' + uname + '」的密码');
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-umute]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.umute);
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        const vEl = app.querySelector('[data-umute-val="' + userId + '"]');
        const uEl = app.querySelector('[data-umute-unit="' + userId + '"]');
        const num = Number(vEl ? vEl.value : 0);
        const mul = Number(uEl ? uEl.value : 1);
        const muteMinutes = Math.round(num * mul);
        if (!Number.isFinite(muteMinutes) || muteMinutes < 1 || muteMinutes > 525600) {
          toast('请输入有效禁言时长（1 分钟 ～ 365 天）');
          return;
        }
        const unitTxt = mul === 1440 ? '天' : (mul === 60 ? '小时' : '分钟');
        const reason = prompt('确认禁言账号「' + uname + '」' + num + ' ' + unitTxt + '？可填写原因（将同步发邮件通知书）：', '违反社区发言规范');
        if (reason === null) return;
        try {
          const r = await callAction('user_set_mute', { userId, muteMinutes, reason });
          toast('🔇 已禁言「' + uname + '」' + (r.durationLabel || (num + unitTxt)) + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : ''));
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-uunmute]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.uunmute);
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        try {
          await callAction('user_set_mute', { userId, muteMinutes: 0 });
          toast('✅ 已解除「' + uname + '」的禁言');
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-ucc]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.ucc);
        const enabled = b.dataset.uccval === '1';
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        if (!confirm((enabled ? '确认授予' : '确认撤销') + '账号「' + uname + '」的三校区共创工作台权限吗？')) return;
        try {
          await callAction('user_set_cocreator', { userId, enabled });
          toast(enabled ? '✅ 已授予共创权限：' + uname : '已撤销共创权限：' + uname);
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-urev]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.urev);
        const studioReviewer = b.dataset.urevval === '1';
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        if (!confirm((studioReviewer ? '确认将账号「' + uname + '」设为高级审批者吗？（可初审推荐/存备选/退回共创提案，无权直接上线）' : '确认撤销账号「' + uname + '」的高级审批者身份吗？'))) return;
        try {
          await callAction('user_set_cocreator', { userId, studioReviewer });
          toast(studioReviewer ? '🛡️ 已设为高级审批者：' + uname : '已撤销高级审批者：' + uname);
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-uban]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.uban);
        const banned = b.dataset.ubval === '1';
        const form = b.closest('form[data-ureset]');
        const uname = form ? form.dataset.uname : String(userId);
        let reason = '';
        if (banned) {
          const inp = prompt('确认封禁账号「' + uname + '」？请输入违规情况说明（将同步发送处罚说明书到对方绑定邮箱）：', '违反 hibuaa 校园社区安全与文明管理规定');
          if (inp === null) return;
          reason = inp;
        } else {
          if (!confirm('确认解封账号「' + uname + '」吗？')) return;
        }
        try {
          const r = await callAction('user_set_banned', { userId, banned, reason });
          toast(banned ? ('已封禁：' + uname + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : '')) : ('已解封：' + uname));
          await refreshUsersView();
        } catch (err) { toast(err.message); }
      };
    });
    return;
  }

  if (CUR_TAB === 'moderation') {
    const mod = DATA.moderation || {};
    const bc = mod.builtinCounts || {};
    const cats = mod.categories || {};
    const customWords = mod.customWords || [];
    const severeAlerts = Array.isArray(mod.severeAlerts) ? mod.severeAlerts : [];
    const modAppeals = Array.isArray(mod.modAppeals) ? mod.modAppeals : [];
    const modWhitelist = Array.isArray(mod.whitelist) ? mod.whitelist : [];
    const curAppealFilter = window.__modAppealFilter || 'pending';
    const apPendCnt = modAppeals.filter((x) => x.status === 'pending').length;
    const apAppCnt = modAppeals.filter((x) => x.status === 'approved').length;
    const apRejCnt = modAppeals.filter((x) => x.status === 'rejected').length;
    const shownAppeals = modAppeals.filter((x) => curAppealFilter === 'all' ? true : x.status === curAppealFilter);
    const appealRowsHtml = shownAppeals.map((ap) => {
      const stPill = ap.status === 'approved'
        ? '<span class="pill green">已通过</span>'
        : (ap.status === 'rejected' ? '<span class="pill red">已驳回</span>' : '<span class="pill gold">待审核</span>');
      const itemsHtml = (ap.items || []).map((it) => {
        if (it.kind === 'image' && it.mediaData) {
          return '<div style="display:flex;align-items:center;gap:10px;margin:6px 0;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.1)">' +
            '<img src="' + esc(it.mediaData) + '" alt="待审图片" style="width:72px;height:72px;object-fit:contain;border-radius:6px;background:#0a1520;border:1px solid rgba(255,255,255,.16);flex:none">' +
            '<div style="font-size:12px;color:#cde7f5"><div><b>' + esc(it.label || '图片') + '</b></div>' +
            '<div style="font-size:11px;color:#8cb8ce;margin-top:2px">指纹：<code>' + esc(String(it.hash || '').slice(0, 16)) + '…</code></div></div></div>';
        }
        return '<div class="raw" style="margin:5px 0"><b>' + esc(it.label || '文本') + '：</b>' + esc(it.text || '') + '</div>';
      }).join('');
      const hasAutoApply = ap.applyAction && (ap.applyAction.type === 'club_badge' || ap.applyAction.type === 'profile_name');
      return '<div style="padding:10px 12px;margin-top:8px;border-radius:8px;border:1px solid ' + (ap.status === 'pending' ? 'rgba(245,196,81,.55)' : 'rgba(255,255,255,.1)') + ';background:' + (ap.status === 'pending' ? 'rgba(245,196,81,.06)' : 'rgba(255,255,255,.02)') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px">' +
          '<span><span class="pill blue">' + esc(ap.subject || ap.category) + '</span> ' +
          '<span class="pill red">' + esc(ap.riskLabel || '系统拦截') + '</span> ' + stPill + '</span>' +
          '<span style="font-size:11px;color:#8cb8ce">#' + ap.id + ' · ' + esc(ap.userName || '未知') + (ap.gid ? ' (GID ' + esc(ap.gid) + ')' : '') + ' · ' + fmtTs(ap.ts) + '</span>' +
        '</div>' +
        itemsHtml +
        (ap.userReason ? '<div style="font-size:12px;color:#ffe699;margin:4px 0">用户说明：' + esc(ap.userReason) + '</div>' : '') +
        (ap.handledBy ? '<div style="font-size:11px;color:#8cb8ce;margin-top:4px">处置：' + esc(ap.handledBy) + (ap.adminNote ? '（' + esc(ap.adminNote) + '）' : '') + ' · ' + fmtTs(ap.handledAt) + '</div>' : '') +
        (ap.status === 'pending'
          ? '<div class="acts" style="margin-top:8px;justify-content:flex-start">' +
              '<input type="text" data-ap-note="' + ap.id + '" placeholder="备注（选填）" style="flex:1 1 160px;max-width:260px;min-width:120px;padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.25);color:#eef9ff;font-size:12px">' +
              '<button type="button" class="btn sm ok" data-ap-act="approve" data-ap-id="' + ap.id + '">' + (hasAutoApply ? '✅ 通过并生效' : '✅ 人工通过') + '</button>' +
              '<button type="button" class="btn sm danger" data-ap-act="reject" data-ap-id="' + ap.id + '">❌ 驳回</button>' +
            '</div>'
          : '') +
      '</div>';
    }).join('');
    const appealsCardHtml =
      '<div class="card" style="border-color:' + (apPendCnt > 0 ? 'rgba(245,196,81,.7)' : 'rgba(255,255,255,.12)') + '">' +
        '<div class="chead" style="flex-wrap:wrap">' +
          '<span>🧾 人工审核申诉</span>' +
          '<div class="ev-head-btns" style="flex:0 1 auto;flex-wrap:wrap">' +
            '<button type="button" class="btn sm' + (curAppealFilter === 'pending' ? ' warn' : '') + '" data-apfilter="pending">待审核 (' + apPendCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAppealFilter === 'approved' ? ' ok' : '') + '" data-apfilter="approved">已通过 (' + apAppCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAppealFilter === 'rejected' ? ' primary' : '') + '" data-apfilter="rejected">已驳回 (' + apRejCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAppealFilter === 'all' ? ' primary' : '') + '" data-apfilter="all">全部 (' + modAppeals.length + ')</button>' +
          '</div>' +
        '</div>' +
        (appealRowsHtml || '<div class="empty" style="padding:14px 0">暂无人工审核申诉</div>') +
      '</div>';

    const curAlertFilter = window.__modAlertFilter || 'pending';
    const sevPendCnt = severeAlerts.filter((a) => a.status === 'pending').length;
    const sevResetCnt = severeAlerts.filter((a) => a.status === 'reset').length;
    const sevAppCnt = severeAlerts.filter((a) => a.status === 'approved').length;
    const sevMuteCnt = severeAlerts.filter((a) => a.status === 'muted').length;
    const sevBanCnt = severeAlerts.filter((a) => a.status === 'banned').length;
    const sevDisCnt = severeAlerts.filter((a) => a.status === 'dismissed').length;
    const shownAlerts = severeAlerts.filter((a) => curAlertFilter === 'all' ? true : a.status === curAlertFilter);
    const sevSrcLabel = (s) => {
      if (s === 'local') return '本地词库';
      if (s === 'aliyun_image') return '阿里云图片审核';
      if (s === 'aliyun_cache') return '阿里云云审(缓存)';
      return '阿里云云审';
    };
    const histStatusPill = (h) => {
      if (h.isCurrent) return '<span class="pill blue">本次</span>';
      if (h.status === 'banned') return '<span class="pill red">已封号</span>';
      if (h.status === 'muted') return '<span class="pill orange">已禁言</span>';
      if (h.status === 'reset') return '<span class="pill gold">已重置ID</span>';
      if (h.status === 'approved') return '<span class="pill green">已放行</span>';
      if (h.status === 'dismissed') return '<span class="pill">已忽略</span>';
      if (h.status === 'pending') return '<span class="pill red">待核查</span>';
      return '<span class="pill">已拦截</span>';
    };
    const sevRowsHtml = shownAlerts.map((a) => {
      const stPill = a.status === 'banned'
        ? '<span class="pill red">已封号</span>'
        : (a.status === 'muted'
          ? '<span class="pill orange">已禁言</span>'
          : (a.status === 'reset'
            ? '<span class="pill gold">🧹 已重置ID</span>'
            : (a.status === 'approved'
              ? '<span class="pill green">已人工通过</span>'
              : (a.status === 'dismissed' ? '<span class="pill">已忽略</span>' : '<span class="pill red" style="background:#dc2626;color:#fff">待核查</span>'))));
      const totalViol = Number(a.totalViolationCount || a.userAlertCount || 1);
      const idViol = Number(a.idViolationCount || (a.scope === 'id' ? 1 : 0));
      const isRepeat = Boolean(a.isRepeatOffender || totalViol >= 2);
      const repeatPill = isRepeat
        ? '<span class="pill red" style="background:#b91c1c;color:#fff;font-weight:700">🔁 多次违规（共 ' + totalViol + ' 次' + (idViol > 0 ? ' · 违禁ID ' + idViol + ' 次' : '') + '）</span>'
        : (a.historyPartial
          ? '<span class="pill" title="该条记录产生于 IP/登录号追踪上线前，无法回溯同人未注册尝试">旧记录·无IP追踪</span>'
          : '<span class="pill green">首次触发（1次）</span>');
      const attemptHints = [];
      if (a.attemptAccount) attemptHints.push('尝试登录号 <code>' + esc(a.attemptAccount) + '</code>');
      if (a.attemptEmail) attemptHints.push('邮箱 <code>' + esc(a.attemptEmail) + '</code>');
      if (a.attemptIp) attemptHints.push('IP <code>' + esc(a.attemptIp) + '</code>');
      const lu = a.linkedUser || null;
      const whoHtml = a.userExists
        ? '<b>' + esc(a.userName || '未知') + '</b>' +
          (a.gid ? ' (GID <code>' + esc(a.gid) + '</code>)' : '') +
          (a.account && a.account !== a.userName ? ' · 登录号 <code>' + esc(a.account) + '</code>' : '') +
          (a.banned ? ' <span class="pill red">已封禁</span>' : (a.isMuted && a.mutedUntil > Date.now() ? ' <span class="pill orange">🔇 禁言至 ' + fmtTs(a.mutedUntil) + '</span>' : ''))
        : '<span>' + esc(a.userName || '未登录 / 注册尝试') + '</span> <span class="pill">未注册·注册前已拦截</span>' +
          (attemptHints.length ? ' <span style="color:#9cc4da">（' + attemptHints.join(' · ') + '）</span>' : '');
      const linkedHtml = (!a.userExists && lu)
        ? '<div style="font-size:12px;color:#ffe699;margin:-2px 0 6px;padding:5px 8px;border-radius:6px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35)">' +
            '<span class="pill ' + (lu.matchStrong ? 'orange' : 'gold') + '">' +
              (lu.matchBy === 'account' ? '🔗 同登录号已注册账号' : (lu.matchBy === 'email' ? '🔗 同邮箱已注册账号' : '🔗 同IP近期注册账号')) +
            '</span> ' +
            '<b>' + esc(lu.name || '未知') + '</b>' +
            (lu.gid ? ' (GID <code>' + esc(lu.gid) + '</code>)' : '') +
            (lu.account ? ' · 登录号 <code>' + esc(lu.account) + '</code>' : '') +
            (lu.banned ? ' <span class="pill red">已封禁</span>' : '') +
            (!lu.matchStrong && lu.ipUsersCount > 1 ? ' <span style="font-size:11px;color:#ffd180">（注意：该 IP 下共有 ' + lu.ipUsersCount + ' 个账号，校园网可能共用出口 IP，处置前请核实）</span>' : '') +
          '</div>'
        : '';
      const actUser = a.userExists
        ? { id: a.userId, name: a.userName, gid: a.gid, role: a.role, banned: a.banned, isLinked: false, matchBy: 'self', matchStrong: true }
        : (lu ? { ...lu, isLinked: true } : null);
      const canResetTarget = Boolean(actUser && actUser.role !== 'admin');
      const canPunishTarget = Boolean(actUser && !actUser.banned && actUser.role !== 'admin');
      const canApproveAlert = (a.status === 'pending' || a.status === 'dismissed') && Boolean(a.contentHash);
      const alertMediaHtml = (a.scope === 'image' && a.mediaData)
        ? '<div style="margin:6px 0"><img src="' + esc(a.mediaData) + '" alt="被拦图片" style="width:76px;height:76px;object-fit:contain;border-radius:6px;background:#0a1520;border:1px solid rgba(255,255,255,.18)"></div>'
        : '';
      const vHist = Array.isArray(a.violationHistory) ? a.violationHistory : [];
      const histRowsHtml = vHist.map((h) =>
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 6px;border-top:1px solid rgba(255,255,255,.07);font-size:11.5px">' +
          '<span style="min-width:0;word-break:break-all">' +
            '<span class="pill ' + (h.isId ? 'blue' : '') + '" style="margin-right:4px">' + (h.isId ? '🆔 违禁ID' : esc(h.subject || h.scope)) + '</span>' +
            '<code style="color:#ffd6d6">' + esc(h.snippet || '') + '</code>' +
            (h.labelText ? ' <span style="color:#ffb3b3">· ' + esc(h.labelText) + '</span>' : '') +
            ' ' + histStatusPill(h) +
          '</span>' +
          '<span style="color:#8cb8ce;font-size:11px;white-space:nowrap">' + fmtTs(h.ts) + '</span>' +
        '</div>'
      ).join('');
      const histTitle = isRepeat
        ? '⚠️ 违禁ID / 违规历史：共违规 ' + totalViol + ' 次（其中违禁 ID ' + idViol + ' 次）— 属多次犯错'
        : (a.historyPartial
          ? '📋 违禁ID / 违规历史：仅查到本次记录（旧记录更新前未采集 IP/登录号，无法回溯同人未注册尝试）'
          : '📋 违禁ID / 违规历史：共 1 次（首次触犯，暂无其他违禁 ID 或违规记录）');
      const histBlockHtml =
        '<details style="margin:6px 0;padding:6px 8px;border-radius:7px;border:1px solid ' + (isRepeat ? 'rgba(239,68,68,.55)' : 'rgba(140,184,206,.22)') + ';background:' + (isRepeat ? 'rgba(220,38,38,.12)' : 'rgba(0,0,0,.18)') + '"' + (isRepeat ? ' open' : '') + '>' +
          '<summary style="cursor:pointer;font-size:11.5px;font-weight:' + (isRepeat ? '700' : '500') + ';color:' + (isRepeat ? '#fecaca' : '#a8d1e7') + '">' + esc(histTitle) + '</summary>' +
          (histRowsHtml
            ? '<div style="margin-top:5px">' + histRowsHtml + '</div>'
            : '<div style="font-size:11px;color:#8cb8ce;margin-top:4px">暂无更多历史明细</div>') +
        '</details>';
      return '<div style="padding:10px 12px;margin-top:8px;border-radius:8px;border:1px solid ' + (a.status === 'pending' ? 'rgba(239,68,68,.55)' : 'rgba(255,255,255,.1)') + ';background:' + (a.status === 'pending' ? 'rgba(220,38,38,.08)' : 'rgba(255,255,255,.02)') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
          '<span style="display:flex;gap:4px;flex-wrap:wrap;align-items:center"><span class="pill red" style="font-weight:700">🔴 ' + esc(a.severityLabel || '高危违规') + '</span>' +
          '<span class="pill blue">' + esc(a.subject || a.scope) + '</span>' +
          '<span class="pill">' + esc(sevSrcLabel(a.source)) + '</span>' + stPill + repeatPill + '</span>' +
          '<span style="font-size:11px;color:#8cb8ce">#' + a.id + ' · ' + fmtTs(a.ts) + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#d8eefc;margin-bottom:6px">涉嫌账号：' + whoHtml + (a.meta && a.meta.clubName ? ' ｜ 社团：<b>' + esc(a.meta.clubName) + '</b> (#' + a.meta.clubId + ')' : '') + '</div>' +
        linkedHtml +
        alertMediaHtml +
        '<div class="raw" style="margin:6px 0;border-color:rgba(239,68,68,.35)">' + esc(a.snippet || '') + '</div>' +
        '<div style="font-size:11px;color:#ffb3b3;margin-bottom:6px">命中：' + esc(a.labelText || a.severityLabel) +
        (a.handledBy ? ' ｜ 处置：' + esc(a.handledBy) + (a.note ? '（' + esc(a.note) + '）' : '') + ' ' + fmtTs(a.handledAt) : '') + '</div>' +
        histBlockHtml +
        '<div class="acts" style="margin-top:6px;justify-content:flex-start">' +
          (canResetTarget
            ? '<button type="button" class="btn sm warn" data-sevalert-reset="' + a.id + '" data-sevuid="' + actUser.id + '" data-sevname="' + esc(actUser.name || '') + '" data-sevlinked="' + (actUser.isLinked ? '1' : '0') + '" data-sevmatch="' + esc(actUser.matchBy || '') + '">' + (actUser.isLinked ? '🧹 重置关联ID' : '🧹 重置ID') + '</button>'
            : (!actUser && a.scope === 'id'
              ? '<button type="button" class="btn sm" disabled style="opacity:.58;cursor:not-allowed" title="该违禁 ID 在注册提交前已被系统实时拦截，名下暂无入库账号，无需重置">🧹 重置ID（未入库）</button>'
              : '')) +
          (a.status === 'pending' ? '<button type="button" class="btn sm" data-sevalert-dismiss="' + a.id + '">忽略</button>' : '') +
          (canApproveAlert ? '<button type="button" class="btn sm ok" data-sevalert-approve="' + a.id + '">' + (a.meta && a.meta.clubId && a.mediaData ? '✅ 人工通过并生效' : '✅ 人工通过') + '</button>' : '') +
          (canPunishTarget
            ? '<span class="mute-inline">' +
                '<input type="number" min="1" max="3650" value="60" data-sevmute-val="' + a.id + '" aria-label="禁言时长">' +
                '<select data-sevmute-unit="' + a.id + '"><option value="1">分钟</option><option value="60">小时</option><option value="1440">天</option></select>' +
                '<button type="button" class="btn sm warn" data-sevalert-mute="' + a.id + '" data-sevuid="' + actUser.id + '" data-sevname="' + esc(actUser.name || '') + '" data-sevlinked="' + (actUser.isLinked ? '1' : '0') + '" data-sevmatch="' + esc(actUser.matchBy || '') + '">🔇 ' + (actUser.isLinked ? '禁言关联号' : '禁言') + '</button>' +
              '</span>' +
              '<button type="button" class="btn sm danger" data-sevalert-ban="' + a.id + '" data-sevuid="' + actUser.id + '" data-sevname="' + esc(actUser.name || '') + '" data-sevlinked="' + (actUser.isLinked ? '1' : '0') + '" data-sevmatch="' + esc(actUser.matchBy || '') + '">🚫 ' + (actUser.isLinked ? '封禁关联号' : '封号') + '</button>'
            : '') +
        '</div>' +
      '</div>';
    }).join('');
    const severeCardHtml =
      '<div class="card" style="border-color:' + (sevPendCnt > 0 ? 'rgba(239,68,68,.75)' : 'rgba(255,255,255,.12)') + '">' +
        '<div class="chead" style="flex-wrap:wrap">' +
          '<span>🚨 高危行为处置</span>' +
          '<div class="ev-head-btns" style="flex:0 1 auto;flex-wrap:wrap">' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'pending' ? ' danger' : '') + '" data-sevfilter="pending">待核查 (' + sevPendCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'reset' ? ' warn' : '') + '" data-sevfilter="reset">已重置ID (' + sevResetCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'approved' ? ' ok' : '') + '" data-sevfilter="approved">已放行 (' + sevAppCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'muted' ? ' warn' : '') + '" data-sevfilter="muted">已禁言 (' + sevMuteCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'banned' ? ' primary' : '') + '" data-sevfilter="banned">已封号 (' + sevBanCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'dismissed' ? ' primary' : '') + '" data-sevfilter="dismissed">已忽略 (' + sevDisCnt + ')</button>' +
            '<button type="button" class="btn sm' + (curAlertFilter === 'all' ? ' primary' : '') + '" data-sevfilter="all">全部 (' + severeAlerts.length + ')</button>' +
          '</div>' +
        '</div>' +
        (sevRowsHtml || '<div class="empty" style="padding:18px 0">当前筛选下暂无高危违规警报 🛡️</div>') +
      '</div>';
    const wlRowsHtml = modWhitelist.map((w) =>
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.07)">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">' +
          (w.kind === 'image' && w.preview ? '<img src="' + esc(w.preview) + '" alt="" style="width:42px;height:42px;object-fit:contain;border-radius:5px;background:#0a1520;border:1px solid rgba(255,255,255,.16);flex:none">' : '') +
          '<div style="min-width:0;font-size:12px">' +
            '<div><span class="pill ' + (w.kind === 'image' ? 'blue' : 'green') + '">' + (w.kind === 'image' ? '图片' : '文本') + '</span> ' +
            '<b>' + esc(w.subject || (w.kind === 'image' ? '图片白名单' : '文本白名单')) + '</b>' +
            (w.kind === 'text' ? ' · <code>' + esc(w.preview || '') + '</code>' : ' · <code>' + esc(String(w.hash || '').slice(0, 14)) + '…</code>') + '</div>' +
            '<div style="font-size:11px;color:#8cb8ce;margin-top:2px">' + esc(w.approved_by || '管理员') + (w.note ? ' · ' + esc(w.note) : '') + ' · ' + fmtTs(w.created) + '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn sm danger" data-wl-del="' + w.id + '">撤销</button>' +
      '</div>'
    ).join('');
    const whitelistDetailsHtml =
      '<details class="act-more" style="margin-bottom:10px"><summary>✅ 人工放行白名单（已放行 ' + modWhitelist.length + ' 条 · 支持直接传图/粘图加白或直换社团徽章）</summary><div class="act-more-body">' +
        '<div class="grid" style="margin-bottom:10px">' +
          '<form class="card" id="mod-wl-img-form" style="margin-bottom:0">' +
            '<div class="chead"><span>🖼️ 图片手动加白放行</span></div>' +
            '<div class="fld"><label>选择图片（PNG/JPG/WebP）</label><input type="file" name="imgFile" accept="image/png,image/jpeg,image/webp" required></div>' +
            '<div class="grid">' +
              '<div class="fld"><label>同步换上社团徽章（社团ID，选填）</label><input type="number" name="clubId" min="1" placeholder="留空仅加白"></div>' +
              '<div class="fld"><label>备注（选填）</label><input type="text" name="note" maxlength="80" placeholder="如：航模社徽章"></div>' +
            '</div>' +
            '<div class="acts"><button type="submit" class="btn sm ok">✅ 图片加白放行</button></div>' +
          '</form>' +
          '<form class="card" id="mod-wl-txt-form" style="margin-bottom:0">' +
            '<div class="chead"><span>📝 文本手动加白放行</span></div>' +
            '<div class="fld"><label>放行文本（与用户提交内容一致）</label><input type="text" name="text" required maxlength="300" placeholder="输入需放行的名称/文案"></div>' +
            '<div class="fld"><label>备注（选填）</label><input type="text" name="note" maxlength="80" placeholder="如：社团专有名词"></div>' +
            '<div class="acts"><button type="submit" class="btn sm ok">✅ 文本加白放行</button></div>' +
          '</form>' +
        '</div>' +
        (wlRowsHtml || '<div style="font-size:12px;color:#8cb8ce;padding:4px 2px">暂无手动放行记录</div>') +
      '</div></details>';
    const statPills = Object.keys(bc).map((k) =>
      '<span class="pill" style="margin:2px 4px 2px 0">' + esc(cats[k] || k) + '：' + bc[k] + '</span>'
    ).join('');
    const testOut = window.__lastModTest || null;
    const ali = mod.aliyun || {};
    const aliToday = ali.today || {};
    const aliLogs = Array.isArray(ali.recentLogs) ? ali.recentLogs : [];
    const aliStatusPill = ali.enabled
      ? (ali.circuitOpen
        ? '<span class="pill red">熔断冷却中 ' + (ali.circuitRemainSec || 0) + 's</span>'
        : '<span class="pill green">☁️ 已启用（' + (ali.isVpc ? 'VPC 内网' : '公网') + '）</span>')
      : (ali.configured
        ? '<span class="pill gold">已配置但暂关（ALIYUN_GREEN_ENABLED=0）</span>'
        : '<span class="pill">未配置 AccessKey（仅本地词库生效）</span>');
    const aliLogRows = aliLogs.slice(0, 12).map((l) =>
      '<div style="font-size:12px;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.06);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
        '<span><span class="pill ' + (l.risk_level === 'high' ? 'red' : (l.risk_level === 'medium' ? 'gold' : 'blue')) + '">' + esc(l.risk_level) + '</span> ' +
        '<b>' + esc(l.scope) + '</b> [' + esc(l.service) + '] ' + (l.user_name ? '(' + esc(l.user_name) + ') ' : '') +
        '<code>' + esc(l.snippet || '') + '</code>' +
        (l.labels ? ' · <span style="color:#ffb3b3">' + esc(l.labels) + '</span>' : '') +
        (l.error_msg ? ' · <span style="color:#ffd180">' + esc(l.error_msg) + '</span>' : '') + '</span>' +
        '<span style="color:#8cb8ce">' + (l.latency_ms || 0) + 'ms · ' + fmtTs(l.ts) + '</span>' +
      '</div>'
    ).join('');
    const aliCardHtml =
      '<div class="card">' +
        '<div class="chead"><span>☁️ 阿里云内容安全 2.0 + AI 安全护栏（TextModerationPlus）</span>' + aliStatusPill + '</div>' +
        '<div style="font-size:12px;color:#9cc4da;margin-bottom:8px">端点：<code>' + esc(ali.endpoint || 'green-cip.cn-beijing.aliyuncs.com') + '</code> ｜ 容错策略：<b>' + (ali.failMode === 'closed' ? '严格拦截(closed)' : '降级本地兜底(open)') + '</b> ｜ 改名无风险自动秒过：<b>' + (ali.autoApproveRename ? '开启' : '关闭') + '</b> ｜ 中风险拦截：<b>' + (ali.blockMedium ? '开启' : '仅高风险') + '</b></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">' +
          '<span class="pill blue">今日云审：' + (aliToday.totalCalls || 0) + ' 次</span>' +
          '<span class="pill green">缓存命中：' + (aliToday.cacheHits || 0) + ' 次</span>' +
          '<span class="pill red">高风险拦截：' + (aliToday.blockedHigh || 0) + '</span>' +
          '<span class="pill gold">中风险拦截：' + (aliToday.blockedMedium || 0) + '</span>' +
          '<span class="pill">平均延时：' + (aliToday.avgLatencyMs || 0) + ' ms</span>' +
          '<span class="pill">异常降级：' + (aliToday.degradedErrors || 0) + '</span>' +
        '</div>' +
        (ali.lastErrorText ? '<div style="font-size:11px;color:#ffd180;margin-bottom:6px">最近异常（' + fmtTs(ali.lastErrorAt) + '）：' + esc(ali.lastErrorText) + '</div>' : '') +
        (aliLogRows ? '<div style="margin-top:8px;border:1px solid rgba(255,255,255,.08);border-radius:8px;overflow:hidden"><div style="font-size:11px;color:#8cb8ce;padding:6px 8px;background:rgba(255,255,255,.03)">最近云审拦截 / 异常记录（最多 12 条）</div>' + aliLogRows + '</div>' : '') +
      '</div>';
    const viaLabel = (via) => {
      if (via === 'homophone') return '谐音识别';
      if (via === 'homophone_mixed') return '中英混拼谐音';
      if (via === 'ascii') return '英文词边界';
      if (via === 'strict') return '名称严格库';
      return '字面匹配';
    };
    const aliTestLine = testOut && testOut.aliyun
      ? (testOut.aliyun.enabled
        ? '<br>☁️ <b>阿里云云审</b>（' + esc(testOut.aliyun.service || '') + '）：风险 <b>' + esc(testOut.aliyun.riskLevel || 'none') + '</b>' +
          (testOut.aliyun.labelText ? ' ｜ 标签：' + esc(testOut.aliyun.labelText) : '') +
          (testOut.aliyun.confidence ? '（置信 ' + testOut.aliyun.confidence + '）' : '') +
          ' ｜ 耗时 ' + (testOut.aliyun.latencyMs || 0) + 'ms' +
          (testOut.aliyun.advice ? '<br>💬 护栏代答建议：' + esc(testOut.aliyun.advice) : '') +
          (testOut.aliyun.cloudError ? '<br>⚠️ 上游异常：' + esc(testOut.aliyun.cloudError) : '')
        : '<br>☁️ <b>阿里云云审</b>：未配置 AccessKey（当前仅走本地词库）')
      : '';
    const testHtml = testOut
      ? '<div class="raw" style="margin-top:8px;border-color:' + (testOut.blocked ? 'rgba(255,107,107,.5)' : 'rgba(67,209,135,.45)') + '">' +
          (testOut.hit
            ? '🚫 <b>本地词库已拦截</b>（范围：' + esc(testOut.scope) + ' ｜ 方式：' + esc(viaLabel(testOut.hit.via)) + ' ｜ 分类：' + esc(testOut.hit.label) + ' ｜ 命中：' + esc(testOut.hit.word) + '）'
            : (testOut.blocked
              ? '🚫 <b>阿里云云审已拦截</b>（范围：' + esc(testOut.scope) + '）'
              : '✅ <b>双层审核通过</b>（范围：' + esc(testOut.scope) + '，本地与云端均未拦截）')) +
          aliTestLine +
        '</div>'
      : '';
    const customRows = customWords.map((w) =>
      '<div class="card" style="padding:10px 12px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        '<div><b>' + esc(w.word) + '</b> <span class="pill" style="margin-left:6px">' + esc(cats[w.category] || w.category) + '</span>' +
        '<span class="pill ' + (w.scope === 'strict' ? 'blue' : 'green') + '" style="margin-left:4px">' + (w.scope === 'strict' ? '仅限 ID/房间名' : '全站通用') + '</span>' +
        '<span style="font-size:11px;color:#8cb8ce;margin-left:8px">' + fmtTs(w.created) + '</span></div>' +
        '<button type="button" class="btn danger" data-mod-del="' + w.id + '">删除</button>' +
      '</div>'
    ).join('');
    const cmodW = DATA.counts || {};
    const modSubBarW = '<div class="subtab-bar">' +
      '<button type="button" class="subtab-btn active" data-modsub="words">🛡️ 人工复核与高危 (' + ((cmodW.pendingAppeals || 0) + (cmodW.pendingSevereAlerts || 0)) + '待审)</button>' +
      '<button type="button" class="subtab-btn" data-modsub="violations">📢 玩家举报 (' + (cmodW.pendingViolations || 0) + '待核实)</button>' +
    '</div>';

    app.innerHTML =
      modSubBarW +
      appealsCardHtml +
      severeCardHtml +
      whitelistDetailsHtml +
      '<details class="act-more" style="margin-bottom:10px"' + (testOut ? ' open' : '') + '><summary>🧪 在线文本检测 & 热添加敏感词（自定义 ' + customWords.length + ' 条 / 总生效 ' + (mod.totalActive || 0) + ' 条）</summary><div class="act-more-body">' +
        '<form class="card" id="mod-test-form" style="margin-bottom:10px">' +
          '<div class="chead"><span>🧪 双层审核测试</span></div>' +
          '<div class="grid">' +
            '<div class="fld" style="margin-bottom:0"><label>测试文本</label><input name="text" required placeholder="输入测试内容…" value="' + esc(window.__lastModTestText || '') + '"></div>' +
            '<div class="fld" style="margin-bottom:0"><label>检测场景</label><select name="scope"><option value="chat">聊天 / 冒泡</option><option value="id">玩家 ID / 昵称</option><option value="room">房间 / 社团名</option><option value="comment">帖子 / 留言</option><option value="llm_query">AI 提问护栏</option></select></div>' +
          '</div>' +
          '<div class="acts"><button type="submit" class="btn sm blue">立即检测</button></div>' +
          testHtml +
        '</form>' +
        '<form class="card" id="mod-add-form" style="margin-bottom:10px">' +
          '<div class="chead"><span>➕ 热添加敏感词</span></div>' +
          '<div class="fld"><label>词条（每行一个或逗号分隔）</label><textarea name="words" rows="2" required placeholder="每行一个敏感词…"></textarea></div>' +
          '<div class="grid">' +
            '<div class="fld"><label>分类</label><select name="category">' +
              '<option value="insult">侮辱与不文明</option>' +
              '<option value="leader">领导人及政治</option>' +
              '<option value="history">敏感历史人物</option>' +
              '<option value="event">敏感政治事件</option>' +
              '<option value="religion">宗教相关</option>' +
              '<option value="custom">自定义</option>' +
            '</select></div>' +
            '<div class="fld"><label>范围</label><select name="scope"><option value="all">全站通用</option><option value="strict">仅名称/ID</option></select></div>' +
          '</div>' +
          '<div class="acts"><button type="submit" class="btn sm ok">加入词库</button><button type="button" class="btn sm blue" id="btn-mod-rescan-ids">🔄 用最新词库重筛全库 ID</button></div>' +
        '</form>' +
        (customRows || '<div style="font-size:12px;color:#8cb8ce;padding:4px 2px">暂无自定义敏感词（内置 ' + (mod.builtinTotal || 0) + ' 条 + 谐音规则 ' + (mod.homophoneCount || 0) + ' 条已生效）</div>') +
      '</div></details>' +
      '<details class="act-more"><summary>☁️ 阿里云内容安全状态与拦截日志（今日 ' + (aliToday.totalCalls || 0) + ' 次）</summary><div class="act-more-body">' +
        aliCardHtml +
        '<div style="display:flex;flex-wrap:wrap">' + statPills + '</div>' +
      '</div></details>';

    app.querySelectorAll('[data-modsub]').forEach((b) => {
      b.onclick = () => { CUR_TAB = 'moderation'; window.__modSubTab = b.dataset.modsub; renderBody(); };
    });

    const tForm = document.getElementById('mod-test-form');
    if (tForm) {
      if (window.__lastModTestScope) tForm.querySelector('[name="scope"]').value = window.__lastModTestScope;
      tForm.onsubmit = async (e) => {
        e.preventDefault();
        const text = tForm.querySelector('[name="text"]').value;
        const scope = tForm.querySelector('[name="scope"]').value;
        window.__lastModTestText = text;
        window.__lastModTestScope = scope;
        try {
          window.__lastModTest = await callAction('mod_test', { text, scope });
          renderBody();
        } catch (err) { toast(err.message); }
      };
    }
    const aForm = document.getElementById('mod-add-form');
    if (aForm) {
      aForm.onsubmit = async (e) => {
        e.preventDefault();
        const words = aForm.querySelector('[name="words"]').value;
        const category = aForm.querySelector('[name="category"]').value;
        const scope = aForm.querySelector('[name="scope"]').value;
        try {
          const r = await callAction('mod_word_add', { words, category, scope });
          toast('✅ 已新增 ' + r.added + ' 个敏感词并立即全站生效（可点「用最新词库重筛全库 ID」排查存量）');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    }
    const modRescanBtn = document.getElementById('btn-mod-rescan-ids');
    if (modRescanBtn) {
      modRescanBtn.onclick = () => {
        CUR_TAB = 'users';
        window.__userSubTab = 'rescan';
        renderTabs(true);
        runFullNameRescan({ scope: 'all', useWordList: true, customPattern: '' });
      };
    }
    app.querySelectorAll('[data-sevfilter]').forEach((b) => {
      b.onclick = () => { window.__modAlertFilter = b.dataset.sevfilter; renderBody(); };
    });
    app.querySelectorAll('[data-sevalert-reset]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.sevalertReset);
        const targetUserId = Number(b.dataset.sevuid || 0);
        const uname = b.dataset.sevname || ('警报 #' + id);
        const isLinked = b.dataset.sevlinked === '1';
        const matchBy = b.dataset.sevmatch || '';
        const linkedWarn = isLinked
          ? (matchBy === 'ip'
            ? '⚠️ 注意：该账号「' + uname + '」是通过【同 IP 近期注册】关联到的（校内网可能多人共用出口 IP，请先确认）。\\n确认将其 ID 强制重置为安全默认昵称（北航同学_xxxx）并结案吗？'
            : '确认将同登录号/邮箱关联的已注册账号「' + uname + '」的 ID 强制重置为安全默认昵称（北航同学_xxxx）并结案吗？')
          : '确认将账号「' + uname + '」的 ID 强制重置为安全默认昵称（北航同学_xxxx）并结案吗？（在线名牌将立即刷新）';
        if (!confirm(linkedWarn)) return;
        b.disabled = true;
        try {
          const r = await callAction('mod_alert_handle', { id, decision: 'reset_name', targetUserId });
          toast('🧹 已重置违规 ID：' + (r.oldName || uname) + ' → ' + (r.name || '') + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-sevalert-mute]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.sevalertMute);
        const targetUserId = Number(b.dataset.sevuid || 0);
        const uname = b.dataset.sevname || ('警报 #' + id);
        const isLinked = b.dataset.sevlinked === '1';
        const matchBy = b.dataset.sevmatch || '';
        const vEl = app.querySelector('[data-sevmute-val="' + id + '"]');
        const uEl = app.querySelector('[data-sevmute-unit="' + id + '"]');
        const num = Number(vEl ? vEl.value : 0);
        const mul = Number(uEl ? uEl.value : 1);
        const muteMinutes = Math.round(num * mul);
        if (!Number.isFinite(muteMinutes) || muteMinutes < 1 || muteMinutes > 525600) {
          toast('请输入有效禁言时长（1 分钟 ～ 365 天）');
          return;
        }
        const unitTxt = mul === 1440 ? '天' : (mul === 60 ? '小时' : '分钟');
        const prefix = (isLinked && matchBy === 'ip') ? '⚠️ 注意：该账号通过【同 IP 近期注册】关联（校园网可能共用出口 IP）。\\n' : '';
        if (!confirm(prefix + '确认禁言账号「' + uname + '」' + num + ' ' + unitTxt + '并结案吗？')) return;
        b.disabled = true;
        try {
          const r = await callAction('mod_alert_handle', { id, decision: 'mute', muteMinutes, targetUserId });
          toast('🔇 已禁言账号「' + (r.userName || uname) + '」' + (r.durationLabel || (num + unitTxt)) + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : ''));
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-sevalert-ban]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.sevalertBan);
        const targetUserId = Number(b.dataset.sevuid || 0);
        const uname = b.dataset.sevname || ('警报 #' + id);
        const isLinked = b.dataset.sevlinked === '1';
        const matchBy = b.dataset.sevmatch || '';
        const prefix = (isLinked && matchBy === 'ip') ? '⚠️ 注意：该账号通过【同 IP 近期注册】关联（校园网可能共用出口 IP，请谨慎封号）。\\n' : '';
        if (!confirm(prefix + '确认永久封禁高危违规账号「' + uname + '」并立即踢下线吗？将同步向其绑定邮箱发送处罚情况说明书。')) return;
        b.disabled = true;
        try {
          const r = await callAction('mod_alert_handle', { id, decision: 'ban', targetUserId });
          toast('🚫 已封禁账号「' + (r.userName || uname) + '」并结案' + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : ''));
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-sevalert-dismiss]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.sevalertDismiss);
        b.disabled = true;
        try {
          await callAction('mod_alert_handle', { id, decision: 'dismiss' });
          toast('✅ 已标记为已读忽略');
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-apfilter]').forEach((b) => {
      b.onclick = () => { window.__modAppealFilter = b.dataset.apfilter; renderBody(); };
    });
    app.querySelectorAll('[data-ap-act]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.apId);
        const decision = b.dataset.apAct;
        const noteEl = app.querySelector('[data-ap-note="' + id + '"]');
        const note = noteEl ? noteEl.value.trim() : '';
        b.disabled = true;
        try {
          const r = await callAction('mod_appeal_handle', { id, decision, note });
          if (decision === 'approve') {
            toast('✅ 已人工通过' + (r.autoApplied ? '：' + r.autoApplied : '并加入放行白名单'));
          } else {
            toast('已驳回申诉 #' + id);
          }
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    app.querySelectorAll('[data-sevalert-approve]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.sevalertApprove);
        if (!confirm('确认人工判断该内容无风险并加入放行白名单吗？')) return;
        b.disabled = true;
        try {
          const r = await callAction('mod_alert_handle', { id, decision: 'approve' });
          toast('✅ 已人工通过' + (r.autoApplied ? '：' + r.autoApplied : '并加入放行白名单'));
          loadAll();
        } catch (err) {
          toast(err.message);
          b.disabled = false;
        }
      };
    });
    const wlImgForm = document.getElementById('mod-wl-img-form');
    if (wlImgForm) {
      wlImgForm.onsubmit = async (e) => {
        e.preventDefault();
        const fileEl = wlImgForm.querySelector('[name="imgFile"]');
        const file = fileEl && fileEl.files && fileEl.files[0];
        if (!file) { toast('请选择图片文件'); return; }
        const clubId = Number(wlImgForm.querySelector('[name="clubId"]')?.value || 0);
        const note = String(wlImgForm.querySelector('[name="note"]')?.value || '').trim();
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const r = await callAction('mod_whitelist_add', { kind: 'image', imageDataUrl: String(reader.result || ''), clubId, note });
            toast(r.warn ? ('⚠️ ' + r.warn) : ('✅ 图片已加白放行' + (r.autoApplied ? '：' + r.autoApplied : '')));
            loadAll();
          } catch (err) { toast(err.message); }
        };
        reader.readAsDataURL(file);
      };
    }
    const wlTxtForm = document.getElementById('mod-wl-txt-form');
    if (wlTxtForm) {
      wlTxtForm.onsubmit = async (e) => {
        e.preventDefault();
        const text = String(wlTxtForm.querySelector('[name="text"]')?.value || '').trim();
        const note = String(wlTxtForm.querySelector('[name="note"]')?.value || '').trim();
        if (!text) return;
        try {
          await callAction('mod_whitelist_add', { kind: 'text', text, note });
          toast('✅ 文本已加入放行白名单');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    }
    app.querySelectorAll('[data-wl-del]').forEach((b) => {
      b.onclick = async () => {
        try {
          await callAction('mod_whitelist_delete', { id: Number(b.dataset.wlDel) });
          toast('已撤销白名单放行');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    app.querySelectorAll('[data-mod-del]').forEach((b) => {
      b.onclick = async () => {
        try {
          await callAction('mod_word_delete', { id: Number(b.dataset.modDel) });
          toast('已删除自定义敏感词');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    });
    return;
  }

  if (CUR_TAB === 'published' || CUR_TAB === 'events') {
    const evSubBar = window.__evSubBarHtml || '';
    window.__evSubBarHtml = '';
    const list = DATA.publishedEvents || [];
    const editId = window.__editEvId || null;
    const createHtml = '<form class="card" id="adm-new-ev">' +
      '<div class="chead"><span>＋ 直接发布一条真实活动到地图</span></div>' +
      '<div class="grid">' +
        '<div class="fld"><label>校区</label><select name="campus"><option value="xueyuanlu">学院路校区</option><option value="shahe">沙河校区</option></select></div>' +
        '<div class="fld"><label>预设建筑</label><select name="preset">' + presetOptions('xueyuanlu', '知行北楼') + '</select></div>' +
        '<div class="fld"><label>显示建筑名 *</label><input name="venue" required value="知行北楼"></div>' +
        '<div class="fld"><label>细分场地</label><input name="subVenue" placeholder="如：晨兴剧场（知行北楼2层）"></div>' +
        '<div class="fld"><label>日期 *</label><input type="date" name="eventDate" required value="' + todayStr() + '"></div>' +
        '<div class="fld"><label>时间段</label><input name="timeRange" placeholder="14:00–15:30"></div>' +
      '</div>' +
      '<div class="fld"><label>活动名称 *</label><input name="title" required maxlength="80" placeholder="输入真实活动标题"></div>' +
      '<div class="fld"><label>活动详细内容 / 简介（选填，支持换行，最多 2000 字）</label><textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、亮点、报名方式等"></textarea></div>' +
      uploaderBoxHtml('活动海报 / 配图（选填，最多 3 张，支持多选或直接粘贴图片）') +
      '<div class="acts"><button type="submit" class="btn ok">立即发布上线</button></div></form>';

    const rowsHtml = list.map((ev) => {
      const isEditing = editId === ev.id;
      const evImgUrls = (ev.imageUrls && ev.imageUrls.length) ? ev.imageUrls : (ev.posterUrl ? [ev.posterUrl] : []);
      if (isEditing) {
        const cp = ev.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
        return '<form class="card hl" data-ev-edit="' + ev.id + '">' +
          '<div class="chead"><span>✏️ 编辑已上线活动 #' + ev.id + '</span><button type="button" class="btn" data-cancel-edit="1">取消</button></div>' +
          '<div class="grid">' +
            '<div class="fld"><label>校区</label><select name="campus"><option value="xueyuanlu"' + (cp==='xueyuanlu'?' selected':'') + '>学院路校区</option><option value="shahe"' + (cp==='shahe'?' selected':'') + '>沙河校区</option></select></div>' +
            '<div class="fld"><label>预设建筑（自动带坐标）</label><select name="preset">' + presetOptions(cp, ev.venue) + '</select></div>' +
            '<div class="fld"><label>显示建筑名 *</label><input name="venue" required maxlength="60" value="' + esc(ev.venue) + '"></div>' +
            '<div class="fld"><label>细分场地</label><input name="subVenue" maxlength="60" value="' + esc(ev.subVenue || '') + '" placeholder="如：晨兴剧场（知行北楼2层）"></div>' +
            '<div class="fld"><label>日期 *</label><input type="date" name="eventDate" required value="' + esc(ev.eventDate || todayStr()) + '"></div>' +
            '<div class="fld"><label>时间段</label><input name="timeRange" maxlength="40" value="' + esc(ev.timeRange || '') + '" placeholder="14:00–15:30"></div>' +
          '</div>' +
          '<div class="fld"><label>活动名称 *</label><input name="title" required maxlength="80" value="' + esc(ev.title) + '"></div>' +
          '<div class="fld"><label>活动详细内容 / 简介（支持换行，最多 2000 字）</label><textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、亮点、报名方式等">' + esc(ev.description || '') + '</textarea></div>' +
          uploaderBoxHtml('活动海报 / 配图（可删除旧图或继续上传，最多共 3 张）') +
          '<div class="acts">' +
            '<button type="button" class="btn" data-cancel-edit="1">取消</button>' +
            '<button type="submit" class="btn ok">💾 保存修改</button>' +
          '</div></form>';
      }
      const thumbsHtml = evImgUrls.length
        ? '<div class="ev-pub-thumbs">' + evImgUrls.map((u, idx) => '<img src="' + esc(u) + '" alt="活动配图' + (idx + 1) + '">').join('') + '</div>'
        : '';
      const descHtml = ev.description ? '<div class="ev-desc-view">' + esc(ev.description) + '</div>' : '';
      return '<div class="card"><div class="chead"><span>' + esc(ev.title) + '</span>' +
        '<div class="ev-head-btns">' +
          '<button type="button" class="btn blue" data-edit-ev="' + ev.id + '">✏️ 编辑</button>' +
          '<button type="button" class="btn danger" data-dev="' + ev.id + '">下架</button>' +
        '</div></div>' +
        '<div style="font-size:12.5px;color:#9cc4da">' + (ev.campus === 'shahe' ? '【沙河校区】' : '【学院路】') + esc(ev.venue) + (ev.subVenue ? ' · ' + esc(ev.subVenue) : '') + ' ｜ ' + esc(ev.eventDate) + ' ' + esc(ev.timeRange) +
        (evImgUrls.length ? ' ｜ 📷 ' + evImgUrls.length + '张图' : '') + '</div>' +
        descHtml + thumbsHtml + '</div>';
    }).join('');
    app.innerHTML = evSubBar + createHtml + (rowsHtml || '<div class="empty">暂无已上线活动</div>');
    app.querySelectorAll('[data-evsub]').forEach((b) => { b.onclick = () => { window.__evSubTab = b.dataset.evsub; renderBody(); }; });

    const nf = document.getElementById('adm-new-ev');
    const cpS = nf.querySelector('[name="campus"]'), preS = nf.querySelector('[name="preset"]'), vnI = nf.querySelector('[name="venue"]');
    const newUpCtrl = bindImageUploader(nf.querySelector('.up-box'), { max: 3 });
    cpS.onchange = () => { preS.innerHTML = presetOptions(cpS.value, cpS.value === 'shahe' ? '沙河校区' : '知行北楼'); vnI.value = cpS.value === 'shahe' ? '沙河校区' : '知行北楼'; };
    preS.onchange = () => { const p = PRESETS.find((x) => x.id === preS.value); if (p) vnI.value = p.venue; };
    nf.onsubmit = async (e) => {
      e.preventDefault();
      const campus = cpS.value, venue = vnI.value.trim();
      const preset = PRESETS.find((x) => x.id === preS.value) || PRESETS.find((x) => x.campus === campus && venue.includes(x.venue));
      const posterImages = newUpCtrl.getState().newImages;
      try {
        await callAction('event_create', {
          campus, venue, subVenue: nf.querySelector('[name="subVenue"]').value.trim(),
          lx: preset ? preset.lx : null, lz: preset ? preset.lz : null, tpKey: preset ? preset.tpKey : null,
          title: nf.querySelector('[name="title"]').value.trim(),
          eventDate: nf.querySelector('[name="eventDate"]').value.trim(),
          timeRange: nf.querySelector('[name="timeRange"]').value.trim(),
          description: nf.querySelector('[name="description"]').value.trim(),
          posterImages,
        });
        toast('✅ 活动已发布到校园地图');
        loadAll();
      } catch (err) { toast(err.message); }
    };

    app.querySelectorAll('.ev-pub-thumbs img').forEach((im) => { im.onclick = () => openLb(im.src); });
    app.querySelectorAll('[data-edit-ev]').forEach((b) => {
      b.onclick = () => { window.__editEvId = Number(b.dataset.editEv); renderBody(); };
    });
    app.querySelectorAll('[data-cancel-edit]').forEach((b) => {
      b.onclick = () => { window.__editEvId = null; renderBody(); };
    });
    const ef = app.querySelector('form[data-ev-edit]');
    if (ef) {
      const evId = Number(ef.dataset.evEdit);
      const evObj = list.find((x) => x.id === evId);
      const eCp = ef.querySelector('[name="campus"]'), ePre = ef.querySelector('[name="preset"]'), eVn = ef.querySelector('[name="venue"]');
      const initKeep = (evObj && Array.isArray(evObj.images) && evObj.images.length)
        ? evObj.images.map((fname, idx) => ({ name: fname, url: (evObj.imageUrls && evObj.imageUrls[idx]) || ('/api/event-media/' + fname) }))
        : [];
      const editUpCtrl = bindImageUploader(ef.querySelector('.up-box'), { initialKeep: initKeep, max: 3 });
      eCp.onchange = () => {
        ePre.innerHTML = presetOptions(eCp.value, eCp.value === 'shahe' ? '沙河校区' : eVn.value);
        if (eCp.value === 'shahe') eVn.value = '沙河校区';
        else if (eVn.value === '沙河校区') eVn.value = '知行北楼';
      };
      ePre.onchange = () => { const p = PRESETS.find((x) => x.id === ePre.value); if (p) eVn.value = p.venue; };
      ef.onsubmit = async (e) => {
        e.preventDefault();
        const campus = eCp.value, venue = eVn.value.trim();
        const preset = PRESETS.find((x) => x.id === ePre.value) || PRESETS.find((x) => x.campus === campus && (venue.includes(x.venue) || x.venue === venue));
        const st = editUpCtrl.getState();
        const payload = {
          id: evId,
          campus,
          venue,
          subVenue: ef.querySelector('[name="subVenue"]').value.trim(),
          title: ef.querySelector('[name="title"]').value.trim(),
          eventDate: ef.querySelector('[name="eventDate"]').value.trim(),
          timeRange: ef.querySelector('[name="timeRange"]').value.trim(),
          description: ef.querySelector('[name="description"]').value.trim(),
          keepImages: st.keepImages,
          newImages: st.newImages,
        };
        if (campus === 'shahe') {
          payload.lx = null; payload.lz = null; payload.tpKey = null;
        } else if (preset) {
          payload.lx = preset.lx; payload.lz = preset.lz; payload.tpKey = preset.tpKey;
        }
        try {
          await callAction('event_update', payload);
          window.__editEvId = null;
          toast('✅ 活动内容与配图已保存');
          loadAll();
        } catch (err) { toast(err.message); }
      };
    }

    app.querySelectorAll('[data-dev]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('确认下架删除这条活动吗？')) return;
        try {
          await callAction('event_delete', { id: Number(b.dataset.dev) });
          if (window.__editEvId === Number(b.dataset.dev)) window.__editEvId = null;
          toast('已下架活动');
          loadAll();
        } catch (e) { toast(e.message); }
      };
    });
    return;
  }

  if (CUR_TAB === 'community') {
    if (!VC_DATA && !VC_LOADING) {
      loadCommunityAdmin(null, false);
    }
    const vd = VC_DATA || { counts: {}, clubs: [], messages: [], guestbook: [], docs: [], virtualHumans: [] };
    const cnt = vd.counts || {};
    const subTabs = [
      ['clubs', '🏛️ 社团 (' + (cnt.clubs || 0) + ')'],
      ['messages', '💬 频道消息 (' + (cnt.messages || 0) + ')'],
      ['guestbook', '📝 留言簿 (' + (cnt.guestbook || 0) + ')'],
      ['docs', '📚 书架文档 (' + (cnt.docs || 0) + ')'],
      ['vh', '🤖 虚拟人 (' + (cnt.virtualHumans || 0) + ')'],
    ];
    let listHtml = '';
    if (VC_LOADING && !VC_DATA) {
      listHtml = '<div class="empty">正在读取虚拟社区监管数据…</div>';
    } else if (VC_SUBTAB === 'clubs') {
      const rows = vd.clubs || [];
      listHtml = rows.length ? rows.map((c) =>
        '<div class="card">' +
          '<div class="chead"><span>' + esc(c.icon || '🏛️') + ' <b>' + esc(c.name) + '</b> <span class="pill">#' + c.id + '</span>' +
          ' <span class="pill">' + (c.searchable ? '公开可搜' : '私密') + '</span>' +
          ' <span class="pill">成员 ' + c.memberCount + '</span></span>' +
          '<span style="font-size:12px;color:#8ec5e0">社长：' + esc(c.ownerName) + (c.ownerGid ? ' · GID ' + esc(c.ownerGid) : '') + (c.ownerBanned ? ' <b style="color:#ff8a8a">[已封]</b>' : '') + '</span></div>' +
          (c.tagline ? '<div style="font-size:12.5px;color:#cde7f5;margin:4px 0">标语：' + esc(c.tagline) + '</div>' : '') +
          (c.description ? '<div style="font-size:12px;color:#9fc5da;margin:4px 0">' + esc(c.description) + '</div>' : '') +
          '<div class="acts">' +
            '<button type="button" class="btn sm danger" data-vc-dissolve="' + c.id + '" data-vc-title="' + esc(c.name) + '">🗑️ 解散违规社团并通知社长</button>' +
            '<button type="button" class="btn sm" data-vc-mute="' + c.ownerId + '" data-vc-uname="' + esc(c.ownerName) + '">🔇 禁言社长 24h</button>' +
            '<button type="button" class="btn sm danger" data-vc-ban="' + c.ownerId + '" data-vc-uname="' + esc(c.ownerName) + '">🚫 封禁社长</button>' +
          '</div>' +
        '</div>'
      ).join('') : '<div class="empty">暂无匹配的社团</div>';
    } else if (VC_SUBTAB === 'messages') {
      const rows = vd.messages || [];
      listHtml = rows.length ? rows.map((m) =>
        '<div class="card">' +
          '<div class="chead"><span><b>' + esc(m.userName) + '</b>' + (m.userGid ? ' · GID ' + esc(m.userGid) : '') +
          (m.userBanned ? ' <b style="color:#ff8a8a">[已封]</b>' : '') +
          ' <span class="pill">' + esc(m.clubName) + ' / ' + esc(m.channelName) + '</span></span>' +
          '<span style="font-size:11.5px;color:#8ec5e0">' + fmtTs(m.created) + '</span></div>' +
          '<div style="font-size:13px;color:#eef9ff;margin:6px 0;white-space:pre-wrap;word-break:break-word">' + esc(m.content) + '</div>' +
          '<div class="acts">' +
            '<button type="button" class="btn sm danger" data-vc-delmsg="' + m.id + '">🗑️ 删除消息并发邮件说明</button>' +
            '<button type="button" class="btn sm" data-vc-mute="' + m.userId + '" data-vc-uname="' + esc(m.userName) + '">🔇 禁言 24h</button>' +
            '<button type="button" class="btn sm danger" data-vc-ban="' + m.userId + '" data-vc-uname="' + esc(m.userName) + '">🚫 永久封禁</button>' +
          '</div>' +
        '</div>'
      ).join('') : '<div class="empty">暂无匹配的频道消息</div>';
    } else if (VC_SUBTAB === 'guestbook') {
      const rows = vd.guestbook || [];
      listHtml = rows.length ? rows.map((g) =>
        '<div class="card">' +
          '<div class="chead"><span><b>' + esc(g.userName) + '</b> <span class="pill">' + esc(g.clubName) + (g.roomId ? ' · 小屋#' + g.roomId : ' · 大厅') + '</span></span>' +
          '<span style="font-size:11.5px;color:#8ec5e0">' + fmtTs(g.created) + '</span></div>' +
          '<div style="font-size:13px;color:#eef9ff;margin:6px 0;white-space:pre-wrap;word-break:break-word">' + esc(g.content) + '</div>' +
          '<div class="acts">' +
            '<button type="button" class="btn sm danger" data-vc-delgb="' + g.id + '">🗑️ 删除留言并发邮件说明</button>' +
            '<button type="button" class="btn sm" data-vc-mute="' + g.userId + '" data-vc-uname="' + esc(g.userName) + '">🔇 禁言 24h</button>' +
            '<button type="button" class="btn sm danger" data-vc-ban="' + g.userId + '" data-vc-uname="' + esc(g.userName) + '">🚫 永久封禁</button>' +
          '</div>' +
        '</div>'
      ).join('') : '<div class="empty">暂无匹配的社团留言</div>';
    } else if (VC_SUBTAB === 'docs') {
      const rows = vd.docs || [];
      listHtml = rows.length ? rows.map((d) =>
        '<div class="card">' +
          '<div class="chead"><span><b>' + esc(d.title) + '</b> <span class="pill">' + esc(d.clubName) + ' · ' + esc(d.category) + '</span></span>' +
          '<span style="font-size:11.5px;color:#8ec5e0">作者：' + esc(d.authorName) + ' · ' + fmtTs(d.updated) + '</span></div>' +
          '<div style="font-size:12.5px;color:#cde7f5;margin:6px 0;white-space:pre-wrap;word-break:break-word">' + esc(d.content) + '</div>' +
          '<div class="acts">' +
            '<button type="button" class="btn sm danger" data-vc-deldoc="' + d.id + '" data-vc-title="' + esc(d.title) + '">🗑️ 删除文档并发邮件说明</button>' +
            '<button type="button" class="btn sm" data-vc-mute="' + d.authorId + '" data-vc-uname="' + esc(d.authorName) + '">🔇 禁言作者 24h</button>' +
            '<button type="button" class="btn sm danger" data-vc-ban="' + d.authorId + '" data-vc-uname="' + esc(d.authorName) + '">🚫 封禁作者</button>' +
          '</div>' +
        '</div>'
      ).join('') : '<div class="empty">暂无匹配的书架文档</div>';
    } else {
      const rows = vd.virtualHumans || [];
      listHtml = rows.length ? rows.map((v) =>
        '<div class="card">' +
          '<div class="chead"><span>🤖 <b>' + esc(v.displayName) + '</b>' + (v.title ? ' · ' + esc(v.title) : '') +
          ' <span class="pill ' + (v.enabled ? 'green' : '') + '">' + (v.enabled ? (v.plazaRoam ? '广场漫游中' : '已启用') : '已下架') + '</span></span>' +
          '<span style="font-size:11.5px;color:#8ec5e0">主人：' + esc(v.ownerName) + (v.ownerGid ? ' · GID ' + esc(v.ownerGid) : '') + '</span></div>' +
          (v.plazaSlogan ? '<div style="font-size:12.5px;color:#ffe08a;margin:4px 0">广场宣言：' + esc(v.plazaSlogan) + '</div>' : '') +
          (v.background ? '<div style="font-size:12px;color:#cde7f5;margin:4px 0">背景设定：' + esc(v.background) + '</div>' : '') +
          (v.greeting ? '<div style="font-size:12px;color:#9fc5da;margin:4px 0">打招呼：' + esc(v.greeting) + '</div>' : '') +
          '<div class="acts">' +
            '<button type="button" class="btn sm danger" data-vc-resetvh="' + v.userId + '" data-vc-uname="' + esc(v.ownerName) + '">🧹 下架并清空设定（发邮件说明）</button>' +
            '<button type="button" class="btn sm" data-vc-mute="' + v.userId + '" data-vc-uname="' + esc(v.ownerName) + '">🔇 禁言主人 24h</button>' +
            '<button type="button" class="btn sm danger" data-vc-ban="' + v.userId + '" data-vc-uname="' + esc(v.ownerName) + '">🚫 封禁主人</button>' +
          '</div>' +
        '</div>'
      ).join('') : '<div class="empty">暂无匹配的虚拟人</div>';
    }

    app.innerHTML =
      '<div class="card" style="padding:12px">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:10px">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            subTabs.map(([id, lbl]) => '<button type="button" class="btn sm ' + (VC_SUBTAB === id ? 'blue' : '') + '" data-vc-sub="' + id + '">' + lbl + '</button>').join('') +
          '</div>' +
          '<div style="display:flex;gap:6px;align-items:center">' +
            '<input id="vc-search-inp" type="text" placeholder="搜索社团/消息/留言/文档/虚拟人/作者…" value="' + esc(VC_Q) + '" style="width:240px">' +
            '<button type="button" class="btn sm" id="vc-refresh-btn">刷新</button>' +
          '</div>' +
        '</div>' +
        '<div style="font-size:12px;color:#8ec5e0">💡 所有删除、下架、解散、禁言及封禁操作均记入管理员审计日志，并自动向当事人绑定邮箱发送《违规情况说明与处罚通知书》。</div>' +
      '</div>' + listHtml;

    app.querySelectorAll('[data-vc-sub]').forEach((b) => {
      b.onclick = () => { VC_SUBTAB = b.dataset.vcSub; renderBody(); };
    });
    const vcInp = document.getElementById('vc-search-inp');
    if (vcInp) bindImeSearch(vcInp, (val) => { loadCommunityAdmin({ q: val }, false); }, 280);
    const vcRef = document.getElementById('vc-refresh-btn');
    if (vcRef) vcRef.onclick = () => loadCommunityAdmin(null, false);

    app.querySelectorAll('[data-vc-dissolve]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.vcDissolve);
        const title = b.dataset.vcTitle || ('#' + id);
        const reason = prompt('请输入解散违规社团「' + title + '」的原因（将写入处罚邮件说明书）：', '社团内容违反校园社区管理规范');
        if (reason === null) return;
        try {
          const r = await callAction('vc_dissolve_club', { id, reason });
          toast('🗑️ 已解散社团「' + title + '」' + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-delmsg]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.vcDelmsg);
        const reason = prompt('确认删除该违规社区消息？可填写违规说明（将写入处罚邮件）：', '在虚拟社区频道发布违规内容');
        if (reason === null) return;
        try {
          const r = await callAction('vc_delete_message', { id, reason });
          toast('🗑️ 已删除消息' + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-delgb]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.vcDelgb);
        const reason = prompt('确认删除该违规社团留言？可填写违规说明：', '在社团留言簿发布违规内容');
        if (reason === null) return;
        try {
          const r = await callAction('vc_delete_guestbook', { id, reason });
          toast('🗑️ 已删除留言' + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-deldoc]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.dataset.vcDeldoc);
        const title = b.dataset.vcTitle || ('#' + id);
        const reason = prompt('确认删除违规书架文档「' + title + '」？可填写违规说明：', '发布的社团书架文档违反社区内容安全规范');
        if (reason === null) return;
        try {
          const r = await callAction('vc_delete_doc', { id, reason });
          toast('🗑️ 已删除文档' + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-resetvh]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.vcResetvh);
        const uname = b.dataset.vcUname || ('UID ' + userId);
        const reason = prompt('确认下架并清空「' + uname + '」的虚拟人设定？可填写违规说明：', '虚拟人设定或宣言违反校园社区规范');
        if (reason === null) return;
        try {
          const r = await callAction('vc_reset_vh', { userId, reason });
          toast('🧹 已下架并重置虚拟人' + (r.penaltyMailQueued ? '（已发邮箱通知书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-mute]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.vcMute);
        const uname = b.dataset.vcUname || ('UID ' + userId);
        const reason = prompt('确认禁言「' + uname + '」24 小时？可填写禁言原因（将发邮箱说明书）：', '在虚拟社区发布违规内容');
        if (reason === null) return;
        try {
          const r = await callAction('user_set_mute', { userId, muteMinutes: 1440, reason });
          toast('🔇 已禁言「' + uname + '」24 小时' + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    app.querySelectorAll('[data-vc-ban]').forEach((b) => {
      b.onclick = async () => {
        const userId = Number(b.dataset.vcBan);
        const uname = b.dataset.vcUname || ('UID ' + userId);
        const reason = prompt('确认永久封禁账号「' + uname + '」并踢下线？请输入封禁原因（将写入邮箱情况说明书）：', '在虚拟社区严重违规，经管理员核查封禁账号');
        if (reason === null) return;
        try {
          const r = await callAction('user_set_banned', { userId, banned: true, reason });
          toast('🚫 已封禁账号「' + uname + '」' + (r.penaltyMailQueued ? '（已发邮箱处罚说明书）' : ''));
          loadCommunityAdmin(null, false);
        } catch (e) { toast(e.message); }
      };
    });
    return;
  }
}

document.getElementById('btn-refresh').onclick = () => loadAll();
loadAll();
</script>
</body>
</html>`;
  }

  async function handle(req, res, pathname, me, url) {
    const m = req.method;

    // 0) 校园 NPC 区域对话公开下发接口（飞书多维表格实时优先 + 本地词库兜底）
    if (pathname === '/api/npcs/dialogues' && m === 'GET') {
      const data = await npcApi.getPublicDialogueMap();
      return json(res, 200, data), true;
    }

    // 0.1) 飞书多维表格 NPC 导入 CSV 模板下载（带有效签名或管理员身份）
    if (pathname === '/api/feishu/npc-template.csv' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_npc_csv', denyMsg: '无权限下载模板' })) return true;
      const csv = Buffer.from(npcApi.buildFeishuCsvTemplate(), 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="buaa-npc-dialogues-feishu.csv"',
        'Content-Length': csv.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(csv);
      return true;
    }

    // 0.2) 玩家提交校园 BUG 反馈（支持文字 + 最多 3 张截图，登录/访客皆可用，入库并实时推飞书工作台卡片）
    if (pathname === '/api/bug-report' && m === 'POST') {
      const ip = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');
      if (bugSubmitLimited(ip, !me)) return fail(res, 429, !me ? '访客提交太频繁啦，请登录后再试或稍等几分钟' : '提交太频繁啦，请过几分钟再试'), true;
      const b = await readBody(req, 6 * 1024 * 1024);
      const rawCat = cleanText(b.category || '其他', 24);
      const category = BUG_CATEGORIES.has(rawCat) ? rawCat : '其他';
      const content = cleanText(b.content || '', 1500);
      const contact = cleanText(b.contact || '', 80);
      if (content.length < 4) return fail(res, 400, category === '提交建议' ? '请至少填写 4 个字的建议内容' : '请至少填写 4 个字的 BUG 描述'), true;
      const rawMetaCheck = (b.meta && typeof b.meta === 'object') ? b.meta : {};
      const diagTexts = [];
      if (Array.isArray(rawMetaCheck.jsErrors)) {
        for (const it of rawMetaCheck.jsErrors.slice(-15)) {
          if (it && typeof it === 'object') {
            if (it.msg) diagTexts.push(String(it.msg).slice(0, 260));
            if (it.stack) diagTexts.push(String(it.stack).slice(0, 400));
          }
        }
      }
      if (Array.isArray(rawMetaCheck.apiFails)) {
        for (const it of rawMetaCheck.apiFails.slice(-10)) {
          if (it && typeof it === 'object' && it.err) diagTexts.push(String(it.err).slice(0, 200));
        }
      }
      const bugAtk = detectAttackInFields([
        { subject: 'BUG/建议内容', text: content, mode: 'strict' },
        { subject: '联系方式', text: contact, mode: 'strict' },
        { subject: '所在区域', text: String(rawMetaCheck.zone || ''), mode: 'strict' },
        { subject: '社团名称', text: String(rawMetaCheck.communityState?.clubName || ''), mode: 'strict' },
        { subject: '诊断信息', text: diagTexts.join('\n'), mode: 'diagnostic' },
        { subject: '客户端 UA', text: String(rawMetaCheck.ua || ''), mode: 'diagnostic' },
      ]);
      if (bugAtk) {
        notifySecurityAlert({
          kind: 'bug_attack_payload',
          title: `🚨 BUG/建议提交拦截到攻击载荷（${bugAtk.label}）`,
          severity: 'red',
          ip,
          userId: me?.id || 0,
          userName: me?.name || '访客',
          target: `/api/bug-report · ${bugAtk.subject}`,
          detail: `命中特征「${bugAtk.label}」（片段：${bugAtk.sample}），已阻断入库与 AI 队列派发`,
        });
        return fail(res, 400, `提交内容包含不安全字符或疑似攻击特征（${bugAtk.label}），已被安全防线拦截`), true;
      }
      if (typeof moderateText === 'function') {
        const bugMod = await moderateText(content, 'comment', { subject: '反馈描述', userId: me?.id || 0, userName: me?.name || '', skipMuteCheck: true });
        if (bugMod && bugMod.blocked) return fail(res, 400, bugMod.error || '描述中包含敏感词，请修改后再提交'), true;
      } else if (badWord && badWord(content)) {
        return fail(res, 400, '描述中包含敏感词，请修改后再提交'), true;
      }

      const rawImgs = Array.isArray(b.images) ? b.images.slice(0, 3) : [];
      const savedImgs = [];
      for (const raw of rawImgs) {
        if (!raw) continue;
        if (typeof moderateImage === 'function') {
          const imgMod = await moderateImage(raw, { subject: 'BUG反馈截图', userId: me?.id || 0, userName: me?.name || '' });
          if (imgMod && imgMod.blocked) {
            removeBugImageFiles(savedImgs.map((x) => x.fname));
            return fail(res, 400, imgMod.error || '上传的截图未通过图片内容安全审核，请更换后重试'), true;
          }
        }
        const saved = saveBugImage(raw);
        if (!saved) {
          removeBugImageFiles(savedImgs.map((x) => x.fname));
          return fail(res, 400, '截图格式仅支持 JPG / PNG / WebP 且单张不超过 1.6MB'), true;
        }
        savedImgs.push(saved);
      }

      const rawMeta = (b.meta && typeof b.meta === 'object') ? b.meta : {};
      const safeJsErrors = (Array.isArray(rawMeta.jsErrors) ? rawMeta.jsErrors.slice(-15) : []).map((it) => {
        if (!it || typeof it !== 'object') return null;
        const msg = cleanText(it.msg || '', 220);
        if (!msg) return null;
        return {
          t: Number(it.t) || 0,
          kind: it.kind === 'rejection' ? 'rejection' : 'error',
          msg,
          src: cleanText(String(it.src || '').split('?')[0], 120),
          line: Number(it.line) || 0,
          col: Number(it.col) || 0,
          cnt: Math.max(1, Math.min(999, Number(it.cnt) || 1)),
          stack: cleanText(it.stack || '', 360),
        };
      }).filter(Boolean);
      const safeApiFails = (Array.isArray(rawMeta.apiFails) ? rawMeta.apiFails.slice(-10) : []).map((it) => {
        if (!it || typeof it !== 'object') return null;
        const p = cleanText(String(it.path || '').split('?')[0], 120);
        if (!p || !p.startsWith('/api/')) return null;
        return {
          t: Number(it.t) || 0,
          method: cleanText(it.method || 'GET', 8).toUpperCase(),
          path: p,
          status: Number(it.status) || 0,
          err: cleanText(it.err || '', 160),
        };
      }).filter(Boolean);
      const rawComm = (rawMeta.communityState && typeof rawMeta.communityState === 'object') ? rawMeta.communityState : null;
      const safeCommunityState = rawComm ? {
        view: cleanText(rawComm.view || '', 24),
        clubId: Number(rawComm.clubId) || 0,
        clubName: cleanText(rawComm.clubName || '', 32),
        spaceMode: cleanText(rawComm.spaceMode || '', 16),
        editing: !!rawComm.editing,
      } : null;
      const safeOpenUi = (Array.isArray(rawMeta.openUi) ? rawMeta.openUi.slice(0, 10) : [])
        .map((x) => cleanText(x, 24)).filter(Boolean);
      const posYNum = Number(rawMeta.posY);
      const dprNum = Number(rawMeta.dpr);
      let accSubmit = { loggedIn: false, role: 'guest', vstatus: 'guest', nameVerified: false, emailBound: false };
      if (me && me.id) {
        let uRow = null;
        try {
          uRow = db.prepare('SELECT role, vstatus, name_verified, email FROM users WHERE id = ?').get(me.id);
        } catch {}
        accSubmit = {
          loggedIn: true,
          role: String(uRow?.role || me.role || 'user'),
          vstatus: String(uRow?.vstatus || me.vstatus || 'none'),
          nameVerified: !!(uRow ? uRow.name_verified : me.name_verified),
          emailBound: !!(uRow ? uRow.email : me.email),
        };
      }
      const safeMeta = {
        zone: cleanText(rawMeta.zone || '', 60),
        pos: cleanText(rawMeta.pos || '', 48),
        posY: Number.isFinite(posYNum) ? Number(posYNum.toFixed(2)) : null,
        viewport: cleanText(rawMeta.viewport || '', 32),
        dpr: Number.isFinite(dprNum) && dprNum > 0 && dprNum <= 8 ? Number(dprNum.toFixed(2)) : null,
        device: cleanText(rawMeta.device || '', 16),
        orientation: rawMeta.orientation === 'portrait' ? 'portrait' : (rawMeta.orientation === 'landscape' ? 'landscape' : ''),
        quality: cleanText(rawMeta.quality || '', 24),
        viewMode: cleanText(rawMeta.viewMode || '', 24),
        projection: cleanText(rawMeta.projection || '', 24),
        lang: cleanText(rawMeta.lang || '', 12),
        appVersion: cleanText(rawMeta.appVersion || '', 24),
        bundleHash: cleanText(rawMeta.bundleHash || '', 48),
        sceneMode: cleanText(rawMeta.sceneMode || '', 20),
        communityState: safeCommunityState,
        vehicle: cleanText(rawMeta.vehicle || '', 24),
        action: cleanText(rawMeta.action || '', 24),
        openUi: safeOpenUi,
        wsOnline: rawMeta.wsOnline === undefined ? undefined : !!rawMeta.wsOnline,
        ua: cleanText(rawMeta.ua || String(req.headers['user-agent'] || ''), 160),
        jsErrors: safeJsErrors,
        apiFails: safeApiFails,
        accountAtSubmit: accSubmit,
      };

      const now = Date.now();
      const submitterName = me ? String(me.name || '同学') : (contact ? cleanText(contact, 24) : '访客');
      const submitterGid = me ? String(me.gid || '') : '';
      const fnames = savedImgs.map((x) => x.fname);
      const receiptToken = crypto.randomBytes(12).toString('hex');
      const ret = Q.addBug.run(
        me ? me.id : null,
        submitterName,
        submitterGid,
        contact,
        category,
        content,
        JSON.stringify(fnames),
        JSON.stringify(safeMeta),
        String(ip || '').slice(0, 64),
        receiptToken,
        now,
        now,
      );
      const bugId = Number(ret.lastInsertRowid);
      if (category !== '提交建议') {
        try {
          bugAiQueue.onNewBugSubmitted(bugId);
        } catch {}
      }
      try {
        const deps = getDeps();
        if (deps && deps.recordAnalyticsFeature) deps.recordAnalyticsFeature('bug_report', { userId: me ? me.id : 0, ip, ua: String(req.headers['user-agent'] || '') });
      } catch {}
      void notifyBugReport({
        id: bugId,
        submitterName,
        submitterGid,
        contact,
        category,
        content,
        imageCount: fnames.length,
        meta: safeMeta,
      }, savedImgs);
      const savedRow = Q.bugById.get(bugId);
      return json(res, 200, {
        ok: true,
        id: bugId,
        receiptToken,
        imageCount: fnames.length,
        record: savedRow ? formatUserBugReport(savedRow, me ? '' : receiptToken) : null,
      }), true;
    }

    // 0.2b) 玩家查询自己提交过的 BUG 记录与官方回复（已登录按 user_id；访客凭本地回执 token 安全校验，绝不泄露他人记录与内部备注）
    if (pathname === '/api/bug-report/mine' && (m === 'POST' || m === 'GET')) {
      const b = m === 'POST' ? await readBody(req, 16 * 1024).catch(() => ({})) : {};
      const { rows, receiptById } = collectOwnedBugRows(me, b.receipts);
      const list = rows.map((row) => {
        const isOwner = Boolean(me && me.id && row.user_id === me.id);
        return formatUserBugReport(row, isOwner ? '' : (receiptById.get(row.id) || ''));
      });
      const unreadCount = list.filter((x) => x.hasUnreadReply).length;
      return json(res, 200, { ok: true, list, unreadCount }), true;
    }

    // 0.2c) 玩家打开「我的提交记录」后标记官方回复已读，清除未读红点
    if (pathname === '/api/bug-report/read' && m === 'POST') {
      const b = await readBody(req, 16 * 1024).catch(() => ({}));
      const { rows } = collectOwnedBugRows(me, b.receipts);
      const filterIds = Array.isArray(b.ids) && b.ids.length ? new Set(b.ids.map(Number)) : null;
      const now = Date.now();
      for (const row of rows) {
        if (filterIds && !filterIds.has(row.id)) continue;
        if (Number(row.replied_at || 0) > Number(row.reply_read_at || 0)) {
          Q.markBugReplyRead.run(now, row.id);
        }
      }
      return json(res, 200, { ok: true, unreadCount: 0 }), true;
    }

    // 0.2e) 玩家提交违规举报（违规发言 / 违规 ID / 游戏内作弊 → 入后台审核 → 核实属实且为首位执法者奖励 +1 金点）
    if (pathname === '/api/violation-report' && m === 'POST') {
      if (!me || !me.id) return fail(res, 401, '请先登录后再提交违规举报'), true;
      const ip = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');
      if (bugSubmitLimited(ip, false)) return fail(res, 429, '提交太频繁啦，请过几分钟再试'), true;
      const b = await readBody(req, 4 * 1024 * 1024);
      const rawCat = String(b.category || 'chat').trim();
      const category = ['chat', 'bad_id', 'cheat'].includes(rawCat) ? rawCat : 'chat';
      const targetName = cleanText(b.targetName || '', 40);
      const evidence = cleanText(b.evidence || '', 1200);
      const campus = ['xueyuanlu', 'shahe', 'hangzhou'].includes(String(b.campus || '')) ? String(b.campus) : 'xueyuanlu';
      if (!targetName || targetName.length < 1) return fail(res, 400, '请填写被举报玩家的 ID（昵称）'), true;
      if (evidence.length < 4) return fail(res, 400, '请至少填写 4 个字的违规内容或情况说明'), true;
      const vrAtk = detectAttackInFields([
        { subject: '被举报ID', text: targetName, mode: 'strict' },
        { subject: '举报说明', text: evidence, mode: 'strict' },
      ]);
      if (vrAtk) {
        notifySecurityAlert({
          kind: 'report_attack_payload',
          title: `🚨 违规举报入口拦截到攻击载荷（${vrAtk.label}）`,
          severity: 'red',
          ip,
          userId: me?.id || 0,
          userName: me?.name || '',
          target: `/api/violation-report · ${vrAtk.subject}`,
          detail: `命中特征「${vrAtk.label}」（片段：${vrAtk.sample}），已拒绝提交`,
        });
        return fail(res, 400, `提交内容包含不安全字符或疑似攻击特征（${vrAtk.label}），已被安全防线拦截`), true;
      }

      const deps = getDeps();
      const targetUser = (deps && deps.findUserByTarget) ? deps.findUserByTarget(targetName) : null;
      if (targetUser && targetUser.id === me.id) return fail(res, 400, '不能举报自己哦'), true;

      const rawImgs = Array.isArray(b.images) ? b.images.slice(0, 2) : [];
      const savedImgs = [];
      for (const raw of rawImgs) {
        if (!raw) continue;
        if (typeof moderateImage === 'function') {
          const imgMod = await moderateImage(raw, { subject: '违规举报截图', userId: me?.id || 0, userName: me?.name || '' });
          if (imgMod && imgMod.blocked) {
            removeBugImageFiles(savedImgs.map((x) => x.fname));
            return fail(res, 400, imgMod.error || '上传的截图未通过图片内容安全审核'), true;
          }
        }
        const saved = saveBugImage(raw);
        if (!saved) {
          removeBugImageFiles(savedImgs.map((x) => x.fname));
          return fail(res, 400, '截图仅支持 JPG / PNG / WebP 且单张不超过 1.6MB'), true;
        }
        savedImgs.push(saved);
      }

      const now = Date.now();
      const fnames = savedImgs.map((x) => x.fname);
      const incidentKey = buildViolationIncidentKey(category, targetUser ? targetUser.id : 0, targetUser ? targetUser.name : targetName, evidence, now);
      const ins = Q.addViolation.run(
        me.id,
        me.name || '同学',
        me.gid || '',
        category,
        targetUser ? targetUser.name : targetName,
        targetUser ? targetUser.id : 0,
        evidence,
        JSON.stringify(fnames),
        campus,
        incidentKey,
        ip,
        now,
        now
      );
      const vid = Number(ins.lastInsertRowid);
      sendWebhookCard({
        title: `🚨 新违规举报 #${vid}（${VIOLATION_CAT_LABELS[category] || category}）`,
        template: 'red',
        fields: [{
          content: `**举报人**：${me.name}${me.gid ? ` (GID ${me.gid})` : ''}\n**被举报人**：${targetUser ? targetUser.name : targetName}\n**类别**：${VIOLATION_CAT_LABELS[category] || category}\n**说明**：${evidence.slice(0, 260)}`,
        }],
        note: '请登录 hibuaa 管理员账号，从游戏内进入后台「违规举报」核实；属实后仅首位有效举报人获得 +1 执法金点。',
      }).catch(() => {});
      return json(res, 200, { ok: true, id: vid, record: formatViolationRow(Q.violationById.get(vid)) }), true;
    }

    if (pathname === '/api/violation-report/mine' && m === 'GET') {
      if (!me || !me.id) return json(res, 200, { ok: true, list: [] }), true;
      const list = Q.listUserViolations.all(me.id).map(formatViolationRow);
      return json(res, 200, { ok: true, list }), true;
    }

    const vrMediaM = /^\/api\/violation-report\/media\/(\d+)\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (vrMediaM && m === 'GET') {
      const vid = Number(vrMediaM[1]);
      const fname = vrMediaM[2];
      if (!Number.isInteger(vid) || vid <= 0 || !BUG_MEDIA_NAME_RE.test(fname)) {
        return fail(res, 404, '图片不存在'), true;
      }
      const row = Q.violationById.get(vid);
      if (!row) return fail(res, 404, '记录不存在'), true;
      const tok = url.searchParams.get('t') || '';
      const isAdm = isAuthorized(req, me, tok).ok;
      const isOwner = Boolean(me && me.id && row.reporter_id === me.id);
      if (!isAdm && !isOwner) return fail(res, 403, '无权限查看此截图'), true;
      let imgs = [];
      try { imgs = JSON.parse(row.images || '[]'); } catch {}
      if (!Array.isArray(imgs) || !imgs.includes(fname)) return fail(res, 404, '图片不存在'), true;
      const fp = path.join(bugUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片已清理'), true;
      const ext = path.extname(fname).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': buf.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.2d) 提交人本人预览自己上传的 BUG 截图（仅本人账号、有效回执或管理员可读，严防越权）
    const userBugMediaM = /^\/api\/bug-report\/media\/(\d+)\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (userBugMediaM && m === 'GET') {
      const bid = Number(userBugMediaM[1]);
      const fname = userBugMediaM[2];
      if (!Number.isInteger(bid) || bid <= 0 || !BUG_MEDIA_NAME_RE.test(fname)) {
        return fail(res, 404, '图片不存在'), true;
      }
      const row = Q.bugById.get(bid);
      if (!row) return fail(res, 404, '图片不存在'), true;
      const rTok = url.searchParams.get('r') || '';
      const allowed = Boolean(
        (me && (me.role === 'admin' || (row.user_id && row.user_id === me.id))) ||
        safeReceiptMatch(row.receipt_token, rTok)
      );
      if (!allowed) return fail(res, 403, '无权限查看此截图'), true;
      const imgs = safeParseBugImages(row.images);
      if (!imgs.includes(fname)) return fail(res, 404, '图片不存在'), true;
      const fp = path.join(bugUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片不存在'), true;
      const ext = fname.split('.').pop();
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': BUG_MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.3) 飞书工作台受保护的 BUG 截图读取（需有效签名 token 或管理员 Cookie，绝不公开暴露）
    const bugMediaM = /^\/api\/feishu\/bug-media\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (bugMediaM && m === 'GET') {
      const fname = bugMediaM[1];
      if (!BUG_MEDIA_NAME_RE.test(fname)) return fail(res, 404, '图片不存在'), true;
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_bug_media', target: fname, denyMsg: '无权限查看截图' })) return true;
      const fp = path.join(bugUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片不存在'), true;
      const ext = fname.split('.').pop();
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': BUG_MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.3m) 玩家提交校园实景多角度素材（支持 1~9 张照片 + 虚拟校园采集坐标 + 文字说明，入库并推后台素材审核）
    if (pathname === '/api/materials' && m === 'POST') {
      const ip = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');
      if (materialSubmitLimited(ip, !me)) return fail(res, 429, !me ? '访客提交太频繁啦，请登录后再试或稍等几分钟' : '提交太频繁啦，请过几分钟再试'), true;
      const b = await readBody(req, 16 * 1024 * 1024);
      const zone = cleanText(b.zone || '', 60);
      const description = cleanText(b.description || '', 1000);
      const matAtk = detectAttackInFields([
        { subject: '采集区域', text: zone, mode: 'strict' },
        { subject: '素材文字说明', text: description, mode: 'strict' },
      ]);
      if (matAtk) {
        notifySecurityAlert({
          kind: 'material_attack_payload',
          title: `🚨 实景共创投稿拦截到攻击载荷（${matAtk.label}）`,
          severity: 'red',
          ip,
          userId: me?.id || 0,
          userName: me?.name || '访客',
          target: `/api/materials · ${matAtk.subject}`,
          detail: `命中特征「${matAtk.label}」（片段：${matAtk.sample}），已拒绝入库`,
        });
        return fail(res, 400, `提交内容包含不安全字符或疑似攻击特征（${matAtk.label}），已被安全防线拦截`), true;
      }
      if (description || zone) {
        if (typeof moderateText === 'function') {
          const matText = [zone, description].filter(Boolean).join(' | ');
          const matMod = await moderateText(matText, 'comment', { subject: '文字说明', userId: me?.id || 0, userName: me?.name || '' });
          if (matMod && matMod.blocked) return fail(res, 400, matMod.error || '文字说明中包含敏感词，请修改后再提交'), true;
        } else if (description && badWord && badWord(description)) {
          return fail(res, 400, '文字说明中包含敏感词，请修改后再提交'), true;
        }
      }
      const rawImgs = Array.isArray(b.images) ? b.images.filter(Boolean).slice(0, 9) : [];
      if (!rawImgs.length) return fail(res, 400, '请至少上传 1 张现场照片'), true;

      const savedImgs = [];
      for (const raw of rawImgs) {
        if (typeof moderateImage === 'function') {
          const imgMod = await moderateImage(raw, { subject: '共创实景照片', userId: me?.id || 0, userName: me?.name || '' });
          if (imgMod && imgMod.blocked) {
            removeMaterialImageFiles(savedImgs.map((x) => x.fname));
            return fail(res, 400, imgMod.error || '上传的照片未通过图片内容安全审核，请更换后重试'), true;
          }
        }
        const saved = saveMaterialImage(raw);
        if (!saved) {
          removeMaterialImageFiles(savedImgs.map((x) => x.fname));
          return fail(res, 400, '照片格式仅支持 JPG / PNG / WebP 且单张不超过 1.6MB'), true;
        }
        savedImgs.push(saved);
      }

      const toNum = (v) => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(v);
        return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
      };
      const posX = toNum(b.posX);
      const posY = toNum(b.posY);
      const posZ = toNum(b.posZ);
      const yaw = toNum(b.yaw);
      const now = Date.now();
      const submitterName = me ? String(me.name || '同学') : '访客';
      const submitterGid = me ? String(me.gid || '') : '';
      const fnames = savedImgs.map((x) => x.fname);
      const receiptToken = crypto.randomBytes(12).toString('hex');
      const ret = Q.addMaterial.run(
        me ? me.id : null,
        submitterName,
        submitterGid,
        zone,
        posX,
        posY,
        posZ,
        yaw,
        description,
        JSON.stringify(fnames),
        String(ip || '').slice(0, 64),
        receiptToken,
        now,
        now,
      );
      const matId = Number(ret.lastInsertRowid);
      try {
        const deps = getDeps();
        if (deps && deps.recordAnalyticsFeature) deps.recordAnalyticsFeature('material_submit', { userId: me ? me.id : 0, ip, ua: String(req.headers['user-agent'] || '') });
      } catch {}
      void notifyMaterialSubmission({
        id: matId,
        submitterName,
        submitterGid,
        zone,
        posX,
        posY,
        posZ,
        description,
        imageCount: fnames.length,
      }, savedImgs);
      const savedRow = Q.materialById.get(matId);
      return json(res, 200, {
        ok: true,
        id: matId,
        receiptToken,
        imageCount: fnames.length,
        record: savedRow ? formatUserMaterialRow(savedRow, me ? '' : receiptToken) : null,
      }), true;
    }

    // 0.3m2) 玩家查询自己提交过的素材与审核进度
    if (pathname === '/api/materials/mine' && (m === 'POST' || m === 'GET')) {
      const b = m === 'POST' ? await readBody(req, 16 * 1024).catch(() => ({})) : {};
      const { rows, receiptById } = collectOwnedMaterialRows(me, b.receipts);
      const list = rows.map((row) => {
        const isOwner = Boolean(me && me.id && row.user_id === me.id);
        return formatUserMaterialRow(row, isOwner ? '' : (receiptById.get(row.id) || ''));
      });
      const unreadCount = list.filter((x) => x.hasUnreadReply).length;
      return json(res, 200, { ok: true, list, unreadCount }), true;
    }

    // 0.3m3) 标记素材审核反馈已读
    if (pathname === '/api/materials/read' && m === 'POST') {
      const b = await readBody(req, 16 * 1024).catch(() => ({}));
      const { rows } = collectOwnedMaterialRows(me, b.receipts);
      const filterIds = Array.isArray(b.ids) && b.ids.length ? new Set(b.ids.map(Number)) : null;
      const now = Date.now();
      for (const row of rows) {
        if (filterIds && !filterIds.has(row.id)) continue;
        if (Number(row.reviewed_at || 0) > Number(row.reply_read_at || 0)) {
          Q.markMaterialRead.run(now, row.id);
        }
      }
      return json(res, 200, { ok: true, unreadCount: 0 }), true;
    }

    // 0.3m4) 投稿人本人或管理员预览已上传素材照片（严防越权）
    const userMatMediaM = /^\/api\/materials\/media\/(\d+)\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (userMatMediaM && m === 'GET') {
      const mid = Number(userMatMediaM[1]);
      const fname = userMatMediaM[2];
      if (!Number.isInteger(mid) || mid <= 0 || !MAT_MEDIA_NAME_RE.test(fname)) {
        return fail(res, 404, '图片不存在'), true;
      }
      const row = Q.materialById.get(mid);
      if (!row) return fail(res, 404, '图片不存在'), true;
      const rTok = url.searchParams.get('r') || '';
      const allowed = Boolean(
        (me && (me.role === 'admin' || (row.user_id && row.user_id === me.id))) ||
        safeReceiptMatch(row.receipt_token, rTok)
      );
      if (!allowed) return fail(res, 403, '无权限查看此素材'), true;
      const imgs = safeParseMaterialImages(row.images);
      if (!imgs.includes(fname)) return fail(res, 404, '图片不存在'), true;
      const fp = path.join(materialUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片不存在'), true;
      const ext = fname.split('.').pop();
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': BUG_MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.3m5) 后台工作台受保护的素材原图读取（仅管理员或有效签名 token 可读）
    const matMediaM = /^\/api\/feishu\/material-media\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (matMediaM && m === 'GET') {
      const fname = matMediaM[1];
      if (!MAT_MEDIA_NAME_RE.test(fname)) return fail(res, 404, '图片不存在'), true;
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_material_media', target: fname, denyMsg: '无权限查看素材' })) return true;
      const fp = path.join(materialUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片不存在'), true;
      const ext = fname.split('.').pop();
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': BUG_MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.3b) 本地 Antigravity AI BUG 守卫专用接口（仅允许持有 BUG_AGENT_SECRET Bearer 密钥的出站拉取客户端访问）
    const buildSanitizedUserSnapshotForAi = (row) => {
      const uid = Number(row?.user_id || 0);
      if (!uid) return { loggedIn: false };
      const snap = { loggedIn: true, userId: uid };
      try {
        const u = db.prepare(
          'SELECT id, name, gid, role, vstatus, banned, name_verified, legacy_reset_used, lang, created, last_state, email FROM users WHERE id = ?'
        ).get(uid);
        if (u) {
          snap.name = String(u.name || '');
          snap.gid = String(u.gid || '');
          snap.role = String(u.role || 'user');
          snap.vstatus = String(u.vstatus || 'none');
          snap.banned = !!u.banned;
          snap.nameVerified = !!u.name_verified;
          snap.legacyResetUsed = !!u.legacy_reset_used;
          snap.emailBound = !!u.email; // 严格仅返回布尔值，绝不输出邮箱明文/登录账号/密码哈希
          snap.lang = String(u.lang || '');
          snap.created = Number(u.created || 0);
          if (u.last_state) {
            try {
              const ls = JSON.parse(u.last_state);
              if (ls && typeof ls === 'object') {
                snap.lastSavedState = {
                  x: Number.isFinite(Number(ls.x)) ? Number(Number(ls.x).toFixed(1)) : null,
                  y: Number.isFinite(Number(ls.y)) ? Number(Number(ls.y).toFixed(2)) : null,
                  z: Number.isFinite(Number(ls.z)) ? Number(Number(ls.z).toFixed(1)) : null,
                  viewMode: String(ls.viewMode || '').slice(0, 20),
                  projection: String(ls.projection || '').slice(0, 20),
                };
              }
            } catch {}
          }
        }
      } catch {}
      try {
        const nr = db.prepare(
          'SELECT status, created, reviewed_at FROM name_change_requests WHERE user_id = ? ORDER BY created DESC LIMIT 1'
        ).get(uid);
        if (nr) snap.latestNameRequest = { status: String(nr.status || ''), created: Number(nr.created || 0) };
      } catch {}
      try {
        const cc = db.prepare('SELECT COUNT(*) AS n FROM vc_club_members WHERE user_id = ?').get(uid);
        if (cc) snap.joinedClubCount = Number(cc.n || 0);
      } catch {}
      try {
        const rb = db.prepare(
          'SELECT id, category, status, created FROM bug_reports WHERE user_id = ? ORDER BY created DESC LIMIT 5'
        ).all(uid);
        if (Array.isArray(rb)) {
          snap.recentUserBugs = rb.map((x) => ({
            id: x.id, category: x.category || '其他', status: x.status || 'open', created: x.created,
          }));
        }
      } catch {}
      return snap;
    };
    const gateBugAgent = (actName) => {
      const deps = getDeps();
      if (deps.checkAdminRateLimit && deps.checkAdminRateLimit(req).limited) {
        if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: 'bug_agent', action: `${actName}_ratelimited`, ok: false, detail: '429' });
        fail(res, 429, '后台请求过于频繁，请稍后再试');
        return false;
      }
      const auth = bugAiQueue.isWorkerAuthorized(req);
      if (!auth.ok) {
        if (deps.checkAdminRateLimit) deps.checkAdminRateLimit(req, { isFailure: true });
        if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: 'bug_agent', action: `${actName}_denied`, ok: false, detail: String(auth.error || auth.code || 401) });
        fail(res, auth.code, auth.error);
        return false;
      }
      return true;
    };
    if (pathname === '/api/feishu/bug-agent/claim' && m === 'POST') {
      if (!gateBugAgent('bug_agent_claim')) return true;
      const b = await readBody(req, 8 * 1024).catch(() => ({}));
      const claimed = bugAiQueue.claimNextJob(b.workerId || 'local-antigravity', (row) => ({
        ...formatBugReport(row),
        accountSnapshot: buildSanitizedUserSnapshotForAi(row),
      }));
      return json(res, 200, claimed), true;
    }
    if (pathname === '/api/feishu/bug-agent/status' && m === 'GET') {
      if (!gateBugAgent('bug_agent_status')) return true;
      const wid = url.searchParams.get('workerId') || '';
      if (wid) bugAiQueue.touchWorkerHeartbeat(wid);
      const bid = Number(url.searchParams.get('bugId') || 0);
      return json(res, 200, {
        ok: true,
        settings: bugAiQueue.getSettings(),
        job: bid > 0 ? bugAiQueue.getJob(bid) : null,
      }), true;
    }
    if (pathname === '/api/feishu/bug-agent/report' && m === 'POST') {
      if (!gateBugAgent('bug_agent_report')) return true;
      const b = await readBody(req, 64 * 1024);
      const r = bugAiQueue.submitWorkerReport(b);
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      if (r.job && (r.job.phase === 'verified' || r.job.phase === 'deployed')) {
        try {
          const bugRow = Q.bugById.get(Number(b.bugId));
          if (bugRow) {
            releaseQueue.syncFromBugJob(bugRow, r.job, {
              branchName: b.branchName || '',
              commitSha: b.commitSha || '',
            });
          }
        } catch {}
      }
      return json(res, 200, r), true;
    }
    if (pathname === '/api/feishu/release-agent/claim' && m === 'POST') {
      if (!gateBugAgent('release_agent_claim')) return true;
      const b = await readBody(req, 8 * 1024).catch(() => ({}));
      const wid = String(b.workerId || 'local-antigravity').slice(0, 64);
      bugAiQueue.touchWorkerHeartbeat(wid);
      const claimed = releaseQueue.claimForWorker({
        workerId: wid,
        maxConcurrency: Number(b.maxConcurrency) || 2,
      });
      return json(res, 200, claimed), true;
    }
    if (pathname === '/api/feishu/release-agent/report' && m === 'POST') {
      if (!gateBugAgent('release_agent_report')) return true;
      const b = await readBody(req, 64 * 1024);
      if (b.workerId) bugAiQueue.touchWorkerHeartbeat(b.workerId);
      const r = b.batchId
        ? releaseQueue.submitBatchReport(b)
        : releaseQueue.submitItemReport(b);
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, r), true;
    }
    if (pathname === '/api/feishu/release-agent/status' && m === 'GET') {
      if (!gateBugAgent('release_agent_status')) return true;
      const wid = url.searchParams.get('workerId') || '';
      if (wid) bugAiQueue.touchWorkerHeartbeat(wid);
      return json(res, 200, { ok: true, ...releaseQueue.listSnapshot() }), true;
    }
    const agentMediaM = /^\/api\/feishu\/bug-agent\/bug-media\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (agentMediaM && m === 'GET') {
      if (!gateBugAgent('bug_agent_media')) return true;
      const fname = agentMediaM[1];
      if (!BUG_MEDIA_NAME_RE.test(fname)) return fail(res, 404, '图片不存在'), true;
      const fp = path.join(bugUploadsDir, fname);
      if (!fs.existsSync(fp)) return fail(res, 404, '图片不存在'), true;
      const ext = fname.split('.').pop();
      const buf = fs.readFileSync(fp);
      res.writeHead(200, {
        'Content-Type': BUG_MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
      return true;
    }

    // 0.4) 飞书工作台受保护的实名认证留存截图读取（需有效签名 token 或管理员 Cookie，绝不公开暴露）
    const verifMediaM = /^\/api\/feishu\/verif-media\/(\d{1,9})$/.exec(pathname);
    if (verifMediaM && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      const auth = gateAdmin(req, res, me, tok, { action: 'feishu_verif_media', target: verifMediaM[1], denyMsg: '无权限查看实名认证材料' });
      if (!auth) return true;
      const deps = getDeps();
      const media = deps.readVerifRecordMedia ? deps.readVerifRecordMedia(Number(verifMediaM[1])) : null;
      if (!media) return fail(res, 404, '实名认证材料不存在'), true;
      if (deps.recordAdminAudit) {
        deps.recordAdminAudit({ req, me, authVia: auth.via, action: 'feishu_verif_media_view', target: verifMediaM[1], ok: true });
      }
      res.writeHead(200, {
        'Content-Type': media.mime,
        'Content-Length': media.buf.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(media.buf);
      return true;
    }

    // 1) 肖肖学姐实时知识库检索接口（聚合飞书多维表格 + 本地知识词条 + 近期真实校园活动）
    if (pathname === '/api/xiaoxiao/kb' && m === 'GET') {
      const q = cleanText(url.searchParams.get('q') || '', 200);
      const data = await queryXiaoxiaoKnowledge(q);
      return json(res, 200, data), true;
    }

    // 1.1) 肖肖学姐公共免费额度查询（绝不返回 API Key）
    if (pathname === '/api/xiaoxiao/quota' && m === 'GET') {
      const q = getQuotaSnapshot(me);
      return json(res, 200, {
        configured: q.configured,
        enabled: q.enabled,
        loggedIn: q.loggedIn,
        limit: q.limit,
        used: q.used,
        remaining: q.remaining,
        globalUsed: q.globalUsed,
        globalLimit: q.globalLimit,
        model: q.model,
      }), true;
    }

    // 1.15) 肖肖学姐永久云端历史记录 & 记忆管理接口（严格按已登录 user_id 隔离）
    if (
      pathname === '/api/xiaoxiao/history' ||
      pathname === '/api/xiaoxiao/messages' ||
      pathname === '/api/xiaoxiao/memory' ||
      pathname.startsWith('/api/xiaoxiao/memory/')
    ) {
      if (await xiaoxiaoMem.handle(req, res, pathname, me, url)) return true;
    }

    // 1.2) 肖肖学姐公共免费代理对话接口（服务端保管 Key + 每日每人/全站限额 + 永久历史/上下文 + 记忆摘要与已保存记忆 + 实时知识库注入）
    if (pathname === '/api/xiaoxiao/chat' && m === 'POST') {
      if (!me) return fail(res, 401, '请先注册或登录账号后再和肖肖学姐聊天'), true;
      const cfg = getXiaoxiaoAiCfg();
      if (!cfg.configured) return fail(res, 503, '服务器尚未配置免费对话额度，请先在系统设置填入自己的 API Key'), true;
      if (!cfg.enabled) return fail(res, 503, '公共免费聊天通道暂时关闭，请在系统设置填入自己的 API Key 继续聊'), true;

      const snap = getQuotaSnapshot(me);
      const reqIp = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');
      const now = Date.now();
      if (snap.lastAt && now - snap.lastAt < 2500) {
        return fail(res, 429, '发得太快啦，稍等两秒再问我吧～'), true;
      }
      if (me.role !== 'admin' && isXiaoxiaoIpLimited(snap.day, reqIp)) {
        return json(res, 429, { error: '当前网络今日免费对话额度已达上限，明天 0 点自动刷新，也可在「系统设置」填入自己的 API Key 继续聊～', quotaExhausted: true, quota: snap }), true;
      }
      if (snap.globalUsed >= snap.globalLimit) {
        const lastNotified = Q.getMeta.get('xiaoxiao_cap_notified_day')?.val || '';
        if (lastNotified !== snap.day) {
          Q.setMeta.run('xiaoxiao_cap_notified_day', snap.day);
          void sendWebhookCard({
            title: '⚠️ 肖肖学姐今日全站免费额度已达上限',
            template: 'orange',
            fields: [{ content: `今日（${snap.day}）全站免费聊天已达到设定的 **${snap.globalUsed} / ${snap.globalLimit}** 次上限（涉及 ${snap.globalUsers} 位同学，消耗约 ${snap.globalTokens} tokens），系统已自动熔断保护余额。` }],
            note: '请登录 hibuaa 管理员账号，从游戏内进入后台查看用量。',
          });
        }
        return json(res, 429, { error: '今天全校的免费公共额度已经用完啦～明天 0 点自动刷新，也可以在「系统设置」填入自己的 API Key 无限畅聊！', quotaExhausted: true, quota: snap }), true;
      }
      if (snap.used >= snap.limit) {
        return json(res, 429, { error: `你今天的免费额度（${snap.limit} 次）已经用完啦～明天 0 点会自动刷新；如果想现在继续无限畅聊，可以在「系统设置」填入自己的 API Key 哦！`, quotaExhausted: true, quota: snap }), true;
      }

      const b = await readBody(req, 48 * 1024);
      let latestQuestion = typeof b.message === 'string' ? cleanText(b.message, 1200) : '';
      let clientFallbackHistory = [];
      if (Array.isArray(b.history)) {
        clientFallbackHistory = b.history.slice(-16)
          .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
          .map((item) => ({ role: item.role, content: cleanText(item.content, 1000) }))
          .filter((item) => item.content.length > 0);
        if (!latestQuestion && clientFallbackHistory.length && clientFallbackHistory[clientFallbackHistory.length - 1].role === 'user') {
          latestQuestion = clientFallbackHistory[clientFallbackHistory.length - 1].content;
        }
      }
      if (!latestQuestion) {
        return fail(res, 400, '请先输入你想问肖肖学姐的话'), true;
      }
      if (typeof moderateLlmQuery === 'function') {
        const qMod = await moderateLlmQuery(latestQuestion, { userId: me.id, userName: me.name });
        if (qMod && qMod.blocked) {
          return fail(res, 400, qMod.advice || qMod.error || '你的提问包含不合规内容，请换一种方式提问吧～'), true;
        }
      }

      // 优先从云端永久记录取最近上下文，保证跨设备连贯；若云端尚空则平滑兼容客户端传入上下文
      const dbContext = xiaoxiaoMem.getRecentContextMessages(me.id, xiaoxiaoMem.CONTEXT_WINDOW_MSGS);
      let contextMessages = dbContext.length
        ? [...dbContext, { role: 'user', content: latestQuestion }]
        : (clientFallbackHistory.length && clientFallbackHistory[clientFallbackHistory.length - 1].role === 'user'
            ? clientFallbackHistory
            : [{ role: 'user', content: latestQuestion }]);
      if (contextMessages.length > xiaoxiaoMem.CONTEXT_WINDOW_MSGS + 1) {
        contextMessages = contextMessages.slice(-(xiaoxiaoMem.CONTEXT_WINDOW_MSGS + 1));
      }

      const kb = await queryXiaoxiaoKnowledge(latestQuestion);
      const memorySection = xiaoxiaoMem.buildMemoryPromptSection(me.id);
      const extra = [];
      if (memorySection) extra.push(memorySection);
      if (kb.knowledgeText) extra.push('【校园知识库实时资料（请优先参考回答，若与问题无关可忽略）】\n' + kb.knowledgeText);
      if (kb.eventsText) extra.push('【北航近期已核实真实校园活动】\n' + kb.eventsText);
      const sysPrompt = extra.length ? `${XIAOXIAO_SERVER_SYSTEM_PROMPT}\n\n${extra.join('\n\n')}` : XIAOXIAO_SERVER_SYSTEM_PROMPT;

      const endpoint = resolveCompletionsEndpoint(cfg.apiBase);
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 35000);
      let resp;
      try {
        resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({
            model: cfg.model,
            messages: [{ role: 'system', content: sysPrompt }, ...contextMessages],
            max_tokens: 600,
            temperature: 0.75,
            stream: false,
          }),
          signal: ctrl.signal,
        });
      } catch (err) {
        clearTimeout(tm);
        return fail(res, 502, err.name === 'AbortError' ? '学姐思考超时了，再试一次吧～' : '连接 AI 服务失败，请稍后重试'), true;
      }
      clearTimeout(tm);

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (resp.status === 402) {
          const balNotified = Q.getMeta.get('xiaoxiao_bal_notified_day')?.val || '';
          if (balNotified !== snap.day) {
            Q.setMeta.run('xiaoxiao_bal_notified_day', snap.day);
            void sendWebhookCard({
              title: '💳 肖肖学姐公共 API 余额不足',
              template: 'red',
              fields: [{ content: `模型接口返回 HTTP 402（余额不足），请前往 DeepSeek 官网查看充值或在工作台暂关公共免费通道。` }],
              note: '请登录 hibuaa 管理员账号，从游戏内进入后台处理。',
            });
          }
          return fail(res, 503, '公共免费额度池余额暂时不足，请稍后再试或使用自己的 API Key'), true;
        }
        console.error('xiaoxiao proxy upstream error:', resp.status, JSON.stringify(data).slice(0, 200));
        return fail(res, 502, 'AI 服务暂时繁忙，请稍后再试'), true;
      }

      let reply = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!reply) return fail(res, 502, 'AI 服务未返回有效回复，请重试'), true;
      if (typeof moderateLlmResponse === 'function') {
        const rMod = await moderateLlmResponse(reply, { userId: me.id, userName: me.name });
        if (rMod && rMod.blocked) {
          reply = rMod.advice || '抱歉呀，这个问题暂时不太方便回答，我们可以聊聊北航校园生活、选课、食堂或社团活动哦～';
        }
      }

      // 永久写入云端对话记录，并按阈值异步触发记忆摘要增量总结
      const msgTs = Date.now();
      const userMsg = xiaoxiaoMem.appendMessage(me.id, 'user', latestQuestion, msgTs);
      const assistantMsg = xiaoxiaoMem.appendMessage(me.id, 'assistant', reply, msgTs + 1);
      xiaoxiaoMem.scheduleAutoSummarize(me.id, reqIp);

      const totalTokens = Number(data?.usage?.total_tokens) || 0;
      Q.bumpUserUsage.run(snap.day, me.id, totalTokens, Date.now());
      bumpXiaoxiaoIpDaily(snap.day, reqIp);
      try {
        const deps = getDeps();
        if (deps && deps.recordAnalyticsFeature) deps.recordAnalyticsFeature('xiaoxiao_chat', { userId: me.id });
      } catch {}
      const after = getQuotaSnapshot(me);
      return json(res, 200, {
        reply,
        userMsg,
        assistantMsg,
        quota: {
          configured: after.configured,
          enabled: after.enabled,
          limit: after.limit,
          used: after.used,
          remaining: after.remaining,
          model: after.model,
        },
      }), true;
    }

    // 2) 后台工作台 HTML 入口（严格仅限已登录管理员账号的 HttpOnly Cookie 会话访问）
    if (pathname === '/api/feishu/workbench' && m === 'GET') {
      const deps = getDeps();
      if (deps.checkAdminRateLimit && deps.checkAdminRateLimit(req).limited) {
        res.writeHead(429, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
        res.end('<!doctype html><meta charset="utf-8"><body style="background:#08141f;color:#eef;font-family:sans-serif;padding:32px"><h3>请求过于频繁</h3><p>请稍后再试。</p></body>');
        return true;
      }
      const auth = isAuthorized(req, me);
      if (!auth.ok) {
        if (deps.checkAdminRateLimit) deps.checkAdminRateLimit(req, { isFailure: true });
        if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: '', action: 'feishu_workbench_denied', ok: false, detail: auth.reason || 'forbidden' });
        res.writeHead(403, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Frame-Options': 'DENY',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        });
        res.end('<!doctype html><meta charset="utf-8"><body style="background:#08141f;color:#eef;font-family:sans-serif;padding:32px"><h3>仅限管理员访问</h3><p>系统已关闭飞书免密外链。请先前往 <a href="/" style="color:#6fd4ff">campus.example.edu</a> 登录管理员账号，再从游戏内进入后台。</p></body>');
        return true;
      }
      if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: auth.via, action: 'feishu_workbench_open', ok: true });
      const tab = ['analytics', 'security', 'corridor', 'audit', 'releases', 'events', 'bugs', 'materials', 'violations', 'names', 'verifs', 'community', 'users', 'moderation', 'published'].includes(url.searchParams.get('tab'))
        ? url.searchParams.get('tab')
        : 'analytics';
      const focus = url.searchParams.get('focus') || '';
      const html = buildWorkbenchHtml(tab, focus);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      });
      res.end(html);
      return true;
    }

    // 3) 飞书工作台聚合数据拉取
    if (pathname === '/api/feishu/data' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_data' })) return true;
      const deps = getDeps();
      const pendingEvents = deps.listPendingSubmissions ? deps.listPendingSubmissions() : [];
      const publishedEvents = deps.listPublishedEvents ? deps.listPublishedEvents() : [];
      const pendingVerifs = deps.listVerifs ? deps.listVerifs() : [];
      const verifStats = deps.getVerifStats ? deps.getVerifStats() : { pending: pendingVerifs.length, approved: 0, rejected: 0, superseded: 0, total: pendingVerifs.length };
      const users = deps.listUsers ? deps.listUsers('') : [];
      const totalUsers = deps.countUsers ? deps.countUsers() : users.length;
      const verifiedUsers = deps.countVerifiedUsers ? deps.countVerifiedUsers() : 0;
      const unverifiedUsers = deps.countUnverifiedUsers ? deps.countUnverifiedUsers() : Math.max(0, totalUsers - verifiedUsers);
      const pendingNameReqs = deps.listPendingNameReqs ? deps.listPendingNameReqs() : [];
      const recentNameReqs = deps.listRecentNameReqs ? deps.listRecentNameReqs() : [];
      const moderation = deps.getModerationSummary ? deps.getModerationSummary() : null;
      const corridorData = deps.getCorridorAdminData ? deps.getCorridorAdminData() : null;
      const securityData = deps.getSecurityAdminData ? deps.getSecurityAdminData(150) : null;
      const repliesMap = getBugRepliesMap();
      const aiJobsMap = bugAiQueue.getJobsMap();
      const bugReports = Q.listBugs.all().map((r) => {
        const fb = formatBugReport(r, repliesMap.get(r.id) || []);
        const pos = (fb.meta && fb.meta.pos && typeof fb.meta.pos === 'object') ? fb.meta.pos : null;
        const suggestedModuleId = fb.planModuleId || (deps.suggestStudioModule ? deps.suggestStudioModule({
          campus: (fb.meta && fb.meta.campus) || 'xueyuanlu',
          x: pos ? pos.x : null,
          z: pos ? pos.z : null,
          zone: (fb.meta && fb.meta.zone) || '',
          text: `${fb.category || ''} ${fb.content || ''}`,
        }) : '');
        return { ...fb, suggestedModuleId, aiJob: aiJobsMap.get(r.id) || null };
      });
      const bugAiSettings = bugAiQueue.getSettings();
      const openBugs = Number(Q.countOpenBugs.get()?.n || 0);
      const materials = Q.listMaterials.all().map((r) => {
        const fm = formatMaterialRow(r);
        const suggestedModuleId = fm.planModuleId || (deps.suggestStudioModule ? deps.suggestStudioModule({
          x: fm.posX,
          z: fm.posZ,
          zone: fm.zone,
          text: fm.description,
          preferKind: 'building',
        }) : '');
        return { ...fm, suggestedModuleId };
      });
      const studioModules = deps.getStudioModuleChoices ? deps.getStudioModuleChoices() : [];
      const recentAutoUsers = deps.listRecentAutoApprovedUsers ? deps.listRecentAutoApprovedUsers(60) : [];
      const pendingMaterials = Number(Q.countPendingMaterials.get()?.n || 0);
      const totalMaterials = Number(Q.countTotalMaterials.get()?.n || 0);
      const violationReports = Q.listViolations.all().map(formatViolationRow);
      const pendingViolations = Number(Q.countPendingViolations.get()?.n || 0);
      const releaseSnap = releaseQueue.listSnapshot();
      return json(res, 200, {
        pendingEvents,
        publishedEvents,
        pendingVerifs,
        users,
        recentAutoUsers,
        studioModules,
        releaseQueue: releaseSnap,
        pendingNameReqs,
        recentNameReqs,
        moderation,
        corridorData,
        securityData,
        bugReports,
        bugAiSettings,
        materials,
        violationReports,
        counts: {
          pendingEvents: pendingEvents.length,
          openBugs,
          pendingViolations,
          pendingMaterials,
          totalMaterials,
          pendingNameReqs: pendingNameReqs.length,
          publishedEvents: publishedEvents.length,
          pendingVerifs: pendingVerifs.length,
          totalVerifArchive: verifStats.total,
          communityClubs: deps.getCommunityAdminSnapshot ? (deps.getCommunityAdminSnapshot('').counts?.clubs || 0) : 0,
          totalUsers,
          verifiedUsers,
          unverifiedUsers,
          liveOnline: deps.getLiveOnlineCount ? deps.getLiveOnlineCount() : 0,
          moderationWords: moderation ? moderation.totalActive : 0,
          pendingSevereAlerts: moderation ? Number(moderation.pendingSevereAlerts || 0) : 0,
          pendingAppeals: moderation ? Number(moderation.pendingAppeals || 0) : 0,
          security24h: securityData ? Number(securityData.total24h || 0) : 0,
          corridorCheat24h: corridorData ? Number(corridorData.cheatCount24h || 0) : 0,
        },
      }), true;
    }

    // 3b) 飞书工作台全库玩家搜索（突破默认列表上限，支持按昵称/登录号/GID/邮箱实时检索）
    if (pathname === '/api/feishu/users' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      const auth = gateAdmin(req, res, me, tok, { action: 'feishu_users' });
      if (!auth) return true;
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
      const deps = getDeps();
      if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: auth.via, action: 'feishu_users_search', target: q.slice(0, 32), ok: true });
      const users = deps.listUsers ? deps.listUsers(q) : [];
      const total = deps.countUsers ? deps.countUsers() : users.length;
      return json(res, 200, { users, total }), true;
    }

    // 3b2) 飞书工作台全库已注册 ID 逐页核验队列（支持按 待检查/疑似违规/已验证合法/全部 + 搜索 + 分页）
    if (pathname === '/api/feishu/name-audit' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_name_audit' })) return true;
      const deps = getDeps();
      if (!deps.listNameAuditUsers) return fail(res, 501, 'ID 核验功能未启用'), true;
      const filter = String(url.searchParams.get('filter') || 'unverified');
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
      const page = Number(url.searchParams.get('page')) || 1;
      const pageSize = Number(url.searchParams.get('pageSize')) || 60;
      return json(res, 200, deps.listNameAuditUsers({ filter, q, page, pageSize })), true;
    }

    // 3b3) 飞书工作台实名认证永久留存档案分页与检索接口（支持按 待审核/已通过/已驳回/全部 + 关键词检索）
    if (pathname === '/api/feishu/verifs' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      const auth = gateAdmin(req, res, me, tok, { action: 'feishu_verifs' });
      if (!auth) return true;
      const deps = getDeps();
      if (!deps.listVerifArchive) return fail(res, 501, '实名档案功能未启用'), true;
      const filter = String(url.searchParams.get('filter') || 'pending');
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
      const page = Number(url.searchParams.get('page')) || 1;
      const pageSize = Number(url.searchParams.get('pageSize')) || 20;
      if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: auth.via, action: 'feishu_verifs_list', target: `${filter}:${q.slice(0, 24)}`, ok: true });
      return json(res, 200, deps.listVerifArchive({ filter, q, page, pageSize })), true;
    }

    // 3b4) 管理员安全审计日志查询（严格仅限管理员账号 HttpOnly 会话访问，不可通过飞书外链查看）
    if (pathname === '/api/feishu/audit-logs' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      const auth = gateAdmin(req, res, me, tok, { requireCookie: true, action: 'feishu_audit_logs' });
      if (!auth) return true;
      const deps = getDeps();
      const limit = Number(url.searchParams.get('limit')) || 100;
      const logs = deps.listAdminAuditLogs ? deps.listAdminAuditLogs(limit) : [];
      return json(res, 200, { ok: true, logs, tokenVersion: getTokenVersion() }), true;
    }

    // 3b5) 虚拟社区后台监管总览与检索（仅管理员 Cookie 登录）
    if (pathname === '/api/feishu/community' && m === 'GET') {
      const auth = gateAdmin(req, res, me, '', { action: 'feishu_community_list' });
      if (!auth) return true;
      const deps = getDeps();
      if (!deps.getCommunityAdminSnapshot) return fail(res, 501, '社区监管模块未启用'), true;
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 64);
      return json(res, 200, deps.getCommunityAdminSnapshot(q)), true;
    }

    // 3c) 运营数据分析大盘聚合接口（访问量 / 注册量 / 在线时间分布 / 留存率 / 功能点击量 / 实时在线）
    if (pathname === '/api/feishu/analytics' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      if (!gateAdmin(req, res, me, tok, { action: 'feishu_analytics' })) return true;
      const deps = getDeps();
      if (!deps.getAnalyticsDashboard) return fail(res, 501, '运营分析模块未启用'), true;
      const days = Number(url.searchParams.get('days')) || 14;
      return json(res, 200, deps.getAnalyticsDashboard(days)), true;
    }

    // 3d) 运营数据报表一键导出 CSV（UTF-8 BOM，Excel / 飞书表格直开不乱码）
    if (pathname === '/api/feishu/analytics.csv' && m === 'GET') {
      const tok = url.searchParams.get('t') || '';
      const auth = gateAdmin(req, res, me, tok, { action: 'feishu_analytics_csv' });
      if (!auth) return true;
      const deps = getDeps();
      if (!deps.buildAnalyticsCsv) return fail(res, 501, '运营分析模块未启用'), true;
      const days = [1, 7, 14, 30].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 14;
      if (deps.recordAdminAudit) deps.recordAdminAudit({ req, me, authVia: auth.via, action: 'feishu_analytics_csv_export', target: `${days}d`, ok: true });
      const csv = Buffer.from(deps.buildAnalyticsCsv(days), 'utf8');
      const fname = `buaa-campus-analytics-${days}d-${getTodayKey()}.csv`;
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fname}"`,
        'Content-Length': csv.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(csv);
      return true;
    }

    // 4) 飞书工作台审核与管理操作（通过/驳回活动、编辑活动与传图、认证审批、举报删帖/恢复/封禁、知识库同步）
    if (pathname === '/api/feishu/action' && m === 'POST') {
      const b = await readBody(req, 6 * 1024 * 1024);
      const act = String(b.action || '').trim();
      const targetStr = String(b.userId || b.id || b.name || '').slice(0, 80);
      const auth = gateAdmin(req, res, me, '', {
        action: `feishu_action:${act || 'unknown'}`,
        target: targetStr,
      });
      if (!auth) return true;
      const deps = getDeps();
      if (deps.recordAdminAudit) {
        const origEnd = res.end.bind(res);
        let audited = false;
        res.end = (...args) => {
          if (!audited) {
            audited = true;
            try {
              deps.recordAdminAudit({
                req,
                me,
                authVia: auth.via,
                action: `feishu_action:${act || 'unknown'}`,
                target: targetStr,
                ok: res.statusCode >= 200 && res.statusCode < 400,
                detail: `http=${res.statusCode}`,
              });
            } catch {}
          }
          return origEnd(...args);
        };
      }

      if (act === 'revoke_feishu_tokens') {
        const tokenVersion = revokeAllTokens();
        return json(res, 200, { ok: true, tokenVersion }), true;
      }

      if (act === 'analytics_push_feishu') {
        if (!deps.buildAnalyticsFeishuCard) return fail(res, 501, '运营分析模块未启用'), true;
        const days = [1, 7, 14, 30].includes(Number(b.days)) ? Number(b.days) : 7;
        const card = deps.buildAnalyticsFeishuCard(days);
        const r = await sendWebhookCard({
          ...card,
          note: '仅数据播报（不含免密外链）：请登录 hibuaa 管理员账号，从游戏内进入后台查看详细数据大盘。',
        });
        if (r.skipped) return fail(res, 400, '尚未配置 FEISHU_WEBHOOK_URL，暂无法推送飞书群'), true;
        if (!r.ok) return fail(res, 502, r.error || '推送飞书群失败'), true;
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'event_approve') {
        const r = deps.approveSubmission(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        void sendWebhookCard({
          title: '✅ 活动已核实并挂上校园地图',
          template: 'green',
          fields: [{ content: `**${r.event.title}**\n地点：${r.event.campus === 'shahe' ? '沙河校区' : '学院路'} · ${r.event.venue}${r.event.subVenue ? '（' + r.event.subVenue + '）' : ''}\n时间：${r.event.eventDate} ${r.event.timeRange}` }],
        });
        return json(res, 200, { ok: true, event: r.event }), true;
      }
      if (act === 'event_reject') {
        const r = deps.rejectSubmission(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'event_create') {
        const r = deps.createEvent(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, event: r.event }), true;
      }
      if (act === 'event_update') {
        if (!deps.updateEvent) return fail(res, 501, '编辑功能未启用'), true;
        const r = deps.updateEvent(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, event: r.event }), true;
      }
      if (act === 'event_delete') {
        const r = deps.deleteEvent(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'verify_decide') {
        const reviewer = (me && me.name) ? me.name : '飞书审核';
        const r = deps.decideVerify(b.name, b.result, reviewer);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        const label = b.result === 'student' ? '在校生' : (b.result === 'alumni' ? '校友' : '已驳回');
        void sendWebhookCard({
          title: '🎓 身份认证审核已完成',
          template: b.result === 'reject' ? 'grey' : 'green',
          fields: [{ content: `账号 **${b.name}** → **${label}**（实名认证截图已永久归档留存）` }],
        });
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'corridor_delete_score') {
        if (!deps.deleteCorridorScore) return fail(res, 501, '走廊成绩管理未启用'), true;
        const r = deps.deleteCorridorScore(b.userId, b.difficulty || 'all');
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'corridor_move_score') {
        if (!deps.moveCorridorScore) return fail(res, 501, '走廊分组调整未启用'), true;
        const r = deps.moveCorridorScore(b.userId, b.difficulty || 'hard', b.toDiv || 'tech');
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_ban') {
        const r = deps.banUser(String(b.name || ''), b.reason);
        if (!r.ok) return fail(res, 404, '账号不存在'), true;
        return json(res, 200, { ok: true, penaltyMailQueued: !!r.penaltyMailQueued }), true;
      }
      if (act === 'user_reset_name') {
        if (!deps.resetUserName) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.resetUserName(b.userId, b.name, reviewer);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, id: r.id, oldName: r.oldName, name: r.name, gid: r.gid, account: r.account, nameVerified: r.nameVerified }), true;
      }
      if (act === 'name_req_approve') {
        if (!deps.approveNameRequest) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.approveNameRequest(b.id, reviewer, b.note);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'name_req_reject') {
        if (!deps.rejectNameRequest) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.rejectNameRequest(b.id, reviewer, b.note);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_verify_name') {
        if (!deps.setUserNameVerified) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.setUserNameVerified(b.userId, !!b.verified, reviewer);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_verify_batch') {
        if (!deps.batchVerifyUserNames) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.batchVerifyUserNames(b.userIds, reviewer);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_unverify_batch') {
        if (!deps.batchUnverifyUserNames) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.batchUnverifyUserNames(b.userIds, reviewer);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_rescan_names') {
        if (!deps.rescanAllUserNames) return fail(res, 501, '全库重筛未启用'), true;
        const r = deps.rescanAllUserNames({
          customPattern: b.customPattern || '',
          useWordList: b.useWordList !== false,
          scope: b.scope || 'all',
        });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'name_ai_adhoc_sample') {
        if (!deps.sampleAdhocAiAuditUsers) return fail(res, 501, 'AI 抽检未启用'), true;
        const r = await deps.sampleAdhocAiAuditUsers({
          mode: b.mode || 'recent',
          limit: Number(b.limit) || 12,
          customCriteria: b.customCriteria || '',
        });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'name_ai_audit') {
        if (!deps.auditNicknameWithAi) return fail(res, 501, 'AI 查梗未启用'), true;
        const r = await deps.auditNicknameWithAi(b.name, { force: !!b.force, useWeb: b.useWeb !== false });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'name_ai_audit_batch') {
        if (!deps.auditNicknamesBatchWithAi) return fail(res, 501, 'AI 批量查梗未启用'), true;
        const r = await deps.auditNicknamesBatchWithAi(b.names, { force: !!b.force, useWeb: b.useWeb !== false, maxBatch: 15 });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_word_add') {
        if (!deps.addModerationWords) return fail(res, 501, '功能未启用'), true;
        const r = deps.addModerationWords(b.words, b.category, b.scope);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_word_delete') {
        if (!deps.deleteModerationWord) return fail(res, 501, '功能未启用'), true;
        const r = deps.deleteModerationWord(b.id);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_test') {
        if (!deps.testModerationText) return fail(res, 501, '功能未启用'), true;
        return json(res, 200, await deps.testModerationText(b.text, b.scope)), true;
      }
      if (act === 'mod_alert_handle') {
        if (!deps.handleSevereAlert) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.handleSevereAlert(b.id, String(b.decision || 'dismiss'), reviewer, b.note, b.muteMinutes, {
          targetUserId: b.targetUserId,
          newName: b.newName,
        });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_appeal_handle') {
        if (!deps.handleModAppeal) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.handleModAppeal(b.id, String(b.decision || 'reject'), reviewer, b.note);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_whitelist_add') {
        if (!deps.addModWhitelist) return fail(res, 501, '功能未启用'), true;
        const reviewer = (me && me.name) ? me.name : '管理员';
        const r = deps.addModWhitelist({
          kind: b.kind === 'image' ? 'image' : 'text',
          text: b.text,
          imageDataUrl: b.imageDataUrl,
          clubId: b.clubId,
          subject: b.subject,
          note: b.note,
          reviewer,
        });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'mod_whitelist_delete') {
        if (!deps.deleteModWhitelist) return fail(res, 501, '功能未启用'), true;
        const r = deps.deleteModWhitelist(b.id);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_set_mute') {
        if (!deps.setUserMuted) return fail(res, 501, '功能未启用'), true;
        const r = deps.setUserMuted(b.userId, b.muteMinutes, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_reset_password') {
        if (!deps.resetUserPassword) return fail(res, 501, '功能未启用'), true;
        const r = await deps.resetUserPassword(b.userId, b.password);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, id: r.id, name: r.name, gid: r.gid }), true;
      }
      if (act === 'user_set_banned') {
        if (!deps.setUserBanned) return fail(res, 501, '功能未启用'), true;
        const r = deps.setUserBanned(b.userId, !!b.banned, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, name: r.name, banned: r.banned, penaltyMailQueued: !!r.penaltyMailQueued }), true;
      }
      if (act === 'vc_delete_message') {
        if (!deps.adminDeleteCommunityMessage) return fail(res, 501, '社区监管未启用'), true;
        const r = deps.adminDeleteCommunityMessage(b.id, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'vc_delete_guestbook') {
        if (!deps.adminDeleteCommunityGuestbook) return fail(res, 501, '社区监管未启用'), true;
        const r = deps.adminDeleteCommunityGuestbook(b.id, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'vc_delete_doc') {
        if (!deps.adminDeleteCommunityDoc) return fail(res, 501, '社区监管未启用'), true;
        const r = deps.adminDeleteCommunityDoc(b.id, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'vc_reset_vh') {
        if (!deps.adminResetCommunityVh) return fail(res, 501, '社区监管未启用'), true;
        const r = deps.adminResetCommunityVh(b.userId, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'vc_dissolve_club') {
        if (!deps.adminDissolveCommunityClub) return fail(res, 501, '社区监管未启用'), true;
        const r = deps.adminDissolveCommunityClub(b.id, b.reason);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'user_set_cocreator') {
        if (!deps.setUserCoCreator) return fail(res, 501, '功能未启用'), true;
        const hasCo = Object.prototype.hasOwnProperty.call(b, 'enabled');
        const hasRev = Object.prototype.hasOwnProperty.call(b, 'studioReviewer');
        const r = deps.setUserCoCreator(b.userId, hasCo ? !!b.enabled : undefined, hasRev ? !!b.studioReviewer : undefined);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'bug_plan_to_studio') {
        if (!deps.planBugToStudio) return fail(res, 501, '共创联动未启用'), true;
        const id = Number(b.id);
        const cur = Number.isInteger(id) && id > 0 ? Q.bugById.get(id) : null;
        if (!cur) return fail(res, 404, 'BUG 工单不存在'), true;
        const r = await deps.planBugToStudio({
          bugId: id,
          category: cur.category || 'BUG',
          content: cur.content || '',
          submitterName: cur.submitter_name || '玩家',
          moduleId: String(b.moduleId || '').trim(),
          images: safeParseBugImages(cur.images),
          bugUploadsDir,
          actorId: me ? me.id : 0,
          actorName: (me && me.name) ? me.name : '管理员',
        });
        if (!r.ok) return fail(res, r.code || 400, r.error || '转入失败'), true;
        Q.setBugPlan.run(r.moduleId, r.task ? r.task.id : 0, Date.now(), id);
        return json(res, 200, r), true;
      }
      if (act === 'material_plan_to_studio') {
        if (!deps.planMaterialToStudio) return fail(res, 501, '共创联动未启用'), true;
        const id = Number(b.id);
        const cur = Number.isInteger(id) && id > 0 ? Q.materialById.get(id) : null;
        if (!cur) return fail(res, 404, '素材记录不存在'), true;
        const r = await deps.planMaterialToStudio({
          materialId: id,
          zone: cur.zone || '',
          description: cur.description || '',
          submitterName: cur.submitter_name || '同学',
          posX: cur.pos_x,
          posZ: cur.pos_z,
          moduleId: String(b.moduleId || '').trim(),
          images: safeParseMaterialImages(cur.images),
          materialUploadsDir,
          actorId: me ? me.id : 0,
          actorName: (me && me.name) ? me.name : '管理员',
        });
        if (!r.ok) return fail(res, r.code || 400, r.error || '入库失败'), true;
        Q.setMaterialPlan.run(r.moduleId, r.task ? r.task.id : 0, Date.now(), id);
        return json(res, 200, r), true;
      }
      if (act === 'kb_sync') {
        const r = await syncFeishuBitableKb(true);
        if (r.lastError) return fail(res, 502, r.lastError), true;
        return json(res, 200, { ok: true, count: r.count }), true;
      }
      if (act === 'kb_add') {
        const category = cleanText(b.category || '校园常识', 30) || '校园常识';
        const title = cleanText(b.title || '', 120);
        const content = cleanText(b.content || '', 1200);
        const tags = cleanText(b.tags || '', 120);
        if (!title || !content) return fail(res, 400, '请填写主题与知识内容'), true;
        Q.addLocalKb.run(category, title, content, tags, Date.now());
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'kb_delete') {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '参数不对'), true;
        Q.delLocalKb.run(id);
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'xiaoxiao_toggle') {
        Q.setMeta.run('xiaoxiao_free_enabled', b.enabled ? '1' : '0');
        return json(res, 200, { ok: true, enabled: !!b.enabled }), true;
      }
      if (act === 'xiaoxiao_balance') {
        const bal = await fetchProviderBalance();
        if (!bal.ok) return fail(res, 502, bal.error || '查询余额失败'), true;
        return json(res, 200, bal), true;
      }
      if (act === 'npc_sync') {
        const r = await npcApi.syncFeishuNpcTable(true);
        if (r.lastError) return fail(res, 502, r.lastError), true;
        return json(res, 200, { ok: true, count: r.count }), true;
      }
      if (act === 'npc_add') {
        const r = npcApi.addDialogue(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true, id: r.id }), true;
      }
      if (act === 'npc_update') {
        const r = npcApi.updateDialogue(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'npc_delete') {
        const r = npcApi.deleteDialogue(b);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'bug_reply') {
        const id = Number(b.id);
        const content = cleanText(b.content || '', 1500);
        if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '参数不对'), true;
        if (!content) return fail(res, 400, '请输入要回复给玩家的内容'), true;
        const cur = Q.bugById.get(id);
        if (!cur) return fail(res, 404, 'BUG 工单不存在'), true;
        const now = Date.now();
        const authorName = (me && me.name) ? `${me.name}（官方）` : '官方运维';
        const ins = Q.addBugReply.run(id, authorName, content, now);
        const nextStatus = ['open', 'todo', 'resolved', 'ignored'].includes(String(b.status || '')) ? String(b.status) : null;
        const finalStatus = nextStatus || cur.status || 'open';
        if (nextStatus || b.adminNote !== undefined) {
          const note = b.adminNote !== undefined ? cleanText(b.adminNote || '', 300) : (cur.admin_note || '');
          Q.setBugRepliedWithStatus.run(finalStatus, note, now, now, id);
        } else {
          Q.setBugReplied.run(now, now, id);
        }
        let grantedBounce = false;
        let grantedPoint = false;
        const itemLabel = cur.category === '提交建议' ? `建议 #${id}` : `BUG 反馈 #${id}`;
        if (b.grantBounce === true && cur.user_id && deps.grantBounceReward) {
          try {
            const gr = deps.grantBounceReward(cur.user_id, `bug:${id}`, itemLabel);
            if (gr && gr.granted) grantedBounce = true;
            if (gr && (gr.granted || gr.duplicate)) Q.setBugRewardBounce.run(now, id);
          } catch {}
        }
        if (b.grantPoint === true && cur.user_id && deps.grantPatrolPointReward) {
          try {
            const gp = deps.grantPatrolPointReward(cur.user_id, `bug_pt:${id}`, itemLabel);
            if (gp && gp.granted) grantedPoint = true;
            if (gp && (gp.granted || gp.duplicate)) Q.setBugRewardPoint.run(now, id);
          } catch {}
        }
        if (cur.user_id && deps.notifyUser) {
          const rewardTxt = [grantedBounce ? '+30s 弹跳动作' : '', grantedPoint ? '+1 执法积分' : ''].filter(Boolean).join('、');
          const stHint = finalStatus === 'todo' ? '（已加入待办清单）' : (finalStatus === 'resolved' ? '（已处理完成）' : '');
          try {
            deps.notifyUser(cur.user_id, {
              t: 'bug_reply',
              bugId: id,
              status: finalStatus,
              m: `你的${cur.category === '提交建议' ? '建议' : ' BUG 反馈'} #${id} 收到了官方回复${stHint}${rewardTxt ? `，并获赠 ${rewardTxt}` : ''}，点右上角「共创」查看`,
            });
          } catch {}
        }
        return json(res, 200, {
          ok: true,
          id,
          status: finalStatus,
          grantedBounce,
          grantedPoint,
          reply: { id: Number(ins.lastInsertRowid), bugId: id, authorName, content, created: now },
        }), true;
      }
      if (act === 'bug_reply_delete') {
        const id = Number(b.id);
        const replyId = Number(b.replyId);
        if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(replyId) || replyId <= 0) {
          return fail(res, 400, '参数不对'), true;
        }
        const cur = Q.bugById.get(id);
        if (!cur) return fail(res, 404, 'BUG 工单不存在'), true;
        Q.delBugReply.run(replyId, id);
        const latestAt = Number(Q.maxBugReplyTime.get(id)?.t || 0);
        Q.setBugReplied.run(latestAt, Date.now(), id);
        return json(res, 200, { ok: true, id, replyId, repliedAt: latestAt }), true;
      }
      if (act === 'bug_status') {
        const id = Number(b.id);
        const cur = Number.isInteger(id) && id > 0 ? Q.bugById.get(id) : null;
        if (!cur) return fail(res, Number.isInteger(id) && id > 0 ? 404 : 400, Number.isInteger(id) && id > 0 ? 'BUG 工单不存在' : '参数不对'), true;
        const status = b.keepStatus === true ? (cur.status || 'open') : String(b.status || '');
        if (!['open', 'todo', 'resolved', 'ignored'].includes(status)) {
          return fail(res, 400, '参数不对'), true;
        }
        const now = Date.now();
        const note = b.adminNote !== undefined ? cleanText(b.adminNote || '', 300) : (cur.admin_note || '');
        Q.updateBug.run(status, note, now, id);
        let grantedBounce = false;
        let grantedPoint = false;
        let bounceDuplicate = false;
        let pointDuplicate = false;
        const itemLabel = cur.category === '提交建议' ? `建议 #${id}` : `BUG 反馈 #${id}`;
        if (b.grantBounce === true && cur.user_id && deps.grantBounceReward) {
          try {
            const gr = deps.grantBounceReward(cur.user_id, `bug:${id}`, itemLabel);
            if (gr && gr.granted) grantedBounce = true;
            if (gr && gr.duplicate) bounceDuplicate = true;
            if (gr && (gr.granted || gr.duplicate)) Q.setBugRewardBounce.run(now, id);
          } catch {}
        }
        if (b.grantPoint === true && cur.user_id && deps.grantPatrolPointReward) {
          try {
            const gp = deps.grantPatrolPointReward(cur.user_id, `bug_pt:${id}`, itemLabel);
            if (gp && gp.granted) grantedPoint = true;
            if (gp && gp.duplicate) pointDuplicate = true;
            if (gp && (gp.granted || gp.duplicate)) Q.setBugRewardPoint.run(now, id);
          } catch {}
        }
        if ((grantedBounce || grantedPoint) && cur.user_id && deps.notifyUser) {
          const rTxt = [grantedBounce ? '+30s 弹跳动作' : '', grantedPoint ? '+1 执法积分' : ''].filter(Boolean).join('、');
          try {
            deps.notifyUser(cur.user_id, {
              t: 'bug_reply',
              bugId: id,
              status,
              m: `🎉 你的${itemLabel}已被采纳，获赠 ${rTxt}！点右上角「共创」查看`,
            });
          } catch {}
        }
        return json(res, 200, { ok: true, id, status, grantedBounce, grantedPoint, bounceDuplicate, pointDuplicate }), true;
      }
      if (act === 'bug_ai_settings') {
        const r = bugAiQueue.updateSettings({
          mode: b.mode,
          autoReplyOnDeploy: b.autoReplyOnDeploy,
        });
        if (!r.ok) return fail(res, 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'bug_ai_dispatch') {
        const r = bugAiQueue.dispatchFromWorkbench(b.id, b.op, { guidance: b.guidance });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'release_queue_batch') {
        const r = releaseQueue.queueBatchRelease(b.itemIds, (me && me.name) ? me.name : '管理员');
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'release_item_retry') {
        const r = releaseQueue.retryItem(b.id);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'release_item_drop') {
        const r = releaseQueue.dropItem(b.id);
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'release_item_add_manual') {
        const r = releaseQueue.enqueueManual({
          title: b.title,
          moduleId: b.moduleId,
          moduleName: b.moduleName,
          summary: b.summary,
          actorName: (me && me.name) ? me.name : '管理员',
        });
        if (!r.ok) return fail(res, r.code || 400, r.error), true;
        return json(res, 200, r), true;
      }
      if (act === 'bug_delete') {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '参数不对'), true;
        const cur = Q.bugById.get(id);
        if (!cur) return fail(res, 404, 'BUG 工单不存在'), true;
        removeBugImageFiles(safeParseBugImages(cur.images));
        Q.delBug.run(id);
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'material_review') {
        const id = Number(b.id);
        const cur = Number.isInteger(id) && id > 0 ? Q.materialById.get(id) : null;
        if (!cur) return fail(res, Number.isInteger(id) && id > 0 ? 404 : 400, Number.isInteger(id) && id > 0 ? '素材记录不存在' : '参数不对'), true;
        const status = b.keepStatus === true ? (cur.status || 'pending') : String(b.status || '');
        if (!['pending', 'todo', 'approved', 'rejected'].includes(status)) {
          return fail(res, 400, '参数不对'), true;
        }
        const note = b.reviewNote !== undefined ? cleanText(b.reviewNote || '', 500) : (cur.review_note || '');
        const now = Date.now();
        const reviewer = (me && me.name) ? `${me.name}（官方）` : '官方运维';
        const revAt = status === 'pending' ? 0 : now;
        Q.reviewMaterial.run(status, note, status === 'pending' ? '' : reviewer, revAt, now, id);
        let grantedBounce = false;
        let grantedPoint = false;
        let bounceDuplicate = false;
        let pointDuplicate = false;
        if (b.grantBounce === true && cur.user_id && deps.grantBounceReward) {
          try {
            const gr = deps.grantBounceReward(cur.user_id, `material:${id}`, `共创素材 #${id}`);
            if (gr && gr.granted) grantedBounce = true;
            if (gr && gr.duplicate) bounceDuplicate = true;
            if (gr && (gr.granted || gr.duplicate)) Q.setMaterialRewardBounce.run(now, id);
          } catch {}
        }
        if (b.grantPoint === true && cur.user_id && deps.grantPatrolPointReward) {
          try {
            const gp = deps.grantPatrolPointReward(cur.user_id, `material_pt:${id}`, `共创素材 #${id}`);
            if (gp && gp.granted) grantedPoint = true;
            if (gp && gp.duplicate) pointDuplicate = true;
            if (gp && (gp.granted || gp.duplicate)) Q.setMaterialRewardPoint.run(now, id);
          } catch {}
        }
        if (status !== 'pending' && cur.user_id && deps.notifyUser) {
          const rTxt = [grantedBounce ? '+30s 弹跳动作' : '', grantedPoint ? '+1 执法积分' : ''].filter(Boolean).join('、');
          const stMsg = status === 'approved'
            ? (rTxt ? `已采纳并获赠 ${rTxt}` : '已处理完成')
            : (status === 'todo' ? `已加入待办清单${rTxt ? `并获赠 ${rTxt}` : ''}` : '未通过审核');
          try {
            deps.notifyUser(cur.user_id, {
              t: 'bug_reply',
              kind: 'material',
              materialId: id,
              status,
              m: `你提交的校园素材 #${id} ${stMsg}，点右上角「共创」查看`,
            });
          } catch {}
        }
        return json(res, 200, { ok: true, id, status, grantedBounce, grantedPoint, bounceDuplicate, pointDuplicate }), true;
      }
      if (act === 'violation_review') {
        const id = Number(b.id);
        const status = String(b.status || '');
        const wantGrant = b.grantReward !== false;
        if (!Number.isInteger(id) || id <= 0 || !['pending', 'verified', 'rejected'].includes(status)) {
          return fail(res, 400, '参数不对'), true;
        }
        const cur = Q.violationById.get(id);
        if (!cur) return fail(res, 404, '举报记录不存在'), true;
        const note = cleanText(b.adminNote || '', 400);
        const now = Date.now();
        const reviewer = (me && me.name) ? `${me.name}（官方）` : '官方运维';
        let rewarded = Number(cur.rewarded) === 1 ? 1 : 0;
        let duplicateReward = false;
        if (status === 'verified' && wantGrant && !rewarded && cur.reporter_id > 0 && deps.grantPatrolPointReward) {
          const incKey = `vr_incident:${cur.incident_key || `id:${id}`}`;
          const gr = deps.grantPatrolPointReward(cur.reporter_id, incKey, `${VIOLATION_CAT_LABELS[cur.category] || '违规'}举报 #${id}`);
          if (gr && gr.granted) {
            rewarded = 1;
          } else if (gr && gr.duplicate) {
            duplicateReward = true;
          }
        }
        const finalNote = note || (status === 'verified'
          ? (rewarded ? '已核实属实，已向首位举报人发放 +1 执法金点' : (duplicateReward ? '已核实属实（同事件奖励已发放给首位执法者）' : '已核实归档'))
          : '');
        Q.reviewViolation.run(status, rewarded, finalNote, status === 'pending' ? '' : reviewer, status === 'pending' ? 0 : now, now, id);
        if (status !== 'pending' && cur.reporter_id && deps.notifyUser) {
          try {
            deps.notifyUser(cur.reporter_id, {
              t: 'bug_reply',
              kind: 'violation',
              violationId: id,
              status,
              m: status === 'verified'
                ? (rewarded
                  ? `✅ 你的违规举报 #${id} 已核实属实！作为首位执法者获得 +1 执法金点！`
                  : `✅ 你的违规举报 #${id} 已核实处理（该违规行为奖励已发放给首位执法者）`)
                : `你的违规举报 #${id} 未通过核实：${finalNote || '暂未发现违规事实'}`,
            });
          } catch {}
        }
        return json(res, 200, { ok: true, id, status, rewarded: rewarded === 1, duplicateReward }), true;
      }
      if (act === 'violation_delete') {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '参数不对'), true;
        const cur = Q.violationById.get(id);
        if (!cur) return fail(res, 404, '举报记录不存在'), true;
        try {
          const imgs = JSON.parse(cur.images || '[]');
          if (Array.isArray(imgs) && imgs.length) removeBugImageFiles(imgs);
        } catch {}
        Q.delViolation.run(id);
        return json(res, 200, { ok: true }), true;
      }
      if (act === 'material_delete') {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '参数不对'), true;
        const cur = Q.materialById.get(id);
        if (!cur) return fail(res, 404, '素材记录不存在'), true;
        removeMaterialImageFiles(safeParseMaterialImages(cur.images));
        Q.delMaterial.run(id);
        return json(res, 200, { ok: true }), true;
      }
      return fail(res, 400, '不支持的操作'), true;
    }

    return false;
  }

  return {
    handle,
    signToken,
    verifyToken,
    getTokenVersion,
    revokeAllTokens,
    buildWorkbenchUrl,
    sendWebhookCard,
    notifyEventSubmission,
    notifyVerifyRequest,
    notifyNameChangeRequest,
    notifyModAppeal,
    notifyPostReport,
    notifyFeedbackPost,
    notifySevereModerationAlert,
    notifySecurityAlert,
    notifyBugReport,
    syncFeishuBitableKb,
    queryXiaoxiaoKnowledge,
    getPublicAiCfg: getXiaoxiaoAiCfg,
    resolveCompletionsEndpoint,
    getPublicAiQuota: getQuotaSnapshot,
    bumpPublicAiUsage: (userId, totalTokens) => Q.bumpUserUsage.run(getTodayKey(), userId, Number(totalTokens) || 0, Date.now()),
    enqueueStudioProposalToReleaseQueue: (proposal, modInfo) => releaseQueue.enqueueFromStudioProposal(proposal, modInfo),
    releaseQueue,
    getContentSnapshot: () => {
      let npcs = [];
      const npcZones = Array.isArray(npcApi.NPC_ZONES) ? npcApi.NPC_ZONES : [];
      try {
        const zoneNameById = new Map(npcZones.map((z) => [z.id, z.name]));
        const localRows = db.prepare('SELECT id, zone, npc, line, enabled, updated FROM npc_dialogues WHERE enabled = 1 ORDER BY id DESC LIMIT 200').all();
        npcs = localRows.map((x) => ({
          id: x.id,
          zone: x.zone || '',
          zoneName: zoneNameById.get(x.zone) || x.zone || '',
          npc: x.npc || '',
          line: x.line || '',
          updated: x.updated || 0,
        }));
      } catch {}
      const kb = Q.listLocalKb.all().map((k) => ({ id: k.id, category: k.category || '校园常识', title: k.title || '', content: k.content || '', tags: k.tags || '', updated: k.updated || 0 }));
      return { npcs, kb, npcZones };
    },
    publishContentProposal: (kind, payload) => {
      if (kind === 'npc') {
        return npcApi.addDialogue({
          zone: payload.zone || '',
          npc: payload.npc || '',
          line: payload.line || '',
          enabled: true,
        });
      }
      if (kind === 'kb') {
        const cat = cleanText(payload.category || '校园常识', 30) || '校园常识';
        const tit = cleanText(payload.title || '', 120);
        const cnt = cleanText(payload.content || '', 1200);
        const tags = cleanText(payload.tags || '', 120);
        if (!tit || !cnt) return { ok: false, error: '知识库标题与内容不能为空' };
        Q.addLocalKb.run(cat, tit, cnt, tags, Date.now());
        return { ok: true };
      }
      return { ok: false, error: '不支持的内容类型' };
    },
  };
}

module.exports = { createFeishuBridge, parseBitableRecord };
