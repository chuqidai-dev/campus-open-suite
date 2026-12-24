#!/usr/bin/env node
/**
 * Zero-dependency Node 20+ Full-UI Demo Server for Campus Open Suite Monorepo.
 * - Serves `apps/demo-campus/public/` at `/`, plus `/packages/*`, `/vendor/*`, `/docs/*`
 * - Auto-discovers drop-in maps (`/api/maps`) and community pixel outfits (`/api/outfits`)
 * - Provides zero-config in-memory demo endpoints & native RFC 6455 WebSocket (`/__online`)
 *   so the full FF-Flat UI (HUD, Minimap, Full Map, Activities, Profile, Community) runs cleanly with 0 errors.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const APP_DIR = path.dirname(__filename);
const REPO_ROOT = path.resolve(APP_DIR, '..', '..');
const PUBLIC_DIR = path.join(APP_DIR, 'public');
const PORT = parseInt(process.argv[2] || process.env.PORT || '8123', 10) || 8123;
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

const pad2 = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY = fmtDate(new Date());
const TOMORROW = fmtDate(new Date(Date.now() + 86400 * 1000));
const NEXT_WEEK = fmtDate(new Date(Date.now() + 4 * 86400 * 1000));

const SAMPLE_EVENTS = [
  {
    id: 'demo-evt-1', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'main_hall',
    title: '开源 3D 校园引擎与水彩渲染分享会', subtitle: 'Open Campus Tech Guild · 面向全校开放',
    organizer: 'Open Campus Tech Guild', category: 'lecture', eventDate: TODAY, timeRange: '14:30 - 16:30',
    venue: '中心图书馆 · 学术报告厅', locationText: '中心图书馆 · 学术报告厅',
    content: '现场拆解 #768 物理建筑玻璃、零闪烁 CozyTrees 与插卡式多校区扩展机制。',
    x: 0, z: -10, status: 'approved',
  },
  {
    id: 'demo-evt-2', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'pond_park',
    title: '镜湖日落音乐与 128×128 像素换装游园会', subtitle: 'Student Arts Collective · 亲水挑台',
    organizer: 'Student Arts Collective', category: 'club', eventDate: TOMORROW, timeRange: '17:00 - 19:30',
    venue: '镜湖亲水公园 · 东木挑台', locationText: '镜湖亲水公园 · 东木挑台',
    content: '黄昏草坪不插电弹唱 + 社区插卡像素校服现场征集评选。',
    x: -22, z: 22, status: 'approved',
  },
  {
    id: 'demo-evt-3', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'basketball',
    title: '秋季 3v3 校园篮球友谊赛', subtitle: 'Athletics Association · 标准蓝绿球场',
    organizer: 'Athletics Association', category: 'sports', eventDate: NEXT_WEEK, timeRange: '18:30 - 20:30',
    venue: '标准篮球场 · 1 号场地', locationText: '标准篮球场 · 1 号场地',
    content: '跨院系自由组队 3v3 友谊赛，欢迎现场围观助威。',
    x: -46, z: -22, status: 'approved',
  },
];

const DEMO_CLUBS = [
  { id: 1, name: '开源校园工坊社', slug: 'open-campus-guild', category: 'tech', memberCount: 42, desc: '水彩像素 3D 渲染、插卡地图包与 AI 建图工作流共创社团' },
  { id: 2, name: '镜湖像素服饰社', slug: 'pixel-fashion-lab', category: 'art', memberCount: 29, desc: '128×128 Q 版角色穿搭与 30 色校园和谐色盘设计社团' },
  { id: 3, name: '湖畔日落音乐社', slug: 'lakeside-acoustic', category: 'music', memberCount: 35, desc: '每周末镜湖东挑台不插电草坪音乐会' },
];

const DEMO_BOARDS = [
  { id: 'main_hall', name: '中心图书馆', postsCount: 3, desc: '学习打卡、开源技术分享与建筑共创讨论' },
  { id: 'pond_park', name: '镜湖亲水公园', postsCount: 2, desc: '校园摄影、日落打卡与社团游园活动' },
  { id: 'basketball', name: '标准篮球场', postsCount: 1, desc: '约球组队与校园运动赛事公告' },
];

function safeResolve(baseDir, reqRelPath) {
  const full = path.resolve(baseDir, '.' + reqRelPath);
  if (!full.startsWith(baseDir)) return null;
  return full;
}

function discoverDropInGames() {
  const gamesRoot = path.join(REPO_ROOT, 'packages', 'minigames-system', 'plugins');
  const out = [];
  if (!fs.existsSync(gamesRoot)) return out;
  for (const dirent of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.') || dirent.name.startsWith('_')) continue;
    const gameDir = path.join(gamesRoot, dirent.name);
    const mfPath = path.join(gameDir, 'manifest.json');
    if (!fs.existsSync(mfPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
      const id = String(m.id || dirent.name).trim().toLowerCase();
      const entryRel = String(m.entry || './index.js').trim();
      const entryFull = path.resolve(gameDir, entryRel);
      if (!entryFull.startsWith(gameDir + path.sep) || !fs.existsSync(entryFull)) continue;
      out.push({
        id,
        name: String(m.name || id),
        category: String(m.category || 'casual'),
        author: String(m.author || 'Community'),
        version: String(m.version || '1.0.0'),
        description: String(m.description || ''),
        entryUrl: '/' + path.relative(REPO_ROOT, entryFull).replace(/\\/g, '/'),
        exportName: String(m.exportName || 'createPlugin'),
      });
    } catch {}
  }
  return out;
}

function discoverDropInMaps() {
  const mapsRoot = path.join(REPO_ROOT, 'packages', 'map-system', 'maps');
  const out = [];
  if (!fs.existsSync(mapsRoot)) return out;
  for (const dirent of fs.readdirSync(mapsRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.') || dirent.name.startsWith('_')) continue;
    const mapDir = path.join(mapsRoot, dirent.name);
    const manifestPath = path.join(mapDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const id = String(m.id || dirent.name).trim().toLowerCase();
      const entryRel = String(m.entry || './index.js').trim();
      const entryFull = path.resolve(mapDir, entryRel);
      if (!entryFull.startsWith(mapDir + path.sep) || !fs.existsSync(entryFull)) continue;
      const normRel = path.relative(REPO_ROOT, entryFull).replace(/\\/g, '/');
      out.push({
        id,
        name: String(m.name || id),
        description: String(m.description || ''),
        author: String(m.author || 'Community'),
        version: String(m.version || '1.0.0'),
        exportName: String(m.exportName || 'buildWorld'),
        moduleUrl: '/' + normRel,
      });
    } catch {}
  }
  out.sort((a, b) => (a.id === 'starter-template' ? -1 : b.id === 'starter-template' ? 1 : a.id.localeCompare(b.id)));
  return out;
}

function discoverDropInOutfits() {
  const outfitsRoot = path.join(REPO_ROOT, 'packages', 'avatar-studio', 'outfits');
  const out = [];
  if (!fs.existsSync(outfitsRoot)) return out;
  for (const dirent of fs.readdirSync(outfitsRoot, { withFileTypes: true })) {
    if (!dirent.isFile() || !dirent.name.endsWith('.json') || dirent.name.startsWith('_')) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(outfitsRoot, dirent.name), 'utf8'));
      if (!parsed || !parsed.id || !parsed.cfg || typeof parsed.cfg !== 'object') continue;
      out.push(parsed);
    } catch {}
  }
  out.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return out;
}

function sendJson(res, obj, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(JSON.stringify(obj));
}

function makeWsFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  if (len < 126) {
    return Buffer.concat([Buffer.from([0x81, len]), payload]);
  }
  const hdr = Buffer.alloc(4);
  hdr[0] = 0x81; hdr[1] = 126; hdr.writeUInt16BE(len, 2);
  return Buffer.concat([hdr, payload]);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const p = decodeURIComponent(url.pathname);

  // Core & Plug-in Discovery APIs
  if (p === '/api/health') return sendJson(res, { ok: true, suite: 'campus-open-suite', version: '1.3.0', workflow: 'v4.6' });
  if (p === '/api/maps') return sendJson(res, { ok: true, maps: discoverDropInMaps() });
  if (p === '/api/outfits') return sendJson(res, { ok: true, outfits: discoverDropInOutfits() });
  if (p === '/api/games') return sendJson(res, { ok: true, games: discoverDropInGames() });
  if (p === '/api/events') return sendJson(res, { ok: true, events: SAMPLE_EVENTS, canAdmin: false });

  // Zero-config Demo Endpoints for Full UI (zero 404s on local open-source demo)
  if (p === '/api/me') return sendJson(res, { ok: true, user: null, loggedIn: false, demoMode: true });
  if (p === '/api/friends') return sendJson(res, { ok: true, friends: [], incoming: [], outgoing: [] });
  if (p === '/api/boards') return sendJson(res, { ok: true, boards: DEMO_BOARDS });
  if (p === '/api/state' || p === '/api/lang') return sendJson(res, { ok: true });
  if (p === '/api/wardrobe') return sendJson(res, { ok: true, unlockedIds: [], stats: { pomos: 0, streakDays: 0 }, outfit: null, demoMode: true });
  if (p === '/api/deco') return sendJson(res, { ok: true, unlockedIds: [], stats: { pomos: 0, streakDays: 0 }, demoMode: true });
  if (p === '/api/study/summary' || p === '/api/study/goals' || p === '/api/study/habits') {
    return sendJson(res, { ok: true, goals: [], habits: [], rooms: [], streak: 0, todayPomos: 0, demoMode: true });
  }
  if (p === '/api/vc/my-cabin') return sendJson(res, { ok: true, cabin: null, demoMode: true });
  if (p === '/api/bug-report/mine' || p === '/api/materials/mine' || p === '/api/violation-report/mine') {
    return sendJson(res, { ok: true, items: [], unread: 0 });
  }
  if (p === '/api/studio-cloud/page') {
    return sendJson(res, { ok: true, items: discoverDropInOutfits(), total: discoverDropInOutfits().length, page: 1 });
  }
  if (p === '/api/vc/bootstrap') {
    return sendJson(res, { ok: true, clubs: DEMO_CLUBS, myClubs: [], plaza: { online: 1 }, demoMode: true });
  }
  if (p === '/api/vc/clubs') return sendJson(res, { ok: true, clubs: DEMO_CLUBS });
  if (p === '/api/vc/plaza') return sendJson(res, { ok: true, rooms: [], featuredClubs: DEMO_CLUBS });
  if (p === '/api/vc/props' || p === '/api/vc/room-templates') return sendJson(res, { ok: true, items: [], templates: [] });
  if (p.startsWith('/api/')) return sendJson(res, { ok: true, demoMode: true, items: [] });

  let filePath = null;
  if (p === '/' || p === '/index.html') {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  } else if (p.startsWith('/packages/') || p.startsWith('/vendor/') || p.startsWith('/docs/')) {
    filePath = safeResolve(REPO_ROOT, p);
  } else {
    filePath = safeResolve(PUBLIC_DIR, p);
  }

  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(filePath).pipe(res);
});

// Minimal native RFC 6455 WebSocket upgrade on /__online so real HUD online counter works with 0 errors
const wsClients = new Set();
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  const id = `demo-${Math.random().toString(36).slice(2, 8)}`;
  wsClients.add(socket);
  try {
    socket.write(makeWsFrame(JSON.stringify({ t: 'w', id, c: wsClients.size, cd: { world: 0, map: 0 } })));
  } catch {}
  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

server.listen(PORT, HOST, () => {
  console.log(`Campus Open Suite Full-UI Server listening at http://${HOST}:${PORT}/`);
});
