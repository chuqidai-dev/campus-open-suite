/**
 * 第 1 道工序 · 开源 3D 校园/地图工具包「全量素材扫描、自适应语义区块网格打分与平面底图评估图生成器」
 *
 * 跨平台零硬编码路径，支持 5 种工作模式：
 *   1) 全量扫描 + 自动打标 + 语义区块打分 + 生成 asset_manifest.json / ASSET_AUDIT_REPORT.md / ASSET_READINESS_GRID.svg(.png)：
 *      node tools/audit_assets.mjs --map=baimahu --src="<原始素材目录>" [--out="<输出目录>"] [--zones-layout="<zones_layout.json>"] [--base-map="<平面图/卫星图>"] [--extract-frames]
 *   2) 一键生成可编辑的语义区块布局模板 zones_layout.json（结合已扫出分区）：
 *      node tools/audit_assets.mjs --map=baimahu --src="<原始素材目录>" --out="<输出目录>" --init-layout
 *   3) AI 看图复核后回写人工/视觉精准标签、归属区块、子网格方位与核实状态（持久化并实时刷新评估图）：
 *      node tools/audit_assets.mjs --manifest="<manifest.json>" --tag="<ID或文件名>" --type=photo --zones="报告厅" --tags="body:corner_2face,env:road_material_struct" --subzones="corner:SE,env:S" --status=verified --note="东南转角清拍"
 *   4) 安全隔离错图/杂图（永不删除用户原件！仅移入 <src>/_excluded/<reason>/ 并记录溯源）：
 *      node tools/audit_assets.mjs --manifest="<manifest.json>" --quarantine="<ID或文件名>" --reason="wrong_site" --note="非本校建筑"
 *   5) 施工期按区块/层级/子网格/类型秒查已核实可用素材路径与工作流套用法：
 *      node tools/audit_assets.mjs --manifest="<manifest.json>" --query [--zone="<区块名>"] [--layer=macro|body|surroundings] [--subzone="body:S"] [--type=photo] [--verified-only]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ASSET_TYPES,
  LAYER_TAGS,
  VALID_STATUSES,
  inferZoneArchetype,
  classifyAssetHeuristics,
  inferSubZonesFromText,
  syncAssetDualTracks,
  evaluateAssetValue,
  scoreZoneStandard,
  summarizeSemanticMesh,
  renderAuditMarkdown,
} from './asset_taxonomy.mjs';
import { renderReadinessGridFiles } from './render_asset_grid.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);

// ==================================================
// 纯 JS 零依赖读取主流图片二进制头宽高（PNG / JPEG / WebP / BMP）
// ==================================================
function readImageDimensions(filePath, ext) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(65536);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (bytesRead < 24) return { width: 0, height: 0 };

    if (ext === '.png' || (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (ext === '.bmp' || (buf[0] === 0x42 && buf[1] === 0x4d)) {
      return { width: Math.abs(buf.readInt32LE(18)), height: Math.abs(buf.readInt32LE(22)) };
    }
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && bytesRead >= 30) {
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      }
      if (chunk === 'VP8 ' && bytesRead >= 30) {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
      if (chunk === 'VP8L' && bytesRead >= 25) {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 9 < bytesRead) {
        if (buf[off] !== 0xff) { off++; continue; }
        let marker = buf[off + 1];
        while (marker === 0xff && off + 2 < bytesRead) { off++; marker = buf[off + 1]; }
        if (marker === 0xd9 || marker === 0xda) break;
        const segLen = buf.readUInt16BE(off + 2);
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
        }
        if (segLen < 2) break;
        off += 2 + segLen;
      }
    }
  } catch {}
  return { width: 0, height: 0 };
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const chunk = Buffer.alloc(65536);
  try {
    let n = 0;
    while ((n = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      hash.update(chunk.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex').slice(0, 16);
}

let _ffmpegPathCached = undefined;
async function resolveFfmpegBin() {
  if (_ffmpegPathCached !== undefined) return _ffmpegPathCached;
  try {
    const mod = await import('ffmpeg-static');
    const p = mod.default || mod;
    if (typeof p === 'string' && fs.existsSync(p)) {
      _ffmpegPathCached = p;
      return p;
    }
  } catch {}
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    _ffmpegPathCached = 'ffmpeg';
    return 'ffmpeg';
  } catch {}
  _ffmpegPathCached = null;
  return null;
}

function probeVideoMeta(ffmpegBin, filePath) {
  if (!ffmpegBin) return { width: 0, height: 0, durationSec: 0 };
  try {
    execFileSync(ffmpegBin, ['-hide_banner', '-i', filePath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    const txt = String(err.stderr || '');
    const durM = txt.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    const durationSec = durM ? (parseInt(durM[1], 10) * 3600 + parseInt(durM[2], 10) * 60 + parseFloat(durM[3])) : 0;
    const resM = txt.match(/Video:[\s\S]*?,\s*(\d{3,4})x(\d{3,4})/);
    return {
      width: resM ? parseInt(resM[1], 10) : 0,
      height: resM ? parseInt(resM[2], 10) : 0,
      durationSec,
    };
  }
  return { width: 0, height: 0, durationSec: 0 };
}

function extractVideoKeyframes(ffmpegBin, filePath, outFramesDir, maxFrames = 8) {
  if (!ffmpegBin) return [];
  fs.mkdirSync(outFramesDir, { recursive: true });
  const meta = probeVideoMeta(ffmpegBin, filePath);
  const dur = meta.durationSec || 20;
  const interval = Math.max(1.5, dur / Math.min(maxFrames, Math.max(3, Math.ceil(dur / 3))));
  const pattern = path.join(outFramesDir, 'frame_%02d.jpg');
  try {
    execFileSync(
      ffmpegBin,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', filePath, '-vf', `fps=1/${interval.toFixed(2)},scale='min(1600,iw)':-2`, '-frames:v', String(maxFrames), '-q:v', '3', pattern],
      { stdio: 'ignore' }
    );
    return fs.readdirSync(outFramesDir)
      .filter((f) => f.endsWith('.jpg'))
      .sort()
      .map((f) => path.join(outFramesDir, f));
  } catch {
    return [];
  }
}

function walkMediaFiles(rootDir, baseDir = rootDir, out = []) {
  for (const ent of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'video_keyframes' || ent.name === '_audit' || ent.name.startsWith('.')) continue;
      walkMediaFiles(rootDir, full, out);
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext)) {
        out.push({ full, rel: path.relative(rootDir, full).replace(/\\/g, '/'), ext });
      }
    }
  }
  return out;
}

function loadZonesLayout(layoutPath) {
  if (!layoutPath || !fs.existsSync(layoutPath)) return null;
  const raw = JSON.parse(fs.readFileSync(layoutPath, 'utf8'));
  return {
    baseMap: raw.baseMap || null,
    zones: Array.isArray(raw.zones) ? raw.zones : [],
  };
}

function applyLayoutZoneMatching(assets, layout) {
  if (!layout || !layout.zones.length) return;
  for (const a of assets) {
    if (a.manualOverride) continue;
    if (a.type === 'satellite' || a.type === 'design_plan') continue;
    const matched = [];
    for (const z of layout.zones) {
      if (!Array.isArray(z.matchPatterns) || !z.matchPatterns.length) continue;
      const hit = z.matchPatterns.some((pat) => {
        try { return new RegExp(pat, 'i').test(a.relPath); } catch { return a.relPath.toLowerCase().includes(String(pat).toLowerCase()); }
      });
      if (hit) matched.push(z.name || z.id);
    }
    if (matched.length) a.zones = [...new Set(matched)];
  }
}

function rebuildForecastsAndSave(manifest, manifestPath, reportPath, { layout = null, baseMapPath = null } = {}) {
  const outDir = path.dirname(manifestPath);
  for (const a of manifest.assets) {
    a.evaluation = evaluateAssetValue(a);
  }

  const macroAssets = manifest.assets.filter((a) =>
    (a.zones || []).includes('_GLOBAL_MACRO') || a.type === 'satellite' || a.type === 'design_plan'
  );
  // 若提供了正射底图/规划平面图 --base-map，但源目录里尚未放进卫星图文件，则作为外部正射底图参考参与宏观校验
  const resolvedBase = baseMapPath || layout?.baseMap || manifest.baseMapPath || null;
  const effectiveMacro = [...macroAssets];
  const hasSatOrPlanInAssets = effectiveMacro.some((a) => a.type === 'satellite' || a.type === 'design_plan');
  if (!hasSatOrPlanInAssets && resolvedBase && fs.existsSync(resolvedBase)) {
    effectiveMacro.push({
      id: '_EXT_BASEMAP',
      relPath: path.basename(resolvedBase),
      type: 'satellite',
      status: 'verified',
      zones: ['_GLOBAL_MACRO'],
      tags: ['macro:satellite'],
      subzones: ['env:contour'],
    });
  }

  const zoneMap = new Map();
  for (const a of manifest.assets) {
    if (['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status)) continue;
    for (const z of (a.zones || ['_UNASSIGNED'])) {
      if (z === '_GLOBAL_MACRO') continue;
      if (!zoneMap.has(z)) zoneMap.set(z, []);
      zoneMap.get(z).push(a);
    }
  }

  const forecasts = [];
  const handledZoneNames = new Set();

  // 1) 优先按 zones_layout.json 定义的所有语义区块评分（即便某区块目前 0 张照片也会醒目标红，防遗漏盲区！）
  const layoutZones = (layout && layout.zones) ? layout.zones : (manifest.zonesLayout || []);
  for (const zSpec of layoutZones) {
    const zName = zSpec.name || zSpec.id;
    handledZoneNames.add(zName);
    const list = zoneMap.get(zName) || zoneMap.get(zSpec.id) || [];
    forecasts.push(scoreZoneStandard(zSpec, list, effectiveMacro));
  }

  // 2) 追加素材目录中自动发现、尚未写入 zones_layout 的其余分区
  for (const [z, list] of [...zoneMap.entries()].sort((a, b) => b[1].length - a[1].length)) {
    if (handledZoneNames.has(z)) continue;
    forecasts.push(scoreZoneStandard(z, list, effectiveMacro));
  }

  const hasSat = effectiveMacro.some((a) => a.type === 'satellite' || (a.tags || []).includes('macro:satellite'));
  const semanticMesh = summarizeSemanticMesh(forecasts, hasSat);

  manifest.zonesLayout = layoutZones;
  manifest.baseMapPath = resolvedBase;
  manifest.zoneForecasts = forecasts;
  manifest.semanticMesh = semanticMesh;
  manifest.generatedAt = new Date().toISOString();
  manifest.manifestPath = manifestPath;

  // 生成平面图底图语义网格视觉评估图（SVG + PNG）
  const gridOutputs = renderReadinessGridFiles(manifest, outDir, { baseMapPath: resolvedBase });
  manifest.readinessGridOutputs = gridOutputs;

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  const md = renderAuditMarkdown(manifest);
  fs.writeFileSync(reportPath, md, 'utf8');
  return { manifestPath, reportPath, forecasts, semanticMesh, gridOutputs };
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) args[a.slice(2, eq)] = a.slice(eq + 1);
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[a.slice(2)] = argv[++i];
    else args[a.slice(2)] = true;
  }
  return args;
}

function findAssetInManifest(manifest, key) {
  const k = String(key || '').trim();
  const normK = k.replace(/\\/g, '/').toLowerCase();
  return manifest.assets.find((a) =>
    a.id.toLowerCase() === normK ||
    a.relPath.toLowerCase() === normK ||
    path.basename(a.relPath).toLowerCase() === normK
  );
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  // === 模式 5：施工期按区块/层级/子网格快速取图 ===
  if (args.query) {
    const manifestPath = path.resolve(String(args.manifest || ''));
    if (!fs.existsSync(manifestPath)) {
      console.error('MANIFEST_NOT_FOUND:', manifestPath);
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const zoneFilter = args.zone ? String(args.zone).toLowerCase() : '';
    const layerFilter = args.layer ? String(args.layer).toLowerCase() : '';
    const trackFilter = args.track ? String(args.track).toLowerCase() : '';
    const subzoneFilter = args.subzone ? String(args.subzone).toLowerCase() : '';
    const typeFilter = args.type ? String(args.type).toLowerCase() : '';
    const verifiedOnly = !!args['verified-only'];

    const hits = manifest.assets.filter((a) => {
      if (['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status)) return false;
      if (verifiedOnly && a.status !== 'verified') return false;
      if (typeFilter && a.type !== typeFilter) return false;
      if (zoneFilter) {
        const zHit = (a.zones || []).some((z) => z.toLowerCase().includes(zoneFilter)) ||
          (a.zones || []).includes('_GLOBAL_MACRO');
        if (!zHit) return false;
      }
      if (layerFilter) {
        const lHit = (a.tags || []).some((t) => (LAYER_TAGS[t]?.layer || '') === layerFilter);
        if (!lHit) return false;
      }
      if (trackFilter === 'body') {
        syncAssetDualTracks(a);
        if (!a.bodyTrack?.present && !(a.tags || []).some((t) => t.startsWith('macro:'))) return false;
      } else if (trackFilter === 'env') {
        syncAssetDualTracks(a);
        if (!a.envTrack?.present && !(a.tags || []).some((t) => t.startsWith('macro:'))) return false;
      }
      if (subzoneFilter) {
        const sHit = (a.subzones || []).some((s) => s.toLowerCase().includes(subzoneFilter));
        if (!sHit) return false;
      }
      return true;
    });

    const grouped = { macro: [], bodyTrackOrder: [], envTrackOrder: [] };
    for (const h of hits) {
      syncAssetDualTracks(h);
      const hasMacro = (h.tags || []).some((t) => t.startsWith('macro:'));
      const base = {
        id: h.id,
        type: h.type,
        status: h.status,
        absPath: path.resolve(manifest.sourceDir, h.relPath),
        zones: h.zones,
        size: h.width ? `${h.width}x${h.height}` : '-',
        keyframes: h.keyframes || [],
        dualTrack: h.bodyTrack?.present && h.envTrack?.present,
      };
      if (hasMacro) {
        grouped.macro.push({ ...base, tags: h.tags.filter((t) => t.startsWith('macro:')), value: h.evaluation?.valueSummary });
      }
      if (h.bodyTrack?.present && trackFilter !== 'env') {
        grouped.bodyTrackOrder.push({ ...base, bodyTrack: h.bodyTrack, extract: h.evaluation?.bodyExtract });
      }
      if (h.envTrack?.present && trackFilter !== 'body') {
        grouped.envTrackOrder.push({ ...base, envTrack: h.envTrack, extract: h.evaluation?.envExtract });
      }
    }
    if (args.json) {
      const matchedForecasts = (manifest.zoneForecasts || []).filter((f) => !zoneFilter || String(f.zone || '').toLowerCase().includes(zoneFilter));
      console.log(JSON.stringify({ mapId: manifest.mapId, totalHits: hits.length, evidenceLedger: matchedForecasts.map((f) => ({ zone: f.zone, evidenceTier: f.evidenceTier || 'L2', evidencePolicy: f.evidencePolicy })), grouped }, null, 2));
    } else {
      console.log(`=== 双轨施工调用作业单 [${manifest.mapId}] zone=${args.zone || 'ALL'} layer=${args.layer || 'ALL'} subzone=${args.subzone || 'ALL'} (命中 ${hits.length} 份) ===`);
      const matchedForecasts = (manifest.zoneForecasts || []).filter((f) => !zoneFilter || String(f.zone || '').toLowerCase().includes(zoneFilter));
      if (matchedForecasts.length && matchedForecasts.length <= 8) {
        console.log('\n[证据分级策略 (L1 实拍实锤 / L2 卫星图纸推演 / L3 盲区止损)]');
        for (const f of matchedForecasts) {
          const t = f.evidenceTier || (f.overallScore >= 75 ? 'L1' : (f.overallScore >= 35 ? 'L2' : 'L3'));
          const p = f.evidencePolicy?.buildPolicy || (t === 'L1' ? '100% 忠实实拍还原' : (t === 'L2' ? '轮廓按图+5大标准件' : '禁臆造，仅修硬BUG+出补采清单'));
          console.log(`  - ${f.zone}: [${t}] (综合 ${f.overallScore}分 / ${f.tier}) → ${p}`);
        }
      }
      if (grouped.macro.length) {
        console.log(`\n[0. 宏观底座坐标真源] (${grouped.macro.length})`);
        for (const it of grouped.macro) {
          console.log(`  - ${it.id} [${it.type}|${it.status}] (${it.size}) ${it.absPath}`);
          console.log(`    价值: ${it.value}`);
        }
      }
      if (grouped.bodyTrackOrder.length) {
        console.log(`\n[1. 建筑本体作业单 (bodyTrack)] (${grouped.bodyTrackOrder.length})`);
        for (const it of grouped.bodyTrackOrder) {
          console.log(`  - ${it.id} [${it.type}|${it.status}]${it.dualTrack ? ' [🔀同图含景观，见下方单2]' : ''} ${it.absPath}`);
          console.log(`    本体标签: ${it.bodyTrack.tags.join(', ') || '-'} | 方位: ${it.bodyTrack.subzones.join(', ') || '-'}`);
          console.log(`    形体/材质/要点: ${it.extract}`);
        }
      }
      if (grouped.envTrackOrder.length) {
        console.log(`\n[2. 周边道路与景观独立作业单 (envTrack — 严禁忽视道路/绿地包边/预制街具!)] (${grouped.envTrackOrder.length})`);
        for (const it of grouped.envTrackOrder) {
          console.log(`  - ${it.id} [${it.type}|${it.status}]${it.dualTrack ? ' [🔀一图双用·必提取前景路绿]' : ''} ${it.absPath}`);
          console.log(`    周边标签: ${it.envTrack.tags.join(', ') || '-'} | 方位: ${it.envTrack.subzones.join(', ') || '-'}`);
          console.log(`    道路/绿化/街具提取: ${it.extract}`);
        }
      }
    }
    return;
  }

  // === 模式 3：AI 看图或人工分别回写「建筑本体轨道 bodyTrack」与「周边道路景观轨道 envTrack」 ===
  if (args.tag) {
    const manifestPath = path.resolve(String(args.manifest || ''));
    if (!fs.existsSync(manifestPath)) {
      console.error('MANIFEST_NOT_FOUND:', manifestPath);
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const target = findAssetInManifest(manifest, args.tag);
    if (!target) {
      console.error('ASSET_NOT_FOUND:', args.tag);
      process.exit(1);
    }
    syncAssetDualTracks(target);
    const splitCsv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

    if (args.type) {
      if (!ASSET_TYPES[args.type]) {
        console.error('INVALID_TYPE:', args.type);
        process.exit(1);
      }
      target.type = args.type;
    }
    if (args.zones) target.zones = splitCsv(args.zones);
    if (args.tags) {
      const nextTags = splitCsv(args.tags);
      target.tags = [...new Set(nextTags)].sort();
      target.bodyTrack.tags = nextTags.filter((t) => t.startsWith('body:'));
      target.envTrack.tags = nextTags.filter((t) => t.startsWith('env:'));
    }
    if (args.subzones) {
      const nextSz = splitCsv(args.subzones);
      target.subzones = [...new Set(nextSz)].sort();
      target.bodyTrack.subzones = nextSz.filter((s) => s.startsWith('body:') || s.startsWith('corner:'));
      target.envTrack.subzones = nextSz.filter((s) => s.startsWith('env:'));
    }
    // 独立双轨精准参数（同一张图含建筑+景观时分别打标！）
    if (args['body-tags']) target.bodyTrack.tags = [...new Set(splitCsv(args['body-tags']))].sort();
    if (args['body-subzones']) target.bodyTrack.subzones = [...new Set(splitCsv(args['body-subzones']))].sort();
    if (args['body-form']) target.bodyTrack.geometryForm = String(args['body-form']).trim();
    if (args['body-mat']) target.bodyTrack.materialCue = String(args['body-mat']).trim();
    if (args['body-note']) target.bodyTrack.note = String(args['body-note']).trim();

    if (args['env-tags']) target.envTrack.tags = [...new Set(splitCsv(args['env-tags']))].sort();
    if (args['env-subzones']) target.envTrack.subzones = [...new Set(splitCsv(args['env-subzones']))].sort();
    if (args['env-road']) target.envTrack.roadDetail = String(args['env-road']).trim();
    if (args['env-green']) target.envTrack.greeneryDetail = String(args['env-green']).trim();
    if (args['env-props']) target.envTrack.propsDetail = String(args['env-props']).trim();
    if (args['env-note']) target.envTrack.note = String(args['env-note']).trim();
    if (args['env-absent']) target.envTrack.absentExplicit = true;

    if (!args.subzones && !args['body-subzones'] && !args['env-subzones'] && (args.note || args.tags)) {
      const inferred = inferSubZonesFromText(`${target.relPath} ${args.note || ''}`, target.tags, target.type);
      target.subzones = [...new Set([...(target.subzones || []), ...inferred])].sort();
    }
    if (args.status) {
      if (!VALID_STATUSES.has(args.status)) {
        console.error('INVALID_STATUS:', args.status);
        process.exit(1);
      }
      target.status = args.status;
    }
    if (args.note) target.note = String(args.note);
    if (args.conflict) {
      target.status = 'conflict';
      target.conflictNote = String(args.conflict);
    }
    syncAssetDualTracks(target);
    target.manualOverride = true;
    target.verifiedAt = new Date().toISOString();

    const reportPath = path.join(path.dirname(manifestPath), 'ASSET_AUDIT_REPORT.md');
    const layout = args['zones-layout'] ? loadZonesLayout(path.resolve(String(args['zones-layout']))) : null;
    const baseMapPath = args['base-map'] ? path.resolve(String(args['base-map'])) : manifest.baseMapPath;
    rebuildForecastsAndSave(manifest, manifestPath, reportPath, { layout, baseMapPath });
    console.log('TAG_UPDATED:', target.id, target.relPath, 'mode=' + target.evaluation?.dualTrackMode, 'body=' + (target.bodyTrack.subzones.join(',') || '-'), 'env=' + (target.envTrack.subzones.join(',') || '-'), 'envWarn=' + !!target.evaluation?.envNeglectWarn);
    return;
  }

  // === 模式 4：安全隔离错图/杂图（永不删除用户原件） ===
  if (args.quarantine) {
    const manifestPath = path.resolve(String(args.manifest || ''));
    if (!fs.existsSync(manifestPath)) {
      console.error('MANIFEST_NOT_FOUND:', manifestPath);
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const target = findAssetInManifest(manifest, args.quarantine);
    if (!target) {
      console.error('ASSET_NOT_FOUND:', args.quarantine);
      process.exit(1);
    }
    const reason = String(args.reason || 'wrong_site').replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_');
    const srcAbs = path.resolve(manifest.sourceDir, target.relPath);
    const dstDir = path.join(manifest.sourceDir, '_excluded', reason);
    fs.mkdirSync(dstDir, { recursive: true });
    const dstAbs = path.join(dstDir, path.basename(srcAbs));
    if (fs.existsSync(srcAbs) && srcAbs !== dstAbs) fs.renameSync(srcAbs, dstAbs);
    target.originalRelPath = target.originalRelPath || target.relPath;
    target.relPath = path.relative(manifest.sourceDir, dstAbs).replace(/\\/g, '/');
    target.status = /wrong|错|非本/i.test(reason) ? 'excluded_wrong_site' : 'excluded_junk';
    target.note = String(args.note || `已安全隔离至 ${target.relPath}`);
    target.manualOverride = true;

    const reportPath = path.join(path.dirname(manifestPath), 'ASSET_AUDIT_REPORT.md');
    rebuildForecastsAndSave(manifest, manifestPath, reportPath, { baseMapPath: manifest.baseMapPath });
    console.log('QUARANTINED:', target.id, '->', target.relPath);
    return;
  }

  // === 模式 1 & 2：全量扫描目录 + 自适应语义网格评分 + 底图可视化评估图 ===
  const srcDir = args.src ? path.resolve(String(args.src)) : '';
  const mapId = String(args.map || 'custom-map').trim();
  if (!srcDir || !fs.existsSync(srcDir)) {
    console.error('用法：node tools/audit_assets.mjs --map=<mapId> --src="<原始素材目录>" [--out="<输出目录>"] [--zones-layout="<zones_layout.json>"] [--base-map="<平面图/卫星图>"] [--extract-frames]');
    process.exit(1);
  }
  const outDir = args.out ? path.resolve(String(args.out)) : path.join(srcDir, '_audit');
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'asset_manifest.json');
  const reportPath = path.join(outDir, 'ASSET_AUDIT_REPORT.md');

  const layoutPath = args['zones-layout']
    ? path.resolve(String(args['zones-layout']))
    : (fs.existsSync(path.join(outDir, 'zones_layout.json')) ? path.join(outDir, 'zones_layout.json') : null);
  const layout = loadZonesLayout(layoutPath);
  const baseMapPath = args['base-map'] ? path.resolve(String(args['base-map'])) : (layout?.baseMap || null);

  // 保留既有人工/AI 核实标签
  const prevByHash = new Map();
  const prevByRel = new Map();
  if (fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      for (const a of (prev.assets || [])) {
        if (a.manualOverride) {
          if (a.sha256) prevByHash.set(a.sha256, a);
          prevByRel.set(a.relPath, a);
        }
      }
    } catch {}
  }

  const files = walkMediaFiles(srcDir);
  const ffmpegBin = await resolveFfmpegBin();
  const seenHashes = new Map();
  const assets = [];

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const stat = fs.statSync(f.full);
    const isVideo = VIDEO_EXTS.has(f.ext);
    const sha256 = sha256File(f.full);
    const dim = isVideo ? probeVideoMeta(ffmpegBin, f.full) : readImageDimensions(f.full, f.ext);
    const heur = classifyAssetHeuristics(f.rel, { ext: f.ext, width: dim.width, height: dim.height });

    const idPrefix = mapId.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'M');
    const id = `${idPrefix}_${String(i + 1).padStart(3, '0')}`;

    const prev = prevByRel.get(f.rel) || prevByHash.get(sha256) || null;
    let status = prev ? prev.status : heur.status;
    let duplicateOf = null;
    if (seenHashes.has(sha256) && status !== 'excluded_wrong_site' && status !== 'excluded_junk') {
      status = 'duplicate';
      duplicateOf = seenHashes.get(sha256);
    } else {
      seenHashes.set(sha256, id);
    }

    let keyframes = prev?.keyframes || [];
    if (isVideo && args['extract-frames'] && status !== 'duplicate' && !status.startsWith('excluded')) {
      const kfDir = path.join(outDir, 'video_keyframes', path.basename(f.rel, f.ext).replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_'));
      keyframes = extractVideoKeyframes(ffmpegBin, f.full, kfDir, parseInt(args['max-frames'] || '8', 10) || 8);
    }

    assets.push(syncAssetDualTracks({
      id,
      relPath: f.rel,
      ext: f.ext,
      isVideo,
      bytes: stat.size,
      sha256,
      width: dim.width || 0,
      height: dim.height || 0,
      durationSec: dim.durationSec || 0,
      type: prev ? prev.type : heur.type,
      status,
      duplicateOf,
      zones: prev ? prev.zones : heur.zones,
      tags: prev ? prev.tags : heur.tags,
      subzones: prev?.subzones ? prev.subzones : heur.subzones,
      bodyTrack: prev?.bodyTrack || null,
      envTrack: prev?.envTrack || null,
      note: prev?.note || '',
      conflictNote: prev?.conflictNote || '',
      manualOverride: !!prev?.manualOverride,
      keyframes,
    }));
  }

  // 若加载了 zones_layout.json，按其中的 matchPatterns 自动把素材归位到规范区块
  applyLayoutZoneMatching(assets, layout);

  // 可选：一键生成可编辑的 zones_layout.json 骨架
  if (args['init-layout']) {
    const discovered = [...new Set(assets.flatMap((a) => a.zones || []).filter((z) => z !== '_GLOBAL_MACRO' && z !== '_UNASSIGNED'))];
    const templateLayout = {
      mapId,
      baseMap: baseMapPath || '',
      note: '按真实平面图归一化坐标 [u,v]∈[0,1] 填入各语义区块的 polygon / bbox / circle / corridor，可自由配置 longEdgeSplits、visibilityMap、segmentLabels、customSubZones',
      zones: discovered.map((name, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const u0 = Number((0.08 + col * 0.30).toFixed(3));
        const v0 = Number((0.10 + row * 0.26).toFixed(3));
        return {
          id: `zone_${idx + 1}`,
          name,
          archetype: inferZoneArchetype(name),
          bbox: [u0, v0, Number((u0 + 0.22).toFixed(3)), Number((v0 + 0.16).toFixed(3))],
          primarySides: ['S'],
          hiddenSides: [],
          matchPatterns: [name],
        };
      }),
    };
    const initPath = path.join(outDir, 'zones_layout.json');
    fs.writeFileSync(initPath, JSON.stringify(templateLayout, null, 2), 'utf8');
    console.log('ZONES_LAYOUT_TEMPLATE_CREATED:', initPath);
  }

  const manifest = {
    schemaVersion: 2,
    mapId,
    sourceDir: srcDir,
    ffmpegAvailable: !!ffmpegBin,
    assets,
  };
  const { forecasts, semanticMesh, gridOutputs } = rebuildForecastsAndSave(manifest, manifestPath, reportPath, { layout, baseMapPath });

  const activeCnt = assets.filter((a) => !['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status)).length;
  const dupCnt = assets.filter((a) => a.status === 'duplicate').length;
  const exCnt = assets.filter((a) => a.status.startsWith('excluded')).length;
  const lowCnt = assets.filter((a) => a.status === 'low_res').length;
  const byType = {};
  for (const a of assets) {
    if (!['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status)) {
      byType[a.type] = (byType[a.type] || 0) + 1;
    }
  }
  const envNeglectCnt = assets.filter((a) => a.evaluation?.envNeglectWarn).length;
  const dualCnt = assets.filter((a) => a.evaluation?.dualTrackMode === 'dual_body_and_env').length;
  console.log(`ASSET_AUDIT_DONE [${mapId}]: total=${assets.length}, active=${activeCnt}, dup=${dupCnt}, excluded=${exCnt}, lowRes=${lowCnt}, dualTrack=${dualCnt}, envNeglectWarn=${envNeglectCnt}`);
  console.log('BY_TYPE:', JSON.stringify(byType));
  console.log(`SEMANTIC_MESH: blocks=${semanticMesh.blockCount}, subZones=${semanticMesh.totalSubZones} (G:${semanticMesh.greenSubZones} Y:${semanticMesh.yellowSubZones} R:${semanticMesh.redSubZones} Ex:${semanticMesh.exemptSubZones}), avg=${semanticMesh.avgOverall} (${semanticMesh.overallTier})`);
  console.log('ZONE_SCORES:', forecasts.map((f) => `${f.zone}:B${f.bodyScore ?? '-'}/E${f.envScore}(${f.tier})`).join(' | '));
  console.log('MANIFEST:', manifestPath);
  console.log('REPORT  :', reportPath);
  console.log('GRID_SVG:', gridOutputs.svg);
  if (gridOutputs.png) console.log('GRID_PNG:', gridOutputs.png);
}

main().catch((err) => {
  console.error('AUDIT_ASSETS_ERR:', err?.message || err);
  process.exit(1);
});
