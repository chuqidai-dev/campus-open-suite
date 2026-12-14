import {
  STUDY_TAG_GROUPS,
  STUDY_TAG_MAX,
  STUDY_ROOM_STYLES,
  getDefaultStyleForTheme,
  STUDY_PUBLIC_THEMES,
  STUDY_PRIVATE_PRESETS,
  STUDY_FOCUS_DURATIONS,
  STUDY_BREAK_DURATIONS,
  STUDY_AWAY_GRACE_SEC,
  STUDY_AWAY_BREAK_COUNT,
  STUDY_AWAY_BREAK_TOTAL_SEC,
  STUDY_GRADES,
  STUDY_REFLECT_TAGS,
  STUDY_REFLECT_MAP,
  STUDY_ACHIEVEMENTS,
  STUDY_AMBIENT_TRACKS,
  STUDY_BREAK_BUBBLES,
  STUDY_BREAK_BUBBLE_MAP,
  normalizeStudyTags,
  getStudyTagMeta,
  formatStudyTimer,
  formatStudyGoalTitle,
  formatStudyBuddyLabel,
  formatDurationShort,
  formatEtaTime,
  getGoalPresetMeta,
  playStudyChime,
  setStudyAmbientSound,
  getStudyAmbientState,
  stopStudyAmbientSound,
  getSuggestedPublicThemeForTags,
  parseStudyRoomKey,
} from './study-catalog.js';
import {
  CLUB_BADGE_PALETTE_MAP,
  renderClubBadgeSvg,
} from './club-badge-catalog.js';
import {
  renderGoalsAndHabitsTab,
  renderAchievementsTab,
  openGoalCreatorModal,
  openAiPlannerModal,
  openMilestoneModal,
  openStudyEffortCardModal,
  triggerStudyCelebration,
} from './study-goals-ui.js';
import { copyTextToClipboard } from '../../avatar-studio/src/pixel-identity.js';
import { isMobileTouchUI } from '../../art-engine/src/campus-keybinds.js';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function stopKeyLeak(inp) {
  inp.addEventListener('keydown', (e) => e.stopPropagation());
  inp.addEventListener('keyup', (e) => e.stopPropagation());
}

function readLocalPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function writeLocalPref(key, val) {
  try {
    localStorage.setItem(key, String(val));
  } catch {}
}

function makeMiniSolarIcon(iconId, paletteId, sizeCls = 'sm') {
  const wrap = el('span', `st2-icon is-${sizeCls}`);
  wrap.appendChild(renderClubBadgeSvg(iconId || 'tomato_focus', paletteId || 'buaa_blue'));
  return wrap;
}

/**
 * CampusSuite 目标 × 番茄时钟 × 自习空间核心控制器（v2.0）
 * - 支持三种空间无缝附着：我的小屋（私人自习室）/ 小组公共自习室 / 全校自习室
 * - 目标驱动闭环：纯预设阶段目标 + 日常循环习惯 → 绑定番茄专注（顺手/严格双模式 × 倒计时/正计时）→ 收获结算 + 成就徽章 + 49天热力图
 */
export function createStudyRoomController({
  api,
  showBanner,
  getMe,
  isGuest,
  requireAuth,
  sendWsPacket,
  stageWrap,
  getStage,
  openUserProfile,
  renderPixelAvatarEl,
  onStudyTagsChanged,
  onStudyStatsChanged,
  onRoomTitleChanged,
  onPanelRefreshRequest,
  onToggleStudyPanel,
  onClosePanel,
  onJumpToStudyRoom,
  onReturnFromFloating,
}) {
  const isCompactStudyUI = () => (typeof window !== 'undefined' && window.innerWidth <= 820) || isMobileTouchUI();
  let active = false;
  let floatingDetached = false;
  let lastActiveRoomMeta = null;
  const baseDocTitle = (typeof document !== 'undefined' && document.title) ? document.title : 'CampusSuite';
  let currentRoomKey = '';
  let currentPrivateRoom = null;
  let attachedClubInfo = null; // 小组公共自习室 (club:<id>)
  let attachedHomeInfo = null; // 我的小屋私人自习室 (home:self)
  let selectedStyleOverride = '';
  let subTab = 'goals'; // 'goals' | 'timer' | 'achievements' | 'social'
  let socialSubView = 'buddies'; // 'buddies' | 'rooms'（仅全校自习室使用）
  let buddyFilterTag = '';
  let taskFilter = 'all'; // 'all' | 'today' | 'week' | 'ongoing'
  const expandedTaskIds = new Set();
  let editingTagsInline = false;
  let showCompletedTasks = false;
  let showStarterPacks = false;
  let showGoalPickerInTimer = false;
  let showTimerExtras = false;
  let myBubbleId = '';
  let ambientTrackId = 'off';
  let ambientVolume = Math.max(0.1, Math.min(1, Number(readLocalPref('hibuaa_study_amb_vol_v2', '0.35')) || 0.35));
  let desktopNotifyEnabled = readLocalPref('hibuaa_study_notify_v2', '1') !== '0';

  // 服务器数据
  let myTags = [];
  let goal = { targetCount: 4, focusMin: 25, breakMin: 5 };
  let stats = {
    totalCompleted: 0, totalGradeA: 0, totalMinutes: 0,
    todayCompleted: 0, todayMinutes: 0, cheersReceived: 0,
    completedGoals: 0, currentStreak: 0, unlockedBadges: 0,
  };
  let todayLog = [];
  let tasks = [];
  let habits = [];
  let heatmap = [];
  let weeklyBars = [];
  let categoryBreakdown = [];
  let streak = { currentStreak: 0, bestStreak: 0, activeDays30: 0 };
  let achievements = { list: [], unlockedCount: 0, totalCount: STUDY_ACHIEVEMENTS.length };
  let aiQuota = { configured: false, enabled: false, remaining: 0, limit: 0, used: 0 };
  let hourlyProfile = null;
  let estimationStats = null;
  let reflectStats = null;
  let milestones = [];
  let shields = { count: 1, max: 2, protectedYesterday: false, protectedDays: [] };
  let wallet = { balance: 0, totalEarned: 0, unlockedItems: [], equippedItems: [] };
  let cachedReviews = { today: null, week: null };
  let clubSpark = null;
  let aiReviewPeriod = 'week';
  let aiReviewLoading = false;
  let aiReviewError = '';
  let icebreakerReady = null; // 5 分钟破冰完成后的温和转化提示 { goalSnapshot, startedAt }
  let publicThemes = [];
  let myPrivateRooms = [];
  let buddies = [];
  let totalStudyingOnline = 0;

  // 本地专注偏好与引擎状态
  let selectedGoalId = Math.max(0, Number(readLocalPref('hibuaa_study_goal_v2', '0')) || 0);
  let timerMode = readLocalPref('hibuaa_study_tmode_v2', 'countdown') === 'countup' ? 'countup' : 'countdown';
  let guardMode = readLocalPref('hibuaa_study_guard_v2', 'standard') === 'strict' ? 'strict' : 'standard';
  let soundEnabled = readLocalPref('hibuaa_study_sound_v2', '1') !== '0';

  let phase = 'idle'; // 'idle' | 'focus' | 'break'
  let paused = false;
  let pauseStartedAt = 0;
  let pausedAccumMs = 0;
  let startedAt = 0;
  let endsAt = 0;
  let activeDurMin = 25;
  let activeTimerMode = 'countdown';
  let activeGuardMode = 'standard';
  let activeGoalSnapshot = null; // 开启专注瞬间锁定的目标快照
  let currentSeatId = '';
  let distractCount = 0;
  let distractSec = 0;
  let awayStartedAt = 0;
  let awayConfirmed = false;
  let awayGraceTimer = null;
  let tickTimer = null;
  let overviewPollTimer = null;
  let wakeLockSentinel = null;
  let abandonConfirmUntil = 0;

  // 非阻塞收获结算卡状态（取代旧版强制弹窗）
  let lastHarvest = null;
  let cheerFeedbackText = '';
  let cheerFeedbackTimer = null;

  // DOM 挂载点
  let domStageHud = null;
  let domGlobalFloat = null;
  let domCheerToast = null;
  let domPanelRoot = null;
  let lastHudTimerEl = null;
  let lastFloatTimerEl = null;
  let lastPanelTimerEl = null;
  let lastPanelRingEl = null;
  let lastPanelEtaEl = null;

  function ensureStageOverlays() {
    if (!stageWrap) return;
    if (!domStageHud) {
      domStageHud = el('div', 'st-stage-hud');
      domStageHud.hidden = true;
      stageWrap.appendChild(domStageHud);
    }
  }

  function syncBrowserTabTitle() {
    if (typeof document === 'undefined') return;
    if (phase === 'idle') {
      if (document.title !== baseDocTitle) document.title = baseDocTitle;
      return;
    }
    const secVal = getRemainingSec();
    const clock = formatStudyTimer(secVal);
    if (phase === 'break') {
      document.title = `[☕ ${clock}] 休息中 · ${baseDocTitle}`;
      return;
    }
    const bound = activeGoalSnapshot || getSelectedGoalObj();
    const label = bound ? formatStudyGoalTitle(bound).slice(0, 12) : '专注中';
    document.title = `[${paused ? '⏸ ' : '🍅 '}${clock}] ${label} · ${baseDocTitle}`;
  }

  function fireDesktopNotification(title, bodyTxt) {
    try {
      if (!desktopNotifyEnabled) return;
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const n = new Notification(title, {
        body: bodyTxt,
        tag: 'CampusSuite-study-timer',
        silent: false,
      });
      n.onclick = () => {
        try { window.focus(); } catch {}
        n.close();
      };
      setTimeout(() => { try { n.close(); } catch {} }, 8000);
    } catch {}
  }

  async function toggleDesktopNotification() {
    if (typeof Notification === 'undefined') {
      showBanner('当前浏览器不支持原生桌面提醒，将使用网页风铃提示音');
      return;
    }
    if (Notification.permission === 'denied') {
      showBanner('浏览器已禁用本站通知权限，请在地址栏左侧图标中允许通知');
      return;
    }
    if (Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          desktopNotifyEnabled = true;
          writeLocalPref('hibuaa_study_notify_v2', '1');
          showBanner('🔔 已开启浏览器桌面提醒，切去写代码/看文献也能第一时间收到结束通知');
          renderPanel();
        } else {
          showBanner('未开启桌面通知，仍可通过标签页倒计时和提示音掌握进度');
        }
      } catch {}
      return;
    }
    desktopNotifyEnabled = !desktopNotifyEnabled;
    writeLocalPref('hibuaa_study_notify_v2', desktopNotifyEnabled ? '1' : '0');
    showBanner(desktopNotifyEnabled ? '🔔 已开启浏览器桌面提醒' : '🔕 已暂停浏览器桌面提醒');
    renderPanel();
  }

  function switchAmbientTrack(nextId, nextVol = ambientVolume) {
    ambientVolume = Math.max(0.1, Math.min(1, Number(nextVol) || 0.35));
    writeLocalPref('hibuaa_study_amb_vol_v2', ambientVolume.toFixed(2));
    const st = setStudyAmbientSound(nextId, ambientVolume);
    ambientTrackId = st.trackId;
    renderPanel();
    renderGlobalFloatingPill();
  }

  function renderGlobalFloatingPill() {
    if (!floatingDetached || phase === 'idle') {
      if (domGlobalFloat) {
        domGlobalFloat.hidden = true;
        lastFloatTimerEl = null;
      }
      return;
    }
    if (!domGlobalFloat && typeof document !== 'undefined' && document.body) {
      domGlobalFloat = el('div', 'st2-global-float');
      domGlobalFloat.id = 'st2-global-float';
      document.body.appendChild(domGlobalFloat);
    }
    if (!domGlobalFloat) return;
    domGlobalFloat.hidden = false;
    domGlobalFloat.textContent = '';
    lastFloatTimerEl = null;

    const bound = phase === 'focus' ? activeGoalSnapshot : getSelectedGoalObj();
    const secVal = getRemainingSec();
    const pill = el('div', `st2-gfloat-bar is-${phase}${paused ? ' is-paused' : ''}`);
    const ico = phase === 'break' ? '☕' : (paused ? '⏸' : '🍅');
    pill.appendChild(el('span', 'st2-gfloat-ico', ico));
    const clockEl = el('span', 'st2-gfloat-clock', formatStudyTimer(secVal));
    lastFloatTimerEl = clockEl;
    pill.appendChild(clockEl);
    const titleStr = phase === 'break' ? '休息保活中' : (bound ? formatStudyGoalTitle(bound).slice(0, 12) : '专注保活中');
    pill.appendChild(el('span', 'st2-gfloat-name', titleStr));

    if (phase === 'focus' && activeGuardMode === 'standard') {
      const bP = el('button', 'st2-gfloat-btn', paused ? '继续' : '暂停');
      bP.type = 'button';
      bP.onclick = () => togglePauseFocus();
      pill.appendChild(bP);
    }

    const bAmb = el('button', `st2-gfloat-btn${ambientTrackId !== 'off' ? ' is-on' : ''}`, ambientTrackId !== 'off' ? '🌧' : '🔇');
    bAmb.type = 'button';
    bAmb.title = ambientTrackId !== 'off' ? '点击静音白噪音' : '开启窗外细雨轻白噪音';
    bAmb.onclick = () => switchAmbientTrack(ambientTrackId !== 'off' ? 'off' : 'rain');
    pill.appendChild(bAmb);

    if (typeof onReturnFromFloating === 'function') {
      const bBack = el('button', 'st2-gfloat-btn primary', '回到自习');
      bBack.type = 'button';
      bBack.onclick = () => onReturnFromFloating(lastActiveRoomMeta);
      pill.appendChild(bBack);
    }

    const isConfirm = Date.now() < abandonConfirmUntil;
    const bStop = el('button', `st2-gfloat-btn${isConfirm ? ' danger' : ''}`, phase === 'break' ? '跳过' : (isConfirm ? '确认停' : '×'));
    bStop.type = 'button';
    bStop.title = phase === 'break' ? '结束本次休息' : '取消本次专注';
    bStop.onclick = () => {
      if (phase === 'break') {
        stopBreakTimer();
        floatingDetached = false;
        renderGlobalFloatingPill();
        return;
      }
      if (Date.now() < abandonConfirmUntil) {
        finishPomodoroAsInterrupted('已结束悬浮专注', { recordInterrupt: false });
        floatingDetached = false;
        renderGlobalFloatingPill();
      } else {
        abandonConfirmUntil = Date.now() + 4000;
        renderGlobalFloatingPill();
      }
    };
    pill.appendChild(bStop);
    domGlobalFloat.appendChild(pill);
  }

  function getSelectedGoalObj() {
    if (selectedGoalId > 0) {
      const t = tasks.find((x) => Number(x.id) === selectedGoalId && x.status === 'active');
      if (t) return t;
      const h = habits.find((x) => Number(x.id) === selectedGoalId);
      if (h) return h;
    }
    return null;
  }

  function setSelectedGoalId(gid) {
    selectedGoalId = Math.max(0, Number(gid) || 0);
    writeLocalPref('hibuaa_study_goal_v2', selectedGoalId);
  }

  function getRoomDisplayInfo() {
    if (attachedHomeInfo && currentRoomKey === 'home:self') {
      return {
        kind: 'home_cabin',
        roomKey: 'home:self',
        themeId: 'general',
        title: attachedHomeInfo.title || '我的小屋 · 目标与番茄',
        subtitle: '制定个人计划与循环习惯 · 用番茄专注稳步达成目标',
        shortTitle: attachedHomeInfo.shortTitle || '我的小屋',
        capacity: 1,
        code: '',
      };
    }
    if (attachedClubInfo && currentRoomKey === `club:${attachedClubInfo.clubId}`) {
      return {
        kind: 'group_hall',
        roomKey: currentRoomKey,
        themeId: 'general',
        title: attachedClubInfo.title || `小组公共自习室 · ${attachedClubInfo.label || ''}`.trim(),
        subtitle: '和小组搭子同室专注 · 私人目标仅自己可见，公开同步专注节律',
        shortTitle: attachedClubInfo.shortTitle || `小组自习 ${attachedClubInfo.label || ''}`.trim(),
        capacity: 24,
        code: '',
      };
    }
    if (currentPrivateRoom && currentPrivateRoom.roomKey === currentRoomKey) {
      return {
        kind: 'private',
        roomKey: currentRoomKey,
        themeId: currentPrivateRoom.theme || 'general',
        title: currentPrivateRoom.title || '搭子专属小室',
        subtitle: `2~${currentPrivateRoom.maxSeats || 4}人私密搭子小室 · 邀请码 ${currentPrivateRoom.code}`,
        shortTitle: currentPrivateRoom.title || '搭子小室',
        capacity: currentPrivateRoom.maxSeats || 4,
        code: currentPrivateRoom.code || '',
      };
    }
    const parsed = parseStudyRoomKey(currentRoomKey);
    if (parsed) {
      return {
        ...parsed,
        subtitle: `${parsed.capacity}座安静自习空间 · 点击任意空位就坐`,
        code: '',
      };
    }
    return {
      kind: 'public',
      roomKey: 'study:pub:general:1',
      themeId: 'general',
      title: '综合自习室 · 1号室',
      subtitle: '12座安静自习空间 · 点击任意空位就坐',
      shortTitle: '综合室1',
      capacity: 12,
      code: '',
    };
  }

  function getElapsedFocusSec(nowMs = Date.now()) {
    if (phase !== 'focus' || !startedAt) return 0;
    const pauseExtra = paused && pauseStartedAt ? Math.max(0, nowMs - pauseStartedAt) : 0;
    return Math.max(0, Math.floor((nowMs - startedAt - pausedAccumMs - pauseExtra) / 1000));
  }

  function getRemainingSec(nowMs = Date.now()) {
    if (phase === 'idle') {
      const bound = getSelectedGoalObj();
      return (bound?.focusMin || goal.focusMin || 25) * 60;
    }
    if (phase === 'focus' && activeTimerMode === 'countup') {
      return getElapsedFocusSec(nowMs);
    }
    const refNow = paused && pauseStartedAt ? pauseStartedAt : nowMs;
    return Math.max(0, Math.ceil((endsAt - refNow) / 1000));
  }

  function getSelfStudyPayload(extra = {}) {
    const bound = phase === 'focus' ? activeGoalSnapshot : getSelectedGoalObj();
    const meta = bound ? getGoalPresetMeta(bound.presetId, bound.kind) : null;
    const pubTags = myTags.length ? myTags.slice(0, STUDY_TAG_MAX) : (meta?.tag ? [meta.tag] : []);
    return {
      p: phase,
      e: phase === 'idle' || (phase === 'focus' && activeTimerMode === 'countup') ? 0 : endsAt,
      d: activeDurMin || goal.focusMin || 25,
      n: Number(stats.todayCompleted || 0),
      g: Number(goal.targetCount || 4),
      aw: activeGuardMode === 'strict' && awayConfirmed ? 1 : 0,
      dc: activeGuardMode === 'strict' ? distractCount : 0,
      tg: pubTags,
      s: currentSeatId || '',
      bb: myBubbleId || '',
      ...extra,
    };
  }

  function syncStudyStateToStageAndWs(extraWs = {}) {
    const payload = getSelfStudyPayload(extraWs);
    const stage = getStage?.();
    if (stage?.setSelfStudyState) {
      stage.setSelfStudyState(active && (phase !== 'idle' || !attachedHomeInfo) ? payload : null);
    }
    if (typeof sendWsPacket === 'function') {
      const inPublicOrClub = active && currentRoomKey && !attachedHomeInfo;
      const focusingAnywhere = (active || floatingDetached) && (phase === 'focus' || phase === 'break');
      if (inPublicOrClub || focusingAnywhere || (attachedHomeInfo && extraWs.forceWs)) {
        sendWsPacket({ t: 'vstudy', ...payload });
      }
    }
  }

  async function acquireWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        if (wakeLockSentinel) return;
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener?.('release', () => { wakeLockSentinel = null; });
      }
    } catch {}
  }

  async function releaseWakeLock() {
    try {
      if (wakeLockSentinel) {
        const s = wakeLockSentinel;
        wakeLockSentinel = null;
        await s.release();
      }
    } catch {
      wakeLockSentinel = null;
    }
  }

  function clearAwayGraceTimer() {
    if (awayGraceTimer) {
      clearTimeout(awayGraceTimer);
      awayGraceTimer = null;
    }
  }

  // 严格模式防切屏监测（顺手模式下不打扰、不惩罚）
  function handleFocusAwayStart() {
    if (!active || phase !== 'focus' || paused || activeGuardMode !== 'strict' || awayStartedAt > 0) return;
    awayStartedAt = Date.now();
    awayConfirmed = false;
    syncStudyStateToStageAndWs({ h: true, aw: 0 });
    clearAwayGraceTimer();
    awayGraceTimer = setTimeout(() => {
      awayGraceTimer = null;
      if (!active || phase !== 'focus' || activeGuardMode !== 'strict' || !awayStartedAt) return;
      awayConfirmed = true;
      syncStudyStateToStageAndWs({ h: true, aw: 1 });
      renderStageHud();
      renderPanel();
    }, STUDY_AWAY_GRACE_SEC * 1000);
  }

  async function handleFocusAwayReturn() {
    if (activeGuardMode !== 'strict') {
      if (active && phase === 'focus' && !paused) acquireWakeLock();
      return;
    }
    if (!awayStartedAt) {
      if (active && phase === 'focus' && !paused) acquireWakeLock();
      return;
    }
    const leftMs = Math.max(0, Date.now() - awayStartedAt);
    const leftSec = Math.round(leftMs / 1000);
    awayStartedAt = 0;
    awayConfirmed = false;
    clearAwayGraceTimer();
    if (!active || phase !== 'focus') {
      syncStudyStateToStageAndWs({ h: false, aw: 0 });
      return;
    }
    acquireWakeLock();
    if (leftSec <= STUDY_AWAY_GRACE_SEC) {
      syncStudyStateToStageAndWs({ h: false, aw: 0 });
      if (leftSec >= 2) {
        showBanner(`严格模式：刚才离开 ${leftSec} 秒（${STUDY_AWAY_GRACE_SEC} 秒宽限内未扣分），继续专注～`);
      }
      renderStageHud();
      renderPanel();
      return;
    }
    distractCount += 1;
    distractSec += leftSec;
    if (distractCount >= STUDY_AWAY_BREAK_COUNT || distractSec >= STUDY_AWAY_BREAK_TOTAL_SEC) {
      await finishPomodoroAsInterrupted(`严格模式检测到切屏 ${leftSec} 秒（累计 ${distractCount} 次/${distractSec} 秒），本颗番茄已中断`);
      return;
    }
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    showBanner(`严格模式：切屏离开 ${leftSec} 秒（记 1 次走神，本颗最高 B 档；再切屏 1 次将中断）`);
    renderStageHud();
    renderPanel();
  }

  function onVisibilityChange() {
    if (!active || phase !== 'focus') return;
    if (document.hidden) handleFocusAwayStart();
    else handleFocusAwayReturn();
  }

  function onWindowBlur() {
    if (!active || phase !== 'focus' || isMobileTouchUI()) return;
    if (!document.hidden) handleFocusAwayStart();
  }

  function onWindowFocus() {
    if (!active || phase !== 'focus' || isMobileTouchUI()) return;
    if (!document.hidden) handleFocusAwayReturn();
  }

  let listenersBound = false;
  function bindAwayListeners() {
    if (listenersBound) return;
    listenersBound = true;
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
  }
  function unbindAwayListeners() {
    if (!listenersBound) return;
    listenersBound = false;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('focus', onWindowFocus);
  }

  function resetFocusRuntime() {
    phase = 'idle';
    paused = false;
    pauseStartedAt = 0;
    pausedAccumMs = 0;
    startedAt = 0;
    endsAt = 0;
    distractCount = 0;
    distractSec = 0;
    awayStartedAt = 0;
    awayConfirmed = false;
    abandonConfirmUntil = 0;
    activeGoalSnapshot = null;
    clearAwayGraceTimer();
    releaseWakeLock();
    syncBrowserTabTitle();
  }

  function applyAnalyticsResponse(r) {
    if (!r) return;
    if (Array.isArray(r.todayLog)) todayLog = r.todayLog;
    if (Array.isArray(r.tasks)) tasks = r.tasks;
    if (Array.isArray(r.habits)) habits = r.habits;
    if (Array.isArray(r.heatmap)) heatmap = r.heatmap;
    if (Array.isArray(r.weeklyBars)) weeklyBars = r.weeklyBars;
    if (Array.isArray(r.categoryBreakdown)) categoryBreakdown = r.categoryBreakdown;
    if (r.streak) streak = r.streak;
    if (r.achievements) achievements = r.achievements;
    if (r.aiQuota) aiQuota = r.aiQuota;
    if (r.hourlyProfile) hourlyProfile = r.hourlyProfile;
    if (r.estimationStats) estimationStats = r.estimationStats;
    if (r.reflectStats) reflectStats = r.reflectStats;
    if (Array.isArray(r.milestones)) milestones = r.milestones;
    if (r.shields) shields = r.shields;
    if (r.wallet) wallet = r.wallet;
    if (r.cachedReviews) cachedReviews = r.cachedReviews;
    if (r.clubSpark !== undefined) clubSpark = r.clubSpark;
    if (r.goal) goal = { ...goal, ...r.goal };
    if (r.stats) {
      stats = r.stats;
      onStudyStatsChanged?.(stats);
    }
    syncCabinDeskVisual();
    // 若先前选中的目标已被完成或删除，保留为 0（自由专注）或回落首个进行中目标
    if (selectedGoalId > 0) {
      const stillAlive = tasks.some((t) => Number(t.id) === selectedGoalId && t.status === 'active')
        || habits.some((h) => Number(h.id) === selectedGoalId);
      if (!stillAlive) setSelectedGoalId(0);
    }
  }

  function syncCabinDeskVisual() {
    const stage = getStage?.();
    if (!stage?.setStudyProgressVisual) return;
    const weekMinutes = weeklyBars.reduce((s, d) => s + Number(d.minutes || 0), 0);
    const todayGoldCount = todayLog.filter((x) => x.status === 'completed' && x.grade === 'A').length;
    stage.setStudyProgressVisual({
      todayCompleted: Number(stats.todayCompleted || 0),
      todayGoldCount,
      weekMinutes,
      equippedItems: Array.isArray(wallet?.equippedItems) ? wallet.equippedItems : [],
    });
  }

  async function finishPomodoroAsInterrupted(reasonMsg, { recordInterrupt = true } = {}) {
    const durMin = activeDurMin || goal.focusMin || 25;
    const actualSec = Math.max(1, getElapsedFocusSec());
    const dc = distractCount;
    const ds = distractSec;
    const stAt = startedAt;
    const rKey = currentRoomKey;
    const tMode = activeTimerMode;
    const gMode = activeGuardMode;
    const bound = activeGoalSnapshot;

    resetFocusRuntime();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });

    if (reasonMsg) showBanner(reasonMsg);
    if (recordInterrupt && !isGuest?.()) {
      try {
        const res = await api('/api/study/pomodoro/complete', {
          roomKey: rKey,
          primaryTag: myTags[0] || '',
          durationMin: durMin,
          actualSec,
          status: 'interrupted',
          grade: 'X',
          distractCount: dc,
          distractSec: ds,
          startedAt: stAt,
          goalId: bound?.id || 0,
          timerMode: tMode,
          guardMode: gMode,
        });
        applyAnalyticsResponse(res);
      } catch {}
    }
    syncStudyStateToStageAndWs({ forceWs: true });
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  async function completeFocusSession({ actualSecOverride = null } = {}) {
    const tMode = activeTimerMode;
    const gMode = activeGuardMode;
    const bound = activeGoalSnapshot;
    const elapsed = actualSecOverride !== null
      ? Math.max(60, Math.round(actualSecOverride))
      : (tMode === 'countdown' ? (activeDurMin || goal.focusMin || 25) * 60 : Math.max(60, getElapsedFocusSec()));
    const durMin = tMode === 'countup'
      ? Math.max(1, Math.round(elapsed / 60))
      : (activeDurMin || goal.focusMin || 25);
    const dc = gMode === 'strict' ? distractCount : 0;
    const ds = gMode === 'strict' ? distractSec : 0;
    const stAt = startedAt || (Date.now() - elapsed * 1000);
    const rKey = currentRoomKey;
    const defaultGrade = (gMode === 'strict' && dc === 0) ? 'A' : (dc === 0 ? 'A' : 'B');

    resetFocusRuntime();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    if (soundEnabled) playStudyChime('pomo_done');

    let harvest = {
      recordId: 0,
      durationMin: durMin,
      pomosEarned: tMode === 'countup' ? Math.max(1, Math.min(4, Math.floor(durMin / 25) || 1)) : 1,
      grade: defaultGrade,
      reflectTag: '',
      distractCount: dc,
      guardMode: gMode,
      timerMode: tMode,
      goalProgress: null,
    };

    if (!isGuest?.()) {
      try {
        const res = await api('/api/study/pomodoro/complete', {
          roomKey: rKey,
          primaryTag: myTags[0] || '',
          durationMin: durMin,
          actualSec: elapsed,
          status: 'completed',
          grade: defaultGrade,
          distractCount: dc,
          distractSec: ds,
          startedAt: stAt,
          goalId: bound?.id || 0,
          timerMode: tMode,
          guardMode: gMode,
        });
        applyAnalyticsResponse(res);
        if (res?.record) {
          harvest.recordId = Number(res.record.id || 0);
          harvest.grade = res.record.grade || defaultGrade;
          harvest.pomosEarned = Number(res.record.pomosEarned || 0);
        }
        if (res?.starsEarned) harvest.starsEarned = Number(res.starsEarned || 0);
        if (res?.goalProgress) harvest.goalProgress = res.goalProgress;
        if (res?.clubPetFed) {
          showBanner(`✨ 小组本周共学突破 ${res.clubPetFed.tier} 颗，已自动为社团萌宠「${res.clubPetFed.petName}」加餐！`);
        }
        if (res?.celebration || (res?.newlyUnlocked && res.newlyUnlocked.length)) {
          triggerStudyCelebration({
            celebration: res.celebration,
            newlyUnlocked: res.newlyUnlocked || [],
            soundEnabled,
          });
        }
      } catch (e) {
        showBanner(e.message || '保存番茄记录失败');
      }
    } else {
      stats.todayCompleted += harvest.pomosEarned;
      stats.totalCompleted += harvest.pomosEarned;
      stats.todayMinutes += durMin;
      stats.totalMinutes += durMin;
      todayLog.unshift({
        id: Date.now(),
        durationMin: durMin,
        status: 'completed',
        grade: defaultGrade,
        distractCount: dc,
        distractSec: ds,
        goalId: bound?.id || 0,
        goalPreset: bound?.presetId || '',
        goalAction: bound?.actionId || '',
        timerMode: tMode,
        guardMode: gMode,
        reflectTag: '',
        pomosEarned: harvest.pomosEarned,
        startedAt: stAt,
        endedAt: Date.now(),
      });
    }

    lastHarvest = harvest;
    icebreakerReady = null;
    subTab = 'timer';
    const goalLabel = bound ? `「${formatStudyGoalTitle(bound)}」` : '';
    const starTxt = harvest.starsEarned > 0 ? ` · +${harvest.starsEarned}✦` : '';
    const doneMsg = `🍅 专注完成！${goalLabel}+${durMin} 分钟${starTxt}（今日 ${stats.todayCompleted}/${goal.targetCount} 颗）`;
    showBanner(doneMsg);
    fireDesktopNotification('🍅 CampusSuite 番茄完成！', `${goalLabel ? goalLabel + ' ' : ''}+${durMin} 分钟${starTxt}，今日已达 ${stats.todayCompleted}/${goal.targetCount} 颗`);
    if (floatingDetached) {
      floatingDetached = false;
      renderGlobalFloatingPill();
    }
    syncStudyStateToStageAndWs({ forceWs: true });
    renderStageHud();
    renderPanel();
  }

  function startIcebreakerTimer({ goalObj = null } = {}) {
    if (goalObj) setSelectedGoalId(goalObj.id);
    lastHarvest = null;
    icebreakerReady = null;
    showGoalPickerInTimer = false;
    const bound = goalObj || getSelectedGoalObj();
    activeDurMin = 5;
    activeTimerMode = 'icebreaker';
    activeGuardMode = 'standard';
    activeGoalSnapshot = bound ? { ...bound } : null;
    startedAt = Date.now();
    paused = false;
    pauseStartedAt = 0;
    pausedAccumMs = 0;
    endsAt = startedAt + 5 * 60 * 1000;
    phase = 'focus';
    distractCount = 0;
    distractSec = 0;
    awayStartedAt = 0;
    awayConfirmed = false;
    abandonConfirmUntil = 0;
    acquireWakeLock();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    showBanner(`⚡ 先轻松专注 5 分钟破冰${bound ? `（${formatStudyGoalTitle(bound)}）` : ''}，进入状态可一键顺势转完整番茄！`);
    syncBrowserTabTitle();
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  function extendIcebreakerToFullTomato() {
    if (!icebreakerReady) return;
    const snap = icebreakerReady;
    icebreakerReady = null;
    lastHarvest = null;
    activeDurMin = 25;
    activeTimerMode = 'countdown';
    activeGuardMode = guardMode;
    activeGoalSnapshot = snap.goalSnapshot || getSelectedGoalObj();
    startedAt = snap.startedAt || (Date.now() - 5 * 60 * 1000);
    paused = false;
    pauseStartedAt = 0;
    pausedAccumMs = 0;
    endsAt = Date.now() + 20 * 60 * 1000; // 已完成前 5 分钟，只需再续 20 分钟！
    phase = 'focus';
    acquireWakeLock();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    showBanner('🍅 顺势转正为 25 分钟完整番茄！前 5 分钟已计入，只需再续 20 分钟～');
    syncBrowserTabTitle();
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  async function finishIcebreakerAsWarmup() {
    if (!icebreakerReady) return;
    const snap = icebreakerReady;
    icebreakerReady = null;
    activeTimerMode = 'icebreaker';
    activeGuardMode = 'standard';
    activeDurMin = 5;
    activeGoalSnapshot = snap.goalSnapshot;
    startedAt = snap.startedAt || (Date.now() - 300 * 1000);
    await completeFocusSession({ actualSecOverride: 300 });
  }

  async function updateHarvestReflection({ grade = null, reflectTag = null }) {
    if (!lastHarvest) return;
    if (grade) {
      if (lastHarvest.guardMode === 'strict' && lastHarvest.distractCount > 0 && grade === 'A') {
        showBanner('严格模式期间有切屏记录，最高可评 B 档');
        return;
      }
      lastHarvest.grade = grade;
    }
    if (reflectTag !== null) {
      lastHarvest.reflectTag = lastHarvest.reflectTag === reflectTag ? '' : reflectTag;
    }
    renderPanel();
    if (!isGuest?.() && lastHarvest.recordId > 0) {
      try {
        const res = await api(`/api/study/pomodoro/${lastHarvest.recordId}/reflect`, {
          grade: lastHarvest.grade,
          reflectTag: lastHarvest.reflectTag,
        });
        applyAnalyticsResponse(res);
        if (res?.newlyUnlocked?.length) {
          triggerStudyCelebration({ newlyUnlocked: res.newlyUnlocked, soundEnabled });
        }
        renderPanel();
      } catch {}
    }
  }

  function startFocusTimer({ goalObj = null } = {}) {
    if (goalObj) {
      setSelectedGoalId(goalObj.id);
      if (goalObj.focusMin && STUDY_FOCUS_DURATIONS.some((d) => d.min === Number(goalObj.focusMin))) {
        goal = { ...goal, focusMin: Number(goalObj.focusMin) };
      }
    }
    lastHarvest = null;
    showGoalPickerInTimer = false;
    const bound = goalObj || getSelectedGoalObj();
    const stage = getStage?.();
    if (!attachedHomeInfo && stage?.getSelfAction && stage.getSelfAction() !== 'sit' && stage.sitOnStudySeat) {
      const seated = stage.sitOnStudySeat(currentSeatId);
      if (seated?.seatId) currentSeatId = seated.seatId;
    }

    activeDurMin = (bound?.focusMin && STUDY_FOCUS_DURATIONS.some((d) => d.min === Number(bound.focusMin)))
      ? Number(bound.focusMin)
      : (goal.focusMin || 25);
    activeTimerMode = timerMode;
    activeGuardMode = guardMode;
    activeGoalSnapshot = bound ? { ...bound } : null;

    startedAt = Date.now();
    paused = false;
    pauseStartedAt = 0;
    pausedAccumMs = 0;
    endsAt = activeTimerMode === 'countdown' ? (startedAt + activeDurMin * 60 * 1000) : 0;
    phase = 'focus';
    distractCount = 0;
    distractSec = 0;
    awayStartedAt = 0;
    awayConfirmed = false;
    abandonConfirmUntil = 0;

    acquireWakeLock();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    const gTitle = bound ? `「${formatStudyGoalTitle(bound)}」` : '自由专注';
    const modeDesc = activeTimerMode === 'countup'
      ? '正向计时'
      : `${activeDurMin} 分钟`;
    const guardDesc = activeGuardMode === 'strict' ? ' · 严格防切屏已开启' : '';
    showBanner(`🍅 开始专注 ${gTitle}（${modeDesc}${guardDesc}）`);
    syncBrowserTabTitle();
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  function togglePauseFocus() {
    if (phase !== 'focus') return;
    if (activeGuardMode === 'strict') {
      showBanner('严格自律模式不支持暂停，保持一鼓作气！');
      return;
    }
    if (!paused) {
      paused = true;
      pauseStartedAt = Date.now();
      showBanner('⏸ 已暂停专注，随时点击继续');
    } else {
      const delta = Math.max(0, Date.now() - pauseStartedAt);
      pausedAccumMs += delta;
      if (activeTimerMode === 'countdown' && endsAt > 0) endsAt += delta;
      paused = false;
      pauseStartedAt = 0;
      showBanner('▶ 已继续专注，保持节奏！');
    }
    syncBrowserTabTitle();
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  function startBreakTimer() {
    lastHarvest = null;
    const bMin = goal.breakMin || 5;
    startedAt = Date.now();
    endsAt = startedAt + bMin * 60 * 1000;
    phase = 'break';
    paused = false;
    pauseStartedAt = 0;
    pausedAccumMs = 0;
    awayStartedAt = 0;
    awayConfirmed = false;
    clearAwayGraceTimer();
    releaseWakeLock();
    syncStudyStateToStageAndWs({ h: false, aw: 0 });
    showBanner(`☕ 休息 ${bMin} 分钟，去校园里散散步计时也会自动保活哦～`);
    syncBrowserTabTitle();
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  function stopBreakTimer() {
    if (phase !== 'break') return;
    phase = 'idle';
    startedAt = 0;
    endsAt = 0;
    syncBrowserTabTitle();
    syncStudyStateToStageAndWs({ forceWs: true });
    renderStageHud();
    renderGlobalFloatingPill();
    renderPanel();
  }

  function tickCountdown() {
    if ((!active && !floatingDetached) || phase === 'idle' || paused) return;
    const now = Date.now();
    if (phase === 'focus' && activeTimerMode === 'countup') {
      const elapsedSec = getElapsedFocusSec(now);
      const str = formatStudyTimer(elapsedSec);
      if (lastHudTimerEl && document.body.contains(lastHudTimerEl)) lastHudTimerEl.textContent = str;
      if (lastFloatTimerEl && document.body.contains(lastFloatTimerEl)) lastFloatTimerEl.textContent = str;
      if (lastPanelTimerEl && document.body.contains(lastPanelTimerEl)) lastPanelTimerEl.textContent = str;
      syncBrowserTabTitle();
      if (lastPanelRingEl && document.body.contains(lastPanelRingEl)) {
        const cyclePct = ((elapsedSec % 1500) / 1500) * 100;
        lastPanelRingEl.style.setProperty('--st-pct', `${Math.max(2, cyclePct).toFixed(1)}%`);
      }
      if (lastPanelEtaEl && document.body.contains(lastPanelEtaEl)) {
        const mins = Math.floor(elapsedSec / 60);
        if (elapsedSec < 600) {
          lastPanelEtaEl.textContent = `再坚持 ${Math.max(1, Math.ceil((600 - elapsedSec) / 60))} 分钟即计入 1 颗番茄`;
        } else {
          const earned = Math.max(1, Math.min(4, Math.floor(mins / 25) || 1));
          lastPanelEtaEl.textContent = `已累计 ${mins} 分钟 · 可结算 ${earned} 颗番茄`;
        }
      }
      return;
    }

    const remSec = Math.max(0, Math.ceil((endsAt - now) / 1000));
    if (remSec <= 0) {
      if (phase === 'focus') {
        if (activeTimerMode === 'icebreaker') {
          const snap = { goalSnapshot: activeGoalSnapshot ? { ...activeGoalSnapshot } : null, startedAt };
          resetFocusRuntime();
          icebreakerReady = snap;
          subTab = 'timer';
          if (soundEnabled) playStudyChime('check');
          syncStudyStateToStageAndWs({ h: false, aw: 0, forceWs: true });
          showBanner('⚡ 5 分钟破冰完成！手感来了的话，一键再续 20 分钟就能拿整颗番茄～');
          fireDesktopNotification('⚡ 5 分钟破冰完成！', '趁手感正热，回 CampusSuite 一键续成 25 分钟完整番茄吧～');
          if (floatingDetached) { floatingDetached = false; renderGlobalFloatingPill(); }
          renderStageHud();
          renderPanel();
          return;
        }
        if (activeGuardMode === 'strict' && awayStartedAt > 0) {
          const leftSec = Math.round((now - awayStartedAt) / 1000);
          if (leftSec > STUDY_AWAY_GRACE_SEC) {
            distractCount += 1;
            distractSec += leftSec;
          }
          awayStartedAt = 0;
          awayConfirmed = false;
          if (distractCount >= STUDY_AWAY_BREAK_COUNT || distractSec >= STUDY_AWAY_BREAK_TOTAL_SEC) {
            finishPomodoroAsInterrupted(`严格模式期间切屏累计 ${distractSec} 秒，本颗番茄未能完成`);
            return;
          }
        }
        completeFocusSession();
      } else if (phase === 'break') {
        phase = 'idle';
        startedAt = 0;
        endsAt = 0;
        syncBrowserTabTitle();
        if (soundEnabled) playStudyChime('break_done');
        syncStudyStateToStageAndWs({ forceWs: true });
        showBanner('☕ 休息结束！随时开启下一颗番茄～');
        fireDesktopNotification('☕ 休息结束啦', '状态满格，回到 CampusSuite 开启下一颗番茄吧～');
        if (floatingDetached) { floatingDetached = false; renderGlobalFloatingPill(); }
        renderStageHud();
        renderPanel();
      }
      return;
    }

    const str = formatStudyTimer(remSec);
    if (lastHudTimerEl && document.body.contains(lastHudTimerEl)) lastHudTimerEl.textContent = str;
    if (lastFloatTimerEl && document.body.contains(lastFloatTimerEl)) lastFloatTimerEl.textContent = str;
    if (lastPanelTimerEl && document.body.contains(lastPanelTimerEl)) lastPanelTimerEl.textContent = str;
    syncBrowserTabTitle();
    if (lastPanelRingEl && document.body.contains(lastPanelRingEl)) {
      const totalSec = Math.max(60, (phase === 'focus' ? activeDurMin : (goal.breakMin || 5)) * 60);
      const pct = Math.max(0, Math.min(100, ((totalSec - remSec) / totalSec) * 100));
      lastPanelRingEl.style.setProperty('--st-pct', `${pct.toFixed(1)}%`);
    }
    if (lastPanelEtaEl && document.body.contains(lastPanelEtaEl)) {
      lastPanelEtaEl.textContent = `预计 ${formatEtaTime(remSec)} 完成`;
    }
  }

  // ---- 目标与习惯 API 操作 ----
  async function saveGoalItem(payload, editingGoal) {
    try {
      let res;
      if (editingGoal) {
        res = await api(`/api/study/goals/${editingGoal.id}`, payload, 'PUT');
      } else {
        res = await api('/api/study/goals', payload);
      }
      if (!res?.ok) {
        showBanner(res?.error || '保存目标失败');
        return false;
      }
      applyAnalyticsResponse(res);
      if (!editingGoal && res.goalItem?.id && res.goalItem.kind === 'task' && selectedGoalId === 0) {
        setSelectedGoalId(res.goalItem.id);
      }
      showBanner(editingGoal ? '已更新目标设置' : `已添加「${formatStudyGoalTitle(payload)}」`);
      renderPanel();
      renderStageHud();
      return true;
    } catch (e) {
      showBanner(e.message || '保存目标失败');
      return false;
    }
  }

  async function deleteGoalItem(g) {
    try {
      const res = await api(`/api/study/goals/${g.id}`, undefined, 'DELETE');
      if (!res?.ok) {
        showBanner(res?.error || '删除失败');
        return false;
      }
      if (Number(selectedGoalId) === Number(g.id)) setSelectedGoalId(0);
      applyAnalyticsResponse(res);
      showBanner(`已移除「${formatStudyGoalTitle(g)}」`);
      renderPanel();
      renderStageHud();
      return true;
    } catch (e) {
      showBanner(e.message || '删除失败');
      return false;
    }
  }

  async function toggleGoalItem(g, dayKey = '') {
    if (isGuest?.()) {
      requireAuth?.('登录后即可打卡并同步目标达成进度');
      return;
    }
    try {
      const res = await api(`/api/study/goals/${g.id}/toggle`, dayKey ? { dayKey } : {});
      if (!res?.ok) {
        if (res?.error) showBanner(res.error);
        return;
      }
      applyAnalyticsResponse(res);
      if (res.celebration || res.newlyUnlocked?.length) {
        triggerStudyCelebration({
          celebration: res.celebration,
          newlyUnlocked: res.newlyUnlocked || [],
          soundEnabled,
        });
      } else if (soundEnabled) {
        playStudyChime('check');
      }
      if (lastHarvest?.goalProgress && Number(lastHarvest.goalProgress.id) === Number(g.id)) {
        lastHarvest.goalProgress.status = g.status === 'completed' ? 'active' : 'completed';
      }
      renderPanel();
      renderStageHud();
      syncStudyStateToStageAndWs();
    } catch (e) {
      showBanner(e.message || '操作失败');
    }
  }

  async function quickAddTaskItem({ customTitle, targetPomos = 2, horizon = 'today' }) {
    return saveGoalItem({
      kind: 'task',
      presetId: 'deep_focus_free',
      customTitle,
      targetPomos,
      focusMin: goal.focusMin || 25,
      priority: 'normal',
      horizon,
    }, null);
  }

  async function updateTaskChecklist(g, nextChecklist) {
    if (isGuest?.()) {
      requireAuth?.('登录后即可保存任务子步骤');
      return;
    }
    g.checklist = nextChecklist;
    renderPanel();
    try {
      const res = await api(`/api/study/goals/${g.id}`, { checklist: nextChecklist }, 'PUT');
      if (res?.ok) {
        applyAnalyticsResponse(res);
        if (soundEnabled) playStudyChime('check');
        renderPanel();
      } else {
        showBanner(res?.error || '保存子步骤失败');
        refreshOverview();
      }
    } catch (e) {
      showBanner(e.message || '保存子步骤失败');
      refreshOverview();
    }
  }

  async function manualLogOfflinePomo(g) {
    if (isGuest?.()) {
      requireAuth?.('登录后即可补录线下专注番茄');
      return;
    }
    try {
      const res = await api(`/api/study/goals/${g.id}/manual-pomo`, { roomKey: currentRoomKey || 'offline' });
      if (!res?.ok) {
        showBanner(res?.error || '补录失败');
        return;
      }
      applyAnalyticsResponse(res);
      if (soundEnabled) playStudyChime('check');
      if (res.celebration || res.newlyUnlocked?.length) {
        triggerStudyCelebration({
          celebration: res.celebration,
          newlyUnlocked: res.newlyUnlocked || [],
          soundEnabled,
        });
      }
      showBanner(`🍅 已为「${formatStudyGoalTitle(g)}」补录 1 颗线下番茄（+${res.starsEarned || 6}✦）`);
      renderPanel();
      renderStageHud();
      syncStudyStateToStageAndWs();
    } catch (e) {
      showBanner(e.message || '补录失败');
    }
  }

  async function sendCheerToBuddy(buddyOrId, roomKeyHint = '') {
    if (isGuest?.()) {
      requireAuth?.('登录后即可给学习搭子加油打气');
      return false;
    }
    const targetUserId = typeof buddyOrId === 'object' ? Number(buddyOrId?.userId || 0) : Number(buddyOrId || 0);
    const rk = roomKeyHint || (typeof buddyOrId === 'object' ? (buddyOrId?.roomKey || currentRoomKey) : currentRoomKey);
    if (!targetUserId) return false;
    try {
      await api('/api/study/cheer', { targetUserId, roomKey: rk });
      showBanner('已安静为 TA 送出「👍 加油」气泡～');
      return true;
    } catch (e) {
      showBanner(e.message || '发送加油失败');
      return false;
    }
  }

  async function sendFriendRequestToBuddy(b) {
    if (isGuest?.()) {
      requireAuth?.('登录后即可添加自习搭子为好友');
      return false;
    }
    const uid = Number(b?.userId || b || 0);
    if (!uid) return false;
    try {
      const res = await api('/api/friends/request', {
        targetUserId: uid,
        note: '一起在北航云自习室专注打卡呀～',
      });
      if (b && typeof b === 'object') {
        b.friendStatus = res?.accepted ? 'friend' : 'pending_out';
        if (res?.accepted) b.isFriend = true;
      }
      showBanner(res?.accepted ? '🎉 你们已成为好友啦！以后在小屋也能互相看见自习动态～' : '已发送好友申请，等待对方通过～');
      renderPanel();
      return true;
    } catch (e) {
      showBanner(e.message || '发送好友申请失败');
      return false;
    }
  }

  function setMyBreakBubble(bid) {
    myBubbleId = myBubbleId === bid ? '' : bid;
    syncStudyStateToStageAndWs({ forceWs: true });
    if (myBubbleId) {
      const meta = STUDY_BREAK_BUBBLE_MAP.get(myBubbleId);
      if (meta) showBanner(`已亮出状态气泡：「${meta.ico} ${meta.label}」`);
    } else {
      showBanner('已收起状态气泡');
    }
    renderPanel();
  }

  function openEffortCard() {
    openStudyEffortCardModal({
      stats,
      streak,
      dailyGoal: goal,
      hourlyProfile,
      myTags,
      me: getMe?.() || null,
      onCopied: (msg) => showBanner(msg),
    });
  }

  async function generateAiReview(period = 'week', force = false) {
    aiReviewPeriod = period === 'today' ? 'today' : 'week';
    aiReviewLoading = true;
    aiReviewError = '';
    renderPanel();
    try {
      const res = await api('/api/study/ai-review', { period: aiReviewPeriod, force });
      if (res?.aiQuota) aiQuota = res.aiQuota;
      if (res?.ok && res?.review) {
        cachedReviews = { ...cachedReviews, [aiReviewPeriod]: res.review };
        if (!res.cached && soundEnabled) playStudyChime('check');
      } else {
        aiReviewError = res?.error || '生成复盘失败，请稍后重试';
      }
    } catch (e) {
      if (e?.data?.aiQuota) aiQuota = e.data.aiQuota;
      aiReviewError = e.message || '生成复盘失败';
    } finally {
      aiReviewLoading = false;
      renderPanel();
    }
  }

  async function executeReviewAction(act) {
    if (!act || !act.goalId) return;
    const targetGoal = tasks.find((t) => Number(t.id) === Number(act.goalId));
    if (!targetGoal) {
      showBanner('目标状态已更新，去清单挑一项开跑吧～');
      return;
    }
    if (act.type === 'split_focus_min') {
      const ok = await saveGoalItem({ ...targetGoal, focusMin: 25 }, targetGoal);
      if (ok) {
        showBanner(`已把「${formatStudyGoalTitle(targetGoal)}」改为 25 分钟轻启动！`);
        subTab = 'timer';
        setSelectedGoalId(targetGoal.id);
        renderPanel();
      }
    } else if (act.type === 'start_icebreaker') {
      subTab = 'timer';
      startIcebreakerTimer({ goalObj: targetGoal });
    }
  }

  async function saveMilestoneItem(payload) {
    try {
      const res = await api('/api/study/milestones', payload);
      if (!res?.ok) {
        showBanner(res?.error || '添加倒计时失败');
        return false;
      }
      if (Array.isArray(res.milestones)) milestones = res.milestones;
      if (soundEnabled) playStudyChime('check');
      showBanner('已置顶重要日子倒计时牌！');
      renderPanel();
      return true;
    } catch (e) {
      showBanner(e.message || '添加倒计时失败');
      return false;
    }
  }

  async function deleteMilestoneItem(id) {
    try {
      const res = await api(`/api/study/milestones/${id}`, undefined, 'DELETE');
      if (Array.isArray(res?.milestones)) milestones = res.milestones;
      renderPanel();
    } catch (e) {
      showBanner(e.message || '移除失败');
    }
  }

  async function redeemShopItem(itemId, title) {
    try {
      const res = await api('/api/study/shop/redeem', { itemId });
      if (!res?.ok) {
        showBanner(res?.error || '兑换失败');
        return;
      }
      if (res.wallet) wallet = res.wallet;
      syncCabinDeskVisual();
      if (soundEnabled) playStudyChime('celebrate');
      showBanner(`✨ 已兑换「${title}」并摆上你的 3D 小屋书桌啦！`);
      renderPanel();
    } catch (e) {
      showBanner(e.message || '兑换失败');
    }
  }

  async function toggleEquipShopItem(itemId) {
    try {
      const res = await api('/api/study/shop/toggle-equip', { itemId });
      if (res?.wallet) wallet = res.wallet;
      syncCabinDeskVisual();
      renderPanel();
    } catch (e) {
      showBanner(e.message || '切换展示失败');
    }
  }

  async function requestAiGoalPlan(promptText) {
    try {
      const res = await api('/api/study/ai-plan', { prompt: promptText });
      if (res?.aiQuota) aiQuota = res.aiQuota;
      return res;
    } catch (e) {
      if (e?.data?.aiQuota) aiQuota = e.data.aiQuota;
      return { ok: false, error: e.message || '请求潇潇学姐规划失败', unconfigured: Boolean(e?.data?.unconfigured) };
    }
  }

  async function importAiPlannedGoals(items, { suggestedDailyTarget = 0, applyDailyTarget = false } = {}) {
    try {
      const res = await api('/api/study/goals/batch', {
        items,
        suggestedDailyTarget,
        applyDailyTarget,
      });
      if (!res?.ok) {
        showBanner(res?.error || '导入清单失败');
        return false;
      }
      applyAnalyticsResponse(res);
      if (res.firstTaskId && selectedGoalId === 0) {
        setSelectedGoalId(res.firstTaskId);
      }
      if (soundEnabled) playStudyChime('celebrate');
      showBanner(res.addedCount > 0 ? `已将潇潇学姐规划的 ${res.addedCount} 项计划加入清单！` : '这些目标都已经在清单里啦～');
      renderPanel();
      renderStageHud();
      return true;
    } catch (e) {
      showBanner(e.message || '导入规划失败');
      return false;
    }
  }

  async function importStarterPack(packId, title) {
    try {
      const res = await api('/api/study/goals/starter-pack', { packId });
      if (!res?.ok) return;
      applyAnalyticsResponse(res);
      showStarterPacks = false;
      if (selectedGoalId === 0 && tasks.some((t) => t.status === 'active')) {
        setSelectedGoalId(tasks.find((t) => t.status === 'active').id);
      }
      if (soundEnabled) playStudyChime('check');
      showBanner(res.addedCount > 0 ? `已导入「${title}」（新增 ${res.addedCount} 项计划）` : `「${title}」中的计划已都在清单里啦`);
      renderPanel();
    } catch (e) {
      showBanner(e.message || '导入预设包失败');
    }
  }

  async function saveGoalPatch(patch) {
    goal = { ...goal, ...patch };
    renderStageHud();
    renderPanel();
    syncStudyStateToStageAndWs();
    if (isGuest?.()) return;
    try {
      const r = await api('/api/study/goal', {
        targetCount: goal.targetCount,
        focusMin: goal.focusMin,
        breakMin: goal.breakMin,
      });
      if (r?.goal) goal = { ...goal, ...r.goal };
    } catch {}
  }

  async function saveMyTags(nextTags) {
    const clean = normalizeStudyTags(nextTags);
    myTags = clean;
    onStudyTagsChanged?.(clean);
    syncStudyStateToStageAndWs();
    renderPanel();
    if (isGuest?.()) {
      showBanner('登录后可永久保存自习身份标签（当前仅本场预览）');
      return;
    }
    try {
      const r = await api('/api/study/tags', { tags: clean });
      if (Array.isArray(r?.studyTags)) {
        myTags = normalizeStudyTags(r.studyTags);
        onStudyTagsChanged?.(myTags);
      }
      showBanner('自习身份标签已同步到个人主页！');
      refreshOverview();
    } catch (e) {
      showBanner(e.message || '保存标签失败');
    }
  }

  async function refreshOverview({ silent = true } = {}) {
    try {
      const qs = new URLSearchParams();
      if (currentRoomKey && !attachedHomeInfo) qs.set('room', currentRoomKey);
      if (buddyFilterTag && buddyFilterTag !== '__match__') qs.set('tag', buddyFilterTag);
      const r = await api(`/api/study/overview?${qs.toString()}`);
      if (!r?.ok) return r;
      if (Array.isArray(r.myTags) && !editingTagsInline) {
        myTags = normalizeStudyTags(r.myTags);
      }
      if (r.goal) goal = { ...goal, ...r.goal };
      applyAnalyticsResponse(r);
      if (Array.isArray(r.publicThemes)) publicThemes = r.publicThemes;
      if (Array.isArray(r.myPrivateRooms)) {
        myPrivateRooms = r.myPrivateRooms;
        if (currentRoomKey.startsWith('study:priv:')) {
          const found = myPrivateRooms.find((x) => x.roomKey === currentRoomKey);
          if (found) currentPrivateRoom = found;
        }
      }
      if (Array.isArray(r.buddies)) buddies = r.buddies;
      totalStudyingOnline = Number(r.totalStudyingOnline || buddies.length || 0);
      syncStudyStateToStageAndWs();
      renderStageHud();
      renderPanel();
      onRoomTitleChanged?.(getRoomDisplayInfo());
      return r;
    } catch (e) {
      if (!silent) showBanner(e.message || '刷新自习数据失败');
      return null;
    }
  }

  function getActiveStudyStyleId(info = null) {
    const meta = info || getRoomDisplayInfo();
    if (selectedStyleOverride && STUDY_ROOM_STYLES.some((s) => s.id === selectedStyleOverride)) {
      return selectedStyleOverride;
    }
    return getDefaultStyleForTheme(meta?.themeId || 'general');
  }

  function applyStudyRoomStyle(styleId) {
    if (!STUDY_ROOM_STYLES.some((s) => s.id === styleId)) return;
    if (attachedClubInfo || attachedHomeInfo) return;
    selectedStyleOverride = styleId;
    const info = getRoomDisplayInfo();
    const stage = getStage?.();
    const prevSeatId = currentSeatId;
    if (stage?.loadStudyRoom) {
      stage.loadStudyRoom(currentRoomKey, {
        kind: info.kind,
        themeId: info.themeId,
        styleId,
        title: info.title,
        subtitle: info.subtitle,
        capacity: info.capacity,
      });
      if (prevSeatId && stage?.sitOnStudySeat) {
        setTimeout(() => { stage.sitOnStudySeat(prevSeatId); }, 40);
      }
    }
    const stMeta = STUDY_ROOM_STYLES.find((s) => s.id === styleId);
    if (stMeta) showBanner(`已切换为「${stMeta.name}」自习氛围风格`);
    renderStageHud();
    renderPanel();
  }

  async function switchToRoom(roomKey, { privateRoomObj = null, sitNearUserId = 0, keepStyle = false } = {}) {
    if (phase === 'focus' && activeGuardMode === 'strict') {
      showBanner('严格自律模式专注中，请先完成本颗番茄再切换房间哦～');
      return false;
    }
    const nextKey = String(roomKey || '').trim() || 'study:pub:general:1';
    attachedClubInfo = null;
    attachedHomeInfo = null;
    if (!keepStyle) selectedStyleOverride = '';
    currentRoomKey = nextKey;
    currentSeatId = '';
    if (privateRoomObj) {
      currentPrivateRoom = privateRoomObj;
    } else if (nextKey.startsWith('study:priv:')) {
      currentPrivateRoom = myPrivateRooms.find((x) => x.roomKey === nextKey) || currentPrivateRoom;
    } else {
      currentPrivateRoom = null;
    }
    const info = getRoomDisplayInfo();
    const styleId = getActiveStudyStyleId(info);
    const stage = getStage?.();
    if (stage?.loadStudyRoom) {
      stage.loadStudyRoom(currentRoomKey, {
        kind: info.kind,
        themeId: info.themeId,
        styleId,
        title: info.title,
        subtitle: info.subtitle,
        capacity: info.capacity,
      });
    }
    onRoomTitleChanged?.(info);
    syncStudyStateToStageAndWs();
    renderStageHud();
    renderPanel();
    await refreshOverview();
    if (sitNearUserId > 0 && stage?.sitOnStudySeat) {
      setTimeout(() => {
        const seat = stage.sitOnStudySeat('', { nearUserId: sitNearUserId });
        if (seat?.seatId) {
          currentSeatId = seat.seatId;
          syncStudyStateToStageAndWs();
          showBanner(`已落座到学习搭子邻座（${seat.label}）`);
        }
      }, 260);
    }
    return true;
  }

  function ensureTimersRunning() {
    if (!tickTimer) tickTimer = setInterval(tickCountdown, 500);
    if (!overviewPollTimer) overviewPollTimer = setInterval(() => { if (active && !document.hidden) refreshOverview(); }, 15000);
  }

  async function attachToHomeCabin(homeInfo = {}) {
    ensureStageOverlays();
    const switchingStrict = active && currentRoomKey && currentRoomKey !== 'home:self' && phase === 'focus' && activeGuardMode === 'strict';
    if (switchingStrict) {
      await finishPomodoroAsInterrupted('已离开原自习室，严格模式番茄已中断');
    }
    active = true;
    floatingDetached = false;
    renderGlobalFloatingPill();
    attachedClubInfo = null;
    currentPrivateRoom = null;
    attachedHomeInfo = {
      title: homeInfo.title || '我的小屋 · 目标与番茄',
      shortTitle: homeInfo.shortTitle || '我的小屋',
    };
    currentRoomKey = 'home:self';
    lastActiveRoomMeta = { kind: 'home_cabin', roomKey: 'home:self' };
    if (subTab === 'social') subTab = 'goals';
    bindAwayListeners();
    const meNow = getMe?.();
    if (meNow && Array.isArray(meNow.studyTags) && meNow.studyTags.length) {
      myTags = normalizeStudyTags(meNow.studyTags);
    }
    syncStudyStateToStageAndWs();
    renderStageHud();
    ensureTimersRunning();
    await refreshOverview();
    return true;
  }

  async function attachToClubHall(clubInfo) {
    if (!clubInfo || !Number(clubInfo.id)) return false;
    ensureStageOverlays();
    const clubId = Number(clubInfo.id);
    const label = clubInfo.label || (clubInfo.clubNo ? `#${clubInfo.clubNo}` : `#${clubId}`);
    const nextKey = `club:${clubId}`;
    const switchingStrict = active && currentRoomKey && currentRoomKey !== nextKey && phase === 'focus' && activeGuardMode === 'strict';
    if (switchingStrict) {
      await finishPomodoroAsInterrupted('已切换房间，严格模式番茄已中断');
    }
    active = true;
    floatingDetached = false;
    renderGlobalFloatingPill();
    attachedHomeInfo = null;
    currentPrivateRoom = null;
    attachedClubInfo = {
      clubId,
      label,
      title: `小组公共自习室 · ${label}`,
      shortTitle: `小组自习 ${label}`,
    };
    currentRoomKey = nextKey;
    lastActiveRoomMeta = { kind: 'group_hall', roomKey: nextKey, clubId };
    currentSeatId = '';
    bindAwayListeners();
    const meNow = getMe?.();
    if (meNow && Array.isArray(meNow.studyTags) && meNow.studyTags.length) {
      myTags = normalizeStudyTags(meNow.studyTags);
    }
    syncStudyStateToStageAndWs();
    renderStageHud();
    ensureTimersRunning();
    await refreshOverview();
    return true;
  }

  async function enter(targetRoomKey = '') {
    ensureStageOverlays();
    active = true;
    floatingDetached = false;
    renderGlobalFloatingPill();
    attachedClubInfo = null;
    attachedHomeInfo = null;
    bindAwayListeners();
    const meNow = getMe?.();
    if (meNow && Array.isArray(meNow.studyTags) && meNow.studyTags.length) {
      myTags = normalizeStudyTags(meNow.studyTags);
    }
    const ov = await refreshOverview();
    let destKey = String(targetRoomKey || '').trim();
    if (!destKey) {
      if (currentRoomKey && currentRoomKey.startsWith('study:')) {
        destKey = currentRoomKey;
      } else {
        const prefTheme = getSuggestedPublicThemeForTags(myTags);
        const grp = (ov?.publicThemes || publicThemes).find((g) => g.themeId === prefTheme)
          || (ov?.publicThemes || publicThemes)[0];
        destKey = grp?.recommendedRoomKey || `study:pub:${prefTheme}:1`;
      }
    }
    await switchToRoom(destKey);
    if (domStageHud) domStageHud.hidden = false;
    ensureTimersRunning();
  }

  function leave({ keepTimerWarning = false, allowPersist = false } = {}) {
    if (!active) return;
    const canFloatPersist = allowPersist && ((phase === 'focus' && activeGuardMode !== 'strict') || phase === 'break');
    if (canFloatPersist) {
      if (!lastActiveRoomMeta) {
        lastActiveRoomMeta = attachedHomeInfo
          ? { kind: 'home_cabin', roomKey: 'home:self' }
          : (attachedClubInfo
            ? { kind: 'group_hall', roomKey: currentRoomKey, clubId: attachedClubInfo.clubId }
            : { kind: 'study', roomKey: currentRoomKey });
      }
      active = false;
      floatingDetached = true;
      attachedClubInfo = null;
      attachedHomeInfo = null;
      if (overviewPollTimer) { clearInterval(overviewPollTimer); overviewPollTimer = null; }
      if (domStageHud) domStageHud.hidden = true;
      const stage = getStage?.();
      if (stage?.setSelfStudyState) stage.setSelfStudyState(null);
      ensureTimersRunning();
      renderGlobalFloatingPill();
      syncBrowserTabTitle();
      showBanner(phase === 'break'
        ? '☕ 休息倒计时已在顶部保活，逛逛校园也能随时回来～'
        : '🍅 番茄计时已在屏幕顶部保活，逛校园或切页面也不会中断～');
      return;
    }

    if (phase === 'focus' && (keepTimerWarning || allowPersist) && activeGuardMode === 'strict') {
      finishPomodoroAsInterrupted('已离开自习空间，严格模式番茄已中断');
    } else if (phase === 'focus' && (keepTimerWarning || allowPersist)) {
      resetFocusRuntime();
    } else if (phase === 'break') {
      phase = 'idle';
      endsAt = 0;
    }
    active = false;
    floatingDetached = false;
    attachedClubInfo = null;
    attachedHomeInfo = null;
    clearAwayGraceTimer();
    releaseWakeLock();
    unbindAwayListeners();
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    if (overviewPollTimer) { clearInterval(overviewPollTimer); overviewPollTimer = null; }
    if (domStageHud) domStageHud.hidden = true;
    renderGlobalFloatingPill();
    syncBrowserTabTitle();
    if (phase === 'idle' && ambientTrackId !== 'off') {
      stopStudyAmbientSound();
      ambientTrackId = 'off';
    }
    const stage = getStage?.();
    if (stage?.setSelfStudyState) stage.setSelfStudyState(null);
  }

  // ---- 3D 舞台顶部浮条（我的小屋空闲时自动隐身，专注中清爽浮动） ----
  function renderStageHud() {
    ensureStageOverlays();
    if (!domStageHud) return;
    const hideInHomeIdle = Boolean(attachedHomeInfo) && phase === 'idle' && !cheerFeedbackText;
    if (!active || getStage?.()?.isEditMode?.() || hideInHomeIdle) {
      domStageHud.hidden = true;
      return;
    }
    domStageHud.hidden = false;
    domStageHud.textContent = '';
    lastHudTimerEl = null;

    const info = getRoomDisplayInfo();
    const bound = phase === 'focus' ? activeGoalSnapshot : getSelectedGoalObj();
    const row = el('div', 'st-hud-bar');

    // 左侧：房间名或当前绑定目标芯片
    const roomChip = el('div', 'st-hud-room');
    if (bound) {
      roomChip.appendChild(makeMiniSolarIcon(bound.iconId, bound.paletteId, 'xs'));
      roomChip.appendChild(el('span', 'st-hud-room-name', formatStudyGoalTitle(bound)));
    } else {
      roomChip.appendChild(el('span', 'st-hud-room-name', info.shortTitle));
    }
    if (info.code) {
      const codeBtn = el('button', 'st-hud-code', `码 ${info.code}`);
      codeBtn.type = 'button';
      codeBtn.title = '点击复制搭子小室邀请码';
      codeBtn.onclick = async () => {
        const ok = await copyTextToClipboard(info.code);
        if (ok) showBanner(`已复制搭子小室邀请码：${info.code}`);
      };
      roomChip.appendChild(codeBtn);
    }
    row.appendChild(roomChip);

    // 中央实时状态胶囊（点击即可展开/收起右侧目标与番茄面板）
    const timerChip = el('button', `st-hud-timer is-${phase}${paused ? ' is-paused' : ''}${awayConfirmed ? ' is-away' : ''} is-clickable`);
    timerChip.type = 'button';
    timerChip.title = '点击展开或收起目标与番茄面板';
    timerChip.onclick = () => onToggleStudyPanel?.();
    const secVal = getRemainingSec();
    const iconTxt = phase === 'focus'
      ? (paused ? '⏸' : (awayConfirmed ? '⚠' : '🍅'))
      : (phase === 'break' ? '☕' : '🍅');
    timerChip.appendChild(el('span', 'st-hud-ico', iconTxt));
    const timeEl = el('span', 'st-hud-clock', formatStudyTimer(secVal));
    lastHudTimerEl = timeEl;
    timerChip.appendChild(timeEl);
    timerChip.appendChild(el('span', 'st-hud-prog', `${stats.todayCompleted}/${goal.targetCount}`));
    if (phase === 'focus') {
      if (paused) {
        timerChip.appendChild(el('span', 'st-hud-guard', '已暂停'));
      } else if (activeGuardMode === 'strict') {
        const guardTxt = awayConfirmed ? '切屏中' : (distractCount > 0 ? `走神${distractCount}次` : '严格守护');
        timerChip.appendChild(el('span', `st-hud-guard${distractCount > 0 || awayConfirmed ? ' is-warn' : ''}`, guardTxt));
      } else if (activeTimerMode === 'countup') {
        timerChip.appendChild(el('span', 'st-hud-guard', '正计时'));
      }
    }
    timerChip.appendChild(el('span', 'st-hud-chev', '▾'));
    row.appendChild(timerChip);

    // 快捷控制键
    const compactHud = isCompactStudyUI();
    const acts = el('div', 'st-hud-acts');
    if (phase === 'idle') {
      const btnStart = el('button', 'st-hud-btn primary', compactHud ? '专注' : '开始专注');
      btnStart.type = 'button';
      btnStart.onclick = () => startFocusTimer();
      acts.appendChild(btnStart);

      if (!attachedHomeInfo) {
        const btnSit = el('button', 'st-hud-btn', compactHud ? '入座' : '找空位坐');
        btnSit.type = 'button';
        btnSit.onclick = () => {
          const seat = getStage?.()?.sitOnStudySeat?.('');
          if (seat?.seatId) {
            currentSeatId = seat.seatId;
            syncStudyStateToStageAndWs();
            showBanner(`已落座 ${seat.label}`);
          }
        };
        acts.appendChild(btnSit);
      }
    } else if (phase === 'focus') {
      if (activeGuardMode === 'standard') {
        const btnPause = el('button', 'st-hud-btn', paused ? '继续' : '暂停');
        btnPause.type = 'button';
        btnPause.onclick = () => togglePauseFocus();
        acts.appendChild(btnPause);
      }
      const elapsedSec = getElapsedFocusSec();
      if (activeTimerMode === 'countup' && elapsedSec >= 600) {
        const btnDone = el('button', 'st-hud-btn primary', '结算');
        btnDone.type = 'button';
        btnDone.onclick = () => completeFocusSession();
        acts.appendChild(btnDone);
      } else {
        const isConfirm = Date.now() < abandonConfirmUntil;
        const btnStop = el('button', `st-hud-btn${isConfirm ? ' danger' : ''}`, isConfirm ? '确认结束' : '结束');
        btnStop.type = 'button';
        btnStop.onclick = () => {
          if (Date.now() < abandonConfirmUntil) {
            finishPomodoroAsInterrupted(
              activeGuardMode === 'strict' ? '已提前放弃，严格模式记为中断' : '已取消本次专注',
              { recordInterrupt: activeGuardMode === 'strict' }
            );
          } else {
            abandonConfirmUntil = Date.now() + 4000;
            renderStageHud();
            renderPanel();
            setTimeout(() => { if (active) { renderStageHud(); renderPanel(); } }, 4100);
          }
        };
        acts.appendChild(btnStop);
      }
    } else if (phase === 'break') {
      const btnSkip = el('button', 'st-hud-btn', '结束休息');
      btnSkip.type = 'button';
      btnSkip.onclick = () => stopBreakTimer();
      acts.appendChild(btnSkip);
    }
    row.appendChild(acts);
    domStageHud.appendChild(row);

    // 4 套氛围风格速切（仅全校自习室显示）
    if (!attachedClubInfo && !attachedHomeInfo) {
      const curStyleId = getActiveStudyStyleId(info);
      const styleRow = el('div', 'st-hud-styles');
      styleRow.appendChild(el('span', 'st-hud-style-lbl', '氛围'));
      for (const st of STUDY_ROOM_STYLES) {
        const sb = el('button', `st-hud-style-btn${st.id === curStyleId ? ' active' : ''}`);
        sb.type = 'button';
        sb.title = st.desc;
        const dot = el('span', 'st-hud-style-dot');
        dot.style.background = `linear-gradient(135deg, ${st.swatch[0]}, ${st.swatch[1]})`;
        sb.append(dot, document.createTextNode(st.name));
        sb.onclick = () => { if (st.id !== curStyleId) applyStudyRoomStyle(st.id); };
        styleRow.appendChild(sb);
      }
      domStageHud.appendChild(styleRow);
    }

    if (cheerFeedbackText) {
      domStageHud.appendChild(el('div', 'st-hud-cheer-toast', cheerFeedbackText));
    }
  }

  // ---- 番茄专注主标签页（目标绑定 + 顺手/严格双模式 + 倒计时/正计时 + 非阻塞收获卡 + 今日时间轴） ----
  function renderTimerTab(body) {
    const bound = phase === 'focus' ? activeGoalSnapshot : getSelectedGoalObj();
    const accentHex = bound
      ? (CLUB_BADGE_PALETTE_MAP.get(bound.paletteId)?.bg || '#E89166')
      : '#E89166';

    // -1) 5 分钟破冰转化卡（温和引导顺势延续成完整 25 分钟番茄）
    if (icebreakerReady && phase === 'idle') {
      const ibCard = el('div', 'st2-icebreaker-card');
      ibCard.append(
        el('div', 'st2-harvest-title', '⚡ 5 分钟破冰达成！手感已经热起来啦'),
        el('div', 'st2-harvest-sub', '前 5 分钟已计入，顺势再续 20 分钟就能直接拿下一整颗完整番茄！'),
      );
      const ibActs = el('div', 'st2-harvest-acts');
      const btnCont = el('button', 'st2-btn primary', '▶ 顺势续满 25 分钟');
      btnCont.type = 'button';
      btnCont.onclick = () => extendIcebreakerToFullTomato();
      const btnKeep = el('button', 'st2-btn secondary', '先收下 5 分钟 (+4✦)');
      btnKeep.type = 'button';
      btnKeep.onclick = () => finishIcebreakerAsWarmup();
      ibActs.append(btnCont, btnKeep);
      ibCard.appendChild(ibActs);
      body.appendChild(ibCard);
    }

    // 0) 收获结算卡（刚完成一颗番茄后在顶部温和展开，不阻塞操作）
    if (lastHarvest && phase === 'idle') {
      const hv = lastHarvest;
      const hCard = el('div', 'st2-harvest-card');
      const hTop = el('div', 'st2-harvest-top');
      const hTitleWrap = el('div', 'st2-harvest-head');
      const starBadge = hv.starsEarned > 0 ? ` · +${hv.starsEarned}✦` : '';
      hTitleWrap.append(
        el('div', 'st2-harvest-title', hv.timerMode === 'icebreaker'
          ? `破冰完成 +5 分钟${starBadge}`
          : `收获 +${hv.durationMin} 分钟 · +${hv.pomosEarned} 颗番茄${starBadge}`),
        el('div', 'st2-harvest-sub', hv.guardMode === 'strict' && hv.distractCount === 0
          ? '严格模式 0 走神 · 已获金番茄荣誉'
          : '已自动记入今日专注、热力图与 3D 小屋星光罐'),
      );
      const btnCloseHv = el('button', 'st2-icon-btn', '×');
      btnCloseHv.type = 'button';
      btnCloseHv.onclick = () => { lastHarvest = null; renderPanel(); };
      hTop.append(hTitleWrap, btnCloseHv);
      hCard.appendChild(hTop);

      // 关联目标进度推进条 + 已打满一键收官按钮
      if (hv.goalProgress) {
        const gp = hv.goalProgress;
        const gpBox = el('div', 'st2-harvest-goal');
        gpBox.appendChild(makeMiniSolarIcon(gp.iconId, gp.paletteId, 'sm'));
        const gpTxt = el('div', 'st2-harvest-goal-txt');
        gpTxt.append(
          el('div', 'st2-harvest-goal-name', formatStudyGoalTitle(gp)),
          el('div', 'st2-harvest-goal-prog', gp.kind === 'habit'
            ? `今日习惯进度 ${gp.prevCount} → ${gp.nextCount}/${gp.targetCount} 颗`
            : `目标进度 ${gp.prevCount} → ${gp.nextCount}/${gp.targetCount} 颗番茄`),
        );
        gpBox.appendChild(gpTxt);
        if (gp.kind === 'task' && gp.nextCount >= gp.targetCount && gp.status !== 'completed') {
          const taskObj = tasks.find((x) => Number(x.id) === Number(gp.id));
          if (taskObj && taskObj.status === 'active') {
            const btnCompleteGoal = el('button', 'st2-btn-sm gold', '标记达成');
            btnCompleteGoal.type = 'button';
            btnCompleteGoal.onclick = () => toggleGoalItem(taskObj);
            gpBox.appendChild(btnCompleteGoal);
          }
        }
        hCard.appendChild(gpBox);
      }

      // 选填轻复盘（一秒点选状态 + 复盘标签，不点也没关系）
      const refBox = el('div', 'st2-harvest-reflect');
      const gRow = el('div', 'st2-chip-row');
      for (const [gid, lbl] of [['A', 'A·状态拉满'], ['B', 'B·稳步推进'], ['C', 'C·稳稳过关']]) {
        const locked = gid === 'A' && hv.guardMode === 'strict' && hv.distractCount > 0;
        const b = el('button', `st2-chip sm${hv.grade === gid ? ' active' : ''}`, locked ? 'A·切屏锁定' : lbl);
        b.type = 'button';
        b.disabled = locked;
        b.onclick = () => updateHarvestReflection({ grade: gid });
        gRow.appendChild(b);
      }
      const tRow = el('div', 'st2-chip-row');
      for (const rt of STUDY_REFLECT_TAGS) {
        const b = el('button', `st2-chip xs${hv.reflectTag === rt.id ? ' active' : ''}`, rt.label);
        b.type = 'button';
        b.onclick = () => updateHarvestReflection({ reflectTag: rt.id });
        tRow.appendChild(b);
      }
      refBox.append(gRow, tRow);
      hCard.appendChild(refBox);

      const hActs = el('div', 'st2-harvest-acts');
      const btnBrk = el('button', 'st2-btn secondary', `☕ 休息 ${goal.breakMin || 5} 分`);
      btnBrk.type = 'button';
      btnBrk.onclick = () => startBreakTimer();
      const btnShare = el('button', 'st2-btn ghost', '📤 努力卡');
      btnShare.type = 'button';
      btnShare.title = '生成今日努力海报卡（自动隐藏私人目标名）';
      btnShare.onclick = () => openEffortCard();
      const btnAgain = el('button', 'st2-btn primary', '▶ 再来一颗');
      btnAgain.type = 'button';
      btnAgain.onclick = () => startFocusTimer();
      hActs.append(btnBrk, btnShare, btnAgain);
      hCard.appendChild(hActs);
      body.appendChild(hCard);
    }

    // 1) 当前绑定目标条（点击可切换要推进的目标或切回自由专注）
    const bindCard = el('div', 'st2-bind-card');
    bindCard.style.setProperty('--g-accent', accentHex);
    const bindTop = el('div', 'st2-bind-top');
    bindTop.appendChild(makeMiniSolarIcon(bound?.iconId || 'tomato_focus', bound?.paletteId || 'tomato_red', 'sm'));
    const bindInfo = el('div', 'st2-bind-info');
    if (bound) {
      const done = bound.kind === 'habit' ? (bound.todayCount || 0) : (bound.donePomos || 0);
      const tgt = Math.max(1, bound.targetPomos || 4);
      bindInfo.append(
        el('div', 'st2-bind-lbl', phase === 'focus' ? '正在推进目标' : '当前绑定目标'),
        el('div', 'st2-bind-name', formatStudyGoalTitle(bound)),
        el('div', 'st2-bind-sub', bound.kind === 'habit'
          ? `循环习惯 · 今日 ${done}/${tgt} 颗 · 连胜 ${bound.streak || 0} 天`
          : `阶段进度 ${done}/${tgt} 颗 · ${bound.focusMin || 25}分/颗`),
      );
    } else {
      bindInfo.append(
        el('div', 'st2-bind-lbl', phase === 'focus' ? '当前专注' : '专注绑定'),
        el('div', 'st2-bind-name', '自由深度专注'),
        el('div', 'st2-bind-sub', '点击右侧可绑定具体目标或循环习惯'),
      );
    }
    bindTop.appendChild(bindInfo);
    if (phase === 'idle') {
      const btnPick = el('button', 'st2-link-btn', showGoalPickerInTimer ? '收起' : '切换目标');
      btnPick.type = 'button';
      btnPick.onclick = () => { showGoalPickerInTimer = !showGoalPickerInTimer; renderPanel(); };
      bindTop.appendChild(btnPick);
    }
    bindCard.appendChild(bindTop);

    // 快捷绑定选择器（展开态）
    if (showGoalPickerInTimer && phase === 'idle') {
      const pickList = el('div', 'st2-bind-picker');
      const addPickOpt = (g, label, sub) => {
        const id = g ? Number(g.id) : 0;
        const b = el('button', `st2-bind-opt${Number(selectedGoalId) === id ? ' active' : ''}`);
        b.type = 'button';
        b.append(
          makeMiniSolarIcon(g?.iconId || 'tomato_focus', g?.paletteId || 'tomato_red', 'xs'),
          (() => {
            const tx = el('div', 'st2-bind-opt-txt');
            tx.append(el('div', 'st2-bind-opt-name', label), el('div', 'st2-bind-opt-sub', sub));
            return tx;
          })(),
        );
        b.onclick = () => {
          setSelectedGoalId(id);
          if (g?.focusMin && STUDY_FOCUS_DURATIONS.some((d) => d.min === Number(g.focusMin))) {
            goal = { ...goal, focusMin: Number(g.focusMin) };
          }
          showGoalPickerInTimer = false;
          renderPanel();
          renderStageHud();
        };
        pickList.appendChild(b);
      };
      addPickOpt(null, '自由深度专注', '不绑定特定清单，纯记专注时间');
      for (const t of tasks.filter((x) => x.status === 'active')) {
        addPickOpt(t, formatStudyGoalTitle(t), `目标 ${t.donePomos || 0}/${t.targetPomos} 颗 · ${t.focusMin}分`);
      }
      for (const h of habits) {
        addPickOpt(h, formatStudyGoalTitle(h), `习惯 · 今日 ${h.todayCount || 0}/${h.targetPomos} 颗 · 连胜 ${h.streak || 0}天`);
      }
      bindCard.appendChild(pickList);
    }
    body.appendChild(bindCard);

    // 2) 主番茄时钟卡（柔和莫兰迪环 + 倒计时/正计时 + 预计结束时间 + 顺手/严格切换）
    const clockCard = el('div', 'st-card st-clock-card st2-clock-card');
    clockCard.style.setProperty('--ring-accent', accentHex);

    // 顶行模式切换胶囊（空闲时自由切：倒计时/正计时 + 声音开关）
    const topStrip = el('div', 'st2-clock-toolbar');
    const modeSeg = el('div', 'st2-mini-seg');
    for (const [tm, lbl] of [['countdown', '倒计时'], ['countup', '正计时']]) {
      const isOn = (phase === 'focus' ? activeTimerMode : timerMode) === tm;
      const b = el('button', `st2-mini-seg-btn${isOn ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.disabled = phase !== 'idle';
      b.onclick = () => {
        timerMode = tm;
        writeLocalPref('hibuaa_study_tmode_v2', tm);
        renderPanel();
      };
      modeSeg.appendChild(b);
    }
    const compactUI = isCompactStudyUI();
    const topRightBtns = el('div', 'st2-clock-top-acts');
    if (!compactUI && typeof Notification !== 'undefined') {
      const notifyGranted = Notification.permission === 'granted' && desktopNotifyEnabled;
      const btnNotify = el('button', `st2-sound-btn${notifyGranted ? ' is-on' : ''}`, notifyGranted ? '🖥 桌面提醒' : '🖥 提醒关');
      btnNotify.type = 'button';
      btnNotify.title = '切去写代码/看文献时，番茄结束弹出浏览器桌面通知';
      btnNotify.onclick = () => toggleDesktopNotification();
      topRightBtns.appendChild(btnNotify);
    }

    const btnSound = el('button', `st2-sound-btn${soundEnabled ? ' is-on' : ''}`, soundEnabled ? '🔔 提示音' : '🔕 静音');
    btnSound.type = 'button';
    btnSound.title = '切换完成风铃提示音';
    btnSound.onclick = () => {
      soundEnabled = !soundEnabled;
      writeLocalPref('hibuaa_study_sound_v2', soundEnabled ? '1' : '0');
      if (soundEnabled) playStudyChime('check');
      renderPanel();
    };
    topRightBtns.appendChild(btnSound);
    topStrip.append(modeSeg, topRightBtns);
    clockCard.appendChild(topStrip);

    // 中心进度圆环
    const secVal = getRemainingSec();
    let pct = 0;
    if (phase === 'focus' && activeTimerMode === 'countup') {
      pct = Math.max(2, ((secVal % 1500) / 1500) * 100);
    } else if (phase !== 'idle') {
      const totalSec = Math.max(60, (phase === 'focus' ? activeDurMin : (goal.breakMin || 5)) * 60);
      pct = Math.max(0, Math.min(100, ((totalSec - secVal) / totalSec) * 100));
    }

    const ring = el('div', `st-ring st2-ring is-${phase}${paused ? ' is-paused' : ''}${awayConfirmed ? ' is-away' : ''}`);
    ring.style.setProperty('--st-pct', `${pct.toFixed(1)}%`);
    lastPanelRingEl = ring;

    const ringInner = el('div', 'st-ring-inner');
    const stateLabel = phase === 'focus'
      ? (paused ? '⏸ 已暂停' : (awayConfirmed ? '⚠ 切屏中' : (activeTimerMode === 'countup' ? '正向专注中' : '专注推进中')))
      : (phase === 'break' ? '☕ 轻休片刻' : (timerMode === 'countup' ? '正向计时就绪' : '准备开启番茄'));
    ringInner.appendChild(el('div', 'st-ring-state', stateLabel));

    const displaySec = phase === 'idle' && timerMode === 'countup' ? 0 : secVal;
    const bigClock = el('div', 'st-ring-time', formatStudyTimer(displaySec));
    lastPanelTimerEl = bigClock;
    ringInner.appendChild(bigClock);

    let etaTxt = `今日已获 ${stats.todayCompleted}/${goal.targetCount} 颗`;
    if (phase === 'focus' && activeTimerMode === 'countdown' && !paused) {
      etaTxt = `预计 ${formatEtaTime(secVal)} 完成`;
    } else if (phase === 'focus' && activeTimerMode === 'countup') {
      etaTxt = secVal < 600
        ? `再坚持 ${Math.max(1, Math.ceil((600 - secVal) / 60))} 分计入 1 颗`
        : `已满 ${Math.max(1, Math.min(4, Math.floor(secVal / 1500) || 1))} 颗 · 可随时结算`;
    } else if (phase === 'break') {
      etaTxt = `预计 ${formatEtaTime(secVal)} 结束休息`;
    }
    const etaEl = el('div', 'st-ring-goal', etaTxt);
    lastPanelEtaEl = etaEl;
    ringInner.appendChild(etaEl);
    ring.appendChild(ringInner);
    clockCard.appendChild(ring);

    // 时长快捷胶囊（仅空闲 & 倒计时可见）
    if (phase === 'idle' && timerMode === 'countdown') {
      const durRow = el('div', 'st2-dur-strip');
      for (const d of STUDY_FOCUS_DURATIONS) {
        const curMin = bound?.focusMin || goal.focusMin || 25;
        const b = el('button', `st2-chip sm${curMin === d.min ? ' active' : ''}`, d.label);
        b.type = 'button';
        b.title = d.hint;
        b.onclick = () => {
          if (bound) bound.focusMin = d.min;
          saveGoalPatch({ focusMin: d.min });
        };
        durRow.appendChild(b);
      }
      clockCard.appendChild(durRow);
    }

    // 主操作按钮组
    const btnRow = el('div', 'st-clock-btns');
    if (phase === 'idle') {
      const startLabel = timerMode === 'countup'
        ? '▶ 开始正向专注'
        : `▶ 开始 ${bound?.focusMin || goal.focusMin || 25} 分钟番茄`;
      const btnStart = el('button', 'st2-btn primary lg', startLabel);
      btnStart.type = 'button';
      btnStart.onclick = () => startFocusTimer();
      btnRow.appendChild(btnStart);

      const btnIce = el('button', 'st2-btn ice-btn', '⚡ 5分破冰');
      btnIce.type = 'button';
      btnIce.title = '拖延不想开局？先轻松坐 5 分钟试试，进入状态可一键续成完整 25 分钟番茄';
      btnIce.onclick = () => startIcebreakerTimer();
      btnRow.appendChild(btnIce);
    } else if (phase === 'focus') {
      if (activeGuardMode === 'standard') {
        const btnPause = el('button', 'st2-btn secondary', paused ? '▶ 继续' : '⏸ 暂停');
        btnPause.type = 'button';
        btnPause.onclick = () => togglePauseFocus();
        btnRow.appendChild(btnPause);
      }
      const elapsedSec = getElapsedFocusSec();
      const canFinishEarly = activeGuardMode === 'standard' && elapsedSec >= 600;
      if (activeTimerMode === 'countup' || canFinishEarly) {
        const ready = elapsedSec >= 600;
        const btnFinish = el('button', `st2-btn primary${ready ? '' : ' is-soft'}`, ready ? '✓ 完成并计入' : '满 10 分可计入');
        btnFinish.type = 'button';
        btnFinish.disabled = !ready;
        btnFinish.onclick = () => completeFocusSession();
        btnRow.appendChild(btnFinish);
      }
      const isConfirm = Date.now() < abandonConfirmUntil;
      const btnStop = el('button', `st2-btn ${isConfirm ? 'danger' : 'ghost'}`, isConfirm
        ? (activeGuardMode === 'strict' ? '确认放弃' : '确认取消')
        : (activeGuardMode === 'strict' ? '放弃' : '取消'));
      btnStop.type = 'button';
      btnStop.onclick = () => {
        if (Date.now() < abandonConfirmUntil) {
          finishPomodoroAsInterrupted(
            activeGuardMode === 'strict' ? '已提前放弃，严格模式记为中断' : '已取消本次专注',
            { recordInterrupt: activeGuardMode === 'strict' }
          );
        } else {
          abandonConfirmUntil = Date.now() + 4000;
          renderStageHud();
          renderPanel();
        }
      };
      btnRow.appendChild(btnStop);
    } else {
      const btnNext = el('button', 'st2-btn primary lg', '▶ 跳过休息 · 开启下一颗');
      btnNext.type = 'button';
      btnNext.onclick = () => { stopBreakTimer(); startFocusTimer(); };
      btnRow.appendChild(btnNext);
    }
    clockCard.appendChild(btnRow);

    // 顺手专注 vs 严格防切屏 双模式开关条（温和不吓人）
    const guardRow = el('div', `st2-guard-bar${(phase === 'focus' ? activeGuardMode : guardMode) === 'strict' ? ' is-strict' : ''}`);
    const gLeft = el('div', 'st2-guard-info');
    const isStrict = (phase === 'focus' ? activeGuardMode : guardMode) === 'strict';
    gLeft.append(
      el('div', 'st2-guard-title', isStrict
        ? (compactUI ? '🛡 严格防切屏' : '🛡 严格防切屏（纸质书 / 刷卷专用）')
        : (compactUI ? '🌿 顺手模式' : '🌿 顺手模式（电脑写代码 / 查文献推荐）')),
      el('div', 'st2-guard-desc', isStrict
        ? (phase === 'focus' && distractCount > 0
          ? `已切屏 ${distractCount} 次 (${distractSec}秒)，再切将中断`
          : `切屏超 ${STUDY_AWAY_GRACE_SEC}s 记走神，0 走神必得金番茄`)
        : (compactUI ? '支持暂停与悬浮保活' : '支持暂停、逛校园顶部悬浮保活，标签栏实时同步倒计时')),
    );
    const btnGuardToggle = el('button', `st2-toggle-pill${isStrict ? ' is-on' : ''}`, isStrict ? '切回顺手' : '开启严格');
    btnGuardToggle.type = 'button';
    btnGuardToggle.disabled = phase === 'focus';
    btnGuardToggle.onclick = () => {
      guardMode = guardMode === 'strict' ? 'standard' : 'strict';
      writeLocalPref('hibuaa_study_guard_v2', guardMode);
      renderPanel();
    };
    guardRow.append(gLeft, btnGuardToggle);
    clockCard.appendChild(guardRow);

    // 移动端默认折叠次级偏好（白噪音 / 状态气泡 / 短休时长 / 匹配标签），避免一屏堆满 20+ 按键
    const showExtrasNow = !compactUI || showTimerExtras;
    if (compactUI) {
      const activeAmb = STUDY_AMBIENT_TRACKS.find((t) => t.id === ambientTrackId);
      const ambSummary = activeAmb && activeAmb.id !== 'off' ? `${activeAmb.ico}${activeAmb.label}` : '静音';
      const moreToggle = el('button', `st2-more-toggle${showTimerExtras ? ' is-open' : ''}`);
      moreToggle.type = 'button';
      moreToggle.append(
        el('span', 'st2-more-toggle-txt', `⚙ 白噪音:${ambSummary} · 短休${goal.breakMin || 5}分${!attachedHomeInfo ? ` · 标签(${myTags.length})` : ''}`),
        el('span', 'st2-more-toggle-chev', showTimerExtras ? '收起 ▴' : '更多 ▾'),
      );
      moreToggle.onclick = () => {
        showTimerExtras = !showTimerExtras;
        renderPanel();
      };
      clockCard.appendChild(moreToggle);
    }

    if (showExtrasNow) {
      // 2.5) 零流量原生轻白噪音条（窗外细雨 / 静谧书馆 / 绿园晚风）
      const ambBox = el('div', 'st2-amb-bar');
      const ambTop = el('div', 'st2-amb-head');
      ambTop.appendChild(el('span', 'st2-amb-lbl', '🎧 伴学轻白噪音'));
      if (ambientTrackId !== 'off') {
        const volSlider = el('input', 'st2-amb-vol');
        volSlider.type = 'range';
        volSlider.min = '0.1';
        volSlider.max = '1';
        volSlider.step = '0.05';
        volSlider.value = String(ambientVolume);
        volSlider.title = '调节白噪音音量';
        volSlider.oninput = () => switchAmbientTrack(ambientTrackId, Number(volSlider.value));
        ambTop.appendChild(volSlider);
      }
      const ambRow = el('div', 'st2-amb-pills');
      for (const tr of STUDY_AMBIENT_TRACKS) {
        const b = el('button', `st2-chip xs${ambientTrackId === tr.id ? ' active' : ''}`, `${tr.ico} ${tr.label}`);
        b.type = 'button';
        b.title = tr.desc;
        b.onclick = () => switchAmbientTrack(tr.id);
        ambRow.appendChild(b);
      }
      ambBox.append(ambTop, ambRow);
      clockCard.appendChild(ambBox);

      // 2.6) 休息或空闲时段的「安全预设破冰气泡」（零自由文本，自然招同频搭子）
      if (phase === 'break' || !attachedHomeInfo) {
        const bbBox = el('div', 'st2-bubble-bar');
        bbBox.appendChild(el('div', 'st2-amb-lbl', phase === 'break' ? '💬 休息中 · 亮个预设状态找下颗搭子' : '💬 亮个安全状态气泡（搭子列表可见）'));
        const bbRow = el('div', 'st2-chip-row');
        for (const bb of STUDY_BREAK_BUBBLES) {
          const b = el('button', `st2-chip xs${myBubbleId === bb.id ? ' active' : ''}`, `${bb.ico} ${bb.label}`);
          b.type = 'button';
          b.onclick = () => setMyBreakBubble(bb.id);
          bbRow.appendChild(b);
        }
        bbBox.appendChild(bbRow);
        clockCard.appendChild(bbBox);
      }
    }

    body.appendChild(clockCard);

    // 3) 休息时长 + 自习身份标签（折叠精简版）
    if (showExtrasNow) {
      const prefCard = el('div', 'st2-section-card');
      const brkLine = el('div', 'st-cfg-row');
      brkLine.appendChild(el('span', 'st-cfg-lbl', '番茄短休时长'));
      const brkPills = el('div', 'st-pill-row');
      for (const bd of STUDY_BREAK_DURATIONS) {
        const b = el('button', `st2-chip sm${goal.breakMin === bd.min ? ' active' : ''}`, bd.label);
        b.type = 'button';
        b.disabled = phase === 'focus';
        b.onclick = () => saveGoalPatch({ breakMin: bd.min });
        brkPills.appendChild(b);
      }
      brkLine.appendChild(brkPills);
      prefCard.appendChild(brkLine);

      if (!attachedHomeInfo) {
        const tagHead = el('div', 'st-card-head');
        tagHead.style.marginTop = '4px';
        tagHead.appendChild(el('span', 'st-cfg-lbl', `搭子匹配标签 (${myTags.length}/${STUDY_TAG_MAX})`));
        const btnEdit = el('button', 'st2-link-btn', editingTagsInline ? '收起' : '编辑');
        btnEdit.type = 'button';
        btnEdit.onclick = () => { editingTagsInline = !editingTagsInline; renderPanel(); };
        tagHead.appendChild(btnEdit);
        prefCard.appendChild(tagHead);

        if (!editingTagsInline) {
          if (myTags.length) {
            const chipRow = el('div', 'pf-study-tags');
            myTags.forEach((tid, idx) => {
              const meta = getStudyTagMeta(tid);
              if (!meta) return;
              const chip = el('span', `pf-study-tag${idx === 0 ? ' is-primary' : ''}`, meta.label);
              chip.style.setProperty('--st-accent', meta.color);
              chipRow.appendChild(chip);
            });
            prefCard.appendChild(chipRow);
          } else {
            prefCard.appendChild(el('div', 'st-muted-sm', '可设置最多 3 个公开方向标签，方便同室找搭子'));
          }
        } else {
          const draft = [...myTags];
          const groupsBox = el('div', 'pf-study-groups');
          const syncBtns = [];
          for (const grp of STUDY_TAG_GROUPS) {
            const gEl = el('div', 'pf-study-group');
            gEl.appendChild(el('div', 'pf-study-group-lbl', grp.label));
            const pRow = el('div', 'pf-study-pills');
            for (const t of grp.tags) {
              const btn = el('button', 'pf-study-pick', t.label);
              btn.type = 'button';
              btn.style.setProperty('--st-accent', t.color);
              btn.onclick = () => {
                const idx = draft.indexOf(t.id);
                if (idx >= 0) draft.splice(idx, 1);
                else {
                  if (draft.length >= STUDY_TAG_MAX) {
                    showBanner(`最多选 ${STUDY_TAG_MAX} 个标签`);
                    return;
                  }
                  draft.push(t.id);
                }
                for (const item of syncBtns) {
                  const p = draft.indexOf(item.id);
                  item.btn.classList.toggle('is-on', p >= 0);
                  item.btn.classList.toggle('is-primary', p === 0);
                }
              };
              syncBtns.push({ id: t.id, btn });
              const p0 = draft.indexOf(t.id);
              btn.classList.toggle('is-on', p0 >= 0);
              btn.classList.toggle('is-primary', p0 === 0);
              pRow.appendChild(btn);
            }
            gEl.appendChild(pRow);
            groupsBox.appendChild(gEl);
          }
          const saveRow = el('div', 'st-tag-save-row');
          const btnSaveTags = el('button', 'st2-btn-sm primary', '保存标签');
          btnSaveTags.type = 'button';
          btnSaveTags.onclick = async () => {
            editingTagsInline = false;
            await saveMyTags(draft);
          };
          saveRow.appendChild(btnSaveTags);
          prefCard.append(groupsBox, saveRow);
        }
      }
      body.appendChild(prefCard);
    }

    // 4) 今日专注时间轴（直观看到每个时间块花在了哪个目标）
    const logCard = el('div', 'st2-section-card');
    const logHead = el('div', 'st2-sec-head');
    logHead.append(
      el('div', 'st2-sec-title', `今日专注时间轴 (${todayLog.length})`),
      el('span', 'st-muted-sm', `今日 ${formatDurationShort(stats.todayMinutes || 0)}`),
    );
    logCard.appendChild(logHead);
    if (!todayLog.length) {
      logCard.appendChild(el('div', 'st2-empty-inline', '今天还没有专注记录，挑一个目标开启今天的第一块时间吧～'));
    } else {
      const listEl = el('div', 'st2-timeline');
      for (const rec of todayLog.slice(0, 14)) {
        const gm = STUDY_GRADES[rec.grade] || (rec.status === 'interrupted' ? STUDY_GRADES.X : STUDY_GRADES.B);
        const startDt = new Date(Number(rec.startedAt || rec.endedAt || Date.now()));
        const endDt = new Date(Number(rec.endedAt || Date.now()));
        const fmtHm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const spanTxt = `${fmtHm(startDt)}–${fmtHm(endDt)}`;
        const gMeta = rec.goalPreset ? getGoalPresetMeta(rec.goalPreset, rec.goalPreset.startsWith('habit_') ? 'habit' : 'task') : null;
        const gTitle = (rec.goalTitle || rec.goalPreset)
          ? formatStudyGoalTitle({ kind: rec.goalPreset?.startsWith('habit_') ? 'habit' : 'task', presetId: rec.goalPreset, actionId: rec.goalAction, customTitle: rec.goalTitle })
          : '自由专注';
        const refMeta = rec.reflectTag ? STUDY_REFLECT_MAP.get(rec.reflectTag) : null;

        const item = el('div', `st2-tl-row${rec.status === 'interrupted' ? ' is-int' : ''}`);
        item.appendChild(makeMiniSolarIcon(gMeta?.iconId || 'tomato_focus', gMeta?.paletteId || 'tomato_red', 'xs'));
        const mid = el('div', 'st2-tl-mid');
        const titleRow = el('div', 'st2-tl-top');
        titleRow.append(
          el('span', 'st2-tl-name', gTitle),
          el('span', 'st2-tl-span', spanTxt),
        );
        const subRow = el('div', 'st2-tl-sub');
        const badge = el('span', 'st-log-grade', rec.status === 'interrupted' ? '中断' : `${rec.durationMin}分 · ${gm.short}`);
        badge.style.setProperty('--g-color', gm.color);
        badge.style.setProperty('--g-bg', gm.bg);
        badge.style.setProperty('--g-border', gm.border);
        subRow.appendChild(badge);
        if (refMeta) subRow.appendChild(el('span', 'st2-tl-ref', refMeta.label));
        if (rec.guardMode === 'strict' && rec.status === 'completed' && rec.distractCount === 0) {
          subRow.appendChild(el('span', 'st2-tl-gold', '金番茄'));
        }
        mid.append(titleRow, subRow);
        item.appendChild(mid);
        listEl.appendChild(item);
      }
      logCard.appendChild(listEl);
    }
    body.appendChild(logCard);
  }

  function renderBuddiesTab(body) {
    const filterCard = el('div', 'st2-section-card');
    const fHead = el('div', 'st2-sec-head');
    fHead.append(
      el('div', 'st2-sec-title', `在线学习搭子 (${totalStudyingOnline})`),
      (() => {
        const rb = el('button', 'st2-link-btn', '↻ 刷新');
        rb.type = 'button';
        rb.onclick = () => refreshOverview({ silent: false });
        return rb;
      })(),
    );
    filterCard.appendChild(fHead);

    const pills = el('div', 'st2-chip-row st2-chip-scroll');
    const addFilter = (val, lbl) => {
      const b = el('button', `st2-chip sm${buddyFilterTag === val ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.onclick = () => {
        buddyFilterTag = val;
        refreshOverview();
      };
      pills.appendChild(b);
    };
    addFilter('', '全部自习中');
    if (myTags.length) addFilter('__match__', '只看同目标');
    for (const tid of myTags) {
      const m = getStudyTagMeta(tid);
      if (m) addFilter(tid, m.label);
    }
    for (const commonId of ['kaoyan', 'cet', 'finals', 'coding']) {
      if (myTags.includes(commonId)) continue;
      const m = getStudyTagMeta(commonId);
      if (m) addFilter(commonId, m.label);
    }
    filterCard.appendChild(pills);
    body.appendChild(filterCard);

    let list = buddies.slice();
    if (buddyFilterTag === '__match__') {
      list = list.filter((b) => b.isSelf || (b.sharedTags && b.sharedTags.length > 0));
    }

    if (!list.length) {
      body.appendChild(el('div', 'st-empty-card', '当前筛选下暂无其他在线学习搭子，可切到「全部自习中」或邀请组员一起来学～'));
      return;
    }

    const wrap = el('div', 'st-buddy-list');
    const nowMs = Date.now();
    for (const b of list) {
      const card = el('div', `st-buddy-card${b.inSameRoom ? ' is-same' : ''}${b.isSelf ? ' is-self' : ''}`);
      const top = el('div', 'st-buddy-top');

      const avWrap = el('div', 'st-buddy-av');
      if (typeof renderPixelAvatarEl === 'function') {
        avWrap.appendChild(renderPixelAvatarEl({
          id: b.userId,
          pixelCodeSeed: b.pixelCodeSeed,
          skin: b.skin,
        }, 34));
      } else {
        avWrap.textContent = '学';
      }
      top.appendChild(avWrap);

      const info = el('div', 'st-buddy-info');
      const nameRow = el('div', 'st-buddy-namerow');
      const label = formatStudyBuddyLabel(b);
      nameRow.appendChild(el('span', 'st-buddy-name', label));
      if (b.isFriend && !b.isSelf) nameRow.appendChild(el('span', 'st-badge friend', '好友'));
      if (b.inSameRoom && !b.isSelf) nameRow.appendChild(el('span', 'st-badge same', '同室'));
      if (!b.isSelf && b.sharedTags && b.sharedTags.length) {
        nameRow.appendChild(el('span', 'st-badge match', '同目标'));
      }
      if (!b.isSelf && b.streakDays >= 2) {
        nameRow.appendChild(el('span', 'st2-streak-mini', `🔥${b.streakDays}天`));
      }
      info.appendChild(nameRow);

      const st = b.study;
      let stTxt = b.inHomeCabin ? '🏠 在个人小屋自习' : '自习准备中';
      let stCls = 'idle';
      if (st?.phase === 'focus' && st?.away) {
        stTxt = '⚠ 暂时离开';
        stCls = 'away';
      } else if (st?.phase === 'focus') {
        const rem = st.endsAt ? Math.max(0, Math.ceil((st.endsAt - nowMs) / 1000)) : 0;
        const loc = b.inHomeCabin ? ' · 小屋' : '';
        stTxt = rem > 0
          ? `🍅 专注中 ${formatStudyTimer(rem)}${loc} · ${st.done || 0}/${st.goal || 4}`
          : `🍅 正向专注中${loc} · ${st.done || 0}/${st.goal || 4}`;
        stCls = 'focus';
      } else if (st?.phase === 'break') {
        const rem = Math.max(0, Math.ceil(((st.endsAt || 0) - nowMs) / 1000));
        stTxt = `☕ 休息中 ${formatStudyTimer(rem)} · ${st.done || 0}/${st.goal || 4}`;
        stCls = 'break';
      } else if (st && st.done > 0) {
        stTxt = `今日已完成 ${st.done}/${st.goal || 4} 颗`;
      }
      info.appendChild(el('div', `st-buddy-state is-${stCls}`, stTxt));

      if (b.bubbleId) {
        const bbMeta = STUDY_BREAK_BUBBLE_MAP.get(b.bubbleId);
        if (bbMeta) {
          info.appendChild(el('div', 'st2-buddy-bubble', `${bbMeta.ico} ${bbMeta.label}`));
        }
      }

      if (b.tags && b.tags.length) {
        const tRow = el('div', 'st-buddy-tags');
        for (const tid of b.tags) {
          const m = getStudyTagMeta(tid);
          if (!m) continue;
          const isShared = !b.isSelf && b.sharedTags?.includes(tid);
          const sp = el('span', `st-mini-tag${isShared ? ' is-shared' : ''}`, m.label);
          sp.style.setProperty('--st-accent', m.color);
          tRow.appendChild(sp);
        }
        info.appendChild(tRow);
      }
      top.appendChild(info);
      card.appendChild(top);

      if (!b.isSelf) {
        const acts = el('div', 'st-buddy-acts');
        if (b.inSameRoom) {
          const btnSitNear = el('button', 'st-mini-btn primary', '坐 TA 旁边');
          btnSitNear.type = 'button';
          btnSitNear.onclick = () => {
            const seat = getStage?.()?.sitOnStudySeat?.('', { nearUserId: b.userId });
            if (seat?.seatId) {
              currentSeatId = seat.seatId;
              syncStudyStateToStageAndWs();
              showBanner(`已坐到搭子邻座（${seat.label}）`);
            }
          };
          acts.appendChild(btnSitNear);
        } else if (b.roomKey && !b.isPrivateRoom && !attachedClubInfo) {
          const btnJoinSame = el('button', 'st-mini-btn primary', '去同室并坐旁边');
          btnJoinSame.type = 'button';
          btnJoinSame.onclick = () => switchToRoom(b.roomKey, { sitNearUserId: b.userId });
          acts.appendChild(btnJoinSame);
        }

        const btnCheer = el('button', 'st-mini-btn', '👍 加油');
        btnCheer.type = 'button';
        btnCheer.title = '安静发送一个头顶加油气泡，不打断对方专注';
        btnCheer.onclick = async () => {
          btnCheer.disabled = true;
          await sendCheerToBuddy(b);
          setTimeout(() => { btnCheer.disabled = false; }, 1200);
        };
        acts.appendChild(btnCheer);

        if (!b.isFriend) {
          const isPending = b.friendStatus === 'pending_out';
          const btnAddF = el('button', `st-mini-btn${isPending ? ' is-muted' : ''}`, isPending ? '已申请' : '＋ 好友');
          btnAddF.type = 'button';
          btnAddF.disabled = isPending;
          btnAddF.title = isPending ? '已发送好友申请，等待对方通过' : '直接加这位自习搭子为好友';
          btnAddF.onclick = async () => {
            btnAddF.disabled = true;
            const ok = await sendFriendRequestToBuddy(b);
            if (!ok) btnAddF.disabled = false;
          };
          acts.appendChild(btnAddF);
        }

        if (typeof openUserProfile === 'function') {
          const btnPf = el('button', 'st-mini-btn ghost', '主页');
          btnPf.type = 'button';
          btnPf.onclick = () => openUserProfile(b.userId);
          acts.appendChild(btnPf);
        }
        card.appendChild(acts);
      }
      wrap.appendChild(card);
    }
    body.appendChild(wrap);
  }

  function renderRoomsTab(body) {
    if (!attachedClubInfo && !attachedHomeInfo) {
      const styleCard = el('div', 'st2-section-card');
      styleCard.appendChild(el('div', 'st2-sec-title', '自习室氛围风格'));
      const curStyleId = getActiveStudyStyleId();
      const sGrid = el('div', 'st-style-grid');
      for (const st of STUDY_ROOM_STYLES) {
        const btn = el('button', `st-style-card${st.id === curStyleId ? ' active' : ''}`);
        btn.type = 'button';
        const sw = el('span', 'st-style-sw');
        sw.style.background = `linear-gradient(135deg, ${st.swatch[0]}, ${st.swatch[1]})`;
        const txt = el('div', 'st-style-txt');
        txt.append(el('div', 'st-style-name', st.name), el('div', 'st-style-badge', st.badge));
        btn.append(sw, txt);
        btn.title = st.desc;
        btn.onclick = () => { if (st.id !== curStyleId) applyStudyRoomStyle(st.id); };
        sGrid.appendChild(btn);
      }
      styleCard.appendChild(sGrid);
      body.appendChild(styleCard);
    }

    const pubCard = el('div', 'st2-section-card');
    pubCard.appendChild(el('div', 'st2-sec-title', '公共小自习室（每室 12 座）'));
    const themes = publicThemes.length
      ? publicThemes
      : STUDY_PUBLIC_THEMES.map((t) => ({
        themeId: t.id,
        name: t.name,
        capacity: t.capacity,
        totalOnline: 0,
        recommendedRoomKey: `study:pub:${t.id}:1`,
        rooms: [{ roomKey: `study:pub:${t.id}:1`, themeId: t.id, roomIndex: 1, onlineCount: 0, capacity: 12 }],
      }));

    for (const grp of themes) {
      const meta = STUDY_PUBLIC_THEMES.find((t) => t.id === grp.themeId);
      const block = el('div', 'st-theme-block');
      const head = el('div', 'st-theme-head');
      head.append(el('span', 'st-theme-name', grp.name), el('span', 'st-theme-desc', meta?.desc || ''));
      block.appendChild(head);
      const roomRow = el('div', 'st-room-pills');
      for (const r of grp.rooms) {
        const isHere = r.roomKey === currentRoomKey;
        const isFull = r.onlineCount >= r.capacity && !isHere;
        const btn = el('button', `st-room-pill${isHere ? ' active' : ''}${isFull ? ' is-full' : ''}`);
        btn.type = 'button';
        btn.disabled = isFull;
        btn.append(
          el('span', 'st-room-pill-n', `${r.roomIndex}号室`),
          el('span', 'st-room-pill-c', `${r.onlineCount}/${r.capacity}`),
        );
        btn.onclick = () => { if (!isHere) switchToRoom(r.roomKey); };
        roomRow.appendChild(btn);
      }
      block.appendChild(roomRow);
      pubCard.appendChild(block);
    }
    body.appendChild(pubCard);

    const privCard = el('div', 'st2-section-card');
    privCard.appendChild(el('div', 'st2-sec-title', '私密搭子小室（2~4 人）'));

    const joinRow = el('div', 'st-join-row');
    const codeInp = el('input', 'st-code-inp');
    codeInp.type = 'text';
    codeInp.maxLength = 8;
    codeInp.placeholder = '输入 6 位邀请码加入…';
    stopKeyLeak(codeInp);
    const btnJoin = el('button', 'st-mini-btn primary', '凭码加入');
    btnJoin.type = 'button';
    btnJoin.onclick = async () => {
      if (isGuest?.()) {
        requireAuth?.('登录后即可加入搭子私密小室');
        return;
      }
      const code = codeInp.value.trim().toUpperCase();
      if (!code) return showBanner('请先输入邀请码');
      btnJoin.disabled = true;
      try {
        const r = await api('/api/study/private-rooms/join', { code });
        if (r?.room) {
          codeInp.value = '';
          showBanner(`已加入「${r.room.title}」小室！`);
          await switchToRoom(r.room.roomKey, { privateRoomObj: r.room });
        }
      } catch (e) {
        showBanner(e.message || '加入小室失败');
      } finally {
        btnJoin.disabled = false;
      }
    };
    joinRow.append(codeInp, btnJoin);
    privCard.appendChild(joinRow);

    const createBox = el('div', 'st-create-box');
    const selPreset = el('select', 'st-select');
    for (const p of STUDY_PRIVATE_PRESETS) {
      const o = el('option', null, p.title);
      o.value = p.id;
      selPreset.appendChild(o);
    }
    const selCap = el('select', 'st-select cap');
    for (const n of [4, 3, 2]) {
      const o = el('option', null, `${n} 人小桌`);
      o.value = String(n);
      selCap.appendChild(o);
    }
    const btnCreate = el('button', 'st-mini-btn primary', '＋ 建小室');
    btnCreate.type = 'button';
    btnCreate.onclick = async () => {
      if (isGuest?.()) {
        requireAuth?.('登录后即可创建 2~4 人私密搭子小室');
        return;
      }
      btnCreate.disabled = true;
      try {
        const r = await api('/api/study/private-rooms', {
          presetId: selPreset.value,
          maxSeats: Number(selCap.value) || 4,
          tags: myTags,
        });
        if (r?.room) {
          showBanner(`已创建「${r.room.title}」，邀请码 ${r.room.code}`);
          await switchToRoom(r.room.roomKey, { privateRoomObj: r.room });
        }
      } catch (e) {
        showBanner(e.message || '创建失败');
      } finally {
        btnCreate.disabled = false;
      }
    };
    createBox.append(selPreset, selCap, btnCreate);
    privCard.appendChild(createBox);

    if (myPrivateRooms.length) {
      const myList = el('div', 'st-priv-list');
      const myUid = Number(getMe?.()?.id || 0);
      for (const r of myPrivateRooms) {
        const isHere = r.roomKey === currentRoomKey;
        const row = el('div', `st-priv-row${isHere ? ' active' : ''}`);
        const meta = el('div', 'st-priv-meta');
        meta.append(
          el('div', 'st-priv-title', `${r.title} · 码 ${r.code}`),
          el('div', 'st-priv-sub', `在线 ${r.onlineCount}/${r.maxSeats} · 已加入 ${r.memberCount} 人`),
        );
        const acts = el('div', 'st-priv-acts');
        const btnCopy = el('button', 'st-mini-btn ghost', '复制码');
        btnCopy.type = 'button';
        btnCopy.onclick = async () => {
          const ok = await copyTextToClipboard(r.code);
          if (ok) showBanner(`已复制邀请码：${r.code}`);
        };
        acts.appendChild(btnCopy);
        if (!isHere) {
          const btnEnter = el('button', 'st-mini-btn primary', '进入');
          btnEnter.type = 'button';
          btnEnter.onclick = () => switchToRoom(r.roomKey, { privateRoomObj: r });
          acts.appendChild(btnEnter);
        } else {
          acts.appendChild(el('span', 'st-badge same', '当前'));
        }
        if (myUid > 0 && Number(r.ownerUserId) === myUid) {
          const btnClose = el('button', 'st-mini-btn danger', '关室');
          btnClose.type = 'button';
          btnClose.onclick = async () => {
            try {
              await api(`/api/study/private-rooms/${r.id}/close`, {});
              showBanner('已关闭该私密搭子小室');
              if (isHere) await switchToRoom('study:pub:general:1');
              else await refreshOverview();
            } catch (e) {
              showBanner(e.message || '关闭失败');
            }
          };
          acts.appendChild(btnClose);
        }
        row.append(meta, acts);
        myList.appendChild(row);
      }
      privCard.appendChild(myList);
    }
    body.appendChild(privCard);
  }

  function renderPanel(containerEl = null) {
    if (containerEl) domPanelRoot = containerEl;
    if (!domPanelRoot || !active) return;
    domPanelRoot.textContent = '';
    lastPanelTimerEl = null;
    lastPanelRingEl = null;
    lastPanelEtaEl = null;

    const info = getRoomDisplayInfo();
    const isHome = Boolean(attachedHomeInfo);
    const isPublicStudy = !attachedHomeInfo && !attachedClubInfo;
    const wrap = el('div', 'st-panel st2-panel');

    // 顶部概览条（移动端内置右上角 × 关闭浮窗，返回 3D 房间）
    const head = el('div', 'st-panel-head');
    const titleBox = el('div', 'st-panel-titlebox');
    titleBox.append(
      el('div', 'st-panel-title', info.title),
      el('div', 'st-panel-sub', info.subtitle),
    );
    head.appendChild(titleBox);
    if (typeof onClosePanel === 'function') {
      const btnClose = el('button', 'vc-hub-modal-x vc-card-close-x st-panel-close', '×');
      btnClose.type = 'button';
      btnClose.title = '关闭面板，返回 3D 自习室';
      btnClose.setAttribute('aria-label', '关闭面板');
      btnClose.onclick = () => onClosePanel();
      head.appendChild(btnClose);
    }
    wrap.appendChild(head);

    // 空间自适应清透分段栏（小屋 3 栏：目标/专注/成就；小组与全校室 4 栏：+搭子/室友）
    const tabDefs = [
      { id: 'goals', label: '目标' },
      { id: 'timer', label: phase === 'focus' ? '专注中' : '专注' },
      { id: 'achievements', label: '成就' },
    ];
    if (!isHome) {
      tabDefs.push({ id: 'social', label: isPublicStudy ? '室友' : `搭子(${totalStudyingOnline})` });
    }
    if (subTab === 'social' && isHome) subTab = 'goals';

    const tabs = el('div', `st-tabs st2-tabs cols-${tabDefs.length}`);
    for (const td of tabDefs) {
      const b = el('button', `st-tab st2-tab${subTab === td.id ? ' active' : ''}${td.id === 'timer' && phase === 'focus' ? ' is-live' : ''}`, td.label);
      b.type = 'button';
      b.onclick = () => {
        subTab = td.id;
        renderPanel();
        if (td.id === 'social' || td.id === 'achievements') refreshOverview();
      };
      tabs.appendChild(b);
    }
    wrap.appendChild(tabs);

    const body = el('div', 'st-panel-body st2-panel-body');
    if (subTab === 'goals') {
      renderGoalsAndHabitsTab(body, {
        tasks,
        habits,
        dailyGoal: goal,
        stats,
        streak,
        aiQuota,
        milestones,
        shields,
        wallet,
        clubSpark: attachedClubInfo ? clubSpark : null,
        selectedGoalId,
        isFocusing: phase === 'focus',
        isGuest: Boolean(isGuest?.()),
        showCompletedTasks,
        showStarterPacks,
        taskFilter,
        expandedTaskIds,
        homeBuddies: isHome ? buddies : null,
        homeTotalOnline: totalStudyingOnline,
        onChangeTaskFilter: (f) => { taskFilter = f; renderPanel(); },
        onQuickAddTask: quickAddTaskItem,
        onToggleTaskExpand: (gid) => {
          const id = Number(gid);
          if (expandedTaskIds.has(id)) expandedTaskIds.delete(id);
          else expandedTaskIds.add(id);
          renderPanel();
        },
        onUpdateTaskChecklist: updateTaskChecklist,
        onManualLogPomo: manualLogOfflinePomo,
        onToggleHabitDay: (h, dk) => toggleGoalItem(h, dk),
        onCheerBuddy: (b) => sendCheerToBuddy(b),
        onJumpToBuddyRoom: (rk, uid) => onJumpToStudyRoom?.(rk, uid),
        onAddFriendBuddy: (b) => sendFriendRequestToBuddy(b),
        onToggleCompletedFold: () => { showCompletedTasks = !showCompletedTasks; renderPanel(); },
        onToggleStarterFold: () => { showStarterPacks = !showStarterPacks; renderPanel(); },
        onOpenAiPlanner: () => openAiPlannerModal({
          aiQuota,
          onPlan: requestAiGoalPlan,
          onCommit: importAiPlannedGoals,
          onQuotaRefresh: () => renderPanel(),
        }),
        onOpenMilestoneModal: () => openMilestoneModal({ onSave: saveMilestoneItem }),
        onDeleteMilestone: deleteMilestoneItem,
        onOpenCreator: (mode) => openGoalCreatorModal({
          mode,
          onSave: saveGoalItem,
        }),
        onEditGoal: (g) => openGoalCreatorModal({
          mode: g.kind,
          editingGoal: g,
          onSave: saveGoalItem,
          onDelete: deleteGoalItem,
        }),
        onDeleteGoal: deleteGoalItem,
        onToggleGoal: toggleGoalItem,
        onStartFocusForGoal: (g) => {
          subTab = 'timer';
          if (phase === 'idle') {
            startFocusTimer({ goalObj: g });
          } else {
            setSelectedGoalId(g.id);
            showBanner(`已选中「${formatStudyGoalTitle(g)}」，当前专注结束后将自动切换到它`);
            renderPanel();
          }
        },
        onImportStarterPack: importStarterPack,
        onAdjustDailyTarget: (n) => saveGoalPatch({ targetCount: Math.max(1, Math.min(16, n)) }),
        onRequireAuth: (msg) => requireAuth?.(msg),
      });
    } else if (subTab === 'timer') {
      renderTimerTab(body);
    } else if (subTab === 'achievements') {
      renderAchievementsTab(body, {
        stats,
        streak,
        heatmap,
        weeklyBars,
        categoryBreakdown,
        hourlyProfile,
        estimationStats,
        reflectStats,
        wallet,
        cachedReviews,
        aiQuota,
        aiReviewPeriod,
        aiReviewLoading,
        aiReviewError,
        isGuest: Boolean(isGuest?.()),
        achievements,
        onSwitchReviewPeriod: (p) => { aiReviewPeriod = p; aiReviewError = ''; renderPanel(); },
        onGenerateAiReview: generateAiReview,
        onExecuteReviewAction: executeReviewAction,
        onRedeemShopItem: redeemShopItem,
        onToggleEquipShopItem: toggleEquipShopItem,
        onOpenEffortCard: openEffortCard,
        onRequireAuth: (msg) => requireAuth?.(msg),
      });
    } else {
      if (isPublicStudy) {
        const sw = el('div', 'st2-seg');
        for (const [vid, lbl] of [['buddies', `在线搭子 (${totalStudyingOnline})`], ['rooms', '切室与氛围']]) {
          const b = el('button', `st2-seg-btn${socialSubView === vid ? ' active' : ''}`, lbl);
          b.type = 'button';
          b.onclick = () => { socialSubView = vid; renderPanel(); };
          sw.appendChild(b);
        }
        body.appendChild(sw);
        if (socialSubView === 'rooms') renderRoomsTab(body);
        else renderBuddiesTab(body);
      } else {
        renderBuddiesTab(body);
      }
    }

    wrap.appendChild(body);
    domPanelRoot.appendChild(wrap);
  }

  function showReciprocalCheerToast(pkt) {
    if (typeof document === 'undefined' || !document.body) return;
    if (domCheerToast) {
      domCheerToast.remove();
      domCheerToast = null;
    }
    const toast = el('div', 'st2-cheer-toast');
    const who = pkt.fn || `自习同学 #${String(pkt.from || '').slice(-4)}`;
    const streakTxt = Number(pkt.fs || 0) >= 2 ? ` · 🔥连胜${pkt.fs}天` : '';
    const txt = el('div', 'st2-cheer-toast-txt');
    txt.append(
      el('div', 'st2-cheer-toast-title', `👍 ${who} 悄悄为你点了个加油！`),
      el('div', 'st2-cheer-toast-sub', `继续稳住节奏${streakTxt}`),
    );
    const acts = el('div', 'st2-cheer-toast-acts');
    const bBack = el('button', 'st2-btn-sm gold', '回赞 👍');
    bBack.type = 'button';
    bBack.onclick = async () => {
      bBack.disabled = true;
      const ok = await sendCheerToBuddy(pkt.from, pkt.r || currentRoomKey);
      if (ok) bBack.textContent = '已回赞 ✓';
      else bBack.disabled = false;
    };
    acts.appendChild(bBack);
    if (!pkt.fr) {
      const bAdd = el('button', 'st2-btn-sm', '＋好友');
      bAdd.type = 'button';
      bAdd.onclick = async () => {
        bAdd.disabled = true;
        const ok = await sendFriendRequestToBuddy(pkt.from);
        if (ok) bAdd.textContent = '已申请';
        else bAdd.disabled = false;
      };
      acts.appendChild(bAdd);
    }
    const bClose = el('button', 'st2-cheer-toast-x', '×');
    bClose.type = 'button';
    bClose.onclick = () => { toast.remove(); if (domCheerToast === toast) domCheerToast = null; };
    toast.append(txt, acts, bClose);
    document.body.appendChild(toast);
    domCheerToast = toast;
    clearTimeout(cheerFeedbackTimer);
    cheerFeedbackTimer = setTimeout(() => {
      if (domCheerToast === toast) {
        toast.classList.add('is-leaving');
        setTimeout(() => {
          toast.remove();
          if (domCheerToast === toast) domCheerToast = null;
        }, 320);
      }
      cheerFeedbackText = '';
      renderStageHud();
    }, 8000);
  }

  function handleWsCheer(pkt) {
    if (!pkt) return;
    const myUid = Number(getMe?.()?.id || 0);
    const toUid = Number(pkt.to || 0);
    const fromUid = Number(pkt.from || 0);
    getStage?.()?.showStudyCheerFx?.(toUid);
    if ((active || floatingDetached) && myUid > 0 && toUid === myUid && fromUid !== myUid) {
      const who = pkt.fn || '学习搭子';
      cheerFeedbackText = `👍 ${who} 悄悄为你点了个加油！`;
      renderStageHud();
      showReciprocalCheerToast(pkt);
    }
  }

  function onSeatChanged(seatId) {
    currentSeatId = String(seatId || '');
    syncStudyStateToStageAndWs();
  }

  function onExternalTagsChanged(tags) {
    myTags = normalizeStudyTags(tags);
    syncStudyStateToStageAndWs();
    if (active) {
      renderStageHud();
      renderPanel();
    }
  }

  return {
    enter,
    attachToHomeCabin,
    attachToClubHall,
    leave,
    isActive: () => active,
    isHomeCabinMode: () => Boolean(active && attachedHomeInfo),
    isGroupHallMode: () => Boolean(active && attachedClubInfo),
    isFocusing: () => phase === 'focus',
    getRoomKey: () => currentRoomKey,
    getRoomInfo: getRoomDisplayInfo,
    renderPanel,
    renderStageHud,
    refreshOverview,
    switchToRoom,
    handleWsCheer,
    onSeatChanged,
    onExternalTagsChanged,
    setTab: (tabId) => {
      if (['goals', 'timer', 'achievements', 'social'].includes(tabId)) {
        subTab = tabId;
        renderPanel();
      }
    },
    // 自动化测试与调试钩子（向后兼容旧版脚本）
    debug: {
      startFocus: startFocusTimer,
      setTab: (t) => { subTab = t; renderPanel(); },
      setGuardMode: (m) => { guardMode = m === 'strict' ? 'strict' : 'standard'; renderPanel(); },
      setTimerMode: (m) => { timerMode = m === 'countup' ? 'countup' : 'countdown'; renderPanel(); },
      openCreator: (m = 'task') => openGoalCreatorModal({ mode: m, onSave: saveGoalItem }),
      openAiPlanner: () => openAiPlannerModal({ aiQuota, onPlan: requestAiGoalPlan, onCommit: importAiPlannedGoals }),
      simulateAway: (sec) => {
        if (phase !== 'focus') return false;
        awayStartedAt = Date.now() - Math.max(0, Number(sec) || 0) * 1000;
        awayConfirmed = Number(sec) > STUDY_AWAY_GRACE_SEC;
        return handleFocusAwayReturn();
      },
      fastForwardFinish: () => {
        if (phase !== 'focus') return false;
        if (activeTimerMode === 'countup') {
          completeFocusSession({ actualSecOverride: 1500 });
        } else {
          endsAt = Date.now() - 1000;
          tickCountdown();
        }
        return true;
      },
      submitGrade: (g, startBrk = false) => {
        updateHarvestReflection({ grade: g });
        if (startBrk) startBreakTimer();
      },
      getState: () => ({
        active,
        currentRoomKey,
        phase,
        paused,
        timerMode,
        guardMode,
        selectedGoalId,
        tasksCount: tasks.length,
        habitsCount: habits.length,
        myTags,
        goal,
        stats,
        streak,
        unlockedBadges: achievements.unlockedCount || 0,
        distractCount,
        distractSec,
        awayConfirmed,
        hasHarvest: Boolean(lastHarvest),
        buddiesCount: buddies.length,
        subTab,
      }),
    },
  };
}
