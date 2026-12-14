// 账号与后端服务（服务器端）：node:sqlite 存数据，不依赖第三方包。被 tools/serve.js（开发）和 tools/server.js（上线）共用。
// 数据库默认在 campus/db/campus.db，可用环境变量 CAMPUS_DB 指定。
// 管理命令：node tools/api.js admin 用户名     设为管理员
//           node tools/api.js ban|unban 用户名  封禁 / 解封
//           node tools/api.js backup 文件路径    备份数据库（服务运行中也安全）
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const mailer = require('./mailer');
const { createEventsApi } = require('../../activities-system/server/events-api');
const { createFeishuBridge } = require('../../activities-system/server/adapters/feishu-adapter');
const { createCommunityApi } = require('./community-api');
const { createStudyApi, normalizeStudyTags, parseStudyTagsJson } = require('./study-api');
const { createWardrobeApi } = require('../../avatar-studio/server/wardrobe-api');
const { createDecoApi } = require('./deco-api');
const { createContentFilter } = require('./content-filter');
const { createAliyunModeration } = require('./moderation-adapter');
const { createAliyunCaptcha } = require('./captcha-adapter');
const { createAnalytics } = require('./analytics');
const { createNameAiAuditor } = require('./name-ai-audit');
const { createStudioCloud } = require('../../avatar-studio/server/studio-cloud');
const { grantBounceReward, grantPoundReward, grantPatrolPointReward } = require('../../minigames-system/patrol-qte/server/patrol-logic');
const { normalizePixelId, isValidPixelId, allocateUniquePixelId } = require('./pixel-id');
const corridorAC = require('../../minigames-system/patrol-qte/server/corridor-anticheat');
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? +process.env[k] : d);
const CFG = {
  dbPath: process.env.CAMPUS_DB || path.join(__dirname, '..', 'db', 'campus.db'),
  sessionDays: 30,
  adminSessionHours: Math.max(1, Math.min(168, env('ADMIN_SESSION_HOURS', 24))), // 管理员独立短效会话（默认 24 小时）
  maxBody: 8 * 1024,
  sayMax: 60,
  sayGapMs: env('SAY_GAP_MS', 1500),
  authPerMin: env('AUTH_PER_MIN', 10),  // 每个 IP 每分钟最多尝试登录/注册次数（校园网多人共用出口 IP，上线时调大）
  secureCookie: process.env.SECURE_COOKIE === '1',   // 上线走 https 时设为 1
  trustProxy: process.env.ONLINE_TRUST_PROXY === '1',
  bannedWordsFile: path.join(__dirname, 'banned-words.txt'),  // 每行一个词，# 开头是注释
};
fs.mkdirSync(path.dirname(CFG.dbPath), { recursive: true });
const db = new DatabaseSync(CFG.dbPath);
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA cache_size=-32768; PRAGMA temp_store=MEMORY;');
// 旧版（按位置立牌）的表：改名保留，不删数据
if (db.prepare("SELECT 1 FROM pragma_table_info('posts') WHERE name = 'x'").get()) {
  db.exec('DROP INDEX IF EXISTS posts_xy; DROP INDEX IF EXISTS posts_created; DROP INDEX IF EXISTS replies_post;' +
    'ALTER TABLE reports RENAME TO reports_v1; ALTER TABLE replies RENAME TO replies_v1; ALTER TABLE posts RENAME TO posts_v1;');
}
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user', banned INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, board TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0, reports INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS posts_board ON posts(board, hidden, pinned DESC, last DESC);
CREATE TABLE IF NOT EXISTS replies(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), user_id INTEGER NOT NULL REFERENCES users(id),
  text TEXT NOT NULL, created INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS replies_post_idx ON replies(post_id);
CREATE TABLE IF NOT EXISTS reports(post_id INTEGER NOT NULL REFERENCES posts(id), user_id INTEGER NOT NULL REFERENCES users(id), created INTEGER NOT NULL,
  PRIMARY KEY(post_id, user_id));`);
// 新增列/表（只加不删）：游戏ID gid、登录账号 account、老账号一次性重置标记 legacy_reset_used、认证状态 vstatus(none|pending|student|alumni)、外观 skin(PNG dataURL)+skinh(哈希)、学生卡头像 avatar、绑定邮箱 email、上次下线位置与视角 last_state、界面语言 lang(zh|en|fr)、个人主页资料(real_name/gender/college/grad_year/bio/signature)、邮箱验证码表 email_codes、好友关系表 friendships
for (const [col, def] of [
  ['gid', 'TEXT'], ['account', 'TEXT'], ['legacy_reset_used', 'INTEGER NOT NULL DEFAULT 0'],
  ['vstatus', "TEXT NOT NULL DEFAULT 'none'"], ['skin', 'TEXT'], ['skinh', 'TEXT'],
  ['avatar', 'TEXT'], ['email', 'TEXT'], ['last_state', 'TEXT'], ['lang', 'TEXT'],
  ['real_name', 'TEXT'], ['gender', 'TEXT'], ['college', 'TEXT'], ['grad_year', 'TEXT'], ['bio', 'TEXT'], ['signature', 'TEXT'],
  ['name_verified', 'INTEGER NOT NULL DEFAULT 0'], ['name_verified_at', 'INTEGER NOT NULL DEFAULT 0'], ['name_verified_by', "TEXT NOT NULL DEFAULT ''"],
  ['cocreator', 'INTEGER NOT NULL DEFAULT 0'], ['studio_reviewer', 'INTEGER NOT NULL DEFAULT 0'],
  ['muted_until', 'INTEGER NOT NULL DEFAULT 0'], ['mute_reason', "TEXT NOT NULL DEFAULT ''"],
  ['reg_ip', "TEXT NOT NULL DEFAULT ''"], ['last_ip', "TEXT NOT NULL DEFAULT ''"],
  ['study_tags', "TEXT NOT NULL DEFAULT '[]'"],
  ['wardrobe_json', "TEXT NOT NULL DEFAULT ''"],
])
  if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = ?").get(col)) db.exec('ALTER TABLE users ADD COLUMN ' + col + ' ' + def);
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_gid ON users(gid);
CREATE UNIQUE INDEX IF NOT EXISTS users_account ON users(account COLLATE NOCASE) WHERE account IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_skinh ON users(skinh) WHERE skinh IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_name_verified ON users(name_verified, created DESC);
CREATE INDEX IF NOT EXISTS users_reg_ip ON users(reg_ip) WHERE reg_ip != '';
CREATE INDEX IF NOT EXISTS users_last_ip ON users(last_ip) WHERE last_ip != '';
CREATE TABLE IF NOT EXISTS name_change_requests(
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  old_name TEXT NOT NULL,
  new_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewer_name TEXT NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS name_req_status ON name_change_requests(status, created ASC);
CREATE INDEX IF NOT EXISTS name_req_user ON name_change_requests(user_id, created DESC);
CREATE TABLE IF NOT EXISTS verifs(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, img TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS verif_records(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  img_file TEXT NOT NULL DEFAULT '',
  img_data TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL DEFAULT 0,
  reviewed_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS verif_records_user ON verif_records(user_id, created DESC);
CREATE INDEX IF NOT EXISTS verif_records_status ON verif_records(status, created DESC);
CREATE TABLE IF NOT EXISTS email_codes(email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, purpose TEXT NOT NULL, expires INTEGER NOT NULL, sent_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS corridor_scores(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  best_ms INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS corridor_scores_rank ON corridor_scores(best_ms ASC, updated ASC);
CREATE TABLE IF NOT EXISTS corridor_scores_diff(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  difficulty TEXT NOT NULL,
  best_ms INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1,
  updated INTEGER NOT NULL,
  PRIMARY KEY(user_id, difficulty)
);
CREATE INDEX IF NOT EXISTS corridor_scores_diff_rank ON corridor_scores_diff(difficulty, best_ms ASC, updated ASC);
CREATE TABLE IF NOT EXISTS corridor_scores_tech(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  difficulty TEXT NOT NULL,
  best_ms INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1,
  reason TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL,
  PRIMARY KEY(user_id, difficulty)
);
CREATE INDEX IF NOT EXISTS corridor_scores_tech_rank ON corridor_scores_tech(difficulty, best_ms ASC, updated ASC);
CREATE TABLE IF NOT EXISTS corridor_cheat_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 0,
  user_name TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'easy',
  reason TEXT NOT NULL,
  cum_ms INTEGER NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS corridor_cheat_logs_ts ON corridor_cheat_logs(created DESC);
CREATE TABLE IF NOT EXISTS friendships(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  UNIQUE(requester_id, addressee_id)
);
CREATE INDEX IF NOT EXISTS friendships_req ON friendships(requester_id, status);
CREATE INDEX IF NOT EXISTS friendships_add ON friendships(addressee_id, status);
CREATE TABLE IF NOT EXISTS friend_remarks(
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  remark TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL,
  PRIMARY KEY(owner_user_id, target_user_id)
);
CREATE INDEX IF NOT EXISTS friend_remarks_owner ON friend_remarks(owner_user_id);
CREATE TABLE IF NOT EXISTS friend_xhs_meets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  landmark_id TEXT NOT NULL,
  pose_id TEXT NOT NULL,
  caption TEXT NOT NULL,
  sender_code TEXT NOT NULL,
  receiver_code TEXT NOT NULL,
  created INTEGER NOT NULL,
  read_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS friend_xhs_meets_recv ON friend_xhs_meets(receiver_id, created DESC);
CREATE INDEX IF NOT EXISTS friend_xhs_meets_send ON friend_xhs_meets(sender_id, created DESC);
CREATE TABLE IF NOT EXISTS admin_audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  actor_id INTEGER NOT NULL DEFAULT 0,
  actor_name TEXT NOT NULL DEFAULT '',
  auth_via TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  ok INTEGER NOT NULL DEFAULT 1,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_audit_ts ON admin_audit_log(ts DESC);
CREATE TABLE IF NOT EXISTS security_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'attack',
  severity TEXT NOT NULL DEFAULT 'orange',
  title TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL DEFAULT 0,
  user_name TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS security_events_ts ON security_events(created DESC);
CREATE INDEX IF NOT EXISTS security_events_cat ON security_events(category, created DESC);`);
for (const [col, def] of [
  ['status', "TEXT NOT NULL DEFAULT 'pending'"],
  ['reviewed_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['reviewed_by', "TEXT NOT NULL DEFAULT ''"],
]) {
  if (!db.prepare("SELECT 1 FROM pragma_table_info('verifs') WHERE name = ?").get(col)) {
    db.exec('ALTER TABLE verifs ADD COLUMN ' + col + ' ' + def);
  }
}
const VERIF_UPLOADS_DIR = path.join(path.dirname(CFG.dbPath), 'verif_uploads');
fs.mkdirSync(VERIF_UPLOADS_DIR, { recursive: true });
const VERIF_MEDIA_NAME_RE = /^verif_\d{1,9}_\d{10,16}_[0-9a-f]{12}\.(?:png|jpg)$/;
function decodeVerifDataUrl(raw) {
  const mm = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+\/=]+)$/.exec(String(raw || ''));
  if (!mm || mm[2].length > 2.2 * 1024 * 1024) return { ok: false, error: '图片格式不对或太大（PNG/JPG，2MB 内）' };
  const buf = Buffer.from(mm[2], 'base64');
  const isPng = mm[1] === 'png';
  const okMagic = isPng
    ? buf.subarray(0, 4).toString('hex') === '89504e47'
    : buf.subarray(0, 2).toString('hex') === 'ffd8';
  if (!okMagic) return { ok: false, error: '图片文件已损坏' };
  return { ok: true, ext: isPng ? 'png' : 'jpg', mime: isPng ? 'image/png' : 'image/jpeg', buf };
}
function saveVerifImageFile(userId, ext, buf, now) {
  const fname = `verif_${Number(userId)}_${Number(now)}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(VERIF_UPLOADS_DIR, fname), buf);
  return fname;
}
// 兼容无损迁移：将旧 verifs 表中尚未归档的记录迁入永久实名留存表 verif_records（绝不删除旧记录）
try {
  const legacyVerifs = db.prepare('SELECT v.user_id, v.img, v.created, v.status, v.reviewed_at, v.reviewed_by FROM verifs v').all();
  const hasRec = db.prepare('SELECT 1 FROM verif_records WHERE user_id = ? AND created = ? LIMIT 1');
  const insRec = db.prepare('INSERT INTO verif_records(user_id, img_file, img_data, status, created, reviewed_at, reviewed_by) VALUES(?, ?, ?, ?, ?, ?, ?)');
  for (const row of legacyVerifs) {
    if (hasRec.get(row.user_id, row.created)) continue;
    let fname = '';
    let fallbackData = '';
    const dec = decodeVerifDataUrl(row.img);
    if (dec.ok) {
      try { fname = saveVerifImageFile(row.user_id, dec.ext, dec.buf, row.created); } catch { fallbackData = String(row.img || ''); }
    } else {
      fallbackData = String(row.img || '');
    }
    const st = ['pending', 'student', 'alumni', 'rejected', 'superseded'].includes(row.status) ? row.status : 'pending';
    insRec.run(row.user_id, fname, fallbackData, st, row.created, Number(row.reviewed_at || 0), String(row.reviewed_by || ''));
  }
} catch (e) {
  console.error('verif_records migration warning:', e.message);
}
const _qGidExists = db.prepare('SELECT 1 FROM users WHERE gid = ?');
function newGid() { for (;;) { const g = String(10000000 + crypto.randomInt(90000000)); if (!_qGidExists.get(g)) return g; } }
{
  const missingGids = db.prepare('SELECT id FROM users WHERE gid IS NULL').all();
  if (missingGids.length) {
    const updGid = db.prepare('UPDATE users SET gid = ? WHERE id = ?');
    db.exec('BEGIN');
    try {
      for (const r of missingGids) updGid.run(newGid(), r.id);
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  }
}
// 玩家专属特殊符号像素 ID 列迁移与自动随机回填（唯一、允许用户自定义/重随）
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'pixel_id'").get()) {
  db.exec("ALTER TABLE users ADD COLUMN pixel_id TEXT NOT NULL DEFAULT ''");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_pixel_id_uniq ON users(pixel_id) WHERE pixel_id <> ''");
const _qPixelIdExists = db.prepare("SELECT 1 FROM users WHERE pixel_id = ? AND pixel_id <> ''");
function newPixelId() {
  return allocateUniquePixelId((cand) => Boolean(_qPixelIdExists.get(cand)));
}
{
  const rows = db.prepare('SELECT id, pixel_id FROM users').all();
  const usedPids = new Set();
  const needBackfill = [];
  for (const r of rows) {
    if (r.pixel_id && isValidPixelId(r.pixel_id)) usedPids.add(r.pixel_id);
    else needBackfill.push(r.id);
  }
  if (needBackfill.length) {
    const updPid = db.prepare('UPDATE users SET pixel_id = ? WHERE id = ?');
    db.exec('BEGIN');
    try {
      for (const uid of needBackfill) {
        const pid = allocateUniquePixelId((cand) => usedPids.has(cand));
        usedPids.add(pid);
        updPid.run(pid, uid);
      }
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  }
}
// 老账号兼容迁移：此前未区分登录账号与 ID（昵称）的用户，自动以原用户名回填登录账号并保留 1 次重置账号与昵称的机会
db.prepare('UPDATE users SET account = name, legacy_reset_used = 0 WHERE account IS NULL').run();
// 一次性迁移：将当前线上老版本玩家的原有 ID（users.name）自动回填为「本人仅自己可见的私密备注」与「已有好友的初始私密备注」
// 仅执行一次且使用 INSERT OR IGNORE（绝不覆盖用户手动修改或清空后的备注）
db.exec(`
CREATE TABLE IF NOT EXISTS schema_migrations(
  key TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
`);
try {
  const migKey = 'backfill_legacy_name_to_remarks_v1';
  const alreadyMigrated = db.prepare('SELECT 1 FROM schema_migrations WHERE key = ?').get(migKey);
  if (!alreadyMigrated) {
    const isLegacyPlayerName = (raw) => {
      const s = String(raw || '').replace(/\n+/g, ' ').trim();
      if (!s || /^u_\d{8}$/i.test(s)) return '';
      return s.slice(0, 20);
    };
    const nowTs = Date.now();
    const insRemark = db.prepare('INSERT OR IGNORE INTO friend_remarks(owner_user_id, target_user_id, remark, updated) VALUES(?, ?, ?, ?)');
    const allUsers = db.prepare('SELECT id, name FROM users').all();
    const nameById = new Map();
    const acceptedPairs = db.prepare("SELECT requester_id, addressee_id FROM friendships WHERE status = 'accepted'").all();
    db.exec('BEGIN');
    try {
      for (const u of allUsers) {
        const uid = Number(u.id || 0);
        const leg = isLegacyPlayerName(u.name);
        if (uid > 0 && leg) {
          nameById.set(uid, leg);
          insRemark.run(uid, uid, leg, nowTs);
        }
      }
      for (const fp of acceptedPairs) {
        const a = Number(fp.requester_id || 0);
        const b = Number(fp.addressee_id || 0);
        if (a <= 0 || b <= 0 || a === b) continue;
        const nameA = nameById.get(a);
        const nameB = nameById.get(b);
        if (nameB) insRemark.run(a, b, nameB, nowTs);
        if (nameA) insRemark.run(b, a, nameA, nowTs);
      }
      db.prepare('INSERT INTO schema_migrations(key, applied_at) VALUES(?, ?)').run(migKey, nowTs);
      db.exec('COMMIT');
    } catch (txErr) {
      try { db.exec('ROLLBACK'); } catch {}
      throw txErr;
    }
  }
} catch (e) {
  console.error('legacy name -> remarks migration warning:', e.message);
}
// hidden：0 正常，1 被举报隐藏，2 作者或管理员删除
const Q = {
  userByAccount: db.prepare('SELECT * FROM users WHERE account = ? COLLATE NOCASE'),
  userByName: db.prepare('SELECT * FROM users WHERE name = ?'),
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  userByPixelId: db.prepare("SELECT id, pixel_id FROM users WHERE pixel_id = ? AND pixel_id <> ''"),
  setUserPixelId: db.prepare('UPDATE users SET pixel_id = ? WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users(account, name, pass, created, gid, pixel_id, legacy_reset_used) VALUES(?, ?, ?, ?, ?, ?, 1)'),
  addUserWithEmail: db.prepare('INSERT INTO users(account, name, pass, created, gid, pixel_id, email, vstatus, legacy_reset_used) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1)'),
  setUserRegIp: db.prepare('UPDATE users SET reg_ip = ?, last_ip = ? WHERE id = ?'),
  setUserLastIp: db.prepare('UPDATE users SET last_ip = ? WHERE id = ?'),
  usersByIp: db.prepare("SELECT id, account, name, gid, pixel_id, role, vstatus, banned, muted_until, email, created, reg_ip, last_ip FROM users WHERE (reg_ip = ? OR last_ip = ?) AND role != 'admin' ORDER BY created DESC, id DESC LIMIT 10"),
  userById: db.prepare('SELECT id, account, name, role, cocreator, studio_reviewer, gid, pixel_id, vstatus, skinh, avatar, email, last_state, lang, real_name, gender, college, grad_year, bio, signature, study_tags, legacy_reset_used, banned, muted_until, mute_reason, name_verified, name_verified_at, name_verified_by, created, reg_ip, last_ip FROM users WHERE id = ?'),
  userByGid: db.prepare('SELECT id, name, role, gid, pixel_id, vstatus, skinh, avatar, email, last_state, lang, real_name, gender, college, grad_year, bio, signature, study_tags, banned, name_verified FROM users WHERE gid = ?'),
  legacyResetAccount: db.prepare('UPDATE users SET account = ?, name = ?, legacy_reset_used = 1 WHERE id = ? AND legacy_reset_used = 0'),
  legacyResetAccountOnly: db.prepare('UPDATE users SET account = ?, legacy_reset_used = 1 WHERE id = ? AND legacy_reset_used = 0'),
  setProfileBasic: db.prepare('UPDATE users SET gender = ?, college = ? WHERE id = ?'),
  setStudyTags: db.prepare('UPDATE users SET study_tags = ? WHERE id = ?'),
  setProfile: db.prepare('UPDATE users SET gender = ?, college = ?, grad_year = ?, bio = ?, signature = ? WHERE id = ?'),
  setProfileWithName: db.prepare('UPDATE users SET name = ?, gender = ?, college = ?, grad_year = ?, bio = ?, signature = ? WHERE id = ?'),
  setUserName: db.prepare('UPDATE users SET name = ? WHERE id = ?'),
  setUserNameVerified: db.prepare('UPDATE users SET name = ?, name_verified = 1, name_verified_at = ?, name_verified_by = ? WHERE id = ?'),
  setNameVerified: db.prepare('UPDATE users SET name_verified = ?, name_verified_at = ?, name_verified_by = ? WHERE id = ?'),
  countAllUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
  countVerifiedUsers: db.prepare('SELECT COUNT(*) AS n FROM users WHERE name_verified = 1'),
  countUnverifiedUsers: db.prepare('SELECT COUNT(*) AS n FROM users WHERE name_verified = 0'),
  pendingNameReqByUser: db.prepare("SELECT * FROM name_change_requests WHERE user_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1"),
  latestNameReviewByUser: db.prepare("SELECT * FROM name_change_requests WHERE user_id = ? AND status IN ('approved', 'rejected') ORDER BY reviewed_at DESC, id DESC LIMIT 1"),
  pendingNameReqByNewName: db.prepare("SELECT * FROM name_change_requests WHERE status = 'pending' AND new_name = ? COLLATE NOCASE LIMIT 1"),
  nameReqById: db.prepare('SELECT * FROM name_change_requests WHERE id = ?'),
  addNameReq: db.prepare("INSERT INTO name_change_requests(user_id, old_name, new_name, status, created) VALUES(?, ?, ?, 'pending', ?)"),
  updatePendingNameReq: db.prepare("UPDATE name_change_requests SET old_name = ?, new_name = ?, created = ? WHERE id = ? AND status = 'pending'"),
  cancelPendingNameReqsByUser: db.prepare("UPDATE name_change_requests SET status = 'cancelled', reviewed_at = ? WHERE user_id = ? AND status = 'pending'"),
  finishNameReq: db.prepare("UPDATE name_change_requests SET status = ?, reviewer_name = ?, review_note = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'"),
  listPendingNameReqs: db.prepare(`SELECT r.id, r.user_id, r.old_name, r.new_name, r.status, r.created,
      u.name AS current_name, u.account, u.gid, u.vstatus, u.banned, u.name_verified
    FROM name_change_requests r JOIN users u ON u.id = r.user_id
    WHERE r.status = 'pending'
    ORDER BY r.created ASC, r.id ASC LIMIT 200`),
  listRecentNameReqs: db.prepare(`SELECT r.id, r.user_id, r.old_name, r.new_name, r.status, r.reviewer_name, r.review_note, r.created, r.reviewed_at,
      u.name AS current_name, u.gid
    FROM name_change_requests r JOIN users u ON u.id = r.user_id
    WHERE r.status IN ('approved', 'rejected')
    ORDER BY r.reviewed_at DESC, r.id DESC LIMIT 60`),
  countPendingNameReqs: db.prepare("SELECT COUNT(*) AS n FROM name_change_requests WHERE status = 'pending'"),
  searchUsers: db.prepare(`SELECT u.id, u.name, u.role, u.gid, u.pixel_id, u.vstatus, u.email, u.skinh, u.avatar, u.real_name, u.gender, u.college, u.grad_year, u.bio, u.signature
    FROM users u
    LEFT JOIN friend_remarks fr ON fr.owner_user_id = ? AND fr.target_user_id = u.id
    WHERE u.banned = 0 AND u.id != ? AND (COALESCE(fr.remark,'') LIKE ? OR COALESCE(u.college,'') LIKE ? OR u.pixel_id = ? OR u.pixel_id LIKE ? OR u.gid = ?)
    ORDER BY (u.pixel_id = ?) DESC, (COALESCE(fr.remark,'') != '') DESC, u.id ASC LIMIT 24`),
  friendPair: db.prepare('SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?) LIMIT 1'),
  friendById: db.prepare('SELECT * FROM friendships WHERE id = ?'),
  addFriendReq: db.prepare("INSERT INTO friendships(requester_id, addressee_id, status, note, created, updated) VALUES(?, ?, 'pending', ?, ?, ?)"),
  acceptFriendReq: db.prepare("UPDATE friendships SET status = 'accepted', updated = ? WHERE id = ?"),
  delFriendById: db.prepare('DELETE FROM friendships WHERE id = ?'),
  delFriendPair: db.prepare('DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)'),
  getFriendRemark: db.prepare('SELECT remark FROM friend_remarks WHERE owner_user_id = ? AND target_user_id = ?'),
  listFriendRemarks: db.prepare("SELECT target_user_id, remark FROM friend_remarks WHERE owner_user_id = ? AND remark != ''"),
  upsertFriendRemark: db.prepare('INSERT INTO friend_remarks(owner_user_id, target_user_id, remark, updated) VALUES(?, ?, ?, ?) ON CONFLICT(owner_user_id, target_user_id) DO UPDATE SET remark = excluded.remark, updated = excluded.updated'),
  delFriendRemark: db.prepare('DELETE FROM friend_remarks WHERE owner_user_id = ? AND target_user_id = ?'),
  delFriendRemarksPair: db.prepare('DELETE FROM friend_remarks WHERE (owner_user_id = ? AND target_user_id = ?) OR (owner_user_id = ? AND target_user_id = ?)'),
  listAcceptedFriends: db.prepare(`SELECT f.id AS fid, f.updated AS since,
      u.id, u.name, u.role, u.gid, u.pixel_id, u.vstatus, u.email, u.skinh, u.avatar, u.real_name, u.gender, u.college, u.grad_year, u.bio, u.signature
    FROM friendships f
    JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status = 'accepted' AND u.banned = 0
    ORDER BY f.updated DESC LIMIT 200`),
  listIncomingReqs: db.prepare(`SELECT f.id AS request_id, f.note, f.created,
      u.id, u.name, u.role, u.gid, u.pixel_id, u.vstatus, u.email, u.skinh, u.avatar, u.real_name, u.gender, u.college, u.grad_year, u.bio, u.signature
    FROM friendships f JOIN users u ON u.id = f.requester_id
    WHERE f.addressee_id = ? AND f.status = 'pending' AND u.banned = 0
    ORDER BY f.created DESC LIMIT 60`),
  listOutgoingReqs: db.prepare(`SELECT f.id AS request_id, f.note, f.created,
      u.id, u.name, u.role, u.gid, u.pixel_id, u.vstatus, u.email, u.skinh, u.avatar, u.real_name, u.gender, u.college, u.grad_year, u.bio, u.signature
    FROM friendships f JOIN users u ON u.id = f.addressee_id
    WHERE f.requester_id = ? AND f.status = 'pending' AND u.banned = 0
    ORDER BY f.created DESC LIMIT 60`),
  countAcceptedFriends: db.prepare("SELECT COUNT(*) AS n FROM friendships WHERE (requester_id = ? OR addressee_id = ?) AND status = 'accepted'"),
  countPendingIncoming: db.prepare("SELECT COUNT(*) AS n FROM friendships f JOIN users u ON u.id = f.requester_id WHERE f.addressee_id = ? AND f.status = 'pending' AND u.banned = 0"),
  countPendingOutgoing: db.prepare("SELECT COUNT(*) AS n FROM friendships WHERE requester_id = ? AND status = 'pending'"),
  addXhsMeet: db.prepare(`INSERT INTO friend_xhs_meets(sender_id, receiver_id, landmark_id, pose_id, caption, sender_code, receiver_code, created, read_at)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, 0)`),
  getXhsMeetById: db.prepare('SELECT * FROM friend_xhs_meets WHERE id = ?'),
  listXhsMeetsForUser: db.prepare(`SELECT * FROM friend_xhs_meets
    WHERE sender_id = ? OR receiver_id = ?
    ORDER BY created DESC, id DESC LIMIT 30`),
  lastXhsMeetBetween: db.prepare(`SELECT id, landmark_id, pose_id, created FROM friend_xhs_meets
    WHERE sender_id = ? AND receiver_id = ?
    ORDER BY created DESC, id DESC LIMIT 1`),
  countUnreadXhsMeets: db.prepare('SELECT COUNT(*) AS n FROM friend_xhs_meets WHERE receiver_id = ? AND read_at = 0'),
  markXhsMeetRead: db.prepare('UPDATE friend_xhs_meets SET read_at = ? WHERE id = ? AND receiver_id = ? AND read_at = 0'),
  countRecentXhsMeetsBySender: db.prepare('SELECT COUNT(*) AS n FROM friend_xhs_meets WHERE sender_id = ? AND created > ?'),
  setPass: db.prepare('UPDATE users SET pass = ? WHERE id = ?'),
  addAdminAudit: db.prepare('INSERT INTO admin_audit_log(ts, actor_id, actor_name, auth_via, ip, method, path, action, target, ok, detail) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  listAdminAudit: db.prepare('SELECT id, ts, actor_id, actor_name, auth_via, ip, method, path, action, target, ok, detail FROM admin_audit_log ORDER BY id DESC LIMIT ?'),
  pruneAdminAudit: db.prepare('DELETE FROM admin_audit_log WHERE id < (SELECT COALESCE(MAX(id), 0) - 5000 FROM admin_audit_log)'),
  setEmail: db.prepare('UPDATE users SET email = ? WHERE id = ?'),
  setSkin: db.prepare('UPDATE users SET skin = ?, skinh = ? WHERE id = ?'),
  setAvatar: db.prepare('UPDATE users SET avatar = ? WHERE id = ?'),
  setLastState: db.prepare('UPDATE users SET last_state = ? WHERE id = ?'),
  setLang: db.prepare('UPDATE users SET lang = ? WHERE id = ?'),
  skinByHash: db.prepare('SELECT skin FROM users WHERE skinh = ? LIMIT 1'),
  setV: db.prepare('UPDATE users SET vstatus = ? WHERE id = ?'),
  addVerifRecord: db.prepare("INSERT INTO verif_records(user_id, img_file, img_data, status, created) VALUES(?, ?, '', 'pending', ?)"),
  supersedePendingVerifRecords: db.prepare("UPDATE verif_records SET status = 'superseded', reviewed_at = ?, reviewed_by = '用户重新提交' WHERE user_id = ? AND status = 'pending'"),
  finishPendingVerifRecords: db.prepare("UPDATE verif_records SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE user_id = ? AND status = 'pending'"),
  finishLegacyVerif: db.prepare("UPDATE verifs SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE user_id = ? AND status = 'pending'"),
  verifRecordById: db.prepare('SELECT id, user_id, img_file, img_data, status, created, reviewed_at, reviewed_by FROM verif_records WHERE id = ?'),
  countVerifByStatus: db.prepare('SELECT status, COUNT(*) AS n FROM verif_records GROUP BY status'),
  countVerifByUserAll: db.prepare('SELECT user_id, COUNT(*) AS n FROM verif_records GROUP BY user_id'),
  getEmailCode: db.prepare('SELECT * FROM email_codes WHERE email = ?'),
  putEmailCode: db.prepare('INSERT OR REPLACE INTO email_codes(email, code_hash, purpose, expires, sent_at, tries) VALUES(?, ?, ?, ?, ?, 0)'),
  incEmailCodeTry: db.prepare('UPDATE email_codes SET tries = tries + 1 WHERE email = ?'),
  delEmailCode: db.prepare('DELETE FROM email_codes WHERE email = ?'),
  purgeEmailCodes: db.prepare('DELETE FROM email_codes WHERE expires <= ?'),
  addSession: db.prepare('INSERT INTO sessions(hash, user_id, expires) VALUES(?, ?, ?)'),
  session: db.prepare('SELECT u.id, u.name, u.role, u.cocreator, u.studio_reviewer, u.gid, u.pixel_id, u.banned FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE hash = ?'),
  delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
  setRole: db.prepare('UPDATE users SET role = ? WHERE name = ? OR account = ? COLLATE NOCASE'),
  setBanned: db.prepare('UPDATE users SET banned = ? WHERE name = ? OR account = ? COLLATE NOCASE'),
  topCorridorScores: db.prepare(`SELECT s.user_id, s.best_ms, s.runs, s.updated, u.name, u.gid, u.vstatus
    FROM corridor_scores s JOIN users u ON u.id = s.user_id
    WHERE u.banned = 0 ORDER BY s.best_ms ASC, s.updated ASC LIMIT 20`),
  myCorridorScore: db.prepare('SELECT best_ms, runs, updated FROM corridor_scores WHERE user_id = ?'),
  myCorridorRank: db.prepare(`SELECT COUNT(*) + 1 AS rk FROM corridor_scores s JOIN users u ON u.id = s.user_id
    WHERE u.banned = 0 AND (s.best_ms < ? OR (s.best_ms = ? AND s.updated < ?))`),
  totalCorridorRunners: db.prepare('SELECT COUNT(*) AS n FROM corridor_scores s JOIN users u ON u.id = s.user_id WHERE u.banned = 0'),
  upsertCorridorScore: db.prepare(`INSERT INTO corridor_scores(user_id, best_ms, runs, updated)
    VALUES(?, ?, 1, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      runs = corridor_scores.runs + 1,
      updated = CASE WHEN excluded.best_ms < corridor_scores.best_ms THEN excluded.updated ELSE corridor_scores.updated END,
      best_ms = MIN(corridor_scores.best_ms, excluded.best_ms)`),
  topCorridorScoresDiff: db.prepare(`SELECT s.user_id, s.best_ms, s.runs, s.updated, u.name, u.gid, u.vstatus
    FROM corridor_scores_diff s JOIN users u ON u.id = s.user_id
    WHERE s.difficulty = ? AND u.banned = 0 ORDER BY s.best_ms ASC, s.updated ASC LIMIT 20`),
  myCorridorScoreDiff: db.prepare('SELECT best_ms, runs, updated FROM corridor_scores_diff WHERE user_id = ? AND difficulty = ?'),
  myCorridorRankDiff: db.prepare(`SELECT COUNT(*) + 1 AS rk FROM corridor_scores_diff s JOIN users u ON u.id = s.user_id
    WHERE s.difficulty = ? AND u.banned = 0 AND (s.best_ms < ? OR (s.best_ms = ? AND s.updated < ?))`),
  totalCorridorRunnersDiff: db.prepare('SELECT COUNT(*) AS n FROM corridor_scores_diff s JOIN users u ON u.id = s.user_id WHERE s.difficulty = ? AND u.banned = 0'),
  upsertCorridorScoreDiff: db.prepare(`INSERT INTO corridor_scores_diff(user_id, difficulty, best_ms, runs, updated)
    VALUES(?, ?, ?, 1, ?)
    ON CONFLICT(user_id, difficulty) DO UPDATE SET
      runs = corridor_scores_diff.runs + 1,
      updated = CASE WHEN excluded.best_ms < corridor_scores_diff.best_ms THEN excluded.updated ELSE corridor_scores_diff.updated END,
      best_ms = MIN(corridor_scores_diff.best_ms, excluded.best_ms)`),
  topCorridorScoresTech: db.prepare(`SELECT s.user_id, s.best_ms, s.runs, s.reason, s.updated, u.name, u.gid, u.vstatus
    FROM corridor_scores_tech s JOIN users u ON u.id = s.user_id
    WHERE s.difficulty = ? AND u.banned = 0 ORDER BY s.best_ms ASC, s.updated ASC LIMIT 20`),
  myCorridorScoreTech: db.prepare('SELECT best_ms, runs, reason, updated FROM corridor_scores_tech WHERE user_id = ? AND difficulty = ?'),
  myCorridorRankTech: db.prepare(`SELECT COUNT(*) + 1 AS rk FROM corridor_scores_tech s JOIN users u ON u.id = s.user_id
    WHERE s.difficulty = ? AND u.banned = 0 AND (s.best_ms < ? OR (s.best_ms = ? AND s.updated < ?))`),
  totalCorridorRunnersTech: db.prepare('SELECT COUNT(*) AS n FROM corridor_scores_tech s JOIN users u ON u.id = s.user_id WHERE s.difficulty = ? AND u.banned = 0'),
  upsertCorridorScoreTech: db.prepare(`INSERT INTO corridor_scores_tech(user_id, difficulty, best_ms, runs, reason, updated)
    VALUES(?, ?, ?, 1, ?, ?)
    ON CONFLICT(user_id, difficulty) DO UPDATE SET
      runs = corridor_scores_tech.runs + 1,
      reason = CASE WHEN excluded.best_ms < corridor_scores_tech.best_ms THEN excluded.reason ELSE corridor_scores_tech.reason END,
      updated = CASE WHEN excluded.best_ms < corridor_scores_tech.best_ms THEN excluded.updated ELSE corridor_scores_tech.updated END,
      best_ms = MIN(corridor_scores_tech.best_ms, excluded.best_ms)`),
  updateCorridorScoreTechReason: db.prepare('UPDATE corridor_scores_tech SET reason = ? WHERE user_id = ? AND difficulty = ?'),
  deleteCorridorScore: db.prepare('DELETE FROM corridor_scores WHERE user_id = ?'),
  deleteCorridorScoreDiff: db.prepare('DELETE FROM corridor_scores_diff WHERE user_id = ? AND difficulty = ?'),
  deleteCorridorScoresAllDiff: db.prepare('DELETE FROM corridor_scores_diff WHERE user_id = ?'),
  deleteCorridorScoreTech: db.prepare('DELETE FROM corridor_scores_tech WHERE user_id = ? AND difficulty = ?'),
  deleteCorridorScoresAllTech: db.prepare('DELETE FROM corridor_scores_tech WHERE user_id = ?'),
  insertCorridorCheatLog: db.prepare(`INSERT INTO corridor_cheat_logs(user_id, user_name, difficulty, reason, cum_ms, detail, ip, created)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?)`),
  listCorridorCheatLogs: db.prepare(`SELECT id, user_id, user_name, difficulty, reason, cum_ms, detail, ip, created
    FROM corridor_cheat_logs ORDER BY created DESC, id DESC LIMIT ?`),
  countCorridorCheatLogsSince: db.prepare('SELECT COUNT(*) AS n FROM corridor_cheat_logs WHERE created >= ?'),
  insertSecurityEvent: db.prepare(`INSERT INTO security_events(kind, category, severity, title, ip, user_id, user_name, target, detail, created)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  listSecurityEvents: db.prepare(`SELECT id, kind, category, severity, title, ip, user_id, user_name, target, detail, created
    FROM security_events ORDER BY id DESC LIMIT ?`),
  countSecurityEventsSince: db.prepare('SELECT COUNT(*) AS n FROM security_events WHERE created >= ?'),
  countSecurityEventsByCatSince: db.prepare('SELECT category, COUNT(*) AS n FROM security_events WHERE created >= ? GROUP BY category'),
  countSecurityIpsSince: db.prepare("SELECT COUNT(DISTINCT ip) AS n FROM security_events WHERE created >= ? AND ip != ''"),
  pruneSecurityEvents: db.prepare('DELETE FROM security_events WHERE id < (SELECT COALESCE(MAX(id), 0) - 3000 FROM security_events)'),
};
Q.purgeSessions.run(Date.now());
// 无损一次性迁移：将历史已突破物理/人类极限的异常成绩自动移入「科技组」，还「手艺组」纯净（幂等安全）
try {
  const migrateSubFloor = () => {
    // easy（v0.2.2 锁死 18m/s 自动跑后物理+绿条必等即 17.702s，真实手搓极限 ≥18.20s）：
    // 1) 2026-12-03 23:25:00+08:00 之后的新版规则中 <18200ms（或已在其他难度入科技组且 <18350ms）为漏网之鱼 → 移入科技组；
    // 2) 2026-12-03 23:25:00+08:00 之前属于旧版 24m/s 跑速规则遗留成绩 → 直接下榜清零，不误标为科技组。
    const EASY_V2_CUTOFF_TS = Date.parse('2026-12-03T23:25:00+08:00');
    const easySus = db.prepare(`SELECT user_id, best_ms, runs, updated FROM corridor_scores
      WHERE (best_ms < 18200 AND updated >= ?)
         OR (best_ms < 17650)
         OR (best_ms < 18350 AND user_id IN (SELECT DISTINCT user_id FROM corridor_scores_tech))`).all(EASY_V2_CUTOFF_TS);
    for (const r of easySus) {
      Q.upsertCorridorScoreTech.run(r.user_id, 'easy', r.best_ms, 'migrated_subfloor', r.updated);
      Q.deleteCorridorScore.run(r.user_id);
    }
    db.prepare('DELETE FROM corridor_scores WHERE updated < ?').run(EASY_V2_CUTOFF_TS);
    // medium: 低于 17500ms 移入科技组（保护真人 18.11s）
    const medSus = db.prepare("SELECT user_id, best_ms, runs, updated FROM corridor_scores_diff WHERE difficulty = 'medium' AND best_ms < 17500").all();
    for (const r of medSus) {
      Q.upsertCorridorScoreTech.run(r.user_id, 'medium', r.best_ms, 'migrated_subfloor', r.updated);
      Q.deleteCorridorScoreDiff.run(r.user_id, 'medium');
    }
    // hard: 低于 24500ms 移入科技组（保护真人 29.57s）
    const hardSus = db.prepare("SELECT user_id, best_ms, runs, updated FROM corridor_scores_diff WHERE difficulty = 'hard' AND best_ms < 24500").all();
    for (const r of hardSus) {
      Q.upsertCorridorScoreTech.run(r.user_id, 'hard', r.best_ms, 'migrated_subfloor', r.updated);
      Q.deleteCorridorScoreDiff.run(r.user_id, 'hard');
    }
    const moved = easySus.length + medSus.length + hardSus.length;
    if (moved > 0) console.log(`[AntiCheat] 自动将 ${moved} 条历史超物理极限成绩无损分流至科技组`);
  };
  migrateSubFloor();
} catch (e) {
  console.warn('[AntiCheat] 科技组迁移跳过:', e.message);
}

const contentFilter = createContentFilter({ bannedWordsFile: CFG.bannedWordsFile, db });
const aliyunMod = createAliyunModeration({ db, contentFilter });
const aliyunCaptcha = createAliyunCaptcha({ db });
const hooks = { isNear: null, areUsersNear: null, broadcastVcChannel: null, getUserPresence: null, getOnlineUserIds: null, updateUserName: null, updateUserPixelId: null, notifyUser: null, kickUser: null, syncBounceReward: null, syncPoundReward: null, syncPointReward: null, getOnlineBreakdown: null, getShooterStats: null };  // 由联机模块挂上：位置校验、社区广播、改名/像素ID实时同步、定向通知/封号踢线、好友实时在线位置与运营大盘实时统计查询

// ---------- 工具 ----------
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
async function hashPw(pw) { const salt = crypto.randomBytes(16); return 's1$' + salt.toString('hex') + '$' + (await scrypt(pw, salt)).toString('hex'); }
async function checkPw(pw, stored) {
  const [v, salt, h] = String(stored).split('$'); if (v !== 's1') return false;
  const k = await scrypt(pw, Buffer.from(salt, 'hex')), want = Buffer.from(h, 'hex');
  return k.length === want.length && crypto.timingSafeEqual(k, want);
}
const DUMMY = 's1$' + '00'.repeat(16) + '$' + '00'.repeat(32);  // 账号不存在时也算一次，避免靠时间猜出哪些账号存在
// 登录账号同时支持邮箱地址（≤100位）或常规账号（3~64位字母/数字/下划线/点/短横线）
const ACCOUNT_NAME_RE = /^[A-Za-z0-9_.-]{3,64}$/;
const ACCOUNT_EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,18}$/i;
function isValidAccount(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 100) return false;
  return ACCOUNT_NAME_RE.test(s) || ACCOUNT_EMAIL_RE.test(s);
}
const ACCOUNT_FORMAT_ERR = '登录账号支持邮箱（100 位以内），或 3～64 位字母、数字、下划线、点或短横线';
const RESERVED_ACCOUNT = /^(admin|administrator|system|root|official|guest|管理员|系统|官方|访客)$/i;
// 规范化学院下拉白名单（不支持手填，便于统一统计与多校扩展）
const VALID_COLLEGES = new Set([
  '材料科学与工程学院', '电子信息工程学院', '自动化科学与电气工程学院', '能源与动力工程学院',
  '航空科学与工程学院', '计算机学院', '机械工程及自动化学院', '经济管理学院', '数学科学学院',
  '生物与医学工程学院', '人文社会科学学院', '外国语学院', '交通科学与工程学院', '可靠性与系统工程学院',
  '宇航学院', '飞行学院', '仪器科学与光电工程学院', '软件学院', '物理学院', '法学院',
  '新媒体艺术与设计学院', '化学学院', '马克思主义学院', '前沿科学技术创新研究院',
  '集成电路科学与工程学院', '人工智能研究院', '网络空间安全学院', '中法工程师学院',
  '北航学院', '未来空天技术学院', '国家卓越工程师学院', '其他学院',
]);
// 多校认证域名简称映射（预留多校扩展）
const SCHOOL_DOMAIN_MAP = [
  { suffix: 'edu.example.org', short: '北航' },
];
function resolveSchoolShort(r) {
  if (!r) return '';
  const v = r.vstatus || r.v || 'none';
  if (v !== 'student' && v !== 'alumni') return '';
  const em = String(r.email || '').trim().toLowerCase();
  const at = em.lastIndexOf('@');
  if (at > 0) {
    const dom = em.slice(at + 1);
    for (const item of SCHOOL_DOMAIN_MAP) {
      if (dom === item.suffix || dom.endsWith('.' + item.suffix)) return item.short;
    }
  }
  return '北航';
}
const NAME_RE = /^[一-龥A-Za-z0-9_]{2,12}$/;
const RESERVED = /^(访客|机器人|admin|管理员|系统|官方)/i;
const cleanText = (s, max) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
  .replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const PRIVATE_ACCOUNT_IGNORE_LABELS = ['pt_to_contact', 'pt_to_sites', 'contact_info', 'account_diversion', 'ad', 'ad_compliance_detection'];
const checkContent = (s, scope = 'chat') => (aliyunMod.isTextWhitelisted && aliyunMod.isTextWhitelisted(s) ? null : contentFilter.check(s, scope));
const badWord = (s, scope = 'chat') => (aliyunMod.isTextWhitelisted && aliyunMod.isTextWhitelisted(s) ? false : contentFilter.badWord(s, scope));
function formatMuteDurationLabel(ms) {
  const mins = Math.max(1, Math.ceil((Number(ms) || 0) / 60000));
  if (mins < 60) return `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  if (hrs < 24) return remMin > 0 ? `${hrs} 小时 ${remMin} 分钟` : `${hrs} 小时`;
  const days = Math.floor(hrs / 24);
  const remHr = hrs % 24;
  return remHr > 0 ? `${days} 天 ${remHr} 小时` : `${days} 天`;
}
const _qUserMute = db.prepare('SELECT muted_until, mute_reason FROM users WHERE id = ?');
function getUserMuteInfo(userId) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return { muted: false, mutedUntil: 0, remMs: 0, reason: '' };
  try {
    const row = _qUserMute.get(uid);
    const until = Number(row?.muted_until || 0);
    const now = Date.now();
    if (until > now) {
      const remMs = until - now;
      return {
        muted: true,
        mutedUntil: until,
        remMs,
        remLabel: formatMuteDurationLabel(remMs),
        reason: String(row?.mute_reason || ''),
      };
    }
  } catch {}
  return { muted: false, mutedUntil: 0, remMs: 0, remLabel: '', reason: '' };
}
function formatMuteRejectError(info) {
  const reasonSuffix = info.reason ? `（原因：${info.reason}）` : '';
  return `你的账号已被禁言（剩余 ${info.remLabel}）${reasonSuffix}，暂无法发言`;
}
const moderateText = (s, scope = 'chat', opts = {}) => {
  if (!opts.skipMuteCheck && !opts.isAdminTest && Number(opts.userId) > 0 && (scope === 'chat' || scope === 'comment' || scope === 'room')) {
    const mInfo = getUserMuteInfo(opts.userId);
    if (mInfo.muted) {
      return Promise.resolve({ blocked: true, muted: true, riskLevel: 'high', source: 'mute', error: formatMuteRejectError(mInfo) });
    }
  }
  return aliyunMod.moderate(s, scope, opts);
};
const moderateFields = (fields, opts = {}) => {
  if (!opts.skipMuteCheck && !opts.isAdminTest && Number(opts.userId) > 0) {
    const mInfo = getUserMuteInfo(opts.userId);
    if (mInfo.muted) {
      return Promise.resolve({ blocked: true, muted: true, riskLevel: 'high', source: 'mute', error: formatMuteRejectError(mInfo) });
    }
  }
  return aliyunMod.moderateFields(fields, opts);
};
const pendingAppealTokens = new Map();
const appealSubmitWindow = new Map();

function issueModAppealToken(me, { category = 'general', subject = '内容', modRes = null, items = null, applyAction = null, fallbackError = '内容未通过安全审核' } = {}) {
  const errMsg = (modRes && (modRes.error || modRes.failed?.error)) || fallbackError;
  if (!me || !me.id || (modRes && (modRes.muted || modRes.source === 'mute' || modRes.source === 'invalid' || modRes.source === 'aliyun_fail_closed'))) {
    return { error: errMsg, canAppeal: false };
  }
  const builtItems = [];
  if (Array.isArray(items) && items.length) {
    for (const it of items) {
      if (!it) continue;
      if (it.kind === 'image' && it.mediaData) {
        const ih = it.hash || (aliyunMod.hashImageDataUrl ? aliyunMod.hashImageDataUrl(it.mediaData).hash : '');
        if (ih) builtItems.push({ kind: 'image', field: it.field || 'image', label: it.label || subject, hash: ih, mediaData: it.mediaData });
      } else if (it.text) {
        const th = it.hash || (aliyunMod.hashTextContent ? aliyunMod.hashTextContent(it.text) : '');
        if (th) builtItems.push({ kind: 'text', field: it.field || 'text', label: it.label || subject, hash: th, text: String(it.text).slice(0, 600) });
      }
    }
  } else if (modRes && modRes.failed && modRes.failed.text) {
    const f = modRes.failed;
    const th = f.contentHash || (aliyunMod.hashTextContent ? aliyunMod.hashTextContent(f.text) : '');
    if (th) builtItems.push({ kind: 'text', field: f.subject || subject, label: f.subject || subject, hash: th, text: String(f.text).slice(0, 600) });
  }
  if (!builtItems.length) {
    return { error: errMsg, canAppeal: false };
  }
  const fObj = (modRes && modRes.failed) || modRes || {};
  const riskSource = String(fObj.source || 'aliyun');
  const riskLabel = String(fObj.labelText || (Array.isArray(fObj.labels) ? fObj.labels.join(',') : '') || '疑似风险内容').slice(0, 80);
  const now = Date.now();
  const token = `ap_${crypto.randomBytes(14).toString('base64url')}`;
  pendingAppealTokens.set(token, {
    userId: me.id,
    userName: String(me.name || ''),
    category: String(category || 'general').slice(0, 32),
    subject: String(fObj.subject || subject || '内容').slice(0, 40),
    riskSource,
    riskLabel,
    errorMsg: String(errMsg || '').slice(0, 180),
    items: builtItems,
    applyAction: applyAction || null,
    exp: now + 15 * 60 * 1000,
  });
  if (pendingAppealTokens.size > 600) {
    for (const [k, v] of pendingAppealTokens) {
      if (v.exp <= now || pendingAppealTokens.size > 500) pendingAppealTokens.delete(k);
    }
  }
  return {
    error: errMsg,
    canAppeal: true,
    appealToken: token,
    appealSubject: String(fObj.subject || subject || '内容').slice(0, 40),
    appealReason: riskLabel,
  };
}

function failModeration(res, me, opts = {}) {
  return json(res, 400, issueModAppealToken(me, opts));
}

function applyApprovedClubBadge(clubId, dataUrl) {
  const cid = Number(clubId);
  if (!Number.isInteger(cid) || cid <= 0) return { applied: false, reason: 'invalid_club' };
  const s = String(dataUrl || '').trim();
  if (!s || Buffer.byteLength(s, 'utf8') > 96 * 1024 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
    return { applied: false, reason: 'invalid_badge' };
  }
  try {
    const row = db.prepare('SELECT id, name, owner_id FROM vc_clubs WHERE id = ?').get(cid);
    if (!row) return { applied: false, reason: 'club_not_found' };
    db.prepare('UPDATE vc_clubs SET badge_img = ?, updated = ? WHERE id = ?').run(s, Date.now(), cid);
    return { applied: true, clubId: cid, clubName: row.name || '', ownerId: Number(row.owner_id || 0) };
  } catch {
    return { applied: false, reason: 'db_error' };
  }
}

const moderateImage = (dataUrl, opts = {}) => aliyunMod.moderateImage(dataUrl, opts);
const moderateLlmQuery = (s, opts = {}) => {
  if (!opts.skipMuteCheck && !opts.isAdminTest && Number(opts.userId) > 0) {
    const mInfo = getUserMuteInfo(opts.userId);
    if (mInfo.muted) {
      return Promise.resolve({ blocked: true, muted: true, riskLevel: 'high', source: 'mute', error: formatMuteRejectError(mInfo) });
    }
  }
  return aliyunMod.moderate(s, 'llm_query', { subject: '提问内容', ...opts });
};
const moderateLlmResponse = (s, opts = {}) => aliyunMod.moderate(s, 'llm_response', { subject: 'AI 回复', ...opts });

function sendUserPenaltyEmail(userOrId, info = {}) {
  try {
    if (!mailer || typeof mailer.sendPenaltyNoticeEmail !== 'function' || !mailer.isConfigured()) {
      return false;
    }
    const u = (userOrId && typeof userOrId === 'object')
      ? (userOrId.email !== undefined ? userOrId : (Number(userOrId.id) > 0 ? Q.userById.get(Number(userOrId.id)) : null))
      : (Number(userOrId) > 0 ? Q.userById.get(Number(userOrId)) : null);
    if (!u || !u.email) return false;
    void mailer.sendPenaltyNoticeEmail(u.email, {
      userName: u.name || info.userName || '校园用户',
      account: u.account || '',
      gid: u.gid || '',
      ...info,
    }).catch((err) => {
      console.error('[penalty-mail] send failed:', err?.message || err);
    });
    return true;
  } catch {
    return false;
  }
}
function say(text) {  // 本地 0ms 同步快筛（保留兼容旧调用）；线上实时发言优先走 sayAsync（本地 + 阿里云内容安全 2.0）
  const t = cleanText(text, CFG.sayMax).replace(/\n+/g, ' ').trim();
  if (!t) return null;
  const hit = checkContent(t, 'chat');
  if (hit) return { err: contentFilter.formatRejectMessage(hit, '发言') };
  return { text: t };
}
async function sayAsync(text, opts = {}) {  // 头顶气泡 / 全校聊天 / 私聊 / 社区冒泡 / 无畏聊天 / 举牌：先校验禁言 → 本地 0ms 快筛 + 阿里云实时云审
  if (Number(opts.userId) > 0 && !opts.skipMuteCheck) {
    const mInfo = getUserMuteInfo(opts.userId);
    if (mInfo.muted) return { err: formatMuteRejectError(mInfo), muted: true };
  }
  const maxLen = Math.max(1, Math.min(200, Number(opts.maxLen) || CFG.sayMax));
  const t = cleanText(text, maxLen).replace(/\n+/g, ' ').trim();
  if (!t) return null;
  const res = await moderateText(t, 'chat', { subject: opts.subject || '发言', userId: opts.userId, userName: opts.userName, accountId: opts.accountId, skipMuteCheck: true });
  if (res.blocked) return { err: res.error || '发言包含不允许的敏感内容，请修改后再试', mod: res };
  return { text: t, mod: res };
}
function cookies(req) { const o = {}; for (const p of String(req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } return o; }
function userOf(req) {  // 由会话 cookie 得到当前用户；没有或已封禁返回 null。联机模块也用它认人。
  const t = cookies(req).cs; if (!t || t.length > 100) return null;
  const u = Q.session.get(sha(t), Date.now()); return u && !u.banned ? { id: u.id, name: u.name, role: u.role, cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'), studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'), gid: u.gid || '', pixelId: u.pixel_id || '' } : null;
}
const ipOf = req => (CFG.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
function cleanIp(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/^::ffff:/i, '').slice(0, 64);
}
function buildIdModMeta(req, extra = {}) {
  const out = {};
  const ip = req ? cleanIp(ipOf(req)) : cleanIp(extra.ip);
  if (ip) out.ip = ip;
  if (extra.attemptAccount) out.attemptAccount = String(extra.attemptAccount).trim().slice(0, 40);
  if (extra.attemptEmail) out.attemptEmail = String(extra.attemptEmail).trim().toLowerCase().slice(0, 100);
  if (extra.attemptName) out.attemptName = String(extra.attemptName).trim().slice(0, 32);
  if (extra.scene) out.scene = String(extra.scene).trim().slice(0, 24);
  return Object.keys(out).length ? out : null;
}
const authHits = new Map();
const llmGuardHits = new Map();
function isLlmGuardLimited(key) {
  const now = Date.now();
  const a = (llmGuardHits.get(key) || []).filter((t) => now - t < 60000);
  a.push(now);
  llmGuardHits.set(key, a);
  if (llmGuardHits.size > 4000) {
    for (const [k, v] of llmGuardHits) if (!v.some((t) => now - t < 60000)) llmGuardHits.delete(k);
  }
  return a.length > 40;
}
function isStrongAdminPassword(pw) {
  const s = String(pw || '');
  if (s.length < 12 || s.length > 64) return false;
  let classes = 0;
  if (/[a-z]/.test(s)) classes++;
  if (/[A-Z]/.test(s)) classes++;
  if (/\d/.test(s)) classes++;
  if (/[^A-Za-z0-9]/.test(s)) classes++;
  return classes >= 3;
}
let _auditWriteCount = 0;
function recordAdminAudit({ req = null, me = null, authVia = '', action = '', target = '', ok = true, detail = '' } = {}) {
  try {
    const ip = req ? String(ipOf(req) || '').slice(0, 64) : 'cli';
    const method = req ? String(req.method || '').slice(0, 12) : 'CLI';
    const rawPath = req ? String(req.url || '').split('?')[0].slice(0, 120) : '';
    const actorId = me && me.id ? Number(me.id) : 0;
    const actorName = me && me.name ? String(me.name).slice(0, 40) : '';
    Q.addAdminAudit.run(
      Date.now(),
      actorId,
      actorName,
      String(authVia || (me && me.role === 'admin' ? 'admin_cookie' : '')).slice(0, 24),
      ip,
      method,
      rawPath,
      String(action || '').slice(0, 64),
      String(target || '').slice(0, 80),
      ok ? 1 : 0,
      String(detail || '').slice(0, 240)
    );
    _auditWriteCount++;
    if (_auditWriteCount % 200 === 0) {
      try { Q.pruneAdminAudit.run(); } catch {}
    }
  } catch {}
}
function listAdminAuditLogs(limit = 100) {
  const n = Math.max(10, Math.min(300, Number(limit) || 100));
  try {
    return Q.listAdminAudit.all(n).map((r) => ({
      id: r.id,
      ts: r.ts,
      actorId: r.actor_id,
      actorName: r.actor_name,
      authVia: r.auth_via,
      ip: r.ip,
      method: r.method,
      path: r.path,
      action: r.action,
      target: r.target,
      ok: !!r.ok,
      detail: r.detail,
    }));
  } catch {
    return [];
  }
}

// 后台访问限流与异常爆破拦截（单 IP 60s 内鉴权失败达 20 次 / 请求达 180 次即触发 429）
const adminReqHits = new Map();
const adminFailHits = new Map();
function checkAdminRateLimit(req, { isFailure = false } = {}) {
  const ip = String((req && ipOf(req)) || 'unknown');
  const now = Date.now();
  if (isFailure) {
    const fails = (adminFailHits.get(ip) || []).filter((t) => now - t < 60000);
    fails.push(now);
    adminFailHits.set(ip, fails);
    if (adminFailHits.size > 4000) {
      for (const [k, v] of adminFailHits) if (!v.some((t) => now - t < 60000)) adminFailHits.delete(k);
    }
    if (fails.length >= 20 && feishu && feishu.notifySecurityAlert) {
      feishu.notifySecurityAlert({
        kind: 'admin_ratelimit',
        title: '🚨 后台接口遭高频试探 / 鉴权爆破拦截',
        severity: 'red',
        ip,
        target: req?.url ? String(req.url).slice(0, 80) : '/api/feishu/*',
        detail: `单 IP 60 秒内后台鉴权失败达 ${fails.length} 次，已触发 429 封堵`,
      });
    }
    return { limited: fails.length >= 20, retryAfter: 60 };
  }
  const fails = (adminFailHits.get(ip) || []).filter((t) => now - t < 60000);
  if (fails.length >= 20) {
    adminFailHits.set(ip, fails);
    return { limited: true, retryAfter: 60 };
  }
  const arr = (adminReqHits.get(ip) || []).filter((t) => now - t < 60000);
  if (arr.length >= 180) {
    adminReqHits.set(ip, arr);
    if (feishu && feishu.notifySecurityAlert) {
      feishu.notifySecurityAlert({
        kind: 'admin_ratelimit',
        title: '🚨 后台接口遭高频洪峰请求拦截',
        severity: 'red',
        ip,
        target: req?.url ? String(req.url).slice(0, 80) : '/api/feishu/*',
        detail: `单 IP 60 秒内后台请求超过 180 次，已触发 429 限流`,
      });
    }
    return { limited: true, retryAfter: 60 };
  }
  arr.push(now);
  adminReqHits.set(ip, arr);
  if (adminReqHits.size > 4000) {
    for (const [k, v] of adminReqHits) if (!v.some((t) => now - t < 60000)) adminReqHits.delete(k);
  }
  return { limited: false };
}

// 单账号防爆破锁定（管理员 5 次输错锁 15 分钟；普通账号 10 次输错锁 10 分钟；防止旋转 IP 撞库）
const accountFailMap = new Map();
function checkAccountLockout(loginKey, isAdmin = false) {
  const key = String(loginKey || '').trim().toLowerCase();
  if (!key) return { locked: false };
  const rec = accountFailMap.get(key);
  const now = Date.now();
  if (!rec) return { locked: false };
  if (rec.lockUntil && rec.lockUntil > now) {
    return { locked: true, waitSec: Math.max(1, Math.ceil((rec.lockUntil - now) / 1000)) };
  }
  if (now - rec.firstAt > 15 * 60 * 1000) {
    accountFailMap.delete(key);
  }
  return { locked: false };
}
function recordAccountLoginFail(loginKey, isAdmin = false) {
  const key = String(loginKey || '').trim().toLowerCase();
  if (!key) return;
  const now = Date.now();
  let rec = accountFailMap.get(key);
  if (!rec || now - rec.firstAt > 15 * 60 * 1000) {
    rec = { count: 0, firstAt: now, lockUntil: 0 };
  }
  rec.count++;
  const maxTries = isAdmin ? 5 : 10;
  const lockMs = isAdmin ? 15 * 60 * 1000 : 10 * 60 * 1000;
  if (rec.count >= maxTries) {
    rec.lockUntil = now + lockMs;
    if (isAdmin && feishu && feishu.notifySecurityAlert) {
      feishu.notifySecurityAlert({
        kind: 'admin_lockout',
        title: '🚨 管理员账号遭连续密码撞库，已自动锁定 15 分钟',
        severity: 'red',
        target: key,
        detail: `管理员登录账号「${key}」15 分钟内连续输错密码 ${rec.count} 次，系统已自动锁停登录`,
      });
    }
  }
  accountFailMap.set(key, rec);
  if (accountFailMap.size > 5000) {
    for (const [k, v] of accountFailMap) if (now - v.firstAt > 20 * 60 * 1000 && (!v.lockUntil || v.lockUntil <= now)) accountFailMap.delete(k);
  }
}
function clearAccountLoginFail(loginKey) {
  const key = String(loginKey || '').trim().toLowerCase();
  if (key) accountFailMap.delete(key);
}

function authLimited(ip) {
  const now = Date.now(), a = (authHits.get(ip) || []).filter(t => now - t < 60000); a.push(now); authHits.set(ip, a);
  if (authHits.size > 10000) for (const [k, v] of authHits) if (!v.some(t => now - t < 60000)) authHits.delete(k);
  return a.length > CFG.authPerMin;
}
// 防自动化批量刷号：同 IP 每 30 分钟最多成功注册 6 个、每 24 小时最多 15 个（回环调试地址不限制）
const regHits = new Map();
function isRegLimited(ip) {
  const key = String(ip || '');
  if (!key || key === '127.0.0.1' || key === '::1' || key === '::ffff:127.0.0.1') return false;
  const now = Date.now();
  const list = (regHits.get(key) || []).filter(t => now - t < 86400000);
  if (list.length !== (regHits.get(key) || []).length) regHits.set(key, list);
  const recent30m = list.filter(t => now - t < 1800000).length;
  return recent30m >= 6 || list.length >= 15;
}
function recordRegHit(ip) {
  const key = String(ip || '');
  if (!key || key === '127.0.0.1' || key === '::1' || key === '::ffff:127.0.0.1') return;
  const now = Date.now();
  const list = (regHits.get(key) || []).filter(t => now - t < 86400000);
  list.push(now);
  regHits.set(key, list);
  if (regHits.size > 8000) {
    for (const [k, v] of regHits) if (!v.some(t => now - t < 86400000)) regHits.delete(k);
  }
}
function json(res, code, obj, extra = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(JSON.stringify(obj));
}
const fail = (res, code, msg) => json(res, code, { error: msg });
function readBody(req, max) {
  return new Promise((ok, no) => {
    let n = 0; const parts = []; max = max || CFG.maxBody;
    req.on('data', c => { n += c.length; if (n > max) { no(Object.assign(new Error('内容太长'), { code: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      try {
        const parsed = n ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {};
        ok(parsed && typeof parsed === 'object' ? parsed : {});
      } catch (e) {
        no(Object.assign(new Error('格式不对'), { code: 400 }));
      }
    });
    req.on('error', no);
  });
}
function setSession(res, userId, role = 'user') {
  const isAdm = role === 'admin';
  const ttlMs = isAdm ? (CFG.adminSessionHours * 3600 * 1000) : (CFG.sessionDays * 864e5);
  const maxAge = Math.max(300, Math.floor(ttlMs / 1000));
  const t = crypto.randomBytes(32).toString('base64url'), exp = Date.now() + ttlMs;
  Q.addSession.run(sha(t), userId, exp);
  return { 'Set-Cookie': `cs=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${CFG.secureCookie ? '; Secure' : ''}` };
}
function parseStoredState(raw) {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object' || !Number.isFinite(s.x) || !Number.isFinite(s.z)) return null;
    return s;
  } catch { return null; }
}
function sanitizePlayerState(b) {
  if (!b || typeof b !== 'object') return null;
  const campus = (b.campus === 'shahe' || b.campus === 'hangzhou') ? b.campus : 'xueyuanlu';
  const x = Number(b.x), y = Number(b.y ?? 0), z = Number(b.z), yaw = Number(b.yaw ?? 0);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return null;
  if (y < -20 || y > 120) return null;
  if (campus === 'shahe') {
    if (x < -580 || x > 580 || z < -580 || z > 580) return null;
  } else if (campus === 'hangzhou') {
    if (x < -460 || x > 460 || z < -580 || z > 580) return null;
  } else {
    if (x < -420 || x > 2600 || z < -900 || z > 420) return null;
  }
  const viewMode = b.viewMode === 'free' ? 'free' : 'iso25d';
  const projection = b.projection === 'persp' ? 'persp' : 'ortho';
  const isoYawStep = ((Math.round(Number(b.isoYawStep) || 0) % 4) + 4) % 4;
  let camOff = null;
  if (Array.isArray(b.camOff) && b.camOff.length === 3) {
    const ox = Number(b.camOff[0]), oy = Number(b.camOff[1]), oz = Number(b.camOff[2]);
    if (Number.isFinite(ox) && Number.isFinite(oy) && Number.isFinite(oz) &&
        Math.abs(ox) <= 300 && Math.abs(oy) <= 300 && Math.abs(oz) <= 300 &&
        Math.hypot(ox, oy, oz) > 0.5) {
      camOff = [+ox.toFixed(3), +oy.toFixed(3), +oz.toFixed(3)];
    }
  }
  const ozNum = Number(b.orthoZoom);
  const orthoZoom = Number.isFinite(ozNum) && ozNum >= 0.1 && ozNum <= 25 ? +ozNum.toFixed(4) : null;
  return {
    campus,
    x: +x.toFixed(3),
    y: +y.toFixed(3),
    z: +z.toFixed(3),
    yaw: +yaw.toFixed(4),
    viewMode,
    projection,
    isoYawStep,
    camOff,
    orthoZoom,
    t: Date.now(),
  };
}
const VALID_GENDERS = new Set(['', 'male', 'female', 'other']);
const normalizeGender = v => (VALID_GENDERS.has(String(v || '').trim()) ? String(v || '').trim() : '');
const normalizeLang = v => (v === 'zh' || v === 'en' || v === 'fr' ? v : null);

// 高并发热路径保护：1) 延迟预编译跨模块语句（避免在 /api/friends 等循环里反复 db.prepare）；2) 皮肤不可变 LRU 缓存（免反复读大表）；3) /api/state 写聚合每 5 秒单事务落盘
const _lazyStmts = new Map();
function lazyStmt(key, sql) {
  let s = _lazyStmts.get(key);
  if (!s) {
    s = db.prepare(sql);
    _lazyStmts.set(key, s);
  }
  return s;
}

const SKIN_CACHE_MAX = 1000;
const skinCache = new Map(); // hash -> Buffer (JSON payload)
function skinCacheGet(h) {
  const buf = skinCache.get(h);
  if (buf !== undefined) {
    skinCache.delete(h);
    skinCache.set(h, buf);
  }
  return buf;
}
function skinCacheSet(h, skinVal) {
  if (!h || !skinVal) return null;
  const buf = Buffer.from(JSON.stringify({ skin: skinVal }));
  if (skinCache.has(h)) skinCache.delete(h);
  else if (skinCache.size >= SKIN_CACHE_MAX) {
    const oldest = skinCache.keys().next().value;
    if (oldest !== undefined) skinCache.delete(oldest);
  }
  skinCache.set(h, buf);
  return buf;
}

const pendingStates = new Map(); // userId -> serialized state JSON
function flushPendingStates() {
  if (!pendingStates.size) return 0;
  const batch = Array.from(pendingStates.entries());
  pendingStates.clear();
  try {
    db.exec('BEGIN IMMEDIATE');
    for (let i = 0; i < batch.length; i++) {
      Q.setLastState.run(batch[i][1], batch[i][0]);
    }
    db.exec('COMMIT');
    return batch.length;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    for (let i = 0; i < batch.length; i++) {
      if (!pendingStates.has(batch[i][0])) pendingStates.set(batch[i][0], batch[i][1]);
    }
    console.error('flushPendingStates error:', e.message || e);
    return 0;
  }
}
const _stateFlushTimer = setInterval(flushPendingStates, 5000);
if (_stateFlushTimer.unref) _stateFlushTimer.unref();

const _clubMetaCache = new Map(); // clubId -> { row, at }
const _clubRoomCache = new Map(); // `${clubId}:${roomId}` -> { name, at }
const META_CACHE_TTL_MS = 10000;

function getUserClubs(userId, viewerId = 0) {
  try {
    const isSelf = Number(viewerId) > 0 && Number(viewerId) === Number(userId);
    const stmt = lazyStmt('userClubsV3', `SELECT c.id, c.club_no, c.icon, c.accent, c.searchable, m.role
      FROM vc_club_members m JOIN vc_clubs c ON c.id = m.club_id
      WHERE m.user_id = ? ORDER BY (m.role = 'owner') DESC, m.joined_at ASC LIMIT 20`);
    return stmt.all(userId).map((c) => {
      const clubNo = String(c.club_no || c.id);
      return {
        id: c.id,
        clubNo,
        name: clubNo,
        icon: c.icon || '🏛️',
        accent: c.accent || '#4cc8f0',
        // 仅对本人或公开社团下发编号用于直达参观，彻底不再返回任何自定义社团名称
        inviteCode: (isSelf || Number(c.searchable) === 1) ? clubNo : '',
        role: c.role || 'member',
      };
    });
  } catch {
    return [];
  }
}

function canJoinVcRoom(userId, userRole, room) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return false;
  if (room === 'plaza' || userRole === 'admin') return true;
  if (String(room || '').startsWith('study:')) {
    return typeof studyApi !== 'undefined' && studyApi.canJoinStudyRoom ? studyApi.canJoinStudyRoom(uid, userRole, room) : false;
  }
  const cabM = /^cabin:(\d{1,9})$/.exec(String(room || ''));
  if (cabM) {
    const cabinId = Number(cabM[1]);
    try {
      const cRow = lazyStmt('vcCabinVisById', 'SELECT owner_user_id, allow_visitor FROM vc_user_cabins WHERE id = ?').get(cabinId);
      if (!cRow) return false;
      return Number(cRow.owner_user_id) === uid || Number(cRow.allow_visitor) === 1;
    } catch { return false; }
  }
  const rm = /^club:(\d{1,9})(?::r:(\d{1,9}))?$/.exec(String(room || ''));
  if (!rm) return false;
  const clubId = Number(rm[1]);
  try {
    const club = lazyStmt('vcClubVisById', 'SELECT searchable FROM vc_clubs WHERE id = ?').get(clubId);
    if (!club) return false;
    if (Number(club.searchable) === 1) return true;
    const mem = lazyStmt('vcClubMemberPair', 'SELECT 1 FROM vc_club_members WHERE club_id = ? AND user_id = ?').get(clubId, uid);
    return Boolean(mem);
  } catch {
    return false;
  }
}

function fallbackCampusZoneFromCoords(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return '学院路校园';
  if (wx >= 1500 && wx < 1700) return '知行北楼 1F';
  if (wx >= 1700 && wx < 1860) return '知行北楼 2F';
  if (wx >= 1860 && wx < 2060) return '知行北楼 3F';
  if (wx >= 2100 && wx < 2290) return '新北食堂 1F';
  if (wx >= 2290 && wx < 2450) return '新北食堂 B1';
  if (wx >= 2450 && wx < 2610) return '新北食堂 2F';
  if (wx >= 2610 && wx < 2800) return '新北食堂 3F';
  if (wx >= 1100 && wx < 1500) return '物美地下超市';
  const landmarks = [
    ['体育场', 25, -20],
    ['体育馆', -95, 10],
    ['绿园', 40, -180],
    ['老主楼', 180, -180],
    ['图书馆', 180, -295],
    ['新主楼', 395, -250],
    ['晨兴音乐厅', 350, -30],
    ['主楼南广场', 220, -40],
    ['合一楼', -60, -270],
    ['北航宿舍区', -70, -470],
    ['新北食堂', 95, -510],
    ['知行北楼', 320, -430],
  ];
  let bestName = '学院路校园';
  let bestD = 120;
  for (const [nm, lx, lz] of landmarks) {
    const d = Math.hypot(wx - lx, wz - lz);
    if (d < bestD) { bestD = d; bestName = nm; }
  }
  return bestName;
}

function getAiHostingPresence(userId) {
  try {
    const vh = lazyStmt('vhByUser', 'SELECT enabled, display_name, plaza_roam, plaza_slogan FROM vc_virtual_humans WHERE user_id = ?').get(userId);
    if (!vh || !vh.enabled) return null;
    const clubHost = lazyStmt('clubHostByUser', `
      SELECT m.club_id, m.clone_in_club, c.name AS club_name, c.invite_code, c.searchable
      FROM vc_club_members m
      JOIN vc_clubs c ON c.id = m.club_id
      WHERE m.user_id = ? AND m.clone_in_club = 1
      ORDER BY m.joined_at ASC
      LIMIT 1
    `).get(userId);
    if (clubHost && clubHost.clone_in_club) {
      return {
        status: 'ai',
        online: false,
        isAiHosted: true,
        vhName: vh.display_name || '',
        space: 'community',
        vcRoom: `club:${clubHost.club_id}`,
        clubId: Number(clubHost.club_id),
        ...(clubHost.searchable && clubHost.invite_code ? { inviteCode: clubHost.invite_code } : {}),
        location: `AI 托管 · ${clubHost.club_name}大厅`,
      };
    }
    if (vh.plaza_roam) {
      return {
        status: 'ai',
        online: false,
        isAiHosted: true,
        vhName: vh.display_name || '',
        space: 'community',
        vcRoom: 'plaza',
        location: 'AI 托管 · 虚拟广场',
      };
    }
  } catch {}
  return null;
}

function resolveUserPresence(userId) {
  const p = hooks.getUserPresence ? hooks.getUserPresence(userId) : null;
  if (!p || !p.online) {
    // 已取消 AI 分身托管：全站仅保留「在线 / 不在线」两种状态
    return { status: 'offline', online: false, isAiHosted: false, space: 'offline', location: '不在线' };
  }
  if (p.vcRoom) {
    if (p.vcRoom === 'plaza') {
      return { status: 'online', online: true, isAiHosted: false, space: 'community', vcRoom: 'plaza', location: '虚拟社区 · 广场' };
    }
    if (String(p.vcRoom).startsWith('study:')) {
      return { status: 'online', online: true, isAiHosted: false, space: 'community', vcRoom: p.vcRoom, location: '虚拟社区 · 自习室' };
    }
    if (String(p.vcRoom).startsWith('cabin:')) {
      return { status: 'online', online: true, isAiHosted: false, space: 'community', vcRoom: p.vcRoom, location: '虚拟社区 · 个人小屋' };
    }
    const rm = /^club:(\d+)(?::r:(\d+))?$/.exec(p.vcRoom);
    if (rm) {
      const clubId = Number(rm[1]);
      const roomId = rm[2] ? Number(rm[2]) : 0;
      let clubName = '社团';
      let inviteCode = '';
      let roomName = '';
      try {
        const nowTs = Date.now();
        let mc = _clubMetaCache.get(clubId);
        if (!mc || nowTs - mc.at > META_CACHE_TTL_MS) {
          const row = lazyStmt('clubMetaById', 'SELECT name, invite_code, searchable FROM vc_clubs WHERE id = ?').get(clubId) || null;
          if (_clubMetaCache.size > 500) _clubMetaCache.clear();
          mc = { row, at: nowTs };
          _clubMetaCache.set(clubId, mc);
        }
        const cRow = mc.row;
        if (cRow) {
          clubName = cRow.name;
          if (cRow.searchable) inviteCode = cRow.invite_code || '';
        }
      } catch {}
      return {
        status: 'online',
        online: true,
        isAiHosted: false,
        space: 'community',
        vcRoom: p.vcRoom,
        clubId,
        roomId: roomId || undefined,
        ...(inviteCode ? { inviteCode } : {}),
        location: roomId > 0
          ? `虚拟社区 · 社团 #${clubName} 小屋`
          : `虚拟社区 · 社团 #${clubName} 社团屋子`,
      };
    }
  }
  const cid = (p.campus === 'shahe' || p.campus === 'hangzhou') ? p.campus : 'xueyuanlu';
  const zoneLabel = cid === 'hangzhou'
    ? (p.zone ? (p.zone.includes('杭州') ? p.zone : `杭州 · ${p.zone}`) : '北航杭州国际校园')
    : (cid === 'shahe'
      ? (p.zone ? (p.zone.includes('沙河') ? p.zone : `沙河 · ${p.zone}`) : '北航沙河校区')
      : ((p.zone && p.zone !== '校园道路') ? p.zone : fallbackCampusZoneFromCoords(p.wx, p.wz)));
  return {
    status: 'online',
    online: true,
    isAiHosted: false,
    space: 'campus',
    campus: cid,
    wx: p.wx,
    wz: p.wz,
    location: zoneLabel || (cid === 'hangzhou' ? '北航杭州国际校园' : (cid === 'shahe' ? '北航沙河校区' : '学院路校园')),
  };
}

function getRelationInfo(viewerId, targetId) {
  if (!viewerId || !targetId) return { relation: 'none' };
  if (viewerId === targetId) return { relation: 'self' };
  const row = Q.friendPair.get(viewerId, targetId, targetId, viewerId);
  if (!row) return { relation: 'none' };
  if (row.status === 'accepted') return { relation: 'friend', friendId: row.id };
  if (row.requester_id === viewerId) return { relation: 'outgoing', requestId: row.id };
  return { relation: 'incoming', requestId: row.id, note: row.note || '' };
}

// 严格私有好友备注查询：仅当双方已互为好友时，向备注设置者本人（ownerId）返回其私有备注；对被备注方及任何第三方永远不可见
function getPrivateFriendRemark(ownerId, targetId, knownIsFriend = null) {
  const oid = Number(ownerId) || 0;
  const tid = Number(targetId) || 0;
  if (oid <= 0 || tid <= 0 || oid === tid) return '';
  if (knownIsFriend === false) return '';
  if (knownIsFriend !== true) {
    const pair = Q.friendPair.get(oid, tid, tid, oid);
    if (!pair || pair.status !== 'accepted') return '';
  }
  const row = Q.getFriendRemark.get(oid, tid);
  return row && row.remark ? String(row.remark) : '';
}

function getPrivateFriendRemarksObj(ownerId) {
  const oid = Number(ownerId) || 0;
  const out = {};
  if (oid <= 0) return out;
  const rows = Q.listFriendRemarks.all(oid);
  for (const r of rows) {
    const tid = Number(r.target_user_id) || 0;
    if (tid <= 0 || !r.remark) continue;
    // 允许本人给自己的名字设置仅自己可见的私密备注（owner_user_id === target_user_id）
    if (tid === oid) {
      out[String(tid)] = String(r.remark);
      continue;
    }
    const pair = Q.friendPair.get(oid, tid, tid, oid);
    if (pair && pair.status === 'accepted') out[String(tid)] = String(r.remark);
  }
  return out;
}

function formatPublicProfile(r, viewerId, { includeClubs = true, knownRelation = null } = {}) {
  if (!r) return null;
  const rel = knownRelation || getRelationInfo(viewerId, r.id);
  const isSelf = rel.relation === 'self' || (viewerId != null && Number(viewerId) === Number(r.id));
  const isFriend = rel.relation === 'friend';
  const privateRemark = isFriend ? getPrivateFriendRemark(viewerId, r.id, true) : '';
  const fullPresence = resolveUserPresence(r.id);
  const canSeeExactLocation = isFriend || isSelf;
  // 隐私与防追踪保护：仅好友/本人可见精确校园坐标(wx/wz)、社区房间号与社团编号；非好友仅返回粗粒度在线状态（仅在线/不在线）
  const safePresence = canSeeExactLocation
    ? fullPresence
    : {
      status: fullPresence?.online ? 'online' : 'offline',
      online: Boolean(fullPresence?.online),
      isAiHosted: false,
      location: fullPresence?.online ? '在线' : '不在线',
    };
  return {
    id: r.id,
    // 全校采用专属特殊符号像素 ID：除查看者本人给该好友设置的私有备注名外，绝不下发原始内部占位名
    name: privateRemark,
    remark: privateRemark,
    pixelId: r.pixel_id || '',
    pixelCodeSeed: r.pixel_id || r.gid || String(r.id),
    role: isSelf ? (r.role || 'user') : 'user',
    gid: r.gid || '',
    v: r.vstatus || 'none',
    schoolShort: resolveSchoolShort(r),
    skin: r.skinh || null,
    avatar: r.avatar || null,
    gender: normalizeGender(r.gender),
    college: VALID_COLLEGES.has(r.college || '') ? r.college : '',
    studyTags: parseStudyTagsJson(r.study_tags),
    studyStats: typeof studyApi !== 'undefined' && studyApi.getUserStudySummary ? studyApi.getUserStudySummary(r.id) : null,
    gradYear: '',
    bio: '',
    signature: '',
    ...(includeClubs ? { clubs: getUserClubs(r.id, viewerId) } : {}),
    presence: safePresence,
    ...rel,
  };
}

// ---- 好友「更多交流 · 小红书合照对暗号」场景、双人动作与 DeepSeek 社交感 ≤10 字小红书标题生成（含本地高社交感兜底） ----
const XHS_MEET_LANDMARKS = ['old_main', 'new_main', 'green_garden', 'library', 'sunrise_hall', 'beijing1'];
const XHS_MEET_POSES = ['hand_hold', 'high_five', 'give_flower', 'cheer', 'perform'];
const XHS_MEET_LANDMARK_DESC = {
  old_main: '北航老主楼前广场',
  new_main: '北航新主楼大拱门下',
  green_garden: '北航绿园汉白玉拱桥边',
  library: '北航图书馆前广场',
  sunrise_hall: '北航晨兴音乐厅正门口',
  beijing1: '北航北京一号飞机前草坪',
};
const XHS_MEET_POSE_DESC = {
  hand_hold: '两人并肩牵手',
  high_five: '两人高举击掌',
  hug: '两人贴肩靠头亲密贴贴',
  give_flower: '一人递上一束小花、另一人开心挥手',
  cheer: '两人高举双臂开心欢呼',
  perform: '一人怀抱民谣吉他弹唱、另一人举手应援',
};
const XHS_MEET_SOCIAL_ANGLES = [
  '捞同频校园搭子、等对方来对暗号的期待感',
  '在北航偶遇宝藏校友/新朋友、想在小红书扩列认领的社交感',
  '晒像素校园合照、“谁懂这氛围感/好出片”的真实分享欲',
  '大学生随手发的轻松日常感、俏皮有梗、像真实小红书爆款短标题',
  '校园心动小确幸、温柔又有互动感的短标题',
];
const XHS_MEET_CAPTIONS = {
  old_main: {
    hand_hold: ['老主楼牵到搭子啦', '在老主楼抓个牵手搭子', '老主楼前谁懂这氛围'],
    high_five: ['老主楼击掌续上缘分', '在老主楼碰个同频搭子', '老主楼前击掌接好运'],
    hug: ['老主楼贴贴谁懂啊', '在老主楼捞个贴贴搭子', '老主楼前贴贴好出片'],
    give_flower: ['老主楼被递小花啦', '老主楼收到像素花束啦', '在老主楼被送花谁懂'],
    cheer: ['老主楼抓到同频搭子', '在老主楼偶遇开心搭子', '老主楼前快乐溢出屏'],
    perform: ['老主楼前抓到吉他搭子', '老主楼下民谣搭子上线', '老主楼听歌谁来认领'],
  },
  new_main: {
    hand_hold: ['新主楼牵到宝藏搭子', '新主楼门洞牵手谁懂', '在新主楼捞个牵手搭子'],
    high_five: ['新主楼门洞击掌上岸', '新主楼击掌锁死这缘分', '新主楼前击掌太燃啦'],
    hug: ['新主楼前贴贴好出片', '新主楼偶遇贴贴搭子', '在新主楼贴贴谁懂啊'],
    give_flower: ['新主楼门口被送花啦', '新主楼收到一束像素花', '新主楼递花也太甜啦'],
    cheer: ['新主楼前偶遇快乐搭子', '新主楼门洞欢呼太出片', '新主楼抓到同频校友'],
    perform: ['新主楼下民谣搭子上线', '新主楼前弹唱太惬意', '新主楼门洞迷你演出'],
  },
  green_garden: {
    hand_hold: ['绿园桥边牵到搭子啦', '绿园拱桥牵手谁懂啊', '在绿园捞个散步搭子'],
    high_five: ['绿园桥边击掌接好运', '绿园拱桥碰上同频人', '绿园桥畔击掌好有缘'],
    hug: ['绿园桥边贴贴太甜了', '在绿园拱桥贴贴好出片', '绿园水畔贴贴谁懂啊'],
    give_flower: ['绿园桥边被递小花啦', '在绿园收到像素花束', '绿园拱桥送花太浪漫'],
    cheer: ['绿园桥边快乐合拍啦', '在绿园抓到同频搭子', '绿园拱桥欢呼好治愈'],
    perform: ['绿园桥边吉他太惬意', '在绿园偶遇民谣搭子', '绿园拱桥弹唱谁来认领'],
  },
  library: {
    hand_hold: ['图书馆拐角牵到搭子', '在图书馆捞个自习搭子', '图书馆门口牵手谁懂'],
    high_five: ['图书馆击掌一起上岸', '图书馆门口碰上同频人', '图书馆前击掌接满绩'],
    hug: ['图书馆偶遇贴贴搭子', '图书馆门口贴贴好治愈', '在图书馆贴贴谁懂啊'],
    give_flower: ['图书馆门口被送花啦', '图书馆前收到像素花啦', '在图书馆被递花太甜'],
    cheer: ['图书馆前抓到快乐搭子', '图书馆门口欢呼接好运', '图书馆偶遇宝藏校友'],
    perform: ['图书馆前弹唱被偶遇', '图书馆门口抓到吉他手', '图书馆前听歌太惬意'],
  },
  sunrise_hall: {
    hand_hold: ['晨兴门口牵手氛围感', '在晨兴抓到牵手搭子', '晨兴门口牵手谁懂啊'],
    high_five: ['晨兴门口击掌好有缘', '在晨兴碰上同频搭子', '晨兴门口击掌太出片'],
    hug: ['晨兴门口贴贴好出片', '在晨兴门口捞个搭子', '晨兴台阶贴贴太甜了'],
    give_flower: ['晨兴门口收到小花啦', '在晨兴门口被递花啦', '晨兴门前送花好浪漫'],
    cheer: ['晨兴门口欢呼太出片', '在晨兴抓到同频校友', '晨兴门口快乐溢出屏'],
    perform: ['晨兴门口开场迷你演出', '在晨兴偶遇吉他搭子', '晨兴门前弹唱谁来认领'],
  },
  beijing1: {
    hand_hold: ['北京一号下牵手贴贴', '在飞机下捞个牵手搭子', '北京一号前牵手谁懂'],
    high_five: ['北京一号前击掌起飞', '在飞机下碰上同频人', '北京一号击掌接好运'],
    hug: ['北京一号下贴贴好出片', '在飞机前偶遇贴贴搭子', '北京一号贴贴太甜啦'],
    give_flower: ['北京一号前被送花啦', '在飞机下收到像素花', '北京一号送花太浪漫'],
    cheer: ['北京一号前开心起飞', '在飞机下抓到快乐搭子', '北京一号欢呼太出片'],
    perform: ['北京一号前吉他太浪漫', '在飞机下偶遇弹唱搭子', '北京一号弹唱谁来认领'],
  },
};

function pickXhsMeetScene(prevLandmark = '', prevPose = '') {
  const lmPool = XHS_MEET_LANDMARKS.filter((id) => id !== prevLandmark);
  const posePool = XHS_MEET_POSES.filter((id) => id !== prevPose);
  const landmarkId = (lmPool.length ? lmPool : XHS_MEET_LANDMARKS)[crypto.randomInt(0, lmPool.length || XHS_MEET_LANDMARKS.length)];
  const poseId = (posePool.length ? posePool : XHS_MEET_POSES)[crypto.randomInt(0, posePool.length || XHS_MEET_POSES.length)];
  const pool = XHS_MEET_CAPTIONS[landmarkId]?.[poseId];
  const fallbackCaption = Array.isArray(pool) && pool.length
    ? pool[crypto.randomInt(0, pool.length)]
    : (typeof pool === 'string' && pool ? pool : '在北航抓到同频搭子');
  return { landmarkId, poseId, fallbackCaption };
}

function sanitizeXhsAiCaption(raw) {
  let s = String(raw || '').split(/\r?\n/)[0] || '';
  s = s
    .replace(/^[「『"“'‘《【(\s\-\d.、:：]+/, '')
    .replace(/[」』"”'’》】)\s]+$/, '')
    .replace(/#[^\s#]*/g, '')
    .replace(/\d+/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/\s+/g, '')
    .trim();
  if (s.length > 10) {
    s = s.replace(/[！!？?～~。，,]+$/g, '');
  }
  if (s.length < 4 || s.length > 10) return '';
  if (!/[\u4e00-\u9fa5]/.test(s)) return '';
  if (checkContent(s, 'chat')) return '';
  return s;
}

async function generateXhsSocialCaption(landmarkId, poseId, fallbackCaption) {
  try {
    const cfg = feishu && typeof feishu.getPublicAiCfg === 'function' ? feishu.getPublicAiCfg() : null;
    if (!cfg || !cfg.configured || !cfg.apiKey) {
      return { caption: fallbackCaption, source: 'fallback' };
    }
    const endpoint = typeof feishu.resolveCompletionsEndpoint === 'function'
      ? feishu.resolveCompletionsEndpoint(cfg.apiBase)
      : `${cfg.apiBase}/chat/completions`;
    const lmDesc = XHS_MEET_LANDMARK_DESC[landmarkId] || '北航校园';
    const poseDesc = XHS_MEET_POSE_DESC[poseId] || '双人合影';
    const angle = XHS_MEET_SOCIAL_ANGLES[crypto.randomInt(0, XHS_MEET_SOCIAL_ANGLES.length)];
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 4500);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || 'deepseek-chat',
          temperature: 0.92,
          max_tokens: 36,
          messages: [
            {
              role: 'system',
              content:
                '你是小红书校园生活爆款标题写手。用户在「北航像素校园」和刚认识的校友拍了一张双人方块小人合影，准备发小红书对暗号认领好友。' +
                '请只输出 1 条像真实大学生随手发的小红书短标题，有强社交感、互动感或“捞搭子/扩列/谁懂啊/好出片/求认领”的网感。' +
                '硬性规则：① 严格 6～10 个字（含标点总长绝不超过 10 字）；② 不带引号、书名号、#标签、任何 emoji 表情和任何数字；③ 禁止呆板旅游式“XX前留念/XX打卡照”；④ 只输出标题本身，不要任何解释。',
            },
            {
              role: 'user',
              content: `合影地点：${lmDesc}；双人动作：${poseDesc}；风格侧重：${angle}。请直接输出 1 条 6～10 字小红书短标题：`,
            },
          ],
        }),
        signal: ctrl.signal,
      });
      if (!resp.ok) return { caption: fallbackCaption, source: 'fallback' };
      const data = await resp.json().catch(() => null);
      const raw = data?.choices?.[0]?.message?.content || '';
      const clean = sanitizeXhsAiCaption(raw);
      if (clean) return { caption: clean, source: 'deepseek' };
    } finally {
      clearTimeout(tm);
    }
  } catch {}
  return { caption: fallbackCaption, source: 'fallback' };
}

function generateXhsCodePair() {
  const senderCode = String(crypto.randomInt(100000, 1000000));
  let receiverCode = String(crypto.randomInt(100000, 1000000));
  while (receiverCode === senderCode) {
    receiverCode = String(crypto.randomInt(100000, 1000000));
  }
  return { senderCode, receiverCode };
}

function formatXhsMeetUser(u, viewerId) {
  if (!u) return null;
  const isSelf = Number(viewerId) === Number(u.id);
  const remark = isSelf ? '' : getPrivateFriendRemark(viewerId, u.id, true);
  return {
    id: u.id,
    pixelId: u.pixel_id || '',
    pixelCodeSeed: u.pixel_id || u.gid || String(u.id),
    gid: u.gid || '',
    skin: u.skinh || null,
    avatar: u.avatar || null,
    remark,
  };
}

function formatXhsMeetRow(row, viewerId) {
  if (!row) return null;
  const senderU = Q.userById.get(row.sender_id);
  const receiverU = Q.userById.get(row.receiver_id);
  if (!senderU || !receiverU || senderU.banned || receiverU.banned) return null;
  const role = Number(row.sender_id) === Number(viewerId) ? 'sender' : 'receiver';
  return {
    id: row.id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    role,
    landmarkId: row.landmark_id,
    poseId: row.pose_id,
    caption: row.caption,
    senderCode: row.sender_code,
    receiverCode: row.receiver_code,
    created: row.created,
    readAt: Number(row.read_at || 0),
    unread: role === 'receiver' && !Number(row.read_at || 0),
    sender: formatXhsMeetUser(senderU, viewerId),
    receiver: formatXhsMeetUser(receiverU, viewerId),
  };
}

function listXhsMeetsPayload(viewerId) {
  const rows = Q.listXhsMeetsForUser.all(viewerId, viewerId);
  const list = [];
  for (const r of rows) {
    const item = formatXhsMeetRow(r, viewerId);
    if (item) list.push(item);
  }
  const unreadCount = Number(Q.countUnreadXhsMeets.get(viewerId)?.n || 0);
  return { list, unreadCount };
}

const pubUser = id => {
  const r = Q.userById.get(id);
  const rawState = r ? (pendingStates.has(r.id) ? pendingStates.get(r.id) : r.last_state) : null;
  if (!r) return null;
  return {
    id: r.id,
    account: r.account || '',
    name: '',
    pixelId: r.pixel_id || '',
    pixelCodeSeed: r.pixel_id || r.gid || String(r.id),
    role: r.role,
    cocreator: Boolean(r.cocreator || r.studio_reviewer || r.role === 'admin'),
    studioReviewer: Boolean(r.studio_reviewer || r.role === 'admin'),
    gid: r.gid,
    v: r.vstatus,
    schoolShort: resolveSchoolShort(r),
    nameVerified: 1,
    pendingNameRequest: null,
    lastNameReview: null,
    skin: r.skinh || null,
    avatar: r.avatar || null,
    email: r.email ? mailer.maskEmail(r.email) : null,
    emailBound: !!r.email,
    canLegacyReset: !r.legacy_reset_used,
    lastState: parseStoredState(rawState),
    lang: normalizeLang(r.lang),
    gender: normalizeGender(r.gender),
    college: VALID_COLLEGES.has(r.college || '') ? r.college : '',
    studyTags: parseStudyTagsJson(r.study_tags),
    studyStats: typeof studyApi !== 'undefined' && studyApi.getUserStudySummary ? studyApi.getUserStudySummary(r.id) : null,
    gradYear: '',
    bio: '',
    signature: '',
    clubs: getUserClubs(r.id, r.id),
    friendRemarks: getPrivateFriendRemarksObj(r.id),
    pendingFriendRequests: Number(Q.countPendingIncoming.get(r.id)?.n || 0),
    unreadXhsMeets: Number(Q.countUnreadXhsMeets.get(r.id)?.n || 0),
  };
};

const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,120}\.[a-z]{2,18}$/i;
function normalizeEmail(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return s.length <= 100 && EMAIL_RE.test(s) ? s : '';
}
function buaaRoleForEmail(email) {
  const at = email.indexOf('@');
  if (at < 0) return null;
  const dom = email.slice(at + 1);
  if (dom === 'alumni.edu.example.org' || dom.endsWith('.alumni.edu.example.org')) return 'alumni';
  if (dom === 'edu.example.org' || dom.endsWith('.edu.example.org')) return 'student';
  return null;
}
const emailSendIpHits = new Map();
const emailSendUserHits = new Map();
const emailSendAddrHits = new Map();
const EMAIL_IP_LIMIT = Math.max(6, Number(process.env.CAMPUS_EMAIL_IP_LIMIT || 24));
const EMAIL_USER_LIMIT = Math.max(3, Number(process.env.CAMPUS_EMAIL_USER_LIMIT || 6));
const EMAIL_ADDR_LIMIT = Math.max(2, Number(process.env.CAMPUS_EMAIL_ADDR_LIMIT || 4));
const EMAIL_WINDOW_MS = 600000;

function hitQuotaBucket(map, key, limit, now) {
  if (!key) return { ok: true, rollback: () => {} };
  const arr = (map.get(key) || []).filter((t) => now - t < EMAIL_WINDOW_MS);
  if (arr.length >= limit) return { ok: false, rollback: () => {} };
  arr.push(now);
  map.set(key, arr);
  if (map.size > 5000) {
    for (const [k, v] of map) if (!v.some((t) => now - t < EMAIL_WINDOW_MS)) map.delete(k);
  }
  return {
    ok: true,
    rollback: () => {
      const cur = map.get(key);
      if (!cur) return;
      const idx = cur.lastIndexOf(now);
      if (idx >= 0) cur.splice(idx, 1);
      if (!cur.length) map.delete(key);
    },
  };
}

// 按身份（已登录用户优先 userId + 目标邮箱 + 校内 NAT 兼容 IP 阈值）限流，并支持发信失败回滚避免 502 误锁 429
function acquireEmailSendQuota(ip, userId, email) {
  const now = Date.now();
  const qAddr = hitQuotaBucket(emailSendAddrHits, email, EMAIL_ADDR_LIMIT, now);
  if (!qAddr.ok) return { ok: false, rollback: () => {} };
  const qUser = userId ? hitQuotaBucket(emailSendUserHits, String(userId), EMAIL_USER_LIMIT, now) : { ok: true, rollback: () => {} };
  if (!qUser.ok) { qAddr.rollback(); return { ok: false, rollback: () => {} }; }
  // 已登录用户放宽同 IP 阈值（兼容北航校园网多人共享 NAT 出口 IP），未登录仍保防刷底线
  const ipCap = userId ? EMAIL_IP_LIMIT : Math.min(12, EMAIL_IP_LIMIT);
  const qIp = hitQuotaBucket(emailSendIpHits, ip, ipCap, now);
  if (!qIp.ok) { qUser.rollback(); qAddr.rollback(); return { ok: false, rollback: () => {} }; }
  return {
    ok: true,
    rollback: () => { qIp.rollback(); qUser.rollback(); qAddr.rollback(); },
  };
}
function checkEmailCodeRecord(email, purpose, code, consume = true) {
  const now = Date.now();
  Q.purgeEmailCodes.run(now);
  const row = Q.getEmailCode.get(email);
  if (!row || row.purpose !== purpose || row.expires <= now) {
    return { ok: false, err: '验证码已过期或尚未获取，请重新获取' };
  }
  if (row.tries >= 5) {
    Q.delEmailCode.run(email);
    return { ok: false, err: '验证码错误次数过多，请重新获取' };
  }
  const want = sha(email + ':' + purpose + ':' + String(code || '').trim());
  const a = Buffer.from(want, 'hex'), b = Buffer.from(row.code_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    Q.incEmailCodeTry.run(email);
    if (row.tries + 1 >= 5) Q.delEmailCode.run(email);
    return { ok: false, err: '验证码不正确' };
  }
  if (consume) Q.delEmailCode.run(email);
  return { ok: true };
}
// 校验 PNG dataURL：魔数 + IHDR 尺寸；要么精确 w×h，要么不超过 maxW×maxH
function pngData(url, w, h, maxW, maxH) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+\/=]+)$/.exec(String(url || '')); if (!m) return null;
  const buf = Buffer.from(m[1], 'base64'); if (buf.length < 33 || buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || buf.subarray(12, 16).toString() !== 'IHDR') return null;
  const W = buf.readUInt32BE(16), H = buf.readUInt32BE(20);
  if (w ? (W !== w || H !== h) : (W < 1 || H < 1 || W > maxW || H > maxH)) return null;
  return { url: 'data:image/png;base64,' + m[1] };
}

function generateSafeResetName(gid) {
  const tail = String(gid || '').replace(/\D/g, '').slice(-4);
  const candidates = [];
  if (tail.length === 4) candidates.push(`北航同学_${tail}`);
  for (let i = 0; i < 24; i++) {
    candidates.push(`北航同学_${crypto.randomInt(1000, 9999)}`);
  }
  for (const cand of candidates) {
    if (!Q.userByName.get(cand)) return cand;
  }
  return `北航_${crypto.randomInt(100000, 999999)}`;
}

function detectNameRisk(rawName) {
  const nm = String(rawName || '').trim();
  if (!nm) return '';
  if (RESERVED.test(nm)) return '包含系统保留词';
  const hit = checkContent(nm, 'id');
  if (hit) return `命中敏感词（${hit.label || hit.category || '违规'}）`;
  return '';
}

function validateCandidateUserName(nextName, curUserId, curName = '', modMeta = null) {
  if (!nextName) return { ok: false, code: 400, error: '请输入 ID（昵称）' };
  if (!NAME_RE.test(nextName)) return { ok: false, code: 400, error: 'ID（昵称）需为 2～12 个字，只能用中文、字母、数字、下划线' };
  if (nextName.toLowerCase() !== String(curName || '').toLowerCase()) {
    const nameHit = checkContent(nextName, 'id');
    if (nameHit) {
      aliyunMod.reportLocalSevereHit(nextName, 'id', nameHit, { subject: 'ID（昵称）', userId: curUserId, userName: curName, meta: modMeta });
    } else if (RESERVED.test(nextName) && aliyunMod.recordOffense) {
      aliyunMod.recordOffense({ scope: 'id', subject: 'ID（昵称）', source: 'local', riskLevel: 'medium', labels: ['reserved_word'], labelText: '系统保留词', text: nextName, userId: curUserId, userName: curName, meta: modMeta });
    }
    if (RESERVED.test(nextName) || nameHit) {
      return {
        ok: false,
        code: 400,
        error: nameHit ? contentFilter.formatRejectMessage(nameHit, 'ID（昵称）') : '这个 ID（昵称）不能用',
        modBlocked: Boolean(nameHit && !RESERVED.test(nextName)),
        localHit: nameHit || null,
      };
    }
  }
  const dupName = Q.userByName.get(nextName);
  if (dupName && dupName.id !== curUserId) return { ok: false, code: 409, error: '这个 ID（昵称）已经有人用了' };
  const dupPending = Q.pendingNameReqByNewName.get(nextName);
  if (dupPending && dupPending.user_id !== curUserId) {
    return { ok: false, code: 409, error: '该 ID（昵称）已有其他同学正在申请审核，请换一个' };
  }
  return { ok: true };
}

function submitNameChangeRequest(curUser, rawNewName) {
  const nextName = String(rawNewName ?? '').trim();
  const curName = String(curUser?.name || '');
  const v = validateCandidateUserName(nextName, curUser.id, curName);
  if (!v.ok) return v;
  const now = Date.now();
  const existing = Q.pendingNameReqByUser.get(curUser.id);
  if (existing) {
    if (existing.new_name === nextName) {
      return { ok: true, id: existing.id, pendingName: nextName, reused: true };
    }
    Q.updatePendingNameReq.run(curName, nextName, now, existing.id);
    return { ok: true, id: existing.id, pendingName: nextName, updated: true };
  }
  const ins = Q.addNameReq.run(curUser.id, curName, nextName, now);
  return { ok: true, id: Number(ins.lastInsertRowid), pendingName: nextName, created: true };
}

function adminResetUserName(userId, rawNewName = '', reviewerName = '管理员') {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
  const u = Q.userById.get(id);
  if (!u) return { ok: false, code: 404, error: '找不到该账号' };
  const oldName = String(u.name || '');
  const trimmed = String(rawNewName ?? '').trim();
  let nextName = trimmed;
  if (!nextName) {
    nextName = generateSafeResetName(u.gid);
  } else {
    if (!NAME_RE.test(nextName)) {
      return { ok: false, code: 400, error: '新 ID（昵称）需为 2～12 个字，只能用中文、字母、数字、下划线' };
    }
    const hit = checkContent(nextName, 'id');
    if (RESERVED.test(nextName) || hit) {
      return { ok: false, code: 400, error: hit ? contentFilter.formatRejectMessage(hit, '新 ID（昵称）') : '该新 ID（昵称）包含保留词，不能使用' };
    }
    const dup = Q.userByName.get(nextName);
    if (dup && dup.id !== u.id) {
      return { ok: false, code: 409, error: '该 ID（昵称）已被其他玩家占用' };
    }
  }
  const now = Date.now();
  const by = cleanText(reviewerName || '管理员', 32) || '管理员';
  try {
    Q.setUserNameVerified.run(nextName, now, by, u.id);
    Q.cancelPendingNameReqsByUser.run(now, u.id);
  } catch (e) {
    return { ok: false, code: 409, error: '该 ID（昵称）已被其他玩家占用' };
  }
  if (hooks.updateUserName) hooks.updateUserName(u.id, nextName, { forced: true, oldName });
  const penaltyMailQueued = sendUserPenaltyEmail(u, {
    actionType: 'reset_name',
    actionLabel: '违规 ID 强制重置',
    scene: '账号昵称 / ID 规范审核',
    reason: '原账号昵称（ID）不符合校园社区命名规范，已被管理员合规核查处理。',
    penaltyDetail: `原 ID 已被强制重置为「${nextName}」，账号原有存档、好友与认证状态完整保留；后续如需再次改名，请在个人主页提交合规昵称审核。`,
    reviewer: by,
  });
  return { ok: true, id: u.id, oldName, name: nextName, gid: u.gid || '', account: u.account || '', nameVerified: 1, penaltyMailQueued };
}

function parseAlertMeta(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    const o = JSON.parse(String(raw));
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
}

function formatLinkedAccountObj(u, matchBy, matchStrong, ipUsersCount = 1) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name || '',
    account: u.account || '',
    gid: u.gid || '',
    role: u.role || 'user',
    vstatus: u.vstatus || 'none',
    banned: Boolean(u.banned),
    mutedUntil: Number(u.muted_until || 0),
    isMuted: Number(u.muted_until || 0) > Date.now(),
    matchBy,
    matchStrong: Boolean(matchStrong),
    ipUsersCount: Math.max(1, Number(ipUsersCount) || 1),
  };
}

function buildOffenderHistoryBundle() {
  const allAlerts = aliyunMod.listAllAlertsForHistory ? aliyunMod.listAllAlertsForHistory(600) : aliyunMod.listSevereAlerts(300);
  const allOffenses = aliyunMod.listOffenses ? aliyunMod.listOffenses(1200) : [];
  const blockedLogs = aliyunMod.listRecentBlockedLogs ? aliyunMod.listRecentBlockedLogs(300) : [];

  const events = [];
  const byAlertId = new Map();
  for (const a of allAlerts) {
    const m = parseAlertMeta(a.meta_json) || {};
    const ev = {
      ts: Number(a.ts || 0),
      scope: String(a.scope || ''),
      subject: String(a.subject || ''),
      source: String(a.source || 'aliyun'),
      riskLevel: String(a.risk_level || 'high'),
      severityType: String(a.severity_type || ''),
      severityLabel: String(a.severity_label || ''),
      labelText: String(a.label_text || a.severity_label || '高危违规'),
      snippet: String(a.snippet || ''),
      userId: Number(a.user_id || 0),
      userName: String(a.user_name || '').trim(),
      account: String(m.attemptAccount || m.account || '').trim().toLowerCase(),
      email: normalizeEmail(m.attemptEmail || m.email || ''),
      ip: cleanIp(m.ip || ''),
      status: String(a.status || 'pending'),
      alertId: Number(a.id || 0),
      isSevere: true,
      isId: a.scope === 'id',
    };
    events.push(ev);
    if (ev.alertId > 0) byAlertId.set(ev.alertId, ev);
  }
  for (const o of allOffenses) {
    const aid = Number(o.alert_id || 0);
    if (aid > 0 && byAlertId.has(aid)) {
      const existing = byAlertId.get(aid);
      if (!existing.ip && o.ip) existing.ip = cleanIp(o.ip);
      if (!existing.account && o.account) existing.account = String(o.account).trim().toLowerCase();
      if (!existing.email && o.email) existing.email = normalizeEmail(o.email);
      continue;
    }
    events.push({
      ts: Number(o.ts || 0),
      scope: String(o.scope || ''),
      subject: String(o.subject || ''),
      source: String(o.source || 'aliyun'),
      riskLevel: String(o.risk_level || 'high'),
      severityType: String(o.severity_type || ''),
      severityLabel: String(o.severity_label || ''),
      labelText: String(o.label_text || o.severity_label || o.labels || '违禁内容'),
      snippet: String(o.snippet || ''),
      userId: Number(o.user_id || 0),
      userName: String(o.user_name || '').trim(),
      account: String(o.account || '').trim().toLowerCase(),
      email: normalizeEmail(o.email || ''),
      ip: cleanIp(o.ip || ''),
      status: 'blocked',
      alertId: aid,
      isSevere: Boolean(o.severity_type),
      isId: o.scope === 'id',
    });
  }
  for (const l of blockedLogs) {
    const lTs = Number(l.ts || 0);
    const lUid = Number(l.user_id || 0);
    const lScope = String(l.scope || '');
    const lSnip = String(l.snippet || '');
    const dup = events.some((ev) =>
      ev.scope === lScope &&
      ev.userId === lUid &&
      ev.snippet === lSnip &&
      Math.abs(ev.ts - lTs) <= 4500
    );
    if (dup) continue;
    const zhLabels = l.labels
      ? String(l.labels).split(',').map((k) => (aliyunMod.mapLabelToZh ? aliyunMod.mapLabelToZh(k) : k)).filter(Boolean).join('、')
      : '云审拦截';
    events.push({
      ts: lTs,
      scope: lScope,
      subject: lScope === 'id' ? 'ID（昵称）' : lScope,
      source: 'aliyun',
      riskLevel: String(l.risk_level || 'high'),
      severityType: '',
      severityLabel: '',
      labelText: zhLabels || '云审拦截',
      snippet: lSnip,
      userId: lUid,
      userName: String(l.user_name || '').trim(),
      account: '',
      email: '',
      ip: '',
      status: 'blocked',
      alertId: 0,
      isSevere: false,
      isId: lScope === 'id',
    });
  }
  events.sort((x, y) => (y.ts - x.ts) || (y.alertId - x.alertId));
  const ipUsersCache = new Map();
  const getUsersByIp = (ip) => {
    const k = cleanIp(ip);
    if (!k) return [];
    if (!ipUsersCache.has(k)) {
      let rows = [];
      try { rows = Q.usersByIp.all(k, k) || []; } catch {}
      ipUsersCache.set(k, rows);
    }
    return ipUsersCache.get(k);
  };
  return { events, getUsersByIp };
}

function resolveAlertOffenderInfo(a, bundle) {
  const meta = parseAlertMeta(a.meta_json || a.meta);
  const attemptIp = cleanIp(meta?.ip || '');
  const attemptAccount = String(meta?.attemptAccount || meta?.account || '').trim();
  const attemptEmail = normalizeEmail(meta?.attemptEmail || meta?.email || '');
  const attemptName = String(meta?.attemptName || '').trim();
  const rawUid = Number(a.user_id ?? a.userId ?? 0);
  const rawUname = String(a.user_name ?? a.userName ?? '').trim();
  const scope = String(a.scope || '');
  const snippet = String(a.snippet || '');
  const alertId = Number(a.id || 0);
  const alertTs = Number(a.ts || 0);

  let u = rawUid > 0 ? Q.userById.get(rawUid) : null;
  if (!u && rawUname) u = Q.userByName.get(rawUname) || null;
  if (!u && scope === 'id' && snippet) u = Q.userByName.get(snippet) || null;

  let linkedUser = null;
  if (!u) {
    if (attemptAccount) {
      const byAcc = Q.userByAccount.get(attemptAccount);
      if (byAcc) linkedUser = formatLinkedAccountObj(byAcc, 'account', true, 1);
    }
    if (!linkedUser && attemptEmail) {
      const byEm = Q.userByEmail.get(attemptEmail);
      if (byEm) linkedUser = formatLinkedAccountObj(byEm, 'email', true, 1);
    }
    if (!linkedUser && attemptIp) {
      const ipUsers = bundle.getUsersByIp(attemptIp);
      if (ipUsers.length) {
        const near = ipUsers.find((cand) => Math.abs(Number(cand.created || 0) - alertTs) <= 24 * 3600 * 1000);
        const picked = near || (ipUsers.length === 1 ? ipUsers[0] : null);
        if (picked) linkedUser = formatLinkedAccountObj(picked, 'ip', false, ipUsers.length);
      }
    }
  }

  const uids = new Set();
  if (rawUid > 0) uids.add(rawUid);
  if (u && u.id > 0) uids.add(u.id);
  if (linkedUser && linkedUser.matchStrong && linkedUser.id > 0) uids.add(linkedUser.id);

  const accs = new Set();
  if (attemptAccount) accs.add(attemptAccount.toLowerCase());
  if (u && u.account) accs.add(String(u.account).trim().toLowerCase());
  if (linkedUser && linkedUser.matchStrong && linkedUser.account) accs.add(String(linkedUser.account).trim().toLowerCase());

  const emails = new Set();
  if (attemptEmail) emails.add(attemptEmail);
  if (u && u.email) { const em = normalizeEmail(u.email); if (em) emails.add(em); }

  const ips = new Set();
  if (attemptIp) ips.add(attemptIp);
  let userRegIpSafe = '';
  if (u && u.reg_ip) {
    const rip = cleanIp(u.reg_ip);
    if (rip && bundle.getUsersByIp(rip).length <= 2) {
      ips.add(rip);
      userRegIpSafe = rip;
    }
  }

  const legacyFallback = uids.size === 0 && accs.size === 0 && emails.size === 0 && ips.size === 0;
  const matched = [];
  for (const ev of bundle.events) {
    const isCur = alertId > 0 && ev.alertId === alertId;
    if (isCur) {
      matched.push({ ...ev, isCurrent: true });
      continue;
    }
    let hit = false;
    if (!legacyFallback) {
      if (ev.userId > 0 && uids.has(ev.userId)) hit = true;
      else if (ev.account && accs.has(ev.account)) hit = true;
      else if (ev.email && emails.has(ev.email)) hit = true;
      else if (ev.ip && ips.has(ev.ip)) {
        if (attemptIp && ev.ip === attemptIp) hit = true;
        else if (userRegIpSafe && ev.ip === userRegIpSafe && u && Math.abs(ev.ts - Number(u.created || 0)) <= 24 * 3600 * 1000) hit = true;
      }
    } else {
      if (rawUname && ev.userName && ev.userName.toLowerCase() === rawUname.toLowerCase()) hit = true;
      else if (ev.userId === 0 && snippet && ev.snippet === snippet && Math.abs(ev.ts - alertTs) <= 30 * 60 * 1000) hit = true;
    }
    if (hit) matched.push({ ...ev, isCurrent: false });
  }
  if (alertId > 0 && !matched.some((x) => x.isCurrent)) {
    matched.unshift({
      ts: alertTs,
      scope,
      subject: String(a.subject || ''),
      source: String(a.source || 'aliyun'),
      riskLevel: String(a.risk_level || a.riskLevel || 'high'),
      severityType: String(a.severity_type || a.severityType || ''),
      severityLabel: String(a.severity_label || a.severityLabel || ''),
      labelText: String(a.label_text || a.labelText || a.severity_label || a.severityLabel || '高危违规'),
      snippet,
      userId: rawUid,
      userName: rawUname,
      account: attemptAccount.toLowerCase(),
      email: attemptEmail,
      ip: attemptIp,
      status: String(a.status || 'pending'),
      alertId,
      isSevere: true,
      isId: scope === 'id',
      isCurrent: true,
    });
  }

  const totalViolationCount = Math.max(1, matched.length);
  const idViolationCount = matched.filter((x) => x.isId).length;
  const severeAlertCount = matched.filter((x) => x.isSevere).length;
  const violationHistory = matched.slice(0, 15).map((ev) => ({
    ts: ev.ts,
    scope: ev.scope,
    subject: ev.subject || (ev.isId ? 'ID（昵称）' : ev.scope),
    snippet: ev.snippet,
    labelText: ev.labelText,
    source: ev.source,
    status: ev.status,
    isId: ev.isId,
    isSevere: ev.isSevere,
    isCurrent: Boolean(ev.isCurrent),
    ip: ev.ip || '',
    account: ev.account || '',
  }));

  return {
    u,
    linkedUser,
    meta,
    attemptIp,
    attemptAccount,
    attemptEmail,
    attemptName,
    totalViolationCount,
    idViolationCount,
    severeAlertCount,
    isRepeatOffender: totalViolationCount >= 2,
    isRepeatIdOffender: idViolationCount >= 2,
    historyPartial: legacyFallback,
    violationHistory,
  };
}

function resolveAlertTargetUser(a, targetUserId = 0) {
  const explicitUid = Number(targetUserId || 0);
  if (Number.isInteger(explicitUid) && explicitUid > 0) {
    return Q.userById.get(explicitUid) || null;
  }
  if (a.user_id > 0) {
    const byId = Q.userById.get(a.user_id);
    if (byId) return byId;
  }
  if (a.user_name) {
    const byName = Q.userByName.get(a.user_name);
    if (byName) return byName;
  }
  if (a.scope === 'id' && a.snippet) {
    const bySnip = Q.userByName.get(a.snippet);
    if (bySnip) return bySnip;
  }
  const meta = parseAlertMeta(a.meta_json);
  if (meta?.attemptAccount) {
    const byAcc = Q.userByAccount.get(String(meta.attemptAccount).trim());
    if (byAcc) return byAcc;
  }
  if (meta?.attemptEmail) {
    const byEm = Q.userByEmail.get(normalizeEmail(meta.attemptEmail));
    if (byEm) return byEm;
  }
  return null;
}

function adminApproveNameRequest(reqId, reviewerName = '管理员', note = '') {
  const id = Number(reqId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '申请参数不对' };
  const reqRow = Q.nameReqById.get(id);
  if (!reqRow || reqRow.status !== 'pending') return { ok: false, code: 404, error: '该改名申请不存在或已处理' };
  const u = Q.userById.get(reqRow.user_id);
  if (!u) return { ok: false, code: 404, error: '对应账号不存在' };
  const dup = Q.userByName.get(reqRow.new_name);
  if (dup && dup.id !== u.id) return { ok: false, code: 409, error: `ID「${reqRow.new_name}」已被其他玩家占用，请驳回此申请` };
  const now = Date.now();
  const by = cleanText(reviewerName || '管理员', 32) || '管理员';
  const cleanNote = cleanText(note || '', 200);
  const oldName = String(u.name || '');
  try {
    Q.setUserNameVerified.run(reqRow.new_name, now, by, u.id);
    Q.finishNameReq.run('approved', by, cleanNote, now, reqRow.id);
  } catch (e) {
    return { ok: false, code: 409, error: '该 ID（昵称）已被其他玩家占用' };
  }
  if (hooks.updateUserName) hooks.updateUserName(u.id, reqRow.new_name, { approved: true, oldName });
  return { ok: true, id: reqRow.id, userId: u.id, oldName, newName: reqRow.new_name, gid: u.gid || '' };
}

function adminRejectNameRequest(reqId, reviewerName = '管理员', note = '') {
  const id = Number(reqId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '申请参数不对' };
  const reqRow = Q.nameReqById.get(id);
  if (!reqRow || reqRow.status !== 'pending') return { ok: false, code: 404, error: '该改名申请不存在或已处理' };
  const now = Date.now();
  const by = cleanText(reviewerName || '管理员', 32) || '管理员';
  const cleanNote = cleanText(note || '', 200);
  Q.finishNameReq.run('rejected', by, cleanNote, now, reqRow.id);
  if (hooks.notifyUser) {
    try {
      hooks.notifyUser(reqRow.user_id, {
        t: 'name_rejected',
        reqId: reqRow.id,
        newName: reqRow.new_name,
        note: cleanNote,
        m: `你的改名申请「${reqRow.new_name}」未通过审核${cleanNote ? '：' + cleanNote : ''}`,
      });
    } catch {}
  }
  return { ok: true, id: reqRow.id, userId: reqRow.user_id, newName: reqRow.new_name, note: cleanNote };
}

function adminSetUserNameVerified(userId, verified, reviewerName = '管理员') {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
  const u = Q.userById.get(id);
  if (!u) return { ok: false, code: 404, error: '找不到该账号' };
  const flag = verified ? 1 : 0;
  const now = flag ? Date.now() : 0;
  const by = flag ? (cleanText(reviewerName || '管理员', 32) || '管理员') : '';
  Q.setNameVerified.run(flag, now, by, u.id);
  return { ok: true, id: u.id, name: u.name, nameVerified: flag, nameVerifiedAt: now, nameVerifiedBy: by };
}

function adminBatchVerifyUserNames(userIds = [], reviewerName = '管理员') {
  const ids = Array.from(new Set((Array.isArray(userIds) ? userIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 200);
  if (!ids.length) return { ok: false, code: 400, error: '没有选择需要核验的账号' };
  const now = Date.now();
  const by = cleanText(reviewerName || '管理员', 32) || '管理员';
  let verifiedCount = 0;
  const skippedRisk = [];
  const auditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const id of ids) {
      const u = Q.userById.get(id);
      if (!u) continue;
      const risk = detectNameRisk(u.name);
      const aiA = auditMap ? auditMap.get(String(u.name || '').trim().toLowerCase()) : null;
      const aiRisky = Boolean(aiA && (aiA.riskLevel === 'high' || aiA.riskLevel === 'medium'));
      if (risk || aiRisky) {
        skippedRisk.push({
          id: u.id,
          name: u.name,
          risk: risk || `AI 标记${aiA.riskLevel === 'high' ? '高风险' : '中风险'}（${(aiA.categories || []).join('/')}）`,
        });
        continue;
      }
      Q.setNameVerified.run(1, now, by, u.id);
      verifiedCount++;
    }
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    return { ok: false, code: 500, error: '批量核验失败，请重试' };
  }
  return { ok: true, verifiedCount, skippedRisk };
}

function formatAdminUserRow(u, pendingMap = null, verifCountMap = null, aiAuditMap = null) {
  const nameRisk = detectNameRisk(u.name);
  const aiAudit = aiAuditMap ? (aiAuditMap.get(String(u.name || '').trim().toLowerCase()) || null) : null;
  return {
    id: u.id,
    name: u.name,
    account: u.account || '',
    gid: u.gid,
    role: u.role,
    cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'),
    studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'),
    vstatus: u.vstatus || 'none',
    banned: !!u.banned,
    mutedUntil: Number(u.muted_until || 0),
    muteReason: String(u.mute_reason || ''),
    isMuted: Number(u.muted_until || 0) > Date.now(),
    online: Boolean(hooks.getUserPresence && hooks.getUserPresence(u.id)?.online),
    email: u.email ? mailer.maskEmail(u.email) : null,
    emailBound: !!u.email,
    nameVerified: Number(u.name_verified || 0),
    nameVerifiedAt: Number(u.name_verified_at || 0),
    nameVerifiedBy: u.name_verified_by || '',
    nameRisk,
    aiAudit,
    pendingNewName: pendingMap ? (pendingMap.get(u.id) || '') : '',
    verifCount: verifCountMap ? (verifCountMap.get(u.id) || 0) : 0,
    created: u.created,
  };
}

function getPendingNameMap() {
  const m = new Map();
  for (const r of Q.listPendingNameReqs.all()) m.set(r.user_id, r.new_name);
  return m;
}
function getVerifCountMap() {
  const m = new Map();
  for (const r of Q.countVerifByUserAll.all()) m.set(Number(r.user_id), Number(r.n || 0));
  return m;
}

// 实名认证材料永久留存：绝不删除任何认证截图；审核/邮箱自动认证仅流转状态与审核人
function archivePendingVerifByEmail(userId, vRole) {
  const now = Date.now();
  Q.finishPendingVerifRecords.run(vRole, now, '北航邮箱自动认证', userId);
  Q.finishLegacyVerif.run(vRole, now, '北航邮箱自动认证', userId);
}
function decideVerifRecord(name, result, reviewerName = '管理员') {
  const u = Q.userByName.get(String(name || ''));
  if (!u || !['student', 'alumni', 'reject'].includes(result)) return { ok: false, code: 400, error: '参数不对' };
  const now = Date.now();
  const by = cleanText(String(reviewerName || '管理员'), 24) || '管理员';
  const nextUserV = result === 'reject' ? 'none' : result;
  const nextRecStatus = result === 'reject' ? 'rejected' : result;
  Q.setV.run(nextUserV, u.id);
  Q.finishPendingVerifRecords.run(nextRecStatus, now, by, u.id);
  Q.finishLegacyVerif.run(nextRecStatus, now, by, u.id);
  return { ok: true, userId: u.id, status: nextRecStatus };
}
function readVerifRecordMedia(recordId) {
  const id = Number(recordId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = Q.verifRecordById.get(id);
  if (!row) return null;
  if (row.img_file && VERIF_MEDIA_NAME_RE.test(row.img_file)) {
    const fp = path.join(VERIF_UPLOADS_DIR, row.img_file);
    if (fs.existsSync(fp)) {
      const ext = row.img_file.endsWith('.png') ? 'png' : 'jpg';
      return { buf: fs.readFileSync(fp), mime: ext === 'png' ? 'image/png' : 'image/jpeg' };
    }
  }
  if (row.img_data) {
    const dec = decodeVerifDataUrl(row.img_data);
    if (dec.ok) return { buf: dec.buf, mime: dec.mime };
  }
  return null;
}
function getVerifStats() {
  let pending = 0, approved = 0, rejected = 0, superseded = 0, total = 0;
  for (const r of Q.countVerifByStatus.all()) {
    const n = Number(r.n || 0);
    total += n;
    if (r.status === 'pending') pending += n;
    else if (r.status === 'student' || r.status === 'alumni') approved += n;
    else if (r.status === 'rejected') rejected += n;
    else if (r.status === 'superseded') superseded += n;
  }
  return { pending, approved, rejected, superseded, total };
}
function listPendingVerifSummary() {
  return db.prepare(`SELECT r.id, r.user_id, r.status, r.created, r.reviewed_at, r.reviewed_by,
      u.name, u.account, u.gid, u.email, u.vstatus
    FROM verif_records r JOIN users u ON u.id = r.user_id
    WHERE r.status = 'pending'
    ORDER BY r.created ASC, r.id ASC`).all().map((r) => ({
    id: r.id,
    user_id: r.user_id,
    name: r.name,
    account: r.account || '',
    gid: r.gid || '',
    email: r.email ? mailer.maskEmail(r.email) : '',
    vstatus: r.vstatus || 'none',
    status: r.status,
    created: r.created,
    reviewedAt: Number(r.reviewed_at || 0),
    reviewedBy: r.reviewed_by || '',
  }));
}
function listVerifArchive({ filter = 'pending', q = '', page = 1, pageSize = 20 } = {}) {
  const f = ['pending', 'approved', 'rejected', 'all'].includes(filter) ? filter : 'pending';
  const kw = String(q || '').trim();
  const sz = Math.max(5, Math.min(100, Math.floor(Number(pageSize) || 20)));
  const pg = Math.max(1, Math.floor(Number(page) || 1));
  const conds = [];
  const params = [];
  if (f === 'pending') conds.push("r.status = 'pending'");
  else if (f === 'approved') conds.push("r.status IN ('student', 'alumni')");
  else if (f === 'rejected') conds.push("r.status IN ('rejected', 'superseded')");
  if (kw) {
    conds.push("(u.name LIKE ? OR COALESCE(u.account,'') LIKE ? OR u.gid LIKE ? OR COALESCE(u.email,'') LIKE ?)");
    const like = `%${kw}%`;
    params.push(like, like, like, like);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM verif_records r JOIN users u ON u.id = r.user_id ${where}`).get(...params)?.n || 0);
  const totalPages = Math.max(1, Math.ceil(total / sz));
  const safePage = Math.min(pg, totalPages);
  const offset = (safePage - 1) * sz;
  const orderBy = f === 'pending' ? 'r.created ASC, r.id ASC' : 'r.created DESC, r.id DESC';
  const rows = db.prepare(`SELECT r.id, r.user_id, r.status, r.created, r.reviewed_at, r.reviewed_by,
      u.name, u.account, u.gid, u.email, u.vstatus, u.banned
    FROM verif_records r JOIN users u ON u.id = r.user_id
    ${where}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?`).all(...params, sz, offset);
  return {
    records: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      name: r.name,
      account: r.account || '',
      gid: r.gid || '',
      email: r.email ? mailer.maskEmail(r.email) : '',
      vstatus: r.vstatus || 'none',
      banned: !!r.banned,
      status: r.status,
      created: r.created,
      reviewedAt: Number(r.reviewed_at || 0),
      reviewedBy: r.reviewed_by || '',
    })),
    total,
    page: safePage,
    pageSize: sz,
    totalPages,
    filter: f,
    stats: getVerifStats(),
  };
}

function listNameAuditUsers({ filter = 'unverified', q = '', page = 1, pageSize = 60 } = {}) {
  const f = ['unverified', 'verified', 'risk', 'ai_risk', 'all'].includes(filter) ? filter : 'unverified';
  const kw = String(q || '').trim();
  const sz = Math.max(10, Math.min(200, Math.floor(Number(pageSize) || 60)));
  const pg = Math.max(1, Math.floor(Number(page) || 1));
  const totalUsers = Number(Q.countAllUsers.get()?.n || 0);
  const verifiedUsers = Number(Q.countVerifiedUsers.get()?.n || 0);
  const unverifiedUsers = Number(Q.countUnverifiedUsers.get()?.n || 0);
  const pendingMap = getPendingNameMap();
  const aiAuditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;

  const riskRank = (u) => {
    if (u.nameRisk) return 4;
    if (u.aiAudit && u.aiAudit.riskLevel === 'high') return 3;
    if (u.aiAudit && u.aiAudit.riskLevel === 'medium') return 2;
    if (u.aiAudit && (u.aiAudit.riskLevel === 'low' || u.aiAudit.isMeme)) return 1;
    return 0;
  };

  const cols = 'id, account, name, gid, role, vstatus, banned, email, created, name_verified, name_verified_at, name_verified_by';
  // 未核验队列 ≤ 5000 时全量做极速词库 + AI 缓存标红排序（~2ms），本地词库命中 > AI高风险 > AI中风险 > AI梗提示 自动置顶
  let riskCount = 0;
  let aiRiskCount = 0;
  let aiCheckedCount = 0;
  if ((f === 'unverified' || f === 'risk' || f === 'ai_risk') && unverifiedUsers <= 5000) {
    const raw = kw
      ? db.prepare(`SELECT ${cols} FROM users WHERE name_verified = 0 AND (name LIKE ? OR COALESCE(account,'') LIKE ? OR gid LIKE ? OR COALESCE(email,'') LIKE ?) ORDER BY created DESC, id DESC`).all(`%${kw}%`, `%${kw}%`, `%${kw}%`, `%${kw}%`)
      : db.prepare(`SELECT ${cols} FROM users WHERE name_verified = 0 ORDER BY created DESC, id DESC`).all();
    const mapped = raw.map((u) => formatAdminUserRow(u, pendingMap, null, aiAuditMap));
    const risky = [];
    const aiRiskyOnly = [];
    for (const u of mapped) {
      if (u.aiAudit) aiCheckedCount++;
      const isAiFlagged = Boolean(u.aiAudit && (u.aiAudit.riskLevel === 'high' || u.aiAudit.riskLevel === 'medium'));
      if (isAiFlagged) aiRiskyOnly.push(u);
      if (u.nameRisk || isAiFlagged) risky.push(u);
    }
    riskCount = risky.length;
    aiRiskCount = aiRiskyOnly.length;
    const bySeverity = (a, b) => (riskRank(b) - riskRank(a)) || (b.created - a.created) || (b.id - a.id);
    const ordered = f === 'risk'
      ? risky.sort(bySeverity)
      : (f === 'ai_risk' ? aiRiskyOnly.sort(bySeverity) : mapped.slice().sort(bySeverity));
    const total = ordered.length;
    const totalPages = Math.max(1, Math.ceil(total / sz));
    const safePage = Math.min(pg, totalPages);
    const offset = (safePage - 1) * sz;
    return {
      users: ordered.slice(offset, offset + sz),
      total,
      page: safePage,
      pageSize: sz,
      totalPages,
      filter: f,
      aiStatus: nameAiAuditor ? nameAiAuditor.getStatus() : { configured: false, webEnabled: false },
      stats: { totalUsers, verifiedUsers, unverifiedUsers, riskCount, aiRiskCount, aiCheckedCount },
    };
  }

  // 其他模式（verified / all / 超大库）直接走 SQL 分页，零内存压力
  const conds = [];
  const params = [];
  if (f === 'unverified') conds.push('name_verified = 0');
  else if (f === 'verified') conds.push('name_verified = 1');
  if (kw) {
    conds.push("(name LIKE ? OR COALESCE(account,'') LIKE ? OR gid LIKE ? OR COALESCE(email,'') LIKE ?)");
    const like = `%${kw}%`;
    params.push(like, like, like, like);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM users ${where}`).get(...params)?.n || 0);
  const totalPages = Math.max(1, Math.ceil(total / sz));
  const safePage = Math.min(pg, totalPages);
  const offset = (safePage - 1) * sz;
  const orderBy = f === 'verified' ? 'name_verified_at DESC, id DESC' : 'created DESC, id DESC';
  const rows = db.prepare(`SELECT ${cols} FROM users ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`).all(...params, sz, offset);
  return {
    users: rows.map((u) => formatAdminUserRow(u, pendingMap, null, aiAuditMap)),
    total,
    page: safePage,
    pageSize: sz,
    totalPages,
    filter: f,
    aiStatus: nameAiAuditor ? nameAiAuditor.getStatus() : { configured: false, webEnabled: false },
    stats: { totalUsers, verifiedUsers, unverifiedUsers, riskCount, aiRiskCount, aiCheckedCount },
  };
}

const analytics = createAnalytics({ db, hooks, ipOf, json, fail, readBody });
let eventsApi = null;
let nameAiAuditor = null;
const feishu = createFeishuBridge({
  db,
  dbPath: CFG.dbPath,
  ipOf,
  cleanText,
  badWord,
  moderateText,
  moderateImage,
  moderateLlmQuery,
  moderateLlmResponse,
  json,
  fail,
  readBody,
  getDeps: () => ({
    listPendingSubmissions: () => eventsApi.listPendingSubmissions(),
    listPublishedEvents: () => eventsApi.listPublishedEvents(),
    approveSubmission: (b) => eventsApi.approveSubmission(b),
    rejectSubmission: (b) => eventsApi.rejectSubmission(b),
    createEvent: (b) => eventsApi.createEvent(b),
    updateEvent: (b) => eventsApi.updateEvent(b),
    deleteEvent: (b) => eventsApi.deleteEvent(b),
    listVerifs: () => listPendingVerifSummary(),
    listVerifArchive: (opts) => listVerifArchive(opts),
    getVerifStats: () => getVerifStats(),
    readVerifRecordMedia: (id) => readVerifRecordMedia(id),
    decideVerify: (name, result, reviewerName) => decideVerifRecord(name, result, reviewerName),
    banUser: (name, reason = '') => {
      const q = String(name || '').trim();
      if (!q) return { ok: false };
      const u = Q.userByName.get(q) || Q.userByAccount.get(q);
      if (!u || u.role === 'admin') return { ok: false };
      db.prepare('UPDATE users SET banned = 1 WHERE id = ?').run(u.id);
      Q.delUserSessions.run(u.id);
      if (hooks.kickUser) {
        try { hooks.kickUser(u.id, '账号已被封禁，连接已断开'); } catch {}
      }
      const cleanReason = cleanText(reason || '', 120) || '在校园社区发布严重违规内容，经管理员核查确认违规。';
      const penaltyMailQueued = sendUserPenaltyEmail(u, {
        actionType: 'ban',
        actionLabel: '永久封禁账号',
        scene: '社区违规处置',
        reason: cleanReason,
        penaltyDetail: '账号已被永久封禁并强制断开全部在线连接，封禁期间无法登录、发言或进入社区。',
      });
      return { ok: true, penaltyMailQueued };
    },
    countUsers: () => Number(Q.countAllUsers.get()?.n || 0),
    countVerifiedUsers: () => Number(Q.countVerifiedUsers.get()?.n || 0),
    countUnverifiedUsers: () => Number(Q.countUnverifiedUsers.get()?.n || 0),
    listUsers: (kw = '') => {
      const q = String(kw || '').trim();
      const pendingMap = getPendingNameMap();
      const verifCountMap = getVerifCountMap();
      const aiAuditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;
      const cols = 'id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, muted_until, mute_reason, email, created, name_verified, name_verified_at, name_verified_by';
      if (!q) {
        return db.prepare(`SELECT ${cols} FROM users ORDER BY created DESC LIMIT 500`)
          .all()
          .map((u) => formatAdminUserRow(u, pendingMap, verifCountMap, aiAuditMap));
      }
      const like = `%${q}%`;
      const prefix = `${q}%`;
      return db.prepare(`SELECT ${cols}
        FROM users
        WHERE name LIKE ? OR COALESCE(account, '') LIKE ? OR gid LIKE ? OR COALESCE(email, '') LIKE ?
        ORDER BY (name LIKE ?) DESC, created DESC
        LIMIT 200`)
        .all(like, like, like, like, prefix)
        .map((u) => formatAdminUserRow(u, pendingMap, verifCountMap, aiAuditMap));
    },
    listNameAuditUsers: (opts) => listNameAuditUsers(opts),
    listPendingNameReqs: () => {
      const aiAuditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;
      return Q.listPendingNameReqs.all().map((r) => ({
        id: r.id,
        userId: r.user_id,
        oldName: r.old_name,
        currentName: r.current_name,
        newName: r.new_name,
        account: r.account || '',
        gid: r.gid || '',
        vstatus: r.vstatus || 'none',
        banned: !!r.banned,
        nameVerified: Number(r.name_verified || 0),
        online: Boolean(hooks.getUserPresence && hooks.getUserPresence(r.user_id)?.online),
        newNameRisk: detectNameRisk(r.new_name),
        aiAudit: aiAuditMap ? (aiAuditMap.get(String(r.new_name || '').trim().toLowerCase()) || null) : null,
        created: r.created,
      }));
    },
    getNameAiStatus: () => (nameAiAuditor ? nameAiAuditor.getStatus() : { configured: false, webEnabled: false }),
    auditNicknameWithAi: (name, opts) => (nameAiAuditor ? nameAiAuditor.auditNickname(name, opts) : Promise.resolve({ ok: false, code: 501, error: 'AI 查梗未启用' })),
    auditNicknamesBatchWithAi: (names, opts) => (nameAiAuditor ? nameAiAuditor.auditBatch(names, opts) : Promise.resolve({ ok: false, code: 501, error: 'AI 查梗未启用' })),
    listRecentNameReqs: () => Q.listRecentNameReqs.all().map((r) => ({
      id: r.id,
      userId: r.user_id,
      oldName: r.old_name,
      currentName: r.current_name,
      newName: r.new_name,
      status: r.status,
      reviewerName: r.reviewer_name || '',
      reviewNote: r.review_note || '',
      gid: r.gid || '',
      created: r.created,
      reviewedAt: Number(r.reviewed_at || 0),
    })),
    countPendingNameReqs: () => Number(Q.countPendingNameReqs.get()?.n || 0),
    approveNameRequest: (id, reviewer, note) => adminApproveNameRequest(id, reviewer, note),
    rejectNameRequest: (id, reviewer, note) => adminRejectNameRequest(id, reviewer, note),
    setUserNameVerified: (userId, verified, reviewer) => adminSetUserNameVerified(userId, verified, reviewer),
    batchVerifyUserNames: (userIds, reviewer) => adminBatchVerifyUserNames(userIds, reviewer),
    batchUnverifyUserNames: (userIds, reviewer) => {
      const ids = [...new Set((Array.isArray(userIds) ? userIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200);
      if (!ids.length) return { ok: false, code: 400, error: '请选择至少 1 个账号' };
      const now = Date.now();
      const rev = cleanText(reviewer || '管理员', 40) || '管理员';
      let count = 0;
      for (const id of ids) {
        const r = Q.setNameVerified.run(0, now, rev, id);
        if (r && r.changes > 0) count++;
      }
      return { ok: true, count };
    },
    rescanAllUserNames: ({ customPattern = '', useWordList = true, scope = 'all' } = {}) => {
      const sc = ['all', 'verified', 'unverified', 'recent7d'].includes(scope) ? scope : 'all';
      const now = Date.now();
      let sql = 'SELECT id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, muted_until, mute_reason, email, created, name_verified, name_verified_at, name_verified_by FROM users WHERE banned = 0';
      const params = [];
      if (sc === 'verified') sql += ' AND name_verified = 1';
      else if (sc === 'unverified') sql += ' AND name_verified = 0';
      else if (sc === 'recent7d') { sql += ' AND created >= ?'; params.push(now - 7 * 24 * 60 * 60 * 1000); }
      sql += ' ORDER BY id DESC LIMIT 10000';
      const rows = db.prepare(sql).all(...params);
      const rawPat = String(customPattern || '').trim().slice(0, 200);
      let customRegex = null;
      let customTerms = [];
      if (rawPat) {
        const regM = /^\/(.{1,80})\/([gimsu]*)$/.exec(rawPat);
        if (regM) {
          try { customRegex = new RegExp(regM[1], 'i'); } catch { return { ok: false, code: 400, error: '自定义正则表达式语法不对，请检查后重试' }; }
        } else {
          customTerms = rawPat.split(/[,，;；\n|]+/).map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 30);
        }
      }
      if (!useWordList && !customRegex && !customTerms.length) {
        return { ok: false, code: 400, error: '请启用最新敏感词库或填写自定义排查词/规则' };
      }
      const aiAuditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;
      const hits = [];
      for (const u of rows) {
        const nm = String(u.name || '');
        const low = nm.toLowerCase();
        const reasons = [];
        if (useWordList) {
          const rsk = detectNameRisk(nm);
          if (rsk) reasons.push(`词库命中：${rsk}`);
        }
        if (customRegex && customRegex.test(nm)) {
          reasons.push(`命中自定义正则 /${customRegex.source}/i`);
        }
        for (const t of customTerms) {
          if (low.includes(t)) reasons.push(`命中关键词「${t}」`);
        }
        if (reasons.length) {
          const aiA = aiAuditMap ? (aiAuditMap.get(low.trim()) || null) : null;
          hits.push({
            id: u.id,
            name: u.name,
            account: u.account || '',
            gid: u.gid || '',
            role: u.role,
            vstatus: u.vstatus || 'none',
            nameVerified: Number(u.name_verified || 0),
            created: u.created,
            reasons,
            aiAudit: aiA,
          });
        }
      }
      return { ok: true, scope: sc, scanned: rows.length, hitCount: hits.length, hits: hits.slice(0, 200) };
    },
    sampleAdhocAiAuditUsers: async ({ mode = 'recent', limit = 12, customCriteria = '' } = {}) => {
      if (!nameAiAuditor) return { ok: false, code: 501, error: 'AI 查梗未启用' };
      const lim = Math.max(1, Math.min(15, Number(limit) || 12));
      const crit = cleanText(customCriteria || '', 240);
      let rows = [];
      if (mode === 'verified_random') {
        rows = db.prepare('SELECT id, name, account, gid, name_verified, created FROM users WHERE banned = 0 AND name_verified = 1 ORDER BY RANDOM() LIMIT ?').all(lim);
      } else {
        rows = db.prepare('SELECT id, name, account, gid, name_verified, created FROM users WHERE banned = 0 ORDER BY id DESC LIMIT ?').all(lim);
      }
      if (!rows.length) return { ok: false, code: 400, error: '当前范围没有可抽检的账号' };
      const names = rows.map((r) => r.name);
      const r = await nameAiAuditor.auditBatch(names, { force: true, useWeb: true, customCriteria: crit, maxBatch: lim });
      if (!r.ok) return r;
      const byNorm = new Map((r.results || []).map((x) => [String(x.name || '').trim().toLowerCase(), x.audit]));
      const items = rows.map((u) => ({
        id: u.id,
        name: u.name,
        account: u.account || '',
        gid: u.gid || '',
        nameVerified: Number(u.name_verified || 0),
        created: u.created,
        audit: byNorm.get(String(u.name || '').trim().toLowerCase()) || null,
      }));
      return { ok: true, mode, customCriteria: crit, total: items.length, checkedCount: r.checkedCount || 0, items };
    },
    listRecentAutoApprovedUsers: (limit = 60) => {
      const lim = Math.max(10, Math.min(120, Number(limit) || 60));
      const pendingMap = getPendingNameMap();
      const verifCountMap = getVerifCountMap();
      const aiAuditMap = nameAiAuditor ? nameAiAuditor.getAuditMap() : null;
      const cols = 'id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, muted_until, mute_reason, email, created, name_verified, name_verified_at, name_verified_by';
      return db.prepare(`SELECT ${cols} FROM users WHERE banned = 0 ORDER BY COALESCE(NULLIF(name_verified_at, 0), created) DESC, id DESC LIMIT ?`)
        .all(lim)
        .map((u) => formatAdminUserRow(u, pendingMap, verifCountMap, aiAuditMap));
    },
    getStudioModuleChoices: () => (studioCloud && studioCloud.getModuleChoices ? studioCloud.getModuleChoices() : []),
    suggestStudioModule: (info) => (studioCloud && studioCloud.suggestModuleForInput ? studioCloud.suggestModuleForInput(info) : ''),
    planBugToStudio: (info) => (studioCloud && studioCloud.planBugToStudio ? studioCloud.planBugToStudio(info) : Promise.resolve({ ok: false, code: 501, error: '共创工作台未启用' })),
    planMaterialToStudio: (info) => (studioCloud && studioCloud.planMaterialToStudio ? studioCloud.planMaterialToStudio(info) : Promise.resolve({ ok: false, code: 501, error: '共创工作台未启用' })),
    resetUserName: (userId, newName, reviewer) => adminResetUserName(userId, newName, reviewer),
    getModerationSummary: () => {
      const rawAlerts = aliyunMod.listSevereAlerts(120);
      const historyBundle = buildOffenderHistoryBundle();
      const severeAlerts = rawAlerts.map((a) => {
        const info = resolveAlertOffenderInfo(a, historyBundle);
        const u = info.u;
        return {
          id: a.id,
          ts: a.ts,
          severityType: a.severity_type,
          severityLabel: a.severity_label,
          source: a.source,
          scope: a.scope,
          subject: a.subject || '',
          service: a.service || '',
          riskLevel: a.risk_level || 'high',
          labels: a.labels || '',
          labelText: a.label_text || '',
          snippet: a.snippet || '',
          userId: u ? u.id : Number(a.user_id || 0),
          userName: u ? u.name : (a.user_name || ''),
          account: u ? (u.account || '') : info.attemptAccount,
          gid: u ? (u.gid || '') : '',
          role: u ? (u.role || 'user') : 'user',
          vstatus: u ? (u.vstatus || 'none') : 'none',
          banned: u ? !!u.banned : false,
          mutedUntil: u ? Number(u.muted_until || 0) : 0,
          isMuted: u ? (Number(u.muted_until || 0) > Date.now()) : false,
          userExists: Boolean(u),
          userAlertCount: Math.max(info.severeAlertCount, 1),
          totalViolationCount: info.totalViolationCount,
          idViolationCount: info.idViolationCount,
          severeAlertCount: info.severeAlertCount,
          isRepeatOffender: info.isRepeatOffender,
          isRepeatIdOffender: info.isRepeatIdOffender,
          historyPartial: info.historyPartial,
          violationHistory: info.violationHistory,
          attemptIp: info.attemptIp,
          attemptAccount: info.attemptAccount,
          attemptEmail: info.attemptEmail ? mailer.maskEmail(info.attemptEmail) : '',
          attemptName: info.attemptName,
          linkedUser: info.linkedUser,
          status: a.status || 'pending',
          handledBy: a.handled_by || '',
          handledAt: Number(a.handled_at || 0),
          note: a.note || '',
          requestId: a.request_id || '',
          contentHash: a.content_hash || '',
          mediaData: a.media_data || '',
          meta: info.meta,
        };
      });
      const rawAppeals = aliyunMod.listAppeals ? aliyunMod.listAppeals(120) : [];
      const modAppeals = rawAppeals.map((ap) => {
        const u = ap.user_id > 0 ? Q.userById.get(ap.user_id) : null;
        let items = [];
        let applyAction = null;
        try { items = JSON.parse(ap.items_json || '[]'); } catch {}
        try { applyAction = ap.apply_json ? JSON.parse(ap.apply_json) : null; } catch {}
        return {
          id: ap.id,
          ts: ap.ts,
          userId: u ? u.id : Number(ap.user_id || 0),
          userName: u ? u.name : (ap.user_name || ''),
          gid: u ? (u.gid || '') : '',
          category: ap.category || 'general',
          subject: ap.subject || '',
          riskSource: ap.risk_source || 'aliyun',
          riskLabel: ap.risk_label || '',
          errorMsg: ap.error_msg || '',
          userReason: ap.user_reason || '',
          items,
          applyAction,
          status: ap.status || 'pending',
          handledBy: ap.handled_by || '',
          handledAt: Number(ap.handled_at || 0),
          adminNote: ap.admin_note || '',
        };
      });
      const whitelist = aliyunMod.listWhitelist ? aliyunMod.listWhitelist(100) : [];
      return {
        ...contentFilter.getSummary(),
        aliyun: aliyunMod.getStatus(),
        severeAlerts,
        pendingSevereAlerts: aliyunMod.countPendingSevereAlerts(),
        modAppeals,
        pendingAppeals: aliyunMod.countPendingAppeals ? aliyunMod.countPendingAppeals() : 0,
        whitelist,
      };
    },
    setUserMuted: (userId, durationMinutes, reason = '') => {
      const id = Number(userId);
      if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
      const u = Q.userById.get(id);
      if (!u) return { ok: false, code: 404, error: '找不到该账号' };
      const mins = Number(durationMinutes);
      if (!Number.isFinite(mins) || mins < 0 || mins > 525600) {
        return { ok: false, code: 400, error: '禁言时长需在 1 分钟至 365 天（525600 分钟）之间，或填 0 解除禁言' };
      }
      if (mins > 0 && u.role === 'admin') return { ok: false, code: 400, error: '不能禁言管理员账号' };
      const now = Date.now();
      const until = mins > 0 ? Math.floor(now + mins * 60000) : 0;
      const cleanReason = mins > 0 ? cleanText(reason || '违反社区发言规范', 80) : '';
      db.prepare('UPDATE users SET muted_until = ?, mute_reason = ? WHERE id = ?').run(until, cleanReason, u.id);
      const durationLabel = mins > 0 ? formatMuteDurationLabel(mins * 60000) : '';
      if (hooks.notifyUser) {
        try {
          hooks.notifyUser(u.id, {
            t: 'e',
            m: mins > 0
              ? `你的账号已被管理员禁言 ${durationLabel}${cleanReason ? `（${cleanReason}）` : ''}`
              : '你的账号禁言已解除，现可正常发言',
          });
        } catch {}
      }
      const penaltyMailQueued = mins > 0 ? sendUserPenaltyEmail(u, {
        actionType: 'mute',
        actionLabel: '账号禁言',
        scene: '校园社区发言规范管理',
        reason: cleanReason || '违反社区发言规范',
        durationLabel,
        expiresAt: until,
        penaltyDetail: `账号已被禁言 ${durationLabel}，期间无法在全校聊天、私聊、举牌、论坛、社团频道、留言板、书架文档及 AI 对话中发言，到期后自动恢复。`,
      }) : false;
      return { ok: true, id: u.id, name: u.name, mutedUntil: until, isMuted: until > now, durationLabel, penaltyMailQueued };
    },
    handleSevereAlert: (alertId, decision, reviewer, note, muteMinutes = 0, opts = {}) => {
      const a = aliyunMod.getSevereAlertById(alertId);
      if (!a) return { ok: false, code: 404, error: '找不到该违规警报记录' };
      const rev = String(reviewer || '管理员').slice(0, 32);
      const cleanNote = cleanText(note || '', 120);
      if (decision === 'reset_name') {
        const u = resolveAlertTargetUser(a, opts?.targetUserId);
        if (!u) {
          return { ok: false, code: 404, error: '该条违禁 ID 在注册前已被实时拦截，名下暂无入库账号，无需重置（请点「忽略」结案）' };
        }
        if (u.role === 'admin') return { ok: false, code: 400, error: '不能重置管理员账号 ID' };
        const rr = adminResetUserName(u.id, opts?.newName || '', rev);
        if (!rr.ok) return rr;
        const auditNote = cleanNote || `已强制重置ID：${rr.oldName} → ${rr.name}`;
        aliyunMod.setSevereAlertStatus(a.id, 'reset', rev, auditNote);
        if (aliyunMod.markUserIdAlertsHandled) {
          aliyunMod.markUserIdAlertsHandled(u.id, 'reset', rev, auditNote);
        }
        recordAdminAudit({ action: 'mod_alert_reset_name', target: `alert#${a.id} uid:${u.id}`, ok: true, detail: `${rr.oldName} -> ${rr.name}` });
        return {
          ok: true,
          decision: 'reset_name',
          userId: u.id,
          oldName: rr.oldName,
          name: rr.name,
          userName: rr.name,
          gid: rr.gid || '',
          penaltyMailQueued: rr.penaltyMailQueued,
        };
      }
      if (decision === 'mute') {
        const u = resolveAlertTargetUser(a, opts?.targetUserId);
        if (!u) return { ok: false, code: 404, error: '该警报未关联到已注册账号，无法禁言，请点「忽略」结案' };
        if (u.role === 'admin') return { ok: false, code: 400, error: '不能禁言管理员账号' };
        const mins = Math.round(Number(muteMinutes) || 0);
        if (!Number.isFinite(mins) || mins < 1 || mins > 525600) {
          return { ok: false, code: 400, error: '请输入有效禁言时长（1 分钟 ～ 365 天）' };
        }
        const now = Date.now();
        const until = Math.floor(now + mins * 60000);
        const durLbl = formatMuteDurationLabel(mins * 60000);
        const mReason = cleanNote || `高危违规（${a.severity_label}）`;
        db.prepare('UPDATE users SET muted_until = ?, mute_reason = ? WHERE id = ?').run(until, mReason.slice(0, 80), u.id);
        if (hooks.notifyUser) {
          try {
            hooks.notifyUser(u.id, { t: 'e', m: `你的账号因「${mReason}」已被禁言 ${durLbl}` });
          } catch {}
        }
        const auditNote = cleanNote || `高危违规（${a.severity_label}）禁言 ${durLbl}`;
        aliyunMod.setSevereAlertStatus(a.id, 'muted', rev, auditNote);
        aliyunMod.markUserSevereAlertsHandled(u.id, 'muted', rev, auditNote);
        const penaltyMailQueued = sendUserPenaltyEmail(u, {
          actionType: 'mute',
          actionLabel: '高危违规禁言',
          scene: a.subject || a.scope || '校园内容安全审核',
          reason: `触发高危内容安全红线（类型：${a.severity_label || '高危违规'}）${cleanNote ? `；处理说明：${cleanNote}` : ''}。`,
          durationLabel: durLbl,
          expiresAt: until,
          penaltyDetail: `账号已被禁言 ${durLbl}，期间禁止全站与虚拟社区一切发言及编辑操作，到期后自动恢复。`,
          reviewer: rev,
        });
        return { ok: true, decision: 'mute', userId: u.id, userName: u.name, mutedUntil: until, durationLabel: durLbl, penaltyMailQueued };
      }
      if (decision === 'ban') {
        const u = resolveAlertTargetUser(a, opts?.targetUserId);
        if (!u) return { ok: false, code: 404, error: '该警报未关联到已注册账号（可能是未完成的注册拦截），请改点「忽略」结案' };
        if (u.role === 'admin') return { ok: false, code: 400, error: '不能封禁管理员账号' };
        db.prepare('UPDATE users SET banned = 1 WHERE id = ?').run(u.id);
        Q.delUserSessions.run(u.id);
        if (hooks.kickUser) {
          try { hooks.kickUser(u.id, '账号因高危违规已被封禁，连接已断开'); } catch {}
        }
        aliyunMod.setSevereAlertStatus(a.id, 'banned', rev, cleanNote || `高危违规（${a.severity_label}）封号`);
        aliyunMod.markUserSevereAlertsHandled(u.id, 'banned', rev, cleanNote || `高危违规（${a.severity_label}）封号`);
        const penaltyMailQueued = sendUserPenaltyEmail(u, {
          actionType: 'ban',
          actionLabel: '高危违规永久封禁',
          scene: a.subject || a.scope || '校园内容安全审核',
          reason: `触发高危内容安全红线（类型：${a.severity_label || '高危违规'}）${cleanNote ? `；处理说明：${cleanNote}` : ''}。`,
          penaltyDetail: '账号已被永久封禁并立即断开在线会话，封禁期间无法登录、发言或访问社区。',
          reviewer: rev,
        });
        return { ok: true, decision: 'ban', userId: u.id, userName: u.name, banned: true, penaltyMailQueued };
      }
      if (decision === 'approve') {
        const cHash = String(a.content_hash || '').trim();
        if (!cHash) {
          return { ok: false, code: 400, error: '该历史警报未留存内容指纹，请让用户重新提交一次，或在下方「人工放行白名单」直接选图放行' };
        }
        const kind = a.scope === 'image' ? 'image' : 'text';
        const wlRes = aliyunMod.addWhitelistEntry({
          kind,
          hash: cHash,
          scope: a.scope || '',
          subject: a.subject || '',
          preview: kind === 'image' ? (a.media_data || '') : (a.snippet || ''),
          approvedBy: rev,
          note: cleanNote || `高危警报 #${a.id} 人工通过`,
        });
        if (!wlRes.ok) return { ok: false, code: 400, error: wlRes.error || '加入白名单失败' };
        aliyunMod.setSevereAlertStatus(a.id, 'approved', rev, cleanNote || '已人工通过并加入白名单');
        aliyunMod.approveAlertsByHash(cHash, rev, cleanNote || '已人工通过并加入白名单');
        let autoApplied = '';
        let meta = null;
        try { meta = a.meta_json ? JSON.parse(a.meta_json) : null; } catch {}
        if (kind === 'image' && meta && meta.clubId && a.media_data) {
          const ap = applyApprovedClubBadge(meta.clubId, a.media_data);
          if (ap.applied) autoApplied = `社团「${ap.clubName || ('#' + ap.clubId)}」徽章已自动生效`;
        }
        if (a.user_id > 0 && hooks.notifyUser) {
          try {
            hooks.notifyUser(a.user_id, {
              t: 's',
              m: autoApplied
                ? `你的${a.subject || '内容'}已通过管理员人工审核，${autoApplied}`
                : `你的${a.subject || '内容'}已通过管理员人工审核放行，重新提交即可直接通过`,
            });
          } catch {}
        }
        recordAdminAudit({ action: 'mod_alert_approve', target: `alert#${a.id}`, ok: true, detail: `${kind} ${a.subject} ${autoApplied}`.trim() });
        return { ok: true, decision: 'approve', kind, hash: cHash, autoApplied };
      }
      aliyunMod.setSevereAlertStatus(a.id, 'dismissed', rev, cleanNote || '已核查忽略');
      return { ok: true, decision: 'dismiss' };
    },
    handleModAppeal: (appealId, decision, reviewer, note = '') => {
      const ap = aliyunMod.getAppealById ? aliyunMod.getAppealById(appealId) : null;
      if (!ap) return { ok: false, code: 404, error: '找不到该人工审核申请' };
      const rev = String(reviewer || '管理员').slice(0, 32);
      const cleanNote = cleanText(note || '', 140);
      if (decision === 'approve') {
        let items = [];
        let applyAction = null;
        try { items = JSON.parse(ap.items_json || '[]'); } catch {}
        try { applyAction = ap.apply_json ? JSON.parse(ap.apply_json) : null; } catch {}
        let whitelisted = 0;
        for (const it of items) {
          if (!it || !it.hash) continue;
          const wr = aliyunMod.addWhitelistEntry({
            kind: it.kind === 'image' ? 'image' : 'text',
            hash: it.hash,
            scope: ap.category || '',
            subject: it.label || ap.subject || '',
            preview: it.kind === 'image' ? (it.mediaData || '') : (it.text || ''),
            approvedBy: rev,
            note: cleanNote || `申诉 #${ap.id} 人工通过`,
          });
          if (wr.ok) {
            whitelisted++;
            aliyunMod.approveAlertsByHash(it.hash, rev, cleanNote || `申诉 #${ap.id} 人工通过`);
          }
        }
        let autoApplied = '';
        if (applyAction && applyAction.type === 'club_badge' && applyAction.clubId) {
          const imgIt = items.find((x) => x.kind === 'image' && x.mediaData);
          if (imgIt) {
            const resBadge = applyApprovedClubBadge(applyAction.clubId, imgIt.mediaData);
            if (resBadge.applied) autoApplied = `社团「${resBadge.clubName || ('#' + resBadge.clubId)}」徽章已自动生效`;
          }
        } else if (applyAction && applyAction.type === 'profile_name' && applyAction.newName && ap.user_id > 0) {
          const nextName = String(applyAction.newName || '').trim();
          const curU = Q.userById.get(ap.user_id);
          const dupU = nextName ? Q.userByName.get(nextName) : null;
          if (curU && nextName && NAME_RE.test(nextName) && !RESERVED.test(nextName) && (!dupU || dupU.id === curU.id)) {
            const now = Date.now();
            try {
              const oldName = curU.name || '';
              Q.setUserNameVerified.run(nextName, now, `人工复核:${rev}`, curU.id);
              Q.cancelPendingNameReqsByUser.run(now, curU.id);
              if (hooks.updateUserName) hooks.updateUserName(curU.id, nextName, { forced: false, oldName });
              autoApplied = `新 ID「${nextName}」已自动生效`;
            } catch {}
          }
        }
        aliyunMod.setAppealStatus(ap.id, 'approved', rev, cleanNote || (autoApplied || '已人工审核通过并放行'));
        if (ap.user_id > 0 && hooks.notifyUser) {
          try {
            hooks.notifyUser(ap.user_id, {
              t: 's',
              m: autoApplied
                ? `你的「${ap.subject || '内容'}」人工审核已通过：${autoApplied}`
                : `你的「${ap.subject || '内容'}」人工审核已通过，重新点击保存/提交即可直接生效`,
            });
          } catch {}
        }
        recordAdminAudit({ action: 'mod_appeal_approve', target: `appeal#${ap.id}`, ok: true, detail: `user=${ap.user_id} wl=${whitelisted} ${autoApplied}`.trim() });
        return { ok: true, decision: 'approve', id: ap.id, whitelisted, autoApplied };
      }
      aliyunMod.setAppealStatus(ap.id, 'rejected', rev, cleanNote || '人工复核维持拦截');
      if (ap.user_id > 0 && hooks.notifyUser) {
        try {
          hooks.notifyUser(ap.user_id, {
            t: 'e',
            m: `你的「${ap.subject || '内容'}」人工审核未通过${cleanNote ? `（${cleanNote}）` : ''}，请修改后再试`,
          });
        } catch {}
      }
      recordAdminAudit({ action: 'mod_appeal_reject', target: `appeal#${ap.id}`, ok: true, detail: cleanNote });
      return { ok: true, decision: 'reject', id: ap.id };
    },
    addModWhitelist: ({ kind = 'text', text = '', imageDataUrl = '', clubId = 0, subject = '', note = '', reviewer = '管理员' } = {}) => {
      const rev = String(reviewer || '管理员').slice(0, 32);
      const cleanNote = cleanText(note || '', 120);
      if (kind === 'image') {
        const info = aliyunMod.hashImageDataUrl(imageDataUrl);
        if (!info.ok) return { ok: false, code: 400, error: '请选择有效的 PNG / JPG / WebP 图片' };
        const wr = aliyunMod.addWhitelistEntry({
          kind: 'image',
          hash: info.hash,
          scope: 'image',
          subject: cleanText(subject || '社团徽章/人工放行图片', 40),
          preview: info.raw,
          approvedBy: rev,
          note: cleanNote || '后台手动加白放行',
        });
        if (!wr.ok) return { ok: false, code: 400, error: wr.error };
        aliyunMod.approveAlertsByHash(info.hash, rev, cleanNote || '后台手动加白放行');
        let autoApplied = '';
        if (Number(clubId) > 0) {
          const ap = applyApprovedClubBadge(Number(clubId), info.raw);
          if (!ap.applied) {
            return { ok: true, kind: 'image', hash: info.hash, autoApplied: '', warn: ap.reason === 'invalid_badge' ? '图片已加入白名单（超过 96KB 未自动写入社团徽章）' : '图片已加入白名单（未找到对应社团 ID）' };
          }
          autoApplied = `社团「${ap.clubName || ('#' + ap.clubId)}」徽章已同步替换生效`;
          if (ap.ownerId > 0 && hooks.notifyUser) {
            try { hooks.notifyUser(ap.ownerId, { t: 's', m: `管理员已人工通过并为你更新了社团「${ap.clubName}」徽章` }); } catch {}
          }
        }
        recordAdminAudit({ action: 'mod_whitelist_add', target: `img:${info.hash.slice(0, 12)}`, ok: true, detail: autoApplied || cleanNote });
        return { ok: true, kind: 'image', hash: info.hash, autoApplied };
      }
      const txt = String(text || '').trim();
      if (!txt) return { ok: false, code: 400, error: '请输入需要放行的文本内容' };
      const th = aliyunMod.hashTextContent(txt);
      const wr = aliyunMod.addWhitelistEntry({
        kind: 'text',
        hash: th,
        scope: 'text',
        subject: cleanText(subject || '人工放行文本', 40),
        preview: txt.slice(0, 160),
        approvedBy: rev,
        note: cleanNote || '后台手动加白放行',
      });
      if (!wr.ok) return { ok: false, code: 400, error: wr.error };
      aliyunMod.approveAlertsByHash(th, rev, cleanNote || '后台手动加白放行');
      recordAdminAudit({ action: 'mod_whitelist_add', target: `txt:${th.slice(0, 12)}`, ok: true, detail: txt.slice(0, 40) });
      return { ok: true, kind: 'text', hash: th };
    },
    deleteModWhitelist: (id) => {
      const r = aliyunMod.deleteWhitelistEntry ? aliyunMod.deleteWhitelistEntry(id) : { ok: false, error: '未启用' };
      if (r.ok) recordAdminAudit({ action: 'mod_whitelist_delete', target: `wl#${id}`, ok: true });
      return r;
    },
    addModerationWords: (words, category, scope) => contentFilter.addCustomWords(words, category, scope),
    deleteModerationWord: (id) => contentFilter.deleteCustomWord(id),
    testModerationText: async (text, scope) => {
      const validScopes = new Set(['chat', 'id', 'room', 'comment', 'llm_query', 'llm_response']);
      const sc = validScopes.has(scope) ? scope : 'chat';
      const localScope = sc === 'id' || sc === 'room' ? sc : 'chat';
      const localHit = contentFilter.check(text, localScope);
      const cloudRes = aliyunMod.isEnabled()
        ? await aliyunMod.moderate(text, sc, { skipLocal: true, bypassCache: true, bypassCircuit: true, isAdminTest: true })
        : null;
      const blocked = Boolean(localHit || (cloudRes && cloudRes.blocked));
      return {
        blocked,
        scope: sc,
        hit: localHit ? { category: localHit.category, label: localHit.label, word: localHit.word, via: localHit.via || 'literal' } : null,
        aliyun: cloudRes ? {
          enabled: true,
          service: cloudRes.service,
          riskLevel: cloudRes.riskLevel,
          blocked: cloudRes.blocked,
          labels: cloudRes.labels,
          labelText: cloudRes.labelText,
          confidence: cloudRes.confidence,
          advice: cloudRes.advice,
          latencyMs: cloudRes.latencyMs,
          requestId: cloudRes.requestId,
          degraded: cloudRes.degraded,
          cloudError: cloudRes.cloudError || '',
        } : { enabled: false },
      };
    },
    resetUserPassword: async (userId, newPw) => {
      const id = Number(userId);
      const pw = typeof newPw === 'string' ? newPw : String(newPw ?? '');
      if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
      if (pw.length < 6 || pw.length > 32) return { ok: false, code: 400, error: '新密码需为 6～32 位' };
      const u = Q.userById.get(id);
      if (!u) return { ok: false, code: 404, error: '找不到该账号' };
      if (u.role === 'admin') {
        return { ok: false, code: 403, error: '安全策略：管理员密码禁止通过网页后台重置，请仅在服务器终端使用 CLI 修改' };
      }
      Q.setPass.run(await hashPw(pw), u.id);
      Q.delUserSessions.run(u.id);
      return { ok: true, id: u.id, name: u.name, gid: u.gid };
    },
    setUserBanned: (userId, banned, reason = '') => {
      const id = Number(userId);
      if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
      const u = Q.userById.get(id);
      if (!u) return { ok: false, code: 404, error: '找不到该账号' };
      if (banned && u.role === 'admin') return { ok: false, code: 400, error: '不能封禁管理员账号' };
      db.prepare('UPDATE users SET banned = ? WHERE id = ?').run(banned ? 1 : 0, u.id);
      let penaltyMailQueued = false;
      if (banned) {
        Q.delUserSessions.run(u.id);
        if (hooks.kickUser) {
          try { hooks.kickUser(u.id, '账号已被封禁，连接已断开'); } catch {}
        }
        const cleanReason = cleanText(reason || '', 120) || '违反 CampusSuite 校园社区安全与文明管理规定，经管理员核查执行封禁。';
        aliyunMod.markUserSevereAlertsHandled(u.id, 'banned', '管理员', cleanReason);
        penaltyMailQueued = sendUserPenaltyEmail(u, {
          actionType: 'ban',
          actionLabel: '永久封禁账号',
          scene: '账号违规管理处罚',
          reason: cleanReason,
          penaltyDetail: '账号已被永久封禁并立即踢出在线连接，封禁期间无法登录、发言或使用社区功能。',
        });
      }
      return { ok: true, name: u.name, banned: !!banned, penaltyMailQueued };
    },
    setUserCoCreator: (userId, enabled, studioReviewer) => {
      const id = Number(userId);
      if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
      const u = Q.userById.get(id);
      if (!u) return { ok: false, code: 404, error: '找不到该账号' };
      if (u.role === 'admin') return { ok: true, id: u.id, name: u.name, cocreator: true, studioReviewer: true };
      const curCo = u.cocreator ? 1 : 0;
      const curRev = u.studio_reviewer ? 1 : 0;
      let nextRev = studioReviewer !== undefined ? (studioReviewer ? 1 : 0) : curRev;
      let nextCo = enabled !== undefined ? (enabled ? 1 : 0) : curCo;
      if (nextRev === 1) nextCo = 1;
      if (enabled === false && studioReviewer === undefined) nextRev = 0;
      db.prepare('UPDATE users SET cocreator = ?, studio_reviewer = ? WHERE id = ?').run(nextCo, nextRev, u.id);
      return { ok: true, id: u.id, name: u.name, cocreator: Boolean(nextCo), studioReviewer: Boolean(nextRev) };
    },
    listCoCreators: () => db.prepare("SELECT id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, created FROM users WHERE banned = 0 AND (role = 'admin' OR cocreator = 1 OR studio_reviewer = 1) ORDER BY (role = 'admin') DESC, studio_reviewer DESC, id ASC LIMIT 200")
      .all()
      .map((u) => ({
        id: u.id,
        account: u.account || '',
        name: u.name,
        gid: u.gid || '',
        role: u.role,
        cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'),
        studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'),
        vstatus: u.vstatus || 'none',
      })),
    getUserVStatus: (id) => Q.userById.get(id)?.vstatus || 'none',
    getLiveOnlineCount: () => {
      const c = hooks.getOnlineBreakdown ? hooks.getOnlineBreakdown(0).total : 0;
      const s = hooks.getShooterStats ? hooks.getShooterStats().clients : 0;
      return Math.max(Number(c || 0), Number(s || 0));
    },
    getAnalyticsDashboard: (days) => analytics.getDashboard({ days }),
    buildAnalyticsCsv: (days) => analytics.buildCsvReport(days),
    buildAnalyticsFeishuCard: (days) => analytics.buildFeishuSummaryFields(days),
    recordAnalyticsFeature: (key, opts) => analytics.recordFeature(key, opts),
    notifyUser: (userId, pkt) => { if (hooks.notifyUser) hooks.notifyUser(userId, pkt); },
    grantBounceReward: (userId, sourceKey, reasonLabel) => grantBounceReward(db, userId, sourceKey, reasonLabel, hooks.syncBounceReward),
    grantPoundReward: (userId, sourceKey, reasonLabel) => grantPoundReward(db, userId, sourceKey, reasonLabel, hooks.syncPoundReward),
    grantPatrolPointReward: (userId, incidentKey, reasonLabel) => grantPatrolPointReward(db, userId, incidentKey, reasonLabel, hooks.syncPointReward),
    findUserByTarget: (raw) => findUserByTarget(raw),
    recordAdminAudit: (info) => recordAdminAudit(info),
    listAdminAuditLogs: (limit) => listAdminAuditLogs(limit),
    checkAdminRateLimit: (req, opts) => checkAdminRateLimit(req, opts),
    getCorridorAdminData: () => getCorridorAdminData(),
    deleteCorridorScore: (userId, diff) => adminDeleteCorridorScore(userId, diff),
    moveCorridorScore: (userId, diff, toDiv) => adminMoveCorridorScore(userId, diff, toDiv),
    getSecurityAdminData: (limit) => getSecurityAdminData(limit),
    recordSecurityEvent: (ev) => recordSecurityEvent(ev),
    getCommunityAdminSnapshot: (q) => communityApi.getAdminCommunitySnapshot(q),
    adminDeleteCommunityMessage: (msgId, reason) => {
      const r = communityApi.adminDeleteMessage(msgId);
      if (r.ok && r.userId) {
        r.penaltyMailQueued = sendUserPenaltyEmail(r.userId, {
          actionType: 'community_remove',
          actionLabel: '删除社区违规消息',
          scene: `虚拟社区频道（${r.clubName || '社区'}）`,
          reason: cleanText(reason || '', 120) || '在虚拟社区频道内发布违反社区规范的消息内容。',
          penaltyDetail: '相关违规消息已被管理员彻底删除；请自觉遵守校园社区规范，再次违规将面临禁言或封号处罚。',
        });
      }
      return r;
    },
    adminDeleteCommunityGuestbook: (entryId, reason) => {
      const r = communityApi.adminDeleteGuestbook(entryId);
      if (r.ok && r.userId) {
        r.penaltyMailQueued = sendUserPenaltyEmail(r.userId, {
          actionType: 'community_remove',
          actionLabel: '删除社团违规留言',
          scene: `社团留言簿（${r.clubName || '社团'}）`,
          reason: cleanText(reason || '', 120) || '在社团留言簿发布违反社区规范的内容。',
          penaltyDetail: '相关违规留言已被管理员删除；请遵守校园社区公约，再次违规将升级禁言或封号处罚。',
        });
      }
      return r;
    },
    adminDeleteCommunityDoc: (docId, reason) => {
      const r = communityApi.adminDeleteDoc(docId);
      if (r.ok && r.userId) {
        r.penaltyMailQueued = sendUserPenaltyEmail(r.userId, {
          actionType: 'community_remove',
          actionLabel: '删除违规社团书架文档',
          scene: `社团书架知识库（${r.clubName || '社团'}）`,
          reason: cleanText(reason || '', 120) || `发布的社团文档不符合校园社区内容安全规范。`,
          penaltyDetail: '相关文档已被管理员强制下架删除；请确保社团资料合法合规，再次违规将面临禁言或封号处罚。',
        });
      }
      return r;
    },
    adminResetCommunityVh: (ownerUserId, reason) => {
      const r = communityApi.adminResetVirtualHuman(ownerUserId);
      if (r.ok && r.userId) {
        r.penaltyMailQueued = sendUserPenaltyEmail(r.userId, {
          actionType: 'community_remove',
          actionLabel: '下架并重置违规虚拟人',
          scene: '虚拟社区 · 个人虚拟人分身',
          reason: cleanText(reason || '', 120) || '虚拟人分身设定、宣言或简介违反校园社区规范。',
          penaltyDetail: '你的虚拟人分身已被管理员强制下架并清空违规设定；请重新设置合规内容后再启用。',
        });
      }
      return r;
    },
    adminDissolveCommunityClub: (clubId, reason) => {
      const r = communityApi.adminDissolveClub(clubId);
      if (r.ok && r.ownerId) {
        r.penaltyMailQueued = sendUserPenaltyEmail(r.ownerId, {
          actionType: 'community_remove',
          actionLabel: '强制解散违规社团',
          scene: `虚拟社区 · 社团空间（${r.clubName || ''}）`,
          reason: cleanText(reason || '', 120) || '社团名称、空间展示内容或内部信息严重违反校园社区规范。',
          penaltyDetail: `社团「${r.clubName || '#' + r.id}」已被管理员强制解散并下架；请严格遵守社区规定，屡犯将永久封禁账号。`,
        });
      }
      return r;
    },
  }),
});
aliyunMod.setAlertListener((alert) => {
  try {
    const bundle = buildOffenderHistoryBundle();
    const info = resolveAlertOffenderInfo(alert, bundle);
    const u = info.u;
    if (feishu && feishu.notifySevereModerationAlert) {
      feishu.notifySevereModerationAlert({
        ...alert,
        userId: u ? u.id : alert.userId,
        userName: u ? u.name : alert.userName,
        account: u ? (u.account || '') : info.attemptAccount,
        gid: u ? (u.gid || '') : '',
        banned: u ? !!u.banned : false,
        attemptIp: info.attemptIp,
        attemptAccount: info.attemptAccount,
        linkedUser: info.linkedUser,
        totalViolationCount: info.totalViolationCount,
        idViolationCount: info.idViolationCount,
        isRepeatOffender: info.isRepeatOffender,
        recentIdSnippets: info.violationHistory.filter((h) => h.isId).slice(0, 5).map((h) => h.snippet),
      });
    }
    // 已注册并绑定邮箱的用户触发高危红线拦截时，发送 24h 去重警示说明书（绝不回传敏感原文）
    if (u && u.email && !u.banned && u.role !== 'admin') {
      sendUserPenaltyEmail(u, {
        actionType: 'warning',
        actionLabel: '高危违规内容拦截警示',
        scene: alert.subject || alert.scope || '校园社区内容安全审核',
        reason: `你提交的内容触发平台高危内容安全红线（分类：${alert.severityLabel || '高危违规'}），已被系统自动拦截并上报安全审计。`,
        penaltyDetail: '本次违规内容未对外展示但已记入账号安全档案；若继续发送违规内容，管理员将直接执行禁言或永久封号处罚。',
      });
    }
  } catch {}
});
aliyunMod.setCircuitListener((info) => {
  try {
    if (feishu && feishu.notifySecurityAlert) {
      feishu.notifySecurityAlert({
        kind: 'moderation_circuit_open',
        title: '⚠️ 阿里云内容安全 2.0 审核服务触发熔断',
        severity: 'orange',
        target: info?.service || 'aliyun_green',
        detail: `连续失败 ${info?.consecutiveErrors || 5} 次（${info?.errorMsg || '上游异常'}），已进入 ${info?.cooldownSec || 30}s 熔断冷却，期间由本地敏感词库兜底`,
      });
    }
  } catch {}
});
nameAiAuditor = createNameAiAuditor({
  db,
  getAiCfg: () => feishu.getPublicAiCfg(),
  resolveCompletionsEndpoint: (b) => feishu.resolveCompletionsEndpoint(b),
  detectLocalRisk: (nm) => detectNameRisk(nm),
});
const studioCloud = createStudioCloud({
  db,
  dbPath: CFG.dbPath,
  json,
  fail,
  readBody,
  cleanText,
  ipOf,
  moderateText,
  moderateImage,
  onSecurityAlert: (ev) => feishu.notifySecurityAlert(ev),
  getDeps: () => ({
    listUsers: (kw = '') => {
      const q = String(kw || '').trim();
      const cols = 'id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, created';
      if (!q) return db.prepare(`SELECT ${cols} FROM users WHERE banned = 0 ORDER BY created DESC LIMIT 30`).all().map((u) => ({
        id: u.id, account: u.account || '', name: u.name, gid: u.gid || '', role: u.role, cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'), studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'), vstatus: u.vstatus || 'none',
      }));
      const like = `%${q}%`;
      const prefix = `${q}%`;
      return db.prepare(`SELECT ${cols} FROM users WHERE banned = 0 AND (name LIKE ? OR COALESCE(account,'') LIKE ? OR gid LIKE ?) ORDER BY (name LIKE ?) DESC, created DESC LIMIT 30`)
        .all(like, like, like, prefix)
        .map((u) => ({
          id: u.id, account: u.account || '', name: u.name, gid: u.gid || '', role: u.role, cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'), studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'), vstatus: u.vstatus || 'none',
        }));
    },
    listCoCreators: () => db.prepare("SELECT id, account, name, gid, role, cocreator, studio_reviewer, vstatus, banned, created FROM users WHERE banned = 0 AND (role = 'admin' OR cocreator = 1 OR studio_reviewer = 1) ORDER BY (role = 'admin') DESC, studio_reviewer DESC, id ASC LIMIT 200")
      .all()
      .map((u) => ({
        id: u.id, account: u.account || '', name: u.name, gid: u.gid || '', role: u.role, cocreator: Boolean(u.cocreator || u.studio_reviewer || u.role === 'admin'), studioReviewer: Boolean(u.studio_reviewer || u.role === 'admin'), vstatus: u.vstatus || 'none',
      })),
    setUserCoCreator: (userId, enabled, studioReviewer) => {
      const id = Number(userId);
      if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '账号参数不对' };
      const u = Q.userById.get(id);
      if (!u) return { ok: false, code: 404, error: '找不到该账号' };
      if (u.role === 'admin') return { ok: true, id: u.id, name: u.name, cocreator: true, studioReviewer: true };
      const curCo = u.cocreator ? 1 : 0;
      const curRev = u.studio_reviewer ? 1 : 0;
      let nextRev = studioReviewer !== undefined ? (studioReviewer ? 1 : 0) : curRev;
      let nextCo = enabled !== undefined ? (enabled ? 1 : 0) : curCo;
      if (nextRev === 1) nextCo = 1;
      if (enabled === false && studioReviewer === undefined) nextRev = 0;
      db.prepare('UPDATE users SET cocreator = ?, studio_reviewer = ? WHERE id = ?').run(nextCo, nextRev, u.id);
      return { ok: true, id: u.id, name: u.name, cocreator: Boolean(nextCo), studioReviewer: Boolean(nextRev) };
    },
    grantBounceReward: (userId, sourceKey, reasonLabel) => grantBounceReward(db, userId, sourceKey, reasonLabel, hooks.syncBounceReward),
    grantPoundReward: (userId, sourceKey, reasonLabel) => grantPoundReward(db, userId, sourceKey, reasonLabel, hooks.syncPoundReward),
    recordAdminAudit: (info) => recordAdminAudit(info),
    checkAdminRateLimit: (req, opts) => checkAdminRateLimit(req, opts),
    getContentSnapshot: () => {
      const fSnap = (feishu && feishu.getContentSnapshot) ? feishu.getContentSnapshot() : { npcs: [], kb: [], npcZones: [] };
      let events = [];
      try {
        events = db.prepare('SELECT id, campus, venue, title, event_date, time_range, description, source, created FROM campus_events ORDER BY id DESC LIMIT 60').all().map((e) => ({
          id: e.id,
          campus: e.campus || 'xueyuanlu',
          zone: e.venue || '',
          title: e.title || '',
          timeText: [e.event_date, e.time_range].filter(Boolean).join(' '),
          desc: e.description || '',
          createdAt: e.created || 0,
        }));
      } catch {}
      return { ...fSnap, events };
    },
    publishContentProposal: (kind, payload, reviewerName) => {
      if (kind === 'event') {
        if (!eventsApi || !eventsApi.createEvent) return { ok: false, error: '活动模块未就绪' };
        const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
        const dateM = /(\d{4}-\d{2}-\d{2})/.exec(String(payload.timeText || ''));
        const evDate = dateM ? dateM[1] : today;
        const timeRange = String(payload.timeText || '').replace(evDate, '').trim().slice(0, 40);
        const descFull = [payload.organizer ? `主办：${payload.organizer}` : '', payload.desc || ''].filter(Boolean).join('\n');
        return eventsApi.createEvent({
          campus: /沙河/.test(String(payload.zone || '')) ? 'shahe' : 'xueyuanlu',
          venue: payload.zone || '学院路校园',
          title: payload.title || '',
          eventDate: evDate,
          timeRange,
          description: descFull,
          source: `studio:${reviewerName || 'admin'}`,
        });
      }
      if (feishu && feishu.publishContentProposal) return feishu.publishContentProposal(kind, payload, reviewerName);
      return { ok: false, error: '内容发布通道未就绪' };
    },
    enqueueReleaseFromProposal: (proposal, modInfo) => (
      feishu && feishu.enqueueStudioProposalToReleaseQueue
        ? feishu.enqueueStudioProposalToReleaseQueue(proposal, modInfo)
        : null
    ),
    isBugAgentAuthorized: (req) => (
      feishu && feishu.isBugAgentAuthorized
        ? feishu.isBugAgentAuthorized(req)
        : { ok: false, code: 503, error: 'AI 守卫认证未就绪' }
    ),
    touchBugAgentHeartbeat: (workerId) => {
      if (feishu && feishu.touchBugAgentHeartbeat) feishu.touchBugAgentHeartbeat(workerId);
    },
    getBugAgentWorkerStatus: () => (
      feishu && feishu.getBugAgentWorkerStatus
        ? feishu.getBugAgentWorkerStatus()
        : { workerOnline: false, lastSeen: 0, workerId: '' }
    ),
  }),
});
eventsApi = createEventsApi({
  db,
  dbPath: CFG.dbPath,
  cleanText,
  badWord,
  moderateText,
  moderateFields,
  moderateImage,
  ipOf,
  json,
  fail,
  readBody,
  verifyMediaToken: (t) => feishu.verifyToken(t),
  recordAdminAudit: (info) => recordAdminAudit(info),
  checkAdminRateLimit: (req, opts) => checkAdminRateLimit(req, opts),
  onSubmitted: (info) => feishu.notifyEventSubmission(info),
  onSecurityAlert: (ev) => feishu.notifySecurityAlert(ev),
});
const decoApi = createDecoApi({
  db,
  json,
  fail,
  readBody,
});
const communityApi = createCommunityApi({
  db,
  cleanText,
  badWord,
  moderateText,
  moderateFields,
  moderateImage,
  moderateLlmQuery,
  moderateLlmResponse,
  failModeration,
  json,
  fail,
  readBody,
  feishu,
  getUserMuteInfo,
  isUserOnline: (uid) => Boolean(hooks.getUserPresence && hooks.getUserPresence(uid)?.online),
  resolveUserPresence: (uid) => resolveUserPresence(uid),
  getFriendRemark: (ownerId, targetId) => getPrivateFriendRemark(ownerId, targetId),
  checkDecoOwnership: (uid, layout) => decoApi.checkLayoutOwnership(uid, layout),
  onBroadcastChannel: (channelId, clubId, msg) => {
    if (hooks.broadcastVcChannel) hooks.broadcastVcChannel(channelId, clubId, msg);
  },
});
const studyApi = createStudyApi({
  db,
  json,
  fail,
  readBody,
  feishu,
  checkContent,
  moderateLlmQuery,
  moderateLlmResponse,
  getStudyLiveSnapshot: () => (hooks.getStudyLiveSnapshot ? hooks.getStudyLiveSnapshot() : { members: [] }),
  getFriendRemark: (ownerId, targetId) => getPrivateFriendRemark(ownerId, targetId),
  isFriendPair: (uidA, uidB) => {
    try {
      const pair = Q.friendPair.get(uidA, uidB, uidB, uidA);
      return Boolean(pair && pair.status === 'accepted');
    } catch { return false; }
  },
  getFriendRelation: (uidA, uidB) => {
    try {
      const pair = Q.friendPair.get(uidA, uidB, uidB, uidA);
      if (!pair) return 'none';
      if (pair.status === 'accepted') return 'friend';
      if (pair.status === 'pending') {
        return Number(pair.requester_id) === Number(uidA) ? 'pending_out' : 'pending_in';
      }
      return 'none';
    } catch { return 'none'; }
  },
  onStudyTagsUpdated: (uid, tags) => {
    if (hooks.syncUserStudyTags) hooks.syncUserStudyTags(uid, tags);
  },
  onSendStudyCheer: (payload) => {
    if (hooks.broadcastStudyCheer) hooks.broadcastStudyCheer(payload);
  },
});
const wardrobeApi = createWardrobeApi({
  db,
  json,
  fail,
  readBody,
});

// ---------- 体能走廊防作弊服务端权威会话（核心校验引擎位于 corridor-anticheat.js） ----------
const CORRIDOR_STAGE_COUNT = corridorAC.CORRIDOR_STAGE_COUNT;
const CORRIDOR_MAX_TOTAL_MS = 600000;
const CORRIDOR_MIN_STAGE_SPAN_MS = 13500;
const CORRIDOR_MIN_STEP_GAP_MS = 1200;
const CORRIDOR_MIN_VALID_STEPS = 5;
const CORRIDOR_RUN_TTL_MS = CORRIDOR_MAX_TOTAL_MS + 30000;
const CORRIDOR_OPAQUE_REJECT_MSG = '本次挑战校验未通过，成绩未计入排行';

const corridorRuns = new Map();            // runToken -> { userId, difficulty, startedAt, lastStageIdx, lastStageAt, nonce, stages, stageTimes, totalQteMs, qteStageSamples, bioSamples, retryCount }
const corridorUserActiveToken = new Map(); // userId -> runToken
const corridorStartWindow = new Map();     // userId -> number[] (最近 10s 开局时间戳)
const corridorPostLastAt = new Map();

function logCorridorCheat(me, diff, reason, cumMs, detail = '', req = null, opts = {}) {
  const uid = me && Number.isInteger(me.id) ? me.id : 0;
  const uname = me && me.name ? String(me.name) : 'guest';
  const ip = req ? ipOf(req) : '';
  const msInt = Number.isFinite(Number(cumMs)) ? Math.max(0, Math.round(Number(cumMs))) : 0;
  const dStr = String(diff || 'easy').slice(0, 16);
  const rStr = String(reason || 'unknown').slice(0, 40);
  const det = String(detail || '').slice(0, 200);
  const action = opts && opts.action ? String(opts.action) : 'hard_reject';
  console.warn(`[AntiCheat] corridor ${action} ${rStr} user=${uid}(${uname}) diff=${dStr} cum=${msInt}ms ${det}`);
  try {
    Q.insertCorridorCheatLog.run(uid, uname, dStr, rStr, msInt, det, ip, Date.now());
  } catch {}
  try {
    if (feishu && feishu.notifySecurityAlert) {
      let title = '🚨 体能锻炼走廊协议异常拦截';
      let severity = 'red';
      let actionDesc = '协议异常已拦截（本局未入榜）';
      if (action === 'silent_escalate') {
        title = '⚠️ 体能锻炼走廊识别异常（已静默加难）';
        severity = 'orange';
        actionDesc = '已静默升级高难位图并追踪（完赛将自动归入科技组）';
      } else if (action === 'auto_tech') {
        title = '🤖 体能锻炼走廊成绩已自动分入科技组';
        severity = 'orange';
        actionDesc = '已自动分入科技组（并下发终点编程挑战）';
      }
      feishu.notifySecurityAlert({
        kind: 'corridor_cheat',
        title,
        severity,
        ip,
        userId: uid,
        userName: uname,
        target: `TD-${dStr} (${rStr})`,
        detail: `${actionDesc}：耗时 ${msInt}ms，原因 ${rStr}${det ? `（${det.slice(0, 90)}）` : ''}`,
      });
    }
  } catch {}
}

const securityEventThrottle = new Map();
function classifySecurityCategory(kind) {
  const k = String(kind || '').toLowerCase();
  if (k.includes('cheat') || k.includes('corridor') || k.includes('shooter') || k.includes('patrol')) return 'cheat';
  if (k.includes('attack_payload') || k.includes('ssrf') || k.includes('xss') || k.includes('sqli')) return 'injection';
  if (k.includes('scrape') || k.includes('scraper') || k.includes('static_burst') || k.includes('hotlink')) return 'scrape';
  if (k.includes('circuit')) return 'circuit';
  return 'bruteforce';
}

function recordSecurityEvent(ev) {
  if (!ev || !ev.kind) return;
  try {
    const now = Date.now();
    const kind = String(ev.kind).slice(0, 40);
    const ip = String(ev.ip || '').slice(0, 64);
    const throttleKey = `${kind}:${ip}`;
    // 高频爬虫/洪峰同一 IP 同类事件 8 秒内折叠，防止攻击者反向撑爆 SQLite
    const prevTs = securityEventThrottle.get(throttleKey) || 0;
    if (ev.throttle !== false && now - prevTs < 8000 && kind !== 'corridor_cheat' && kind !== 'shooter_cheat') {
      return;
    }
    securityEventThrottle.set(throttleKey, now);
    if (securityEventThrottle.size > 4000) {
      for (const [k, t] of securityEventThrottle) if (now - t > 30000) securityEventThrottle.delete(k);
    }
    const category = ev.category || classifySecurityCategory(kind);
    const severity = ['red', 'high', 'orange', 'low'].includes(String(ev.severity || '')) ? String(ev.severity) : 'orange';
    const title = String(ev.title || kind).slice(0, 100);
    const userId = Number.isInteger(Number(ev.userId)) ? Number(ev.userId) : 0;
    const userName = String(ev.userName || ev.actor || '').slice(0, 64);
    const target = String(ev.target || '').slice(0, 100);
    const detail = String(ev.detail || ev.summary || '').slice(0, 260);
    Q.insertSecurityEvent.run(kind, category, severity, title, ip, userId, userName, target, detail, now);
    if (Math.random() < 0.04) Q.pruneSecurityEvents.run();
  } catch {}
}

function getSecurityAdminData(limit = 120) {
  const n = Math.min(300, Math.max(20, Number(limit) || 120));
  const since24h = Date.now() - 24 * 3600 * 1000;
  const events = Q.listSecurityEvents.all(n).map((r) => ({
    id: r.id,
    kind: r.kind,
    category: r.category,
    severity: r.severity,
    title: r.title,
    ip: r.ip,
    userId: r.user_id,
    userName: r.user_name,
    target: r.target,
    detail: r.detail,
    created: r.created,
  }));
  const catCounts = { injection: 0, bruteforce: 0, scrape: 0, cheat: 0, circuit: 0 };
  for (const row of Q.countSecurityEventsByCatSince.all(since24h)) {
    if (Object.prototype.hasOwnProperty.call(catCounts, row.category)) catCounts[row.category] = Number(row.n || 0);
  }
  const total24h = Number(Q.countSecurityEventsSince.get(since24h)?.n || 0);
  const uniqueIps24h = Number(Q.countSecurityIpsSince.get(since24h)?.n || 0);
  return { events, total24h, uniqueIps24h, catCounts };
}

function adminMoveCorridorScore(rawUserId, rawDiff, toDiv) {
  const uid = Number(rawUserId);
  if (!Number.isInteger(uid) || uid <= 0) return { ok: false, code: 400, error: '账号 ID 参数不对' };
  const diff = normCorridorDiff(rawDiff);
  const targetDiv = toDiv === 'tech' ? 'tech' : 'craft';
  const u = Q.userById.get(uid);
  const now = Date.now();
  if (targetDiv === 'tech') {
    const row = diff === 'easy' ? Q.myCorridorScore.get(uid) : Q.myCorridorScoreDiff.get(uid, diff);
    if (!row) return { ok: false, code: 404, error: '手艺组未找到该玩家成绩' };
    Q.upsertCorridorScoreTech.run(uid, diff, row.best_ms, 'admin_moved', row.updated || now);
    if (diff === 'easy') Q.deleteCorridorScore.run(uid);
    else Q.deleteCorridorScoreDiff.run(uid, diff);
    corridorAC.markUserShadowWatched(uid, 'admin_moved', now);
  } else {
    const row = Q.myCorridorScoreTech.get(uid, diff);
    if (!row) return { ok: false, code: 404, error: '科技组未找到该玩家成绩' };
    if (diff === 'easy') Q.upsertCorridorScore.run(uid, row.best_ms, row.updated || now);
    else Q.upsertCorridorScoreDiff.run(uid, diff, row.best_ms, row.updated || now);
    Q.deleteCorridorScoreTech.run(uid, diff);
    corridorAC.clearUserShadowWatch(uid);
  }
  return { ok: true, userId: uid, name: u ? u.name : `UID#${uid}`, difficulty: diff, toDiv: targetDiv };
}

function getCorridorAdminData() {
  const mapRows = (rows) => rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    vstatus: r.vstatus || 'none',
    bestMs: r.best_ms,
    runs: r.runs,
    updated: r.updated,
  }));
  const boards = {
    easy: mapRows(Q.topCorridorScores.all()),
    medium: mapRows(Q.topCorridorScoresDiff.all('medium')),
    hard: mapRows(Q.topCorridorScoresDiff.all('hard')),
  };
  const techBoards = {
    easy: mapRows(Q.topCorridorScoresTech.all('easy')),
    medium: mapRows(Q.topCorridorScoresTech.all('medium')),
    hard: mapRows(Q.topCorridorScoresTech.all('hard')),
  };
  const cheatLogs = Q.listCorridorCheatLogs.all(40).map((l) => ({
    id: l.id,
    userId: l.user_id,
    userName: l.user_name,
    difficulty: l.difficulty,
    reason: l.reason,
    cumMs: l.cum_ms,
    detail: l.detail,
    ip: l.ip,
    created: l.created,
  }));
  const cheatCount24h = Number(Q.countCorridorCheatLogsSince.get(Date.now() - 24 * 3600 * 1000)?.n || 0);
  return { boards, techBoards, cheatLogs, cheatCount24h };
}

function adminDeleteCorridorScore(rawUserId, rawDiff = 'all') {
  const uid = Number(rawUserId);
  if (!Number.isInteger(uid) || uid <= 0) return { ok: false, code: 400, error: '账号 ID 参数不对' };
  const u = Q.userById.get(uid);
  const diffStr = String(rawDiff || 'all').trim().toLowerCase();
  if (!['easy', 'medium', 'hard', 'all'].includes(diffStr)) {
    return { ok: false, code: 400, error: '难度参数须为 easy / medium / hard / all' };
  }
  let deleted = 0;
  if (diffStr === 'all' || diffStr === 'easy') {
    deleted += Number(Q.deleteCorridorScore.run(uid).changes || 0);
  }
  if (diffStr === 'all') {
    deleted += Number(Q.deleteCorridorScoresAllDiff.run(uid).changes || 0);
    deleted += Number(Q.deleteCorridorScoresAllTech.run(uid).changes || 0);
  } else {
    if (diffStr === 'medium' || diffStr === 'hard') {
      deleted += Number(Q.deleteCorridorScoreDiff.run(uid, diffStr).changes || 0);
    }
    deleted += Number(Q.deleteCorridorScoreTech.run(uid, diffStr).changes || 0);
  }
  dropUserCorridorRun(uid);
  return {
    ok: true,
    userId: uid,
    name: u ? u.name : `UID#${uid}`,
    difficulty: diffStr,
    deleted,
  };
}

function purgeExpiredCorridorRuns(now) {
  if (corridorRuns.size < 200) return;
  for (const [tok, run] of corridorRuns) {
    if (now - run.startedAt > CORRIDOR_RUN_TTL_MS) {
      corridorRuns.delete(tok);
      if (corridorUserActiveToken.get(run.userId) === tok) corridorUserActiveToken.delete(run.userId);
    }
  }
}

function dropCorridorRun(tok) {
  if (!tok) return;
  const run = corridorRuns.get(tok);
  if (!run) return;
  corridorRuns.delete(tok);
  if (corridorUserActiveToken.get(run.userId) === tok) corridorUserActiveToken.delete(run.userId);
}

function dropUserCorridorRun(userId) {
  const tok = corridorUserActiveToken.get(userId);
  if (tok) dropCorridorRun(tok);
}

function corridorStartLimited(userId, now) {
  const prev = corridorStartWindow.get(userId) || [];
  const recent = prev.filter((t) => now - t < 10000);
  if (recent.length >= 6) {
    corridorStartWindow.set(userId, recent);
    return true;
  }
  recent.push(now);
  corridorStartWindow.set(userId, recent);
  if (corridorStartWindow.size > 2000) corridorStartWindow.clear();
  return false;
}

// ---------- 路由 ----------
const CORRIDOR_DIFFS = new Set(['easy', 'medium', 'hard']);
const CORRIDOR_DIVISIONS = new Set(['craft', 'tech']);
function normCorridorDiff(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return CORRIDOR_DIFFS.has(s) ? s : 'easy';
}
function normCorridorDiv(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return CORRIDOR_DIVISIONS.has(s) ? s : 'craft';
}

function buildCorridorLeaderboardPayload(me, rawDiff = 'easy', rawDiv = 'craft') {
  const difficulty = normCorridorDiff(rawDiff);
  const division = normCorridorDiv(rawDiv);
  const isTech = division === 'tech';
  const isEasy = difficulty === 'easy';
  const rows = isTech
    ? Q.topCorridorScoresTech.all(difficulty)
    : (isEasy ? Q.topCorridorScores.all() : Q.topCorridorScoresDiff.all(difficulty));
  const totalRunners = Number((
    isTech
      ? Q.totalCorridorRunnersTech.get(difficulty)
      : (isEasy ? Q.totalCorridorRunners.get() : Q.totalCorridorRunnersDiff.get(difficulty))
  )?.n || 0);
  let myInfo = null;
  if (me) {
    const myRow = isTech
      ? Q.myCorridorScoreTech.get(me.id, difficulty)
      : (isEasy ? Q.myCorridorScore.get(me.id) : Q.myCorridorScoreDiff.get(me.id, difficulty));
    const myRank = myRow
      ? Number((isTech
        ? Q.myCorridorRankTech.get(difficulty, myRow.best_ms, myRow.best_ms, myRow.updated)
        : (isEasy
          ? Q.myCorridorRank.get(myRow.best_ms, myRow.best_ms, myRow.updated)
          : Q.myCorridorRankDiff.get(difficulty, myRow.best_ms, myRow.best_ms, myRow.updated)))?.rk || 1)
      : null;
    myInfo = {
      id: me.id,
      name: '',
      pixelCodeSeed: me.gid || String(me.id),
      bestMs: myRow ? myRow.best_ms : null,
      runs: myRow ? myRow.runs : 0,
      rank: myRank,
    };
  }
  return {
    difficulty,
    division,
    list: rows.map((r, idx) => {
      const remark = me ? getPrivateFriendRemark(me.id, r.user_id) : '';
      return {
        rank: idx + 1,
        userId: r.user_id,
        name: (me && r.user_id === me.id) ? '' : remark,
        remark,
        pixelCodeSeed: r.gid || String(r.user_id),
        vstatus: r.vstatus || 'none',
        bestMs: r.best_ms,
        runs: r.runs,
        updated: r.updated,
      };
    }),
    totalRunners,
    isLoggedIn: !!me,
    me: myInfo,
  };
}

async function handle(req, res, pathname) {
  if (!pathname.startsWith('/api/')) return false;
  const m = req.method, url = new URL(req.url, 'http://x');
  try {
    if (m !== 'GET' && req.headers['x-campus'] !== '1') return fail(res, 403, '请求来源不对'), true;  // 跨站表单发不出自定义头：防 CSRF
    const me = userOf(req);
    if ((pathname === '/api/analytics/track' || pathname === '/api/analytics/visit') && m === 'POST') {
      await analytics.handleTrack(req, res, me);
      return true;
    }
    if (pathname === '/api/corridor/leaderboard' && m === 'GET') {
      const diff = normCorridorDiff(url.searchParams.get('difficulty'));
      const div = normCorridorDiv(url.searchParams.get('division'));
      return json(res, 200, buildCorridorLeaderboardPayload(me, diff, div)), true;
    }
    if (pathname === '/api/corridor/start' && m === 'POST') {
      if (!me) return json(res, 200, { ok: false, guest: true }), true;
      const b = await readBody(req, 4 * 1024).catch(() => ({}));
      const difficulty = normCorridorDiff(b.difficulty);
      const now = Date.now();
      const lockRem = corridorAC.getCheatLockoutRemainingMs(me.id, ipOf(req), now);
      if (lockRem > 0) {
        const mins = Math.max(1, Math.ceil(lockRem / 60000));
        return fail(res, 429, `近期异常协议请求过多，请稍后再试（剩余约 ${mins} 分钟）`), true;
      }
      if (corridorStartLimited(me.id, now)) return fail(res, 429, '开局过于频繁，请稍后再试'), true;
      purgeExpiredCorridorRuns(now);
      dropUserCorridorRun(me.id);
      const runToken = crypto.randomBytes(18).toString('base64url');
      const nonce = crypto.randomBytes(12).toString('base64url');
      const salt = crypto.randomBytes(6).toString('base64url');
      const shadowWatched = corridorAC.isUserShadowWatched(me.id, now);
      const stages = corridorAC.buildAllStageChallenges(difficulty, { forceBlind: shadowWatched && difficulty === 'medium' });
      corridorRuns.set(runToken, {
        runToken,
        userId: me.id,
        difficulty,
        startedAt: now,
        lastStageIdx: 0,
        lastStageAt: now,
        nonce,
        salt,
        stages,
        stageTimes: [],
        totalQteMs: 0,
        qteStageSamples: 0,
        bioSamples: [],
        retryCount: 0,
        tainted: false,
        techEscalated: false,
        awaitingTechPuzzle: false,
        techPuzzle: null,
        techPuzzleAttempts: 0,
        taintReasons: [],
        taintDetails: [],
      });
      corridorUserActiveToken.set(me.id, runToken);
      analytics.recordFeature('td_run_start', { userId: me.id });
      const stagePayload = corridorAC.encodeStagePayload(runToken, nonce, stages[0], salt);
      return json(res, 200, { ok: true, difficulty, runToken, nonce, s: salt, p: stagePayload, startedAt: now }), true;
    }
    if (pathname === '/api/corridor/stage-retry' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录注册账号'), true;
      const b = await readBody(req, 8 * 1024).catch(() => ({}));
      const runToken = typeof (b.t ?? b.runToken) === 'string' ? String(b.t ?? b.runToken).trim() : '';
      const nonce = typeof (b.n ?? b.nonce) === 'string' ? String(b.n ?? b.nonce).trim() : '';
      const stageIdx = Number(b.s ?? b.stageIdx);
      const run = runToken ? corridorRuns.get(runToken) : null;
      if (!run || run.userId !== me.id || run.awaitingTechPuzzle) {
        return fail(res, 400, '挑战会话已失效，请重新开始'), true;
      }
      const now = Date.now();
      if (now - run.startedAt > CORRIDOR_MAX_TOTAL_MS || run.retryCount >= 35) {
        dropCorridorRun(runToken);
        return fail(res, 400, '本次挑战已超时，请重新开始'), true;
      }
      if (!nonce || nonce !== run.nonce || !Number.isInteger(stageIdx) || stageIdx !== run.lastStageIdx + 1 || stageIdx < 1 || stageIdx > CORRIDOR_STAGE_COUNT) {
        dropCorridorRun(runToken);
        logCorridorCheat(me, run.difficulty, 'retry_invalid', now - run.startedAt, `stage=${stageIdx}`, req);
        corridorAC.recordCheatStrike(me.id, ipOf(req), now);
        return fail(res, 400, CORRIDOR_OPAQUE_REJECT_MSG), true;
      }
      const unpacked = corridorAC.unpackStageBody(run, stageIdx, b);
      if ((typeof unpacked.hp === 'string' && unpacked.hp.trim()) || unpacked.wd === 1 || unpacked.wd === true) {
        run.tainted = true;
        const why = (typeof unpacked.hp === 'string' && unpacked.hp.trim()) ? `honeypot_${unpacked.hp.trim().slice(0, 24)}` : 'automation_webdriver';
        run.taintReasons.push(why);
        run.taintDetails.push(`retry stage=${stageIdx}`);
        corridorAC.markUserShadowWatched(me.id, why, now);
        if (!run.techEscalated) {
          run.techEscalated = true;
          for (let idx = stageIdx; idx <= CORRIDOR_STAGE_COUNT; idx++) {
            run.stages[idx - 1] = corridorAC.buildHellStageChallenge(idx);
          }
          logCorridorCheat(me, run.difficulty, why, now - run.startedAt, `silent_escalate_retry@${stageIdx}`, req, { action: 'silent_escalate' });
        }
      }
      run.retryCount += 1;
      const keepBlind = Boolean(run.stages[stageIdx - 1] && run.stages[stageIdx - 1].blind);
      run.stages[stageIdx - 1] = run.techEscalated
        ? corridorAC.buildHellStageChallenge(stageIdx)
        : corridorAC.buildStageChallenge(run.difficulty, stageIdx, { forceBlind: keepBlind });
      run.nonce = crypto.randomBytes(12).toString('base64url');
      run.salt = crypto.randomBytes(6).toString('base64url');
      const nextP = corridorAC.encodeStagePayload(runToken, run.nonce, run.stages[stageIdx - 1], run.salt);
      return json(res, 200, { ok: true, stageIdx, nonce: run.nonce, s: run.salt, p: nextP }), true;
    }
    if (pathname === '/api/corridor/tech-solve' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录注册账号'), true;
      const b = await readBody(req, 4 * 1024).catch(() => ({}));
      const runToken = typeof (b.t ?? b.runToken) === 'string' ? String(b.t ?? b.runToken).trim() : '';
      const nonce = typeof (b.n ?? b.nonce) === 'string' ? String(b.n ?? b.nonce).trim() : '';
      const run = runToken ? corridorRuns.get(runToken) : null;
      if (!run || run.userId !== me.id || !run.awaitingTechPuzzle || !run.techPuzzle) {
        return fail(res, 400, '验证会话已失效，请重新开始'), true;
      }
      const now = Date.now();
      if (!nonce || nonce !== run.nonce) {
        dropCorridorRun(runToken);
        return fail(res, 400, '验证异常，请重新开始'), true;
      }
      const puzzle = run.techPuzzle;
      const diff = normCorridorDiff(run.difficulty);
      const primaryReason = run.techPrimaryReason || run.taintReasons[0] || 'bot_detected';
      const settleTechRun = (tag) => {
        if (!run.techSettled) {
          const fallbackMs = Math.max(100, Math.round(now - run.startedAt));
          const prevTech = Q.myCorridorScoreTech.get(me.id, diff);
          run.techFinishMs = fallbackMs;
          run.techIsFirst = !prevTech;
          run.techImproved = !prevTech || fallbackMs < prevTech.best_ms;
          Q.upsertCorridorScoreTech.run(me.id, diff, fallbackMs, `${primaryReason}+${tag}`, now);
          analytics.recordFeature('td_run_finish', { userId: me.id });
          run.techSettled = true;
        } else if (run.techImproved || run.techIsFirst) {
          try { Q.updateCorridorScoreTechReason.run(`${primaryReason}+${tag}`, me.id, diff); } catch {}
        }
        const ms = run.techFinishMs || Math.max(100, Math.round(now - run.startedAt));
        dropCorridorRun(runToken);
        return {
          ok: true,
          finished: true,
          div: 'tech',
          difficulty: diff,
          timeMs: ms,
          improved: !!run.techImproved,
          isFirst: !!run.techIsFirst,
          ...buildCorridorLeaderboardPayload(me, diff, 'tech'),
        };
      };
      if (now - puzzle.issuedAt > (puzzle.timeoutSec + 2) * 1000) {
        // 策略 B：终点编程加试超时不取消成绩，保留已自动写入科技组的记录
        return json(res, 200, { ...settleTechRun(`timeout:${puzzle.kind}`), verifyEnded: true }), true;
      }
      const okAns = corridorAC.verifyTechPuzzleAnswer(puzzle, b.a ?? b.answer);
      if (!okAns) {
        run.techPuzzleAttempts = (run.techPuzzleAttempts || 0) + 1;
        if (run.techPuzzleAttempts >= 5) {
          // 策略 B：答错 5 次不取消成绩，保留已自动写入科技组的记录
          return json(res, 200, { ...settleTechRun(`fail:${puzzle.kind}`), verifyEnded: true }), true;
        }
        return json(res, 200, {
          ok: false,
          wrong: true,
          triesLeft: 5 - run.techPuzzleAttempts,
          error: `结果有误（剩余 ${5 - run.techPuzzleAttempts} 次）`,
        }), true;
      }
      return json(res, 200, settleTechRun(`solved:${puzzle.kind}`)), true;
    }
    if (pathname === '/api/corridor/abort' && m === 'POST') {
      if (me) dropUserCorridorRun(me.id);
      return json(res, 200, { ok: true }), true;
    }
    if (pathname === '/api/corridor/stage' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录注册账号后再记录成绩'), true;
      const b = await readBody(req, 24 * 1024);
      const runToken = typeof (b.t ?? b.runToken) === 'string' ? String(b.t ?? b.runToken).trim() : '';
      const nonce = typeof (b.n ?? b.nonce) === 'string' ? String(b.n ?? b.nonce).trim() : '';
      const stageIdx = Number(b.s ?? b.stageIdx);
      const run = runToken ? corridorRuns.get(runToken) : null;
      if (!run || run.userId !== me.id || run.awaitingTechPuzzle) {
        return fail(res, 400, '挑战会话已失效，请重新开始'), true;
      }
      const now = Date.now();
      const cumMs = now - run.startedAt;
      const diff = normCorridorDiff(run.difficulty);
      if (cumMs > CORRIDOR_MAX_TOTAL_MS) {
        dropCorridorRun(runToken);
        return fail(res, 400, '本次挑战已超时，请重新开始'), true;
      }
      if (!nonce || nonce !== run.nonce) {
        dropCorridorRun(runToken);
        logCorridorCheat(me, diff, 'nonce_mismatch', cumMs, `stage=${stageIdx}`, req);
        corridorAC.recordCheatStrike(me.id, ipOf(req), now);
        return fail(res, 400, CORRIDOR_OPAQUE_REJECT_MSG), true;
      }
      if (!Number.isInteger(stageIdx) || stageIdx !== run.lastStageIdx + 1 || stageIdx < 1 || stageIdx > CORRIDOR_STAGE_COUNT) {
        dropCorridorRun(runToken);
        logCorridorCheat(me, diff, 'stage_order', cumMs, `got=${stageIdx} expect=${run.lastStageIdx + 1}`, req);
        corridorAC.recordCheatStrike(me.id, ipOf(req), now);
        return fail(res, 400, CORRIDOR_OPAQUE_REJECT_MSG), true;
      }

      const isPreCheck = b.chk === 1 || b.chk === true;
      let ver;
      if (!isPreCheck && run.pendingBlindCheck && run.pendingBlindCheck.stageIdx === stageIdx) {
        // 盲评关卡已在 QTE 结束瞬间校验完按键序列与遥测，此处补验过关动画后的墙钟底线并放行
        ver = run.pendingBlindCheck.ver;
        run.pendingBlindCheck = null;
        const physMs = (corridorAC.STAGE_PHYSICS_MS[diff] || corridorAC.STAGE_PHYSICS_MS.easy)[stageIdx - 1] || 1600;
        const minDelta = Math.max(900, physMs + 500);
        const serverDeltaMs = now - run.lastStageAt;
        if (ver.ok && serverDeltaMs < minDelta) {
          ver = { ok: false, taint: true, reason: 'stage_delta_speed', detail: `stage=${stageIdx} delta=${serverDeltaMs}ms min=${minDelta}ms`, metrics: ver.metrics };
        }
      } else {
        ver = corridorAC.validateStageSubmission({ run, stageIdx, body: b, now });
      }
      if (!ver.ok && ver.hardReject) {
        dropCorridorRun(runToken);
        logCorridorCheat(me, diff, ver.reason, cumMs, ver.detail, req);
        corridorAC.recordCheatStrike(me.id, ipOf(req), now);
        return fail(res, 400, CORRIDOR_OPAQUE_REJECT_MSG), true;
      }
      if (!ver.ok && ver.wrongSeq) {
        // 零明文位图盲评模式：按错序列温和换新图重试；若期间踩中蜜罐则静默升级后续关卡
        if (ver.taintReason) {
          run.tainted = true;
          if (run.taintReasons.length < 10) {
            run.taintReasons.push(ver.taintReason);
            run.taintDetails.push(`blind_wrong@${stageIdx}`);
          }
          corridorAC.markUserShadowWatched(me.id, ver.taintReason, now);
          if (!run.techEscalated) {
            run.techEscalated = true;
            for (let idx = stageIdx; idx <= CORRIDOR_STAGE_COUNT; idx++) {
              run.stages[idx - 1] = corridorAC.buildHellStageChallenge(idx);
            }
            logCorridorCheat(me, diff, ver.taintReason, cumMs, `silent_escalate_wrong@${stageIdx}`, req, { action: 'silent_escalate' });
          }
        }
        run.retryCount += 1;
        if (run.retryCount >= 35) {
          dropCorridorRun(runToken);
          return fail(res, 400, '重试次数过多，请重新开始'), true;
        }
        run.stages[stageIdx - 1] = run.techEscalated
          ? corridorAC.buildHellStageChallenge(stageIdx)
          : corridorAC.buildStageChallenge(diff, stageIdx, { forceBlind: true });
        run.nonce = crypto.randomBytes(12).toString('base64url');
        run.salt = crypto.randomBytes(6).toString('base64url');
        const freshP = corridorAC.encodeStagePayload(runToken, run.nonce, run.stages[stageIdx - 1], run.salt);
        return json(res, 200, { ok: false, retry: true, stageIdx, nonce: run.nonce, s: run.salt, p: freshP }), true;
      }
      if (isPreCheck) {
        // 盲评关卡按键完成即时预验：暂存核验结果，待角色跑完过关动画后再正式推进下一关
        run.pendingBlindCheck = { stageIdx, ver, at: now };
        run.nonce = crypto.randomBytes(12).toString('base64url');
        run.salt = crypto.randomBytes(6).toString('base64url');
        return json(res, 200, { ok: true, pass: 1, stageIdx, nonce: run.nonce, s: run.salt }), true;
      }
      if (!ver.ok && ver.taint) {
        run.tainted = true;
        if (run.taintReasons.length < 10) {
          run.taintReasons.push(ver.reason);
          run.taintDetails.push(ver.detail);
        }
        corridorAC.markUserShadowWatched(me.id, ver.reason, now);
      }

      const metrics = ver.metrics;
      if (metrics) {
        run.totalQteMs += metrics.qteMs;
        run.qteStageSamples += 1;
        run.bioSamples.push(metrics);
      }
      run.lastStageIdx = stageIdx;
      run.lastStageAt = now;
      run.stageTimes.push(cumMs);

      if (stageIdx < CORRIDOR_STAGE_COUNT) {
        // 静默升级后续关卡为高难位图，不向前端泄露任何识别标志
        if (run.tainted && !run.techEscalated) {
          run.techEscalated = true;
          for (let idx = stageIdx + 1; idx <= CORRIDOR_STAGE_COUNT; idx++) {
            run.stages[idx - 1] = corridorAC.buildHellStageChallenge(idx);
          }
          logCorridorCheat(me, diff, run.taintReasons[0] || 'bot_detected', cumMs, `silent_escalate@${stageIdx}: ${run.taintDetails[0] || ''}`, req, { action: 'silent_escalate' });
        }
        run.nonce = crypto.randomBytes(12).toString('base64url');
        run.salt = crypto.randomBytes(6).toString('base64url');
        const nextP = corridorAC.encodeStagePayload(runToken, run.nonce, run.stages[stageIdx], run.salt);
        return json(res, 200, { ok: true, stageIdx, nonce: run.nonce, s: run.salt, p: nextP, elapsedMs: cumMs }), true;
      }

      const prevAt = corridorPostLastAt.get(me.id) || 0;
      if (now - prevAt < 3000) {
        dropCorridorRun(runToken);
        return fail(res, 429, '提交过于频繁，请稍候'), true;
      }
      corridorPostLastAt.set(me.id, now);
      if (corridorPostLastAt.size > 2000) corridorPostLastAt.clear();

      const spanMs = run.stageTimes[CORRIDOR_STAGE_COUNT - 1] - run.stageTimes[0];
      let validSteps = 0;
      for (let i = 1; i < CORRIDOR_STAGE_COUNT; i++) {
        if (run.stageTimes[i] - run.stageTimes[i - 1] >= CORRIDOR_MIN_STEP_GAP_MS) validSteps++;
      }
      if (spanMs < CORRIDOR_MIN_STAGE_SPAN_MS || validSteps < CORRIDOR_MIN_VALID_STEPS) {
        run.tainted = true;
        run.taintReasons.push('stage_burst');
        run.taintDetails.push(`span=${spanMs}ms validSteps=${validSteps}`);
      }
      const fin = corridorAC.validateFinalBiometrics({ run, cumMs });
      if (!fin.ok) {
        run.tainted = true;
        run.taintReasons.push(fin.reason);
        run.taintDetails.push(fin.detail);
      }

      const ms = Math.max(100, Math.round(cumMs));
      if (run.tainted) {
        const primaryReason = run.taintReasons[0] || 'bot_detected';
        const fullDetail = run.taintDetails.slice(0, 3).join('; ');
        corridorAC.markUserShadowWatched(me.id, primaryReason, now);
        // 策略 B：完赛即自动分入科技组（无论后续编程加试答对/超时/退出均保留科技组成绩，绝不取消也不混入手艺组）
        const prevTech = Q.myCorridorScoreTech.get(me.id, diff);
        const isFirst = !prevTech;
        const improved = !prevTech || ms < prevTech.best_ms;
        Q.upsertCorridorScoreTech.run(me.id, diff, ms, `${primaryReason}+auto_tech`, now);
        analytics.recordFeature('td_run_finish', { userId: me.id });
        logCorridorCheat(me, diff, primaryReason, ms, `auto_tech+verify: ${fullDetail}`, req, { action: 'auto_tech' });
        const puzzle = corridorAC.generateTechCodingPuzzle();
        run.awaitingTechPuzzle = true;
        run.techPuzzle = puzzle;
        run.techPuzzleAttempts = 0;
        run.techSettled = true;
        run.techFinishMs = ms;
        run.techIsFirst = isFirst;
        run.techImproved = improved;
        run.techPrimaryReason = primaryReason;
        run.nonce = crypto.randomBytes(12).toString('base64url');
        // 响应保持中性，绝不向客户端暴露被识别/风控文案
        return json(res, 200, {
          ok: true,
          finished: false,
          v: 1,
          difficulty: diff,
          nonce: run.nonce,
          elapsedMs: ms,
          q: {
            p: puzzle.prompt,
            t: puzzle.timeoutSec,
          },
        }), true;
      }

      dropCorridorRun(runToken);
      const isEasy = diff === 'easy';
      const prev = isEasy ? Q.myCorridorScore.get(me.id) : Q.myCorridorScoreDiff.get(me.id, diff);
      const isFirst = !prev;
      const improved = !prev || ms < prev.best_ms;
      if (isEasy) Q.upsertCorridorScore.run(me.id, ms, now);
      else Q.upsertCorridorScoreDiff.run(me.id, diff, ms, now);
      analytics.recordFeature('td_run_finish', { userId: me.id });
      return json(res, 200, {
        ok: true,
        finished: true,
        div: 'craft',
        difficulty: diff,
        timeMs: ms,
        improved,
        isFirst,
        ...buildCorridorLeaderboardPayload(me, diff, 'craft'),
      }), true;
    }
    if (pathname === '/api/corridor/score' && m === 'POST') {
      logCorridorCheat(me, 'legacy', 'legacy_endpoint', 0, 'blocked /api/corridor/score', req);
      return fail(res, 403, '旧版成绩提交接口已停用，请刷新页面参与新版防作弊挑战'), true;
    }
    if (pathname.startsWith('/api/vc/')) {
      if (await communityApi.handle(req, res, pathname, me, url)) {
        if (m === 'POST' && res.statusCode === 200 && me && me.id) {
          if (pathname === '/api/vc/clubs') analytics.recordFeature('vc_club_create', { userId: me.id });
          else if (/^\/api\/vc\/clubs\/\d+\/join$/.test(pathname) || pathname === '/api/vc/clubs/join') analytics.recordFeature('vc_club_join', { userId: me.id });
          else if (/^\/api\/vc\/clubs\/\d+\/(?:rooms\/\d+\/)?ai-design(?:-parse)?$/.test(pathname)) analytics.recordFeature('vc_ai_design', { userId: me.id });
        }
        return true;
      }
    }
    if (pathname.startsWith('/api/study')) {
      if (await studyApi.handle(req, res, pathname, me, url)) {
        return true;
      }
    }
    if (pathname === '/api/wardrobe' || pathname.startsWith('/api/wardrobe/')) {
      if (await wardrobeApi.handle(req, res, pathname, me)) {
        return true;
      }
    }
    if (pathname === '/api/deco' || pathname.startsWith('/api/deco/')) {
      if (await decoApi.handle(req, res, pathname, me)) {
        return true;
      }
    }
    if (
      pathname === '/api/bug-report' ||
      pathname.startsWith('/api/bug-report/') ||
      pathname === '/api/violation-report' ||
      pathname.startsWith('/api/violation-report/') ||
      pathname === '/api/materials' ||
      pathname.startsWith('/api/materials/') ||
      pathname.startsWith('/api/feishu/') ||
      pathname.startsWith('/api/xiaoxiao/') ||
      pathname === '/api/npcs/dialogues'
    ) {
      if (await feishu.handle(req, res, pathname, me, url)) return true;
    }
    if (pathname === '/api/studio-cloud' || pathname.startsWith('/api/studio-cloud/')) {
      if (await studioCloud.handle(req, res, pathname, me, url)) return true;
    }
    if (
      pathname === '/api/events' ||
      pathname.startsWith('/api/events/') ||
      pathname.startsWith('/api/event-media/') ||
      pathname.startsWith('/api/admin/events/')
    ) {
      if (await eventsApi.handle(req, res, pathname, me, url)) return true;
    }
    // 个人 API Key 模式 AI 安全护栏接口（前端直连个人 DeepSeek Key 前审提问、展示回复前审输出，确保所有 AI 对话与生成均受阿里云监管）
    if (pathname === '/api/moderation/llm' && m === 'POST') {
      const rateKey = me ? `u:${me.id}` : `ip:${ipOf(req) || ''}`;
      if (isLlmGuardLimited(rateKey)) return fail(res, 429, '安全检测过于频繁，请稍后再试'), true;
      const b = await readBody(req, 32 * 1024);
      const stage = b.stage === 'response' ? 'response' : 'query';
      const maxLen = stage === 'response' ? 5000 : 2000;
      const text = cleanText(b.text || '', maxLen);
      if (!text) return json(res, 200, { ok: true, blocked: false, riskLevel: 'none', advice: '', error: '' }), true;
      const r = stage === 'response'
        ? await moderateLlmResponse(text, { userId: me?.id || 0, userName: me?.name || '' })
        : await moderateLlmQuery(text, { userId: me?.id || 0, userName: me?.name || '' });
      return json(res, 200, {
        ok: !r.blocked,
        blocked: Boolean(r.blocked),
        riskLevel: r.riskLevel || 'none',
        advice: r.advice || '',
        error: r.error || '',
      }), true;
    }

    if (pathname === '/api/captcha/config' && m === 'GET') {
      return json(res, 200, aliyunCaptcha.getPublicConfig()), true;
    }

    if (pathname === '/api/me' && m === 'GET') {
      if (me && me.id) analytics.recordActiveUser(me.id);
      return json(res, 200, { user: me ? pubUser(me.id) : null, captcha: aliyunCaptcha.getPublicConfig() }), true;
    }
    // 外观图：按哈希取（公开、可长期缓存 + 内存 LRU 热缓存，彻底消除 14MB users 大表全表扫描）。只含 4 方向×4 列的人物小图，不含任何个人信息
    const sk = /^\/api\/skin\/([0-9a-f]{16})$/.exec(pathname);
    if (sk && m === 'GET') {
      const h = sk[1];
      let buf = skinCacheGet(h);
      if (!buf) {
        const r = Q.skinByHash.get(h);
        if (!r || !r.skin) return fail(res, 404, '没有这个外观'), true;
        buf = skinCacheSet(h, r.skin);
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': buf.length,
      });
      res.end(buf);
      return true;
    }

    if ((pathname === '/api/register' || pathname === '/api/login') && m === 'POST') {
      if (authLimited(ipOf(req))) {
        if (feishu && feishu.notifySecurityAlert) {
          feishu.notifySecurityAlert({
            kind: 'auth_flood',
            title: '🚨 登录 / 注册接口遭遇高频暴力请求',
            severity: 'orange',
            ip: ipOf(req),
            target: pathname,
            detail: '触发单 IP 每分钟登录/注册频率上限（429），可能存在撞库或脚本刷号',
            minHits: 5,
          });
        }
        return fail(res, 429, '尝试太频繁，请一分钟后再试'), true;
      }
      const b = await readBody(req);
      const account = String(b.account ?? '').trim();
      const name = String(b.name || '').trim();
      const pw = typeof b.password === 'string' ? b.password : String(b.password ?? '');
      const maxPwLen = pathname === '/api/login' ? 64 : 32;
      if (pw.length < 6 || pw.length > maxPwLen) return fail(res, 400, pathname === '/api/login' ? '密码长度需为 6～64 位' : '密码需为 6～32 位'), true;
      if (pathname === '/api/register') {
        const regIp = ipOf(req);
        if (isRegLimited(regIp)) {
          if (feishu && feishu.notifySecurityAlert) {
            feishu.notifySecurityAlert({
              kind: 'reg_flood',
              title: '🚨 注册接口拦截批量刷号行为',
              severity: 'orange',
              ip: regIp,
              target: '/api/register',
              detail: '单 IP 达到 30 分钟 6 次或 24 小时 15 次注册上限，已拦截',
              minHits: 3,
            });
          }
          return fail(res, 429, '该网络短时间内注册账号过多，请稍后再试'), true;
        }
        const cleanRegIp = cleanIp(regIp);
        const regEmailHint = normalizeEmail(b.email || '');
        const regModMeta = buildIdModMeta(req, { ip: cleanRegIp, attemptAccount: account, attemptEmail: regEmailHint, scene: 'register' });
        if (!isValidAccount(account)) return fail(res, 400, ACCOUNT_FORMAT_ERR), true;
        const accHit = checkContent(account, 'id');
        if (accHit) aliyunMod.reportLocalSevereHit(account, 'id', accHit, { subject: '注册登录账号', userId: 0, userName: '', meta: regModMeta });
        else if (RESERVED_ACCOUNT.test(account) && aliyunMod.recordOffense) aliyunMod.recordOffense({ scope: 'id', subject: '注册登录账号', source: 'local', riskLevel: 'medium', labels: ['reserved_word'], labelText: '系统保留词', text: account, userId: 0, userName: '', meta: regModMeta });
        if (RESERVED_ACCOUNT.test(account) || accHit) return fail(res, 400, accHit ? contentFilter.formatRejectMessage(accHit, '登录账号') : '这个登录账号不能用'), true;
        if (Q.userByAccount.get(account)) return fail(res, 409, '这个登录账号已经有人用了'), true;
        if (aliyunCaptcha.isEnabled()) {
          const cap = await aliyunCaptcha.verify(b.captchaVerifyParam, { action: 'register', ip: regIp });
          if (!cap.ok) return json(res, 400, { error: cap.error || '请先完成安全验证后再提交', captchaRequired: true, captchaFailed: true, verifyCode: cap.verifyCode || '' }), true;
        }
        const accCloud = await moderateText(account, 'id', { subject: '登录账号', skipLocal: true, ignoreLabels: PRIVATE_ACCOUNT_IGNORE_LABELS, userId: 0, userName: '', meta: regModMeta });
        if (accCloud.blocked) return fail(res, 400, accCloud.error), true;
        // 注册自动分配唯一内部占位名与随机特殊符号像素 ID（允许用户后续自行修改/重随）
        const regGid = newGid();
        const regPixelId = newPixelId();
        const internalName = `u_${regGid}`;
        const rawEmail = String(b.email || '').trim();
        if (rawEmail) {
          const email = normalizeEmail(rawEmail);
          const code = String(b.code || '').trim();
          if (!email) return fail(res, 400, '请输入有效的邮箱地址（或留空不填）'), true;
          if (!/^\d{6}$/.test(code)) return fail(res, 400, '填写邮箱时请输入 6 位数字验证码'), true;
          if (Q.userByEmail.get(email)) return fail(res, 409, '该邮箱已被其他账号绑定，可直接用邮箱登录或找回账号'), true;
          const chk = checkEmailCodeRecord(email, 'register', code, true);
          if (!chk.ok) return fail(res, 400, chk.err), true;
          const vRole = buaaRoleForEmail(email);
          let r;
          try {
            r = Q.addUserWithEmail.run(account, internalName, await hashPw(pw), Date.now(), regGid, regPixelId, email, vRole || 'none');
          } catch (e) {
            return fail(res, 409, '登录账号或邮箱已经被使用了'), true;
          }
          const id = Number(r.lastInsertRowid);
          if (cleanRegIp) Q.setUserRegIp.run(cleanRegIp, cleanRegIp, id);
          Q.setNameVerified.run(1, Date.now(), 'pixel_code', id);
          recordRegHit(regIp);
          const initLang = normalizeLang(b.lang);
          if (initLang) Q.setLang.run(initLang, id);
          analytics.recordActiveUser(id);
          return json(res, 200, { user: pubUser(id), autoVerified: !!vRole }, setSession(res, id)), true;
        }
        let r;
        try {
          r = Q.addUser.run(account, internalName, await hashPw(pw), Date.now(), regGid, regPixelId);
        } catch (e) {
          return fail(res, 409, '登录账号已经有人用了'), true;
        }
        const id = Number(r.lastInsertRowid);
        if (cleanRegIp) Q.setUserRegIp.run(cleanRegIp, cleanRegIp, id);
        Q.setNameVerified.run(1, Date.now(), 'pixel_code', id);
        recordRegHit(regIp);
        const initLang = normalizeLang(b.lang);
        if (initLang) Q.setLang.run(initLang, id);
        analytics.recordActiveUser(id);
        return json(res, 200, { user: pubUser(id) }, setSession(res, id)), true;
      }
      const loginId = account || name;
      if (!loginId) return fail(res, 400, '请输入登录账号'), true;
      if (aliyunCaptcha.shouldGuardLogin()) {
        const cap = await aliyunCaptcha.verify(b.captchaVerifyParam, { action: 'login', ip: ipOf(req) });
        if (!cap.ok) return json(res, 400, { error: cap.error || '请先完成安全验证后再登录', captchaRequired: true, captchaFailed: true, verifyCode: cap.verifyCode || '' }), true;
      }
      let u = Q.userByAccount.get(loginId);
      if (!u && ACCOUNT_EMAIL_RE.test(loginId)) {
        u = Q.userByEmail.get(loginId.toLowerCase());
      }
      const isAdm = Boolean(u && u.role === 'admin');
      const lock = checkAccountLockout(loginId, isAdm);
      if (lock.locked) {
        if (isAdm) recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'password', action: 'admin_login_locked', target: loginId, ok: false, detail: `wait=${lock.waitSec}s` });
        return fail(res, 429, `密码错误次数过多，请 ${Math.ceil(lock.waitSec / 60)} 分钟后再试`), true;
      }
      const ok = await checkPw(pw, u ? u.pass : DUMMY);
      if (!u || !ok) {
        recordAccountLoginFail(loginId, isAdm);
        if (isAdm) recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'password', action: 'admin_login_fail', target: loginId, ok: false, detail: 'bad_password' });
        return fail(res, 401, '账号或密码不对'), true;
      }
      if (u.banned) return fail(res, 403, '这个账号已被封禁'), true;
      clearAccountLoginFail(loginId);
      const loginIp = cleanIp(ipOf(req));
      if (loginIp) Q.setUserLastIp.run(loginIp, u.id);
      if (isAdm) recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'password', action: 'admin_login_ok', target: loginId, ok: true, detail: `ttl=${CFG.adminSessionHours}h` });
      analytics.recordActiveUser(u.id);
      return json(res, 200, { user: pubUser(u.id), needLegacyReset: !u.legacy_reset_used }, setSession(res, u.id, u.role)), true;
    }

    // 老账号一次性重置登录账号与 ID（昵称）（仅限历史老账号，成功提交后永久锁定为已使用）
    if (pathname === '/api/account/legacy-reset' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const cur = Q.userById.get(me.id);
      if (!cur || cur.legacy_reset_used) return fail(res, 403, '该账号已使用过一次性重置机会'), true;
      const b = await readBody(req);
      const account = String(b.account ?? '').trim();
      const name = String(b.name ?? '').trim();
      const curAcc = String(cur.account || cur.name || '');
      const curName = String(cur.name || '');
      if (!account) return fail(res, 400, '请输入新的登录账号'), true;
      if (!name) return fail(res, 400, '请输入新的 ID（昵称）'), true;
      const resetMeta = buildIdModMeta(req, { attemptAccount: account, attemptName: name, scene: 'legacy_reset' });
      const accChanged = account.toLowerCase() !== curAcc.toLowerCase();
      if (accChanged) {
        if (!isValidAccount(account)) return fail(res, 400, ACCOUNT_FORMAT_ERR), true;
        const accHit = checkContent(account, 'id');
        if (accHit) aliyunMod.reportLocalSevereHit(account, 'id', accHit, { subject: '登录账号', userId: me.id, userName: curName, meta: resetMeta });
        else if (RESERVED_ACCOUNT.test(account) && aliyunMod.recordOffense) aliyunMod.recordOffense({ scope: 'id', subject: '登录账号', source: 'local', riskLevel: 'medium', labels: ['reserved_word'], labelText: '系统保留词', text: account, userId: me.id, userName: curName, meta: resetMeta });
        if (RESERVED_ACCOUNT.test(account) || accHit) return fail(res, 400, accHit ? contentFilter.formatRejectMessage(accHit, '登录账号') : '这个登录账号不能用'), true;
        const accCloud = await moderateText(account, 'id', { subject: '登录账号', skipLocal: true, ignoreLabels: PRIVATE_ACCOUNT_IGNORE_LABELS, userId: me.id, userName: curName, meta: resetMeta });
        if (accCloud.blocked) return fail(res, 400, accCloud.error), true;
      }
      const dupAcc = Q.userByAccount.get(account);
      if (dupAcc && dupAcc.id !== me.id) return fail(res, 409, '这个登录账号已经有人用了'), true;

      const nameChanged = name !== curName;
      let autoApproveRename = false;
      if (nameChanged) {
        const nv = validateCandidateUserName(name, me.id, curName, resetMeta);
        if (!nv.ok) {
          if (nv.modBlocked) {
            return failModeration(res, me, {
              category: 'profile_name',
              subject: 'ID（昵称）',
              modRes: { error: nv.error, source: 'local', labelText: nv.localHit?.label || '敏感词' },
              items: [{ kind: 'text', field: 'name', label: 'ID（昵称）', text: name }],
              applyAction: { type: 'profile_name', newName: name },
            }), true;
          }
          return fail(res, nv.code || 400, nv.error), true;
        }
        const nameCloud = await moderateText(name, 'id', { subject: 'ID（昵称）', skipLocal: true, blockMedium: false, userId: me.id, userName: curName, meta: resetMeta });
        if (nameCloud.blocked) {
          return failModeration(res, me, {
            category: 'profile_name',
            subject: 'ID（昵称）',
            modRes: nameCloud,
            items: [{ kind: 'text', field: 'name', label: 'ID（昵称）', text: name, hash: nameCloud.contentHash }],
            applyAction: { type: 'profile_name', newName: name },
          }), true;
        }
        if (aliyunMod.shouldAutoApproveRename() && !nameCloud.degraded && nameCloud.riskLevel === 'none' && (nameCloud.source === 'aliyun' || nameCloud.source === 'aliyun_cache' || nameCloud.source === 'admin_whitelist')) {
          autoApproveRename = true;
        }
      }

      let resUpd;
      try {
        resUpd = (nameChanged && !autoApproveRename)
          ? Q.legacyResetAccountOnly.run(account, me.id)
          : Q.legacyResetAccount.run(account, name, me.id);
      } catch (e) {
        return fail(res, 409, '登录账号或 ID（昵称）已被占用'), true;
      }
      if (!resUpd || !resUpd.changes) return fail(res, 403, '该账号已使用过一次性重置机会'), true;
      if (nameChanged && autoApproveRename) {
        const now = Date.now();
        Q.setNameVerified.run(1, now, '阿里云内容安全', me.id);
        Q.cancelPendingNameReqsByUser.run(now, me.id);
        if (hooks.updateUserName) hooks.updateUserName(me.id, name, { forced: false, oldName: curName });
        return json(res, 200, { ok: true, user: pubUser(me.id), namePending: false, nameAutoApproved: true }), true;
      }
      if (nameChanged) {
        const reqRes = submitNameChangeRequest(cur, name);
        if (!reqRes.ok) return fail(res, reqRes.code || 400, reqRes.error), true;
        if (nameAiAuditor) nameAiAuditor.triggerBackgroundAudit(name, { priority: 'rename' });
        if (feishu && feishu.notifyNameChangeRequest) {
          feishu.notifyNameChangeRequest({ id: reqRes.id, userId: me.id, oldName: curName, newName: name, gid: cur.gid || '' });
        }
        return json(res, 200, { ok: true, user: pubUser(me.id), namePending: true, pendingName: name }), true;
      }
      return json(res, 200, { ok: true, user: pubUser(me.id), namePending: false }), true;
    }

    // 邮箱验证码：发送验证码（login=登录/注册 · register=密码注册同时绑邮箱 · reset=找回账号/重置密码 · bind=绑定邮箱/北航认证）
    if (pathname === '/api/email/send' && m === 'POST') {
      const b = await readBody(req);
      const email = normalizeEmail(b.email);
      const purpose = ['login', 'register', 'reset', 'bind'].includes(b.purpose) ? b.purpose : 'login';
      if (!email) return fail(res, 400, '请输入有效的邮箱地址'), true;
      if (purpose === 'register') {
        if (Q.userByEmail.get(email)) return fail(res, 409, '该邮箱已绑定过校园账号，请直接用「邮箱验证码」登录或「找回账号」'), true;
      }
      if (purpose === 'bind') {
        if (!me) return fail(res, 401, '请先登录账号'), true;
        if (b.requireBuaa && !buaaRoleForEmail(email)) return fail(res, 400, '请填写 @edu.example.org 北航校内或校友邮箱'), true;
        const other = Q.userByEmail.get(email);
        if (other && other.id !== me.id) return fail(res, 409, '该邮箱已被其他校园账号绑定'), true;
      }
      if (purpose === 'reset') {
        const u = Q.userByEmail.get(email);
        if (!u) return fail(res, 404, '该邮箱尚未绑定任何校园账号'), true;
        if (u.banned) return fail(res, 403, '该账号已被封禁'), true;
        if (u.role === 'admin') {
          recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'email_reset', action: 'admin_email_reset_blocked', target: u.account || u.name, ok: false, detail: 'blocked' });
          if (feishu && feishu.notifySecurityAlert) {
            feishu.notifySecurityAlert({
              kind: 'admin_email_attack',
              title: '🚨 检测到尝试通过邮箱重置管理员密码',
              severity: 'red',
              ip: ipOf(req),
              target: u.account || u.name,
              detail: '已强制阻断管理员账号邮箱重置密码请求',
            });
          }
          return fail(res, 403, '安全策略：管理员账号禁止通过邮箱找回或重置密码，请通过服务器终端处理'), true;
        }
      }
      if (!mailer.isConfigured()) {
        return fail(res, 503, '服务器发信邮箱尚未配置（请联系管理员配置 SMTP 授权码）'), true;
      }
      const cbSt = mailer.getCircuitStatus ? mailer.getCircuitStatus() : { open: false, retryAfter: 0 };
      if (cbSt.open) {
        return json(res, 503, {
          error: `发信通道短暂冷却中（约 ${cbSt.retryAfter} 秒后恢复），认证可先切右侧「截图人工审核」`,
          retryAfter: cbSt.retryAfter,
          fallbackHint: 'screenshot',
        }), true;
      }
      const now = Date.now();
      const prev = Q.getEmailCode.get(email);
      if (prev && now - prev.sent_at < 60000) {
        const waitSec = Math.max(1, Math.ceil((60000 - (now - prev.sent_at)) / 1000));
        return fail(res, 429, `验证码刚发过，请 ${waitSec} 秒后再试`), true;
      }
      if (aliyunCaptcha.isEnabled()) {
        const cap = await aliyunCaptcha.verify(b.captchaVerifyParam, { action: 'email_send', ip: ipOf(req), userId: me ? me.id : 0 });
        if (!cap.ok) return json(res, 400, { error: cap.error || '请先完成安全验证后再发送验证码', captchaRequired: true, captchaFailed: true, verifyCode: cap.verifyCode || '' }), true;
      }
      const quota = acquireEmailSendQuota(ipOf(req), me ? me.id : 0, email);
      if (!quota.ok) {
        if (feishu && feishu.notifySecurityAlert) {
          feishu.notifySecurityAlert({
            kind: 'email_flood',
            title: '⚠️ 邮箱验证码接口触发高频刷信拦截',
            severity: 'orange',
            ip: ipOf(req),
            target: mailer.maskEmail(email),
            detail: '短时间内连续触发验证码发信配额上限（429），请留意是否遭脚本刷验证码',
            minHits: 5,
          });
        }
        return fail(res, 429, '发送验证码过于频繁，请稍后再试'), true;
      }
      const code = String(crypto.randomInt(100000, 1000000));
      Q.putEmailCode.run(email, sha(email + ':' + purpose + ':' + code), purpose, now + 600000, now);
      try {
        await mailer.sendCodeEmail(email, code, purpose);
      } catch (err) {
        Q.delEmailCode.run(email);
        console.error('sendCodeEmail failed:', err.message);
        if (err && err.invalidRecipient) {
          return fail(res, 400, '该邮箱地址不存在或无法投递，请核对后重试'), true;
        }
        // 上游发信失败 / 550 熔断不扣减玩家长周期配额，避免连带触发 10 分钟 429 死锁
        quota.rollback();
        if (err && err.circuitOpen) {
          if (feishu && feishu.notifySecurityAlert) {
            feishu.notifySecurityAlert({
              kind: 'mail_circuit_open',
              title: '🚨 验证码发信通道触发熔断冷却',
              severity: 'red',
              target: mailer.maskEmail(email),
              detail: `上游 SMTP 异常进入 ${err.retryAfter || 120}s 熔断冷却：${String(err.message || '').slice(0, 120)}`,
            });
          }
          return json(res, 503, {
            error: `发信通道短暂拥堵冷却中（约 ${err.retryAfter || 30} 秒后恢复），北航认证可先使用「截图人工审核」`,
            retryAfter: err.retryAfter || 30,
            fallbackHint: 'screenshot',
          }), true;
        }
        return json(res, 502, {
          error: '验证码邮件发送失败，请稍后重试（认证可先使用「截图人工审核」）',
          retryAfter: 8,
          fallbackHint: 'screenshot',
        }), true;
      }
      return json(res, 200, { ok: true, cooldown: 60, isBuaa: !!buaaRoleForEmail(email) }), true;
    }

    // 邮箱验证码登录 / 首次邮箱免密创建账号（若为 @edu.example.org 自动点亮学生/校友认证）
    if (pathname === '/api/email/login' && m === 'POST') {
      if (authLimited(ipOf(req))) return fail(res, 429, '尝试太频繁，请一分钟后再试'), true;
      const b = await readBody(req);
      const email = normalizeEmail(b.email);
      const code = String(b.code || '').trim();
      if (!email) return fail(res, 400, '请输入有效的邮箱地址'), true;
      if (!/^\d{6}$/.test(code)) return fail(res, 400, '请输入 6 位数字验证码'), true;

      const u = Q.userByEmail.get(email);
      const vRole = buaaRoleForEmail(email);
      if (u) {
        if (u.role === 'admin') {
          recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'email_login', action: 'admin_email_login_blocked', target: u.account || u.name, ok: false, detail: 'blocked' });
          if (feishu && feishu.notifySecurityAlert) {
            feishu.notifySecurityAlert({
              kind: 'admin_email_attack',
              title: '🚨 检测到尝试通过邮箱免密登录管理员账号',
              severity: 'red',
              ip: ipOf(req),
              target: u.account || u.name,
              detail: '已强制阻断管理员账号邮箱免密登录尝试',
            });
          }
          return fail(res, 403, '安全策略：管理员账号禁止邮箱免密登录，请使用账号密码登录'), true;
        }
        const chk = checkEmailCodeRecord(email, 'login', code, true);
        if (!chk.ok) return fail(res, 400, chk.err), true;
        if (u.banned) return fail(res, 403, '这个账号已被封禁'), true;
        let autoVerified = false;
        if (vRole && u.vstatus !== 'student' && u.vstatus !== 'alumni') {
          Q.setV.run(vRole, u.id);
          archivePendingVerifByEmail(u.id, vRole);
          autoVerified = true;
        }
        const emailLoginIp = cleanIp(ipOf(req));
        if (emailLoginIp) Q.setUserLastIp.run(emailLoginIp, u.id);
        analytics.recordActiveUser(u.id);
        return json(res, 200, { user: pubUser(u.id), autoVerified, needLegacyReset: !u.legacy_reset_used }, setSession(res, u.id, u.role)), true;
      }

      // 该邮箱首次登录：先校验验证码但不立即销毁，引导玩家补填登录账号完成创建（不再填写自定义昵称）
      const chk = checkEmailCodeRecord(email, 'login', code, false);
      if (!chk.ok) return fail(res, 400, chk.err), true;
      const account = String(b.account ?? '').trim();
      const rawPw = typeof b.password === 'string' ? b.password : '';
      if (!account) {
        return json(res, 200, { needRegister: true, isBuaa: !!vRole }), true;
      }
      const emailRegIp = cleanIp(ipOf(req));
      const emailModMeta = buildIdModMeta(req, { ip: emailRegIp, attemptAccount: account, attemptEmail: email, scene: 'email_register' });
      if (!isValidAccount(account)) return fail(res, 400, ACCOUNT_FORMAT_ERR), true;
      const accHit = checkContent(account, 'id');
      if (accHit) aliyunMod.reportLocalSevereHit(account, 'id', accHit, { subject: '邮箱注册登录账号', userId: 0, userName: '', meta: emailModMeta });
      else if (RESERVED_ACCOUNT.test(account) && aliyunMod.recordOffense) aliyunMod.recordOffense({ scope: 'id', subject: '邮箱注册登录账号', source: 'local', riskLevel: 'medium', labels: ['reserved_word'], labelText: '系统保留词', text: account, userId: 0, userName: '', meta: emailModMeta });
      if (RESERVED_ACCOUNT.test(account) || accHit) return fail(res, 400, accHit ? contentFilter.formatRejectMessage(accHit, '登录账号') : '这个登录账号不能用'), true;
      if (Q.userByAccount.get(account)) return fail(res, 409, '这个登录账号已经有人用了，换一个吧'), true;
      if (rawPw && (rawPw.length < 6 || rawPw.length > 32)) return fail(res, 400, '选填密码需为 6～32 位'), true;
      const emailAccCloud = await moderateText(account, 'id', { subject: '登录账号', skipLocal: true, ignoreLabels: PRIVATE_ACCOUNT_IGNORE_LABELS, userId: 0, userName: '', meta: emailModMeta });
      if (emailAccCloud.blocked) return fail(res, 400, emailAccCloud.error), true;

      const finalPw = rawPw || crypto.randomBytes(16).toString('base64url').slice(0, 16);
      const initV = vRole || 'none';
      const emailRegGid = newGid();
      const emailRegPixelId = newPixelId();
      const internalEmailName = `u_${emailRegGid}`;
      let r;
      try {
        r = Q.addUserWithEmail.run(account, internalEmailName, await hashPw(finalPw), Date.now(), emailRegGid, emailRegPixelId, email, initV);
      } catch (e) {
        return fail(res, 409, '登录账号或邮箱已经被使用了'), true;
      }
      Q.delEmailCode.run(email);
      const id = Number(r.lastInsertRowid);
      if (emailRegIp) Q.setUserRegIp.run(emailRegIp, emailRegIp, id);
      Q.setNameVerified.run(1, Date.now(), 'pixel_code', id);
      const initLang = normalizeLang(b.lang);
      if (initLang) Q.setLang.run(initLang, id);
      analytics.recordActiveUser(id);
      return json(res, 200, { user: pubUser(id), registered: true, autoVerified: !!vRole }, setSession(res, id)), true;
    }

    // 邮箱找回账号 / 重置密码（验证通过后重置为新 6～12 位密码并直接登录返回原登录账号与 ID）
    if (pathname === '/api/email/reset' && m === 'POST') {
      if (authLimited(ipOf(req))) return fail(res, 429, '尝试太频繁，请一分钟后再试'), true;
      const b = await readBody(req);
      const email = normalizeEmail(b.email);
      const code = String(b.code || '').trim();
      const pw = typeof b.password === 'string' ? b.password : String(b.password ?? '');
      if (!email) return fail(res, 400, '请输入有效的邮箱地址'), true;
      if (!/^\d{6}$/.test(code)) return fail(res, 400, '请输入 6 位数字验证码'), true;
      if (pw.length < 6 || pw.length > 12) return fail(res, 400, '新密码需为 6～12 位'), true;

      const u = Q.userByEmail.get(email);
      if (!u) return fail(res, 404, '该邮箱尚未绑定任何校园账号'), true;
      if (u.banned) return fail(res, 403, '该账号已被封禁'), true;
      if (u.role === 'admin') {
        recordAdminAudit({ req, me: { id: u.id, name: u.name, role: 'admin' }, authVia: 'email_reset', action: 'admin_email_reset_blocked', target: u.account || u.name, ok: false, detail: 'blocked' });
        return fail(res, 403, '安全策略：管理员账号禁止通过邮箱重置密码，请通过服务器终端处理'), true;
      }
      const chk = checkEmailCodeRecord(email, 'reset', code, true);
      if (!chk.ok) return fail(res, 400, chk.err), true;

      Q.setPass.run(await hashPw(pw), u.id);
      Q.delUserSessions.run(u.id);
      const resetLoginIp = cleanIp(ipOf(req));
      if (resetLoginIp) Q.setUserLastIp.run(resetLoginIp, u.id);
      const vRole = buaaRoleForEmail(email);
      if (vRole && u.vstatus !== 'student' && u.vstatus !== 'alumni') {
        Q.setV.run(vRole, u.id);
        archivePendingVerifByEmail(u.id, vRole);
      }
      return json(res, 200, { user: pubUser(u.id), needLegacyReset: !u.legacy_reset_used }, setSession(res, u.id)), true;
    }

    // 已登录用户绑定 / 更换邮箱（若绑定 @edu.example.org 邮箱则同步自动点亮学生/校友认证）
    if (pathname === '/api/email/bind' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req);
      const email = normalizeEmail(b.email);
      const code = String(b.code || '').trim();
      if (!email) return fail(res, 400, '请输入有效的邮箱地址'), true;
      if (!/^\d{6}$/.test(code)) return fail(res, 400, '请输入 6 位数字验证码'), true;
      if (b.requireBuaa && !buaaRoleForEmail(email)) return fail(res, 400, '请填写 @edu.example.org 北航校内或校友邮箱'), true;

      const other = Q.userByEmail.get(email);
      if (other && other.id !== me.id) return fail(res, 409, '该邮箱已被其他校园账号绑定'), true;
      const chk = checkEmailCodeRecord(email, 'bind', code, true);
      if (!chk.ok) return fail(res, 400, chk.err), true;

      Q.setEmail.run(email, me.id);
      const cur = Q.userById.get(me.id);
      const vRole = buaaRoleForEmail(email);
      let autoVerified = false;
      if (vRole && cur.vstatus !== 'student' && cur.vstatus !== 'alumni') {
        Q.setV.run(vRole, me.id);
        archivePendingVerifByEmail(me.id, vRole);
        autoVerified = true;
      }
      return json(res, 200, { user: pubUser(me.id), autoVerified }), true;
    }
    if (pathname === '/api/logout' && m === 'POST') {
      const t = cookies(req).cs; if (t) Q.delSession.run(sha(t));
      return json(res, 200, { ok: true }, { 'Set-Cookie': `cs=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${CFG.secureCookie ? '; Secure' : ''}` }), true;
    }

    if (pathname === '/api/skin' && m === 'POST') {  // 保存自己的外观（PNG，64×128：4 列×4 行，每格 16×32）或清除
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 40 * 1024);
      if (b.skin === null) { Q.setSkin.run(null, null, me.id); return json(res, 200, { user: pubUser(me.id) }), true; }
      const d = pngData(b.skin, 64, 128); if (!d) return fail(res, 400, '外观图格式不对（要 64×128 的 PNG）'), true;
      const skinHash = sha(d.url).slice(0, 16);
      Q.setSkin.run(d.url, skinHash, me.id);
      skinCacheSet(skinHash, d.url);
      analytics.recordFeature('ui_avatar_skin', { userId: me.id });
      return json(res, 200, { user: pubUser(me.id) }), true;
    }
    if (pathname === '/api/avatar' && m === 'POST') {  // 学生卡头像（PNG，不超过 200×260），可清除
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 80 * 1024);
      if (b.avatar === null) { Q.setAvatar.run(null, me.id); return json(res, 200, { user: pubUser(me.id) }), true; }
      const d = pngData(b.avatar, 0, 0, 200, 260); if (!d) return fail(res, 400, '头像格式不对（PNG，宽高不超过 200×260）'), true;
      Q.setAvatar.run(d.url, me.id);
      analytics.recordFeature('ui_avatar_skin', { userId: me.id });
      return json(res, 200, { user: pubUser(me.id) }), true;
    }
    if (pathname === '/api/state' && m === 'POST') {  // 保存已登录玩家上次下线位置与相机视角（跨设备云端同步，写聚合 5s 单事务落盘）
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 4 * 1024);
      const st = sanitizePlayerState(b);
      if (!st) return fail(res, 400, '位置或视角数据无效'), true;
      pendingStates.set(me.id, JSON.stringify(st));
      if (pendingStates.size >= 250) flushPendingStates();
      return json(res, 200, { ok: true, lastState: st }), true;
    }
    if (pathname === '/api/lang' && m === 'POST') {  // 保存已登录玩家界面语言偏好（zh / en / fr，跨设备账号同步）
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 1024);
      const lang = normalizeLang(b.lang);
      if (!lang) return fail(res, 400, '不支持的语言选项'), true;
      Q.setLang.run(lang, me.id);
      return json(res, 200, { ok: true, lang, user: pubUser(me.id) }), true;
    }

    // ---- 玩家专属特殊符号像素 ID 修改 / 随机重选（仅允许专属特殊符号，4~8 位，全站唯一） ----
    if (pathname === '/api/profile/pixel-id' && (m === 'POST' || m === 'PUT')) {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 2 * 1024);
      const cur = Q.userById.get(me.id);
      if (!cur) return fail(res, 404, '账号不存在'), true;
      let nextPid = '';
      if (b && b.random) {
        for (let i = 0; i < 8; i++) {
          const cand = newPixelId();
          if (cand !== cur.pixel_id) { nextPid = cand; break; }
        }
        if (!nextPid) nextPid = newPixelId();
      } else {
        const norm = normalizePixelId(b?.pixelId);
        if (!norm.ok) return fail(res, 400, norm.error), true;
        nextPid = norm.value;
        const owner = Q.userByPixelId.get(nextPid);
        if (owner && Number(owner.id) !== Number(me.id)) {
          return fail(res, 409, '该名字已被其他同学占用，请换一个组合或点击随机'), true;
        }
      }
      try {
        Q.setUserPixelId.run(nextPid, me.id);
      } catch {
        return fail(res, 409, '该名字已被其他同学占用，请换一个组合'), true;
      }
      if (hooks.updateUserPixelId) hooks.updateUserPixelId(me.id, nextPid);
      analytics.recordFeature('profile_edit', { userId: me.id });
      return json(res, 200, { ok: true, pixelId: nextPid, user: pubUser(me.id) }), true;
    }

    // ---- 个人主页资料编辑（仅保留性别、规范化学院下拉选择及可选专属像素 ID 修改） ----
    if (pathname === '/api/profile' && (m === 'POST' || m === 'PUT')) {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 8 * 1024);
      const cur = Q.userById.get(me.id);
      if (!cur) return fail(res, 404, '账号不存在'), true;
      const gender = normalizeGender(b.gender);
      const college = cleanText(b.college ?? '', 36).replace(/\n+/g, ' ').trim();
      if (college && !VALID_COLLEGES.has(college)) {
        return fail(res, 400, '请从学院下拉列表中选择所属学院'), true;
      }
      let changedPid = '';
      if (b.pixelId !== undefined && String(b.pixelId).trim() !== '' && String(b.pixelId).trim() !== cur.pixel_id) {
        const norm = normalizePixelId(b.pixelId);
        if (!norm.ok) return fail(res, 400, norm.error), true;
        const owner = Q.userByPixelId.get(norm.value);
        if (owner && Number(owner.id) !== Number(me.id)) {
          return fail(res, 409, '该名字已被其他同学占用，请换一个组合或点击随机'), true;
        }
        changedPid = norm.value;
      }
      Q.setProfileBasic.run(gender, college, me.id);
      if (b.studyTags !== undefined) {
        const nextTags = normalizeStudyTags(b.studyTags);
        Q.setStudyTags.run(JSON.stringify(nextTags), me.id);
        if (hooks.syncUserStudyTags) hooks.syncUserStudyTags(me.id, nextTags);
      }
      if (changedPid) {
        try {
          Q.setUserPixelId.run(changedPid, me.id);
        } catch {
          return fail(res, 409, '该名字已被其他同学占用，请换一个组合或点击随机'), true;
        }
        if (hooks.updateUserPixelId) hooks.updateUserPixelId(me.id, changedPid);
      }
      analytics.recordFeature('profile_edit', { userId: me.id });
      return json(res, 200, { ok: true, user: pubUser(me.id), namePending: false, pendingName: '', nameAutoApproved: false }), true;
    }

    // ---- 玩家撤回待审核的改名申请 ----
    if ((pathname === '/api/profile/name-request/cancel' && m === 'POST') || (pathname === '/api/profile/name-request' && m === 'DELETE')) {
      if (!me) return fail(res, 401, '请先登录'), true;
      Q.cancelPendingNameReqsByUser.run(Date.now(), me.id);
      return json(res, 200, { ok: true, user: pubUser(me.id) }), true;
    }

    // ---- 查看任意同学的个人主页与学生卡（含资料、加入社团、粗粒度在线状态；未登录游客开放公开资料浏览，含防遍历限流与告警） ----
    const upm = /^\/api\/users\/(\d{1,9})\/profile$/.exec(pathname);
    if (upm && m === 'GET') {
      const targetId = Number(upm[1]);
      const guard = checkProfileScrapeGuard(req, me, targetId);
      if (guard.blocked) return fail(res, 429, guard.error), true;
      const target = Q.userById.get(targetId);
      if (!target || target.banned) return fail(res, 404, '找不到该同学的个人主页'), true;
      const viewerId = me ? me.id : 0;
      return json(res, 200, { profile: formatPublicProfile(target, viewerId, { includeClubs: true }) }), true;
    }

    // ---- 好友系统：列表 + 实时在线位置 + 申请 + 搜索 + 增删 ----
    if (pathname === '/api/friends' && m === 'GET') {
      if (!me) return fail(res, 401, '请先登录查看好友列表'), true;
      const friendsRaw = Q.listAcceptedFriends.all(me.id, me.id, me.id);
      const friends = friendsRaw.map((r) => ({
        ...formatPublicProfile(r, me.id, { includeClubs: true, knownRelation: { relation: 'friend', friendId: r.fid } }),
        since: r.since,
      }));
      // 排序优先级：在线(绿) > 不在线(灰)，同状态按最近互动排序；全部好友始终显示
      const presenceRank = (p) => (p?.status === 'online' || p?.online ? 1 : 0);
      friends.sort((a, b) => {
        const ar = presenceRank(a.presence);
        const br = presenceRank(b.presence);
        if (ar !== br) return br - ar;
        return (b.since || 0) - (a.since || 0);
      });
      const incoming = Q.listIncomingReqs.all(me.id).map((r) => ({
        requestId: r.request_id,
        note: r.note || '',
        created: r.created,
        user: formatPublicProfile(r, me.id, { includeClubs: false, knownRelation: { relation: 'incoming', requestId: r.request_id, note: r.note || '' } }),
      }));
      const outgoing = Q.listOutgoingReqs.all(me.id).map((r) => ({
        requestId: r.request_id,
        note: r.note || '',
        created: r.created,
        user: formatPublicProfile(r, me.id, { includeClubs: false, knownRelation: { relation: 'outgoing', requestId: r.request_id } }),
      }));
      const onlineFriendCount = friends.filter((f) => f.presence?.status === 'online' || f.presence?.online).length;
      const xhsPayload = listXhsMeetsPayload(me.id);
      return json(res, 200, {
        friends,
        incoming,
        outgoing,
        remarks: getPrivateFriendRemarksObj(me.id),
        onlineFriendCount,
        aiFriendCount: 0,
        totalFriendCount: friends.length,
        pendingCount: incoming.length,
        xhsMeets: xhsPayload.list,
        unreadXhsCount: xhsPayload.unreadCount,
      }), true;
    }

    // ---- 好友「更多交流 · 小红书合照对暗号」：生成、列表与已读确认 ----
    if (pathname === '/api/friends/xhs-meets' && m === 'GET') {
      if (!me) return fail(res, 401, '请先登录'), true;
      return json(res, 200, listXhsMeetsPayload(me.id)), true;
    }

    if (pathname === '/api/friends/xhs-meet' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后发起更多交流'), true;
      const b = await readBody(req, 4 * 1024);
      const friendId = Number(b.friendId || b.targetUserId || 0);
      if (!Number.isInteger(friendId) || friendId <= 0 || friendId === me.id) {
        return fail(res, 400, '目标好友无效'), true;
      }
      const target = Q.userById.get(friendId);
      if (!target || target.banned) return fail(res, 404, '找不到这位好友'), true;
      const pair = Q.friendPair.get(me.id, friendId, friendId, me.id);
      const isFriend = Boolean(pair && pair.status === 'accepted');
      const isNearbyOnCampus = Boolean(b.nearby && hooks.areUsersNear && hooks.areUsersNear(me.id, friendId, 8.5));
      if (!isFriend && !isNearbyOnCampus) {
        return fail(res, 403, '互为好友或面对面靠近后才能使用更多交流'), true;
      }
      const now = Date.now();
      const lastPair = Q.lastXhsMeetBetween.get(me.id, friendId);
      if (lastPair && now - Number(lastPair.created || 0) < 5000) {
        return fail(res, 429, '操作太快了，请 5 秒后再生成新合照'), true;
      }
      const recentCount = Number(Q.countRecentXhsMeetsBySender.get(me.id, now - 3600 * 1000)?.n || 0);
      if (recentCount >= 30) {
        return fail(res, 429, '一小时内生成合照次数较多，请稍后再试'), true;
      }
      const { landmarkId, poseId, fallbackCaption } = pickXhsMeetScene(lastPair?.landmark_id || '', lastPair?.pose_id || '');
      const { caption, source: captionSource } = await generateXhsSocialCaption(landmarkId, poseId, fallbackCaption);
      const { senderCode, receiverCode } = generateXhsCodePair();
      const ins = Q.addXhsMeet.run(me.id, friendId, landmarkId, poseId, caption, senderCode, receiverCode, now);
      const row = Q.getXhsMeetById.get(Number(ins.lastInsertRowid));
      const senderMeet = formatXhsMeetRow(row, me.id);
      const receiverMeet = formatXhsMeetRow(row, friendId);
      if (hooks.notifyUser && receiverMeet) {
        try {
          hooks.notifyUser(friendId, {
            t: 'xhs_meet',
            meet: receiverMeet,
          });
        } catch {}
      }
      analytics.recordFeature('friend_xhs_meet', { userId: me.id });
      return json(res, 200, { ok: true, meet: senderMeet, captionSource }), true;
    }

    const xhsReadM = /^\/api\/friends\/xhs-meet\/(\d{1,9})\/read$/.exec(pathname);
    if ((xhsReadM || pathname === '/api/friends/xhs-meet/read') && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      let meetId = xhsReadM ? Number(xhsReadM[1]) : 0;
      if (!meetId) {
        const b = await readBody(req, 2 * 1024);
        meetId = Number(b.id || b.meetId || 0);
      }
      if (!Number.isInteger(meetId) || meetId <= 0) return fail(res, 400, '参数无效'), true;
      const row = Q.getXhsMeetById.get(meetId);
      if (!row || (row.sender_id !== me.id && row.receiver_id !== me.id)) {
        return fail(res, 404, '找不到该合照通知'), true;
      }
      if (row.receiver_id === me.id && !Number(row.read_at || 0)) {
        Q.markXhsMeetRead.run(Date.now(), meetId, me.id);
      }
      const unreadCount = Number(Q.countUnreadXhsMeets.get(me.id)?.n || 0);
      return json(res, 200, { ok: true, unreadCount }), true;
    }

    // ---- 好友/本人私密备注（好友需已互加，本人可给自己备注；落盘于服务端 friend_remarks 表，严格仅本人可见） ----
    const frm = /^\/api\/friends\/(\d{1,9})\/remark$/.exec(pathname);
    if (((pathname === '/api/friends/remark' || frm) && (m === 'POST' || m === 'PUT'))) {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 2 * 1024);
      const targetId = frm ? Number(frm[1]) : Number(b.targetUserId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return fail(res, 400, '目标无效'), true;
      }
      if (targetId !== me.id) {
        const pair = Q.friendPair.get(me.id, targetId, targetId, me.id);
        if (!pair || pair.status !== 'accepted') {
          return fail(res, 403, '只有互加好友后才能设置备注名'), true;
        }
      }
      const remark = cleanText(b.remark ?? '', 20).replace(/\n+/g, ' ').trim();
      if (remark) {
        Q.upsertFriendRemark.run(me.id, targetId, remark, Date.now());
      } else {
        Q.delFriendRemark.run(me.id, targetId);
      }
      return json(res, 200, {
        ok: true,
        targetUserId: targetId,
        remark,
        remarks: getPrivateFriendRemarksObj(me.id),
      }), true;
    }

    if (pathname === '/api/friends/search' && m === 'GET') {
      return fail(res, 410, '找同学功能已取消，请在校园内与同学互动后添加好友'), true;
    }

    if (pathname === '/api/friends/request' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后添加好友'), true;
      const frNow = Date.now();
      const frRec = (friendReqRateMap.get(me.id) || []).filter((ts) => frNow - ts < 10 * 60 * 1000);
      if (frRec.length >= 20) {
        friendReqRateMap.set(me.id, frRec);
        return fail(res, 429, '发送好友申请过于频繁，请稍后再试'), true;
      }
      frRec.push(frNow);
      friendReqRateMap.set(me.id, frRec);
      if (friendReqRateMap.size > 2000) friendReqRateMap.clear();
      const b = await readBody(req, 4 * 1024);
      let target = null;
      if (Number(b.targetUserId) > 0) target = Q.userById.get(Number(b.targetUserId));
      else if (b.targetGid) target = Q.userByGid.get(String(b.targetGid).trim());
      if (!target || target.banned) return fail(res, 404, '找不到这位同学'), true;
      if (target.id === me.id) return fail(res, 400, '不能添加自己为好友'), true;

      const note = cleanText(b.note || '', 40).replace(/\n+/g, ' ').trim();
      if (note) {
        const noteMod = await moderateText(note, 'chat', { subject: '验证消息', userId: me.id, userName: me.name });
        if (noteMod.blocked) {
          return failModeration(res, me, {
            category: 'friend_note',
            subject: '好友验证消息',
            modRes: noteMod,
            items: [{ kind: 'text', field: 'note', label: '验证消息', text: note, hash: noteMod.contentHash }],
            fallbackError: '验证消息包含不允许的词语',
          }), true;
        }
      }

      const existing = Q.friendPair.get(me.id, target.id, target.id, me.id);
      const now = Date.now();
      if (existing) {
        if (existing.status === 'accepted') return fail(res, 409, '你们已经是好友啦'), true;
        if (existing.requester_id === me.id) return fail(res, 409, '已发送好友申请，等待对方通过'), true;
        // 对方已向我发起申请 → 直接自动互相通过，并实时通知双方可设置备注！
        Q.acceptFriendReq.run(now, existing.id);
        const targetBrief = {
          id: target.id,
          gid: target.gid || '',
          skin: target.skinh || null,
          avatar: target.avatar || null,
          college: VALID_COLLEGES.has(target.college || '') ? target.college : '',
        };
        const meBrief = {
          id: me.id,
          gid: me.gid || '',
          skin: me.skinh || null,
          avatar: me.avatar || null,
          college: VALID_COLLEGES.has(me.college || '') ? me.college : '',
        };
        if (hooks.notifyUser) {
          try { hooks.notifyUser(target.id, { t: 'friend_accepted', friend: meBrief }); } catch {}
        }
        return json(res, 200, { ok: true, autoAccepted: true, status: 'accepted', friend: targetBrief }), true;
      }

      if (Number(Q.countAcceptedFriends.get(me.id, me.id)?.n || 0) >= 200) {
        return fail(res, 400, '好友数量已达上限（200 人）'), true;
      }
      if (Number(Q.countPendingOutgoing.get(me.id)?.n || 0) >= 50) {
        return fail(res, 400, '待处理好友申请过多，请稍后再试'), true;
      }
      const ins = Q.addFriendReq.run(me.id, target.id, note, now, now);
      analytics.recordFeature('friend_request', { userId: me.id });
      if (hooks.notifyUser) {
        try { hooks.notifyUser(target.id, { t: 'friend_request', fromUserId: me.id, requestId: Number(ins.lastInsertRowid) }); } catch {}
      }
      return json(res, 200, { ok: true, requestId: Number(ins.lastInsertRowid), status: 'pending' }), true;
    }

    if (pathname === '/api/friends/respond' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 4 * 1024);
      const reqId = Number(b.requestId);
      const action = b.action === 'accept' ? 'accept' : (b.action === 'reject' ? 'reject' : '');
      if (!reqId || !action) return fail(res, 400, '参数不对'), true;
      const row = Q.friendById.get(reqId);
      if (!row || row.status !== 'pending' || row.addressee_id !== me.id) {
        return fail(res, 404, '这条好友申请不存在或已处理'), true;
      }
      if (action === 'accept') {
        if (Number(Q.countAcceptedFriends.get(me.id, me.id)?.n || 0) >= 200) {
          return fail(res, 400, '好友数量已达上限（200 人）'), true;
        }
        Q.acceptFriendReq.run(Date.now(), row.id);
        const reqUser = Q.userById.get(row.requester_id);
        const friendBrief = reqUser ? {
          id: reqUser.id,
          gid: reqUser.gid || '',
          skin: reqUser.skinh || null,
          avatar: reqUser.avatar || null,
          college: VALID_COLLEGES.has(reqUser.college || '') ? reqUser.college : '',
        } : { id: row.requester_id };
        const meBrief = {
          id: me.id,
          gid: me.gid || '',
          skin: me.skinh || null,
          avatar: me.avatar || null,
          college: VALID_COLLEGES.has(me.college || '') ? me.college : '',
        };
        if (hooks.notifyUser) {
          try { hooks.notifyUser(row.requester_id, { t: 'friend_accepted', friend: meBrief }); } catch {}
        }
        return json(res, 200, { ok: true, status: 'accepted', friend: friendBrief }), true;
      }
      Q.delFriendById.run(row.id);
      return json(res, 200, { ok: true, status: 'rejected' }), true;
    }

    const fdm = /^\/api\/friends\/(\d{1,9})$/.exec(pathname);
    if ((fdm && m === 'DELETE') || (pathname === '/api/friends/remove' && m === 'POST')) {
      if (!me) return fail(res, 401, '请先登录'), true;
      let targetId = fdm ? Number(fdm[1]) : 0;
      if (!targetId) {
        const b = await readBody(req, 2 * 1024);
        targetId = Number(b.targetUserId) || 0;
      }
      if (!targetId || targetId === me.id) return fail(res, 400, '目标用户无效'), true;
      Q.delFriendPair.run(me.id, targetId, targetId, me.id);
      Q.delFriendRemarksPair.run(me.id, targetId, targetId, me.id);
      return json(res, 200, { ok: true, remarks: getPrivateFriendRemarksObj(me.id) }), true;
    }
    if (pathname === '/api/verify' && m === 'POST') {  // 上传校园网个人信息主页截图，等人工审核；实名材料永久加密留存于受保护目录，绝不删除且仅管理员可见
      if (!me) return fail(res, 401, '请先登录'), true;
      const cur = Q.userById.get(me.id); if (cur.vstatus === 'student' || cur.vstatus === 'alumni') return fail(res, 400, '已经通过认证了'), true;
      const b = await readBody(req, 2.5 * 1024 * 1024);
      const dec = decodeVerifDataUrl(b.image);
      if (!dec.ok) return fail(res, 400, dec.error), true;
      const now = Date.now();
      const fname = saveVerifImageFile(me.id, dec.ext, dec.buf, now);
      Q.supersedePendingVerifRecords.run(now, me.id);
      Q.addVerifRecord.run(me.id, fname, now);
      Q.setV.run('pending', me.id);
      analytics.recordFeature('auth_verify', { userId: me.id });
      feishu.notifyVerifyRequest({ userId: me.id, name: cur.name, gid: cur.gid, created: now });
      return json(res, 200, { user: pubUser(me.id) }), true;
    }
    if (pathname === '/api/admin/verifs' && m === 'GET') {  // 管理员：待审核列表（返回受保护图片路径，原图永久留存）
      if (checkAdminRateLimit(req).limited) return fail(res, 429, '后台请求过于频繁，请稍后再试'), true;
      if (!me || me.role !== 'admin') {
        checkAdminRateLimit(req, { isFailure: true });
        recordAdminAudit({ req, me, action: 'admin_verifs_denied', ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        return fail(res, 403, '只有管理员能看'), true;
      }
      recordAdminAudit({ req, me, action: 'admin_verifs_list', ok: true });
      const list = listPendingVerifSummary().map((r) => ({
        id: r.id,
        name: r.name,
        gid: r.gid,
        img: `/api/admin/verif-media/${r.id}`,
        created: r.created,
      }));
      return json(res, 200, { list }), true;
    }
    const adminVerifMediaM = /^\/api\/admin\/verif-media\/(\d{1,9})$/.exec(pathname);
    if (adminVerifMediaM && m === 'GET') {
      if (checkAdminRateLimit(req).limited) return fail(res, 429, '后台请求过于频繁，请稍后再试'), true;
      if (!me || me.role !== 'admin') {
        checkAdminRateLimit(req, { isFailure: true });
        recordAdminAudit({ req, me, action: 'admin_verif_media_denied', target: adminVerifMediaM[1], ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        return fail(res, 403, '只有管理员能查看实名材料'), true;
      }
      recordAdminAudit({ req, me, action: 'admin_verif_media_view', target: adminVerifMediaM[1], ok: true });
      const media = readVerifRecordMedia(Number(adminVerifMediaM[1]));
      if (!media) return fail(res, 404, '认证材料不存在'), true;
      res.writeHead(200, {
        'Content-Type': media.mime,
        'Content-Length': media.buf.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(media.buf);
      return true;
    }
    if (pathname === '/api/admin/verify' && m === 'POST') {  // 管理员：通过(student|alumni)或驳回(reject)；实名材料永久留存不删除
      if (checkAdminRateLimit(req).limited) return fail(res, 429, '后台请求过于频繁，请稍后再试'), true;
      if (!me || me.role !== 'admin') {
        checkAdminRateLimit(req, { isFailure: true });
        recordAdminAudit({ req, me, action: 'admin_verify_denied', ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        return fail(res, 403, '只有管理员能审核'), true;
      }
      const b = await readBody(req);
      const r = decideVerifRecord(b.name, b.result, me.name || '管理员');
      recordAdminAudit({ req, me, action: 'admin_verify_decide', target: String(b.name || ''), ok: !!r.ok, detail: String(b.result || '') });
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true }), true;
    }
    if (pathname === '/api/admin/user/reset-name' && m === 'POST') {  // 管理员：重置违规玩家 ID（昵称）并实时广播在线头顶名牌
      if (checkAdminRateLimit(req).limited) return fail(res, 429, '后台请求过于频繁，请稍后再试'), true;
      if (!me || me.role !== 'admin') {
        checkAdminRateLimit(req, { isFailure: true });
        recordAdminAudit({ req, me, action: 'admin_reset_name_denied', ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        return fail(res, 403, '只有管理员能重置玩家 ID'), true;
      }
      const b = await readBody(req, 4 * 1024);
      const r = adminResetUserName(b.userId, b.name, me.name || '管理员');
      recordAdminAudit({ req, me, action: 'admin_reset_name', target: String(b.userId || ''), ok: !!r.ok, detail: r.ok ? `${r.oldName}->${r.name}` : (r.error || '') });
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, r), true;
    }

    // ---- 被拦内容主动申请人工审核（支持社团徽章/名称/简介/机器人/ID/资料等全站内容） ----
    if (pathname === '/api/moderation/appeal' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录'), true;
      const b = await readBody(req, 8 * 1024);
      const token = String(b.appealToken || '').trim();
      const rec = token ? pendingAppealTokens.get(token) : null;
      const now = Date.now();
      if (!rec || rec.exp <= now || rec.userId !== me.id) {
        if (rec && rec.exp <= now) pendingAppealTokens.delete(token);
        return fail(res, 400, '审核凭证已过期，请重新点击保存后再申请人工审核'), true;
      }
      const win = (appealSubmitWindow.get(me.id) || []).filter((t) => now - t < 10 * 60 * 1000);
      if (win.length >= 6) {
        return fail(res, 429, '提交人工审核过于频繁，请稍后再试'), true;
      }
      const userReason = cleanText(b.userReason || '', 140).replace(/\n+/g, ' ').trim();
      const created = aliyunMod.createAppeal({
        userId: me.id,
        userName: me.name || rec.userName || '',
        category: rec.category,
        subject: rec.subject,
        riskSource: rec.riskSource,
        riskLabel: rec.riskLabel,
        errorMsg: rec.errorMsg,
        userReason,
        items: rec.items,
        applyAction: rec.applyAction,
      });
      if (!created.ok) return fail(res, 400, created.error || '提交人工审核失败'), true;
      pendingAppealTokens.delete(token);
      win.push(now);
      appealSubmitWindow.set(me.id, win);
      if (appealSubmitWindow.size > 1000) appealSubmitWindow.clear();
      if (!created.duplicate && feishu && feishu.notifyModAppeal) {
        const curU = Q.userById.get(me.id);
        feishu.notifyModAppeal({
          id: created.id,
          userId: me.id,
          userName: me.name || rec.userName || '',
          gid: curU?.gid || '',
          category: rec.category,
          subject: rec.subject,
          riskLabel: rec.riskLabel,
          userReason,
          hasImage: rec.items.some((x) => x.kind === 'image'),
          preview: rec.items.map((x) => (x.kind === 'image' ? '[图片]' : x.text)).filter(Boolean).join(' / ').slice(0, 90),
        });
      }
      return json(res, 200, { ok: true, id: created.id, duplicate: !!created.duplicate }), true;
    }
    if (pathname === '/api/moderation/appeals/mine' && m === 'GET') {
      if (!me) return fail(res, 401, '请先登录'), true;
      return json(res, 200, { list: aliyunMod.listUserAppeals(me.id, 30) }), true;
    }

    return fail(res, 404, '没有这个接口'), true;
  } catch (e) {
    if (e.code === 413 || e.code === 400) return fail(res, e.code, e.message), true;
    console.error('api error', e);
    return fail(res, 500, '服务器出错了'), true;
  }
}

const friendReqRateMap = new Map(); // userId -> ts[]（防好友申请骚扰轰炸）
const profileBurstUserMap = new Map(); // userId -> ts[]（1分钟高频查主页限流）
const profileBurstIpMap = new Map();   // ip -> ts[]（兼容校园网 NAT 的 1分钟兜底限流）
const profileUniqueUserMap = new Map(); // userId -> { t0, ids: Set<number>, alerted }（10分钟防顺序遍历脱库）
const profileUniqueIpMap = new Map();   // ip -> { t0, ids: Set<number>, alerted }
const friendSearchUserMap = new Map(); // userId -> ts[]（1分钟防搜索字典枚举）
const friendSearchIpMap = new Map();   // ip -> ts[]

function checkProfileScrapeGuard(req, me, targetId) {
  if (me && (me.role === 'admin' || Number(targetId) === Number(me.id))) return { blocked: false };
  const now = Date.now();
  const ip = ipOf(req) || 'unknown';
  const actorKey = me ? Number(me.id) : `g:${ip}`;
  const actorBurstCap = me ? 20 : 25;
  const actorUniqueCap = me ? 35 : 45;
  const actorLabel = me ? `${me.name || ''} (uid:${me.id})` : `访客 (${ip})`;

  // 1) 单账号/访客 1 分钟限 20~25 次；单 IP（兼容校园网多人同出口）1 分钟限 120 次
  const uBurst = (profileBurstUserMap.get(actorKey) || []).filter((ts) => now - ts < 60 * 1000);
  if (uBurst.length >= actorBurstCap) {
    profileBurstUserMap.set(actorKey, uBurst);
    return { blocked: true, error: '查看同学主页过于频繁，请稍后再试' };
  }
  uBurst.push(now);
  profileBurstUserMap.set(actorKey, uBurst);
  if (profileBurstUserMap.size > 4000) profileBurstUserMap.clear();

  const iBurst = (profileBurstIpMap.get(ip) || []).filter((ts) => now - ts < 60 * 1000);
  if (iBurst.length >= 120) {
    profileBurstIpMap.set(ip, iBurst);
    return { blocked: true, error: '当前网络查看主页过于频繁，请稍后再试' };
  }
  iBurst.push(now);
  profileBurstIpMap.set(ip, iBurst);
  if (profileBurstIpMap.size > 4000) profileBurstIpMap.clear();

  // 2) 10 分钟防顺序遍历：单账号/访客查超过 35~45 个不同 ID 或单 IP 查超过 250 个不同 ID 立即熔断并推飞书安全红卡
  let uRec = profileUniqueUserMap.get(actorKey);
  if (!uRec || now - uRec.t0 > 10 * 60 * 1000) {
    uRec = { t0: now, ids: new Set(), alerted: false };
    profileUniqueUserMap.set(actorKey, uRec);
  }
  uRec.ids.add(Number(targetId));
  if (profileUniqueUserMap.size > 4000) profileUniqueUserMap.clear();
  if (uRec.ids.size > actorUniqueCap) {
    if (!uRec.alerted && feishu && feishu.notifySecurityAlert) {
      uRec.alerted = true;
      feishu.notifySecurityAlert({
        kind: 'profile_scrape',
        title: me ? '主页防遍历拦截（单账号高频枚举）' : '主页防遍历拦截（访客高频枚举）',
        severity: 'high',
        ip,
        actor: actorLabel,
        summary: `10 分钟内查询超过 ${actorUniqueCap} 个不同用户主页，已自动拦截 429`,
        detail: `targetId=${targetId}, uniqueCount=${uRec.ids.size}`,
      });
    }
    return { blocked: true, error: '触发主页防遍历保护，请 10 分钟后再试' };
  }

  let iRec = profileUniqueIpMap.get(ip);
  if (!iRec || now - iRec.t0 > 10 * 60 * 1000) {
    iRec = { t0: now, ids: new Set(), alerted: false };
    profileUniqueIpMap.set(ip, iRec);
  }
  iRec.ids.add(Number(targetId));
  if (profileUniqueIpMap.size > 4000) profileUniqueIpMap.clear();
  if (iRec.ids.size > 250) {
    if (!iRec.alerted && feishu && feishu.notifySecurityAlert) {
      iRec.alerted = true;
      feishu.notifySecurityAlert({
        kind: 'profile_scrape',
        title: '主页防遍历拦截（同 IP 多号枚举）',
        severity: 'high',
        ip,
        actor: actorLabel,
        summary: `同 IP 10 分钟内查询超过 250 个不同用户主页，已自动拦截 429`,
        detail: `targetId=${targetId}, uniqueCount=${iRec.ids.size}`,
      });
    }
    return { blocked: true, error: '触发网络主页防遍历保护，请 10 分钟后再试' };
  }
  return { blocked: false };
}

function checkFriendSearchRateLimit(req, me) {
  if (me && me.role === 'admin') return false;
  const now = Date.now();
  const ip = ipOf(req) || 'unknown';
  const actorKey = me ? Number(me.id) : `g:${ip}`;
  const uList = (friendSearchUserMap.get(actorKey) || []).filter((ts) => now - ts < 60 * 1000);
  if (uList.length >= 30) { friendSearchUserMap.set(actorKey, uList); return true; }
  uList.push(now);
  friendSearchUserMap.set(actorKey, uList);
  if (friendSearchUserMap.size > 4000) friendSearchUserMap.clear();

  const iList = (friendSearchIpMap.get(ip) || []).filter((ts) => now - ts < 60 * 1000);
  if (iList.length >= 180) { friendSearchIpMap.set(ip, iList); return true; }
  iList.push(now);
  friendSearchIpMap.set(ip, iList);
  if (friendSearchIpMap.size > 4000) friendSearchIpMap.clear();
  return false;
}
const getUserVStatus = (id) => { const r = Q.userById.get(id); return r ? (r.vstatus || 'none') : 'none'; };
const skinOf = id => { const r = Q.userById.get(id); return r ? r.skinh : null; };
const findUserByTarget = (raw) => {
  const q = String(raw == null ? '' : raw).trim();
  if (!q || q.length > 32) return null;
  const byName = Q.userByName.get(q);
  if (byName && !byName.banned) return { id: byName.id, name: byName.name, gid: byName.gid || '' };
  if (/^\d{4,12}$/.test(q)) {
    const byGid = Q.userByGid.get(q);
    if (byGid && !byGid.banned) return { id: byGid.id, name: byGid.name, gid: byGid.gid || '' };
  }
  return null;
};
module.exports = { handle, userOf, getUserVStatus, getUserMuteInfo, skinOf, findUserByTarget, canJoinVcRoom, say, sayAsync, badWord, checkContent, moderateText, moderateFields, moderateImage, moderateLlmQuery, moderateLlmResponse, aliyunMod, aliyunCaptcha, hooks, CFG, db, analytics, flushPendingStates, recordSecurityEvent };

if (require.main === module) {
  const [, , cmd, name] = process.argv;
  if (cmd === 'admin' && name) {
    const ch = Q.setRole.run('admin', name, name).changes;
    if (ch) recordAdminAudit({ action: 'cli_promote_admin', target: name, ok: true });
    console.log(ch ? '已设为管理员：' + name : '没有这个用户：' + name);
  }
  else if (cmd === 'demote' && name) {
    const u = Q.userByAccount.get(name) || Q.userByName.get(name);
    if (!u) console.log('没有这个用户：' + name);
    else {
      db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(u.id);
      Q.delUserSessions.run(u.id);
      recordAdminAudit({ action: 'cli_demote_admin', target: u.account || u.name, ok: true });
      console.log('已撤销管理员并清理会话：' + (u.account || u.name));
    }
  }
  else if (cmd === 'create-admin' && name && process.argv[4] && process.argv[5]) {
    const acc = String(name).trim(), disp = String(process.argv[4]).trim(), pw = String(process.argv[5]);
    if (!isValidAccount(acc)) { console.error(ACCOUNT_FORMAT_ERR); process.exit(1); }
    if (!NAME_RE.test(disp)) { console.error('昵称需为 2~12 位合法字符'); process.exit(1); }
    if (!isStrongAdminPassword(pw)) { console.error('管理员密码强度不足：须 12~64 位且包含大小写字母/数字/符号中至少 3 类'); process.exit(1); }
    hashPw(pw).then((h) => {
      const r = db.prepare("INSERT INTO users(account, name, pass, role, banned, created, gid, vstatus, legacy_reset_used) VALUES(?, ?, ?, 'admin', 0, ?, ?, 'student', 1)")
        .run(acc, disp, h, Date.now(), newGid());
      recordAdminAudit({ action: 'cli_create_admin', target: acc, ok: true, detail: `uid=${r.lastInsertRowid}` });
      console.log(`已创建独立管理员账号：account=${acc}, name=${disp}, uid=${r.lastInsertRowid}`);
    }).catch((e) => { console.error('创建失败：' + e.message); process.exit(1); });
  }
  else if (cmd === 'set-admin-pass' && name && process.argv[4]) {
    const u = Q.userByAccount.get(name) || Q.userByName.get(name);
    const pw = String(process.argv[4]);
    if (!u) { console.error('没有这个用户：' + name); process.exit(1); }
    if (!isStrongAdminPassword(pw)) { console.error('管理员密码强度不足：须 12~64 位且包含大小写字母/数字/符号中至少 3 类'); process.exit(1); }
    hashPw(pw).then((h) => {
      Q.setPass.run(h, u.id);
      Q.delUserSessions.run(u.id);
      recordAdminAudit({ action: 'cli_set_admin_pass', target: u.account || u.name, ok: true });
      console.log('已更新强密码并清空旧会话：' + (u.account || u.name));
    }).catch((e) => { console.error('更新失败：' + e.message); process.exit(1); });
  }
  else if (cmd === 'revoke-admin-tokens') {
    const ver = feishu.revokeAllTokens ? feishu.revokeAllTokens() : 0;
    recordAdminAudit({ action: 'cli_revoke_admin_tokens', target: 'all', ok: true, detail: `ver=${ver}` });
    console.log('已一键吊销全部历史飞书直链 Token，新版本号：' + ver);
  }
  else if (cmd === 'ban' && name) console.log(Q.setBanned.run(1, name, name).changes ? '已封禁：' + name : '没有这个用户：' + name);
  else if (cmd === 'unban' && name) console.log(Q.setBanned.run(0, name, name).changes ? '已解封：' + name : '没有这个用户：' + name);
  else if (cmd === 'rename' && name) {
    const u = Q.userByName.get(name) || Q.userByAccount.get(name) || (/^\d{4,12}$/.test(name) ? Q.userByGid.get(name) : null);
    if (!u) console.log('没有这个用户：' + name);
    else {
      const r = adminResetUserName(u.id, process.argv[4] || '');
      console.log(r.ok ? `已重置 ID：${r.oldName} → ${r.name} (UID=${r.id}, GID=${r.gid})` : `重置失败：${r.error}`);
    }
  }
  else if (cmd === 'corridor-del' && name) {
    const u = (/^\d+$/.test(name) ? Q.userById.get(Number(name)) : null) || Q.userByAccount.get(name) || Q.userByName.get(name) || (/^\d{4,12}$/.test(name) ? Q.userByGid.get(name) : null);
    if (!u) console.log('没有这个用户：' + name);
    else {
      const diff = process.argv[4] || 'all';
      const r = adminDeleteCorridorScore(u.id, diff);
      if (r.ok) recordAdminAudit({ action: 'cli_corridor_delete_score', target: `${u.id}:${diff}`, ok: true, detail: `deleted=${r.deleted}` });
      console.log(r.ok ? `已清理「${r.name}」(UID=${r.userId}) 走廊成绩 [${r.difficulty}]：删除 ${r.deleted} 条` : `清理失败：${r.error}`);
    }
  }
  else if (cmd === 'backup' && name) { db.exec("VACUUM INTO '" + name.replace(/'/g, "''") + "'"); console.log('已备份到 ' + name); }  // 运行中也能安全备份
  else if (cmd === 'feishu-ping') {
    feishu.sendWebhookCard({
      title: '🔔 CampusSuite · 飞书纯通知机器人已就绪',
      template: 'turquoise',
      fields: [{ content: '后续以下后台待办将自动推送提醒到本群（仅通知不含免密外链）：\n1. 📌 **校园活动投稿**\n2. 🎓 **北航在校生/校友身份认证**\n3. 🚨 **违规举报 / 高危词告警**\n4. 🐛 **BUG / 建议反馈与素材投稿**' }],
      note: '请登录 CampusSuite 管理员账号，从游戏内进入后台处理。',
    }).then((r) => { console.log('FEISHU_PING:', JSON.stringify(r)); process.exit(r.ok ? 0 : 1); });
  }
  else console.log('用法：node tools/api.js create-admin <账号> <昵称> <12+位强密码> | set-admin-pass <账号> <强密码> | admin|demote|ban|unban <账号> | revoke-admin-tokens | backup <路径> | feishu-ping');
}
