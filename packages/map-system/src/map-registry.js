/**
 * @campus-suite/map-system — Pluggable Multi-Map Registry
 *
 * Registers open-source campus maps dynamically (ships with `starter-template`).
 * Custom school/park Map Packs register themselves via `registerCampusMap(...)` with zero core edits.
 */
import { MAP_BOUNDS as STARTER_BOUNDS, DEFAULT_SPAWN as STARTER_DEFAULT_SPAWN, MAP_TELEPORTS as STARTER_TELEPORTS } from '../maps/starter-template/starter-config.js';
import { buildStarterWorld } from '../maps/starter-template/starter-world.js';
import { OVERVIEW_LANDMARKS, CATEGORY_POIS, MAP_ROAD_LABELS } from './map-schema.js';

const REGISTRY = new Map();

export function registerCampusMap(entry) {
  if (!entry || !entry.id) throw new Error('registerCampusMap requires entry.id');
  REGISTRY.set(String(entry.id).toLowerCase(), entry);
  return entry;
}

export function getCampusMapEntry(id) {
  return REGISTRY.get(String(id || 'starter-template').toLowerCase()) || REGISTRY.get('starter-template');
}

export function listCampusMaps() {
  return [...REGISTRY.values()];
}

/**
 * Auto-discover drop-in maps served by `/api/maps` (`packages/map-system/maps/<id>/manifest.json`).
 * Contributors only drop a new folder with `manifest.json` + entry JS — zero edits to core files!
 */
export async function discoverCampusMaps(apiUrl = '/api/maps') {
  try {
    const res = await fetch(apiUrl, { cache: 'no-store' });
    if (!res.ok) return listCampusMaps();
    const data = await res.json();
    const list = Array.isArray(data?.maps) ? data.maps : [];
    for (const m of list) {
      if (!m || !m.id || !m.moduleUrl) continue;
      const key = String(m.id).toLowerCase();
      if (REGISTRY.has(key)) {
        // Refresh metadata for built-in starter-template without breaking its sync loader
        const cur = REGISTRY.get(key);
        cur.name = m.name || cur.name;
        cur.description = m.description || cur.description || '';
        cur.author = m.author || cur.author || 'Community';
        cur.version = m.version || cur.version || '1.0.0';
        continue;
      }
      registerCampusMap({
        id: key,
        name: m.name || m.id,
        description: m.description || '',
        author: m.author || 'Community',
        version: m.version || '1.0.0',
        source: 'dropin',
        loadWorld: async () => {
          const mod = await import(m.moduleUrl);
          const fn = mod[m.exportName || 'buildWorld'] || mod.buildWorld || mod.default;
          if (typeof fn !== 'function') {
            throw new Error(`DROPIN_MAP_EXPORT_MISSING: "${m.id}" missing export "${m.exportName || 'buildWorld'}"`);
          }
          return await fn();
        },
      });
    }
  } catch {
    // Graceful fallback when running offline / static-only without /api/maps
  }
  return listCampusMaps();
}

registerCampusMap({
  id: 'starter-template',
  name: 'Open Starter Campus',
  bounds: STARTER_BOUNDS,
  defaultSpawn: STARTER_DEFAULT_SPAWN,
  teleports: STARTER_TELEPORTS,
  landmarks: OVERVIEW_LANDMARKS,
  categoryPois: CATEGORY_POIS,
  roadLabels: MAP_ROAD_LABELS,
  loadWorld: async () => buildStarterWorld(),
});

// Clean neutral compatibility aliases for legacy multi-campus UI hooks (point to starter-template until custom Map Packs are mounted)
const _W = STARTER_BOUNDS.maxX - STARTER_BOUNDS.minX;
const _D = STARTER_BOUNDS.maxZ - STARTER_BOUNDS.minZ;
export const SHAHE_MAP_PARCEL_BOUNDS = STARTER_BOUNDS;
export const SHAHE_MAP_PARCEL_W = _W;
export const SHAHE_MAP_PARCEL_D = _D;
export const SHAHE_TELEPORTS = STARTER_TELEPORTS;
export const SHAHE_OVERVIEW_LANDMARKS = OVERVIEW_LANDMARKS;
export const SHAHE_CATEGORY_POIS = CATEGORY_POIS;
export const SHAHE_ROAD_LABELS = MAP_ROAD_LABELS;

export const HANGZHOU_MAP_PARCEL_BOUNDS = STARTER_BOUNDS;
export const HANGZHOU_MAP_PARCEL_W = _W;
export const HANGZHOU_MAP_PARCEL_D = _D;
export const HANGZHOU_TELEPORTS = STARTER_TELEPORTS;
export const HANGZHOU_OVERVIEW_LANDMARKS = OVERVIEW_LANDMARKS;
export const HANGZHOU_CATEGORY_POIS = CATEGORY_POIS;
export const HANGZHOU_ROAD_LABELS = MAP_ROAD_LABELS;

export const BAIMAHU_QUAD_YAW = 0;
export const BAIMAHU_MAP_PARCEL_BOUNDS = STARTER_BOUNDS;
export const BAIMAHU_MAP_PARCEL_W = _W;
export const BAIMAHU_MAP_PARCEL_D = _D;
export const BAIMAHU_TELEPORTS = STARTER_TELEPORTS;
export const BAIMAHU_OVERVIEW_LANDMARKS = OVERVIEW_LANDMARKS;
export const BAIMAHU_CATEGORY_POIS = CATEGORY_POIS;
export const BAIMAHU_ROAD_LABELS = MAP_ROAD_LABELS;
