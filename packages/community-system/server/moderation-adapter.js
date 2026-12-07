'use strict';

/**
 * hibuaa · 阿里云内容安全 2.0（文本审核增强版 PLUS）+ AI 安全护栏统一引擎
 * - 零第三方依赖：使用 Node.js 内置 node:crypto 实现阿里云 OpenAPI V3 (ACS3-HMAC-SHA256) 签名 + fetch 直连
 * - 支持双层审核：本地 0ms 快筛（content-filter.js）+ 阿里云 TextModerationPlus（2022-03-02）实时云审
 * - 场景自动分流：
 *   - id / room      → nickname_detection_pro（用户昵称/房间名/社团名专业版）
 *   - chat           → chat_detection_pro（私聊/公聊/举牌/社区实时互动专业版）
 *   - comment        → comment_detection_pro（论坛帖子/回复/留言墙/简介/活动投稿专业版）
 *   - llm_query      → llm_query_moderation（肖肖学姐 / 社团 AI NPC / 虚拟分身用户输入护栏）
 *   - llm_response   → llm_response_moderation（AI 大模型输出合规护栏）
 * - 内置高命中内存 LRU 缓存、连续失败熔断器、可配降级/严格模式（open/closed）、SQLite 日统计与拦截日志
 */

const crypto = require('crypto');

const API_ACTION = 'TextModerationPlus';
const API_VERSION = '2022-03-02';
const SIGN_ALGO = 'ACS3-HMAC-SHA256';
const DEFAULT_ENDPOINT = 'green-cip.cn-beijing.aliyuncs.com';

const LABEL_MAP = {
  political_content: '涉政敏感内容',
  political_n: '涉政敏感内容',
  political_p: '涉政敏感内容',
  political_a: '涉政敏感内容',
  political_t: '涉政敏感内容',
  political: '涉政敏感内容',
  politics: '涉政敏感内容',
  sexual_content: '色情低俗内容',
  sexual_suggestive: '低俗擦边内容',
  porn: '色情低俗内容',
  pornographic: '色情低俗内容',
  vulgar: '低俗不雅内容',
  violence: '暴力血腥内容',
  violent_explosion: '暴恐危险内容',
  terrorism: '暴恐违法内容',
  self_harm: '自残自杀危险内容',
  contraband: '违禁违法内容',
  contraband_act: '违法违规行为',
  contraband_drug: '涉毒违禁内容',
  contraband_gamble: '涉赌违禁内容',
  contraband_weapon: '违禁危险品内容',
  gambling: '涉赌违规内容',
  fraud: '欺诈诈骗风险',
  scam: '欺诈诈骗风险',
  profanity: '辱骂或不文明用语',
  abusive: '辱骂或人身攻击',
  insult: '侮辱性内容',
  hate_speech: '仇恨或歧视言论',
  discrimination: '群体歧视或引战内容',
  cyberbullying: '网络暴力或人身攻击',
  ad: '垃圾广告或引流内容',
  ad_compliance_detection: '违规广告或引流内容',
  spam: '灌水或垃圾广告',
  flood: '恶意刷屏内容',
  contact_info: '引流联系方式',
  account_diversion: '违规导流内容',
  malicious_link: '恶意链接风险',
  religion: '宗教敏感内容',
  cult: '邪教违规内容',
  prompt_attack: '恶意提示词攻击或越狱指令',
  prompt_injection: '恶意提示词注入指令',
  jailbreak: '越狱攻击指令',
  llm_attack: '大模型安全攻击指令',
  sensitive_data: '敏感隐私信息',
  privacy: '个人隐私信息',
  pii: '敏感隐私信息',
  minor_protection: '未成年人保护风险',
  custom_lib: '自定义敏感词库',
  customized: '自定义敏感词库',
};

const SUBJECT_BY_SCOPE = {
  id: 'ID（昵称）',
  room: '名称',
  chat: '发言',
  comment: '内容',
  llm_query: '提问内容',
  llm_response: 'AI 回复',
  image: '上传图片',
};

const SEVERE_TYPE_LABELS = {
  political: '涉政 / 暴恐',
  porn: '涉黄 / 色情低俗',
  drug: '涉毒',
  gamble: '涉赌',
  contraband: '违禁 / 违法',
  harassment: '骚扰 / 辱骂攻击',
};

const SEVERE_PRIORITY = ['political', 'drug', 'porn', 'gamble', 'contraband', 'harassment'];

const LOCAL_CULT_WORD_RE = /邪教|法轮功|法lg|法轮大法|转法轮|全能神|东方闪电|门徒会|呼喊派|一贯道|统一教|奥姆真理教|圣战|吉哈德/i;

/**
 * 判断一次拦截是否属于「黄 / 赌 / 毒 / 涉政 / 色情 / 骚扰 / 暴恐违禁」高危红线：
 * - 过滤普通广告/引流/灌水/AI 回复护栏(llm_response)，确保后台告警聚焦高危违规与骚扰核查
 */
function classifySevereViolation({ labels = [], localCategory = '', localWord = '', scope = '' } = {}) {
  if (scope === 'llm_response') return null;
  const hitTypes = new Set();
  const cat = String(localCategory || '').trim().toLowerCase();
  if (cat === 'leader' || cat === 'history' || cat === 'event') {
    hitTypes.add('political');
  } else if (cat === 'religion' && LOCAL_CULT_WORD_RE.test(String(localWord || ''))) {
    hitTypes.add('political');
  } else if (cat === 'insult') {
    hitTypes.add('harassment');
  }
  const arr = Array.isArray(labels) ? labels : String(labels || '').split(',');
  for (const raw of arr) {
    const k = String(raw || '').trim().toLowerCase();
    if (!k) continue;
    if (/political|politics|terror|violent|violence|cult|subversion|separatism|reactionary|extremism|bloody/.test(k)) {
      hitTypes.add('political');
    } else if (/drug|narcotic/.test(k)) {
      hitTypes.add('drug');
    } else if (/gambl/.test(k)) {
      hitTypes.add('gamble');
    } else if (/porn|sexual|sexy|erotic|lewd|nudity|obscene|adult|vulgar|minor_protection/.test(k)) {
      hitTypes.add('porn');
    } else if (/contraband|weapon|gun|explosive|illegal|self_harm/.test(k)) {
      hitTypes.add('contraband');
    } else if (/harass|cyberbully|abusive|abuse|insult|profanity|hate_speech|discrimination|threat|stalk/.test(k)) {
      hitTypes.add('harassment');
    }
  }
  if (!hitTypes.size) return null;
  const primary = SEVERE_PRIORITY.find((t) => hitTypes.has(t)) || [...hitTypes][0];
  const ordered = SEVERE_PRIORITY.filter((t) => hitTypes.has(t));
  return {
    type: primary,
    types: ordered,
    label: ordered.map((t) => SEVERE_TYPE_LABELS[t] || t).join(' / '),
  };
}

function percentEncode(str) {
  return encodeURIComponent(String(str)).replace(
    /[!'()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function hmacSha256Hex(secret, data) {
  return crypto.createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

function todayKey(ts = Date.now()) {
  // 使用东八区自然日，便于与校园本地工作台口径一致
  const d = new Date(ts + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function mapLabelToZh(label, description = '') {
  const raw = String(label || '').trim();
  const key = raw.toLowerCase();
  if (LABEL_MAP[key]) return LABEL_MAP[key];
  for (const [k, v] of Object.entries(LABEL_MAP)) {
    if (key.includes(k)) return v;
  }
  const desc = String(description || '').trim();
  if (desc && /[\u4e00-\u9fa5]/.test(desc)) return desc.slice(0, 28);
  return raw ? `合规风险（${raw.slice(0, 24)}）` : '不合规内容';
}

function normalizeEndpoint(raw) {
  const s = String(raw || '').trim() || DEFAULT_ENDPOINT;
  if (/^https?:\/\//i.test(s)) {
    const u = new URL(s);
    return {
      protocol: u.protocol,
      host: u.host,
      origin: `${u.protocol}//${u.host}`,
    };
  }
  const host = s.replace(/^\/+|\/+$/g, '');
  return {
    protocol: 'https:',
    host,
    origin: `https://${host}`,
  };
}

/**
 * 构造阿里云 OpenAPI V3 (ACS3-HMAC-SHA256) 请求头与表单体
 * 独立导出方便单测直接校验签名规范。
 */
function buildSignedRequest({
  accessKeyId,
  accessKeySecret,
  securityToken = '',
  endpoint = DEFAULT_ENDPOINT,
  action = API_ACTION,
  version = API_VERSION,
  service,
  serviceParameters,
  dateIso,
  nonce,
}) {
  const ep = normalizeEndpoint(endpoint);
  const hasBody = Boolean(service);
  const paramsJson = typeof serviceParameters === 'string'
    ? serviceParameters
    : JSON.stringify(serviceParameters || {});
  const bodyStr = hasBody
    ? `Service=${percentEncode(service)}&ServiceParameters=${percentEncode(paramsJson)}`
    : '';
  const bodyHash = sha256Hex(bodyStr);
  const utcDate = dateIso || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const sigNonce = nonce || crypto.randomBytes(16).toString('hex');

  const signHeaderPairs = [
    ...(hasBody ? [['content-type', 'application/x-www-form-urlencoded']] : []),
    ['host', ep.host],
    ['x-acs-action', action],
    ['x-acs-content-sha256', bodyHash],
    ['x-acs-date', utcDate],
    ['x-acs-signature-nonce', sigNonce],
    ['x-acs-version', version],
  ];
  if (securityToken) {
    signHeaderPairs.push(['x-acs-security-token', String(securityToken).trim()]);
  }
  signHeaderPairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const canonicalHeaders = signHeaderPairs.map(([k, v]) => `${k}:${v.trim()}\n`).join('');
  const signedHeaders = signHeaderPairs.map(([k]) => k).join(';');
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    bodyHash,
  ].join('\n');

  const stringToSign = `${SIGN_ALGO}\n${sha256Hex(canonicalRequest)}`;
  const signature = hmacSha256Hex(accessKeySecret, stringToSign);
  const authorization = `${SIGN_ALGO} Credential=${accessKeyId},SignedHeaders=${signedHeaders},Signature=${signature}`;

  const headers = {
    Accept: 'application/json',
    ...(hasBody ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    Host: ep.host,
    'x-acs-action': action,
    'x-acs-version': version,
    'x-acs-date': utcDate,
    'x-acs-signature-nonce': sigNonce,
    'x-acs-content-sha256': bodyHash,
    Authorization: authorization,
  };
  if (securityToken) headers['x-acs-security-token'] = String(securityToken).trim();

  return {
    url: `${ep.origin}/`,
    method: 'POST',
    headers,
    body: bodyStr,
    canonicalRequest,
    stringToSign,
    signature,
    signedHeaders,
  };
}

function parseAliyunResponse(jsonBody) {
  const code = Number(jsonBody?.Code ?? jsonBody?.code ?? 0);
  const requestId = String(jsonBody?.RequestId || jsonBody?.requestId || '');
  const message = String(jsonBody?.Message || jsonBody?.message || '');
  if (code !== 200) {
    return {
      ok: false,
      requestId,
      apiCode: String(jsonBody?.Code || jsonBody?.code || 'ERR'),
      errorMsg: message || '阿里云返回非 200 状态',
    };
  }
  const data = jsonBody?.Data || jsonBody?.data || {};
  const rawRisk = String(data.RiskLevel || data.riskLevel || 'none').trim().toLowerCase();
  const riskLevel = ['high', 'medium', 'low', 'none'].includes(rawRisk) ? rawRisk : 'none';
  const rawResults = Array.isArray(data.Result || data.result) ? (data.Result || data.result) : [];
  const rawAdvice = Array.isArray(data.Advice || data.advice) ? (data.Advice || data.advice) : [];

  const labels = [];
  const zhReasons = [];
  let maxConfidence = 0;
  for (const item of rawResults) {
    if (!item || typeof item !== 'object') continue;
    const lbl = String(item.Label || item.label || '').trim();
    const desc = String(item.Description || item.description || '').trim();
    const conf = Number(item.Confidence ?? item.confidence ?? 0);
    if (Number.isFinite(conf) && conf > maxConfidence) maxConfidence = conf;
    if (lbl && lbl.toLowerCase() !== 'nonlabel' && lbl.toLowerCase() !== 'normal') {
      labels.push(lbl);
      const zh = mapLabelToZh(lbl, desc);
      if (zh && !zhReasons.includes(zh)) zhReasons.push(zh);
    }
    const customHits = Array.isArray(item.CustomizedHit || item.customizedHit) ? (item.CustomizedHit || item.customizedHit) : [];
    if (customHits.length && !labels.includes('custom_lib')) {
      labels.push('custom_lib');
      if (!zhReasons.includes('自定义敏感词库')) zhReasons.push('自定义敏感词库');
    }
  }
  let advice = '';
  for (const a of rawAdvice) {
    const ans = String(a?.Answer || a?.answer || '').trim();
    if (ans) { advice = ans; break; }
  }

  return {
    ok: true,
    requestId,
    riskLevel,
    labels,
    labelText: zhReasons.slice(0, 2).join('、') || (riskLevel === 'none' ? '' : '不合规内容'),
    confidence: Math.round(maxConfidence * 100) / 100,
    advice,
    rawResults,
  };
}

function createAliyunModeration({ db = null, contentFilter = null, fetchImpl = null } = {}) {
  const readCfg = () => {
    const accessKeyId = String(process.env.ALIYUN_GREEN_ACCESS_KEY_ID || process.env.ALIBABA_CLOUD_ACCESS_KEY_ID || '').trim();
    const accessKeySecret = String(process.env.ALIYUN_GREEN_ACCESS_KEY_SECRET || process.env.ALIBABA_CLOUD_ACCESS_KEY_SECRET || '').trim();
    const securityToken = String(process.env.ALIYUN_GREEN_SECURITY_TOKEN || process.env.ALIBABA_CLOUD_SECURITY_TOKEN || '').trim();
    const configured = Boolean(accessKeyId && accessKeySecret);
    const enabled = configured && process.env.ALIYUN_GREEN_ENABLED !== '0';
    const endpoint = String(process.env.ALIYUN_GREEN_ENDPOINT || DEFAULT_ENDPOINT).trim() || DEFAULT_ENDPOINT;
    const timeoutMs = Math.max(800, Math.min(10000, Number(process.env.ALIYUN_GREEN_TIMEOUT_MS) || 2500));
    const failMode = String(process.env.ALIYUN_GREEN_FAIL_MODE || 'open').trim().toLowerCase() === 'closed' ? 'closed' : 'open';
    const blockMedium = process.env.ALIYUN_GREEN_BLOCK_MEDIUM !== '0';
    const autoApproveRename = process.env.ALIYUN_GREEN_AUTO_APPROVE_RENAME !== '0';
    const cacheTtlMs = Math.max(0, Math.min(86400000, Number(process.env.ALIYUN_GREEN_CACHE_TTL_MS ?? 1800000)));
    const services = {
      id: String(process.env.ALIYUN_GREEN_SVC_ID || 'nickname_detection_pro').trim(),
      room: String(process.env.ALIYUN_GREEN_SVC_ROOM || 'nickname_detection_pro').trim(),
      chat: String(process.env.ALIYUN_GREEN_SVC_CHAT || 'chat_detection_pro').trim(),
      comment: String(process.env.ALIYUN_GREEN_SVC_COMMENT || 'comment_detection_pro').trim(),
      llm_query: String(process.env.ALIYUN_GREEN_SVC_LLM_QUERY || 'llm_query_moderation').trim(),
      llm_response: String(process.env.ALIYUN_GREEN_SVC_LLM_RESPONSE || 'llm_response_moderation').trim(),
      image: String(process.env.ALIYUN_GREEN_SVC_IMAGE || 'profilePhotoCheck').trim(),
    };
    return {
      accessKeyId,
      accessKeySecret,
      securityToken,
      configured,
      enabled,
      endpoint,
      timeoutMs,
      failMode,
      blockMedium,
      autoApproveRename,
      cacheTtlMs,
      services,
    };
  };

  // SQLite 日志与每日统计表（静默兜底，无 db 时也能纯内存运行）
  let Q = null;
  if (db) {
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS aliyun_mod_logs(
          id INTEGER PRIMARY KEY,
          ts INTEGER NOT NULL,
          scope TEXT NOT NULL,
          service TEXT NOT NULL,
          risk_level TEXT NOT NULL,
          blocked INTEGER NOT NULL DEFAULT 0,
          labels TEXT NOT NULL DEFAULT '',
          snippet TEXT NOT NULL DEFAULT '',
          user_id INTEGER NOT NULL DEFAULT 0,
          user_name TEXT NOT NULL DEFAULT '',
          latency_ms INTEGER NOT NULL DEFAULT 0,
          request_id TEXT NOT NULL DEFAULT '',
          error_msg TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS aliyun_mod_logs_ts ON aliyun_mod_logs(ts DESC);
        CREATE TABLE IF NOT EXISTS aliyun_mod_daily(
          day TEXT PRIMARY KEY,
          total_calls INTEGER NOT NULL DEFAULT 0,
          cache_hits INTEGER NOT NULL DEFAULT 0,
          blocked_high INTEGER NOT NULL DEFAULT 0,
          blocked_medium INTEGER NOT NULL DEFAULT 0,
          degraded_errors INTEGER NOT NULL DEFAULT 0,
          total_latency_ms INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS aliyun_mod_alerts(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          severity_type TEXT NOT NULL,
          severity_label TEXT NOT NULL,
          source TEXT NOT NULL,
          scope TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT '',
          service TEXT NOT NULL DEFAULT '',
          risk_level TEXT NOT NULL DEFAULT 'high',
          labels TEXT NOT NULL DEFAULT '',
          label_text TEXT NOT NULL DEFAULT '',
          snippet TEXT NOT NULL DEFAULT '',
          user_id INTEGER NOT NULL DEFAULT 0,
          user_name TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          handled_by TEXT NOT NULL DEFAULT '',
          handled_at INTEGER NOT NULL DEFAULT 0,
          note TEXT NOT NULL DEFAULT '',
          request_id TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS aliyun_mod_alerts_status ON aliyun_mod_alerts(status, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_alerts_user ON aliyun_mod_alerts(user_id, ts DESC);

        CREATE TABLE IF NOT EXISTS aliyun_mod_whitelist(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL,
          hash TEXT NOT NULL,
          scope TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL DEFAULT '',
          preview TEXT NOT NULL DEFAULT '',
          approved_by TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          created INTEGER NOT NULL,
          UNIQUE(kind, hash)
        );
        CREATE INDEX IF NOT EXISTS aliyun_mod_wl_created ON aliyun_mod_whitelist(created DESC);

        CREATE TABLE IF NOT EXISTS aliyun_mod_appeals(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          user_id INTEGER NOT NULL DEFAULT 0,
          user_name TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'general',
          subject TEXT NOT NULL DEFAULT '',
          risk_source TEXT NOT NULL DEFAULT 'aliyun',
          risk_label TEXT NOT NULL DEFAULT '',
          error_msg TEXT NOT NULL DEFAULT '',
          user_reason TEXT NOT NULL DEFAULT '',
          primary_hash TEXT NOT NULL DEFAULT '',
          items_json TEXT NOT NULL DEFAULT '[]',
          apply_json TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          handled_by TEXT NOT NULL DEFAULT '',
          handled_at INTEGER NOT NULL DEFAULT 0,
          admin_note TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS aliyun_mod_appeals_status ON aliyun_mod_appeals(status, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_appeals_user ON aliyun_mod_appeals(user_id, ts DESC);

        CREATE TABLE IF NOT EXISTS aliyun_mod_offenses(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          scope TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT 'aliyun',
          risk_level TEXT NOT NULL DEFAULT 'high',
          severity_type TEXT NOT NULL DEFAULT '',
          severity_label TEXT NOT NULL DEFAULT '',
          labels TEXT NOT NULL DEFAULT '',
          label_text TEXT NOT NULL DEFAULT '',
          snippet TEXT NOT NULL DEFAULT '',
          user_id INTEGER NOT NULL DEFAULT 0,
          user_name TEXT NOT NULL DEFAULT '',
          account TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          ip TEXT NOT NULL DEFAULT '',
          alert_id INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS aliyun_mod_offenses_user ON aliyun_mod_offenses(user_id, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_offenses_ip ON aliyun_mod_offenses(ip, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_offenses_account ON aliyun_mod_offenses(account, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_offenses_email ON aliyun_mod_offenses(email, ts DESC);
        CREATE INDEX IF NOT EXISTS aliyun_mod_offenses_ts ON aliyun_mod_offenses(ts DESC);
      `);
      try {
        const alertCols = new Set(db.prepare('PRAGMA table_info(aliyun_mod_alerts)').all().map((c) => c.name));
        if (!alertCols.has('content_hash')) db.exec("ALTER TABLE aliyun_mod_alerts ADD COLUMN content_hash TEXT NOT NULL DEFAULT ''");
        if (!alertCols.has('media_data')) db.exec("ALTER TABLE aliyun_mod_alerts ADD COLUMN media_data TEXT NOT NULL DEFAULT ''");
        if (!alertCols.has('meta_json')) db.exec("ALTER TABLE aliyun_mod_alerts ADD COLUMN meta_json TEXT NOT NULL DEFAULT ''");
      } catch {}
      Q = {
        addLog: db.prepare(`INSERT INTO aliyun_mod_logs(ts, scope, service, risk_level, blocked, labels, snippet, user_id, user_name, latency_ms, request_id, error_msg)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
        trimLogs: db.prepare('DELETE FROM aliyun_mod_logs WHERE id NOT IN (SELECT id FROM aliyun_mod_logs ORDER BY id DESC LIMIT 300)'),
        recentLogs: db.prepare('SELECT id, ts, scope, service, risk_level, blocked, labels, snippet, user_id, user_name, latency_ms, request_id, error_msg FROM aliyun_mod_logs ORDER BY id DESC LIMIT ?'),
        recentBlockedLogs: db.prepare('SELECT id, ts, scope, service, risk_level, blocked, labels, snippet, user_id, user_name, request_id FROM aliyun_mod_logs WHERE blocked = 1 ORDER BY ts DESC, id DESC LIMIT ?'),
        addOffense: db.prepare(`INSERT INTO aliyun_mod_offenses(ts, scope, subject, source, risk_level, severity_type, severity_label, labels, label_text, snippet, user_id, user_name, account, email, ip, alert_id)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
        trimOffenses: db.prepare('DELETE FROM aliyun_mod_offenses WHERE id NOT IN (SELECT id FROM aliyun_mod_offenses ORDER BY id DESC LIMIT 3000)'),
        listOffenses: db.prepare(`SELECT id, ts, scope, subject, source, risk_level, severity_type, severity_label, labels, label_text, snippet, user_id, user_name, account, email, ip, alert_id
          FROM aliyun_mod_offenses ORDER BY ts DESC, id DESC LIMIT ?`),
        bumpDaily: db.prepare(`INSERT INTO aliyun_mod_daily(day, total_calls, cache_hits, blocked_high, blocked_medium, degraded_errors, total_latency_ms)
          VALUES(?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(day) DO UPDATE SET
            total_calls = total_calls + excluded.total_calls,
            cache_hits = cache_hits + excluded.cache_hits,
            blocked_high = blocked_high + excluded.blocked_high,
            blocked_medium = blocked_medium + excluded.blocked_medium,
            degraded_errors = degraded_errors + excluded.degraded_errors,
            total_latency_ms = total_latency_ms + excluded.total_latency_ms`),
        getDaily: db.prepare('SELECT * FROM aliyun_mod_daily WHERE day = ?'),
        recentDays: db.prepare('SELECT * FROM aliyun_mod_daily ORDER BY day DESC LIMIT 7'),
        addAlert: db.prepare(`INSERT INTO aliyun_mod_alerts(ts, severity_type, severity_label, source, scope, subject, service, risk_level, labels, label_text, snippet, user_id, user_name, status, request_id, content_hash, media_data, meta_json)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`),
        trimAlerts: db.prepare("DELETE FROM aliyun_mod_alerts WHERE status != 'pending' AND id NOT IN (SELECT id FROM aliyun_mod_alerts ORDER BY id DESC LIMIT 500)"),
        listAlerts: db.prepare(`SELECT id, ts, severity_type, severity_label, source, scope, subject, service, risk_level, labels, label_text, snippet, user_id, user_name, status, handled_by, handled_at, note, request_id, content_hash, media_data, meta_json
          FROM aliyun_mod_alerts
          ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, ts DESC
          LIMIT ?`),
        listAllAlertsForHistory: db.prepare(`SELECT id, ts, severity_type, severity_label, source, scope, subject, risk_level, labels, label_text, snippet, user_id, user_name, status, meta_json
          FROM aliyun_mod_alerts
          ORDER BY ts DESC, id DESC
          LIMIT ?`),
        getAlertById: db.prepare('SELECT * FROM aliyun_mod_alerts WHERE id = ?'),
        countPendingAlerts: db.prepare("SELECT COUNT(*) AS n FROM aliyun_mod_alerts WHERE status = 'pending'"),
        countUserAlerts: db.prepare('SELECT COUNT(*) AS n FROM aliyun_mod_alerts WHERE user_id = ?'),
        setAlertStatus: db.prepare('UPDATE aliyun_mod_alerts SET status = ?, handled_by = ?, handled_at = ?, note = ? WHERE id = ?'),
        markUserPendingAlerts: db.prepare("UPDATE aliyun_mod_alerts SET status = ?, handled_by = ?, handled_at = ?, note = ? WHERE user_id = ? AND status = 'pending'"),
        markUserPendingIdAlerts: db.prepare("UPDATE aliyun_mod_alerts SET status = ?, handled_by = ?, handled_at = ?, note = ? WHERE user_id = ? AND scope = 'id' AND status = 'pending'"),
        approveAlertsByHash: db.prepare("UPDATE aliyun_mod_alerts SET status = 'approved', handled_by = ?, handled_at = ?, note = ? WHERE content_hash = ? AND status IN ('pending', 'dismissed')"),
        listWhitelistAll: db.prepare('SELECT kind, hash FROM aliyun_mod_whitelist'),
        listWhitelist: db.prepare('SELECT id, kind, hash, scope, subject, preview, approved_by, note, created FROM aliyun_mod_whitelist ORDER BY created DESC, id DESC LIMIT ?'),
        getWhitelistById: db.prepare('SELECT * FROM aliyun_mod_whitelist WHERE id = ?'),
        upsertWhitelist: db.prepare(`INSERT INTO aliyun_mod_whitelist(kind, hash, scope, subject, preview, approved_by, note, created)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(kind, hash) DO UPDATE SET
            scope = CASE WHEN excluded.scope != '' THEN excluded.scope ELSE aliyun_mod_whitelist.scope END,
            subject = CASE WHEN excluded.subject != '' THEN excluded.subject ELSE aliyun_mod_whitelist.subject END,
            preview = CASE WHEN excluded.preview != '' THEN excluded.preview ELSE aliyun_mod_whitelist.preview END,
            approved_by = excluded.approved_by,
            note = excluded.note,
            created = excluded.created`),
        delWhitelist: db.prepare('DELETE FROM aliyun_mod_whitelist WHERE id = ?'),
        addAppeal: db.prepare(`INSERT INTO aliyun_mod_appeals(ts, user_id, user_name, category, subject, risk_source, risk_label, error_msg, user_reason, primary_hash, items_json, apply_json, status)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`),
        listAppeals: db.prepare(`SELECT id, ts, user_id, user_name, category, subject, risk_source, risk_label, error_msg, user_reason, primary_hash, items_json, apply_json, status, handled_by, handled_at, admin_note
          FROM aliyun_mod_appeals
          ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, ts DESC
          LIMIT ?`),
        listUserAppeals: db.prepare('SELECT id, ts, category, subject, risk_label, error_msg, user_reason, status, handled_by, handled_at, admin_note FROM aliyun_mod_appeals WHERE user_id = ? ORDER BY ts DESC LIMIT ?'),
        getAppealById: db.prepare('SELECT * FROM aliyun_mod_appeals WHERE id = ?'),
        findPendingAppealByHash: db.prepare("SELECT id FROM aliyun_mod_appeals WHERE user_id = ? AND primary_hash = ? AND status = 'pending' LIMIT 1"),
        countPendingAppeals: db.prepare("SELECT COUNT(*) AS n FROM aliyun_mod_appeals WHERE status = 'pending'"),
        setAppealStatus: db.prepare('UPDATE aliyun_mod_appeals SET status = ?, handled_by = ?, handled_at = ?, admin_note = ? WHERE id = ?'),
      };
    } catch (err) {
      console.warn('[aliyun-moderation] sqlite init skipped:', err.message);
      Q = null;
    }
  }

  // 内存 LRU 缓存（按 service + normalized text 缓存 none / high 确定结果，降成本降延时）
  const CACHE_MAX = 4000;
  const cache = new Map();
  const whitelistSet = new Set(); // `${kind}:${hash}`
  const MAX_STORED_MEDIA_BYTES = 180 * 1024;
  function hashTextContent(rawText) {
    const norm = String(rawText == null ? '' : rawText).replace(/\s+/g, ' ').trim().toLowerCase();
    if (!norm) return '';
    return crypto.createHash('sha256').update(norm, 'utf8').digest('hex');
  }
  function hashImageDataUrl(dataUrl) {
    const raw = String(dataUrl || '').trim();
    const mm = /^data:(image\/(png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!mm) return { ok: false, hash: '', contentType: '', ext: '', buf: null, bytes: 0 };
    const contentType = mm[1] === 'image/jpg' ? 'image/jpeg' : mm[1];
    const ext = mm[2] === 'jpeg' || mm[2] === 'jpg' ? 'jpg' : mm[2];
    const buf = Buffer.from(mm[3], 'base64');
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    return { ok: true, hash, contentType, ext, buf, bytes: buf.length, raw };
  }
  function reloadWhitelistSet() {
    whitelistSet.clear();
    if (!Q) return;
    try {
      for (const r of Q.listWhitelistAll.all()) {
        if (r && r.kind && r.hash) whitelistSet.add(`${r.kind}:${r.hash}`);
      }
    } catch {}
  }
  reloadWhitelistSet();
  function isWhitelisted(kind, hash) {
    if (!kind || !hash) return false;
    return whitelistSet.has(`${kind}:${hash}`);
  }
  function isTextWhitelisted(rawText) {
    const h = hashTextContent(rawText);
    return h ? whitelistSet.has(`text:${h}`) : false;
  }
  function isImageWhitelisted(dataUrl) {
    const info = hashImageDataUrl(dataUrl);
    return info.ok && whitelistSet.has(`image:${info.hash}`);
  }
  function addWhitelistEntry({ kind = 'text', hash = '', scope = '', subject = '', preview = '', approvedBy = '管理员', note = '' } = {}) {
    const k = kind === 'image' ? 'image' : 'text';
    const h = String(hash || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(h)) return { ok: false, error: '内容指纹无效' };
    const prevStr = k === 'image'
      ? (String(preview || '').startsWith('data:image/') && Buffer.byteLength(String(preview || ''), 'utf8') <= MAX_STORED_MEDIA_BYTES ? String(preview) : '')
      : String(preview || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const now = Date.now();
    if (Q) {
      try {
        Q.upsertWhitelist.run(
          k,
          h,
          String(scope || '').slice(0, 24),
          String(subject || '').slice(0, 40),
          prevStr,
          String(approvedBy || '管理员').slice(0, 32),
          String(note || '').slice(0, 120),
          now
        );
      } catch (e) {
        return { ok: false, error: e?.message || '写入白名单失败' };
      }
    }
    whitelistSet.add(`${k}:${h}`);
    cache.clear();
    return { ok: true, kind: k, hash: h };
  }
  function listWhitelist(limit = 100) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(300, Number(limit) || 100));
    try { return Q.listWhitelist.all(n); } catch { return []; }
  }
  function deleteWhitelistEntry(id) {
    if (!Q) return { ok: false, error: '数据库未就绪' };
    const wid = Number(id);
    if (!Number.isInteger(wid) || wid <= 0) return { ok: false, error: '参数无效' };
    const row = Q.getWhitelistById.get(wid);
    if (!row) return { ok: false, code: 404, error: '白名单记录不存在' };
    Q.delWhitelist.run(wid);
    whitelistSet.delete(`${row.kind}:${row.hash}`);
    cache.clear();
    return { ok: true, id: wid, kind: row.kind, hash: row.hash };
  }
  function createAppeal({
    userId = 0,
    userName = '',
    category = 'general',
    subject = '',
    riskSource = 'aliyun',
    riskLabel = '',
    errorMsg = '',
    userReason = '',
    items = [],
    applyAction = null,
  } = {}) {
    if (!Q) return { ok: false, error: '审核队列未就绪' };
    const uid = Number(userId || 0);
    const safeItems = (Array.isArray(items) ? items : []).slice(0, 6).map((it) => {
      const kind = it.kind === 'image' ? 'image' : 'text';
      const mediaData = kind === 'image' && typeof it.mediaData === 'string' && it.mediaData.startsWith('data:image/') && Buffer.byteLength(it.mediaData, 'utf8') <= MAX_STORED_MEDIA_BYTES
        ? it.mediaData
        : '';
      const hash = it.hash || (kind === 'image' ? hashImageDataUrl(mediaData).hash : hashTextContent(it.text || ''));
      return {
        kind,
        field: String(it.field || '').slice(0, 32),
        label: String(it.label || subject || '内容').slice(0, 40),
        hash: String(hash || '').slice(0, 64),
        text: kind === 'text' ? String(it.text || '').slice(0, 600) : '',
        mediaData,
      };
    }).filter((it) => it.hash);
    if (!safeItems.length) return { ok: false, error: '缺少可复核的内容指纹' };
    const primaryHash = safeItems[0].hash;
    if (uid > 0) {
      const dup = Q.findPendingAppealByHash.get(uid, primaryHash);
      if (dup && dup.id) {
        return { ok: true, id: Number(dup.id), duplicate: true };
      }
    }
    const now = Date.now();
    const ins = Q.addAppeal.run(
      now,
      uid,
      String(userName || '').slice(0, 32),
      String(category || 'general').slice(0, 32),
      String(subject || '内容').slice(0, 40),
      String(riskSource || 'aliyun').slice(0, 24),
      String(riskLabel || '').slice(0, 80),
      String(errorMsg || '').slice(0, 180),
      String(userReason || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      primaryHash,
      JSON.stringify(safeItems),
      applyAction ? JSON.stringify(applyAction) : ''
    );
    return { ok: true, id: Number(ins.lastInsertRowid || 0), duplicate: false };
  }
  function listAppeals(limit = 120) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(300, Number(limit) || 120));
    try { return Q.listAppeals.all(n); } catch { return []; }
  }
  function listUserAppeals(userId, limit = 30) {
    if (!Q) return [];
    const uid = Number(userId || 0);
    if (!uid) return [];
    try { return Q.listUserAppeals.all(uid, Math.max(1, Math.min(100, Number(limit) || 30))); } catch { return []; }
  }
  function getAppealById(id) {
    if (!Q) return null;
    const aid = Number(id);
    if (!Number.isInteger(aid) || aid <= 0) return null;
    try { return Q.getAppealById.get(aid) || null; } catch { return null; }
  }
  function countPendingAppeals() {
    if (!Q) return 0;
    try { return Number(Q.countPendingAppeals.get()?.n || 0); } catch { return 0; }
  }
  function setAppealStatus(id, status, handledBy = '', adminNote = '') {
    if (!Q) return false;
    const aid = Number(id);
    if (!Number.isInteger(aid) || aid <= 0) return false;
    const st = ['pending', 'approved', 'rejected'].includes(status) ? status : 'rejected';
    try {
      return Q.setAppealStatus.run(st, String(handledBy || '').slice(0, 32), Date.now(), String(adminNote || '').slice(0, 140), aid).changes > 0;
    } catch { return false; }
  }
  function approveAlertsByHash(hash, handledBy = '管理员', note = '管理员人工通过') {
    if (!Q || !hash) return 0;
    try {
      return Q.approveAlertsByHash.run(String(handledBy || '管理员').slice(0, 32), Date.now(), String(note || '').slice(0, 120), String(hash)).changes;
    } catch { return 0; }
  }
  let uploadTokenCache = null; // { data, expMs }
  let logInsertCount = 0;
  let alertInsertCount = 0;
  let alertListener = null;

  // 熔断状态：连续失败 >=5 次进入 30s 熔断冷却，避免云端抖动拖垮联机聊天
  const CIRCUIT_THRESHOLD = 5;
  const CIRCUIT_COOLDOWN_MS = 30 * 1000;
  let consecutiveErrors = 0;
  let circuitOpenUntil = 0;
  let lastErrorText = '';
  let lastErrorAt = 0;
  let lastSuccessAt = 0;
  let circuitListener = null;
  function emitCircuitOpen(errMsg, service) {
    if (typeof circuitListener === 'function') {
      try {
        circuitListener({ consecutiveErrors, errorMsg: String(errMsg || '').slice(0, 160), service: String(service || ''), cooldownSec: Math.round(CIRCUIT_COOLDOWN_MS / 1000) });
      } catch {}
    }
  }

  const memStats = {
    calls: 0,
    cacheHits: 0,
    blocked: 0,
    errors: 0,
  };

  function cacheGet(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.exp <= Date.now()) {
      cache.delete(key);
      return null;
    }
    // 刷新 LRU 顺序
    cache.delete(key);
    cache.set(key, entry);
    return entry.val;
  }

  function cacheSet(key, val, ttlMs) {
    if (!ttlMs || ttlMs <= 0) return;
    if (cache.has(key)) cache.delete(key);
    cache.set(key, { val, exp: Date.now() + ttlMs });
    while (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      cache.delete(oldest);
    }
  }

  function recordDaily({ calls = 0, cacheHits = 0, blockedHigh = 0, blockedMedium = 0, errors = 0, latencyMs = 0 }) {
    memStats.calls += calls;
    memStats.cacheHits += cacheHits;
    memStats.blocked += blockedHigh + blockedMedium;
    memStats.errors += errors;
    if (!Q) return;
    try {
      Q.bumpDaily.run(todayKey(), calls, cacheHits, blockedHigh, blockedMedium, errors, Math.max(0, Math.round(latencyMs)));
    } catch {}
  }

  function recordLog({ scope, service, riskLevel, blocked, labels, text, userId, userName, latencyMs, requestId, errorMsg }) {
    if (!Q) return;
    try {
      const snippet = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      Q.addLog.run(
        Date.now(),
        String(scope || ''),
        String(service || ''),
        String(riskLevel || ''),
        blocked ? 1 : 0,
        Array.isArray(labels) ? labels.join(',') : String(labels || ''),
        snippet,
        Number(userId || 0),
        String(userName || '').slice(0, 32),
        Math.max(0, Math.round(latencyMs || 0)),
        String(requestId || '').slice(0, 64),
        String(errorMsg || '').slice(0, 160)
      );
      if (++logInsertCount % 40 === 0) {
        Q.trimLogs.run();
      }
    } catch {}
  }

  let offenseInsertCount = 0;
  function normalizeOffenseIp(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    return s.replace(/^::ffff:/i, '').slice(0, 64);
  }
  function recordOffense({
    ts = Date.now(),
    scope = 'chat',
    subject = '',
    source = 'aliyun',
    riskLevel = 'high',
    severityType = '',
    severityLabel = '',
    labels = [],
    labelText = '',
    text = '',
    userId = 0,
    userName = '',
    account = '',
    email = '',
    ip = '',
    meta = null,
    alertId = 0,
    isAdminTest = false,
  } = {}) {
    if (!Q || isAdminTest) return 0;
    try {
      const m = meta && typeof meta === 'object' ? meta : {};
      const snippet = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!snippet) return 0;
      const labelStr = Array.isArray(labels) ? labels.filter(Boolean).join(',') : String(labels || '');
      const subj = String(subject || SUBJECT_BY_SCOPE[scope] || '内容').slice(0, 32);
      const acc = String(account || m.attemptAccount || m.account || '').trim().toLowerCase().slice(0, 40);
      const em = String(email || m.attemptEmail || m.email || '').trim().toLowerCase().slice(0, 100);
      const ipStr = normalizeOffenseIp(ip || m.ip || '');
      const ins = Q.addOffense.run(
        Number(ts) || Date.now(),
        String(scope || 'chat').slice(0, 24),
        subj,
        String(source || 'aliyun').slice(0, 24),
        String(riskLevel || 'high').slice(0, 16),
        String(severityType || '').slice(0, 24),
        String(severityLabel || '').slice(0, 48),
        labelStr.slice(0, 120),
        String(labelText || severityLabel || '').slice(0, 80),
        snippet,
        Number(userId || 0),
        String(userName || '').trim().slice(0, 32),
        acc,
        em,
        ipStr,
        Number(alertId || 0)
      );
      if (++offenseInsertCount % 50 === 0) {
        Q.trimOffenses.run();
      }
      return Number(ins.lastInsertRowid || 0);
    } catch {
      return 0;
    }
  }

  function maybeRecordSevereAlert({
    scope = 'chat',
    subject = '',
    service = '',
    source = 'aliyun',
    riskLevel = 'high',
    labels = [],
    labelText = '',
    localCategory = '',
    localWord = '',
    text = '',
    userId = 0,
    userName = '',
    requestId = '',
    contentHash = '',
    mediaData = '',
    meta = null,
    isAdminTest = false,
  }) {
    if (isAdminTest) return null;
    const sev = classifySevereViolation({ labels, localCategory, localWord, scope });
    if (!sev) return null;
    const now = Date.now();
    const uid = Number(userId || 0);
    const uname = String(userName || '').trim().slice(0, 32);
    const snippet = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const labelStr = Array.isArray(labels) ? labels.filter(Boolean).join(',') : String(labels || '');
    const subj = String(subject || SUBJECT_BY_SCOPE[scope] || '内容').slice(0, 32);
    const cHash = String(contentHash || (scope !== 'image' ? hashTextContent(text) : '') || '').slice(0, 64);
    const safeMedia = (scope === 'image' && typeof mediaData === 'string' && mediaData.startsWith('data:image/') && Buffer.byteLength(mediaData, 'utf8') <= MAX_STORED_MEDIA_BYTES)
      ? mediaData
      : '';
    const metaStr = meta && typeof meta === 'object' ? JSON.stringify(meta).slice(0, 400) : '';
    let alertId = 0;
    let userAlertCount = 1;
    if (Q) {
      try {
        const ins = Q.addAlert.run(
          now,
          sev.type,
          sev.label,
          String(source || 'aliyun').slice(0, 24),
          String(scope || 'chat').slice(0, 24),
          subj,
          String(service || '').slice(0, 40),
          String(riskLevel || 'high').slice(0, 16),
          labelStr.slice(0, 120),
          String(labelText || sev.label).slice(0, 80),
          snippet,
          uid,
          uname,
          String(requestId || '').slice(0, 64),
          cHash,
          safeMedia,
          metaStr
        );
        alertId = Number(ins.lastInsertRowid || 0);
        if (uid > 0) userAlertCount = Number(Q.countUserAlerts.get(uid)?.n || 1);
        if (++alertInsertCount % 25 === 0) Q.trimAlerts.run();
      } catch {}
    }
    const alertObj = {
      id: alertId,
      ts: now,
      severityType: sev.type,
      severityLabel: sev.label,
      source: String(source || 'aliyun'),
      scope: String(scope || 'chat'),
      subject: subj,
      service: String(service || ''),
      riskLevel: String(riskLevel || 'high'),
      labels: labelStr,
      labelText: String(labelText || sev.label),
      snippet,
      userId: uid,
      userName: uname,
      userAlertCount,
      requestId: String(requestId || ''),
      meta: meta && typeof meta === 'object' ? meta : null,
    };
    if (typeof alertListener === 'function') {
      try { alertListener(alertObj); } catch {}
    }
    return alertObj;
  }

  function reportLocalSevereHit(text, scope, localHit, opts = {}) {
    if (!localHit || opts.isAdminTest) return null;
    const subj = opts.subject || SUBJECT_BY_SCOPE[scope] || '内容';
    const alertObj = maybeRecordSevereAlert({
      scope,
      subject: subj,
      service: 'local_filter',
      source: 'local',
      riskLevel: 'high',
      labels: [localHit.category || 'local_word'],
      labelText: localHit.label || '敏感词',
      localCategory: localHit.category || '',
      localWord: localHit.word || '',
      text,
      userId: opts.userId,
      userName: opts.userName,
      meta: opts.meta || null,
      isAdminTest: opts.isAdminTest,
    });
    recordOffense({
      ts: alertObj?.ts || Date.now(),
      scope,
      subject: subj,
      source: 'local',
      riskLevel: 'high',
      severityType: alertObj?.severityType || '',
      severityLabel: alertObj?.severityLabel || '',
      labels: [localHit.category || 'local_word'],
      labelText: localHit.label || '敏感词',
      text,
      userId: opts.userId,
      userName: opts.userName,
      meta: opts.meta || null,
      alertId: alertObj?.id || 0,
      isAdminTest: opts.isAdminTest,
    });
    return alertObj;
  }

  function formatRejectMessage(scope, subject, labelText) {
    const subj = subject || SUBJECT_BY_SCOPE[scope] || '内容';
    const reason = labelText || '不合规内容';
    return `${subj}包含不允许的敏感内容（${reason}），请修改后再试`;
  }

  function isOnlyIgnoredLabels(labels, ignoreLabels) {
    if (!Array.isArray(ignoreLabels) || !ignoreLabels.length) return false;
    if (!Array.isArray(labels) || !labels.length) return false;
    const ignoreSet = new Set(ignoreLabels.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
    if (!ignoreSet.size) return false;
    return labels.every((l) => ignoreSet.has(String(l || '').trim().toLowerCase()));
  }

  function mapLocalScope(scope) {
    if (scope === 'id') return 'id';
    if (scope === 'room') return 'room';
    return 'chat';
  }

  function maxLenForService(service) {
    if (service === 'llm_query_moderation') return 2000;
    if (service === 'llm_response_moderation') return 5000;
    return 600;
  }

  /**
   * 仅直接调用阿里云 TextModerationPlus（不含本地词库快筛），便于诊断与组合调用
   */
  async function callAliyunOnce(text, scope, opts = {}) {
    const cfg = readCfg();
    const sc = Object.prototype.hasOwnProperty.call(cfg.services, scope) ? scope : 'chat';
    const service = opts.service || cfg.services[sc] || 'chat_detection_pro';
    const maxLen = maxLenForService(service);
    const trimmed = String(text == null ? '' : text).trim();
    if (!trimmed) {
      return { ok: true, riskLevel: 'none', labels: [], labelText: '', confidence: 0, advice: '', requestId: '', latencyMs: 0, service, skipped: true };
    }
    if (!cfg.enabled) {
      return { ok: true, riskLevel: 'skipped', labels: [], labelText: '', confidence: 0, advice: '', requestId: '', latencyMs: 0, service, skipped: true };
    }

    const content = trimmed.slice(0, maxLen);
    const cacheKey = `${service}|${content}`;
    if (!opts.bypassCache && content.length <= 200 && cfg.cacheTtlMs > 0) {
      const hit = cacheGet(cacheKey);
      if (hit) {
        recordDaily({ cacheHits: 1 });
        return { ...hit, cached: true, latencyMs: 0 };
      }
    }

    const now = Date.now();
    if (!opts.bypassCircuit && circuitOpenUntil > now) {
      return {
        ok: false,
        circuitOpen: true,
        service,
        riskLevel: 'error',
        errorMsg: `阿里云审核熔断冷却中（剩余 ${Math.ceil((circuitOpenUntil - now) / 1000)}s）`,
        latencyMs: 0,
      };
    }

    const serviceParameters = {
      content,
    };
    if (opts.accountId) serviceParameters.accountId = String(opts.accountId).slice(0, 64);
    if (opts.dataId) serviceParameters.dataId = String(opts.dataId).slice(0, 64);

    const signed = buildSignedRequest({
      accessKeyId: cfg.accessKeyId,
      accessKeySecret: cfg.accessKeySecret,
      securityToken: cfg.securityToken,
      endpoint: cfg.endpoint,
      service,
      serviceParameters,
    });

    const t0 = Date.now();
    const doFetch = fetchImpl || globalThis.fetch;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || cfg.timeoutMs);
    let resp;
    try {
      resp = await doFetch(signed.url, {
        method: signed.method,
        headers: signed.headers,
        body: signed.body,
        signal: ctrl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const latencyMs = Date.now() - t0;
      const errMsg = err?.name === 'AbortError' ? `请求超时（>${opts.timeoutMs || cfg.timeoutMs}ms）` : (err?.message || '网络请求失败');
      consecutiveErrors++;
      lastErrorText = errMsg;
      lastErrorAt = Date.now();
      if (consecutiveErrors >= CIRCUIT_THRESHOLD) {
        circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        console.warn(`[aliyun-moderation] 连续失败 ${consecutiveErrors} 次，进入 30s 熔断冷却：${errMsg}`);
        emitCircuitOpen(errMsg, service);
      }
      recordDaily({ calls: 1, errors: 1, latencyMs });
      recordLog({ scope: sc, service, riskLevel: 'error', blocked: false, labels: ['network_error'], text: content, userId: opts.userId, userName: opts.userName, latencyMs, requestId: '', errorMsg: errMsg });
      return { ok: false, service, riskLevel: 'error', errorMsg: errMsg, latencyMs };
    }
    clearTimeout(timer);

    const latencyMs = Date.now() - t0;
    const bodyText = await resp.text().catch(() => '');
    let parsedJson = null;
    try { parsedJson = bodyText ? JSON.parse(bodyText) : null; } catch {}

    if (!resp.ok || !parsedJson) {
      const apiErr = parsedJson?.Message || parsedJson?.message || `HTTP ${resp.status}`;
      const apiCode = parsedJson?.Code || parsedJson?.code || `HTTP_${resp.status}`;
      const errMsg = `${apiCode}: ${apiErr}`.slice(0, 140);
      consecutiveErrors++;
      lastErrorText = errMsg;
      lastErrorAt = Date.now();
      if (consecutiveErrors >= CIRCUIT_THRESHOLD) {
        circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        console.warn(`[aliyun-moderation] 上游异常 ${consecutiveErrors} 次，进入 30s 熔断冷却：${errMsg}`);
        emitCircuitOpen(errMsg, service);
      }
      recordDaily({ calls: 1, errors: 1, latencyMs });
      recordLog({ scope: sc, service, riskLevel: 'error', blocked: false, labels: [String(apiCode)], text: content, userId: opts.userId, userName: opts.userName, latencyMs, requestId: String(parsedJson?.RequestId || ''), errorMsg: errMsg });
      return { ok: false, service, riskLevel: 'error', errorMsg: errMsg, requestId: String(parsedJson?.RequestId || ''), latencyMs };
    }

    const parsed = parseAliyunResponse(parsedJson);
    if (!parsed.ok) {
      const errMsg = `${parsed.apiCode}: ${parsed.errorMsg}`.slice(0, 140);
      consecutiveErrors++;
      lastErrorText = errMsg;
      lastErrorAt = Date.now();
      if (consecutiveErrors >= CIRCUIT_THRESHOLD) {
        circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        emitCircuitOpen(errMsg, service);
      }
      recordDaily({ calls: 1, errors: 1, latencyMs });
      recordLog({ scope: sc, service, riskLevel: 'error', blocked: false, labels: [parsed.apiCode], text: content, userId: opts.userId, userName: opts.userName, latencyMs, requestId: parsed.requestId, errorMsg: errMsg });
      return { ok: false, service, riskLevel: 'error', errorMsg: errMsg, requestId: parsed.requestId, latencyMs };
    }

    consecutiveErrors = 0;
    circuitOpenUntil = 0;
    lastSuccessAt = Date.now();

    const resultObj = {
      ok: true,
      service,
      riskLevel: parsed.riskLevel,
      labels: parsed.labels,
      labelText: parsed.labelText,
      confidence: parsed.confidence,
      advice: parsed.advice,
      requestId: parsed.requestId,
      latencyMs,
      cached: false,
    };

    const ignoredOnly = isOnlyIgnoredLabels(parsed.labels, opts.ignoreLabels);
    const blockedHigh = (!ignoredOnly && parsed.riskLevel === 'high') ? 1 : 0;
    const blockedMedium = (!ignoredOnly && parsed.riskLevel === 'medium' && cfg.blockMedium) ? 1 : 0;
    recordDaily({ calls: 1, blockedHigh, blockedMedium, latencyMs });

    if (!ignoredOnly && (parsed.riskLevel === 'high' || parsed.riskLevel === 'medium')) {
      recordLog({
        scope: sc,
        service,
        riskLevel: parsed.riskLevel,
        blocked: Boolean(blockedHigh || blockedMedium),
        labels: parsed.labels,
        text: content,
        userId: opts.userId,
        userName: opts.userName,
        latencyMs,
        requestId: parsed.requestId,
        errorMsg: '',
      });
    }

    // 仅缓存明确的 none 或 high，且长度 <= 200 的短文本，避免缓存污染与内存膨胀
    if (!opts.bypassCache && content.length <= 200 && (parsed.riskLevel === 'none' || parsed.riskLevel === 'high')) {
      cacheSet(cacheKey, resultObj, cfg.cacheTtlMs);
    }

    return resultObj;
  }

  /**
   * 统一审核入口：第一层本地 0ms 快筛 + 第二层阿里云 TextModerationPlus 实时云审
   * @param {string} rawText
   * @param {'id'|'room'|'chat'|'comment'|'llm_query'|'llm_response'} scope
   * @param {object} [opts] - { subject, userId, userName, accountId, blockMedium, skipLocal, bypassCache, bypassCircuit }
   */
  async function moderate(rawText, scope = 'chat', opts = {}) {
    const cfg = readCfg();
    const sc = Object.prototype.hasOwnProperty.call(cfg.services, scope) ? scope : 'chat';
    const service = opts.service || cfg.services[sc];
    const text = String(rawText == null ? '' : rawText).trim();
    const subject = opts.subject || SUBJECT_BY_SCOPE[sc] || '内容';

    if (!text) {
      return {
        ok: true,
        blocked: false,
        source: 'empty',
        scope: sc,
        service,
        riskLevel: 'none',
        labels: [],
        labelText: '',
        confidence: 0,
        advice: '',
        error: '',
        localHit: null,
        requestId: '',
        latencyMs: 0,
        cached: false,
        degraded: false,
        contentHash: '',
      };
    }

    const textHash = hashTextContent(text);
    // 第零层：管理员人工放行白名单（经人工复核确认无风险的内容 0ms 直接放行）
    if (!opts.bypassWhitelist && textHash && isWhitelisted('text', textHash)) {
      return {
        ok: true,
        blocked: false,
        source: 'admin_whitelist',
        scope: sc,
        service,
        riskLevel: 'none',
        labels: [],
        labelText: '',
        confidence: 0,
        advice: '',
        error: '',
        localHit: null,
        requestId: '',
        latencyMs: 0,
        cached: false,
        degraded: false,
        contentHash: textHash,
        whitelisted: true,
      };
    }

    // 第一层：本地 0ms 敏感词 + 谐音引擎快筛（拦下明确违规词与后台热增词，不耗阿里云费用）
    if (!opts.skipLocal && contentFilter && typeof contentFilter.check === 'function') {
      const localHit = contentFilter.check(text, mapLocalScope(sc));
      if (localHit) {
        reportLocalSevereHit(text, sc, localHit, { ...opts, subject });
        return {
          ok: false,
          blocked: true,
          source: 'local',
          scope: sc,
          service,
          riskLevel: 'high',
          labels: [localHit.category || 'local_word'],
          labelText: localHit.label || '敏感词',
          confidence: 100,
          advice: '',
          error: contentFilter.formatRejectMessage(localHit, subject),
          localHit,
          requestId: '',
          latencyMs: 0,
          cached: false,
          degraded: false,
          contentHash: textHash,
        };
      }
    }

    // 若未配置或显式关闭阿里云云审，则本地通过即放行
    if (!cfg.enabled) {
      return {
        ok: true,
        blocked: false,
        source: 'pass_local_only',
        scope: sc,
        service,
        riskLevel: 'skipped',
        labels: [],
        labelText: '',
        confidence: 0,
        advice: '',
        error: '',
        localHit: null,
        requestId: '',
        latencyMs: 0,
        cached: false,
        degraded: false,
      };
    }

    // 第二层：调用阿里云内容安全 2.0 / AI 安全护栏
    const cloud = await callAliyunOnce(text, sc, opts);
    if (!cloud.ok) {
      const strict = (opts.failMode || cfg.failMode) === 'closed';
      if (strict) {
        return {
          ok: false,
          blocked: true,
          source: 'aliyun_fail_closed',
          scope: sc,
          service,
          riskLevel: 'error',
          labels: ['cloud_unavailable'],
          labelText: '审核服务暂不可用',
          confidence: 0,
          advice: '',
          error: '内容安全审核服务暂时繁忙，请稍后再试',
          localHit: null,
          requestId: cloud.requestId || '',
          latencyMs: cloud.latencyMs || 0,
          cached: false,
          degraded: true,
          cloudError: cloud.errorMsg || '',
        };
      }
      return {
        ok: true,
        blocked: false,
        source: 'aliyun_fail_open',
        scope: sc,
        service,
        riskLevel: 'error',
        labels: [],
        labelText: '',
        confidence: 0,
        advice: '',
        error: '',
        localHit: null,
        requestId: cloud.requestId || '',
        latencyMs: cloud.latencyMs || 0,
        cached: false,
        degraded: true,
        cloudError: cloud.errorMsg || '',
      };
    }

    const ignoredOnly = isOnlyIgnoredLabels(cloud.labels, opts.ignoreLabels);
    const shouldBlockMedium = opts.blockMedium !== undefined ? Boolean(opts.blockMedium) : cfg.blockMedium;
    const isBlocked = !ignoredOnly && (cloud.riskLevel === 'high' || (shouldBlockMedium && cloud.riskLevel === 'medium'));

    if (isBlocked) {
      const alertObj = maybeRecordSevereAlert({
        scope: sc,
        subject,
        service,
        source: cloud.cached ? 'aliyun_cache' : 'aliyun',
        riskLevel: cloud.riskLevel,
        labels: cloud.labels || [],
        labelText: cloud.labelText || '',
        text,
        userId: opts.userId,
        userName: opts.userName,
        requestId: cloud.requestId || '',
        contentHash: textHash,
        meta: opts.meta || null,
        isAdminTest: opts.isAdminTest,
      });
      recordOffense({
        ts: alertObj?.ts || Date.now(),
        scope: sc,
        subject,
        source: cloud.cached ? 'aliyun_cache' : 'aliyun',
        riskLevel: cloud.riskLevel,
        severityType: alertObj?.severityType || '',
        severityLabel: alertObj?.severityLabel || '',
        labels: cloud.labels || [],
        labelText: cloud.labelText || '',
        text,
        userId: opts.userId,
        userName: opts.userName,
        meta: opts.meta || null,
        alertId: alertObj?.id || 0,
        isAdminTest: opts.isAdminTest,
      });
    }

    return {
      ok: !isBlocked,
      blocked: isBlocked,
      source: cloud.cached ? 'aliyun_cache' : 'aliyun',
      scope: sc,
      service,
      riskLevel: ignoredOnly ? 'none' : cloud.riskLevel,
      labels: ignoredOnly ? [] : (cloud.labels || []),
      labelText: ignoredOnly ? '' : (cloud.labelText || ''),
      confidence: ignoredOnly ? 0 : (cloud.confidence || 0),
      advice: cloud.advice || '',
      error: isBlocked ? formatRejectMessage(sc, subject, cloud.labelText) : '',
      localHit: null,
      requestId: cloud.requestId || '',
      latencyMs: cloud.latencyMs || 0,
      cached: Boolean(cloud.cached),
      degraded: false,
      contentHash: textHash,
    };
  }

  /**
   * 批量校验多个命名字段：fields = [{ subject, text, scope }]
   * 先跑完本地 0ms 拦截，再并发请求阿里云审核；遇到首个拦截即返回失败。
   */
  async function moderateFields(fields, opts = {}) {
    const list = (Array.isArray(fields) ? fields : [])
      .map((f) => ({
        subject: String(f.subject || '内容'),
        text: String(f.text == null ? '' : f.text).trim(),
        scope: f.scope || 'comment',
      }))
      .filter((f) => f.text.length > 0);
    if (!list.length) return { ok: true, blocked: false, failed: null, results: [] };

    // 第一层：先本地全量快筛（命中管理员白名单的字段自动放行），发现违规直接省掉云端调用
    if (!opts.skipLocal && contentFilter && typeof contentFilter.check === 'function') {
      for (const f of list) {
        const fh = hashTextContent(f.text);
        if (!opts.bypassWhitelist && fh && isWhitelisted('text', fh)) continue;
        const hit = contentFilter.check(f.text, mapLocalScope(f.scope));
        if (hit) {
          reportLocalSevereHit(f.text, f.scope, hit, { ...opts, subject: f.subject });
          const r = {
            ok: false,
            blocked: true,
            source: 'local',
            scope: f.scope,
            subject: f.subject,
            text: f.text,
            contentHash: fh,
            riskLevel: 'high',
            labels: [hit.category || 'local_word'],
            labelText: hit.label || '敏感词',
            error: contentFilter.formatRejectMessage(hit, f.subject),
            localHit: hit,
          };
          return { ok: false, blocked: true, failed: r, results: [r] };
        }
      }
    }

    const cfg = readCfg();
    if (!cfg.enabled) return { ok: true, blocked: false, failed: null, results: [] };

    // 第二层：并发过阿里云（跳过已跑过的本地词库）
    const results = await Promise.all(
      list.map(async (f) => {
        const r = await moderate(f.text, f.scope, { ...opts, subject: f.subject, skipLocal: true });
        return { ...r, subject: f.subject, text: f.text, contentHash: r.contentHash || hashTextContent(f.text) };
      })
    );
    const failed = results.find((r) => r.blocked) || null;
    return { ok: !failed, blocked: Boolean(failed), failed, results };
  }

  function getStatus() {
    const cfg = readCfg();
    const today = Q ? Q.getDaily.get(todayKey()) : null;
    const recentDays = Q ? Q.recentDays.all() : [];
    const recentLogs = Q ? Q.recentLogs.all(30) : [];
    const totalToday = Number(today?.total_calls || 0);
    const avgLatencyMs = totalToday > 0 ? Math.round(Number(today?.total_latency_ms || 0) / totalToday) : 0;
    return {
      configured: cfg.configured,
      enabled: cfg.enabled,
      endpoint: cfg.endpoint,
      isVpc: cfg.endpoint.includes('-vpc.'),
      failMode: cfg.failMode,
      blockMedium: cfg.blockMedium,
      autoApproveRename: cfg.autoApproveRename,
      timeoutMs: cfg.timeoutMs,
      cacheSize: cache.size,
      services: cfg.services,
      circuitOpen: circuitOpenUntil > Date.now(),
      circuitRemainSec: Math.max(0, Math.ceil((circuitOpenUntil - Date.now()) / 1000)),
      consecutiveErrors,
      lastErrorText,
      lastErrorAt,
      lastSuccessAt,
      today: {
        day: todayKey(),
        totalCalls: totalToday,
        cacheHits: Number(today?.cache_hits || 0),
        blockedHigh: Number(today?.blocked_high || 0),
        blockedMedium: Number(today?.blocked_medium || 0),
        degradedErrors: Number(today?.degraded_errors || 0),
        avgLatencyMs,
      },
      recentDays,
      recentLogs,
      pendingSevereAlerts: Q ? Number(Q.countPendingAlerts.get()?.n || 0) : 0,
      memStats: { ...memStats },
    };
  }

  function listSevereAlerts(limit = 120) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(300, Number(limit) || 120));
    try { return Q.listAlerts.all(n); } catch { return []; }
  }

  function listAllAlertsForHistory(limit = 600) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(1000, Number(limit) || 600));
    try { return Q.listAllAlertsForHistory.all(n); } catch { return []; }
  }

  function listOffenses(limit = 1000) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(3000, Number(limit) || 1000));
    try { return Q.listOffenses.all(n); } catch { return []; }
  }

  function listRecentBlockedLogs(limit = 300) {
    if (!Q) return [];
    const n = Math.max(1, Math.min(500, Number(limit) || 300));
    try { return Q.recentBlockedLogs.all(n); } catch { return []; }
  }

  function countPendingSevereAlerts() {
    if (!Q) return 0;
    try { return Number(Q.countPendingAlerts.get()?.n || 0); } catch { return 0; }
  }

  function getSevereAlertById(id) {
    if (!Q) return null;
    const aid = Number(id);
    if (!Number.isInteger(aid) || aid <= 0) return null;
    try { return Q.getAlertById.get(aid) || null; } catch { return null; }
  }

  function setSevereAlertStatus(id, status, handledBy = '', note = '') {
    if (!Q) return false;
    const aid = Number(id);
    if (!Number.isInteger(aid) || aid <= 0) return false;
    const st = ['pending', 'muted', 'banned', 'reset', 'dismissed', 'approved'].includes(status) ? status : 'dismissed';
    try {
      return Q.setAlertStatus.run(st, String(handledBy || '').slice(0, 32), Date.now(), String(note || '').slice(0, 120), aid).changes > 0;
    } catch { return false; }
  }

  function markUserSevereAlertsHandled(userId, status = 'banned', handledBy = '', note = '') {
    if (!Q) return 0;
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return 0;
    const st = ['muted', 'banned', 'reset', 'dismissed'].includes(status) ? status : 'banned';
    try {
      return Q.markUserPendingAlerts.run(st, String(handledBy || '').slice(0, 32), Date.now(), String(note || '').slice(0, 120), uid).changes || 0;
    } catch { return 0; }
  }

  function markUserIdAlertsHandled(userId, status = 'reset', handledBy = '', note = '') {
    if (!Q) return 0;
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return 0;
    const st = ['reset', 'muted', 'banned', 'dismissed'].includes(status) ? status : 'reset';
    try {
      return Q.markUserPendingIdAlerts.run(st, String(handledBy || '').slice(0, 32), Date.now(), String(note || '').slice(0, 120), uid).changes || 0;
    } catch { return 0; }
  }

  function setAlertListener(fn) {
    alertListener = typeof fn === 'function' ? fn : null;
  }

  function setCircuitListener(fn) {
    circuitListener = typeof fn === 'function' ? fn : null;
  }

  function clearCache() {
    cache.clear();
  }

  /**
   * 阿里云图片审核增强版（ImageModeration 2022-03-02）：
   * 零依赖三步闭环：DescribeUploadToken（缓存临时 STS 凭证）→ 零依赖 OSS PUT 上传 → ImageModeration 同步检测
   */
  async function getAliyunUploadToken(cfg) {
    const now = Date.now();
    if (uploadTokenCache && uploadTokenCache.expMs > now + 60000) {
      return uploadTokenCache.data;
    }
    const signed = buildSignedRequest({
      accessKeyId: cfg.accessKeyId,
      accessKeySecret: cfg.accessKeySecret,
      securityToken: cfg.securityToken,
      endpoint: cfg.endpoint,
      action: 'DescribeUploadToken',
      version: API_VERSION,
      service: '',
      serviceParameters: null,
    });
    const doFetch = fetchImpl || globalThis.fetch;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.max(cfg.timeoutMs, 4000));
    let resp;
    try {
      resp = await doFetch(signed.url, { method: signed.method, headers: signed.headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
    const j = await resp.json().catch(() => null);
    if (!resp.ok || Number(j?.Code ?? 0) !== 200 || !j?.Data?.BucketName || !j?.Data?.AccessKeyId) {
      throw new Error(j?.Message || `DescribeUploadToken HTTP ${resp.status}`);
    }
    const d = j.Data;
    const expMs = Number(d.Expiration || 0) > 1e12
      ? Number(d.Expiration)
      : (Number(d.Expiration || 0) > 1e9 ? Number(d.Expiration) * 1000 : Date.now() + 10 * 60 * 1000);
    uploadTokenCache = { data: d, expMs };
    return d;
  }

  async function uploadBufferToGreenOss(token, buf, contentType, ext, preferInternal, timeoutMs) {
    const bucket = String(token.BucketName || '').trim();
    const prefix = String(token.FileNamePrefix || '').replace(/^\/+/, '');
    const objectName = `${prefix}${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const rawEp = (preferInternal && token.OssInternalEndPoint) ? token.OssInternalEndPoint : token.OssInternetEndPoint;
    const ossHost = String(rawEp || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const putHost = ossHost.startsWith(`${bucket}.`) ? ossHost : `${bucket}.${ossHost}`;
    const gmtDate = new Date().toUTCString();
    const stsToken = String(token.SecurityToken || '').trim();
    const canonicalOssHeaders = stsToken ? `x-oss-security-token:${stsToken}\n` : '';
    const canonicalResource = `/${bucket}/${objectName}`;
    const stringToSign = `PUT\n\n${contentType}\n${gmtDate}\n${canonicalOssHeaders}${canonicalResource}`;
    const ossSig = crypto.createHmac('sha1', String(token.AccessKeySecret || '')).update(stringToSign, 'utf8').digest('base64');

    const headers = {
      Date: gmtDate,
      'Content-Type': contentType,
      Authorization: `OSS ${token.AccessKeyId}:${ossSig}`,
    };
    if (stsToken) headers['x-oss-security-token'] = stsToken;

    const doFetch = fetchImpl || globalThis.fetch;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.max(timeoutMs, 5000));
    let resp;
    try {
      resp = await doFetch(`https://${putHost}/${objectName}`, {
        method: 'PUT',
        headers,
        body: buf,
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`OSS PUT HTTP ${resp.status}: ${errTxt.slice(0, 120)}`);
    }
    return { bucket, objectName };
  }

  async function moderateImage(dataUrl, opts = {}) {
    const cfg = readCfg();
    const service = opts.service || cfg.services.image || 'profilePhotoCheck';
    const subject = opts.subject || '上传图片';
    const raw = String(dataUrl || '').trim();
    if (!raw) {
      return { ok: true, blocked: false, source: 'empty', scope: 'image', service, riskLevel: 'none', labels: [], labelText: '', error: '', latencyMs: 0, degraded: false };
    }
    const mm = /^data:(image\/(png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!mm) {
      return { ok: false, blocked: true, source: 'invalid', scope: 'image', service, riskLevel: 'high', labels: ['invalid_image'], labelText: '无效图片格式', error: `${subject}格式无效`, latencyMs: 0, degraded: false };
    }
    const contentType = mm[1] === 'image/jpg' ? 'image/jpeg' : mm[1];
    const ext = mm[2] === 'jpeg' || mm[2] === 'jpg' ? 'jpg' : mm[2];
    const buf = Buffer.from(mm[3], 'base64');
    const imgHash = crypto.createHash('sha256').update(buf).digest('hex');
    const alertMeta = opts.meta || (opts.clubId ? { clubId: Number(opts.clubId), clubName: String(opts.clubName || '').slice(0, 40) } : null);
    if (!opts.bypassWhitelist && isWhitelisted('image', imgHash)) {
      return { ok: true, blocked: false, source: 'admin_whitelist', scope: 'image', service, riskLevel: 'none', labels: [], labelText: '', error: '', latencyMs: 0, degraded: false, contentHash: imgHash, whitelisted: true };
    }
    if (!cfg.enabled) {
      return { ok: true, blocked: false, source: 'pass_local_only', scope: 'image', service, riskLevel: 'skipped', labels: [], labelText: '', error: '', latencyMs: 0, degraded: false, contentHash: imgHash };
    }

    const cacheKey = `img|${service}|${imgHash}`;
    if (!opts.bypassCache && cfg.cacheTtlMs > 0) {
      const hit = cacheGet(cacheKey);
      if (hit) {
        recordDaily({ cacheHits: 1 });
        if (hit.blocked) {
          maybeRecordSevereAlert({
            scope: 'image',
            subject,
            service,
            source: 'aliyun_image',
            riskLevel: hit.riskLevel || 'high',
            labels: hit.labels || [],
            labelText: hit.labelText || '',
            text: `[${subject} ${Math.round(buf.length / 1024)}KB]`,
            userId: opts.userId,
            userName: opts.userName,
            requestId: hit.requestId || '',
            contentHash: imgHash,
            mediaData: raw,
            meta: alertMeta,
            isAdminTest: opts.isAdminTest,
          });
        }
        return { ...hit, source: 'aliyun_cache', cached: true, latencyMs: 0, contentHash: imgHash };
      }
    }

    const now = Date.now();
    if (!opts.bypassCircuit && circuitOpenUntil > now) {
      const strict = (opts.failMode || cfg.failMode) === 'closed';
      return {
        ok: !strict,
        blocked: strict,
        source: strict ? 'aliyun_fail_closed' : 'aliyun_fail_open',
        scope: 'image',
        service,
        riskLevel: 'error',
        labels: [],
        labelText: '',
        error: strict ? '图片安全审核服务暂时繁忙，请稍后再试' : '',
        latencyMs: 0,
        degraded: true,
      };
    }

    const t0 = Date.now();
    try {
      const token = await getAliyunUploadToken(cfg);
      const { bucket, objectName } = await uploadBufferToGreenOss(
        token, buf, contentType, ext, cfg.endpoint.includes('-vpc.'), cfg.timeoutMs
      );
      const signed = buildSignedRequest({
        accessKeyId: cfg.accessKeyId,
        accessKeySecret: cfg.accessKeySecret,
        securityToken: cfg.securityToken,
        endpoint: cfg.endpoint,
        action: 'ImageModeration',
        version: API_VERSION,
        service,
        serviceParameters: {
          ossBucketName: bucket,
          ossObjectName: objectName,
          dataId: imgHash.slice(0, 32),
        },
      });
      const doFetch = fetchImpl || globalThis.fetch;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Math.max(cfg.timeoutMs, 5000));
      let resp;
      try {
        resp = await doFetch(signed.url, { method: signed.method, headers: signed.headers, body: signed.body, signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
      const latencyMs = Date.now() - t0;
      const parsedJson = await resp.json().catch(() => null);
      if (!resp.ok || !parsedJson) {
        throw new Error(parsedJson?.Message || `ImageModeration HTTP ${resp.status}`);
      }
      const parsed = parseAliyunResponse(parsedJson);
      if (!parsed.ok) {
        throw new Error(`${parsed.apiCode}: ${parsed.errorMsg}`);
      }
      // 兼容 ImageModeration 未直接返回顶层 RiskLevel 时按 Result 最高置信分判定
      let riskLevel = parsed.riskLevel;
      if (riskLevel === 'none' && parsed.labels.length > 0 && parsed.confidence >= 80) {
        riskLevel = 'high';
      } else if (riskLevel === 'none' && parsed.labels.length > 0 && parsed.confidence >= 60) {
        riskLevel = 'medium';
      }
      consecutiveErrors = 0;
      circuitOpenUntil = 0;
      lastSuccessAt = Date.now();

      const shouldBlockMedium = opts.blockMedium !== undefined ? Boolean(opts.blockMedium) : cfg.blockMedium;
      const isBlocked = riskLevel === 'high' || (shouldBlockMedium && riskLevel === 'medium');
      recordDaily({
        calls: 1,
        blockedHigh: riskLevel === 'high' ? 1 : 0,
        blockedMedium: (riskLevel === 'medium' && shouldBlockMedium) ? 1 : 0,
        latencyMs,
      });
      if (riskLevel === 'high' || riskLevel === 'medium') {
        recordLog({
          scope: 'image',
          service,
          riskLevel,
          blocked: isBlocked,
          labels: parsed.labels,
          text: `[${subject} ${Math.round(buf.length / 1024)}KB]`,
          userId: opts.userId,
          userName: opts.userName,
          latencyMs,
          requestId: parsed.requestId,
          errorMsg: '',
        });
      }
      if (isBlocked) {
        const imgTxt = `[${subject} ${Math.round(buf.length / 1024)}KB]`;
        const alertObj = maybeRecordSevereAlert({
          scope: 'image',
          subject,
          service,
          source: 'aliyun_image',
          riskLevel,
          labels: parsed.labels,
          labelText: parsed.labelText,
          text: imgTxt,
          userId: opts.userId,
          userName: opts.userName,
          requestId: parsed.requestId,
          contentHash: imgHash,
          mediaData: raw,
          meta: alertMeta,
          isAdminTest: opts.isAdminTest,
        });
        recordOffense({
          ts: alertObj?.ts || Date.now(),
          scope: 'image',
          subject,
          source: 'aliyun_image',
          riskLevel,
          severityType: alertObj?.severityType || '',
          severityLabel: alertObj?.severityLabel || '',
          labels: parsed.labels,
          labelText: parsed.labelText,
          text: imgTxt,
          userId: opts.userId,
          userName: opts.userName,
          meta: alertMeta,
          alertId: alertObj?.id || 0,
          isAdminTest: opts.isAdminTest,
        });
      }
      const out = {
        ok: !isBlocked,
        blocked: isBlocked,
        source: 'aliyun',
        scope: 'image',
        service,
        riskLevel,
        labels: parsed.labels,
        labelText: parsed.labelText,
        confidence: parsed.confidence,
        error: isBlocked ? `${subject}未通过内容安全审核（${parsed.labelText || '疑似违规图片'}），请更换合规图片` : '',
        requestId: parsed.requestId,
        latencyMs,
        cached: false,
        degraded: false,
        contentHash: imgHash,
      };
      if (!opts.bypassCache && (riskLevel === 'none' || riskLevel === 'high')) {
        cacheSet(cacheKey, out, cfg.cacheTtlMs);
      }
      return out;
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const errMsg = String(err?.message || '图片审核调用异常').slice(0, 140);
      uploadTokenCache = null; // 凭证异常时自动清空以便下次刷新
      consecutiveErrors++;
      lastErrorText = errMsg;
      lastErrorAt = Date.now();
      if (consecutiveErrors >= CIRCUIT_THRESHOLD) {
        circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        emitCircuitOpen(errMsg, service);
      }
      recordDaily({ calls: 1, errors: 1, latencyMs });
      recordLog({ scope: 'image', service, riskLevel: 'error', blocked: false, labels: ['image_error'], text: `[${subject}]`, userId: opts.userId, userName: opts.userName, latencyMs, requestId: '', errorMsg: errMsg });
      const strict = (opts.failMode || cfg.failMode) === 'closed';
      return {
        ok: !strict,
        blocked: strict,
        source: strict ? 'aliyun_fail_closed' : 'aliyun_fail_open',
        scope: 'image',
        service,
        riskLevel: 'error',
        labels: [],
        labelText: '',
        error: strict ? '图片安全审核服务暂时繁忙，请稍后再试' : '',
        latencyMs,
        cached: false,
        degraded: true,
        cloudError: errMsg,
      };
    }
  }

  return {
    moderate,
    moderateFields,
    moderateImage,
    callAliyunOnce,
    getStatus,
    clearCache,
    setAlertListener,
    setCircuitListener,
    reportLocalSevereHit,
    recordOffense,
    listOffenses,
    listRecentBlockedLogs,
    listAllAlertsForHistory,
    listSevereAlerts,
    countPendingSevereAlerts,
    getSevereAlertById,
    setSevereAlertStatus,
    markUserSevereAlertsHandled,
    markUserIdAlertsHandled,
    approveAlertsByHash,
    mapLabelToZh,
    hashTextContent,
    hashImageDataUrl,
    isWhitelisted,
    isTextWhitelisted,
    isImageWhitelisted,
    addWhitelistEntry,
    listWhitelist,
    deleteWhitelistEntry,
    createAppeal,
    listAppeals,
    listUserAppeals,
    getAppealById,
    countPendingAppeals,
    setAppealStatus,
    isEnabled: () => readCfg().enabled,
    shouldAutoApproveRename: () => {
      const c = readCfg();
      return c.enabled && c.autoApproveRename;
    },
  };
}

module.exports = {
  createAliyunModeration,
  buildSignedRequest,
  parseAliyunResponse,
  classifySevereViolation,
  percentEncode,
  mapLabelToZh,
};
