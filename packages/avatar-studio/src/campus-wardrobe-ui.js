/**
 * CampusSuite 奇迹暖暖式分部位自由换装界面 (demo3d/ui/campus-wardrobe-ui.js)
 * - 左侧：可 360° 拖动旋转的实时 3D 换装展台 + 正/侧/背快速视角 + 走/站切换 + 已穿戴单品芯片 + 随机/还原
 * - 右侧：9 大分类页签（套装/发型/头饰/上衣/下装/鞋履/眼饰/颈饰/背包）+ 像素图标单品卡片网格 + 分部位 30 色盘 + 眼型选择
 * - 支持全员免费基础服饰直接自由搭配，以及未来自习打卡领取 / 校园活动兑换码解锁与试穿预览
 */
import { CAMPUS_COLOR_PALETTE } from './character.js';
import {
  WARDROBE_SLOTS,
  WARDROBE_EQUIP_SLOTS,
  WARDROBE_ITEMS,
  WARDROBE_PRESET_SETS,
  EYE_STYLE_OPTIONS,
  getWardrobeItem,
  itemKeyOf,
  normalizeWardrobeState,
  wardrobeFromLegacyOutfit,
  resolveCharacterCfgFromWardrobe,
  renderWardrobeItemSvg,
} from './wardrobe-catalog.js';

function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

const SLOT_LABELS = Object.fromEntries(WARDROBE_SLOTS.map((s) => [s.id, s.label]));
const COLOR_KEYS_BY_SLOT = Object.fromEntries(WARDROBE_SLOTS.filter((s) => s.colorKey).map((s) => [s.id, s.colorKey]));

export function renderCampusWardrobeModal(container, ctx) {
  const {
    currentOutfit,
    hasServerSession,
    isGuestMode,
    apiAvailable,
    api,
    headerEl,
    onModalCleanup,
    mount3DHumanPreview,
    encodeOutfitToSkinCanvas,
    player,
    saveAndSyncOutfit,
    showProfile,
    showAvatar,
    backToProfileBtn,
    closeModal,
    showBanner,
    cw = 16,
    ch = 32,
  } = ctx;

  container.classList.add('wide', 'pf-wd-modal');
  const closeX = el('button', 'wd-close-x', '×');
  closeX.type = 'button';
  closeX.setAttribute('aria-label', '关闭');
  closeX.onclick = closeModal;
  container.appendChild(closeX);

  let draftW = wardrobeFromLegacyOutfit(currentOutfit);
  let draftCfg = resolveCharacterCfgFromWardrobe(draftW);
  let activeTab = 'top'; // 默认停在最直观的「上衣」，也可一键切套装/头饰/背包等
  let saved = false;
  let pvHandle = null;
  let activeAngle = 'front'; // 'front' | 'back'

  // 拥有权与自习进度状态（免费单品立即全拥有，登录后异步拉取 /api/wardrobe 同步打卡与兑换解锁）
  const unlockedSet = new Set();
  const claimableSet = new Set();
  let studyProgress = { completedPomodoros: 0, studyDays: 0 };
  let wardrobeLoaded = false;

  onModalCleanup(() => {
    if (!saved) player.setOutfit(currentOutfit);
  });

  const isOwned = (slot, itemId) => {
    const meta = getWardrobeItem(slot, itemId);
    if (!meta || meta.obtainType === 'free') return true;
    return unlockedSet.has(itemKeyOf(slot, itemId));
  };

  const isClaimable = (slot, itemId) => {
    const key = itemKeyOf(slot, itemId);
    if (unlockedSet.has(key)) return false;
    return claimableSet.has(key);
  };

  const getEquippedLockedItems = () => {
    const list = [];
    for (const slot of WARDROBE_EQUIP_SLOTS) {
      const id = draftW[slot];
      if (!isOwned(slot, id)) {
        const meta = getWardrobeItem(slot, id);
        if (meta) list.push({ slot, itemId: id, itemKey: itemKeyOf(slot, id), meta });
      }
    }
    return list;
  };

  // ==================== 整体左右布局 ====================
  const layout = el('div', 'wd-layout');

  // ---- 左栏：360° 可旋转 3D 展示台 ----
  const stageCol = el('div', 'wd-stage-col');
  const stageBox = el('div', 'wd-stage-box');
  const stageHint = el('div', 'wd-stage-hint', '拖动旋转 360°');
  const stage3d = el('div', 'wd-stage-3d');
  stageBox.append(stage3d, stageHint);
  stageCol.append(stageBox);

  // ---- 右栏：9 大分类页签 + 单品网格 + 配色盘 ----
  const rightCol = el('div', 'wd-right-col');
  const catTabs = el('div', 'wd-cat-tabs');
  const catBtns = {};
  for (const s of WARDROBE_SLOTS) {
    const b = el('button', `wd-cat-tab${s.id === activeTab ? ' on' : ''}`);
    b.type = 'button';
    b.dataset.slot = s.id;
    const lbl = el('span', 'wd-cat-lbl', s.short);
    const dot = el('span', 'wd-cat-dot');
    b.append(lbl, dot);
    b.onclick = () => {
      activeTab = s.id;
      if (s.id === 'back' && activeAngle === 'front') {
        // 切到「背包」页签时自动轻转至背面偏侧，方便直观欣赏背包效果！
        activeAngle = 'back';
        if (pvHandle?.setYaw) pvHandle.setYaw(Math.PI - 0.35);
      } else if ((s.id === 'face' || s.id === 'neck' || s.id === 'hair' || s.id === 'headwear') && activeAngle === 'back') {
        activeAngle = 'front';
        if (pvHandle?.setYaw) pvHandle.setYaw(0);
      }
      renderRightPanel();
    };
    catBtns[s.id] = { btn: b, dot };
    catTabs.appendChild(b);
  }

  // 槽位信息条 + 未来活动兑换码入口
  const slotBar = el('div', 'wd-slot-bar');
  const slotTitle = el('div', 'wd-slot-title');
  const slotRight = el('div', 'wd-slot-right');
  const studyStatPill = el('span', 'wd-study-pill');
  const btnRedeemToggle = el('button', 'wd-mini-action', '活动兑换码');
  btnRedeemToggle.type = 'button';
  slotRight.append(studyStatPill, btnRedeemToggle);
  slotBar.append(slotTitle, slotRight);

  // 折叠式活动兑换码输入条
  const redeemBar = el('div', 'wd-redeem-bar');
  redeemBar.hidden = true;
  const redeemInput = document.createElement('input');
  redeemInput.type = 'text';
  redeemInput.className = 'wd-redeem-input';
  redeemInput.placeholder = '输入校园活动服饰兑换码（如 BUAA-XXXX）';
  redeemInput.maxLength = 32;
  const redeemGo = el('button', 'wd-redeem-btn', '立即兑换');
  redeemGo.type = 'button';
  const redeemMsg = el('div', 'wd-redeem-msg');
  const redeemRow = el('div', 'wd-redeem-row');
  redeemRow.append(redeemInput, redeemGo);
  redeemBar.append(redeemRow, redeemMsg);

  btnRedeemToggle.onclick = () => {
    if (!hasServerSession || isGuestMode()) {
      showBanner('请先登录后使用活动服饰兑换码');
      return;
    }
    redeemBar.hidden = !redeemBar.hidden;
    if (!redeemBar.hidden) redeemInput.focus();
  };

  // 单品卡片网格
  const itemGrid = el('div', 'wd-item-grid');

  // 底部上下文配色盘 + 眼型选择
  const colorPanel = el('div', 'wd-color-panel');

  rightCol.append(catTabs, slotBar, redeemBar, itemGrid, colorPanel);
  layout.append(stageCol, rightCol);
  container.appendChild(layout);

  // 未解锁试穿提示横幅
  const lockBanner = el('div', 'wd-lock-banner');
  lockBanner.hidden = true;
  const lockBannerTxt = el('span', 'wd-lock-txt');
  const btnStripLocked = el('button', 'wd-strip-btn', '卸下未解锁配件');
  btnStripLocked.type = 'button';
  lockBanner.append(lockBannerTxt, btnStripLocked);
  container.appendChild(lockBanner);

  // 底部操作按钮
  const msg = el('div', 'msg');
  const saveBtn = el('button', 'primary', '保存着装');
  saveBtn.type = 'button';
  const actions = el('div', 'pf-actions');
  if (hasServerSession && !isGuestMode()) {
    const avatarBgBtn = el('button', null, '证件照底色');
    avatarBgBtn.type = 'button';
    avatarBgBtn.onclick = () => showAvatar();
    actions.append(saveBtn, avatarBgBtn);
  } else {
    const cancelBtn = el('button', null, '取消');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => closeModal();
    actions.append(saveBtn, cancelBtn);
  }
  container.append(actions, msg);

  // ==================== 状态同步与渲染逻辑 ====================
  const syncLivePreview = () => {
    draftCfg = resolveCharacterCfgFromWardrobe(draftW);
    player.setOutfit(draftCfg);
    if (pvHandle) pvHandle.setOutfit(draftCfg);
    syncTabDots();
    syncLockBanner();
  };

  const syncTabDots = () => {
    for (const s of WARDROBE_SLOTS) {
      const ref = catBtns[s.id];
      if (!ref) continue;
      ref.btn.classList.toggle('on', activeTab === s.id);
      if (s.isSetTab) {
        ref.dot.className = 'wd-cat-dot';
        continue;
      }
      const items = WARDROBE_ITEMS[s.id] || [];
      const hasClaimable = items.some((it) => isClaimable(s.id, it.id));
      const eq = draftW[s.id];
      const hasNonNone = eq && eq !== 'none' && ['headwear', 'face', 'neck', 'back'].includes(s.id);
      if (hasClaimable) {
        ref.dot.className = 'wd-cat-dot is-claimable';
      } else if (hasNonNone) {
        ref.dot.className = 'wd-cat-dot is-equipped';
      } else {
        ref.dot.className = 'wd-cat-dot';
      }
    }
  };

  const syncLockBanner = () => {
    const locked = getEquippedLockedItems();
    if (!locked.length) {
      lockBanner.hidden = true;
      saveBtn.disabled = false;
      saveBtn.textContent = '保存着装';
      return;
    }
    lockBanner.hidden = false;
    const desc = locked.map((x) => `${x.meta.name}（${x.meta.obtainLabel || '需兑换解锁'}）`).join('、');
    lockBannerTxt.textContent = `正在试穿未解锁单品：${desc}`;
    saveBtn.disabled = true;
    saveBtn.textContent = '含未解锁试穿单品';
  };

  btnStripLocked.onclick = () => {
    const base = wardrobeFromLegacyOutfit(currentOutfit);
    const next = { ...draftW };
    for (const { slot } of getEquippedLockedItems()) {
      const hasNone = WARDROBE_ITEMS[slot]?.some((x) => x.id === 'none');
      next[slot] = hasNone ? 'none' : (isOwned(slot, base[slot]) ? base[slot] : WARDROBE_ITEMS[slot][0].id);
    }
    draftW = normalizeWardrobeState(next);
    syncLivePreview();
    renderRightPanel();
  };

  const renderColorPanel = () => {
    colorPanel.textContent = '';
    const slotMeta = WARDROBE_SLOTS.find((s) => s.id === activeTab);
    if (!slotMeta || slotMeta.isSetTab) {
      colorPanel.appendChild(el('div', 'wd-color-tip', '提示：点击上方任意经典套装一键穿戴，随后可切到「发型 / 头饰 / 上衣 / 下装 / 鞋履 / 眼饰 / 颈饰 / 背包」自由混搭与调色。'));
      return;
    }
    const curItem = getWardrobeItem(activeTab, draftW[activeTab]);
    const colorKey = COLOR_KEYS_BY_SLOT[activeTab];

    if (activeTab === 'hair') {
      const eyeRow = el('div', 'wd-eye-row');
      eyeRow.appendChild(el('span', 'wd-color-lbl', '眼神风格'));
      for (const opt of EYE_STYLE_OPTIONS) {
        const eb = el('button', `wd-eye-btn${draftW.eyeStyle === opt.id ? ' on' : ''}`, opt.label);
        eb.type = 'button';
        eb.onclick = () => {
          draftW = normalizeWardrobeState({ ...draftW, eyeStyle: opt.id });
          syncLivePreview();
          renderColorPanel();
        };
        eyeRow.appendChild(eb);
      }
      colorPanel.appendChild(eyeRow);
    }

    if (!curItem || curItem.colorable === false || !colorKey) {
      colorPanel.appendChild(el('div', 'wd-color-tip', `当前未佩戴${slotMeta.label}，选择任意款式后即可自定义该部位配色。`));
      return;
    }

    const head = el('div', 'wd-color-head');
    const curHex = String(draftW[colorKey] || curItem.defaultColor || '#2d68c4').toLowerCase();
    const dot = el('span', 'wd-color-cur-dot');
    dot.style.background = curHex;
    const lbl = el('span', 'wd-color-lbl', `${slotMeta.colorLabel || slotMeta.label + '配色'} · ${curItem.name}`);
    const defBtn = el('button', 'wd-color-def-btn', '默认色');
    defBtn.type = 'button';
    defBtn.disabled = !curItem.defaultColor || curHex === String(curItem.defaultColor).toLowerCase();
    defBtn.onclick = () => {
      if (!curItem.defaultColor) return;
      draftW = normalizeWardrobeState({ ...draftW, [colorKey]: curItem.defaultColor });
      syncLivePreview();
      renderRightPanel();
    };
    head.append(dot, lbl, defBtn);

    const swGrid = el('div', 'wd-swatch-grid');
    for (const hex of CAMPUS_COLOR_PALETTE) {
      const lo = hex.toLowerCase();
      const sw = el('button', `wd-swatch${lo === curHex ? ' on' : ''}`);
      sw.type = 'button';
      sw.dataset.hex = lo;
      sw.style.background = hex;
      sw.setAttribute('aria-label', hex);
      sw.onclick = () => {
        draftW = normalizeWardrobeState({ ...draftW, [colorKey]: lo });
        syncLivePreview();
        renderRightPanel();
      };
      swGrid.appendChild(sw);
    }
    colorPanel.append(head, swGrid);
  };

  const handleClaimItem = async (slot, item) => {
    if (!hasServerSession || isGuestMode()) {
      showBanner('请先登录后领取自习打卡奖励');
      return;
    }
    const key = itemKeyOf(slot, item.id);
    try {
      const r = await api('/api/wardrobe/claim', { itemKey: key });
      if (r?.ok) {
        unlockedSet.add(key);
        claimableSet.delete(key);
        if (Array.isArray(r.unlockedKeys)) {
          unlockedSet.clear();
          r.unlockedKeys.forEach((k) => unlockedSet.add(k));
        }
        if (Array.isArray(r.claimableKeys)) {
          claimableSet.clear();
          r.claimableKeys.forEach((k) => claimableSet.add(k));
        }
        if (r.progress) studyProgress = r.progress;
        draftW = normalizeWardrobeState({
          ...draftW,
          [slot]: item.id,
          ...(item.defaultColor && COLOR_KEYS_BY_SLOT[slot] ? { [COLOR_KEYS_BY_SLOT[slot]]: item.defaultColor } : {}),
        });
        showBanner(`已免费解锁「${item.name}」并穿戴！`);
        syncLivePreview();
        renderRightPanel();
      }
    } catch (e) {
      showBanner(e.message || '领取失败');
    }
  };

  const renderItemGrid = () => {
    itemGrid.textContent = '';
    const slotMeta = WARDROBE_SLOTS.find((s) => s.id === activeTab);
    if (!slotMeta) return;

    // 1) 套装速配页签（动态标记已可直穿 vs 含待解锁自习单品）
    if (slotMeta.isSetTab) {
      const countSetLocked = (preset) => WARDROBE_EQUIP_SLOTS.filter((s) => !isOwned(s, preset.outfit[s])).length;
      const unlockedSetCnt = WARDROBE_PRESET_SETS.filter((p) => countSetLocked(p) === 0).length;
      const lockedSetCnt = WARDROBE_PRESET_SETS.length - unlockedSetCnt;
      slotTitle.textContent = lockedSetCnt > 0
        ? `经典校园套装 · ${unlockedSetCnt} 套可直穿 + ${lockedSetCnt} 套自习解锁试穿`
        : `经典校园套装 · 全部 ${WARDROBE_PRESET_SETS.length} 套可直穿`;
      itemGrid.className = 'wd-item-grid is-sets';
      for (const preset of WARDROBE_PRESET_SETS) {
        const lockedCnt = countSetLocked(preset);
        const isMatch =
          draftW.hair === preset.outfit.hair &&
          draftW.headwear === preset.outfit.headwear &&
          draftW.top === preset.outfit.top &&
          draftW.bottom === preset.outfit.bottom &&
          draftW.shoes === preset.outfit.shoes &&
          draftW.face === preset.outfit.face &&
          draftW.neck === preset.outfit.neck &&
          draftW.back === preset.outfit.back;
        const card = el('button', `wd-set-card${isMatch ? ' on' : ''}${lockedCnt > 0 ? ' is-locked' : ''}`);
        card.type = 'button';
        card.dataset.setId = preset.id;
        const thumb = document.createElement('canvas');
        thumb.width = cw;
        thumb.height = ch;
        const tg = thumb.getContext('2d');
        tg.imageSmoothingEnabled = false;
        const sh = encodeOutfitToSkinCanvas(resolveCharacterCfgFromWardrobe(preset.outfit));
        tg.drawImage(sh, 0, 0, cw, ch, 0, 0, cw, ch);
        card.append(thumb, el('span', 'wd-set-name', preset.name));
        if (lockedCnt > 0) {
          card.appendChild(el('span', 'wd-item-badge is-study', `🔒 差${lockedCnt}件`));
        }
        card.onclick = () => {
          draftW = normalizeWardrobeState({ ...preset.outfit });
          syncLivePreview();
          renderRightPanel();
        };
        itemGrid.appendChild(card);
      }
      return;
    }

    // 2) 分部位自由搭配页签
    itemGrid.className = 'wd-item-grid';
    const items = WARDROBE_ITEMS[activeTab] || [];
    const freeCnt = items.filter((x) => x.obtainType === 'free' && x.id !== 'none').length;
    const unlockCnt = items.filter((x) => x.obtainType !== 'free').length;
    slotTitle.textContent = unlockCnt > 0
      ? `${slotMeta.label} · ${freeCnt} 款免费基础 + ${unlockCnt} 款打卡/活动兑换`
      : `${slotMeta.label} · 全部 ${freeCnt} 款免费`;

    const colorKey = COLOR_KEYS_BY_SLOT[activeTab];
    const currentSlotColor = colorKey ? draftW[colorKey] : '';

    for (const item of items) {
      const equipped = draftW[activeTab] === item.id;
      const owned = isOwned(activeTab, item.id);
      const claimable = isClaimable(activeTab, item.id);
      const card = el(
        'div',
        `wd-item-card${equipped ? ' on' : ''}${!owned ? ' is-locked' : ''}${claimable ? ' is-claimable' : ''}`
      );
      card.dataset.slot = activeTab;
      card.dataset.itemId = item.id;

      const bodyBtn = el('button', 'wd-item-main');
      bodyBtn.type = 'button';

      const icoWrap = el('div', 'wd-item-ico');
      const previewHex = equipped && currentSlotColor ? currentSlotColor : (item.defaultColor || '#5c8ab8');
      icoWrap.appendChild(renderWardrobeItemSvg(activeTab, item.id, previewHex));

      const nameEl = el('div', 'wd-item-name', item.name);

      // 状态角标（免费基础不冗余，兑换款展示解锁条件/实时打卡进度）
      let badgeTxt = '';
      let badgeCls = 'wd-item-badge';
      if (equipped && owned) {
        badgeTxt = '已穿戴';
        badgeCls += ' is-on';
      } else if (equipped && !owned) {
        badgeTxt = '试穿中';
        badgeCls += ' is-try';
      } else if (claimable) {
        badgeTxt = '可领取';
        badgeCls += ' is-claim';
      } else if (!owned) {
        if (item.obtainType === 'study_tomato') {
          const req = item.unlockReq?.count || 10;
          badgeTxt = `🔒 番茄 ${Math.min(req, studyProgress.completedPomodoros)}/${req}`;
          badgeCls += ' is-study';
        } else if (item.obtainType === 'study_days') {
          const req = item.unlockReq?.count || 3;
          badgeTxt = `🔒 打卡 ${Math.min(req, studyProgress.studyDays)}/${req}天`;
          badgeCls += ' is-study';
        } else {
          badgeTxt = '🔒 活动兑换';
          badgeCls += ' is-event';
        }
      } else if (item.obtainType !== 'free') {
        badgeTxt = '已解锁';
        badgeCls += ' is-owned';
      } else if (item.id !== 'none') {
        badgeTxt = '免费';
        badgeCls += ' is-free';
      }

      bodyBtn.append(icoWrap, nameEl);
      if (badgeTxt) bodyBtn.appendChild(el('div', badgeCls, badgeTxt));

      bodyBtn.onclick = () => {
        const next = { ...draftW, [activeTab]: item.id };
        // 当从「无」初次换上某配件、或切换具体款式且还没改过色时，带入该单品默认协调色
        if (colorKey && item.defaultColor && (draftW[activeTab] === 'none' || draftW[activeTab] !== item.id)) {
          next[colorKey] = item.defaultColor;
        }
        draftW = normalizeWardrobeState(next);
        syncLivePreview();
        renderRightPanel();
      };
      card.appendChild(bodyBtn);

      // 达标可直接点击「立即领取」按钮！
      if (claimable) {
        const cBtn = el('button', 'wd-claim-btn', '立即领取');
        cBtn.type = 'button';
        cBtn.onclick = (ev) => {
          ev.stopPropagation();
          cBtn.disabled = true;
          handleClaimItem(activeTab, item).finally(() => { cBtn.disabled = false; });
        };
        card.appendChild(cBtn);
      }

      itemGrid.appendChild(card);
    }
  };

  const renderRightPanel = () => {
    studyStatPill.textContent = hasServerSession && !isGuestMode()
      ? (wardrobeLoaded ? `自习 ${studyProgress.completedPomodoros} 番茄 · ${studyProgress.studyDays} 天` : '同步衣橱中...')
      : '游客可体验全部免费搭配';
    syncTabDots();
    renderItemGrid();
    renderColorPanel();
  };

  redeemGo.onclick = async () => {
    const code = redeemInput.value.trim();
    if (!code) {
      redeemMsg.textContent = '请输入兑换码';
      redeemMsg.className = 'wd-redeem-msg err';
      return;
    }
    redeemGo.disabled = true;
    redeemMsg.textContent = '正在验证兑换码...';
    redeemMsg.className = 'wd-redeem-msg';
    try {
      const r = await api('/api/wardrobe/redeem', { code });
      if (r?.ok) {
        if (Array.isArray(r.unlockedKeys)) {
          unlockedSet.clear();
          r.unlockedKeys.forEach((k) => unlockedSet.add(k));
        }
        redeemInput.value = '';
        redeemMsg.textContent = `兑换成功！已永久解锁「${r.itemName || r.itemKey}」`;
        redeemMsg.className = 'wd-redeem-msg ok';
        if (r.itemKey && r.itemKey.includes(':')) {
          const [s, id] = r.itemKey.split(':');
          if (WARDROBE_ITEMS[s]) {
            activeTab = s;
            const meta = getWardrobeItem(s, id);
            draftW = normalizeWardrobeState({
              ...draftW,
              [s]: id,
              ...(meta?.defaultColor && COLOR_KEYS_BY_SLOT[s] ? { [COLOR_KEYS_BY_SLOT[s]]: meta.defaultColor } : {}),
            });
          }
        }
        syncLivePreview();
        renderRightPanel();
      }
    } catch (e) {
      redeemMsg.textContent = e.message || '兑换失败';
      redeemMsg.className = 'wd-redeem-msg err';
    } finally {
      redeemGo.disabled = false;
    }
  };

  saveBtn.onclick = async () => {
    const locked = getEquippedLockedItems();
    if (locked.length) {
      msg.style.color = '#ff8b85';
      msg.textContent = `请先卸下未解锁单品：${locked.map((x) => x.meta.name).join('、')}`;
      return;
    }
    saveBtn.disabled = true;
    msg.textContent = '';
    try {
      draftCfg = resolveCharacterCfgFromWardrobe(draftW);
      await saveAndSyncOutfit(draftCfg);
      saved = true;
      if (hasServerSession && !isGuestMode()) {
        showProfile();
      } else {
        closeModal();
        showBanner('着装已更新');
      }
    } catch (e) {
      msg.style.color = '#ff8b85';
      msg.textContent = e.message || '保存着装失败';
      saveBtn.disabled = false;
    }
  };

  // 初次渲染
  renderRightPanel();
  syncLockBanner();

  // 挂载可 360° 拖动旋转的 3D 展示台
  requestAnimationFrame(() => {
    if (document.body.contains(stage3d)) {
      pvHandle = mount3DHumanPreview(stage3d, draftCfg, {
        startYaw: 0,
        rotSpeed: 0,
        walkSpeed: 4.8,
        walkAmp: 0.36,
        interactiveRotate: true,
      });
    }
  });

  // 登录后异步同步服务端解锁列表与自习打卡进度
  if (hasServerSession && apiAvailable && !isGuestMode()) {
    api('/api/wardrobe')
      .then((r) => {
        if (!r?.ok) return;
        wardrobeLoaded = true;
        unlockedSet.clear();
        (r.unlockedKeys || []).forEach((k) => unlockedSet.add(k));
        claimableSet.clear();
        (r.claimableKeys || []).forEach((k) => claimableSet.add(k));
        if (r.progress) studyProgress = r.progress;
        renderRightPanel();
        syncLockBanner();
      })
      .catch(() => {
        wardrobeLoaded = true;
        renderRightPanel();
      });
  }
}
