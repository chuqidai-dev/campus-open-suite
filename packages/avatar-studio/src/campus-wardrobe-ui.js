/**
 * Campus Open Suite 游戏内「编辑形象」新版自由穿戴与分享码收集界面 (demo3d/ui/campus-wardrobe-ui.js)
 *
 * 核心规则（严格对齐新设计规范）：
 * 1. 取消全部购买 / 积分扣费 / 锁定门槛，所有基础服装、发型、帽饰全员免费直选；
 * 2. 按新设计拆件：服装（37×74 统一 ~1.5cm 整身含鞋袜） / 发型（37×37 前发 + 27×34 后发，齐边方头 + 手绘侧耳） / 帽饰（27×14 包头帽自动压发 + 颈饰 + 背饰） / 捏脸（5 分块 20×12 像素含眼位联动眼镜） / 体型；
 * 3. 基础款永久提供、不可删除；通过「输入分享码」导入的服装/发型/帽子可自由选择删除；
 * 4. 服装、发型、帽子与配饰均锁定原设计配色，不可在编辑形象中二次改色（需改色请前往共创工作台重新创作导出新分享码）。
 */
import {
  BODY_DNA_PRESETS,
  createDefaultBodyDNA,
  normalizeBodyDNA,
} from './character.js';
import {
  FACE_DNA_PRESETS,
  FACE_IRIS_SWATCHES,
  FACE_SKIN_SWATCHES,
  createDefaultFaceDNA,
  normalizeFaceDNA,
  randomizeFaceDNA,
  encodeFaceDNA,
  renderFacePresetThumbDataUrl,
  renderFacePartThumbDataUrl,
} from './pixel-face-rig.js';
import {
  BASE_WARDROBE_GARMENTS,
  BASE_WARDROBE_HAIRS,
  BASE_WARDROBE_HATS,
  BASE_WARDROBE_NECKS,
  BASE_WARDROBE_BACKS,
  createDefaultDiyAvatarState,
  normalizeDiyAvatarState,
  decodeAnyDesignCode,
  renderDesignThumbDataUrl,
} from './pixel-diy-creator.js';
import {
  wardrobeFromLegacyOutfit,
  resolveCharacterCfgFromWardrobe,
} from './wardrobe-catalog.js';

function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

const DEFAULT_FACE_DNA = createDefaultFaceDNA();

const MAIN_TABS = [
  { id: 'garment', label: '👕 服装' },
  { id: 'hair',    label: '💇 发型' },
  { id: 'acc',     label: '🧢 帽饰' },
  { id: 'face',    label: '🎨 捏脸' },
  { id: 'body',    label: '📏 体型' },
];

const ACC_ICONS = {
  none: '✕',
  scarf: '🧣',
  bow_tie: '🎀',
  campus_lanyard: '🏷️',
  backpack: '🎒',
  messenger: '👜',
  drawstring: '🛍️',
  study_wings: '🕊️',
  jetpack: '🚀',
};

const FACE_PART_SPECS = [
  {
    id: 'eyeShape', label: '① 眼型',
    controls: [
      { type: 'chips', key: 'eyeShape', label: '眼型款式', opts: [
        ['classic','经典方眼'], ['round','柔和圆眼'], ['almond','温柔杏眼'], ['cat','上扬猫眼'],
        ['droopy','狗狗垂眼'], ['sharp','清冷窄眼'], ['half_lid','慵懒半睁'], ['crescent','弯弯笑眼'],
      ] },
      { type: 'chips', key: 'eyeDetail', label: '眼神质感', opts: [['matte','哑光标准'], ['dot','豆豆眼']] },
      { type: 'chips', key: 'highlightStyle', label: '眼内高光', opts: [['none','无（最净）'], ['classic','1px 亮眼']] },
      { type: 'range', key: 'eyeSpacing', label: '左右眼距', min: -20, max: 20, div: 10, fmt: (v) => (v < -0.8 ? '偏窄' : v > 0.8 ? '偏宽' : '标准') },
      { type: 'range', key: 'eyeY', label: '眼位高低', min: -20, max: 20, div: 10, fmt: (v) => (v < -0.8 ? '偏高' : v > 0.8 ? '偏低' : '标准') },
    ],
  },
  {
    id: 'iris', label: '② 瞳色',
    controls: [
      { type: 'swatches', key: 'irisColor', label: '精选虹膜色', items: FACE_IRIS_SWATCHES },
      { type: 'color', key: 'irisColor', label: '主瞳色', fallback: '#3a2e28', allowAuto: true },
      { type: 'color', key: 'irisColor2', label: '下阶渐变', fallback: '#6b5344', allowAuto: true },
      { type: 'color', key: 'irisColorR', label: '右眼异色', fallback: '#c97b32', allowAuto: true },
    ],
  },
  {
    id: 'brow', label: '③ 眉毛',
    controls: [
      { type: 'chips', key: 'browStyle', label: '极简 1px 眉形', opts: [['none','无（留白）'], ['short','短平'], ['flat','平眉'], ['soft','柔弧'], ['dot','点眉']] },
      { type: 'color', key: 'browColor', label: '眉色', fallback: '#48345c', allowAuto: true },
      { type: 'range', key: 'browTilt', label: '眉角', min: -100, max: 100, div: 100, fmt: (v) => (v < -0.22 ? '八字垂' : v > 0.25 ? '上扬酷' : '平和') },
    ],
  },
  {
    id: 'blush', label: '④ 腮红·点缀',
    controls: [
      { type: 'chips', key: 'blushStyle', label: '腮红款式', opts: [['soft','经典柔粉'], ['strong','高位暖晕'], ['ticks','斜杠'], ['freckles','雀斑'], ['none','无']] },
      { type: 'color', key: 'blushColor', label: '腮红色', fallback: '#f0768a' },
      { type: 'range', key: 'blushStrength', label: '浓度', min: 0, max: 100, div: 100, fmt: (v) => `${Math.round(v * 100)}%` },
      { type: 'chips', key: 'faceMark', label: '小特征（最多 1 个）', opts: [['none','无'], ['tear_mole_r','泪痣'], ['mole_l','颊痣'], ['bandaid','创可贴'], ['star_cheek','小星'], ['heart_cheek','爱心'], ['cross_patch','十字']] },
      { type: 'color', key: 'faceMarkColor', label: '特征色', fallback: '#3a2b30', allowAuto: true },
    ],
  },
  {
    id: 'glasses', label: '⑤ 眼镜',
    controls: [
      { type: 'chips', key: 'glassesStyle', label: '1px 纤细眼镜', opts: [['none','不戴'], ['round','圆框'], ['square','方框'], ['half_rim','半框'], ['sunglasses','墨镜'], ['monocle_r','单片']] },
      { type: 'color', key: 'glassesColor', label: '镜框色', fallback: '#282c3a' },
      { type: 'color', key: 'glassesLensColor', label: '镜片色', fallback: '#98c8f4' },
      { type: 'range', key: 'glassesLensAlpha', label: '镜片浓度', min: 0, max: 92, div: 100, fmt: (v) => `${Math.round(v * 100)}%` },
    ],
  },
];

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
    player,
    saveAndSyncOutfit,
    showProfile,
    showAvatar,
    backToProfileBtn,
    closeModal,
    showBanner,
  } = ctx;

  container.classList.add('wide', 'pf-wd-modal');

  const baseLegacyW = wardrobeFromLegacyOutfit(currentOutfit);
  let draftDiy = normalizeDiyAvatarState(currentOutfit?.diyAvatar || createDefaultDiyAvatarState());
  let activeTab = 'garment';
  let activeFacePart = 'eyeShape';
  let autoCamMode = 'front';
  let saved = false;
  let userEdited = false;
  let pvHandle = null;

  onModalCleanup(() => {
    if (!saved) player.setOutfit(currentOutfit);
  });

  const buildCombinedOutfit = () => {
    const cfg = resolveCharacterCfgFromWardrobe(baseLegacyW);
    cfg.diyAvatar = draftDiy;
    return cfg;
  };

  const applyDraftToPreview = (markDirty = true) => {
    if (markDirty) userEdited = true;
    const combined = buildCombinedOutfit();
    if (pvHandle) pvHandle.setOutfit(combined);
    player.setOutfit(combined);
  };

  // =========================================================================
  // 顶部栏：左边放「← 返回」，右边放「换头像背景 / 输入分享码 / 去共创外观」
  // =========================================================================
  const topBar = el('div', 'wd-topbar');
  const topLeft = el('div', 'wd-topbar-l');
  const backBtn = el('button', 'wd-mini-action wd-back-btn', '← 返回');
  backBtn.type = 'button';
  backBtn.onclick = () => {
    if (typeof showProfile === 'function') showProfile();
    else closeModal();
  };
  topLeft.appendChild(backBtn);

  const topRight = el('div', 'wd-topbar-r');
  if (typeof showAvatar === 'function') {
    const avBtn = el('button', 'wd-mini-action', '换头像背景');
    avBtn.type = 'button';
    avBtn.title = '更换学生卡证件照底色';
    avBtn.onclick = async () => {
      if (userEdited && !(typeof isGuestMode === 'function' && isGuestMode())) {
        avBtn.disabled = true;
        try {
          await saveAndSyncOutfit(buildCombinedOutfit());
          saved = true;
          userEdited = false;
        } catch (e) {
          avBtn.disabled = false;
          if (showBanner) showBanner(e?.message || '请先保存当前形象后再更换证件照底色', 'err');
          return;
        }
      }
      showAvatar();
    };
    topRight.appendChild(avBtn);
  }
  const openCodeBtn = el('button', 'wd-mini-action', '📥 输入分享码');
  openCodeBtn.type = 'button';
  openCodeBtn.title = '输入审核通过的 BD-... 分享码或捏脸码 BFD2_';
  openCodeBtn.onclick = () => {
    codeBar.hidden = !codeBar.hidden;
    if (!codeBar.hidden) codeInp.focus();
  };
  if (ctx.avatarWorkshopUrl) {
    const goStudioBtn = el('button', 'wd-mini-action wd-studio-btn', '像素外观工坊');
    goStudioBtn.type = 'button';
    goStudioBtn.title = '打开像素外观造型工坊创作服装/发型/帽子';
    goStudioBtn.onclick = () => {
      if (typeof window !== 'undefined') window.open(ctx.avatarWorkshopUrl, '_blank', 'noopener');
    };
    topRight.append(openCodeBtn, goStudioBtn);
  } else {
    topRight.append(openCodeBtn);
  }
  topBar.append(topLeft, topRight);
  container.appendChild(topBar);

  const layout = el('div', 'wd-layout');
  container.appendChild(layout);

  // =========================================================================
  // 左栏：360° 3D 实时展台 + 视角 + 当前穿戴概览
  // =========================================================================
  const stageCol = el('div', 'wd-stage-col');
  const stageBox = el('div', 'wd-stage-box');
  const stage3d = el('div', 'wd-stage-3d');
  const stageHint = el('div', 'wd-stage-hint', '拖动可 360° 旋转');
  stageBox.appendChild(stage3d);
  stageBox.appendChild(stageHint);
  stageCol.appendChild(stageBox);
  layout.appendChild(stageCol);

  // =========================================================================
  // 右栏：5 大新拆件页签 + 顶部「输入分享码」栏 + 主内容区（无任何购买/改色）
  // =========================================================================
  const rightCol = el('div', 'wd-right-col');
  const catTabs = el('div', 'wd-cat-tabs is-diy');
  const tabBtns = {};
  for (const t of MAIN_TABS) {
    const b = el('button', 'wd-cat-tab' + (t.id === activeTab ? ' on' : ''), t.label);
    b.type = 'button';
    b.dataset.wdTab = t.id;
    b.onclick = () => {
      activeTab = t.id;
      for (const [k, btn] of Object.entries(tabBtns)) btn.classList.toggle('on', k === activeTab);
      if (activeTab === 'face' && pvHandle?.setCameraPreset) {
        autoCamMode = 'face';
        pvHandle.setCameraPreset('face');
      } else if (autoCamMode === 'face' && activeTab !== 'face' && pvHandle?.setCameraPreset) {
        autoCamMode = 'front';
        pvHandle.setCameraPreset('front');
      }
      renderMainBody();
    };
    tabBtns[t.id] = b;
    catTabs.appendChild(b);
  }
  rightCol.appendChild(catTabs);

  // 分享码输入展开栏（自定义衣/发/帽严格仅接受审核通过产生的 BD-... 分享码；纯参数捏脸 BFD2_ 可即时导入）
  const codeBar = el('div', 'wd-redeem-bar');
  codeBar.hidden = true;
  const codeRow = el('div', 'wd-redeem-row');
  const codeInp = el('input', 'wd-redeem-input');
  codeInp.type = 'text';
  codeInp.placeholder = '输入审核通过的分享码（如 BD-G8K4M2）或捏脸码（BFD2_）…';
  codeInp.autocomplete = 'off';
  const codeBtn = el('button', 'wd-redeem-btn', '立即获得');
  codeBtn.type = 'button';
  const codeMsg = el('div', 'wd-redeem-msg', '提示：自定义衣服/发型/帽子须在「像素服装工坊」提交审核，通过后才正式产生分享码（BD-...）；导入后可随时删除。');
  codeRow.appendChild(codeInp);
  codeRow.appendChild(codeBtn);
  codeBar.appendChild(codeRow);
  codeBar.appendChild(codeMsg);
  rightCol.appendChild(codeBar);

  let redeemingCode = false;
  const importDesignCode = async () => {
    if (redeemingCode) return;
    const raw = String(codeInp.value || '').trim();
    if (!raw) {
      codeMsg.className = 'wd-redeem-msg err';
      codeMsg.textContent = '请先输入分享码';
      return;
    }

    // 1) 纯参数捏脸/体型码（BFD2_，不含自由手绘图案，即时解析）
    if (raw.startsWith('BFD2_')) {
      const dec = decodeAnyDesignCode(raw);
      if (!dec || dec.kind !== 'face') {
        codeMsg.className = 'wd-redeem-msg err';
        codeMsg.textContent = '捏脸分享码格式无效，请确认已完整复制 BFD2_ 代码';
        return;
      }
      draftDiy.faceDNA = normalizeFaceDNA(dec.faceDNA);
      if (dec.bodyDNA) draftDiy.bodyDNA = normalizeBodyDNA(dec.bodyDNA);
      activeTab = 'face';
      codeMsg.className = 'wd-redeem-msg ok';
      codeMsg.textContent = '✅ 已导入五官、眼镜与体型设置！';
      codeInp.value = '';
      for (const [k, btn] of Object.entries(tabBtns)) btn.classList.toggle('on', k === activeTab);
      applyDraftToPreview();
      renderAll();
      return;
    }

    // 2) 拦截未经审核的原始像素编码（BGD1_ / BHD1_ / BHT1_）
    if (raw.startsWith('BGD1_') || raw.startsWith('BHD1_') || raw.startsWith('BHT1_')) {
      codeMsg.className = 'wd-redeem-msg err';
      codeMsg.textContent = '⚠️ 自定义服装/发型/帽子须先在「像素服装工坊」提交审核，审核通过后才会产生可搜索的分享码（如 BD-G8K4M2）！';
      return;
    }

    // 3) 服务端核验审核通过产生的短分享码（BD-GXXXXXX / BD-HXXXXXX / BD-TXXXXXX）
    const upper = raw.toUpperCase();
    if (!/^BD-[GHT][A-Z2-9]{6}$/.test(upper)) {
      codeMsg.className = 'wd-redeem-msg err';
      codeMsg.textContent = '分享码格式不对，请输入审核通过后生成的分享码（如 BD-G8K4M2）或捏脸码（BFD2_）';
      return;
    }

    redeemingCode = true;
    codeBtn.disabled = true;
    codeBtn.textContent = '核验中…';
    codeMsg.className = 'wd-redeem-msg';
    codeMsg.textContent = '⏳ 正在向服务器核验分享码审核状态…';
    try {
      const res = await fetch(`/api/avatar-designs/resolve/${encodeURIComponent(upper)}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.design?.payloadCode) {
        codeMsg.className = 'wd-redeem-msg err';
        codeMsg.textContent = '❌ ' + (data.error || '未找到该分享码（仅审核通过的作品才会产生分享码）');
        return;
      }
      const d = data.design;
      const dec = decodeAnyDesignCode(d.payloadCode);
      if (!dec || dec.kind !== d.kind) {
        codeMsg.className = 'wd-redeem-msg err';
        codeMsg.textContent = '分享码数据损坏，无法导入';
        return;
      }
      const designName = d.name || dec.name || '审核分享作品';
      if (dec.kind === 'garment') {
        const dup = draftDiy.customGarments.find((x) => x.shareCode === d.shareCode || x.code === d.payloadCode);
        if (dup) {
          dup.shareCode = d.shareCode;
          dup.name = designName;
          dup.code = d.payloadCode;
          draftDiy.garmentId = dup.id;
        } else {
          if (draftDiy.customGarments.length >= 24) {
            codeMsg.className = 'wd-redeem-msg err';
            codeMsg.textContent = '服装分享码收藏已满 24 件，请先删除不需要的服装再导入';
            return;
          }
          const id = `cg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
          draftDiy.customGarments = [{ id, shareCode: d.shareCode, name: designName, code: d.payloadCode }, ...draftDiy.customGarments];
          draftDiy.garmentId = id;
        }
        activeTab = 'garment';
        codeMsg.className = 'wd-redeem-msg ok';
        codeMsg.textContent = `✅ 已获得审核通过的服装「${designName}」（${d.shareCode}）并穿戴上身！`;
      } else if (dec.kind === 'hair') {
        const dup = draftDiy.customHairs.find((x) => x.shareCode === d.shareCode || x.code === d.payloadCode);
        if (dup) {
          dup.shareCode = d.shareCode;
          dup.name = designName;
          dup.code = d.payloadCode;
          draftDiy.hairId = dup.id;
        } else {
          if (draftDiy.customHairs.length >= 24) {
            codeMsg.className = 'wd-redeem-msg err';
            codeMsg.textContent = '发型分享码收藏已满 24 款，请先删除不需要的发型再导入';
            return;
          }
          const id = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
          draftDiy.customHairs = [{ id, shareCode: d.shareCode, name: designName, code: d.payloadCode }, ...draftDiy.customHairs];
          draftDiy.hairId = id;
        }
        activeTab = 'hair';
        codeMsg.className = 'wd-redeem-msg ok';
        codeMsg.textContent = `✅ 已获得审核通过的发型「${designName}」（${d.shareCode}）并穿戴上身！`;
      } else if (dec.kind === 'hat') {
        const dup = draftDiy.customHats.find((x) => x.shareCode === d.shareCode || x.code === d.payloadCode);
        if (dup) {
          dup.shareCode = d.shareCode;
          dup.name = designName;
          dup.code = d.payloadCode;
          draftDiy.hatId = dup.id;
        } else {
          if (draftDiy.customHats.length >= 24) {
            codeMsg.className = 'wd-redeem-msg err';
            codeMsg.textContent = '帽子分享码收藏已满 24 款，请先删除不需要的帽子再导入';
            return;
          }
          const id = `ct_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
          draftDiy.customHats = [{ id, shareCode: d.shareCode, name: designName, code: d.payloadCode }, ...draftDiy.customHats];
          draftDiy.hatId = id;
        }
        activeTab = 'acc';
        codeMsg.className = 'wd-redeem-msg ok';
        codeMsg.textContent = `✅ 已获得审核通过的帽子「${designName}」（${d.shareCode}）并戴上！`;
      }
      codeInp.value = '';
      for (const [k, btn] of Object.entries(tabBtns)) btn.classList.toggle('on', k === activeTab);
      applyDraftToPreview();
      renderAll();
    } catch (e) {
      codeMsg.className = 'wd-redeem-msg err';
      codeMsg.textContent = '网络异常，无法核验分享码：' + (e?.message || '请稍后重试');
    } finally {
      redeemingCode = false;
      codeBtn.disabled = false;
      codeBtn.textContent = '立即获得';
    }
  };
  codeBtn.onclick = importDesignCode;
  codeInp.onkeydown = (e) => { if (e.key === 'Enter') importDesignCode(); };

  // 主滚动内容区
  const mainBody = el('div', 'wd-diy-scroll');
  rightCol.appendChild(mainBody);
  layout.appendChild(rightCol);

  // =========================================================================
  // 渲染函数
  // =========================================================================
  function makeDesignCard({ id, name, kind, spec, isSelected, isBase, onSelect, onDelete }) {
    const card = el('div', 'wd-item-card' + (isSelected ? ' on' : ''));
    card.dataset.itemId = id;
    if (isBase) card.dataset.isBase = '1';

    const mainBtn = el('button', 'wd-item-main');
    mainBtn.type = 'button';
    const thumb = el('div', 'wd-diy-thumb');
    if (kind === 'garment' || kind === 'hair' || (kind === 'hat' && spec?.headwearId !== 'none')) {
      const img = document.createElement('img');
      img.src = renderDesignThumbDataUrl(kind, spec);
      img.alt = name;
      thumb.appendChild(img);
    } else {
      const ic = el('span', 'wd-diy-ic', ACC_ICONS[spec?.neckId || spec?.backId || spec?.headwearId || 'none'] || '✨');
      thumb.appendChild(ic);
    }
    mainBtn.appendChild(thumb);
    mainBtn.appendChild(el('div', 'wd-item-name', name));
    if (isSelected) {
      mainBtn.appendChild(el('span', 'wd-item-badge is-on', '穿戴中'));
    } else if (isBase) {
      mainBtn.appendChild(el('span', 'wd-item-badge is-base', '基础'));
    } else {
      const bdg = el('span', 'wd-item-badge is-code', spec?.shareCode || '已审码');
      if (spec?.shareCode) bdg.title = `审核分享码：${spec.shareCode}`;
      mainBtn.appendChild(bdg);
    }
    mainBtn.onclick = onSelect;
    card.appendChild(mainBtn);

    // 铁律：基础款绝无删除按钮；仅分享码导入的非基础款可自由选择删除！
    if (!isBase && typeof onDelete === 'function') {
      const delBtn = el('button', 'wd-item-del', '×');
      delBtn.type = 'button';
      delBtn.title = `删除「${name}」`;
      delBtn.onclick = (e) => {
        e.stopPropagation();
        onDelete();
      };
      card.appendChild(delBtn);
    }
    return card;
  }

  function renderMainBody() {
    mainBody.innerHTML = '';

    // 1) 👕 服装（基础款 + 分享码款统一展示在一个网格中；基础款不可删、分享码款可 × 删除）
    if (activeTab === 'garment') {
      const grid = el('div', 'wd-diy-grid');
      for (const item of BASE_WARDROBE_GARMENTS) {
        grid.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'garment', spec: item,
          isSelected: draftDiy.garmentId === item.id, isBase: true,
          onSelect: () => { draftDiy.garmentId = item.id; applyDraftToPreview(); renderAll(); },
        }));
      }
      for (const item of draftDiy.customGarments) {
        grid.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'garment', spec: item,
          isSelected: draftDiy.garmentId === item.id, isBase: false,
          onSelect: () => { draftDiy.garmentId = item.id; applyDraftToPreview(); renderAll(); },
          onDelete: () => {
            draftDiy.customGarments = draftDiy.customGarments.filter((x) => x.id !== item.id);
            if (draftDiy.garmentId === item.id) draftDiy.garmentId = BASE_WARDROBE_GARMENTS[0].id;
            applyDraftToPreview();
            renderAll();
            if (showBanner) showBanner(`已删除服装「${item.name}」`, 'ok');
          },
        }));
      }
      mainBody.appendChild(grid);
      return;
    }

    // 2) 💇 发型（基础款 + 分享码款统一展示在一个网格中；基础款不可删、分享码款可 × 删除）
    if (activeTab === 'hair') {
      const grid = el('div', 'wd-diy-grid');
      for (const item of BASE_WARDROBE_HAIRS) {
        grid.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'hair', spec: item,
          isSelected: draftDiy.hairId === item.id, isBase: true,
          onSelect: () => { draftDiy.hairId = item.id; applyDraftToPreview(); renderAll(); },
        }));
      }
      for (const item of draftDiy.customHairs) {
        grid.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'hair', spec: item,
          isSelected: draftDiy.hairId === item.id, isBase: false,
          onSelect: () => { draftDiy.hairId = item.id; applyDraftToPreview(); renderAll(); },
          onDelete: () => {
            draftDiy.customHairs = draftDiy.customHairs.filter((x) => x.id !== item.id);
            if (draftDiy.hairId === item.id) draftDiy.hairId = BASE_WARDROBE_HAIRS[0].id;
            applyDraftToPreview();
            renderAll();
            if (showBanner) showBanner(`已删除发型「${item.name}」`, 'ok');
          },
        }));
      }
      mainBody.appendChild(grid);
      return;
    }

    // 3) 🧢 帽饰（帽子自动压发 + 颈饰 + 背饰长发避让 · 均不可改色 · 分享码帽子可删）
    if (activeTab === 'acc') {
      const secH = el('div', 'wd-sec-label');
      secH.innerHTML = '<span>帽子与头饰</span>';
      mainBody.appendChild(secH);
      const gH = el('div', 'wd-diy-grid');
      for (const item of BASE_WARDROBE_HATS) {
        gH.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'hat', spec: item,
          isSelected: draftDiy.hatId === item.id, isBase: true,
          onSelect: () => { draftDiy.hatId = item.id; applyDraftToPreview(); renderAll(); },
        }));
      }
      for (const item of draftDiy.customHats) {
        gH.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'hat', spec: item,
          isSelected: draftDiy.hatId === item.id, isBase: false,
          onSelect: () => { draftDiy.hatId = item.id; applyDraftToPreview(); renderAll(); },
          onDelete: () => {
            draftDiy.customHats = draftDiy.customHats.filter((x) => x.id !== item.id);
            if (draftDiy.hatId === item.id) draftDiy.hatId = 'none';
            applyDraftToPreview();
            renderAll();
            if (showBanner) showBanner(`已删除帽子「${item.name}」`, 'ok');
          },
        }));
      }
      mainBody.appendChild(gH);

      const secN = el('div', 'wd-sec-label');
      secN.innerHTML = '<span>颈部配饰</span>';
      mainBody.appendChild(secN);
      const gN = el('div', 'wd-diy-grid');
      for (const item of BASE_WARDROBE_NECKS) {
        gN.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'neck', spec: item,
          isSelected: draftDiy.neckId === item.id, isBase: true,
          onSelect: () => { draftDiy.neckId = item.id; applyDraftToPreview(); renderAll(); },
        }));
      }
      mainBody.appendChild(gN);

      const secB = el('div', 'wd-sec-label');
      secB.innerHTML = '<span>背部配饰</span>';
      mainBody.appendChild(secB);
      const gB = el('div', 'wd-diy-grid');
      for (const item of BASE_WARDROBE_BACKS) {
        gB.appendChild(makeDesignCard({
          id: item.id, name: item.name, kind: 'back', spec: item,
          isSelected: draftDiy.backId === item.id, isBase: true,
          onSelect: () => {
            draftDiy.backId = item.id;
            applyDraftToPreview();
            if (item.backId !== 'none' && pvHandle?.setCameraPreset) {
              autoCamMode = 'back';
              pvHandle.setCameraPreset('back');
            }
            renderAll();
          },
        }));
      }
      mainBody.appendChild(gB);
      return;
    }

    // 4) 🎨 捏脸（5 分块精简 20×12 像素含眼位联动眼镜 + 10 预设 + 肤色 + 复制 BFD2_ 分享码）
    if (activeTab === 'face') {
      const topRow = el('div', 'wd-sec-label');
      topRow.innerHTML = '<span>快速五官风格</span>';
      const topActs = el('div', 'wd-slot-right');
      const rndBtn = el('button', 'wd-mini-action', '🎲 随机脸');
      rndBtn.type = 'button';
      rndBtn.onclick = () => { draftDiy.faceDNA = randomizeFaceDNA(); applyDraftToPreview(); renderAll(); };
      const cpBtn = el('button', 'wd-mini-action', '📋 复制捏脸码');
      cpBtn.type = 'button';
      cpBtn.onclick = async () => {
        const code = encodeFaceDNA(draftDiy.faceDNA, draftDiy.bodyDNA);
        try { await navigator.clipboard.writeText(code); } catch {}
        if (showBanner) showBanner('已复制五官+体型分享码 (BFD2_)', 'ok');
      };
      topActs.appendChild(rndBtn);
      topActs.appendChild(cpBtn);
      topRow.appendChild(topActs);
      mainBody.appendChild(topRow);

      const preRow = el('div', 'wd-face-thumb-grid');
      const curSkin = draftDiy.faceDNA.skinColor || '#f6cca5';
      for (const [pid, item] of Object.entries(FACE_DNA_PRESETS)) {
        const b = el('button', 'wd-face-thumb-btn is-preset');
        b.type = 'button';
        b.title = item.label;
        b.setAttribute('aria-label', item.label);
        const img = document.createElement('img');
        img.src = renderFacePresetThumbDataUrl(pid, { skinColor: curSkin });
        img.alt = item.label;
        b.appendChild(img);
        b.onclick = () => {
          draftDiy.faceDNA = normalizeFaceDNA({ ...item.dna, skinColor: draftDiy.faceDNA.skinColor || '' });
          applyDraftToPreview();
          renderAll();
        };
        preRow.appendChild(b);
      }
      mainBody.appendChild(preRow);

      const skinRow = el('div', 'wd-slider-row');
      const skLab = el('label', '', '肤色预设');
      const skWrap = el('div', 'wd-chip-row');
      for (const sw of FACE_SKIN_SWATCHES) {
        const d = el('button', 'wd-swatch' + ((draftDiy.faceDNA.skinColor || '') === sw.hex ? ' on' : ''));
        d.type = 'button';
        d.title = sw.name;
        d.style.cssText = `width:22px;height:22px;border-radius:50%;background:${sw.hex || 'linear-gradient(135deg,#f6cca5 50%,#efc098 50%)'};`;
        d.onclick = () => {
          draftDiy.faceDNA.customized = true;
          draftDiy.faceDNA.skinColor = sw.hex;
          applyDraftToPreview();
          renderMainBody();
        };
        skWrap.appendChild(d);
      }
      skinRow.appendChild(skLab);
      skinRow.appendChild(skWrap);
      mainBody.appendChild(skinRow);

      const subTabs = el('div', 'wd-face-subtabs');
      for (const sp of FACE_PART_SPECS) {
        const b = el('button', 'wd-face-subtab' + (sp.id === activeFacePart ? ' on' : ''), sp.label);
        b.type = 'button';
        b.onclick = () => { activeFacePart = sp.id; renderMainBody(); };
        subTabs.appendChild(b);
      }
      mainBody.appendChild(subTabs);

      const spec = FACE_PART_SPECS.find((s) => s.id === activeFacePart) || FACE_PART_SPECS[0];
      const thumbOpts = {
        skinColor: draftDiy.faceDNA.skinColor || '#f6cca5',
        irisColor: draftDiy.faceDNA.irisColor || '',
        irisColor2: draftDiy.faceDNA.irisColor2 || '',
        browColor: draftDiy.faceDNA.browColor || '',
        blushColor: draftDiy.faceDNA.blushColor || '#f0768a',
        faceMarkColor: draftDiy.faceDNA.faceMarkColor || '',
        glassesColor: draftDiy.faceDNA.glassesColor || '#282c3a',
        glassesLensColor: draftDiy.faceDNA.glassesLensColor || '#98c8f4',
      };
      for (const c of spec.controls) {
        if (c.type === 'chips') {
          const lb = el('div', 'wd-sec-label');
          lb.innerHTML = `<span>${c.label}</span>`;
          mainBody.appendChild(lb);
          const cg = el('div', 'wd-face-thumb-grid');
          for (const [val, txt] of c.opts) {
            const b = el('button', 'wd-face-thumb-btn' + (draftDiy.faceDNA[c.key] === val ? ' on' : ''));
            b.type = 'button';
            b.title = txt;
            b.setAttribute('aria-label', txt);
            const img = document.createElement('img');
            img.src = renderFacePartThumbDataUrl(c.key, val, thumbOpts);
            img.alt = txt;
            b.appendChild(img);
            b.onclick = () => {
              draftDiy.faceDNA.customized = true;
              draftDiy.faceDNA[c.key] = val;
              applyDraftToPreview();
              renderAll();
            };
            cg.appendChild(b);
          }
          mainBody.appendChild(cg);
        } else if (c.type === 'range') {
          const row = el('div', 'wd-slider-row');
          row.appendChild(el('label', '', c.label));
          const inp = document.createElement('input');
          inp.type = 'range'; inp.min = c.min; inp.max = c.max;
          const curV = Number(draftDiy.faceDNA[c.key] ?? 0);
          inp.value = Math.round(curV * c.div);
          const valEl = el('span', 'wd-slider-val', c.fmt(curV));
          valEl.title = '点击恢复默认';
          const resetDef = () => {
            const dv = Number(DEFAULT_FACE_DNA[c.key] ?? 0);
            draftDiy.faceDNA.customized = true;
            draftDiy.faceDNA[c.key] = dv;
            inp.value = Math.round(dv * c.div);
            valEl.textContent = c.fmt(dv);
            applyDraftToPreview();
          };
          valEl.onclick = resetDef;
          inp.oninput = () => {
            const nv = Number(inp.value) / c.div;
            draftDiy.faceDNA.customized = true;
            draftDiy.faceDNA[c.key] = nv;
            valEl.textContent = c.fmt(nv);
            applyDraftToPreview();
          };
          row.appendChild(inp);
          row.appendChild(valEl);
          mainBody.appendChild(row);
        } else if (c.type === 'color') {
          const row = el('div', 'wd-slider-row');
          row.appendChild(el('label', '', c.label));
          const inp = document.createElement('input');
          inp.type = 'color'; inp.value = draftDiy.faceDNA[c.key] || c.fallback;
          inp.oninput = () => {
            draftDiy.faceDNA.customized = true;
            draftDiy.faceDNA[c.key] = inp.value;
            applyDraftToPreview();
          };
          row.appendChild(inp);
          if (c.allowAuto) {
            const autoBtn = el('button', 'wd-opt-chip', '跟随默认');
            autoBtn.type = 'button';
            autoBtn.onclick = () => {
              draftDiy.faceDNA.customized = true;
              draftDiy.faceDNA[c.key] = '';
              inp.value = c.fallback;
              applyDraftToPreview();
            };
            row.appendChild(autoBtn);
          }
          mainBody.appendChild(row);
        } else if (c.type === 'swatches') {
          const row = el('div', 'wd-slider-row');
          row.appendChild(el('label', '', c.label));
          const swWrap = el('div', 'wd-chip-row');
          for (const sw of c.items) {
            const d = el('button', 'wd-swatch' + ((draftDiy.faceDNA[c.key] || '') === sw.hex ? ' on' : ''));
            d.type = 'button'; d.title = sw.name;
            d.style.cssText = `width:20px;height:20px;border-radius:50%;background:${sw.hex || 'linear-gradient(135deg,#2a2220 50%,#5c4138 50%)'};`;
            d.onclick = () => {
              draftDiy.faceDNA.customized = true;
              draftDiy.faceDNA[c.key] = sw.hex;
              applyDraftToPreview();
              renderMainBody();
            };
            swWrap.appendChild(d);
          }
          row.appendChild(swWrap);
          mainBody.appendChild(row);
        }
      }
      return;
    }

    // 5) 📏 体型（6 预设 + 4 滑块，默认 1.00× 严格贴地）
    if (activeTab === 'body') {
      const sec1 = el('div', 'wd-sec-label');
      sec1.innerHTML = '<span>常用体型预设</span>';
      const rstB = el('button', 'wd-mini-action', '恢复 1.00×');
      rstB.type = 'button';
      rstB.onclick = () => { draftDiy.bodyDNA = createDefaultBodyDNA(); applyDraftToPreview(); renderMainBody(); };
      sec1.appendChild(rstB);
      mainBody.appendChild(sec1);

      const preRow = el('div', 'wd-chip-row');
      for (const [, item] of Object.entries(BODY_DNA_PRESETS)) {
        const b = el('button', 'wd-opt-chip', item.label);
        b.type = 'button';
        b.onclick = () => {
          draftDiy.bodyDNA = normalizeBodyDNA(item.dna);
          applyDraftToPreview();
          renderMainBody();
        };
        preRow.appendChild(b);
      }
      mainBody.appendChild(preRow);

      const sliders = [
        { key: 'height',    label: '整体身高', min: 84, max: 116 },
        { key: 'build',     label: '肩宽胖瘦', min: 82, max: 122 },
        { key: 'headScale', label: '头身比例', min: 88, max: 114 },
        { key: 'legRatio',  label: '腿长占比', min: 88, max: 114 },
      ];
      for (const s of sliders) {
        const row = el('div', 'wd-slider-row');
        row.appendChild(el('label', '', s.label));
        const inp = document.createElement('input');
        inp.type = 'range'; inp.min = s.min; inp.max = s.max;
        const v = Number(draftDiy.bodyDNA[s.key] ?? 1.0);
        inp.value = Math.round(v * 100);
        const valEl = el('span', 'wd-slider-val', `${v.toFixed(2)}×`);
        valEl.title = '点击恢复 1.00×';
        valEl.onclick = () => {
          draftDiy.bodyDNA = normalizeBodyDNA({ ...draftDiy.bodyDNA, [s.key]: 1.0 });
          inp.value = 100; valEl.textContent = '1.00×';
          applyDraftToPreview();
        };
        inp.oninput = () => {
          const nv = Number(inp.value) / 100;
          draftDiy.bodyDNA = normalizeBodyDNA({ ...draftDiy.bodyDNA, [s.key]: nv });
          valEl.textContent = `${nv.toFixed(2)}×`;
          applyDraftToPreview();
        };
        row.appendChild(inp);
        row.appendChild(valEl);
        mainBody.appendChild(row);
      }
    }
  }

  function renderAll() {
    renderMainBody();
  }

  // =========================================================================
  // 底部按钮行（保存键放最右侧）
  // =========================================================================
  const btnRow = el('div', 'row wd-footer-row');
  btnRow.style.display = 'flex';
  btnRow.style.justifyContent = 'flex-end';
  btnRow.style.width = '100%';
  const saveBtn = el('button', 'ok', '保存');
  saveBtn.type = 'button';
  saveBtn.onclick = async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中…';
    try {
      await saveAndSyncOutfit(buildCombinedOutfit());
      saved = true;
      if (showBanner) showBanner('形象已保存并穿戴成功', 'ok');
      if (typeof showProfile === 'function') showProfile();
      else closeModal();
    } catch (e) {
      saveBtn.disabled = false;
      saveBtn.textContent = '保存';
      if (showBanner) showBanner(e?.message || '保存失败，请重试', 'err');
    }
  };
  btnRow.appendChild(saveBtn);
  container.appendChild(btnRow);

  // 挂载实时 3D 展台
  pvHandle = mount3DHumanPreview(stage3d, buildCombinedOutfit(), {
    startYaw: 0.28,
    interactiveRotate: true,
    walkSpeed: 2.8,
    walkAmp: 0.14,
  });
  applyDraftToPreview(false);
  renderAll();

  // 异步拉取服务端持久化衣橱（同步跨设备分享码收藏与当前穿戴）
  if (hasServerSession && apiAvailable && typeof api === 'function') {
    api('/api/wardrobe').then((res) => {
      if (userEdited || !res || !res.wardrobe?.diyAvatar) return;
      draftDiy = normalizeDiyAvatarState(res.wardrobe.diyAvatar);
      applyDraftToPreview(false);
      renderAll();
    }).catch(() => {});
  }
}
