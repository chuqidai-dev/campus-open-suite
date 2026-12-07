// 上线用服务器：提供 dist/ 里的混淆后 3D 校园静态文件（同时兼容 / 与 /demo3d/ 路径）+ 防扒站拦截 + 账号论坛接口 + 联机。
// 用法：在 campus 目录先 node tools/build.js，再 node tools/server.js
// 环境变量：PORT（默认 8080） HOST（默认 0.0.0.0） CAMPUS_DB（数据库路径）
//          SECURE_COOKIE=1（走 https 时必须设）  ONLINE_TRUST_PROXY=1（放在 nginx 等反向代理后面时）
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 13)) { console.error('需要 Node.js 22.13 或更新的版本，当前是 ' + process.version); process.exit(1); }
const online = require('./online.js'), shooterOnline = require('../../minigames-system/shooter/server/shooter-online.js'), api = require('./api.js');
const root = path.resolve(process.env.CAMPUS_DIST || path.join(__dirname, '..', 'dist'));
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('没有找到 dist/index.html，请先运行 node tools/build.js'); process.exit(1); }
const port = +(process.env.PORT || 8080), host = process.env.HOST || '0.0.0.0';
const trustProxy = process.env.ONLINE_TRUST_PROXY === '1';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://o.alicdn.com https://g.alicdn.com https://x.alicdn.com https://*.alicdn.com https://*.aliyuncs.com; style-src 'self' 'unsafe-inline' https://*.alicdn.com https://*.aliyuncs.com; img-src 'self' data: blob: https://*.alicdn.com https://*.aliyuncs.com; font-src 'self' data: https://*.alicdn.com https://*.aliyuncs.com; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' ws: wss: https:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
};

// 常见整站克隆器 / 扒站工具 UA 拦截特征
const SCRAPER_UA_RE = /(httrack|teleport|webcopier|sitesucker|cyotekwebcopy|offline\s*explorer|webzip|scrapy|wget\/|pycurl|go-http-client|java\/|libwww-perl)/i;

// 静态资源防突发拖库限流（合并打包后正常玩家打开页面仅约 10 个请求；单 IP 10 秒超过 260 次静态拉取则临时限流）
const staticHits = new Map();
function isStaticBurstLimited(ip) {
  const now = Date.now();
  let rec = staticHits.get(ip);
  if (!rec || now - rec.t0 > 10000) {
    rec = { t0: now, n: 0 };
    staticHits.set(ip, rec);
    if (staticHits.size > 5000) {
      for (const [k, v] of staticHits) if (now - v.t0 > 10000) staticHits.delete(k);
    }
  }
  rec.n++;
  return rec.n > 260;
}

// 启动时仅对入口 HTML 等小文件做内存缓存（< 4MB），大包/chunks/贴图仅建立毫秒级磁盘元数据索引并优先复用预压 .gz 流式直出；
// 彻底杜绝高并发发版后 dist/ 积压导致 1.6GB 服务器 OOM 死机，同时完整保留 0 秒静态热重载与 15 分钟旧哈希宽限。
const HOT_MEM_MAX_BYTES = 256 * 1024;
const HOT_MEM_TOTAL_CAP = 4 * 1024 * 1024;
const HASHED_KEEP_RE = /^\/(?:vendor\/|chunks\/|(?:app|bj1|nekketsu\/nk)\.[0-9a-f]+\.(?:js|css)$)/;
const OLD_HASH_GRACE_MS = 15 * 60 * 1000;
let cache = new Map();
const retiredHashed = new Map(); // rel -> { entry, expiresAt }
let staticReloadCount = 0;
let lastReloadedAt = 0;
let activeBundleName = '';

function buildStaticCacheFromDisk(rootDir) {
  const next = new Map();
  let bundle = '';
  let memBytes = 0;
  (function load(dir) {
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      if (st.isDirectory()) { load(full); continue; }
      if (f.endsWith('.gz')) continue;
      const ext = path.extname(f).toLowerCase();
      const rel = '/' + path.relative(rootDir, full).split(path.sep).join('/');
      const compressible = /\.(js|mjs|css|html|json|svg)$/.test(ext);
      const etag = '"' + crypto.createHash('sha1').update(`${rel}:${st.size}:${Math.floor(st.mtimeMs)}`).digest('base64url').slice(0, 16) + '"';
      const gzFull = full + '.gz';
      let gzSize = 0;
      try {
        const gst = fs.statSync(gzFull);
        if (gst.isFile() && gst.mtimeMs >= st.mtimeMs - 2000) gzSize = gst.size;
      } catch {}

      const prev = cache.get(rel);
      const isHotEntry = rel === '/index.html' || (compressible && st.size <= HOT_MEM_MAX_BYTES && !HASHED_KEEP_RE.test(rel));
      if (isHotEntry && memBytes + st.size <= HOT_MEM_TOTAL_CAP) {
        if (prev && prev.body && prev.size === st.size && prev.mtimeMs === st.mtimeMs) {
          next.set(rel, prev);
          memBytes += st.size;
          continue;
        }
        const body = fs.readFileSync(full);
        const gz = compressible ? zlib.gzipSync(body, { level: 6 }) : null;
        const br = (rel === '/index.html' && compressible)
          ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
          : null;
        next.set(rel, {
          full,
          gzFull: gzSize > 0 ? gzFull : '',
          size: st.size,
          gzSize,
          mtimeMs: st.mtimeMs,
          body,
          gz,
          br,
          type: mime[ext] || 'application/octet-stream',
          etag,
        });
        memBytes += st.size;
      } else {
        next.set(rel, {
          full,
          gzFull: gzSize > 0 ? gzFull : '',
          size: st.size,
          gzSize,
          mtimeMs: st.mtimeMs,
          body: null,
          gz: null,
          br: null,
          type: mime[ext] || 'application/octet-stream',
          etag,
        });
      }
    }
  })(rootDir);
  if (!next.has('/index.html')) {
    throw new Error('dist/index.html missing during static reload');
  }
  const idxEntry = next.get('/index.html');
  const idxHtml = (idxEntry.body || fs.readFileSync(idxEntry.full)).toString('utf8');
  const m = idxHtml.match(/app\.[0-9a-f]+\.js/);
  if (m) bundle = m[0];
  return { next, bundle };
}

function reloadStaticCache(reason = 'manual') {
  const t0 = Date.now();
  const { next, bundle } = buildStaticCacheFromDisk(root);
  const now = Date.now();
  // 仅保留仍在磁盘上的旧哈希元数据或小文件，避免热重载在内存中囤积旧包 Buffer
  for (const [rel, entry] of cache.entries()) {
    if (!next.has(rel) && HASHED_KEEP_RE.test(rel) && entry.body) {
      retiredHashed.set(rel, { entry, expiresAt: now + OLD_HASH_GRACE_MS });
    }
  }
  for (const [rel, rec] of retiredHashed.entries()) {
    if (next.has(rel) || rec.expiresAt <= now) retiredHashed.delete(rel);
  }
  cache = next;
  activeBundleName = bundle;
  staticReloadCount++;
  lastReloadedAt = now;
  const ms = Date.now() - t0;
  console.log(`[hot-reload] 静态包热重载完成 (${reason}) | 索引 ${cache.size} 个 | 入口 ${bundle || '-'} | ${ms}ms | 第 ${staticReloadCount} 次`);
  return { ok: true, fileCount: cache.size, bundle, retiredCount: retiredHashed.size, reloadCount: staticReloadCount, ms };
}

function isDirectLoopback(req) {
  if (req.headers['x-forwarded-for'] || req.headers['x-real-ip']) return false;
  const ra = String(req.socket?.remoteAddress || '');
  return ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
}

{
  const initRes = buildStaticCacheFromDisk(root);
  cache = initRes.next;
  activeBundleName = initRes.bundle;
  lastReloadedAt = Date.now();
}

const clientIp = (req) => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';

const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  // 仅允许本机回环直连（严禁经反代或外网）触发纯前端静态包 0 秒热重载，绝不踢下线任何在线玩家
  if (p === '/_internal/reload-static' && req.method === 'POST') {
    if (!isDirectLoopback(req)) {
      res.writeHead(403, { ...SEC, 'Content-Type': 'application/json; charset=utf-8' });
      return res.end('{"ok":false,"error":"loopback_only"}');
    }
    try {
      const info = reloadStaticCache('http-loopback');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(info));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: err?.message || 'reload_failed' }));
    }
  }
  if (p === '/_internal/runtime-info' && req.method === 'GET') {
    if (!isDirectLoopback(req)) {
      res.writeHead(403, { ...SEC, 'Content-Type': 'application/json; charset=utf-8' });
      return res.end('{"ok":false,"error":"loopback_only"}');
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, pid: process.pid, bundle: activeBundleName, fileCount: cache.size, reloadCount: staticReloadCount, lastReloadedAt }));
  }
  if (p.startsWith('/api/')) return void api.handle(req, res, p);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SEC); return res.end(); }

  const ua = String(req.headers['user-agent'] || '');
  const reqIp = clientIp(req);
  if (SCRAPER_UA_RE.test(ua)) {
    if (api.recordSecurityEvent) {
      api.recordSecurityEvent({ kind: 'scraper_ua', category: 'scrape', severity: 'orange', title: '整站爬虫 / 扒站 UA 拦截', ip: reqIp, target: p.slice(0, 80), detail: ua.slice(0, 140) });
    }
    res.writeHead(403, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('forbidden');
  }
  if (isStaticBurstLimited(reqIp)) {
    if (api.recordSecurityEvent) {
      api.recordSecurityEvent({ kind: 'static_burst', category: 'scrape', severity: 'red', title: '静态资源突发拖库限流', ip: reqIp, target: p.slice(0, 80), detail: '10秒内静态请求超 260 次' });
    }
    res.writeHead(429, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('too many requests');
  }

  // 兼容 / 与 /demo3d/* 两种访问路径
  if (p === '/' || p === '/demo3d' || p === '/demo3d/') p = '/index.html';
  else if (p.startsWith('/demo3d/')) p = p.slice(7);

  // 禁止外部直接下载内部配置文件或源码映射
  if (p === '/plan-boards.js' || p === '/forum-config.js' || p === '/ai-rules.json' || p.endsWith('.map')) {
    res.writeHead(404, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('not found');
  }

  // 防盗链与防地址栏直接打开另存 .js 脚本包：
  // 1) 跨站盗链（Sec-Fetch-Site: cross-site）一律拒绝；
  // 2) 在浏览器地址栏直接导航访问 .js/.css（Sec-Fetch-Dest: document）拒绝返回源码包。
  const fetchSite = req.headers['sec-fetch-site'];
  const fetchDest = req.headers['sec-fetch-dest'];
  if (p !== '/index.html') {
    if (fetchSite === 'cross-site') {
      if (api.recordSecurityEvent) {
        api.recordSecurityEvent({ kind: 'hotlink_cross_site', category: 'scrape', severity: 'low', title: '跨站盗链拦截', ip: reqIp, target: p.slice(0, 80), detail: String(req.headers.referer || '').slice(0, 120) });
      }
      res.writeHead(403, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('forbidden');
    }
    if (/\.(js|mjs|css)$/i.test(p) && fetchDest === 'document') {
      if (api.recordSecurityEvent) {
        api.recordSecurityEvent({ kind: 'direct_bundle_probe', category: 'scrape', severity: 'orange', title: '地址栏直访脚本源码拦截', ip: reqIp, target: p.slice(0, 80), detail: ua.slice(0, 100) });
      }
      res.writeHead(403, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('forbidden');
    }
  }

  let f = cache.get(p);
  if (!f) {
    const ret = retiredHashed.get(p);
    if (ret && ret.expiresAt > Date.now()) f = ret.entry;
  }
  if (!f) { res.writeHead(404, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
  const isLongTermHashed = p.startsWith('/vendor/') || p.startsWith('/chunks/') || /^\/(app|bj1|nekketsu\/nk)\.[0-9a-f]+\.(js|css)$/.test(p);
  const isStaticAsset = p.startsWith('/assets/') || p.startsWith('/nekketsu/assets/');
  const cachePolicy = isLongTermHashed
    ? 'public, max-age=31536000, immutable'
    : (isStaticAsset ? 'public, max-age=604800, immutable' : 'no-cache');
  const h = { ...SEC, 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': cachePolicy };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
  const ae = req.headers['accept-encoding'] || '';
  if (f.body) {
    const useBr = f.br && /\bbr\b/.test(ae);
    const useGz = !useBr && f.gz && /\bgzip\b/.test(ae);
    if (useBr) { h['Content-Encoding'] = 'br'; h.Vary = 'Accept-Encoding'; }
    else if (useGz) { h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; }
    const body = useBr ? f.br : useGz ? f.gz : f.body;
    h['Content-Length'] = body.length;
    res.writeHead(200, h);
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  // 大包 / 图片等走磁盘流式零内存占用发送（优先直出预压 .gz）
  const useDiskGz = !!(f.gzFull && f.gzSize > 0 && /\bgzip\b/.test(ae));
  const diskPath = useDiskGz ? f.gzFull : f.full;
  if (useDiskGz) { h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; }
  h['Content-Length'] = useDiskGz ? f.gzSize : f.size;
  if (req.method === 'HEAD') { res.writeHead(200, h); return res.end(); }
  const stream = fs.createReadStream(diskPath);
  stream.on('open', () => { res.writeHead(200, h); });
  stream.on('error', () => {
    if (!res.headersSent) { res.writeHead(404, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found'); }
    else { res.destroy(); }
  });
  stream.pipe(res);
});
online.attach(server, api);
shooterOnline.attach(server, api);
if (process.platform !== 'win32') {
  process.on('SIGHUP', () => {
    try { reloadStaticCache('SIGHUP'); } catch (e) { console.error('[hot-reload] SIGHUP 失败:', e?.message || e); }
  });
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(); try { if (api.flushPendingStates) api.flushPendingStates(); } catch (e) {} try { if (api.analytics) api.analytics.flushNow(); } catch (e) {} try { api.db.close(); } catch (e) {} process.exit(0); });
server.listen(port, host, () => console.log('上线服务器已启动 http://' + host + ':' + port + '  静态文件 ' + cache.size + ' 个'));
