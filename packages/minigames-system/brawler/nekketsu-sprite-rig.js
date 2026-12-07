/**
 * 北航校园 14 套高清热血小人 (buaa_hd) 统一 2D 精灵绘制驱动
 *
*/
import {
  getEmoteIconCanvas,
  resolveActiveEmote,
} from './nekketsu-emotes.js';

export const BUAA_HD_CHARS = Array.from({ length: 14 }, (_, id) => ({ id }));

let buaaHdImg = null;
let buaaHdReady = false;
let buaaHdMaskImg = null;
let buaaHdMaskReady = false;
let buaaHdSrcPixels = null;
let buaaHdMaskPixels = null;
let buaaHdAtlasW = 0;

function ensureBuaaHdPixelBuffers() {
  if (buaaHdSrcPixels && buaaHdMaskPixels) return true;
  if (!buaaHdReady || !buaaHdMaskReady || !buaaHdImg || !buaaHdMaskImg) return false;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
  const w = buaaHdImg.naturalWidth || buaaHdImg.width;
  const h = buaaHdImg.naturalHeight || buaaHdImg.height;
  if (!w || !h) return false;
  const c1 = document.createElement('canvas');
  c1.width = w; c1.height = h;
  const g1 = c1.getContext('2d', { willReadFrequently: true });
  g1.imageSmoothingEnabled = false;
  g1.drawImage(buaaHdImg, 0, 0);
  buaaHdSrcPixels = g1.getImageData(0, 0, w, h).data;

  const c2 = document.createElement('canvas');
  c2.width = w; c2.height = h;
  const g2 = c2.getContext('2d', { willReadFrequently: true });
  g2.imageSmoothingEnabled = false;
  g2.drawImage(buaaHdMaskImg, 0, 0);
  buaaHdMaskPixels = g2.getImageData(0, 0, w, h).data;
  buaaHdAtlasW = w;
  return true;
}

export function ensureExternalAtlases() {
  if (typeof Image === 'undefined') return;
  if (!buaaHdImg) {
    buaaHdImg = new Image();
    buaaHdImg.onload = () => { buaaHdReady = true; buaaHdSrcPixels = null; };
    buaaHdImg.onerror = () => { buaaHdReady = false; };
    buaaHdImg.src = 'nekketsu/assets/campus_13chars_24poses_2x.png';
  }
  if (!buaaHdMaskImg) {
    buaaHdMaskImg = new Image();
    buaaHdMaskImg.onload = () => { buaaHdMaskReady = true; buaaHdMaskPixels = null; };
    buaaHdMaskImg.onerror = () => { buaaHdMaskReady = false; };
    buaaHdMaskImg.src = 'nekketsu/assets/campus_13chars_24poses_mask_2x.png';
  }
}

export function getExternalAtlasState() {
  ensureExternalAtlases();
  return { buaaHdImg, buaaHdReady, buaaHdMaskReady };
}

const BUAA_HD_RECOLOR_CACHE = new Map();
const MAX_BUAA_HD_CACHE = 640;
const BUAA_HD_DASH_PASS_CACHE = new Map();
const MAX_DASH_PASS_CACHE = 160;
const BUAA_HD_ROW_METRICS = new Map();

function getBuaaRowRunMetrics(row) {
  const r = ((Number(row) || 0) % BUAA_HD_CHARS.length + BUAA_HD_CHARS.length) % BUAA_HD_CHARS.length;
  if (BUAA_HD_ROW_METRICS.has(r)) return BUAA_HD_ROW_METRICS.get(r);
  if (!ensureBuaaHdPixelBuffers()) return null;

  const src = buaaHdSrcPixels;
  const msk = buaaHdMaskPixels;
  const aw = buaaHdAtlasW;
  const sy0 = r * 80;

  const analyzePants = (col) => {
    const sx0 = col * 80;
    let minY = 80, minX = 80, maxX = -1;
    for (let y = 32; y < 76; y++) {
      const rowOff = (sy0 + y) * aw + sx0;
      for (let x = 0; x < 80; x++) {
        const i = (rowOff + x) * 4;
        if (msk[i + 3] >= 128 && msk[i] > 128 && msk[i + 2] > 128) {
          if (y < minY) minY = y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    if (minY >= 80) { minY = 50; minX = 24; maxX = 56; }
    let sum = 0, cnt = 0;
    for (let y = minY; y < 76; y++) {
      const rowOff = (sy0 + y) * aw + sx0;
      for (let x = 0; x < 80; x++) {
        if (src[(rowOff + x) * 4 + 3] >= 128) { sum += x; cnt++; }
      }
    }
    return { minY, minX, maxX, cx: cnt > 0 ? Math.round(sum / cnt) : 40 };
  };

  const i0 = analyzePants(0);
  const i2 = analyzePants(2);
  let tSum = 0, tCnt = 0;
  for (let y = Math.max(0, i2.minY - 14); y < i2.minY; y++) {
    const rowOff = (sy0 + y) * aw + 160;
    for (let x = 0; x < 80; x++) {
      if (src[(rowOff + x) * 4 + 3] >= 128) { tSum += x; tCnt++; }
    }
  }
  const cx2 = tCnt > 0 ? Math.round(tSum / tCnt) : 40;
  const dx = Math.round((cx2 - i0.cx) / 2) * 2;
  let upperDy = Math.max(-6, Math.min(2, i0.minY - i2.minY));
  upperDy -= upperDy % 2;

  // 统计 col 1 脚底高度，用于统一 14 个角色的走路步态离地弹跳（消除悬空或僵硬）
  let c1MaxY = 0;
  for (let y = 79; y >= 40; y--) {
    const rowOff = (sy0 + y) * aw + 80;
    let found = false;
    for (let x = 0; x < 80; x++) {
      if (src[(rowOff + x) * 4 + 3] >= 128) { found = true; break; }
    }
    if (found) { c1MaxY = y; break; }
  }

  const m = {
    p0: i0.minY,
    p2: i2.minY,
    legMinX: Math.max(0, i0.minX - 4),
    legMaxX: Math.min(79, i0.maxX + 4),
    dx,
    upperDy,
    c1MaxY,
  };
  BUAA_HD_ROW_METRICS.set(r, m);
  return m;
}

/**
 * 像素级合成冲刺收腿过渡帧（dash_pass）：复用 col 2 前倾奔跑上身 + col 0 收腿落地双脚，
 * 严格按部位掩码裁切腰线并原生支持自定义发色/上衣/下装实时换色，彻底解决冲刺缺过渡帧抽搐感
*/
function getDashPassBuaaCell(row, customHairColor = '', customShirtColor = '', customPantsColor = '') {
  const m = getBuaaRowRunMetrics(row);
  if (!m) return null;
  const r = ((Number(row) || 0) % BUAA_HD_CHARS.length + BUAA_HD_CHARS.length) % BUAA_HD_CHARS.length;
  const hHex = customHairColor ? String(customHairColor).trim().toLowerCase() : '';
  const sHex = customShirtColor ? String(customShirtColor).trim().toLowerCase() : '';
  const pHex = customPantsColor ? String(customPantsColor).trim().toLowerCase() : '';
  const key = `${r}|${hHex}|${sHex}|${pHex}`;
  const hit = BUAA_HD_DASH_PASS_CACHE.get(key);
  if (hit) return hit;

  if (BUAA_HD_DASH_PASS_CACHE.size >= MAX_DASH_PASS_CACHE) {
    let n = 0;
    for (const k of BUAA_HD_DASH_PASS_CACHE.keys()) {
      BUAA_HD_DASH_PASS_CACHE.delete(k);
      if (++n >= 40) break;
    }
  }

  const hairRgb = hHex ? parseHex(hHex, null) : null;
  const shirtRgb = sHex ? parseHex(sHex, null) : null;
  const pantsRgb = pHex ? parseHex(pHex, null) : null;

  const cv = document.createElement('canvas');
  cv.width = 80;
  cv.height = 80;
  const ctx = cv.getContext('2d');
  const outImg = ctx.createImageData(80, 80);
  const dst = outImg.data;
  const src = buaaHdSrcPixels;
  const msk = buaaHdMaskPixels;
  const aw = buaaHdAtlasW;
  const sy0 = r * 80;

  const writePixel = (si, di) => {
    const a = src[si + 3];
    if (a < 128) return;
    if ((hairRgb || shirtRgb || pantsRgb) && msk[si + 3] >= 128) {
      const mR = msk[si], mG = msk[si + 1], mB = msk[si + 2];
      const target =
        (mR > 128 && mB < 128) ? hairRgb :
        (mR < 128 && mB > 128) ? shirtRgb :
        (mR > 128 && mB > 128) ? pantsRgb : null;
      if (target) {
        const [nr, ng, nb] = applyMaskTint(target, mG);
        dst[di] = nr; dst[di + 1] = ng; dst[di + 2] = nb; dst[di + 3] = a;
        return;
      }
    }
    dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = a;
  };

  // 1) 下半身（col 0 并拢收腿与落地双脚，严格裁切至腿部 X 范围防袖子/挎包残留）
  for (let y = m.p0; y < 80; y++) {
    const srcRowOff = (sy0 + y) * aw;
    const dstRowOff = y * 80;
    for (let x = m.legMinX; x <= m.legMaxX; x++) {
      const tx = x + m.dx;
      if (tx < 0 || tx >= 80) continue;
      writePixel((srcRowOff + x) * 4, (dstRowOff + tx) * 4);
    }
  }

  // 2) 上半身（col 2 前倾奔跑头脸与摆臂躯干，剔除裤装像素与腰缘多余外探黑边）
  for (let y = 0; y < m.p2; y++) {
    const ty = y + m.upperDy;
    if (ty < 0 || ty >= 80) continue;
    const srcRowOff = (sy0 + y) * aw + 160;
    const dstRowOff = ty * 80;
    for (let x = 0; x < 80; x++) {
      const si = (srcRowOff + x) * 4;
      if (src[si + 3] < 128) continue;
      if (msk[si + 3] >= 128 && msk[si] > 128 && msk[si + 2] > 128) continue;
      if (y >= m.p2 - 2 && src[si] < 45 && src[si + 1] < 45 && src[si + 2] < 45) {
        if (x < m.legMinX + m.dx - 2 || x > m.legMaxX + m.dx + 2) continue;
      }
      writePixel(si, (dstRowOff + x) * 4);
    }
  }

  ctx.putImageData(outImg, 0, 0);
  BUAA_HD_DASH_PASS_CACHE.set(key, cv);
  return cv;
}

function applyMaskTint(targetRgb, shade) {
  const f = shade / 180;
  const r = targetRgb[0], g = targetRgb[1], b = targetRgb[2];
  if (f <= 1.0) {
    return [Math.round(r * f), Math.round(g * f), Math.round(b * f)];
  }
  const boost = (f - 1.0) * 0.65;
  return [
    Math.min(255, Math.round(r + (255 - r) * boost)),
    Math.min(255, Math.round(g + (255 - g) * boost)),
    Math.min(255, Math.round(b + (255 - b) * boost)),
  ];
}

/**
 * 13 套北航校园 2D 高清热血小人实时像素级换色（支持头发/帽、上衣、下装独立换色，保留原画阴影与黑边）
*/
export function getRecoloredBuaaHdCell(row, col, customHairColor = '', customShirtColor = '', customPantsColor = '') {
  const hHex = customHairColor ? String(customHairColor).trim().toLowerCase() : '';
  const sHex = customShirtColor ? String(customShirtColor).trim().toLowerCase() : '';
  const pHex = customPantsColor ? String(customPantsColor).trim().toLowerCase() : '';
  if (!hHex && !sHex && !pHex) return null;
  if (!ensureBuaaHdPixelBuffers()) return null;

  const r = ((Number(row) || 0) % BUAA_HD_CHARS.length + BUAA_HD_CHARS.length) % BUAA_HD_CHARS.length;
  const c = ((Number(col) || 0) % 24 + 24) % 24;
  const key = `${r}|${c}|${hHex}|${sHex}|${pHex}`;
  const hit = BUAA_HD_RECOLOR_CACHE.get(key);
  if (hit) return hit;

  if (BUAA_HD_RECOLOR_CACHE.size >= MAX_BUAA_HD_CACHE) {
    let n = 0;
    for (const k of BUAA_HD_RECOLOR_CACHE.keys()) {
      BUAA_HD_RECOLOR_CACHE.delete(k);
      if (++n >= 120) break;
    }
  }

  const hairRgb = hHex ? parseHex(hHex, null) : null;
  const shirtRgb = sHex ? parseHex(sHex, null) : null;
  const pantsRgb = pHex ? parseHex(pHex, null) : null;
  if (!hairRgb && !shirtRgb && !pantsRgb) return null;

  const cv = document.createElement('canvas');
  cv.width = 80;
  cv.height = 80;
  const ctx = cv.getContext('2d');
  const outImg = ctx.createImageData(80, 80);
  const dst = outImg.data;
  const src = buaaHdSrcPixels;
  const msk = buaaHdMaskPixels;
  const aw = buaaHdAtlasW;
  const sx0 = c * 80;
  const sy0 = r * 80;

  for (let y = 0; y < 80; y++) {
    const srcRowOff = (sy0 + y) * aw + sx0;
    const dstRowOff = y * 80;
    for (let x = 0; x < 80; x++) {
      const si = (srcRowOff + x) * 4;
      const di = (dstRowOff + x) * 4;
      const a = src[si + 3];
      if (a < 128) {
        dst[di + 3] = 0;
        continue;
      }
      const mA = msk[si + 3];
      if (mA >= 128) {
        const mR = msk[si];
        const mG = msk[si + 1];
        const mB = msk[si + 2];
        const target =
          (mR > 128 && mB < 128) ? hairRgb :
          (mR < 128 && mB > 128) ? shirtRgb :
          (mR > 128 && mB > 128) ? pantsRgb : null;
        if (target) {
          const [nr, ng, nb] = applyMaskTint(target, mG);
          dst[di] = nr; dst[di + 1] = ng; dst[di + 2] = nb; dst[di + 3] = a;
          continue;
        }
      }
      dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = a;
    }
  }
  ctx.putImageData(outImg, 0, 0);
  BUAA_HD_RECOLOR_CACHE.set(key, cv);
  return cv;
}

function parseHex(hex, fallback) {
  if (!hex || typeof hex !== 'string') return fallback;
  const s = hex.replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  if (full.length !== 6) return fallback;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function resolveFighterPoseName(f, frame = 0) {
  const st = f.state || 'idle';
  const t = f.animTimer ?? frame;
  switch (st) {
    case 'idle':
      if (f.heldFighterSlot !== null && f.heldFighterSlot !== undefined) return 'carry';
      if (f.heldWeaponId !== null && f.heldWeaponId !== undefined) return 'weapon_hold';
      return Math.floor(t / 22) % 2 === 0 ? 'idle' : 'idle2';
    case 'walk':
      if (f.heldFighterSlot !== null && f.heldFighterSlot !== undefined) return 'carry';
      // 经典 4 拍热血走跑节奏（每拍 6 帧 = 10Hz）：收腿踩地(0) → 跨步(1) → 收腿踩地(0) → 跨步(1)
      return `walk${Math.floor(t / 6) % 4}`;
    case 'dash':
      // 经典 4 拍热血冲刺循环（每拍 4 帧 = 15Hz）：跨步伸腿(2) → 收腿蹬地(dash_pass) → 低姿猛推(18) → 收腿回摆(dash_pass)
      return `dash${Math.floor(t / 4) % 4}`;
    case 'skid':
      return 'skid';
    case 'jump': {
      const vz = f.vz ?? 0;
      if (vz > 1.2) return 'jump_up';
      if (vz < -1.0) return 'jump_fall';
      return 'jump_apex';
    }
    case 'punch':
      if (f.stateTimer >= 11) return 'punch1';
      if (f.stateTimer >= 4) return 'punch2';
      return 'punch3';
    case 'kick':
      if (f.stateTimer >= 11) return 'kick1';
      if (f.stateTimer >= 4) return 'kick2';
      return 'kick3';
    case 'jump_kick':
      return 'jump_kick';
    case 'special': {
      const sp = f.pvpSkillId || 'dragon_feet';
      if (sp === 'headbutt' || sp === 'human_torpedo') return 'headbutt';
      if (sp === 'weapon_magic') return 'throw';
      if (sp === 'nitro_dash') return `dash${Math.floor(t / 3) % 4}`;
      if (sp === 'mach_kick' || sp === 'dragon_kick' || sp === 'dragon_feet') {
        return Math.floor(t / 3) % 2 === 0 ? 'mach_kick' : 'jump_kick';
      }
      return Math.floor(t / 3) % 2 === 0 ? 'mach_punch' : 'punch2';
    }
    case 'weapon_swing':
      return f.stateTimer > 9 ? 'weapon_hold' : 'weapon_swing';
    case 'guard': return 'guard';
    case 'hit': return 'hit';
    case 'knockback': return 'knockback';
    case 'down': return 'down';
    case 'ko': return 'ko';
    case 'pickup': return 'pickup';
    case 'carry': return 'carry';
    case 'throw': return 'throw';
    case 'climb': return Math.floor(t / 7) % 2 === 0 ? 'climb1' : 'climb2';
    case 'swim': return Math.floor(t / 8) % 2 === 0 ? 'swim1' : 'swim2';
    case 'victory': return Math.floor(t / 11) % 2 === 0 ? 'victory' : 'idle';
    case 'sit': return 'sit';
    case 'cheer': return Math.floor(t / 10) % 2 === 0 ? 'cheer' : 'idle2';
    case 'soccer_kick': return 'soccer_kick';
    case 'dribble': return 'dribble';
    case 'dodge_throw': return 'throw';
    default: return 'idle';
  }
}

function mapBuaaHdPoseCol(pose) {
  // 精准映射到 campus_13chars_24poses_2x.png 的 24 列动作（0..23，脚底严格锁定 y=35/40；-2 代表合成冲刺收腿过渡帧 dash_pass）
  if (pose === 'idle' || pose === 'idle2') return 0;
  if (pose.startsWith('walk')) return (parseInt(pose.slice(4), 10) || 0) % 2 === 0 ? 0 : 1;
  if (pose.startsWith('dash')) {
    const step = (parseInt(pose.slice(4), 10) || 0) % 4;
    return step === 0 ? 2 : step === 2 ? 18 : -2;
  }
  if (pose === 'skid' || pose === 'pickup' || pose === 'sit') return 5;
  if (pose.startsWith('jump') && pose !== 'jump_kick') return 3;
  if (pose.startsWith('punch')) return 4;
  if (pose.startsWith('kick') || pose === 'mach_kick' || pose === 'soccer_kick') return 6;
  if (pose === 'jump_kick') return 7;
  if (pose === 'mach_punch') return 8;
  if (pose === 'headbutt') return 9;
  if (pose === 'guard') return 10;
  if (pose === 'throw' || pose === 'carry' || pose === 'dodge_throw') return 11;
  if (pose === 'hit') return 12;
  if (pose === 'knockback') return 13;
  if (pose === 'down') return 14;
  if (pose === 'ko') return 15;
  if (pose === 'climb1') return 16;
  if (pose === 'climb2') return 17;
  if (pose === 'dribble') return 18;
  if (pose === 'swim1') return 19;
  if (pose === 'swim2') return 20;
  if (pose === 'weapon_hold') return 21;
  if (pose === 'weapon_swing') return 22;
  if (pose === 'victory' || pose === 'cheer') return 23;
  return 0;
}

/**
 * 原版 FC《热血进行曲》调色板受击单色闪烁缓存（保留黑色像素外轮廓与瞪眼张嘴线条，内部转为高反差纯白 / 痛感橘红）
*/
const BUAA_HD_FLASH_CACHE = new Map();
function getPaletteFlashBuaaCell(row, col, mode = 'white') {
  if (!buaaHdReady || !buaaHdImg || typeof document === 'undefined') return null;
  const r = ((Number(row) || 0) % BUAA_HD_CHARS.length + BUAA_HD_CHARS.length) % BUAA_HD_CHARS.length;
  const c = ((Number(col) || 0) % 24 + 24) % 24;
  const key = `${r}|${c}|${mode}`;
  const hit = BUAA_HD_FLASH_CACHE.get(key);
  if (hit) return hit;
  if (BUAA_HD_FLASH_CACHE.size > 240) BUAA_HD_FLASH_CACHE.clear();

  const cv = document.createElement('canvas');
  cv.width = 80; cv.height = 80;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;

  if (ensureBuaaHdPixelBuffers()) {
    const out = g.createImageData(80, 80);
    const dst = out.data;
    const src = buaaHdSrcPixels;
    const aw = buaaHdAtlasW;
    const sx0 = c * 80, sy0 = r * 80;
    const fillR = mode === 'red' ? 255 : 255;
    const fillG = mode === 'red' ? 92  : 252;
    const fillB = mode === 'red' ? 52  : 238;
    for (let y = 0; y < 80; y++) {
      const rowOff = (sy0 + y) * aw + sx0;
      const dstOff = y * 80;
      for (let x = 0; x < 80; x++) {
        const si = (rowOff + x) * 4;
        const a = src[si + 3];
        if (a < 128) continue;
        const di = (dstOff + x) * 4;
        const pr = src[si], pg = src[si + 1], pb = src[si + 2];
        // 保留深黑描边与五官线条，让单色闪白依然能清晰看到夸张吃痛表情
        if (pr < 54 && pg < 54 && pb < 54) {
          dst[di] = mode === 'red' ? 58 : 30;
          dst[di + 1] = 16;
          dst[di + 2] = 20;
          dst[di + 3] = a;
        } else {
          dst[di] = fillR;
          dst[di + 1] = fillG;
          dst[di + 2] = fillB;
          dst[di + 3] = a;
        }
      }
    }
    g.putImageData(out, 0, 0);
  } else {
    g.drawImage(buaaHdImg, c * 80, r * 80, 80, 80, 0, 0, 80, 80);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = mode === 'red' ? '#ff5c34' : '#fffce8';
    g.fillRect(0, 0, 80, 80);
  }
  BUAA_HD_FLASH_CACHE.set(key, cv);
  return cv;
}

export function drawNekketsuFighter(ctx, f, sx, sy, frame, opts = {}) {
  ensureExternalAtlases();
  const isPreview = !!opts.preview;
  const view = opts.view || 'side';
  const facing = f.facing >= 0 ? 1 : -1;
  const st = f.state || 'idle';
  const pose = opts.forcePose || resolveFighterPoseName(f, frame);

  // 街机硬派受击震颤：攻方纹丝不动定格在伸拳极限，守方剧烈 ±3.5px 横向震颤，零特效也拳拳入肉
  const shudderAmp = (f.shudderTimer || 0) >= 5 ? 3.5 : 2.2;
  const shudder = !isPreview && f.shudderTimer > 0 ? (f.shudderTimer % 2 === 0 ? -shudderAmp : shudderAmp) : 0;
  const maxT = f.attackMaxTimer || 14;
  let atkLungeX = 0;
  if (!isPreview && (st === 'punch' || st === 'kick' || st === 'weapon_swing')) {
    if (f.stateTimer > maxT - 2) atkLungeX = -facing * 2.0; // 2帧收肘蓄力后拉
    else if (f.stateTimer >= 3) atkLungeX = facing * ((f.comboStep || 1) >= 3 || st === 'weapon_swing' ? 5.0 : 3.2); // 爆发跨步突刺
  }
  const px = Math.round(sx + shudder + atkLungeX);
  const py = Math.round(sy);

  ctx.save();
  if (!isPreview && f.invulnTimer > 8 && Math.floor(f.invulnTimer / 3) % 2 === 0 && st !== 'ko' && st !== 'hit') {
    ctx.globalAlpha = 0.54;
  }

  const isLowHpPanting = !isPreview && f.hp > 0 && f.maxHp > 0 && f.hp <= f.maxHp * 0.28 && st === 'idle';
  const activeEmote = opts.forceEmote
    ? { kind: opts.forceEmote, phase: Math.floor((frame || 0) / 8) % 2 }
    : (!isPreview
        ? (resolveActiveEmote(f, frame) || (isLowHpPanting ? { kind: 'sweat', phase: Math.floor((frame || 0) / 10) % 2 } : null))
        : null);

  const drawOverlayEmote = () => {
    if (!activeEmote) return;
    const icon = getEmoteIconCanvas(activeEmote.kind, activeEmote.phase);
    if (!icon) return;
    const bob = activeEmote.kind === 'sweat' ? activeEmote.phase : -activeEmote.phase;
    ctx.drawImage(icon, Math.round(px + 7), Math.round(py - 36 + bob));
  };

  if (buaaHdReady && buaaHdImg) {
    let col = view === 'back' ? (Math.floor((f.animTimer || frame) / 8) % 2 === 0 ? 16 : 17) : mapBuaaHdPoseCol(pose);
    // 纯像素肢体动作反馈（零花哨遮挡特效）：
    // - 出拳：col 11(收肘蓄力) -> col 4(一段直刺拳) -> col 8(二段连打捣腹) -> col 23(三段跨步大摆拳重击)
    // - 出脚：col 5(屈膝蓄力) -> col 6(快侧踹) -> col 7(三段腾空重飞踢)
    // - 挥棒/持棒：切无烘焙木棍帧(col 0 / 11 / 23)，由真实武器精灵完成 -70° -> +45° 猛劈，彻底消除双武器重影
    // - 受击：一段 col 12(仰头瞠目) -> 二段 col 9(90°捂肚子折腰吃痛)
    if (!isPreview && view !== 'back') {
      if (st === 'punch') {
        if (f.stateTimer > maxT - 2) col = 11;
        else if (f.stateTimer >= 3) {
          const cs = f.comboStep || 1;
          col = (cs >= 3 || f.isDashing) ? 23 : (cs === 2 ? 8 : 4);
        } else col = 1;
      } else if (st === 'kick') {
        if (f.stateTimer > maxT - 2) col = 5;
        else if (f.stateTimer >= 3) col = ((f.comboStep || 1) >= 3 || f.isDashing) ? 7 : 6;
        else col = 2;
      } else if (st === 'weapon_swing') {
        col = f.stateTimer > maxT - 3 ? 11 : 23;
      } else if (pose === 'weapon_hold') {
        col = 0;
      } else if (st === 'hit') {
        col = f.hitPoseVariant === 'gut' ? 9 : 12;
      } else if (f.carriedBySlot !== null && f.carriedBySlot !== undefined) {
        // 原版被对手举在头顶时慌张蹬腿挣扎动画
        col = Math.floor((frame || 0) / 5) % 2 === 0 ? 13 : 14;
      }
    }
    const row = ((Number(f.hdCharId) || 0) % BUAA_HD_CHARS.length + BUAA_HD_CHARS.length) % BUAA_HD_CHARS.length;
    const flipX = (st === 'special' && f.pvpSkillId === 'dragon_feet')
      ? (Math.floor((f.animTimer || frame) / 3) % 2 === 0 ? 1 : -1)
      : facing;
    let sq = !isPreview && f.landSquashTimer > 0 ? 0.88 : 1.0;
    let stX = !isPreview && f.landSquashTimer > 0 ? 1.12 : 1.0;
    if (!isPreview) {
      if ((f.hitSquashTimer || 0) > 0) {
        stX = 1.13; sq = 0.90;
      } else if (isLowHpPanting) {
        // 原版濒死红血大口喘息起伏
        const breath = Math.floor((frame || 0) / 10) % 2 === 0;
        sq = breath ? 0.95 : 1.02;
        stX = breath ? 1.04 : 0.99;
      } else if ((st === 'punch' || st === 'kick' || st === 'weapon_swing') && f.stateTimer >= 4 && f.stateTimer <= maxT - 2) {
        stX = (f.comboStep || 1) >= 3 ? 1.12 : 1.07;
        sq = (f.comboStep || 1) >= 3 ? 0.94 : 0.96;
      } else if ((st === 'punch' || st === 'kick' || st === 'weapon_swing') && f.stateTimer > maxT - 2) {
        stX = 0.93; sq = 1.05;
      }
    }
    const swimBob = st === 'swim' ? (Math.sin((f.animTimer || frame) * 0.25) > 0 ? 1 : 0) : 0;
    const isDashPass = col === -2;
    const drawCol = isDashPass ? 0 : col;
    const runMetrics = (st === 'walk' && col === 1) ? getBuaaRowRunMetrics(row) : null;
    const runBobY = st === 'swim'
      ? 6 + swimBob
      : (st === 'walk' && col === 1)
        ? (runMetrics && runMetrics.c1MaxY >= 69 ? -1 : runMetrics && runMetrics.c1MaxY <= 65 ? 1 : 0)
        : ((st === 'dash' || (st === 'special' && f.pvpSkillId === 'nitro_dash')) && col === 2)
          ? -1
          : 0;
    ctx.save();
    ctx.translate(px, py + runBobY);
    if (!isPreview && st === 'knockback' && (opts.relZ ?? f.z) > 2) {
      ctx.translate(0, -14);
      ctx.rotate(-facing * 0.28);
      ctx.translate(0, 14);
    }
    ctx.scale((flipX < 0 ? -1 : 1) * stX, sq);
    ctx.imageSmoothingEnabled = false;
    const dashPassCell = isDashPass
      ? getDashPassBuaaCell(
          row,
          f.outfit?.customHairColor || '',
          f.outfit?.customShirtColor || '',
          f.outfit?.customPantsColor || ''
        )
      : null;
    if (dashPassCell) {
      ctx.drawImage(dashPassCell, 0, 0, 80, 80, -20, -35, 40, 40);
    } else {
      const recolored = getRecoloredBuaaHdCell(
        row,
        drawCol,
        f.outfit?.customHairColor || '',
        f.outfit?.customShirtColor || '',
        f.outfit?.customPantsColor || ''
      );
      if (recolored) {
        ctx.drawImage(recolored, 0, 0, 80, 80, -20, -35, 40, 40);
      } else {
        ctx.drawImage(buaaHdImg, drawCol * 80, row * 80, 80, 80, -20, -35, 40, 40);
      }
    }
    // 原版 FC 调色板受击单色双拍闪烁（第 1 拍高反差纯白剪影 -> 原色间隙 -> 第 2 拍暖橘红痛感闪烁，保留五官线条且零光污染）
    const hft = !isPreview ? (f.hitFlashTimer || 0) : 0;
    if (hft > 0) {
      let flashMode = null;
      if (hft >= 7) flashMode = 'white';
      else if (hft === 4 || hft === 3) flashMode = 'red';
      else if (hft === 1) flashMode = 'white';
      if (flashMode) {
        const flashCv = getPaletteFlashBuaaCell(row, isDashPass ? 2 : drawCol, flashMode);
        if (flashCv) {
          ctx.save();
          ctx.globalAlpha = flashMode === 'white' ? 0.94 : 0.86;
          ctx.drawImage(flashCv, 0, 0, 80, 80, -20, -35, 40, 40);
          ctx.restore();
        }
      }
    }
    ctx.restore();

    // 原版倒地 / K.O. 头顶旋转像素小金星（1px 黑描边锐利像素星，无泛光）
    if (!isPreview && (st === 'ko' || (st === 'down' && (f.downTimer || 0) > 10))) {
      for (let i = 0; i < 3; i++) {
        const ang = ((frame || 0) * 0.16) + i * ((Math.PI * 2) / 3);
        const sxStar = Math.round(px + Math.cos(ang) * 9);
        const syStar = Math.round(py - 16 + Math.sin(ang) * 3.2);
        ctx.fillStyle = '#181018';
        ctx.fillRect(sxStar - 2, syStar - 2, 4, 4);
        ctx.fillStyle = i % 2 === 0 ? '#ffe55c' : '#ffffff';
        ctx.fillRect(sxStar - 1, syStar - 1, 2, 2);
      }
    }
    if (st === 'swim') {
      ctx.fillStyle = '#32a8cf';
      ctx.fillRect(px - 12, py + 3, 24, 3);
      ctx.fillStyle = '#c8f8ff';
      const rip = (Math.floor((f.animTimer || frame) / 6) % 2) * 2;
      ctx.fillRect(px - 10 + rip, py + 3, 7, 1);
      ctx.fillRect(px + 2 - rip, py + 4, 7, 1);
    }
    drawOverlayEmote();
  }
  ctx.restore();
}
