// CampusSuite · 统一「待发版检查台」队列与合车发版引擎（支持 BUG 修复 + 共创采纳方案统一入池、多模块并行 worktree 施工、集中检查一次发版 + 纯前端 0 秒热重载预判）
const crypto = require('crypto');

const STALE_BUILD_MS = 18 * 60 * 1000;
const STALE_RELEASE_MS = 15 * 60 * 1000;
const HARD_REDLINE_RE = /(^|\/)(green-garden\.js|db\/|\.env|ai-config|mail-config|oss-config)/i;

function cleanStr(s, maxLen = 2000) {
  return String(s == null ? '' : s).replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function normPath(p) {
  return String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
}

function parseJsonSafe(raw, fallback) {
  try {
    const v = JSON.parse(raw || '');
    return v != null ? v : fallback;
  } catch {
    return fallback;
  }
}

function checkHardRedlines(files) {
  const normalized = [];
  const seen = new Set();
  const hits = [];
  for (const raw of (Array.isArray(files) ? files : [])) {
    const p = normPath(raw);
    if (!p || seen.has(p)) continue;
    seen.add(p);
    normalized.push(p);
    if (p.includes('..') || p.startsWith('/') || /^[a-z]:/i.test(p) || HARD_REDLINE_RE.test(p)) {
      hits.push(p);
    }
  }
  const backendTouched = normalized.some((p) => p.startsWith('tools/'));
  return { normalized, hits, backendTouched };
}

function createReleaseQueue({ db, checkAutoDeployWhitelist, sendWebhookCard, onItemReleased }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS release_queue_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL DEFAULT 'manual',
  source_id INTEGER NOT NULL DEFAULT 0,
  module_id TEXT NOT NULL DEFAULT '',
  module_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued_build',
  branch_name TEXT NOT NULL DEFAULT '',
  worktree_path TEXT NOT NULL DEFAULT '',
  commit_sha TEXT NOT NULL DEFAULT '',
  touched_files TEXT NOT NULL DEFAULT '[]',
  risk_level TEXT NOT NULL DEFAULT '',
  whitelist_ok INTEGER NOT NULL DEFAULT 0,
  backend_touched INTEGER NOT NULL DEFAULT 0,
  check_report TEXT NOT NULL DEFAULT '',
  deploy_report TEXT NOT NULL DEFAULT '',
  error_msg TEXT NOT NULL DEFAULT '',
  worker_id TEXT NOT NULL DEFAULT '',
  batch_id TEXT NOT NULL DEFAULT '',
  claimed_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS rq_items_status ON release_queue_items(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS rq_items_source ON release_queue_items(source_type, source_id);

CREATE TABLE IF NOT EXISTS release_batches(
  batch_id TEXT PRIMARY KEY,
  item_ids_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'queued',
  deploy_mode TEXT NOT NULL DEFAULT '',
  bundle_hash TEXT NOT NULL DEFAULT '',
  backend_touched INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  deploy_report TEXT NOT NULL DEFAULT '',
  error_msg TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  worker_id TEXT NOT NULL DEFAULT '',
  claimed_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS rq_batches_status ON release_batches(status, created_at DESC);`);

  for (const [col, def] of [
    ['design_plan', "TEXT NOT NULL DEFAULT ''"],
    ['expected_effect', "TEXT NOT NULL DEFAULT ''"],
    ['admin_notes', "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!db.prepare("SELECT 1 FROM pragma_table_info('release_queue_items') WHERE name = ?").get(col)) {
      db.exec(`ALTER TABLE release_queue_items ADD COLUMN ${col} ${def}`);
    }
  }

  const Q = {
    byId: db.prepare('SELECT * FROM release_queue_items WHERE id = ?'),
    bySource: db.prepare('SELECT * FROM release_queue_items WHERE source_type = ? AND source_id = ? ORDER BY id DESC LIMIT 1'),
    listItems: db.prepare(`SELECT * FROM release_queue_items
      WHERE status != 'dropped'
      ORDER BY CASE status
        WHEN 'releasing' THEN 0
        WHEN 'queued_release' THEN 1
        WHEN 'ready' THEN 2
        WHEN 'building' THEN 3
        WHEN 'queued_build' THEN 4
        WHEN 'needs_human' THEN 5
        WHEN 'failed' THEN 6
        ELSE 7 END, updated_at DESC, id DESC
      LIMIT 120`),
    insertItem: db.prepare(`INSERT INTO release_queue_items
      (source_type, source_id, module_id, module_name, title, summary, payload_json, status, branch_name, commit_sha, touched_files, risk_level, whitelist_ok, backend_touched, check_report, created_at, updated_at)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateFromSync: db.prepare(`UPDATE release_queue_items
      SET module_id = ?, module_name = ?, title = ?, summary = ?, payload_json = ?, status = ?,
          branch_name = ?, commit_sha = ?, touched_files = ?, risk_level = ?, whitelist_ok = ?,
          backend_touched = ?, check_report = ?, error_msg = '', batch_id = '', claimed_at = 0, updated_at = ?
      WHERE id = ?`),
    activeBuilding: db.prepare("SELECT * FROM release_queue_items WHERE status = 'building' ORDER BY claimed_at ASC"),
    queuedBuilds: db.prepare("SELECT * FROM release_queue_items WHERE status = 'queued_build' ORDER BY created_at ASC, id ASC LIMIT 24"),
    claimBuild: db.prepare("UPDATE release_queue_items SET status = 'building', worker_id = ?, claimed_at = ?, error_msg = '', updated_at = ? WHERE id = ? AND status = 'queued_build'"),
    markBuildStale: db.prepare("UPDATE release_queue_items SET status = 'failed', error_msg = ?, claimed_at = 0, updated_at = ? WHERE id = ? AND status = 'building'"),
    updateItemReport: db.prepare(`UPDATE release_queue_items
      SET status = ?, branch_name = ?, worktree_path = ?, commit_sha = ?, touched_files = ?,
          risk_level = ?, whitelist_ok = ?, backend_touched = ?, check_report = ?, error_msg = ?,
          claimed_at = 0, updated_at = ?
      WHERE id = ?`),
    setItemStatus: db.prepare("UPDATE release_queue_items SET status = ?, error_msg = '', batch_id = '', claimed_at = 0, updated_at = ? WHERE id = ?"),
    setItemQueuedRelease: db.prepare("UPDATE release_queue_items SET status = 'queued_release', batch_id = ?, updated_at = ? WHERE id = ? AND status = 'ready'"),
    setBatchItemsReleasing: db.prepare("UPDATE release_queue_items SET status = 'releasing', worker_id = ?, claimed_at = ?, updated_at = ? WHERE batch_id = ? AND status = 'queued_release'"),
    setBatchItemsDone: db.prepare("UPDATE release_queue_items SET status = ?, deploy_report = ?, error_msg = ?, claimed_at = 0, updated_at = ? WHERE batch_id = ? AND status IN ('releasing', 'queued_release')"),
    revertBatchItemsReady: db.prepare("UPDATE release_queue_items SET status = 'ready', batch_id = '', claimed_at = 0, updated_at = ? WHERE batch_id = ? AND status IN ('releasing', 'queued_release')"),
    listItemsByBatch: db.prepare('SELECT * FROM release_queue_items WHERE batch_id = ? ORDER BY id ASC'),
    listBatches: db.prepare('SELECT * FROM release_batches ORDER BY created_at DESC LIMIT 30'),
    batchById: db.prepare('SELECT * FROM release_batches WHERE batch_id = ?'),
    activeReleasingBatch: db.prepare("SELECT * FROM release_batches WHERE status = 'releasing' ORDER BY claimed_at ASC LIMIT 1"),
    nextQueuedBatch: db.prepare("SELECT * FROM release_batches WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1"),
    insertBatch: db.prepare(`INSERT INTO release_batches
      (batch_id, item_ids_json, status, backend_touched, summary, created_by, created_at, updated_at)
      VALUES(?, ?, 'queued', ?, ?, ?, ?, ?)`),
    claimBatch: db.prepare("UPDATE release_batches SET status = 'releasing', worker_id = ?, claimed_at = ?, error_msg = '', updated_at = ? WHERE batch_id = ? AND status = 'queued'"),
    finishBatch: db.prepare("UPDATE release_batches SET status = ?, deploy_mode = ?, bundle_hash = ?, deploy_report = ?, error_msg = ?, claimed_at = 0, updated_at = ? WHERE batch_id = ?"),
    markBatchStale: db.prepare("UPDATE release_batches SET status = 'failed', error_msg = ?, claimed_at = 0, updated_at = ? WHERE batch_id = ? AND status = 'releasing'"),
  };

  function formatItem(r) {
    if (!r) return null;
    const touchedFiles = parseJsonSafe(r.touched_files, []);
    const payload = parseJsonSafe(r.payload_json, {});
    return {
      id: r.id,
      sourceType: r.source_type,
      sourceId: r.source_id,
      moduleId: r.module_id || '',
      moduleName: r.module_name || '',
      title: r.title,
      summary: r.summary || '',
      payload,
      status: r.status,
      branchName: r.branch_name || '',
      worktreePath: r.worktree_path || '',
      commitSha: r.commit_sha || '',
      touchedFiles: Array.isArray(touchedFiles) ? touchedFiles : [],
      riskLevel: r.risk_level || '',
      whitelistOk: Boolean(r.whitelist_ok),
      backendTouched: Boolean(r.backend_touched),
      designPlan: r.design_plan || '',
      expectedEffect: r.expected_effect || '',
      adminNotes: r.admin_notes || '',
      checkReport: r.check_report || '',
      deployReport: r.deploy_report || '',
      errorMsg: r.error_msg || '',
      workerId: r.worker_id || '',
      batchId: r.batch_id || '',
      claimedAt: Number(r.claimed_at || 0),
      createdAt: Number(r.created_at || 0),
      updatedAt: Number(r.updated_at || 0),
    };
  }

  function formatBatch(b) {
    if (!b) return null;
    return {
      batchId: b.batch_id,
      itemIds: parseJsonSafe(b.item_ids_json, []),
      status: b.status,
      deployMode: b.deploy_mode || '',
      bundleHash: b.bundle_hash || '',
      backendTouched: Boolean(b.backend_touched),
      summary: b.summary || '',
      deployReport: b.deploy_report || '',
      errorMsg: b.error_msg || '',
      createdBy: b.created_by || '',
      workerId: b.worker_id || '',
      claimedAt: Number(b.claimed_at || 0),
      createdAt: Number(b.created_at || 0),
      updatedAt: Number(b.updated_at || 0),
    };
  }

  function reclaimStale() {
    const now = Date.now();
    for (const row of Q.activeBuilding.all()) {
      if (row.claimed_at && now - row.claimed_at > STALE_BUILD_MS) {
        Q.markBuildStale.run('并行分支施工超时（超过 18 分钟未回传），可点「重试」重新派发', now, row.id);
      }
    }
    const rel = Q.activeReleasingBatch.get();
    if (rel && rel.claimed_at && now - rel.claimed_at > STALE_RELEASE_MS) {
      Q.markBatchStale.run('合车发版超时（超过 15 分钟未回传），原就绪项已恢复待检查态', now, rel.batch_id);
      Q.revertBatchItemsReady.run(now, rel.batch_id);
    }
  }

  function enqueueFromStudioProposal(proposal, modInfo = {}) {
    if (!proposal || !proposal.id) return { ok: false, error: '方案参数无效' };
    const now = Date.now();
    const modId = cleanStr(proposal.moduleId || modInfo.id || '', 64);
    const modName = cleanStr(modInfo.name || modId, 80);
    const kind = proposal.moduleKind || modInfo.kind || 'building';
    const isNewScene = kind === 'new_scene';
    const isBldg = kind === 'building';
    const kindPrefix = isNewScene ? '✨ 新场景方案' : (isBldg ? '🏛️ 建筑方案' : '🎮 玩法方案');
    const title = cleanStr(`${kindPrefix} #${proposal.id}：${proposal.title || modName}`, 140);
    const summary = cleanStr(proposal.summary || '', 400);
    const payload = {
      proposalId: proposal.id,
      moduleId: modId,
      moduleName: modName,
      moduleKind: isNewScene ? 'new_scene' : (isBldg ? 'building' : 'system'),
      campus: proposal.campus || modInfo.campus || 'xueyuanlu',
      authorName: proposal.authorName || '',
      tag: proposal.tag || '',
      reviewNote: proposal.reviewNote || '',
      visualOverrides: proposal.payload?.visualOverrides || null,
      paramChanges: proposal.payload?.paramChanges || [],
      aiBuild: proposal.payload?.aiBuild || null,
      photoIds: proposal.photoIds || [],
    };
    // 若该方案已由「共创者 AI 对话沙盒」在隔离分支实装并通过门禁校验，直接以 ready 状态入发版池（免重复施工）
    const aiBuild = proposal.payload?.aiBuild && typeof proposal.payload.aiBuild === 'object' ? proposal.payload.aiBuild : null;
    const preBranch = aiBuild ? cleanStr(aiBuild.branchName || '', 120) : '';
    const preCommit = aiBuild ? cleanStr(aiBuild.commitSha || '', 64) : '';
    const preFilesCheck = checkHardRedlines(aiBuild?.touchedFiles || []);
    const hasPrebuiltReady = Boolean(preBranch && preCommit && preFilesCheck.normalized.length > 0 && preFilesCheck.hits.length === 0);
    const initStatus = hasPrebuiltReady ? 'ready' : 'queued_build';
    const initBranch = hasPrebuiltReady ? preBranch : '';
    const initCommit = hasPrebuiltReady ? preCommit : '';
    const initFilesJson = hasPrebuiltReady ? JSON.stringify(preFilesCheck.normalized) : '[]';
    const initRisk = hasPrebuiltReady ? (preFilesCheck.backendTouched ? 'medium' : 'low') : '';
    const initWlOk = hasPrebuiltReady ? (checkAutoDeployWhitelist ? (checkAutoDeployWhitelist(preFilesCheck.normalized).ok ? 1 : 0) : 1) : 0;
    const initBackend = hasPrebuiltReady ? (preFilesCheck.backendTouched ? 1 : 0) : 0;
    const initReport = hasPrebuiltReady ? cleanStr(aiBuild.checkReport || '共创 AI 对话沙盒已完成隔离分支构建与校验', 1200) : '';

    const existing = Q.bySource.get('studio_proposal', Number(proposal.id));
    if (existing && existing.status !== 'released') {
      Q.updateFromSync.run(
        modId, modName, title, summary, JSON.stringify(payload), initStatus,
        initBranch, initCommit, initFilesJson, initRisk, initWlOk, initBackend, initReport, now, existing.id
      );
      return { ok: true, item: formatItem(Q.byId.get(existing.id)) };
    }
    const ins = Q.insertItem.run(
      'studio_proposal', Number(proposal.id), modId, modName, title, summary, JSON.stringify(payload),
      initStatus, initBranch, initCommit, initFilesJson, initRisk, initWlOk, initBackend, initReport, now, now
    );
    return { ok: true, item: formatItem(Q.byId.get(Number(ins.lastInsertRowid))) };
  }

  function syncFromBugJob(bugRow, jobObj, opts = {}) {
    if (!bugRow || !bugRow.id || !jobObj) return { ok: false };
    const now = Date.now();
    const modId = cleanStr(bugRow.plan_module_id || opts.moduleId || `bug-${bugRow.id}`, 64);
    const modName = cleanStr(opts.moduleName || bugRow.plan_module_id || 'BUG修复', 80);
    const title = cleanStr(`🐛 BUG #${bugRow.id}：${jobObj.summary || String(bugRow.content || '').slice(0, 60)}`, 140);
    const summary = cleanStr(jobObj.summary || '', 400);
    const touched = Array.isArray(jobObj.touchedFiles) ? jobObj.touchedFiles : [];
    const red = checkHardRedlines(touched);
    const wl = typeof checkAutoDeployWhitelist === 'function' ? checkAutoDeployWhitelist(red.normalized) : { ok: false };
    const status = opts.forceStatus || (jobObj.phase === 'verified' ? 'ready' : (jobObj.phase === 'deployed' ? 'released' : 'queued_build'));
    const payload = {
      bugId: bugRow.id,
      category: bugRow.category || 'BUG',
      content: cleanStr(bugRow.content || '', 600),
      adminGuidance: jobObj.adminGuidance || '',
      diagnosis: cleanStr(jobObj.diagnosis || '', 1200),
      suggestedReply: jobObj.suggestedReply || '',
    };
    const branchName = cleanStr(opts.branchName || jobObj.branchName || '', 80);
    const commitSha = cleanStr(opts.commitSha || jobObj.commitSha || '', 48);
    const checkReport = cleanStr(jobObj.fixReport || '', 2400);
    const riskLevel = red.hits.length ? 'high' : cleanStr(jobObj.riskLevel || 'low', 16);
    const existing = Q.bySource.get('bug', Number(bugRow.id));
    if (existing) {
      Q.updateFromSync.run(
        modId, modName, title, summary, JSON.stringify(payload), status,
        branchName || existing.branch_name, commitSha || existing.commit_sha,
        JSON.stringify(red.normalized), riskLevel, wl.ok ? 1 : 0, red.backendTouched ? 1 : 0,
        checkReport || existing.check_report, now, existing.id
      );
      return { ok: true, item: formatItem(Q.byId.get(existing.id)) };
    }
    const ins = Q.insertItem.run(
      'bug', Number(bugRow.id), modId, modName, title, summary, JSON.stringify(payload),
      status, branchName, commitSha, JSON.stringify(red.normalized), riskLevel,
      wl.ok ? 1 : 0, red.backendTouched ? 1 : 0, checkReport, now, now
    );
    return { ok: true, item: formatItem(Q.byId.get(Number(ins.lastInsertRowid))) };
  }

  function enqueueManual({ title, moduleId = '', moduleName = '', summary = '', actorName = '管理员', extraPayload = null } = {}) {
    const cleanTitle = cleanStr(title || '', 140);
    if (cleanTitle.length < 2) return { ok: false, code: 400, error: '请填写至少 2 个字的任务标题' };
    const now = Date.now();
    const modId = cleanStr(moduleId || 'manual', 64);
    const modNm = cleanStr(moduleName || modId, 80);
    const payload = {
      createdBy: cleanStr(actorName, 40),
      description: cleanStr(summary || '', 1200),
      ...(extraPayload && typeof extraPayload === 'object' ? extraPayload : {}),
    };
    const ins = Q.insertItem.run(
      'manual', 0, modId, modNm, cleanTitle, cleanStr(summary || '', 500),
      JSON.stringify(payload),
      'queued_build', '', '', '[]', '', 0, 0, '', now, now
    );
    return { ok: true, item: formatItem(Q.byId.get(Number(ins.lastInsertRowid))) };
  }

  function listSnapshot() {
    reclaimStale();
    const items = Q.listItems.all().map(formatItem);
    const batches = Q.listBatches.all().map(formatBatch);
    const counts = {
      queuedBuild: 0,
      building: 0,
      ready: 0,
      queuedRelease: 0,
      releasing: 0,
      released: 0,
      needsHuman: 0,
      failed: 0,
    };
    for (const it of items) {
      if (it.status === 'queued_build') counts.queuedBuild++;
      else if (it.status === 'building') counts.building++;
      else if (it.status === 'ready') counts.ready++;
      else if (it.status === 'queued_release') counts.queuedRelease++;
      else if (it.status === 'releasing') counts.releasing++;
      else if (it.status === 'released') counts.released++;
      else if (it.status === 'needs_human') counts.needsHuman++;
      else if (it.status === 'failed') counts.failed++;
    }
    return { items, batches, counts };
  }

  function queueBatchRelease(rawIds, actorName = '管理员') {
    reclaimStale();
    const ids = Array.from(new Set((Array.isArray(rawIds) ? rawIds : []).map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0)));
    if (!ids.length) return { ok: false, code: 400, error: '请至少勾选 1 项已校验就绪的改动再上线' };
    const selected = [];
    for (const id of ids) {
      const row = Q.byId.get(id);
      if (!row || row.status !== 'ready') {
        return { ok: false, code: 400, error: `发版项 #${id} 当前不是「已验证就绪」状态，请刷新后重试` };
      }
      const files = parseJsonSafe(row.touched_files, []);
      const red = checkHardRedlines(files);
      if (red.hits.length) {
        return { ok: false, code: 400, error: `发版项 #${id} 触及安全红线文件（${red.hits.join(', ')}），禁止合车上线` };
      }
      selected.push(row);
    }
    const now = Date.now();
    const d = new Date(now);
    const p = (n) => String(n).padStart(2, '0');
    const batchId = `rel_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_${crypto.randomBytes(2).toString('hex')}`;
    const backendTouched = selected.some((r) => Number(r.backend_touched) === 1);
    const summary = selected.map((r) => `#${r.id} ${r.title}`).join('；').slice(0, 400);
    Q.insertBatch.run(batchId, JSON.stringify(ids), backendTouched ? 1 : 0, summary, cleanStr(actorName, 40), now, now);
    for (const id of ids) {
      Q.setItemQueuedRelease.run(batchId, now, id);
    }
    return {
      ok: true,
      batch: formatBatch(Q.batchById.get(batchId)),
      backendTouched,
      predictedMode: backendTouched ? 'RESTART' : 'HOT_RELOAD_0S',
      count: ids.length,
    };
  }

  function retryItem(id) {
    const row = Q.byId.get(Number(id));
    if (!row) return { ok: false, code: 404, error: '找不到该发版项' };
    if (row.status === 'releasing' || row.status === 'released') {
      return { ok: false, code: 400, error: '已上线或发版中的任务不可重试' };
    }
    Q.setItemStatus.run('queued_build', Date.now(), row.id);
    return { ok: true, item: formatItem(Q.byId.get(row.id)) };
  }

  function dropItem(id) {
    const row = Q.byId.get(Number(id));
    if (!row) return { ok: false, code: 404, error: '找不到该发版项' };
    if (row.status === 'releasing') return { ok: false, code: 400, error: '正在合车上线中，请稍候' };
    Q.setItemStatus.run('dropped', Date.now(), row.id);
    return { ok: true };
  }

  function claimForWorker({ workerId = 'local-antigravity', maxConcurrency = 2 } = {}) {
    reclaimStale();
    const wid = cleanStr(workerId || 'local-antigravity', 64) || 'local-antigravity';
    const maxConc = Math.max(1, Math.min(4, Math.floor(Number(maxConcurrency) || 2)));
    const now = Date.now();

    const activeRel = Q.activeReleasingBatch.get();
    if (activeRel) {
      return { ok: true, hasWork: false, busyReleasing: true, batchId: activeRel.batch_id };
    }

    const activeBlds = Q.activeBuilding.all();
    const queuedRel = Q.nextQueuedBatch.get();
    if (queuedRel) {
      // 有合车发版排队时，等待在途并行分支先收尾再统一合并发版（绝不边改边合）
      if (activeBlds.length > 0) {
        return { ok: true, hasWork: false, waitingForBuilders: true, activeBuilding: activeBlds.length };
      }
      const ch = Q.claimBatch.run(wid, now, now, queuedRel.batch_id);
      if (ch.changes > 0) {
        Q.setBatchItemsReleasing.run(wid, now, now, queuedRel.batch_id);
        const batchItems = Q.listItemsByBatch.all(queuedRel.batch_id).map(formatItem);
        return {
          ok: true,
          hasWork: true,
          kind: 'batch_release',
          batch: formatBatch(Q.batchById.get(queuedRel.batch_id)),
          items: batchItems,
        };
      }
    }

    const slots = Math.max(0, maxConc - activeBlds.length);
    if (slots <= 0) {
      return { ok: true, hasWork: false, busy: true, activeBuilding: activeBlds.length, maxConcurrency: maxConc };
    }

    const busyModules = new Set(activeBlds.map((x) => x.module_id).filter(Boolean));
    const candidates = Q.queuedBuilds.all();
    const claimed = [];
    for (const c of candidates) {
      if (claimed.length >= slots) break;
      const modKey = c.module_id || `item-${c.id}`;
      if (busyModules.has(modKey)) continue; // 同模块不并行，不同模块互不冲突自由并行！
      const ch = Q.claimBuild.run(wid, now, now, c.id);
      if (ch.changes > 0) {
        busyModules.add(modKey);
        claimed.push(formatItem(Q.byId.get(c.id)));
      }
    }
    if (!claimed.length) return { ok: true, hasWork: false, activeBuilding: activeBlds.length };
    return {
      ok: true,
      hasWork: true,
      kind: 'build_items',
      items: claimed,
      activeBuilding: activeBlds.length + claimed.length,
    };
  }

  function submitItemReport(payload = {}) {
    const id = Number(payload.itemId || payload.id);
    if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: 'itemId 无效' };
    const cur = Q.byId.get(id);
    if (!cur) return { ok: false, code: 404, error: '发版项不存在' };
    const reqSt = String(payload.status || '').trim();
    if (!['ready', 'needs_human', 'failed'].includes(reqSt)) {
      return { ok: false, code: 400, error: 'status 仅支持 ready / needs_human / failed' };
    }
    const rawFiles = Array.isArray(payload.touchedFiles) ? payload.touchedFiles : parseJsonSafe(cur.touched_files, []);
    const red = checkHardRedlines(rawFiles);
    const wl = typeof checkAutoDeployWhitelist === 'function' ? checkAutoDeployWhitelist(red.normalized) : { ok: false };
    let nextStatus = reqSt;
    let riskLevel = ['low', 'medium', 'high'].includes(String(payload.riskLevel || '')) ? String(payload.riskLevel) : (red.backendTouched ? 'medium' : 'low');
    let errMsg = cleanStr(payload.errorMsg || '', 800);
    if (red.hits.length) {
      nextStatus = 'needs_human';
      riskLevel = 'high';
      errMsg = `触及安全红线文件（${red.hits.join(', ')}），已强制拦停待人工复核`;
    }
    const now = Date.now();
    Q.updateItemReport.run(
      nextStatus,
      cleanStr(payload.branchName || cur.branch_name || '', 80),
      cleanStr(payload.worktreePath || cur.worktree_path || '', 260),
      cleanStr(payload.commitSha || cur.commit_sha || '', 48),
      JSON.stringify(red.normalized),
      riskLevel,
      wl.ok ? 1 : 0,
      red.backendTouched ? 1 : 0,
      cleanStr(payload.checkReport || payload.fixReport || cur.check_report || '', 2600),
      errMsg,
      now,
      id
    );
    const saved = formatItem(Q.byId.get(id));
    if (typeof sendWebhookCard === 'function' && ['ready', 'needs_human', 'failed'].includes(nextStatus)) {
      const tpl = nextStatus === 'ready' ? 'turquoise' : (nextStatus === 'needs_human' ? 'orange' : 'red');
      const ttl = nextStatus === 'ready'
        ? `📦 待发版检查台就绪：${saved.title}`
        : (nextStatus === 'needs_human' ? `⚠️ 发版项需人工确认：${saved.title}` : `❌ 并行分支施工失败：${saved.title}`);
      const modeHint = saved.backendTouched ? '含后端改动（上线需平滑重启 ~2-3s）' : '纯前端改动（支持 0 秒热重载不断线）';
      void sendWebhookCard({
        title: ttl,
        template: tpl,
        fields: [{
          content: [
            saved.branchName ? `**隔离分支**：\`${saved.branchName}\` (${saved.commitSha.slice(0, 7) || '-'})` : '',
            saved.touchedFiles.length ? `**改动文件**：\`${saved.touchedFiles.join('`, `')}\`` : '',
            `**上线方式预判**：${modeHint}`,
            saved.checkReport ? `**校验摘要**：${saved.checkReport.slice(0, 260)}` : '',
            saved.errorMsg ? `**提示**：${saved.errorMsg}` : '',
          ].filter(Boolean).join('\n'),
        }],
        note: '请登录 CampusSuite 管理员账号，在「运营后台 → 📦 待发版检查台」勾选确认后统一发版。',
      });
    }
    return { ok: true, item: saved };
  }

  function submitBatchReport(payload = {}) {
    const batchId = cleanStr(payload.batchId || '', 64);
    if (!batchId) return { ok: false, code: 400, error: 'batchId 无效' };
    const batch = Q.batchById.get(batchId);
    if (!batch) return { ok: false, code: 404, error: '发版批次不存在' };
    const st = String(payload.status || '').trim();
    if (!['released', 'failed'].includes(st)) {
      return { ok: false, code: 400, error: '批次 status 仅支持 released / failed' };
    }
    const now = Date.now();
    const deployMode = cleanStr(payload.deployMode || '', 32);
    const bundleHash = cleanStr(payload.bundleHash || '', 48);
    const deployReport = cleanStr(payload.deployReport || '', 2600);
    const errorMsg = cleanStr(payload.errorMsg || '', 800);
    const conflictItemIds = Array.isArray(payload.conflictItemIds) ? payload.conflictItemIds.map(Number).filter(Boolean) : [];

    const items = Q.listItemsByBatch.all(batchId).map(formatItem);
    Q.finishBatch.run(st, deployMode, bundleHash, deployReport, errorMsg, now, batchId);

    if (st === 'released') {
      Q.setBatchItemsDone.run('released', deployReport, '', now, batchId);
      if (typeof onItemReleased === 'function') {
        for (const it of items) {
          try { onItemReleased(it, { batchId, deployMode, bundleHash, deployReport }); } catch {}
        }
      }
    } else {
      // 若因合并冲突失败，将冲突项标为 needs_human，其余无冲突项回退为 ready 供下次合车
      for (const it of items) {
        if (conflictItemIds.includes(it.id)) {
          Q.updateItemReport.run(
            'needs_human', it.branchName, it.worktreePath, it.commitSha, JSON.stringify(it.touchedFiles),
            'high', it.whitelistOk ? 1 : 0, it.backendTouched ? 1 : 0, it.checkReport,
            `与主线存在合并冲突（批次 ${batchId}）：${errorMsg}`, now, it.id
          );
        } else {
          Q.setItemStatus.run('ready', now, it.id);
        }
      }
    }

    if (typeof sendWebhookCard === 'function') {
      const ok = st === 'released';
      void sendWebhookCard({
        title: ok
          ? `🚀 合车发版成功（${items.length} 项 · ${deployMode === 'HOT_RELOAD_0S' ? '⚡ 0秒热更新不断线' : '🔄 已平滑重启'}）`
          : `❌ 合车发版失败（${batchId}）`,
        template: ok ? 'green' : 'red',
        fields: [{
          content: [
            `**批次号**：\`${batchId}\``,
            bundleHash ? `**新包哈希**：\`${bundleHash}\`` : '',
            `**包含改动**：${items.map((x) => `#${x.id} ${x.title}`).join('；').slice(0, 320)}`,
            deployReport ? `**验收输出**：${deployReport.slice(0, 260)}` : '',
            errorMsg ? `**异常说明**：${errorMsg}` : '',
          ].filter(Boolean).join('\n'),
        }],
        note: 'CampusSuite 统一待发版检查台通知',
      });
    }

    return { ok: true, batch: formatBatch(Q.batchById.get(batchId)), itemCount: items.length };
  }

  return {
    enqueueFromStudioProposal,
    syncFromBugJob,
    enqueueManual,
    listSnapshot,
    queueBatchRelease,
    retryItem,
    dropItem,
    claimForWorker,
    submitItemReport,
    submitBatchReport,
    checkHardRedlines,
  };
}

module.exports = { createReleaseQueue, checkHardRedlines };
