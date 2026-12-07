/**
 * @campus-suite/contracts — CommunityPluginHook
 *
 * Clean lifecycle contract for mounting Virtual Community / Club Hall / Forum / Minigame plugins
 * onto the main 3D campus host without circular dependencies.
 */
export function defineCommunityPlugin(spec) {
  if (!spec || !spec.id) throw new Error('defineCommunityPlugin requires spec.id');
  return Object.freeze({
    id: String(spec.id),
    name: String(spec.name || spec.id),
    version: String(spec.version || '1.0.0'),
    mountUI: typeof spec.mountUI === 'function' ? spec.mountUI : () => () => {},
    registerWorldLoader: typeof spec.registerWorldLoader === 'function' ? spec.registerWorldLoader : () => {},
  });
}

export function createPluginHost({ bridge, auth, mapRegistry } = {}) {
  const mounted = new Map();
  return {
    register(plugin, container = null) {
      if (!plugin || !plugin.id) throw new Error('Plugin requires an id');
      if (mounted.has(plugin.id)) return mounted.get(plugin.id);
      if (mapRegistry) plugin.registerWorldLoader(mapRegistry);
      const cleanup = plugin.mountUI(container, bridge, auth);
      const handle = {
        id: plugin.id,
        dispose: () => {
          mounted.delete(plugin.id);
          try { if (typeof cleanup === 'function') cleanup(); } catch {}
        },
      };
      mounted.set(plugin.id, handle);
      return handle;
    },
    list() {
      return [...mounted.keys()];
    },
    disposeAll() {
      for (const h of [...mounted.values()]) h.dispose();
    },
  };
}
