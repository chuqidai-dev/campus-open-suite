/**
 * Declarative `campus-blueprint/v2` Building Definitions for `starter-template`
 *
 * Synced 1:1 with `specs/blueprints/academic-library.blueprint.json` and
 * `specs/blueprints/cultural-pavilion.blueprint.json` for zero-fetch browser ES module loading.
 */

export const ACADEMIC_LIBRARY_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'main_hall',
  name: 'Academic Library',
  style: 'modern_glass',
  glassPreset: 'sky_blue',
  paletteOverrides: {
    stoneWhite: '0xeee9dd',
    stoneWarm: '0xd9d2c3',
  },
  footprint: {
    cx: 0,
    cz: -22,
    baseY: 0.10,
    plinthH: 3.8,
  },
  wings: [
    {
      id: 'library_main_wing',
      offsetX: 0,
      offsetZ: 0,
      width: 44,
      depth: 24,
      floors: 4,
      floorH: 3.55,
      facades: {
        south: {
          style: 'recessed_bays',
          bays: 8,
          mullionsPerBay: 2,
          evidenceTier: 'L1',
          evidenceRef: 'starter-template://specs/basemap_orthophoto.png#main_hall_south',
          entranceCanopy: {
            span: 8.6,
            canopyY: 3.9,
            overhang: 3.0,
            withColumns: true,
          },
        },
        north: { style: 'recessed_bays', bays: 8, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.78,
        skylights: [
          { cx: 0, cz: 1.5, length: 18, width: 3.8, h: 0.95, axis: 'x' },
        ],
        serviceCores: [
          { cx: -10.5, cz: -4.2, w: 6.0, d: 5.8, h: 2.2 },
          { cx:  11.0, cz: -4.2, w: 4.4, d: 4.8, h: 1.85 },
        ],
      },
    },
  ],
  localLandscape: {},
};

export const CULTURAL_PAVILION_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'east_pavilion',
  name: 'Cultural Pavilion',
  style: 'red_brick_heritage',
  glassPreset: 'deep_slate',
  paletteOverrides: {
    stoneWhite: '0xc2775a',
    stoneWarm: '0xdcd4c4',
    stoneDarkTrim: '0x4d5159',
  },
  footprint: {
    cx: 37,
    cz: -20,
    baseY: 0.10,
    plinthH: 3.2,
  },
  wings: [
    {
      id: 'pavilion_main_wing',
      offsetX: 0,
      offsetZ: 0,
      width: 18,
      depth: 16,
      floors: 2,
      floorH: 3.8,
      facades: {
        south: {
          style: 'recessed_bays',
          bays: 4,
          mullionsPerBay: 2,
          evidenceTier: 'L1',
          evidenceRef: 'starter-template://specs/basemap_orthophoto.png#east_pavilion_south',
          entranceCanopy: {
            span: 6.2,
            canopyY: 3.35,
            overhang: 2.4,
            withColumns: true,
          },
        },
        north: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.65,
        serviceCores: [
          { cx: 0, cz: -1.5, w: 4.2, d: 4.8, h: 1.75 },
        ],
      },
    },
  ],
  localLandscape: {},
};

export const STARTER_BLUEPRINTS = [
  ACADEMIC_LIBRARY_BLUEPRINT,
  CULTURAL_PAVILION_BLUEPRINT,
];
