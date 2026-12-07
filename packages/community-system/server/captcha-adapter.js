'use strict';

/**
 * hibuaa · 阿里云验证码 2.0（Captcha 2.0）服务端零依赖验签模块
 * - 零第三方依赖：使用 Node.js 内置 node:crypto 实现阿里云 OpenAPI V3 (ACS3-HMAC-SHA256) 签名 + fetch 直连
 * - 接口：VerifyIntelligentCaptcha (2023-03-05)，Endpoint 默认 captcha.cn-shanghai.aliyuncs.com（中国内地）
 * - 默认复用已有 RAM 子账号环境变量 ALIYUN_GREEN_ACCESS_KEY_ID / ALIYUN_GREEN_ACCESS_KEY_SECRET
 *   （只需在 RAM 给该子账号补加系统策略 AliyunYundunAFSFullAccess 即可，无需维护第二套密钥）
 * - 内置连续异常熔断器、可配降级策略（open/closed）与 SQLite 按日统计表 aliyun_captcha_daily
 */

const crypto = require('crypto');

const API_ACTION = 'VerifyIntelligentCaptcha';
const API_VERSION = '2023-03-05';
const SIGN_ALGO = 'ACS3-HMAC-SHA256';
const DEFAULT_ENDPOINT = 'captcha.cn-shanghai.aliyuncs.com';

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
  const d = new Date(ts + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function normalizeEndpoint(raw) {
  const s = String(raw || '').trim() || DEFAULT_ENDPOINT;
  if (/^https?:\/\//i.test(s)) {
    const u = new URL(s);
    return { protocol: u.protocol, host: u.host, origin: `${u.protocol}//${u.host}` };
  }
  const host = s.replace(/^\/+|\/+$/g, '');
  return { protocol: 'https:', host, origin: `https://${host}` };
}

function buildCaptchaSignedRequest({
  accessKeyId,
  accessKeySecret,
  securityToken = '',
  endpoint = DEFAULT_ENDPOINT,
  captchaVerifyParam,
  sceneId = '',
  dateIso,
  nonce,
}) {
  const ep = normalizeEndpoint(endpoint);
  const fields = { CaptchaVerifyParam: String(captchaVerifyParam || '') };
  if (sceneId) fields.SceneId = String(sceneId);
  const bodyStr = Object.keys(fields)
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(fields[k])}`)
    .join('&');
  const bodyHash = sha256Hex(bodyStr);
  const utcDate = dateIso || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const reqNonce = nonce || crypto.randomBytes(16).toString('hex');

  const signHeaders = {
    'content-type': 'application/x-www-form-urlencoded',
    host: ep.host,
    'x-acs-action': API_ACTION,
    'x-acs-content-sha256': bodyHash,
    'x-acs-date': utcDate,
    'x-acs-signature-nonce': reqNonce,
    'x-acs-version': API_VERSION,
  };
  if (securityToken) signHeaders['x-acs-security-token'] = securityToken;

  const sortedNames = Object.keys(signHeaders).sort();
  const canonicalHeaders = sortedNames.map((k) => `${k}:${String(signHeaders[k]).trim()}`).join('\n');
  const signedHeaders = sortedNames.join(';');
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    '',
    signedHeaders,
    bodyHash,
  ].join('\n');
  const stringToSign = `${SIGN_ALGO}\n${sha256Hex(canonicalRequest)}`;
  const signature = hmacSha256Hex(accessKeySecret, stringToSign);
  const authorization = `${SIGN_ALGO} Credential=${accessKeyId},SignedHeaders=${signedHeaders},Signature=${signature}`;

  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'x-acs-action': API_ACTION,
    'x-acs-content-sha256': bodyHash,
    'x-acs-date': utcDate,
    'x-acs-signature-nonce': reqNonce,
    'x-acs-version': API_VERSION,
    Authorization: authorization,
  };
  if (securityToken) headers['x-acs-security-token'] = securityToken;

  return { url: `${ep.origin}/`, headers, body: bodyStr };
}

function createAliyunCaptcha({ db = null, fetchImpl = null } = {}) {
  const readCfg = () => {
    const accessKeyId = String(
      process.env.ALIYUN_CAPTCHA_ACCESS_KEY_ID ||
      process.env.ALIYUN_GREEN_ACCESS_KEY_ID ||
      process.env.ALIBABA_CLOUD_ACCESS_KEY_ID ||
      ''
    ).trim();
    const accessKeySecret = String(
      process.env.ALIYUN_CAPTCHA_ACCESS_KEY_SECRET ||
      process.env.ALIYUN_GREEN_ACCESS_KEY_SECRET ||
      process.env.ALIBABA_CLOUD_ACCESS_KEY_SECRET ||
      ''
    ).trim();
    const securityToken = String(
      process.env.ALIYUN_CAPTCHA_SECURITY_TOKEN ||
      process.env.ALIYUN_GREEN_SECURITY_TOKEN ||
      process.env.ALIBABA_CLOUD_SECURITY_TOKEN ||
      ''
    ).trim();
    const prefix = String(process.env.ALIYUN_CAPTCHA_PREFIX || '').trim();
    const sceneId = String(process.env.ALIYUN_CAPTCHA_SCENE_ID || '').trim();
    const region = String(process.env.ALIYUN_CAPTCHA_REGION || 'cn').trim() || 'cn';
    const endpoint = String(process.env.ALIYUN_CAPTCHA_ENDPOINT || DEFAULT_ENDPOINT).trim() || DEFAULT_ENDPOINT;
    const configured = Boolean(accessKeyId && accessKeySecret && prefix && sceneId);
    const enabled = configured && process.env.ALIYUN_CAPTCHA_ENABLED !== '0';
    const failMode = String(process.env.ALIYUN_CAPTCHA_FAIL_MODE || 'open').trim().toLowerCase() === 'closed' ? 'closed' : 'open';
    const timeoutMs = Math.max(1000, Math.min(10000, Number(process.env.ALIYUN_CAPTCHA_TIMEOUT_MS) || 3500));
    const guardLogin = process.env.ALIYUN_CAPTCHA_GUARD_LOGIN === '1';
    return {
      accessKeyId,
      accessKeySecret,
      securityToken,
      prefix,
      sceneId,
      region,
      endpoint,
      configured,
      enabled,
      failMode,
      timeoutMs,
      guardLogin,
    };
  };

  let Q = null;
  if (db) {
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS aliyun_captcha_daily(
          day TEXT PRIMARY KEY,
          calls INTEGER NOT NULL DEFAULT 0,
          passed INTEGER NOT NULL DEFAULT 0,
          blocked INTEGER NOT NULL DEFAULT 0,
          errors INTEGER NOT NULL DEFAULT 0,
          total_latency_ms INTEGER NOT NULL DEFAULT 0
        );
      `);
      Q = {
        upsertDaily: db.prepare(`
          INSERT INTO aliyun_captcha_daily(day, calls, passed, blocked, errors, total_latency_ms)
          VALUES(?, ?, ?, ?, ?, ?)
          ON CONFLICT(day) DO UPDATE SET
            calls = calls + excluded.calls,
            passed = passed + excluded.passed,
            blocked = blocked + excluded.blocked,
            errors = errors + excluded.errors,
            total_latency_ms = total_latency_ms + excluded.total_latency_ms
        `),
        getDaily: db.prepare('SELECT * FROM aliyun_captcha_daily WHERE day = ?'),
      };
    } catch (e) {
      console.error('aliyun_captcha sqlite init warning:', e.message);
      Q = null;
    }
  }

  let consecutiveErrors = 0;
  let circuitOpenUntil = 0;
  let lastErrorText = '';
  let lastErrorAt = 0;
  let lastSuccessAt = 0;
  const CIRCUIT_THRESHOLD = 5;
  const CIRCUIT_COOLDOWN_MS = 30 * 1000;

  const recordDaily = ({ calls = 0, passed = 0, blocked = 0, errors = 0, latencyMs = 0 }) => {
    if (!Q) return;
    try {
      Q.upsertDaily.run(todayKey(), calls, passed, blocked, errors, Math.max(0, Math.round(latencyMs || 0)));
    } catch {}
  };

  async function verify(captchaVerifyParam, opts = {}) {
    const cfg = readCfg();
    if (!cfg.enabled) {
      return { ok: true, skipped: true, source: 'disabled', verifyCode: '' };
    }

    const rawParam = typeof captchaVerifyParam === 'string'
      ? captchaVerifyParam.trim()
      : (captchaVerifyParam && typeof captchaVerifyParam === 'object' ? JSON.stringify(captchaVerifyParam) : '');
    if (!rawParam || rawParam.length < 16 || rawParam.length > 16384) {
      recordDaily({ blocked: 1 });
      return {
        ok: false,
        blocked: true,
        source: 'missing_param',
        verifyCode: 'MISSING',
        error: '请先完成安全验证后再提交',
      };
    }

    const now = Date.now();
    if (circuitOpenUntil > now) {
      const strict = (opts.failMode || cfg.failMode) === 'closed';
      return {
        ok: !strict,
        blocked: strict,
        degraded: true,
        source: strict ? 'circuit_fail_closed' : 'circuit_fail_open',
        verifyCode: 'CIRCUIT_OPEN',
        error: strict ? '安全验证服务短暂冷却中，请稍后再试' : '',
      };
    }

    const fetcher = fetchImpl || globalThis.fetch;
    const t0 = Date.now();
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), cfg.timeoutMs);
    try {
      const reqInfo = buildCaptchaSignedRequest({
        accessKeyId: cfg.accessKeyId,
        accessKeySecret: cfg.accessKeySecret,
        securityToken: cfg.securityToken,
        endpoint: cfg.endpoint,
        captchaVerifyParam: rawParam,
        sceneId: opts.sceneId || cfg.sceneId,
      });
      const resp = await fetcher(reqInfo.url, {
        method: 'POST',
        headers: reqInfo.headers,
        body: reqInfo.body,
        signal: ac.signal,
      });
      const text = await resp.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}
      const latencyMs = Date.now() - t0;

      if (!resp.ok || !data || (data.Code !== 'Success' && data.Code !== 200 && data.Success !== true)) {
        const msg = (data && (data.Message || data.Code)) || `HTTP ${resp.status}`;
        throw new Error(`阿里云验证码接口异常：${msg}`);
      }

      consecutiveErrors = 0;
      circuitOpenUntil = 0;
      lastSuccessAt = Date.now();

      const result = data.Result || {};
      const passed = result.VerifyResult === true;
      const verifyCode = String(result.VerifyCode || '');
      const requestId = String(data.RequestId || '');

      recordDaily({
        calls: 1,
        passed: passed ? 1 : 0,
        blocked: passed ? 0 : 1,
        latencyMs,
      });

      if (passed) {
        return {
          ok: true,
          blocked: false,
          source: 'aliyun',
          verifyCode,
          requestId,
          latencyMs,
          degraded: false,
        };
      }

      return {
        ok: false,
        blocked: true,
        source: 'aliyun',
        verifyCode,
        requestId,
        latencyMs,
        degraded: false,
        error: '安全验证未通过或已过期，请重新验证后再试',
      };
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const errMsg = String(err?.name === 'AbortError' ? `请求超时（>${cfg.timeoutMs}ms）` : (err?.message || '网络异常')).slice(0, 140);
      consecutiveErrors++;
      lastErrorText = errMsg;
      lastErrorAt = Date.now();
      if (consecutiveErrors >= CIRCUIT_THRESHOLD) {
        circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
      }
      recordDaily({ calls: 1, errors: 1, latencyMs });
      const strict = (opts.failMode || cfg.failMode) === 'closed';
      return {
        ok: !strict,
        blocked: strict,
        degraded: true,
        source: strict ? 'aliyun_fail_closed' : 'aliyun_fail_open',
        verifyCode: 'ERROR',
        error: strict ? '安全验证服务暂时繁忙，请稍后再试' : '',
        cloudError: errMsg,
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function getPublicConfig() {
    const cfg = readCfg();
    return {
      enabled: cfg.enabled,
      prefix: cfg.enabled ? cfg.prefix : '',
      sceneId: cfg.enabled ? cfg.sceneId : '',
      region: cfg.region,
      guardLogin: cfg.enabled && cfg.guardLogin,
    };
  }

  function getStatus() {
    const cfg = readCfg();
    const today = Q ? Q.getDaily.get(todayKey()) : null;
    return {
      configured: cfg.configured,
      enabled: cfg.enabled,
      prefix: cfg.prefix,
      sceneId: cfg.sceneId,
      region: cfg.region,
      endpoint: cfg.endpoint,
      failMode: cfg.failMode,
      guardLogin: cfg.guardLogin,
      circuitOpen: circuitOpenUntil > Date.now(),
      consecutiveErrors,
      lastErrorText,
      lastErrorAt,
      lastSuccessAt,
      today: today ? {
        day: today.day,
        calls: today.calls,
        passed: today.passed,
        blocked: today.blocked,
        errors: today.errors,
        avgLatencyMs: today.calls ? Math.round(today.total_latency_ms / today.calls) : 0,
      } : { day: todayKey(), calls: 0, passed: 0, blocked: 0, errors: 0, avgLatencyMs: 0 },
    };
  }

  return {
    verify,
    getPublicConfig,
    getStatus,
    isEnabled: () => readCfg().enabled,
    shouldGuardLogin: () => {
      const cfg = readCfg();
      return cfg.enabled && cfg.guardLogin;
    },
  };
}

module.exports = {
  createAliyunCaptcha,
  buildCaptchaSignedRequest,
  percentEncode,
};
