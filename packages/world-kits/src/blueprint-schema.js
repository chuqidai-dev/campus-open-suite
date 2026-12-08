/**
 * Model-Agnostic Declarative Building Blueprint Schema & Validator (v1.0)
 *
 * Pure zero-Three.js module usable in BOTH Node.js CLI (`campus_cli validate-blueprint`)
 * and runtime WebGL (`campus-blueprint-builder.js`).
 *
 * Allows any LLM (DeepSeek, Qwen, GPT, Claude, Gemini) to author deterministic,
 * zero-flicker, #768-glass-compliant buildings with structured JSON fix hints
 * instead of hand-calculating hundreds of Three.js BoxGeometry coordinates.
 */

export const BLUEPRINT_SCHEMA_VERSION = 'campus-blueprint/v1';

export const BLUEPRINT_STYLE_PRESETS = Object.freeze({
  modern_glass: {
    label: '现代浅石材 × #768 天蓝幕墙玻璃',
    glassPreset: 'sky_blue',
    overrides: {
      stoneWhite: 0xeeeae0,
      stoneWarm: 0xdad3c4,
      stoneLightGray: 0xd0d4dc,
      stoneDarkTrim: 0x525a66,
      roofSlate: 0x6f7680,
    },
  },
  neoclassical_stone: {
    label: '新古典象牙金花岗岩 × 拱窗列柱',
    glassPreset: 'sky_blue',
    overrides: {
      stoneWhite: 0xf0eadb,
      stoneWarm: 0xe3d6be,
      stoneAshlar: 0xe8dec9,
      stoneLightGray: 0xd8d0c0,
      stoneDarkTrim: 0x5a564f,
      roofSlate: 0x77736c,
    },
  },
  red_brick_heritage: {
    label: '红砖历史教学楼 × 暖砂石腰线与坡屋顶',
    glassPreset: 'deep_slate',
    overrides: {
      stoneWhite: 0xb66048,
      stoneWarm: 0xe2d6c0,
      stoneAshlar: 0x9f503a,
      stoneLightGray: 0xc9beac,
      stoneDarkTrim: 0x4b4644,
      roofTileGray: 0x595e68,
    },
  },
  minimalist_concrete: {
    label: '极简清水混凝土 × 竖向百叶肋与钢玻雨棚',
    glassPreset: 'deep_slate',
    overrides: {
      stoneWhite: 0xdde0e4,
      stoneWarm: 0xc8cdd4,
      stoneLightGray: 0xbcc3cc,
      stoneDarkTrim: 0x3f4752,
      roofSlate: 0x636b75,
    },
  },
});

export const ALLOWED_FACADE_STYLES = Object.freeze([
  'recessed_bays',
  'arched_bays',
  'fluted_fins',
  'colonnade_upper_bays',
]);

export const ALLOWED_ROOF_STYLES = Object.freeze([
  'hollow_parapet',
  'pitched_gable',
]);

export const ALLOWED_EVIDENCE_TIERS = Object.freeze(['L1', 'L2', 'L3']);

function isFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Validate a declarative building blueprint JSON object.
 * Returns structured errors with `fixHint` so text-only LLMs (e.g. DeepSeek) can self-repair.
 */
export function validateBuildingBlueprint(bp) {
  const errors = [];
  const warnings = [];
  const addErr = (code, field, message, fixHint) => errors.push({ code, field, message, fixHint });
  const addWarn = (code, field, message) => warnings.push({ code, field, message });

  if (!bp || typeof bp !== 'object' || Array.isArray(bp)) {
    addErr('BLUEPRINT_NOT_OBJECT', '$', 'Blueprint root must be a JSON object.', 'Provide a JSON object matching schemaVersion "campus-blueprint/v1".');
    return { valid: false, errors, warnings };
  }

  if (bp.schemaVersion !== BLUEPRINT_SCHEMA_VERSION) {
    addErr('BLUEPRINT_BAD_SCHEMA', 'schemaVersion', `Expected "${BLUEPRINT_SCHEMA_VERSION}", got "${bp.schemaVersion}".`, `Set "schemaVersion": "${BLUEPRINT_SCHEMA_VERSION}".`);
  }
  if (!bp.id || !/^[a-z][a-z0-9_-]{1,40}$/.test(String(bp.id))) {
    addErr('BLUEPRINT_BAD_ID', 'id', 'id must be 2-41 chars lowercase slug [a-z0-9_-].', 'Set e.g. "id": "academic_library".');
  }
  if (!bp.name || typeof bp.name !== 'string' || bp.name.trim().length < 2) {
    addErr('BLUEPRINT_BAD_NAME', 'name', 'name must be a non-empty string.', 'Set a clear building display name.');
  }
  if (!BLUEPRINT_STYLE_PRESETS[bp.style]) {
    addErr('BLUEPRINT_BAD_STYLE', 'style', `Unknown style "${bp.style}".`, `Use one of: ${Object.keys(BLUEPRINT_STYLE_PRESETS).join(', ')}.`);
  }

  // Footprint checks
  const fp = bp.footprint;
  if (!fp || typeof fp !== 'object') {
    addErr('BLUEPRINT_MISSING_FOOTPRINT', 'footprint', 'Missing footprint object.', 'Add "footprint": { "cx": 0, "cz": 0, "width": 36, "depth": 20, "baseY": 0.16, "plinthH": 3.8, "floors": 4, "floorH": 3.6 }.');
  } else {
    if (!isFiniteNum(fp.cx) || !isFiniteNum(fp.cz)) {
      addErr('BLUEPRINT_BAD_CENTER', 'footprint.cx/cz', 'cx and cz must be finite numbers (meters).', 'Provide numeric world center coordinates cx and cz.');
    }
    if (!isFiniteNum(fp.width) || fp.width < 6 || fp.width > 160) {
      addErr('BLUEPRINT_BAD_WIDTH', 'footprint.width', `width=${fp.width} out of safe range [6, 160]m.`, 'Set footprint.width between 6 and 160 meters.');
    }
    if (!isFiniteNum(fp.depth) || fp.depth < 6 || fp.depth > 160) {
      addErr('BLUEPRINT_BAD_DEPTH', 'footprint.depth', `depth=${fp.depth} out of safe range [6, 160]m.`, 'Set footprint.depth between 6 and 160 meters.');
    }
    if (!isFiniteNum(fp.floors) || !Number.isInteger(fp.floors) || fp.floors < 1 || fp.floors > 14) {
      addErr('BLUEPRINT_BAD_FLOORS', 'footprint.floors', `floors=${fp.floors} must be an integer in [1, 14].`, 'Set footprint.floors to an integer between 1 and 14.');
    }
    if (!isFiniteNum(fp.floorH) || fp.floorH < 2.6 || fp.floorH > 6.5) {
      addErr('BLUEPRINT_BAD_FLOOR_H', 'footprint.floorH', `floorH=${fp.floorH} out of range [2.6, 6.5]m.`, 'Set footprint.floorH between 2.6 and 6.5 meters (typical 3.4-4.2m).');
    }
    if (fp.plinthH !== undefined && (!isFiniteNum(fp.plinthH) || fp.plinthH < 0 || fp.plinthH > 7.5)) {
      addErr('BLUEPRINT_BAD_PLINTH', 'footprint.plinthH', `plinthH=${fp.plinthH} out of range [0, 7.5]m.`, 'Set footprint.plinthH between 0 and 7.5 meters (typical 3.2-4.2m).');
    }
  }

  // All 4 directional facades required (Zero-Omission rule!)
  const facades = bp.facades;
  const dirs = ['south', 'north', 'east', 'west'];
  if (!facades || typeof facades !== 'object') {
    addErr('BLUEPRINT_MISSING_FACADES', 'facades', 'Missing facades object with south/north/east/west definitions.', 'Define all 4 facades: south, north, east, west.');
  } else {
    for (const dir of dirs) {
      const f = facades[dir];
      if (!f || typeof f !== 'object') {
        addErr('BLUEPRINT_MISSING_FACADE', `facades.${dir}`, `Missing "${dir}" facade specification (Zero-Omission rule).`, `Add facades.${dir} with { "style": "recessed_bays", "bays": 6, "evidenceTier": "L2" }.`);
        continue;
      }
      if (!ALLOWED_FACADE_STYLES.includes(f.style)) {
        addErr('BLUEPRINT_BAD_FACADE_STYLE', `facades.${dir}.style`, `Invalid facade style "${f.style}".`, `Use one of: ${ALLOWED_FACADE_STYLES.join(', ')}.`);
      }
      if (f.style !== 'fluted_fins') {
        if (!isFiniteNum(f.bays) || !Number.isInteger(f.bays) || f.bays < 1 || f.bays > 36) {
          addErr('BLUEPRINT_BAD_BAYS', `facades.${dir}.bays`, `bays=${f.bays} must be integer [1, 36].`, `Set facades.${dir}.bays to an integer matching facade length (approx 1 bay per 3.5-5.5m).`);
        }
      }
      if (f.evidenceTier && !ALLOWED_EVIDENCE_TIERS.includes(f.evidenceTier)) {
        addErr('BLUEPRINT_BAD_TIER', `facades.${dir}.evidenceTier`, `Invalid evidenceTier "${f.evidenceTier}".`, 'Use "L1", "L2", or "L3".');
      }
      if (f.evidenceTier === 'L3' && (f.entranceCanopy || f.portal)) {
        addWarn('BLUEPRINT_L3_COMPLEX_WARN', `facades.${dir}`, 'L3 facade includes complex canopy/portal; verify you are not hallucinating unphotographed details.');
      }
    }
  }

  // Roof checks
  const roof = bp.roof;
  if (!roof || typeof roof !== 'object') {
    addErr('BLUEPRINT_MISSING_ROOF', 'roof', 'Missing roof specification.', 'Add "roof": { "style": "hollow_parapet", "parapetH": 0.85, "serviceCores": [] }.');
  } else {
    if (!ALLOWED_ROOF_STYLES.includes(roof.style)) {
      addErr('BLUEPRINT_BAD_ROOF_STYLE', 'roof.style', `Invalid roof.style "${roof.style}".`, `Use one of: ${ALLOWED_ROOF_STYLES.join(', ')}.`);
    }
    if (roof.parapetH !== undefined && (!isFiniteNum(roof.parapetH) || roof.parapetH < 0.2 || roof.parapetH > 2.4)) {
      addErr('BLUEPRINT_BAD_PARAPET', 'roof.parapetH', `parapetH=${roof.parapetH} out of [0.2, 2.4]m.`, 'Set roof.parapetH between 0.4 and 1.4m.');
    }
  }

  // Local Landscape checks (Subblock #6)
  const land = bp.localLandscape;
  if (!land || typeof land !== 'object') {
    addErr('BLUEPRINT_MISSING_LANDSCAPE', 'localLandscape', 'Missing localLandscape specification (Subblock 6).', 'Add "localLandscape": { "apronMargin": 2.4, "flowerBeds": [], "hedges": [], "treePits": [] }.');
  } else {
    if (Array.isArray(land.hedges)) {
      land.hedges.forEach((h, idx) => {
        if (!isFiniteNum(h?.x) || !isFiniteNum(h?.z) || !isFiniteNum(h?.w) || !isFiniteNum(h?.d)) {
          addErr('BLUEPRINT_BAD_HEDGE', `localLandscape.hedges[${idx}]`, 'Hedge requires numeric x, z, w, d.', 'Provide { "x": 0, "z": 12, "w": 6, "d": 1.2, "h": 0.72 }.');
        }
      });
    }
  }

  return {
    valid: errors.length === 0,
    schemaVersion: BLUEPRINT_SCHEMA_VERSION,
    errors,
    warnings,
  };
}
