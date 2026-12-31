#!/usr/bin/env node
/**
 * Workflow v3.3 Cross-Platform 11-Case Positive & Negative Automated Selftest
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, TOOLS_DIR, MAPS_DIR } from './_env.mjs';
import { acquireChromeLock, LOCK_PATH } from './chrome_lock.mjs';

const CLI = path.join(TOOLS_DIR, 'campus_cli.mjs');
const VERIFY_SHOT = path.join(TOOLS_DIR, 'verify_shot.mjs');
const LOGIC_GATE = path.join(TOOLS_DIR, 'logic_gate.mjs');
const NODE = process.execPath;
const TMP_ID = 'wf_selftest_tmp';
const TMP_MAP_DIR = path.join(MAPS_DIR, TMP_ID);
const TMP_OSM_ID = 'wf_osm_tmp';
const TMP_OSM_DIR = path.join(MAPS_DIR, TMP_OSM_ID);

const runScript = (script, args) => {
  const r = spawnSync(NODE, [script, ...args], { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { code: r.status ?? 1, out: `${r.stdout || ''}\n${r.stderr || ''}` };
};
const runCli = (args) => runScript(CLI, args);

let passed = 0, failed = 0;
const assertCase = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`  ✅ [PASS] ${name}`); }
  else { failed++; console.error(`  ❌ [FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
};

try {
  console.log('\n================ [Workflow v4.0 23-Case Planar-Partition, Overlay & Anti-Hallucination Selftest] ================');
  fs.rmSync(TMP_MAP_DIR, { recursive: true, force: true });
  fs.rmSync(TMP_OSM_DIR, { recursive: true, force: true });

  // T1: init-map + full mode coarse shard blocked
  const t1Init = runCli(['init-map', `--id=${TMP_ID}`, '--name=SelfTest Park']);
  const t1Coarse = runCli(['shard-zones', `--map=${TMP_ID}`, '--mode=full', '--zones=onlyone:L1,env:ENV', '--apply']);
  assertCase('T1 full mode blocks coarse sharding (SHARD_BLOCKED)', t1Init.code === 0 && t1Coarse.code !== 0 && t1Coarse.out.includes('SHARD_BLOCKED'), `code=${t1Coarse.code}`);

  // T2: full mode compliant 4 building shards + auto zone-registry.js
  const t2 = runCli(['shard-zones', `--map=${TMP_ID}`, '--mode=full', '--zones=hall:L1,lab:L1,dorm:L2,gate:L1,env:ENV', '--apply']);
  const hallFile = path.join(TMP_MAP_DIR, 'zones', `${TMP_ID}-hall.js`);
  const regFile = path.join(TMP_MAP_DIR, 'zones', `${TMP_ID}-zone-registry.js`);
  const zcPath = path.join(TMP_MAP_DIR, 'specs', 'zone_contracts.json');
  const hallSrc = fs.existsSync(hallFile) ? fs.readFileSync(hallFile, 'utf8') : '';
  const has6 = ['buildFacade_South', 'buildFacade_North', 'buildFacade_East', 'buildFacade_West', 'buildRoof_And_Parapet', 'buildLocal_Landscape'].every((f) => hallSrc.includes(f));
  assertCase('T2 full mode generates 6-facade shards + auto zone-registry.js', t2.code === 0 && has6 && fs.existsSync(regFile) && fs.existsSync(zcPath));

  // T3: incremental mode appends a new shard while preserving frozen bounds of prior shards
  const zcPre = JSON.parse(fs.readFileSync(zcPath, 'utf8'));
  Object.assign(zcPre.zoneContracts.find((c) => c.id === 'hall'), { minX: -40, maxX: 40, minZ: -30, maxZ: 30, buildingsOwned: ['MainHall'] });
  fs.writeFileSync(zcPath, JSON.stringify(zcPre, null, 2), 'utf8');
  const t3 = runCli(['shard-zones', `--map=${TMP_ID}`, '--mode=incremental', '--zones=annex:L1', '--apply']);
  const zcPost = JSON.parse(fs.readFileSync(zcPath, 'utf8'));
  const regSrc = fs.readFileSync(regFile, 'utf8');
  assertCase('T3 incremental merge preserves existing bounds & updates registry', t3.code === 0 && zcPost.zoneContracts.find((c) => c.id === 'hall')?.minX === -40 && regSrc.includes('buildZone_Annex'));

  // T4: fast-gate --stage=3bc blocks TODO stubs + unfilled breakdown card + null bounds
  const t4 = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=3bc', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T4 blocks EMPTY_FACADE_STUB + UNFILLED_ZONE_CONTRACT + UNFILLED_FACADE_BREAKDOWN_CARD', t4.code !== 0 && t4.out.includes('EMPTY_FACADE_STUB') && t4.out.includes('UNFILLED_ZONE_CONTRACT') && t4.out.includes('UNFILLED_FACADE_BREAKDOWN_CARD'));

  // T5: anti-laziness EMPTY_FACADE_BODY when TODO deleted with empty Group
  fs.writeFileSync(hallFile, hallSrc.replace(/\/\/\s*TODO\([^\n]*/g, '// stripped lazily'), 'utf8');
  const t5 = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=3bc', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T5 anti-laziness blocks EMPTY_FACADE_BODY', t5.code !== 0 && t5.out.includes('EMPTY_FACADE_BODY'));

  // T6: MISSING_FACADE_SUBBLOCK when North facade removed
  fs.writeFileSync(hallFile, hallSrc.replace(/buildFacade_North/g, 'buildFacade_Omitted'), 'utf8');
  const t6 = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=3bc', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T6 blocks MISSING_FACADE_SUBBLOCK', t6.code !== 0 && t6.out.includes('MISSING_FACADE_SUBBLOCK'));

  // T7: ZONE_CONTRACT_TOO_COARSE (>180m span)
  const zcData = JSON.parse(fs.readFileSync(zcPath, 'utf8'));
  for (const c of zcData.zoneContracts) {
    if (c.tier === 'ENV') continue;
    Object.assign(c, { minX: -200, maxX: 200, minZ: -40, maxZ: 40, buildingsOwned: [`Bldg_${c.id}`] });
  }
  fs.writeFileSync(zcPath, JSON.stringify(zcData, null, 2), 'utf8');
  const t7 = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=2', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T7 blocks ZONE_CONTRACT_TOO_COARSE', t7.code !== 0 && t7.out.includes('ZONE_CONTRACT_TOO_COARSE'));

  // T8: real geometry + Section I filled passes --stage=3bc, blocked by --stage=review
  const zDir = path.join(TMP_MAP_DIR, 'zones');
  for (const f of fs.readdirSync(zDir)) {
    if (f.endsWith('-zone-registry.js')) continue;
    const fp = path.join(zDir, f);
    let txt = f === `${TMP_ID}-hall.js` ? hallSrc : fs.readFileSync(fp, 'utf8');
    txt = txt.replace(/\/\/\s*TODO\([^\n]*/g, 'g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));');
    fs.writeFileSync(fp, txt, 'utf8');
  }
  for (const c of zcData.zoneContracts) {
    if (c.tier === 'ENV') continue;
    Object.assign(c, { minX: -40, maxX: 40, minZ: -30, maxZ: 30, buildingsOwned: [`Bldg_${c.id}`] });
  }
  fs.writeFileSync(zcPath, JSON.stringify(zcData, null, 2), 'utf8');
  const sDir = path.join(TMP_MAP_DIR, 'specs');
  for (const f of fs.readdirSync(sDir).filter((x) => x.endsWith('_breakdown.md'))) {
    const fp = path.join(sDir, f);
    const [s1, s2] = fs.readFileSync(fp, 'utf8').split(/^##\s+二、/m);
    fs.writeFileSync(fp, `${s1.replace(/<待填[^>]*>/g, 'L1实拍已核验')}## 二、${s2}`, 'utf8');
  }
  const t8a = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=3bc', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  const t8b = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=review', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T8 real geometry passes 3bc & unsigned review blocked by stage=review', t8a.code === 0 && t8b.code !== 0 && t8b.out.includes('REVIEW_SIGN_OFF_INCOMPLETE'), `3bc=${t8a.code} rev=${t8b.code}`);

  // T9: REVIEW_HAS_FAIL blocked, full PASS + *_compare.png passes
  for (const f of fs.readdirSync(sDir).filter((x) => x.endsWith('_breakdown.md'))) {
    const fp = path.join(sDir, f);
    let txt = fs.readFileSync(fp, 'utf8')
      .replace(/<待填独立评审ID>/g, 'IndependentReviewer_Test')
      .replace(/<待填 \*_compare\.png 路径>/g, 'review/hall_south_compare.png')
      .replace(/(\|\s*\*\*南立面[^|\n]*\|)\s*`<待填>`\s*\|\s*`<待填>`\s*\|\s*`<待填>`/g, '$1 12 bays | flat | FAIL')
      .replace(/`<待填>`/g, 'PASS');
    fs.writeFileSync(fp, txt, 'utf8');
  }
  const t9Fail = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=review', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  for (const f of fs.readdirSync(sDir).filter((x) => x.endsWith('_breakdown.md'))) {
    const fp = path.join(sDir, f);
    fs.writeFileSync(fp, fs.readFileSync(fp, 'utf8').replace(/\|\s*FAIL\s*\|/g, '| PASS |'), 'utf8');
  }
  const t9Pass = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=review', '--skip-cad', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  assertCase('T9 REVIEW_HAS_FAIL blocked & signed PASS + *_compare.png passes', t9Fail.code !== 0 && t9Fail.out.includes('REVIEW_HAS_FAIL') && t9Pass.code === 0, `fail=${t9Fail.code} pass=${t9Pass.code}`);

  // T10: verify_shot --zone --print-spec-only + logic_gate single-source contracts
  const t10Shot = runScript(VERIFY_SHOT, [`--campus=${TMP_ID}`, '--zone=hall', '--no-hud', '--print-spec-only']);
  let shotObj = null; try { shotObj = JSON.parse(t10Shot.out.trim()); } catch {}
  const t10Logic = runScript(LOGIC_GATE, [`--campus=${TMP_ID}`, '--static-only']);
  assertCase('T10 verify_shot --zone 5-view + noOcclusion & logic_gate single-source contracts', t10Shot.code === 0 && shotObj?.shots?.length === 5 && shotObj?.noOcclusion === true && t10Logic.code === 0);

  // T11: chrome_lock acquire & clean release
  const rel = await acquireChromeLock('selftest');
  const held = fs.existsSync(LOCK_PATH);
  rel();
  assertCase('T11 chrome_lock acquire & clean release', held && !fs.existsSync(LOCK_PATH));

  // T12: Zero-conflict per-zone drop-in contract file specs/zones/<id>.contract.json
  const perZoneDir = path.join(sDir, 'zones');
  fs.mkdirSync(perZoneDir, { recursive: true });
  fs.writeFileSync(path.join(perZoneDir, 'gym.contract.json'), JSON.stringify({
    id: 'gym', groupName: 'Zone_Gym', tier: 'L1', ownerFile: 'zones/gym.js',
    buildingsOwned: ['Campus Gym'], maxBuildingsAllowed: 2, maxSpanM: 180,
    minX: -60, maxX: -10, minZ: -55, maxZ: -15, margin: 1.5, elevationBase: 0.24, compareRefs: [],
  }, null, 2), 'utf8');
  const t12Shot = runScript(VERIFY_SHOT, [`--campus=${TMP_ID}`, '--zone=gym', '--no-hud', '--print-spec-only']);
  let t12Obj = null; try { t12Obj = JSON.parse(t12Shot.out.trim()); } catch {}
  const t12Logic = runScript(LOGIC_GATE, [`--campus=${TMP_ID}`, '--static-only']);
  assertCase('T12 per-zone drop-in contract specs/zones/gym.contract.json loaded without touching zone_contracts.json', t12Shot.code === 0 && t12Obj?.shots?.length === 5 && t12Logic.code === 0);

  // T13: v3.4 scan-grid generates specs/world_manifest.json + specs/GRID_OVERVIEW.svg with buildings & landscapes
  const t13 = runCli(['scan-grid', `--map=${TMP_ID}`, '--grid=50', '--apply', '--format=json']);
  let t13Obj = null; try { t13Obj = JSON.parse(t13.out.trim()); } catch {}
  const manifestAbs = path.join(sDir, 'world_manifest.json');
  const gridSvgAbs = path.join(sDir, 'GRID_OVERVIEW.svg');
  assertCase(
    'T13 scan-grid writes specs/world_manifest.json + GRID_OVERVIEW.svg with grid cells & entities',
    t13.code === 0 && t13Obj?.applied === true && t13Obj?.buildingCount >= 4 && t13Obj?.landscapeCount >= 1
      && fs.existsSync(manifestAbs) && fs.existsSync(gridSvgAbs) && fs.readFileSync(gridSvgAbs, 'utf8').includes('<svg'),
    `code=${t13.code} b=${t13Obj?.buildingCount} l=${t13Obj?.landscapeCount}`
  );

  // T14: v3.4 status computes machine-verified S0-S5 progression & writes specs/WORLD_STATUS.md
  const t14 = runCli(['status', `--map=${TMP_ID}`, '--format=json']);
  let t14Obj = null; try { t14Obj = JSON.parse(t14.out.trim()); } catch {}
  const hallRow = t14Obj?.rows?.find((r) => r.id === 'hall');
  const statusMdAbs = path.join(sDir, 'WORLD_STATUS.md');
  assertCase(
    'T14 status computes accurate S5 100% locked hall + writes specs/WORLD_STATUS.md progress table',
    t14.code === 0 && hallRow?.stageCode === 'S5' && hallRow?.pct === 100 && hallRow?.locked === true
      && fs.existsSync(statusMdAbs) && fs.readFileSync(statusMdAbs, 'utf8').includes('| 全区汇总 |') === false
      && fs.readFileSync(statusMdAbs, 'utf8').includes('**全区汇总**'),
    `hall=${JSON.stringify(hallRow)}`
  );

  // T15: v3.4 fast-gate --format=json outputs structured JSON fix tickets (negative + positive)
  const badHallBackup = fs.readFileSync(hallFile, 'utf8');
  fs.writeFileSync(hallFile, badHallBackup.replace(/buildFacade_West/g, 'buildFacade_MissingWest'), 'utf8');
  const t15Fail = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=3bc', '--skip-cad', '--format=json', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  let t15FailObj = null; try { t15FailObj = JSON.parse(t15Fail.out.trim()); } catch {}
  fs.writeFileSync(hallFile, badHallBackup, 'utf8');
  const t15Pass = runCli(['fast-gate', `--campus=${TMP_ID}`, '--stage=review', '--skip-cad', '--format=json', `--files=${path.relative(REPO_ROOT, hallFile).replace(/\\/g, '/')}`]);
  let t15PassObj = null; try { t15PassObj = JSON.parse(t15Pass.out.trim()); } catch {}
  assertCase(
    'T15 fast-gate --format=json emits actionable fixHint tickets on fail & PASS JSON on green',
    t15Fail.code !== 0 && t15FailObj?.result === 'FAIL' && Array.isArray(t15FailObj?.tickets)
      && t15FailObj.tickets.some((t) => t.code === 'MISSING_FACADE_SUBBLOCK' && typeof t.fixHint === 'string' && t.fixHint.length > 10)
      && t15Pass.code === 0 && t15PassObj?.result === 'PASS' && t15PassObj?.failedCount === 0,
    `failCode=${t15Fail.code} passCode=${t15Pass.code}`
  );

  // T16: v3.4 validate-blueprint passes all 4 golden recipes & blocks broken blueprint with fixHint
  const bpDir = path.join(REPO_ROOT, 'packages', 'world-kits', 'blueprints');
  const bpFiles = fs.readdirSync(bpDir).filter((f) => f.endsWith('.blueprint.json'));
  const bpResults = bpFiles.map((f) => {
    const r = runCli(['validate-blueprint', `--file=packages/world-kits/blueprints/${f}`, '--format=json']);
    let o = null; try { o = JSON.parse(r.out.trim()); } catch {}
    return { f, code: r.code, valid: o?.valid === true };
  });
  const badBpPath = path.join(sDir, 'bad_test.blueprint.json');
  fs.writeFileSync(badBpPath, JSON.stringify({
    schemaVersion: 'campus-blueprint/v1', id: 'bad_bldg', name: 'Bad', style: 'nonexistent_style',
    footprint: { cx: 0, cz: 0, width: 2, depth: 20, floors: 20, floorH: 3.5 },
    facades: { south: { style: 'recessed_bays', bays: 4 } }, // missing north/east/west!
    roof: { style: 'hollow_parapet' },
    localLandscape: {},
  }, null, 2), 'utf8');
  const t16Bad = runCli(['validate-blueprint', `--file=${path.relative(REPO_ROOT, badBpPath).replace(/\\/g, '/')}`, '--format=json']);
  let t16BadObj = null; try { t16BadObj = JSON.parse(t16Bad.out.trim()); } catch {}
  assertCase(
    'T16 validate-blueprint passes all 4 golden JSON recipes & blocks malformed blueprint with fixHints',
    bpFiles.length >= 4 && bpResults.every((x) => x.code === 0 && x.valid)
      && t16Bad.code !== 0 && t16BadObj?.valid === false
      && t16BadObj?.errors?.some((e) => e.code === 'BLUEPRINT_MISSING_FACADE' && e.fixHint),
    `golden=${JSON.stringify(bpResults)} badErrs=${t16BadObj?.errors?.length}`
  );

  // T17: v3.4 buildBuildingFromBlueprint compiles all 4 golden JSON blueprints into real 3D Three.js groups with #768 glass & receiveShadow=false hedges
  const { buildBuildingFromBlueprint } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-blueprint-builder.js')).href);
  const THREE = await import(pathToFileURL(path.join(REPO_ROOT, 'vendor', 'three', 'build', 'three.module.js')).href);
  let allCompiledOk = true;
  let compileDetail = '';
  for (const f of bpFiles) {
    const bp = JSON.parse(fs.readFileSync(path.join(bpDir, f), 'utf8'));
    const host = new THREE.Group();
    const colliders = [];
    const built = buildBuildingFromBlueprint(host, bp, { addCollider: (...a) => colliders.push(a) });
    let meshCount = 0, glassTagged = 0, hedgeOk = true, hedgeCount = 0;
    built.group.traverse((obj) => {
      if (obj.isMesh) {
        meshCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m?.userData?._isWindowGlass || m?.userData?._isSkylightGlass) glassTagged++;
        }
        if (obj.userData?._isCampusHedge) {
          hedgeCount++;
          if (obj.receiveShadow !== false) hedgeOk = false;
        }
      }
    });
    const subOk = ['Sub_Facade_South', 'Sub_Facade_North', 'Sub_Facade_East', 'Sub_Facade_West', 'Sub_Roof', 'Sub_LocalLandscape']
      .every((n) => !!built.subGroups?.[n]);
    if (!(subOk && meshCount > 0 && glassTagged > 0 && hedgeOk && colliders.length >= 1)) {
      allCompiledOk = false;
      compileDetail += `${f}(sub=${subOk},mesh=${meshCount},glass=${glassTagged},hedgeOk=${hedgeOk},col=${colliders.length}) `;
    }
  }
  assertCase('T17 buildBuildingFromBlueprint compiles all 4 golden recipes with 6 subblocks, #768 glass & zero-shadow hedges', allCompiledOk, compileDetail);

  // T18: Clean purified feishu-adapter runtime contract + art-engine zero-upward-dep hygiene gate
  const { createRequire } = await import('node:module');
  const reqCjs = createRequire(import.meta.url);
  const { createFeishuBridge, parseBitableRecord } = reqCjs(path.join(REPO_ROOT, 'packages', 'activities-system', 'server', 'adapters', 'feishu-adapter.js'));
  const fb = createFeishuBridge({ webhookUrl: '', adminSecret: 'test-secret-0123456789abcdef' });
  const tok = fb.signToken({ uid: 'u1', role: 'reviewer' }, 120);
  const dec1 = fb.verifyToken(tok);
  fb.revokeAllTokens();
  const dec2 = fb.verifyToken(tok);
  const parsedRec = parseBitableRecord({ record_id: 'rec_1', fields: { '标题': '春季音乐会', '分类': '演出', '地点': '大礼堂', '关键词': '音乐, 演出' } });
  const skipCard = await fb.sendWebhookCard({ title: 'Test' });
  const hygRes = runScript(path.join(TOOLS_DIR, 'hygiene_scan.mjs'), []);
  assertCase(
    'T18 purified feishu-adapter token/bitable contract + hygiene_scan layered arch gate PASS',
    dec1?.uid === 'u1' && dec2 === null && parsedRec.title === '春季音乐会' && parsedRec.keywords.length === 2
      && skipCard.skipped === true && hygRes.code === 0,
    `dec1=${dec1?.uid} dec2=${dec2} hyg=${hygRes.code}`
  );

  // T19: v3.5 import-osm end-to-end GeoJSON -> runnable drop-in map + CAD logic_gate + blueprints + grid + status + 3D world build
  const t19 = runCli([
    'import-osm',
    '--file=packages/workflow-tools/examples/sample-campus.geojson',
    `--map=${TMP_OSM_ID}`,
    '--name=OSM Demo Campus',
    '--grid=50',
    '--apply',
    '--force',
    '--format=json',
  ]);
  let t19Obj = null; try { t19Obj = JSON.parse(t19.out.trim()); } catch {}
  const t19Logic = runScript(LOGIC_GATE, [`--campus=${TMP_OSM_ID}`, '--static-only']);
  const t19Dropin = runScript(path.join(TOOLS_DIR, 'validate_dropins.mjs'), []);
  let osmWorldBuilt = false;
  let osmMeshes = 0, osmColliders = 0;
  if (fs.existsSync(path.join(TMP_OSM_DIR, `${TMP_OSM_ID}-world.js`))) {
    const wMod = await import(`${pathToFileURL(path.join(TMP_OSM_DIR, `${TMP_OSM_ID}-world.js`)).href}?t=${Date.now()}`);
    const built = wMod.buildWfOsmTmpWorld();
    built.root.traverse((o) => { if (o.isMesh) osmMeshes++; });
    osmColliders = built.colliders?.length || 0;
    osmWorldBuilt = osmMeshes >= 8 && osmColliders >= 4;
  }
  assertCase(
    'T19 import-osm GeoJSON generates valid drop-in map, honest 3A whiteboxes, grid, status & runnable 3D world',
    t19.code === 0 && t19Obj?.counts?.buildings === 4 && t19Obj?.counts?.waterBodies === 1 && t19Obj?.counts?.roads === 2
      && t19Logic.code === 0 && t19Dropin.code === 0 && osmWorldBuilt
      && fs.existsSync(path.join(TMP_OSM_DIR, 'specs', 'GRID_OVERVIEW.svg'))
      && fs.existsSync(path.join(TMP_OSM_DIR, 'specs', 'WORLD_STATUS.md')),
    `code=${t19.code} logic=${t19Logic.code} dropin=${t19Dropin.code} meshes=${osmMeshes} cols=${osmColliders}`
  );

  // T21: Anti-hallucination hard locks (import-osm stays at S2 40% whitebox_3a; L3 ornate blocked; L1 missing evidenceRef blocked)
  const osmBp0 = JSON.parse(fs.readFileSync(path.join(TMP_OSM_DIR, 'specs', 'blueprints', 'central_library.blueprint.json'), 'utf8'));
  const osmStatusRes = runCli(['status', `--map=${TMP_OSM_ID}`, '--format=json']);
  let osmStatusObj = null; try { osmStatusObj = JSON.parse(osmStatusRes.out.trim()); } catch {}
  const osmBldgRow = osmStatusObj?.rows?.find((r) => r.id === 'central_library');
  const l3HallucPath = path.join(sDir, 'l3_halluc.blueprint.json');
  fs.writeFileSync(l3HallucPath, JSON.stringify({
    schemaVersion: 'campus-blueprint/v2', id: 'l3_halluc', name: 'Hallucinated Hall', style: 'neoclassical_stone',
    footprint: { cx: 0, cz: 0, width: 30, depth: 20, floors: 3, floorH: 3.6 },
    facades: {
      south: { style: 'arched_bays', bays: 5, evidenceTier: 'L3', pediment: { span: 18, height: 3.5 } },
      north: { style: 'recessed_bays', bays: 5, evidenceTier: 'L1' }, // missing evidenceRef!
      east: { style: 'recessed_bays', bays: 3, evidenceTier: 'L2' },
      west: { style: 'recessed_bays', bays: 3, evidenceTier: 'L2' },
    },
    roof: { style: 'hollow_parapet' },
    localLandscape: {},
  }, null, 2), 'utf8');
  const t21Bad = runCli(['validate-blueprint', `--file=${path.relative(REPO_ROOT, l3HallucPath).replace(/\\/g, '/')}`, '--format=json']);
  let t21BadObj = null; try { t21BadObj = JSON.parse(t21Bad.out.trim()); } catch {}
  const hasL3Block = t21BadObj?.errors?.some((e) => e.code === 'BLUEPRINT_L3_HALLUCINATION_BLOCKED');
  const hasL1RefBlock = t21BadObj?.errors?.some((e) => e.code === 'BLUEPRINT_L1_MISSING_EVIDENCE_REF');
  assertCase(
    'T21 anti-hallucination hard locks: import-osm stays S2 40% whitebox_3a; L3 ornate & L1 missing evidenceRef blocked',
    osmBp0.draftStage === 'whitebox_3a' && osmBldgRow?.stageCode === 'S2' && osmBldgRow?.pct === 40
      && t21Bad.code !== 0 && hasL3Block && hasL1RefBlock,
    `stage=${osmBldgRow?.stageCode}/${osmBldgRow?.pct} l3Blk=${hasL3Block} l1Blk=${hasL1RefBlock}`
  );

  // T20: v3.5 campus-blueprint/v2 multi-wing complex + neoclassical pediment + skybridges + negative v2 validation
  const v2Complex = JSON.parse(fs.readFileSync(path.join(bpDir, 'v2-courtyard-teaching-complex.blueprint.json'), 'utf8'));
  const v2Hall = JSON.parse(fs.readFileSync(path.join(bpDir, 'v2-grand-neoclassical-hall.blueprint.json'), 'utf8'));
  const cCols = [], hCols = [];
  const builtComplex = buildBuildingFromBlueprint(new THREE.Group(), v2Complex, { addCollider: (...a) => cCols.push(a) });
  const builtHall = buildBuildingFromBlueprint(new THREE.Group(), v2Hall, { addCollider: (...a) => hCols.push(a) });
  let hasPediment = false;
  builtHall.group.traverse((o) => { if (o.name === 'Neoclassical_Pediment') hasPediment = true; });
  const badV2Path = path.join(sDir, 'bad_v2.blueprint.json');
  fs.writeFileSync(badV2Path, JSON.stringify({
    schemaVersion: 'campus-blueprint/v2', id: 'bad_v2', name: 'Bad V2', style: 'modern_glass',
    footprint: { cx: 0, cz: 0 },
    wings: [{ id: 'w1', offsetX: 0, offsetZ: 0, width: 20, depth: 12, floors: 3, floorH: 3.5, facades: { south: { style: 'recessed_bays', bays: 4 } }, roof: { style: 'hollow_parapet' } }],
    bridges: [{ x: 0, z: 0, length: 10, width: 4, y: 5, axis: 'diag' }],
    localLandscape: {},
  }, null, 2), 'utf8');
  const t20Bad = runCli(['validate-blueprint', `--file=${path.relative(REPO_ROOT, badV2Path).replace(/\\/g, '/')}`, '--format=json']);
  let t20BadObj = null; try { t20BadObj = JSON.parse(t20Bad.out.trim()); } catch {}
  assertCase(
    'T20 campus-blueprint/v2 compiles multi-wing complex (3 wings, 2 skybridges) & pediment hall + blocks invalid v2',
    builtComplex.stats.wings === 3 && builtComplex.stats.bridges === 2 && cCols.length >= 3
      && builtHall.stats.wings === 3 && hasPediment && hCols.length >= 3
      && t20Bad.code !== 0 && t20BadObj?.errors?.some((e) => e.code === 'BLUEPRINT_BAD_BRIDGE_AXIS'),
    `cWings=${builtComplex.stats.wings} cBridges=${builtComplex.stats.bridges} ped=${hasPediment} bad=${t20Bad.code}`
  );

  // T22: v4.0 SitePlanCompiler (site-plan/v1) 2D planar partition -> watertight auto-curbs + constraint solver hard-gate
  const {
    parseSvgToSitePlan,
    compileSitePlanToThree,
  } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-site-compiler.js')).href);
  const sampleSvgPath = path.join(REPO_ROOT, 'packages', 'workflow-tools', 'examples', 'sample-site-plan.svg');
  const sitePreviewPng = path.join(sDir, 'site_preview.png');
  const t22Good = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, sampleSvgPath).replace(/\\/g, '/')}`,
    `--preview=${path.relative(REPO_ROOT, sitePreviewPng).replace(/\\/g, '/')}`,
    '--format=json',
  ]);
  let t22GoodObj = null; try { t22GoodObj = JSON.parse(t22Good.out.trim()); } catch {}
  const svgPlan = parseSvgToSitePlan(fs.readFileSync(sampleSvgPath, 'utf8'), { id: 'selftest_site', cellSize: 0.20 });
  svgPlan.bounds = { minX: -74, maxX: 44, minZ: -90, maxZ: -28 };
  svgPlan.props = [
    { id: 'bad_bollard', kind: 'bollard', x: -14.5, z: -56.0 },
    { id: 'bad_bike', kind: 'bike', x: -50.0, z: -69.5 },
    { id: 'good_bollard', kind: 'bollard', x: -14.5, z: -50.5 },
    { id: 'good_bike', kind: 'bike', x: -64.5, z: -74.1 },
    { id: 'good_tree', kind: 'tree', x: -16.3, z: -38.2 },
  ];
  const badSitePlanPath = path.join(sDir, 'bad_site.json');
  fs.writeFileSync(badSitePlanPath, JSON.stringify(svgPlan, null, 2), 'utf8');
  const t22Bad = runCli([
    'compile-site',
    `--plan=${path.relative(REPO_ROOT, badSitePlanPath).replace(/\\/g, '/')}`,
    '--format=json',
  ]);
  let t22BadObj = null; try { t22BadObj = JSON.parse(t22Bad.out.trim()); } catch {}
  const siteRoot = new THREE.Group();
  const { group: siteGrp, compiled: siteCompiled } = compileSitePlanToThree(siteRoot, svgPlan, { baseY: 0.108 });
  const caughtBollard = t22BadObj?.violations?.some((v) => v.id === 'bad_bollard' && v.reason === 'PROP_IN_ASPHALT_ROAD');
  const caughtBike = t22BadObj?.violations?.some((v) => v.id === 'bad_bike' && String(v.reason || '').startsWith('BIKE_CLIPS_HEDGE'));
  const validPropsOk = siteCompiled.propResults.filter((r) => r.ok).length === 3;
  assertCase(
    'T22 site-plan/v1 compiles SVG -> 2D planar partition + watertight auto-curbs + 3D group + blocks road/hedge prop violations',
    t22Good.code === 0 && t22GoodObj?.result === 'PASS' && (t22GoodObj?.autoCurbLoops || 0) >= 3
      && fs.existsSync(sitePreviewPng) && fs.statSync(sitePreviewPng).size > 1000
      && siteGrp.children.length >= 4 && validPropsOk
      && t22Bad.code !== 0 && caughtBollard && caughtBike,
    `good=${t22Good.code} loops=${t22GoodObj?.autoCurbLoops} children=${siteGrp.children.length} bad=${t22Bad.code} bollard=${caughtBollard} bike=${caughtBike}`
  );

  // T23: v4.0 2D basemap --overlay alignment + hard-block misaligned SVG + starter-template full SVG->3D & Blueprint v2 pipeline
  const starterSpecs = path.join(MAPS_DIR, 'starter-template', 'specs');
  const starterSvg = path.join(starterSpecs, 'site-plan.svg');
  const starterBasemap = path.join(starterSpecs, 'basemap_orthophoto.png');
  const t23OverlayOut = path.join(sDir, 'starter_t23_overlay.png');
  const t23EmitJs = path.join(sDir, 'starter_t23_site.js');
  const t23Pass = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, starterSvg).replace(/\\/g, '/')}`,
    `--overlay=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`,
    `--out-overlay=${path.relative(REPO_ROOT, t23OverlayOut).replace(/\\/g, '/')}`,
    `--emit-js=${path.relative(REPO_ROOT, t23EmitJs).replace(/\\/g, '/')}`,
    '--min-align=0.85',
    '--cell=0.25',
    '--no-lock',
    '--format=json',
  ]);
  let t23PassObj = null; try { t23PassObj = JSON.parse(t23Pass.out.trim()); } catch {}
  // Negative overlay test: deliberately shift overlay bounds by 45m -> must fail alignment hard gate!
  const t23MisOverlayOut = path.join(sDir, 'starter_t23_mis_overlay.png');
  const t23Misaligned = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, starterSvg).replace(/\\/g, '/')}`,
    `--overlay=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`,
    `--out-overlay=${path.relative(REPO_ROOT, t23MisOverlayOut).replace(/\\/g, '/')}`,
    '--overlay-bounds=-60,-30,150,137',
    '--min-align=0.85',
    '--cell=0.5',
    '--no-lock',
    '--format=json',
  ]);
  let t23MisObj = null; try { t23MisObj = JSON.parse(t23Misaligned.out.trim()); } catch {}
  // Verify starter-template blueprints pass validate-blueprint & match starter-blueprints.js
  const bpLibPath = path.join(starterSpecs, 'blueprints', 'academic-library.blueprint.json');
  const bpPavPath = path.join(starterSpecs, 'blueprints', 'cultural-pavilion.blueprint.json');
  const t23Bp1 = runCli(['validate-blueprint', `--file=${path.relative(REPO_ROOT, bpLibPath).replace(/\\/g, '/')}`, '--format=json']);
  const t23Bp2 = runCli(['validate-blueprint', `--file=${path.relative(REPO_ROOT, bpPavPath).replace(/\\/g, '/')}`, '--format=json']);
  const { STARTER_BLUEPRINTS } = await import(pathToFileURL(path.join(MAPS_DIR, 'starter-template', 'starter-blueprints.js')).href);
  const bpSynced = JSON.stringify(STARTER_BLUEPRINTS[0]) === JSON.stringify(JSON.parse(fs.readFileSync(bpLibPath, 'utf8')))
    && JSON.stringify(STARTER_BLUEPRINTS[1]) === JSON.stringify(JSON.parse(fs.readFileSync(bpPavPath, 'utf8')));
  assertCase(
    'T23 compile-site --overlay blends basemap (<0.5s, match>=85%, 3 curbs), blocks shifted basemap & validates starter-template v4.0 pipeline',
    t23Pass.code === 0 && t23PassObj?.result === 'PASS' && t23PassObj?.autoCurbLoops === 3
      && (t23PassObj?.overlayMetrics?.matchRatio || 0) >= 0.85
      && fs.existsSync(t23OverlayOut) && fs.statSync(t23OverlayOut).size > 2000
      && fs.existsSync(t23EmitJs)
      && t23Misaligned.code !== 0 && t23MisObj?.result === 'FAIL'
      && t23Bp1.code === 0 && t23Bp2.code === 0 && bpSynced,
    `pass=${t23Pass.code} loops=${t23PassObj?.autoCurbLoops} match=${t23PassObj?.overlayMetrics?.matchRatio} mis=${t23Misaligned.code}/${t23MisObj?.overlayMetrics?.matchRatio} bp=${t23Bp1.code}/${t23Bp2.code} sync=${bpSynced}`
  );

  // T24: v4.1 Spatial topology hard gates (6 rules: half-dead-end, facility overlap, bridge dry overhang, bench alignment, isolated door, circle-chops-bridge/rect)
  const {
    auditRoadNetworkLogic,
    auditPathsVsFacilities,
    auditBridgeDryLandOverhang,
    auditBenchesAlignment,
    auditDoorsAndPlazaOverlap,
  } = await import(pathToFileURL(path.join(TOOLS_DIR, 'spatial_logic_rules.mjs')).href);

  // 1) Half-dead-end: oblique corner stub fails, orthogonal full-width weld passes
  const rectPlaza = { id: 'forecourt', cx: 0, cz: 0, radius: 10, skipCircle: true, poly: [[-6, -6], [6, -6], [6, 6], [-6, 6]] };
  const badHalfEnd = auditRoadNetworkLogic({
    plazas: [rectPlaza],
    paths: [{ id: 'oblique_stub', width: 2.8, pts: [[6.4, 5.8], [16, 14]] }],
  });
  const goodFullWeld = auditRoadNetworkLogic({
    plazas: [rectPlaza],
    paths: [{ id: 'ortho_weld', width: 2.8, pts: [[5.8, 0.0], [16, 0.0], [16, 0.0]] }],
  });
  const t24HalfEndOk = badHalfEnd.errors.some((e) => e.code === 'PATH_HALF_DEAD_END')
    && !goodFullWeld.errors.some((e) => e.code === 'PATH_HALF_DEAD_END');

  // 2) Path vs sports facility overlap
  const court = { id: 'court_a', minX: 10, maxX: 26, minZ: 10, maxZ: 34 };
  const badCourtPath = auditPathsVsFacilities({
    paths: [{ id: 'bad_jog', width: 3.0, pts: [[0, 10.2], [30, 10.2]] }],
    facilities: [court],
  });
  const goodCourtPath = auditPathsVsFacilities({
    paths: [{ id: 'good_jog', width: 3.0, pts: [[0, 5.0], [30, 5.0]] }],
    facilities: [court],
  });
  const t24FacOk = badCourtPath.errors.some((e) => e.code === 'PATH_OVERLAPS_FACILITY')
    && goodCourtPath.errors.length === 0;

  // 3) Bridge dry-land abutment overhang
  const canalPoly = [[0, -40], [16, -40], [16, 40], [0, 40]];
  const badBridge = auditBridgeDryLandOverhang({
    bridges: [{ id: 'over_br', endA: [-2, 0], endB: [30, 0], width: 12, isRoad: true }],
    waterPolys: [canalPoly],
  });
  const goodBridge = auditBridgeDryLandOverhang({
    bridges: [{ id: 'trim_br', endA: [-2, 0], endB: [18.5, 0], width: 12, isRoad: true }],
    waterPolys: [canalPoly],
  });
  const t24BridgeOk = badBridge.errors.some((e) => e.code === 'BRIDGE_ABUTMENT_OVEREXTENDS_LAND')
    && goodBridge.errors.length === 0;

  // 4) Bench floating mid-lawn or rotated off path tangent
  const sampleWalk = [{ id: 'park_walk', width: 2.6, pts: [[0, 0], [40, 0]] }];
  const badBenches = auditBenchesAlignment({
    paths: sampleWalk,
    benches: [
      { id: 'float_b', x: 20, z: 9.0, rotY: 0 },
      { id: 'skew_b', x: 12, z: 2.0, rotY: Math.PI * 0.25 },
    ],
  });
  const goodBenches = auditBenchesAlignment({
    paths: sampleWalk,
    benches: [{ id: 'clean_b', x: 15, z: 2.1, rotY: 0 }],
  });
  const t24BenchOk = badBenches.errors.length === 2
    && badBenches.errors.every((e) => e.code === 'BENCH_OFF_PATH_OR_MISALIGNED')
    && goodBenches.errors.length === 0;

  // 5) Building doorway unreachable & circular hub chopping rect plaza / bridge
  const badDoorsAndHub = auditDoorsAndPlazaOverlap({
    buildings: [{ id: 'gatehouse', doors: [[50, 50]] }],
    plazas: [rectPlaza, { id: 'bad_circle', cx: 7.0, cz: 0, radius: 5.0 }],
    bridges: [{ id: 'ped_br', endA: [6.0, 0], endB: [26.0, 0], width: 5.0, isRoad: false }],
    paths: sampleWalk,
  });
  const goodDoorsAndHub = auditDoorsAndPlazaOverlap({
    buildings: [{ id: 'gatehouse', doors: [[20, 2.5]] }],
    plazas: [rectPlaza, { id: 'skip_circle', cx: 7.0, cz: 0, radius: 5.0, skipCircle: true }],
    bridges: [{ id: 'ped_br', endA: [6.0, 0], endB: [26.0, 0], width: 5.0, isRoad: false }],
    paths: sampleWalk,
  });
  const t24DoorHubOk = badDoorsAndHub.errors.some((e) => e.code === 'BUILDING_ENTRANCE_NO_PATH')
    && badDoorsAndHub.errors.some((e) => e.code === 'PLAZA_CIRCLE_CHOPS_RECT_OR_BRIDGE')
    && goodDoorsAndHub.errors.length === 0;

  assertCase(
    'T24 v4.1 spatial hard gates catch all 6 topology defects & pass clean geometry',
    t24HalfEndOk && t24FacOk && t24BridgeOk && t24BenchOk && t24DoorHubOk,
    `halfEnd=${t24HalfEndOk} fac=${t24FacOk} bridge=${t24BridgeOk} bench=${t24BenchOk} doorHub=${t24DoorHubOk}`
  );

  // T25: v4.1 anti-dilution outdoorHardscapeIoU hard-gate catches invented walkways/roundabouts even when macro matchRatio stays high!
  const t25PassOut = path.join(sDir, 'starter_t25_pass_overlay.png');
  const t25Pass = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, starterSvg).replace(/\\/g, '/')}`,
    `--overlay=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`,
    `--out-overlay=${path.relative(REPO_ROOT, t25PassOut).replace(/\\/g, '/')}`,
    '--min-align=0.85',
    '--min-hardscape-iou=0.70',
    '--cell=0.5',
    '--no-lock',
    '--format=json',
  ]);
  let t25PassObj = null; try { t25PassObj = JSON.parse(t25Pass.out.trim()); } catch {}
  // Fabricate a drifted SVG that keeps the macro lawn/water/roads intact (so macro matchRatio stays >= 0.70)
  // while inventing fake plazas/walkways on open lawn -> outdoorHardscapeIoU must collapse below 0.70 and exit 1!
  const rawStarterSvg = fs.readFileSync(starterSvg, 'utf8');
  const driftedSvgText = rawStarterSvg.replace(
    '</svg>',
    '  <g id="plaza">\n    <circle cx="-58" cy="18" r="18" />\n    <circle cx="32" cy="-34" r="16" />\n    <rect x="-92" y="34" width="76" height="11" />\n  </g>\n</svg>'
  );
  const driftedSvgPath = path.join(sDir, 'drifted_site_t25.svg');
  fs.writeFileSync(driftedSvgPath, driftedSvgText, 'utf8');
  const t25FailOut = path.join(sDir, 'starter_t25_fail_overlay.png');
  const t25Fail = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, driftedSvgPath).replace(/\\/g, '/')}`,
    `--overlay=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`,
    `--out-overlay=${path.relative(REPO_ROOT, t25FailOut).replace(/\\/g, '/')}`,
    '--min-align=0.70',
    '--min-hardscape-iou=0.70',
    '--cell=0.5',
    '--no-lock',
    '--format=json',
  ]);
  let t25FailObj = null; try { t25FailObj = JSON.parse(t25Fail.out.trim()); } catch {}
  const t25CaughtIoU = t25Fail.code !== 0
    && (t25FailObj?.overlayMetrics?.matchRatio || 0) >= 0.70
    && (t25FailObj?.overlayMetrics?.outdoorHardscapeIoU || 1) < 0.70
    && Array.isArray(t25FailObj?.gateFailures)
    && t25FailObj.gateFailures.includes('OVERLAY_HARDSCAPE_IOU_LOW');
  assertCase(
    'T25 compile-site --min-hardscape-iou passes faithful SVG & hard-blocks invented plazas/walkways even when macro matchRatio passes',
    t25Pass.code === 0 && (t25PassObj?.overlayMetrics?.outdoorHardscapeIoU || 0) >= 0.70 && t25CaughtIoU,
    `pass=${t25Pass.code}/iou=${t25PassObj?.overlayMetrics?.outdoorHardscapeIoU} fail=${t25Fail.code}/macro=${t25FailObj?.overlayMetrics?.matchRatio}/iou=${t25FailObj?.overlayMetrics?.outdoorHardscapeIoU}`
  );

  // T26: v4.2 basemap-lock rejects fake minimap-base & fast-gate blocks unapproved basemap lock
  const fakeMinimap = path.join(sDir, 'demo-minimap-base.png');
  fs.copyFileSync(starterBasemap, fakeMinimap);
  const t26Fake = runCli(['basemap-lock', `--campus=${TMP_ID}`, `--base-map=${path.relative(REPO_ROOT, fakeMinimap).replace(/\\/g, '/')}`, '--approve']);
  const t26Unapproved = runCli(['basemap-lock', `--campus=${TMP_ID}`, `--base-map=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`, '--bounds=-105,105,-75,92']);
  const t26GateBlocked = runCli(['fast-gate', `--campus=${TMP_ID}`, '--skip-cad']);
  const t26Approved = runCli(['basemap-lock', `--campus=${TMP_ID}`, '--approve']);
  assertCase(
    'T26 basemap-lock rejects fake minimap-base & fast-gate blocks unapproved basemap lock',
    t26Fake.code !== 0 && t26Fake.out.includes('FAKE_BASEMAP_REJECTED')
      && t26Unapproved.code === 0 && t26GateBlocked.code !== 0 && t26GateBlocked.out.includes('BASEMAP_LOCK_UNAPPROVED')
      && t26Approved.code === 0,
    `fake=${t26Fake.code} unapp=${t26Unapproved.code} blk=${t26GateBlocked.code} app=${t26Approved.code}`
  );

  // T27: v4.2 site-plan.svg sha256 staleness hard-lock in fast-gate
  const tmpSvgPath = path.join(sDir, 'site-plan.svg');
  fs.copyFileSync(starterSvg, tmpSvgPath);
  const t27MissingOv = runCli(['fast-gate', `--campus=${TMP_ID}`, '--skip-cad']);
  const t27CompileOk = runCli([
    'compile-site',
    `--svg=${path.relative(REPO_ROOT, tmpSvgPath).replace(/\\/g, '/')}`,
    `--overlay=${path.relative(REPO_ROOT, starterBasemap).replace(/\\/g, '/')}`,
    `--out-overlay=${path.relative(REPO_ROOT, path.join(sDir, 'tmp_ov.png')).replace(/\\/g, '/')}`,
    '--cell=0.5',
  ]);
  const t27GatePass = runCli(['fast-gate', `--campus=${TMP_ID}`, '--skip-cad']);
  // Mutate site-plan.svg without re-running compile-site -> fast-gate MUST hard-fail with SITE_SVG_HASH_STALE!
  fs.appendFileSync(tmpSvgPath, '\n<!-- mutated without overlay check -->\n', 'utf8');
  const t27Stale = runCli(['fast-gate', `--campus=${TMP_ID}`, '--skip-cad']);
  assertCase(
    'T27 fast-gate blocks SITE_OVERLAY_LOCK_MISSING, passes after compile-site --overlay, & blocks SITE_SVG_HASH_STALE after edit',
    t27MissingOv.code !== 0 && t27MissingOv.out.includes('SITE_OVERLAY_LOCK_MISSING')
      && t27CompileOk.code === 0 && t27GatePass.code === 0
      && t27Stale.code !== 0 && t27Stale.out.includes('SITE_SVG_HASH_STALE'),
    `miss=${t27MissingOv.code} comp=${t27CompileOk.code} pass=${t27GatePass.code} stale=${t27Stale.code}`
  );

  // T28: v4.2 verify_demo3d static bloodline locks (TEMPLATE_CUSTOM_LAWN_MAT + FLICKER_ERR_FOLIAGE_RECV_SHADOW + TEMPLATE_PERIMETER_MOUNTAIN)
  const badMapFile = path.join(TMP_MAP_DIR, 'bad-template-test.js');
  fs.writeFileSync(badMapFile, [
    'imp' + 'ort * as THREE from "../../../../vendor/three/build/three.module.js";',
    'const customLawnMat = new THREE.MeshStandardMaterial({ color: 0x448833 });',
    'const hedgeMesh = new THREE.Mesh(); hedgeMesh.receiveShadow = true;',
    'function buildPerimeterMountains() { return hedgeMesh; }',
    'export { customLawnMat, buildPerimeterMountains };',
  ].join('\n'), 'utf8');
  const t28 = runScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), [`--file=${path.relative(REPO_ROOT, badMapFile).replace(/\\/g, '/')}`]);
  fs.rmSync(badMapFile, { force: true });
  assertCase(
    'T28 verify_demo3d hard-blocks TEMPLATE_CUSTOM_LAWN_MAT + FLICKER_ERR_FOLIAGE_RECV_SHADOW + TEMPLATE_PERIMETER_MOUNTAIN',
    t28.code !== 0
      && t28.out.includes('TEMPLATE_CUSTOM_LAWN_MAT')
      && t28.out.includes('FLICKER_ERR_FOLIAGE_RECV_SHADOW')
      && t28.out.includes('TEMPLATE_PERIMETER_MOUNTAIN'),
    `code=${t28.code}`
  );

  // T29: v4.2 Site Compiler v2 vector-polygon + shared-material compilation + >=22mm elevation ladder + auto seam hotspots
  const { compileSitePlanToThree: compileSiteV2 } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-site-compiler.js')).href);
  const { STARTER_SITE_PLAN } = await import(pathToFileURL(path.join(MAPS_DIR, 'starter-template', 'starter-site-plan.js')).href);
  const compV2 = compileSiteV2(null, STARTER_SITE_PLAN, { baseY: 0.04, cutoutWater: true });
  const namesV2 = compV2.group.children.map((c) => c.name);
  const el = compV2.elevations;
  const minStep = Math.min(el.asphalt - el.lawn, el.walk - el.asphalt, el.brick - el.walk, el.curbTop - el.brick);
  assertCase(
    'T29 Site Compiler v2 outputs 6-layer shared-material vector meshes, >=22mm elevation gaps, and >=5 seam hotspots',
    namesV2.some((n) => n.endsWith('_UnifiedLawnBase'))
      && namesV2.some((n) => n.endsWith('_UnifiedAsphalt'))
      && namesV2.some((n) => n.endsWith('_UnifiedWalkAndPlaza'))
      && namesV2.some((n) => n.endsWith('_UnifiedRedBrickTrim'))
      && namesV2.some((n) => n.endsWith('_AutoHedges'))
      && namesV2.some((n) => n.includes('_AutoCurb_'))
      && minStep >= 0.022
      && compV2.seamHotspots.length >= 5,
    `minStep=${minStep.toFixed(4)} hotspots=${compV2.seamHotspots.length}`
  );

  // T30: v4.3 360° Panoramic Video Ingest math & COLMAP 4.2 Rig config / pairs / Sim(2) anchor fit
  const panoMod = await import(pathToFileURL(path.join(TOOLS_DIR, 'pano_ingest.mjs')).href);
  const meta4k = panoMod.parseVideoMetaFromFfmpegStderr('Duration: 00:03:57.07, bitrate: 48000 kb/s\nStream #0:0: Video: h264, yuv420p, 5760x2880, 29.97 fps');
  const metaLow = panoMod.parseVideoMetaFromFfmpegStderr('Duration: 00:03:57.07, bitrate: 3200 kb/s\nStream #0:0: Video: h264, yuv420p, 1280x640, 29.97 fps');
  const rig4 = panoMod.buildPanoRigConfig(4, 960, 720, 95);
  const qNormsOk = rig4.rigConfig[0].cameras.slice(1).every((c) => {
    const q = c.cam_from_rig_rotation;
    return Math.abs(Math.hypot(q[0], q[1], q[2], q[3]) - 1.0) < 1e-6;
  });
  const rigPairs = panoMod.generateRigMatchPairs(40, 4, { window: 6, loopClosure: true });
  const hasSameFramePair = rigPairs.some((line) => {
    const [a, b] = line.split(' ');
    return a.slice(-8) === b.slice(-8);
  });
  const hasLoopClosurePair = rigPairs.some((line) => line.includes('f0001.jpg') && line.includes('f0040.jpg'));
  const hasCrossViewPair = rigPairs.some((line) => line.includes('cam0/') && line.includes('cam1/'));
  const simFit = panoMod.fitSim2FromCorrespondences([
    { u: 0, v: 0, x: 10, z: -20 },
    { u: 2, v: 0, x: 10, z: -10 },
    { u: 0, v: 3, x: -5, z: -20 },
  ]);
  assertCase(
    'T30 pano-ingest probes 4K/proxy tiers, builds exact COLMAP 4.2 360° rig, zero same-frame cross-view loop pairs & <1mm Sim(2) fit',
    meta4k.qualityTier === 'HD_4K_PLUS' && meta4k.isEquirect2to1 && metaLow.qualityTier === 'PROXY_LOW'
      && rig4.rigConfig[0].cameras.length === 4 && rig4.rigConfig[0].cameras[0].ref_sensor === true && qNormsOk
      && rigPairs.length > 200 && !hasSameFramePair && hasLoopClosurePair && hasCrossViewPair
      && simFit && Math.abs(simFit.scale - 5.0) < 1e-3 && simFit.rmseM < 0.005,
    `4k=${meta4k.qualityTier} pairs=${rigPairs.length} same=${hasSameFramePair} loop=${hasLoopClosurePair} rmse=${simFit?.rmseM}`
  );

  // T31: v4.3 Shared Vehicle Template Lock (TEMPLATE_HANDMADE_VEHICLE + TEMPLATE_VEHICLE_API_MISUSE + starter-template unified vehicle registry)
  const badVehFile = path.join(TMP_MAP_DIR, 'bad-vehicle-test.js');
  fs.writeFileSync(badVehFile, [
    'imp' + 'ort * as THREE ' + 'fr' + 'om "../../../../vendor/three/build/three.module.js";',
    'const matCarWheel = new THREE.MeshStandardMaterial({ color: 0x22262c });',
    'function buildCustomScooter() { return new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 1.5), matCarWheel); }',
    'addCampusBikesBatch(null, [{ x: 1, y: 0.1, z: 2, rotY: 0.5, kind: "ebike" }]);',
    'export { buildCustomScooter };',
  ].join('\n'), 'utf8');
  const t31Bad = runScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), [`--file=${path.relative(REPO_ROOT, badVehFile).replace(/\\/g, '/')}`]);
  fs.rmSync(badVehFile, { force: true });
  const { buildStarterWorld } = await import(pathToFileURL(path.join(MAPS_DIR, 'starter-template', 'starter-world.js')).href);
  const starterBuilt = buildStarterWorld();
  const vehStats = starterBuilt.trackStats?.vehicles || {};
  assertCase(
    'T31 verify_demo3d hard-blocks TEMPLATE_HANDMADE_VEHICLE + TEMPLATE_VEHICLE_API_MISUSE & starter-template builds unified cars/bikes/scooters',
    t31Bad.code !== 0
      && t31Bad.out.includes('TEMPLATE_HANDMADE_VEHICLE')
      && t31Bad.out.includes('TEMPLATE_VEHICLE_API_MISUSE')
      && vehStats.cars >= 3
      && vehStats.bikesAndScooters >= 10,
    `code=${t31Bad.code} cars=${vehStats.cars} bikes=${vehStats.bikesAndScooters}`
  );

  // T32: v4.4 Solidified CozyTrees v2.0 (oil_pine/magnolia/36-tri shrub) + Zero-Gap shadowSide=DoubleSide + Stylized Stepped Terrace Kit
  const { createCozyTreeGroup, generateCozyTreeVariant } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-cozy-trees.js')).href);
  const { CAMPUS_HEDGE_MAT } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-materials.js')).href);
  const { buildStylizedSteppedTerrace } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-garden-kit.js')).href);
  const cozyBuilt = createCozyTreeGroup([
    { species: 'oil_pine', x: 0, z: 0, height: 6.2, crownR: 2.8 },
    { species: 'magnolia', x: 8, z: 0, height: 8.5, crownR: 2.2 },
    { species: 'shrub', x: 4, z: 4, height: 1.1, crownR: 1.0 },
  ]);
  const shrubProto = generateCozyTreeVariant('shrub', 42);
  const cozyMeshes = cozyBuilt.group.children.filter((c) => c.isInstancedMesh);
  const layer7Mask = new THREE.Layers();
  layer7Mask.set(7);
  const shadowProxies = cozyMeshes.filter((m) => m.layers.test(layer7Mask));
  const visualCozy = cozyMeshes.filter((m) => !m.layers.test(layer7Mask));
  const allCozyShadowSideOk = visualCozy.length === 3
    && visualCozy.every((m) => m.receiveShadow === false && m.material?.shadowSide === THREE.DoubleSide)
    && shadowProxies.length === 3
    && shadowProxies.every((m) => m.receiveShadow === false && m.castShadow === true && m.layers.test(layer7Mask));
  const terraceGrp = buildStylizedSteppedTerrace(null, {
    name: 'TestTerrace',
    tiers: [{ id: 'T1', poly: [[0, 0], [10, 0], [10, 8], [0, 8]], baseY: 0, topY: 1.1, wallTint: 0xdfd3bc }],
    stairs: [{ x0: 5, z0: 8, x1: 5, z1: 10.5, y0: 0, y1: 1.1, width: 2.0, steps: 4 }],
  });
  assertCase(
    'T32 CozyTrees v2.0 (oil_pine/magnolia/sculpted shrub + Layer-7 shadow proxies) + CAMPUS_HEDGE_MAT lock shadowSide=DoubleSide & buildStylizedSteppedTerrace compiles',
    allCozyShadowSideOk
      && shrubProto.tris >= 36 && shrubProto.tris <= 200
      && CAMPUS_HEDGE_MAT.shadowSide === THREE.DoubleSide
      && terraceGrp.children.length >= 6,
    `cozyOk=${allCozyShadowSideOk} vis=${visualCozy.length} proxy=${shadowProxies.length} shrubTris=${shrubProto.tris} hedgeSS=${CAMPUS_HEDGE_MAT.shadowSide} terraceChildren=${terraceGrp.children.length}`
  );

  // T33: v4.4 Stylized Art-Direction Static Hard Gates (TEMPLATE_CUSTOM_SPECIMEN_TREE + TEMPLATE_PHOTOREAL_GROUND_TEX)
  const badStyleFile = path.join(TMP_MAP_DIR, 'bad-style-test.js');
  fs.writeFileSync(badStyleFile, [
    'imp' + 'ort * as THREE ' + 'fr' + 'om "../../../../vendor/three/build/three.module.js";',
    'const m = new THREE.MeshStandardMaterial({ color: 0x3a6a38 });',
    'm.userData._campus3to2Patched = "custom_specimen";',
    'const voronoiCanvas = null; const voronoiTex = new THREE.CanvasTexture(voronoiCanvas);',
    'export { m, voronoiTex };',
  ].join('\n'), 'utf8');
  const t33Bad = runScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), [`--file=${path.relative(REPO_ROOT, badStyleFile).replace(/\\/g, '/')}`]);
  fs.rmSync(badStyleFile, { force: true });
  assertCase(
    'T33 verify_demo3d hard-blocks TEMPLATE_CUSTOM_SPECIMEN_TREE + TEMPLATE_PHOTOREAL_GROUND_TEX',
    t33Bad.code !== 0
      && t33Bad.out.includes('TEMPLATE_CUSTOM_SPECIMEN_TREE')
      && t33Bad.out.includes('TEMPLATE_PHOTOREAL_GROUND_TEX'),
    `code=${t33Bad.code}`
  );

  // T34: v4.4 Declarative userData.curatedFoliage auto-exempts curated zones from global random scatter
  const { applyCampus3to2FoliagePass, takeCampusGroundRaster } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-foliage-3to2.js')).href);
  const { CAMPUS_LAWN_MAT } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-materials.js')).href);
  const scatterRoot = new THREE.Group();
  const curatedGrp = new THREE.Group();
  curatedGrp.name = 'Zone_TestCuratedGarden';
  curatedGrp.userData.curatedFoliage = true;
  const curatedLawn = new THREE.Mesh(new THREE.BoxGeometry(60, 0.1, 60), CAMPUS_LAWN_MAT);
  curatedLawn.position.set(40, 0.05, -200);
  curatedGrp.add(curatedLawn);
  scatterRoot.add(curatedGrp);
  applyCampus3to2FoliagePass(scatterRoot);
  const rasterInfo = takeCampusGroundRaster();
  const leakedInCurated = [];
  scatterRoot.traverse((o) => {
    if (!o.isInstancedMesh || !/Campus_T3ssel8r_(ExtraTree|LushShrub)/.test(o.name || '')) return;
    const mat4 = new THREE.Matrix4();
    const pt = new THREE.Vector3();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, mat4);
      pt.setFromMatrixPosition(mat4);
      if (pt.x > 10 && pt.x < 70 && pt.z > -230 && pt.z < -170) leakedInCurated.push([pt.x, pt.z]);
    }
  });
  assertCase(
    'T34 applyCampus3to2FoliagePass auto-exempts userData.curatedFoliage=true zones from random scatter',
    Array.isArray(rasterInfo?.curatedBoxes) && rasterInfo.curatedBoxes.length >= 1 && leakedInCurated.length === 0,
    `curatedBoxes=${rasterInfo?.curatedBoxes?.length || 0} leaked=${leakedInCurated.length}`
  );

  // T35: v4.4 Machine-readable redlinePoly in starter-plan.js & static logic_gate pass
  const { PLAN: starterPlan } = await import(pathToFileURL(path.join(MAPS_DIR, 'starter-template', 'starter-plan.js')).href);
  const t35LogicStatic = runScript(path.join(TOOLS_DIR, 'logic_gate.mjs'), ['--campus=starter-template', '--static-only', `--out=${path.join(sDir, 't35_logic')}`]);
  assertCase(
    'T35 starter-plan.js exposes machine-readable redlinePoly & passes Gate 2A static logic',
    Array.isArray(starterPlan.redlinePoly) && starterPlan.redlinePoly.length >= 4 && t35LogicStatic.code === 0,
    `pts=${starterPlan.redlinePoly?.length || 0} logicStatic=${t35LogicStatic.code}`
  );

  // T36: v4.6 Clean Roofline Hard Lock — verify_demo3d hard-blocks rooftop mechanical/equipment clutter
  const badRoofFile = path.join(TMP_MAP_DIR, 'bad-roof-clutter.js');
  fs.writeFileSync(badRoofFile, `
export function buildBadRoof(group) {
  const solarPanelMat = { color: 0x1e3550 };
  const roofAcUnit = { w: 2, h: 1.2 };
  const coolingTowerMesh = { r: 1.5 };
  return { solarPanelMat, roofAcUnit, coolingTowerMesh, group };
}
`, 'utf8');
  const t36VerifyRoof = runScript(path.join(TOOLS_DIR, 'verify_demo3d.mjs'), [`--file=${path.relative(REPO_ROOT, badRoofFile).replace(/\\/g, '/')}`]);
  assertCase(
    'T36 verify_demo3d hard-blocks TEMPLATE_ROOFTOP_EQUIPMENT (Clean Roofline Hard Lock)',
    t36VerifyRoof.code !== 0 && t36VerifyRoof.out.includes('TEMPLATE_ROOFTOP_EQUIPMENT'),
    `exit=${t36VerifyRoof.code}`
  );
  try { fs.rmSync(badRoofFile, { force: true }); } catch {}

  // T37: v4.6 Quantitative L1 building_fidelity_gate blocks rooftop clutter/plain boxes & passes starter-buildings + emits 18m/40m specs
  const badFidelityFile = path.join(sDir, 'bad_box_bldg.js');
  fs.writeFileSync(badFidelityFile, `
export function buildPlainBox() {
  const roofHvacCluster = {};
  const m = new THREE.MeshStandardMaterial({ color: 0xdddddd });
  return { roofHvacCluster, m };
}
`, 'utf8');
  const t37Fail = runScript(path.join(TOOLS_DIR, 'campus_cli.mjs'), ['fidelity-gate', `--file=${badFidelityFile}`]);
  const closeupSpecOut = path.join(sDir, 'starter_closeups.json');
  const t37Pass = runScript(path.join(TOOLS_DIR, 'campus_cli.mjs'), [
    'fidelity-gate',
    '--campus=starter-template',
    '--bounds=-30,30,-20,20',
    `--emit-closeup-spec=${closeupSpecOut}`,
  ]);
  const closeupSpecs = fs.existsSync(closeupSpecOut) ? JSON.parse(fs.readFileSync(closeupSpecOut, 'utf8')) : [];
  assertCase(
    'T37 building_fidelity_gate blocks plain box + rooftop HVAC, passes starter-template & emits 9 (2.1m entrance + 18m/40m) closeup shots',
    t37Fail.code !== 0 &&
    t37Fail.out.includes('ROOFTOP_EQUIPMENT_FORBIDDEN') &&
    t37Pass.code === 0 &&
    t37Pass.out.includes('BUILDING_FIDELITY_GATE_RESULT: PASS') &&
    closeupSpecs.length === 9 &&
    closeupSpecs.some((s) => s.file.includes('_entrance_eye_south_10m') && s.pos?.[1] === 2.1),
    `failExit=${t37Fail.code} passExit=${t37Pass.code} shots=${closeupSpecs.length}`
  );

  // T38: v4.6 Isolated Git Worktree Sandbox whitelist & hard-redline protection (worktree_mgr.mjs)
  const { inspectFilesSafety } = await import(pathToFileURL(path.join(TOOLS_DIR, 'worktree_mgr.mjs')).href);
  const sOk = inspectFilesSafety(['packages/map-system/maps/starter-template/zones/hall.js'], {
    allowedFiles: ['packages/map-system/maps/starter-template/zones/hall.js'],
  });
  const sOutOfScope = inspectFilesSafety(['packages/art-engine/src/pixel-shading.js'], {
    allowedFiles: ['packages/map-system/maps/starter-template/zones/hall.js'],
  });
  const sRedline = inspectFilesSafety(['db/campus.db', '.env.local'], {
    allowedFiles: ['db/campus.db', '.env.local'],
  });
  assertCase(
    'T38 worktree_mgr inspectFilesSafety enforces single-building allowedFiles whitelist & hard redlines',
    sOk.whitelistOk === true &&
    sOutOfScope.whitelistOk === false && sOutOfScope.outOfScopeHits.length === 1 &&
    sRedline.whitelistOk === false && sRedline.redlineHits.length === 2,
    `ok=${sOk.whitelistOk} oos=${sOutOfScope.outOfScopeHits.length} redline=${sRedline.redlineHits.length}`
  );

  // T39: v1.3.0 Modular New Packages Smoke Check (wardrobe, deco, study, badges, birds, rounded-apron, custom-scene-registry)
  const [wardrobeMod, decoMod, studyMod, badgeMod, birdsMod, apronMod, sceneRegMod] = await Promise.all([
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'avatar-studio', 'src', 'wardrobe-catalog.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'community-system', 'client', 'deco-catalog.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'community-system', 'client', 'study-catalog.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'community-system', 'client', 'club-badge-catalog.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-birds.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-rounded-apron.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'map-system', 'src', 'custom-scene-registry.js')).href),
  ]);
  assertCase(
    'T39 v1.3.0 new modular packages (wardrobe/deco/study/119 badges/birds/apron/custom-scene-registry) import & export cleanly',
    typeof wardrobeMod.WARDROBE_SLOTS === 'object' &&
    typeof decoMod === 'object' && Object.keys(decoMod).length >= 3 &&
    typeof studyMod === 'object' && Object.keys(studyMod).length >= 3 &&
    Array.isArray(badgeMod.CLUB_BADGE_ICONS) && badgeMod.CLUB_BADGE_ICONS.length >= 100 &&
    typeof birdsMod.createCampusBirds === 'function' &&
    typeof apronMod === 'object' && Object.keys(apronMod).length >= 1 &&
    typeof sceneRegMod.attachCustomScenesToCampus === 'function',
    `badges=${badgeMod.CLUB_BADGE_ICONS?.length || 0}`
  );

  // T40: v1.5.0 Compliance & Desensitization Static Rules (Gate 2C: compliance_rules.mjs)
  const { scanComplianceViolations } = await import(pathToFileURL(path.join(TOOLS_DIR, 'compliance_rules.mjs')).href);
  const compBadSrc = `// photo ref Camera_XHS_20261224.jpg\nconst bulletCam = 1;\nctx.font = 'bold 24px KaiTi';\nctx.fillText('KFC Coffee', 0, 0);\nconst roomLabel = '305室';\n`;
  const compHits = scanComplianceViolations(compBadSrc, 'packages/map-system/maps/demo/zones/demo-interior.js', { checkComments: true });
  const compCodes = new Set(compHits.map((v) => v.code));
  const compCleanSrc = `// Clean neutral masonry facade\nconst stoneMat = { color: 0xe4ddd0 };\nexport const hallLabel = 'Reading Hall';\n`;
  const compCleanHits = scanComplianceViolations(compCleanSrc, 'packages/map-system/maps/demo/zones/demo-interior.js', { checkComments: true });
  assertCase(
    'T40 compliance_rules.mjs (Gate 2C) catches CCTV/calligraphy/brand/room-number/photo-comment leaks & passes clean interiors',
    compCodes.has('COMPLIANCE_CCTV_OR_FIRE_UTIL') &&
    compCodes.has('IP_CALLIGRAPHY_FONT_SIGN') &&
    compCodes.has('IP_COMMERCIAL_BRAND_SIGN') &&
    compCodes.has('PRIVACY_INTERIOR_ROOM_NUMBER') &&
    compCodes.has('PRIVACY_COMMENT_RESIDUAL') &&
    compCleanHits.length === 0,
    `codes=[${[...compCodes].join(',')}] clean=${compCleanHits.length}`
  );

  // T41: v1.5.0 Archetype-Aware L1 Fidelity Gate (windowless gate archetype passes without fake mullions & blocks compliance leaks)
  const { auditBuildingFile, detectArchetype } = await import(pathToFileURL(path.join(TOOLS_DIR, 'building_fidelity_gate.mjs')).href);
  const gateSamplePath = path.join(sDir, 'campus-main-gate.js');
  const gateCalls = Array.from({ length: 42 }, (_, i) => `addBox(${i}, 1, 1);`).join('\n');
  fs.writeFileSync(gateSamplePath, `// LANDMARK_ARCHETYPE = 'gate'\nimport * as THREE from 'three';\nfunction makeStoneTex(){ return new THREE.DataTexture(new Uint8Array(16),2,2); }\nfunction makeRoofTex(){ return new THREE.DataTexture(new Uint8Array(16),2,2); }\nconst m1 = new THREE.MeshStandardMaterial({ map: makeStoneTex() });\nconst m2 = new THREE.MeshStandardMaterial({ map: makeRoofTex() });\nconst m3 = MAT.stone; const m4 = MAT.brick; const m5 = MAT.granite; const m6 = MAT.bronze; const m7 = MAT.timber; const m8 = MAT.plaster;\nconst g1 = new THREE.CylinderGeometry(1,1,4,12); const g2 = new THREE.CylinderGeometry(1,1,4,12); const g3 = new THREE.ExtrudeGeometry(); const g4 = new THREE.ExtrudeGeometry(); const g5 = new THREE.ConeGeometry(1,2,6); const g6 = new THREE.SphereGeometry(0.4,8,8);\n// piers, plinth, cornice, pediment, carving, plaque, step\n${gateCalls}\n`, 'utf8');
  const gateAudit = auditBuildingFile(gateSamplePath, 'L1', 'auto');
  const badCompGatePath = path.join(sDir, 'bad-comp-gate.js');
  fs.writeFileSync(badCompGatePath, `// IMG_9999.jpg\nconst bulletCam = 1;\n`, 'utf8');
  const badCompAudit = auditBuildingFile(badCompGatePath, 'L1', 'gate');
  assertCase(
    'T41 archetype-aware fidelity-gate classifies gate without demanding fake mullions & blocks compliance violations',
    detectArchetype(gateSamplePath, '', 'auto') === 'gate' &&
    gateAudit.archetype === 'gate' &&
    gateAudit.passed === true &&
    badCompAudit.fails.some((f) => f.includes('COMPLIANCE_SENSITIVE_FORBIDDEN')),
    `gatePass=${gateAudit.passed} arch=${gateAudit.archetype} compFail=${badCompAudit.fails.join('|')}`
  );

  // T42: v1.5.0 add_whitebox_exclude idempotently updates whiteboxExcludeIds & vistaClearZones
  const tmpPlanPath = path.join(TMP_MAP_DIR, `${TMP_ID}-plan.js`);
  const origPlanTxt = fs.readFileSync(tmpPlanPath, 'utf8');
  fs.writeFileSync(tmpPlanPath, `${origPlanTxt}\nexport const PLAN_META = {"whiteboxExcludeIds":["bldg_01"],"vistaClearZones":[]};\n`, 'utf8');
  const t42Run = runScript(path.join(TOOLS_DIR, 'add_whitebox_exclude.mjs'), [
    `--id=${TMP_ID}`,
    '--exclude=bldg_02,bldg_03',
    '--vista=-10,-20,10,20',
  ]);
  const updatedPlanTxt = fs.readFileSync(tmpPlanPath, 'utf8');
  assertCase(
    'T42 add_whitebox_exclude.mjs idempotently appends whiteboxExcludeIds & vistaClearZones',
    t42Run.code === 0 &&
    updatedPlanTxt.includes('"bldg_02"') &&
    updatedPlanTxt.includes('"bldg_03"') &&
    updatedPlanTxt.includes('"minX":-10') &&
    updatedPlanTxt.includes('"maxZ":20'),
    `exit=${t42Run.code}`
  );

  // T43: v1.5.0 Core Engine, First-Person, HLOD, Interior Kit, Base-World & Universal Flora Module Smoke Check
  const [fpMod, hlodMod, autoDoorMod, rulerMod, aquaticMod, waterShaderMod, uniFloraMod, intKitMod, baseWorldMod] = await Promise.all([
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'art-engine', 'src', 'campus-first-person.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'art-engine', 'src', 'campus-hlod.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-auto-door.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-ruler-paths.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-aquatic-plants.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-water-shader.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-universal-flora.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'interior-kit', 'index.js')).href),
    import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'map-system', 'src', 'base-world', 'index.js')).href),
  ]);
  assertCase(
    'T43 v1.5.0 modules (first-person/HLOD/auto-door/ruler-paths/aquatic/water-shader/universal-flora/interior-kit/base-world) import & export cleanly',
    typeof fpMod.createFirstPersonController === 'function' &&
    typeof hlodMod.createCampusHLODSystem === 'function' &&
    typeof autoDoorMod.createAutoDoorController === 'function' &&
    typeof rulerMod.buildBooleanFilletedFootwayNetwork === 'function' &&
    typeof aquaticMod === 'object' && Object.keys(aquaticMod).length >= 1 &&
    typeof waterShaderMod.createCampusWaterController === 'function' &&
    typeof uniFloraMod.mountUniversalCampusFlora === 'function' &&
    typeof uniFloraMod.registerScenicAccentSpots === 'function' &&
    typeof intKitMod.getInteriorMaterials === 'function' &&
    typeof baseWorldMod.buildCampusBaseWorld === 'function',
    `exports_ok`
  );

  // T44: v1.6.0 hiunigo-pack/1.0 ground-building separation (ingest-pack positive & negative GLB + clearance-guard)
  const { createRoadClearanceIndex } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-clearance-guard.js')).href);
  const { ingestCocreatorScene } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-cocreator-loader.js')).href);
  const rcIdx = createRoadClearanceIndex([{ pts: [[-50, 0], [50, 0]], width: 8.0, swL: 1.5, swR: 1.5 }]);
  const clipped = rcIdx.clipPolylineToRoadEdge([[0, 20], [0, -5]], { stopAt: 'asphalt', marginM: 0.25 });
  const retreated = rcIdx.retreatBoxOutsideRoad({ cx: 0, cz: 3.0, w: 6, d: 4, yaw: 0 }, { padM: 0.5, includeSidewalk: false });
  const packTestDir = path.join(sDir, 'pack_v16_test');
  fs.mkdirSync(packTestDir, { recursive: true });
  const mkTinyGlb = (outP, matName, extraNodes = []) => {
    const gltf = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, ...extraNodes.map((_, i) => i + 1)] }], nodes: [{ name: 'Bldg_Demo', mesh: 0 }, ...extraNodes], materials: [{ name: matName }], meshes: [{ name: 'DemoMesh', primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }] };
    const jr = Buffer.from(JSON.stringify(gltf), 'utf8'); const jp = (4 - (jr.length % 4)) % 4; const jc = Buffer.concat([jr, Buffer.alloc(jp, 0x20)]);
    const bc = Buffer.alloc(36, 0); const tl = 12 + 8 + jc.length + 8 + bc.length;
    const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(tl, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jc.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bc.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    fs.writeFileSync(outP, Buffer.concat([h, jh, jc, bh, bc]));
  };
  const pkJson = path.join(packTestDir, 'pack.json');
  const pkGlb = path.join(packTestDir, 'model.glb');
  fs.writeFileSync(pkJson, JSON.stringify({ schemaVersion: 'hiunigo-pack/1.0', campusId: TMP_ID, displayName: 'Test Pack', layerMode: 'buildings_only', author: 'CI', bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 }, asset: { url: './model.glb', format: 'glb' } }), 'utf8');
  mkTinyGlb(pkGlb, 'hiu_mat:wall_warm', [{ name: 'hiu_slot:tree:ginkgo', translation: [5, 0, 5] }]);
  const t44Pass = runCli(['ingest-pack', `--pack=${path.relative(REPO_ROOT, pkJson).replace(/\\/g, '/')}`]);
  mkTinyGlb(pkGlb, 'asphalt_road', [{ name: 'cctv_camera_01', translation: [0, 2, 0] }]);
  const t44Fail = runCli(['ingest-pack', `--pack=${path.relative(REPO_ROOT, pkJson).replace(/\\/g, '/')}`]);
  const clipEndZ = Array.isArray(clipped) && clipped[0] ? clipped[0][clipped[0].length - 1]?.[1] : undefined;
  assertCase(
    'T44 v1.6.0 hiunigo-pack/1.0 ingest-pack (clean PASS / dirty FAIL) + campus-clearance-guard + universal cocreator loader',
    typeof ingestCocreatorScene === 'function' && Array.isArray(clipped) && clipped.length >= 1 && clipEndZ >= 4.0 && !retreated.ok && retreated.dz > 3.0 && t44Pass.code === 0 && t44Fail.code !== 0,
    `clipEnd=${clipEndZ?.toFixed(2)} pass=${t44Pass.code} fail=${t44Fail.code}`
  );

  // T45: v1.6.0 export-cocreator-kit v2.0 exports starter-template with pack/ template + check-pack.mjs local self-check PASS
  const kitOutTmp = path.join(sDir, 'starter_kit_v20');
  const t45Exp = runCli(['export-cocreator-kit', '--campus=starter-template', `--out=${kitOutTmp}`, '--no-zip']);
  const t45Chk = runScript(path.join(kitOutTmp, 'check-pack.mjs'), []);
  assertCase(
    'T45 v1.6.0 export-cocreator-kit v2.0 bundles pack/ + check-pack.mjs & passes local self-check with 0 missing imports',
    t45Exp.code === 0 && t45Chk.code === 0 && fs.existsSync(path.join(kitOutTmp, 'pack', 'pack.json')) && fs.existsSync(path.join(kitOutTmp, 'pack', 'self_check_receipt.json')),
    `exp=${t45Exp.code} chk=${t45Chk.code}`
  );

  // T46: v1.6.1 auditCorridorParallelism catches 1.5°–9.0° OSM facade/road/fence wedges & passes 0.0° master-axis alignment
  const { auditCorridorParallelism } = await import(pathToFileURL(path.join(TOOLS_DIR, 'spatial_logic_rules.mjs')).href);
  const skewRes = auditCorridorParallelism({
    roads: [{ id: 'rd_east', pts: [[0, 0], [0, 120]] }],
    buildings: [{
      id: 'bldg_skew',
      name: 'SkewHall',
      // 3.5° clockwise skew relative to rd_east (X=0): over 60m produces ~3.66m wedge!
      polyPts: [[-10, 20], [-6.33, 80], [-26.3, 81.2], [-30, 21.2]],
    }],
    campusBoundary: [[16, -20], [22.3, 140], [-80, 140], [-80, -20]], // ~2.25° skew relative to rd_east
    outsideRoads: [{ id: 'out_art', p: [[32, -10], [38.5, 130]] }],   // ~2.66° skew relative to rd_east
  });
  const alignedRes = auditCorridorParallelism({
    roads: [{ id: 'rd_east', pts: [[0, 0], [0, 120]] }],
    buildings: [{ id: 'bldg_ok', name: 'AlignedHall', polyPts: [[-10, 20], [-10, 80], [-30, 80], [-30, 20]] }],
    campusBoundary: [[18, -20], [18, 140], [-80, 140], [-80, -20]],
    outsideRoads: [{ id: 'out_art', p: [[36, -10], [36, 130]] }],
  });
  const hasFacadeWedge = skewRes.warnings.some((w) => w.code === 'CORRIDOR_FACADE_ROAD_WEDGE');
  const hasFenceWedge = skewRes.warnings.some((w) => w.code === 'CORRIDOR_BOUNDARY_ROAD_WEDGE');
  const hasRoadWedge = skewRes.warnings.some((w) => w.code === 'CORRIDOR_ROAD_PAIR_WEDGE');
  assertCase(
    'T46 v1.6.1 auditCorridorParallelism catches skewed facade/fence/road wedges & passes 0° master-axis aligned layout',
    hasFacadeWedge && hasFenceWedge && hasRoadWedge && skewRes.masterAxes.length >= 1 && alignedRes.warnings.length === 0,
    `facade=${hasFacadeWedge} fence=${hasFenceWedge} road=${hasRoadWedge} alignedWarn=${alignedRes.warnings.length}`
  );

  // T47: v1.6.1 Entrance-First gate (MODEST_ENTRANCE_CRAFT + 2.1m eye-level close-ups), 360° Chinese-garden waterfront bank & noParkingZones bike guard
  const { auditBuildingFile: auditBldg47, buildCloseupShotSpecs: buildShots47 } = await import(pathToFileURL(path.join(TOOLS_DIR, 'building_fidelity_gate.mjs')).href);
  const { buildContinuousChineseGardenBank } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'world-kits', 'src', 'campus-waterfront-kit.js')).href);
  const noEntryFile = path.join(sDir, 'no_entrance_bldg.js');
  fs.writeFileSync(noEntryFile, `
export function buildNoEntry() {
  const tex = new THREE.DataTexture(new Uint8Array(16), 2, 2);
  const m = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff });
  return { m };
}
`, 'utf8');
  const noEntryAudit = auditBldg47(noEntryFile, 'L1', 'building');
  const hasEntranceWarn = noEntryAudit.warns.some((w) => w.includes('MODEST_ENTRANCE_CRAFT'));
  const eyeSpecs = buildShots47('demo_hall', { minX: -20, maxX: 20, minZ: -10, maxZ: 10 });
  const eyeCount = eyeSpecs.filter((s) => s.file.includes('_entrance_eye_') && s.pos?.[1] === 2.1).length;
  const ambientSrc = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'map-system', 'src', 'base-world', 'campus-ambient-life.js'), 'utf8');
  const hasNoParkBikeGuard = /isHardscapeRectClean[\s\S]{0,1400}noParkingZones\.some/.test(ambientSrc);
  assertCase(
    'T47 v1.6.1 Entrance-First gate (MODEST_ENTRANCE_CRAFT + 2x 2.1m eye shots) + 360° Chinese-garden bank export + noParkingZones bike guard',
    hasEntranceWarn && eyeCount === 2 && typeof buildContinuousChineseGardenBank === 'function' && hasNoParkBikeGuard,
    `entWarn=${hasEntranceWarn} eyeCount=${eyeCount} bankFn=${typeof buildContinuousChineseGardenBank} noParkBike=${hasNoParkBikeGuard}`
  );

  console.log(`\nWORKFLOW_V51_SELFTEST_SUMMARY: PASSED=${passed}, FAILED=${failed}`);
  process.exitCode = failed === 0 ? 0 : 1;
} finally {
  try { fs.rmSync(TMP_MAP_DIR, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(TMP_OSM_DIR, { recursive: true, force: true }); } catch {}
}
