/**
 * 通用室内场景共享入座与全站互斥交互管理器 (zones/interior-kit/generic-seat-interact.js)
 * - 复用全站统一的 makeFixtureSpotId + window.__isCampusFixtureOccupied + player.enterCustomPose(networkAction)
 * - 复用全站统一的旁侧浮空菜单样式（.snowman-deco-menu / .snowman-deco-opt），零新增 CSS、零挤占底部动作栏
 * - 支持咖啡馆 / 电影院 / 奶茶店 / 地铁站等任意导出 group.userData.seats 的室内场景一键接入
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { applyActionPose, resetNeutralPose } from './character.js';
import { makeFixtureSpotId } from '../../world-kits/src/campus-benches.js';

export function attachGenericSeatInteract(built, opts = {}) {
  if (!built || !built.group) return built;
  const group = built.group;
  const origin = opts.origin || { x: group.position.x || 0, z: group.position.z || 0 };
  const menuId = String(opts.menuId || 'generic-seat-side-menu');
  const seatMode = String(opts.seatMode || 'bench');
  const sitLabel = String(opts.sitLabel || '坐下休息');
  const diningToggle = Boolean(opts.diningToggle);
  const seatOffsetY = Number.isFinite(Number(opts.seatOffsetY)) ? Number(opts.seatOffsetY) : -0.02;
  const interactRadius = Number.isFinite(Number(opts.interactRadius)) ? Number(opts.interactRadius) : 2.35;
  const allowSeatFn = typeof opts.allowSeatFn === 'function' ? opts.allowSeatFn : null;
  const getSeats = () => (Array.isArray(group.userData?.seats) ? group.userData.seats : []);
  const showBanner = (msg, ms = 2400) => {
    if (typeof opts.showBanner === 'function') {
      opts.showBanner(msg, ms);
    } else if (typeof window !== 'undefined' && typeof window.showCampusBanner === 'function') {
      window.showCampusBanner(msg, ms);
    }
  };

  let menuEl = null;
  let selected = null;
  let activePose = null;
  let cachedPlayer = null;
  let menuSig = '';
  const _proj = new THREE.Vector3();

  const seatWorldPos = (s) => ({
    wx: origin.x + (Number(s.lx) || 0),
    wy: Number.isFinite(Number(s.ly)) ? Number(s.ly) : 0.08,
    wz: origin.z + (Number(s.lz) || 0),
  });

  const isSeatOccupiedByAny = (s) => {
    if (!s) return true;
    if (s.occupied) return true;
    if (allowSeatFn && !allowSeatFn(s)) return true;
    if (typeof window !== 'undefined' && typeof window.__isCampusFixtureOccupied === 'function') {
      const { wx, wy, wz } = seatWorldPos(s);
      const sid = makeFixtureSpotId('seat', wx, wz, wy);
      if (window.__isCampusFixtureOccupied(wx, wy, wz, 'seat', sid)) return true;
    }
    return false;
  };

  const ensureMenuEl = () => {
    if (typeof document === 'undefined') return null;
    if (menuEl && menuEl.isConnected) return menuEl;
    const layer = document.getElementById('overhead-layer') || document.body;
    const el = document.createElement('div');
    el.id = menuId;
    el.className = 'snowman-deco-menu';
    el.style.display = 'none';
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => e.stopPropagation());
    layer.appendChild(el);
    menuEl = el;
    return el;
  };

  const hideMenu = () => {
    selected = null;
    menuSig = '';
    if (menuEl) {
      menuEl.style.display = 'none';
      menuEl.textContent = '';
    }
  };

  const stopPose = ({ keepPos = false } = {}) => {
    if (!activePose) return;
    const st = activePose;
    activePose = null;
    try { st.player?.exitCustomPose?.({ keepPos }); } catch {}
    try { st.cleanup?.(); } catch {}
    menuSig = '';
  };

  const resolveSeatPoseMode = (seat, eating) => {
    const base = String(seat?.seatMode || seatMode || 'bench');
    if (eating) {
      if (base === 'barstool' || base === 'barstool_eat') return 'barstool_eat';
      return 'dining_eat';
    }
    if (seat?.restSeatMode) return String(seat.restSeatMode);
    if (base === 'barstool_eat') return 'barstool';
    if (base === 'dining_eat') return 'chair';
    return base;
  };

  const startSitOnSeat = (seat, player, sitOpts = {}) => {
    if (!seat || !player || typeof player.enterCustomPose !== 'function') return false;
    if (activePose && activePose.spotId === seat.id) {
      if (typeof sitOpts.eating === 'boolean') {
        activePose.eating = sitOpts.eating;
        menuSig = '';
        return true;
      }
      stopPose();
      return true;
    }
    if (isSeatOccupiedByAny(seat)) {
      showBanner('该座位已被占用，换个空位吧');
      return false;
    }
    stopPose({ keepPos: true });
    const { wx, wy, wz } = seatWorldPos(seat);
    const yaw = Number(seat.yaw) || 0;
    const standDist = Number.isFinite(Number(seat.standDist)) ? Number(seat.standDist) : 0.72;
    const standX = Number.isFinite(Number(seat.exitLx)) ? origin.x + Number(seat.exitLx) : wx + Math.sin(yaw) * standDist;
    const standZ = Number.isFinite(Number(seat.exitLz)) ? origin.z + Number(seat.exitLz) : wz + Math.cos(yaw) * standDist;
    const spotNetId = makeFixtureSpotId('seat', wx, wz, wy);
    const defaultEating = typeof sitOpts.eating === 'boolean'
      ? sitOpts.eating
      : (diningToggle && (seat.seatMode === 'dining_eat' || seat.seatMode === 'barstool_eat' || seatMode === 'dining_eat'));
    let elapsedT = 0;

    const cleanup = () => {
      if (player.human?.userData?.limbs) resetNeutralPose(player.human.userData.limbs);
      if (player.human) player.human.position.set(0, 0, 0);
      if (player.silhouette) player.silhouette.visible = !player._fpHeadHidden && !player._indoorSuppressSil;
      if (activePose && activePose.spotId === seat.id) {
        activePose = null;
        menuSig = '';
      }
    };

    const poseState = { spotId: seat.id, seat, player, cleanup, eating: defaultEating };
    const ok = player.enterCustomPose({
      wx, wy, wz,
      facingYaw: yaw,
      standX, standY: wy, standZ,
      networkAction: spotNetId,
      onUpdate(pl, dt) {
        elapsedT += dt;
        const limbs = pl.human?.userData?.limbs;
        if (limbs) {
          resetNeutralPose(limbs);
          const curMode = diningToggle && (seat.kind !== 'meeting')
            ? resolveSeatPoseMode(seat, poseState.eating)
            : (seat.seatMode || seatMode);
          applyActionPose(limbs, 'sit', elapsedT, { seatMode: curMode });
        }
        pl.human.position.set(0, seatOffsetY, 0);
        pl.human.rotation.set(0, yaw, 0);
        if (pl.silhouette) pl.silhouette.visible = false;
      },
      onExit: cleanup,
    });
    if (ok) {
      activePose = poseState;
      menuSig = '';
      return true;
    }
    cleanup();
    return false;
  };

  const isReadonlyMode = () => (
    typeof document !== 'undefined' &&
    document.body &&
    (document.body.classList.contains('observe-mode') || document.body.classList.contains('off-campus-readonly'))
  );

  const renderMenu = () => {
    const el = ensureMenuEl();
    if (!el || !selected || isReadonlyMode()) {
      if (el) el.style.display = 'none';
      return;
    }
    const isHere = Boolean(activePose && activePose.spotId === selected.id);
    const isEating = Boolean(isHere && activePose.eating);
    const canEatHere = Boolean(diningToggle && selected.seat?.kind !== 'meeting');
    const sig = `${selected.id}|${isHere ? 1 : 0}|${isEating ? 1 : 0}`;
    if (sig === menuSig) return;
    menuSig = sig;
    el.textContent = '';
    if (isHere && canEatHere) {
      const eatBtn = document.createElement('button');
      eatBtn.type = 'button';
      eatBtn.className = `snowman-deco-opt${isEating ? ' is-on' : ''}`;
      eatBtn.textContent = isEating ? '☕ 歇会休息' : '🍜 坐着吃饭';
      eatBtn.onclick = (e) => {
        e.stopPropagation();
        if (activePose) {
          activePose.eating = !activePose.eating;
          menuSig = '';
          renderMenu();
        }
      };
      el.appendChild(eatBtn);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `snowman-deco-opt${isHere ? ' is-on' : ''}`;
    btn.textContent = isHere ? '起身离开' : (selected.seat.label || sitLabel);
    btn.onclick = (e) => {
      e.stopPropagation();
      if (isHere) stopPose();
      else startSitOnSeat(selected.seat, cachedPlayer);
    };
    el.appendChild(btn);
  };

  const pickNearestSeat = (player, maxDist = interactRadius) => {
    if (!player) return null;
    const seats = getSeats();
    if (!seats.length) return null;
    if (activePose) {
      const { wx, wy, wz } = seatWorldPos(activePose.seat);
      return { id: activePose.spotId, seat: activePose.seat, wx, wy: wy + 1.05, wz };
    }
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      if (isSeatOccupiedByAny(s)) continue;
      const { wx, wy, wz } = seatWorldPos(s);
      if (Math.abs(py - wy) > 1.45) continue;
      const d = Math.hypot(px - wx, pz - wz);
      if (d < bestD) {
        bestD = d;
        best = { id: s.id, seat: s, wx, wy: wy + 1.05, wz };
      }
    }
    return best;
  };

  const isPlayerInBounds = (player) => {
    if (!player || !Array.isArray(built.interiorBounds) || !built.interiorBounds.length) return true;
    const px = player.position.x;
    const pz = player.position.z;
    for (let i = 0; i < built.interiorBounds.length; i++) {
      const b = built.interiorBounds[i];
      if (px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ) return true;
    }
    return false;
  };

  const origUpdate = built.update;
  const origInteract = built.interact;
  const origTryInteract = built.tryInteract;
  const origClearSelection = built.clearSelection;
  const origDispose = built.dispose;

  built.update = (dt, elapsed, ctx) => {
    if (typeof origUpdate === 'function') origUpdate(dt, elapsed, ctx);
    const player = ctx?.player;
    const cam = ctx?.camera;
    if (player) cachedPlayer = player;
    const inside = Boolean(group.visible && player && isPlayerInBounds(player));
    if (!inside) {
      if (selected) hideMenu();
      if (activePose) stopPose({ keepPos: true });
      return;
    }
    // 列车离站等动态禁用条件触发时自动安全起身
    if (activePose && allowSeatFn && !allowSeatFn(activePose.seat)) {
      stopPose();
    }
    if (!cam || ctx?.inputBlocked || isReadonlyMode() || player.isSeatedOnBench?.()) {
      if (menuEl) menuEl.style.display = 'none';
      if (isReadonlyMode() && selected) hideMenu();
      return;
    }
    const near = pickNearestSeat(player);
    if (near) {
      if (!selected || selected.id !== near.id) {
        selected = near;
        menuSig = '';
      }
    } else if (selected) {
      const dist = Math.hypot(player.position.x - selected.wx, player.position.z - selected.wz);
      if (dist > 8.5 || isSeatOccupiedByAny(selected.seat)) hideMenu();
    }
    if (!selected) {
      if (menuEl) menuEl.style.display = 'none';
      return;
    }
    renderMenu();
    const el = ensureMenuEl();
    if (!el) return;
    _proj.set(selected.wx, selected.wy, selected.wz).project(cam);
    if (_proj.z > 1 || _proj.x < -1.08 || _proj.x > 1.08 || _proj.y < -1.08 || _proj.y > 1.08) {
      el.style.display = 'none';
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
    el.style.display = 'flex';
    el.style.left = `${Math.round(Math.min(window.innerWidth - 135, Math.max(92, sx + 48)))}px`;
    el.style.top = `${Math.round(Math.min(window.innerHeight - 90, Math.max(76, sy - 20)))}px`;
  };

  built.interact = (camera, pointerNdc, player = null) => {
    if (isReadonlyMode()) return false;
    if (typeof origInteract === 'function' && origInteract(camera, pointerNdc, player)) return true;
    if (!group.visible || !camera || !pointerNdc || !player || !isPlayerInBounds(player)) return false;
    cachedPlayer = player;
    const seats = getSeats();
    if (!seats.length) return false;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointerNdc, camera);
    const hit = new THREE.Vector3();
    let best = null;
    let bestD = 1.15;
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      if (isSeatOccupiedByAny(s)) continue;
      const { wx, wy, wz } = seatWorldPos(s);
      if (Math.abs(player.position.y - wy) > 1.55) continue;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(wy + 0.45));
      if (!ray.ray.intersectPlane(plane, hit)) continue;
      const d = Math.hypot(hit.x - wx, hit.z - wz);
      if (d < bestD && Math.hypot(player.position.x - wx, player.position.z - wz) <= 8.5) {
        bestD = d;
        best = { id: s.id, seat: s, wx, wy: wy + 1.05, wz };
      }
    }
    if (!best) return false;
    selected = best;
    menuSig = '';
    renderMenu();
    return true;
  };

  built.tryInteract = () => {
    if (isReadonlyMode()) return false;
    if (typeof origTryInteract === 'function' && origTryInteract()) return true;
    if (!group.visible || !cachedPlayer || !isPlayerInBounds(cachedPlayer)) return false;
    const target = selected || pickNearestSeat(cachedPlayer);
    if (!target) return false;
    if (activePose && activePose.spotId === target.id) {
      stopPose();
      return true;
    }
    return startSitOnSeat(target.seat, cachedPlayer);
  };

  built.sitNearestDiningSeat = (player, { maxDist = 5.2, eating = true } = {}) => {
    const pl = player || cachedPlayer;
    if (!pl || !group.visible || !isPlayerInBounds(pl)) return false;
    cachedPlayer = pl;
    if (activePose) {
      activePose.eating = Boolean(eating);
      menuSig = '';
      return true;
    }
    const near = pickNearestSeat(pl, maxDist);
    if (!near) return false;
    return startSitOnSeat(near.seat, pl, { eating });
  };

  built.clearSelection = () => {
    if (typeof origClearSelection === 'function') origClearSelection();
    hideMenu();
  };

  built.dispose = () => {
    stopPose({ keepPos: true });
    hideMenu();
    if (menuEl) {
      try { menuEl.remove(); } catch {}
      menuEl = null;
    }
    if (typeof origDispose === 'function') origDispose();
  };

  return built;
}
