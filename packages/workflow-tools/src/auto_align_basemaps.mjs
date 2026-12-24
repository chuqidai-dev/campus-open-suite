/**
 * auto_align_basemaps.mjs — 四期卫星图互配准 + OSM 建筑轮廓对基准夏图自动对齐（零依赖，Node + C# 梯度 NCC）
 *
 * 用法：
 *   node packages/workflow-tools/src/auto_align_basemaps.mjs --ids=whu,hit,tongji [--apply] [--max-shift=14]
 *   node packages/workflow-tools/src/auto_align_basemaps.mjs --all [--apply]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, MAPS_DIR } from './_env.mjs';

const CAMPUS_ROOT = REPO_ROOT;
const RAW_DIR = path.join(CAMPUS_ROOT, 'raw_assets');
const SKIP_DIRS = new Set(['_shared', 'starter-template']);

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const runAll = args.includes('--all');
const idsArg = (args.find((a) => a.startsWith('--ids=')) || '').slice(6).trim();
const maxShift = Math.max(4, Math.min(24, parseInt((args.find((a) => a.startsWith('--max-shift=')) || '').slice(12) || '14', 10)));
const maxOsmShift = Math.max(4, Math.min(20, parseInt((args.find((a) => a.startsWith('--max-osm-shift=')) || '').slice(16) || '12', 10)));
const outJson = (args.find((a) => a.startsWith('--out=')) || '').slice(6).trim();

const ids = runAll
  ? fs.readdirSync(MAPS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && !SKIP_DIRS.has(d.name)).map((d) => d.name).sort()
  : idsArg.split(',').map((s) => s.trim()).filter(Boolean);

if (!ids.length) {
  console.error('Usage: auto_align_basemaps.mjs --ids=whu,hit,tongji | --all [--apply] [--max-shift=14]');
  process.exit(1);
}

const tmpDir = path.join(os.tmpdir(), `campus_align_${process.pid}`);
fs.mkdirSync(tmpDir, { recursive: true });

// 准备每个校区的 OSM 建筑轮廓边缘采样点 CSV（相对夏图左上角像素坐标）
const jobs = [];
for (const id of ids) {
  const macroDir = path.join(RAW_DIR, id, '00_macro');
  const summer = path.join(macroDir, `${id}_sat_summer_1m.jpg`);
  const specPath = path.join(macroDir, `${id}_spec.json`);
  if (!fs.existsSync(summer)) { console.warn(`[SKIP] ${id}: missing summer sat`); continue; }
  const cfgPath = path.join(MAPS_DIR, id, `${id}-config.js`);
  const planPath = path.join(MAPS_DIR, id, `${id}-plan.js`);
  if (!fs.existsSync(cfgPath) || !fs.existsSync(planPath)) { console.warn(`[SKIP] ${id}: missing config/plan`); continue; }
  const cfg = await import(pathToFileURL(cfgPath).href);
  const planMod = await import(pathToFileURL(planPath).href);
  const plan = Object.values(planMod).find((v) => v && Array.isArray(v.buildings));
  const bnds = cfg.MAP_MINIMAP_BOUNDS || cfg.MAP_BOUNDS;
  const edgeLines = [];
  const allBldgs = plan?.buildings || [];
  const osmBldgs = allBldgs.filter((b) => b && b.osmId !== 'spec_extra');
  const fitBldgs = osmBldgs.length >= 10 ? osmBldgs : (osmBldgs.length > 0 && osmBldgs.length === allBldgs.length ? osmBldgs : []);
  for (const b of fitBldgs) {
    const poly = b?.polyPts;
    if (!Array.isArray(poly) || poly.length < 3 || (b.area || 0) < 100) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const steps = Math.max(1, Math.floor(len / 3));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        edgeLines.push(`${Math.round(a[0] + (c[0] - a[0]) * t - bnds.minX)},${Math.round(a[1] + (c[1] - a[1]) * t - bnds.minZ)}`);
      }
    }
  }
  const edgesCsv = path.join(tmpDir, `${id}_edges.csv`);
  fs.writeFileSync(edgesCsv, edgeLines.join('\n'), 'utf8');
  const seasons = ['winter', 'autumn', 'spring']
    .map((k) => ({ key: k, file: path.join(macroDir, `${id}_sat_${k}_1m.jpg`) }))
    .filter((s) => fs.existsSync(s.file));
  jobs.push({ id, summer, specPath, edgesCsv, seasons });
}

const jobsPath = path.join(tmpDir, 'jobs.json');
const resPath = path.join(tmpDir, 'results.json');
fs.writeFileSync(jobsPath, JSON.stringify(jobs), 'utf8');

const psScript = `
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class CampusBasemapAligner {
  static float[] GradFromSat(string path, out int w, out int h) {
    using (Bitmap b = new Bitmap(path)) {
      w = b.Width; h = b.Height;
      var rect = new Rectangle(0, 0, w, h);
      var d = b.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
      int st = Math.Abs(d.Stride);
      byte[] buf = new byte[st * h];
      Marshal.Copy(d.Scan0, buf, 0, buf.Length);
      b.UnlockBits(d);
      float[] g = new float[w * h];
      for (int y = 1; y < h - 1; y++) {
        int r0 = (y - 1) * st, r1 = y * st, r2 = (y + 1) * st;
        for (int x = 1; x < w - 1; x++) {
          int p = x * 3;
          int gx = (buf[r1+p+3]*29 + buf[r1+p+4]*150 + buf[r1+p+5]*77) - (buf[r1+p-3]*29 + buf[r1+p-2]*150 + buf[r1+p-1]*77);
          int gy = (buf[r2+p]*29 + buf[r2+p+1]*150 + buf[r2+p+2]*77) - (buf[r0+p]*29 + buf[r0+p+1]*150 + buf[r0+p+2]*77);
          g[y * w + x] = (float)Math.Sqrt((double)gx * gx + (double)gy * gy) / 256f;
        }
      }
      return g;
    }
  }
  public static double[] ShiftSat(float[] g1, int w, int h, string movPath, int maxShift) {
    int w2, h2;
    var g2 = GradFromSat(movPath, out w2, out h2);
    if (w != w2 || h != h2) return new double[] { 0, 0, 0, 0 };
    int x0 = (int)(w * 0.20) + maxShift, x1 = (int)(w * 0.80) - maxShift;
    int y0 = (int)(h * 0.20) + maxShift, y1 = (int)(h * 0.80) - maxShift;
    int step = (w * h > 2500000) ? 4 : 3;
    // P1: 仅取高梯度结构像元（跳过平坦土场/河面/空地），避免 construction dirt 压平 NCC
    double sumG = 0; int cntG = 0;
    for (int y = y0; y < y1; y += step * 2) {
      int r = y * w;
      for (int x = x0; x < x1; x += step * 2) { sumG += g1[r + x]; cntG++; }
    }
    float gThr = cntG > 0 ? (float)(sumG / cntG * 0.72) : 0f;
    double best = -1, s0 = 0; int bdx = 0, bdy = 0;
    for (int dy = -maxShift; dy <= maxShift; dy++) {
      for (int dx = -maxShift; dx <= maxShift; dx++) {
        double s12 = 0, s1 = 0, s2 = 0;
        for (int y = y0; y < y1; y += step) {
          int r1 = y * w, r2 = (y + dy) * w;
          for (int x = x0; x < x1; x += step) {
            float a = g1[r1 + x];
            if (a < gThr) continue;
            float b = g2[r2 + x + dx];
            s12 += a * b; s1 += a * a; s2 += b * b;
          }
        }
        double ncc = s12 / Math.Sqrt(Math.Max(1e-6, s1 * s2));
        if (dx == 0 && dy == 0) s0 = ncc;
        if (ncc > best) { best = ncc; bdx = dx; bdy = dy; }
      }
    }
    return new double[] { bdx, bdy, s0, best };
  }
  public static double[] ShiftOsm(float[] grad, int w, int h, string edgesCsv, int maxShift) {
    var lines = File.ReadAllLines(edgesCsv);
    var px = new int[lines.Length];
    var py = new int[lines.Length];
    int n = 0;
    foreach (var ln in lines) {
      var sp = ln.Split(',');
      if (sp.Length == 2) {
        int vx, vy;
        if (int.TryParse(sp[0], out vx) && int.TryParse(sp[1], out vy)) { px[n] = vx; py[n] = vy; n++; }
      }
    }
    if (n < 50) return new double[] { 0, 0, 0, 0, n };
    double best = -1, s0 = 0; int bdx = 0, bdy = 0;
    for (int dy = -maxShift; dy <= maxShift; dy++) {
      for (int dx = -maxShift; dx <= maxShift; dx++) {
        double sum = 0; int cnt = 0;
        for (int i = 0; i < n; i++) {
          int xx = px[i] + dx, yy = py[i] + dy;
          if (xx >= 1 && xx < w - 1 && yy >= 1 && yy < h - 1) { sum += grad[yy * w + xx]; cnt++; }
        }
        double avg = cnt > 0 ? sum / cnt : 0;
        if (dx == 0 && dy == 0) s0 = avg;
        if (avg > best) { best = avg; bdx = dx; bdy = dy; }
      }
    }
    return new double[] { bdx, bdy, s0, best, n };
  }
  public static float[] LoadRef(string path, out int w, out int h) { return GradFromSat(path, out w, out h); }
}
'@
$jobs = Get-Content -Raw -Encoding UTF8 '${jobsPath.replace(/\\/g, '/')}' | ConvertFrom-Json
$out = @()
foreach ($j in $jobs) {
  $w = 0; $h = 0
  $gRef = [CampusBasemapAligner]::LoadRef($j.summer, [ref]$w, [ref]$h)
  $osmR = [CampusBasemapAligner]::ShiftOsm($gRef, $w, $h, $j.edgesCsv, ${maxOsmShift})
  $satR = @{}
  foreach ($s in $j.seasons) {
    $sr = [CampusBasemapAligner]::ShiftSat($gRef, $w, $h, $s.file, ${maxShift})
    $gw = 0; $gh = 0
    $gMov = [CampusBasemapAligner]::LoadRef($s.file, [ref]$gw, [ref]$gh)
    $osmMov = [CampusBasemapAligner]::ShiftOsm($gMov, $gw, $gh, $j.edgesCsv, ${maxOsmShift})
    $satR[$s.key] = @{
      dx = [int]$sr[0]; dy = [int]$sr[1]; ncc0 = [Math]::Round($sr[2], 3); nccBest = [Math]::Round($sr[3], 3)
      osmDx = [int]$osmMov[0]; osmDy = [int]$osmMov[1]
    }
  }
  $out += @{
    id = $j.id
    w = $w; h = $h
    osm = @{ dx = [int]$osmR[0]; dy = [int]$osmR[1]; grad0 = [Math]::Round($osmR[2], 2); gradBest = [Math]::Round($osmR[3], 2); edgePts = [int]$osmR[4] }
    sat = $satR
  }
}
$out | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 '${resPath.replace(/\\/g, '/')}'
`;
const psPath = path.join(tmpDir, 'align.ps1');
fs.writeFileSync(psPath, '\uFEFF' + psScript, 'utf8');
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath], { stdio: 'inherit' });

const measured = JSON.parse(fs.readFileSync(resPath, 'utf8').replace(/^\uFEFF/, ''));
const arr = Array.isArray(measured) ? measured : [measured];
const appliedList = [];
for (const r of arr) {
  const j = jobs.find((x) => x.id === r.id);
  const satStr = Object.entries(r.sat).map(([k, v]) => `${k}:(${v.dx},${v.dy})[${v.ncc0}->${v.nccBest}]`).join(' ');
  console.log(`[ALIGN] ${r.id} (${r.w}x${r.h}) | osm:(${r.osm.dx},${r.osm.dy})[${r.osm.grad0}->${r.osm.gradBest},pts=${r.osm.edgePts}] | ${satStr}`);
  if (apply && j) {
    const spec = fs.existsSync(j.specPath) ? JSON.parse(fs.readFileSync(j.specPath, 'utf8')) : {};
    const prevOsm = Array.isArray(spec.osmShift) ? spec.osmShift : [0, 0];
    const osmGain = r.osm.grad0 > 0 ? (r.osm.gradBest - r.osm.grad0) / r.osm.grad0 : 0;
    let changed = false;
    if (((r.osm.edgePts >= 200 && osmGain >= 0.025) || (r.osm.edgePts >= 60 && osmGain >= 0.10)) && (r.osm.dx !== 0 || r.osm.dy !== 0)) {
      spec.osmShift = [prevOsm[0] + r.osm.dx, prevOsm[1] + r.osm.dy];
      changed = true;
    }
    const nextSat = { ...(spec.satOffsets || {}) };
    for (const [k, v] of Object.entries(r.sat)) {
      const gain = v.nccBest - v.ncc0;
      if (gain >= 0.008 && (v.dx !== 0 || v.dy !== 0)) {
        // P1: 若 OSM 采样足够且与 sat NCC 偏差 >4m 且 gain <0.015，拒绝伪平峰偏移
        if (r.osm.edgePts >= 300 && Number.isFinite(v.osmDx) && Number.isFinite(v.osmDy)) {
          const expDx = r.osm.dx - v.osmDx;
          const expDy = r.osm.dy - v.osmDy;
          if (Math.hypot(v.dx - expDx, v.dy - expDy) > 4.0 && gain < 0.015) {
            console.log(`   SKIP_SAT ${k}: NCC (${v.dx},${v.dy}) disagrees with OSM (${expDx},${expDy}) gain=${gain.toFixed(3)}`);
            continue;
          }
        }
        const prev = Array.isArray(nextSat[k]) ? nextSat[k] : [0, 0];
        nextSat[k] = [prev[0] + v.dx, prev[1] + v.dy];
        changed = true;
      }
    }
    if (changed) {
      spec.satOffsets = nextSat;
      fs.writeFileSync(j.specPath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
      appliedList.push({ id: r.id, osmShift: spec.osmShift || [0, 0], satOffsets: spec.satOffsets });
      console.log(`   APPLIED -> ${j.specPath}: osmShift=${JSON.stringify(spec.osmShift || [0, 0])} satOffsets=${JSON.stringify(spec.satOffsets)}`);
    } else {
      console.log(`   UNCHANGED (already aligned within threshold)`);
    }
  }
}
if (outJson) {
  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify({ measured: arr, applied: appliedList }, null, 2), 'utf8');
}
fs.rmSync(tmpDir, { recursive: true, force: true });
