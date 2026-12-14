/**
 * CampusSuite 星布谷地式空间装修权限与解锁后端模块（SQLite 持久化）
 * - 全部 43 款已有基础家具与 24 款已有墙地/窗型/立面均为 free，所有玩家直接拥有权限
 * - 与服装衣橱 100% 统一解锁体系：
 *   1) 自习打卡解锁（study_tomato / study_days，直查 study_pomodoros 真源）
 *   2) 活动兑换码解锁（deco_redeem_codes + deco_redeem_logs 事务防重）
 *   3) 管理员活动发奖与发码接口（/api/deco/admin/grant 与 /api/deco/admin/code）
 * - 保存小屋/社团自习室蓝图时逐件核验家具与硬装所有权，未解锁单品支持 3D 试摆但严禁绕过保存
 */
const crypto = require('crypto');

// 全部可兑换家装单品权威表（不在 LOCKED_DECO_CATALOG 中的合法家具/材质均为全员免费基础款！）
const LOCKED_DECO_ITEMS = [
  { kind: 'furn',  id: 'tomato_clock_stand', name: '番茄专注落地钟', obtainType: 'study_tomato', reqCount: 5,  obtainLabel: '自习打卡 5 番茄免费领' },
  { kind: 'furn',  id: 'cloud_sofa',         name: '云朵双人沙发',   obtainType: 'study_tomato', reqCount: 8,  obtainLabel: '自习打卡 8 番茄免费领' },
  { kind: 'furn',  id: 'study_trophy_shelf', name: '学霸荣誉书架',   obtainType: 'study_tomato', reqCount: 12, obtainLabel: '自习打卡 12 番茄免费领' },
  { kind: 'furn',  id: 'star_projector',     name: '星空氛围投影仪', obtainType: 'study_tomato', reqCount: 18, obtainLabel: '自习打卡 18 番茄免费领' },
  { kind: 'furn',  id: 'sakura_bonsai',      name: '海棠花枝盆景',   obtainType: 'study_days',   reqCount: 3,  obtainLabel: '累计自习打卡 3 天免费领' },
  { kind: 'floor', id: 'starry_wood',        name: '星夜胡桃木地板', obtainType: 'study_days',   reqCount: 2,  obtainLabel: '累计自习打卡 2 天免费领' },
  { kind: 'furn',  id: 'buaa_rocket_model',  name: '长征火箭模型架', obtainType: 'event', obtainLabel: '航空特色活动兑换' },
  { kind: 'furn',  id: 'golden_piano',       name: '星光三角钢琴',   obtainType: 'event', obtainLabel: '校园活动限定兑换' },
  { kind: 'furn',  id: 'astro_cat_capsule',  name: '太空舱猫爬架',   obtainType: 'event', obtainLabel: '航空特色活动兑换' },
  { kind: 'wall',  id: 'sakura_plaster',     name: '海棠樱花墙',     obtainType: 'event', obtainLabel: '校园活动限定兑换' },
];

const FREE_BASE_DECO_COUNT = 88; // 64 基础家具 + 8 地板 + 6 墙面 + 5 窗型 + 5 后墙装饰

const LOCKED_KEY_MAP = new Map(
  LOCKED_DECO_ITEMS.map((it) => {
    const itemKey = `${it.kind}:${it.id}`;
    return [itemKey, { ...it, itemKey }];
  })
);

function createDecoApi({ db, json, fail, readBody }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_deco_unlocks(
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'study',
      source_ref TEXT NOT NULL DEFAULT '',
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, item_key)
    );
    CREATE TABLE IF NOT EXISTS deco_redeem_codes(
      code TEXT PRIMARY KEY COLLATE NOCASE,
      item_key TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      max_uses INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS deco_redeem_logs(
      code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      redeemed_at INTEGER NOT NULL,
      PRIMARY KEY(code, user_id)
    );
  `);

  const Q = {
    listUnlocks: db.prepare('SELECT item_key, source, unlocked_at FROM user_deco_unlocks WHERE user_id = ?'),
    addUnlock: db.prepare('INSERT OR IGNORE INTO user_deco_unlocks(user_id, item_key, source, source_ref, unlocked_at) VALUES(?, ?, ?, ?, ?)'),
    getCode: db.prepare('SELECT code, item_key, title, max_uses, used_count, expires_at FROM deco_redeem_codes WHERE code = ? COLLATE NOCASE'),
    hasRedeemed: db.prepare('SELECT 1 FROM deco_redeem_logs WHERE code = ? COLLATE NOCASE AND user_id = ?'),
    logRedeem: db.prepare('INSERT INTO deco_redeem_logs(code, user_id, redeemed_at) VALUES(?, ?, ?)'),
    incCodeUse: db.prepare('UPDATE deco_redeem_codes SET used_count = used_count + 1 WHERE code = ? COLLATE NOCASE AND (max_uses <= 0 OR used_count < max_uses)'),
    upsertCode: db.prepare('INSERT OR REPLACE INTO deco_redeem_codes(code, item_key, title, max_uses, used_count, expires_at, created_at) VALUES(?, ?, ?, ?, 0, ?, ?)'),
  };

  function getStudyProgress(userId) {
    if (!userId) return { completedPomodoros: 0, studyDays: 0 };
    try {
      const row = db.prepare(`
        SELECT COUNT(*) AS completed_cnt, COUNT(DISTINCT day_key) AS study_days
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

  function getUnlockedSet(userId) {
    const out = new Set();
    if (!userId) return out;
    for (const r of Q.listUnlocks.all(userId)) {
      if (LOCKED_KEY_MAP.has(r.item_key)) out.add(r.item_key);
    }
    return out;
  }

  function buildSnapshot(userId) {
    const unlockedSet = getUnlockedSet(userId);
    const unlockedKeys = [...unlockedSet];
    const progress = getStudyProgress(userId);
    const claimableKeys = [];
    if (userId) {
      for (const rec of LOCKED_KEY_MAP.values()) {
        if (unlockedSet.has(rec.itemKey)) continue;
        if (rec.obtainType === 'study_tomato' && progress.completedPomodoros >= (rec.reqCount || 1)) {
          claimableKeys.push(rec.itemKey);
        } else if (rec.obtainType === 'study_days' && progress.studyDays >= (rec.reqCount || 1)) {
          claimableKeys.push(rec.itemKey);
        }
      }
    }
    return {
      unlockedKeys,
      freeCount: FREE_BASE_DECO_COUNT,
      progress,
      claimableKeys,
    };
  }

  function checkLayoutOwnership(userId, layout) {
    if (!layout || typeof layout !== 'object') return [];
    const unlocked = getUnlockedSet(userId);
    const locked = [];
    const seen = new Set();
    const check = (kind, id) => {
      if (!id) return;
      const key = `${kind}:${id}`;
      const rec = LOCKED_KEY_MAP.get(key);
      if (!rec) return; // 免费基础款全部放行
      if (unlocked.has(key) || seen.has(key)) return;
      seen.add(key);
      locked.push({
        kind,
        id,
        itemKey: key,
        name: rec.name,
        obtainType: rec.obtainType,
        obtainLabel: rec.obtainLabel || '需兑换解锁',
      });
    };
    for (const it of (layout.items || [])) {
      if (it && it.type) check('furn', it.type);
    }
    if (layout.shell) {
      if (layout.shell.floorStyle) check('floor', layout.shell.floorStyle);
      if (layout.shell.wallStyle) check('wall', layout.shell.wallStyle);
    }
    return locked;
  }

  async function handle(req, res, pathname, me) {
    const m = req.method;

    // 1) 获取当前玩家家装解锁状态、自习打卡进度与可领清单
    if (pathname === '/api/deco' && m === 'GET') {
      return json(res, 200, { ok: true, ...buildSnapshot(me ? me.id : 0) }), true;
    }

    // 2) 自习打卡达标免费领取家装/材质
    if (pathname === '/api/deco/claim' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后领取自习家装奖励'), true;
      const b = await readBody(req, 4 * 1024);
      const itemKey = String(b?.itemKey || '').trim();
      const rec = LOCKED_KEY_MAP.get(itemKey);
      if (!rec) return fail(res, 404, '未找到对应兑换家装单品'), true;
      if (rec.obtainType !== 'study_tomato' && rec.obtainType !== 'study_days') {
        return fail(res, 400, '该家装仅支持通过校园活动兑换获得'), true;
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
      return json(res, 200, { ok: true, unlockedKey: itemKey, itemName: rec.name, ...buildSnapshot(me.id) }), true;
    }

    // 3) 校园活动兑换码解锁家具/材质
    if (pathname === '/api/deco/redeem' && m === 'POST') {
      if (!me) return fail(res, 401, '请先登录后兑换活动家装'), true;
      const b = await readBody(req, 4 * 1024);
      const code = String(b?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code || code.length < 4 || code.length > 32) {
        return fail(res, 400, '请输入有效的活动兑换码'), true;
      }
      const row = Q.getCode.get(code);
      if (!row) return fail(res, 404, '兑换码不存在或已失效'), true;
      const rec = LOCKED_KEY_MAP.get(row.item_key);
      if (!rec) return fail(res, 404, '兑换码绑定的家装配置无效'), true;
      const now = Date.now();
      if (row.expires_at > 0 && now > row.expires_at) {
        return fail(res, 400, '该活动兑换码已过期'), true;
      }
      if (Q.hasRedeemed.get(row.code, me.id)) {
        return fail(res, 400, '你已使用过该活动兑换码'), true;
      }
      if (getUnlockedSet(me.id).has(row.item_key)) {
        return fail(res, 400, `你已拥有「${rec.name}」，无需重复兑换`), true;
      }
      const upd = Q.incCodeUse.run(row.code);
      if (!upd || upd.changes === 0) {
        return fail(res, 400, '该活动兑换码已领完'), true;
      }
      Q.logRedeem.run(row.code, me.id, now);
      Q.addUnlock.run(me.id, row.item_key, 'event_code', row.code, now);
      return json(res, 200, { ok: true, itemKey: row.item_key, itemName: rec.name, ...buildSnapshot(me.id) }), true;
    }

    // 4) 管理员发放活动家装 / 生成活动兑换码
    if (pathname === '/api/deco/admin/grant' && m === 'POST') {
      if (!me || me.role !== 'admin') return fail(res, 403, '需要管理员权限'), true;
      const b = await readBody(req, 4 * 1024);
      const targetUid = Number(b?.userId) | 0;
      const itemKey = String(b?.itemKey || '').trim();
      const rec = LOCKED_KEY_MAP.get(itemKey);
      if (!targetUid || !rec) return fail(res, 400, '参数无效'), true;
      Q.addUnlock.run(targetUid, itemKey, 'admin_event', String(b?.reason || 'event').slice(0, 48), Date.now());
      return json(res, 200, { ok: true, userId: targetUid, itemKey, itemName: rec.name }), true;
    }

    if (pathname === '/api/deco/admin/code' && m === 'POST') {
      if (!me || me.role !== 'admin') return fail(res, 403, '需要管理员权限'), true;
      const b = await readBody(req, 4 * 1024);
      const itemKey = String(b?.itemKey || '').trim();
      const rec = LOCKED_KEY_MAP.get(itemKey);
      if (!rec) return fail(res, 400, '无效的家装单品键'), true;
      const code = String(b?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        || `HOME-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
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
    buildSnapshot,
    checkLayoutOwnership,
    LOCKED_DECO_ITEMS,
  };
}

module.exports = {
  createDecoApi,
  LOCKED_DECO_ITEMS,
};
