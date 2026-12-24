#!/usr/bin/env node
/**
 * Cross-Platform Zero-Hardcoded Workflow v3.4 Unified CLI (campus_cli.mjs)
 * Model-Agnostic (Claude / Gemini / GPT / DeepSeek / Qwen / Cursor / Cline) &
 * Controllable Spatial State-Machine Toolchain.
 *
 * Subcommands:
 *   route              --task=tweak|zone|expand|parallel|new
 *   init-map           --id=<id> --name="<name>" [--dry-run] [--force]
 *   init-game          --id=<id> --name="<name>" [--category=casual] [--author="<name>"] [--dry-run] [--force]
 *   scan-grid          --map=<id> [--grid=50] [--width=300 --depth=300] [--apply] [--format=json]
 *   status             --map=<id> [--format=table|json] [--no-write]
 *   shard-zones        --map=<id> --zones="zoneA:L1,zoneB:L1,env:ENV" [--mode=full|incremental] [--per-zone] [--dry-run|--apply]
 *   compile-site       --svg=<site.svg> | --plan=<site.json> [--overlay=<basemap.png|jpg>] [--out-overlay=<out.png>] [--min-align=0.75] [--emit-js=<out.js>] [--preview=<out.png>] [--format=text|json]
 *   validate-blueprint --file=<path> [--format=text|json]
 *   fast-gate          --campus=<id> [--stage=2|3a|3bc|review] [--files=...] [--skip-cad] [--format=text|json]
 *   iterate            --campus=<id> --round=<1|2|3> [--contact-sheet] [--out=<dir>]
 *   check              --campus=<id> [--all-gates] [--with-logic] [--with-flicker] [--with-review]
 *   hygiene            Run open-source security/privacy/brand hygiene scan
 *   devlog             --author=<name> --tag=<tag> --summary="..." --verified="..." --unverified="..."
 *   publish-git        --msg="..." [--apply] [--push]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, TOOLS_DIR, MAPS_DIR, IS_MONOREPO, resolveMapFiles, loadZoneContracts } from './_env.mjs';
import {
  scanGrid,
  computeWorldStatus,
  REQUIRED_FACADE_FNS,
  extractFunctionBody,
  isFacadeBodySubstantive,
} from './world_progress.mjs';
import { importOsmGeoJson } from './osm_importer.mjs';

const NODE_BIN = process.execPath;

const FORBIDDEN_GIT_PATTERNS = [
  /(^|\/)(ai|mail|oss)-config\.json$/i,
  /(^|\/)feishu\.json$/i,
  /(^|\/)\.env($|\.)/i,
  /\.(pem|key|p12|pfx|db|sqlite|sqlite3|mp4|mov|mkv|avi|zip)$/i,
  /(^|\/)(dist|deploy-out|raw_assets|video_keyframes|_archive|data)(\/|$)/i,
];

function parseArgs(argv) {
  const cmd = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'help';
  const rest = cmd === 'help' ? argv : argv.slice(1);
  const opts = {};
  const passthrough = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    passthrough.push(a);
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) opts[a.slice(2, eq)] = a.slice(eq + 1);
    else if (rest[i + 1] && !rest[i + 1].startsWith('--')) opts[a.slice(2)] = rest[++i];
    else opts[a.slice(2)] = true;
  }
  return { cmd, opts, passthrough };
}

function runNodeScript(scriptPath, args = [], { timeoutMs = 240_000, quiet = false } = {}) {
  const res = spawnSync(NODE_BIN, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    timeout: timeoutMs,
  });
  if (res.error?.code === 'ETIMEDOUT') {
    if (!quiet) console.error(`COMMAND_TIMEOUT: ${path.basename(scriptPath)} exceeded ${timeoutMs / 1000}s`);
    return { status: 124, output: `COMMAND_TIMEOUT: ${path.basename(scriptPath)}` };
  }
  return { status: res.status ?? 1, output: quiet ? `${res.stdout || ''}\n${res.stderr || ''}`.trim() : '' };
}

function gitOut(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function cmdHelp() {
  console.log(`Open-Source 3D Campus Workflow CLI (campus_cli.mjs · v5.0 Two-Step Build, Compliance-First & Co-Creation Toolchain)
Usage: node ${path.relative(REPO_ROOT, path.join(TOOLS_DIR, 'campus_cli.mjs')).replace(/\\/g, '/')} <command> [options]

Commands:
  route              --task=tweak|zone|expand|parallel|new
  init-map           --id=<id> --name="<name>" [--dry-run] [--force]
  init-game          --id=<id> --name="<name>" [--category=casual] [--author="<name>"] [--dry-run] [--force]
  build-base         --id=<id> [--skip-osm] [--skip-sat] [--auto-align] [--approve]
  auto-align         --ids=<id1,id2> [--apply] [--max-shift=14]
  whitebox-exclude   --id=<id> --exclude=<bldgIds> [--vista="x0,z0,x1,z1"]
  fetch-refs         --q="<query>" --out="raw_assets/<id>/<dir>" [--max=4]
  basemap-lock       --campus=<id> --base-map=<imgPath> [--bounds=minX,maxX,minZ,maxZ] [--source="..."] [--approve]
  pano-ingest        --video=<360.mp4> [--campus=<id>] [--stops=20] [--views=4|6] [--sfm] [--anchors="t0:x0,z0;t1:x1,z1"]
  import-osm         --file=<campus.geojson> --map=<id> [--name="<name>"] [--grid=50] [--apply] [--format=json]
  scan-grid          --map=<id> [--grid=50] [--width=300 --depth=300] [--apply] [--format=json]
  status             --map=<id> [--format=table|json] [--no-write]
  shard-zones        --map=<id> --zones="zoneA:L1,zoneB:L1,env:ENV" [--mode=full|incremental] [--per-zone] [--dry-run|--apply]
  compile-site       --svg=<site.svg> | --plan=<site.json> [--overlay=<basemap.png|jpg>] [--out-overlay=<out.png>] [--min-align=0.70] [--min-hardscape-iou=0.65] [--emit-js=<out.js>] [--preview=<out.png>] [--format=text|json]
  validate-blueprint --file=<path> [--format=text|json]
  fidelity-gate      --file=<bldg.js> | --campus=<id> [--zone=<id>] [--archetype=auto|building|gate|pavilion|monument] [--emit-closeup-spec=<out.json>] [--no-fail]
  fast-gate          --campus=<id> [--stage=2|3a|3bc|review] [--files=...] [--skip-cad] [--format=text|json]
  road-xray          --campus=<id> [--zone-box=x0,z0,x1,z1] [--out=<dir>]
  iterate            --campus=<id> --round=<1|2|3> [--contact-sheet] [--out=<dir>]
  check              --campus=<id> [--all-gates] [--with-logic] [--with-xray] [--with-flicker] [--with-review]
  hygiene            Open-source secret / privacy / hardcoded-path scanner
  devlog             Append verified entry to docs/DEVLOG.md
  publish-git        Pre-commit & pre-push safety guard (default dry-run)`);
}

function sha256File(fp) {
  return crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
}

function cmdBasemapLock(opts) {
  const campus = String(opts.campus || opts.map || '').trim().toLowerCase();
  if (!campus) { console.error('MISSING --campus=<id>'); process.exit(1); }
  const mf = resolveMapFiles(campus);
  if (!fs.existsSync(mf.dir)) { console.error(`MAP_NOT_FOUND: ${mf.dir}`); process.exit(1); }
  const lockPath = path.join(mf.specsDir, 'basemap_lock.json');
  const existing = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : {};
  const rawBase = opts['base-map'] ? path.resolve(String(opts['base-map'])) : (existing.basemapFile ? path.resolve(REPO_ROOT, existing.basemapFile) : '');
  if (!rawBase || !fs.existsSync(rawBase)) {
    console.error(`BASEMAP_FILE_NOT_FOUND: pass --base-map=<path-to-satellite-or-cad.png|jpg>`);
    process.exit(1);
  }
  if (/minimap-base\.(jpg|jpeg|png)$/i.test(path.basename(rawBase))) {
    console.error(`FAKE_BASEMAP_REJECTED: "${path.basename(rawBase)}" is a self-generated minimap, NOT an external ground-truth basemap!`);
    process.exit(1);
  }
  let bounds = existing.bounds || null;
  if (opts.bounds) {
    const nums = String(opts.bounds).split(',').map((s) => Number(s.trim()));
    if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) {
      console.error('INVALID --bounds (expected minX,maxX,minZ,maxZ)');
      process.exit(1);
    }
    bounds = { minX: Math.min(nums[0], nums[1]), maxX: Math.max(nums[0], nums[1]), minZ: Math.min(nums[2], nums[3]), maxZ: Math.max(nums[2], nums[3]) };
  }
  const approved = opts.approve !== undefined ? true : !!existing.approved;
  const lockObj = {
    schemaVersion: 'basemap-lock/v1',
    campus,
    updatedAt: new Date().toISOString(),
    basemapFile: path.relative(REPO_ROOT, rawBase).replace(/\\/g, '/'),
    basemapSha256: sha256File(rawBase),
    source: String(opts.source || existing.source || 'External orthophoto / CAD master plan'),
    bounds,
    approved,
  };
  fs.mkdirSync(mf.specsDir, { recursive: true });
  fs.writeFileSync(lockPath, JSON.stringify(lockObj, null, 2) + '\n', 'utf8');
  console.log(`BASEMAP_LOCK | campus=${campus} file=${lockObj.basemapFile} sha256=${lockObj.basemapSha256.slice(0, 12)} approved=${approved}`);
  console.log(`SAVED_BASEMAP_LOCK: ${lockPath}`);
  process.exit(0);
}

function cmdRoute(opts) {
  const task = String(opts.task || 'parallel').trim().toLowerCase();
  const routes = {
    tweak: 'L0 Fast Tweak (<=1m): edit file -> fast-gate --files=<file> --skip-cad -> F5 inspect',
    zone: 'L1 Single-Zone Refinement: status -> basemap-lock -> blueprint or 6-facade card -> fast-gate --stage=3bc -> road-xray + flicker_gate -> verify_shot --audit-seams --compare-ref -> status',
    expand: 'L2 District Expansion: basemap-lock --approve -> compile-site --overlay -> scan-grid --apply -> status -> fast-gate -> road-xray + flicker_gate -> verify_shot --audit-seams -> check --all-gates',
    parallel: 'L2 Large-Area Parallel High-Precision (v4.2 Hard-Locked): basemap-lock --approve -> compile-site --overlay (2D IoU>=0.70) -> scan-grid --apply -> shard-zones -> parallel blueprint/6-facade Workers -> fast-gate + road-xray + flicker_gate -> verify_shot --audit-seams --compare-ref -> check --all-gates',
    new: 'L2 Brand-New Map (v4.2): init-map -> basemap-lock --approve -> compile-site --overlay -> scan-grid --apply -> blueprint buildings -> check --all-gates -> verify_shot --audit-seams -> status -> devlog',
  };
  if (!routes[task]) {
    console.error('INVALID_TASK: tweak | zone | expand | parallel | new');
    process.exit(1);
  }
  console.log(`\n================ v4.2 Hard-Locked 任务路由 (${task}) ================`);
  console.log(`  ${routes[task]}`);
  console.log('=========================================================\n');
}

function cmdInitMap(opts) {
  const rawId = String(opts.id || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9_-]{1,28}$/.test(rawId)) {
    console.error('INVALID_MAP_ID: lowercase 2-29 chars [a-z0-9_-]');
    process.exit(1);
  }
  const mapName = String(opts.name || rawId).trim();
  const pascal = rawId.split(/[_-]+/).map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join('');
  const upper = rawId.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const tplDir = path.join(MAPS_DIR, 'starter-template');
  const dstDir = path.join(MAPS_DIR, rawId);
  const dryRun = !!opts['dry-run'];

  if (!fs.existsSync(tplDir)) {
    console.error('STARTER_TEMPLATE_MISSING:', tplDir);
    process.exit(1);
  }
  if (fs.existsSync(dstDir) && !opts.force) {
    console.error('MAP_ALREADY_EXISTS:', dstDir);
    process.exit(1);
  }
  const files = [
    ['manifest.json', 'manifest.json'],
    ['starter-config.js', `${rawId}-config.js`],
    ['starter-plan.js', `${rawId}-plan.js`],
    ['starter-site-plan.js', `${rawId}-site-plan.js`],
    ['starter-blueprints.js', `${rawId}-blueprints.js`],
    ['starter-buildings.js', `${rawId}-buildings.js`],
    ['starter-surroundings.js', `${rawId}-surroundings.js`],
    ['starter-world.js', `${rawId}-world.js`],
  ];
  console.log(`INIT_MAP [${rawId}] (${mapName}) dryRun=${dryRun}`);
  for (const [srcName, dstName] of files) {
    const srcPath = path.join(tplDir, srcName);
    if (!fs.existsSync(srcPath)) continue;
    const content = fs.readFileSync(srcPath, 'utf8')
      .replace(/starter-template/g, rawId)
      .replace(/Open Starter Campus/g, mapName)
      .replace(/Starter/g, pascal)
      .replace(/STARTER/g, upper)
      .replace(/starter-config\.js/g, `${rawId}-config.js`)
      .replace(/starter-plan\.js/g, `${rawId}-plan.js`)
      .replace(/starter-site-plan\.js/g, `${rawId}-site-plan.js`)
      .replace(/starter-blueprints\.js/g, `${rawId}-blueprints.js`)
      .replace(/starter-buildings\.js/g, `${rawId}-buildings.js`)
      .replace(/starter-surroundings\.js/g, `${rawId}-surroundings.js`)
      .replace(/starter-world\.js/g, `${rawId}-world.js`);
    const dstPath = path.join(dstDir, dstName);
    if (dryRun) console.log('  [DRY-RUN] CREATE:', path.relative(REPO_ROOT, dstPath));
    else {
      fs.mkdirSync(dstDir, { recursive: true });
      fs.writeFileSync(dstPath, content, 'utf8');
      console.log('  CREATED:', path.relative(REPO_ROOT, dstPath));
    }
  }
}

function cmdInitGame(opts) {
  const rawId = String(opts.id || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9_-]{1,40}$/.test(rawId)) {
    console.error('INVALID_GAME_ID: lowercase 2-41 chars [a-z0-9_-], starting with a letter');
    process.exit(1);
  }
  const gameName = String(opts.name || rawId).trim();
  const validCats = new Set(['casual', 'sports', 'quiz', 'music', 'social', 'coop', 'exploration']);
  const category = validCats.has(String(opts.category || '').trim().toLowerCase())
    ? String(opts.category).trim().toLowerCase()
    : 'casual';
  const author = String(opts.author || 'Community Creator').trim();
  const pluginsRoot = path.join(REPO_ROOT, 'packages', 'minigames-system', 'plugins');
  const tplDir = path.join(pluginsRoot, 'starter-campus-quiz');
  const dstDir = path.join(pluginsRoot, rawId);
  const dryRun = !!opts['dry-run'];

  if (!fs.existsSync(tplDir)) {
    console.error('GAME_TEMPLATE_MISSING:', tplDir);
    process.exit(1);
  }
  if (fs.existsSync(dstDir) && !opts.force) {
    console.error('GAME_ALREADY_EXISTS:', dstDir);
    process.exit(1);
  }
  const manifestObj = {
    id: rawId,
    name: gameName,
    category,
    entry: './index.js',
    exportName: 'createPlugin',
    author,
    version: '1.0.0',
    description: `${gameName} — Campus Open Suite 插卡式校园玩法插件`,
  };
  const idxContent = fs.readFileSync(path.join(tplDir, 'index.js'), 'utf8')
    .replace(/starter-campus-quiz/g, rawId)
    .replace(/校园趣味问答挑战/g, gameName)
    .replace(/校园趣味问答/g, gameName);

  console.log(`INIT_GAME [${rawId}] (${gameName}, category=${category}) dryRun=${dryRun}`);
  const outFiles = [
    [path.join(dstDir, 'manifest.json'), JSON.stringify(manifestObj, null, 2) + '\n'],
    [path.join(dstDir, 'index.js'), idxContent],
  ];
  for (const [fp, content] of outFiles) {
    if (dryRun) console.log('  [DRY-RUN] CREATE:', path.relative(REPO_ROOT, fp));
    else {
      fs.mkdirSync(dstDir, { recursive: true });
      fs.writeFileSync(fp, content, 'utf8');
      console.log('  CREATED:', path.relative(REPO_ROOT, fp));
    }
  }
}

function cmdShardZones(opts) {
  const mapId = String(opts.map || opts.campus || '').trim().toLowerCase();
  const rawZones = String(opts.zones || '').trim();
  const modeRaw = String(opts.mode || (opts.incremental ? 'incremental' : 'full')).trim().toLowerCase();
  if (!mapId || !rawZones) {
    console.error('Usage: shard-zones --map=<id> --zones="hall:L1,lab:L1,env:ENV" [--mode=full|incremental] [--dry-run|--apply]');
    process.exit(1);
  }
  const isIncremental = modeRaw === 'incremental';
  const apply = !!opts.apply;
  const force = !!opts.force;
  const mf = resolveMapFiles(mapId);
  const { dir: mapDir, zonesDir, specsDir, contractsPath } = mf;

  const threeAbs = IS_MONOREPO
    ? path.join(REPO_ROOT, 'vendor', 'three', 'build', 'three.module.js')
    : path.join(REPO_ROOT, 'demo3d', 'vendor', 'three', 'build', 'three.module.js');
  let threeImport = path.relative(zonesDir, threeAbs).replace(/\\/g, '/');
  if (!threeImport.startsWith('.')) threeImport = './' + threeImport;

  const zoneSpecs = rawZones.split(',').map((s) => s.trim()).filter(Boolean).map((entry) => {
    const [rawName, rawTier] = entry.split(':').map((x) => x.trim());
    const id = rawName.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const pascal = id.split(/[_-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join('');
    const tier = (rawTier ? rawTier.toUpperCase() : (/^(env|surroundings|roads|water)$/i.test(id) ? 'ENV' : 'L1'));
    if (!['L1', 'L2', 'L3', 'ENV'].includes(tier)) {
      console.error('INVALID_TIER:', tier);
      process.exit(1);
    }
    return {
      id, pascal, groupName: `Zone_${pascal}`, tier,
      ownerFile: `zones/${mapId}-${id}.js`,
      absOwner: path.join(zonesDir, `${mapId}-${id}.js`),
      breakdownFile: tier === 'L1' ? `specs/${id}_breakdown.md` : null,
      absBreakdown: tier === 'L1' ? path.join(specsDir, `${id}_breakdown.md`) : null,
    };
  });

  const existingById = new Map();
  if (isIncremental) {
    const loadedPrev = loadZoneContracts(mapId);
    for (const c of loadedPrev.zoneContracts) if (c?.id) existingById.set(c.id, c);
  }

  for (const z of zoneSpecs) {
    const prev = existingById.get(z.id);
    existingById.set(z.id, {
      id: z.id, groupName: z.groupName, tier: z.tier, ownerFile: z.ownerFile,
      buildingsOwned: prev?.buildingsOwned || [],
      maxBuildingsAllowed: z.tier === 'L1' ? 2 : (z.tier === 'ENV' ? 0 : 4),
      maxSpanM: z.tier === 'L1' ? 180 : (z.tier === 'ENV' ? null : 220),
      includesLocalLandscape: z.tier !== 'ENV',
      minX: prev?.minX ?? null, maxX: prev?.maxX ?? null, minZ: prev?.minZ ?? null, maxZ: prev?.maxZ ?? null,
      margin: prev?.margin ?? 1.5, elevationBase: prev?.elevationBase ?? 0.24,
      compareRefs: prev?.compareRefs || [],
    });
  }
  const contracts = [...existingById.values()];

  let parcelAreaM2 = null, minRec = null;
  if (mf.configPath && fs.existsSync(mf.configPath)) {
    const txt = fs.readFileSync(mf.configPath, 'utf8');
    const m = txt.match(/minX\s*:\s*([-\d.]+)[\s\S]{0,120}?maxX\s*:\s*([-\d.]+)[\s\S]{0,120}?minZ\s*:\s*([-\d.]+)[\s\S]{0,120}?maxZ\s*:\s*([-\d.]+)/);
    if (m) {
      parcelAreaM2 = Math.round(Math.abs(parseFloat(m[2]) - parseFloat(m[1])) * Math.abs(parseFloat(m[4]) - parseFloat(m[3])));
      minRec = Math.max(4, Math.min(36, Math.ceil(parcelAreaM2 / 35000)));
    }
  }
  const bldgCount = contracts.filter((c) => c.tier !== 'ENV').length;
  console.log(`\n================ [v3.3 shard-zones] map=${mapId} mode=${modeRaw} action=${apply ? 'APPLY' : 'DRY-RUN'} ================`);
  if (!isIncremental && minRec !== null && bldgCount < minRec) {
    console.warn(`  ⚠️ SHARD_TOO_COARSE_WARN: area=${parcelAreaM2}m² recommends >=${minRec} building shards, got ${bldgCount}`);
    if (apply && !opts['allow-coarse']) {
      console.error('❌ SHARD_BLOCKED: Too coarse for --mode=full! Subdivide --zones or use --mode=incremental.');
      process.exit(1);
    }
  }

  const writeOrPreview = (fp, content, always = false) => {
    const rel = path.relative(REPO_ROOT, fp).replace(/\\/g, '/');
    const exists = fs.existsSync(fp);
    if (!apply) { console.log(`  [DRY-RUN] ${exists && !always ? 'KEEP' : 'WRITE'}: ${rel}`); return; }
    if (exists && !force && !always) { console.log(`  [KEEP] ${rel}`); return; }
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, content, 'utf8');
    console.log(`  [${exists ? 'UPDATED' : 'CREATED'}] ${rel}`);
  };

  for (const z of zoneSpecs) {
    const stub = z.tier === 'ENV'
      ? `import * as THREE from '${threeImport}';\nexport function buildZone_${z.pascal}(ctx = {}) {\n  const group = new THREE.Group(); group.name = '${z.groupName}';\n  // TODO(ENV): cross-zone trunk roads, main water & base terrain only\n  void ctx; return group;\n}\n`
      : `import * as THREE from '${threeImport}';\n\nfunction buildFacade_South(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_Facade_South';\n  // TODO(${z.tier}): South facade geometry\n  void ctx; parent.add(g);\n}\nfunction buildFacade_North(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_Facade_North';\n  // TODO(${z.tier}): North facade geometry\n  void ctx; parent.add(g);\n}\nfunction buildFacade_East(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_Facade_East';\n  // TODO(${z.tier}): East facade geometry\n  void ctx; parent.add(g);\n}\nfunction buildFacade_West(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_Facade_West';\n  // TODO(${z.tier}): West facade geometry\n  void ctx; parent.add(g);\n}\nfunction buildRoof_And_Parapet(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_Roof';\n  // TODO(${z.tier}): Roof, parapet & skylight geometry\n  void ctx; parent.add(g);\n}\nfunction buildLocal_Landscape(parent, ctx) {\n  const g = new THREE.Group(); g.name = 'Sub_LocalLandscape';\n  // TODO(${z.tier}): 15-30m local apron, steps & landscape\n  void ctx; parent.add(g);\n}\nexport function buildZone_${z.pascal}(ctx = {}) {\n  const group = new THREE.Group(); group.name = '${z.groupName}';\n  buildFacade_South(group, ctx);\n  buildFacade_North(group, ctx);\n  buildFacade_East(group, ctx);\n  buildFacade_West(group, ctx);\n  buildRoof_And_Parapet(group, ctx);\n  buildLocal_Landscape(group, ctx);\n  return group;\n}\n`;
    writeOrPreview(z.absOwner, stub, false);

    if (z.absBreakdown) {
      const card = `# L1 逐立面 6 子区块拆解卡 & 编审分离 5 维找茬表 · \`${mapId} / ${z.id}\`\n\n> **v3.3 四禁铁律（不幻想 / 不遗漏 / 不偷懒 / 严禁自定路径）**：填完第一部分全部 6 行后方可通过 \`fast-gate --stage=3bc\`，独立评审签完第二部分并附 \`*_compare.png\` 后方可通过 \`fast-gate --stage=review\`。\n\n## 一、写代码前：逐立面 6 子区块实拍特征确认卡\n\n| 子区块 | 代码函数 | 证据等级 (\`L1实拍\`/\`L2推演\`/\`L3-缺图禁脑补\`) | 绑定原图 | 客观特征 | 主副墙与玻璃 |\n|---|---|---|---|---|---|\n| **1. 南立面** | \`buildFacade_South\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n| **2. 北立面** | \`buildFacade_North\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n| **3. 东立面** | \`buildFacade_East\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n| **4. 西立面** | \`buildFacade_West\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n| **5. 屋顶与女儿墙** | \`buildRoof_And_Parapet\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n| **6. 紧邻 15–30m 景观** | \`buildLocal_Landscape\` | \`<待填等级>\` | \`<待填原图>\` | \`<待填特征>\` | \`<待填材质>\` |\n\n## 二、完工后：独立评审 5 维客观找茬表\n- **独立评审员**：\`<待填独立评审ID>\`\n- **并排对照图证据**：\`<待填 *_compare.png 路径>\`\n\n| 核验立面 / 维度 | 原实拍客观特征 | 3D 同机位并排现状 | 判定 (\`PASS\`/\`FAIL\`/\`L3待补拍\`) | 返工指令 |\n|---|---|---|---|---|\n| **南立面 · 5维找茬** | \`<待填>\` | \`<待填>\` | \`<待填>\` |  |\n| **北立面 · 5维找茬** | \`<待填>\` | \`<待填>\` | \`<待填>\` |  |\n| **东立面 · 5维找茬** | \`<待填>\` | \`<待填>\` | \`<待填>\` |  |\n| **西立面 · 5维找茬** | \`<待填>\` | \`<待填>\` | \`<待填>\` |  |\n| **屋顶与紧邻景观 · 5维找茬** | \`<待填>\` | \`<待填>\` | \`<待填>\` |  |\n`;
      writeOrPreview(z.absBreakdown, card, false);
    }
  }

  const regEntries = contracts.map((c) => ({
    id: c.id, tier: c.tier, groupName: c.groupName,
    pascal: c.id.split(/[_-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(''),
    relImport: `./${path.basename(c.ownerFile)}`,
  }));
  const regSrc = `${regEntries.map((e) => `import { buildZone_${e.pascal} } from '${e.relImport}';`).join('\n')}\n\nexport const REGISTERED_ZONES = [\n${regEntries.map((e) => `  { id: '${e.id}', tier: '${e.tier}', groupName: '${e.groupName}', build: buildZone_${e.pascal} },`).join('\n')}\n];\n\nexport function mountRegisteredZones(root, ctx = {}) {\n  const zonesMap = {}; const mounted = [];\n  for (const item of REGISTERED_ZONES) {\n    const grp = item.build(ctx);\n    if (grp) { if (root) root.add(grp); zonesMap[item.groupName] = grp; mounted.push(item.id); }\n  }\n  return { mounted, zonesMap };\n}\n`;
  writeOrPreview(path.join(zonesDir, `${mapId}-zone-registry.js`), regSrc, true);
  if (opts['per-zone']) {
    for (const c of contracts) {
      writeOrPreview(path.join(mf.zoneContractsDir, `${c.id}.contract.json`), JSON.stringify(c, null, 2) + '\n', true);
    }
  } else {
    writeOrPreview(contractsPath, JSON.stringify({ mapId, workflowVersion: 'v3.3', mode: modeRaw, zoneContracts: contracts }, null, 2) + '\n', true);
  }
}

async function cmdImportOsm(opts) {
  const res = await importOsmGeoJson(opts);
  const jsonMode = String(opts.format || '').toLowerCase() === 'json';
  if (jsonMode) {
    console.log(JSON.stringify({ command: 'import-osm', ...res }, null, 2));
    return;
  }
  console.log(`\n================ [v3.5 import-osm] map=${res.mapId} (${res.applied ? 'APPLY' : 'DRY-RUN'}) ================`);
  console.log(`  Projection: ${res.projectionMode} | Bounds: X∈[${res.bounds.minX}, ${res.bounds.maxX}]m, Z∈[${res.bounds.minZ}, ${res.bounds.maxZ}]m`);
  console.log(`  Imported: ${res.counts.buildings} buildings (${res.counts.blueprints} blueprints), ${res.counts.waterBodies} water, ${res.counts.complexLawns} lawns, ${res.counts.roads} roads, ${res.counts.paths} paths`);
  if (res.applied) {
    console.log(`  [GENERATED] ${res.mapDir}/ (runnable drop-in map + specs/blueprints/ + GRID_OVERVIEW.svg + WORLD_STATUS.md [${res.overallPct}%])`);
  } else {
    console.log('  [DRY-RUN] Re-run with --apply to write full drop-in map, blueprints, spatial grid & progress ledger.');
  }
  console.log('=========================================================================\n');
}

async function cmdScanGrid(opts) {
  const res = await scanGrid(opts);
  const jsonMode = String(opts.format || '').toLowerCase() === 'json';
  if (jsonMode) {
    console.log(JSON.stringify({
      command: 'scan-grid',
      mapId: res.manifest.mapId,
      applied: res.applied,
      grid: res.manifest.grid,
      buildingCount: res.buildingCount,
      landscapeCount: res.landscapeCount,
      manifestPath: path.relative(REPO_ROOT, res.manifestPath).replace(/\\/g, '/'),
      svgPath: path.relative(REPO_ROOT, res.svgPath).replace(/\\/g, '/'),
      entities: res.manifest.entities,
    }, null, 2));
    return;
  }
  const g = res.manifest.grid;
  console.log(`\n================ [v3.4 scan-grid] map=${res.manifest.mapId} (${res.applied ? 'APPLY' : 'DRY-RUN'}) ================`);
  console.log(`  Grid: X∈[${g.minX}, ${g.maxX}]m, Z∈[${g.minZ}, ${g.maxZ}]m | step=${g.stepM}m (${g.cols}×${g.rows} cells)`);
  console.log(`  Discovered Entities: ${res.buildingCount} buildings + ${res.landscapeCount} landscapes = ${res.manifest.entities.length} total`);
  if (res.applied) {
    console.log(`  [WRITTEN] ${path.relative(REPO_ROOT, res.manifestPath).replace(/\\/g, '/')}`);
    console.log(`  [WRITTEN] ${path.relative(REPO_ROOT, res.svgPath).replace(/\\/g, '/')}`);
  } else {
    console.log('  [DRY-RUN] Re-run with --apply to write specs/world_manifest.json & specs/GRID_OVERVIEW.svg');
  }
  console.log('========================================================================\n');
}

async function cmdStatus(opts) {
  const res = await computeWorldStatus({
    map: opts.map || opts.campus || 'starter-template',
    writeMd: !opts['no-write'],
  });
  const jsonMode = String(opts.format || '').toLowerCase() === 'json';
  if (jsonMode) {
    console.log(JSON.stringify({
      command: 'status',
      mapId: res.mapId,
      overallPct: res.overallPct,
      buildingPct: res.buildingPct,
      landscapePct: res.landscapePct,
      totalEntities: res.totalEntities,
      buildingCount: res.buildingCount,
      landscapeCount: res.landscapeCount,
      doneCount: res.doneCount,
      nextRecommendedTarget: res.nextRecommendedTarget,
      grid: res.grid,
      statusMdPath: path.relative(REPO_ROOT, res.statusMdPath).replace(/\\/g, '/'),
      rows: res.rows,
    }, null, 2));
    return;
  }
  console.log('\n' + res.markdown);
  if (!opts['no-write']) {
    console.log(`STATUS_WRITTEN: ${path.relative(REPO_ROOT, res.statusMdPath).replace(/\\/g, '/')}`);
  }
}

async function cmdValidateBlueprint(opts) {
  const fileArg = String(opts.file || '').trim();
  const jsonMode = String(opts.format || '').toLowerCase() === 'json';
  if (!fileArg) {
    console.error('Usage: validate-blueprint --file=<path-to-blueprint.json> [--format=text|json]');
    process.exit(1);
  }
  const abs = path.resolve(REPO_ROOT, fileArg);
  const schemaPath = path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'blueprint-schema.js');
  if (!fs.existsSync(schemaPath)) {
    console.error('BLUEPRINT_SCHEMA_MISSING:', schemaPath);
    process.exit(1);
  }
  const { validateBuildingBlueprint } = await import(pathToFileURL(schemaPath).href);
  let data = null;
  try {
    data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    const out = { valid: false, file: fileArg, errors: [{ code: 'JSON_PARSE_ERROR', field: '$', message: err?.message || String(err), fixHint: 'Fix JSON syntax errors (trailing commas / unquoted keys).' }], warnings: [] };
    if (jsonMode) console.log(JSON.stringify(out, null, 2));
    else console.error('❌ [JSON_PARSE_ERROR]', out.errors[0].message);
    process.exit(1);
  }
  const result = validateBuildingBlueprint(data);
  if (jsonMode) {
    console.log(JSON.stringify({ file: path.relative(REPO_ROOT, abs).replace(/\\/g, '/'), ...result }, null, 2));
  } else {
    console.log(`BLUEPRINT_VALIDATE [${path.relative(REPO_ROOT, abs).replace(/\\/g, '/')}]: ${result.valid ? 'PASS' : 'FAIL'} (errors=${result.errors.length}, warnings=${result.warnings.length})`);
    for (const e of result.errors) console.error(`  ❌ [${e.code}] ${e.field}: ${e.message} -> Fix: ${e.fixHint}`);
    for (const w of result.warnings) console.warn(`  ⚠️ [${w.code}] ${w.field}: ${w.message}`);
  }
  process.exit(result.valid ? 0 : 1);
}

function cmdFastGate(opts) {
  const campus = String(opts.campus || '').trim().toLowerCase();
  const stage = String(opts.stage || '').trim().toLowerCase();
  const files = opts.files ? String(opts.files) : '';
  const skipCad = !!opts['skip-cad'] || !campus || campus === 'none';
  const jsonMode = String(opts.format || '').toLowerCase() === 'json';
  const tickets = [];
  const addTicket = (code, file, symbol, message, fixHint, severity = 'ERROR') => {
    tickets.push({ code, severity, file, symbol, message, fixHint });
    if (!jsonMode) console.error(`❌ [${code}] ${file}${symbol ? ':' + symbol : ''} — ${message}`);
  };

  if (!jsonMode) console.log(`\n=== [v3.4 Fast Gate] campus=${campus || 'N/A'} stage=${stage || 'any'} ===`);
  const vr = runNodeScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), files ? [`--file=${files}`] : [], { quiet: jsonMode });
  if (vr.status !== 0) {
    addTicket('STATIC_VERIFY_FAIL', files || 'all', 'verify_demo3d', 'Syntax, relative import, or static flicker rule failed.', 'Run `npm run verify` and fix reported syntax/import/material errors.');
  }
  let cadFailed = false;
  if (!skipCad) {
    const lr = runNodeScript(path.join(TOOLS_DIR, 'logic_gate.mjs'), [`--campus=${campus}`, '--static-only'], { quiet: jsonMode });
    if (lr.status !== 0) {
      cadFailed = true;
      addTicket('CAD_LOGIC_FAIL', `maps/${campus}`, 'logic_gate', 'CAD topology / elevation stack / overlap gate failed.', `Run logic_gate.mjs --campus=${campus} --static-only and fix elevation/overlap issues.`);
    }
  }

  if (campus && campus !== 'none') {
    const mf = resolveMapFiles(campus);
    const reqFns = REQUIRED_FACADE_FNS;
    const loaded = loadZoneContracts(campus);
    const contracts = loaded.zoneContracts;
    for (const e of loaded.errors) {
      addTicket('INVALID_ZONE_CONTRACT_JSON', `maps/${campus}/specs`, 'zone_contracts', e, 'Fix malformed JSON in specs/zone_contracts.json or specs/zones/*.contract.json.');
    }
    const strictBody = stage === '3bc' || stage === 'review';
    if (fs.existsSync(mf.zonesDir)) {
      for (const zf of fs.readdirSync(mf.zonesDir).filter((f) => f.endsWith('.js') && !/-env\.js$|-zone-registry\.js$/i.test(f))) {
        const relZf = path.relative(REPO_ROOT, path.join(mf.zonesDir, zf)).replace(/\\/g, '/');
        const txt = fs.readFileSync(path.join(mf.zonesDir, zf), 'utf8');
        const missing = reqFns.filter((fn) => !txt.includes(fn));
        if (missing.length) {
          addTicket('MISSING_FACADE_SUBBLOCK', relZf, missing.join(','), `Missing required 6-facade subblock(s): ${missing.join(', ')}`, 'Implement all 6 functions: buildFacade_South/North/East/West, buildRoof_And_Parapet, buildLocal_Landscape.');
        }
        if (strictBody) {
          if (/\/\/\s*TODO\(/.test(txt)) {
            addTicket('EMPTY_FACADE_STUB', relZf, 'TODO', 'Unresolved TODO(...) stub left in zone file.', 'Replace TODO(...) with substantive 3D geometry or buildBuildingFromBlueprint() calls.');
          }
          for (const fn of reqFns) {
            if (missing.includes(fn)) continue;
            const body = extractFunctionBody(txt, fn);
            if (body !== null && !isFacadeBodySubstantive(body)) {
              addTicket('EMPTY_FACADE_BODY', relZf, `${fn}()`, `${fn}() has no substantive geometry.`, `Add real 3D meshes / arch-kit calls / blueprint builder calls inside ${fn}().`);
            }
          }
        }
      }
    }
    if (loaded.sources.length > 0 && (stage === '2' || stage === '3a' || strictBody)) {
      for (const c of contracts) {
        if (!c || c.tier === 'ENV') continue;
        if (!Number.isFinite(c.minX) || !Number.isFinite(c.maxX) || !Number.isFinite(c.minZ) || !Number.isFinite(c.maxZ)) {
          addTicket('UNFILLED_ZONE_CONTRACT', `maps/${campus}/specs/zone_contracts.json`, c.id, `${c.id} bounds (minX/maxX/minZ/maxZ) are null.`, `Fill numeric minX, maxX, minZ, maxZ for zone "${c.id}".`);
        } else {
          const span = Math.max(Math.abs(c.maxX - c.minX), Math.abs(c.maxZ - c.minZ));
          const maxAllow = c.maxSpanM || (c.tier === 'L1' ? 180 : 220);
          if (span > maxAllow) {
            addTicket('ZONE_CONTRACT_TOO_COARSE', `maps/${campus}/specs/zone_contracts.json`, c.id, `${c.id} span=${span.toFixed(0)}m exceeds max ${maxAllow}m.`, `Subdivide zone "${c.id}" into smaller shards (<= ${maxAllow}m).`);
          }
        }
        if (strictBody && (!Array.isArray(c.buildingsOwned) || !c.buildingsOwned.length)) {
          addTicket('UNFILLED_ZONE_CONTRACT', `maps/${campus}/specs/zone_contracts.json`, c.id, `${c.id} buildingsOwned is empty.`, `Populate buildingsOwned array for zone "${c.id}".`);
        }
      }
    }
    if (strictBody && fs.existsSync(mf.specsDir)) {
      for (const bc of fs.readdirSync(mf.specsDir).filter((f) => f.endsWith('_breakdown.md'))) {
        const relBc = `specs/${bc}`;
        const txt = fs.readFileSync(path.join(mf.specsDir, bc), 'utf8');
        const [sec1 = '', sec2 = ''] = txt.split(/^##\s+二、/m);
        if (/<待填[^>]*>/.test(sec1.replace(/^>[^\n]*/gm, ''))) {
          addTicket('UNFILLED_FACADE_BREAKDOWN_CARD', relBc, 'Section1', `Unfilled <待填> placeholders in ${relBc} Section I.`, `Complete all 6 facade evidence rows in ${relBc} Section I.`);
        }
        if (stage === 'review') {
          const rev = sec2.match(/独立评审员\*{0,2}\s*[：:]\s*([^\r\n]+)/);
          if (!rev || !rev[1].trim() || /<待填/.test(rev[1])) {
            addTicket('REVIEW_SIGN_OFF_INCOMPLETE', relBc, 'Reviewer', `${relBc} missing independent reviewer signature.`, `Fill "独立评审员" in ${relBc} Section II.`);
          }
          for (const key of ['南立面', '北立面', '东立面', '西立面', '屋顶与紧邻景观']) {
            const line = sec2.split(/\r?\n/).find((ln) => ln.includes(`| **${key}`) || ln.includes(`| ${key}`));
            const verdict = line ? (line.split('|').map((s) => s.trim()).filter(Boolean)[3] || '') : '';
            if (/FAIL/i.test(verdict)) {
              addTicket('REVIEW_HAS_FAIL', relBc, key, `${relBc} ${key} verdict is FAIL.`, `Fix the defects noted for ${key} and re-verify with verify_shot --compare-ref.`);
            } else if (!/(PASS|L3待补拍)/i.test(verdict)) {
              addTicket('REVIEW_SIGN_OFF_INCOMPLETE', relBc, key, `${relBc} ${key} verdict is not signed (PASS or L3待补拍).`, `Complete independent 5-dimension review for ${key}.`);
            }
          }
          if (/L1实拍|L1/i.test(sec1.replace(/证据等级\s*\([^)]*\)/g, '')) && !/_compare\.png|compare_[^\s|]*\.png/i.test(sec2)) {
            addTicket('REVIEW_MISSING_COMPARE_REF', relBc, 'CompareImage', `${relBc} missing *_compare.png side-by-side evidence.`, `Run verify_shot.mjs --compare-ref and record the generated *_compare.png path in Section II.`);
          }
        }
      }
    }

    // Hard State-Machine Basemap & 2D Overlay Lock Verification (v4.2 Anti-Hallucination Gate)
    if (!opts['skip-basemap-lock'] && fs.existsSync(mf.specsDir)) {
      const svgPath = path.join(mf.specsDir, 'site-plan.svg');
      const baseLockPath = path.join(mf.specsDir, 'basemap_lock.json');
      const ovLockPath = path.join(mf.specsDir, 'site_overlay_lock.json');
      const hasSiteSvg = fs.existsSync(svgPath);
      const hasBaseLock = fs.existsSync(baseLockPath);
      if (hasSiteSvg || hasBaseLock || opts['require-basemap-lock']) {
        let baseLock = null;
        if (!hasBaseLock) {
          addTicket('BASEMAP_LOCK_MISSING', `maps/${campus}/specs/basemap_lock.json`, 'basemap-lock', 'Missing approved basemap_lock.json before 3D build.', `Run: campus_cli.mjs basemap-lock --campus=${campus} --base-map=<basemap.png> --approve`);
        } else {
          try { baseLock = JSON.parse(fs.readFileSync(baseLockPath, 'utf8')); }
          catch (err) { addTicket('BASEMAP_LOCK_INVALID', `maps/${campus}/specs/basemap_lock.json`, 'basemap-lock', String(err), 'Re-run basemap-lock.'); }
          if (baseLock) {
            if (!baseLock.approved) {
              addTicket('BASEMAP_LOCK_UNAPPROVED', `maps/${campus}/specs/basemap_lock.json`, 'approved', 'Basemap lock is not approved yet.', `Inspect 1:1 basemap alignment and run: campus_cli.mjs basemap-lock --campus=${campus} --approve`);
            }
            const bmAbs = baseLock.basemapFile ? path.resolve(REPO_ROOT, baseLock.basemapFile) : '';
            if (!bmAbs || !fs.existsSync(bmAbs)) {
              addTicket('BASEMAP_FILE_MISSING', baseLock.basemapFile || 'basemap', 'basemapFile', 'Locked basemap image file no longer exists.', 'Restore basemap image or re-run basemap-lock.');
            } else if (baseLock.basemapSha256 && sha256File(bmAbs) !== baseLock.basemapSha256) {
              addTicket('BASEMAP_HASH_STALE', baseLock.basemapFile, 'basemapSha256', 'Basemap image changed after lock was signed.', `Re-verify alignment and re-run basemap-lock --campus=${campus} --approve`);
            }
          }
        }
        if (hasSiteSvg) {
          if (!fs.existsSync(ovLockPath)) {
            addTicket('SITE_OVERLAY_LOCK_MISSING', `maps/${campus}/specs/site_overlay_lock.json`, 'compile-site', 'site-plan.svg has never passed 2D --overlay alignment against the locked basemap.', `Run: campus_cli.mjs compile-site --svg=${path.relative(REPO_ROOT, svgPath).replace(/\\/g, '/')} --overlay=<basemap> --min-align=0.70 --min-hardscape-iou=0.65`);
          } else {
            let ovLock = null;
            try { ovLock = JSON.parse(fs.readFileSync(ovLockPath, 'utf8')); }
            catch (err) { addTicket('SITE_OVERLAY_LOCK_INVALID', `maps/${campus}/specs/site_overlay_lock.json`, 'compile-site', String(err), 'Re-run compile-site --overlay.'); }
            if (ovLock) {
              if (!ovLock.pass) {
                addTicket('SITE_OVERLAY_LOCK_FAILED', `maps/${campus}/specs/site_overlay_lock.json`, 'pass', `2D overlay alignment failed (match=${ovLock.matchRatio}, outdoorHardscapeIoU=${ovLock.outdoorHardscapeIoU}).`, 'Fix site-plan.svg to match the locked basemap and re-run compile-site --overlay.');
              }
              const liveSvgHash = sha256File(svgPath);
              if (ovLock.sourceSha256 !== liveSvgHash) {
                addTicket('SITE_SVG_HASH_STALE', `maps/${campus}/specs/site-plan.svg`, 'sourceSha256', 'site-plan.svg was edited without re-running compile-site --overlay!', `Re-run compile-site --svg=${path.relative(REPO_ROOT, svgPath).replace(/\\/g, '/')} --overlay=${baseLock?.basemapFile || '<basemap>'} --emit-js=...`);
              }
              if (baseLock?.basemapSha256 && ovLock.basemapSha256 && ovLock.basemapSha256 !== baseLock.basemapSha256) {
                addTicket('SITE_BASEMAP_HASH_MISMATCH', `maps/${campus}/specs/site_overlay_lock.json`, 'basemapSha256', 'site_overlay_lock.json was checked against a different basemap than basemap_lock.json!', 'Re-run compile-site --overlay using the locked basemap.');
              }
            }
          }
        }
      }
    }

    // Persist machine-readable gate status for `campus_cli status`
    if (fs.existsSync(mf.dir)) {
      fs.mkdirSync(mf.specsDir, { recursive: true });
      const prevGate = fs.existsSync(path.join(mf.specsDir, 'last_gate_report.json'))
        ? (() => { try { return JSON.parse(fs.readFileSync(path.join(mf.specsDir, 'last_gate_report.json'), 'utf8')); } catch { return {}; } })()
        : {};
      fs.writeFileSync(path.join(mf.specsDir, 'last_gate_report.json'), JSON.stringify({
        updatedAt: new Date().toISOString(),
        campus,
        stage: stage || 'any',
        pass: tickets.length === 0,
        logicPass: vr.status === 0 && !cadFailed && tickets.length === 0,
        flickerPass: prevGate.flickerPass === true,
        failedCount: tickets.length,
        tickets,
      }, null, 2) + '\n', 'utf8');
    }
  }

  if (jsonMode) {
    console.log(JSON.stringify({
      command: 'fast-gate',
      campus: campus || null,
      stage: stage || 'any',
      result: tickets.length === 0 ? 'PASS' : 'FAIL',
      failedCount: tickets.length,
      tickets,
    }, null, 2));
  } else {
    console.log(`FAST_GATE_RESULT: ${tickets.length === 0 ? 'PASS' : 'FAIL'}`);
  }
  return tickets.length === 0 ? 0 : 1;
}

function cmdIterate(opts) {
  const campus = String(opts.campus || 'starter-template').toLowerCase();
  const round = Math.max(1, parseInt(String(opts.round || '1'), 10) || 1);
  const outDir = opts.out ? path.resolve(String(opts.out)) : path.join(os.tmpdir(), `campus-iterate-${campus}-r${round}`);
  if (round >= 4) console.warn('⚡ [3-ROUND CIRCUIT BREAKER] Stop hand-patching and audit Stage 2/3A upstream!');
  if (cmdFastGate({ campus, stage: '3bc' }) !== 0 && !opts['force-shot']) process.exit(1);
  const shotArgs = [`--campus=${campus}`, '--no-hud', round === 1 ? '--audit-top' : '--audit-4d', '--contact-sheet', `--out=${outDir}`];
  process.exit(runNodeScript(path.join(TOOLS_DIR, 'verify_shot.mjs'), shotArgs).status);
}

function cmdCheck(opts) {
  const campus = String(opts.campus || 'starter-template').toLowerCase();
  const all = !!opts['all-gates'];
  let fail = 0;
  let logicPass = true;
  let flickerPass = false;
  if (runNodeScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), []).status !== 0) { fail++; logicPass = false; }
  // Run basemap + overlay lock check inside fast-gate (--skip-cad because logic_gate runs right below)
  if (cmdFastGate({ campus, 'skip-cad': true }) !== 0) { fail++; logicPass = false; }
  const lgArgs = [`--campus=${campus}`, ...((all || opts['with-logic']) ? [] : ['--static-only'])];
  if (runNodeScript(path.join(TOOLS_DIR, 'logic_gate.mjs'), lgArgs).status !== 0) { fail++; logicPass = false; }
  if ((all || opts['with-xray']) && fs.existsSync(path.join(TOOLS_DIR, 'road_xray_gate.mjs'))) {
    if (runNodeScript(path.join(TOOLS_DIR, 'road_xray_gate.mjs'), [`--campus=${campus}`]).status !== 0) fail++;
  }
  if (all || opts['with-flicker']) {
    if (runNodeScript(path.join(TOOLS_DIR, 'flicker_gate.mjs'), [`--campus=${campus}`]).status !== 0) fail++;
    else flickerPass = true;
  }
  if (all && fs.existsSync(path.join(TOOLS_DIR, 'hygiene_scan.mjs'))) {
    if (runNodeScript(path.join(TOOLS_DIR, 'hygiene_scan.mjs'), []).status !== 0) fail++;
  }
  if (all && fs.existsSync(path.join(TOOLS_DIR, 'validate_dropins.mjs'))) {
    if (runNodeScript(path.join(TOOLS_DIR, 'validate_dropins.mjs'), []).status !== 0) fail++;
  }
  const mf = resolveMapFiles(campus);
  if ((all || opts['with-review']) && !opts['skip-review'] && fs.existsSync(mf.specsDir) && fs.readdirSync(mf.specsDir).some((f) => f.endsWith('_breakdown.md'))) {
    if (cmdFastGate({ campus, stage: 'review', 'skip-cad': true }) !== 0) fail++;
  }
  if (fs.existsSync(mf.dir)) {
    fs.mkdirSync(mf.specsDir, { recursive: true });
    fs.writeFileSync(path.join(mf.specsDir, 'last_gate_report.json'), JSON.stringify({
      updatedAt: new Date().toISOString(),
      campus,
      stage: all ? 'all-gates' : 'check',
      pass: fail === 0,
      logicPass,
      flickerPass,
      failedCount: fail,
      tickets: [],
    }, null, 2) + '\n', 'utf8');
  }
  console.log(`\nCHECK_OVERALL: ${fail === 0 ? 'PASS' : 'FAIL'}`);
  process.exit(fail === 0 ? 0 : 1);
}

function cmdDevlog(opts) {
  const logPath = path.join(REPO_ROOT, 'docs', 'DEVLOG.md');
  const summary = String(opts.summary || '').trim();
  if (!summary) { console.error('devlog requires --summary="..."'); process.exit(1); }
  const prev = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '# Development Log\n';
  const nums = [...prev.matchAll(/^##\s+#(\d+)/gm)].map((m) => parseInt(m[1], 10));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  const block = `\n\n## #${next} [${opts.author || 'Maintainer'}] [${opts.tag || 'Report'}] ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n- ${summary}\n- **Verified**: ${opts.verified || 'N/A'}\n- **Unverified**: ${opts.unverified || 'N/A'}\n`;
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, block, 'utf8');
  console.log('DEVLOG_APPENDED:', `#${next}`);
}

function cmdPublishGit(opts) {
  const dryRun = !opts.apply;
  const porcelain = gitOut(['status', '--porcelain']);
  const changed = porcelain ? porcelain.split(/\r?\n/).filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, '').replace(/\\/g, '/')) : [];
  const blocked = changed.filter((f) => FORBIDDEN_GIT_PATTERNS.some((re) => re.test(f)));
  console.log(`PUBLISH_GIT_GUARD | changed=${changed.length} | blocked=${blocked.length} | mode=${dryRun ? 'DRY-RUN' : 'APPLY'}`);
  if (blocked.length) { console.error('BLOCKED:', blocked); process.exit(1); }
  if (dryRun) { console.log('[DRY-RUN PASS]'); return; }
  if (!opts.msg) { console.error('MISSING --msg'); process.exit(1); }
  execFileSync('git', ['add', '-A'], { cwd: REPO_ROOT, stdio: 'inherit' });
  execFileSync('git', ['commit', '-m', String(opts.msg)], { cwd: REPO_ROOT, stdio: 'inherit' });
  if (opts.push) execFileSync('git', ['push'], { cwd: REPO_ROOT, stdio: 'inherit' });
}

const { cmd, opts, passthrough } = parseArgs(process.argv.slice(2));
if (cmd === 'help' || opts.help) cmdHelp();
else if (cmd === 'route') cmdRoute(opts);
else if (cmd === 'init-map') cmdInitMap(opts);
else if (cmd === 'init-game') cmdInitGame(opts);
else if (cmd === 'build-base') process.exit(runNodeScript(path.join(TOOLS_DIR, 'build_campus_base.mjs'), passthrough, { timeoutMs: 600_000 }).status);
else if (cmd === 'auto-align') process.exit(runNodeScript(path.join(TOOLS_DIR, 'auto_align_basemaps.mjs'), passthrough, { timeoutMs: 300_000 }).status);
else if (cmd === 'whitebox-exclude') process.exit(runNodeScript(path.join(TOOLS_DIR, 'add_whitebox_exclude.mjs'), passthrough).status);
else if (cmd === 'fetch-refs') process.exit(runNodeScript(path.join(TOOLS_DIR, 'fetch_landmark_refs.mjs'), passthrough).status);
else if (cmd === 'basemap-lock') cmdBasemapLock(opts);
else if (cmd === 'pano-ingest') process.exit(runNodeScript(path.join(TOOLS_DIR, 'pano_ingest.mjs'), passthrough).status);
else if (cmd === 'import-osm') await cmdImportOsm(opts);
else if (cmd === 'scan-grid') await cmdScanGrid(opts);
else if (cmd === 'status') await cmdStatus(opts);
else if (cmd === 'shard-zones') cmdShardZones(opts);
else if (cmd === 'compile-site') process.exit(runNodeScript(path.join(TOOLS_DIR, 'site_compiler_cli.mjs'), passthrough).status);
else if (cmd === 'validate-blueprint') await cmdValidateBlueprint(opts);
else if (cmd === 'fidelity-gate') process.exit(runNodeScript(path.join(TOOLS_DIR, 'building_fidelity_gate.mjs'), passthrough).status);
else if (cmd === 'fast-gate') process.exit(cmdFastGate(opts));
else if (cmd === 'road-xray') process.exit(runNodeScript(path.join(TOOLS_DIR, 'road_xray_gate.mjs'), passthrough).status);
else if (cmd === 'iterate') cmdIterate(opts);
else if (cmd === 'check') cmdCheck(opts);
else if (cmd === 'hygiene') process.exit(runNodeScript(path.join(TOOLS_DIR, 'hygiene_scan.mjs'), []).status);
else if (cmd === 'audit') process.exit(runNodeScript(path.join(TOOLS_DIR, 'audit_assets.mjs'), passthrough).status);
else if (cmd === 'devlog') cmdDevlog(opts);
else if (cmd === 'publish-git') cmdPublishGit(opts);
else { console.error('UNKNOWN_COMMAND:', cmd); cmdHelp(); process.exit(1); }
