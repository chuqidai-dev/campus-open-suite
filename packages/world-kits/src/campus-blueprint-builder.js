/**
 * Model-Agnostic Declarative Building Blueprint Compiler (campus-blueprint-builder.js · v2.0)
 *
 * Compiles validated `campus-blueprint/v1` and `campus-blueprint/v2` JSON blueprints into
 * deterministic, zero-flicker, #768-glass-compliant 3D architectural complexes:
 *   - Multi-wing composition (`wings[]`: L-shape, U-shape, H-shape, courtyard, neoclassical temple + side wings)
 *   - Neoclassical extruded triangular pediments (`pediment` with raking cornice & central medallion)
 *   - Elevated glass-and-stone skybridges (`bridges[]`) & raised courtyard decks (`courtyard`)
 *   - Explicit 6-subblock hierarchy (`Sub_Facade_South/North/East/West`, `Sub_Roof`, `Sub_LocalLandscape`)
 *   - Standard zero-shadow BoxGeometry hedges (`CAMPUS_HEDGE_MAT`, `receiveShadow=false`), flowerbeds & tree pits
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

/**
 * Build a crisp classical extruded triangular stone pediment with raking cornice & central medallion.
 */
function addNeoclassicalPediment(parent, { x, y, z, span, height, depth = 1.1, axis = 'x', facing = 1, palette }) {
  const g = new THREE.Group();
  g.name = 'Neoclassical_Pediment';
  const half = span * 0.5;
  const sh = new THREE.Shape();
  sh.moveTo(-half, 0);
  sh.lineTo(half, 0);
  sh.lineTo(0, height);
  sh.closePath();

  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  const tymp = new THREE.Mesh(geo, palette.stoneWarm);
  tymp.castShadow = true;
  tymp.receiveShadow = true;
  g.add(tymp);

  // Horizontal base cornice & two sloped raking cornice beams
  const baseBeam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.9, 0.36, depth + 0.45), palette.stoneWhite);
  baseBeam.position.set(0, 0.14, 0);
  baseBeam.castShadow = true;
  baseBeam.receiveShadow = true;
  g.add(baseBeam);

  const slopeLen = Math.hypot(half + 0.55, height + 0.25);
  const slopeAngle = Math.atan2(height, half);
  for (const side of [-1, 1]) {
    const rake = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.34, depth + 0.52), palette.stoneWhite);
    rake.position.set(side * (half * 0.5), height * 0.5 + 0.12, 0);
    rake.rotation.z = -side * slopeAngle;
    rake.castShadow = true;
    rake.receiveShadow = true;
    g.add(rake);
  }

  // Subtle classical relief medallion disc on front face of tympanum
  const medR = Math.min(height * 0.26, 0.95);
  const med = new THREE.Mesh(new THREE.CylinderGeometry(medR, medR, 0.16, 16), palette.stoneWhite);
  med.rotation.x = Math.PI * 0.5;
  med.position.set(0, height * 0.38, facing * (depth * 0.5 + 0.08));
  med.castShadow = true;
  g.add(med);

  if (axis === 'z') g.rotation.y = Math.PI * 0.5;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function buildOneFacade(arch, roofParent, dir, spec, { ox, oz, width, depth, baseY, plinthH, floors, floorH, roofY, parapetH }) {
  const isNS = dir === 'south' || dir === 'north';
  const length = isNS ? width : depth;
  const axis = isNS ? 'x' : 'z';
  const facing = (dir === 'south' || dir === 'east') ? 1 : -1;
  const x = ox + (isNS ? 0 : facing * (width * 0.5));
  const z = oz + (isNS ? facing * (depth * 0.5) : 0);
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
    arch.addRecessedBayWall({
      x, z, length, y0: upperY0, floors, floorH, axis, facing, bays,
      recess: spec.recess || 0.50,
      mullionsPerBay: spec.mullionsPerBay || 3,
      finCountPerBay: spec.finCountPerBay || 0,
    });
  }

  if (spec.portal && typeof spec.portal === 'object') {
    const pSpan = Math.min(length * 0.72, spec.portal.span || 10.0);
    arch.addPortalFrame({
      x, z, span: pSpan,
      y0: upperY0,
      h: Math.min(upperH, spec.portal.height || upperH * 0.85),
      overhang: spec.portal.overhang || 1.8,
      axis, facing,
    });
  }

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

  // v2: Neoclassical triangular pediment atop the cornice
  if (spec.pediment && typeof spec.pediment === 'object') {
    const pSpan = Math.min(length + 0.4, spec.pediment.span || length);
    const pH = spec.pediment.height || Math.min(4.6, pSpan * 0.19);
    const pedX = isNS ? x : x - facing * 0.45;
    const pedZ = isNS ? z - facing * 0.45 : z;
    addNeoclassicalPediment(roofParent, {
      x: pedX,
      y: roofY + (parapetH || 0.85),
      z: pedZ,
      span: pSpan,
      height: pH,
      depth: spec.pediment.depth || 1.15,
      axis,
      facing,
      palette: arch.palette,
    });
  }
}

/**
 * Compile a JSON blueprint (`campus-blueprint/v1` or `v2`) into a complete Three.js building complex.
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
  const defaultBaseY = Number.isFinite(fp.baseY) ? fp.baseY : 0.16;

  const root = new THREE.Group();
  root.name = `Blueprint_${blueprint.id}`;
  root.userData._blueprintId = blueprint.id;
  root.userData._blueprintStyle = blueprint.style;
  root.userData._blueprintVersion = blueprint.schemaVersion;
  if (parent) parent.add(root);

  const arch = createArchKitBuilder(root, {
    name: `Arch_${blueprint.id}`,
    originX: cx,
    originZ: cz,
    palette,
    addCollider,
  });

  // Explicit 6-subblock marker groups
  const subLabels = ['Sub_Facade_South', 'Sub_Facade_North', 'Sub_Facade_East', 'Sub_Facade_West', 'Sub_Roof', 'Sub_LocalLandscape'];
  const subGroups = {};
  for (const label of subLabels) {
    const g = new THREE.Group();
    g.name = label;
    root.add(g);
    subGroups[label] = g;
  }
  // Sub_Roof placed in building-local origin for pediments/bridges
  const roofLocal = new THREE.Group();
  roofLocal.name = 'Sub_Roof_Details';
  roofLocal.position.set(cx, 0, cz);
  subGroups.Sub_Roof.add(roofLocal);

  // Honest Stage 3A Pure Whitebox Massing Mode (ZERO hallucinated windows/pediments/props until photos are bound!)
  if (blueprint.draftStage === 'whitebox_3a') {
    const wbMat = new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.90, metalness: 0.0 });
    wbMat.userData._isWhitebox3A = true;
    const w = fp.width || 24;
    const d = fp.depth || 16;
    const totalH = (Number.isFinite(fp.plinthH) ? fp.plinthH : 3.6) + (fp.floors || 3) * (fp.floorH || 3.5);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), wbMat);
    box.name = `Whitebox3A_${blueprint.id}`;
    box.position.set(cx, defaultBaseY + totalH * 0.5, cz);
    box.castShadow = true;
    box.receiveShadow = true;
    box.userData._isWhitebox3A = true;
    root.add(box);
    root.userData._isWhitebox3A = true;
    if (typeof addCollider === 'function') {
      addCollider(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5);
    }
    return {
      group: root,
      subGroups,
      stats: { meshes: 1, wings: 1, bridges: 0, whitebox3A: true },
      audit: { whitebox3A: true },
      validation,
    };
  }

  // Normalize single-footprint (v1) OR multi-wing array (v2)
  const wings = (Array.isArray(blueprint.wings) && blueprint.wings.length > 0)
    ? blueprint.wings.map((w, idx) => ({
        id: w.id || `${blueprint.id}_wing_${idx + 1}`,
        ox: w.offsetX,
        oz: w.offsetZ,
        width: w.width,
        depth: w.depth,
        baseY: Number.isFinite(w.baseY) ? w.baseY : defaultBaseY,
        plinthH: Number.isFinite(w.plinthH) ? w.plinthH : (Number.isFinite(fp.plinthH) ? fp.plinthH : 3.6),
        floors: w.floors,
        floorH: w.floorH,
        facades: w.facades ? { ...(blueprint.facades || {}), ...w.facades } : blueprint.facades,
        roof: w.roof || blueprint.roof,
      }))
    : [{
        id: blueprint.id,
        ox: 0,
        oz: 0,
        width: fp.width,
        depth: fp.depth,
        baseY: defaultBaseY,
        plinthH: Number.isFinite(fp.plinthH) ? fp.plinthH : 3.6,
        floors: fp.floors,
        floorH: fp.floorH,
        facades: blueprint.facades,
        roof: blueprint.roof,
      }];

  let maxSpanW = 0, maxSpanD = 0;

  for (const w of wings) {
    const roofY = w.baseY + w.plinthH + w.floors * w.floorH;
    const parapetH = w.roof?.parapetH ?? 0.85;
    maxSpanW = Math.max(maxSpanW, Math.abs(w.ox) * 2 + w.width);
    maxSpanD = Math.max(maxSpanD, Math.abs(w.oz) * 2 + w.depth);

    if (w.plinthH > 0.2) {
      arch.addPlinthBand({ cx: w.ox, cz: w.oz, w: w.width, d: w.depth, y0: w.baseY - 0.04, y1: w.baseY + w.plinthH });
    }
    arch.registerWingMass({
      id: w.id,
      cx: w.ox, cz: w.oz, w: w.width, d: w.depth,
      y0: w.baseY, plinthH: w.plinthH, y1: roofY, parapetH,
    });
    const coreH = Math.max(1.0, roofY - (w.baseY + w.plinthH) - 0.30);
    arch.addBox(w.ox, w.baseY + w.plinthH + coreH * 0.5, w.oz, Math.max(2, w.width - 1.35), coreH, Math.max(2, w.depth - 1.35), palette.stoneDarkTrim);

    // 4 directional facades per wing
    for (const dir of ['south', 'north', 'east', 'west']) {
      buildOneFacade(arch, roofLocal, dir, w.facades[dir], {
        ox: w.ox, oz: w.oz, width: w.width, depth: w.depth,
        baseY: w.baseY, plinthH: w.plinthH, floors: w.floors, floorH: w.floorH, roofY, parapetH,
      });
    }

    // Roof per wing
    const roof = w.roof;
    if (roof.style === 'pitched_gable') {
      arch.addPitchedRoof({
        cx: w.ox, cz: w.oz, w: w.width, d: w.depth, y: roofY,
        ridgeH: roof.ridgeH || Math.min(4.8, Math.min(w.width, w.depth) * 0.22),
        overhang: roof.overhang || 0.85,
        axis: roof.ridgeAxis || (w.width >= w.depth ? 'x' : 'z'),
      });
    } else {
      arch.addHollowParapetRoof({
        cx: w.ox, cz: w.oz, w: w.width, d: w.depth, y: roofY,
        parapetH,
        parapetT: roof.parapetT || 0.52,
      });
      for (const sk of roof.skylights || []) {
        arch.addSkylightRidge({
          cx: w.ox + (sk.cx || 0),
          cz: w.oz + (sk.cz || 0),
          length: Math.min(w.width - 4, sk.length || w.width * 0.45),
          width: Math.min(w.depth - 4, sk.width || 4.2),
          y: roofY,
          h: sk.h || 1.05,
          axis: sk.axis || 'x',
        });
      }
      for (const sc of roof.serviceCores || []) {
        arch.addRooftopServiceCore({
          cx: w.ox + (sc.cx || 0),
          cz: w.oz + (sc.cz || 0),
          w: sc.w || 4.8,
          d: sc.d || 5.6,
          y: roofY,
          h: sc.h || 2.0,
          withVents: sc.withVents !== false,
        });
      }
    }

    arch.addLocalCollider(w.ox - w.width * 0.5, w.ox + w.width * 0.5, w.oz - w.depth * 0.5, w.oz + w.depth * 0.5);
  }

  // v2: Elevated skybridges connecting wings (with #768 glass ribbon sides & crisp roof/soffit slabs)
  for (const br of blueprint.bridges || []) {
    const isX = (br.axis || 'x') === 'x';
    const bw = isX ? br.length : br.width;
    const bd = isX ? br.width : br.length;
    const bh = Number.isFinite(br.height) ? br.height : 3.6;
    const deckThick = 0.46;
    // Bottom soffit + top roof slab
    arch.addBox(br.x, br.y + deckThick * 0.5, br.z, bw, deckThick, bd, palette.concreteSoffit);
    arch.addBox(br.x, br.y + bh - 0.24, br.z, bw, 0.48, bd, palette.stoneWhite);
    // Side #768 glass curtain walls
    const glassH = Math.max(1.4, bh - deckThick - 0.52);
    const glassY = br.y + deckThick + glassH * 0.5;
    if (br.glassCurtain !== false) {
      if (isX) {
        arch.addBox(br.x, glassY, br.z + bd * 0.5 - 0.08, bw - 0.4, glassH, 0.14, palette.glassMatte);
        arch.addBox(br.x, glassY, br.z - bd * 0.5 + 0.08, bw - 0.4, glassH, 0.14, palette.glassMatte);
      } else {
        arch.addBox(br.x + bw * 0.5 - 0.08, glassY, br.z, 0.14, glassH, bd - 0.4, palette.glassMatte);
        arch.addBox(br.x - bw * 0.5 + 0.08, glassY, br.z, 0.14, glassH, bd - 0.4, palette.glassMatte);
      }
    }
  }

  // v2: Raised or ground central courtyard deck
  if (blueprint.courtyard && typeof blueprint.courtyard === 'object') {
    const ct = blueprint.courtyard;
    const ctY = Number.isFinite(ct.y) ? ct.y : defaultBaseY + 0.06;
    const ctThick = Math.max(0.28, ctY - defaultBaseY + 0.14);
    arch.addBox(ct.cx || 0, ctY - ctThick * 0.5, ct.cz || 0, ct.width, ctThick, ct.depth, palette.plazaLight);
  }

  // Local Landscape (Subblock #6)
  const land = blueprint.localLandscape || {};
  if (land.forecourt && typeof land.forecourt === 'object') {
    const fc = land.forecourt;
    arch.addStripedForecourt({
      id: `${blueprint.id}_forecourt`,
      cx: fc.cx || 0,
      cz: fc.cz ?? (maxSpanD * 0.5 + (fc.depth || 9) * 0.5 + 0.2),
      w: fc.width || maxSpanW + 4,
      d: fc.depth || 9,
      baseY: defaultBaseY - 0.03,
      stripeY: defaultBaseY - 0.008,
    });
  }

  const archResult = arch.flush();

  const landGroup = subGroups.Sub_LocalLandscape;
  const prefab = createPrefabKitBuilder(landGroup, {
    name: `Prefab_${blueprint.id}`,
    disposable,
    addCollider,
  });

  if (Array.isArray(land.hedges) && land.hedges.length) {
    for (const h of land.hedges) {
      const hh = Number.isFinite(h.h) ? h.h : 0.72;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(h.w, hh, h.d), CAMPUS_HEDGE_MAT);
      mesh.position.set(cx + h.x, defaultBaseY + hh * 0.5, cz + h.z);
      mesh.castShadow = true;
      mesh.receiveShadow = false; // Zero vegetation self-shadowing!
      mesh.userData._isCampusHedge = true;
      landGroup.add(mesh);
    }
  }

  for (const fb of land.flowerBeds || []) {
    prefab.placeFormalFlowerBed(cx + (fb.x || 0), defaultBaseY, cz + (fb.z || 0), {
      rotY: fb.rotY || 0,
      length: fb.length || 6.0,
      width: fb.width || 1.35,
      style: fb.style || 'parterre',
    });
  }
  for (const tp of land.treePits || []) {
    prefab.placeTreePit(cx + (tp.x || 0), defaultBaseY, cz + (tp.z || 0), {
      size: tp.size || 1.65,
      withGrate: tp.withGrate !== false,
    });
  }
  for (const rb of land.restBays || []) {
    prefab.placeRestBay(cx + (rb.x || 0), defaultBaseY, cz + (rb.z || 0), {
      rotY: rb.rotY || 0,
      withTree: rb.withTree !== false,
      benchCount: rb.benchCount ?? 2,
    });
  }
  for (const bb of land.bikeBays || []) {
    prefab.placeBikeParkingBay(cx + (bb.x || 0), defaultBaseY, cz + (bb.z || 0), {
      rotY: bb.rotY || 0,
      length: bb.length || 8.0,
      rackCount: bb.rackCount ?? 4,
    });
  }
  prefab.flush();

  return {
    group: root,
    subGroups,
    stats: {
      ...(archResult.stats || {}),
      wings: wings.length,
      bridges: (blueprint.bridges || []).length,
    },
    audit: archResult.audit,
    validation,
  };
}
