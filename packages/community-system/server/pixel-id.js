// CampusSuite 玩家专属 HiUnia Script v9（29 极简尺规几何文字）后端编码与校验工具
// 规范存储格式：2 位数字编号用 '-' 拼接，例如 '09-12-23-25'（对应 D4-U1-T6-O2，2~5 字，默认 4 字 = 707,281 唯一）
'use strict';

const crypto = require('crypto');

const UNIA_GLYPH_CODES = Object.freeze([
  'L1', 'L2', 'L3', 'L4', 'L5', 'L6',
  'D1', 'D2', 'D3', 'D4', 'D5', 'D6',
  'U1', 'U2', 'U3', 'U4', 'U5', 'U6',
  'T1', 'T2', 'T3', 'T4', 'T5', 'T6',
  'O1', 'O2', 'O3', 'O4', 'O5',
]);
const UNIA_GLYPH_COUNT = UNIA_GLYPH_CODES.length; // 29
const CODE_TO_ID = new Map(UNIA_GLYPH_CODES.map((c, idx) => [c, idx]));

const PIXEL_ID_MIN_LEN = 2;
const PIXEL_ID_MAX_LEN = 5;
const PIXEL_ID_DEFAULT_LEN = 4;

function encodeGlyphKey(ids) {
  return ids.map((n) => String(n).padStart(2, '0')).join('-');
}

function formatGlyphCodes(ids, sep = '-') {
  return ids.map((n) => UNIA_GLYPH_CODES[n] || '').filter(Boolean).join(sep);
}

function generateRandomPixelId(len = PIXEL_ID_DEFAULT_LEN) {
  const n = Math.max(PIXEL_ID_MIN_LEN, Math.min(PIXEL_ID_MAX_LEN, Number(len) || PIXEL_ID_DEFAULT_LEN));
  const picked = [];
  let guard = 0;
  while (picked.length < n && guard < 100) {
    guard++;
    const idx = crypto.randomInt(0, UNIA_GLYPH_COUNT);
    if (!picked.includes(idx)) picked.push(idx);
  }
  while (picked.length < n) picked.push(crypto.randomInt(0, UNIA_GLYPH_COUNT));
  return encodeGlyphKey(picked);
}

function parseTokenToId(tok) {
  const s = String(tok == null ? '' : tok).trim().toUpperCase();
  if (!s) return -1;
  if (CODE_TO_ID.has(s)) return CODE_TO_ID.get(s);
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    if (Number.isInteger(n) && n >= 0 && n < UNIA_GLYPH_COUNT) return n;
  }
  return -1;
}

function normalizePixelId(raw) {
  let tokens = [];
  if (Array.isArray(raw)) {
    tokens = raw.map((x) => String(x));
  } else {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) {
      return { ok: false, value: '', ids: [], codeLabel: '', error: `请选择 ${PIXEL_ID_MIN_LEN}~${PIXEL_ID_MAX_LEN} 个 HiUnia 字符` };
    }
    tokens = s.split(/[\s\-·,./]+/).filter(Boolean);
  }
  if (tokens.length < PIXEL_ID_MIN_LEN || tokens.length > PIXEL_ID_MAX_LEN) {
    return { ok: false, value: '', ids: [], codeLabel: '', error: `HiUnia 字符 ID 需由 ${PIXEL_ID_MIN_LEN}~${PIXEL_ID_MAX_LEN} 个字符组成` };
  }
  const ids = [];
  for (const tok of tokens) {
    const id = parseTokenToId(tok);
    if (id < 0) {
      return { ok: false, value: '', ids: [], codeLabel: '', error: '只能使用系统设计的 29 个 HiUnia 几何字符' };
    }
    ids.push(id);
  }
  return {
    ok: true,
    value: encodeGlyphKey(ids),
    ids,
    codeLabel: formatGlyphCodes(ids, '-'),
    error: '',
  };
}

function isValidPixelId(raw) {
  return normalizePixelId(raw).ok;
}

function allocateUniquePixelId(existsFn, len = PIXEL_ID_DEFAULT_LEN) {
  for (let i = 0; i < 80; i++) {
    const cand = generateRandomPixelId(len);
    if (!existsFn(cand)) return cand;
  }
  for (let i = 0; i < 80; i++) {
    const cand = generateRandomPixelId(PIXEL_ID_MAX_LEN);
    if (!existsFn(cand)) return cand;
  }
  return generateRandomPixelId(PIXEL_ID_MAX_LEN);
}

module.exports = {
  UNIA_GLYPH_CODES,
  UNIA_GLYPH_COUNT,
  PIXEL_ID_MIN_LEN,
  PIXEL_ID_MAX_LEN,
  PIXEL_ID_DEFAULT_LEN,
  encodeGlyphKey,
  formatGlyphCodes,
  generateRandomPixelId,
  normalizePixelId,
  isValidPixelId,
  allocateUniquePixelId,
};
