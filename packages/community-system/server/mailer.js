// 零第三方依赖原生 Node.js SMTPS (TLS 465) 邮件验证码发送模块
// 配置文件默认存放在 db/mail-config.json（与数据库同目录：打包不上传、热更新不覆盖、修改后自动热加载）
// 命令行用法：
//   node tools/mailer.js set <发件邮箱> <SMTP授权码> [SMTP服务器]
//   node tools/mailer.js test <收件测试邮箱>
//   node tools/mailer.js status
const fs = require('fs');
const path = require('path');
const tls = require('tls');
const crypto = require('crypto');

const DEFAULT_DB = process.env.CAMPUS_DB || path.join(__dirname, '..', 'db', 'campus.db');
const MAIL_CFG_PATH = process.env.CAMPUS_MAIL_CFG || path.join(path.dirname(DEFAULT_DB), 'mail-config.json');

const SMTP_PRESETS = {
  'qq.com': { host: 'smtp.qq.com', port: 465 },
  'vip.qq.com': { host: 'smtp.qq.com', port: 465 },
  'foxmail.com': { host: 'smtp.qq.com', port: 465 },
  '163.com': { host: 'smtp.163.com', port: 465 },
  '126.com': { host: 'smtp.126.com', port: 465 },
  'yeah.net': { host: 'smtp.yeah.net', port: 465 },
  'example.edu': { host: 'mail.example.edu', port: 465 },
  'aliyun.com': { host: 'smtp.aliyun.com', port: 465 },
  'gmail.com': { host: 'smtp.gmail.com', port: 465 },
};

function inferSmtpHost(email) {
  const domain = String(email || '').split('@')[1]?.toLowerCase() || '';
  if (SMTP_PRESETS[domain]) return SMTP_PRESETS[domain];
  if (domain.endsWith('.example.edu')) return { host: 'mail.example.edu', port: 465 };
  return domain ? { host: 'smtp.' + domain, port: 465 } : { host: '', port: 465 };
}

let cachedCfg = null;
let cachedMtime = 0;

function loadMailConfig() {
  try {
    if (!fs.existsSync(MAIL_CFG_PATH)) {
      cachedCfg = null;
      cachedMtime = 0;
      return null;
    }
    const st = fs.statSync(MAIL_CFG_PATH);
    if (cachedCfg && st.mtimeMs === cachedMtime) return cachedCfg;
    const raw = JSON.parse(fs.readFileSync(MAIL_CFG_PATH, 'utf8'));
    const parseAccount = (obj) => {
      const u = String(obj?.user || '').trim();
      const p = String(obj?.pass || '').trim();
      if (!u || !p) return null;
      const inf = inferSmtpHost(u);
      const h = String(obj?.host || inf.host || '').trim();
      if (!h) return null;
      return {
        user: u,
        pass: p,
        host: h,
        port: Number(obj?.port) || inf.port || 465,
        fromName: String(obj?.fromName || raw.fromName || 'hibuaa').trim(),
      };
    };
    const primary = parseAccount(raw);
    if (!primary) {
      cachedCfg = null;
      return null;
    }
    const fallbacks = Array.isArray(raw.fallbacks) ? raw.fallbacks.map(parseAccount).filter(Boolean) : [];
    cachedCfg = { ...primary, fallbacks };
    cachedMtime = st.mtimeMs;
    return cachedCfg;
  } catch (e) {
    console.error('读取邮件配置失败：', e.message);
    return null;
  }
}

function isConfigured() {
  return !!loadMailConfig();
}

function encodeMimeWord(str) {
  return '=?UTF-8?B?' + Buffer.from(String(str), 'utf8').toString('base64') + '?=';
}

function wrapBase64(b64) {
  return b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

function sendSmtpsMail({ host, port, user, pass, fromName, to, subject, html }, verifyOnly = false) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let buf = '';
    let waiter = null;

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { sock.destroy(); } catch {}
      if (err) reject(err);
      else resolve(val);
    };

    const allowInsecureLocal = process.env.CAMPUS_MAIL_INSECURE_LOCAL === '1' && (host === '127.0.0.1' || host === 'localhost');
    const sock = tls.connect(
      { host, port: port || 465, servername: host, rejectUnauthorized: !allowInsecureLocal },
      () => {}
    );

    const timer = setTimeout(() => {
      finish(new Error('连接邮件服务器超时（15s）'));
    }, 15000);

    const pump = () => {
      if (!waiter) return;
      const lines = buf.split('\r\n');
      // 至少有一行完整以 \r\n 结尾的数据
      let consumed = 0;
      const collected = [];
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i];
        collected.push(line);
        consumed += line.length + 2;
        if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) {
          buf = buf.slice(consumed);
          const code = Number(line.slice(0, 3));
          const text = collected.join('\n');
          const fn = waiter;
          waiter = null;
          fn(code, text);
          return;
        }
      }
    };

    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      pump();
    });
    sock.on('error', (err) => finish(new Error('SMTP 连接错误：' + err.message)));
    sock.on('close', () => {
      if (!settled) finish(new Error('SMTP 连接意外中断'));
    });

    const expect = (codes) =>
      new Promise((ok, no) => {
        waiter = (code, text) => {
          if (codes.includes(code)) ok({ code, text });
          else {
            const err = new Error(`SMTP 响应异常 (${code})：${text.replace(/\s+/g, ' ').slice(0, 140)}`);
            err.smtpCode = code;
            err.smtpText = text;
            no(err);
          }
        };
        pump();
      });

    const cmd = (line, codes) => {
      sock.write(line + '\r\n');
      return expect(codes);
    };

    (async () => {
      try {
        const userDomain = (String(user || '').split('@')[1] || host || 'mail.campus.example.edu').replace(/[^a-z0-9.-]/gi, '') || 'mail.campus.example.edu';
        await expect([220]);
        await cmd(`EHLO ${userDomain}`, [250]);
        await cmd('AUTH LOGIN', [334]);
        await cmd(Buffer.from(user, 'utf8').toString('base64'), [334]);
        try {
          await cmd(Buffer.from(pass, 'utf8').toString('base64'), [235]);
        } catch (authErr) {
          const e2 = new Error('邮箱账号或 SMTP 授权码校验失败（请确认填写的是邮箱「SMTP授权码」而非登录密码）：' + authErr.message);
          e2.smtpCode = authErr.smtpCode;
          e2.smtpText = authErr.smtpText;
          throw e2;
        }
        if (verifyOnly) {
          try { sock.write('QUIT\r\n'); } catch {}
          return finish(null, { ok: true });
        }
        await cmd(`MAIL FROM:<${user}>`, [250]);
        await cmd(`RCPT TO:<${to}>`, [250]);
        await cmd('DATA', [354]);

        const msgId = `<${Date.now()}.${crypto.randomBytes(6).toString('hex')}@${userDomain}>`;
        const cleanFromName = String(fromName || 'hibuaa').replace(/[\r\n"<>]/g, '').trim() || 'hibuaa';
        const fromHeader = /^[\x20-\x7e]+$/.test(cleanFromName)
          ? `From: ${cleanFromName} <${user}>`
          : `From: ${encodeMimeWord(cleanFromName)} <${user}>`;
        const headers = [
          fromHeader,
          `To: <${to}>`,
          `Subject: ${encodeMimeWord(subject)}`,
          `Date: ${new Date().toUTCString()}`,
          `Message-ID: ${msgId}`,
          'MIME-Version: 1.0',
          'Content-Type: text/html; charset=UTF-8',
          'Content-Transfer-Encoding: base64',
        ].join('\r\n');

        const bodyB64 = wrapBase64(Buffer.from(html, 'utf8').toString('base64'));
        sock.write(headers + '\r\n\r\n' + bodyB64 + '\r\n.\r\n');
        await expect([250]);
        try { sock.write('QUIT\r\n'); } catch {}
        finish(null, { ok: true });
      } catch (err) {
        finish(err);
      }
    })();
  });
}

const PURPOSE_LABEL = {
  login: '登录 / 注册校园账号',
  register: '注册账号并绑定安全邮箱',
  reset: '找回账号与重置密码',
  bind: '绑定邮箱 / 北航身份认证',
};

// ---------------- 全局串行发信限速队列 + 上游 550/535/421 频控熔断器 ----------------
// 彻底防止并发撞击单一 SMTP 或在 QQ 邮箱冷却期持续重连导致冷却窗口死锁
const MIN_SEND_INTERVAL_MS = Math.max(0, Number(process.env.CAMPUS_MAIL_MIN_INTERVAL_MS ?? 1400));
const CB_BASE_MS = Math.max(1000, Number(process.env.CAMPUS_MAIL_CB_MS ?? 120000));
const CB_MAX_MS = Math.max(CB_BASE_MS, Number(process.env.CAMPUS_MAIL_CB_MAX_MS ?? 600000));

let sendChain = Promise.resolve();
let lastSendDoneAt = 0;
let cbUntil = 0;
let cbConsecutive = 0;
let cbLastReason = '';

function classifySmtpError(err) {
  const code = Number(err?.smtpCode) || 0;
  const txt = `${err?.smtpText || ''} ${err?.message || ''}`;
  const isInvalidRecipient = code === 550 && /non-?existent|user not found|no such user|invalid address|unknown user|does not exist|mailbox (?:not found|unavailable)|recipient address rejected/i.test(txt);
  if (isInvalidRecipient) return { kind: 'invalid_recipient', code };
  const isRateLimit =
    code === 421 || code === 454 || code === 451 ||
    (code === 550 && /frequency|too many|limit|rate|busy|try again|spam|suspicious|blocked/i.test(txt)) ||
    (code === 535 && /frequency|limit|too many|busy/i.test(txt)) ||
    /超时|timeout/i.test(txt);
  if (isRateLimit) return { kind: 'rate_limit', code };
  return { kind: 'other', code };
}

function getCircuitStatus() {
  const now = Date.now();
  const open = cbUntil > now;
  return {
    open,
    retryAfter: open ? Math.max(1, Math.ceil((cbUntil - now) / 1000)) : 0,
    consecutive: cbConsecutive,
    reason: cbLastReason,
  };
}

function resetCircuitForTest() {
  cbUntil = 0;
  cbConsecutive = 0;
  cbLastReason = '';
  lastSendDoneAt = 0;
}

function enqueueSerial(taskFn) {
  const run = sendChain.then(async () => {
    const gap = MIN_SEND_INTERVAL_MS - (Date.now() - lastSendDoneAt);
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    try {
      return await taskFn();
    } finally {
      lastSendDoneAt = Date.now();
    }
  });
  sendChain = run.catch(() => {});
  return run;
}

async function sendCodeEmail(toEmail, code, purpose = 'login') {
  const cfg = loadMailConfig();
  if (!cfg) {
    const err = new Error('发信邮箱尚未配置');
    err.code = 503;
    throw err;
  }

  // 熔断期内直接快速拒绝，不再向已限频的上游 SMTP 建连（防止重置上游冷却计时）
  const cb = getCircuitStatus();
  if (cb.open) {
    const err = new Error(`发信通道短暂冷却中（约 ${cb.retryAfter}s 后自动恢复）`);
    err.code = 503;
    err.circuitOpen = true;
    err.retryAfter = cb.retryAfter;
    throw err;
  }

  const actionTxt = PURPOSE_LABEL[purpose] || PURPOSE_LABEL.login;
  const subject = `【hibuaa】验证码 ${code}（用于${actionTxt}）`;
  const html = `
<div style="max-width:460px;margin:16px auto;padding:22px 24px;background:#0e2433;border:1px solid #4aa8cc;border-radius:10px;color:#eaf6fc;font-family:'Microsoft YaHei','PingFang SC',sans-serif;line-height:1.6;">
  <div style="font-size:16px;font-weight:800;color:#8ae4ff;margin-bottom:10px;">hibuaa</div>
  <div style="font-size:13.5px;color:#cfeaf8;">你好！你正在进行 <b>${actionTxt}</b> 操作，本次邮箱验证码为：</div>
  <div style="margin:16px 0;padding:12px 16px;background:#081620;border:1px solid #5ce1ff;border-radius:6px;text-align:center;font-size:28px;font-weight:900;letter-spacing:6px;color:#ffffff;">${code}</div>
  <div style="font-size:12px;color:#8cb8cc;">验证码 <b>10 分钟</b>内有效，请勿泄露给他人。若非本人操作，忽略本邮件即可。</div>
</div>`.trim();

  const accounts = [cfg, ...(cfg.fallbacks || [])];
  return enqueueSerial(async () => {
    // 排队轮到自己时二次检查熔断状态，避免队头已触发熔断后队尾继续撞库
    const cbNow = getCircuitStatus();
    if (cbNow.open) {
      const err = new Error(`发信通道短暂冷却中（约 ${cbNow.retryAfter}s 后自动恢复）`);
      err.code = 503;
      err.circuitOpen = true;
      err.retryAfter = cbNow.retryAfter;
      throw err;
    }

    let lastErr = null;
    for (let i = 0; i < accounts.length; i++) {
      const acc = accounts[i];
      try {
        const res = await sendSmtpsMail({
          host: acc.host,
          port: acc.port,
          user: acc.user,
          pass: acc.pass,
          fromName: acc.fromName,
          to: toEmail,
          subject,
          html,
        });
        cbUntil = 0;
        cbConsecutive = 0;
        cbLastReason = '';
        return res;
      } catch (err) {
        lastErr = err;
        const cls = classifySmtpError(err);
        if (cls.kind === 'invalid_recipient') {
          err.code = 400;
          err.invalidRecipient = true;
          throw err;
        }
        // 若还有备用通道且当前通道触发上游限流，继续尝试下一通道
        if (i < accounts.length - 1) continue;
        if (cls.kind === 'rate_limit') {
          cbConsecutive = Math.min(4, cbConsecutive + 1);
          const dur = Math.min(CB_MAX_MS, CB_BASE_MS * Math.pow(2, cbConsecutive - 1));
          cbUntil = Date.now() + dur;
          cbLastReason = err.message.slice(0, 120);
          err.code = 503;
          err.circuitOpen = true;
          err.retryAfter = Math.max(1, Math.ceil(dur / 1000));
        }
        throw err;
      }
    }
    throw lastErr;
  });
}

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtBjTime(ts) {
  const d = new Date((Number(ts) || Date.now()) + 8 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

const PENALTY_ACTION_META = {
  ban: {
    subjectPrefix: '账号封禁处罚通知',
    badge: '账号封禁',
    accent: '#ef4444',
    defaultDetail: '账号已被永久封禁，全部在线会话已断开，封禁期间无法登录、发言或使用社区功能。',
  },
  mute: {
    subjectPrefix: '账号禁言处罚通知',
    badge: '账号禁言',
    accent: '#f59e0b',
    defaultDetail: '账号已被限制发言，禁言期间无法在校园公屏、私聊、举牌、论坛、社团频道、留言板及 AI 对话中发言，到期后自动恢复。',
  },
  reset_name: {
    subjectPrefix: '违规 ID 强制重置通知',
    badge: 'ID 强制重置',
    accent: '#f59e0b',
    defaultDetail: '原昵称因违反社区命名规范已被系统强制重置，账号存档与进度保留。',
  },
  community_remove: {
    subjectPrefix: '社区违规内容处理通知',
    badge: '社区内容处置',
    accent: '#f97316',
    defaultDetail: '你在虚拟社区内发布的违规内容或创建的违规社团已被管理员清理/下架。',
  },
  warning: {
    subjectPrefix: '违规内容拦截警示说明',
    badge: '高危违规警示',
    accent: '#eab308',
    defaultDetail: '你提交的内容因触发平台高危内容安全红线已被自动拦截并记录在案；再次违规将面临禁言或永久封禁处罚。',
  },
};

const penaltyMailDedupe = new Map();

function buildPenaltyNoticeContent(info = {}) {
  const actionType = PENALTY_ACTION_META[info.actionType] ? info.actionType : 'ban';
  const meta = PENALTY_ACTION_META[actionType];
  const actionLabel = String(info.actionLabel || meta.badge).slice(0, 40);
  const userName = String(info.userName || '校园用户').slice(0, 40);
  const account = String(info.account || '').slice(0, 40);
  const gid = String(info.gid || '').slice(0, 24);
  const scene = String(info.scene || '校园社区安全审核').slice(0, 60);
  // 为保护发信域名信誉与防止反垃圾拦截，仅写规范化原因与处置说明，绝不回传违禁敏感原文
  const reason = String(info.reason || '违反 hibuaa 校园社区安全与文明规范').slice(0, 160);
  const penaltyDetail = String(info.penaltyDetail || meta.defaultDetail).slice(0, 300);
  const durationLabel = String(info.durationLabel || '').slice(0, 40);
  const expiresTxt = info.expiresAt ? fmtBjTime(info.expiresAt) : '';
  const handledAt = fmtBjTime(info.handledAt || Date.now());
  const subject = `【hibuaa】${meta.subjectPrefix}（违规情况说明书）`;

  const rows = [
    ['受罚账号', `${userName}${gid ? `（GID：${gid}）` : ''}${account ? ` / 登录号：${account}` : ''}`],
    ['处罚措施', `${actionLabel}${durationLabel ? `（时长：${durationLabel}）` : ''}`],
    expiresTxt ? ['预计解禁时间', `${expiresTxt}（北京时间）`] : null,
    ['涉及场景', scene],
    ['违规情况说明', reason],
    ['处罚具体内容', penaltyDetail],
    ['处理时间', `${handledAt}（北京时间）`],
  ].filter(Boolean);

  const tableHtml = rows.map(([k, v]) => `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #1d425c;color:#8ec5e0;font-size:12.5px;white-space:nowrap;vertical-align:top;">${escHtml(k)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #1d425c;color:#eef9ff;font-size:13px;line-height:1.55;">${escHtml(v)}</td>
    </tr>`).join('');

  const html = `
<div style="max-width:540px;margin:16px auto;padding:24px 26px;background:#0e2433;border:1px solid #3c7fa3;border-radius:12px;color:#eaf6fc;font-family:'Microsoft YaHei','PingFang SC',sans-serif;line-height:1.65;">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
    <span style="font-size:17px;font-weight:800;color:#8ae4ff;">hibuaa 校园社区安全中心</span>
    <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${meta.accent};color:#ffffff;font-size:12px;font-weight:700;">${escHtml(actionLabel)}</span>
  </div>
  <div style="font-size:13.5px;color:#d6eefc;margin-bottom:14px;">
    你好，<b>${escHtml(userName)}</b>：系统或管理员已对你的账号完成一次违规核查与处置。以下为本次处理的<b>《违规情况说明与处罚通知书》</b>：
  </div>
  <table style="width:100%;border-collapse:collapse;background:#081620;border:1px solid #265573;border-radius:8px;margin:12px 0 16px;">
    ${tableHtml}
  </table>
  <div style="font-size:12.5px;color:#9fc6da;background:#091a27;border-left:3px solid ${meta.accent};padding:10px 12px;border-radius:4px;">
    <div><b>合规提醒与申诉说明：</b></div>
    <div>1. 为维护健康友善的北航校园社区环境，请严格遵守国家法律法规及社区文明公约，勿发布涉政、暴恐、色情、赌博、毒品、人身攻击、骚扰或广告引流内容，勿使用外挂或恶意攻击接口。</div>
    <div>2. 若你认为本次处罚存在误判或需要补充说明，请通过 hibuaa 官网（https://campus.example.edu/）内「意见与申诉反馈」渠道联系管理员复核，并提供你的游戏 GID 与说明材料。</div>
  </div>
  <div style="margin-top:14px;font-size:11.5px;color:#6c96ac;">本邮件由系统自动发送，请勿直接回复。</div>
</div>`.trim();

  return { subject, html, actionType };
}

async function sendPenaltyNoticeEmail(toEmail, info = {}) {
  const email = String(toEmail || '').trim().toLowerCase();
  if (!email || !email.includes('@')) return { ok: false, skipped: 'no_email' };
  const cfg = loadMailConfig();
  if (!cfg) return { ok: false, skipped: 'not_configured' };

  const built = buildPenaltyNoticeContent(info);
  const now = Date.now();
  const dedupeKey = `${email}:${built.actionType}`;
  const minGapMs = built.actionType === 'warning' ? 24 * 3600 * 1000 : 60 * 1000;
  const prevAt = penaltyMailDedupe.get(dedupeKey) || 0;
  if (now - prevAt < minGapMs) {
    return { ok: false, skipped: 'deduped' };
  }
  penaltyMailDedupe.set(dedupeKey, now);
  if (penaltyMailDedupe.size > 4000) {
    for (const [k, t] of penaltyMailDedupe) if (now - t > 24 * 3600 * 1000) penaltyMailDedupe.delete(k);
  }

  const cb = getCircuitStatus();
  if (cb.open) return { ok: false, skipped: 'circuit_open' };

  const accounts = [cfg, ...(cfg.fallbacks || [])];
  return enqueueSerial(async () => {
    const cbNow = getCircuitStatus();
    if (cbNow.open) return { ok: false, skipped: 'circuit_open' };
    let lastErr = null;
    for (let i = 0; i < accounts.length; i++) {
      const acc = accounts[i];
      try {
        await sendSmtpsMail({
          host: acc.host,
          port: acc.port,
          user: acc.user,
          pass: acc.pass,
          fromName: acc.fromName,
          to: email,
          subject: built.subject,
          html: built.html,
        });
        return { ok: true, actionType: built.actionType, to: maskEmail(email) };
      } catch (err) {
        lastErr = err;
        const cls = classifySmtpError(err);
        if (cls.kind === 'invalid_recipient') return { ok: false, error: err.message };
        if (i < accounts.length - 1) continue;
      }
    }
    return { ok: false, error: lastErr ? lastErr.message : 'send_failed' };
  });
}

function maskEmail(email) {
  const s = String(email || '').trim();
  const at = s.indexOf('@');
  if (at <= 0) return '';
  const local = s.slice(0, at);
  const dom = s.slice(at);
  if (local.length <= 2) return local[0] + '***' + dom;
  return local.slice(0, 2) + '***' + dom;
}

module.exports = {
  isConfigured,
  sendCodeEmail,
  sendPenaltyNoticeEmail,
  buildPenaltyNoticeContent,
  maskEmail,
  getCircuitStatus,
  resetCircuitForTest,
  MAIL_CFG_PATH,
};

if (require.main === module) {
  (async () => {
    const [, , cmd, arg1, arg2, arg3] = process.argv;
    if (cmd === 'status') {
      const cfg = loadMailConfig();
      if (!cfg) console.log('当前状态：未配置发信邮箱（配置文件路径：' + MAIL_CFG_PATH + '）');
      else console.log(`当前状态：已配置  发件人=${maskEmail(cfg.user)}  服务器=${cfg.host}:${cfg.port}`);
      return;
    }
    if (cmd === 'set' && arg1 && arg2) {
      const user = arg1.trim();
      const pass = arg2.replace(/\s+/g, '');
      const inferred = inferSmtpHost(user);
      const host = (arg3 || inferred.host || '').trim();
      const port = inferred.port || 465;
      if (!host) {
        console.error('无法自动识别 SMTP 服务器，请在第 3 个参数手动指定（例如 smtp.qq.com）');
        process.exit(1);
      }
      console.log(`正在验证 ${host}:${port} 登录授权…`);
      await sendSmtpsMail({ host, port, user, pass, fromName: 'hibuaa' }, true);
      const dbDir = path.dirname(MAIL_CFG_PATH);
      fs.mkdirSync(dbDir, { recursive: true });
      fs.writeFileSync(
        MAIL_CFG_PATH,
        JSON.stringify({ user, pass, host, port, fromName: 'hibuaa' }, null, 2),
        { mode: 0o600 }
      );
      try {
        const st = fs.statSync(dbDir);
        if (typeof st.uid === 'number' && typeof fs.chownSync === 'function') fs.chownSync(MAIL_CFG_PATH, st.uid, st.gid);
      } catch {}
      console.log('✅ 发信邮箱验证通过并已安全保存至：' + MAIL_CFG_PATH);
      return;
    }
    if (cmd === 'test' && arg1) {
      const code = String(crypto.randomInt(100000, 1000000));
      await sendCodeEmail(arg1.trim(), code, 'login');
      console.log('✅ 测试验证码邮件已发送至：' + arg1.trim());
      return;
    }
    console.log('用法：\n  1. 配置发信邮箱：node tools/mailer.js set <发件邮箱> <SMTP授权码> [SMTP服务器]\n  2. 发送测试邮件：node tools/mailer.js test <收件邮箱>\n  3. 查看当前状态：node tools/mailer.js status');
  })().catch((e) => {
    console.error('❌ 操作失败：' + e.message);
    process.exit(1);
  });
}
