/**
 * Model-Agnostic Declarative Building Blueprint Compiler (campus-blueprint-builder.js · v1.0)
 *
 * Compiles a validated JSON blueprint (`campus-blueprint/v1`) into a deterministic,
 * zero-flicker, #768-glass-compliant 3D building with explicit 6-subblock hierarchy:
 *   - Sub_Facade_South / Sub_Facade_North / Sub_Facade_East / Sub_Facade_West
 *   - Sub_Roof
 *   - Sub_LocalLandscape (standard BoxGeometry hedges with receiveShadow=false, flowerbeds, tree pits, bike/rest bays)
 *
 * Designed so ANY AI model (DeepSeek, Qwen, GPT, Claude, Gemini) achieves consistent
 * studio-grade watercolor-pixel architecture without manual coordinate arithmetic.
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { createArchPalette, createArchKitBuilder } from './campus-arch-kit.js';
import { createPrefabKitBuilder } from './campus-prefab-kit.js';
import { CAMPUS_HEDGE_MAT } from './campus-materials.js';
import { BLUEPRINT_STYLE_PRESETS, validateBuildingBlueprint } from './blueprint-schema.js';

function parseHexColor(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/^#|^0x/i, '');
    const n = parseInt(cleaned, 16);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function buildOneFacade(arch, dir, spec, { width, depth, baseY, plinthH, floors, floorH, roofY }) {
  const isNS = dir === 'south' || dir === 'north';
  const length = isNS ? width : depth;
  const axis = isNS ? 'x' : 'z';
  const facing = (dir === 'south' || dir === 'east') ? 1 : -1;
  const x = isNS ? 0 : facing * (width * 0.5);
  const z = isNS ? facing * (depth * 0.5) : 0;
  const upperY0 = baseY + plinthH;
  const upperH = Math.max(3.0, roofY - upperY0);
  const bays = Math.max(1, spec.bays || Math.max(2, Math.round(length / 4.4)));

  if (spec.style === 'fluted_fins') {
    arch.addFlutedFinWall({
      x, z, length, y0: upperY0, h: upperH, axis, facing,
      ribPitch: spec.ribPitch || 0.96,
      ribW: spec.ribW || 0.42,
      ribDepth: spec.ribDepth || 0.24,
    });
  } else if (spec.style === 'arched_bays') {
    // Ground-floor arched colonnade + upper tall arched bays
    if (plinthH >= 3.0) {
      arch.addArchedBayWall({
        x, z, length, y0: baseY, h: plinthH, axis, facing,
        bays: Math.max(2, Math.min(bays, Math.round(length / 4.2))),
        recess: spec.recess || 0.46,
      });
    }
    const perFloor = Math.max(3.0, upperH / Math.max(1, floors));
    for (let fl = 0; fl < floors; fl++) {
      arch.addArchedBayWall({
        x, z, length,
        y0: upperY0 + fl * perFloor,
        h: perFloor,
        axis, facing, bays,
        recess: spec.recess || 0.48,
        glassMat: arch.palette.glassMatte,
      });
    }
  } else if (spec.style === 'colonnade_upper_bays') {
    if (plinthH >= 2.8) {
      arch.addColonnadeLoggia({
        x, z, length, y0: baseY, h: plinthH,
        depth: spec.colonnadeDepth || 2.4,
        axis, facing,
        colCount: Math.max(4, bays),
        roundCols: !!spec.roundCols,
        doorBays: [Math.floor(bays * 0.5)],
      });
    }
    arch.addRecessedBayWall({
      x, z, length, y0: upperY0, floors, floorH, axis, facing, bays,
      recess: spec.recess || 0.50,
      mullionsPerBay: spec.mullionsPerBay || 3,
      finCountPerBay: spec.finCountPerBay || 0,
    });
  } else {
    // Default: 'recessed_bays' (modern high-depth recessed bays with #768 glass)
    arch.addRecessedBayWall({
      x, z, length, y0: upperY0, floors, floorH, axis, facing, bays,
      recess: spec.recess || 0.50,
      mullionsPerBay: spec.mullionsPerBay || 3,
      finCountPerBay: spec.finCountPerBay || 0,
    });
  }

  // Optional monumental portal frame
  if (spec.portal && typeof spec.portal === 'object') {
    const pSpan = Math.min(length * 0.7, spec.portal.span || 10.0);
    arch.addPortalFrame({
      x, z, span: pSpan,
      y0: upperY0,
      h: Math.min(upperH, spec.portal.height || upperH * 0.85),
      overhang: spec.portal.overhang || 1.8,
      axis, facing,
    });
  }

  // Optional cantilevered entrance canopy & steps
  if (spec.entranceCanopy) {
    const cfg = typeof spec.entranceCanopy === 'object' ? spec.entranceCanopy : {};
    arch.addEntranceCanopy({
      x, z,
      span: Math.min(length * 0.6, cfg.span || 7.6),
      y0: baseY,
      canopyY: baseY + Math.max(3.2, Math.min(plinthH + 0.15, cfg.canopyY || 3.85)),
      overhang: cfg.overhang || 2.8,
      axis, facing,
      withDoors: cfg.withDoors !== false,
      withSteps: cfg.withSteps !== false,
      withColumns: !!cfg.withColumns,
    });
  }
}

/**
 * Compile a JSON blueprint (`campus-blueprint/v1`) into a complete Three.js building group.
 */
export function buildBuildingFromBlueprint(parent, blueprint, { addCollider = null, disposable = true } = {}) {
  const validation = validateBuildingBlueprint(blueprint);
  if (!validation.valid) {
    const summary = validation.errors.map((e) => `[${e.code}] ${e.field}: ${e.message}`).join('; ');
    throw new Error(`Invalid building blueprint "${blueprint?.id || 'unknown'}": ${summary}`);
  }

  const preset = BLUEPRINT_STYLE_PRESETS[blueprint.style];
  const colorOverrides = { ...preset.overrides };
  if (blueprint.paletteOverrides && typeof blueprint.paletteOverrides === 'object') {
    for (const [k, v] of Object.entries(blueprint.paletteOverrides)) {
      const hex = parseHexColor(v);
      if (hex !== undefined) colorOverrides[k] = hex;
    }
  }
  const palette = createArchPalette({
    disposable,
    glassPreset: blueprint.glassPreset || preset.glassPreset,
    overrides: colorOverrides,
  });

  const fp = blueprint.footprint;
  const cx = fp.cx;
  const cz = fp.cz;
  const width = fp.width;
  const depth = fp.depth;
  const baseY = Number.isFinite(fp.baseY) ? fp.baseY : 0.16;
  const plinthH = Number.isFinite(fp.plinthH) ? fp.plinthH : 3.6;
  const floors = fp.floors;
  const floorH = fp.floorH;
  const roofY = baseY + plinthH + floors * floorH;

  const root = new THREE.Group();
  root.name = `Blueprint_${blueprint.id}`;
  root.userData._blueprintId = blueprint.id;
  root.userData._blueprintStyle = blueprint.style;
  if (parent) parent.add(root);

  const arch = createArchKitBuilder(root, {
    name: `Arch_${blueprint.id}`,
    originX: cx,
    originZ: cz,
    palette,
    addCollider,
  });

  // Structural plinth & inner light-tight backing core (zero see-through cracks!)
  if (plinthH > 0.2) {
    arch.addPlinthBand({ cx: 0, cz: 0, w: width, d: depth, y0: baseY - 0.04, y1: baseY + plinthH });
  }
  const parapetH = blueprint.roof.parapetH ?? 0.85;
  arch.registerWingMass({
    id: blueprint.id,
    cx: 0, cz: 0, w: width, d: depth,
    y0: baseY, plinthH, y1: roofY, parapetH,
  });
  const coreH = Math.max(1.0, roofY - (baseY + plinthH) - 0.30);
  arch.addBox(0, baseY + plinthH + coreH * 0.5, 0, Math.max(2, width - 1.35), coreH, Math.max(2, depth - 1.35), palette.stoneDarkTrim);

  // Explicit 6-subblock marker groups (mirrors v3.3/v3.4 structural contract)
  const subLabels = ['Sub_Facade_South', 'Sub_Facade_North', 'Sub_Facade_East', 'Sub_Facade_West', 'Sub_Roof', 'Sub_LocalLandscape'];
  const subGroups = {};
  for (const label of subLabels) {
    const g = new THREE.Group();
    g.name = label;
    root.add(g);
    subGroups[label] = g;
  }

  // 1-4) Directional Facades
  for (const dir of ['south', 'north', 'east', 'west']) {
    buildOneFacade(arch, dir, blueprint.facades[dir], { width, depth, baseY, plinthH, floors, floorH, roofY });
  }

  // 5) Roof & Parapet
  const roof = blueprint.roof;
  if (roof.style === 'pitched_gable') {
    arch.addPitchedRoof({
      cx: 0, cz: 0, w: width, d: depth, y: roofY,
      ridgeH: roof.ridgeH || Math.min(4.8, Math.min(width, depth) * 0.22),
      overhang: roof.overhang || 0.85,
      axis: roof.ridgeAxis || (width >= depth ? 'x' : 'z'),
    });
  } else {
    arch.addHollowParapetRoof({
      cx: 0, cz: 0, w: width, d: depth, y: roofY,
      parapetH,
      parapetT: roof.parapetT || 0.52,
    });
    for (const sk of roof.skylights || []) {
      arch.addSkylightRidge({
        cx: sk.cx || 0,
        cz: sk.cz || 0,
        length: Math.min(width - 4, sk.length || width * 0.45),
        width: Math.min(depth - 4, sk.width || 4.2),
        y: roofY,
        h: sk.h || 1.05,
        axis: sk.axis || 'x',
      });
    }
    for (const sc of roof.serviceCores || []) {
      arch.addRooftopServiceCore({
        cx: sc.cx || 0,
        cz: sc.cz || 0,
        w: sc.w || 4.8,
        d: sc.d || 5.6,
        y: roofY,
        h: sc.h || 2.0,
        withVents: sc.withVents !== false,
      });
    }
  }

  // 6) Local Landscape (15-30m apron, forecourt, standard BoxGeometry hedges, flowerbeds, tree pits)
  const land = blueprint.localLandscape || {};
  if (land.forecourt && typeof land.forecourt === 'object') {
    const fc = land.forecourt;
    arch.addStripedForecourt({
      id: `${blueprint.id}_forecourt`,
      cx: fc.cx || 0,
      cz: fc.cz ?? (depth * 0.5 + (fc.depth || 9) * 0.5 + 0.2),
      w: fc.width || width + 4,
      d: fc.depth || 9,
      baseY: baseY - 0.03,
      stripeY: baseY - 0.008,
    });
  }

  arch.addLocalCollider(-width * 0.5, width * 0.5, -depth * 0.5, depth * 0.5);
  const archResult = arch.flush();

  // Landscape micro-scenes (placed in world coordinates inside Sub_LocalLandscape)
  const landGroup = subGroups.Sub_LocalLandscape;
  const prefab = createPrefabKitBuilder(landGroup, {
    name: `Prefab_${blueprint.id}`,
    disposable,
    addCollider,
  });

  // Standard Campus Rectangular Hedges (STRICT BoxGeometry + CAMPUS_HEDGE_MAT + receiveShadow=false!)
  if (Array.isArray(land.hedges) && land.hedges.length) {
    for (const h of land.hedges) {
      const hh = Number.isFinite(h.h) ? h.h : 0.72;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(h.w, hh, h.d), CAMPUS_HEDGE_MAT);
      mesh.position.set(cx + h.x, baseY + hh * 0.5, cz + h.z);
      mesh.castShadow = true;
      mesh.receiveShadow = false; // Zero vegetation self-shadowing (Art Style Guide iron rule!)
      mesh.userData._isCampusHedge = true;
      landGroup.add(mesh);
    }
  }

  for (const fb of land.flowerBeds || []) {
    prefab.placeFormalFlowerBed(cx + (fb.x || 0), baseY, cz + (fb.z || 0), {
      rotY: fb.rotY || 0,
      length: fb.length || 6.0,
      width: fb.width || 1.35,
      style: fb.style || 'parterre',
    });
  }
  for (const tp of land.treePits || []) {
    prefab.placeTreePit(cx + (tp.x || 0), baseY, cz + (tp.z || 0), {
      size: tp.size || 1.65,
      withGrate: tp.withGrate !== false,
    });
  }
  for (const rb of land.restBays || []) {
    prefab.placeRestBay(cx + (rb.x || 0), baseY, cz + (rb.z || 0), {
      rotY: rb.rotY || 0,
      withTree: rb.withTree !== false,
      benchCount: rb.benchCount ?? 2,
    });
  }
  for (const bb of land.bikeBays || []) {
    prefab.placeBikeParkingBay(cx + (bb.x || 0), baseY, cz + (bb.z || 0), {
      rotY: bb.rotY || 0,
      length: bb.length || 8.0,
      rackCount: bb.rackCount ?? 4,
    });
  }
  prefab.flush();

  return {
    group: root,
    subGroups,
    stats: archResult.stats,
    audit: archResult.audit,
    validation,
  };
}
