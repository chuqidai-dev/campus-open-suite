#!/usr/bin/env node
/**
 * Cross-Platform Zero-Hardcoded Workflow v3.3 Unified CLI (campus_cli.mjs)
 * Works seamlessly in BOTH Monorepo (`campus-open-suite`) and Standalone (`campus-art-engine`) layouts!
 *
 * Subcommands:
 *   route        --task=tweak|zone|expand|parallel|new
 *   init-map     --id=<id> --name="<name>" [--dry-run] [--force]
 *   shard-zones  --map=<id> --zones="zoneA:L1,zoneB:L1,env:ENV" [--mode=full|incremental] [--dry-run|--apply]
 *   fast-gate    --campus=<id> [--stage=2|3a|3bc|review] [--files=...] [--skip-cad]
 *   iterate      --campus=<id> --round=<1|2|3> [--contact-sheet] [--out=<dir>]
 *   check        --campus=<id> [--all-gates] [--with-logic] [--with-flicker] [--with-review]
 *   hygiene      Run open-source security/privacy/brand hygiene scan
 *   devlog       --author=<name> --tag=<tag> --summary="..." --verified="..." --unverified="..."
 *   publish-git  --msg="..." [--apply] [--push]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { REPO_ROOT, TOOLS_DIR, MAPS_DIR, IS_MONOREPO, resolveMapFiles, loadZoneContracts } from './_env.mjs';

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

function runNodeScript(scriptPath, args = [], timeoutMs = 240_000) {
  const res = spawnSync(NODE_BIN, [scriptPath, ...args], { cwd: REPO_ROOT, stdio: 'inherit', timeout: timeoutMs });
  if (res.error?.code === 'ETIMEDOUT') {
    console.error(`COMMAND_TIMEOUT: ${path.basename(scriptPath)} exceeded ${timeoutMs / 1000}s`);
    return 124;
  }
  return res.status ?? 1;
}

function gitOut(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function extractFunctionBody(src, fnName) {
  const re = new RegExp(`function\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return null;
  let i = m.index + m[0].length, depth = 1, inStr = null, inLine = false, inBlock = false;
  const start = i;
  while (i < src.length && depth > 0) {
    const ch = src[i], next = src[i + 1];
    if (inLine) { if (ch === '\n') inLine = false; i++; continue; }
    if (inBlock) { if (ch === '*' && next === '/') { inBlock = false; i += 2; continue; } i++; continue; }
    if (inStr) { if (ch === '\\') { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === '/' && next === '/') { inLine = true; i += 2; continue; }
    if (ch === '/' && next === '*') { inBlock = true; i += 2; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; i++; continue; }
    if (ch === '{') depth++; else if (ch === '}') depth--;
    i++;
  }
  return depth === 0 ? src.slice(start, i - 1) : null;
}

function isFacadeBodySubstantive(body) {
  if (!body) return false;
  const cleaned = body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*new\s+THREE\.Group\s*\(\s*\)\s*;?/g, '')
    .replace(/[A-Za-z_$][\w$]*\.name\s*=\s*['"`][^'"`]*['"`]\s*;?/g, '')
    .replace(/void\s+[A-Za-z_$][\w$.]*\s*;?/g, '')
    .replace(/parent\.add\s*\([^)]*\)\s*;?/g, '')
    .replace(/return\s+[A-Za-z_$][\w$]*\s*;?/g, '')
    .replace(/[;\s{}]/g, '');
  if (cleaned.length < 8) return false;
  return /(\.\s*[A-Za-z_$][\w$]*\s*\(|new\s+[A-Za-z_$][\w$.]*\s*\(|[A-Za-z_$][\w$]*\s*\()/.test(cleaned);
}

function cmdHelp() {
  console.log(`Open-Source 3D Campus Workflow CLI (campus_cli.mjs · v3.3 Cross-Platform)
Usage: node ${path.relative(REPO_ROOT, path.join(TOOLS_DIR, 'campus_cli.mjs')).replace(/\\/g, '/')} <command> [options]

Commands:
  route        --task=tweak|zone|expand|parallel|new
  init-map     --id=<id> --name="<name>" [--dry-run] [--force]
  shard-zones  --map=<id> --zones="zoneA:L1,zoneB:L1,env:ENV" [--mode=full|incremental] [--dry-run|--apply]
  fast-gate    --campus=<id> [--stage=2|3a|3bc|review] [--files=...] [--skip-cad]
  iterate      --campus=<id> --round=<1|2|3> [--contact-sheet] [--out=<dir>]
  check        --campus=<id> [--all-gates] [--with-logic] [--with-flicker] [--with-review]
  hygiene      Open-source secret / privacy / hardcoded-path scanner
  devlog       Append verified entry to docs/DEVLOG.md
  publish-git  Pre-commit & pre-push safety guard (default dry-run)`);
}

function cmdRoute(opts) {
  const task = String(opts.task || 'parallel').trim().toLowerCase();
  const routes = {
    tweak: 'L0 Fast Tweak (<=1m): edit file -> fast-gate --files=<file> --skip-cad -> F5 inspect',
    zone: 'L1 Single-Zone Refinement: shard-zones --mode=incremental -> fill 6-facade card -> fast-gate --stage=3bc -> verify_shot --zone=<id> --compare-ref -> fast-gate --stage=review -> flicker_gate',
    expand: 'L2 District Expansion: audit(CP1) -> plan+shard-zones(--mode=incremental) -> fast-gate --stage=2 -> 3A skeleton(CP2) -> parallel 6-facade -> review(CP3) -> check --all-gates',
    parallel: 'L2 Large-Area Parallel High-Precision (v3.3 Recommended): audit(CP1) -> shard-zones --mode=full(~1 shard/35,000m^2) -> 3A freeze(CP2) -> N parallel 6-facade Workers -> independent Reviewer verify_shot --zone/--compare-ref + fast-gate --stage=review(CP3) -> check --all-gates',
    new: 'L2 Brand-New Map: init-map -> audit(CP1) -> shard-zones --mode=full -> 3A freeze(CP2) -> parallel 6-facade -> review(CP3) -> check --all-gates -> devlog',
  };
  if (!routes[task]) {
    console.error('INVALID_TASK: tweak | zone | expand | parallel | new');
    process.exit(1);
  }
  console.log(`\n================ v3.3 任务路由 (${task}) ================`);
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

function cmdFastGate(opts) {
  const campus = String(opts.campus || '').trim().toLowerCase();
  const stage = String(opts.stage || '').trim().toLowerCase();
  const files = opts.files ? String(opts.files) : '';
  const skipCad = !!opts['skip-cad'] || !campus || campus === 'none';
  let fail = 0;

  console.log(`\n=== [v3.3 Fast Gate] campus=${campus || 'N/A'} stage=${stage || 'any'} ===`);
  if (runNodeScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), files ? [`--file=${files}`] : []) !== 0) fail++;
  if (!skipCad && runNodeScript(path.join(TOOLS_DIR, 'logic_gate.mjs'), [`--campus=${campus}`, '--static-only']) !== 0) fail++;

  if (campus && campus !== 'none') {
    const mf = resolveMapFiles(campus);
    const reqFns = ['buildFacade_South', 'buildFacade_North', 'buildFacade_East', 'buildFacade_West', 'buildRoof_And_Parapet', 'buildLocal_Landscape'];
    const loaded = loadZoneContracts(campus);
    const contracts = loaded.zoneContracts;
    for (const e of loaded.errors) { console.error('❌ [INVALID_ZONE_CONTRACT_JSON]', e); fail++; }
    const strictBody = stage === '3bc' || stage === 'review';
    if (fs.existsSync(mf.zonesDir)) {
      for (const zf of fs.readdirSync(mf.zonesDir).filter((f) => f.endsWith('.js') && !/-env\.js$|-zone-registry\.js$/i.test(f))) {
        const txt = fs.readFileSync(path.join(mf.zonesDir, zf), 'utf8');
        const missing = reqFns.filter((fn) => !txt.includes(fn));
        if (missing.length) { console.error(`❌ [MISSING_FACADE_SUBBLOCK] ${zf}: ${missing.join(', ')}`); fail++; }
        if (strictBody) {
          if (/\/\/\s*TODO\(/.test(txt)) { console.error(`❌ [EMPTY_FACADE_STUB] ${zf} has unresolved TODO(...)`); fail++; }
          for (const fn of reqFns) {
            if (missing.includes(fn)) continue;
            const body = extractFunctionBody(txt, fn);
            if (body !== null && !isFacadeBodySubstantive(body)) {
              console.error(`❌ [EMPTY_FACADE_BODY] ${zf}:${fn}() has no substantive geometry`);
              fail++;
            }
          }
        }
      }
    }
    if (loaded.sources.length > 0 && (stage === '2' || stage === '3a' || strictBody)) {
      for (const c of contracts) {
        if (!c || c.tier === 'ENV') continue;
        if (!Number.isFinite(c.minX) || !Number.isFinite(c.maxX) || !Number.isFinite(c.minZ) || !Number.isFinite(c.maxZ)) {
          console.error(`❌ [UNFILLED_ZONE_CONTRACT] ${c.id} bounds are null`); fail++;
        } else {
          const span = Math.max(Math.abs(c.maxX - c.minX), Math.abs(c.maxZ - c.minZ));
          if (span > (c.maxSpanM || (c.tier === 'L1' ? 180 : 220))) {
            console.error(`❌ [ZONE_CONTRACT_TOO_COARSE] ${c.id} span=${span.toFixed(0)}m`); fail++;
          }
        }
        if (strictBody && (!Array.isArray(c.buildingsOwned) || !c.buildingsOwned.length)) {
          console.error(`❌ [UNFILLED_ZONE_CONTRACT] ${c.id} buildingsOwned is empty`); fail++;
        }
      }
    }
    if (strictBody && fs.existsSync(mf.specsDir)) {
      for (const bc of fs.readdirSync(mf.specsDir).filter((f) => f.endsWith('_breakdown.md'))) {
        const txt = fs.readFileSync(path.join(mf.specsDir, bc), 'utf8');
        const [sec1 = '', sec2 = ''] = txt.split(/^##\s+二、/m);
        if (/<待填[^>]*>/.test(sec1.replace(/^>[^\n]*/gm, ''))) {
          console.error(`❌ [UNFILLED_FACADE_BREAKDOWN_CARD] specs/${bc}`); fail++;
        }
        if (stage === 'review') {
          const rev = sec2.match(/独立评审员\*{0,2}\s*[：:]\s*([^\r\n]+)/);
          if (!rev || !rev[1].trim() || /<待填/.test(rev[1])) {
            console.error(`❌ [REVIEW_SIGN_OFF_INCOMPLETE] specs/${bc} missing reviewer signature`); fail++;
          }
          for (const key of ['南立面', '北立面', '东立面', '西立面', '屋顶与紧邻景观']) {
            const line = sec2.split(/\r?\n/).find((ln) => ln.includes(`| **${key}`) || ln.includes(`| ${key}`));
            const verdict = line ? (line.split('|').map((s) => s.trim()).filter(Boolean)[3] || '') : '';
            if (/FAIL/i.test(verdict)) { console.error(`❌ [REVIEW_HAS_FAIL] specs/${bc} ${key}`); fail++; }
            else if (!/(PASS|L3待补拍)/i.test(verdict)) { console.error(`❌ [REVIEW_SIGN_OFF_INCOMPLETE] specs/${bc} ${key}`); fail++; }
          }
          if (/L1实拍|L1/i.test(sec1.replace(/证据等级\s*\([^)]*\)/g, '')) && !/_compare\.png|compare_[^\s|]*\.png/i.test(sec2)) {
            console.error(`❌ [REVIEW_MISSING_COMPARE_REF] specs/${bc}`); fail++;
          }
        }
      }
    }
  }
  console.log(`FAST_GATE_RESULT: ${fail === 0 ? 'PASS' : 'FAIL'}`);
  return fail === 0 ? 0 : 1;
}

function cmdIterate(opts) {
  const campus = String(opts.campus || 'starter-template').toLowerCase();
  const round = Math.max(1, parseInt(String(opts.round || '1'), 10) || 1);
  const outDir = opts.out ? path.resolve(String(opts.out)) : path.join(os.tmpdir(), `campus-iterate-${campus}-r${round}`);
  if (round >= 4) console.warn('⚡ [3-ROUND CIRCUIT BREAKER] Stop hand-patching and audit Stage 2/3A upstream!');
  if (cmdFastGate({ campus, stage: '3bc' }) !== 0 && !opts['force-shot']) process.exit(1);
  const shotArgs = [`--campus=${campus}`, '--no-hud', round === 1 ? '--audit-top' : '--audit-4d', '--contact-sheet', `--out=${outDir}`];
  process.exit(runNodeScript(path.join(TOOLS_DIR, 'verify_shot.mjs'), shotArgs));
}

function cmdCheck(opts) {
  const campus = String(opts.campus || 'starter-template').toLowerCase();
  const all = !!opts['all-gates'];
  let fail = 0;
  if (runNodeScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), []) !== 0) fail++;
  const lgArgs = [`--campus=${campus}`, ...((all || opts['with-logic']) ? [] : ['--static-only'])];
  if (runNodeScript(path.join(TOOLS_DIR, 'logic_gate.mjs'), lgArgs) !== 0) fail++;
  if ((all || opts['with-flicker']) && runNodeScript(path.join(TOOLS_DIR, 'flicker_gate.mjs'), [`--campus=${campus}`]) !== 0) fail++;
  if (all && fs.existsSync(path.join(TOOLS_DIR, 'hygiene_scan.mjs'))) {
    if (runNodeScript(path.join(TOOLS_DIR, 'hygiene_scan.mjs'), []) !== 0) fail++;
  }
  if (all && fs.existsSync(path.join(TOOLS_DIR, 'validate_dropins.mjs'))) {
    if (runNodeScript(path.join(TOOLS_DIR, 'validate_dropins.mjs'), []) !== 0) fail++;
  }
  const mf = resolveMapFiles(campus);
  if ((all || opts['with-review']) && !opts['skip-review'] && fs.existsSync(mf.specsDir) && fs.readdirSync(mf.specsDir).some((f) => f.endsWith('_breakdown.md'))) {
    if (cmdFastGate({ campus, stage: 'review', 'skip-cad': true }) !== 0) fail++;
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
else if (cmd === 'shard-zones') cmdShardZones(opts);
else if (cmd === 'fast-gate') process.exit(cmdFastGate(opts));
else if (cmd === 'iterate') cmdIterate(opts);
else if (cmd === 'check') cmdCheck(opts);
else if (cmd === 'hygiene') process.exit(runNodeScript(path.join(TOOLS_DIR, 'hygiene_scan.mjs'), []));
else if (cmd === 'audit') process.exit(runNodeScript(path.join(TOOLS_DIR, 'audit_assets.mjs'), passthrough));
else if (cmd === 'devlog') cmdDevlog(opts);
else if (cmd === 'publish-git') cmdPublishGit(opts);
else { console.error('UNKNOWN_COMMAND:', cmd); cmdHelp(); process.exit(1); }
