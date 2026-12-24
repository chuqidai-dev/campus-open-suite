// 移动端触控按键自定义位置系统（支持「方向键 / 交互键 / 交互副键(下降·抓捕)」三键自由拖动，竖屏/横屏独立持久化）

const STORAGE_KEY = 'hibuaa_touch_layout_v1';

function getOrientKey() {
  return (window.innerWidth > window.innerHeight) ? 'landscape' : 'portrait';
}

function readAllLayouts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {}
  return {};
}

function writeAllLayouts(all) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all || {}));
  } catch {}
}

export function getTouchLayout(orient = getOrientKey()) {
  const all = readAllLayouts();
  const cur = all[orient];
  return (cur && typeof cur === 'object') ? { ...cur } : {};
}

export function hasCustomTouchLayout(orient = getOrientKey()) {
  const cur = getTouchLayout(orient);
  return Boolean(cur.joy || cur.interact || cur.sub);
}

function clearFixedPos(el) {
  if (!el) return;
  el.style.removeProperty('position');
  el.style.removeProperty('left');
  el.style.removeProperty('top');
  el.style.removeProperty('right');
  el.style.removeProperty('bottom');
  el.classList.remove('has-custom-pos');
}

function setFixedCenter(el, cxNorm, cyNorm, fallbackSize = 58) {
  if (!el || !Number.isFinite(cxNorm) || !Number.isFinite(cyNorm)) return;
  const vw = Math.max(240, window.innerWidth || 390);
  const vh = Math.max(240, window.innerHeight || 844);
  const rect = el.getBoundingClientRect();
  const w = (rect.width > 8 ? rect.width : fallbackSize);
  const h = (rect.height > 8 ? rect.height : fallbackSize);
  const pad = 8;
  const cx = Math.max(w * 0.5 + pad, Math.min(vw - w * 0.5 - pad, cxNorm * vw));
  const cy = Math.max(h * 0.5 + pad, Math.min(vh - h * 0.5 - pad, cyNorm * vh));
  el.style.position = 'fixed';
  el.style.left = `${Math.round(cx - w * 0.5)}px`;
  el.style.top = `${Math.round(cy - h * 0.5)}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.classList.add('has-custom-pos');
}

function getMobileEls() {
  return {
    controls: document.getElementById('mobile-controls'),
    joy: document.getElementById('joy-base'),
    interact: document.getElementById('btn-m-interact'),
    flyDown: document.getElementById('btn-m-fly-down'),
    arrest: document.getElementById('btn-m-arrest'),
  };
}

export function applyTouchLayout() {
  const { joy, interact, flyDown, arrest } = getMobileEls();
  const cur = getTouchLayout();

  if (cur.joy && Number.isFinite(cur.joy.cx) && Number.isFinite(cur.joy.cy)) {
    setFixedCenter(joy, cur.joy.cx, cur.joy.cy, 108);
  } else {
    clearFixedPos(joy);
  }

  if (cur.interact && Number.isFinite(cur.interact.cx) && Number.isFinite(cur.interact.cy)) {
    setFixedCenter(interact, cur.interact.cx, cur.interact.cy, 60);
  } else {
    clearFixedPos(interact);
  }

  if (cur.sub && Number.isFinite(cur.sub.cx) && Number.isFinite(cur.sub.cy)) {
    setFixedCenter(flyDown, cur.sub.cx, cur.sub.cy, 38);
    setFixedCenter(arrest, cur.sub.cx, cur.sub.cy, 38);
  } else {
    clearFixedPos(flyDown);
    clearFixedPos(arrest);
  }
}

let _layoutBound = false;
const _changeListeners = new Set();

export function onTouchLayoutChange(fn) {
  if (typeof fn !== 'function') return () => {};
  _changeListeners.add(fn);
  return () => { _changeListeners.delete(fn); };
}

function emitTouchLayoutChange() {
  for (const fn of _changeListeners) {
    try { fn(); } catch {}
  }
}

export function initTouchLayoutSystem() {
  applyTouchLayout();
  if (_layoutBound) return;
  _layoutBound = true;
  let tmr = 0;
  const onResize = () => {
    clearTimeout(tmr);
    tmr = setTimeout(() => applyTouchLayout(), 60);
  };
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });
}

function measureDefaultRects() {
  const { controls, joy, interact, flyDown } = getMobileEls();
  const vw = Math.max(240, window.innerWidth || 390);
  const vh = Math.max(240, window.innerHeight || 844);
  const prevDisplay = controls ? controls.style.display : '';
  const prevFlyCls = flyDown ? flyDown.classList.contains('is-lit') : false;
  const prevFlyHid = flyDown ? flyDown.hidden : true;

  // 临时显出真实触控层测量默认位置（清空自定义内联位置后读真实 CSS 排版坐标）
  const prevLayout = getTouchLayout();
  clearFixedPos(joy);
  clearFixedPos(interact);
  clearFixedPos(flyDown);
  if (controls) controls.style.display = 'block';
  if (flyDown) {
    flyDown.hidden = false;
    flyDown.classList.add('is-lit');
  }

  const readBox = (el, fbW, fbCx, fbCy) => {
    const r = el ? el.getBoundingClientRect() : null;
    if (r && r.width > 8 && r.height > 8) {
      return { w: r.width, h: r.height, cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.5 };
    }
    return { w: fbW, h: fbW, cx: fbCx, cy: fbCy };
  };

  const defJoy = readBox(joy, 96, 66, vh - 112);
  const defInteract = readBox(interact, 58, vw - 49, vh - 112);
  const defSub = readBox(flyDown, 38, defInteract.cx - 46, defInteract.cy - 40);

  if (flyDown) {
    flyDown.hidden = prevFlyHid;
    flyDown.classList.toggle('is-lit', prevFlyCls);
  }
  if (controls) controls.style.display = prevDisplay;

  // 还原当前已保存的布局
  if (prevLayout.joy) setFixedCenter(joy, prevLayout.joy.cx, prevLayout.joy.cy, defJoy.w);
  if (prevLayout.interact) setFixedCenter(interact, prevLayout.interact.cx, prevLayout.interact.cy, defInteract.w);
  if (prevLayout.sub) setFixedCenter(flyDown, prevLayout.sub.cx, prevLayout.sub.cy, defSub.w);

  return { joy: defJoy, interact: defInteract, sub: defSub };
}

let _editorOverlay = null;

export function isTouchLayoutEditorOpen() {
  return Boolean(_editorOverlay && _editorOverlay.classList.contains('open'));
}

export function openTouchLayoutEditor({ showBanner = () => {} } = {}) {
  if (_editorOverlay) {
    _editorOverlay.remove();
    _editorOverlay = null;
  }

  const _tr = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__?.tr ? window.__CAMPUS_I18N__.tr(s) : s);
  const orient = getOrientKey();
  const orientLabel = orient === 'landscape' ? '横屏' : '竖屏';
  const defs = measureDefaultRects();
  const saved = getTouchLayout(orient);
  const vw = Math.max(240, window.innerWidth || 390);
  const vh = Math.max(240, window.innerHeight || 844);

  const draft = {
    joy: saved.joy ? { cx: saved.joy.cx * vw, cy: saved.joy.cy * vh, w: defs.joy.w, h: defs.joy.h, custom: true } : { ...defs.joy, custom: false },
    interact: saved.interact ? { cx: saved.interact.cx * vw, cy: saved.interact.cy * vh, w: defs.interact.w, h: defs.interact.h, custom: true } : { ...defs.interact, custom: false },
    sub: saved.sub ? { cx: saved.sub.cx * vw, cy: saved.sub.cy * vh, w: defs.sub.w, h: defs.sub.h, custom: true } : { ...defs.sub, custom: false },
  };

  const ov = document.createElement('div');
  ov.id = 'touch-layout-editor';
  ov.className = 'touch-layout-editor open';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = `
    <div class="tle-bar">
      <span class="tle-title">${_tr(`拖动调整按键位置（${orientLabel}）`)}</span>
      <div class="tle-actions">
        <button type="button" class="tle-btn" data-act="reset">${_tr('恢复默认')}</button>
        <button type="button" class="tle-btn" data-act="cancel">${_tr('取消')}</button>
        <button type="button" class="tle-btn primary" data-act="save">${_tr('保存')}</button>
      </div>
    </div>
    <div class="tle-hint">${_tr('可自由拖动「方向键」「交互键」「交互副键（下降/抓捕）」到顺手位置')}</div>
  `;

  const handles = {};
  const specs = [
    { key: 'joy', cls: 'tle-handle tle-joy', html: `<span class="tle-knob"></span><span class="tle-lbl">${_tr('方向键')}</span>` },
    { key: 'interact', cls: 'tle-handle tle-interact', html: `<span class="tle-lbl">${_tr('交互键')}</span>` },
    { key: 'sub', cls: 'tle-handle tle-sub', html: `<span class="tle-lbl">${_tr('副键')}</span>` },
  ];

  const clampItem = (it) => {
    const curVw = Math.max(240, window.innerWidth || 390);
    const curVh = Math.max(240, window.innerHeight || 844);
    const pad = 8;
    const topGuard = 58;
    it.cx = Math.max(it.w * 0.5 + pad, Math.min(curVw - it.w * 0.5 - pad, it.cx));
    it.cy = Math.max(it.h * 0.5 + topGuard, Math.min(curVh - it.h * 0.5 - pad, it.cy));
  };

  const syncHandlePos = (key) => {
    const el = handles[key];
    const it = draft[key];
    if (!el || !it) return;
    clampItem(it);
    el.style.width = `${Math.round(it.w)}px`;
    el.style.height = `${Math.round(it.h)}px`;
    el.style.left = `${Math.round(it.cx - it.w * 0.5)}px`;
    el.style.top = `${Math.round(it.cy - it.h * 0.5)}px`;
  };

  for (const sp of specs) {
    const h = document.createElement('div');
    h.className = sp.cls;
    h.dataset.key = sp.key;
    h.innerHTML = sp.html;
    ov.appendChild(h);
    handles[sp.key] = h;
    syncHandlePos(sp.key);

    let dragId = null;
    let offX = 0;
    let offY = 0;
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragId = e.pointerId;
      offX = e.clientX - draft[sp.key].cx;
      offY = e.clientY - draft[sp.key].cy;
      h.classList.add('dragging');
      try { h.setPointerCapture(dragId); } catch {}
    });
    h.addEventListener('pointermove', (e) => {
      if (dragId === null || e.pointerId !== dragId) return;
      e.preventDefault();
      draft[sp.key].cx = e.clientX - offX;
      draft[sp.key].cy = e.clientY - offY;
      draft[sp.key].custom = true;
      syncHandlePos(sp.key);
    });
    const endDrag = (e) => {
      if (dragId === null || (e && e.pointerId !== dragId)) return;
      dragId = null;
      h.classList.remove('dragging');
      try { h.releasePointerCapture(e.pointerId); } catch {}
    };
    h.addEventListener('pointerup', endDrag);
    h.addEventListener('pointercancel', endDrag);
  }

  const closeEditor = () => {
    document.body.classList.remove('touch-layout-editing');
    window.removeEventListener('keydown', onKey);
    ov.remove();
    if (_editorOverlay === ov) _editorOverlay = null;
  };

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeEditor();
    }
  };
  window.addEventListener('keydown', onKey);

  ov.addEventListener('pointerdown', (e) => e.stopPropagation());
  ov.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  ov.querySelector('[data-act="reset"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    draft.joy = { ...defs.joy, custom: false };
    draft.interact = { ...defs.interact, custom: false };
    draft.sub = { ...defs.sub, custom: false };
    syncHandlePos('joy');
    syncHandlePos('interact');
    syncHandlePos('sub');
    showBanner('已重置为默认位置（点保存生效）');
  });

  ov.querySelector('[data-act="cancel"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeEditor();
  });

  ov.querySelector('[data-act="save"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const curVw = Math.max(240, window.innerWidth || 390);
    const curVh = Math.max(240, window.innerHeight || 844);
    const all = readAllLayouts();
    const next = {};
    if (draft.joy.custom) next.joy = { cx: +(draft.joy.cx / curVw).toFixed(4), cy: +(draft.joy.cy / curVh).toFixed(4) };
    if (draft.interact.custom) next.interact = { cx: +(draft.interact.cx / curVw).toFixed(4), cy: +(draft.interact.cy / curVh).toFixed(4) };
    if (draft.sub.custom) next.sub = { cx: +(draft.sub.cx / curVw).toFixed(4), cy: +(draft.sub.cy / curVh).toFixed(4) };
    if (Object.keys(next).length) all[orient] = next;
    else delete all[orient];
    writeAllLayouts(all);
    applyTouchLayout();
    emitTouchLayoutChange();
    closeEditor();
    showBanner(Object.keys(next).length ? '按键位置已保存' : '已恢复默认按键位置');
  });

  document.body.classList.add('touch-layout-editing');
  document.body.appendChild(ov);
  _editorOverlay = ov;
}
