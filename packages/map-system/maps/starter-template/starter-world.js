/**
 * Thin Dual-Track 3D World Assembler (starter-template)
 *
 * Cleanly combines Track B (surroundings) + Track A (buildings) so teams or AI agents
 * can work on architecture and landscape on parallel tracks with zero merge conflict.
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { MAP_BOUNDS, DEFAULT_SPAWN, MAP_TELEPORTS } from './starter-config.js';
import { buildStarterBuildings } from './starter-buildings.js';
import { buildStarterSurroundings } from './starter-surroundings.js';

export function buildStarterWorld() {
  const root = new THREE.Group();
  root.name = 'MapRoot_Starter';
  const colliders = [];
  const addCollider = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });

  const surroundings = buildStarterSurroundings(root, { addCollider });
  const buildings = buildStarterBuildings(root, { addCollider });

  return {
    root,
    bounds: MAP_BOUNDS,
    defaultSpawn: DEFAULT_SPAWN,
    teleports: MAP_TELEPORTS,
    colliders,
    trackStats: {
      buildings: buildings.stats,
      prefabs: surroundings.prefabStats,
      cozyTrees: surroundings.cozyTrees?.stats,
    },
    cozyTrees: surroundings.cozyTrees,
    getGroundY: surroundings.getGroundY,
    update: () => {},
  };
}
