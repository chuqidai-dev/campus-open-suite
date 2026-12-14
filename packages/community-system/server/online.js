// 联机原型（服务器端）：无第三方依赖的 WebSocket + 按区域（AOI）只把附近的人发给你。
// 协议（JSON 文本帧，越短越好）：
//   客户端 → {t:'hi', x, y, f}   进入（名字由服务器按登录账号决定，没登录就是「访客」）     {t:'mv', x, y, f}  位置变化     {t:'hb'}  心跳
//   服务器 → {t:'w', id, c, n}  欢迎（自己的编号、总人数、名字）
//   客户端 → {t:'say', s:文字}   说话（需登录）   服务器 → {t:'b', id, s}  附近有人说话（头顶气泡）   {t:'e', m}  提示
//            {t:'s', u:[[id,x,y,f]...], n:{id:名字}, g:[离开视野的id]}  只含有变化的人
//            {t:'n', c}  总在线人数
// x、y 是格子坐标（整数）；f 是朝向 0下 1右 2上 3左。位置由客户端上报，服务器只做范围和频率检查（原型阶段不防作弊）。
const crypto = require('crypto');
const { createPatrolManager } = require('../../minigames-system/patrol-qte/server/patrol-logic');
const { generateRandomPixelId, normalizePixelId } = require('./pixel-id');
let patrol = null;
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? +process.env[k] : d);
const CFG = {
  path: '/__online',
  tickMs: env('ONLINE_TICK_MS', 150),          // 每秒广播 ~6.7 次（前端平滑插值，显著降低高并发单核 CPU）
  cell: 16,                                    // 区域网格边长（格）
  radius: env('ONLINE_RADIUS', 40),            // 视野半径（格），约等于缩小时一屏
  maxNear: env('ONLINE_MAX_NEAR', 60),         // 每人最多看到多少个别人（人多时取最近的）
  maxClients: env('ONLINE_MAX_CLIENTS', 3000),
  maxPerIp: env('ONLINE_MAX_PER_IP', 20),
  trustProxy: process.env.ONLINE_TRUST_PROXY === '1',  // 放在反向代理后面时，用 X-Forwarded-For 取真实 IP
  maxMsgPerSec: 20,
  maxPayload: 512,
  idleMs: 180000,
  maxBuffered: 256 * 1024,                     // 发送积压超过这个就断开（网太慢的客户端不能拖垮服务器）
  maxCoord: 4000,
};
const clients = new Set(), grid = new Map(), perIp = new Map(), vcRooms = new Map();
// 校园卫士执勤车原地停放表（下车后原地停留 60s，联机同校区可见，仅本人可骑走，60s 到期/本人骑走/违纪清零/断线自动回收）
const parkedPatrolBikes = new Map(); // ownerClientId -> { id, ownerName, campus, x, y, z, yaw, expiresAt }
const PATROL_PARK_TTL_MS = 60 * 1000;

// 学院路冬季雪人持久化与联机同步（每人最多 5 个，第 6 个顶掉第 1 个；全场存活 3 分钟）
const SNOWMAN_MAX_PER_USER = 5;
const SNOWMAN_TTL_MS = 3 * 60 * 1000;
const SNOWMAN_GLOBAL_CAP = 300;
// 打雪仗服务端权威数值（30 秒搓 1 个雪球、最多带 3 个；5 格血、30 秒回 1 格；归 0 触发同款昏倒、起身满血 + 10 秒防连续击倒护盾）
const SNOWBALL_MAX_CARRY = 3;
const SNOWBALL_CRAFT_CD_MS = 30 * 1000;
const SNOW_HP_MAX = 5;
const SNOW_HP_REGEN_MS = 30 * 1000;
const SNOW_KO_SHIELD_MS = 10 * 1000;
const SNOW_SHOVEL_CD_MS = 5 * 60 * 1000; // 铲雪人冷却 5 分钟
const SNOW_SHOVEL_REWARD_ENABLED = false; // 已取消铲雪人起飞能量奖励
const snowShovelCdByKey = new Map(); // owner/vid key -> untilTs
const snowInventoryByKey = new Map(); // owner/vid key -> { balls, nextCraftAt, updatedAt }
function getSnowShovelKey(c) {
  if (c.user && c.user.id > 0) return `u:${c.user.id}`;
  if (c.vid) return `v:${c.vid}`;
  return `g:${c.id}`;
}
function isPersistentSnowOwnerKey(key) {
  return typeof key === 'string' && (key.startsWith('u:') || key.startsWith('v:'));
}
function getSnowShovelCdUntil(c) {
  return snowShovelCdByKey.get(getSnowShovelKey(c)) || 0;
}
function setSnowShovelCdUntil(c, untilTs, now = Date.now()) {
  if (snowShovelCdByKey.size > 2000) {
    for (const [k, ts] of snowShovelCdByKey) if (ts <= now) snowShovelCdByKey.delete(k);
    if (snowShovelCdByKey.size > 2500) snowShovelCdByKey.clear();
  }
  snowShovelCdByKey.set(getSnowShovelKey(c), untilTs);
}
const snowmenStore = new Map(); // id -> { id, campus, ownerKey, ownerName, x, y, z, yaw, variant, createdAt, expiresAt }
let snowStmtInsert = null;
let snowStmtUpdateVariant = null;
let snowStmtDelete = null;
let snowStmtPrune = null;
let snowInvStmtGet = null;
let snowInvStmtUpsert = null;
let lastSnowSweepAt = 0;

// 学院路一级可开车主干道（与前端 demo3d/campus-snow.js 共享同一套世界坐标矩形）
const PRIMARY_DRIVABLE_ROADS = [
  { minX: -163, maxX: 506, minZ: -645, maxZ: -623 },     // 北四环中路
  { minX: -156, maxX: 496, minZ: -491, maxZ: -477 },     // 校园北路
  { minX: -156, maxX: 118, minZ: -341.2, maxZ: -332.5 }, // 校园中路西段
  { minX: 260, maxX: 496, minZ: -345, maxZ: -331 },      // 校园中路东段
  { minX: -156, maxX: 496, minZ: -123.5, maxZ: -108.5 }, // 校园南路（含东门与南路连接段）
  { minX: -163, maxX: 506, minZ: 94.5, maxZ: 105.5 },    // 南边界路
  { minX: -163, maxX: -149, minZ: -645, maxZ: 105 },     // 校园西路
  { minX: 104.5, maxX: 119.5, minZ: -634, maxZ: 105 },   // 校园东路（含东路南延段）
  { minX: 259.5, maxX: 272.5, minZ: -116, maxZ: 105 },   // 科技园路
  { minX: 486, maxX: 506, minZ: -645, maxZ: 105 },       // 学院路
];

function isOnPrimaryDrivableRoad(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz) || wx > 1050) return false;
  for (let i = 0; i < PRIMARY_DRIVABLE_ROADS.length; i++) {
    const r = PRIMARY_DRIVABLE_ROADS[i];
    if (wx >= r.minX && wx <= r.maxX && wz >= r.minZ && wz <= r.maxZ) return true;
  }
  return false;
}

// 雪人装扮 5-bit 位掩码：bit0 眼镜 | bit1 红围巾 | bit2 蓝围巾 | bit3 礼帽 | bit4 毛线帽
function sanitizeSnowmanMask(raw) {
  let mask = Math.floor(Number(raw) || 0) & 31;
  if ((mask & 2) && (mask & 4)) mask &= ~4;
  if ((mask & 8) && (mask & 16)) mask &= ~16;
  return mask;
}

function initSnowmenStore(db) {
  if (!db) return;
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS campus_snowmen(
      id TEXT PRIMARY KEY,
      campus TEXT NOT NULL DEFAULT 'xueyuanlu',
      owner_key TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      z REAL NOT NULL,
      yaw REAL NOT NULL DEFAULT 0,
      variant INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_campus_snowmen_exp ON campus_snowmen(expires_at)');
    snowStmtInsert = db.prepare(`INSERT OR REPLACE INTO campus_snowmen(id, campus, owner_key, owner_name, x, y, z, yaw, variant, created_at, expires_at)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    snowStmtUpdateVariant = db.prepare('UPDATE campus_snowmen SET variant = ? WHERE id = ?');
    snowStmtDelete = db.prepare('DELETE FROM campus_snowmen WHERE id = ?');
    snowStmtPrune = db.prepare('DELETE FROM campus_snowmen WHERE expires_at <= ?');
    // 搓好的雪球持久化表：不使用永久保留，避免断线重连/切后台/刷新/重启后雪球莫名消失
    db.exec(`CREATE TABLE IF NOT EXISTS campus_snow_inventory(
      owner_key TEXT PRIMARY KEY,
      balls INTEGER NOT NULL DEFAULT 0,
      next_craft_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`);
    snowInvStmtGet = db.prepare('SELECT balls, next_craft_at, updated_at FROM campus_snow_inventory WHERE owner_key = ?');
    snowInvStmtUpsert = db.prepare(`INSERT OR REPLACE INTO campus_snow_inventory(owner_key, balls, next_craft_at, updated_at)
      VALUES(?, ?, ?, ?)`);
    snowInventoryByKey.clear();
    const now = Date.now();
    snowStmtPrune.run(now);
    const rows = db.prepare('SELECT id, campus, owner_key, owner_name, x, y, z, yaw, variant, created_at, expires_at FROM campus_snowmen WHERE expires_at > ? ORDER BY created_at ASC LIMIT ?').all(now, SNOWMAN_GLOBAL_CAP);
    snowmenStore.clear();
    for (const r of rows) {
      snowmenStore.set(String(r.id), {
        id: String(r.id),
        campus: String(r.campus || 'xueyuanlu'),
        ownerKey: String(r.owner_key || 'guest'),
        ownerName: '',
        x: Number(r.x) || 0,
        y: Number(r.y) || 0.08,
        z: Number(r.z) || 0,
        yaw: Number(r.yaw) || 0,
        variant: sanitizeSnowmanMask(r.variant),
        createdAt: Number(r.created_at) || now,
        expiresAt: Math.min(Number(r.expires_at) || (now + SNOWMAN_TTL_MS), now + SNOWMAN_TTL_MS),
      });
    }
  } catch (e) {
    console.warn('[online] initSnowmenStore warning:', e?.message || e);
  }
}

function broadcastSnowPacket(campus, pkt) {
  const buf = encodeFrame(pkt);
  const camp = campus || 'xueyuanlu';
  for (const o of clients) {
    if (!o.dead && o.ready && (o.campus || 'xueyuanlu') === camp) {
      sendRaw(o, buf);
    }
  }
}

function removeSnowmanById(id, broadcast = true) {
  const rec = snowmenStore.get(id);
  if (!rec) return;
  snowmenStore.delete(id);
  try { if (snowStmtDelete) snowStmtDelete.run(id); } catch {}
  if (broadcast) {
    broadcastSnowPacket(rec.campus || 'xueyuanlu', { t: 'snow', k: 'man_rm', id });
  }
}

function sweepExpiredSnowmen(now = Date.now(), broadcast = true) {
  for (const [id, rec] of [...snowmenStore.entries()]) {
    if (now >= rec.expiresAt) {
      removeSnowmanById(id, broadcast);
    }
  }
  try { if (snowStmtPrune) snowStmtPrune.run(now); } catch {}
}

function listActiveSnowmen(campus = 'xueyuanlu', now = Date.now()) {
  const out = [];
  const camp = campus || 'xueyuanlu';
  for (const [id, rec] of [...snowmenStore.entries()]) {
    if (now >= rec.expiresAt) {
      removeSnowmanById(id, false);
      continue;
    }
    if ((rec.campus || 'xueyuanlu') === camp) {
      out.push({
        id: rec.id,
        ownerKey: rec.ownerKey,
        ownerName: rec.ownerName,
        x: rec.x,
        y: rec.y,
        z: rec.z,
        yaw: rec.yaw,
        variant: rec.variant,
        createdAt: rec.createdAt,
        expiresAt: rec.expiresAt,
      });
    }
  }
  return out;
}

function addOnlineSnowman(c, m, now = Date.now()) {
  const camp = normalizeCampusId(c.campus);
  if (camp !== 'xueyuanlu') return;
  const x = Number(m.x);
  const y = Number(m.y);
  const z = Number(m.z);
  const yaw = Number(m.yaw) || 0;
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < -350 || x > 1020 || z < -850 || z > 350) return;
  const safeY = Number.isFinite(y) ? Math.max(-10, Math.min(40, +y.toFixed(2))) : 0.08;
  const variant = sanitizeSnowmanMask(m.v ?? m.variant ?? 0);
  const ownerKey = (c.user && c.user.id > 0) ? `u:${c.user.id}` : `g:${c.id}`;
  const ownerName = '';
  const rawId = typeof m.id === 'string' && /^[a-zA-Z0-9_:-]{4,64}$/.test(m.id) ? m.id : '';
  const id = rawId || `sm_${ownerKey}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const expiresAt = now + SNOWMAN_TTL_MS;

  // 每人最多 5 个：堆第 6 个时自动淘汰最旧的第 1 个
  const owned = [];
  for (const rec of snowmenStore.values()) {
    if (rec.ownerKey === ownerKey && (rec.campus || 'xueyuanlu') === camp && rec.expiresAt > now) {
      owned.push(rec);
    }
  }
  if (owned.length >= SNOWMAN_MAX_PER_USER) {
    owned.sort((a, b) => a.createdAt - b.createdAt);
    const needDrop = owned.length - SNOWMAN_MAX_PER_USER + 1;
    for (let i = 0; i < needDrop; i++) {
      removeSnowmanById(owned[i].id, true);
    }
  }
  if (snowmenStore.size >= SNOWMAN_GLOBAL_CAP) {
    let oldest = null;
    for (const rec of snowmenStore.values()) {
      if (!oldest || rec.createdAt < oldest.createdAt) oldest = rec;
    }
    if (oldest) removeSnowmanById(oldest.id, true);
  }

  const rec = {
    id,
    campus: camp,
    ownerKey,
    ownerName,
    x: +x.toFixed(2),
    y: safeY,
    z: +z.toFixed(2),
    yaw: +yaw.toFixed(3),
    variant,
    createdAt: now,
    expiresAt,
  };
  snowmenStore.set(id, rec);
  try {
    if (snowStmtInsert) {
      snowStmtInsert.run(rec.id, rec.campus, rec.ownerKey, rec.ownerName, rec.x, rec.y, rec.z, rec.yaw, rec.variant, rec.createdAt, rec.expiresAt);
    }
  } catch {}
  broadcastSnowPacket(camp, {
    t: 'snow',
    k: 'man',
    id: rec.id,
    ok: rec.ownerKey,
    on: rec.ownerName,
    x: rec.x,
    y: rec.y,
    z: rec.z,
    yaw: rec.yaw,
    v: rec.variant,
    ct: rec.createdAt,
    et: rec.expiresAt,
  });
}

function listParkedPatrolBikes(campus, now = Date.now()) {
  const out = [];
  for (const [ownerId, b] of parkedPatrolBikes.entries()) {
    if (now >= b.expiresAt) {
      parkedPatrolBikes.delete(ownerId);
      continue;
    }
    if ((b.campus || 'xueyuanlu') === (campus || 'xueyuanlu')) {
      out.push({ id: b.id, uid: b.ownerUid || 0, n: '', x: b.x, y: b.y, z: b.z, yaw: b.yaw, remMs: Math.max(0, b.expiresAt - now) });
    }
  }
  return out;
}

function broadcastParkedBikePacket(campus, pkt) {
  const buf = encodeFrame(pkt);
  const camp = campus || 'xueyuanlu';
  for (const o of clients) {
    if (!o.dead && o.ready && (o.campus || 'xueyuanlu') === camp) sendRaw(o, buf);
  }
}

function removeParkedPatrolBike(ownerId, broadcast = true) {
  const prev = parkedPatrolBikes.get(ownerId);
  if (!prev) return false;
  parkedPatrolBikes.delete(ownerId);
  if (broadcast) broadcastParkedBikePacket(prev.campus, { t: 'patrol_bike_unpark', id: ownerId });
  return true;
}
const SNOW_LIMITED_ACTIONS_ENABLED = false; // 雪天限定互动表情（堆雪人/铲雪人/搓雪球/扔雪球）已取消
const PRESET_CHAT_PHRASES = new Set([
  'Hi！',
  '怀念母校！',
  '外校来串门的！',
  '梦校打卡！冲鸭！',
  '这里也太好看了吧',
  '谢谢带路！',
  '来拍张合照吧！',
  '跟我来，这边超好看！',
  '上车，一起逛校园！',
  '你的穿搭好好看！',
  '去图书馆卷了',
  '今天去哪干饭？',
  '早八人，启动！',
  '许愿不挂科',
  '刚下课，出来放风',
  '我迷路了，救命！',
  '下次再一起逛！',
  '前程似锦！',
]);
const dirtyVcRooms = new Set();
const chatHistory = [];  // 内存中保留最近 50 条世界频道快捷短语记录（不落盘）
const mapChatHistory = new Map(); // campus -> 最近 30 条地图频道快捷短语记录（按校区隔离，不落盘）
const CHAT_CD_MS = {
  world: env('CHAT_CD_WORLD_MS', 10000), // 世界频道：10 秒冷却
  map: env('CHAT_CD_MAP_MS', 5000),      // 地图频道：5 秒冷却
  nearby: env('CHAT_CD_NEARBY_MS', 2000),// 附近（可见范围）：2 秒防刷冷却
  pm: 0,                                  // 私聊已关闭
};
let nextId = 1;
const clientsById = new Map();
const clientsByUserId = new Map(); // uid -> Set<client>（O(1) 查在线态/重连顶号/改名，避免扫描全服）
const normalizeCampusId = (c) => (c === 'shahe' || c === 'hangzhou' || c === 'baimahu') ? c : 'xueyuanlu';
const campusIdxOf = (c) => (c === 'baimahu' ? 3 : (c === 'hangzhou' ? 2 : (c === 'shahe' ? 1 : 0)));
const cellKeyOf = (gx, gy, campus = 'xueyuanlu') => (campusIdxOf(campus) << 24) | ((gx + 1024) << 12) | (gy + 1024);
function addUserClient(c) {
  const uid = c.user && c.user.id;
  if (!uid) return;
  let set = clientsByUserId.get(uid);
  if (!set) { set = new Set(); clientsByUserId.set(uid, set); }
  set.add(c);
}
function delUserClient(c) {
  const uid = c.user && c.user.id;
  if (!uid) return;
  const set = clientsByUserId.get(uid);
  if (set) {
    set.delete(c);
    if (!set.size) clientsByUserId.delete(uid);
  }
}
const VC_ROOM_RE = /^(plaza|cabin:\d{1,9}|club:\d{1,9}(?::r:\d{1,9})?|study:pub:(?:general|kaoyan|exam):[1-9]\d?|study:priv:\d{1,9})$/;
const isStudyCapableRoom = (r) => {
  const s = String(r || '');
  return s.startsWith('study:') || /^club:\d+$/.test(s);
};
const VALID_STUDY_TAG_RE = /^[a-z_]{2,16}$/;
const VALID_STUDY_BUBBLES = new Set(['', 'break_next', 'break_water', 'done_today', 'need_buddy', 'fighting']);
const STUDY_BUBBLE_TTL_MS = 15 * 60 * 1000;
const STUDY_AWAY_GRACE_MS = 8000;
// 客户端可自由触发的普通表情动作；smoke / fly / faint / pound / redcard 严格由服务端 patrol-logic 权威下发，严禁客户端通过 act/mv/vact 伪造！
function loadPersistedSnowInventory(ownerKey) {
  if (!isPersistentSnowOwnerKey(ownerKey)) return null;
  if (snowInventoryByKey.has(ownerKey)) {
    return snowInventoryByKey.get(ownerKey);
  }
  let rec = null;
  try {
    const row = snowInvStmtGet ? snowInvStmtGet.get(ownerKey) : null;
    if (row) {
      rec = {
        balls: Math.max(0, Math.min(SNOWBALL_MAX_CARRY, Math.floor(Number(row.balls) || 0))),
        nextCraftAt: Math.max(0, Number(row.next_craft_at) || 0),
        updatedAt: Math.max(0, Number(row.updated_at) || 0),
      };
      snowInventoryByKey.set(ownerKey, rec);
    }
  } catch {}
  return rec;
}

function savePersistedSnowInventory(ownerKey, balls, nextCraftAt, now = Date.now()) {
  if (!isPersistentSnowOwnerKey(ownerKey)) return;
  const clampedBalls = Math.max(0, Math.min(SNOWBALL_MAX_CARRY, Math.floor(Number(balls) || 0)));
  const safeNextCraft = Math.max(0, Math.floor(Number(nextCraftAt) || 0));
  if (snowInventoryByKey.size > 10000 && !snowInventoryByKey.has(ownerKey)) {
    const oldestKey = snowInventoryByKey.keys().next().value;
    if (oldestKey) snowInventoryByKey.delete(oldestKey);
  }
  snowInventoryByKey.set(ownerKey, { balls: clampedBalls, nextCraftAt: safeNextCraft, updatedAt: now });
  try {
    if (snowInvStmtUpsert) {
      snowInvStmtUpsert.run(ownerKey, clampedBalls, safeNextCraft, now);
    }
  } catch {}
}

function ensureClientSnowState(c) {
  if (!c.snow) {
    let balls = 0;
    let nextCraftAt = 0;
    const ownerKey = getSnowShovelKey(c);
    const saved = loadPersistedSnowInventory(ownerKey);
    if (saved) {
      balls = saved.balls;
      nextCraftAt = saved.nextCraftAt;
    }
    // 访客搓了雪球后再登录账号时，顺手把同浏览器 vid 名下未用的雪球合并到账号名下不丢失
    if (c.user && c.user.id > 0 && c.vid) {
      const guestKey = `v:${c.vid}`;
      const guestSaved = loadPersistedSnowInventory(guestKey);
      if (guestSaved && guestSaved.balls > 0) {
        const mergedBalls = Math.min(SNOWBALL_MAX_CARRY, Math.max(balls, guestSaved.balls));
        const mergedNextCraft = Math.max(nextCraftAt, guestSaved.nextCraftAt || 0);
        balls = mergedBalls;
        nextCraftAt = mergedNextCraft;
        const now = Date.now();
        savePersistedSnowInventory(ownerKey, balls, nextCraftAt, now);
        savePersistedSnowInventory(guestKey, 0, 0, now);
      }
    }
    c.snow = { balls, nextCraftAt, hp: SNOW_HP_MAX, nextRegenAt: 0, shieldUntil: 0, pendingStandupFull: false };
  }
  return c.snow;
}

function sendClientSnowState(c, now = Date.now()) {
  if (!c || c.dead) return;
  const s = ensureClientSnowState(c);
  const shcd = Math.max(0, getSnowShovelCdUntil(c) - now);
  send(c, {
    t: 'snow_me',
    b: s.balls,
    cd: Math.max(0, s.nextCraftAt - now),
    hp: s.hp,
    rg: s.hp < SNOW_HP_MAX ? Math.max(0, s.nextRegenAt - now) : 0,
    sh: Math.max(0, s.shieldUntil - now),
    shcd,
  });
}

function tickClientSnowState(c, now) {
  const s = c.snow;
  if (!s) return;
  let dirtyPrivate = false;
  let dirtyHp = false;
  // 昏倒起身瞬间回满 5/5 血并附带 10 秒防连晕护盾
  const faintedNow = !!(c.patrol && c.patrol.faintUntil > now);
  if (s.pendingStandupFull && !faintedNow) {
    s.pendingStandupFull = false;
    s.hp = SNOW_HP_MAX;
    s.nextRegenAt = 0;
    s.shieldUntil = now + SNOW_KO_SHIELD_MS;
    dirtyPrivate = true;
    dirtyHp = true;
  } else if (!faintedNow && s.hp > 0 && s.hp < SNOW_HP_MAX && s.nextRegenAt > 0 && now >= s.nextRegenAt) {
    while (s.hp < SNOW_HP_MAX && s.nextRegenAt > 0 && now >= s.nextRegenAt) {
      s.hp += 1;
      s.nextRegenAt = s.hp < SNOW_HP_MAX ? (s.nextRegenAt + SNOW_HP_REGEN_MS) : 0;
    }
    dirtyPrivate = true;
    dirtyHp = true;
  }
  if (dirtyPrivate) sendClientSnowState(c, now);
  if (dirtyHp && (c.campus || 'xueyuanlu') === 'xueyuanlu') {
    broadcastSnowPacket('xueyuanlu', { t: 'snow_hp', id: c.id, hp: s.hp });
  }
}

function listSnowHpSnapshot(campus = 'xueyuanlu') {
  const out = {};
  if (campus !== 'xueyuanlu') return out;
  for (const o of clients) {
    if (!o.dead && o.ready && (o.campus || 'xueyuanlu') === 'xueyuanlu' && o.snow && o.snow.hp < SNOW_HP_MAX) {
      out[o.id] = o.snow.hp;
    }
  }
  return out;
}

const CLIENT_EMOTES = new Set([
  '', 'sit', 'perform', 'dance', 'wave', 'clap', 'cheer', 'bow', 'sleep', 'pet_cat',
  'laugh', 'shrug', 'sparkler', 'call_wave', 'call_charge', 'send_heart',
  'high_five', 'wish', 'give_flower', 'polaroid_selfie',
  'snowman', 'snowthrow', 'snowcraft', 'snowshovel', 'brushsnow', 'skate',
]);
const DUO_EMOTES = new Set(['high_five', 'hand_hold', 'polaroid_selfie']);
const DUO_SOCIAL_ACT_KINDS = new Set(['high_five', 'polaroid_selfie']);
const DUO_MEET_KINDS = new Set(['high_five', 'hand_hold', 'give_flower', 'polaroid_selfie']);
const SOCIAL_ACT_KINDS = new Set(['high_five', 'wish', 'give_flower', 'send_heart', 'polaroid_selfie']);
const CALL_WAVE_CD_MS = 1100;
const SOCIAL_ACT_CD_MS = 850;
const CAR_DRIVER_RE = /^rc:[sumndbg]:[0-9a-f]{6}$/;
const SCOOTER_DRIVER_RE = /^rs:[0-9a-f]{6}$/;
const TWO_WHEEL_DRIVER_RE = /^r[bs]:[0-9a-f]{6}$/;
const RIDE_ACT_RE = /^(?:r[bs]:[0-9a-f]{6}|rc:[sumndbg]:[0-9a-f]{6})$/;
const BENCH_SEAT_ACT_RE = /^sb:(-?\d{1,5})_(-?\d{1,5})$/;
const occupiedBenchSeats = new Map(); // `${campus}|${seatId}` -> client

function getCampusTileOrigin(campus) {
  const camp = campus || 'xueyuanlu';
  if (camp === 'shahe' || camp === 'hangzhou' || camp === 'baimahu') return [600, 600];
  return [450, 660];
}

function parseBenchSeatWorldCoord(sid) {
  const m = BENCH_SEAT_ACT_RE.exec(String(sid || ''));
  if (!m) return null;
  return { sx: Number(m[1]) * 0.25, sz: Number(m[2]) * 0.25 };
}

function releaseBenchSeat(c, clearAct = true) {
  if (!c || !c.benchSeatKey) return;
  const holder = occupiedBenchSeats.get(c.benchSeatKey);
  if (holder === c) occupiedBenchSeats.delete(c.benchSeatKey);
  const prevSid = c.benchSeatId || '';
  c.benchSeatKey = '';
  c.benchSeatId = '';
  if (clearAct && prevSid && c.act === prevSid) {
    c.act = '';
    c.ver++;
  }
}

// ========================
// 自由双向牵手链系统（每人最多同时牵两只手 left/right；一人移动另一人跟随；两人同时移动则松手分开）
// ========================
const HAND_HOLD_MAX_DIST_M = 4.8;
const HAND_HOLD_MAX_CHAIN = 8;
const HAND_HOLD_MOVE_EXPIRE_MS = 750;

function isClientOnIce(c) {
  return Boolean(c && c.snowMode && (c.onIce || c.act === 'skate'));
}

function ensureHands(c) {
  if (!c) return null;
  if (!c.hands) {
    c.hands = { left: 0, right: 0, moving: false, lastMoveAt: 0, anchorId: 0, moverId: 0 };
  }
  return c.hands;
}

function getHandCount(c) {
  if (!c || !c.hands) return 0;
  return (c.hands.left > 0 ? 1 : 0) + (c.hands.right > 0 ? 1 : 0);
}

function getHandChain(startCli) {
  if (!startCli || startCli.dead || !startCli.ready) return [];
  const h0 = startCli.hands;
  if (!h0 || (!h0.left && !h0.right)) return [startCli];
  const camp = startCli.campus || 'xueyuanlu';
  // 先向左找到链首
  let cur = startCli;
  const seenL = new Set([cur.id]);
  while (cur.hands && cur.hands.left > 0) {
    const prev = clientsById.get(cur.hands.left);
    if (!prev || prev.dead || !prev.ready || (prev.campus || 'xueyuanlu') !== camp || !prev.hands || prev.hands.right !== cur.id || seenL.has(prev.id)) {
      cur.hands.left = 0;
      break;
    }
    seenL.add(prev.id);
    cur = prev;
  }
  // 从链首向右收集整条有序链
  const out = [];
  const seenR = new Set();
  while (cur && !seenR.has(cur.id)) {
    seenR.add(cur.id);
    out.push(cur);
    if (!cur.hands || !(cur.hands.right > 0)) break;
    const nxt = clientsById.get(cur.hands.right);
    if (!nxt || nxt.dead || !nxt.ready || (nxt.campus || 'xueyuanlu') !== camp || !nxt.hands || nxt.hands.left !== cur.id || seenR.has(nxt.id)) {
      cur.hands.right = 0;
      break;
    }
    cur = nxt;
  }
  return out;
}

function reverseHandChain(chain) {
  for (let i = 0; i < chain.length; i++) {
    const h = ensureHands(chain[i]);
    const tmp = h.left;
    h.left = h.right;
    h.right = tmp;
  }
}

function syncHandComponent(chain, now = Date.now()) {
  if (!chain || !chain.length) return;
  if (chain.length === 1) {
    const c = chain[0];
    const h = ensureHands(c);
    h.left = 0;
    h.right = 0;
    h.anchorId = 0;
    h.moverId = 0;
    h.moving = false;
    c.nv++;
    send(c, { t: 'hh_state', left: 0, right: 0, anchorId: 0, moverId: 0, chain: [], chainSnow: [] });
    return;
  }
  let mover = null;
  for (let i = 0; i < chain.length; i++) {
    const h = ensureHands(chain[i]);
    if (h.moving && now - h.lastMoveAt <= HAND_HOLD_MOVE_EXPIRE_MS) {
      mover = chain[i];
      break;
    }
  }
  const chainIds = chain.map((n) => n.id);
  const chainSnow = chain.map((n) => (n.snowMode ? 1 : 0));
  const idSet = new Set(chainIds);
  let anchorId = mover ? mover.id : 0;
  if (!anchorId) {
    for (let i = 0; i < chain.length; i++) {
      const a = chain[i].hands?.anchorId || 0;
      if (a && idSet.has(a)) { anchorId = a; break; }
    }
    if (!anchorId) anchorId = chain[0].id;
  }
  const moverId = mover ? mover.id : 0;
  for (let i = 0; i < chain.length; i++) {
    const n = chain[i];
    const h = ensureHands(n);
    h.anchorId = anchorId;
    h.moverId = moverId;
    n.nv++;
    send(n, {
      t: 'hh_state',
      left: h.left,
      right: h.right,
      anchorId,
      moverId,
      chain: chainIds,
      chainSnow,
    });
  }
}

function unlinkHandPair(a, b, reason = 'released', now = Date.now(), notify = true) {
  if (!a || !b) return false;
  const ha = a.hands;
  const hb = b.hands;
  let removed = false;
  if (ha && ha.right === b.id) { ha.right = 0; removed = true; }
  if (ha && ha.left === b.id) { ha.left = 0; removed = true; }
  if (hb && hb.left === a.id) { hb.left = 0; removed = true; }
  if (hb && hb.right === a.id) { hb.right = 0; removed = true; }
  if (!removed) return false;
  if (notify) {
    if (!a.dead) send(a, { t: 'hh_break', reason, withId: b.id });
    if (!b.dead) send(b, { t: 'hh_break', reason, withId: a.id });
  }
  if (!a.dead && a.ready) syncHandComponent(getHandChain(a), now);
  if (!b.dead && b.ready) syncHandComponent(getHandChain(b), now);
  return true;
}

function releaseAllHands(c, reason = 'released', now = Date.now(), targetId = 0) {
  if (!c || !c.hands) return false;
  const h = c.hands;
  const lId = h.left || 0;
  const rId = h.right || 0;
  if (!lId && !rId) return false;
  if (targetId > 0) {
    const other = (lId === targetId || rId === targetId) ? clientsById.get(targetId) : null;
    if (other) return unlinkHandPair(c, other, reason, now, true);
    if (lId === targetId) h.left = 0;
    if (rId === targetId) h.right = 0;
    if (!c.dead && c.ready) syncHandComponent(getHandChain(c), now);
    return true;
  }
  const neighbors = [];
  if (lId > 0) {
    const lCli = clientsById.get(lId);
    if (lCli && lCli.hands && lCli.hands.right === c.id) lCli.hands.right = 0;
    if (lCli) neighbors.push(lCli);
  }
  if (rId > 0) {
    const rCli = clientsById.get(rId);
    if (rCli && rCli.hands && rCli.hands.left === c.id) rCli.hands.left = 0;
    if (rCli) neighbors.push(rCli);
  }
  h.left = 0;
  h.right = 0;
  h.moving = false;
  h.anchorId = 0;
  h.moverId = 0;
  c.nv++;
  if (!c.dead) {
    send(c, { t: 'hh_break', reason, withId: 0 });
    send(c, { t: 'hh_state', left: 0, right: 0, anchorId: 0, moverId: 0, chain: [], chainSnow: [] });
  }
  for (let i = 0; i < neighbors.length; i++) {
    const nb = neighbors[i];
    if (!nb.dead) send(nb, { t: 'hh_break', reason, withId: c.id });
    if (!nb.dead && nb.ready) syncHandComponent(getHandChain(nb), now);
  }
  return true;
}

function handleHandHoldRequest(c, target, now = Date.now()) {
  if (!c || !c.ready || c.dead) return;
  if (c.ridingDriverId || getDriverMaxSeats(c.act, c) > 0) {
    return send(c, { t: 'hh_err', m: '骑行或乘车时无法牵手' });
  }
  if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.flyActive || c.patrol.carryPartnerId > 0 || c.patrol.carriedById > 0)) {
    return send(c, { t: 'hh_err', m: '当前状态无法地面牵手' });
  }
  const hc = ensureHands(c);
  if (getHandCount(c) >= 2) {
    return send(c, { t: 'hh_err', m: '一个人最多同时牵两只手，请先松手' });
  }
  if (!target || target.dead || !target.ready) {
    return send(c, { t: 'hh_err', m: '附近无可牵手同学' });
  }
  if (target === c || (target.user && c.user && target.user.id === c.user.id)) {
    return send(c, { t: 'hh_err', m: '不能牵自己的手' });
  }
  if ((target.campus || 'xueyuanlu') !== (c.campus || 'xueyuanlu')) {
    return send(c, { t: 'hh_err', m: '不在同一校区' });
  }
  if (target.ridingDriverId || getDriverMaxSeats(target.act, target) > 0) {
    return send(c, { t: 'hh_err', m: '对方正在骑行中' });
  }
  if (target.patrol && (target.patrol.smokingUntil > now || target.patrol.faintUntil > now || target.patrol.flyActive || target.patrol.carryPartnerId > 0 || target.patrol.carriedById > 0)) {
    return send(c, { t: 'hh_err', m: '对方当前无法牵手' });
  }
  const ht = ensureHands(target);
  if (hc.left === target.id || hc.right === target.id) {
    return send(c, { t: 'hh_err', m: '已经牵着手啦' });
  }
  if (getHandCount(target) >= 2) {
    return send(c, { t: 'hh_err', m: '对方两只手都已经牵满啦' });
  }
  const [ox, oz] = getCampusTileOrigin(c.campus || 'xueyuanlu');
  const dist = Math.hypot((c.x - target.x) * 1.5, (c.y - target.y) * 1.5);
  if (dist > HAND_HOLD_MAX_DIST_M) {
    return send(c, { t: 'hh_err', m: '距离太远，走近一点再牵手' });
  }
  if (Math.abs((c.patrol?.elevDm || 0) - (target.patrol?.elevDm || 0)) > 35) {
    return send(c, { t: 'hh_err', m: '高度差太大，走近一点再牵手' });
  }
  const chainA = getHandChain(c);
  const chainB = getHandChain(target);
  if (chainA.some((n) => n.id === target.id)) {
    return send(c, { t: 'hh_err', m: '已在同一牵手队伍中' });
  }
  if (chainA.length + chainB.length > HAND_HOLD_MAX_CHAIN) {
    return send(c, { t: 'hh_err', m: `牵手队伍已达上限（最多 ${HAND_HOLD_MAX_CHAIN} 人）` });
  }
  // 冰面牵手校验：任一方已在冰面上时，双方（含链内成员）均须开启下雪模式才可牵手上冰
  const anyIceInA = chainA.some(isClientOnIce);
  const anyIceInB = chainB.some(isClientOnIce);
  if (anyIceInA && chainB.some((n) => !n.snowMode)) {
    return send(c, { t: 'hh_err', m: '对方未开启下雪模式，无法牵手上冰' });
  }
  if (anyIceInB && chainA.some((n) => !n.snowMode)) {
    return send(c, { t: 'hh_err', m: '请先开启下雪模式，再上冰牵手' });
  }

  releaseBenchSeat(c, true);
  releaseBenchSeat(target, true);

  // 保证链中每一条边严格为 left <-> right，绝不交叉扭臂
  if (hc.right === 0) {
    if (ht.left !== 0) reverseHandChain(chainB);
    hc.right = target.id;
    ht.left = c.id;
  } else {
    if (ht.right !== 0) reverseHandChain(chainB);
    hc.left = target.id;
    ht.right = c.id;
  }

  const merged = getHandChain(c);
  for (let i = 0; i < merged.length; i++) {
    const hn = ensureHands(merged[i]);
    hn.moving = false;
    hn.anchorId = c.id;
    hn.moverId = 0;
  }
  // 将被牵方同步至发起方邻近格子确保同格 AOI 可见
  if (target.x !== c.x || target.y !== c.y) {
    target.x = c.x;
    target.y = c.y;
    target.f = c.f;
    target.ver++;
    place(target, target.x, target.y);
  }
  syncHandComponent(merged, now);
  send(c, { t: 'hh_linked', partnerId: target.id, partnerUid: target.user ? target.user.id : 0 });
  send(target, { t: 'hh_linked', partnerId: c.id, partnerUid: c.user ? c.user.id : 0 });
}

function handleHandHoldMoveInput(c, isMoving, now = Date.now()) {
  if (!c || !c.ready || c.dead) return;
  const hc = ensureHands(c);
  const prevMoving = !!hc.moving;
  hc.moving = !!isMoving;
  if (hc.moving) hc.lastMoveAt = now;
  if (getHandCount(c) === 0) return;

  const chain = getHandChain(c);
  if (chain.length < 2) return;

  for (let i = 0; i < chain.length; i++) {
    const hn = ensureHands(chain[i]);
    if (hn.moving && now - hn.lastMoveAt > HAND_HOLD_MOVE_EXPIRE_MS) {
      hn.moving = false;
    }
  }

  const movers = chain.filter((n) => n.hands && n.hands.moving);
  if (movers.length >= 2) {
    // 两人同时移动 → 牵着的手自动分开！
    let brokeAny = false;
    for (let i = 0; i < chain.length - 1; i++) {
      const u = chain[i];
      const v = chain[i + 1];
      if (u.hands?.moving && v.hands?.moving) {
        if (unlinkHandPair(u, v, 'both_moved', now, true)) brokeAny = true;
      }
    }
    // 3+ 人链若两端同时向反方向动（中间人未动），断开新移动者与相邻者的手防止拉扯
    if (!brokeAny) {
      const cIdx = chain.findIndex((n) => n.id === c.id);
      const otherMoverIdx = chain.findIndex((n) => n.id !== c.id && n.hands?.moving);
      if (cIdx >= 0 && otherMoverIdx >= 0) {
        const nb = otherMoverIdx > cIdx ? chain[cIdx + 1] : chain[cIdx - 1];
        if (nb) unlinkHandPair(c, nb, 'both_moved', now, true);
      }
    }
    return;
  }

  const nextMoverId = movers.length === 1 ? movers[0].id : 0;
  if (hc.moverId !== nextMoverId || (prevMoving !== hc.moving && nextMoverId !== hc.moverId)) {
    syncHandComponent(chain, now);
  }
}

function propagateHandChainPosition(mover, now = Date.now()) {
  if (!mover || getHandCount(mover) === 0) return;
  const h = mover.hands;
  if (!h || (h.moverId !== mover.id && h.anchorId !== mover.id)) return;
  let chain = getHandChain(mover);
  if (chain.length < 2) return;
  // 携手上冰规则：领走方踏上结冰湖面时，链内所有随行者必须同样开启下雪模式；未开启下雪者松手留在岸边，绝不拖入水面！
  if (isClientOnIce(mover)) {
    const mIdx = chain.indexOf(mover);
    if (mIdx >= 0) {
      let split = false;
      for (let i = mIdx + 1; i < chain.length; i++) {
        if (!chain[i].snowMode) {
          unlinkHandPair(chain[i - 1], chain[i], 'ice_no_snow', now, true);
          split = true;
          break;
        }
      }
      for (let i = mIdx - 1; i >= 0; i--) {
        if (!chain[i].snowMode) {
          unlinkHandPair(chain[i], chain[i + 1], 'ice_no_snow', now, true);
          split = true;
          break;
        }
      }
      if (split) {
        chain = getHandChain(mover);
        if (chain.length < 2) return;
      }
    }
  }
  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    if (p === mover || p.dead) continue;
    if (p.x !== mover.x || p.y !== mover.y || p.f !== mover.f || (p.patrol && mover.patrol && p.patrol.elevDm !== mover.patrol.elevDm)) {
      p.x = mover.x;
      p.y = mover.y;
      p.f = mover.f;
      if (p.patrol && mover.patrol) p.patrol.elevDm = mover.patrol.elevDm || 0;
      p.ver++;
      place(p, p.x, p.y);
    }
  }
}

function tickHandChains(now) {
  for (const c of [...clients]) {
    if (c.dead || !c.ready || !c.hands) continue;
    if (c.hands.moving && now - c.hands.lastMoveAt > HAND_HOLD_MOVE_EXPIRE_MS) {
      c.hands.moving = false;
      if (getHandCount(c) > 0 && c.hands.moverId === c.id) {
        syncHandComponent(getHandChain(c), now);
      }
    }
  }
}
const normClientEmote = (v, { allowRide = true } = {}) => {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (CLIENT_EMOTES.has(s)) return s;
  if (allowRide && RIDE_ACT_RE.test(s)) return s;
  return null;
};
function isGuardianPatrolScooter(driver, act = null) {
  if (!driver || !driver.patrol) return false;
  const a = String(act == null ? (driver.act || '') : act);
  if (!SCOOTER_DRIVER_RE.test(a)) return false;
  return Math.max(driver.patrol.points || 0, driver.patrol.totalCatches || 0) >= 50;
}
function getDriverMaxSeats(act, driver = null) {
  if (!act) return 0;
  if (CAR_DRIVER_RE.test(act)) return 4;
  if (TWO_WHEEL_DRIVER_RE.test(act)) return isGuardianPatrolScooter(driver, act) ? 1 : 2;
  return 0;
}

function pruneDriverPassengers(driver) {
  if (!driver || !driver.carPassengers || !driver.carPassengers.length) return;
  driver.carPassengers = driver.carPassengers.filter((p) => {
    const cli = clientsById.get(p.id);
    return cli && !cli.dead && cli.ready && cli.ridingDriverId === driver.id;
  });
}

function broadcastVehicleRoster(driver) {
  if (!driver || driver.dead) return;
  pruneDriverPassengers(driver);
  const max = getDriverMaxSeats(driver.act, driver);
  if (max <= 0) return;
  const seats = [{ id: driver.id, uid: driver.user ? driver.user.id : 0, gid: driver.gid || '', n: '', seat: 0 }];
  for (let i = 0; i < driver.carPassengers.length; i++) {
    const p = driver.carPassengers[i];
    const cli = clientsById.get(p.id);
    if (cli && !cli.dead) seats.push({ id: cli.id, uid: cli.user ? cli.user.id : 0, gid: cli.gid || '', n: '', seat: p.seat });
  }
  const pkt = { t: 'vseats', d: driver.id, a: driver.act, max, count: seats.length, seats };
  send(driver, pkt);
  for (let i = 0; i < driver.carPassengers.length; i++) {
    const cli = clientsById.get(driver.carPassengers[i].id);
    if (cli && !cli.dead) send(cli, pkt);
  }
  driver.ver++;
}

function leavePassengerSeat(c, notifyRoster = true) {
  if (!c || !c.ridingDriverId) return;
  const drvId = c.ridingDriverId;
  c.ridingDriverId = 0;
  c.ridingSeat = 0;
  if (c.act && c.act.startsWith('rp:')) {
    c.act = '';
    c.ver++;
  }
  const drv = clientsById.get(drvId);
  if (drv && drv.carPassengers && drv.carPassengers.length) {
    const prevLen = drv.carPassengers.length;
    drv.carPassengers = drv.carPassengers.filter((p) => p.id !== c.id);
    if (notifyRoster && drv.carPassengers.length !== prevLen && !drv.dead) {
      broadcastVehicleRoster(drv);
    }
  }
}

function ejectAllPassengers(driver, reason = 'driver_left') {
  if (!driver || !driver.carPassengers || !driver.carPassengers.length) return;
  const list = driver.carPassengers.slice();
  driver.carPassengers = [];
  for (let i = 0; i < list.length; i++) {
    const p = clientsById.get(list[i].id);
    if (p && !p.dead && p.ridingDriverId === driver.id) {
      p.ridingDriverId = 0;
      p.ridingSeat = 0;
      p.act = '';
      p.x = driver.x;
      p.y = driver.y;
      p.f = driver.f;
      p.ver++;
      place(p, p.x, p.y);
      send(p, { t: 'veject', d: driver.id, r: reason });
    }
  }
  if (!driver.dead) driver.ver++;
}

function hasActiveUserClient(uid, exclude = null) {
  if (!uid) return false;
  const set = clientsByUserId.get(uid);
  if (!set) return false;
  for (const o of set) {
    if (o !== exclude && !o.dead && (o.ready || o.vcRoom)) return true;
  }
  return false;
}

function broadcastVcPresence(uid, onlineFlag) {
  if (!uid) return;
  const buf = encodeFrame({ t: 'vp', uid: Number(uid), on: onlineFlag ? 1 : 0 });
  for (const o of clients) {
    if (!o.dead && o.user && (o.ready || o.vcRoom)) {
      sendRaw(o, buf);
    }
  }
}

function leaveVcRoom(c) {
  if (!c.vcRoom) return;
  const r = c.vcRoom;
  const set = vcRooms.get(r);
  if (set) {
    set.delete(c);
    if (!set.size) { vcRooms.delete(r); dirtyVcRooms.delete(r); }
    else broadcastVcRoom(r);
  }
  c.vcRoom = null;
  c.vstudy = null;
}

function packClientStudyState(st) {
  if (!st) return null;
  const activeBubble = st.bubbleId && (!st.bubbleAt || (Date.now() - Number(st.bubbleAt)) < STUDY_BUBBLE_TTL_MS)
    ? String(st.bubbleId)
    : '';
  return {
    p: st.phase || 'idle',
    e: Number(st.endsAt || 0),
    d: Number(st.durMin || 25),
    n: Number(st.done || 0),
    g: Number(st.goal || 4),
    aw: st.away ? 1 : 0,
    dc: Number(st.distractCount || 0),
    tg: Array.isArray(st.tags) ? st.tags : [],
    s: st.seatId || '',
    bb: activeBubble,
  };
}

function broadcastVcRoom(room) {
  dirtyVcRooms.delete(room);
  const set = vcRooms.get(room);
  if (!set || !set.size) return;
  const isStudyRoom = isStudyCapableRoom(room);
  const members = [];
  for (const o of set) {
    if (!o.dead && o.user) {
      const row = [o.id, o.user.id, '', o.skin || 0, o.vx || 0, o.vz || 0, o.vf || 0, o.vact || '', o.pixelId || o.gid || ''];
      if (isStudyRoom) row.push(packClientStudyState(o.vstudy));
      members.push(row);
    }
  }
  for (const c of set) {
    if (!c.dead) {
      const others = members.filter((m) => m[0] !== c.id);
      send(c, { t: 'vr', r: room, u: others });
    }
  }
}
const W = { in: 0, out: 0, bytes: 0, tickSum: 0, tickMax: 0, ticks: 0, t0: Date.now() };
let last = { inPerSec: 0, outPerSec: 0, bytesPerSec: 0, tickAvgMs: 0, tickMaxMs: 0 };

function frame(op, data) {
  const n = data.length; let h;
  if (n < 126) h = Buffer.from([op, n]);
  else if (n < 65536) { h = Buffer.alloc(4); h[0] = op; h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[0] = op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, data]);
}
function encodeFrame(obj) {
  return frame(0x81, Buffer.from(JSON.stringify(obj)));
}
function sendRaw(c, buf) {
  if (c.dead) return;
  if (c.sock.writableLength > CFG.maxBuffered) return kill(c, 1008);
  c.sock.write(buf); W.out++; W.bytes += buf.length;
}
function send(c, obj) {
  if (c.dead) return;
  if (c.sock.writableLength > CFG.maxBuffered) return kill(c, 1008);
  const buf = encodeFrame(obj);
  c.sock.write(buf); W.out++; W.bytes += buf.length;
}
function kill(c, code = 1000) {
  if (c.dead) return; c.dead = true;
  const now = Date.now();
  const uid = c.user ? Number(c.user.id || 0) : 0;
  const wasActive = Boolean(uid > 0 && (c.ready || c.vcRoom));
  if (api0 && api0.analytics && c.connectedAt) {
    const remSec = Math.max(0, Math.min(180, Math.round((now - (c.lastAccruedAt || c.connectedAt)) / 1000)));
    c.lastAccruedAt = now;
    const totalSessionSec = Math.max(1, Math.round((now - c.connectedAt) / 1000));
    api0.analytics.recordWsDisconnect({
      userId: uid,
      vid: c.vid || '',
      ip: c.ip || '',
      ua: c.ua || '',
      device: c.device || '',
      remSec,
      totalSessionSec,
      code,
      ts: now,
    });
  }
  try { const b = Buffer.alloc(2); b.writeUInt16BE(code); c.sock.write(frame(0x88, b)); c.sock.end(); } catch (e) {}
  setTimeout(() => c.sock.destroy(), 1000).unref();
  if (patrol) {
    patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'disconnect' });
    patrol.onDisconnect(c, now);
  }
  releaseAllHands(c, 'disconnect', now);
  removeParkedPatrolBike(c.id, true);
  releaseBenchSeat(c, false);
  clients.delete(c);
  clientsById.delete(c.id);
  delUserClient(c);
  leavePassengerSeat(c, true);
  ejectAllPassengers(c, 'driver_left');
  leaveVcRoom(c);
  if (c.cellKey !== null) { const s = grid.get(c.cellKey); if (s) { s.delete(c); if (!s.size) grid.delete(c.cellKey); } c.cellKey = null; }
  const n = (perIp.get(c.ip) || 1) - 1; if (n > 0) perIp.set(c.ip, n); else perIp.delete(c.ip);
  if (wasActive && code !== 4001 && !hasActiveUserClient(uid, c)) {
    broadcastVcPresence(uid, 0);
  }
}
function place(c, x, y) {
  const k = cellKeyOf((x / CFG.cell) | 0, (y / CFG.cell) | 0, c.campus || 'xueyuanlu');
  if (k === c.cellKey) return;
  if (c.cellKey !== null) { const s = grid.get(c.cellKey); if (s) { s.delete(c); if (!s.size) grid.delete(c.cellKey); } }
  let bucket = grid.get(k);
  if (!bucket) { bucket = new Set(); grid.set(k, bucket); }
  bucket.add(c); c.cellKey = k;
}
const okCoord = v => Number.isInteger(v) && v >= 0 && v <= CFG.maxCoord;

function onText(c, text) {
  const now = Date.now();
  c.tokens = Math.min(CFG.maxMsgPerSec, c.tokens + (now - c.lastRefill) * CFG.maxMsgPerSec / 1000); c.lastRefill = now;
  if (--c.tokens < 0) { if (c.tokens < -CFG.maxMsgPerSec * 5) kill(c, 1008); return; }  // 刷屏：先丢弃，持续刷就断开
  c.lastMsg = now; W.in++;
  let m; try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hb') return;
  if (m.t === 'say') return void onSay(c, m, now);
  if (m.t === 'pm') return void onPrivateMsg(c, m, now);
  if (m.t === 'pm_check') return onPrivateCheck(c, m);
  if (m.t === 'ol') return onOnlineList(c);
  if (m.t === 'sign') {  // 自定义举牌已关闭（仅保留空字符串放下清理兼容）
    if (!c.ready) return;
    const raw = String(m.s == null ? '' : m.s).trim();
    if (!raw) { c.sign = ''; c.nv++; return; }
    return send(c, { t: 'e', m: '自定义举牌已关闭' });
  }
  if (m.t === 'skin') {
    if (c.user && api0 && api0.skinOf) {
      c.skin = api0.skinOf(c.user.id) || null;
      c.nv++;
      if (c.vcRoom) broadcastVcRoom(c.vcRoom);
    } else if (!c.user && typeof m.o === 'string' && (
      /^o:\d{1,2}:[0-9a-f]{0,6}:[0-9a-f]{0,6}:[0-9a-f]{0,6}$/i.test(m.o) ||
      /^w3:[0-9a-z]{9}(?::[0-9a-f]{6}){8}$/i.test(m.o)
    )) {
      // 游客临时换装仅在当次联机内存中广播，不落库持久化
      c.skin = m.o.toLowerCase();
      c.nv++;
    }
    return;
  }
  if (m.t === 'pid') {
    // 游客当次会话内临时修改/随机特殊符号像素 ID（仅内存态广播，不落库）
    if (!c.user && typeof m.pid === 'string') {
      const norm = normalizePixelId(m.pid);
      if (norm.ok) {
        c.pixelId = norm.value;
        c.nv++;
        send(c, { t: 'pid_sync', pid: c.pixelId });
      }
    }
    return;
  }
  if (m.t === 'patrol_arrest') {
    if (c.ready && patrol) {
      patrol.handleArrest(c, clientsById.get(Number(m.id)), now, {
        sendFn: send,
      });
    }
    return;
  }
  if (m.t === 'patrol_smoke') {
    if (c.ready && patrol) {
      releaseAllHands(c, 'busy', now);
      releaseBenchSeat(c, true);
      patrol.handleSmokeStart(c, now, send);
    }
    return;
  }
  if (m.t === 'patrol_fly') {
    if (c.ready && patrol) {
      if (m.on) {
        releaseAllHands(c, 'fly', now);
        releaseBenchSeat(c, true);
      }
      patrol.handleFlyToggle(c, !!m.on, now, send);
      if (c.patrol && c.patrol.carryPartnerId > 0 && !c.patrol.flyActive && c.patrol.carryMode !== 'walk') {
        patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'buff_off' });
      }
    }
    return;
  }
  if (m.t === 'patrol_bounce') {
    if (c.ready && patrol) {
      patrol.handleBounceToggle(c, !!m.on, now, send);
    }
    return;
  }
  if (m.t === 'patrol_faint') {
    if (c.ready && patrol) {
      releaseAllHands(c, 'faint', now);
      releaseBenchSeat(c, true);
      patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'faint' });
      patrol.handleFaint(c, now, send);
    }
    return;
  }
  if (m.t === 'hh_req') {
    if (c.ready) handleHandHoldRequest(c, clientsById.get(Number(m.id)), now);
    return;
  }
  if (m.t === 'hh_release') {
    if (c.ready) {
      const relReason = m.reason === 'ice_no_snow' ? 'ice_no_snow' : 'released';
      releaseAllHands(c, relReason, now, Number(m.id) || 0);
    }
    return;
  }
  if (m.t === 'hh_mov') {
    if (c.ready) handleHandHoldMoveInput(c, !!m.m, now);
    return;
  }
  if (m.t === 'snow_mode') {
    const nextSn = !!m.on;
    if (nextSn !== !!c.snowMode) {
      c.snowMode = nextSn;
      c.nv++;
      if (!c.snowMode) {
        c.onIce = false;
        if (c.act === 'skate') { c.act = ''; c.ver++; }
        if (getHandCount(c) > 0) {
          const ch = getHandChain(c);
          if (ch.some((n) => n !== c && isClientOnIce(n))) {
            releaseAllHands(c, 'ice_no_snow', now);
          } else {
            syncHandComponent(ch, now);
          }
        }
      } else if (getHandCount(c) > 0) {
        syncHandComponent(getHandChain(c), now);
      }
    }
    return;
  }
  if (m.t === 'patrol_carry_req') {
    if (c.ready && patrol) {
      const walkMode = m.mode === 'walk';
      const targetCli = clientsById.get(Number(m.id));
      if (walkMode) {
        releaseBenchSeat(c, true);
        if (targetCli && !targetCli.dead) releaseBenchSeat(targetCli, true);
      }
      patrol.handleCarryRequest(c, targetCli, now, { clientsById, sendFn: send, placeFn: place, walkMode });
    }
    return;
  }
  if (m.t === 'patrol_carry_stop') {
    if (c.ready && patrol) {
      // 飞行牵手期间，领飞方不可主动松手，仅允许被牵方主动脱离（落地停飞后由服务端自动结束牵手）
      if (c.patrol && c.patrol.carryPartnerId > 0 && c.patrol.flyActive && c.patrol.carryMode !== 'walk') {
        send(c, { t: 'patrol_err', m: '飞行牵手中不可主动松手，可平稳降落或由对方主动脱离' });
        return;
      }
      patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'released' });
    }
    return;
  }
  if (m.t === 'call_wave') {
    if (!c.ready) return;
    if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now)) return;
    if (now - (c.lastCallWaveAt || 0) < CALL_WAVE_CD_MS) return;
    c.lastCallWaveAt = now;
    const camp = c.campus || 'xueyuanlu';
    const [ox, oz] = getCampusTileOrigin(camp);
    const baseWx = c.x * 1.5 - ox;
    const baseWz = c.y * 1.5 - oz;
    const reqWx = Number(m.wx);
    const reqWz = Number(m.wz);
    const reqWy = Number(m.wy);
    const wx = Number.isFinite(reqWx) && Math.abs(reqWx - baseWx) <= 3.0 ? +reqWx.toFixed(2) : +baseWx.toFixed(2);
    const wz = Number.isFinite(reqWz) && Math.abs(reqWz - baseWz) <= 3.0 ? +reqWz.toFixed(2) : +baseWz.toFixed(2);
    const wy = Number.isFinite(reqWy) ? +Math.max(-5, Math.min(80, reqWy)).toFixed(2) : +((c.patrol?.elevDm || 0) * 0.1).toFixed(2);
    const charged = m.charge ? 1 : 0;
    const rangeM = charged ? 120 : 28;
    const rangeM2 = rangeM * rangeM;
    const pktBuf = encodeFrame({
      t: 'call_wave',
      id: c.id,
      uid: c.user ? c.user.id : 0,
      gid: c.pixelId || c.gid || '',
      wx,
      wy,
      wz,
      charge: charged,
    });
    for (const o of clients) {
      if (o === c || o.dead || !o.ready || (o.campus || 'xueyuanlu') !== camp) continue;
      const owx = o.x * 1.5 - ox;
      const owz = o.y * 1.5 - oz;
      const dx = owx - wx;
      const dz = owz - wz;
      if (dx * dx + dz * dz <= rangeM2) {
        sendRaw(o, pktBuf);
      }
    }
    return;
  }
  if (m.t === 'jump_act') {
    if (!c.ready) return;
    if (c.ridingDriverId || (c.act && RIDE_ACT_RE.test(c.act))) return;
    if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.carriedById > 0 || c.patrol.flyActive)) return;
    const kind = Number(m.k) === 2 ? 2 : (Number(m.k) === 3 ? 3 : 1);
    if (kind === 2) {
      if (now - (c.lastDoubleJumpAt || 0) < 260) return;
      c.lastDoubleJumpAt = now;
    } else {
      if (now - (c.lastSingleJumpAt || 0) < 180) return;
      c.lastSingleJumpAt = now;
    }
    const camp = c.campus || 'xueyuanlu';
    const [ox, oz] = getCampusTileOrigin(camp);
    const baseWx = c.x * 1.5 - ox;
    const baseWz = c.y * 1.5 - oz;
    const reqWx = Number(m.wx);
    const reqWz = Number(m.wz);
    const reqWy = Number(m.wy);
    const wx = Number.isFinite(reqWx) && Math.abs(reqWx - baseWx) <= 4.5 ? +reqWx.toFixed(2) : +baseWx.toFixed(2);
    const wz = Number.isFinite(reqWz) && Math.abs(reqWz - baseWz) <= 4.5 ? +reqWz.toFixed(2) : +baseWz.toFixed(2);
    const wy = Number.isFinite(reqWy) ? +Math.max(-5, Math.min(55, reqWy)).toFixed(2) : +((c.patrol?.elevDm || 0) * 0.1).toFixed(2);
    const rawVy = Number(m.vy);
    const defaultVy = kind === 2 ? 6.4 : (kind === 3 ? 8.0 : 8.8);
    const vy = Number.isFinite(rawVy) ? +Math.max(4, Math.min(15, rawVy)).toFixed(2) : defaultVy;
    const rawVx = Number(m.vx);
    const rawVz = Number(m.vz);
    const vx = Number.isFinite(rawVx) ? +Math.max(-12, Math.min(12, rawVx)).toFixed(2) : 0;
    const vz = Number.isFinite(rawVz) ? +Math.max(-12, Math.min(12, rawVz)).toFixed(2) : 0;
    const lead = Number(m.lead) < 0 ? -1 : 1;
    const reqYaw = Number(m.yaw);
    const yaw = Number.isFinite(reqYaw) ? +reqYaw.toFixed(3) : 0;
    if (c.patrol) {
      const elevDm = Math.max(0, Math.min(550, Math.round(wy * 10)));
      if (elevDm >= 4 && elevDm > (c.patrol.elevDm || 0)) {
        c.patrol.elevDm = elevDm;
      }
      if (kind === 2 || elevDm >= 25) c.patrol.lastAirborneAt = now;
    }
    const pktObj = {
      t: 'jump_act',
      id: c.id,
      k: kind,
      lead,
      wx,
      wy,
      wz,
      yaw,
      vy,
    };
    if (Math.abs(vx) > 0.04 || Math.abs(vz) > 0.04) {
      pktObj.vx = vx;
      pktObj.vz = vz;
    }
    const pktBuf = encodeFrame(pktObj);
    const near = gather(c);
    for (let i = 0; i < near.length; i++) {
      sendRaw(near[i], pktBuf);
    }
    return;
  }
  if (m.t === 'duo_meet') {
    if (!c.ready) return;
    if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.carriedById > 0)) return;
    if (c.ridingDriverId || CAR_DRIVER_RE.test(c.act || '')) return;
    if (now - (c.lastDuoMeetAt || 0) < 400) return;
    const kind = String(m.kind || '').trim().toLowerCase();
    if (!DUO_MEET_KINDS.has(kind)) return;
    const toId = Number(m.to);
    if (!Number.isInteger(toId) || toId <= 0 || toId === c.id) return;
    const target = clientsById.get(toId);
    const camp = c.campus || 'xueyuanlu';
    if (
      !target || target.dead || !target.ready ||
      (target.campus || 'xueyuanlu') !== camp ||
      (target.user && c.user && target.user.id === c.user.id) ||
      target.ridingDriverId || CAR_DRIVER_RE.test(target.act || '') ||
      (kind === 'hand_hold' && (getDriverMaxSeats(target.act, target) > 0 || getDriverMaxSeats(c.act, c) > 0)) ||
      (target.patrol && (target.patrol.smokingUntil > now || target.patrol.faintUntil > now || target.patrol.flyActive || target.patrol.carriedById > 0))
    ) {
      return;
    }
    const [ox, oz] = getCampusTileOrigin(camp);
    const baseAx = c.x * 1.5 - ox;
    const baseAz = c.y * 1.5 - oz;
    const baseBx = target.x * 1.5 - ox;
    const baseBz = target.y * 1.5 - oz;
    if (Math.hypot(baseBx - baseAx, baseBz - baseAz) > 8.5) return;
    if (Math.abs((c.patrol?.elevDm || 0) - (target.patrol?.elevDm || 0)) > 35) return;

    const reqAx = Number(m.ax), reqAz = Number(m.az);
    const reqBx = Number(m.bx), reqBz = Number(m.bz);
    if (!Number.isFinite(reqAx) || !Number.isFinite(reqAz) || !Number.isFinite(reqBx) || !Number.isFinite(reqBz)) return;
    // 防穿墙/瞬移作弊：双方目标落点均须位于两人当前位置 4.5m 以内
    if (Math.hypot(reqAx - baseAx, reqAz - baseAz) > 5.0) return;
    if (Math.hypot(reqBx - baseBx, reqBz - baseBz) > 5.0) return;

    c.lastDuoMeetAt = now;
    const yawA = Number.isFinite(Number(m.yawA)) ? +Number(m.yawA).toFixed(3) : 0;
    const yawB = Number.isFinite(Number(m.yawB)) ? +Number(m.yawB).toFixed(3) : 0;
    const pkt = {
      t: 'duo_meet',
      kind,
      from: c.id,
      fromUid: c.user ? c.user.id : 0,
      to: target.id,
      toUid: target.user ? target.user.id : 0,
      ax: +reqAx.toFixed(2),
      az: +reqAz.toFixed(2),
      bx: +reqBx.toFixed(2),
      bz: +reqBz.toFixed(2),
      yawA,
      yawB,
    };
    const pktBuf = encodeFrame(pkt);
    for (const o of clients) {
      if (o.dead || !o.ready || (o.campus || 'xueyuanlu') !== camp) continue;
      if (o === c || o === target || (Math.abs(o.x - c.x) <= CFG.radius && Math.abs(o.y - c.y) <= CFG.radius)) {
        sendRaw(o, pktBuf);
      }
    }
    return;
  }
  if (m.t === 'duo_ready') {
    if (!c.ready) return;
    const toId = Number(m.to);
    if (!Number.isInteger(toId) || toId <= 0 || toId === c.id) return;
    const initiator = clientsById.get(toId);
    const camp = c.campus || 'xueyuanlu';
    if (!initiator || initiator.dead || !initiator.ready || (initiator.campus || 'xueyuanlu') !== camp) return;
    const [ox, oz] = getCampusTileOrigin(camp);
    const baseX = c.x * 1.5 - ox;
    const baseZ = c.y * 1.5 - oz;
    const reqX = Number(m.x);
    const reqZ = Number(m.z);
    const rx = Number.isFinite(reqX) && Math.abs(reqX - baseX) <= 3.5 ? +reqX.toFixed(2) : +baseX.toFixed(2);
    const rz = Number.isFinite(reqZ) && Math.abs(reqZ - baseZ) <= 3.5 ? +reqZ.toFixed(2) : +baseZ.toFixed(2);
    send(initiator, {
      t: 'duo_ready',
      from: c.id,
      kind: String(m.kind || '').trim().toLowerCase(),
      x: rx,
      z: rz,
    });
    return;
  }
  if (m.t === 'social_act') {
    if (!c.ready) return;
    if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now)) return;
    if (c.ridingDriverId || CAR_DRIVER_RE.test(c.act || '')) return;
    if (now - (c.lastSocialActAt || 0) < SOCIAL_ACT_CD_MS) return;
    const kind = String(m.kind || '').trim().toLowerCase();
    if (!SOCIAL_ACT_KINDS.has(kind)) return;
    c.lastSocialActAt = now;

    const camp = c.campus || 'xueyuanlu';
    const [ox, oz] = getCampusTileOrigin(camp);
    const baseFx = c.x * 1.5 - ox;
    const baseFz = c.y * 1.5 - oz;
    const reqFx = Number(m.fx);
    const reqFz = Number(m.fz);
    const reqFy = Number(m.fy);
    const fx = Number.isFinite(reqFx) && Math.abs(reqFx - baseFx) <= 3.0 ? +reqFx.toFixed(2) : +baseFx.toFixed(2);
    const fz = Number.isFinite(reqFz) && Math.abs(reqFz - baseFz) <= 3.0 ? +reqFz.toFixed(2) : +baseFz.toFixed(2);
    const fy = Number.isFinite(reqFy) ? +Math.max(-5, Math.min(80, reqFy)).toFixed(2) : +((c.patrol?.elevDm || 0) * 0.1).toFixed(2);

    let target = null;
    const toId = Number(m.to);
    if (Number.isInteger(toId) && toId > 0 && toId !== c.id) {
      const cand = clientsById.get(toId);
      if (
        cand && !cand.dead && cand.ready &&
        !(cand.user && c.user && cand.user.id === c.user.id) &&
        (cand.campus || 'xueyuanlu') === camp &&
        !cand.ridingDriverId && !CAR_DRIVER_RE.test(cand.act || '') &&
        !(cand.patrol && (cand.patrol.smokingUntil > now || cand.patrol.faintUntil > now))
      ) {
        const tBaseX = cand.x * 1.5 - ox;
        const tBaseZ = cand.y * 1.5 - oz;
        const maxDist = kind === 'send_heart' ? 11.0 : 7.5;
        if (Math.hypot(tBaseX - fx, tBaseZ - fz) <= maxDist) {
          target = cand;
        }
      }
    }
    if (DUO_SOCIAL_ACT_KINDS.has(kind)) {
      if (!target) {
        return send(c, { t: 'e', m: '需要靠近或选中另一位玩家才能触发双人动作' });
      }
      c.duoActAllow = { kind, until: now + 3600 };
      target.duoActAllow = { kind, until: now + 3600 };
    }

    const pkt = {
      t: 'social_act',
      kind,
      from: c.id,
      fromUid: c.user ? c.user.id : 0,
      fromGid: c.pixelId || c.gid || '',
      to: target ? target.id : 0,
      toUid: (target && target.user) ? target.user.id : 0,
      fx,
      fy,
      fz,
    };
    if (Number.isFinite(Number(m.yaw))) {
      pkt.yaw = +Number(m.yaw).toFixed(3);
    }
    if (target) {
      const tBaseX = target.x * 1.5 - ox;
      const tBaseZ = target.y * 1.5 - oz;
      const reqTx = Number(m.tx);
      const reqTz = Number(m.tz);
      const reqTy = Number(m.ty);
      pkt.tx = Number.isFinite(reqTx) && Math.abs(reqTx - tBaseX) <= 3.0 ? +reqTx.toFixed(2) : +tBaseX.toFixed(2);
      pkt.tz = Number.isFinite(reqTz) && Math.abs(reqTz - tBaseZ) <= 3.0 ? +reqTz.toFixed(2) : +tBaseZ.toFixed(2);
      pkt.ty = Number.isFinite(reqTy) ? +Math.max(-5, Math.min(80, reqTy)).toFixed(2) : +((target.patrol?.elevDm || 0) * 0.1).toFixed(2);
    }
    const pktBuf = encodeFrame(pkt);
    for (const o of clients) {
      if (o.dead || !o.ready || (o.campus || 'xueyuanlu') !== camp) continue;
      if (o === c || o === target || (Math.abs(o.x - c.x) <= CFG.radius && Math.abs(o.y - c.y) <= CFG.radius)) {
        sendRaw(o, pktBuf);
      }
    }
    return;
  }
  if (m.t === 'patrol_pound') {
    if (c.ready && patrol) {
      if (m.on !== false) releaseBenchSeat(c, true);
      patrol.handlePoundStart(c, now, send, m.on);
    }
    return;
  }
  if (m.t === 'patrol_claim_fly') {
    if (c.ready && patrol) patrol.handleClaimFly(c, now, send);
    return;
  }
  if (m.t === 'patrol_park_bike') {
    if (!c.ready || !patrol || !c.patrol) return;
    const isGuard = Math.max(c.patrol.points || 0, c.patrol.totalCatches || 0) >= 50;
    if (!isGuard) return;
    if (now - (c.lastParkBikeAt || 0) < 1500) return;
    const bx = Number(m.x), by = Number(m.y ?? 0.08), bz = Number(m.z), byaw = Number(m.yaw ?? 0);
    if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bz) || !Number.isFinite(byaw) || bx >= 1100) return;
    if (by < -5 || by > 60) return;
    const camp = c.campus || 'xueyuanlu';
    const ox = (camp === 'shahe' || camp === 'hangzhou' || camp === 'baimahu') ? 600 : 450;
    const oz = (camp === 'shahe' || camp === 'hangzhou' || camp === 'baimahu') ? 600 : 660;
    const cwx = c.x * 1.5 - ox;
    const cwz = c.y * 1.5 - oz;
    if (Math.hypot(bx - cwx, bz - cwz) > 12) return;
    c.lastParkBikeAt = now;
    removeParkedPatrolBike(c.id, true);
    const bike = {
      id: c.id,
      ownerUid: c.user ? c.user.id : 0,
      ownerName: '',
      campus: camp,
      x: +bx.toFixed(2),
      y: +by.toFixed(2),
      z: +bz.toFixed(2),
      yaw: +byaw.toFixed(3),
      expiresAt: now + PATROL_PARK_TTL_MS,
    };
    parkedPatrolBikes.set(c.id, bike);
    broadcastParkedBikePacket(camp, {
      t: 'patrol_bike_park',
      bike: { id: bike.id, uid: bike.ownerUid, n: '', x: bike.x, y: bike.y, z: bike.z, yaw: bike.yaw, remMs: PATROL_PARK_TTL_MS },
    });
    return;
  }
  if (m.t === 'patrol_unpark_bike') {
    removeParkedPatrolBike(c.id, true);
    return;
  }
  if (m.t === 'seat_join') {
    if (!c.ready) return;
    releaseAllHands(c, 'sit', now);
    const sid = String(m.sid == null ? '' : m.sid).trim().toLowerCase();
    const coord = parseBenchSeatWorldCoord(sid);
    if (!coord) return send(c, { t: 'seat_res', ok: false, reason: 'invalid', sid });
    if (
      c.ridingDriverId ||
      getDriverMaxSeats(c.act, c) > 0 ||
      (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.flyActive || c.patrol.carriedById > 0 || c.patrol.carryPartnerId > 0))
    ) {
      return send(c, { t: 'seat_res', ok: false, reason: 'busy', sid });
    }
    const camp = c.campus || 'xueyuanlu';
    const [ox, oz] = getCampusTileOrigin(camp);
    const cwx = c.x * 1.5 - ox;
    const cwz = c.y * 1.5 - oz;
    if (Math.hypot(coord.sx - cwx, coord.sz - cwz) > 9.0) {
      return send(c, { t: 'seat_res', ok: false, reason: 'too_far', sid });
    }
    const key = `${camp}|${sid}`;
    const holder = occupiedBenchSeats.get(key);
    if (holder && holder !== c && !holder.dead && holder.ready && (holder.campus || 'xueyuanlu') === camp && holder.benchSeatKey === key) {
      return send(c, { t: 'seat_res', ok: false, reason: 'occupied', sid, by: '', byUid: holder.user ? holder.user.id : 0 });
    }
    if (c.benchSeatKey && c.benchSeatKey !== key) {
      releaseBenchSeat(c, false);
    }
    occupiedBenchSeats.set(key, c);
    c.benchSeatKey = key;
    c.benchSeatId = sid;
    const tx = Math.max(0, Math.min(CFG.maxCoord, Math.round((coord.sx + ox) / 1.5)));
    const ty = Math.max(0, Math.min(CFG.maxCoord, Math.round((coord.sz + oz) / 1.5)));
    if (tx !== c.x || ty !== c.y) {
      c.x = tx;
      c.y = ty;
      place(c, tx, ty);
    }
    c.act = sid;
    c.ver++;
    return send(c, { t: 'seat_res', ok: true, sid });
  }
  if (m.t === 'seat_leave') {
    releaseBenchSeat(c, true);
    return;
  }
  if (m.t === 'vjoin_veh') {
    if (!c.ready) return;
    releaseAllHands(c, 'vehicle', now);
    if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'vehicle' });
    releaseBenchSeat(c, true);
    const drvId = Number(m.d);
    if (!Number.isInteger(drvId) || drvId <= 0 || drvId === c.id) {
      return send(c, { t: 'vseat', ok: false, reason: 'invalid' });
    }
    if (c.ridingDriverId === drvId) {
      const drv0 = clientsById.get(drvId);
      const max0 = drv0 ? getDriverMaxSeats(drv0.act) : 0;
      if (drv0 && !drv0.dead && max0 > 0) {
        pruneDriverPassengers(drv0);
        return send(c, { t: 'vseat', ok: true, d: drv0.id, duid: drv0.user ? drv0.user.id : 0, seat: c.ridingSeat, max: max0, count: 1 + drv0.carPassengers.length, a: drv0.act, dn: '' });
      }
    }
    if (getDriverMaxSeats(c.act) > 0) {
      return send(c, { t: 'vseat', ok: false, reason: 'already_driving' });
    }
    if (c.ridingDriverId) leavePassengerSeat(c, true);
    const drv = clientsById.get(drvId);
    if (!drv || drv.dead || !drv.ready || (drv.campus || 'xueyuanlu') !== (c.campus || 'xueyuanlu')) {
      return send(c, { t: 'vseat', ok: false, reason: 'not_found' });
    }
    // 校园卫士执勤车仅供单人执勤，严禁搭载乘客（匹配真实协议前缀 rs:<hex>）
    if (isGuardianPatrolScooter(drv)) {
      return send(c, { t: 'vseat', ok: false, reason: 'patrol_no_passenger' });
    }
    const maxSeats = getDriverMaxSeats(drv.act, drv);
    if (maxSeats <= 0) {
      return send(c, { t: 'vseat', ok: false, reason: 'not_driving' });
    }
    if (Math.abs(drv.x - c.x) > 16 || Math.abs(drv.y - c.y) > 16) {
      return send(c, { t: 'vseat', ok: false, reason: 'too_far' });
    }
    pruneDriverPassengers(drv);
    if (1 + drv.carPassengers.length >= maxSeats) {
      return send(c, { t: 'vseat', ok: false, reason: 'full', max: maxSeats, count: 1 + drv.carPassengers.length });
    }
    const used = new Set(drv.carPassengers.map((p) => p.seat));
    let seat = 1;
    while (used.has(seat) && seat < maxSeats) seat++;
    drv.carPassengers.push({ id: c.id, seat });
    c.ridingDriverId = drv.id;
    c.ridingSeat = seat;
    c.act = `rp:${drv.id}:${seat}`;
    c.x = drv.x;
    c.y = drv.y;
    c.f = drv.f;
    c.ver++;
    place(c, c.x, c.y);
    send(c, { t: 'vseat', ok: true, d: drv.id, duid: drv.user ? drv.user.id : 0, seat, max: maxSeats, count: 1 + drv.carPassengers.length, a: drv.act, dn: '' });
    broadcastVehicleRoster(drv);
    return;
  }
  if (m.t === 'vleave_veh') {
    if (!c.ready) return;
    leavePassengerSeat(c, true);
    if (c.patrol && (c.patrol.alarmInZone || c.patrol.alarmUntil > now)) {
      c.patrol.alarmDismounted = true;
      c.patrol.alarmVehicleAct = '';
    }
    return;
  }
  if (m.t === 'snow') {
    if (!SNOW_LIMITED_ACTIONS_ENABLED) return;
    if (!c.ready) return;
    if (normalizeCampusId(c.campus) !== 'xueyuanlu' || (c.x * 1.5 - 450) > 1050) {
      if (m.k === 'craft' || m.k === 'throw') sendClientSnowState(c, now);
      return; // 仅学院路室外雪景区域有效
    }
    if (m.k === 'man') {
      if (now - (c.lastSnowmanAt || 0) < 2800) return;
      c.lastSnowmanAt = now;
      addOnlineSnowman(c, m, now);
      return;
    }
    if (m.k === 'deco') {
      const id = typeof m.id === 'string' ? m.id.trim().slice(0, 64) : '';
      if (!id) return;
      const rec = snowmenStore.get(id);
      if (!rec || rec.expiresAt <= now || (rec.campus || 'xueyuanlu') !== 'xueyuanlu') return;
      const cwx = c.x * 1.5 - 450;
      const cwz = c.y * 1.5 - 660;
      if (Math.hypot(rec.x - cwx, rec.z - cwz) > 22) return;
      const nextMask = sanitizeSnowmanMask(m.v ?? m.variant ?? 0);
      if (rec.variant === nextMask) return;
      rec.variant = nextMask;
      try { if (snowStmtUpdateVariant) snowStmtUpdateVariant.run(nextMask, rec.id); } catch {}
      broadcastSnowPacket('xueyuanlu', { t: 'snow', k: 'deco', id: rec.id, v: nextMask });
      return;
    }
    if (m.k === 'shovel') {
      if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.flyActive)) return;
      if (RIDE_ACT_RE.test(c.act || '') || c.ridingDriverId) return;
      const cdUntil = getSnowShovelCdUntil(c);
      if (now < cdUntil) {
        const remMs = cdUntil - now;
        const sec = Math.max(1, Math.ceil(remMs / 1000));
        const msg = sec >= 60 ? `铲雪人冷却中，还需 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒` : `铲雪人冷却中，还需 ${sec} 秒`;
        sendClientSnowState(c, now);
        return send(c, { t: 'snow_shoveled', ok: false, reason: 'cd', remMs, m: msg });
      }
      const id = typeof m.id === 'string' ? m.id.trim().slice(0, 64) : '';
      if (!id) return;
      const rec = snowmenStore.get(id);
      if (!rec || rec.expiresAt <= now || (rec.campus || 'xueyuanlu') !== 'xueyuanlu') {
        return send(c, { t: 'snow_shoveled', ok: false, reason: 'missing' });
      }
      const cwx = c.x * 1.5 - 450;
      const cwz = c.y * 1.5 - 660;
      if (Math.hypot(rec.x - cwx, rec.z - cwz) > 4.6) {
        return send(c, { t: 'snow_shoveled', ok: false, reason: 'too_far', m: '离雪人太远，走近一点再铲' });
      }
      const selfOwnerKey = (c.user && c.user.id > 0) ? `u:${c.user.id}` : `g:${c.id}`;
      const isSelf = rec.ownerKey === selfOwnerKey;
      const onRoad = isOnPrimaryDrivableRoad(rec.x, rec.z);
      if (!onRoad && !isSelf) {
        return send(c, { t: 'snow_shoveled', ok: false, reason: 'not_road', m: '只能铲除车行道上挡路的雪人或自己堆的雪人' });
      }
      c.lastSnowShovelAt = now;
      setSnowShovelCdUntil(c, now + SNOW_SHOVEL_CD_MS, now);
      snowmenStore.delete(rec.id);
      try { if (snowStmtDelete) snowStmtDelete.run(rec.id); } catch {}
      broadcastSnowPacket('xueyuanlu', { t: 'snow', k: 'man_rm', id: rec.id, shoveled: 1 });
      let granted = 0;
      let points = c.patrol ? Math.max(0, Math.floor(c.patrol.points || 0)) : 0;
      let reason = '';
      if (SNOW_SHOVEL_REWARD_ENABLED && onRoad && !isSelf && patrol && patrol.grantSnowShovelPoint) {
        const res = patrol.grantSnowShovelPoint(c, rec.ownerKey, now, send);
        granted = res.granted || 0;
        points = res.points ?? points;
        reason = res.reason || '';
      }
      sendClientSnowState(c, now);
      send(c, { t: 'snow_shoveled', ok: true, id: rec.id, onRoad, granted, points, reason, cdMs: SNOW_SHOVEL_CD_MS });
      return;
    }
    if (m.k === 'craft') {
      const s = ensureClientSnowState(c);
      if ((c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.flyActive))
        || RIDE_ACT_RE.test(c.act || '') || c.ridingDriverId) {
        sendClientSnowState(c, now);
        return;
      }
      if (s.balls >= SNOWBALL_MAX_CARRY) {
        sendClientSnowState(c, now);
        return;
      }
      // 容忍 600ms 前后端时钟与网络往返抖动，避免读秒刚归零时点击搓雪球被静默退回
      if (now + 600 < s.nextCraftAt) {
        sendClientSnowState(c, now);
        return;
      }
      s.balls = Math.min(SNOWBALL_MAX_CARRY, s.balls + 1);
      s.nextCraftAt = now + SNOWBALL_CRAFT_CD_MS;
      savePersistedSnowInventory(getSnowShovelKey(c), s.balls, s.nextCraftAt, now);
      sendClientSnowState(c, now);
      return;
    }
    if (m.k === 'throw') {
      if (now - (c.lastSnowThrowAt || 0) < 700) return;
      const s = ensureClientSnowState(c);
      if ((c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now || c.patrol.flyActive))
        || RIDE_ACT_RE.test(c.act || '') || c.ridingDriverId) {
        sendClientSnowState(c, now);
        return;
      }
      if (s.balls <= 0) {
        sendClientSnowState(c, now);
        return;
      }
      const toId = Number.isInteger(Number(m.to)) && Number(m.to) > 0 ? Number(m.to) : 0;
      const tx = Number(m.tx);
      const ty = Number(m.ty);
      const tz = Number(m.tz);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      s.balls -= 1;
      c.lastSnowThrowAt = now;
      savePersistedSnowInventory(getSnowShovelKey(c), s.balls, s.nextCraftAt, now);
      sendClientSnowState(c, now);

      const fx = +(c.x * 1.5 - 450).toFixed(2);
      const fz = +(c.y * 1.5 - 660).toFixed(2);
      const fy = +(((c.patrol && c.patrol.elevDm) || 0) / 10).toFixed(2);

      let hitHp = null;
      let hitKo = false;
      if (toId > 0 && toId !== c.id) {
        const tgt = clientsById.get(toId);
        if (tgt && !tgt.dead && tgt.ready && normalizeCampusId(tgt.campus) === 'xueyuanlu') {
          const tgtWx = tgt.x * 1.5 - 450;
          const tgtWz = tgt.y * 1.5 - 660;
          const dist = Math.hypot(tgtWx - fx, tgtWz - fz);
          const tgtImmune = (
            tgtWx > 1050 ||
            dist > 38 ||
            RIDE_ACT_RE.test(tgt.act || '') ||
            !!tgt.ridingDriverId ||
            !!(tgt.patrol && (tgt.patrol.flyActive || tgt.patrol.smokingUntil > now || tgt.patrol.faintUntil > now))
          );
          const ts = ensureClientSnowState(tgt);
          if (!tgtImmune && now >= ts.shieldUntil && ts.hp > 0) {
            ts.hp = Math.max(0, ts.hp - 1);
            if (ts.hp > 0 && ts.hp < SNOW_HP_MAX && ts.nextRegenAt <= 0) {
              ts.nextRegenAt = now + SNOW_HP_REGEN_MS;
            }
            if (ts.hp <= 0) {
              hitKo = true;
              ts.nextRegenAt = 0;
              ts.pendingStandupFull = true;
              if (patrol && patrol.forceSnowballFaint) {
                patrol.forceSnowballFaint(tgt, now, send);
              }
            }
            hitHp = ts.hp;
            sendClientSnowState(tgt, now);
          }
        }
      }

      broadcastSnowPacket('xueyuanlu', {
        t: 'snow',
        k: 'throw',
        from: c.id,
        fromUid: c.user ? c.user.id : 0,
        fn: '',
        fx, fy, fz,
        to: toId,
        tx: +Math.max(-350, Math.min(1050, tx)).toFixed(2),
        ty: Number.isFinite(ty) ? +Math.max(-10, Math.min(45, ty)).toFixed(2) : 1.32,
        tz: +Math.max(-850, Math.min(350, tz)).toFixed(2),
        ...(hitHp !== null ? { hp: hitHp, ko: hitKo ? 1 : 0 } : {}),
      });
      return;
    }
    return;
  }
  if (m.t === 'act') {
    if (!c.ready) return;
    if (c.patrol && (c.patrol.smokingUntil > now || c.patrol.faintUntil > now)) return;
    const rawA = String(m.a == null ? '' : m.a).trim().toLowerCase();
    // 仅允许客户端维持已由服务端授权的 pound/fly/redcard 与双人动作，绝不允许凭空伪造受控动作
    let nextA = normClientEmote(rawA, { allowRide: true });
    if (nextA !== null && DUO_SOCIAL_ACT_KINDS.has(nextA)) {
      if (!c.duoActAllow || c.duoActAllow.kind !== nextA || now > c.duoActAllow.until) {
        return;
      }
    }
    if (nextA === null) {
      if (rawA === 'pound' && c.act === 'pound') nextA = 'pound';
      else if (rawA === 'fly' && c.patrol && c.patrol.flyActive) nextA = 'fly';
      else if (rawA === 'redcard' && c.patrol && c.patrol.redCardUntil > now) nextA = 'redcard';
      else if (c.benchSeatId && rawA === c.benchSeatId) nextA = c.benchSeatId;
      else return;
    }
    if (c.benchSeatId && nextA !== c.benchSeatId) {
      releaseBenchSeat(c, false);
    }
    if (c.patrol && c.patrol.flyActive && nextA !== 'fly' && !RIDE_ACT_RE.test(nextA)) {
      return;
    }
    if (c.ridingDriverId) {
      if (!nextA) leavePassengerSeat(c, true);
      return;
    }
    if (c.carPassengers && c.carPassengers.length && (nextA !== c.act || getDriverMaxSeats(nextA, c) <= 1)) {
      ejectAllPassengers(c, 'driver_left');
    }
    if (RIDE_ACT_RE.test(nextA)) {
      releaseAllHands(c, 'vehicle', now);
      if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'vehicle' });
    }
    if (nextA !== c.act) {
      c.act = nextA;
      c.ver++;
      if (patrol) patrol.onMoveOrAction(c, now, send);
    }
    return;
  }
  if (m.t === 'vact') {
    if (!c.user || !c.vcRoom) return;
    const rawVa = String(m.a == null ? '' : m.a).trim().toLowerCase();
    const nextA = rawVa === 'hand_hold' ? 'hand_hold' : normClientEmote(rawVa, { allowRide: false });
    if (nextA === null) return;
    if (DUO_EMOTES.has(nextA)) {
      const rSet = vcRooms.get(c.vcRoom);
      let hasOther = false;
      if (rSet) {
        for (const o of rSet) {
          if (o !== c && !o.dead && (!o.user || !c.user || o.user.id !== c.user.id)) {
            hasOther = true;
            break;
          }
        }
      }
      if (!hasOther) return;
    }
    if (nextA !== c.vact) { c.vact = nextA; broadcastVcRoom(c.vcRoom); }
    return;
  }
  if (m.t === 'vstudy') {
    if (!c.user) return;
    const prev = c.vstudy || { phase: 'idle', endsAt: 0, durMin: 25, done: 0, goal: 4, away: false, awayPendingAt: 0, distractCount: 0, tags: [], seatId: '', bubbleId: '', bubbleAt: 0 };
    const phaseRaw = String(m.p ?? prev.phase ?? 'idle').trim().toLowerCase();
    const phase = (phaseRaw === 'focus' || phaseRaw === 'break') ? phaseRaw : 'idle';
    const endsAt = phase === 'idle' ? 0 : Math.max(0, Math.min(now + 4 * 3600 * 1000, Math.round(Number(m.e ?? prev.endsAt) || 0)));
    const durMin = Math.max(5, Math.min(120, Math.round(Number(m.d ?? prev.durMin) || 25)));
    const done = Math.max(0, Math.min(99, Math.round(Number(m.n ?? prev.done) || 0)));
    const goal = Math.max(1, Math.min(12, Math.round(Number(m.g ?? prev.goal) || 4)));
    const distractCount = Math.max(0, Math.min(99, Math.round(Number(m.dc ?? prev.distractCount) || 0)));
    let tags = prev.tags || [];
    if (Array.isArray(m.tg)) {
      tags = m.tg.map((x) => String(x || '').trim().toLowerCase()).filter((x) => VALID_STUDY_TAG_RE.test(x)).slice(0, 3);
    }
    const seatId = m.s !== undefined ? String(m.s || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) : (prev.seatId || '');
    let bubbleId = prev.bubbleId || '';
    let bubbleAt = Number(prev.bubbleAt || 0);
    if (m.bb !== undefined) {
      const cand = String(m.bb || '').trim().toLowerCase();
      if (VALID_STUDY_BUBBLES.has(cand)) {
        bubbleId = cand;
        bubbleAt = cand ? now : 0;
      }
    } else if (bubbleId && bubbleAt > 0 && now - bubbleAt >= STUDY_BUBBLE_TTL_MS) {
      bubbleId = '';
      bubbleAt = 0;
    }
    let away = prev.away;
    let awayPendingAt = prev.awayPendingAt || 0;
    if (phase !== 'focus') {
      away = false;
      awayPendingAt = 0;
    } else if (m.h === true) {
      if (!awayPendingAt) awayPendingAt = now;
      if (m.aw === 1 || m.aw === true) away = true;
    } else if (m.h === false) {
      away = false;
      awayPendingAt = 0;
    } else if (m.aw !== undefined) {
      away = Boolean(m.aw);
      if (!away) awayPendingAt = 0;
    }
    c.vstudy = { phase, endsAt, durMin, done, goal, away, awayPendingAt, distractCount, tags, seatId, bubbleId, bubbleAt };
    if (c.vcRoom && isStudyCapableRoom(c.vcRoom)) {
      broadcastVcRoom(c.vcRoom);
    }
    return;
  }
  if (m.t === 'vleave') { c.vact = ''; leaveVcRoom(c); return; }
  if (m.t === 'vjoin' || m.t === 'vmv') {
    if (!c.user) return;
    if (m.t === 'vjoin') {
      releaseAllHands(c, 'vc_room', now);
      if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'vc_room' });
      releaseBenchSeat(c, true);
      leavePassengerSeat(c, true);
      ejectAllPassengers(c, 'driver_left');
    }
    const room = m.t === 'vjoin' ? String(m.r || '') : c.vcRoom;
    if (!room || !VC_ROOM_RE.test(room)) return;
    if (m.t === 'vjoin' && api0 && api0.canJoinVcRoom && !api0.canJoinVcRoom(c.user.id, c.user.role, room)) {
      return send(c, { t: 'e', m: '该私密社团仅限成员进入' });
    }
    const vx = Number.isFinite(Number(m.x)) ? Math.max(-500, Math.min(500, Math.round(Number(m.x)))) : 0;
    const vz = Number.isFinite(Number(m.z)) ? Math.max(-500, Math.min(500, Math.round(Number(m.z)))) : 0;
    const vf = Number.isFinite(Number(m.f)) ? Math.max(-360, Math.min(360, Math.round(Number(m.f)))) : 0;
    const parsedVact = m.a !== undefined ? normClientEmote(m.a, { allowRide: false }) : null;
    const vact = m.a !== undefined ? (parsedVact !== null ? parsedVact : (c.vact || '')) : (m.t === 'vjoin' ? '' : (c.vact || ''));
    if (m.t === 'vjoin' && c.vcRoom !== room) {
      const wasActive = Boolean(c.ready || c.vcRoom);
      leaveVcRoom(c);
      if (!vcRooms.has(room)) vcRooms.set(room, new Set());
      vcRooms.get(room).add(c);
      c.vcRoom = room;
      if (!wasActive && c.user && c.user.id > 0) broadcastVcPresence(c.user.id, 1);
    }
    if (!c.vcRoom) return;
    c.vx = vx; c.vz = vz; c.vf = vf; c.vact = vact;
    // 进房立即同步，高频走动合并到 tick 节流广播，杜绝社区广场 O(N²) 广播风暴
    if (m.t === 'vjoin') broadcastVcRoom(c.vcRoom);
    else dirtyVcRooms.add(c.vcRoom);
    return;
  }
  if (m.t === 'vsay') {
    // 社区与社团内已全面关闭聊天功能
    return send(c, { t: 'e', m: '社区内已关闭聊天功能' });
  }
  if (m.t !== 'hi' && m.t !== 'mv') return;
  if (!okCoord(m.x) || !okCoord(m.y) || ![0, 1, 2, 3].includes(m.f)) return;
  if (typeof m.z === 'string') {
    c.zone = m.z.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24);
  }
  const nextCampus = normalizeCampusId(m.c);
  const campusChanged = nextCampus !== (c.campus || 'xueyuanlu');
  if (campusChanged) {
    c.lastTeleportAt = now;
    releaseAllHands(c, 'campus_changed', now);
    if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'campus_changed' });
    removeParkedPatrolBike(c.id, true);
    releaseBenchSeat(c, true);
    leavePassengerSeat(c, true);
    ejectAllPassengers(c, 'driver_left');
    c.campus = nextCampus;
    c.ver++;
    place(c, m.x, m.y);
    send(c, { t: 'patrol_bikes_sync', list: listParkedPatrolBikes(nextCampus, now) });
    if (SNOW_LIMITED_ACTIONS_ENABLED && nextCampus === 'xueyuanlu') {
      send(c, { t: 'snow_sync', list: listActiveSnowmen('xueyuanlu', now), hps: listSnowHpSnapshot('xueyuanlu') });
      sendClientSnowState(c, now);
    }
  }
  if (m.t === 'hi') {
    if (!c.ready) {
      const wasActive = Boolean(c.vcRoom);
      c.ready = true;
      c.lastTeleportAt = now;
      send(c, {
        t: 'w',
        id: c.id,
        uid: c.user ? c.user.id : 0,
        gid: c.pixelId || c.gid || '',
        pid: c.pixelId || '',
        c: readyCount(),
        n: '',
        cd: { world: CHAT_CD_MS.world, map: CHAT_CD_MS.map, nearby: CHAT_CD_MS.nearby, pm: 0 },
      });
      if (patrol) send(c, patrol.buildPrivatePacket(c, now));
      send(c, { t: 'patrol_bikes_sync', list: listParkedPatrolBikes(c.campus || 'xueyuanlu', now) });
      if (SNOW_LIMITED_ACTIONS_ENABLED && (c.campus || 'xueyuanlu') === 'xueyuanlu') {
        send(c, { t: 'snow_sync', list: listActiveSnowmen('xueyuanlu', now), hps: listSnowHpSnapshot('xueyuanlu') });
        sendClientSnowState(c, now);
      }
      if (!wasActive && c.user && c.user.id > 0) broadcastVcPresence(c.user.id, 1);
    }
  } else if (!c.ready) return;
  if (m.sn !== undefined) {
    const nextSn = !!m.sn;
    if (nextSn !== !!c.snowMode) {
      c.snowMode = nextSn;
      c.nv++;
      if (!c.snowMode) {
        c.onIce = false;
        if (c.act === 'skate') { c.act = ''; c.ver++; }
      }
      if (getHandCount(c) > 0) {
        const ch = getHandChain(c);
        if (!c.snowMode && ch.some((n) => n !== c && isClientOnIce(n))) {
          releaseAllHands(c, 'ice_no_snow', now);
        } else {
          syncHandComponent(ch, now);
        }
      }
    }
  }
  const prevOnIce = !!c.onIce;
  if (m.ice !== undefined) {
    const nextIce = !!(m.ice && c.snowMode);
    if (nextIce !== prevOnIce) {
      c.onIce = nextIce;
      c.nv++;
    }
  } else if (!c.snowMode && c.onIce) {
    c.onIce = false;
    c.nv++;
  }
  if (m.t === 'mv' && !campusChanged && Math.hypot(m.x - c.x, m.y - c.y) > 20) {
    c.lastTeleportAt = now;
    releaseAllHands(c, 'teleport', now);
  }
  if (m.t === 'mv' && getHandCount(c) > 0) {
    const movedTiles = m.x !== c.x || m.y !== c.y;
    const explicitMi = m.mi !== undefined ? !!m.mi : movedTiles;
    if (explicitMi) {
      handleHandHoldMoveInput(c, true, now);
    } else if (m.mi === 0 && c.hands && c.hands.moving) {
      handleHandHoldMoveInput(c, false, now);
    }
    // 若仍处于跟随状态（由链内另一位活跃移动者带动），不接受跟随者旧坐标反向覆盖
    if (getHandCount(c) > 0 && c.hands && c.hands.moverId > 0 && c.hands.moverId !== c.id) {
      return;
    }
  }
  if (c.ridingDriverId) {
    // 乘客位置严格跟随司机车体（AOI 同格防脱视野），不接受客户端反向覆盖坐标或动作
    const drv = clientsById.get(c.ridingDriverId);
    if (drv && !drv.dead && getDriverMaxSeats(drv.act) > 0) {
      if (c.x !== drv.x || c.y !== drv.y || c.f !== drv.f) {
        c.x = drv.x; c.y = drv.y; c.f = drv.f; place(c, c.x, c.y);
      }
    } else {
      leavePassengerSeat(c, true);
    }
    return;
  }
  if (c.patrol && c.patrol.carriedById > 0) {
    const ldr = clientsById.get(c.patrol.carriedById);
    if (ldr && !ldr.dead && ldr.patrol && ldr.patrol.carryPartnerId === c.id) {
      if (c.x !== ldr.x || c.y !== ldr.y || c.f !== ldr.f || c.patrol.elevDm !== ldr.patrol.elevDm) {
        c.x = ldr.x; c.y = ldr.y; c.f = ldr.f; c.patrol.elevDm = ldr.patrol.elevDm || 0;
        c.ver++; place(c, c.x, c.y);
      }
      return;
    }
    if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'leader_left' });
  }
  let nextAct = c.act || '';
  if (m.a !== undefined) {
    const rawA = String(m.a == null ? '' : m.a).trim().toLowerCase();
    let parsedA = normClientEmote(rawA, { allowRide: true });
    if (parsedA !== null && DUO_SOCIAL_ACT_KINDS.has(parsedA)) {
      if (!c.duoActAllow || c.duoActAllow.kind !== parsedA || now > c.duoActAllow.until) {
        parsedA = '';
      }
    }
    if (parsedA !== null) nextAct = parsedA;
    else if (rawA === 'pound' && c.act === 'pound') nextAct = 'pound';
    else if (rawA === 'fly' && c.patrol && c.patrol.flyActive) nextAct = 'fly';
    else if (rawA === 'redcard' && c.patrol && c.patrol.redCardUntil > now) nextAct = 'redcard';
    else if (c.benchSeatId && rawA === c.benchSeatId) nextAct = c.benchSeatId;
  }
  if (nextAct === 'skate' && !c.snowMode) nextAct = '';
  if (c.patrol) {
    if (c.patrol.smokingUntil > now) nextAct = 'smoke';
    else if (c.patrol.faintUntil > now) nextAct = 'faint';
    else if (c.patrol.flyActive && !RIDE_ACT_RE.test(nextAct)) nextAct = 'fly';
  }
  if (c.benchSeatId) {
    const seatCoord = parseBenchSeatWorldCoord(c.benchSeatId);
    const [ox, oz] = getCampusTileOrigin(c.campus);
    const mvWx = m.x * 1.5 - ox;
    const mvWz = m.y * 1.5 - oz;
    const movedAway = !seatCoord || Math.hypot(mvWx - seatCoord.sx, mvWz - seatCoord.sz) > 4.5;
    if (nextAct !== c.benchSeatId || movedAway) {
      releaseBenchSeat(c, false);
      if (BENCH_SEAT_ACT_RE.test(nextAct)) nextAct = '';
    }
  }
  const prevElev = c.patrol ? (c.patrol.elevDm || 0) : 0;
  // 非起飞状态将海拔限制在合理建筑/弹跳高度（≤28m），防止未起飞伪造 80m 高空漫步
  const maxAllowedElev = (c.patrol && c.patrol.flyActive) ? 800 : 280;
  const nextElev = (m.h !== undefined && Number.isInteger(m.h))
    ? Math.max(0, Math.min(maxAllowedElev, m.h))
    : Math.min(maxAllowedElev, prevElev);
  if (c.patrol && (nextElev >= 25 || c.patrol.flyActive || c.patrol.bounceActive)) {
    c.patrol.lastAirborneAt = now;
  }
  if (c.carPassengers && c.carPassengers.length && (nextAct !== c.act || getDriverMaxSeats(nextAct, c) <= 1)) {
    ejectAllPassengers(c, 'driver_left');
  }
  if (m.x !== c.x || m.y !== c.y || m.f !== c.f || nextAct !== c.act || nextElev !== prevElev || (!!c.onIce !== prevOnIce)) {
    c.x = m.x; c.y = m.y; c.f = m.f; c.act = nextAct;
    if (c.patrol) c.patrol.elevDm = nextElev;
    c.ver++; place(c, c.x, c.y);
    if (c.carPassengers && c.carPassengers.length) {
      for (let i = 0; i < c.carPassengers.length; i++) {
        const p = clientsById.get(c.carPassengers[i].id);
        if (p && !p.dead && p.ridingDriverId === c.id) {
          p.x = c.x; p.y = c.y; p.f = c.f; place(p, p.x, p.y);
        }
      }
    }
    if (c.patrol && c.patrol.carryPartnerId > 0) {
      const pt = clientsById.get(c.patrol.carryPartnerId);
      if (pt && !pt.dead && pt.patrol && pt.patrol.carriedById === c.id) {
        if (isClientOnIce(c) && !pt.snowMode && !c.patrol.flyActive) {
          if (patrol) patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'ice_no_snow' });
        } else {
          pt.x = c.x; pt.y = c.y; pt.f = c.f; pt.patrol.elevDm = c.patrol.elevDm || 0;
          pt.ver++; place(pt, pt.x, pt.y);
        }
      }
    }
    if (getHandCount(c) > 0) {
      propagateHandChainPosition(c, now);
    }
  } else if (m.t === 'hi') c.ver++;
  if (patrol) patrol.onMoveOrAction(c, now, send);
}
// 实时核验客户端校园身份认证状态（管理员默认放行；普通用户动态读库，认证通过后无需重连即可立即生效）
function getClientVStatus(c) {
  if (!c || !c.user) return 'none';
  if (c.user.role === 'admin') return 'student';
  return (api0 && api0.getUserVStatus) ? api0.getUserVStatus(c.user.id) : 'none';
}
// 按昵称或 8 位校园号查找当前在线用户（含大地图或虚拟社区内在线）
function findOnlineTarget(toRaw) {
  const toLower = String(toRaw || '').trim().toLowerCase();
  if (!toLower) return null;
  for (const o of clients) {
    if (o.dead || !o.user || !(o.ready || o.vcRoom)) continue;
    if (String(o.name || '').toLowerCase() === toLower || (o.gid && o.gid === toRaw)) {
      return o;
    }
  }
  return null;
}

// 私聊目标在线预检（自由聊天与私聊已关闭，统一改为预设短语）
function onPrivateCheck(c) {
  if (!c.ready) return;
  return send(c, { t: 'pm_check', ok: false, m: '私聊功能已关闭，请使用预设短语互动' });
}

// 预设短语广播：严格白名单校验 18 条预设短语，仅限 nearby 附近频道（2s CD）；所有人均可发送
async function onSay(c, m, now) {
  if (!c.ready) return;
  if (c.user && c.user.role !== 'admin' && api0 && typeof api0.getUserMuteInfo === 'function') {
    const mute = api0.getUserMuteInfo(c.user.id);
    if (mute && mute.muted) {
      const reasonSuffix = mute.reason ? `（原因：${mute.reason}）` : '';
      return send(c, { t: 'e', m: `你的账号已被禁言（剩余 ${mute.remLabel || '若干分钟'}）${reasonSuffix}` });
    }
  }
  const text = typeof m.s === 'string' ? m.s.trim() : '';
  if (!PRESET_CHAT_PHRASES.has(text)) {
    return send(c, { t: 'e', m: '当前仅支持发送预设短语' });
  }
  const ch = 'nearby';
  const cdMs = CHAT_CD_MS.nearby || 0;
  const cdUntil = (c.chatCdUntil && c.chatCdUntil.nearby) || 0;
  if (cdMs > 0 && now < cdUntil) {
    const remSec = Math.max(1, Math.ceil((cdUntil - now) / 1000));
    return send(c, { t: 'e', code: 'chat_cd', ch, remSec, m: `冷却中 ${remSec} 秒后可发出` });
  }
  const tsNow = Date.now();
  if (cdMs > 0) {
    if (!c.chatCdUntil) c.chatCdUntil = {};
    c.chatCdUntil.nearby = tsNow + cdMs;
  }
  if (api0 && api0.analytics) {
    api0.analytics.recordFeature('chat_nearby', { userId: c.user ? c.user.id : 0, vid: c.vid || '', ip: c.ip || '', ua: c.ua || '' });
  }
  const myCampus = c.campus || 'xueyuanlu';
  const senderUid = c.user ? c.user.id : 0;
  const senderGid = c.pixelId || c.gid || '';
  const pkt = { t: 'b', ch, id: c.id, uid: senderUid, gid: senderGid, pid: senderGid, n: '', s: text, ts: tsNow };
  const msgBuf = encodeFrame(pkt);
  // nearby：仅可见范围内（与 AOI CFG.radius 一致，同校区 Chebyshev 距离 ≤ radius）+ 发送者本人
  sendRaw(c, msgBuf);
  for (const o of clients) {
    if (o === c || !o.ready || (o.campus || 'xueyuanlu') !== myCampus) continue;
    if (Math.abs(o.x - c.x) <= CFG.radius && Math.abs(o.y - c.y) <= CFG.radius) {
      sendRaw(o, msgBuf);
    }
  }
}
// 私聊已关闭（自由聊天已改为预设短语）
async function onPrivateMsg(c) {
  if (!c.ready) return;
  return send(c, { t: 'e', m: '自由聊天与私聊已关闭，请使用预设短语互动' });
}
// 在线同学简表：仅供聊天输入 /ID 私聊自动补全使用（不含敏感账号与坐标，最多 40 人）
function onOnlineList(c) {
  if (!c.ready) return;
  const list = [];
  const seen = new Set();
  const selfUid = c.user ? c.user.id : 0;
  for (const o of clients) {
    if (o.dead || !o.user || !o.user.id || o.user.id === selfUid || !(o.ready || o.vcRoom)) continue;
    if (seen.has(o.user.id)) continue;
    seen.add(o.user.id);
    list.push({ id: o.user.id, n: '', g: o.pixelId || o.gid || '' });
    if (list.length >= 40) break;
  }
  send(c, { t: 'ol', list });
}
let api0 = null;
function parseFrames(c, chunk) {
  c.buf = c.buf.length ? Buffer.concat([c.buf, chunk]) : chunk;
  while (c.buf.length >= 2 && !c.dead) {
    const b0 = c.buf[0], b1 = c.buf[1], fin = b0 & 0x80, op = b0 & 0x0f;
    let len = b1 & 0x7f, off = 2;
    if (!(b1 & 0x80)) return kill(c, 1002);              // 浏览器发来的帧必须带掩码
    if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
    else if (len === 127) return kill(c, 1009);
    if (!fin || len > CFG.maxPayload) return kill(c, 1009); // 不接受分片和大消息
    if (c.buf.length < off + 4 + len) return;
    const mask = c.buf.subarray(off, off + 4), data = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) data[i] = c.buf[off + 4 + i] ^ mask[i & 3];
    c.buf = c.buf.subarray(off + 4 + len);
    if (op === 1) onText(c, data.toString('utf8'));
    else if (op === 8) return kill(c, 1000);
    else if (op === 9) c.sock.write(frame(0x8A, data));
    else if (op !== 10) return kill(c, 1003);
  }
}
function readyCount() { let n = 0; for (const c of clients) if (c.ready) n++; return n; }

function gather(c) {  // 从自己所在校区格子开始一圈圈往外找，严格按校区隔离（学院路与沙河 3D 视野绝不串人）
  const out = [], cx = (c.x / CFG.cell) | 0, cy = (c.y / CFG.cell) | 0, R = Math.ceil(CFG.radius / CFG.cell);
  const myCampus = c.campus || 'xueyuanlu';
  for (let d = 0; d <= R; d++) {
    for (let gy = cy - d; gy <= cy + d; gy++) for (let gx = cx - d; gx <= cx + d; gx++) {
      if (Math.max(Math.abs(gx - cx), Math.abs(gy - cy)) !== d) continue;
      const s = grid.get(cellKeyOf(gx, gy, myCampus)); if (!s) continue;
      for (const o of s) {
        if (o === c || !o.ready || (o.campus || 'xueyuanlu') !== myCampus || (c.user && o.user && o.user.id === c.user.id) || Math.abs(o.x - c.x) > CFG.radius || Math.abs(o.y - c.y) > CFG.radius) continue;
        out.push(o); if (out.length >= CFG.maxNear) return out;
      }
    }
  }
  return out;
}
let tickNo = 0, lastTotal = -1, lastTotalSentAt = 0;
function tick() {
  const t0 = performance.now(), now = Date.now(); tickNo++;
  const curTotal = readyCount();
  const shouldBroadcastTotal = (curTotal !== lastTotal && now - lastTotalSentAt >= 1000) || (tickNo % 33 === 0);
  let totalBuf = null;
  if (shouldBroadcastTotal) {
    lastTotal = curTotal;
    lastTotalSentAt = now;
    totalBuf = encodeFrame({ t: 'n', c: curTotal });
  }
  if (patrol) {
    for (const c of [...clients]) {
      if (!c.dead && c.ready) {
        patrol.tickClient(c, now, send);
        if (c.patrol && c.patrol.carryPartnerId > 0 && !c.patrol.flyActive && c.patrol.carryMode !== 'walk') {
          patrol.stopCarry(c, now, { clientsById, sendFn: send, reason: 'buff_off' });
        }
        // 若执勤者失去校园卫士身份，立刻回收其原地停放的执勤车
        if (parkedPatrolBikes.has(c.id) && c.patrol && Math.max(c.patrol.points || 0, c.patrol.totalCatches || 0) < 50) {
          removeParkedPatrolBike(c.id, true);
        }
        tickClientSnowState(c, now);
      }
    }
  }
  if (parkedPatrolBikes.size) {
    for (const [ownerId, b] of [...parkedPatrolBikes.entries()]) {
      if (now >= b.expiresAt) removeParkedPatrolBike(ownerId, true);
    }
  }
  if (snowmenStore.size && now - lastSnowSweepAt >= 5000) {
    lastSnowSweepAt = now;
    sweepExpiredSnowmen(now, true);
  }
  tickHandChains(now);
  for (const c of [...clients]) {
    if (now - c.lastMsg > CFG.idleMs) { kill(c, 1001); continue; }
    if (!c.ready) continue;
    const near = gather(c), seen = new Set(), u = [], g = []; let n = null;
    for (const o of near) {
      seen.add(o.id); const k = c.known.get(o.id);
      if (!k || k[1] !== o.nv) {
        const basePt = patrol ? patrol.buildPublicBadge(o.patrol, now) : null;
        const hasHands = !!(o.hands && (o.hands.left > 0 || o.hands.right > 0));
        const hasSnowFlags = !!(o.snowMode || isClientOnIce(o));
        const pt = (hasHands || hasSnowFlags)
          ? {
              ...(basePt || {}),
              ...(hasHands ? { hl: o.hands.left || 0, hr: o.hands.right || 0, ha: o.hands.anchorId || 0, hm: o.hands.moverId || 0 } : {}),
              ...(o.snowMode ? { sn: 1 } : {}),
              ...(isClientOnIce(o) ? { ice: 1 } : {}),
            }
          : basePt;
        const uid = (o.user && o.user.id) ? Number(o.user.id) : 0;
        const gid = o.pixelId || o.gid || '';
        (n || (n = {}))[o.id] = ['', o.skin || 0, '', pt || null, uid, gid];
      }
      const outAct = (o.carPassengers && o.carPassengers.length && getDriverMaxSeats(o.act, o) > 1)
        ? `${o.act}:${1 + o.carPassengers.length}`
        : (o.act || '');
      const elevDm = (o.patrol && o.patrol.elevDm > 0) ? o.patrol.elevDm : 0;
      if (!k || k[0] !== o.ver) u.push(elevDm > 0 ? [o.id, o.x, o.y, o.f, outAct, elevDm] : [o.id, o.x, o.y, o.f, outAct]);
      if (!k || k[0] !== o.ver || k[1] !== o.nv) c.known.set(o.id, [o.ver, o.nv]);
    }
    for (const id of c.known.keys()) if (!seen.has(id)) { g.push(id); c.known.delete(id); }
    if (u.length || g.length || n) { const m = { t: 's' }; if (u.length) m.u = u; if (n) m.n = n; if (g.length) m.g = g; send(c, m); }
    if (totalBuf) sendRaw(c, totalBuf);
  }
  // 服务端权威 8 秒切屏计时器：即使手机后台挂起 JS，8 秒后仍自动向全室学习搭子广播「⚠ 切屏离开中」
  for (const [room, set] of vcRooms.entries()) {
    if (!isStudyCapableRoom(room)) continue;
    for (const o of set) {
      if (o.dead || !o.vstudy) continue;
      if (o.vstudy.phase === 'focus' && !o.vstudy.away && o.vstudy.awayPendingAt > 0 && now - o.vstudy.awayPendingAt >= STUDY_AWAY_GRACE_MS) {
        o.vstudy.away = true;
        dirtyVcRooms.add(room);
      }
    }
  }
  if (dirtyVcRooms.size) {
    for (const room of [...dirtyVcRooms]) broadcastVcRoom(room);
  }
  const dt = performance.now() - t0; W.tickSum += dt; W.tickMax = Math.max(W.tickMax, dt); W.ticks++;
  if (now - W.t0 >= 5000) {
    const s = (now - W.t0) / 1000;
    last = { inPerSec: Math.round(W.in / s), outPerSec: Math.round(W.out / s), bytesPerSec: Math.round(W.bytes / s),
      tickAvgMs: +(W.tickSum / W.ticks).toFixed(2), tickMaxMs: +W.tickMax.toFixed(2) };
    Object.assign(W, { in: 0, out: 0, bytes: 0, tickSum: 0, tickMax: 0, ticks: 0, t0: now });
  }
}

function attach(server, api) {
  api0 = api || null;
  if (api0 && api0.db) initSnowmenStore(api0.db);
  patrol = createPatrolManager(api && api.db ? api.db : null);
  server.on('upgrade', (req, sock, head) => {
    const upPath = req.url.split('?')[0];
    if (upPath === '/__shooter') return; // 由独立模块 tools/shooter-online.js 接管
    if (upPath !== CFG.path || String(req.headers.upgrade).toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) return sock.destroy();
    const origin = req.headers.origin;  // 只接受本站页面发起的连接：防止别的网站借用户的登录态连进来
    if (origin) { try { if (new URL(origin).host !== req.headers.host) return sock.destroy(); } catch (e) { return sock.destroy(); } }
    const user = api ? api.userOf(req) : null;
    const ip = (CFG.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
    let reqVid = '';
    let reqDev = '';
    try {
      const uq = new URL(req.url, 'http://x').searchParams;
      reqVid = String(uq.get('vid') || '').trim().slice(0, 40);
      reqDev = String(uq.get('dev') || '').trim().slice(0, 16);
    } catch {}
    // 同一已登录账号只保留最新一条实时联机连接：先顶掉同账号旧连接及同浏览器升级前的残留游客连接（4001），彻底杜绝幽灵重影
    if (user && user.id) {
      const oldSet = clientsByUserId.get(user.id);
      if (oldSet && oldSet.size) {
        for (const old of [...oldSet]) kill(old, 4001);
      }
      if (reqVid) {
        for (const old of [...clients]) {
          if (!old.dead && !old.user && old.vid && old.vid === reqVid) {
            kill(old, 4001);
          }
        }
      }
    }
    if (clients.size >= CFG.maxClients || (perIp.get(ip) || 0) >= CFG.maxPerIp) { sock.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n'); return; }
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    const now = Date.now();
    const reqUa = String(req.headers['user-agent'] || '').slice(0, 180);
    const initPixelId = (user && user.pixelId) ? String(user.pixelId) : generateRandomPixelId();
    const c = { id: nextId++, sock, ip, user, buf: Buffer.alloc(0), name: user ? user.name : '访客', gid: user ? (user.gid || '') : '', pixelId: initPixelId, skin: user && api && api.skinOf ? api.skinOf(user.id) : null, nv: 1, x: 0, y: 0, f: 0, act: '', vact: '', campus: 'xueyuanlu', zone: '', vcRoom: null, ver: 0, ready: false, dead: false,
      vid: reqVid, device: reqDev, ua: reqUa, connectedAt: now, lastAccruedAt: now, lastTeleportAt: now, lastParkBikeAt: 0,
      carPassengers: [], ridingDriverId: 0, ridingSeat: 0,
      cellKey: null, lastSay: 0, chatCdUntil: { world: 0, map: 0 }, known: new Map(), lastMsg: now, tokens: CFG.maxMsgPerSec, lastRefill: now };
    clients.add(c); clientsById.set(c.id, c); addUserClient(c); perIp.set(ip, (perIp.get(ip) || 0) + 1);
    if (patrol) patrol.loadForClient(c);
    if (api && api.analytics) {
      api.analytics.recordWsConnect({ userId: user ? user.id : 0, vid: reqVid, ip, ua: reqUa, device: reqDev, ts: now });
    }
    sock.on('data', d => parseFrames(c, d));
    sock.on('end', () => kill(c));
    sock.on('close', () => kill(c));
    sock.on('error', () => kill(c));
    if (head && head.length) parseFrames(c, head);
  });
  setInterval(tick, CFG.tickMs);
  if (api) {
    // 发帖前核对：这个账号此刻是否真的站在留言的位置附近（null = 没有在线连接）
    api.hooks.isNear = (uid, x, y, r) => {
      const set = clientsByUserId.get(uid);
      if (!set || !set.size) return null;
      let conn = false;
      for (const c of set) if (!c.dead && c.ready) { conn = true; if (Math.abs(c.x - x) <= r && Math.abs(c.y - y) <= r) return true; }
      return conn ? false : null;
    };
    api.hooks.areUsersNear = (uidA, uidB, maxMeters = 8.5) => {
      const setA = clientsByUserId.get(uidA);
      const setB = clientsByUserId.get(uidB);
      if (!setA || !setA.size || !setB || !setB.size) return false;
      const limit = Math.max(1, Number(maxMeters) || 8.5);
      for (const ca of setA) {
        if (ca.dead || !ca.ready) continue;
        const campA = ca.campus || 'xueyuanlu';
        for (const cb of setB) {
          if (cb.dead || !cb.ready) continue;
          if ((cb.campus || 'xueyuanlu') !== campA) continue;
          if (Math.hypot((ca.x - cb.x) * 1.5, (ca.y - cb.y) * 1.5) <= limit) return true;
        }
      }
      return false;
    };
    api.hooks.broadcastVcChannel = (channelId, clubId, msg) => {
      const targetRoom = clubId > 0 ? `club:${clubId}` : 'plaza';
      const set = vcRooms.get(targetRoom);
      if (!set || !set.size) return;
      const buf = encodeFrame({ t: 'vch', cid: channelId, clubId, msg });
      for (const o of set) if (!o.dead && o.user) sendRaw(o, buf);
    };
    api.hooks.getStudyLiveSnapshot = () => {
      const members = [];
      const seenUids = new Set();
      const nowSnap = Date.now();
      const mapStudy = (st) => (st ? {
        phase: st.phase || 'idle',
        endsAt: Number(st.endsAt || 0),
        durMin: Number(st.durMin || 25),
        done: Number(st.done || 0),
        goal: Number(st.goal || 4),
        away: Boolean(st.away),
        distractCount: Number(st.distractCount || 0),
        tags: Array.isArray(st.tags) ? st.tags : [],
        seatId: st.seatId || '',
        bubbleId: (st.bubbleId && (!st.bubbleAt || nowSnap - Number(st.bubbleAt) < STUDY_BUBBLE_TTL_MS)) ? st.bubbleId : '',
      } : null);
      for (const [room, set] of vcRooms.entries()) {
        if (!isStudyCapableRoom(room)) continue;
        for (const o of set) {
          if (o.dead || !o.user) continue;
          seenUids.add(Number(o.user.id));
          members.push({
            wsId: o.id,
            userId: o.user.id,
            room,
            isPrivateCabin: false,
            study: mapStudy(o.vstudy),
          });
        }
      }
      // 同步采集在个人小屋或逛校园悬浮番茄中专注/休息的好友（严格打标 isPrivateCabin，仅对已互加好友可见）
      for (const [uid, set] of clientsByUserId.entries()) {
        if (seenUids.has(Number(uid)) || !set || !set.size) continue;
        for (const o of set) {
          if (o.dead || !o.user || !o.vstudy) continue;
          if (o.vstudy.phase !== 'focus' && o.vstudy.phase !== 'break') continue;
          seenUids.add(Number(uid));
          members.push({
            wsId: o.id,
            userId: o.user.id,
            room: 'home:focus',
            isPrivateCabin: true,
            study: mapStudy(o.vstudy),
          });
          break;
        }
      }
      return { members };
    };
    api.hooks.syncUserStudyTags = (uid, tags) => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size) return;
      const cleanTags = Array.isArray(tags) ? tags.slice(0, 3) : [];
      for (const c of set) {
        if (c.dead || !c.vcRoom || !isStudyCapableRoom(c.vcRoom)) continue;
        if (!c.vstudy) {
          c.vstudy = { phase: 'idle', endsAt: 0, durMin: 25, done: 0, goal: 4, away: false, awayPendingAt: 0, distractCount: 0, tags: cleanTags, seatId: '', bubbleId: '', bubbleAt: 0 };
        } else {
          c.vstudy.tags = cleanTags;
        }
        broadcastVcRoom(c.vcRoom);
      }
    };
    api.hooks.broadcastStudyCheer = ({ fromUserId, toUserId, roomKey, at, fromLabel, fromTag, fromStreak, fromIsFriend }) => {
      const targetSet = clientsByUserId.get(Number(toUserId));
      let room = String(roomKey || '');
      if (targetSet) {
        for (const tc of targetSet) {
          if (!tc.dead && tc.vcRoom && isStudyCapableRoom(tc.vcRoom)) {
            room = tc.vcRoom;
            break;
          }
        }
      }
      const pkt = {
        t: 'vcheer',
        from: Number(fromUserId),
        to: Number(toUserId),
        r: room,
        at: Number(at || Date.now()),
        fn: String(fromLabel || '').slice(0, 32),
        ft: String(fromTag || '').slice(0, 20),
        fs: Math.max(0, Number(fromStreak || 0)),
        fr: fromIsFriend ? 1 : 0,
      };
      let deliveredToTarget = false;
      if (room && vcRooms.has(room)) {
        const buf = encodeFrame(pkt);
        for (const o of vcRooms.get(room)) {
          if (!o.dead && o.user) {
            sendRaw(o, buf);
            if (Number(o.user.id) === Number(toUserId)) deliveredToTarget = true;
          }
        }
      }
      if (!deliveredToTarget && targetSet) {
        for (const tc of targetSet) if (!tc.dead) send(tc, pkt);
      }
    };
    api.hooks.getUserPresence = (uid) => {
      const set = clientsByUserId.get(uid);
      if (!set || !set.size) return null;
      for (const c of set) {
        if (!c.dead && (c.ready || c.vcRoom)) {
          const cid = normalizeCampusId(c.campus);
          const ox = (cid === 'shahe' || cid === 'hangzhou' || cid === 'baimahu') ? 600 : 450;
          const oz = (cid === 'shahe' || cid === 'hangzhou' || cid === 'baimahu') ? 600 : 660;
          return {
            online: true,
            campus: cid,
            tileX: c.x,
            tileY: c.y,
            wx: +(c.x * 1.5 - ox).toFixed(1),
            wz: +(c.y * 1.5 - oz).toFixed(1),
            zone: c.zone || '',
            vcRoom: c.vcRoom || null,
            lastSeen: c.lastMsg,
          };
        }
      }
      return null;
    };
    api.hooks.updateUserPixelId = (uid, nextPixelId) => {
      const set = clientsByUserId.get(uid);
      if (!set || !set.size) return;
      for (const c of set) {
        if (!c.dead) {
          c.pixelId = String(nextPixelId || '');
          if (c.user) c.user.pixelId = c.pixelId;
          c.nv++;
          if (c.vcRoom) broadcastVcRoom(c.vcRoom);
          send(c, { t: 'pid_sync', pid: c.pixelId });
        }
      }
    };
    api.hooks.updateUserName = (uid, nextName, opts = null) => {
      const set = clientsByUserId.get(uid);
      if (!set || !set.size) return;
      for (const c of set) {
        if (!c.dead) {
          c.name = nextName;
          c.user.name = nextName;
          c.nv++;
          if (c.vcRoom) broadcastVcRoom(c.vcRoom);
          if (opts && opts.forced) {
            send(c, { t: 'renamed', n: nextName, m: `你的 ID（昵称）已被管理员重置为「${nextName}」` });
          } else if (opts && opts.approved) {
            send(c, { t: 'renamed', n: nextName, approved: true, m: `你的改名申请已审核通过，新 ID「${nextName}」已生效！` });
          }
        }
      }
    };
    api.hooks.notifyUser = (uid, pkt) => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size || !pkt) return false;
      let sent = false;
      for (const c of set) {
        if (!c.dead) { send(c, pkt); sent = true; }
      }
      return sent;
    };
    api.hooks.kickUser = (uid, reason = '账号已被封禁，连接已断开') => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size) return 0;
      let kicked = 0;
      for (const c of [...set]) {
        if (!c.dead) {
          try { send(c, { t: 'e', m: reason }); } catch {}
          kill(c, 4003);
          kicked++;
        }
      }
      return kicked;
    };
    api.hooks.syncBounceReward = (uid, delta = 30, reasonLabel = '贡献') => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size || !patrol) return false;
      const now = Date.now();
      const addSec = Math.max(0, Number(delta || 30));
      for (const c of set) {
        if (!c.dead && c.patrol) {
          c.patrol.bounceSec = +(Math.max(0, Number(c.patrol.bounceSec) || 0) + addSec).toFixed(2);
          send(c, patrol.buildPrivatePacket(c, now));
          send(c, { t: 'patrol_reward', reward: 'bounce', delta: addSec, reason: reasonLabel, bounceSec: c.patrol.bounceSec });
        }
      }
      return true;
    };
    api.hooks.syncPoundReward = (uid, delta = 1, reasonLabel = '贡献') => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size || !patrol) return false;
      const now = Date.now();
      for (const c of set) {
        if (!c.dead && c.patrol) {
          c.patrol.poundCount = Math.max(0, Math.floor(c.patrol.poundCount || 0)) + Number(delta || 1);
          send(c, patrol.buildPrivatePacket(c, now));
          send(c, { t: 'patrol_reward', reward: 'pound', delta: Number(delta || 1), reason: reasonLabel, poundCount: c.patrol.poundCount });
        }
      }
      return true;
    };
    api.hooks.syncPointReward = (uid, info = {}) => {
      const set = clientsByUserId.get(Number(uid));
      if (!set || !set.size || !patrol) return false;
      const now = Date.now();
      for (const c of set) {
        if (!c.dead && c.patrol) {
          c.patrol.points = Math.max(0, Math.floor(Number(info.points) || (c.patrol.points + 1)));
          c.patrol.totalCatches = Math.max(0, Math.floor(Number(info.totalCatches) || (c.patrol.totalCatches + 1)));
          if (Number.isFinite(Number(info.flySec))) c.patrol.flySec = Math.max(0, Number(info.flySec));
          c.nv++;
          c.ver++;
          send(c, patrol.buildPrivatePacket(c, now));
          send(c, {
            t: 'patrol_reward',
            reward: 'point',
            delta: 1,
            reason: String(info.reasonLabel || '违规举报'),
            points: c.patrol.points,
            flyGranted: Number(info.flyGranted) || 0,
            unlockedGold: !!info.unlockedGold,
            unlockedGuardian: !!info.unlockedGuardian,
          });
        }
      }
      return true;
    };
    api.hooks.getOnlineUserIds = () => {
      const ids = [];
      for (const [uid, set] of clientsByUserId) {
        for (const c of set) {
          if (!c.dead && (c.ready || c.vcRoom)) {
            ids.push(uid);
            break;
          }
        }
      }
      return ids;
    };
    api.hooks.getOnlineBreakdown = (accrueNow = 0) => {
      let total = 0, loggedIn = 0, guests = 0, campus = 0, community = 0;
      const zoneCounts = new Map();
      const accrued = [];
      for (const c of clients) {
        if (c.dead) continue;
        total++;
        if (c.user && c.user.id > 0) loggedIn++;
        else guests++;
        if (c.vcRoom) {
          community++;
          const zLbl = c.vcRoom === 'plaza' ? '虚拟社区 · 广场' : '虚拟社区 · 社团空间';
          zoneCounts.set(zLbl, (zoneCounts.get(zLbl) || 0) + 1);
        } else {
          campus++;
          const zLbl = (c.zone && c.zone.trim()) ? c.zone.trim() : '主校园漫游';
          zoneCounts.set(zLbl, (zoneCounts.get(zLbl) || 0) + 1);
        }
        if (accrueNow > 0 && c.connectedAt) {
          const sec = Math.max(0, Math.min(120, Math.round((accrueNow - (c.lastAccruedAt || c.connectedAt)) / 1000)));
          c.lastAccruedAt = accrueNow;
          if (sec > 0) {
            accrued.push({
              userId: c.user ? Number(c.user.id || 0) : 0,
              vid: c.vid || '',
              ip: c.ip || '',
              ua: c.ua || '',
              device: c.device || '',
              sec,
            });
          }
        }
      }
      const zones = Array.from(zoneCounts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
      return { total, loggedIn, guests, campus, community, zones, accrued };
    };
  }
}
function stats() {
  const mem = process.memoryUsage();
  return { clients: clients.size, ready: readyCount(), cells: grid.size, ...last, rssMB: Math.round(mem.rss / 1048576), config: CFG };
}
module.exports = { attach, stats, CFG };
