// hibuaa · 三校区公网共创工作台后端模块（严守安全边界：仅管理员 + 授权共创者可访问；零源码/发版暴露；OSS 密钥永不下发客户端）
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { renderCloudStudioPage } = require('./studio-cloud-ui.js');
const { detectAttackInFields } = require('../../community-system/server/content-filter');

const CATALOG_PATH = path.join(__dirname, 'studio-catalog-data.json');
const CATALOG = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
const SYSTEM_LIST = (CATALOG.systems || []).filter((s) => s && s.id && s.group !== 'engine_sec');
const SYSTEM_GROUPS = (CATALOG.systemGroups || []).filter((g) => g && g.id && g.id !== 'engine_sec');
const BUILDING_MAP = new Map((CATALOG.buildings || []).map((b) => [b.id, { ...b, kind: 'building' }]));
const SYSTEM_MAP = new Map(SYSTEM_LIST.map((s) => [s.id, { ...s, kind: 'system', campus: s.previewCampus || 'xueyuanlu' }]));
const MODULE_MAP = new Map([...BUILDING_MAP.entries(), ...SYSTEM_MAP.entries()]);
const LEGACY_MODULE_ALIAS = {
  'sys-hud-dock': 'sys-ui-hud-top',
  'sys-profile-card': 'sys-ui-profile-card',
  'sys-friends-chat': 'sys-ui-chat-bubble',
  'sys-settings-i18n': 'sys-ui-settings-i18n',
  'sys-map-events': 'sys-ui-map-events',
  'sys-vc-butler': 'sys-vc-garden',
};
function resolveModuleId(rawId) {
  const id = String(rawId || '').trim();
  if (MODULE_MAP.has(id)) return id;
  if (LEGACY_MODULE_ALIAS[id] && MODULE_MAP.has(LEGACY_MODULE_ALIAS[id])) return LEGACY_MODULE_ALIAS[id];
  return '';
}
const CAMPUS_MAP_FILES = {
  xueyuanlu: 'campus-minimap-base.jpg',
  shahe: 'shahe-minimap-base.jpg',
  hangzhou: 'hangzhou-minimap-base.jpg',
  baimahu: 'baimahu-minimap-base.jpg',
};
const VALID_STATUS = new Set(['draft', 'wip', 'local_done', 'live']);
const VALID_PITCH = new Set(['eye', 'up', 'aerial', 'interior']);
const VALID_TASK_STATUS = new Set(['open', 'in_progress', 'done', 'dismissed']);
const VALID_PROPOSAL_STATUS = new Set(['draft', 'pending_review', 'recommended', 'changes_requested', 'adopted', 'archived']);
const VALID_AMBIANCE = new Set(['', 'warm', 'cool', 'night_glow']);
const SAFE_PREVIEW_URL_RE = /^\/preview\/[a-zA-Z0-9._\/-]{1,120}$/;

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function computePoseMeta(x, z, targetX, targetZ) {
  const dx = targetX - x;
  const dz = targetZ - z;
  const distM = Math.hypot(dx, dz);
  let deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  const yawDeg = Math.round(deg * 10) / 10;
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  const cardinal = dirs[Math.round(yawDeg / 45) % 8];
  return {
    x: Math.round(x * 10) / 10,
    z: Math.round(z * 10) / 10,
    targetX: Math.round(targetX * 10) / 10,
    targetZ: Math.round(targetZ * 10) / 10,
    yawDeg,
    cardinal,
    distM: Math.round(distM * 10) / 10,
  };
}

function normalizeRegion(raw) {
  let r = String(raw || '').trim().toLowerCase();
  r = r.replace(/^https?:\/\//, '').replace(/\.aliyuncs\.com.*$/, '').replace(/^oss-/, '').replace(/-internal$/, '');
  return r ? 'oss-' + r : 'oss-cn-beijing';
}

function normalizePrefix(raw) {
  const p = String(raw || 'hibuaa-studio').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!p) return 'hibuaa-studio';
  // 若配置文件指向 prod_db_backups 子目录，自动回退到父前缀 hibuaa-studio 以共享主图库
  return p.replace(/\/prod_db_backups$/i, '') || 'hibuaa-studio';
}

function encodeOssPath(key) {
  return String(key || '')
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}

function decodeImageDataUrl(raw, maxBytes = 6 * 1024 * 1024) {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(raw || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > maxBytes) return null;
  const det = detectImageType(buf);
  if (!det) return null;
  return { ...det, buf };
}

function createStudioCloud({ db, dbPath, json, fail, readBody, cleanText, ipOf, moderateText, moderateImage, onSecurityAlert, getDeps }) {
  function checkStudioAttack(req, me, fields, routeTag) {
    const hit = detectAttackInFields(fields);
    if (!hit) return null;
    if (typeof onSecurityAlert === 'function') {
      try {
        onSecurityAlert({
          kind: 'studio_attack_payload',
          title: `🚨 共创工作台拦截到攻击载荷（${hit.label}）`,
          severity: 'red',
          ip: typeof ipOf === 'function' ? ipOf(req) : '',
          userId: me?.id || 0,
          userName: me?.name || '',
          target: `${routeTag} · ${hit.subject}`,
          detail: `命中特征「${hit.label}」（片段：${hit.sample}），已阻断写入`,
        });
      } catch {}
    }
    return hit;
  }
  // ---------- 1. 增量建表（纯新增，绝不改动既有表） ----------
  db.exec(`
    CREATE TABLE IF NOT EXISTS studio_cloud_photos (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      campus TEXT NOT NULL DEFAULT 'xueyuanlu',
      filename TEXT NOT NULL,
      orig_name TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      pitch_hint TEXT NOT NULL DEFAULT 'eye',
      source TEXT NOT NULL DEFAULT 'cloud',
      storage TEXT NOT NULL DEFAULT 'oss',
      oss_key TEXT NOT NULL DEFAULT '',
      camera_pose_json TEXT NOT NULL DEFAULT '',
      uploader_id INTEGER NOT NULL DEFAULT 0,
      uploader_name TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_sc_photos_mod ON studio_cloud_photos(module_id, deleted, created_at);

    CREATE TABLE IF NOT EXISTS studio_cloud_module_states (
      module_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS studio_cloud_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module_id TEXT NOT NULL,
      campus TEXT NOT NULL DEFAULT 'xueyuanlu',
      content TEXT NOT NULL,
      photo_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'open',
      author_id INTEGER NOT NULL DEFAULT 0,
      author_name TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sc_tasks_mod ON studio_cloud_tasks(module_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sc_tasks_status ON studio_cloud_tasks(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS studio_cloud_proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module_id TEXT NOT NULL,
      module_kind TEXT NOT NULL DEFAULT 'building',
      campus TEXT NOT NULL DEFAULT 'xueyuanlu',
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      photo_ids_json TEXT NOT NULL DEFAULT '[]',
      preview_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending_review',
      author_id INTEGER NOT NULL DEFAULT 0,
      author_name TEXT NOT NULL DEFAULT '',
      reviewer_id INTEGER NOT NULL DEFAULT 0,
      reviewer_name TEXT NOT NULL DEFAULT '',
      review_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sc_prop_mod ON studio_cloud_proposals(module_id, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sc_prop_status ON studio_cloud_proposals(status, updated_at DESC);

    CREATE TABLE IF NOT EXISTS studio_cloud_content_proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      summary TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending_review',
      author_id INTEGER NOT NULL DEFAULT 0,
      author_name TEXT NOT NULL DEFAULT '',
      reviewer_id INTEGER NOT NULL DEFAULT 0,
      reviewer_name TEXT NOT NULL DEFAULT '',
      review_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sc_cprop_kind ON studio_cloud_content_proposals(kind, status, updated_at DESC);
  `);

  const Q = {
    allPhotos: db.prepare('SELECT * FROM studio_cloud_photos ORDER BY created_at ASC'),
    photoById: db.prepare('SELECT * FROM studio_cloud_photos WHERE id = ?'),
    upsertPhoto: db.prepare(`INSERT INTO studio_cloud_photos(
      id, module_id, campus, filename, orig_name, caption, pitch_hint, source, storage, oss_key,
      camera_pose_json, uploader_id, uploader_name, created_at, updated_at, deleted
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      caption = excluded.caption,
      pitch_hint = excluded.pitch_hint,
      camera_pose_json = excluded.camera_pose_json,
      updated_at = excluded.updated_at,
      deleted = excluded.deleted`),
    markPhotoDeleted: db.prepare('UPDATE studio_cloud_photos SET deleted = 1, updated_at = ? WHERE id = ?'),
    allModStates: db.prepare('SELECT * FROM studio_cloud_module_states'),
    upsertModState: db.prepare(`INSERT INTO studio_cloud_module_states(module_id, status, notes, updated_by, updated_at)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(module_id) DO UPDATE SET
        status = excluded.status,
        notes = excluded.notes,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at`),
    listTasksAll: db.prepare('SELECT * FROM studio_cloud_tasks ORDER BY CASE status WHEN \'open\' THEN 0 WHEN \'in_progress\' THEN 1 ELSE 2 END, created_at DESC LIMIT 300'),
    listTasksByMod: db.prepare('SELECT * FROM studio_cloud_tasks WHERE module_id = ? ORDER BY created_at DESC LIMIT 100'),
    taskById: db.prepare('SELECT * FROM studio_cloud_tasks WHERE id = ?'),
    insertTask: db.prepare(`INSERT INTO studio_cloud_tasks(module_id, campus, content, photo_ids_json, status, author_id, author_name, admin_note, created_at, updated_at)
      VALUES(?, ?, ?, ?, 'open', ?, ?, '', ?, ?)`),
    updateTask: db.prepare('UPDATE studio_cloud_tasks SET content = ?, photo_ids_json = ?, status = ?, admin_note = ?, updated_at = ? WHERE id = ?'),
    deleteTask: db.prepare('DELETE FROM studio_cloud_tasks WHERE id = ?'),
    listProposalsAll: db.prepare(`SELECT * FROM studio_cloud_proposals ORDER BY CASE status
      WHEN 'recommended' THEN 0 WHEN 'pending_review' THEN 1 WHEN 'changes_requested' THEN 2 WHEN 'draft' THEN 3 WHEN 'adopted' THEN 4 ELSE 5 END, updated_at DESC LIMIT 600`),
    proposalById: db.prepare('SELECT * FROM studio_cloud_proposals WHERE id = ?'),
    insertProposal: db.prepare(`INSERT INTO studio_cloud_proposals(
      module_id, module_kind, campus, title, summary, tag, payload_json, photo_ids_json, preview_url,
      status, author_id, author_name, created_at, updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
    updateProposalAuthor: db.prepare(`UPDATE studio_cloud_proposals
      SET title = ?, summary = ?, tag = ?, payload_json = ?, photo_ids_json = ?, preview_url = ?, status = ?, updated_at = ? WHERE id = ?`),
    updateProposalReview: db.prepare(`UPDATE studio_cloud_proposals
      SET status = ?, reviewer_id = ?, reviewer_name = ?, review_note = ?, updated_at = ? WHERE id = ?`),
    archiveCompetingProposals: db.prepare(`UPDATE studio_cloud_proposals
      SET status = 'archived', updated_at = ? WHERE module_id = ? AND id != ? AND status IN ('pending_review', 'recommended')`),
    deleteProposal: db.prepare('DELETE FROM studio_cloud_proposals WHERE id = ?'),
    listContentProps: db.prepare(`SELECT * FROM studio_cloud_content_proposals ORDER BY CASE status
      WHEN 'recommended' THEN 0 WHEN 'pending_review' THEN 1 WHEN 'changes_requested' THEN 2 WHEN 'draft' THEN 3 WHEN 'adopted' THEN 4 ELSE 5 END, updated_at DESC LIMIT 300`),
    contentPropById: db.prepare('SELECT * FROM studio_cloud_content_proposals WHERE id = ?'),
    insertContentProp: db.prepare(`INSERT INTO studio_cloud_content_proposals(
      kind, title, payload_json, summary, status, author_id, author_name, created_at, updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?)`),
    updateContentPropAuthor: db.prepare(`UPDATE studio_cloud_content_proposals
      SET title = ?, payload_json = ?, summary = ?, status = ?, updated_at = ? WHERE id = ?`),
    updateContentPropReview: db.prepare(`UPDATE studio_cloud_content_proposals
      SET status = ?, reviewer_id = ?, reviewer_name = ?, review_note = ?, updated_at = ? WHERE id = ?`),
    deleteContentProp: db.prepare('DELETE FROM studio_cloud_content_proposals WHERE id = ?'),
  };

  // ---------- 2. 本地上传降级目录与阿里云 OSS 零依赖签名客户端 ----------
  const localUploadDir = path.join(path.dirname(dbPath), 'studio_cloud_uploads');
  const uploadRateMap = new Map(); // userId -> timestamps[]

  function isUploadRateLimited(userId) {
    const now = Date.now();
    const list = (uploadRateMap.get(userId) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (list.length >= 24) {
      uploadRateMap.set(userId, list);
      return true;
    }
    list.push(now);
    uploadRateMap.set(userId, list);
    return false;
  }

  let _ossCfgCache = { at: 0, cfg: null };
  function loadOssCfg() {
    const now = Date.now();
    if (now - _ossCfgCache.at < 15000) return _ossCfgCache.cfg;
    const candidates = [
      process.env.CAMPUS_OSS_CONFIG || '',
      path.join(path.dirname(dbPath), 'oss-config.json'),
      '/opt/campus/db/oss-config.json',
      '/opt/campus/oss-backup.json',
      '.\\_archive\\creator_studio\\oss-config.json',
    ].filter(Boolean);
    let loaded = null;
    for (const fp of candidates) {
      try {
        if (!fs.existsSync(fp)) continue;
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (parsed && parsed.bucket && parsed.accessKeyId && parsed.accessKeySecret && parsed.enabled !== false) {
          loaded = {
            bucket: String(parsed.bucket).trim().toLowerCase(),
            region: normalizeRegion(parsed.region || 'oss-cn-beijing'),
            accessKeyId: String(parsed.accessKeyId).trim(),
            accessKeySecret: String(parsed.accessKeySecret).trim(),
            prefix: normalizePrefix(parsed.prefix || 'hibuaa-studio'),
            useInternal: Boolean(parsed.useInternal),
            endpointOverride: String(parsed.endpointOverride || '').trim(),
          };
          break;
        }
      } catch {}
    }
    _ossCfgCache = { at: now, cfg: loaded };
    return loaded;
  }

  function getServerOssOrigin(cfg) {
    if (cfg.endpointOverride) return cfg.endpointOverride.replace(/\/+$/, '');
    return cfg.useInternal
      ? `https://${cfg.bucket}.${cfg.region}-internal.aliyuncs.com`
      : `https://${cfg.bucket}.${cfg.region}.aliyuncs.com`;
  }

  function getPublicOssOrigin(cfg) {
    if (cfg.endpointOverride) return cfg.endpointOverride.replace(/\/+$/, '');
    return `https://${cfg.bucket}.${cfg.region}.aliyuncs.com`;
  }

  function signOssHeader(cfg, method, key, contentType, dateStr) {
    const cleanKey = String(key || '').replace(/^\/+/, '');
    const sts = `${method.toUpperCase()}\n\n${contentType || ''}\n${dateStr}\n/${cfg.bucket}/${cleanKey}`;
    const sig = crypto.createHmac('sha1', cfg.accessKeySecret).update(sts, 'utf8').digest('base64');
    return `OSS ${cfg.accessKeyId}:${sig}`;
  }

  function signPublicGetUrl(cfg, key, expiresSec = 900) {
    const cleanKey = String(key || '').replace(/^\/+/, '');
    const expires = Math.floor(Date.now() / 1000) + Math.max(60, Number(expiresSec) || 900);
    const sts = `GET\n\n\n${expires}\n/${cfg.bucket}/${cleanKey}`;
    const sig = crypto.createHmac('sha1', cfg.accessKeySecret).update(sts, 'utf8').digest('base64');
    const qs = `OSSAccessKeyId=${encodeURIComponent(cfg.accessKeyId)}&Expires=${expires}&Signature=${encodeURIComponent(sig)}`;
    return `${getPublicOssOrigin(cfg)}/${encodeOssPath(cleanKey)}?${qs}`;
  }

  async function ossPut(cfg, key, buf, contentType) {
    const cleanKey = String(key || '').replace(/^\/+/, '');
    const dateStr = new Date().toUTCString();
    const auth = signOssHeader(cfg, 'PUT', cleanKey, contentType, dateStr);
    const url = `${getServerOssOrigin(cfg)}/${encodeOssPath(cleanKey)}`;
    const r = await fetch(url, {
      method: 'PUT',
      headers: { Date: dateStr, Authorization: auth, 'Content-Type': contentType },
      body: buf,
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new Error(`OSS PUT HTTP ${r.status}: ${txt.slice(0, 140)}`);
    }
    return true;
  }

  async function ossGetJson(cfg, key) {
    const cleanKey = String(key || '').replace(/^\/+/, '');
    const dateStr = new Date().toUTCString();
    const auth = signOssHeader(cfg, 'GET', cleanKey, '', dateStr);
    const url = `${getServerOssOrigin(cfg)}/${encodeOssPath(cleanKey)}`;
    const r = await fetch(url, {
      method: 'GET',
      headers: { Date: dateStr, Authorization: auth },
    });
    if (!r.ok) throw new Error(`OSS GET HTTP ${r.status}`);
    return r.json();
  }

  async function ossDelete(cfg, key) {
    const cleanKey = String(key || '').replace(/^\/+/, '');
    const dateStr = new Date().toUTCString();
    const auth = signOssHeader(cfg, 'DELETE', cleanKey, '', dateStr);
    const url = `${getServerOssOrigin(cfg)}/${encodeOssPath(cleanKey)}`;
    await fetch(url, { method: 'DELETE', headers: { Date: dateStr, Authorization: auth } }).catch(() => {});
  }

  // ---------- 3. 从 OSS 缓存基线 761 张图库并叠加上传/修改增量 ----------
  let _ossBaseCache = { at: 0, photosByMod: {}, moduleStates: {}, photoById: new Map(), backedUpAt: '' };
  async function loadOssBaseSnapshot(force = false) {
    const cfg = loadOssCfg();
    if (!cfg) return _ossBaseCache;
    const now = Date.now();
    if (!force && _ossBaseCache.at > 0 && now - _ossBaseCache.at < 90000) return _ossBaseCache;
    try {
      const parsed = await ossGetJson(cfg, `${cfg.prefix}/backups/studio_db.latest.json`);
      const dbObj = parsed?.db || parsed || {};
      const photosByMod = dbObj.photos || {};
      const photoById = new Map();
      for (const [modId, list] of Object.entries(photosByMod)) {
        for (const ph of list || []) {
          if (ph && ph.id) photoById.set(ph.id, { ...ph, moduleId: modId });
        }
      }
      _ossBaseCache = {
        at: now,
        photosByMod,
        moduleStates: dbObj.moduleStates || {},
        photoById,
        backedUpAt: parsed?.backedUpAt || '',
      };
    } catch (err) {
      console.warn('[studio-cloud] loadOssBaseSnapshot skipped:', err.message);
      _ossBaseCache.at = now - 60000; // 30s 后再重试
    }
    return _ossBaseCache;
  }

  function safeParseJson(str, fallback = null) {
    if (!str) return fallback;
    try { return JSON.parse(str); } catch { return fallback; }
  }

  function formatTaskRow(r) {
    return {
      id: r.id,
      moduleId: r.module_id,
      campus: r.campus || 'xueyuanlu',
      content: r.content,
      photoIds: safeParseJson(r.photo_ids_json, []) || [],
      status: r.status || 'open',
      authorId: Number(r.author_id || 0),
      authorName: r.author_name || '',
      adminNote: r.admin_note || '',
      createdAt: Number(r.created_at || 0),
      updatedAt: Number(r.updated_at || 0),
    };
  }

  function formatProposalRow(r) {
    const mod = MODULE_MAP.get(r.module_id);
    return {
      id: r.id,
      moduleId: r.module_id,
      moduleName: mod ? mod.name : r.module_id,
      moduleKind: r.module_kind || (mod ? mod.kind : 'building'),
      campus: r.campus || (mod ? mod.campus : 'xueyuanlu') || 'xueyuanlu',
      title: r.title,
      summary: r.summary || '',
      tag: r.tag || '',
      payload: safeParseJson(r.payload_json, {}) || {},
      photoIds: safeParseJson(r.photo_ids_json, []) || [],
      previewUrl: r.preview_url || '',
      status: r.status || 'pending_review',
      authorId: Number(r.author_id || 0),
      authorName: r.author_name || '',
      reviewerId: Number(r.reviewer_id || 0),
      reviewerName: r.reviewer_name || '',
      reviewNote: r.review_note || '',
      createdAt: Number(r.created_at || 0),
      updatedAt: Number(r.updated_at || 0),
    };
  }

  function sanitizeProposalPayload(mod, rawBody, req, me, routeTag) {
    const out = {};
    if (mod.kind === 'building') {
      const vo = rawBody && typeof rawBody.visualOverrides === 'object' && rawBody.visualOverrides ? rawBody.visualOverrides : {};
      const cleanVo = {};
      if (typeof vo.tintHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(vo.tintHex.trim())) {
        cleanVo.tintHex = vo.tintHex.trim().toLowerCase();
      }
      if (vo.heightScale !== undefined && vo.heightScale !== '' && Number.isFinite(Number(vo.heightScale))) {
        const hs = Math.round(Math.max(0.6, Math.min(1.6, Number(vo.heightScale))) * 100) / 100;
        if (hs !== 1) cleanVo.heightScale = hs;
      }
      if (typeof vo.ambiance === 'string' && VALID_AMBIANCE.has(vo.ambiance.trim())) {
        if (vo.ambiance.trim()) cleanVo.ambiance = vo.ambiance.trim();
      }
      if (typeof vo.signText === 'string' && vo.signText.trim()) {
        const st = cleanText(vo.signText, 24);
        const atk = checkStudioAttack(req, me, [{ subject: '方案门牌文字', text: st, mode: 'strict' }], routeTag);
        if (atk) return { err: `方案门牌文字包含不安全字符（${atk.label}），已被拦截` };
        if (st) cleanVo.signText = st;
      }
      if (Object.keys(cleanVo).length) out.visualOverrides = cleanVo;
    } else if (mod.kind === 'system' && Array.isArray(mod.params)) {
      const changes = [];
      const allowByKey = new Map(mod.params.map((p) => [p.key, p]));
      const arr = Array.isArray(rawBody?.paramChanges) ? rawBody.paramChanges : [];
      for (const ch of arr.slice(0, 12)) {
        if (!ch || typeof ch !== 'object') continue;
        const spec = allowByKey.get(String(ch.key || ''));
        if (!spec) continue;
        const nextNum = Number(ch.to);
        if (!Number.isFinite(nextNum)) continue;
        const clamped = Math.max(Number(spec.min ?? -1e6), Math.min(Number(spec.max ?? 1e6), nextNum));
        if (clamped === Number(spec.current)) continue;
        changes.push({
          key: spec.key,
          label: spec.label,
          from: Number(spec.current),
          to: clamped,
          unit: spec.unit || '',
        });
      }
      if (changes.length) out.paramChanges = changes;
    }
    return { payload: out };
  }

  async function buildMergedBootstrap(me) {
    const base = await loadOssBaseSnapshot(false);
    const dbPhotoRows = Q.allPhotos.all();
    const dbStateRows = Q.allModStates.all();
    const allTasks = Q.listTasksAll.all().map(formatTaskRow);
    const isAdmin = me.role === 'admin';
    const isReviewer = Boolean(isAdmin || me.studioReviewer);
    const visibleProposals = Q.listProposalsAll.all()
      .map(formatProposalRow)
      .filter((p) => p.status !== 'draft' || Number(p.authorId) === Number(me.id));
    const proposalsByMod = new Map();
    for (const p of visibleProposals) {
      if (!proposalsByMod.has(p.moduleId)) proposalsByMod.set(p.moduleId, []);
      proposalsByMod.get(p.moduleId).push(p);
    }

    const dbPhotoById = new Map(dbPhotoRows.map((r) => [r.id, r]));
    const dbStateByMod = new Map(dbStateRows.map((r) => [r.module_id, r]));
    const tasksByMod = new Map();
    for (const t of allTasks) {
      if (!tasksByMod.has(t.moduleId)) tasksByMod.set(t.moduleId, []);
      tasksByMod.get(t.moduleId).push(t);
    }
    const mergePhotosFor = (modId) => {
      const mergedPhotos = [];
      const seenIds = new Set();
      for (const ph of base.photosByMod[modId] || []) {
        if (!ph || !ph.id) continue;
        seenIds.add(ph.id);
        const ov = dbPhotoById.get(ph.id);
        if (ov && ov.deleted) continue;
        const pose = ov ? safeParseJson(ov.camera_pose_json, null) : (ph.cameraPose || null);
        mergedPhotos.push({
          id: ph.id,
          filename: ph.filename,
          origName: ph.origName || ph.filename,
          caption: ov ? ov.caption : (ph.caption || ''),
          pitchHint: ov ? ov.pitch_hint : (ph.pitchHint || 'eye'),
          source: ph.source || 'oss_base',
          isBase: true,
          storage: ph.storage || 'oss',
          ossKey: ph.ossKey || '',
          cameraPose: pose,
          uploaderId: ov ? Number(ov.uploader_id || 0) : 0,
          uploaderName: (ov && ov.uploader_name) ? ov.uploader_name : '原参考图库',
          canEdit: isAdmin,
          canDelete: isAdmin,
          url: `/api/studio-cloud/media/${encodeURIComponent(modId)}/${encodeURIComponent(ph.filename)}`,
          createdAt: ph.createdAt || '',
        });
      }
      for (const row of dbPhotoRows) {
        if (row.module_id !== modId || row.deleted || seenIds.has(row.id)) continue;
        seenIds.add(row.id);
        const isOwner = Number(row.uploader_id) === Number(me.id);
        mergedPhotos.push({
          id: row.id,
          filename: row.filename,
          origName: row.orig_name || row.filename,
          caption: row.caption || '',
          pitchHint: row.pitch_hint || 'eye',
          source: row.source || 'cloud',
          isBase: false,
          storage: row.storage || 'oss',
          ossKey: row.oss_key || '',
          cameraPose: safeParseJson(row.camera_pose_json, null),
          uploaderId: Number(row.uploader_id || 0),
          uploaderName: row.uploader_name || '共创者',
          canEdit: isAdmin || isOwner,
          canDelete: isAdmin || isOwner,
          url: `/api/studio-cloud/media/${encodeURIComponent(modId)}/${encodeURIComponent(row.filename)}`,
          createdAt: new Date(Number(row.created_at || Date.now())).toISOString(),
        });
      }
      return mergedPhotos;
    };

    const computeBuildingHealth = (status, photos, openTaskCount) => {
      const total = photos.length;
      const baseCount = photos.filter((p) => p.isBase).length;
      const contribCount = total - baseCount;
      const posedCount = photos.filter((p) => p.cameraPose && Number.isFinite(p.cameraPose.x)).length;
      if (total === 0) {
        return {
          level: 'missing',
          label: '缺实拍素材',
          hint: '还没有任何参考照片，欢迎上传正面 / 侧面 / 入口实拍',
          baseCount,
          contribCount,
          posedCount,
        };
      }
      if (total <= 2) {
        return {
          level: 'low',
          label: '素材偏少',
          hint: `目前仅 ${total} 张参考图，建议补拍侧面、背面或入口细节`,
          baseCount,
          contribCount,
          posedCount,
        };
      }
      const stHint = status === 'draft'
        ? `已有 ${total} 张参考图（草模待精修），欢迎对照 3D 模型提细化建议`
        : (posedCount === 0
          ? `已有 ${total} 张参考图（未标拍摄方位），可标方位或对照 3D 提细节优化`
          : `已有 ${total} 张参考图（${posedCount} 张已标方位）${openTaskCount ? ` · ${openTaskCount} 条待优化` : ' · 可对照 3D 继续精修'}`);
      return {
        level: 'good',
        label: status === 'draft' ? '有图待建' : (status === 'wip' ? '精修中' : '素材较齐'),
        hint: stHint,
        baseCount,
        contribCount,
        posedCount,
      };
    };

    const buildings = (CATALOG.buildings || []).map((b) => {
      const baseSt = base.moduleStates[b.id] || {};
      const ovSt = dbStateByMod.get(b.id);
      const status = (ovSt && VALID_STATUS.has(ovSt.status)) ? ovSt.status : (VALID_STATUS.has(baseSt.status) ? baseSt.status : b.defaultStatus);
      const notes = ovSt ? (ovSt.notes || '') : (baseSt.notes || '');
      const mergedPhotos = mergePhotosFor(b.id);
      const modTasks = tasksByMod.get(b.id) || [];
      const modProps = proposalsByMod.get(b.id) || [];
      const openTaskCount = modTasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
      return {
        id: b.id,
        kind: 'building',
        name: b.name,
        campus: b.campus,
        x: b.x,
        z: b.z,
        tpKey: b.tpKey || '',
        cat: b.cat || 'study',
        tier: b.tier || 2,
        protected: Boolean(b.protected),
        desc: b.desc || '',
        focusScope: b.focusScope || '',
        status,
        notes,
        photos: mergedPhotos,
        tasks: modTasks,
        proposals: modProps,
        openTaskCount,
        pendingProposalCount: modProps.filter((p) => p.status === 'pending_review' || p.status === 'recommended').length,
        health: computeBuildingHealth(status, mergedPhotos, openTaskCount),
      };
    });

    const systems = SYSTEM_LIST.map((s) => {
      const baseSt = base.moduleStates[s.id] || {};
      const ovSt = dbStateByMod.get(s.id);
      const status = (ovSt && VALID_STATUS.has(ovSt.status)) ? ovSt.status : (VALID_STATUS.has(baseSt.status) ? baseSt.status : (s.defaultStatus || 'live'));
      const notes = ovSt ? (ovSt.notes || '') : (baseSt.notes || '');
      const mergedPhotos = mergePhotosFor(s.id);
      const modTasks = tasksByMod.get(s.id) || [];
      const modProps = proposalsByMod.get(s.id) || [];
      const openTaskCount = modTasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
      return {
        id: s.id,
        kind: 'system',
        group: s.group,
        icon: s.icon || '🎮',
        name: s.name,
        desc: s.desc || '',
        needs: s.needs || '欢迎上传参考截图或提手感/数值改进建议',
        previewCampus: s.previewCampus || 'xueyuanlu',
        previewTp: s.previewTp || '',
        scopeHint: s.scopeHint || 'frontend',
        params: Array.isArray(s.params) ? s.params : [],
        links: (Array.isArray(s.links) ? s.links : []).map((lk) => {
          const tgt = MODULE_MAP.get(lk.to);
          return tgt ? { to: tgt.id, toName: tgt.name, toIcon: tgt.icon || '🏛️', reason: lk.reason || '' } : null;
        }).filter(Boolean),
        status,
        notes,
        photos: mergedPhotos,
        tasks: modTasks,
        proposals: modProps,
        openTaskCount,
        pendingProposalCount: modProps.filter((p) => p.status === 'pending_review' || p.status === 'recommended').length,
      };
    });

    return {
      viewer: {
        id: me.id,
        name: me.name,
        gid: me.gid || '',
        role: me.role,
        isAdmin,
        isReviewer,
        isCoCreator: Boolean(me.cocreator || isReviewer || isAdmin),
      },
      ossReady: Boolean(loadOssCfg()),
      ossBackedUpAt: base.backedUpAt || '',
      maps: CATALOG.maps,
      categories: CATALOG.categories,
      systemGroups: SYSTEM_GROUPS,
      buildings,
      systems,
      proposals: visibleProposals,
      recentTasks: allTasks.slice(0, 60),
    };
  }

  function resolveMinimapFile(campusId) {
    const fname = CAMPUS_MAP_FILES[campusId];
    if (!fname) return null;
    const candidates = [
      path.join(__dirname, '..', 'dist', 'assets', fname),
      path.join(__dirname, '..', 'demo3d', 'assets', fname),
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
  }

  // ---------- 4. HTTP 路由处理 ----------
  async function handle(req, res, pathname, me, url) {
    const m = req.method;

    // 权限硬门禁：仅已登录的管理员、高级审批者或授权共创者可访问任何 /api/studio-cloud/* 接口
    const depsTop = getDeps();
    const isAdmin = Boolean(me && me.role === 'admin');
    const isReviewer = Boolean(me && (me.role === 'admin' || me.studioReviewer));
    const isAuthorized = Boolean(me && (me.role === 'admin' || me.studioReviewer || me.cocreator));
    const findAnyMod = (id) => MODULE_MAP.get(id) || null;

    const streamSafeFile = (filePath, headers) => {
      try {
        const st = fs.statSync(filePath);
        if (!st.isFile()) return false;
      } catch {
        return false;
      }
      const stream = fs.createReadStream(filePath);
      let headSent = false;
      stream.once('open', () => {
        headSent = true;
        res.writeHead(200, Object.assign({ 'X-Content-Type-Options': 'nosniff' }, headers));
        stream.pipe(res);
      });
      stream.on('error', () => {
        if (!headSent && !res.headersSent) {
          fail(res, 404, '文件读取失败');
        } else if (!res.writableEnded) {
          try { res.end(); } catch {}
        }
      });
      return true;
    };

    const requireStudioAdmin = (action, denyMsg) => {
      if (depsTop.checkAdminRateLimit && depsTop.checkAdminRateLimit(req).limited) {
        if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: `${action}_ratelimited`, ok: false, detail: '429' });
        fail(res, 429, '后台请求过于频繁，请稍后再试');
        return false;
      }
      if (!isAdmin) {
        if (depsTop.checkAdminRateLimit) depsTop.checkAdminRateLimit(req, { isFailure: true });
        if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: `${action}_denied`, ok: false, detail: 'not_admin' });
        fail(res, 403, denyMsg);
        return false;
      }
      return true;
    };

    if (pathname === '/api/studio-cloud/page' && m === 'GET') {
      if (depsTop.checkAdminRateLimit && depsTop.checkAdminRateLimit(req).limited) {
        res.writeHead(429, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
        res.end('<!doctype html><meta charset="utf-8"><body style="background:#0c1320;color:#e6eef8;font-family:system-ui,sans-serif;padding:36px"><h2>请求过于频繁</h2><p>请稍后再试。</p></body>');
        return true;
      }
      if (!isAuthorized) {
        if (depsTop.checkAdminRateLimit) depsTop.checkAdminRateLimit(req, { isFailure: true });
        if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: 'studio_cloud_page_denied', ok: false, detail: me ? 'not_authorized' : 'unauthenticated' });
        res.writeHead(403, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Frame-Options': 'DENY',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        });
        res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#0c1320;color:#e6eef8;font-family:system-ui,sans-serif;padding:36px;line-height:1.7"><h2 style="margin:0 0 12px">🔒 无权访问三校区共创工作台</h2><p style="color:#9eb3cc">本工作台仅对管理员与已授权的校园共创者开放。<br>请先在 <a href="/" style="color:#58b4ff">campus.example.edu</a> 登录已授权账号后再从「设置」进入，或联系管理员开通共创权限。</p></body>');
        return true;
      }
      if (depsTop.recordAdminAudit && isAdmin) depsTop.recordAdminAudit({ req, me, action: 'studio_cloud_page_open', ok: true });
      const html = renderCloudStudioPage();
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.aliyuncs.com; connect-src 'self' https://*.aliyuncs.com; frame-ancestors 'none'; base-uri 'none'",
      });
      res.end(html);
      return true;
    }

    if (!isAuthorized) {
      if (depsTop.checkAdminRateLimit && depsTop.checkAdminRateLimit(req).limited) {
        fail(res, 429, '后台请求过于频繁，请稍后再试');
        return true;
      }
      if (depsTop.checkAdminRateLimit) depsTop.checkAdminRateLimit(req, { isFailure: true });
      if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: 'studio_cloud_api_denied', target: pathname, ok: false, detail: me ? 'not_authorized' : 'unauthenticated' });
      fail(res, me ? 403 : 401, me ? '仅管理员与授权共创者可访问共创工作台' : '请先登录已授权账号');
      return true;
    }

    // 1) 四校区底图直出（学院路 / 沙河 / 杭州国际 / 杭州白马湖）
    const mapRe = /^\/api\/studio-cloud\/minimap\/(xueyuanlu|shahe|hangzhou|baimahu)$/.exec(pathname);
    if (mapRe && m === 'GET') {
      const fp = resolveMinimapFile(mapRe[1]);
      if (!fp || !streamSafeFile(fp, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' })) {
        return fail(res, 404, '底图不存在'), true;
      }
      return true;
    }

    // 2) 全量引导数据（3校区 + 148建筑 + OSS 761基线 + 云端增量 + 共创任务）
    if (pathname === '/api/studio-cloud/bootstrap' && m === 'GET') {
      const data = await buildMergedBootstrap(me);
      json(res, 200, data);
      return true;
    }

    // 3) 媒体图片鉴权访问（本地降级 OR 阿里云 OSS 15 分钟短效签名 302 跳转，密钥绝不暴露）
    const mediaRe = /^\/api\/studio-cloud\/media\/([a-z0-9-]+)\/([a-zA-Z0-9._-]+)$/.exec(pathname);
    if (mediaRe && m === 'GET') {
      const [, modId, fname] = mediaRe;
      if (fname.includes('..') || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/.test(fname)) {
        return fail(res, 400, '文件名非法'), true;
      }
      if (!findAnyMod(modId)) return fail(res, 404, '模块不存在'), true;
      const modDir = path.resolve(localUploadDir, modId);
      const localFp = path.resolve(modDir, fname);
      if (localFp.startsWith(modDir + path.sep)) {
        const ext = path.extname(fname).toLowerCase();
        if (streamSafeFile(localFp, { 'Content-Type': MIME_BY_EXT[ext] || 'image/jpeg', 'Cache-Control': 'private, max-age=3600' })) {
          return true;
        }
      }
      const cfg = loadOssCfg();
      if (!cfg) return fail(res, 404, '云端图库未配置'), true;
      // 查 SQLite 或 OSS 基线拿精确 ossKey
      let ossKey = `${cfg.prefix}/media/${modId}/${fname}`;
      const dbRow = db.prepare('SELECT oss_key FROM studio_cloud_photos WHERE module_id = ? AND filename = ? AND deleted = 0 LIMIT 1').get(modId, fname);
      if (dbRow && dbRow.oss_key) {
        ossKey = dbRow.oss_key;
      } else {
        const base = await loadOssBaseSnapshot(false);
        const hit = (base.photosByMod[modId] || []).find((p) => p.filename === fname);
        if (hit && hit.ossKey) ossKey = hit.ossKey;
      }
      const signed = signPublicGetUrl(cfg, ossKey, 900);
      res.writeHead(302, { Location: signed, 'Cache-Control': 'no-store' });
      res.end();
      return true;
    }

    // 4) 上传实拍参考照（管理员 + 授权共创者均可用；直传 OSS 私有桶，无 OSS 时降级本地目录）
    const upRe = /^\/api\/studio-cloud\/modules\/([a-z0-9-]+)\/photos$/.exec(pathname);
    if (upRe && m === 'POST') {
      const modId = upRe[1];
      const mod = findAnyMod(modId);
      if (!mod) return fail(res, 404, '模块不存在'), true;
      if (!isAdmin && isUploadRateLimited(me.id)) {
        return fail(res, 429, '上传较频繁，请几分钟后再继续传图'), true;
      }
      const b = await readBody(req, 16 * 1024 * 1024);
      const list = Array.isArray(b.photos) ? b.photos : [b];
      if (!list.length) return fail(res, 400, '没有检测到图片'), true;
      const cfg = loadOssCfg();
      const added = [];
      const now = Date.now();
      for (const item of list.slice(0, 8)) {
        const dec = decodeImageDataUrl(item.dataUrl, 6 * 1024 * 1024);
        if (!dec) continue;
        const pid = 'ph_cc_' + crypto.randomBytes(6).toString('hex');
        const fname = `${pid}.${dec.ext}`;
        const pitch = VALID_PITCH.has(item.pitchHint) ? item.pitchHint : 'eye';
        const caption = cleanText(item.caption || '', 260);
        const origName = cleanText(item.origName || fname, 100) || fname;
        const upAtk = checkStudioAttack(req, me, [
          { subject: '照片标注', text: caption, mode: 'strict' },
          { subject: '原始文件名', text: origName, mode: 'strict' },
        ], `/api/studio-cloud/modules/${modId}/photos`);
        if (upAtk) return fail(res, 400, `照片说明或文件名包含不安全字符或攻击特征（${upAtk.label}），已被拦截`), true;
        if (typeof moderateImage === 'function' && typeof item.dataUrl === 'string') {
          const imgMod = await moderateImage(item.dataUrl, { subject: '共创工作台参考照', userId: me?.id || 0, userName: me?.name || '' });
          if (imgMod && imgMod.blocked) return fail(res, 400, imgMod.error || '上传的照片未通过内容安全审核'), true;
        }
        let storage = 'local';
        let ossKey = '';
        if (cfg) {
          ossKey = `${cfg.prefix}/media/${modId}/${fname}`;
          await ossPut(cfg, ossKey, dec.buf, dec.mime);
          storage = 'oss';
        } else {
          const dir = path.join(localUploadDir, modId);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, fname), dec.buf);
        }
        let pose = null;
        if (item.cameraPose && Number.isFinite(Number(item.cameraPose.x)) && Number.isFinite(Number(item.cameraPose.z))) {
          const tx = Number.isFinite(Number(item.cameraPose.targetX)) ? Number(item.cameraPose.targetX) : mod.x;
          const tz = Number.isFinite(Number(item.cameraPose.targetZ)) ? Number(item.cameraPose.targetZ) : mod.z;
          pose = computePoseMeta(Number(item.cameraPose.x), Number(item.cameraPose.z), tx, tz);
        }
        Q.upsertPhoto.run(
          pid, modId, mod.campus || 'xueyuanlu', fname, origName, caption, pitch,
          isAdmin ? 'cloud_admin' : 'cloud_cocreate', storage, ossKey,
          pose ? JSON.stringify(pose) : '', me.id, me.name || '共创者', now, now, 0
        );
        added.push({
          id: pid,
          filename: fname,
          origName,
          caption,
          pitchHint: pitch,
          source: isAdmin ? 'cloud_admin' : 'cloud_cocreate',
          storage,
          ossKey,
          cameraPose: pose,
          uploaderId: me.id,
          uploaderName: me.name || '共创者',
          canEdit: true,
          canDelete: true,
          url: `/api/studio-cloud/media/${encodeURIComponent(modId)}/${encodeURIComponent(fname)}`,
          createdAt: new Date(now).toISOString(),
        });
      }
      if (!added.length) return fail(res, 400, '图片格式不支持或单张超过 6MB（支持 JPG/PNG/WEBP）'), true;
      json(res, 200, { ok: true, added, storage: cfg ? 'oss' : 'local' });
      return true;
    }

    // 5) 修改 / 删除照片（管理员可改删任意图含 761 基线；共创者仅可改删自己上传的图）
    const phRe = /^\/api\/studio-cloud\/photos\/([a-zA-Z0-9_]+)$/.exec(pathname);
    if (phRe && (m === 'PATCH' || m === 'DELETE')) {
      const pid = phRe[1];
      let row = Q.photoById.get(pid);
      let baseHit = null;
      if (!row) {
        const base = await loadOssBaseSnapshot(false);
        baseHit = base.photoById.get(pid) || null;
      }
      if (!row && !baseHit) return fail(res, 404, '照片不存在'), true;
      const isOwner = row && Number(row.uploader_id) === Number(me.id);
      if (!isAdmin && !isOwner) {
        return fail(res, 403, '共创者仅可编辑或删除自己上传的照片'), true;
      }
      const now = Date.now();
      if (m === 'DELETE') {
        if (row) {
          Q.markPhotoDeleted.run(now, pid);
          // 仅对云端新上传的图执行 OSS 删除；历史基线图仅做软删标记防止误毁归档
          if (row.storage === 'oss' && row.oss_key && row.source && row.source.startsWith('cloud_')) {
            const cfg = loadOssCfg();
            if (cfg) ossDelete(cfg, row.oss_key);
          } else if (row.storage === 'local') {
            try { fs.rmSync(path.join(localUploadDir, row.module_id, row.filename), { force: true }); } catch {}
          }
        } else if (baseHit) {
          const mod = MODULE_MAP.get(baseHit.moduleId) || { campus: 'xueyuanlu' };
          Q.upsertPhoto.run(
            pid, baseHit.moduleId, mod.campus || 'xueyuanlu', baseHit.filename, baseHit.origName || baseHit.filename,
            baseHit.caption || '', baseHit.pitchHint || 'eye', baseHit.source || 'oss_base',
            baseHit.storage || 'oss', baseHit.ossKey || '', baseHit.cameraPose ? JSON.stringify(baseHit.cameraPose) : '',
            0, '历史官方库', now, now, 1
          );
        }
        json(res, 200, { ok: true });
        return true;
      }
      // PATCH: 更新机位点+箭头、拍摄视角与注解说明
      const b = await readBody(req, 64 * 1024);
      const curModId = row ? row.module_id : baseHit.moduleId;
      const mod = MODULE_MAP.get(curModId) || { campus: 'xueyuanlu', x: 0, z: 0 };
      const nextCaption = typeof b.caption === 'string' ? cleanText(b.caption, 260) : (row ? row.caption : (baseHit.caption || ''));
      const capAtk = checkStudioAttack(req, me, [{ subject: '照片标注', text: nextCaption, mode: 'strict' }], pathname);
      if (capAtk) return fail(res, 400, `照片说明包含不安全字符或攻击特征（${capAtk.label}），已被拦截`), true;
      const nextPitch = VALID_PITCH.has(b.pitchHint) ? b.pitchHint : (row ? row.pitch_hint : (baseHit.pitchHint || 'eye'));
      let nextPose = row ? safeParseJson(row.camera_pose_json, null) : (baseHit.cameraPose || null);
      if (b.cameraPose === null) {
        nextPose = null;
      } else if (b.cameraPose && typeof b.cameraPose === 'object') {
        const x = Number(b.cameraPose.x), z = Number(b.cameraPose.z);
        const tx = Number(b.cameraPose.targetX), tz = Number(b.cameraPose.targetZ);
        if ([x, z, tx, tz].every(Number.isFinite)) {
          nextPose = computePoseMeta(x, z, tx, tz);
        }
      }
      Q.upsertPhoto.run(
        pid, curModId, mod.campus || 'xueyuanlu',
        row ? row.filename : baseHit.filename,
        row ? row.orig_name : (baseHit.origName || baseHit.filename),
        nextCaption, nextPitch,
        row ? row.source : (baseHit.source || 'oss_base'),
        row ? row.storage : (baseHit.storage || 'oss'),
        row ? row.oss_key : (baseHit.ossKey || ''),
        nextPose ? JSON.stringify(nextPose) : '',
        row ? row.uploader_id : 0,
        row ? row.uploader_name : '历史官方库',
        row ? row.created_at : now,
        now,
        0
      );
      json(res, 200, {
        ok: true,
        photo: { id: pid, moduleId: curModId, caption: nextCaption, pitchHint: nextPitch, cameraPose: nextPose },
      });
      return true;
    }

    // 6) 管理员更新建筑进度与备注
    const modRe = /^\/api\/studio-cloud\/modules\/([a-z0-9-]+)$/.exec(pathname);
    if (modRe && m === 'PATCH') {
      if (!isAdmin) return fail(res, 403, '仅管理员可修改建筑施工状态'), true;
      const modId = modRe[1];
      const mod = findAnyMod(modId);
      if (!mod) return fail(res, 404, '模块不存在'), true;
      const b = await readBody(req, 16 * 1024);
      const cur = db.prepare('SELECT * FROM studio_cloud_module_states WHERE module_id = ?').get(modId);
      const nextStatus = VALID_STATUS.has(b.status) ? b.status : (cur?.status || mod.defaultStatus || 'draft');
      const nextNotes = typeof b.notes === 'string' ? cleanText(b.notes, 1500) : (cur?.notes || '');
      const noteAtk = checkStudioAttack(req, me, [{ subject: '建筑施工备注', text: nextNotes, mode: 'strict' }], pathname);
      if (noteAtk) return fail(res, 400, `备注包含不安全字符或攻击特征（${noteAtk.label}），已被拦截`), true;
      Q.upsertModState.run(modId, nextStatus, nextNotes, me.name || '管理员', Date.now());
      json(res, 200, { ok: true, moduleId: modId, status: nextStatus, notes: nextNotes });
      return true;
    }

    // 7) 建筑/玩法修改建议 & 可视化调参提案（管理员 & 授权共创者均可提交，零代码执行风险）
    const taskListRe = /^\/api\/studio-cloud\/modules\/([a-z0-9-]+)\/tasks$/.exec(pathname);
    if (taskListRe && m === 'POST') {
      const modId = taskListRe[1];
      const mod = findAnyMod(modId);
      if (!mod) return fail(res, 404, '模块不存在'), true;
      const b = await readBody(req, 32 * 1024);
      const rawTag = cleanText(b.tag || '', 24);
      const userNote = cleanText(b.content || '', 650);
      const paramLines = [];
      if (Array.isArray(b.paramChanges) && mod.kind === 'system' && Array.isArray(mod.params)) {
        const allowByKey = new Map(mod.params.map((p) => [p.key, p]));
        for (const ch of b.paramChanges.slice(0, 10)) {
          if (!ch || typeof ch !== 'object') continue;
          const spec = allowByKey.get(String(ch.key || ''));
          if (!spec) continue;
          const nextNum = Number(ch.to);
          if (!Number.isFinite(nextNum)) continue;
          const clamped = Math.max(Number(spec.min ?? -1e6), Math.min(Number(spec.max ?? 1e6), nextNum));
          if (clamped === Number(spec.current)) continue;
          const unit = spec.unit || '';
          paramLines.push(`${spec.label}: ${spec.current}${unit} → ${clamped}${unit}`);
        }
      }
      const parts = [];
      if (rawTag) parts.push(`[${rawTag}]`);
      if (paramLines.length) parts.push(`🎛️ 调参建议：${paramLines.join('；')}`);
      if (userNote) parts.push(userNote);
      const content = cleanText(parts.join(paramLines.length && userNote ? '\n' : ' '), 800);
      if (content.length < 2) return fail(res, 400, '请填写至少 2 个字的修改建议，或调整至少 1 项参数'), true;
      const taskAtk = checkStudioAttack(req, me, [{ subject: '共创建议', text: content, mode: 'strict' }], pathname);
      if (taskAtk) return fail(res, 400, `提交内容包含不安全字符或攻击特征（${taskAtk.label}），已被拦截`), true;
      if (typeof moderateText === 'function') {
        const tMod = await moderateText(content, 'comment', { subject: '共创建议', userId: me?.id || 0, userName: me?.name || '' });
        if (tMod && tMod.blocked) return fail(res, 400, tMod.error || '提交内容包含敏感词，请修改后再提交'), true;
      }
      const photoIds = Array.isArray(b.photoIds)
        ? b.photoIds.map((x) => String(x || '').trim()).filter((x) => /^[a-zA-Z0-9_]{3,40}$/.test(x)).slice(0, 12)
        : [];
      const now = Date.now();
      const r = Q.insertTask.run(modId, mod.campus || 'xueyuanlu', content, JSON.stringify(photoIds), me.id, me.name || '共创者', now, now);
      const row = Q.taskById.get(Number(r.lastInsertRowid));
      json(res, 200, { ok: true, task: formatTaskRow(row) });
      return true;
    }

    const oneTaskRe = /^\/api\/studio-cloud\/tasks\/(\d+)$/.exec(pathname);
    if (oneTaskRe && (m === 'PATCH' || m === 'DELETE')) {
      const tid = Number(oneTaskRe[1]);
      const row = Q.taskById.get(tid);
      if (!row) return fail(res, 404, '需求单不存在'), true;
      const isOwner = Number(row.author_id) === Number(me.id);
      if (!isAdmin && !(isOwner && row.status === 'open')) {
        return fail(res, 403, '仅管理员或本人可修改/撤回待处理的需求单'), true;
      }
      if (m === 'DELETE') {
        Q.deleteTask.run(tid);
        json(res, 200, { ok: true });
        return true;
      }
      const b = await readBody(req, 32 * 1024);
      const nextContent = typeof b.content === 'string' && b.content.trim().length >= 2 ? cleanText(b.content, 800) : row.content;
      const nextNote = (isAdmin && typeof b.adminNote === 'string') ? cleanText(b.adminNote, 400) : row.admin_note;
      const updAtk = checkStudioAttack(req, me, [
        { subject: '共创建议', text: nextContent, mode: 'strict' },
        { subject: '审批备注', text: nextNote, mode: 'strict' },
      ], pathname);
      if (updAtk) return fail(res, 400, `内容包含不安全字符或攻击特征（${updAtk.label}），已被拦截`), true;
      const nextPhotos = Array.isArray(b.photoIds)
        ? JSON.stringify(b.photoIds.map((x) => String(x || '').trim()).filter((x) => /^[a-zA-Z0-9_]{3,40}$/.test(x)).slice(0, 12))
        : row.photo_ids_json;
      const nextStatus = (isAdmin && VALID_TASK_STATUS.has(b.status)) ? b.status : row.status;
      Q.updateTask.run(nextContent, nextPhotos, nextStatus, nextNote, Date.now(), tid);
      if (isAdmin && nextStatus === 'done' && row.author_id) {
        const deps = getDeps();
        if (deps && deps.grantBounceReward) {
          try { deps.grantBounceReward(row.author_id, `studio_task:${tid}`, `共创需求单 #${tid}`); } catch {}
        }
      }
      json(res, 200, { ok: true, task: formatTaskRow(Q.taskById.get(tid)) });
      return true;
    }

    // 7B) 多方案并行草稿、高级审批与备选方案库（零篡改正式版数据；同模块支持多名共创者并行提交多套方案）
    const propListRe = /^\/api\/studio-cloud\/modules\/([a-z0-9-]+)\/proposals$/.exec(pathname);
    if (propListRe && m === 'POST') {
      const modId = propListRe[1];
      const mod = findAnyMod(modId);
      if (!mod) return fail(res, 404, '模块不存在'), true;
      const b = await readBody(req, 48 * 1024);
      const title = cleanText(b.title || '', 60);
      const summary = cleanText(b.summary || '', 1000);
      const tag = cleanText(b.tag || '', 24);
      if (title.length < 2) return fail(res, 400, '请为方案填写至少 2 个字的标题'), true;
      const pAtk = checkStudioAttack(req, me, [
        { subject: '方案标题', text: title, mode: 'strict' },
        { subject: '方案说明', text: summary, mode: 'strict' },
        { subject: '方案标签', text: tag, mode: 'strict' },
      ], pathname);
      if (pAtk) return fail(res, 400, `方案内容包含不安全字符或攻击特征（${pAtk.label}），已被拦截`), true;
      if (typeof moderateText === 'function') {
        const pMod = await moderateText(`${title}\n${summary}`, 'comment', { subject: '共创并行方案', userId: me?.id || 0, userName: me?.name || '' });
        if (pMod && pMod.blocked) return fail(res, 400, pMod.error || '方案内容包含敏感词，请修改后再提交'), true;
      }
      const san = sanitizeProposalPayload(mod, b, req, me, pathname);
      if (san.err) return fail(res, 400, san.err), true;
      let previewUrl = '';
      if (typeof b.previewUrl === 'string' && b.previewUrl.trim()) {
        const rawUrl = b.previewUrl.trim();
        if (!SAFE_PREVIEW_URL_RE.test(rawUrl) || rawUrl.includes('..')) {
          return fail(res, 400, '预览路径仅支持同源隔离目录 /preview/…'), true;
        }
        previewUrl = rawUrl;
      }
      const photoIds = Array.isArray(b.photoIds)
        ? b.photoIds.map((x) => String(x || '').trim()).filter((x) => /^[a-zA-Z0-9_]{3,40}$/.test(x)).slice(0, 12)
        : [];
      const initStatus = b.status === 'draft' ? 'draft' : 'pending_review';
      const now = Date.now();
      const r = Q.insertProposal.run(
        modId, mod.kind || 'building', mod.campus || 'xueyuanlu',
        title, summary, tag, JSON.stringify(san.payload), JSON.stringify(photoIds), previewUrl,
        initStatus, me.id, me.name || '共创者', now, now
      );
      const row = Q.proposalById.get(Number(r.lastInsertRowid));
      json(res, 200, { ok: true, proposal: formatProposalRow(row) });
      return true;
    }

    const onePropRe = /^\/api\/studio-cloud\/proposals\/(\d+)$/.exec(pathname);
    if (onePropRe && (m === 'PATCH' || m === 'DELETE')) {
      const pid = Number(onePropRe[1]);
      const row = Q.proposalById.get(pid);
      if (!row) return fail(res, 404, '方案不存在'), true;
      const isOwner = Number(row.author_id) === Number(me.id);
      if (m === 'DELETE') {
        if (!isAdmin && !(isOwner && (row.status === 'draft' || row.status === 'changes_requested'))) {
          return fail(res, 403, '仅管理员或本人草稿可删除'), true;
        }
        Q.deleteProposal.run(pid);
        json(res, 200, { ok: true });
        return true;
      }
      const b = await readBody(req, 48 * 1024);
      const now = Date.now();
      // 1) 审批流动作（高级审批者可推荐/退回/存备选/重新启用；仅总管理员可最终采纳上线）
      if (b.action === 'review' || (typeof b.reviewNote === 'string' && !b.title && !b.summary) || (b.status && !['draft', 'pending_review'].includes(b.status))) {
        if (!isReviewer) return fail(res, 403, '仅高级审批者或总管理员可执行方案审批'), true;
        const nextStatus = VALID_PROPOSAL_STATUS.has(b.status) ? b.status : row.status;
        if (nextStatus === 'adopted' && !isAdmin) {
          return fail(res, 403, '仅总管理员可最终采纳上线方案，高级审批者可标记「推荐采纳」或「暂存备选」'), true;
        }
        if (nextStatus === 'draft') return fail(res, 400, '审批状态不能改为个人草稿'), true;
        const reviewNote = typeof b.reviewNote === 'string' ? cleanText(b.reviewNote, 500) : (row.review_note || '');
        const rvAtk = checkStudioAttack(req, me, [{ subject: '审批意见', text: reviewNote, mode: 'strict' }], pathname);
        if (rvAtk) return fail(res, 400, `审批意见包含不安全字符（${rvAtk.label}），已被拦截`), true;
        Q.updateProposalReview.run(nextStatus, me.id, me.name || '审批者', reviewNote, now, pid);
        let archivedOthers = 0;
        let releaseItem = null;
        if (isAdmin && nextStatus === 'adopted') {
          if (b.archiveOthers !== false) {
            const ar = Q.archiveCompetingProposals.run(now, row.module_id, pid);
            archivedOthers = Number(ar?.changes || 0);
          }
          const deps = getDeps();
          if (row.author_id && deps && deps.grantBounceReward) {
            try { deps.grantBounceReward(row.author_id, `studio_prop:${pid}`, `共创方案 #${pid} 采纳`); } catch {}
          }
          if (deps && deps.enqueueReleaseFromProposal) {
            try {
              const savedProp = formatProposalRow(Q.proposalById.get(pid));
              const modInfo = findAnyMod(row.module_id) || { id: row.module_id, name: row.module_id, kind: row.module_kind, campus: row.campus };
              const rq = deps.enqueueReleaseFromProposal(savedProp, modInfo);
              if (rq && rq.ok) releaseItem = rq.item;
            } catch {}
          }
        }
        json(res, 200, { ok: true, proposal: formatProposalRow(Q.proposalById.get(pid)), archivedOthers, releaseItem });
        return true;
      }
      // 2) 作者编辑自己的草稿/待改方案并提交审批
      if (!isOwner && !isAdmin) return fail(res, 403, '仅方案作者或管理员可编辑此方案'), true;
      if (!isAdmin && !['draft', 'pending_review', 'changes_requested'].includes(row.status)) {
        return fail(res, 403, '当前状态的方案已锁定，请另建新方案或联系审批者处理'), true;
      }
      const mod = findAnyMod(row.module_id);
      if (!mod) return fail(res, 404, '归属模块不存在'), true;
      const nextTitle = typeof b.title === 'string' && b.title.trim().length >= 2 ? cleanText(b.title, 60) : row.title;
      const nextSummary = typeof b.summary === 'string' ? cleanText(b.summary, 1000) : row.summary;
      const nextTag = typeof b.tag === 'string' ? cleanText(b.tag, 24) : row.tag;
      const edAtk = checkStudioAttack(req, me, [
        { subject: '方案标题', text: nextTitle, mode: 'strict' },
        { subject: '方案说明', text: nextSummary, mode: 'strict' },
        { subject: '方案标签', text: nextTag, mode: 'strict' },
      ], pathname);
      if (edAtk) return fail(res, 400, `方案内容包含不安全字符（${edAtk.label}），已被拦截`), true;
      let nextPayload = safeParseJson(row.payload_json, {}) || {};
      if (b.visualOverrides !== undefined || b.paramChanges !== undefined) {
        const san = sanitizeProposalPayload(mod, b, req, me, pathname);
        if (san.err) return fail(res, 400, san.err), true;
        nextPayload = san.payload;
      }
      const nextPhotos = Array.isArray(b.photoIds)
        ? JSON.stringify(b.photoIds.map((x) => String(x || '').trim()).filter((x) => /^[a-zA-Z0-9_]{3,40}$/.test(x)).slice(0, 12))
        : row.photo_ids_json;
      let nextPreviewUrl = row.preview_url || '';
      if (typeof b.previewUrl === 'string') {
        const rawUrl = b.previewUrl.trim();
        if (rawUrl && (!SAFE_PREVIEW_URL_RE.test(rawUrl) || rawUrl.includes('..'))) {
          return fail(res, 400, '预览路径仅支持同源隔离目录 /preview/…'), true;
        }
        nextPreviewUrl = rawUrl;
      }
      const nextStatus = (b.status === 'draft' || b.status === 'pending_review') ? b.status : row.status;
      Q.updateProposalAuthor.run(nextTitle, nextSummary, nextTag, JSON.stringify(nextPayload), nextPhotos, nextPreviewUrl, nextStatus, now, pid);
      json(res, 200, { ok: true, proposal: formatProposalRow(Q.proposalById.get(pid)) });
      return true;
    }

    // 8) 管理员：共创成员与高级审批者白名单管理（直接搜索玩家并一键授/撤共创者或审批者权限）
    if (pathname === '/api/studio-cloud/admin/cocreators' && m === 'GET') {
      if (!requireStudioAdmin('studio_admin_cocreators_list', '仅管理员可管理共创成员')) return true;
      const deps = getDeps();
      const q = String(url.searchParams.get('q') || '').trim();
      const cocreators = deps.listCoCreators ? deps.listCoCreators() : [];
      const searchResults = (q && deps.listUsers) ? deps.listUsers(q).slice(0, 30) : [];
      json(res, 200, { ok: true, cocreators, searchResults });
      return true;
    }
    if (pathname === '/api/studio-cloud/admin/cocreators' && m === 'POST') {
      if (!requireStudioAdmin('studio_admin_cocreator_set', '仅管理员可授权或撤销共创与审批权限')) return true;
      const b = await readBody(req, 8 * 1024);
      const deps = getDeps();
      const hasRev = Object.prototype.hasOwnProperty.call(b, 'studioReviewer');
      const hasCo = Object.prototype.hasOwnProperty.call(b, 'enabled');
      const r = deps.setUserCoCreator(Number(b.userId), hasCo ? Boolean(b.enabled) : undefined, hasRev ? Boolean(b.studioReviewer) : undefined);
      if (deps.recordAdminAudit) {
        deps.recordAdminAudit({ req, me, action: 'studio_admin_cocreator_set', target: String(b.userId || ''), ok: !!r.ok, detail: `co=${r.cocreator},rev=${r.studioReviewer}` });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error || '操作失败'), true;
      json(res, 200, r);
      return true;
    }

    // 9) 管理员：强制刷新 OSS 基线图库缓存 & 导出云端增量给本机 8124 工作台
    if (pathname === '/api/studio-cloud/admin/refresh-oss' && m === 'POST') {
      if (!requireStudioAdmin('studio_admin_refresh_oss', '仅管理员可刷新云端缓存')) return true;
      const snap = await loadOssBaseSnapshot(true);
      if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: 'studio_admin_refresh_oss', ok: true, detail: `count=${snap.photoById.size}` });
      json(res, 200, { ok: true, baseCount: snap.photoById.size, backedUpAt: snap.backedUpAt });
      return true;
    }
    if (pathname === '/api/studio-cloud/export-delta' && m === 'GET') {
      if (!requireStudioAdmin('studio_admin_export_delta', '仅管理员可导出共创增量')) return true;
      if (depsTop.recordAdminAudit) depsTop.recordAdminAudit({ req, me, action: 'studio_admin_export_delta', ok: true });
      const photos = Q.allPhotos.all().map((r) => ({
        id: r.id,
        moduleId: r.module_id,
        campus: r.campus,
        filename: r.filename,
        origName: r.orig_name,
        caption: r.caption,
        pitchHint: r.pitch_hint,
        source: r.source,
        storage: r.storage,
        ossKey: r.oss_key,
        cameraPose: safeParseJson(r.camera_pose_json, null),
        uploaderId: r.uploader_id,
        uploaderName: r.uploader_name,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deleted: Boolean(r.deleted),
      }));
      const moduleStates = Q.allModStates.all();
      const tasks = Q.listTasksAll.all().map(formatTaskRow);
      const proposals = Q.listProposalsAll.all().map(formatProposalRow);
      json(res, 200, { ok: true, exportedAt: new Date().toISOString(), photos, moduleStates, tasks, proposals });
      return true;
    }

    // 10) 内容共创（下放 NPC 对话 / 肖肖知识库 / 校园活动草稿，零暴露用户隐私与账号权限）
    const VALID_CONTENT_KINDS = new Set(['npc', 'kb', 'event']);
    const formatContentProp = (r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      payload: safeParseJson(r.payload_json, {}) || {},
      summary: r.summary || '',
      status: r.status || 'pending_review',
      authorId: r.author_id || 0,
      authorName: r.author_name || '共创者',
      reviewerId: r.reviewer_id || 0,
      reviewerName: r.reviewer_name || '',
      reviewNote: r.review_note || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });

    if (pathname === '/api/studio-cloud/content' && m === 'GET') {
      const deps = getDeps();
      const snap = deps.getContentSnapshot ? deps.getContentSnapshot() : { npcs: [], kb: [], events: [], npcZones: [] };
      const allCp = Q.listContentProps.all().map(formatContentProp).filter((p) => {
        if (p.status !== 'draft') return true;
        return Number(p.authorId) === Number(me.id) || isAdmin;
      });
      json(res, 200, { ok: true, ...snap, proposals: allCp });
      return true;
    }

    if (pathname === '/api/studio-cloud/content/proposals' && m === 'POST') {
      const b = await readBody(req, 32 * 1024);
      const kind = String(b.kind || '').trim();
      if (!VALID_CONTENT_KINDS.has(kind)) return fail(res, 400, '内容类型仅支持 npc / kb / event'), true;
      const summary = cleanText(b.summary || '', 400);
      let title = '';
      let payload = {};
      const checkFields = [{ subject: '备注说明', text: summary, mode: 'strict' }];
      if (kind === 'npc') {
        const zone = cleanText(b.zone || '', 40);
        const npc = cleanText(b.npc || '', 32);
        const line = cleanText(b.line || '', 260);
        if (!zone || !line || line.length < 2) return fail(res, 400, '请填写所属片区与至少 2 字台词'), true;
        title = `${zone}${npc ? ' · ' + npc : ''}`;
        payload = { zone, npc, line };
        checkFields.push({ subject: '片区', text: zone, mode: 'strict' }, { subject: 'NPC名', text: npc, mode: 'strict' }, { subject: 'NPC台词', text: line, mode: 'strict' });
      } else if (kind === 'kb') {
        const category = cleanText(b.category || '校园常识', 30) || '校园常识';
        const kbTitle = cleanText(b.title || '', 100);
        const content = cleanText(b.content || '', 1200);
        const tags = cleanText(b.tags || '', 120);
        if (kbTitle.length < 2 || content.length < 4) return fail(res, 400, '请填写知识库主题与至少 4 字内容'), true;
        title = kbTitle;
        payload = { category, title: kbTitle, content, tags };
        checkFields.push({ subject: '分类', text: category, mode: 'strict' }, { subject: '主题', text: kbTitle, mode: 'strict' }, { subject: '内容', text: content, mode: 'strict' }, { subject: '标签', text: tags, mode: 'strict' });
      } else {
        const evTitle = cleanText(b.title || '', 60);
        const zone = cleanText(b.zone || '学院路校园', 40);
        const timeText = cleanText(b.timeText || '', 60);
        const organizer = cleanText(b.organizer || '', 50);
        const desc = cleanText(b.desc || '', 600);
        if (evTitle.length < 2 || desc.length < 4) return fail(res, 400, '请填写活动标题与简介'), true;
        title = evTitle;
        payload = { title: evTitle, zone, timeText, organizer, desc };
        checkFields.push({ subject: '活动标题', text: evTitle, mode: 'strict' }, { subject: '活动地点', text: zone, mode: 'strict' }, { subject: '时间', text: timeText, mode: 'strict' }, { subject: '主办方', text: organizer, mode: 'strict' }, { subject: '活动简介', text: desc, mode: 'strict' });
      }
      const cAtk = checkStudioAttack(req, me, checkFields, pathname);
      if (cAtk) return fail(res, 400, `内容包含不安全字符或攻击特征（${cAtk.label}），已被拦截`), true;
      if (typeof moderateText === 'function') {
        const allTxt = checkFields.map((x) => x.text).filter(Boolean).join('\n');
        const cMod = await moderateText(allTxt, 'comment', { subject: '内容共创提案', userId: me?.id || 0, userName: me?.name || '' });
        if (cMod && cMod.blocked) return fail(res, 400, cMod.error || '提交内容包含敏感词，请修改后再试'), true;
      }
      const initStatus = b.status === 'draft' ? 'draft' : 'pending_review';
      const now = Date.now();
      const r = Q.insertContentProp.run(kind, title, JSON.stringify(payload), summary, initStatus, me.id, me.name || '共创者', now, now);
      json(res, 200, { ok: true, proposal: formatContentProp(Q.contentPropById.get(Number(r.lastInsertRowid))) });
      return true;
    }

    const oneCpRe = /^\/api\/studio-cloud\/content\/proposals\/(\d+)$/.exec(pathname);
    if (oneCpRe && (m === 'PATCH' || m === 'DELETE')) {
      const pid = Number(oneCpRe[1]);
      const row = Q.contentPropById.get(pid);
      if (!row) return fail(res, 404, '内容提案不存在'), true;
      const isOwner = Number(row.author_id) === Number(me.id);
      if (m === 'DELETE') {
        if (!isAdmin && !(isOwner && (row.status === 'draft' || row.status === 'changes_requested'))) {
          return fail(res, 403, '仅管理员或本人草稿可删除'), true;
        }
        Q.deleteContentProp.run(pid);
        json(res, 200, { ok: true });
        return true;
      }
      const b = await readBody(req, 32 * 1024);
      const now = Date.now();
      if (b.action === 'review' || (b.status && !['draft', 'pending_review'].includes(b.status))) {
        if (!isReviewer) return fail(res, 403, '仅高级审批者或总管理员可审批内容提案'), true;
        const nextStatus = VALID_PROPOSAL_STATUS.has(b.status) ? b.status : row.status;
        if (nextStatus === 'adopted' && !isAdmin) {
          return fail(res, 403, '仅总管理员可最终采纳发布，高级审批者可标记「推荐采纳」或「暂存备选」'), true;
        }
        if (nextStatus === 'draft') return fail(res, 400, '审批状态不能改为草稿'), true;
        const reviewNote = typeof b.reviewNote === 'string' ? cleanText(b.reviewNote, 400) : (row.review_note || '');
        const rAtk = checkStudioAttack(req, me, [{ subject: '审批意见', text: reviewNote, mode: 'strict' }], pathname);
        if (rAtk) return fail(res, 400, `审批意见包含不安全字符（${rAtk.label}），已被拦截`), true;
        let published = false;
        let publishError = '';
        if (isAdmin && nextStatus === 'adopted' && row.status !== 'adopted') {
          const deps = getDeps();
          if (deps.publishContentProposal) {
            const pr = deps.publishContentProposal(row.kind, safeParseJson(row.payload_json, {}) || {}, me.name || '管理员');
            if (pr && pr.ok) published = true;
            else publishError = (pr && pr.error) || '';
          }
          if (row.author_id && deps.grantBounceReward) {
            try { deps.grantBounceReward(row.author_id, `studio_cprop:${pid}`, `内容共创提案 #${pid} 采纳`); } catch {}
          }
        }
        Q.updateContentPropReview.run(nextStatus, me.id, me.name || '审批者', reviewNote, now, pid);
        json(res, 200, { ok: true, proposal: formatContentProp(Q.contentPropById.get(pid)), published, publishError });
        return true;
      }
      if (!isOwner && !isAdmin) return fail(res, 403, '仅作者或管理员可修改'), true;
      if (!isAdmin && !['draft', 'pending_review', 'changes_requested'].includes(row.status)) {
        return fail(res, 403, '当前状态的提案已锁定'), true;
      }
      const nextStatus = (b.status === 'draft' || b.status === 'pending_review') ? b.status : row.status;
      Q.updateContentPropAuthor.run(row.title, row.payload_json, typeof b.summary === 'string' ? cleanText(b.summary, 400) : row.summary, nextStatus, now, pid);
      json(res, 200, { ok: true, proposal: formatContentProp(Q.contentPropById.get(pid)) });
      return true;
    }

    return false;
  }

  // ---------- 5. 运营后台 → 共创工作台「📌 列入共创计划 / 入库图库」& 网状模块自然语言识别引擎 ----------
  const BUILDINGS_ARR = Array.from(BUILDING_MAP.values());
  const GROUP_META_MAP = new Map(SYSTEM_GROUPS.map((g) => [g.id, g]));
  const ALL_MODULE_CHOICES = [
    ...BUILDINGS_ARR.map((b) => ({
      id: b.id,
      kind: 'building',
      group: 'building',
      scopeHint: 'frontend',
      campus: b.campus || 'xueyuanlu',
      name: b.name,
      x: b.x,
      z: b.z,
      label: `🏛️ ${(b.campus === 'shahe' ? '沙河' : (b.campus === 'hangzhou' ? '国际' : (b.campus === 'baimahu' ? '高研院' : '学院路')))} · ${b.name}`,
    })),
    ...SYSTEM_LIST.map((s) => {
      const gm = GROUP_META_MAP.get(s.group);
      const grpShort = gm ? gm.title : '模块';
      return {
        id: s.id,
        kind: 'system',
        group: s.group,
        scopeHint: s.scopeHint || 'frontend',
        campus: 'xueyuanlu',
        name: s.name,
        label: `${s.icon || '🎮'} ${grpShort} · ${s.name}`,
        links: Array.isArray(s.links) ? s.links : [],
      };
    }),
  ];

  const NL_MODULE_RULES = [
    // 🖌️ 3D 画风、材质与渲染管线（6 分层模块：上游几何 → 材质 → 植被/道路 → 天空光照 → 末端画风）
    [/画风|像素风|像素感|描边|色阶|卡通渲染|shader|着色器|hd-2d|移轴|景深|辉光|滤镜|后期|水彩风|童话风|画面风格|偏冷|偏暖|清透/, 'sys-art-post-style'],
    [/精细度|窗户|窗框|窗格|立面|女儿墙|雨棚|建筑构件|百叶|建模细节|底板|楼体细节/, 'sys-art-geometry'],
    [/材质|墙面|砖墙|红砖|玻璃质感|哑光|金属度|屋顶颜色|粗糙度|建筑配色|贴图质感|墙体颜色|反光|湿润|地面反光/, 'sys-art-materials'],
    [/树木|松柏|雪松|灌木|草地|草坪|植被|树冠|树影|阔叶树/, 'sys-art-foliage'],
    [/道路|路面|柏油|广场铺装|斑马线|路灯|指示牌|指路牌|雕塑|长椅|路缘/, 'sys-art-roads-props'],
    [/天空|积云|云朵|云彩|光照|阳光|太阳|阴影|黄昏|夕阳|夜晚|夜景|氛围光|雾效|整体亮度|死黑|天气|晴天|下雨|雨天|下雪|落雪/, 'sys-art-sky-light'],
    // 🎨 界面与 UI 设计（11 细块）
    [/全站风格|主题配色|视觉风格|配色方案|字体|字号|圆角|毛玻璃|透明度|扁平风|深青|暖金/, 'sys-ui-theme'],
    [/开屏|加载页|启动页|登录页|注册页|登录弹窗|注册弹窗|验证码弹窗|老账号重置/, 'sys-ui-splash-auth'],
    [/顶栏|hud|功能坞|右上角按钮|顶部横幅|提示条|banner|红点角标/, 'sys-ui-hud-top'],
    [/小地图|左上地图|雷达地图|指北标/, 'sys-ui-minimap'],
    [/底栏|底部功能条|拍照|照相|纯净模式|截图模式|底部图标|操作指南条/, 'sys-ui-bottom-bar'],
    [/手机|移动端|竖屏|横屏|摇杆|触控|触摸|刘海|安全区|拖动按键/, 'sys-ui-mobile-touch'],
    [/抽页|侧边抽屉|竖条抽页|右侧抽页|并排栏/, 'sys-ui-blades'],
    [/学生卡|个人主页|他人主页|3d展台|聚光展台|证件照|个人资料/, 'sys-ui-profile-card'],
    [/聊天|私聊|密聊|世界频道|地图频道|附近频道|头顶气泡|聊天气泡|时间复制|好友列表|好友浮窗/, 'sys-ui-chat-bubble'],
    [/大地图|全屏地图|校园活动|活动日历|活动抽屉|一键传送/, 'sys-ui-map-events'],
    [/系统设置|设置面板|设置里|设置中|开关|画质|省电|镜头|视角|三语|英文|法文|翻译|文案|说明文字|操作说明/, 'sys-ui-settings-i18n'],
    // 🏘️ 虚拟社区（9 细块）
    [/社区ui|社区界面|社团侧栏|左侧轨|快捷交互条|快捷浮条|社区编辑条|社区手机/, 'sys-vc-ui'],
    [/ai.*家具|生成家具|家具生成|ai建筑师|社团建筑师|一句话建社|防巨物化|建筑师提示词/, 'sys-vc-architect'],
    [/家具|积木|摆件|花瓶|花盆|沙发|桌子|椅子|书桌|咖啡摊|黑板|墙饰|展架|航模架|钢琴/, 'sys-vc-furniture'],
    [/网格|蓝图|圈选|局部改造|装修编辑器|1m网格|标尺/, 'sys-vc-editor'],
    [/花圃|种花|浇水|偷花|护花|花卉|花篮|向日葵|海棠|玫瑰|庭院/, 'sys-vc-garden'],
    [/宠物|像素猫|像素狗|领养|喂粮|喂水|抚摸|陪玩|铲屎官|爱心榜/, 'sys-vc-pet'],
    [/小屋|独立小屋|宿舍装修|串门/, 'sys-vc-rooms'],
    [/社团广场|拉新|社团频道|书架|留言簿|ai管家|大厅管家|社团搜索/, 'sys-vc-social'],
    [/社团大厅|公共大厅|纯室外|街景|林荫街区|开窗|窗洞|格子上限|社区壳体|虚拟社区/, 'sys-vc-hall'],
    // 🎯 无畏北航 FPS（5 细块）
    [/fps.*(?:ui|hud|房间|联机|语音|准星|击杀)|准星|击杀播报/, 'sys-sh-net-ui'],
    [/枪|弹道|步枪|狙击|手枪|后坐力|换弹|伤害/, 'sys-sh-weapons'],
    [/特工|烟雾弹|闪光弹|技能冷却/, 'sys-sh-agents'],
    [/战区|掩体|回合|人机|机器人瞄准/, 'sys-sh-map-ai'],
    [/无畏|fps|开火|射击|第一人称/, 'sys-sh-ctrl'],
    // 🥊 校园小游戏（5 细块）
    [/格斗.*(?:舞台|特效|音效|背景)|打击粒子/, 'sys-nk-art-vfx'],
    [/格斗.*(?:ai|电脑|随机事件|pvp)/, 'sys-nk-ai-pvp'],
    [/格斗|热血|连招|出招|必杀|击飞|顿帧/, 'sys-nk-combat'],
    [/北京一号|飞机|飞行|航线|穿环/, 'sys-beijing1'],
    [/体能|走廊|qte|跑酷|排行榜/, 'sys-corridor'],
    // 🚲 角色、载具与校园互动（6 细块）
    [/换装|皮肤|衣橱|穿搭|院服|发色|步速/, 'sys-char-skin'],
    [/动作|坐下|吉他|跳舞|躺平|表情|巡逻|蓝圈|吸烟|弹跳|捶地/, 'sys-char-emote'],
    [/单车|电动车|电瓶车|骑车|自行车/, 'sys-bikes'],
    [/汽车|开车|巴士|suv|轿车|迷你电车/, 'sys-cars'],
    [/行人|npc|台词|彩蛋/, 'sys-npc-ped'],
    [/肖肖|ai向导|知识库/, 'sys-xiaoxiao'],
    // ✨ 跨校区与共创体验（2 细块）
    [/切校区|校车切换|三校区|沙河切换|杭州切换/, 'sys-campus-switch'],
    [/共创|工作台|bug弹窗|上报弹窗|反馈弹窗/, 'sys-cocreate'],
  ];

  function suggestModuleForInput({ campus = 'xueyuanlu', x = null, z = null, zone = '', text = '', preferKind = '' } = {}) {
    const hay = `${zone || ''} ${text || ''}`.toLowerCase();
    if (preferKind !== 'building') {
      for (const [re, mid] of NL_MODULE_RULES) {
        if (re.test(hay) && MODULE_MAP.has(mid)) return mid;
      }
    }
    const zClean = String(zone || '').trim().toLowerCase();
    if (zClean) {
      const exactB = BUILDINGS_ARR.find((b) => b.name.toLowerCase() === zClean || zClean.includes(b.name.toLowerCase()) || b.name.toLowerCase().includes(zClean));
      if (exactB) return exactB.id;
    }
    if (hay.trim()) {
      for (const b of BUILDINGS_ARR) {
        if (b.name.length >= 2 && hay.includes(b.name.toLowerCase())) return b.id;
      }
    }
    const nx = Number(x), nz = Number(z);
    if (Number.isFinite(nx) && Number.isFinite(nz) && (Math.abs(nx) > 0.1 || Math.abs(nz) > 0.1)) {
      const camp = (campus === 'shahe' || campus === 'hangzhou' || campus === 'baimahu') ? campus : 'xueyuanlu';
      let best = null, bestD = Infinity;
      for (const b of BUILDINGS_ARR) {
        if (b.campus !== camp) continue;
        const d = Math.hypot((b.x || 0) - nx, (b.z || 0) - nz);
        if (d < bestD) { bestD = d; best = b; }
      }
      if (best && bestD < 160) return best.id;
    }
    return preferKind === 'building' ? (BUILDINGS_ARR[0]?.id || '') : 'sys-ui-hud-top';
  }

  async function planBugToStudio({ bugId, category, content, submitterName, moduleId, images = [], bugUploadsDir = '', actorId = 0, actorName = '管理员' } = {}) {
    const resolvedId = resolveModuleId(moduleId);
    const targetModId = resolvedId || suggestModuleForInput({ text: content });
    const mod = MODULE_MAP.get(targetModId);
    if (!mod) return { ok: false, code: 400, error: '请选择有效的归属建筑或玩法模块' };
    const now = Date.now();
    const copiedPhotoIds = [];
    if (bugUploadsDir && Array.isArray(images) && images.length) {
      const cfg = loadOssCfg();
      for (const fname of images.slice(0, 3)) {
        const safeName = path.basename(String(fname || ''));
        if (!safeName || safeName.includes('..')) continue;
        const srcFp = path.join(bugUploadsDir, safeName);
        if (!fs.existsSync(srcFp)) continue;
        try {
          const buf = fs.readFileSync(srcFp);
          const ext = (path.extname(safeName).slice(1).toLowerCase() || 'jpg').replace('jpeg', 'jpg');
          const pid = 'ph_bug_' + crypto.randomBytes(6).toString('hex');
          const dstName = `${pid}.${ext}`;
          let storage = 'local', ossKey = '';
          if (cfg) {
            try {
              ossKey = `${cfg.prefix}/media/${targetModId}/${dstName}`;
              await ossPutObject(cfg, ossKey, buf, MIME_BY_EXT['.' + ext] || 'image/jpeg');
              storage = 'oss';
            } catch { storage = 'local'; ossKey = ''; }
          }
          if (storage === 'local') {
            const modDir = path.join(localUploadDir, targetModId);
            fs.mkdirSync(modDir, { recursive: true });
            fs.writeFileSync(path.join(modDir, dstName), buf);
          }
          Q.upsertPhoto.run(pid, targetModId, mod.campus || 'xueyuanlu', dstName, safeName, `玩家反馈 #${bugId} 截图`, 'eye', 'bug_plan', storage, ossKey, '', actorId, submitterName || '玩家', now, now, 0);
          copiedPhotoIds.push(pid);
        } catch {}
      }
    }
    const taskTxt = cleanText(`📌 [已列入共创计划 · 玩家${category || 'BUG'} #${bugId}]（反馈人：${submitterName || '匿名'}）\n${content || ''}`, 800);
    const r = Q.insertTask.run(targetModId, mod.campus || 'xueyuanlu', taskTxt, JSON.stringify(copiedPhotoIds), actorId, actorName || '管理员', now, now);
    const task = formatTaskRow(Q.taskById.get(Number(r.lastInsertRowid)));
    return { ok: true, task, moduleId: targetModId, moduleName: mod.name, moduleKind: mod.kind, copiedPhotos: copiedPhotoIds.length };
  }

  async function planMaterialToStudio({ materialId, zone, description, submitterName, posX, posZ, moduleId, images = [], materialUploadsDir = '', actorId = 0, actorName = '管理员' } = {}) {
    const targetModId = MODULE_MAP.has(moduleId)
      ? moduleId
      : suggestModuleForInput({ x: posX, z: posZ, zone, text: description, preferKind: 'building' });
    const mod = MODULE_MAP.get(targetModId);
    if (!mod) return { ok: false, code: 400, error: '请选择有效的归属建筑模块' };
    const now = Date.now();
    const addedPhotoIds = [];
    const hasPos = Number.isFinite(Number(posX)) && Number.isFinite(Number(posZ)) && (Math.abs(Number(posX)) > 0.1 || Math.abs(Number(posZ)) > 0.1);
    const camPoseJson = (hasPos && mod.kind === 'building')
      ? JSON.stringify(computePoseMeta(Number(posX), Number(posZ), mod.x, mod.z))
      : '';
    if (materialUploadsDir && Array.isArray(images) && images.length) {
      const cfg = loadOssCfg();
      for (const fname of images.slice(0, 6)) {
        const safeName = path.basename(String(fname || ''));
        if (!safeName || safeName.includes('..')) continue;
        const srcFp = path.join(materialUploadsDir, safeName);
        if (!fs.existsSync(srcFp)) continue;
        try {
          const buf = fs.readFileSync(srcFp);
          const ext = (path.extname(safeName).slice(1).toLowerCase() || 'jpg').replace('jpeg', 'jpg');
          const pid = 'ph_mat_' + crypto.randomBytes(6).toString('hex');
          const dstName = `${pid}.${ext}`;
          let storage = 'local', ossKey = '';
          if (cfg) {
            try {
              ossKey = `${cfg.prefix}/media/${targetModId}/${dstName}`;
              await ossPutObject(cfg, ossKey, buf, MIME_BY_EXT['.' + ext] || 'image/jpeg');
              storage = 'oss';
            } catch { storage = 'local'; ossKey = ''; }
          }
          if (storage === 'local') {
            const modDir = path.join(localUploadDir, targetModId);
            fs.mkdirSync(modDir, { recursive: true });
            fs.writeFileSync(path.join(modDir, dstName), buf);
          }
          const cap = cleanText(description ? `玩家实拍 #${materialId}：${description}` : `玩家实拍素材 #${materialId}（${submitterName || '同学'}）`, 220);
          Q.upsertPhoto.run(pid, targetModId, mod.campus || 'xueyuanlu', dstName, safeName, cap, 'eye', 'material_plan', storage, ossKey, camPoseJson, actorId, submitterName || '同学', now, now, 0);
          addedPhotoIds.push(pid);
        } catch {}
      }
    }
    let task = null;
    if (description && description.trim().length >= 2) {
      const taskTxt = cleanText(`📌 [已入库实拍计划 · 素材 #${materialId}]（提供人：${submitterName || '同学'}）\n${description}`, 800);
      const r = Q.insertTask.run(targetModId, mod.campus || 'xueyuanlu', taskTxt, JSON.stringify(addedPhotoIds), actorId, actorName || '管理员', now, now);
      task = formatTaskRow(Q.taskById.get(Number(r.lastInsertRowid)));
    }
    return { ok: true, moduleId: targetModId, moduleName: mod.name, addedPhotos: addedPhotoIds.length, task };
  }

  return {
    handle,
    getModuleChoices: () => ALL_MODULE_CHOICES,
    suggestModuleForInput,
    planBugToStudio,
    planMaterialToStudio,
  };
}

module.exports = { createStudioCloud };
