import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  FACE_CANVAS_W,
  FACE_CANVAS_H,
  FACE_DNA_PRESETS,
  createDefaultFaceParams,
  normalizeFaceDNA,
  renderParametricPixelFace,
} from './pixel-face-rig.js';

/**
 * 北航 3D 立方体小人 · 2× 高密精细像素皮肤图集系统 (128×128 NearestFilter)
 *
 * 参考高清像素方块人（16×16 脸部 / 16×20 躯干 / 8×16 腿鞋 / 6×14 手臂）精细颗粒标准：
 * - 保持现有 1.65m 校园比例、双节肘/膝骨骼、骑车/运动动画与平面水彩影 100% 不变；
 * - 单张 128×128 像素图集覆盖头/发/帽/躯干/衣摆/裙/臂/手/腿/袜/球鞋/书包全 6 面细节；
 * - 全部 14 套北航校园穿搭（hdCharId 0..13）各有专属精细衣领、拉链、纽扣、格纹、水手结、口袋、百褶裙与鞋带纹理；
 * - 完全兼容头发/上衣/下装 3 部位实时换色，LRU 缓存保证百名路人共享零帧率损耗
*/

export const SKIN_ATLAS_SIZE = 128;

// 严格零重叠的 128×128 UV 图块坐标表
export const SKIN_TILES = {
  // Row A: Head & Hair (y = 0..16)
  head_front:   [0,   0, 16, 16],
  head_right:   [16,  0, 16, 16],
  head_back:    [32,  0, 16, 16],
  head_left:    [48,  0, 16, 16],
  head_top:     [64,  0, 16, 16],
  head_bottom:  [80,  0, 16, 16],
  hair_strand:  [96,  0, 16, 16],
  hair_shade:   [112, 0, 16, 16],

  // Row B: Torso, Hem, Skirt, Coat, Scarf, Collar, Neck (y = 16..36)
  torso_front:  [0,  16, 16, 20],
  torso_back:   [16, 16, 16, 20],
  torso_side:   [32, 16, 10, 20],
  torso_top:    [42, 16, 16, 10],
  torso_bot:    [42, 26, 16, 10],
  hem_front:    [58, 16, 16,  8],
  hem_back:     [74, 16, 16,  8],
  hem_side:     [90, 16, 10,  8],
  skirt_side:   [58, 24, 16, 12],
  coat_tail:    [74, 24, 10, 12],
  scarf_tex:    [84, 24, 16, 12],
  collar_tex:   [100,16, 16,  8],
  neck_tex:     [100,24, 12,  8],

  // Row C: Arms & Hands (y = 38..54)
  arm_up_f:     [0,  38,  6, 14],
  arm_up_s:     [6,  38,  8, 14],
  arm_lo_f:     [14, 38,  6, 10],
  arm_lo_s:     [20, 38,  8, 10],
  hand_f:       [28, 38,  6,  8],
  hand_s:       [34, 38,  8,  8],
  arm_top:      [42, 38,  6,  8],
  hand_bot:     [48, 38,  6,  8],
  // 裸臂备选（无袖/短袖动态切换时零重载）
  bare_up_f:    [56, 38,  6, 14],
  bare_lo_f:    [62, 38,  6, 10],
  bare_up_s:    [68, 38,  8, 14],
  bare_lo_s:    [76, 38,  8, 10],

  // Row D: Legs, Socks & Shoes (y = 56..72)
  thigh_f:      [0,  56,  8, 16],
  thigh_s:      [8,  56,  8, 16],
  shin_f:       [16, 56,  8, 10],
  shin_s:       [24, 56,  8, 10],
  cuff_f:       [32, 56,  8,  8],
  cuff_s:       [40, 56,  8,  8],
  shoe_top:     [48, 56,  8, 12],
  shoe_side:    [56, 56, 12,  6],
  shoe_front:   [56, 62,  8,  6],
  shoe_back:    [64, 62,  8,  6],
  shoe_sole_s:  [72, 56, 12,  4],
  shoe_sole_f:  [72, 60,  8,  4],

  // Row E: Hats, Backpack & Accessories (y = 74..102)
  cap_front:    [0,  74, 16,  8],
  cap_side:     [16, 74, 16,  8],
  cap_brim:     [32, 74, 16,  8],
  bucket_crown: [48, 74, 16,  8],
  bucket_brim:  [64, 74, 16, 16],
  beanie_cuff:  [80, 74, 16,  6],
  beanie_top:   [80, 80, 16,  8],
  beanie_pom:   [96, 74,  8,  8],
  pack_front:   [0,  84, 14, 16],
  pack_side:    [14, 84,  8, 16],
  pack_top:     [22, 84, 14,  8],
  accent_band:  [36, 84, 16,  6],
  glasses_tex:  [52, 84,  8,  8],
  white_clean:  [60, 92,  8,  8],
  headband_solid:[68, 92,  8,  8],
  pack_pocket:  [76, 92, 10,  8],
  bucket_band:  [86, 92, 16,  4],

  // Row F: Modular Dress-Up Accessories (y = 104..120, zero overlap with Row E y<=100)
  headwear_extra:  [0,  104, 16, 12],
  headwear_accent: [16, 104, 16, 12],
  face_extra:      [32, 104, 16, 12],
  neck_extra:      [48, 104, 16, 12],
  back_extra:      [64, 104, 16, 16],
  back_accent:     [80, 104, 16, 16],
};

// 统一物理像素单位 table（基准 PX_CM = ~1.50 cm/px，与 20×12 像素脸部与 27×27 头壳严格 1:1 等大！全部 <= 原 2× 图块尺寸，零重叠零改图集！）
export const UNIFIED_TILE_OUT_PX = {
  head_front:  [27, 27], // 41.0 × 41.6 cm -> 1.52 × 1.54 cm
  head_right:  [27, 27],
  head_back:   [27, 27],
  head_left:   [27, 27],
  head_top:    [27, 27],
  head_bottom: [27, 27],
  hair_strand: [27, 27],
  hair_shade:  [27, 27],
  torso_front: [23, 29], // 35.20 × 43.45 cm -> 1.53 × 1.50 cm（奇数宽严格居中对称轴 x=11）
  torso_back:  [23, 29],
  torso_side:  [14, 29], // 20.90 × 43.45 cm -> 1.49 × 1.50 cm
  torso_top:   [23, 14], // 35.20 × 20.90 cm -> 1.53 × 1.49 cm
  torso_bot:   [23, 14],
  hem_front:   [23,  8], // 35.20 × 12.65 cm -> 1.53 × 1.58 cm
  hem_back:    [23,  8],
  hem_side:    [14,  8], // 20.90 × 12.65 cm -> 1.49 × 1.58 cm
  arm_up_f:    [7,  18], // 10.73 × 26.40 cm -> 1.53 × 1.47 cm
  arm_up_s:    [9,  18], // 13.20 × 26.40 cm -> 1.47 × 1.47 cm
  bare_up_f:   [7,  18],
  bare_up_s:   [9,  18],
  arm_lo_f:    [7,  12], // 10.73 × 17.60 cm -> 1.53 × 1.47 cm
  arm_lo_s:    [9,  12], // 13.20 × 17.60 cm -> 1.47 × 1.47 cm
  bare_lo_f:   [7,  12],
  bare_lo_s:   [9,  12],
  hand_f:      [7,   8], // 10.45 × 11.55 cm -> 1.49 × 1.44 cm
  hand_s:      [8,   8], // 12.65 × 11.55 cm -> 1.58 × 1.44 cm
  hand_bot:    [7,   8],
  arm_top:     [7,   9], // 10.73 × 13.20 cm -> 1.53 × 1.47 cm
  thigh_f:     [11, 21], // 16.50 × 31.90 cm -> 1.50 × 1.52 cm
  thigh_s:     [12, 21], // 17.60 × 31.90 cm -> 1.47 × 1.52 cm
  shin_f:      [11,  9], // 16.50 × 13.75 cm -> 1.50 × 1.53 cm
  shin_s:      [12,  9], // 17.60 × 13.75 cm -> 1.47 × 1.53 cm
  cuff_f:      [11,  9],
  cuff_s:      [12,  9],
};

/**
 * 为标准 THREE.BoxGeometry 的 6 个面精准绑定图集子块 UV（100% 正向零倒置、零边缘渗色、全身统一 ~1.50cm 像素单位！）
 * faces: { px, nx, py, ny, pz, nz } -> 对应 +X(角色左), -X(角色右), +Y(顶), -Y(底), +Z(正面), -Z(背面)
*/
export function makeSkinBoxGeo(w, h, d, faces) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const order = [faces.px, faces.nx, faces.py, faces.ny, faces.pz, faces.nz];
  const S = SKIN_ATLAS_SIZE * 2; // 256px 物理输出图集坐标
  const eps = 0.08; // 杜绝相邻图块亚像素边界渗色
  for (let f = 0; f < 6; f++) {
    const spec = order[f];
    const tileName = typeof spec === 'string' ? spec : spec.tile;
    const flipX = typeof spec === 'object' && !!spec.flipX;
    const rect = SKIN_TILES[tileName] || SKIN_TILES.white_clean;
    const uni = UNIFIED_TILE_OUT_PX[tileName];
    const rx = rect[0] * 2;
    const ry = rect[1] * 2;
    const rw = uni ? uni[0] : rect[2] * 2;
    const rh = uni ? uni[1] : rect[3] * 2;
    const u0 = (rx + eps) / S;
    const u1 = (rx + rw - eps) / S;
    const vTop = 1 - (ry + eps) / S;
    const vBot = 1 - (ry + rh - eps) / S;
    const uL = flipX ? u1 : u0;
    const uR = flipX ? u0 : u1;
    const base = f * 4;
    uv.setXY(base + 0, uL, vTop);
    uv.setXY(base + 1, uR, vTop);
    uv.setXY(base + 2, uL, vBot);
    uv.setXY(base + 3, uR, vBot);
  }
  uv.needsUpdate = true;
  return geo;
}

// =========================================================================
// 色彩运算辅助（带自然冷暖色偏，像素画质感远胜纯黑白乘算）
// =========================================================================
function parseRgb(hex) {
  const clean = String(hex || '#888888').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '8');
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function rgbStr(r, g, b) {
  return `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(0, Math.min(255, Math.round(g)))},${Math.max(0, Math.min(255, Math.round(b)))})`;
}

function mixCol(hexA, hexB, t) {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  return rgbStr(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

// 像素画经典冷阴影 / 暖高光色阶（暗部微偏冷靛、亮部微偏暖奶油，立显高级像素美术感）
function tone(hex, mul = 1.0) {
  const [r, g, b] = parseRgb(hex);
  if (mul < 1.0) {
    const k = 1 - mul;
    return rgbStr(r * mul * (1 - k * 0.14), g * mul * (1 - k * 0.04), Math.min(255, b * mul * (1 + k * 0.18) + k * 14));
  }
  const k = mul - 1;
  return rgbStr(Math.min(255, r * mul + k * 22), Math.min(255, g * mul + k * 18), Math.min(255, b * mul + k * 8));
}

function px(ctx, ox, oy, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(ox + x, oy + y, w, h);
}

function dot(ctx, ox, oy, x, y, col) {
  ctx.fillStyle = col;
  ctx.fillRect(ox + x, oy + y, 1, 1);
}

const LEGACY_TOP_STYLES = [
  'varsity', 'hoodie', 'cargo_jacket', 'pilot_jacket', 'sailor', 'track_zip', 'lab_coat',
  'plaid_shirt', 'windbreaker', 'denim_jacket', 'cable_sweater', 'lilac_knit', 'cardigan', 'sport_vest',
];

// 判断是否为女性穿搭（用于微调睫毛、红晕与柔和眉眼）
function isFeminineOutfit(cfg) {
  const hs = cfg.hairStyle || '';
  return (
    Boolean(cfg.skirt) ||
    hs === 'pigtails' ||
    hs === 'ponytail' ||
    hs === 'bun' ||
    hs === 'bob' ||
    hs === 'bob_band' ||
    hs === 'bob_clip' ||
    hs === 'long'
  );
}

// =========================================================================
// 核心绘制：为任意穿搭实时绘制 128×128 2× 高密像素皮肤图集
// =========================================================================
function paintSkinAtlas(ctx, cfg) {
  ctx.clearRect(0, 0, SKIN_ATLAS_SIZE, SKIN_ATLAS_SIZE);
  ctx.imageSmoothingEnabled = false;

  const id = Number(cfg.hdCharId) || 0;
  const isSportNpc = !cfg.topStyle && Boolean(cfg.shortSleeve) && id === 0 && !cfg.plaid && !cfg.longCoat;
  const fem = isFeminineOutfit(cfg);
  const hs = cfg.hairStyle || 'short';

  const topStyle = cfg.topStyle || LEGACY_TOP_STYLES[id] || 'varsity';
  const bottomStyle = cfg.bottomStyle || (
    cfg.skirt ? ((id === 4 || id === 5) ? 'sailor_skirt' : 'pleated_skirt')
      : cfg.shorts ? 'sport_shorts'
        : id === 2 ? 'cargo_pants' : 'straight_pants'
  );
  const shoeStyle = cfg.shoeStyle || 'sneakers';
  const headwearStyle = cfg.headwearStyle || (
    (hs === 'cap' || hs === 'bucket' || hs === 'beanie') ? hs
      : hs === 'bob_band' ? 'sport_band'
        : hs === 'bob_clip' ? 'hair_clip'
          : cfg.showHeadband ? 'kunio_band' : 'none'
  );
  const faceStyle = cfg.faceStyle || (cfg.glasses ? 'glasses_square' : 'none');
  const neckStyle = cfg.neckStyle || (cfg.scarfColor ? 'scarf' : 'none');
  const backStyle = cfg.backStyle || (cfg.backpack ? 'backpack' : 'none');
  const eyeStyle = cfg.eyeStyle || 'auto';

  const skin = cfg.skinColor || '#f6cca5';
  const skinHi = tone(skin, 1.07);
  const skinSh = tone(skin, 0.89);
  const skinDeep = tone(skin, 0.78);
  const useKunioEye = eyeStyle === 'kunio' || (eyeStyle === 'auto' && id === 13 && !cfg.wardrobe);
  const useSoftEye = eyeStyle === 'soft' || (eyeStyle === 'auto' && !useKunioEye && fem);
  const blush = mixCol(skin, '#e8787c', useSoftEye ? 0.34 : 0.18);

  const hair = cfg.hairColor || '#261e1b';
  const hairHi = tone(hair, 1.32);
  const hairMid = tone(hair, 1.12);
  const hairSh = tone(hair, 0.76);
  const hairDeep = tone(hair, 0.58);

  const shirt = cfg.shirtColor || '#2d68c4';
  const shirtHi = tone(shirt, 1.15);
  const shirtSh = tone(shirt, 0.82);
  const shirtDeep = tone(shirt, 0.66);

  const sleeve = isSportNpc ? shirt : (cfg.sleeveColor || shirt);
  const sleeveHi = tone(sleeve, 1.14);
  const sleeveSh = tone(sleeve, 0.82);
  const sleeveDeep = tone(sleeve, 0.68);

  const stripe = cfg.stripeColor || '#f2f4f8';
  const stripeSh = tone(stripe, 0.84);

  const pants = cfg.pantsColor || '#2b3a54';
  const pantsHi = tone(pants, 1.16);
  const pantsSh = tone(pants, 0.80);
  const pantsDeep = tone(pants, 0.64);

  const shoe = cfg.shoeColor || '#2d68c4';
  const shoeHi = tone(shoe, 1.18);
  const shoeSh = tone(shoe, 0.76);

  const hwCol = cfg.headwearColor || cfg.capColor || '#2d68c4';
  const cap = cfg.headwearColor || cfg.capColor || '#2d68c4';
  const capHi = tone(cap, 1.16);
  const capSh = tone(cap, 0.78);

  const beanie = cfg.headwearColor || cfg.beanieColor || '#d45828';
  const beanieHi = tone(beanie, 1.16);
  const beanieSh = tone(beanie, 0.76);

  const collar = cfg.collarColor || '#f2e6cf';
  const collarSh = tone(collar, 0.82);
  const scarf = cfg.neckColor || cfg.scarfColor || '#c49054';
  const scarfHi = tone(scarf, 1.15);
  const scarfSh = tone(scarf, 0.76);
  const headband = cfg.headwearColor || cfg.headbandColor || '#d93842';
  const faceCol = cfg.faceColor || '#242934';
  const faceHi = tone(faceCol, 1.24);
  const faceSh = tone(faceCol, 0.74);
  const pack = cfg.packColor || '#3b4859';
  const packHi = tone(pack, 1.22);
  const packSh = tone(pack, 0.74);

  // 角色眼瞳柔美哑光色阶（无刺眼白高光点，采用上深下柔双层质感，更显萌系清澈）
  const irisTop =
    id === 1 || id === 12 ? '#341e16'
    : id === 4 || id === 11 ? '#1e2440'
    : id === 9 || id === 10 ? '#2e2018'
    : id === 2 || id === 6 ? '#202634'
    : '#1d1c22';
  const irisBot =
    id === 1 || id === 12 ? '#5a3626'
    : id === 4 || id === 11 ? '#3b4876'
    : id === 9 || id === 10 ? '#503828'
    : id === 2 || id === 6 ? '#3a465e'
    : '#353848';

  // =========================================================================
  // 1. 头部 6 面（16×16 萌系无高光大竖眼 + 柔顺层次刘海 + 柔和腮红 + 像素侧耳）
  // =========================================================================
  // 1a) head_front (0, 0, 16, 16)
  {
    const [ox, oy] = SKIN_TILES.head_front;
    px(ctx, ox, oy, 0, 0, 16, 16, skin);
    // 细腻皮肤微明暗（面中柔光、两侧与下巴极浅收边，清透无胡茬影）
    px(ctx, ox, oy, 3, 6, 10, 6, skinHi);
    px(ctx, ox, oy, 0, 0, 1, 16, skinSh);
    px(ctx, ox, oy, 15, 0, 1, 16, skinSh);
    px(ctx, ox, oy, 1, 15, 14, 1, skinSh);
    dot(ctx, ox, oy, 0, 15, skinDeep);
    dot(ctx, ox, oy, 15, 15, skinDeep);

    // 萌系无高光清澈像素大眼（低眼位幼态比例 + 极净外眼白 + 上深下柔纯色双层瞳孔，零白点高光、零严厉眉嘴线）
    if (useKunioEye) {
      // 原版国夫：爽朗硬朗平眉 + 纯净无高光哑光黑瞳
      px(ctx, ox, oy, 3, 7, 3, 1, '#1c1a20');
      px(ctx, ox, oy, 10, 7, 3, 1, '#1c1a20');
      // 左眼 (x=3..5, y=9..11)
      px(ctx, ox, oy, 3, 9, 1, 3, '#f6f8fc');
      px(ctx, ox, oy, 4, 9, 2, 2, '#1b1a20');
      px(ctx, ox, oy, 4, 11, 2, 1, '#323646');
      // 右眼 (x=10..12, y=9..11)
      px(ctx, ox, oy, 12, 9, 1, 3, '#f6f8fc');
      px(ctx, ox, oy, 10, 9, 2, 2, '#1b1a20');
      px(ctx, ox, oy, 10, 11, 2, 1, '#323646');
    } else if (useSoftEye) {
      // 女生软萌 3×4 大竖眼（1px 纯净外眼白 + 2px 上深下柔哑光大瞳，完全无刺眼白点高光）
      // 左眼 (x=3..5, y=9..12)
      px(ctx, ox, oy, 3, 9, 1, 4, '#f8fafd');
      px(ctx, ox, oy, 4, 9, 2, 2, irisTop);
      px(ctx, ox, oy, 4, 11, 2, 2, irisBot);
      // 右眼 (x=10..12, y=9..12)
      px(ctx, ox, oy, 12, 9, 1, 4, '#f8fafd');
      px(ctx, ox, oy, 10, 9, 2, 2, irisTop);
      px(ctx, ox, oy, 10, 11, 2, 2, irisBot);
      // 柔和粉嫩腮红（贴于眼下外侧，温软减龄）
      px(ctx, ox, oy, 2, 13, 2, 1, blush);
      px(ctx, ox, oy, 12, 13, 2, 1, blush);
    } else {
      // 男生呆萌清澈 3×3 竖眼（1px 纯净外眼白 + 2px 上深下柔哑光瞳，干净耐看）
      // 左眼 (x=3..5, y=9..11)
      px(ctx, ox, oy, 3, 9, 1, 3, '#f6f8fc');
      px(ctx, ox, oy, 4, 9, 2, 2, irisTop);
      px(ctx, ox, oy, 4, 11, 2, 1, irisBot);
      // 右眼 (x=10..12, y=9..11)
      px(ctx, ox, oy, 12, 9, 1, 3, '#f6f8fc');
      px(ctx, ox, oy, 10, 9, 2, 2, irisTop);
      px(ctx, ox, oy, 10, 11, 2, 1, irisBot);
      // 极轻暖气色小腮红
      dot(ctx, ox, oy, 2, 12, blush);
      dot(ctx, ox, oy, 13, 12, blush);
    }

    // 专属分发型前额层次刘海与鬓角发丝（自然垂落至眉眼上方 y=5..7，配合低眼位超级萌）
    const isHat = ['cap', 'bucket', 'beanie', 'beret', 'grad_cap'].includes(headwearStyle);
    if (isHat) {
      // 帽檐下露出的柔和斜分碎刘海与鬓角（长发/齐肩发/双马尾保留修颜长侧发）
      px(ctx, ox, oy, 0, 0, 16, 3, hairSh);
      px(ctx, ox, oy, 0, 3, 2, fem ? 9 : 5, hair);
      px(ctx, ox, oy, 14, 3, 2, fem ? 9 : 5, hair);
      px(ctx, ox, oy, 2, 3, 4, 2, hair);
      px(ctx, ox, oy, 6, 3, 4, 3, hairMid);
      px(ctx, ox, oy, 10, 3, 4, 2, hair);
      dot(ctx, ox, oy, 3, 3, hairHi);
      dot(ctx, ox, oy, 8, 4, hairHi);
      dot(ctx, ox, oy, 12, 3, hairHi);
      dot(ctx, ox, oy, 4, 5, hairSh);
      dot(ctx, ox, oy, 11, 5, hairSh);
      // 额前极淡帽檐空气影
      px(ctx, ox, oy, 2, 6, 12, 1, skinSh);
    } else if (hs === 'crew') {
      // 精神短寸头前额发际线
      px(ctx, ox, oy, 0, 0, 16, 4, hair);
      px(ctx, ox, oy, 0, 4, 2, 2, hairSh);
      px(ctx, ox, oy, 14, 4, 2, 2, hairSh);
      px(ctx, ox, oy, 3, 1, 10, 1, hairHi);
      dot(ctx, ox, oy, 4, 4, hair);
      dot(ctx, ox, oy, 8, 4, hair);
      dot(ctx, ox, oy, 11, 4, hair);
    } else if (hs === 'pompadour') {
      // 经典热血飞机头高额头 + 两侧硬朗鬓角
      px(ctx, ox, oy, 0, 0, 16, 3, hair);
      px(ctx, ox, oy, 2, 0, 12, 1, hairHi);
      px(ctx, ox, oy, 0, 3, 2, 6, hair);
      px(ctx, ox, oy, 14, 3, 2, 6, hair);
      dot(ctx, ox, oy, 2, 3, hairSh);
      dot(ctx, ox, oy, 13, 3, hairSh);
    } else if (fem) {
      // 女生精致软萌空气齐/斜刘海 + 柔顺修颜长侧发
      px(ctx, ox, oy, 0, 0, 16, 4, hair);
      px(ctx, ox, oy, 2, 2, 12, 1, hairHi);
      px(ctx, ox, oy, 1, 4, 4, 3, hair);
      px(ctx, ox, oy, 5, 4, 2, 2, hairMid);
      px(ctx, ox, oy, 7, 4, 3, 3, hairMid);
      px(ctx, ox, oy, 10, 4, 1, 2, hair);
      px(ctx, ox, oy, 11, 4, 4, 3, hair);
      dot(ctx, ox, oy, 3, 5, hairHi);
      dot(ctx, ox, oy, 8, 5, hairHi);
      dot(ctx, ox, oy, 12, 5, hairHi);
      dot(ctx, ox, oy, 2, 7, hairSh);
      dot(ctx, ox, oy, 8, 7, hairSh);
      dot(ctx, ox, oy, 13, 7, hairSh);
      // 两侧修颜长侧发（贴脸颊显脸小更萌）
      px(ctx, ox, oy, 0, 4, 2, 9, hair);
      px(ctx, ox, oy, 14, 4, 2, 9, hair);
      px(ctx, ox, oy, 0, 6, 1, 4, hairMid);
      px(ctx, ox, oy, 15, 6, 1, 4, hairMid);
      dot(ctx, ox, oy, 0, 13, hairSh);
      dot(ctx, ox, oy, 15, 13, hairSh);
    } else {
      // 男生校园自然偏分蓬松刘海（柔和垂落至 y=6..7，清爽呆萌）
      px(ctx, ox, oy, 0, 0, 16, 4, hair);
      px(ctx, ox, oy, 2, 2, 11, 1, hairHi);
      px(ctx, ox, oy, 0, 4, 2, 5, hair);
      px(ctx, ox, oy, 14, 4, 2, 5, hair);
      px(ctx, ox, oy, 2, 4, 5, 3, hair);
      px(ctx, ox, oy, 7, 4, 2, 2, hairMid);
      px(ctx, ox, oy, 9, 4, 4, 3, hairMid);
      px(ctx, ox, oy, 13, 4, 1, 2, hair);
      dot(ctx, ox, oy, 4, 5, hairHi);
      dot(ctx, ox, oy, 10, 5, hairHi);
      dot(ctx, ox, oy, 3, 7, hairSh);
      dot(ctx, ox, oy, 11, 7, hairSh);
    }

    // 独立头饰额前呼应细节（发带/发卡可搭配任意发型！）
    if (headwearStyle === 'sport_band') {
      px(ctx, ox, oy, 0, 1, 16, 2, headband);
      px(ctx, ox, oy, 0, 2, 16, 1, '#f4f6f8');
    } else if (headwearStyle === 'hair_clip') {
      px(ctx, ox, oy, 11, 4, 3, 1, headband);
      dot(ctx, ox, oy, 12, 4, '#fff6cc');
    }

    // 活力创可贴面饰（直接手绘于 16×16 脸颊，零穿模零闪烁）
    if (faceStyle === 'cheek_bandaid') {
      const ba = faceCol || '#e8e0d0';
      px(ctx, ox, oy, 10, 12, 4, 2, ba);
      px(ctx, ox, oy, 11, 12, 2, 2, '#f8f5ee');
      dot(ctx, ox, oy, 10, 13, tone(ba, 0.78));
      dot(ctx, ox, oy, 13, 13, tone(ba, 0.78));
    }

    // 眼镜镜框：非路人已有 3D 体素镜框居中框眼；路人则直接绘像素细框
    if (cfg.glasses && cfg.ambientNpc) {
      for (const ex of [2, 10]) {
        px(ctx, ox, oy, ex, 8, 4, 1, faceCol);
        px(ctx, ox, oy, ex, 12, 4, 1, faceCol);
        px(ctx, ox, oy, ex - 1, 9, 1, 3, faceCol);
        px(ctx, ox, oy, ex + 4, 9, 1, 3, faceCol);
      }
      px(ctx, ox, oy, 6, 9, 4, 1, faceCol);
    }
  }

  // 1b) head_left & head_right (两侧头发 + 可爱立体像素耳 + 下颌微阴影)
  for (const [tileKey, flip] of [['head_right', false], ['head_left', true]]) {
    const [ox, oy] = SKIN_TILES[tileKey];
    px(ctx, ox, oy, 0, 0, 16, 16, skin);
    px(ctx, ox, oy, 0, 14, 16, 2, skinSh);
    // 头发包覆侧面（严丝合缝衔接 head_front 额角发际线，补齐前发鬓角彻底消除太阳穴秃块，并保留 earX 完整耳窗！）
    const isHatSide = ['cap', 'bucket', 'beanie', 'beret', 'grad_cap'].includes(headwearStyle);
    const frontEdgeLen = hs === 'crew' ? 6 : (isHatSide ? (fem ? 12 : 8) : (fem ? 13 : 9));
    for (let x = 0; x < 16; x++) {
      const lx = flip ? 15 - x : x; // lx=0 朝脸前额角，lx=15 朝脑后
      let hairLen;
      if (lx <= 2) hairLen = frontEdgeLen;
      else if (lx === 3) hairLen = hs === 'crew' ? 6 : (fem ? 12 : 8);
      else if (lx === 4) hairLen = hs === 'crew' ? 6 : (fem ? 10 : 8);
      else if (lx <= 9)  hairLen = 8; // 耳朵窗口 (y=8..11) 紧贴发际线清晰露出
      else hairLen = 13;
      const col = x % 3 === 0 ? hairSh : x % 4 === 1 ? hairMid : hair;
      px(ctx, ox, oy, x, 0, 1, hairLen, col);
      if (hairLen > 4) dot(ctx, ox, oy, x, 2, hairHi);
      if (lx <= 2 && hairLen >= 9) dot(ctx, ox, oy, x, hairLen - 1, hairSh);
    }
    // 可爱像素耳朵（在侧面中后方露出一角）
    const earX = flip ? 7 : 6;
    px(ctx, ox, oy, earX, 8, 3, 4, skin);
    px(ctx, ox, oy, earX + 1, 9, 1, 2, skinDeep);
    dot(ctx, ox, oy, earX, 8, skinHi);
    if (cfg.glasses) {
      const tStart = flip ? 10 : 0;
      px(ctx, ox, oy, tStart, 8, 6, 1, '#262b34');
    }
  }

  // 1c) head_back (32, 0, 16, 16) —— 后脑全发丝 + 颈后收口
  {
    const [ox, oy] = SKIN_TILES.head_back;
    px(ctx, ox, oy, 0, 0, 16, 16, skinSh);
    for (let x = 0; x < 16; x++) {
      const hLen = 13 + (x % 3 === 1 ? 1 : 0);
      const col = x % 3 === 0 ? hairSh : x % 4 === 2 ? hairMid : hair;
      px(ctx, ox, oy, x, 0, 1, hLen, col);
      dot(ctx, ox, oy, x, 2, hairHi);
      dot(ctx, ox, oy, x, hLen - 1, hairDeep);
    }
  }

  // 1d) head_top (64, 0, 16, 16) —— 头顶发旋与光泽带
  {
    const [ox, oy] = SKIN_TILES.head_top;
    px(ctx, ox, oy, 0, 0, 16, 16, hair);
    for (let x = 0; x < 16; x += 2) px(ctx, ox, oy, x, 0, 1, 16, x % 4 === 0 ? hairMid : hairSh);
    px(ctx, ox, oy, 3, 5, 10, 2, hairHi);
    px(ctx, ox, oy, 5, 8, 6, 1, hairHi);
    dot(ctx, ox, oy, 8, 7, hairDeep); // 发旋
  }

  // 1e) head_bottom (80, 0, 16, 16)
  {
    const [ox, oy] = SKIN_TILES.head_bottom;
    px(ctx, ox, oy, 0, 0, 16, 16, skinSh);
    px(ctx, ox, oy, 4, 4, 8, 8, skinDeep);
  }

  // 1f) hair_strand & hair_shade (96, 0) & (112, 0) —— 专供全部 3D 发块（马尾/丸子/刘海顶/长发）使用的高精竖向发丝
  for (const [key, baseC, hiC, shC, dpC] of [
    ['hair_strand', hair, hairHi, hairSh, hairDeep],
    ['hair_shade', hairSh, hairMid, hairDeep, tone(hair, 0.48)],
  ]) {
    const [ox, oy] = SKIN_TILES[key];
    px(ctx, ox, oy, 0, 0, 16, 16, baseC);
    for (let x = 0; x < 16; x++) {
      if (x % 3 === 0) px(ctx, ox, oy, x, 0, 1, 16, shC);
      else if (x % 4 === 1) px(ctx, ox, oy, x, 2, 1, 12, hiC);
    }
    // 天使环像素发丝光泽带
    px(ctx, ox, oy, 1, 4, 14, 2, hiC);
    for (let x = 2; x < 15; x += 3) dot(ctx, ox, oy, x, 4, baseC);
    px(ctx, ox, oy, 0, 14, 16, 2, dpC);
  }

  // =========================================================================
  // 2. 躯干上衣 16×20 精细像素裁剪（14 套北航穿搭一衣一版型）
  // =========================================================================
  {
    const [fx, fy] = SKIN_TILES.torso_front;
    const [bx, by] = SKIN_TILES.torso_back;
    const [sx, sy] = SKIN_TILES.torso_side;
    const [tx, ty] = SKIN_TILES.torso_top;
    const [botx, boty] = SKIN_TILES.torso_bot;

    // 通用布料基础质感 + 左右微立体明暗
    const fillGarmentBase = (ox, oy, w, h) => {
      px(ctx, ox, oy, 0, 0, w, h, shirt);
      px(ctx, ox, oy, 0, 0, 2, h, shirtSh);
      px(ctx, ox, oy, w - 2, 0, 2, h, shirtSh);
      px(ctx, ox, oy, 3, 2, w - 6, 3, shirtHi);
      px(ctx, ox, oy, 0, h - 2, w, 2, shirtDeep);
      // 细微布料褶皱点缀
      px(ctx, ox, oy, 2, h - 5, 1, 3, shirtSh);
      px(ctx, ox, oy, w - 3, h - 5, 1, 3, shirtSh);
    };
    fillGarmentBase(fx, fy, 16, 20);
    fillGarmentBase(bx, by, 16, 20);
    fillGarmentBase(sx, sy, 10, 20);
    px(ctx, tx, ty, 0, 0, 16, 10, shirtHi);
    px(ctx, tx, ty, 0, 0, 16, 2, shirt);
    px(ctx, tx, ty, 5, 3, 6, 4, skinSh); // 领口颈窝
    px(ctx, botx, boty, 0, 0, 16, 10, shirtDeep);

    // 按独立上衣款式 topStyle 精雕每款衣服细节
    if (isSportNpc) {
      // 球场/跑道/看台运动球衣：干净圆领 + 可选胸前撞色横条 + 背后运动编号条
      px(ctx, fx, fy, 5, 0, 6, 2, skin);
      px(ctx, fx, fy, 4, 0, 1, 2, stripe);
      px(ctx, fx, fy, 11, 0, 1, 2, stripe);
      px(ctx, fx, fy, 5, 2, 6, 1, stripe);
      if (cfg.stripeColor) {
        px(ctx, fx, fy, 0, 6, 16, 3, stripe);
        px(ctx, bx, by, 0, 6, 16, 3, stripe);
        px(ctx, sx, sy, 0, 6, 10, 3, stripe);
      }
      px(ctx, bx, by, 6, 10, 4, 5, stripe);
      px(ctx, bx, by, 7, 11, 2, 3, shirt);
    } else if (topStyle === 'varsity') {
      // 经典学院蓝白棒球服：罗纹条纹领 + 前襟白按扣 + 斜袋边 + 条纹下摆
      px(ctx, fx, fy, 4, 0, 8, 2, stripe);
      px(ctx, fx, fy, 5, 0, 6, 1, shirtDeep);
      px(ctx, fx, fy, 7, 2, 2, 16, shirtSh);
      for (const y of [4, 8, 12, 15]) dot(ctx, fx, fy, 8, y, stripe); // 金属按扣
      // 斜插口袋白边
      px(ctx, fx, fy, 2, 13, 3, 1, stripe);
      px(ctx, fx, fy, 11, 13, 3, 1, stripe);
      // 下摆蓝白双罗纹
      px(ctx, fx, fy, 0, 18, 16, 1, stripe);
      px(ctx, bx, by, 0, 18, 16, 1, stripe);
      px(ctx, sx, sy, 0, 18, 10, 1, stripe);
      // 背后运动编号条纹
      px(ctx, bx, by, 4, 5, 8, 2, stripe);
      px(ctx, bx, by, 6, 9, 4, 5, stripe);
      px(ctx, bx, by, 7, 10, 2, 3, shirt);
    } else if (topStyle === 'hoodie' || topStyle === 'study_hoodie') {
      // 学院连帽卫衣 / 学霸冲刺限定卫衣
      const acc = topStyle === 'study_hoodie' ? '#ecc434' : stripe;
      px(ctx, fx, fy, 4, 0, 8, 3, shirtDeep);
      px(ctx, fx, fy, 5, 0, 6, 2, skinSh);
      px(ctx, fx, fy, 5, 3, 1, 6, acc);
      px(ctx, fx, fy, 10, 3, 1, 6, acc);
      dot(ctx, fx, fy, 5, 9, '#f2d068');
      dot(ctx, fx, fy, 10, 9, '#f2d068');
      if (topStyle === 'study_hoodie') {
        // 学霸胸前番茄星徽 + 下摆金色滚边 + 背后学霸星章
        px(ctx, fx, fy, 6, 5, 4, 4, '#d85c48');
        px(ctx, fx, fy, 7, 4, 2, 1, '#58b468');
        dot(ctx, fx, fy, 7, 6, '#fff2b0');
        px(ctx, fx, fy, 0, 18, 16, 1, acc);
        px(ctx, bx, by, 0, 18, 16, 1, acc);
        px(ctx, bx, by, 6, 10, 4, 4, acc);
        px(ctx, bx, by, 7, 11, 2, 2, shirt);
      }
      // 袋鼠大口袋
      px(ctx, fx, fy, 3, 12, 10, 5, shirtSh);
      px(ctx, fx, fy, 4, 13, 8, 3, shirt);
      px(ctx, fx, fy, 3, 12, 1, 5, shirtDeep);
      px(ctx, fx, fy, 12, 12, 1, 5, shirtDeep);
      // 背后帽兜轮廓
      px(ctx, bx, by, 3, 0, 10, 7, shirtSh);
      px(ctx, bx, by, 4, 1, 8, 5, shirtHi);
      px(ctx, bx, by, 3, 7, 10, 1, shirtDeep);
    } else if (topStyle === 'cargo_jacket') {
      // 渔夫帽工装外套：内搭奶白 T 恤 + 中央拉链门襟 + 四翻盖工装大兜
      px(ctx, fx, fy, 5, 0, 6, 4, stripe);
      px(ctx, fx, fy, 6, 0, 4, 1, skinSh);
      px(ctx, fx, fy, 7, 4, 2, 15, shirtDeep);
      for (const y of [6, 10, 14]) dot(ctx, fx, fy, 8, y, '#c8b88e');
      for (const [px0, py0] of [[2, 5], [10, 5], [2, 12], [10, 12]]) {
        px(ctx, fx, fy, px0, py0, 4, 4, shirtSh);
        px(ctx, fx, fy, px0, py0, 4, 1, shirtHi);
        dot(ctx, fx, fy, px0 + 2, py0 + 1, '#c8b88e');
      }
    } else if (topStyle === 'pilot_jacket' || topStyle === 'aero_flight_suit') {
      // 飞行员毛领夹克 / 蓝天纪念飞行服：翻毛绒领口 + 黄铜拉链 + 航空贴章
      px(ctx, fx, fy, 3, 0, 10, 3, collar);
      px(ctx, fx, fy, 5, 0, 6, 1, collarSh);
      px(ctx, fx, fy, 7, 3, 2, 15, shirtDeep);
      for (let y = 4; y < 17; y += 2) dot(ctx, fx, fy, 8, y, '#e6c068');
      px(ctx, fx, fy, 10, 5, 4, 3, topStyle === 'aero_flight_suit' ? '#ecc434' : '#c89248');
      px(ctx, fx, fy, 11, 6, 2, 1, '#f4ebd4');
      if (topStyle === 'aero_flight_suit') {
        px(ctx, fx, fy, 2, 5, 4, 2, '#f2f4f8'); // 左胸航空双翼徽
        px(ctx, fx, fy, 0, 17, 16, 2, '#ecc434');
        px(ctx, bx, by, 4, 6, 8, 2, '#ecc434');
        px(ctx, bx, by, 6, 9, 4, 3, '#f2f4f8');
      }
      px(ctx, fx, fy, 2, 12, 3, 4, shirtSh);
      px(ctx, fx, fy, 11, 12, 3, 4, shirtSh);
      px(ctx, bx, by, 3, 0, 10, 3, collar);
    } else if (topStyle === 'sailor') {
      // 学院水手服：深海军蓝 V 字水手领 + 双白边线 + 亮红蝴蝶领结 + 背后大水手方领
      for (let row = 0; row < 7; row++) {
        const w = 12 - row;
        px(ctx, fx, fy, Math.floor((16 - w) / 2), row, w, 1, collar);
      }
      px(ctx, fx, fy, 6, 0, 4, 4, '#f8fafc');
      for (let row = 0; row < 6; row++) {
        dot(ctx, fx, fy, 2 + Math.floor(row * 0.6), row, '#ffffff');
        dot(ctx, fx, fy, 13 - Math.floor(row * 0.6), row, '#ffffff');
      }
      px(ctx, fx, fy, 6, 5, 4, 2, stripe);
      px(ctx, fx, fy, 7, 7, 2, 4, stripe);
      dot(ctx, fx, fy, 7, 5, tone(stripe, 1.25));
      px(ctx, bx, by, 2, 0, 12, 8, collar);
      px(ctx, bx, by, 3, 6, 10, 1, '#ffffff');
      px(ctx, bx, by, 3, 1, 1, 6, '#ffffff');
      px(ctx, bx, by, 12, 1, 1, 6, '#ffffff');
    } else if (topStyle === 'track_zip') {
      // 运动拉链卫衣：高立领 + 胸前深蓝双赛车横条 + 拉链线
      px(ctx, fx, fy, 5, 0, 6, 2, stripe);
      px(ctx, fx, fy, 0, 6, 16, 3, stripe);
      px(ctx, fx, fy, 0, 7, 16, 1, '#f8fafc');
      px(ctx, bx, by, 0, 6, 16, 3, stripe);
      px(ctx, sx, sy, 0, 6, 10, 3, stripe);
      px(ctx, fx, fy, 7, 2, 2, 16, shirtDeep);
      dot(ctx, fx, fy, 8, 3, '#f8fafc');
    } else if (topStyle === 'lab_coat') {
      // 科研白大褂：翻领露深蓝内衬领带 + 前排纽扣 + 胸兜插红蓝钢笔 + 两侧口袋
      px(ctx, fx, fy, 5, 0, 6, 5, collar);
      px(ctx, fx, fy, 6, 0, 4, 2, '#e8edf4');
      px(ctx, fx, fy, 7, 2, 2, 7, '#224478');
      px(ctx, fx, fy, 4, 0, 1, 5, shirtSh);
      px(ctx, fx, fy, 11, 0, 1, 5, shirtSh);
      px(ctx, fx, fy, 7, 9, 1, 11, shirtSh);
      for (const y of [10, 14, 18]) dot(ctx, fx, fy, 8, y, '#707a8a');
      px(ctx, fx, fy, 10, 7, 4, 4, shirtSh);
      px(ctx, fx, fy, 10, 8, 4, 3, shirtHi);
      dot(ctx, fx, fy, 11, 6, '#2d68c4');
      dot(ctx, fx, fy, 13, 6, '#d93842');
      px(ctx, bx, by, 3, 12, 10, 2, shirtSh);
    } else if (topStyle === 'plaid_shirt') {
      // 格纹衬衫：细腻多色格纹织布 + 内搭白 T
      const plaidDark = shirtDeep;
      const plaidMid = shirtSh;
      const paintPlaid = (ox, oy, w, h) => {
        px(ctx, ox, oy, 0, 0, w, h, shirt);
        for (let y = 0; y < h; y += 4) px(ctx, ox, oy, 0, y, w, 1, stripe);
        for (let y = 2; y < h; y += 4) px(ctx, ox, oy, 0, y, w, 1, plaidDark);
        for (let x = 0; x < w; x += 4) px(ctx, ox, oy, x, 0, 1, h, stripe);
        for (let x = 2; x < w; x += 4) px(ctx, ox, oy, x, 0, 1, h, plaidMid);
      };
      paintPlaid(fx, fy, 16, 20);
      paintPlaid(bx, by, 16, 20);
      paintPlaid(sx, sy, 10, 20);
      px(ctx, fx, fy, 6, 0, 4, 5, '#f6f8fa');
    } else if (topStyle === 'windbreaker') {
      // 拼色冲锋衣：撞色深胸轭 + 白运动横条 + 压胶胸兜拉链
      px(ctx, fx, fy, 0, 0, 16, 6, shirtDeep);
      px(ctx, bx, by, 0, 0, 16, 6, shirtDeep);
      px(ctx, fx, fy, 0, 6, 16, 2, stripe);
      px(ctx, bx, by, 0, 6, 16, 2, stripe);
      px(ctx, sx, sy, 0, 6, 10, 2, stripe);
      px(ctx, fx, fy, 7, 2, 2, 17, '#1a202c');
      px(ctx, fx, fy, 10, 10, 4, 1, stripe);
      px(ctx, fx, fy, 2, 13, 3, 1, stripeSh);
    } else if (topStyle === 'denim_jacket') {
      // 复古牛仔外套叠穿白卫衣：翻领 + 铜扣 + 双胸翻盖兜 + 竖向缝线
      px(ctx, fx, fy, 5, 0, 6, 18, stripe);
      px(ctx, fx, fy, 6, 0, 4, 2, skinSh);
      px(ctx, fx, fy, 4, 0, 1, 18, shirtDeep);
      px(ctx, fx, fy, 11, 0, 1, 18, shirtDeep);
      for (const [px0, py0] of [[1, 5], [12, 5]]) {
        px(ctx, fx, fy, px0, py0, 3, 4, shirtSh);
        px(ctx, fx, fy, px0, py0, 3, 1, shirtHi);
        dot(ctx, fx, fy, px0 + 1, py0 + 1, '#dfb868');
      }
      for (const y of [4, 9, 14]) {
        dot(ctx, fx, fy, 4, y, '#dfb868');
        dot(ctx, fx, fy, 11, y, '#dfb868');
      }
      px(ctx, bx, by, 4, 2, 1, 16, shirtSh);
      px(ctx, bx, by, 11, 2, 1, 16, shirtSh);
    } else if (topStyle === 'cable_sweater') {
      // 绞花针织毛衣：温暖绞花肌理 + 罗纹下摆
      for (let x = 2; x < 14; x += 3) {
        for (let y = 3; y < 17; y += 2) {
          dot(ctx, fx, fy, x, y, shirtSh);
          dot(ctx, fx, fy, x + 1, y + 1, shirtHi);
          dot(ctx, bx, by, x, y, shirtSh);
        }
      }
      px(ctx, fx, fy, 0, 17, 16, 3, shirtSh);
      for (let x = 1; x < 15; x += 2) px(ctx, fx, fy, x, 17, 1, 3, shirtDeep);
    } else if (topStyle === 'lilac_knit') {
      // 温柔针织衫：柔和奶白内领 + 珍珠扣 + 轻盈罗纹边
      px(ctx, fx, fy, 5, 0, 6, 3, stripe);
      px(ctx, fx, fy, 6, 0, 4, 1, skinSh);
      px(ctx, fx, fy, 7, 3, 2, 15, shirtSh);
      for (const y of [5, 9, 13]) dot(ctx, fx, fy, 8, y, '#fffdf8');
      px(ctx, fx, fy, 2, 13, 3, 3, shirtSh);
      px(ctx, fx, fy, 11, 13, 3, 3, shirtSh);
      px(ctx, fx, fy, 0, 18, 16, 2, stripeSh);
    } else if (topStyle === 'cardigan') {
      // 翻领针织开衫：大圆白翻领 + 木质纽扣 + 双口袋
      px(ctx, fx, fy, 4, 0, 8, 3, collar);
      px(ctx, fx, fy, 6, 3, 4, 15, collar);
      px(ctx, fx, fy, 7, 4, 2, 14, shirtSh);
      for (const y of [5, 9, 13]) dot(ctx, fx, fy, 8, y, '#4a2b16');
      px(ctx, fx, fy, 1, 12, 4, 4, shirtSh);
      px(ctx, fx, fy, 11, 12, 4, 4, shirtSh);
    } else if (topStyle === 'campus_tee') {
      // 清爽校园短袖 T 恤：圆领露肤 + 撞色领边 + 左胸校园小星徽
      px(ctx, fx, fy, 5, 0, 6, 2, skin);
      px(ctx, fx, fy, 5, 0, 6, 1, skinSh);
      px(ctx, fx, fy, 4, 0, 1, 2, stripe);
      px(ctx, fx, fy, 11, 0, 1, 2, stripe);
      px(ctx, fx, fy, 5, 2, 6, 1, stripe);
      px(ctx, fx, fy, 10, 5, 3, 3, stripe);
      dot(ctx, fx, fy, 11, 6, shirt);
      px(ctx, bx, by, 5, 0, 6, 1, stripe);
    } else {
      // 热血原版无袖运动背心：深色背心 + 白滚边领口袖口
      px(ctx, fx, fy, 4, 0, 8, 3, skin);
      px(ctx, fx, fy, 5, 2, 6, 1, skinSh);
      px(ctx, fx, fy, 3, 0, 1, 4, '#d8dce4');
      px(ctx, fx, fy, 12, 0, 1, 4, '#d8dce4');
      px(ctx, fx, fy, 4, 3, 8, 1, '#d8dce4');
      px(ctx, fx, fy, 0, 0, 1, 7, '#d8dce4');
      px(ctx, fx, fy, 15, 0, 1, 7, '#d8dce4');
      px(ctx, bx, by, 5, 0, 6, 2, skinSh);
      px(ctx, bx, by, 4, 2, 8, 1, '#d8dce4');
    }

    // 动态联动背包肩带（选任意背包时自动在任意上衣前片叠加肩带！）
    if (backStyle === 'backpack' || backStyle === 'drawstring' || backStyle === 'jetpack') {
      const strapCol = backStyle === 'drawstring' ? '#f2f4f6' : pack;
      const strapHi = backStyle === 'drawstring' ? '#ffffff' : packHi;
      px(ctx, fx, fy, 2, 0, 2, 14, strapCol);
      px(ctx, fx, fy, 12, 0, 2, 14, strapCol);
      dot(ctx, fx, fy, 2, 9, strapHi);
      dot(ctx, fx, fy, 12, 9, strapHi);
    } else if (backStyle === 'messenger') {
      // 复古斜挎帆布包斜肩带
      for (let i = 0; i < 14; i++) {
        const sx0 = 2 + Math.floor(i * 0.85);
        px(ctx, fx, fy, Math.min(14, sx0), i, 2, 2, packSh);
      }
    }
    // 校园卡挂绳前胸 V 型颈带
    if (neckStyle === 'campus_lanyard') {
      for (let row = 0; row < 7; row++) {
        dot(ctx, fx, fy, 4 + Math.floor(row * 0.5), row, scarf);
        dot(ctx, fx, fy, 11 - Math.floor(row * 0.5), row, scarf);
      }
    }
  }

  // 2b) 裤腰/臀部 (hem_front / hem_back / hem_side)
  {
    const hemBase = cfg.longCoat ? shirt : pants;
    const hemSh = tone(hemBase, 0.80);
    const hemDeep = tone(hemBase, 0.64);
    for (const [key, w] of [['hem_front', 16], ['hem_back', 16], ['hem_side', 10]]) {
      const [ox, oy] = SKIN_TILES[key];
      px(ctx, ox, oy, 0, 0, w, 8, hemBase);
      px(ctx, ox, oy, 0, 0, w, 2, cfg.shorts ? '#d0d6e0' : hemDeep); // 腰带/运动裤腰
      px(ctx, ox, oy, 0, 6, w, 2, hemSh);
      if (key === 'hem_front' && !cfg.longCoat && !cfg.skirt && !cfg.shorts) {
        // 精致皮带扣 + 门襟缝线
        px(ctx, ox, oy, 6, 0, 4, 2, '#c8b482');
        px(ctx, ox, oy, 7, 0, 2, 2, hemDeep);
        px(ctx, ox, oy, 7, 2, 1, 5, hemDeep);
      } else if (key === 'hem_front' && cfg.longCoat) {
        px(ctx, ox, oy, 7, 0, 1, 8, hemSh);
        dot(ctx, ox, oy, 8, 3, '#707a8a');
      }
    }
  }

  // 2c) 百褶短裙 (skirt_side: 16×12) —— 支持普通百褶 / 双白边水手裙 / 英伦格纹百褶裙
  {
    const [ox, oy] = SKIN_TILES.skirt_side;
    px(ctx, ox, oy, 0, 0, 16, 12, pants);
    px(ctx, ox, oy, 0, 0, 16, 2, pantsDeep);
    for (let x = 0; x < 16; x += 3) {
      px(ctx, ox, oy, x, 2, 1, 10, pantsDeep);
      px(ctx, ox, oy, x + 1, 2, 1, 10, pantsHi);
    }
    if (bottomStyle === 'sailor_skirt') {
      px(ctx, ox, oy, 0, 9, 16, 1, '#f4f7fb');
      px(ctx, ox, oy, 0, 11, 16, 1, pantsDeep);
    } else if (bottomStyle === 'plaid_skirt') {
      px(ctx, ox, oy, 0, 4, 16, 1, '#e8e0d0');
      px(ctx, ox, oy, 0, 8, 16, 1, '#ecc434');
      for (let x = 2; x < 16; x += 6) px(ctx, ox, oy, x, 2, 1, 10, '#e8e0d0');
      px(ctx, ox, oy, 0, 11, 16, 1, pantsDeep);
    } else {
      px(ctx, ox, oy, 0, 10, 16, 2, pantsSh);
    }
  }

  // 2d) 白大褂下摆 / 针织围巾（含蓝金校庆条纹围巾）/ 领口 / 脖子
  {
    const [ox, oy] = SKIN_TILES.coat_tail;
    px(ctx, ox, oy, 0, 0, 10, 12, shirt);
    px(ctx, ox, oy, 0, 0, 1, 12, shirtSh);
    px(ctx, ox, oy, 9, 0, 1, 12, shirtSh);
    px(ctx, ox, oy, 2, 3, 6, 5, shirtSh);
    px(ctx, ox, oy, 3, 4, 4, 3, shirtHi);
    px(ctx, ox, oy, 0, 11, 10, 1, shirtDeep);
  }
  {
    const [ox, oy] = SKIN_TILES.scarf_tex;
    px(ctx, ox, oy, 0, 0, 16, 12, scarf);
    if (neckStyle === 'anniversary_scarf') {
      for (let x = 0; x < 16; x += 4) px(ctx, ox, oy, x, 0, 2, 10, '#ecc434');
      px(ctx, ox, oy, 0, 5, 16, 1, '#f4f7fb');
      px(ctx, ox, oy, 0, 9, 16, 1, scarfSh);
      for (let x = 0; x < 16; x += 2) px(ctx, ox, oy, x, 10, 1, 2, '#ecc434');
    } else {
      for (let x = 0; x < 16; x += 2) px(ctx, ox, oy, x, 0, 1, 10, x % 4 === 0 ? scarfHi : scarfSh);
      px(ctx, ox, oy, 0, 8, 16, 1, scarfSh);
      for (let x = 0; x < 16; x += 2) px(ctx, ox, oy, x, 10, 1, 2, scarfHi);
    }
  }
  {
    const [ox, oy] = SKIN_TILES.collar_tex;
    px(ctx, ox, oy, 0, 0, 16, 8, collar);
    for (let x = 0; x < 16; x += 2) dot(ctx, ox, oy, x, (x % 4) + 1, collarSh);
    px(ctx, ox, oy, 0, 6, 16, 2, collarSh);
  }
  {
    const [ox, oy] = SKIN_TILES.neck_tex;
    px(ctx, ox, oy, 0, 0, 12, 8, skin);
    px(ctx, ox, oy, 0, 0, 12, 3, skinSh); // 下巴柔影
  }

  // =========================================================================
  // 3. 双节手臂 & 像素手（袖口罗纹 + 缝线 + 指节微阴影）
  // =========================================================================
  {
    const paintSleeve = (key, w, h, hasCuff, isPlaid) => {
      const [ox, oy] = SKIN_TILES[key];
      px(ctx, ox, oy, 0, 0, w, h, sleeve);
      if (isPlaid) {
        for (let y = 0; y < h; y += 4) px(ctx, ox, oy, 0, y, w, 1, stripe);
        for (let x = 0; x < w; x += 3) px(ctx, ox, oy, x, 0, 1, h, sleeveDeep);
      } else {
        px(ctx, ox, oy, 0, 0, 1, h, sleeveSh);
        px(ctx, ox, oy, w - 1, 0, 1, h, sleeveDeep);
        px(ctx, ox, oy, 2, 1, Math.max(1, w - 4), 2, sleeveHi);
        if (topStyle === 'track_zip') px(ctx, ox, oy, 0, 3, w, 2, stripe); // 运动袖条纹
      }
      if (hasCuff) {
        const cuffCol = topStyle === 'varsity' ? shirt : topStyle === 'sailor' ? collar : topStyle === 'lilac_knit' ? stripe : sleeveDeep;
        px(ctx, ox, oy, 0, h - 2, w, 2, cuffCol);
        if (topStyle === 'varsity' || topStyle === 'sailor') px(ctx, ox, oy, 0, h - 2, w, 1, '#ffffff');
      }
    };
    paintSleeve('arm_up_f', 6, 14, false, !!cfg.plaid);
    paintSleeve('arm_up_s', 8, 14, false, !!cfg.plaid);
    paintSleeve('arm_lo_f', 6, 10, true, !!cfg.plaid);
    paintSleeve('arm_lo_s', 8, 10, true, !!cfg.plaid);
    {
      const [atx, aty, atw, ath] = SKIN_TILES.arm_top;
      px(ctx, atx, aty, 0, 0, atw, ath, sleeveHi);
      px(ctx, atx, aty, 0, ath - 2, atw, 2, sleeve);
    }

    // 裸臂
    for (const [key, w, h, wrist] of [
      ['bare_up_f', 6, 14, false],
      ['bare_lo_f', 6, 10, true],
      ['bare_up_s', 8, 14, false],
      ['bare_lo_s', 8, 10, true],
    ]) {
      const [ox, oy] = SKIN_TILES[key];
      px(ctx, ox, oy, 0, 0, w, h, skin);
      px(ctx, ox, oy, 0, 0, 1, h, skinSh);
      px(ctx, ox, oy, w - 1, 0, 1, h, skinSh);
      px(ctx, ox, oy, 2, 2, Math.max(2, w - 4), h - 4, skinHi);
      if (wrist && id === 13) px(ctx, ox, oy, 0, h - 3, w, 2, '#f2f4f8'); // 运动护腕
    }

    // 像素手
    for (const [key, w, h] of [['hand_f', 6, 8], ['hand_s', 8, 8], ['hand_bot', 6, 8]]) {
      const [ox, oy] = SKIN_TILES[key];
      px(ctx, ox, oy, 0, 0, w, h, skin);
      px(ctx, ox, oy, 0, 0, w, 1, skinSh);
      px(ctx, ox, oy, 0, h - 2, w, 2, skinSh);
      dot(ctx, ox, oy, 2, h - 1, skinDeep); // 指缝微影
      dot(ctx, ox, oy, 4, h - 1, skinDeep);
    }
  }

  // =========================================================================
  // 4. 双腿、条纹运动袜 & 精细系带球鞋（8×16 裤缝/工装兜 + 鞋面鞋带 + 侧面运动条）
  // =========================================================================
  {
    const isSkirt = Boolean(cfg.skirt);
    const isShorts = Boolean(cfg.shorts);
    const bareLower = isSkirt || isShorts;

    // 大腿 (8×16)
    for (const [key, isSide] of [['thigh_f', false], ['thigh_s', true]]) {
      const [ox, oy] = SKIN_TILES[key];
      if (isSkirt) {
        // 大腿综合安全裤贴图：y=0..8（3.26U，站立严藏于 3.60U 裙摆内，奔跑/跳跃掀裙时完整呈现深色打底安全裤！）
        px(ctx, ox, oy, 0, 0, 8, 16, skin);
        px(ctx, ox, oy, 0, 0, 8, 9, '#1f2432');
        px(ctx, ox, oy, 1, 0, 6, 8, pantsDeep);
        px(ctx, ox, oy, 0, 8, 8, 1, '#141824'); // 安全裤裤脚压线
        px(ctx, ox, oy, 0, 9, 8, 1, skinSh);    // 裤脚下柔影
        px(ctx, ox, oy, 0, 9, 1, 7, skinSh);
        px(ctx, ox, oy, 7, 9, 1, 7, skinSh);
      } else {
        px(ctx, ox, oy, 0, 0, 8, 16, pants);
        px(ctx, ox, oy, 0, 0, 1, 16, pantsSh);
        px(ctx, ox, oy, 7, 0, 1, 16, pantsDeep);
        px(ctx, ox, oy, 2, 2, 3, 10, pantsHi);
        if (isSide && bottomStyle === 'cargo_pants') {
          // 工装裤侧面大兜
          px(ctx, ox, oy, 2, 5, 4, 6, pantsSh);
          px(ctx, ox, oy, 2, 5, 4, 1, pantsHi);
        } else if (isSide && bottomStyle === 'sport_shorts') {
          px(ctx, ox, oy, 3, 0, 2, 16, '#d0d6e0'); // 运动短裤侧边条
        } else if (bottomStyle === 'jeans') {
          for (let y = 1; y < 15; y += 2) {
            dot(ctx, ox, oy, 2 + (y % 4 === 1 ? 1 : 0), y, pantsHi);
            dot(ctx, ox, oy, 5, y, pantsSh);
          }
        }
        if (isShorts) {
          px(ctx, ox, oy, 0, 14, 8, 2, pantsDeep); // 短裤裤脚收边
        }
      }
    }

    // 膝盖与小腿上段 (8×10)
    for (const key of ['shin_f', 'shin_s']) {
      const [ox, oy] = SKIN_TILES[key];
      if (bareLower) {
        px(ctx, ox, oy, 0, 0, 8, 10, skin);
        px(ctx, ox, oy, 0, 0, 1, 10, skinSh);
        px(ctx, ox, oy, 7, 0, 1, 10, skinSh);
        px(ctx, ox, oy, 2, 1, 4, 2, skinHi); // 膝盖微亮
      } else {
        px(ctx, ox, oy, 0, 0, 8, 10, pants);
        px(ctx, ox, oy, 0, 0, 1, 10, pantsSh);
        px(ctx, ox, oy, 7, 0, 1, 10, pantsDeep);
        px(ctx, ox, oy, 2, 2, 4, 2, pantsHi); // 裤膝褶皱高光
        px(ctx, ox, oy, 2, 4, 4, 1, pantsSh);
      }
    }

    // 脚踝段：条纹白运动袜 / 挽起裤脚 / 运动短裤裸踝 / 短靴靴筒 (8×8)
    for (const key of ['cuff_f', 'cuff_s']) {
      const [ox, oy] = SKIN_TILES[key];
      if (shoeStyle === 'boots' || shoeStyle === 'aero_boots') {
        px(ctx, ox, oy, 0, 0, 8, 4, isSkirt ? '#f4f6f8' : (isShorts ? skin : pantsSh));
        px(ctx, ox, oy, 0, 4, 8, 4, shoe);
        px(ctx, ox, oy, 0, 4, 8, 1, shoeStyle === 'aero_boots' ? '#ecc434' : shoeHi);
        px(ctx, ox, oy, 0, 7, 8, 1, shoeSh);
      } else if (isSkirt) {
        px(ctx, ox, oy, 0, 0, 8, 8, '#f4f6f8');
        px(ctx, ox, oy, 0, 1, 8, 1, bottomStyle === 'sailor_skirt' ? '#263858' : bottomStyle === 'plaid_skirt' ? '#7a2838' : '#3a4a68');
        px(ctx, ox, oy, 0, 3, 8, 1, bottomStyle === 'sailor_skirt' ? '#263858' : '#b8c0cc');
        px(ctx, ox, oy, 0, 0, 1, 8, '#d8dee6');
        px(ctx, ox, oy, 7, 0, 1, 8, '#c8d0dc');
      } else if (isShorts) {
        px(ctx, ox, oy, 0, 0, 8, 5, skin);
        px(ctx, ox, oy, 0, 5, 8, 3, '#f4f6f8');
        px(ctx, ox, oy, 0, 5, 8, 1, '#c83846');
      } else {
        px(ctx, ox, oy, 0, 0, 8, 8, pantsSh);
        px(ctx, ox, oy, 0, 5, 8, 2, pantsDeep);
        px(ctx, ox, oy, 1, 5, 6, 1, pantsHi);
      }
    }

    // 鞋履 5 面精细分款绘制（板鞋 / 帆布鞋 / 学院乐福鞋 / 竞速跑鞋 / 马丁短靴 / 星航战靴）
    {
      const [ox, oy] = SKIN_TILES.shoe_top;
      px(ctx, ox, oy, 0, 0, 8, 12, shoe);
      px(ctx, ox, oy, 0, 0, 1, 12, shoeSh);
      px(ctx, ox, oy, 7, 0, 1, 12, shoeSh);
      if (shoeStyle === 'loafer') {
        px(ctx, ox, oy, 2, 1, 4, 3, shoeSh);
        px(ctx, ox, oy, 1, 5, 6, 2, shoeHi); // 乐福横向鞋鞍
        px(ctx, ox, oy, 3, 5, 2, 1, '#e8d8b0');
        px(ctx, ox, oy, 1, 9, 6, 2, shoeHi);
      } else if (shoeStyle === 'boots' || shoeStyle === 'aero_boots') {
        px(ctx, ox, oy, 2, 1, 4, 7, shoeSh);
        for (const ly of [2, 4, 6]) px(ctx, ox, oy, 2, ly, 4, 1, shoeStyle === 'aero_boots' ? '#ecc434' : '#3a2c22');
        px(ctx, ox, oy, 1, 9, 6, 3, shoeStyle === 'aero_boots' ? '#dce4f0' : shoeHi);
      } else {
        px(ctx, ox, oy, 2, 1, 4, 7, shoeSh);
        for (const ly of [2, 4, 6]) {
          px(ctx, ox, oy, 2, ly, 4, 1, '#f8fafc');
          dot(ctx, ox, oy, 1, ly, '#c8d0da');
          dot(ctx, ox, oy, 6, ly, '#c8d0da');
        }
        px(ctx, ox, oy, 1, 9, 6, 3, shoeStyle === 'sport_runner' ? shoeHi : '#f2f4f8');
        if (shoeStyle !== 'sport_runner') px(ctx, ox, oy, 2, 9, 4, 1, '#ffffff');
      }
    }
    {
      const [ox, oy] = SKIN_TILES.shoe_side;
      px(ctx, ox, oy, 0, 0, 12, 6, shoe);
      px(ctx, ox, oy, 0, 0, 12, 1, shoeHi);
      px(ctx, ox, oy, 0, 5, 12, 1, shoeSh);
      if (shoeStyle === 'loafer') {
        px(ctx, ox, oy, 4, 1, 3, 2, shoeHi);
        px(ctx, ox, oy, 0, 4, 12, 2, shoeSh);
      } else if (shoeStyle === 'canvas_shoes') {
        px(ctx, ox, oy, 9, 2, 3, 4, '#f4f6fa');
        dot(ctx, ox, oy, 3, 2, '#f4f6fa');
        dot(ctx, ox, oy, 4, 2, '#f4f6fa');
      } else if (shoeStyle === 'sport_runner') {
        px(ctx, ox, oy, 2, 1, 6, 1, '#f8fafc');
        px(ctx, ox, oy, 4, 2, 5, 1, '#ecc434');
        px(ctx, ox, oy, 6, 3, 4, 1, '#f8fafc');
      } else if (shoeStyle === 'boots') {
        px(ctx, ox, oy, 0, 0, 4, 6, shoeSh);
        px(ctx, ox, oy, 0, 4, 12, 2, '#2a2420');
      } else if (shoeStyle === 'aero_boots') {
        px(ctx, ox, oy, 2, 2, 6, 1, '#f4f8fc');
        px(ctx, ox, oy, 3, 3, 5, 1, '#ecc434');
        px(ctx, ox, oy, 9, 2, 3, 4, '#dce4f0');
      } else {
        px(ctx, ox, oy, 3, 2, 5, 1, '#f4f6fa');
        px(ctx, ox, oy, 4, 3, 4, 1, '#f4f6fa');
        px(ctx, ox, oy, 9, 3, 3, 3, '#f2f4f8');
      }
    }
    {
      const [ox, oy] = SKIN_TILES.shoe_front;
      const isDarkToe = shoeStyle === 'loafer' || shoeStyle === 'boots';
      px(ctx, ox, oy, 0, 0, 8, 6, isDarkToe ? shoe : '#f2f4f8');
      px(ctx, ox, oy, 1, 0, 6, 2, shoeHi);
      px(ctx, ox, oy, 0, 4, 8, 2, isDarkToe ? shoeSh : '#d8dde6');
    }
    {
      const [ox, oy] = SKIN_TILES.shoe_back;
      px(ctx, ox, oy, 0, 0, 8, 6, shoeSh);
      px(ctx, ox, oy, 3, 0, 2, 3, shoeStyle === 'loafer' ? shoeHi : '#f2f4f8');
    }
    for (const [key, w] of [['shoe_sole_s', 12], ['shoe_sole_f', 8]]) {
      const [ox, oy] = SKIN_TILES[key];
      const darkSole = shoeStyle === 'loafer' || shoeStyle === 'boots';
      px(ctx, ox, oy, 0, 0, w, 4, darkSole ? '#2c2826' : '#f4f6f8');
      px(ctx, ox, oy, 0, 0, w, 1, darkSole ? '#4a423e' : (shoeStyle === 'canvas_shoes' ? '#262a32' : '#dce2ea'));
      px(ctx, ox, oy, 0, 3, w, 1, shoeStyle === 'aero_boots' ? '#5ec8f2' : (darkSole ? '#1a1816' : '#68707c'));
    }
  }

  // =========================================================================
  // 5. 帽饰（鸭舌帽 / 渔夫帽 / 针织毛线帽）、书包与配件
  // =========================================================================
  // 5a) 鸭舌帽
  {
    const [ox, oy] = SKIN_TILES.cap_front;
    px(ctx, ox, oy, 0, 0, 16, 8, cap);
    px(ctx, ox, oy, 3, 1, 10, 6, '#f6f8fc'); // 经典白前片
    px(ctx, ox, oy, 6, 2, 4, 4, cap);        // 小徽标
    px(ctx, ox, oy, 7, 3, 2, 2, '#f6f8fc');
    px(ctx, ox, oy, 0, 7, 16, 1, capSh);
  }
  {
    const [ox, oy] = SKIN_TILES.cap_side;
    px(ctx, ox, oy, 0, 0, 16, 8, cap);
    px(ctx, ox, oy, 7, 0, 1, 8, capSh); // 拼片车线
    px(ctx, ox, oy, 0, 0, 16, 1, capHi);
    px(ctx, ox, oy, 0, 7, 16, 1, capSh);
  }
  {
    const [ox, oy] = SKIN_TILES.cap_brim;
    px(ctx, ox, oy, 0, 0, 16, 8, cap);
    px(ctx, ox, oy, 1, 2, 14, 1, capHi);
    px(ctx, ox, oy, 1, 5, 14, 1, capSh);
    px(ctx, ox, oy, 0, 7, 16, 1, tone(cap, 0.62));
  }

  // 5b) 渔夫帽
  {
    const [ox, oy] = SKIN_TILES.bucket_crown;
    px(ctx, ox, oy, 0, 0, 16, 8, cap);
    for (let x = 0; x < 16; x += 2) dot(ctx, ox, oy, x, 2, capHi);
    px(ctx, ox, oy, 0, 5, 16, 2, capSh);
    px(ctx, ox, oy, 0, 7, 16, 1, tone(cap, 0.66));
  }
  {
    const [ox, oy] = SKIN_TILES.bucket_brim;
    px(ctx, ox, oy, 0, 0, 16, 16, cap);
    px(ctx, ox, oy, 1, 1, 14, 14, capHi);
    px(ctx, ox, oy, 2, 2, 12, 12, cap);
    px(ctx, ox, oy, 3, 3, 10, 10, capSh);
  }

  // 5c) 针织毛线帽（精细竖坑条织纹 + 毛绒绒球）
  for (const [key, h] of [['beanie_cuff', 6], ['beanie_top', 8]]) {
    const [ox, oy] = SKIN_TILES[key];
    px(ctx, ox, oy, 0, 0, 16, h, beanie);
    for (let x = 0; x < 16; x += 2) {
      px(ctx, ox, oy, x, 0, 1, h, x % 4 === 0 ? beanieHi : beanieSh);
    }
    px(ctx, ox, oy, 0, h - 1, 16, 1, beanieSh);
  }
  {
    const [ox, oy] = SKIN_TILES.beanie_pom;
    px(ctx, ox, oy, 0, 0, 8, 8, '#f4f0e6');
    for (let y = 0; y < 8; y += 2) for (let x = (y % 4) / 2; x < 8; x += 2) dot(ctx, ox, oy, x, y, '#dfd7c6');
  }

  // 5d) 双肩书包（主包拉链 + 极简缝线 + 独立 3D 前兜拉链 + 侧水壶网袋）
  {
    const [ox, oy] = SKIN_TILES.pack_front;
    px(ctx, ox, oy, 0, 0, 14, 16, pack);
    px(ctx, ox, oy, 0, 0, 1, 16, packSh);
    px(ctx, ox, oy, 13, 0, 1, 16, packSh);
    px(ctx, ox, oy, 0, 15, 14, 1, packSh);
    px(ctx, ox, oy, 2, 2, 10, 1, '#cfd6e0'); // 主包顶拉链
    px(ctx, ox, oy, 5, 4, 4, 1, packHi);    // 极简提花缝线（无校徽）
  }
  {
    const [ox, oy] = SKIN_TILES.pack_pocket;
    px(ctx, ox, oy, 0, 0, 10, 8, packHi);
    px(ctx, ox, oy, 0, 0, 10, 1, pack);
    px(ctx, ox, oy, 0, 7, 10, 1, packSh);
    px(ctx, ox, oy, 0, 0, 1, 8, packSh);
    px(ctx, ox, oy, 9, 0, 1, 8, packSh);
    px(ctx, ox, oy, 2, 2, 6, 1, '#d8e0ea'); // 前兜银色拉链
    dot(ctx, ox, oy, 7, 3, '#f0d478');      // 拉链头
  }
  {
    const [ox, oy] = SKIN_TILES.pack_side;
    px(ctx, ox, oy, 0, 0, 8, 16, packSh);
    px(ctx, ox, oy, 1, 9, 6, 6, packHi); // 侧网兜
    for (let y = 10; y < 15; y += 2) px(ctx, ox, oy, 1, y, 6, 1, packSh);
  }
  {
    const [ox, oy] = SKIN_TILES.pack_top;
    px(ctx, ox, oy, 0, 0, 14, 8, packHi);
    px(ctx, ox, oy, 5, 2, 4, 2, packSh); // 提手
  }

  // 5e) 运动发带/发卡/眼镜/白饰面/渔夫帽织带
  {
    const [ox, oy] = SKIN_TILES.accent_band;
    px(ctx, ox, oy, 0, 0, 16, 6, headband);
    px(ctx, ox, oy, 0, 2, 16, 2, '#f8fafc');
  }
  {
    const [ox, oy] = SKIN_TILES.headband_solid;
    px(ctx, ox, oy, 0, 0, 8, 8, headband);
    px(ctx, ox, oy, 1, 1, 6, 2, tone(headband, 1.20));
    px(ctx, ox, oy, 0, 7, 8, 1, tone(headband, 0.72));
  }
  {
    const [ox, oy] = SKIN_TILES.bucket_band;
    px(ctx, ox, oy, 0, 0, 16, 4, capSh);
    px(ctx, ox, oy, 0, 1, 16, 1, tone(cap, 0.62));
  }
  {
    const [ox, oy] = SKIN_TILES.glasses_tex;
    px(ctx, ox, oy, 0, 0, 8, 8, faceCol);
    px(ctx, ox, oy, 1, 1, 6, 2, faceHi);
    px(ctx, ox, oy, 0, 7, 8, 1, faceSh);
  }
  {
    const [ox, oy] = SKIN_TILES.white_clean;
    px(ctx, ox, oy, 0, 0, 8, 8, '#f6f8fb');
  }

  // =========================================================================
  // 6. Row F 扩展模块化配件图块（贝雷帽/耳机/番茄发箍/学士帽/航空护目镜/墨镜/校园卡/斜挎包/抽绳包/书翼/喷气包）
  // =========================================================================
  {
    const [ox, oy] = SKIN_TILES.headwear_extra;
    const hwHi = tone(hwCol, 1.18);
    const hwSh = tone(hwCol, 0.72);
    px(ctx, ox, oy, 0, 0, 16, 12, hwCol);
    px(ctx, ox, oy, 0, 0, 16, 2, hwHi);
    px(ctx, ox, oy, 0, 10, 16, 2, hwSh);
    for (let x = 0; x < 16; x += 2) dot(ctx, ox, oy, x, 4, hwHi);
    for (let x = 1; x < 16; x += 2) dot(ctx, ox, oy, x, 8, hwSh);
  }
  {
    const [ox, oy] = SKIN_TILES.headwear_accent;
    if (headwearStyle === 'tomato_crown') {
      px(ctx, ox, oy, 0, 0, 16, 12, '#4ea85a');
      px(ctx, ox, oy, 2, 2, 12, 4, '#76ca7e');
      px(ctx, ox, oy, 0, 9, 16, 3, '#347c40');
    } else if (headwearStyle === 'grad_cap') {
      px(ctx, ox, oy, 0, 0, 16, 12, '#ecc434');
      px(ctx, ox, oy, 0, 0, 16, 3, '#fff0a8');
      px(ctx, ox, oy, 0, 9, 16, 3, '#b88c22');
    } else if (headwearStyle === 'aero_goggles') {
      px(ctx, ox, oy, 0, 0, 16, 12, '#e6b84c');
      px(ctx, ox, oy, 2, 2, 5, 3, '#fff4cc');
      px(ctx, ox, oy, 0, 9, 16, 3, '#9a7026');
    } else {
      // 头戴耳机柔棉耳罩 / 通用配件高亮
      px(ctx, ox, oy, 0, 0, 16, 12, '#f0f4f8');
      px(ctx, ox, oy, 2, 2, 12, 8, tone(hwCol, 1.24));
      px(ctx, ox, oy, 4, 4, 8, 4, hwCol);
    }
  }
  {
    const [ox, oy] = SKIN_TILES.face_extra;
    if (faceStyle === 'sunglasses') {
      px(ctx, ox, oy, 0, 0, 16, 12, '#1a202c');
      px(ctx, ox, oy, 2, 2, 4, 2, '#5a7ea4');
      px(ctx, ox, oy, 3, 4, 3, 2, '#3a5472');
      px(ctx, ox, oy, 0, 10, 16, 2, '#0e1218');
    } else if (faceStyle === 'star_glasses') {
      px(ctx, ox, oy, 0, 0, 16, 12, faceCol || '#ecc434');
      px(ctx, ox, oy, 2, 2, 12, 3, '#fff5b8');
      px(ctx, ox, oy, 0, 9, 16, 3, tone(faceCol || '#ecc434', 0.72));
    } else {
      px(ctx, ox, oy, 0, 0, 16, 12, faceCol || '#d8a848');
      px(ctx, ox, oy, 1, 1, 14, 3, faceHi);
      px(ctx, ox, oy, 0, 9, 16, 3, faceSh);
    }
  }
  {
    const [ox, oy] = SKIN_TILES.neck_extra;
    if (neckStyle === 'campus_lanyard') {
      // 北航学生卡白卡面 + 蓝顶栏 + 照片框
      px(ctx, ox, oy, 0, 0, 16, 12, '#f6f8fb');
      px(ctx, ox, oy, 0, 0, 16, 3, scarf);
      px(ctx, ox, oy, 2, 4, 5, 6, '#8cb8d8');
      px(ctx, ox, oy, 9, 5, 5, 1, '#58708a');
      px(ctx, ox, oy, 9, 7, 4, 1, '#8ea2b8');
      px(ctx, ox, oy, 0, 11, 16, 1, '#c8d2de');
    } else {
      // 学院蝴蝶领结
      px(ctx, ox, oy, 0, 0, 16, 12, scarf);
      px(ctx, ox, oy, 2, 2, 12, 3, scarfHi);
      px(ctx, ox, oy, 6, 4, 4, 4, '#f4e6c2');
      px(ctx, ox, oy, 0, 9, 16, 3, scarfSh);
    }
  }
  {
    const [ox, oy] = SKIN_TILES.back_extra;
    if (backStyle === 'study_wings') {
      px(ctx, ox, oy, 0, 0, 16, 16, pack || '#f2f4f6');
      for (let y = 2; y < 14; y += 3) px(ctx, ox, oy, 1, y, 14, 1, tone(pack || '#f2f4f6', 0.84));
      px(ctx, ox, oy, 0, 0, 16, 2, '#fff8dc');
    } else if (backStyle === 'jetpack') {
      px(ctx, ox, oy, 0, 0, 16, 16, pack);
      px(ctx, ox, oy, 0, 0, 2, 16, packSh);
      px(ctx, ox, oy, 14, 0, 2, 16, packSh);
      px(ctx, ox, oy, 3, 2, 10, 3, '#f2f4f8');
      px(ctx, ox, oy, 4, 7, 8, 2, '#ecc434');
      px(ctx, ox, oy, 0, 13, 16, 3, '#2c3440');
    } else if (backStyle === 'drawstring') {
      px(ctx, ox, oy, 0, 0, 16, 16, pack);
      px(ctx, ox, oy, 0, 0, 2, 16, packSh);
      px(ctx, ox, oy, 14, 0, 2, 16, packSh);
      px(ctx, ox, oy, 2, 1, 12, 2, '#f4f6f8'); // 抽绳口
      px(ctx, ox, oy, 5, 6, 6, 5, packHi);
    } else {
      // 复古帆布斜挎包主面 + 盖子 + 黄铜扣
      px(ctx, ox, oy, 0, 0, 16, 16, pack);
      px(ctx, ox, oy, 0, 0, 16, 7, packHi);
      px(ctx, ox, oy, 0, 7, 16, 1, packSh);
      px(ctx, ox, oy, 6, 6, 4, 3, '#e2be64');
      px(ctx, ox, oy, 0, 14, 16, 2, packSh);
    }
  }
  {
    const [ox, oy] = SKIN_TILES.back_accent;
    if (backStyle === 'jetpack') {
      px(ctx, ox, oy, 0, 0, 16, 8, '#f0823c');
      px(ctx, ox, oy, 3, 2, 10, 6, '#ffe278');
      px(ctx, ox, oy, 0, 8, 16, 8, '#384454');
    } else {
      px(ctx, ox, oy, 0, 0, 16, 16, '#ecc434');
      px(ctx, ox, oy, 2, 2, 12, 5, '#fff4bc');
      px(ctx, ox, oy, 0, 12, 16, 4, '#b88e24');
    }
  }
}

// =========================================================================
// LRU 皮肤材质缓存（全校 100+ 路人共享 ~40 份 128×128 精选穿搭贴图，绝不误销毁在用贴图，主角换色秒级切换零卡顿）
// =========================================================================
const _SKIN_CACHE = new Map();
const MAX_SKIN_CACHE = 128;

export function buildSkinSignature(cfg) {
  return [
    cfg.hdCharId ?? 0,
    cfg.hairStyle || 'short',
    cfg.headwearStyle || '',
    cfg.topStyle || '',
    cfg.bottomStyle || '',
    cfg.shoeStyle || '',
    cfg.faceStyle || '',
    cfg.neckStyle || '',
    cfg.backStyle || '',
    cfg.eyeStyle || '',
    cfg.hairColor || '',
    cfg.headwearColor || '',
    cfg.capColor || '',
    cfg.beanieColor || '',
    cfg.shirtColor || '',
    cfg.sleeveColor || '',
    cfg.stripeColor || '',
    cfg.pantsColor || '',
    cfg.shoeColor || '',
    cfg.faceColor || '',
    cfg.neckColor || '',
    cfg.collarColor || '',
    cfg.scarfColor || '',
    cfg.headbandColor || '',
    cfg.packColor || '',
    cfg.skinColor || '',
    cfg.skirt ? 1 : 0,
    cfg.shorts ? 1 : 0,
    cfg.longCoat ? 1 : 0,
    cfg.glasses ? 1 : 0,
    cfg.plaid ? 1 : 0,
    cfg.sleeveless ? 1 : 0,
    cfg.shortSleeve ? 1 : 0,
    cfg.ambientNpc ? 1 : 0,
    cfg._hasExprOverlay ? 1 : 0,
    cfg.bangStyle || '',
    cfg.facePreset || '',
  ].join('|');
}

// 统一 ~1.50cm×1.50cm 物理像素密度输出：原生 27×27 纯方格头发/刘海/圆角耳 + 23×29 精修重绘全套服装（零 EPX 糊边、零跨块渗色，完全兼容旧 UV 与 DIY）
export const SKIN_ATLAS_OUT_SIZE = SKIN_ATLAS_SIZE * 2;
let _SCRATCH_128_CV = null;
let _SCRATCH_128_CTX = null;
const _SCRATCH_TILE_POOL = [];

function ensureScratch128() {
  if (!_SCRATCH_128_CV) {
    _SCRATCH_128_CV = document.createElement('canvas');
    _SCRATCH_128_CV.width = SKIN_ATLAS_SIZE;
    _SCRATCH_128_CV.height = SKIN_ATLAS_SIZE;
    _SCRATCH_128_CTX = _SCRATCH_128_CV.getContext('2d', { willReadFrequently: true });
  }
  return { cv: _SCRATCH_128_CV, ctx: _SCRATCH_128_CTX };
}

function acquireScratchTile(w, h) {
  let entry = _SCRATCH_TILE_POOL.find((e) => !e.busy);
  if (!entry) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    entry = { cv, ctx: cv.getContext('2d'), busy: false };
    _SCRATCH_TILE_POOL.push(entry);
  }
  entry.busy = true;
  if (entry.cv.width !== w) entry.cv.width = w;
  if (entry.cv.height !== h) entry.cv.height = h;
  entry.ctx.imageSmoothingEnabled = false;
  entry.ctx.clearRect(0, 0, w, h);
  return entry;
}

function warmSkinTone(hex, mul) {
  const [r, g, b] = parseRgb(hex);
  return rgbStr(r * mul, g * (mul * 0.99), b * (mul * 0.97));
}

function makeNativeTilePainter(oCtx, tileKey, w, h) {
  const entry = acquireScratchTile(w, h);
  const { cv, ctx } = entry;
  const p = (x, y, col, rw = 1, rh = 1) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const ww = Math.round(rw);
    const hh = Math.round(rh);
    if (ww <= 0 || hh <= 0) return;
    ctx.fillStyle = col;
    ctx.fillRect(rx, ry, ww, hh);
  };
  const commit = () => {
    try {
      const rect = SKIN_TILES[tileKey];
      if (!rect) return;
      const rx = rect[0] * 2;
      const ry = rect[1] * 2;
      const slotW = rect[2] * 2;
      const slotH = rect[3] * 2;
      const uni = UNIFIED_TILE_OUT_PX[tileKey];
      oCtx.imageSmoothingEnabled = false;
      oCtx.clearRect(rx, ry, slotW, slotH);
      if (uni) {
        const [uw, uh] = uni;
        oCtx.drawImage(cv, 0, 0, w, h, rx, ry, uw, uh);
        if (uw < slotW) oCtx.drawImage(cv, w - 1, 0, 1, h, rx + uw, ry, 1, uh);
        if (uh < slotH) oCtx.drawImage(cv, 0, h - 1, w, 1, rx, ry + uh, uw, 1);
        if (uw < slotW && uh < slotH) oCtx.drawImage(cv, w - 1, h - 1, 1, 1, rx + uw, ry + uh, 1, 1);
      } else {
        oCtx.drawImage(cv, 0, 0, w, h, rx, ry, slotW, slotH);
      }
    } finally {
      entry.busy = false;
    }
  };
  return { p, commit, w, h };
}

function resolveNativeBangPreset(hs, fem, isHat, explicitBang) {
  if (explicitBang) return explicitBang;
  if (isHat) return fem ? 'hat_fem' : 'hat_boy';
  if (hs === 'crew') return 'boy_crew';
  if (hs === 'pompadour') return 'boy_pomp';
  if (hs === 'bob' || hs === 'bob_band' || hs === 'bob_clip') return 'air_bob';
  if (hs === 'long') return 'korean_side';
  if (hs === 'pigtails' || hs === 'ponytail') return 'idol_wispy';
  if (hs === 'bun') return 'bun_doll';
  if (hs === 'spiky') return 'boy_comma';
  return fem ? 'air_bob' : 'boy_layered';
}

let _NPC_FACE_CV = null;
let _NPC_FACE_CTX = null;
const _NPC_FACE_NEUTRAL = createDefaultFaceParams();
const _NPC_FACE_POOL_M = ['default_cute', 'sunny_student', 'cool_senior', 'retro_dot'];
const _NPC_FACE_POOL_F = ['default_cute', 'gentle_sister', 'sunny_student', 'retro_dot'];

function hashNpcFaceSeed(cfg) {
  const s = `${cfg?.hdCharId ?? 0}|${cfg?.hairStyle || ''}|${cfg?.hairColor || ''}|${cfg?.shirtColor || ''}|${cfg?.pantsColor || ''}|${cfg?.topStyle || ''}|${cfg?.glasses ? 1 : 0}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function paintModernNpcFaceInto27(F, cfg, pal) {
  if (typeof document === 'undefined') return false;
  if (!_NPC_FACE_CV) {
    _NPC_FACE_CV = document.createElement('canvas');
    _NPC_FACE_CV.width = FACE_CANVAS_W;
    _NPC_FACE_CV.height = FACE_CANVAS_H;
    _NPC_FACE_CTX = _NPC_FACE_CV.getContext('2d', { willReadFrequently: true });
  }
  if (!_NPC_FACE_CTX) return false;

  const { skin, hair, faceCol, fem, useSoftEye, irisTop, irisBot } = pal;
  const seed = hashNpcFaceSeed(cfg);
  const pool = fem ? _NPC_FACE_POOL_F : _NPC_FACE_POOL_M;
  const presetKey = (cfg?.facePreset && FACE_DNA_PRESETS[cfg.facePreset])
    ? cfg.facePreset
    : pool[seed % pool.length];
  const baseDna = cfg?.faceDNA
    ? normalizeFaceDNA(cfg.faceDNA)
    : normalizeFaceDNA(FACE_DNA_PRESETS[presetKey]?.dna || FACE_DNA_PRESETS.default_cute.dna);

  const wantGlasses = Boolean((cfg?.glasses && cfg?.ambientNpc) || (cfg?.faceStyle && cfg.faceStyle !== 'none' && cfg.faceStyle !== 'cheek_bandaid'));
  const dna = { ...baseDna, customized: Boolean(baseDna.customized || wantGlasses) };
  if (wantGlasses && (!dna.glassesStyle || dna.glassesStyle === 'none')) {
    dna.glassesStyle = cfg?.faceStyle === 'glasses_round'
      ? 'round'
      : cfg?.faceStyle === 'sunglasses'
        ? 'sunglasses'
        : ((seed >> 4) % 3 === 0 ? 'round' : 'square');
    dna.glassesColor = faceCol || '#262b34';
    dna.glassesLensAlpha = dna.glassesStyle === 'sunglasses' ? 0.78 : 0.14;
  }

  const bio = {
    skinHex: skin,
    irisTop,
    irisBot,
    browHex: tone(hair, 0.78),
    eyeH: useSoftEye ? 16 : 12,
  };
  renderParametricPixelFace(_NPC_FACE_CTX, _NPC_FACE_NEUTRAL, bio, false, dna);

  // 将原生 20×12 (~1.5cm/px) 五官严格居中无拉伸合成到 27×27 head_front（左眼 x=5..9，右眼 x=17..21，中轴 x=13 自动衔接镜桥/嘴/鼻）
  const data = _NPC_FACE_CTX.getImageData(0, 0, FACE_CANVAS_W, FACE_CANVAS_H).data;
  const dy = 13;
  const putPx = (dx, yOut, r, g, b, a) => {
    if (a < 28 || dx < 0 || dx >= 27 || yOut < 0 || yOut >= 27) return;
    F.p(dx, yOut, a >= 245 ? rgbStr(r, g, b) : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`, 1, 1);
  };
  for (let sy = 0; sy < FACE_CANVAS_H; sy++) {
    const yOut = dy + sy;
    for (let sx = 0; sx < 10; sx++) {
      const i = (sy * FACE_CANVAS_W + sx) * 4;
      putPx(3 + sx, yOut, data[i], data[i + 1], data[i + 2], data[i + 3]);
    }
    for (let sx = 10; sx < 20; sx++) {
      const i = (sy * FACE_CANVAS_W + sx) * 4;
      putPx(14 + (sx - 10), yOut, data[i], data[i + 1], data[i + 2], data[i + 3]);
    }
    const iL = (sy * FACE_CANVAS_W + 9) * 4;
    const iR = (sy * FACE_CANVAS_W + 10) * 4;
    if (data[iL + 3] >= 28 && data[iR + 3] >= 28) {
      putPx(13, yOut,
        Math.round((data[iL] + data[iR]) * 0.5),
        Math.round((data[iL + 1] + data[iR + 1]) * 0.5),
        Math.round((data[iL + 2] + data[iR + 2]) * 0.5),
        Math.max(data[iL + 3], data[iR + 3]));
    }
  }
  return true;
}

function paintNative1p5HeadAndHair(oCtx, cfg, pal) {
  const {
    skin, hair, headband, faceCol, hs, fem, isHat, headwearStyle, faceStyle,
    useKunioEye, useSoftEye, irisTop, irisBot, blush,
  } = pal;

  const hHi2 = tone(hair, 1.40);
  const hHi  = tone(hair, 1.24);
  const hMid = tone(hair, 1.11);
  const hSh  = tone(hair, 0.80);
  const hDp  = tone(hair, 0.65);

  const skinHi   = warmSkinTone(skin, 1.05);
  const skinEdge = tone(skin, 0.88);
  const skinDeep = tone(skin, 0.72);
  const tipSh    = mixCol(skin, '#966248', 0.17);

  // 1) 3D 头发块（hair_strand / hair_shade / head_top / head_back / head_bottom）严格 27×27 纯像素
  // hair_shade 仅做 6% 轻微层次压暗（原 20% 叠加水彩背光导致后发明显偏深发灰），确保前后发色高度一致！
  const hBackBase = tone(hair, 0.94);
  for (const [key, isShade] of [['hair_strand', false], ['hair_shade', true]]) {
    const T = makeNativeTilePainter(oCtx, key, 27, 27);
    const base = isShade ? hBackBase : hair;
    const dark = isShade ? hSh : hSh;
    const mid  = isShade ? hair : hMid;
    const hi   = isShade ? hMid : hHi;
    T.p(0, 0, base, 27, 27);
    for (const [x, w] of [[0, 4], [5, 5], [11, 4], [16, 6], [23, 4]]) {
      T.p(x, 0, base, w, 27);
      T.p(x + Math.floor(w / 2), 2, mid, Math.max(1, w - 3), 20);
    }
    for (const sx of [4, 10, 15, 22]) T.p(sx, 0, dark, 1, 27);
    for (const [hx, hw, hy] of [[1, 3, 6], [6, 3, 7], [12, 2, 6], [17, 4, 7], [24, 2, 6]]) {
      T.p(hx, hy, hi, hw, 2);
    }
    T.p(0, 25, hSh, 27, 2);
    T.commit();
  }
  {
    const T = makeNativeTilePainter(oCtx, 'head_top', 27, 27);
    T.p(0, 0, hair, 27, 27);
    for (const sx of [5, 11, 16, 22]) T.p(sx, 0, hSh, 1, 27);
    T.p(4, 7, hMid, 19, 5);
    T.p(6, 8, hHi, 5, 2); T.p(13, 9, hHi, 4, 2); T.p(19, 8, hHi, 3, 2);
    T.p(12, 13, hDp, 3, 2);
    T.commit();
  }
  {
    const T = makeNativeTilePainter(oCtx, 'head_back', 27, 27);
    const bl = fem ? 24 : 21;
    T.p(0, 0, skinEdge, 27, 27);
    T.p(0, 0, hair, 27, bl);
    for (const sx of [4, 10, 16, 22]) T.p(sx, 0, hSh, 1, bl);
    for (const [hx, hw, hy] of [[1, 2, 5], [6, 3, 6], [12, 3, 5], [18, 3, 6], [24, 2, 5]]) {
      T.p(hx, hy, hHi, hw, 2);
    }
    T.p(0, bl - 2, hSh, 27, 2);
    T.commit();
  }
  {
    const T = makeNativeTilePainter(oCtx, 'head_bottom', 27, 27);
    T.p(0, 0, skinEdge, 27, 27);
    T.p(7, 7, skinDeep, 13, 13);
    T.commit();
  }

  // 2) head_front (27×27)：宽发束自然收尖 + 断续弧形发丝光 + 贴发 1px 淡暖影 + 修颜渐收鬓角
  {
    const F = makeNativeTilePainter(oCtx, 'head_front', 27, 27);
    F.p(0, 0, skin, 27, 27);
    F.p(5, 13, skinHi, 17, 11);
    F.p(0, 25, skinEdge, 27, 2);

    // 全部 NPC / 关闭动态表情的静态预览：统一使用当前 FaceDNA (~1.5cm/px 20×12) 精绘五官直接烘焙，0 额外 DrawCall！
    if (!cfg?._hasExprOverlay) {
      const bakedModern = !useKunioEye && paintModernNpcFaceInto27(F, cfg, pal);
      if (!bakedModern) {
        const eyeY = 16;
        const eyeH = useSoftEye ? 6 : 5;
        const irisM = mixCol(irisTop, irisBot, 0.5);
        F.p(5, eyeY, '#f8fafd', 2, eyeH);
        F.p(7, eyeY, irisTop, 3, 2);
        F.p(7, eyeY + 2, irisM, 3, eyeH - 3);
        F.p(7, eyeY + eyeH - 1, irisBot, 3, 1);
        F.p(20, eyeY, '#f8fafd', 2, eyeH);
        F.p(17, eyeY, irisTop, 3, 2);
        F.p(17, eyeY + 2, irisM, 3, eyeH - 3);
        F.p(17, eyeY + eyeH - 1, irisBot, 3, 1);
        if (useKunioEye) {
          F.p(5, 13, '#1c1a20', 5, 1);
          F.p(17, 13, '#1c1a20', 5, 1);
        }
        F.p(4, 22, blush, 3, 1);
        F.p(20, 22, blush, 3, 1);
        if (cfg?.glasses && cfg?.ambientNpc) {
          for (const gx of [4, 16]) {
            F.p(gx, 15, faceCol, 7, 1);
            F.p(gx, 22, faceCol, 7, 1);
            F.p(gx, 16, faceCol, 1, 6);
            F.p(gx + 6, 16, faceCol, 1, 6);
          }
          F.p(11, 18, faceCol, 5, 1);
        }
      }
    }

    const mask = new Uint8Array(27 * 27);
    const setH = (x, y, col, w = 1, h = 1) => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const rw = Math.round(w);
      const rh = Math.round(h);
      for (let yy = ry; yy < ry + rh; yy++) {
        for (let xx = rx; xx < rx + rw; xx++) {
          if (xx >= 0 && xx < 27 && yy >= 0 && yy < 27) {
            mask[yy * 27 + xx] = 1;
            F.p(xx, yy, col, 1, 1);
          }
        }
      }
    };

    const drawLock = ({ x0, w, y0 = 0, tipY, lean = 0, toneBase = hair, sheenY = 6, creaseSide = 'L', softTip = true }) => {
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
          setH(xx, y, col);
        }
        if (sheenY > 0 && (y === sheenY || y === sheenY + 1) && curW >= 3) {
          const hlx = lx + 1;
          const hlw = Math.max(1, curW - 2);
          setH(hlx, y, y === sheenY ? hHi : hMid, hlw, 1);
          if (y === sheenY && hlw >= 3) setH(hlx + Math.floor(hlw / 2), y, hHi2, 1, 1);
        }
      }
    };

    const drawSideLocks = (len, innerCurve = true) => {
      for (let y = 0; y < len; y++) {
        const w = !innerCurve ? (y < len - 2 ? 3 : 2)
          : (y < 10 ? 4 : y < len - 3 ? 3 : y < len - 1 ? 2 : 1);
        setH(0, y, hair, w, 1);
        setH(27 - w, y, hair, w, 1);
        if (w >= 2 && y >= 11 && y <= 17) {
          setH(1, y, hMid);
          setH(25, y, hMid);
        }
        if (y === 6 || y === 7) {
          setH(1, y, y === 6 ? hHi : hMid, Math.min(2, w - 1), 1);
          setH(25 - Math.min(1, w - 2), y, y === 6 ? hHi : hMid, Math.min(2, w - 1), 1);
        }
      }
    };

    const fillCrown = (depth = 9) => {
      for (let y = 0; y < depth; y++) {
        const col = y <= 1 ? hDp : (y === 2 ? hSh : hair);
        setH(0, y, col, 27, 1);
      }
    };

    const bangPreset = resolveNativeBangPreset(hs, fem, isHat, cfg?.bangStyle);

    if (bangPreset === 'hat_fem' || bangPreset === 'hat_boy') {
      fillCrown(7);
      drawSideLocks(fem ? 21 : 14, fem);
      drawLock({ x0: 2,  w: 7, tipY: 11, lean:  0.4, toneBase: hair, sheenY: 5, creaseSide: 'R' });
      drawLock({ x0: 10, w: 7, tipY: 12, lean:  0.0, toneBase: hMid, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 18, w: 7, tipY: 11, lean: -0.4, toneBase: hair, sheenY: 5, creaseSide: 'L' });
    } else if (bangPreset === 'boy_crew') {
      fillCrown(7);
      drawSideLocks(11, false);
      drawLock({ x0: 3,  w: 7, tipY: 9, lean:  0.3, toneBase: hair, sheenY: 4, creaseSide: 'R' });
      drawLock({ x0: 10, w: 7, tipY: 8, lean:  0.0, toneBase: hMid, sheenY: 4, creaseSide: 'L' });
      drawLock({ x0: 17, w: 7, tipY: 9, lean: -0.3, toneBase: hair, sheenY: 4, creaseSide: 'L' });
    } else if (bangPreset === 'boy_pomp') {
      fillCrown(6);
      drawSideLocks(14, false);
      setH(3, 5, hair, 21, 2);
      setH(6, 2, hHi, 15, 2);
      setH(3, 7, hSh, 3, 1);
      setH(21, 7, hSh, 3, 1);
    } else if (bangPreset === 'korean_side') {
      fillCrown(9);
      drawSideLocks(24, true);
      drawLock({ x0: 2,  w: 6, tipY: 13, lean: -0.6, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 8,  w: 7, tipY: 12, lean:  1.2, toneBase: hair, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 13, w: 7, tipY: 14, lean:  1.4, toneBase: hMid, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 19, w: 6, tipY: 15, lean:  0.6, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      setH(7, 2, hDp, 1, 6);
    } else if (bangPreset === 'curtain_soft') {
      fillCrown(8);
      drawSideLocks(24, true);
      drawLock({ x0: 2,  w: 6, tipY: 15, lean: -0.5, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 6,  w: 6, tipY: 13, lean: -1.6, toneBase: hMid, sheenY: 5, creaseSide: 'R' });
      drawLock({ x0: 15, w: 6, tipY: 13, lean:  1.6, toneBase: hMid, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 19, w: 6, tipY: 15, lean:  0.5, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      setH(13, 1, hDp, 1, 6);
    } else if (bangPreset === 'idol_wispy') {
      fillCrown(10);
      drawSideLocks(24, true);
      drawLock({ x0: 2,  w: 6, tipY: 15, lean:  0.5, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 8,  w: 6, tipY: 13, lean:  0.8, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 13, w: 7, tipY: 14, lean:  0.6, toneBase: hMid, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 19, w: 6, tipY: 15, lean: -0.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
    } else if (bangPreset === 'bun_doll') {
      fillCrown(10);
      drawSideLocks(23, true);
      drawLock({ x0: 2,  w: 7, tipY: 13, lean:  0.3, toneBase: hair, sheenY: 5, creaseSide: 'R' });
      drawLock({ x0: 10, w: 7, tipY: 13, lean:  0.0, toneBase: hMid, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 18, w: 7, tipY: 13, lean: -0.3, toneBase: hair, sheenY: 5, creaseSide: 'L' });
      setH(3, 13, hair, 2, 2); setH(22, 13, hair, 2, 2);
    } else if (bangPreset === 'boy_sidepart') {
      fillCrown(9);
      drawSideLocks(15, false);
      drawLock({ x0: 2,  w: 6, tipY: 12, lean: -0.6, toneBase: hair, sheenY: 5, creaseSide: 'R' });
      drawLock({ x0: 8,  w: 6, tipY: 12, lean:  1.2, toneBase: hMid, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 13, w: 7, tipY: 14, lean:  1.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 19, w: 6, tipY: 14, lean:  0.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      setH(7, 2, hDp, 1, 6);
    } else if (bangPreset === 'boy_comma') {
      fillCrown(8);
      drawSideLocks(16, true);
      drawLock({ x0: 2,  w: 6, tipY: 14, lean:  0.4, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 6,  w: 6, tipY: 13, lean: -1.2, toneBase: hMid, sheenY: 5, creaseSide: 'R' });
      drawLock({ x0: 14, w: 7, tipY: 14, lean:  1.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 20, w: 5, tipY: 14, lean:  0.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      setH(13, 1, hDp, 1, 6);
    } else if (bangPreset === 'boy_layered') {
      fillCrown(10);
      drawSideLocks(16, true);
      drawLock({ x0: 2,  w: 7, tipY: 14, lean:  0.6, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 9,  w: 7, tipY: 13, lean:  0.8, toneBase: hMid, sheenY: 5, creaseSide: 'L' });
      drawLock({ x0: 15, w: 7, tipY: 14, lean: -0.6, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 20, w: 5, tipY: 14, lean: -0.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
    } else {
      // air_bob 默认女款
      fillCrown(11);
      drawSideLocks(24, true);
      drawLock({ x0: 2,  w: 7, tipY: 14, lean:  0.4, toneBase: hair, sheenY: 6, creaseSide: 'R' });
      drawLock({ x0: 10, w: 7, tipY: 14, lean:  0.0, toneBase: hMid, sheenY: 6, creaseSide: 'L' });
      drawLock({ x0: 18, w: 7, tipY: 14, lean: -0.4, toneBase: hair, sheenY: 6, creaseSide: 'L' });
      setH(3, 13, hair, 2, 3); setH(22, 13, hair, 2, 3);
      setH(3, 16, hair, 1, 1); setH(23, 16, hair, 1, 1);
    }

    // 紧贴每缕发梢正下方 1px 淡暖桃影（和谐立体、绝不发黑）
    for (let x = 2; x <= 24; x++) {
      for (let y = 6; y <= 17; y++) {
        if (mask[y * 27 + x] === 1 && y + 1 < 27 && mask[(y + 1) * 27 + x] === 0) {
          F.p(x, y + 1, tipSh, 1, 1);
        }
      }
    }

    // 独立头饰额前呼应细节（运动发带 / 发卡）与创可贴
    if (headwearStyle === 'sport_band') {
      F.p(0, 2, headband, 27, 3);
      F.p(0, 3, '#f4f6f8', 27, 1);
    } else if (headwearStyle === 'hair_clip') {
      F.p(18, 7, headband, 5, 2);
      F.p(20, 7, '#fff6cc', 2, 1);
    }
    if (faceStyle === 'cheek_bandaid') {
      const ba = faceCol || '#e8e0d0';
      F.p(17, 21, ba, 6, 3);
      F.p(19, 21, '#f8f5ee', 2, 3);
      F.p(17, 23, tone(ba, 0.78), 1, 1);
      F.p(22, 23, tone(ba, 0.78), 1, 1);
    }

    F.commit();
  }

  // 3) head_right & head_left (27×27)：0mm 额角鬓角衔接 + 完整圆角 5×7 手绘像素耳朵
  const frontEdgeLen = hs === 'crew' ? 11 : (isHat ? (fem ? 21 : 14) : (fem ? 23 : 15));
  for (const [key, flip] of [['head_right', false], ['head_left', true]]) {
    const T = makeNativeTilePainter(oCtx, key, 27, 27);
    T.p(0, 0, skin, 27, 27);
    T.p(0, 24, skinEdge, 27, 3);
    for (let x = 0; x < 27; x++) {
      const lx = flip ? 26 - x : x;
      let hLen;
      if (lx <= 3) hLen = frontEdgeLen;
      else if (lx <= 6) hLen = hs === 'crew' ? 11 : (fem ? 18 : 14);
      else if (lx <= 17) hLen = 13; // 完整耳窗 (y=13..20)
      else hLen = 22;
      T.p(x, 0, hair, 1, hLen);
      T.p(x, 0, hDp, 1, 2);
      if (hLen < 24) T.p(x, hLen, tipSh, 1, 1);
      if (hLen > 7 && (lx % 6 === 2 || lx % 6 === 3)) T.p(x, 6, hHi, 1, 2);
      if (lx === 4 || lx === 11 || lx === 19) T.p(x, 2, hSh, 1, Math.max(0, hLen - 3));
    }
    const earX = flip ? 11 : 10;
    T.p(earX, 14, skin, 5, 5);
    T.p(earX + 1, 13, skin, 3, 7);
    T.p(earX + 1, 13, skinHi, 2, 1);
    T.p(earX + 2, 15, skinDeep, 2, 3);
    T.p(earX + 1, 19, skinEdge, 3, 1);
    if (cfg?.glasses) {
      const tStart = flip ? 16 : 0;
      T.p(tStart, 14, '#262b34', 11, 2);
    }
    T.commit();
  }
}

function paintNative1p5Clothing(oCtx, cfg, pal) {
  const {
    id, isSportNpc, topStyle, bottomStyle, shoeStyle, neckStyle, backStyle,
    skin, shirt, sleeve, stripe, pants, shoe, collar, scarf, pack,
  } = pal;

  const shirtHi   = tone(shirt, 1.12);
  const shirtSoft = tone(shirt, 1.05);
  const shirtSh   = tone(shirt, 0.87);
  const shirtDeep = tone(shirt, 0.72);
  const shirtAO   = tone(shirt, 0.60);
  const collarSh  = tone(collar, 0.84);
  const collarHi  = tone(collar, 1.10);
  const stripeSh  = tone(stripe, 0.84);
  const sleeveHi  = tone(sleeve, 1.11);
  const sleeveSh  = tone(sleeve, 0.86);
  const sleeveDeep = tone(sleeve, 0.72);
  const pantsHi   = tone(pants, 1.14);
  const pantsSh   = tone(pants, 0.84);
  const pantsDeep = tone(pants, 0.68);
  const shoeHi    = tone(shoe, 1.16);
  const shoeSh    = tone(shoe, 0.76);
  const skinSh    = tone(skin, 0.84);
  const skinHi    = tone(skin, 1.09);
  const skinDeep  = tone(skin, 0.70);
  const packHi    = tone(pack, 1.22);
  const packSh    = tone(pack, 0.74);

  const isSkirt    = Boolean(cfg?.skirt);
  const isShorts   = Boolean(cfg?.shorts);
  const isLongCoat = Boolean(cfg?.longCoat);

  // 1) 躯干：严格奇数宽 23×29（正中心对称轴 x=11）+ 侧片 14×29 + 顶底 23×14
  const F = makeNativeTilePainter(oCtx, 'torso_front', 23, 29);
  const B = makeNativeTilePainter(oCtx, 'torso_back', 23, 29);
  const S = makeNativeTilePainter(oCtx, 'torso_side', 14, 29);

  const paintTorsoBase = (T) => {
    const w = T.w;
    const h = T.h;
    T.p(0, 0, shirt, w, h);
    T.p(1, 0, shirtHi, w - 2, 2);
    T.p(0, 0, shirtDeep, 1, h);
    T.p(w - 1, 0, shirtDeep, 1, h);
    T.p(1, 2, shirtSh, 1, h - 2);
    T.p(w - 2, 2, shirtSh, 1, h - 2);
    T.p(3, 3, shirtSoft, w - 6, 8);
    T.p(1, 1, shirtAO, 1, 5);
    T.p(w - 2, 1, shirtAO, 1, 5);
    T.p(1, h - 2, shirtSh, w - 2, 2);
    T.p(0, h - 1, shirtDeep, w, 1);
  };
  paintTorsoBase(F);
  paintTorsoBase(B);
  paintTorsoBase(S);

  if (isSportNpc) {
    F.p(7, 0, skin, 9, 3);
    F.p(7, 0, skinSh, 9, 1);
    F.p(6, 0, stripe, 1, 3); F.p(16, 0, stripe, 1, 3);
    F.p(7, 3, stripe, 9, 1);
    if (cfg?.stripeColor) {
      for (const T of [F, B, S]) T.p(0, 9, stripe, T.w, 4);
    }
    B.p(8, 13, stripe, 7, 7); B.p(10, 15, shirt, 3, 3);
  } else if (topStyle === 'sailor') {
    const sCollar = cfg?.collarColor || '#203254';
    const sBow    = cfg?.stripeColor || '#d43a44';
    for (let r = 0; r < 11; r++) {
      const rw = Math.max(3, Math.round(19 - r * 1.45));
      const x0 = Math.floor((23 - rw) / 2);
      F.p(x0 - 1, r + 1, shirtSh, rw + 2, 1);
      F.p(x0, r, sCollar, rw, 1);
    }
    for (let r = 0; r < 6; r++) {
      const w = Math.max(1, 7 - r);
      F.p(Math.floor((23 - w) / 2), r, '#f6f8fc', w, 1);
    }
    F.p(9, 0, skinSh, 5, 1);
    for (let r = 1; r < 10; r++) {
      const rw = Math.max(3, Math.round(19 - r * 1.45));
      const x0 = Math.floor((23 - rw) / 2);
      F.p(x0 + 1, r, '#ffffff');
      F.p(x0 + rw - 2, r, '#ffffff');
      if (r < 9) {
        F.p(x0 + 2, r, tone(sCollar, 1.15));
        F.p(x0 + rw - 3, r, tone(sCollar, 1.15));
      }
    }
    const bowD = tone(sBow, 0.78);
    const bowHi = tone(sBow, 1.24);
    F.p(8, 7, sBow, 7, 2); F.p(8, 9, bowD, 2, 1); F.p(13, 9, bowD, 2, 1);
    F.p(10, 7, bowHi, 3, 2);
    F.p(10, 9, sBow, 1, 5); F.p(12, 9, sBow, 1, 5);
    F.p(9, 12, sBow, 1, 4); F.p(13, 12, sBow, 1, 4);
    F.p(9, 15, bowD); F.p(13, 15, bowD);
    F.p(4, 24, shirtSh, 15, 1);
    B.p(2, 1, shirtSh, 19, 13);
    B.p(3, 0, sCollar, 17, 13);
    B.p(4, 1, '#ffffff', 15, 1);
    B.p(4, 11, '#ffffff', 15, 1);
    B.p(4, 1, '#ffffff', 1, 11);
    B.p(18, 1, '#ffffff', 1, 11);
    B.p(6, 9, tone(sCollar, 1.18), 11, 1);
    for (const T of [F, B, S]) {
      T.p(0, 26, sCollar, T.w, 3);
      T.p(0, 25, '#ffffff', T.w, 1);
    }
  } else if (topStyle === 'varsity') {
    F.p(6, 0, stripe, 11, 3); F.p(7, 0, shirtDeep, 9, 1);
    F.p(6, 2, shirtAO, 11, 1);
    F.p(8, 0, stripe, 7, 1);
    F.p(5, 1, stripe, 1, 2); F.p(17, 1, stripe, 1, 2);
    F.p(10, 3, shirtSh, 3, 23);
    F.p(11, 3, shirtDeep, 1, 23);
    for (const y of [6, 11, 16, 21]) {
      F.p(11, y, '#ffffff');
      F.p(10, y + 1, shirtDeep);
    }
    F.p(15, 7, stripe, 3, 4); F.p(16, 8, shirt, 1, 2);
    for (const [px0, dir] of [[3, 1], [19, -1]]) {
      for (let i = 0; i < 4; i++) {
        F.p(px0 + dir * i, 17 + i, stripe);
        F.p(px0 + dir * i, 18 + i, shirtDeep);
      }
    }
    for (const T of [F, B, S]) {
      T.p(0, 25, shirtDeep, T.w, 4);
      T.p(0, 26, stripe, T.w, 1);
      T.p(0, 28, shirtAO, T.w, 1);
      for (let x = 1; x < T.w; x += 2) T.p(x, 25, shirtSh, 1, 1);
    }
    B.p(5, 7, stripe, 13, 2);
    B.p(7, 10, stripe, 9, 1);
    B.p(9, 13, stripe, 5, 6);
    B.p(10, 14, shirt, 3, 4);
  } else if (topStyle === 'hoodie' || topStyle === 'study_hoodie') {
    const acc = topStyle === 'study_hoodie' ? '#ecc434' : stripe;
    F.p(5, 0, shirtDeep, 13, 4);
    F.p(7, 0, skinSh, 9, 2);
    F.p(6, 3, shirtAO, 11, 1);
    F.p(8, 4, acc, 1, 7); F.p(8, 11, '#f2d068');
    F.p(14, 4, acc, 1, 7); F.p(14, 11, '#f2d068');
    if (topStyle === 'study_hoodie') {
      F.p(9, 7, '#d85c48', 5, 5);
      F.p(10, 6, '#58b468', 3, 1);
      F.p(10, 8, '#fff2b0', 1, 1);
      for (const T of [F, B, S]) T.p(0, 26, acc, T.w, 1);
      B.p(9, 13, acc, 5, 5); B.p(10, 14, shirt, 3, 3);
    }
    F.p(4, 17, shirtSh, 15, 7);
    F.p(6, 17, shirtSoft, 11, 6);
    F.p(5, 17, shirtDeep, 1, 2); F.p(17, 17, shirtDeep, 1, 2);
    F.p(4, 19, shirtDeep, 1, 4); F.p(18, 19, shirtDeep, 1, 4);
    F.p(4, 23, shirtAO, 15, 1);
    F.p(6, 16, shirtHi, 11, 1);
    for (const T of [F, B, S]) {
      T.p(0, 25, shirtSh, T.w, 4);
      for (let x = 0; x < T.w; x += 2) T.p(x, 25, shirtDeep, 1, 4);
    }
    B.p(4, 0, shirtSh, 15, 9);
    B.p(6, 1, shirtHi, 11, 6);
    B.p(5, 9, shirtAO, 13, 1);
    B.p(4, 8, shirtDeep, 15, 1);
  } else if (topStyle === 'cargo_jacket') {
    F.p(8, 0, stripe, 7, 5);
    F.p(9, 0, skinSh, 5, 1);
    F.p(10, 5, shirtDeep, 3, 24);
    F.p(11, 5, shirtAO, 1, 24);
    for (const y of [8, 13, 18, 23]) F.p(11, y, '#d8c89e');
    F.p(1, 15, shirtDeep, 21, 1);
    B.p(1, 15, shirtDeep, 21, 1);
    for (const [px0, py0] of [[2, 7], [15, 7], [2, 18], [15, 18]]) {
      F.p(px0, py0, shirtSh, 6, 6);
      F.p(px0, py0, shirtHi, 6, 2);
      F.p(px0, py0 + 2, shirtAO, 6, 1);
      F.p(px0 + 2, py0 + 1, '#c8b88e', 2, 1);
    }
    B.p(3, 4, shirtSh, 17, 1);
  } else if (topStyle === 'pilot_jacket' || topStyle === 'aero_flight_suit') {
    const drawShearling = (T) => {
      T.p(4, 0, collar, 15, 5);
      for (let x = 4; x < 19; x += 2) {
        T.p(x, 0, collarHi); T.p(x + 1, 2, collarSh); T.p(x, 4, collarSh);
      }
      T.p(5, 5, shirtAO, 13, 1);
    };
    drawShearling(F); drawShearling(B);
    F.p(8, 0, collarSh, 7, 1);
    F.p(10, 5, shirtDeep, 3, 20);
    F.p(11, 5, shirtAO, 1, 20);
    for (let y = 6; y < 24; y += 2) F.p(11, y, '#ecc468');
    F.p(15, 8, topStyle === 'aero_flight_suit' ? '#ecc434' : '#c89248', 5, 3);
    F.p(16, 9, '#f8f2e0', 3, 1);
    if (topStyle === 'aero_flight_suit') {
      F.p(3, 8, '#f2f4f8', 5, 2);
      F.p(5, 7, '#ecc434');
      for (const T of [F, B, S]) T.p(0, 24, '#ecc434', T.w, 2);
      B.p(5, 9, '#ecc434', 13, 2);
      B.p(8, 13, '#f2f4f8', 7, 4);
    }
    for (const px0 of [2, 16]) {
      F.p(px0, 18, shirtSh, 5, 5);
      F.p(px0, 18, shirtHi, 5, 1);
      F.p(px0 + 2, 19, '#e6c068');
    }
    for (const T of [F, B, S]) T.p(0, 26, shirtAO, T.w, 3);
  } else if (topStyle === 'track_zip') {
    F.p(7, 0, stripe, 9, 3);
    for (const T of [F, B, S]) {
      T.p(0, 9, stripe, T.w, 4);
      T.p(0, 10, '#f8fafc', T.w, 2);
    }
    F.p(10, 3, shirtDeep, 3, 26);
    F.p(11, 5, '#f8fafc', 1, 2);
  } else if (topStyle === 'lab_coat') {
    F.p(7, 0, '#e8edf4', 9, 9);
    F.p(8, 0, skinSh, 7, 1);
    F.p(10, 2, '#1f3e70', 3, 2);
    F.p(11, 2, '#3a66a8');
    F.p(10, 4, '#224478', 3, 8);
    F.p(11, 12, '#18325a');
    for (let r = 0; r < 9; r++) {
      const dx = Math.floor(r * 0.45);
      F.p(5 + dx, r, '#cbd4e0', 1, 1);
      F.p(17 - dx, r, '#cbd4e0', 1, 1);
      F.p(6 + dx, r, '#ffffff', 1, 1);
      F.p(16 - dx, r, '#ffffff', 1, 1);
    }
    F.p(10, 12, shirtSh, 2, 17);
    for (const y of [15, 20, 25]) F.p(11, y, '#6a7484');
    F.p(15, 11, '#cbd4e0', 5, 5);
    F.p(15, 12, '#f8fafc', 5, 4);
    F.p(16, 9, '#2d68c4', 1, 3);
    F.p(18, 9, '#d93842', 1, 3);
    F.p(2, 20, shirtSh, 5, 5); F.p(16, 20, shirtSh, 5, 5);
    F.p(2, 20, '#ffffff', 5, 1); F.p(16, 20, '#ffffff', 5, 1);
    B.p(4, 18, shirtSh, 15, 2);
    B.p(5, 18, '#f8fafc', 13, 1);
  } else if (topStyle === 'plaid_shirt') {
    const pStripe = cfg?.stripeColor || tone(shirt, 0.48);
    const darkCross = tone(shirt, 0.52);
    const paintPlaid = (T) => {
      T.p(0, 0, shirt, T.w, T.h);
      for (let y = 0; y < T.h; y += 5) T.p(0, y, pStripe, T.w, 1);
      for (let y = 2; y < T.h; y += 5) T.p(0, y, shirtDeep, T.w, 1);
      for (let x = 0; x < T.w; x += 5) {
        T.p(x, 0, pStripe, 1, T.h);
        for (let y = 0; y < T.h; y += 5) T.p(x, y, darkCross, 1, 1);
      }
      for (let x = 2; x < T.w; x += 5) T.p(x, 0, shirtSh, 1, T.h);
      T.p(0, 0, shirtDeep, 1, T.h); T.p(T.w - 1, 0, shirtDeep, 1, T.h);
    };
    paintPlaid(F); paintPlaid(B); paintPlaid(S);
    F.p(8, 0, '#f8fafc', 7, 5);
    F.p(9, 0, skinSh, 5, 1);
    F.p(7, 0, shirtDeep, 1, 29); F.p(15, 0, shirtDeep, 1, 29);
    F.p(11, 5, shirtDeep, 1, 24);
    for (const y of [8, 13, 18, 23]) F.p(11, y, '#f4f0e8');
  } else if (topStyle === 'windbreaker') {
    for (const T of [F, B, S]) {
      T.p(0, 0, shirtDeep, T.w, 9);
      T.p(2, 1, shirtSh, T.w - 4, 2);
      T.p(0, 9, stripe, T.w, 3);
      T.p(0, 12, shirtAO, T.w, 1);
    }
    F.p(10, 0, '#1a2230', 3, 29);
    F.p(11, 2, '#f8fafc', 1, 2);
    F.p(15, 15, '#1a2230', 5, 1);
    F.p(15, 14, shirtHi, 5, 1);
    F.p(3, 19, '#1a2230', 4, 1);
  } else if (topStyle === 'denim_jacket') {
    F.p(8, 0, stripe, 7, 29);
    F.p(9, 0, skinSh, 5, 2);
    F.p(9, 3, tone(stripe, 0.78), 1, 5); F.p(13, 3, tone(stripe, 0.78), 1, 5);
    F.p(6, 0, shirtDeep, 2, 29); F.p(15, 0, shirtDeep, 2, 29);
    for (const y of [5, 11, 17, 23]) {
      F.p(6, y, '#e6be68'); F.p(16, y, '#e6be68');
    }
    for (const px0 of [1, 18]) {
      F.p(px0, 7, shirtSh, 4, 6);
      F.p(px0, 7, shirtHi, 4, 2);
      F.p(px0 + 1, 8, '#e6be68');
    }
    B.p(0, 6, shirtDeep, 23, 1);
    B.p(6, 6, shirtDeep, 1, 23); B.p(16, 6, shirtDeep, 1, 23);
  } else if (topStyle === 'cable_sweater') {
    F.p(6, 0, shirtDeep, 11, 3);
    F.p(7, 0, skinSh, 9, 1);
    for (let x = 7; x < 16; x += 2) F.p(x, 1, shirtHi, 1, 2);
    const drawBraid = (T, cx, y0, y1) => {
      for (let y = y0; y < y1; y++) {
        const phase = y % 6;
        T.p(cx - 1, y, shirtSh, 1, 1);
        T.p(cx + 2, y, shirtSh, 1, 1);
        if (phase === 0 || phase === 3) {
          T.p(cx, y, shirtHi, 2, 1);
        } else if (phase === 1 || phase === 4) {
          T.p(cx, y, shirtHi); T.p(cx + 1, y, shirtSoft);
        } else {
          T.p(cx, y, shirtSoft); T.p(cx + 1, y, shirtDeep);
        }
      }
    };
    for (const cx of [3, 10, 17]) {
      drawBraid(F, cx, 4, 24);
      drawBraid(B, cx, 3, 24);
    }
    for (const cx of [7, 14]) {
      for (let y = 5; y < 23; y += 3) {
        F.p(cx, y, shirtSh); F.p(cx, y + 1, shirtHi);
        B.p(cx, y, shirtSh); B.p(cx, y + 1, shirtHi);
      }
    }
    drawBraid(S, 6, 4, 24);
    for (const T of [F, B, S]) {
      T.p(0, 24, shirtSh, T.w, 5);
      for (let x = 0; x < T.w; x += 2) T.p(x, 24, shirtDeep, 1, 5);
      T.p(0, 24, shirtAO, T.w, 1);
    }
  } else if (topStyle === 'lilac_knit') {
    F.p(7, 0, stripe, 9, 4);
    F.p(8, 0, skinSh, 7, 1);
    F.p(10, 4, shirtSh, 3, 21);
    for (const y of [7, 12, 17, 22]) {
      F.p(11, y, '#fffef8');
      F.p(11, y + 1, shirtSh);
    }
    for (const px0 of [2, 16]) {
      F.p(px0, 18, shirtSh, 5, 5);
      F.p(px0, 18, stripe, 5, 1);
    }
    for (const T of [F, B, S]) {
      T.p(0, 25, stripe, T.w, 4);
      for (let x = 0; x < T.w; x += 2) T.p(x, 25, stripeSh, 1, 4);
    }
  } else if (topStyle === 'cardigan') {
    const cCol = cfg?.collarColor || '#faf6ee';
    F.p(5, 0, cCol, 13, 3);
    F.p(6, 0, skinSh, 11, 1);
    F.p(4, 1, '#ffffff', 6, 3); F.p(5, 4, '#ffffff', 4, 1);
    F.p(13, 1, '#ffffff', 6, 3); F.p(14, 4, '#ffffff', 4, 1);
    F.p(4, 4, shirtSh, 6, 1); F.p(13, 4, shirtSh, 6, 1);
    F.p(9, 3, cCol, 5, 22);
    F.p(11, 4, tone(cCol, 0.90), 1, 21);
    for (const y of [7, 12, 17, 22]) {
      F.p(10, y, '#6e4022', 2, 2);
      F.p(10, y, '#965c36', 1, 1);
    }
    for (const x of [3, 6, 16, 19]) F.p(x, 5, shirtSh, 1, 20);
    for (const px0 of [2, 16]) {
      F.p(px0, 17, shirtSh, 5, 6);
      F.p(px0 + 1, 18, shirt, 3, 4);
      F.p(px0, 17, shirtHi, 5, 1);
      F.p(px0, 23, shirtDeep, 5, 1);
    }
    for (const T of [F, B, S]) {
      T.p(0, 26, shirtSh, T.w, 3);
      for (let x = 0; x < T.w; x += 2) T.p(x, 26, shirtDeep, 1, 3);
    }
    B.p(5, 0, '#ffffff', 13, 3);
    B.p(6, 3, tone(cCol, 0.90), 11, 1);
    B.p(6, 4, shirtSh, 11, 1);
  } else if (topStyle === 'campus_tee') {
    F.p(7, 0, skin, 9, 3);
    F.p(7, 0, skinSh, 9, 1);
    F.p(6, 0, stripe, 1, 3); F.p(16, 0, stripe, 1, 3);
    F.p(7, 3, stripe, 9, 1);
    F.p(15, 7, stripe, 4, 4);
    F.p(16, 8, shirt, 2, 2);
    B.p(7, 0, stripe, 9, 2);
  } else {
    // 运动背心
    F.p(6, 0, skin, 11, 5);
    F.p(7, 4, skinSh, 9, 1);
    F.p(5, 0, '#d8dce4', 1, 6); F.p(17, 0, '#d8dce4', 1, 6);
    F.p(6, 5, '#d8dce4', 11, 1);
    F.p(0, 0, '#d8dce4', 2, 10); F.p(21, 0, '#d8dce4', 2, 10);
    B.p(7, 0, skinSh, 9, 3);
    B.p(6, 3, '#d8dce4', 11, 1);
  }

  // 动态背包肩带 / 斜挎带 / 校园卡挂绳
  if (backStyle === 'backpack' || backStyle === 'drawstring' || backStyle === 'jetpack') {
    const strapCol = backStyle === 'drawstring' ? '#f2f4f6' : pack;
    const strapHi = backStyle === 'drawstring' ? '#ffffff' : packHi;
    F.p(3, 0, strapCol, 3, 21);
    F.p(17, 0, strapCol, 3, 21);
    F.p(4, 13, strapHi, 1, 2);
    F.p(18, 13, strapHi, 1, 2);
  } else if (backStyle === 'messenger') {
    for (let i = 0; i < 21; i++) {
      const sx0 = Math.min(20, 3 + Math.floor(i * 0.85));
      F.p(sx0, i, packSh, 3, 2);
    }
  }
  if (neckStyle === 'campus_lanyard') {
    for (let r = 0; r < 10; r++) {
      F.p(6 + Math.floor(r * 0.5), r, scarf, 1, 1);
      F.p(16 - Math.floor(r * 0.5), r, scarf, 1, 1);
    }
  }

  F.commit();
  B.commit();
  S.commit();

  // 躯干顶/底 (23×14)
  for (const [k, col] of [['torso_top', shirtHi], ['torso_bot', shirtDeep]]) {
    const T = makeNativeTilePainter(oCtx, k, 23, 14);
    T.p(0, 0, col, 23, 14);
    T.commit();
  }

  // 2) 裤腰/下摆 (23×8 / 14×8)
  const hemBase = isLongCoat ? shirt : pants;
  const hemSh = tone(hemBase, 0.80);
  const hemDeep = tone(hemBase, 0.64);
  for (const [k, w] of [['hem_front', 23], ['hem_back', 23], ['hem_side', 14]]) {
    const H = makeNativeTilePainter(oCtx, k, w, 8);
    H.p(0, 0, hemBase, w, 8);
    H.p(0, 0, isShorts ? '#d8dee8' : hemDeep, w, 2);
    H.p(0, 6, hemSh, w, 2);
    if (k === 'hem_front' && !isLongCoat && !isSkirt && !isShorts) {
      H.p(9, 0, '#c8b482', 5, 2);
      H.p(10, 0, hemDeep, 3, 2);
      H.p(11, 2, hemDeep, 1, 5);
    } else if (k === 'hem_front' && isLongCoat) {
      H.p(10, 0, shirtSh, 2, 8);
      H.p(11, 3, '#6a7484');
    }
    H.commit();
  }

  // 3) 百褶短裙 (23×16 写入完整 skirt_side 槽位，严格匹配 360° 连续百褶裙网格 UV)
  {
    const Sk = makeNativeTilePainter(oCtx, 'skirt_side', 23, 16);
    Sk.p(0, 0, pants, 23, 16);
    Sk.p(0, 0, pantsDeep, 23, 2);
    for (let x = 0; x < 23; x += 4) {
      Sk.p(x, 2, pantsDeep, 1, 14);
      Sk.p(x + 1, 2, pantsHi, 2, 14);
    }
    if (bottomStyle === 'sailor_skirt') {
      Sk.p(0, 12, '#f8fafc', 23, 1);
      Sk.p(0, 14, pantsDeep, 23, 2);
    } else if (bottomStyle === 'plaid_skirt') {
      Sk.p(0, 5, '#ece4d2', 23, 1);
      Sk.p(0, 11, '#ecc434', 23, 1);
      for (let x = 2; x < 23; x += 8) Sk.p(x, 2, '#ece4d2', 1, 14);
      Sk.p(0, 15, pantsDeep, 23, 1);
    } else {
      Sk.p(0, 14, pantsSh, 23, 2);
    }
    Sk.commit();
  }

  // 4) 长褂下摆 (14×18 写入 coat_tail)
  {
    const Ct = makeNativeTilePainter(oCtx, 'coat_tail', 14, 18);
    Ct.p(0, 0, shirt, 14, 18);
    Ct.p(0, 0, shirtSh, 1, 18);
    Ct.p(13, 0, shirtSh, 1, 18);
    Ct.p(3, 5, shirtSh, 8, 7);
    Ct.p(4, 6, shirtHi, 6, 5);
    Ct.p(0, 17, shirtDeep, 14, 1);
    Ct.commit();
  }

  // 5) 双节袖子、裸臂与手
  const paintArm = (key, w, h, hasCuff) => {
    const A = makeNativeTilePainter(oCtx, key, w, h);
    A.p(0, 0, sleeve, w, h);
    if (topStyle === 'plaid_shirt' || cfg?.plaid) {
      const pStripe = cfg?.stripeColor || tone(shirt, 0.48);
      for (let y = 0; y < h; y += 5) A.p(0, y, pStripe, w, 1);
      for (let x = 0; x < w; x += 4) A.p(x, 0, sleeveDeep, 1, h);
    } else {
      A.p(0, 0, sleeveSh, 1, h);
      A.p(w - 1, 0, sleeveDeep, 1, h);
      A.p(2, 1, sleeveHi, Math.max(2, w - 4), 4);
      if (topStyle === 'windbreaker' || topStyle === 'track_zip') A.p(0, 9, stripe, w, 3);
    }
    if (hasCuff) {
      const sCollar = topStyle === 'sailor' ? (cfg?.collarColor || '#203254') : collar;
      const cuff = topStyle === 'varsity' ? shirt : topStyle === 'sailor' ? sCollar : topStyle === 'lilac_knit' ? stripe : sleeveDeep;
      A.p(0, h - 3, cuff, w, 3);
      if (topStyle === 'varsity' || topStyle === 'sailor') A.p(0, h - 2, '#ffffff', w, 1);
    }
    A.commit();
  };
  paintArm('arm_up_f', 7, 18, false);
  paintArm('arm_up_s', 9, 18, false);
  paintArm('arm_lo_f', 7, 12, true);
  paintArm('arm_lo_s', 9, 12, true);
  {
    const At = makeNativeTilePainter(oCtx, 'arm_top', 7, 9);
    At.p(0, 0, sleeveHi, 7, 9);
    At.p(0, 7, sleeve, 7, 2);
    At.commit();
  }
  for (const [key, w, h, wrist] of [
    ['bare_up_f', 7, 18, false],
    ['bare_up_s', 9, 18, false],
    ['bare_lo_f', 7, 12, true],
    ['bare_lo_s', 9, 12, true],
  ]) {
    const Ba = makeNativeTilePainter(oCtx, key, w, h);
    Ba.p(0, 0, skin, w, h);
    Ba.p(0, 0, skinSh, 1, h);
    Ba.p(w - 1, 0, skinSh, 1, h);
    Ba.p(2, 2, skinHi, Math.max(2, w - 4), h - 4);
    if (wrist && id === 13) Ba.p(0, h - 3, '#f2f4f8', w, 2);
    Ba.commit();
  }
  for (const [key, w, h] of [['hand_f', 7, 8], ['hand_s', 8, 8], ['hand_bot', 7, 8]]) {
    const Hn = makeNativeTilePainter(oCtx, key, w, h);
    Hn.p(0, 0, skin, w, h);
    Hn.p(0, 0, skinSh, w, 1);
    Hn.p(0, h - 2, skinSh, w, 2);
    Hn.p(2, h - 1, skinDeep);
    Hn.p(4, h - 1, skinDeep);
    Hn.commit();
  }

  // 6) 大腿 (11×21 / 12×21)、小腿与袜/靴筒 (11×9 / 12×9)
  const bareLower = isSkirt || isShorts;
  for (const [key, w, isSide] of [['thigh_f', 11, false], ['thigh_s', 12, true]]) {
    const Lg = makeNativeTilePainter(oCtx, key, w, 21);
    if (isSkirt) {
      Lg.p(0, 0, skin, w, 21);
      Lg.p(0, 0, '#1f2432', w, 11);
      Lg.p(1, 0, pantsDeep, w - 2, 10);
      Lg.p(0, 11, skinSh, w, 2);
      Lg.p(0, 11, skinSh, 1, 10);
      Lg.p(w - 1, 11, skinSh, 1, 10);
    } else {
      Lg.p(0, 0, pants, w, 21);
      Lg.p(0, 0, pantsSh, 1, 21);
      Lg.p(w - 1, 0, pantsDeep, 1, 21);
      Lg.p(3, 2, pantsHi, w - 6, 13);
      if (isSide && bottomStyle === 'cargo_pants') {
        Lg.p(2, 7, pantsSh, w - 4, 8);
        Lg.p(2, 7, pantsHi, w - 4, 2);
      } else if (isSide && bottomStyle === 'sport_shorts') {
        Lg.p(4, 0, '#d8dee8', 3, 21);
      } else if (bottomStyle === 'jeans') {
        for (let y = 2; y < 19; y += 3) {
          Lg.p(3 + (y % 2), y, pantsHi);
          Lg.p(w - 4, y, pantsSh);
        }
      }
      if (isShorts) Lg.p(0, 18, pantsDeep, w, 3);
    }
    Lg.commit();
  }
  for (const [key, w] of [['shin_f', 11], ['shin_s', 12]]) {
    const Sh = makeNativeTilePainter(oCtx, key, w, 9);
    if (bareLower) {
      Sh.p(0, 0, skin, w, 9);
      Sh.p(0, 0, skinSh, 1, 9);
      Sh.p(w - 1, 0, skinSh, 1, 9);
      Sh.p(3, 1, skinHi, w - 6, 2);
    } else {
      Sh.p(0, 0, pants, w, 9);
      Sh.p(0, 0, pantsSh, 1, 9);
      Sh.p(w - 1, 0, pantsDeep, 1, 9);
      Sh.p(3, 2, pantsHi, w - 6, 2);
      Sh.p(3, 4, pantsSh, w - 6, 1);
    }
    Sh.commit();
  }
  for (const [key, w] of [['cuff_f', 11], ['cuff_s', 12]]) {
    const Cf = makeNativeTilePainter(oCtx, key, w, 9);
    if (shoeStyle === 'boots' || shoeStyle === 'aero_boots') {
      Cf.p(0, 0, isSkirt ? '#f4f6f8' : (isShorts ? skin : pantsSh), w, 4);
      Cf.p(0, 4, shoe, w, 5);
      Cf.p(0, 4, shoeStyle === 'aero_boots' ? '#ecc434' : shoeHi, w, 1);
      Cf.p(0, 8, shoeSh, w, 1);
    } else if (isSkirt) {
      Cf.p(0, 0, '#f4f6f8', w, 9);
      Cf.p(0, 1, bottomStyle === 'sailor_skirt' ? '#263858' : bottomStyle === 'plaid_skirt' ? '#7a2838' : '#3a4a68', w, 1);
      Cf.p(0, 3, bottomStyle === 'sailor_skirt' ? '#263858' : '#b8c0cc', w, 1);
      Cf.p(0, 0, '#d8dee6', 1, 9);
      Cf.p(w - 1, 0, '#c8d0dc', 1, 9);
    } else if (isShorts) {
      Cf.p(0, 0, skin, w, 5);
      Cf.p(0, 5, '#f4f6f8', w, 4);
      Cf.p(0, 5, '#c83846', w, 1);
    } else {
      Cf.p(0, 0, pantsSh, w, 9);
      Cf.p(0, 6, pantsDeep, w, 2);
      Cf.p(1, 6, pantsHi, w - 2, 1);
    }
    Cf.commit();
  }
}

function refineAtlas2xEPXInto(srcCv, dstCv, cfg) {
  const sw = SKIN_ATLAS_SIZE;
  const sh = SKIN_ATLAS_SIZE;
  const dw = SKIN_ATLAS_OUT_SIZE;
  const dh = SKIN_ATLAS_OUT_SIZE;
  if (dstCv.width !== dw) dstCv.width = dw;
  if (dstCv.height !== dh) dstCv.height = dh;

  const oCtx = dstCv.getContext('2d', cfg?.skinReadback ? { willReadFrequently: true } : undefined);
  if (!oCtx) return oCtx;
  oCtx.imageSmoothingEnabled = false;
  oCtx.clearRect(0, 0, dw, dh);

  // (1) 先将 128×128 基底（帽饰/鞋靴/书包/围巾/领口/配件）无损平铺至 256×256，保留全部原配饰细节
  oCtx.drawImage(srcCv, 0, 0, sw, sh, 0, 0, dw, dh);

  // 解析与 paintSkinAtlas 100% 同源的配色与款式参数
  const id = Number(cfg?.hdCharId) || 0;
  const isSportNpc = !cfg?.topStyle && Boolean(cfg?.shortSleeve) && id === 0 && !cfg?.plaid && !cfg?.longCoat;
  const fem = isFeminineOutfit(cfg || {});
  const hs = cfg?.hairStyle || 'short';
  const topStyle = cfg?.topStyle || LEGACY_TOP_STYLES[id] || 'varsity';
  const bottomStyle = cfg?.bottomStyle || (
    cfg?.skirt ? ((id === 4 || id === 5) ? 'sailor_skirt' : 'pleated_skirt')
      : cfg?.shorts ? 'sport_shorts'
        : id === 2 ? 'cargo_pants' : 'straight_pants'
  );
  const shoeStyle = cfg?.shoeStyle || 'sneakers';
  const headwearStyle = cfg?.headwearStyle || (
    (hs === 'cap' || hs === 'bucket' || hs === 'beanie') ? hs
      : hs === 'bob_band' ? 'sport_band'
        : hs === 'bob_clip' ? 'hair_clip'
          : cfg?.showHeadband ? 'kunio_band' : 'none'
  );
  const faceStyle = cfg?.faceStyle || (cfg?.glasses ? 'glasses_square' : 'none');
  const neckStyle = cfg?.neckStyle || (cfg?.scarfColor ? 'scarf' : 'none');
  const backStyle = cfg?.backStyle || (cfg?.backpack ? 'backpack' : 'none');
  const eyeStyle = cfg?.eyeStyle || 'auto';
  const isHat = ['cap', 'bucket', 'beanie', 'beret', 'grad_cap'].includes(headwearStyle);

  const skin = cfg?.skinColor || '#f6cca5';
  const useKunioEye = eyeStyle === 'kunio' || (eyeStyle === 'auto' && id === 13 && !cfg?.wardrobe);
  const useSoftEye = eyeStyle === 'soft' || (eyeStyle === 'auto' && !useKunioEye && fem);
  const blush = mixCol(skin, '#e8787c', useSoftEye ? 0.34 : 0.18);
  const irisTop =
    id === 1 || id === 12 ? '#341e16'
    : id === 4 || id === 11 ? '#1e2440'
    : id === 9 || id === 10 ? '#2e2018'
    : id === 2 || id === 6 ? '#202634'
    : '#1d1c22';
  const irisBot =
    id === 1 || id === 12 ? '#5a3626'
    : id === 4 || id === 11 ? '#3b4876'
    : id === 9 || id === 10 ? '#503828'
    : id === 2 || id === 6 ? '#3a465e'
    : '#353848';

  const shirt = cfg?.shirtColor || cfg?.topColor || '#2d68c4';
  const pal = {
    id, isSportNpc, fem, hs, isHat, topStyle, bottomStyle, shoeStyle, headwearStyle, faceStyle, neckStyle, backStyle,
    useKunioEye, useSoftEye, irisTop, irisBot, blush,
    skin,
    hair: cfg?.hairColor || '#261e1b',
    shirt,
    sleeve: isSportNpc ? shirt : (cfg?.sleeveColor || shirt),
    stripe: cfg?.stripeColor || '#f2f4f8',
    pants: cfg?.pantsColor || cfg?.bottomColor || '#2b3a54',
    shoe: cfg?.shoeColor || '#2d68c4',
    collar: cfg?.collarColor || '#f2e6cf',
    scarf: cfg?.neckColor || cfg?.scarfColor || '#c49054',
    headband: cfg?.headwearColor || cfg?.headbandColor || '#d93842',
    faceCol: cfg?.faceColor || '#242934',
    pack: cfg?.packColor || '#3b4859',
  };

  // (2) 原生 27×27 纯方格像素头部、刘海、发块与圆角耳朵（零 EPX、零模糊、严丝合缝）
  paintNative1p5HeadAndHair(oCtx, cfg, pal);

  // (3) 原生 ~1.5cm 全套 16 款衣服、袖子、腿袜与百褶裙精修重绘（不改款式、奇数 23×29 严格对称）
  paintNative1p5Clothing(oCtx, cfg, pal);

  return oCtx;
}

export function createOrGetPixelSkinTexture(cfg) {
  if (typeof document === 'undefined') return null;
  const sig = buildSkinSignature(cfg);
  if (_SKIN_CACHE.has(sig)) return _SKIN_CACHE.get(sig);
  if (_SKIN_CACHE.size >= MAX_SKIN_CACHE) {
    const firstKey = _SKIN_CACHE.keys().next().value;
    const oldTex = _SKIN_CACHE.get(firstKey);
    oldTex?.dispose?.();
    _SKIN_CACHE.delete(firstKey);
  }
  const scr = ensureScratch128();
  if (!scr.ctx) return null;
  paintSkinAtlas(scr.ctx, cfg);

  const cv = document.createElement('canvas');
  cv.width = SKIN_ATLAS_OUT_SIZE;
  cv.height = SKIN_ATLAS_OUT_SIZE;
  refineAtlas2xEPXInto(scr.cv, cv, cfg);

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _SKIN_CACHE.set(sig, tex);
  return tex;
}

/**
 * 为独立主角 / 3D 预览槽位创建一个专属可变 CanvasTexture（换装/换色就地重绘零显存泄漏）
*/
export function createMutablePixelSkinTexture(cfg) {
  if (typeof document === 'undefined') return null;
  const scr = ensureScratch128();
  if (!scr.ctx) return null;
  paintSkinAtlas(scr.ctx, cfg);

  const cv = document.createElement('canvas');
  cv.width = SKIN_ATLAS_OUT_SIZE;
  cv.height = SKIN_ATLAS_OUT_SIZE;
  const ctx = refineAtlas2xEPXInto(scr.cv, cv, cfg);

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData._canvas = cv;
  tex.userData._ctx = ctx;
  tex.userData._mutableSkin = true;
  return tex;
}

export function updateMutablePixelSkinTexture(tex, cfg) {
  if (!tex || !tex.userData?._canvas) return;
  const scr = ensureScratch128();
  if (!scr.ctx) return;
  paintSkinAtlas(scr.ctx, cfg);
  refineAtlas2xEPXInto(scr.cv, tex.userData._canvas, cfg);
  tex.needsUpdate = true;
}
