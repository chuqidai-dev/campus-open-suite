/**
 * Clean Open-Source Feishu Webhook & Bitable Knowledge Adapter (`feishu-adapter.js`)
 *
 * Pure server-side adapter with ZERO hardcoded school venues, ZERO inline HTML admin panels,
 * and ZERO secrets in source code. Configure via environment variables or local gitignored
 * `config/feishu.json` (see `config/feishu.example.json`):
 *   FEISHU_WEBHOOK_URL     - Custom Feishu group bot webhook URL
 *   FEISHU_WEBHOOK_SECRET  - Optional signing secret for webhook HMAC-SHA256 verification
 *   FEISHU_ADMIN_SECRET    - HMAC-SHA256 secret for stateless signed tokens (min 16 bytes)
 *   PUBLIC_BASE_URL        - Public origin for clickable links in webhook cards
 *   FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_KB_APP_TOKEN / FEISHU_KB_TABLE_ID
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function readJsonSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch { /* ignore malformed optional local config */ }
  return {};
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function unb64url(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

function extractBitableText(val) {
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val.map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') return item.text || item.name || item.link || '';
      return '';
    }).filter(Boolean).join(' ').trim();
  }
  if (typeof val === 'object') {
    return String(val.text || val.name || val.link || '').trim();
  }
  return '';
}

/**
 * Parse a Feishu Bitable API record into a normalized open-source knowledge / event entry.
 */
function parseBitableRecord(rec = {}) {
  const f = rec.fields || rec || {};
  const pick = (...keys) => {
    for (const k of keys) {
      const v = extractBitableText(f[k]);
      if (v) return v;
    }
    return '';
  };
  return {
    recordId: String(rec.record_id || f.id || ''),
    title: pick('标题', '名称', 'title', 'Title', 'name'),
    category: pick('分类', '类别', 'category', 'Category') || 'general',
    content: pick('内容', '正文', '回答', '详情', 'content', 'description'),
    venue: pick('地点', '场馆', 'venue', 'location'),
    campus: pick('校区', 'campus') || 'default',
    keywords: pick('关键词', '标签', 'keywords', 'tags')
      .split(/[,，、;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    updatedAt: Number(rec.last_modified_time || f.updatedAt || 0) || Date.now(),
  };
}

function createFeishuBridge(opts = {}) {
  const cfgFile = opts.configPath || path.resolve(process.cwd(), 'config', 'feishu.json');
  const fileCfg = readJsonSafe(cfgFile);
  const env = process.env;

  const webhookUrl = String(opts.webhookUrl || env.FEISHU_WEBHOOK_URL || fileCfg.webhookUrl || '').trim();
  const webhookSecret = String(opts.webhookSecret || env.FEISHU_WEBHOOK_SECRET || fileCfg.webhookSecret || '').trim();
  const adminSecret = String(opts.adminSecret || env.FEISHU_ADMIN_SECRET || fileCfg.adminSecret || crypto.randomBytes(24).toString('hex')).trim();
  const publicBaseUrl = String(opts.publicBaseUrl || env.PUBLIC_BASE_URL || fileCfg.publicBaseUrl || 'http://127.0.0.1:8123').replace(/\/+$/, '');

  let tokenEpoch = 1;

  function signWebhookPayload(tsSec) {
    if (!webhookSecret) return null;
    const stringToSign = `${tsSec}\n${webhookSecret}`;
    return crypto.createHmac('sha256', stringToSign).update('').digest('base64');
  }

  function signToken(payload = {}, ttlSec = 3600) {
    const body = b64url(JSON.stringify({
      ...payload,
      ep: tokenEpoch,
      exp: Math.floor(Date.now() / 1000) + Math.max(30, Number(ttlSec) || 3600),
    }));
    const sig = b64url(crypto.createHmac('sha256', adminSecret).update(body).digest());
    return `${body}.${sig}`;
  }

  function verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = b64url(crypto.createHmac('sha256', adminSecret).update(body).digest());
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(unb64url(body).toString('utf8'));
      if (!parsed || parsed.ep !== tokenEpoch) return null;
      if (parsed.exp && Math.floor(Date.now() / 1000) > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function revokeAllTokens() {
    tokenEpoch += 1;
    return tokenEpoch;
  }

  async function sendWebhookCard({ title = 'Campus Notice', color = 'blue', lines = [], buttons = [] } = {}) {
    if (!webhookUrl) {
      return { ok: false, skipped: true, reason: 'FEISHU_WEBHOOK_URL_NOT_CONFIGURED' };
    }
    const tsSec = Math.floor(Date.now() / 1000);
    const sign = signWebhookPayload(tsSec);
    const elements = [
      { tag: 'markdown', content: (lines || []).filter(Boolean).join('\n') || '(empty)' },
    ];
    if (Array.isArray(buttons) && buttons.length) {
      elements.push({
        tag: 'action',
        actions: buttons.slice(0, 4).map((b) => ({
          tag: 'button',
          text: { tag: 'plain_text', content: String(b.text || 'Open') },
          type: b.type || 'default',
          url: String(b.url || publicBaseUrl),
        })),
      });
    }
    const payload = {
      ...(sign ? { timestamp: String(tsSec), sign } : {}),
      msg_type: 'interactive',
      card: {
        header: { template: color, title: { tag: 'plain_text', content: String(title).slice(0, 120) } },
        elements,
      },
    };
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      const ok = res.ok && (json.code === 0 || json.StatusCode === 0 || json.code === undefined);
      return { ok, status: res.status, response: json };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  const notifyEvent = (title, color, fields) =>
    sendWebhookCard({
      title,
      color,
      lines: Object.entries(fields || {})
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `**${k}**: ${String(v).slice(0, 300)}`),
    });

  function resolveCompletionsEndpoint(baseUrl) {
    const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
  }

  function getPublicAiCfg() {
    const aiFile = readJsonSafe(path.resolve(process.cwd(), 'config', 'ai-config.json'));
    return {
      configured: !!(env.AI_API_KEY || aiFile.apiKey),
      baseUrl: String(env.AI_BASE_URL || aiFile.baseUrl || ''),
      model: String(env.AI_MODEL || aiFile.model || ''),
    };
  }

  async function handle(req, res, pathname) {
    if (pathname === '/api/feishu/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, adapter: 'feishu-webhook-v2', configured: !!webhookUrl, tokenEpoch }));
      return true;
    }
    if (pathname.startsWith('/api/feishu/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'FEISHU_ROUTE_NOT_ENABLED' }));
      return true;
    }
    return false;
  }

  return {
    configured: !!webhookUrl,
    sendWebhookCard,
    signToken,
    verifyToken,
    revokeAllTokens,
    resolveCompletionsEndpoint,
    getPublicAiCfg,
    getContentSnapshot: () => ({ npcs: [], kb: [], npcZones: [] }),
    publishContentProposal: () => ({ ok: false, disabled: true, error: 'EXTERNAL_PUBLISHER_NOT_MOUNTED' }),
    enqueueStudioProposalToReleaseQueue: () => ({ ok: false, disabled: true }),
    notifySecurityAlert: (ev) => notifyEvent('Security Alert', 'red', ev),
    notifySevereModerationAlert: (ev) => notifyEvent('Moderation Alert', 'orange', ev),
    notifyEventSubmission: (info) => notifyEvent('New Activity Submission', 'blue', info),
    notifyNameChangeRequest: (info) => notifyEvent('Display Name Change Request', 'turquoise', info),
    notifyVerifyRequest: (info) => notifyEvent('Identity Verification Request', 'wathet', info),
    notifyModAppeal: (info) => notifyEvent('Moderation Appeal', 'yellow', info),
    notifyFeedbackPost: (info) => notifyEvent('Community Feedback', 'green', info),
    notifyPostReport: (info) => notifyEvent('Post Report', 'red', info),
    handle,
  };
}

module.exports = { createFeishuBridge, parseBitableRecord };
