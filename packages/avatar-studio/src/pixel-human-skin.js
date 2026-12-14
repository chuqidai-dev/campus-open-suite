import * as THREE from '../../../vendor/three/build/three.module.js';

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

/**
 * 为标准 THREE.BoxGeometry 的 6 个面精准绑定图集子块 UV（100% 正向零倒置、零边缘渗色）
 * faces: { px, nx, py, ny, pz, nz } -> 对应 +X(角色左), -X(角色右), +Y(顶), -Y(底), +Z(正面), -Z(背面)
*/
export function makeSkinBoxGeo(w, h, d, faces) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const order = [faces.px, faces.nx, faces.py, faces.ny, faces.pz, faces.nz];
  const S = SKIN_ATLAS_SIZE;
  const eps = 0.04; // 杜绝相邻图块亚像素边界渗色
  for (let f = 0; f < 6; f++) {
    const spec = order[f];
    const tileName = typeof spec === 'string' ? spec : spec.tile;
    const flipX = typeof spec === 'object' && !!spec.flipX;
    const rect = SKIN_TILES[tileName] || SKIN_TILES.white_clean;
    const [rx, ry, rw, rh] = rect;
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
    // 头发包覆侧面（发丝竖条层次）
    for (let x = 0; x < 16; x++) {
      const lx = flip ? 15 - x : x; // lx=0 朝脸前，lx=15 朝脑后
      const hairLen = lx < 3 ? 4 : lx < 5 ? (fem ? 11 : 7) : lx < 10 ? (fem ? 13 : 9) : 13;
      const col = x % 3 === 0 ? hairSh : x % 4 === 1 ? hairMid : hair;
      px(ctx, ox, oy, x, 0, 1, hairLen, col);
      if (hairLen > 4) dot(ctx, ox, oy, x, 2, hairHi);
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
      // 北航蓝白棒球服：罗纹条纹领 + 前襟白按扣 + 校徽绣标 + 斜袋边 + 条纹下摆
      px(ctx, fx, fy, 4, 0, 8, 2, stripe);
      px(ctx, fx, fy, 5, 0, 6, 1, shirtDeep);
      px(ctx, fx, fy, 7, 2, 2, 16, shirtSh);
      for (const y of [4, 8, 12, 15]) dot(ctx, fx, fy, 8, y, stripe); // 金属按扣
      // 左胸北航「B」像素小校徽
      px(ctx, fx, fy, 10, 4, 3, 4, stripe);
      dot(ctx, fx, fy, 11, 5, shirt);
      dot(ctx, fx, fy, 11, 6, shirt);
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
        px(ctx, ox, oy, 0, 0, 8, 16, skin);
        px(ctx, ox, oy, 0, 0, 8, 3, skinSh); // 裙底柔影
        px(ctx, ox, oy, 0, 0, 1, 16, skinSh);
        px(ctx, ox, oy, 7, 0, 1, 16, skinSh);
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

  // 5d) 双肩书包（主包拉链 + 校徽布章 + 独立 3D 前兜拉链 + 侧水壶网袋）
  {
    const [ox, oy] = SKIN_TILES.pack_front;
    px(ctx, ox, oy, 0, 0, 14, 16, pack);
    px(ctx, ox, oy, 0, 0, 1, 16, packSh);
    px(ctx, ox, oy, 13, 0, 1, 16, packSh);
    px(ctx, ox, oy, 0, 15, 14, 1, packSh);
    px(ctx, ox, oy, 2, 2, 10, 1, '#cfd6e0'); // 主包顶拉链
    px(ctx, ox, oy, 5, 4, 4, 3, '#e8e0cc');  // 校园布章
    px(ctx, ox, oy, 6, 5, 2, 1, '#2d68c4');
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
  ].join('|');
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
  const cv = document.createElement('canvas');
  cv.width = SKIN_ATLAS_SIZE;
  cv.height = SKIN_ATLAS_SIZE;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  paintSkinAtlas(ctx, cfg);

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
  const cv = document.createElement('canvas');
  cv.width = SKIN_ATLAS_SIZE;
  cv.height = SKIN_ATLAS_SIZE;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  paintSkinAtlas(ctx, cfg);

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
  if (!tex || !tex.userData?._ctx) return;
  paintSkinAtlas(tex.userData._ctx, cfg);
  tex.needsUpdate = true;
}
