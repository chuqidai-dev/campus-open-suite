/**
 * Track A — Buildings Module (starter-template)
 *
 * Strictly separated from Track B (roads, gardens, water, flora, street props):
 *   - Uses `campus-arch-kit.js` with planar_rect geometry, recessed symmetrical window bays,
 *     zero-flicker Ghibli glass (`uGlassMode=1/2`), steel-glass entrance canopies,
 *     hollow parapet roofs, and louver rooftop MEP service cores.
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createArchPalette, createArchKitBuilder } from '../../../world-kits/src/campus-arch-kit.js';
import { PLAN } from './starter-plan.js';

export function buildStarterBuildings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'Starter_TrackA_Buildings';
  parent.add(group);

  const plazaY = PLAN.meta.elevationStack.plaza;

  // 1) Main Academic Library — warm limestone + zero-flicker Ghibli sky-blue curtain glass
  const b0 = PLAN.buildings[0];
  const libPal = createArchPalette({
    disposable: true,
    glassPreset: 'sky_blue',
    overrides: { stoneWhite: 0xeee9dd, stoneWarm: 0xd9d2c3 },
  });
  const bw0 = b0.maxX - b0.minX;
  const bd0 = b0.maxZ - b0.minZ;
  const cx0 = (b0.minX + b0.maxX) * 0.5;
  const cz0 = (b0.minZ + b0.maxZ) * 0.5;
  const plinth0 = 3.8;
  const roof0 = b0.height;

  const arch0 = createArchKitBuilder(group, {
    name: 'Starter_AcademicLibrary',
    originX: cx0,
    originZ: cz0,
    palette: libPal,
    addCollider,
  });
  arch0.addPlinthBand({ cx: 0, cz: 0, w: bw0, d: bd0, y0: plazaY - 0.04, y1: plinth0 });
  arch0.registerWingMass({ id: b0.id, cx: 0, cz: 0, w: bw0, d: bd0, y0: 0, plinthH: plinth0, y1: roof0, parapetH: 0.78 });
  arch0.addBox(0, plinth0 + (roof0 - plinth0 - 0.30) * 0.5, 0, bw0 - 1.4, roof0 - plinth0 - 0.30, bd0 - 1.4, libPal.stoneDarkTrim);
  arch0.addHollowParapetRoof({ cx: 0, cz: 0, w: bw0, d: bd0, y: roof0, parapetH: 0.78, parapetT: 0.50 });

  const floors0 = 4;
  const floorH0 = (roof0 - plinth0) / floors0;
  arch0.addRecessedBayWall({ x: 0, z:  bd0 * 0.5, length: bw0, y0: plinth0, floors: floors0, floorH: floorH0, axis: 'x', facing:  1, bays: 8 });
  arch0.addRecessedBayWall({ x: 0, z: -bd0 * 0.5, length: bw0, y0: plinth0, floors: floors0, floorH: floorH0, axis: 'x', facing: -1, bays: 8 });
  arch0.addRecessedBayWall({ x:  bw0 * 0.5, z: 0, length: bd0, y0: plinth0, floors: floors0, floorH: floorH0, axis: 'z', facing:  1, bays: 4 });
  arch0.addRecessedBayWall({ x: -bw0 * 0.5, z: 0, length: bd0, y0: plinth0, floors: floors0, floorH: floorH0, axis: 'z', facing: -1, bays: 4 });

  // Ground-floor cantilevered steel-glass entrance canopy + steps + rooftop louver service core
  arch0.addEntranceCanopy({ x: 0, z: bd0 * 0.5, span: 8.6, y0: plazaY, canopyY: 3.9, overhang: 3.0, axis: 'x', facing: 1, withColumns: true });
  arch0.addRooftopServiceCore({ cx: -6.5, cz: -2.0, w: 6.2, d: 7.4, y: roof0, h: 2.3 });
  arch0.addRooftopServiceCore({ cx:  8.0, cz: -3.2, w: 4.4, d: 5.2, y: roof0, h: 1.9, withVents: false });
  arch0.addLocalCollider(-bw0 * 0.5, bw0 * 0.5, -bd0 * 0.5, bd0 * 0.5);
  const res0 = arch0.flush();

  // 2) East Cultural Pavilion — warm terracotta brick + slate trim
  const b1 = PLAN.buildings[1];
  const pavPal = createArchPalette({
    disposable: true,
    glassPreset: 'deep_slate',
    overrides: { stoneWhite: 0xc2775a, stoneWarm: 0xdcd4c4, stoneDarkTrim: 0x4d5159 },
  });
  const bw1 = b1.maxX - b1.minX;
  const bd1 = b1.maxZ - b1.minZ;
  const cx1 = (b1.minX + b1.maxX) * 0.5;
  const cz1 = (b1.minZ + b1.maxZ) * 0.5;
  const plinth1 = 3.2;
  const roof1 = b1.height;

  const arch1 = createArchKitBuilder(group, {
    name: 'Starter_CulturalPavilion',
    originX: cx1,
    originZ: cz1,
    palette: pavPal,
    addCollider,
  });
  arch1.addPlinthBand({ cx: 0, cz: 0, w: bw1, d: bd1, y0: plazaY - 0.04, y1: plinth1 });
  arch1.registerWingMass({ id: b1.id, cx: 0, cz: 0, w: bw1, d: bd1, y0: 0, plinthH: plinth1, y1: roof1, parapetH: 0.65 });
  arch1.addBox(0, plinth1 + (roof1 - plinth1 - 0.28) * 0.5, 0, bw1 - 1.2, roof1 - plinth1 - 0.28, bd1 - 1.2, pavPal.stoneDarkTrim);
  arch1.addHollowParapetRoof({ cx: 0, cz: 0, w: bw1, d: bd1, y: roof1, parapetH: 0.65, parapetT: 0.44 });

  const floors1 = 2;
  const floorH1 = (roof1 - plinth1) / floors1;
  arch1.addRecessedBayWall({ x: 0, z:  bd1 * 0.5, length: bw1, y0: plinth1, floors: floors1, floorH: floorH1, axis: 'x', facing:  1, bays: 4 });
  arch1.addRecessedBayWall({ x: 0, z: -bd1 * 0.5, length: bw1, y0: plinth1, floors: floors1, floorH: floorH1, axis: 'x', facing: -1, bays: 4 });
  arch1.addRecessedBayWall({ x:  bw1 * 0.5, z: 0, length: bd1, y0: plinth1, floors: floors1, floorH: floorH1, axis: 'z', facing:  1, bays: 3 });
  arch1.addRecessedBayWall({ x: -bw1 * 0.5, z: 0, length: bd1, y0: plinth1, floors: floors1, floorH: floorH1, axis: 'z', facing: -1, bays: 3 });
  arch1.addEntranceCanopy({ x: 0, z: bd1 * 0.5, span: 6.2, y0: plazaY, canopyY: 3.35, overhang: 2.4, axis: 'x', facing: 1 });
  arch1.addRooftopServiceCore({ cx: 0, cz: -1.5, w: 4.2, d: 4.8, y: roof1, h: 1.75 });
  arch1.addLocalCollider(-bw1 * 0.5, bw1 * 0.5, -bd1 * 0.5, bd1 * 0.5);
  const res1 = arch1.flush();

  return {
    group,
    stats: {
      meshes: (res0.stats?.meshes || 0) + (res1.stats?.meshes || 0),
      buildings: 2,
    },
    audit: [res0.audit, res1.audit],
  };
}
