/**
 * Model-Agnostic Declarative Building Blueprint Schema & Validator (v2.0)
 *
 * Accepts BOTH:
 *   - `campus-blueprint/v1` (single rectangular footprint)
 *   - `campus-blueprint/v2` (multi-wing `wings[]` for L/U/H/courtyard/temple+wings complexes,
 *     neoclassical triangular `pediment`, elevated skybridges `bridges[]`, and `courtyard` decks)
 *
 * Pure zero-Three.js module usable in Node.js CLI (`campus_cli validate-blueprint`)
 * and runtime WebGL (`campus-blueprint-builder.js`).
 */

export const BLUEPRINT_SCHEMA_VERSION = 'campus-blueprint/v2';
export const SUPPORTED_BLUEPRINT_VERSIONS = Object.freeze([
  'campus-blueprint/v1',
  'campus-blueprint/v2',
]);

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
    label: '新古典象牙金花岗岩 × 拱窗列柱与三角山花',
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

function validateFacadeSet(facades, fieldPrefix, addErr, addWarn) {
  const dirs = ['south', 'north', 'east', 'west'];
  if (!facades || typeof facades !== 'object') {
    addErr('BLUEPRINT_MISSING_FACADES', fieldPrefix, `Missing ${fieldPrefix} object with south/north/east/west definitions.`, `Define all 4 facades under ${fieldPrefix}: south, north, east, west.`);
    return;
  }
  for (const dir of dirs) {
    const f = facades[dir];
    const fp = `${fieldPrefix}.${dir}`;
    if (!f || typeof f !== 'object') {
      addErr('BLUEPRINT_MISSING_FACADE', fp, `Missing "${dir}" facade specification (Zero-Omission rule).`, `Add ${fp} with { "style": "recessed_bays", "bays": 6, "evidenceTier": "L2" }.`);
      continue;
    }
    if (!ALLOWED_FACADE_STYLES.includes(f.style)) {
      addErr('BLUEPRINT_BAD_FACADE_STYLE', `${fp}.style`, `Invalid facade style "${f.style}".`, `Use one of: ${ALLOWED_FACADE_STYLES.join(', ')}.`);
    }
    if (f.style !== 'fluted_fins') {
      if (!isFiniteNum(f.bays) || !Number.isInteger(f.bays) || f.bays < 1 || f.bays > 36) {
        addErr('BLUEPRINT_BAD_BAYS', `${fp}.bays`, `bays=${f.bays} must be integer [1, 36].`, `Set ${fp}.bays to an integer matching facade length (approx 1 bay per 3.5-5.5m).`);
      }
    }
    if (f.evidenceTier && !ALLOWED_EVIDENCE_TIERS.includes(f.evidenceTier)) {
      addErr('BLUEPRINT_BAD_TIER', `${fp}.evidenceTier`, `Invalid evidenceTier "${f.evidenceTier}".`, 'Use "L1", "L2", or "L3".');
    }
    if (f.pediment && typeof f.pediment === 'object') {
      if (f.pediment.height !== undefined && (!isFiniteNum(f.pediment.height) || f.pediment.height < 1.0 || f.pediment.height > 10.0)) {
        addErr('BLUEPRINT_BAD_PEDIMENT', `${fp}.pediment.height`, `pediment.height=${f.pediment.height} out of [1.0, 10.0]m.`, 'Set pediment.height between 1.5 and 6.0 meters.');
      }
    }
    // Anti-hallucination hard locks (Zero-Imagination iron rule!)
    const hasOrnateFeatures = !!(f.entranceCanopy || f.portal || f.pediment || f.style === 'arched_bays' || f.style === 'fluted_fins');
    if (f.evidenceTier === 'L3' && hasOrnateFeatures) {
      addErr(
        'BLUEPRINT_L3_HALLUCINATION_BLOCKED',
        fp,
        `L3 (no-photo blind spot) facade "${dir}" must NOT fabricate ornate style/pediment/portal/canopy.`,
        `Remove pediment/portal/entranceCanopy and use plain "recessed_bays" (or draftStage: "whitebox_3a"), OR provide a real photo in evidenceRef and upgrade to L1.`
      );
    }
    if (f.evidenceTier === 'L1') {
      const ref = String(f.evidenceRef || '').trim();
      if (!ref || /<待填|todo|placeholder/i.test(ref)) {
        addErr(
          'BLUEPRINT_L1_MISSING_EVIDENCE_REF',
          `${fp}.evidenceRef`,
          `L1 facade "${dir}" claims real-photo sculpting but lacks a bound evidenceRef photo path.`,
          `Attach the real photo path (e.g. "evidenceRef": "raw_assets/<map>/south.jpg") or downgrade evidenceTier to "L2"/"L3".`
        );
      }
    }
  }
}

function validateRoofSpec(roof, fieldPrefix, addErr) {
  if (!roof || typeof roof !== 'object') {
    addErr('BLUEPRINT_MISSING_ROOF', fieldPrefix, `Missing ${fieldPrefix} specification.`, `Add "${fieldPrefix}": { "style": "hollow_parapet", "parapetH": 0.85 }.`);
    return;
  }
  if (!ALLOWED_ROOF_STYLES.includes(roof.style)) {
    addErr('BLUEPRINT_BAD_ROOF_STYLE', `${fieldPrefix}.style`, `Invalid roof.style "${roof.style}".`, `Use one of: ${ALLOWED_ROOF_STYLES.join(', ')}.`);
  }
  if (roof.parapetH !== undefined && (!isFiniteNum(roof.parapetH) || roof.parapetH < 0.2 || roof.parapetH > 2.4)) {
    addErr('BLUEPRINT_BAD_PARAPET', `${fieldPrefix}.parapetH`, `parapetH=${roof.parapetH} out of [0.2, 2.4]m.`, 'Set parapetH between 0.4 and 1.4m.');
  }
}

/**
 * Validate a declarative building blueprint JSON object (v1 or v2).
 */
export function validateBuildingBlueprint(bp) {
  const errors = [];
  const warnings = [];
  const addErr = (code, field, message, fixHint) => errors.push({ code, field, message, fixHint });
  const addWarn = (code, field, message) => warnings.push({ code, field, message });

  if (!bp || typeof bp !== 'object' || Array.isArray(bp)) {
    addErr('BLUEPRINT_NOT_OBJECT', '$', 'Blueprint root must be a JSON object.', 'Provide a JSON object matching schemaVersion "campus-blueprint/v2".');
    return { valid: false, errors, warnings };
  }

  if (!SUPPORTED_BLUEPRINT_VERSIONS.includes(bp.schemaVersion)) {
    addErr('BLUEPRINT_BAD_SCHEMA', 'schemaVersion', `Unsupported schemaVersion "${bp.schemaVersion}".`, `Set "schemaVersion": "${BLUEPRINT_SCHEMA_VERSION}".`);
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

  const hasWings = Array.isArray(bp.wings) && bp.wings.length > 0;
  const fp = bp.footprint;
  if (!fp || typeof fp !== 'object') {
    addErr('BLUEPRINT_MISSING_FOOTPRINT', 'footprint', 'Missing footprint object (origin cx/cz & baseY).', 'Add "footprint": { "cx": 0, "cz": 0, "width": 36, "depth": 20, "baseY": 0.16, "plinthH": 3.8, "floors": 4, "floorH": 3.6 }.');
  } else {
    if (!isFiniteNum(fp.cx) || !isFiniteNum(fp.cz)) {
      addErr('BLUEPRINT_BAD_CENTER', 'footprint.cx/cz', 'cx and cz must be finite numbers (meters).', 'Provide numeric world center coordinates cx and cz.');
    }
    if (!hasWings) {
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
        addErr('BLUEPRINT_BAD_FLOOR_H', 'footprint.floorH', `floorH=${fp.floorH} out of range [2.6, 6.5]m.`, 'Set footprint.floorH between 2.6 and 6.5 meters.');
      }
      if (fp.plinthH !== undefined && (!isFiniteNum(fp.plinthH) || fp.plinthH < 0 || fp.plinthH > 7.5)) {
        addErr('BLUEPRINT_BAD_PLINTH', 'footprint.plinthH', `plinthH=${fp.plinthH} out of range [0, 7.5]m.`, 'Set footprint.plinthH between 0 and 7.5 meters.');
      }
    }
  }

  const isWhitebox3A = bp.draftStage === 'whitebox_3a';
  if (bp.draftStage !== undefined && bp.draftStage !== 'whitebox_3a' && bp.draftStage !== 'refined') {
    addErr('BLUEPRINT_BAD_DRAFT_STAGE', 'draftStage', `Invalid draftStage "${bp.draftStage}".`, 'Use "whitebox_3a" (unphotographed massing only) or "refined".');
  }

  // Validate either single-footprint facades+roof OR multi-wing `wings[]`
  if (isWhitebox3A) {
    // 3A pure whitebox massing: zero speculative facades/ornaments allowed!
    if (bp.facades) {
      for (const [dir, f] of Object.entries(bp.facades)) {
        if (f && (f.pediment || f.portal || f.entranceCanopy)) {
          addErr('BLUEPRINT_WHITEBOX_NO_ORNAMENT', `facades.${dir}`, 'whitebox_3a draftStage must NOT fabricate pediment/portal/canopy.', 'Keep whitebox_3a as pure massing until photos are attached.');
        }
      }
    }
  } else if (hasWings) {
    if (bp.wings.length > 16) {
      addErr('BLUEPRINT_TOO_MANY_WINGS', 'wings', `wings.length=${bp.wings.length} exceeds max 16 per shard.`, 'Split into multiple L1 zone shards if complex has >16 wings.');
    }
    bp.wings.forEach((w, idx) => {
      const wp = `wings[${idx}]`;
      if (!w || typeof w !== 'object') { addErr('BLUEPRINT_BAD_WING', wp, 'Wing must be an object.', 'Provide { id, offsetX, offsetZ, width, depth, floors, floorH, facades, roof }.'); return; }
      if (!isFiniteNum(w.offsetX) || !isFiniteNum(w.offsetZ)) {
        addErr('BLUEPRINT_BAD_WING_OFFSET', `${wp}.offsetX/Z`, 'Wing offsetX and offsetZ must be finite numbers.', 'Provide local meter offsets relative to footprint.cx/cz.');
      }
      if (!isFiniteNum(w.width) || w.width < 5 || w.width > 140) {
        addErr('BLUEPRINT_BAD_WING_WIDTH', `${wp}.width`, `width=${w.width} out of [5, 140]m.`, 'Set wing width in [5, 140]m.');
      }
      if (!isFiniteNum(w.depth) || w.depth < 5 || w.depth > 140) {
        addErr('BLUEPRINT_BAD_WING_DEPTH', `${wp}.depth`, `depth=${w.depth} out of [5, 140]m.`, 'Set wing depth in [5, 140]m.');
      }
      if (!isFiniteNum(w.floors) || !Number.isInteger(w.floors) || w.floors < 1 || w.floors > 14) {
        addErr('BLUEPRINT_BAD_WING_FLOORS', `${wp}.floors`, `floors=${w.floors} must be integer [1, 14].`, 'Set wing floors in [1, 14].');
      }
      if (!isFiniteNum(w.floorH) || w.floorH < 2.6 || w.floorH > 6.5) {
        addErr('BLUEPRINT_BAD_WING_FLOOR_H', `${wp}.floorH`, `floorH=${w.floorH} out of [2.6, 6.5]m.`, 'Set wing floorH in [2.6, 6.5]m.');
      }
      const mergedFacades = w.facades ? { ...(bp.facades || {}), ...w.facades } : bp.facades;
      validateFacadeSet(mergedFacades, `${wp}.facades`, addErr, addWarn);
      validateRoofSpec(w.roof || bp.roof, `${wp}.roof`, addErr);
    });
  } else {
    validateFacadeSet(bp.facades, 'facades', addErr, addWarn);
    validateRoofSpec(bp.roof, 'roof', addErr);
  }

  // Optional v2 elevated skybridges
  if (Array.isArray(bp.bridges)) {
    bp.bridges.forEach((br, idx) => {
      const bpField = `bridges[${idx}]`;
      if (!isFiniteNum(br?.x) || !isFiniteNum(br?.z) || !isFiniteNum(br?.length) || !isFiniteNum(br?.width) || !isFiniteNum(br?.y)) {
        addErr('BLUEPRINT_BAD_BRIDGE', bpField, 'Bridge requires numeric x, z, length, width, y.', 'Provide { "x": 0, "z": 0, "length": 14, "width": 4.2, "y": 4.0, "height": 3.8, "axis": "x" }.');
      }
      if (br?.axis && br.axis !== 'x' && br.axis !== 'z') {
        addErr('BLUEPRINT_BAD_BRIDGE_AXIS', `${bpField}.axis`, `Invalid bridge axis "${br.axis}".`, 'Use "x" or "z".');
      }
    });
  }

  // Optional v2 courtyard deck
  if (bp.courtyard !== undefined && bp.courtyard !== null) {
    const ct = bp.courtyard;
    if (!isFiniteNum(ct?.width) || !isFiniteNum(ct?.depth) || ct.width < 4 || ct.depth < 4) {
      addErr('BLUEPRINT_BAD_COURTYARD', 'courtyard', 'courtyard requires numeric width >= 4 and depth >= 4.', 'Provide { "cx": 0, "cz": 0, "width": 28, "depth": 22, "y": 3.6 }.');
    }
  }

  // Local Landscape checks (Subblock #6 — optional in whitebox_3a since 3A forbids props/trees/flowerbeds!)
  const land = bp.localLandscape;
  if (!isWhitebox3A && (!land || typeof land !== 'object')) {
    addErr('BLUEPRINT_MISSING_LANDSCAPE', 'localLandscape', 'Missing localLandscape specification (Subblock 6).', 'Add "localLandscape": { "flowerBeds": [], "hedges": [], "treePits": [] }.');
  } else if (land && Array.isArray(land.hedges)) {
    land.hedges.forEach((h, idx) => {
      if (!isFiniteNum(h?.x) || !isFiniteNum(h?.z) || !isFiniteNum(h?.w) || !isFiniteNum(h?.d)) {
        addErr('BLUEPRINT_BAD_HEDGE', `localLandscape.hedges[${idx}]`, 'Hedge requires numeric x, z, w, d.', 'Provide { "x": 0, "z": 12, "w": 6, "d": 1.2, "h": 0.72 }.');
      }
    });
  }

  return {
    valid: errors.length === 0,
    schemaVersion: bp.schemaVersion || BLUEPRINT_SCHEMA_VERSION,
    draftStage: isWhitebox3A ? 'whitebox_3a' : 'refined',
    wingCount: hasWings ? bp.wings.length : 1,
    bridgeCount: Array.isArray(bp.bridges) ? bp.bridges.length : 0,
    errors,
    warnings,
  };
}
