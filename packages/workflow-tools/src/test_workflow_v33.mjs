#!/usr/bin/env node
/**
 * Workflow v3.3 Cross-Platform 11-Case Positive & Negative Automated Selftest
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, TOOLS_DIR, MAPS_DIR } from './_env.mjs';
import { acquireChromeLock, LOCK_PATH } from './chrome_lock.mjs';

const CLI = path.join(TOOLS_DIR, 'campus_cli.mjs');
const VERIFY_SHOT = path.join(TOOLS_DIR, 'verify_shot.mjs');
const LOGIC_GATE = path.join(TOOLS_DIR, 'logic_gate.mjs');
const NODE = process.execPath;
const TMP_ID = 'wf_selftest_tmp';
const TMP_MAP_DIR = path.join(MAPS_DIR, TMP_ID);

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
  console.log('\n================ [Workflow v3.3 11-Case Cross-Platform Selftest] ================');
  fs.rmSync(TMP_MAP_DIR, { recursive: true, force: true });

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

  console.log(`\nWORKFLOW_V33_SELFTEST_SUMMARY: PASSED=${passed}, FAILED=${failed}`);
  process.exitCode = failed === 0 ? 0 : 1;
} finally {
  try { fs.rmSync(TMP_MAP_DIR, { recursive: true, force: true }); } catch {}
}
