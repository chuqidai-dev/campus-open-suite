// 校园秩序执法 / 5 大蓝圈禁载具区 / 警报 BUFF / 抓捕奖励 / 起飞 / 吸烟 / 弹跳 / 校园卫士 / 红牌惩罚 · 前端状态总控

export const ALARM_AFTER_SEC = 30;
export const VEHICLE_BAN_SEC = 120;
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

export const NO_VEHICLE_ZONE_ENABLED = false; // 禁行区与开车违纪抓捕总开关（暂关，完整保留原逻辑以便随时重新开启）

// 与服务端 tools/patrol-logic.js 100% 同步的学院路 5 大蓝圈禁载具区（室外世界米制坐标）
export const NO_VEHICLE_ZONES = [
  {
    id: 'dorm13_15',
    name: '北区13/15公寓合院禁行区',
    type: 'rect',
    minX: -74, maxX: 32, minZ: -600, maxZ: -492,
  },
  {
    id: 'green_garden',
    name: '绿园禁行区',
    type: 'rect',
    minX: -146, maxX: 104, minZ: -476, maxZ: -345,
  },
  {
    id: 'playground',
    name: '体育场与球场禁行区',
    type: 'rect',
    minX: -146, maxX: 104, minZ: -107, maxZ: 94,
  },
  {
    id: 'academic_core',
    name: '教学核心与求是广场步行禁行区',
    type: 'poly',
    minX: 120, maxX: 446, minZ: -622, maxZ: -228,
    pts: [
      [120, -622],
      [348, -622],
      [348, -478],
      [342, -342],
      [446, -342],
      [446, -296],
      [244, -296],
      [244, -228],
      [120, -228],
    ],
  },
  {
    id: 'new_main_court',
    name: '新主楼内院禁行区',
    type: 'rect',
    minX: 320, maxX: 438, minZ: -62, maxZ: 46,
  },
];

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    const intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findNoVehicleZone(campusId, wx, wz) {
  if (!NO_VEHICLE_ZONE_ENABLED) return null;
  if ((campusId || 'xueyuanlu') !== 'xueyuanlu') return null;
  if (!Number.isFinite(wx) || !Number.isFinite(wz) || wx >= 1100) return null;
  for (let i = 0; i < NO_VEHICLE_ZONES.length; i++) {
    const z = NO_VEHICLE_ZONES[i];
    if (wx < z.minX || wx > z.maxX || wz < z.minZ || wz > z.maxZ) continue;
    if (z.type === 'rect' || pointInPoly(wx, wz, z.pts)) return z;
  }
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
    onForceDismount = () => {},
    onZoneReject = () => {},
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
    alarmInZone: false,
    alarmRemSec: 0,
    alarmZoneName: '',
    noVehRemSec: 0,
    noSmokeRemSec: 0,
    smokeCdRemSec: 0,
    smokingRemSec: 0,
    smellRemSec: 0,
    faintRemSec: 0,
    carryPartnerId: 0,
    carryPartnerName: '',
    carriedById: 0,
    carriedByName: '',
    hasServerSync: false,
  };

  let _lastZoneWarnAt = 0;
  let _lastZoneBlockWarnAt = 0;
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

  function isAlarmed() {
    if (!NO_VEHICLE_ZONE_ENABLED) return false;
    return state.alarmInZone || state.alarmRemSec > 0;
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
    return (NO_VEHICLE_ZONE_ENABLED && state.noVehRemSec > 0) || state.noSmokeRemSec > 0;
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
    return !!(state.flyActive && state.flySec > 0 && !isControlsLocked());
  }

  function isBouncing() {
    return !!(state.bounceActive && state.bounceSec > 0 && !isControlsLocked());
  }

  function canMountVehicle() {
    if (NO_VEHICLE_ZONE_ENABLED && state.noVehRemSec > 0) {
      return { ok: false, reason: `🟥 违纪惩罚中，${formatPatrolTime(state.noVehRemSec)} 内禁止使用任何载具` };
    }
    if (NO_VEHICLE_ZONE_ENABLED && isAlarmed()) {
      const rem = Math.max(1, Math.ceil(state.alarmRemSec || ALARM_AFTER_SEC));
      return { ok: false, reason: `红名期间禁止使用交通工具（剩 ${rem}s）` };
    }
    if (state.smokingRemSec > 0) {
      return { ok: false, reason: '🚬 吸烟动作中无法使用载具' };
    }
    if (state.faintRemSec > 0) {
      return { ok: false, reason: '💫 眩晕昏倒中无法使用载具' };
    }
    return { ok: true, reason: '' };
  }

  // 红名期间无法再进入 5 大禁止驶入区（已在禁行区外时不可跨越边界进入；已在区内时允许驶离）
  function isNoRideEntryBlocked(campusId, fromX, fromZ, toX, toZ) {
    if (!isAlarmed()) return false;
    const cid = campusId || 'xueyuanlu';
    if (cid !== 'xueyuanlu') return false;
    if (findNoVehicleZone(cid, fromX, fromZ)) return false;
    return !!findNoVehicleZone(cid, toX, toZ);
  }

  function warnNoRideZoneBlocked() {
    const nowMs = performance.now();
    if (nowMs - _lastZoneBlockWarnAt > 2400) {
      _lastZoneBlockWarnAt = nowMs;
      showBanner('红名期间无法进入禁止驶入区');
    }
  }

  function getSelfPublicBadge() {
    const al = isAlarmed() ? 1 : 0;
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
    if (!al && !sm && !sl && !ns && !rc && !dz && !fl && !bn && !cl && !cb && p === 0 && !gn && !gd) return null;
    return { p, gn, gd, al, sm, sl, ns, rc, dz, fl, bn, cl, cb };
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

  // 每帧更新倒计时与本地离线/即时禁行区检测
  function update(dt, ctx = {}) {
    const step = Math.min(0.25, Math.max(0, dt || 0));
    let changed = false;

    if (state.noVehRemSec > 0) {
      state.noVehRemSec = Math.max(0, state.noVehRemSec - step);
      changed = true;
    }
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
        // 离线单机体验时本地完成吸烟奖励：+3 次捶地 + 1 分钟烟味 debuff
        state.poundCount = Math.max(0, Math.floor(state.poundCount || 0)) + POUND_GRANT_COUNT;
        state.smellRemSec = SMOKE_SMELL_SEC;
        onActionForce('');
        try { onSmokeDone(POUND_GRANT_COUNT); } catch {}
        showBanner(`捶地 +${POUND_GRANT_COUNT} · 烟味 1 分钟`);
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

    // 飞行按使用扣时（仅起飞开启中扣除，停止则暂停）
    if (state.flyActive) {
      if (state.flySec > 0) {
        state.flySec = Math.max(0, state.flySec - step);
        changed = true;
      }
      if (state.flySec <= 0) {
        state.flySec = 0;
        state.flyActive = false;
        onActionForce('');
        if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
        showBanner('起飞时间已用完');
        changed = true;
      }
    }

    // 弹跳按开启扣时（关闭即暂停）
    if (state.bounceActive) {
      if (state.bounceSec > 0) {
        state.bounceSec = Math.max(0, state.bounceSec - step);
        changed = true;
      }
      if (state.bounceSec <= 0) {
        state.bounceSec = 0;
        state.bounceActive = false;
        if (isWsConnected()) sendWS({ t: 'patrol_bounce', on: false });
        showBanner('弹跳时间已用完');
        changed = true;
      }
    }

    // 禁载具区检测（本地即时反馈，联机时服务端同步权威覆盖；NO_VEHICLE_ZONE_ENABLED=false 时关闭但保留完整代码）
    const { campusId = 'xueyuanlu', x = 0, z = 0, vehicle = null } = ctx;
    if (NO_VEHICLE_ZONE_ENABLED) {
      const isDriving = !!(vehicle && !vehicle.isPassenger);
      const isScooter = !!(isDriving && !vehicle.isCar && vehicle.isScooter);
      const zone = isDriving ? findNoVehicleZone(campusId, x, z) : null;
      const isExempt = !!(isGuardian() && isScooter);

      if (isDriving && zone && !isExempt) {
        const wasIn = state.alarmInZone;
        const wasAlarm = isAlarmed();
        state.alarmInZone = true;
        state.alarmRemSec = ALARM_AFTER_SEC;
        state.alarmZoneName = zone.name;
        if (!isWsConnected() && !wasAlarm && Math.max(state.points || 0, state.totalCatches || 0) > 0) {
          applyOfflineCrimePenalty('vehicle_zone');
        }
        const nowMs = performance.now();
        if (!wasIn && (!wasAlarm || nowMs - _lastZoneWarnAt > 5000)) {
          _lastZoneWarnAt = nowMs;
          showBanner('驶入禁行区 · 警报触发');
        }
        changed = true;
      } else {
        if (state.alarmInZone) {
          state.alarmInZone = false;
          state.alarmRemSec = Math.max(state.alarmRemSec, ALARM_AFTER_SEC);
          changed = true;
        } else if (state.alarmRemSec > 0) {
          state.alarmRemSec = Math.max(0, state.alarmRemSec - step);
          if (state.alarmRemSec <= 0) state.alarmZoneName = '';
          changed = true;
        }
      }
    } else if (state.alarmInZone || state.alarmRemSec > 0 || state.noVehRemSec > 0) {
      state.alarmInZone = false;
      state.alarmRemSec = 0;
      state.alarmZoneName = '';
      state.noVehRemSec = 0;
      changed = true;
    }

    // 骑乘时自动暂停起飞/弹跳扣时
    if (vehicle) {
      if (state.flyActive) {
        state.flyActive = false;
        if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
        changed = true;
      }
      if (state.bounceActive) {
        state.bounceActive = false;
        if (isWsConnected()) sendWS({ t: 'patrol_bounce', on: false });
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
      state.flyActive = false;
      onActionForce('');
      if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
      showBanner(`已停飞 · 剩 ${formatPatrolTime(state.flySec)}`);
      emitChange();
      return false;
    }
    if (isRiding) {
      showBanner('请先下车');
      return false;
    }
    if (state.smokingRemSec > 0 || state.faintRemSec > 0) {
      showBanner('当前无法起飞');
      return false;
    }
    if (state.flySec <= 0.05) {
      showBanner('无时长，抓5次违纪行为获得60s');
      try { onFlyEmpty(); } catch {}
      return false;
    }
    state.flyActive = true;
    onActionForce('fly');
    if (isWsConnected()) sendWS({ t: 'patrol_fly', on: true });
    emitChange();
    return true;
  }

  function stopFlySilent() {
    if (!state.flyActive) return;
    state.flyActive = false;
    if (isWsConnected()) sendWS({ t: 'patrol_fly', on: false });
    emitChange();
  }

  function toggleBounce(isRiding = false) {
    if (state.bounceActive) {
      state.bounceActive = false;
      if (isWsConnected()) sendWS({ t: 'patrol_bounce', on: false });
      showBanner(`关闭弹跳 · 剩 ${formatPatrolTime(state.bounceSec)}`);
      emitChange();
      return false;
    }
    if (isRiding) {
      showBanner('请先下车');
      return false;
    }
    if (state.smokingRemSec > 0 || state.faintRemSec > 0) {
      showBanner('当前无法弹跳');
      return false;
    }
    if (state.bounceSec <= 0.05) {
      showBanner('无弹跳时长 · 提BUG/共创得30s');
      try { onBounceEmpty(); } catch {}
      return false;
    }
    state.bounceActive = true;
    if (isWsConnected()) sendWS({ t: 'patrol_bounce', on: true });
    emitChange();
    return true;
  }

  function requestPound(isRiding = false, isAlreadyPounding = false) {
    if (isAlreadyPounding) {
      onActionForce('');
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
    if (state.poundCount <= 0) {
      showBanner('无捶地次数 · 吸烟得3次');
      try { onPoundEmpty(); } catch {}
      return false;
    }
    if (isWsConnected()) {
      sendWS({ t: 'patrol_pound' });
      return true;
    }
    state.poundCount = Math.max(0, state.poundCount - 1);
    onActionForce('pound');
    showBanner(`捶地中 · 剩 ${state.poundCount} 次`);
    emitChange();
    return true;
  }

  function triggerSnowballFaint() {
    if (state.smokingRemSec > 0 || state.faintRemSec > 0) return false;
    state.faintRemSec = FAINT_DURATION_SEC;
    onActionForce('faint');
    showBanner(`❄️ 被雪球砸晕了（${FAINT_DURATION_SEC}s）`);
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
    const curPts = Math.max(0, Math.floor(state.points || 0));
    if (curPts < GOLD_NAME_POINTS) {
      showBanner(`差 ${GOLD_NAME_POINTS - curPts} 点可充能`);
      return false;
    }
    if (isWsConnected()) {
      sendWS({ t: 'patrol_claim_fly' });
      return true;
    }
    state.points = curPts - GOLD_NAME_POINTS;
    state.flySec = +(Math.max(0, state.flySec || 0) + FLY_GRANT_SEC).toFixed(2);
    emitChange();
    return true;
  }

  function findArrestableTarget(remotes, px, py, pz, isVerifiedBuaa) {
    if (!isVerifiedBuaa || isControlsLocked()) return null;
    if (!Array.isArray(remotes) || remotes.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || !r.patrol) continue;
      const isSmoking = !!r.patrol.sm;
      const isAlarm = NO_VEHICLE_ZONE_ENABLED && !!r.patrol.al;
      if (!isSmoking && !isAlarm) continue;
      const dy = Math.abs((r.gy ?? 0.08) - py);
      if (dy > 2.8) continue;
      const dist = Math.hypot(r.wx - px, r.wz - pz);
      if (dist <= ARREST_PROMPT_DIST_M && dist < bestDist) {
        bestDist = dist;
        best = {
          id: r.id,
          name: r.name || '访客',
          reason: isSmoking ? 'smoke' : 'vehicle',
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

  function requestCarry(targetId) {
    const idNum = Number(targetId);
    if (!Number.isInteger(idNum) || idNum <= 0) return false;
    if (!isWsConnected()) {
      showBanner('联机未连接，无法牵手同行');
      return false;
    }
    sendWS({ t: 'patrol_carry_req', id: idNum });
    return true;
  }

  function stopCarry() {
    if (state.carryPartnerId <= 0 && state.carriedById <= 0) return false;
    if (isWsConnected()) sendWS({ t: 'patrol_carry_stop' });
    state.carryPartnerId = 0;
    state.carryPartnerName = '';
    state.carriedById = 0;
    state.carriedByName = '';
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
      state.bounceSec = Math.max(0, Number(m.bounceSec) || 0);
      state.bounceActive = !!m.bounceActive;
      state.poundCount = Math.max(0, Math.floor(Number(m.poundCount) || 0));
      state.alarmInZone = !!m.alarmInZone;
      state.alarmRemSec = Math.max(0, (Number(m.alarmRemMs) || 0) / 1000);
      state.alarmZoneName = String(m.alarmZoneName || '');
      state.noVehRemSec = Math.max(0, (Number(m.noVehRemMs) || 0) / 1000);
      state.noSmokeRemSec = Math.max(0, (Number(m.noSmokeRemMs) || 0) / 1000);
      state.smokeCdRemSec = Math.max(0, (Number(m.smokeCdRemMs) || 0) / 1000);
      state.smokingRemSec = Math.max(0, (Number(m.smokingRemMs) || 0) / 1000);
      state.smellRemSec = Math.max(0, (Number(m.smellRemMs) || 0) / 1000);
      state.faintRemSec = Math.max(0, (Number(m.faintRemMs) || 0) / 1000);
      state.carryPartnerId = Math.max(0, Number(m.carryPartnerId) || 0);
      state.carriedById = Math.max(0, Number(m.carriedById) || 0);
      if (!state.carryPartnerId) state.carryPartnerName = '';
      if (!state.carriedById) state.carriedByName = '';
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
      if (m.role === 'leader') {
        state.carryPartnerId = Number(m.partnerId) || 0;
        state.carryPartnerName = String(m.partnerName || '同学');
        showBanner(`已牵手 ${state.carryPartnerName}`);
      } else {
        state.carriedById = Number(m.leaderId) || 0;
        state.carriedByName = String(m.leaderName || '同学');
        showBanner(`${state.carriedByName} 牵起了你`);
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
      if (wasActive) showBanner('已松手');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_arrested') {
      const remSec = Math.ceil((Number(m.remMs) || (m.reason === 'smoke' ? 180000 : 120000)) / 1000);
      if (m.reason === 'smoke') {
        state.smokingRemSec = 0;
        state.noSmokeRemSec = remSec;
        onActionForce('');
        showBanner(`吸烟被抓 · 禁烟禁跑 3 分钟`);
      } else {
        state.alarmInZone = false;
        state.alarmRemSec = 0;
        state.noVehRemSec = remSec;
        onForceDismount();
        showBanner(`禁行被抓 · 禁车 2 分钟`);
      }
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
        if (m.noPointReason === 'guest') msg = '已驱离违纪访客（登录玩家计点）';
        else if (m.noPointReason === 'pair_cd') msg = '已执行抓捕（近期重复不计点）';
        else if (m.noPointReason === 'rate_cap') msg = '已执行抓捕（计分冷却中）';
        else msg = '已执行抓捕';
      } else if (m.unlockedGuardian) {
        msg = '满 50 点 · 获得「校园卫士」';
      } else if (pts >= GOLD_NAME_POINTS && pts % 5 === 0) {
        msg = `满 ${pts} 点 · 点左上角充能起飞`;
      }
      showBanner(msg);
      return true;
    }
    if (m.t === 'patrol_smoke_done') {
      state.smokingRemSec = 0;
      const granted = Math.max(1, Math.floor(Number(m.poundGranted) || POUND_GRANT_COUNT));
      if (Number.isFinite(Number(m.poundCount))) {
        state.poundCount = Math.max(0, Math.floor(Number(m.poundCount)));
      } else {
        state.poundCount = Math.max(0, Math.floor(state.poundCount || 0)) + granted;
      }
      state.smellRemSec = Math.max(state.smellRemSec, (Number(m.smellRemMs) || (SMOKE_SMELL_SEC * 1000)) / 1000);
      onActionForce('');
      try { onSmokeDone(granted); } catch {}
      showBanner(`捶地 +${granted} · 烟味 1 分钟`);
      emitChange();
      return true;
    }
    if (m.t === 'patrol_crime_reset') {
      const lostG = Boolean(m.lostGuardian);
      showBanner(lostG ? '违纪 -5 点 · 卫士撤销' : '违纪 · 点数 -5');
      emitChange();
      return true;
    }
    if (m.t === 'patrol_force_dismount') {
      const remSec = Math.ceil((Number(m.remMs) || 0) / 1000);
      if (m.reason === 'alarm') {
        state.alarmRemSec = Math.max(state.alarmRemSec, remSec);
        onForceDismount();
        showBanner(`红名期间禁止使用交通工具（剩 ${Math.max(1, remSec)}s）`);
      } else {
        state.noVehRemSec = Math.max(state.noVehRemSec, remSec);
        onForceDismount();
        showBanner(`禁车惩罚 ${formatPatrolTime(state.noVehRemSec)}`);
      }
      emitChange();
      return true;
    }
    if (m.t === 'patrol_zone_reject') {
      if (Number.isFinite(Number(m.x)) && Number.isFinite(Number(m.z))) {
        try { onZoneReject(Number(m.x), Number(m.z)); } catch {}
      }
      warnNoRideZoneBlocked();
      return true;
    }
    if (m.t === 'patrol_pound_ok') {
      state.poundCount = Math.max(0, Math.floor(Number(m.poundCount) || 0));
      onActionForce('pound');
      showBanner(`捶地中 · 剩 ${state.poundCount} 次`);
      emitChange();
      return true;
    }
    if (m.t === 'patrol_reward') {
      if (m.reward === 'bounce') {
        const addSec = Math.max(1, Math.round(Number(m.delta) || BOUNCE_GRANT_SEC));
        if (Number.isFinite(Number(m.bounceSec))) {
          state.bounceSec = Math.max(0, Number(m.bounceSec));
        } else {
          state.bounceSec = +(Math.max(0, state.bounceSec || 0) + addSec).toFixed(2);
        }
        showBanner(`采纳奖励 · 弹跳 +${addSec}s`);
        emitChange();
      } else if (m.reward === 'pound') {
        state.poundCount = Math.max(0, Math.floor(Number(m.poundCount) || (state.poundCount + (Number(m.delta) || 1))));
        showBanner(`采纳奖励 · 捶地 +${Number(m.delta) || 1}`);
        emitChange();
      } else if (m.reward === 'point') {
        if (Number.isFinite(Number(m.points))) state.points = Math.max(0, Math.floor(Number(m.points)));
        let msg = `举报核实 · 金点 +1`;
        if (m.unlockedGuardian) {
          msg = '满 50 点 · 解锁「校园卫士」';
        } else if (Number(m.flyGranted) > 0) {
          msg = `满 ${state.points} 点 · 起飞 +1min`;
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
    isAlarmed,
    isSmoking,
    hasSmell,
    isFainted,
    hasRedCard,
    isWalkOnly,
    isControlsLocked,
    isCarrying,
    isCarried,
    isFlying,
    isBouncing,
    canMountVehicle,
    isNoRideEntryBlocked,
    warnNoRideZoneBlocked,
    getSelfPublicBadge,
    requestSmoke,
    toggleFly,
    stopFlySilent,
    toggleBounce,
    requestPound,
    triggerFallFaint,
    triggerSnowballFaint,
    claimFlyFromPoints,
    findArrestableTarget,
    findCarryableTarget,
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
