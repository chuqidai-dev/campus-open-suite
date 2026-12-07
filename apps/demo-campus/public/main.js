/**
 * Campus Open Suite — Clean Modular Showcase App (`apps/demo-campus/public/main.js`)
 *
 * Demonstrates zero-coupling assembly across packages:
 *   @campus-suite/contracts          (CampusWorldBridge + ActivityFeedClient)
 *   @campus-suite/art-engine         (PixelShading #768 Glass + PixelPass + GhibliSky + Perf + Occlusion)
 *   @campus-suite/world-kits         (Foliage uniforms + Starter Kits)
 *   @campus-suite/avatar-studio      (128x128 Q-version voxel avatar + 13 outfits x 30 colors)
 *   @campus-suite/map-system         (Pluggable CampusSwitcher + starter-template + POI schema)
 *   @campus-suite/activities-system  (3D ActivityPinLayer mounted via CampusWorldBridge)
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
import { syncCampus3to2Uniforms } from '/packages/world-kits/src/campus-foliage-3to2.js';
import {
  CAMPUS_COLOR_PALETTE,
  createPixelHuman3D,
  applyPixelHumanOutfit,
  resetNeutralPose,
} from '/packages/avatar-studio/src/character.js';
import {
  discoverCommunityOutfits,
  listAllOutfits,
  buildAnyOutfit,
} from '/packages/avatar-studio/src/outfit-registry.js';
import { discoverCampusMaps } from '/packages/map-system/src/map-registry.js';
import { createCampusSwitcher } from '/packages/map-system/src/campus-switcher.js';
import { OVERVIEW_LANDMARKS, REAL_CAMPUS_EVENTS_FALLBACK } from '/packages/map-system/src/map-schema.js';
import { createActivityPinLayer } from '/packages/activities-system/src/activity-pin-layer.js';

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

async function boot() {
  const params = new URLSearchParams(location.search);
  const initialMap = (params.get('campus') || params.get('map') || 'starter-template').toLowerCase();

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(TIME_PRESETS.day.bg);
  scene.fog = new THREE.Fog(TIME_PRESETS.day.bg, 340, 1100);

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const perspCamera = new THREE.PerspectiveCamera(36, aspect, 0.25, 1800);
  const orthoHalfH = 42;
  const orthoCamera = new THREE.OrthographicCamera(-orthoHalfH * aspect, orthoHalfH * aspect, orthoHalfH, -orthoHalfH, 0.25, 1800);
  let activeCamera = perspCamera;
  let projectionMode = 'persp';
  let orthoZoom = 0.85;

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
  scene.add(sunLight);
  scene.add(sunLight.target);

  const ghibliSky = new CampusGhibliSky(scene);
  const pixelPass = new CampusPixelPass(1, scene, activeCamera);
  pixelPass.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());

  const glassEnvBaker = createCampusGlassEnvBaker(renderer, scene, { size: 128, near: 1.5, far: 900 });
  let buildingOcclusion = null;
  let activeTime = 'day';
  let activeWorld = null;
  let activeCampusId = initialMap;

  const getGlassEnvBakeConfig = () => {
    const b = activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -65, maxZ: 82 };
    return {
      key: `${activeCampusId}|${activeTime}|0|spring`,
      timePreset: activeTime,
      center: [(b.minX + b.maxX) * 0.5, 14, (b.minZ + b.maxZ) * 0.5],
      halfExtents: [Math.max(80, (b.maxX - b.minX) * 0.65), 60, Math.max(80, (b.maxZ - b.minZ) * 0.65)],
    };
  };

  // Auto-discover drop-in maps & community outfits with zero core edits
  await Promise.all([
    discoverCampusMaps('/api/maps'),
    discoverCommunityOutfits('/api/outfits'),
  ]);

  // Mount campus map via pluggable @campus-suite/map-system switcher
  const switcher = createCampusSwitcher({
    scene,
    onAfterSwitch: ({ id, world }) => {
      activeCampusId = id;
      activeWorld = world;
      if (world.bounds) {
        pixelPass.campusOutlineRect.set(world.bounds.minX - 25, world.bounds.maxX + 25, world.bounds.minZ - 25, world.bounds.maxZ + 25);
      }
      applyCampusPixelShading(world.root);
      setPixelShadingMix(true, true);
      dedupeCampusMaterials([world.root]);
      batchAndFreezeStaticCampus({ campusRoot: world.root, extraStaticRoots: [] });
      if (buildingOcclusion?.dispose) buildingOcclusion.dispose();
      buildingOcclusion = initCampusBuildingOcclusion(scene, { campusRoot: world.root });
      glassEnvBaker.requestBake(180);
    },
  });
  await switcher.switchTo(initialMap);

  // Mount 128x128 Q-version voxel avatar via @campus-suite/avatar-studio (builtin + drop-in community outfits)
  let outfitIdx = 0;
  let colorIdx = -1;
  const sp = activeWorld?.defaultSpawn || { x: 0, y: 0.16, z: 44.5, yaw: Math.PI };
  const player = createPixelHuman3D({ ...buildAnyOutfit(outfitIdx), isPlayer: true, mutableOutfit: true });
  player.name = 'ShowcaseAvatarCast';
  const gy0 = typeof activeWorld?.getGroundY === 'function' ? activeWorld.getGroundY(sp.x, sp.z) : (sp.y || 0.16);
  player.position.set(sp.x, gy0, sp.z);
  player.rotation.y = sp.yaw ?? Math.PI;
  scene.add(player);
  if (player.userData?.limbs) resetNeutralPose(player.userData.limbs);

  // Create zero-coupling @campus-suite/contracts bridge
  const bridge = createCampusWorldBridge({
    getActiveCampus: () => ({ id: activeCampusId, name: activeCampusId, bounds: activeWorld?.bounds }),
    switchCampus: (id) => switcher.switchTo(id),
    teleportTo: ({ x = 0, y = 0.2, z = 0, camOff = [-26, 22, 34] } = {}) => {
      const gy = typeof activeWorld?.getGroundY === 'function' ? activeWorld.getGroundY(x, z) : y;
      player.position.set(x, gy, z);
      controls.target.set(x, gy + 1.2, z);
      activeCamera.position.set(x + camOff[0], gy + camOff[1], z + camOff[2]);
      controls.update();
    },
    listPOIs: () => OVERVIEW_LANDMARKS,
    getPlayerState: () => ({
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      yaw: player.rotation.y,
    }),
  });
  window.__campusBridge = bridge;

  // Mount @campus-suite/activities-system 3D ActivityPinLayer through bridge
  const pinLayer = createActivityPinLayer({ scene, bridge, elevationY: 16 });
  const feedClient = createActivityFeedClient({ baseUrl: '/api/events', fallbackEvents: REAL_CAMPUS_EVENTS_FALLBACK });
  const events = await feedClient.listEvents({ campusId: activeCampusId });
  pinLayer.syncEvents(events);

  const sunDir = new THREE.Vector3();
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
  setTime('day');

  function setProjection(mode, zoom = orthoZoom) {
    projectionMode = mode === 'ortho' ? 'ortho' : 'persp';
    orthoZoom = zoom;
    const prevPos = activeCamera.position.clone();
    activeCamera = projectionMode === 'ortho' ? orthoCamera : perspCamera;
    activeCamera.position.copy(prevPos);
    if (activeCamera.isOrthographicCamera) {
      activeCamera.zoom = orthoZoom;
      activeCamera.updateProjectionMatrix();
    }
    controls.object = activeCamera;
    pixelPass.camera = activeCamera;
    controls.update();
  }

  bridge.teleportTo({ x: 0, y: 0.2, z: 12, camOff: [-62, 46, 74] });

  // Wire auto-discovered map switcher buttons
  const renderMapButtons = () => {
    const box = document.getElementById('map-btns');
    if (!box) return;
    const maps = switcher.listMaps();
    box.innerHTML = maps.map((m) => `
      <button data-map="${m.id}" class="${m.id === activeCampusId ? 'active' : ''}" title="${m.description || m.name}">
        ${m.name}${m.source === 'dropin' ? ' ★' : ''}
      </button>`).join('');
    box.querySelectorAll('button[data-map]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (btn.dataset.map === activeCampusId) return;
        await bridge.switchCampus(btn.dataset.map);
        const s = activeWorld?.defaultSpawn || { x: 0, y: 0.2, z: 12 };
        bridge.teleportTo({ x: s.x, y: s.y || 0.2, z: s.z, camOff: [-62, 46, 74] });
        renderMapButtons();
      });
    });
  };
  renderMapButtons();

  // Wire HUD controls
  document.querySelectorAll('#time-btns button[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#time-btns button[data-time]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setTime(btn.dataset.time);
    });
  });
  document.getElementById('btn-proj')?.addEventListener('click', () => {
    setProjection(projectionMode === 'persp' ? 'ortho' : 'persp');
  });
  document.getElementById('btn-pins')?.addEventListener('click', (e) => {
    pinLayer.group.visible = !pinLayer.group.visible;
    e.currentTarget.classList.toggle('active', pinLayer.group.visible);
  });
  const refreshOutfit = () => {
    const all = listAllOutfits();
    const cur = all[outfitIdx] || all[0];
    const customShirt = colorIdx >= 0 ? (CAMPUS_COLOR_PALETTE[colorIdx] || '') : '';
    const cfg = buildAnyOutfit(outfitIdx, customShirt ? { customShirtColor: customShirt } : {});
    applyPixelHumanOutfit(player, cfg);
    const lbl = document.getElementById('outfit-label');
    if (lbl && cur) {
      const tag = cur.source === 'community' ? `共创 · ${cur.author}` : '内置';
      lbl.textContent = `[${outfitIdx + 1}/${all.length}] ${cur.name}（${tag}）`;
    }
  };
  refreshOutfit();
  document.getElementById('btn-outfit-prev')?.addEventListener('click', () => {
    const n = listAllOutfits().length;
    outfitIdx = (outfitIdx - 1 + n) % n;
    colorIdx = -1;
    refreshOutfit();
  });
  document.getElementById('btn-outfit-next')?.addEventListener('click', () => {
    const n = listAllOutfits().length;
    outfitIdx = (outfitIdx + 1) % n;
    colorIdx = -1;
    refreshOutfit();
  });
  document.getElementById('btn-color')?.addEventListener('click', () => {
    colorIdx = (colorIdx + 1) % CAMPUS_COLOR_PALETTE.length;
    refreshOutfit();
  });

  const evList = document.getElementById('event-list');
  if (evList) {
    evList.innerHTML = events.map((ev) => `
      <div class="ev-item" data-x="${ev.x}" data-z="${ev.z}">
        <div><b>${ev.title}</b></div>
        <div class="ev-sub">${ev.locationText} · ${ev.organizer}</div>
      </div>`).join('');
    evList.querySelectorAll('.ev-item').forEach((el) => {
      el.addEventListener('click', () => {
        bridge.teleportTo({ x: parseFloat(el.dataset.x), y: 0.2, z: parseFloat(el.dataset.z), camOff: [-24, 18, 28] });
      });
    });
  }

  window.__campusPersist = {
    restore(st = {}) {
      if (st.projection) setProjection(st.projection, st.orthoZoom || 0.85);
      const x = Number.isFinite(st.x) ? st.x : 0;
      const y = Number.isFinite(st.y) ? st.y : 0.2;
      const z = Number.isFinite(st.z) ? st.z : 0;
      const off = Array.isArray(st.camOff) && st.camOff.length === 3 ? st.camOff : [-45, 36, 55];
      player.position.set(x, y, z);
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
    controls,
    player: { root: player, position: player.position },
    world: activeWorld,
    pixelPass,
    ghibliSky,
    bridge,
    setTime,
    setProjection,
    getCampus: () => activeCampusId,
  };

  window.addEventListener('resize', () => {
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    perspCamera.aspect = a;
    perspCamera.updateProjectionMatrix();
    orthoCamera.left = -orthoHalfH * a;
    orthoCamera.right = orthoHalfH * a;
    orthoCamera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    pixelPass.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  });

  document.getElementById('boot-loader')?.classList.add('done');

  let frameNo = 0;
  let lastT = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    frameNo++;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
    lastT = now;
    controls.update();
    activeCamera.updateMatrixWorld();
    sunDir.copy(sunLight.position).normalize();
    ghibliSky.update(activeCamera, now * 0.001, { sunDir, fogColor: scene.fog.color });
    pinLayer.update(now * 0.001);
    activeWorld?.update?.(dt, now * 0.001);
    if (frameNo >= 2) glassEnvBaker.consumePending(getGlassEnvBakeConfig);
    if (buildingOcclusion && !window.__disableBuildingOcclusion) {
      buildingOcclusion.update(player.position, activeCamera, false);
    }
    pixelPass.render(renderer, activeCamera);
  }
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('DEMO_CAMPUS_BOOT_ERR:', err);
  const el = document.getElementById('status-bar');
  if (el) el.textContent = `Boot Error: ${err?.message || err}`;
});
