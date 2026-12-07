/**
 * @campus-suite/activities-system — 3D ActivityPinLayer
 *
 * Mounts lightweight floating 3D event beacons above campus POI buildings through
 * `CampusWorldBridge` with zero intrusion into map geometry source files.
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

const CAT_COLORS = {
  lecture: 0x38bdf8,
  club: 0xf472b6,
  exhibition: 0xa78bfa,
  sports: 0xfbbf24,
  notice: 0x34d399,
};

export function createActivityPinLayer({ scene, bridge, elevationY = 18 } = {}) {
  const layerGroup = new THREE.Group();
  layerGroup.name = 'Activities_3D_PinLayer';
  layerGroup.userData.noBuildingFade = true;
  if (scene) scene.add(layerGroup);

  const pins = new Map();

  function addEventPin(ev) {
    if (!ev || !ev.id) return null;
    if (pins.has(ev.id)) removeEventPin(ev.id);

    const color = CAT_COLORS[ev.category] || 0x52c8f2;
    const holder = new THREE.Group();
    holder.name = `ActivityPin_${ev.id}`;
    holder.position.set(ev.x || 0, ev.y ?? elevationY, ev.z || 0);

    const gemMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.1,
    });
    gemMat.userData = { _disposableCampusMat: true, noPixelShade: true };
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), gemMat);
    gem.position.y = 1.6;
    holder.add(gem);

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ringMat.userData = { _disposableCampusMat: true, noPixelShade: true };
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.85, 24), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.2;
    holder.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    beamMat.userData = { _disposableCampusMat: true, noPixelShade: true };
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.72, 10, 12, 1, true), beamMat);
    beam.position.y = -4.5;
    holder.add(beam);

    layerGroup.add(holder);
    const unmountBridge = bridge
      ? bridge.mountOverlayPin({ id: ev.id, campusId: ev.campusId, x: ev.x || 0, y: elevationY, z: ev.z || 0, label: ev.title })
      : null;

    const record = { ev, holder, gem, ring, baseY: ev.y ?? elevationY, unmountBridge };
    pins.set(ev.id, record);
    return record;
  }

  function removeEventPin(id) {
    const rec = pins.get(id);
    if (!rec) return;
    layerGroup.remove(rec.holder);
    rec.holder.traverse((o) => {
      if (o.geometry) try { o.geometry.dispose(); } catch {}
      if (o.material) try { o.material.dispose(); } catch {}
    });
    try { if (typeof rec.unmountBridge === 'function') rec.unmountBridge(); } catch {}
    pins.delete(id);
  }

  function syncEvents(events = []) {
    const keep = new Set(events.map((e) => e.id));
    for (const id of [...pins.keys()]) {
      if (!keep.has(id)) removeEventPin(id);
    }
    for (const ev of events) addEventPin(ev);
  }

  function update(elapsedSec = 0) {
    let idx = 0;
    for (const rec of pins.values()) {
      const phase = elapsedSec * 2.1 + idx * 0.9;
      rec.gem.rotation.y = phase * 0.8;
      rec.gem.position.y = 1.6 + Math.sin(phase) * 0.45;
      const pulse = 1.0 + Math.sin(phase) * 0.14;
      rec.ring.scale.set(pulse, pulse, 1);
      idx++;
    }
  }

  function dispose() {
    for (const id of [...pins.keys()]) removeEventPin(id);
    if (layerGroup.parent) layerGroup.parent.remove(layerGroup);
  }

  return { group: layerGroup, addEventPin, removeEventPin, syncEvents, update, dispose };
}
