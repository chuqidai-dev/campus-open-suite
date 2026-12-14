// 校园禁烟与秩序玩法 / 抓捕奖励 / 起飞 / 吸烟 / 弹跳 / 校园卫士 / 红牌惩罚 · 前端状态总控

export const SMOKE_DURATION_SEC = 15;
export const SMOKE_CD_SEC = 600;
export const SMOKE_PENALTY_SEC = 180;
export const SMOKE_SMELL_SEC = 60;
export const SMOKE_SMELL_RADIUS_M = 10;
export const POUND_GRANT_COUNT = 3;
export const BOUNCE_GRANT_SEC = 30;
export const FLY_GRANT_SEC = 60;
export const GOLD_NAME_POINTS = 5;
export const GUARDIAN_POINTS = 50;
export const CRIME_PENALTY_POINTS = 5;
export const FAINT_DURATION_SEC = 2;
export const FALL_FAINT_DROP_M = 6.8; // 超过 2 层（约 6.8m）坠落触发 2 秒昏倒眩晕
export const ARREST_PROMPT_DIST_M = 2.4; // 约 1 人身位内显示抓捕按钮

export function findNoVehicleZone() {
  return null;
}

export function formatPatrolTime(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function createCampusPatrolClient(opts = {}) {
  const {
    sendWS = () => {},
    isWsConnected = () => false,
    showBanner = () => {},
    onStateChange = () => {},
    onGuardianLiverySync = () => {},
    onActionForce = () => {},
    onSmokeDone = () => {},
    onPoundEmpty = () => {},
    onBounceEmpty = () => {},
    onFlyEmpty = () => {},
  } = opts;

  const state = {
    points: 0,
    totalCatches: 0,
    flySec: 0,
    flyActive: false,
    bounceSec: 0,
    bounceActive: false,
    poundCount: 0,
    noSmokeRemSec: 0,
    smokeCdRemSec: 0,
    smokingRemSec: 0,
    smellRemSec: 0,
    faintRemSec: 0,
    carryPartnerId: 0,
    carryPartnerName: '',
    carriedById: 0,
    carriedByName: '',
    carryMode: '',
    hasServerSync: false,
  };

  let _wasGuardian = false;
  let _uiDirty = true;

  function emitChange() {
    _uiDirty = true;
    const isG = Math.max(state.points || 0, state.totalCatches || 0) >= GUARDIAN_POINTS;
    if (isG !== _wasGuardian) {
      _wasGuardian = isG;
      try { onGuardianLiverySync(isG); } catch {}
    }
    try { onStateChange(state); } catch {}
  }

  function isGuardian() {
    return Math.max(state.points || 0, state.totalCatches || 0) >= GUARDIAN_POINTS;
  }

  function hasGoldName() {
    return Math.max(state.points || 0, state.totalCatches || 0) >= GOLD_NAME_POINTS;
  }

  function isSmoking() {
    return state.smokingRemSec > 0;
  }

  function hasSmell() {
    return state.smellRemSec > 0;
  }

  function isFainted() {
    return state.faintRemSec > 0;
  }

  function hasRedCard() {
    return state.noSmokeRemSec > 0;
  }

  function isWalkOnly() {
    return state.noSmokeRemSec > 0;
  }

  function isControlsLocked() {
    return state.smokingRemSec > 0 || state.faintRemSec > 0 || state.carriedById > 0;
  }

  function isCarrying() {
    return state.carryPartnerId > 0;
  }

  function isCarried() {
    return state.carriedById > 0;
  }

  function isFlying() {
    return !!(state.flyActive && !isControlsLocked());
  }

  function isBouncing() {
    return false;
  }

  function canMountVehicle() {
    if (state.smokingRemSec > 0) {
      return { ok: false, reason: '吸烟动作中无法使用载具' };
    }
    if (state.faintRemSec > 0) {
      return { ok: false, reason: '眩晕昏倒中无法使用载具' };
    }
    return { ok: true, reason: '' };
  }

  function getSelfPublicBadge() {
    const sm = isSmoking() ? 1 : 0;
    const sl = hasSmell() ? 1 : 0;
    const ns = state.noSmokeRemSec > 0 ? 1 : 0;
    const rc = hasRedCard() ? 1 : 0;
    const dz = isFainted() ? 1 : 0;
    const fl = isFlying() ? 1 : 0;
    const bn = isBouncing() ? 1 : 0;
    const cl = state.carryPartnerId > 0 ? state.carryPartnerId : 0;
    const cb = state.carriedById > 0 ? state.carriedById : 0;
    const p = Math.max(0, Math.floor(state.points || 0));
    const gn = hasGoldName() ? 1 : 0;
    const gd = isGuardian() ? 1 : 0;
    if (!sm && !sl && !ns && !rc && !dz && !fl && !bn && !cl && !cb && p === 0 && !gn && !gd) return null;
    return { p, gn, gd, sm, sl, ns, rc, dz, fl, bn, cl, cb };
  }

  function applyOfflineCrimePenalty(reason) {
    const prevPoints = Math.max(0, Math.floor(state.points || 0));
    const prevTotal = Math.max(0, Math.floor(state.totalCatches || 0));
    const prevHonor = Math.max(prevPoints, prevTotal);
    if (prevHonor <= 0) return;
    const wasG = prevHonor >= GUARDIAN_POINTS;
    state.points = Math.max(0, prevPoints - CRIME_PENALTY_POINTS);
    state.totalCatches = Math.max(0, prevTotal - CRIME_PENALTY_POINTS);
    const lostG = wasG && Math.max(state.points, state.totalCatches) < GUARDIAN_POINTS;
    showBanner(lostG ? '违纪 -5 点 · 卫士撤销' : '违纪 · 点数 -5');
    emitChange();
  }

  // 每帧更新倒计时
  function update(dt, ctx = {}) {
    const step = Math.min(0.25, Math.max(0, dt || 0));
    let changed = false;

    if (state.noSmokeRemSec > 0) {
      state.noSmokeRemSec = Math.max(0, state.noSmokeRemSec - step);
      changed = true;
    }
    if (state.smokeCdRemSec > 0) {
      state.smokeCdRemSec = Math.max(0, state.smokeCdRemSec - step);
      changed = true;
    }
    if (state.smokingRemSec > 0) {
      state.smokingRemSec = Math.max(0, state.smokingRemSec - step);
      if (state.smokingRemSec <= 0 && !isWsConnected()) {
        // 离线单机体验时本地完成吸烟：获得 1 分钟烟味 debuff（捶地已全面免费开放，不再由吸烟发放）
        state.smellRemSec = SMOKE_SMELL_SEC;
        onActionForce('');
        showBanner('烟味 1 分钟');
      }
      changed = true;
    }
    if (state.smellRemSec > 0) {
      state.smellRemSec = Math.max(0, state.smellRemSec - step);
      changed = true;
    }
    if (state.faintRemSec > 0) {
      state.faintRemSec = Math.max(0, state.faintRemSec - step);
      if (state.faintRemSec <= 0) {
        onActionForce('');
      }
      changed = true;
    }

    // 起飞已全面开放无限时长，不再扣时或到期自动停飞

    // 已取消弹跳动作（全员默认随时二段跳）
    if (state.bounceActive) state.bounceActive = false;

    // 骑乘时自动退出起飞态
    const { vehicle = null } = ctx;
    if (vehicle) {
      if (state.flyActive) {
        state.flyActive = false;
        if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
        changed = true;
      }
    }

    if (changed) emitChange();
  }

  function requestSmoke(isRiding = false, isIndoor = false) {
    if (isIndoor) {
      showBanner('室内禁烟');
      return false;
    }
    if (isRiding) {
      showBanner('骑行中不可吸烟');
      return false;
    }
    if (state.flyActive) {
      showBanner('飞行中不可吸烟');
      return false;
    }
    if (state.faintRemSec > 0) {
      showBanner('眩晕中');
      return false;
    }
    if (state.smokingRemSec > 0) {
      showBanner(`吸烟中 ${Math.ceil(state.smokingRemSec)}s`);
      return false;
    }
    if (state.noSmokeRemSec > 0) {
      showBanner(`禁烟中 ${formatPatrolTime(state.noSmokeRemSec)}`);
      return false;
    }
    if (state.smokeCdRemSec > 0) {
      showBanner(`冷却中 ${formatPatrolTime(state.smokeCdRemSec)}`);
      return false;
    }
    if (isWsConnected()) {
      sendWS({ t: 'patrol_smoke' });
      // 先本地即时进入锁定，防止双击空窗，服务端 150ms 内回传精确状态
      state.smokingRemSec = SMOKE_DURATION_SEC;
      state.smokeCdRemSec = SMOKE_CD_SEC;
      onActionForce('smoke');
      emitChange();
      return true;
    }
    applyOfflineCrimePenalty('smoke');
    state.smokingRemSec = SMOKE_DURATION_SEC;
    state.smokeCdRemSec = SMOKE_CD_SEC;
    onActionForce('smoke');
    showBanner('吸烟中 15s');
    emitChange();
    return true;
  }

  function toggleFly(isRiding = false) {
    if (state.flyActive) {
      // 飞行在空中时不可中途中断，必须缓慢降落至地面或屋顶后自动结束
      showBanner('飞行中不可中断，请缓慢降落至地面或屋顶');
      return true;
    }
    if (isRiding) {
      showBanner('请先下车');
      return false;
    }
    if (state.smokingRemSec > 0 || state.faintRemSec > 0) {
      showBanner('当前无法起飞');
      return false;
    }
    state.flyActive = true;
    onActionForce('fly');
    if (isWsConnected()) sendWS({ t: 'patrol_fly', on: true });
    emitChange();
    return true;
  }

  function enterAutoFly() {
    if (state.flyActive) return true;
    if (state.smokingRemSec > 0 || state.faintRemSec > 0) return false;
    state.flyActive = true;
    if (isWsConnected()) sendWS({ t: 'patrol_fly', on: true });
    showBanner('高空已自动进入飞行，请缓慢降落');
    emitChange();
    return true;
  }

  function stopFlySilent() {
    if (!state.flyActive) return;
    state.flyActive = false;
    if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
    emitChange();
  }

  function toggleBounce() {
    // 弹跳动作已取消，全员默认随时二段跳
    state.bounceActive = false;
    return false;
  }

  function requestPound(isRiding = false, isAlreadyPounding = false) {
    if (isAlreadyPounding) {
      onActionForce('');
      if (isWsConnected()) sendWS({ t: 'patrol_pound', on: false });
      emitChange();
      return false;
    }
    if (isRiding) {
      showBanner('请先下车');
      return false;
    }
    if (state.flyActive) {
      showBanner('请先落地');
      return false;
    }
    if (state.smokingRemSec > 0 || state.faintRemSec > 0 || state.carriedById > 0) {
      showBanner('当前无法捶地');
      return false;
    }
    onActionForce('pound');
    if (isWsConnected()) sendWS({ t: 'patrol_pound', on: true });
    emitChange();
    return true;
  }

  function triggerSnowballFaint() {
    if (state.smokingRemSec > 0 || state.faintRemSec > 0 || state.flyActive) return false;
    state.faintRemSec = FAINT_DURATION_SEC;
    onActionForce('faint');
    showBanner(`被雪球砸晕了（${FAINT_DURATION_SEC}s）`);
    return true;
  }

  function triggerFallFaint(dropHeight) {
    if (dropHeight < FALL_FAINT_DROP_M) return false;
    state.flyActive = false;
    state.faintRemSec = FAINT_DURATION_SEC;
    onActionForce('faint');
    if (isWsConnected()) sendWS({ t: 'patrol_faint' });
    showBanner(`摔落眩晕 ${FAINT_DURATION_SEC}s`);
    emitChange();
    return true;
  }

  function claimFlyFromPoints() {
    // 起飞已全面免费无限开放，无需再消耗执法点数充能
    return false;
  }

  function findArrestableTarget(remotes, px, py, pz) {
    if (isControlsLocked()) return null;
    if (!Array.isArray(remotes) || remotes.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || !r.patrol || !r.patrol.sm) continue;
      const dy = Math.abs((r.gy ?? 0.08) - py);
      if (dy > 2.8) continue;
      const dist = Math.hypot(r.wx - px, r.wz - pz);
      if (dist <= ARREST_PROMPT_DIST_M && dist < bestDist) {
        bestDist = dist;
        best = {
          id: r.id,
          name: r.name || '访客',
          reason: 'smoke',
          dist,
        };
      }
    }
    return best;
  }

  function findCarryableTarget(remotes, px, py, pz) {
    if (!isFlying() || state.carryPartnerId > 0 || state.carriedById > 0 || isControlsLocked()) return null;
    if (!Array.isArray(remotes) || remotes.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || r.vehicleCtrl || r.isPassenger) continue;
      if (r.patrol && (r.patrol.sm || r.patrol.dz || r.patrol.cl || r.patrol.cb)) continue;
      const dy = Math.abs((r.gy ?? 0.08) - py);
      if (dy > 2.8) continue;
      const dist = Math.hypot(r.wx - px, r.wz - pz);
      if (dist <= 2.6 && dist < bestDist) {
        bestDist = dist;
        best = {
          id: r.id,
          name: r.name || '同学',
          mode: 'fly',
          dist,
        };
      }
    }
    return best;
  }

  function findHandHoldTarget(remotes, px, py, pz, maxDist = 3.2) {
    if (state.carryPartnerId > 0 || state.carriedById > 0 || isControlsLocked()) return null;
    if (!Array.isArray(remotes) || remotes.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || r.vehicleCtrl || r.isPassenger) continue;
      if (r.patrol && (r.patrol.sm || r.patrol.dz || r.patrol.cl || r.patrol.cb)) continue;
      const dy = Math.abs((r.gy ?? 0.08) - py);
      if (dy > 2.8) continue;
      const dist = Math.hypot(r.wx - px, r.wz - pz);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        best = {
          id: r.id,
          name: r.name || '同学',
          mode: isFlying() ? 'fly' : 'walk',
          dist,
          entry: r,
        };
      }
    }
    return best;
  }

  function requestCarry(targetId, mode = '') {
    const idNum = Number(targetId);
    if (!Number.isInteger(idNum) || idNum <= 0) return false;
    if (!isWsConnected()) {
      showBanner('联机未连接，无法牵手同行');
      return false;
    }
    const useMode = mode === 'walk' ? 'walk' : (isFlying() ? 'fly' : 'walk');
    sendWS({ t: 'patrol_carry_req', id: idNum, mode: useMode });
    return true;
  }

  function isCarryFlyLocked() {
    return Boolean(state.flyActive && state.carryPartnerId > 0 && state.carryMode !== 'walk');
  }

  function stopCarry(force = false) {
    if (state.carryPartnerId <= 0 && state.carriedById <= 0) return false;
    if (!force && isCarryFlyLocked()) {
      showBanner('飞行牵手中不可主动松手，可平稳降落或由对方主动脱离');
      return false;
    }
    if (isWsConnected()) sendWS({ t: 'patrol_carry_stop' });
    state.carryPartnerId = 0;
    state.carryPartnerName = '';
    state.carriedById = 0;
    state.carriedByName = '';
    state.carryMode = '';
    emitChange();
    return true;
  }

  function requestArrest(targetId) {
    const idNum = Number(targetId);
    if (!Number.isInteger(idNum) || idNum <= 0) return false;
    if (!isWsConnected()) {
      showBanner('联机未连接，无法执行抓捕');
      return false;
    }
    sendWS({ t: 'patrol_arrest', id: idNum });
    return true;
  }

  function handleWsPacket(m) {
    if (!m || typeof m !== 'object') return false;
    if (m.t === 'patrol_state') {
      const wasSmoking = state.smokingRemSec > 0;
      const wasFainted = state.faintRemSec > 0;
      const wasFlying = state.flyActive;
      state.hasServerSync = true;
      state.points = Math.max(0, Number(m.points) || 0);
      state.totalCatches = Math.max(0, Number(m.totalCatches) || 0);
      state.flySec = Math.max(0, Number(m.flySec) || 0);
      state.flyActive = !!m.flyActive;
      state.bounceSec = 0;
      state.bounceActive = false;
      state.poundCount = Math.max(0, Math.floor(Number(m.poundCount) || 0));
      state.noSmokeRemSec = Math.max(0, (Number(m.noSmokeRemMs) || 0) / 1000);
      state.smokeCdRemSec = Math.max(0, (Number(m.smokeCdRemMs) || 0) / 1000);
      state.smokingRemSec = Math.max(0, (Number(m.smokingRemMs) || 0) / 1000);
      state.smellRemSec = Math.max(0, (Number(m.smellRemMs) || 0) / 1000);
      state.faintRemSec = Math.max(0, (Number(m.faintRemMs) || 0) / 1000);
      state.carryPartnerId = Math.max(0, Number(m.carryPartnerId) || 0);
      state.carriedById = Math.max(0, Number(m.carriedById) || 0);
      state.carryMode = String(m.carryMode || '');
      if (!state.carryPartnerId) state.carryPartnerName = '';
      if (!state.carriedById) state.carriedByName = '';
      if (!state.carryPartnerId && !state.carriedById) state.carryMode = '';
      if (state.smokingRemSec > 0) onActionForce('smoke');
      else if (state.faintRemSec > 0) onActionForce('faint');
      else if (state.flyActive) onActionForce('fly');
      else if (wasSmoking || wasFainted || wasFlying) onActionForce('');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_fly_claimed') {
      emitChange();
      return true;
    }
    if (m.t === 'patrol_carry_start') {
      state.carryMode = m.mode === 'walk' ? 'walk' : 'fly';
      if (m.role === 'leader') {
        state.carryPartnerId = Number(m.partnerId) || 0;
        state.carryPartnerName = String(m.partnerName || '').trim();
        showBanner(state.carryPartnerName ? `已牵手 ${state.carryPartnerName}` : '已牵手同行');
      } else {
        state.carriedById = Number(m.leaderId) || 0;
        state.carriedByName = String(m.leaderName || '').trim();
        showBanner(state.carriedByName ? `${state.carriedByName} 牵起了你的手` : '有同学牵起了你的手');
      }
      if (typeof opts?.onCarryStart === 'function') {
        try { opts.onCarryStart(m); } catch {}
      }
      emitChange();
      return true;
    }
    if (m.t === 'patrol_carry_end') {
      const wasActive = state.carryPartnerId > 0 || state.carriedById > 0;
      state.carryPartnerId = 0;
      state.carryPartnerName = '';
      state.carriedById = 0;
      state.carriedByName = '';
      state.carryMode = '';
      if (wasActive) showBanner('已松手');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_arrested') {
      const remSec = Math.ceil((Number(m.remMs) || 180000) / 1000);
      state.smokingRemSec = 0;
      state.noSmokeRemSec = remSec;
      onActionForce('');
      showBanner('吸烟被抓 · 禁烟禁跑 3 分钟');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_caught') {
      const pts = Number(m.points) || state.points;
      const granted = m.pointsGranted === undefined ? 1 : Number(m.pointsGranted);
      if (!state.flyActive) {
        onActionForce('redcard');
      }
      let msg = `抓捕成功 · 点数 ${pts}`;
      if (granted <= 0) {
        if (m.noPointReason === 'pair_cd') msg = '已执行抓捕（近期重复不计点）';
        else if (m.noPointReason === 'rate_cap') msg = '已执行抓捕（计分冷却中）';
        else msg = '已执行抓捕';
      } else if (m.unlockedGuardian) {
        msg = '满 50 点 · 获得「校园卫士」';
      } else if (m.unlockedGold) {
        msg = '满 5 点 · 解锁金名';
      }
      showBanner(msg);
      return true;
    }
    if (m.t === 'patrol_smoke_done') {
      state.smokingRemSec = 0;
      state.smellRemSec = Math.max(state.smellRemSec, (Number(m.smellRemMs) || (SMOKE_SMELL_SEC * 1000)) / 1000);
      onActionForce('');
      showBanner('烟味 1 分钟');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_crime_reset') {
      const lostG = Boolean(m.lostGuardian);
      showBanner(lostG ? '违纪 -5 点 · 卫士撤销' : '违纪 · 点数 -5');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_pound_ok') {
      if (m.on === false) onActionForce('');
      else onActionForce('pound');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_reward') {
      if (m.reward === 'bounce' || m.reward === 'pound') {
        return true;
      } else if (m.reward === 'point') {
        if (Number.isFinite(Number(m.points))) state.points = Math.max(0, Math.floor(Number(m.points)));
        let msg = `举报核实 · 金点 +1`;
        if (m.unlockedGuardian) {
          msg = '满 50 点 · 解锁「校园卫士」';
        } else if (m.unlockedGold) {
          msg = '满 5 点 · 解锁金名';
        }
        showBanner(msg);
        emitChange();
      }
      return true;
    }
    if (m.t === 'patrol_err' && m.m) {
      showBanner(m.m);
      if (/无捶地/.test(m.m)) {
        try { onPoundEmpty(); } catch {}
      } else if (/无弹跳/.test(m.m)) {
        try { onBounceEmpty(); } catch {}
      } else if (/无时长|无起飞|抓5次/.test(m.m)) {
        try { onFlyEmpty(); } catch {}
      }
      return true;
    }
    return false;
  }

  return {
    state,
    update,
    isGuardian,
    hasGoldName,
    isSmoking,
    hasSmell,
    isFainted,
    hasRedCard,
    isWalkOnly,
    isControlsLocked,
    isCarrying,
    isCarried,
    isCarryFlyLocked,
    isFlying,
    isBouncing,
    canMountVehicle,
    getSelfPublicBadge,
    requestSmoke,
    toggleFly,
    enterAutoFly,
    stopFlySilent,
    toggleBounce,
    requestPound,
    triggerFallFaint,
    triggerSnowballFaint,
    claimFlyFromPoints,
    findArrestableTarget,
    findCarryableTarget,
    findHandHoldTarget,
    requestCarry,
    stopCarry,
    requestArrest,
    handleWsPacket,
    consumeUiDirty() {
      const d = _uiDirty;
      _uiDirty = false;
      return d;
    },
  };
}
