#!/usr/bin/env node
/**
 * 2D Planar-Partition Site Compiler CLI (site_compiler_cli.mjs · Workflow v4.0)
 *
 * Compiles a layered SVG or `site-plan/v1` JSON into:
 *   1) Strict mutually-exclusive 2D planar partition (zero gaps, zero slivers, zero Z-fighting)
 *   2) Watertight marching-squares auto-curb contours along all asphalt/non-asphalt boundaries
 *   3) Euclidean distance-field prop constraint validation (blocks bollards on asphalt, bikes clipping hedges, trees crowding curbs)
 *   4) <0.2s zero-dependency 50% translucent 2D basemap overlay (`--overlay=<basemap.png|jpg>`) + quantitative alignment score (`--min-align`)
 *   5) Optional normalized `site-plan/v1` JSON (`--out-plan`) & zero-fetch browser ES module (`--emit-js`)
 *
 * Usage:
 *   node packages/workflow-tools/src/site_compiler_cli.mjs --svg=site.svg [--overlay=basemap.png] [--out-overlay=overlay.png] [--preview=preview.png] [--emit-js=site-plan.js] [--cell=0.25] [--min-align=0.70] [--format=text|json]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import {
  SITE_CLASS,
  parseSvgToSitePlan,
  rasterizeSitePlan,
  extractSiteSeamHotspots,
} from '../../world-kits/src/campus-site-compiler.js';
import { REPO_ROOT, launchHeadlessChrome } from './_env.mjs';

function sha256File(fp) {
  return crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) opts[a.slice(2, eq)] = a.slice(eq + 1);
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) opts[a.slice(2)] = argv[++i];
    else opts[a.slice(2)] = true;
  }
  return opts;
}

// =========================================================================
// Pure-Node Zero-Dependency PNG Encoder & Decoder (Color Types 0/2/3/4/6)
// =========================================================================

function writePngRGBA(outPath, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function readPngRGBA(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf[0] !== 137 || buf[1] !== 80 || buf[2] !== 78 || buf[3] !== 71) {
    throw new Error(`NOT_A_PNG: ${filePath}`);
  }
  let pos = 8;
  let w = 0, h = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let palette = null;
  let trns = null;
  const idats = [];
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (!w || !h || bitDepth !== 8 || interlace !== 0) {
    throw new Error(`UNSUPPORTED_PNG_FORMAT: ${w}x${h} depth=${bitDepth} color=${colorType} interlace=${interlace}`);
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const stride = w * channels;
  const inflated = zlib.inflateSync(Buffer.concat(idats));
  const recon = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = inflated[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const rawByte = inflated[srcOff + x];
      const left = x >= channels ? recon[dstOff + x - channels] : 0;
      const up = y > 0 ? recon[dstOff - stride + x] : 0;
      const upLeft = (y > 0 && x >= channels) ? recon[dstOff - stride + x - channels] : 0;
      let val = rawByte;
      if (f === 1) val = (rawByte + left) & 0xff;
      else if (f === 2) val = (rawByte + up) & 0xff;
      else if (f === 3) val = (rawByte + ((left + up) >> 1)) & 0xff;
      else if (f === 4) val = (rawByte + paethPredictor(left, up, upLeft)) & 0xff;
      recon[dstOff + x] = val;
    }
  }
  const rgba = new Uint8Array(w * h * 4);
  if (colorType === 6) {
    rgba.set(recon);
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < w * h; i++, j += 3) {
      const o = i * 4;
      rgba[o] = recon[j]; rgba[o + 1] = recon[j + 1]; rgba[o + 2] = recon[j + 2]; rgba[o + 3] = 255;
    }
  } else if (colorType === 0) {
    for (let i = 0; i < w * h; i++) {
      const v = recon[i], o = i * 4;
      rgba[o] = v; rgba[o + 1] = v; rgba[o + 2] = v; rgba[o + 3] = 255;
    }
  } else if (colorType === 4) {
    for (let i = 0, j = 0; i < w * h; i++, j += 2) {
      const v = recon[j], o = i * 4;
      rgba[o] = v; rgba[o + 1] = v; rgba[o + 2] = v; rgba[o + 3] = recon[j + 1];
    }
  } else if (colorType === 3 && palette) {
    for (let i = 0; i < w * h; i++) {
      const idx = recon[i], o = i * 4;
      rgba[o] = palette[idx * 3] || 0;
      rgba[o + 1] = palette[idx * 3 + 1] || 0;
      rgba[o + 2] = palette[idx * 3 + 2] || 0;
      rgba[o + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
    }
  } else {
    throw new Error(`UNSUPPORTED_PNG_COLOR_TYPE: ${colorType}`);
  }
  return { w, h, rgba };
}

async function loadBasemapRGBA(filePath, targetW, targetH) {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 8 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return readPngRGBA(filePath);
  }
  // Automatic cross-format fallback (JPEG/WebP/BMP) via headless Chrome canvas when available
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.webp' ? 'image/webp' : ext === '.bmp' ? 'image/bmp' : 'image/jpeg';
  const dataUri = `data:${mime};base64,${buf.toString('base64')}`;
  const chrome = await launchHeadlessChrome(Math.min(1600, Math.max(256, targetW)), Math.min(1600, Math.max(256, targetH)), 'site_overlay_decode');
  try {
    const out = await chrome.ev(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(dataUri)};
      await img.decode();
      const w = ${targetW}, h = ${targetH};
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      let bin = '';
      for (let i = 0; i < data.length; i += 4096) {
        bin += String.fromCharCode(...data.subarray(i, Math.min(data.length, i + 4096)));
      }
      return { w, h, b64: btoa(bin) };
    })()`);
    return { w: out.w, h: out.h, rgba: new Uint8Array(Buffer.from(out.b64, 'base64')) };
  } finally {
    await chrome.close();
  }
}

// =========================================================================
// Drawing & 2D Basemap Overlay Compositor + Quantitative Alignment Metrics
// =========================================================================

function drawVectorOverlays(vis, compiled, autoCurbs, { drawGrid = false } = {}) {
  const { gw, gh, bounds, cell } = compiled;
  const drawDot = (wx, wz, r, col) => {
    const gx0 = Math.floor((wx - bounds.minX) / cell);
    const gz0 = Math.floor((wz - bounds.minZ) / cell);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const gx = gx0 + dx;
        const gz = gz0 + dz;
        if (gx < 0 || gx >= gw || gz < 0 || gz >= gh) continue;
        const o = (gz * gw + gx) * 4;
        vis[o] = col[0]; vis[o + 1] = col[1]; vis[o + 2] = col[2]; vis[o + 3] = 255;
      }
    }
  };
  if (drawGrid) {
    const stepM = 10;
    const xStart = Math.ceil(bounds.minX / stepM) * stepM;
    const zStart = Math.ceil(bounds.minZ / stepM) * stepM;
    for (let x = xStart; x <= bounds.maxX; x += stepM) {
      const gx = Math.floor((x - bounds.minX) / cell);
      if (gx < 0 || gx >= gw) continue;
      for (let gz = 0; gz < gh; gz += 2) {
        const o = (gz * gw + gx) * 4;
        vis[o] = Math.min(255, vis[o] + 28);
        vis[o + 1] = Math.min(255, vis[o + 1] + 28);
        vis[o + 2] = Math.min(255, vis[o + 2] + 28);
      }
    }
    for (let z = zStart; z <= bounds.maxZ; z += stepM) {
      const gz = Math.floor((z - bounds.minZ) / cell);
      if (gz < 0 || gz >= gh) continue;
      for (let gx = 0; gx < gw; gx += 2) {
        const o = (gz * gw + gx) * 4;
        vis[o] = Math.min(255, vis[o] + 28);
        vis[o + 1] = Math.min(255, vis[o + 1] + 28);
        vis[o + 2] = Math.min(255, vis[o + 2] + 28);
      }
    }
  }
  for (const ch of autoCurbs) {
    for (let i = 0; i < ch.pts.length - 1; i++) {
      const a = ch.pts[i];
      const b = ch.pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell * 0.5)));
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        drawDot(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 1, [40, 230, 255]);
      }
    }
  }
  for (const pr of compiled.propResults) {
    drawDot(pr.x, pr.z, 4, pr.ok ? [40, 235, 90] : [255, 45, 45]);
  }
}

function classifyBasemapPixel(r, g, b) {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
  // Water: cool blue/teal dominant
  if (b > r + 14 && b >= g - 12 && lum < 215) return 'water';
  // Lawn/vegetation: green dominant over red & blue
  if (g > r + 10 && g > b + 12) return 'lawn';
  // Asphalt/road: dark neutral grey/charcoal
  if (lum < 118 && sat < 0.28) return 'asphalt';
  // Plaza/sidewalk/hardscape: bright neutral/warm stone or terracotta brick
  return 'hardscape';
}

function siteClassBucket(cls) {
  if (cls === SITE_CLASS.WATER) return 'water';
  if (cls === SITE_CLASS.LAWN || cls === SITE_CLASS.HEDGE) return 'lawn';
  if (cls === SITE_CLASS.ASPHALT || cls === SITE_CLASS.PARKING || cls === SITE_CLASS.MARKING_WHITE || cls === SITE_CLASS.MARKING_YELLOW) return 'asphalt';
  if (cls === SITE_CLASS.SIDEWALK || cls === SITE_CLASS.PLAZA || cls === SITE_CLASS.PLAZA_BRICK || cls === SITE_CLASS.BUILDING_PAD) return 'hardscape';
  return 'void';
}

function compositeOverlayAndScore(compiled, autoCurbs, basemap, { overlayBounds = null, alpha = 0.52 } = {}) {
  const { gw, gh, bounds, cell, grid, rgba } = compiled;
  const ob = overlayBounds || bounds;
  const obW = Math.max(1e-6, ob.maxX - ob.minX);
  const obD = Math.max(1e-6, ob.maxZ - ob.minZ);
  const out = new Uint8Array(gw * gh * 4);
  const a = Math.max(0.1, Math.min(0.9, alpha));
  const invA = 1 - a;

  let compared = 0;
  let matched = 0;
  let rgbDeltaSum = 0;
  const byBucket = {
    asphalt: { total: 0, match: 0, union: 0 },
    lawn: { total: 0, match: 0, union: 0 },
    water: { total: 0, match: 0, union: 0 },
    hardscape: { total: 0, match: 0, union: 0 },
  };
  // v4.1 Anti-dilution sub-gate: outdoor walkways & plazas (SIDEWALK | PLAZA | PLAZA_BRICK) excluding BUILDING_PAD!
  // Prevents macro lawn/water coverage (>75%) from masking invented/drifted park paths and fake roundabouts.
  let outdoorHardInter = 0;
  let outdoorHardUnion = 0;
  let outdoorHardSvgPx = 0;
  let outdoorHardBasePx = 0;

  for (let gz = 0; gz < gh; gz++) {
    const wz = bounds.minZ + (gz + 0.5) * cell;
    const v = (wz - ob.minZ) / obD;
    const by = Math.max(0, Math.min(basemap.h - 1, Math.floor(v * basemap.h)));
    const inZ = v >= 0 && v <= 1;
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      const wx = bounds.minX + (gx + 0.5) * cell;
      const u = (wx - ob.minX) / obW;
      const bx = Math.max(0, Math.min(basemap.w - 1, Math.floor(u * basemap.w)));
      const bo = (by * basemap.w + bx) * 4;
      const br = basemap.rgba[bo], bg = basemap.rgba[bo + 1], bb = basemap.rgba[bo + 2];
      const o = (row + gx) * 4;
      const sr = rgba[o], sg = rgba[o + 1], sb = rgba[o + 2], sa = rgba[o + 3];

      if (inZ && u >= 0 && u <= 1) {
        if (sa === 0) {
          out[o] = br; out[o + 1] = bg; out[o + 2] = bb; out[o + 3] = 255;
        } else {
          out[o] = Math.round(br * invA + sr * a);
          out[o + 1] = Math.round(bg * invA + sg * a);
          out[o + 2] = Math.round(bb * invA + sb * a);
          out[o + 3] = 255;
        }
        const cls = grid[row + gx];
        const expected = siteClassBucket(cls);
        if (expected !== 'void') {
          const observed = classifyBasemapPixel(br, bg, bb);
          compared++;
          rgbDeltaSum += (Math.abs(br - sr) + Math.abs(bg - sg) + Math.abs(bb - sb)) / 3;
          byBucket[expected].total++;
          byBucket[expected].union++;
          if (observed === expected) {
            matched++;
            byBucket[expected].match++;
          } else if (byBucket[observed]) {
            byBucket[observed].union++;
          }

          // Strict outdoor hardscape IoU (exclude building footprints so park paths & plazas cannot hide behind buildings/lawns)
          if (cls !== SITE_CLASS.BUILDING_PAD) {
            const svgIsOutHard = cls === SITE_CLASS.SIDEWALK || cls === SITE_CLASS.PLAZA || cls === SITE_CLASS.PLAZA_BRICK;
            const baseIsOutHard = observed === 'hardscape';
            if (svgIsOutHard) outdoorHardSvgPx++;
            if (baseIsOutHard) outdoorHardBasePx++;
            if (svgIsOutHard && baseIsOutHard) {
              outdoorHardInter++;
              outdoorHardUnion++;
            } else if (svgIsOutHard || baseIsOutHard) {
              outdoorHardUnion++;
              // Highlight hardscape mismatch directly on 2D overlay (red = invented SVG walkway/plaza; blue = missed basemap hardscape)
              if (svgIsOutHard) {
                out[o] = Math.min(255, Math.round(out[o] * 0.55 + 235 * 0.45));
                out[o + 1] = Math.round(out[o + 1] * 0.55 + 45 * 0.45);
                out[o + 2] = Math.round(out[o + 2] * 0.55 + 45 * 0.45);
              } else {
                out[o] = Math.round(out[o] * 0.55 + 45 * 0.45);
                out[o + 1] = Math.round(out[o + 1] * 0.55 + 115 * 0.45);
                out[o + 2] = Math.min(255, Math.round(out[o + 2] * 0.55 + 245 * 0.45));
              }
            }
          }
        }
      } else {
        out[o] = sr; out[o + 1] = sg; out[o + 2] = sb; out[o + 3] = 255;
      }
    }
  }

  drawVectorOverlays(out, compiled, autoCurbs, { drawGrid: true });

  const perClass = {};
  const perClassIoU = {};
  for (const [k, st] of Object.entries(byBucket)) {
    if (st.total > 0) perClass[k] = +(st.match / st.total).toFixed(4);
    if (st.union > 0) perClassIoU[k] = +(st.match / st.union).toFixed(4);
  }
  const outdoorHardscapeIoU = outdoorHardUnion > 0 ? +(outdoorHardInter / outdoorHardUnion).toFixed(4) : 1.0;
  return {
    rgba: out,
    metrics: {
      basemapSize: `${basemap.w}x${basemap.h}`,
      overlayAlpha: +a.toFixed(2),
      comparedPixels: compared,
      matchRatio: compared > 0 ? +(matched / compared).toFixed(4) : 0,
      meanAbsRgbDelta: compared > 0 ? +(rgbDeltaSum / compared).toFixed(1) : 0,
      perClassMatch: perClass,
      perClassIoU,
      outdoorHardscapeIoU,
      outdoorHardscapePixels: { svg: outdoorHardSvgPx, basemap: outdoorHardBasePx, intersection: outdoorHardInter, union: outdoorHardUnion },
    },
  };
}

function parseOverlayBounds(str) {
  if (!str) return null;
  const nums = String(str).split(',').map((s) => Number(s.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) {
    throw new Error(`INVALID_OVERLAY_BOUNDS (expected minX,minZ,maxX,maxZ): ${str}`);
  }
  return { minX: Math.min(nums[0], nums[2]), minZ: Math.min(nums[1], nums[3]), maxX: Math.max(nums[0], nums[2]), maxZ: Math.max(nums[1], nums[3]) };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const jsonMode = String(opts.format || 'text').toLowerCase() === 'json';
  const t0 = Date.now();

  if (!opts.svg && !opts.plan) {
    console.error('Usage: site_compiler_cli.mjs --svg=<file.svg> | --plan=<site.json> [--overlay=<basemap.png|jpg>] [--out-overlay=<overlay.png>] [--overlay-alpha=0.52] [--overlay-bounds=minX,minZ,maxX,maxZ] [--min-align=0.70] [--min-hardscape-iou=0.65] [--out-plan=<out.json>] [--emit-js=<out.js>] [--preview=<out.png>] [--cell=0.25] [--format=text|json]');
    process.exit(1);
  }

  let plan;
  if (opts.svg) {
    const svgPath = path.resolve(String(opts.svg));
    if (!fs.existsSync(svgPath)) {
      console.error(`SITE_SVG_NOT_FOUND: ${svgPath}`);
      process.exit(1);
    }
    const svgText = fs.readFileSync(svgPath, 'utf8');
    plan = parseSvgToSitePlan(svgText, {
      id: opts.id || path.basename(svgPath, path.extname(svgPath)),
      cellSize: opts.cell ? Number(opts.cell) : 0.25,
    });
  } else {
    const planPath = path.resolve(String(opts.plan));
    if (!fs.existsSync(planPath)) {
      console.error(`SITE_PLAN_NOT_FOUND: ${planPath}`);
      process.exit(1);
    }
    plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
    if (opts.cell) plan.cellSize = Number(opts.cell);
  }

  if (opts['out-plan']) {
    const outPlanPath = path.resolve(String(opts['out-plan']));
    fs.mkdirSync(path.dirname(outPlanPath), { recursive: true });
    fs.writeFileSync(outPlanPath, JSON.stringify(plan, null, 2) + '\n', 'utf8');
  }

  if (opts['emit-js']) {
    const outJsPath = path.resolve(String(opts['emit-js']));
    const exportName = String(opts['export-name'] || 'SITE_PLAN').replace(/[^A-Za-z0-9_$]/g, '');
    const srcLabel = opts.svg ? path.basename(String(opts.svg)) : path.basename(String(opts.plan));
    fs.mkdirSync(path.dirname(outJsPath), { recursive: true });
    fs.writeFileSync(
      outJsPath,
      `// Auto-generated from ${srcLabel} via campus_cli compile-site (site-plan/v1)\n// Do not hand-edit coordinates here — edit ${srcLabel} and re-run compile-site!\nexport const ${exportName} = ${JSON.stringify(plan, null, 2)};\n`,
      'utf8'
    );
  }

  const compiled = rasterizeSitePlan(plan);
  const autoCurbs = compiled.autoCurbs || [];
  const seamHotspots = extractSiteSeamHotspots(compiled, 6);

  let previewSaved = null;
  if (opts.preview) {
    previewSaved = path.resolve(String(opts.preview));
    const vis = new Uint8Array(compiled.rgba);
    drawVectorOverlays(vis, compiled, autoCurbs, { drawGrid: false });
    writePngRGBA(previewSaved, compiled.gw, compiled.gh, vis);
  }

  let overlaySaved = null;
  let overlayMetrics = null;
  let alignOk = true;
  let hardscapeIoUOk = true;
  let overlayLockSaved = null;
  const minAlignVal = opts['min-align'] !== undefined ? Number(opts['min-align']) : 0.70;
  const minHardscapeVal = opts['min-hardscape-iou'] !== undefined ? Number(opts['min-hardscape-iou']) : 0.65;

  if (opts.overlay) {
    const ovPath = path.resolve(String(opts.overlay));
    if (!fs.existsSync(ovPath)) {
      console.error(`SITE_OVERLAY_BASEMAP_NOT_FOUND: ${ovPath}`);
      process.exit(1);
    }
    if (/minimap-base\.(jpg|jpeg|png)$/i.test(path.basename(ovPath))) {
      console.error(`FAKE_BASEMAP_REJECTED: Cannot use self-generated minimap "${path.basename(ovPath)}" as ground-truth basemap!`);
      process.exit(1);
    }
    const alpha = opts['overlay-alpha'] ? Number(opts['overlay-alpha']) : 0.52;
    const ovBounds = parseOverlayBounds(opts['overlay-bounds']);
    const basemap = await loadBasemapRGBA(ovPath, compiled.gw, compiled.gh);
    const comp = compositeOverlayAndScore(compiled, autoCurbs, basemap, { overlayBounds: ovBounds, alpha });
    overlayMetrics = comp.metrics;
    const defaultOverlayPath = previewSaved
      ? previewSaved.replace(/\.png$/i, '_overlay.png')
      : path.resolve(`${plan.id || 'site'}_overlay.png`);
    overlaySaved = path.resolve(String(opts['out-overlay'] || defaultOverlayPath));
    writePngRGBA(overlaySaved, compiled.gw, compiled.gh, comp.rgba);
    if (Number.isFinite(minAlignVal) && overlayMetrics.matchRatio < minAlignVal) {
      alignOk = false;
    }
    if (Number.isFinite(minHardscapeVal) && overlayMetrics.outdoorHardscapeIoU < minHardscapeVal) {
      hardscapeIoUOk = false;
    }

    // Write deterministic sha256 overlay lock (read & enforced by `campus_cli fast-gate`)
    const srcAbs = opts.svg ? path.resolve(String(opts.svg)) : path.resolve(String(opts.plan));
    const autoLockPath = path.basename(path.dirname(srcAbs)) === 'specs'
      ? path.join(path.dirname(srcAbs), 'site_overlay_lock.json')
      : null;
    const lockOut = opts['no-lock'] ? null : (opts['write-lock'] ? path.resolve(String(opts['write-lock'])) : autoLockPath);
    if (lockOut) {
      const lockPass = compiled.propViolations.length === 0 && alignOk && hardscapeIoUOk;
      const lockObj = {
        schemaVersion: 'site-overlay-lock/v1',
        updatedAt: new Date().toISOString(),
        id: plan.id || 'unnamed_site',
        sourceFile: path.relative(REPO_ROOT, srcAbs).replace(/\\/g, '/'),
        sourceSha256: sha256File(srcAbs),
        basemapFile: path.relative(REPO_ROOT, ovPath).replace(/\\/g, '/'),
        basemapSha256: sha256File(ovPath),
        bounds: compiled.bounds,
        matchRatio: overlayMetrics.matchRatio,
        outdoorHardscapeIoU: overlayMetrics.outdoorHardscapeIoU,
        minAlign: minAlignVal,
        minHardscapeIoU: minHardscapeVal,
        autoCurbLoops: autoCurbs.length,
        propViolations: compiled.propViolations.length,
        seamHotspots,
        pass: lockPass,
      };
      fs.mkdirSync(path.dirname(lockOut), { recursive: true });
      fs.writeFileSync(lockOut, JSON.stringify(lockObj, null, 2) + '\n', 'utf8');
      overlayLockSaved = lockOut;
    }
  }

  const ms = Date.now() - t0;
  const ok = compiled.propViolations.length === 0 && alignOk && hardscapeIoUOk;
  const gateFailures = [];
  if (!alignOk) gateFailures.push('OVERLAY_ALIGNMENT_LOW');
  if (!hardscapeIoUOk) gateFailures.push('OVERLAY_HARDSCAPE_IOU_LOW');
  const payload = {
    command: 'compile-site',
    id: plan.id || 'unnamed_site',
    schemaVersion: plan.schema || plan.schemaVersion || 'site-plan/v1',
    ms,
    grid: { width: compiled.gw, height: compiled.gh, cellSize: compiled.cell },
    bounds: compiled.bounds,
    layersCount: (plan.layers || []).length,
    autoCurbLoops: autoCurbs.length,
    seamHotspots,
    propsChecked: compiled.propResults.length,
    violations: compiled.propViolations,
    gateFailures,
    preview: previewSaved,
    overlay: overlaySaved,
    overlayLock: overlayLockSaved,
    overlayMetrics,
    result: ok ? 'PASS' : 'FAIL',
  };

  if (jsonMode) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`SITE_COMPILE | id=${payload.id} ms=${ms} grid=${compiled.gw}x${compiled.gh} layers=${payload.layersCount} autoCurbLoops=${autoCurbs.length} seamHotspots=${seamHotspots.length} props=${payload.propsChecked} violations=${compiled.propViolations.length}`);
    for (const v of compiled.propViolations) {
      console.error(`  ❌ [${v.reason}] prop=${v.id} (${v.kind}) at (${v.x}, ${v.z})`);
    }
    if (overlayMetrics) {
      const pct = (overlayMetrics.matchRatio * 100).toFixed(1);
      const hPct = (overlayMetrics.outdoorHardscapeIoU * 100).toFixed(1);
      console.log(`SITE_OVERLAY | basemap=${overlayMetrics.basemapSize} alpha=${overlayMetrics.overlayAlpha} match=${pct}% outdoorHardscapeIoU=${hPct}% rgbDelta=${overlayMetrics.meanAbsRgbDelta} perClass=${JSON.stringify(overlayMetrics.perClassMatch)}`);
      if (!alignOk) {
        console.error(`  ❌ [OVERLAY_ALIGNMENT_LOW] matchRatio=${overlayMetrics.matchRatio} < minAlign=${minAlignVal}`);
      }
      if (!hardscapeIoUOk) {
        console.error(`  ❌ [OVERLAY_HARDSCAPE_IOU_LOW] outdoorHardscapeIoU=${overlayMetrics.outdoorHardscapeIoU} < minHardscapeIoU=${minHardscapeVal}`);
      }
    }
    if (previewSaved) console.log(`SAVED_SITE_PREVIEW: ${previewSaved}`);
    if (overlaySaved) console.log(`SAVED_SITE_OVERLAY: ${overlaySaved}`);
    if (overlayLockSaved) console.log(`SAVED_OVERLAY_LOCK: ${overlayLockSaved}`);
    console.log(`SITE_COMPILE_RESULT: ${ok ? 'PASS' : 'FAIL'}`);
  }

  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error('SITE_COMPILER_ERROR:', err?.message || err);
  process.exit(1);
});
