/**
 * Track B — Roads, Plaza, Organic Water/Lawns, Sports & Standardized Micro-Scenes (starter-template)
 *
 * Demonstrates every v2.0 / v2.8 visual standard out-of-the-box:
 *   - Strict >= 30mm elevation stack (ZERO coplanar Z-fighting at T-junction or slabs)
 *   - Rounded intersection corners with `fillCornerPocket: true` + aligned zebra crosswalk
 *   - Organic curved pond with stepped stone terrace + zero-flicker watercolor water + linked timber deck
 *   - Curved lawns with raised granite curb & flush stone border + smooth curved stone walkways
 *   - Mandatory standardized modules: `placeFormalFlowerBed`, `placeTreePit`, `placeRestBay`,
 *     `placeBikeParkingBay`, `placeIntersectionModule`, and `addStandardBasketballCourt`
 *   - All foliage strictly `receiveShadow = false` for zero-flicker shading
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { addSteppedPondTerrace, addComplexTracedLawn, addRoundedIntersectionCorner } from '../../../world-kits/src/campus-water-kit.js';
import { createWatercolorPixelMaterial } from '../../../world-kits/src/campus-material-presets.js';
import { createPrefabKitBuilder } from '../../../world-kits/src/campus-prefab-kit.js';
import { createCozyTreeGroup } from '../../../world-kits/src/campus-cozy-trees.js';
import { addStandardBasketballCourt } from '../../../world-kits/src/campus-sports-kit.js';
import { CAMPUS_LAWN_MAT } from '../../../world-kits/src/campus-materials.js';
import { PLAN } from './starter-plan.js';

function addFlatRibbonPath(parent, pts, halfW, yTop, segs, mat, name) {
  if (!pts || pts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const sp = curve.getSpacedPoints(Math.max(8, segs || 24));
  const pos = [];
  const uvs = [];
  const idx = [];
  let accLen = 0;
  for (let i = 0; i < sp.length; i++) {
    const p = sp[i];
    if (i > 0) accLen += sp[i].distanceTo(sp[i - 1]);
    const prev = sp[Math.max(0, i - 1)];
    const next = sp[Math.min(sp.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl;
    const nz = tx / tl;
    pos.push(p.x - nx * halfW, yTop, p.z - nz * halfW);
    pos.push(p.x + nx * halfW, yTop, p.z + nz * halfW);
    uvs.push(0, accLen * 0.25, 1, accLen * 0.25);
    if (i > 0) {
      const base = (i - 1) * 2;
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

export function buildStarterSurroundings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'Starter_TrackB_Surroundings';
  parent.add(group);

  const E = PLAN.meta.elevationStack;

  // --- Layer 2: Watercolor-pixel material recipes (subordinate sidewalk contrast < core plaza) ---
  const baseGroundMat = CAMPUS_LAWN_MAT;
  const plazaMat = createWatercolorPixelMaterial({ preset: 'plaza_paver', baseColor: 0xeae5da, repeatX: 9, repeatY: 12 });
  const sidewalkMat = createWatercolorPixelMaterial({ preset: 'gravel_path', baseColor: 0xdad5ca, repeatX: 20, repeatY: 1 });
  const pathMat = createWatercolorPixelMaterial({ preset: 'plaza_paver', baseColor: 0xe0d9cb, repeatX: 2, repeatY: 8 });
  const bandMat = createWatercolorPixelMaterial({ preset: 'granite_ashlar', baseColor: 0x7a7e86, repeatX: 8, repeatY: 1 });
  const roadMat = createWatercolorPixelMaterial({ preset: 'asphalt_watercolor', repeatX: 18, repeatY: 2 });
  const curbMat = createWatercolorPixelMaterial({ preset: 'granite_ashlar', baseColor: 0xcbc6bc, repeatX: 6, repeatY: 1 });
  const waterMat = createWatercolorPixelMaterial({ preset: 'water_watercolor', repeatX: 4, repeatY: 4, noSnow: true });
  const woodDeckMat = createWatercolorPixelMaterial({ preset: 'timber_deck', baseColor: 0xbd8d5c, repeatX: 3, repeatY: 4 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.90, metalness: 0.0 });
  const yellowDashMat = new THREE.MeshStandardMaterial({ color: 0xe6bf5a, roughness: 0.90, metalness: 0.0 });

  const addSlab = (name, x, topY, z, w, h, d, mat, castShadow = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.name = name;
    m.position.set(x, topY - h * 0.5, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // --- Layer 1: Verdant Base Ground (with organic pond cutout revealing sunken terrace & water) ---
  {
    const baseSh = new THREE.Shape();
    baseSh.moveTo(-110, -(8 + 92.5));
    baseSh.lineTo( 110, -(8 + 92.5));
    baseSh.lineTo( 110, -(8 - 92.5));
    baseSh.lineTo(-110, -(8 - 92.5));
    baseSh.closePath();
    for (const wb of PLAN.waterBodies) {
      const c = new THREE.CatmullRomCurve3(wb.shorePts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
      const pts = c.getSpacedPoints(wb.segments);
      const hole = new THREE.Path();
      hole.moveTo(pts[0].x, -pts[0].z);
      for (let i = 1; i < pts.length; i++) hole.lineTo(pts[i].x, -pts[i].z);
      hole.closePath();
      baseSh.holes.push(hole);
    }
    const baseGeo = new THREE.ShapeGeometry(baseSh);
    baseGeo.rotateX(-Math.PI * 0.5);
    const baseMesh = new THREE.Mesh(baseGeo, baseGroundMat);
    baseMesh.name = 'Starter_BaseDeck';
    baseMesh.position.y = E.baseDeck;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);
  }
  // Pond bed underneath sunken water
  const pondBedMat = new THREE.MeshStandardMaterial({ color: 0x3b6772, roughness: 0.94, metalness: 0.0 });
  addSlab('Starter_PondBed', -39, E.waterBed, 22, 42, 0.16, 40, pondBedMat);

  // South Avenue: z in [53, 63], top = E.asphalt (0.04)
  addSlab('Starter_SouthAvenue', 0, E.asphalt, 58, 168, 0.12, 10, roadMat);
  // East Access Road: x in [54, 62], z in [-34, 53] — stops cleanly at z=53 (ZERO T-junction coplanar overlap!)
  addSlab('Starter_EastAccessRoad', 58, E.asphalt, 9.5, 8, 0.12, 87, roadMat);

  // Road markings (+18mm above asphalt — crisp & zero-flicker, broken at crosswalk & T-junction)
  const markY = E.asphalt + 0.018;
  for (let dx = -76; dx <= 76; dx += 8) {
    if (Math.abs(dx) < 5.5) continue;
    addSlab(`Starter_CenterDash_${dx}`, dx, markY, 58, 3.6, 0.012, 0.16, yellowDashMat);
  }
  // White zebra crosswalk at x=0 aligned straight to main plaza entry
  for (let i = -3; i <= 3; i++) {
    addSlab(`Starter_Crosswalk_${i}`, i * 0.92, markY, 58, 0.44, 0.012, 7.6, stripeMat);
  }

  // Continuous sidewalks (stopped cleanly at rounded-corner tangent points so zero overlapping X-seams!)
  // South Avenue north sidewalk: west of T-junction [-84 .. 49.5] & east of T-junction [66.5 .. 84]
  addSlab('Starter_SouthWalk_NW', -17.25, E.sidewalk, 51.9, 133.5, 0.10, 2.2, sidewalkMat);
  addSlab('Starter_SouthWalk_NE',  75.25, E.sidewalk, 51.9,  17.5, 0.10, 2.2, sidewalkMat);
  addSlab('Starter_SouthWalk_S',    0.0,  E.sidewalk, 64.1, 168.0, 0.10, 2.2, sidewalkMat);
  // East Access Road west & east sidewalks (start at z = 48.5 tangent point going north to -34)
  addSlab('Starter_EastWalk_W', 53.0, E.sidewalk, 7.25, 2.0, 0.10, 82.5, sidewalkMat);
  addSlab('Starter_EastWalk_E', 63.0, E.sidewalk, 7.25, 2.0, 0.10, 82.5, sidewalkMat);

  // Rounded intersection corners with `fillCornerPocket: true` (ZERO corner shards!)
  for (const rc of PLAN.roundedCorners) {
    addRoundedIntersectionCorner(group, {
      vx: rc.x, vz: rc.z,
      dirA: rc.dirA, dirB: rc.dirB,
      radius: rc.radius, sidewalkW: 2.0, curbW: 0.28,
      roadY: E.asphalt, sidewalkY: E.sidewalk, curbY: E.sidewalk + 0.055,
      asphaltMat: roadMat, sidewalkMat, curbMat,
      fillCornerPocket: true,
      name: `Starter_Corner_${rc.id}`,
    });
  }

  // --- Central Main Plaza & Building Aprons (continuous modular paving, top = E.plaza = 0.16) ---
  // Main plaza x in [-18, 18], z in [-7.5, 50.8] (meets north sidewalk smoothly at z=50.8!)
  addSlab('Starter_MainPlaza', 0, E.plaza, 21.65, 36.0, 0.14, 58.3, plazaMat);
  // Library perimeter apron (extends north/west/east of main hall without overlapping main plaza!)
  addSlab('Starter_LibApron_N', 0, E.plaza, -22.5, 49.0, 0.14, 30.0, plazaMat);
  // Cultural Pavilion apron (x in [25.5, 48.5], z in [-30.5, -9.5]) + corridor connector to library
  addSlab('Starter_PavApron', 37.0, E.plaza, -20.0, 23.0, 0.14, 21.0, plazaMat);
  addSlab('Starter_CorridorWalk', 25.0, E.plaza, -20.0, 3.6, 0.14, 6.0, plazaMat);

  // Modular paving divider bands (<= 10m x 10m bays, passes Redline #1 with zero monotonous blankness!)
  const bandY = E.plaza + 0.022;
  for (const bz of [4.0, 14.0, 24.0, 34.0, 44.0]) {
    addSlab(`Starter_BandH_${bz}`, 0, bandY, bz, 33.6, 0.024, 0.36, bandMat);
  }
  for (const bx of [-16.8, -8.4, 8.4, 16.8]) {
    addSlab(`Starter_BandV_${bx}`, bx, bandY, 24.0, 0.36, 0.024, 40.36, bandMat);
  }

  // --- Organic Curved Lawns (with raised granite curb & flush stone border) ---
  for (const lw of PLAN.complexLawns) {
    addComplexTracedLawn(group, {
      outerPts: lw.outerPts,
      segments: lw.segments,
      topY: lw.topY,
      thickness: lw.thickness,
      lawnMat: CAMPUS_LAWN_MAT,
      curbStyle: lw.curbStyle,
      curbW: lw.curbW,
      moundH: 0,
    });
  }

  // --- Organic Curved Pond + Stepped Stone Terrace + Waterfront Timber Deck ---
  for (const wb of PLAN.waterBodies) {
    addSteppedPondTerrace(group, {
      polyPts: wb.shorePts,
      segments: wb.segments,
      topY: wb.shoreTopY,
      waterY: wb.waterY,
      tiers: wb.terraceTiers,
      stepW: wb.terraceStepW,
    });
    const curve = new THREE.CatmullRomCurve3(wb.shorePts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
    const pts = curve.getSpacedPoints(wb.segments);
    const sh = new THREE.Shape();
    sh.moveTo(pts[0].x, -pts[0].z);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i].x, -pts[i].z);
    sh.closePath();
    const wGeo = new THREE.ShapeGeometry(sh);
    wGeo.rotateX(-Math.PI * 0.5);
    const wMesh = new THREE.Mesh(wGeo, waterMat);
    wMesh.name = `Starter_Water_${wb.id}`;
    wMesh.position.y = wb.waterY;
    wMesh.userData.isWater = true;
    group.add(wMesh);
  }

  // Waterfront timber viewing deck (connected directly to plaza by `west_deck_link`!)
  for (const dk of PLAN.decks) {
    addSlab(`Starter_Deck_${dk.id}`, dk.cx, dk.y, dk.cz, dk.w, 0.14, dk.d, woodDeckMat, true);
    // Timber support pilings reaching pond bed
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSlab(`Starter_DeckPile_${sx}_${sz}`, dk.cx + sx * (dk.w * 0.42), dk.y - 0.14, dk.cz + sz * (dk.d * 0.42), 0.24, 0.72, 0.24, curbMat);
      }
    }
  }

  // Rendered curved stone walkways from PLAN.paths
  for (const pth of PLAN.paths) {
    addFlatRibbonPath(group, pth.pts, pth.halfW, pth.yTop, pth.segs, pathMat, `Starter_Path_${pth.id}`);
  }

  // --- Standard Sports Facility (`campus-sports-kit.js`, zero bare color box!) ---
  addStandardBasketballCourt(group, {
    cx: -46,
    cz: -22,
    rotY: Math.PI * 0.5,
    y: E.sports,
    withHoops: true,
    withFence: false,
    name: 'Starter_BasketballCourt',
  });

  // --- Layer 3: Standardized Prefabs, Micro-Scenes & Zero-Flicker Watercolor Flora ---
  const prefabs = createPrefabKitBuilder(group, { name: 'Starter_Prefabs', addCollider });

  // 1) Mandatory Standardized Formal Parterre Flowerbeds (continuous low-profile + granite coping!)
  prefabs.placeFormalFlowerBed(-11.8, E.plaza, 14.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'parterre', palette: 'ceremonial_coral_gold' });
  prefabs.placeFormalFlowerBed( 11.8, E.plaza, 14.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'parterre', palette: 'ceremonial_coral_gold' });
  prefabs.placeFormalFlowerBed(-11.8, E.plaza, 34.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'planter_box', palette: 'campus_warm_sage', withBench: true });
  prefabs.placeFormalFlowerBed( 11.8, E.plaza, 34.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'planter_box', palette: 'campus_warm_sage', withBench: true });

  // 2) Mandatory Granite Tree Pits underneath EVERY hardscape tree (Redline #2: Everything Has Roots!)
  //    All trees & sculpted boxwood shrubs use the signature `campus-cozy-trees.js` watercolor shader!
  const cozyTreeSpecs = [];
  const plazaTreeSpots = [
    [-14.8,  6.5, 'huai',   8.6, 3.05],
    [ 14.8,  6.5, 'huai',   8.6, 3.05],
    [-14.8, 24.0, 'ginkgo', 9.2, 3.10],
    [ 14.8, 24.0, 'ginkgo', 9.2, 3.10],
    [-14.8, 42.5, 'huai',   8.8, 3.15],
    [ 14.8, 42.5, 'huai',   8.8, 3.15],
  ];
  for (const [tx, tz, sp, th, tr] of plazaTreeSpots) {
    prefabs.placeTreePit(tx, E.plaza, tz, { size: 1.85, curbH: 0.14, withGrate: true });
    cozyTreeSpecs.push({ species: sp, x: tx, z: tz, base: E.plaza + 0.06, height: th, crownR: tr });
  }

  // 3) Rest bays (using authentic CozyTrees in their raised pits too!), bike parking, bollards & lamps
  prefabs.placeRestBay(-15.2, E.plaza, 15.0, { rotY: Math.PI * 0.5, withTree: false });
  prefabs.placeRestBay( 15.2, E.plaza, 15.0, { rotY: -Math.PI * 0.5, withTree: false });
  cozyTreeSpecs.push(
    { species: 'haitang', x: -15.2, z: 15.0, base: E.plaza + 0.18, height: 6.4, crownR: 2.65 },
    { species: 'haitang', x:  15.2, z: 15.0, base: E.plaza + 0.18, height: 6.4, crownR: 2.65 }
  );
  prefabs.placeBikeParkingBay(37.0, E.plaza, -9.8, { rotY: 0, count: 6 });
  prefabs.placeLine('bollard_stone', [[-6.5, 49.6], [6.5, 49.6]], { spacing: 2.6, y: E.plaza });
  prefabs.place('sign_wayfinding', 7.8, E.plaza, 47.6, { rotY: -0.35 });
  prefabs.placeLine('lamp_road', [[-74, 51.4], [44, 51.4]], { spacing: 24, y: E.sidewalk });
  prefabs.placeLine('lamp_road', [[52.5, 42], [52.5, -28]], { spacing: 22, y: E.sidewalk });
  prefabs.placeLine('lamp_garden', [[-9.2, 6], [-9.2, 46]], { spacing: 13.3, y: E.plaza });
  prefabs.placeLine('lamp_garden', [[ 9.2, 6], [ 9.2, 46]], { spacing: 13.3, y: E.plaza });

  // 4) Signature Watercolor Sculpted Trees & Multi-Lobe Boxwood Shrubs (`campus-cozy-trees.js`)
  //    Bright sunlit lime top + hand-painted sawtooth curtain + cool cyan-teal shadows + Spring/Autumn switch!
  const parkCozyTrees = [
    // Lakeside willows & broadleaves framing the curved pond
    { species: 'willow',  x: -24.5, z:  9.5, base: E.lawn, height:  8.8, crownR: 3.45 },
    { species: 'willow',  x: -25.2, z: 33.8, base: E.lawn, height:  8.5, crownR: 3.35 },
    { species: 'maple',   x: -53.5, z:  6.8, base: E.lawn, height:  8.4, crownR: 3.25 },
    { species: 'huai',    x: -55.8, z: 32.5, base: E.lawn, height:  9.4, crownR: 3.45 },
    // West meadow layered conifers & clustered broadleaves
    { species: 'cedar',   x: -66.0, z: 13.5, base: E.lawn, height: 12.6, crownR: 3.70 },
    { species: 'cypress', x: -72.5, z: 21.5, base: E.lawn, height:  9.8, crownR: 1.95 },
    { species: 'cedar',   x: -74.0, z: 29.0, base: E.lawn, height: 11.8, crownR: 3.40 },
    { species: 'ginkgo',  x: -64.0, z: 34.5, base: E.lawn, height:  9.6, crownR: 3.30 },
    { species: 'huai',    x: -36.0, z: 43.2, base: E.lawn, height:  9.0, crownR: 3.20 },
    // East curved garden rich canopy & conifers
    { species: 'ginkgo',  x:  31.2, z:  9.2, base: E.lawn, height:  9.6, crownR: 3.25 },
    { species: 'maple',   x:  43.8, z: 11.8, base: E.lawn, height:  8.6, crownR: 3.15 },
    { species: 'huai',    x:  35.5, z: 33.2, base: E.lawn, height:  9.4, crownR: 3.35 },
    { species: 'cedar',   x:  44.8, z: 30.8, base: E.lawn, height: 11.6, crownR: 3.35 },
    { species: 'cypress', x:  47.5, z: 18.0, base: E.lawn, height:  9.2, crownR: 1.85 },
    // Sculpted 6-lobe watercolor boxwood shrubs clustered along garden & pond edges (never isolated balls!)
    { species: 'shrub',   x:  26.5, z: 33.5, base: E.lawn, height: 1.45, crownR: 1.35 },
    { species: 'shrub',   x:  28.4, z: 35.0, base: E.lawn, height: 1.25, crownR: 1.15 },
    { species: 'shrub',   x:  30.2, z: 34.2, base: E.lawn, height: 1.55, crownR: 1.40 },
    { species: 'shrub',   x:  38.5, z:  8.4, base: E.lawn, height: 1.40, crownR: 1.30 },
    { species: 'shrub',   x:  40.2, z:  9.6, base: E.lawn, height: 1.20, crownR: 1.10 },
    { species: 'shrub',   x: -29.0, z: 39.2, base: E.lawn, height: 1.50, crownR: 1.38 },
    { species: 'shrub',   x: -31.0, z: 39.8, base: E.lawn, height: 1.25, crownR: 1.15 },
    { species: 'shrub',   x: -61.8, z: 18.5, base: E.lawn, height: 1.55, crownR: 1.40 },
    { species: 'shrub',   x: -63.5, z: 20.2, base: E.lawn, height: 1.30, crownR: 1.20 },
  ];
  cozyTreeSpecs.push(...parkCozyTrees);
  const cozyTrees = createCozyTreeGroup(cozyTreeSpecs);
  group.add(cozyTrees.group);

  // 5) Aquatics elevated +20mm above water surface (zero water flicker!)
  const wy = PLAN.waterBodies[0].waterY;
  prefabs.placeCluster('aquatic_reed',      -28.5, wy, 14.5, { count: 4, radius: 2.0 });
  prefabs.placeCluster('aquatic_lotus',     -42.0, wy, 20.5, { count: 5, radius: 3.4 });
  prefabs.placeCluster('aquatic_waterlily', -36.0, wy, 29.0, { count: 4, radius: 2.5 });
  prefabs.placeCluster('aquatic_reed',      -48.5, wy, 27.5, { count: 4, radius: 2.2 });

  const { stats } = prefabs.flush();

  // Accurate ground sampler matching PLAN.meta.elevationStack
  const getGroundY = (wx, wz) => {
    if (wz >= 53 && wz <= 63 && Math.abs(wx) <= 84) return E.asphalt;
    if (wx >= 54 && wx <= 62 && wz >= -34 && wz <= 53) return E.asphalt;
    if (Math.abs(wx) <= 18 && wz >= -7.5 && wz <= 50.8) return E.plaza;
    if (wx >= -24.5 && wx <= 24.5 && wz >= -37.5 && wz <= -7.5) return E.plaza;
    if (wx >= 25.5 && wx <= 48.5 && wz >= -30.5 && wz <= -9.5) return E.plaza;
    if (wx >= -24.2 && wx <= -19.4 && wz >= 18.4 && wz <= 25.6) return E.deck;
    if (wx >= -62 && wx <= -30 && wz >= -32 && wz <= -12) return E.sports;
    if (wz >= 50.8 && wz <= 65.2) return E.sidewalk;
    if (wx >= 52 && wx <= 64 && wz >= -34 && wz <= 53) return E.sidewalk;
    return E.lawn;
  };

  return { group, prefabStats: stats, cozyTrees, getGroundY };
}
