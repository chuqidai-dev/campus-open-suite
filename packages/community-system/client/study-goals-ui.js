/**
 * CampusSuite 目标管理 × 循环习惯 × 成就复盘 UI 模块（v2.0）
 * - 纯结构化预设目标/习惯创建与编辑（零自由文本输入，复用 119 款 Solar 扁平双色图标 + 10 款莫兰迪丝绒配色）
 * - 滴答清单核心闭环原生游戏化表达：阶段目标进度条 + 一键开跑番茄 + 日常习惯 7 天连胜轨 + 49 天热力图 + 12 枚成就徽章 + 柔和星光庆祝动效
 */
import {
  CLUB_BADGE_ICONS,
  CLUB_BADGE_CATEGORIES,
  CLUB_BADGE_PALETTES,
  CLUB_BADGE_PALETTE_MAP,
  renderClubBadgeSvg,
} from './club-badge-catalog.js';
import {
  STUDY_FOCUS_DURATIONS,
  STUDY_TASK_CATEGORIES,
  STUDY_TASK_PRESETS,
  STUDY_TASK_ACTIONS,
  STUDY_HABIT_PRESETS,
  STUDY_GOAL_PRIORITIES,
  STUDY_GOAL_HORIZONS,
  STUDY_HABIT_FREQS,
  STUDY_STARTER_PACKS,
  STUDY_ACHIEVEMENTS,
  STUDY_ACHIEVEMENT_MAP,
  STUDY_REFLECT_MAP,
  STUDY_SHOP_CATALOG,
  STUDY_MILESTONE_PRESETS,
  getStudyTagMeta,
  formatStudyGoalTitle,
  formatStudyBuddyLabel,
  formatDueDateBadge,
  formatDurationShort,
  playStudyChime,
} from './study-catalog.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function makeGoalIcon(iconId, paletteId, sizeCls = 'sm') {
  const wrap = el('span', `st2-icon is-${sizeCls}`);
  wrap.appendChild(renderClubBadgeSvg(iconId || 'tomato_focus', paletteId || 'buaa_blue'));
  return wrap;
}

function getPaletteColor(paletteId) {
  return CLUB_BADGE_PALETTE_MAP.get(paletteId)?.bg || '#659FE2';
}

function stopKeyLeak(inp) {
  inp.addEventListener('keydown', (e) => e.stopPropagation());
  inp.addEventListener('keyup', (e) => e.stopPropagation());
}

const PRIORITY_META = new Map(STUDY_GOAL_PRIORITIES.map((p) => [p.id, p]));
const HORIZON_META = new Map(STUDY_GOAL_HORIZONS.map((h) => [h.id, h]));
const FREQ_META = new Map(STUDY_HABIT_FREQS.map((f) => [f.id, f]));

/**
 * 渲染「目标与习惯」主标签页
 */
export function renderGoalsAndHabitsTab(body, ctx) {
  const {
    tasks = [],
    habits = [],
    dailyGoal,
    stats,
    streak,
    aiQuota,
    milestones = [],
    shields = null,
    wallet = null,
    clubSpark = null,
    selectedGoalId,
    isFocusing,
    isGuest,
    showCompletedTasks,
    showStarterPacks,
    taskFilter = 'all',
    expandedTaskIds = new Set(),
    homeBuddies = null,
    homeTotalOnline = 0,
    onChangeTaskFilter,
    onQuickAddTask,
    onToggleTaskExpand,
    onUpdateTaskChecklist,
    onManualLogPomo,
    onToggleHabitDay,
    onCheerBuddy,
    onJumpToBuddyRoom,
    onAddFriendBuddy,
    onToggleCompletedFold,
    onToggleStarterFold,
    onOpenAiPlanner,
    onOpenMilestoneModal,
    onDeleteMilestone,
    onOpenCreator,
    onEditGoal,
    onDeleteGoal,
    onToggleGoal,
    onStartFocusForGoal,
    onImportStarterPack,
    onAdjustDailyTarget,
    onRequireAuth,
  } = ctx;

  const activeTasks = tasks.filter((t) => t.status === 'active');
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const todayTarget = Math.max(1, Number(dailyGoal?.targetCount || 4));
  const todayDone = Number(stats?.todayCompleted || 0);
  const todayMin = Number(stats?.todayMinutes || 0);
  const pct = Math.min(100, Math.round((todayDone / todayTarget) * 100));
  const habitDoneCnt = habits.filter((h) => h.todayDone).length;

  // 1) 今日推进概览卡（柔和环形进度 + 关键指标 + 新建入口）
  const hero = el('div', 'st2-hero-card');
  const heroTop = el('div', 'st2-hero-top');

  const miniRing = el('div', 'st2-mini-ring');
  miniRing.style.setProperty('--pct', `${pct}%`);
  const miniRingInner = el('div', 'st2-mini-ring-inner');
  miniRingInner.append(
    el('div', 'st2-mini-ring-num', `${todayDone}/${todayTarget}`),
    el('div', 'st2-mini-ring-sub', '今日番茄'),
  );
  miniRing.appendChild(miniRingInner);

  const heroMeta = el('div', 'st2-hero-meta');
  const heroHeadline = el('div', 'st2-hero-headline');
  heroHeadline.append(
    el('span', 'st2-hero-title', todayDone >= todayTarget ? '今日番茄目标已达成' : '今日专注计划'),
  );
  if ((streak?.currentStreak || 0) > 0) {
    heroHeadline.appendChild(el('span', 'st2-streak-pill', `连胜 ${streak.currentStreak} 天`));
  }
  if (shields && shields.count > 0) {
    const shPill = el('span', 'st2-shield-pill', `🛡×${shields.count}`);
    shPill.title = `连胜护盾（${shields.count}/${shields.max || 2}）：偶然漏打卡时自动保护连胜不断签，每连胜 7 天自动补充`;
    heroHeadline.appendChild(shPill);
  }

  const heroNums = el('div', 'st2-hero-nums');
  heroNums.append(
    el('span', 'st2-hero-chip', `专注 ${formatDurationShort(todayMin)}`),
    el('span', 'st2-hero-chip', `习惯 ${habitDoneCnt}/${habits.length}`),
    el('span', 'st2-hero-chip is-star', `✦ ${wallet?.balance || 0} 星砂`),
  );

  // 每日目标微调行（轻巧不抢戏）
  const tgtLine = el('div', 'st2-hero-tgt');
  tgtLine.appendChild(el('span', 'st2-hero-tgt-lbl', '每日目标'));
  const btnDec = el('button', 'st2-tiny-step', '−');
  btnDec.type = 'button';
  btnDec.disabled = todayTarget <= 1;
  btnDec.onclick = () => onAdjustDailyTarget(todayTarget - 1);
  const btnInc = el('button', 'st2-tiny-step', '+');
  btnInc.type = 'button';
  btnInc.disabled = todayTarget >= 16;
  btnInc.onclick = () => onAdjustDailyTarget(todayTarget + 1);
  tgtLine.append(btnDec, el('span', 'st2-tiny-val', `${todayTarget} 颗`), btnInc);

  heroMeta.append(heroHeadline, heroNums, tgtLine);
  heroTop.append(miniRing, heroMeta);

  const heroActs = el('div', 'st2-hero-acts');
  const btnNewTask = el('button', 'st2-btn primary', '＋ 新建目标');
  btnNewTask.type = 'button';
  btnNewTask.onclick = () => {
    if (isGuest) { onRequireAuth('登录后即可创建并云端同步个人目标清单'); return; }
    onOpenCreator('task');
  };
  heroActs.appendChild(btnNewTask);

  if (typeof onOpenAiPlanner === 'function') {
    const aiLbl = (aiQuota && aiQuota.configured && aiQuota.enabled && aiQuota.limit > 0)
      ? `✨ AI 规划 (${aiQuota.remaining})`
      : '✨ AI 规划';
    const btnAi = el('button', 'st2-btn secondary', aiLbl);
    btnAi.type = 'button';
    btnAi.title = '让潇潇学姐帮你拆解目标并估算番茄数';
    btnAi.onclick = () => {
      if (isGuest) { onRequireAuth('登录后即可免费使用潇潇学姐 AI 自动规划目标与番茄'); return; }
      onOpenAiPlanner();
    };
    heroActs.appendChild(btnAi);
  }

  if (milestones.length === 0 && typeof onOpenMilestoneModal === 'function') {
    const btnMs = el('button', 'st2-btn ghost st2-btn-compact', '📅 倒计时');
    btnMs.type = 'button';
    btnMs.title = '置顶考研/期末/答辩等重要日子倒计时';
    btnMs.onclick = () => {
      if (isGuest) { onRequireAuth('登录后即可置顶重要考试或节点倒计时'); return; }
      onOpenMilestoneModal();
    };
    heroActs.appendChild(btnMs);
  }

  hero.append(heroTop, heroActs);
  if (shields?.protectedYesterday) {
    hero.appendChild(el('div', 'st2-shield-notice', '🛡 连胜护盾昨日已自动生效，稳稳为你守住了连续打卡纪录！'));
  }
  body.appendChild(hero);

  // 1.2) 重要日子倒计时牌（仅已置顶日子时展示芯片条，空态已收进顶栏「📅 倒计时」防冗余）
  if (milestones.length > 0) {
    const msBar = el('div', 'st2-ms-strip');
    for (const ms of milestones) {
      const chip = el('div', 'st2-ms-chip');
      chip.style.setProperty('--g-accent', getPaletteColor(ms.paletteId));
      chip.appendChild(makeGoalIcon(ms.iconId, ms.paletteId, 'xs'));
      const mTxt = el('div', 'st2-ms-txt');
      const dTxt = ms.daysLeft > 0 ? `还剩 ${ms.daysLeft} 天` : (ms.daysLeft === 0 ? '就是今天！' : `已过 ${Math.abs(ms.daysLeft)} 天`);
      mTxt.append(
        el('span', 'st2-ms-name', ms.label),
        el('span', `st2-ms-days${ms.daysLeft <= 7 && ms.daysLeft >= 0 ? ' is-soon' : ''}`, dTxt),
      );
      chip.appendChild(mTxt);
      if (typeof onDeleteMilestone === 'function') {
        const bDel = el('button', 'st2-ms-del', '×');
        bDel.type = 'button';
        bDel.title = '移除倒计时牌';
        bDel.onclick = () => onDeleteMilestone(ms.id);
        chip.appendChild(bDel);
      }
      msBar.appendChild(chip);
    }
    if (milestones.length < 3 && typeof onOpenMilestoneModal === 'function') {
      const btnAddMs = el('button', 'st2-ms-add', '＋ 日子');
      btnAddMs.type = 'button';
      btnAddMs.onclick = () => {
        if (isGuest) { onRequireAuth('登录后即可置顶重要考试或节点倒计时'); return; }
        onOpenMilestoneModal();
      };
      msBar.appendChild(btnAddMs);
    }
    body.appendChild(msBar);
  }

  // 1.3) 小组本周共学星火能量条（仅在小组公共自习室呈现，不卷排名只攒暖意 + 自动喂宠）
  if (clubSpark) {
    const spCard = el('div', 'st2-spark-card');
    const spPct = Math.min(100, Math.round((clubSpark.totalPomos / Math.max(1, clubSpark.nextTier)) * 100));
    const remain = Math.max(0, clubSpark.nextTier - clubSpark.totalPomos);
    const spHead = el('div', 'st2-sec-head');
    spHead.append(
      el('div', 'st2-sec-title', `✨ 小组本周共学星火 · ${clubSpark.totalPomos}/${clubSpark.nextTier} 颗`),
      el('span', 'st-muted-sm', `${clubSpark.contributorCount || 0} 位同学同行`),
    );
    const spBar = el('div', 'st2-prog-track');
    const spFill = el('div', 'st2-prog-fill');
    spFill.style.width = `${spPct}%`;
    spFill.style.background = 'linear-gradient(90deg, #E89166, #F2C14E)';
    spBar.appendChild(spFill);
    const petTxt = clubSpark.petName
      ? (remain > 0 ? `再攒 ${remain} 颗自动为社团萌宠「${clubSpark.petName}」加餐（私人目标保密）` : `本周共学大满贯！已为「${clubSpark.petName}」送出多次加餐`)
      : (remain > 0 ? `组员每完成 1 颗番茄自动汇聚暖光（再差 ${remain} 颗达成阶段共学）` : '本周小组共学已达成满格暖光！');
    spCard.append(spHead, spBar, el('div', 'st2-spark-sub', petTxt));
    body.appendChild(spCard);
  }

  // 1.4) 我的小屋专属：此刻在线自习好友 / 校友动态（打破小屋孤岛感）
  if (Array.isArray(homeBuddies)) {
    const others = homeBuddies.filter((b) => !b.isSelf);
    const friendsNow = others.filter((b) => b.isFriend);
    const previewList = friendsNow.length ? friendsNow.slice(0, 3) : others.slice(0, 2);
    const hbCard = el('div', 'st2-home-social-card');
    const hbHead = el('div', 'st2-sec-head');
    hbHead.append(
      el('div', 'st2-sec-title', friendsNow.length
        ? `👥 正在自习的好友 (${friendsNow.length})`
        : `👥 全校自习动态 (${homeTotalOnline || others.length} 人在线)`),
      (() => {
        const b = el('button', 'st2-link-btn', '去公共自习室 ›');
        b.type = 'button';
        b.onclick = () => onJumpToBuddyRoom?.('', 0);
        return b;
      })(),
    );
    hbCard.appendChild(hbHead);
    if (!previewList.length) {
      hbCard.appendChild(el('div', 'st2-home-social-empty', '此刻自习室还很安静，先在小屋开启第一颗番茄，或去公共室当今天的领跑者吧～'));
    } else {
      const hbList = el('div', 'st2-home-social-list');
      for (const b of previewList) {
        const row = el('div', 'st2-home-social-row');
        const info = el('div', 'st2-home-social-info');
        const nameLine = el('div', 'st2-home-social-name');
        nameLine.appendChild(el('span', null, formatStudyBuddyLabel(b)));
        if (b.isFriend) nameLine.appendChild(el('span', 'st-badge same', '好友'));
        if (b.streakDays >= 2) nameLine.appendChild(el('span', 'st2-streak-mini', `🔥${b.streakDays}天`));
        const phaseTxt = b.study?.phase === 'focus'
          ? `🍅 专注中${b.inHomeCabin ? ' · 小屋' : ''} · ${b.study.done || 0}/${b.study.goal || 4}`
          : (b.study?.phase === 'break' ? '☕ 休息中' : '📖 在自习室');
        info.append(nameLine, el('div', 'st2-home-social-sub', phaseTxt));

        const acts = el('div', 'st2-home-social-acts');
        const bCheer = el('button', 'st2-mini-act', '👍 加油');
        bCheer.type = 'button';
        bCheer.onclick = () => onCheerBuddy?.(b);
        acts.appendChild(bCheer);
        if (b.roomKey && !b.isPrivateRoom && !b.inHomeCabin) {
          const bJoin = el('button', 'st2-mini-act primary', '陪学');
          bJoin.type = 'button';
          bJoin.onclick = () => onJumpToBuddyRoom?.(b.roomKey, b.userId);
          acts.appendChild(bJoin);
        } else if (!b.isFriend && b.friendStatus === 'none' && typeof onAddFriendBuddy === 'function') {
          const bAdd = el('button', 'st2-mini-act', '＋好友');
          bAdd.type = 'button';
          bAdd.onclick = () => onAddFriendBuddy(b);
          acts.appendChild(bAdd);
        }
        row.append(info, acts);
        hbList.appendChild(row);
      }
      hbCard.appendChild(hbList);
    }
    body.appendChild(hbCard);
  }

  // 1.5) AI 规划入口已合并至顶栏「✨ AI 规划」，不再重复堆叠占屏横幅卡

  // 2) 空态或展开的一键预设目标包（零上手门槛）
  const isAllEmpty = activeTasks.length === 0 && habits.length === 0;
  if (isAllEmpty || showStarterPacks) {
    const packCard = el('div', 'st2-section-card');
    const pHead = el('div', 'st2-sec-head');
    pHead.append(
      el('div', 'st2-sec-title', isAllEmpty ? '快速起步 · 一键导入预设计划包' : '一键导入预设计划包'),
    );
    if (!isAllEmpty) {
      const btnHide = el('button', 'st2-link-btn', '收起');
      btnHide.type = 'button';
      btnHide.onclick = onToggleStarterFold;
      pHead.appendChild(btnHide);
    }
    packCard.appendChild(pHead);
    const pGrid = el('div', 'st2-pack-grid');
    for (const pk of STUDY_STARTER_PACKS) {
      const btn = el('button', 'st2-pack-card');
      btn.type = 'button';
      btn.append(
        makeGoalIcon(pk.iconId, pk.paletteId, 'md'),
        (() => {
          const info = el('div', 'st2-pack-info');
          info.append(
            el('div', 'st2-pack-title', pk.title),
            el('div', 'st2-pack-desc', pk.desc),
          );
          return info;
        })(),
      );
      btn.onclick = () => {
        if (isGuest) { onRequireAuth('登录后即可一键导入目标计划包'); return; }
        onImportStarterPack(pk.id, pk.title);
      };
      pGrid.appendChild(btn);
    }
    packCard.appendChild(pGrid);
    body.appendChild(packCard);
  }

  // 3) 阶段目标清单（Tasks：含 1 行回车极速录入 + 筛选条 + 子步骤 Checklist + 线下 +1 补录）
  const taskCard = el('div', 'st2-section-card');
  const tHead = el('div', 'st2-sec-head');
  tHead.append(
    el('div', 'st2-sec-title', `阶段目标 (${activeTasks.length})`),
  );
  const tHeadRight = el('div', 'st2-sec-acts');
  if (!isAllEmpty && !showStarterPacks) {
    const btnPack = el('button', 'st2-link-btn', '预设包');
    btnPack.type = 'button';
    btnPack.onclick = onToggleStarterFold;
    tHeadRight.appendChild(btnPack);
  }
  tHead.appendChild(tHeadRight);
  taskCard.appendChild(tHead);

  // 3.1) 1 行回车极速录入条（滴答清单级顺手录入，1 秒入列）
  if (typeof onQuickAddTask === 'function') {
    const qBar = el('div', 'st2-quick-add');
    const qInp = el('input', 'st2-quick-inp');
    qInp.type = 'text';
    qInp.maxLength = 28;
    qInp.placeholder = '记一条任务，按回车 1 秒入列…';
    stopKeyLeak(qInp);
    let qPomos = 2;
    const pomoCycle = [1, 2, 3, 4, 6];
    const qPomoBtn = el('button', 'st2-quick-pomo', `${qPomos}🍅`);
    qPomoBtn.type = 'button';
    qPomoBtn.title = '点击切换预计番茄颗数';
    qPomoBtn.onclick = () => {
      const idx = pomoCycle.indexOf(qPomos);
      qPomos = pomoCycle[(idx + 1) % pomoCycle.length];
      qPomoBtn.textContent = `${qPomos}🍅`;
    };
    const qAddBtn = el('button', 'st2-quick-submit', '＋');
    qAddBtn.type = 'button';
    qAddBtn.title = '快速添加任务';
    const submitQuick = async () => {
      const title = qInp.value.trim();
      if (!title) { qInp.focus(); return; }
      if (isGuest) { onRequireAuth('登录后即可快速添加并云端同步个人目标'); return; }
      qAddBtn.disabled = true;
      qInp.disabled = true;
      const horizonVal = ['today', 'week', 'ongoing'].includes(taskFilter) ? taskFilter : 'today';
      const ok = await onQuickAddTask({ customTitle: title, targetPomos: qPomos, horizon: horizonVal });
      if (ok) qInp.value = '';
      qAddBtn.disabled = false;
      qInp.disabled = false;
    };
    qAddBtn.onclick = submitQuick;
    qInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitQuick();
      }
    });
    qBar.append(qInp, qPomoBtn, qAddBtn);
    taskCard.appendChild(qBar);
  }

  // 3.2) 周期快速筛选条（仅在任务 >= 2 条或已筛选时展示）
  if (activeTasks.length >= 2 || taskFilter !== 'all') {
    const fRow = el('div', 'st2-filter-row');
    const fDefs = [
      ['all', `全部 ${activeTasks.length}`],
      ['today', `今日 ${activeTasks.filter((t) => t.horizon === 'today' || (t.dueDaysLeft !== null && t.dueDaysLeft <= 0)).length}`],
      ['week', `本周 ${activeTasks.filter((t) => t.horizon === 'week' || (t.dueDaysLeft !== null && t.dueDaysLeft > 0 && t.dueDaysLeft <= 7)).length}`],
      ['ongoing', `长期 ${activeTasks.filter((t) => t.horizon === 'ongoing').length}`],
    ];
    for (const [fid, flbl] of fDefs) {
      const fb = el('button', `st2-filter-pill${taskFilter === fid ? ' active' : ''}`, flbl);
      fb.type = 'button';
      fb.onclick = () => onChangeTaskFilter?.(fid);
      fRow.appendChild(fb);
    }
    taskCard.appendChild(fRow);
  }

  const filteredTasks = activeTasks
    .filter((t) => {
      if (taskFilter === 'today') return t.horizon === 'today' || (t.dueDaysLeft !== null && t.dueDaysLeft <= 0);
      if (taskFilter === 'week') return t.horizon === 'week' || (t.dueDaysLeft !== null && t.dueDaysLeft > 0 && t.dueDaysLeft <= 7);
      if (taskFilter === 'ongoing') return t.horizon === 'ongoing';
      return true;
    })
    .slice()
    .sort((a, b) => {
      const aHasDue = a.dueDaysLeft !== null && a.dueDaysLeft !== undefined;
      const bHasDue = b.dueDaysLeft !== null && b.dueDaysLeft !== undefined;
      if (aHasDue && bHasDue && a.dueDaysLeft !== b.dueDaysLeft) return a.dueDaysLeft - b.dueDaysLeft;
      if (aHasDue !== bHasDue && ((aHasDue && a.dueDaysLeft <= 3) || (bHasDue && b.dueDaysLeft <= 3))) {
        return aHasDue ? -1 : 1;
      }
      return 0;
    });

  if (!filteredTasks.length) {
    taskCard.appendChild(el('div', 'st2-empty-inline', activeTasks.length
      ? '当前筛选分类下暂无任务，切回「全部」或在上方输入框直接回车添加～'
      : '暂无进行中的阶段目标，上方直接打字按回车即可 1 秒入列～'));
  } else {
    const list = el('div', 'st2-goal-list');
    for (const g of filteredTasks) {
      const isSelected = Number(selectedGoalId) === Number(g.id);
      const isRunningThis = isSelected && isFocusing;
      const done = Number(g.donePomos || 0);
      const tgt = Math.max(1, Number(g.targetPomos || 4));
      const gPct = Math.min(100, Math.round((done / tgt) * 100));
      const hitTarget = done >= tgt;
      const accent = getPaletteColor(g.paletteId);
      const prio = PRIORITY_META.get(g.priority);
      const hor = HORIZON_META.get(g.horizon);
      const dueBadge = formatDueDateBadge(g.dueDate, g.dueDaysLeft);
      const checklist = Array.isArray(g.checklist) ? g.checklist : [];
      const ckDone = checklist.filter((c) => c.done).length;
      const isExpanded = expandedTaskIds instanceof Set && expandedTaskIds.has(Number(g.id));

      const itemWrap = el('div', `st2-goal-card${isSelected ? ' is-selected' : ''}${hitTarget ? ' is-ready' : ''}`);
      itemWrap.style.setProperty('--g-accent', accent);
      if (g.priority === 'urgent') itemWrap.classList.add('prio-urgent');
      else if (g.priority === 'high') itemWrap.classList.add('prio-high');

      const row = el('div', 'st2-goal-row');

      // 左侧勾选完成按钮
      const chk = el('button', 'st2-check-btn');
      chk.type = 'button';
      chk.title = '标记目标已达成';
      chk.setAttribute('aria-label', '标记目标已达成');
      chk.onclick = (e) => {
        e.stopPropagation();
        onToggleGoal(g);
      };

      const ico = makeGoalIcon(g.iconId, g.paletteId, 'sm');

      const info = el('div', 'st2-goal-info');
      const titleRow = el('div', 'st2-goal-title-row');
      titleRow.appendChild(el('div', 'st2-goal-name', formatStudyGoalTitle(g)));
      if (g.priority && g.priority !== 'normal' && prio) {
        const pb = el('span', `st2-prio-tag is-${g.priority}`, prio.label);
        titleRow.appendChild(pb);
      }

      const metaRow = el('div', 'st2-goal-meta');
      metaRow.appendChild(el('span', 'st2-goal-prog-txt', `${done}/${tgt} 颗 · ${g.focusMin}分`));
      if (dueBadge) {
        metaRow.appendChild(el('span', `st2-due-tag is-${dueBadge.cls}`, dueBadge.text));
      } else if (hor && g.horizon !== 'today') {
        metaRow.appendChild(el('span', 'st2-goal-hor', hor.label));
      }
      if (hitTarget) {
        metaRow.appendChild(el('span', 'st2-ready-pill', '已达标'));
      }
      // 展开/收起子步骤 Checklist 按钮
      if (typeof onToggleTaskExpand === 'function') {
        const ckBtn = el('button', `st2-ck-toggle${isExpanded ? ' is-open' : ''}`,
          checklist.length ? `清单 ${ckDone}/${checklist.length} ${isExpanded ? '▾' : '▸'}` : (isExpanded ? '收起步骤' : '＋步骤'));
        ckBtn.type = 'button';
        ckBtn.onclick = (e) => {
          e.stopPropagation();
          onToggleTaskExpand(g.id);
        };
        metaRow.appendChild(ckBtn);
      }

      const bar = el('div', 'st2-prog-track');
      const fill = el('div', 'st2-prog-fill');
      fill.style.width = `${gPct}%`;
      bar.appendChild(fill);

      info.append(titleRow, metaRow, bar);

      const acts = el('div', 'st2-goal-acts');
      const btnPlay = el('button', `st2-play-btn${isRunningThis ? ' is-live' : ''}`, isRunningThis ? '专注中' : '▶');
      btnPlay.type = 'button';
      btnPlay.title = isRunningThis ? '正在推进该目标' : '绑定该目标开启番茄专注';
      btnPlay.onclick = (e) => {
        e.stopPropagation();
        onStartFocusForGoal(g);
      };

      // 线下自习手动 +1 颗番茄轻补录
      if (typeof onManualLogPomo === 'function') {
        const btnPlus1 = el('button', 'st2-icon-btn st2-plus1-btn', '+1');
        btnPlus1.type = 'button';
        btnPlus1.title = '线下纸质刷题/读书补录 1 颗番茄 (+6 星砂)';
        btnPlus1.onclick = (e) => {
          e.stopPropagation();
          if (isGuest) { onRequireAuth('登录后即可补录线下专注番茄'); return; }
          onManualLogPomo(g);
        };
        acts.appendChild(btnPlus1);
      }

      const btnEdit = el('button', 'st2-icon-btn', '✎');
      btnEdit.type = 'button';
      btnEdit.title = '编辑目标参数';
      btnEdit.onclick = (e) => {
        e.stopPropagation();
        onEditGoal(g);
      };

      acts.append(btnPlay, btnEdit);
      row.append(chk, ico, info, acts);
      itemWrap.appendChild(row);

      // 子步骤 Checklist 抽屉
      if (isExpanded && typeof onUpdateTaskChecklist === 'function') {
        const ckBox = el('div', 'st2-ck-drawer');
        for (const step of checklist) {
          const sRow = el('div', `st2-ck-row${step.done ? ' is-done' : ''}`);
          const sChk = el('button', `st2-ck-box${step.done ? ' is-done' : ''}`, step.done ? '✓' : '');
          sChk.type = 'button';
          sChk.onclick = () => {
            const next = checklist.map((x) => (x.id === step.id ? { ...x, done: !x.done } : x));
            onUpdateTaskChecklist(g, next);
          };
          const sTxt = el('span', 'st2-ck-txt', step.text);
          const sDel = el('button', 'st2-ck-del', '×');
          sDel.type = 'button';
          sDel.title = '移除该步骤';
          sDel.onclick = () => {
            const next = checklist.filter((x) => x.id !== step.id);
            onUpdateTaskChecklist(g, next);
          };
          sRow.append(sChk, sTxt, sDel);
          ckBox.appendChild(sRow);
        }
        if (checklist.length < 12) {
          const addRow = el('div', 'st2-ck-add');
          const sInp = el('input', 'st2-ck-inp');
          sInp.type = 'text';
          sInp.maxLength = 60;
          sInp.placeholder = '输入小步骤按回车添加（如：精读 3 篇顶会）';
          stopKeyLeak(sInp);
          const addStep = () => {
            const tx = sInp.value.trim();
            if (!tx) return;
            const next = [...checklist, { id: `s_${Date.now().toString(36)}`, text: tx, done: false }];
            sInp.value = '';
            onUpdateTaskChecklist(g, next);
          };
          sInp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); addStep(); }
          });
          const sAddBtn = el('button', 'st2-ck-add-btn', '加');
          sAddBtn.type = 'button';
          sAddBtn.onclick = addStep;
          addRow.append(sInp, sAddBtn);
          ckBox.appendChild(addRow);
        }
        itemWrap.appendChild(ckBox);
      }

      list.appendChild(itemWrap);
    }
    taskCard.appendChild(list);
  }

  // 已达成目标折叠栏
  if (completedTasks.length > 0) {
    const foldHead = el('button', 'st2-fold-toggle');
    foldHead.type = 'button';
    foldHead.append(
      el('span', null, `${showCompletedTasks ? '▾' : '▸'} 已达成目标 (${completedTasks.length})`),
      el('span', 'st2-fold-hint', '点击展开回顾'),
    );
    foldHead.onclick = onToggleCompletedFold;
    taskCard.appendChild(foldHead);

    if (showCompletedTasks) {
      const doneList = el('div', 'st2-done-list');
      for (const g of completedTasks.slice(0, 12)) {
        const dRow = el('div', 'st2-done-row');
        const btnUndo = el('button', 'st2-check-btn is-checked', '✓');
        btnUndo.type = 'button';
        btnUndo.title = '恢复为进行中';
        btnUndo.onclick = () => onToggleGoal(g);

        const ico = makeGoalIcon(g.iconId, g.paletteId, 'xs');
        const info = el('div', 'st2-done-info');
        info.append(
          el('div', 'st2-done-name', formatStudyGoalTitle(g)),
          el('div', 'st2-done-sub', `累计 ${g.donePomos || 0}/${g.targetPomos} 颗番茄`),
        );
        const btnDel = el('button', 'st2-icon-btn muted', '×');
        btnDel.type = 'button';
        btnDel.title = '移除记录';
        btnDel.onclick = () => onDeleteGoal(g);

        dRow.append(btnUndo, ico, info, btnDel);
        doneList.appendChild(dRow);
      }
      taskCard.appendChild(doneList);
    }
  }
  body.appendChild(taskCard);

  // 4) 日常循环习惯卡片（Habits）
  const habitCard = el('div', 'st2-section-card');
  const hHead = el('div', 'st2-sec-head');
  hHead.append(
    el('div', 'st2-sec-title', `日常循环习惯 (${habitDoneCnt}/${habits.length})`),
  );
  const btnAddH = el('button', 'st2-link-btn', '＋ 添加习惯');
  btnAddH.type = 'button';
  btnAddH.onclick = () => {
    if (isGuest) { onRequireAuth('登录后即可创建日常循环打卡习惯'); return; }
    onOpenCreator('habit');
  };
  hHead.appendChild(btnAddH);
  habitCard.appendChild(hHead);

  if (!habits.length) {
    habitCard.appendChild(el('div', 'st2-empty-inline', '早起早睡、每日背词、每日读书…添加循环习惯，每天点亮连续打卡轨！'));
  } else {
    const hList = el('div', 'st2-habit-list');
    for (const h of habits) {
      const accent = getPaletteColor(h.paletteId);
      const isSelected = Number(selectedGoalId) === Number(h.id);
      const isRunningThis = isSelected && isFocusing;
      const hRow = el('div', `st2-habit-row${h.todayDone ? ' is-done' : ''}${isSelected ? ' is-selected' : ''}`);
      hRow.style.setProperty('--g-accent', accent);

      const top = el('div', 'st2-habit-top');
      const ico = makeGoalIcon(h.iconId, h.paletteId, 'sm');
      const info = el('div', 'st2-habit-info');
      const nameRow = el('div', 'st2-habit-namerow');
      nameRow.appendChild(el('div', 'st2-goal-name', formatStudyGoalTitle(h)));
      if (h.streak > 0) {
        nameRow.appendChild(el('span', 'st2-habit-streak', `${h.streak}天连胜`));
      } else {
        const fLbl = FREQ_META.get(h.freq)?.label || '每天';
        nameRow.appendChild(el('span', 'st2-habit-freq', fLbl));
      }
      const subTxt = h.habitMode === 'pomodoro'
        ? `今日 ${h.todayCount}/${h.targetPomos} 颗番茄 · 累计 ${h.totalCheckins} 天`
        : (h.todayDone ? `今日已打卡 · 累计 ${h.totalCheckins} 天` : `一键轻打卡 · 累计 ${h.totalCheckins} 天`);
      info.append(nameRow, el('div', 'st2-habit-sub', subTxt));

      const acts = el('div', 'st2-goal-acts');
      if (!h.yesterdayDone && h.yesterdayKey && typeof onToggleHabitDay === 'function') {
        const btnYest = el('button', 'st2-habit-yest', '补昨日');
        btnYest.type = 'button';
        btnYest.title = `补打昨日 (${h.yesterdayKey})，专为昨晚早睡/离屏打卡设计`;
        btnYest.onclick = () => onToggleHabitDay(h, h.yesterdayKey);
        acts.appendChild(btnYest);
      }
      const btnCheck = el('button', `st2-habit-chk${h.todayDone ? ' is-done' : ''}`, h.todayDone ? '✓ 已打' : '打卡');
      btnCheck.type = 'button';
      btnCheck.title = h.todayDone ? '取消今日打卡' : '今日一键打卡';
      btnCheck.onclick = () => onToggleGoal(h);

      if (h.habitMode === 'pomodoro') {
        const btnPomo = el('button', `st2-play-btn${isRunningThis ? ' is-live' : ''}`, isRunningThis ? '专注' : '▶');
        btnPomo.type = 'button';
        btnPomo.title = '用番茄钟完成今日习惯';
        btnPomo.onclick = () => onStartFocusForGoal(h);
        acts.appendChild(btnPomo);
      }

      const btnEdit = el('button', 'st2-icon-btn', '✎');
      btnEdit.type = 'button';
      btnEdit.title = '编辑习惯';
      btnEdit.onclick = () => onEditGoal(h);

      acts.append(btnCheck, btnEdit);
      top.append(ico, info, acts);

      // 本周 7 天点亮轨（今日与昨日均可直接点击打卡/补打）
      const weekStrip = el('div', 'st2-week-strip');
      for (const wd of (h.weekDays || [])) {
        const canClickDay = (wd.isToday || wd.isYesterday) && typeof onToggleHabitDay === 'function';
        const cell = el(canClickDay ? 'button' : 'span',
          `st2-week-dot${wd.done ? ' is-done' : ''}${wd.isToday ? ' is-today' : ''}${wd.isYesterday && !wd.done ? ' is-yest-miss' : ''}${wd.isFuture ? ' is-future' : ''}${canClickDay ? ' is-clickable' : ''}`,
          wd.label);
        if (canClickDay) {
          cell.type = 'button';
          cell.onclick = () => onToggleHabitDay(h, wd.dayKey);
          cell.title = wd.isYesterday
            ? `${wd.dayKey}（昨日）· ${wd.done ? '已打卡，点击撤销' : '点击一键补打昨日'}`
            : `${wd.dayKey}（今日）· ${wd.done ? '已打卡，点击撤销' : '点击一键打卡'}`;
        } else {
          cell.title = `${wd.dayKey}${wd.done ? ' · 已打卡' : ''}`;
        }
        weekStrip.appendChild(cell);
      }

      hRow.append(top, weekStrip);
      hList.appendChild(hRow);
    }
    habitCard.appendChild(hList);
  }
  body.appendChild(habitCard);
}

/**
 * 渲染「成就与复盘」标签页（KPI + 49天热力图 + 7天柱图 + 目标分布 + 12枚成就徽章）
 */
export function renderAchievementsTab(body, ctx) {
  const {
    stats = {},
    streak = {},
    heatmap = [],
    weeklyBars = [],
    categoryBreakdown = [],
    hourlyProfile = null,
    estimationStats = null,
    reflectStats = null,
    wallet = null,
    cachedReviews = null,
    aiQuota = null,
    aiReviewPeriod = 'week',
    aiReviewLoading = false,
    aiReviewError = '',
    isGuest = false,
    achievements = { list: [], unlockedCount: 0, totalCount: STUDY_ACHIEVEMENTS.length },
    onSwitchReviewPeriod,
    onGenerateAiReview,
    onExecuteReviewAction,
    onRedeemShopItem,
    onToggleEquipShopItem,
    onOpenEffortCard,
    onRequireAuth,
  } = ctx;

  // -1) 晒今日努力海报卡入口（纯统计与公开标签，绝对隐藏私人目标名）
  if (typeof onOpenEffortCard === 'function') {
    const shareBar = el('div', 'st2-share-strip');
    const sTxt = el('div', 'st2-share-strip-txt');
    sTxt.append(
      el('div', 'st2-share-strip-title', '📤 生成今日努力海报卡'),
      el('div', 'st2-share-strip-sub', '一键保存高清图或复制打卡文案，自动隐藏私人目标文字'),
    );
    const btnShare = el('button', 'st2-btn-sm gold', '生成卡片');
    btnShare.type = 'button';
    btnShare.onclick = () => onOpenEffortCard();
    shareBar.append(sTxt, btnShare);
    body.appendChild(shareBar);
  }

  // 0) 🤖 潇潇学姐 AI 专属努力复盘卡（努力翻译官：把冷数字翻译成有温度的成长回响）
  const revCard = el('div', 'st2-ai-review-card');
  const revHead = el('div', 'st2-sec-head');
  const revLeft = el('div', 'st2-ai-rev-title-wrap');
  revLeft.append(makeGoalIcon('crest_magic', 'violet_star', 'xs'), el('div', 'st2-sec-title', '潇潇学姐 · AI 努力复盘'));
  const revSeg = el('div', 'st2-mini-seg');
  for (const [pk, pl] of [['week', '本周'], ['today', '今日']]) {
    const b = el('button', `st2-mini-seg-btn${aiReviewPeriod === pk ? ' active' : ''}`, pl);
    b.type = 'button';
    b.onclick = () => onSwitchReviewPeriod?.(pk);
    revSeg.appendChild(b);
  }
  revHead.append(revLeft, revSeg);
  revCard.appendChild(revHead);

  const activeRev = cachedReviews ? cachedReviews[aiReviewPeriod] : null;
  if (aiReviewLoading) {
    revCard.appendChild(el('div', 'st2-ai-loading', '✨ 潇潇学姐正在细读你的番茄时间轴、高能时段与目标进度…'));
  } else if (activeRev) {
    const revBody = el('div', 'st2-ai-rev-body');
    revBody.append(
      el('div', 'st2-ai-rev-headline', `「${activeRev.headline}」`),
      el('div', 'st2-ai-rev-story', activeRev.effortStory),
    );
    if (activeRev.peakInsight) {
      revBody.appendChild(el('div', 'st2-ai-rev-row', `⏱ 节奏画像：${activeRev.peakInsight}`));
    }
    if (activeRev.nudge) {
      revBody.appendChild(el('div', 'st2-ai-rev-row is-nudge', `💡 学姐观察：${activeRev.nudge}`));
    }
    if (activeRev.nextTip) {
      revBody.appendChild(el('div', 'st2-ai-rev-row', `🎯 下一步：${activeRev.nextTip}`));
    }
    const revFoot = el('div', 'st2-ai-rev-foot');
    if (activeRev.action && typeof onExecuteReviewAction === 'function') {
      const btnAct = el('button', 'st2-btn-sm gold', `⚡ ${activeRev.action.label || '采纳建议'}`);
      btnAct.type = 'button';
      btnAct.onclick = () => onExecuteReviewAction(activeRev.action);
      revFoot.appendChild(btnAct);
    }
    const btnRe = el('button', 'st2-link-btn', '↻ 重新解读');
    btnRe.type = 'button';
    btnRe.onclick = () => {
      if (isGuest) { onRequireAuth?.('登录后即可让潇潇学姐为你生成专属复盘'); return; }
      onGenerateAiReview?.(aiReviewPeriod, true);
    };
    revFoot.appendChild(btnRe);
    revCard.append(revBody, revFoot);
  } else {
    const emptyRev = el('div', 'st2-ai-rev-empty');
    emptyRev.appendChild(el('div', 'st2-ai-rev-empty-txt', aiReviewPeriod === 'today'
      ? '把今天的专注时段与目标进展交给学姐，生成一张温暖的今日收官卡（已生成自动缓存不重复耗次）'
      : '让学姐深度解读你这周的高能时段、专注心境与卡壳目标，给你一份可落地的专属周报'));
    const btnGen = el('button', 'st2-btn primary', aiQuota?.configured && aiQuota?.limit > 0
      ? `✨ 生成${aiReviewPeriod === 'today' ? '今日' : '本周'}复盘（免费 ${aiQuota.remaining}/${aiQuota.limit}）`
      : `✨ 生成${aiReviewPeriod === 'today' ? '今日' : '本周'}专属 AI 复盘`);
    btnGen.type = 'button';
    btnGen.onclick = () => {
      if (isGuest) { onRequireAuth?.('登录后即可免费生成潇潇学姐 AI 专属复盘'); return; }
      onGenerateAiReview?.(aiReviewPeriod, false);
    };
    emptyRev.appendChild(btnGen);
    revCard.appendChild(emptyRev);
  }
  if (aiReviewError) {
    revCard.appendChild(el('div', 'st2-ai-error', aiReviewError));
  }
  body.appendChild(revCard);

  // 1) 四格成就 KPI 英雄卡
  const kpiGrid = el('div', 'st2-kpi-grid');
  const kpis = [
    { val: formatDurationShort(stats.totalMinutes || 0), lbl: '累计专注', accent: '#E89166' },
    { val: `${stats.completedGoals || 0} 项`, lbl: '已达成目标', accent: '#5FB896' },
    { val: `${streak.currentStreak || 0} 天`, lbl: `连胜 (最高 ${streak.bestStreak || 0})`, accent: '#EBA662' },
    { val: `${achievements.unlockedCount || 0}/${achievements.totalCount || STUDY_ACHIEVEMENTS.length}`, lbl: '点亮徽章', accent: '#8488DE' },
  ];
  for (const k of kpis) {
    const c = el('div', 'st2-kpi-card');
    c.style.setProperty('--kpi-accent', k.accent);
    c.append(
      el('div', 'st2-kpi-val', k.val),
      el('div', 'st2-kpi-lbl', k.lbl),
    );
    kpiGrid.appendChild(c);
  }
  body.appendChild(kpiGrid);

  // 2) 近 8 周专注热力图（56 天，14×4 紧凑温润珊瑚/暖杏色阶）
  const hmCard = el('div', 'st2-section-card');
  const hmHead = el('div', 'st2-sec-head');
  hmHead.append(
    el('div', 'st2-sec-title', '近 8 周自律热力图'),
    el('span', 'st-muted-sm', `近30天活跃 ${streak.activeDays30 || 0} 天`),
  );
  hmCard.appendChild(hmHead);

  const hmGrid = el('div', 'st2-heatmap');
  const cells = heatmap.length === 56 ? heatmap : Array.from({ length: 56 }, () => ({ dayKey: '', minutes: 0, pomos: 0, checkins: 0, level: 0 }));
  for (const cell of cells) {
    const sq = el('div', `st2-hm-cell lv-${Math.max(0, Math.min(4, Number(cell.level) || 0))}`);
    if (cell.dayKey) {
      sq.title = `${cell.dayKey} · 专注 ${cell.minutes} 分 (${cell.pomos} 颗) · 习惯打卡 ${cell.checkins} 次`;
    }
    hmGrid.appendChild(sq);
  }
  const hmLegend = el('div', 'st2-hm-legend');
  hmLegend.appendChild(el('span', null, '少'));
  for (let lv = 0; lv <= 4; lv++) {
    hmLegend.appendChild(el('span', `st2-hm-cell lv-${lv}`));
  }
  hmLegend.appendChild(el('span', null, '多'));
  hmCard.append(hmGrid, hmLegend);
  body.appendChild(hmCard);

  // 3) 近 7 天专注时长柱状图
  const barCard = el('div', 'st2-section-card');
  const barHead = el('div', 'st2-sec-head');
  const weekTotalMin = weeklyBars.reduce((s, d) => s + Number(d.minutes || 0), 0);
  barHead.append(
    el('div', 'st2-sec-title', '近 7 天专注节律'),
    el('span', 'st-muted-sm', `合计 ${formatDurationShort(weekTotalMin)}`),
  );
  barCard.appendChild(barHead);

  const maxMin = Math.max(25, ...weeklyBars.map((d) => Number(d.minutes || 0)));
  const barsWrap = el('div', 'st2-bars');
  for (const d of weeklyBars) {
    const col = el('div', `st2-bar-col${d.label === '今' ? ' is-today' : ''}`);
    const min = Number(d.minutes || 0);
    const hPct = min > 0 ? Math.max(10, Math.round((min / maxMin) * 100)) : 4;
    const valLbl = el('div', 'st2-bar-val', min > 0 ? `${min}m` : '');
    const track = el('div', 'st2-bar-track');
    const fill = el('div', `st2-bar-fill${min > 0 ? ' has-val' : ''}`);
    fill.style.height = `${hPct}%`;
    fill.title = `${d.dayKey} · ${min} 分钟 (${d.pomos} 颗番茄)`;
    track.appendChild(fill);
    const dayLbl = el('div', 'st2-bar-day', d.label);
    col.append(valLbl, track, dayLbl);
    barsWrap.appendChild(col);
  }
  barCard.appendChild(barsWrap);
  body.appendChild(barCard);

  // 3.5) 📊 精细化统计显微镜：24 小时专注生物钟 + 预估准确度校准 + 专注心境构成
  if (hourlyProfile?.slots?.length) {
    const bioCard = el('div', 'st2-section-card');
    const peakMeta = hourlyProfile.slots.find((s) => s.id === hourlyProfile.peakSlotId);
    const bioHead = el('div', 'st2-sec-head');
    bioHead.append(
      el('div', 'st2-sec-title', '专注生物钟画像'),
      el('span', 'st-muted-sm', peakMeta ? `黄金时段：${peakMeta.label} (${peakMeta.range}点)` : '多攒几颗番茄解锁画像'),
    );
    bioCard.appendChild(bioHead);

    const maxSlotMin = Math.max(25, ...hourlyProfile.slots.map((s) => Number(s.minutes || 0)));
    const slotList = el('div', 'st2-bio-list');
    for (const sl of hourlyProfile.slots) {
      const isPeak = sl.id === hourlyProfile.peakSlotId && sl.minutes > 0;
      const pct = sl.minutes > 0 ? Math.max(8, Math.round((sl.minutes / maxSlotMin) * 100)) : 0;
      const row = el('div', `st2-bio-row${isPeak ? ' is-peak' : ''}`);
      row.appendChild(el('span', 'st2-bio-lbl', `${sl.label} ${sl.range}`));
      const tr = el('div', 'st2-prog-track');
      const fl = el('div', 'st2-prog-fill');
      fl.style.width = `${pct}%`;
      fl.style.background = isPeak ? '#E89166' : '#659FE2';
      tr.appendChild(fl);
      const valTxt = sl.minutes > 0
        ? `${formatDurationShort(sl.minutes)}${sl.gradeARate > 0 ? ` · A率${sl.gradeARate}%` : ''}`
        : '—';
      row.append(tr, el('span', 'st2-bio-val', valTxt));
      slotList.appendChild(row);
    }
    bioCard.appendChild(slotList);

    // 预估准确度 + 复盘心境构成胶囊
    const microFoot = el('div', 'st2-micro-grid');
    const estBox = el('div', 'st2-micro-box');
    estBox.append(
      el('div', 'st2-micro-val', estimationStats?.sampleCount ? `${estimationStats.accuracyPct}%` : '待采样'),
      el('div', 'st2-micro-lbl', estimationStats?.sampleCount
        ? `预估准确度（均值 ${estimationStats.avgActual}/${estimationStats.avgPlanned} 颗 · 反哺 AI）`
        : '完成目标后自动校准 AI 估时'),
    );
    const goldBox = el('div', 'st2-micro-box');
    goldBox.append(
      el('div', 'st2-micro-val', `${reflectStats?.strictGoldRate || 0}%`),
      el('div', 'st2-micro-lbl', '严格金番茄占比（近 60 天）'),
    );
    microFoot.append(estBox, goldBox);
    bioCard.appendChild(microFoot);

    if (reflectStats?.items?.length) {
      const refRow = el('div', 'st2-chip-row');
      for (const rf of reflectStats.items.slice(0, 4)) {
        const meta = STUDY_REFLECT_MAP.get(rf.id);
        if (!meta) continue;
        refRow.appendChild(el('span', 'st2-ref-stat-pill', `${meta.label} ${rf.pct}%`));
      }
      bioCard.appendChild(refRow);
    }
    body.appendChild(bioCard);
  }

  // 3.8) 🏠 专注星砂 · 3D 小屋限定书桌纪念摆件馆（真实自律换取小屋专属成长小物）
  const shopCard = el('div', 'st2-section-card');
  const shopHead = el('div', 'st2-sec-head');
  shopHead.append(
    el('div', 'st2-sec-title', '3D 小屋 · 专注星砂纪念摆件'),
    el('span', 'st2-star-bal', `✦ ${wallet?.balance || 0} 星砂`),
  );
  shopCard.appendChild(shopHead);
  shopCard.appendChild(el('div', 'st-muted-sm', '完成番茄、目标与循环习惯自动攒星砂，兑换后实时摆上你的 3D 小屋书桌（书桌玻璃番茄罐与成长小盆栽免费随进度生长！）'));

  const unlockedSet = new Set(wallet?.unlockedItems || []);
  const equippedSet = new Set(wallet?.equippedItems || []);
  const shopGrid = el('div', 'st2-shop-grid');
  for (const item of STUDY_SHOP_CATALOG) {
    const isUnlocked = unlockedSet.has(item.id);
    const isEquipped = equippedSet.has(item.id);
    const canAfford = (wallet?.balance || 0) >= item.cost;
    const tile = el('div', `st2-shop-tile${isUnlocked ? ' is-owned' : ''}`);
    const top = el('div', 'st2-shop-top');
    top.append(
      makeGoalIcon(item.iconId, item.paletteId, 'sm'),
      (() => {
        const tx = el('div', 'st2-shop-txt');
        tx.append(el('div', 'st2-shop-name', item.title), el('div', 'st2-shop-desc', item.desc));
        return tx;
      })(),
    );
    const actBtn = el('button', `st2-btn-sm ${isUnlocked ? (isEquipped ? 'gold' : '') : (canAfford ? 'primary' : '')}`, isUnlocked
      ? (isEquipped ? '✓ 书桌展示中' : '放上书桌')
      : `✦ ${item.cost} 兑换`);
    actBtn.type = 'button';
    actBtn.disabled = !isUnlocked && !canAfford && !isGuest;
    actBtn.onclick = () => {
      if (isGuest) { onRequireAuth?.('登录后即可积攒星砂兑换小屋限定摆件'); return; }
      if (isUnlocked) onToggleEquipShopItem?.(item.id);
      else onRedeemShopItem?.(item.id, item.title);
    };
    tile.append(top, actBtn);
    shopGrid.appendChild(tile);
  }
  shopCard.appendChild(shopGrid);
  body.appendChild(shopCard);

  // 4) 近 30 天目标时间分布
  const distCard = el('div', 'st2-section-card');
  distCard.appendChild(el('div', 'st2-sec-head', '')).append(
    el('div', 'st2-sec-title', '近 30 天时间投入分布'),
  );
  if (!categoryBreakdown.length) {
    distCard.appendChild(el('div', 'st2-empty-inline', '完成几颗绑定目标的番茄后，这里会清晰呈现你的时间花在了哪里～'));
  } else {
    const totalDistMin = Math.max(1, categoryBreakdown.reduce((s, x) => s + Number(x.minutes || 0), 0));
    const dList = el('div', 'st2-dist-list');
    for (const item of categoryBreakdown.slice(0, 6)) {
      const pct = Math.max(4, Math.round((Number(item.minutes || 0) / totalDistMin) * 100));
      const title = (item.customTitle || item.presetId)
        ? formatStudyGoalTitle({ kind: item.presetId?.startsWith('habit_') ? 'habit' : 'task', presetId: item.presetId, actionId: item.actionId, customTitle: item.customTitle })
        : '自由专注';
      const row = el('div', 'st2-dist-row');
      row.style.setProperty('--g-accent', getPaletteColor(item.paletteId));
      const top = el('div', 'st2-dist-top');
      const left = el('div', 'st2-dist-left');
      left.append(makeGoalIcon(item.iconId, item.paletteId, 'xs'), el('span', 'st2-dist-name', title));
      top.append(left, el('span', 'st2-dist-val', `${formatDurationShort(item.minutes)} · ${item.pomos}颗`));
      const track = el('div', 'st2-prog-track');
      const fill = el('div', 'st2-prog-fill');
      fill.style.width = `${pct}%`;
      track.appendChild(fill);
      row.append(top, track);
      dList.appendChild(row);
    }
    distCard.appendChild(dList);
  }
  body.appendChild(distCard);

  // 5) 12 枚个人成就徽章馆（Solar 扁平双色莫兰迪徽标）
  const achCard = el('div', 'st2-section-card');
  const achHead = el('div', 'st2-sec-head');
  achHead.append(
    el('div', 'st2-sec-title', '个人成就徽章馆'),
    el('span', 'st-muted-sm', `已点亮 ${achievements.unlockedCount || 0} / ${STUDY_ACHIEVEMENTS.length}`),
  );
  achCard.appendChild(achHead);

  const progMap = new Map((achievements.list || []).map((a) => [a.id, a]));
  const achGrid = el('div', 'st2-ach-grid');
  for (const def of STUDY_ACHIEVEMENTS) {
    const st = progMap.get(def.id) || { unlocked: false, progress: 0, target: 1 };
    const tile = el('div', `st2-ach-tile${st.unlocked ? ' is-unlocked' : ' is-locked'}`);
    tile.title = `${def.title}：${def.desc}`;
    const ico = makeGoalIcon(def.iconId, def.paletteId, 'md');
    const txt = el('div', 'st2-ach-txt');
    txt.append(
      el('div', 'st2-ach-name', def.title),
      el('div', 'st2-ach-desc', def.desc),
    );
    if (!st.unlocked) {
      const pVal = def.id.startsWith('hours_')
        ? `${Math.floor((st.progress || 0) / 60)}/${Math.round((st.target || 60) / 60)}h`
        : `${st.progress || 0}/${st.target || 1}`;
      const pWrap = el('div', 'st2-ach-prog');
      const tr = el('div', 'st2-prog-track sm');
      const fl = el('div', 'st2-prog-fill');
      fl.style.width = `${Math.min(100, Math.round(((st.progress || 0) / Math.max(1, st.target || 1)) * 100))}%`;
      tr.appendChild(fl);
      pWrap.append(tr, el('span', 'st2-ach-pnum', pVal));
      txt.appendChild(pWrap);
    } else {
      txt.appendChild(el('span', 'st2-ach-tag', '已点亮'));
    }
    tile.append(ico, txt);
    achGrid.appendChild(tile);
  }
  achCard.appendChild(achGrid);
  body.appendChild(achCard);
}

/**
 * 打开纯预设目标/习惯创建或编辑弹层（零自由文本输入，全 Solar 图标 + 莫兰迪配色可选）
 */
export function openGoalCreatorModal({
  mode = 'task',
  editingGoal = null,
  onSave,
  onDelete,
}) {
  const isEdit = Boolean(editingGoal);
  let kind = isEdit ? (editingGoal.kind || 'task') : (mode === 'habit' ? 'habit' : 'task');
  let taskCat = 'exam';
  let presetId = isEdit
    ? editingGoal.presetId
    : (kind === 'habit' ? STUDY_HABIT_PRESETS[0].id : STUDY_TASK_PRESETS[0].id);
  let actionId = isEdit ? (editingGoal.actionId || '') : (kind === 'task' ? 'practice' : '');

  const initPreset = kind === 'habit'
    ? STUDY_HABIT_PRESETS.find((x) => x.id === presetId) || STUDY_HABIT_PRESETS[0]
    : STUDY_TASK_PRESETS.find((x) => x.id === presetId) || STUDY_TASK_PRESETS[0];
  if (kind === 'task' && initPreset?.cat) taskCat = initPreset.cat;

  let iconId = isEdit ? (editingGoal.iconId || initPreset.iconId) : initPreset.iconId;
  let paletteId = isEdit ? (editingGoal.paletteId || initPreset.paletteId) : initPreset.paletteId;
  let customTitle = isEdit ? String(editingGoal.customTitle || '') : '';
  let targetPomos = isEdit ? Number(editingGoal.targetPomos || 4) : Number(initPreset.targetPomos || initPreset.defaultPomos || 4);
  let focusMin = isEdit ? Number(editingGoal.focusMin || 25) : Number(initPreset.focusMin || 25);
  let priority = isEdit ? (editingGoal.priority || 'normal') : 'normal';
  let horizon = isEdit ? (editingGoal.horizon || 'today') : 'today';
  let dueDate = isEdit ? String(editingGoal.dueDate || '') : '';
  let habitMode = isEdit ? (editingGoal.habitMode || 'pomodoro') : (initPreset.defaultMode || 'pomodoro');
  let freq = isEdit ? (editingGoal.freq || 'daily') : 'daily';

  let showIconPicker = false;
  let iconCat = 'all';
  let saving = false;

  const overlay = el('div', 'st2-modal-overlay');
  const card = el('div', 'st2-modal-card');
  overlay.appendChild(card);

  const close = () => { overlay.remove(); };
  overlay.onclick = (e) => { if (e.target === overlay && !saving) close(); };

  function selectPreset(p) {
    presetId = p.id;
    iconId = p.iconId;
    paletteId = p.paletteId;
    targetPomos = p.targetPomos || p.defaultPomos || 4;
    focusMin = p.focusMin || 25;
    if (kind === 'habit' && p.defaultMode) habitMode = p.defaultMode;
  }

  function render() {
    card.textContent = '';

    // 顶栏
    const head = el('div', 'st2-modal-head');
    head.appendChild(el('div', 'st2-modal-title', isEdit ? (kind === 'habit' ? '编辑循环习惯' : '编辑阶段目标') : '制定新目标'));
    const btnX = el('button', 'st2-modal-x', '×');
    btnX.type = 'button';
    btnX.onclick = close;
    head.appendChild(btnX);
    card.appendChild(head);

    // 实时预览条（带换图标快捷按钮）
    const preview = el('div', 'st2-creator-preview');
    preview.style.setProperty('--g-accent', getPaletteColor(paletteId));
    preview.appendChild(makeGoalIcon(iconId, paletteId, 'md'));
    const pInfo = el('div', 'st2-creator-preview-info');
    const previewNameEl = el('div', 'st2-creator-preview-name', formatStudyGoalTitle({ kind, presetId, actionId, customTitle }));
    pInfo.append(
      previewNameEl,
      el('div', 'st2-creator-preview-sub', kind === 'habit'
        ? `${FREQ_META.get(freq)?.label || '每天'} · ${habitMode === 'pomodoro' ? `番茄 ${targetPomos} 颗 (${focusMin}分)` : '一键轻打卡'}`
        : `目标 ${targetPomos} 颗番茄 · ${focusMin}分/颗 · ${HORIZON_META.get(horizon)?.label || '今日计划'}`),
    );
    const btnCustomizeIcon = el('button', 'st2-link-btn', showIconPicker ? '收起图标' : '换图标/配色');
    btnCustomizeIcon.type = 'button';
    btnCustomizeIcon.onclick = () => { showIconPicker = !showIconPicker; render(); };
    preview.append(pInfo, btnCustomizeIcon);
    card.appendChild(preview);

    const scroll = el('div', 'st2-modal-body');

    // 私密自定义名称输入框（严格仅自己可见，选填；不填自动使用下方预设名）
    const nameField = el('div', 'st2-field');
    const nameHead = el('div', 'st2-field-head');
    nameHead.appendChild(el('div', 'st2-field-lbl', '自定义目标名称（选填 · 🔒仅自己可见）'));
    const charCntEl = el('span', 'st2-char-cnt', `${customTitle.length}/28`);
    nameHead.appendChild(charCntEl);
    const nameInp = el('input', 'st2-text-inp');
    nameInp.type = 'text';
    nameInp.maxLength = 28;
    nameInp.value = customTitle;
    nameInp.placeholder = `留空则用「${formatStudyGoalTitle({ kind, presetId, actionId })}」`;
    stopKeyLeak(nameInp);
    nameInp.oninput = () => {
      customTitle = nameInp.value.slice(0, 28);
      charCntEl.textContent = `${customTitle.length}/28`;
      previewNameEl.textContent = formatStudyGoalTitle({ kind, presetId, actionId, customTitle });
    };
    nameField.append(nameHead, nameInp);
    scroll.appendChild(nameField);

    // 可折叠的 119 款 Solar 图标 & 10 款莫兰迪配色自定义区
    if (showIconPicker) {
      const customBox = el('div', 'st2-custom-icon-box');
      const palRow = el('div', 'st2-pal-row');
      for (const pal of CLUB_BADGE_PALETTES) {
        const dot = el('button', `st2-pal-dot${paletteId === pal.id ? ' active' : ''}`);
        dot.type = 'button';
        dot.title = pal.label;
        dot.style.backgroundColor = pal.bg;
        dot.onclick = () => { paletteId = pal.id; render(); };
        palRow.appendChild(dot);
      }
      customBox.appendChild(palRow);

      const catTabs = el('div', 'st2-chip-row');
      for (const c of CLUB_BADGE_CATEGORIES) {
        const b = el('button', `st2-chip sm${iconCat === c.id ? ' active' : ''}`, c.label);
        b.type = 'button';
        b.onclick = () => { iconCat = c.id; render(); };
        catTabs.appendChild(b);
      }
      customBox.appendChild(catTabs);

      const iconGrid = el('div', 'st2-solar-grid');
      const icons = iconCat === 'all' ? CLUB_BADGE_ICONS : CLUB_BADGE_ICONS.filter((x) => x.cat === iconCat);
      for (const ic of icons) {
        const b = el('button', `st2-solar-cell${iconId === ic.id ? ' active' : ''}`);
        b.type = 'button';
        b.title = ic.label;
        b.appendChild(renderClubBadgeSvg(ic.id, paletteId));
        b.onclick = () => { iconId = ic.id; render(); };
        iconGrid.appendChild(b);
      }
      customBox.appendChild(iconGrid);
      scroll.appendChild(customBox);
    }

    // 新建模式下切换：阶段目标 vs 日常循环习惯
    if (!isEdit) {
      const seg = el('div', 'st2-seg');
      for (const [k, lbl] of [['task', '🎯 阶段目标 / 任务'], ['habit', '🔁 日常循环习惯']]) {
        const b = el('button', `st2-seg-btn${kind === k ? ' active' : ''}`, lbl);
        b.type = 'button';
        b.onclick = () => {
          if (kind === k) return;
          kind = k;
          const first = kind === 'habit' ? STUDY_HABIT_PRESETS[0] : STUDY_TASK_PRESETS[0];
          actionId = kind === 'task' ? 'practice' : '';
          taskCat = first.cat || 'exam';
          selectPreset(first);
          render();
        };
        seg.appendChild(b);
      }
      scroll.appendChild(seg);
    }

    if (kind === 'task') {
      // 仅新建时可切换主题预设（编辑时专注改动作/数量/时长/优先级）
      if (!isEdit) {
        const secTheme = el('div', 'st2-field');
        secTheme.appendChild(el('div', 'st2-field-lbl', '1. 选择目标主题'));
        const catRow = el('div', 'st2-chip-row');
        for (const c of STUDY_TASK_CATEGORIES) {
          const b = el('button', `st2-chip${taskCat === c.id ? ' active' : ''}`, c.label);
          b.type = 'button';
          b.onclick = () => { taskCat = c.id; render(); };
          catRow.appendChild(b);
        }
        secTheme.appendChild(catRow);

        const pGrid = el('div', 'st2-preset-grid');
        for (const p of STUDY_TASK_PRESETS.filter((x) => x.cat === taskCat)) {
          const b = el('button', `st2-preset-btn${presetId === p.id ? ' active' : ''}`);
          b.type = 'button';
          b.append(makeGoalIcon(p.iconId, p.paletteId, 'xs'), el('span', 'st2-preset-lbl', p.label));
          b.onclick = () => { selectPreset(p); render(); };
          pGrid.appendChild(b);
        }
        secTheme.appendChild(pGrid);
        scroll.appendChild(secTheme);
      }

      // 行动后缀
      const secAct = el('div', 'st2-field');
      secAct.appendChild(el('div', 'st2-field-lbl', isEdit ? '行动方式后缀' : '2. 补充行动方式（可选）'));
      const actRow = el('div', 'st2-chip-row');
      for (const a of STUDY_TASK_ACTIONS) {
        const b = el('button', `st2-chip sm${actionId === a.id ? ' active' : ''}`, a.label);
        b.type = 'button';
        b.onclick = () => { actionId = a.id; render(); };
        actRow.appendChild(b);
      }
      secAct.appendChild(actRow);
      scroll.appendChild(secAct);

      // 目标番茄数 & 单颗时长
      const secNum = el('div', 'st2-field');
      secNum.appendChild(el('div', 'st2-field-lbl', '预计番茄颗数与单颗时长'));
      const pomoRow = el('div', 'st2-num-row');
      for (const n of [1, 2, 4, 6, 8]) {
        const b = el('button', `st2-chip sm${targetPomos === n ? ' active' : ''}`, `${n} 颗`);
        b.type = 'button';
        b.onclick = () => { targetPomos = n; render(); };
        pomoRow.appendChild(b);
      }
      const stepper = el('div', 'st2-inline-step');
      const bM = el('button', 'st2-tiny-step', '−');
      bM.type = 'button';
      bM.disabled = targetPomos <= 1;
      bM.onclick = () => { targetPomos = Math.max(1, targetPomos - 1); render(); };
      const bP = el('button', 'st2-tiny-step', '+');
      bP.type = 'button';
      bP.disabled = targetPomos >= 40;
      bP.onclick = () => { targetPomos = Math.min(40, targetPomos + 1); render(); };
      stepper.append(bM, el('span', 'st2-tiny-val', `${targetPomos}`), bP);
      pomoRow.appendChild(stepper);
      secNum.appendChild(pomoRow);

      const durRow = el('div', 'st2-chip-row');
      for (const d of STUDY_FOCUS_DURATIONS) {
        const b = el('button', `st2-chip sm${focusMin === d.min ? ' active' : ''}`, `${d.label} · ${d.hint}`);
        b.type = 'button';
        b.onclick = () => { focusMin = d.min; render(); };
        durRow.appendChild(b);
      }
      secNum.appendChild(durRow);
      scroll.appendChild(secNum);

      // 优先级与计划周期
      const secMeta = el('div', 'st2-field-pair');
      const fPrio = el('div', 'st2-field');
      fPrio.appendChild(el('div', 'st2-field-lbl', '优先级'));
      const pRow = el('div', 'st2-chip-row');
      for (const pr of STUDY_GOAL_PRIORITIES) {
        const b = el('button', `st2-chip sm${priority === pr.id ? ' active' : ''}`, pr.label);
        b.type = 'button';
        b.onclick = () => { priority = pr.id; render(); };
        pRow.appendChild(b);
      }
      fPrio.appendChild(pRow);

      const fHor = el('div', 'st2-field');
      fHor.appendChild(el('div', 'st2-field-lbl', '计划周期'));
      const hRow = el('div', 'st2-chip-row');
      for (const hr of STUDY_GOAL_HORIZONS) {
        const b = el('button', `st2-chip sm${horizon === hr.id ? ' active' : ''}`, hr.label);
        b.type = 'button';
        b.onclick = () => { horizon = hr.id; render(); };
        hRow.appendChild(b);
      }
      fHor.appendChild(hRow);
      secMeta.append(fPrio, fHor);
      scroll.appendChild(secMeta);

      // 可选截止日期（自动按紧迫度排在任务列表前列）
      const secDue = el('div', 'st2-field');
      secDue.appendChild(el('div', 'st2-field-lbl', '截止日期（选填 · 临近自动置顶提醒）'));
      const dueRow = el('div', 'st2-chip-row');
      const offsetDateStr = (days) => {
        const d = new Date(Date.now() + days * 86400 * 1000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      const dueQuick = [
        ['', '不设'],
        [offsetDateStr(0), '今天'],
        [offsetDateStr(1), '明天'],
        [offsetDateStr(3), '3 天后'],
        [offsetDateStr(7), '7 天后'],
      ];
      for (const [dv, dl] of dueQuick) {
        const b = el('button', `st2-chip sm${dueDate === dv ? ' active' : ''}`, dl);
        b.type = 'button';
        b.onclick = () => { dueDate = dv; render(); };
        dueRow.appendChild(b);
      }
      const dueInp = el('input', 'st2-text-inp st2-due-inp');
      dueInp.type = 'date';
      dueInp.value = dueDate;
      dueInp.onchange = () => { dueDate = dueInp.value || ''; render(); };
      secDue.append(dueRow, dueInp);
      scroll.appendChild(secDue);
    } else {
      // 日常循环习惯
      if (!isEdit) {
        const secHab = el('div', 'st2-field');
        secHab.appendChild(el('div', 'st2-field-lbl', '1. 选择日常循环习惯'));
        const hGrid = el('div', 'st2-preset-grid');
        for (const h of STUDY_HABIT_PRESETS) {
          const b = el('button', `st2-preset-btn${presetId === h.id ? ' active' : ''}`);
          b.type = 'button';
          b.append(makeGoalIcon(h.iconId, h.paletteId, 'xs'), el('span', 'st2-preset-lbl', h.label));
          b.onclick = () => { selectPreset(h); render(); };
          hGrid.appendChild(b);
        }
        secHab.appendChild(hGrid);
        scroll.appendChild(secHab);
      }

      const secMode = el('div', 'st2-field');
      secMode.appendChild(el('div', 'st2-field-lbl', '打卡方式'));
      const mRow = el('div', 'st2-chip-row');
      for (const [mId, mLbl] of [['checkin', '一键轻打卡（早起/运动等）'], ['pomodoro', '番茄专注打卡（满颗自动打卡）']]) {
        const b = el('button', `st2-chip sm${habitMode === mId ? ' active' : ''}`, mLbl);
        b.type = 'button';
        b.onclick = () => {
          habitMode = mId;
          if (mId === 'checkin') targetPomos = 1;
          render();
        };
        mRow.appendChild(b);
      }
      secMode.appendChild(mRow);
      scroll.appendChild(secMode);

      if (habitMode === 'pomodoro') {
        const secNum = el('div', 'st2-field');
        secNum.appendChild(el('div', 'st2-field-lbl', '每日所需番茄数与时长'));
        const nRow = el('div', 'st2-chip-row');
        for (const n of [1, 2, 3, 4]) {
          const b = el('button', `st2-chip sm${targetPomos === n ? ' active' : ''}`, `每日 ${n} 颗`);
          b.type = 'button';
          b.onclick = () => { targetPomos = n; render(); };
          nRow.appendChild(b);
        }
        const dRow = el('div', 'st2-chip-row');
        for (const d of STUDY_FOCUS_DURATIONS) {
          const b = el('button', `st2-chip sm${focusMin === d.min ? ' active' : ''}`, d.label);
          b.type = 'button';
          b.onclick = () => { focusMin = d.min; render(); };
          dRow.appendChild(b);
        }
        secNum.append(nRow, dRow);
        scroll.appendChild(secNum);
      }

      const secFreq = el('div', 'st2-field');
      secFreq.appendChild(el('div', 'st2-field-lbl', '循环频率'));
      const fRow = el('div', 'st2-chip-row');
      for (const fr of STUDY_HABIT_FREQS) {
        const b = el('button', `st2-chip sm${freq === fr.id ? ' active' : ''}`, fr.label);
        b.type = 'button';
        b.onclick = () => { freq = fr.id; render(); };
        fRow.appendChild(b);
      }
      secFreq.appendChild(fRow);
      scroll.appendChild(secFreq);
    }

    card.appendChild(scroll);

    // 底部提交按钮
    const foot = el('div', 'st2-modal-foot');
    if (isEdit && typeof onDelete === 'function') {
      const btnDel = el('button', 'st2-btn danger-ghost', '删除');
      btnDel.type = 'button';
      btnDel.disabled = saving;
      btnDel.onclick = async () => {
        saving = true;
        render();
        const ok = await onDelete(editingGoal);
        if (ok) close();
        else { saving = false; render(); }
      };
      foot.appendChild(btnDel);
    }
    const btnCancel = el('button', 'st2-btn ghost', '取消');
    btnCancel.type = 'button';
    btnCancel.disabled = saving;
    btnCancel.onclick = close;

    const btnOk = el('button', 'st2-btn primary', saving ? '保存中…' : (isEdit ? '保存修改' : '确认添加'));
    btnOk.type = 'button';
    btnOk.disabled = saving;
    btnOk.onclick = async () => {
      saving = true;
      render();
      const payload = {
        kind,
        presetId,
        actionId: kind === 'task' ? actionId : '',
        customTitle: customTitle.trim(),
        iconId,
        paletteId,
        targetPomos,
        focusMin,
        priority,
        horizon,
        dueDate: kind === 'task' ? dueDate : '',
        checklist: kind === 'task' && isEdit && Array.isArray(editingGoal?.checklist) ? editingGoal.checklist : undefined,
        habitMode,
        freq,
      };
      const ok = await onSave(payload, editingGoal);
      if (ok) close();
      else { saving = false; render(); }
    };
    foot.append(btnCancel, btnOk);
    card.appendChild(foot);
  }

  render();
  document.body.appendChild(overlay);
}

/**
 * 柔和精致的达成庆祝横幅 + 星光粒子（不阻塞操作，3.8 秒自动淡出）
 */
export function triggerStudyCelebration({ celebration, newlyUnlocked = [], soundEnabled = true }) {
  const badges = (newlyUnlocked || [])
    .map((id) => STUDY_ACHIEVEMENT_MAP.get(id))
    .filter(Boolean);
  if (!celebration && !badges.length) return;

  if (soundEnabled) playStudyChime('celebrate');

  let title = '';
  let sub = '';
  let iconId = 'crown_checkin';
  let paletteId = 'amber_wood';

  if (badges.length) {
    const b = badges[0];
    title = `解锁成就 · ${b.title}`;
    sub = badges.length > 1 ? `${b.desc}（本次共点亮 ${badges.length} 枚徽章）` : b.desc;
    iconId = b.iconId;
    paletteId = b.paletteId;
  } else if (celebration?.type === 'goal_completed') {
    title = '目标达成！';
    sub = `「${formatStudyGoalTitle({ kind: 'task', presetId: celebration.presetId, actionId: celebration.actionId, customTitle: celebration.customTitle })}」圆满收官`;
    iconId = celebration.iconId || 'flag_milestone';
    paletteId = celebration.paletteId || 'amber_wood';
  } else if (celebration?.type === 'goal_target_reached') {
    title = '番茄目标已打满！';
    sub = `「${formatStudyGoalTitle({ kind: 'task', presetId: celebration.presetId, actionId: celebration.actionId, customTitle: celebration.customTitle })}」达到预计颗数，随时可勾选收官`;
    iconId = celebration.iconId || 'target_goal';
    paletteId = celebration.paletteId || 'jade_mint';
  } else if (celebration?.type === 'habit_done') {
    title = celebration.isBackfill
      ? '昨日习惯已补打！'
      : (celebration.streak >= 3 ? `习惯连胜 ${celebration.streak} 天！` : '今日习惯已打卡');
    sub = `「${formatStudyGoalTitle({ kind: 'habit', presetId: celebration.presetId, customTitle: celebration.customTitle })}」${celebration.isBackfill ? '连胜节律稳稳接上啦' : '继续保持这份好节律'}`;
    iconId = celebration.iconId || 'daily_loop';
    paletteId = celebration.paletteId || 'jade_mint';
  } else if (celebration?.type === 'daily_sweep') {
    title = '今日满贯达成！';
    sub = `已完成今日全部 ${celebration.targetCount || 4} 颗番茄计划，给自己鼓个掌`;
    iconId = 'crown_checkin';
    paletteId = 'amber_wood';
  } else {
    return;
  }

  document.querySelectorAll('.st2-celebrate-toast').forEach((n) => n.remove());
  const toast = el('div', 'st2-celebrate-toast');
  const sparkWrap = el('div', 'st2-spark-burst');
  const sparkColors = ['#E89166', '#EBA662', '#5FB896', '#659FE2', '#DF82AE', '#8488DE'];
  for (let i = 0; i < 14; i++) {
    const sp = el('span', 'st2-spark');
    const ang = (i / 14) * Math.PI * 2;
    const dist = 36 + (i % 3) * 18;
    sp.style.setProperty('--sx', `${Math.round(Math.cos(ang) * dist)}px`);
    sp.style.setProperty('--sy', `${Math.round(Math.sin(ang) * dist - 10)}px`);
    sp.style.backgroundColor = sparkColors[i % sparkColors.length];
    sparkWrap.appendChild(sp);
  }
  toast.appendChild(sparkWrap);
  toast.appendChild(makeGoalIcon(iconId, paletteId, 'md'));
  const txt = el('div', 'st2-celebrate-txt');
  txt.append(
    el('div', 'st2-celebrate-title', title),
    el('div', 'st2-celebrate-sub', sub),
  );
  toast.appendChild(txt);
  document.body.appendChild(toast);

  setTimeout(() => { toast.classList.add('is-leaving'); }, 3400);
  setTimeout(() => { toast.remove(); }, 3900);
}

const AI_PLANNER_EXAMPLES = [
  '下周三高数期中还剩 3 章习题，另外每晚想 11 点半前早睡、每天背 50 个六级单词',
  '这周要赶完论文文献综述和组会 PPT，顺便每天抽空跑会儿步保持状态',
  '开始备战考研数学和英语，希望每天固定刷题、听力和睡前复盘',
];

/**
 * 潇潇学姐 AI 智能目标拆解与番茄排期弹窗
 */
export function openAiPlannerModal({
  aiQuota = null,
  onPlan,
  onCommit,
  onQuotaRefresh,
}) {
  let promptText = '';
  let loading = false;
  let committing = false;
  let errText = '';
  let quotaState = aiQuota ? { ...aiQuota } : null;
  let planResult = null; // { reply, suggestedDailyTarget, items: [{ ...item, checked: true }] }
  let applyDailyTarget = true;

  const overlay = el('div', 'st2-modal-overlay');
  const card = el('div', 'st2-modal-card st2-ai-modal');
  overlay.appendChild(card);

  const close = () => {
    overlay.remove();
    onQuotaRefresh?.();
  };
  overlay.onclick = (e) => { if (e.target === overlay && !loading && !committing) close(); };

  function render() {
    card.textContent = '';

    const head = el('div', 'st2-modal-head');
    const titleWrap = el('div', 'st2-ai-modal-head-left');
    titleWrap.appendChild(makeGoalIcon('crest_magic', 'violet_star', 'sm'));
    const tTxt = el('div');
    tTxt.append(
      el('div', 'st2-modal-title', '潇潇学姐 · AI 目标与番茄规划'),
      el('div', 'st2-ai-modal-sub', quotaState?.configured && quotaState?.limit > 0
        ? `免费公共 AI 算力 · 今日还剩 ${quotaState.remaining}/${quotaState.limit} 次 · 仅你自己可见`
        : '陈述你的目标或习惯，自动评估工作量并生成番茄清单（仅你自己可见）'),
    );
    titleWrap.appendChild(tTxt);
    const btnX = el('button', 'st2-modal-x', '×');
    btnX.type = 'button';
    btnX.disabled = loading || committing;
    btnX.onclick = close;
    head.append(titleWrap, btnX);
    card.appendChild(head);

    const scroll = el('div', 'st2-modal-body');

    if (!planResult) {
      // 阶段 1：自由陈述目标与作息想法
      const intro = el('div', 'st2-ai-bubble');
      intro.textContent = '「跟我说说你最近要搞定哪些考试、作业、论文，或者每天想养成的作息小习惯吧～我帮你估工作量、排番茄颗数，每天要做的自动拆成循环打卡！」';
      scroll.appendChild(intro);

      const fWrap = el('div', 'st2-field');
      const fHead = el('div', 'st2-field-head');
      fHead.appendChild(el('div', 'st2-field-lbl', '说说你的目标与时间安排（🔒仅个人可见）'));
      const cntEl = el('span', 'st2-char-cnt', `${promptText.length}/320`);
      fHead.appendChild(cntEl);

      const ta = el('textarea', 'st2-ai-textarea');
      ta.rows = 4;
      ta.maxLength = 320;
      ta.value = promptText;
      ta.disabled = loading;
      ta.placeholder = '例如：下周考高数还剩 3 章没刷题；每天晚上想 11 点半前早睡，每天背半小时单词…';
      stopKeyLeak(ta);
      ta.oninput = () => {
        promptText = ta.value.slice(0, 320);
        cntEl.textContent = `${promptText.length}/320`;
      };
      fWrap.append(fHead, ta);
      scroll.appendChild(fWrap);

      const exField = el('div', 'st2-field');
      exField.appendChild(el('div', 'st2-field-lbl', '或者点一句试试看'));
      const exList = el('div', 'st2-ai-examples');
      for (const ex of AI_PLANNER_EXAMPLES) {
        const b = el('button', 'st2-ai-ex-btn', ex);
        b.type = 'button';
        b.disabled = loading;
        b.onclick = () => {
          promptText = ex;
          errText = '';
          render();
        };
        exList.appendChild(b);
      }
      exField.appendChild(exList);
      scroll.appendChild(exField);

      if (loading) {
        scroll.appendChild(el('div', 'st2-ai-loading', '✨ 潇潇学姐正在估算工作量、划分阶段目标与每日循环打卡…'));
      }
      if (errText) {
        scroll.appendChild(el('div', 'st2-ai-error', errText));
      }

      card.appendChild(scroll);

      const foot = el('div', 'st2-modal-foot');
      const btnCancel = el('button', 'st2-btn ghost', '取消');
      btnCancel.type = 'button';
      btnCancel.disabled = loading;
      btnCancel.onclick = close;
      const btnGo = el('button', 'st2-btn primary', loading ? '规划生成中…' : '✨ 请潇潇学姐帮我规划');
      btnGo.type = 'button';
      btnGo.disabled = loading;
      btnGo.onclick = async () => {
        const clean = promptText.trim();
        if (clean.length < 4) {
          errText = '多写几个字告诉学姐你想完成什么吧～';
          render();
          return;
        }
        loading = true;
        errText = '';
        render();
        const res = await onPlan(clean);
        loading = false;
        if (res?.aiQuota) quotaState = res.aiQuota;
        if (!res?.ok || !Array.isArray(res.items) || !res.items.length) {
          errText = res?.error || '这次没有生成成功，请稍后再试';
          render();
          return;
        }
        planResult = {
          reply: res.reply || '计划已经帮你排好啦！',
          suggestedDailyTarget: Number(res.suggestedDailyTarget || 4),
          items: res.items.map((it) => ({ ...it, checked: true })),
        };
        render();
      };
      foot.append(btnCancel, btnGo);
      card.appendChild(foot);
      return;
    }

    // 阶段 2：展示学姐建议 + 可勾选/可微调的计划清单
    const replyBubble = el('div', 'st2-ai-bubble is-reply');
    replyBubble.textContent = `潇潇学姐：「${planResult.reply}」`;
    scroll.appendChild(replyBubble);

    const listWrap = el('div', 'st2-ai-plan-list');
    planResult.items.forEach((it) => {
      const accent = getPaletteColor(it.paletteId);
      const row = el('div', `st2-ai-plan-row${it.checked ? ' is-checked' : ''}`);
      row.style.setProperty('--g-accent', accent);

      const chk = el('button', `st2-check-btn${it.checked ? ' is-checked' : ''}`, it.checked ? '✓' : '');
      chk.type = 'button';
      chk.onclick = () => { it.checked = !it.checked; render(); };

      const ico = makeGoalIcon(it.iconId, it.paletteId, 'sm');
      const info = el('div', 'st2-ai-plan-info');
      const tRow = el('div', 'st2-ai-plan-head');
      tRow.append(
        el('span', `st2-kind-pill is-${it.kind}`, it.kind === 'habit' ? '习惯' : '目标'),
        el('div', 'st2-ai-plan-title', formatStudyGoalTitle(it)),
      );
      const metaLine = el('div', 'st2-ai-plan-metaline');
      const meta = el('div', 'st2-ai-plan-meta');
      if (it.kind === 'habit') {
        const fLbl = FREQ_META.get(it.freq)?.label || '每天';
        meta.textContent = it.habitMode === 'pomodoro'
          ? `${fLbl} · 番茄 ${it.focusMin}分`
          : `${fLbl} · 一键轻打卡`;
      } else {
        meta.textContent = `${it.focusMin}分/颗 · ${HORIZON_META.get(it.horizon)?.label || '今日计划'}`;
      }
      metaLine.appendChild(meta);

      // 番茄数快捷微调放在 meta 行右侧，让上方标题享有完整宽度
      if (it.kind === 'task' || it.habitMode === 'pomodoro') {
        const stepWrap = el('div', 'st2-inline-step');
        const maxN = it.kind === 'habit' ? 6 : 24;
        const bDec = el('button', 'st2-tiny-step', '−');
        bDec.type = 'button';
        bDec.disabled = it.targetPomos <= 1;
        bDec.onclick = () => { it.targetPomos = Math.max(1, it.targetPomos - 1); render(); };
        const bInc = el('button', 'st2-tiny-step', '+');
        bInc.type = 'button';
        bInc.disabled = it.targetPomos >= maxN;
        bInc.onclick = () => { it.targetPomos = Math.min(maxN, it.targetPomos + 1); render(); };
        stepWrap.append(bDec, el('span', 'st2-tiny-val', `${it.targetPomos}颗`), bInc);
        metaLine.appendChild(stepWrap);
      }

      info.append(tRow, metaLine);
      if (it.reason) {
        info.appendChild(el('div', 'st2-ai-plan-reason', `学姐建议：${it.reason}`));
      }

      row.append(chk, ico, info);
      listWrap.appendChild(row);
    });
    scroll.appendChild(listWrap);

    if (planResult.suggestedDailyTarget > 0) {
      const dtRow = el('label', 'st2-ai-daily-opt');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = applyDailyTarget;
      cb.onchange = () => { applyDailyTarget = cb.checked; };
      dtRow.append(cb, el('span', null, `同时将今日番茄总目标设为学姐建议的 ${planResult.suggestedDailyTarget} 颗`));
      scroll.appendChild(dtRow);
    }

    if (errText) scroll.appendChild(el('div', 'st2-ai-error', errText));
    card.appendChild(scroll);

    const chosen = planResult.items.filter((x) => x.checked);
    const foot = el('div', 'st2-modal-foot');
    const btnBack = el('button', 'st2-btn ghost', '重新描述');
    btnBack.type = 'button';
    btnBack.disabled = committing;
    btnBack.onclick = () => { planResult = null; errText = ''; render(); };
    const btnCommit = el('button', 'st2-btn primary', committing ? '导入中…' : `✓ 一键加入清单 (${chosen.length} 项)`);
    btnCommit.type = 'button';
    btnCommit.disabled = committing || chosen.length === 0;
    btnCommit.onclick = async () => {
      committing = true;
      render();
      const ok = await onCommit(chosen, {
        suggestedDailyTarget: planResult.suggestedDailyTarget,
        applyDailyTarget,
      });
      if (ok) close();
      else { committing = false; render(); }
    };
    foot.append(btnBack, btnCommit);
    card.appendChild(foot);
  }

  render();
  document.body.appendChild(overlay);
}

/**
 * 置顶重要日子倒计时牌弹窗（支持预设节点 + 私密自定义名 + 目标日期）
 */
export function openMilestoneModal({ onSave }) {
  let presetId = STUDY_MILESTONE_PRESETS[0].id;
  let customTitle = '';
  const defDt = new Date(Date.now() + 30 * 86400 * 1000);
  let targetDate = `${defDt.getFullYear()}-${String(defDt.getMonth() + 1).padStart(2, '0')}-${String(defDt.getDate()).padStart(2, '0')}`;
  let saving = false;

  const overlay = el('div', 'st2-modal-overlay');
  const card = el('div', 'st2-modal-card');
  overlay.appendChild(card);

  const close = () => { overlay.remove(); };
  overlay.onclick = (e) => { if (e.target === overlay && !saving) close(); };

  function render() {
    card.textContent = '';
    const head = el('div', 'st2-modal-head');
    head.appendChild(el('div', 'st2-modal-title', '置顶重要日子倒计时'));
    const btnX = el('button', 'st2-modal-x', '×');
    btnX.type = 'button';
    btnX.onclick = close;
    head.appendChild(btnX);
    card.appendChild(head);

    const scroll = el('div', 'st2-modal-body');

    const pField = el('div', 'st2-field');
    pField.appendChild(el('div', 'st2-field-lbl', '选择节点类型'));
    const pGrid = el('div', 'st2-preset-grid');
    for (const p of STUDY_MILESTONE_PRESETS) {
      const b = el('button', `st2-preset-btn${presetId === p.id ? ' active' : ''}`);
      b.type = 'button';
      b.append(makeGoalIcon(p.iconId, p.paletteId, 'xs'), el('span', 'st2-preset-lbl', p.label));
      b.onclick = () => { presetId = p.id; render(); };
      pGrid.appendChild(b);
    }
    pField.appendChild(pGrid);
    scroll.appendChild(pField);

    const nField = el('div', 'st2-field');
    const curPreset = STUDY_MILESTONE_PRESETS.find((x) => x.id === presetId) || STUDY_MILESTONE_PRESETS[0];
    nField.appendChild(el('div', 'st2-field-lbl', '自定义节点名称（选填 · 🔒仅自己可见）'));
    const inp = el('input', 'st2-text-inp');
    inp.type = 'text';
    inp.maxLength = 20;
    inp.value = customTitle;
    inp.placeholder = `留空则显示「${curPreset.label}」`;
    stopKeyLeak(inp);
    inp.oninput = () => { customTitle = inp.value.slice(0, 20); };
    nField.appendChild(inp);
    scroll.appendChild(nField);

    const dField = el('div', 'st2-field');
    dField.appendChild(el('div', 'st2-field-lbl', '目标日期'));
    const dInp = el('input', 'st2-text-inp');
    dInp.type = 'date';
    dInp.value = targetDate;
    dInp.onchange = () => { targetDate = dInp.value; };
    dField.appendChild(dInp);
    scroll.appendChild(dField);

    card.appendChild(scroll);

    const foot = el('div', 'st2-modal-foot');
    const btnCancel = el('button', 'st2-btn ghost', '取消');
    btnCancel.type = 'button';
    btnCancel.onclick = close;
    const btnOk = el('button', 'st2-btn primary', saving ? '保存中…' : '置顶倒计时');
    btnOk.type = 'button';
    btnOk.disabled = saving;
    btnOk.onclick = async () => {
      saving = true;
      render();
      const ok = await onSave({
        presetId,
        customTitle: customTitle.trim(),
        targetDate,
        iconId: curPreset.iconId,
        paletteId: curPreset.paletteId,
      });
      if (ok) close();
      else { saving = false; render(); }
    };
    foot.append(btnCancel, btnOk);
    card.appendChild(foot);
  }

  render();
  document.body.appendChild(overlay);
}

/**
 * 隐私安全「今日努力海报卡」弹窗：纯汇总数据 + 公开方向标签，绝不暴露私人自定义目标文本
 * 支持 2× 高清 PNG 下载与一键复制打卡文案
 */
export function openStudyEffortCardModal({
  stats = {},
  streak = {},
  dailyGoal = {},
  hourlyProfile = null,
  myTags = [],
  me = null,
  onCopied,
}) {
  const overlay = el('div', 'st2-modal-overlay');
  const card = el('div', 'st2-modal-card st2-effort-modal');
  overlay.appendChild(card);
  const close = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) close(); };

  const now = new Date();
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
  const todayDone = Number(stats.todayCompleted || 0);
  const todayTarget = Math.max(1, Number(dailyGoal.targetCount || 4));
  const todayMin = Number(stats.todayMinutes || 0);
  const totalMin = Number(stats.totalMinutes || 0);
  const curStreak = Number(streak.currentStreak || 0);
  const peakSlot = hourlyProfile?.slots?.find((s) => s.id === hourlyProfile.peakSlotId && s.minutes > 0);
  const tagLabels = (myTags || []).map((id) => getStudyTagMeta(id)?.label).filter(Boolean).slice(0, 3);
  const college = String(me?.college || '').trim();
  const headline = todayDone >= todayTarget
    ? '今日番茄满贯收官 ✨'
    : (todayDone > 0 ? '稳稳向前推进中 🍅' : '整装待发，准备专注 ✦');

  const head = el('div', 'st2-modal-head');
  head.appendChild(el('div', 'st2-modal-title', '今日努力打卡卡（🔒 已自动隐藏私人目标名）'));
  const btnX = el('button', 'st2-modal-x', '×');
  btnX.type = 'button';
  btnX.onclick = close;
  head.appendChild(btnX);
  card.appendChild(head);

  // 视觉预览卡
  const poster = el('div', 'st2-effort-poster');
  const pTop = el('div', 'st2-effort-top');
  pTop.append(
    el('span', 'st2-effort-brand', 'CampusSuite · 北航云自习'),
    el('span', 'st2-effort-date', dateStr),
  );
  const pHero = el('div', 'st2-effort-hero', headline);
  const pNums = el('div', 'st2-effort-grid');
  pNums.append(
    (() => { const b = el('div', 'st2-effort-stat'); b.append(el('div', 'v', `${todayDone}/${todayTarget}`), el('div', 'l', '今日番茄')); return b; })(),
    (() => { const b = el('div', 'st2-effort-stat'); b.append(el('div', 'v', formatDurationShort(todayMin)), el('div', 'l', '今日专注')); return b; })(),
    (() => { const b = el('div', 'st2-effort-stat'); b.append(el('div', 'v', `${curStreak} 天`), el('div', 'l', '连续打卡')); return b; })(),
  );
  const pTags = el('div', 'st2-effort-tags');
  if (college) pTags.appendChild(el('span', 'st2-effort-tag', `🎓 ${college}`));
  for (const tl of tagLabels) pTags.appendChild(el('span', 'st2-effort-tag', `#${tl}`));
  if (peakSlot) pTags.appendChild(el('span', 'st2-effort-tag', `⏱ 黄金时段·${peakSlot.label}`));
  if (!pTags.childNodes.length) pTags.appendChild(el('span', 'st2-effort-tag', '#自律打卡'));

  poster.append(pTop, pHero, pNums, pTags, el('div', 'st2-effort-foot', `累计专注 ${formatDurationShort(totalMin)} · 每一步都算数`));
  card.appendChild(poster);

  const shareCopy = [
    `🍅 CampusSuite 云自习打卡 · ${dateStr}`,
    `${headline}：今日完成 ${todayDone}/${todayTarget} 颗番茄（${formatDurationShort(todayMin)}）`,
    `🔥 连续自律 ${curStreak} 天 · 累计专注 ${formatDurationShort(totalMin)}`,
    tagLabels.length ? `📌 方向：${tagLabels.map((x) => `#${x}`).join(' ')}` : '',
  ].filter(Boolean).join('\n');

  const downloadPng = () => {
    try {
      const w = 720;
      const h = 440;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const c = cv.getContext('2d');
      const bg = c.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#102940');
      bg.addColorStop(0.55, '#193b59');
      bg.addColorStop(1, '#263a5c');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      // 柔和暖珊瑚与星蓝光晕
      const g1 = c.createRadialGradient(580, 90, 10, 580, 90, 240);
      g1.addColorStop(0, 'rgba(232,145,102,0.34)');
      g1.addColorStop(1, 'rgba(232,145,102,0)');
      c.fillStyle = g1;
      c.fillRect(0, 0, w, h);

      const g2 = c.createRadialGradient(130, 360, 10, 130, 360, 220);
      g2.addColorStop(0, 'rgba(101,159,226,0.28)');
      g2.addColorStop(1, 'rgba(101,159,226,0)');
      c.fillStyle = g2;
      c.fillRect(0, 0, w, h);

      // 磨砂玻璃边框
      c.strokeStyle = 'rgba(255,255,255,0.24)';
      c.lineWidth = 2;
      c.strokeRect(20, 20, w - 40, h - 40);

      c.fillStyle = 'rgba(182,226,255,0.85)';
      c.font = 'bold 20px "Microsoft YaHei", sans-serif';
      c.fillText('CampusSuite · 北航云自习打卡卡', 48, 68);
      c.fillStyle = 'rgba(255,255,255,0.62)';
      c.textAlign = 'right';
      c.fillText(dateStr, w - 48, 68);
      c.textAlign = 'left';

      c.fillStyle = '#fff5ea';
      c.font = 'bold 34px "Microsoft YaHei", sans-serif';
      c.fillText(headline, 48, 128);

      const statsArr = [
        [`${todayDone}/${todayTarget}`, '今日番茄'],
        [formatDurationShort(todayMin), '今日专注'],
        [`${curStreak} 天`, '连续打卡'],
      ];
      statsArr.forEach(([v, l], idx) => {
        const bx = 48 + idx * 212;
        c.fillStyle = 'rgba(255,255,255,0.09)';
        c.fillRect(bx, 162, 196, 114);
        c.strokeStyle = 'rgba(255,255,255,0.16)';
        c.lineWidth = 1.5;
        c.strokeRect(bx, 162, 196, 114);
        c.fillStyle = idx === 0 ? '#f6b385' : (idx === 1 ? '#8ed4ff' : '#f2cf74');
        c.font = 'bold 34px "Microsoft YaHei", sans-serif';
        c.fillText(v, bx + 18, 222);
        c.fillStyle = 'rgba(220,236,248,0.75)';
        c.font = '18px "Microsoft YaHei", sans-serif';
        c.fillText(l, bx + 18, 256);
      });

      const tagLine = [college ? `🎓 ${college}` : '', ...tagLabels.map((t) => `#${t}`), peakSlot ? `⏱ 黄金时段·${peakSlot.label}` : '']
        .filter(Boolean).join('   ');
      c.fillStyle = 'rgba(224,240,255,0.88)';
      c.font = '19px "Microsoft YaHei", sans-serif';
      c.fillText(tagLine || '#自律打卡 · 每一步都算数', 48, 326);

      c.fillStyle = 'rgba(255,255,255,0.52)';
      c.font = '17px "Microsoft YaHei", sans-serif';
      c.fillText(`累计专注 ${formatDurationShort(totalMin)} · 私人任务标题已自动脱敏保护`, 48, 386);

      const url = cv.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `CampusSuite-study-${dateStr.replace(/\./g, '')}.png`;
      a.click();
      onCopied?.('已保存高清努力打卡海报 (.png)');
    } catch {
      onCopied?.('生成图片失败，可点左侧复制文字文案');
    }
  };

  const foot = el('div', 'st2-modal-foot');
  const btnCopy = el('button', 'st2-btn secondary', '📋 复制打卡文案');
  btnCopy.type = 'button';
  btnCopy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(shareCopy);
      onCopied?.('已复制努力打卡文案，快去发给学习搭子吧～');
    } catch {
      onCopied?.('已准备好打卡文案，请手动复制');
    }
  };
  const btnDl = el('button', 'st2-btn primary', '⬇ 保存海报图片 (.png)');
  btnDl.type = 'button';
  btnDl.onclick = downloadPng;
  foot.append(btnCopy, btnDl);
  card.appendChild(foot);

  document.body.appendChild(overlay);
}
