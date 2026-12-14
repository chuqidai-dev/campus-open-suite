// CampusSuite 统一身份 HiUnia Script v9（29 极简尺规几何文字）模块 & 社团数字编号/小屋命名工具
// -----------------------------------------------------------------------------
// 1. 每位玩家拥有随机生成的 HiUnia 几何字符 ID（默认 4 字，支持 2~5 字，允许用户随机或点选 29 字自由修改）。
//    规范存储键为 '09-12-23-25'（对应 D4-U1-T6-O2）；前端全程按定稿规范无框裸排渲染 SVG 几何字。
// 2. 互加好友并设置私密备注后，仅对备注者本人显示备注名；未备注或非好友时，显示对方的 HiUnia 几何字符。
// 3. 每位玩家全站唯一 1 间小屋，自动连接到其加入的所有社团大厅，名称动态展示为「<备注名或HiUnia字符>的小屋」。

import {
  GLYPH_TRIM_X,
  GLYPH_VIEW_W,
  GLYPH_VIEW_H,
  GLYPH_DEFAULT_GAP,
  UNIA_GLYPHS,
  measureGlyphComboWidth,
  renderGlyphComboSvg,
  drawGlyphComboToCanvas,
  encodeGlyphKey,
} from './unia-glyphs.js';

export const UNIA_FAMILIES = [
  { id: 'line', title: '直线折角' },
  { id: 'dot',  title: '实心大点' },
  { id: 'arch', title: '挺拔圆拱' },
  { id: 'tri',  title: '锐利三角' },
  { id: 'ring', title: '清冷圆环' },
];

const _GLYPH_BY_CODE = new Map(UNIA_GLYPHS.map((g) => [g.code.toUpperCase(), g]));

export function glyphIdFromToken(tok) {
  const raw = String(tok == null ? '' : tok).trim();
  if (!raw) return -1;
  if (/^\d{1,2}$/.test(raw)) {
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n < UNIA_GLYPHS.length ? n : -1;
  }
  const byCode = _GLYPH_BY_CODE.get(raw.toUpperCase());
  return byCode ? byCode.id : -1;
}

export function formatGlyphCodes(glyphIds, sep = '-') {
  return (glyphIds || [])
    .map((id) => UNIA_GLYPHS[Number(id)]?.code || '')
    .filter(Boolean)
    .join(sep);
}

export function renderSingleGlyphSvg(glyphOrId, opts = {}) {
  const id = typeof glyphOrId === 'object' && glyphOrId ? glyphOrId.id : Number(glyphOrId);
  if (!Number.isInteger(id) || id < 0 || id >= UNIA_GLYPHS.length) return '';
  return renderGlyphComboSvg([id], {
    color: opts.color || 'currentColor',
    heightPx: opts.heightPx || 22,
    strokeWidth: opts.strokeWidth || 2.2,
    gap: 0,
  });
}

export {
  GLYPH_TRIM_X,
  GLYPH_VIEW_W,
  GLYPH_VIEW_H,
  GLYPH_DEFAULT_GAP,
  UNIA_GLYPHS,
  measureGlyphComboWidth,
  renderGlyphComboSvg,
  drawGlyphComboToCanvas,
  encodeGlyphKey,
};

export const PIXEL_ID_MIN_LEN = 2;
export const PIXEL_ID_MAX_LEN = 5;
export const PIXEL_ID_DEFAULT_LEN = 4;

const SIZE_HEIGHT_MAP = {
  xs: 14,
  sm: 17,
  md: 20,
  lg: 26,
  overhead: 15,
};

let _pixelCodeAlgo = null;

export function parsePixelIdToGlyphIds(raw) {
  let tokens = [];
  if (Array.isArray(raw)) {
    tokens = raw.map((x) => String(x));
  } else {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    tokens = s.split(/[\s\-·,./]+/).filter(Boolean);
  }
  if (tokens.length < PIXEL_ID_MIN_LEN || tokens.length > PIXEL_ID_MAX_LEN) return null;
  const ids = [];
  for (const tok of tokens) {
    const id = glyphIdFromToken(tok);
    if (id < 0) return null;
    ids.push(id);
  }
  return ids;
}

export function isValidPixelId(raw) {
  return Boolean(parsePixelIdToGlyphIds(raw));
}

export function generateRandomGlyphIds(len = PIXEL_ID_DEFAULT_LEN) {
  const n = Math.max(PIXEL_ID_MIN_LEN, Math.min(PIXEL_ID_MAX_LEN, Number(len) || PIXEL_ID_DEFAULT_LEN));
  const total = UNIA_GLYPHS.length;
  const picked = [];
  let guard = 0;
  const randInt = () => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % total;
    }
    return Math.floor(Math.random() * total);
  };
  while (picked.length < n && guard < 120) {
    guard++;
    const idx = randInt();
    if (!picked.includes(idx)) picked.push(idx);
  }
  while (picked.length < n) picked.push(randInt());
  return picked;
}

export function generateRandomPixelId(len = PIXEL_ID_DEFAULT_LEN) {
  return encodeGlyphKey(generateRandomGlyphIds(len));
}

export function deterministicGlyphIdsFromSeed(seed, len = PIXEL_ID_DEFAULT_LEN) {
  const raw = String(seed == null ? '' : seed).trim();
  if (!raw) return [];
  const parsed = parsePixelIdToGlyphIds(raw);
  if (parsed) return parsed;
  const total = UNIA_GLYPHS.length;
  let h1 = 2166136261 >>> 0;
  let h2 = 16777619 >>> 0;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (code * 31 + i), 2246822519) >>> 0;
  }
  const out = [];
  for (let i = 0; i < len; i++) {
    h1 = Math.imul(h1 ^ (h2 >>> (i % 13)), 16777619) >>> 0;
    h2 = (h2 + 0x9e3779b9 + (h1 >>> 3)) >>> 0;
    let idx = ((h1 ^ h2) >>> 0) % total;
    let tries = 0;
    while (out.includes(idx) && tries < total) {
      idx = (idx + 7) % total;
      tries++;
    }
    out.push(idx);
  }
  return out;
}

export function resolvePixelIdGlyphIds(seedOrId) {
  const parsed = parsePixelIdToGlyphIds(seedOrId);
  if (parsed) return parsed;
  return deterministicGlyphIdsFromSeed(seedOrId);
}

export function resolvePixelIdText(seedOrId) {
  const ids = resolvePixelIdGlyphIds(seedOrId);
  return ids.length ? encodeGlyphKey(ids) : '';
}

export function resolvePixelIdCodeLabel(seedOrId, sep = '-') {
  const ids = resolvePixelIdGlyphIds(seedOrId);
  return ids.length ? formatGlyphCodes(ids, sep) : '';
}

function rerenderAllPixelSlots() {
  if (typeof document === 'undefined') return;
  const nodes = document.querySelectorAll('.px-id-slot[data-pixel-seed]');
  for (const el of nodes) {
    const seed = el.dataset.pixelSeed || '';
    const size = el.dataset.pixelSize || 'sm';
    renderPixelCodeInto(el, seed, { size });
  }
}

export function setPixelCodeAlgorithm(fn) {
  _pixelCodeAlgo = typeof fn === 'function' ? fn : null;
  rerenderAllPixelSlots();
}

export function getPixelCodeAlgorithm() {
  return _pixelCodeAlgo;
}

export function renderPixelCodeInto(el, seed, opts = {}) {
  if (!el) return el;
  const safeSeed = String(seed == null ? '' : seed).trim();
  const size = opts.size || el.dataset.pixelSize || 'sm';
  el.dataset.pixelSeed = safeSeed;
  el.dataset.pixelSize = size;
  el.textContent = '';
  // 已取消火星文/几何字符默认名设定：无备注时不渲染任何火星文图形
  el.classList.add('is-placeholder');
  el.hidden = true;
  return el;
}

export function createPixelCodeSlotEl(seed, opts = {}) {
  const size = opts.size || 'sm';
  const el = document.createElement('span');
  el.className = `px-id-slot px-id-slot--${size} is-placeholder`;
  el.hidden = true;
  renderPixelCodeInto(el, seed, { ...opts, size });
  return el;
}

export function createIdentityEl({
  userId = 0,
  seed = '',
  pixelId = '',
  remark = '',
  isSelf = false,
  isGuest = false,
  size = 'sm',
  selfLabel = '',
  guestLabel = '',
  emptyLabel = undefined,
  title = '',
} = {}) {
  const cleanRemark = String(remark || '').trim();
  if (cleanRemark) {
    const sp = document.createElement('span');
    sp.className = `px-id-remark px-id-remark--${size}`;
    sp.textContent = cleanRemark;
    if (title) sp.title = title;
    return sp;
  }
  if (isSelf && selfLabel) {
    const sp = document.createElement('span');
    sp.className = `px-id-self px-id-self--${size}`;
    sp.textContent = selfLabel;
    return sp;
  }
  if (isGuest && guestLabel) {
    const sp = document.createElement('span');
    sp.className = `px-id-guest px-id-guest--${size}`;
    sp.textContent = guestLabel;
    return sp;
  }
  // 3D 头顶无备注一律留空隐藏（无火星文名字）
  if (size === 'overhead' || emptyLabel === '') {
    const sp = document.createElement('span');
    sp.className = `px-id-empty px-id-empty--${size}`;
    sp.hidden = true;
    return sp;
  }
  const fallbackTxt = emptyLabel !== undefined
    ? String(emptyLabel)
    : (isSelf ? '我' : (isGuest ? '访客' : '同学'));
  const sp = document.createElement('span');
  sp.className = `px-id-unnamed px-id-unnamed--${size}`;
  sp.textContent = fallbackTxt;
  if (title) sp.title = title;
  return sp;
}

export function formatCabinTitleText({ remark = '', isSelf = false } = {}) {
  const cleanRemark = String(remark || '').trim();
  if (cleanRemark) return `${cleanRemark}的小屋`;
  return isSelf ? '我的小屋' : '同学的小屋';
}

export function createCabinTitleEl({
  ownerUserId = 0,
  remark = '',
  pixelId = '',
  seed = '',
  isSelf = false,
  size = 'sm',
} = {}) {
  const wrap = document.createElement('span');
  wrap.className = `px-cabin-title px-cabin-title--${size}`;
  const cleanRemark = String(remark || '').trim();
  if (cleanRemark) {
    const rm = document.createElement('span');
    rm.className = `px-id-remark px-id-remark--${size}`;
    rm.textContent = cleanRemark;
    wrap.append(rm, document.createTextNode('的小屋'));
    return wrap;
  }
  wrap.append(document.createTextNode(isSelf ? '我的小屋' : '同学的小屋'));
  return wrap;
}

export function formatClubNo(clubOrNo) {
  if (clubOrNo == null) return '';
  if (typeof clubOrNo === 'object') {
    const raw = clubOrNo.clubNo || clubOrNo.club_no || clubOrNo.inviteCode || clubOrNo.invite_code || clubOrNo.name || '';
    const s = String(raw).replace(/^(?:社团\s*|no\.?\s*|#\s*)/i, '').trim();
    if (s) return s;
    const cid = Number(clubOrNo.id || clubOrNo.clubId || 0);
    return cid > 0 ? String(100000 + cid) : '';
  }
  return String(clubOrNo).replace(/^(?:社团\s*|no\.?\s*|#\s*)/i, '').trim();
}

export function formatClubLabel(clubOrNo, { prefix = '#' } = {}) {
  const no = formatClubNo(clubOrNo);
  return no ? `${prefix}${no}` : '社团';
}

export async function copyTextToClipboard(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(s);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = s;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, s.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function createClubCopyBtn(clubOrNo, { compact = false, label = '复制编号', onCopied = null } = {}) {
  const no = formatClubNo(clubOrNo);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = compact ? 'vc-club-copy-btn is-compact' : 'vc-club-copy-btn';
  btn.textContent = compact ? '复制' : label;
  btn.title = no ? `复制社团编号 ${no}` : '复制社团编号';
  btn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    if (!no) return;
    const ok = await copyTextToClipboard(no);
    if (ok) {
      const prev = btn.textContent;
      btn.classList.add('is-copied');
      btn.textContent = '已复制';
      if (typeof onCopied === 'function') onCopied(no, true);
      setTimeout(() => {
        btn.classList.remove('is-copied');
        btn.textContent = prev;
      }, 1500);
    } else if (typeof onCopied === 'function') {
      onCopied(no, false);
    }
  });
  return btn;
}

if (typeof window !== 'undefined') {
  window.__hibuaaSetPixelCodeAlgorithm = setPixelCodeAlgorithm;
  window.__hibuaaPixelIdentity = {
    UNIA_GLYPHS,
    UNIA_FAMILIES,
    PIXEL_ID_MIN_LEN,
    PIXEL_ID_MAX_LEN,
    PIXEL_ID_DEFAULT_LEN,
    setPixelCodeAlgorithm,
    getPixelCodeAlgorithm,
    parsePixelIdToGlyphIds,
    isValidPixelId,
    generateRandomGlyphIds,
    generateRandomPixelId,
    resolvePixelIdGlyphIds,
    resolvePixelIdText,
    resolvePixelIdCodeLabel,
    renderSingleGlyphSvg,
    renderGlyphComboSvg,
    renderPixelCodeInto,
    createPixelCodeSlotEl,
    createIdentityEl,
    formatCabinTitleText,
    createCabinTitleEl,
    formatClubNo,
    formatClubLabel,
    copyTextToClipboard,
    createClubCopyBtn,
  };
}
