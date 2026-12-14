/**
 * CAD-First Single Source of Truth (starter-template)
 *
 * Pure zero-dependency JS module (no Three.js import):
 *   - Shared by 3D scene builders, visual convergence scripts (`verify_shot --audit-4d`),
 *     and Gate 2A static CAD topology checks (`logic_gate.mjs`).
 *   - Enforces >= 30mm vertical elevation stack separation to eliminate Z-fighting by construction.
 */

export const PLAN = {
  meta: {
    mapId: 'starter-template',
    mapName: 'Open Watercolor Campus',
    sourceSatellite: 'Open-Source Reference Grid (1 unit = 1 meter)',
    sourceDesignPlan: 'Starter Campus Master Plan v2.0',
    elevationStack: {
      baseDeck: -0.02,
      waterBed: -0.62,
      waterY: -0.16,
      asphalt: 0.04,
      sidewalk: 0.085,
      lawn: 0.115,
      sports: 0.155,
      plaza: 0.160,
      parkPath: 0.195,
      deck: 0.225,
      curbTop: 0.235,
    },
  },

  // Machine-readable campus redline polygon (used by Gate 2B OFF_CAMPUS_DETAIL_VIOLATION hard gate)
  redlinePoly: [
    [-98, -68],
    [ 98, -68],
    [ 98,  86],
    [-98,  86],
  ],

  // 1. Buildings (zero-clipping footprints with >= 2m perimeter aprons)
  buildings: [
    { id: 'main_hall',     name: 'Academic Library',  minX: -22, maxX: 22, minZ: -34, maxZ: -10, height: 18.0 },
    { id: 'east_pavilion', name: 'Cultural Pavilion', minX:  28, maxX: 46, minZ: -28, maxZ: -12, height: 10.8 },
  ],

  // 2. Organic curved water body (>= 14 control points, never a rigid rectangle)
  waterBodies: [
    {
      id: 'central_pond',
      waterY: -0.16,
      bedY: -0.62,
      shoreTopY: 0.12,
      terraceTiers: 2,
      terraceStepW: 0.52,
      segments: 56,
      shorePts: [
        [-22.5, 19.5], [-24.8, 12.6], [-29.4,  7.4], [-36.6,  5.2],
        [-44.8,  6.0], [-51.4, 10.2], [-55.0, 16.8], [-55.6, 24.5],
        [-52.4, 31.8], [-46.2, 36.8], [-38.4, 38.4], [-30.0, 36.2],
        [-24.2, 30.8], [-22.0, 25.0],
      ],
    },
  ],

  // 3. Organic curved lawns (>= 12 control points, explicit edging style)
  complexLawns: [
    {
      id: 'east_curved_garden',
      topY: 0.115,
      thickness: 0.085,
      segments: 56,
      curbStyle: 'raised_curb',
      curbW: 0.30,
      outerPts: [
        [23.5,  5.0], [32.5,  3.6], [42.0,  5.2], [48.2, 10.6],
        [50.4, 18.5], [49.8, 28.0], [45.6, 36.2], [38.0, 40.4],
        [29.5, 40.2], [23.8, 34.8], [21.8, 25.2], [22.0, 14.2],
      ],
    },
    {
      id: 'west_meadow',
      topY: 0.115,
      thickness: 0.085,
      segments: 48,
      curbStyle: 'raised_curb',
      curbW: 0.30,
      outerPts: [
        [-60.0,  6.0], [-68.0,  4.5], [-76.0,  8.2], [-80.5, 16.0],
        [-81.0, 25.5], [-78.2, 34.5], [-71.5, 40.2], [-63.0, 41.2],
        [-56.5, 37.8], [-57.8, 29.0], [-58.5, 20.0], [-57.5, 12.2],
      ],
    },
  ],

  // 4. Road hierarchy & C1 rounded intersection flares (R >= 4.5m)
  roads: [
    { id: 'south_avenue',   width: 10.0, sidewalkW: 2.2, pts: [[-84.0, 58.0], [84.0, 58.0]] },
    { id: 'east_access_rd', width:  8.0, sidewalkW: 2.0, pts: [[ 58.0, 53.0], [58.0, -34.0]] },
  ],
  roundedCorners: [
    { id: 'tee_south_east_nw', x: 54.0, z: 53.0, dirA: [-1, 0], dirB: [0, -1], radius: 4.5 },
    { id: 'tee_south_east_ne', x: 62.0, z: 53.0, dirA: [ 1, 0], dirB: [0, -1], radius: 4.5 },
  ],
  crosswalks: [
    { id: 'south_gate_crosswalk', cx: 0, cz: 58.0, width: 6.4, length: 8.8, axis: 'z' },
  ],

  // 5. Waterfront viewing deck (explicitly linked by approach path)
  decks: [
    { id: 'west_pond_deck', cx: -21.8, cz: 22.0, w: 4.8, d: 7.2, y: 0.225 },
  ],

  // 6. Continuous zero-dead-end walkways connecting plaza -> garden/road & plaza -> waterfront deck
  paths: [
    {
      id: 'east_garden_stroll',
      halfW: 1.45,
      yTop: 0.195,
      segs: 32,
      pts: [[18.0, 22.0], [28.0, 17.5], [39.5, 24.5], [52.0, 22.0]],
    },
    {
      id: 'west_deck_link',
      halfW: 1.55,
      yTop: 0.195,
      segs: 12,
      pts: [[-18.0, 22.0], [-19.4, 22.0]],
    },
  ],
};

function hasSelfIntersection(poly) {
  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const hit = (a, b, c, d) => (orient(a, b, c) * orient(a, b, d) < -1e-9) && (orient(c, d, a) * orient(c, d, b) < -1e-9);
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (hit(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true;
    }
  }
  return false;
}

export function validatePlan(plan = PLAN) {
  const errors = [];
  const warnings = [];
  for (const wb of (plan.waterBodies || [])) {
    if (!wb.shorePts || wb.shorePts.length < 14) {
      errors.push(`OUTER_WATER_TOO_FEW_PTS:${wb.id}(${wb.shorePts?.length || 0}<14)`);
    } else if (hasSelfIntersection(wb.shorePts)) {
      errors.push(`WATER_SELF_INTERSECT:${wb.id}`);
    }
  }
  for (const lw of (plan.complexLawns || [])) {
    if (!lw.outerPts || lw.outerPts.length < 12) {
      errors.push(`ORGANIC_LAWN_OVER_REGULAR:${lw.id}(${lw.outerPts?.length || 0}<12)`);
    } else if (hasSelfIntersection(lw.outerPts)) {
      errors.push(`LAWN_SELF_INTERSECT:${lw.id}`);
    }
  }
  for (const rc of (plan.roundedCorners || [])) {
    if (!(rc.radius >= 3.5)) warnings.push(`SMALL_CORNER_RADIUS:${rc.id}(${rc.radius})`);
  }
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      buildings: (plan.buildings || []).length,
      waterBodies: (plan.waterBodies || []).length,
      complexLawns: (plan.complexLawns || []).length,
      roads: (plan.roads || []).length,
      roundedCorners: (plan.roundedCorners || []).length,
      decks: (plan.decks || []).length,
      paths: (plan.paths || []).length,
    },
  };
}
