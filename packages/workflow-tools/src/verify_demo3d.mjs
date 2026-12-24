#!/usr/bin/env node
/**
 * Gate 1 — Zero-Dependency Full-Repo Syntax, Import Resolution & Static Anti-Flicker Checker
 * Works across both Monorepo (`packages/*`, `apps/*`) and standalone (`demo3d/*`, `tools/*`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, IS_MONOREPO } from './_env.mjs';
import { scanComplianceViolations } from './compliance_rules.mjs';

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
    if (spec.includes('${')) continue; // skip template-literal code generators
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
      // 3E) Shared Vehicle Template Lock: cars MUST use createCampusCar(hex, 'sedan'|'suv'|'mini'); bikes & e-scooters/e-motos MUST use addCampusBikesBatch()
      if (!/campus-cars\.js$|campus-bikes\.js$|campus-prefab-kit\.js$/i.test(rel)) {
        const handmadeVehRe = /\b(?:const|let|var)\s+(matCarWheel|carWheelGeo|carBody|sedanBody|suvBody|miniCarBody|carCabin|carChassis|bikeFrame|bikeWheel|bikeBody|scooterBody|scooterWheel|ebikeFrame|ebikeWheel|motoFrame|motoWheel|motorcycleBody)\b\s*=/g;
        let vm;
        while ((vm = handmadeVehRe.exec(stripped)) !== null) {
          flickerErr++;
          issues.push(`TEMPLATE_HANDMADE_VEHICLE [${rel}]: Hand-built vehicle primitive "${vm[1]}" is forbidden; reuse shared createCampusCar(hex, 'sedan'|'suv'|'mini') from campus-cars.js or addCampusBikesBatch() from campus-bikes.js!`);
        }
        const handmadeVehFnRe = /\bfunction\s+((?:add|build|create)(?:Parked|Static|Simple|Custom)?(?:Car|Sedan|Suv|Bike|Bicycle|Scooter|Ebike|Moto|Motorcycle))\s*\([^)]*\)\s*\{([\s\S]{0,900}?)\}/g;
        let fm;
        while ((fm = handmadeVehFnRe.exec(stripped)) !== null) {
          const fnName = fm[1];
          const fnBody = fm[2] || '';
          if (/Sign|Tex|Mat|Rack|Bay|Zone|Pad|Line|Mark|Canopy|Shed|Curb/i.test(fnName)) continue;
          if (/new\s+THREE\.(?:BoxGeometry|CylinderGeometry)\b/.test(fnBody) && !/\b(?:createCampusCar|addCampusBikesBatch)\s*\(/.test(fnBody)) {
            flickerErr++;
            issues.push(`TEMPLATE_HANDMADE_VEHICLE [${rel}]: Custom vehicle builder "${fnName}()" builds raw THREE primitives instead of reusing createCampusCar() / addCampusBikesBatch()!`);
          }
        }
        // Catch wrong legacy keys passed to addCampusBikesBatch (rotY instead of yaw, or kind:'ebike'/'scooter' instead of isScooter:true)
        const bikeCallRe = /\baddCampusBikesBatch\s*\([\s\S]{0,1600}?\)/g;
        let bm;
        while ((bm = bikeCallRe.exec(stripped)) !== null) {
          const callTxt = bm[0];
          if (/\brotY\s*[:,\}]/.test(callTxt) || /\bkind\s*:[^\n,}]*['"](?:ebike|scooter|bike|moto)['"]/i.test(callTxt)) {
            flickerErr++;
            issues.push(`TEMPLATE_VEHICLE_API_MISUSE [${rel}]: addCampusBikesBatch items MUST use { x, y, z, yaw, color, isScooter } (never rotY or kind:'ebike')!`);
          }
        }
        if (/\baddCampusBikesBatch\s*\(/.test(stripped)) {
          const pushRe = /\.push\s*\(\s*\{[\s\S]{0,280}?\}\s*\)/g;
          let pm;
          while ((pm = pushRe.exec(stripped)) !== null) {
            if (/\brotY\s*[:,\}]/.test(pm[0]) && /\b(?:bike|ebike|scooter)\b/i.test(pm[0])) {
              flickerErr++;
              issues.push(`TEMPLATE_VEHICLE_API_MISUSE [${rel}]: bike batch item uses rotY/kind instead of { x, y, z, yaw, color, isScooter }!`);
            }
          }
        }
      }
      // 3F) Stylized Tree & Ground Style Lock: block custom_specimen tree bypasses & ad-hoc photorealistic Voronoi/cobble CanvasTexture paving
      if (/_campus3to2Patched\s*=\s*['"]custom_specimen['"]/.test(stripped)) {
        flickerErr++;
        issues.push(`TEMPLATE_CUSTOM_SPECIMEN_TREE [${rel}]: Setting _campus3to2Patched='custom_specimen' to bypass Campus_CozyTrees is forbidden; use unified createCozyTreeGroup() (supports broadleaf/oil_pine/magnolia/cedar/cypress/shrub)!`);
      }
      if (/(?:voronoi|crackedStone|cobbleStone|photorealPaving)/i.test(stripped) && /CanvasTexture/.test(stripped)) {
        flickerErr++;
        issues.push(`TEMPLATE_PHOTOREAL_GROUND_TEX [${rel}]: Ad-hoc photorealistic Voronoi/cobble CanvasTexture ground paving breaks unified watercolor-pixel style; reuse shared paving singletons or compileSitePlanToThree()!`);
      }
      // 3G) Clean Roofline Hard Lock (zero exemptions): forbid rooftop mechanical/equipment clutter on all buildings
      const roofEquipRe = /\b(?:solar(?:Panel|Array|Heater|Water|Roof|Cell|Frame|Tube|Tank|PV|Mat)\w*|make[A-Za-z]*Solar(?:Array|Roof|Panel)\w*|waterHeater\w*|coolingTower\w*|wRoofAc\w*|roof(?:Ac|AC|Hvac|HVAC|Chiller|Fan|Vent|Mech|Equip|Unit|Condenser|Cooler|Louver|Exhaust|Duct|Pipe|Solar|Heater|Tank|Mach|Plant|Walkway|StairBulkhead|Pent(?:house)?|Catwalk|Ladder)\w*|addRoof(?:Mech|Hvac|Ac|AC|Chiller|Vent|Equip|Fan|Solar|Heater|Walkway|StairBulkhead|Pent(?:house)?|Catwalk|Ladder)\w*|pushRooftop[A-Za-z]*|rooftop(?:Ac|AC|Hvac|HVAC|Solar|Unit|Equip|Chiller|Vent|Fan|Heater|Mech|Walkway|Catwalk)\w*|create[A-Za-z]*Roof(?:Louver|Hvac|Equip|Solar|Walkway)\w*|mat(?:Lib)?(?:RoofLouver|RoofHvac|RoofWalkway|RoofVent|RoofEquip|RoofPent|RoofPipe|Solar|Chiller|Hvac)\w*|addHvac[A-Za-z]*|hvac(?:Base|Pad|Unit|Cluster|Box|Screen|DarkMetal)\w*|penthouseWall\w*)\b/g;
      const roofHits = [...new Set(stripped.match(roofEquipRe) || [])];
      if (roofHits.length > 0) {
        flickerErr++;
        issues.push(`TEMPLATE_ROOFTOP_EQUIPMENT [${rel}]: Rooftop equipment clutter [${roofHits.slice(0, 6).join(', ')}] is forbidden under the Clean Roofline Hard Lock! Keep roofs purely architectural (deck/tiles, eaves, parapets, skylights, or green roof terraces).`);
      }
      // 3H) Enterable Space Zero Floor Portal Pad Lock: use smooth proximity auto-doors (campus-auto-door.js) instead of black/glowing mats
      const portalPadRe = /\b(?:matPortalPad|matPortalUp|matPortalDn|matPortalGlow|addPortalPadVisual|addOutdoorMat|addExitGlowPad|portalStrip|portalMarkersGrp|portalGlowMat|portalGlow|makeSubtleFloorRoomTex|floorPortalPad|entryPortalPad)\b/g;
      const padHits = [...new Set(stripped.match(portalPadRe) || [])];
      if (padHits.length > 0) {
        flickerErr++;
        issues.push(`TEMPLATE_PORTAL_FLOOR_PAD [${rel}]: Enterable floor portal pads [${padHits.slice(0, 6).join(', ')}] are forbidden; use proximity auto-opening doors (campus-auto-door.js)!`);
      }
      // 3I) Shared Aquatic Plant Template Lock
      if (!/campus-aquatic-plants\.js$|campus-prefab-kit\.js$|campus-waterfront-kit\.js$/i.test(rel)) {
        const handmadeAqRe = /\b(?:function\s+(createLilyPadGeometry|buildStylizedLotus|buildReed|buildLotus|buildCattail|createReedGeo|createLotusGeo)|(?:const|let|var)\s+(lilyPadGeo|lotusPadGeo|lotusPetalGeo|reedStalkGeo|reedPlumeGeo|cattailGeo|cattailHeadGeo|reedConeGeo)\s*=)/g;
        let am;
        while ((am = handmadeAqRe.exec(stripped)) !== null) {
          flickerErr++;
          issues.push(`TEMPLATE_HANDMADE_AQUATIC [${rel}]: Hand-built aquatic plant "${am[1] || am[2]}" is forbidden; reuse shared campus-aquatic-plants.js!`);
        }
      }
      // 3J) Unified Interior Warm-Beige Wall Cap Lock (no dark/black wall caps in interiors)
      if (/interior/i.test(rel) && !/interior-kit/i.test(rel)) {
        const capRe = /\b(?:matWallCap|wallCap)\s*[:=][^;\n]{0,160}?0x([0-9a-fA-F]{6})\b/g;
        let cm;
        while ((cm = capRe.exec(stripped)) !== null) {
          const hex = parseInt(cm[1], 16);
          const luma = (0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255)) / 255;
          if (luma < 0.62) {
            flickerErr++;
            issues.push(`TEMPLATE_INTERIOR_DARK_WALL_CAP [${rel}]: Dark interior wallCap 0x${cm[1]} (luma=${luma.toFixed(2)}) is forbidden; use warm beige 0xe4ddd0 or shared interior-kit/interior-materials.js!`);
          }
        }
      }
      // 3K) Automatic Privacy, IP & Compliance Desensitization Lock (Gate 2C)
      const compViolations = scanComplianceViolations(txt, rel, { checkComments: true });
      if (compViolations.length > 0) {
        const uniq = [...new Set(compViolations.map((v) => `${v.tag}:${v.sample}`))];
        flickerErr++;
        issues.push(`TEMPLATE_COMPLIANCE_SENSITIVE [${rel}]: Compliance desensitization violations [${uniq.slice(0, 6).join(', ')}] — remove logos/QR/calligraphy fonts/commercial brands/real phones/CCTV/fire-hydrants/utility-houses/real-room-numbers & photo-filename comments!`);
      }
    }
  }
}

const totalFail = syntaxBad + missingImports + flickerErr;
console.log(`VERIFY_SUITE (node --check): ${targets.length} files, MISSING_IMPORTS: ${missingImports}, SYNTAX_BAD: ${syntaxBad}, FLICKER_ERR: ${flickerErr}, MS: ${Date.now() - t0}`);
for (const line of issues) console.error('  ❌', line);
console.log(`TOTAL FAIL: ${totalFail}`);
process.exit(totalFail === 0 ? 0 : 1);
