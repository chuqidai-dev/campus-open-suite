/**
 * CampusSuite 分部位衣橱与服饰解锁后端模块（SQLite 持久化）
 * - 全部已有基础服装与新增基础单品均为 free，所有玩家（含游客体验）直接拥有权限
 * - 预留并贯通未来兑换机制：
 *   1) 自习打卡解锁（study_tomato 累计有效番茄数 / study_days 累计打卡天数，直查 study_pomodoros 真源）
 *   2) 活动兑换码解锁（wardrobe_redeem_codes + wardrobe_redeem_logs 事务防重）
 *   3) 管理员活动发奖接口（/api/wardrobe/admin/grant 与 /api/wardrobe/admin/code）
 * - 保存着装时服务端逐槽强制核验拥有权限，未解锁单品可试穿但严禁绕过保存
 */
const crypto = require('crypto');

const EQUIP_SLOTS = ['hair', 'headwear', 'top', 'bottom', 'shoes', 'face', 'neck', 'back'];
const VALID_EYE_STYLES = new Set(['auto', 'soft', 'fresh', 'kunio']);
const COLOR_KEYS = ['hairColor', 'headwearColor', 'topColor', 'bottomColor', 'shoeColor', 'faceColor', 'neckColor', 'backColor'];

// 与前端 demo3d/wardrobe-catalog.js 严格 1:1 对应的服务端权威单品白名单（每部位精选 3~5 款基础免费）
const CATALOG = {
  hair: [
    { id: 'short',     name: '校园短发',   obtainType: 'free' },
    { id: 'crew',      name: '利落寸头',   obtainType: 'free' },
    { id: 'pigtails',  name: '元气双马尾', obtainType: 'study_tomato', reqCount: 4, obtainLabel: '自习打卡 4 番茄免费领' },
    { id: 'ponytail',  name: '俏皮高马尾', obtainType: 'free' },
    { id: 'bun',       name: '软萌丸子头', obtainType: 'study_tomato', reqCount: 2, obtainLabel: '自习打卡 2 番茄免费领' },
    { id: 'bob',       name: '齐肩短发',   obtainType: 'free' },
    { id: 'long',      name: '温柔长直发', obtainType: 'study_days', reqCount: 2, obtainLabel: '累计自习打卡 2 天免费领' },
    { id: 'spiky',     name: '活力刺猬头', obtainType: 'study_tomato', reqCount: 8, obtainLabel: '自习打卡 8 番茄免费领' },
    { id: 'pompadour', name: '复古飞机头', obtainType: 'study_days', reqCount: 5, obtainLabel: '累计自习打卡 5 天免费领' },
  ],
  headwear: [
    { id: 'none',         name: '不戴头饰',     obtainType: 'free' },
    { id: 'cap',          name: '校园棒球帽',   obtainType: 'free' },
    { id: 'bucket',       name: '学院渔夫帽',   obtainType: 'free' },
    { id: 'beanie',       name: '针织毛线帽',   obtainType: 'study_tomato', reqCount: 5, obtainLabel: '自习打卡 5 番茄免费领' },
    { id: 'sport_band',   name: '运动发带',     obtainType: 'free' },
    { id: 'hair_clip',    name: '甜美发卡',     obtainType: 'study_tomato', reqCount: 2, obtainLabel: '自习打卡 2 番茄免费领' },
    { id: 'kunio_band',   name: '热血飘带',     obtainType: 'study_days', reqCount: 5, obtainLabel: '累计自习打卡 5 天免费领' },
    { id: 'beret',        name: '学院贝雷帽',   obtainType: 'study_days', reqCount: 3, obtainLabel: '累计自习打卡 3 天免费领' },
    { id: 'headphone',    name: '头戴式耳机',   obtainType: 'study_tomato', reqCount: 8, obtainLabel: '自习打卡 8 番茄免费领' },
    { id: 'tomato_crown', name: '番茄专注发箍', obtainType: 'study_tomato', reqCount: 12, obtainLabel: '自习打卡 12 番茄免费领' },
    { id: 'grad_cap',     name: '毕业学士帽',   obtainType: 'event', obtainLabel: '校园活动限定兑换' },
    { id: 'aero_goggles', name: '航空护目镜',   obtainType: 'event', obtainLabel: '航空特色活动兑换' },
  ],
  top: [
    { id: 'varsity',          name: '学院棒球服',     obtainType: 'free' },
    { id: 'hoodie',           name: '学院连帽卫衣',   obtainType: 'free' },
    { id: 'cargo_jacket',     name: '工装夹克',       obtainType: 'study_tomato', reqCount: 6, obtainLabel: '自习打卡 6 番茄免费领' },
    { id: 'pilot_jacket',     name: '飞行员毛领夹克', obtainType: 'study_days', reqCount: 7, obtainLabel: '累计自习打卡 7 天免费领' },
    { id: 'sailor',           name: '学院水手服',     obtainType: 'study_days', reqCount: 4, obtainLabel: '累计自习打卡 4 天免费领' },
    { id: 'track_zip',        name: '运动拉链卫衣',   obtainType: 'study_tomato', reqCount: 1, obtainLabel: '自习打卡 1 番茄免费领' },
    { id: 'lab_coat',         name: '科研白大褂',     obtainType: 'study_tomato', reqCount: 16, obtainLabel: '自习打卡 16 番茄免费领' },
    { id: 'plaid_shirt',      name: '格纹衬衫',       obtainType: 'free' },
    { id: 'windbreaker',      name: '拼色冲锋衣',     obtainType: 'study_tomato', reqCount: 12, obtainLabel: '自习打卡 12 番茄免费领' },
    { id: 'denim_jacket',     name: '复古牛仔外套',   obtainType: 'study_tomato', reqCount: 5, obtainLabel: '自习打卡 5 番茄免费领' },
    { id: 'cable_sweater',    name: '绞花针织毛衣',   obtainType: 'study_days', reqCount: 2, obtainLabel: '累计自习打卡 2 天免费领' },
    { id: 'lilac_knit',       name: '温柔针织衫',     obtainType: 'free' },
    { id: 'cardigan',         name: '翻领针织开衫',   obtainType: 'study_tomato', reqCount: 9, obtainLabel: '自习打卡 9 番茄免费领' },
    { id: 'sport_vest',       name: '热血无袖背心',   obtainType: 'study_tomato', reqCount: 3, obtainLabel: '自习打卡 3 番茄免费领' },
    { id: 'campus_tee',       name: '校园短袖T恤',    obtainType: 'free' },
    { id: 'study_hoodie',     name: '学霸冲刺卫衣',   obtainType: 'study_tomato', reqCount: 24, obtainLabel: '自习打卡 24 番茄免费领' },
    { id: 'aero_flight_suit', name: '蓝天纪念飞行服', obtainType: 'event', obtainLabel: '校园活动限定兑换' },
  ],
  bottom: [
    { id: 'straight_pants', name: '经典直筒长裤',   obtainType: 'free' },
    { id: 'cargo_pants',    name: '侧兜工装裤',     obtainType: 'study_tomato', reqCount: 3, obtainLabel: '自习打卡 3 番茄免费领' },
    { id: 'jeans',          name: '单宁牛仔裤',     obtainType: 'free' },
    { id: 'sport_shorts',   name: '活力运动短裤',   obtainType: 'free' },
    { id: 'pleated_skirt',  name: '学院百褶裙',     obtainType: 'free' },
    { id: 'sailor_skirt',   name: '双白边水手裙',   obtainType: 'study_days', reqCount: 2, obtainLabel: '累计自习打卡 2 天免费领' },
    { id: 'plaid_skirt',    name: '英伦格纹百褶裙', obtainType: 'study_tomato', reqCount: 8, obtainLabel: '自习打卡 8 番茄免费领' },
  ],
  shoes: [
    { id: 'sneakers',     name: '校园系带板鞋', obtainType: 'free' },
    { id: 'canvas_shoes', name: '经典帆布鞋',   obtainType: 'free' },
    { id: 'loafer',       name: '学院乐福皮鞋', obtainType: 'free' },
    { id: 'sport_runner', name: '竞速运动跑鞋', obtainType: 'study_tomato', reqCount: 4, obtainLabel: '自习打卡 4 番茄免费领' },
    { id: 'boots',        name: '复古马丁短靴', obtainType: 'study_days', reqCount: 3, obtainLabel: '累计自习打卡 3 天免费领' },
    { id: 'aero_boots',   name: '星航翼纹战靴', obtainType: 'event', obtainLabel: '校园活动限定兑换' },
  ],
  face: [
    { id: 'none',           name: '无眼饰',       obtainType: 'free' },
    { id: 'glasses_square', name: '黑框方眼镜',   obtainType: 'free' },
    { id: 'glasses_round',  name: '金丝圆框镜',   obtainType: 'free' },
    { id: 'sunglasses',     name: '酷炫像素墨镜', obtainType: 'study_tomato', reqCount: 5, obtainLabel: '自习打卡 5 番茄免费领' },
    { id: 'cheek_bandaid',  name: '活力创可贴',   obtainType: 'free' },
    { id: 'star_glasses',   name: '星穹闪光镜',   obtainType: 'study_days', reqCount: 4, obtainLabel: '累计自习打卡 4 天免费领' },
  ],
  neck: [
    { id: 'none',              name: '无颈饰',       obtainType: 'free' },
    { id: 'scarf',             name: '暖意针织围巾', obtainType: 'study_tomato', reqCount: 4, obtainLabel: '自习打卡 4 番茄免费领' },
    { id: 'bow_tie',           name: '学院领结',     obtainType: 'free' },
    { id: 'campus_lanyard',    name: '校园校园卡绳', obtainType: 'free' },
    { id: 'anniversary_scarf', name: '蓝金校庆围巾', obtainType: 'event', obtainLabel: '校园活动限定兑换' },
  ],
  back: [
    { id: 'none',        name: '不背包',         obtainType: 'free' },
    { id: 'backpack',    name: '校园双肩包',     obtainType: 'free' },
    { id: 'messenger',   name: '复古帆布斜挎',   obtainType: 'study_tomato', reqCount: 3, obtainLabel: '自习打卡 3 番茄免费领' },
    { id: 'drawstring',  name: '轻便抽绳包',     obtainType: 'free' },
    { id: 'study_wings', name: '卷卷书页小翼',   obtainType: 'study_tomato', reqCount: 15, obtainLabel: '自习打卡 15 番茄免费领' },
    { id: 'jetpack',     name: '星航微型喷气包', obtainType: 'event', obtainLabel: '航空特色活动兑换' },
  ],
};

const SLOT_MAP = {};
const KEY_MAP = new Map();
const FREE_KEYS = [];
for (const slot of EQUIP_SLOTS) {
  SLOT_MAP[slot] = new Map();
  for (const it of CATALOG[slot]) {
    const key = `${slot}:${it.id}`;
    const rec = { ...it, slot, itemKey: key };
    SLOT_MAP[slot].set(it.id, rec);
    KEY_MAP.set(key, rec);
    if (it.obtainType === 'free') FREE_KEYS.push(key);
  }
}

function normHex(raw, fallback = '#2d68c4') {
  if (typeof raw !== 'string') return fallback;
  const m = raw.trim().match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return fallback;
  const s = m[1].toLowerCase();
  return '#' + (s.length === 3 ? s.split('').map((c) => c + c).join('') : s);
}

function sanitizeWardrobePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {
    hdCharId: Math.max(0, Math.min(13, Number(raw.hdCharId) | 0)),
    eyeStyle: VALID_EYE_STYLES.has(raw.eyeStyle) ? raw.eyeStyle : 'auto',
  };
  for (const slot of EQUIP_SLOTS) {
    const val = String(raw[slot] || '').trim();
    if (!SLOT_MAP[slot].has(val)) return null;
    out[slot] = val;
  }
  for (const ck of COLOR_KEYS) {
    out[ck] = normHex(raw[ck], '#2d68c4');
  }
  return out;
}

function createWardrobeApi({ db, json, fail, readBody }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_wardrobe_unlocks(
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'study',
      source_ref TEXT NOT NULL DEFAULT '',
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, item_key)
    );
    CREATE TABLE IF NOT EXISTS wardrobe_redeem_codes(
      code TEXT PRIMARY KEY COLLATE NOCASE,
      item_key TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      max_uses INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS wardrobe_redeem_logs(
      code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      redeemed_at INTEGER NOT NULL,
      PRIMARY KEY(code, user_id)
    );
  `);

  const Q = {
    getUserWardrobe: db.prepare('SELECT wardrobe_json FROM users WHERE id = ?'),
    setUserWardrobe: db.prepare('UPDATE users SET wardrobe_json = ? WHERE id = ?'),
    listUnlocks: db.prepare('SELECT item_key, source, unlocked_at FROM user_wardrobe_unlocks WHERE user_id = ?'),
    addUnlock: db.prepare('INSERT OR IGNORE INTO user_wardrobe_unlocks(user_id, item_key, source, source_ref, unlocked_at) VALUES(?, ?, ?, ?, ?)'),
    getCode: db.prepare('SELECT code, item_key, title, max_uses, used_count, expires_at FROM wardrobe_redeem_codes WHERE code = ? COLLATE NOCASE'),
    hasRedeemed: db.prepare('SELECT 1 FROM wardrobe_redeem_logs WHERE code = ? COLLATE NOCASE AND user_id = ?'),
    logRedeem: db.prepare('INSERT INTO wardrobe_redeem_logs(code, user_id, redeemed_at) VALUES(?, ?, ?)'),
    incCodeUse: db.prepare('UPDATE wardrobe_redeem_codes SET used_count = used_count + 1 WHERE code = ? COLLATE NOCASE AND (max_uses <= 0 OR used_count < max_uses)'),
    upsertCode: db.prepare('INSERT OR REPLACE INTO wardrobe_redeem_codes(code, item_key, title, max_uses, used_count, expires_at, created_at) VALUES(?, ?, ?, ?, 0, ?, ?)'),
  };

  function getStudyProgress(userId) {
    if (!userId) return { completedPomodoros: 0, studyDays: 0 };
    try {
      const row = db.prepare(`
        SELECT
          COUNT(*) AS completed_cnt,
          COUNT(DISTINCT day_key) AS study_days
        FROM study_pomodoros
        WHERE user_id = ? AND status = 'completed'
      `).get(userId);
      return {
        completedPomodoros: Number(row?.completed_cnt || 0),
        studyDays: Number(row?.study_days || 0),
      };
    } catch {
      return { completedPomodoros: 0, studyDays: 0 };
    }
  }

  function getOwnedSet(userId) {
    const owned = new Set(FREE_KEYS);
    if (!userId) return owned;
    const rows = Q.listUnlocks.all(userId);
    for (const r of rows) {
      if (KEY_MAP.has(r.item_key)) owned.add(r.item_key);
    }
    return owned;
  }

  function buildUserWardrobeSnapshot(userId) {
    let saved = null;
    if (userId) {
      const u = Q.getUserWardrobe.get(userId);
      if (u && u.wardrobe_json) {
        try {
          const parsed = JSON.parse(u.wardrobe_json);
          saved = sanitizeWardrobePayload(parsed);
        } catch {}
      }
    }
    const unlockRows = userId ? Q.listUnlocks.all(userId) : [];
    const unlockedKeys = unlockRows.map((r) => r.item_key).filter((k) => KEY_MAP.has(k));
    const owned = new Set([...FREE_KEYS, ...unlockedKeys]);
    const progress = getStudyProgress(userId);
    const claimableKeys = [];
    if (userId) {
      for (const rec of KEY_MAP.values()) {
        if (owned.has(rec.itemKey)) continue;
        if (rec.obtainType === 'study_tomato' && progress.completedPomodoros >= (rec.reqCount || 1)) {
          claimableKeys.push(rec.itemKey);
        } else if (rec.obtainType === 'study_days' && progress.studyDays >= (rec.reqCount || 1)) {
          claimableKeys.push(rec.itemKey);
        }
      }
    }
    return {
      wardrobe: saved,
      unlockedKeys,
      freeCount: FREE_KEYS.length,
      progress,
      claimableKeys,
    };
  }

  function checkOutfitOwnership(userId, wardrobe) {
    const owned = getOwnedSet(userId);
    const lockedItems = [];
    for (const slot of EQUIP_SLOTS) {
      const id = wardrobe[slot];
      const key = `${slot}:${id}`;
      const rec = KEY_MAP.get(key);
      if (rec && !owned.has(key)) {
        lockedItems.push({
          slot,
          itemId: id,
          itemKey: key,
          name: rec.name,
          obtainType: rec.obtainType,
          obtainLabel: rec.obtainLabel || '需兑换解锁',
        });
      }
    }
    return lockedItems;
  }

  async function handle(req, res, pathname, me) {
    const m = req.method;

    // 1) 获取当前用户衣橱状态、已解锁清单、自习打卡进度与可领清单
    if (pathname === '/api/wardrobe' && m === 'GET') {
      const snap = buildUserWardrobeSnapshot(me ? me.id : 0);
      return json(res, 200, { ok: true, ...snap }), true;
    }

    // 2) 保存分部位搭配（强制逐槽校验拥有权，阻止绕过前端穿戴未解锁兑换服饰）
    if (pathname === '/api/wardrobe/outfit' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后保存着装'), true;
      const b = await readBody(req, 8 * 1024);
      const w = sanitizeWardrobePayload(b?.wardrobe || b);
      if (!w) return fail(res, 400, '着装配置格式无效'), true;
      const locked = checkOutfitOwnership(me.id, w);
      if (locked.length) {
        const names = locked.map((x) => x.name).join('、');
        return json(res, 403, {
          error: `包含尚未解锁的兑换服饰：${names}`,
          lockedItems: locked,
        }), true;
      }
      Q.setUserWardrobe.run(JSON.stringify(w), me.id);
      return json(res, 200, { ok: true, wardrobe: w }), true;
    }

    // 3) 自习打卡达标免费领取服饰
    if (pathname === '/api/wardrobe/claim' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后领取自习奖励'), true;
      const b = await readBody(req, 4 * 1024);
      const itemKey = String(b?.itemKey || '').trim();
      const rec = KEY_MAP.get(itemKey);
      if (!rec) return fail(res, 404, '未找到对应服饰单品'), true;
      if (rec.obtainType === 'free') return fail(res, 400, '该基础服饰已全员免费开放，无需领取'), true;
      if (rec.obtainType !== 'study_tomato' && rec.obtainType !== 'study_days') {
        return fail(res, 400, '该服饰仅支持通过校园活动兑换获得'), true;
      }
      const progress = getStudyProgress(me.id);
      if (rec.obtainType === 'study_tomato' && progress.completedPomodoros < rec.reqCount) {
        const left = rec.reqCount - progress.completedPomodoros;
        return fail(res, 403, `当前已完成 ${progress.completedPomodoros}/${rec.reqCount} 个有效番茄，还差 ${left} 个即可免费领取`), true;
      }
      if (rec.obtainType === 'study_days' && progress.studyDays < rec.reqCount) {
        const left = rec.reqCount - progress.studyDays;
        return fail(res, 403, `当前已累计自习打卡 ${progress.studyDays}/${rec.reqCount} 天，还差 ${left} 天即可免费领取`), true;
      }
      Q.addUnlock.run(me.id, itemKey, rec.obtainType, `req:${rec.reqCount}`, Date.now());
      const snap = buildUserWardrobeSnapshot(me.id);
      return json(res, 200, { ok: true, unlockedKey: itemKey, itemName: rec.name, ...snap }), true;
    }

    // 4) 未来校园活动兑换码兑换服饰
    if (pathname === '/api/wardrobe/redeem' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后兑换活动服饰'), true;
      const b = await readBody(req, 4 * 1024);
      const code = String(b?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code || code.length < 4 || code.length > 32) {
        return fail(res, 400, '请输入有效的活动兑换码'), true;
      }
      const row = Q.getCode.get(code);
      if (!row) return fail(res, 404, '兑换码不存在或已失效'), true;
      const rec = KEY_MAP.get(row.item_key);
      if (!rec) return fail(res, 404, '兑换码绑定的服饰配置无效'), true;
      const now = Date.now();
      if (row.expires_at > 0 && now > row.expires_at) {
        return fail(res, 400, '该活动兑换码已过期'), true;
      }
      if (Q.hasRedeemed.get(row.code, me.id)) {
        return fail(res, 400, '你已使用过该活动兑换码'), true;
      }
      const owned = getOwnedSet(me.id);
      if (owned.has(row.item_key)) {
        return fail(res, 400, `你已拥有「${rec.name}」，无需重复兑换`), true;
      }
      const upd = Q.incCodeUse.run(row.code);
      if (!upd || upd.changes === 0) {
        return fail(res, 400, '该活动兑换码已领完'), true;
      }
      Q.logRedeem.run(row.code, me.id, now);
      Q.addUnlock.run(me.id, row.item_key, 'event_code', row.code, now);
      const snap = buildUserWardrobeSnapshot(me.id);
      return json(res, 200, { ok: true, itemKey: row.item_key, itemName: rec.name, ...snap }), true;
    }

    // 5) 管理员发放活动服饰 / 生成活动兑换码（为未来校园活动预留）
    if (pathname === '/api/wardrobe/admin/grant' && m === 'POST') {
      if (!me || me.role !== 'admin') return fail(res, 403, '需要管理员权限'), true;
      const b = await readBody(req, 4 * 1024);
      const targetUid = Number(b?.userId) | 0;
      const itemKey = String(b?.itemKey || '').trim();
      const rec = KEY_MAP.get(itemKey);
      if (!targetUid || !rec) return fail(res, 400, '参数无效'), true;
      Q.addUnlock.run(targetUid, itemKey, 'admin_event', String(b?.reason || 'event').slice(0, 48), Date.now());
      return json(res, 200, { ok: true, userId: targetUid, itemKey, itemName: rec.name }), true;
    }

    if (pathname === '/api/wardrobe/admin/code' && m === 'POST') {
      if (!me || me.role !== 'admin') return fail(res, 403, '需要管理员权限'), true;
      const b = await readBody(req, 4 * 1024);
      const itemKey = String(b?.itemKey || '').trim();
      const rec = KEY_MAP.get(itemKey);
      if (!rec) return fail(res, 400, '无效的服饰单品键'), true;
      const code = String(b?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        || `BUAA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const maxUses = Math.max(0, Math.min(100000, Number(b?.maxUses ?? 100) | 0));
      const expiresAt = Math.max(0, Number(b?.expiresAt || 0));
      const title = String(b?.title || rec.name).slice(0, 48);
      Q.upsertCode.run(code, itemKey, title, maxUses, expiresAt, Date.now());
      return json(res, 200, { ok: true, code, itemKey, maxUses, expiresAt }), true;
    }

    return false;
  }

  return {
    handle,
    buildUserWardrobeSnapshot,
    sanitizeWardrobePayload,
    checkOutfitOwnership,
    FREE_KEYS,
  };
}

module.exports = {
  createWardrobeApi,
  CATALOG,
  EQUIP_SLOTS,
  FREE_KEYS,
};
