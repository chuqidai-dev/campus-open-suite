// 校园禁烟与秩序玩法 / 抓捕奖励 / 起飞 / 吸烟 / 弹跳 / 校园卫士 / 防刷分 · 服务端权威逻辑模块

const TILE_M = 1.5;
const OX_XYL = 450;
const OZ_XYL = 660;

const SMOKE_DURATION_MS = 15 * 1000;   // 吸烟 15 秒不可打断
const SMOKE_CD_MS = 600 * 1000;        // 吸烟冷却 10 分钟
const SMOKE_PENALTY_MS = 180 * 1000;   // 吸烟被抓后 3 分钟禁止吸烟且只能走路
const SMOKE_SMELL_MS = 60 * 1000;      // 吸完烟后获得 1 分钟「烟味」debuff（周围 10 米的人自动捂鼻）
const POUND_GRANT_COUNT = 3;           // 吸烟成功获得 3 次捶地动作次数（可累计）
const BOUNCE_GRANT_SEC = 30;           // 共创/提BUG采纳获得 30 秒弹跳 BUFF（可累计）
const FLY_GRANT_SEC = 60;              // 每满 5 点获得 60 秒起飞时间（可累计）
const GOLD_NAME_POINTS = 5;            // 满 5 点名字变金 + 起飞奖励
const GUARDIAN_POINTS = 50;            // 满 50 点获得「校园卫士」称号 + 执勤摩托涂装与停放特权
const CRIME_PENALTY_POINTS = 5;        // 每次吸烟违纪扣除 5 点积分（最低扣至 0，不再全部清零）
const FAINT_DURATION_MS = 2 * 1000;    // 高空坠落超 2 层昏倒 2 秒
const ARREST_MAX_DIST_M = 4.2;         // 服务端抓捕距离上限（前端 2.4m 提示，服务端留网络移动容差）
const ARREST_ELEV_MAX_DM = 35;         // 服务端抓捕/牵手最大高度差 3.5m（防高空隔空抓捕或地面抓屋顶）
const TELEPORT_ACTION_GUARD_MS = 2500; // 大幅瞬移后 2.5s 内禁抓捕/牵手（防 WS 瞬移贴脸秒抓外挂）
const PAIR_ARREST_CD_MS = 10 * 60 * 1000; // 同一执法者对同一目标 10 分钟内最多计 1 点（防三号轮刷）
const CAPTURER_ARREST_GAP_MS = 3000;   // 同一执法者计分抓捕最小间隔 3s
const CAPTURER_BURST_WIN_MS = 10 * 60 * 1000;
const CAPTURER_BURST_MAX = 12;         // 单人 10 分钟内最多计 12 点（防脚本刷分）
const CARRY_RELEASE_CD_MS = 3000;      // 松手后 3s 内禁立即强牵同一人（防反复拉扯骚扰）
const GUEST_VID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function getHonorPoints(st) {
  if (!st) return 0;
  return Math.max(Math.max(0, Math.floor(st.points || 0)), Math.max(0, Math.floor(st.totalCatches || 0)));
}

function tileToWorld(campusId, gx, gy) {
  const isAlt = campusId === 'shahe' || campusId === 'hangzhou' || campusId === 'baimahu';
  const ox = isAlt ? 600 : OX_XYL;
  const oz = isAlt ? 600 : OZ_XYL;
  return [gx * TILE_M - ox, gy * TILE_M - oz];
}

function parseVehicleAct(act) {
  const s = String(act || '');
  if (/^rc:[sumndbg]:[0-9a-f]{6}$/.test(s)) return { driving: true, kind: 'car', isScooter: false };
  if (/^rs:[0-9a-f]{6}$/.test(s)) return { driving: true, kind: 'scooter', isScooter: true };
  if (/^rb:[0-9a-f]{6}$/.test(s)) return { driving: true, kind: 'bike', isScooter: false };
  if (/^rp:\d+:[1-3]$/.test(s)) return { driving: false, passenger: true, kind: 'passenger', isScooter: false };
  return { driving: false, passenger: false, kind: '', isScooter: false };
}

function ensurePatrolTables(db) {
  if (!db) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS player_patrol_state(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      points INTEGER NOT NULL DEFAULT 0,
      total_catches INTEGER NOT NULL DEFAULT 0,
      fly_sec REAL NOT NULL DEFAULT 0,
      bounce_sec REAL NOT NULL DEFAULT 0,
      pound_count INTEGER NOT NULL DEFAULT 0,
      smoke_cd_until INTEGER NOT NULL DEFAULT 0,
      no_veh_until INTEGER NOT NULL DEFAULT 0,
      no_smoke_until INTEGER NOT NULL DEFAULT 0,
      smell_until INTEGER NOT NULL DEFAULT 0,
      last_caught_by TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS guest_patrol_state(
      guest_key TEXT PRIMARY KEY,
      points INTEGER NOT NULL DEFAULT 0,
      total_catches INTEGER NOT NULL DEFAULT 0,
      fly_sec REAL NOT NULL DEFAULT 0,
      bounce_sec REAL NOT NULL DEFAULT 0,
      pound_count INTEGER NOT NULL DEFAULT 0,
      smoke_cd_until INTEGER NOT NULL DEFAULT 0,
      no_smoke_until INTEGER NOT NULL DEFAULT 0,
      smell_until INTEGER NOT NULL DEFAULT 0,
      last_caught_by TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS patrol_reward_log(
      source_key TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      reward TEXT NOT NULL DEFAULT 'bounce',
      created INTEGER NOT NULL DEFAULT 0
    );
  `);
  if (!db.prepare("SELECT 1 FROM pragma_table_info('player_patrol_state') WHERE name = 'pound_count'").get()) {
    db.exec('ALTER TABLE player_patrol_state ADD COLUMN pound_count INTEGER NOT NULL DEFAULT 0');
  }
  if (!db.prepare("SELECT 1 FROM pragma_table_info('player_patrol_state') WHERE name = 'smell_until'").get()) {
    db.exec('ALTER TABLE player_patrol_state ADD COLUMN smell_until INTEGER NOT NULL DEFAULT 0');
  }
}

/**
 * 反馈 BUG 或提供共创素材被采纳时，向作者发放 +30s 弹跳 BUFF（按 sourceKey 幂等防重复发放）
 */
function grantBounceReward(db, userId, sourceKey, reasonLabel = '贡献', onGrantedOnline = null) {
  const uid = Number(userId);
  const key = String(sourceKey || '').trim().slice(0, 80);
  if (!db || !Number.isInteger(uid) || uid <= 0 || !key) return { ok: false, granted: false };
  try {
    ensurePatrolTables(db);
    const exists = db.prepare('SELECT 1 FROM patrol_reward_log WHERE source_key = ?').get(key);
    if (exists) return { ok: true, granted: false, duplicate: true };
    const now = Date.now();
    db.prepare("INSERT INTO patrol_reward_log(source_key, user_id, reward, created) VALUES(?, ?, 'bounce', ?)").run(key, uid, now);
    db.prepare(`
      INSERT INTO player_patrol_state(user_id, bounce_sec, updated_at)
      VALUES(?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        bounce_sec = bounce_sec + excluded.bounce_sec,
        updated_at = excluded.updated_at
    `).run(uid, BOUNCE_GRANT_SEC, now);
    if (typeof onGrantedOnline === 'function') {
      try { onGrantedOnline(uid, BOUNCE_GRANT_SEC, reasonLabel); } catch {}
    }
    return { ok: true, granted: true, userId: uid, delta: BOUNCE_GRANT_SEC };
  } catch (e) {
    console.error('[patrol] grantBounceReward error:', e.message);
    return { ok: false, granted: false };
  }
}

/**
 * 向玩家发放 +N 次限定动作「捶地」（按 sourceKey 幂等防重复发放，保留兼容导出）
 */
function grantPoundReward(db, userId, sourceKey, reasonLabel = '贡献', onGrantedOnline = null) {
  const uid = Number(userId);
  const key = String(sourceKey || '').trim().slice(0, 80);
  if (!db || !Number.isInteger(uid) || uid <= 0 || !key) return { ok: false, granted: false };
  try {
    ensurePatrolTables(db);
    const exists = db.prepare('SELECT 1 FROM patrol_reward_log WHERE source_key = ?').get(key);
    if (exists) return { ok: true, granted: false, duplicate: true };
    const now = Date.now();
    db.prepare("INSERT INTO patrol_reward_log(source_key, user_id, reward, created) VALUES(?, ?, 'pound', ?)").run(key, uid, now);
    db.prepare(`
      INSERT INTO player_patrol_state(user_id, pound_count, updated_at)
      VALUES(?, 1, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        pound_count = pound_count + 1,
        updated_at = excluded.updated_at
    `).run(uid, now);
    if (typeof onGrantedOnline === 'function') {
      try { onGrantedOnline(uid, 1, reasonLabel); } catch {}
    }
    return { ok: true, granted: true, userId: uid, delta: 1 };
  } catch (e) {
    console.error('[patrol] grantPoundReward error:', e.message);
    return { ok: false, granted: false };
  }
}

/**
 * 违规举报经后台核实属实后，向【首位】有效执法举报人发放 +1 执法金点（满 5 点自动 +60s 起飞时间并解锁金名，满 50 点解锁「校园卫士」）
 * 按 incidentKey 严格幂等去重，保证同一违规行为仅首位执法者可获得奖励！
 */
function grantPatrolPointReward(db, userId, incidentKey, reasonLabel = '违规举报', onGrantedOnline = null) {
  const uid = Number(userId);
  const key = String(incidentKey || '').trim().slice(0, 120);
  if (!db || !Number.isInteger(uid) || uid <= 0 || !key) return { ok: false, granted: false };
  try {
    ensurePatrolTables(db);
    const exists = db.prepare('SELECT user_id FROM patrol_reward_log WHERE source_key = ?').get(key);
    if (exists) {
      return { ok: true, granted: false, duplicate: true, firstUserId: Number(exists.user_id || 0) };
    }
    const now = Date.now();
    const cur = db.prepare('SELECT points, total_catches, fly_sec FROM player_patrol_state WHERE user_id = ?').get(uid);
    const nextPoints = Math.max(0, Number(cur?.points || 0)) + 1;
    const nextCatches = Math.max(0, Number(cur?.total_catches || 0)) + 1;
    const flyGranted = 0;
    const nextFlySec = +Math.max(0, Number(cur?.fly_sec || 0)).toFixed(2);
    const unlockedGold = nextPoints === GOLD_NAME_POINTS;
    const unlockedGuardian = nextPoints === GUARDIAN_POINTS;

    db.prepare("INSERT INTO patrol_reward_log(source_key, user_id, reward, created) VALUES(?, ?, 'point', ?)").run(key, uid, now);
    db.prepare(`
      INSERT INTO player_patrol_state(user_id, points, total_catches, fly_sec, updated_at)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        points = excluded.points,
        total_catches = excluded.total_catches,
        fly_sec = excluded.fly_sec,
        updated_at = excluded.updated_at
    `).run(uid, nextPoints, nextCatches, nextFlySec, now);

    if (typeof onGrantedOnline === 'function') {
      try {
        onGrantedOnline(uid, {
          points: nextPoints,
          totalCatches: nextCatches,
          flySec: nextFlySec,
          flyGranted,
          unlockedGold,
          unlockedGuardian,
          reasonLabel,
        });
      } catch {}
    }
    return {
      ok: true,
      granted: true,
      userId: uid,
      points: nextPoints,
      flySec: nextFlySec,
      flyGranted,
      unlockedGold,
      unlockedGuardian,
    };
  } catch (e) {
    console.error('[patrol] grantPatrolPointReward error:', e.message);
    return { ok: false, granted: false };
  }
}

function createPatrolManager(db) {
  let Q = null;
  if (db) {
    ensurePatrolTables(db);
    Q = {
      get: db.prepare('SELECT points, total_catches, fly_sec, bounce_sec, pound_count, smoke_cd_until, no_smoke_until, smell_until, last_caught_by FROM player_patrol_state WHERE user_id = ?'),
      upsert: db.prepare(`
        INSERT INTO player_patrol_state(user_id, points, total_catches, fly_sec, bounce_sec, pound_count, smoke_cd_until, no_veh_until, no_smoke_until, smell_until, last_caught_by, updated_at)
        VALUES(?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          points = excluded.points,
          total_catches = excluded.total_catches,
          fly_sec = excluded.fly_sec,
          bounce_sec = excluded.bounce_sec,
          pound_count = excluded.pound_count,
          smoke_cd_until = excluded.smoke_cd_until,
          no_veh_until = 0,
          no_smoke_until = excluded.no_smoke_until,
          smell_until = excluded.smell_until,
          last_caught_by = excluded.last_caught_by,
          updated_at = excluded.updated_at
      `),
      getGuest: db.prepare('SELECT points, total_catches, fly_sec, bounce_sec, pound_count, smoke_cd_until, no_smoke_until, smell_until, last_caught_by FROM guest_patrol_state WHERE guest_key = ?'),
      upsertGuest: db.prepare(`
        INSERT INTO guest_patrol_state(guest_key, points, total_catches, fly_sec, bounce_sec, pound_count, smoke_cd_until, no_smoke_until, smell_until, last_caught_by, updated_at)
        VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(guest_key) DO UPDATE SET
          points = excluded.points,
          total_catches = excluded.total_catches,
          fly_sec = excluded.fly_sec,
          bounce_sec = excluded.bounce_sec,
          pound_count = excluded.pound_count,
          smoke_cd_until = excluded.smoke_cd_until,
          no_smoke_until = excluded.no_smoke_until,
          smell_until = excluded.smell_until,
          last_caught_by = excluded.last_caught_by,
          updated_at = excluded.updated_at
      `),
      delGuest: db.prepare('DELETE FROM guest_patrol_state WHERE guest_key = ?'),
    };
  }

  const guestPenaltyByKey = new Map(); // guestKey -> { smokeCdUntil, noSmokeUntil, smellUntil }
  const pairArrestAt = new Map();     // `${capturerKey}:${targetKey}` -> ts
  const capturerTimes = new Map();    // capturerKey -> ts[]
  const carryReleaseCd = new Map();   // `${ldrKey}:${tgtKey}` -> untilTs
  const shovelPairAt = new Map();     // `${shovelerKey}:${ownerKey}` -> ts
  const shovelDailyLog = new Map();   // shovelerKey -> ts[]
  const SNOW_SHOVEL_PAIR_CD_MS = 60 * 1000;
  const SNOW_SHOVEL_DAILY_WIN_MS = 24 * 60 * 60 * 1000;
  const SNOW_SHOVEL_DAILY_MAX = 15;

  function getGuestPatrolKey(c) {
    if (!c) return '';
    const vid = String(c.vid || '').trim();
    if (GUEST_VID_RE.test(vid)) return `v:${vid}`;
    if (c.ip) return `ip:${String(c.ip)}`;
    return '';
  }

  function getActorKey(c) {
    if (c && c.user && c.user.id > 0) return `u:${Number(c.user.id)}`;
    const gk = getGuestPatrolKey(c);
    if (gk) return gk;
    return `c:${c ? c.id : 0}`;
  }

  function pruneMapByExpiry(map, now, getExp) {
    if (map.size <= 2000) return;
    for (const [k, v] of map) {
      if (getExp(v) <= now) map.delete(k);
    }
    if (map.size > 2500) map.clear();
  }

  function saveGuestPenalty(c, now = Date.now()) {
    if ((c.user && c.user.id > 0) || !c.patrol) return;
    const guestKey = getGuestPatrolKey(c);
    if (!guestKey) return;
    const st = c.patrol;
    const smokeCdUntil = Math.max(0, Math.floor(st.smokeCdUntil || 0));
    const noSmokeUntil = Math.max(0, Math.floor(st.noSmokeUntil || 0));
    const smellUntil = Math.max(0, Math.floor(st.smellUntil || 0));
    if (smokeCdUntil <= now && noSmokeUntil <= now && smellUntil <= now) return;
    pruneMapByExpiry(guestPenaltyByKey, now, (v) => Math.max(v.smokeCdUntil, v.noSmokeUntil, v.smellUntil || 0));
    guestPenaltyByKey.set(guestKey, { smokeCdUntil, noSmokeUntil, smellUntil });
  }

  function defaultState() {
    return {
      points: 0,
      totalCatches: 0,
      flySec: 0,
      bounceSec: 0,
      poundCount: 0,
      smokeCdUntil: 0,
      noSmokeUntil: 0,
      smellUntil: 0,
      lastCaughtBy: '',
      // 实时内存态
      smokingUntil: 0,
      faintUntil: 0,
      redCardUntil: 0,
      flyActive: false,
      flyLastTick: 0,
      bounceActive: false,
      bounceLastTick: 0,
      elevDm: 0,
      lastAirborneAt: 0,
      carryPartnerId: 0,
      carriedById: 0,
      carryMode: '',
      _lastBadgeKey: '',
      _lastSaveAt: 0,
      _dirtySave: false,
    };
  }

  function loadForClient(c) {
    const st = defaultState();
    const now = Date.now();
    const uid = c.user && c.user.id ? Number(c.user.id) : 0;
    if (uid > 0 && Q) {
      try {
        const row = Q.get.get(uid);
        if (row) {
          st.points = Math.max(0, Number(row.points) || 0);
          st.totalCatches = Math.max(0, Number(row.total_catches) || 0);
          st.flySec = Math.max(0, Number(row.fly_sec) || 0);
          st.bounceSec = Math.max(0, Number(row.bounce_sec) || 0);
          st.poundCount = Math.max(0, Number(row.pound_count) || 0);
          st.smokeCdUntil = Math.max(0, Number(row.smoke_cd_until) || 0);
          st.noSmokeUntil = Math.max(0, Number(row.no_smoke_until) || 0);
          st.smellUntil = Math.max(0, Number(row.smell_until) || 0);
          st.lastCaughtBy = String(row.last_caught_by || '');
        }
        // 若该浏览器此前以游客身份积攒了禁烟能量点/时长/捶地，登录后自动无损并入账号
        const vid = String(c.vid || '').trim();
        if (GUEST_VID_RE.test(vid)) {
          const gKey = `v:${vid}`;
          const gRow = Q.getGuest.get(gKey);
          if (gRow) {
            const gPts = Math.max(0, Number(gRow.points) || 0);
            const gCat = Math.max(0, Number(gRow.total_catches) || 0);
            const gFly = Math.max(0, Number(gRow.fly_sec) || 0);
            const gBnc = Math.max(0, Number(gRow.bounce_sec) || 0);
            const gPnd = Math.max(0, Number(gRow.pound_count) || 0);
            st.points += gPts;
            st.totalCatches += gCat;
            st.flySec = +(st.flySec + gFly).toFixed(2);
            st.bounceSec = +(st.bounceSec + gBnc).toFixed(2);
            st.poundCount += gPnd;
            st.smokeCdUntil = Math.max(st.smokeCdUntil, Number(gRow.smoke_cd_until) || 0);
            st.noSmokeUntil = Math.max(st.noSmokeUntil, Number(gRow.no_smoke_until) || 0);
            st.smellUntil = Math.max(st.smellUntil, Number(gRow.smell_until) || 0);
            if (!st.lastCaughtBy && gRow.last_caught_by) st.lastCaughtBy = String(gRow.last_caught_by);
            Q.delGuest.run(gKey);
            c.patrol = st;
            saveForClient(c, now);
          }
        }
      } catch (e) {
        console.error('[patrol] load error:', e.message);
      }
    } else if (!uid) {
      const guestKey = getGuestPatrolKey(c);
      if (guestKey && Q) {
        try {
          const row = Q.getGuest.get(guestKey);
          if (row) {
            st.points = Math.max(0, Number(row.points) || 0);
            st.totalCatches = Math.max(0, Number(row.total_catches) || 0);
            st.flySec = Math.max(0, Number(row.fly_sec) || 0);
            st.bounceSec = Math.max(0, Number(row.bounce_sec) || 0);
            st.poundCount = Math.max(0, Number(row.pound_count) || 0);
            st.smokeCdUntil = Math.max(0, Number(row.smoke_cd_until) || 0);
            st.noSmokeUntil = Math.max(0, Number(row.no_smoke_until) || 0);
            st.smellUntil = Math.max(0, Number(row.smell_until) || 0);
            st.lastCaughtBy = String(row.last_caught_by || '');
          }
        } catch (e) {
          console.error('[patrol] load guest error:', e.message);
        }
      }
      if (guestKey) {
        // 内存兜底（无 DB 时也防止刷新绕过吸烟冷却、烟味与红牌惩罚，且按 vid 隔离不误伤同校园网出口 IP 的其他游客）
        const gp = guestPenaltyByKey.get(guestKey);
        if (gp) {
          if (gp.smokeCdUntil > now) st.smokeCdUntil = Math.max(st.smokeCdUntil, gp.smokeCdUntil);
          if (gp.noSmokeUntil > now) st.noSmokeUntil = Math.max(st.noSmokeUntil, gp.noSmokeUntil);
          if ((gp.smellUntil || 0) > now) st.smellUntil = Math.max(st.smellUntil, gp.smellUntil);
          if (gp.smokeCdUntil <= now && gp.noSmokeUntil <= now && (gp.smellUntil || 0) <= now) {
            guestPenaltyByKey.delete(guestKey);
          }
        }
      }
    }
    c.patrol = st;
    st._lastBadgeKey = computeBadgeKey(st, now);
    return st;
  }

  function saveForClient(c, now = Date.now()) {
    const uid = c.user && c.user.id ? Number(c.user.id) : 0;
    const st = c.patrol;
    if (!st || !Q) return;
    if (uid > 0) {
      try {
        Q.upsert.run(
          uid,
          Math.max(0, Math.floor(st.points)),
          Math.max(0, Math.floor(st.totalCatches)),
          +Math.max(0, st.flySec).toFixed(2),
          +Math.max(0, st.bounceSec).toFixed(2),
          Math.max(0, Math.floor(st.poundCount || 0)),
          Math.max(0, Math.floor(st.smokeCdUntil)),
          Math.max(0, Math.floor(st.noSmokeUntil)),
          Math.max(0, Math.floor(st.smellUntil || 0)),
          String(st.lastCaughtBy || ''),
          now
        );
        st._lastSaveAt = now;
        st._dirtySave = false;
      } catch (e) {
        console.error('[patrol] save error:', e.message);
      }
      return;
    }
    const guestKey = getGuestPatrolKey(c);
    if (!guestKey) return;
    try {
      Q.upsertGuest.run(
        guestKey,
        Math.max(0, Math.floor(st.points)),
        Math.max(0, Math.floor(st.totalCatches)),
        +Math.max(0, st.flySec).toFixed(2),
        +Math.max(0, st.bounceSec).toFixed(2),
        Math.max(0, Math.floor(st.poundCount || 0)),
        Math.max(0, Math.floor(st.smokeCdUntil)),
        Math.max(0, Math.floor(st.noSmokeUntil)),
        Math.max(0, Math.floor(st.smellUntil || 0)),
        String(st.lastCaughtBy || ''),
        now
      );
      st._lastSaveAt = now;
      st._dirtySave = false;
    } catch (e) {
      console.error('[patrol] save guest error:', e.message);
    }
  }

  function buildPublicBadge(st, now) {
    if (!st) return null;
    const sm = st.smokingUntil > now ? 1 : 0;
    const sl = st.smellUntil > now ? 1 : 0;
    const ns = st.noSmokeUntil > now ? 1 : 0;
    const rc = ns ? 1 : 0;
    const dz = st.faintUntil > now ? 1 : 0;
    const fl = st.flyActive ? 1 : 0;
    const bn = st.bounceActive ? 1 : 0;
    const cl = st.carryPartnerId > 0 ? st.carryPartnerId : 0;
    const cb = st.carriedById > 0 ? st.carriedById : 0;
    const p = Math.max(0, Math.floor(st.points || 0));
    const honor = Math.max(p, Math.floor(st.totalCatches || 0));
    const gn = honor >= GOLD_NAME_POINTS ? 1 : 0;
    const gd = honor >= GUARDIAN_POINTS ? 1 : 0;
    if (!sm && !sl && !ns && !rc && !dz && !fl && !bn && !cl && !cb && p === 0 && !gn && !gd) return null;
    const out = {};
    if (p > 0) out.p = p;
    if (gn) out.gn = 1;
    if (gd) out.gd = 1;
    if (sm) out.sm = 1;
    if (sl) out.sl = 1;
    if (ns) out.ns = 1;
    if (rc) out.rc = 1;
    if (dz) out.dz = 1;
    if (fl) out.fl = 1;
    if (bn) out.bn = 1;
    if (cl) out.cl = cl;
    if (cb) out.cb = cb;
    return out;
  }

  function computeBadgeKey(st, now) {
    const b = buildPublicBadge(st, now);
    if (!b) return '';
    return `${b.p || 0}|${b.gn || 0}|${b.gd || 0}|${b.sm || 0}|${b.sl || 0}|${b.ns || 0}|${b.rc || 0}|${b.dz || 0}|${b.fl || 0}|${b.bn || 0}|${b.cl || 0}|${b.cb || 0}`;
  }

  function buildPrivatePacket(c, now = Date.now()) {
    const st = c.patrol || defaultState();
    return {
      t: 'patrol_state',
      now,
      points: Math.max(0, Math.floor(st.points || 0)),
      totalCatches: Math.max(0, Math.floor(st.totalCatches || 0)),
      goldName: Math.max(st.points || 0, st.totalCatches || 0) >= GOLD_NAME_POINTS,
      guardian: Math.max(st.points || 0, st.totalCatches || 0) >= GUARDIAN_POINTS,
      flySec: +Math.max(0, st.flySec || 0).toFixed(2),
      flyActive: !!st.flyActive,
      bounceSec: +Math.max(0, st.bounceSec || 0).toFixed(2),
      bounceActive: !!st.bounceActive,
      poundCount: Math.max(0, Math.floor(st.poundCount || 0)),
      noSmokeRemMs: Math.max(0, st.noSmokeUntil - now),
      redCard: st.noSmokeUntil > now,
      smokeCdRemMs: Math.max(0, st.smokeCdUntil - now),
      smokingRemMs: Math.max(0, st.smokingUntil - now),
      smellRemMs: Math.max(0, (st.smellUntil || 0) - now),
      faintRemMs: Math.max(0, st.faintUntil - now),
      carryPartnerId: st.carryPartnerId || 0,
      carriedById: st.carriedById || 0,
      carryMode: st.carryMode || '',
    };
  }

  function syncBadgeBump(c, now) {
    const st = c.patrol;
    if (!st) return false;
    const k = computeBadgeKey(st, now);
    if (k !== st._lastBadgeKey) {
      st._lastBadgeKey = k;
      c.nv++;
      return true;
    }
    return false;
  }

  function applyCrimePenalty(c, now, reason, sendFn) {
    const st = c.patrol;
    const prevPoints = Math.max(0, Math.floor(st?.points || 0));
    const prevTotal = Math.max(0, Math.floor(st?.totalCatches || 0));
    const prevHonor = Math.max(prevPoints, prevTotal);
    if (!st || prevHonor <= 0) return false;
    const wasGuardian = prevHonor >= GUARDIAN_POINTS;
    st.points = Math.max(0, prevPoints - CRIME_PENALTY_POINTS);
    st.totalCatches = Math.max(0, prevTotal - CRIME_PENALTY_POINTS);
    const nextHonor = getHonorPoints(st);
    const lostGuardian = wasGuardian && nextHonor < GUARDIAN_POINTS;
    const deducted = Math.max(prevPoints - st.points, prevTotal - st.totalCatches);
    saveForClient(c, now);
    syncBadgeBump(c, now);
    c.ver++;
    if (sendFn) {
      sendFn(c, {
        t: 'patrol_crime_reset',
        reason,
        prevPoints,
        points: st.points,
        deducted,
        penalty: CRIME_PENALTY_POINTS,
        wasGuardian,
        lostGuardian,
      });
      sendFn(c, buildPrivatePacket(c, now));
    }
    return true;
  }

  // 骑乘或乘车时自动暂停飞行/弹跳扣时（保留剩余秒数）并同步名牌状态
  function onMoveOrAction(c, now, sendFn) {
    const st = c.patrol;
    if (!st) return { forceDismount: false };

    const vInfo = parseVehicleAct(c.act);
    if (vInfo.driving || vInfo.passenger) {
      if (st.flyActive) {
        st.flyActive = false;
        st.flyLastTick = 0;
      }
      if (st.bounceActive) {
        const dtSec = Math.max(0, Math.min(5, (now - (st.bounceLastTick || now)) / 1000));
        st.bounceSec = +Math.max(0, st.bounceSec - dtSec).toFixed(2);
        st.bounceActive = false;
        st.bounceLastTick = 0;
        saveForClient(c, now);
      }
    }
    if (syncBadgeBump(c, now)) {
      if (sendFn) sendFn(c, buildPrivatePacket(c, now));
    }
    return { forceDismount: false };
  }

  function handleSmokeStart(c, now, sendFn) {
    const st = c.patrol;
    if (!st) return;
    const [wx] = tileToWorld(c.campus || 'xueyuanlu', c.x, c.y);
    if (wx >= 1100) {
      return sendFn(c, { t: 'patrol_err', m: '室内禁烟' });
    }
    if (st.smokingUntil > now) {
      return sendFn(c, { t: 'patrol_err', m: '正在吸烟中' });
    }
    if (st.faintUntil > now) {
      return sendFn(c, { t: 'patrol_err', m: '眩晕中' });
    }
    const vInfo = parseVehicleAct(c.act);
    if (vInfo.driving || vInfo.passenger || c.ridingDriverId) {
      return sendFn(c, { t: 'patrol_err', m: '骑行中不可吸烟' });
    }
    if (st.flyActive) {
      return sendFn(c, { t: 'patrol_err', m: '飞行中不可吸烟' });
    }
    if (st.noSmokeUntil > now) {
      const sec = Math.ceil((st.noSmokeUntil - now) / 1000);
      const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
      return sendFn(c, { t: 'patrol_err', m: `禁烟中 ${mm}:${ss}` });
    }
    if (st.smokeCdUntil > now) {
      const sec = Math.ceil((st.smokeCdUntil - now) / 1000);
      const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
      return sendFn(c, { t: 'patrol_err', m: `冷却中 ${mm}:${ss}` });
    }

    // 吸烟属于校园违纪：立即扣除 5 点积分（最低扣至 0）
    applyCrimePenalty(c, now, 'smoke', sendFn);

    st.smokingUntil = now + SMOKE_DURATION_MS;
    st.smokeCdUntil = now + SMOKE_CD_MS;
    c.act = 'smoke';
    c.ver++;
    saveForClient(c, now);
    saveGuestPenalty(c, now);
    syncBadgeBump(c, now);
    sendFn(c, buildPrivatePacket(c, now));
  }

  function handleFlyToggle(c, on, now, sendFn) {
    const st = c.patrol;
    if (!st) return;
    const want = !!on;
    if (want) {
      if (st.smokingUntil > now) return sendFn(c, { t: 'patrol_err', m: '吸烟中无法起飞' });
      if (st.faintUntil > now) return sendFn(c, { t: 'patrol_err', m: '眩晕中无法起飞' });
      const vInfo = parseVehicleAct(c.act);
      if (vInfo.driving || vInfo.passenger || c.ridingDriverId) {
        return sendFn(c, { t: 'patrol_err', m: '请先下车' });
      }
      if (!st.flyActive) {
        st.flyActive = true;
        st.flyLastTick = now;
        if (c.act !== 'fly') { c.act = 'fly'; c.ver++; }
        syncBadgeBump(c, now);
        sendFn(c, buildPrivatePacket(c, now));
      }
    } else if (st.flyActive) {
      st.flyActive = false;
      st.flyLastTick = 0;
      if (c.act === 'fly') { c.act = ''; c.ver++; }
      syncBadgeBump(c, now);
      sendFn(c, buildPrivatePacket(c, now));
    }
  }

  function handleBounceToggle(c, _on, now, sendFn) {
    // 弹跳动作已取消（全员默认随时二段跳），保留旧协议兼容并确保状态关闭
    const st = c.patrol;
    if (!st) return;
    if (st.bounceActive) {
      st.bounceActive = false;
      st.bounceLastTick = 0;
      saveForClient(c, now);
      syncBadgeBump(c, now);
      sendFn(c, buildPrivatePacket(c, now));
    }
  }

  function handleFaint(c, now, sendFn) {
    const st = c.patrol;
    if (!st) return;
    // 禁止吸烟/已眩晕状态下伪造摔倒来顶掉或遮盖吸烟动作
    if (st.smokingUntil > now || st.faintUntil > now) return;
    // 仅允许刚从高空或起飞状态落地时触发坠落眩晕，禁止平地凭空刷眩晕动画
    const recentlyAirborne = st.flyActive || (st.elevDm || 0) >= 25 || (now - (st.lastAirborneAt || 0)) <= 5000;
    if (!recentlyAirborne) return;
    if (st.flyActive) {
      st.flyActive = false;
      st.flyLastTick = 0;
    }
    st.faintUntil = now + FAINT_DURATION_MS;
    c.act = 'faint';
    c.ver++;
    syncBadgeBump(c, now);
    sendFn(c, buildPrivatePacket(c, now));
  }

  function forceSnowballFaint(c, now, sendFn) {
    const st = c && c.patrol;
    if (!st) return false;
    if (st.smokingUntil > now || st.faintUntil > now || st.flyActive) return false;
    if (st.flyActive) {
      st.flyActive = false;
      st.flyLastTick = 0;
    }
    st.faintUntil = now + FAINT_DURATION_MS;
    c.act = 'faint';
    c.ver++;
    syncBadgeBump(c, now);
    sendFn(c, buildPrivatePacket(c, now));
    return true;
  }

  function handleArrest(capturer, target, now, { sendFn }) {
    if (!capturer || !capturer.ready || !capturer.patrol) return;
    if (capturer.patrol.faintUntil > now || capturer.patrol.smokingUntil > now) {
      return sendFn(capturer, { t: 'patrol_err', m: '当前无法抓捕' });
    }
    if (capturer.lastTeleportAt && (now - capturer.lastTeleportAt) < TELEPORT_ACTION_GUARD_MS) {
      return sendFn(capturer, { t: 'patrol_err', m: '传送落地缓冲中，请稍后再抓捕' });
    }
    if (!target || target.dead || !target.ready || !target.patrol) {
      return sendFn(capturer, { t: 'patrol_err', m: '目标已离开' });
    }
    if (
      target === capturer ||
      (target.user && capturer.user && target.user.id === capturer.user.id) ||
      (!target.user && !capturer.user && target.vid && capturer.vid && target.vid === capturer.vid)
    ) {
      return sendFn(capturer, { t: 'patrol_err', m: '不能抓捕自己' });
    }
    if ((target.campus || 'xueyuanlu') !== (capturer.campus || 'xueyuanlu')) {
      return sendFn(capturer, { t: 'patrol_err', m: '不在同一校区' });
    }

    const [cx, cz] = tileToWorld(capturer.campus || 'xueyuanlu', capturer.x, capturer.y);
    const [tx, tz] = tileToWorld(target.campus || 'xueyuanlu', target.x, target.y);
    const dist = Math.hypot(cx - tx, cz - tz);
    if (dist > ARREST_MAX_DIST_M) {
      return sendFn(capturer, { t: 'patrol_err', m: '距离太远，请靠近抓捕' });
    }
    if (Math.abs((capturer.patrol.elevDm || 0) - (target.patrol.elevDm || 0)) > ARREST_ELEV_MAX_DM) {
      return sendFn(capturer, { t: 'patrol_err', m: '高度差太大，请靠近抓捕' });
    }

    const tSt = target.patrol;
    if (!(tSt.smokingUntil > now)) {
      return sendFn(capturer, { t: 'patrol_err', m: '目标已结束或已被处理' });
    }

    // 禁烟玩法完全不限账号与游客：所有人均可抓捕吸烟并正常计点与充能（仅保留基础防刷分冷却）
    const capturerKey = getActorKey(capturer);
    const targetKey = getActorKey(target);
    if (tSt.lastCaughtBy === capturerKey) {
      return sendFn(capturer, { t: 'patrol_err', m: '不能连续抓同一位同学' });
    }

    tSt.lastCaughtBy = capturerKey;
    const reason = 'smoke';
    const penaltyUntil = now + SMOKE_PENALTY_MS;
    tSt.smokingUntil = 0;
    tSt.noSmokeUntil = penaltyUntil;
    if (target.act === 'smoke') target.act = '';
    target.ver++;
    saveForClient(target, now);
    saveGuestPenalty(target, now);
    syncBadgeBump(target, now);

    // 防刷分多维校验（游客与登录账号一视同仁）：
    // 1) 同一 (执法者, 违纪者) 配对 10 分钟内最多计 1 点（封堵多开轮流互刷）
    // 2) 同一执法者计分间隔 ≥ 3s 且 10 分钟内最多计 12 点
    const cSt = capturer.patrol;
    let pointsGranted = 0;
    let noPointReason = '';
    const pairKey = `${capturerKey}:${targetKey}`;
    const lastPairTs = pairArrestAt.get(pairKey) || 0;
    const capLog = (capturerTimes.get(capturerKey) || []).filter((ts) => now - ts < CAPTURER_BURST_WIN_MS);
    const lastCapTs = capLog.length ? capLog[capLog.length - 1] : 0;
    if (now - lastPairTs < PAIR_ARREST_CD_MS) {
      noPointReason = 'pair_cd';
    } else if (now - lastCapTs < CAPTURER_ARREST_GAP_MS || capLog.length >= CAPTURER_BURST_MAX) {
      noPointReason = 'rate_cap';
    } else {
      pointsGranted = 1;
      pruneMapByExpiry(pairArrestAt, now, (ts) => ts + PAIR_ARREST_CD_MS);
      pairArrestAt.set(pairKey, now);
      capLog.push(now);
      capturerTimes.set(capturerKey, capLog);
      if (capturerTimes.size > 2000) capturerTimes.clear();
    }

    let unlockedGold = false;
    let unlockedGuardian = false;
    if (pointsGranted > 0) {
      cSt.points = Math.max(0, Math.floor(cSt.points || 0)) + pointsGranted;
      cSt.totalCatches = Math.max(0, Math.floor(cSt.totalCatches || 0)) + pointsGranted;
      unlockedGold = cSt.totalCatches === GOLD_NAME_POINTS;
      unlockedGuardian = cSt.totalCatches === GUARDIAN_POINTS;
    }
    const flyGranted = 0;
    // 执法者在地面步行状态下自动播放 1.5s 裁判高举红牌动画（同屏所有玩家可见）
    const cVeh = parseVehicleAct(capturer.act);
    if (!cVeh.driving && !cVeh.passenger && !capturer.ridingDriverId && !cSt.flyActive) {
      capturer.act = 'redcard';
      cSt.redCardUntil = now + 1500;
    }
    capturer.ver++;
    saveForClient(capturer, now);
    syncBadgeBump(capturer, now);

    sendFn(target, {
      t: 'patrol_arrested',
      reason,
      remMs: penaltyUntil - now,
      byUid: capturer.user ? capturer.user.id : 0,
      byName: '',
    });
    sendFn(target, buildPrivatePacket(target, now));

    sendFn(capturer, {
      t: 'patrol_caught',
      reason,
      targetUid: target.user ? target.user.id : 0,
      targetName: '',
      points: cSt.points,
      pointsGranted,
      noPointReason,
      flyGranted,
      unlockedGold,
      unlockedGuardian,
    });
    sendFn(capturer, buildPrivatePacket(capturer, now));
  }

  // 每 150ms 在 online.js tick() 中驱动：读条完成、按用扣费、状态自然过期与名牌刷新
  function tickClient(c, now, sendFn) {
    const st = c.patrol;
    if (!st) return;
    let pushPrivate = false;

    // 1) 15 秒吸烟读条正常完成 → 获得 3 次捶地次数 + 1 分钟「烟味」debuff
    if (st.redCardUntil > 0 && now >= st.redCardUntil) {
      st.redCardUntil = 0;
      if (c.act === 'redcard') {
        c.act = '';
        c.ver++;
      }
    }
    if (st.smokingUntil > 0 && now >= st.smokingUntil) {
      st.smokingUntil = 0;
      if (c.act === 'smoke') {
        c.act = '';
        c.ver++;
      }
      st.smellUntil = now + SMOKE_SMELL_MS;
      saveForClient(c, now);
      saveGuestPenalty(c, now);
      pushPrivate = true;
      if (sendFn) {
        sendFn(c, {
          t: 'patrol_smoke_done',
          poundGranted: 0,
          smellRemMs: SMOKE_SMELL_MS,
        });
      }
    }
    if (st.smellUntil > 0 && now >= st.smellUntil) {
      st.smellUntil = 0;
      pushPrivate = true;
    }

    // 2) 眩晕昏倒 5 秒自然结束
    if (st.faintUntil > 0 && now >= st.faintUntil) {
      st.faintUntil = 0;
      if (c.act === 'faint') {
        c.act = '';
        c.ver++;
      }
      pushPrivate = true;
    }

    // 3) 起飞已全面开放无限时长，不再扣时或到期自动停飞

    // 5) 弹跳按开启扣时（关闭即暂停扣费）
    if (st.bounceActive) {
      const dtSec = Math.max(0, Math.min(2, (now - (st.bounceLastTick || now)) / 1000));
      st.bounceLastTick = now;
      st.bounceSec = +Math.max(0, st.bounceSec - dtSec).toFixed(2);
      st._dirtySave = true;
      if (st.bounceSec <= 0) {
        st.bounceSec = 0;
        st.bounceActive = false;
        st.bounceLastTick = 0;
        saveForClient(c, now);
        pushPrivate = true;
      } else if (now - st._lastSaveAt >= 3000) {
        saveForClient(c, now);
      }
    }

    const badgeChanged = syncBadgeBump(c, now);
    if ((pushPrivate || badgeChanged) && sendFn) {
      sendFn(c, buildPrivatePacket(c, now));
    }
  }

  function onDisconnect(c, now = Date.now()) {
    const st = c.patrol;
    if (!st) return;
    if (st.flyActive) {
      st.flyActive = false;
      st.flyLastTick = 0;
    }
    if (st.bounceActive) {
      const dtSec = Math.max(0, Math.min(5, (now - (st.bounceLastTick || now)) / 1000));
      st.bounceSec = +Math.max(0, st.bounceSec - dtSec).toFixed(2);
      st.bounceActive = false;
      st._dirtySave = true;
    }
    saveGuestPenalty(c, now);
    if (st._dirtySave) saveForClient(c, now);
  }

  function stopCarry(c, now, { clientsById, sendFn, reason = 'released' } = {}) {
    if (!c || !c.patrol) return false;
    const st = c.patrol;
    let changed = false;
    if (st.carryPartnerId > 0) {
      const partner = clientsById ? clientsById.get(st.carryPartnerId) : null;
      st.carryPartnerId = 0;
      st.carryMode = '';
      syncBadgeBump(c, now);
      c.ver++;
      changed = true;
      if (sendFn && !c.dead) {
        sendFn(c, { t: 'patrol_carry_end', role: 'leader', reason });
        sendFn(c, buildPrivatePacket(c, now));
      }
      if (partner && partner.patrol && partner.patrol.carriedById === c.id) {
        partner.patrol.carriedById = 0;
        partner.patrol.carryMode = '';
        syncBadgeBump(partner, now);
        partner.ver++;
        if (sendFn && !partner.dead) {
          sendFn(partner, { t: 'patrol_carry_end', role: 'partner', reason });
          sendFn(partner, buildPrivatePacket(partner, now));
        }
      }
    }
    if (st.carriedById > 0) {
      const leader = clientsById ? clientsById.get(st.carriedById) : null;
      st.carriedById = 0;
      st.carryMode = '';
      syncBadgeBump(c, now);
      c.ver++;
      changed = true;
      if (sendFn && !c.dead) {
        sendFn(c, { t: 'patrol_carry_end', role: 'partner', reason });
        sendFn(c, buildPrivatePacket(c, now));
      }
      if (leader && leader.patrol && leader.patrol.carryPartnerId === c.id) {
        leader.patrol.carryPartnerId = 0;
        leader.patrol.carryMode = '';
        syncBadgeBump(leader, now);
        leader.ver++;
        if (reason === 'released') {
          const ldrKey = leader.user?.id ? `u:${leader.user.id}` : `c:${leader.id}`;
          const tgtKey = c.user?.id ? `u:${c.user.id}` : `c:${c.id}`;
          pruneMapByExpiry(carryReleaseCd, now, (ts) => ts);
          carryReleaseCd.set(`${ldrKey}:${tgtKey}`, now + CARRY_RELEASE_CD_MS);
        }
        if (sendFn && !leader.dead) {
          sendFn(leader, { t: 'patrol_carry_end', role: 'leader', reason });
          sendFn(leader, buildPrivatePacket(leader, now));
        }
      }
    }
    return changed;
  }

  function handleCarryRequest(leader, target, now, { clientsById, sendFn, placeFn, walkMode = false }) {
    if (!leader || !leader.ready || !leader.patrol) return;
    const lSt = leader.patrol;
    const isWalk = !!walkMode && !lSt.flyActive;
    if (!lSt.flyActive && !isWalk) {
      return sendFn(leader, { t: 'patrol_err', m: '需起飞后方可牵手' });
    }
    if (lSt.faintUntil > now || lSt.smokingUntil > now) {
      return sendFn(leader, { t: 'patrol_err', m: '当前无法牵手' });
    }
    if (!isWalk && leader.lastTeleportAt && (now - leader.lastTeleportAt) < TELEPORT_ACTION_GUARD_MS) {
      return sendFn(leader, { t: 'patrol_err', m: '传送落地缓冲中，请稍后再牵手' });
    }
    const lv = parseVehicleAct(leader.act);
    if (lv.driving || lv.passenger || leader.ridingDriverId) {
      return sendFn(leader, { t: 'patrol_err', m: '骑行中无法牵手' });
    }
    if (lSt.carriedById > 0) {
      return sendFn(leader, { t: 'patrol_err', m: '请先松手' });
    }
    if (lSt.carryPartnerId > 0) {
      if (lSt.flyActive && lSt.carryMode !== 'walk') {
        return sendFn(leader, { t: 'patrol_err', m: '飞行牵手中不可主动松手，可平稳降落或由对方主动脱离' });
      }
      // 地面牵手：若再点同一个直接松手，否则提示先松手
      if (target && lSt.carryPartnerId === target.id) {
        stopCarry(leader, now, { clientsById, sendFn, reason: 'released' });
        return;
      }
      return sendFn(leader, { t: 'patrol_err', m: '最多牵 1 人，请先松手' });
    }
    if (!target || target.dead || !target.ready || !target.patrol) {
      return sendFn(leader, { t: 'patrol_err', m: '附近无可牵手同学' });
    }
    if (target === leader || (target.user && leader.user && target.user.id === leader.user.id)) {
      return sendFn(leader, { t: 'patrol_err', m: '不能牵自己' });
    }
    if ((target.campus || 'xueyuanlu') !== (leader.campus || 'xueyuanlu')) {
      return sendFn(leader, { t: 'patrol_err', m: '不在同一校区' });
    }
    const tSt = target.patrol;
    const tv = parseVehicleAct(target.act);
    if (tv.driving || tv.passenger || target.ridingDriverId) {
      return sendFn(leader, { t: 'patrol_err', m: '对方正在骑行中' });
    }
    if (tSt.smokingUntil > now || tSt.faintUntil > now) {
      return sendFn(leader, { t: 'patrol_err', m: '对方当前无法牵手' });
    }
    if (tSt.carryPartnerId > 0 || tSt.carriedById > 0) {
      return sendFn(leader, { t: 'patrol_err', m: '对方正与他人牵手' });
    }
    const [lx, lz] = tileToWorld(leader.campus || 'xueyuanlu', leader.x, leader.y);
    const [tx, tz] = tileToWorld(target.campus || 'xueyuanlu', target.x, target.y);
    if (Math.hypot(lx - tx, lz - tz) > ARREST_MAX_DIST_M) {
      return sendFn(leader, { t: 'patrol_err', m: '距离太远，请靠近牵手' });
    }
    if (Math.abs((lSt.elevDm || 0) - (tSt.elevDm || 0)) > ARREST_ELEV_MAX_DM) {
      return sendFn(leader, { t: 'patrol_err', m: '高度差太大，请靠近牵手' });
    }
    const ldrKey = leader.user?.id ? `u:${leader.user.id}` : `c:${leader.id}`;
    const tgtKey = target.user?.id ? `u:${target.user.id}` : `c:${target.id}`;
    const cdUntil = carryReleaseCd.get(`${ldrKey}:${tgtKey}`) || 0;
    if (cdUntil > now) {
      return sendFn(leader, { t: 'patrol_err', m: '对方刚松手，请稍后再试' });
    }

    // 被携带方若正开着自己的飞行，先退出飞行态
    if (tSt.flyActive) {
      tSt.flyActive = false;
      tSt.flyLastTick = 0;
    }
    if (tSt.bounceActive) {
      const dtSec = Math.max(0, Math.min(5, (now - (tSt.bounceLastTick || now)) / 1000));
      tSt.bounceSec = +Math.max(0, tSt.bounceSec - dtSec).toFixed(2);
      tSt.bounceActive = false;
      tSt.bounceLastTick = 0;
      saveForClient(target, now);
    }

    const mode = lSt.flyActive ? 'fly' : 'walk';
    lSt.carryPartnerId = target.id;
    lSt.carryMode = mode;
    tSt.carriedById = leader.id;
    tSt.carryMode = mode;
    target.x = leader.x;
    target.y = leader.y;
    target.f = leader.f;
    tSt.elevDm = lSt.elevDm || 0;
    if (placeFn) placeFn(target, target.x, target.y);
    syncBadgeBump(leader, now);
    syncBadgeBump(target, now);
    leader.ver++;
    target.ver++;

    sendFn(leader, { t: 'patrol_carry_start', role: 'leader', mode, partnerId: target.id, partnerUid: target.user ? target.user.id : 0, partnerName: '' });
    sendFn(leader, buildPrivatePacket(leader, now));
    sendFn(target, { t: 'patrol_carry_start', role: 'partner', mode, leaderId: leader.id, leaderUid: leader.user ? leader.user.id : 0, leaderName: '' });
    sendFn(target, buildPrivatePacket(target, now));
  }

  function handlePoundStart(c, now, sendFn, wantOn = undefined) {
    const st = c.patrol;
    if (!st) return;
    if (wantOn === false || (wantOn === undefined && c.act === 'pound')) {
      if (c.act === 'pound') {
        c.act = '';
        c.ver++;
      }
      sendFn(c, { t: 'patrol_pound_ok', on: false });
      return;
    }
    if (st.smokingUntil > now || st.faintUntil > now) {
      return sendFn(c, { t: 'patrol_err', m: '当前无法捶地' });
    }
    const vInfo = parseVehicleAct(c.act);
    if (vInfo.driving || vInfo.passenger || c.ridingDriverId) {
      return sendFn(c, { t: 'patrol_err', m: '请先下车' });
    }
    if (st.flyActive) {
      return sendFn(c, { t: 'patrol_err', m: '请先落地' });
    }
    c.act = 'pound';
    c.ver++;
    sendFn(c, { t: 'patrol_pound_ok', on: true });
  }

  function handleClaimFly(c, now, sendFn) {
    // 起飞已全面免费无限开放，保留旧协议安全兼容但不消耗点数
    if (!c || !c.patrol) return;
    sendFn(c, buildPrivatePacket(c, now));
  }

  // 铲除一级车行道上他人雪人：+1 起飞能量点（自堆不计，同对 60s 冷却 + 24h 上限防刷）
  function grantSnowShovelPoint(c, ownerKey, now = Date.now(), sendFn = null) {
    const st = c && c.patrol;
    if (!st) return { granted: 0, points: 0, reason: 'no_state' };
    const selfKey = getActorKey(c);
    const targetOwner = String(ownerKey || '');
    if (!targetOwner || targetOwner === selfKey) {
      return { granted: 0, points: Math.max(0, Math.floor(st.points || 0)), reason: 'self' };
    }
    const pairKey = `${selfKey}:${targetOwner}`;
    const lastPairTs = shovelPairAt.get(pairKey) || 0;
    if (now - lastPairTs < SNOW_SHOVEL_PAIR_CD_MS) {
      return { granted: 0, points: Math.max(0, Math.floor(st.points || 0)), reason: 'pair_cd' };
    }
    const log = (shovelDailyLog.get(selfKey) || []).filter((ts) => now - ts < SNOW_SHOVEL_DAILY_WIN_MS);
    if (log.length >= SNOW_SHOVEL_DAILY_MAX) {
      return { granted: 0, points: Math.max(0, Math.floor(st.points || 0)), reason: 'daily_cap' };
    }
    pruneMapByExpiry(shovelPairAt, now, (ts) => ts + SNOW_SHOVEL_PAIR_CD_MS);
    shovelPairAt.set(pairKey, now);
    log.push(now);
    shovelDailyLog.set(selfKey, log);
    if (shovelDailyLog.size > 2000) shovelDailyLog.clear();

    st.points = Math.max(0, Math.floor(st.points || 0)) + 1;
    saveForClient(c, now);
    syncBadgeBump(c, now);
    c.ver++;
    if (sendFn && !c.dead) {
      sendFn(c, buildPrivatePacket(c, now));
    }
    return { granted: 1, points: st.points, reason: '' };
  }

  return {
    loadForClient,
    saveForClient,
    buildPublicBadge,
    buildPrivatePacket,
    onMoveOrAction,
    handleSmokeStart,
    handleFlyToggle,
    handleBounceToggle,
    handleFaint,
    forceSnowballFaint,
    handleArrest,
    handleCarryRequest,
    handlePoundStart,
    handleClaimFly,
    grantSnowShovelPoint,
    stopCarry,
    tickClient,
    onDisconnect,
  };
}

module.exports = {
  createPatrolManager,
  grantBounceReward,
  grantPoundReward,
  grantPatrolPointReward,
  SMOKE_DURATION_MS,
  SMOKE_CD_MS,
  SMOKE_PENALTY_MS,
  SMOKE_SMELL_MS,
  POUND_GRANT_COUNT,
  BOUNCE_GRANT_SEC,
  FLY_GRANT_SEC,
  GOLD_NAME_POINTS,
  GUARDIAN_POINTS,
  CRIME_PENALTY_POINTS,
  FAINT_DURATION_MS,
};
