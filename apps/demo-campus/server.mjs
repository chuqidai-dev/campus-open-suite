#!/usr/bin/env node
/**
 * Zero-dependency Node 20+ Demo Server for Campus Open Suite Monorepo.
 * Serves `apps/demo-campus/public/` at `/`, plus `/packages/*` and `/vendor/*` ESM modules,
 * and exposes clean sample `/api/health` & `/api/events` endpoints.
 */
import http from 'node:http';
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

const SAMPLE_EVENTS = [
  {
    id: 'demo-evt-1', campusId: 'starter-template', poiId: 'central_hall',
    title: '开源 3D 校园引擎与水彩渲染分享会', organizer: 'Open Campus Tech Guild',
    category: 'lecture', locationText: '中心主教学楼 · 报告厅', x: 0, z: -26, status: 'approved',
  },
  {
    id: 'demo-evt-2', campusId: 'starter-template', poiId: 'water_park',
    title: '湖畔日落音乐与像素换装游园会', organizer: 'Student Arts Collective',
    category: 'club', locationText: '镜湖亲水公园 · 东木挑台', x: 0, z: 24, status: 'approved',
  },
  {
    id: 'demo-evt-3', campusId: 'starter-template', poiId: 'sports_field',
    title: '校园荧光夜跑打卡活动', organizer: 'Athletics Association',
    category: 'sports', locationText: '标准运动场 · 跑道起点', x: 48, z: 48, status: 'approved',
  },
];

function safeResolve(baseDir, reqRelPath) {
  const full = path.resolve(baseDir, '.' + reqRelPath);
  if (!full.startsWith(baseDir)) return null;
  return full;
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

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const p = decodeURIComponent(url.pathname);

  if (p === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, suite: 'campus-open-suite', version: '1.1.0' }));
    return;
  }
  if (p === '/api/maps') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ ok: true, maps: discoverDropInMaps() }));
    return;
  }
  if (p === '/api/outfits') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ ok: true, outfits: discoverDropInOutfits() }));
    return;
  }
  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, events: SAMPLE_EVENTS }));
    return;
  }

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
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Campus Open Suite Demo Server listening at http://${HOST}:${PORT}/`);
});
