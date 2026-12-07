/**
 * @campus-suite/map-system — Zero-Leak Multi-Campus Switcher
 *
 * Dynamically loads any registered Map Pack (`starter-template` or custom `maps/<id>/`)
 * and performs complete Three.js geometry/material/texture GPU disposal on switch.
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { getCampusMapEntry, listCampusMaps } from './map-registry.js';

export function disposeCampusSubtree(root) {
  if (!root) return;
  const mats = new Set();
  const texs = new Set();
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      try { obj.geometry.dispose(); } catch {}
    }
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!m || !m.userData?._disposableCampusMat) continue;
        mats.add(m);
        for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap']) {
          if (m[k] && m[k].isTexture) texs.add(m[k]);
        }
      }
    }
  });
  for (const t of texs) { try { t.dispose(); } catch {} }
  for (const m of mats) { try { m.dispose(); } catch {} }
}

export function createCampusSwitcher({ scene, onBeforeSwitch, onAfterSwitch } = {}) {
  let activeId = null;
  let activeWorld = null;

  return {
    getActiveId: () => activeId,
    getActiveWorld: () => activeWorld,
    listMaps: () => listCampusMaps(),
    async switchTo(mapId) {
      const entry = getCampusMapEntry(mapId);
      if (!entry) throw new Error(`UNKNOWN_CAMPUS_MAP: ${mapId}`);
      if (typeof onBeforeSwitch === 'function') onBeforeSwitch({ from: activeId, to: entry.id });

      if (activeWorld?.root && scene) {
        scene.remove(activeWorld.root);
        disposeCampusSubtree(activeWorld.root);
      }
      const nextWorld = await entry.loadWorld();
      if (nextWorld?.root && scene) {
        scene.add(nextWorld.root);
      }
      activeId = entry.id;
      activeWorld = nextWorld;
      if (typeof onAfterSwitch === 'function') onAfterSwitch({ id: entry.id, entry, world: nextWorld });
      return { id: entry.id, entry, world: nextWorld };
    },
  };
}

export { THREE };
