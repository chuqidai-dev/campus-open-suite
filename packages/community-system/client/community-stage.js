import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  createPixelHuman3D,
  applyPixelHumanOutfit,
  applyStridePose,
  applyActionPose,
  resetNeutralPose,
  smoothYaw,
  CHARACTER_ACTIONS,
  getCharacterActionMeta,
  getActionHeadOffset,
  getCampusOutfitById,
  createSprintInputTracker,
} from '../../avatar-studio/src/character.js';
import { CampusPixelPass } from '../../art-engine/src/pixel-pass.js';
import { applyCampusPixelShading, PIXEL_SHADING_UNIFORMS } from '../../art-engine/src/pixel-shading.js';
import {
  getBind,
  onKeybindsChange,
  matchesBind,
  isActionKeyActive,
  isInteractKeyCode,
  isCodeExplicitlyBound,
  getOrbitMouseButton,
} from '../../art-engine/src/campus-keybinds.js';
import { createIdentityEl, formatClubNo, formatClubLabel } from '../../avatar-studio/src/pixel-identity.js';
import {
  buildVirtualPlazaScene,
  buildClassroomScene,
  getRoomSizeTier,
  buildClubPetMesh,
  animateClubPetMesh,
  buildOutdoorPetStationGroup,
} from './community-templates.js';
import { buildStudyRoomScene } from './study-room-scene.js';
import {
  CABIN_DESK_TYPES,
  buildCabinStudyKeepsakeGroup,
  disposeStudyKeepsakeGroup,
} from './study-desk-visual.js';
import { getStudyTagMeta, formatStudyTimer } from './study-catalog.js';

/**
 * CampusSuite 虚拟社区 · 左侧 3D 交互虚拟广场 / 社团教室舞台引擎
 *
 * 与主校园 100% 统一视觉管线：
 * - 同款 Orthographic 2.5D 像素正交镜头 + CampusPixelPass 1px 深度描边 + pixel-shading 暖阳冷影色阶；
 * - 同款 createPixelHuman3D 方块像素角色 + 真实云端皮肤换装同步；
 * - 支持 WASD/方向键/点击地面寻路漫步、拖拽转视角、滚轮缩放；
 * - 支持真实在线玩家实时同屏 + 离线 AI 虚拟人分身自主漫游、举牌招新、冒泡聊天、点击对话；
 * - 支持社长开启「教室布置模式」点选/移动/旋转/增删装饰并持久化保存！
 */

const LIGHT_MOODS = {
  day: {
    bg: 0x0b1925, // 悬浮箱庭立体地块专属深青暗幕背景（与右侧 Discord 面板浑然一体，立体厚度极突出！）
    sunColor: 0xfff8e2,
    sunInt: 2.25,
    sunDir: [110, 148, 82],
    hemiSky: 0xf2f9ff,
    hemiGnd: 0xa4bc92,
    hemiInt: 1.18,
    exp: 1.10,
  },
  sunset: {
    bg: 0x161420,
    sunColor: 0xffa759,
    sunInt: 2.45,
    sunDir: [-120, 68, 76],
    hemiSky: 0xffd1a8,
    hemiGnd: 0x5c4a52,
    hemiInt: 0.88,
    exp: 1.02,
  },
  night: {
    bg: 0x071019,
    sunColor: 0x7aa4f0,
    sunInt: 0.65,
    sunDir: [70, 110, -80],
    hemiSky: 0x263858,
    hemiGnd: 0x101824,
    hemiInt: 0.56,
    exp: 0.98,
  },
};

function deterministicHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createCommunityStage(opts) {
  const {
    container,
    overheadLayer,
    getPlayerOutfit,
    getPlayerName,
    getPlayerSeed,
    getFriendRemark,
    getSelfRemark,
    isFriendUser,
    getMyUserId,
    getTimePreset,
    getQuality,
    getPowerSave,
    getClickMove,
    isStageOccluded,
    decodeSkinHash,
    onSelectClone,
    onSelectRemote,
    onNearbyCloneChange,
    onInteractTarget,
    onNearbyInteractChange,
    onSendMove,
    onActionChange,
    onShowBanner,
    onToggleActions,
    onSelectDeco,
    onLayoutDraftChange,
    onRegionChange,
    canEditRoom,
    isDesignPanelOpen,
    onDecoAnchor,
  } = opts;

  let renderer = null;
  let scene = null;
  let camera = null;
  let pixelPass = null;
  let sunLight = null;
  let hemiLight = null;
  let rimFillLight = null;
  let interiorGlowLight = null;
  let treeShared = null;
  let resizeObs = null;

  const _ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const _isDesktopWechat = /WindowsWechat|MacWechat|WeChatWin|WeChatMac/i.test(_ua);
  const isTouchDevice = !_isDesktopWechat && Boolean(
    typeof window !== 'undefined' && (
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      ('ontouchstart' in window) ||
      /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony|HMOS/i.test(_ua)
    )
  );
  const isPowerSaveOn = () => Boolean(typeof getPowerSave === 'function' && getPowerSave());

  let active = false;
  let rafId = 0;
  let lastTs = 0;
  let visualAnimTime = 0;
  let visualTimeOverride = null;
  let lastRenderMs = -1;
  let lastActivityMs = performance.now();
  let prevCampusFocusDist = null;
  let shadowDirty = true;
  let shadowAcc = 0;
  let cachedViewW = 640;
  let cachedViewH = 540;
  let shadersWarmed = false;
  let warmingShaders = false;
  let warmupYielded = false;
  const _moveVec = new THREE.Vector3();

  // 当前场景信息
  let currentRoomKey = 'plaza'; // 'plaza' | 'club:<id>' | 'club:<id>:r:<roomId>'
  let currentClubInfo = null;
  let currentRoomMeta = null;   // null(大厅/广场) | 社员独立小屋对象
  let currentRoomKind = 'hall'; // 'hall' | 'cabin'
  let currentRoomCount = 0;
  let roomData = null; // { group, bounds, colliders, spawnPoint, interactables, ... }

  // 相机状态（2.5D 等轴正交，可旋转/缩放/自适应视口完整装下悬浮微缩地块！）
  const camTarget = new THREE.Vector3(0, 0.9, 1.0);
  let camYaw = Math.PI * 0.25; // 45° 经典北航 2.5D 俯视角度
  let camYawSnapDelta = 0;
  let camPitch = 0.62;         // ~36° 俯角
  let camDist = 64;
  let camZoom = 1.0;
  let camBaseH = 44;
  let camMinW = 58;
  let followSelf = false;

  // 主角状态
  let selfMesh = null;
  let selfPos = new THREE.Vector3(0, 0.08, 4.5);
  let selfYaw = Math.PI;
  let selfWalkPhase = 0;
  let selfCurSpeed = 0;
  let selfGoal = null;
  let selfInteractGoalKey = null;
  let selfAction = '';
  let selfActionTime = 0;
  let selfActionSeatMode = '';
  let selfActionYOffset = 0;
  let selfSnappedSeat = false;
  let selfExitSpot = null;
  let entryWalkAnim = null; // 动物之森式推门入屋动画 { elapsed, total, ed, paused? }
  let selfDom = null;
  let selfBubble = { text: '', at: 0 };
  let selfStudyState = null;
  let selfCheerUntil = 0;
  let moveSendTimer = 0;
  let lastNearbyCloneKey = null;

  // 点击地面指示环 & 装饰选中框
  let goalRing = null;
  let goalRingAge = 0;
  let decoSelectRing = null;

  // 输入（键盘 + 手机虚拟摇杆 + 多指触控旋转/双指缩放，与外部主校园 100% 统一操作体验）
  const keys = new Set();
  const sprintTracker = createSprintInputTracker(keys);
  const touchKeys = new Set();
  const joyVec = { x: 0, y: 0, running: false, active: false };
  const activePointers = new Map(); // pointerId -> { x, y, startX, startY, type, button }
  let dragMoved = false;
  let pinching = false;
  let prevPinchDist = 0;
  let dragLastX = 0;

  // 实体表：AI 虚拟人分身、在线真实玩家、室外花圃与社团宠物
  const clones = new Map();       // cloneKey -> entity
  const remotes = new Map();      // wsId -> entity
  const cloneDataList = [];       // latest clones passed in
  const skinOutfitCache = new Map();
  let gardenGroupData = null;     // { group, interactables, dispose }
  let petStationData = null;      // { group, interactables, dispose }
  let petEntity = null;           // { data, species, coat, mesh, dom, x, z, yaw, walkPhase, wagPhase, hopTimer, goal, pauseTimer, bubbleTimer, bubbleShowing, reactionText, reactionUntil }
  let latestGardenPlots = [];
  let latestPetData = null;

  // 教室/小屋装饰编辑模式 + 三面体 1m×1m 网格辅助（地板/后墙/左墙）+ 局部区域圈选（带 1.70m 人高参照尺）
  let editMode = false;
  let regionSelectMode = false;
  let regionAnchorTile = null;   // { surface, col, row, ... }
  let draggingRegion = null;     // { surface, anchorTile, lastKey, moved }
  let lastTileTap = null;        // { surface, col, row, at }
  let selectedRegion = null;     // floor: { surface, minX, maxX, minZ, maxZ, w, d, cx, cz, wholeSurface? } | wall: { surface, minPos, maxPos, minY, maxY, w, h, centerPos, centerY, wholeSurface? }
  let editGridGroup = null;
  let regionOverlayGroup = null;
  let hoverTileMesh = null;
  let selectedDecoId = null;
  let draggingDeco = null;
  let editDirtyTransform = false;
  let draftItems = [];
  let draftLayout = null;

  function cloneLayoutObj(lay) {
    if (!lay || typeof lay !== 'object') return { templateId: 'buaa_classic', sizeTier: 'M', slogan: '', items: [] };
    try { return JSON.parse(JSON.stringify(lay)); }
    catch { return { templateId: lay.templateId || 'buaa_classic', sizeTier: lay.sizeTier || 'M', slogan: lay.slogan || '', items: Array.isArray(lay.items) ? lay.items.map((x) => ({ ...x })) : [] }; }
  }

  function sampleFloorY(x, z) {
    if (currentRoomKey === 'plaza') return 0.13;
    if (roomData && typeof roomData.getFloorY === 'function') return roomData.getFloorY(x, z);
    return 0.11;
  }

  function findSelectedDecoObj(id) {
    if (!id) return null;
    const it = draftItems.find((i) => i.id === id);
    if (it) return it;
    const cp = (draftLayout?.customProps || []).find((c) => c.id === id);
    return cp ? { ...cp, isCustomProp: true } : null;
  }

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
  const _proj = new THREE.Vector3();
  const _hitPt = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();

  const isEditableRoomKey = () => currentRoomKey.startsWith('club:') || currentRoomKey.startsWith('cabin:');
  const isStudyCapableStage = () => (
    (currentRoomKind === 'study' && currentRoomKey.startsWith('study:'))
    || (currentRoomKind === 'hall' && /^club:\d+$/.test(currentRoomKey))
  );

  function makeOverheadDom(kind) {
    const wrap = document.createElement('div');
    wrap.className = `vc-oh-wrap vc-oh-${kind}`;
    wrap.style.display = 'none';
    const bub = document.createElement('div');
    bub.className = 'vc-oh-bubble';
    bub.style.display = 'none';
    const study = document.createElement('div');
    study.className = 'vc-oh-study';
    study.style.display = 'none';
    const sign = document.createElement('div');
    sign.className = 'vc-oh-sign';
    sign.style.display = 'none';
    const tag = document.createElement('div');
    tag.className = 'vc-oh-name';
    wrap.append(bub, study, sign, tag);
    overheadLayer.appendChild(wrap);
    return { wrap, bub, study, sign, tag, _disp: 'none', _tx: '', _bubDisp: 'none', _bubTxt: '', _signDisp: 'none', _studyKey: '', _identKey: '' };
  }

  function syncOverheadStudyBadge(dom, st, nowWallMs, isStudyRoom, cheerActive = false) {
    if (!dom || !dom.study) return;
    if (!isStudyRoom) {
      if (dom._studyKey !== '') {
        dom._studyKey = '';
        dom.study.style.display = 'none';
        dom.study.textContent = '';
      }
      return;
    }
    const tags = Array.isArray(st?.tg) ? st.tg : (Array.isArray(st?.tags) ? st.tags : []);
    const primaryTag = tags.length ? getStudyTagMeta(tags[0]) : null;
    const phase = st?.p || st?.phase || 'idle';
    const endsAt = Number(st?.e ?? st?.endsAt ?? 0);
    const done = Number(st?.n ?? st?.done ?? 0);
    const goal = Number(st?.g ?? st?.goal ?? 4);
    const away = Boolean(st?.aw ?? st?.away);
    const remSec = phase === 'idle' ? 0 : Math.max(0, Math.ceil((endsAt - nowWallMs) / 1000));
    const remStr = phase === 'idle' ? '' : formatStudyTimer(remSec);
    const stateCls = away && phase === 'focus'
      ? 'is-away'
      : (phase === 'focus' ? 'is-focus' : (phase === 'break' ? 'is-break' : 'is-idle'));
    let statusTxt = '';
    if (phase === 'focus' && away) statusTxt = '⚠ 切屏离开中';
    else if (phase === 'focus') statusTxt = `🍅 ${remStr} · ${done}/${goal}`;
    else if (phase === 'break') statusTxt = `☕ ${remStr} · ${done}/${goal}`;
    else if (done > 0) statusTxt = `自习中 · ${done}/${goal}`;
    else statusTxt = '自习中';
    const key = `${primaryTag?.id || ''}|${stateCls}|${statusTxt}|${cheerActive ? 1 : 0}`;
    if (dom._studyKey === key) return;
    dom._studyKey = key;
    dom.study.style.display = 'flex';
    dom.study.className = `vc-oh-study ${stateCls}`;
    dom.study.textContent = '';
    if (primaryTag) {
      const tp = document.createElement('span');
      tp.className = 'vc-oh-study-tag';
      tp.style.setProperty('--st-accent', primaryTag.color);
      tp.textContent = primaryTag.label;
      dom.study.appendChild(tp);
    }
    const sp = document.createElement('span');
    sp.className = 'vc-oh-study-state';
    sp.textContent = statusTxt;
    dom.study.appendChild(sp);
    if (cheerActive) {
      const cp = document.createElement('span');
      cp.className = 'vc-oh-study-cheer';
      cp.textContent = '👍 加油';
      dom.study.appendChild(cp);
    }
  }

  function syncOverheadIdentity(dom, { userId = 0, seed = '', remark = '', isSelf = false, isGuest = false, hidden = false } = {}) {
    if (!dom || !dom.tag) return;
    const rm = String(remark || '').trim();
    // 取消火星文名字：所有人无默认名字，仅在有备注时展示头顶名牌
    if (hidden || !rm) {
      if (dom._identKey !== '__HIDDEN__') {
        dom._identKey = '__HIDDEN__';
        dom.tag.textContent = '';
      }
      dom.tag.style.display = 'none';
      return;
    }
    dom.tag.style.display = '';
    const k = `R:${rm}`;
    if (dom._identKey === k) return;
    dom._identKey = k;
    dom.tag.textContent = '';
    dom.tag.appendChild(createIdentityEl({
      userId: Number(userId || 0),
      seed: '',
      remark: rm,
      isSelf,
      isGuest,
      size: 'overhead',
    }));
  }

  function removeOverheadDom(dom) {
    if (dom && dom.wrap && dom.wrap.parentNode) {
      dom.wrap.parentNode.removeChild(dom.wrap);
    }
  }

  async function resolveSkinOutfit(skinHash, fallbackSeed = 0) {
    if (!skinHash) return getCampusOutfitById(fallbackSeed % 13);
    if (skinOutfitCache.has(skinHash)) return skinOutfitCache.get(skinHash);
    if (typeof decodeSkinHash === 'function') {
      try {
        const outfit = await decodeSkinHash(skinHash);
        if (outfit) {
          skinOutfitCache.set(skinHash, outfit);
          return outfit;
        }
      } catch {}
    }
    return getCampusOutfitById(fallbackSeed % 13);
  }

  function bindQuickTap(el, onTap) {
    if (!el || typeof onTap !== 'function') return;
    let down = null;
    let lastTapMs = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
      lastActivityMs = performance.now();
    });
    el.addEventListener('pointerup', (e) => {
      if (!down || down.id !== e.pointerId) return;
      const d = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (d <= 18) {
        e.preventDefault();
        e.stopPropagation();
        lastTapMs = performance.now();
        onTap(e);
      }
    });
    el.addEventListener('pointercancel', () => { down = null; });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastTapMs > 400) {
        lastTapMs = performance.now();
        onTap(e);
      }
    });
  }

  let unbindPointerEventsFn = null;
  let intentionalGpuRelease = false;

  function ensureInit() {
    if (renderer) return;
    intentionalGpuRelease = false;
    const w = Math.max(200, container.clientWidth || 640);
    const h = Math.max(200, container.clientHeight || 540);
    const pwr = isPowerSaveOn();
    const dprCap = pwr ? (isTouchDevice ? 0.95 : 1.0) : (isTouchDevice ? 1.15 : 1.5);
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: isTouchDevice ? 'low-power' : 'high-performance',
        stencil: false,
      });
    } catch {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
        stencil: false,
      });
    }
    renderer.domElement.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      if (!intentionalGpuRelease) console.warn('[CommunityStage] WebGL context lost');
    }, false);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      console.warn('[CommunityStage] WebGL context restored');
      if (pixelPass) {
        if (isTouchDevice) pixelPass._forceSafeRender = true;
        pixelPass.resetVerification(true);
        pixelPass._maxSamples = -1;
        pixelPass.configureRenderer(renderer);
      }
      if (renderer?.shadowMap) renderer.shadowMap.needsUpdate = true;
    }, false);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.10;
    renderer.domElement.className = 'vc-stage-canvas';
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd4eeff);

    const aspect = w / h;
    camera = new THREE.OrthographicCamera(
      -camBaseH * aspect * 0.5,
      camBaseH * aspect * 0.5,
      camBaseH * 0.5,
      -camBaseH * 0.5,
      1,
      260
    );

    hemiLight = new THREE.HemisphereLight(0xf2f9ff, 0xa4bc92, 1.18);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xfff8e2, 2.25);
    sunLight.position.set(34, 46, 25);
    sunLight.castShadow = true;
    const shadowRes = isTouchDevice ? 1024 : 1536;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.left = -32;
    sunLight.shadow.camera.right = 32;
    sunLight.shadow.camera.top = 32;
    sunLight.shadow.camera.bottom = -32;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 120;
    sunLight.shadow.bias = -0.00022;
    sunLight.shadow.normalBias = 0.022;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 柔和斜前冷暖补光（不投阴影，零性能开销，专门提亮家具正面与微缩地台侧面质感）
    rimFillLight = new THREE.DirectionalLight(0xd8ecff, 0.36);
    rimFillLight.position.set(-24, 22, 30);
    scene.add(rimFillLight);

    // 社团室内专属暖琥珀漫反射点光（不投阴影，让木质家具/壁灯/玻璃隔断呈现吉卜力小屋般温润层次！）
    interiorGlowLight = new THREE.PointLight(0xffdfb0, 0.0, 24, 1.35);
    interiorGlowLight.position.set(0.4, 3.25, -1.2);
    scene.add(interiorGlowLight);

    treeShared = {
      uSunWorld: { value: new THREE.Vector3(110, 148, 82).normalize() },
      uMix: { value: 1.0 },
      uOutAlpha: { value: 0.60 },
      uSeasonAutumn: { value: 0.0 },
    };

    pixelPass = new CampusPixelPass(1, scene, camera);
    pixelPass.configureRenderer(renderer);
    pixelPass.setSize(w, h, dpr);
    pixelPass.focusDepth = camDist;
    // 悬浮微缩箱庭场景关闭远距雾洗色，确保暗幕背景下地块本身明快通透、阴影立体清晰！
    pixelPass.grade.fog = [240, 600, 0.0];
    syncMoodAndQuality(true);

    // 点击寻路目标指示环
    const ringGeo = new THREE.RingGeometry(0.28, 0.44, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ce0ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    goalRing = new THREE.Mesh(ringGeo, ringMat);
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.155;
    goalRing.visible = false;
    scene.add(goalRing);

    // 教室装饰选中指示环 + 正面朝向箭头（暖金色圆环 + 亮青正前箭头，换方向一目了然！）
    decoSelectRing = new THREE.Group();
    const dRingGeo = new THREE.RingGeometry(0.96, 1.12, 32);
    const dRingMat = new THREE.MeshBasicMaterial({ color: 0xffd458, transparent: true, opacity: 0.94, side: THREE.DoubleSide });
    const dRingMesh = new THREE.Mesh(dRingGeo, dRingMat);
    dRingMesh.rotation.x = -Math.PI / 2;
    decoSelectRing.add(dRingMesh);
    // 朝向 +Z 正前方的醒目亮青指示箭头，随家具 rotation.y 同步转动
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.44);
    arrowShape.lineTo(-0.28, 0);
    arrowShape.lineTo(0.28, 0);
    arrowShape.closePath();
    const dArrGeo = new THREE.ShapeGeometry(arrowShape);
    const dArrMat = new THREE.MeshBasicMaterial({ color: 0x52dcff, transparent: true, opacity: 0.98, side: THREE.DoubleSide });
    const dArrMesh = new THREE.Mesh(dArrGeo, dArrMat);
    dArrMesh.rotation.x = Math.PI / 2;
    dArrMesh.position.set(0, 0.012, 1.14);
    decoSelectRing.add(dArrMesh);
    decoSelectRing.position.y = 0.135;
    decoSelectRing.visible = false;
    scene.add(decoSelectRing);

    // 创建玩家自己的 3D 像素角色
    selfMesh = createPixelHuman3D({ outfit: getPlayerOutfit ? getPlayerOutfit() : getCampusOutfitById(0), useAtlas: true });
    selfMesh.position.copy(selfPos);
    selfMesh.rotation.y = selfYaw;
    applyCampusPixelShading(selfMesh);
    scene.add(selfMesh);
    selfDom = makeOverheadDom('self');

    unbindPointerEventsFn = bindPointerEvents(renderer.domElement);
    resizeObs = new ResizeObserver(() => handleResize());
    resizeObs.observe(container);
  }

  let cabinLightOverride = 'auto'; // 'auto' | 'day' | 'sunset' | 'night'
  const CABIN_LIGHT_OVERRIDES = {
    day: {
      bg: 0x161210, sunColor: 0xffe6b8, sunInt: 1.76, sunDir: [116, 114, 58],
      hemiSky: 0xfff2d8, hemiGnd: 0xd0a070, hemiInt: 0.94,
      glowColor: 0xffbe64, glowInt: 1.46, rimInt: 0.35, exp: 1.07, pixelMood: 'day',
    },
    sunset: {
      bg: 0x1a1210, sunColor: 0xffbe7a, sunInt: 1.32, sunDir: [-106, 84, 62],
      hemiSky: 0xffe0b8, hemiGnd: 0xb68256, hemiInt: 0.84,
      glowColor: 0xffae4e, glowInt: 1.78, rimInt: 0.28, exp: 1.05, pixelMood: 'sunset',
    },
    night: {
      bg: 0x090c18, sunColor: 0x8eaee2, sunInt: 0.84, sunDir: [-96, 118, 56],
      hemiSky: 0x7c96ca, hemiGnd: 0x5c4638, hemiInt: 0.64,
      glowColor: 0xffb24c, glowInt: 2.08, rimInt: 0.24, exp: 1.04, pixelMood: 'night',
    },
  };

  function syncMoodAndQuality(skipResize = false) {
    if (!renderer || !scene || !pixelPass) return;
    const preset = (getTimePreset ? getTimePreset() : 'day') || 'day';
    const baseMood = LIGHT_MOODS[preset] || LIGHT_MOODS.day;
    const isClub = isEditableRoomKey() || currentRoomKey.startsWith('study:') || currentRoomKey.startsWith('cabin:');
    const studyMood = (currentRoomKind === 'study' && roomData?.lightingMood)
      ? roomData.lightingMood
      : (currentRoomKind === 'cabin'
        ? (CABIN_LIGHT_OVERRIDES[cabinLightOverride] || roomData?.lightingMood || null)
        : null);
    const mood = studyMood
      ? {
        bg: studyMood.bg,
        sunColor: studyMood.sunColor,
        sunInt: studyMood.sunInt,
        sunDir: studyMood.sunDir,
        hemiSky: studyMood.hemiSky,
        hemiGnd: studyMood.hemiGnd,
        hemiInt: studyMood.hemiInt,
        exp: studyMood.exp,
      }
      : baseMood;
    const effPixelMood = studyMood?.pixelMood || preset;

    scene.background.setHex(mood.bg);
    sunLight.color.setHex(studyMood ? mood.sunColor : (isClub && preset === 'day' ? 0xffefcc : mood.sunColor));
    sunLight.intensity = studyMood ? mood.sunInt : (isClub && preset === 'day' ? 1.88 : mood.sunInt);
    // 白天：广场用西南侧斜阳让西排雕塑树在花岗岩广场上拉出冷蓝对角树影；
    // 教室/自习室用温润暖阳斜照，既保有清晰明快轮廓又绝不冲淡桌面暖光晕！
    const dirArr = studyMood
      ? studyMood.sunDir
      : (preset === 'day'
        ? (isClub ? [118, 130, 52] : [-122, 120, 56])
        : mood.sunDir);
    const sd = new THREE.Vector3(...dirArr).normalize();
    const targetX = isClub ? -1.0 : 0;
    const targetY = isClub ? 0.5 : 0;
    sunLight.target.position.set(targetX, targetY, 0);
    sunLight.target.updateMatrixWorld();
    sunLight.position.set(targetX + sd.x * 46, targetY + sd.y * 46, sd.z * 46);

    // 核心清晰度升级：社团大厅/小屋动态收紧阴影视锥（个人小屋 XS 更紧更锐利，公共大厅含室外庭院自动拓宽覆盖！）
    const isCabinNow = currentRoomKind === 'cabin' || (currentRoomKind === 'study' && roomData?.sizeTier === 'XS');
    const yardPad = roomData?.yardMeta?.hasYard ? 2.6 : 0;
    const halfSpan = isClub
      ? ((roomData?.sizeTier === 'XL' ? 18.2 : (roomData?.sizeTier === 'L' ? 15.2 : (roomData?.sizeTier === 'XS' ? 9.6 : 13.4))) + yardPad)
      : 32.0;
    sunLight.shadow.camera.left = -halfSpan;
    sunLight.shadow.camera.right = halfSpan;
    sunLight.shadow.camera.top = halfSpan;
    sunLight.shadow.camera.bottom = -halfSpan;
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = isClub ? 96 : 120;
    sunLight.shadow.bias = isClub ? -0.00018 : -0.00024;
    sunLight.shadow.normalBias = isClub ? 0.014 : 0.026;
    sunLight.shadow.camera.updateProjectionMatrix();

    if (treeShared) treeShared.uSunWorld.value.copy(sd);
    hemiLight.color.setHex(studyMood ? mood.hemiSky : (isClub && preset === 'day' ? 0xfff3de : mood.hemiSky));
    // 室内底面漫反射用温润原木琥珀暖色调，彻底告别冷白教室感！
    hemiLight.groundColor.setHex(studyMood ? mood.hemiGnd : (isClub && preset === 'day' ? (isCabinNow ? 0xc89a6e : 0xb28a64) : mood.hemiGnd));
    hemiLight.intensity = studyMood ? mood.hemiInt : (isClub && preset === 'day' ? (isCabinNow ? 0.94 : 0.88) : mood.hemiInt);

    if (rimFillLight) {
      rimFillLight.intensity = studyMood
        ? (studyMood.rimInt ?? 0.24)
        : (isClub ? (preset === 'night' ? 0.24 : (isCabinNow ? 0.34 : 0.30)) : 0.16);
    }
    if (interiorGlowLight) {
      interiorGlowLight.color.setHex(
        studyMood
          ? (studyMood.glowColor || 0xffba5c)
          : (preset === 'sunset' ? 0xffc074 : (preset === 'night' ? 0xffcc80 : 0xffd28c))
      );
      interiorGlowLight.distance = roomData?.sizeTier === 'XL' ? 32 : (roomData?.sizeTier === 'XS' ? 20 : 26);
      interiorGlowLight.intensity = studyMood
        ? (studyMood.glowInt ?? 1.50)
        : (isClub
          ? (preset === 'night' ? (isCabinNow ? 1.82 : 1.65) : (preset === 'sunset' ? (isCabinNow ? 1.38 : 1.24) : (isCabinNow ? 1.18 : 1.08)))
          : 0.0);
    }

    // 同步房间内零光源窗边斜阳光斑与壁灯/台灯暖光晕（0 逐帧开销，仅切换时段或切房时触发一次！）
    if (roomData?.group) {
      const seenMats = new Set();
      roomData.group.traverse((obj) => {
        const m = obj.material;
        if (!m || Array.isArray(m) || seenMats.has(m)) return;
        seenMats.add(m);
        if (m.userData?.vcSunbeam) {
          const baseOp = m.userData.vcSunbeam.baseOpacity ?? 0.24;
          if (effPixelMood === 'night') {
            m.color.setHex(0x80acee);
            m.opacity = +(baseOp * 0.62).toFixed(3);
          } else if (effPixelMood === 'sunset') {
            m.color.setHex(0xffc272);
            m.opacity = +Math.min(0.62, baseOp * 1.18).toFixed(3);
          } else {
            m.color.setHex(0xffe6a6);
            m.opacity = baseOp;
          }
        } else if (m.userData?.vcWarmGlow) {
          const baseOp = m.userData.vcWarmGlow.baseOpacity ?? 0.28;
          if (effPixelMood === 'night') {
            m.opacity = +Math.min(0.92, baseOp * 1.48).toFixed(3);
          } else if (effPixelMood === 'sunset') {
            m.opacity = +Math.min(0.84, baseOp * 1.18).toFixed(3);
          } else {
            m.opacity = +Math.min(0.76, baseOp * 1.02).toFixed(3);
          }
        }
      });
    }

    renderer.toneMappingExposure = studyMood ? (mood.exp ?? 1.04) : (isClub && preset === 'day' ? 1.06 : mood.exp);

    const q = (getQuality ? getQuality() : 'high') || 'high';
    pixelPass.setQualityTier(q, skipResize);
    pixelPass.setPowerSave(isPowerSaveOn(), skipResize);
    pixelPass.setTimeMood(effPixelMood);
    // 个人小屋/自习室/室内社团大厅开启室内描边模式（契合 1~3m 家具与墙角尺度，凸折角改绘 1px 水彩深墨棱线）；
    // 室外广场与纯室外地块（open_air）保持室外描边参数。
    pixelPass.interiorMode = Boolean(isClub && roomData?.spaceMode !== 'open_air');
    pixelPass.sunDir.copy(sd);
    pixelPass.fogColor.setHex(mood.bg);
    shadowDirty = true;
  }

  function syncPowerSave() {
    if (!pixelPass || !renderer) return;
    pixelPass.setPowerSave(isPowerSaveOn());
    handleResize();
    shadowDirty = true;
  }

  function handleResize() {
    if (!renderer || !camera || !pixelPass) return;
    const w = Math.max(160, container.clientWidth || 640);
    const h = Math.max(160, container.clientHeight || 540);
    cachedViewW = (overheadLayer && overheadLayer.clientWidth) || w;
    cachedViewH = (overheadLayer && overheadLayer.clientHeight) || h;
    const pwr = isPowerSaveOn();
    const dprCap = pwr ? (isTouchDevice ? 0.95 : 1.0) : (isTouchDevice ? 1.15 : 1.5);
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    pixelPass.setSize(w, h, dpr);
    const aspect = w / h;
    // 双向自适应视口宽高，确保任何分屏比例下整块悬浮微缩地块四角与厚度完整悬浮居中、绝不裁边！
    const effH = Math.max(camBaseH, camMinW / Math.max(0.45, aspect));
    camera.left = -effH * aspect * 0.5;
    camera.right = effH * aspect * 0.5;
    camera.top = effH * 0.5;
    camera.bottom = -effH * 0.5;
    camera.zoom = camZoom;
    camera.updateProjectionMatrix();
  }

  function disposeGroupDeep(grp) {
    if (!grp) return;
    if (scene) scene.remove(grp);
    const geos = new Set();
    const mats = new Set();
    grp.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const arr = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of arr) {
          if (m.map) { try { m.map.dispose(); } catch {} }
          mats.add(m);
        }
      }
    });
    for (const g of geos) { try { g.dispose(); } catch {} }
    for (const m of mats) { try { m.dispose(); } catch {} }
  }

  function clearEditOverlays({ keepRegion = false } = {}) {
    if (editGridGroup) { disposeGroupDeep(editGridGroup); editGridGroup = null; }
    if (hoverTileMesh) {
      if (scene) scene.remove(hoverTileMesh);
      try { hoverTileMesh.geometry?.dispose(); hoverTileMesh.material?.dispose(); } catch {}
      hoverTileMesh = null;
    }
    if (!keepRegion) {
      if (regionOverlayGroup) { disposeGroupDeep(regionOverlayGroup); regionOverlayGroup = null; }
      regionAnchorTile = null;
      selectedRegion = null;
    }
  }

  function makeRegionBadgeSprite(textLine1, textLine2) {
    const cv = document.createElement('canvas');
    cv.width = 420;
    cv.height = 124;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const r = 24, x = 8, y = 8, w = cv.width - 16, h = cv.height - 16;
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    ctx.fillStyle = 'rgba(10, 30, 44, 0.94)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#6ce0ff';
    ctx.stroke();

    ctx.fillStyle = '#f2fbff';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(textLine1, cv.width / 2, 46);

    ctx.fillStyle = '#ffe285';
    ctx.font = '600 24px "Microsoft YaHei", sans-serif';
    ctx.fillText(textLine2, cv.width / 2, 86);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    mat.userData.noPixelShade = true;
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 25;
    sp.scale.set(3.2, 0.94, 1);
    return sp;
  }

  const _backWallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 5.5);
  const _leftWallPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 7.0);
  const _tmpHit = new THREE.Vector3();

  function getRoomSurfaceDims() {
    const dims = roomData?.roomDims || { w: 14, d: 11, h: 4.35 };
    const W = Math.round(dims.w || 14);
    const D = Math.round(dims.d || 11);
    const H = Number(dims.h || 4.35);
    const wallRows = Math.max(3, Math.floor(H - 0.12));
    return { W, D, H, hw: W * 0.5, hd: D * 0.5, wallY0: 0.12, wallRows, wallTopY: +(H - 0.12).toFixed(2) };
  }

  function rebuildEditGridOverlay() {
    if (editGridGroup) { disposeGroupDeep(editGridGroup); editGridGroup = null; }
    if (hoverTileMesh) {
      if (scene) scene.remove(hoverTileMesh);
      try { hoverTileMesh.geometry?.dispose(); hoverTileMesh.material?.dispose(); } catch {}
      hoverTileMesh = null;
    }
    const wantGrid = Boolean(scene && roomData && isEditableRoomKey() && (editMode || regionSelectMode));
    if (!wantGrid) return;

    const { W, D, hw, hd, wallY0, wallRows } = getRoomSurfaceDims();
    const gy = 0.132;

    const grp = new THREE.Group();
    grp.name = 'VC_EditGridOverlay';

    const isOpenAir = roomData?.spaceMode === 'open_air';
    {
      // 1) 地板 1m×1m 荧光青网格
      const fPos = [];
      for (let i = 0; i <= W; i++) {
        const x = -hw + i;
        fPos.push(x, gy, -hd, x, gy, hd);
      }
      for (let j = 0; j <= D; j++) {
        const z = -hd + j;
        fPos.push(-hw, gy, z, hw, gy, z);
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0x6ae2ff, transparent: true, opacity: regionSelectMode ? 0.48 : 0.22, depthWrite: false });
      lineMat.userData.noPixelShade = true;
      grp.add(new THREE.LineSegments(lineGeo, lineMat));

      const borderPts = [
        -hw, gy + 0.005, -hd,  hw, gy + 0.005, -hd,
         hw, gy + 0.005, -hd,  hw, gy + 0.005,  hd,
         hw, gy + 0.005,  hd, -hw, gy + 0.005,  hd,
        -hw, gy + 0.005,  hd, -hw, gy + 0.005, -hd,
      ];
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(borderPts, 3));
      const bMat = new THREE.LineBasicMaterial({ color: 0xaef0ff, transparent: true, opacity: regionSelectMode ? 0.82 : 0.42, depthWrite: false });
      bMat.userData.noPixelShade = true;
      grp.add(new THREE.LineSegments(bGeo, bMat));

      // 2) 后墙与左墙双立面 1m×1m 网格（仅硬装框选开关打开且室内有墙时绘制；软装态保持墙面清爽！）
      if (regionSelectMode && !isOpenAir) {
        const wPos = [];
        const bz = -hd + 0.055;
        const lx = -hw + 0.055;
        const yTop = wallY0 + wallRows;
        // 后墙竖线与横线
        for (let i = 0; i <= W; i++) {
          const x = -hw + i;
          wPos.push(x, wallY0, bz, x, yTop, bz);
        }
        for (let r = 0; r <= wallRows; r++) {
          const y = wallY0 + r;
          wPos.push(-hw, y, bz, hw, y, bz);
        }
        // 左墙竖线与横线
        for (let j = 0; j <= D; j++) {
          const z = -hd + j;
          wPos.push(lx, wallY0, z, lx, yTop, z);
        }
        for (let r = 0; r <= wallRows; r++) {
          const y = wallY0 + r;
          wPos.push(lx, y, -hd, lx, y, hd);
        }
        const wGeo = new THREE.BufferGeometry();
        wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
        const wMat = new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.42, depthWrite: false });
        wMat.userData.noPixelShade = true;
        grp.add(new THREE.LineSegments(wGeo, wMat));
      }
    }

    scene.add(grp);
    editGridGroup = grp;

    // 鼠标悬停 1m×1m 格子预览高亮框（自动贴合当前悬停的地板/后墙/左墙/天花板！）
    if (regionSelectMode) {
      const hGeo = new THREE.PlaneGeometry(0.96, 0.96);
      const hMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.30, side: THREE.DoubleSide, depthWrite: false });
      hMat.userData.noPixelShade = true;
      hoverTileMesh = new THREE.Mesh(hGeo, hMat);
      hoverTileMesh.visible = false;
      scene.add(hoverTileMesh);
    }
  }

  function rebuildRegionOverlay() {
    if (regionOverlayGroup) { disposeGroupDeep(regionOverlayGroup); regionOverlayGroup = null; }
    if (!scene || !roomData || !selectedRegion || !isEditableRoomKey()) return;

    const r = selectedRegion;
    const surface = r.surface || 'floor';
    const { hw, hd, wallY0, wallTopY } = getRoomSurfaceDims();
    const grp = new THREE.Group();
    grp.name = 'VC_SelectedRegionOverlay';

    const t = 0.065;
    const isWall = surface === 'back_wall' || surface === 'left_wall';
    const fillCol = isWall ? 0xffb84d : 0x4ae0ff;
    const edgeCol = isWall ? 0xffe188 : 0x8ef2ff;
    const fillMat = new THREE.MeshBasicMaterial({ color: fillCol, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    fillMat.userData.noPixelShade = true;
    const edgeMat = new THREE.MeshBasicMaterial({ color: edgeCol, transparent: true, opacity: 0.94, depthWrite: false });
    edgeMat.userData.noPixelShade = true;
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd95a, transparent: true, opacity: 0.96, depthWrite: false });
    goldMat.userData.noPixelShade = true;
    const mkBar = (bw, bh, bd, px, py, pz, mat = edgeMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(px, py, pz);
      grp.add(m);
      return m;
    };

    if (isWall) {
      const cy = wallY0 + r.centerY;
      const yLo = wallY0 + r.minY;
      const yHi = wallY0 + r.maxY;
      if (surface === 'back_wall') {
        const bz = -hd + 0.075;
        const fillM = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), fillMat);
        fillM.position.set(r.centerPos, cy, bz);
        grp.add(fillM);
        mkBar(r.w + t, t, 0.045, r.centerPos, yLo, bz + 0.01);
        mkBar(r.w + t, t, 0.045, r.centerPos, yHi, bz + 0.01);
        mkBar(t, r.h + t, 0.045, r.minPos, cy, bz + 0.01);
        mkBar(t, r.h + t, 0.045, r.maxPos, cy, bz + 0.01);
        for (const [px, py] of [[r.minPos, yLo], [r.maxPos, yLo], [r.minPos, yHi], [r.maxPos, yHi]]) {
          mkBar(0.14, 0.14, 0.18, px, py, bz + 0.04, goldMat);
        }
        const badge = makeRegionBadgeSprite(
          `${r.wholeSurface ? '整面后墙' : '后墙选区'} ${r.w}m × ${r.h}m`,
          `离地 ${r.minY}~${r.maxY}m · AI 硬装改造`
        );
        if (badge) {
          badge.position.set(r.centerPos, Math.min(wallTopY + 0.55, yHi + 0.65), bz + 0.55);
          grp.add(badge);
        }
      } else {
        const lx = -hw + 0.075;
        const fillM = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), fillMat);
        fillM.rotation.y = Math.PI / 2;
        fillM.position.set(lx, cy, r.centerPos);
        grp.add(fillM);
        mkBar(0.045, t, r.w + t, lx + 0.01, yLo, r.centerPos);
        mkBar(0.045, t, r.w + t, lx + 0.01, yHi, r.centerPos);
        mkBar(0.045, r.h + t, t, lx + 0.01, cy, r.minPos);
        mkBar(0.045, r.h + t, t, lx + 0.01, cy, r.maxPos);
        for (const [pz, py] of [[r.minPos, yLo], [r.maxPos, yLo], [r.minPos, yHi], [r.maxPos, yHi]]) {
          mkBar(0.18, 0.14, 0.14, lx + 0.04, py, pz, goldMat);
        }
        const badge = makeRegionBadgeSprite(
          `${r.wholeSurface ? '整面左墙' : '左墙选区'} ${r.w}m × ${r.h}m`,
          `离地 ${r.minY}~${r.maxY}m · AI 硬装改造`
        );
        if (badge) {
          badge.position.set(lx + 0.55, Math.min(wallTopY + 0.55, yHi + 0.65), r.centerPos);
          grp.add(badge);
        }
      }
    } else {
      // floor：原荧光青选区 + 1.70m 人体工学比例参照标尺柱
      const baseY = sampleFloorY(r.cx, r.cz) + 0.036;
      const fillM = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), fillMat);
      fillM.rotation.x = -Math.PI / 2;
      fillM.position.set(r.cx, baseY, r.cz);
      grp.add(fillM);

      mkBar(r.w + t, 0.04, t, r.cx, baseY + 0.02, r.minZ);
      mkBar(r.w + t, 0.04, t, r.cx, baseY + 0.02, r.maxZ);
      mkBar(t, 0.04, r.d + t, r.minX, baseY + 0.02, r.cz);
      mkBar(t, 0.04, r.d + t, r.maxX, baseY + 0.02, r.cz);

      for (const [cx, cz] of [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ]]) {
        mkBar(0.14, 0.22, 0.14, cx, baseY + 0.11, cz, goldMat);
      }

      const postX = r.minX + 0.08;
      const postZ = r.minZ + 0.08;
      const rulerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.70, 8), goldMat);
      rulerPost.position.set(postX, baseY + 0.85, postZ);
      grp.add(rulerPost);
      const tickMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false });
      tickMat.userData.noPixelShade = true;
      mkBar(0.28, 0.035, 0.05, postX + 0.14, baseY + 0.45, postZ, tickMat);
      mkBar(0.36, 0.045, 0.06, postX + 0.18, baseY + 0.75, postZ, edgeMat);
      const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), goldMat);
      headBall.position.set(postX, baseY + 1.70, postZ);
      grp.add(headBall);

      const badge = makeRegionBadgeSprite(
        `${r.wholeSurface ? '整面地面' : '地面选区'} ${r.w}m × ${r.d}m`,
        r.wholeSurface ? '已选整面地面 · AI 生成地面/地台' : '单格/区域选区 · AI 硬装改造'
      );
      if (badge) {
        badge.position.set(r.cx, baseY + 2.05, r.cz);
        grp.add(badge);
      }
    }

    scene.add(grp);
    regionOverlayGroup = grp;
  }

  function raycastSurfaceTile() {
    if (!roomData?.roomDims) return null;
    const { W, D, hw, hd, wallY0, wallRows } = getRoomSurfaceDims();

    const isOpenAir = roomData?.spaceMode === 'open_air';

    // 同步检测地板 + 后墙 + 左墙 3 个平面，取距镜头射线最近的可见 1m×1m 网格块！
    const candidates = [];
    if (raycaster.ray.intersectPlane(floorPlane, _tmpHit)) {
      if (_tmpHit.x >= -hw && _tmpHit.x <= hw && _tmpHit.z >= -hd && _tmpHit.z <= hd) {
        const col = Math.max(0, Math.min(W - 1, Math.floor(_tmpHit.x + hw)));
        const row = Math.max(0, Math.min(D - 1, Math.floor(_tmpHit.z + hd)));
        const minX = +(-hw + col).toFixed(2);
        const minZ = +(-hd + row).toFixed(2);
        candidates.push({
          dist: raycaster.ray.origin.distanceTo(_tmpHit),
          tile: { surface: 'floor', col, row, minX, maxX: +(minX + 1).toFixed(2), minZ, maxZ: +(minZ + 1).toFixed(2) },
        });
      }
    }

    if (!isOpenAir) {
      _backWallPlane.constant = hd;
      if (raycaster.ray.intersectPlane(_backWallPlane, _tmpHit)) {
        if (_tmpHit.x >= -hw && _tmpHit.x <= hw && _tmpHit.y >= wallY0 && _tmpHit.y <= wallY0 + wallRows) {
          const col = Math.max(0, Math.min(W - 1, Math.floor(_tmpHit.x + hw)));
          const row = Math.max(0, Math.min(wallRows - 1, Math.floor(_tmpHit.y - wallY0)));
          const minPos = +(-hw + col).toFixed(2);
          candidates.push({
            dist: raycaster.ray.origin.distanceTo(_tmpHit),
            tile: { surface: 'back_wall', col, row, minPos, maxPos: +(minPos + 1).toFixed(2), minY: row, maxY: row + 1 },
          });
        }
      }

      _leftWallPlane.constant = hw;
      if (raycaster.ray.intersectPlane(_leftWallPlane, _tmpHit)) {
        if (_tmpHit.z >= -hd && _tmpHit.z <= hd && _tmpHit.y >= wallY0 && _tmpHit.y <= wallY0 + wallRows) {
          const col = Math.max(0, Math.min(D - 1, Math.floor(_tmpHit.z + hd)));
          const row = Math.max(0, Math.min(wallRows - 1, Math.floor(_tmpHit.y - wallY0)));
          const minPos = +(-hd + col).toFixed(2);
          candidates.push({
            dist: raycaster.ray.origin.distanceTo(_tmpHit),
            tile: { surface: 'left_wall', col, row, minPos, maxPos: +(minPos + 1).toFixed(2), minY: row, maxY: row + 1 },
          });
        }
      }
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0].tile;
  }

  function raycastTileOnSurface(surface) {
    if (!roomData?.roomDims) return null;
    const { W, D, hw, hd, wallY0, wallRows } = getRoomSurfaceDims();
    if (surface === 'back_wall') {
      _backWallPlane.constant = hd;
      if (!raycaster.ray.intersectPlane(_backWallPlane, _tmpHit)) return null;
      const col = Math.max(0, Math.min(W - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.x, -hw, hw - 0.001) + hw)));
      const row = Math.max(0, Math.min(wallRows - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.y - wallY0, 0, wallRows - 0.001))));
      const minPos = +(-hw + col).toFixed(2);
      return { surface: 'back_wall', col, row, minPos, maxPos: +(minPos + 1).toFixed(2), minY: row, maxY: row + 1 };
    }
    if (surface === 'left_wall') {
      _leftWallPlane.constant = hw;
      if (!raycaster.ray.intersectPlane(_leftWallPlane, _tmpHit)) return null;
      const col = Math.max(0, Math.min(D - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.z, -hd, hd - 0.001) + hd)));
      const row = Math.max(0, Math.min(wallRows - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.y - wallY0, 0, wallRows - 0.001))));
      const minPos = +(-hd + col).toFixed(2);
      return { surface: 'left_wall', col, row, minPos, maxPos: +(minPos + 1).toFixed(2), minY: row, maxY: row + 1 };
    }
    if (!raycaster.ray.intersectPlane(floorPlane, _tmpHit)) return null;
    const col = Math.max(0, Math.min(W - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.x, -hw, hw - 0.001) + hw)));
    const row = Math.max(0, Math.min(D - 1, Math.floor(THREE.MathUtils.clamp(_tmpHit.z, -hd, hd - 0.001) + hd)));
    const minX = +(-hw + col).toFixed(2);
    const minZ = +(-hd + row).toFixed(2);
    return { surface: 'floor', col, row, minX, maxX: +(minX + 1).toFixed(2), minZ, maxZ: +(minZ + 1).toFixed(2) };
  }

  function makeRegionFromTiles(tileA, tileB) {
    if (!tileA) return null;
    const b = tileB && tileB.surface === tileA.surface ? tileB : tileA;
    const { W, D, wallRows } = getRoomSurfaceDims();
    if (tileA.surface === 'back_wall' || tileA.surface === 'left_wall') {
      const minPos = +Math.min(tileA.minPos, b.minPos).toFixed(2);
      const maxPos = +Math.max(tileA.maxPos, b.maxPos).toFixed(2);
      const minY = +Math.min(tileA.minY, b.minY).toFixed(2);
      const maxY = +Math.max(tileA.maxY, b.maxY).toFixed(2);
      const w = +(maxPos - minPos).toFixed(2);
      const h = +(maxY - minY).toFixed(2);
      const fullW = tileA.surface === 'back_wall' ? W : D;
      return {
        surface: tileA.surface,
        minPos,
        maxPos,
        minY,
        maxY,
        w,
        h,
        centerPos: +((minPos + maxPos) * 0.5).toFixed(2),
        centerY: +((minY + maxY) * 0.5).toFixed(2),
        wholeSurface: w >= fullW - 0.05 && h >= wallRows - 0.05,
      };
    }
    const minX = +Math.min(tileA.minX, b.minX).toFixed(2);
    const maxX = +Math.max(tileA.maxX, b.maxX).toFixed(2);
    const minZ = +Math.min(tileA.minZ, b.minZ).toFixed(2);
    const maxZ = +Math.max(tileA.maxZ, b.maxZ).toFixed(2);
    const w = +(maxX - minX).toFixed(2);
    const d = +(maxZ - minZ).toFixed(2);
    return {
      surface: 'floor',
      minX,
      maxX,
      minZ,
      maxZ,
      w,
      d,
      cx: +((minX + maxX) * 0.5).toFixed(2),
      cz: +((minZ + maxZ) * 0.5).toFixed(2),
      wholeSurface: w >= W - 0.05 && d >= D - 0.05,
    };
  }

  function selectWholeSurface(surface) {
    if (!roomData?.roomDims || !isEditableRoomKey()) return null;
    const isOpenAir = roomData?.spaceMode === 'open_air';
    if (isOpenAir && (surface === 'back_wall' || surface === 'left_wall')) return null;
    const { W, D, hw, hd, wallRows } = getRoomSurfaceDims();
    if (surface === 'back_wall') {
      setSelectedRegion({ surface: 'back_wall', minPos: -hw, maxPos: hw, minY: 0, maxY: wallRows, wholeSurface: true });
    } else if (surface === 'left_wall') {
      setSelectedRegion({ surface: 'left_wall', minPos: -hd, maxPos: hd, minY: 0, maxY: wallRows, wholeSurface: true });
    } else {
      setSelectedRegion({ surface: 'floor', minX: -hw, maxX: hw, minZ: -hd, maxZ: hd, wholeSurface: true });
    }
    return selectedRegion ? { ...selectedRegion } : null;
  }

  function updateHoverTileMesh(tile) {
    if (!hoverTileMesh) return;
    if (!tile) { hoverTileMesh.visible = false; return; }
    const { hw, hd, wallY0 } = getRoomSurfaceDims();
    if (tile.surface === 'back_wall') {
      hoverTileMesh.rotation.set(0, 0, 0);
      hoverTileMesh.position.set((tile.minPos + tile.maxPos) * 0.5, wallY0 + (tile.minY + tile.maxY) * 0.5, -hd + 0.068);
    } else if (tile.surface === 'left_wall') {
      hoverTileMesh.rotation.set(0, Math.PI / 2, 0);
      hoverTileMesh.position.set(-hw + 0.068, wallY0 + (tile.minY + tile.maxY) * 0.5, (tile.minPos + tile.maxPos) * 0.5);
    } else {
      const cx = (tile.minX + tile.maxX) * 0.5;
      const cz = (tile.minZ + tile.maxZ) * 0.5;
      hoverTileMesh.rotation.set(-Math.PI / 2, 0, 0);
      hoverTileMesh.position.set(cx, sampleFloorY(cx, cz) + 0.032, cz);
    }
    hoverTileMesh.visible = true;
  }

  function setSelectedRegion(rect) {
    if (!rect || !roomData?.roomDims) {
      selectedRegion = null;
      regionAnchorTile = null;
      draggingRegion = null;
      lastTileTap = null;
      rebuildRegionOverlay();
      if (onRegionChange) onRegionChange(null);
      return;
    }
    const { W, D, hw, hd, wallRows } = getRoomSurfaceDims();
    const surface = ['floor', 'back_wall', 'left_wall'].includes(rect.surface) ? rect.surface : 'floor';
    if (surface === 'back_wall' || surface === 'left_wall') {
      const hSpan = surface === 'back_wall' ? hw : hd;
      const fullW = surface === 'back_wall' ? W : D;
      const p1 = THREE.MathUtils.clamp(Number(rect.minPos), -hSpan, hSpan);
      const p2 = THREE.MathUtils.clamp(Number(rect.maxPos), -hSpan, hSpan);
      const y1 = THREE.MathUtils.clamp(Number(rect.minY), 0, wallRows);
      const y2 = THREE.MathUtils.clamp(Number(rect.maxY), 0, wallRows);
      const minPos = +Math.min(p1, p2).toFixed(2);
      const maxPos = +Math.max(p1, p2).toFixed(2);
      const minY = +Math.min(y1, y2).toFixed(2);
      const maxY = +Math.max(y1, y2).toFixed(2);
      const w = +(maxPos - minPos).toFixed(2);
      const h = +(maxY - minY).toFixed(2);
      selectedRegion = (w < 0.8 || h < 0.8) ? null : {
        surface, minPos, maxPos, minY, maxY, w, h,
        centerPos: +((minPos + maxPos) * 0.5).toFixed(2),
        centerY: +((minY + maxY) * 0.5).toFixed(2),
        wholeSurface: Boolean(rect.wholeSurface) || (w >= fullW - 0.05 && h >= wallRows - 0.05),
      };
    } else {
      const x1 = THREE.MathUtils.clamp(Number(rect.minX), -hw, hw);
      const x2 = THREE.MathUtils.clamp(Number(rect.maxX), -hw, hw);
      const z1 = THREE.MathUtils.clamp(Number(rect.minZ), -hd, hd);
      const z2 = THREE.MathUtils.clamp(Number(rect.maxZ), -hd, hd);
      const minX = +Math.min(x1, x2).toFixed(2);
      const maxX = +Math.max(x1, x2).toFixed(2);
      const minZ = +Math.min(z1, z2).toFixed(2);
      const maxZ = +Math.max(z1, z2).toFixed(2);
      const w = +(maxX - minX).toFixed(2);
      const d = +(maxZ - minZ).toFixed(2);
      selectedRegion = (w < 0.8 || d < 0.8) ? null : {
        surface, minX, maxX, minZ, maxZ, w, d,
        cx: +((minX + maxX) * 0.5).toFixed(2),
        cz: +((minZ + maxZ) * 0.5).toFixed(2),
        wholeSurface: Boolean(rect.wholeSurface) || (w >= W - 0.05 && d >= D - 0.05),
      };
    }
    regionAnchorTile = null;
    draggingRegion = null;
    rebuildRegionOverlay();
    if (onRegionChange) onRegionChange(selectedRegion ? { ...selectedRegion } : null);
  }

  function clearSelectedRegion() {
    setSelectedRegion(null);
  }

  function setRegionSelectMode(on) {
    regionSelectMode = !!on && isEditableRoomKey();
    regionAnchorTile = null;
    draggingRegion = null;
    lastTileTap = null;
    if (renderer?.domElement) {
      renderer.domElement.style.cursor = regionSelectMode ? 'crosshair' : '';
    }
    rebuildEditGridOverlay();
    rebuildRegionOverlay();
  }

  function clearGardenAndPet() {
    if (gardenGroupData) {
      if (gardenGroupData.group && scene) scene.remove(gardenGroupData.group);
      try { gardenGroupData.dispose(); } catch {}
      gardenGroupData = null;
    }
    if (petStationData) {
      if (petStationData.group && scene) scene.remove(petStationData.group);
      try { petStationData.dispose(); } catch {}
      petStationData = null;
    }
    if (petEntity) {
      if (petEntity.mesh && scene) scene.remove(petEntity.mesh);
      try { petEntity.mesh?.userData?.disposePet?.(); } catch {}
      removeOverheadDom(petEntity.dom);
      petEntity = null;
    }
  }

  let cabinStudyKeepsakeGroup = null;
  let lastStudyProgressVisual = null;

  function clearCabinStudyKeepsake() {
    if (cabinStudyKeepsakeGroup) {
      if (scene) scene.remove(cabinStudyKeepsakeGroup);
      disposeStudyKeepsakeGroup(cabinStudyKeepsakeGroup);
      cabinStudyKeepsakeGroup = null;
    }
  }

  function rebuildCabinStudyKeepsake() {
    clearCabinStudyKeepsake();
    if (!scene || currentRoomKind !== 'cabin' || !roomData || !lastStudyProgressVisual) return;
    const items = Array.isArray(roomData.items) ? roomData.items : [];
    const desk = items.find((it) => CABIN_DESK_TYPES.has(it.type));
    if (!desk) return;
    const grp = buildCabinStudyKeepsakeGroup(lastStudyProgressVisual);
    grp.position.set(Number(desk.x) || 0, 0.785, Number(desk.z) || 0);
    grp.rotation.y = Number(desk.rot) || 0;
    scene.add(grp);
    cabinStudyKeepsakeGroup = grp;
  }

  function clearRoomScene() {
    clearEditOverlays({ keepRegion: false });
    clearGardenAndPet();
    clearCabinStudyKeepsake();
    entryWalkAnim = null;
    selfAction = '';
    selfActionTime = 0;
    selfActionSeatMode = '';
    selfActionYOffset = 0;
    selfSnappedSeat = false;
    regionSelectMode = false;
    if (roomData) {
      if (roomData.group && scene) scene.remove(roomData.group);
      try { roomData.dispose(); } catch {}
      roomData = null;
    }
    clearAllClones();
    clearAllRemotes();
    selectedDecoId = null;
    if (decoSelectRing) decoSelectRing.visible = false;
  }

  function setClubGarden() {
    // 已移除花园玩法，仅保留社团宠物草坪与宠物小窝
    latestGardenPlots = [];
    if (gardenGroupData) {
      if (gardenGroupData.group && scene) scene.remove(gardenGroupData.group);
      try { gardenGroupData.dispose(); } catch {}
      gardenGroupData = null;
    }
  }

  function setClubPet(petData, { reaction = '', jump = false } = {}) {
    latestPetData = petData ? { ...petData } : null;
    if (petStationData) {
      if (petStationData.group && scene) scene.remove(petStationData.group);
      try { petStationData.dispose(); } catch {}
      petStationData = null;
    }
    if (!scene || !roomData?.yardMeta?.hasYard) {
      if (petEntity) {
        if (petEntity.mesh && scene) scene.remove(petEntity.mesh);
        try { petEntity.mesh?.userData?.disposePet?.(); } catch {}
        removeOverheadDom(petEntity.dom);
        petEntity = null;
      }
      return;
    }

    // 室外宠物小屋与水碗/粮碗实时同步（喂水喂粮立刻能看到水位与粮堆变化！）
    petStationData = buildOutdoorPetStationGroup(latestPetData, roomData.yardMeta);
    scene.add(petStationData.group);
    shadowDirty = true;

    if (!latestPetData) {
      if (petEntity) {
        if (petEntity.mesh && scene) scene.remove(petEntity.mesh);
        try { petEntity.mesh?.userData?.disposePet?.(); } catch {}
        removeOverheadDom(petEntity.dom);
        petEntity = null;
      }
      return;
    }

    const needRebuild = !petEntity || petEntity.species !== latestPetData.species || petEntity.coat !== latestPetData.coat;
    if (needRebuild) {
      const keepX = petEntity ? petEntity.x : (roomData.yardMeta.petStationPos.x - 0.9);
      const keepZ = petEntity ? petEntity.z : (roomData.yardMeta.petStationPos.z + 1.05);
      const keepYaw = petEntity ? petEntity.yaw : -0.6;
      if (petEntity) {
        if (petEntity.mesh && scene) scene.remove(petEntity.mesh);
        try { petEntity.mesh?.userData?.disposePet?.(); } catch {}
        removeOverheadDom(petEntity.dom);
      }
      const spot = findFreeSpot({ x: keepX, z: keepZ }, 23);
      const mesh = buildClubPetMesh(latestPetData);
      mesh.position.set(spot.x, sampleFloorY(spot.x, spot.z), spot.z);
      mesh.rotation.y = keepYaw;
      scene.add(mesh);

      const dom = makeOverheadDom('pet');
      dom.wrap.style.pointerEvents = 'auto';
      dom.wrap.style.cursor = 'pointer';
      bindQuickTap(dom.wrap, () => {
        if (onInteractTarget && latestPetData) {
          onInteractTarget({
            id: '__club_pet',
            kind: 'club_pet',
            title: `${latestPetData.speciesIcon || ''} 照顾「${latestPetData.name}」`,
            icon: latestPetData.speciesIcon || '',
            short: latestPetData.name,
          });
        }
      });

      petEntity = {
        data: latestPetData,
        species: latestPetData.species,
        coat: latestPetData.coat,
        mesh,
        dom,
        x: spot.x,
        z: spot.z,
        yaw: keepYaw,
        walkPhase: 0,
        wagPhase: 0,
        hopTimer: 0,
        goal: null,
        pauseTimer: 2.2,
        bubbleTimer: 4.5,
        bubbleShowing: false,
        reactionText: '',
        reactionUntil: 0,
      };
    } else {
      petEntity.data = latestPetData;
    }

    petEntity.dom.tag.textContent = latestPetData.name;
    petEntity.dom.sign.style.display = 'none';

    if (jump || reaction) {
      petEntity.hopTimer = 0.95;
      petEntity.goal = null;
      petEntity.pauseTimer = 3.5;
      petEntity.yaw = Math.atan2(selfPos.x - petEntity.x, selfPos.z - petEntity.z);
      if (reaction) {
        petEntity.reactionText = reaction;
        petEntity.reactionUntil = performance.now() + 5800;
      }
    }
  }

  function clearAllClones() {
    for (const c of clones.values()) {
      if (c.mesh && scene) scene.remove(c.mesh);
      if (c.halo && scene) scene.remove(c.halo);
      removeOverheadDom(c.dom);
    }
    clones.clear();
  }

  function clearAllRemotes() {
    for (const r of remotes.values()) {
      if (r.mesh && scene) scene.remove(r.mesh);
      removeOverheadDom(r.dom);
    }
    remotes.clear();
  }

  function isBlocked(x, z, pad = 0.42) {
    if (!roomData) return false;
    const b = roomData.bounds;
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return true;
    for (const c of roomData.colliders) {
      if (Math.abs(x - c.x) < c.hw + pad && Math.abs(z - c.z) < c.hd + pad) return true;
    }
    return false;
  }

  function findFreeSpot(anchor, seed = 1) {
    if (!isBlocked(anchor.x, anchor.z, 0.48)) return { x: anchor.x, z: anchor.z };
    for (let r = 0.8; r <= 5.6; r += 0.8) {
      for (let i = 0; i < 8; i++) {
        const a = ((seed * 1.37) + i * (Math.PI / 4));
        const tx = anchor.x + Math.cos(a) * r;
        const tz = anchor.z + Math.sin(a) * r;
        if (!isBlocked(tx, tz, 0.48)) return { x: tx, z: tz };
      }
    }
    return { x: roomData?.spawnPoint?.x || 0, z: roomData?.spawnPoint?.z || 3.2 };
  }

  function loadPlaza(plazaClones = []) {
    ensureInit();
    editMode = false;
    currentRoomKey = 'plaza';
    currentClubInfo = null;
    currentRoomMeta = null;
    currentRoomKind = 'hall';
    currentRoomCount = 0;
    syncMoodAndQuality(true);
    clearRoomScene();

    roomData = buildVirtualPlazaScene(treeShared);
    scene.add(roomData.group);

    camBaseH = 44;
    camMinW = 58.0;
    camZoom = 1.0;
    camYaw = Math.PI * 0.25;
    camPitch = 0.62;
    selfPos.set(roomData.spawnPoint.x, 0.13, roomData.spawnPoint.z);
    selfYaw = Math.PI;
    selfGoal = null;
    if (selfMesh) {
      selfMesh.position.copy(selfPos);
      selfMesh.rotation.y = selfYaw;
    }
    camTarget.set(0, -0.35, 0.2);
    followSelf = false;
    handleResize();
    setClones(plazaClones);
    if (onSendMove) onSendMove('vjoin', currentRoomKey, selfPos.x, selfPos.z, selfYaw);
  }

  function cancelEntryWalkAnim({ snapInside = true } = {}) {
    if (!entryWalkAnim) return;
    const ed = entryWalkAnim.ed;
    entryWalkAnim = null;
    if (ed?.pivot) ed.pivot.rotation.y = ed.closedYaw || 0;
    if (snapInside && ed && selfPos.z < ed.doorZ + 0.55) {
      selfPos.set(ed.insideX, sampleFloorY(ed.insideX, ed.insideZ), ed.insideZ);
      selfYaw = ed.settleYaw ?? -0.42;
    }
    if (selfMesh) {
      selfMesh.position.copy(selfPos);
      selfMesh.rotation.y = selfYaw;
      if (selfMesh.userData?.limbs) resetNeutralPose(selfMesh.userData.limbs);
    }
    shadowDirty = true;
  }

  function applyEntryWalkPose(anim) {
    if (!anim?.ed) return;
    const ed = anim.ed;
    const t = Math.max(0, Number(anim.elapsed) || 0);
    const smoothstep = (a, b, x) => {
      const u = THREE.MathUtils.clamp((x - a) / Math.max(0.001, b - a), 0, 1);
      return u * u * (3 - 2 * u);
    };
    // 门扇角度：0.00-0.34s 顺滑推开 → 0.34-0.96s 保持敞开 → 0.96-1.36s 柔和带上门
    let doorYaw = ed.closedYaw || 0;
    if (t < 0.34) {
      const u = THREE.MathUtils.clamp(t / 0.34, 0, 1);
      const easeOut = 1 - Math.pow(1 - u, 3);
      doorYaw = (ed.closedYaw || 0) + ((ed.openYaw ?? -1.36) - (ed.closedYaw || 0)) * easeOut;
    } else if (t < 0.96) {
      doorYaw = ed.openYaw ?? -1.36;
    } else {
      const s = smoothstep(0.96, 1.36, t);
      doorYaw = (ed.openYaw ?? -1.36) + ((ed.closedYaw || 0) - (ed.openYaw ?? -1.36)) * s;
    }
    if (ed.pivot) ed.pivot.rotation.y = doorYaw;

    // 人物跨过门槛走进玄关欢迎门垫前：0.16-0.98s 迈步走入 → 0.94-1.24s 微笑微转向室内中心
    const walkU = THREE.MathUtils.clamp((t - 0.16) / 0.82, 0, 1);
    const walkS = walkU * walkU * (3 - 2 * walkU);
    const px = ed.outsideX + (ed.insideX - ed.outsideX) * walkS;
    const pz = ed.outsideZ + (ed.insideZ - ed.outsideZ) * walkS;
    const py = sampleFloorY(px, pz);
    selfPos.set(px, py, pz);
    const turnS = smoothstep(0.94, 1.24, t);
    selfYaw = (ed.settleYaw ?? -0.42) * turnS;
    if (selfMesh) {
      selfMesh.position.set(px, py, pz);
      selfMesh.rotation.y = selfYaw;
      if (selfMesh.userData?.limbs) {
        if (t >= 0.16 && t < 0.98) {
          selfWalkPhase = walkU * Math.PI * 3.6;
          applyStridePose(selfMesh.userData.limbs, selfWalkPhase, 0.62, false);
        } else {
          resetNeutralPose(selfMesh.userData.limbs);
        }
      }
    }
    shadowDirty = true;
  }

  function startEntryWalkAnim() {
    const ed = roomData?.entryDoor;
    if (!ed || !ed.pivot) {
      entryWalkAnim = null;
      return false;
    }
    selfGoal = null;
    selfInteractGoalKey = null;
    selfCurSpeed = 0;
    if (goalRing) goalRing.visible = false;
    entryWalkAnim = { elapsed: 0, total: 1.38, ed, paused: false };
    applyEntryWalkPose(entryWalkAnim);
    lastActivityMs = performance.now();
    return true;
  }

  // 单舞台热切换：支持「社团公共活动大厅」(roomMeta=null) 与「社员独立小屋」(roomMeta={id,...})
  // 切换瞬间彻底 dispose 旧房间显存；社团内 AI 虚拟人（含公共 AI 管家）严格仅存在于公共大厅！
  function loadClubRoom(clubInfo, roomMeta = null, roomLayoutIn = null, hallClones = [], extra = {}) {
    ensureInit();
    editMode = false;
    const isCabin = Boolean(roomMeta && Number(roomMeta.id) > 0);
    currentRoomKind = isCabin ? 'cabin' : 'hall';
    currentRoomMeta = isCabin ? { ...roomMeta } : null;
    currentRoomCount = Math.max(0, Number(extra.roomCount ?? clubInfo.roomCount ?? 0) || 0);
    currentRoomKey = isCabin ? `club:${clubInfo.id}:r:${roomMeta.id}` : `club:${clubInfo.id}`;
    currentClubInfo = clubInfo;
    syncMoodAndQuality();
    clearRoomScene();

    const rawLayout = roomLayoutIn || (isCabin ? roomMeta.roomLayout : clubInfo.roomLayout) || {};
    const tplId = (isCabin ? roomMeta.templateId : clubInfo.templateId) || rawLayout.templateId || (isCabin ? 'cozy_wood_home' : 'buaa_classic');
    const layout = cloneLayoutObj({
      ...rawLayout,
      templateId: tplId,
      sizeTier: rawLayout.sizeTier || (isCabin ? (roomMeta.sizeTier || 'XS') : 'M'),
      ...(Array.isArray(extra.customItems) ? { items: extra.customItems } : {}),
    });

    // 屋子不设名称与标语，保持干净 3D 空间
    layout.slogan = '';
    roomData = buildClassroomScene(tplId, layout, clubInfo, treeShared, {
      roomKind: currentRoomKind,
      roomTitle: '',
      roomCount: currentRoomCount,
    });
    scene.add(roomData.group);
    draftItems = roomData.items.map((x) => ({ ...x }));
    draftLayout = cloneLayoutObj({
      ...layout,
      templateId: roomData.templateId,
      sizeTier: roomData.sizeTier || layout.sizeTier || (isCabin ? 'XS' : 'M'),
      items: draftItems,
      ...(roomData.customProps?.length ? { customProps: roomData.customProps } : {}),
    });

    const dims = roomData.roomDims || { camBaseH: 19.8, camMinW: 24.4 };
    camBaseH = dims.camBaseH;
    camMinW = dims.camMinW;
    if (currentRoomKind === 'cabin') cabinLightOverride = 'auto';
    syncMoodAndQuality();
    camZoom = 1.0;
    camYaw = Math.PI * 0.25;
    camPitch = 0.62;
    selfPos.set(roomData.spawnPoint.x, sampleFloorY(roomData.spawnPoint.x, roomData.spawnPoint.z), roomData.spawnPoint.z);
    selfYaw = roomData.entryDoor ? (roomData.entryDoor.settleYaw ?? -0.42) : Math.PI;
    selfGoal = null;
    if (selfMesh) {
      selfMesh.position.copy(selfPos);
      selfMesh.rotation.y = selfYaw;
    }
    startEntryWalkAnim();
    camTarget.set(dims.camTargetX ?? -0.9, 0.85, dims.camTargetZ ?? -0.2);
    followSelf = false;
    handleResize();
    // 严格遵守：社团内 AI 虚拟人（成员分身 + 公共 AI 管家）只存在于公共大厅，社员私人小屋内为 0 位 AI！
    setClones(isCabin ? [] : hallClones);
    if (!isCabin) {
      setClubGarden(Array.isArray(extra.gardenPlots) ? extra.gardenPlots : latestGardenPlots);
      setClubPet(extra.petData !== undefined ? extra.petData : latestPetData);
    }
    if (onSendMove) onSendMove('vjoin', currentRoomKey, selfPos.x, selfPos.z, selfYaw);
  }

  function loadClubClassroom(clubInfo, clubClones = [], customItems = null, extra = {}) {
    loadClubRoom(clubInfo, null, clubInfo?.roomLayout || null, clubClones, { ...extra, customItems });
  }

  function loadPersonalCabin(cabinMeta = null, roomLayoutIn = null) {
    ensureInit();
    editMode = false;
    const meta = cabinMeta ? { ...cabinMeta } : { id: 0, templateId: 'cozy_wood_home', sizeTier: 'XS', roomLayout: {} };
    const cid = Number(meta.id || 0);
    currentRoomKind = 'cabin';
    currentRoomMeta = meta;
    currentRoomCount = 0;
    currentRoomKey = cid > 0 ? `cabin:${cid}` : 'cabin:preview';
    const rawLayout = roomLayoutIn || meta.roomLayout || {};
    const tplId = meta.templateId || rawLayout.templateId || 'cozy_wood_home';
    currentClubInfo = { id: 0, name: '', accent: '#e6b868', templateId: tplId, roomLayout: rawLayout };
    clearRoomScene();

    const layout = cloneLayoutObj({
      ...rawLayout,
      templateId: tplId,
      sizeTier: rawLayout.sizeTier || meta.sizeTier || 'XS',
    });
    layout.slogan = '';
    roomData = buildClassroomScene(tplId, layout, currentClubInfo, treeShared, {
      roomKind: 'cabin',
      roomTitle: '',
      roomCount: 0,
    });
    scene.add(roomData.group);
    draftItems = roomData.items.map((x) => ({ ...x }));
    draftLayout = cloneLayoutObj({
      ...layout,
      templateId: roomData.templateId,
      sizeTier: roomData.sizeTier || layout.sizeTier || 'XS',
      items: draftItems,
      ...(roomData.customProps?.length ? { customProps: roomData.customProps } : {}),
    });

    const dims = roomData.roomDims || { camBaseH: 15.6, camMinW: 18.8 };
    camBaseH = dims.camBaseH;
    camMinW = dims.camMinW;
    cabinLightOverride = 'auto';
    syncMoodAndQuality(true);
    camZoom = 1.0;
    camYaw = Math.PI * 0.25;
    camPitch = 0.62;
    selfPos.set(roomData.spawnPoint.x, sampleFloorY(roomData.spawnPoint.x, roomData.spawnPoint.z), roomData.spawnPoint.z);
    selfYaw = roomData.entryDoor ? (roomData.entryDoor.settleYaw ?? -0.42) : Math.PI;
    selfGoal = null;
    if (selfMesh) {
      selfMesh.position.copy(selfPos);
      selfMesh.rotation.y = selfYaw;
    }
    startEntryWalkAnim();
    camTarget.set(dims.camTargetX ?? -0.35, 0.80, dims.camTargetZ ?? -0.10);
    followSelf = false;
    handleResize();
    setClones([]);
    rebuildCabinStudyKeepsake();
    if (cid > 0 && onSendMove) onSendMove('vjoin', currentRoomKey, selfPos.x, selfPos.z, selfYaw);
  }

  function loadStudyRoom(roomKey, cfg = {}) {
    ensureInit();
    editMode = false;
    currentRoomKind = 'study';
    currentRoomKey = String(roomKey || 'study:pub:general:1');
    currentClubInfo = null;
    currentRoomMeta = null;
    currentRoomCount = 0;
    syncMoodAndQuality();
    clearRoomScene();

    roomData = buildStudyRoomScene(cfg);
    scene.add(roomData.group);

    const dims = roomData.roomDims || { camBaseH: 18.8, camMinW: 22.8, camTargetX: -0.35, camTargetZ: 0.1 };
    camBaseH = dims.camBaseH;
    camMinW = dims.camMinW;
    syncMoodAndQuality();
    camZoom = 1.0;
    camYaw = Math.PI * 0.25;
    camPitch = 0.62;
    selfPos.set(roomData.spawnPoint.x, sampleFloorY(roomData.spawnPoint.x, roomData.spawnPoint.z), roomData.spawnPoint.z);
    selfYaw = Math.PI;
    selfGoal = null;
    if (selfMesh) {
      selfMesh.position.copy(selfPos);
      selfMesh.rotation.y = selfYaw;
    }
    camTarget.set(dims.camTargetX ?? -0.35, 0.72, dims.camTargetZ ?? 0.1);
    followSelf = false;
    handleResize();
    setClones([]);
    if (onSendMove) onSendMove('vjoin', currentRoomKey, selfPos.x, selfPos.z, selfYaw);
  }

  function setSelfStudyState(st) {
    selfStudyState = st ? { ...st } : null;
  }

  function setStudyProgressVisual(st) {
    lastStudyProgressVisual = st ? { ...st } : null;
    rebuildCabinStudyKeepsake();
  }

  function showStudyCheerFx(targetUserId) {
    const uid = Number(targetUserId || 0);
    const nowMs = performance.now();
    const myUid = Number(getMyUserId ? getMyUserId() : 0);
    if (uid > 0 && uid === myUid) {
      selfCheerUntil = nowMs + 3600;
      return true;
    }
    for (const r of remotes.values()) {
      if (Number(r.uid) === uid) {
        r.cheerUntil = nowMs + 3600;
        return true;
      }
    }
    return false;
  }

  function collectAvailableStudySeats() {
    if (Array.isArray(roomData?.studySeats) && roomData.studySeats.length) {
      return roomData.studySeats;
    }
    const out = [];
    const list = Array.isArray(roomData?.interactables) ? roomData.interactables : [];
    let idx = 0;
    for (const inter of list) {
      if (!inter || !Array.isArray(inter.seats) || !inter.seats.length) continue;
      if (inter.kind !== 'seat_spot' && inter.decoType !== 'coffee_bar') continue;
      for (const s of inter.seats) {
        idx++;
        const sx = Number(s?.x);
        const sz = Number(s?.z);
        if (!Number.isFinite(sx) || !Number.isFinite(sz)) continue;
        out.push({
          seatId: s.seatId || `${inter.itemId || 'seat'}_${idx}`,
          x: sx,
          y: Number(s.y ?? sampleFloorY(sx, sz)),
          z: sz,
          yaw: Number(s.yaw ?? inter.rot) || 0,
          seatMode: s.seatMode === 'piano' ? 'piano' : 'study_desk',
          label: s.label || inter.title || `自习座 ${idx}`,
          exitX: Number.isFinite(Number(s.exitX)) ? Number(s.exitX) : sx,
          exitZ: Number.isFinite(Number(s.exitZ)) ? Number(s.exitZ) : sz + 0.55,
        });
      }
    }
    return out;
  }

  function sitOnStudySeat(seatId = '', { nearUserId = 0 } = {}) {
    const seats = collectAvailableStudySeats();
    if (!seats.length) return null;
    const isSeatOccupied = (s) => {
      for (const r of remotes.values()) {
        if (Math.hypot((r.x || 0) - s.x, (r.z || 0) - s.z) < 0.78) return true;
      }
      return false;
    };
    let chosen = null;
    if (seatId) {
      const exact = seats.find((s) => s.seatId === seatId);
      if (exact && !isSeatOccupied(exact)) chosen = exact;
    }
    if (!chosen && nearUserId > 0) {
      let targetPos = null;
      for (const r of remotes.values()) {
        if (Number(r.uid) === Number(nearUserId)) { targetPos = { x: r.x, z: r.z }; break; }
      }
      if (targetPos) {
        const free = seats.filter((s) => !isSeatOccupied(s));
        free.sort((a, b) => Math.hypot(a.x - targetPos.x, a.z - targetPos.z) - Math.hypot(b.x - targetPos.x, b.z - targetPos.z));
        chosen = free[0] || null;
      }
    }
    if (!chosen) {
      const free = seats.filter((s) => !isSeatOccupied(s));
      free.sort((a, b) => Math.hypot(a.x - selfPos.x, a.z - selfPos.z) - Math.hypot(b.x - selfPos.x, b.z - selfPos.z));
      chosen = free[0] || seats[0];
    }
    if (!chosen) return null;
    setSelfAction('sit', {
      seatMode: chosen.seatMode || 'study_desk',
      snapPos: { x: chosen.x, z: chosen.z, yaw: chosen.yaw },
      exitPos: { x: chosen.exitX, z: chosen.exitZ },
    });
    if (onSendMove) onSendMove('vmv', currentRoomKey, selfPos.x, selfPos.z, selfYaw, 'sit');
    return chosen;
  }

  function applyClassroomBlueprint(nextLayoutIn, { selectId = null } = {}) {
    if (!currentClubInfo) return;
    const keepPos = selfPos.clone();
    const keepYaw = selfYaw;
    const prevClones = currentRoomKind === 'cabin' ? [] : [...cloneDataList];
    const nextLayout = cloneLayoutObj(nextLayoutIn);
    const fallbackTpl = currentRoomKind === 'cabin'
      ? (currentRoomMeta?.templateId || 'haitang_salon')
      : (currentClubInfo.templateId || 'buaa_classic');
    const nextTpl = nextLayout.templateId || fallbackTpl;
    if (currentRoomKind === 'cabin' && currentRoomMeta) {
      currentRoomMeta = { ...currentRoomMeta, templateId: nextTpl, roomLayout: nextLayout };
    } else {
      currentClubInfo = { ...currentClubInfo, templateId: nextTpl, roomLayout: nextLayout };
    }
    if (roomData) {
      if (roomData.group && scene) scene.remove(roomData.group);
      try { roomData.dispose(); } catch {}
      roomData = null;
    }
    nextLayout.slogan = '';
    roomData = buildClassroomScene(nextTpl, nextLayout, currentClubInfo, treeShared, {
      roomKind: currentRoomKind,
      roomTitle: '',
      roomCount: currentRoomCount,
    });
    scene.add(roomData.group);
    draftItems = roomData.items.map((x) => ({ ...x }));
    draftLayout = cloneLayoutObj({
      ...nextLayout,
      templateId: roomData.templateId,
      sizeTier: roomData.sizeTier || nextLayout.sizeTier || (currentRoomKind === 'cabin' ? 'XS' : 'M'),
      items: draftItems,
      ...(roomData.customProps?.length ? { customProps: roomData.customProps } : { customProps: [] }),
    });

    const dims = roomData.roomDims || { camBaseH: 19.8, camMinW: 24.4 };
    camBaseH = dims.camBaseH;
    camMinW = dims.camMinW;
    if (currentRoomKind === 'cabin' && nextLayoutIn?.templateId) cabinLightOverride = 'auto';
    syncMoodAndQuality();
    handleResize();

    selfPos.copy(keepPos);
    if (isBlocked(selfPos.x, selfPos.z, 0.42)) {
      const f = findFreeSpot(roomData.spawnPoint, 1);
      selfPos.set(f.x, sampleFloorY(f.x, f.z), f.z);
    } else {
      selfPos.y = sampleFloorY(selfPos.x, selfPos.z);
    }
    selfYaw = keepYaw;
    if (selfMesh) selfMesh.position.copy(selfPos);
    if (selectId) selectedDecoId = selectId;
    if (selectedDecoId && !roomData.decoMeshes?.has(selectedDecoId)) selectedDecoId = null;
    editDirtyTransform = false;
    updateDecoSelectionRing();
    rebuildEditGridOverlay();
    rebuildRegionOverlay();
    setClones(prevClones);
    if (currentRoomKind === 'hall') {
      setClubGarden(latestGardenPlots);
      setClubPet(latestPetData);
    }
    if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
    if (onLayoutDraftChange) onLayoutDraftChange(draftItems, cloneLayoutObj(draftLayout));
  }

  function rebuildClassroomDraft(nextItems, nextTemplateId = null, nextSlogan = null, nextCustomProps = null) {
    if (!currentClubInfo) return;
    const base = draftLayout ? cloneLayoutObj(draftLayout) : cloneLayoutObj(currentClubInfo.roomLayout || {});
    if (nextTemplateId) base.templateId = nextTemplateId;
    if (nextSlogan !== null) base.slogan = nextSlogan;
    if (Array.isArray(nextItems)) base.items = nextItems;
    if (Array.isArray(nextCustomProps)) base.customProps = nextCustomProps;
    applyClassroomBlueprint(base);
  }

  function setSizeTierDraft(nextTierId) {
    if (!currentClubInfo) return;
    const tier = getRoomSizeTier(nextTierId, currentRoomKind);
    const hw = +(tier.w * 0.5 - 0.20).toFixed(2);
    const hd = +(tier.d * 0.5 - 0.20).toFixed(2);
    const base = draftLayout ? cloneLayoutObj(draftLayout) : cloneLayoutObj(currentClubInfo.roomLayout || {});
    base.sizeTier = tier.id;
    base.items = (base.items || []).map((it) => ({
      ...it,
      x: +Math.max(-hw, Math.min(hw, Number(it.x) || 0)).toFixed(2),
      z: +Math.max(-hd, Math.min(hd, Number(it.z) || 0)).toFixed(2),
    }));
    if (Array.isArray(base.customProps)) {
      base.customProps = base.customProps.map((cp) => ({
        ...cp,
        x: +Math.max(-hw, Math.min(hw, Number(cp.x) || 0)).toFixed(2),
        z: +Math.max(-hd, Math.min(hd, Number(cp.z) || 0)).toFixed(2),
      }));
    }
    if (Array.isArray(base.zones)) {
      base.zones = base.zones.map((z) => {
        const zw = Math.min(Number(z.w) || 2.4, tier.w - 0.24);
        const zd = Math.min(Number(z.d) || 2.1, tier.d - 0.24);
        const mx = Math.max(0.04, tier.w * 0.5 - zw * 0.5 - 0.04);
        const mz = Math.max(0.04, tier.d * 0.5 - zd * 0.5 - 0.04);
        return { ...z, w: +zw.toFixed(2), d: +zd.toFixed(2), x: +Math.max(-mx, Math.min(mx, Number(z.x) || 0)).toFixed(2), z: +Math.max(-mz, Math.min(mz, Number(z.z) || 0)).toFixed(2) };
      });
    }
    if (Array.isArray(base.partitions)) {
      base.partitions = base.partitions.map((p) => ({
        ...p,
        len: +Math.min(Number(p.len) || 2.6, tier.w - 1.8).toFixed(2),
        x: +Math.max(-hw + 0.3, Math.min(hw - 0.3, Number(p.x) || 0)).toFixed(2),
        z: +Math.max(-hd + 0.3, Math.min(hd - 0.3, Number(p.z) || 0)).toFixed(2),
      }));
    }
    if (base.shell && typeof base.shell === 'object') {
      if (Array.isArray(base.shell.windows)) {
        base.shell.windows = base.shell.windows.map((w) => {
          const span = w.wall === 'back_wall' ? tier.w : tier.d;
          const ww = Math.min(Number(w.width ?? w.w) || 2.0, Math.max(0.9, span - 1.2));
          const maxP = Math.max(0.2, span * 0.5 - ww * 0.5 - 0.35);
          return { ...w, width: +ww.toFixed(2), pos: +Math.max(-maxP, Math.min(maxP, Number(w.pos) || 0)).toFixed(2) };
        });
      }
      if (Array.isArray(base.shell.wallPanels)) {
        base.shell.wallPanels = base.shell.wallPanels.map((wp) => {
          const span = wp.wall === 'back_wall' ? tier.w : tier.d;
          const ww = Math.min(Number(wp.w) || 2.0, Math.max(0.8, span - 0.4));
          const maxP = Math.max(0.1, span * 0.5 - ww * 0.5 - 0.1);
          return { ...wp, w: +ww.toFixed(2), pos: +Math.max(-maxP, Math.min(maxP, Number(wp.pos) || 0)).toFixed(2) };
        });
      }
      delete base.shell.ceilingItems;
      delete base.shell.ceilingStyle;
    }
    applyClassroomBlueprint(base);
  }

  function setClones(list) {
    cloneDataList.length = 0;
    if (Array.isArray(list)) cloneDataList.push(...list);
    if (!scene || !roomData) return;

    const myUid = Number(getMyUserId ? getMyUserId() : 0);
    const liveRemoteUids = new Set();
    for (const r of remotes.values()) {
      if (Number(r.uid) > 0) liveRemoteUids.add(Number(r.uid));
    }
    const wanted = new Set();
    const anchors = currentRoomKey === 'plaza'
      ? (roomData.recruitAnchors || [])
      : (roomData.roamAnchors || []);
    const roamPool = roomData.roamAnchors || anchors;

    cloneDataList.forEach((cd, idx) => {
      // 虚拟的我与真实的我互斥：本人与同房真实在线玩家的个人 AI 分身绝不同时出现在 3D 场景
      if (cd.kind !== 'butler' && Number(cd.ownerId) > 0) {
        const oid = Number(cd.ownerId);
        if ((myUid > 0 && oid === myUid) || liveRemoteUids.has(oid)) return;
      }
      const key = cd.cloneKey || `${cd.kind}_${cd.clubId || 0}_${cd.ownerId}`;
      wanted.add(key);
      if (clones.has(key)) {
        const ex = clones.get(key);
        ex.data = cd;
        updateCloneSign(ex, myUid);
        return;
      }
      const h = deterministicHash(key);
      const pool = cd.kind === 'recruit' && anchors.length ? anchors : roamPool;
      // 多个社团 AI 机器人按序号错落驻守大厅迎宾区，各有独立穿搭与光环配色
      let baseAnchor;
      if (cd.kind === 'butler') {
        const bIdx = Number(cd.botIndex || 0);
        const mx = Math.min(2.8, (roomData.bounds?.maxX || 5.0) * 0.34);
        const mz = Math.min(1.8, (roomData.bounds?.maxZ || 3.8) * 0.24);
        const botSpots = [
          { x: mx,         z: mz },
          { x: -mx * 0.85, z: mz * 0.6 },
          { x: 0.2,        z: -mz * 0.9 },
          { x: mx * 0.9,   z: -mz * 0.8 },
          { x: -mx * 0.9,  z: -mz * 0.7 },
          { x: 0.0,        z: mz * 1.15 },
          { x: mx * 0.52,  z: 0.0 },
          { x: -mx * 0.52, z: 0.0 },
        ];
        baseAnchor = botSpots[bIdx % botSpots.length];
      } else {
        baseAnchor = pool.length ? pool[(idx + 2) % pool.length] : { x: 0, z: 0 };
      }
      const start = findFreeSpot({
        x: baseAnchor.x + (cd.kind === 'butler' ? 0 : (((h & 3) - 1.5) * 0.35)),
        z: baseAnchor.z + (cd.kind === 'butler' ? 0 : ((((h >> 3) & 3) - 1.5) * 0.35)),
      }, h);

      const outfitIdx = (cd.kind === 'butler' || cd.isClubRecruit)
        ? (Number.isFinite(Number(cd.outfitId)) ? Math.max(0, Math.min(12, Number(cd.outfitId))) : ((3 + Number(cd.botIndex || 0) * 2) % 13))
        : (h % 13);
      const mesh = createPixelHuman3D({ ...getCampusOutfitById(outfitIdx) });
      mesh.position.set(start.x, 0.08, start.z);
      mesh.rotation.y = cd.kind === 'butler' ? (0.3 - Number(cd.botIndex || 0) * 0.35) : ((h % 628) / 100);
      mesh.userData.vcCloneKey = key;
      mesh.traverse((child) => { child.userData.vcCloneKey = key; });
      applyCampusPixelShading(mesh);
      scene.add(mesh);

      // 脚底淡淡冰青/暖金 AI 光环（社团 AI 机器人与官方纳新大使支持社团主题色）
      const haloGeo = new THREE.RingGeometry((cd.kind === 'butler' || cd.isClubRecruit) ? 0.44 : 0.42, (cd.kind === 'butler' || cd.isClubRecruit) ? 0.62 : 0.56, 22);
      const customBotCol = ((cd.kind === 'butler' || cd.isClubRecruit) && /^#[0-9a-fA-F]{6}$/.test(String(cd.clubAccent || '')))
        ? parseInt(cd.clubAccent.slice(1), 16)
        : 0xffcf54;
      const haloColor = cd.kind === 'butler' ? customBotCol : (cd.kind === 'recruit' ? (cd.isClubRecruit ? customBotCol : 0xffd458) : 0x6ce0ff);
      const haloMat = new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: (cd.kind === 'butler' || cd.isClubRecruit) ? 0.88 : 0.72, side: THREE.DoubleSide });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(start.x, 0.115, start.z);
      scene.add(halo);

      const domKind = cd.kind === 'butler' ? 'butler' : (cd.kind === 'recruit' ? 'recruit' : 'clone');
      const dom = makeOverheadDom(domKind);
      dom.wrap.style.pointerEvents = 'auto';
      dom.wrap.style.cursor = 'pointer';
      bindQuickTap(dom.wrap, () => {
        if (onSelectClone) onSelectClone(cd);
      });

      const entity = {
        key,
        data: cd,
        mesh,
        halo,
        dom,
        x: start.x,
        z: start.z,
        homeX: start.x,
        homeZ: start.z,
        yaw: mesh.rotation.y,
        walkPhase: (h % 100) / 15,
        goal: null,
        pauseTimer: 1.5 + (h % 40) / 10,
        bubbleTimer: 6.0 + (idx % 5) * 2.5,
        // 首屏默认保持清爽无气泡遮挡，悬停或定时轻冒泡！
        bubbleShowing: false,
        bubbleStay: 4.2,
      };
      dom.wrap.addEventListener('pointerenter', () => { entity.hovered = true; });
      dom.wrap.addEventListener('pointerleave', () => { entity.hovered = false; });
      updateCloneSign(entity, myUid);
      clones.set(key, entity);

      // 异步加载真实玩家皮肤并换装
      if (cd.skin) {
        resolveSkinOutfit(cd.skin, h).then((outfit) => {
          if (!clones.has(key)) return;
          applyPixelHumanOutfit(entity.mesh, outfit);
          applyCampusPixelShading(entity.mesh);
        });
      }
    });

    for (const [k, ent] of clones.entries()) {
      if (!wanted.has(k)) {
        if (ent.mesh && scene) scene.remove(ent.mesh);
        if (ent.halo && scene) scene.remove(ent.halo);
        removeOverheadDom(ent.dom);
        clones.delete(k);
        shadowDirty = true;
      }
    }
    if (clones.size > 0) shadowDirty = true;
  }

  function updateCloneSign(ent, myUid) {
    const cd = ent.data;
    const shortBub = (raw, fb) => {
      const s = String(raw || fb || '').replace(/\s+/g, ' ').trim();
      return s.length > 26 ? s.slice(0, 25) + '…' : s;
    };
    if (cd.kind === 'butler') {
      ent.dom.tag.textContent = cd.displayName || '社团虚拟人';
      ent.dom.sign.style.display = 'none';
      ent.dom.bub.textContent = shortBub(cd.slogan || cd.greeting, '点我聊聊～');
      return;
    }
    if (cd.kind === 'recruit' && cd.isClubRecruit && (cd.clubNo || cd.clubName)) {
      const cNo = formatClubNo(cd.clubNo || cd.clubName);
      ent.dom.tag.textContent = `#${cNo} · 纳新`;
      ent.dom.sign.style.display = 'none';
      ent.dom.bub.textContent = shortBub(cd.slogan || cd.greeting, `欢迎了解社团 #${cNo} 纳新！`);
      return;
    }
    const isMine = myUid && Number(cd.ownerId) === Number(myUid);
    ent.dom.tag.textContent = isMine ? `${cd.displayName} (分身)` : cd.displayName;
    ent.dom.sign.style.display = 'none';
    ent.dom.bub.textContent = shortBub(cd.slogan || cd.greeting, '点我聊聊～');
  }

  const DUO_STAGE_ACTIONS = new Set(['high_five', 'hand_hold']);

  function findNearestRemoteInRoom(maxDist = 3.6) {
    let best = null;
    let bestD = Infinity;
    for (const r of remotes.values()) {
      if (!r || !r.mesh?.visible) continue;
      const d = Math.hypot((r.x || 0) - selfPos.x, (r.z || 0) - selfPos.z);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function setSelfAction(actionId, opts = null) {
    const clean = String(actionId || '').trim().toLowerCase();
    if (!clean) {
      clearSelfAction();
      return '';
    }
    const meta = getCharacterActionMeta(clean);
    if (!meta) return selfAction;
    if (opts?.toggle && selfAction === meta.id && !opts?.snapPos) {
      clearSelfAction();
      return '';
    }
    if (DUO_STAGE_ACTIONS.has(meta.id)) {
      const partner = findNearestRemoteInRoom(3.6);
      if (!partner) {
        if (typeof onShowBanner === 'function') {
          onShowBanner(meta.id === 'hand_hold' ? '需要靠近另一位玩家才能牵手' : '需要靠近另一位玩家才能触发双人动作');
        }
        return '';
      }
      const dx = (partner.x || 0) - selfPos.x;
      const dz = (partner.z || 0) - selfPos.z;
      if (dx * dx + dz * dz > 0.0025) {
        selfYaw = Math.atan2(dx, dz);
      }
    }
    selfGoal = null;
    selfInteractGoalKey = null;
    if (goalRing) goalRing.visible = false;
    selfAction = meta.id;
    selfActionTime = 0;
    selfActionSeatMode = opts?.seatMode || '';
    selfActionYOffset = (opts?.snapPos && Number.isFinite(Number(opts.snapPos.yOffset))) ? Number(opts.snapPos.yOffset) : 0;
    selfSnappedSeat = Boolean(opts?.snapPos);
    selfExitSpot = (opts?.exitPos && Number.isFinite(Number(opts.exitPos.x)) && Number.isFinite(Number(opts.exitPos.z)))
      ? { x: Number(opts.exitPos.x), z: Number(opts.exitPos.z) }
      : null;
    if (opts?.snapPos) {
      const sx = Number(opts.snapPos.x);
      const sz = Number(opts.snapPos.z);
      if (Number.isFinite(sx) && Number.isFinite(sz)) {
        selfPos.x = sx;
        selfPos.z = sz;
        selfPos.y = sampleFloorY(sx, sz) + selfActionYOffset;
      }
      if (typeof opts.snapPos.yaw === 'number' && Number.isFinite(opts.snapPos.yaw)) {
        selfYaw = opts.snapPos.yaw;
      }
    }
    if (onSendMove) onSendMove('vact', currentRoomKey, selfPos.x, selfPos.z, selfYaw, selfAction);
    if (onActionChange) onActionChange(selfAction);
    return selfAction;
  }

  function playPetInteraction(action = 'pet') {
    if (!petEntity || !roomData) return false;
    const kind = ['pet', 'feed', 'water', 'play'].includes(action) ? action : 'pet';
    const p = petEntity;
    const dur = kind === 'play' ? 2.8 : 3.4;
    p.goal = null;
    p.pauseTimer = dur + 1.0;
    p.hopTimer = kind === 'play' ? 1.2 : 0.35;
    p.interact = { kind, t: 0, duration: dur };

    // 挑选宠物周围距离 0.98m 且无障碍的最佳贴近位，面朝宠物蹲下抚摸/投喂（不重叠、动作清晰）！
    const curAng = Math.atan2(selfPos.x - p.x, selfPos.z - p.z);
    const b = roomData.bounds || { minX: -6, maxX: 6, minZ: -5, maxZ: 8 };
    const dist = kind === 'play' ? 1.15 : (kind === 'pet' ? 0.98 : 0.94);
    let best = null;
    const candAngles = [curAng, curAng + 0.65, curAng - 0.65, curAng + 1.3, curAng - 1.3, 0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
    for (const ang of candAngles) {
      const tx = THREE.MathUtils.clamp(p.x + Math.sin(ang) * dist, b.minX + 0.35, b.maxX - 0.35);
      const tz = THREE.MathUtils.clamp(p.z + Math.cos(ang) * dist, b.minZ + 0.35, b.maxZ - 0.35);
      if (!isBlocked(tx, tz, 0.30)) {
        best = { x: tx, z: tz };
        break;
      }
    }
    const px = best ? best.x : selfPos.x;
    const pz = best ? best.z : selfPos.z;
    const playerYaw = Math.atan2(p.x - px, p.z - pz);
    p.yaw = Math.atan2(px - p.x, pz - p.z);

    if (kind === 'play') {
      setSelfAction('wave', { snapPos: { x: px, z: pz, yaw: playerYaw } });
    } else {
      setSelfAction('pet_cat', {
        seatMode: kind === 'pet' ? 'pet' : 'feed',
        snapPos: { x: px, z: pz, yaw: playerYaw },
      });
    }
    return true;
  }

  function clearSelfAction() {
    if (!selfAction) return;
    const wasSnapped = selfSnappedSeat;
    const savedExit = selfExitSpot;
    selfAction = '';
    selfActionTime = 0;
    selfActionSeatMode = '';
    selfActionYOffset = 0;
    selfSnappedSeat = false;
    selfExitSpot = null;
    // 若刚才坐在沙发/吧椅/餐椅/课桌椅碰撞盒内，起身时优先退到预设安全离座位，再尝试四方向脱困，绝不卡死在家具里！
    if (wasSnapped && isBlocked(selfPos.x, selfPos.z, 0.36)) {
      const b = roomData?.bounds || { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
      const clampX = (v) => THREE.MathUtils.clamp(v, b.minX + 0.32, b.maxX - 0.32);
      const clampZ = (v) => THREE.MathUtils.clamp(v, b.minZ + 0.32, b.maxZ - 0.32);
      let placed = false;
      if (savedExit) {
        const ex = clampX(savedExit.x);
        const ez = clampZ(savedExit.z);
        if (!isBlocked(ex, ez, 0.34)) {
          selfPos.x = ex;
          selfPos.z = ez;
          placed = true;
        }
      }
      if (!placed) {
        const dirs = [
          [Math.sin(selfYaw), Math.cos(selfYaw)],
          [-Math.sin(selfYaw), -Math.cos(selfYaw)],
          [Math.cos(selfYaw), -Math.sin(selfYaw)],
          [-Math.cos(selfYaw), Math.sin(selfYaw)],
        ];
        outer: for (const dist of [0.64, 0.96, 1.28]) {
          for (const [dx, dz] of dirs) {
            const tx = clampX(selfPos.x + dx * dist);
            const tz = clampZ(selfPos.z + dz * dist);
            if (!isBlocked(tx, tz, 0.34)) {
              selfPos.x = tx;
              selfPos.z = tz;
              placed = true;
              break outer;
            }
          }
        }
      }
      if (!placed) {
        const sp = findFreeSpot({ x: selfPos.x, z: selfPos.z }, 5);
        selfPos.x = sp.x;
        selfPos.z = sp.z;
      }
    }
    if (onSendMove) onSendMove('vact', currentRoomKey, selfPos.x, selfPos.z, selfYaw, '');
    if (onActionChange) onActionChange('');
  }

  function setRemotePlayers(list) {
    if (!scene || !roomData) return;
    shadowDirty = true;
    const wanted = new Set();
    for (const item of (list || [])) {
      const [wsId, uid, name, skin, rx, rz, rf, ract, gid, rstudy] = item;
      const numUid = Number(uid) || 0;
      const seed = String(gid || (numUid > 0 ? numUid : ''));
      wanted.add(wsId);
      const tx = (Number(rx) || 0) / 10;
      const tz = (Number(rz) || 0) / 10;
      const tyaw = ((Number(rf) || 0) * Math.PI) / 180;
      const nextAct = typeof ract === 'string' ? ract : '';
      let r = remotes.get(wsId);
      if (!r) {
        const mesh = createPixelHuman3D({ ...getCampusOutfitById(numUid % 13) });
        mesh.position.set(tx, 0.08, tz);
        mesh.rotation.y = tyaw;
        mesh.userData.vcRemoteWsId = wsId;
        mesh.traverse((child) => { child.userData.vcRemoteWsId = wsId; });
        applyCampusPixelShading(mesh);
        scene.add(mesh);
        const dom = makeOverheadDom('remote');
        const isFr = Boolean(numUid > 0 && typeof isFriendUser === 'function' && isFriendUser(numUid));
        const rm = (isFr && typeof getFriendRemark === 'function') ? getFriendRemark(numUid) : '';
        syncOverheadIdentity(dom, { userId: numUid, seed, remark: rm, isSelf: false, isGuest: numUid <= 0, hidden: !isFr });
        dom.sign.style.display = 'none';
        if (numUid > 0) {
          dom.wrap.style.pointerEvents = 'auto';
          dom.wrap.style.cursor = 'pointer';
          bindQuickTap(dom.wrap, () => {
            if (onSelectRemote) onSelectRemote(numUid);
          });
        }
        r = { wsId, uid: numUid, seed, name: '', skin, mesh, dom, x: tx, z: tz, tx, tz, yaw: tyaw, tyaw, walkPhase: 0, action: nextAct, actionTime: 0, sayText: '', sayAt: 0, study: rstudy || null, cheerUntil: 0 };
        remotes.set(wsId, r);
        if (skin) {
          resolveSkinOutfit(skin, numUid).then((outfit) => {
            if (!remotes.has(wsId)) return;
            applyPixelHumanOutfit(r.mesh, outfit);
            applyCampusPixelShading(r.mesh);
          });
        }
      } else {
        r.tx = tx; r.tz = tz; r.tyaw = tyaw;
        r.seed = seed;
        r.study = rstudy || null;
        if (r.action !== nextAct) { r.action = nextAct; r.actionTime = 0; }
        const isFr = Boolean(numUid > 0 && typeof isFriendUser === 'function' && isFriendUser(numUid));
        const rm = (isFr && typeof getFriendRemark === 'function') ? getFriendRemark(numUid) : '';
        syncOverheadIdentity(r.dom, { userId: numUid, seed, remark: rm, isSelf: false, isGuest: numUid <= 0, hidden: !isFr });
        if (skin && skin !== r.skin) {
          r.skin = skin;
          resolveSkinOutfit(skin, numUid).then((outfit) => {
            if (!remotes.has(wsId)) return;
            applyPixelHumanOutfit(r.mesh, outfit);
            applyCampusPixelShading(r.mesh);
          });
        }
      }
    }
    for (const [id, r] of remotes.entries()) {
      if (!wanted.has(id)) {
        if (r.mesh && scene) scene.remove(r.mesh);
        removeOverheadDom(r.dom);
        remotes.delete(id);
      }
    }
    // 同房真实玩家与个人 AI 分身互斥：若某玩家的真实角色刚刚进入房间，立即隐藏其个人分身
    const liveUids = new Set();
    const myUid = Number(getMyUserId ? getMyUserId() : 0);
    if (myUid > 0) liveUids.add(myUid);
    for (const r of remotes.values()) {
      if (Number(r.uid) > 0) liveUids.add(Number(r.uid));
    }
    for (const [k, ent] of clones.entries()) {
      if (ent.data?.kind !== 'butler' && Number(ent.data?.ownerId) > 0 && liveUids.has(Number(ent.data.ownerId))) {
        if (ent.mesh && scene) scene.remove(ent.mesh);
        if (ent.halo && scene) scene.remove(ent.halo);
        removeOverheadDom(ent.dom);
        clones.delete(k);
      }
    }
  }

  function showSpeechBubble() {
    // 社区与社团内已取消聊天与冒泡
  }
  function _legacyShowSpeechBubble(wsIdOrSelf, text) {
    const now = performance.now();
    if (wsIdOrSelf === 'self') {
      selfBubble = { text: String(text || '').slice(0, 60), at: now };
      return;
    }
    const r = remotes.get(wsIdOrSelf);
    if (r) { r.sayText = String(text || '').slice(0, 60); r.sayAt = now; }
  }

  function refreshPlayerOutfit() {
    if (!selfMesh || !getPlayerOutfit) return;
    applyPixelHumanOutfit(selfMesh, getPlayerOutfit());
    applyCampusPixelShading(selfMesh);
  }

  function canDirectModelEdit() {
    return Boolean(
      isEditableRoomKey()
      && (editMode || (typeof canEditRoom === 'function' && canEditRoom() && typeof isDesignPanelOpen === 'function' && isDesignPanelOpen()))
    );
  }

  function updateDecoSelectionRing() {
    if (!decoSelectRing) return;
    if (!canDirectModelEdit() || !selectedDecoId || !roomData?.decoMeshes) {
      decoSelectRing.visible = false;
      return;
    }
    const m = roomData.decoMeshes.get(selectedDecoId);
    if (!m) { decoSelectRing.visible = false; return; }
    decoSelectRing.position.set(m.position.x, sampleFloorY(m.position.x, m.position.z) + 0.036, m.position.z);
    decoSelectRing.rotation.y = m.rotation.y || 0;
    decoSelectRing.visible = true;
  }

  function applyLiveDecoTransform(decoId, patch, { emitDraft = true } = {}) {
    if (!decoId || !roomData?.decoMeshes) return false;
    const mesh = roomData.decoMeshes.get(decoId);
    if (!mesh) return false;
    const b = roomData.decoBounds || roomData.indoorBounds || roomData.bounds || { minX: -6, maxX: 6, minZ: -5, maxZ: 5 };
    const nx = patch.x !== undefined ? +THREE.MathUtils.clamp(Number(patch.x) || 0, b.minX, b.maxX).toFixed(2) : +mesh.position.x.toFixed(2);
    const nz = patch.z !== undefined ? +THREE.MathUtils.clamp(Number(patch.z) || 0, b.minZ, b.maxZ).toFixed(2) : +mesh.position.z.toFixed(2);
    let nrot = mesh.rotation.y || 0;
    if (patch.rot !== undefined) {
      nrot = Number(patch.rot) || 0;
      nrot = ((nrot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      nrot = +nrot.toFixed(3);
    }
    mesh.position.set(nx, sampleFloorY(nx, nz), nz);
    mesh.rotation.y = nrot;
    shadowDirty = true;
    if (decoSelectRing && selectedDecoId === decoId) {
      decoSelectRing.position.set(nx, sampleFloorY(nx, nz) + 0.036, nz);
      decoSelectRing.rotation.y = nrot;
      decoSelectRing.visible = true;
    }
    editDirtyTransform = true;

    let changed = false;
    if (draftItems.some((it) => it.id === decoId)) {
      draftItems = draftItems.map((it) => (it.id === decoId ? { ...it, x: nx, z: nz, rot: nrot } : it));
      if (draftLayout) draftLayout = { ...draftLayout, items: draftItems.map((x) => ({ ...x })) };
      changed = true;
    } else if ((draftLayout?.customProps || []).some((cp) => cp.id === decoId)) {
      const nextProps = (draftLayout.customProps || []).map((cp) => (cp.id === decoId ? { ...cp, x: nx, z: nz, rot: nrot } : cp));
      draftLayout = { ...draftLayout, customProps: nextProps };
      changed = true;
    }
    if (changed && emitDraft) {
      if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
      if (onLayoutDraftChange) onLayoutDraftChange(draftItems, cloneLayoutObj(draftLayout));
    }
    return changed;
  }

  function setEditMode(on) {
    const nextEdit = !!on && isEditableRoomKey();
    if (nextEdit && entryWalkAnim) cancelEntryWalkAnim({ snapInside: true });
    const wasDirty = editDirtyTransform;
    editMode = nextEdit;
    draggingDeco = null;
    if (!editMode) {
      selectedDecoId = null;
      if (renderer?.domElement) renderer.domElement.style.cursor = '';
      if (decoSelectRing) decoSelectRing.visible = false;
      if (wasDirty && currentClubInfo) {
        editDirtyTransform = false;
        rebuildClassroomDraft(draftItems, null, null, draftLayout?.customProps || []);
      }
      if (onSelectDeco) onSelectDeco(null);
    }
    rebuildEditGridOverlay();
    rebuildRegionOverlay();
  }

  function selectDecoById(id) {
    if (id && !canDirectModelEdit()) return;
    selectedDecoId = (id && roomData?.decoMeshes?.has(id)) ? id : null;
    updateDecoSelectionRing();
    if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
  }

  function rotateSelectedDeco(deltaRad = Math.PI / 2) {
    if (!canDirectModelEdit() || !selectedDecoId) return false;
    const obj = findSelectedDecoObj(selectedDecoId);
    if (!obj) return false;
    const nextRot = (Number(obj.rot) || 0) + (Number(deltaRad) || Math.PI / 2);
    return applyLiveDecoTransform(selectedDecoId, { rot: nextRot }, { emitDraft: true });
  }

  function moveSelectedDeco(screenRight = 0, screenForward = 0, step = 0.25) {
    if (!canDirectModelEdit() || !selectedDecoId) return false;
    const obj = findSelectedDecoObj(selectedDecoId);
    if (!obj) return false;
    // 沿当前视角水平方向移动（与镜头所见上下左右 100% 一致！）
    _fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)).normalize();
    _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw)).normalize();
    const dx = (_right.x * screenRight + _fwd.x * screenForward) * step;
    const dz = (_right.z * screenRight + _fwd.z * screenForward) * step;
    const nx = Math.round(((Number(obj.x) || 0) + dx) * 10) / 10;
    const nz = Math.round(((Number(obj.z) || 0) + dz) * 10) / 10;
    return applyLiveDecoTransform(selectedDecoId, { x: nx, z: nz }, { emitDraft: true });
  }

  function deleteSelectedDeco() {
    if (!canDirectModelEdit() || !selectedDecoId) return;
    const targetId = selectedDecoId;
    selectedDecoId = null;
    if (onSelectDeco) onSelectDeco(null);
    if (draftItems.some((it) => it.id === targetId)) {
      const next = draftItems.filter((it) => it.id !== targetId);
      rebuildClassroomDraft(next);
      return;
    }
    const curProps = draftLayout?.customProps || [];
    if (curProps.some((cp) => cp.id === targetId)) {
      const nextProps = curProps.filter((cp) => cp.id !== targetId);
      rebuildClassroomDraft(draftItems, null, null, nextProps);
    }
  }

  function removeDecoById(targetId) {
    if (!targetId) return false;
    const wasSel = selectedDecoId === targetId;
    if (wasSel) {
      selectedDecoId = null;
      if (onSelectDeco) onSelectDeco(null);
    }
    if (draftItems.some((it) => it.id === targetId)) {
      const next = draftItems.filter((it) => it.id !== targetId);
      rebuildClassroomDraft(next);
      return true;
    }
    const curProps = draftLayout?.customProps || [];
    if (curProps.some((cp) => cp.id === targetId)) {
      const nextProps = curProps.filter((cp) => cp.id !== targetId);
      rebuildClassroomDraft(draftItems, null, null, nextProps);
      return true;
    }
    return false;
  }

  function addDecorationItem(type, extra = null) {
    if (!currentClubInfo) return null;
    if (!editMode) setEditMode(true);
    if (draftItems.length >= 48) return null;
    const b = roomData?.decoBounds || roomData?.indoorBounds || roomData?.bounds || { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    const hasCoords = extra && Number.isFinite(Number(extra.x)) && Number.isFinite(Number(extra.z));
    const spot = hasCoords
      ? {
          x: Math.round(THREE.MathUtils.clamp(Number(extra.x), b.minX, b.maxX) * 5) / 5,
          z: Math.round(THREE.MathUtils.clamp(Number(extra.z), b.minZ, b.maxZ) * 5) / 5,
        }
      : findFreeSpot({ x: 0, z: 1.0 }, draftItems.length + 7);
    const id = `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const isFlowerVessel = type === 'flower_vase' || type === 'flower_pot';
    const newItem = {
      id,
      type,
      x: +spot.x.toFixed(2),
      z: +spot.z.toFixed(2),
      rot: Number.isFinite(Number(extra?.rot)) ? Number(extra.rot) : 0,
      ...(extra?.color ? { color: String(extra.color) } : {}),
      ...(isFlowerVessel ? { flowerId: extra?.flowerId || 'sunflower', vessel: type === 'flower_pot' ? 'pot' : 'vase' } : {}),
    };
    const next = [...draftItems, newItem];
    selectedDecoId = id;
    rebuildClassroomDraft(next);
    if (onSelectDeco) onSelectDeco(next.find((i) => i.id === id) || null);
    return newItem;
  }

  function addCustomPropBlueprint(prop, opts = null) {
    if (!currentClubInfo) return { ok: false, error: '请先进入可编辑的社团大厅或个人小屋' };
    const rawParts = Array.isArray(prop?.parts) ? prop.parts.slice(0, 24) : [];
    if (!rawParts.length) return { ok: false, error: '该模型缺少有效的 3D 部件' };
    if (!editMode) setEditMode(true);
    const base = getMutableDraft();
    const curProps = Array.isArray(base.customProps) ? base.customProps : [];
    if (curProps.length >= 10) {
      return { ok: false, error: '单个空间最多摆放 10 件定制家具，请先删除不需要的摆件' };
    }
    const usedParts = curProps.reduce((acc, cp) => acc + (Array.isArray(cp?.parts) ? cp.parts.length : 0), 0);
    if (usedParts + rawParts.length > 160) {
      return { ok: false, error: `定制积木总块数上限 160（当前已用 ${usedParts} 块），请精简后再放` };
    }
    const b = roomData?.indoorBounds || roomData?.bounds || { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    let px = 0;
    let pz = 0.8;
    if (opts && Number.isFinite(Number(opts.x)) && Number.isFinite(Number(opts.z))) {
      px = Math.round(Number(opts.x) * 5) / 5;
      pz = Math.round(Number(opts.z) * 5) / 5;
    } else if (selectedRegion && (!selectedRegion.surface || selectedRegion.surface === 'floor')) {
      px = selectedRegion.cx;
      pz = selectedRegion.cz;
    } else {
      const spot = findFreeSpot({ x: 0, z: 0.8 }, curProps.length + draftItems.length + 11);
      px = spot.x;
      pz = spot.z;
    }
    px = +Math.max(b.minX + 0.35, Math.min(b.maxX - 0.35, px)).toFixed(2);
    pz = +Math.max(b.minZ + 0.35, Math.min(b.maxZ - 0.35, pz)).toFixed(2);
    const id = `cp_${Date.now().toString(36).slice(-4)}_${Math.random().toString(36).slice(2, 5)}`;
    const srcId = Number.isInteger(Number(prop?.id)) && Number(prop.id) > 0 && !prop?.builtin ? Number(prop.id) : null;
    const newProp = {
      id,
      ...(srcId ? { sourcePropId: srcId } : {}),
      name: String(prop?.name || '定制摆件').trim().slice(0, 20) || '定制摆件',
      x: px,
      z: pz,
      rot: Number.isFinite(Number(opts?.rot)) ? Number(opts.rot) : 0,
      parts: rawParts.map((p) => ({ ...p })),
    };
    base.customProps = [...curProps, newProp];
    applyClassroomBlueprint(base, { selectId: id });
    return { ok: true, id, x: px, z: pz, prop: newProp };
  }

  function screenToFloorHit(clientX, clientY) {
    if (!renderer?.domElement || !camera || !roomData || !isEditableRoomKey()) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    const inCanvas = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    if (!inCanvas) return { inCanvas: false, onFloor: false, x: 0, z: 0 };
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (!raycaster.ray.intersectPlane(floorPlane, _hitPt)) {
      return { inCanvas: true, onFloor: false, x: 0, z: 0 };
    }
    const b = roomData.decoBounds || roomData.indoorBounds || roomData.bounds || { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    const onFloor = _hitPt.x >= b.minX - 2.2 && _hitPt.x <= b.maxX + 2.2 && _hitPt.z >= b.minZ - 2.2 && _hitPt.z <= b.maxZ + 2.2;
    const x = +(Math.round(THREE.MathUtils.clamp(_hitPt.x, b.minX, b.maxX) * 5) / 5).toFixed(2);
    const z = +(Math.round(THREE.MathUtils.clamp(_hitPt.z, b.minZ, b.maxZ) * 5) / 5).toFixed(2);
    return { inCanvas: true, onFloor, x, z };
  }

  function dropWarehouseItemAtClientPos(entry, clientX, clientY) {
    const hit = screenToFloorHit(clientX, clientY);
    if (!hit || !hit.inCanvas) return { ok: false, outside: true };
    if (regionSelectMode) setRegionSelectMode(false);
    if (!editMode) setEditMode(true);
    if (entry?.kind === 'standard') {
      const it = addDecorationItem(entry.type, { ...(entry.extra || {}), x: hit.x, z: hit.z });
      if (!it) return { ok: false, error: '当前空间家具数量已达上限（48 件）' };
      return { ok: true, id: it.id, x: it.x, z: it.z, item: it };
    }
    if (entry?.kind === 'prop' && entry.prop) {
      return addCustomPropBlueprint(entry.prop, { x: hit.x, z: hit.z });
    }
    return { ok: false, error: '无效的库房物件' };
  }

  function updatePlacedCustomPropParts(match, updatedProp) {
    if (!currentClubInfo || !updatedProp || !Array.isArray(updatedProp.parts) || !updatedProp.parts.length) return 0;
    const base = getMutableDraft();
    const curProps = Array.isArray(base.customProps) ? base.customProps : [];
    const targetDecoId = match?.decoId || null;
    const targetSourceId = Number(match?.sourcePropId || 0);
    let count = 0;
    let lastUpdatedId = null;
    const nextProps = curProps.map((cp) => {
      const hitById = targetDecoId && cp.id === targetDecoId;
      const hitBySource = targetSourceId > 0 && Number(cp.sourcePropId || 0) === targetSourceId;
      if (!hitById && !hitBySource) return cp;
      count += 1;
      lastUpdatedId = cp.id;
      return {
        ...cp,
        ...(Number.isInteger(Number(updatedProp.sourcePropId)) && Number(updatedProp.sourcePropId) > 0 ? { sourcePropId: Number(updatedProp.sourcePropId) } : {}),
        name: String(updatedProp.name || cp.name || '定制摆件').trim().slice(0, 20),
        parts: updatedProp.parts.map((p) => ({ ...p })),
      };
    });
    if (!count) return 0;
    base.customProps = nextProps;
    applyClassroomBlueprint(base, { selectId: lastUpdatedId || selectedDecoId });
    return count;
  }

  function setSelectedDecoColor(hex) {
    if (!editMode || !selectedDecoId) return false;
    const clean = typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex.trim()) ? hex.trim().toLowerCase() : '';
    if (!draftItems.some((it) => it.id === selectedDecoId)) return false;
    const next = draftItems.map((it) => {
      if (it.id !== selectedDecoId) return it;
      const copy = { ...it };
      if (clean) copy.color = clean;
      else delete copy.color;
      return copy;
    });
    rebuildClassroomDraft(next);
    if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
    return true;
  }

  function setSelectedDecoInteract(interactObj) {
    if (!editMode || !selectedDecoId) return;
    const clean = interactObj && interactObj.kind
      ? { kind: String(interactObj.kind), ...(interactObj.title ? { title: String(interactObj.title).slice(0, 24) } : {}) }
      : null;
    if (draftItems.some((it) => it.id === selectedDecoId)) {
      const next = draftItems.map((it) => {
        if (it.id !== selectedDecoId) return it;
        const copy = { ...it };
        if (clean) copy.interact = clean;
        else delete copy.interact;
        return copy;
      });
      rebuildClassroomDraft(next);
      return;
    }
    const curProps = draftLayout?.customProps || [];
    if (curProps.some((cp) => cp.id === selectedDecoId)) {
      const nextProps = curProps.map((cp) => {
        if (cp.id !== selectedDecoId) return cp;
        const copy = { ...cp };
        if (clean) copy.interact = clean;
        else delete copy.interact;
        return copy;
      });
      rebuildClassroomDraft(draftItems, null, null, nextProps);
    }
  }

  // ---- 三面体建筑外壳与选区直编助手（地板 / 后墙 / 左墙，不支持天花板构筑物）----
  function getMutableDraft() {
    const base = draftLayout ? cloneLayoutObj(draftLayout) : cloneLayoutObj(currentClubInfo?.roomLayout || {});
    if (!base.shell || typeof base.shell !== 'object') base.shell = {};
    delete base.shell.ceilingStyle;
    delete base.shell.ceilingItems;
    return base;
  }

  function updateShellDraft(patch) {
    if (!currentClubInfo || !patch || typeof patch !== 'object') return false;
    const base = getMutableDraft();
    const prevWinStyle = base.shell.windowStyle;
    Object.assign(base.shell, patch);
    delete base.shell.ceilingStyle;
    delete base.shell.ceilingItems;
    if (patch.spaceMode === 'open_air') {
      if (selectedRegion && selectedRegion.surface !== 'floor') {
        selectedRegion = null;
        if (onRegionChange) onRegionChange(null);
      }
    }
    // 若主动切换左墙整墙预设窗型（非 solid），恢复该模板默认左墙窗（保留后墙自定义窗）
    if (patch.windowStyle && patch.windowStyle !== 'solid' && patch.windowStyle !== prevWinStyle && patch.customWindows === undefined) {
      delete base.shell.customWindows;
      if (Array.isArray(base.shell.windows)) {
        base.shell.windows = base.shell.windows.filter((w) => w && w.wall !== 'left_wall');
      }
    }
    applyClassroomBlueprint(base);
    return true;
  }

  function addWindowInRegion(style = 'classic_grid') {
    if (!currentClubInfo || !selectedRegion) return false;
    const r = selectedRegion;
    if (r.surface !== 'back_wall' && r.surface !== 'left_wall') return false;
    const base = getMutableDraft();
    const { H } = getRoomSurfaceDims();
    const wall = r.surface;
    const winW = +Math.max(0.9, Math.min(5.2, r.w)).toFixed(2);
    const winY = +Math.max(0.35, Math.min(H - 1.15, r.minY + 0.12)).toFixed(2);
    const winH = +Math.max(0.9, Math.min(H - winY - 0.24, r.h)).toFixed(2);
    const pos = +r.centerPos.toFixed(2);

    const prevWins = Array.isArray(base.shell.windows) ? base.shell.windows : [];
    const keptWins = prevWins.filter((w) => {
      if (!w || w.wall !== wall) return true;
      return Math.abs(Number(w.pos) - pos) >= ((Number(w.width ?? w.w) || 2) + winW) * 0.5 + 0.12;
    });
    if (keptWins.length >= 8) keptWins.shift();
    keptWins.push({
      id: `win_${Date.now().toString(36).slice(-4)}`,
      wall,
      pos,
      width: winW,
      y: winY,
      height: winH,
      style: ['classic_grid', 'curtain_glass', 'wood_full', 'arch'].includes(style) ? style : 'classic_grid',
    });
    base.shell.windows = keptWins;
    if (wall === 'left_wall') base.shell.customWindows = true;
    if (Array.isArray(base.shell.wallPanels)) {
      base.shell.wallPanels = base.shell.wallPanels.filter((wp) => {
        if (!wp || wp.wall !== wall) return true;
        const overlapX = Math.abs(Number(wp.pos) - pos) < ((Number(wp.w) || 1.5) + winW) * 0.48;
        const overlapY = Math.abs(Number(wp.y) - (winY + winH * 0.5)) < ((Number(wp.h) || 1.5) + winH) * 0.48;
        return !(overlapX && overlapY);
      });
    }
    applyClassroomBlueprint(base);
    return true;
  }

  function addWallPanelInRegion(kind = 'wood_slats', extra = {}) {
    if (!currentClubInfo || !selectedRegion) return false;
    const r = selectedRegion;
    if (r.surface !== 'back_wall' && r.surface !== 'left_wall') return false;
    const base = getMutableDraft();
    const { H } = getRoomSurfaceDims();
    const wall = r.surface;
    const pw = +Math.max(0.8, Math.min(8.0, r.w)).toFixed(2);
    const ph = +Math.max(0.6, Math.min(H - 0.25, r.h)).toFixed(2);
    const pos = +r.centerPos.toFixed(2);
    const cy = +Math.max(ph * 0.5 + 0.14, Math.min(H - ph * 0.5 - 0.10, r.centerY + 0.12)).toFixed(2);
    const defaults = {
      wood_slats: '#c89b6e', paint: '#9db2a2', brick: '#c87452',
      chalkboard: '#3a424c', poster: '#2b78b8', shelf: '#7a5434',
    };
    const prev = Array.isArray(base.shell.wallPanels) ? base.shell.wallPanels : [];
    const kept = prev.filter((wp) => {
      if (!wp || wp.wall !== wall) return true;
      const overlapX = Math.abs(Number(wp.pos) - pos) < ((Number(wp.w) || 1.5) + pw) * 0.42;
      const overlapY = Math.abs(Number(wp.y) - cy) < ((Number(wp.h) || 1.5) + ph) * 0.42;
      return !(overlapX && overlapY);
    });
    if (kept.length >= 16) kept.shift();
    kept.push({
      id: `wp_${Date.now().toString(36).slice(-4)}`,
      wall,
      kind,
      pos,
      y: cy,
      w: pw,
      h: ph,
      color: extra.color || defaults[kind] || '#c89b6e',
      ...(extra.text ? { text: String(extra.text).slice(0, 20) } : {}),
    });
    base.shell.wallPanels = kept;
    applyClassroomBlueprint(base);
    return true;
  }

  function clearWallRegion() {
    if (!currentClubInfo || !selectedRegion) return false;
    const r = selectedRegion;
    if (r.surface !== 'back_wall' && r.surface !== 'left_wall') return false;
    const base = getMutableDraft();
    const wall = r.surface;
    const cy = r.centerY + 0.12;
    if (Array.isArray(base.shell.windows)) {
      base.shell.windows = base.shell.windows.filter((w) => {
        if (!w || w.wall !== wall) return true;
        const wCy = (Number(w.y) || 1.05) + (Number(w.height ?? w.h) || 2.0) * 0.5;
        const hitX = Math.abs(Number(w.pos) - r.centerPos) < ((Number(w.width ?? w.w) || 2.0) + r.w) * 0.5;
        const hitY = Math.abs(wCy - cy) < ((Number(w.height ?? w.h) || 2.0) + r.h) * 0.5;
        return !(hitX && hitY);
      });
    }
    if (Array.isArray(base.shell.wallPanels)) {
      base.shell.wallPanels = base.shell.wallPanels.filter((wp) => {
        if (!wp || wp.wall !== wall) return true;
        const hitX = Math.abs(Number(wp.pos) - r.centerPos) < ((Number(wp.w) || 1.5) + r.w) * 0.5;
        const hitY = Math.abs(Number(wp.y) - cy) < ((Number(wp.h) || 1.5) + r.h) * 0.5;
        return !(hitX && hitY);
      });
    }
    applyClassroomBlueprint(base);
    return true;
  }

  function addFloorZoneInRegion(kind = 'rug', extra = {}) {
    if (!currentClubInfo || !selectedRegion || (selectedRegion.surface && selectedRegion.surface !== 'floor')) return false;
    const r = selectedRegion;
    const base = getMutableDraft();
    const prev = Array.isArray(base.zones) ? base.zones : [];
    const kept = prev.filter((z) => {
      if (!z) return false;
      const hitX = Math.abs(Number(z.x) - r.cx) < ((Number(z.w) || 2) + r.w) * 0.42;
      const hitZ = Math.abs(Number(z.z) - r.cz) < ((Number(z.d) || 2) + r.d) * 0.42;
      return !(hitX && hitZ);
    });
    if (kept.length >= 8) kept.shift();
    kept.push({
      id: `z_${Date.now().toString(36).slice(-4)}`,
      kind,
      x: r.cx,
      z: r.cz,
      w: r.w,
      d: r.d,
      h: kind === 'platform' ? 0.30 : (kind === 'indoor_garden' ? 0.24 : 0.03),
      color: extra.color || (kind === 'platform' ? '#c89b6e' : (kind === 'indoor_garden' ? '#4e8c58' : '#e6d4bc')),
      ...(kind === 'platform' ? { steps: extra.steps || 'south' } : {}),
    });
    base.zones = kept;
    applyClassroomBlueprint(base);
    return true;
  }

  function clearFloorZonesInRegion() {
    if (!currentClubInfo || !selectedRegion || (selectedRegion.surface && selectedRegion.surface !== 'floor')) return false;
    const r = selectedRegion;
    const base = getMutableDraft();
    if (Array.isArray(base.zones)) {
      base.zones = base.zones.filter((z) => {
        if (!z) return false;
        const hitX = Math.abs(Number(z.x) - r.cx) < ((Number(z.w) || 2) + r.w) * 0.45;
        const hitZ = Math.abs(Number(z.z) - r.cz) < ((Number(z.d) || 2) + r.d) * 0.45;
        return !(hitX && hitZ);
      });
    }
    applyClassroomBlueprint(base);
    return true;
  }

  function bindPointerEvents(domEl) {
    let longPressTimer = null;
    const clearLongPress = () => {
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    };
    domEl.addEventListener('contextmenu', (e) => e.preventDefault());
    domEl.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    domEl.addEventListener('auxclick', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    domEl.addEventListener('pointerdown', (e) => {
      clearLongPress();
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      const orbitBtn = getOrbitMouseButton();
      if (e.pointerType === 'mouse' && e.button === 1) {
        e.preventDefault();
      }
      if (e.pointerType === 'mouse' && e.button === orbitBtn && orbitBtn !== 0) {
        domEl.style.cursor = 'grabbing';
      }
      try { domEl.setPointerCapture?.(e.pointerId); } catch {}
      activePointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        type: e.pointerType,
        button: e.button,
      });
      if (activePointers.size === 1) {
        dragMoved = false;
        pinching = false;
        dragLastX = e.clientX;
        draggingDeco = null;
        draggingRegion = null;
        const canDirect = canDirectModelEdit();
        // 硬装框选模式：点击单格 / 按住拖动框选区域 / 双击选中整面（点空白处或右键拖拽照常旋转镜头）
        if (regionSelectMode && isEditableRoomKey() && !isStageMoveLocked() && renderer && camera && roomData && (e.pointerType !== 'mouse' || e.button === 0)) {
          const rect = renderer.domElement.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          const hitTile = raycastSurfaceTile();
          if (hitTile) {
            draggingRegion = {
              surface: hitTile.surface,
              anchorTile: hitTile,
              lastKey: `${hitTile.surface}:${hitTile.col}:${hitTile.row}`,
              moved: false,
            };
            domEl.style.cursor = 'crosshair';
          }
        } else if (canDirect && !regionSelectMode && !isStageMoveLocked() && renderer && camera && roomData?.decoGroup && (e.pointerType !== 'mouse' || e.button === 0)) {
          const rect = renderer.domElement.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          const decoHits = raycaster.intersectObjects(roomData.decoGroup.children, true);
          if (decoHits.length) {
            let obj = decoHits[0].object;
            while (obj && !obj.userData.vcDecoId) obj = obj.parent;
            if (obj && obj.userData.vcDecoId) {
              const hitId = obj.userData.vcDecoId;
              selectedDecoId = hitId;
              updateDecoSelectionRing();
              if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
              if (raycaster.ray.intersectPlane(floorPlane, _hitPt)) {
                draggingDeco = {
                  id: hitId,
                  grabOffsetX: obj.position.x - _hitPt.x,
                  grabOffsetZ: obj.position.z - _hitPt.z,
                  lastX: obj.position.x,
                  lastZ: obj.position.z,
                  moved: false,
                };
                domEl.style.cursor = 'grabbing';
              }
            }
          }
        } else if (!canDirect && !regionSelectMode && !isStageMoveLocked() && typeof canEditRoom === 'function' && canEditRoom() && renderer && camera && roomData?.decoGroup) {
          // 普通漫游态：先排除点击虚拟人分身 / 宠物，再允许右键或长按 420ms 触发家具微调菜单（避免点角色时误触家具长按）
          const rect = renderer.domElement.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          const actorMeshes = [];
          for (const c of clones.values()) if (c.mesh) actorMeshes.push(c.mesh);
          if (petEntity?.mesh) actorMeshes.push(petEntity.mesh);
          const hitActorFirst = actorMeshes.length > 0 && raycaster.intersectObjects(actorMeshes, true).length > 0;
          const decoHits = hitActorFirst ? [] : raycaster.intersectObjects(roomData.decoGroup.children, true);
          if (decoHits.length) {
            let obj = decoHits[0].object;
            while (obj && !obj.userData.vcDecoId) obj = obj.parent;
            const hitId = obj?.userData?.vcDecoId;
            if (hitId) {
              if (e.pointerType === 'mouse' && e.button === 2 && getOrbitMouseButton() !== 2) {
                setEditMode(true);
                selectDecoById(hitId);
                dragMoved = true;
              } else if (e.pointerType !== 'mouse' || e.button === 0) {
                longPressTimer = setTimeout(() => {
                  longPressTimer = null;
                  if (dragMoved || pinching || !activePointers.has(e.pointerId)) return;
                  setEditMode(true);
                  selectDecoById(hitId);
                  dragMoved = true;
                }, 420);
              }
            }
          }
        }
      } else if (activePointers.size === 2) {
        clearLongPress();
        // 双指缩放：与主校园一致，取消单击误触并记录初始双指间距
        draggingDeco = null;
        draggingRegion = null;
        pinching = true;
        dragMoved = true;
        const pts = [...activePointers.values()];
        prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      }
    });

    // 画布悬停预览（框选区域格预览 + 编辑模式家具 grab 手型）
    domEl.addEventListener('pointermove', (e) => {
      if (activePointers.size > 0) return;
      if (regionSelectMode && hoverTileMesh && renderer && camera && roomData) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const ht = raycastSurfaceTile();
        updateHoverTileMesh(ht);
        domEl.style.cursor = ht ? 'crosshair' : 'grab';
      } else if (canDirectModelEdit() && !regionSelectMode && e.pointerType === 'mouse' && renderer && camera && roomData?.decoGroup) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hoverHits = raycaster.intersectObjects(roomData.decoGroup.children, true);
        domEl.style.cursor = hoverHits.length ? 'grab' : '';
      }
    });

    const endPointer = (e) => {
      clearLongPress();
      const p = activePointers.get(e.pointerId);
      if (!p) return;
      const dd = draggingDeco;
      const dr = draggingRegion;
      draggingDeco = null;
      draggingRegion = null;
      if (dd) domEl.style.cursor = canDirectModelEdit() ? 'grab' : '';
      if (dr) domEl.style.cursor = regionSelectMode ? 'crosshair' : '';
      if (p.type === 'mouse' && p.button === getOrbitMouseButton()) {
        domEl.style.cursor = regionSelectMode ? 'crosshair' : (canDirectModelEdit() ? 'grab' : '');
      }
      const wasTap = !dragMoved && !pinching && activePointers.size === 1 && (p.type !== 'mouse' || p.button === 0);
      activePointers.delete(e.pointerId);
      if (activePointers.size === 1) {
        const rem = [...activePointers.values()][0];
        dragLastX = rem.x;
      } else if (activePointers.size === 0) {
        pinching = false;
        dragMoved = false;
      }
      if (dr) {
        if (dr.moved) {
          // 拖动框选松手：提交最终矩形选区
          lastTileTap = null;
          rebuildRegionOverlay();
          if (onRegionChange) onRegionChange(selectedRegion ? { ...selectedRegion } : null);
          return;
        }
        // 单击选中单格，380ms 内同面双击直接选中整面（整面地面 / 整面后墙 / 整面左墙）
        const now = performance.now();
        if (lastTileTap && lastTileTap.surface === dr.anchorTile.surface && (now - lastTileTap.at) < 380) {
          lastTileTap = null;
          selectWholeSurface(dr.anchorTile.surface);
          return;
        }
        selectedRegion = makeRegionFromTiles(dr.anchorTile, dr.anchorTile);
        lastTileTap = { surface: dr.anchorTile.surface, col: dr.anchorTile.col, row: dr.anchorTile.row, at: now };
        rebuildRegionOverlay();
        if (onRegionChange) onRegionChange(selectedRegion ? { ...selectedRegion } : null);
        return;
      }
      if (dd && dd.moved) {
        // 拖拽松手：一次性提交最终坐标并同步工具栏，全程 0 闪烁
        applyLiveDecoTransform(dd.id, { x: dd.lastX, z: dd.lastZ }, { emitDraft: true });
        return;
      }
      if (dd && !dd.moved) {
        // 刚刚轻点选中了该家具，已于 pointerdown 完成选中高亮，不重复触发地面移动
        return;
      }
      if (wasTap) handleStageClick(e);
    };

    // 绑定在 window 捕获阶段监听活动拖拽，既不破坏 overlay 防穿透，又彻底免疫 lostpointercapture 或拖出画布边缘中断！
    const onWinPointerMove = (e) => {
      const p = activePointers.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        endPointer(e);
        return;
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (prevPinchDist > 8 && dist > 8) {
          const factor = dist / prevPinchDist;
          camZoom = THREE.MathUtils.clamp(camZoom * factor, 0.45, 2.45);
          if (camera) {
            camera.zoom = camZoom;
            camera.updateProjectionMatrix();
          }
        }
        prevPinchDist = dist;
        return;
      }
      if (activePointers.size === 1 && !pinching) {
        const moveDist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
        const clickThresh = e.pointerType === 'touch' ? 14 : 6;
        // 正在硬装网格上按住拖动框选区域：锁定同面实时框出矩形，不抢相机旋转！
        if (draggingRegion && renderer && camera && roomData) {
          if (moveDist > clickThresh) {
            draggingRegion.moved = true;
            dragMoved = true;
          }
          if (draggingRegion.moved) {
            const rect = renderer.domElement.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            const curTile = raycastTileOnSurface(draggingRegion.surface);
            if (curTile) {
              updateHoverTileMesh(curTile);
              const k = `${curTile.surface}:${curTile.col}:${curTile.row}`;
              if (k !== draggingRegion.lastKey || !selectedRegion) {
                draggingRegion.lastKey = k;
                selectedRegion = makeRegionFromTiles(draggingRegion.anchorTile, curTile);
                rebuildRegionOverlay();
              }
            }
          }
          dragLastX = e.clientX;
          return;
        }
        // 正在拖拽家具：60FPS 丝滑实时平移，绝不旋转镜头！
        if (draggingDeco && renderer && camera && roomData) {
          if (moveDist > clickThresh) {
            draggingDeco.moved = true;
            dragMoved = true;
          }
          if (draggingDeco.moved) {
            const rect = renderer.domElement.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            if (raycaster.ray.intersectPlane(floorPlane, _hitPt)) {
              const snap = e.shiftKey ? 10 : 5; // 默认 0.2m 吸附，按住 Shift 可 0.1m 精调
              const b = roomData.decoBounds || roomData.indoorBounds || roomData.bounds;
              const nx = Math.round(THREE.MathUtils.clamp(_hitPt.x + draggingDeco.grabOffsetX, b.minX, b.maxX) * snap) / snap;
              const nz = Math.round(THREE.MathUtils.clamp(_hitPt.z + draggingDeco.grabOffsetZ, b.minZ, b.maxZ) * snap) / snap;
              if (nx !== draggingDeco.lastX || nz !== draggingDeco.lastZ) {
                draggingDeco.lastX = nx;
                draggingDeco.lastZ = nz;
                applyLiveDecoTransform(draggingDeco.id, { x: nx, z: nz }, { emitDraft: false });
              }
            }
          }
          dragLastX = e.clientX;
          return;
        }
        // PC 端按系统设置自定义旋转视角鼠标键（默认滚轮键 button===1）拖动旋转视角；触屏单指拖拽保持不变
        const canDragRotate = (p.type !== 'mouse') || (p.button === getOrbitMouseButton());
        const dx = e.clientX - dragLastX;
        if (moveDist > clickThresh) {
          dragMoved = true;
          clearLongPress();
        }
        if (dragMoved && canDragRotate) {
          camYaw -= dx * 0.0085;
        }
        dragLastX = e.clientX;
      }
    };
    const onWinPointerCancel = (e) => {
      clearLongPress();
      if (!activePointers.has(e.pointerId)) return;
      if (draggingDeco?.moved) {
        applyLiveDecoTransform(draggingDeco.id, { x: draggingDeco.lastX, z: draggingDeco.lastZ }, { emitDraft: true });
      }
      draggingDeco = null;
      draggingRegion = null;
      domEl.style.cursor = regionSelectMode ? 'crosshair' : '';
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) { pinching = false; dragMoved = false; }
    };
    const onWinBlur = () => {
      if (draggingDeco?.moved) {
        applyLiveDecoTransform(draggingDeco.id, { x: draggingDeco.lastX, z: draggingDeco.lastZ }, { emitDraft: true });
      }
      draggingDeco = null;
      draggingRegion = null;
      domEl.style.cursor = regionSelectMode ? 'crosshair' : '';
      activePointers.clear();
      pinching = false;
      dragMoved = false;
      keys.clear();
      sprintTracker.reset();
    };
    const onDocVisChange = () => {
      if (document.hidden) {
        keys.clear();
        sprintTracker.reset();
      }
    };
    window.addEventListener('pointermove', onWinPointerMove, true);
    window.addEventListener('pointerup', endPointer, true);
    window.addEventListener('pointercancel', onWinPointerCancel, true);
    window.addEventListener('blur', onWinBlur);
    document.addEventListener('visibilitychange', onDocVisChange);

    domEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const absX = Math.abs(e.deltaX || 0);
      const absY = Math.abs(e.deltaY || 0);
      // MacBook 触控板双指左右滑直接旋转视角，纵向滑/捏合保持缩放
      if (!e.ctrlKey && absX > 1.5 && absX > absY * 1.15) {
        camYaw += THREE.MathUtils.clamp(-e.deltaX * 0.0052, -0.18, 0.18);
        return;
      }
      const factor = e.deltaY > 0 ? 0.90 : 1.11;
      camZoom = THREE.MathUtils.clamp(camZoom * factor, 0.45, 2.45);
      if (camera) {
        camera.zoom = camZoom;
        camera.updateProjectionMatrix();
      }
    }, { passive: false });

    return () => {
      clearLongPress();
      window.removeEventListener('pointermove', onWinPointerMove, true);
      window.removeEventListener('pointerup', endPointer, true);
      window.removeEventListener('pointercancel', onWinPointerCancel, true);
      window.removeEventListener('blur', onWinBlur);
      document.removeEventListener('visibilitychange', onDocVisChange);
    };
  }

  function isStageMoveLocked() {
    const cl = document.body.classList;
    // 桌面并列打开右侧好友/个人抽页时，不遮挡左侧 3D 社团舞台，绝不锁死家具点选与拖动！
    return cl.contains('modal-open') || cl.contains('settings-open');
  }

  function handleStageClick(e) {
    if (!renderer || !camera || !roomData || isStageMoveLocked()) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    // 0) 硬装框选模式：单击/拖框/双击已在 pointer 阶段完成；点空白处直接返回，不误触发角色行走
    if (regionSelectMode && isEditableRoomKey()) {
      return;
    }

    // 1) 编辑模式或 AI 建筑师设计态：点选教室家具或 AI 定制积木摆件，在模型周围弹出微调菜单；布置模式下点地面也可直接移动
    if (canDirectModelEdit() && roomData.decoGroup) {
      const decoHits = raycaster.intersectObjects(roomData.decoGroup.children, true);
      if (decoHits.length) {
        let obj = decoHits[0].object;
        while (obj && !obj.userData.vcDecoId) obj = obj.parent;
        if (obj && obj.userData.vcDecoId) {
          selectedDecoId = obj.userData.vcDecoId;
          updateDecoSelectionRing();
          if (onSelectDeco) onSelectDeco(findSelectedDecoObj(selectedDecoId));
          return;
        }
      }
      if (editMode && selectedDecoId && raycaster.ray.intersectPlane(floorPlane, _hitPt)) {
        const b = roomData.decoBounds || roomData.indoorBounds || roomData.bounds;
        const nx = Math.round(THREE.MathUtils.clamp(_hitPt.x, b.minX, b.maxX) * 5) / 5;
        const nz = Math.round(THREE.MathUtils.clamp(_hitPt.z, b.minZ, b.maxZ) * 5) / 5;
        applyLiveDecoTransform(selectedDecoId, { x: nx, z: nz }, { emitDraft: true });
        return;
      }
      if (!editMode && selectedDecoId) {
        selectDecoById(null);
      }
      if (editMode) return;
    }

    // 2) 优先检测是否点击了某个 AI 虚拟人分身（先精准射线，未中时做 2D 屏幕胶囊容错命中，单点一触即开对话！）
    const cloneMeshes = [];
    for (const c of clones.values()) cloneMeshes.push(c.mesh);
    let pickedClone = null;
    if (cloneMeshes.length) {
      const hits = raycaster.intersectObjects(cloneMeshes, true);
      if (hits.length) {
        let obj = hits[0].object;
        while (obj && !obj.userData.vcCloneKey) obj = obj.parent;
        if (obj && obj.userData.vcCloneKey) {
          pickedClone = clones.get(obj.userData.vcCloneKey) || null;
        }
      }
      if (!pickedClone) {
        const tapX = e.clientX - rect.left;
        const tapY = e.clientY - rect.top;
        let bestScore = Infinity;
        for (const c of clones.values()) {
          const fy = sampleFloorY(c.x, c.z);
          _proj.set(c.x, fy + 0.92, c.z).project(camera);
          if (_proj.z < -1 || _proj.z > 1) continue;
          const sx = (_proj.x * 0.5 + 0.5) * rect.width;
          const sy = (-_proj.y * 0.5 + 0.5) * rect.height;
          const dx = Math.abs(tapX - sx);
          const dy = Math.abs(tapY - sy);
          if (dx <= 34 && dy <= 48) {
            const sc = Math.hypot(dx, dy * 0.8);
            if (sc < bestScore) { bestScore = sc; pickedClone = c; }
          }
        }
      }
      if (pickedClone) {
        pickedClone.goal = null;
        pickedClone.pauseTimer = 6.0;
        pickedClone.yaw = Math.atan2(selfPos.x - pickedClone.x, selfPos.z - pickedClone.z);
        pickedClone.mesh.rotation.y = pickedClone.yaw;
        if (onSelectClone) onSelectClone(pickedClone.data);
        return;
      }
    }

    // 2.1) 检测是否点击了在线真实玩家（单点查看玩家名片）
    if (remotes.size > 0 && onSelectRemote) {
      const remoteMeshes = [];
      for (const r of remotes.values()) if (r.mesh && r.uid > 0) remoteMeshes.push(r.mesh);
      let pickedRemote = null;
      if (remoteMeshes.length) {
        const rHits = raycaster.intersectObjects(remoteMeshes, true);
        if (rHits.length) {
          let obj = rHits[0].object;
          while (obj && !obj.userData.vcRemoteWsId) obj = obj.parent;
          if (obj && obj.userData.vcRemoteWsId) {
            pickedRemote = remotes.get(obj.userData.vcRemoteWsId) || null;
          }
        }
      }
      if (pickedRemote && pickedRemote.uid > 0) {
        onSelectRemote(pickedRemote.uid);
        return;
      }
    }

    // 2.2) 检测是否直接点击了社团 3D 宠物（猫 / 狗）！
    if (petEntity?.mesh) {
      const petHits = raycaster.intersectObjects([petEntity.mesh], true);
      if (petHits.length) {
        petEntity.hopTimer = 0.72;
        petEntity.goal = null;
        petEntity.pauseTimer = 3.6;
        petEntity.yaw = Math.atan2(selfPos.x - petEntity.x, selfPos.z - petEntity.z);
        if (onInteractTarget) {
          onInteractTarget({
            id: '__club_pet',
            kind: 'club_pet',
            title: `${petEntity.data?.speciesIcon || ''} 照顾「${petEntity.data?.name || '社团宠物'}」`,
            icon: petEntity.data?.speciesIcon || '',
            short: petEntity.data?.name || '社团宠物',
          });
        }
        return;
      }
    }

    // 2.5) 检测是否点击了可交互家具（沙发/吧椅/课桌/长桌/书架/公告栏/传送门）或室外庭院花床/宠物食水站！
    const allInteractables = getAllInteractables();
    if (allInteractables.length) {
      const iMeshes = allInteractables.map((x) => x.mesh).filter(Boolean);
      if (iMeshes.length) {
        const iHits = raycaster.intersectObjects(iMeshes, true);
        if (iHits.length) {
          const hit = iHits[0];
          let obj = hit.object;
          let subSeatIndex = null;
          while (obj && !obj.userData.vcInteract) {
            if (subSeatIndex === null && Number.isInteger(obj.userData?.vcSubSeatIndex)) {
              subSeatIndex = obj.userData.vcSubSeatIndex;
            }
            obj = obj.parent;
          }
          if (obj && obj.userData.vcInteract) {
            const matched = allInteractables.find((x) => x.mesh === obj) || {
              id: obj.userData.vcDecoId || 'interact',
              ...obj.userData.vcInteract,
            };
            const hitPoint = hit.point ? { x: +hit.point.x.toFixed(3), y: +hit.point.y.toFixed(3), z: +hit.point.z.toFixed(3) } : null;
            // 若点击点就在吧台高脚椅附近（<=0.44m），自动判为点击对应吧椅，手感更宽容顺滑！
            if (subSeatIndex === null && matched.decoType === 'coffee_bar' && hitPoint && Array.isArray(matched.seats)) {
              let bestIdx = -1;
              let bestD = 0.44;
              matched.seats.forEach((st, idx) => {
                const d = Math.hypot(st.x - hitPoint.x, st.z - hitPoint.z);
                if (d < bestD) { bestD = d; bestIdx = idx; }
              });
              if (bestIdx >= 0) subSeatIndex = bestIdx;
            }
            if (onInteractTarget) {
              onInteractTarget({
                ...matched,
                ...(hitPoint ? { hitPoint } : {}),
                ...(subSeatIndex !== null ? { subSeatIndex } : {}),
              });
            }
            return;
          }
        }
      }
    }

    // 2.8) 漫游态点击非交互型装饰/定制 3D 模型（房主/社长有编辑权时）：直接选中并在模型周围弹出手动微调条
    if (!editMode && typeof canEditRoom === 'function' && canEditRoom() && roomData.decoGroup) {
      const decoHits = raycaster.intersectObjects(roomData.decoGroup.children, true);
      if (decoHits.length) {
        let obj = decoHits[0].object;
        while (obj && !obj.userData.vcDecoId) obj = obj.parent;
        if (obj && obj.userData.vcDecoId) {
          setEditMode(true);
          selectDecoById(obj.userData.vcDecoId);
          return;
        }
      }
    }

    // 3) 点击地面寻路漫步（与大世界「鼠标位移」开关同步，默认关闭；点击 NPC/分身/宠物/家具互动与编辑选物不受影响）
    if (typeof getClickMove !== 'function' || !getClickMove()) return;
    if (raycaster.ray.intersectPlane(floorPlane, _hitPt)) {
      const b = roomData.bounds;
      const gx = THREE.MathUtils.clamp(_hitPt.x, b.minX, b.maxX);
      const gz = THREE.MathUtils.clamp(_hitPt.z, b.minZ, b.maxZ);
      selfGoal = { x: gx, z: gz };
      if (goalRing) {
        goalRing.position.set(gx, currentRoomKey === 'plaza' ? 0.16 : 0.13, gz);
        goalRing.visible = true;
        goalRingAge = 0;
      }
    }
  }

  function updateCamera(dt) {
    if (!camera) return;
    if (followSelf) {
      const wantX = THREE.MathUtils.clamp(selfPos.x, -18.0, 18.0);
      const wantZ = THREE.MathUtils.clamp(selfPos.z - 1.2, -14.0, 14.0);
      const k = 1 - Math.exp(-8 * dt);
      camTarget.x += (wantX - camTarget.x) * k;
      camTarget.z += (wantZ - camTarget.z) * k;
    }
    const horiz = Math.cos(camPitch) * camDist;
    const vert = Math.sin(camPitch) * camDist;
    camera.position.set(
      camTarget.x + Math.sin(camYaw) * horiz,
      camTarget.y + vert,
      camTarget.z + Math.cos(camYaw) * horiz
    );
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();
  }

  function findNearestClone(maxDist = Infinity) {
    let best = null;
    let bestD = maxDist;
    for (const c of clones.values()) {
      const d = Math.hypot(c.x - selfPos.x, c.z - selfPos.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best ? { ent: best, dist: bestD } : null;
  }

  function getAllInteractables() {
    const out = [];
    if (Array.isArray(roomData?.interactables)) out.push(...roomData.interactables);
    if (Array.isArray(gardenGroupData?.interactables)) out.push(...gardenGroupData.interactables);
    if (Array.isArray(petStationData?.interactables)) out.push(...petStationData.interactables);
    if (petEntity?.data) {
      out.push({
        id: '__club_pet',
        kind: 'club_pet',
        title: `${petEntity.data.speciesIcon || ''} 照顾「${petEntity.data.name}」`,
        icon: petEntity.data.speciesIcon || '',
        short: petEntity.data.name,
        x: petEntity.x,
        y: sampleFloorY(petEntity.x, petEntity.z),
        z: petEntity.z,
        radius: 2.35,
        mesh: petEntity.mesh,
      });
    }
    return out;
  }

  function findNearestInteractable(maxCloneDist = 5.2) {
    const nearClone = findNearestClone(maxCloneDist);
    let nearProp = null;
    let bestPropD = Infinity;
    for (const t of getAllInteractables()) {
      const d = Math.hypot((t.x || 0) - selfPos.x, (t.z || 0) - selfPos.z);
      const r = t.radius || 2.4;
      if (d <= r && d < bestPropD) {
        bestPropD = d;
        nearProp = t;
      }
    }
    if (nearClone && nearProp) {
      return nearClone.dist <= bestPropD
        ? { targetType: 'clone', key: `c:${nearClone.ent.key}`, ent: nearClone.ent, data: nearClone.ent.data, dist: nearClone.dist }
        : { targetType: 'prop', key: `p:${nearProp.id}`, prop: nearProp, data: nearProp, dist: bestPropD };
    }
    if (nearClone) {
      return { targetType: 'clone', key: `c:${nearClone.ent.key}`, ent: nearClone.ent, data: nearClone.ent.data, dist: nearClone.dist };
    }
    if (nearProp) {
      return { targetType: 'prop', key: `p:${nearProp.id}`, prop: nearProp, data: nearProp, dist: bestPropD };
    }
    return null;
  }

  function triggerInteract() {
    if (editMode) return false;
    lastActivityMs = performance.now();
    const near = findNearestInteractable(5.2);
    if (near) {
      selfGoal = null;
      selfInteractGoalKey = null;
      if (goalRing) goalRing.visible = false;
      if (near.targetType === 'clone') {
        const ent = near.ent;
        ent.goal = null;
        ent.pauseTimer = 6.0;
        ent.yaw = Math.atan2(selfPos.x - ent.x, selfPos.z - ent.z);
        ent.mesh.rotation.y = ent.yaw;
        if (onSelectClone) onSelectClone(ent.data);
        return true;
      }
      if (near.targetType === 'prop') {
        if (onInteractTarget) onInteractTarget(near.prop);
        return true;
      }
    }
    // 稍远时：轻点交互键自动走向最近一位 AI 分身（如大厅管家/分身）或最近交互家具
    const anyClone = findNearestClone(Infinity);
    if (anyClone) {
      const ent = anyClone.ent;
      selfGoal = { x: ent.x, z: ent.z };
      selfInteractGoalKey = ent.key;
      if (goalRing) {
        goalRing.position.set(ent.x, currentRoomKey === 'plaza' ? 0.16 : 0.135, ent.z);
        goalRing.visible = true;
        goalRingAge = 0;
      }
      return true;
    }
    const props = getAllInteractables();
    if (props.length) {
      let bestP = props[0];
      let bestD = Infinity;
      for (const p of props) {
        const d = Math.hypot((p.x || 0) - selfPos.x, (p.z || 0) - selfPos.z);
        if (d < bestD) { bestD = d; bestP = p; }
      }
      if (onInteractTarget) onInteractTarget(bestP);
      return true;
    }
    return false;
  }

  function updateSelf(dt) {
    if (!selfMesh || !roomData) return;
    let ix = 0, iz = 0;
    let wantRun = false;
    const locked = isStageMoveLocked();
    if (locked) {
      keys.clear();
      sprintTracker.reset();
      touchKeys.clear();
      joyVec.active = false;
      joyVec.x = 0;
      joyVec.y = 0;
      selfGoal = null;
      selfInteractGoalKey = null;
      if (goalRing) goalRing.visible = false;
    }
    const isTyping = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (!locked && !isTyping) {
      if (isActionKeyActive(keys, 'moveForward') || touchKeys.has('up')) iz -= 1;
      if (isActionKeyActive(keys, 'moveBack') || touchKeys.has('down')) iz += 1;
      if (isActionKeyActive(keys, 'moveLeft') || touchKeys.has('left')) ix -= 1;
      if (isActionKeyActive(keys, 'moveRight') || touchKeys.has('right')) ix += 1;
      if (sprintTracker.isSprinting()) wantRun = true;
      if (isActionKeyActive(keys, 'camRotateLeft')) camYaw += dt * 1.95;
      if (isActionKeyActive(keys, 'camRotateRight')) camYaw -= dt * 1.95;
    }
    if (Math.abs(camYawSnapDelta) > 0.001) {
      const step = camYawSnapDelta * (1 - Math.exp(-10 * dt));
      camYaw += step;
      camYawSnapDelta -= step;
    }
    if (!locked && joyVec.active) {
      ix += joyVec.x;
      iz += joyVec.y;
      if (joyVec.running) wantRun = true;
    }

    // 动物之森式推门入屋动画：若玩家按移动键/点地面寻路则立即平滑让权，否则自然推门走过迎宾门垫并关门！
    if (entryWalkAnim) {
      if (Math.hypot(ix, iz) > 0.05 || selfGoal) {
        cancelEntryWalkAnim({ snapInside: true });
      } else {
        if (!entryWalkAnim.paused) {
          entryWalkAnim.elapsed += dt;
        }
        applyEntryWalkPose(entryWalkAnim);
        if (!entryWalkAnim.paused && entryWalkAnim.elapsed >= entryWalkAnim.total) {
          cancelEntryWalkAnim({ snapInside: true });
        }
        return true;
      }
    }

    const walkSpd = currentRoomKey === 'plaza' ? 4.8 : 3.4;
    const runSpd = currentRoomKey === 'plaza' ? 7.8 : 5.2;
    let targetSpd = 0;
    let dirX = 0, dirZ = 0;

    if (Math.hypot(ix, iz) > 0.05) {
      selfGoal = null;
      selfInteractGoalKey = null;
      if (goalRing) goalRing.visible = false;
      // 相对当前镜头朝向移动（与外部主校园 2.5D 摇杆/WASD 完全一致）
      _fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)).normalize();
      _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw)).normalize();
      _moveVec.set(0, 0, 0).addScaledVector(_fwd, -iz).addScaledVector(_right, ix);
      const len = _moveVec.length();
      if (len > 0.001) {
        dirX = _moveVec.x / len;
        dirZ = _moveVec.z / len;
        const mag = Math.min(1, len);
        targetSpd = (wantRun ? runSpd : walkSpd) * (joyVec.active ? Math.max(0.45, mag) : 1);
      }
    } else if (selfGoal) {
      const dx = selfGoal.x - selfPos.x;
      const dz = selfGoal.z - selfPos.z;
      const d = Math.hypot(dx, dz);
      const arriveDist = selfInteractGoalKey ? 2.4 : 0.24;
      if (d < arriveDist) {
        const hitKey = selfInteractGoalKey;
        selfGoal = null;
        selfInteractGoalKey = null;
        if (goalRing) goalRing.visible = false;
        if (hitKey && clones.has(hitKey)) {
          const ent = clones.get(hitKey);
          ent.goal = null;
          ent.pauseTimer = 6.0;
          ent.yaw = Math.atan2(selfPos.x - ent.x, selfPos.z - ent.z);
          ent.mesh.rotation.y = ent.yaw;
          if (onSelectClone) onSelectClone(ent.data);
        }
      } else {
        dirX = dx / d;
        dirZ = dz / d;
        wantRun = d > 6.5;
        targetSpd = wantRun ? runSpd : walkSpd;
      }
    }

    // 平滑加减速（与外部主校园 #428 _curSpeed 一致，无突兀启停）
    const accelK = 1 - Math.exp(-14 * dt);
    selfCurSpeed += (targetSpd - selfCurSpeed) * accelK;
    if (targetSpd === 0 && selfCurSpeed < 0.08) selfCurSpeed = 0;

    const vx = dirX * selfCurSpeed;
    const vz = dirZ * selfCurSpeed;
    const moved = selfCurSpeed > 0.12 && (dirX !== 0 || dirZ !== 0);
    if (moved) {
      if (selfAction) clearSelfAction();
      if (currentRoomKey === 'plaza') followSelf = true;
      const nx = selfPos.x + vx * dt;
      const nz = selfPos.z + vz * dt;
      if (!isBlocked(nx, selfPos.z, 0.36)) selfPos.x = nx;
      if (!isBlocked(selfPos.x, nz, 0.36)) selfPos.z = nz;
      const targetYaw = Math.atan2(vx, vz);
      selfYaw = smoothYaw(selfYaw, targetYaw, dt * 13);
      const isRunAnim = selfCurSpeed > walkSpd * 1.15;
      selfWalkPhase += dt * (isRunAnim ? 12.2 : 8.8);
      applyStridePose(selfMesh.userData.limbs, selfWalkPhase, isRunAnim ? 0.92 : 0.62, isRunAnim);
    } else if (selfAction) {
      selfActionTime += dt;
      const meta = getCharacterActionMeta(selfAction);
      if (meta && !meta.loop && meta.duration > 0 && selfActionTime >= meta.duration) {
        clearSelfAction();
        resetNeutralPose(selfMesh.userData.limbs);
      } else {
        applyActionPose(selfMesh.userData.limbs, selfAction, selfActionTime, { seatMode: selfActionSeatMode });
      }
    } else {
      resetNeutralPose(selfMesh.userData.limbs);
    }

    const floorY = sampleFloorY(selfPos.x, selfPos.z);
    selfPos.y = floorY + selfActionYOffset;
    selfMesh.position.set(selfPos.x, selfPos.y, selfPos.z);
    selfMesh.rotation.y = selfYaw;

    // 检测附近可交互目标（AI 虚拟人分身/管家 OR 书架知识库/传送门等家具，用于移动端交互键亮起与 PC 端 F/Space 提示）
    const nearNow = editMode ? null : findNearestInteractable(4.6);
    const nextKey = nearNow ? nearNow.key : null;
    if (nextKey !== lastNearbyCloneKey) {
      lastNearbyCloneKey = nextKey;
      if (onNearbyCloneChange) onNearbyCloneChange(nearNow && nearNow.targetType === 'clone' ? nearNow.data : null);
      if (onNearbyInteractChange) onNearbyInteractChange(nearNow || null);
    }

    if (goalRing && goalRing.visible) {
      goalRing.position.y = floorY + 0.028;
      goalRingAge += dt;
      const s = 0.85 + Math.sin(goalRingAge * 8) * 0.16;
      goalRing.scale.setScalar(s);
    }

    moveSendTimer += dt;
    if (moveSendTimer >= 0.16) {
      moveSendTimer = 0;
      if (onSendMove) onSendMove('vmv', currentRoomKey, selfPos.x, selfPos.z, selfYaw, selfAction);
    }
    return moved || Boolean(selfAction);
  }

  function updateClones(dt) {
    if (!roomData) return false;
    let anyMoved = false;
    const b = roomData.indoorBounds || roomData.bounds;
    for (const c of clones.values()) {
      c.bubbleTimer -= dt;
      if (c.bubbleTimer <= 0) {
        c.bubbleShowing = !c.bubbleShowing;
        c.bubbleTimer = c.bubbleShowing ? (5.2 + Math.random() * 3.0) : (2.6 + Math.random() * 2.5);
      }

      if (c.goal) {
        const dx = c.goal.x - c.x;
        const dz = c.goal.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.25) {
          c.goal = null;
          c.pauseTimer = 2.6 + Math.random() * 4.2;
          resetNeutralPose(c.mesh.userData.limbs);
        } else {
          const spd = 1.65;
          const nx = c.x + (dx / d) * spd * dt;
          const nz = c.z + (dz / d) * spd * dt;
          if (!isBlocked(nx, nz, 0.44)) {
            c.x = nx;
            c.z = nz;
            c.yaw = smoothYaw(c.yaw, Math.atan2(dx, dz), dt * 9);
            c.walkPhase += dt * 6.5;
            applyStridePose(c.mesh.userData.limbs, c.walkPhase, 0.45, false);
            anyMoved = true;
          } else {
            c.goal = null;
            c.pauseTimer = 1.5;
            resetNeutralPose(c.mesh.userData.limbs);
          }
        }
      } else {
        c.pauseTimer -= dt;
        resetNeutralPose(c.mesh.userData.limbs);
        if (c.pauseTimer <= 0) {
          // 围绕自己的活动锚点轻松散步
          const rad = c.data.kind === 'recruit' ? 3.2 : 4.0;
          for (let tries = 0; tries < 5; tries++) {
            const a = Math.random() * Math.PI * 2;
            const r = 1.2 + Math.random() * rad;
            const tx = THREE.MathUtils.clamp(c.homeX + Math.cos(a) * r, b.minX + 0.5, b.maxX - 0.5);
            const tz = THREE.MathUtils.clamp(c.homeZ + Math.sin(a) * r, b.minZ + 0.5, b.maxZ - 0.5);
            if (!isBlocked(tx, tz, 0.46)) {
              c.goal = { x: tx, z: tz };
              break;
            }
          }
          if (!c.goal) c.pauseTimer = 2.5;
        }
      }

      const cFloorY = sampleFloorY(c.x, c.z);
      c.mesh.position.set(c.x, cFloorY, c.z);
      c.mesh.rotation.y = c.yaw;
      if (c.halo) c.halo.position.set(c.x, cFloorY + 0.028, c.z);
    }
    return anyMoved;
  }

  function updateClubPet(dt) {
    if (!petEntity || !roomData) return;
    const p = petEntity;
    p.wagPhase += dt * (p.data?.mood >= 70 ? 4.4 : 2.6);
    if (p.hopTimer > 0) p.hopTimer = Math.max(0, p.hopTimer - dt);

    p.bubbleTimer -= dt;
    if (p.bubbleTimer <= 0) {
      p.bubbleShowing = !p.bubbleShowing;
      p.bubbleTimer = p.bubbleShowing ? 4.6 : (6.5 + Math.random() * 5.0);
    }

    let moving = false;
    const b = roomData.bounds;
    if (p.goal) {
      const dx = p.goal.x - p.x;
      const dz = p.goal.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) {
        p.goal = null;
        p.pauseTimer = 3.2 + Math.random() * 4.5;
      } else {
        const spd = p.data?.health < 45 ? 1.1 : (p.data?.species === 'dog' ? 2.15 : 1.72);
        const nx = p.x + (dx / d) * spd * dt;
        const nz = p.z + (dz / d) * spd * dt;
        if (!isBlocked(nx, nz, 0.30)) {
          p.x = nx;
          p.z = nz;
          p.yaw = smoothYaw(p.yaw, Math.atan2(dx, dz), dt * 10);
          p.walkPhase += dt * (spd * 5.2);
          moving = true;
        } else {
          p.goal = null;
          p.pauseTimer = 1.6;
        }
      }
    } else {
      p.pauseTimer -= dt;
      if (p.pauseTimer <= 0) {
        // 宠物喜欢在室外阳光草坪、宠物游乐垫、宠物小窝前以及室内大厅中央自由巡逻撒欢！
        const ym = roomData.yardMeta;
        const spots = [];
        if (ym) {
          spots.push({ x: ym.petStationPos.x - 0.85, z: ym.petStationPos.z + 0.95 });
          if (ym.petPlayPos) spots.push({ x: ym.petPlayPos.x + 0.25, z: ym.petPlayPos.z + 0.25 });
          spots.push({ x: ym.pathX, z: ym.yardZ0 + 0.85 });
          spots.push({ x: ym.pathX, z: ym.yardZ0 + 2.55 });
          spots.push({ x: ym.pathX, z: ym.yardZ0 + 3.95 });
          spots.push({ x: -1.6, z: ym.yardZ0 + 1.55 });
          spots.push({ x: 0.4, z: ym.yardZ0 - 1.6 });
          spots.push({ x: -1.8, z: ym.yardZ0 - 2.4 });
        }
        for (let tries = 0; tries < 6; tries++) {
          let tx, tz;
          if (spots.length && Math.random() < 0.72) {
            const sp = spots[Math.floor(Math.random() * spots.length)];
            tx = sp.x + (Math.random() - 0.5) * 1.1;
            tz = sp.z + (Math.random() - 0.5) * 1.0;
          } else {
            tx = b.minX + 0.8 + Math.random() * Math.max(1, (b.maxX - b.minX - 1.6));
            tz = b.minZ + 0.8 + Math.random() * Math.max(1, (b.maxZ - b.minZ - 1.6));
          }
          tx = THREE.MathUtils.clamp(tx, b.minX + 0.4, b.maxX - 0.4);
          tz = THREE.MathUtils.clamp(tz, b.minZ + 0.4, b.maxZ - 0.4);
          if (!isBlocked(tx, tz, 0.34)) {
            p.goal = { x: tx, z: tz };
            break;
          }
        }
        if (!p.goal) p.pauseTimer = 2.4;
      }
    }

    if (p.interact) {
      p.interact.t += dt;
      if (p.interact.t >= (p.interact.duration || 3.4)) {
        p.interact = null;
      }
    }

    const fy = sampleFloorY(p.x, p.z);
    p.mesh.position.set(p.x, fy, p.z);
    p.mesh.rotation.y = p.yaw;
    const hopOffset = p.hopTimer > 0 ? Math.abs(Math.sin(p.hopTimer * Math.PI * 3.0)) * 0.24 : 0;
    animateClubPetMesh(p.mesh, p.walkPhase, moving, p.wagPhase, hopOffset, p.interact || null);
    return moving || p.hopTimer > 0 || Boolean(p.interact);
  }

  function updateRemotes(dt) {
    let anyMoved = false;
    for (const r of remotes.values()) {
      const dx = r.tx - r.x;
      const dz = r.tz - r.z;
      const dist = Math.hypot(dx, dz);
      const step = Math.min(1, dt * 8.5);
      r.x += dx * step;
      r.z += dz * step;
      r.yaw = smoothYaw(r.yaw, dist > 0.1 ? Math.atan2(dx, dz) : r.tyaw, dt * 11);
      const rFloorY = sampleFloorY(r.x, r.z);
      r.mesh.position.set(r.x, rFloorY, r.z);
      r.mesh.rotation.y = r.yaw;
      if (dist > 0.08) {
        r.walkPhase += dt * 8.5;
        applyStridePose(r.mesh.userData.limbs, r.walkPhase, 0.6, false);
        anyMoved = true;
      } else if (r.action) {
        r.actionTime = (r.actionTime || 0) + dt;
        const rSeatMode = (isStudyCapableStage() && r.action === 'sit') ? 'study_desk' : '';
        applyActionPose(r.mesh.userData.limbs, r.action, r.actionTime, rSeatMode ? { seatMode: rSeatMode } : null);
        anyMoved = true;
      } else {
        resetNeutralPose(r.mesh.userData.limbs);
      }
    }
    return anyMoved;
  }

  function projectLabel(dom, wx, wy, wz, viewW, viewH, bubbleText, showBubble) {
    _proj.set(wx, wy, wz).project(camera);
    if (_proj.z > 1 || _proj.z < -1 || _proj.x < -1.15 || _proj.x > 1.15 || _proj.y < -1.15 || _proj.y > 1.15) {
      if (dom._disp !== 'none') {
        dom._disp = 'none';
        dom.wrap.style.display = 'none';
      }
      return;
    }
    const sx = Math.round((_proj.x * 0.5 + 0.5) * viewW * 2) * 0.5;
    const sy = Math.round((-_proj.y * 0.5 + 0.5) * viewH * 2) * 0.5;
    if (dom._disp !== 'flex') {
      dom._disp = 'flex';
      dom.wrap.style.display = 'flex';
    }
    const tx = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
    if (dom._tx !== tx) {
      dom._tx = tx;
      dom.wrap.style.transform = tx;
    }
    if (showBubble && bubbleText) {
      if (dom._bubDisp !== 'block') {
        dom._bubDisp = 'block';
        dom.bub.style.display = 'block';
      }
      if (dom._bubTxt !== bubbleText) {
        dom._bubTxt = bubbleText;
        dom.bub.textContent = bubbleText;
      }
    } else if (dom._bubDisp !== 'none') {
      dom._bubDisp = 'none';
      dom.bub.style.display = 'none';
    }
  }

  function updateOverheads() {
    if (!camera || !overheadLayer) return;
    const viewW = cachedViewW || 600;
    const viewH = cachedViewH || 500;
    const now = performance.now();
    const nowWallMs = Date.now();
    const isStudyNow = isStudyCapableStage();

    if (selfDom) {
      const myUid = Number(getMyUserId ? getMyUserId() : 0);
      const mySeed = String((getPlayerSeed ? getPlayerSeed() : '') || (myUid > 0 ? myUid : ''));
      const mySelfRemark = typeof getSelfRemark === 'function' ? String(getSelfRemark() || '').trim() : '';
      syncOverheadIdentity(selfDom, { userId: myUid, seed: mySeed, remark: mySelfRemark, isSelf: true, isGuest: myUid <= 0, hidden: false });
      syncOverheadStudyBadge(selfDom, selfStudyState, nowWallMs, isStudyNow, selfCheerUntil > now);
      if (selfDom._signDisp !== 'none') { selfDom._signDisp = 'none'; selfDom.sign.style.display = 'none'; }
      const showBub = !!(selfBubble.text && now - selfBubble.at < 5500);
      const selfHeadOff = getActionHeadOffset(selfAction, selfActionSeatMode);
      projectLabel(selfDom, selfPos.x, sampleFloorY(selfPos.x, selfPos.z) + 1.78 + selfHeadOff, selfPos.z, viewW, viewH, selfBubble.text, showBub);
    }
    for (const c of clones.values()) {
      if (!c.dom) continue;
      if (c.dom._signDisp !== 'none') { c.dom._signDisp = 'none'; c.dom.sign.style.display = 'none'; }
      const showBub = !!(c.sayText && now - (c.sayAt || 0) < 5500);
      projectLabel(c.dom, c.x, sampleFloorY(c.x, c.z) + 1.78, c.z, viewW, viewH, c.sayText || '', showBub);
    }
    for (const r of remotes.values()) {
      const isFr = Boolean(r.uid > 0 && typeof isFriendUser === 'function' && isFriendUser(r.uid));
      const rm = (isFr && typeof getFriendRemark === 'function') ? getFriendRemark(r.uid) : '';
      syncOverheadIdentity(r.dom, { userId: r.uid, seed: r.seed, remark: rm, isSelf: false, isGuest: !(r.uid > 0), hidden: !isFr });
      syncOverheadStudyBadge(r.dom, r.study, nowWallMs, isStudyNow, (r.cheerUntil || 0) > now);
      const showBub = !!(r.sayText && now - r.sayAt < 5500);
      const rSeatMode = (isStudyNow && r.action === 'sit') ? 'study_desk' : '';
      const rHeadOff = getActionHeadOffset(r.action || '', rSeatMode);
      if (r.dom._signDisp !== 'none') { r.dom._signDisp = 'none'; r.dom.sign.style.display = 'none'; }
      projectLabel(r.dom, r.x, sampleFloorY(r.x, r.z) + 1.78 + rHeadOff, r.z, viewW, viewH, r.sayText, showBub);
    }
    if (petEntity?.dom) {
      if (petEntity.dom._signDisp !== 'none') { petEntity.dom._signDisp = 'none'; petEntity.dom.sign.style.display = 'none'; }
      const showPetBub = !!(petEntity.reactionText && now < (petEntity.reactionUntil || 0));
      projectLabel(
        petEntity.dom,
        petEntity.x,
        sampleFloorY(petEntity.x, petEntity.z) + 0.92,
        petEntity.z,
        viewW,
        viewH,
        petEntity.reactionText || '',
        showPetBub
      );
    }

    // 选中 3D 模型实时屏幕锚点投影（驱动模型周围浮动手动操控条）
    if (onDecoAnchor) {
      if (canDirectModelEdit() && selectedDecoId && roomData?.decoMeshes) {
        const dm = roomData.decoMeshes.get(selectedDecoId);
        if (dm) {
          if (typeof dm.userData._gizmoH !== 'number') {
            const bx = new THREE.Box3().setFromObject(dm);
            const h = Number.isFinite(bx.max.y) ? (bx.max.y - dm.position.y) : 1.4;
            dm.userData._gizmoH = THREE.MathUtils.clamp(h, 0.85, 3.0);
          }
          _proj.set(dm.position.x, dm.position.y + dm.userData._gizmoH + 0.28, dm.position.z).project(camera);
          if (_proj.z >= -1 && _proj.z <= 1) {
            const sx = (_proj.x * 0.5 + 0.5) * viewW;
            const sy = (-_proj.y * 0.5 + 0.5) * viewH;
            onDecoAnchor({ visible: true, x: sx, y: sy, viewW, viewH, dragging: Boolean(draggingDeco?.moved) });
          } else {
            onDecoAnchor({ visible: false });
          }
        } else {
          onDecoAnchor({ visible: false });
        }
      } else {
        onDecoAnchor({ visible: false });
      }
    }
  }

  function tick(ts) {
    if (!active) return;
    rafId = requestAnimationFrame(tick);
    if (typeof document !== 'undefined' && document.hidden) {
      lastTs = 0;
      lastRenderMs = -1;
      return;
    }
    if (!roomData) return;
    // 移动端全屏对话/工具面板遮挡舞台时暂停社区 3D 渲染（0 GPU 耗电）
    if (shadersWarmed && (cachedViewW < 10 || (typeof isStageOccluded === 'function' && isStageOccluded()))) {
      lastTs = 0;
      lastRenderMs = -1;
      return;
    }
    const pwr = isPowerSaveOn();
    const busyNow = Boolean(
      entryWalkAnim || selfGoal || joyVec.active || keys.size > 0 || touchKeys.size > 0 ||
      activePointers.size > 0 || Math.abs(camYawSnapDelta) > 0.002 || draggingDeco || draggingRegion
    );
    if (busyNow) lastActivityMs = ts;
    if (shadersWarmed && (isTouchDevice || pwr)) {
      const idleMs = pwr ? 2000 : 2500;
      const isIdle = (ts - lastActivityMs) > idleMs;
      const targetFps = pwr ? (isIdle ? 12 : 30) : (isIdle ? 15 : 45);
      const minInt = (1000 / targetFps) - 2.0;
      if (lastRenderMs > 0 && (ts - lastRenderMs) < minInt) return;
    }
    lastRenderMs = ts;

    const maxDt = (isTouchDevice || pwr) ? 0.11 : 0.05;
    const dt = lastTs ? Math.min(maxDt, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;

    const selfMoved = updateSelf(dt);
    const clonesMoved = updateClones(dt);
    const petMoved = updateClubPet(dt);
    if (cabinStudyKeepsakeGroup?.userData?.spinGlobe) {
      cabinStudyKeepsakeGroup.userData.spinGlobe.rotation.y += dt * 0.45;
    }
    const remotesMoved = updateRemotes(dt);
    if (selfMoved) lastActivityMs = ts;
    visualAnimTime += dt;
    roomData?.tickVisuals?.(visualTimeOverride !== null ? visualTimeOverride : visualAnimTime);
    updateCamera(dt);
    updateOverheads();

    // 按需烘焙阴影图：静态场景 0 阴影重绘，移动端与省电模式拉长阴影更新间隔进一步降功耗
    const shadowStepSec = pwr ? 0.60 : (isTouchDevice ? 0.30 : 0.08);
    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
      shadowAcc = 0;
    } else if (selfMoved || clonesMoved || petMoved || remotesMoved) {
      shadowAcc += dt;
      if (shadowAcc >= shadowStepSec) {
        renderer.shadowMap.needsUpdate = true;
        shadowAcc = 0;
      }
    }

    PIXEL_SHADING_UNIFORMS.uCamFocusDist.value = camDist;
    pixelPass.focusDepth = camDist;

    // 首次进入社区：先让出 1 帧避免 ensureInit+建景与着色器编译挤在同一同步帧，再用 compileAsync 并行预编译场景与后处理着色器，彻底消除首开 1200ms 停顿
    if (!shadersWarmed && !warmingShaders && renderer && pixelPass && !pixelPass._directFallback && typeof renderer.compileAsync === 'function') {
      if (!warmupYielded) {
        warmupYielded = true;
        return;
      }
      warmingShaders = true;
      const gl = renderer.getContext();
      if (gl && !gl.isContextLost()) {
        const prevRT = renderer.getRenderTarget();
        renderer.setRenderTarget(pixelPass._rt);
        Promise.race([
          renderer.compileAsync(scene, camera).then(() => pixelPass?.warmupAsync?.(renderer)),
          new Promise((res) => setTimeout(res, 1500)),
        ]).catch(() => {}).finally(() => {
          try { renderer.setRenderTarget(prevRT); } catch {}
          shadersWarmed = true;
          warmingShaders = false;
          shadowDirty = true;
        });
        return;
      }
      shadersWarmed = true;
      warmingShaders = false;
    }
    if (warmingShaders) return;

    pixelPass.render(renderer, null, null, dt, false);
    shadersWarmed = true;
  }

  function onKeyDown(e) {
    if (!active || isStageMoveLocked()) return;
    if (document.activeElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    // 编辑模式或点选模型快捷键：R / Shift+R 旋转家具、方向键微移、Delete 删除、Esc 取消选中
    if (canDirectModelEdit() && selectedDecoId && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.code === 'KeyR') {
        e.preventDefault();
        rotateSelectedDeco(e.shiftKey ? -Math.PI / 2 : Math.PI / 2);
        return;
      }
      if (e.code === 'ArrowUp')    { e.preventDefault(); moveSelectedDeco(0, 1, e.shiftKey ? 0.1 : 0.25); return; }
      if (e.code === 'ArrowDown')  { e.preventDefault(); moveSelectedDeco(0, -1, e.shiftKey ? 0.1 : 0.25); return; }
      if (e.code === 'ArrowLeft')  { e.preventDefault(); moveSelectedDeco(-1, 0, e.shiftKey ? 0.1 : 0.25); return; }
      if (e.code === 'ArrowRight') { e.preventDefault(); moveSelectedDeco(1, 0, e.shiftKey ? 0.1 : 0.25); return; }
      if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault();
        deleteSelectedDeco();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        selectDecoById(null);
        return;
      }
    }
    const isCtrlSprint = getBind('sprint') === 'ControlLeft' || getBind('sprint') === 'ControlRight';
    const isAltSprint = getBind('sprint') === 'AltLeft' || getBind('sprint') === 'AltRight';
    const noForeignMod = !e.metaKey && (!e.ctrlKey || isCtrlSprint || matchesBind(e.code, 'sprint')) && (!e.altKey || isAltSprint || matchesBind(e.code, 'sprint'));
    if (noForeignMod) {
      const moveCode = sprintTracker.onKeyDown(e);
      if (moveCode) {
        if (moveCode.startsWith('Arrow') || moveCode === 'Space' || moveCode === 'Tab') e.preventDefault();
        return;
      }
    }
    if (noForeignMod && (matchesBind(e.code, 'camRotateLeft') || matchesBind(e.code, 'camRotateRight'))) {
      e.preventDefault();
      keys.add(e.code);
    } else if (matchesBind(e.code, 'camToggleView') && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      camYawSnapDelta += Math.PI * 0.5;
    } else if (isInteractKeyCode(e.code) && !e.repeat && !e.metaKey) {
      e.preventDefault();
      triggerInteract();
    }
  }
  function onKeyUp(e) {
    keys.delete(e.code);
    sprintTracker.onKeyUp(e);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  onKeybindsChange(() => {
    keys.clear();
    sprintTracker.reset();
  });

  function start() {
    ensureInit();
    if (active) return;
    active = true;
    prevCampusFocusDist = PIXEL_SHADING_UNIFORMS.uCamFocusDist.value;
    syncMoodAndQuality();
    refreshPlayerOutfit();
    handleResize();
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (!active) return;
    active = false;
    cancelAnimationFrame(rafId);
    keys.clear();
    sprintTracker.reset();
    touchKeys.clear();
    joyVec.x = 0; joyVec.y = 0; joyVec.running = false; joyVec.active = false;
    activePointers.clear();
    pinching = false;
    dragMoved = false;
    selfCurSpeed = 0;
    selfGoal = null;
    selfInteractGoalKey = null;
    if (entryWalkAnim) cancelEntryWalkAnim({ snapInside: true });
    if (prevCampusFocusDist !== null) {
      PIXEL_SHADING_UNIFORMS.uCamFocusDist.value = prevCampusFocusDist;
      prevCampusFocusDist = null;
    }
    if (onSendMove) onSendMove('vleave', currentRoomKey, 0, 0, 0);
  }

  function focusClone(cloneKey) {
    const c = clones.get(cloneKey);
    if (!c) return;
    followSelf = false;
    camTarget.set(c.x, 0.9, c.z);
  }

  function releaseGpuContext() {
    stop();
    if (!renderer) return;
    if (unbindPointerEventsFn) {
      try { unbindPointerEventsFn(); } catch {}
      unbindPointerEventsFn = null;
    }
    if (resizeObs) {
      try { resizeObs.disconnect(); } catch {}
      resizeObs = null;
    }
    clearEditOverlays();
    clearAllClones();
    clearAllRemotes();
    if (petEntity) {
      if (petEntity.mesh && scene) scene.remove(petEntity.mesh);
      try { petEntity.mesh?.userData?.disposePet?.(); } catch {}
      removeOverheadDom(petEntity.dom);
      petEntity = null;
    }
    if (gardenGroupData) {
      if (gardenGroupData.group && scene) scene.remove(gardenGroupData.group);
      try { gardenGroupData.dispose?.(); } catch {}
      gardenGroupData = null;
    }
    if (petStationData) {
      if (petStationData.group && scene) scene.remove(petStationData.group);
      try { petStationData.dispose?.(); } catch {}
      petStationData = null;
    }
    if (roomData) {
      if (roomData.group && scene) scene.remove(roomData.group);
      try { roomData.dispose?.(); } catch {}
      roomData = null;
    }
    if (selfMesh) {
      disposeGroupDeep(selfMesh);
      selfMesh = null;
    }
    if (selfDom) {
      removeOverheadDom(selfDom);
      selfDom = null;
    }
    if (goalRing) {
      disposeGroupDeep(goalRing);
      goalRing = null;
    }
    if (decoSelectRing) {
      disposeGroupDeep(decoSelectRing);
      decoSelectRing = null;
    }
    if (pixelPass) {
      try { pixelPass.dispose(); } catch {}
      pixelPass = null;
    }
    try {
      intentionalGpuRelease = true;
      const dom = renderer.domElement;
      const gl = renderer.getContext?.();
      renderer.dispose();
      gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      if (dom && dom.parentNode) dom.parentNode.removeChild(dom);
    } catch {}
    renderer = null;
    scene = null;
    camera = null;
    hemiLight = null;
    sunLight = null;
    rimFillLight = null;
    interiorGlowLight = null;
    treeShared = null;
    currentRoomKey = '';
    shadersWarmed = false;
    warmingShaders = false;
    warmupYielded = false;
  }

  return {
    start,
    stop,
    releaseGpuContext,
    loadPlaza,
    loadClubClassroom,
    loadClubRoom,
    loadPersonalCabin,
    loadStudyRoom,
    setSelfStudyState,
    setStudyProgressVisual,
    showStudyCheerFx,
    sitOnStudySeat,
    getStudySeats: () => collectAvailableStudySeats().map((s) => ({ ...s })),
    applyClassroomBlueprint,
    rebuildClassroomDraft,
    setSizeTierDraft,
    setClones,
    setClubGarden,
    setClubPet,
    setRemotePlayers,
    showSpeechBubble,
    refreshPlayerOutfit,
    syncMoodAndQuality,
    syncPowerSave,
    handleResize,
    setEditMode,
    isEditMode: () => editMode,
    setRegionSelectMode,
    isRegionSelectMode: () => regionSelectMode,
    getSelectedRegion: () => (selectedRegion ? { ...selectedRegion } : null),
    setSelectedRegion,
    selectWholeSurface,
    clearSelectedRegion,
    getRoomSurfaceDims,
    screenToFloorHit,
    dropWarehouseItemAtClientPos,
    updatePlacedCustomPropParts,
    removeDecoById,
    updateShellDraft,
    addWindowInRegion,
    addWallPanelInRegion,
    clearWallRegion,
    addFloorZoneInRegion,
    clearFloorZonesInRegion,
    getDraftItems: () => draftItems.map((x) => ({ ...x })),
    getDraftLayout: () => cloneLayoutObj(draftLayout || currentClubInfo?.roomLayout || {}),
    getSelectedDecoId: () => selectedDecoId,
    getSelectedDecoObj: () => findSelectedDecoObj(selectedDecoId),
    selectDecoById,
    rotateSelectedDeco,
    moveSelectedDeco,
    deleteSelectedDeco,
    addDecorationItem,
    addCustomPropBlueprint,
    setSelectedDecoColor,
    setSelectedDecoInteract,
    focusClone,
    triggerInteract,
    setSelfAction,
    playPetInteraction,
    clearSelfAction,
    hasNearbyDuoPartner: (maxDist = 3.6) => Boolean(findNearestRemoteInRoom(maxDist)),
    clearMoveGoal: () => {
      selfGoal = null;
      selfInteractGoalKey = null;
      if (goalRing) goalRing.visible = false;
    },
    getSelfAction: () => selfAction,
    getSelfPos: () => ({ x: selfPos.x, y: selfPos.y, z: selfPos.z, yaw: selfYaw, speed: selfCurSpeed, sprinting: sprintTracker.isSprinting(), action: selfAction, seatMode: selfActionSeatMode }),
    getInteractables: () => getAllInteractables(),
    // 便于自动化测试与精准点选验证：把世界坐标投影到画布像素坐标并模拟真实点击
    projectWorldToCanvas: (wx, wy, wz) => {
      if (!camera || !renderer?.domElement) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      const v = new THREE.Vector3(wx, wy, wz).project(camera);
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
        ndcX: v.x,
        ndcY: v.y,
      };
    },
    setJoystick: (nx, ny, running, isActive) => {
      joyVec.x = nx || 0;
      joyVec.y = ny || 0;
      joyVec.running = !!running;
      joyVec.active = !!isActive;
    },
    setTouchDir: (dir, on) => { if (on) touchKeys.add(dir); else touchKeys.delete(dir); },
    rotateCam: (delta) => { camYaw += delta; },
    zoomCam: (factor) => {
      camZoom = THREE.MathUtils.clamp(camZoom * factor, 0.45, 2.45);
      if (camera) { camera.zoom = camZoom; camera.updateProjectionMatrix(); }
    },
    recenterCam: () => {
      if (currentRoomKey === 'plaza') {
        followSelf = false;
        camTarget.set(0, -0.35, 0.2);
      } else {
        followSelf = false;
        camTarget.set(roomData?.roomDims?.camTargetX ?? -0.9, 0.85, roomData?.roomDims?.camTargetZ ?? -0.2);
      }
      camYaw = Math.PI * 0.25;
      camZoom = 1.0;
      if (camera) { camera.zoom = camZoom; camera.updateProjectionMatrix(); }
    },
    setDebugCam: (tx, tz, zoom, yaw) => {
      followSelf = false;
      camTarget.set(tx, 0.9, tz);
      if (typeof yaw === 'number') camYaw = yaw;
      if (typeof zoom === 'number') {
        camZoom = THREE.MathUtils.clamp(zoom, 0.35, 2.5);
        if (camera) { camera.zoom = camZoom; camera.updateProjectionMatrix(); }
      }
    },
    getRoomKey: () => currentRoomKey,
    hasLoadedRoom: () => Boolean(roomData && currentRoomKey),
    getRoomKind: () => currentRoomKind,
    getRoomMeta: () => (currentRoomMeta ? { ...currentRoomMeta } : null),
    setCabinLightOverride: (mode) => {
      cabinLightOverride = ['auto', 'day', 'sunset', 'night'].includes(mode) ? mode : 'auto';
      syncMoodAndQuality();
      return cabinLightOverride;
    },
    getCabinLightOverride: () => cabinLightOverride,
    replayEntryAnim: () => startEntryWalkAnim(),
    setEntryAnimTime: (sec, { pause = true } = {}) => {
      const ed = roomData?.entryDoor;
      if (!ed || !ed.pivot) return null;
      const t = Math.max(0, Number(sec) || 0);
      entryWalkAnim = { elapsed: t, total: 1.38, ed, paused: Boolean(pause) };
      applyEntryWalkPose(entryWalkAnim);
      if (!pause && t >= entryWalkAnim.total) cancelEntryWalkAnim({ snapInside: true });
      return {
        active: Boolean(entryWalkAnim),
        elapsed: +t.toFixed(3),
        doorYaw: +(ed.pivot.rotation.y || 0).toFixed(3),
        selfPos: [+selfPos.x.toFixed(2), +selfPos.z.toFixed(2)],
      };
    },
    getEntryAnimState: () => ({
      active: Boolean(entryWalkAnim),
      elapsed: entryWalkAnim ? +entryWalkAnim.elapsed.toFixed(3) : 0,
      hasDoor: Boolean(roomData?.entryDoor?.pivot),
      doorYaw: roomData?.entryDoor?.pivot ? +(roomData.entryDoor.pivot.rotation.y || 0).toFixed(3) : 0,
      selfPos: [+selfPos.x.toFixed(2), +selfPos.z.toFixed(2)],
    }),
    findSafeStandSpot: (tx, tz, rot = 0, dist = 0.92) => {
      if (!roomData) return { x: selfPos.x, z: selfPos.z, yaw: selfYaw };
      const b = roomData.indoorBounds || roomData.bounds || { minX: -2.6, maxX: 2.6, minZ: -2.1, maxZ: 2.1 };
      const prefAng = rot;
      const candAngles = [
        prefAng, prefAng + 0.45, prefAng - 0.45, prefAng + 0.95, prefAng - 0.95,
        prefAng + Math.PI * 0.5, prefAng - Math.PI * 0.5, prefAng + Math.PI,
      ];
      for (const rMul of [1.0, 1.24, 0.78]) {
        const d = dist * rMul;
        for (const ang of candAngles) {
          const px = THREE.MathUtils.clamp(tx + Math.sin(ang) * d, b.minX + 0.25, b.maxX - 0.25);
          const pz = THREE.MathUtils.clamp(tz + Math.cos(ang) * d, b.minZ + 0.25, b.maxZ - 0.25);
          if (!isBlocked(px, pz, 0.28)) {
            return { x: +px.toFixed(2), z: +pz.toFixed(2), yaw: +Math.atan2(tx - px, tz - pz).toFixed(3) };
          }
        }
      }
      return { x: +selfPos.x.toFixed(2), z: +selfPos.z.toFixed(2), yaw: +Math.atan2(tx - selfPos.x, tz - selfPos.z).toFixed(3) };
    },
    togglePropVisual: (itemId) => {
      const grp = roomData?.decoMeshes?.get(itemId);
      if (!grp) return { ok: false, on: false };
      const nextOn = grp.userData._vcLightOff ? true : false;
      grp.userData._vcLightOff = !nextOn;
      let affected = 0;
      grp.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const m = o.material;
        if (m.userData?.vcWarmGlow) {
          o.visible = nextOn;
          affected++;
        } else if (m.emissive && (o.userData._vcOrigEmissive != null || m.emissiveIntensity > 0.14)) {
          if (o.userData._vcOrigMat == null) {
            o.userData._vcOrigEmissive = m.emissiveIntensity;
            o.userData._vcOrigMat = m;
            o.material = m.clone();
          }
          o.material.emissiveIntensity = nextOn ? (o.userData._vcOrigEmissive || 0.85) : 0.06;
          affected++;
        }
      });
      return { ok: affected > 0, on: nextOn, affected };
    },
    setVisualTime: (sec) => {
      visualTimeOverride = sec == null ? null : Math.max(0, Number(sec) || 0);
      if (roomData?.tickVisuals && visualTimeOverride !== null) {
        roomData.tickVisuals(visualTimeOverride);
      }
      return { override: visualTimeOverride, hasAnimatedVisuals: Boolean(roomData?.hasAnimatedVisuals) };
    },
    getDebugInfo: () => ({
      active,
      roomKey: currentRoomKey,
      roomKind: currentRoomKind,
      templateId: roomData?.templateId || '',
      cabinLightOverride,
      roomDims: roomData?.roomDims ? { w: roomData.roomDims.w, d: roomData.roomDims.d, h: roomData.roomDims.h } : null,
      entryDoor: roomData?.entryDoor ? { doorX: roomData.entryDoor.doorX, doorZ: roomData.entryDoor.doorZ, doorYaw: +(roomData.entryDoor.pivot?.rotation?.y || 0).toFixed(3) } : null,
      entryAnimActive: Boolean(entryWalkAnim),
      roomId: currentRoomMeta?.id || 0,
      cloneCount: clones.size,
      remoteCount: remotes.size,
      interactableCount: getAllInteractables().length,
      hasYard: Boolean(roomData?.yardMeta?.hasYard),
      gardenPlotCount: latestGardenPlots.length,
      hasClubPet: Boolean(petEntity),
      selfPos: [+selfPos.x.toFixed(2), +selfPos.z.toFixed(2)],
      selfYaw: +selfYaw.toFixed(2),
      camYaw: +camYaw.toFixed(3),
      selfSpeed: +selfCurSpeed.toFixed(2),
      sprinting: sprintTracker.isSprinting(),
      selfGoal: selfGoal ? [+selfGoal.x.toFixed(2), +selfGoal.z.toFixed(2)] : null,
      clickMoveEnabled: Boolean(typeof getClickMove === 'function' && getClickMove()),
      selfAction,
      selfActionSeatMode,
      editMode,
      regionSelectMode,
      selectedRegion: selectedRegion ? { ...selectedRegion } : null,
      sizeTier: roomData?.sizeTier || 'M',
      spaceMode: roomData?.spaceMode || 'indoor',
      decoCount: draftItems.length,
      vaseCount: draftItems.filter((x) => x.type === 'flower_vase' || x.type === 'flower_pot').length,
      potCount: draftItems.filter((x) => x.type === 'flower_pot' || x.vessel === 'pot').length,
      customPropCount: (draftLayout?.customProps || []).length,
      zoneCount: (draftLayout?.zones || []).length,
      partitionCount: (draftLayout?.partitions || []).length,
      shellWindowCount: (draftLayout?.shell?.windows || []).length,
      wallPanelCount: (draftLayout?.shell?.wallPanels || []).length,
      calls: pixelPass ? pixelPass.lastSceneCalls : 0,
      tris: pixelPass ? pixelPass.lastSceneTris : 0,
      interiorMode: Boolean(pixelPass?.interiorMode),
      hasAnimatedVisuals: Boolean(roomData?.hasAnimatedVisuals),
      edgesEnabled: Boolean(pixelPass?.grade?.edges),
      pixelPassDirectFallback: Boolean(pixelPass?._directFallback),
      pixelPassLiteGrade: Boolean(pixelPass?._liteGradeMode),
      textures: renderer ? renderer.info.memory.textures : 0,
      geometries: renderer ? renderer.info.memory.geometries : 0,
      powerSave: isPowerSaveOn(),
      dpr: renderer ? renderer.getPixelRatio() : 1,
    }),
  };
}
