#!/usr/bin/env node
/**
 * fetch_landmark_refs.mjs — Local-only reference photo fetcher (Wikimedia Commons + Bing Images)
 * Automatically filters stock-watermark hosts and saves clean JPG/PNGs to your gitignored `raw_assets/` folder.
 *
 * PRIVACY REMINDER: Downloaded photos MUST stay in your local gitignored `raw_assets/` folder and MUST NEVER be committed.
 *
 * Usage:
 *   node packages/workflow-tools/src/fetch_landmark_refs.mjs --q="Campus Main Gate" --out="raw_assets/my-campus/01_gate" --max=4
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const getArg = (name, def = '') => {
  const pref = `--${name}=`;
  const hit = argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length).trim() : def;
};
const query = getArg('q');
const outDir = getArg('out');
const maxN = Math.max(1, Math.min(8, parseInt(getArg('max', '4'), 10) || 4));
if (!query || !outDir) {
  console.error('Usage: node packages/workflow-tools/src/fetch_landmark_refs.mjs --q="<query>" --out="raw_assets/<id>/<dir>" [--max=4]');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const BAD_HOSTS = /vcg\.com|shutterstock|gettyimages|dreamstime|58pic|nipic|699pic|veer\.com|istockphoto|alamy|123rf|depositphotos|stock\.tuchong|tukuppt|ibaotu|huaban|duitang|redocn|nximg|huitu|quanjing|hellorf|photophoto|ooopic|pic\.vjshi|logo|icon|avatar/i;

async function searchWikimedia(q) {
  const urls = [];
  try {
    const api = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|size|mime&format=json`;
    const r = await fetch(api, { headers: { 'User-Agent': 'CampusOpenSuite/1.5 (https://github.com/chuqidai-dev/campus-open-suite)' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return urls;
    const j = await r.json();
    for (const p of Object.values(j?.query?.pages || {})) {
      const ii = p?.imageinfo?.[0];
      if (!ii?.url || !/^image\/(jpeg|png|webp)$/.test(ii.mime || '')) continue;
      if ((ii.width || 0) < 500 || (ii.height || 0) < 320) continue;
      if (/logo|seal|emblem|flag|map|svg|badge|icon/i.test(p.title || '')) continue;
      urls.push({ url: ii.url, source: 'wikimedia', title: p.title || '', w: ii.width, h: ii.height });
    }
  } catch {}
  return urls;
}

async function searchBingImages(q) {
  const urls = [];
  for (const host of ['https://cn.bing.com', 'https://www.bing.com']) {
    try {
      const u = `${host}/images/search?q=${encodeURIComponent(q)}&form=HDRSC2&first=1`;
      const r = await fetch(u, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) continue;
      const html = await r.text();
      for (const m of html.matchAll(/murl&quot;:&quot;(https?:\/\/[^&"]+)&quot;/g)) {
        const imgUrl = m[1].replace(/\\u002f/gi, '/');
        if (BAD_HOSTS.test(imgUrl)) continue;
        if (!/\.(jpg|jpeg|png|webp)(\?|$)/i.test(imgUrl) && /baidu\.com\/it\/u=|sinaimg|qpic\.cn|edu\.cn/i.test(imgUrl) === false) continue;
        urls.push({ url: imgUrl, source: 'bing', title: q });
      }
      if (urls.length >= 6) break;
    } catch {}
  }
  return urls;
}

function detectExt(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return '.webp';
  return null;
}

const cands = [...(await searchWikimedia(query)), ...(await searchBingImages(query))];
const seen = new Set();
const saved = [];
let idx = 1;
for (const c of cands) {
  if (saved.length >= maxN) break;
  if (seen.has(c.url)) continue;
  seen.add(c.url);
  try {
    const r = await fetch(c.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Referer': 'https://cn.bing.com/' },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) continue;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 28000 || buf.length > 12_000_000) continue;
    const ext = detectExt(buf);
    if (!ext || ext === '.webp') continue;
    const fname = `ref_${String(idx++).padStart(2, '0')}_${c.source}${ext}`;
    const fp = path.join(outDir, fname);
    fs.writeFileSync(fp, buf);
    saved.push({ file: fp, source: c.source, url: c.url, bytes: buf.length });
  } catch {}
}

console.log(JSON.stringify({ query, outDir, foundCandidates: cands.length, savedCount: saved.length, saved }, null, 2));
