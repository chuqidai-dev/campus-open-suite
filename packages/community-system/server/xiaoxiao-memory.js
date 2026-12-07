// 肖肖学姐：已注册用户永久云端聊天记录（支持跨设备查看与分页加载）+ 自动记忆摘要 + 已保存记忆 CRUD + 上下文注入引擎
// 数据全部存储在 SQLite（xiaoxiao_messages / xiaoxiao_memory_summary / xiaoxiao_memories），按 user_id 严格隔离。

const MAX_SAVED_MEMORIES = 60;
const MAX_MEMORY_LEN = 300;
const MAX_SUMMARY_LEN = 800;
const CONTEXT_WINDOW_MSGS = 16; // 每次对话携带最近 16 条（8 轮）上下文

function createXiaoxiaoMemory({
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
}) {
  // 防刷摘要与刷消息耗尽公共 LLM API：单用户冷却 60s + 每日 5 次，单 IP 每日 8 次，全站每日 80 次
  const sumUserHits = new Map();
  const sumIpHits = new Map();
  const msgSaveHits = new Map();
  let sumGlobalDay = '';
  let sumGlobalCnt = 0;
  const dayKeyNow = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  function checkSummarizeGuard(userId, ip, isManual = false) {
    const day = dayKeyNow();
    if (sumGlobalDay !== day) {
      sumGlobalDay = day;
      sumGlobalCnt = 0;
      sumUserHits.clear();
      sumIpHits.clear();
    }
    if (sumGlobalCnt >= 80) return { ok: false, err: '今日全站记忆摘要额度已满，明天自动恢复' };
    const uKey = `${day}|${userId}`;
    const uRec = sumUserHits.get(uKey) || { cnt: 0, lastAt: 0 };
    const now = Date.now();
    if (isManual && uRec.lastAt && now - uRec.lastAt < 60000) {
      return { ok: false, err: '更新记忆摘要太频繁啦，请 1 分钟后再试' };
    }
    if (uRec.cnt >= 5) return { ok: false, err: '今天更新记忆摘要次数已达上限，明天自动恢复' };
    const ipKey = ip ? `${day}|${String(ip)}` : '';
    if (ipKey && (sumIpHits.get(ipKey) || 0) >= 8) {
      return { ok: false, err: '当前网络今日记忆摘要次数已达上限，明天自动恢复' };
    }
    return { ok: true };
  }
  function recordSummarizeHit(userId, ip) {
    const day = dayKeyNow();
    if (sumGlobalDay !== day) { sumGlobalDay = day; sumGlobalCnt = 0; }
    sumGlobalCnt++;
    const uKey = `${day}|${userId}`;
    const uRec = sumUserHits.get(uKey) || { cnt: 0, lastAt: 0 };
    uRec.cnt++;
    uRec.lastAt = Date.now();
    sumUserHits.set(uKey, uRec);
    if (ip) {
      const ipKey = `${day}|${String(ip)}`;
      sumIpHits.set(ipKey, (sumIpHits.get(ipKey) || 0) + 1);
    }
  }
  function isMsgSaveLimited(userId) {
    const now = Date.now();
    const list = (msgSaveHits.get(userId) || []).filter((t) => now - t < 600000);
    if (list.length >= 20) return true;
    list.push(now);
    msgSaveHits.set(userId, list);
    if (msgSaveHits.size > 4000) {
      for (const [k, v] of msgSaveHits) if (!v.some((t) => now - t < 600000)) msgSaveHits.delete(k);
    }
    return false;
  }
  db.exec(`
CREATE TABLE IF NOT EXISTS xiaoxiao_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user','assistant')),
  content TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS xiaoxiao_messages_user ON xiaoxiao_messages(user_id, id);

CREATE TABLE IF NOT EXISTS xiaoxiao_memory_summary(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  summary TEXT NOT NULL DEFAULT '',
  last_msg_id INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS xiaoxiao_memories(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS xiaoxiao_memories_user ON xiaoxiao_memories(user_id, updated DESC, id DESC);`);

  const Q = {
    countMsgs: db.prepare('SELECT COUNT(*) AS n FROM xiaoxiao_messages WHERE user_id = ?'),
    latestMsgs: db.prepare('SELECT id, role, content, ts FROM xiaoxiao_messages WHERE user_id = ? ORDER BY id DESC LIMIT ?'),
    olderMsgs: db.prepare('SELECT id, role, content, ts FROM xiaoxiao_messages WHERE user_id = ? AND id < ? ORDER BY id DESC LIMIT ?'),
    msgsAfterId: db.prepare('SELECT id, role, content, ts FROM xiaoxiao_messages WHERE user_id = ? AND id > ? ORDER BY id ASC LIMIT ?'),
    countAfterId: db.prepare('SELECT COUNT(*) AS n FROM xiaoxiao_messages WHERE user_id = ? AND id > ?'),
    maxMsgId: db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM xiaoxiao_messages WHERE user_id = ?'),
    insertMsg: db.prepare('INSERT INTO xiaoxiao_messages(user_id, role, content, ts) VALUES(?, ?, ?, ?)'),
    clearUserMsgs: db.prepare('DELETE FROM xiaoxiao_messages WHERE user_id = ?'),

    getSummary: db.prepare('SELECT summary, last_msg_id, updated FROM xiaoxiao_memory_summary WHERE user_id = ?'),
    upsertSummary: db.prepare(`INSERT INTO xiaoxiao_memory_summary(user_id, summary, last_msg_id, updated) VALUES(?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET summary = excluded.summary, last_msg_id = excluded.last_msg_id, updated = excluded.updated`),
    clearSummary: db.prepare('DELETE FROM xiaoxiao_memory_summary WHERE user_id = ?'),

    listMemories: db.prepare('SELECT id, content, created, updated FROM xiaoxiao_memories WHERE user_id = ? ORDER BY updated DESC, id DESC'),
    countMemories: db.prepare('SELECT COUNT(*) AS n FROM xiaoxiao_memories WHERE user_id = ?'),
    getMemory: db.prepare('SELECT id, user_id, content, created, updated FROM xiaoxiao_memories WHERE id = ? AND user_id = ?'),
    addMemory: db.prepare('INSERT INTO xiaoxiao_memories(user_id, content, created, updated) VALUES(?, ?, ?, ?)'),
    updateMemory: db.prepare('UPDATE xiaoxiao_memories SET content = ?, updated = ? WHERE id = ? AND user_id = ?'),
    delMemory: db.prepare('DELETE FROM xiaoxiao_memories WHERE id = ? AND user_id = ?'),
  };

  // 正在后台总结中的用户集合，避免同一用户并发重复触发总结
  const summarizingUsers = new Set();

  function cleanMultiline(raw, maxLen) {
    const s = String(raw == null ? '' : raw)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
      .trim();
    return s.length > maxLen ? s.slice(0, maxLen) : s;
  }

  function appendMessage(userId, role, content, ts = Date.now()) {
    const safeRole = role === 'user' ? 'user' : 'assistant';
    const maxLen = safeRole === 'user' ? 2000 : 3000;
    const text = cleanMultiline(content, maxLen);
    if (!text) return null;
    const safeTs = Number.isFinite(Number(ts)) && Number(ts) > 0 ? Math.floor(Number(ts)) : Date.now();
    const r = Q.insertMsg.run(userId, safeRole, text, safeTs);
    return { id: Number(r.lastInsertRowid), role: safeRole, content: text, ts: safeTs };
  }

  function getHistoryPage(userId, { limit = 80, before = 0 } = {}) {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 80)));
    const safeBefore = Math.max(0, Math.floor(Number(before) || 0));
    const rows = safeBefore > 0
      ? Q.olderMsgs.all(userId, safeBefore, safeLimit + 1)
      : Q.latestMsgs.all(userId, safeLimit + 1);
    const hasMore = rows.length > safeLimit;
    const slice = hasMore ? rows.slice(0, safeLimit) : rows;
    slice.reverse();
    const total = Number(Q.countMsgs.get(userId)?.n || 0);
    return {
      messages: slice.map((r) => ({ id: r.id, role: r.role, content: r.content, ts: r.ts })),
      hasMore,
      total,
      oldestId: slice.length ? slice[0].id : 0,
    };
  }

  function getRecentContextMessages(userId, limit = CONTEXT_WINDOW_MSGS) {
    const rows = Q.latestMsgs.all(userId, Math.max(1, Math.min(30, limit)));
    rows.reverse();
    return rows.map((r) => ({
      role: r.role,
      content: cleanMultiline(r.content, 1000),
    })).filter((m) => m.content.length > 0);
  }

  function getMemoryBundle(userId) {
    const sumRow = Q.getSummary.get(userId);
    const memories = Q.listMemories.all(userId).map((r) => ({
      id: r.id,
      content: r.content,
      created: r.created,
      updated: r.updated,
    }));
    const lastMsgId = Number(sumRow?.last_msg_id || 0);
    const unsummarizedCount = Number(Q.countAfterId.get(userId, lastMsgId)?.n || 0);
    const totalMessages = Number(Q.countMsgs.get(userId)?.n || 0);
    return {
      summary: String(sumRow?.summary || ''),
      summaryUpdated: Number(sumRow?.updated || 0),
      lastMsgId,
      unsummarizedCount,
      totalMessages,
      memories,
    };
  }

  function buildMemoryPromptSection(userId) {
    const bundle = getMemoryBundle(userId);
    const parts = [];
    if (bundle.summary) {
      parts.push(`【关于这位同学的长期记忆摘要（系统根据历史聊天记录自动总结）】\n${bundle.summary.slice(0, 650)}`);
    }
    if (bundle.memories.length) {
      const lines = [];
      let totalChars = 0;
      for (let i = 0; i < bundle.memories.length; i++) {
        const line = `${i + 1}. ${bundle.memories[i].content}`;
        if (totalChars + line.length > 1800) break;
        lines.push(line);
        totalChars += line.length;
      }
      if (lines.length) {
        parts.push(`【这位同学主动保存的记忆（请务必牢记并在合适时机自然运用，不要生硬背诵）】\n${lines.join('\n')}`);
      }
    }
    return parts.join('\n\n');
  }

  function buildSummaryMessages(prevSummary, dialogRows) {
    const transcript = dialogRows.map((m) => {
      const who = m.role === 'user' ? '同学' : '肖肖学姐';
      return `${who}：${String(m.content || '').slice(0, 320)}`;
    }).join('\n');

    const userPrompt = [
      prevSummary ? `【已有记忆摘要】\n${prevSummary}` : '【已有记忆摘要】\n（暂无）',
      `【最新对话记录】\n${transcript}`,
      '请把已有记忆摘要与最新对话中对长期交流有价值的事实融合，更新为一份简洁的「记忆摘要」：',
      '1. 重点提取这位同学的身份信息（学院/专业/年级/宿舍楼/称呼等）、生活与饮食偏好、兴趣爱好、近期学习/科研/竞赛/生活计划或关注点；',
      '2. 保留已有摘要里仍然有效的长期信息，修正被最新对话推翻的旧信息，忽略纯寒暄或一次性琐碎问答；',
      '3. 用第三人称（“这位同学…”）写一段通顺紧凑的中文纯文本，总字数控制在 260 字以内，不要使用 Markdown 标题、星号或多余前缀。',
    ].join('\n\n');

    return [
      {
        role: 'system',
        content: '你是北航 AI 助手「肖肖学姐」的长期记忆整理助手，擅长从对话记录中提炼准确、简洁、不编造的用户记忆摘要。只记录对话中明确提到或可靠体现的事实，严禁臆测编造。',
      },
      { role: 'user', content: userPrompt },
    ];
  }

  async function summarizeUserHistory(userId, { force = false } = {}) {
    if (summarizingUsers.has(userId)) {
      return { ok: false, busy: true, skipped: true };
    }
    const cfg = getXiaoxiaoAiCfg();
    if (!cfg.configured || !cfg.enabled) {
      return { ok: false, unavailable: true, error: '服务器公共 AI 通道暂未开启，无法由服务端自动总结' };
    }

    const sumRow = Q.getSummary.get(userId);
    const prevSummary = force ? '' : String(sumRow?.summary || '');
    const lastMsgId = force ? 0 : Number(sumRow?.last_msg_id || 0);

    let dialogRows = [];
    if (force) {
      dialogRows = Q.latestMsgs.all(userId, 40).reverse();
    } else {
      dialogRows = Q.msgsAfterId.all(userId, lastMsgId, 36);
    }

    if (!dialogRows.length) {
      return { ok: true, skipped: true, summary: String(sumRow?.summary || ''), updated: Number(sumRow?.updated || 0) };
    }

    // 自动触发阈值：尚无摘要时满 2 条（1 轮）即生成，已有摘要时每满 4 条（2 轮）增量更新
    const minNeeded = prevSummary ? 4 : 2;
    if (!force && dialogRows.length < minNeeded) {
      return { ok: true, skipped: true, summary: prevSummary, updated: Number(sumRow?.updated || 0) };
    }

    summarizingUsers.add(userId);
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 25000);
    try {
      const endpoint = resolveCompletionsEndpoint(cfg.apiBase);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model,
          messages: buildSummaryMessages(prevSummary, dialogRows),
          max_tokens: 320,
          temperature: 0.3,
          stream: false,
        }),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: `总结服务暂时繁忙 (${res.status})` };
      }
      const nextSummary = cleanMultiline(data?.choices?.[0]?.message?.content || '', MAX_SUMMARY_LEN);
      if (!nextSummary) {
        return { ok: false, error: '未获取到有效摘要文本' };
      }
      const latestId = Math.max(
        Number(Q.maxMsgId.get(userId)?.max_id || 0),
        dialogRows[dialogRows.length - 1].id || 0
      );
      const now = Date.now();
      Q.upsertSummary.run(userId, nextSummary, latestId, now);
      return { ok: true, summary: nextSummary, lastMsgId: latestId, updated: now };
    } catch (err) {
      return { ok: false, error: err && err.name === 'AbortError' ? '总结超时，请稍后再试' : (err?.message || '总结失败') };
    } finally {
      clearTimeout(tm);
      summarizingUsers.delete(userId);
    }
  }

  function scheduleAutoSummarize(userId, ip = '') {
    const g = checkSummarizeGuard(userId, ip, false);
    if (!g.ok) return;
    const sumRow = Q.getSummary.get(userId);
    const hasPrev = Boolean(sumRow?.summary);
    const lastId = Number(sumRow?.last_msg_id || 0);
    const pending = Number(Q.countAfterId.get(userId, lastId)?.n || 0);
    const threshold = hasPrev ? 4 : 2;
    if (pending < threshold) return;
    recordSummarizeHit(userId, ip);
    void summarizeUserHistory(userId, { force: false }).catch((err) => {
      console.error('xiaoxiao auto-summarize error:', err?.message || err);
    });
  }

  async function handle(req, res, pathname, me, url) {
    const m = req.method;
    const reqIp = typeof ipOf === 'function' ? ipOf(req) : (req.socket?.remoteAddress || '');

    // 1) 获取永久云端聊天历史（支持 before 游标分页，跨设备查看全部历史）
    if (pathname === '/api/xiaoxiao/history' && m === 'GET') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      const limit = Number(url.searchParams.get('limit') || 80);
      const before = Number(url.searchParams.get('before') || 0);
      const page = getHistoryPage(me.id, { limit, before });
      return json(res, 200, page), true;
    }

    // 2) 保存对话记录（供用户个人 API Key 模式同步云端永久历史，或首次将旧版本地历史迁移到云端）
    if (pathname === '/api/xiaoxiao/messages' && m === 'POST') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      if (isMsgSaveLimited(me.id)) return fail(res, 429, '同步对话太频繁啦，请稍后再试'), true;
      const b = await readBody(req, 64 * 1024);
      const saved = [];
      if (Array.isArray(b.messages)) {
        // 首次迁移旧版 localStorage 记录：仅在服务端尚无历史时导入，避免重复写入
        const existingCount = Number(Q.countMsgs.get(me.id)?.n || 0);
        if (b.onlyIfEmpty && existingCount > 0) {
          return json(res, 200, { ok: true, skipped: true, count: existingCount }), true;
        }
        const batch = b.messages.slice(-40)
          .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
          .map((item) => ({ role: item.role, content: cleanMultiline(item.content, item.role === 'user' ? 2000 : 3000), ts: item.ts }))
          .filter((item) => item.content.length > 0);
        if (batch.length) {
          const joined = batch.map((x) => x.content).join('\n').slice(0, 1800);
          if (typeof moderateText === 'function') {
            const bMod = await moderateText(joined, 'comment', { subject: '历史对话记录', userId: me.id, userName: me.name });
            if (bMod && bMod.blocked) return fail(res, 400, bMod.error || '对话记录包含不允许的内容'), true;
          } else if (badWord && badWord(joined)) {
            return fail(res, 400, '对话记录包含不允许的内容'), true;
          }
          for (const item of batch) {
            const row = appendMessage(me.id, item.role, item.content, item.ts);
            if (row) saved.push(row);
          }
        }
      } else {
        const uText = cleanMultiline(b.userContent || '', 2000);
        let aText = cleanMultiline(b.assistantContent || '', 3000);
        if (uText) {
          if (typeof moderateLlmQuery === 'function') {
            const uMod = await moderateLlmQuery(uText, { userId: me.id, userName: me.name });
            if (uMod && uMod.blocked) return fail(res, 400, uMod.advice || uMod.error || '提问内容包含不允许的词语'), true;
          } else if (badWord && badWord(uText)) {
            return fail(res, 400, '提问内容包含不允许的词语'), true;
          }
        }
        if (aText) {
          if (typeof moderateLlmResponse === 'function') {
            const aMod = await moderateLlmResponse(aText, { userId: me.id, userName: me.name });
            if (aMod && aMod.blocked) {
              aText = aMod.advice || '抱歉呀，这个问题暂时不太方便回答，我们可以聊聊北航校园生活、选课、食堂或社团活动哦～';
            }
          } else if (badWord && badWord(aText)) {
            aText = '抱歉呀，这个问题暂时不太方便回答，我们可以聊聊北航校园生活、选课、食堂或社团活动哦～';
          }
        }
        const now = Date.now();
        if (uText) {
          const uRow = appendMessage(me.id, 'user', uText, b.userTs || now);
          if (uRow) saved.push(uRow);
        }
        if (aText) {
          const aRow = appendMessage(me.id, 'assistant', aText, b.assistantTs || (now + 1));
          if (aRow) saved.push(aRow);
        }
      }
      if (saved.length && b.triggerSummary !== false) {
        scheduleAutoSummarize(me.id, reqIp);
      }
      return json(res, 200, { ok: true, saved }), true;
    }

    // 3) 清空云端聊天历史（仅删除对话记录，绝不删除用户主动保存的记忆）
    if (pathname === '/api/xiaoxiao/history' && m === 'DELETE') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      Q.clearUserMsgs.run(me.id);
      Q.clearSummary.run(me.id);
      return json(res, 200, { ok: true }), true;
    }

    // 4) 获取记忆完整数据（第一部分：记忆摘要 + 第二部分：已保存的记忆）
    if (pathname === '/api/xiaoxiao/memory' && m === 'GET') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      return json(res, 200, getMemoryBundle(me.id)), true;
    }

    // 5) 手动触发系统根据历史记录重新总结「记忆摘要」
    if (pathname === '/api/xiaoxiao/memory/summarize' && m === 'POST') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      const g = checkSummarizeGuard(me.id, reqIp, true);
      if (!g.ok) return fail(res, 429, g.err), true;
      const b = await readBody(req, 8 * 1024);
      const total = Number(Q.countMsgs.get(me.id)?.n || 0);
      if (total < 1) {
        return fail(res, 400, '还没有历史聊天记录，先和肖肖学姐聊几句吧～'), true;
      }
      recordSummarizeHit(me.id, reqIp);
      const r = await summarizeUserHistory(me.id, { force: b.force !== false });
      if (r.busy) return fail(res, 429, '正在整理记忆摘要，请稍等几秒…'), true;
      if (!r.ok) {
        return json(res, r.unavailable ? 503 : 502, {
          error: r.error || '更新记忆摘要失败',
          needClientSummarize: Boolean(r.unavailable),
        }), true;
      }
      return json(res, 200, { ok: true, ...getMemoryBundle(me.id) }), true;
    }

    // 6) 保存由客户端（个人 API Key 模式）生成的记忆摘要
    if (pathname === '/api/xiaoxiao/memory/summary' && m === 'PUT') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      const b = await readBody(req, 16 * 1024);
      const summary = cleanMultiline(b.summary || '', MAX_SUMMARY_LEN);
      if (!summary) return fail(res, 400, '摘要内容不能为空'), true;
      if (typeof moderateText === 'function') {
        const sMod = await moderateText(summary, 'comment', { subject: '记忆摘要', userId: me.id, userName: me.name });
        if (sMod && sMod.blocked) return fail(res, 400, sMod.error || '记忆摘要包含不允许的内容'), true;
      } else if (badWord && badWord(summary)) {
        return fail(res, 400, '记忆摘要包含不允许的内容'), true;
      }
      const maxId = Number(Q.maxMsgId.get(me.id)?.max_id || 0);
      const now = Date.now();
      Q.upsertSummary.run(me.id, summary, maxId, now);
      return json(res, 200, { ok: true, ...getMemoryBundle(me.id) }), true;
    }

    // 7) 新增一条已保存的记忆
    if (pathname === '/api/xiaoxiao/memory/items' && m === 'POST') {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      const b = await readBody(req, 8 * 1024);
      const content = cleanMultiline(b.content || '', MAX_MEMORY_LEN);
      if (!content) return fail(res, 400, '请先输入要保存的记忆内容'), true;
      if (typeof moderateText === 'function') {
        const mMod = await moderateText(content, 'comment', { subject: '记忆内容', userId: me.id, userName: me.name });
        if (mMod && mMod.blocked) return fail(res, 400, mMod.error || '记忆内容包含不允许的内容'), true;
      } else if (badWord && badWord(content)) {
        return fail(res, 400, '记忆内容包含不允许的内容'), true;
      }
      const cnt = Number(Q.countMemories.get(me.id)?.n || 0);
      if (cnt >= MAX_SAVED_MEMORIES) {
        return fail(res, 400, `最多保存 ${MAX_SAVED_MEMORIES} 条记忆，请先修改或删除旧记忆`), true;
      }
      const now = Date.now();
      const r = Q.addMemory.run(me.id, content, now, now);
      return json(res, 200, {
        ok: true,
        item: { id: Number(r.lastInsertRowid), content, created: now, updated: now },
        ...getMemoryBundle(me.id),
      }), true;
    }

    // 8) 修改或删除某条已保存的记忆（严格校验 user_id 归属）
    const itemMatch = /^\/api\/xiaoxiao\/memory\/items\/(\d+)$/.exec(pathname);
    if (itemMatch) {
      if (!me) return fail(res, 401, '请先注册或登录账号'), true;
      const id = Number(itemMatch[1]);
      if (!Number.isInteger(id) || id <= 0) return fail(res, 400, '记忆编号无效'), true;
      const existing = Q.getMemory.get(id, me.id);
      if (!existing) return fail(res, 404, '这条记忆不存在或已被删除'), true;

      if (m === 'PUT') {
        const b = await readBody(req, 8 * 1024);
        const content = cleanMultiline(b.content || '', MAX_MEMORY_LEN);
        if (!content) return fail(res, 400, '记忆内容不能为空'), true;
        if (typeof moderateText === 'function') {
          const mMod = await moderateText(content, 'comment', { subject: '记忆内容', userId: me.id, userName: me.name });
          if (mMod && mMod.blocked) return fail(res, 400, mMod.error || '记忆内容包含不允许的内容'), true;
        } else if (badWord && badWord(content)) {
          return fail(res, 400, '记忆内容包含不允许的内容'), true;
        }
        const now = Date.now();
        Q.updateMemory.run(content, now, id, me.id);
        return json(res, 200, {
          ok: true,
          item: { id, content, created: existing.created, updated: now },
          ...getMemoryBundle(me.id),
        }), true;
      }
      if (m === 'DELETE') {
        Q.delMemory.run(id, me.id);
        return json(res, 200, { ok: true, ...getMemoryBundle(me.id) }), true;
      }
    }

    return false;
  }

  return {
    handle,
    appendMessage,
    getHistoryPage,
    getRecentContextMessages,
    getMemoryBundle,
    buildMemoryPromptSection,
    buildSummaryMessages,
    summarizeUserHistory,
    scheduleAutoSummarize,
    CONTEXT_WINDOW_MSGS,
  };
}

module.exports = { createXiaoxiaoMemory };
