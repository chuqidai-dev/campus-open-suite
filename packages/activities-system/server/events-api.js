// 校园真实活动日历 & 玩家投稿审核后台（服务器端，共用 api.js 的 node:sqlite 数据库与会话/管理员权限）
// 数据表：campus_events（已核实公开展示的真实活动）、event_submissions（玩家投稿待审核列表）、app_meta（幂等初始化标记）
// 图片文件：存于数据库同级目录 db/event_uploads/（install.sh 更新程序时保留整个 db/ 目录，永不丢失）
//   - sub_<hex>.<ext>：待审核投稿原图，仅管理员可访问
//   - pub_<hex>.<ext>：审核通过并公开挂到地图的活动海报，公开可访问
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// Built-in lightweight XSS / SQLi / path-traversal probe guard (keeps activities-system 100% decoupled from community-system)
const _ATTACK_RULES = [
  ['XSS', /<\s*script\b|javascript\s*:|on(?:error|load|click|mouseover)\s*=/i],
  ['SQLi', /\b(?:union\s+select|drop\s+table|insert\s+into|delete\s+from)\b|--\s*$/i],
  ['PathTraversal', /(?:\.\.[\\/]){2,}|\/etc\/passwd/i],
];
function detectAttackInFields(fields = []) {
  for (const f of fields) {
    const t = String(f?.text || '');
    if (!t) continue;
    for (const [label, re] of _ATTACK_RULES) {
      if (re.test(t)) return { label, subject: f.subject || 'field', snippet: t.slice(0, 80) };
    }
  }
  return null;
}

// 初始 9 条真实北航校内活动（仅首次初始化幂等写入，后续管理修改/增删持久化在 SQLite）
const INITIAL_REAL_EVENTS = [
  {
    campus: 'xueyuanlu',
    venue: '知行北楼',
    sub_venue: '',
    lx: 72,
    lz: -272,
    tp_key: 'zhixing',
    title: '从容备考，告别内耗（正念减压）',
    event_date: '2026-12-01',
    time_range: '19:00–20:30',
    description: '学院路校区心理减压与正念工作坊（知行北楼）。',
  },
  {
    campus: 'xueyuanlu',
    venue: '知行北楼',
    sub_venue: '晨兴剧场（知行北楼2层）',
    lx: 72,
    lz: -272,
    tp_key: 'zhixing',
    title: '音乐与健康：在声·音·节奏中表达与聆听（刘明明老师讲座）',
    event_date: '2026-12-02',
    time_range: '14:00–15:30',
    description: '北京航空航天大学 × 中央音乐学院「心音共鸣·校际同行」双校音乐·健康活动月，特邀中央音乐学院音乐治疗专业刘明明副教授主讲（时长1.5小时）。',
  },
  {
    campus: 'xueyuanlu',
    venue: '知行北楼',
    sub_venue: '',
    lx: 72,
    lz: -272,
    tp_key: 'zhixing',
    title: '“停一停，回到当下”——静心正念·松弛自愈',
    event_date: '2026-12-08',
    time_range: '18:00–20:00',
    description: '学院路校区静心正念减压体验（知行北楼）。',
  },
  {
    campus: 'xueyuanlu',
    venue: '知行北楼',
    sub_venue: '',
    lx: 72,
    lz: -272,
    tp_key: 'zhixing',
    title: '考期加油站',
    event_date: '2026-12-14',
    time_range: '18:30–20:30',
    description: '学院路校区期末考期心理能量补给站（知行北楼）。',
  },
  {
    campus: 'xueyuanlu',
    venue: '知行北楼',
    sub_venue: '',
    lx: 72,
    lz: -272,
    tp_key: 'zhixing',
    title: '《超能陆战队》观影沙龙',
    event_date: '2026-12-21',
    time_range: '14:00–16:00',
    description: '学院路校区心理电影赏析与观影交流沙龙（知行北楼）。',
  },
  {
    campus: 'shahe',
    venue: '沙河校区',
    sub_venue: '',
    lx: null,
    lz: null,
    tp_key: null,
    title: '从容备考，告别内耗',
    event_date: '2026-12-02',
    time_range: '18:30–20:00',
    description: '沙河校区期末减压与情绪调适活动。',
  },
  {
    campus: 'shahe',
    venue: '沙河校区',
    sub_venue: '',
    lx: null,
    lz: null,
    tp_key: null,
    title: '考期加油站',
    event_date: '2026-12-09',
    time_range: '18:00–20:00',
    description: '沙河校区考期支持与减压互动活动。',
  },
  {
    campus: 'shahe',
    venue: '沙河校区',
    sub_venue: '',
    lx: null,
    lz: null,
    tp_key: null,
    title: '焦虑请坐——《头脑特工队2》电影赏析沙龙',
    event_date: '2026-12-14',
    time_range: '16:30–18:30',
    description: '沙河校区电影赏析与情绪觉察交流沙龙。',
  },
  {
    campus: 'shahe',
    venue: '沙河校区',
    sub_venue: '',
    lx: null,
    lz: null,
    tp_key: null,
    title: '“停一停，回到当下”——静心正念·松弛自愈',
    event_date: '2026-12-24',
    time_range: '14:00–16:00',
    description: '沙河校区静心正念体验活动。',
  },
];

const MEDIA_NAME_RE = /^(pub|sub)_[0-9a-f]{24}\.(jpg|png|webp)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIME_BY_EXT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function createEventsApi({ db, dbPath, cleanText, badWord, moderateText, moderateFields, moderateImage, ipOf, json, fail, readBody, verifyMediaToken, recordAdminAudit, checkAdminRateLimit, onSubmitted, onSecurityAlert }) {
  const uploadsDir = path.join(path.dirname(dbPath), 'event_uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  db.exec(`
CREATE TABLE IF NOT EXISTS app_meta(
  key TEXT PRIMARY KEY,
  val TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campus_events(
  id INTEGER PRIMARY KEY,
  campus TEXT NOT NULL DEFAULT 'xueyuanlu',
  venue TEXT NOT NULL,
  sub_venue TEXT NOT NULL DEFAULT '',
  lx REAL,
  lz REAL,
  tp_key TEXT,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  time_range TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  poster TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'seed',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS campus_events_date ON campus_events(event_date, campus);
CREATE TABLE IF NOT EXISTS event_submissions(
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  submitter_name TEXT NOT NULL DEFAULT '热心同学',
  campus TEXT NOT NULL DEFAULT 'xueyuanlu',
  venue TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL DEFAULT '',
  time_range TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT NOT NULL DEFAULT '',
  published_event_id INTEGER,
  created INTEGER NOT NULL,
  reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS event_submissions_status ON event_submissions(status, created DESC);`);

  // 无损增量扩展 campus_events.images 列（支持单条活动最多 3 张配图，100% 兼容历史 poster 字段）
  const evCols = new Set(db.prepare("PRAGMA table_info('campus_events')").all().map((c) => c.name));
  if (!evCols.has('images')) {
    db.exec("ALTER TABLE campus_events ADD COLUMN images TEXT NOT NULL DEFAULT '[]'");
  }

  const Q = {
    getMeta: db.prepare('SELECT val FROM app_meta WHERE key = ?'),
    setMeta: db.prepare('INSERT OR REPLACE INTO app_meta(key, val) VALUES(?, ?)'),
    listEvents: db.prepare('SELECT * FROM campus_events ORDER BY event_date ASC, time_range ASC, id ASC'),
    eventById: db.prepare('SELECT * FROM campus_events WHERE id = ?'),
    addEvent: db.prepare(`INSERT INTO campus_events
      (campus, venue, sub_venue, lx, lz, tp_key, title, event_date, time_range, description, poster, images, source, created)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateEvent: db.prepare(`UPDATE campus_events
      SET campus = ?, venue = ?, sub_venue = ?, lx = ?, lz = ?, tp_key = ?,
          title = ?, event_date = ?, time_range = ?, description = ?, poster = ?, images = ?
      WHERE id = ?`),
    delEvent: db.prepare('DELETE FROM campus_events WHERE id = ?'),
    addSub: db.prepare(`INSERT INTO event_submissions
      (user_id, submitter_name, campus, venue, title, event_date, time_range, content, images, status, created)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`),
    subById: db.prepare('SELECT * FROM event_submissions WHERE id = ?'),
    listSubsByStatus: db.prepare('SELECT * FROM event_submissions WHERE status = ? ORDER BY created DESC, id DESC LIMIT 120'),
    listAllSubs: db.prepare('SELECT * FROM event_submissions ORDER BY created DESC, id DESC LIMIT 120'),
    countSubStatus: db.prepare('SELECT status, COUNT(*) n FROM event_submissions GROUP BY status'),
    countPendingSubs: db.prepare("SELECT COUNT(*) n FROM event_submissions WHERE status = 'pending'"),
    approveSub: db.prepare("UPDATE event_submissions SET status = 'approved', review_note = ?, published_event_id = ?, reviewed_at = ? WHERE id = ?"),
    rejectSub: db.prepare("UPDATE event_submissions SET status = 'rejected', review_note = ?, reviewed_at = ? WHERE id = ?"),
  };

  // 幂等初始化真实活动数据（只执行一次）
  if (!Q.getMeta.get('events_seed_v1')) {
    const now = Date.now();
    for (const ev of INITIAL_REAL_EVENTS) {
      Q.addEvent.run(
        ev.campus,
        ev.venue,
        ev.sub_venue || '',
        ev.lx,
        ev.lz,
        ev.tp_key,
        ev.title,
        ev.event_date,
        ev.time_range,
        ev.description || '',
        '',
        '[]',
        'seed',
        now
      );
    }
    Q.setMeta.run('events_seed_v1', '1');
  }

  // 投稿限流：同 IP 10 分钟内最多 6 条，防止刷爆后台
  const submitHits = new Map();
  function submitLimited(ip) {
    const now = Date.now();
    const list = (submitHits.get(ip) || []).filter((t) => now - t < 600000);
    if (list.length >= 6) return true;
    list.push(now);
    submitHits.set(ip, list);
    if (submitHits.size > 5000) {
      for (const [k, v] of submitHits) {
        if (!v.some((t) => now - t < 600000)) submitHits.delete(k);
      }
    }
    return false;
  }

  function decodeImageDataUrl(raw) {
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

  function saveUploadedImage(prefix, rawDataUrl) {
    const decoded = decodeImageDataUrl(rawDataUrl);
    if (!decoded) return null;
    const fname = `${prefix}_${crypto.randomBytes(12).toString('hex')}.${decoded.ext}`;
    fs.writeFileSync(path.join(uploadsDir, fname), decoded.buf);
    return fname;
  }

  function copySubImageToPublic(subFname) {
    if (!subFname || !MEDIA_NAME_RE.test(subFname)) return '';
    const src = path.join(uploadsDir, subFname);
    if (!fs.existsSync(src)) return '';
    const ext = subFname.split('.').pop();
    const pubName = `pub_${crypto.randomBytes(12).toString('hex')}.${ext}`;
    fs.copyFileSync(src, path.join(uploadsDir, pubName));
    return pubName;
  }

  function safeParseImages(raw) {
    try {
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.filter((f) => typeof f === 'string' && MEDIA_NAME_RE.test(f)) : [];
    } catch {
      return [];
    }
  }

  function getEventImageList(r) {
    const parsed = safeParseImages(r.images);
    if (parsed.length) return parsed;
    if (r.poster && MEDIA_NAME_RE.test(r.poster)) return [r.poster];
    return [];
  }

  function removePublicImageFiles(list) {
    for (const f of list || []) {
      if (f && MEDIA_NAME_RE.test(f) && f.startsWith('pub_')) {
        try { fs.unlinkSync(path.join(uploadsDir, f)); } catch {}
      }
    }
  }

  function formatPublicEvent(r) {
    const imgs = getEventImageList(r);
    return {
      id: r.id,
      campus: r.campus === 'shahe' ? 'shahe' : 'xueyuanlu',
      venue: r.venue,
      subVenue: r.sub_venue || '',
      lx: typeof r.lx === 'number' && Number.isFinite(r.lx) ? r.lx : null,
      lz: typeof r.lz === 'number' && Number.isFinite(r.lz) ? r.lz : null,
      tpKey: r.tp_key || null,
      title: r.title,
      eventDate: r.event_date,
      timeRange: r.time_range || '',
      description: r.description || '',
      posterUrl: imgs[0] ? `/api/event-media/${imgs[0]}` : '',
      images: imgs,
      imageUrls: imgs.map((f) => `/api/event-media/${f}`),
      source: r.source || 'seed',
      created: r.created,
    };
  }

  function formatSubmission(r) {
    const imgs = safeParseImages(r.images);
    return {
      id: r.id,
      userId: r.user_id || null,
      submitterName: r.submitter_name || '热心同学',
      campus: r.campus === 'shahe' ? 'shahe' : 'xueyuanlu',
      venue: r.venue || '',
      title: r.title || '',
      eventDate: r.event_date || '',
      timeRange: r.time_range || '',
      content: r.content || '',
      images: imgs,
      imageUrls: imgs.map((f) => `/api/event-media/${f}`),
      status: r.status || 'pending',
      reviewNote: r.review_note || '',
      publishedEventId: r.published_event_id || null,
      created: r.created,
      reviewedAt: r.reviewed_at || null,
    };
  }

  function normalizeCoords(campus, rawLx, rawLz, rawTpKey) {
    if (campus === 'shahe') return { lx: null, lz: null, tpKey: null };
    const lx = rawLx === null || rawLx === undefined || rawLx === '' ? null : Number(rawLx);
    const lz = rawLz === null || rawLz === undefined || rawLz === '' ? null : Number(rawLz);
    if (!Number.isFinite(lx) || !Number.isFinite(lz)) {
      return { lx: null, lz: null, tpKey: null };
    }
    const tpKey = cleanText(rawTpKey || '', 32).replace(/[^a-zA-Z0-9_-]/g, '') || null;
    return {
      lx: Math.max(-220, Math.min(540, lx)),
      lz: Math.max(-680, Math.min(160, lz)),
      tpKey,
    };
  }

  function approveSubmission(b) {
    const id = Number(b.id);
    const sub = Number.isInteger(id) && id > 0 ? Q.subById.get(id) : null;
    if (!sub) return { ok: false, code: 404, error: '找不到这条活动投稿' };

    const campus = b.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
    const venue = cleanText(b.venue || sub.venue || (campus === 'shahe' ? '沙河校区' : ''), 60).replace(/\n+/g, ' ').trim();
    const subVenue = cleanText(b.subVenue || '', 60).replace(/\n+/g, ' ').trim();
    const title = cleanText(b.title || sub.title || '', 80).replace(/\n+/g, ' ').trim();
    const eventDate = cleanText(b.eventDate || sub.event_date || '', 20).trim();
    const timeRange = cleanText(b.timeRange || sub.time_range || '', 40).replace(/\n+/g, ' ').trim();
    const description = cleanText(b.description !== undefined ? b.description : sub.content, 2000);
    const reviewNote = cleanText(b.reviewNote || '', 200);

    if (!title) return { ok: false, code: 400, error: '请填写活动名称' };
    if (!venue) return { ok: false, code: 400, error: '请填写活动地点' };
    if (!DATE_RE.test(eventDate)) return { ok: false, code: 400, error: '请填写正确日期（YYYY-MM-DD）' };

    const coords = normalizeCoords(campus, b.lx, b.lz, b.tpKey);
    const subImgs = safeParseImages(sub.images);
    const pickedIndices = [];
    if (Array.isArray(b.attachPosterIndices)) {
      for (const idx of b.attachPosterIndices) {
        const n = Number(idx);
        if (Number.isInteger(n) && n >= 0 && n < subImgs.length && !pickedIndices.includes(n)) {
          pickedIndices.push(n);
        }
      }
    } else if (Number.isInteger(b.attachPosterIndex) && b.attachPosterIndex >= 0 && b.attachPosterIndex < subImgs.length) {
      pickedIndices.push(b.attachPosterIndex);
    }

    const incomingUploads = Array.isArray(b.newImages)
      ? b.newImages
      : (Array.isArray(b.posterImages) ? b.posterImages : (b.posterImage ? [b.posterImage] : []));

    const pubImgs = [];
    try {
      for (const idx of pickedIndices) {
        if (pubImgs.length >= 3) break;
        const copied = copySubImageToPublic(subImgs[idx]);
        if (copied) pubImgs.push(copied);
      }
      for (const rawImg of incomingUploads) {
        if (pubImgs.length >= 3) break;
        if (!rawImg) continue;
        const saved = saveUploadedImage('pub', rawImg);
        if (!saved) {
          removePublicImageFiles(pubImgs);
          return { ok: false, code: 400, error: '海报图片格式不对或太大（支持 JPG/PNG/WebP，单张 1.5MB 内）' };
        }
        pubImgs.push(saved);
      }
    } catch (e) {
      removePublicImageFiles(pubImgs);
      throw e;
    }

    const now = Date.now();
    const ins = Q.addEvent.run(
      campus,
      venue,
      subVenue,
      coords.lx,
      coords.lz,
      coords.tpKey,
      title,
      eventDate,
      timeRange,
      description,
      pubImgs[0] || '',
      JSON.stringify(pubImgs),
      'submission',
      now
    );
    const newEventId = Number(ins.lastInsertRowid);
    Q.approveSub.run(reviewNote, newEventId, now, sub.id);
    invalidateEventsCache();
    const createdRow = Q.eventById.get(newEventId);
    return { ok: true, event: formatPublicEvent(createdRow) };
  }

  function rejectSubmission(b) {
    const id = Number(b.id);
    const sub = Number.isInteger(id) && id > 0 ? Q.subById.get(id) : null;
    if (!sub) return { ok: false, code: 404, error: '找不到这条活动投稿' };
    const reviewNote = cleanText(b.reviewNote || '', 200);
    Q.rejectSub.run(reviewNote, Date.now(), sub.id);
    return { ok: true };
  }

  function createEvent(b) {
    const campus = b.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
    const venue = cleanText(b.venue || (campus === 'shahe' ? '沙河校区' : ''), 60).replace(/\n+/g, ' ').trim();
    const subVenue = cleanText(b.subVenue || '', 60).replace(/\n+/g, ' ').trim();
    const title = cleanText(b.title || '', 80).replace(/\n+/g, ' ').trim();
    const eventDate = cleanText(b.eventDate || '', 20).trim();
    const timeRange = cleanText(b.timeRange || '', 40).replace(/\n+/g, ' ').trim();
    const description = cleanText(b.description || '', 2000);

    if (!title) return { ok: false, code: 400, error: '请填写活动名称' };
    if (!venue) return { ok: false, code: 400, error: '请填写活动地点' };
    if (!DATE_RE.test(eventDate)) return { ok: false, code: 400, error: '请填写正确日期（YYYY-MM-DD）' };

    const rawImgs = Array.isArray(b.posterImages)
      ? b.posterImages
      : (Array.isArray(b.newImages) ? b.newImages : (Array.isArray(b.images) ? b.images : (b.posterImage ? [b.posterImage] : [])));
    const savedImgs = [];
    try {
      for (const rawImg of rawImgs.slice(0, 3)) {
        if (!rawImg) continue;
        const saved = saveUploadedImage('pub', rawImg);
        if (!saved) {
          removePublicImageFiles(savedImgs);
          return { ok: false, code: 400, error: '海报图片格式不对或太大（JPG/PNG/WebP，单张 1.5MB 内）' };
        }
        savedImgs.push(saved);
      }
    } catch (e) {
      removePublicImageFiles(savedImgs);
      throw e;
    }

    const coords = normalizeCoords(campus, b.lx, b.lz, b.tpKey);
    const now = Date.now();
    const ins = Q.addEvent.run(
      campus,
      venue,
      subVenue,
      coords.lx,
      coords.lz,
      coords.tpKey,
      title,
      eventDate,
      timeRange,
      description,
      savedImgs[0] || '',
      JSON.stringify(savedImgs),
      'admin',
      now
    );
    invalidateEventsCache();
    const createdRow = Q.eventById.get(Number(ins.lastInsertRowid));
    return { ok: true, event: formatPublicEvent(createdRow) };
  }

  function updateEvent(b) {
    const id = Number(b.id);
    const ev = Number.isInteger(id) && id > 0 ? Q.eventById.get(id) : null;
    if (!ev) return { ok: false, code: 404, error: '活动不存在' };

    const campus = b.campus !== undefined ? (b.campus === 'shahe' ? 'shahe' : 'xueyuanlu') : (ev.campus === 'shahe' ? 'shahe' : 'xueyuanlu');
    const venue = cleanText(b.venue !== undefined ? b.venue : ev.venue, 60).replace(/\n+/g, ' ').trim();
    const subVenue = cleanText(b.subVenue !== undefined ? b.subVenue : ev.sub_venue, 60).replace(/\n+/g, ' ').trim();
    const title = cleanText(b.title !== undefined ? b.title : ev.title, 80).replace(/\n+/g, ' ').trim();
    const eventDate = cleanText(b.eventDate !== undefined ? b.eventDate : ev.event_date, 20).trim();
    const timeRange = cleanText(b.timeRange !== undefined ? b.timeRange : ev.time_range, 40).replace(/\n+/g, ' ').trim();
    const description = cleanText(b.description !== undefined ? b.description : ev.description, 2000);

    if (!title) return { ok: false, code: 400, error: '请填写活动名称' };
    if (!venue) return { ok: false, code: 400, error: '请填写活动地点' };
    if (!DATE_RE.test(eventDate)) return { ok: false, code: 400, error: '请填写正确日期（YYYY-MM-DD）' };

    let coords;
    if (campus === 'shahe') {
      coords = { lx: null, lz: null, tpKey: null };
    } else if (b.lx !== undefined || b.lz !== undefined || b.tpKey !== undefined) {
      coords = normalizeCoords(campus, b.lx, b.lz, b.tpKey);
    } else {
      coords = normalizeCoords(campus, ev.lx, ev.lz, ev.tp_key);
    }

    const oldImgs = getEventImageList(ev);
    const hasImgPatch = Array.isArray(b.keepImages)
      || Array.isArray(b.newImages)
      || Array.isArray(b.posterImages)
      || !!b.posterImage
      || !!b.removePoster;

    let finalImgs = oldImgs.slice();
    const savedNew = [];
    if (hasImgPatch) {
      let kept;
      if (Array.isArray(b.keepImages)) {
        const oldSet = new Set(oldImgs);
        kept = [];
        for (const f of b.keepImages) {
          if (typeof f === 'string' && oldSet.has(f) && !kept.includes(f)) kept.push(f);
        }
      } else if (b.removePoster || b.posterImage) {
        kept = [];
      } else {
        kept = oldImgs.slice();
      }
      const incoming = Array.isArray(b.newImages)
        ? b.newImages
        : (Array.isArray(b.posterImages) ? b.posterImages : (b.posterImage ? [b.posterImage] : []));
      try {
        for (const rawImg of incoming) {
          if (kept.length + savedNew.length >= 3) break;
          if (!rawImg) continue;
          const saved = saveUploadedImage('pub', rawImg);
          if (!saved) {
            removePublicImageFiles(savedNew);
            return { ok: false, code: 400, error: '海报图片格式不对或太大（JPG/PNG/WebP，单张 1.5MB 内）' };
          }
          savedNew.push(saved);
        }
      } catch (e) {
        removePublicImageFiles(savedNew);
        throw e;
      }
      finalImgs = [...kept, ...savedNew].slice(0, 3);
    }

    Q.updateEvent.run(
      campus,
      venue,
      subVenue,
      coords.lx,
      coords.lz,
      coords.tpKey,
      title,
      eventDate,
      timeRange,
      description,
      finalImgs[0] || '',
      JSON.stringify(finalImgs),
      id
    );

    if (hasImgPatch) {
      const keepSet = new Set(finalImgs);
      removePublicImageFiles(oldImgs.filter((f) => !keepSet.has(f)));
    }

    invalidateEventsCache();
    const updatedRow = Q.eventById.get(id);
    return { ok: true, event: formatPublicEvent(updatedRow) };
  }

  function deleteEvent(b) {
    const id = Number(b.id);
    const ev = Number.isInteger(id) && id > 0 ? Q.eventById.get(id) : null;
    if (!ev) return { ok: false, code: 404, error: '活动不存在' };
    const oldImgs = getEventImageList(ev);
    Q.delEvent.run(id);
    removePublicImageFiles(oldImgs);
    invalidateEventsCache();
    return { ok: true };
  }

  let _eventsCache = null;
  let _eventsPublicBuf = null;
  let _eventsCacheAt = 0;
  const EVENTS_CACHE_TTL_MS = 10000;
  function invalidateEventsCache() {
    _eventsCache = null;
    _eventsPublicBuf = null;
    _eventsCacheAt = 0;
  }

  function listPublishedEvents() {
    const now = Date.now();
    if (_eventsCache && now - _eventsCacheAt < EVENTS_CACHE_TTL_MS) return _eventsCache;
    _eventsCache = Q.listEvents.all().map(formatPublicEvent);
    _eventsPublicBuf = Buffer.from(JSON.stringify({ events: _eventsCache, isAdmin: false, pendingCount: 0 }));
    _eventsCacheAt = now;
    return _eventsCache;
  }

  function listPendingSubmissions() {
    return Q.listSubsByStatus.all('pending').map(formatSubmission);
  }

  async function handle(req, res, pathname, me, url) {
    const m = req.method;

    // 1) 图片媒体流：pub_* 公开访问；sub_* 严格仅限已登录管理员账号查看（停用免密外链令牌）
    const mm = /^\/api\/event-media\/((pub|sub)_[0-9a-f]{24}\.(jpg|png|webp))$/.exec(pathname);
    if (mm && m === 'GET') {
      const fname = mm[1];
      const prefix = mm[2];
      const ext = mm[3];
      if (prefix === 'sub' && (!me || me.role !== 'admin')) {
        if (typeof checkAdminRateLimit === 'function') checkAdminRateLimit(req, { isFailure: true });
        if (typeof recordAdminAudit === 'function') {
          recordAdminAudit({ req, me, action: 'event_sub_media_denied', target: fname, ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        }
        return fail(res, 403, '待审核投稿图片仅管理员可见'), true;
      }
      const full = path.join(uploadsDir, fname);
      if (!fs.existsSync(full)) {
        return fail(res, 404, '图片不存在'), true;
      }
      const data = fs.readFileSync(full);
      res.writeHead(200, {
        'Content-Type': MIME_BY_EXT[ext] || 'application/octet-stream',
        'Content-Length': data.length,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': prefix === 'pub' ? 'public, max-age=31536000, immutable' : 'no-store',
      });
      res.end(data);
      return true;
    }

    // 2) 公开查询全部已核实真实活动列表（附带管理员标识与待审数量；普通访客直出 10s 预序列化缓存）
    if (pathname === '/api/events' && m === 'GET') {
      const isAdmin = !!(me && me.role === 'admin');
      const events = listPublishedEvents();
      if (!isAdmin && _eventsPublicBuf) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': _eventsPublicBuf.length,
        });
        res.end(_eventsPublicBuf);
        return true;
      }
      const pendingCount = isAdmin ? (Q.countPendingSubs.get()?.n || 0) : 0;
      return json(res, 200, { events, isAdmin, pendingCount }), true;
    }

    // 3) 玩家提交活动线索（支持上传 1~3 张图片 + 活动文字信息，进入后台待管理员核实并同步推送飞书提醒）
    if (pathname === '/api/events/submit' && m === 'POST') {
      if (submitLimited(ipOf(req))) {
        return fail(res, 429, '提交太频繁了，请稍后再试'), true;
      }
      const b = await readBody(req, 6 * 1024 * 1024);
      const campus = b.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
      const title = cleanText(b.title || '', 80).replace(/\n+/g, ' ').trim();
      const venue = cleanText(b.venue || '', 60).replace(/\n+/g, ' ').trim();
      const eventDate = cleanText(b.eventDate || '', 20).replace(/\n+/g, ' ').trim();
      const timeRange = cleanText(b.timeRange || '', 40).replace(/\n+/g, ' ').trim();
      const content = cleanText(b.content || '', 1500);
      const contact = cleanText(b.contact || '', 30).replace(/\n+/g, ' ').trim();
      const rawImgs = Array.isArray(b.images) ? b.images.slice(0, 3) : [];

      if (eventDate && !DATE_RE.test(eventDate)) {
        return fail(res, 400, '日期格式应为 YYYY-MM-DD'), true;
      }
      if (!title && !content && rawImgs.length === 0) {
        return fail(res, 400, '请至少填写活动信息文字或上传一张活动海报/截图'), true;
      }
      const evAtk = detectAttackInFields([
        { subject: '活动标题', text: title, mode: 'strict' },
        { subject: '活动地点', text: venue, mode: 'strict' },
        { subject: '活动内容', text: content, mode: 'strict' },
        { subject: '联系方式', text: contact, mode: 'strict' },
      ]);
      if (evAtk) {
        if (typeof onSecurityAlert === 'function') {
          try {
            onSecurityAlert({
              kind: 'event_attack_payload',
              title: `🚨 活动投稿拦截到攻击载荷（${evAtk.label}）`,
              severity: 'red',
              ip: typeof ipOf === 'function' ? ipOf(req) : '',
              userId: me?.id || 0,
              userName: me?.name || '访客',
              target: `/api/events/submit · ${evAtk.subject}`,
              detail: `命中特征「${evAtk.label}」（片段：${evAtk.sample}），已拒绝入库`,
            });
          } catch {}
        }
        return fail(res, 400, `提交内容包含不安全字符或疑似攻击特征（${evAtk.label}），已被安全防线拦截`), true;
      }
      if (typeof moderateFields === 'function') {
        const mod = await moderateFields([
          { subject: '活动标题', text: title, scope: 'comment' },
          { subject: '活动地点', text: venue, scope: 'comment' },
          { subject: '活动内容', text: content, scope: 'comment' },
          { subject: '联系方式', text: contact, scope: 'comment' },
        ], { userId: me?.id || 0, userName: me?.name || '' });
        if (mod.blocked) return fail(res, 400, mod.failed?.error || '提交内容里包含不能发布的词'), true;
      } else if (badWord(title) || badWord(venue) || badWord(content) || badWord(contact)) {
        return fail(res, 400, '提交内容里包含不能发布的词'), true;
      }

      const savedImgs = [];
      try {
        for (const imgUrl of rawImgs) {
          if (typeof moderateImage === 'function') {
            const imgMod = await moderateImage(imgUrl, { subject: '活动投稿海报', userId: me?.id || 0, userName: me?.name || '' });
            if (imgMod && imgMod.blocked) {
              for (const f of savedImgs) { try { fs.unlinkSync(path.join(uploadsDir, f)); } catch {} }
              return fail(res, 400, imgMod.error || '上传的活动图片未通过内容安全审核'), true;
            }
          }
          const fname = saveUploadedImage('sub', imgUrl);
          if (!fname) {
            for (const f of savedImgs) { try { fs.unlinkSync(path.join(uploadsDir, f)); } catch {} }
            return fail(res, 400, '图片格式不对或太大（支持 JPG/PNG/WebP，单张 1.5MB 内）'), true;
          }
          savedImgs.push(fname);
        }
      } catch (e) {
        for (const f of savedImgs) { try { fs.unlinkSync(path.join(uploadsDir, f)); } catch {} }
        throw e;
      }

      const submitterName = me ? me.name : (contact || '热心同学');
      const now = Date.now();
      const finalVenue = venue || (campus === 'shahe' ? '沙河校区' : '');
      const r = Q.addSub.run(
        me ? me.id : null,
        submitterName,
        campus,
        finalVenue,
        title,
        eventDate,
        timeRange,
        content,
        JSON.stringify(savedImgs),
        now
      );
      const subId = Number(r.lastInsertRowid);
      if (typeof onSubmitted === 'function') {
        try {
          onSubmitted({
            id: subId,
            submitterName,
            campus,
            venue: finalVenue,
            title,
            eventDate,
            timeRange,
            content,
            imageCount: savedImgs.length,
            created: now,
          });
        } catch {}
      }
      return json(res, 200, { ok: true, id: subId }), true;
    }

    const requireEventsAdmin = (action, denyMsg) => {
      if (typeof checkAdminRateLimit === 'function' && checkAdminRateLimit(req).limited) {
        if (typeof recordAdminAudit === 'function') recordAdminAudit({ req, me, action: `${action}_ratelimited`, ok: false, detail: '429' });
        fail(res, 429, '后台请求过于频繁，请稍后再试');
        return false;
      }
      if (!me || me.role !== 'admin') {
        if (typeof checkAdminRateLimit === 'function') checkAdminRateLimit(req, { isFailure: true });
        if (typeof recordAdminAudit === 'function') {
          recordAdminAudit({ req, me, action: `${action}_denied`, ok: false, detail: me ? 'not_admin' : 'unauthenticated' });
        }
        fail(res, 403, denyMsg);
        return false;
      }
      return true;
    };

    // 4) 管理员后台：查询投稿列表 + 已上线活动列表
    if (pathname === '/api/admin/events/submissions' && m === 'GET') {
      if (!requireEventsAdmin('admin_events_submissions', '只有管理员能查看活动投稿后台')) return true;
      const st = String(url.searchParams.get('status') || 'pending');
      const rows = ['pending', 'approved', 'rejected'].includes(st)
        ? Q.listSubsByStatus.all(st)
        : Q.listAllSubs.all();
      const published = listPublishedEvents();
      const counts = { pending: 0, approved: 0, rejected: 0, published: published.length };
      for (const c of Q.countSubStatus.all()) {
        if (Object.prototype.hasOwnProperty.call(counts, c.status)) counts[c.status] = c.n;
      }
      return json(res, 200, {
        submissions: rows.map(formatSubmission),
        published,
        counts,
      }), true;
    }

    // 5) 管理员后台：核实通过投稿并立即挂到地图与活动列表（支持编辑说明、选用投稿图及补传海报）
    if (pathname === '/api/admin/events/approve' && m === 'POST') {
      if (!requireEventsAdmin('admin_events_approve', '只有管理员能审核活动投稿')) return true;
      const b = await readBody(req, 6 * 1024 * 1024);
      const r = approveSubmission(b);
      if (typeof recordAdminAudit === 'function') {
        recordAdminAudit({ req, me, action: 'admin_events_approve', target: String(b.id || ''), ok: !!r.ok, detail: r.ok ? String(r.event?.id || '') : (r.error || '') });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true, event: r.event }), true;
    }

    // 6) 管理员后台：驳回投稿
    if (pathname === '/api/admin/events/reject' && m === 'POST') {
      if (!requireEventsAdmin('admin_events_reject', '只有管理员能驳回活动投稿')) return true;
      const b = await readBody(req, 16 * 1024);
      const r = rejectSubmission(b);
      if (typeof recordAdminAudit === 'function') {
        recordAdminAudit({ req, me, action: 'admin_events_reject', target: String(b.id || ''), ok: !!r.ok, detail: r.error || '' });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true }), true;
    }

    // 7) 管理员后台：直接新增一条真实活动挂上地图（支持最多 3 张海报/配图）
    if (pathname === '/api/admin/events/create' && m === 'POST') {
      if (!requireEventsAdmin('admin_events_create', '只有管理员能直接发布活动')) return true;
      const b = await readBody(req, 6 * 1024 * 1024);
      const r = createEvent(b);
      if (typeof recordAdminAudit === 'function') {
        recordAdminAudit({ req, me, action: 'admin_events_create', target: String(b.title || '').slice(0, 40), ok: !!r.ok, detail: r.ok ? String(r.event?.id || '') : (r.error || '') });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true, event: r.event }), true;
    }

    // 7b) 管理员后台：编辑已上线活动的全部文字内容、坐标与配图（增删替换最多 3 张）
    if (pathname === '/api/admin/events/update' && m === 'POST') {
      if (!requireEventsAdmin('admin_events_update', '只有管理员能编辑活动')) return true;
      const b = await readBody(req, 6 * 1024 * 1024);
      const r = updateEvent(b);
      if (typeof recordAdminAudit === 'function') {
        recordAdminAudit({ req, me, action: 'admin_events_update', target: String(b.id || ''), ok: !!r.ok, detail: r.error || '' });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true, event: r.event }), true;
    }

    // 8) 管理员后台：下架删除已上线活动
    if (pathname === '/api/admin/events/delete' && m === 'POST') {
      if (!requireEventsAdmin('admin_events_delete', '只有管理员能删除活动')) return true;
      const b = await readBody(req, 8 * 1024);
      const r = deleteEvent(b);
      if (typeof recordAdminAudit === 'function') {
        recordAdminAudit({ req, me, action: 'admin_events_delete', target: String(b.id || ''), ok: !!r.ok, detail: r.error || '' });
      }
      if (!r.ok) return fail(res, r.code || 400, r.error), true;
      return json(res, 200, { ok: true }), true;
    }

    return false;
  }

  return {
    handle,
    listPublishedEvents,
    listPendingSubmissions,
    approveSubmission,
    rejectSubmission,
    createEvent,
    updateEvent,
    deleteEvent,
  };
}

module.exports = { createEventsApi, INITIAL_REAL_EVENTS };
