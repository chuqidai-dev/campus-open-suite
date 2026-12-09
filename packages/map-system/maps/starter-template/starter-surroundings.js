/**
 * Track B — Zero-Seam Compiled Site, Organic Water, Sports & Micro-Scenes (starter-template · Workflow v4.0)
 *
 * Demonstrates the complete v4.0 single-source planar-partition pipeline:
 *   - `specs/basemap_orthophoto.png` (locked basemap) -> `specs/site-plan.svg` (2D overlay-aligned SVG)
 *     -> `starter-site-plan.js` (generated via `npm run compile-site`) -> `compileSitePlanToThree`!
 *   - ZERO hand-coded road slabs, sidewalk splits, plaza paving boxes, divider strips, crosswalk boxes,
 *     or manual intersection corner trims!
 *   - Automatic watertight 3D curbs extracted via Marching Squares + Chaikin smoothing
 *   - Automatic pixel-exact water cutout (`cutoutWater: true`) revealing sunken stepped stone pond + watercolor water
 *   - O(1) ground height sampler (`createSiteGroundSampler`) + zero-flicker CozyTrees & standardized prefabs
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import {
  SITE_CLASS,
  compileSitePlanToThree,
  createSiteGroundSampler,
} from '../../../world-kits/src/campus-site-compiler.js';
import { addSteppedPondTerrace, addComplexTracedLawn } from '../../../world-kits/src/campus-water-kit.js';
import { createWatercolorPixelMaterial } from '../../../world-kits/src/campus-material-presets.js';
import { createPrefabKitBuilder } from '../../../world-kits/src/campus-prefab-kit.js';
import { createCozyTreeGroup } from '../../../world-kits/src/campus-cozy-trees.js';
import { addStandardBasketballCourt } from '../../../world-kits/src/campus-sports-kit.js';
import { CAMPUS_LAWN_MAT, CAMPUS_CURB_GRAY_MAT } from '../../../world-kits/src/campus-materials.js';
import { createCampusCar, CAMPUS_CAR_PALETTE } from '../../../world-kits/src/campus-cars.js';
import { addCampusBikesBatch, CAMPUS_BIKE_PALETTE, CAMPUS_SCOOTER_PALETTE } from '../../../world-kits/src/campus-bikes.js';
import { PLAN } from './starter-plan.js';
import { STARTER_SITE_PLAN } from './starter-site-plan.js';

export function buildStarterSurroundings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'Starter_TrackB_Surroundings';
  parent.add(group);

  const E = PLAN.meta.elevationStack;
  const siteY = E.asphalt; // Base lawn elevation 0.04m (Site Compiler v2 builds strict >=22mm zero-coplanar elevation stack!)

  // --- Layer 1: Single-Source 2D Planar-Partition Vector-Polygon + Shared-Singleton-Material Compiler (v2.0) ---
  // Generates real CAMPUS_LAWN_MAT (0.30m pixel+flower grass), CAMPUS_ASPHALT_MAT, world-meter granite plaza + herringbone sidewalk,
  // running-bond red brick inlays, 0.36m CAMPUS_CURB_GRAY_MAT watertight auto-curbs, and zero-shadow CAMPUS_HEDGE_MAT hedges!
  const { compiled: siteCompiled, elevations: siteElev } = compileSitePlanToThree(group, STARTER_SITE_PLAN, {
    baseY: siteY,
    curbWidth: 0.36,
    curbHeight: 0.095,
    curbMat: CAMPUS_CURB_GRAY_MAT,
    extrudeHedges: true,
    hedgeHeight: 0.62,
    cutoutWater: true,
    name: 'Starter_CompiledSite',
  });
  const walkY = siteElev.walk; // 0.100m flush granite plaza & sidewalk elevation (+32mm real curb step above 0.068m asphalt!)
  const curbMat = CAMPUS_CURB_GRAY_MAT;

  const waterMat = createWatercolorPixelMaterial({ preset: 'water_watercolor', repeatX: 4, repeatY: 4, noSnow: true });
  const woodDeckMat = createWatercolorPixelMaterial({ preset: 'timber_deck', baseColor: 0xbd8d5c, repeatX: 3, repeatY: 4 });
  const pondBedMat = new THREE.MeshStandardMaterial({ color: 0x3b6772, roughness: 0.94, metalness: 0.0 });

  const addSlab = (name, x, topY, z, w, h, d, mat, castShadow = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.name = name;
    m.position.set(x, topY - h * 0.5, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // --- Layer 2: Sunken Organic Pond + Stepped Stone Terrace + Waterfront Timber Deck ---
  // (Revealed seamlessly through `cutoutWater: true` hole punched by `SitePlanCompiler`!)
  addSlab('Starter_PondBed', -39, E.waterBed, 22, 42, 0.16, 40, pondBedMat);
  for (const wb of PLAN.waterBodies) {
    addSteppedPondTerrace(group, {
      polyPts: wb.shorePts,
      segments: wb.segments,
      topY: 0.176, // coping top 0.194m: >=31mm below timber deck (0.225m), >=46mm above curbTop (0.148m)!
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

  // Raised sculpted west meadow island (west of pond — 0.168m lawn + 0.216m CAMPUS_CURB_GRAY_MAT rim, >=20mm clear of all site layers!)
  const westMeadow = (PLAN.complexLawns || []).find((lw) => lw.id === 'west_meadow');
  if (westMeadow) {
    addComplexTracedLawn(group, {
      outerPts: westMeadow.outerPts,
      segments: westMeadow.segments,
      topY: 0.168,
      thickness: 0.068,
      lawnMat: CAMPUS_LAWN_MAT,
      curbStyle: 'raised_curb',
      curbMat: CAMPUS_CURB_GRAY_MAT,
      curbW: westMeadow.curbW,
      moundH: 0,
    });
  }

  // Waterfront timber viewing deck (connected directly to compiled plaza via west deck approach!)
  for (const dk of PLAN.decks) {
    addSlab(`Starter_Deck_${dk.id}`, dk.cx, dk.y, dk.cz, dk.w, 0.14, dk.d, woodDeckMat, true);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSlab(`Starter_DeckPile_${sx}_${sz}`, dk.cx + sx * (dk.w * 0.42), dk.y - 0.14, dk.cz + sz * (dk.d * 0.42), 0.24, 0.72, 0.24, curbMat);
      }
    }
  }

  // --- Standard Sports Facility (`campus-sports-kit.js`, elevated >=24mm clear of all site slabs!) ---
  addStandardBasketballCourt(group, {
    cx: -46,
    cz: -22,
    rotY: Math.PI * 0.5,
    y: 0.174,
    withHoops: true,
    withFence: false,
    name: 'Starter_BasketballCourt',
  });

  // --- Layer 3: Standardized Prefabs, Micro-Scenes & Zero-Flicker Watercolor Flora ---
  const prefabs = createPrefabKitBuilder(group, { name: 'Starter_Prefabs', addCollider });

  // Formal parterre flowerbeds seated flush on the 0.100m compiled granite plaza
  prefabs.placeFormalFlowerBed(-11.8, walkY, 14.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'parterre', palette: 'ceremonial_coral_gold' });
  prefabs.placeFormalFlowerBed( 11.8, walkY, 14.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'parterre', palette: 'ceremonial_coral_gold' });
  prefabs.placeFormalFlowerBed(-11.8, walkY, 34.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'planter_box', palette: 'campus_warm_sage', withBench: true });
  prefabs.placeFormalFlowerBed( 11.8, walkY, 34.0, { rotY: Math.PI * 0.5, length: 7.2, width: 1.55, style: 'planter_box', palette: 'campus_warm_sage', withBench: true });

  // Granite tree pits + CozyTrees (Redline #2: Everything Has Roots!)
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
    prefabs.placeTreePit(tx, walkY, tz, { size: 1.85, curbH: 0.14, withGrate: true });
    cozyTreeSpecs.push({ species: sp, x: tx, z: tz, base: walkY + 0.06, height: th, crownR: tr });
  }

  // Rest bays, bike parking, bollards & streetlamps seated cleanly on the compiled site
  prefabs.placeRestBay(-15.2, walkY, 15.0, { rotY: Math.PI * 0.5, withTree: false });
  prefabs.placeRestBay( 15.2, walkY, 15.0, { rotY: -Math.PI * 0.5, withTree: false });
  cozyTreeSpecs.push(
    { species: 'haitang', x: -15.2, z: 15.0, base: walkY + 0.18, height: 6.4, crownR: 2.65 },
    { species: 'haitang', x:  15.2, z: 15.0, base: walkY + 0.18, height: 6.4, crownR: 2.65 }
  );
  prefabs.placeBikeParkingBay(37.0, walkY, -9.8, { rotY: 0, count: 6 });
  prefabs.placeLine('bollard_stone', [[-6.5, 49.6], [6.5, 49.6]], { spacing: 2.6, y: walkY });
  prefabs.place('sign_wayfinding', 7.8, walkY, 47.6, { rotY: -0.35 });
  prefabs.placeLine('lamp_road', [[-74, 51.4], [44, 51.4]], { spacing: 24, y: walkY });
  prefabs.placeLine('lamp_road', [[52.5, 42], [52.5, -28]], { spacing: 22, y: walkY });
  prefabs.placeLine('lamp_garden', [[-9.2, 6], [-9.2, 46]], { spacing: 13.3, y: walkY });
  prefabs.placeLine('lamp_garden', [[ 9.2, 6], [ 9.2, 46]], { spacing: 13.3, y: walkY });

  // Signature Watercolor Sculpted Trees & Multi-Lobe Boxwood Shrubs (`campus-cozy-trees.js`)
  const westY = westMeadow ? westMeadow.topY : siteY;
  const parkCozyTrees = [
    { species: 'willow',  x: -24.5, z:  9.5, base: siteY, height:  8.8, crownR: 3.45 },
    { species: 'willow',  x: -25.2, z: 33.8, base: siteY, height:  8.5, crownR: 3.35 },
    { species: 'maple',   x: -53.5, z:  6.8, base: siteY, height:  8.4, crownR: 3.25 },
    { species: 'huai',    x: -55.8, z: 32.5, base: siteY, height:  9.4, crownR: 3.45 },
    { species: 'cedar',   x: -66.0, z: 13.5, base: westY, height: 12.6, crownR: 3.70 },
    { species: 'cypress', x: -72.5, z: 21.5, base: westY, height:  9.8, crownR: 1.95 },
    { species: 'cedar',   x: -74.0, z: 29.0, base: westY, height: 11.8, crownR: 3.40 },
    { species: 'ginkgo',  x: -64.0, z: 34.5, base: westY, height:  9.6, crownR: 3.30 },
    { species: 'huai',    x: -36.0, z: 43.2, base: siteY, height:  9.0, crownR: 3.20 },
    { species: 'ginkgo',  x:  31.2, z:  9.2, base: siteY, height:  9.6, crownR: 3.25 },
    { species: 'maple',   x:  43.8, z: 11.8, base: siteY, height:  8.6, crownR: 3.15 },
    { species: 'huai',    x:  35.5, z: 33.2, base: siteY, height:  9.4, crownR: 3.35 },
    { species: 'cedar',   x:  44.8, z: 30.8, base: siteY, height: 11.6, crownR: 3.35 },
    { species: 'cypress', x:  47.5, z: 16.5, base: siteY, height:  9.2, crownR: 1.85 },
    { species: 'shrub',   x:  26.5, z: 33.5, base: siteY, height: 1.45, crownR: 1.35 },
    { species: 'shrub',   x:  28.4, z: 35.0, base: siteY, height: 1.25, crownR: 1.15 },
    { species: 'shrub',   x:  30.2, z: 34.2, base: siteY, height: 1.55, crownR: 1.40 },
    { species: 'shrub',   x:  38.5, z:  8.4, base: siteY, height: 1.40, crownR: 1.30 },
    { species: 'shrub',   x:  40.2, z:  9.6, base: siteY, height: 1.20, crownR: 1.10 },
    { species: 'shrub',   x: -29.0, z: 39.2, base: siteY, height: 1.50, crownR: 1.38 },
    { species: 'shrub',   x: -31.0, z: 39.8, base: siteY, height: 1.25, crownR: 1.15 },
    { species: 'shrub',   x: -61.8, z: 18.5, base: westY, height: 1.55, crownR: 1.40 },
    { species: 'shrub',   x: -63.5, z: 20.2, base: westY, height: 1.30, crownR: 1.20 },
  ];
  cozyTreeSpecs.push(...parkCozyTrees);
  const cozyTrees = createCozyTreeGroup(cozyTreeSpecs);
  group.add(cozyTrees.group);

  // Aquatics elevated +20mm above water surface (zero water flicker!)
  const wy = PLAN.waterBodies[0].waterY;
  prefabs.placeCluster('aquatic_reed',      -28.5, wy, 14.5, { count: 4, radius: 2.0 });
  prefabs.placeCluster('aquatic_lotus',     -42.0, wy, 20.5, { count: 5, radius: 3.4 });
  prefabs.placeCluster('aquatic_waterlily', -36.0, wy, 29.0, { count: 4, radius: 2.5 });
  prefabs.placeCluster('aquatic_reed',      -48.5, wy, 27.5, { count: 4, radius: 2.2 });

  const { stats } = prefabs.flush();

  // --- Layer 4: Mandatory Unified Vehicle Templates (`campus-cars.js` + `campus-bikes.js`) ---
  // 1) 3 unified car templates (sedan / suv / mini) parked along South Avenue curbside (wheels flush on asphalt)
  const carY = siteElev.asphalt;
  const demoCarSpecs = [
    { x: -38.0, z: 55.2, yaw: Math.PI * 0.5, kind: 'sedan', color: CAMPUS_CAR_PALETTE[0] },
    { x: -30.5, z: 55.2, yaw: Math.PI * 0.5, kind: 'suv',   color: CAMPUS_CAR_PALETTE[3] },
    { x: -24.0, z: 55.2, yaw: Math.PI * 0.5, kind: 'mini',  color: CAMPUS_CAR_PALETTE[6] },
  ];
  for (const spec of demoCarSpecs) {
    const car = createCampusCar(spec.color, spec.kind);
    car.position.set(spec.x, carY, spec.z);
    car.rotation.y = spec.yaw;
    group.add(car);
  }
  // 2) Unified bicycles (`isScooter: false`) + e-scooters/e-motos (`isScooter: true`) seated cleanly on hardscape plaza
  const demoTwoWheelers = [
    // Cultural Pavilion bike bay (4 bicycles)
    { x: 34.4, y: walkY, z: -10.35, yaw: Math.PI, color: CAMPUS_BIKE_PALETTE[0], isScooter: false },
    { x: 36.1, y: walkY, z: -10.35, yaw: Math.PI, color: CAMPUS_BIKE_PALETTE[1], isScooter: false },
    { x: 37.9, y: walkY, z: -10.35, yaw: Math.PI, color: CAMPUS_BIKE_PALETTE[2], isScooter: false },
    { x: 39.6, y: walkY, z: -10.35, yaw: Math.PI, color: CAMPUS_BIKE_PALETTE[3], isScooter: false },
    // Main Plaza NE hardscape edge (4 e-scooters/e-motos + 2 commuter bicycles)
    { x: 16.2, y: walkY, z: -5.2, yaw: -Math.PI * 0.5, color: CAMPUS_SCOOTER_PALETTE[0], isScooter: true },
    { x: 16.2, y: walkY, z: -3.8, yaw: -Math.PI * 0.5, color: CAMPUS_SCOOTER_PALETTE[1], isScooter: true },
    { x: 16.2, y: walkY, z: -2.4, yaw: -Math.PI * 0.5, color: CAMPUS_SCOOTER_PALETTE[2], isScooter: true },
    { x: 16.2, y: walkY, z: -1.0, yaw: -Math.PI * 0.5, color: CAMPUS_SCOOTER_PALETTE[3], isScooter: true },
    { x: 16.2, y: walkY, z:  0.4, yaw: -Math.PI * 0.5, color: CAMPUS_BIKE_PALETTE[4],    isScooter: false },
    { x: 16.2, y: walkY, z:  1.8, yaw: -Math.PI * 0.5, color: CAMPUS_BIKE_PALETTE[5],    isScooter: false },
  ];
  addCampusBikesBatch(group, demoTwoWheelers, { name: 'Starter_CampusBikesAndScooters' });

  // O(1) planar-partition ground height sampler (exact real-step elevation across lawn/asphalt/walk/brick!)
  const sampleCompiledY = createSiteGroundSampler(siteCompiled, {
    [SITE_CLASS.WATER]: wy,
    [SITE_CLASS.LAWN]: siteElev.lawn,
    [SITE_CLASS.ASPHALT]: siteElev.asphalt,
    [SITE_CLASS.PARKING]: siteElev.asphalt,
    [SITE_CLASS.MARKING_WHITE]: siteElev.asphalt,
    [SITE_CLASS.MARKING_YELLOW]: siteElev.asphalt,
    [SITE_CLASS.SIDEWALK]: siteElev.walk,
    [SITE_CLASS.PLAZA]: siteElev.plaza,
    [SITE_CLASS.BUILDING_PAD]: siteElev.plaza,
    [SITE_CLASS.PLAZA_BRICK]: siteElev.brick,
  }, siteElev.lawn);
  const getGroundY = (wx, wz) => {
    if (wx >= -24.2 && wx <= -19.4 && wz >= 18.4 && wz <= 25.6) return E.deck;
    if (wx >= -62 && wx <= -30 && wz >= -32 && wz <= -12) return 0.174;
    return sampleCompiledY(wx, wz);
  };

  return { group, prefabStats: stats, cozyTrees, siteCompiled, getGroundY };
}
