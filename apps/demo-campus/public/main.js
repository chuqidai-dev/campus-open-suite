/**
 * Campus Open Suite — Full-UI Open-Source Showcase Host (`apps/demo-campus/public/main.js`)
 *
 * Mounts the REAL FF-Flat full UI and connects all modular packages seamlessly:
 *   @campus-suite/contracts          (CampusWorldBridge + ActivityFeedClient)
 *   @campus-suite/art-engine         (PixelShading #768 Glass + PixelPass + GhibliSky + Perf + Occlusion)
 *   @campus-suite/world-kits         (Foliage uniforms + Starter Kits)
 *   @campus-suite/avatar-studio      (PlayerController + 128x128 Q-version avatar + community drop-in outfits)
 *   @campus-suite/map-system         (Pluggable CampusSwitcher + Real Minimap & Full-Screen GTA Map UI)
 *   @campus-suite/activities-system  (3D ActivityPinLayer + Real DAY/WEEK/MONTH Event Drawer)
 *   @campus-suite/community-system   (Real HUD Dock, Profile/3D Wardrobe, Friends, Virtual Community, Chat, Settings, i18n)
 */
import * as THREE from '/vendor/three/build/three.module.js';
import { OrbitControls } from '/vendor/three/examples/jsm/controls/OrbitControls.js';
import { createCampusWorldBridge, createActivityFeedClient } from '/packages/contracts/src/index.js';
import {
  applyCampusPixelShading,
  setPixelShadingMix,
  PIXEL_SHADING_UNIFORMS,
  createCampusGlassEnvBaker,
} from '/packages/art-engine/src/pixel-shading.js';
import { CampusPixelPass } from '/packages/art-engine/src/pixel-pass.js';
import { CampusGhibliSky } from '/packages/art-engine/src/campus-ghibli-sky.js';
import { batchAndFreezeStaticCampus, dedupeCampusMaterials } from '/packages/art-engine/src/campus-perf.js';
import { initCampusBuildingOcclusion } from '/packages/art-engine/src/campus-occlusion.js';
import { syncCampus3to2Uniforms } from '/packages/art-engine/src/campus-uniforms.js';
import { createFirstPersonController } from '/packages/art-engine/src/campus-first-person.js';
import { PlayerController } from '/packages/avatar-studio/src/character.js';
import { discoverCommunityOutfits, listAllOutfits } from '/packages/avatar-studio/src/outfit-registry.js';
import { discoverCampusMaps } from '/packages/map-system/src/map-registry.js';
import { createCampusSwitcher } from '/packages/map-system/src/campus-switcher.js';
import { OVERVIEW_LANDMARKS, REAL_CAMPUS_EVENTS_FALLBACK, STARTER_TELEPORTS } from '/packages/map-system/src/map-schema.js';
import { initCampusMapSystem } from '/packages/map-system/src/campus-map-ui.js';
import { createActivityPinLayer } from '/packages/activities-system/src/activity-pin-layer.js';
import { initCampusGameUI } from '/packages/community-system/client/campus-online-ui.js';
import { installDomObserver, applyDomTranslations } from '/packages/community-system/client/i18n.js';

const TIME_PRESETS = {
  day: {
    bg: 0xe6ece9, fogNear: 340, fogFar: 1100,
    sunColor: 0xfff5e0, sunInt: 2.15, sunPos: [95, 138, 72],
    hemiSky: 0xf4f8ff, hemiGnd: 0x7c7668, hemiInt: 0.96, exp: 1.04,
  },
  sunset: {
    bg: 0xe8ba9e, fogNear: 340, fogFar: 1100,
    sunColor: 0xff9b48, sunInt: 2.22, sunPos: [-135, 52, 74],
    hemiSky: 0xffc8a0, hemiGnd: 0x6e567a, hemiInt: 0.92, exp: 1.00,
  },
  night: {
    bg: 0x162238, fogNear: 260, fogFar: 920,
    sunColor: 0x8eb4e8, sunInt: 0.72, sunPos: [-85, 110, -70],
    hemiSky: 0x4b6896, hemiGnd: 0x1d2638, hemiInt: 0.62, exp: 0.96,
  },
};

const ART_STYLE_LIST = [
  { id: 'watercolor', label: '水彩像素（推荐）' },
  { id: 'pixel', label: '纯像素线条' },
  { id: 'flat', label: '原色扁平' },
];
const PROJECTION_LIST = [
  { id: 'persp', label: '普通透视' },
  { id: 'ortho', label: '平行透视' },
];
const VIEW_MODE_LIST = [
  { id: 'free', label: '3D 自由视角' },
  { id: 'fp', label: '第一人称漫游' },
];

async function boot() {
  installDomObserver();
  applyDomTranslations();

  const params = new URLSearchParams(location.search);
  const initialMap = (params.get('campus') || params.get('map') || 'starter-template').toLowerCase();

  const viewport = document.getElementById('viewport') || document.body;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(TIME_PRESETS.day.bg);
  scene.fog = new THREE.Fog(TIME_PRESETS.day.bg, 340, 1100);

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const perspCamera = new THREE.PerspectiveCamera(36, aspect, 0.25, 1800);
  const orthoHalfH = 42;
  const orthoCamera = new THREE.OrthographicCamera(-orthoHalfH * aspect, orthoHalfH * aspect, orthoHalfH, -orthoHalfH, 0.25, 1800);
  let activeCamera = perspCamera;
  let currentProjection = 'persp';
  let currentViewMode = 'free';
  let currentArtStyle = 'watercolor';
  let currentQuality = 'high';
  let powerSaveMode = false;
  let clickMoveEnabled = false;
  let snowEnabled = false;
  let orthoZoom = 0.85;
  let activeTime = 'day';
  let activeWorld = null;
  let activeCampusId = initialMap;
  let fpCtrl = null;
  let gameUI = null;
  let fittingRoom = null;

  const controls = new OrbitControls(perspCamera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 4.5;
  controls.maxDistance = 420;

  const hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0x7c7668, 0.96);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.15);
  sunLight.position.set(95, 138, 72);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -110;
  sunLight.shadow.camera.right = 110;
  sunLight.shadow.camera.top = 110;
  sunLight.shadow.camera.bottom = -110;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 420;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.camera.layers.enable(7);
  scene.add(sunLight);
  scene.add(sunLight.target);

  const ghibliSky = new CampusGhibliSky(scene);
  const pixelPass = new CampusPixelPass(1, scene, activeCamera);
  pixelPass.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  const glassEnvBaker = createCampusGlassEnvBaker(renderer, scene, { size: 128, near: 1.5, far: 900 });
  let buildingOcclusion = null;

  const getGlassEnvBakeConfig = () => {
    const b = activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -65, maxZ: 82 };
    return {
      key: `${activeCampusId}|${activeTime}|0|spring`,
      timePreset: activeTime,
      center: [(b.minX + b.maxX) * 0.5, 14, (b.minZ + b.maxZ) * 0.5],
      halfExtents: [Math.max(80, (b.maxX - b.minX) * 0.65), 60, Math.max(80, (b.maxZ - b.minZ) * 0.65)],
    };
  };

  // Auto-discover drop-in maps & community outfits before mounting
  await Promise.all([
    discoverCampusMaps('/api/maps'),
    discoverCommunityOutfits('/api/outfits'),
  ]);

  let player = null;
  let campusMap = null;
  const switcher = createCampusSwitcher({
    scene,
    onAfterSwitch: ({ id, world }) => {
      activeCampusId = id;
      activeWorld = world;
      if (world.bounds) {
        pixelPass.campusOutlineRect.set(world.bounds.minX - 25, world.bounds.maxX + 25, world.bounds.minZ - 25, world.bounds.maxZ + 25);
      }
      applyCampusPixelShading(world.root);
      setPixelShadingMix(currentArtStyle !== 'flat', currentArtStyle === 'watercolor');
      dedupeCampusMaterials([world.root]);
      batchAndFreezeStaticCampus({ campusRoot: world.root, extraStaticRoots: [] });
      if (buildingOcclusion?.dispose) buildingOcclusion.dispose();
      buildingOcclusion = initCampusBuildingOcclusion(scene, { campusRoot: world.root });
      if (player) {
        player.bounds = world.bounds || player.bounds;
        player.rebuildColliderGrid?.(world.colliders || []);
        const sp = world.defaultSpawn || { x: 0, y: 0.16, z: 36, yaw: Math.PI };
        player.teleport(sp.x, sp.z, sp.yaw ?? Math.PI);
        player.position.y = getUnifiedGroundY(sp.x, sp.z);
      }
      glassEnvBaker.requestBake(180);
    },
  });
  await switcher.switchTo(initialMap);

  const getUnifiedGroundY = (wx, wz) => (
    typeof activeWorld?.getGroundY === 'function' ? activeWorld.getGroundY(wx, wz) : 0.16
  );

  // Full playable 128x128 Q-version avatar controller (WASD, Shift sprint, actions, outfit studio)
  const sp0 = activeWorld?.defaultSpawn || { x: 0, y: 0.16, z: 36, yaw: Math.PI };
  player = new PlayerController(scene, activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -65, maxZ: 82 }, activeWorld?.colliders || [], {
    getGroundY: getUnifiedGroundY,
  });
  player.teleport(sp0.x, sp0.z, sp0.yaw ?? Math.PI);
  player.position.y = getUnifiedGroundY(sp0.x, sp0.z);

  const keys = Object.create(null);
  const clearMovementKeys = () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    fpCtrl?.clearTransientInputs?.();
  };
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (fpCtrl?.isActive?.() && fpCtrl.handleKeyDown(e)) return;
    keys[e.code] = true;
    if (e.code === 'KeyM' && campusMap) {
      e.preventDefault();
      if (campusMap.isMapOpen()) campusMap.closeBigMap(false);
      else campusMap.openBigMap();
    }
    if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setViewMode(currentViewMode === 'fp' ? 'free' : 'fp', false);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    fpCtrl?.handleKeyUp?.(e);
  });
  window.addEventListener('blur', clearMovementKeys);

  const getCurrentZoneName = (wx, wz) => {
    let best = '中心主广场';
    let bestD = Infinity;
    for (const lm of OVERVIEW_LANDMARKS) {
      const d = Math.hypot(wx - lm.x, wz - lm.z);
      if (d < bestD) { bestD = d; best = lm.name; }
    }
    return best;
  };

  function setTime(presetKey) {
    const k = TIME_PRESETS[presetKey] ? presetKey : 'day';
    activeTime = k;
    const p = TIME_PRESETS[k];
    scene.background.setHex(p.bg);
    scene.fog.color.setHex(p.bg);
    scene.fog.near = p.fogNear;
    scene.fog.far = p.fogFar;
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunInt;
    sunLight.position.set(...p.sunPos);
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGnd);
    hemiLight.intensity = p.hemiInt;
    renderer.toneMappingExposure = p.exp;
    if (PIXEL_SHADING_UNIFORMS?.uTimePreset) {
      PIXEL_SHADING_UNIFORMS.uTimePreset.value = k === 'night' ? 2 : (k === 'sunset' ? 1 : 0);
    }
    if (PIXEL_SHADING_UNIFORMS?.uSunDir) {
      PIXEL_SHADING_UNIFORMS.uSunDir.value.set(...p.sunPos).normalize();
    }
    ghibliSky.setTimePreset?.(k);
    syncCampus3to2Uniforms?.(k);
    if (k !== 'night') glassEnvBaker.requestBake(60);
  }

  function setProjection(mode, zoom = orthoZoom) {
    currentProjection = mode === 'ortho' ? 'ortho' : 'persp';
    // The settings menu passes a silent flag here, not a numerical zoom.
    if (Number.isFinite(zoom) && zoom > 0) orthoZoom = zoom;
    const prevPos = activeCamera.position.clone();
    activeCamera = currentProjection === 'ortho' ? orthoCamera : perspCamera;
    activeCamera.position.copy(prevPos);
    if (activeCamera.isOrthographicCamera) {
      activeCamera.zoom = orthoZoom;
      activeCamera.updateProjectionMatrix();
    }
    controls.object = activeCamera;
    pixelPass.camera = activeCamera;
    fittingRoom?.syncProjection();
    controls.update();
  }

  function exitFirstPersonTo3D(silent = false) {
    if (!fpCtrl || !fpCtrl.isActive()) return false;
    fpCtrl.exit({ silent });
    currentViewMode = 'free';
    controls.enabled = true;
    activeCamera = currentProjection === 'ortho' ? orthoCamera : perspCamera;
    controls.object = activeCamera;
    pixelPass.camera = activeCamera;
    const p = player.position;
    controls.target.set(p.x, p.y + 1.2, p.z);
    activeCamera.position.set(p.x - 32, p.y + 24, p.z + 40);
    controls.update();
    gameUI?.syncViewModeSetting?.('free');
    return true;
  }

  function setViewMode(mode, silent = false) {
    const wantFp = mode === 'fp' || mode === 'first_person';
    if (fittingRoom && silent && !wantFp && currentViewMode === 'free') return;
    if (wantFp) {
      if (!fpCtrl) return;
      currentViewMode = 'fp';
      controls.enabled = false;
      fpCtrl.enter({ silent, prevProjection: currentProjection, prevViewMode: 'free' });
      activeCamera = fpCtrl.camera;
      pixelPass.camera = activeCamera;
      gameUI?.syncViewModeSetting?.('fp');
      return;
    }
    if (fpCtrl?.isActive?.()) {
      exitFirstPersonTo3D(silent);
      return;
    }
    currentViewMode = 'free';
    controls.enabled = true;
    activeCamera = currentProjection === 'ortho' ? orthoCamera : perspCamera;
    controls.object = activeCamera;
    pixelPass.camera = activeCamera;
    const p = player.position;
    activeCamera.position.set(p.x - 32, p.y + 24, p.z + 40);
    controls.target.set(p.x, p.y + 1.2, p.z);
    controls.update();
    gameUI?.syncViewModeSetting?.('free');
  }

  function setArtStyle(style) {
    currentArtStyle = style || 'watercolor';
    setPixelShadingMix(currentArtStyle !== 'flat', currentArtStyle === 'watercolor');
  }

  // Zero-coupling @campus-suite/contracts bridge
  const bridge = createCampusWorldBridge({
    getActiveCampus: () => ({ id: activeCampusId, name: activeCampusId, bounds: activeWorld?.bounds }),
    switchCampus: async (id) => {
      if (fpCtrl?.isActive?.()) exitFirstPersonTo3D(true);
      const res = await switcher.switchTo(id);
      syncMapSegButtons();
      return res;
    },
    teleportTo: ({ x = 0, y = 0.2, z = 0, camOff = [-34, 26, 44] } = {}) => {
      const gy = getUnifiedGroundY(x, z);
      player.teleport(x, z, player.facingYaw);
      player.position.y = gy;
      if (fpCtrl?.isActive?.()) {
        fpCtrl.update(0.016);
      } else {
        controls.target.set(x, gy + 1.2, z);
        activeCamera.position.set(x + camOff[0], gy + camOff[1], z + camOff[2]);
        controls.update();
      }
    },
    listPOIs: () => OVERVIEW_LANDMARKS,
    getPlayerState: () => ({
      x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.facingYaw,
    }),
  });
  window.__campusBridge = bridge;

  // Populate dynamic drop-in map selector inside real #map topbar
  function syncMapSegButtons() {
    const seg = document.getElementById('map-campus-seg');
    if (!seg) return;
    const maps = switcher.listMaps();
    seg.innerHTML = maps.map((m) => `
      <button type="button" class="map-campus-btn ${m.id === activeCampusId ? 'active' : ''}" data-campus="${m.id}" role="tab" aria-selected="${m.id === activeCampusId}">
        ${m.name}${m.source === 'dropin' ? ' ★' : ''}
      </button>`).join('');
    seg.querySelectorAll('button[data-campus]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.campus;
        if (!targetId || targetId === activeCampusId) return;
        await bridge.switchCampus(targetId);
      });
    });
  }
  syncMapSegButtons();

  // Mount REAL FF-Flat Full UI (HUD dock, Profile/3D Wardrobe, Friends, Virtual Community, Settings, Chat, Actions)
  gameUI = initCampusGameUI({
    scene,
    player,
    getCamera: () => activeCamera,
    getGroundY: getUnifiedGroundY,
    getArtStyle: () => currentArtStyle,
    setArtStyle,
    getProjection: () => currentProjection,
    setProjection,
    projectionList: PROJECTION_LIST,
    getViewMode: () => currentViewMode,
    setViewMode,
    viewModeList: VIEW_MODE_LIST,
    getTimePreset: () => activeTime,
    setTimePreset: setTime,
    getQuality: () => currentQuality,
    setQuality: (q) => { currentQuality = q || 'high'; },
    getPowerSave: () => powerSaveMode,
    setPowerSave: (v) => { powerSaveMode = !!v; },
    getClickMove: () => clickMoveEnabled,
    setClickMove: (v) => { clickMoveEnabled = !!v; },
    getSnowEnabled: () => snowEnabled,
    setSnowEnabled: (v) => { snowEnabled = !!v; },
    getFollowPlayer: () => true,
    setFollowPlayer: () => {},
    artStyleList: ART_STYLE_LIST,
    clearMovementKeys,
    capturePlayerState: () => ({
      x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.facingYaw,
      projection: currentProjection, viewMode: currentViewMode,
    }),
    restorePlayerState: (st) => {
      if (!st) return;
      if (st.projection) setProjection(st.projection, st.orthoZoom || orthoZoom);
      if (Number.isFinite(st.x) && Number.isFinite(st.z)) {
        player.teleport(st.x, st.z, Number.isFinite(st.yaw) ? st.yaw : player.facingYaw);
        player.position.y = getUnifiedGroundY(st.x, st.z);
      }
    },
    isTeleporting: () => false,
    getZoneName: getCurrentZoneName,
    getActiveCampus: () => activeCampusId,
    switchCampus: (cid) => bridge.switchCampus(cid),
    teleportToCoords: (wx, wz) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
      if (campusMap?.isMapOpen?.()) campusMap.closeBigMap(false);
      bridge.teleportTo({ x: wx, y: 0.2, z: wz });
      return true;
    },
  });

  // Mount REAL Minimap & Full-Screen GTA Campus Map + DAY/WEEK/MONTH Events UI
  campusMap = initCampusMapSystem({
    campus: activeWorld,
    getCampus: () => activeWorld,
    player,
    gameUI,
    CAMPUS_TELEPORTS: STARTER_TELEPORTS,
    getUnifiedGroundY,
    getCurrentZoneName,
    clearMovementKeys,
    captureCameraViewSnapshot: () => ({ pos: activeCamera.position.clone(), target: controls.target.clone() }),
    getControls: () => controls,
    getTpBeamEffect: () => null,
    getActiveCampus: () => activeCampusId,
    onSwitchCampus: (cid) => bridge.switchCampus(cid),
  });

  document.getElementById('campus-pc-btn-map')?.addEventListener('click', () => {
    if (campusMap?.isMapOpen?.()) campusMap.closeBigMap(false);
    else campusMap?.openBigMap?.();
  });

  // Mount @campus-suite/activities-system 3D ActivityPinLayer through bridge
  const pinLayer = createActivityPinLayer({ scene, bridge, elevationY: 16 });
  const feedClient = createActivityFeedClient({ baseUrl: '/api/events', fallbackEvents: REAL_CAMPUS_EVENTS_FALLBACK });
  const events = await feedClient.listEvents({ campusId: activeCampusId });
  pinLayer.syncEvents(events);

  // Mount First-Person Roaming Controller (3D / First-Person toggle, Pointer Lock + drag fallback, Alt ±135° free-look, gait bob)
  fpCtrl = createFirstPersonController({
    domElement: renderer.domElement,
    player,
    getAspect: () => window.innerWidth / Math.max(1, window.innerHeight),
    isInInterior: () => player.position.x > 1100,
    isUiBlocked: () => !!(gameUI?.isUIOpen?.() || campusMap?.isMapOpen?.()),
    isMapOpen: () => !!campusMap?.isMapOpen?.(),
    isPhotoMode: () => !!gameUI?.isPhotoMode?.(),
    isTouchDevice: () => ('ontouchstart' in window) || (navigator.maxTouchPoints > 0),
    onShowBanner: (msg, ms) => gameUI?.showBanner?.(msg, ms),
    onSetPhotoMode: (on) => gameUI?.setPhotoMode?.(on),
    onStateChange: () => gameUI?.syncCamPillsUI?.(),
    onExitToRegular: () => exitFirstPersonTo3D(false),
    onSwitchTo3D: () => setViewMode('free', false),
  });
  const _origSetOutfit = player.setOutfit?.bind(player);
  if (_origSetOutfit) {
    player.setOutfit = (...args) => {
      const r = _origSetOutfit(...args);
      if (fpCtrl?.isActive?.()) fpCtrl.syncBodyAfterOutfit();
      return r;
    };
  }
  window.__campusFP = {
    isActive: () => fpCtrl.isActive(),
    getDebugState: () => fpCtrl.getDebugState(),
    enter: (opts) => setViewMode('fp', !!opts?.silent),
    exit: () => exitFirstPersonTo3D(false),
    setYawPitch: (yaw, pitchDeg) => fpCtrl.setYawPitch(yaw, pitchDeg),
    setFov: (deg) => fpCtrl.setFov(deg),
    setBobEnabled: (on) => fpCtrl.setBobEnabled(on),
  };

  setTime('day');
  bridge.teleportTo({ x: 0, y: 0.2, z: 24, camOff: [-58, 42, 68] });
  // Opt-in, local-only fitting room. Keep the normal demo and saved clothes untouched.
  if (params.has('mascot')) {
    const { mountFittingRoom } = await import('./mascots/fitting.js');
    fittingRoom = mountFittingRoom({
      player, controls, fpCtrl, leaveFirstPerson: exitFirstPersonTo3D, initial: params.get('mascot'),
    });
  }

  // Expose standard hooks for Workflow v5.0 gates & visual verification
  window.__campusMap = campusMap;
  window.__gameUI = gameUI;
  window.__campusPersist = {
    restore(st = {}) {
      if (fpCtrl?.isActive?.()) exitFirstPersonTo3D(true);
      if (st.projection) setProjection(st.projection, st.orthoZoom || 0.85);
      const x = Number.isFinite(st.x) ? st.x : 0;
      const y = Number.isFinite(st.y) ? st.y : 0.2;
      const z = Number.isFinite(st.z) ? st.z : 0;
      const off = Array.isArray(st.camOff) && st.camOff.length === 3 ? st.camOff : [-45, 36, 55];
      player.teleport(x, z, Number.isFinite(st.yaw) ? st.yaw : player.facingYaw);
      player.position.y = getUnifiedGroundY(x, z);
      controls.target.set(x, y + 1.0, z);
      activeCamera.position.set(x + off[0], y + off[1], z + off[2]);
      activeCamera.lookAt(controls.target);
      controls.update();
    },
  };
  window.__pixelDebug = {
    scene,
    renderer,
    camera: activeCamera,
    getActiveCamera: () => activeCamera,
    controls,
    fpCtrl,
    player,
    world: activeWorld,
    pixelPass,
    ghibliSky,
    bridge,
    campusMap,
    gameUI,
    outfits: () => listAllOutfits(),
    setTime,
    setProjection,
    setViewMode,
    getCampus: () => activeCampusId,
  };

  window.addEventListener('resize', () => {
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    perspCamera.aspect = a;
    perspCamera.updateProjectionMatrix();
    orthoCamera.left = -orthoHalfH * a;
    orthoCamera.right = orthoHalfH * a;
    orthoCamera.updateProjectionMatrix();
    fpCtrl?.handleResize?.(a);
    renderer.setSize(window.innerWidth, window.innerHeight);
    pixelPass.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  });

  if (typeof window.__campusNotifyBootReady === 'function') window.__campusNotifyBootReady();

  let frameNo = 0;
  let lastT = performance.now();
  const sunDir = new THREE.Vector3();
  const camFwd = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const moveVec = new THREE.Vector3();

  function animate(now) {
    requestAnimationFrame(animate);
    frameNo++;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
    lastT = now;

    // Smooth WASD player roaming (supports both 3D Orbit and First-Person body-aligned walking)
    const fpActive = !!fpCtrl?.isActive?.();
    const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const side = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const moving = !!(fwd || side) && !campusMap?.isMapOpen?.() && !gameUI?.isUIOpen?.();
    if (moving) {
      if (fpActive) {
        const fy = fpCtrl.getYaw();
        camFwd.set(Math.sin(fy), 0, Math.cos(fy));
        camRight.set(-Math.cos(fy), 0, Math.sin(fy));
      } else {
        activeCamera.getWorldDirection(camFwd);
        camFwd.y = 0;
        if (camFwd.lengthSq() > 1e-4) camFwd.normalize();
        camRight.set(-camFwd.z, 0, camFwd.x);
      }
      moveVec.set(0, 0, 0).addScaledVector(camFwd, fwd).addScaledVector(camRight, side);
      if (moveVec.lengthSq() > 1e-4) {
        moveVec.normalize();
        const spd = (keys.ShiftLeft || keys.ShiftRight) ? 11.5 : 6.2;
        const px0 = player.position.x, pz0 = player.position.z;
        player.position.x = Math.max(-90, Math.min(90, player.position.x + moveVec.x * spd * dt));
        player.position.z = Math.max(-60, Math.min(78, player.position.z + moveVec.z * spd * dt));
        player.position.y = getUnifiedGroundY(player.position.x, player.position.z);
        player.facingYaw = fpActive ? fpCtrl.getYaw() : Math.atan2(moveVec.x, moveVec.z);
        player.walkPhase = (player.walkPhase || 0) + dt * (spd > 8 ? 11.5 : 8.0);
        if (player.root) player.root.position.copy(player.position);
        if (player.human) player.human.rotation.y = player.facingYaw;
        if (!fpActive) {
          const dx = player.position.x - px0, dz = player.position.z - pz0;
          controls.target.x += dx; controls.target.z += dz;
          activeCamera.position.x += dx; activeCamera.position.z += dz;
        }
      }
    }

    fittingRoom?.update(dt, moving, !!(keys.ShiftLeft || keys.ShiftRight),
      campusMap?.isMapOpen?.() || gameUI?.isUIOpen?.());
    if (fpActive) {
      fpCtrl.update(dt);
      activeCamera = fpCtrl.camera;
    } else {
      controls.update();
    }
    window.__pixelDebug.camera = activeCamera;
    pixelPass.camera = activeCamera;
    activeCamera.updateMatrixWorld();
    sunDir.copy(sunLight.position).normalize();
    ghibliSky.update(activeCamera, now * 0.001, { sunDir, fogColor: scene.fog.color });
    pinLayer.update(now * 0.001);
    activeWorld?.update?.(dt, now * 0.001);
    if (frameNo % 4 === 1) campusMap?.drawMinimapRadar?.();
    if (campusMap?.isMapOpen?.()) campusMap?.drawExpandedBigMap?.();
    if (frameNo >= 2) glassEnvBaker.consumePending(getGlassEnvBakeConfig);
    if (buildingOcclusion && !fpActive && !window.__disableBuildingOcclusion) {
      buildingOcclusion.update(player.position, activeCamera, false);
    }
    pixelPass.render(renderer, activeCamera);
  }
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('DEMO_CAMPUS_BOOT_ERR:', err?.stack || err);
});
