#!/usr/bin/env node
/**
 * build_campus_base.mjs —— 通用多源多时段卫星 + OSM Stage 3A 基座一键构建器
 *
 * 融合多校多源多时段实测建校经验：
 *   1. OSM Overpass 精准拉取（含 multipolygon 内外环拼接、building:part 去重、分类/层高推断、自动操场/球场 OBB 拟合）；
 *   2. 四源多时段真北 1.0m/px 卫星底图（Tencent 盛夏 z17 + Amap 冬季落叶 z18 + Bing 深秋 z17 + Esri 初春 z17），
 *      全局共享原子化瓦片缓存（并发安全，海淀/沙河/良乡高校高度复用瓦片）；
 *   3. 2m 精度四源融合地表 + 真实树种提取（仅限校内红线 + 飞地）；
 *   4. 调用 _shared/campus-block-lawns.js (v5.0/v6.0) 预编译 1m 尺规矢量草坪多边形（0 盲撒绿篱）；
 *   5. 紧凑纯净矩形沙盘 + 校外极简灰模（0xc5cbc7 底盘，零绿地/零树，Liang-Barsky 严格裁切校外道路）；
 *   6. 输出两张带 100m 坐标刻度的高清验真拼板（4-season 对齐图 + 3 联合成预览图）与 3 机位 verify_shot 配置；
 *   7. 支持 raw_assets/<id>/00_macro/<id>_spec.json 逐校精修覆盖（校门原点/红线/飞地/卫星微偏/补楼/删楼/高度/操场/球场/硬质广场/传送点）。
 *
 * 用法：
 *   node packages/workflow-tools/src/build_campus_base.mjs --id=ruc [--skip-osm] [--skip-sat] [--fetch-only] [--approve]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, TOOLS_DIR, IS_MONOREPO } from './_env.mjs';

const argv = process.argv.slice(2);
const getArg = (name, def = null) => {
  const pref = `--${name}=`;
  const hit = argv.find((a) => a.startsWith(pref));
  if (hit) return hit.slice(pref.length);
  const idx = argv.indexOf(`--${name}`);
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) return argv[idx + 1];
  return def;
};
const hasFlag = (name) => argv.includes(`--${name}`);

const CAMPUS_ROOT = path.resolve(String(getArg('root', REPO_ROOT)));
const DEMO_DIR = IS_MONOREPO ? path.join(CAMPUS_ROOT, 'packages', 'map-system') : path.join(CAMPUS_ROOT, 'demo3d');
const SHARED_DIR = IS_MONOREPO ? path.join(CAMPUS_ROOT, 'packages', 'map-system', 'src', 'base-world') : path.join(DEMO_DIR, 'maps', '_shared');
const TILE_CACHE_ROOT = path.join(os.tmpdir(), 'campus_sat_tiles_cache');

const mapId = String(getArg('id', getArg('map', ''))).trim().toLowerCase();
if (!mapId || !/^[a-z][a-z0-9_-]{1,28}$/.test(mapId)) {
  console.error('Usage: build_campus_base.mjs --id=<campus_id> [--skip-osm] [--skip-sat] [--fetch-only] [--approve]');
  process.exit(1);
}
const skipOsm = hasFlag('skip-osm');
const skipSat = hasFlag('skip-sat');
const fetchOnly = hasFlag('fetch-only');
const approveLock = hasFlag('approve');
const skipVerify = hasFlag('skip-verify');
const noCloudSync = hasFlag('no-cloud-sync');
const osmOnly = hasFlag('osm-only');
const forceAutoAlign = hasFlag('auto-align');
const noAutoAlign = hasFlag('no-auto-align');

const pascal = mapId.split(/[_-]+/).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join('');
const mapDir = path.join(DEMO_DIR, 'maps', mapId);
const zonesDir = path.join(mapDir, 'zones');
const specsDir = path.join(mapDir, 'specs');
const reviewDir = path.join(specsDir, 'review');
const macroDir = path.join(CAMPUS_ROOT, 'raw_assets', mapId, '00_macro');
const osmRawPath = path.join(macroDir, `${mapId}_osm_raw.json`);
const specPath = getArg('spec', path.join(macroDir, `${mapId}_spec.json`));

fs.mkdirSync(macroDir, { recursive: true });
fs.mkdirSync(zonesDir, { recursive: true });
fs.mkdirSync(reviewDir, { recursive: true });

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ================= 1. 读取北京高校清单与可选单校 spec =================
const bjCfgMod = await import(pathToFileURL(path.join(DEMO_DIR, 'beijing', 'beijing-config.js')).href);
const univEntry = (bjCfgMod.BEIJING_UNIVERSITIES || []).find((u) => u.id === mapId) || null;
const spec = fs.existsSync(specPath) ? JSON.parse(fs.readFileSync(specPath, 'utf8')) : {};
const mapName = spec.mapName || (univEntry ? (univEntry.shortName.includes('·') ? `${univEntry.name}（${univEntry.shortName.split('·')[1].trim()}）` : univEntry.name) : mapId);
const shortName = spec.shortName || univEntry?.shortName || mapName;

// ================= 2. WGS-84 ↔ GCJ-02 与 Web Mercator =================
function _tLat(x, y) {
  let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
  r += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  return r;
}
function _tLon(x, y) {
  let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
  r += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
  return r;
}
function wgs2gcj(lat, lon) {
  const a = 6378245.0, ee = 0.00669342162296594323;
  let dLat = _tLat(lon - 105.0, lat - 35.0);
  let dLon = _tLon(lon - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtM = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtM)) * Math.PI);
  dLon = (dLon * 180.0) / ((a / sqrtM) * Math.cos(radLat) * Math.PI);
  return { lat: lat + dLat, lon: lon + dLon };
}
function ll2tileFloat(lat, lon, z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return { x, y };
}
function toQuadKey(tx, ty, z) {
  let qk = '';
  for (let i = z; i > 0; i--) {
    let d = 0;
    const m = 1 << (i - 1);
    if (tx & m) d += 1;
    if (ty & m) d += 2;
    qk += d;
  }
  return qk;
}

// ================= 3. 几何辅助 =================
function signedArea(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}
function cleanRing(pts, eps = 0.08) {
  const out = [];
  for (const p of pts || []) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > eps) out.push(p);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < eps) {
    out.pop();
  }
  return out;
}
function polyBBox(pts) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}
function polyCentroid(pts) {
  let sx = 0, sz = 0;
  for (const [x, z] of pts) { sx += x; sz += z; }
  return pts.length ? [sx / pts.length, sz / pts.length] : [0, 0];
}
function ptInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}
function distPtSegSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return (px - (ax + t * dx)) ** 2 + (pz - (az + t * dz)) ** 2;
}
function distPtPoly(x, z, poly) {
  let best = Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const d2 = distPtSegSq(x, z, a[0], a[1], b[0], b[1]);
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}
function clipSegToRect(x0, z0, x1, z1, r) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dz = z1 - z0;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  if (
    clip(-dx, x0 - r.minX) && clip(dx, r.maxX - x0) &&
    clip(-dz, z0 - r.minZ) && clip(dz, r.maxZ - z0)
  ) {
    return [[round1(x0 + t0 * dx), round1(z0 + t0 * dz)], [round1(x0 + t1 * dx), round1(z0 + t1 * dz)]];
  }
  return null;
}
function clipPolylineToRect(pts, r) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegToRect(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r);
    if (!seg) {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
      continue;
    }
    if (!cur.length) cur.push(seg[0], seg[1]);
    else {
      const last = cur[cur.length - 1];
      if (Math.hypot(last[0] - seg[0][0], last[1] - seg[0][1]) < 0.25) cur.push(seg[1]);
      else {
        if (cur.length >= 2) runs.push(cur);
        cur = [seg[0], seg[1]];
      }
    }
  }
  if (cur.length >= 2) runs.push(cur);
  return runs;
}
function clipPolylineExactToPolys(pts, polys, wantInside, minLen = 2.0) {
  if (!Array.isArray(pts) || pts.length < 2 || !Array.isArray(polys) || !polys.length) return [];
  const inAny = (x, z) => {
    for (let i = 0; i < polys.length; i++) if (ptInPoly(x, z, polys[i])) return true;
    return false;
  };
  const segHits = (ax, az, bx, bz) => {
    const ts = [0, 1];
    const dx = bx - ax, dz = bz - az;
    for (let pi = 0; pi < polys.length; pi++) {
      const poly = polys[pi];
      for (let i = 0; i < poly.length; i++) {
        const c = poly[i], d = poly[(i + 1) % poly.length];
        const ex = d[0] - c[0], ez = d[1] - c[1];
        const denom = dx * ez - dz * ex;
        if (Math.abs(denom) < 1e-9) continue;
        const t = ((c[0] - ax) * ez - (c[1] - az) * ex) / denom;
        const u = ((c[0] - ax) * dz - (c[1] - az) * dx) / denom;
        if (t > 1e-5 && t < 1 - 1e-5 && u >= -1e-6 && u <= 1 + 1e-6) ts.push(t);
      }
    }
    ts.sort((a, b) => a - b);
    const out = [ts[0]];
    for (let i = 1; i < ts.length; i++) if (ts[i] - out[out.length - 1] > 1e-4) out.push(ts[i]);
    return out;
  };
  const runs = [];
  let cur = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const ts = segHits(x0, z0, x1, z1);
    for (let k = 0; k < ts.length - 1; k++) {
      const t0 = ts[k], t1 = ts[k + 1];
      const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0;
      const bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
      const inside = inAny((ax + bx) * 0.5, (az + bz) * 0.5);
      if (inside === wantInside) {
        const pa = [round1(ax), round1(az)], pb = [round1(bx), round1(bz)];
        if (!cur.length) cur.push(pa);
        else if (Math.hypot(pa[0] - cur[cur.length - 1][0], pa[1] - cur[cur.length - 1][1]) > 0.25) {
          if (cur.length >= 2) runs.push(cur);
          cur = [pa];
        }
        if (Math.hypot(pb[0] - cur[cur.length - 1][0], pb[1] - cur[cur.length - 1][1]) > 0.05) cur.push(pb);
      } else {
        if (cur.length >= 2) runs.push(cur);
        cur = [];
      }
    }
  }
  if (cur.length >= 2) runs.push(cur);
  return runs.filter((r) => {
    let L = 0;
    for (let i = 1; i < r.length; i++) L += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
    return L >= minLen;
  });
}
// Sutherland-Hodgman 多边形裁切至紧凑矩形沙盘（防校外运河/大建筑伸出沙盘边界）
function clipPolyToRect(pts, r) {
  if (!Array.isArray(pts) || pts.length < 3) return [];
  const clipEdge = (poly, inside, intersect) => {
    if (!poly.length) return [];
    const out = [];
    let s = poly[poly.length - 1];
    let sIn = inside(s);
    for (let i = 0; i < poly.length; i++) {
      const e = poly[i];
      const eIn = inside(e);
      if (eIn) {
        if (!sIn) out.push(intersect(s, e));
        out.push(e);
      } else if (sIn) {
        out.push(intersect(s, e));
      }
      s = e; sIn = eIn;
    }
    return out;
  };
  let cur = pts;
  cur = clipEdge(cur, (p) => p[0] >= r.minX, (a, b) => [round1(r.minX), round1(a[1] + ((b[1] - a[1]) * (r.minX - a[0])) / ((b[0] - a[0]) || 1e-9))]);
  cur = clipEdge(cur, (p) => p[0] <= r.maxX, (a, b) => [round1(r.maxX), round1(a[1] + ((b[1] - a[1]) * (r.maxX - a[0])) / ((b[0] - a[0]) || 1e-9))]);
  cur = clipEdge(cur, (p) => p[1] >= r.minZ, (a, b) => [round1(a[0] + ((b[0] - a[0]) * (r.minZ - a[1])) / ((b[1] - a[1]) || 1e-9)), round1(r.minZ)]);
  cur = clipEdge(cur, (p) => p[1] <= r.maxZ, (a, b) => [round1(a[0] + ((b[0] - a[0]) * (r.maxZ - a[1])) / ((b[1] - a[1]) || 1e-9)), round1(r.maxZ)]);
  return cleanRing(cur, 0.15);
}
// 2D SAT 旋转矩形重叠检测（球场去重，shrink>0 允许极小贴边余量）
function obbOverlap(a, b, shrink = 0.6) {
  const mkCorners = (o) => {
    const hw = Math.max(0.5, (o.w || 20) * 0.5 - shrink);
    const hd = Math.max(0.5, (o.d || 32) * 0.5 - shrink);
    const c = Math.cos(o.rotY || 0), s = Math.sin(o.rotY || 0);
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [o.cx + lx * c + lz * s, o.cz - lx * s + lz * c]);
  };
  const ca = mkCorners(a), cb = mkCorners(b);
  const axes = [];
  for (const pts of [ca, cb]) {
    for (let i = 0; i < 2; i++) {
      const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dz) || 1;
      axes.push([dx / l, dz / l]);
    }
  }
  for (const [ax, az] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
    for (const [x, z] of ca) { const p = x * ax + z * az; if (p < aMin) aMin = p; if (p > aMax) aMax = p; }
    for (const [x, z] of cb) { const p = x * ax + z * az; if (p < bMin) bMin = p; if (p > bMax) bMax = p; }
    if (aMax <= bMin || bMax <= aMin) return false;
  }
  return true;
}
function clipPolylineByPred(pts, pred, step = 4.0) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const ax = x0 + ((x1 - x0) * k) / n, az = z0 + ((z1 - z0) * k) / n;
      const bx = x0 + ((x1 - x0) * (k + 1)) / n, bz = z0 + ((z1 - z0) * (k + 1)) / n;
      if (pred((ax + bx) * 0.5, (az + bz) * 0.5)) {
        if (!cur.length) cur.push([round1(ax), round1(az)]);
        cur.push([round1(bx), round1(bz)]);
      } else {
        if (cur.length >= 2) runs.push(cur);
        cur = [];
      }
    }
  }
  if (cur.length >= 2) runs.push(cur);
  return runs;
}
function simplifyDP(pts, tol = 0.25) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a <= 1) continue;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.sqrt(distPtSegSq(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx >= 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function convexHull(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length <= 3) return s;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  const hi = [];
  for (let i = s.length - 1; i >= 0; i--) { const p = s[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  hi.pop(); lo.pop();
  return lo.concat(hi);
}
// 最小面积外接矩形（OBB），返回 { cx, cz, w, d, rotY }，其中 d >= w，rotY 对应 Three.js rotation.y 使本地 +Z 沿长轴
function computeMinOBB(pts) {
  const hull = convexHull(pts);
  if (hull.length < 3) {
    const bb = polyBBox(pts);
    const bw = bb.maxX - bb.minX, bd = bb.maxZ - bb.minZ;
    return {
      cx: (bb.minX + bb.maxX) * 0.5, cz: (bb.minZ + bb.maxZ) * 0.5,
      w: Math.min(bw, bd), d: Math.max(bw, bd),
      rotY: bd >= bw ? 0 : Math.PI * 0.5,
    };
  }
  let bestArea = Infinity, best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(ang), s = Math.sin(ang);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, z] of hull) {
      const u = x * c + z * s;
      const v = -x * s + z * c;
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    const du = maxU - minU, dv = maxV - minV;
    const area = du * dv;
    if (area < bestArea) {
      bestArea = area;
      const cu = (minU + maxU) * 0.5, cv = (minV + maxV) * 0.5;
      const cx = cu * c - cv * s;
      const cz = cu * s + cv * c;
      // local axis (lx, lz) rotated by Three.js rotateY(rotY):
      // wx = lx * cos(rotY) + lz * sin(rotY)
      // wz = -lx * sin(rotY) + lz * cos(rotY)
      // So local +Z maps to (sin(rotY), cos(rotY)).
      let w, d, longDirX, longDirZ;
      if (dv >= du) {
        w = du; d = dv; longDirX = -s; longDirZ = c;
      } else {
        w = dv; d = du; longDirX = c; longDirZ = s;
      }
      // 规范长轴指向南或东以减少 ±PI 翻转
      if (longDirZ < -0.01 || (Math.abs(longDirZ) <= 0.01 && longDirX < 0)) {
        longDirX = -longDirX; longDirZ = -longDirZ;
      }
      const rotY = Math.atan2(longDirX, longDirZ);
      best = { cx: round1(cx), cz: round1(cz), w: round1(w), d: round1(d), rotY: round3(rotY) };
    }
  }
  return best;
}

// 拼接 OSM multipolygon 碎边为闭合环
function assembleRings(wayNodeLists) {
  const segs = wayNodeLists.filter((w) => w.length >= 2).map((w) => w.slice());
  const rings = [];
  while (segs.length) {
    let cur = segs.shift();
    if (cur[0] === cur[cur.length - 1] && cur.length >= 4) {
      rings.push(cur);
      continue;
    }
    let changed = true;
    while (changed && cur[0] !== cur[cur.length - 1]) {
      changed = false;
      const tail = cur[cur.length - 1];
      const head = cur[0];
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s[0] === tail) { cur.push(...s.slice(1)); segs.splice(i, 1); changed = true; break; }
        if (s[s.length - 1] === tail) { cur.push(...s.slice(0, -1).reverse()); segs.splice(i, 1); changed = true; break; }
        if (s[s.length - 1] === head) { cur = s.slice(0, -1).concat(cur); segs.splice(i, 1); changed = true; break; }
        if (s[0] === head) { cur = s.slice(1).reverse().concat(cur); segs.splice(i, 1); changed = true; break; }
      }
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}

// ================= 4. 拉取 OSM Overpass 数据 =================
async function fetchOsmBBox(s, w, n, e) {
  const bbox = `${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}`;
  const q = `[out:json][timeout:45];(
    way["amenity"~"university|college|school"](${bbox});
    relation["amenity"~"university|college|school"](${bbox});
    way["building"](${bbox});
    relation["building"](${bbox});
    way["building:part"](${bbox});
    way["highway"](${bbox});
    way["natural"="water"](${bbox});
    relation["natural"="water"](${bbox});
    way["waterway"](${bbox});
    way["leisure"](${bbox});
    relation["leisure"](${bbox});
    way["landuse"~"grass|meadow|recreation_ground|forest|village_green"](${bbox});
    relation["landuse"~"grass|meadow|recreation_ground|forest|village_green"](${bbox});
    way["natural"~"wood|grassland"](${bbox});
    node["barrier"~"gate|entrance"](${bbox});
    node["entrance"~"main|yes"](${bbox});
    node["amenity"~"university|college|school"](${bbox});
    node["name"](${bbox});
  );out body;>;out skel qt;`;
  const endpoints = [
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  let lastErr = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const url of endpoints) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(q),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'hibuaa-campus-builder/1.0' },
          signal: AbortSignal.timeout(45000),
        });
        if (!r.ok) {
          lastErr = new Error(`${url} HTTP ${r.status}`);
          continue;
        }
        const txt = await r.text();
        if (!txt.startsWith('{')) {
          lastErr = new Error(`${url} non-JSON response`);
          continue;
        }
        return JSON.parse(txt);
      } catch (err) {
        lastErr = err;
      }
    }
    const waitMs = 2000 * (attempt + 1);
    console.warn(`[OSM] retry ${attempt + 1} in ${waitMs}ms (${lastErr?.message})`);
    await sleep(waitMs);
  }
  throw lastErr || new Error('All Overpass mirrors failed');
}

const seedLat = spec.originWGS84?.lat ?? univEntry?.lat;
const seedLon = spec.originWGS84?.lon ?? univEntry?.lon;
if (!Number.isFinite(seedLat) || !Number.isFinite(seedLon)) {
  throw new Error(`Cannot determine seed lat/lon for ${mapId}`);
}
const seedHalfWM = ((univEntry?.w || 16) * 50) * 0.5;
const seedHalfDM = ((univEntry?.d || 15) * 50) * 0.5;
const fetchPadM = spec.fetchPadM ?? Math.max(420, Math.round(Math.max(seedHalfWM, seedHalfDM) * 0.55));
const cosSeed = Math.cos((seedLat * Math.PI) / 180);
const dLatFetch = (seedHalfDM + fetchPadM) / 110540;
const dLonFetch = (seedHalfWM + fetchPadM) / (111320 * cosSeed);

let osmData;
if (skipOsm && fs.existsSync(osmRawPath)) {
  osmData = JSON.parse(fs.readFileSync(osmRawPath, 'utf8'));
  console.log(`[OSM SKIP] loaded ${osmRawPath} (${osmData.elements?.length || 0} elements)`);
} else if (fs.existsSync(osmRawPath) && fetchOnly && fs.statSync(osmRawPath).size > 2000) {
  osmData = JSON.parse(fs.readFileSync(osmRawPath, 'utf8'));
  console.log(`[OSM CACHE] ${osmRawPath} (${osmData.elements?.length || 0} elements)`);
} else {
  const t0 = Date.now();
  console.log(`[OSM FETCH] ${mapId} (${mapName}) bbox=[${(seedLat - dLatFetch).toFixed(4)},${(seedLon - dLonFetch).toFixed(4)},${(seedLat + dLatFetch).toFixed(4)},${(seedLon + dLonFetch).toFixed(4)}]`);
  osmData = await fetchOsmBBox(seedLat - dLatFetch, seedLon - dLonFetch, seedLat + dLatFetch, seedLon + dLonFetch);
  const tmp = osmRawPath + `.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(osmData));
  fs.renameSync(tmp, osmRawPath);
  console.log(`[OSM OK] ${osmData.elements?.length || 0} elements in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

if (osmOnly) {
  console.log(`[OSM-ONLY DONE] ${mapId}`);
  process.exit(0);
}

// 索引 OSM 元素
const nodes = new Map();
const ways = new Map();
const rels = new Map();
const _setPreserveTags = (map, el) => {
  const prev = map.get(el.id);
  if (prev && prev.tags && Object.keys(prev.tags).length > 0 && (!el.tags || Object.keys(el.tags).length === 0)) {
    return;
  }
  map.set(el.id, el);
};
for (const el of (osmData.elements || [])) {
  if (el.type === 'node') _setPreserveTags(nodes, el);
  else if (el.type === 'way') _setPreserveTags(ways, el);
  else if (el.type === 'relation') _setPreserveTags(rels, el);
}

function wayToLL(way) {
  const out = [];
  for (const nid of (way.nodes || [])) {
    const nd = nodes.get(nid);
    if (nd) out.push([nd.lon, nd.lat]);
  }
  return out;
}
function relToRingsLL(rel) {
  const outerWays = [], innerWays = [];
  for (const m of (rel.members || [])) {
    if (m.type !== 'way') continue;
    const w = ways.get(m.ref);
    if (!w || !w.nodes?.length) continue;
    if (m.role === 'inner') innerWays.push(w.nodes);
    else outerWays.push(w.nodes);
  }
  const toLL = (nids) => nids.map((id) => nodes.get(id)).filter(Boolean).map((nd) => [nd.lon, nd.lat]);
  return {
    outers: assembleRings(outerWays).map(toLL).filter((r) => r.length >= 3),
    inners: assembleRings(innerWays).map(toLL).filter((r) => r.length >= 3),
  };
}
function areaApproxM2(ringLL) {
  if (ringLL.length < 3) return 0;
  const pts = ringLL.map(([lon, lat]) => [(lon - seedLon) * 111320 * cosSeed, -(lat - seedLat) * 110540]);
  return Math.abs(signedArea(pts));
}
function ringContainsSeed(ringLL) {
  return ptInPoly(seedLon, seedLat, ringLL);
}
function ringCentroidLL(ringLL) {
  let slon = 0, slat = 0;
  for (const [lon, lat] of ringLL) { slon += lon; slat += lat; }
  return [slon / ringLL.length, slat / ringLL.length];
}

// ================= 5. 自动解析校区红线与飞地 =================
const excludeEncSet = new Set(spec.excludeEnclaveOsmIds || []);
const univCandidates = [];
for (const w of ways.values()) {
  if (!/^(university|college|school)$/.test(w.tags?.amenity || '')) continue;
  const ll = wayToLL(w);
  if (ll.length < 4 || Math.hypot(ll[0][0] - ll[ll.length - 1][0], ll[0][1] - ll[ll.length - 1][1]) > 0.001) continue;
  const area = areaApproxM2(ll);
  if (area < 5000) continue;
  univCandidates.push({ osmId: `way/${w.id}`, name: w.tags?.name || '', outers: [ll], area });
}
for (const r of rels.values()) {
  if (!/^(university|college|school)$/.test(r.tags?.amenity || '')) continue;
  const { outers } = relToRingsLL(r);
  if (!outers.length) continue;
  const area = outers.reduce((s, o) => s + areaApproxM2(o), 0);
  if (area < 5000) continue;
  univCandidates.push({ osmId: `relation/${r.id}`, name: r.tags?.name || '', outers, area });
}

const cleanNameKey = (s) => String(s || '').replace(/\(.*?\)|（.*?）|\s+|·|校区|东区|西区|南区|北区|海淀|沙河|良乡|中关村/g, '');
const targetKey = cleanNameKey(univEntry?.name || mapName);

let primaryBoundaryLL = null;
let primaryOsmId = 'fallback_rect';
const enclaveEntriesLL = [];

if (Array.isArray(spec.customBoundaryLL) && spec.customBoundaryLL.length >= 3) {
  primaryBoundaryLL = spec.customBoundaryLL.map(([lat, lon]) => [lon, lat]);
  primaryOsmId = 'custom_ll';
} else if (spec.boundaryOsmId) {
  const hit = univCandidates.find((c) => c.osmId === spec.boundaryOsmId);
  if (hit) {
    primaryOsmId = hit.osmId;
    const sorted = hit.outers.slice().sort((a, b) => areaApproxM2(b) - areaApproxM2(a));
    primaryBoundaryLL = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (areaApproxM2(sorted[i]) >= 4000) {
        enclaveEntriesLL.push({ id: `enc_${hit.osmId.replace('/', '_')}_${i}`, name: hit.name || `${shortName}分块${i}`, ll: sorted[i] });
      }
    }
  }
}

if (!primaryBoundaryLL) {
  // 按「名称匹配 + 包含/紧邻 seed + 面积」打分
  const scored = univCandidates.map((c) => {
    const ck = cleanNameKey(c.name);
    const nameMatch = targetKey && ck && (ck.includes(targetKey) || targetKey.includes(ck));
    const contains = c.outers.some((o) => ringContainsSeed(o));
    let minDist = Infinity;
    for (const o of c.outers) {
      const [clon, clat] = ringCentroidLL(o);
      const d = Math.hypot((clon - seedLon) * 111320 * cosSeed, (clat - seedLat) * 110540);
      if (d < minDist) minDist = d;
    }
    let score = 0;
    if (nameMatch) score += 1000;
    if (contains) score += 600;
    score -= minDist * 0.5;
    score += Math.min(200, Math.sqrt(c.area) * 0.15);
    return { ...c, nameMatch, contains, minDist, score };
  }).sort((a, b) => b.score - a.score);

  let best = scored.find((c) => (c.nameMatch && c.minDist < 1200) || (c.contains && c.area < 4_000_000)) || null;
  // 若命名最佳项只是一个小飞地，而包含 seed 的未命名主校区 multipolygon 面积大 >= 3 倍（如北师大），自动晋升主校区并保留小块为飞地
  if (best && best.nameMatch) {
    const biggerMain = scored.find((c) =>
      c.osmId !== best.osmId &&
      c.contains &&
      !cleanNameKey(c.name) &&
      c.area >= best.area * 3.0 &&
      c.area >= 120_000 &&
      c.area < 4_000_000 &&
      c.minDist < 400
    );
    if (biggerMain) {
      const prevSmall = best;
      best = biggerMain;
      if (!excludeEncSet.has(prevSmall.osmId)) {
        for (let i = 0; i < prevSmall.outers.length; i++) {
          if (areaApproxM2(prevSmall.outers[i]) >= 4000) {
            enclaveEntriesLL.push({ id: `enc_${prevSmall.osmId.replace('/', '_')}_${i}`, name: prevSmall.name || `${shortName}分块`, ll: prevSmall.outers[i] });
          }
        }
      }
    }
  }
  if (best) {
    primaryOsmId = best.osmId;
    const sorted = best.outers.slice().sort((a, b) => areaApproxM2(b) - areaApproxM2(a));
    primaryBoundaryLL = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const [clon, clat] = ringCentroidLL(sorted[i]);
      const d = Math.hypot((clon - seedLon) * 111320 * cosSeed, (clat - seedLat) * 110540);
      if (areaApproxM2(sorted[i]) >= 4000 && d < 1200) {
        enclaveEntriesLL.push({ id: `enc_${best.osmId.replace('/', '_')}_${i}`, name: best.name || `${shortName}分块${i}`, ll: sorted[i] });
      }
    }
    // 同名紧邻分块（<=550m）自动归入飞地（可用 excludeEnclaveOsmIds 剔除）
    for (const other of scored) {
      if (other.osmId === best.osmId || excludeEncSet.has(other.osmId)) continue;
      if (!other.nameMatch || other.minDist > 850) continue;
      if (other.area > best.area * 2.5) continue;
      // 检查是否被主红线包含
      const [clon, clat] = ringCentroidLL(other.outers[0]);
      if (ptInPoly(clon, clat, primaryBoundaryLL)) continue;
      for (let i = 0; i < other.outers.length; i++) {
        if (areaApproxM2(other.outers[i]) >= 4000) {
          enclaveEntriesLL.push({ id: `enc_${other.osmId.replace('/', '_')}_${i}`, name: other.name || `${shortName}飞地`, ll: other.outers[i] });
        }
      }
    }
  } else {
    // 兜底：以 seed 为中心的紧凑矩形（提示 worker 对照卫星图填写 customBoundaryLL）
    const dLat = seedHalfDM / 110540;
    const dLon = seedHalfWM / (111320 * cosSeed);
    primaryBoundaryLL = [
      [seedLon - dLon, seedLat - dLat],
      [seedLon + dLon, seedLat - dLat],
      [seedLon + dLon, seedLat + dLat],
      [seedLon - dLon, seedLat + dLat],
    ];
    console.warn(`[WARN] No matching OSM university boundary found for ${mapId} (${mapName}); using fallback bbox!`);
  }
}
for (const eId of (spec.enclaveOsmIds || [])) {
  if (enclaveEntriesLL.some((e) => e.id.includes(eId.replace('/', '_')))) continue;
  const hit = univCandidates.find((c) => c.osmId === eId);
  if (hit) {
    hit.outers.forEach((o, i) => enclaveEntriesLL.push({ id: `enc_${eId.replace('/', '_')}_${i}`, name: hit.name || eId, ll: o }));
  } else if (eId.startsWith('way/')) {
    const w = ways.get(Number(eId.slice(4)));
    if (w) enclaveEntriesLL.push({ id: `enc_${eId.replace('/', '_')}`, name: w.tags?.name || eId, ll: wayToLL(w) });
  }
}

// 仅校验主红线是否超出了 fetch 范围
const allBoundLL = [...primaryBoundaryLL, ...enclaveEntriesLL.flatMap((e) => e.ll)];
let bMinLon = Infinity, bMaxLon = -Infinity, bMinLat = Infinity, bMaxLat = -Infinity;
for (const [lon, lat] of allBoundLL) {
  if (lon < bMinLon) bMinLon = lon; if (lon > bMaxLon) bMaxLon = lon;
  if (lat < bMinLat) bMinLat = lat; if (lat > bMaxLat) bMaxLat = lat;
}

// ================= 6. 确定坐标系原点 originWGS84（优先主校门） =================
let originWGS84 = spec.originWGS84 ? { ...spec.originWGS84 } : null;
const gateNodes = [];
const turningCircleNodes = [];
for (const nd of nodes.values()) {
  const t = nd.tags || {};
  if (t.highway === 'turning_circle' || t.highway === 'turning_loop') {
    turningCircleNodes.push({ lat: nd.lat, lon: nd.lon });
  }
  if (t.highway === 'bus_stop' || t.public_transport || t.amenity === 'bus_station' || /(公交|地铁|站$)/.test(t.name || '')) continue;
  const isGate = /^(gate|entrance|lift_gate)$/.test(t.barrier || '') || /^(main|yes)$/.test(t.entrance || '') || (t.name && /(?:校门|正门|东门|西门|南门|北门|东南门|西南门|东北门|西北门)$/.test(t.name));
  if (!isGate) continue;
  // 距离任意红线边界 <= 35m 才算本校校门
  const px = (nd.lon - seedLon) * 111320 * cosSeed;
  const pz = -(nd.lat - seedLat) * 110540;
  const pBound = primaryBoundaryLL.map(([lo, la]) => [(lo - seedLon) * 111320 * cosSeed, -(la - seedLat) * 110540]);
  let near = distPtPoly(px, pz, pBound) <= 35;
  if (!near) {
    for (const enc of enclaveEntriesLL) {
      const ep = enc.ll.map(([lo, la]) => [(lo - seedLon) * 111320 * cosSeed, -(la - seedLat) * 110540]);
      if (distPtPoly(px, pz, ep) <= 25) { near = true; break; }
    }
  }
  if (!near) continue;
  if (!t.name && t.barrier === 'lift_gate') continue;
  gateNodes.push({ id: nd.id, name: t.name || '校门', lat: nd.lat, lon: nd.lon, tags: t });
}

if (!originWGS84) {
  const mainGate = gateNodes.find((g) => /正门|东门|南门/.test(g.name) && g.name.includes(targetKey.slice(0, 2)))
    || gateNodes.find((g) => /正门|主门/.test(g.name))
    || gateNodes.find((g) => /(?:南门|东门|西门|北门)$/.test(g.name))
    || gateNodes.find((g) => /门/.test(g.name) && g.name !== '校门');
  if (mainGate) {
    originWGS84 = { lat: +mainGate.lat.toFixed(6), lon: +mainGate.lon.toFixed(6), landmark: mainGate.name };
  } else {
    // 退回主红线南缘中点
    originWGS84 = { lat: +bMinLat.toFixed(6), lon: +((bMinLon + bMaxLon) * 0.5).toFixed(6), landmark: `${shortName}南入口` };
  }
}

const lat0 = originWGS84.lat, lon0 = originWGS84.lon;
const cosLat0 = Math.cos((lat0 * Math.PI) / 180);
const [osmDx, osmDz] = Array.isArray(spec.osmShift) ? spec.osmShift : [0, 0];
const llToXZ = (lon, lat) => [
  round1((lon - lon0) * 111320 * cosLat0 + osmDx),
  round1(-(lat - lat0) * 110540 + osmDz),
];
const llToXZRaw = (lon, lat) => [
  round1((lon - lon0) * 111320 * cosLat0),
  round1(-(lat - lat0) * 110540),
];

const campusBoundary = Array.isArray(spec.customBoundary) && spec.customBoundary.length >= 3
  ? cleanRing(spec.customBoundary)
  : cleanRing(primaryBoundaryLL.map(([lo, la]) => (primaryOsmId === 'custom_ll' ? llToXZRaw(lo, la) : llToXZ(lo, la))));

const campusEnclaves = enclaveEntriesLL.map((e) => ({
  id: e.id,
  name: e.name,
  polyPts: cleanRing(e.ll.map(([lo, la]) => llToXZ(lo, la))),
})).filter((e) => e.polyPts.length >= 3 && Math.abs(signedArea(e.polyPts)) >= 2000);

for (const ce of (spec.customEnclaves || [])) {
  const useRaw = primaryOsmId === 'custom_ll' || ce.rawCoords === true;
  const pts = Array.isArray(ce.polyLL)
    ? cleanRing(ce.polyLL.map(([la, lo]) => (useRaw ? llToXZRaw(lo, la) : llToXZ(lo, la))))
    : cleanRing(ce.polyPts || []);
  if (pts.length >= 3) campusEnclaves.push({ id: ce.id || `enc_custom_${campusEnclaves.length}`, name: ce.name || `${shortName}飞地`, polyPts: pts, walled: ce.walled });
}

const allCampusPolys = [campusBoundary, ...campusEnclaves.map((e) => e.polyPts)];
const allCampusBBoxes = allCampusPolys.map(polyBBox);
const isInsideCampus = (x, z, pad = 0) => {
  for (let i = 0; i < allCampusPolys.length; i++) {
    const bb = allCampusBBoxes[i];
    if (x < bb.minX - pad || x > bb.maxX + pad || z < bb.minZ - pad || z > bb.maxZ + pad) continue;
    if (ptInPoly(x, z, allCampusPolys[i])) return true;
    if (pad > 0 && distPtPoly(x, z, allCampusPolys[i]) <= pad) return true;
  }
  return false;
};
const distToCampus = (x, z) => {
  let best = Infinity;
  for (let i = 0; i < allCampusPolys.length; i++) {
    if (ptInPoly(x, z, allCampusPolys[i])) return 0;
    const d = distPtPoly(x, z, allCampusPolys[i]);
    if (d < best) best = d;
  }
  return best;
};

let cMinX = Infinity, cMaxX = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
for (const bb of allCampusBBoxes) {
  if (bb.minX < cMinX) cMinX = bb.minX; if (bb.maxX > cMaxX) cMaxX = bb.maxX;
  if (bb.minZ < cMinZ) cMinZ = bb.minZ; if (bb.maxZ > cMaxZ) cMaxZ = bb.maxZ;
}
const padM = spec.boundsPadM ?? 130;
const MAP_BOUNDS = spec.customBounds || {
  minX: Math.floor((cMinX - padM) / 10) * 10,
  maxX: Math.ceil((cMaxX + padM) / 10) * 10,
  minZ: Math.floor((cMinZ - padM) / 10) * 10,
  maxZ: Math.ceil((cMaxZ + padM) / 10) * 10,
};
const MAP_MINIMAP_BOUNDS = { ...MAP_BOUNDS };

const campusCenter = [(cMinX + cMaxX) * 0.5, (cMinZ + cMaxZ) * 0.5];
const campusAreaHa = allCampusPolys.reduce((s, p) => s + Math.abs(signedArea(p)), 0) / 10000;
console.log(`[BOUNDARY] ${mapId} (${mapName}) src=${primaryOsmId} | area=${campusAreaHa.toFixed(1)}ha | enclaves=${campusEnclaves.length} | bounds=X[${MAP_BOUNDS.minX},${MAP_BOUNDS.maxX}] Z[${MAP_BOUNDS.minZ},${MAP_BOUNDS.maxZ}] (${MAP_BOUNDS.maxX - MAP_BOUNDS.minX}×${MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ}m)`);

// ================= 7. 提取建筑 / 校外灰模 / 道路 / 步径 / 水系 / 运动场 / 草坪 =================
const skipBldgSet = new Set(spec.skipBuildingIds || []);
const heightOverrides = spec.heightOverrides || {};
const catOverrides = spec.categoryOverrides || {};

function classifyBuilding(tags = {}, id = '') {
  const name = tags.name || '';
  if (id && catOverrides[id]) return catOverrides[id];
  if (name && catOverrides[name]) return catOverrides[name];
  const b = (tags.building || '').toLowerCase();
  const am = (tags.amenity || '').toLowerCase();
  const ls = (tags.leisure || '').toLowerCase();
  if (/体育馆|游泳馆|网球馆|健身|训练馆|运动馆|球馆|世纪馆|看台|主席台/.test(name) || ls === 'sports_centre' || b === 'grandstand' || b === 'stadium') return 'sports';
  if (/图书馆|博物馆|校史|礼堂|音乐厅|大会堂|讲堂|主楼|门楼|牌坊|校门|逸夫|会堂|古建|纪念|办公楼|钟楼|塔/.test(name) || am === 'library' || tags.historic) return 'historic';
  if (/宿舍|公寓|号楼|学苑|学园|博园|知行|品园|静园|东风|红楼|紫荆|南区\d|北区\d|学生楼|研楼|博士|硕士|留学生/.test(name) || b === 'dormitory') return 'dorm';
  if (/家属|小区|住宅|教工|园\d|楼$|社区|里\d/.test(name) && !/教|研|实验|学院|信息|工程|科学|综合|办公|图书|食堂/.test(name) || b === 'apartments' || b === 'residential') return 'residential';
  if (/食堂|餐厅|饮食|超市|医院|澡堂|浴室|后勤|锅炉|变电|车库|门卫|保卫|快递|服务|驿站|酒店|宾馆|招待|银行|邮局|咖啡|商业|中心/.test(name) || /^(restaurant|cafe|hospital|clinic|kindergarten)$/.test(am)) return 'service';
  return 'academic';
}
function estimateHeight(tags = {}, cat = 'academic', area = 500) {
  const name = tags.name || '';
  if (Number.isFinite(heightOverrides[name])) return heightOverrides[name];
  if (tags.height) {
    const m = parseFloat(String(tags.height).replace(/[^\d.]/g, ''));
    if (Number.isFinite(m) && m >= 3.2 && m <= 160) return { h: round1(m), src: 'osm_height' };
  }
  const lv = parseFloat(String(tags['building:levels'] || ''));
  if (Number.isFinite(lv) && lv >= 1 && lv <= 45) {
    const floorH = cat === 'academic' || cat === 'historic' ? 3.8 : 3.1;
    return { h: round1(lv * floorH), src: 'osm_levels' };
  }
  if (/塔|高楼|大厦|主楼/.test(name)) return { h: 36.0, src: 'name_prior' };
  if (/图书馆/.test(name)) return { h: 24.0, src: 'name_prior' };
  if (/体育馆|游泳馆|礼堂|会堂|音乐厅|讲堂/.test(name)) return { h: 18.0, src: 'name_prior' };
  if (/门卫|保卫|配电|变电|岗亭|公厕/.test(name) || area < 90) return { h: 4.2, src: 'area_prior' };
  if (/看台/.test(name)) return { h: 8.5, src: 'name_prior' };
  if (/食堂|餐厅/.test(name)) return { h: 12.5, src: 'name_prior' };
  if (cat === 'dorm') return { h: 19.5, src: 'cat_default' };
  if (cat === 'residential') return { h: 21.0, src: 'cat_default' };
  if (cat === 'sports') return { h: 16.0, src: 'cat_default' };
  if (cat === 'service') return { h: area > 800 ? 11.0 : 6.0, src: 'cat_default' };
  if (cat === 'historic') return { h: area > 1500 ? 20.0 : 12.0, src: 'cat_default' };
  return { h: area > 3500 ? 22.0 : (area > 1200 ? 17.0 : 11.5), src: 'cat_default' };
}

const buildings = [];
const outsideBuildings = [];
const relBuildingWayIds = new Set();
for (const r of rels.values()) {
  if (!r.tags?.building || r.tags.building === 'no') continue;
  for (const m of (r.members || [])) if (m.type === 'way') relBuildingWayIds.add(m.ref);
}

const pushBuildingPoly = (id, osmId, tags, outerLL, innerLLs = []) => {
  if (skipBldgSet.has(id)) return;
  const polyPts = cleanRing(outerLL.map(([lo, la]) => llToXZ(lo, la)));
  if (polyPts.length < 3) return;
  const area = Math.abs(signedArea(polyPts));
  if (area < (tags?.name ? 14 : 24)) return;
  const bb = polyBBox(polyPts);
  const [mx, mz] = polyCentroid(polyPts);
  if (bb.maxX < MAP_BOUNDS.minX || bb.minX > MAP_BOUNDS.maxX || bb.maxZ < MAP_BOUNDS.minZ || bb.minZ > MAP_BOUNDS.maxZ) return;
  const holes = innerLLs
    .map((inR) => cleanRing(inR.map(([lo, la]) => llToXZ(lo, la))))
    .filter((h) => h.length >= 3 && Math.abs(signedArea(h)) >= 12);

  const inside = isInsideCampus(mx, mz, 2.0);
  if (inside) {
    const cat = classifyBuilding(tags, id);
    const est = estimateHeight(tags, cat, area);
    const hVal = Number.isFinite(heightOverrides[id]) ? heightOverrides[id] : (typeof est === 'number' ? est : est.h);
    const hSrc = Number.isFinite(heightOverrides[id]) ? 'spec_override' : (typeof est === 'number' ? 'spec_override' : est.src);
    buildings.push({
      id, osmId,
      name: tags?.name || id,
      category: cat,
      height: round1(hVal),
      heightSource: hSrc,
      area: round1(area),
      minX: round1(bb.minX), maxX: round1(bb.maxX),
      minZ: round1(bb.minZ), maxZ: round1(bb.maxZ),
      polyPts,
      ...(holes.length ? { holes } : {}),
    });
  } else {
    // 严格落于 MAP_BOUNDS 内（至少中心在边界内）
    if (mx < MAP_BOUNDS.minX || mx > MAP_BOUNDS.maxX || mz < MAP_BOUNDS.minZ || mz > MAP_BOUNDS.maxZ) return;
    if (area < 45) return;
    const est = estimateHeight(tags, classifyBuilding(tags, id), area);
    const hVal = typeof est === 'number' ? est : est.h;
    const d = distToCampus(mx, mz);
    const clippedOut = !holes.length && (bb.minX < MAP_BOUNDS.minX || bb.maxX > MAP_BOUNDS.maxX || bb.minZ < MAP_BOUNDS.minZ || bb.maxZ > MAP_BOUNDS.maxZ)
      ? clipPolyToRect(polyPts, MAP_BOUNDS)
      : polyPts;
    if (clippedOut.length < 3 || Math.abs(signedArea(clippedOut)) < 25) return;
    outsideBuildings.push({
      p: clippedOut,
      ...(holes.length ? { o: holes } : {}),
      h: round1(Math.max(4.5, Math.min(110, hVal))),
      t: d > 85 ? 1 : 0,
    });
  }
};

for (const r of rels.values()) {
  if (!r.tags?.building || r.tags.building === 'no') continue;
  const { outers, inners } = relToRingsLL(r);
  outers.forEach((o, i) => {
    const id = outers.length === 1 ? `bldg_r${r.id}` : `bldg_r${r.id}_${i}`;
    const myInners = i === 0 ? inners : [];
    pushBuildingPoly(id, `relation/${r.id}`, r.tags, o, myInners);
  });
}
for (const w of ways.values()) {
  if (!w.tags?.building || w.tags.building === 'no') continue;
  if (relBuildingWayIds.has(w.id)) continue;
  const ll = wayToLL(w);
  if (ll.length < 4) continue;
  pushBuildingPoly(`bldg_${w.id}`, `way/${w.id}`, w.tags, ll);
}
for (const eb of (spec.extraBuildings || [])) {
  const useRaw = eb.rawCoords === true;
  const shiftPts = (spec.shiftPolyPts === true || eb.shiftWithOsm === true) && !useRaw;
  const polyPts = Array.isArray(eb.polyLL)
    ? cleanRing(eb.polyLL.map(([la, lo]) => (useRaw ? llToXZRaw(lo, la) : llToXZ(lo, la))))
    : cleanRing((eb.polyPts || []).map(([x, z]) => (shiftPts ? [round1(x + osmDx), round1(z + osmDz)] : [x, z])));
  if (polyPts.length < 3) continue;
  const bb = polyBBox(polyPts);
  buildings.push({
    id: eb.id || `bldg_extra_${buildings.length}`,
    osmId: 'spec_extra',
    name: eb.name || eb.id || '新增建筑',
    category: eb.category || 'academic',
    height: eb.height || 15.0,
    heightSource: 'spec_extra',
    area: round1(Math.abs(signedArea(polyPts))),
    minX: round1(bb.minX), maxX: round1(bb.maxX),
    minZ: round1(bb.minZ), maxZ: round1(bb.maxZ),
    polyPts,
    ...(eb.holes?.length ? { holes: eb.holes } : {}),
  });
}

// 去除同质嵌套重复 building（如 OSM 同时标了大楼外框与矮裙房/中庭重复体）
buildings.sort((a, b) => b.area - a.area);
const filteredBuildings = [];
for (const b of buildings) {
  const [mx, mz] = polyCentroid(b.polyPts);
  let dup = false;
  for (const big of filteredBuildings) {
    if (big.area <= b.area * 1.15) continue;
    if (mx < big.minX || mx > big.maxX || mz < big.minZ || mz > big.maxZ) continue;
    if (ptInPoly(mx, mz, big.polyPts)) {
      const inHole = (big.holes || []).some((h) => ptInPoly(mx, mz, h));
      if (!inHole && b.height <= big.height + 0.5 && b.heightSource !== 'spec_extra') {
        dup = true;
        break;
      }
    }
  }
  if (!dup) filteredBuildings.push(b);
}

// 补全缺失建筑名（从建筑内 OSM node 继承名称）
const namedNodes = [];
for (const nd of nodes.values()) {
  if (nd.tags?.name) namedNodes.push({ name: nd.tags.name, pt: llToXZ(nd.lon, nd.lat), tags: nd.tags });
}
for (const b of filteredBuildings) {
  if (!b.name.startsWith('bldg_')) continue;
  const hit = namedNodes.find((n) => n.pt[0] >= b.minX && n.pt[0] <= b.maxX && n.pt[1] >= b.minZ && n.pt[1] <= b.maxZ && ptInPoly(n.pt[0], n.pt[1], b.polyPts) && !n.tags.highway && !n.tags.barrier);
  if (hit) b.name = hit.name;
}

// 解析 OSM building:part 分层体块并挂接到父建筑（供多级退台/地标精修优先参考）
let buildingPartAttached = 0;
for (const w of ways.values()) {
  if (!w.tags?.['building:part'] || w.tags['building:part'] === 'no' || w.tags?.building) continue;
  const ll = wayToLL(w);
  if (ll.length < 4) continue;
  const pPts = cleanRing(ll.map(([lo, la]) => llToXZ(lo, la)));
  if (pPts.length < 3) continue;
  const pArea = Math.abs(signedArea(pPts));
  if (pArea < 12) continue;
  const [mx, mz] = polyCentroid(pPts);
  if (!isInsideCampus(mx, mz, 2.0)) continue;
  let parentB = null;
  for (const b of filteredBuildings) {
    if (mx < b.minX || mx > b.maxX || mz < b.minZ || mz > b.maxZ) continue;
    if (!ptInPoly(mx, mz, b.polyPts)) continue;
    const inHole = (b.holes || []).some((h) => ptInPoly(mx, mz, h));
    if (inHole) continue;
    if (!parentB || b.area < parentB.area) parentB = b;
  }
  if (!parentB) continue;
  if (!parentB.buildingParts) parentB.buildingParts = [];
  if (parentB.buildingParts.length >= 24) continue;
  const est = estimateHeight(w.tags, parentB.category, pArea);
  const rawMinH = parseFloat(String(w.tags.min_height || '').replace(/[^\d.]/g, ''));
  const rawMinLv = parseFloat(String(w.tags['building:min_level'] || ''));
  const minH = Number.isFinite(rawMinH) && rawMinH >= 0 ? round1(rawMinH)
    : (Number.isFinite(rawMinLv) && rawMinLv > 0 ? round1(rawMinLv * 3.6) : 0);
  parentB.buildingParts.push({
    osmId: `way/${w.id}`,
    height: round1(typeof est === 'number' ? est : est.h),
    ...(minH > 0 ? { minHeight: minH } : {}),
    ...(w.tags['roof:shape'] ? { roofShape: String(w.tags['roof:shape']) } : {}),
    polyPts: pPts,
  });
  buildingPartAttached++;
}
if (buildingPartAttached > 0) {
  console.log(`[BUILDING PARTS] attached=${buildingPartAttached}`);
}

// 道路与步径
const skipRoadSet = new Set(spec.skipRoadIds || []);
const skipPathSet = new Set(spec.skipPathIds || []);
const roads = [];
const paths = [];
const outsideRoads = [];
const tunnelPortalPts = []; // 记录地表车道接入下穿隧道/layer<0 的真实洞口坐标，避免生硬断在草坪里
const buildingPassagePts = []; // 记录穿楼下穿通道（tunnel=building_passage / covered=yes）端点，供级联清剪死端穿楼支路
let buildingPassageFiltered = 0;

const VEHICLE_HW = new Set(['primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'service', 'living_street', 'trunk', 'trunk_link']);
const FOOT_HW = new Set(['footway', 'path', 'pedestrian', 'cycleway', 'steps', 'corridor', 'track']);

for (const w of ways.values()) {
  const hw = (w.tags?.highway || '').toLowerCase();
  if (!hw || w.tags?.area === 'yes') continue;
  const isCampusBuildingPassage = (w.tags?.tunnel === 'building_passage' || w.tags?.covered === 'yes')
    && (hw === 'service' || FOOT_HW.has(hw));
  if (w.tags?.tunnel === 'yes' || Number(w.tags?.layer) < 0 || isCampusBuildingPassage) {
    if (isCampusBuildingPassage) buildingPassageFiltered++;
    if (VEHICLE_HW.has(hw)) {
      const tPts = wayToLL(w).map(([lo, la]) => llToXZ(lo, la));
      if (tPts.length >= 2) {
        const p0 = tPts[0], pn = tPts[tPts.length - 1];
        const dst = isCampusBuildingPassage ? buildingPassagePts : tunnelPortalPts;
        if (isInsideCampus(p0[0], p0[1], 18)) dst.push({ x: p0[0], z: p0[1], hw });
        if (isInsideCampus(pn[0], pn[1], 18)) dst.push({ x: pn[0], z: pn[1], hw });
      }
    }
    continue;
  }
  if (w.tags?.service === 'parking_aisle' || w.tags?.indoor === 'yes') continue;
  const rawPts = wayToLL(w).map(([lo, la]) => llToXZ(lo, la));
  if (rawPts.length < 2) continue;
  const clippedRect = clipPolylineToRect(rawPts, MAP_BOUNDS);
  if (!clippedRect.length) continue;

  const isVeh = VEHICLE_HW.has(hw);
  const isFoot = FOOT_HW.has(hw);
  if (!isVeh && !isFoot) continue;

  for (let ri = 0; ri < clippedRect.length; ri++) {
    const run = clippedRect[ri];
    if (isVeh) {
      const owTag = String(w.tags?.oneway || '').toLowerCase();
      const juncTag = String(w.tags?.junction || '').toLowerCase();
      let oneway = 'none';
      if (owTag === '-1' || owTag === 'reverse') oneway = 'rev';
      else if (owTag === 'yes' || owTag === '1' || owTag === 'true' || juncTag === 'roundabout' || /_link$/.test(hw)) oneway = 'fwd';
      const parsedLanes = parseInt(String(w.tags?.lanes || ''), 10);
      const explicitLanes = Number.isFinite(parsedLanes) && parsedLanes >= 1 && parsedLanes <= 10 ? parsedLanes : 0;
      const isLink = /_link$/.test(hw);
      const defLanes = /^(trunk|primary)/.test(hw) ? (isLink ? 1 : (oneway !== 'none' ? 3 : 4))
        : /^secondary/.test(hw) ? (isLink ? 1 : (oneway !== 'none' ? 2 : 4))
        : /^tertiary/.test(hw) ? (isLink ? 1 : 2)
        : /^(unclassified|residential)$/.test(hw) ? (oneway !== 'none' ? 1 : 2)
        : (oneway !== 'none' ? 1 : (w.tags?.name ? 2 : 2));
      const lanes = explicitLanes || defLanes;
      const rawWidthStr = String(w.tags?.width || '').replace(/[^\d.]/g, '');
      const parsedW = parseFloat(rawWidthStr);
      const laneW = /^(trunk|primary)/.test(hw) ? 3.25 : /^secondary/.test(hw) ? 3.15 : /^tertiary/.test(hw) ? 3.05 : 2.95;
      const shoulder = /^(trunk|primary|secondary|tertiary)/.test(hw) ? 0.90 : 0.70;
      const roadW = (Number.isFinite(parsedW) && parsedW >= 3.0 && parsedW <= 32.0)
        ? round1(parsedW)
        : (explicitLanes || /^(trunk|primary|secondary|tertiary)/.test(hw) || oneway !== 'none')
          ? round1(Math.max(oneway !== 'none' ? 4.2 : 5.2, Math.min(26.0, lanes * laneW + shoulder)))
          : /^(unclassified|residential)$/.test(hw) ? 7.6
          : (w.tags?.name ? 7.0 : 5.4);
      // 精确解析多边形裁剪（0.00m 齐平校园红线：零越界出头、零校内外断缝）
      const inRuns = clipPolylineExactToPolys(run, allCampusPolys, true, 3.0);
      const outRuns = clipPolylineExactToPolys(run, allCampusPolys, false, 4.0);
      inRuns.forEach((ir, k) => {
        const s0 = simplifyDP(ir, 0.30);
        if (s0.length < 2) return;
        const s = oneway === 'rev' ? s0.slice().reverse() : s0;
        const normOw = oneway === 'rev' ? 'fwd' : oneway;
        const id = `road_${w.id}${ri || k ? `_${ri}_${k}` : ''}`;
        if (skipRoadSet.has(id) || skipRoadSet.has(`road_${w.id}`)) return;
        roads.push({ id, name: w.tags?.name || '', highway: hw, width: roadW, oneway: normOw, lanes, explicitLanes: Boolean(explicitLanes), pts: s });
      });
      outRuns.forEach((or) => {
        const s = simplifyDP(or, 0.50);
        if (s.length >= 2) outsideRoads.push({ w: Math.max(4.8, roadW), p: s });
      });
    } else if (isFoot) {
      if (w.tags?.footway === 'crossing' || w.tags?.footway === 'sidewalk') continue;
      const inRuns = clipPolylineExactToPolys(run, allCampusPolys, true, 3.0);
      inRuns.forEach((ir, k) => {
        const s = simplifyDP(ir, 0.30);
        if (s.length < 2) return;
        const id = `path_${w.id}${ri || k ? `_${ri}_${k}` : ''}`;
        if (skipPathSet.has(id) || skipPathSet.has(`path_${w.id}`)) return;
        paths.push({ id, halfW: hw === 'pedestrian' ? 1.8 : 1.3, kind: hw, pts: s });
      });
    }
  }
}
for (const er of (spec.extraRoads || [])) {
  if (!er || !Array.isArray(er.pts) || er.pts.length < 2) continue;
  if (er.allowOutside) { roads.push(er); continue; }
  const clipped = clipPolylineExactToPolys(er.pts, allCampusPolys, true, 3.0);
  if (clipped.length === 1) roads.push({ ...er, pts: clipped[0] });
  else clipped.forEach((cPts, k) => roads.push({ ...er, id: k ? `${er.id}_${k}` : er.id, pts: cPts }));
}
for (const ep of (spec.extraPaths || [])) {
  if (!ep || !Array.isArray(ep.pts) || ep.pts.length < 2) continue;
  if (ep.allowOutside) { paths.push(ep); continue; }
  const clipped = clipPolylineExactToPolys(ep.pts, allCampusPolys, true, 3.0);
  if (clipped.length === 1) paths.push({ ...ep, pts: clipped[0] });
  else clipped.forEach((cPts, k) => paths.push({ ...ep, id: k ? `${ep.id}_${k}` : ep.id, pts: cPts }));
}

// ---- 分离式双幅路 / 多车道拓扑归并（Phase 1：3 档净距处理，消灭重幅互压与中分带碎砖）----
if (!spec.disableDualMerge) {
  const polyLen = (pts) => {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  };
  const projectPtToPoly = (px, pz, pts) => {
    let bestD = Infinity, bestX = px, bestZ = pz;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      const qx = ax + dx * t, qz = az + dz * t;
      const d = Math.hypot(px - qx, pz - qz);
      if (d < bestD) { bestD = d; bestX = qx; bestZ = qz; }
    }
    return { d: bestD, x: bestX, z: bestZ };
  };
  const polyUnitDir = (pts) => {
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l, l];
  };
  const samplePolyFrac = (pts, frac) => {
    const tot = polyLen(pts);
    const target = Math.max(0, Math.min(tot, tot * frac));
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (acc + l >= target || i === pts.length - 2) {
        const t = l > 1e-6 ? Math.max(0, Math.min(1, (target - acc) / l)) : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      }
      acc += l;
    }
    return pts[0];
  };
  const paired = new Set();
  const removed = new Set();
  const snapMap = []; // { oldPts, newPts, maxSnap }
  let dualSeq = 0;
  const dualPairStats = { dedupSameDir: 0, merged: 0, splitKeep: 0, connectors: 0 };

  // 0) 合并同名同向且中心距小于幅宽的重复描图/主辅路重影（如哈工大教化街 2 东 + 2 西 Yahoo 重复线 → 1 东 + 1 西）
  const sameDirPairs = [];
  for (let i = 0; i < roads.length; i++) {
    const a = roads[i];
    if (a.oneway !== 'fwd' || !a.name || !a.pts || a.pts.length < 2) continue;
    const [aux, auz, aLen] = polyUnitDir(a.pts);
    if (aLen < 25) continue;
    const aMid = samplePolyFrac(a.pts, 0.5);
    for (let j = i + 1; j < roads.length; j++) {
      const b = roads[j];
      if (b.oneway !== 'fwd' || b.name !== a.name || !b.pts || b.pts.length < 2) continue;
      const [bux, buz, bLen] = polyUnitDir(b.pts);
      if (bLen < 25) continue;
      if (aux * bux + auz * buz < 0.96) continue;
      const tB0 = ((b.pts[0][0] - a.pts[0][0]) * aux + (b.pts[0][1] - a.pts[0][1]) * auz);
      const tB1 = ((b.pts[b.pts.length - 1][0] - a.pts[0][0]) * aux + (b.pts[b.pts.length - 1][1] - a.pts[0][1]) * auz);
      const ovLen = Math.min(aLen, Math.max(tB0, tB1)) - Math.max(0, Math.min(tB0, tB1));
      if (ovLen < 25 || ovLen < Math.min(aLen, bLen) * 0.45) continue;
      const bMid = samplePolyFrac(b.pts, 0.5);
      const gap = (projectPtToPoly(bMid[0], bMid[1], a.pts).d + projectPtToPoly(aMid[0], aMid[1], b.pts).d) * 0.5;
      if (gap >= Math.max(a.width, b.width) * 0.98) continue;
      sameDirPairs.push({ i, j, gap });
    }
  }
  sameDirPairs.sort((x, y) => x.gap - y.gap);
  for (const sp of sameDirPairs) {
    if (removed.has(sp.i) || removed.has(sp.j)) continue;
    const a = roads[sp.i], b = roads[sp.j];
    const aLen = polyLen(a.pts), bLen = polyLen(b.pts);
    const keep = aLen >= bLen ? a : b;
    const drop = aLen >= bLen ? b : a;
    const dropIdx = aLen >= bLen ? sp.j : sp.i;
    const nS = Math.max(2, Math.min(16, Math.round(polyLen(keep.pts) / 30)));
    const avgPts = [];
    for (let k = 0; k <= nS; k++) {
      const f = k / nS;
      const pk = samplePolyFrac(keep.pts, f);
      const qd = projectPtToPoly(pk[0], pk[1], drop.pts);
      avgPts.push(qd.d <= Math.max(keep.width, drop.width) * 1.1 ? [round1((pk[0] + qd.x) * 0.5), round1((pk[1] + qd.z) * 0.5)] : pk);
    }
    snapMap.push({ oldPts: drop.pts, newPts: avgPts, maxSnap: sp.gap + 3.0 });
    keep.pts = simplifyDP(avgPts, 0.30);
    keep.lanes = Math.max(keep.lanes || 2, drop.lanes || 2);
    keep.width = Math.max(keep.width, drop.width);
    removed.add(dropIdx);
    dualPairStats.dedupSameDir++;
  }

  // 先全量收集候选反向平行对并按法向间距升序排序（保证最近真实双幅先配对，不被外侧辅路截胡）
  const candPairs = [];
  for (let i = 0; i < roads.length; i++) {
    const a = roads[i];
    if (removed.has(i) || a.oneway !== 'fwd' || !a.pts || a.pts.length < 2) continue;
    const [aux, auz, aLen] = polyUnitDir(a.pts);
    if (aLen < 25) continue;
    const aMid = samplePolyFrac(a.pts, 0.5);
    for (let j = i + 1; j < roads.length; j++) {
      const b = roads[j];
      if (removed.has(j) || b.oneway !== 'fwd' || !b.pts || b.pts.length < 2) continue;
      const sameName = Boolean(a.name && b.name && a.name === b.name);
      if (!sameName && !(a.highway === b.highway && /^(trunk|primary|secondary|tertiary)/.test(a.highway || ''))) continue;
      const [bux, buz, bLen] = polyUnitDir(b.pts);
      if (bLen < 25) continue;
      const dot = aux * bux + auz * buz;
      if (dot > -0.96) continue;
      const bMid = samplePolyFrac(b.pts, 0.5);
      const tB0 = ((b.pts[0][0] - a.pts[0][0]) * aux + (b.pts[0][1] - a.pts[0][1]) * auz);
      const tB1 = ((b.pts[b.pts.length - 1][0] - a.pts[0][0]) * aux + (b.pts[b.pts.length - 1][1] - a.pts[0][1]) * auz);
      const ovStart = Math.max(0, Math.min(tB0, tB1));
      const ovEnd = Math.min(aLen, Math.max(tB0, tB1));
      const ovLen = ovEnd - ovStart;
      if (ovLen < 25 || ovLen < Math.min(aLen, bLen) * 0.45) continue;
      const pA = projectPtToPoly(bMid[0], bMid[1], a.pts);
      const pB = projectPtToPoly(aMid[0], aMid[1], b.pts);
      // 用重叠区间内两端采样点的真法向间距，避免一侧伸出较长时被端点夹紧误判成“分岔”
      const ovPt = (tVal) => [a.pts[0][0] + aux * tVal, a.pts[0][1] + auz * tVal];
      const q0 = ovPt(ovStart + ovLen * 0.15);
      const q1 = ovPt(ovStart + ovLen * 0.85);
      const dStart = projectPtToPoly(q0[0], q0[1], b.pts).d;
      const dEnd = projectPtToPoly(q1[0], q1[1], b.pts).d;
      const qMid = ovPt(ovStart + ovLen * 0.5);
      const dMidOv = projectPtToPoly(qMid[0], qMid[1], b.pts).d;
      const gap = Math.min(dMidOv, (pA.d + pB.d) * 0.5);
      if (gap < 3.0 || gap > 24.0) continue;
      if (Math.abs(dStart - dEnd) > 4.5) continue;
      const sA = (bMid[0] - aMid[0]) * auz + (bMid[1] - aMid[1]) * (-aux);
      const sB = (aMid[0] - bMid[0]) * buz + (aMid[1] - bMid[1]) * (-bux);
      candPairs.push({ i, j, gap, score: gap + (sameName ? 0 : 12), sideOnA: sA >= 0 ? 1 : -1, sideOnB: sB >= 0 ? 1 : -1 });
    }
  }
  candPairs.sort((x, y) => x.score - y.score);

  for (const cp of candPairs) {
    const { i, j, gap: bestGap, sideOnA: bestSideOnA, sideOnB: bestSideOnB } = cp;
    if (paired.has(i) || paired.has(j) || removed.has(i) || removed.has(j)) continue;
    const a = roads[i];
    const b = roads[j];
    const aLen = polyLen(a.pts);
    const clearGap = bestGap - (a.width + b.width) * 0.5;
    paired.add(i);
    paired.add(j);
    dualSeq++;
    const dg = `dual_${dualSeq}`;

    if (clearGap < 1.2 && Math.min(aLen, polyLen(b.pts)) / Math.max(aLen, polyLen(b.pts)) >= 0.80) {
      // 档 1：紧贴且长度匹配 → 合并为单条双向多车道主干道（保持两端原路口连接不断裂！）
      const bRev = b.pts.slice().reverse();
      const nS = Math.max(2, Math.min(20, Math.round(Math.max(aLen, polyLen(b.pts)) / 25)));
      const mergedPts = [];
      for (let k = 0; k <= nS; k++) {
        const f = k / nS;
        const pa = samplePolyFrac(a.pts, f);
        const pb = samplePolyFrac(b.pts, 1 - f);
        mergedPts.push([round1((pa[0] + pb[0]) * 0.5), round1((pa[1] + pb[1]) * 0.5)]);
      }
      // 保证较长端（若 >3m 伸出）仍完整延至路口，绝不缩短拉断路网！
      const endGap0 = Math.hypot(a.pts[0][0] - bRev[0][0], a.pts[0][1] - bRev[0][1]);
      if (endGap0 > 12) mergedPts[0] = [round1(a.pts[0][0]), round1(a.pts[0][1])];
      const endGap1 = Math.hypot(a.pts[a.pts.length - 1][0] - bRev[bRev.length - 1][0], a.pts[a.pts.length - 1][1] - bRev[bRev.length - 1][1]);
      if (endGap1 > 12) mergedPts[mergedPts.length - 1] = [round1(a.pts[a.pts.length - 1][0]), round1(a.pts[a.pts.length - 1][1])];
      const bothImplicit = !a.explicitLanes && !b.explicitLanes;
      const mergedLanes = bothImplicit
        ? (bestGap <= 9.5 ? 4 : 6)
        : Math.max(2, Math.min(8, (a.lanes || 2) + (b.lanes || 2)));
      const laneW = /^(trunk|primary)/.test(a.highway || '') ? 3.25 : 3.10;
      const mergedW = round1(Math.max(10.5, Math.min(26.0, mergedLanes * laneW + 1.0)));
      snapMap.push({ oldPts: a.pts, newPts: mergedPts, maxSnap: bestGap * 0.9 + 5.0 });
      snapMap.push({ oldPts: b.pts, newPts: mergedPts, maxSnap: bestGap * 0.9 + 5.0 });
      a.pts = simplifyDP(mergedPts, 0.30);
      a.oneway = 'none';
      a.lanes = mergedLanes;
      a.width = mergedW;
      a.dualGroup = dg;
      a.leftSidewalk = true;
      a.rightSidewalk = true;
      a.medianWidth = 0;
      removed.add(j);
      dualPairStats.merged++;
    } else {
      // 档 2/3：保留双幅 + 内侧去砖人行道（仅留花岗岩道牙，中间交由矢量绿化带填绿）
      a.dualGroup = dg;
      b.dualGroup = dg;
      a.medianWidth = round1(Math.max(0, clearGap));
      b.medianWidth = round1(Math.max(0, clearGap));
      a.medianSide = bestSideOnA > 0 ? 'left' : 'right';
      b.medianSide = bestSideOnB > 0 ? 'left' : 'right';
      a.leftSidewalk = bestSideOnA <= 0;
      a.rightSidewalk = bestSideOnA >= 0;
      b.leftSidewalk = bestSideOnB <= 0;
      b.rightSidewalk = bestSideOnB >= 0;
      dualPairStats.splitKeep++;
    }
  }

  // 把相交支路端头无缝吸附到合并后的双向中线（防止断头悬空）
  if (snapMap.length > 0) {
    for (let i = 0; i < roads.length; i++) {
      if (removed.has(i) || paired.has(i)) continue;
      const r = roads[i];
      if (!r.pts || r.pts.length < 2) continue;
      for (const endIdx of [0, r.pts.length - 1]) {
        const ep = r.pts[endIdx];
        for (const sm of snapMap) {
          const dOld = projectPtToPoly(ep[0], ep[1], sm.oldPts).d;
          if (dOld <= 2.2) {
            const qNew = projectPtToPoly(ep[0], ep[1], sm.newPts);
            if (qNew.d <= sm.maxSnap && qNew.d > 0.2) {
              r.pts[endIdx] = [round1(qNew.x), round1(qNew.z)];
              break;
            }
          }
        }
      }
    }
  }

  // 删除已并入主干的副幅
  if (removed.size > 0) {
    const kept = [];
    for (let i = 0; i < roads.length; i++) if (!removed.has(i)) kept.push(roads[i]);
    roads.length = 0;
    roads.push(...kept);
  }

  // 识别双幅中分带缺口短连接段（len < 22m，两端分别碰同组 dualGroup 道路）→ 抑制重复标线与碎斑马线
  const dualRoads = roads.filter((r) => r.dualGroup && r.oneway === 'fwd');
  for (const r of roads) {
    if (r.dualGroup || !r.pts || r.pts.length < 2) continue;
    const len = polyLen(r.pts);
    if (len >= 22) continue;
    const p0 = r.pts[0], p1 = r.pts[r.pts.length - 1];
    const g0 = dualRoads.find((dr) => projectPtToPoly(p0[0], p0[1], dr.pts).d <= 3.5);
    const g1 = dualRoads.find((dr) => dr !== g0 && dr.dualGroup === g0?.dualGroup && projectPtToPoly(p1[0], p1[1], dr.pts).d <= 3.5);
    if (g0 && g1) {
      r.suppressMarkings = true;
      r.leftSidewalk = false;
      r.rightSidewalk = false;
      dualPairStats.connectors++;
    }
  }
  console.log(`[DUAL CARRIAGEWAY] dedupSameDir=${dualPairStats.dedupSameDir} | merged=${dualPairStats.merged} | splitKeep=${dualPairStats.splitKeep} | connectors=${dualPairStats.connectors}`);
}

// 水体与河道
const waterBodies = [];
const waterways = [];
const outsideWaters = [];
const outsideWaterways = [];
const relWaterWayIds = new Set();
for (const r of rels.values()) {
  if (r.tags?.natural === 'water' || r.tags?.waterway === 'riverbank') {
    for (const m of (r.members || [])) if (m.type === 'way') relWaterWayIds.add(m.ref);
  }
}
const pushWaterPoly = (id, name, outerLL, innerLLs = []) => {
  const shorePts = cleanRing(outerLL.map(([lo, la]) => llToXZ(lo, la)));
  if (shorePts.length < 3 || Math.abs(signedArea(shorePts)) < 40) return;
  const [mx, mz] = polyCentroid(shorePts);
  const islands = innerLLs.map((i) => cleanRing(i.map(([lo, la]) => llToXZ(lo, la)))).filter((h) => h.length >= 3 && Math.abs(signedArea(h)) >= 15);
  const bb = polyBBox(shorePts);
  if (bb.maxX < MAP_BOUNDS.minX || bb.minX > MAP_BOUNDS.maxX || bb.maxZ < MAP_BOUNDS.minZ || bb.minZ > MAP_BOUNDS.maxZ) return;
  if (isInsideCampus(mx, mz, 2.0)) {
    waterBodies.push({ id, name: name || id, shorePts, islands });
  } else {
    const clipped = clipPolyToRect(shorePts, MAP_BOUNDS);
    if (clipped.length >= 3 && Math.abs(signedArea(clipped)) >= 40) {
      const clippedIsl = islands.map((i) => clipPolyToRect(i, MAP_BOUNDS)).filter((h) => h.length >= 3 && Math.abs(signedArea(h)) >= 15);
      outsideWaters.push({ p: clipped, ...(clippedIsl.length ? { o: clippedIsl } : {}) });
    }
  }
};
for (const r of rels.values()) {
  if (r.tags?.natural !== 'water' && r.tags?.waterway !== 'riverbank') continue;
  const { outers, inners } = relToRingsLL(r);
  outers.forEach((o, i) => pushWaterPoly(`water_r${r.id}_${i}`, r.tags?.name, o, i === 0 ? inners : []));
}
for (const w of ways.values()) {
  if (relWaterWayIds.has(w.id)) continue;
  if (w.tags?.natural === 'water' || w.tags?.waterway === 'riverbank' || w.tags?.landuse === 'basin') {
    const ll = wayToLL(w);
    if (ll.length >= 4) pushWaterPoly(`water_${w.id}`, w.tags?.name, ll);
  } else if (/^(river|canal|stream)$/.test(w.tags?.waterway || '') && w.tags?.tunnel !== 'yes' && w.tags?.tunnel !== 'culvert') {
    const rawPts = wayToLL(w).map(([lo, la]) => llToXZ(lo, la));
    const width = w.tags.waterway === 'river' ? 14.0 : (w.tags.waterway === 'canal' ? 8.5 : 4.5);
    for (const run of clipPolylineToRect(rawPts, MAP_BOUNDS)) {
      clipPolylineByPred(run, (x, z) => isInsideCampus(x, z, 2.0), 4.0).forEach((ir, k) => {
        if (ir.length >= 2) waterways.push({ id: `ww_${w.id}_${k}`, name: w.tags?.name || '', width, pts: simplifyDP(ir, 0.4) });
      });
      clipPolylineByPred(run, (x, z) => !isInsideCampus(x, z, 0.5), 5.0).forEach((or) => {
        if (or.length >= 2) outsideWaterways.push({ w: width, p: simplifyDP(or, 0.6) });
      });
    }
  }
}
for (const ew of (spec.extraWaterBodies || [])) waterBodies.push(ew);

// OSM 已知绿地（供 block-lawns 与 4 源卫星融合共同参考）
const complexLawns = [];
const pushLawnPoly = (id, name, outerLL) => {
  const outerPts = cleanRing(outerLL.map(([lo, la]) => llToXZ(lo, la)));
  if (outerPts.length < 3 || Math.abs(signedArea(outerPts)) < 60) return;
  const [mx, mz] = polyCentroid(outerPts);
  if (isInsideCampus(mx, mz, 0)) complexLawns.push({ id, name: name || id, outerPts });
};
for (const w of ways.values()) {
  const ls = w.tags?.leisure || '', lu = w.tags?.landuse || '', nat = w.tags?.natural || '';
  if (/^(park|garden)$/.test(ls) || /^(grass|meadow|village_green|recreation_ground)$/.test(lu) || /^(wood|grassland)$/.test(nat)) {
    const ll = wayToLL(w);
    if (ll.length >= 4) pushLawnPoly(`lawn_${w.id}`, w.tags?.name, ll);
  }
}

// 运动场提取与自动 3D 升级（OBB 拟合）
const sportsFields = [];
const pushSportPoly = (id, kind, tags, outerLL, innerLLs = []) => {
  const polyPts = cleanRing(outerLL.map(([lo, la]) => llToXZ(lo, la)));
  if (polyPts.length < 3 || Math.abs(signedArea(polyPts)) < 80) return;
  const [mx, mz] = polyCentroid(polyPts);
  if (!isInsideCampus(mx, mz, 2.0)) return;
  const holes = innerLLs.map((i) => cleanRing(i.map(([lo, la]) => llToXZ(lo, la)))).filter((h) => h.length >= 3);
  sportsFields.push({ id, kind, sport: tags?.sport || '', name: tags?.name || '', polyPts, ...(holes.length ? { holes } : {}), bb: polyBBox(polyPts), area: Math.abs(signedArea(polyPts)) });
};
for (const r of rels.values()) {
  const ls = r.tags?.leisure || '';
  if ((/^(track|pitch|stadium)$/.test(ls) || (ls === 'sports_centre' && /athletics|running/i.test(r.tags?.sport || ''))) && !r.tags?.building) {
    const { outers, inners } = relToRingsLL(r);
    outers.forEach((o, i) => pushSportPoly(`sport_r${r.id}_${i}`, ls, r.tags, o, i === 0 ? inners : []));
  }
}
for (const w of ways.values()) {
  const ls = w.tags?.leisure || '';
  if ((/^(track|pitch|stadium)$/.test(ls) || (ls === 'sports_centre' && /athletics|running/i.test(w.tags?.sport || ''))) && !w.tags?.building) {
    const ll = wayToLL(w);
    if (ll.length >= 4) pushSportPoly(`sport_${w.id}`, ls, w.tags, ll);
  }
}

const autoStadiums = [];
const autoCourts = [];
// R3-C：球场场板(y=0.322)会盖住其下的车行道/步道；按 campus-sports-kit 真实渲染尺寸 (padW/padD) 在 0.5m 网格上检测，
// 若落入任一道路沥青带/OSM 步径带 >=2m²（8 采样格），整片放弃（真实球场绝不压路）。
const COURT_DEF_PAD = { basketball: [20.0, 32.0], volleyball: [15.0, 25.0], tennis: [16.5, 30.0], football: [28.0, 46.0] };
const courtCoversRoadOrPath = (cand) => {
  const c = Math.cos(cand.rotY || 0), s = Math.sin(cand.rotY || 0);
  const def = COURT_DEF_PAD[cand.kind] || [20.0, 32.0];
  const effW = Number.isFinite(cand.padW) ? cand.padW : Math.max(def[0], cand.w || 0);
  const effD = Number.isFinite(cand.padD) ? cand.padD : Math.max(def[1], cand.d || 0);
  const hw = Math.max(0.5, effW * 0.5 - 0.2), hd = Math.max(0.5, effD * 0.5 - 0.2);
  const lines = [];
  for (const r of roads) { if (Array.isArray(r.pts) && r.pts.length >= 2) lines.push({ pts: r.pts, hw: (r.width || 6) * 0.5 }); }
  for (const p of paths) { if (Array.isArray(p.pts) && p.pts.length >= 2) lines.push({ pts: p.pts, hw: p.halfW || ((p.width || 2.4) * 0.5) }); }
  if (!lines.length) return false;
  let hit = 0;
  for (let lx = -hw; lx <= hw + 1e-6; lx += 0.5) {
    for (let lz = -hd; lz <= hd + 1e-6; lz += 0.5) {
      const wx = cand.cx + lx * c + lz * s, wz = cand.cz - lx * s + lz * c;
      let inside = false;
      for (const ln of lines) {
        const pts = ln.pts, rr = ln.hw * ln.hw;
        for (let i = 0; i < pts.length - 1 && !inside; i++) {
          if (distPtSegSq(wx, wz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < rr) inside = true;
        }
        if (inside) break;
      }
      if (inside && ++hit >= 8) return true;
    }
  }
  return false;
};
const upgradedSportsIds = new Set(spec.upgradedSportsIdsExtra || []);

// 先识别跑道体育场（leisure=track / stadium / sports_centre+athletics，以及 OSM 误标为 pitch 的 400m 田径场）
const trackCandidates = sportsFields
  .filter((s) => {
    if (s.area < 2200) return false;
    if (s.kind === 'track' || s.kind === 'stadium' || (s.kind === 'sports_centre' && /athletics|running/i.test(s.sport || ''))) return true;
    if (s.kind !== 'pitch') return false;
    const nm = String(s.name || '');
    const sp = String(s.sport || '');
    if (/广场|plaza|square/i.test(nm)) return false;
    if (/basketball|tennis|volleyball|badminton|baseball|table_tennis/i.test(sp)) return false;
    const obb = computeMinOBB(s.polyPts);
    if (!obb || obb.w < 72 || obb.d < 145 || obb.w > 145 || obb.d > 235) return false;
    const ratio = obb.d / Math.max(1, obb.w);
    if (ratio < 1.50 || ratio > 2.35) return false;
    if (/田径|运动场|体育场|操场|track|stadium/i.test(nm)) return true;
    if (/soccer|football/i.test(sp)) return false;
    return obb.w >= 76 && obb.d >= 155 && (s.polyPts.length >= 10 || (s.holes && s.holes.length > 0));
  })
  .sort((a, b) => (b.kind === 'track' ? 1 : 0) - (a.kind === 'track' ? 1 : 0) || b.area - a.area);
for (const tr of trackCandidates) {
  if (upgradedSportsIds.has(tr.id)) continue;
  const obb = computeMinOBB(tr.polyPts);
  const isNonTrack = tr.kind === 'stadium' || tr.kind === 'sports_centre';
  if (isNonTrack && (/^(soccer|football)$/i.test(tr.sport || '') || obb.d < 135 || obb.w < 72)) continue;
  if (obb.w < 38 || obb.d < 72 || obb.w > 160 || obb.d > 240) continue;
  // 去重同中心
  if (autoStadiums.some((st) => Math.hypot(st.cx - obb.cx, st.cz - obb.cz) < 40)) continue;
  const is400 = obb.d >= 145 && obb.w >= 78;
  const trackW = is400 ? 9.8 : 6.4;
  autoStadiums.push({
    name: `${pascal}_Stadium_${autoStadiums.length + 1}`,
    cx: obb.cx, cz: obb.cz,
    outerW: obb.w, outerD: obb.d,
    outerR: round1(Math.min(obb.w * 0.48, obb.d * 0.30)),
    trackW,
    pitchW: round1(Math.min(70, Math.max(22, obb.w - trackW * 2 - 12))),
    pitchL: round1(Math.min(110, Math.max(36, obb.d - trackW * 2 - 46))),
    rotY: obb.rotY,
    trackColor: 'red',
  });
  upgradedSportsIds.add(tr.id);
  // 压制跑道内的足球场/跳远/副 track/stadium，防 Z-fighting
  for (const sp of sportsFields) {
    if (upgradedSportsIds.has(sp.id)) continue;
    const [sx, sz] = polyCentroid(sp.polyPts);
    if (Math.hypot(sx - obb.cx, sz - obb.cz) < obb.d * 0.56 && (/soccer|football|athletics|running|long_jump|high_jump|shot_put|multi|^$/.test(sp.sport) || sp.kind === 'track' || sp.kind === 'stadium' || sp.kind === 'sports_centre')) {
      upgradedSportsIds.add(sp.id);
    }
  }
}

// 识别未升级的篮球/网球/排球场（支持多片并列自动平铺 + 单片画线尺寸兜底）
if (!spec.skipAutoCourts) {
  for (const sp of sportsFields) {
    if (upgradedSportsIds.has(sp.id) || sp.kind !== 'pitch') continue;
    const kind = /basketball/i.test(sp.sport) ? 'basketball'
      : /tennis/i.test(sp.sport) ? 'tennis'
      : /volleyball/i.test(sp.sport) ? 'volleyball'
      : null;
    if (!kind) continue;
    const obb = computeMinOBB(sp.polyPts);
    const unitW = kind === 'basketball' ? 19.5 : (kind === 'tennis' ? 16.5 : 14.0);
    const unitL = kind === 'basketball' ? 32.0 : (kind === 'tennis' ? 30.0 : 24.0);
    const lineMin = kind === 'basketball' ? { wMin: 11.5, wMax: 22.0, dMin: 23.0, dMax: 36.0, cw: 15.2, cd: 28.0 }
      : (kind === 'tennis' ? { wMin: 8.5, wMax: 19.5, dMin: 19.5, dMax: 36.0, cw: 11.6, cd: 24.2 }
        : { wMin: 7.0, wMax: 16.0, dMin: 14.5, dMax: 27.0, cw: 9.8, cd: 18.8 });
    const isSinglePainted = obb.w >= lineMin.wMin && obb.w <= lineMin.wMax && obb.d >= lineMin.dMin && obb.d <= lineMin.dMax;
    if (!isSinglePainted && (obb.w < unitW * 0.65 || obb.d < unitL * 0.65 || obb.d > 260)) continue;
    // 判断沿短轴还是长轴排布多片
    const tryLayout = (orientSwap) => {
      const spanA = orientSwap ? obb.d : obb.w; // 横向（排多片）
      const spanB = orientSwap ? obb.w : obb.d; // 纵向（球场长）
      const cols = Math.max(1, Math.round(spanA / unitW));
      const rows = Math.max(1, Math.round(spanB / unitL));
      if (cols * rows > 18) return null;
      const fill = (cols * rows * unitW * unitL) / Math.max(1, obb.w * obb.d);
      if (fill < 0.58 || fill > 1.38) return null;
      return { cols, rows, orientSwap, score: Math.abs(1 - fill) };
    };
    const l0 = tryLayout(false), l1 = tryLayout(true);
    let lay = (l0 && l1) ? (l0.score <= l1.score ? l0 : l1) : (l0 || l1);
    let cw = unitW, cd = unitL;
    if (!lay && isSinglePainted) {
      lay = { cols: 1, rows: 1, orientSwap: false, score: 0 };
      cw = round1(Math.max(lineMin.cw, Math.min(unitW, obb.w + 1.2)));
      cd = round1(Math.max(lineMin.cd, Math.min(unitL, obb.d + 1.2)));
    }
    if (!lay) continue;
    const rot = lay.orientSwap ? round3(obb.rotY + Math.PI * 0.5) : obb.rotY;
    const c = Math.cos(rot), s = Math.sin(rot);
    const spanA = lay.orientSwap ? obb.d : obb.w;
    const spanB = lay.orientSwap ? obb.w : obb.d;
    const stepX = lay.cols > 1 ? spanA / lay.cols : 0;
    const stepZ = lay.rows > 1 ? spanB / lay.rows : 0;
    let placed = 0;
    for (let ix = 0; ix < lay.cols; ix++) {
      for (let iz = 0; iz < lay.rows; iz++) {
        const lx = lay.cols > 1 ? (ix - (lay.cols - 1) * 0.5) * stepX : 0;
        const lz = lay.rows > 1 ? (iz - (lay.rows - 1) * 0.5) * stepZ : 0;
        const wx = round1(obb.cx + lx * c + lz * s);
        const wz = round1(obb.cz - lx * s + lz * c);
        const cand = { name: `${pascal}_${kind}_${autoCourts.length + 1}`, kind, cx: wx, cz: wz, rotY: rot, w: cw, d: cd };
        const hitsExisting = autoCourts.some((ec) => obbOverlap(ec, cand, 0.8))
          || autoStadiums.some((st) => obbOverlap({ cx: st.cx, cz: st.cz, w: st.outerW, d: st.outerD, rotY: st.rotY }, cand, 0.4))
          || courtCoversRoadOrPath(cand);
        if (!hitsExisting) { autoCourts.push(cand); placed++; }
      }
    }
    if (placed > 0) upgradedSportsIds.add(sp.id);
  }
}

const shiftPtObj = (o) => (spec.shiftPolyPts === true && o ? { ...o, ...(Number.isFinite(o.cx) ? { cx: round1(o.cx + osmDx), cz: round1(o.cz + osmDz) } : {}), ...(Number.isFinite(o.x) ? { x: round1(o.x + osmDx), z: round1(o.z + osmDz) } : {}) } : o);
const stadiumSpecs = Array.isArray(spec.stadiumSpecs) ? spec.stadiumSpecs.map(shiftPtObj) : autoStadiums;
const courtSpecs = Array.isArray(spec.courtSpecs) ? spec.courtSpecs.map(shiftPtObj) : [...autoCourts, ...(spec.extraCourtSpecs || []).map(shiftPtObj)];

// 校门与去重
const gates = [];
for (const g of gateNodes) {
  const [x, z] = llToXZ(g.lon, g.lat);
  if (gates.some((e) => Math.hypot(e.x - x, e.z - z) < 18)) continue;
  gates.push({ name: g.name, x, z, halfGap: 11.0 });
}
for (const eg of (spec.extraGates || [])) gates.push({ halfGap: 11.0, ...shiftPtObj(eg) });
if (!gates.some((g) => Math.hypot(g.x, g.z) < 20)) {
  gates.unshift({ name: originWGS84.landmark || `${shortName}正门`, x: 0, z: 0, halfGap: 12.0 });
}

let planMetaRoadSource = 'osm';
let roadlessEnclaveCount = 0;

// ---- 道路零断头闭环治理已后移至 Step 9b（四期卫星图解码后），以卫星沥青/开阔草坪为真源校验 ----

console.log(`[OSM EXTRACT] bldgs=${filteredBuildings.length} (out=${outsideBuildings.length}) | roads=${roads.length} (out=${outsideRoads.length}) | paths=${paths.length} | water=${waterBodies.length}+${waterways.length} | stadiums=${stadiumSpecs.length} | courts=${courtSpecs.length} | gates=${gates.length}`);

// ================= 8. 四源多时段 1.0m/px 卫星底图下载与拼接（全局原子缓存） =================
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
}
function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50) return null;
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idats = [];
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') {
      width = buf.readUInt32BE(pos + 8); height = buf.readUInt32BE(pos + 12);
      bitDepth = buf[pos + 16]; colorType = buf[pos + 17];
    } else if (type === 'IDAT') idats.push(buf.subarray(pos + 8, pos + 8 + len));
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (!width || !height || bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) return null;
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const rgba = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const rowOff = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const x = raw[rowOff + i];
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      cur[i] = f === 1 ? (x + a) & 255 : f === 2 ? (x + b) & 255 : f === 3 ? (x + ((a + b) >> 1)) & 255 : f === 4 ? (x + paeth(a, b, c)) & 255 : x;
    }
    const outOff = y * width * 4;
    if (bpp === 4) rgba.set(cur, outOff);
    else {
      for (let x = 0; x < width; x++) {
        rgba[outOff + x * 4] = cur[x * 3];
        rgba[outOff + x * 4 + 1] = cur[x * 3 + 1];
        rgba[outOff + x * 4 + 2] = cur[x * 3 + 2];
        rgba[outOff + x * 4 + 3] = 255;
      }
    }
    const tmp = prev; prev = cur; cur = tmp;
  }
  return { width, height, data: rgba };
}
function decodeImageToRGBA(filePath) {
  const png = decodePng(filePath);
  if (png) return png;
  const tmpPng = path.join(os.tmpdir(), `satdec_${mapId}_${process.pid}_${Math.random().toString(36).slice(2, 6)}.png`);
  const ps = `Add-Type -AssemblyName System.Drawing; $b=New-Object System.Drawing.Bitmap('${filePath.replace(/'/g, "''")}'); $b.Save('${tmpPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose();`;
  execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'pipe' });
  try { return decodePng(tmpPng); } finally { try { fs.unlinkSync(tmpPng); } catch {} }
}
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makePngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePngRGB(width, height, rgbBuf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgbBuf.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([sig, makePngChunk('IHDR', ihdr), makePngChunk('IDAT', zlib.deflateSync(raw, { level: 5 })), makePngChunk('IEND', Buffer.alloc(0))]);
}

const W = MAP_MINIMAP_BOUNDS.maxX - MAP_MINIMAP_BOUNDS.minX;
const H = MAP_MINIMAP_BOUNDS.maxZ - MAP_MINIMAP_BOUNDS.minZ;
const SOURCES = [
  { key: 'summer', label: 'Tencent Summer z17 (GCJ->WGS)', z: 17, gcj02: true, urlFn: (tx, ty, z) => `https://p0.map.gtimg.com/sateTiles/${z}/${tx >> 4}/${((1 << z) - 1 - ty) >> 4}/${tx}_${(1 << z) - 1 - ty}.jpg` },
  { key: 'winter', label: 'Amap Winter Leaf-Off z18 (GCJ->WGS)', z: 18, gcj02: true, urlFn: (tx, ty, z) => `https://webst0${((tx + ty) % 4) + 1}.is.autonavi.com/appmaptile?style=6&x=${tx}&y=${ty}&z=${z}` },
  { key: 'autumn', label: 'Bing Aerial Autumn z17 (WGS-84)', z: 17, gcj02: false, urlFn: (tx, ty, z) => `https://ecn.t${(tx + ty) & 3}.tiles.virtualearth.net/tiles/a${toQuadKey(tx, ty, z)}.jpeg?g=1` },
  { key: 'spring', label: 'Esri World Imagery z17 (WGS-84)', z: 17, gcj02: false, urlFn: (tx, ty, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}` },
];

async function downloadAndStitch({ key, z, gcj02, urlFn, outJpg }) {
  const [offDx, offDz] = Array.isArray(spec.satOffsets?.[key]) ? spec.satOffsets[key] : [0, 0];
  const metaTag = `${lat0.toFixed(6)}_${lon0.toFixed(6)}_${MAP_MINIMAP_BOUNDS.minX}_${MAP_MINIMAP_BOUNDS.maxX}_${MAP_MINIMAP_BOUNDS.minZ}_${MAP_MINIMAP_BOUNDS.maxZ}_${offDx}_${offDz}`;
  const tagFile = outJpg + '.meta';
  if (fs.existsSync(outJpg) && fs.existsSync(tagFile) && fs.readFileSync(tagFile, 'utf8').trim() === metaTag && (skipSat || fs.statSync(outJpg).size > 20000)) {
    console.log(`[SAT CACHE] ${key} (${W}x${H})`);
    return outJpg;
  }
  const xzToLL = (wx, wz) => {
    const lat = lat0 - (wz + offDz) / 110540;
    const lon = lon0 + (wx + offDx) / (111320 * cosLat0);
    return gcj02 ? wgs2gcj(lat, lon) : { lat, lon };
  };
  const nw = xzToLL(MAP_MINIMAP_BOUNDS.minX, MAP_MINIMAP_BOUNDS.minZ);
  const se = xzToLL(MAP_MINIMAP_BOUNDS.maxX, MAP_MINIMAP_BOUNDS.maxZ);
  const tNW = ll2tileFloat(nw.lat, nw.lon, z);
  const tSE = ll2tileFloat(se.lat, se.lon, z);
  const tx0 = Math.floor(tNW.x), tx1 = Math.floor(tSE.x);
  const ty0 = Math.floor(tNW.y), ty1 = Math.floor(tSE.y);

  const cacheDir = path.join(TILE_CACHE_ROOT, `${key}_z${z}`);
  fs.mkdirSync(cacheDir, { recursive: true });
  const tasks = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      tasks.push({ tx, ty, file: path.join(cacheDir, `${tx}_${ty}.jpg`), url: urlFn(tx, ty, z) });
    }
  }
  let ok = 0, cached = 0, fail = 0, ptr = 0;
  const t0 = Date.now();
  async function worker() {
    while (ptr < tasks.length) {
      const t = tasks[ptr++];
      if (fs.existsSync(t.file) && fs.statSync(t.file).size > 400) { cached++; ok++; continue; }
      let done = false;
      for (let att = 0; att < 3 && !done; att++) {
        try {
          const r = await fetch(t.url, {
            signal: AbortSignal.timeout(9000),
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          });
          if (r.ok) {
            const buf = Buffer.from(await r.arrayBuffer());
            if (buf.length > 400) {
              const tmp = `${t.file}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 6)}`;
              fs.writeFileSync(tmp, buf);
              try { fs.renameSync(tmp, t.file); } catch { try { fs.unlinkSync(tmp); } catch {} }
              done = true;
            }
          }
        } catch {}
      }
      if (done) ok++; else fail++;
    }
  }
  await Promise.all(Array.from({ length: 16 }, () => worker()));
  const cropX = (tNW.x - tx0) * 256, cropY = (tNW.y - ty0) * 256;
  const cropW = (tSE.x - tNW.x) * 256, cropH = (tSE.y - tNW.y) * 256;
  const rawW = (tx1 - tx0 + 1) * 256, rawH = (ty1 - ty0 + 1) * 256;
  const psFile = path.join(os.tmpdir(), `stitch_${mapId}_${key}_${process.pid}.ps1`);
  const tmpOut = outJpg + `.tmp.${process.pid}.jpg`;
  const psCode = `$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$raw = New-Object System.Drawing.Bitmap(${rawW}, ${rawH}, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gRaw = [System.Drawing.Graphics]::FromImage($raw)
$gRaw.Clear([System.Drawing.Color]::FromArgb(196, 200, 196))
$dir = '${cacheDir.replace(/'/g, "''")}'
for ($ty = ${ty0}; $ty -le ${ty1}; $ty++) {
  for ($tx = ${tx0}; $tx -le ${tx1}; $tx++) {
    $p = Join-Path $dir "$($tx)_$($ty).jpg"
    if (Test-Path $p) {
      try {
        $tile = [System.Drawing.Image]::FromFile($p)
        $gRaw.DrawImage($tile, [int](($tx - ${tx0}) * 256), [int](($ty - ${ty0}) * 256), [int]256, [int]256)
        $tile.Dispose()
      } catch {}
    }
  }
}
$gRaw.Dispose()
$dst = New-Object System.Drawing.Bitmap(${W}, ${H}, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gDst = [System.Drawing.Graphics]::FromImage($dst)
$gDst.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$dstRect = New-Object System.Drawing.RectangleF([float]0, [float]0, [float]${W}, [float]${H})
$srcRect = New-Object System.Drawing.RectangleF([float]${cropX.toFixed(3)}, [float]${cropY.toFixed(3)}, [float]${cropW.toFixed(3)}, [float]${cropH.toFixed(3)})
$gDst.DrawImage($raw, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$gDst.Dispose()
$raw.Dispose()
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]88)
$savePath = '${tmpOut.replace(/'/g, "''")}'
$dst.Save($savePath, $enc, $ep)
$dst.Dispose()
if (-not (Test-Path $savePath)) { throw "Save produced no file: $savePath" }
`;
  fs.writeFileSync(psFile, '\uFEFF' + psCode, 'utf8');
  try {
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], { stdio: 'pipe', encoding: 'utf8' });
  } catch (e) {
    console.error('[STITCH ERR ' + key + ']', e.stderr || e.stdout || e.message);
    throw e;
  }
  try { fs.unlinkSync(psFile); } catch {}
  if (!fs.existsSync(tmpOut)) throw new Error('Stitch missing tmpOut: ' + tmpOut);
  if (fs.existsSync(outJpg)) fs.unlinkSync(outJpg);
  fs.renameSync(tmpOut, outJpg);
  fs.writeFileSync(tagFile, metaTag, 'utf8');
  console.log(`[SAT ${key}] ${ok}/${tasks.length} tiles (cached=${cached}, fail=${fail}) -> ${W}x${H} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return outJpg;
}

const satPaths = {};
for (const src of SOURCES) {
  satPaths[src.key] = await downloadAndStitch({ ...src, outJpg: path.join(macroDir, `${mapId}_sat_${src.key}_1m.jpg`) });
}

if (fetchOnly) {
  console.log(`[FETCH-ONLY DONE] ${mapId}`);
  process.exit(0);
}

// 写出 basemap_lock.json
const lockPath = path.join(specsDir, 'basemap_lock.json');
const prevLock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : {};
const lockObj = {
  version: '4.6-multi-season',
  campus: mapId,
  mapName,
  sourceType: 'multi_season_satellite_ortho',
  boundarySource: primaryOsmId,
  originWGS84,
  worldBounds: MAP_MINIMAP_BOUNDS,
  pxPerMeter: 1.0,
  baseImage: path.relative(CAMPUS_ROOT, satPaths.summer).replace(/\\/g, '/'),
  multiSeasonImages: Object.fromEntries(Object.entries(satPaths).map(([k, p]) => [k, path.relative(CAMPUS_ROOT, p).replace(/\\/g, '/')])),
  satOffsets: spec.satOffsets || {},
  osmShift: spec.osmShift || [0, 0],
  approved: approveLock ? true : !!prevLock.approved,
  approvedAt: approveLock ? new Date().toISOString() : (prevLock.approvedAt || null),
  updatedAt: new Date().toISOString(),
};
fs.writeFileSync(lockPath, JSON.stringify(lockObj, null, 2), 'utf8');

// ================= 9. 四源像素融合：2m 地表 RLE + 多时段树种提取 =================
const imgS = decodeImageToRGBA(satPaths.summer);
const imgW = decodeImageToRGBA(satPaths.winter);
const imgA = decodeImageToRGBA(satPaths.autumn);
const imgE = decodeImageToRGBA(satPaths.spring);
if (!imgS || !imgW || !imgA || !imgE) throw new Error('Failed to decode one or more satellite mosaics');

// ================= 9b. 卫星实证道路闭环治理 v2.0（防越草坪乱拉 / 裁开阔草坪出头 / 仅实证真调头盘） =================
{
  const turningCirclePts = turningCircleNodes.map((n) => llToXZ(n.lon, n.lat));
  const samplePx = (img, wx, wz) => {
    const px = Math.round(wx - MAP_MINIMAP_BOUNDS.minX);
    const py = Math.round(wz - MAP_MINIMAP_BOUNDS.minZ);
    if (px < 0 || py < 0 || px >= img.width || py >= img.height) return null;
    const o = (py * img.width + px) * 4;
    return [img.data[o], img.data[o + 1], img.data[o + 2]];
  };
  // 区分「明亮开阔草坪」与「深色常绿行道树荫（保护武大/同济/中南树荫大道）」
  const isBrightOpenLawn = (img, wx, wz) => {
    const rgb = samplePx(img, wx, wz);
    if (!rgb) return false;
    const [r, g, b] = rgb;
    const exg = 2 * g - r - b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return exg >= 28 && lum >= 68 && g >= r + 8 && g >= b + 6;
  };
  const isSatVeg = (img, wx, wz) => {
    const rgb = samplePx(img, wx, wz);
    if (!rgb) return false;
    const [r, g, b] = rgb;
    const exg = 2 * g - r - b;
    return (exg >= 24 && g >= r + 6 && g >= b + 4) || (g > r + 14 && g > b + 10);
  };
  const isSatAsphalt = (img, wx, wz) => {
    const rgb = samplePx(img, wx, wz);
    if (!rgb) return false;
    const [r, g, b] = rgb;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return sat <= 24 && lum >= 32 && lum <= 185;
  };
  const segBlockedByOpenLawn = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.ceil(len));
    let lawnHits = 0;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const qx = ax + (bx - ax) * t, qz = az + (bz - az) * t;
      if (isBrightOpenLawn(imgW, qx, qz) && isBrightOpenLawn(imgS, qx, qz)) lawnHits++;
    }
    return lawnHits / Math.max(1, n - 1) >= 0.55;
  };
  const hasVerifiedTurnPad = (px, pz) => {
    // 仅认 OSM 显式标注的 highway=turning_circle / turning_loop；禁止因停车场/广场水泥灰误判为圆盘调头鼓包！
    return turningCirclePts.some((tc) => Math.hypot(px - tc[0], pz - tc[1]) <= 6.5);
  };
  const polyLenR = (pts) => {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  };
  const trimPolyEnd = (pts, fromStart, trimM) => {
    const arr = fromStart ? pts.slice() : pts.slice().reverse();
    let rem = trimM;
    while (arr.length >= 2 && rem > 0.01) {
      const dx = arr[1][0] - arr[0][0], dz = arr[1][1] - arr[0][1];
      const sl = Math.hypot(dx, dz);
      if (sl <= rem + 0.2) { rem -= sl; arr.shift(); }
      else {
        const t = rem / sl;
        arr[0] = [round1(arr[0][0] + dx * t), round1(arr[0][1] + dz * t)];
        rem = 0;
      }
    }
    if (arr.length < 2) return null;
    return fromStart ? arr : arr.reverse();
  };
  const projOther = (px, pz, skipIdx) => {
    let bestD = Infinity, bestX = px, bestZ = pz, bestIdx = -1;
    for (let j = 0; j < roads.length; j++) {
      if (j === skipIdx) continue;
      const pts = roads[j].pts;
      if (!pts || pts.length < 2) continue;
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
        const qx = ax + dx * t, qz = az + dz * t;
        const d = Math.hypot(px - qx, pz - qz);
        if (d < bestD) { bestD = d; bestX = qx; bestZ = qz; bestIdx = j; }
      }
    }
    return { d: bestD, x: bestX, z: bestZ, idx: bestIdx };
  };
  const nearBoundaryOrGate = (px, pz, bTol = 8.0) => {
    for (const g of gates) if (Math.hypot(px - g.x, pz - g.z) <= 22) return true;
    for (const bPts of allCampusPolys) {
      for (let i = 0; i < bPts.length; i++) {
        const a = bPts[i], b = bPts[(i + 1) % bPts.length];
        const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
        if (Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t)) <= bTol) return true;
      }
    }
    return false;
  };
  const nearTunnelPortal = (px, pz) => tunnelPortalPts.some((tp) => Math.hypot(px - tp.x, pz - tp.z) <= 10.0);
  const nearBuildingPassage = (px, pz) => buildingPassagePts.some((tp) => Math.hypot(px - tp.x, pz - tp.z) <= 4.5);
  const ptInsideAnyBldg = (qx, qz) => {
    for (const b of filteredBuildings) {
      if (qx < b.minX || qx > b.maxX || qz < b.minZ || qz > b.maxZ) continue;
      if (!ptInPoly(qx, qz, b.polyPts)) continue;
      const inHole = (b.holes || []).some((h) => ptInPoly(qx, qz, h));
      if (!inHole) return true;
    }
    return false;
  };
  const segHitsAnyBldg = (ax, az, bx, bz) => {
    for (const t of [0.35, 0.65]) {
      const qx = ax + (bx - ax) * t, qz = az + (bz - az) * t;
      if (ptInsideAnyBldg(qx, qz)) return true;
    }
    return false;
  };
  const roadPiercesBuilding = (pts) => {
    let total = 0, hits = 0;
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s], b = pts[s + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (segLen < 2.0) continue;
      const steps = Math.max(2, Math.min(10, Math.round(segLen / 4.0)));
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        total++;
        if (ptInsideAnyBldg(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) hits++;
      }
    }
    return total >= 2 && hits >= 2 && (hits / total) >= 0.35;
  };

  let passageSpursPruned = 0, bldgPiercingPruned = 0;
  // Pass 0：级联清理仅用于接入穿楼通道（tunnel=building_passage/covered）的死端无名支路 + 直接横穿建筑内部多边形的无名 service 支路
  for (let pass = 0; pass < 4; pass++) {
    const keep = [];
    let removedThis = 0;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (!r.pts || r.pts.length < 2) continue;
      const isUnnamedService = r.highway === 'service' && !r.name && !r.dualGroup && !r.suppressMarkings;
      if (!isUnnamedService) {
        keep.push(r);
        continue;
      }
      const len = polyLenR(r.pts);
      const p0 = r.pts[0], pn = r.pts[r.pts.length - 1];
      if (len <= 75.0 && roadPiercesBuilding(r.pts)) {
        bldgPiercingPruned++;
        removedThis++;
        if (isInsideCampus(p0[0], p0[1], 18)) buildingPassagePts.push({ x: p0[0], z: p0[1], hw: 'service' });
        if (isInsideCampus(pn[0], pn[1], 18)) buildingPassagePts.push({ x: pn[0], z: pn[1], hw: 'service' });
        continue;
      }
      const d0 = projOther(p0[0], p0[1], i).d;
      const dn = projOther(pn[0], pn[1], i).d;
      const hitStart = d0 > 2.2 && nearBuildingPassage(p0[0], p0[1]);
      const hitEnd = dn > 2.2 && nearBuildingPassage(pn[0], pn[1]);
      if (len <= 65.0 && (hitStart || hitEnd)) {
        passageSpursPruned++;
        removedThis++;
        const otherEnd = hitStart ? pn : p0;
        if (isInsideCampus(otherEnd[0], otherEnd[1], 18)) buildingPassagePts.push({ x: otherEnd[0], z: otherEnd[1], hw: 'service' });
        continue;
      }
      keep.push(r);
    }
    roads.length = 0;
    roads.push(...keep);
    if (!removedThis) break;
  }

  let snappedEnds = 0, blockedSnaps = 0, satTrimmed = 0, prunedStubs = 0, portals = 0, verifiedCuls = 0;
  // Pass A：卫星拦截近失丁字吸附（>3.8m 跨明亮开阔草坪禁强拉）
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (!r.pts || r.pts.length < 2) continue;
    for (const endIdx of [0, r.pts.length - 1]) {
      const ep = r.pts[endIdx];
      if (nearTunnelPortal(ep[0], ep[1]) || nearBoundaryOrGate(ep[0], ep[1], 4.5)) continue;
      const hit = projOther(ep[0], ep[1], i);
      if (hit.d > 0.6 && hit.d <= 10.5 && !segHitsAnyBldg(ep[0], ep[1], hit.x, hit.z)) {
        if (hit.d > 3.8 && segBlockedByOpenLawn(ep[0], ep[1], hit.x, hit.z)) {
          blockedSnaps++;
          continue;
        }
        r.pts[endIdx] = [round1(hit.x), round1(hit.z)];
        snappedEnds++;
      }
    }
  }
  // Pass B：卫星裁剪尽端道路刺入明亮开阔草坪的出头残段（冬夏双期 × 3 侧点全中才裁，严保树荫大道）
  const trimExamples = [];
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (!r.pts || r.pts.length < 2) continue;
    if (r.dualGroup || /^(trunk|primary|secondary)/.test(r.highway || '')) continue;
    const hw = Math.max(2.0, (r.width || 6) * 0.5);
    for (const fromStart of [true, false]) {
      if (!r.pts || r.pts.length < 2) break;
      const ep = fromStart ? r.pts[0] : r.pts[r.pts.length - 1];
      const np = fromStart ? r.pts[1] : r.pts[r.pts.length - 2];
      if (projOther(ep[0], ep[1], i).d <= 2.6) continue;
      if (nearBoundaryOrGate(ep[0], ep[1], 10.0) || nearTunnelPortal(ep[0], ep[1])) continue;
      const dx = np[0] - ep[0], dz = np[1] - ep[1];
      const l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      const nx = -uz, nz = ux;
      const off = Math.min(2.0, hw * 0.38);
      let lawnM = 0;
      for (let m = 0; m <= 24; m++) {
        const cx = ep[0] + ux * m, cz = ep[1] + uz * m;
        const okAll = [-off, 0, off].every((o) =>
          isBrightOpenLawn(imgW, cx + nx * o, cz + nz * o) && isBrightOpenLawn(imgS, cx + nx * o, cz + nz * o)
        );
        if (okAll) lawnM++; else break;
      }
      if (lawnM >= 4) {
        const curLen = polyLenR(r.pts);
        const cutM = Math.min(lawnM - 1, Math.max(0, curLen - 8.0));
        if (cutM >= 3.0) {
          const nextPts = trimPolyEnd(r.pts, fromStart, cutM);
          if (nextPts) {
            r.pts = nextPts;
            satTrimmed++;
            if (trimExamples.length < 6) trimExamples.push(`${r.id}:${fromStart ? 'S' : 'E'}-${cutM.toFixed(0)}m`);
          }
        }
      }
    }
  }
  // Pass C：剔除孤立无门短断头桩（< 28m，最多 2 轮级联）
  for (let pass = 0; pass < 2; pass++) {
    const keep = [];
    let removedThis = 0;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (!r.pts || r.pts.length < 2) continue;
      if (r.dualGroup || r.suppressMarkings || /^(trunk|primary|secondary)/.test(r.highway || '')) {
        keep.push(r);
        continue;
      }
      const p0 = r.pts[0], pn = r.pts[r.pts.length - 1];
      const d0 = projOther(p0[0], p0[1], i).d;
      const dn = projOther(pn[0], pn[1], i).d;
      const open0 = d0 > 2.6 && !nearBoundaryOrGate(p0[0], p0[1], 16.0) && !nearTunnelPortal(p0[0], p0[1]);
      const openN = dn > 2.6 && !nearBoundaryOrGate(pn[0], pn[1], 16.0) && !nearTunnelPortal(pn[0], pn[1]);
      if ((open0 || openN) && polyLenR(r.pts) < 28.0) {
        removedThis++;
        prunedStubs++;
        continue;
      }
      keep.push(r);
    }
    roads.length = 0;
    roads.push(...keep);
    if (!removedThis) break;
  }
  // Pass D：标注下穿隧道洞口 & 仅对经 OSM turning_circle / 卫星实证的真调头盘置 culDeSacVerified
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (!r.pts || r.pts.length < 2) continue;
    delete r.culDeSacEnd;
    delete r.culDeSacVerified;
    const p0 = r.pts[0], pn = r.pts[r.pts.length - 1];
    const hw = Math.max(2.6, (r.width || 6.0) * 0.5);
    const d0 = projOther(p0[0], p0[1], i).d;
    const dn = projOther(pn[0], pn[1], i).d;
    const tp0 = d0 > 2.2 && nearTunnelPortal(p0[0], p0[1]);
    const tpN = dn > 2.2 && nearTunnelPortal(pn[0], pn[1]);
    if (tp0 || tpN) {
      r.tunnelPortalEnd = tp0 && tpN ? 'both' : (tp0 ? 'start' : 'end');
      portals++;
    }
    const cd0 = d0 > 2.6 && !tp0 && !nearBoundaryOrGate(p0[0], p0[1], 12.0) && !r.suppressMarkings && hasVerifiedTurnPad(p0[0], p0[1], hw);
    const cdN = dn > 2.6 && !tpN && !nearBoundaryOrGate(pn[0], pn[1], 12.0) && !r.suppressMarkings && hasVerifiedTurnPad(pn[0], pn[1], hw);
    if (cd0 || cdN) {
      r.culDeSacVerified = cd0 && cdN ? 'both' : (cd0 ? 'start' : 'end');
      verifiedCuls++;
    }
  }
  console.log(`[ROAD HEAL v2] passageFiltered=${buildingPassageFiltered} passageSpursPruned=${passageSpursPruned} bldgPiercingPruned=${bldgPiercingPruned} snapped=${snappedEnds} blockedLawnSnaps=${blockedSnaps} satTrimmed=${satTrimmed}${trimExamples.length ? '(' + trimExamples.join(',') + ')' : ''} prunedStubs=${prunedStubs} portals=${portals} verifiedTurnPads=${verifiedCuls}`);

  // ================= 9c. 全要素步径闭合 · 球场裁切 · 卫星无路区庭院骨架 · 正交避障联通治理 v2.0 =================
  {
    const segDistPt = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      const qx = ax + dx * t, qz = az + dz * t;
      return { d: Math.hypot(px - qx, pz - qz), x: qx, z: qz };
    };
    const segInterParam = (ax, az, bx, bz, cx, cz, dx, dz) => {
      const rx = bx - ax, rz = bz - az;
      const sx = dx - cx, sz = dz - cz;
      const denom = rx * sz - rz * sx;
      if (Math.abs(denom) < 1e-9) return null;
      const t = ((cx - ax) * sz - (cz - az) * sx) / denom;
      const u = ((cx - ax) * rz - (cz - az) * rx) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
      return null;
    };
    const polyOfPt = (px, pz) => {
      for (let pi = 0; pi < allCampusPolys.length; pi++) {
        const bb = allCampusBBoxes[pi];
        if (px < bb.minX - 0.6 || px > bb.maxX + 0.6 || pz < bb.minZ - 0.6 || pz > bb.maxZ + 0.6) continue;
        if (ptInPoly(px, pz, allCampusPolys[pi])) return pi;
      }
      let bestPi = -1, bestD = 1.2;
      for (let pi = 0; pi < allCampusPolys.length; pi++) {
        const d = distPtPoly(px, pz, allCampusPolys[pi]);
        if (d < bestD) { bestD = d; bestPi = pi; }
      }
      return bestPi;
    };
    const segStaysInPoly = (ax, az, bx, bz, pIdx) => {
      if (pIdx < 0) return false;
      const poly = allCampusPolys[pIdx];
      if (!ptInPoly((ax + bx) * 0.5, (az + bz) * 0.5, poly)) return false;
      for (let i = 0; i < poly.length; i++) {
        const c = poly[i], d = poly[(i + 1) % poly.length];
        const t = segInterParam(ax, az, bx, bz, c[0], c[1], d[0], d[1]);
        if (t !== null && t > 0.03 && t < 0.97) return false;
      }
      return true;
    };
    const segCrossesPoly = (ax, az, bx, bz, poly, bb, tMin = 0.04, tMax = 0.96) => {
      if (Math.max(ax, bx) < bb.minX || Math.min(ax, bx) > bb.maxX || Math.max(az, bz) < bb.minZ || Math.min(az, bz) > bb.maxZ) return false;
      if (ptInPoly((ax + bx) * 0.5, (az + bz) * 0.5, poly)) return true;
      for (let i = 0; i < poly.length; i++) {
        const c = poly[i], d = poly[(i + 1) % poly.length];
        const t = segInterParam(ax, az, bx, bz, c[0], c[1], d[0], d[1]);
        if (t !== null && t > tMin && t < tMax) return true;
      }
      // 防止穿入凹角两端中点
      for (const f of [0.25, 0.75]) {
        if (ptInPoly(ax + (bx - ax) * f, az + (bz - az) * f, poly)) return true;
      }
      return false;
    };
    const mkCapsulePoly = (st, shrink = 0.4) => {
      const hw = Math.max(2, st.outerW * 0.5 - shrink);
      const hd = Math.max(2, st.outerD * 0.5 - shrink);
      const r = Math.min(hw, (st.outerR || st.outerW * 0.48) - shrink);
      const straightH = Math.max(0, hd - r);
      const cosR = Math.cos(st.rotY || 0), sinR = Math.sin(st.rotY || 0);
      const toW = (lx, lz) => [round1(st.cx + lx * cosR + lz * sinR), round1(st.cz - lx * sinR + lz * cosR)];
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8); pts.push(toW(Math.cos(a) * r, straightH + Math.sin(a) * r)); }
      for (let i = 0; i <= 8; i++) { const a = Math.PI + Math.PI * (i / 8); pts.push(toW(Math.cos(a) * r, -straightH + Math.sin(a) * r)); }
      return pts;
    };
    const mkObbPoly = (cr, shrink = 0.3) => {
      const hw = Math.max(1, (cr.w || 20) * 0.5 - shrink);
      const hd = Math.max(1, (cr.d || 32) * 0.5 - shrink);
      const cosR = Math.cos(cr.rotY || 0), sinR = Math.sin(cr.rotY || 0);
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [round1(cr.cx + lx * cosR + lz * sinR), round1(cr.cz - lx * sinR + lz * cosR)]);
    };
    const waterBBoxes = waterBodies.map((wb) => (wb.shorePts?.length >= 3 ? polyBBox(wb.shorePts) : null));
    const sportsExclPolys = [];
    for (const st of stadiumSpecs) sportsExclPolys.push({ pts: mkCapsulePoly(st, 0.5), bb: null });
    for (const cr of courtSpecs) sportsExclPolys.push({ pts: mkObbPoly(cr, 0.3), bb: null });
    for (const sp of sportsFields) {
      if (upgradedSportsIds.has(sp.id) || !/^(pitch|stadium|track)$/.test(sp.kind || '') || (sp.area || 0) < 120 || !sp.polyPts?.length) continue;
      sportsExclPolys.push({ pts: sp.polyPts, bb: null });
    }
    for (const se of sportsExclPolys) se.bb = polyBBox(se.pts);

    // P2: autoAccess/autoCourtyard 严格避让全部原始 sportsFields（含已升级运动场外框），杜绝 totASp 擦边侵入
    const sportsExclAuto = sportsExclPolys.slice();
    for (const sp of sportsFields) {
      if (!/^(pitch|stadium|track)$/.test(sp.kind || '') || (sp.area || 0) < 60 || !sp.polyPts?.length) continue;
      if (sportsExclAuto.some((x) => x.pts === sp.polyPts)) continue;
      sportsExclAuto.push({ pts: sp.polyPts, bb: polyBBox(sp.polyPts) });
    }

    // P2: 为 Step 9c 计算校园局部主轴（当 |angle| >= 0.12 rad 时 A*/庭院骨架旋转至主轴坐标系，根治 45° 锯齿！）
    const localAxisRad = (() => {
      if (Number.isFinite(spec.dominantAxisDeg)) return (spec.dominantAxisDeg * Math.PI) / 180;
      const bins = new Float64Array(360);
      const addSeg = (x0, z0, x1, z1, w) => {
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
        if (l < 8.0) return;
        let deg = ((Math.atan2(dz, dx) * 180) / Math.PI) % 90;
        if (deg < 0) deg += 90;
        bins[Math.floor(deg * 4) % 360] += l * w;
      };
      for (const r of roads) for (let i = 0; i < (r.pts || []).length - 1; i++) addSeg(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], 1.6);
      for (const b of filteredBuildings) for (let i = 0; i < (b.polyPts || []).length; i++) {
        const a = b.polyPts[i], c = b.polyPts[(i + 1) % b.polyPts.length];
        addSeg(a[0], a[1], c[0], c[1], 1.0);
      }
      let bestBin = 0, bestVal = -1;
      for (let i = 0; i < 360; i++) {
        let s = 0;
        for (let k = -3; k <= 3; k++) s += bins[(i + k + 360) % 360] * (4 - Math.abs(k));
        if (s > bestVal) { bestVal = s; bestBin = i; }
      }
      let deg = (bestBin + 0.5) * 0.25;
      if (deg > 45) deg -= 90;
      return round3((deg * Math.PI) / 180);
    })();
    const useRotGrid = Math.abs(localAxisRad) >= 0.12;
    const gCos = useRotGrid ? Math.cos(localAxisRad) : 1;
    const gSin = useRotGrid ? Math.sin(localAxisRad) : 0;
    const worldToU = (x, z) => x * gCos + z * gSin;
    const worldToV = (x, z) => -x * gSin + z * gCos;
    const uvToWX = (u, v) => u * gCos - v * gSin;
    const uvToWZ = (u, v) => u * gSin + v * gCos;

    const isInAnyWater = (qx, qz) => {
      for (let wi = 0; wi < waterBodies.length; wi++) {
        const bb = waterBBoxes[wi];
        if (!bb || qx < bb.minX || qx > bb.maxX || qz < bb.minZ || qz > bb.maxZ) continue;
        if (ptInPoly(qx, qz, waterBodies[wi].shorePts)) return true;
      }
      return false;
    };
    const isInAnySportsExcl = (qx, qz, pad = 0) => {
      for (let i = 0; i < sportsExclAuto.length; i++) {
        const se = sportsExclAuto[i];
        if (qx < se.bb.minX - pad || qx > se.bb.maxX + pad || qz < se.bb.minZ - pad || qz > se.bb.maxZ + pad) continue;
        if (ptInPoly(qx, qz, se.pts)) return true;
        if (pad > 0 && distPtPoly(qx, qz, se.pts) < pad) return true;
      }
      return false;
    };
    const isInAnyBldg = (qx, qz, pad = 0, skipIdx = -1) => {
      for (let bi = 0; bi < filteredBuildings.length; bi++) {
        if (bi === skipIdx) continue;
        const b = filteredBuildings[bi];
        if (qx < b.minX - pad || qx > b.maxX + pad || qz < b.minZ - pad || qz > b.maxZ + pad) continue;
        if (ptInPoly(qx, qz, b.polyPts)) return true;
        if (pad > 0 && distPtPoly(qx, qz, b.polyPts) < pad) return true;
      }
      return false;
    };
    const roadCenterSegs = [];
    for (const r of roads) {
      const pts = r.pts || [];
      const hw = Math.max(2.0, (r.width || 6) * 0.5);
      for (let k = 0; k < pts.length - 1; k++) roadCenterSegs.push({ ax: pts[k][0], az: pts[k][1], bx: pts[k + 1][0], bz: pts[k + 1][1], hw });
    }
    const segBlockedExact = (ax, az, bx, bz, skipBldgIdx = -1, { forbidSports = false, forbidRoadCross = false } = {}) => {
      const sMinX = Math.min(ax, bx), sMaxX = Math.max(ax, bx);
      const sMinZ = Math.min(az, bz), sMaxZ = Math.max(az, bz);
      for (let wi = 0; wi < waterBodies.length; wi++) {
        const bb = waterBBoxes[wi];
        if (bb && segCrossesPoly(ax, az, bx, bz, waterBodies[wi].shorePts, bb, 0.02, 0.98)) return true;
      }
      for (let bi = 0; bi < filteredBuildings.length; bi++) {
        const b = filteredBuildings[bi];
        if (sMaxX < b.minX || sMinX > b.maxX || sMaxZ < b.minZ || sMinZ > b.maxZ) continue;
        if (bi === skipBldgIdx) {
          if (segCrossesPoly(ax, az, bx, bz, b.polyPts, b, 0.06, 0.98)) return true;
        } else {
          if (segCrossesPoly(ax, az, bx, bz, b.polyPts, b, 0.02, 0.98)) return true;
        }
      }
      if (forbidSports) {
        for (let si = 0; si < sportsExclAuto.length; si++) {
          const se = sportsExclAuto[si];
          if (segCrossesPoly(ax, az, bx, bz, se.pts, se.bb, 0.005, 0.995)) return true;
        }
      }
      if (forbidRoadCross) {
        for (let ri = 0; ri < roadCenterSegs.length; ri++) {
          const rs = roadCenterSegs[ri];
          if (sMaxX < Math.min(rs.ax, rs.bx) || sMinX > Math.max(rs.ax, rs.bx) || sMaxZ < Math.min(rs.az, rs.bz) || sMinZ > Math.max(rs.az, rs.bz)) continue;
          const t = segInterParam(ax, az, bx, bz, rs.ax, rs.az, rs.bx, rs.bz);
          if (t !== null && t > 0.06 && t < 0.90) return true;
        }
      }
      return false;
    };
    const satPaveRatio = (ax, az, bx, bz) => {
      const n = Math.max(3, Math.ceil(Math.hypot(bx - ax, bz - az) / 3.0));
      let paved = 0, tot = 0;
      for (let s = 1; s < n; s++) {
        const t = s / n;
        const qx = ax + (bx - ax) * t, qz = az + (bz - az) * t;
        if (!samplePx(imgW, qx, qz)) continue;
        tot++;
        if (!isSatVeg(imgW, qx, qz) || !isSatVeg(imgS, qx, qz)) paved++;
      }
      return tot > 0 ? paved / tot : 0;
    };
    const isSatPavedPt = (qx, qz) => {
      if (!samplePx(imgW, qx, qz)) return false;
      return !isSatVeg(imgW, qx, qz) || !isSatVeg(imgS, qx, qz);
    };

    // Pass 0: 裁除穿越运动场/球场/跑道内部的 OSM 步径（PATH_CLIPS_SPORTS_COURT）
    let sportsClipped = 0;
    if (sportsExclPolys.length > 0 && paths.length > 0) {
      const nextPaths = [];
      for (const p of paths) {
        if (!p.pts || p.pts.length < 2) continue;
        const pbb = polyBBox(p.pts);
        const hits = sportsExclPolys.filter((se) => !(pbb.maxX < se.bb.minX || pbb.minX > se.bb.maxX || pbb.maxZ < se.bb.minZ || pbb.minZ > se.bb.maxZ)).map((se) => se.pts);
        if (!hits.length) { nextPaths.push(p); continue; }
        const outsideRuns = clipPolylineExactToPolys(p.pts, hits, false, 3.0);
        if (outsideRuns.length === 1 && outsideRuns[0].length === p.pts.length && Math.abs(polyLenR(outsideRuns[0]) - polyLenR(p.pts)) < 0.5) {
          nextPaths.push(p);
        } else {
          sportsClipped++;
          outsideRuns.forEach((run, k) => nextPaths.push({ ...p, id: k ? `${p.id}_sc${k}` : p.id, pts: run }));
        }
      }
      paths.length = 0;
      paths.push(...nextPaths);
    }

    // Pass 1: 悬空步径端点接驳（前向锥 dot>=0.35 + 禁 180°棒棒糖回折 + 禁平行人行道侧拽 + 绿地限距 4.5m + 同多边形）
    let pathSnapped = 0, pathPruned = 0;
    const findNearestTarget = (px, pz, skipPathIdx, maxEdgeDist, outUx = null, outUz = null) => {
      let best = null;
      const pPoly = polyOfPt(px, pz);
      for (let rIdx = 0; rIdx < roads.length; rIdx++) {
        const r = roads[rIdx];
        const pts = r.pts || [];
        const hw = Math.max(2.0, (r.width || 6) * 0.5);
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
          const hit = segDistPt(px, pz, ax, az, bx, bz);
          const edgeD = Math.max(0, hit.d - hw);
          if (edgeD > maxEdgeDist) continue;
          const sl = Math.hypot(bx - ax, bz - az) || 1;
          const tux = (bx - ax) / sl, tuz = (bz - az) / sl;
          const dx = px - hit.x, dz = pz - hit.z, dl = Math.hypot(dx, dz) || 1;
          const tx = hit.d > hw + 0.1 ? hit.x + (dx / dl) * (hw + 0.05) : hit.x;
          const tz = hit.d > hw + 0.1 ? hit.z + (dz / dl) * (hw + 0.05) : hit.z;
          if (outUx !== null && edgeD > 1.8) {
            // 平行路旁人行道禁侧拽成梳齿！
            if (Math.abs(outUx * tux + outUz * tuz) >= 0.80 && edgeD <= 6.5) continue;
            const sx = tx - px, sz = tz - pz, sdl = Math.hypot(sx, sz) || 1;
            if ((sx / sdl) * outUx + (sz / sdl) * outUz < 0.35) continue;
            if (pPoly >= 0 && polyOfPt(tx, tz) !== pPoly) continue;
          }
          if (!best || edgeD < best.edgeD) {
            best = { kind: 'road', key: `r:${rIdx}:${k}`, edgeD, cx: hit.x, cz: hit.z, x: tx, z: tz };
          }
        }
      }
      for (let j = 0; j < paths.length; j++) {
        if (j === skipPathIdx) continue;
        const pts = paths[j].pts || [];
        const hw = paths[j].halfW || 1.3;
        for (let k = 0; k < pts.length - 1; k++) {
          const hit = segDistPt(px, pz, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]);
          const edgeD = Math.max(0, hit.d - hw);
          if (edgeD > maxEdgeDist) continue;
          if (outUx !== null && edgeD > 1.8) {
            const sx = hit.x - px, sz = hit.z - pz, sdl = Math.hypot(sx, sz) || 1;
            if ((sx / sdl) * outUx + (sz / sdl) * outUz < 0.35) continue;
            if (pPoly >= 0 && polyOfPt(hit.x, hit.z) !== pPoly) continue;
          }
          if (!best || edgeD < best.edgeD) {
            best = { kind: 'path', key: `p:${j}:${k}`, edgeD, cx: hit.x, cz: hit.z, x: hit.x, z: hit.z };
          }
        }
      }
      return best;
    };
    const isNearAnyBldg = (px, pz, tol = 6.0) => {
      for (const b of filteredBuildings) {
        if (px < b.minX - tol || px > b.maxX + tol || pz < b.minZ - tol || pz > b.maxZ + tol) continue;
        if (distPtPoly(px, pz, b.polyPts) <= tol) return true;
      }
      return false;
    };
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (!p.pts || p.pts.length < 2) continue;
      const origLen = polyLenR(p.pts);
      const ends = [
        { isStart: true, ep: p.pts[0], prev: p.pts[1] },
        { isStart: false, ep: p.pts[p.pts.length - 1], prev: p.pts[p.pts.length - 2] },
      ];
      const snappedHits = [];
      for (const info of ends) {
        const { ep, prev } = info;
        if (nearBoundaryOrGate(ep[0], ep[1], 3.0)) continue;
        if (findNearestTarget(ep[0], ep[1], i, 1.8)) continue; // 已接通
        const odx = ep[0] - prev[0], odz = ep[1] - prev[1];
        const odl = Math.hypot(odx, odz);
        if (odl < 0.5) continue;
        const outUx = odx / odl, outUz = odz / odl;
        const snap = findNearestTarget(ep[0], ep[1], i, 12.0, outUx, outUz);
        if (!snap || snap.edgeD <= 1.8) continue;
        // 绿地穿越限距 4.5m（防越草坪强拽！）
        const pave = satPaveRatio(ep[0], ep[1], snap.x, snap.z);
        if (pave < 0.30 && snap.edgeD > 4.5) continue;
        // 禁 <30m 短径两端吸附到同一点/同一线段形成 180° 棒棒糖回折
        if (origLen < 30.0 && snappedHits.some((h) => h.key === snap.key || Math.hypot(h.x - snap.x, h.z - snap.z) <= 3.0)) continue;
        const pPoly = polyOfPt(ep[0], ep[1]);
        if (pPoly >= 0 && !segStaysInPoly(ep[0], ep[1], snap.x, snap.z, pPoly)) continue;
        if (segBlockedExact(ep[0], ep[1], snap.x, snap.z, -1, { forbidSports: true })) continue;
        snappedHits.push({ ...info, ...snap });
      }
      for (const h of snappedHits) {
        if (h.isStart) p.pts.unshift([round1(h.x), round1(h.z)]);
        else p.pts.push([round1(h.x), round1(h.z)]);
        p.snapped = true;
        pathSnapped++;
      }
    }

    // Pass 2: 清理既不靠路也不靠楼的极短孤立漂浮步径碎渣（< 10m）
    const keptPaths = [];
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (!p.pts || p.pts.length < 2) continue;
      if (polyLenR(p.pts) < 10.0) {
        const p0 = p.pts[0], pn = p.pts[p.pts.length - 1];
        const ok0 = Boolean(findNearestTarget(p0[0], p0[1], i, 2.2)) || isNearAnyBldg(p0[0], p0[1], 6.0);
        const okN = Boolean(findNearestTarget(pn[0], pn[1], i, 2.2)) || isNearAnyBldg(pn[0], pn[1], 6.0);
        if (!ok0 && !okN) { pathPruned++; continue; }
      }
      keptPaths.push(p);
    }
    paths.length = 0;
    paths.push(...keptPaths);

    // 预判被封闭 O/U 型建筑完全环抱的内庭院小楼（不硬穿外楼墙拉线）
    const courtyardInnerSet = new Set();
    for (let bi = 0; bi < filteredBuildings.length; bi++) {
      const b = filteredBuildings[bi];
      if ((b.area || 0) < 80 || !b.polyPts?.length) continue;
      const [cxB, czB] = polyCentroid(b.polyPts);
      let enclosed = false;
      for (let oi = 0; oi < filteredBuildings.length && !enclosed; oi++) {
        if (oi === bi) continue;
        const big = filteredBuildings[oi];
        if ((big.area || 0) <= (b.area || 0) * 1.1) continue;
        if (cxB < big.minX || cxB > big.maxX || czB < big.minZ || czB > big.maxZ) continue;
        if (big.holes && big.holes.some((h) => ptInPoly(cxB, czB, h))) {
          enclosed = true;
          break;
        }
        // 8 向射线若 >=7 条命中同一外环建筑（<=42m），视为内庭建筑
        let hitBig = 0;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rx = cxB + Math.cos(ang) * 42, rz = czB + Math.sin(ang) * 42;
          if (segCrossesPoly(cxB, czB, rx, rz, big.polyPts, big, 0.01, 0.99)) hitBig++;
        }
        if (hitBig >= 7) enclosed = true;
      }
      if (enclosed) { courtyardInnerSet.add(bi); b.courtyardInner = true; }
    }

    // 通用正交障碍感知 4m-栅格 Dijkstra / A* 路由器（仅走本多边形内，禁穿楼/水/球场/非目标车道中心，卫星铺装优先 + 直行优先）
    const simplifyOrthoPts = (rawPts) => {
      if (rawPts.length <= 2) return rawPts;
      const out = [rawPts[0]];
      for (let i = 1; i < rawPts.length - 1; i++) {
        const a = out[out.length - 1], b = rawPts[i], c = rawPts[i + 1];
        const col = Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 0.05;
        if (!col) out.push(b);
      }
      out.push(rawPts[rawPts.length - 1]);
      return out.map(([x, z]) => [round1(x), round1(z)]);
    };
    // 障碍安全拉直（消除旋转校区 45° 锯齿阶梯，严格禁穿楼/水/球场/车道中心/跨界，且不牺牲卫星铺装覆盖）
    const pullSafeString = (pts, skipBldgIdx, pIdx, forbidRoadCross = true) => {
      if (!Array.isArray(pts) || pts.length <= 2) return pts;
      const out = [pts[0]];
      let i = 0;
      while (i < pts.length - 1) {
        let bestJ = i + 1;
        const a = pts[i];
        for (let j = pts.length - 1; j > i + 1; j--) {
          const b = pts[j];
          const directLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (directLen < 0.5) continue;
          if (!segStaysInPoly(a[0], a[1], b[0], b[1], pIdx)) continue;
          if (segBlockedExact(a[0], a[1], b[0], b[1], skipBldgIdx, { forbidSports: true, forbidRoadCross })) continue;
          // 防止斜向抄近道切入原路径避开的草坪：要求拉直段铺装占比不明显低于原折线段
          let subPaveSum = 0, subLenSum = 0;
          for (let k = i; k < j; k++) {
            const p0 = pts[k], p1 = pts[k + 1];
            const sl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            if (sl < 0.1) continue;
            subLenSum += sl;
            subPaveSum += satPaveRatio(p0[0], p0[1], p1[0], p1[1]) * sl;
          }
          const origPave = subLenSum > 0 ? subPaveSum / subLenSum : 0;
          const dirPave = satPaveRatio(a[0], a[1], b[0], b[1]);
          const isStair = (j - i >= 3) && (subLenSum / directLen >= 1.22); // 典型 45° 锯齿阶梯比值 ≈ 1.41
          if (dirPave + (isStair ? 0.25 : 0.10) < origPave) continue;
          bestJ = j;
          break;
        }
        out.push(pts[bestJ]);
        i = bestJ;
      }
      return out.map(([x, z]) => [round1(x), round1(z)]);
    };
    const pathHasExactConflict = (pts, skipBldgIdx, forbidRoadCross = false) => {
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        if (segBlockedExact(ax, az, bx, bz, skipBldgIdx, { forbidSports: true, forbidRoadCross })) return true;
        // 严检非自身建筑的 0.5%..99.5% 擦角穿刺（修 btbu_fc:auto_courtyard_0_45:bldg_524665991）
        const sMinX = Math.min(ax, bx), sMaxX = Math.max(ax, bx);
        const sMinZ = Math.min(az, bz), sMaxZ = Math.max(az, bz);
        for (let bi = 0; bi < filteredBuildings.length; bi++) {
          if (bi === skipBldgIdx) continue;
          const b = filteredBuildings[bi];
          if (sMaxX < b.minX || sMinX > b.maxX || sMaxZ < b.minZ || sMinZ > b.maxZ) continue;
          if (segCrossesPoly(ax, az, bx, bz, b.polyPts, b, 0.005, 0.995)) return true;
        }
      }
      return false;
    };
    const buildPolyGrid = (pIdx, box = null, cellSz = 4.0, bldgPad = 1.2) => {
      const poly = allCampusPolys[pIdx];
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      const samplePts = box
        ? [[box.minX, box.minZ], [box.maxX, box.minZ], [box.maxX, box.maxZ], [box.minX, box.maxZ]]
        : poly;
      for (const [px, pz] of samplePts) {
        const u = worldToU(px, pz), v = worldToV(px, pz);
        if (u < minU) minU = u; if (u > maxU) maxU = u;
        if (v < minV) minV = v; if (v > maxV) maxV = v;
      }
      // 夹紧至多边形外框（按旋转坐标）
      let pMinU = Infinity, pMaxU = -Infinity, pMinV = Infinity, pMaxV = -Infinity;
      for (const [px, pz] of poly) {
        const u = worldToU(px, pz), v = worldToV(px, pz);
        if (u < pMinU) pMinU = u; if (u > pMaxU) pMaxU = u;
        if (v < pMinV) pMinV = v; if (v > pMaxV) pMaxV = v;
      }
      minU = Math.floor(Math.max(pMinU, minU) / cellSz) * cellSz;
      maxU = Math.ceil(Math.min(pMaxU, maxU) / cellSz) * cellSz;
      minV = Math.floor(Math.max(pMinV, minV) / cellSz) * cellSz;
      maxV = Math.ceil(Math.min(pMaxV, maxV) / cellSz) * cellSz;
      const gw = Math.max(2, Math.ceil((maxU - minU) / cellSz) + 1);
      const gh = Math.max(2, Math.ceil((maxV - minV) / cellSz) + 1);
      if (gw * gh > 72000) return null;
      const walk = new Uint8Array(gw * gh);
      const cellCost = new Float32Array(gw * gh);
      // 估算世界 bbox 用于建筑快筛
      const corners = [[minU, minV], [maxU, minV], [maxU, maxV], [minU, maxV]].map(([u, v]) => [uvToWX(u, v), uvToWZ(u, v)]);
      const wbb = polyBBox(corners);
      const localBldgs = filteredBuildings.filter((b) => !(b.maxX < wbb.minX - 2 || b.minX > wbb.maxX + 2 || b.maxZ < wbb.minZ - 2 || b.minZ > wbb.maxZ + 2));
      for (let gz = 0; gz < gh; gz++) {
        const v = minV + gz * cellSz;
        const row = gz * gw;
        for (let gx = 0; gx < gw; gx++) {
          const u = minU + gx * cellSz;
          const wx = uvToWX(u, v), wz = uvToWZ(u, v);
          if (!ptInPoly(wx, wz, poly)) continue;
          if (isInAnyWater(wx, wz)) continue;
          if (isInAnySportsExcl(wx, wz, bldgPad >= 0.6 ? 0.3 : 0.05)) continue;
          let hitB = false;
          for (let i = 0; i < localBldgs.length; i++) {
            const b = localBldgs[i];
            if (wx < b.minX - bldgPad || wx > b.maxX + bldgPad || wz < b.minZ - bldgPad || wz > b.maxZ + bldgPad) continue;
            if (ptInPoly(wx, wz, b.polyPts) || distPtPoly(wx, wz, b.polyPts) < bldgPad) { hitB = true; break; }
          }
          if (hitB) continue;
          walk[row + gx] = 1;
          cellCost[row + gx] = isSatPavedPt(wx, wz) ? 1.0 : 4.2;
        }
      }
      return {
        minU, minV, cellSz, gw, gh, walk, cellCost,
        toU: worldToU, toV: worldToV,
        cellWX: (gx, gz) => uvToWX(minU + gx * cellSz, minV + gz * cellSz),
        cellWZ: (gx, gz) => uvToWZ(minU + gx * cellSz, minV + gz * cellSz),
      };
    };
    const runOrthoDijkstra = (g, startIdxs, goalSet, roadBlocked = null, maxCost = 420) => {
      const N = g.gw * g.gh;
      const INF = 1e12;
      const dist = new Float64Array(N * 5); // state = idx * 5 + dir (0..3, 4=init)
      dist.fill(INF);
      const prevS = new Int32Array(N * 5).fill(-1);
      // 简易二叉小根堆
      const hS = [], hK = [];
      const push = (st, key) => {
        hS.push(st); hK.push(key);
        let i = hS.length - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (hK[p] <= hK[i]) break;
          let t = hS[p]; hS[p] = hS[i]; hS[i] = t;
          t = hK[p]; hK[p] = hK[i]; hK[i] = t;
          i = p;
        }
      };
      const pop = () => {
        const s = hS[0], k = hK[0];
        const ls = hS.pop(), lk = hK.pop();
        if (hS.length > 0) {
          hS[0] = ls; hK[0] = lk;
          let i = 0, n = hS.length;
          while (true) {
            let best = i, l = (i << 1) + 1, r = l + 1;
            if (l < n && hK[l] < hK[best]) best = l;
            if (r < n && hK[r] < hK[best]) best = r;
            if (best === i) break;
            let t = hS[i]; hS[i] = hS[best]; hS[best] = t;
            t = hK[i]; hK[i] = hK[best]; hK[best] = t;
            i = best;
          }
        }
        return [s, k];
      };
      for (const idx of startIdxs) {
        if (idx < 0 || idx >= N) continue;
        const st = idx * 5 + 4;
        dist[st] = 0;
        push(st, 0);
      }
      const dxD = [1, -1, 0, 0], dzD = [0, 0, 1, -1];
      let foundSt = -1;
      while (hS.length > 0) {
        const [st, dCur] = pop();
        if (dCur > dist[st] || dCur > maxCost) continue;
        const idx = (st / 5) | 0;
        const pDir = st % 5;
        if (goalSet.has(idx)) { foundSt = st; break; }
        const gx = idx % g.gw, gz = (idx / g.gw) | 0;
        for (let dir = 0; dir < 4; dir++) {
          const nx = gx + dxD[dir], nz = gz + dzD[dir];
          if (nx < 0 || nx >= g.gw || nz < 0 || nz >= g.gh) continue;
          const nIdx = nz * g.gw + nx;
          if (!goalSet.has(nIdx)) {
            if (!g.walk[nIdx]) continue;
            if (roadBlocked && roadBlocked[nIdx]) continue;
          }
          const turnPen = (pDir < 4 && pDir !== dir) ? 0.85 : 0;
          const nd = dCur + g.cellCost[nIdx] + turnPen;
          const nSt = nIdx * 5 + dir;
          if (nd < dist[nSt]) {
            dist[nSt] = nd;
            prevS[nSt] = st;
            push(nSt, nd);
          }
        }
      }
      if (foundSt < 0) return null;
      const rev = [];
      let cur = foundSt;
      while (cur >= 0) {
        const idx = (cur / 5) | 0;
        const gx = idx % g.gw, gz = (idx / g.gw) | 0;
        rev.push([round1(g.cellWX(gx, gz)), round1(g.cellWZ(gx, gz))]);
        cur = prevS[cur];
      }
      return rev.reverse();
    };
    const nearestWalkCell = (g, wx, wz, maxR = 3) => {
      const gx0 = Math.round((g.toU(wx, wz) - g.minU) / g.cellSz);
      const gz0 = Math.round((g.toV(wx, wz) - g.minV) / g.cellSz);
      let best = -1, bestD = Infinity;
      for (let dz = -maxR; dz <= maxR; dz++) {
        for (let dx = -maxR; dx <= maxR; dx++) {
          const gx = gx0 + dx, gz = gz0 + dz;
          if (gx < 0 || gx >= g.gw || gz < 0 || gz >= g.gh) continue;
          const idx = gz * g.gw + gx;
          if (!g.walk[idx]) continue;
          const d = dx * dx + dz * dz;
          const score = d * (g.cellCost[idx] <= 1.1 ? 0.6 : 1.0);
          if (score < bestD) { bestD = score; best = idx; }
        }
      }
      return best;
    };
    const bldgWallAnchors = (bi) => {
      const b = filteredBuildings[bi];
      const poly = b.polyPts;
      const orient = signedArea(poly) >= 0 ? 1 : -1;
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        const ex = c[0] - a[0], ez = c[1] - a[1], elen = Math.hypot(ex, ez);
        if (elen < 3.0) continue;
        const nx = (ez / elen) * orient, nz = (-ex / elen) * orient;
        const fracs = elen > 24 ? [0.25, 0.5, 0.75] : [0.5];
        for (const f of fracs) out.push({ x: a[0] + ex * f, z: a[1] + ez * f, nx, nz });
      }
      return out;
    };

    // Pass 2b: 无路主校区/飞地（或几乎无内路的飞地）生成卫星铺装优先的正交庭院步行骨架（honest missing_osm_roads，零虚构沥青公路）
    let spineAdded = 0;
    const minDistPtsToNet = (b, segs) => {
      let best = Infinity;
      const poly = b.polyPts;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        const mx = (a[0] + c[0]) * 0.5, mz = (a[1] + c[1]) * 0.5;
        for (let s = 0; s < segs.length; s++) {
          const ns = segs[s];
          const minX = Math.min(ns.ax, ns.bx) - ns.hw - 8, maxX = Math.max(ns.ax, ns.bx) + ns.hw + 8;
          const minZ = Math.min(ns.az, ns.bz) - ns.hw - 8, maxZ = Math.max(ns.az, ns.bz) + ns.hw + 8;
          if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
          const d = Math.min(
            segDistPt(a[0], a[1], ns.ax, ns.az, ns.bx, ns.bz).d,
            segDistPt(mx, mz, ns.ax, ns.az, ns.bx, ns.bz).d,
            segDistPt(ns.ax, ns.az, a[0], a[1], c[0], c[1]).d,
            segDistPt(ns.bx, ns.bz, a[0], a[1], c[0], c[1]).d
          ) - ns.hw;
          if (d < best) best = d;
          if (best <= 0) return 0;
        }
      }
      return best;
    };
    const buildTrueNetSegs = () => {
      const segs = [];
      for (const r of roads) {
        const pts = r.pts || [], hw = Math.max(2.0, (r.width || 6) * 0.5);
        for (let k = 0; k < pts.length - 1; k++) segs.push({ ax: pts[k][0], az: pts[k][1], bx: pts[k + 1][0], bz: pts[k + 1][1], hw, isRoad: true, polyIdx: polyOfPt((pts[k][0] + pts[k + 1][0]) * 0.5, (pts[k][1] + pts[k + 1][1]) * 0.5) });
      }
      for (const p of paths) {
        if (p.autoAccess) continue;
        const pts = p.pts || [], hw = p.halfW || 1.3;
        for (let k = 0; k < pts.length - 1; k++) segs.push({ ax: pts[k][0], az: pts[k][1], bx: pts[k + 1][0], bz: pts[k + 1][1], hw, isRoad: false, polyIdx: polyOfPt((pts[k][0] + pts[k + 1][0]) * 0.5, (pts[k][1] + pts[k + 1][1]) * 0.5) });
      }
      return segs;
    };
    let trueNetSegs = buildTrueNetSegs();
    for (let pIdx = 0; pIdx < allCampusPolys.length; pIdx++) {
      const polyBldgs = [];
      for (let bi = 0; bi < filteredBuildings.length; bi++) {
        const b = filteredBuildings[bi];
        if (courtyardInnerSet.has(bi) || (b.area || 0) < 80 || !b.polyPts?.length) continue;
        const [cxB, czB] = polyCentroid(b.polyPts);
        if (polyOfPt(cxB, czB) === pIdx) polyBldgs.push(bi);
      }
      if (polyBldgs.length < 1) continue;
      const intRoads = roads.filter((r) => {
        if (!r.pts?.length) return false;
        const m = r.pts[r.pts.length >> 1];
        return polyOfPt(m[0], m[1]) === pIdx && distPtPoly(m[0], m[1], allCampusPolys[pIdx]) >= 2.0;
      }).length;
      const intOsmPaths = paths.filter((p) => {
        if (p.autoAccess || p.autoCourtyard || !p.pts?.length) return false;
        const m = p.pts[p.pts.length >> 1];
        return polyOfPt(m[0], m[1]) === pIdx;
      }).length;
      const strandedInPoly = polyBldgs.filter((bi) => minDistPtsToNet(filteredBuildings[bi], trueNetSegs) > 5.5);
      const isSingleRoadless = pIdx > 0 && intRoads === 0 && intOsmPaths === 0 && strandedInPoly.length === 1;
      const isSparse = isSingleRoadless || (intRoads === 0 && intOsmPaths === 0) || (intRoads === 0 && strandedInPoly.length >= Math.max(2, Math.ceil(polyBldgs.length * 0.5))) || (intRoads <= 2 && polyBldgs.length >= 6 && strandedInPoly.length >= Math.ceil(polyBldgs.length * 0.6));
      if (!isSparse || strandedInPoly.length < 1) continue;

      if (pIdx === 0 && roads.length === 0 && intOsmPaths === 0) planMetaRoadSource = 'missing_osm_roads';
      else if (pIdx > 0 && campusEnclaves[pIdx - 1]) { campusEnclaves[pIdx - 1].roadSource = 'missing_osm_roads'; roadlessEnclaveCount++; }

      const pbb = allCampusBBoxes[pIdx];
      const pSpan = Math.max(pbb.maxX - pbb.minX, pbb.maxZ - pbb.minZ);
      const cellSz = pSpan > 480 ? 6.0 : 4.0;
      const g = buildPolyGrid(pIdx, null, cellSz);
      if (!g) continue;
      // 种子节点 = 现有路/步径在本多边形内落点，否则最近校门/外部道路贴界点
      const seedCells = new Set();
      for (const ns of trueNetSegs) {
        if (ns.polyIdx !== pIdx) continue;
        const sl = Math.hypot(ns.bx - ns.ax, ns.bz - ns.az);
        const steps = Math.max(1, Math.ceil(sl / cellSz));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const ci = nearestWalkCell(g, ns.ax + (ns.bx - ns.ax) * t, ns.az + (ns.bz - ns.az) * t, 2);
          if (ci >= 0) seedCells.add(ci);
        }
      }
      if (seedCells.size === 0) {
        const poly = allCampusPolys[pIdx];
        for (const gt of gates) {
          if (distPtPoly(gt.x, gt.z, poly) <= 22) {
            const ci = nearestWalkCell(g, gt.x, gt.z, 4);
            if (ci >= 0) seedCells.add(ci);
          }
        }
        if (seedCells.size === 0) {
          for (const or of outsideRoads) {
            for (const pt of (or.p || [])) {
              if (distPtPoly(pt[0], pt[1], poly) <= 18) {
                const ci = nearestWalkCell(g, pt[0], pt[1], 4);
                if (ci >= 0) { seedCells.add(ci); break; }
              }
            }
          }
        }
        if (seedCells.size === 0) {
          // 退回最靠南且位于卫星铺装区的可走格
          let bestCi = -1, bestZ = -Infinity;
          for (let gz = g.gh - 1; gz >= 0 && bestCi < 0; gz--) {
            for (let gx = 0; gx < g.gw; gx++) {
              const idx = gz * g.gw + gx;
              if (g.walk[idx] && g.cellCost[idx] <= 1.1) { bestCi = idx; break; }
            }
          }
          if (bestCi < 0) {
            for (let idx = 0; idx < g.walk.length; idx++) if (g.walk[idx]) { bestCi = idx; break; }
          }
          if (bestCi >= 0) seedCells.add(bestCi);
        }
      }
      if (seedCells.size === 0) continue;

      const rootPt = [...seedCells][0];
      const rx0 = g.cellWX(rootPt % g.gw, (rootPt / g.gw) | 0);
      const rz0 = g.cellWZ(rootPt % g.gw, (rootPt / g.gw) | 0);
      const todo = strandedInPoly.slice().sort((a, b) => {
        const ca = polyCentroid(filteredBuildings[a].polyPts), cb = polyCentroid(filteredBuildings[b].polyPts);
        return Math.hypot(ca[0] - rx0, ca[1] - rz0) - Math.hypot(cb[0] - rx0, cb[1] - rz0);
      });
      for (const bi of todo) {
        const anchors = bldgWallAnchors(bi);
        const startSet = new Set();
        let bestAnc = null, bestAncCi = -1, bestAncCost = Infinity;
        for (const anc of anchors) {
          const ox = anc.x + anc.nx * 1.4, oz = anc.z + anc.nz * 1.4;
          const ci = nearestWalkCell(g, ox, oz, 2);
          if (ci < 0) continue;
          startSet.add(ci);
          const sc = g.cellCost[ci] + (seedCells.has(ci) ? -10 : 0);
          if (sc < bestAncCost) { bestAncCost = sc; bestAnc = anc; bestAncCi = ci; }
        }
        if (startSet.size === 0) continue;
        if ([...startSet].some((ci) => seedCells.has(ci))) continue;
        let route = runOrthoDijkstra(g, [...startSet], seedCells, null, 600);
        if (!route || route.length < 2) {
          // 若单一种子被球场/窄门墙隔断，把本栋所在连通域最靠外路/南缘的铺装格补入种子重连
          const vis = new Uint8Array(g.gw * g.gh);
          const q = [...startSet];
          for (const ci of q) vis[ci] = 1;
          let qi = 0;
          let bestNewSeed = -1, bestNewScore = Infinity;
          const polyB = allCampusPolys[pIdx];
          while (qi < q.length) {
            const c = q[qi++];
            const gx = c % g.gw, gz = (c / g.gw) | 0;
            const wx = g.cellWX(gx, gz), wz = g.cellWZ(gx, gz);
            const bd = distPtPoly(wx, wz, polyB);
            if (bd <= g.cellSz * 2.2) {
              const sc = bd + (g.cellCost[c] <= 1.1 ? 0 : 8);
              if (sc < bestNewScore) { bestNewScore = sc; bestNewSeed = c; }
            }
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = gx + dx, nz = gz + dz;
              if (nx < 0 || nx >= g.gw || nz < 0 || nz >= g.gh) continue;
              const ni = nz * g.gw + nx;
              if (!vis[ni] && g.walk[ni]) { vis[ni] = 1; q.push(ni); }
            }
          }
          if (bestNewSeed >= 0) {
            seedCells.add(bestNewSeed);
            route = runOrthoDijkstra(g, [...startSet], seedCells, null, 600);
          }
        }
        if (!route || route.length < 2) continue;
        // 沿路径注册回 seedCells，形成干净连通正交庭院树！
        for (let k = 0; k < route.length - 1; k++) {
          const [ax, az] = route[k], [bx, bz] = route[k + 1];
          const sl = Math.hypot(bx - ax, bz - az);
          const steps = Math.max(1, Math.ceil(sl / cellSz));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const gx = Math.round((g.toU(ax + (bx - ax) * t, az + (bz - az) * t) - g.minU) / g.cellSz);
            const gz = Math.round((g.toV(ax + (bx - ax) * t, az + (bz - az) * t) - g.minV) / g.cellSz);
            if (gx >= 0 && gx < g.gw && gz >= 0 && gz < g.gh) {
              const idx = gz * g.gw + gx;
              if (g.walk[idx]) { seedCells.add(idx); g.cellCost[idx] = Math.min(g.cellCost[idx], 0.35); }
            }
          }
        }
        // 在起端接回建筑墙面 0.0m 锚点
        const firstP = route[0];
        let snapAnc = bestAnc;
        let bestAD = Infinity;
        for (const anc of anchors) {
          const d = Math.hypot(anc.x - firstP[0], anc.z - firstP[1]);
          if (d < bestAD) { bestAD = d; snapAnc = anc; }
        }
        const rawPts = (snapAnc && bestAD >= 0.8 && bestAD <= 9.0 && !segBlockedExact(snapAnc.x, snapAnc.z, firstP[0], firstP[1], bi, { forbidSports: true }))
          ? [[round1(snapAnc.x), round1(snapAnc.z)], ...route]
          : route;
        const pulledPts = pullSafeString(simplifyOrthoPts(rawPts), bi, pIdx, true);
        if (pulledPts.length >= 2 && !pathHasExactConflict(pulledPts, bi, false)) {
          paths.push({ id: `auto_courtyard_${pIdx}_${bi}`, halfW: 1.75, kind: 'footway', autoCourtyard: true, pts: pulledPts });
          spineAdded++;
        }
      }
    }
    trueNetSegs = buildTrueNetSegs();

    // Pass 3: 「每一栋 >=80m² 非内庭建筑至少有路联通」— 仅连真实路网/OSM步道/庭院骨架（禁 auto_access 中段串连）
    //         优先级：① 同多边形正交直连 → ② 1 拐 L 型正交绕行 → ③ 4m 栅格避障正交 A*（禁穿楼/水/球场/车道中心/跨界）
    const stranded = [];
    for (let bi = 0; bi < filteredBuildings.length; bi++) {
      const b = filteredBuildings[bi];
      if (courtyardInnerSet.has(bi) || (b.area || 0) < 80 || !Array.isArray(b.polyPts) || b.polyPts.length < 3) continue;
      if (minDistPtsToNet(b, trueNetSegs) > 5.5) stranded.push(bi);
    }

    let accessAdded = 0, stillStranded = 0;
    let routeStats = { straight: 0, lElbow: 0, aStar: 0 };
    const findStraightOrElbow = (bi, pIdx) => {
      const anchors = bldgWallAnchors(bi);
      let bestStraight = null;
      let bestElbow = null;
      for (const anc of anchors) {
        for (let s = 0; s < trueNetSegs.length; s++) {
          const ns = trueNetSegs[s];
          if (ns.polyIdx !== pIdx) continue;
          const h = segDistPt(anc.x, anc.z, ns.ax, ns.az, ns.bx, ns.bz);
          const gap = Math.max(0, h.d - ns.hw);
          if (gap > 115.0) continue;
          const dx = h.x - anc.x, dz = h.z - anc.z, dl = Math.hypot(dx, dz) || 1;
          const endX = ns.isRoad && h.d > ns.hw + 0.2 ? h.x - (dx / dl) * ns.hw : h.x;
          const endZ = ns.isRoad && h.d > ns.hw + 0.2 ? h.z - (dz / dl) * ns.hw : h.z;
          if (polyOfPt(endX, endZ) !== pIdx) continue;
          const dotOut = ((endX - anc.x) / (Math.hypot(endX - anc.x, endZ - anc.z) || 1)) * anc.nx + ((endZ - anc.z) / (Math.hypot(endX - anc.x, endZ - anc.z) || 1)) * anc.nz;
          // ① 正交直连（dotOut >= 0.72, gap <= 75m）
          if (gap <= 75.0 && dotOut >= 0.72) {
            if ((!bestStraight || gap < bestStraight.score * 1.9) && segStaysInPoly(anc.x, anc.z, endX, endZ, pIdx) && !segBlockedExact(anc.x, anc.z, endX, endZ, bi, { forbidSports: true, forbidRoadCross: true })) {
              const pave = satPaveRatio(anc.x, anc.z, endX, endZ);
              const score = gap * (pave >= 0.5 ? 0.55 : (pave >= 0.25 ? 0.80 : 1.0));
              if (!bestStraight || score < bestStraight.score) {
                bestStraight = { kind: 'straight', score, gap, pts: [[round1(anc.x), round1(anc.z)], [round1(endX), round1(endZ)]] };
              }
            }
          }
          // ② 1 拐 L 型正交绕行（先沿墙外法线出射，再 90° 转至目标线段最近点）
          if (gap <= 110.0) {
            const tx = -anc.nz, tz = anc.nx;
            const projN = (endX - anc.x) * anc.nx + (endZ - anc.z) * anc.nz;
            const projT = (endX - anc.x) * tx + (endZ - anc.z) * tz;
            if (projN >= 2.0 && Math.abs(projT) >= 2.0 && projN + Math.abs(projT) <= 115.0) {
              const c1 = [anc.x + anc.nx * projN, anc.z + anc.nz * projN];
              const lLen = projN + Math.abs(projT);
              if (!bestElbow || lLen * 0.5 < bestElbow.score) {
                const ok1 = segStaysInPoly(anc.x, anc.z, c1[0], c1[1], pIdx) && segStaysInPoly(c1[0], c1[1], endX, endZ, pIdx);
                if (ok1 && polyOfPt(c1[0], c1[1]) === pIdx && !segBlockedExact(anc.x, anc.z, c1[0], c1[1], bi, { forbidSports: true, forbidRoadCross: true }) && !segBlockedExact(c1[0], c1[1], endX, endZ, bi, { forbidSports: true, forbidRoadCross: true })) {
                  const pave = (satPaveRatio(anc.x, anc.z, c1[0], c1[1]) + satPaveRatio(c1[0], c1[1], endX, endZ)) * 0.5;
                  const score = lLen * (pave >= 0.5 ? 0.60 : (pave >= 0.25 ? 0.85 : 1.05));
                  if (!bestElbow || score < bestElbow.score) {
                    bestElbow = { kind: 'lElbow', score, gap: lLen, pts: [[round1(anc.x), round1(anc.z)], [round1(c1[0]), round1(c1[1])], [round1(endX), round1(endZ)]] };
                  }
                }
              }
            }
          }
        }
      }
      return bestStraight || bestElbow;
    };
    const routeByLocalAStar = (bi, pIdx, bldgPad = 1.2, maxCost = 460, rad = 160) => {
      const b = filteredBuildings[bi];
      const [cxB, czB] = polyCentroid(b.polyPts);
      const localTargets = trueNetSegs.filter((ns) => ns.polyIdx === pIdx && Math.hypot((ns.ax + ns.bx) * 0.5 - cxB, (ns.az + ns.bz) * 0.5 - czB) <= rad + 120);
      if (!localTargets.length) return null;
      let bMinX = b.minX, bMaxX = b.maxX, bMinZ = b.minZ, bMaxZ = b.maxZ;
      const winBox = { minX: Math.min(bMinX - 45, cxB - rad), maxX: Math.max(bMaxX + 45, cxB + rad), minZ: Math.min(bMinZ - 45, czB - rad), maxZ: Math.max(bMaxZ + 45, czB + rad) };
      const g = buildPolyGrid(pIdx, winBox, 4.0, bldgPad) || buildPolyGrid(pIdx, winBox, 6.0, Math.min(bldgPad, 0.5));
      if (!g) return null;
      // 阻断穿过非目标道路沥青内部（允许紧贴道路外缘的 goalSet 终点！）
      const roadBlocked = new Uint8Array(g.gw * g.gh);
      const goalSet = new Set();
      for (const ns of localTargets) {
        const sl = Math.hypot(ns.bx - ns.ax, ns.bz - ns.az);
        const steps = Math.max(1, Math.ceil(sl / 3.0));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const wx = ns.ax + (ns.bx - ns.ax) * t, wz = ns.az + (ns.bz - ns.az) * t;
          const gx0 = Math.round((g.toU(wx, wz) - g.minU) / g.cellSz), gz0 = Math.round((g.toV(wx, wz) - g.minV) / g.cellSz);
          if (gx0 < 0 || gx0 >= g.gw || gz0 < 0 || gz0 >= g.gh) continue;
          if (ns.isRoad) {
            roadBlocked[gz0 * g.gw + gx0] = 1;
            const ringR = Math.max(1, Math.ceil((ns.hw + 1.0) / g.cellSz));
            for (let dz = -ringR; dz <= ringR; dz++) for (let dx = -ringR; dx <= ringR; dx++) {
              const rx = gx0 + dx, rz = gz0 + dz;
              if (rx < 0 || rx >= g.gw || rz < 0 || rz >= g.gh) continue;
              const d = Math.hypot(g.cellWX(rx, rz) - wx, g.cellWZ(rx, rz) - wz);
              if (d >= ns.hw * 0.75 && d <= ns.hw + 4.2 && g.walk[rz * g.gw + rx]) goalSet.add(rz * g.gw + rx);
            }
          } else {
            if (g.walk[gz0 * g.gw + gx0]) goalSet.add(gz0 * g.gw + gx0);
            else {
              const nc = nearestWalkCell(g, wx, wz, 1);
              if (nc >= 0) goalSet.add(nc);
            }
          }
        }
      }
      if (!goalSet.size) return null;
      const anchors = bldgWallAnchors(bi);
      const starts = new Set();
      for (const anc of anchors) {
        const nc = nearestWalkCell(g, anc.x + anc.nx * 1.4, anc.z + anc.nz * 1.4, 2);
        if (nc >= 0) starts.add(nc);
      }
      if (!starts.size) return null;
      const route = runOrthoDijkstra(g, [...starts], goalSet, roadBlocked, maxCost);
      if (!route || route.length < 2) return null;
      // 起点接回最近墙面锚点，终点接回最近路网边沿
      let sAnc = null, sBest = Infinity;
      for (const anc of anchors) {
        const d = Math.hypot(anc.x - route[0][0], anc.z - route[0][1]);
        if (d < sBest) { sBest = d; sAnc = anc; }
      }
      const lastP = route[route.length - 1];
      let eEnd = null, eBest = Infinity;
      for (const ns of localTargets) {
        const h = segDistPt(lastP[0], lastP[1], ns.ax, ns.az, ns.bx, ns.bz);
        const gap = Math.max(0, h.d - ns.hw);
        if (gap < eBest) {
          eBest = gap;
          const dx = lastP[0] - h.x, dz = lastP[1] - h.z, dl = Math.hypot(dx, dz) || 1;
          eEnd = ns.isRoad && h.d > ns.hw + 0.1 ? [round1(h.x + (dx / dl) * ns.hw), round1(h.z + (dz / dl) * ns.hw)] : [round1(h.x), round1(h.z)];
        }
      }
      const fullPts = [];
      if (sAnc && sBest >= 0.6 && sBest <= 9.0 && !segBlockedExact(sAnc.x, sAnc.z, route[0][0], route[0][1], bi, { forbidSports: true })) fullPts.push([round1(sAnc.x), round1(sAnc.z)]);
      fullPts.push(...route);
      if (eEnd && eBest >= 0.6 && eBest <= 8.0 && !segBlockedExact(lastP[0], lastP[1], eEnd[0], eEnd[1], -1, { forbidSports: true })) fullPts.push(eEnd);
      const pulledPts = pullSafeString(simplifyOrthoPts(fullPts), bi, pIdx, true);
      if (pulledPts.length < 2) return null;
      if (pathHasExactConflict(pulledPts, bi, true)) return null;
      return { kind: 'aStar', pts: pulledPts };
    };

    // P2: 由近及远排序 + 共享主干集散廊道（杜绝尽端路 4~9 条平行长引线扎堆）
    stranded.sort((a, b) => minDistPtsToNet(filteredBuildings[a], trueNetSegs) - minDistPtsToNet(filteredBuildings[b], trueNetSegs));
    const collectorSegs = []; // { ax, az, bx, bz, polyIdx, pathRef }
    let collectorBranches = 0, multiRingInner = 0;
    const findCollectorBranch = (bi, pIdx, maxLen) => {
      if (!collectorSegs.length) return null;
      const anchors = bldgWallAnchors(bi);
      let best = null;
      for (const anc of anchors) {
        for (const cs of collectorSegs) {
          if (cs.polyIdx !== pIdx) continue;
          const h = segDistPt(anc.x, anc.z, cs.ax, cs.az, cs.bx, cs.bz);
          if (h.d > maxLen || h.d < 1.8) continue;
          const dx = h.x - anc.x, dz = h.z - anc.z, dl = Math.hypot(dx, dz) || 1;
          const dotOut = (dx / dl) * anc.nx + (dz / dl) * anc.nz;
          if (dotOut >= 0.72) {
            const pts = [[round1(anc.x), round1(anc.z)], [round1(h.x), round1(h.z)]];
            if (segStaysInPoly(anc.x, anc.z, h.x, h.z, pIdx) && !pathHasExactConflict(pts, bi, true)) {
              if (!best || h.d < best.len) best = { kind: 'collector', len: h.d, pts, trunk: cs.pathRef };
            }
          }
        }
      }
      return best;
    };

    // R3-C：最后手段 <=12m 短直桩（4m 栅格 pad / dotOut>=0.72 拒掉的 6~12m 近失建筑；仍严格禁穿楼/水/球场/车道、不出本多边形）
    const findShortStub = (bi, pIdx) => {
      const anchors = bldgWallAnchors(bi);
      let best = null;
      for (const anc of anchors) {
        for (const ns of trueNetSegs) {
          if (ns.polyIdx !== pIdx) continue;
          const h = segDistPt(anc.x, anc.z, ns.ax, ns.az, ns.bx, ns.bz);
          const gap = Math.max(0, h.d - ns.hw);
          if (gap > 12.0 || (best && gap >= best.gap)) continue;
          const dx = h.x - anc.x, dz = h.z - anc.z, dl = Math.hypot(dx, dz) || 1;
          if ((dx / dl) * anc.nx + (dz / dl) * anc.nz < 0.5) continue;
          const endX = ns.isRoad && h.d > ns.hw + 0.2 ? h.x - (dx / dl) * ns.hw : h.x;
          const endZ = ns.isRoad && h.d > ns.hw + 0.2 ? h.z - (dz / dl) * ns.hw : h.z;
          if (polyOfPt(endX, endZ) !== pIdx || !segStaysInPoly(anc.x, anc.z, endX, endZ, pIdx)) continue;
          if (segBlockedExact(anc.x, anc.z, endX, endZ, bi, { forbidSports: true, forbidRoadCross: true })) continue;
          const pts = [[round1(anc.x), round1(anc.z)], [round1(endX), round1(endZ)]];
          if (pathHasExactConflict(pts, bi, true)) continue;
          best = { kind: 'stub', gap, pts };
        }
      }
      return best;
    };
    // R3-C：看台诚实标签——紧贴 stadium/track 外框(<=3m)的建筑是看台/器材库，不是「迷路的楼」，不计入 stillStranded。
    const isTrackEdgeStand = (b) => sportsFields.some((sp) => /^(stadium|track)$/.test(sp.kind || '') && Array.isArray(sp.polyPts) && sp.polyPts.length >= 3 && b.polyPts.some((p) => distPtPoly(p[0], p[1], sp.polyPts) <= 3.0));
    let grandstandTagged = 0;

    for (const bi of stranded) {
      const b = filteredBuildings[bi];
      const [cxB, czB] = polyCentroid(b.polyPts);
      const pIdx = polyOfPt(cxB, czB);
      if (pIdx < 0) { stillStranded++; continue; }
      let hit = findStraightOrElbow(bi, pIdx);
      const directLen = hit ? polyLenR(hit.pts) : Infinity;
      if (!hit || directLen > 22.0) {
        const colCap = Number.isFinite(directLen) ? directLen * 0.65 : 55.0;
        const cHit = findCollectorBranch(bi, pIdx, colCap);
        if (cHit) {
          cHit.trunk.collector = true;
          hit = { kind: 'collector', pts: cHit.pts, sharedCollector: true };
          collectorBranches++;
        }
      }
      if (!hit) hit = routeByLocalAStar(bi, pIdx, 1.2, 460, 160) || routeByLocalAStar(bi, pIdx, 0.5, 950, 200);
      if (!hit) hit = findShortStub(bi, pIdx);
      if (!hit || !hit.pts || hit.pts.length < 2) {
        if (isTrackEdgeStand(b)) { b.isGrandstand = true; grandstandTagged++; continue; }
        // 多栋合围内庭复核：若 8 向 48m 射线 >=7 条命中任意他栋建筑且 A*(0.5m,950) 确无法绕出，诚实标记 courtyardInner
        let hitAny = 0;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rx = cxB + Math.cos(ang) * 48, rz = czB + Math.sin(ang) * 48;
          for (let oi = 0; oi < filteredBuildings.length; oi++) {
            if (oi === bi) continue;
            const ob = filteredBuildings[oi];
            if (segCrossesPoly(cxB, czB, rx, rz, ob.polyPts, ob, 0.01, 0.99)) { hitAny++; break; }
          }
        }
        if (hitAny >= 7) { courtyardInnerSet.add(bi); b.courtyardInner = true; multiRingInner++; continue; }
        stillStranded++;
        continue;
      }
      const pObj = { id: `auto_access_${bi}`, halfW: 1.3, kind: 'footway', autoAccess: true, ...(hit.sharedCollector ? { sharedCollector: true } : {}), pts: hit.pts };
      paths.push(pObj);
      if (!hit.sharedCollector && (hit.kind === 'lElbow' || hit.kind === 'aStar') && polyLenR(hit.pts) >= 20.0) {
        for (let k = 0; k < hit.pts.length - 1; k++) {
          collectorSegs.push({ ax: hit.pts[k][0], az: hit.pts[k][1], bx: hit.pts[k + 1][0], bz: hit.pts[k + 1][1], polyIdx: pIdx, pathRef: pObj });
        }
      }
      routeStats[hit.kind] = (routeStats[hit.kind] || 0) + 1;
      accessAdded++;
    }
    // R3-C：首触截断（first-touch truncation）——spur 按「最近优先」独立布线，先完成的 spur 不会再向后建的集散干线靠拢，
    //       结果多条 spur 并排跑完全程。这里自建筑端起（跳过前 6m）遇到「已确认连通到车行道」的任意他路(OSM步道/庭院骨架/集散干线)
    //       首次相触(笔宽重叠 0.3m)即截断尾巴。目标仅限连通路网的线（union-find 保证不造出孤岛），普通 spur 之间绝不互相截断（杜绝 A<->B 互砍）。
    let spurTruncated = 0, spurTruncM = 0, clampedEnds = 0;
    {
      const mkBB = (pts, pad) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; } return { x0: x0 - pad, z0: z0 - pad, x1: x1 + pad, z1: z1 + pad }; };
      const lines = [];
      for (const p of paths) {
        if (!Array.isArray(p.pts) || p.pts.length < 2) continue;
        if (p.autoAccess && !p.collector) continue;
        const hw = p.halfW || ((p.width || 2.4) * 0.5);
        lines.push({ ref: p, pts: p.pts, hw, bb: mkBB(p.pts, hw + 1.6) });
      }
      const nearLine = (x, z, ln, pad) => {
        if (x < ln.bb.x0 || x > ln.bb.x1 || z < ln.bb.z0 || z > ln.bb.z1) return false;
        const rr = (ln.hw + pad) * (ln.hw + pad);
        for (let i = 0; i < ln.pts.length - 1; i++) if (distPtSegSq(x, z, ln.pts[i][0], ln.pts[i][1], ln.pts[i + 1][0], ln.pts[i + 1][1]) < rr) return true;
        return false;
      };
      const par = lines.map((_, i) => i); par.push(lines.length);
      const ROADN = lines.length;
      const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
      const sampleLine = (ln, step) => { const out = []; for (let i = 0; i < ln.pts.length - 1; i++) { const a = ln.pts[i], b = ln.pts[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(L / step)); for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; };
      const roadLines = roads.filter((r) => Array.isArray(r.pts) && r.pts.length >= 2).map((r) => { const hw = (r.width || 6) * 0.5; return { pts: r.pts, hw, bb: mkBB(r.pts, hw + 1.6) }; });
      for (let i = 0; i < lines.length; i++) {
        const sm = sampleLine(lines[i], 3.0);
        for (const [x, z] of sm) { if (roadLines.some((rl) => nearLine(x, z, rl, lines[i].hw + 0.8))) { uni(i, ROADN); break; } }
        for (let j = i + 1; j < lines.length; j++) {
          if (find(i) === find(j)) continue;
          for (const [x, z] of sm) { if (nearLine(x, z, lines[j], lines[i].hw + 0.8)) { uni(i, j); break; } }
        }
      }
      const connectedLines = lines.filter((_, i) => find(i) === find(ROADN));
      // 普通 spur 之间也允许互靠：长者先截向短者（短者通常更靠近路网），用 dep 依赖链防 A->B->A 环，
      // 且被截的 spur 若尾部有别的 spur 依赖其上则放弃（不造孤岛）。
      const spurList = paths.filter((p) => p.autoAccess && !p.collector && !p.sharedCollector && Array.isArray(p.pts) && p.pts.length >= 2);
      spurList.sort((a, b) => polyLenR(b.pts) - polyLenR(a.pts));
      const dep = new Map();
      const dependsOn = (y, x) => { let cur = y, g = 0; while (cur && g++ < 64) { if (cur === x) return true; cur = dep.get(cur); } return false; };
      const nearPts = (x, z, pts, hw, pad) => { const rr = (hw + pad) * (hw + pad); for (let i = 0; i < pts.length - 1; i++) if (distPtSegSq(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < rr) return true; return false; };
      for (const sp of spurList) {
        const total = polyLenR(sp.pts);
        if (total < 16) continue;
        const spurTargets = spurList.filter((y) => y !== sp && !dependsOn(y, sp));
        let acc = 0, cutAt = null;
        outer: for (let i = 0; i < sp.pts.length - 1; i++) {
          const a = sp.pts[i], b = sp.pts[i + 1];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 1e-6) continue;
          for (let d = 0; d < L; d += 1.0) {
            if (acc + d < 6.0) continue;
            const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L;
            for (const ln of connectedLines) { if (nearLine(x, z, ln, 1.0)) { cutAt = { i, x, z, s: acc + d, tgt: null }; break outer; } }
            for (const y of spurTargets) { if (nearPts(x, z, y.pts, 1.3, 1.0)) { cutAt = { i, x, z, s: acc + d, tgt: y }; break outer; } }
          }
          acc += L;
        }
        if (!cutAt || total - cutAt.s < 8.0) continue;
        const np = sp.pts.slice(0, cutAt.i + 1).map((p) => [p[0], p[1]]);
        np.push([round1(cutAt.x), round1(cutAt.z)]);
        // 依赖本 spur 的他 spur，其端点必须仍贴着截断后的本 spur，否则放弃本次截断
        let orphan = false;
        for (const [z2, y2] of dep) {
          if (y2 !== sp) continue;
          const e = z2.pts[z2.pts.length - 1];
          if (!nearPts(e[0], e[1], np, 1.3, 1.3)) { orphan = true; break; }
        }
        if (orphan) continue;
        sp.pts = np; spurTruncated++; spurTruncM += total - cutAt.s;
        if (cutAt.tgt) dep.set(sp, cutAt.tgt);
      }
      // R3-C：路缘端点钳制——auto 路径端点若落到道路中心线附近（>0.15m 深入沥青带），沿来向退回到沥青边缘内 0.15m（停在路缘，绝不越过路轴）。
      const sdRoad = (x, z) => { let m = Infinity; for (const rl of roadLines) { if (x < rl.bb.x0 || x > rl.bb.x1 || z < rl.bb.z0 || z > rl.bb.z1) continue; for (let i = 0; i < rl.pts.length - 1; i++) { const d = Math.sqrt(distPtSegSq(x, z, rl.pts[i][0], rl.pts[i][1], rl.pts[i + 1][0], rl.pts[i + 1][1])) - rl.hw; if (d < m) m = d; } } return m; };
      const clampEnd = (pts, atEnd) => {
        const E = atEnd ? pts[pts.length - 1] : pts[0];
        const N = atEnd ? pts[pts.length - 2] : pts[1];
        if (sdRoad(E[0], E[1]) >= -0.15) return false;
        const L = Math.hypot(E[0] - N[0], E[1] - N[1]);
        if (L < 1.0 || sdRoad(N[0], N[1]) < -0.15) return false;
        // 10 步二分精确落位到路缘 -0.15m 附近（精度 <0.1m，杜绝 5% 粗步在 78m 长线上退回 3.9m 断联！）
        let lo = 0.0, hi = 1.0;
        for (let iter = 0; iter < 10; iter++) {
          const mid = (lo + hi) * 0.5;
          const mx = N[0] + (E[0] - N[0]) * mid, mz = N[1] + (E[1] - N[1]) * mid;
          if (sdRoad(mx, mz) >= -0.15) lo = mid; else hi = mid;
        }
        if (L * lo < 0.8) return false;
        const x = N[0] + (E[0] - N[0]) * lo, z = N[1] + (E[1] - N[1]) * lo;
        if (atEnd) pts[pts.length - 1] = [round1(x), round1(z)]; else pts[0] = [round1(x), round1(z)];
        return true;
      };
      for (const p of paths) {
        if (!(p.autoAccess || p.autoCourtyard) || !Array.isArray(p.pts) || p.pts.length < 2) continue;
        if (clampEnd(p.pts, true)) clampedEnds++;
        if (clampEnd(p.pts, false)) clampedEnds++;
      }
    }
    console.log(`[PATH HEAL v3] sportsClipped=${sportsClipped} pathSnapped=${pathSnapped} pathPruned=${pathPruned} courtyardInner=${courtyardInnerSet.size}(multi=${multiRingInner}) spineAdded=${spineAdded} roadSource=${planMetaRoadSource} roadlessEnclaves=${roadlessEnclaveCount} strandedBefore=${stranded.length} accessAdded=${accessAdded}(S=${routeStats.straight},L=${routeStats.lElbow},A*=${routeStats.aStar},Stub=${routeStats.stub || 0},Col=${collectorBranches}) grandstand=${grandstandTagged} spurTrunc=${spurTruncated}(${Math.round(spurTruncM)}m) endClamp=${clampedEnds} rotGrid=${useRotGrid ? ((localAxisRad * 180) / Math.PI).toFixed(1) + 'deg' : '0'} stillStranded=${stillStranded}`);
  }
}

// ================= 9a. 建筑屋顶卫星真色与洁净屋型自动采样（零屋顶设备） =================
const roofOverrides = spec.roofOverrides || {};
function extractBuildingSatRoof(b) {
  const ov = roofOverrides[b.name] || roofOverrides[b.id];
  if (ov && (ov.satRoofKind || Number.isFinite(ov.satRoofHex))) {
    return {
      satRoofKind: ov.satRoofKind || 'flat_parapet',
      satRoofHex: Number.isFinite(ov.satRoofHex) ? ov.satRoofHex : null,
    };
  }
  const poly = b.polyPts;
  if (!poly || poly.length < 3) return { satRoofKind: 'flat_parapet', satRoofHex: null };
  const spanMin = Math.min(b.maxX - b.minX, b.maxZ - b.minZ);
  const erodeM = spanMin < 10 ? 0.8 : 2.0;
  const erode2 = erodeM * erodeM;
  const px0 = Math.max(0, Math.floor(b.minX - MAP_MINIMAP_BOUNDS.minX));
  const px1 = Math.min(imgS.width - 1, Math.ceil(b.maxX - MAP_MINIMAP_BOUNDS.minX));
  const py0 = Math.max(0, Math.floor(b.minZ - MAP_MINIMAP_BOUNDS.minZ));
  const py1 = Math.min(imgS.height - 1, Math.ceil(b.maxZ - MAP_MINIMAP_BOUNDS.minZ));
  const step = b.area > 3500 ? 3 : (b.area > 900 ? 2 : 1);
  const hR = new Uint32Array(256), hG = new Uint32Array(256), hB = new Uint32Array(256);
  let cnt = 0;
  const d = imgS.data;
  for (let py = py0; py <= py1; py += step) {
    const wz = MAP_MINIMAP_BOUNDS.minZ + py + 0.5;
    for (let px = px0; px <= px1; px += step) {
      const wx = MAP_MINIMAP_BOUNDS.minX + px + 0.5;
      if (!ptInPoly(wx, wz, poly)) continue;
      if (b.holes && b.holes.some((hl) => ptInPoly(wx, wz, hl))) continue;
      let tooClose = false;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        if (distPtSegSq(wx, wz, a[0], a[1], c[0], c[1]) < erode2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const o = (py * imgS.width + px) * 4;
      hR[d[o]]++; hG[d[o + 1]]++; hB[d[o + 2]]++;
      cnt++;
    }
  }
  if (cnt < 6) {
    // 退回未腐蚀采样
    for (let py = py0; py <= py1; py += step) {
      const wz = MAP_MINIMAP_BOUNDS.minZ + py + 0.5;
      for (let px = px0; px <= px1; px += step) {
        const wx = MAP_MINIMAP_BOUNDS.minX + px + 0.5;
        if (!ptInPoly(wx, wz, poly)) continue;
        if (b.holes && b.holes.some((hl) => ptInPoly(wx, wz, hl))) continue;
        const o = (py * imgS.width + px) * 4;
        hR[d[o]]++; hG[d[o + 1]]++; hB[d[o + 2]]++;
        cnt++;
      }
    }
  }
  if (cnt < 3) return { satRoofKind: 'flat_parapet', satRoofHex: null };
  const med = (hist) => {
    let acc = 0, half = cnt * 0.5;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= half) return i; }
    return 128;
  };
  let r = med(hR), g = med(hG), bl = med(hB);
  const maxC = Math.max(r, g, bl), minC = Math.min(r, g, bl);
  const sat = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
  const canSlope = !b.holes?.length && poly.length >= 4 && poly.length <= 10 && b.area >= 90 && b.area <= 7500 && (b.height || 12) <= 22;
  let kind = 'flat_parapet';
  if (r > g + 16 && r > bl + 20 && r > 78 && sat > 22) kind = canSlope ? 'hipped_red' : 'flat_parapet';
  else if (bl > r + 18 && bl > g + 8 && sat > 24 && lum > 55 && lum < 210) kind = canSlope ? 'hipped_blue' : 'flat_parapet';
  else if ((b.category === 'historic' ? (g > r + 16 && g > bl + 10 && sat > 24) : (g > r + 24 && g > bl + 14 && sat > 32)) && lum > 55 && lum < 175) kind = canSlope ? 'hipped_green' : 'flat_parapet';
  else if (lum < 102 && sat < 24 && b.category === 'historic' && canSlope) kind = 'hipped_slate';

  // 抑制暗灰平屋顶因盛夏卫星偏绿/树荫/沥青产生的脏橄榄偏色
  if (kind === 'flat_parapet' && g > r && g > bl && sat < 30 && lum < 115) {
    r = r * 0.35 + lum * 0.65;
    g = g * 0.35 + lum * 0.65;
    bl = bl * 0.35 + lum * 0.65;
  }

  // 水彩温和提亮调色（防黑阴影死块 / 防惨白刺眼）
  const mixW = kind === 'flat_parapet' ? 0.34 : 0.18;
  r = r * (1 - mixW) + 232 * mixW;
  g = g * (1 - mixW) + 227 * mixW;
  bl = bl * (1 - mixW) + 218 * mixW;
  const newLum = 0.299 * r + 0.587 * g + 0.114 * bl;
  const clampMul = newLum < 108 ? 108 / Math.max(1, newLum) : (newLum > 222 ? 222 / newLum : 1.0);
  r = Math.max(0, Math.min(255, Math.round(r * clampMul)));
  g = Math.max(0, Math.min(255, Math.round(g * clampMul)));
  bl = Math.max(0, Math.min(255, Math.round(bl * clampMul)));
  const hex = (r << 16) | (g << 8) | bl;
  return { satRoofKind: kind, satRoofHex: hex };
}
const roofCounts = { flat_parapet: 0, hipped_red: 0, hipped_blue: 0, hipped_green: 0, hipped_slate: 0 };
for (const b of filteredBuildings) {
  const rf = extractBuildingSatRoof(b);
  b.satRoofKind = rf.satRoofKind;
  if (Number.isFinite(rf.satRoofHex)) b.satRoofHex = rf.satRoofHex;
  roofCounts[rf.satRoofKind] = (roofCounts[rf.satRoofKind] || 0) + 1;
}
console.log(`[ROOFS] ${Object.entries(roofCounts).map(([k, v]) => `${k}=${v}`).join(' ')}`);

// ================= 9b. 自动计算校园主礼仪轴 & 自动分级命名主干道 =================
function computeDominantAxisRad() {
  if (Number.isFinite(spec.dominantAxisDeg)) return (spec.dominantAxisDeg * Math.PI) / 180;
  const bins = new Float64Array(360); // 0.25° per bin over [0, 90°)
  const addSeg = (x0, z0, x1, z1, weight = 1.0, minLen = 8.0) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < minLen) return;
    let deg = ((Math.atan2(dz, dx) * 180) / Math.PI) % 90;
    if (deg < 0) deg += 90;
    const bi = Math.floor(deg * 4) % 360;
    bins[bi] += len * weight;
  };
  for (const r of roads) {
    for (let i = 0; i < r.pts.length - 1; i++) addSeg(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], 1.6, 10.0);
  }
  for (const b of filteredBuildings) {
    const pts = b.polyPts;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      addSeg(a[0], a[1], c[0], c[1], 1.0, 8.0);
    }
  }
  let bestBin = 0, bestVal = -1;
  for (let i = 0; i < 360; i++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += bins[(i + k + 360) % 360] * (4 - Math.abs(k));
    if (s > bestVal) { bestVal = s; bestBin = i; }
  }
  let deg = (bestBin + 0.5) * 0.25;
  if (deg > 45) deg -= 90;
  return round3((deg * Math.PI) / 180);
}
const dominantAxisRad = computeDominantAxisRad();
console.log(`[AXIS] dominantAxisDeg=${((dominantAxisRad * 180) / Math.PI).toFixed(2)}`);

function computeAutoRoadScale() {
  if (spec.roadScale) return spec.roadScale;
  const lenByName = new Map();
  for (const r of roads) {
    const nm = (r.name || '').trim();
    if (!nm || (r.width || 0) < 5.5) continue;
    let l = 0;
    for (let i = 0; i < r.pts.length - 1; i++) l += Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
    lenByName.set(nm, (lenByName.get(nm) || 0) + l);
  }
  const ranked = [...lenByName.entries()].filter(([, l]) => l >= 80).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const flagshipNames = ranked.slice(0, 2);
  const secondaryNames = ranked.slice(2, 6);
  if (flagshipNames.length || secondaryNames.length) {
    console.log(`[ROAD_SCALE] flagship=[${flagshipNames.join(',')}] secondary=[${secondaryNames.join(',')}]`);
  }
  return { flagshipNames, secondaryNames };
}
const autoRoadScale = computeAutoRoadScale();

const CELL = 2;
const GW = Math.ceil(W / CELL);
const GH = Math.ceil(H / CELL);
const GN = GW * GH;
const maskCampus = new Uint8Array(GN);
const maskBldg = new Uint8Array(GN);
const maskWater = new Uint8Array(GN);
const maskHard = new Uint8Array(GN);
const maskOsmLawn = new Uint8Array(GN);

function rasterPoly(grid, poly, val, padM = 0) {
  if (!poly || poly.length < 3) return;
  const bb = polyBBox(poly);
  const gx0 = Math.max(0, Math.floor((bb.minX - padM - MAP_MINIMAP_BOUNDS.minX) / CELL));
  const gx1 = Math.min(GW - 1, Math.ceil((bb.maxX + padM - MAP_MINIMAP_BOUNDS.minX) / CELL));
  const gz0 = Math.max(0, Math.floor((bb.minZ - padM - MAP_MINIMAP_BOUNDS.minZ) / CELL));
  const gz1 = Math.min(GH - 1, Math.ceil((bb.maxZ + padM - MAP_MINIMAP_BOUNDS.minZ) / CELL));
  const pad2 = padM * padM;
  for (let gz = gz0; gz <= gz1; gz++) {
    const wz = MAP_MINIMAP_BOUNDS.minZ + (gz + 0.5) * CELL;
    const row = gz * GW;
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = MAP_MINIMAP_BOUNDS.minX + (gx + 0.5) * CELL;
      if (ptInPoly(wx, wz, poly)) grid[row + gx] = val;
      else if (padM > 0) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          if (distPtSegSq(wx, wz, a[0], a[1], b[0], b[1]) <= pad2) { grid[row + gx] = val; break; }
        }
      }
    }
  }
}
function rasterLine(grid, pts, hw, val) {
  if (!pts || pts.length < 2) return;
  const r2 = hw * hw;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const gx0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - MAP_MINIMAP_BOUNDS.minX) / CELL));
    const gx1 = Math.min(GW - 1, Math.ceil((Math.max(ax, bx) + hw - MAP_MINIMAP_BOUNDS.minX) / CELL));
    const gz0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - MAP_MINIMAP_BOUNDS.minZ) / CELL));
    const gz1 = Math.min(GH - 1, Math.ceil((Math.max(az, bz) + hw - MAP_MINIMAP_BOUNDS.minZ) / CELL));
    for (let gz = gz0; gz <= gz1; gz++) {
      const wz = MAP_MINIMAP_BOUNDS.minZ + (gz + 0.5) * CELL;
      const row = gz * GW;
      for (let gx = gx0; gx <= gx1; gx++) {
        const wx = MAP_MINIMAP_BOUNDS.minX + (gx + 0.5) * CELL;
        if (distPtSegSq(wx, wz, ax, az, bx, bz) <= r2) grid[row + gx] = val;
      }
    }
  }
}

for (const cp of allCampusPolys) rasterPoly(maskCampus, cp, 1, 0);
for (const b of filteredBuildings) rasterPoly(maskBldg, b.polyPts, 1, 0.5);
for (const wb of waterBodies) {
  rasterPoly(maskWater, wb.shorePts, 1, 0.5);
  for (const isl of (wb.islands || [])) { rasterPoly(maskWater, isl, 0, 0); rasterPoly(maskOsmLawn, isl, 1, 0); }
}
for (const ww of waterways) rasterLine(maskWater, ww.pts, (ww.width || 5.5) * 0.5 + 0.4, 1);
for (const r of roads) rasterLine(maskHard, r.pts, (r.width || 7.0) * 0.5 + 0.6, 1);
for (const p of paths) rasterLine(maskHard, p.pts, (p.halfW || 1.3) + 0.4, 1);
for (const sp of sportsFields) rasterPoly(maskHard, sp.polyPts, 1, 1.0);
for (const lw of complexLawns) rasterPoly(maskOsmLawn, lw.outerPts, 1, 0);

const sampleBox = (img, x0, y0, size) => {
  let r = 0, g = 0, b = 0, cnt = 0, sumL = 0, sumL2 = 0;
  const xEnd = Math.min(img.width, x0 + size), yEnd = Math.min(img.height, y0 + size);
  const d = img.data;
  for (let y = Math.max(0, y0); y < yEnd; y++) {
    let o = (y * img.width + Math.max(0, x0)) * 4;
    for (let x = Math.max(0, x0); x < xEnd; x++, o += 4) {
      const rv = d[o], gv = d[o + 1], bv = d[o + 2];
      r += rv; g += gv; b += bv;
      const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
      sumL += lum; sumL2 += lum * lum; cnt++;
    }
  }
  if (!cnt) return { r: 128, g: 128, b: 128, lum: 128, std: 0, exg: 0, sat: 0 };
  r /= cnt; g /= cnt; b /= cnt;
  const lum = sumL / cnt;
  return { r, g, b, lum, std: Math.sqrt(Math.max(0, sumL2 / cnt - lum * lum)), exg: 2 * g - r - b, sat: Math.max(r, g, b) - Math.min(r, g, b) };
};

// 自动识别四源中真正的冬季落叶无绿影像（避免某高德/腾讯瓦片区域实为夏季满叶导致落叶乔木误判为常绿松柏）
const leafCandidates = [
  { key: 'winter', img: imgW },
  { key: 'autumn', img: imgA },
  { key: 'spring', img: imgE },
];
let leafOffPick = leafCandidates[0];
let bestLeafExg = Infinity;
const leafStats = [];
for (const cand of leafCandidates) {
  let exgSum = 0, cnt = 0;
  for (let gz = 2; gz < GH - 2; gz += 3) {
    const row = gz * GW;
    for (let gx = 2; gx < GW - 2; gx += 3) {
      const idx = row + gx;
      if (!maskCampus[idx] || maskWater[idx] || maskBldg[idx] || maskHard[idx]) continue;
      const sv = sampleBox(imgS, gx * CELL, gz * CELL, CELL);
      if (sv.exg <= 15) continue;
      const cv = sampleBox(cand.img, gx * CELL, gz * CELL, CELL);
      exgSum += cv.exg; cnt++;
    }
  }
  const avgExg = cnt ? exgSum / cnt : 99;
  leafStats.push(`${cand.key}=${avgExg.toFixed(1)}`);
  if (avgExg < bestLeafExg) { bestLeafExg = avgExg; leafOffPick = cand; }
}
const hasTrueLeafOff = bestLeafExg < 10.5;
const imgLeafOff = leafOffPick.img;
console.log(`[SEASON] mean ExG on summer-green cells: ${leafStats.join(', ')} -> leafOff=${leafOffPick.key} (trueLeafOff=${hasTrueLeafOff})`);

const biome = new Uint8Array(GN);
const canopyScore = new Float32Array(GN);
const evergreenScore = new Float32Array(GN);
const autumnGold = new Float32Array(GN);
const autumnRed = new Float32Array(GN);

for (let gz = 0; gz < GH; gz++) {
  const py = gz * CELL, row = gz * GW;
  for (let gx = 0; gx < GW; gx++) {
    const idx = row + gx;
    if (!maskCampus[idx]) { biome[idx] = 0; continue; }
    if (maskWater[idx]) { biome[idx] = 3; continue; }
    if (maskBldg[idx]) { biome[idx] = 0; continue; }
    const px = gx * CELL;
    const s2 = sampleBox(imgS, px, py, CELL);
    const s5 = sampleBox(imgS, px - 1, py - 1, CELL + 3);
    const w2 = sampleBox(imgW, px, py, CELL);
    const a2 = sampleBox(imgA, px, py, CELL);
    const e2 = sampleBox(imgE, px, py, CELL);

    const lo2 = sampleBox(imgLeafOff, px, py, CELL);
    const winterBrightHard = (lo2.lum > 132 && lo2.sat < 22 && lo2.exg < 4) || (w2.lum > 132 && w2.sat < 22 && w2.exg < 4);
    const springBrightHard = e2.lum > 142 && e2.sat < 20 && e2.exg < 4;
    const summerGrayHard = s2.exg < 8 && s2.sat < 22 && s2.lum > 95;
    const isSummerGreen = s2.exg > 15 || (s2.exg > 10 && s2.g > s2.r + 3 && s2.g > s2.b + 5);
    // 严格仅在真正冬季落叶影像上判定常绿针叶松柏（杜绝夏季绿瓦片误把整校阔叶树变成雪松！）
    const isWinterEvergreen = (hasTrueLeafOff && lo2.exg > 14 && lo2.g > lo2.r + 6 && lo2.g > lo2.b + 7 && lo2.lum < 84) || (bestLeafExg < 22 && lo2.exg > 18 && lo2.g > lo2.r + 8 && lo2.g > lo2.b + 8 && lo2.lum < 68);

    let cScore = 0;
    if (isWinterEvergreen && isSummerGreen) {
      cScore = Math.max(24, (lo2.exg - 6) * 1.45 + Math.max(0, 102 - lo2.lum) * 0.45 + s5.std * 0.65);
      evergreenScore[idx] = lo2.exg - 11;
    } else if (isSummerGreen && !maskHard[idx]) {
      const darkBoost = Math.max(0, 92 - s2.lum) * 0.90;
      const texBoost = Math.max(0, s5.std - 10.5) * 2.2;
      const twigConfirm = (hasTrueLeafOff && lo2.lum < 128 && lo2.exg < 8) ? 1.15 : 0.90;
      if (s5.std > 11.2 || s2.lum < 74) cScore = (s2.exg * 0.50 + darkBoost + texBoost) * twigConfirm;
      if (a2.r > a2.b + 24 && a2.g > a2.b + 12 && a2.r > 90) autumnGold[idx] = (a2.r - a2.b) + (a2.g - a2.b) * 0.5;
      if (a2.r > a2.g + 15 && a2.r > a2.b + 22 && a2.r > 86) autumnRed[idx] = (a2.r - a2.g) * 1.6;
    }
    canopyScore[idx] = cScore;

    if (maskHard[idx]) biome[idx] = 0;
    else if (maskOsmLawn[idx]) biome[idx] = cScore > 36 ? 2 : 1;
    else if (isWinterEvergreen) biome[idx] = 2;
    else if (isSummerGreen && !winterBrightHard && !springBrightHard) biome[idx] = cScore > 34 ? 2 : 1;
    else if (!summerGrayHard && !winterBrightHard && a2.exg > 12 && s2.exg > 8) biome[idx] = 1;
    else biome[idx] = 0;
  }
}
const biomeClean = new Uint8Array(biome);
for (let gz = 1; gz < GH - 1; gz++) {
  for (let gx = 1; gx < GW - 1; gx++) {
    const idx = gz * GW + gx;
    if (!maskCampus[idx] || maskWater[idx] || maskBldg[idx] || maskHard[idx]) continue;
    let gc = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const v = biome[(gz + dz) * GW + (gx + dx)];
      if (v === 1 || v === 2) gc++;
    }
    if (biome[idx] === 0 && gc >= 6) biomeClean[idx] = 1;
    else if ((biome[idx] === 1 || biome[idx] === 2) && gc <= 2 && !maskOsmLawn[idx]) biomeClean[idx] = 0;
  }
}

// 提取真实乔木冠层峰值
const smoothCanopy = new Float32Array(GN);
for (let gz = 1; gz < GH - 1; gz++) {
  for (let gx = 1; gx < GW - 1; gx++) {
    const idx = gz * GW + gx;
    if (!maskCampus[idx] || maskBldg[idx] || maskWater[idx] || maskHard[idx]) continue;
    let s = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) s += canopyScore[(gz + dz) * GW + (gx + dx)];
    smoothCanopy[idx] = s / 9;
  }
}
const nearMask = (m, gx, gz, rad) => {
  for (let dz = -rad; dz <= rad; dz++) {
    const zz = gz + dz; if (zz < 0 || zz >= GH) continue;
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dz * dz > rad * rad) continue;
      const xx = gx + dx; if (xx < 0 || xx >= GW) continue;
      if (m[zz * GW + xx]) return true;
    }
  }
  return false;
};
const vistaClearZones = spec.vistaClearZones || [];
const inVista = (x, z) => vistaClearZones.some((v) => x >= v.minX && x <= v.maxX && z >= v.minZ && z <= v.maxZ);
const cands = [];
for (let gz = 2; gz < GH - 2; gz++) {
  for (let gx = 2; gx < GW - 2; gx++) {
    const idx = gz * GW + gx;
    const v = smoothCanopy[idx];
    if (v < 24) continue;
    let isPeak = true;
    for (let dz = -1; dz <= 1 && isPeak; dz++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dz) && smoothCanopy[(gz + dz) * GW + (gx + dx)] > v) { isPeak = false; break; }
    }
    if (!isPeak && !(v > 42 && gx % 3 === 0 && gz % 3 === 0)) continue;
    const wx = MAP_MINIMAP_BOUNDS.minX + (gx + 0.5) * CELL;
    const wz = MAP_MINIMAP_BOUNDS.minZ + (gz + 0.5) * CELL;
    if (inVista(wx, wz)) continue;
    if (nearMask(maskBldg, gx, gz, 2) || nearMask(maskWater, gx, gz, 1) || nearMask(maskHard, gx, gz, 1)) continue;
    let crownCells = 0, evCells = 0, evSum = 0, gSum = 0, rSum = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const j = (gz + dz) * GW + (gx + dx);
      if (canopyScore[j] > 20) crownCells++;
      if (evergreenScore[j] > 0) { evCells++; evSum += evergreenScore[j]; }
      gSum += autumnGold[j]; rSum += autumnRed[j];
    }
    let sp = 0;
    if (nearMask(maskWater, gx, gz, 5) && evCells < 9) sp = ((gx + gz) % 5 === 0) ? 5 : 4;
    else if (evCells >= 8 && evSum > 44) sp = ((gx * 7 + gz * 13) % 4 === 0) ? 3 : 2;
    else if (rSum > 110) sp = 5;
    else if (gSum > 260) sp = 1;
    else {
      const h = ((gx * 73856093) ^ (gz * 19349663)) >>> 0;
      sp = (h % 100) < 20 ? 1 : ((h % 100) < 26 ? 5 : 0);
    }
    const gf = Math.min(1, Math.max(0, (crownCells - 6) / 14)) * 0.65 + Math.min(1, Math.max(0, (v - 24) / 36)) * 0.35;
    cands.push({ wx: round1(wx), wz: round1(wz), score: v + crownCells * 1.2, scale: round2(0.86 + gf * 0.56), sp });
  }
}
cands.sort((a, b) => b.score - a.score);
const maxTrees = spec.maxTrees ?? Math.max(300, Math.min(2800, Math.round(campusAreaHa * 18)));
const tGrid = new Map();
const trees = [];
for (const c of cands) {
  if (trees.length >= maxTrees) break;
  const minD = c.scale > 1.22 ? 8.8 : (c.scale > 1.04 ? 7.4 : 6.2);
  const md2 = minD * minD;
  const cxT = Math.floor(c.wx / 10), czT = Math.floor(c.wz / 10);
  let clash = false;
  for (let dz = -1; dz <= 1 && !clash; dz++) for (let dx = -1; dx <= 1; dx++) {
    const arr = tGrid.get(`${cxT + dx},${czT + dz}`);
    if (!arr) continue;
    for (const p of arr) if ((p[0] - c.wx) ** 2 + (p[1] - c.wz) ** 2 < md2) { clash = true; break; }
  }
  if (clash) continue;
  const k = `${cxT},${czT}`;
  if (!tGrid.has(k)) tGrid.set(k, []);
  tGrid.get(k).push([c.wx, c.wz]);
  trees.push([c.wx, c.wz, c.scale, c.sp]);
}

function encodeRle(arr) {
  const parts = [];
  let cur = arr[0], run = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === cur) run++;
    else { parts.push(run > 1 ? `${cur}x${run}` : `${cur}`); cur = arr[i]; run = 1; }
  }
  parts.push(run > 1 ? `${cur}x${run}` : `${cur}`);
  return parts.join(',');
}

// ================= 10. 预编译 1m 尺规矢量草坪多边形 =================
const { buildArchitecturalBlockLawns } = await import(pathToFileURL(path.join(SHARED_DIR, 'campus-block-lawns.js')).href);
const { createCampusRoadScale } = await import(pathToFileURL(path.join(SHARED_DIR, 'campus-road-scale.js')).href);
const getSidewalkSpec = createCampusRoadScale(autoRoadScale);

const planObj = {
  meta: {
    mapId,
    mapName,
    draftStage: 'whitebox_3a',
    originLandmark: originWGS84.landmark || shortName,
    originWGS84,
    boundarySource: primaryOsmId,
    campusAreaHa: round1(campusAreaHa),
    dominantAxisRad,
    roadSource: planMetaRoadSource,
    ...(roadlessEnclaveCount > 0 ? { roadlessEnclaves: roadlessEnclaveCount } : {}),
    sources: ['OSM Overpass', 'Tencent Summer z17', 'Amap Winter z18', 'Bing Autumn z17', 'Esri Spring z17'],
    ...(spec.paletteOverrides ? { paletteOverrides: spec.paletteOverrides } : {}),
    roadScale: autoRoadScale,
  },
  campusBoundary,
  campusEnclaves,
  whiteboxExcludeIds: spec.whiteboxExcludeIds || [],
  walkthroughGateIds: spec.walkthroughGateIds || [],
  vistaClearZones,
  gates,
  buildings: filteredBuildings,
  roads,
  paths,
  waterBodies,
  waterways,
  complexLawns,
  sportsFields: sportsFields.map(({ bb, area, ...rest }) => rest),
  stadiumSpecs,
  courtSpecs,
  upgradedSportsIds: [...upgradedSportsIds],
  crosswalkSpecs: spec.crosswalkSpecs || [],
};

const compiledLawns = buildArchitecturalBlockLawns({
  plan: planObj,
  satBiome: { ...MAP_MINIMAP_BOUNDS, cellM: CELL, gw: GW, gh: GH, grid: biomeClean },
  smoothRoads: roads,
  waterRecords: waterBodies.map((wb) => ({ shore: wb.shorePts })),
  lawnRecords: [], // 全校统一由 4 源卫星 + 矢量净空编译，零共面重叠！
  stadiumCapsules: stadiumSpecs,
  courtRects: courtSpecs.map((c) => ({ cx: c.cx, cz: c.cz, w: c.w || 20, d: c.d || 32, rotY: c.rotY || 0 })),
  skippedSportsIds: [...upgradedSportsIds],
  hardscapeBlockBoxes: spec.hardscapeBlockBoxes || [],
  hardscapeBlockPolys: spec.hardscapeBlockPolys || [],
  getSidewalkSpec,
  dominantAxisRad,
  cellM: 1.0,
});
const spC = [0, 0, 0, 0, 0, 0]; for (const t of trees) spC[t[3]]++;
console.log(`[LAWNS] compiled ${compiledLawns.lawns.length} polygons, holes=${compiledLawns.stats?.holes || 0}, area=${compiledLawns.stats?.areaM2 || 0}m2, acuteSpikes=${compiledLawns.stats?.acuteSpikes ?? 0}, axis=${compiledLawns.stats?.dominantAxisDeg ?? 0}deg | satTrees=${trees.length} (huai=${spC[0]},ginkgo=${spC[1]},cedar=${spC[2]},pine=${spC[3]},willow=${spC[4]},maple=${spC[5]})`);

// ================= 11. 自动生成出生点与传送点 =================
const toCenterDx = campusCenter[0], toCenterDz = campusCenter[1];
const toCenterLen = Math.hypot(toCenterDx, toCenterDz) || 1;
const defaultYaw = round3(Math.atan2(toCenterDx, toCenterDz));
const DEFAULT_SPAWN = spec.spawn ? shiftPtObj(spec.spawn) : {
  x: round1(0 + (toCenterDx / toCenterLen) * 14),
  y: 0.22,
  z: round1(0 + (toCenterDz / toCenterLen) * 14),
  yaw: defaultYaw,
  camOff: [round1(-(toCenterDx / toCenterLen) * 30), 22, round1(-(toCenterDz / toCenterLen) * 30)],
};

const MAP_TELEPORTS = {};
MAP_TELEPORTS.mainGate = {
  name: originWGS84.landmark || `${shortName}主校门`,
  x: DEFAULT_SPAWN.x,
  z: DEFAULT_SPAWN.z,
  yaw: DEFAULT_SPAWN.yaw,
  camOff: DEFAULT_SPAWN.camOff,
};
// 补充其他具名校门
gates.slice(0, 6).forEach((g, i) => {
  if (Math.hypot(g.x, g.z) < 25 || !g.name || g.name === '校门' || /(公交|地铁|站$)/.test(g.name)) return;
  MAP_TELEPORTS[`gate_${i + 1}`] = { name: g.name, x: round1(g.x), z: round1(g.z), yaw: defaultYaw, camOff: [0, 28, 52] };
});
// 补充核心具名地标（图书馆/主楼/体育馆/礼堂/食堂）
const pickedNames = new Set();
const landmarkMatchers = [
  ['library', /图书馆/],
  ['mainBldg', /主楼|办公楼|行政楼/],
  ['hall', /礼堂|音乐厅|会堂|讲堂|剧场|世纪馆/],
  ['museum', /博物馆|校史馆|美术馆/],
  ['gym', /体育馆|游泳馆/],
];
for (const [key, re] of landmarkMatchers) {
  const hit = filteredBuildings.find((b) => re.test(b.name) && !pickedNames.has(b.name));
  if (hit) {
    pickedNames.add(hit.name);
    MAP_TELEPORTS[key] = {
      name: hit.name,
      x: round1((hit.minX + hit.maxX) * 0.5),
      z: round1(hit.maxZ + 12),
      yaw: Math.PI,
      camOff: [0, 32, 58],
    };
  }
}
if (stadiumSpecs[0]) {
  MAP_TELEPORTS.stadium = {
    name: '运动场',
    x: round1(stadiumSpecs[0].cx),
    z: round1(stadiumSpecs[0].cz + stadiumSpecs[0].outerD * 0.45),
    yaw: Math.PI,
    camOff: [-36, 44, 68],
  };
}
if (spec.teleports) {
  for (const [k, v] of Object.entries(spec.teleports)) MAP_TELEPORTS[k] = shiftPtObj(v);
}

// ================= 12. 写出地图包模块 =================
const manifest = {
  id: mapId,
  name: mapName,
  description: `${mapName} 1:1 Stage 3A 多源卫星高精度校园基座（${filteredBuildings.length} 栋真实轮廓建筑、${roads.length} 条道路、${paths.length} 条步径、${compiledLawns.lawns.length} 块四源卫星矢量草坪、${stadiumSpecs.length} 座运动场、${courtSpecs.length} 片标准球场）。`,
  entry: `./${mapId}-world.js`,
  exportName: `build${pascal}World`,
  author: 'Campus Open Suite',
  version: '0.1.0-3a',
};
fs.writeFileSync(path.join(mapDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

const cfgCode = `/**
 * ${mapName} · Stage 3A 地图配置（maps/${mapId}/）
 * 原点 (0, 0) = ${originWGS84.landmark || shortName} (${lat0.toFixed(6)}°N, ${lon0.toFixed(6)}°E)
 */
export const MAP_ID = ${JSON.stringify(mapId)};
export const MAP_NAME = ${JSON.stringify(mapName)};

export const MAP_BOUNDS = ${JSON.stringify(MAP_BOUNDS, null, 2)};
export const MAP_MINIMAP_BOUNDS = ${JSON.stringify(MAP_MINIMAP_BOUNDS, null, 2)};

export const DEFAULT_SPAWN = ${JSON.stringify(DEFAULT_SPAWN, null, 2)};

export const MAP_TELEPORTS = ${JSON.stringify(MAP_TELEPORTS, null, 2)};

export function get${pascal}ZoneName(x, z) {
  if (x < MAP_BOUNDS.minX || x > MAP_BOUNDS.maxX || z < MAP_BOUNDS.minZ || z > MAP_BOUNDS.maxZ) return '${shortName}周边';
  return '${mapName}';
}
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-config.js`), cfgCode, 'utf8');

const planHeader = `/**
 * ${mapName} · CAD-First 1:1 单一空间真源（Stage 3A Whitebox）
 * 原点 (0, 0) = ${originWGS84.landmark || shortName} (${lat0.toFixed(6)}°N, ${lon0.toFixed(6)}°E)
 * 生成时间：${new Date().toISOString()}
 */
export const PLAN = ${JSON.stringify(planObj)};
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-plan.js`), planHeader, 'utf8');

const satCode = `/**
 * ${mapId}-sat-foliage.js —— 四源多时段卫星融合底座真源（自动生成）
 */
export const SAT_BIOME_META = ${JSON.stringify({ ...MAP_MINIMAP_BOUNDS, cellM: CELL, gw: GW, gh: GH, sources: SOURCES.map((s) => `${s.key}_z${s.z}`) })};
const BIOME_RLE = '${encodeRle(biomeClean)}';
let _decoded = null;
export function getSatBiomeGrid() {
  if (_decoded) return _decoded;
  const grid = new Uint8Array(SAT_BIOME_META.gw * SAT_BIOME_META.gh);
  let pos = 0;
  for (const tok of BIOME_RLE.split(',')) {
    const xi = tok.indexOf('x');
    if (xi < 0) grid[pos++] = Number(tok);
    else { const v = Number(tok.slice(0, xi)); const c = Number(tok.slice(xi + 1)); grid.fill(v, pos, pos + c); pos += c; }
  }
  _decoded = { ...SAT_BIOME_META, grid };
  return _decoded;
}
export const SAT_SPECIES = ['huai', 'ginkgo', 'cedar', 'oil_pine', 'willow', 'maple'];
export const SAT_TREES = ${JSON.stringify(trees)};
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-sat-foliage.js`), satCode, 'utf8');

const lawnsCode = `/**
 * ${mapId}-block-lawns-data.js —— 预编译 1m 尺规矢量草坪多边形（0 盲撒绿篱）
 */
export const BLOCK_LAWNS = ${JSON.stringify({ lawns: compiledLawns.lawns, hedgeRuns: [], stats: compiledLawns.stats })};
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-block-lawns-data.js`), lawnsCode, 'utf8');

const outsideCode = `/**
 * ${mapId}-outside-context-data.js —— 紧凑矩形沙盘校外极简灰模数据（零绿地、零树）
 */
export const OUTSIDE_CONTEXT = ${JSON.stringify({
  bounds: MAP_BOUNDS,
  buildings: outsideBuildings,
  roads: outsideRoads,
  waters: outsideWaters,
  waterways: outsideWaterways,
})};
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-outside-context-data.js`), outsideCode, 'utf8');

const regPath = path.join(zonesDir, `${mapId}-zone-registry.js`);
if (!fs.existsSync(regPath)) {
  fs.writeFileSync(regPath, `/**
 * ${mapName} L1 精雕分区注册表（增量实拍精修后注册热替换白模）
 */
export const REGISTERED_ZONES = [];
export function mountRegisteredZones(parent, ctx = {}) {
  const mounted = [];
  for (const z of REGISTERED_ZONES) {
    if (typeof z?.build === 'function') { z.build(parent, ctx); mounted.push(z.id); }
  }
  return { mounted };
}
`, 'utf8');
}

const worldCode = `/**
 * ${mapName} · 3D 世界薄总装入口（${mapId}-world.js）
 */
import { buildCampusBaseWorld } from '${IS_MONOREPO ? '../../src/base-world/campus-base-world.js' : '../_shared/campus-base-world.js'}';
import { MAP_ID, MAP_NAME, MAP_BOUNDS, MAP_MINIMAP_BOUNDS, DEFAULT_SPAWN, MAP_TELEPORTS, get${pascal}ZoneName } from './${mapId}-config.js';
import { PLAN } from './${mapId}-plan.js';
import { getSatBiomeGrid, SAT_SPECIES, SAT_TREES } from './${mapId}-sat-foliage.js';
import { BLOCK_LAWNS } from './${mapId}-block-lawns-data.js';
import { OUTSIDE_CONTEXT } from './${mapId}-outside-context-data.js';
import { mountRegisteredZones } from './zones/${mapId}-zone-registry.js';

export function build${pascal}World() {
  return buildCampusBaseWorld({
    config: { MAP_ID, MAP_NAME, MAP_BOUNDS, MAP_MINIMAP_BOUNDS, DEFAULT_SPAWN, MAP_TELEPORTS, getZoneName: get${pascal}ZoneName },
    plan: PLAN,
    satFoliage: { getSatBiomeGrid, SAT_SPECIES, SAT_TREES },
    blockLawns: BLOCK_LAWNS,
    outsideContext: OUTSIDE_CONTEXT,
    mountRegisteredZones,
  });
}
`;
fs.writeFileSync(path.join(mapDir, `${mapId}-world.js`), worldCode, 'utf8');

// ================= 13. 生成两张高清验真图 + 3 机位 verify_shot 配置 =================
function drawLine(rgb, IW, IH, x0, y0, x1, y1, r, g, b, alpha = 0.85, thick = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    for (let oy = 0; oy < thick; oy++) for (let ox = 0; ox < thick; ox++) {
      const xx = x + ox, yy = y + oy;
      if (xx < 0 || xx >= IW || yy < 0 || yy >= IH) continue;
      const o = (yy * IW + xx) * 3;
      rgb[o] = Math.round(rgb[o] * (1 - alpha) + r * alpha);
      rgb[o + 1] = Math.round(rgb[o + 1] * (1 - alpha) + g * alpha);
      rgb[o + 2] = Math.round(rgb[o + 2] * (1 - alpha) + b * alpha);
    }
  }
}
function drawDot(rgb, IW, IH, cx, cy, rad, r, g, b) {
  const r2 = rad * rad;
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
    if (dx * dx + dy * dy > r2) continue;
    const x = cx + dx, y = cy + dy;
    if (x < 0 || x >= IW || y < 0 || y >= IH) continue;
    const o = (y * IW + x) * 3;
    rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b;
  }
}

// ① 2×2 四源对齐验真图（聚焦校园核心 + 60m 外沿，带 100m 坐标网格）
{
  const vx0 = Math.max(MAP_MINIMAP_BOUNDS.minX, Math.floor((cMinX - 50) / 10) * 10);
  const vx1 = Math.min(MAP_MINIMAP_BOUNDS.maxX, Math.ceil((cMaxX + 50) / 10) * 10);
  const vz0 = Math.max(MAP_MINIMAP_BOUNDS.minZ, Math.floor((cMinZ - 50) / 10) * 10);
  const vz1 = Math.min(MAP_MINIMAP_BOUNDS.maxZ, Math.ceil((cMaxZ + 50) / 10) * 10);
  const vw = vx1 - vx0, vh = vz1 - vz0;
  const scale = Math.min(1.0, 820 / Math.max(vw, vh));
  const PW = Math.max(200, Math.round(vw * scale));
  const PH = Math.max(200, Math.round(vh * scale));
  const outW = PW * 2, outH = PH * 2;
  const rgb = Buffer.alloc(outW * outH * 3);
  const panels = [
    { img: imgS, ox: 0, oy: 0, title: '1. Summer (Tencent z17)' },
    { img: imgW, ox: PW, oy: 0, title: '2. Winter Leaf-Off (Amap z18)' },
    { img: imgA, ox: 0, oy: PH, title: '3. Autumn (Bing z17 WGS84)' },
    { img: imgE, ox: PW, oy: PH, title: '4. Spring (Esri z17 WGS84)' },
  ];
  const wx2px = (wx, ox) => ox + (wx - vx0) * scale;
  const wz2py = (wz, oy) => oy + (wz - vz0) * scale;
  for (const pn of panels) {
    for (let y = 0; y < PH; y++) {
      const sy = Math.min(H - 1, Math.max(0, Math.round((vz0 - MAP_MINIMAP_BOUNDS.minZ) + y / scale)));
      for (let x = 0; x < PW; x++) {
        const sx = Math.min(W - 1, Math.max(0, Math.round((vx0 - MAP_MINIMAP_BOUNDS.minX) + x / scale)));
        const so = (sy * W + sx) * 4;
        const doff = ((pn.oy + y) * outW + (pn.ox + x)) * 3;
        rgb[doff] = pn.img.data[so]; rgb[doff + 1] = pn.img.data[so + 1]; rgb[doff + 2] = pn.img.data[so + 2];
      }
    }
    // 100m 浅白坐标网格
    for (let gx = Math.ceil(vx0 / 100) * 100; gx <= vx1; gx += 100) {
      const px = wx2px(gx, pn.ox);
      drawLine(rgb, outW, outH, px, pn.oy, px, pn.oy + PH - 1, 255, 255, 255, gx === 0 ? 0.45 : 0.16);
    }
    for (let gz = Math.ceil(vz0 / 100) * 100; gz <= vz1; gz += 100) {
      const py = wz2py(gz, pn.oy);
      drawLine(rgb, outW, outH, pn.ox, py, pn.ox + PW - 1, py, 255, 255, 255, gz === 0 ? 0.45 : 0.16);
    }
    // 红线（品红）
    for (const cp of allCampusPolys) {
      for (let i = 0; i < cp.length; i++) {
        const a = cp[i], b = cp[(i + 1) % cp.length];
        drawLine(rgb, outW, outH, wx2px(a[0], pn.ox), wz2py(a[1], pn.oy), wx2px(b[0], pn.ox), wz2py(b[1], pn.oy), 255, 50, 210, 0.90, 2);
      }
    }
    // 水体（天蓝）
    for (const wb of waterBodies) {
      for (let i = 0; i < wb.shorePts.length; i++) {
        const a = wb.shorePts[i], b = wb.shorePts[(i + 1) % wb.shorePts.length];
        drawLine(rgb, outW, outH, wx2px(a[0], pn.ox), wz2py(a[1], pn.oy), wx2px(b[0], pn.ox), wz2py(b[1], pn.oy), 40, 170, 255, 0.85, 2);
      }
    }
    // 道路（黄）
    for (const r of roads) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        drawLine(rgb, outW, outH, wx2px(r.pts[i][0], pn.ox), wz2py(r.pts[i][1], pn.oy), wx2px(r.pts[i + 1][0], pn.ox), wz2py(r.pts[i + 1][1], pn.oy), 255, 230, 40, 0.65);
      }
    }
    // 运动场（嫩绿）
    for (const st of stadiumSpecs) {
      const c = Math.cos(st.rotY || 0), s = Math.sin(st.rotY || 0);
      const hw = st.outerW * 0.5, hd = st.outerD * 0.5;
      const box = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [st.cx + lx * c + lz * s, st.cz - lx * s + lz * c]);
      for (let i = 0; i < 4; i++) {
        const a = box[i], b = box[(i + 1) % 4];
        drawLine(rgb, outW, outH, wx2px(a[0], pn.ox), wz2py(a[1], pn.oy), wx2px(b[0], pn.ox), wz2py(b[1], pn.oy), 60, 255, 110, 0.90, 2);
      }
    }
    // 建筑（青）
    for (const b of filteredBuildings) {
      for (let i = 0; i < b.polyPts.length; i++) {
        const a = b.polyPts[i], c = b.polyPts[(i + 1) % b.polyPts.length];
        drawLine(rgb, outW, outH, wx2px(a[0], pn.ox), wz2py(a[1], pn.oy), wx2px(c[0], pn.ox), wz2py(c[1], pn.oy), 0, 240, 255, 0.72);
      }
    }
    // 原点 (0,0) 红十字
    const ox0 = Math.round(wx2px(0, pn.ox)), oy0 = Math.round(wz2py(0, pn.oy));
    drawLine(rgb, outW, outH, ox0 - 12, oy0, ox0 + 12, oy0, 255, 30, 30, 1.0, 2);
    drawLine(rgb, outW, outH, ox0, oy0 - 12, ox0, oy0 + 12, 255, 30, 30, 1.0, 2);
  }
  const alignPng = path.join(reviewDir, `${mapId}_sat_4season_align.png`);
  fs.writeFileSync(alignPng, encodePngRGB(outW, outH, rgb));
  console.log(`[VERIFY 1] ${alignPng} (${outW}x${outH}, view=X[${vx0},${vx1}] Z[${vz0},${vz1}])`);
}

// ② 三联对比图（盛夏 | 冬季落叶 | 融合地表+编译草坪+树种）
{
  const PW = GW, PH = GH;
  const outW = PW * 3, outH = PH;
  const rgb = Buffer.alloc(outW * outH * 3);
  const spRGB = [[95, 225, 110], [255, 215, 50], [18, 125, 78], [0, 175, 130], [140, 240, 175], [245, 95, 75]];
  for (let gz = 0; gz < GH; gz++) {
    for (let gx = 0; gx < GW; gx++) {
      const sy = Math.min(H - 1, gz * CELL), sx = Math.min(W - 1, gx * CELL);
      const so = (sy * W + sx) * 4;
      const idx = gz * GW + gx;
      const o0 = (gz * outW + gx) * 3;
      rgb[o0] = imgS.data[so]; rgb[o0 + 1] = imgS.data[so + 1]; rgb[o0 + 2] = imgS.data[so + 2];
      const o1 = (gz * outW + PW + gx) * 3;
      rgb[o1] = imgW.data[so]; rgb[o1 + 1] = imgW.data[so + 1]; rgb[o1 + 2] = imgW.data[so + 2];
      const o2 = (gz * outW + PW * 2 + gx) * 3;
      const bm = biomeClean[idx];
      if (!maskCampus[idx]) { rgb[o2] = 197; rgb[o2 + 1] = 203; rgb[o2 + 2] = 199; }
      else if (maskBldg[idx]) { rgb[o2] = 232; rgb[o2 + 1] = 216; rgb[o2 + 2] = 198; }
      else if (bm === 3) { rgb[o2] = 86; rgb[o2 + 1] = 166; rgb[o2 + 2] = 202; }
      else if (bm === 1) { rgb[o2] = 128; rgb[o2 + 1] = 190; rgb[o2 + 2] = 82; }
      else if (bm === 2) { rgb[o2] = 92; rgb[o2 + 1] = 160; rgb[o2 + 2] = 74; }
      else { rgb[o2] = 216; rgb[o2 + 1] = 212; rgb[o2 + 2] = 204; }
    }
  }
  for (const lw of compiledLawns.lawns) {
    const pts = lw.o || [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      drawLine(rgb, outW, outH, PW * 2 + (a[0] - MAP_MINIMAP_BOUNDS.minX) / CELL, (a[1] - MAP_MINIMAP_BOUNDS.minZ) / CELL, PW * 2 + (b[0] - MAP_MINIMAP_BOUNDS.minX) / CELL, (b[1] - MAP_MINIMAP_BOUNDS.minZ) / CELL, 40, 90, 30, 0.75);
    }
  }
  for (const [wx, wz, sc, sp] of trees) {
    const gx = Math.round((wx - MAP_MINIMAP_BOUNDS.minX) / CELL);
    const gz = Math.round((wz - MAP_MINIMAP_BOUNDS.minZ) / CELL);
    const [r, g, b] = spRGB[sp] || spRGB[0];
    drawDot(rgb, outW, outH, PW * 2 + gx, gz, sc > 1.2 ? 2 : 1, r, g, b);
  }
  const prevPng = path.join(reviewDir, `${mapId}_sat_foliage_preview.png`);
  fs.writeFileSync(prevPng, encodePngRGB(outW, outH, rgb));
  console.log(`[VERIFY 2] ${prevPng} (${outW}x${outH})`);
}

// ③ 生成 verify_shot.mjs 3 机位配置（顶视全校完整收框 + 45° 英雄鸟瞰 + 主校门高空斜视无遮挡）
const campusW = Math.max(120, cMaxX - cMinX);
const campusD = Math.max(120, cMaxZ - cMinZ);
const maxSpan = Math.max(campusW, campusD, 260);
const topZoom = round3(Math.max(0.04, Math.min(0.45, Math.min(96 / (campusD * 1.18), 153.6 / (campusW * 1.18)))));
const gUx = toCenterDx / toCenterLen, gUz = toCenterDz / toCenterLen;
const gNx = -gUz, gNz = gUx;
const shotsSpec = [
  {
    file: '01_top_overview.png',
    dim: 'D1·顶视全校',
    st: { x: round1(campusCenter[0]), y: 0.2, z: round1(campusCenter[1]), yaw: 0, viewMode: 'free', projection: 'ortho', orthoZoom: topZoom, camOff: [0, 520, 0.5] },
  },
  {
    file: '02_aerial_hero.png',
    dim: 'D4·45°鸟瞰',
    st: { x: round1(campusCenter[0]), y: 0.2, z: round1(campusCenter[1]), yaw: 0, viewMode: 'free', projection: 'persp', camOff: [round1(-maxSpan * 0.42), round1(maxSpan * 0.52), round1(maxSpan * 0.62)] },
  },
  {
    file: '03_core_seam.png',
    dim: 'D2·核心衔接45°',
    st: {
      x: round1(stadiumSpecs[0] ? stadiumSpecs[0].cx : campusCenter[0]),
      y: 0.2,
      z: round1(stadiumSpecs[0] ? stadiumSpecs[0].cz - 30 : campusCenter[1]),
      yaw: 0,
      viewMode: 'free',
      projection: 'persp',
      camOff: [58, 52, 74],
    },
  },
];
const shotsPath = path.join(reviewDir, `${mapId}_shots.json`);
fs.writeFileSync(shotsPath, JSON.stringify(shotsSpec, null, 2), 'utf8');

// ================= 13b. 可选/新建自动配准钩子（--auto-align 或新建无偏移记录的校区仅执行一次） =================
const wantAutoAlign = !noAutoAlign && (forceAutoAlign || (spec.osmShift === undefined && spec.satOffsets === undefined && !skipSat && !spec._autoAligned));
if (wantAutoAlign) {
  const alignScript = path.join(TOOLS_DIR, 'auto_align_basemaps.mjs');
  if (fs.existsSync(alignScript)) {
    const alignOut = path.join(os.tmpdir(), `campus_align_hook_${mapId}_${process.pid}.json`);
    try {
      execFileSync(process.execPath, [alignScript, `--ids=${mapId}`, '--apply', `--out=${alignOut}`], { stdio: 'inherit' });
      const curSpec = fs.existsSync(specPath) ? JSON.parse(fs.readFileSync(specPath, 'utf8')) : {};
      curSpec._autoAligned = true;
      fs.writeFileSync(specPath, JSON.stringify(curSpec, null, 2) + '\n', 'utf8');
      const alignRes = fs.existsSync(alignOut) ? JSON.parse(fs.readFileSync(alignOut, 'utf8')) : {};
      try { fs.unlinkSync(alignOut); } catch {}
      if (Array.isArray(alignRes.applied) && alignRes.applied.length > 0) {
        console.log(`[AUTO-ALIGN] Applied shifts for ${mapId}, re-running build once (--skip-osm --no-auto-align)...`);
        const reArgs = [process.argv[1], `--id=${mapId}`, '--skip-osm', '--no-auto-align'];
        if (skipVerify) reArgs.push('--skip-verify');
        if (noCloudSync) reArgs.push('--no-cloud-sync');
        if (approveLock) reArgs.push('--approve');
        execFileSync(process.execPath, reArgs, { stdio: 'inherit' });
        process.exit(0);
      }
    } catch (e) {
      console.warn(`[AUTO-ALIGN WARN] ${mapId}: ${e.message}`);
    }
  }
}

// ================= 14. 静态语法/导入/模板血统自检 =================
if (!skipVerify) {
  const files = [
    `maps/${mapId}/${mapId}-config.js`,
    `maps/${mapId}/${mapId}-plan.js`,
    `maps/${mapId}/${mapId}-sat-foliage.js`,
    `maps/${mapId}/${mapId}-block-lawns-data.js`,
    `maps/${mapId}/${mapId}-outside-context-data.js`,
    `maps/${mapId}/${mapId}-world.js`,
    `maps/${mapId}/zones/${mapId}-zone-registry.js`,
  ].join(',');
  execFileSync(process.execPath, [path.join(TOOLS_DIR, 'verify_demo3d.mjs'), `--file=${files}`], { stdio: 'inherit' });
}

// ================= 15. 自动关联共创工作台目录 + 云盘备份 00_macro 底图（--no-cloud-sync 可跳过） =================
if (!noCloudSync) {
  const syncCatScript = path.join(CAMPUS_ROOT, 'tools', 'sync-studio-catalog.js');
  if (fs.existsSync(syncCatScript)) {
    try {
      execFileSync(process.execPath, [syncCatScript], { stdio: 'inherit' });
    } catch (e) {
      console.warn(`[AUTO-SYNC WARN] sync-studio-catalog skipped: ${e.message}`);
    }
  }
  const cloudCliScript = path.join(TOOLS_DIR, 'cloud_photos_cli.mjs');
  if (fs.existsSync(cloudCliScript)) {
    try {
      execFileSync(process.execPath, [cloudCliScript, 'sync-basemaps', `--campus=${mapId}`, '--no-catalog-sync'], { stdio: 'inherit' });
    } catch (e) {
      console.warn(`[AUTO-SYNC WARN] OSS basemap backup skipped: ${e.message}`);
    }
  }
}

console.log(`=== [DONE] ${mapId} (${mapName}) | ${campusAreaHa.toFixed(1)}ha | bldgs=${filteredBuildings.length} | lawns=${compiledLawns.lawns.length} | stadiums=${stadiumSpecs.length} | courts=${courtSpecs.length} | trees=${trees.length} | approved=${lockObj.approved} ===`);
