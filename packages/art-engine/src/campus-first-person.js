/**
 * Campus Open Suite · 第一人称漫游控制器 (demo3d/campus-first-person.js)
 *
 * 独立轻量模块，复用现有场景、角色控制器、换装、步态相位、碰撞、渲染管线与室内数据：
 * - 独立透视相机（near=0.045，默认 FOV 72°，范围 35°–90°，会话内记忆）
 * - Pointer Lock + 未锁定单击锁定 / 拖动降级转头 + Esc 仅释放鼠标不退出视角
 * - 左右 Alt 独立环视（±135°），松开后按 exp(-14*dt) 平滑回正，不改变身体朝向与行进基准
 * - 低头见身体（仅本地隐藏 headGroup 与 X-Ray 剪影），换装重建自动同步、退出逐件还原
 * - 真实步态相位防晕晃动（走 1.5cm / 跑 3.0cm，横向 45%），默认开启并独立持久化
 * - 贴墙/门框/低顶防穿模偏移收束
 * - 多层室内 预设机位（1–9 / R 回本层起点）与自动导览（任意输入立即接管）
 * - 触控端右侧拖动转头（与左侧现有虚拟摇杆同时工作，不依赖 Pointer Lock）
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

const BOB_STORAGE_KEY = 'campus3d_fp_bob_v1';
const SENS_STORAGE_KEY = 'campus3d_fp_sens_v1';

export const FP_DEFAULTS = Object.freeze({
  eyeHeight: 1.44,       // 对应 Q 版主角 headBox 中心（~1.42–1.44m，总高 ~1.63m）
  eyeForward: 0.22,      // 沿身体水平正前方偏移
  near: 0.045,           // 近裁剪面，避免近处墙面/门窗/手脚裁切
  farOutdoor: 2000,
  farInterior: 260,
  fov: 72,
  minFov: 35,
  maxFov: 90,
  entryPitchDeg: -3.4,
  maxPitchUpDeg: 83,
  maxPitchDownDeg: -87,
  freeYawLimitDeg: 135,
  baseMouseSens: 0.003,
  wheelDegPerPx: 0.05,
  wheelMaxStepDeg: 10,
  bobWalkAmp: 0.015,
  bobRunAmp: 0.030,
  bobSideRatio: 0.45,
  bobSmoothRate: 16,
  freeReturnRate: 14,
  clickDragThresholdPx: 6,
});

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const PITCH_MAX = FP_DEFAULTS.maxPitchUpDeg * DEG2RAD;
const PITCH_MIN = FP_DEFAULTS.maxPitchDownDeg * DEG2RAD;
const FREE_YAW_LIMIT = FP_DEFAULTS.freeYawLimitDeg * DEG2RAD;

function wrapAngle(a) {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

function readBoolStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    return fallback;
  } catch {
    return fallback;
  }
}

function writeBoolStorage(key, val) {
  try {
    localStorage.setItem(key, val ? '1' : '0');
  } catch {}
}

function readNumStorage(key, fallback, min, max) {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isFinite(n)) return THREE.MathUtils.clamp(n, min, max);
  } catch {}
  return fallback;
}

function writeNumStorage(key, val) {
  try {
    localStorage.setItem(key, String(val));
  } catch {}
}

function normalizeWheelDeltaY(e, viewportH) {
  const dy = Number(e?.deltaY) || 0;
  if (e?.deltaMode === 1) return dy * 16;
  if (e?.deltaMode === 2) return dy * Math.max(120, viewportH || 720);
  return dy;
}

function supportsPointerLock(el) {
  return !!(el && typeof el.requestPointerLock === 'function');
}

function isLockedOnElement(el) {
  if (typeof document === 'undefined' || !el) return false;
  return document.pointerLockElement === el;
}

export function createFirstPersonController(opts) {
  const {
    domElement,
    player,
    getAspect,
    isInInterior,
    isUiBlocked,
    isMapOpen,
    isPhotoMode,
    isTouchDevice,
    isAltUsedAsSprint,
    isBlockedEye,
    getRoofAboveY,
    getInteriorGuide,
    getOldMainGuide,
    onShowBanner,
    onSetPhotoMode,
    onStateChange,
    onExitToRegular,
    onSwitchTo3D,
  } = opts;

  const initAspect = Math.max(0.25, typeof getAspect === 'function' ? getAspect() : 16 / 9);
  let sessionFov = FP_DEFAULTS.fov;
  const camera = new THREE.PerspectiveCamera(
    sessionFov,
    initAspect,
    FP_DEFAULTS.near,
    FP_DEFAULTS.farOutdoor
  );
  camera.rotation.order = 'YXZ';
  camera.name = 'FirstPerson_Camera';

  let active = false;
  let disposed = false;
  let pointerLocked = false;
  let lockRejected = false;
  let pointerLockAllowedHint = supportsPointerLock(domElement);
  let bobEnabled = readBoolStorage(BOB_STORAGE_KEY, true);
  let sensScale = readNumStorage(SENS_STORAGE_KEY, 1.0, 0.3, 2.5);

  let baseYaw = 0;
  let basePitch = FP_DEFAULTS.entryPitchDeg * DEG2RAD;
  let freeYaw = 0;
  let freePitch = 0;
  const altHeld = new Set();

  // 步态晃动状态
  let bobAmp = 0;
  let lastPlayerX = 0;
  let lastPlayerY = 0;
  let lastPlayerZ = 0;
  let hasLastPlayerPos = false;

  // 鼠标拖动/单击区分状态
  let mouseDrag = null; // { id, startX, startY, lastX, lastY, dragged, button, isTouch }
  let tourActive = false;
  let tourTime = 0;
  let tourFloorLevel = -1;
  let tourPath = null;
  let lastGuideLevel = -1;
  let presetMenuOpen = false;
  let savedViewBackup = null;

  // HUD 提示与室内导览快捷栏（零入侵原有面板）
  let hudEl = null;
  let statusEl = null;
  let tourBtnEl = null;
  let presetBtnEl = null;
  let presetMenuEl = null;
  let photoRestoreEl = null;
  let lastHudSyncKey = '';

  function ensureHud() {
    if (typeof document === 'undefined') return null;
    if (hudEl && document.body.contains(hudEl)) return hudEl;

    hudEl = document.createElement('div');
    hudEl.id = 'fp-hint-bar';
    hudEl.className = 'fp-hint-bar';
    hudEl.setAttribute('aria-live', 'polite');
    hudEl.hidden = true;

    const topRow = document.createElement('div');
    topRow.className = 'fp-hint-row';

    const modeBadge = document.createElement('span');
    modeBadge.className = 'fp-badge';
    modeBadge.textContent = '第一人称';
    topRow.appendChild(modeBadge);

    statusEl = document.createElement('span');
    statusEl.className = 'fp-status';
    topRow.appendChild(statusEl);

    const actions = document.createElement('span');
    actions.className = 'fp-actions';

    tourBtnEl = document.createElement('button');
    tourBtnEl.type = 'button';
    tourBtnEl.className = 'fp-act-btn';
    tourBtnEl.textContent = '自动导览';
    tourBtnEl.hidden = true;
    tourBtnEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    tourBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTour();
    });
    actions.appendChild(tourBtnEl);

    presetBtnEl = document.createElement('button');
    presetBtnEl.type = 'button';
    presetBtnEl.className = 'fp-act-btn';
    presetBtnEl.textContent = '机位';
    presetBtnEl.hidden = true;
    presetBtnEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    presetBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      presetMenuOpen = !presetMenuOpen;
      renderPresetMenu();
    });
    actions.appendChild(presetBtnEl);

    topRow.appendChild(actions);
    hudEl.appendChild(topRow);

    const subRow = document.createElement('div');
    subRow.className = 'fp-hint-sub';
    subRow.textContent = isTouchDevice?.()
      ? '左摇杆移动 · 右侧拖动转头 · 设置中关闭'
      : 'WASD 移动 · Shift 奔跑 · 滚轮变焦 · 按住 Alt 环视 · H 沉浸 · 设置中关闭';
    hudEl.appendChild(subRow);

    presetMenuEl = document.createElement('div');
    presetMenuEl.className = 'fp-preset-menu';
    presetMenuEl.hidden = true;
    presetMenuEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    presetMenuEl.addEventListener('click', (e) => e.stopPropagation());
    hudEl.appendChild(presetMenuEl);

    document.body.appendChild(hudEl);

    // 沉浸模式下保底退出按钮（触屏与桌面均可随时找回界面）
    photoRestoreEl = document.createElement('button');
    photoRestoreEl.type = 'button';
    photoRestoreEl.id = 'fp-photo-restore-btn';
    photoRestoreEl.className = 'fp-photo-restore-btn';
    photoRestoreEl.textContent = '显示界面 (H)';
    photoRestoreEl.hidden = true;
    photoRestoreEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    photoRestoreEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof onSetPhotoMode === 'function') onSetPhotoMode(false);
    });
    document.body.appendChild(photoRestoreEl);

    return hudEl;
  }

  function renderPresetMenu() {
    if (!presetMenuEl) return;
    const guide = (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
    if (!active || !presetMenuOpen || !guide || !Array.isArray(guide.views) || !guide.views.length) {
      presetMenuEl.hidden = true;
      return;
    }
    presetMenuEl.textContent = '';
    const views = guide.views;
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fp-preset-opt';
      const keyTag = i < 9 ? `${i + 1}. ` : '';
      b.textContent = `${keyTag}${v.label}`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        presetMenuOpen = false;
        presetMenuEl.hidden = true;
        applyPresetView(i);
      });
      presetMenuEl.appendChild(b);
    }
    const rBtn = document.createElement('button');
    rBtn.type = 'button';
    rBtn.className = 'fp-preset-opt';
    rBtn.textContent = 'R. 回本层起点';
    rBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      presetMenuOpen = false;
      presetMenuEl.hidden = true;
      applyPresetView(0);
    });
    presetMenuEl.appendChild(rBtn);
    presetMenuEl.hidden = false;
  }

  function syncHud() {
    ensureHud();
    if (!hudEl || !statusEl) return;
    const uiOpen = !!isUiBlocked?.();
    const mapOpen = !!isMapOpen?.();
    const photo = !!isPhotoMode?.();
    const touch = !!isTouchDevice?.();
    const guide = active && (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
    const hasGuide = !!(guide && Array.isArray(guide.views) && guide.views.length);

    if (photoRestoreEl) {
      photoRestoreEl.hidden = !(active && photo);
      photoRestoreEl.textContent = touch ? '显示界面' : '显示界面 (H)';
    }

    const showBar = false; // 保持画面纯净，不显示常驻第一人称提示框
    hudEl.hidden = !showBar;
    if (!showBar) {
      if (presetMenuEl) presetMenuEl.hidden = true;
      presetMenuOpen = false;
      return;
    }

    const fovRound = Math.round(sessionFov);
    let statusTxt = '';
    if (tourActive) {
      statusTxt = `导览中 · 移动或按 Esc 接管 · FOV ${fovRound}°`;
    } else if (touch) {
      statusTxt = `FOV ${fovRound}°`;
    } else if (pointerLocked) {
      statusTxt = `已锁定 · Esc 释放 · FOV ${fovRound}°`;
    } else if (!pointerLockAllowedHint || lockRejected) {
      statusTxt = `按住左键拖动转头 · FOV ${fovRound}°`;
    } else {
      statusTxt = `点击画面锁定 · 或拖动转头 · FOV ${fovRound}°`;
    }
    const key = `${statusTxt}|${hasGuide}|${tourActive}|${pointerLocked}`;
    if (key === lastHudSyncKey) return;
    lastHudSyncKey = key;

    statusEl.textContent = statusTxt;
    if (tourBtnEl) {
      tourBtnEl.hidden = !hasGuide;
      tourBtnEl.classList.toggle('on', tourActive);
      tourBtnEl.textContent = tourActive ? '停止导览' : '自动导览';
    }
    if (presetBtnEl) {
      presetBtnEl.hidden = !hasGuide;
    }
    if (!hasGuide && presetMenuEl) {
      presetMenuEl.hidden = true;
      presetMenuOpen = false;
    }
  }

  function releasePointerLock() {
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement === domElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch {}
    pointerLocked = false;
  }

  function requestLockFromUserGesture() {
    if (!active || disposed || isTouchDevice?.() || isUiBlocked?.() || isMapOpen?.()) return;
    if (!supportsPointerLock(domElement)) {
      pointerLockAllowedHint = false;
      syncHud();
      return;
    }
    if (isLockedOnElement(domElement)) {
      pointerLocked = true;
      syncHud();
      return;
    }
    try {
      const ret = domElement.requestPointerLock({ unadjustedMovement: false });
      if (ret && typeof ret.catch === 'function') {
        ret.catch(() => {
          // 某些浏览器拒绝无选项或用户拒锁时退回基础调用或拖动模式
          lockRejected = true;
          syncHud();
        });
      }
    } catch {
      try {
        const ret2 = domElement.requestPointerLock();
        if (ret2 && typeof ret2.catch === 'function') {
          ret2.catch(() => {
            lockRejected = true;
            syncHud();
          });
        }
      } catch {
        lockRejected = true;
        syncHud();
      }
    }
  }

  function clearTransientInputs() {
    altHeld.clear();
    mouseDrag = null;
  }

  function stopTour(silent = true) {
    if (!tourActive) return;
    tourActive = false;
    tourPath = null;
    tourFloorLevel = -1;
    lastHudSyncKey = '';
    syncHud();
    if (!silent && onShowBanner) onShowBanner('已接管第一人称视角');
  }

  function startTour() {
    const guide = (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
    if (!active || !guide || !Array.isArray(guide.path) || guide.path.length < 2) {
      if (onShowBanner) onShowBanner('当前场景暂无自动导览路线');
      return false;
    }
    tourActive = true;
    tourTime = 0;
    tourFloorLevel = guide.level;
    tourPath = guide.path;
    freeYaw = 0;
    freePitch = 0;
    presetMenuOpen = false;
    renderPresetMenu();
    lastHudSyncKey = '';
    syncHud();
    if (onShowBanner) onShowBanner(`${guide.buildingName || "室内"} ${guide.level}F 自动导览开始（移动/拖动/Esc 可随时接管）`);
    return true;
  }

  function toggleTour() {
    if (tourActive) {
      stopTour(false);
      return false;
    }
    return startTour();
  }

  function applyPresetView(index) {
    const guide = (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
    if (!active || !guide || !Array.isArray(guide.views) || !guide.views.length) return false;
    const clampedIdx = THREE.MathUtils.clamp(index, 0, guide.views.length - 1);
    const v = guide.views[clampedIdx];
    stopTour(true);
    const wy = Number.isFinite(v.wy) ? v.wy : guide.baseY;
    if (typeof player.teleport === 'function') {
      player.teleport(v.wx, v.wz, v.yaw, wy);
    } else {
      player.position.set(v.wx, wy, v.wz);
    }
    player.position.y = wy;
    if (player.root) player.root.position.set(v.wx, wy, v.wz);
    baseYaw = v.yaw;
    basePitch = THREE.MathUtils.clamp((v.pitchDeg || 0) * DEG2RAD, PITCH_MIN, PITCH_MAX);
    freeYaw = 0;
    freePitch = 0;
    player.firstPersonYaw = baseYaw;
    player.facingYaw = baseYaw;
    if (player.human) player.human.rotation.y = baseYaw;
    if (Number.isFinite(v.fov)) {
      sessionFov = THREE.MathUtils.clamp(v.fov, FP_DEFAULTS.minFov, FP_DEFAULTS.maxFov);
      camera.fov = sessionFov;
      camera.updateProjectionMatrix();
    }
    lastPlayerX = v.wx;
    lastPlayerY = wy;
    lastPlayerZ = v.wz;
    hasLastPlayerPos = true;
    bobAmp = 0;
    updateCameraTransform(0.016);
    lastHudSyncKey = '';
    syncHud();
    if (onShowBanner) onShowBanner(`机位 ${clampedIdx + 1} · ${v.label}`);
    return true;
  }

  function applyLookDelta(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (dx === 0 && dy === 0) return;
    if (tourActive) stopTour(true);
    const sens = FP_DEFAULTS.baseMouseSens * sensScale * (sessionFov / FP_DEFAULTS.fov);
    const dYaw = -dx * sens;
    const dPitch = -dy * sens;
    if (altHeld.size > 0) {
      freeYaw = THREE.MathUtils.clamp(freeYaw + dYaw, -FREE_YAW_LIMIT, FREE_YAW_LIMIT);
      const nextFinalPitch = THREE.MathUtils.clamp(basePitch + freePitch + dPitch, PITCH_MIN, PITCH_MAX);
      freePitch = nextFinalPitch - basePitch;
    } else {
      baseYaw = wrapAngle(baseYaw + dYaw);
      basePitch = THREE.MathUtils.clamp(basePitch + dPitch, PITCH_MIN, PITCH_MAX);
      if (player) player.firstPersonYaw = baseYaw;
    }
  }

  function updateCameraTransform(dt) {
    if (!active || !player) return;

    const inInt = !!isInInterior?.();
    const wantFar = inInt ? FP_DEFAULTS.farInterior : FP_DEFAULTS.farOutdoor;
    if (Math.abs(camera.far - wantFar) > 0.5) {
      camera.far = wantFar;
      camera.updateProjectionMatrix();
    }

    // 换层自动中止当前层导览
    const guide = (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
    if (guide && guide.level !== lastGuideLevel) {
      if (tourActive && guide.level !== tourFloorLevel) {
        stopTour(true);
      }
      lastGuideLevel = guide.level;
      lastHudSyncKey = '';
    } else if (!guide && lastGuideLevel !== -1) {
      if (tourActive) stopTour(true);
      lastGuideLevel = -1;
      lastHudSyncKey = '';
    }

    // 自动导览推进
    if (tourActive && tourPath && tourPath.length >= 2) {
      tourTime += Math.min(0.05, Math.max(0, dt));
      const total = tourPath[tourPath.length - 1].t;
      if (tourTime >= total) {
        const last = tourPath[tourPath.length - 1];
        player.position.set(last.wx, last.wy, last.wz);
        if (player.root) player.root.position.set(last.wx, last.wy, last.wz);
        baseYaw = last.yaw;
        basePitch = THREE.MathUtils.clamp((last.pitchDeg || 0) * DEG2RAD, PITCH_MIN, PITCH_MAX);
        player.firstPersonYaw = baseYaw;
        player.facingYaw = baseYaw;
        if (player.human) player.human.rotation.y = baseYaw;
        stopTour(true);
        if (onShowBanner) onShowBanner('本层导览已完成，已恢复自由漫游');
      } else {
        let idx = 0;
        while (idx < tourPath.length - 2 && tourPath[idx + 1].t < tourTime) idx++;
        const a = tourPath[idx];
        const b = tourPath[idx + 1];
        const span = Math.max(0.001, b.t - a.t);
        const u = THREE.MathUtils.clamp((tourTime - a.t) / span, 0, 1);
        const ease = u * u * (3 - 2 * u);
        const wx = THREE.MathUtils.lerp(a.wx, b.wx, ease);
        const wy = THREE.MathUtils.lerp(a.wy, b.wy, ease);
        const wz = THREE.MathUtils.lerp(a.wz, b.wz, ease);
        player.position.set(wx, wy, wz);
        if (player.root) player.root.position.set(wx, wy, wz);
        baseYaw = lerpAngle(a.yaw, b.yaw, ease);
        basePitch = THREE.MathUtils.clamp(THREE.MathUtils.lerp(a.pitchDeg || 0, b.pitchDeg || 0, ease) * DEG2RAD, PITCH_MIN, PITCH_MAX);
        player.firstPersonYaw = baseYaw;
        player.facingYaw = baseYaw;
        if (player.human) player.human.rotation.y = baseYaw;
      }
    }

    // 松开最后一个 Alt 后，临时环视偏角平滑归零，不改变基础行进方向
    if (altHeld.size === 0 && (Math.abs(freeYaw) > 1e-4 || Math.abs(freePitch) > 1e-4)) {
      const k = Math.exp(-FP_DEFAULTS.freeReturnRate * Math.min(0.05, Math.max(0.001, dt)));
      freeYaw *= k;
      freePitch *= k;
      if (Math.abs(freeYaw) <= 1e-4) freeYaw = 0;
      if (Math.abs(freePitch) <= 1e-4) freePitch = 0;
    }

    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    let movedHoriz = 0;
    let verticalJump = 0;
    if (hasLastPlayerPos) {
      movedHoriz = Math.hypot(px - lastPlayerX, pz - lastPlayerZ);
      verticalJump = Math.abs(py - lastPlayerY);
    }
    lastPlayerX = px;
    lastPlayerY = py;
    lastPlayerZ = pz;
    hasLastPlayerPos = true;

    // 真实步态相位晃动：仅步行/奔跑、脚下有支撑且实际发生水平位移时启用（过滤撞墙/腾空/传送/换层）
    const grounded = !player._airborne && !player.flyActive && !player.vehicle && !player.skating &&
      !player.patrolLocked && !(player.isSeatedOnBench && player.isSeatedOnBench()) &&
      !(player.isWishLocked && player.isWishLocked()) && !tourActive;
    const reallyStepping = grounded && player.isMoving && movedHoriz > 0.002 && movedHoriz < 1.2 && verticalJump < 0.7;

    if (!bobEnabled) {
      bobAmp = 0;
    } else {
      const targetAmp = reallyStepping
        ? (player.isSprintingNow ? FP_DEFAULTS.bobRunAmp : FP_DEFAULTS.bobWalkAmp)
        : 0;
      bobAmp += (targetAmp - bobAmp) * (1 - Math.exp(-FP_DEFAULTS.bobSmoothRate * Math.min(0.05, Math.max(0.001, dt))));
      if (bobAmp < 1e-5) bobAmp = 0;
    }

    // 身体水平前向与右向严格基于 baseYaw（Alt 环视时绝不绕角色平移）
    const bodyFwdX = Math.sin(baseYaw);
    const bodyFwdZ = Math.cos(baseYaw);
    const bodyRightX = -Math.cos(baseYaw);
    const bodyRightZ = Math.sin(baseYaw);

    // 眼高（若处于蹲坐/低顶门洞则自适应压低防止穿顶）
    let eyeY = py + FP_DEFAULTS.eyeHeight;
    if (player.isSeatedOnBench && player.isSeatedOnBench()) {
      eyeY = py + 1.05;
    } else if (player.vehicle) {
      eyeY = py + (player.vehicle.isCar ? 1.28 : 1.50);
    }
    if (typeof getRoofAboveY === 'function') {
      const ceilY = getRoofAboveY(px, pz, py + 0.55);
      if (Number.isFinite(ceilY) && ceilY > py + 0.9 && ceilY < eyeY + 0.14) {
        eyeY = Math.max(py + 0.85, ceilY - 0.14);
      }
    }

    // 前向眼位防穿墙/门框收束
    let effFwd = FP_DEFAULTS.eyeForward;
    if (typeof isBlockedEye === 'function') {
      const probes = [FP_DEFAULTS.eyeForward, 0.16, 0.10, 0.05, 0.02];
      effFwd = 0.02;
      for (let i = 0; i < probes.length; i++) {
        const d = probes[i];
        const tx = px + bodyFwdX * d;
        const tz = pz + bodyFwdZ * d;
        if (!isBlockedEye(tx, tz, 0.12, py)) {
          effFwd = d;
          break;
        }
      }
    }

    const phase = Number(player.walkPhase) || 0;
    const bobV = bobAmp > 0 ? bobAmp * Math.cos(2 * phase) : 0;
    const bobSide = bobAmp > 0 ? (FP_DEFAULTS.bobSideRatio * bobAmp * Math.sin(phase)) : 0;

    camera.position.set(
      px + bodyFwdX * effFwd + bodyRightX * bobSide,
      eyeY + bobV,
      pz + bodyFwdZ * effFwd + bodyRightZ * bobSide
    );

    const finalYaw = baseYaw + freeYaw;
    const finalPitch = THREE.MathUtils.clamp(basePitch + freePitch, PITCH_MIN, PITCH_MAX);
    // Campus Open Suite 角色 yaw=0 朝 +Z；Three.js 相机默认朝 -Z，因此 yaw+π 严格对齐人物正前方
    camera.rotation.order = 'YXZ';
    camera.rotation.set(finalPitch, finalYaw + Math.PI, 0);
    camera.updateMatrixWorld();

    syncHud();
  }

  function enter(optsEnter = {}) {
    if (active || disposed || !player) return false;
    savedViewBackup = optsEnter.backup || null;
    active = true;
    lockRejected = false;
    pointerLockAllowedHint = supportsPointerLock(domElement);
    baseYaw = Number.isFinite(player.facingYaw) ? player.facingYaw : 0;
    basePitch = FP_DEFAULTS.entryPitchDeg * DEG2RAD;
    freeYaw = 0;
    freePitch = 0;
    altHeld.clear();
    mouseDrag = null;
    bobAmp = 0;
    tourActive = false;
    presetMenuOpen = false;
    lastHudSyncKey = '';

    camera.aspect = Math.max(0.25, typeof getAspect === 'function' ? getAspect() : camera.aspect);
    camera.fov = sessionFov;
    camera.near = FP_DEFAULTS.near;
    camera.far = isInInterior?.() ? FP_DEFAULTS.farInterior : FP_DEFAULTS.farOutdoor;
    camera.updateProjectionMatrix();

    player.firstPersonMode = true;
    player.firstPersonYaw = baseYaw;
    player.facingYaw = baseYaw;
    if (typeof player.setFirstPersonHeadHidden === 'function') {
      player.setFirstPersonHeadHidden(true);
    }

    lastPlayerX = player.position.x;
    lastPlayerY = player.position.y;
    lastPlayerZ = player.position.z;
    hasLastPlayerPos = true;

    updateCameraTransform(0.016);
    if (optsEnter.requestLock !== false && !isTouchDevice?.() && !isUiBlocked?.() && !isMapOpen?.()) {
      requestLockFromUserGesture();
    }
    syncHud();
    if (typeof onStateChange === 'function') onStateChange(true);
    return true;
  }

  function exit({ silent = false } = {}) {
    if (!active) return savedViewBackup;
    const bk = savedViewBackup;
    savedViewBackup = null;
    active = false;
    tourActive = false;
    tourPath = null;
    presetMenuOpen = false;
    clearTransientInputs();
    releasePointerLock();
    bobAmp = 0;
    hasLastPlayerPos = false;
    lastGuideLevel = -1;
    lastHudSyncKey = '';

    if (player) {
      player.firstPersonMode = false;
      player.firstPersonYaw = null;
      if (typeof player.setFirstPersonHeadHidden === 'function') {
        player.setFirstPersonHeadHidden(false);
      }
      // 退出时同步身体朝向到离开瞬间的基础水平视线
      player.facingYaw = baseYaw;
      if (player.human) player.human.rotation.y = baseYaw;
    }

    syncHud();
    if (!silent && typeof onStateChange === 'function') onStateChange(false);
    return bk;
  }

  function handleResize(aspect) {
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  function setBobEnabled(on, persist = true) {
    bobEnabled = !!on;
    if (!bobEnabled) bobAmp = 0;
    if (persist) writeBoolStorage(BOB_STORAGE_KEY, bobEnabled);
    lastHudSyncKey = '';
    return bobEnabled;
  }

  function setSensitivityScale(scale, persist = true) {
    const n = Number(scale);
    if (!Number.isFinite(n)) return sensScale;
    sensScale = THREE.MathUtils.clamp(n, 0.3, 2.5);
    if (persist) writeNumStorage(SENS_STORAGE_KEY, sensScale);
    return sensScale;
  }

  function syncBodyAfterOutfit() {
    if (active && player && typeof player.setFirstPersonHeadHidden === 'function') {
      player.setFirstPersonHeadHidden(true);
    }
  }

  function handleKeyDown(e) {
    if (!active) return false;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)) {
      return false;
    }
    if (e.isComposing || e.keyCode === 229) return false;

    const code = e.code || '';
    if (code === 'AltLeft' || code === 'AltRight') {
      if (!isAltUsedAsSprint?.() && !isUiBlocked?.() && !isMapOpen?.()) {
        e.preventDefault();
        altHeld.add(code);
        if (tourActive) stopTour(true);
        return true;
      }
    }

    if (code === 'Escape') {
      if (tourActive && !isUiBlocked?.() && !isMapOpen?.()) {
        stopTour(false);
      }
      if (presetMenuOpen) {
        presetMenuOpen = false;
        renderPresetMenu();
        return true;
      }
      if (pointerLocked) {
        releasePointerLock();
        syncHud();
        return true;
      }
      return false;
    }

    if (isUiBlocked?.() || isMapOpen?.()) return false;

    // 导览期间按下任意移动/交互键立即接管
    if (tourActive && /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space|KeyF)$/.test(code)) {
      stopTour(false);
    }

    // 室内 1–9 快捷机位 & R 回本层起点（仅地图/UI 关闭且在支持导览的多层室内内无修饰键时生效）
    if (!e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
      const guide = (typeof getInteriorGuide === 'function' ? getInteriorGuide() : (typeof getOldMainGuide === 'function' ? getOldMainGuide() : null));
      if (guide && Array.isArray(guide.views) && guide.views.length) {
        if (/^Digit[1-9]$/.test(code)) {
          const idx = Number(code.slice(5)) - 1;
          if (idx < guide.views.length) {
            e.preventDefault();
            applyPresetView(idx);
            return true;
          }
        } else if (code === 'KeyR') {
          e.preventDefault();
          applyPresetView(0);
          return true;
        }
      }
    }
    return false;
  }

  function handleKeyUp(e) {
    const code = e.code || '';
    if (code === 'AltLeft' || code === 'AltRight') {
      altHeld.delete(code);
    }
  }

  // ---- DOM 事件监听（仅在 active 时响应，不干扰 2.5D/3D） ----
  const onPointerLockChange = () => {
    const nowLocked = isLockedOnElement(domElement);
    pointerLocked = nowLocked;
    if (nowLocked) lockRejected = false;
    lastHudSyncKey = '';
    syncHud();
  };
  const onPointerLockError = () => {
    pointerLocked = false;
    lockRejected = true;
    lastHudSyncKey = '';
    syncHud();
  };
  const onMouseMove = (e) => {
    if (!active || isUiBlocked?.() || isMapOpen?.()) return;
    if (pointerLocked && isLockedOnElement(domElement)) {
      applyLookDelta(e.movementX || 0, e.movementY || 0);
    }
  };
  const onCanvasPointerDown = (e) => {
    if (!active || isUiBlocked?.() || isMapOpen?.()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch') {
      // 左侧虚拟摇杆区域交由摇杆处理；右侧区域用于触控转头
      const w = window.innerWidth || 1000;
      if (e.clientX < w * 0.42) return;
    }
    if (pointerLocked) return;
    mouseDrag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      dragged: false,
      isTouch: e.pointerType === 'touch',
    };
  };
  const onWindowPointerMove = (e) => {
    if (!active || !mouseDrag || e.pointerId !== mouseDrag.id) return;
    if (isUiBlocked?.() || isMapOpen?.()) {
      mouseDrag = null;
      return;
    }
    const dx = e.clientX - mouseDrag.lastX;
    const dy = e.clientY - mouseDrag.lastY;
    mouseDrag.lastX = e.clientX;
    mouseDrag.lastY = e.clientY;
    if (!mouseDrag.dragged) {
      const dist = Math.hypot(e.clientX - mouseDrag.startX, e.clientY - mouseDrag.startY);
      if (dist >= FP_DEFAULTS.clickDragThresholdPx) {
        mouseDrag.dragged = true;
      }
    }
    if (mouseDrag.dragged) {
      const mul = mouseDrag.isTouch ? 1.45 : 1.0;
      applyLookDelta(dx * mul, dy * mul);
    }
  };
  const onWindowPointerUp = (e) => {
    if (!mouseDrag || e.pointerId !== mouseDrag.id) return;
    const wasClick = !mouseDrag.dragged && !mouseDrag.isTouch;
    mouseDrag = null;
    if (active && wasClick && !pointerLocked && !isUiBlocked?.() && !isMapOpen?.() && !isTouchDevice?.()) {
      requestLockFromUserGesture();
    }
  };
  const onWindowPointerCancel = (e) => {
    if (mouseDrag && e.pointerId === mouseDrag.id) mouseDrag = null;
  };
  const onWheel = (e) => {
    if (!active || isUiBlocked?.() || isMapOpen?.()) return;
    if (e.ctrlKey || e.metaKey) return; // 保留浏览器组合快捷键缩放
    e.preventDefault();
    e.stopImmediatePropagation();
    const dyPx = normalizeWheelDeltaY(e, domElement?.clientHeight || window.innerHeight);
    if (Math.abs(dyPx) < 0.01) return;
    const deltaDeg = THREE.MathUtils.clamp(
      dyPx * FP_DEFAULTS.wheelDegPerPx,
      -FP_DEFAULTS.wheelMaxStepDeg,
      FP_DEFAULTS.wheelMaxStepDeg
    );
    sessionFov = THREE.MathUtils.clamp(sessionFov + deltaDeg, FP_DEFAULTS.minFov, FP_DEFAULTS.maxFov);
    camera.fov = sessionFov;
    camera.updateProjectionMatrix();
    lastHudSyncKey = '';
    syncHud();
  };
  const onBlurOrHide = () => {
    clearTransientInputs();
    if (pointerLocked) releasePointerLock();
    lastHudSyncKey = '';
    syncHud();
  };
  const onVisibilityChange = () => {
    if (document.hidden) onBlurOrHide();
  };

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', onPointerLockError);
  window.addEventListener('mousemove', onMouseMove);
  domElement?.addEventListener('pointerdown', onCanvasPointerDown);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerCancel);
  domElement?.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('blur', onBlurOrHide);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    if (disposed) return;
    exit({ silent: true });
    disposed = true;
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('pointerlockerror', onPointerLockError);
    window.removeEventListener('mousemove', onMouseMove);
    domElement?.removeEventListener('pointerdown', onCanvasPointerDown);
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerCancel);
    domElement?.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('blur', onBlurOrHide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (hudEl && hudEl.parentNode) hudEl.parentNode.removeChild(hudEl);
    if (photoRestoreEl && photoRestoreEl.parentNode) photoRestoreEl.parentNode.removeChild(photoRestoreEl);
    hudEl = null;
    photoRestoreEl = null;
  }

  return {
    camera,
    isActive: () => active,
    isPointerLocked: () => pointerLocked,
    isTourActive: () => tourActive,
    getFov: () => sessionFov,
    setFov: (deg) => {
      const n = Number(deg);
      if (!Number.isFinite(n)) return sessionFov;
      sessionFov = THREE.MathUtils.clamp(n, FP_DEFAULTS.minFov, FP_DEFAULTS.maxFov);
      camera.fov = sessionFov;
      camera.updateProjectionMatrix();
      lastHudSyncKey = '';
      syncHud();
      return sessionFov;
    },
    getYaw: () => baseYaw,
    setYawPitch: (yaw, pitchDeg = FP_DEFAULTS.entryPitchDeg) => {
      if (Number.isFinite(yaw)) {
        baseYaw = wrapAngle(yaw);
        if (player && active) {
          player.firstPersonYaw = baseYaw;
          player.facingYaw = baseYaw;
          if (player.human) player.human.rotation.y = baseYaw;
        }
      }
      if (Number.isFinite(pitchDeg)) {
        basePitch = THREE.MathUtils.clamp(pitchDeg * DEG2RAD, PITCH_MIN, PITCH_MAX);
      }
      freeYaw = 0;
      freePitch = 0;
      if (active) updateCameraTransform(0.016);
    },
    getFreeAngles: () => ({ freeYawDeg: freeYaw * RAD2DEG, freePitchDeg: freePitch * RAD2DEG }),
    setAltFreeLookSimulated: (on) => {
      if (on) altHeld.add('AltLeft');
      else altHeld.delete('AltLeft');
    },
    applyLookDelta,
    getBobEnabled: () => bobEnabled,
    setBobEnabled,
    getBobAmp: () => bobAmp,
    getSensitivityScale: () => sensScale,
    setSensitivityScale,
    enter,
    exit,
    update: updateCameraTransform,
    handleResize,
    handleKeyDown,
    handleKeyUp,
    clearTransientInputs,
    releasePointerLock,
    requestLockFromUserGesture,
    syncBodyAfterOutfit,
    syncHud,
    startTour,
    stopTour,
    toggleTour,
    applyPresetView,
    getDebugState: () => ({
      active,
      pointerLocked,
      lockRejected,
      fov: +sessionFov.toFixed(2),
      baseYawDeg: +(baseYaw * RAD2DEG).toFixed(2),
      basePitchDeg: +(basePitch * RAD2DEG).toFixed(2),
      freeYawDeg: +(freeYaw * RAD2DEG).toFixed(2),
      freePitchDeg: +(freePitch * RAD2DEG).toFixed(2),
      bobEnabled,
      bobAmp: +bobAmp.toFixed(4),
      tourActive,
      altCount: altHeld.size,
      camPos: [+camera.position.x.toFixed(3), +camera.position.y.toFixed(3), +camera.position.z.toFixed(3)],
      near: camera.near,
      far: camera.far,
    }),
    dispose,
  };
}
