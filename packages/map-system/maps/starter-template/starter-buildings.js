/**
 * Track A — Declarative Blueprint Buildings Module (starter-template · Workflow v4.0)
 *
 * Replaces hand-coded procedural wall/window/roof assembly with deterministic
 * `campus-blueprint/v2` JSON blueprints compiled via `buildBuildingFromBlueprint`:
 *   - 6 explicit subblocks (`Sub_Facade_South/North/East/West`, `Sub_Roof`, `Sub_LocalLandscape`)
 *   - `#768` zero-flicker physical architectural glass (`_isWindowGlass: true`)
 *   - Zero-shadow trimmed perimeter hedges (`CAMPUS_HEDGE_MAT`, `receiveShadow = false`)
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { buildBuildingFromBlueprint } from '../../../world-kits/src/campus-blueprint-builder.js';
import { STARTER_BLUEPRINTS } from './starter-blueprints.js';

export function buildStarterBuildings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'Starter_TrackA_Buildings';
  parent.add(group);

  let totalMeshes = 0;
  const audits = [];

  for (const bp of STARTER_BLUEPRINTS) {
    const built = buildBuildingFromBlueprint(group, bp, { addCollider });
    totalMeshes += built.stats?.meshes || 0;
    audits.push({ id: bp.id, stats: built.stats, validation: built.validation });
  }

  return {
    group,
    stats: {
      meshes: totalMeshes,
      buildings: STARTER_BLUEPRINTS.length,
    },
    audit: audits,
  };
}
