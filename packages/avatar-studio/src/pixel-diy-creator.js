/**
 * Campus Open Suite 3D 像素小人 · 统一 ~1.50 cm/px 正/背双画板二转三 DIY 引擎 (pixel-diy-creator.js)
 *
 * 与全站正式角色标准（27×27 齐边方头 + 20×12 透明额头像素脸 + 23×29 奇数对称服装）1:1 像素对齐：
 * 1. 发型二转三（前发 37×37 + 后发 27×34，~1.50 cm/px）：
 *    - 前发 37×37：上 10 行 (y=0..9) 为头顶饰件/猫耳/呆毛/发箍（直立挤出于齐边头冠上方）；
 *      下 27 行 (y=10..36) 中间 27 列 (x=5..31) 直接 1:1 绘制到 head_front 27×27（自动贴发生成 1px 淡暖桃影），
 *      左右各 5 列 (x=0..4, x=32..36) 折弯绘制到双侧前鬓角，100% 保留 5×7 圆角手绘侧耳与零 T 字方头轮廓！
 *    - 后发 27×34：与 27×27 头宽严格 1:1 对齐，直接挂到物理弹簧骨骼（支持披肩长发背书包自动避让）。
 * 2. 服装二转三（整身 T 型纸样：正面 37×74 + 背面 37×74，~1.50 cm/px）：
 *    - 左袖 x=0..6 (7px) | 奇数对称躯干与裙裤 x=7..29 (23px, 中轴 x=18) | 右袖 x=30..36 (7px)；
 *    - 上衣 y=0..28 (29px, 短袖 y=0..11 / 长袖 y=0..28) | 裙/裤 y=29..44 (16px) | 腿袜靴筒 x=11..25, y=45..64 (15×20) | 鞋靴 x=11..25, y=65..73 (15×9)；
 *    - 后台直接 1:1 无损烘焙到 256×256 皮肤图集的 UNIFIED_TILE_OUT_PX 精准子块并补 1px 边缘防渗色。
 * 3. 帽子白模二转三（27×14，~1.50 cm/px）：y=0..9 帽冠主面、y=10..13 帽檐/帽带，戴包头帽自动压平头冠并隐藏猫耳/呆毛。
 * 4. 完全向后兼容旧版 BGD1_/BHD1_/BHT1_ 分享码（自动检测 meta 尺寸并按分区无损映射至新 ~1.50 cm/px 画布）。
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { SKIN_TILES, UNIFIED_TILE_OUT_PX } from './pixel-human-skin.js';
import { FACE_DNA_PRESETS, normalizeFaceDNA, decodeFaceDNA } from './pixel-face-rig.js';
import { createDefaultBodyDNA, normalizeBodyDNA, applyBodyDNA } from './pixel-rig-motion.js';

const U = 0.055;

export const HAIR_FRONT_W = 37; // x=0..4 左鬓角(5) | x=5..31 正面(27) | x=32..36 右鬓角(5)
export const HAIR_FRONT_H = 37; // y=0..9 头顶饰件/猫耳/呆毛(10) | y=10..36 前额刘海与鬓角(27)
export const HAIR_BACK_W = 27;  // 与 27×27 头宽严格 1:1
export const HAIR_BACK_H = 34;

export const CLOTH_SHEET_W = 37; // x=0..6 左袖(7) | x=7..29 躯干与裙裤(23, 中心对称轴 x=18) | x=30..36 右袖(7)
export const CLOTH_SHEET_H = 74; // y=0..28 上衣(29) | y=29..44 裙裤(16) | y=45..64 腿袜靴筒(15×20) | y=65..73 鞋靴(15×9)

export const HAT_CANVAS_W = 27;  // 与 27×27 头宽严格 1:1
export const HAT_CANVAS_H = 14;  // y=0..9 帽冠主面(10) | y=10..13 帽檐/帽带(4)

export const DIY_GRID_SPEC = Object.freeze({
  pxCm: 1.5,
  hairFront: Object.freeze({ w: 37, h: 37, crownH: 10, sideW: 5, faceW: 27, faceH: 27 }),
  hairBack:  Object.freeze({ w: 27, h: 34 }),
  cloth: Object.freeze({
    w: 37, h: 74,
    sleeveW: 7, shortSleeveH: 12, longSleeveH: 29,
    torsoX: 7, torsoW: 23, torsoH: 29,
    bottomY: 29, bottomH: 16,
    legX: 11, legW: 15, legY: 45, legH: 20,
    shoeX: 11, shoeW: 15, shoeY: 65, shoeH: 9, soleY: 72,
  }),
  hat: Object.freeze({ w: 27, h: 14, crownH: 10, brimY: 10, brimH: 4 }),
});

// 独立头饰白模清单（齐边方头下帽子 1:1 贴合，coverCrown=true 自动压平头冠并隐藏前发上 10 行猫耳/呆毛，保留刘海与后发）
export const HAT_CATALOG = {
  none:         { label: '不戴帽子',     coverCrown: false, skipTopOnly: false, scale: [1.00, 1.00, 1.00], offsetY: 0 },
  cap:          { label: '🧢 鸭舌棒球帽', coverCrown: true,  skipTopOnly: false, scale: [1.01, 1.00, 1.01], offsetY: 0 },
  bucket:       { label: '👒 潮流渔夫帽', coverCrown: true,  skipTopOnly: false, scale: [1.01, 1.00, 1.01], offsetY: 0 },
  beanie:       { label: '🧶 针织毛线帽', coverCrown: true,  skipTopOnly: false, scale: [1.01, 1.00, 1.01], offsetY: 0 },
  beret:        { label: '🎨 画家贝雷帽', coverCrown: true,  skipTopOnly: false, scale: [1.01, 1.02, 1.01], offsetY: -0.32 },
  grad_cap:     { label: '🎓 毕业学士帽', coverCrown: true,  skipTopOnly: false, scale: [1.01, 1.00, 1.01], offsetY: 0 },
  headphone:    { label: '🎧 头戴耳机',   coverCrown: false, skipTopOnly: false, scale: [1.00, 1.00, 1.00], offsetY: 0 },
  aero_goggles: { label: '🥽 复古护目镜', coverCrown: false, skipTopOnly: false, scale: [1.01, 1.00, 1.02], offsetY: 0 },
  tomato_crown: { label: '🍅 萌趣番茄箍', coverCrown: false, skipTopOnly: true,  scale: [1.00, 1.00, 1.00], offsetY: 0 },
};

export const NECK_ACCESSORY_CATALOG = {
  none:           { label: '无颈饰' },
  scarf:          { label: '🧣 弹簧针织围巾' },
  bow_tie:        { label: '🎀 学院蝴蝶领结' },
  campus_lanyard: { label: '🏷️ 校园卡挂绳' },
};

export const BACK_ACCESSORY_CATALOG = {
  none:        { label: '无背饰',       pushesLongHair: false },
  backpack:    { label: '🎒 校园双肩包', pushesLongHair: true  },
  messenger:   { label: '👜 复古斜挎包', pushesLongHair: false },
  drawstring:  { label: '🛍️ 轻便抽绳包', pushesLongHair: true  },
  study_wings: { label: '🕊️ 卷卷书翼',   pushesLongHair: true  },
  jetpack:     { label: '🚀 未来喷气包', pushesLongHair: true  },
};

function makeOffCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function getOutTileRect(tileKey) {
  const r = SKIN_TILES[tileKey];
  if (!r) return null;
  const x = r[0] * 2;
  const y = r[1] * 2;
  const slotW = r[2] * 2;
  const slotH = r[3] * 2;
  const uni = UNIFIED_TILE_OUT_PX[tileKey];
  return {
    x,
    y,
    w: uni ? uni[0] : slotW,
    h: uni ? uni[1] : slotH,
    slotW,
    slotH,
  };
}

function clampTileEdge(ctx, rect) {
  if (!rect) return;
  const { x, y, w, h, slotW, slotH } = rect;
  const cv = ctx.canvas;
  ctx.imageSmoothingEnabled = false;
  if (w < slotW) ctx.drawImage(cv, x + w - 1, y, 1, h, x + w, y, 1, h);
  if (h < slotH) ctx.drawImage(cv, x, y + h - 1, w, 1, x, y + h, w, 1);
  if (w < slotW && h < slotH) ctx.drawImage(cv, x + w - 1, y + h - 1, 1, 1, x + w, y + h, 1, 1);
}

/**
 * 统一整身 T 型纸样剪影判定（37×74，前端编辑器与后端烘焙共用同一真源！）
 * 返回区域名：'sleeveL' | 'sleeveR' | 'torso' | 'bottom' | 'leg' | 'shoe' | null（剪影外锁定）
 */
export function getGarmentZone(x, y, baseType = 'tshirt_skirt') {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (xi < 0 || xi >= CLOTH_SHEET_W || yi < 0 || yi >= CLOTH_SHEET_H) return null;
  const wantShortSleeve = baseType === 'tshirt_skirt' || baseType === 'tshirt_pants';
  const sleeveMaxY = wantShortSleeve ? 11 : 28;
  if (yi >= 0 && yi <= sleeveMaxY) {
    if (xi >= 0 && xi <= 6) return 'sleeveL';
    if (xi >= 30 && xi <= 36) return 'sleeveR';
  }
  if (xi >= 7 && xi <= 29 && yi >= 0 && yi <= 28) return 'torso';
  if (xi >= 7 && xi <= 29 && yi >= 29 && yi <= 44) return 'bottom';
  if (xi >= 11 && xi <= 25 && yi >= 45 && yi <= 64) return 'leg';
  if (xi >= 11 && xi <= 25 && yi >= 65 && yi <= 73) return 'shoe';
  return null;
}

export function isInsideGarmentSilhouette(x, y, baseType = 'tshirt_skirt') {
  return getGarmentZone(x, y, baseType) !== null;
}

// =========================================================================
// 1. 实时 2D 透明像素画布 → 实心带侧面光影 3D 体素网格挤出器 (~1.50 cm/px 齐边方头比例)
// =========================================================================
export function buildExtrudedVoxelGeometry(canvas, opts = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h).data;

  const pxW = opts.pxW ?? ((6.20 * U) / 27);
  const pxH = opts.pxH ?? ((6.30 * U) / 27);
  const depth = opts.depth ?? (0.54 * U);
  const originX = opts.originX ?? 0;
  const originY = opts.originY ?? 0;
  const originZ = opts.originZ ?? 0;
  const crownTopOnly = Boolean(opts.crownTopOnly);
  const crownRows = opts.crownRows ?? DIY_GRID_SPEC.hairFront.crownH;
  const wrapLongBack = Boolean(opts.wrapLongBack);
  const skipCrownTop = Boolean(opts.skipCrownTop);
  const avoidBackPack = Boolean(opts.avoidBackPack);
  const mirrorX = Boolean(opts.mirrorX);
  const yOff = opts.yOffset ?? 0;

  const isOpaque = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    const sx = mirrorX ? (w - 1 - x) : x;
    return img[(y * w + sx) * 4 + 3] >= 120;
  };
  const srgb8ToLinear = (v8) => {
    const c = Math.max(0, Math.min(255, v8)) / 255;
    return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
  };
  const getRgb = (x, y) => {
    const sx = mirrorX ? (w - 1 - x) : x;
    const i = (y * w + sx) * 4;
    return [img[i], img[i + 1], img[i + 2]];
  };

  const pos = [], norm = [], col = [], idx = [];
  let vCount = 0;

  const pushQuad = (p0, p1, p2, p3, n, rgb, shade = 1.0) => {
    const r = srgb8ToLinear(rgb[0] * shade);
    const g = srgb8ToLinear(rgb[1] * shade);
    const b = srgb8ToLinear(rgb[2] * shade);
    pos.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    for (let k = 0; k < 4; k++) {
      norm.push(n[0], n[1], n[2]);
      col.push(r, g, b);
    }
    idx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
    vCount += 4;
  };

  // 零重复烘焙方向暗化（由水彩/PBR 着色器按法线统一受光，确保体素后发与 mSkinAtlas 前发/鬓角 100% 同色无色差！）
  const pushBox = (x0, y0, z0, x1, y1, z1, rgb, mask) => {
    if (mask.pz) pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], rgb, 1.0);
    if (mask.nz) pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], rgb, 1.0);
    if (mask.px) pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], rgb, 1.0);
    if (mask.nx) pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], rgb, 1.0);
    if (mask.py) pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], rgb, 1.0);
    if (mask.ny) pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], rgb, 1.0);
  };

  if (crownTopOnly) {
    if (!skipCrownTop) {
      const topDepth = 0.78 * U;
      const topBaseY = 6.94 * U + yOff;
      const topOriginZ = -0.35 * U;
      const halfW = w * 0.5;
      for (let y = 0; y < Math.min(h, crownRows); y++) {
        for (let x = 0; x < w; x++) {
          if (!isOpaque(x, y)) continue;
          const rgb = getRgb(x, y);
          const x0 = (x - halfW) * pxW;
          const x1 = x0 + pxW;
          const py1 = topBaseY + (crownRows - y) * pxH;
          const py0 = py1 - pxH;
          pushBox(x0, py0, topOriginZ, x1, py1, topOriginZ + topDepth, rgb, {
            pz: true,
            nz: true,
            nx: !isOpaque(x - 1, y),
            px: !isOpaque(x + 1, y),
            py: !isOpaque(x, y - 1),
            ny: y === crownRows - 1 ? true : !isOpaque(x, y + 1),
          });
        }
      }
    }
  } else if (wrapLongBack) {
    // 严格齐平 6.26U 方头宽度（x = -3.13U .. +3.13U，零 T 字外扩！），27×34 连续切变棱柱水密垂落（0mm 缝隙，彻底消除背书包百叶窗横缝！）
    const lbW = (6.26 * U) / w;
    const lbH = (9.40 * U) / h;
    const smoothstep01 = (v) => {
      const t = Math.max(0, Math.min(1, v));
      return t * t * (3 - 2 * t);
    };
    const calcRowZ = (yEdge) => {
      const t = Math.max(0, Math.min(1, yEdge / Math.max(1, h)));
      const flare = smoothstep01((t - 0.54) / 0.46) * 0.24 * U;
      const pack = avoidBackPack ? smoothstep01((t - 0.42) / 0.54) * 0.96 * U : 0;
      const z0 = -3.52 * U - flare - pack;
      const inClear = smoothstep01((t - 0.48) / 0.24) * 0.23 * U;
      const z1 = -2.91 * U + inClear - flare * 0.45 - pack;
      return [z0, z1];
    };
    for (let y = 0; y < h; y++) {
      const py1 = 6.28 * U + yOff - y * lbH;
      const py0 = py1 - lbH;
      const [z0T, z1T] = calcRowZ(y);
      const [z0B, z1B] = calcRowZ(y + 1);
      const dy = py1 - py0;
      // 外背面 (-Z 方向随下摆外掠略微仰起，连续法线无锯齿)
      const bDz = z0T - z0B;
      const bLen = Math.hypot(bDz, dy) || 1;
      const nBack = [0, bDz / bLen, -dy / bLen];
      // 内正面 (+Z 方向平滑贴合肩背/背包外缘)
      const fDz = z1T - z1B;
      const fLen = Math.hypot(fDz, dy) || 1;
      const nFront = [0, -fDz / fLen, dy / fLen];
      const showFront = (y / Math.max(1, h - 1)) >= 0.46;
      for (let x = 0; x < w; x++) {
        if (!isOpaque(x, y)) continue;
        const rgb = getRgb(x, y);
        const x0 = -3.13 * U + x * lbW;
        const x1 = x0 + lbW;
        pushQuad([x1, py0, z0B], [x0, py0, z0B], [x0, py1, z0T], [x1, py1, z0T], nBack, rgb, 1.0);
        if (showFront) {
          pushQuad([x0, py0, z1B], [x1, py0, z1B], [x1, py1, z1T], [x0, py1, z1T], nFront, rgb, 1.0);
        }
        if (!isOpaque(x + 1, y)) {
          pushQuad([x1, py0, z1B], [x1, py0, z0B], [x1, py1, z0T], [x1, py1, z1T], [1, 0, 0], rgb, 1.0);
        }
        if (!isOpaque(x - 1, y)) {
          pushQuad([x0, py0, z0B], [x0, py0, z1B], [x0, py1, z1T], [x0, py1, z0T], [-1, 0, 0], rgb, 1.0);
        }
        if (y > 0 && !isOpaque(x, y - 1)) {
          pushQuad([x0, py1, z1T], [x1, py1, z1T], [x1, py1, z0T], [x0, py1, z0T], [0, 1, 0], rgb, 1.0);
        }
        if (!isOpaque(x, y + 1)) {
          pushQuad([x0, py0, z0B], [x1, py0, z0B], [x1, py0, z1B], [x0, py0, z1B], [0, -1, 0], rgb, 1.0);
        }
      }
    }
  } else {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isOpaque(x, y)) continue;
        const rgb = getRgb(x, y);
        const py1 = originY + yOff - y * pxH;
        const py0 = py1 - pxH;
        const x0 = originX + (x - w * 0.5) * pxW;
        const x1 = x0 + pxW;
        const z0 = originZ;
        const z1 = originZ + depth;
        pushBox(x0, py0, z0, x1, py1, z1, rgb, {
          pz: true,
          nz: true,
          nx: !isOpaque(x - 1, y),
          px: !isOpaque(x + 1, y),
          py: !isOpaque(x, y - 1),
          ny: !isOpaque(x, y + 1),
        });
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

// =========================================================================
// 1b. 水彩像素涂抹 / 线性渐变 / 柔化 / 冷暖提亮压暗工具引擎（支持剪影 Mask 锁定）
// =========================================================================
function parseHexToRgb(hex) {
  const s = String(hex || '#48345c').replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.padEnd(6, '8');
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function toneHex(hex, mul) {
  const [r, g, b] = parseHexToRgb(hex);
  if (mul < 1) {
    return rgbToHex(r * (mul * 0.94), g * (mul * 0.98), Math.min(255, b * (mul * 1.07) + 4));
  }
  return rgbToHex(Math.min(255, r * mul + 5), Math.min(255, g * (mul * 0.99) + 3), Math.min(255, b * (mul * 0.95) + 1));
}

function mixHexLinear(hexA, hexB, t) {
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const [r1, g1, b1] = parseHexToRgb(hexA);
  const [r2, g2, b2] = parseHexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) * 0.5;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 1) + 1) % 1;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(hue2rgb(h + 1 / 3) * 255), Math.round(hue2rgb(h) * 255), Math.round(hue2rgb(h - 1 / 3) * 255)];
}

export function mixHexSmooth(hexA, hexB, t) {
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const [r1, g1, b1] = parseHexToRgb(hexA);
  const [r2, g2, b2] = parseHexToRgb(hexB);
  const [h1, s1, l1] = rgbToHsl(r1, g1, b1);
  const [h2, s2, l2] = rgbToHsl(r2, g2, b2);
  if (s1 < 0.08 || s2 < 0.08) {
    return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
  }
  let dh = h2 - h1;
  if (dh > 0.5) dh -= 1;
  if (dh < -0.5) dh += 1;
  const h = h1 + dh * k;
  const midBoost = Math.sin(k * Math.PI) * 0.06;
  const s = Math.min(1, s1 + (s2 - s1) * k + midBoost);
  const l = l1 + (l2 - l1) * k;
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

export function applyCanvasGradient(canvas, x0, y0, x1, y1, hexA, hexB, opts = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const preserveAlpha = opts.preserveAlpha !== false;
  const dither = Boolean(opts.dither);
  const blend = Math.max(0.05, Math.min(1, Number(opts.blend ?? 1.0)));
  const maskFn = typeof opts.maskFn === 'function' ? opts.maskFn : null;
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = Math.max(0.0001, dx * dx + dy * dy);
  const bayer = [[0, 2], [3, 1]];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = d[idx + 3];
      if (maskFn && !maskFn(x, y, a)) continue;
      if (preserveAlpha && a < 120) continue;
      let t = ((x - x0) * dx + (y - y0) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      t = t * t * (3 - 2 * t);
      if (dither) {
        const bVal = (bayer[y & 1][x & 1] / 4 - 0.375) * 0.14;
        t = Math.max(0, Math.min(1, t + bVal));
      }
      const [nr, ng, nb] = parseHexToRgb(mixHexSmooth(hexA, hexB, t));
      if (blend < 0.99 && a >= 120) {
        d[idx]     = Math.round(d[idx]     + (nr - d[idx])     * blend);
        d[idx + 1] = Math.round(d[idx + 1] + (ng - d[idx + 1]) * blend);
        d[idx + 2] = Math.round(d[idx + 2] + (nb - d[idx + 2]) * blend);
      } else {
        d[idx] = nr; d[idx + 1] = ng; d[idx + 2] = nb; d[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function applySmudgeBrush(canvas, cx, cy, opts = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;
  const radius = Math.max(1, Math.min(3, Math.round(opts.radius ?? 1)));
  const strength = Math.max(0.1, Math.min(0.85, Number(opts.strength ?? 0.50)));
  const preserveAlpha = opts.preserveAlpha !== false;
  const maskFn = typeof opts.maskFn === 'function' ? opts.maskFn : null;
  const carryRgb = Array.isArray(opts.carryRgb) ? opts.carryRgb : null;
  const points = [{ x: Math.round(cx), y: Math.round(cy) }];
  if (opts.mirrorX) {
    const mx = w - 1 - Math.round(cx);
    if (mx !== points[0].x) points.push({ x: mx, y: points[0].y });
  }

  for (const pt of points) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const px = pt.x + dx, py = pt.y + dy;
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > radius + 0.35) continue;
        const idx = (py * w + px) * 4;
        if (maskFn && !maskFn(px, py, src[idx + 3])) continue;
        if (preserveAlpha && src[idx + 3] < 120) continue;

        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let ny = -1; ny <= 1; ny++) {
          for (let nx = -1; nx <= 1; nx++) {
            const qx = px + nx, qy = py + ny;
            if (qx < 0 || qx >= w || qy < 0 || qy >= h) continue;
            const qi = (qy * w + qx) * 4;
            if (src[qi + 3] < 120) continue;
            if (maskFn && !maskFn(qx, qy, src[qi + 3])) continue;
            const wt = (nx === 0 && ny === 0) ? 2.2 : ((nx === 0 || ny === 0) ? 1.2 : 0.7);
            sr += src[qi] * wt; sg += src[qi + 1] * wt; sb += src[qi + 2] * wt; sw += wt;
          }
        }
        if (sw <= 0) continue;
        let tr = sr / sw, tg = sg / sw, tb = sb / sw;
        if (carryRgb) {
          tr = tr * 0.62 + carryRgb[0] * 0.38;
          tg = tg * 0.62 + carryRgb[1] * 0.38;
          tb = tb * 0.62 + carryRgb[2] * 0.38;
        }
        const falloff = strength * (1 - dist / (radius + 1.1));
        dst[idx]     = Math.round(src[idx]     + (tr - src[idx])     * falloff);
        dst[idx + 1] = Math.round(src[idx + 1] + (tg - src[idx + 1]) * falloff);
        dst[idx + 2] = Math.round(src[idx + 2] + (tb - src[idx + 2]) * falloff);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const ci = (Math.max(0, Math.min(h - 1, Math.round(cy))) * w + Math.max(0, Math.min(w - 1, Math.round(cx)))) * 4;
  return dst[ci + 3] >= 120 ? [dst[ci], dst[ci + 1], dst[ci + 2]] : carryRgb;
}

export function applyToneBrush(canvas, cx, cy, mode = 'lighten', opts = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const strength = Math.max(0.06, Math.min(0.45, Number(opts.strength ?? 0.16)));
  const maskFn = typeof opts.maskFn === 'function' ? opts.maskFn : null;
  const points = [{ x: Math.round(cx), y: Math.round(cy) }];
  if (opts.mirrorX) {
    const mx = w - 1 - Math.round(cx);
    if (mx !== points[0].x) points.push({ x: mx, y: points[0].y });
  }
  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (const pt of points) {
    if (pt.x < 0 || pt.x >= w || pt.y < 0 || pt.y >= h) continue;
    const idx = (pt.y * w + pt.x) * 4;
    if (d[idx + 3] < 120) continue;
    if (maskFn && !maskFn(pt.x, pt.y, d[idx + 3])) continue;
    if (mode === 'lighten') {
      d[idx]     = clamp255(d[idx]     + (255 - d[idx])     * strength * 1.15);
      d[idx + 1] = clamp255(d[idx + 1] + (248 - d[idx + 1]) * strength * 1.05);
      d[idx + 2] = clamp255(d[idx + 2] + (228 - d[idx + 2]) * strength * 0.85);
    } else {
      d[idx]     = clamp255(d[idx]     * (1 - strength * 1.05));
      d[idx + 1] = clamp255(d[idx + 1] * (1 - strength * 0.88));
      d[idx + 2] = clamp255(d[idx + 2] * (1 - strength * 0.58) + 10 * strength);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function autoSmoothCanvas(canvas, opts = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;
  const strength = Math.max(0.15, Math.min(0.85, Number(opts.strength ?? 0.55)));
  const preserveAlpha = opts.preserveAlpha !== false;
  const maskFn = typeof opts.maskFn === 'function' ? opts.maskFn : null;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (maskFn && !maskFn(x, y, src[idx + 3])) continue;
      if (preserveAlpha && src[idx + 3] < 120) continue;
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const qx = x + dx, qy = y + dy;
          if (qx < 0 || qx >= w || qy < 0 || qy >= h) continue;
          const qi = (qy * w + qx) * 4;
          if (src[qi + 3] < 120) continue;
          if (maskFn && !maskFn(qx, qy, src[qi + 3])) continue;
          const wt = (dx === 0 && dy === 0) ? 2.0 : ((dx === 0 || dy === 0) ? 1.15 : 0.55);
          sr += src[qi] * wt; sg += src[qi + 1] * wt; sb += src[qi + 2] * wt; sw += wt;
        }
      }
      if (sw <= 0) continue;
      dst[idx]     = Math.round(src[idx]     + (sr / sw - src[idx])     * strength);
      dst[idx + 1] = Math.round(src[idx + 1] + (sg / sw - src[idx + 1]) * strength);
      dst[idx + 2] = Math.round(src[idx + 2] + (sb / sw - src[idx + 2]) * strength);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function sampleCanvasHex(canvas, x, y) {
  const w = canvas.width, h = canvas.height;
  const px = Math.max(0, Math.min(w - 1, Math.floor(x)));
  const py = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(px, py, 1, 1).data;
  if (d[3] < 40) return null;
  return rgbToHex(d[0], d[1], d[2]);
}

export function applyFloodFill(canvas, startX, startY, fillHex, opts = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [fr, fg, fb] = parseHexToRgb(fillHex);
  const tol = Math.max(0, Math.min(90, Number(opts.tolerance ?? 26)));
  const maskFn = typeof opts.maskFn === 'function' ? opts.maskFn : null;
  const seeds = [{ x: Math.round(startX), y: Math.round(startY) }];
  if (opts.mirrorX) {
    const mx = w - 1 - Math.round(startX);
    if (mx !== seeds[0].x) seeds.push({ x: mx, y: seeds[0].y });
  }
  const visited = new Uint8Array(w * h);
  let changed = 0;

  for (const seed of seeds) {
    if (seed.x < 0 || seed.x >= w || seed.y < 0 || seed.y >= h) continue;
    const si = (seed.y * w + seed.x) * 4;
    if (maskFn && !maskFn(seed.x, seed.y, d[si + 3])) continue;
    const sr = d[si], sg = d[si + 1], sb = d[si + 2], sa = d[si + 3];
    const seedEmpty = sa < 60;
    if (!seedEmpty && Math.abs(sr - fr) + Math.abs(sg - fg) + Math.abs(sb - fb) <= 4 && sa > 245) continue;

    const stack = [seed.x, seed.y];
    while (stack.length) {
      const cy = stack.pop();
      const cx = stack.pop();
      const pIdx = cy * w + cx;
      if (visited[pIdx]) continue;
      const i = pIdx * 4;
      if (maskFn && !maskFn(cx, cy, d[i + 3])) continue;
      if (seedEmpty) {
        if (d[i + 3] >= 60) continue;
      } else {
        if (d[i + 3] < 60) continue;
        if (Math.abs(d[i] - sr) > tol || Math.abs(d[i + 1] - sg) > tol || Math.abs(d[i + 2] - sb) > tol) continue;
      }
      visited[pIdx] = 1;
      d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = 255;
      changed++;
      if (cx > 0) stack.push(cx - 1, cy);
      if (cx + 1 < w) stack.push(cx + 1, cy);
      if (cy > 0) stack.push(cx, cy - 1);
      if (cy + 1 < h) stack.push(cx, cy + 1);
    }
  }
  if (changed > 0) ctx.putImageData(imgData, 0, 0);
  return changed;
}

function fillPx(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// =========================================================================
// 1c. 帽子白模预设（原生 27×14，~1.50 cm/px）
// =========================================================================
export const HAT_DIY_PRESETS = {
  buaa_cap: {
    label: '学院蓝白帽',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      applyCanvasGradient(ctx.canvas, 13, 0, 13, 9, '#1f54a6', '#3074d6', { preserveAlpha: false, maskFn: (_, y) => y < 10 });
      fillPx(ctx, 11, 3, 5, 4, '#f6f9ff');
      fillPx(ctx, 12, 2, 3, 6, '#f6f9ff');
      fillPx(ctx, 12, 4, 3, 2, '#f2c84b');
      fillPx(ctx, 0, 10, 27, 4, '#173e7c');
      fillPx(ctx, 0, 10, 27, 1, '#f2c84b');
    },
  },
  pastel_bucket: {
    label: '晴空渐变帽',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      applyCanvasGradient(ctx.canvas, 13, 0, 13, 9, '#5eaef2', '#f6a4be', { preserveAlpha: false, maskFn: (_, y) => y < 10 });
      fillPx(ctx, 6, 4, 5, 2, '#fffaf5'); fillPx(ctx, 17, 3, 4, 2, '#fffaf5');
      fillPx(ctx, 0, 10, 27, 4, '#fff6f0');
      fillPx(ctx, 0, 11, 27, 1, '#f49cb8');
    },
  },
  plaid_beret: {
    label: '焦糖格纹帽',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      fillPx(ctx, 0, 0, 27, 10, '#a8643c');
      for (let x = 2; x < 27; x += 5) fillPx(ctx, x, 0, 1, 10, '#6c3820');
      fillPx(ctx, 0, 3, 27, 1, '#f4dfbe');
      fillPx(ctx, 0, 7, 27, 1, '#6c3820');
      fillPx(ctx, 0, 10, 27, 4, '#582c18');
      fillPx(ctx, 0, 10, 27, 1, '#e8b654');
    },
  },
  berry_beanie: {
    label: '草莓条纹帽',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      fillPx(ctx, 0, 0, 27, 10, '#fff4ea');
      fillPx(ctx, 0, 3, 27, 3, '#ee7e9e');
      fillPx(ctx, 0, 7, 27, 1, '#f6b4c8');
      fillPx(ctx, 0, 10, 27, 4, '#e4688c');
      for (let x = 0; x < 27; x += 2) fillPx(ctx, x, 10, 1, 4, '#f290ac');
    },
  },
  cyber_headphone: {
    label: '霓虹幻彩饰',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      applyCanvasGradient(ctx.canvas, 0, 4, 26, 4, '#232c44', '#40588c', { preserveAlpha: false, maskFn: (_, y) => y < 10 });
      fillPx(ctx, 0, 10, 27, 4, '#52d6f4');
      applyCanvasGradient(ctx.canvas, 0, 11, 26, 11, '#52d6f4', '#b488ff', { preserveAlpha: false, maskFn: (_, y) => y >= 10 });
    },
  },
  white_hat_blank: {
    label: '纯白胚帽',
    paint(ctx) {
      ctx.clearRect(0, 0, HAT_CANVAS_W, HAT_CANVAS_H);
      fillPx(ctx, 0, 0, 27, 10, '#f5f7fb');
      fillPx(ctx, 0, 10, 27, 4, '#e4eaf4');
    },
  },
};

// =========================================================================
// 2. 基础后发款式模板（原生 27×34，与 27×27 齐边方头 1:1 严齐！）
// =========================================================================
function paintStyledLongBack(backCtx, colHeights, topHex, botHex, opts = {}) {
  backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
  const c1 = topHex || '#282638';
  const c2 = botHex || mixHexSmooth(c1, '#586490', 0.22);
  const sheenHex = opts.sheenHex || mixHexSmooth(c1, '#fff6fa', 0.32);
  const shadeCol = opts.shadeCol || 'rgba(18, 16, 40, 0.17)';
  for (let x = 0; x < HAIR_BACK_W; x++) {
    const h = Math.max(18, Math.min(HAIR_BACK_H, colHeights[x] ?? 32));
    fillPx(backCtx, x, 0, 1, h, c1);
  }
  // 上半头冠与耳侧区 (y=0..11) 严守主色 c1 与前发/鬓角 0 色差，发尾渐变从 y=11 起自然过渡
  applyCanvasGradient(backCtx.canvas, 13, 11, 13, HAIR_BACK_H - 1, c1, c2, { preserveAlpha: true, maskFn: (_, y) => y >= 11 });
  for (const sx of (opts.strandCols || [4, 10, 16, 22])) {
    const h = Math.min(HAIR_BACK_H, colHeights[sx] ?? 32);
    fillPx(backCtx, sx, 2, 1, Math.max(0, h - 4), shadeCol);
  }
  if (opts.angelRing !== false) {
    for (let x = 3; x < HAIR_BACK_W - 3; x++) {
      const waveY = 8 + (Math.abs(x - 13) < 6 ? 0 : 1);
      const edgeFade = 1 - Math.abs(x - 13) / 13;
      fillPx(backCtx, x, waveY, 1, 2, mixHexSmooth(c1, sheenHex, 0.28 + edgeFade * 0.40));
    }
  }
  for (let x = 0; x < HAIR_BACK_W; x++) {
    const h = Math.min(HAIR_BACK_H, colHeights[x] ?? 32);
    fillPx(backCtx, x, h - 2, 1, 2, 'rgba(16, 14, 34, 0.16)');
  }
}

function makeUHeights(minH = 29, maxH = 33) {
  const arr = [];
  for (let x = 0; x < HAIR_BACK_W; x++) {
    const d = Math.abs(x - 13) / 13;
    arr.push(Math.round(maxH - (maxH - minH) * d * d));
  }
  return arr;
}

export const BASE_BACK_HAIR_STYLES = {
  pigtails: {
    label: '基础双马尾（带弹簧）',
    anchorMode: 'pigtails',
    paintBase(backCtx, mainHex, tipHex) {
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const c1 = mainHex || '#4e3866';
      const c2 = tipHex || mixHexSmooth(c1, '#f4d8e8', 0.20);
      const hi = toneHex(c1, 1.24);
      const sh = toneHex(c1, 0.78);
      fillPx(backCtx, 9, 0, 9, 3, mixHexSmooth(c1, '#e85a88', 0.72));
      for (let y = 3; y < 31; y++) {
        const t = (y - 3) / 27;
        const w = y < 7 ? 9 : (y > 25 ? Math.max(4, 34 - y) : 11);
        const x0 = 13 - Math.floor(w / 2);
        const col = mixHexSmooth(c1, c2, t);
        fillPx(backCtx, x0, y, w, 1, col);
        if (y >= 8 && y <= 11) fillPx(backCtx, x0 + 2, y, Math.max(2, w - 5), 1, hi);
        fillPx(backCtx, x0 + w - 1, y, 1, 1, sh);
      }
    },
  },
  ponytail: {
    label: '基础高马尾（带弹簧）',
    anchorMode: 'ponytail',
    paintBase(backCtx, mainHex, tipHex) {
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const c1 = mainHex || '#362a27';
      const c2 = tipHex || mixHexSmooth(c1, '#8ad8ce', 0.22);
      const hi = toneHex(c1, 1.24);
      const sh = toneHex(c1, 0.78);
      fillPx(backCtx, 8, 0, 11, 3, '#f2c84b');
      for (let y = 3; y < 32; y++) {
        const t = (y - 3) / 28;
        const w = y < 9 ? 12 : (y > 24 ? Math.max(4, 35 - y) : 11);
        const x0 = 13 - Math.floor(w / 2);
        const col = mixHexSmooth(c1, c2, t);
        fillPx(backCtx, x0, y, w, 1, col);
        if (y >= 8 && y <= 11) fillPx(backCtx, x0 + 2, y, Math.max(2, w - 5), 1, hi);
        fillPx(backCtx, x0 + w - 1, y, 1, 1, sh);
      }
    },
  },
  long_back: {
    label: '披肩直长发（柔弧 U 型发尾）',
    anchorMode: 'long_back',
    paintBase(backCtx, mainHex, tipHex) {
      paintStyledLongBack(backCtx, makeUHeights(29, 33), mainHex, tipHex);
    },
  },
  long_halfup: {
    label: '半扎蝴蝶结长发（公主头）',
    anchorMode: 'long_back',
    paintBase(backCtx, mainHex, tipHex) {
      paintStyledLongBack(backCtx, makeUHeights(29, 33), mainHex, tipHex, { strandCols: [5, 10, 16, 21] });
      fillPx(backCtx, 2, 8, 8, 2, 'rgba(20, 14, 34, 0.22)');
      fillPx(backCtx, 17, 8, 8, 2, 'rgba(20, 14, 34, 0.22)');
      const bow = '#d84e72', bowHi = '#ff9cb8', bowSh = '#9a2848';
      fillPx(backCtx, 7, 9, 5, 4, bow); fillPx(backCtx, 15, 9, 5, 4, bow);
      fillPx(backCtx, 8, 9, 3, 2, bowHi); fillPx(backCtx, 16, 9, 3, 2, bowHi);
      fillPx(backCtx, 12, 10, 3, 3, bowSh);
      fillPx(backCtx, 10, 13, 2, 6, bow); fillPx(backCtx, 15, 13, 2, 6, bow);
      fillPx(backCtx, 9, 16, 2, 4, bowHi); fillPx(backCtx, 16, 16, 2, 4, bowHi);
    },
  },
  long_wave: {
    label: '人鱼水波浪长发（圆润大卷）',
    anchorMode: 'long_back',
    paintBase(backCtx, mainHex, tipHex) {
      const wHeights = [];
      for (let x = 0; x < HAIR_BACK_W; x++) {
        wHeights.push(Math.round(31 + Math.sin(x * 0.62) * 1.6));
      }
      paintStyledLongBack(backCtx, wHeights, mainHex, tipHex, { angelRing: false, strandCols: [6, 13, 20] });
      for (const wy of [9, 17, 25]) {
        for (let x = 0; x < HAIR_BACK_W; x++) {
          const dy = Math.round(Math.sin(x * 0.52) * 1.2);
          fillPx(backCtx, x, wy + dy, 1, 2, 'rgba(255, 248, 242, 0.22)');
          if (wy + dy + 3 < wHeights[x]) {
            fillPx(backCtx, x, wy + dy + 3, 1, 1, 'rgba(18, 20, 48, 0.22)');
          }
        }
      }
    },
  },
  buns: {
    label: '基础双丸子头（带弹簧）',
    anchorMode: 'pigtails',
    paintBase(backCtx, mainHex, tipHex) {
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const c1 = mainHex || '#5a3a2e';
      const c2 = tipHex || mixHexSmooth(c1, '#d89b6e', 0.28);
      fillPx(backCtx, 8, 2, 11, 2, c2);
      fillPx(backCtx, 6, 4, 15, 10, c1);
      fillPx(backCtx, 7, 14, 13, 3, c1);
      applyCanvasGradient(backCtx.canvas, 13, 2, 13, 16, c2, c1, { preserveAlpha: true });
      fillPx(backCtx, 8, 17, 11, 2, '#f27898');
    },
  },
  none: {
    label: '清爽短发（无后发束）',
    anchorMode: 'none',
    paintBase(backCtx) {
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
    },
  },
};

// =========================================================================
// 2b. 预设 2D 发型 DIY 图案（原生 37×37 前发 + 27×34 后发，复用定案宽束柔弧刘海引擎！）
// =========================================================================
function createFrontHairLockPainter(frontCtx, hairHex) {
  const OX = DIY_GRID_SPEC.hairFront.sideW;  // 5
  const OY = DIY_GRID_SPEC.hairFront.crownH; // 10
  const hHi2 = toneHex(hairHex, 1.38);
  const hHi  = toneHex(hairHex, 1.24);
  const hMid = toneHex(hairHex, 1.11);
  const hSh  = toneHex(hairHex, 0.80);
  const hDp  = toneHex(hairHex, 0.65);

  const setFace = (x, y, col, w = 1, h = 1) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const ww = Math.round(w);
    const hh = Math.round(h);
    if (ww <= 0 || hh <= 0) return;
    const x0 = Math.max(0, rx);
    const y0 = Math.max(0, ry);
    const x1 = Math.min(27, rx + ww);
    const y1 = Math.min(27, ry + hh);
    if (x1 <= x0 || y1 <= y0) return;
    frontCtx.fillStyle = col;
    frontCtx.fillRect(OX + x0, OY + y0, x1 - x0, y1 - y0);
  };

  const fillCrown = (depth = 9) => {
    for (let y = 0; y < depth; y++) {
      const col = y <= 1 ? hDp : (y === 2 ? hSh : hairHex);
      frontCtx.fillStyle = col;
      frontCtx.fillRect(0, OY + y, HAIR_FRONT_W, 1);
    }
  };

  const drawLock = ({ x0, w, y0 = 0, tipY, lean = 0, toneBase = hairHex, sheenY = 6, creaseSide = 'L', softTip = true }) => {
    const h = tipY - y0;
    for (let y = y0; y <= tipY; y++) {
      const t = (y - y0) / Math.max(1, h);
      let curW = w;
      if (softTip) {
        if (y === tipY) curW = Math.max(2, w - 2);
        else if (y === tipY - 1 && w >= 5) curW = w - 1;
      }
      const shift = lean * Math.pow(t, 1.35);
      const cx = x0 + w * 0.5 + shift;
      const lx = Math.round(cx - curW * 0.5);
      for (let dx = 0; dx < curW; dx++) {
        const xx = lx + dx;
        let col = toneBase;
        if (y <= 1) col = hDp;
        else if (y === 2) col = hSh;
        if (y >= 3 && y < tipY - 1) {
          if (creaseSide === 'L' && dx === 0 && curW >= 4) col = hSh;
          if (creaseSide === 'R' && dx === curW - 1 && curW >= 4) col = hSh;
        }
        setFace(xx, y, col);
      }
      if (sheenY > 0 && (y === sheenY || y === sheenY + 1) && curW >= 3) {
        const hlx = lx + 1;
        const hlw = Math.max(1, curW - 2);
        setFace(hlx, y, y === sheenY ? hHi : hMid, hlw, 1);
        if (y === sheenY && hlw >= 3) setFace(hlx + Math.floor(hlw / 2), y, hHi2, 1, 1);
      }
    }
  };

  // 同时绘制正面修颜侧发 (x=0..3, 23..26) 与左右折弯鬓角 (x=0..4, 32..36)
  const drawSideLocks = (len, innerCurve = true, sideWrapLen = null) => {
    const wrapL = sideWrapLen ?? Math.min(24, Math.max(13, len - 3));
    for (let y = 0; y < len; y++) {
      const w = !innerCurve ? (y < len - 2 ? 3 : 2)
        : (y < 10 ? 4 : y < len - 3 ? 3 : y < len - 1 ? 2 : 1);
      setFace(0, y, hairHex, w, 1);
      setFace(27 - w, y, hairHex, w, 1);
      if (w >= 2 && y >= 11 && y <= 17) {
        setFace(1, y, hMid);
        setFace(25, y, hMid);
      }
      if (y === 6 || y === 7) {
        setFace(1, y, y === 6 ? hHi : hMid, Math.min(2, w - 1), 1);
        setFace(25 - Math.min(1, w - 2), y, y === 6 ? hHi : hMid, Math.min(2, w - 1), 1);
      }
    }
    // 左右各 5 列折弯鬓角（平滑衔接耳窗 y=13..20，绝不挡住手绘侧耳）
    for (let s = 0; s < OX; s++) {
      const colH = s <= 1 ? Math.min(wrapL, 14) : (s <= 3 ? Math.min(wrapL, 18) : wrapL);
      fillPx(frontCtx, s, OY, 1, colH, hairHex);
      fillPx(frontCtx, HAIR_FRONT_W - 1 - s, OY, 1, colH, hairHex);
      fillPx(frontCtx, s, OY, 1, 2, hDp);
      fillPx(frontCtx, HAIR_FRONT_W - 1 - s, OY, 1, 2, hDp);
      if (s === 2 && colH > 8) {
        fillPx(frontCtx, s, OY + 6, 1, 2, hHi);
        fillPx(frontCtx, HAIR_FRONT_W - 1 - s, OY + 6, 1, 2, hHi);
      }
    }
  };

  return { OX, OY, hHi2, hHi, hMid, hSh, hDp, setFace, fillCrown, drawLock, drawSideLocks };
}

export const HAIR_DIY_PRESETS = {
  short_natural_black: {
    label: '自然黑短发',
    backStyle: 'none',
    scalpColor: '#26242a',
    scalpColor2: '#35323c',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#26242a');
      P.fillCrown(8);
      P.drawSideLocks(16, false, 15);
      P.drawLock({ x0: 2,  w: 6, tipY: 13, lean:  0.8, toneBase: '#26242a', sheenY: 5, creaseSide: 'R' });
      P.drawLock({ x0: 7,  w: 7, tipY: 14, lean:  0.6, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 14, w: 6, tipY: 12, lean: -0.4, toneBase: '#26242a', sheenY: 5, creaseSide: 'L' });
      P.drawLock({ x0: 19, w: 6, tipY: 13, lean: -0.6, toneBase: '#26242a', sheenY: 5, creaseSide: 'L' });
    },
  },

  sidepart_dark_brown: {
    label: '深棕偏分短发',
    backStyle: 'none',
    scalpColor: '#3a2c24',
    scalpColor2: '#4e3c31',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#3a2c24');
      P.fillCrown(8);
      P.drawSideLocks(16, false, 15);
      P.drawLock({ x0: 2,  w: 6, tipY: 14, lean: -0.8, toneBase: '#3a2c24', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 8,  w: 5, tipY: 12, lean: -0.5, toneBase: P.hMid,    sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 14, w: 7, tipY: 14, lean:  1.1, toneBase: '#3a2c24', sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 20, w: 5, tipY: 13, lean:  0.6, toneBase: '#3a2c24', sheenY: 5, creaseSide: 'L' });
    },
  },

  bob_chestnut: {
    label: '栗棕齐肩波波',
    backStyle: 'none',
    scalpColor: '#48342a',
    scalpColor2: '#5f4436',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#48342a');
      P.fillCrown(9);
      P.drawSideLocks(24, true, 22);
      P.drawLock({ x0: 3,  w: 6, tipY: 14, lean:  0.8, toneBase: '#48342a', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 10, w: 7, tipY: 13, lean:  0.0, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 18, w: 6, tipY: 14, lean: -0.8, toneBase: '#48342a', sheenY: 6, creaseSide: 'L' });
    },
  },

  low_pony_black: {
    label: '自然黑低马尾',
    backStyle: 'ponytail',
    scalpColor: '#242228',
    scalpColor2: '#33313b',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#242228');
      P.fillCrown(9);
      P.drawSideLocks(23, true, 20);
      P.drawLock({ x0: 3,  w: 7, tipY: 14, lean: -0.9, toneBase: '#242228', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 11, w: 5, tipY: 11, lean:  0.0, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 17, w: 7, tipY: 14, lean:  0.9, toneBase: '#242228', sheenY: 6, creaseSide: 'L' });
      // 低位素雅黑马尾
      fillPx(backCtx, 9, 8, 9, 3, '#525d6e');
      for (let y = 11; y < 32; y++) {
        const w = y < 14 ? 9 : (y > 26 ? Math.max(4, 35 - y) : 11);
        const x0 = 13 - Math.floor(w / 2);
        fillPx(backCtx, x0, y, w, 1, y > 28 ? '#33313b' : '#242228');
        if (y >= 13 && y <= 23) fillPx(backCtx, x0 + 2, y, 2, 1, P.hHi);
      }
    },
  },

  hime_straight: {
    label: '丝滑黑长直姬发',
    backStyle: 'long_back',
    scalpColor: '#23202e',
    scalpColor2: '#383050',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#23202e');
      P.fillCrown(10);
      P.drawSideLocks(25, true, 23);
      P.drawLock({ x0: 3,  w: 6, tipY: 14, lean:  0.4, toneBase: '#23202e', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 9,  w: 9, tipY: 14, lean:  0.0, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 18, w: 6, tipY: 14, lean: -0.4, toneBase: '#23202e', sheenY: 6, creaseSide: 'L' });
      // 淡樱细发箍（贴头顶第 8..9 行）
      fillPx(frontCtx, 9, 8, 19, 2, '#f4a8c0');
      fillPx(frontCtx, 11, 8, 15, 1, '#ffd0e0');
      paintStyledLongBack(backCtx, makeUHeights(30, 34), '#23202e', '#383050', { sheenHex: '#9288b8', strandCols: [5, 11, 15, 21] });
    },
  },

  princess_halfup: {
    label: '半扎蝴蝶结长发',
    backStyle: 'long_halfup',
    scalpColor: '#6a4230',
    scalpColor2: '#8e5d42',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#6a4230');
      P.fillCrown(9);
      P.drawSideLocks(24, true, 22);
      P.drawLock({ x0: 3,  w: 7, tipY: 14, lean: -1.1, toneBase: '#6a4230', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 11, w: 5, tipY: 12, lean:  0.3, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 17, w: 7, tipY: 14, lean:  1.1, toneBase: '#6a4230', sheenY: 6, creaseSide: 'L' });
      applyCanvasGradient(frontCtx.canvas, 18, 12, 18, 34, '#6a4230', '#a46c4c', { preserveAlpha: true, blend: 0.42, maskFn: (_, y) => y >= 12 });
      for (const px of [11, 15, 19, 23]) fillPx(frontCtx, px, 8, 2, 2, '#fff4e6');
      BASE_BACK_HAIR_STYLES.long_halfup.paintBase(backCtx, '#6a4230', '#966246');
    },
  },

  twin_buns_peach: {
    label: '蜜桃双丸子头',
    backStyle: 'buns',
    scalpColor: '#5c3c34',
    scalpColor2: '#b46c72',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#5c3c34');
      P.fillCrown(9);
      P.drawSideLocks(22, true, 20);
      P.drawLock({ x0: 3,  w: 6, tipY: 13, lean:  0.6, toneBase: '#5c3c34', sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 10, w: 7, tipY: 12, lean:  0.0, toneBase: P.hMid,    sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 18, w: 6, tipY: 13, lean: -0.6, toneBase: '#5c3c34', sheenY: 6, creaseSide: 'L' });
      applyCanvasGradient(frontCtx.canvas, 18, 10, 18, 33, '#5c3c34', '#e898a8', { preserveAlpha: true, blend: 0.50, maskFn: (_, y) => y >= 10 });
      BASE_BACK_HAIR_STYLES.buns.paintBase(backCtx, '#5c3c34', '#e898a8');
    },
  },

  high_pony_star: {
    label: '露额星卡高马尾',
    backStyle: 'ponytail',
    scalpColor: '#362a27',
    scalpColor2: '#4e3d38',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const P = createFrontHairLockPainter(frontCtx, '#362a27');
      P.fillCrown(8);
      P.drawSideLocks(20, true, 18);
      P.drawLock({ x0: 3,  w: 6, tipY: 13, lean: -0.9, toneBase: '#362a27', sheenY: 5, creaseSide: 'R' });
      P.drawLock({ x0: 18, w: 6, tipY: 14, lean:  0.9, toneBase: '#362a27', sheenY: 5, creaseSide: 'L' });
      // 金星发卡 + 俏皮呆毛
      fillPx(frontCtx, 24, 15, 4, 2, '#ffe26a');
      fillPx(frontCtx, 25, 14, 2, 4, '#ffe26a');
      fillPx(frontCtx, 17, 4, 3, 6, '#362a27');
      fillPx(frontCtx, 19, 2, 3, 3, P.hMid);
      // 可可棕→薄荷渐变高马尾
      for (let y = 3; y < 32; y++) {
        const t = (y - 3) / 28;
        const dx = Math.round(Math.sin(y * 0.22) * 3.0);
        const w = y < 9 ? 12 : (y > 25 ? Math.max(4, 35 - y) : 11);
        const c = t < 0.45
          ? mixHexSmooth('#362a27', '#40787a', (t / 0.45) * 0.78)
          : mixHexSmooth('#40787a', '#78e6cf', (t - 0.45) / 0.55);
        const x0 = 13 + dx - Math.floor(w / 2);
        fillPx(backCtx, x0, y, w, 1, c);
        fillPx(backCtx, x0 + 2, y, Math.max(2, w - 6), 1, mixHexSmooth(c, '#e8fff9', 0.18));
      }
      fillPx(backCtx, 8, 0, 11, 3, '#ffe26a');
    },
  },

  hime_cat_ears: {
    label: '猫耳波浪双卷',
    backStyle: 'pigtails',
    scalpColor: '#4e3866',
    scalpColor2: '#8a5ea2',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const topCol = '#44305a', midCol = '#725294', tipCol = '#f2a4d0', deep = '#34224a';
      const P = createFrontHairLockPainter(frontCtx, topCol);
      P.fillCrown(9);
      P.drawSideLocks(24, true, 22);
      P.drawLock({ x0: 3,  w: 6, tipY: 14, lean:  0.4, toneBase: topCol, sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 10, w: 7, tipY: 14, lean:  0.0, toneBase: P.hMid, sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 18, w: 6, tipY: 14, lean: -0.4, toneBase: topCol, sheenY: 6, creaseSide: 'L' });
      applyCanvasGradient(frontCtx.canvas, 18, 12, 18, 34, topCol, tipCol, { preserveAlpha: true, blend: 0.62, maskFn: (_, y) => y >= 12 });
      // 头顶猫耳 (y=0..9)
      for (const sx of [8, 22]) {
        fillPx(frontCtx, sx, 5, 7, 5, topCol);
        fillPx(frontCtx, sx + 1, 3, 5, 4, mixHexSmooth(topCol, midCol, 0.45));
        fillPx(frontCtx, sx + 2, 1, 3, 3, midCol);
        fillPx(frontCtx, sx + 3, 0, 1, 2, midCol);
        fillPx(frontCtx, sx + 2, 5, 3, 4, '#f7a6c4');
        fillPx(frontCtx, sx + 3, 4, 1, 2, '#ffd0e2');
      }
      // 波浪大卷双马尾 (27×34)
      for (let y = 3; y < 32; y++) {
        const t = (y - 3) / 28;
        const wave = Math.round(Math.sin((y - 3) * 0.46) * 3.8);
        const w = y > 26 ? Math.max(4, 34 - y) : (y < 7 ? 9 : 11);
        const cx = 13 + wave;
        const baseC = t < 0.48
          ? mixHexSmooth(topCol, midCol, t / 0.48)
          : mixHexSmooth(midCol, tipCol, (t - 0.48) / 0.52);
        const crestHi = mixHexSmooth(baseC, '#ffe8f6', 0.26);
        const troughSh = mixHexSmooth(baseC, deep, 0.30);
        const x0 = cx - Math.floor(w / 2);
        fillPx(backCtx, x0, y, w, 1, baseC);
        if (Math.cos((y - 3) * 0.46) > 0.22) fillPx(backCtx, x0 + 2, y, Math.max(2, w - 5), 1, crestHi);
        fillPx(backCtx, x0 + w - 1, y, 1, 1, troughSh);
      }
      fillPx(backCtx, 8, 0, 11, 3, '#f26a98');
      fillPx(backCtx, 7, 1, 3, 3, '#ffa4c6');
      fillPx(backCtx, 17, 1, 3, 3, '#ffa4c6');
    },
  },

  curly_ribbon_twin: {
    label: '钻头卷双马尾',
    backStyle: 'pigtails',
    scalpColor: '#c97b3e',
    scalpColor2: '#e8a862',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const topC = '#bd7036', midC = '#e29b58', tipC = '#fae0a8', deep = '#964e20', rib = '#e0485e';
      const P = createFrontHairLockPainter(frontCtx, topC);
      P.fillCrown(9);
      P.drawSideLocks(23, true, 21);
      P.drawLock({ x0: 3,  w: 7, tipY: 14, lean: -1.0, toneBase: topC,   sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 11, w: 5, tipY: 12, lean:  0.0, toneBase: P.hMid, sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 17, w: 7, tipY: 14, lean:  1.0, toneBase: topC,   sheenY: 6, creaseSide: 'L' });
      applyCanvasGradient(frontCtx.canvas, 18, 12, 18, 33, topC, tipC, { preserveAlpha: true, blend: 0.58, maskFn: (_, y) => y >= 12 });
      // 头顶暖金呆毛 (y=0..9)
      fillPx(frontCtx, 17, 3, 3, 7, midC);
      fillPx(frontCtx, 20, 1, 3, 4, tipC);
      fillPx(frontCtx, 14, 6, 3, 4, topC);
      // 钻头螺旋卷 (27×34)
      const rings = [[4, 14, 7], [11, 16, 7], [18, 13, 7], [25, 9, 6]];
      for (const [ry, rw, rh] of rings) {
        const rx = 13 - Math.floor(rw / 2);
        for (let dy = 0; dy < rh; dy++) {
          const y = ry + dy;
          const globalT = (y - 4) / 26;
          const ringBase = mixHexSmooth(topC, tipC, globalT);
          const localShade = dy <= 1 ? mixHexSmooth(ringBase, '#fff4d4', 0.25)
            : (dy >= rh - 2 ? mixHexSmooth(ringBase, deep, 0.34) : ringBase);
          fillPx(backCtx, rx, y, rw, 1, localShade);
        }
      }
      fillPx(backCtx, 7, 0, 13, 4, rib);
      fillPx(backCtx, 10, 1, 7, 2, '#ffa8b4');
    },
  },

  wolf_streak: {
    label: '蓝紫挑染狼尾',
    backStyle: 'long_back',
    scalpColor: '#252d42',
    scalpColor2: '#395b90',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const base = '#22293b', cyan = '#52b4f4', lilac = '#9686fa';
      const P = createFrontHairLockPainter(frontCtx, base);
      P.fillCrown(8);
      P.drawSideLocks(22, true, 20);
      P.drawLock({ x0: 2,  w: 6, tipY: 14, lean:  0.8, toneBase: base,  sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 8,  w: 5, tipY: 15, lean:  0.5, toneBase: '#2c4870', sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 14, w: 5, tipY: 13, lean: -0.4, toneBase: base,  sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 19, w: 6, tipY: 14, lean: -0.7, toneBase: '#3e3868', sheenY: 6, creaseSide: 'L' });
      // 蓝紫挑染尾端
      fillPx(frontCtx, 14, 22, 3, 3, cyan);
      fillPx(frontCtx, 25, 22, 3, 2, lilac);
      applyCanvasGradient(frontCtx.canvas, 2, 18, 2, 32, base, cyan, { preserveAlpha: true, blend: 0.80, maskFn: (x, y) => x <= 8 && y >= 18 });
      applyCanvasGradient(frontCtx.canvas, 34, 18, 34, 32, base, lilac, { preserveAlpha: true, blend: 0.80, maskFn: (x, y) => x >= 28 && y >= 18 });
      // 头顶挑染翘毛
      fillPx(frontCtx, 16, 4, 5, 6, base);
      fillPx(frontCtx, 14, 2, 3, 4, mixHexSmooth(base, cyan, 0.65));
      fillPx(frontCtx, 21, 3, 3, 4, mixHexSmooth(base, lilac, 0.50));
      const vHeights = [];
      for (let x = 0; x < HAIR_BACK_W; x++) {
        vHeights.push(Math.round(33 - Math.abs(x - 13) * 0.55));
      }
      paintStyledLongBack(backCtx, vHeights, base, cyan, { sheenHex: '#6898d8', strandCols: [5, 10, 16, 21] });
      applyCanvasGradient(backCtx.canvas, 2, 19, 25, 33, cyan, lilac, {
        preserveAlpha: true, blend: 0.65, maskFn: (_, y) => y >= 19,
      });
    },
  },

  mermaid_wave: {
    label: '人鱼水波浪长发',
    backStyle: 'long_wave',
    scalpColor: '#486c9a',
    scalpColor2: '#8ed6dc',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      const topC = '#3f628e', tipC = '#98e4e2';
      const P = createFrontHairLockPainter(frontCtx, topC);
      P.fillCrown(9);
      P.drawSideLocks(24, true, 22);
      P.drawLock({ x0: 3,  w: 8, tipY: 14, lean:  1.1, toneBase: topC,   sheenY: 6, creaseSide: 'R' });
      P.drawLock({ x0: 12, w: 6, tipY: 13, lean:  0.4, toneBase: P.hMid, sheenY: 6, creaseSide: 'L' });
      P.drawLock({ x0: 18, w: 6, tipY: 13, lean: -0.9, toneBase: topC,   sheenY: 6, creaseSide: 'L' });
      applyCanvasGradient(frontCtx.canvas, 18, 12, 18, 34, topC, tipC, { preserveAlpha: true, blend: 0.58, maskFn: (_, y) => y >= 12 });
      fillPx(frontCtx, 24, 14, 4, 2, '#ffe898');
      fillPx(frontCtx, 25, 13, 2, 2, '#fffaf0');
      BASE_BACK_HAIR_STYLES.long_wave.paintBase(backCtx, topC, tipC);
    },
  },

  blank_hair: {
    label: '光额头空白画布',
    backStyle: 'none',
    scalpColor: '#4a3832',
    scalpColor2: '#5c463e',
    paint(frontCtx, backCtx) {
      frontCtx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
      backCtx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
      fillPx(frontCtx, 0, 10, HAIR_FRONT_W, 2, '#3b2b26');
    },
  },
};

// =========================================================================
// 3. 12 套腿袜 & 鞋靴预设（原生 15×29：y=0..19 腿袜靴筒 | y=20..26 鞋身 | y=27..28 鞋底）
// =========================================================================
const SHOE_STRIP_W = DIY_GRID_SPEC.cloth.legW; // 15
const SHOE_STRIP_H = DIY_GRID_SPEC.cloth.legH + DIY_GRID_SPEC.cloth.shoeH; // 29

export const SHOE_DIY_PRESETS = {
  casual_white_sneaker: {
    label: '简约小白鞋 + 短灰袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 16, 15, 4, '#d8e0ea');
      fillPx(ctx, 0, 16, 15, 1, '#b8c4d4');
      fillPx(ctx, 0, 20, 15, 6, '#f6f8fb');
      fillPx(ctx, 3, 21, 5, 1, '#c4cede');
      fillPx(ctx, 10, 21, 3, 3, '#506078');
      fillPx(ctx, 0, 26, 15, 1, '#b8c4d4');
      fillPx(ctx, 0, 27, 15, 2, '#3d4858');
    },
  },
  white_blank: {
    label: '纯白胚鞋 + 短白袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 16, 15, 4, '#f4f6fa');
      fillPx(ctx, 0, 20, 15, 7, '#eef2f8');
      fillPx(ctx, 0, 27, 15, 2, '#dde4ee');
    },
  },
  buaa_sneaker: {
    label: '学院蓝白球鞋 + 学院短袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 14, 15, 6, '#f5f6f8');
      fillPx(ctx, 0, 15, 15, 1, '#2c64c2');
      fillPx(ctx, 0, 18, 15, 1, '#2c64c2');
      fillPx(ctx, 0, 20, 15, 7, '#2c64c2');
      fillPx(ctx, 0, 24, 15, 2, '#f5f8fc');
      fillPx(ctx, 3, 21, 6, 1, '#70a8f5');
      fillPx(ctx, 10, 21, 3, 3, '#f2c84b');
      fillPx(ctx, 0, 27, 15, 2, '#eef2f8');
    },
  },
  oxford_black: {
    label: '经典黑皮鞋 + 绅士袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 15, 15, 5, '#2a303e');
      fillPx(ctx, 0, 20, 15, 7, '#232630');
      fillPx(ctx, 3, 21, 7, 1, '#4e586c');
      fillPx(ctx, 6, 22, 3, 1, '#e8be4a');
      fillPx(ctx, 0, 27, 15, 2, '#171920');
    },
  },
  loafer_brown: {
    label: '学院棕乐福 + JK小腿袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 12, 15, 8, '#f6f5f0');
      fillPx(ctx, 0, 13, 15, 1, '#233b6e');
      fillPx(ctx, 0, 15, 15, 1, '#233b6e');
      fillPx(ctx, 0, 20, 15, 7, '#5c3622');
      fillPx(ctx, 3, 21, 8, 1, '#8c5636');
      fillPx(ctx, 5, 20, 5, 2, '#402416');
      fillPx(ctx, 0, 27, 15, 2, '#2e1a10');
    },
  },
  mary_jane_thigh_socks: {
    label: '白大腿袜 + 樱粉玛丽珍',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 4, 15, 16, '#fff9f5');
      applyCanvasGradient(ctx.canvas, 7, 4, 7, 19, '#fffaf7', '#f0e4e0', { preserveAlpha: true });
      for (let x = 0; x < 15; x += 2) fillPx(ctx, x, 4, 1, 1, '#f592ac');
      fillPx(ctx, 0, 6, 15, 1, '#f592ac');
      fillPx(ctx, 6, 5, 3, 2, '#e8688c');
      fillPx(ctx, 0, 20, 15, 7, '#e87898');
      fillPx(ctx, 5, 20, 5, 2, '#fff5f8');
      fillPx(ctx, 6, 21, 3, 1, '#c84a6e');
      fillPx(ctx, 2, 22, 4, 1, '#ffb8cc');
      fillPx(ctx, 0, 27, 15, 2, '#fbf0e4');
    },
  },
  black_thigh_high_loafers: {
    label: '酷黑大腿袜 + 红棕小皮鞋',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 4, 15, 16, '#222430');
      applyCanvasGradient(ctx.canvas, 7, 4, 7, 19, '#34384a', '#1a1c26', { preserveAlpha: true });
      fillPx(ctx, 0, 4, 15, 1, '#eef2fa');
      fillPx(ctx, 0, 6, 15, 1, '#eef2fa');
      fillPx(ctx, 0, 20, 15, 7, '#5c2632');
      fillPx(ctx, 3, 21, 7, 1, '#8c4252');
      fillPx(ctx, 6, 21, 3, 1, '#f0c44d');
      fillPx(ctx, 0, 27, 15, 2, '#1a161c');
    },
  },
  sheer_pantyhose_heels: {
    label: '半透黑丝连裤袜 + 漆皮鞋',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 0, 15, 20, 'rgba(22, 20, 32, 0.56)');
      fillPx(ctx, 5, 0, 5, 20, 'rgba(255, 245, 240, 0.08)');
      fillPx(ctx, 0, 20, 15, 7, '#1c1e26');
      fillPx(ctx, 5, 20, 5, 2, 'rgba(22, 20, 32, 0.58)');
      fillPx(ctx, 4, 21, 7, 1, '#2e3240');
      fillPx(ctx, 6, 21, 3, 1, '#e6ecf6');
      fillPx(ctx, 0, 27, 15, 2, '#101218');
    },
  },
  ribbon_leg_warmers: {
    label: '甜酷泡泡袜 + 厚底乐福',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 12, 15, 9, '#fdf8f0');
      applyCanvasGradient(ctx.canvas, 7, 12, 7, 20, '#fffcf8', '#ebe0d2', { preserveAlpha: true });
      for (const ry of [13, 16, 19]) fillPx(ctx, 0, ry, 15, 1, 'rgba(176, 152, 132, 0.34)');
      fillPx(ctx, 5, 13, 5, 1, '#f29ab4');
      fillPx(ctx, 6, 14, 3, 1, '#e07294');
      fillPx(ctx, 0, 21, 15, 6, '#583420');
      fillPx(ctx, 3, 22, 8, 1, '#845034');
      fillPx(ctx, 0, 26, 15, 3, '#261812');
    },
  },
  knight_tall_boots: {
    label: '焦糖骑士及膝长靴',
    isBoot: true,
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 9, 15, 18, '#7c4828');
      applyCanvasGradient(ctx.canvas, 7, 9, 7, 26, '#a06238', '#5a321a', { preserveAlpha: true });
      fillPx(ctx, 0, 9, 15, 2, '#62361c');
      fillPx(ctx, 0, 11, 15, 1, '#482412');
      fillPx(ctx, 1, 10, 3, 1, '#f4cc52'); fillPx(ctx, 11, 10, 3, 1, '#f4cc52');
      fillPx(ctx, 0, 17, 15, 1, '#4c2814');
      fillPx(ctx, 1, 17, 3, 1, '#f4cc52'); fillPx(ctx, 11, 17, 3, 1, '#f4cc52');
      fillPx(ctx, 3, 21, 7, 1, '#be8052');
      fillPx(ctx, 0, 27, 15, 2, '#301a10');
    },
  },
  goth_overknee_boots: {
    label: '机能黑过膝长靴',
    isBoot: true,
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 4, 15, 23, '#1f222c');
      applyCanvasGradient(ctx.canvas, 7, 4, 7, 26, '#363d4e', '#151720', { preserveAlpha: true });
      fillPx(ctx, 0, 4, 15, 1, '#525a70');
      fillPx(ctx, 0, 6, 15, 1, '#12141a');
      for (const y of [9, 13, 17, 21, 24]) {
        fillPx(ctx, 6, y, 3, 1, '#101218');
        fillPx(ctx, 5, y, 1, 1, '#d2dceb');
        fillPx(ctx, 9, y, 1, 1, '#d2dceb');
      }
      fillPx(ctx, 0, 26, 15, 1, '#4e5668');
      fillPx(ctx, 0, 27, 15, 2, '#101218');
    },
  },
  martin_mid_boots: {
    label: '复古八孔马丁中筒靴',
    isBoot: true,
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 12, 15, 2, '#f4f2ec');
      fillPx(ctx, 0, 14, 15, 13, '#2b2026');
      applyCanvasGradient(ctx.canvas, 7, 14, 7, 26, '#48323e', '#1c161c', { preserveAlpha: true });
      for (const y of [15, 18, 21, 24]) {
        fillPx(ctx, 6, y, 3, 1, '#121014');
        fillPx(ctx, 5, y, 1, 1, '#84747e');
        fillPx(ctx, 9, y, 1, 1, '#84747e');
      }
      fillPx(ctx, 0, 26, 15, 1, '#f2c846');
      fillPx(ctx, 0, 27, 15, 2, '#18161a');
    },
  },
  sunset_runner: {
    label: '晴空渐变跑鞋 + 渐层袜',
    paint(ctx) {
      ctx.clearRect(0, 0, SHOE_STRIP_W, SHOE_STRIP_H);
      fillPx(ctx, 0, 12, 15, 8, '#f6f2ff');
      applyCanvasGradient(ctx.canvas, 7, 12, 7, 19, '#fff8fc', '#caa2f4', { preserveAlpha: true });
      for (let x = 0; x < 15; x++) {
        fillPx(ctx, x, 20, 1, 7, mixHexSmooth('#5ca8ee', '#f6a2b8', x / 14));
      }
      fillPx(ctx, 3, 24, 9, 1, '#fff8fc');
      fillPx(ctx, 0, 27, 15, 2, '#faf8fc');
      fillPx(ctx, 9, 27, 4, 1, '#84d8ff');
    },
  },
};

// =========================================================================
// 4. 预设整身白模 DIY 图案（原生 ~1.50 cm/px：前/背 23×29 奇数对称 + 袖 7×29 + 裙裤 23×16！）
// =========================================================================
function paintShirtShading(ctx, col) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const hi = toneHex(col, 1.11), soft = toneHex(col, 1.04), sh = toneHex(col, 0.87), dp = toneHex(col, 0.72), ao = toneHex(col, 0.60);
  fillPx(ctx, 0, 0, w, h, col);
  fillPx(ctx, 1, 0, w - 2, 2, hi);
  fillPx(ctx, 0, 0, 1, h, dp); fillPx(ctx, w - 1, 0, 1, h, dp);
  fillPx(ctx, 1, 2, 1, h - 2, sh); fillPx(ctx, w - 2, 2, 1, h - 2, sh);
  if (w >= 12) fillPx(ctx, 3, 3, w - 6, Math.min(8, h - 6), soft);
  fillPx(ctx, 1, 1, 1, 5, ao); fillPx(ctx, w - 2, 1, 1, 5, ao);
  fillPx(ctx, 1, h - 2, w - 2, 2, sh);
  fillPx(ctx, 0, h - 1, w, 1, dp);
  return { hi, soft, sh, dp, ao };
}

function paintSleeveBase(ctx, col, cuffCol = null, cuffStripe = null) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const hi = toneHex(col, 1.10), sh = toneHex(col, 0.86), dp = toneHex(col, 0.72);
  fillPx(ctx, 0, 0, w, h, col);
  fillPx(ctx, 0, 0, 1, h, sh);
  fillPx(ctx, w - 1, 0, 1, h, dp);
  fillPx(ctx, 2, 1, Math.max(2, w - 4), 5, hi);
  if (cuffCol) {
    fillPx(ctx, 0, h - 4, w, 4, cuffCol);
    if (cuffStripe) fillPx(ctx, 0, h - 2, w, 1, cuffStripe);
  }
}

function paintPleatedSkirt(ctx, baseCol, stripeCol = '#f8fafc', plaid = false) {
  const dp = toneHex(baseCol, 0.68), hi = toneHex(baseCol, 1.14), sh = toneHex(baseCol, 0.84);
  fillPx(ctx, 0, 0, 23, 16, baseCol);
  fillPx(ctx, 0, 0, 23, 2, dp);
  for (let x = 0; x < 23; x += 4) {
    fillPx(ctx, x, 2, 1, 14, dp);
    fillPx(ctx, x + 1, 2, 2, 14, hi);
  }
  if (plaid) {
    fillPx(ctx, 0, 5, 23, 1, '#ece4d2');
    fillPx(ctx, 0, 11, 23, 1, '#ecc434');
    for (let x = 2; x < 23; x += 8) fillPx(ctx, x, 2, 1, 14, '#ece4d2');
    fillPx(ctx, 0, 15, 23, 1, dp);
  } else if (stripeCol) {
    fillPx(ctx, 0, 12, 23, 1, stripeCol);
    fillPx(ctx, 0, 14, 23, 2, dp);
  } else {
    fillPx(ctx, 0, 14, 23, 2, sh);
  }
}

function paintPantsBottom(ctx, baseCol, beltCol = null, buckleCol = null) {
  const dp = toneHex(baseCol, 0.68), hi = toneHex(baseCol, 1.12), sh = toneHex(baseCol, 0.84);
  fillPx(ctx, 0, 0, 23, 16, baseCol);
  fillPx(ctx, 0, 0, 1, 16, sh); fillPx(ctx, 22, 0, 1, 16, dp);
  fillPx(ctx, 3, 4, 6, 10, hi); fillPx(ctx, 14, 4, 6, 10, hi);
  fillPx(ctx, 11, 3, 1, 13, dp);
  fillPx(ctx, 0, 0, 23, 3, beltCol || dp);
  if (buckleCol) fillPx(ctx, 9, 0, 5, 2, buckleCol);
}

export const GARMENT_DIY_PRESETS = {
  diy_varsity: {
    label: '白模→学院棒球',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'buaa_sneaker',
    paint(F, B, S, Bot) {
      const blue = '#2b4c8c', cream = '#f2f4f8', gold = '#f0c444';
      const st = paintShirtShading(F, blue);
      paintShirtShading(B, blue);
      // 正面罗纹立领 + 居中纽扣门襟 (x=11) + 胸标 + 斜兜
      fillPx(F, 6, 0, 11, 3, cream); fillPx(F, 7, 0, 9, 1, st.dp); fillPx(F, 6, 2, 11, 1, st.ao);
      fillPx(F, 5, 1, 1, 2, cream); fillPx(F, 17, 1, 1, 2, cream);
      fillPx(F, 10, 3, 3, 22, st.sh); fillPx(F, 11, 3, 1, 22, st.dp);
      for (const y of [6, 11, 16, 21]) { fillPx(F, 11, y, 1, 1, '#ffffff'); fillPx(F, 10, y + 1, 1, 1, st.dp); }
      fillPx(F, 15, 7, 3, 4, cream); fillPx(F, 16, 8, 1, 2, blue);
      for (const [px0, dir] of [[3, 1], [19, -1]]) {
        for (let i = 0; i < 4; i++) {
          fillPx(F, px0 + dir * i, 17 + i, 1, 1, cream);
          fillPx(F, px0 + dir * i, 18 + i, 1, 1, st.dp);
        }
      }
      for (const c of [F, B]) {
        fillPx(c, 0, 25, 23, 4, st.dp);
        fillPx(c, 0, 26, 23, 1, cream);
        fillPx(c, 0, 28, 23, 1, st.ao);
        for (let x = 1; x < 23; x += 2) fillPx(c, x, 25, 1, 1, st.sh);
      }
      fillPx(B, 5, 7, 13, 2, cream); fillPx(B, 7, 10, 9, 1, cream);
      fillPx(B, 9, 13, 5, 6, cream); fillPx(B, 10, 14, 3, 4, blue);
      paintSleeveBase(S, cream, blue, '#ffffff');
      paintPantsBottom(Bot, '#263858', '#1b2840', gold);
    },
  },
  diy_sailor: {
    label: '白模→水手服',
    baseType: 'tshirt_skirt',
    isTopsIn: false,
    shoePreset: 'loafer_brown',
    paint(F, B, S, Bot) {
      const shirt = '#dce6f5', sCollar = '#203254', sBow = '#d43a44';
      const st = paintShirtShading(F, shirt);
      paintShirtShading(B, shirt);
      for (let r = 0; r < 11; r++) {
        const rw = Math.max(3, Math.round(19 - r * 1.45));
        const x0 = Math.floor((23 - rw) / 2);
        fillPx(F, x0 - 1, r + 1, rw + 2, 1, st.sh);
        fillPx(F, x0, r, rw, 1, sCollar);
      }
      for (let r = 0; r < 6; r++) {
        const w = Math.max(1, 7 - r);
        fillPx(F, Math.floor((23 - w) / 2), r, w, 1, '#f6f8fc');
      }
      for (let r = 1; r < 10; r++) {
        const rw = Math.max(3, Math.round(19 - r * 1.45));
        const x0 = Math.floor((23 - rw) / 2);
        fillPx(F, x0 + 1, r, 1, 1, '#ffffff');
        fillPx(F, x0 + rw - 2, r, 1, 1, '#ffffff');
      }
      const bowD = toneHex(sBow, 0.78), bowHi = toneHex(sBow, 1.24);
      fillPx(F, 8, 7, 7, 2, sBow); fillPx(F, 8, 9, 2, 1, bowD); fillPx(F, 13, 9, 2, 1, bowD);
      fillPx(F, 10, 7, 3, 2, bowHi);
      fillPx(F, 10, 9, 1, 5, sBow); fillPx(F, 12, 9, 1, 5, sBow);
      fillPx(F, 9, 12, 1, 4, sBow); fillPx(F, 13, 12, 1, 4, sBow);
      fillPx(F, 9, 15, 1, 1, bowD); fillPx(F, 13, 15, 1, 1, bowD);
      fillPx(B, 2, 1, 19, 13, st.sh);
      fillPx(B, 3, 0, 17, 13, sCollar);
      fillPx(B, 4, 1, 15, 1, '#ffffff'); fillPx(B, 4, 11, 15, 1, '#ffffff');
      fillPx(B, 4, 1, 1, 11, '#ffffff'); fillPx(B, 18, 1, 1, 11, '#ffffff');
      for (const c of [F, B]) { fillPx(c, 0, 26, 23, 3, sCollar); fillPx(c, 0, 25, 23, 1, '#ffffff'); }
      paintSleeveBase(S, shirt, sCollar, '#ffffff');
      fillPx(S, 0, 9, 7, 3, sCollar); fillPx(S, 0, 10, 7, 1, '#ffffff');
      paintPleatedSkirt(Bot, '#263858', '#f8fafc', false);
    },
  },
  diy_campus_hoodie: {
    label: '灰蓝卫衣+牛仔裤',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'casual_white_sneaker',
    paint(F, B, S, Bot) {
      const top = '#3d5e94', acc = '#eef2f8';
      const st = paintShirtShading(F, top);
      paintShirtShading(B, top);
      fillPx(F, 5, 0, 13, 4, st.dp); fillPx(F, 6, 3, 11, 1, st.ao);
      fillPx(F, 8, 4, 1, 7, acc); fillPx(F, 8, 11, 1, 1, '#f2d068');
      fillPx(F, 14, 4, 1, 7, acc); fillPx(F, 14, 11, 1, 1, '#f2d068');
      fillPx(F, 4, 17, 15, 7, st.sh); fillPx(F, 6, 17, 11, 6, st.soft);
      fillPx(F, 5, 17, 1, 2, st.dp); fillPx(F, 17, 17, 1, 2, st.dp);
      fillPx(F, 4, 19, 1, 4, st.dp); fillPx(F, 18, 19, 1, 4, st.dp);
      fillPx(F, 4, 23, 15, 1, st.ao); fillPx(F, 6, 16, 11, 1, st.hi);
      fillPx(B, 4, 0, 15, 9, st.sh); fillPx(B, 6, 1, 11, 6, st.hi); fillPx(B, 4, 8, 15, 1, st.dp);
      for (const c of [F, B]) {
        fillPx(c, 0, 25, 23, 4, st.sh);
        for (let x = 0; x < 23; x += 2) fillPx(c, x, 25, 1, 4, st.dp);
      }
      paintSleeveBase(S, top, st.dp);
      paintPantsBottom(Bot, '#3c5476', '#283850');
    },
  },
  diy_cardigan: {
    label: '白模→翻领开衫',
    baseType: 'long_skirt',
    isTopsIn: false,
    shoePreset: 'loafer_brown',
    paint(F, B, S, Bot) {
      const col = '#7a2c3e', cCol = '#faf6ee';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      fillPx(F, 5, 0, 13, 3, cCol);
      fillPx(F, 4, 1, 6, 3, '#ffffff'); fillPx(F, 5, 4, 4, 1, '#ffffff');
      fillPx(F, 13, 1, 6, 3, '#ffffff'); fillPx(F, 14, 4, 4, 1, '#ffffff');
      fillPx(F, 4, 4, 6, 1, st.sh); fillPx(F, 13, 4, 6, 1, st.sh);
      fillPx(F, 9, 3, 5, 22, cCol); fillPx(F, 11, 4, 1, 21, toneHex(cCol, 0.90));
      for (const y of [7, 12, 17, 22]) { fillPx(F, 10, y, 2, 2, '#6e4022'); fillPx(F, 10, y, 1, 1, '#965c36'); }
      for (const x of [3, 6, 16, 19]) fillPx(F, x, 5, 1, 20, st.sh);
      for (const px0 of [2, 16]) {
        fillPx(F, px0, 17, 5, 6, st.sh); fillPx(F, px0 + 1, 18, 3, 4, col);
        fillPx(F, px0, 17, 5, 1, st.hi); fillPx(F, px0, 23, 5, 1, st.dp);
      }
      fillPx(B, 5, 0, 13, 3, '#ffffff'); fillPx(B, 6, 3, 11, 1, toneHex(cCol, 0.90));
      for (const c of [F, B]) {
        fillPx(c, 0, 26, 23, 3, st.sh);
        for (let x = 0; x < 23; x += 2) fillPx(c, x, 26, 1, 3, st.dp);
      }
      paintSleeveBase(S, col, st.dp);
      paintPleatedSkirt(Bot, '#2c3d58', '', true);
    },
  },
  diy_cable_sweater: {
    label: '白模→绞花毛衣',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'martin_mid_boots',
    paint(F, B, S, Bot) {
      const col = '#e8dac2';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      fillPx(F, 6, 0, 11, 3, st.dp);
      for (let x = 7; x < 16; x += 2) fillPx(F, x, 1, 1, 2, st.hi);
      const drawBraid = (ctx, cx, y0, y1) => {
        for (let y = y0; y < y1; y++) {
          const ph = y % 6;
          fillPx(ctx, cx - 1, y, 1, 1, st.sh); fillPx(ctx, cx + 2, y, 1, 1, st.sh);
          if (ph === 0 || ph === 3) fillPx(ctx, cx, y, 2, 1, st.hi);
          else if (ph === 1 || ph === 4) { fillPx(ctx, cx, y, 1, 1, st.hi); fillPx(ctx, cx + 1, y, 1, 1, st.soft); }
          else { fillPx(ctx, cx, y, 1, 1, st.soft); fillPx(ctx, cx + 1, y, 1, 1, st.dp); }
        }
      };
      for (const cx of [3, 10, 17]) { drawBraid(F, cx, 4, 24); drawBraid(B, cx, 3, 24); }
      for (const cx of [7, 14]) {
        for (let y = 5; y < 23; y += 3) {
          fillPx(F, cx, y, 1, 1, st.sh); fillPx(F, cx, y + 1, 1, 1, st.hi);
          fillPx(B, cx, y, 1, 1, st.sh); fillPx(B, cx, y + 1, 1, 1, st.hi);
        }
      }
      for (const c of [F, B]) {
        fillPx(c, 0, 24, 23, 5, st.sh);
        for (let x = 0; x < 23; x += 2) fillPx(c, x, 24, 1, 5, st.dp);
        fillPx(c, 0, 24, 23, 1, st.ao);
      }
      paintSleeveBase(S, col, st.dp);
      paintPantsBottom(Bot, '#4a6890', '#384e6e');
    },
  },
  diy_white_shirt: {
    label: '白衬衫+深灰长裤',
    baseType: 'long_pants',
    isTopsIn: true,
    shoePreset: 'casual_white_sneaker',
    paint(F, B, S, Bot) {
      const shirt = '#f4f7fb', shade = '#d8e0ec', btn = '#7c8aa0';
      paintShirtShading(F, shirt);
      paintShirtShading(B, shirt);
      fillPx(F, 6, 0, 11, 3, '#e8eef6');
      fillPx(F, 5, 1, 5, 3, '#ffffff'); fillPx(F, 13, 1, 5, 3, '#ffffff');
      fillPx(F, 10, 3, 3, 26, shade);
      for (const y of [6, 11, 16, 21, 26]) fillPx(F, 11, y, 1, 1, btn);
      fillPx(F, 15, 7, 5, 5, shade); fillPx(F, 15, 8, 5, 4, '#ffffff');
      fillPx(B, 0, 5, 23, 1, shade);
      paintSleeveBase(S, shirt, shade);
      paintPantsBottom(Bot, '#3b424d', '#242830', '#c8b078');
    },
  },
  diy_suit: {
    label: '白模→小西装',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'oxford_black',
    paint(F, B, S, Bot) {
      const navy = '#1f2a40', lapel = '#2f4060', shirt = '#f7f9fc', tie = '#c83444', gold = '#eac048';
      const st = paintShirtShading(F, navy);
      paintShirtShading(B, navy);
      fillPx(F, 7, 0, 9, 11, shirt);
      fillPx(F, 10, 1, 3, 2, tie); fillPx(F, 10, 3, 3, 9, tie); fillPx(F, 11, 12, 1, 1, '#98202e');
      for (let r = 0; r < 11; r++) {
        const dx = Math.floor(r * 0.42);
        fillPx(F, 5 + dx, r, 2, 1, lapel);
        fillPx(F, 16 - dx, r, 2, 1, lapel);
      }
      fillPx(F, 10, 13, 3, 16, st.dp);
      for (const y of [15, 20, 25]) fillPx(F, 11, y, 1, 1, gold);
      fillPx(F, 15, 9, 4, 1, shirt);
      fillPx(F, 2, 19, 5, 1, lapel); fillPx(F, 16, 19, 5, 1, lapel);
      fillPx(B, 6, 0, 11, 3, lapel); fillPx(B, 11, 20, 1, 9, st.dp);
      paintSleeveBase(S, navy, shirt, gold);
      paintPantsBottom(Bot, '#242d40', '#161b26', gold);
    },
  },
  diy_plaid_shirt: {
    label: '白模→格纹衬衫',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'casual_white_sneaker',
    paint(F, B, S, Bot) {
      const shirt = '#3d6e82', pStripe = '#1c3442', dp = toneHex(shirt, 0.70), sh = toneHex(shirt, 0.86);
      const drawPlaid = (ctx) => {
        const w = ctx.canvas.width, h = ctx.canvas.height;
        fillPx(ctx, 0, 0, w, h, shirt);
        for (let y = 0; y < h; y += 5) fillPx(ctx, 0, y, w, 1, pStripe);
        for (let y = 2; y < h; y += 5) fillPx(ctx, 0, y, w, 1, dp);
        for (let x = 0; x < w; x += 5) fillPx(ctx, x, 0, 1, h, pStripe);
        for (let x = 2; x < w; x += 5) fillPx(ctx, x, 0, 1, h, sh);
      };
      drawPlaid(F); drawPlaid(B); drawPlaid(S);
      fillPx(F, 8, 0, 7, 5, '#f8fafc');
      fillPx(F, 7, 0, 1, 29, dp); fillPx(F, 15, 0, 1, 29, dp);
      fillPx(F, 11, 5, 1, 24, dp);
      for (const y of [8, 13, 18, 23]) fillPx(F, 11, y, 1, 1, '#f4f0e8');
      paintPantsBottom(Bot, '#3c5678', '#2a3c56');
    },
  },
  diy_denim_jacket: {
    label: '白模→复古牛仔',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'martin_mid_boots',
    paint(F, B, S, Bot) {
      const col = '#486a94', tee = '#f2f4f8';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      fillPx(F, 8, 0, 7, 29, tee);
      fillPx(F, 9, 3, 1, 5, '#cad4e2'); fillPx(F, 13, 3, 1, 5, '#cad4e2');
      fillPx(F, 6, 0, 2, 29, st.dp); fillPx(F, 15, 0, 2, 29, st.dp);
      for (const y of [5, 11, 17, 23]) { fillPx(F, 6, y, 1, 1, '#e6be68'); fillPx(F, 16, y, 1, 1, '#e6be68'); }
      for (const px0 of [1, 18]) {
        fillPx(F, px0, 7, 4, 6, st.sh); fillPx(F, px0, 7, 4, 2, st.hi); fillPx(F, px0 + 1, 8, 1, 1, '#e6be68');
      }
      fillPx(B, 0, 6, 23, 1, st.dp); fillPx(B, 6, 6, 1, 23, st.dp); fillPx(B, 16, 6, 1, 23, st.dp);
      paintSleeveBase(S, col, st.dp, '#e6be68');
      paintPantsBottom(Bot, '#d6ceb8', '#7c6244', '#e6be68');
    },
  },
  diy_cargo_jacket: {
    label: '白模→工装夹克',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'knight_tall_boots',
    paint(F, B, S, Bot) {
      const col = '#5c664e';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      fillPx(F, 8, 0, 7, 5, '#c8b88e');
      fillPx(F, 10, 5, 3, 24, st.dp); fillPx(F, 11, 5, 1, 24, st.ao);
      for (const y of [8, 13, 18, 23]) fillPx(F, 11, y, 1, 1, '#d8c89e');
      fillPx(F, 1, 15, 21, 1, st.dp); fillPx(B, 1, 15, 21, 1, st.dp);
      for (const [px0, py0] of [[2, 7], [15, 7], [2, 18], [15, 18]]) {
        fillPx(F, px0, py0, 6, 6, st.sh); fillPx(F, px0, py0, 6, 2, st.hi);
        fillPx(F, px0, py0 + 2, 6, 1, st.ao); fillPx(F, px0 + 2, py0 + 1, 2, 1, '#c8b88e');
      }
      paintSleeveBase(S, col, st.dp);
      paintPantsBottom(Bot, '#485042', '#32382c');
    },
  },
  diy_windbreaker: {
    label: '白模→拼色冲锋衣',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'sunset_runner',
    paint(F, B, S, Bot) {
      const col = '#e87848', stripe = '#f4f7fb';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      for (const c of [F, B]) {
        fillPx(c, 0, 0, 23, 9, st.dp); fillPx(c, 2, 1, 19, 2, st.sh);
        fillPx(c, 0, 9, 23, 3, stripe); fillPx(c, 0, 12, 23, 1, st.ao);
      }
      fillPx(F, 10, 0, 3, 29, '#1a2230'); fillPx(F, 11, 2, 1, 2, '#f8fafc');
      fillPx(F, 15, 15, 5, 1, '#1a2230'); fillPx(F, 15, 14, 5, 1, st.hi);
      paintSleeveBase(S, col, '#1a2230');
      fillPx(S, 0, 9, 7, 3, stripe);
      paintPantsBottom(Bot, '#262e3c', '#1a202c');
    },
  },
  diy_aero_suit: {
    label: '白模→蓝天飞行服',
    baseType: 'long_pants',
    isTopsIn: false,
    shoePreset: 'goth_overknee_boots',
    paint(F, B, S, Bot) {
      const col = '#2c4268', collar = '#f2e6cf', cHi = '#fffaf0', cSh = '#d4c4a6';
      const st = paintShirtShading(F, col);
      paintShirtShading(B, col);
      for (const c of [F, B]) {
        fillPx(c, 4, 0, 15, 5, collar);
        for (let x = 4; x < 19; x += 2) { fillPx(c, x, 0, 1, 1, cHi); fillPx(c, x + 1, 2, 1, 1, cSh); fillPx(c, x, 4, 1, 1, cSh); }
        fillPx(c, 5, 5, 13, 1, st.ao);
      }
      fillPx(F, 10, 5, 3, 20, st.dp); fillPx(F, 11, 5, 1, 20, st.ao);
      for (let y = 6; y < 24; y += 2) fillPx(F, 11, y, 1, 1, '#ecc468');
      fillPx(F, 15, 8, 5, 3, '#ecc434'); fillPx(F, 16, 9, 3, 1, '#f8f2e0');
      fillPx(F, 3, 8, 5, 2, '#f2f4f8'); fillPx(F, 5, 7, 1, 1, '#ecc434');
      for (const c of [F, B]) { fillPx(c, 0, 24, 23, 2, '#ecc434'); fillPx(c, 0, 26, 23, 3, st.ao); }
      fillPx(B, 5, 9, 13, 2, '#ecc434'); fillPx(B, 8, 13, 7, 4, '#f2f4f8');
      paintSleeveBase(S, col, st.ao, '#ecc434');
      paintPantsBottom(Bot, '#253654', '#1a263c', '#ecc434');
    },
  },
  diy_strawberry_knit: {
    label: '白模→草莓开衫',
    baseType: 'long_skirt',
    isTopsIn: false,
    shoePreset: 'mary_jane_thigh_socks',
    paint(F, B, S, Bot) {
      const cream = '#fff5ea', pink = '#f29cb4', berry = '#e4425c', leaf = '#58b468';
      paintShirtShading(F, cream);
      paintShirtShading(B, cream);
      fillPx(F, 6, 0, 11, 4, pink); fillPx(F, 10, 4, 3, 22, pink);
      for (const y of [7, 12, 17, 22]) fillPx(F, 11, y, 1, 1, '#fffaf4');
      for (const [sx, sy] of [[3, 9], [16, 14]]) {
        fillPx(F, sx, sy, 4, 1, leaf);
        fillPx(F, sx, sy + 1, 4, 3, berry);
        fillPx(F, sx + 1, sy + 4, 2, 1, berry);
        fillPx(F, sx + 1, sy + 2, 1, 1, '#ffa8b8');
      }
      fillPx(B, 9, 8, 5, 1, leaf); fillPx(B, 9, 9, 5, 4, berry); fillPx(B, 10, 13, 3, 1, berry);
      for (const c of [F, B]) fillPx(c, 0, 26, 23, 3, pink);
      paintSleeveBase(S, cream, pink);
      paintPleatedSkirt(Bot, '#ee8ca8', cream, false);
    },
  },
  diy_sunset_knit: {
    label: '白模→晴空渐变衣',
    baseType: 'long_skirt',
    isTopsIn: false,
    shoePreset: 'sunset_runner',
    paint(F, B, S, Bot) {
      applyCanvasGradient(F.canvas, 11, 0, 11, 28, '#5ca8ee', '#f6a2b8', { preserveAlpha: false });
      applyCanvasGradient(B.canvas, 11, 0, 11, 28, '#5ca8ee', '#f6a2b8', { preserveAlpha: false });
      applyCanvasGradient(S.canvas, 3, 0, 3, 28, '#6eb8f4', '#f8b4c6', { preserveAlpha: false });
      fillPx(F, 7, 0, 9, 3, '#fff9f2');
      fillPx(F, 4, 9, 5, 1, '#fffaf4'); fillPx(F, 3, 10, 7, 2, '#fffaf4');
      fillPx(F, 14, 15, 4, 1, '#fffaf4'); fillPx(F, 15, 14, 2, 3, '#fffaf4');
      for (const c of [F, B]) fillPx(c, 0, 26, 23, 3, '#f9f3ee');
      fillPx(S, 0, 26, 7, 3, '#f9f3ee');
      applyCanvasGradient(Bot.canvas, 11, 0, 11, 15, '#505692', '#b876b4', { preserveAlpha: false });
      for (let x = 0; x < 23; x += 4) {
        fillPx(Bot, x, 2, 1, 14, 'rgba(30, 30, 72, 0.28)');
        fillPx(Bot, x + 1, 2, 2, 14, 'rgba(255, 240, 255, 0.20)');
      }
      fillPx(Bot, 0, 13, 23, 1, '#fff6fa');
    },
  },
  blank_canvas: {
    label: '纯白胚布',
    baseType: 'tshirt_skirt',
    isTopsIn: false,
    shoePreset: 'white_blank',
    paint(F, B, S, Bot) {
      for (const c of [F, B, S, Bot]) {
        fillPx(c, 0, 0, c.canvas.width, c.canvas.height, '#f4f6fa');
      }
      fillPx(F, 7, 0, 9, 3, '#e4eaf4');
      fillPx(Bot, 0, 0, 23, 2, '#dfe6f0');
    },
  },
};

// =========================================================================
// 5. PixelDIYController：统一 2+2 双画板（37×37+27×34 发型 / 37×74 服装 / 27×14 帽子）绑定 3D 骨骼！
// =========================================================================
export function createPixelDIYController(human) {
  const limbs = human.userData.limbs;
  const parts = human.userData.parts;

  // 防御性独立化共享皮肤图集：即使调用方未传 mutableOutfit: true（如联机远端或预览副本），
  // 在 DIY 涂绘前自动升级为专属可变 CanvasTexture + 材质，杜绝污染全局 _SKIN_CACHE
  if (parts?.skinTex && !parts.skinTex.userData?._mutableSkin && parts.skinTex.image) {
    const srcImg = parts.skinTex.image;
    const cv = document.createElement('canvas');
    cv.width = srcImg.width || 256;
    cv.height = srcImg.height || 256;
    const c2d = cv.getContext('2d', { willReadFrequently: true });
    if (c2d) {
      c2d.imageSmoothingEnabled = false;
      c2d.drawImage(srcImg, 0, 0);
      const nextTex = new THREE.CanvasTexture(cv);
      nextTex.magFilter = THREE.NearestFilter;
      nextTex.minFilter = THREE.NearestFilter;
      nextTex.generateMipmaps = false;
      nextTex.colorSpace = THREE.SRGBColorSpace;
      nextTex.needsUpdate = true;
      nextTex.userData._canvas = cv;
      nextTex.userData._ctx = c2d;
      nextTex.userData._mutableSkin = true;
      const oldMat = parts.mSkinAtlas;
      if (oldMat) {
        const nextMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: nextTex,
          roughness: parts.isPreview ? 0.80 : 0.92,
          metalness: parts.isPreview ? 0.02 : 0.0,
          flatShading: true,
        });
        nextMat.userData.noSnow = true;
        if (!parts.isPreview) human.userData.patchWatercolorMat?.(nextMat);
        human.traverse((obj) => {
          if (obj.isMesh && obj.material === oldMat) obj.material = nextMat;
        });
        parts.mSkinAtlas = nextMat;
      }
      parts.skinTex = nextTex;
    }
  }

  const hairFront = makeOffCanvas(HAIR_FRONT_W, HAIR_FRONT_H);
  const hairBack  = makeOffCanvas(HAIR_BACK_W, HAIR_BACK_H);
  const clothFront = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
  const clothBack  = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
  const hatCanvas  = makeOffCanvas(HAT_CANVAS_W, HAT_CANVAS_H);
  HAT_DIY_PRESETS.buaa_cap.paint(hatCanvas.ctx);

  const tmpF = makeOffCanvas(23, 29);
  const tmpB = makeOffCanvas(23, 29);
  const tmpS = makeOffCanvas(7, 29);
  const tmpBot = makeOffCanvas(23, 16);
  const tmpShoe = makeOffCanvas(SHOE_STRIP_W, SHOE_STRIP_H);

  const voxelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: parts?.isPreview ? 0.80 : 0.92,
    metalness: parts?.isPreview ? 0.02 : 0.0,
    flatShading: true,
  });
  voxelMat.userData.noSnow = true;
  if (!parts?.isPreview) human.userData.patchWatercolorMat?.(voxelMat);

  // 与 headBox.position.y = 3.15 * U 严格同原点，确保 hmWatercolorShade 的局部空间 vGrad 与笔触晕染 0 断层！
  const HEAD_CENTER_Y = 3.15 * U;
  const scalpHost = new THREE.Group(); scalpHost.name = 'DIY_HairScalp'; scalpHost.position.y = HEAD_CENTER_Y; limbs.headGroup.add(scalpHost);
  const frontHost = new THREE.Group(); frontHost.name = 'DIY_HairFront'; frontHost.position.y = HEAD_CENTER_Y; limbs.headGroup.add(frontHost);

  const makeDiyPivot = (key, px, py, pz) => {
    const piv = new THREE.Group();
    piv.name = `DIY_${key}`;
    piv.position.set(px, py, pz);
    limbs.headGroup.add(piv);
    limbs[key] = piv;
    return piv;
  };
  const pigL = makeDiyPivot('diyPigtailPivotL', -3.16 * U, 5.25 * U, -0.75 * U);
  const pigR = makeDiyPivot('diyPigtailPivotR',  3.16 * U, 5.25 * U, -0.75 * U);
  const pony = makeDiyPivot('diyPonytailPivot',  0.00 * U, 5.85 * U, -3.12 * U);
  const lngB = makeDiyPivot('diyLongBackPivot',  0.00 * U, HEAD_CENTER_Y, 0.00 * U);

  const backHostPigL = new THREE.Group(); pigL.add(backHostPigL);
  const backHostPigR = new THREE.Group(); pigR.add(backHostPigR);
  const backHostPony = new THREE.Group(); pony.add(backHostPony);
  const backHostLong = new THREE.Group(); lngB.add(backHostLong);

  let hairDiyEnabled = false;
  let hairBackStyle = 'none';
  let hairAnchorMode = 'none';
  let hairBackUserPainted = false;
  let scalpColor = '#26242a';
  let scalpColor2 = '#35323c';

  let garmentDiyEnabled = false;
  let garmentBaseType = 'long_pants';
  let garmentIsTopsIn = false;
  let currentShoeIsBoot = false;

  let headwearId = 'none';
  let neckAccId = 'none';
  let neckAccColor = '#d84e68';
  let backAccId = 'none';
  let backAccColor = '#c89e6e';
  let backAccAccent = '#f4c854';

  const clearHost = (grp) => {
    while (grp.children.length) {
      const m = grp.children[0];
      grp.remove(m);
      if (m.geometry) m.geometry.dispose();
    }
  };

  // 齐边方头头冠（严格匹配 character.js G.hairTop 6.26U × 0.68U × 5.86U，零 T 字外扩，零重复暗化色差！）
  function buildScalpDomeGeometry(topHex, botHex, longBackCanvas = null, flattenCrown = false) {
    const cTop = topHex || '#26242a';
    const cBot = botHex || cTop;
    const yOff = -HEAD_CENTER_Y;
    const crownTopY = (flattenCrown ? (6.34 * U) : (6.96 * U)) + yOff;
    const crownBotY = 6.28 * U + yOff;
    const srgb8ToLinear = (v8) => {
      const c = Math.max(0, Math.min(255, v8)) / 255;
      return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
    };
    const toRgb01 = (hex) => parseHexToRgb(hex);
    const pos = [], norm = [], col = [], idx = [];
    let vCount = 0;
    const pushQuad = (p0, p1, p2, p3, n, rgb, shade = 1.0) => {
      const r = srgb8ToLinear(rgb[0] * shade);
      const g = srgb8ToLinear(rgb[1] * shade);
      const b = srgb8ToLinear(rgb[2] * shade);
      pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
      for (let k = 0; k < 4; k++) { norm.push(n[0], n[1], n[2]); col.push(r, g, b); }
      idx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
      vCount += 4;
    };
    const pushSolidBox = (x0, y0, z0, x1, y1, z1, rgb, mul = 1.0) => {
      pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], rgb, mul);
      pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], rgb, mul);
      pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], rgb, mul);
      pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], rgb, mul);
      pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], rgb, mul);
      pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], rgb, mul);
    };
    const pushGradBoxY = (x0, y0, z0, x1, y1, z1, segs, tStart, tEnd, mul = 1.0) => {
      const step = (y1 - y0) / segs;
      for (let i = 0; i < segs; i++) {
        const sy1 = y1 - i * step;
        const sy0 = sy1 - step;
        const t = tStart + ((i + 0.5) / segs) * (tEnd - tStart);
        const rgb = toRgb01(mixHexSmooth(cTop, cBot, Math.max(0, (t - 0.32) / 0.68)));
        pushQuad([x0, sy0, z1], [x1, sy0, z1], [x1, sy1, z1], [x0, sy1, z1], [0, 0, 1], rgb, mul);
        pushQuad([x1, sy0, z0], [x0, sy0, z0], [x0, sy1, z0], [x1, sy1, z0], [0, 0, -1], rgb, mul);
        pushQuad([x1, sy0, z1], [x1, sy0, z0], [x1, sy1, z0], [x1, sy1, z1], [1, 0, 0], rgb, mul);
        pushQuad([x0, sy0, z0], [x0, sy0, z1], [x0, sy1, z1], [x0, sy1, z0], [-1, 0, 0], rgb, mul);
        if (i === 0) pushQuad([x0, sy1, z1], [x1, sy1, z1], [x1, sy1, z0], [x0, sy1, z0], [0, 1, 0], rgb, mul);
        if (i === segs - 1) pushQuad([x0, sy0, z0], [x1, sy0, z0], [x1, sy0, z1], [x0, sy0, z1], [0, -1, 0], rgb, mul);
      }
    };

    // 齐边方头头顶发冠（x = ±3.13U, z = -2.93U..+2.93U；与前发/鬓角主色严丝合缝，披肩长发后沿齐平 -3.52U 零台阶）
    const crownZ0 = longBackCanvas ? -3.52 * U : -3.22 * U;
    let baseHex = cTop;
    if (longBackCanvas && hairBackUserPainted) {
      const lbW = longBackCanvas.width;
      const lbImg = longBackCanvas.getContext('2d', { willReadFrequently: true }).getImageData(Math.floor(lbW / 2), 0, 1, 1).data;
      if (lbImg[3] >= 120) baseHex = rgbToHex(lbImg[0], lbImg[1], lbImg[2]);
    }
    const baseRgb = toRgb01(baseHex);
    const shRgb = toRgb01(toneHex(baseHex, 0.88));
    const dpRgb = toRgb01(toneHex(baseHex, 0.78));
    if (flattenCrown) {
      pushSolidBox(-3.13 * U, crownBotY, crownZ0, 3.13 * U, crownTopY, 2.93 * U, baseRgb, 1.00);
    } else {
      // 柔和发际衔接 + 纵缕轻纹理，确保头顶/额前/后发 0 色差
      const splitY = 6.42 * U + yOff;
      const segW = (6.26 * U) / 9;
      for (let i = 0; i < 9; i++) {
        const sx0 = -3.13 * U + i * segW;
        const sx1 = sx0 + segW;
        const isCrease = i === 1 || i === 4 || i === 7;
        pushSolidBox(sx0, crownBotY, crownZ0, sx1, splitY, 2.93 * U, isCrease ? dpRgb : shRgb, 1.00);
        pushSolidBox(sx0, splitY, crownZ0, sx1, crownTopY, 2.93 * U, isCrease ? shRgb : baseRgb, 1.00);
      }
    }
    if (!longBackCanvas) {
      // 齐边后脑发片（严控 z = -3.22U..-2.91U，绝不向侧面外扩成 T 字头，也绝不遮挡 5×7 手绘侧耳）
      pushGradBoxY(-3.13 * U, 0.56 * U + yOff, -3.22 * U, 3.13 * U, crownBotY, -2.91 * U, 6, 0.04, 0.96, 1.00);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return geo;
  }

  const getSkinHex = () => human.userData?.exprCtrl?.getFaceDNA?.()?.skinColor || parts?.skinCfg?.skinColor || '#f6cca5';

  // 将 37×37 前发下 27 行（正面 27×27 刘海 + 左右 5×27 鬓角）直接 1:1 烘焙到 256×256 图集的 27×27 头部子块！
  function paintScalpAndBangsForHairDIY() {
    if (!parts?.skinTex?.image) return;
    const ctx = parts.skinTex.image.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const skin = getSkinHex();
    const [sr, sg, sb] = parseHexToRgb(skin);
    const skinHi = rgbToHex(sr * 1.05, sg * 1.04, sb * 1.02);
    const skinEdge = toneHex(skin, 0.88);
    const skinDeep = toneHex(skin, 0.72);
    const tipSh = mixHexLinear(skin, '#966248', 0.17);
    const hSh = toneHex(scalpColor, 0.80);
    const hDp = toneHex(scalpColor, 0.65);
    const hHi = toneHex(scalpColor, 1.24);
    const hMid = toneHex(scalpColor, 1.11);

    const hfData = hairFront.ctx.getImageData(0, 0, HAIR_FRONT_W, HAIR_FRONT_H).data;
    const OX = DIY_GRID_SPEC.hairFront.sideW;  // 5
    const OY = DIY_GRID_SPEC.hairFront.crownH; // 10

    // 1) head_front (27×27)：净肤色基底 + (无表情贴片时兜底原生 27×27 静态眼) + 1:1 前发像素 + 贴发 1px 淡暖桃影
    {
      const r = getOutTileRect('head_front');
      ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = skinHi; ctx.fillRect(r.x + 5, r.y + 13, 17, 11);
      ctx.fillStyle = skinEdge; ctx.fillRect(r.x, r.y + 25, 27, 2);

      if (!parts?.skinCfg?._hasExprOverlay) {
        const blush = mixHexLinear(skin, '#e8787c', 0.30);
        ctx.fillStyle = '#f8fafd'; ctx.fillRect(r.x + 5, r.y + 16, 2, 5); ctx.fillRect(r.x + 20, r.y + 16, 2, 5);
        ctx.fillStyle = '#1e2434'; ctx.fillRect(r.x + 7, r.y + 16, 3, 5); ctx.fillRect(r.x + 17, r.y + 16, 3, 5);
        ctx.fillStyle = blush; ctx.fillRect(r.x + 4, r.y + 22, 3, 1); ctx.fillRect(r.x + 20, r.y + 22, 3, 1);
      }

      const mask = new Uint8Array(27 * 27);
      for (let fy = 0; fy < 27; fy++) {
        for (let fx = 0; fx < 27; fx++) {
          const i = ((OY + fy) * HAIR_FRONT_W + (OX + fx)) * 4;
          if (hfData[i + 3] >= 120) {
            mask[fy * 27 + fx] = 1;
            ctx.fillStyle = rgbToHex(hfData[i], hfData[i + 1], hfData[i + 2]);
            ctx.fillRect(r.x + fx, r.y + fy, 1, 1);
          }
        }
      }
      ctx.fillStyle = tipSh;
      for (let fx = 2; fx < 25; fx++) {
        for (let fy = 6; fy < 20; fy++) {
          if (!mask[fy * 27 + fx] && mask[(fy - 1) * 27 + fx]) {
            ctx.fillRect(r.x + fx, r.y + fy, 1, 1);
            break;
          }
        }
      }
      clampTileEdge(ctx, r);
    }

    // 2) head_top (27×27) & head_back (27×27)
    {
      const r = getOutTileRect('head_top');
      ctx.fillStyle = scalpColor; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = hSh;
      for (const sx of [5, 11, 16, 22]) ctx.fillRect(r.x + sx, r.y, 1, 27);
      ctx.fillStyle = hMid; ctx.fillRect(r.x + 4, r.y + 7, 19, 5);
      ctx.fillStyle = hHi; ctx.fillRect(r.x + 6, r.y + 8, 5, 2); ctx.fillRect(r.x + 13, r.y + 9, 4, 2);
      clampTileEdge(ctx, r);
    }
    {
      const r = getOutTileRect('head_back');
      ctx.fillStyle = skinEdge; ctx.fillRect(r.x, r.y, r.w, r.h);
      for (let y = 0; y < 23; y++) {
        const gt = y < 10 ? 0 : (y - 10) / 12;
        ctx.fillStyle = mixHexSmooth(scalpColor, scalpColor2 || scalpColor, gt);
        ctx.fillRect(r.x, r.y + y, 27, 1);
      }
      ctx.fillStyle = hSh;
      for (const sx of [4, 10, 16, 22]) ctx.fillRect(r.x + sx, r.y, 1, 23);
      ctx.fillRect(r.x, r.y + 21, 27, 2);
      clampTileEdge(ctx, r);
    }

    // 3) head_left / head_right (27×27)：折弯承接 5 列前发鬓角 + 100% 保留 5×7 圆角手绘侧耳！
    for (const [key, flip] of [['head_left', false], ['head_right', true]]) {
      const r = getOutTileRect(key);
      ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = skinEdge; ctx.fillRect(r.x, r.y + 25, 27, 2);
      for (let x = 0; x < 27; x++) {
        const lx = flip ? 26 - x : x; // 0 = 紧贴前脸额角，26 = 后脑
        const baseLen = lx <= 4 ? 14 : (lx <= 17 ? 13 : 22);
        ctx.fillStyle = scalpColor; ctx.fillRect(r.x + x, r.y, 1, baseLen);
        ctx.fillStyle = hDp; ctx.fillRect(r.x + x, r.y, 1, 2);
        if (lx === 5 || lx === 11 || lx === 19) {
          ctx.fillStyle = hSh; ctx.fillRect(r.x + x, r.y + 2, 1, Math.max(0, baseLen - 3));
        }
        if (lx % 6 === 2 || lx % 6 === 3) {
          ctx.fillStyle = hHi; ctx.fillRect(r.x + x, r.y + 6, 1, 2);
        }
        if (baseLen < 24) {
          ctx.fillStyle = tipSh; ctx.fillRect(r.x + x, r.y + baseLen, 1, 1);
        }
      }
      // 折弯贴合前发画布左右 5 列鬓角 (x=0..4 / x=32..36)
      for (let s = 0; s < OX; s++) {
        const srcX = flip ? (HAIR_FRONT_W - 1 - (OX - 1 - s)) : (OX - 1 - s);
        const dstX = flip ? (26 - s) : s;
        for (let fy = 0; fy < 27; fy++) {
          const i = ((OY + fy) * HAIR_FRONT_W + srcX) * 4;
          if (hfData[i + 3] >= 120) {
            ctx.fillStyle = rgbToHex(hfData[i], hfData[i + 1], hfData[i + 2]);
            ctx.fillRect(r.x + dstX, r.y + fy, 1, 1);
          }
        }
      }
      // 完整 5×7 圆角手绘侧耳（严守耳窗 y=13..19）
      const earX = flip ? 11 : 10;
      ctx.fillStyle = skin; ctx.fillRect(r.x + earX, r.y + 14, 5, 5); ctx.fillRect(r.x + earX + 1, r.y + 13, 3, 7);
      ctx.fillStyle = skinHi; ctx.fillRect(r.x + earX + 1, r.y + 13, 2, 1);
      ctx.fillStyle = skinDeep; ctx.fillRect(r.x + earX + 2, r.y + 15, 2, 3);
      ctx.fillStyle = skinEdge; ctx.fillRect(r.x + earX + 1, r.y + 19, 3, 1);
      clampTileEdge(ctx, r);
    }

    parts.skinTex.needsUpdate = true;
  }

  // 烘焙帽子白模 27×14 与颈/背 3D 配饰配色到 256×256 图集 + 刷新显隐与压发状态
  function rebuildAccessories3D() {
    const hatSpec = HAT_CATALOG[headwearId] || HAT_CATALOG.none;
    if (parts?.headwearSlots) {
      for (const [k, slot] of Object.entries(parts.headwearSlots)) {
        if (!slot || typeof slot !== 'object') continue;
        const on = (k === headwearId);
        slot.visible = on;
        if (on) {
          const sc = hairDiyEnabled ? hatSpec.scale : [1, 1, 1];
          slot.scale.set(sc[0], sc[1], sc[2]);
          slot.position.y = (hairDiyEnabled && hatSpec.offsetY) ? hatSpec.offsetY * U : 0;
        } else {
          slot.scale.set(1, 1, 1);
          slot.position.y = 0;
        }
      }
    }
    if (parts?.neckSlots) {
      for (const [k, slot] of Object.entries(parts.neckSlots)) {
        if (slot && typeof slot === 'object') slot.visible = (k === neckAccId);
      }
    }
    if (parts?.backSlots) {
      for (const [k, slot] of Object.entries(parts.backSlots)) {
        if (slot && typeof slot === 'object') slot.visible = (k === backAccId);
      }
    }
    if (!parts?.skinTex?.image) return;
    const ctx = parts.skinTex.image.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const drawHatPart = (tileKey, sy, sh, sx = 0, sw = HAT_CANVAS_W) => {
      const r = getOutTileRect(tileKey);
      if (!r) return;
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      ctx.drawImage(hatCanvas.canvas, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
      ctx.fillStyle = 'rgba(20, 30, 52, 0.10)';
      ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2);
      clampTileEdge(ctx, r);
    };
    // 鸭舌帽正面居中徽标，两侧取纯边色带不重影
    drawHatPart('cap_front', 0, 10, 4, 19);
    {
      const r = getOutTileRect('cap_side');
      if (r) {
        const half = Math.ceil(r.w * 0.5);
        ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
        ctx.drawImage(hatCanvas.canvas, 0, 0, 6, 10, r.x, r.y, half, r.h);
        ctx.drawImage(hatCanvas.canvas, 21, 0, 6, 10, r.x + half, r.y, r.w - half, r.h);
        ctx.fillStyle = 'rgba(20, 30, 52, 0.10)';
        ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2);
        clampTileEdge(ctx, r);
      }
    }
    drawHatPart('bucket_crown', 0, 10);
    drawHatPart('beanie_top', 0, 10);
    drawHatPart('headwear_extra', 0, 10);
    drawHatPart('cap_brim', 10, 4);
    drawHatPart('bucket_brim', 10, 4);
    drawHatPart('bucket_band', 10, 4);
    drawHatPart('beanie_cuff', 10, 4);
    drawHatPart('beanie_pom', 10, 4);
    drawHatPart('headwear_accent', 10, 4);
    drawHatPart('accent_band', 10, 4);
    drawHatPart('headband_solid', 10, 4);

    // 颈部配饰
    if (neckAccId !== 'none') {
      const nMain = neckAccColor || '#d84e68';
      const nHi = mixHexSmooth(nMain, '#fff6f0', 0.28);
      const nSh = mixHexSmooth(nMain, '#1d2438', 0.28);
      for (const tk of ['scarf_tex', 'neck_extra']) {
        const r = getOutTileRect(tk);
        if (!r) continue;
        ctx.fillStyle = nMain; ctx.fillRect(r.x, r.y, r.w, r.h);
        for (let y = 2; y < r.h; y += 6) {
          ctx.fillStyle = nHi; ctx.fillRect(r.x, r.y + y, r.w, 2);
          ctx.fillStyle = nSh; ctx.fillRect(r.x, r.y + Math.min(r.h - 2, y + 2), r.w, 2);
        }
        if (tk === 'neck_extra' && neckAccId === 'campus_lanyard') {
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
          ctx.fillStyle = nMain; ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, 6);
          ctx.fillStyle = '#5a78a8'; ctx.fillRect(r.x + 8, r.y + 12, r.w - 16, 4);
        }
        clampTileEdge(ctx, r);
      }
    }

    // 背部配饰
    if (backAccId !== 'none') {
      const bMain = backAccColor || '#c89e6e';
      const bAcc = backAccAccent || '#f4c854';
      const bSh = mixHexSmooth(bMain, '#1c243a', 0.26);
      const bHi = mixHexSmooth(bMain, '#fff8f0', 0.22);
      for (const tk of ['pack_front', 'pack_side', 'pack_top', 'back_extra']) {
        const r = getOutTileRect(tk);
        if (!r) continue;
        ctx.fillStyle = bMain; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = bHi; ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 4);
        ctx.fillStyle = bSh; ctx.fillRect(r.x, r.y + r.h - 4, r.w, 4);
        ctx.fillRect(r.x, r.y, 2, r.h); ctx.fillRect(r.x + r.w - 2, r.y, 2, r.h);
        if (tk === 'pack_front') {
          ctx.fillStyle = bSh; ctx.fillRect(r.x + 4, r.y + 8, r.w - 8, 4);
          ctx.fillStyle = bAcc; ctx.fillRect(r.x + Math.floor(r.w / 2) - 4, r.y + 10, 8, 4);
        }
        clampTileEdge(ctx, r);
      }
      for (const tk of ['pack_pocket', 'back_accent']) {
        const r = getOutTileRect(tk);
        if (!r) continue;
        ctx.fillStyle = bAcc; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'; ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 4);
        ctx.fillStyle = 'rgba(20, 28, 48, 0.18)'; ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2);
        clampTileEdge(ctx, r);
      }
    }

    parts.skinTex.needsUpdate = true;
    human.userData.rebuildMergedMeshes?.();
  }

  function rebuildHair3D() {
    clearHost(scalpHost);
    clearHost(frontHost);
    clearHost(backHostPigL);
    clearHost(backHostPigR);
    clearHost(backHostPony);
    clearHost(backHostLong);

    human.userData._hairDiyActive = hairDiyEnabled;
    human.userData.exprCtrl?.forceRedraw?.();

    const hatSpec = HAT_CATALOG[headwearId] || HAT_CATALOG.none;
    const flattenCrown = Boolean(hatSpec.coverCrown);
    const skipCrownTop = Boolean(hatSpec.coverCrown || hatSpec.skipTopOnly);
    const avoidBackPack = Boolean(BACK_ACCESSORY_CATALOG[backAccId]?.pushesLongHair);

    if (parts?.hairSlots) {
      for (const [k, slot] of Object.entries(parts.hairSlots)) {
        if (slot && typeof slot === 'object' && 'visible' in slot) {
          slot.visible = !hairDiyEnabled && (k === parts.skinCfg?.hairStyle);
          if (slot.userData?.crownGroup) slot.userData.crownGroup.visible = !hairDiyEnabled && !flattenCrown;
        }
      }
    }
    rebuildAccessories3D();
    if (!hairDiyEnabled) return;

    // ⓪ 1:1 烘焙前额 27×27 刘海 + 两侧 5×27 鬓角 + 保留 5×7 手绘侧耳
    paintScalpAndBangsForHairDIY();

    // ① 齐边方头头冠（6.26U × 0.68U × 5.86U，零 T 字外扩；戴包头帽自动压平至 6.34U）
    scalpHost.add(new THREE.Mesh(
      buildScalpDomeGeometry(scalpColor, scalpColor2, hairAnchorMode === 'long_back' ? hairBack.canvas : null, flattenCrown),
      voxelMat
    ));

    // ② 仅将前发画布上 10 行 (y=0..9 猫耳/呆毛/发箍) 按 ~1.50 cm/px 立于头冠上方（戴帽自动隐藏）
    const crownGeo = buildExtrudedVoxelGeometry(hairFront.canvas, {
      pxW: (6.20 * U) / 27,
      pxH: (6.30 * U) / 27,
      crownTopOnly: true,
      crownRows: DIY_GRID_SPEC.hairFront.crownH,
      skipCrownTop,
      yOffset: -HEAD_CENTER_Y,
    });
    if (crownGeo.attributes.position.count > 0) {
      frontHost.add(new THREE.Mesh(crownGeo, voxelMat));
    } else {
      crownGeo.dispose();
    }

    // ③ 背面后发 27×34 → 按 ~1.50 cm/px 挂到物理弹簧骨骼
    const pxW = (6.20 * U) / 27;
    const pxH = (6.30 * U) / 27;
    if (hairAnchorMode === 'pigtails') {
      const geoL = buildExtrudedVoxelGeometry(hairBack.canvas, {
        pxW: pxW * 0.78, pxH: pxH * 0.96, depth: 1.72 * U,
        originX: -1.45 * U, originY: 0.52 * U, originZ: -0.86 * U,
      });
      const geoR = buildExtrudedVoxelGeometry(hairBack.canvas, {
        pxW: pxW * 0.78, pxH: pxH * 0.96, depth: 1.72 * U,
        originX: 1.45 * U, originY: 0.52 * U, originZ: -0.86 * U,
        mirrorX: true,
      });
      backHostPigL.add(new THREE.Mesh(geoL, voxelMat));
      backHostPigR.add(new THREE.Mesh(geoR, voxelMat));
    } else if (hairAnchorMode === 'ponytail') {
      const geoP = buildExtrudedVoxelGeometry(hairBack.canvas, {
        pxW: pxW * 0.88, pxH: pxH * 1.02, depth: 1.82 * U,
        originX: 0, originY: 0.62 * U, originZ: -1.90 * U,
      });
      backHostPony.add(new THREE.Mesh(geoP, voxelMat));
    } else if (hairAnchorMode === 'long_back') {
      const geoB = buildExtrudedVoxelGeometry(hairBack.canvas, {
        wrapLongBack: true,
        avoidBackPack,
        yOffset: -HEAD_CENTER_Y,
      });
      backHostLong.add(new THREE.Mesh(geoB, voxelMat));
    }
  }

  // 从统一 37×74 正/背整身纸样 1:1 烘焙到 256×256 图集的 UNIFIED_TILE_OUT_PX 精准子块！
  function rebuildGarment3D() {
    if (!garmentDiyEnabled || !parts?.skinTex?.image) return;
    const ctx = parts.skinTex.image.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const skin = getSkinHex();
    const skinSh = toneHex(skin, 0.85);
    const skinHi = toneHex(skin, 1.08);
    const skinDeep = toneHex(skin, 0.72);

    const wantSkirt = garmentBaseType === 'tshirt_skirt' || garmentBaseType === 'long_skirt';
    const wantShortSleeve = garmentBaseType === 'tshirt_skirt' || garmentBaseType === 'tshirt_pants';
    if (parts.skirtGroup) parts.skirtGroup.visible = wantSkirt;
    if (wantSkirt && parts.labCoatGroup) parts.labCoatGroup.visible = false;
    human.userData.setSleeveGeometry?.({ shortSleeve: wantShortSleeve, sleeveless: false });

    const blitToTile = (srcCanvas, sx, sy, sw, sh, tileKey, addSubtleVol = false) => {
      const r = getOutTileRect(tileKey);
      if (!r) return;
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
      if (addSubtleVol) {
        ctx.fillStyle = 'rgba(28, 42, 72, 0.09)';
        ctx.fillRect(r.x, r.y, 1, r.h);
        ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
      }
      clampTileEdge(ctx, r);
    };

    // 1) 前后上衣片：严格 1:1 对应 23×29
    blitToTile(clothFront.canvas, 7, 0, 23, 29, 'torso_front', true);
    blitToTile(clothBack.canvas,  7, 0, 23, 29, 'torso_back',  true);

    // 侧身 torso_side (14×29) + 顶底 torso_top/bot (23×14)
    {
      const r = getOutTileRect('torso_side');
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      const half = Math.ceil(r.w * 0.5);
      ctx.drawImage(clothFront.canvas, 7, 0, 3, 29, r.x, r.y, half, r.h);
      ctx.drawImage(clothBack.canvas,  7, 0, 3, 29, r.x + half, r.y, r.w - half, r.h);
      ctx.fillStyle = 'rgba(25, 36, 60, 0.12)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      clampTileEdge(ctx, r);
    }
    blitToTile(clothFront.canvas, 7, 0, 23, 3, 'torso_top', false);
    blitToTile(clothFront.canvas, 7, 26, 23, 3, 'torso_bot', false);

    // 2) IsTopsIn 塞衣角：23×8 / 14×8 严格 1:1
    if (garmentIsTopsIn) {
      blitToTile(clothFront.canvas, 7, 29, 23, 8, 'hem_front', false);
      blitToTile(clothBack.canvas,  7, 29, 23, 8, 'hem_back',  false);
      blitToTile(clothFront.canvas, 7, 29,  6, 8, 'hem_side',  false);
    } else {
      blitToTile(clothFront.canvas, 7, 21, 23, 8, 'hem_front', false);
      blitToTile(clothBack.canvas,  7, 21, 23, 8, 'hem_back',  false);
      blitToTile(clothFront.canvas, 7, 21,  3, 8, 'hem_side',  false);
    }

    // 3) 衣袖与裸臂、手（arm_up 7×18/9×18, arm_lo 7×12/9×12, hand 7×8/8×8）
    for (const k of ['arm_up_f', 'arm_up_s']) {
      const r = getOutTileRect(k);
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      if (wantShortSleeve) {
        ctx.drawImage(clothFront.canvas, 0, 0, 7, 12, r.x, r.y, r.w, 12);
        ctx.fillStyle = skin; ctx.fillRect(r.x, r.y + 12, r.w, r.h - 12);
        ctx.fillStyle = skinSh; ctx.fillRect(r.x, r.y + 12, 1, r.h - 12); ctx.fillRect(r.x + r.w - 1, r.y + 12, 1, r.h - 12);
        ctx.fillStyle = 'rgba(30, 35, 60, 0.16)'; ctx.fillRect(r.x, r.y + 12, r.w, 1);
      } else {
        ctx.drawImage(clothFront.canvas, 0, 0, 7, 18, r.x, r.y, r.w, r.h);
      }
      clampTileEdge(ctx, r);
    }
    for (const k of ['bare_up_f', 'bare_up_s', 'bare_lo_f', 'bare_lo_s']) {
      const r = getOutTileRect(k);
      ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = skinSh; ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
      ctx.fillStyle = skinHi; ctx.fillRect(r.x + 2, r.y + 2, Math.max(2, r.w - 4), Math.max(2, r.h - 4));
      clampTileEdge(ctx, r);
    }
    for (const k of ['arm_lo_f', 'arm_lo_s']) {
      const r = getOutTileRect(k);
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      if (wantShortSleeve) {
        ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = skinSh; ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
        ctx.fillStyle = skinHi; ctx.fillRect(r.x + 2, r.y + 2, Math.max(2, r.w - 4), Math.max(2, r.h - 4));
      } else {
        ctx.drawImage(clothFront.canvas, 0, 17, 7, 12, r.x, r.y, r.w, r.h);
      }
      clampTileEdge(ctx, r);
    }
    blitToTile(clothFront.canvas, 0, 0, 7, 4, 'arm_top', false);
    for (const k of ['hand_f', 'hand_s', 'hand_bot']) {
      const r = getOutTileRect(k);
      ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = skinSh; ctx.fillRect(r.x, r.y, r.w, 1); ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2);
      ctx.fillStyle = skinDeep; ctx.fillRect(r.x + 2, r.y + r.h - 1, 1, 1); ctx.fillRect(r.x + 4, r.y + r.h - 1, 1, 1);
      clampTileEdge(ctx, r);
    }

    // 4) 下装 / 360° 百褶裙（写入完整 skirt_side 槽位 32×24）与大衣下摆（coat_tail 20×24）
    blitToTile(clothFront.canvas, 7, 29, 23, 16, 'skirt_side', false);
    blitToTile(clothFront.canvas, 7, 14, 15, 15, 'coat_tail', false);

    // 5) 腿袜 & 长靴 & 鞋靴（腿区 x=11..25, y=45..64 [15×20]；鞋区 y=65..73 [15×9]）
    const calfData = clothFront.ctx.getImageData(11, 53, 15, 7).data;
    let calfOpaque = 0;
    for (let i = 3; i < calfData.length; i += 4) if (calfData[i] > 128) calfOpaque++;
    const hasTallBootOnPants = !wantSkirt && currentShoeIsBoot && calfOpaque >= 20;

    const drawLegShoeStrip = (syOff, sh, dx, dy, dw, dh, isSide) => {
      const sy = 45 + syOff;
      if (!isSide) {
        ctx.drawImage(clothFront.canvas, 11, sy, 15, sh, dx, dy, dw, dh);
      } else {
        const half = Math.ceil(dw * 0.5);
        ctx.drawImage(clothFront.canvas, 11, sy, 4, sh, dx, dy, half, dh);
        ctx.drawImage(clothFront.canvas, 22, sy, 4, sh, dx + half, dy, dw - half, dh);
      }
    };

    for (const k of ['thigh_f', 'thigh_s', 'shin_f', 'shin_s']) {
      const r = getOutTileRect(k);
      const isSide = k.endsWith('_s');
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      if (wantSkirt) {
        ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
        if (k.startsWith('thigh')) {
          ctx.fillStyle = '#1d2230'; ctx.fillRect(r.x, r.y, r.w, 11);
          ctx.globalAlpha = 0.40;
          ctx.drawImage(clothFront.canvas, 7, 30, 11, 10, r.x, r.y, r.w, 10);
          ctx.globalAlpha = 1.0;
          ctx.fillStyle = '#121622'; ctx.fillRect(r.x, r.y + 10, r.w, 1);
          ctx.fillStyle = 'rgba(32, 42, 68, 0.22)'; ctx.fillRect(r.x, r.y + 11, r.w, 1);
          drawLegShoeStrip(0, 8, r.x, r.y + 12, r.w, r.h - 12, isSide);
        } else {
          drawLegShoeStrip(8, 7, r.x, r.y, r.w, r.h, isSide);
        }
        ctx.fillStyle = 'rgba(24, 34, 58, 0.11)';
        ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
      } else {
        ctx.drawImage(clothFront.canvas, 7, 31, 11, 14, r.x, r.y, r.w, r.h);
        if (hasTallBootOnPants && k.startsWith('shin')) {
          drawLegShoeStrip(8, 7, r.x, r.y, r.w, r.h, isSide);
        }
        ctx.fillStyle = 'rgba(26, 36, 60, 0.13)';
        ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
      }
      clampTileEdge(ctx, r);
    }

    for (const k of ['cuff_f', 'cuff_s']) {
      const r = getOutTileRect(k);
      const isSide = k.endsWith('_s');
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      if (wantSkirt) {
        ctx.fillStyle = skin; ctx.fillRect(r.x, r.y, r.w, r.h);
        drawLegShoeStrip(15, 5, r.x, r.y, r.w, r.h, isSide);
        ctx.fillStyle = 'rgba(24, 34, 58, 0.11)';
        ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
      } else {
        ctx.drawImage(clothFront.canvas, 7, 39, 11, 6, r.x, r.y, r.w, r.h);
        if (hasTallBootOnPants) drawLegShoeStrip(15, 5, r.x, r.y, r.w, r.h, isSide);
      }
      clampTileEdge(ctx, r);
    }

    blitToTile(clothFront.canvas, 11, 65, 15, 7, 'shoe_side', false);
    blitToTile(clothFront.canvas, 11, 65,  7, 7, 'shoe_front', false);
    blitToTile(clothFront.canvas, 19, 65,  7, 7, 'shoe_back', false);
    {
      const r = getOutTileRect('shoe_top');
      ctx.clearRect(r.x, r.y, r.slotW, r.slotH);
      ctx.drawImage(clothFront.canvas, 11, 65, 15, 6, r.x, r.y, r.w, r.h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(r.x + 3, r.y + 3, Math.max(2, r.w - 6), Math.max(2, r.h - 6));
      clampTileEdge(ctx, r);
    }
    blitToTile(clothFront.canvas, 11, 72, 15, 2, 'shoe_sole_s', false);
    blitToTile(clothFront.canvas, 11, 72, 10, 2, 'shoe_sole_f', false);

    parts.skinTex.needsUpdate = true;
    human.userData.rebuildMergedMeshes?.();
  }

  function stampShoeOntoSheets(shoeCanvas) {
    const { legX, legY } = DIY_GRID_SPEC.cloth;
    clothFront.ctx.clearRect(legX, legY, SHOE_STRIP_W, SHOE_STRIP_H);
    clothFront.ctx.drawImage(shoeCanvas, 0, 0, SHOE_STRIP_W, SHOE_STRIP_H, legX, legY, SHOE_STRIP_W, SHOE_STRIP_H);
    clothBack.ctx.clearRect(legX, legY, SHOE_STRIP_W, SHOE_STRIP_H);
    clothBack.ctx.drawImage(shoeCanvas, 0, 0, SHOE_STRIP_W, SHOE_STRIP_H, legX, legY, SHOE_STRIP_W, SHOE_STRIP_H);
  }

  function syncSharedZones(sourceSheetKey) {
    const src = sourceSheetKey === 'clothBack' ? clothBack.canvas : clothFront.canvas;
    const dst = sourceSheetKey === 'clothBack' ? clothFront.ctx : clothBack.ctx;
    dst.clearRect(0, 0, 7, 29);
    dst.drawImage(src, 0, 0, 7, 29, 0, 0, 7, 29);
    dst.clearRect(30, 0, 7, 29);
    dst.drawImage(src, 30, 0, 7, 29, 30, 0, 7, 29);
    dst.clearRect(7, 29, 23, 16);
    dst.drawImage(src, 7, 29, 23, 16, 7, 29, 23, 16);
    dst.clearRect(11, 45, 15, 29);
    dst.drawImage(src, 11, 45, 15, 29, 11, 45, 15, 29);
  }

  SHOE_DIY_PRESETS.buaa_sneaker.paint(tmpShoe.ctx);
  stampShoeOntoSheets(tmpShoe.canvas);

  return {
    canvases: {
      hairFront: hairFront.canvas,
      hairBack: hairBack.canvas,
      clothFront: clothFront.canvas,
      clothBack: clothBack.canvas,
      hatCanvas: hatCanvas.canvas,
    },
    applyHairPreset(presetId) {
      const p = HAIR_DIY_PRESETS[presetId];
      if (!p) return;
      hairDiyEnabled = true;
      hairBackUserPainted = false;
      hairBackStyle = p.backStyle || 'none';
      hairAnchorMode = BASE_BACK_HAIR_STYLES[hairBackStyle]?.anchorMode || 'none';
      scalpColor = p.scalpColor;
      scalpColor2 = p.scalpColor2 || p.scalpColor;
      p.paint(hairFront.ctx, hairBack.ctx);
      rebuildHair3D();
    },
    setHairDIYEnabled(on) {
      hairDiyEnabled = Boolean(on);
      rebuildHair3D();
    },
    setHairBackStyle(styleId, paintTemplate = true) {
      const st = BASE_BACK_HAIR_STYLES[styleId];
      if (!st) return;
      hairBackStyle = styleId;
      hairAnchorMode = st.anchorMode;
      hairBackUserPainted = false;
      if (paintTemplate) st.paintBase(hairBack.ctx, scalpColor, scalpColor2);
      if (hairDiyEnabled) rebuildHair3D();
    },
    setHairAnchorMode(mode) {
      this.setHairBackStyle(mode, true);
    },
    setScalpColor(hex, hex2) {
      if (hex) scalpColor = hex;
      if (hex2 !== undefined) scalpColor2 = hex2 || scalpColor;
      else if (hex) scalpColor2 = mixHexSmooth(hex, '#281e38', 0.14);
      if (hairAnchorMode === 'long_back' && !hairBackUserPainted && BASE_BACK_HAIR_STYLES[hairBackStyle]) {
        BASE_BACK_HAIR_STYLES[hairBackStyle].paintBase(hairBack.ctx, scalpColor, scalpColor2);
      }
      if (hairDiyEnabled) rebuildHair3D();
    },
    markHairDirty(editedLayer = '') {
      hairDiyEnabled = true;
      if (editedLayer === 'hairBack') hairBackUserPainted = true;
      rebuildHair3D();
    },
    applyGarmentPreset(presetId) {
      const p = GARMENT_DIY_PRESETS[presetId];
      if (!p) return;
      garmentDiyEnabled = true;
      garmentBaseType = p.baseType;
      garmentIsTopsIn = Boolean(p.isTopsIn);
      tmpF.ctx.clearRect(0, 0, 23, 29);
      tmpB.ctx.clearRect(0, 0, 23, 29);
      tmpS.ctx.clearRect(0, 0, 7, 29);
      tmpBot.ctx.clearRect(0, 0, 23, 16);
      p.paint(tmpF.ctx, tmpB.ctx, tmpS.ctx, tmpBot.ctx);

      const wantShort = garmentBaseType === 'tshirt_skirt' || garmentBaseType === 'tshirt_pants';
      const slH = wantShort ? 12 : 29;
      clothFront.ctx.clearRect(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H);
      clothBack.ctx.clearRect(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H);
      clothFront.ctx.drawImage(tmpS.canvas, 0, 0, 7, slH, 0, 0, 7, slH);
      clothFront.ctx.drawImage(tmpF.canvas, 0, 0, 23, 29, 7, 0, 23, 29);
      clothFront.ctx.drawImage(tmpS.canvas, 0, 0, 7, slH, 30, 0, 7, slH);
      clothFront.ctx.drawImage(tmpBot.canvas, 0, 0, 23, 16, 7, 29, 23, 16);
      clothBack.ctx.drawImage(tmpS.canvas, 0, 0, 7, slH, 0, 0, 7, slH);
      clothBack.ctx.drawImage(tmpB.canvas, 0, 0, 23, 29, 7, 0, 23, 29);
      clothBack.ctx.drawImage(tmpS.canvas, 0, 0, 7, slH, 30, 0, 7, slH);
      clothBack.ctx.drawImage(tmpBot.canvas, 0, 0, 23, 16, 7, 29, 23, 16);

      const sp = SHOE_DIY_PRESETS[p.shoePreset || 'white_blank'];
      currentShoeIsBoot = Boolean(sp?.isBoot);
      if (sp) {
        sp.paint(tmpShoe.ctx);
        stampShoeOntoSheets(tmpShoe.canvas);
      }
      rebuildGarment3D();
    },
    applyShoePreset(shoeId) {
      const sp = SHOE_DIY_PRESETS[shoeId];
      if (!sp) return;
      garmentDiyEnabled = true;
      currentShoeIsBoot = Boolean(sp.isBoot);
      sp.paint(tmpShoe.ctx);
      stampShoeOntoSheets(tmpShoe.canvas);
      rebuildGarment3D();
    },
    setGarmentBaseType(baseType) {
      const wasShort = garmentBaseType === 'tshirt_skirt' || garmentBaseType === 'tshirt_pants';
      const nowShort = baseType === 'tshirt_skirt' || baseType === 'tshirt_pants';
      garmentBaseType = baseType;
      if (wasShort && !nowShort) {
        for (const sh of [clothFront, clothBack]) {
          sh.ctx.drawImage(sh.canvas, 0, 6, 7, 6, 0, 12, 7, 17);
          sh.ctx.drawImage(sh.canvas, 30, 6, 7, 6, 30, 12, 7, 17);
        }
      } else if (!wasShort && nowShort) {
        for (const sh of [clothFront, clothBack]) {
          sh.ctx.clearRect(0, 12, 7, 17);
          sh.ctx.clearRect(30, 12, 7, 17);
        }
      }
      if (garmentDiyEnabled) rebuildGarment3D();
    },
    setGarmentTopsIn(topsIn) {
      garmentIsTopsIn = Boolean(topsIn);
      if (garmentDiyEnabled) rebuildGarment3D();
    },
    copyClothFrontToBack() {
      clothBack.ctx.clearRect(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H);
      clothBack.ctx.drawImage(clothFront.canvas, 0, 0);
      if (garmentDiyEnabled) rebuildGarment3D();
    },
    markGarmentDirty(editedKey = 'clothFront', touchedLegZone = false) {
      garmentDiyEnabled = true;
      if (touchedLegZone && (garmentBaseType === 'tshirt_pants' || garmentBaseType === 'long_pants')) {
        currentShoeIsBoot = true;
      }
      syncSharedZones(editedKey);
      rebuildGarment3D();
    },
    setHeadwear(id) {
      headwearId = HAT_CATALOG[id] ? id : 'none';
      rebuildHair3D();
    },
    applyHatPreset(pid) {
      const p = HAT_DIY_PRESETS[pid];
      if (!p) return;
      p.paint(hatCanvas.ctx);
      if (headwearId === 'none') headwearId = 'cap';
      rebuildHair3D();
    },
    markHatDirty() {
      rebuildAccessories3D();
    },
    setNeckAccessory(id, colorHex) {
      if (id !== undefined && NECK_ACCESSORY_CATALOG[id]) neckAccId = id;
      if (colorHex) neckAccColor = colorHex;
      rebuildAccessories3D();
    },
    setBackAccessory(id, mainHex, accentHex) {
      const prevPush = Boolean(BACK_ACCESSORY_CATALOG[backAccId]?.pushesLongHair);
      if (id !== undefined && BACK_ACCESSORY_CATALOG[id]) backAccId = id;
      if (mainHex) backAccColor = mainHex;
      if (accentHex) backAccAccent = accentHex;
      const nextPush = Boolean(BACK_ACCESSORY_CATALOG[backAccId]?.pushesLongHair);
      if (hairAnchorMode === 'long_back' && prevPush !== nextPush) rebuildHair3D();
      else rebuildAccessories3D();
    },
    applyGarmentDesignCode(code) {
      const dec = decodeGarmentDesignCode(code);
      if (!dec) return false;
      garmentDiyEnabled = true;
      garmentBaseType = dec.baseType;
      garmentIsTopsIn = Boolean(dec.isTopsIn);
      currentShoeIsBoot = Boolean(dec.shoeIsBoot);
      putRgbaOntoCanvas(clothFront.canvas, dec.frontRgba);
      putRgbaOntoCanvas(clothBack.canvas, dec.backRgba);
      rebuildGarment3D();
      return dec;
    },
    applyHairDesignCode(code) {
      const dec = decodeHairDesignCode(code);
      if (!dec) return false;
      hairDiyEnabled = true;
      hairBackUserPainted = true;
      hairBackStyle = BASE_BACK_HAIR_STYLES[dec.backStyle] ? dec.backStyle : 'none';
      hairAnchorMode = BASE_BACK_HAIR_STYLES[hairBackStyle]?.anchorMode || 'none';
      scalpColor = dec.scalpColor || '#26242a';
      scalpColor2 = dec.scalpColor2 || scalpColor;
      putRgbaOntoCanvas(hairFront.canvas, dec.frontRgba);
      putRgbaOntoCanvas(hairBack.canvas, dec.backRgba);
      rebuildHair3D();
      return dec;
    },
    applyHatDesignCode(code) {
      const dec = decodeHatDesignCode(code);
      if (!dec) return false;
      headwearId = HAT_CATALOG[dec.headwearId] ? dec.headwearId : 'cap';
      putRgbaOntoCanvas(hatCanvas.canvas, dec.hatRgba);
      rebuildHair3D();
      return dec;
    },
    importMinecraftSkin(imgSource, opts = {}) {
      const res = decodeMinecraftSkinToSheets(imgSource, opts);
      if (!res || !res.ok) return res || { ok: false, error: '无法解析皮肤像素数据' };
      garmentDiyEnabled = true;
      garmentBaseType = res.baseType;
      garmentIsTopsIn = Boolean(res.isTopsIn);
      currentShoeIsBoot = Boolean(res.isBoot);
      clothFront.ctx.clearRect(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H);
      clothFront.ctx.drawImage(res.clothFront, 0, 0);
      clothBack.ctx.clearRect(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H);
      clothBack.ctx.drawImage(res.clothBack, 0, 0);
      rebuildGarment3D();

      if (res.importedHair && res.hairFront && res.hairBack) {
        hairDiyEnabled = true;
        hairBackUserPainted = true;
        hairBackStyle = BASE_BACK_HAIR_STYLES[res.hairBackStyle] ? res.hairBackStyle : 'none';
        hairAnchorMode = BASE_BACK_HAIR_STYLES[hairBackStyle]?.anchorMode || 'none';
        scalpColor = res.scalpColor || scalpColor;
        scalpColor2 = res.scalpColor2 || scalpColor;
        hairFront.ctx.clearRect(0, 0, HAIR_FRONT_W, HAIR_FRONT_H);
        hairFront.ctx.drawImage(res.hairFront, 0, 0);
        hairBack.ctx.clearRect(0, 0, HAIR_BACK_W, HAIR_BACK_H);
        hairBack.ctx.drawImage(res.hairBack, 0, 0);
        rebuildHair3D();
      }
      return {
        ok: true,
        format: res.format,
        model: res.model,
        baseType: res.baseType,
        wantSkirt: res.wantSkirt,
        wantShortSleeve: res.wantShortSleeve,
        isBoot: res.isBoot,
        importedHair: Boolean(res.importedHair),
        hairBackStyle: res.hairBackStyle,
        scalpColor: res.scalpColor,
      };
    },
    getSkinHex,
    getState: () => ({
      hairDiyEnabled, hairBackStyle, hairAnchorMode, scalpColor, scalpColor2,
      garmentDiyEnabled, garmentBaseType, garmentIsTopsIn, currentShoeIsBoot,
      headwearId, neckAccId, neckAccColor, backAccId, backAccColor, backAccAccent,
    }),
    dispose() {
      human.userData._hairDiyActive = false;
      clearHost(scalpHost); clearHost(frontHost);
      clearHost(backHostPigL); clearHost(backHostPigR); clearHost(backHostPony); clearHost(backHostLong);
      voxelMat.dispose();
    },
  };
}

// =========================================================================
// 6. 无损像素设计分享码协议（BGD1_ 服装 / BHD1_ 发型 / BHT1_ 帽子）
//    同时兼容 ~1.50 cm/px 新画布（37×74 / 37×37+27×34 / 27×14）与旧版低密分享码自动分区升级！
// =========================================================================
function bytesToBase64Url(u8) {
  let bin = '';
  for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const clean = String(str || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
  const bin = atob(clean + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function encodeRgbaStream(rgba, w, h, quantStep = 1) {
  const n = w * h;
  const palMap = new Map();
  const palette = [];
  const indices = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const a = rgba[i + 3];
    if (a < 24) { indices[p] = 0; continue; }
    const qa = a >= 232 ? 255 : Math.max(32, Math.min(224, Math.round(a / 16) * 16));
    const q = (v) => (quantStep <= 1 ? v : Math.min(255, Math.round(v / quantStep) * quantStep));
    const r = q(rgba[i]), g = q(rgba[i + 1]), b = q(rgba[i + 2]);
    const key = ((r << 24) | (g << 16) | (b << 8) | qa) >>> 0;
    let idx = palMap.get(key);
    if (idx === undefined) {
      if (palette.length >= 254 * 4) return null;
      palette.push(r, g, b, qa);
      idx = palette.length / 4;
      palMap.set(key, idx);
    }
    indices[p] = idx;
  }
  const rle = [];
  let p = 0;
  while (p < n) {
    const val = indices[p];
    let run = 1;
    while (p + run < n && indices[p + run] === val && run < 255) run++;
    rle.push(run, val);
    p += run;
  }
  const pCount = palette.length / 4;
  const out = new Uint8Array(1 + palette.length + rle.length);
  out[0] = pCount;
  out.set(palette, 1);
  out.set(rle, 1 + palette.length);
  return out;
}

function encodeCanvasToCompactBytes(canvas, maxBytes = 2400) {
  const w = canvas.width, h = canvas.height;
  const rgba = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let best = null;
  for (const step of [1, 4, 8, 16, 24, 32, 48]) {
    const res = encodeRgbaStream(rgba, w, h, step);
    if (res) {
      best = res;
      if (res.length <= maxBytes) return res;
    }
  }
  return best || new Uint8Array([0]);
}

function decodeCompactBytesToRgba(bytes, offset, w, h) {
  if (offset >= bytes.length) return null;
  const pCount = bytes[offset++];
  const palStart = offset;
  offset += pCount * 4;
  if (offset > bytes.length) return null;
  const n = w * h;
  const rgba = new Uint8ClampedArray(n * 4);
  let p = 0;
  while (p < n && offset + 1 < bytes.length) {
    const run = bytes[offset++];
    const idx = bytes[offset++];
    for (let k = 0; k < run && p < n; k++, p++) {
      if (idx > 0 && idx <= pCount) {
        const pi = palStart + (idx - 1) * 4;
        const oi = p * 4;
        rgba[oi] = bytes[pi];
        rgba[oi + 1] = bytes[pi + 1];
        rgba[oi + 2] = bytes[pi + 2];
        rgba[oi + 3] = bytes[pi + 3];
      }
    }
  }
  return { rgba, nextOffset: offset };
}

function putRgbaOntoCanvas(canvas, rgba) {
  if (!canvas || !rgba) return;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  img.data.set(rgba.subarray(0, img.data.length));
  ctx.putImageData(img, 0, 0);
}

function remapLegacyGarmentRgba(rgba, sw, sh, baseType) {
  if (sw === CLOTH_SHEET_W && sh === CLOTH_SHEET_H) return rgba;
  const src = makeOffCanvas(sw, sh);
  putRgbaOntoCanvas(src.canvas, rgba);
  const dst = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
  const wantShort = baseType === 'tshirt_skirt' || baseType === 'tshirt_pants';
  const sSlH = wantShort ? 8 : 14;
  const dSlH = wantShort ? 12 : 29;
  dst.ctx.drawImage(src.canvas, 0, 0, 6, sSlH, 0, 0, 7, dSlH);
  dst.ctx.drawImage(src.canvas, 22, 0, 6, sSlH, 30, 0, 7, dSlH);
  dst.ctx.drawImage(src.canvas, 6, 0, 16, 20, 7, 0, 23, 29);
  dst.ctx.drawImage(src.canvas, 6, 20, 16, 12, 7, 29, 23, 16);
  dst.ctx.drawImage(src.canvas, 8, 32, 12, 16, 11, 45, 15, 20);
  dst.ctx.drawImage(src.canvas, 8, 48, 12, 8, 11, 65, 15, 9);
  return dst.ctx.getImageData(0, 0, CLOTH_SHEET_W, CLOTH_SHEET_H).data;
}

function remapLegacyHairFrontRgba(rgba, sw, sh) {
  if (sw === HAIR_FRONT_W && sh === HAIR_FRONT_H) return rgba;
  const src = makeOffCanvas(sw, sh);
  putRgbaOntoCanvas(src.canvas, rgba);
  const dst = makeOffCanvas(HAIR_FRONT_W, HAIR_FRONT_H);
  dst.ctx.drawImage(src.canvas, 0, 0, 24, 8, 0, 0, 37, 10);
  dst.ctx.drawImage(src.canvas, 0, 8, 4, 16, 0, 10, 5, 27);
  dst.ctx.drawImage(src.canvas, 4, 8, 16, 16, 5, 10, 27, 27);
  dst.ctx.drawImage(src.canvas, 20, 8, 4, 16, 32, 10, 5, 27);
  return dst.ctx.getImageData(0, 0, HAIR_FRONT_W, HAIR_FRONT_H).data;
}

function remapSimpleRgba(rgba, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return rgba;
  const src = makeOffCanvas(sw, sh);
  putRgbaOntoCanvas(src.canvas, rgba);
  const dst = makeOffCanvas(dw, dh);
  dst.ctx.drawImage(src.canvas, 0, 0, sw, sh, 0, 0, dw, dh);
  return dst.ctx.getImageData(0, 0, dw, dh).data;
}

function packHeaderAndStreams(metaObj, streams) {
  const metaBytes = new TextEncoder().encode(JSON.stringify(metaObj));
  let total = 2 + metaBytes.length;
  for (const st of streams) total += 2 + st.length;
  const buf = new Uint8Array(total);
  let o = 0;
  buf[o++] = (metaBytes.length >> 8) & 0xff;
  buf[o++] = metaBytes.length & 0xff;
  buf.set(metaBytes, o); o += metaBytes.length;
  for (const st of streams) {
    buf[o++] = (st.length >> 8) & 0xff;
    buf[o++] = st.length & 0xff;
    buf.set(st, o); o += st.length;
  }
  return bytesToBase64Url(buf);
}

function unpackHeaderAndStreams(payload) {
  const buf = base64UrlToBytes(payload);
  if (buf.length < 4) return null;
  let o = 0;
  const mLen = (buf[o] << 8) | buf[o + 1]; o += 2;
  if (o + mLen > buf.length) return null;
  const meta = JSON.parse(new TextDecoder().decode(buf.subarray(o, o + mLen)));
  o += mLen;
  const streams = [];
  while (o + 2 <= buf.length) {
    const sLen = (buf[o] << 8) | buf[o + 1]; o += 2;
    if (o + sLen > buf.length) break;
    streams.push(buf.subarray(o, o + sLen));
    o += sLen;
  }
  return { meta, streams };
}

function cleanDesignName(name, fallback) {
  const s = String(name || '').replace(/[\r\n\t<>]/g, '').trim().slice(0, 14);
  return s || fallback;
}

export function encodeGarmentDesignCode(diyCtrl, name = '自制服装') {
  const st = diyCtrl.getState();
  const s1 = encodeCanvasToCompactBytes(diyCtrl.canvases.clothFront, 2600);
  const s2 = encodeCanvasToCompactBytes(diyCtrl.canvases.clothBack, 2600);
  const meta = {
    n: cleanDesignName(name, '自制服装'),
    b: st.garmentBaseType || 'tshirt_skirt',
    t: st.garmentIsTopsIn ? 1 : 0,
    s: st.currentShoeIsBoot ? 1 : 0,
    w: CLOTH_SHEET_W,
    h: CLOTH_SHEET_H,
  };
  return 'BGD1_' + packHeaderAndStreams(meta, [s1, s2]);
}

export function decodeGarmentDesignCode(rawCode) {
  const s = String(rawCode || '').trim();
  if (!s.startsWith('BGD1_')) return null;
  try {
    const u = unpackHeaderAndStreams(s.slice(5));
    if (!u || u.streams.length < 2) return null;
    const sw = (u.meta?.w === CLOTH_SHEET_W && u.meta?.h === CLOTH_SHEET_H) ? CLOTH_SHEET_W : 28;
    const sh = (u.meta?.w === CLOTH_SHEET_W && u.meta?.h === CLOTH_SHEET_H) ? CLOTH_SHEET_H : 56;
    const f = decodeCompactBytesToRgba(u.streams[0], 0, sw, sh);
    const b = decodeCompactBytesToRgba(u.streams[1], 0, sw, sh);
    if (!f || !b) return null;
    const validBases = new Set(['tshirt_skirt', 'long_skirt', 'tshirt_pants', 'long_pants']);
    const baseType = validBases.has(u.meta?.b) ? u.meta.b : 'tshirt_skirt';
    return {
      kind: 'garment',
      code: s,
      name: cleanDesignName(u.meta?.n, '分享码服装'),
      baseType,
      isTopsIn: Boolean(u.meta?.t),
      shoeIsBoot: Boolean(u.meta?.s),
      frontRgba: remapLegacyGarmentRgba(f.rgba, sw, sh, baseType),
      backRgba: remapLegacyGarmentRgba(b.rgba, sw, sh, baseType),
    };
  } catch { return null; }
}

export function encodeHairDesignCode(diyCtrl, name = '自制发型') {
  const st = diyCtrl.getState();
  const s1 = encodeCanvasToCompactBytes(diyCtrl.canvases.hairFront, 2600);
  const s2 = encodeCanvasToCompactBytes(diyCtrl.canvases.hairBack, 2600);
  const meta = {
    n: cleanDesignName(name, '自制发型'),
    bs: st.hairBackStyle || 'none',
    c1: st.scalpColor || '#26242a',
    c2: st.scalpColor2 || st.scalpColor || '#26242a',
    fw: HAIR_FRONT_W,
    fh: HAIR_FRONT_H,
    bw: HAIR_BACK_W,
    bh: HAIR_BACK_H,
  };
  return 'BHD1_' + packHeaderAndStreams(meta, [s1, s2]);
}

export function decodeHairDesignCode(rawCode) {
  const s = String(rawCode || '').trim();
  if (!s.startsWith('BHD1_')) return null;
  try {
    const u = unpackHeaderAndStreams(s.slice(5));
    if (!u || u.streams.length < 2) return null;
    const isV2 = u.meta?.fw === HAIR_FRONT_W && u.meta?.fh === HAIR_FRONT_H;
    const fw = isV2 ? HAIR_FRONT_W : 24;
    const fh = isV2 ? HAIR_FRONT_H : 24;
    const bw = (u.meta?.bw === HAIR_BACK_W && u.meta?.bh === HAIR_BACK_H) ? HAIR_BACK_W : 16;
    const bh = (u.meta?.bw === HAIR_BACK_W && u.meta?.bh === HAIR_BACK_H) ? HAIR_BACK_H : 22;
    const f = decodeCompactBytesToRgba(u.streams[0], 0, fw, fh);
    const b = decodeCompactBytesToRgba(u.streams[1], 0, bw, bh);
    if (!f || !b) return null;
    const hexOk = (v, fb) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : fb);
    return {
      kind: 'hair',
      code: s,
      name: cleanDesignName(u.meta?.n, '分享码发型'),
      backStyle: BASE_BACK_HAIR_STYLES[u.meta?.bs] ? u.meta.bs : 'none',
      scalpColor: hexOk(u.meta?.c1, '#26242a'),
      scalpColor2: hexOk(u.meta?.c2, '#26242a'),
      frontRgba: remapLegacyHairFrontRgba(f.rgba, fw, fh),
      backRgba: remapSimpleRgba(b.rgba, bw, bh, HAIR_BACK_W, HAIR_BACK_H),
    };
  } catch { return null; }
}

export function encodeHatDesignCode(diyCtrl, name = '自制帽子') {
  const st = diyCtrl.getState();
  const s1 = encodeCanvasToCompactBytes(diyCtrl.canvases.hatCanvas, 2000);
  const meta = {
    n: cleanDesignName(name, '自制帽子'),
    h: (st.headwearId && st.headwearId !== 'none' && HAT_CATALOG[st.headwearId]) ? st.headwearId : 'cap',
    w: HAT_CANVAS_W,
    hh: HAT_CANVAS_H,
  };
  return 'BHT1_' + packHeaderAndStreams(meta, [s1]);
}

export function decodeHatDesignCode(rawCode) {
  const s = String(rawCode || '').trim();
  if (!s.startsWith('BHT1_')) return null;
  try {
    const u = unpackHeaderAndStreams(s.slice(5));
    if (!u || u.streams.length < 1) return null;
    const isV2 = u.meta?.w === HAT_CANVAS_W && u.meta?.hh === HAT_CANVAS_H;
    const hw = isV2 ? HAT_CANVAS_W : 16;
    const hh = isV2 ? HAT_CANVAS_H : 10;
    const h = decodeCompactBytesToRgba(u.streams[0], 0, hw, hh);
    if (!h) return null;
    let outRgba = h.rgba;
    if (!isV2) {
      const src = makeOffCanvas(16, 10);
      putRgbaOntoCanvas(src.canvas, h.rgba);
      const dst = makeOffCanvas(HAT_CANVAS_W, HAT_CANVAS_H);
      dst.ctx.drawImage(src.canvas, 0, 0, 16, 7, 0, 0, 27, 10);
      dst.ctx.drawImage(src.canvas, 0, 7, 16, 3, 0, 10, 27, 4);
      outRgba = dst.ctx.getImageData(0, 0, HAT_CANVAS_W, HAT_CANVAS_H).data;
    }
    return {
      kind: 'hat',
      code: s,
      name: cleanDesignName(u.meta?.n, '分享码帽子'),
      headwearId: (u.meta?.h && HAT_CATALOG[u.meta.h] && u.meta.h !== 'none') ? u.meta.h : 'cap',
      hatRgba: outRgba,
    };
  } catch { return null; }
}

export function decodeAnyDesignCode(rawCode) {
  const s = String(rawCode || '').trim();
  if (s.startsWith('BGD1_')) return decodeGarmentDesignCode(s);
  if (s.startsWith('BHD1_')) return decodeHairDesignCode(s);
  if (s.startsWith('BHT1_')) return decodeHatDesignCode(s);
  if (s.startsWith('BFD2_') || s.startsWith('BFD1_')) {
    try {
      const dec = decodeFaceDNA(s);
      if (!dec) return null;
      const body = dec._body ? normalizeBodyDNA(dec._body) : null;
      delete dec._body;
      return { kind: 'face', code: s, name: '分享码五官', faceDNA: normalizeFaceDNA(dec), bodyDNA: body };
    } catch { return null; }
  }
  return null;
}

// =========================================================================
// 7. 游戏内「编辑形象」固定配色基础库（~1.50 cm/px 原生精绘 · 不可删除/不可改色）与统一驱动器
// =========================================================================
export const BASE_WARDROBE_GARMENTS = [
  { id: 'base:diy_varsity',         presetId: 'diy_varsity',         name: '学院棒球服',     isBase: true },
  { id: 'base:diy_sailor',          presetId: 'diy_sailor',          name: '学院水手服',     isBase: true },
  { id: 'base:diy_campus_hoodie',   presetId: 'diy_campus_hoodie',   name: '灰蓝卫衣牛仔',   isBase: true },
  { id: 'base:diy_cardigan',        presetId: 'diy_cardigan',        name: '酒红翻领开衫',   isBase: true },
  { id: 'base:diy_cable_sweater',   presetId: 'diy_cable_sweater',   name: '绞花针织毛衣',   isBase: true },
  { id: 'base:diy_white_shirt',     presetId: 'diy_white_shirt',     name: '白衬衫深灰裤',   isBase: true },
  { id: 'base:diy_suit',            presetId: 'diy_suit',            name: '经典小西装',     isBase: true },
  { id: 'base:diy_plaid_shirt',     presetId: 'diy_plaid_shirt',     name: '学院格纹衬衫',   isBase: true },
  { id: 'base:diy_denim_jacket',    presetId: 'diy_denim_jacket',    name: '复古牛仔外套',   isBase: true },
  { id: 'base:diy_cargo_jacket',    presetId: 'diy_cargo_jacket',    name: '橄榄工装夹克',   isBase: true },
  { id: 'base:diy_windbreaker',     presetId: 'diy_windbreaker',     name: '拼色冲锋衣',     isBase: true },
  { id: 'base:diy_aero_suit',       presetId: 'diy_aero_suit',       name: '蓝天飞行服',     isBase: true },
  { id: 'base:diy_strawberry_knit', presetId: 'diy_strawberry_knit', name: '草莓针织开衫',   isBase: true },
  { id: 'base:diy_sunset_knit',     presetId: 'diy_sunset_knit',     name: '晴空渐变裙',     isBase: true },
  { id: 'base:blank_canvas',        presetId: 'blank_canvas',        name: '纯白基础装',     isBase: true },
];

export const BASE_WARDROBE_HAIRS = [
  { id: 'base:short_natural_black', presetId: 'short_natural_black', name: '自然黑短发',   isBase: true },
  { id: 'base:bob_chestnut',        presetId: 'bob_chestnut',        name: '栗棕齐肩波波', isBase: true },
  { id: 'base:sidepart_dark_brown', presetId: 'sidepart_dark_brown', name: '深棕偏分短发', isBase: true },
  { id: 'base:low_pony_black',      presetId: 'low_pony_black',      name: '自然黑低马尾', isBase: true },
  { id: 'base:hime_straight',       presetId: 'hime_straight',       name: '丝滑黑长直',   isBase: true },
  { id: 'base:princess_halfup',     presetId: 'princess_halfup',     name: '半扎蝴蝶结发', isBase: true },
  { id: 'base:twin_buns_peach',     presetId: 'twin_buns_peach',     name: '蜜桃双丸子',   isBase: true },
  { id: 'base:high_pony_star',      presetId: 'high_pony_star',      name: '星卡高马尾',   isBase: true },
  { id: 'base:hime_cat_ears',       presetId: 'hime_cat_ears',       name: '猫耳波浪双卷', isBase: true },
  { id: 'base:curly_ribbon_twin',   presetId: 'curly_ribbon_twin',   name: '钻头卷双马尾', isBase: true },
  { id: 'base:wolf_streak',         presetId: 'wolf_streak',         name: '蓝紫挑染狼尾', isBase: true },
  { id: 'base:mermaid_wave',        presetId: 'mermaid_wave',        name: '人鱼水波浪',   isBase: true },
];

export const BASE_WARDROBE_HATS = [
  { id: 'none',              headwearId: 'none',         hatPreset: '',                name: '不戴帽子',     isBase: true },
  { id: 'base:cap',          headwearId: 'cap',          hatPreset: 'buaa_cap',        name: '经典鸭舌帽',   isBase: true },
  { id: 'base:bucket',       headwearId: 'bucket',       hatPreset: 'pastel_bucket',   name: '晴空渔夫帽',   isBase: true },
  { id: 'base:beanie',       headwearId: 'beanie',       hatPreset: 'berry_beanie',    name: '草莓毛线帽',   isBase: true },
  { id: 'base:beret',        headwearId: 'beret',        hatPreset: 'plaid_beret',     name: '焦糖格纹贝雷', isBase: true },
  { id: 'base:grad_cap',     headwearId: 'grad_cap',     hatPreset: 'buaa_cap',        name: '毕业学士帽',   isBase: true },
  { id: 'base:headphone',    headwearId: 'headphone',    hatPreset: 'cyber_headphone', name: '霓虹耳机',     isBase: true },
  { id: 'base:aero_goggles', headwearId: 'aero_goggles', hatPreset: 'cyber_headphone', name: '复古护目镜',   isBase: true },
  { id: 'base:tomato_crown', headwearId: 'tomato_crown', hatPreset: 'berry_beanie',    name: '萌趣番茄箍',   isBase: true },
];

export const BASE_WARDROBE_NECKS = [
  { id: 'none',           neckId: 'none',           color: '',        name: '不戴颈饰',   isBase: true },
  { id: 'scarf',          neckId: 'scarf',          color: '#d84e68', name: '红针织围巾', isBase: true },
  { id: 'bow_tie',        neckId: 'bow_tie',        color: '#c42e3e', name: '学院领结',   isBase: true },
  { id: 'campus_lanyard', neckId: 'campus_lanyard', color: '#2c68c4', name: '校园卡挂绳', isBase: true },
];

export const BASE_WARDROBE_BACKS = [
  { id: 'none',        backId: 'none',        color: '',        accent: '',        name: '不戴背饰',   isBase: true },
  { id: 'backpack',    backId: 'backpack',    color: '#2e589c', accent: '#f2c84b', name: '校园双肩包', isBase: true },
  { id: 'messenger',   backId: 'messenger',   color: '#c89e6e', accent: '#8a5a32', name: '复古斜挎包', isBase: true },
  { id: 'drawstring',  backId: 'drawstring',  color: '#3668b4', accent: '#f4f6fa', name: '轻便抽绳包', isBase: true },
  { id: 'study_wings', backId: 'study_wings', color: '#fff8e8', accent: '#f2c44c', name: '金白卷卷翼', isBase: true },
  { id: 'jetpack',     backId: 'jetpack',     color: '#3a4a68', accent: '#54d8f6', name: '未来喷气包', isBase: true },
];

export function createDefaultDiyAvatarState() {
  return {
    v: 1,
    garmentId: 'base:diy_varsity',
    hairId: 'base:short_natural_black',
    hatId: 'none',
    neckId: 'none',
    backId: 'none',
    faceDNA: normalizeFaceDNA(FACE_DNA_PRESETS.default_cute.dna),
    bodyDNA: createDefaultBodyDNA(),
    customGarments: [],
    customHairs: [],
    customHats: [],
  };
}

export function normalizeDiyAvatarState(raw) {
  const def = createDefaultDiyAvatarState();
  if (!raw || typeof raw !== 'object') return def;
  const cleanCustomList = (arr, prefix) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    const seen = new Set();
    for (const it of arr) {
      if (!it || typeof it !== 'object') continue;
      const code = String(it.code || '').trim();
      if (!code.startsWith(prefix) || code.length > 8192) continue;
      const id = String(it.id || '').trim().slice(0, 40) || `c_${out.length + 1}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const shareCode = String(it.shareCode || '').trim().toUpperCase().slice(0, 16);
      out.push(shareCode
        ? { id, shareCode, name: cleanDesignName(it.name, '分享码设计'), code }
        : { id, name: cleanDesignName(it.name, '分享码设计'), code });
      if (out.length >= 24) break;
    }
    return out;
  };
  const customGarments = cleanCustomList(raw.customGarments, 'BGD1_');
  const customHairs = cleanCustomList(raw.customHairs, 'BHD1_');
  const customHats = cleanCustomList(raw.customHats, 'BHT1_');
  const hasG = (id) => BASE_WARDROBE_GARMENTS.some((x) => x.id === id) || customGarments.some((x) => x.id === id);
  const hasH = (id) => BASE_WARDROBE_HAIRS.some((x) => x.id === id) || customHairs.some((x) => x.id === id);
  const hasHat = (id) => BASE_WARDROBE_HATS.some((x) => x.id === id) || customHats.some((x) => x.id === id);
  const hasNeck = (id) => BASE_WARDROBE_NECKS.some((x) => x.id === id);
  const hasBack = (id) => BASE_WARDROBE_BACKS.some((x) => x.id === id);

  return {
    v: 1,
    garmentId: hasG(raw.garmentId) ? raw.garmentId : def.garmentId,
    hairId: hasH(raw.hairId) ? raw.hairId : def.hairId,
    hatId: hasHat(raw.hatId) ? raw.hatId : 'none',
    neckId: hasNeck(raw.neckId) ? raw.neckId : 'none',
    backId: hasBack(raw.backId) ? raw.backId : 'none',
    faceDNA: normalizeFaceDNA(raw.faceDNA || def.faceDNA),
    bodyDNA: normalizeBodyDNA(raw.bodyDNA || def.bodyDNA),
    customGarments,
    customHairs,
    customHats,
  };
}

export function applyDiyAvatarToHuman(human, rawState) {
  if (!human || !human.userData?.limbs) return null;
  const st = normalizeDiyAvatarState(rawState);
  if (!human.userData._diyCtrl) {
    human.userData._diyCtrl = createPixelDIYController(human);
  }
  const ctrl = human.userData._diyCtrl;

  if (human.userData.exprCtrl?.setFaceDNA) {
    human.userData.exprCtrl.setFaceDNA(st.faceDNA);
  }

  const baseH = BASE_WARDROBE_HAIRS.find((x) => x.id === st.hairId);
  const custH = !baseH ? st.customHairs.find((x) => x.id === st.hairId) : null;
  if (custH && ctrl.applyHairDesignCode(custH.code)) {
    // applied
  } else {
    ctrl.applyHairPreset(baseH ? baseH.presetId : 'short_natural_black');
  }

  const baseG = BASE_WARDROBE_GARMENTS.find((x) => x.id === st.garmentId);
  const custG = !baseG ? st.customGarments.find((x) => x.id === st.garmentId) : null;
  if (custG && ctrl.applyGarmentDesignCode(custG.code)) {
    // applied
  } else {
    ctrl.applyGarmentPreset(baseG ? baseG.presetId : 'diy_varsity');
  }

  const baseHat = BASE_WARDROBE_HATS.find((x) => x.id === st.hatId);
  const custHat = !baseHat ? st.customHats.find((x) => x.id === st.hatId) : null;
  if (custHat && ctrl.applyHatDesignCode(custHat.code)) {
    // applied
  } else if (baseHat && baseHat.headwearId !== 'none') {
    if (baseHat.hatPreset) ctrl.applyHatPreset(baseHat.hatPreset);
    ctrl.setHeadwear(baseHat.headwearId);
  } else {
    ctrl.setHeadwear('none');
  }

  const neckSpec = BASE_WARDROBE_NECKS.find((x) => x.id === st.neckId) || BASE_WARDROBE_NECKS[0];
  ctrl.setNeckAccessory(neckSpec.neckId, neckSpec.color || undefined);
  const backSpec = BASE_WARDROBE_BACKS.find((x) => x.id === st.backId) || BASE_WARDROBE_BACKS[0];
  ctrl.setBackAccessory(backSpec.backId, backSpec.color || undefined, backSpec.accent || undefined);

  applyBodyDNA(human, st.bodyDNA);
  return st;
}

const _thumbCache = new Map();
/** 为衣橱卡片生成清晰的 ~1.50 cm/px 像素缩略图 DataURL（支持基础预设与分享码作品） */
export function renderDesignThumbDataUrl(kind, spec) {
  const cacheKey = `v2:${kind}:${spec?.id || ''}:${spec?.code ? spec.code.slice(0, 32) : spec?.presetId || spec?.hatPreset || ''}`;
  if (_thumbCache.has(cacheKey)) return _thumbCache.get(cacheKey);

  const out = document.createElement('canvas');
  out.width = 64; out.height = 64;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;

  if (kind === 'garment') {
    const sheet = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
    let baseType = 'long_pants';
    if (spec?.code) {
      const dec = decodeGarmentDesignCode(spec.code);
      if (dec) { putRgbaOntoCanvas(sheet.canvas, dec.frontRgba); baseType = dec.baseType; }
    } else {
      const p = GARMENT_DIY_PRESETS[spec?.presetId || 'diy_varsity'];
      if (p) {
        baseType = p.baseType;
        const tf = makeOffCanvas(23, 29), tb = makeOffCanvas(23, 29), ts = makeOffCanvas(7, 29), tbot = makeOffCanvas(23, 16), tsh = makeOffCanvas(SHOE_STRIP_W, SHOE_STRIP_H);
        p.paint(tf.ctx, tb.ctx, ts.ctx, tbot.ctx);
        const slH = (baseType === 'tshirt_skirt' || baseType === 'tshirt_pants') ? 12 : 29;
        sheet.ctx.drawImage(ts.canvas, 0, 0, 7, slH, 0, 0, 7, slH);
        sheet.ctx.drawImage(tf.canvas, 0, 0, 23, 29, 7, 0, 23, 29);
        sheet.ctx.drawImage(ts.canvas, 0, 0, 7, slH, 30, 0, 7, slH);
        sheet.ctx.drawImage(tbot.canvas, 0, 0, 23, 16, 7, 29, 23, 16);
        const sp = SHOE_DIY_PRESETS[p.shoePreset || 'white_blank'];
        if (sp) { sp.paint(tsh.ctx); sheet.ctx.drawImage(tsh.canvas, 0, 0, SHOE_STRIP_W, SHOE_STRIP_H, 11, 45, SHOE_STRIP_W, SHOE_STRIP_H); }
      }
    }
    if (baseType === 'tshirt_skirt' || baseType === 'long_skirt') {
      g.fillStyle = '#f2caa6';
      g.fillRect(24, 38, 16, 20);
    } else {
      g.fillStyle = '#3b424d';
      g.fillRect(24, 38, 16, 16);
    }
    g.drawImage(sheet.canvas, 17, 2, 30, 60);
  } else if (kind === 'hair') {
    const hf = makeOffCanvas(HAIR_FRONT_W, HAIR_FRONT_H);
    const hb = makeOffCanvas(HAIR_BACK_W, HAIR_BACK_H);
    let sc = '#26242a';
    if (spec?.code) {
      const dec = decodeHairDesignCode(spec.code);
      if (dec) { putRgbaOntoCanvas(hf.canvas, dec.frontRgba); putRgbaOntoCanvas(hb.canvas, dec.backRgba); sc = dec.scalpColor; }
    } else {
      const p = HAIR_DIY_PRESETS[spec?.presetId || 'short_natural_black'];
      if (p) { p.paint(hf.ctx, hb.ctx); sc = p.scalpColor; }
    }
    g.fillStyle = '#f5cfa8';
    g.fillRect(15, 22, 34, 34);
    g.fillStyle = sc;
    g.fillRect(14, 18, 36, 7);
    g.drawImage(hb.canvas, 15, 22, 34, 40);
    g.drawImage(hf.canvas, 9, 8, 46, 46);
  } else if (kind === 'hat') {
    const hc = makeOffCanvas(HAT_CANVAS_W, HAT_CANVAS_H);
    if (spec?.code) {
      const dec = decodeHatDesignCode(spec.code);
      if (dec) putRgbaOntoCanvas(hc.canvas, dec.hatRgba);
    } else if (spec?.hatPreset && HAT_DIY_PRESETS[spec.hatPreset]) {
      HAT_DIY_PRESETS[spec.hatPreset].paint(hc.ctx);
    }
    g.drawImage(hc.canvas, 5, 18, 54, 28);
  }

  const url = out.toDataURL('image/png');
  _thumbCache.set(cacheKey, url);
  return url;
}

// =========================================================================
// 7. 纯浏览器本地 MC（Minecraft 64×64 / 64×32 及高清 128×128+）皮肤解码与纸样映射
//    完全在客户端 Canvas 内存中完成：严拒非 MC 规格普通照片，零图片上传服务器！
// =========================================================================
export function validateMinecraftSkinDimensions(w, h) {
  const nw = Math.round(Number(w) || 0);
  const nh = Math.round(Number(h) || 0);
  const allowedBase = [64, 128, 256, 512];
  if (allowedBase.includes(nw) && nh === nw) {
    return { ok: true, format: `${nw}x${nh}`, isLegacy64x32: false, scale: nw / 64 };
  }
  if (allowedBase.includes(nw) && nh * 2 === nw) {
    return { ok: true, format: `${nw}x${nh}`, isLegacy64x32: true, scale: nw / 64 };
  }
  return {
    ok: false,
    error: `图片尺寸 ${nw}×${nh} 不是标准 MC 皮肤格式（仅支持 64×64、64×32 或 128×128 等规范皮肤文件，不支持普通照片）`,
  };
}

export function decodeMinecraftSkinToSheets(imgSource, opts = {}) {
  const rawW = Number(imgSource?.naturalWidth || imgSource?.width || 0);
  const rawH = Number(imgSource?.naturalHeight || imgSource?.height || 0);
  const dim = validateMinecraftSkinDimensions(rawW, rawH);
  if (!dim.ok) return dim;

  // 高清皮肤保留至多 2× (128×128) 以保清晰度且兼顾解码速度
  const workScale = Math.min(2, Math.max(1, dim.scale));
  const workW = 64 * workScale;
  const workH = (dim.isLegacy64x32 ? 32 : 64) * workScale;
  const srcCv = makeOffCanvas(workW, workH);
  srcCv.ctx.imageSmoothingEnabled = false;
  srcCv.ctx.drawImage(imgSource, 0, 0, rawW, rawH, 0, 0, workW, workH);
  const srcData = srcCv.ctx.getImageData(0, 0, workW, workH).data;

  const readPx = (x, y) => {
    const xi = Math.max(0, Math.min(workW - 1, Math.floor(x)));
    const yi = Math.max(0, Math.min(workH - 1, Math.floor(y)));
    const i = (yi * workW + xi) * 4;
    return [srcData[i], srcData[i + 1], srcData[i + 2], srcData[i + 3]];
  };

  // 检测是否误存为全不透明纯黑二层（少数无 Alpha 老图保护）
  const keepOverlayOpt = opts.keepOverlay !== false;
  let useOverlay = !dim.isLegacy64x32 && keepOverlayOpt;
  if (useOverlay) {
    const checkRects = [[40, 8, 8, 8], [20, 36, 8, 12], [44, 36, 4, 12], [4, 36, 4, 12]];
    let allSolidBlack = true;
    for (const [rx, ry, rw, rh] of checkRects) {
      for (let py = ry * workScale; py < (ry + rh) * workScale && allSolidBlack; py++) {
        for (let px = rx * workScale; px < (rx + rw) * workScale; px++) {
          const [r, g, b, a] = readPx(px, py);
          if (a < 250 || r > 2 || g > 2 || b > 2) { allSolidBlack = false; break; }
        }
      }
    }
    if (allSolidBlack) useOverlay = false;
  }

  // 自动识别 Alex 细臂 (armW=3) vs Steve 经典臂 (armW=4)
  let armW = 4;
  if (opts.model === 'alex') {
    armW = 3;
  } else if (opts.model === 'steve' || dim.isLegacy64x32) {
    armW = 4;
  } else {
    let emptyStripCount = 0;
    let totalStripCount = 0;
    for (let y = 20 * workScale; y < 32 * workScale; y++) {
      for (let x = 54 * workScale; x < 56 * workScale; x++) {
        totalStripCount++;
        if (readPx(x, y)[3] < 16) emptyStripCount++;
      }
    }
    if (totalStripCount > 0 && emptyStripCount / totalStripCount >= 0.85) armW = 3;
  }

  const sampleRect = (rect, u, v, flipX = false) => {
    if (!rect) return [0, 0, 0, 0];
    const uu = Math.max(0, Math.min(0.99999, flipX ? (1 - u) : u));
    const vv = Math.max(0, Math.min(0.99999, v));
    const sx = (rect[0] + uu * rect[2]) * workScale;
    const sy = (rect[1] + vv * rect[3]) * workScale;
    return readPx(sx, sy);
  };

  const compositeOver = (base, over) => {
    const oa = over[3] / 255;
    if (oa < 0.06) return base;
    if (oa >= 0.96 || base[3] < 16) return [over[0], over[1], over[2], over[3]];
    const ba = base[3] / 255;
    const outA = oa + ba * (1 - oa);
    return [
      Math.round((over[0] * oa + base[0] * ba * (1 - oa)) / outA),
      Math.round((over[1] * oa + base[1] * ba * (1 - oa)) / outA),
      Math.round((over[2] * oa + base[2] * ba * (1 - oa)) / outA),
      Math.round(outA * 255),
    ];
  };

  const samplePart = (baseRect, overRect, u, v, flipX = false, forceNoOverlay = false) => {
    const b = sampleRect(baseRect, u, v, flipX);
    if (forceNoOverlay || !useOverlay || !overRect) return b;
    const o = sampleRect(overRect, u, v, flipX);
    return compositeOver(b, o);
  };

  // 标准 MC 皮肤 UV 区块（64 基准坐标）
  const UV = {
    headFront: [8, 8, 8, 8],   headFrontOv: [40, 8, 8, 8],
    headBack:  [24, 8, 8, 8],  headBackOv:  [56, 8, 8, 8],
    headRight: [0, 8, 8, 8],   headRightOv: [32, 8, 8, 8],
    headLeft:  [16, 8, 8, 8],  headLeftOv:  [48, 8, 8, 8],
    headTop:   [8, 0, 8, 8],   headTopOv:   [40, 0, 8, 8],
    torsoFront: [20, 20, 8, 12], torsoFrontOv: [20, 36, 8, 12],
    torsoBack:  [32, 20, 8, 12], torsoBackOv:  [32, 36, 8, 12],
    rArmFront: [44, 20, armW, 12], rArmFrontOv: [44, 36, armW, 12],
    rArmBack:  [44 + armW + 4, 20, armW, 12], rArmBackOv: [44 + armW + 4, 36, armW, 12],
    lArmFront: dim.isLegacy64x32 ? [44, 20, armW, 12] : [36, 52, armW, 12],
    lArmFrontOv: dim.isLegacy64x32 ? null : [52, 52, armW, 12],
    lArmBack:  dim.isLegacy64x32 ? [44 + armW + 4, 20, armW, 12] : [36 + armW + 4, 52, armW, 12],
    lArmBackOv: dim.isLegacy64x32 ? null : [52 + armW + 4, 52, armW, 12],
    rLegFront: [4, 20, 4, 12],  rLegFrontOv: [4, 36, 4, 12],
    rLegBack:  [12, 20, 4, 12], rLegBackOv:  [12, 36, 4, 12],
    lLegFront: dim.isLegacy64x32 ? [4, 20, 4, 12] : [20, 52, 4, 12],
    lLegFrontOv: dim.isLegacy64x32 ? null : [4, 52, 4, 12],
    lLegBack:  dim.isLegacy64x32 ? [12, 20, 4, 12] : [28, 52, 4, 12],
    lLegBackOv: dim.isLegacy64x32 ? null : [12, 52, 4, 12],
  };

  const colorDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // 1) 从脸颊下缘 + 手腕采样主肤色（用于自动辨别短袖、裙装露腿与前发镂空）
  const skinSamples = [];
  for (const [cx, cy] of [[2, 6], [3, 6], [4, 6], [5, 6], [2, 7], [5, 7], [3, 5], [4, 5]]) {
    const p = sampleRect(UV.headFront, (cx + 0.5) / 8, (cy + 0.5) / 8);
    if (p[3] >= 120) skinSamples.push(p);
  }
  let skinRgb = [242, 202, 166];
  if (skinSamples.length) {
    const rs = skinSamples.map((p) => p[0]).sort((a, b) => a - b);
    const gs = skinSamples.map((p) => p[1]).sort((a, b) => a - b);
    const bs = skinSamples.map((p) => p[2]).sort((a, b) => a - b);
    const mid = Math.floor(skinSamples.length / 2);
    skinRgb = [rs[mid], gs[mid], bs[mid]];
  }
  const isSkinLike = (px, thresh = 34) => px[3] >= 120 && colorDist(px, skinRgb) <= thresh;

  // 2) 自动判定短袖 vs 长袖（检查前臂 rows 5..9 是否大面积露肤）
  let forearmSkin = 0, forearmTotal = 0;
  for (let row = 5; row <= 9; row++) {
    for (let col = 0; col < armW; col++) {
      const pR = samplePart(UV.rArmFront, UV.rArmFrontOv, (col + 0.5) / armW, (row + 0.5) / 12);
      const pL = samplePart(UV.lArmFront, UV.lArmFrontOv, (col + 0.5) / armW, (row + 0.5) / 12, dim.isLegacy64x32);
      forearmTotal += 2;
      if (isSkinLike(pR, 36)) forearmSkin++;
      if (isSkinLike(pL, 36)) forearmSkin++;
    }
  }
  const wantShortSleeve = forearmTotal > 0 && (forearmSkin / forearmTotal) >= 0.62;

  // 检查手腕 rows 10..11 是否裸手（长袖时截去裸手，防止涂到袖口上）
  let handSkin = 0, handTotal = 0;
  for (let row = 10; row <= 11; row++) {
    for (let col = 0; col < armW; col++) {
      const pR = samplePart(UV.rArmFront, UV.rArmFrontOv, (col + 0.5) / armW, (row + 0.5) / 12);
      handTotal++;
      if (isSkinLike(pR, 38)) handSkin++;
    }
  }
  const armEndRowLong = (handTotal > 0 && handSkin / handTotal >= 0.5) ? 10 : 12;

  // 3) 自动判定百褶裙 vs 直筒长裤（支持用户显式指定 style: 'pants' | 'skirt' | 'auto'）
  let legMidSkin = 0, legMidTotal = 0;
  for (let row = 4; row <= 8; row++) {
    for (let col = 0; col < 4; col++) {
      const pR = samplePart(UV.rLegFront, UV.rLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12);
      const pL = samplePart(UV.lLegFront, UV.lLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12, dim.isLegacy64x32);
      legMidTotal += 2;
      if (isSkinLike(pR, 36)) legMidSkin++;
      if (isSkinLike(pL, 36)) legMidSkin++;
    }
  }
  const autoSkirt = legMidTotal > 0 && (legMidSkin / legMidTotal) >= 0.42;
  const wantSkirt = opts.style === 'skirt' ? true : (opts.style === 'pants' ? false : autoSkirt);
  const baseType = wantShortSleeve
    ? (wantSkirt ? 'tshirt_skirt' : 'tshirt_pants')
    : (wantSkirt ? 'long_skirt' : 'long_pants');

  // 创建 37×74 正/背整身服装纸样画布
  const cf = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
  const cb = makeOffCanvas(CLOTH_SHEET_W, CLOTH_SHEET_H);
  const putPx = (ctx, x, y, rgba) => {
    if (!rgba || rgba[3] < 24) return;
    ctx.fillStyle = rgba[3] >= 248
      ? rgbToHex(rgba[0], rgba[1], rgba[2])
      : `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${(rgba[3] / 255).toFixed(3)})`;
    ctx.fillRect(x, y, 1, 1);
  };

  // A) 躯干正面 (7..29, 0..28) & 躯干背面 (7..29, 0..28)
  for (let y = 0; y < 29; y++) {
    const v = (y + 0.5) / 29;
    for (let x = 0; x < 23; x++) {
      const u = (x + 0.5) / 23;
      putPx(cf.ctx, 7 + x, y, samplePart(UV.torsoFront, UV.torsoFrontOv, u, v));
      putPx(cb.ctx, 7 + x, y, samplePart(UV.torsoBack, UV.torsoBackOv, u, v));
    }
  }

  // B) 左右衣袖（短袖 y=0..11 映射 MC rows 0..4；长袖 y=0..28 映射 MC rows 0..armEndRowLong）
  const slH = wantShortSleeve ? 12 : 29;
  const armVMax = (wantShortSleeve ? 5 : armEndRowLong) / 12;
  for (let y = 0; y < slH; y++) {
    const v = ((y + 0.5) / slH) * armVMax;
    for (let x = 0; x < 7; x++) {
      const u = (x + 0.5) / 7;
      putPx(cf.ctx, x, y, samplePart(UV.rArmFront, UV.rArmFrontOv, u, v));
      putPx(cf.ctx, 30 + x, y, samplePart(UV.lArmFront, UV.lArmFrontOv, u, v, dim.isLegacy64x32));
      putPx(cb.ctx, x, y, samplePart(UV.lArmBack, UV.lArmBackOv, u, v, dim.isLegacy64x32));
      putPx(cb.ctx, 30 + x, y, samplePart(UV.rArmBack, UV.rArmBackOv, u, v));
    }
  }

  // C) 下装裙裤 (x=7..29, y=29..44) + 腿袜靴筒 (x=11..25, y=45..64)
  let isBoot = false;
  if (wantSkirt) {
    // 自动探测裙摆在腿部占用的行数 (0..skirtEndRow-1)
    let skirtEndRow = 0;
    for (let row = 0; row <= 6; row++) {
      let rowSkin = 0;
      for (let col = 0; col < 4; col++) {
        if (isSkinLike(samplePart(UV.rLegFront, UV.rLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12), 36)) rowSkin++;
        if (isSkinLike(samplePart(UV.lLegFront, UV.lLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12, dim.isLegacy64x32), 36)) rowSkin++;
      }
      if (rowSkin <= 3) skirtEndRow = row + 1;
      else break;
    }
    const useTorsoHemAsSkirt = skirtEndRow === 0;
    const skRows = Math.max(3, Math.min(6, skirtEndRow || 4));
    for (let y = 0; y < 16; y++) {
      const vLocal = (y + 0.5) / 16;
      for (let x = 0; x < 23; x++) {
        if (useTorsoHemAsSkirt) {
          const u = (x + 0.5) / 23;
          const v = (9 + vLocal * 3) / 12;
          putPx(cf.ctx, 7 + x, 29 + y, samplePart(UV.torsoFront, UV.torsoFrontOv, u, v));
          putPx(cb.ctx, 7 + x, 29 + y, samplePart(UV.torsoBack, UV.torsoBackOv, u, v));
        } else {
          const v = (vLocal * skRows) / 12;
          const isLeftHalf = x < 12;
          const uHalf = isLeftHalf ? ((x + 0.5) / 12) : (((x - 11) + 0.5) / 12);
          const pf = isLeftHalf
            ? samplePart(UV.rLegFront, UV.rLegFrontOv, uHalf, v)
            : samplePart(UV.lLegFront, UV.lLegFrontOv, uHalf, v, dim.isLegacy64x32);
          const pb = isLeftHalf
            ? samplePart(UV.lLegBack, UV.lLegBackOv, uHalf, v, dim.isLegacy64x32)
            : samplePart(UV.rLegBack, UV.rLegBackOv, uHalf, v);
          putPx(cf.ctx, 7 + x, 29 + y, pf);
          putPx(cb.ctx, 7 + x, 29 + y, pb);
        }
      }
    }
    // 腿袜区 (x=11..25, y=45..64)：裸肤像素自动留透明，保留丝袜/长袜/短袜细节！
    const legStartRow = useTorsoHemAsSkirt ? 1 : skRows;
    const legSpan = Math.max(2, 10 - legStartRow);
    for (let y = 0; y < 20; y++) {
      const v = (legStartRow + ((y + 0.5) / 20) * legSpan) / 12;
      for (let x = 0; x < 15; x++) {
        const u = (x + 0.5) / 15;
        const p = samplePart(UV.rLegFront, UV.rLegFrontOv, u, v);
        if (!isSkinLike(p, 36)) {
          putPx(cf.ctx, 11 + x, 45 + y, p);
          putPx(cb.ctx, 11 + x, 45 + y, p);
        }
      }
    }
  } else {
    // 直筒长裤模式：bottom (x=7..17 右裤腿, x=18 中缝, x=19..29 左裤腿) 映射到 3D 整条裤腿
    for (let y = 0; y < 16; y++) {
      const v = ((y + 0.5) / 16) * (10 / 12);
      for (let x = 0; x < 23; x++) {
        if (x < 11) {
          const u = (x + 0.5) / 11;
          putPx(cf.ctx, 7 + x, 29 + y, samplePart(UV.rLegFront, UV.rLegFrontOv, u, v));
          putPx(cb.ctx, 7 + x, 29 + y, samplePart(UV.lLegBack, UV.lLegBackOv, u, v, dim.isLegacy64x32));
        } else if (x > 11) {
          const u = (x - 12 + 0.5) / 11;
          putPx(cf.ctx, 7 + x, 29 + y, samplePart(UV.lLegFront, UV.lLegFrontOv, u, v, dim.isLegacy64x32));
          putPx(cb.ctx, 7 + x, 29 + y, samplePart(UV.rLegBack, UV.rLegBackOv, u, v));
        } else {
          const pf = samplePart(UV.rLegFront, UV.rLegFrontOv, 0.92, v);
          const pb = samplePart(UV.lLegBack, UV.lLegBackOv, 0.92, v, dim.isLegacy64x32);
          putPx(cf.ctx, 18, 29 + y, [Math.round(pf[0] * 0.88), Math.round(pf[1] * 0.88), Math.round(pf[2] * 0.88), pf[3]]);
          putPx(cb.ctx, 18, 29 + y, [Math.round(pb[0] * 0.88), Math.round(pb[1] * 0.88), Math.round(pb[2] * 0.88), pb[3]]);
        }
      }
    }
    // 探测是否穿长靴（小腿下段 rows 7..9 与大腿裤色差异明显且非肤色）
    let thighR = 0, thighG = 0, thighB = 0, thighN = 0;
    for (let row = 1; row <= 4; row++) {
      for (let col = 0; col < 4; col++) {
        const p = samplePart(UV.rLegFront, UV.rLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12);
        if (p[3] >= 120) { thighR += p[0]; thighG += p[1]; thighB += p[2]; thighN++; }
      }
    }
    if (thighN > 0) {
      const thighAvg = [thighR / thighN, thighG / thighN, thighB / thighN];
      let bootDiff = 0, bootTotal = 0;
      for (let row = 7; row <= 9; row++) {
        for (let col = 0; col < 4; col++) {
          const p = samplePart(UV.rLegFront, UV.rLegFrontOv, (col + 0.5) / 4, (row + 0.5) / 12);
          bootTotal++;
          if (p[3] >= 120 && !isSkinLike(p, 36) && colorDist(p, thighAvg) >= 52) bootDiff++;
        }
      }
      if (bootTotal > 0 && bootDiff / bootTotal >= 0.72) {
        isBoot = true;
        for (let y = 8; y < 20; y++) {
          const v = (7 + ((y - 8 + 0.5) / 12) * 3) / 12;
          for (let x = 0; x < 15; x++) {
            const u = (x + 0.5) / 15;
            const p = samplePart(UV.rLegFront, UV.rLegFrontOv, u, v);
            putPx(cf.ctx, 11 + x, 45 + y, p);
            putPx(cb.ctx, 11 + x, 45 + y, p);
          }
        }
      }
    }
  }

  // D) 鞋靴 (x=11..25, y=65..73；前 7px 对齐鞋头，后 7px 对齐鞋跟，y=72..73 为鞋底)
  for (let y = 0; y < 7; y++) {
    const v = (10 + ((y + 0.5) / 7) * 2) / 12;
    for (let x = 0; x < 15; x++) {
      let p;
      if (x < 8) {
        p = samplePart(UV.rLegFront, UV.rLegFrontOv, (x + 0.5) / 8, v);
      } else {
        p = samplePart(UV.rLegBack, UV.rLegBackOv, (x - 8 + 0.5) / 7, v);
      }
      putPx(cf.ctx, 11 + x, 65 + y, p);
      putPx(cb.ctx, 11 + x, 65 + y, p);
    }
  }
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 15; x++) {
      const p = samplePart(UV.rLegFront, UV.rLegFrontOv, (x + 0.5) / 15, 11.5 / 12);
      const sole = [Math.round(p[0] * 0.76), Math.round(p[1] * 0.76), Math.round(p[2] * 0.76), Math.max(255, p[3])];
      putPx(cf.ctx, 11 + x, 72 + y, sole);
      putPx(cb.ctx, 11 + x, 72 + y, sole);
    }
  }

  // E) 可选：同时导入发型像素（保留 Campus Open Suite 原生动态像素五官，只提取额头刘海、两侧鬓角与发色/后发）
  const wantHair = Boolean(opts.importHair);
  let hfCv = null, hbCv = null;
  let scalpColor = '#2d2834';
  let scalpColor2 = '#201c28';
  let hairBackStyle = 'none';
  if (wantHair) {
    hfCv = makeOffCanvas(HAIR_FRONT_W, HAIR_FRONT_H);
    hbCv = makeOffCanvas(HAIR_BACK_W, HAIR_BACK_H);

    // 采样头顶主发色
    const topColors = [];
    for (let ry = 0; ry < 8; ry++) {
      for (let rx = 0; rx < 8; rx++) {
        const p = samplePart(UV.headTop, UV.headTopOv, (rx + 0.5) / 8, (ry + 0.5) / 8);
        if (p[3] >= 120 && !isSkinLike(p, 30)) topColors.push(p);
      }
    }
    if (topColors.length) {
      const rs = topColors.map((p) => p[0]).sort((a, b) => a - b);
      const gs = topColors.map((p) => p[1]).sort((a, b) => a - b);
      const bs = topColors.map((p) => p[2]).sort((a, b) => a - b);
      const mid = Math.floor(topColors.length / 2);
      scalpColor = rgbToHex(rs[mid], gs[mid], bs[mid]);
      scalpColor2 = mixHexSmooth(scalpColor, '#1f192d', 0.16);
    }
    const scalpRgb = parseHexToRgb(scalpColor);

    // 前额刘海 (x=5..31, y=10..36)：只绘制额头上段与双颊外侧鬓发，严守眼鼻口净空区！
    for (let fy = 0; fy < 27; fy++) {
      const v = (fy + 0.5) / 27;
      for (let fx = 0; fx < 27; fx++) {
        const u = (fx + 0.5) / 27;
        const inBangsZone = fy <= 11;
        const inSideFraming = fx <= 4 || fx >= 22;
        if (!inBangsZone && !inSideFraming) continue;
        const p = samplePart(UV.headFront, UV.headFrontOv, u, v);
        if (p[3] < 120 || isSkinLike(p, 36)) continue;
        if (fy > 11 && colorDist(p, scalpRgb) > 95) continue;
        putPx(hfCv.ctx, 5 + fx, 10 + fy, p);
      }
    }
    // 左右前鬓角 (x=0..4 & x=32..36, y=10..36)
    for (let fy = 0; fy < 27; fy++) {
      const v = (fy + 0.5) / 27;
      for (let s = 0; s < 5; s++) {
        const uR = 0.52 + ((s + 0.5) / 5) * 0.48;
        const pR = samplePart(UV.headRight, UV.headRightOv, uR, v);
        if (pR[3] >= 120 && !isSkinLike(pR, 36)) putPx(hfCv.ctx, s, 10 + fy, pR);

        const uL = ((s + 0.5) / 5) * 0.48;
        const pL = samplePart(UV.headLeft, UV.headLeftOv, uL, v);
        if (pL[3] >= 120 && !isSkinLike(pL, 36)) putPx(hfCv.ctx, 32 + s, 10 + fy, pL);
      }
    }

    // 探测是否为披肩长发（后背上 4 行躯干存在大片与发色接近的像素）
    let backHairHits = 0, backHairTotal = 0;
    for (let row = 0; row <= 3; row++) {
      for (let col = 1; col <= 6; col++) {
        const p = samplePart(UV.torsoBack, UV.torsoBackOv, (col + 0.5) / 8, (row + 0.5) / 12);
        backHairTotal++;
        if (p[3] >= 120 && colorDist(p, scalpRgb) <= 50) backHairHits++;
      }
    }
    const isLongBackHair = backHairTotal > 0 && (backHairHits / backHairTotal) >= 0.34;
    if (isLongBackHair) {
      hairBackStyle = 'long_straight';
      for (let y = 0; y < 20; y++) {
        const v = (y + 0.5) / 20;
        for (let x = 0; x < HAIR_BACK_W; x++) {
          const u = (x + 0.5) / HAIR_BACK_W;
          const p = samplePart(UV.headBack, UV.headBackOv, u, v);
          if (p[3] >= 120 && !isSkinLike(p, 34)) putPx(hbCv.ctx, x, y, p);
        }
      }
      for (let y = 20; y < HAIR_BACK_H; y++) {
        const v = ((y - 20 + 0.5) / (HAIR_BACK_H - 20)) * (6 / 12);
        for (let x = 0; x < HAIR_BACK_W; x++) {
          const u = (x + 0.5) / HAIR_BACK_W;
          const p = samplePart(UV.torsoBack, UV.torsoBackOv, u, v);
          if (p[3] >= 120 && colorDist(p, scalpRgb) <= 64) putPx(hbCv.ctx, x, y, p);
        }
      }
    }
  }

  return {
    ok: true,
    format: dim.format,
    model: armW === 3 ? 'alex' : 'steve',
    baseType,
    wantSkirt,
    wantShortSleeve,
    isTopsIn: false,
    isBoot,
    clothFront: cf.canvas,
    clothBack: cb.canvas,
    importedHair: wantHair,
    hairFront: hfCv ? hfCv.canvas : null,
    hairBack: hbCv ? hbCv.canvas : null,
    hairBackStyle,
    scalpColor,
    scalpColor2,
  };
}
