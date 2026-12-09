/**
 * Open-Source Starter Campus Configuration (starter-template)
 *
 * Custom Map Layer (`demo3d/maps/<id>/`):
 *   - Defines metric world bounds, default spawn, and camera teleport presets.
 *   - `campus_cli init-map` automatically renames identifiers when scaffolding your own map.
 */

export const MAP_ID = 'starter-template';
export const MAP_NAME = 'Open Watercolor Campus';

export const MAP_BOUNDS = {
  minX: -95,
  maxX: 95,
  minZ: -65,
  maxZ: 82,
};

export const MAP_MINIMAP_BOUNDS = {
  minX: -105,
  maxX: 105,
  minZ: -75,
  maxZ: 92,
};

export const DEFAULT_SPAWN = {
  x: 0,
  y: 0.04,
  z: 44.5,
  yaw: Math.PI,
  camOff: [0, 14, 28],
};

export const MAP_TELEPORTS = {
  mainPlaza:  { name: 'Main Plaza',       x: 0,    z: 36,  camOff: [-28, 26, 44],  yaw: Math.PI },
  mainHall:   { name: 'Academic Library', x: 0,    z: 6,   camOff: [26, 18, 30],   yaw: Math.PI },
  pondPark:   { name: 'Lakeside Pond',    x: -24,  z: 22,  camOff: [-22, 16, 26],  yaw: 0.8 },
  eastGarden: { name: 'Curved Garden',    x: 34,   z: 22,  camOff: [24, 18, 26],   yaw: -0.6 },
  sports:     { name: 'Basketball Court', x: -46,  z: -22, camOff: [-22, 20, 26],  yaw: 0.4 },
};
