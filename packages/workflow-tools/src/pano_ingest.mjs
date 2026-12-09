#!/usr/bin/env node
/**
 * Workflow v4.3 — Dual-Track 360° Panoramic Video Ingest & COLMAP Rig SfM Tool (`pano_ingest.mjs`)
 *
 * Track A (default, ~4–12s, zero GPU wait):
 *   - Probes 360° equirectangular MP4/MOV metadata & pixel density (`px/deg`, proxy vs 4K/5.7K HD tier).
 *   - De-warps N evenly spaced stops into 4 or 6 distortion-free rectilinear architectural views
 *     (`ffmpeg v360=e:flat`, auto-cropping bottom photographer nadir) + 2x2 quads + full-loop overview sheet.
 *   - Outputs `pano_manifest.json` & `PANO_AUDIT_INDEX.md` ready for Workflow v4.2 `--compare-ref` audits.
 *
 * Track B (`--sfm`, requires COLMAP 4.2+ on PATH or via `--colmap=` / `COLMAP_BIN`):
 *   - Extracts dense 4-camera rigid 360° rig frames (`cam0..cam3`, exact known `SIMPLE_PINHOLE` focal length).
 *   - Configures native COLMAP 4.2 rigid 360° rig (`rig_configurator`), generates cross-view temporal +
 *     closed-loop matching pairs (`pairs.txt`), runs `matches_importer` with `--FeatureMatching.rig_verification 1`
 *     & `--FeatureMatching.skip_image_pairs_in_same_frame 1`, runs `mapper` with locked rig/focal params.
 *   - Recovers gravity-aligned top-down 3D walking trajectory & colored 3D point cloud, supports exact
 *     `--anchors="t0:x0,z0;t1:x1,z1"` Sim(2) metric world registration, and renders `sfm/sfm_topdown.png` + `sfm/sfm_metrics.json`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

// =========================================================================
// 1) Exported Pure Math / Config Helpers (100% deterministic & unit-testable)
// =========================================================================

export function parseVideoMetaFromFfmpegStderr(stderrText) {
  const txt = String(stderrText || '');
  const durM = txt.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  const durationSec = durM
    ? (+durM[1]) * 3600 + (+durM[2]) * 60 + (+durM[3])
    : 0;
  const resM = txt.match(/Video:[^\n]*?,\s*(\d{3,5})x(\d{3,5})(?:\s|,|\[)/);
  const width = resM ? parseInt(resM[1], 10) : 0;
  const height = resM ? parseInt(resM[2], 10) : 0;
  const fpsM = txt.match(/([\d.]+)\s*fps\b/);
  const fps = fpsM ? parseFloat(fpsM[1]) : 0;
  const brM = txt.match(/bitrate:\s*(\d+)\s*kb\/s/i);
  const bitrateKbps = brM ? parseInt(brM[1], 10) : 0;
  const aspect = height > 0 ? +(width / height).toFixed(3) : 0;
  const isEquirect2to1 = aspect >= 1.92 && aspect <= 2.08;
  const pxPerDeg = width > 0 ? +(width / 360).toFixed(2) : 0;
  const qualityTier = width >= 3840
    ? 'HD_4K_PLUS'
    : (width >= 2000 ? 'HD_2K' : 'PROXY_LOW');
  return {
    width,
    height,
    durationSec: +durationSec.toFixed(2),
    fps,
    bitrateKbps,
    aspect,
    isEquirect2to1,
    pxPerDeg,
    qualityTier,
  };
}

export function buildPanoRigConfig(numViews = 4, width = 640, height = 480, hFovDeg = 95) {
  const n = Math.max(3, Math.min(8, Math.round(numViews)));
  const f = +((width * 0.5) / Math.tan((hFovDeg * Math.PI) / 360)).toFixed(4);
  const cx = +(width * 0.5).toFixed(2);
  const cy = +(height * 0.5).toFixed(2);
  const yaws = [];
  const cameras = [];
  for (let i = 0; i < n; i++) {
    let yawDeg = (i * 360) / n;
    if (yawDeg > 180) yawDeg -= 360;
    yaws.push(yawDeg);
    const camEntry = {
      image_prefix: `cam${i}/`,
      camera_model_name: 'SIMPLE_PINHOLE',
      camera_params: [f, cx, cy],
    };
    if (i === 0) {
      camEntry.ref_sensor = true;
    } else {
      const theta = -(yawDeg * Math.PI) / 180;
      camEntry.cam_from_rig_rotation = [
        +Math.cos(theta * 0.5).toFixed(12),
        0.0,
        +Math.sin(theta * 0.5).toFixed(12),
        0.0,
      ];
      camEntry.cam_from_rig_translation = [0.0, 0.0, 0.0];
    }
    cameras.push(camEntry);
  }
  return { rigConfig: [{ cameras }], yaws, focalPx: f, cx, cy };
}

export function generateRigMatchPairs(numStops, numViews = 4, {
  window = 8,
  loopClosure = true,
  loopBandRatio = 0.14,
  framePad = 4,
} = {}) {
  const N = Math.max(0, Math.floor(numStops));
  const V = Math.max(1, Math.floor(numViews));
  const W = Math.max(1, Math.floor(window));
  const fmt = (c, f) => `cam${c}/f${String(f).padStart(framePad, '0')}.jpg`;
  const pairSet = new Set();
  const pairs = [];
  const addPair = (a, b) => {
    if (a === b) return;
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (pairSet.has(key)) return;
    pairSet.add(key);
    pairs.push(key);
  };

  for (let t = 1; t <= N; t++) {
    for (let dt = 1; dt <= W && t + dt <= N; dt++) {
      for (let c1 = 0; c1 < V; c1++) {
        addPair(fmt(c1, t), fmt(c1, t + dt));
        if (V >= 3 && dt <= Math.min(4, W)) {
          const cLeft = (c1 - 1 + V) % V;
          const cRight = (c1 + 1) % V;
          addPair(fmt(c1, t), fmt(cRight, t + dt));
          addPair(fmt(c1, t), fmt(cLeft, t + dt));
        }
      }
    }
  }

  if (loopClosure && N >= 24) {
    const band = Math.max(4, Math.min(28, Math.round(N * loopBandRatio)));
    const step = band > 14 ? 2 : 1;
    for (let t1 = 1; t1 <= band; t1 += step) {
      for (let t2 = Math.max(band + 1, N - band + 1); t2 <= N; t2 += step) {
        for (let c1 = 0; c1 < V; c1++) {
          for (let c2 = 0; c2 < V; c2++) {
            addPair(fmt(c1, t1), fmt(c2, t2));
          }
        }
      }
    }
  }
  return pairs;
}

export function parseAnchorsArg(raw) {
  if (!raw) return [];
  const out = [];
  for (const tok of String(raw).split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = tok.match(/^([\d.]+)\s*:\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)$/);
    if (m) out.push({ t: parseFloat(m[1]), x: parseFloat(m[2]), z: parseFloat(m[3]) });
  }
  return out;
}

export function fitSim2FromCorrespondences(pairs) {
  if (!Array.isArray(pairs) || pairs.length < 2) return null;
  let best = null;
  for (const flip of [1, -1]) {
    const n = pairs.length;
    let mu = 0, mv = 0, mx = 0, mz = 0;
    for (const p of pairs) {
      mu += p.u * flip; mv += p.v;
      mx += p.x; mz += p.z;
    }
    mu /= n; mv /= n; mx /= n; mz /= n;
    let denom = 0, aSum = 0, bSum = 0;
    for (const p of pairs) {
      const du = p.u * flip - mu, dv = p.v - mv;
      const dx = p.x - mx, dz = p.z - mz;
      denom += du * du + dv * dv;
      aSum += du * dx + dv * dz;
      bSum += du * dz - dv * dx;
    }
    if (denom < 1e-9) continue;
    const scale = Math.hypot(aSum, bSum) / denom;
    const rad = Math.atan2(bSum, aSum);
    const cs = Math.cos(rad), sn = Math.sin(rad);
    const tx = mx - scale * (mu * cs - mv * sn);
    const tz = mz - scale * (mu * sn + mv * cs);
    let errSq = 0;
    for (const p of pairs) {
      const uu = p.u * flip, vv = p.v;
      const wx = scale * (uu * cs - vv * sn) + tx;
      const wz = scale * (uu * sn + vv * cs) + tz;
      errSq += (wx - p.x) ** 2 + (wz - p.z) ** 2;
    }
    const rmseM = Math.sqrt(errSq / n);
    if (!best || rmseM < best.rmseM) {
      best = {
        flip,
        scale: +scale.toFixed(6),
        rotDeg: +((rad * 180) / Math.PI).toFixed(2),
        rad,
        tx: +tx.toFixed(4),
        tz: +tz.toFixed(4),
        rmseM: +rmseM.toFixed(3),
        apply(u, v) {
          const uu = u * flip;
          return [scale * (uu * cs - v * sn) + tx, scale * (uu * sn + v * cs) + tz];
        },
      };
    }
  }
  return best;
}

// =========================================================================
// 2) Cross-Platform Zero-Hardcode Binary Discovery (FFmpeg + COLMAP)
// =========================================================================

async function resolveFfmpegBin(explicitBin = '') {
  if (explicitBin && fs.existsSync(explicitBin)) return explicitBin;
  if (process.env.FFMPEG_BIN && fs.existsSync(process.env.FFMPEG_BIN)) return process.env.FFMPEG_BIN;
  try {
    const mod = await import('ffmpeg-static');
    const p = mod?.default || mod;
    if (p && fs.existsSync(p)) return p;
  } catch {}
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {}
  return null;
}

function resolveColmapBin(explicitBin = '') {
  if (explicitBin && fs.existsSync(explicitBin)) return explicitBin;
  if (process.env.COLMAP_BIN && fs.existsSync(process.env.COLMAP_BIN)) return process.env.COLMAP_BIN;
  try {
    execFileSync('colmap', ['--version'], { stdio: 'ignore' });
    return 'colmap';
  } catch {}
  return null;
}

function probeVideoMeta(ffmpegBin, videoPath) {
  const res = spawnSync(ffmpegBin, ['-hide_banner', '-i', videoPath], { encoding: 'utf8' });
  return parseVideoMetaFromFfmpegStderr(`${res.stderr || ''}\n${res.stdout || ''}`);
}

// =========================================================================
// 3) Pure Node PNG Writer & COLMAP Trajectory / 3D Point Cloud Renderer
// =========================================================================

function writePng(filePath, w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const body = Buffer.concat([t, data]);
    let crc = 0xffffffff;
    for (let i = 0; i < body.length; i++) crc = crcTable[(crc ^ body[i]) & 0xff] ^ (crc >>> 8);
    const cBuf = Buffer.alloc(4);
    cBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([len, body, cBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 6 });
  fs.writeFileSync(filePath, Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]));
}

function quatToRot(qw, qx, qy, qz) {
  return [
    [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
    [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
    [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)],
  ];
}

function analyzeAndRenderSfmModel(txtModelDir, outPngPath, sfmFps, anchors = []) {
  const imgLines = fs.readFileSync(path.join(txtModelDir, 'images.txt'), 'utf8').split(/\r?\n/);
  const stopMap = new Map();
  let totalImages = 0;
  for (let i = 0; i < imgLines.length; i++) {
    const line = imgLines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const p = line.split(/\s+/);
    if (p.length < 10) continue;
    totalImages++;
    const qw = +p[1], qx = +p[2], qy = +p[3], qz = +p[4];
    const tx = +p[5], ty = +p[6], tz = +p[7];
    const name = p[9];
    const fm = name.match(/f(\d+)\./i) || name.match(/(\d+)\.(?:jpg|png)$/i);
    const frameIdx = fm ? parseInt(fm[1], 10) : totalImages;
    const R = quatToRot(qw, qx, qy, qz);
    const cx = -(R[0][0] * tx + R[1][0] * ty + R[2][0] * tz);
    const cy = -(R[0][1] * tx + R[1][1] * ty + R[2][1] * tz);
    const cz = -(R[0][2] * tx + R[1][2] * ty + R[2][2] * tz);
    const ux = -R[1][0], uy = -R[1][1], uz = -R[1][2];
    let rec = stopMap.get(frameIdx);
    if (!rec) {
      rec = { frameIdx, tSec: +((frameIdx - 1) / Math.max(0.1, sfmFps)).toFixed(2), x: 0, y: 0, z: 0, ux: 0, uy: 0, uz: 0, n: 0, cams: [] };
      stopMap.set(frameIdx, rec);
    }
    rec.x += cx; rec.y += cy; rec.z += cz;
    rec.ux += ux; rec.uy += uy; rec.uz += uz;
    rec.n++;
    rec.cams.push(name);
    i++;
  }
  const stops = [...stopMap.values()].map((r) => ({
    frameIdx: r.frameIdx,
    tSec: r.tSec,
    x: r.x / r.n,
    y: r.y / r.n,
    z: r.z / r.n,
    ux: r.ux / r.n,
    uy: r.uy / r.n,
    uz: r.uz / r.n,
    camCount: r.n,
  })).sort((a, b) => a.frameIdx - b.frameIdx);

  if (stops.length < 2) return null;

  let mx = 0, my = 0, mz = 0, avUx = 0, avUy = 0, avUz = 0;
  for (const s of stops) {
    mx += s.x; my += s.y; mz += s.z;
    avUx += s.ux; avUy += s.uy; avUz += s.uz;
  }
  mx /= stops.length; my /= stops.length; mz /= stops.length;
  const uLen = Math.hypot(avUx, avUy, avUz) || 1;
  const up = [avUx / uLen, avUy / uLen, avUz / uLen];
  const ref = Math.abs(up[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const e1 = norm(cross(up, ref));
  const e2 = norm(cross(up, e1));
  const proj = (x, y, z) => {
    const dx = x - mx, dy = y - my, dz = z - mz;
    return [dx * e1[0] + dy * e1[1] + dz * e1[2], dx * e2[0] + dy * e2[1] + dz * e2[2], dx * up[0] + dy * up[1] + dz * up[2]];
  };

  const traj = stops.map((s) => {
    const [u, v, h] = proj(s.x, s.y, s.z);
    return { ...s, u: +u.toFixed(4), v: +v.toFixed(4), h: +h.toFixed(4) };
  });

  let sim2 = null;
  if (anchors.length >= 2) {
    const corr = [];
    for (const an of anchors) {
      let best = null, bestDt = Infinity;
      for (const s of traj) {
        const dt = Math.abs(s.tSec - an.t);
        if (dt < bestDt) { bestDt = dt; best = s; }
      }
      if (best && bestDt <= 3.0) {
        corr.push({ u: best.u, v: best.v, x: an.x, z: an.z });
      }
    }
    if (corr.length >= 2) {
      sim2 = fitSim2FromCorrespondences(corr);
      if (sim2) {
        for (const s of traj) {
          const [wx, wz] = sim2.apply(s.u, s.v);
          s.worldX = +wx.toFixed(2);
          s.worldZ = +wz.toFixed(2);
          s.worldRelY = +(s.h * sim2.scale).toFixed(2);
        }
      }
    }
  }

  const ptLines = fs.readFileSync(path.join(txtModelDir, 'points3D.txt'), 'utf8').split(/\r?\n/);
  const pts3d = [];
  for (const l of ptLines) {
    const s = l.trim();
    if (!s || s.startsWith('#')) continue;
    const p = s.split(/\s+/);
    if (p.length < 8) continue;
    if (+p[7] > 2.2) continue;
    const [u, v, h] = proj(+p[1], +p[2], +p[3]);
    if (Math.abs(h) > 15) continue;
    pts3d.push({ u, v, h, r: +p[4], g: +p[5], b: +p[6] });
  }

  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const s of traj) {
    uMin = Math.min(uMin, s.u); uMax = Math.max(uMax, s.u);
    vMin = Math.min(vMin, s.v); vMax = Math.max(vMax, s.v);
  }
  let pathLen = 0;
  for (let i = 1; i < traj.length; i++) pathLen += Math.hypot(traj[i].u - traj[i - 1].u, traj[i].v - traj[i - 1].v);
  const startEndDist = Math.hypot(traj[0].u - traj[traj.length - 1].u, traj[0].v - traj[traj.length - 1].v);

  const PW = 960, PH = 960;
  const buf = Buffer.alloc(PW * PH * 4);
  for (let i = 0; i < PW * PH; i++) { buf[i * 4] = 18; buf[i * 4 + 1] = 27; buf[i * 4 + 2] = 44; buf[i * 4 + 3] = 255; }
  const setPx = (x, y, r, g, b, a = 255) => {
    const ix = x | 0, iy = y | 0;
    if (ix < 0 || ix >= PW || iy < 0 || iy >= PH) return;
    const o = (iy * PW + ix) * 4;
    if (a >= 255) { buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 255; }
    else {
      const al = a / 255, ia = 1 - al;
      buf[o] = (r * al + buf[o] * ia) | 0;
      buf[o + 1] = (g * al + buf[o + 1] * ia) | 0;
      buf[o + 2] = (b * al + buf[o + 2] * ia) | 0;
    }
  };
  const drawDisc = (cx, cy, rad, r, g, b, a = 255) => {
    const r2 = rad * rad;
    for (let dy = -Math.ceil(rad); dy <= Math.ceil(rad); dy++) {
      for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++) {
        if (dx * dx + dy * dy <= r2) setPx(cx + dx, cy + dy, r, g, b, a);
      }
    }
  };
  const drawLine = (x0, y0, x1, y1, rad, r, g, b) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i++) drawDisc(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps), rad, r, g, b, 255);
  };
  const hsl = (h) => {
    const x = 1 - Math.abs(((h / 60) % 2) - 1);
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [1, x, 0]; else if (h < 120) [r, g, b] = [x, 1, 0];
    else if (h < 180) [r, g, b] = [0, 1, x]; else if (h < 240) [r, g, b] = [0, x, 1];
    else if (h < 300) [r, g, b] = [x, 0, 1]; else [r, g, b] = [1, 0, x];
    return [(r * 255) | 0, (g * 255) | 0, (b * 255) | 0];
  };

  const pad = Math.max(uMax - uMin, vMax - vMin) * 0.28 + 0.5;
  const span = Math.max(uMax - uMin + pad * 2, vMax - vMin + pad * 2);
  const cu = (uMin + uMax) * 0.5, cv = (vMin + vMax) * 0.5;
  const sc = 880 / span;
  const toXY = (u, v) => [480 + (u - cu) * sc, 480 + (v - cv) * sc];

  for (const pt of pts3d) {
    const [px, py] = toXY(pt.u, pt.v);
    drawDisc(px, py, 1.4, pt.r, pt.g, pt.b, 200);
  }
  for (let i = 1; i < traj.length; i++) {
    const [x0, y0] = toXY(traj[i - 1].u, traj[i - 1].v);
    const [x1, y1] = toXY(traj[i].u, traj[i].v);
    const [r, g, b] = hsl((i / traj.length) * 280);
    drawLine(x0, y0, x1, y1, 2.5, r, g, b);
  }
  const [sx, sy] = toXY(traj[0].u, traj[0].v);
  const [ex, ey] = toXY(traj[traj.length - 1].u, traj[traj.length - 1].v);
  drawDisc(sx, sy, 8, 34, 197, 94, 255);
  drawDisc(ex, ey, 8, 239, 68, 68, 255);
  writePng(outPngPath, PW, PH, buf);

  return {
    registeredStops: traj.length,
    registeredImages: totalImages,
    frameSpan: [traj[0].frameIdx, traj[traj.length - 1].frameIdx],
    timeSpanSec: [traj[0].tSec, traj[traj.length - 1].tSec],
    points3DCount: pts3d.length,
    pathLenUnits: +pathLen.toFixed(3),
    startEndClosureRatio: +(startEndDist / Math.max(1e-4, pathLen)).toFixed(3),
    sim2WorldFit: sim2 ? {
      scaleMetersPerUnit: sim2.scale,
      rotDeg: sim2.rotDeg,
      flip: sim2.flip,
      rmseMeters: sim2.rmseM,
      estPathLenMeters: +(pathLen * sim2.scale).toFixed(1),
    } : null,
    trajectory: traj,
  };
}

// =========================================================================
// 4) Main CLI Orchestrator (Track A + optional Track B `--sfm`)
// =========================================================================

async function main() {
  const argv = process.argv.slice(2);
  const getArg = (prefix, def = '') => {
    const hit = argv.find((a) => a.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : def;
  };
  const hasFlag = (f) => argv.includes(f);

  const videoPath = getArg('--video=', '');
  if (!videoPath || hasFlag('--help') || hasFlag('-h')) {
    console.log(`Usage:
  node packages/workflow-tools/src/pano_ingest.mjs --video=<360.mp4> [--out=<dir>] [--campus=<id>]
    [--stops=20 | --interval=<sec>] [--views=4|6] [--pitch=-8] [--hfov=95] [--vfov=65]
    [--sfm] [--sfm-fps=1.2] [--sfm-window=8] [--no-loop] [--anchors="t0:x0,z0;t1:x1,z1"]
    [--probe-only] [--ffmpeg=<bin>] [--colmap=<bin>]`);
    process.exit(videoPath ? 0 : 1);
  }
  const absVideo = path.resolve(videoPath);
  if (!fs.existsSync(absVideo)) {
    console.error('VIDEO_NOT_FOUND:', absVideo);
    process.exit(1);
  }

  const ffmpegBin = await resolveFfmpegBin(getArg('--ffmpeg=', ''));
  if (!ffmpegBin) {
    console.error('FFMPEG_NOT_FOUND: install ffmpeg, set FFMPEG_BIN, or pass --ffmpeg=<path>');
    process.exit(1);
  }

  const meta = probeVideoMeta(ffmpegBin, absVideo);
  const campusId = getArg('--campus=', 'campus');
  const stem = path.basename(absVideo, path.extname(absVideo)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const outDir = path.resolve(getArg('--out=', path.join(os.tmpdir(), `pano-ingest-${campusId}-${stem}`)));
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`=== [Pano Ingest v4.3] video=${path.basename(absVideo)} ===`);
  console.log(`  META: ${meta.width}x${meta.height} | dur=${meta.durationSec}s | fps=${meta.fps} | bitrate=${meta.bitrateKbps}kbps | equirect2:1=${meta.isEquirect2to1} | density=${meta.pxPerDeg}px/deg | tier=${meta.qualityTier}`);
  if (!meta.isEquirect2to1) {
    console.warn('  [WARN] Aspect ratio is not 2:1 equirectangular; v360 projection assumes 360° equirectangular input.');
  }
  if (meta.qualityTier === 'PROXY_LOW') {
    console.warn(`  [TIP] Low-res proxy (${meta.width}x${meta.height}, ${meta.pxPerDeg}px/deg): Track A audit is instant; for 100% single-loop COLMAP SfM, export raw 4K/5.7K (3840x1920+).`);
  }

  if (hasFlag('--probe-only')) {
    console.log(JSON.stringify({ video: absVideo, meta }, null, 2));
    process.exit(0);
  }

  const tStart = Date.now();
  const numViews = Math.max(4, Math.min(6, parseInt(getArg('--views=', '4'), 10) || 4));
  const pitch = parseFloat(getArg('--pitch=', '-8'));
  const hFov = parseFloat(getArg('--hfov=', '95'));
  const vFov = parseFloat(getArg('--vfov=', '65'));
  const intervalArg = parseFloat(getArg('--interval=', '0'));
  const stopsReq = Math.max(4, Math.min(60, parseInt(getArg('--stops=', '20'), 10) || 20));
  const stepSec = intervalArg > 0
    ? intervalArg
    : Math.max(1.0, (meta.durationSec - 1.5) / Math.max(1, stopsReq - 1));
  const stopTimes = [];
  for (let t = 0; t <= Math.max(0, meta.durationSec - 0.5); t += stepSec) {
    stopTimes.push(+t.toFixed(2));
    if (stopTimes.length >= 60) break;
  }

  const rawW = meta.width > 0 ? Math.round((meta.width * hFov) / 360) : 640;
  const viewW = Math.min(1280, Math.max(560, Math.round(rawW / 2) * 2));
  const viewH = Math.round((viewW * 0.68) / 2) * 2;
  const yaws = numViews === 6 ? [0, 60, 120, 180, -120, -60] : [0, 90, 180, -90];
  const viewNames = numViews === 6
    ? ['fwd', 'fwd_right', 'back_right', 'back', 'back_left', 'fwd_left']
    : ['fwd', 'right', 'back', 'left'];

  const stopsDir = path.join(outDir, 'stops');
  const quadsDir = path.join(outDir, 'quads');
  const rawThumbDir = path.join(outDir, '_thumbs');
  fs.mkdirSync(stopsDir, { recursive: true });
  fs.mkdirSync(quadsDir, { recursive: true });
  fs.mkdirSync(rawThumbDir, { recursive: true });

  const stopRecords = [];
  for (let si = 0; si < stopTimes.length; si++) {
    const tSec = stopTimes[si];
    const sTag = `s${String(si + 1).padStart(2, '0')}_t${String(Math.round(tSec)).padStart(3, '0')}s`;
    const facePaths = [];
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(tSec), '-i', absVideo];
    const splitOuts = yaws.map((_, i) => `[sp${i}]`).join('');
    const filters = [`[0:v]split=${yaws.length + 1}${splitOuts}[raw0]`];
    const quadInputs = [];
    for (let vi = 0; vi < yaws.length; vi++) {
      const fName = `${sTag}_v${vi}_${viewNames[vi]}.jpg`;
      const fPath = path.join(stopsDir, fName);
      facePaths.push({ view: viewNames[vi], yawDeg: yaws[vi], file: path.relative(outDir, fPath).replace(/\\/g, '/') });
      filters.push(`[sp${vi}]v360=e:flat:yaw=${yaws[vi]}:pitch=${pitch}:h_fov=${hFov}:v_fov=${vFov}:w=${viewW}:h=${viewH},format=yuvj420p,split=2[f${vi}][q${vi}]`);
      quadInputs.push(`[q${vi}]`);
    }
    if (yaws.length === 4) {
      filters.push(`${quadInputs[0]}${quadInputs[1]}hstack[qt];${quadInputs[2]}${quadInputs[3]}hstack[qb];[qt][qb]vstack[quad]`);
    } else {
      filters.push(`${quadInputs[0]}${quadInputs[1]}${quadInputs[2]}hstack[qt];${quadInputs[3]}${quadInputs[4]}${quadInputs[5]}hstack[qb];[qt][qb]vstack[quad]`);
    }
    filters.push(`[raw0]scale=480:240,format=yuvj420p[thumb]`);
    args.push('-filter_complex', filters.join(';'));
    for (let vi = 0; vi < yaws.length; vi++) {
      args.push('-map', `[f${vi}]`, '-frames:v', '1', '-update', '1', '-q:v', '2', path.join(stopsDir, `${sTag}_v${vi}_${viewNames[vi]}.jpg`));
    }
    const quadPath = path.join(quadsDir, `${sTag}_quad.jpg`);
    args.push('-map', '[quad]', '-frames:v', '1', '-update', '1', '-q:v', '2', quadPath);
    args.push('-map', '[thumb]', '-frames:v', '1', '-update', '1', '-q:v', '3', path.join(rawThumbDir, `thumb_${String(si + 1).padStart(3, '0')}.jpg`));

    const r = spawnSync(ffmpegBin, args, { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`FFMPEG_STOP_FAIL (${sTag}):`, r.stderr);
      process.exit(1);
    }
    stopRecords.push({
      stopIndex: si + 1,
      timeSec: tSec,
      quadFile: path.relative(outDir, quadPath).replace(/\\/g, '/'),
      views: facePaths,
    });
  }

  const cols = stopTimes.length <= 12 ? 4 : 5;
  const rows = Math.ceil(stopTimes.length / cols);
  const overviewPath = path.join(outDir, 'PANO_LOOP_OVERVIEW.jpg');
  spawnSync(ffmpegBin, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', path.join(rawThumbDir, 'thumb_%03d.jpg'),
    '-vf', `tile=${cols}x${rows}`,
    '-q:v', '2',
    overviewPath,
  ], { encoding: 'utf8' });
  try { fs.rmSync(rawThumbDir, { recursive: true, force: true }); } catch {}

  const trackAMs = Date.now() - tStart;
  console.log(`  [Track A] stops=${stopRecords.length} | viewsPerStop=${numViews} (${viewW}x${viewH}) | overview=${path.basename(overviewPath)} | ms=${trackAMs}`);

  let sfmSummary = null;
  if (hasFlag('--sfm')) {
    const colmapBin = resolveColmapBin(getArg('--colmap=', ''));
    if (!colmapBin) {
      console.error('COLMAP_NOT_FOUND: install COLMAP 4.2+, set COLMAP_BIN, or pass --colmap=<path>');
      process.exit(1);
    }
    const tSfm0 = Date.now();
    const sfmDir = path.join(outDir, 'sfm');
    const imgsDir = path.join(sfmDir, 'images');
    const sparseDir = path.join(sfmDir, 'sparse');
    const txtDir = path.join(sfmDir, 'sparse_txt');
    const dbPath = path.join(sfmDir, 'db.db');
    fs.rmSync(sfmDir, { recursive: true, force: true });
    fs.mkdirSync(sparseDir, { recursive: true });
    fs.mkdirSync(txtDir, { recursive: true });

    const sfmViews = 4;
    const sfmFps = parseFloat(getArg('--sfm-fps=', meta.width >= 2000 ? '1.2' : '1.5'));
    const sfmWindow = Math.max(4, parseInt(getArg('--sfm-window=', '10'), 10) || 10);
    const loopClosure = !hasFlag('--no-loop');
    const sfmW = meta.width >= 3840 ? 960 : (meta.width >= 2000 ? 800 : 640);
    const sfmH = Math.round((sfmW * 0.75) / 2) * 2;
    const sfmHFov = 95;
    const sfmVFov = 70;
    const { rigConfig, yaws: rigYaws, focalPx, cx, cy } = buildPanoRigConfig(sfmViews, sfmW, sfmH, sfmHFov);
    const rigJsonPath = path.join(sfmDir, 'rig_config.json');
    fs.writeFileSync(rigJsonPath, JSON.stringify(rigConfig, null, 2), 'utf8');

    console.log(`  [Track B · COLMAP 4.2 360° Rig] fps=${sfmFps} | ${sfmViews} cams (${sfmW}x${sfmH}, f=${focalPx}px) | window=${sfmWindow} | loopClosure=${loopClosure}`);
    let numRigFrames = 0;
    for (let ci = 0; ci < sfmViews; ci++) {
      const cDir = path.join(imgsDir, `cam${ci}`);
      fs.mkdirSync(cDir, { recursive: true });
      const r = spawnSync(ffmpegBin, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', absVideo,
        '-vf', `fps=${sfmFps},v360=e:flat:yaw=${rigYaws[ci]}:pitch=0:h_fov=${sfmHFov}:v_fov=${sfmVFov}:w=${sfmW}:h=${sfmH},format=yuvj420p`,
        '-q:v', '2',
        path.join(cDir, 'f%04d.jpg'),
      ], { encoding: 'utf8' });
      if (r.status !== 0) {
        console.error(`SFM_EXTRACT_FAIL (cam${ci}):`, r.stderr);
        process.exit(1);
      }
      const nFiles = fs.readdirSync(cDir).filter((f) => f.endsWith('.jpg')).length;
      if (ci === 0 || nFiles < numRigFrames) numRigFrames = nFiles;
    }

    const runColmap = (stepArgs, label) => {
      const ts = Date.now();
      const r = spawnSync(colmapBin, stepArgs, { encoding: 'utf8' });
      const sec = ((Date.now() - ts) / 1000).toFixed(1);
      if (r.status !== 0) {
        console.error(`COLMAP_${label}_FAIL (${sec}s):`, (r.stderr || r.stdout || '').slice(-800));
        process.exit(1);
      }
      console.log(`    [COLMAP ${label}] OK (${sec}s)`);
    };

    const maxFeats = meta.width >= 2000 ? '6144' : '4096';
    runColmap([
      'feature_extractor',
      '--database_path', dbPath,
      '--image_path', imgsDir,
      '--ImageReader.single_camera_per_folder', '1',
      '--ImageReader.camera_model', 'SIMPLE_PINHOLE',
      '--ImageReader.camera_params', `${focalPx},${cx},${cy}`,
      '--FeatureExtraction.use_gpu', '1',
      '--SiftExtraction.max_num_features', maxFeats,
    ], 'SIFT');

    runColmap([
      'rig_configurator',
      '--database_path', dbPath,
      '--rig_config_path', rigJsonPath,
    ], 'RIG_CONFIG');

    const pairs = generateRigMatchPairs(numRigFrames, sfmViews, { window: sfmWindow, loopClosure });
    const pairsPath = path.join(sfmDir, 'pairs.txt');
    fs.writeFileSync(pairsPath, pairs.join('\n') + '\n', 'utf8');
    console.log(`    [PAIRS] generated=${pairs.length} cross-view + loop pairs for ${numRigFrames} rig stops`);

    runColmap([
      'matches_importer',
      '--database_path', dbPath,
      '--match_list_path', pairsPath,
      '--match_type', 'pairs',
      '--FeatureMatching.use_gpu', '1',
      '--FeatureMatching.rig_verification', '1',
      '--FeatureMatching.skip_image_pairs_in_same_frame', '1',
      '--FeatureMatching.guided_matching', '1',
    ], 'MATCH_RIG_PAIRS');

    runColmap([
      'mapper',
      '--database_path', dbPath,
      '--image_path', imgsDir,
      '--output_path', sparseDir,
      '--Mapper.ba_refine_focal_length', '0',
      '--Mapper.ba_refine_extra_params', '0',
      '--Mapper.ba_refine_sensor_from_rig', '0',
    ], 'MAPPER');

    const modelDirs = fs.existsSync(sparseDir)
      ? fs.readdirSync(sparseDir).filter((d) => fs.statSync(path.join(sparseDir, d)).isDirectory())
      : [];
    const anchors = parseAnchorsArg(getArg('--anchors=', ''));
    const parsedModels = [];
    for (const md of modelDirs) {
      const mOut = path.join(txtDir, md);
      fs.mkdirSync(mOut, { recursive: true });
      spawnSync(colmapBin, ['model_converter', '--input_path', path.join(sparseDir, md), '--output_path', mOut, '--output_type', 'TXT'], { encoding: 'utf8' });
      const pngPath = path.join(sfmDir, `sfm_model_${md}_topdown.png`);
      const info = analyzeAndRenderSfmModel(mOut, pngPath, sfmFps, anchors);
      if (info) parsedModels.push({ id: md, topdownPng: path.relative(outDir, pngPath).replace(/\\/g, '/'), ...info });
    }
    parsedModels.sort((a, b) => b.registeredStops - a.registeredStops);

    const bestModel = parsedModels[0] || null;
    if (bestModel) {
      fs.copyFileSync(path.join(outDir, bestModel.topdownPng), path.join(sfmDir, 'sfm_topdown.png'));
    }
    const totalRegStops = parsedModels.reduce((acc, m) => acc + m.registeredStops, 0);
    sfmSummary = {
      elapsedSec: +((Date.now() - tSfm0) / 1000).toFixed(1),
      totalRigStops: numRigFrames,
      totalRegisteredStops: totalRegStops,
      registrationRate: numRigFrames > 0 ? +(totalRegStops / numRigFrames).toFixed(3) : 0,
      modelCount: parsedModels.length,
      bestModel: bestModel ? {
        id: bestModel.id,
        registeredStops: bestModel.registeredStops,
        registeredImages: bestModel.registeredImages,
        points3DCount: bestModel.points3DCount,
        timeSpanSec: bestModel.timeSpanSec,
        startEndClosureRatio: bestModel.startEndClosureRatio,
        sim2WorldFit: bestModel.sim2WorldFit,
        topdownPng: 'sfm/sfm_topdown.png',
      } : null,
      models: parsedModels.map(({ trajectory, ...rest }) => rest),
    };
    fs.writeFileSync(path.join(sfmDir, 'sfm_metrics.json'), JSON.stringify({ ...sfmSummary, bestTrajectory: bestModel?.trajectory || [] }, null, 2), 'utf8');
    if (bestModel?.sim2WorldFit && Array.isArray(bestModel.trajectory) && bestModel.trajectory.length >= 2) {
      const traj = bestModel.trajectory;
      const compareShots = [];
      for (const sr of stopRecords) {
        let bestIdx = -1, bestDt = Infinity;
        for (let k = 0; k < traj.length; k++) {
          const dt = Math.abs(traj[k].tSec - sr.timeSec);
          if (dt < bestDt) { bestDt = dt; bestIdx = k; }
        }
        if (bestIdx < 0 || bestDt > 3.5 || !Number.isFinite(traj[bestIdx].worldX)) continue;
        const cur = traj[bestIdx];
        const prev = traj[Math.max(0, bestIdx - 2)];
        const next = traj[Math.min(traj.length - 1, bestIdx + 2)];
        let tx = (next.worldX ?? cur.worldX) - (prev.worldX ?? cur.worldX);
        let tz = (next.worldZ ?? cur.worldZ) - (prev.worldZ ?? cur.worldZ);
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const targetX = +(cur.worldX + tx * 14).toFixed(2);
        const targetZ = +(cur.worldZ + tz * 14).toFixed(2);
        const camOff = [+(-tx * 14).toFixed(2), 2.1, +(-tz * 14).toFixed(2)];
        const refRel = sr.views?.[0]?.file || sr.quadFile;
        compareShots.push({
          file: `pano_s${String(sr.stopIndex).padStart(2, '0')}_t${String(Math.round(sr.timeSec)).padStart(3, '0')}s.png`,
          dim: `360° #${sr.stopIndex} (${Math.round(sr.timeSec)}s)`,
          time: 'day',
          compareRef: path.join(outDir, refRel),
          st: {
            campus: campusId.split('_')[0] || 'starter-template',
            x: targetX,
            y: 0.2,
            z: targetZ,
            yaw: 0,
            viewMode: 'free',
            projection: 'persp',
            camOff,
          },
        });
      }
      if (compareShots.length > 0) {
        const cmpSpecPath = path.join(outDir, 'verify_shot_pano_compare.json');
        fs.writeFileSync(cmpSpecPath, JSON.stringify(compareShots, null, 2), 'utf8');
        sfmSummary.verifyShotCompareSpec = 'verify_shot_pano_compare.json';
        console.log(`  [Track B COMPARE SPEC] emitted ${compareShots.length} world-locked 1:1 compare shots -> ${cmpSpecPath}`);
      }
    }
    console.log(`  [Track B DONE] models=${sfmSummary.modelCount} | bestStops=${bestModel?.registeredStops || 0}/${numRigFrames} (${Math.round(((bestModel?.registeredStops || 0) / Math.max(1, numRigFrames)) * 100)}%) | totalReg=${totalRegStops}/${numRigFrames} | pts3D=${bestModel?.points3DCount || 0} | sec=${sfmSummary.elapsedSec}s`);
  }

  const manifest = {
    schema: 'campus-pano-ingest/v1',
    generatedAt: new Date().toISOString(),
    campus: campusId,
    videoPath: absVideo,
    meta,
    trackA: {
      elapsedMs: trackAMs,
      stopsCount: stopRecords.length,
      viewsPerStop: numViews,
      viewSize: [viewW, viewH],
      pitchDeg: pitch,
      hFovDeg: hFov,
      vFovDeg: vFov,
      overviewFile: 'PANO_LOOP_OVERVIEW.jpg',
      stops: stopRecords,
    },
    trackB: sfmSummary,
  };
  const manifestPath = path.join(outDir, 'pano_manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  const mdLines = [
    `# 360° Panoramic Video Ingest Index — \`${campusId}\``,
    '',
    `- **Source Video**: \`${path.basename(absVideo)}\` (${meta.width}×${meta.height}, ${meta.durationSec}s, ${meta.fps}fps, ${meta.bitrateKbps}kbps)`,
    `- **Quality Tier**: \`${meta.qualityTier}\` (${meta.pxPerDeg} px/deg, equirect 2:1 = \`${meta.isEquirect2to1}\`)`,
    `- **Loop Overview**: \`PANO_LOOP_OVERVIEW.jpg\` (${stopRecords.length} stops × ${numViews} de-warped views @ ${viewW}×${viewH}, pitch=${pitch}°)`,
  ];
  if (sfmSummary) {
    mdLines.push(`- **Track B · COLMAP 4.2 360° Rig SfM**: \`models=${sfmSummary.modelCount}\`, best continuous segment = **${sfmSummary.bestModel?.registeredStops || 0}/${sfmSummary.totalRigStops} stops** (${sfmSummary.bestModel?.points3DCount || 0} 3D pts), total registered = **${sfmSummary.totalRegisteredStops}/${sfmSummary.totalRigStops}** (${Math.round(sfmSummary.registrationRate * 100)}%), top-down plot = \`sfm/sfm_topdown.png\``);
  }
  mdLines.push('', '| Stop | Time | 4-Way Quad | Individual Views (for `--compare-ref`) |', '|---|---|---|---|');
  for (const s of stopRecords) {
    const vList = s.views.map((v) => `\`${v.view}\``).join(' · ');
    mdLines.push(`| #${String(s.stopIndex).padStart(2, '0')} | ${s.timeSec}s | \`${s.quadFile}\` | ${vList} |`);
  }
  fs.writeFileSync(path.join(outDir, 'PANO_AUDIT_INDEX.md'), mdLines.join('\n') + '\n', 'utf8');

  console.log(`PANO_INGEST_DONE | out=${outDir} | manifest=${manifestPath}`);
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntry) {
  main().catch((err) => {
    console.error('PANO_INGEST_FATAL:', err?.message || err);
    process.exit(1);
  });
}
