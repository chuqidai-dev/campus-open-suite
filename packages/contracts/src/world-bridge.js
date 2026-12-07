/**
 * @campus-suite/contracts — CampusWorldBridge
 *
 * Zero-coupling runtime bridge provided by the 3D engine host so external
 * Map/Activity layers and Virtual Community plugins can teleport players,
 * query POIs, switch maps, and mount 3D overlay pins without importing internal engine files.
 */
export function createCampusWorldBridge(host = {}) {
  const listeners = new Map();
  const activePins = new Map();

  const on = (event, handler) => {
    if (typeof handler !== 'function') return () => {};
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => {
      const set = listeners.get(event);
      if (set) set.delete(handler);
    };
  };

  const emit = (event, payload) => {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.error(`[CampusWorldBridge:${event}]`, err); }
    }
  };

  const bridge = {
    getActiveCampus() {
      return typeof host.getActiveCampus === 'function'
        ? host.getActiveCampus()
        : { id: 'starter-template', name: 'Starter Open Campus', bounds: { minX: -90, maxX: 90, minZ: -90, maxZ: 90 } };
    },
    async switchCampus(campusId) {
      if (typeof host.switchCampus === 'function') {
        const res = await host.switchCampus(campusId);
        emit('campusChanged', this.getActiveCampus());
        return res;
      }
      emit('campusChanged', { id: campusId });
      return null;
    },
    teleportTo(target) {
      if (typeof host.teleportTo === 'function') {
        host.teleportTo(target);
      }
      emit('playerTeleported', target);
    },
    listPOIs(campusId) {
      return typeof host.listPOIs === 'function' ? host.listPOIs(campusId) : [];
    },
    mountOverlayPin(pin) {
      if (!pin || !pin.id) throw new Error('CampusWorldBridge.mountOverlayPin requires pin.id');
      let unmountHost = null;
      if (typeof host.mountOverlayPin === 'function') {
        unmountHost = host.mountOverlayPin(pin);
      }
      const dispose = () => {
        activePins.delete(pin.id);
        try { if (typeof unmountHost === 'function') unmountHost(); } catch {}
        emit('pinUnmounted', { id: pin.id });
      };
      activePins.set(pin.id, { pin, dispose });
      emit('pinMounted', pin);
      return dispose;
    },
    listOverlayPins() {
      return [...activePins.values()].map((e) => e.pin);
    },
    getPlayerState() {
      return typeof host.getPlayerState === 'function'
        ? host.getPlayerState()
        : { x: 0, y: 0, z: 0, yaw: 0, outfit: null };
    },
    on,
    emit,
  };

  return bridge;
}
