#!/usr/bin/env node
/**
 * Gate 1 — Zero-Dependency Full-Repo Syntax, Import Resolution & Static Anti-Flicker Checker
 * Works across both Monorepo (`packages/*`, `apps/*`) and standalone (`demo3d/*`, `tools/*`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, IS_MONOREPO } from './_env.mjs';

const argv = process.argv.slice(2);
const fileArg = (argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length);

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'vendor') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(m?js|cjs)$/i.test(e.name)) acc.push(p);
  }
  return acc;
}

const targets = fileArg
  ? fileArg.split(',').map((s) => s.trim()).filter(Boolean).map((rel) => {
      const cands = [
        path.resolve(REPO_ROOT, rel),
        path.resolve(REPO_ROOT, 'packages', 'map-system', rel),
        path.resolve(REPO_ROOT, 'demo3d', rel),
      ];
      return cands.find((c) => fs.existsSync(c)) || cands[0];
    })
  : (IS_MONOREPO
    ? [...walk(path.join(REPO_ROOT, 'packages')), ...walk(path.join(REPO_ROOT, 'apps'))]
    : [...walk(path.join(REPO_ROOT, 'demo3d')), ...walk(path.join(REPO_ROOT, 'tools'))]);

const t0 = Date.now();
let syntaxBad = 0;
let missingImports = 0;
let flickerErr = 0;
const issues = [];

const impRe = /(?:import\s+[\s\S]*?\s+from\s+|export\s+[\s\S]*?\s+from\s+|import\s*\(\s*|require\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/g;

for (const fp of targets) {
  const rel = path.relative(REPO_ROOT, fp).replace(/\\/g, '/');
  if (!fs.existsSync(fp)) {
    syntaxBad++;
    issues.push(`FILE_NOT_FOUND: ${rel}`);
    continue;
  }

  // 1) Native Node syntax check (respects package.json ESM/CJS boundaries cleanly)
  const chk = spawnSync(process.execPath, ['--check', fp], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (chk.status !== 0) {
    syntaxBad++;
    issues.push(`SYNTAX_ERR [${rel}]: ${(chk.stderr || chk.stdout || '').trim().split('\n')[0]}`);
  }

  // 2) Verify all relative ESM imports & CJS requires resolve to an actual file
  const txt = fs.readFileSync(fp, 'utf8');
  const stripped = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
  const dir = path.dirname(fp);
  impRe.lastIndex = 0;
  let m;
  while ((m = impRe.exec(stripped)) !== null) {
    const spec = m[1];
    const hasExt = /\.(m?js|cjs|json|css)$/i.test(spec);
    const cands = hasExt
      ? [path.resolve(dir, spec)]
      : [
          path.resolve(dir, spec + '.js'),
          path.resolve(dir, spec + '.mjs'),
          path.resolve(dir, spec + '.cjs'),
          path.resolve(dir, spec + '.json'),
          path.resolve(dir, spec, 'index.js'),
        ];
    if (!cands.some((c) => fs.existsSync(c))) {
      missingImports++;
      issues.push(`MISSING_IMPORT [${rel}]: "${spec}"`);
    }
  }

  // 3) Static anti-flicker & shared-template bloodline guards on 3D map/kit/scene files
  if (/maps\/|world-kits\/|art-engine\//.test(rel) && !/workflow-tools/.test(rel)) {
    if (/new\s+THREE\.MeshPhysicalMaterial\s*\([^)]*clearcoat\s*:/i.test(stripped)) {
      flickerErr++;
      issues.push(`FLICKER_ERR_SPECULAR_GLASS [${rel}]: Avoid mirror-like clearcoat MeshPhysicalMaterial; use #768 physical glass matte standard material`);
    }
    // 3B) Template Bloodline Lock: maps MUST reuse shared CAMPUS_LAWN_MAT (pixel dots + flowers) instead of fabricating custom lawn materials
    if (/\/maps\/|maps\//.test(rel) && !/campus-materials\.js$|campus-sat-ground\.js$/i.test(rel)) {
      const customLawnRe = /(?:const|let|var|\b)\s*([A-Za-z0-9_]*(?:lawn|grass|meadow|turf)[A-Za-z0-9_]*)\s*(?:=|:)\s*(?:new\s+THREE\.Mesh(?:Standard|Lambert|Basic)Material|makeDisposableMat|createWatercolorPixelMaterial)\s*\(/gi;
      let lm;
      while ((lm = customLawnRe.exec(stripped)) !== null) {
        const sym = lm[1] || '';
        if (/stripe|pitch|field|soccer|sport|court|water|bed/i.test(sym)) continue;
        flickerErr++;
        issues.push(`TEMPLATE_CUSTOM_LAWN_MAT [${rel}]: Custom lawn material "${sym}" is forbidden; reuse shared CAMPUS_LAWN_MAT (or compileSitePlanToThree) so pixel-dot + flower grass stays unified!`);
      }
      // 3C) Static foliage self-shadow flicker guard
      const hedgeRecvRe = /(?:hedge|shrub|bush|canopy|foliage)[A-Za-z0-9_]*\.receiveShadow\s*=\s*true\b/gi;
      if (hedgeRecvRe.test(stripped)) {
        flickerErr++;
        issues.push(`FLICKER_ERR_FOLIAGE_RECV_SHADOW [${rel}]: Foliage/hedge meshes must set receiveShadow = false to prevent self-shadow shimmer!`);
      }
      // 3D) Block perimeter mountain rings / fake hill backdrops (compact rectangular diorama standard)
      if (/(?:buildPerimeterMountains|addMountainRing|farMountainRing|mountainBackdrop)/i.test(stripped)) {
        flickerErr++;
        issues.push(`TEMPLATE_PERIMETER_MOUNTAIN [${rel}]: Perimeter mountain rings are forbidden under the compact rectangular diorama standard!`);
      }
    }
  }
}

const totalFail = syntaxBad + missingImports + flickerErr;
console.log(`VERIFY_SUITE (node --check): ${targets.length} files, MISSING_IMPORTS: ${missingImports}, SYNTAX_BAD: ${syntaxBad}, FLICKER_ERR: ${flickerErr}, MS: ${Date.now() - t0}`);
for (const line of issues) console.error('  ❌', line);
console.log(`TOTAL FAIL: ${totalFail}`);
process.exit(totalFail === 0 ? 0 : 1);
