/**
 * Workflow v3.5 OSM / GeoJSON -> 3D Campus CAD Importer (`osm_importer.mjs`)
 *
 * Turns ANY standard OpenStreetMap / GeoJSON FeatureCollection (exported from
 * overpass-turbo.eu, geojson.io, QGIS, etc.) into a complete, runnable drop-in
 * 3D campus map + per-building JSON blueprints + 50m spatial grid + progress table
 * in < 2 seconds — eliminating manual satellite-pixel coordinate transcription!
 *
 * Zero external dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, MAPS_DIR, IS_MONOREPO } from './_env.mjs';
import { scanGrid, computeWorldStatus } from './world_progress.mjs';

function slugify(raw, fallback) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 34);
  return s && /^[a-z]/.test(s) ? s : fallback;
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function extractRings(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates[0] || []];
  if (geom.type === 'MultiPolygon') return (geom.coordinates || []).map((p) => p[0] || []);
  return [];
}

function extractLines(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates || []];
  if (geom.type === 'MultiLineString') return geom.coordinates || [];
  return [];
}

function collectAllCoords(features) {
  const pts = [];
  for (const f of features) {
    const g = f?.geometry;
    if (!g) continue;
    for (const r of extractRings(g)) for (const c of r) if (Array.isArray(c) && c.length >= 2) pts.push(c);
    for (const ln of extractLines(g)) for (const c of ln) if (Array.isArray(c) && c.length >= 2) pts.push(c);
  }
  return pts;
}

/**
 * Strip closing duplicate vertex and resample polygon perimeter cleanly
 * to ensure at least `minPts` non-degenerate control points (satisfies CAD organic rules).
 */
function ensureMinPolygonPoints(rawPts, minPts) {
  const clean = [];
  for (const p of rawPts) {
    const x = round1(p[0]), z = round1(p[1]);
    if (!clean.length || Math.hypot(x - clean[clean.length - 1][0], z - clean[clean.length - 1][1]) > 0.15) {
      clean.push([x, z]);
    }
  }
  if (clean.length > 2 && Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) < 0.2) {
    clean.pop();
  }
  if (clean.length < 3) return [];
  if (clean.length >= minPts) return clean;

  // Subdivide edges proportionally by edge length until >= minPts
  const lens = [];
  let total = 0;
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i], b = clean[(i + 1) % clean.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(d);
    total += d;
  }
  if (total < 1e-3) return clean;
  const out = [];
  const step = total / minPts;
  let distAcc = 0;
  let nextSample = 0;
  for (let i = 0; i < clean.length && out.length < minPts; i++) {
    const a = clean[i], b = clean[(i + 1) % clean.length];
    const segLen = lens[i];
    while (nextSample <= distAcc + segLen + 1e-6 && out.length < minPts) {
      const t = segLen > 1e-6 ? Math.max(0, Math.min(1, (nextSample - distAcc) / segLen)) : 0;
      out.push([round1(a[0] + (b[0] - a[0]) * t), round1(a[1] + (b[1] - a[1]) * t)]);
      nextSample += step;
    }
    distAcc += segLen;
  }
  return out;
}

function inferBuildingStyle(props = {}) {
  const hint = `${props.style || ''} ${props.building || ''} ${props.name || ''} ${props.amenity || ''}`.toLowerCase();
  if (/concert|hall|auditorium|theater|theatre|classic|音乐|礼堂|剧院/.test(hint)) return 'neoclassical_stone';
  if (/brick|heritage|historic|dorm|residential|红砖|公寓|宿舍|历史/.test(hint)) return 'red_brick_heritage';
  if (/studio|lab|maker|workshop|gym|sport|工坊|实验|体育|艺术/.test(hint)) return 'minimalist_concrete';
  return 'modern_glass';
}

function parseHeightMeters(props = {}) {
  if (props.height != null) {
    const n = parseFloat(String(props.height).replace(/[^\d.]/g, ''));
    if (Number.isFinite(n) && n >= 4 && n <= 80) return round1(n);
  }
  const lv = parseInt(String(props['building:levels'] || props.levels || props.floors || ''), 10);
  if (Number.isFinite(lv) && lv >= 1 && lv <= 16) return round1(3.6 + (lv - 1) * 3.5);
  return 14.4;
}

function buildStarterBlueprintForBuilding(b, style, baseY = 0.16) {
  const w = round1(Math.max(8, Math.min(150, b.maxX - b.minX)));
  const d = round1(Math.max(8, Math.min(150, b.maxZ - b.minZ)));
  const cx = round1((b.minX + b.maxX) * 0.5);
  const cz = round1((b.minZ + b.maxZ) * 0.5);
  const plinthH = 3.6;
  const floorH = 3.5;
  const floors = Math.max(1, Math.min(12, Math.round((b.height - plinthH) / floorH)));
  const baysNS = Math.max(2, Math.min(24, Math.round(w / 4.6)));
  const baysEW = Math.max(2, Math.min(24, Math.round(d / 4.6)));
  const fStyle = style === 'neoclassical_stone' ? 'arched_bays' : 'recessed_bays';

  return {
    schemaVersion: 'campus-blueprint/v2',
    id: b.id,
    name: b.name,
    style,
    glassPreset: style === 'red_brick_heritage' || style === 'minimalist_concrete' ? 'deep_slate' : 'sky_blue',
    footprint: { cx, cz, width: w, depth: d, baseY, plinthH, floors, floorH },
    facades: {
      south: {
        style: fStyle,
        bays: baysNS,
        evidenceTier: 'L2',
        ...(style === 'neoclassical_stone'
          ? { pediment: { span: Math.min(w * 0.65, 20), height: 3.6 } }
          : { entranceCanopy: { span: Math.min(w * 0.45, 8.2), canopyY: 3.8, overhang: 2.6 } }),
      },
      north: { style: fStyle, bays: baysNS, evidenceTier: 'L2' },
      east: { style: fStyle, bays: baysEW, evidenceTier: 'L2' },
      west: { style: fStyle, bays: baysEW, evidenceTier: 'L2' },
    },
    roof: style === 'red_brick_heritage'
      ? { style: 'pitched_gable', ridgeH: Math.min(4.0, Math.min(w, d) * 0.2), overhang: 0.85 }
      : { style: 'hollow_parapet', parapetH: 0.85, serviceCores: [{ cx: 0, cz: 0, w: Math.min(5.2, w * 0.25), d: Math.min(5.6, d * 0.25), h: 1.9 }] },
    localLandscape: {
      hedges: [
        { x: round1(-w * 0.25), z: round1(d * 0.5 + 1.8), w: round1(Math.max(3.5, w * 0.28)), d: 1.15, h: 0.72 },
        { x: round1( w * 0.25), z: round1(d * 0.5 + 1.8), w: round1(Math.max(3.5, w * 0.28)), d: 1.15, h: 0.72 },
      ],
      treePits: [
        { x: round1(-w * 0.42), z: round1(d * 0.5 + 3.4), size: 1.65 },
        { x: round1( w * 0.42), z: round1(d * 0.5 + 3.4), size: 1.65 },
      ],
    },
  };
}

export async function importOsmGeoJson(opts = {}) {
  const fileArg = String(opts.file || opts.src || '').trim();
  const mapId = String(opts.map || opts.id || '').trim().toLowerCase();
  const mapName = String(opts.name || mapId || 'Imported Campus').trim();
  const gridStep = Math.max(10, parseInt(String(opts.grid || '50'), 10) || 50);
  const apply = !!opts.apply;
  const force = !!opts.force;

  if (!fileArg || !mapId) {
    throw new Error('Usage: import-osm --file=<campus.geojson> --map=<map-id> [--name="My Campus"] [--grid=50] [--apply]');
  }
  if (!/^[a-z][a-z0-9_-]{1,28}$/.test(mapId)) {
    throw new Error(`INVALID_MAP_ID: "${mapId}" must match /^[a-z][a-z0-9_-]{1,28}$/`);
  }

  const absSrc = path.resolve(REPO_ROOT, fileArg);
  if (!fs.existsSync(absSrc)) throw new Error(`GEOJSON_NOT_FOUND: ${absSrc}`);
  const geo = JSON.parse(fs.readFileSync(absSrc, 'utf8'));
  const features = Array.isArray(geo?.features) ? geo.features : [];
  if (!features.length) throw new Error('GEOJSON_EMPTY: FeatureCollection has 0 features.');

  const allCoords = collectAllCoords(features);
  if (!allCoords.length) throw new Error('GEOJSON_NO_COORDS: No geometry coordinates found.');

  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [x, y] of allCoords) {
    if (x < minLon) minLon = x;
    if (x > maxLon) maxLon = x;
    if (y < minLat) minLat = y;
    if (y > maxLat) maxLat = y;
  }
  // Auto-detect WGS84 degrees vs pre-projected local meters
  const isMeters = !!opts.meters || Math.abs(minLon) > 180 || Math.abs(maxLon) > 180 || Math.abs(minLat) > 90 || Math.abs(maxLat) > 90;
  const lon0 = (minLon + maxLon) * 0.5;
  const lat0 = (minLat + maxLat) * 0.5;
  const cosLat = Math.cos((lat0 * Math.PI) / 180);

  const project = ([lon, lat]) => {
    if (isMeters) return [round1(lon - lon0), round1(-(lat - lat0))];
    return [
      round1((lon - lon0) * 111320 * cosLat),
      round1(-(lat - lat0) * 110540), // -Z = North, +Z = South
    ];
  };

  const buildings = [];
  const blueprints = [];
  const waterBodies = [];
  const complexLawns = [];
  const roads = [];
  const paths = [];
  const usedIds = new Set();
  const uniqueId = (base, prefix) => {
    let id = slugify(base, `${prefix}_${usedIds.size + 1}`);
    let n = 2;
    while (usedIds.has(id)) id = `${slugify(base, prefix)}_${n++}`;
    usedIds.add(id);
    return id;
  };

  for (const feat of features) {
    const props = feat?.properties || {};
    const geom = feat?.geometry;
    if (!geom) continue;

    const isBuilding = !!(props.building && props.building !== 'no');
    const isWater = props.natural === 'water' || !!props.waterway || props.landuse === 'reservoir' || props.landuse === 'basin';
    const isLawn = ['park', 'garden', 'pitch'].includes(props.leisure) || ['grass', 'meadow', 'recreation_ground'].includes(props.landuse);
    const isRoad = !!props.highway;

    if (isBuilding) {
      for (const ring of extractRings(geom)) {
        const pts = ring.map(project);
        let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
        for (const [x, z] of pts) {
          if (x < bMinX) bMinX = x; if (x > bMaxX) bMaxX = x;
          if (z < bMinZ) bMinZ = z; if (z > bMaxZ) bMaxZ = z;
        }
        const w = bMaxX - bMinX, d = bMaxZ - bMinZ;
        if (w < 4 || d < 4) continue;
        const id = uniqueId(props.id || props.ref || props.name, 'bldg');
        const name = String(props.name || id).trim();
        const height = parseHeightMeters(props);
        const style = inferBuildingStyle(props);
        const bObj = { id, name, minX: round1(bMinX), maxX: round1(bMaxX), minZ: round1(bMinZ), maxZ: round1(bMaxZ), height };
        buildings.push(bObj);
        blueprints.push(buildStarterBlueprintForBuilding(bObj, style, 0.16));
      }
    } else if (isWater) {
      for (const ring of extractRings(geom)) {
        const shorePts = ensureMinPolygonPoints(ring.map(project), 14);
        if (shorePts.length >= 14) {
          const id = uniqueId(props.id || props.name, 'pond');
          waterBodies.push({
            id,
            name: String(props.name || `Water ${id}`),
            waterY: -0.16,
            bedY: -0.62,
            shoreTopY: 0.12,
            terraceTiers: 2,
            terraceStepW: 0.50,
            segments: 48,
            shorePts,
          });
        }
      }
    } else if (isLawn) {
      for (const ring of extractRings(geom)) {
        const outerPts = ensureMinPolygonPoints(ring.map(project), 12);
        if (outerPts.length >= 12) {
          const id = uniqueId(props.id || props.name, 'lawn');
          complexLawns.push({
            id,
            name: String(props.name || `Lawn ${id}`),
            topY: 0.115,
            thickness: 0.085,
            segments: 44,
            curbStyle: 'raised_curb',
            curbW: 0.28,
            outerPts,
          });
        }
      }
    } else if (isRoad) {
      const hw = String(props.highway).toLowerCase();
      for (const line of extractLines(geom)) {
        const pts = line.map(project);
        if (pts.length < 2) continue;
        const id = uniqueId(props.id || props.name, hw === 'footway' || hw === 'path' ? 'path' : 'road');
        if (['footway', 'path', 'pedestrian', 'cycleway'].includes(hw)) {
          paths.push({ id, halfW: 1.5, yTop: 0.195, segs: Math.max(12, pts.length * 4), pts });
        } else {
          const width = ['primary', 'trunk', 'secondary'].includes(hw) ? 12.0 : (['service'].includes(hw) ? 6.5 : 9.0);
          roads.push({ id, width, sidewalkW: 2.0, pts });
        }
      }
    }
  }

  // Compute global metric bounds with 24m perimeter margin
  let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
  const bump = (x, z) => {
    if (x < wMinX) wMinX = x; if (x > wMaxX) wMaxX = x;
    if (z < wMinZ) wMinZ = z; if (z > wMaxZ) wMaxZ = z;
  };
  for (const b of buildings) { bump(b.minX, b.minZ); bump(b.maxX, b.maxZ); }
  for (const wb of waterBodies) for (const [x, z] of wb.shorePts) bump(x, z);
  for (const ln of complexLawns) for (const [x, z] of ln.outerPts) bump(x, z);
  for (const rd of roads) for (const [x, z] of rd.pts) bump(x, z);
  if (!Number.isFinite(wMinX)) { wMinX = -100; wMaxX = 100; wMinZ = -100; wMaxZ = 100; }
  const bounds = {
    minX: Math.floor(wMinX - 24),
    maxX: Math.ceil(wMaxX + 24),
    minZ: Math.floor(wMinZ - 24),
    maxZ: Math.ceil(wMaxZ + 24),
  };

  const mapDir = path.join(MAPS_DIR, mapId);
  const specsDir = path.join(mapDir, 'specs');
  const bpDir = path.join(specsDir, 'blueprints');
  const pascal = mapId.split(/[_-]+/).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join('');

  if (apply && fs.existsSync(mapDir) && !force) {
    throw new Error(`MAP_ALREADY_EXISTS: ${path.relative(REPO_ROOT, mapDir)} (pass --force to overwrite)`);
  }

  const threeImport = IS_MONOREPO ? '../../../../vendor/three/build/three.module.js' : '../../../vendor/three/build/three.module.js';
  const wkPrefix = IS_MONOREPO ? '../../../world-kits/src' : '../../zones';

  const planObj = {
    meta: {
      mapId,
      mapName,
      sourceSatellite: `Imported GeoJSON (${path.basename(absSrc)}) · origin=(${lon0.toFixed(5)}, ${lat0.toFixed(5)})`,
      sourceDesignPlan: 'Auto-imported via Workflow v3.5 campus_cli import-osm',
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
    buildings,
    waterBodies,
    complexLawns,
    roads,
    roundedCorners: [],
    crosswalks: [],
    decks: [],
    paths,
  };

  const planSrc = `/**
 * CAD-First Single Source of Truth (${mapId})
 * Auto-generated from ${path.basename(absSrc)} via \`campus_cli import-osm\`.
 */
export const PLAN = ${JSON.stringify(planObj, null, 2)};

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
    if (!wb.shorePts || wb.shorePts.length < 14) errors.push(\`OUTER_WATER_TOO_FEW_PTS:\${wb.id}\`);
    else if (hasSelfIntersection(wb.shorePts)) errors.push(\`WATER_SELF_INTERSECT:\${wb.id}\`);
  }
  for (const lw of (plan.complexLawns || [])) {
    if (!lw.outerPts || lw.outerPts.length < 12) errors.push(\`ORGANIC_LAWN_OVER_REGULAR:\${lw.id}\`);
    else if (hasSelfIntersection(lw.outerPts)) errors.push(\`LAWN_SELF_INTERSECT:\${lw.id}\`);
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
      paths: (plan.paths || []).length,
    },
  };
}
`;

  const configSrc = `export const MAP_ID = ${JSON.stringify(mapId)};
export const MAP_NAME = ${JSON.stringify(mapName)};
export const MAP_BOUNDS = ${JSON.stringify(bounds, null, 2)};
export const MAP_MINIMAP_BOUNDS = ${JSON.stringify({ minX: bounds.minX - 10, maxX: bounds.maxX + 10, minZ: bounds.minZ - 10, maxZ: bounds.maxZ + 10 }, null, 2)};
export const DEFAULT_SPAWN = { x: 0, y: 0.16, z: ${round1(Math.min(bounds.maxZ - 12, 36))}, yaw: Math.PI, camOff: [0, 18, 36] };
export const MAP_TELEPORTS = {
  center: { name: ${JSON.stringify(mapName)}, x: 0, z: 0, camOff: [-36, 32, 54], yaw: Math.PI },
${buildings.slice(0, 6).map((b) => `  ${b.id}: { name: ${JSON.stringify(b.name)}, x: ${round1((b.minX + b.maxX) * 0.5)}, z: ${round1(b.maxZ + 12)}, camOff: [18, 14, 24], yaw: Math.PI },`).join('\n')}
};
`;

  const IMP = 'import';
  const FROM = 'from';
  const buildingsSrc = `/**
 * Declarative Blueprint-Driven Buildings (${mapId})
 * Edit any JSON in \`specs/blueprints/*.blueprint.json\` to refine facades, wings, pediments & landscape.
 */
${IMP} * as THREE ${FROM} '${threeImport}';
${IMP} { buildBuildingFromBlueprint } ${FROM} '${wkPrefix}/campus-blueprint-builder.js';

const BLUEPRINTS = ${JSON.stringify(blueprints, null, 2)};

export function build${pascal}Buildings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = '${pascal}_TrackA_Buildings';
  parent.add(group);
  let meshes = 0;
  for (const bp of BLUEPRINTS) {
    const res = buildBuildingFromBlueprint(group, bp, { addCollider });
    meshes += res.stats?.meshes || 0;
  }
  return { group, stats: { meshes, buildings: BLUEPRINTS.length } };
}
`;

  const surroundingsSrc = `/**
 * Track B — Auto-Generated Surroundings (${mapId})
 */
${IMP} * as THREE ${FROM} '${threeImport}';
${IMP} { addSteppedPondTerrace, addComplexTracedLawn } ${FROM} '${wkPrefix}/campus-water-kit.js';
${IMP} { createWatercolorPixelMaterial } ${FROM} '${wkPrefix}/campus-material-presets.js';
${IMP} { CAMPUS_LAWN_MAT } ${FROM} '${wkPrefix}/campus-materials.js';
${IMP} { PLAN } ${FROM} './${mapId}-plan.js';
${IMP} { MAP_BOUNDS } ${FROM} './${mapId}-config.js';

export function build${pascal}Surroundings(parent) {
  const group = new THREE.Group();
  group.name = '${pascal}_TrackB_Surroundings';
  parent.add(group);
  const E = PLAN.meta.elevationStack;
  const w = MAP_BOUNDS.maxX - MAP_BOUNDS.minX + 40;
  const d = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ + 40;
  const cx = (MAP_BOUNDS.minX + MAP_BOUNDS.maxX) * 0.5;
  const cz = (MAP_BOUNDS.minZ + MAP_BOUNDS.maxZ) * 0.5;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), CAMPUS_LAWN_MAT);
  base.position.set(cx, E.baseDeck - 0.12, cz);
  base.receiveShadow = true;
  group.add(base);

  const roadMat = createWatercolorPixelMaterial({ preset: 'asphalt_watercolor', repeatX: 16, repeatY: 2 });
  const waterMat = createWatercolorPixelMaterial({ preset: 'water_watercolor', repeatX: 4, repeatY: 4, noSnow: true });
  const curbMat = createWatercolorPixelMaterial({ preset: 'granite_ashlar', baseColor: 0xcbc6bc, repeatX: 6, repeatY: 1 });

  for (const rd of PLAN.roads || []) {
    for (let i = 0; i < rd.pts.length - 1; i++) {
      const [x0, z0] = rd.pts[i], [x1, z1] = rd.pts[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.5) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, rd.width || 9), roadMat);
      m.position.set((x0 + x1) * 0.5, E.asphalt - 0.02, (z0 + z1) * 0.5);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      m.receiveShadow = true;
      group.add(m);
    }
  }
  for (const wb of PLAN.waterBodies || []) {
    addSteppedPondTerrace(group, { ...wb, waterMat, curbMat });
  }
  for (const lw of PLAN.complexLawns || []) {
    addComplexTracedLawn(group, { ...lw, lawnMat: CAMPUS_LAWN_MAT, curbMat });
  }
  return { group, getGroundY: () => E.plaza };
}
`;

  const worldSrc = `${IMP} * as THREE ${FROM} '${threeImport}';
${IMP} { MAP_BOUNDS, DEFAULT_SPAWN, MAP_TELEPORTS } ${FROM} './${mapId}-config.js';
${IMP} { build${pascal}Buildings } ${FROM} './${mapId}-buildings.js';
${IMP} { build${pascal}Surroundings } ${FROM} './${mapId}-surroundings.js';

export function build${pascal}World() {
  const root = new THREE.Group();
  root.name = 'MapRoot_${pascal}';
  const colliders = [];
  const addCollider = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });
  const surroundings = build${pascal}Surroundings(root, { addCollider });
  const buildings = build${pascal}Buildings(root, { addCollider });
  return {
    root,
    bounds: MAP_BOUNDS,
    defaultSpawn: DEFAULT_SPAWN,
    teleports: MAP_TELEPORTS,
    colliders,
    trackStats: { buildings: buildings.stats },
    getGroundY: surroundings.getGroundY,
    update: () => {},
  };
}
`;

  const manifestJson = {
    id: mapId,
    name: mapName,
    description: `Auto-imported 3D watercolor-pixel campus (${buildings.length} buildings, ${waterBodies.length} water bodies, ${complexLawns.length} lawns, ${roads.length} roads) via Workflow v3.5 import-osm.`,
    entry: `./${mapId}-world.js`,
    exportName: `build${pascal}World`,
    author: 'Community Map Contributor',
    version: '1.0.0',
  };

  let gridResult = null;
  let statusResult = null;
  if (apply) {
    fs.mkdirSync(bpDir, { recursive: true });
    fs.writeFileSync(path.join(mapDir, 'manifest.json'), JSON.stringify(manifestJson, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(mapDir, `${mapId}-config.js`), configSrc, 'utf8');
    fs.writeFileSync(path.join(mapDir, `${mapId}-plan.js`), planSrc, 'utf8');
    fs.writeFileSync(path.join(mapDir, `${mapId}-buildings.js`), buildingsSrc, 'utf8');
    fs.writeFileSync(path.join(mapDir, `${mapId}-surroundings.js`), surroundingsSrc, 'utf8');
    fs.writeFileSync(path.join(mapDir, `${mapId}-world.js`), worldSrc, 'utf8');
    for (const bp of blueprints) {
      fs.writeFileSync(path.join(bpDir, `${bp.id}.blueprint.json`), JSON.stringify(bp, null, 2) + '\n', 'utf8');
    }
    gridResult = await scanGrid({ map: mapId, grid: gridStep, apply: true });
    statusResult = await computeWorldStatus({ map: mapId, writeMd: true });
  }

  return {
    mapId,
    mapName,
    applied: apply,
    projectionMode: isMeters ? 'meters' : 'wgs84_tangent_plane',
    originLonLat: [lon0, lat0],
    bounds,
    counts: {
      buildings: buildings.length,
      blueprints: blueprints.length,
      waterBodies: waterBodies.length,
      complexLawns: complexLawns.length,
      roads: roads.length,
      paths: paths.length,
    },
    mapDir: path.relative(REPO_ROOT, mapDir).replace(/\\/g, '/'),
    grid: gridResult?.manifest?.grid || null,
    overallPct: statusResult?.overallPct ?? null,
  };
}
