// 轻量无感运营埋点模块（零依赖 · 批量合并异步上报 · 离线静默零报错）
const VID_STORAGE_KEY = 'campus3d_vid_v1';
const FLUSH_INTERVAL_MS = 7000;
const DEDUPE_WINDOW_MS = 1200;

let cachedVid = '';
let inited = false;
let flushTimer = null;
let totalQueued = 0;
const pendingCounts = new Map();
const lastHitAt = new Map();

function makeRandomVid() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = 'v';
  try {
    const arr = new Uint8Array(18);
    crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i++) out += chars[arr[i] % chars.length];
    return out;
  } catch {
    for (let i = 0; i < 18; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }
}

export function getVisitorId() {
  if (cachedVid) return cachedVid;
  try {
    const stored = String(localStorage.getItem(VID_STORAGE_KEY) || '').trim();
    if (/^[A-Za-z0-9_-]{8,40}$/.test(stored)) {
      cachedVid = stored;
      return cachedVid;
    }
    cachedVid = makeRandomVid();
    localStorage.setItem(VID_STORAGE_KEY, cachedVid);
    return cachedVid;
  } catch {
    cachedVid = makeRandomVid();
    return cachedVid;
  }
}

export function getDeviceType() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = String(navigator.userAgent || '');
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/iphone|ipod|android.*mobile|windows phone|blackberry|micromessenger|harmonyos|mobile/i.test(ua)) return 'mobile';
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    return Math.min(window.innerWidth || 0, window.innerHeight || 0) <= 640 ? 'mobile' : 'tablet';
  }
  return 'desktop';
}

function sendPayload(payload, keepalive = false) {
  if (typeof fetch !== 'function' || typeof location === 'undefined' || location.protocol === 'file:') return;
  try {
    fetch('/api/analytics/track', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: !!keepalive,
      headers: {
        'Content-Type': 'application/json',
        'x-campus': '1',
      },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {}
}

export function flushAnalytics(keepalive = false) {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!pendingCounts.size) return;
  const events = [];
  for (const [k, c] of pendingCounts) {
    if (c > 0) events.push({ k, c });
  }
  pendingCounts.clear();
  totalQueued = 0;
  if (!events.length) return;
  sendPayload({ vid: getVisitorId(), device: getDeviceType(), events }, keepalive);
}

export function trackFeature(key) {
  const k = String(key || '').trim();
  if (!k) return;
  const now = Date.now();
  const prev = lastHitAt.get(k) || 0;
  if (now - prev < DEDUPE_WINDOW_MS) return;
  lastHitAt.set(k, now);
  pendingCounts.set(k, (pendingCounts.get(k) || 0) + 1);
  totalQueued++;
  if (totalQueued >= 15) {
    flushAnalytics(false);
    return;
  }
  if (!flushTimer) {
    flushTimer = setTimeout(() => flushAnalytics(false), FLUSH_INTERVAL_MS);
  }
}

export function initCampusAnalytics() {
  if (inited) return;
  inited = true;
  sendPayload({ vid: getVisitorId(), device: getDeviceType(), visit: 1 }, false);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushAnalytics(true);
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => flushAnalytics(true));
  }
}
