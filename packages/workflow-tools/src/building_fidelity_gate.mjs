#!/usr/bin/env node
/**
 * Gate 4 — Quantitative L1 Building Fidelity Gate & 2.1m Entrance / 18m / 40m Close-Up Shot Generator
 * (`building_fidelity_gate.mjs`, Workflow v5.1 / Gate v3.8 Archetype & Entrance-Aware)
 *
 * Prevents untextured plastic box buildings, afterthought doorways, or aerial-only inspection blind spots by grading
 * every L1 building file on 6 hard engineering gates + main-entrance craft verification:
 *   A) Dedicated procedural/micro-texture craft (texCraft >= 2)
 *   B) Sculpted non-box geometry richness (customGeo >= 6)
 *   C) 5-layer facade articulation (>= 4/5) + structural density (>= 55) + palette depth (>= 8)
 *   D) Physical glass tri-time compliance (_isWindowGlass / _isSkylightGlass / shared MAT.glass*)
 *   E) 6-facade anti-filler thickness check + L1 main-entrance craft check (MODEST_ENTRANCE_CRAFT)
 *   F) Clean Roofline Hard Lock (ROOFTOP_EQUIPMENT_FORBIDDEN — zero rooftop solar/AC/HVAC/penthouse clutter)
 *
 * Also supports `--emit-closeup-spec=<out.json>` to generate 2.1m eye-level 10.5m main-entrance shots +
 * 18m face-level close-ups + 45° corner hero + 40m 45° midrange street/plaza seam shots for `verify_shot.mjs --spec-file=...`.
 *
 * Usage:
 *   node packages/workflow-tools/src/building_fidelity_gate.mjs --file=<building.js>[,b.js]
 *   node packages/workflow-tools/src/building_fidelity_gate.mjs --campus=<id> [--zone=<id>] [--emit-closeup-spec=<out.json>] [--no-fail]
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, MAPS_DIR, resolveMapFiles, loadZoneContracts } from './_env.mjs';
import { scanComplianceViolations } from './compliance_rules.mjs';

export const ROOF_EQUIP_RE = /\b(?:solar(?:Panel|Array|Heater|Water|Roof|Cell|Frame|Tube|Tank|PV|Mat)\w*|make[A-Za-z]*Solar(?:Array|Roof|Panel)\w*|waterHeater\w*|coolingTower\w*|wRoofAc\w*|roof(?:Ac|AC|Hvac|HVAC|Chiller|Fan|Vent|Mech|Equip|Unit|Condenser|Cooler|Louver|Exhaust|Duct|Pipe|Solar|Heater|Tank|Mach|Plant|Walkway|StairBulkhead|Pent(?:house)?|Catwalk|Ladder)\w*|addRoof(?:Mech|Hvac|Ac|AC|Chiller|Vent|Equip|Fan|Solar|Heater|Walkway|StairBulkhead|Pent(?:house)?|Catwalk|Ladder)\w*|pushRooftop[A-Za-z]*|rooftop(?:Ac|AC|Hvac|HVAC|Solar|Unit|Equip|Chiller|Vent|Fan|Heater|Mech|Walkway|Catwalk)\w*|create[A-Za-z]*Roof(?:Louver|Hvac|Equip|Solar|Walkway)\w*|mat(?:Lib)?(?:RoofLouver|RoofHvac|RoofWalkway|RoofVent|RoofEquip|RoofPent|RoofPipe|Solar|Chiller|Hvac)\w*|addHvac[A-Za-z]*|hvac(?:Base|Pad|Unit|Cluster|Box|Screen|DarkMetal)\w*|penthouseWall\w*)\b/g;

export const VALID_ARCHETYPES = new Set(['building', 'gate', 'pavilion', 'monument']);

export function detectArchetype(absPath, raw, cliOverride = 'auto') {
  if (cliOverride && cliOverride !== 'auto' && VALID_ARCHETYPES.has(cliOverride)) {
    return cliOverride;
  }
  const decl = raw.match(/LANDMARK_ARCHETYPE\s*=\s*['"](building|gate|pavilion|monument)['"]|@archetype\s*:\s*(building|gate|pavilion|monument)/i);
  if (decl) return (decl[1] || decl[2]).toLowerCase();
  const base = path.basename(absPath, '.js').toLowerCase();
  if (/(?:^|[-_])(?:gate|archway|paifang|portal)(?:$|[-_])/.test(base)) return 'gate';
  if (/(?:^|[-_])(?:pavilion|gazebo|pagoda|kiosk)(?:$|[-_])/.test(base)) return 'pavilion';
  if (/(?:^|[-_])(?:monument|sundial|statue|memorial|obelisk|stele)(?:$|[-_])/.test(base)) return 'monument';
  return 'building';
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

function extractFunctionBody(src, fnName) {
  const re = new RegExp(`function\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return null;
  let i = m.index + m[0].length;
  let depth = 1;
  let inStr = null;
  let inLC = false;
  let inBC = false;
  const start = i;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    const nxt = src[i + 1];
    if (inLC) { if (ch === '\n') inLC = false; i++; continue; }
    if (inBC) { if (ch === '*' && nxt === '/') { inBC = false; i += 2; continue; } i++; continue; }
    if (inStr) { if (ch === '\\') { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === '/' && nxt === '/') { inLC = true; i += 2; continue; }
    if (ch === '/' && nxt === '*') { inBC = true; i += 2; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; i++; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  return depth === 0 ? src.slice(start, i - 1) : null;
}

export function auditBuildingFile(absPath, tier = 'L1', archetypeOverride = 'auto') {
  const rel = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
  if (!fs.existsSync(absPath)) {
    return { file: rel, tier, archetype: 'building', exists: false, score: 0, passed: false, fails: [`FILE_NOT_FOUND: ${absPath}`], warns: [] };
  }
  const raw = fs.readFileSync(absPath, 'utf8');
  const archetype = detectArchetype(absPath, raw, archetypeOverride);
  const isNonWindowArchetype = archetype === 'gate' || archetype === 'pavilion' || archetype === 'monument';
  const code = stripComments(raw);
  const lines = raw.split('\n').length;
  const sizeKB = +(Buffer.byteLength(raw, 'utf8') / 1024).toFixed(1);

  // 1) Procedural / micro-texture craft
  const texCreates = (code.match(/\b(?:CanvasTexture|DataTexture|makeDataTex|createCanvasTex|makeCanvasTex|create[A-Z]\w*Tex(?:ture)?|make[A-Z]\w*Tex(?:ture)?|build[A-Z]\w*Tex(?:ture)?)\s*\(/g) || []).length;
  const mapPropCount = (code.match(/\bmap\s*:/g) || []).length;

  const localMatDirect = [...code.matchAll(/new\s+THREE\.Mesh(?:Standard|Physical|Lambert|Phong|Basic)Material\s*\(\s*\{([\s\S]{0,420}?)\}/g)];
  const localMatHelper = [...code.matchAll(/\b(?:mk|makeMat|mkMat|makeLocalMat|makeDisposableMat)\s*\(\s*\{([\s\S]{0,360}?)\}/g)];
  const allLocalMatBlocks = [...localMatDirect, ...localMatHelper].map((m) => m[1]);
  let localSolidCount = 0;
  let localTexturedCount = 0;
  for (const blk of allLocalMatBlocks) {
    if (/_isWindowGlass|_isSkylightGlass|transparent\s*:\s*true|emissive\s*:/i.test(blk)) continue;
    if (/\b(?:map|bumpMap|normalMap|roughnessMap)\s*:/i.test(blk)) localTexturedCount++;
    else if (/\bcolor\s*:/i.test(blk)) localSolidCount++;
  }
  const sharedMatRefs = new Set([...code.matchAll(/\b(?:MAT|mats|archP|M)\s*\.\s*([A-Za-z_]\w*)/g)].map((m) => m[1]));
  const totalMatLayers = allLocalMatBlocks.length + sharedMatRefs.size;
  const flatSolidRatio = (localSolidCount + localTexturedCount) > 0
    ? Math.round((localSolidCount / (localSolidCount + localTexturedCount)) * 100)
    : 0;

  // 2) Non-box sculpted geometry richness
  const customGeoDirect = (code.match(/new\s+THREE\.(?:Extrude|Shape|Cylinder|Cone|Sphere|Torus|Tube|Lathe|Ring|Buffer|Circle|Icosahedron|Dodecahedron)Geometry\s*\(/g) || []).length;
  const customGeoHelpers = (code.match(/\b(?:addArch|addArched|addDome|addColumn|addCylinder|addPillarRound|addSlopeRoof|addGableRoof|addHipRoof|addExtrude|createArch|buildArch|addCanopyCurve)\s*\(/g) || []).length;
  const customGeoCount = customGeoDirect + customGeoHelpers;

  // 3) Structural call density
  const structCalls = (code.match(/\b(?:new\s+THREE\.Mesh|addBoxMesh|addBox|mkBox|makeBox|placeBox|box|addWall|addSlab|addTrim|addPillar|addBay|addWindowWall|addArch|addCornice|addStep|addColumn|addRib|addLouver|addPanel|addCylinder|addMesh|buildBuildingFromBlueprint)\s*\(|\.[A-Za-z_]\w*\.push\s*\(/g) || []).length;

  // 4) Archetype-aware facade / structural articulation
  const strata = isNonWindowArchetype
    ? {
        piers: /\b(?:pilaster|column|pillar|pier|colonnade|arch|post|buttress|plinth|drum)\b|立柱|壁柱|柱墩|拱券|石柱/i.test(raw),
        crown: /\b(?:cornice|eave|overhang|parapet|coping|fascia|frieze|entablature|gable|hipRoof|pediment|roofTile|ridge|finial|architrave|cap)\b|挑檐|额枋|檐口|压顶|屋脊|宝顶|门额/i.test(raw),
        grounding: /\b(?:step|stair|plinth|podium|pedestal|base|apron|curb|terrace|threshold)\b|台阶|踏步|台基|基座|须弥座|门洞|散水/i.test(raw),
        craftDetail: /\b(?:louver|louvre|grille|balcony|railing|balustrade|recess|niche|sign|plaque|relief|lattice|corbel|bracket|dougong|lion|urn|ironGate|wrought|finial|inscription|carving|medallion|boss|flut)\b|百叶|格栅|栏杆|花砖|浮雕|铭牌|匾额|斗拱|石狮|花钵|铁艺|柱槽|叠涩/i.test(raw),
      }
    : {
        mullions: /\b(?:mullion|transom|sash|winFrame|windowFrame|frameBar|glazFrame|addWindowWall|mullionsPerBay)\b|窗框|窗棂|竖梃|横梃/i.test(raw),
        pilasters: /\b(?:pilaster|column|pillar|pier|colonnade|rib|fin|buttress|pierW|pierOut)\b|立柱|壁柱|柱廊|竖肋/i.test(raw),
        cornice: /\b(?:cornice|eave|overhang|parapet|coping|fascia|frieze|entablature|gable|hipRoof|standingSeam|pediment)\b|挑檐|女儿墙|檐口|压顶/i.test(raw),
        grounding: /\b(?:portico|canopy|step|stair|plinth|podium|porch|vestibule|arch|apron|scupper)\b|门斗|雨棚|台阶|踏步|台基|基座|拱券|散水/i.test(raw),
        fineRelief: /\b(?:louver|louvre|grille|balcony|railing|balustrade|recess|niche|sign|plaque|emblem|logo|relief|lattice)\b|百叶|格栅|阳台|栏杆|花砖|浮雕|铭牌/i.test(raw),
      };
  const strataTotal = Object.keys(strata).length;
  const strataReq = isNonWindowArchetype ? 3 : 4;
  const strataCount = Object.values(strata).filter(Boolean).length;

  // 5) Physical glass tri-time compliance
  const hasExplicitGlassTag = /_(?:isWindowGlass|isSkylightGlass)\s*[:=]\s*true/.test(code);
  const usesSharedPhysicalGlass = /\b(?:MAT|mats|archP)\s*\.\s*glass[A-Za-z0-9_]*/.test(code) || /\bbuildBuildingFromBlueprint\s*\(/.test(code);
  const mentionsGlass = /\b(?:glass|glaz|window|curtainWall)\b/i.test(code);
  const glassCompliant = !mentionsGlass || hasExplicitGlassTag || usesSharedPhysicalGlass;

  // 6) 6-facade anti-filler thickness check
  const subBlockNames = ['buildFacade_South', 'buildFacade_North', 'buildFacade_East', 'buildFacade_West', 'buildRoof_And_Parapet', 'buildLocal_Landscape'];
  const presentSubBlocks = subBlockNames.filter((fn) => raw.includes(`function ${fn}`));
  const thinFacades = [];
  if (presentSubBlocks.length >= 4) {
    for (const fn of presentSubBlocks) {
      const bodyRaw = extractFunctionBody(raw, fn);
      if (bodyRaw === null) continue;
      const isL3Marked = /L3|缺图|禁脑补|盲区|unverified/i.test(bodyRaw);
      const bodyCode = stripComments(bodyRaw);
      const hasHelperDelegation = /\b(?:emit|build|render|create|make)[A-Z]\w*\s*\(/.test(bodyCode);
      const fnCalls = (bodyCode.match(/\b(?:new\s+THREE\.Mesh|addBoxMesh|addBox|mkBox|box|addWall|addWindowWall|addArch|addPart|addTrim|addPillar|addBay|addStandard|placeTree|placeFormal|placeBench|placeLamp|emit[A-Z]\w*|build[A-Z]\w*|add[A-Z]\w*)\s*\(|\.[A-Za-z_]\w*\.push\s*\(/g) || []).length;
      if (!isL3Marked && !hasHelperDelegation && fnCalls < 3) {
        thinFacades.push(`${fn} (${fnCalls} calls)`);
      }
    }
  }

  const fails = [];
  const warns = [];
  const isL1 = tier === 'L1';
  const usesBlueprintCompiler = /\bbuildBuildingFromBlueprint\s*\(/.test(code);

  // Gate A: Dedicated micro-texture craft
  const minTex = archetype === 'monument' ? 1 : 2;
  const effectiveTex = texCreates + Math.min(4, localTexturedCount) + (usesBlueprintCompiler ? 4 : 0);
  if (isL1 && effectiveTex < minTex) {
    fails.push(`NO_DEDICATED_BUILDING_TEXTURES: dedicated textures=${texCreates} (flatSolidRatio=${flatSolidRatio}%, ${localSolidCount} untextured local materials). L1[${archetype}] landmarks need >= ${minTex} micro-textured facade/roof DataTextures or CanvasTextures.`);
  } else if (isL1 && localSolidCount >= 6 && flatSolidRatio >= 75) {
    warns.push(`HIGH_FLAT_SOLID_RATIO: ${localSolidCount} untextured local solid materials (${flatSolidRatio}%). Consider adding subtle procedural micro-textures.`);
  }

  // Gate B: Sculpted non-box geometry
  const minCustomGeo = archetype === 'monument' ? 4 : 6;
  const effectiveCustomGeo = customGeoCount + (usesBlueprintCompiler ? 6 : 0);
  if (isL1 && effectiveCustomGeo < minCustomGeo) {
    fails.push(`LOW_NON_BOX_GEOMETRY: sculpted/curved/column/arch geometries=${customGeoCount} (L1[${archetype}] threshold >= ${minCustomGeo}). Avoid 100% BoxGeometry block fillers.`);
  } else if (isL1 && effectiveCustomGeo < 10 && archetype === 'building') {
    warns.push(`MODEST_NON_BOX_GEOMETRY: non-box geometries=${customGeoCount} (passes >= 6; recommend 12+ for hero landmarks).`);
  }

  // Gate C: Archetype-aware articulation & density
  const minStructCalls = archetype === 'monument' ? 25 : (isNonWindowArchetype ? 40 : 55);
  const minMatLayers = archetype === 'monument' ? 5 : 8;
  if (isL1 && !usesBlueprintCompiler && strataCount < strataReq) {
    const missingStrata = Object.entries(strata).filter(([, ok]) => !ok).map(([k]) => k).join(', ');
    fails.push(`LOW_FACADE_ARTICULATION: L1[${archetype}] hit ${strataCount}/${strataTotal} layers (missing: ${missingStrata}; require >= ${strataReq}/${strataTotal}; set LANDMARK_ARCHETYPE for non-building structures).`);
  }
  if (isL1 && !usesBlueprintCompiler && structCalls < minStructCalls) {
    fails.push(`LOW_STRUCTURAL_DENSITY: structural calls=${structCalls} (L1[${archetype}] threshold >= ${minStructCalls}; ${sizeKB}KB / ${lines} lines).`);
  }
  if (isL1 && !usesBlueprintCompiler && totalMatLayers < minMatLayers) {
    fails.push(`MONOCHROME_MATERIAL_PALETTE: material layers=${totalMatLayers} (L1[${archetype}] threshold >= ${minMatLayers}).`);
  }

  // Gate D: Physical glass tri-time compliance
  if (!glassCompliant) {
    fails.push('MISSING_PHYSICAL_GLASS_TAG: glass/window materials must tag `_isWindowGlass = true` / `_isSkylightGlass = true` or reuse physical glass presets.');
  }

  // Gate E: 6-facade anti-filler thickness + L1 main-entrance craft check
  if (isL1 && thinFacades.length > 0) {
    fails.push(`THIN_FACADE_SUBBLOCK: non-L3 subblocks are too thin (< 3 calls): ${thinFacades.join(', ')}`);
  }
  if (isL1 && !usesBlueprintCompiler && archetype === 'building') {
    const hasDoorFrameOrHandle = /\b(?:winWhiteFrame|doorFrame|doorZ|doorW|doorBay|isDoorBay|pullHandle|handleX|handleZ|vestibule|portico)\b|门套|门斗|双开玻璃门|拉手|门扇/i.test(raw);
    const hasStepsOrRamp = /\b(?:step|stair|platTopY|platY|apron)\b|台阶|踏步|门厅平台|迎宾前坪/i.test(raw);
    if (!hasDoorFrameOrHandle || !hasStepsOrRamp) {
      warns.push(`MODEST_ENTRANCE_CRAFT: incomplete main-entrance craft (portal/double-door frame & handles=${hasDoorFrameOrHandle ? 'OK' : 'MISSING'}, above-curb steps/apron=${hasStepsOrRamp ? 'OK' : 'MISSING'}) — L1 main entrances are the 1.7m player's closest focal anchor and MUST pass a y=2.1m 10m eye-level close-up!`);
    }
  }

  // Gate F: Clean Roofline Hard Lock (zero exemptions)
  ROOF_EQUIP_RE.lastIndex = 0;
  const roofEquipHits = [...new Set(code.match(ROOF_EQUIP_RE) || [])];
  if (roofEquipHits.length > 0) {
    fails.push(`ROOFTOP_EQUIPMENT_FORBIDDEN: detected rooftop equipment identifiers [${roofEquipHits.slice(0, 8).join(', ')}] — violates Clean Roofline Hard Lock! Remove all solar panels, water heaters, AC/HVAC units, cooling towers, exhaust hoods, rooftop equipment louvers, and roof catwalks/penthouses.`);
  }

  // Gate G: Compliance & Desensitization Hard Lock (zero exemptions)
  const compViolations = scanComplianceViolations(raw, rel, { checkComments: true });
  if (compViolations.length > 0) {
    const uniq = [...new Set(compViolations.map((v) => `${v.tag}:${v.sample}`))];
    fails.push(`COMPLIANCE_SENSITIVE_FORBIDDEN: detected privacy/IP/compliance violations [${uniq.slice(0, 8).join(', ')}] — strip logos/QR/calligraphy fonts/commercial brands/real phones/CCTV/fire-hydrants/utility-houses/real-room-numbers & photo-filename comments.`);
  }

  let score = 0;
  score += Math.min(30, effectiveTex * 6);
  score += Math.min(25, Math.round((effectiveCustomGeo / 18) * 25));
  score += Math.round(((usesBlueprintCompiler ? Math.max(strataCount, strataReq) : strataCount) / strataTotal) * 20);
  score += Math.min(15, Math.round(((usesBlueprintCompiler ? Math.max(structCalls, 80) : structCalls) / 110) * 15));
  score += glassCompliant ? 5 : 0;
  score += Math.min(5, Math.round((Math.min(usesBlueprintCompiler ? Math.max(totalMatLayers, 10) : totalMatLayers, 15) / 15) * 5));
  if (flatSolidRatio >= 80 && localSolidCount >= 5) score = Math.max(0, score - 10);

  return {
    file: rel,
    tier,
    archetype,
    exists: true,
    lines,
    sizeKB,
    score,
    passed: fails.length === 0,
    metrics: {
      archetype,
      texCreates,
      mapPropCount,
      localSolidCount,
      localTexturedCount,
      flatSolidRatioPct: flatSolidRatio,
      sharedMatRefs: sharedMatRefs.size,
      totalMatLayers,
      customGeoCount,
      structCalls,
      strataCount,
      strataTotal,
      strata,
      glassCompliant,
      thinFacades,
    },
    fails,
    warns,
  };
}

export function buildCloseupShotSpecs(name, bounds, compareRefs = []) {
  const cx = +((bounds.minX + bounds.maxX) * 0.5).toFixed(1);
  const cz = +((bounds.minZ + bounds.maxZ) * 0.5).toFixed(1);
  const hw = Math.max(6, (bounds.maxX - bounds.minX) * 0.5);
  const hd = Math.max(6, (bounds.maxZ - bounds.minZ) * 0.5);
  const standOff = 18;
  const diagOff = Math.round(Math.max(hw, hd) + 22);
  const safeId = String(name || 'bldg').replace(/[^a-zA-Z0-9_-]/g, '_');
  const findRef = (face) => {
    const hit = (compareRefs || []).find((r) => String(r?.face || '').toLowerCase() === face);
    return (hit && hit.path && fs.existsSync(hit.path)) ? hit.path : undefined;
  };
  return [
    {
      file: `${safeId}_entrance_eye_south_10m.png`,
      label: `${safeId} · 2.1m Eye-Level South Entrance 10m Close-Up`,
      pos: [cx, 2.1, +(bounds.maxZ + 10.5).toFixed(1)],
      target: [cx, 2.2, +(bounds.maxZ - 1.5).toFixed(1)],
    },
    {
      file: `${safeId}_entrance_eye_north_10m.png`,
      label: `${safeId} · 2.1m Eye-Level North Entrance 10m Close-Up`,
      pos: [cx, 2.1, +(bounds.minZ - 10.5).toFixed(1)],
      target: [cx, 2.2, +(bounds.minZ + 1.5).toFixed(1)],
    },
    {
      file: `${safeId}_closeup_south_18m.png`,
      label: `${safeId} · 18m South Close-Up`,
      pos: [cx, 5.2, +(bounds.maxZ + standOff).toFixed(1)],
      target: [cx, 7.2, cz],
      ...(findRef('south') ? { compareRef: findRef('south') } : {}),
    },
    {
      file: `${safeId}_closeup_west_18m.png`,
      label: `${safeId} · 18m West Close-Up`,
      pos: [+(bounds.minX - standOff).toFixed(1), 5.2, cz],
      target: [cx, 7.2, cz],
      ...(findRef('west') ? { compareRef: findRef('west') } : {}),
    },
    {
      file: `${safeId}_closeup_east_18m.png`,
      label: `${safeId} · 18m East Close-Up`,
      pos: [+(bounds.maxX + standOff).toFixed(1), 5.2, cz],
      target: [cx, 7.2, cz],
      ...(findRef('east') ? { compareRef: findRef('east') } : {}),
    },
    {
      file: `${safeId}_closeup_north_18m.png`,
      label: `${safeId} · 18m North Close-Up`,
      pos: [cx, 5.2, +(bounds.minZ - standOff).toFixed(1)],
      target: [cx, 7.2, cz],
      ...(findRef('north') ? { compareRef: findRef('north') } : {}),
    },
    {
      file: `${safeId}_hero_corner_45deg.png`,
      label: `${safeId} · 45° Hero Corner`,
      pos: [+(cx + diagOff * 0.72).toFixed(1), 16.5, +(cz + diagOff * 0.72).toFixed(1)],
      target: [cx, 7.5, cz],
      ...(findRef('top') ? { compareRef: findRef('top') } : {}),
    },
    {
      file: `${safeId}_midrange_seam_ne_40m.png`,
      label: `${safeId} · 40m 45° NE Street-Seam Audit`,
      pos: [+(cx + Math.max(hw, 14) + 28).toFixed(1), 26.0, +(cz - Math.max(hd, 14) - 28).toFixed(1)],
      target: [cx, 2.0, cz],
    },
    {
      file: `${safeId}_midrange_seam_sw_40m.png`,
      label: `${safeId} · 40m 45° SW Street-Seam Audit`,
      pos: [+(cx - Math.max(hw, 14) - 28).toFixed(1), 26.0, +(cz + Math.max(hd, 14) + 28).toFixed(1)],
      target: [cx, 2.0, cz],
    },
  ];
}

function resolveFilePath(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (path.isAbsolute(s) && fs.existsSync(s)) return s;
  const cands = [
    path.resolve(s),
    path.resolve(REPO_ROOT, s),
    path.resolve(MAPS_DIR, s),
  ];
  return cands.find((c) => fs.existsSync(c)) || path.resolve(REPO_ROOT, s);
}

// CLI entrypoint
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('building_fidelity_gate.mjs')) {
  const argv = process.argv.slice(2);
  const getArg = (prefix, def = '') => {
    const hit = argv.find((a) => a.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : def;
  };
  const filesCli = getArg('--file=', '') || getArg('--files=', '');
  const campusCli = getArg('--campus=', '').trim().toLowerCase();
  const zoneCli = getArg('--zone=', '').trim().toLowerCase();
  const tierCli = getArg('--tier=', 'L1').trim().toUpperCase();
  const archetypeCli = getArg('--archetype=', 'auto').trim().toLowerCase();
  const emitSpecPath = getArg('--emit-closeup-spec=', '');
  const boundsCli = getArg('--bounds=', '');
  const noFail = argv.includes('--no-fail');
  const jsonOutPath = getArg('--json=', '');

  const targets = [];
  const closeupZones = [];

  if (filesCli) {
    for (const raw of filesCli.split(',').map((s) => s.trim()).filter(Boolean)) {
      targets.push({ absPath: resolveFilePath(raw), tier: tierCli, id: path.basename(raw, '.js') });
    }
  } else if (campusCli) {
    const mf = resolveMapFiles(campusCli);
    const { zoneContracts } = loadZoneContracts(campusCli);
    for (const c of zoneContracts) {
      if (!c || c.tier === 'ENV' || !c.ownerFile) continue;
      if (zoneCli && String(c.id || '').toLowerCase() !== zoneCli) continue;
      targets.push({ absPath: path.join(mf.dir, c.ownerFile), tier: c.tier || 'L1', id: c.id });
      if (Number.isFinite(c.minX) && Number.isFinite(c.maxX)) {
        closeupZones.push({ id: c.id, bounds: { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ }, compareRefs: c.compareRefs || [] });
      }
    }
    if (!targets.length && mf.buildingsPath && fs.existsSync(mf.buildingsPath)) {
      targets.push({ absPath: mf.buildingsPath, tier: tierCli, id: `${campusCli}-buildings` });
    }
  } else {
    console.error('Usage: node building_fidelity_gate.mjs --file=<bldg.js>[,b.js] | --campus=<id> [--zone=<id>] [--emit-closeup-spec=<out.json>] [--no-fail]');
    process.exit(1);
  }

  if (!targets.length) {
    console.error(`NO_TARGETS_FOUND (campus=${campusCli || '-'}, zone=${zoneCli || '-'})`);
    process.exit(1);
  }

  const reports = targets.map((t) => ({ id: t.id, ...auditBuildingFile(t.absPath, t.tier, archetypeCli) }));
  const failCount = reports.filter((r) => !r.passed).length;

  console.log(`\n=== [Gate 4 · Archetype & Entrance-Aware L1 Building Fidelity Gate v3.8] (${reports.length} targets) ===`);
  for (const r of reports) {
    const icon = r.passed ? 'PASS' : 'FAIL';
    const m = r.metrics || {};
    console.log(`\n[${icon}] [${r.tier}/${r.archetype || 'building'}] ${r.file} — score=${r.score}/100 (${r.lines || 0}L, ${r.sizeKB || 0}KB)`);
    if (r.exists) {
      console.log(`   metrics: tex=${m.texCreates} | flatSolid=${m.flatSolidRatioPct}% | customGeo=${m.customGeoCount} | structCalls=${m.structCalls} | strata=${m.strataCount}/${m.strataTotal || 5} | mats=${m.totalMatLayers} | glass=${m.glassCompliant ? 'OK' : 'MISSING'}`);
    }
    for (const f of r.fails) console.log(`   ❌ ${f}`);
    for (const w of r.warns) console.log(`   ⚠️ ${w}`);
  }

  if (emitSpecPath) {
    let specs = [];
    if (boundsCli) {
      const n = boundsCli.split(',').map((s) => parseFloat(s.trim()));
      if (n.length === 4 && n.every(Number.isFinite)) {
        specs = buildCloseupShotSpecs(zoneCli || targets[0].id, {
          minX: Math.min(n[0], n[2]), maxX: Math.max(n[0], n[2]),
          minZ: Math.min(n[1], n[3]), maxZ: Math.max(n[1], n[3]),
        });
      }
    } else {
      for (const cz of closeupZones) {
        specs.push(...buildCloseupShotSpecs(cz.id, cz.bounds, cz.compareRefs));
      }
    }
    if (specs.length) {
      fs.mkdirSync(path.dirname(path.resolve(emitSpecPath)), { recursive: true });
      fs.writeFileSync(emitSpecPath, JSON.stringify(specs, null, 2) + '\n', 'utf8');
      console.log(`\nSAVED_CLOSEUP_SHOT_SPEC: ${path.resolve(emitSpecPath)} (${specs.length} 2.1m-entrance/18m/40m shots)`);
    }
  }

  if (jsonOutPath) {
    fs.mkdirSync(path.dirname(path.resolve(jsonOutPath)), { recursive: true });
    fs.writeFileSync(jsonOutPath, JSON.stringify({ total: reports.length, failed: failCount, reports }, null, 2) + '\n', 'utf8');
    console.log('SAVED_FIDELITY_JSON:', path.resolve(jsonOutPath));
  }

  console.log(`\nBUILDING_FIDELITY_GATE_RESULT: ${failCount === 0 ? 'PASS' : (noFail ? `REPORT_ONLY (${failCount} failed)` : `FAIL (${failCount} failed)`)}`);
  if (failCount > 0 && !noFail) process.exit(1);
}
