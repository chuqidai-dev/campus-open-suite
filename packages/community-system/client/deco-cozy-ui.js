/**
 * CampusSuite 星布谷地式沉浸空间装修台 (demo3d/community/deco-cozy-ui.js)
 * - 全屏 3D 房间居主视觉 + 顶部悬浮轻操作栏 + 底部可收起悬浮家具/材质抽屉 + 选中家具浮空快捷条
 * - 逻辑与人物衣橱 100% 统一：原有全部基础家具/墙地免费开放，新增打卡/活动兑换款支持 3D 试摆、自习达标一键领取、活动兑换码解锁与保存拦截
 * - 支持「点击即摆」与「按住拖到 3D 地面精准落位」双交互
 */
import {
  CABIN_TEMPLATES,
  CLASSROOM_TEMPLATES,
  DECORATION_CATALOG,
  adaptCabinTemplateToTier,
  getRoomSizeTier,
  getTemplateById,
} from './community-templates.js';
import {
  DECO_TABS,
  DECO_COLOR_SWATCHES,
  COZY_FURNITURE_ITEMS,
  COZY_HARD_GROUPS,
  decoItemKeyOf,
  getFurnitureMeta,
  findLockedDecoInLayout,
  stripLockedDecoFromLayout,
  renderDecoItemSvg,
} from './deco-catalog.js';

function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

export function createCozyDecoController(ctx) {
  const {
    stageMount,
    api,
    showBanner,
    getStage,
    isGuest,
    isInAnyCabin,
    getRoomMeta,       // () => { title, isCabin, tierId, defaultTemplateId, landProgress, canUpgrade, onUpgrade(tier) }
    getUndoCount,
    pushUndo,
    popUndo,
    isDirty,
    setDirty,
    onSaveToCloud,
    onExit,
    clampBlueprintToTier,
  } = ctx;

  let active = false;
  let dockCollapsed = false;
  let activeTab = 'all';         // 'all' | 'seating' | 'cozy' | 'decor' | 'buaa' | 'hard' | 'themes'
  let activeHardKind = 'floor';  // 'floor' | 'wall' | 'window' | 'backfeat'
  let filterMode = 'all';        // 'all' | 'free' | 'unlock' | 'owned'
  let colorBarOpen = false;
  let redeemOpen = false;
  let redeemFeedback = { text: '', cls: '' };
  let saving = false;

  const unlockedSet = new Set();
  const claimableSet = new Set();
  let studyProgress = { completedPomodoros: 0, studyDays: 0 };
  let decoLoaded = false;

  // 根悬浮容器（挂于 3D 舞台之上，pointer-events: none 不挡 3D 旋转/拖拽）
  const root = el('div', 'sd-overlay');
  root.hidden = true;
  if (stageMount) stageMount.appendChild(root);

  // 1) 顶部轻玻璃操作栏
  const topBar = el('div', 'sd-top-bar');
  const topLeft = el('div', 'sd-top-left');
  const topRight = el('div', 'sd-top-right');
  topBar.append(topLeft, topRight);

  // 折叠式活动兑换码浮条
  const redeemPop = el('div', 'sd-redeem-pop');
  redeemPop.hidden = true;

  // 2) 底部悬浮堆叠区（未解锁试摆警示条 + 选中家具浮空条 + 星布谷地底部抽屉）
  const bottomStack = el('div', 'sd-bottom-stack');
  const lockBanner = el('div', 'sd-lock-banner');
  lockBanner.hidden = true;
  const selBar = el('div', 'sd-sel-bar');
  selBar.hidden = true;
  const dockWrap = el('div', 'sd-dock-wrap');
  bottomStack.append(lockBanner, selBar, dockWrap);

  root.append(topBar, redeemPop, bottomStack);

  // 拖拽幽灵标（从底栏按住家具卡片拖到 3D 地面时跟随手指/鼠标）
  let dragGhost = null;
  const clearDragGhost = () => {
    if (dragGhost) { dragGhost.remove(); dragGhost = null; }
  };

  const isItemOwned = (kind, id, obtainType) => {
    if (!obtainType || obtainType === 'free') return true;
    return unlockedSet.has(decoItemKeyOf(kind, id));
  };

  const isItemClaimable = (kind, id) => {
    const key = decoItemKeyOf(kind, id);
    if (unlockedSet.has(key)) return false;
    return claimableSet.has(key);
  };

  const getCurrentDraft = () => {
    const st = getStage?.();
    return st?.getDraftLayout ? st.getDraftLayout() : null;
  };

  const getLockedInDraft = () => findLockedDecoInLayout(getCurrentDraft(), unlockedSet);

  async function refreshDecoEntitlements() {
    if (isGuest?.()) {
      decoLoaded = true;
      render();
      return;
    }
    try {
      const r = await api('/api/deco');
      if (r?.ok) {
        decoLoaded = true;
        unlockedSet.clear();
        (r.unlockedKeys || []).forEach((k) => unlockedSet.add(k));
        claimableSet.clear();
        (r.claimableKeys || []).forEach((k) => claimableSet.add(k));
        if (r.progress) studyProgress = r.progress;
        render();
      }
    } catch {
      decoLoaded = true;
      render();
    }
  }

  async function handleClaim(kind, item) {
    if (isGuest?.()) {
      showBanner?.('请先登录后领取自习家装奖励');
      return;
    }
    const key = decoItemKeyOf(kind, item.id);
    try {
      const r = await api('/api/deco/claim', { itemKey: key });
      if (r?.ok) {
        unlockedSet.clear();
        (r.unlockedKeys || []).forEach((k) => unlockedSet.add(k));
        claimableSet.clear();
        (r.claimableKeys || []).forEach((k) => claimableSet.add(k));
        if (r.progress) studyProgress = r.progress;
        showBanner?.(`已免费解锁「${item.name}」！`);
        // 自动体验摆放/套用
        if (kind === 'furn') placeFurnitureNow(item);
        else applyHardStyleNow(kind === 'floor' ? 'floorStyle' : 'wallStyle', kind, item);
      }
    } catch (e) {
      showBanner?.(e.message || '领取失败');
    }
  }

  function placeFurnitureNow(item, clientPos = null) {
    const st = getStage?.();
    if (!st) return;
    pushUndo?.();
    let res = null;
    if (clientPos && st.dropWarehouseItemAtClientPos) {
      res = st.dropWarehouseItemAtClientPos({ kind: 'standard', type: item.id }, clientPos.x, clientPos.y);
      if (res?.outside) {
        const added = st.addDecorationItem(item.id);
        res = added ? { ok: true, item: added } : { ok: false, error: '当前空间家具数量已达上限（48 件）' };
      }
    } else {
      const added = st.addDecorationItem(item.id);
      res = added ? { ok: true, item: added } : { ok: false, error: '当前空间家具数量已达上限（48 件）' };
    }
    if (!res?.ok) {
      showBanner?.(res?.error || '放置失败');
      return;
    }
    setDirty?.(true);
    const owned = isItemOwned('furn', item.id, item.obtainType);
    showBanner?.(owned ? `已摆放「${item.name}」，可拖动位置或旋转方向` : `正在试摆「${item.name}」（${item.obtainLabel || '需兑换解锁'}）`);
    render();
  }

  function applyHardStyleNow(shellKey, kind, item) {
    const st = getStage?.();
    if (!st) return;
    pushUndo?.();
    st.updateShellDraft?.({ [shellKey]: item.id });
    setDirty?.(true);
    const owned = isItemOwned(kind, item.id, item.obtainType);
    showBanner?.(owned ? `已更换「${item.name}」` : `正在试看「${item.name}」（${item.obtainLabel || '需兑换解锁'}）`);
    render();
  }

  function applyThemeNow(tpl) {
    const st = getStage?.();
    if (!st || !tpl) return;
    const meta = getRoomMeta?.() || {};
    const targetTier = meta.tierId || (meta.isCabin ? 'XS' : 'M');
    const adapted = meta.isCabin
      ? adaptCabinTemplateToTier(tpl, targetTier)
      : { items: (tpl.defaultItems || []).map((x) => ({ ...x })), zones: Array.isArray(tpl.defaultZones) ? tpl.defaultZones.map((z) => ({ ...z })) : [] };
    pushUndo?.();
    const rawLay = {
      templateId: tpl.id,
      sizeTier: targetTier,
      slogan: '',
      ...(tpl.defaultShell ? { shell: { ...tpl.defaultShell } } : {}),
      ...(adapted.zones.length ? { zones: adapted.zones } : {}),
      items: adapted.items,
    };
    const lay = clampBlueprintToTier ? clampBlueprintToTier(rawLay, targetTier, meta.isCabin ? 'cabin' : 'hall') : rawLay;
    st.applyClassroomBlueprint(lay);
    setDirty?.(true);
    showBanner?.(`已套用整屋主题「${tpl.name}」，满意后点右上角保存装修`);
    render();
  }

  function renderTopBar() {
    topLeft.textContent = '';
    topRight.textContent = '';
    const meta = getRoomMeta?.() || {};
    const draft = getCurrentDraft();
    const itemCnt = (draft?.items?.length || 0) + (draft?.customProps?.length || 0);
    const tierObj = getRoomSizeTier(draft?.sizeTier || meta.tierId || 'XS', meta.isCabin ? 'cabin' : 'hall');
    const locked = getLockedInDraft();
    const dirty = Boolean(isDirty?.());

    const btnExit = el('button', 'sd-top-btn is-exit', '← 退出装修');
    btnExit.type = 'button';
    btnExit.onclick = () => onExit?.();

    const titlePill = el('div', 'sd-room-pill');
    titlePill.append(
      el('span', 'sd-room-name', meta.title || (meta.isCabin ? '我的小屋装修' : '自习室装修')),
      el('span', 'sd-room-cap', `${tierObj.id} · ${itemCnt}/48件`),
    );

    topLeft.append(btnExit, titlePill);
    if (meta.isCabin) {
      const st = getStage?.();
      const curMood = st?.getCabinLightOverride?.() || 'auto';
      const moodMeta = {
        auto:   { lbl: '氛围光：主题', next: 'day' },
        day:    { lbl: '氛围光：暖阳', next: 'sunset' },
        sunset: { lbl: '氛围光：黄昏', next: 'night' },
        night:  { lbl: '氛围光：夜灯', next: 'auto' },
      }[curMood] || { lbl: '氛围光：主题', next: 'day' };
      const btnMood = el('button', `sd-top-btn${curMood !== 'auto' ? ' active' : ''}`, moodMeta.lbl);
      btnMood.type = 'button';
      btnMood.title = '切换小屋氛围光效（主题默认 / 午后暖阳 / 暮色黄昏 / 深夜台灯）';
      btnMood.onclick = () => {
        st?.setCabinLightOverride?.(moodMeta.next);
        renderTopBar();
      };
      topLeft.appendChild(btnMood);
    }
    if (meta.canUpgrade && meta.unlockedTier && typeof meta.onUpgrade === 'function') {
      const upBtn = el('button', 'sd-top-btn is-upgrade', `升级 ${meta.unlockedTier}`);
      upBtn.type = 'button';
      upBtn.onclick = () => meta.onUpgrade(meta.unlockedTier);
      topLeft.appendChild(upBtn);
    }

    const statPill = el(
      'span',
      'sd-stat-pill',
      isGuest?.()
        ? '基础家具全部免费'
        : (decoLoaded ? `自习 ${studyProgress.completedPomodoros} 番茄 · ${studyProgress.studyDays} 天` : '同步家装中...'),
    );

    const btnRedeem = el('button', `sd-top-btn is-redeem${redeemOpen ? ' active' : ''}`, '活动兑换码');
    btnRedeem.type = 'button';
    btnRedeem.onclick = () => {
      if (isGuest?.()) {
        showBanner?.('请先登录后使用活动家装兑换码');
        return;
      }
      redeemOpen = !redeemOpen;
      if (!redeemOpen) redeemFeedback = { text: '', cls: '' };
      renderRedeemPop();
      renderTopBar();
    };

    const undoCnt = Number(getUndoCount?.() || 0);
    const btnUndo = el('button', 'sd-top-btn', undoCnt ? `撤销(${undoCnt})` : '撤销');
    btnUndo.type = 'button';
    btnUndo.disabled = undoCnt <= 0;
    btnUndo.onclick = () => {
      const prev = popUndo?.();
      if (!prev) return;
      getStage?.()?.applyClassroomBlueprint(prev);
      setDirty?.(true);
      render();
    };

    const btnReset = el('button', 'sd-top-btn', '恢复默认');
    btnReset.type = 'button';
    btnReset.onclick = () => {
      const tpl = getTemplateById(meta.defaultTemplateId || 'cozy_wood_home');
      applyThemeNow(tpl);
    };

    const btnSave = el('button', `sd-top-btn is-save${dirty && !locked.length ? ' pulse' : ''}`, locked.length ? '含未解锁试摆' : (saving ? '保存中...' : (dirty ? '保存装修' : '已保存')));
    btnSave.type = 'button';
    btnSave.disabled = saving || locked.length > 0;
    btnSave.onclick = async () => {
      if (locked.length) return;
      saving = true;
      renderTopBar();
      try {
        const ok = await onSaveToCloud?.();
        if (ok) showBanner?.(meta.isCabin ? '小屋装修已保存到云端！' : '公共自习室装修已保存到云端！');
      } catch (e) {
        showBanner?.(e.message || '保存装修失败');
      } finally {
        saving = false;
        render();
      }
    };

    topRight.append(statPill, btnRedeem, btnUndo, btnReset, btnSave);
  }

  function renderRedeemPop() {
    if (!redeemOpen) {
      redeemPop.hidden = true;
      redeemPop.textContent = '';
      return;
    }
    redeemPop.hidden = false;
    redeemPop.textContent = '';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'sd-redeem-inp';
    inp.placeholder = '输入校园活动家装兑换码（如 HOME-XXXX）';
    inp.maxLength = 32;
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    const go = el('button', 'sd-redeem-go', '立即兑换');
    go.type = 'button';
    const msg = el('span', `sd-redeem-msg${redeemFeedback.cls ? ' ' + redeemFeedback.cls : ''}`, redeemFeedback.text || '');
    const closeBtn = el('button', 'sd-redeem-x', '×');
    closeBtn.type = 'button';
    closeBtn.onclick = () => { redeemOpen = false; redeemFeedback = { text: '', cls: '' }; renderRedeemPop(); renderTopBar(); };

    go.onclick = async () => {
      const code = inp.value.trim();
      if (!code) {
        redeemFeedback = { text: '请输入兑换码', cls: 'err' };
        msg.textContent = redeemFeedback.text;
        msg.className = 'sd-redeem-msg err';
        return;
      }
      go.disabled = true;
      msg.textContent = '验证中...';
      msg.className = 'sd-redeem-msg';
      try {
        const r = await api('/api/deco/redeem', { code });
        if (r?.ok) {
          unlockedSet.clear();
          (r.unlockedKeys || []).forEach((k) => unlockedSet.add(k));
          claimableSet.clear();
          (r.claimableKeys || []).forEach((k) => claimableSet.add(k));
          inp.value = '';
          redeemFeedback = { text: `已永久解锁「${r.itemName || r.itemKey}」！`, cls: 'ok' };
          showBanner?.(redeemFeedback.text);
          render();
        }
      } catch (e) {
        redeemFeedback = { text: e.message || '兑换失败', cls: 'err' };
        msg.textContent = redeemFeedback.text;
        msg.className = 'sd-redeem-msg err';
      } finally {
        go.disabled = false;
      }
    };
    redeemPop.append(inp, go, msg, closeBtn);
  }

  function renderLockBanner() {
    const locked = getLockedInDraft();
    if (!locked.length) {
      lockBanner.hidden = true;
      lockBanner.textContent = '';
      return;
    }
    lockBanner.hidden = false;
    lockBanner.textContent = '';
    const desc = locked.map((x) => `${x.name}（${x.obtainLabel}）`).join('、');
    const txt = el('span', 'sd-lock-txt', `正在试摆未解锁家装：${desc}`);
    const btnStrip = el('button', 'sd-strip-btn', '收回未解锁试摆');
    btnStrip.type = 'button';
    btnStrip.onclick = () => {
      const st = getStage?.();
      const draft = getCurrentDraft();
      if (!st || !draft) return;
      pushUndo?.();
      const cleaned = stripLockedDecoFromLayout(draft, unlockedSet);
      st.applyClassroomBlueprint(cleaned);
      setDirty?.(true);
      showBanner?.('已收回全部未解锁试摆家装，现在可以直接保存装修');
      render();
    };
    lockBanner.append(txt, btnStrip);
  }

  function renderSelectedBar() {
    const st = getStage?.();
    const selObj = st?.getSelectedDecoObj ? st.getSelectedDecoObj() : null;
    if (!selObj) {
      selBar.hidden = true;
      selBar.textContent = '';
      colorBarOpen = false;
      return;
    }
    selBar.hidden = false;
    selBar.textContent = '';

    const name = selObj.isCustomProp
      ? (selObj.name || '定制摆件')
      : (getFurnitureMeta(selObj.type)?.name || DECORATION_CATALOG.find((d) => d.type === selObj.type)?.name || '家具');
    const deg = ((Math.round(((Number(selObj.rot) || 0) * 180) / Math.PI) % 360) + 360) % 360;

    const mainRow = el('div', 'sd-sel-row');
    mainRow.appendChild(el('span', 'sd-sel-name', `${name} · ${deg}°`));

    const mk = (lbl, fn, cls = 'sd-sel-btn', title = '') => {
      const b = el('button', cls, lbl);
      b.type = 'button';
      if (title) b.title = title;
      b.onclick = fn;
      return b;
    };

    mainRow.append(
      mk('↶ 左转', () => { pushUndo?.(); st.rotateSelectedDeco(-Math.PI / 2); setDirty?.(true); render(); }, 'sd-sel-btn primary', '逆时针旋转 90°'),
      mk('↷ 右转', () => { pushUndo?.(); st.rotateSelectedDeco(Math.PI / 2); setDirty?.(true); render(); }, 'sd-sel-btn primary', '顺时针旋转 90°'),
      mk('45°', () => { pushUndo?.(); st.rotateSelectedDeco(Math.PI / 4); setDirty?.(true); render(); }),
      mk('←', () => { pushUndo?.(); st.moveSelectedDeco(-1, 0, 0.25); setDirty?.(true); renderTopBar(); }),
      mk('↑', () => { pushUndo?.(); st.moveSelectedDeco(0, 1, 0.25); setDirty?.(true); renderTopBar(); }),
      mk('↓', () => { pushUndo?.(); st.moveSelectedDeco(0, -1, 0.25); setDirty?.(true); renderTopBar(); }),
      mk('→', () => { pushUndo?.(); st.moveSelectedDeco(1, 0, 0.25); setDirty?.(true); renderTopBar(); }),
    );
    if (!selObj.isCustomProp && st.setSelectedDecoColor) {
      mainRow.appendChild(mk('改色', () => { colorBarOpen = !colorBarOpen; renderSelectedBar(); }, `sd-sel-btn${colorBarOpen ? ' primary' : ''}`));
    }
    mainRow.append(
      mk('收回', () => { pushUndo?.(); st.deleteSelectedDeco(); setDirty?.(true); render(); }, 'sd-sel-btn danger', '从房间收回该家具'),
      mk('×', () => { st.selectDecoById?.(null); render(); }, 'sd-sel-btn', '取消选中'),
    );
    selBar.appendChild(mainRow);

    if (colorBarOpen && !selObj.isCustomProp && st.setSelectedDecoColor) {
      const cRow = el('div', 'sd-sel-colors');
      const curCol = String(selObj.color || '').toLowerCase();
      const bOrig = el('button', `sd-col-reset${!curCol ? ' on' : ''}`, '原色');
      bOrig.type = 'button';
      bOrig.onclick = () => { pushUndo?.(); st.setSelectedDecoColor(''); setDirty?.(true); render(); };
      cRow.appendChild(bOrig);
      for (const sw of DECO_COLOR_SWATCHES) {
        const b = el('button', `sd-col-dot${curCol === sw.hex.toLowerCase() ? ' on' : ''}`);
        b.type = 'button';
        b.title = sw.name;
        b.style.background = sw.hex;
        b.onclick = () => { pushUndo?.(); st.setSelectedDecoColor(sw.hex); setDirty?.(true); render(); };
        cRow.appendChild(b);
      }
      selBar.appendChild(cRow);
    }
  }

  function buildStatusBadge(kind, item) {
    const owned = isItemOwned(kind, item.id, item.obtainType);
    const claimable = isItemClaimable(kind, item.id);
    if (claimable) return { text: '可领取', cls: 'is-claim', claimable: true, owned: false };
    if (!owned) {
      if (item.obtainType === 'study_tomato') {
        const req = item.unlockReq?.count || 5;
        return { text: `🔒 番茄 ${Math.min(req, studyProgress.completedPomodoros)}/${req}`, cls: 'is-study', claimable: false, owned: false };
      }
      if (item.obtainType === 'study_days') {
        const req = item.unlockReq?.count || 2;
        return { text: `🔒 打卡 ${Math.min(req, studyProgress.studyDays)}/${req}天`, cls: 'is-study', claimable: false, owned: false };
      }
      return { text: '🔒 活动兑换', cls: 'is-event', claimable: false, owned: false };
    }
    if (item.obtainType !== 'free') return { text: '已解锁', cls: 'is-owned', claimable: false, owned: true };
    return { text: '免费', cls: 'is-free', claimable: false, owned: true };
  }

  function renderDock() {
    dockWrap.textContent = '';
    dockWrap.classList.toggle('is-collapsed', dockCollapsed);

    // 居中收起/展开小把手（星布谷地经典交互，随时收起欣赏全屏小屋）
    const handle = el('button', 'sd-dock-handle', dockCollapsed ? '▴ 展开家具与硬装栏' : '▾ 收起家具栏');
    handle.type = 'button';
    handle.onclick = () => { dockCollapsed = !dockCollapsed; renderDock(); };
    dockWrap.appendChild(handle);
    if (dockCollapsed) return;

    const dock = el('div', 'sd-dock');

    // 1) 顶层分类页签 + 筛选胶囊
    const bar = el('div', 'sd-dock-bar');
    const tabRow = el('div', 'sd-tabs');
    for (const t of DECO_TABS) {
      const b = el('button', `sd-tab${activeTab === t.id ? ' on' : ''}`);
      b.type = 'button';
      b.dataset.decoTab = t.id;
      b.appendChild(el('span', null, t.label));
      // 若该分类下有可免费领取的打卡奖励，亮起小金点
      let hasClaim = false;
      if (t.id === 'hard') {
        hasClaim = COZY_HARD_GROUPS.some((g) => g.items.some((it) => isItemClaimable(g.kind, it.id)));
      } else if (t.id !== 'themes') {
        const list = t.id === 'all' ? COZY_FURNITURE_ITEMS : COZY_FURNITURE_ITEMS.filter((x) => x.cat === t.id);
        hasClaim = list.some((it) => isItemClaimable('furn', it.id));
      }
      if (hasClaim) b.appendChild(el('span', 'sd-tab-dot'));
      b.onclick = () => { activeTab = t.id; renderDock(); };
      tabRow.appendChild(b);
    }

    const filterRow = el('div', 'sd-filters');
    if (activeTab !== 'themes') {
      for (const [fid, flbl] of [['all', '全部'], ['free', '免费'], ['unlock', '打卡/活动'], ['owned', '已拥有']]) {
        const fb = el('button', `sd-filter-pill${filterMode === fid ? ' on' : ''}`, flbl);
        fb.type = 'button';
        fb.dataset.filter = fid;
        fb.onclick = () => { filterMode = fid; renderDock(); };
        filterRow.appendChild(fb);
      }
    }
    bar.append(tabRow, filterRow);
    dock.appendChild(bar);

    // 2) 内容区：硬装子分类 / 家具横向货架 / 整屋主题货架
    if (activeTab === 'hard') {
      const subBar = el('div', 'sd-hard-sub');
      for (const grp of COZY_HARD_GROUPS) {
        const sb = el('button', `sd-sub-pill${activeHardKind === grp.kind ? ' on' : ''}`, grp.label);
        sb.type = 'button';
        sb.dataset.hardKind = grp.kind;
        sb.onclick = () => { activeHardKind = grp.kind; renderDock(); };
        subBar.appendChild(sb);
      }
      // 室内 / 纯室外模式切换
      const draft = getCurrentDraft();
      const curSpace = draft?.shell?.spaceMode === 'open_air' ? 'open_air' : 'indoor';
      const spaceToggle = el('button', 'sd-sub-pill is-space', curSpace === 'open_air' ? '当前：纯室外 · 切室内' : '当前：室内 · 切纯室外');
      spaceToggle.type = 'button';
      spaceToggle.onclick = () => {
        const st = getStage?.();
        if (!st) return;
        pushUndo?.();
        const nextMode = curSpace === 'open_air' ? 'indoor' : 'open_air';
        st.updateShellDraft?.({ spaceMode: nextMode, ...(nextMode === 'open_air' ? { floorStyle: 'street_asphalt' } : { floorStyle: 'oak_planks' }) });
        setDirty?.(true);
        render();
      };
      subBar.appendChild(spaceToggle);
      dock.appendChild(subBar);

      const grp = COZY_HARD_GROUPS.find((g) => g.kind === activeHardKind) || COZY_HARD_GROUPS[0];
      const tplDefShell = getTemplateById(draft?.templateId || getStage?.()?.getDebugInfo?.()?.templateId || '')?.defaultShell || null;
      const curVal = draft?.shell?.[grp.shellKey] || tplDefShell?.[grp.shellKey] || grp.items[0].id;
      const shelf = el('div', 'sd-shelf');
      const items = grp.items.filter((it) => {
        const owned = isItemOwned(grp.kind, it.id, it.obtainType);
        if (filterMode === 'free') return it.obtainType === 'free';
        if (filterMode === 'unlock') return it.obtainType !== 'free';
        if (filterMode === 'owned') return owned;
        return true;
      });
      for (const it of items) {
        const activeOn = curVal === it.id;
        const stInfo = buildStatusBadge(grp.kind, it);
        const card = el('div', `sd-card${activeOn ? ' on' : ''}${!stInfo.owned ? ' is-locked' : ''}${stInfo.claimable ? ' is-claimable' : ''}`);
        card.dataset.decoKind = grp.kind;
        card.dataset.decoId = it.id;
        const mainBtn = el('button', 'sd-card-main');
        mainBtn.type = 'button';
        const sw = el('div', 'sd-mat-swatch');
        sw.style.background = it.swatchBg || `linear-gradient(135deg, ${it.swatch[0]} 52%, ${it.swatch[1]} 52%)`;
        const nm = el('div', 'sd-card-name', it.name);
        const bd = el('div', `sd-card-badge ${activeOn ? (stInfo.owned ? 'is-on' : 'is-try') : stInfo.cls}`, activeOn ? (stInfo.owned ? '使用中' : '试看中') : stInfo.text);
        mainBtn.append(sw, nm, bd);
        mainBtn.onclick = () => applyHardStyleNow(grp.shellKey, grp.kind, it);
        card.appendChild(mainBtn);
        if (stInfo.claimable) {
          const cb = el('button', 'sd-claim-btn', '立即领取');
          cb.type = 'button';
          cb.onclick = (e) => { e.stopPropagation(); handleClaim(grp.kind, it); };
          card.appendChild(cb);
        }
        shelf.appendChild(card);
      }
      dock.appendChild(shelf);
    } else if (activeTab === 'themes') {
      const meta = getRoomMeta?.() || {};
      const list = meta.isCabin ? CABIN_TEMPLATES : CLASSROOM_TEMPLATES;
      const draft = getCurrentDraft();
      const shelf = el('div', 'sd-shelf is-themes');
      for (const tpl of list) {
        const isCur = draft?.templateId === tpl.id;
        const card = el('button', `sd-theme-card${isCur ? ' on' : ''}`);
        card.type = 'button';
        card.dataset.themeId = tpl.id;
        if (tpl.desc) card.title = tpl.desc;
        const banner = el('div', 'sd-theme-bg');
        banner.style.background = tpl.previewBg || 'linear-gradient(135deg, #2b5478, #58b4dc)';
        banner.appendChild(el('span', 'sd-theme-badge', tpl.badge || '免费主题'));
        const nm = el('div', 'sd-theme-name', tpl.name);
        const sub = el('div', 'sd-theme-sub', `${(tpl.defaultItems || []).length} 件家具 · 免费整屋套用`);
        card.append(banner, nm, sub);
        card.onclick = () => applyThemeNow(tpl);
        shelf.appendChild(card);
      }
      dock.appendChild(shelf);
    } else {
      const shelf = el('div', 'sd-shelf');
      const draft = getCurrentDraft();
      const placedCounts = new Map();
      for (const p of (draft?.items || [])) {
        placedCounts.set(p.type, (placedCounts.get(p.type) || 0) + 1);
      }
      const list = COZY_FURNITURE_ITEMS.filter((it) => {
        if (activeTab !== 'all' && it.cat !== activeTab) return false;
        const owned = isItemOwned('furn', it.id, it.obtainType);
        if (filterMode === 'free') return it.obtainType === 'free';
        if (filterMode === 'unlock') return it.obtainType !== 'free';
        if (filterMode === 'owned') return owned;
        return true;
      });
      if (!list.length) {
        shelf.appendChild(el('div', 'sd-empty-tip', '当前筛选条件下暂无家具，切换「全部」查看全部款式'));
      }
      for (const it of list) {
        const cnt = placedCounts.get(it.id) || 0;
        const stInfo = buildStatusBadge('furn', it);
        const card = el('div', `sd-card${cnt > 0 ? ' has-placed' : ''}${!stInfo.owned ? ' is-locked' : ''}${stInfo.claimable ? ' is-claimable' : ''}`);
        card.dataset.decoKind = 'furn';
        card.dataset.decoId = it.id;

        const mainBtn = el('button', 'sd-card-main');
        mainBtn.type = 'button';
        mainBtn.title = `${it.name}（点击摆放，或按住拖到 3D 地面）`;
        const ico = el('div', 'sd-card-ico');
        ico.appendChild(renderDecoItemSvg(it));
        if (cnt > 0) ico.appendChild(el('span', 'sd-placed-cnt', `×${cnt}`));
        const nm = el('div', 'sd-card-name', it.name);
        const bd = el('div', `sd-card-badge ${!stInfo.owned && cnt > 0 ? 'is-try' : stInfo.cls}`, !stInfo.owned && cnt > 0 ? '试摆中' : stInfo.text);
        mainBtn.append(ico, nm, bd);

        // 支持「短按直接摆放」+「按住往上拖到 3D 地面精准放置」
        let downX = 0;
        let downY = 0;
        let dragged = false;
        mainBtn.addEventListener('pointerdown', (ev) => {
          if (ev.button && ev.button !== 0) return;
          downX = ev.clientX;
          downY = ev.clientY;
          dragged = false;
          const onMove = (mv) => {
            const dist = Math.hypot(mv.clientX - downX, mv.clientY - downY);
            if (!dragged && dist > 16 && mv.clientY < downY - 12) {
              dragged = true;
              clearDragGhost();
              dragGhost = el('div', 'sd-drag-ghost', `放置：${it.name}`);
              document.body.appendChild(dragGhost);
            }
            if (dragged && dragGhost) {
              dragGhost.style.left = `${mv.clientX}px`;
              dragGhost.style.top = `${mv.clientY - 18}px`;
            }
          };
          const onUp = (up) => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            clearDragGhost();
            if (dragged) {
              placeFurnitureNow(it, { x: up.clientX, y: up.clientY });
            }
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });
        mainBtn.onclick = () => {
          if (dragged) { dragged = false; return; }
          placeFurnitureNow(it);
        };

        card.appendChild(mainBtn);
        if (stInfo.claimable) {
          const cb = el('button', 'sd-claim-btn', '立即领取');
          cb.type = 'button';
          cb.onclick = (e) => { e.stopPropagation(); handleClaim('furn', it); };
          card.appendChild(cb);
        }
        shelf.appendChild(card);
      }
      dock.appendChild(shelf);
    }

    dockWrap.appendChild(dock);
  }

  function render() {
    if (!active) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    renderTopBar();
    renderRedeemPop();
    renderLockBanner();
    renderSelectedBar();
    renderDock();
  }

  function open(opts = {}) {
    active = true;
    dockCollapsed = false;
    redeemOpen = false;
    redeemFeedback = { text: '', cls: '' };
    colorBarOpen = false;
    if (opts && typeof opts.tab === 'string' && DECO_TABS.some((t) => t.id === opts.tab)) {
      activeTab = opts.tab;
    }
    render();
    refreshDecoEntitlements();
  }

  function close() {
    active = false;
    redeemOpen = false;
    redeemFeedback = { text: '', cls: '' };
    colorBarOpen = false;
    clearDragGhost();
    root.hidden = true;
  }

  return {
    open,
    close,
    render,
    isActive: () => active,
    refreshEntitlements: refreshDecoEntitlements,
    getLockedItems: getLockedInDraft,
    dispose: () => { clearDragGhost(); root.remove(); },
  };
}
