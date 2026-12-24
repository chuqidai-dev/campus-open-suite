import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from '../../art-engine/src/campus-uniforms.js';
import {
  attach3DFaceAndEmote,
  updateAllCampus3DEmotes,
  mapEmojiPoseToExpr,
} from './nekketsu-3d-expressions.js';
export { updateAllCampus3DEmotes };
import {
  PIXEL_FEELING_ACTIONS,
  applyAliveIdlePose,
  enhanceStridePose,
  applyFeelingActionPose,
  applyParametricEmotionPosture,
  applyExprImpulseOverlay,
  smoothRigPoseTransition,
  updateRigSecondaryMotion,
  resetSecondaryRigPose,
  createDefaultBodyDNA,
  BODY_DNA_PRESETS,
  normalizeBodyDNA,
  applyBodyDNA,
} from './pixel-rig-motion.js';
export {
  PIXEL_FEELING_ACTIONS,
  applyAliveIdlePose,
  enhanceStridePose,
  applyFeelingActionPose,
  applyParametricEmotionPosture,
  applyExprImpulseOverlay,
  smoothRigPoseTransition,
  updateRigSecondaryMotion,
  resetSecondaryRigPose,
  createDefaultBodyDNA,
  BODY_DNA_PRESETS,
  normalizeBodyDNA,
  applyBodyDNA,
};
import {
  SKIN_ATLAS_SIZE,
  SKIN_TILES,
  makeSkinBoxGeo,
  createOrGetPixelSkinTexture,
  createMutablePixelSkinTexture,
  updateMutablePixelSkinTexture,
} from './pixel-human-skin.js';
import { applyDiyAvatarToHuman } from './pixel-diy-creator.js';
import {
  resolveCharacterCfgFromWardrobe,
  wardrobeFromLegacyOutfit,
} from './wardrobe-catalog.js';
import {
  createRideableVehicleMesh,
  setParkedBikeHidden,
} from '../../world-kits/src/campus-bikes.js';
import {
  createDrivableCarMesh,
  setParkedCarHidden,
  getCarKindMeta,
} from '../../world-kits/src/campus-cars.js';
import {
  isActionKeyActive,
  matchesBind,
  getBind,
  getMoveDirByCode,
  resolveEventKeyCode,
} from '../../art-engine/src/campus-keybinds.js';

/**
 * Campus Open Suite v6.1 高精度分节低模 3D 角色与全场地真实运动互动系统
 * - 1:1 真实人体身高（~1.75m）：圆润塑形头+脖子+耳朵+分层发型/帽饰、收腰条纹/拼接上衣+双肩书包背带、
 * 双节大臂/肘关节/小臂与手、短裤/长裤+膝关节/小腿/运动袜+白底双色球鞋；
 * - 全场地真实互动：
 * 1. 大足球场（6 球员 + 2 守门员 + 纹理足球）：真实盘带推进、逼抢、摆腿传球/射门弧线、门将移动扑救与开大脚；
 * 2. 两片五人制小足球场（各 4 球员 + 纹理足球）：东西向真实传切盘带与射门互动；
 * 3. 两片蓝灰篮球场（各 3 球员 + 条纹橙篮球）：手地同步拍球运球、胸前传球、起跳投篮抛物线进筐刷网与抢板回传；
 * 4. 两片排球场（各 2v2 共 4 名选手 + 蓝黄白三色排球）：一传双手垫球、二传头上托球、网前起跳扣杀与双臂拦网，全程空中无落地对打；
 * 5. 航空蓝跑道 4 名慢跑者（真实屈肘屈膝奔跑）+ 西看台 6 名屈膝观战同学（随大场足球转头欢呼）。
*/

// 30 色校园水彩和谐色卡（3 行 × 10 列，大地图着装与热血大厅共用，无自由取色板）
export const CAMPUS_COLOR_PALETTE = [
  // Row 1: 深色与中性色系
  '#1f1d20', '#3a3d46', '#6c727e', '#b8bec8', '#f2f4f6', '#e8e0d0', '#c4b496', '#8c6a4a', '#5a3822', '#382318',
  // Row 2: 暖色与自然色系
  '#7a2838', '#c83846', '#d85c48', '#d87a8c', '#d4682c', '#a66c38', '#d8a848', '#ecc434', '#5a6b42', '#426b54',
  // Row 3: 冷色与蓝紫色系
  '#4f9c7a', '#3a8a9c', '#8cb8d8', '#5c8ab8', '#2d68c4', '#263c68', '#4e4a84', '#7e64b0', '#b496d4', '#8a5478',
];

// ========================
// 14 套校园像素穿搭总表（前 13 套校园原创 + 第 14 套热血原版国夫，与 第 0..13 行严格 1:1 对应）
// ========================
export const CAMPUS_13_OUTFITS = [
  {
    hdCharId: 0,
    id: 'buaa_varsity',
    cfg: {
      hdCharId: 0, hairStyle: 'cap', hairColor: '#261e1b', capColor: '#2d68c4', beanieColor: '#d45828',
      shirtColor: '#2d68c4', sleeveColor: '#f2f4f8', stripeColor: '#f2f4f8',
      pantsColor: '#2b3a54', shoeColor: '#2d68c4',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#d93842',
      backpack: false, packColor: '#3b4859',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 1,
    id: 'pigtail_hoodie',
    cfg: {
      hdCharId: 1, hairStyle: 'pigtails', hairColor: '#6e3b24', capColor: '#c83846', beanieColor: '#c83846',
      shirtColor: '#c83846', sleeveColor: '', stripeColor: '#f4ece4',
      pantsColor: '#2c3858', shoeColor: '#c83846',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#c83846',
      backpack: false, packColor: '#3b4859',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 2,
    id: 'bucket_cargo',
    cfg: {
      hdCharId: 2, hairStyle: 'bucket', hairColor: '#2c241e', capColor: '#b49e72', beanieColor: '#b49e72',
      shirtColor: '#5a6b42', sleeveColor: '', stripeColor: '#c8b88e',
      pantsColor: '#9c8c68', shoeColor: '#5c4330',
      skirt: false, longCoat: false, glasses: true, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#b49e72',
      backpack: false, packColor: '#4c563a',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 3,
    id: 'pilot_beanie',
    cfg: {
      hdCharId: 3, hairStyle: 'beanie', hairColor: '#302218', capColor: '#d45828', beanieColor: '#d45828',
      shirtColor: '#6e442c', sleeveColor: '', stripeColor: '#a6744e',
      pantsColor: '#3b2a20', shoeColor: '#523828',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#f2e6cf', scarfColor: '', headbandColor: '#d45828',
      backpack: false, packColor: '#4a3528',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 4,
    id: 'ponytail_sailor',
    cfg: {
      hdCharId: 4, hairStyle: 'ponytail', hairColor: '#1f1c20', capColor: '#263858', beanieColor: '#263858',
      shirtColor: '#a4cce8', sleeveColor: '', stripeColor: '#d9444c',
      pantsColor: '#263654', shoeColor: '#2a3242',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '#263858', scarfColor: '', headbandColor: '#d9444c',
      backpack: false, packColor: '#354054',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 5,
    id: 'cheer_tracksuit',
    cfg: {
      hdCharId: 5, hairStyle: 'bob_band', hairColor: '#241d1a', capColor: '#284fa4', beanieColor: '#d93842',
      shirtColor: '#ecc434', sleeveColor: '', stripeColor: '#284fa4',
      pantsColor: '#284fa4', shoeColor: '#284fa4',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#d93842',
      backpack: false, packColor: '#354054',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 6,
    id: 'labcoat_scholar',
    cfg: {
      hdCharId: 6, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#3868b0', beanieColor: '#3868b0',
      shirtColor: '#f2f4f6', sleeveColor: '', stripeColor: '#3868b0',
      pantsColor: '#363c48', shoeColor: '#242830',
      skirt: false, longCoat: true, glasses: true, plaid: false,
      collarColor: '#3868b0', scarfColor: '', headbandColor: '#3868b0',
      backpack: false, packColor: '#353c48',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 7,
    id: 'plaid_backpack',
    cfg: {
      hdCharId: 7, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#3a78c4', beanieColor: '#3a78c4',
      shirtColor: '#3a78c4', sleeveColor: '', stripeColor: '#e4eefc',
      pantsColor: '#2e4060', shoeColor: '#2a3242',
      skirt: false, longCoat: false, glasses: false, plaid: true,
      collarColor: '', scarfColor: '', headbandColor: '#3a78c4',
      backpack: true, packColor: '#323842',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 8,
    id: 'crew_windbreaker',
    cfg: {
      hdCharId: 8, hairStyle: 'crew', hairColor: '#1d1b1e', capColor: '#2b3e58', beanieColor: '#2b3e58',
      shirtColor: '#2b3e58', sleeveColor: '#1e2838', stripeColor: '#e6ebf0',
      pantsColor: '#242c38', shoeColor: '#222832',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#e6ebf0',
      backpack: false, packColor: '#2e3540',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 9,
    id: 'denim_layered',
    cfg: {
      hdCharId: 9, hairStyle: 'short', hairColor: '#5a3a24', capColor: '#7ca4cc', beanieColor: '#7ca4cc',
      shirtColor: '#7ca4cc', sleeveColor: '', stripeColor: '#f0ede4',
      pantsColor: '#dcd5c4', shoeColor: '#58524c',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#7ca4cc',
      backpack: false, packColor: '#526072',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 10,
    id: 'bun_scarf',
    cfg: {
      hdCharId: 10, hairStyle: 'bun', hairColor: '#523420', capColor: '#c49054', beanieColor: '#c49054',
      shirtColor: '#ede6d8', sleeveColor: '', stripeColor: '',
      pantsColor: '#5c8ab8', shoeColor: '#6e4e36',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '#c49054', headbandColor: '#c49054',
      backpack: false, packColor: '#6c5a48',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 11,
    id: 'lilac_longhair',
    cfg: {
      hdCharId: 11, hairStyle: 'long', hairColor: '#221e26', capColor: '#b496d4', beanieColor: '#b496d4',
      shirtColor: '#b496d4', sleeveColor: '', stripeColor: '#ebe2f7',
      pantsColor: '#383a44', shoeColor: '#3a3648',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#b496d4',
      backpack: false, packColor: '#484056',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 12,
    id: 'caramel_cardigan',
    cfg: {
      hdCharId: 12, hairStyle: 'bob_clip', hairColor: '#5a341e', capColor: '#a66c38', beanieColor: '#a66c38',
      shirtColor: '#a66c38', sleeveColor: '', stripeColor: '#f5f1e6',
      pantsColor: '#2c4260', shoeColor: '#543826',
      skirt: true, shorts: false, sleeveless: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#f5f1e6', scarfColor: '', headbandColor: '#f2cf78',
      backpack: true, packColor: '#c8a878',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 13,
    id: 'classic_kunio',
    cfg: {
      hdCharId: 13, hairStyle: 'pompadour', hairColor: '#1f1d20', capColor: '#1f1d20', beanieColor: '#1f1d20',
      shirtColor: '#22242a', sleeveColor: '', stripeColor: '',
      pantsColor: '#f2f4f6', shoeColor: '#22242a',
      skirt: false, shorts: true, sleeveless: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#c83846',
      backpack: false, packColor: '#353a44',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
];

function normHexColor(hex) {
  if (!hex || typeof hex !== 'string') return '';
  const m = hex.trim().match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return '';
  const raw = m[1].toLowerCase();
  return '#' + (raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw);
}

export function getCampusOutfitDefaultColors(hdCharId = 0) {
  const n = CAMPUS_13_OUTFITS.length;
  const idx = (((Number(hdCharId) || 0) % n) + n) % n;
  const cfg = CAMPUS_13_OUTFITS[idx].cfg;
  const isHat = cfg.hairStyle === 'cap' || cfg.hairStyle === 'bucket' || cfg.hairStyle === 'beanie';
  const headColor = isHat ? (cfg.hairStyle === 'beanie' ? cfg.beanieColor : cfg.capColor) : cfg.hairColor;
  return {
    hairColor: normHexColor(headColor),
    shirtColor: normHexColor(cfg.shirtColor),
    pantsColor: normHexColor(cfg.pantsColor),
  };
}

export function getCampusOutfitById(hdCharId = 0) {
  const n = CAMPUS_13_OUTFITS.length;
  const idx = (((Number(hdCharId) || 0) % n) + n) % n;
  return { ...CAMPUS_13_OUTFITS[idx].cfg };
}

/**
 * 统一构造 13 套角色穿搭（支持头发/帽、上衣、下装自由换色，3D 方块小人与 2D 热血小人 1:1 实时同步）
*/
export function buildCampusOutfit(hdCharId = 0, custom = {}) {
  if (hdCharId && typeof hdCharId === 'object') {
    return resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(hdCharId));
  }
  if (custom && (custom.wardrobe || custom.topStyle || custom.headwearStyle || custom.bottomStyle || custom.shoeStyle || custom.faceStyle || custom.neckStyle || custom.backStyle)) {
    return resolveCharacterCfgFromWardrobe(custom.wardrobe || wardrobeFromLegacyOutfit({ hdCharId, ...custom }));
  }
  const base = getCampusOutfitById(hdCharId);
  const defs = getCampusOutfitDefaultColors(base.hdCharId);
  const isHat = base.hairStyle === 'cap' || base.hairStyle === 'bucket' || base.hairStyle === 'beanie';

  const reqHair = normHexColor(custom.customHairColor);
  const reqShirt = normHexColor(custom.customShirtColor);
  const reqPants = normHexColor(custom.customPantsColor);

  const customHairColor = reqHair && reqHair !== defs.hairColor ? reqHair : '';
  const customShirtColor = reqShirt && reqShirt !== defs.shirtColor ? reqShirt : '';
  const customPantsColor = reqPants && reqPants !== defs.pantsColor ? reqPants : '';

  const out = {
    ...base,
    customHairColor,
    customShirtColor,
    customPantsColor,
  };
  if (customHairColor) {
    if (isHat) {
      out.capColor = customHairColor;
      out.beanieColor = customHairColor;
    } else {
      out.hairColor = customHairColor;
    }
  }
  if (customShirtColor) {
    out.shirtColor = customShirtColor;
    // 除 #1 标志性白袖棒球服外，其余上衣换色时袖子随上衣主色自然明暗联动
    if (base.hdCharId !== 0) out.sleeveColor = '';
  }
  if (customPantsColor) {
    out.pantsColor = customPantsColor;
  }
  return out;
}

function resolveModularVisualSlots(cfg = {}) {
  const hs = cfg.hairStyle || 'short';
  const hasExplicitHeadwear = typeof cfg.headwearStyle === 'string' && cfg.headwearStyle !== '';
  let hair = hs;
  let headwear = hasExplicitHeadwear ? cfg.headwearStyle : 'none';
  if (!hasExplicitHeadwear) {
    if (hs === 'cap' || hs === 'bucket' || hs === 'beanie') { hair = 'short'; headwear = hs; }
    else if (hs === 'bob_band') { hair = 'bob'; headwear = 'sport_band'; }
    else if (hs === 'bob_clip') { hair = 'bob'; headwear = 'hair_clip'; }
    else if (cfg.showHeadband && (hs === 'spiky' || hs === 'pompadour')) { headwear = 'kunio_band'; }
  } else {
    if (hair === 'cap' || hair === 'bucket' || hair === 'beanie') hair = 'short';
    else if (hair === 'bob_band' || hair === 'bob_clip') hair = 'bob';
  }
  const face = typeof cfg.faceStyle === 'string' && cfg.faceStyle !== ''
    ? cfg.faceStyle
    : (cfg.glasses ? 'glasses_square' : 'none');
  const neck = typeof cfg.neckStyle === 'string' && cfg.neckStyle !== ''
    ? cfg.neckStyle
    : (cfg.scarfColor ? 'scarf' : 'none');
  const back = typeof cfg.backStyle === 'string' && cfg.backStyle !== ''
    ? cfg.backStyle
    : (cfg.backpack ? 'backpack' : 'none');
  const topStyle = cfg.topStyle || (Number(cfg.hdCharId) === 3 ? 'pilot_jacket' : '');
  const hasCrownHat = headwear === 'cap' || headwear === 'bucket' || headwear === 'beanie' || headwear === 'beret' || headwear === 'grad_cap';
  return { hair, headwear, face, neck, back, topStyle, hasCrownHat };
}

export const OUTFIT_DEFAULTS = { ...CAMPUS_13_OUTFITS[0].cfg };

// ========================
// 纹理小工具（足球五边形、篮球筋线）
// ========================
function createSoccerBallTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f5f7f8';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#1d2229';
  const spots = [
    [16, 16], [48, 14], [80, 16], [112, 14],
    [32, 34], [64, 32], [96, 34],
    [16, 50], [48, 52], [80, 50], [112, 52],
  ];
  for (const [x, y] of spots) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * 8.5, py = y + Math.sin(a) * 8.5;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBasketballTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#d96624';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(128, 32); ctx.stroke();
  for (const x of [0, 32, 64, 96]) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 64); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(32, 32, 18, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(96, 32, 18, 0, Math.PI * 2); ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolleyballTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  // 经典 FIVB 蓝/黄/白三色拼接排球纹样
  ctx.fillStyle = '#f5f7f9';
  ctx.fillRect(0, 0, 128, 64);
  for (let x = -64; x < 192; x += 24) {
    ctx.fillStyle = '#225fb8';
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 9, 0); ctx.lineTo(x + 33, 64); ctx.lineTo(x + 24, 64);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.moveTo(x + 12, 0); ctx.lineTo(x + 20, 0); ctx.lineTo(x + 44, 64); ctx.lineTo(x + 36, 64);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(24, 36, 56, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(128, 32); ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTennisRacket() {
  const g = new THREE.Group();
  const matGrip = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.8 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0xd94b38, roughness: 0.4, metalness: 0.25 });
  const matStr = new THREE.MeshStandardMaterial({
    color: 0xf4f6f0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.7,
  });
  // 沿 +Y 由握柄向上至拍头搭建
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 6), matGrip);
  handle.position.y = 0.06;
  const throatL = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.16, 5), matFrame);
  throatL.position.set(-0.045, 0.24, 0); throatL.rotation.z = 0.26;
  const throatR = throatL.clone();
  throatR.position.x = 0.045; throatR.rotation.z = -0.26;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 6, 14), matFrame);
  hoop.scale.set(0.84, 1.15, 1.0);
  hoop.position.y = 0.46;
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.138, 12), matStr);
  strings.scale.set(0.82, 1.12, 1.0);
  strings.position.y = 0.46;
  g.add(handle, throatL, throatR, hoop, strings);
  // Rx(+2.0 rad ≈ 115°)：将 +Y 拍头映射至前臂局部 (0, -0.42, +0.91)，
  // 跑动时顺手朝前 (+Z)，准备与挥拍姿势下拍头自然斜上朝向球网、拍面正迎网球
  g.rotation.x = 2.0;
  g.position.set(0, -0.02, 0.02);
  return g;
}

// ========================
// 1:1 校园比例可爱体素方块 3D 小人几何缓存（v34：精准 1.650m 身高 + 4.1 头身匀称可爱比例，完美契合 1.61m 单车与 1.22m 跑道）
// 1 体素单位 u = 0.055m → 总高 30.0u = 1.650m（腿长 11.6u=0.638m / 躯干 10.2u=0.561m / 头+发 8.2u=0.451m），
// 肩宽 10.39u = 0.571m（贴近 0.55m 车把），头宽 6.2u = 0.341m（含发 0.385m），全平正交体素 + 无痕双节弯曲肘/膝关节
// ========================
const U = 0.055;
let _HUMAN_GEO = null;
function getHumanGeos() {
  if (_HUMAN_GEO) return _HUMAN_GEO;
  const uni = (w, h, d, tile) =>
    makeSkinBoxGeo(w, h, d, { px: tile, nx: tile, py: tile, ny: tile, pz: tile, nz: tile });

  _HUMAN_GEO = {
    // 躯干：6.4u 宽(0.352m) × 10.2u 高(0.561m) × 3.8u 厚(0.209m) —— 2× 高密 16×20 像素服装贴图
    torsoUpper: makeSkinBoxGeo(6.4 * U, 7.9 * U, 3.8 * U, {
      px: 'torso_side', nx: 'torso_side', py: 'torso_top', ny: 'torso_bot', pz: 'torso_front', nz: 'torso_back',
    }),
    torsoHem: makeSkinBoxGeo(6.4 * U, 2.3 * U, 3.8 * U, {
      px: 'hem_side', nx: 'hem_side', py: 'torso_bot', ny: 'torso_bot', pz: 'hem_front', nz: 'hem_back',
    }),
    bandChest:  uni(5.0 * U, 1.15 * U, 0.25 * U, 'white_clean'),
    placket:    uni(0.8 * U, 5.6 * U, 0.25 * U, 'white_clean'),
    neckBox:    uni(2.6 * U, 0.8 * U, 2.6 * U, 'neck_tex'),
    // 头部：6.2u 宽(0.341m) × 6.3u 高(0.347m) × 5.8u 深(0.319m) —— 16×16 精细五官 + 刘海 + 像素侧耳
    headBox: makeSkinBoxGeo(6.2 * U, 6.3 * U, 5.8 * U, {
      px: 'head_right', nx: 'head_left', py: 'head_top', ny: 'head_bottom', pz: 'head_front', nz: 'head_back',
    }),
    // 13 套北航校园纯正体素 3D 发型/帽饰（齐边方头方案：零 T 字外扩屋檐 + 饱满方圆头高比 + 完整露出手绘侧耳）
    hairTop: makeSkinBoxGeo(6.26 * U, 0.68 * U, 5.86 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    hairSide:   uni(0.9 * U, 2.2 * U, 3.0 * U, 'hair_shade'),
    hairBack:   uni(6.26 * U, 6.25 * U, 1.55 * U, 'hair_shade'),
    // 寸头体素短顶
    crewTop: makeSkinBoxGeo(6.24 * U, 0.44 * U, 5.84 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    crewSide:   uni(0.9 * U, 1.8 * U, 2.8 * U, 'hair_shade'),
    crewBack:   uni(6.24 * U, 5.15 * U, 1.45 * U, 'hair_shade'),
    // 双马尾体素发束
    pigtailTie: uni(1.0 * U, 1.0 * U, 1.2 * U, 'headband_solid'),
    pigtailDrop:uni(1.8 * U, 5.4 * U, 2.0 * U, 'hair_strand'),
    // 高马尾体素发束
    ponyKnot:   uni(1.8 * U, 1.5 * U, 1.5 * U, 'headband_solid'),
    ponyTail:   uni(2.2 * U, 6.8 * U, 2.0 * U, 'hair_strand'),
    // 高丸子头体素发髻
    bunBall:    uni(3.2 * U, 2.7 * U, 3.0 * U, 'hair_strand'),
    // 齐肩短发（齐平发顶 + 耳后垂发，露出可爱手绘像素耳）
    bobBack:    uni(6.26 * U, 7.35 * U, 1.6 * U, 'hair_shade'),
    bobSide:    uni(0.9 * U, 5.8 * U, 2.8 * U, 'hair_shade'),
    hairClip:   uni(1.7 * U, 0.55 * U, 0.45 * U, 'headband_solid'),
    bandSport:  uni(7.12 * U, 0.90 * U, 6.62 * U, 'accent_band'),
    bandWhite:  uni(7.20 * U, 0.30 * U, 6.70 * U, 'white_clean'),
    // 渔夫帽体素帽冠+360°宽檐
    bucketCrown: makeSkinBoxGeo(6.8 * U, 2.1 * U, 6.4 * U, {
      px: 'bucket_crown', nx: 'bucket_crown', py: 'bucket_brim', ny: 'bucket_crown', pz: 'bucket_crown', nz: 'bucket_crown',
    }),
    bucketBand: uni(7.0 * U, 0.55 * U, 6.6 * U, 'bucket_band'),
    bucketBrim: makeSkinBoxGeo(9.0 * U, 0.55 * U, 8.6 * U, {
      px: 'bucket_band', nx: 'bucket_band', py: 'bucket_brim', ny: 'bucket_brim', pz: 'bucket_band', nz: 'bucket_band',
    }),
    // 国夫刺猬头体素尖簇
    spikeMain:  uni(1.7 * U, 1.8 * U, 1.9 * U, 'hair_strand'),
    spikeSide:  uni(1.5 * U, 1.5 * U, 1.7 * U, 'hair_strand'),
    // 热血原版飞机头体素前顶
    pompTop: makeSkinBoxGeo(6.26 * U, 1.45 * U, 6.0 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    // 长发体素垂发
    longBack:   uni(6.26 * U, 10.25 * U, 1.7 * U, 'hair_shade'),
    longSide:   uni(0.9 * U, 7.2 * U, 2.9 * U, 'hair_shade'),
    // 鸭舌帽体素帽冠+白前贴+帽檐+帽下完整无缝后发与鬓角
    capCrown: makeSkinBoxGeo(6.8 * U, 2.1 * U, 6.4 * U, {
      px: 'cap_side', nx: 'cap_side', py: 'cap_brim', ny: 'cap_side', pz: 'cap_front', nz: 'cap_side',
    }),
    capFrontW:  uni(3.8 * U, 1.3 * U, 0.35 * U, 'white_clean'),
    capBrim:    uni(6.0 * U, 0.60 * U, 2.4 * U, 'cap_brim'),
    capBackHair:uni(6.7 * U, 5.2 * U, 1.8 * U, 'hair_shade'),
    capSideHair:uni(1.0 * U, 2.5 * U, 4.6 * U, 'hair_shade'),
    // 毛线帽体素卷边+帽顶+绒球
    beanieCuff: uni(7.1 * U, 1.3 * U, 6.6 * U, 'beanie_cuff'),
    beanieTop:  uni(6.4 * U, 2.1 * U, 6.0 * U, 'beanie_top'),
    beaniePom:  uni(1.5 * U, 1.5 * U, 1.5 * U, 'beanie_pom'),
    // 热血额带
    headband:   uni(6.4 * U, 0.70 * U, 6.0 * U, 'headband_solid'),
    headbandTail: uni(0.7 * U, 0.45 * U, 2.2 * U, 'headband_solid'),
    // 体素方框眼镜（#2, #6）
    glBarH:     uni(2.15 * U, 0.28 * U, 0.28 * U, 'glasses_tex'),
    glBarV:     uni(0.28 * U, 1.95 * U, 0.28 * U, 'glasses_tex'),
    glBridge:   uni(0.95 * U, 0.28 * U, 0.28 * U, 'glasses_tex'),
    glTemple:   uni(0.26 * U, 0.28 * U, 3.4 * U, 'glasses_tex'),
    // 领口/毛领、围巾、白大褂下摆、百褶短裙
    collarWrap: uni(6.7 * U, 1.15 * U, 4.3 * U, 'collar_tex'),
    collarTie:  uni(1.8 * U, 2.2 * U, 0.38 * U, 'collar_tex'),
    scarfWrap:  uni(6.9 * U, 1.75 * U, 4.7 * U, 'scarf_tex'),
    scarfTail:  uni(1.8 * U, 4.1 * U, 0.75 * U, 'scarf_tex'),
    plaidH:     uni(6.55 * U, 0.55 * U, 0.22 * U, 'white_clean'),
    plaidV:     uni(0.55 * U, 7.6 * U, 0.22 * U, 'white_clean'),
    coatSide:   uni(2.72 * U, 4.6 * U, 3.85 * U, 'coat_tail'),
    coatBack:   uni(6.5 * U, 4.6 * U, 0.80 * U, 'coat_tail'),
    skirtBody: makeSkinBoxGeo(6.9 * U, 4.15 * U, 4.4 * U, {
      px: 'skirt_side', nx: 'skirt_side', py: 'hem_front', ny: 'hem_front', pz: 'skirt_side', nz: 'skirt_side',
    }),
    skirtWaist: makeSkinBoxGeo(6.82 * U, 1.05 * U, 4.32 * U, {
      px: 'hem_side', nx: 'hem_side', py: 'hem_front', ny: 'hem_front', pz: 'hem_front', nz: 'hem_back',
    }),
    skirtPelvis: makeSkinBoxGeo(5.60 * U, 1.45 * U, 2.90 * U, {
      px: 'hem_side', nx: 'hem_side', py: 'hem_front', ny: 'hem_front', pz: 'hem_front', nz: 'hem_back',
    }),
    skirtPanelFB: makeSkinBoxGeo(6.96 * U, 4.55 * U, 0.40 * U, {
      px: 'skirt_side', nx: 'skirt_side', py: 'hem_front', ny: 'skirt_side', pz: 'skirt_side', nz: 'skirt_side',
    }),
    skirtPanelSide: makeSkinBoxGeo(0.38 * U, 4.55 * U, 4.42 * U, {
      px: 'skirt_side', nx: 'skirt_side', py: 'hem_side', ny: 'skirt_side', pz: 'skirt_side', nz: 'skirt_side',
    }),
    skirtHem:   uni(7.05 * U, 0.55 * U, 4.55 * U, 'skirt_side'),
    // 轻薄背部双肩包（拉链 + 极简缝线 + 侧水壶网袋）
    packBody: makeSkinBoxGeo(5.0 * U, 6.2 * U, 2.0 * U, {
      px: 'pack_side', nx: 'pack_side', py: 'pack_top', ny: 'pack_top', pz: 'pack_front', nz: 'pack_front',
    }),
    packPocket: makeSkinBoxGeo(3.8 * U, 2.4 * U, 0.7 * U, {
      px: 'pack_side', nx: 'pack_side', py: 'pack_top', ny: 'pack_top', pz: 'pack_pocket', nz: 'pack_pocket',
    }),
    // 扩展分部位模块化 3D 配件体素（贝雷帽/头戴耳机/番茄发箍/学士帽/航空护目镜/圆框镜/墨镜/领结/校园卡/斜挎包/抽绳包/书翼/喷气包）
    beretDisc:   uni(7.8 * U, 1.35 * U, 7.4 * U, 'headwear_extra'),
    beretStem:   uni(0.7 * U, 0.85 * U, 0.7 * U, 'headwear_extra'),
    hpArch:      uni(7.5 * U, 0.72 * U, 1.35 * U, 'headwear_extra'),
    hpSide:      uni(0.70 * U, 3.0 * U, 1.25 * U, 'headwear_extra'),
    hpCup:       uni(1.15 * U, 2.25 * U, 2.25 * U, 'headwear_accent'),
    tomatoBand:  uni(6.9 * U, 0.55 * U, 1.15 * U, 'headwear_accent'),
    tomatoBody:  uni(2.15 * U, 1.75 * U, 2.15 * U, 'headwear_extra'),
    tomatoLeaf:  uni(1.55 * U, 0.52 * U, 1.55 * U, 'headwear_accent'),
    gradBase:    uni(6.6 * U, 1.50 * U, 6.2 * U, 'headwear_extra'),
    gradBoard:   uni(8.6 * U, 0.45 * U, 8.6 * U, 'headwear_extra'),
    gradTassel:  uni(0.55 * U, 2.45 * U, 0.55 * U, 'headwear_accent'),
    gogStrap:    uni(6.65 * U, 0.82 * U, 6.15 * U, 'headwear_extra'),
    gogFrame:    uni(2.45 * U, 1.85 * U, 0.65 * U, 'headwear_extra'),
    gogLens:     uni(1.90 * U, 1.30 * U, 0.82 * U, 'headwear_accent'),
    glRoundH:    uni(1.65 * U, 0.26 * U, 0.26 * U, 'face_extra'),
    glRoundV:    uni(0.26 * U, 1.55 * U, 0.26 * U, 'face_extra'),
    glRoundBr:   uni(1.15 * U, 0.26 * U, 0.26 * U, 'face_extra'),
    glRoundTmp:  uni(0.24 * U, 0.26 * U, 3.4 * U, 'face_extra'),
    shadesBar:   uni(6.05 * U, 0.36 * U, 0.36 * U, 'glasses_tex'),
    shadesLens:  uni(2.42 * U, 1.62 * U, 0.42 * U, 'face_extra'),
    starRimH:    uni(2.55 * U, 0.42 * U, 0.34 * U, 'face_extra'),
    starRimV:    uni(0.42 * U, 2.25 * U, 0.34 * U, 'face_extra'),
    bowWing:     uni(1.55 * U, 1.05 * U, 0.42 * U, 'neck_extra'),
    bowKnot:     uni(0.75 * U, 0.75 * U, 0.52 * U, 'neck_extra'),
    lanyardCard: makeSkinBoxGeo(2.1 * U, 2.85 * U, 0.26 * U, {
      px: 'neck_extra', nx: 'neck_extra', py: 'neck_extra', ny: 'neck_extra', pz: 'neck_extra', nz: 'neck_extra',
    }),
    msgBag:      uni(4.2 * U, 3.6 * U, 1.70 * U, 'back_extra'),
    drawBag:     uni(4.7 * U, 5.6 * U, 1.25 * U, 'back_extra'),
    wingPanel:   uni(3.4 * U, 4.6 * U, 0.55 * U, 'back_extra'),
    wingTip:     uni(2.3 * U, 3.0 * U, 0.46 * U, 'back_extra'),
    wingSpine:   uni(1.3 * U, 1.5 * U, 0.85 * U, 'back_accent'),
    jetTank:     uni(1.80 * U, 5.2 * U, 1.85 * U, 'back_extra'),
    jetBridge:   uni(3.8 * U, 2.5 * U, 1.25 * U, 'back_extra'),
    jetNozzle:   uni(1.18 * U, 1.05 * U, 1.18 * U, 'back_accent'),
    // 体素双节弯曲手臂（衣袖版 + 裸臂无袖/短袖版，实时无缝切换）
    upperArm: makeSkinBoxGeo(1.95 * U, 4.8 * U, 2.4 * U, {
      px: 'arm_up_s', nx: 'arm_up_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_up_f', nz: 'arm_up_f',
    }),
    upperArmBare: makeSkinBoxGeo(1.95 * U, 4.8 * U, 2.4 * U, {
      px: 'bare_up_s', nx: 'bare_up_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_up_f', nz: 'bare_up_f',
    }),
    elbowJoint: makeSkinBoxGeo(1.92 * U, 1.8 * U, 2.36 * U, {
      px: 'arm_up_s', nx: 'arm_up_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_up_f', nz: 'arm_up_f',
    }),
    elbowJointBare: makeSkinBoxGeo(1.92 * U, 1.8 * U, 2.36 * U, {
      px: 'bare_up_s', nx: 'bare_up_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_up_f', nz: 'bare_up_f',
    }),
    lowerArm: makeSkinBoxGeo(1.95 * U, 3.2 * U, 2.4 * U, {
      px: 'arm_lo_s', nx: 'arm_lo_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_lo_f', nz: 'arm_lo_f',
    }),
    lowerArmBare: makeSkinBoxGeo(1.95 * U, 3.2 * U, 2.4 * U, {
      px: 'bare_lo_s', nx: 'bare_lo_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_lo_f', nz: 'bare_lo_f',
    }),
    hand: makeSkinBoxGeo(1.90 * U, 2.1 * U, 2.3 * U, {
      px: 'hand_s', nx: 'hand_s', py: 'hand_bot', ny: 'hand_bot', pz: 'hand_f', nz: 'hand_f',
    }),
    // 体素双节弯曲腿 + 系带球鞋（鞋底精确落于 y = 0.000m）
    thigh: makeSkinBoxGeo(3.0 * U, 5.8 * U, 3.2 * U, {
      px: 'thigh_s', nx: 'thigh_s', py: 'hem_front', ny: 'hem_front', pz: 'thigh_f', nz: 'thigh_f',
    }),
    kneeJoint: makeSkinBoxGeo(2.96 * U, 2.0 * U, 3.16 * U, {
      px: 'shin_s', nx: 'shin_s', py: 'shin_f', ny: 'shin_f', pz: 'shin_f', nz: 'shin_f',
    }),
    shinUpper: makeSkinBoxGeo(3.0 * U, 2.5 * U, 3.2 * U, {
      px: 'shin_s', nx: 'shin_s', py: 'shin_f', ny: 'shin_f', pz: 'shin_f', nz: 'shin_f',
    }),
    shinCuff: makeSkinBoxGeo(3.0 * U, 1.5 * U, 3.2 * U, {
      px: 'cuff_s', nx: 'cuff_s', py: 'cuff_f', ny: 'cuff_f', pz: 'cuff_f', nz: 'cuff_f',
    }),
    shoeUpper: makeSkinBoxGeo(3.0 * U, 1.15 * U, 4.1 * U, {
      px: { tile: 'shoe_side', flipX: true }, nx: 'shoe_side', py: 'shoe_top', ny: 'shoe_sole_f', pz: 'shoe_front', nz: 'shoe_back',
    }),
    shoeSole: makeSkinBoxGeo(3.0 * U, 0.65 * U, 4.1 * U, {
      px: 'shoe_sole_s', nx: 'shoe_sole_s', py: 'shoe_sole_f', ny: 'shoe_sole_f', pz: 'shoe_sole_f', nz: 'shoe_sole_f',
    }),
    shoeWhite: makeSkinBoxGeo(3.0 * U, 1.8 * U, 4.1 * U, {
      px: { tile: 'shoe_side', flipX: true }, nx: 'shoe_side', py: 'shoe_top', ny: 'shoe_sole_f', pz: 'shoe_front', nz: 'shoe_back',
    }),
  };
  return _HUMAN_GEO;
}

// ========================
// 角色水彩/冷暖色阶着色补丁（与全校《垂钓手记》植物质感 + 水彩脚影完全统一，4 种画风均生效）
// - 物体局部坐标驱动柔和手绘水彩颜料晕染与上下积色渐变（走动 0 滑动、0 闪烁）；
// - 4 阶暖阳高光 / 清透中调 / 冷青紫水彩影 / 深靛底影 + 柔和冷蓝天光侧缘反光；
// - 严格同步全校昼夜 sunMod 与真实树影 getShadowMask()，并写 alpha=1.0 保留像素模式 1px 轮廓。
// ========================
const HM_VERT_PARS = /* glsl */ `
varying vec3 vHmWorldN;
varying vec3 vHmLocalP;
varying vec3 vHmWorldP;
`;

const HM_VERT_MAIN = /* glsl */ `
#include <project_vertex>
vHmLocalP = position;
vHmWorldP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vHmWorldN = normalize( mat3( modelMatrix ) * normal );
`;

const HM_FRAG_PARS = /* glsl */ `
#include <shadowmask_pars_fragment>
varying vec3 vHmWorldN;
varying vec3 vHmLocalP;
varying vec3 vHmWorldP;
uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform float uDayFactor;
uniform float uStyleMix;

float hmHash3( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float hmNoise3( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix(
      mix( hmHash3( i + vec3( 0.0, 0.0, 0.0 ) ), hmHash3( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
      mix( hmHash3( i + vec3( 0.0, 1.0, 0.0 ) ), hmHash3( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ),
      f.y
    ),
    mix(
      mix( hmHash3( i + vec3( 0.0, 0.0, 1.0 ) ), hmHash3( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
      mix( hmHash3( i + vec3( 0.0, 1.0, 1.0 ) ), hmHash3( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ),
      f.y
    ),
    f.z
  );
}

vec3 hmWatercolorShade( vec3 albedo, float sm, vec3 vNorm, vec3 viewPos ) {
  vec3 n = normalize( vHmWorldN );
  vec3 sunMod = mix( vec3( 0.095, 0.14, 0.26 ), mix( vec3( 1.0 ), uSunTint * 1.04, 0.40 ), uDayFactor );

  // 柔和保留精细像素色相的水彩颜料基底（既与植物/水彩影融为一体，又不糊掉 16×16 精致五官与衣褶细节）
  float lum = dot( albedo, vec3( 0.299, 0.587, 0.114 ) );
  vec3 base = mix( vec3( lum ), albedo, 0.94 );

  // 物体局部水彩笔触晕染与上下积色层次（完全锁定于角色局部空间，行走绝不漂移闪烁）
  float washA = hmNoise3( vHmLocalP * 6.8 + vec3( 1.7, 3.1, 2.3 ) );
  float washB = hmNoise3( vHmLocalP * 14.5 + vec3( 5.3, 2.9, 8.1 ) );
  float wash = washA * 0.68 + washB * 0.32;
  float vGrad = clamp( vHmLocalP.y * 2.4 + 0.5, 0.0, 1.0 );

  // 光照主值：太阳漫反射 + 顶光柔和包裹 + 轻水彩微晕染 + 树影遮挡
  float ndl = dot( n, uSunDir );
  float q = ndl * 0.78 + n.y * 0.24 + ( vGrad - 0.45 ) * 0.10 + ( wash - 0.5 ) * 0.08;
  q -= 0.46 * ( 1.0 - smoothstep( 0.16, 0.84, sm ) );

  // 4 阶水彩冷暖色带（暖奶油阳顶 -> 清透主色 -> 清透青紫水彩影 -> 深靛底影）
  vec3 cHi   = base * vec3( 1.12, 1.08, 0.94 ) + vec3( 0.018, 0.014, 0.004 );
  vec3 cLit  = base * vec3( 1.02, 1.00, 0.96 ) + vec3( 0.006, 0.005, 0.002 );
  vec3 cShd  = base * vec3( 0.56, 0.66, 0.88 ) + vec3( 0.012, 0.020, 0.042 );
  vec3 cDeep = base * vec3( 0.38, 0.46, 0.72 ) + vec3( 0.010, 0.016, 0.036 );

  // 柔和阶梯水彩过渡（像素模式干脆利落，高清模式保留极微妙水彩晕边不死板）
  float softW = mix( 0.075, 0.032, clamp( uStyleMix, 0.0, 1.0 ) );
  vec3 col = mix( cDeep, cShd, smoothstep( -0.24 - softW, -0.24 + softW, q ) );
  col = mix( col, cLit, smoothstep( 0.16 - softW, 0.16 + softW, q ) );
  col = mix( col, cHi,  smoothstep( 0.74 - softW, 0.74 + softW, q ) );

  // 轻微水彩颜料色相漂移（受光偏暖、背光偏冷青，让精细像素肌肤与服装通透不脏灰）
  vec3 washTint = mix( vec3( 0.96, 0.99, 1.04 ), vec3( 1.04, 1.01, 0.96 ), wash );
  col *= mix( vec3( 1.0 ), washTint, 0.24 );

  // 背光侧缘淡青天光反光（避免黑发/深蓝裤变死黑块）
  vec3 viewDir = normalize( cameraPosition - vHmWorldP );
  float rimTerm = clamp( 1.0 - max( 0.0, dot( n, viewDir ) ), 0.0, 1.0 );
  float rim = rimTerm > 1e-4 ? pow( rimTerm, 2.2 ) : 0.0;
  col += vec3( 0.014, 0.024, 0.042 ) * rim * ( 1.0 - smoothstep( 0.15, 0.55, q ) );

  vec3 outCol = col * sunMod;
  vec3 vn = normalize( vNorm );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight hpl;
    vec3 hpacc = vec3( 0.0 );
    float hpn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -viewPos, hpl );
      hpn = max( 0.0, dot( vn, hpl.direction ) );
      hpacc += hpl.color * ( 0.14 + ( hpn > 1e-4 ? ( 0.68 * pow( hpn, 0.72 ) ) : 0.0 ) );
    }
    #pragma unroll_loop_end
    outCol += base * RECIPROCAL_PI * hpacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight hsl;
    vec3 hsacc = vec3( 0.0 );
    float hsn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -viewPos, hsl );
      hsn = max( 0.0, dot( vn, hsl.direction ) );
      hsacc += hsl.color * ( 0.16 + ( hsn > 1e-4 ? ( 0.70 * pow( hsn, 0.72 ) ) : 0.0 ) );
    }
    #pragma unroll_loop_end
    outCol += base * RECIPROCAL_PI * hsacc;
  #endif
  return outCol;
}
`;

function patchWatercolorHumanMat(m) {
  if (!m || m.userData._pxShade === 'human') return m;
  m.userData._pxShade = 'human'; // 跳过 pixel-shading 二次接管，由角色专属水彩着色器统一渲染
  m.customProgramCacheKey = () => (m.map ? 'campus_human_watercolor_v3_tex' : 'campus_human_watercolor_v3');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
      uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uStyleMix: CAMPUS_3TO2_UNIFORMS.uStyleMix,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + HM_VERT_PARS)
      .replace('#include <project_vertex>', HM_VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + HM_FRAG_PARS)
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight = hmWatercolorShade( diffuseColor.rgb, getShadowMask(), normal, vViewPosition );
#include <opaque_fragment>
if ( uStyleMix > 0.5 ) gl_FragColor.a = 1.0;`
      );
  };
  return m;
}

const _SHARED_HUMAN_MATS = new Map();
function getSharedHumanMat(color, roughness = 0.95, flatShading = true) {
  const hex = typeof color === 'number' ? color : new THREE.Color(color).getHex();
  const key = `${hex}|${roughness}|${flatShading ? 1 : 0}`;
  let m = _SHARED_HUMAN_MATS.get(key);
  if (!m) {
    m = patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.0, flatShading }));
    _SHARED_HUMAN_MATS.set(key, m);
  }
  return m;
}

const _SHARED_SKIN_ATLAS_MATS = new WeakMap();
function getSharedSkinAtlasMat(skinTex) {
  let m = _SHARED_SKIN_ATLAS_MATS.get(skinTex);
  if (!m) {
    m = patchWatercolorHumanMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: skinTex,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      })
    );
    m.userData._sharedAtlas = true;
    _SHARED_SKIN_ATLAS_MATS.set(skinTex, m);
  }
  return m;
}

// ========================
// 方案 A：真实人形轮廓的平面投影水彩影系统（全校百余角色共享 12 层 InstancedMesh = 全校仅 12 次 DrawCall）
// - 实时读取角色全部 12 块骨骼（头/发型帽檐/躯干/书包/双臂大中小节/双腿大中小节）的世界矩阵，
// 严格沿全校太阳方向 -uSunDir 平面投影至角色所在真实地面标高 aGroundY；
// - 单块凸盒投影后 FrontSide 自动剔除背光面（块内 0 自重叠），12 分层采用单调递减微层高（0.044m→0.022m，步长 2mm）
// 配合 renderOrder 10..21 + depthWrite:true + LessDepth，无需模板缓冲即可 100% 杜绝肢体重叠双黑
// - 着色呈现不虚糊的《垂钓手记》冷青水彩晕染：脚踝深冷靛核 → 躯干清透青蓝流动水彩 → 头顶柔透天青收尾，
// 黄昏自动过渡冷紫靛且影长自然拉长，跳跃时影子随高度真实离脚滑动，且保留目标 alpha 零干扰 pixel-pass 描边
// ========================
const ALL_PLANAR_HUMANS = new Set();
export function unregisterPlanarHuman(h) {
  if (h) ALL_PLANAR_HUMANS.delete(h);
}
const PLANAR_MAX_INST = 220;
const PLANAR_LAYER_COUNT = 12;
let _planarShadowSys = null;
const _psTmpPos = new THREE.Vector3();
const _psTmpCam = new THREE.Vector3();
const _psTmpDir = new THREE.Vector3();
const _psTmpMat = new THREE.Matrix4();
const _psTmpLocal = new THREE.Matrix4();
const _psTmpT = new THREE.Vector3();
const _psTmpQ = new THREE.Quaternion();
const _psTmpS = new THREE.Vector3();

function createPlanarShadowMaterial(layerIndex) {
  const layerY = 0.044 - layerIndex * 0.0020; // 12 层严格单调递减，每层间隔 2mm → 11~126+ 位深度隔离零重叠
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uLayerY: { value: layerY },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aGroundY;
      uniform vec3 uSunDir;
      uniform float uLayerY;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        vec4 wPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = max(0.0, wPos.y - aGroundY);
        // 太阳越低影长自然拉长（限制最低仰角防黄昏影过长穿屏）
        float sunY = max(0.46, uSunDir.y);
        vec2 projXZ = wPos.xz - (uSunDir.xz / sunY) * h;
        vec3 shadowW = vec3(projXZ.x, aGroundY + uLayerY, projXZ.y);
        vHeight = h;
        vWorldXZ = projXZ;
        vec4 mvPosition = viewMatrix * vec4(shadowW, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uDayFactor;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        #include <logdepthbuf_fragment>
        // 按人体离地高度产生自然水彩浓淡变化（脚踝深青靛接地 → 躯干清透青蓝 → 头顶柔和天青）
        float hNorm = clamp(vHeight / 1.70, 0.0, 1.0);
        float footCore = 1.0 - smoothstep(0.0, 0.30, hNorm);
        float tipFade  = smoothstep(0.62, 1.0, hNorm);

        // 世界空间锁定的柔和双频水彩晕染色偏（静止/走动 0 闪烁，呈现手绘水彩颜料流动感）
        float wash = 0.5 + 0.5 * sin(vWorldXZ.x * 4.6 + vWorldXZ.y * 3.5) * cos(vWorldXZ.x * 3.1 - vWorldXZ.y * 5.2);

        // 白天：清透《垂钓手记》冷青蓝透明水彩罩染（乘法滤色：吸收暖红、保留冷青蓝，暗柏油/建筑阴影内绝不发光泛青！）
        // 黄昏：自动过渡为冷紫靛水彩；夜晚：柔和压暗
        float sunsetMix = smoothstep(0.95, 0.58, uDayFactor) * smoothstep(0.25, 0.55, uDayFactor);
        float strength  = mix(0.32, 1.0, smoothstep(0.18, 0.68, uDayFactor));
        // 跳跃/二段跳离地时影子牢牢留在地面并随腾空高度自然微柔化，高空飞行时渐隐避免跨楼错位投影
        float jumpLift  = max(0.0, vHeight - 1.70);
        float altFade   = mix(1.0, 0.68, smoothstep(0.4, 6.2, jumpLift)) * (1.0 - smoothstep(10.0, 24.0, jumpLift));
        strength *= altFade;

        vec3 dayCore = vec3(0.15, 0.40, 0.72);
        vec3 dayMid  = vec3(0.24, 0.56, 0.88);
        vec3 dayWash = vec3(0.29, 0.62, 0.84);
        vec3 dayTip  = vec3(0.34, 0.65, 0.92);

        vec3 sunCore = vec3(0.24, 0.25, 0.66);
        vec3 sunMid  = vec3(0.36, 0.37, 0.82);
        vec3 sunWash = vec3(0.42, 0.35, 0.78);
        vec3 sunTip  = vec3(0.46, 0.44, 0.86);

        vec3 coreCol = mix(dayCore, sunCore, sunsetMix);
        vec3 midCol  = mix(dayMid,  sunMid,  sunsetMix);
        vec3 washCol = mix(dayWash, sunWash, sunsetMix);
        vec3 tipCol  = mix(dayTip,  sunTip,  sunsetMix);

        vec3 filterCol = mix(midCol, washCol, wash * 0.52);
        filterCol = mix(filterCol, coreCol, footCore * 0.70);
        filterCol = mix(filterCol, tipCol, tipFade * 0.38);

        // 夜晚平滑收敛至柔和透明影（1.0 = 无变化）
        vec3 finalMul = mix(vec3(1.0), filterCol, strength);

        // 物理水彩罩染混合（out.rgb = dst.rgb * finalMul，且严格保留目标 alpha 零干扰 pixel-pass 描边！）
        gl_FragColor = vec4(finalMul, 1.0);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    depthFunc: THREE.LessDepth,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  return mat;
}

function ensurePlanarShadowSystem(scene) {
  if (_planarShadowSys && _planarShadowSys.scene === scene) return _planarShadowSys;
  if (!scene) return null;
  const grp = new THREE.Group();
  grp.name = 'Campus_HumanPlanarWatercolorShadows';
  grp.frustumCulled = false;

  const layers = [];
  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const groundArr = new Float32Array(PLANAR_MAX_INST);
    const groundAttr = new THREE.InstancedBufferAttribute(groundArr, 1);
    groundAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGroundY', groundAttr);

    const mat = createPlanarShadowMaterial(i);
    const mesh = new THREE.InstancedMesh(geo, mat, PLANAR_MAX_INST);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 10 + i;
    mesh.userData.noPixelShade = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    grp.add(mesh);
    layers.push({ mesh, groundArr, groundAttr, count: 0 });
  }
  scene.add(grp);

  const prevBeforeRender = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, sc, camera, ...rest) {
    if (typeof prevBeforeRender === 'function') prevBeforeRender.call(this, renderer, sc, camera, ...rest);
    if (camera) updatePlanarWatercolorShadows(camera);
  };

  _planarShadowSys = { scene, grp, layers };
  return _planarShadowSys;
}

function pushShadowPart(layer, bone, cx, cy, cz, sx, sy, sz, groundY) {
  const idx = layer.count;
  if (idx >= PLANAR_MAX_INST) return;
  _psTmpT.set(cx, cy, cz);
  _psTmpQ.identity();
  _psTmpS.set(sx, sy, sz);
  _psTmpLocal.compose(_psTmpT, _psTmpQ, _psTmpS);
  _psTmpMat.multiplyMatrices(bone.matrixWorld, _psTmpLocal);
  layer.mesh.setMatrixAt(idx, _psTmpMat);
  layer.groundArr[idx] = groundY;
  layer.count = idx + 1;
}

function updatePlanarWatercolorShadows(camera) {
  if (!_planarShadowSys) return;
  const layers = _planarShadowSys.layers;
  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].count = 0;

  // 全校俯瞰视角（视野跨度 > 215m）下 1.7m 小人投影不足 1px，直接清空并跳过全部计算
  if (camera.isOrthographicCamera) {
    const span = (camera.top - camera.bottom) / Math.max(1e-4, camera.zoom);
    if (span > 215) {
      for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].mesh.count = 0;
      return;
    }
  }

  // 取得视距中心（正交相机距目标 340m，直接沿相机视线落至地面 y=0 附近或取玩家附近 115m）
  const camPos = camera.getWorldPosition(_psTmpCam);
  // 独立室内空间（x > 1100）无室外太阳，不投射平面人影
  if (camPos.x > 1100) {
    for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].mesh.count = 0;
    return;
  }
  let focusX = camPos.x;
  let focusZ = camPos.z;
  if (camera.isOrthographicCamera) {
    _psTmpDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    if (Math.abs(_psTmpDir.y) > 0.05) {
      const t = -camPos.y / _psTmpDir.y;
      focusX = camPos.x + _psTmpDir.x * t;
      focusZ = camPos.z + _psTmpDir.z * t;
    }
  }
  const maxD2 = 115 * 115;

  for (const h of ALL_PLANAR_HUMANS) {
    if (!h.visible || !h.parent) continue;
    // 检查祖先链是否可见且仍挂载于当前 scene（过滤离场、已卸载校区或隐藏的 NPC/行人，杜绝幽灵水彩影）
    let p = h.parent;
    let vis = true;
    let inScene = false;
    while (p) {
      if (!p.visible) { vis = false; break; }
      if (p === _planarShadowSys.scene) inScene = true;
      p = p.parent;
    }
    if (!vis || !inScene) continue;

    const isPlayer = !!h.userData.isPlayer;
    // 支持包裹在独立 root Group 内的行人 NPC / 联机玩家
    const anchor = h.userData.worldAnchor || (isPlayer ? h.parent : (
      (h.parent && h.position.x === 0 && h.position.z === 0 && (h.parent.position.x !== 0 || h.parent.position.z !== 0))
        ? h.parent
        : h
    ));
    const refPos = anchor ? anchor.position : h.position;
    if (refPos.x > 1100) continue;
    const dx = refPos.x - focusX;
    const dz = refPos.z - focusZ;
    if (!isPlayer && dx * dx + dz * dz > maxD2) continue;

    h.updateMatrixWorld(true);
    const groundObj = anchor || h;
    _psTmpPos.setFromMatrixPosition(groundObj.matrixWorld);
    // 跳跃/二段跳/飞行期间优先使用角色下方真实支承面高度（地面或屋顶），防止平面水彩影跟着人物一起飞上天
    const groundY = Number.isFinite(h.userData.shadowGroundY)
      ? Math.min(h.userData.shadowGroundY, _psTmpPos.y)
      : _psTmpPos.y;

    const L = h.userData.limbs;
    const P = h.userData.parts;
    if (!L || !P) continue;

    // 0: 头部
    pushShadowPart(layers[0], L.headGroup, 0, 3.15 * U, 0, 6.2 * U, 6.3 * U, 5.8 * U, groundY);

    // 1: 当前生效的头饰 / 发型剪影（鸭舌帽/渔夫帽/学士帽/贝雷帽/毛线帽/长发/双马尾/高马尾/丸子头）
    const slots = P.hairSlots;
    const hwSlots = P.headwearSlots;
    if (hwSlots?.cap?.visible || slots?.cap?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 6.5 * U, 0.9 * U, 6.8 * U, 2.0 * U, 8.2 * U, groundY);
    } else if (hwSlots?.bucket?.visible || slots?.bucket?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 6.4 * U, 0.0, 9.0 * U, 2.4 * U, 8.6 * U, groundY);
    } else if (hwSlots?.grad_cap?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.6 * U, 0.0, 8.6 * U, 1.6 * U, 8.6 * U, groundY);
    } else if (hwSlots?.beanie?.visible || slots?.beanie?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.2 * U, -0.1 * U, 7.0 * U, 2.8 * U, 6.4 * U, groundY);
    } else if (hwSlots?.beret?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.1 * U, -0.1 * U, 7.8 * U, 1.8 * U, 7.4 * U, groundY);
    } else if (slots?.long?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 4.4 * U, -1.6 * U, 6.8 * U, 7.6 * U, 4.0 * U, groundY);
    } else if (slots?.pigtails?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 5.2 * U, -0.3 * U, 10.0 * U, 4.6 * U, 6.2 * U, groundY);
    } else if (slots?.ponytail?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 5.4 * U, -1.8 * U, 6.8 * U, 4.4 * U, 8.2 * U, groundY);
    } else if (slots?.bun?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.6 * U, -0.8 * U, 6.8 * U, 3.4 * U, 6.8 * U, groundY);
    } else {
      pushShadowPart(layers[1], L.headGroup, 0, 7.0 * U, -0.1 * U, 7.0 * U, 1.8 * U, 6.5 * U, groundY);
    }

    // 2: 躯干
    pushShadowPart(layers[2], L.upperBody, 0, 5.1 * U, 0, 6.4 * U, 10.2 * U, 3.8 * U, groundY);

    // 3: 背部配件（双肩包/斜挎包/抽绳包/书翼/喷气包，仅佩戴时投影）
    const bkSlots = P.backSlots;
    const hasBackVis = Boolean(
      P.backpackMesh?.visible ||
      bkSlots?.backpack?.visible ||
      bkSlots?.drawstring?.visible ||
      bkSlots?.jetpack?.visible ||
      bkSlots?.study_wings?.visible ||
      bkSlots?.messenger?.visible
    );
    if (hasBackVis) {
      pushShadowPart(layers[3], L.upperBody, 0, 5.7 * U, -2.9 * U, 5.0 * U, 6.2 * U, 2.0 * U, groundY);
    }

    // 4~7: 左右大臂 + 小臂与手（实时随摆臂/奔跑/跳跃/拍球角度变化）
    pushShadowPart(layers[4], L.armL, 0, -1.6 * U, 0, 1.95 * U, 4.8 * U, 2.4 * U, groundY);
    pushShadowPart(layers[5], L.forearmL, 0, -2.65 * U, 0, 1.95 * U, 5.3 * U, 2.4 * U, groundY);
    pushShadowPart(layers[6], L.armR, 0, -1.6 * U, 0, 1.95 * U, 4.8 * U, 2.4 * U, groundY);
    pushShadowPart(layers[7], L.forearmR, 0, -2.65 * U, 0, 1.95 * U, 5.3 * U, 2.4 * U, groundY);

    // 8~11: 左右大腿 + 小腿与鞋（实时随迈步/屈膝/踢球变化）
    pushShadowPart(layers[8], L.legL, 0, -2.9 * U, 0, 3.0 * U, 5.8 * U, 3.2 * U, groundY);
    pushShadowPart(layers[9], L.shinL, 0, -2.9 * U, 0.2 * U, 3.0 * U, 5.8 * U, 3.8 * U, groundY);
    pushShadowPart(layers[10], L.legR, 0, -2.9 * U, 0, 3.0 * U, 5.8 * U, 3.2 * U, groundY);
    pushShadowPart(layers[11], L.shinR, 0, -2.9 * U, 0.2 * U, 3.0 * U, 5.8 * U, 3.8 * U, groundY);
  }

  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) {
    const lay = layers[i];
    lay.mesh.count = lay.count;
    if (lay.count > 0) {
      lay.mesh.instanceMatrix.needsUpdate = true;
      lay.groundAttr.needsUpdate = true;
    }
  }
}

function shadeHex(color, mul = 0.82) {
  const c = new THREE.Color(color);
  c.multiplyScalar(mul);
  return c.getHex();
}

const _AMB_BONE_GEO_CACHE = new Map();
const _ambMergeMat4 = new THREE.Matrix4();
const _ambMergeNMat = new THREE.Matrix3();
const _ambMergeV3 = new THREE.Vector3();
const _ambMergeN3 = new THREE.Vector3();
const _FLIP_TRI = [0, 2, 1];

/**
 * 将同一刚性骨骼下共享同一像素图集材质的多个子网格合并为单张缓存 BufferGeometry（DrawCall 31→10，零画质损失）
*/
function mergeRigidBoneMeshes(cacheKey, rootBone, targetMeshes) {
  const cached = _AMB_BONE_GEO_CACHE.get(cacheKey);
  if (cached) return cached;
  const geo = buildRigidMergedGeometry(rootBone, targetMeshes);
  _AMB_BONE_GEO_CACHE.set(cacheKey, geo);
  return geo;
}

function buildRigidMergedGeometry(rootBone, targetMeshes) {
  rootBone.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootBone.matrixWorld).invert();
  const parts = [];
  let totalVerts = 0;

  for (let mi = 0; mi < targetMeshes.length; mi++) {
    const m = targetMeshes[mi];
    if (!m || !m.geometry) continue;
    const g = m.geometry;
    const posA = g.attributes.position;
    const norA = g.attributes.normal;
    const uvA = g.attributes.uv;
    if (!posA || !norA || !uvA) continue;
    const idx = g.index;
    const cnt = idx ? idx.count : posA.count;
    const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld);
    _ambMergeNMat.getNormalMatrix(relMat);
    const flip = relMat.determinant() < 0;
    const pos = new Float32Array(cnt * 3);
    const nor = new Float32Array(cnt * 3);
    const uv = new Float32Array(cnt * 2);
    for (let i = 0; i < cnt; i++) {
      const j = flip ? i - (i % 3) + _FLIP_TRI[i % 3] : i;
      const k = idx ? idx.getX(j) : j;
      _ambMergeV3.fromBufferAttribute(posA, k).applyMatrix4(relMat);
      pos[i * 3 + 0] = _ambMergeV3.x;
      pos[i * 3 + 1] = _ambMergeV3.y;
      pos[i * 3 + 2] = _ambMergeV3.z;
      _ambMergeN3.fromBufferAttribute(norA, k).applyMatrix3(_ambMergeNMat).normalize();
      nor[i * 3 + 0] = _ambMergeN3.x;
      nor[i * 3 + 1] = _ambMergeN3.y;
      nor[i * 3 + 2] = _ambMergeN3.z;
      uv[i * 2 + 0] = uvA.getX(k);
      uv[i * 2 + 1] = uvA.getY(k);
    }
    parts.push({ cnt, pos, nor, uv });
    totalVerts += cnt;
  }

  const posOut = new Float32Array(totalVerts * 3);
  const norOut = new Float32Array(totalVerts * 3);
  const uvOut = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const p of parts) {
    posOut.set(p.pos, off * 3);
    norOut.set(p.nor, off * 3);
    uvOut.set(p.uv, off * 2);
    off += p.cnt;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  geo.computeBoundingSphere();
  return geo;
}

const HUMAN_DRAW_MERGE = true;

/**
 * 小人绘制合批：同一刚性骨骼下、共用同一材质的「当前可见」方块网格并成 1 个网格。
 * 原网格仅隐藏不删除（换装/发型/书包等可见性开关与剪影同步逻辑完全不变），换装后重新调用即可重建。
 * 头带飘带（bandTailL/R）等独立摆动的网格不参与合并。
 * @param {THREE.Object3D} human
 * @param {(o: THREE.Mesh) => boolean} pick 选择哪些网格参与合并
 * @param {string} tag 存放状态的 userData 键
 */
function mergeHumanMeshesByBone(human, pick, tag) {
  const limbs = human.userData.limbs;
  const st = human.userData[tag] || (human.userData[tag] = { merged: [], hidden: [] });
  for (const m of st.merged) {
    if (m.parent) m.parent.remove(m);
    m.geometry.dispose();
  }
  for (const o of st.hidden) o.visible = true;
  st.merged.length = 0;
  st.hidden.length = 0;

  human.updateMatrixWorld(true);
  const bones = new Set();
  for (const k of Object.keys(limbs)) {
    const b = limbs[k];
    if (b && !b.isMesh) bones.add(b);
  }
  const swingSet = new Set([limbs.bandTailL, limbs.bandTailR, limbs.skirtClothMesh]);
  const buckets = new Map();

  human.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || swingSet.has(o) || !pick(o)) return;
    const a = o.geometry && o.geometry.attributes;
    if (!a || !a.position || !a.normal || !a.uv) return;
    for (let c = o; c && c !== human; c = c.parent) if (!c.visible) return;
    let bone = o.parent;
    while (bone && bone !== human && !bones.has(bone)) bone = bone.parent;
    if (!bone || bone === human) return;
    const key = `${bone.uuid}|${o.material.uuid}`;
    let b = buckets.get(key);
    if (!b) { b = { bone, mat: o.material, meshes: [] }; buckets.set(key, b); }
    b.meshes.push(o);
  });

  let saved = 0;
  for (const { bone, mat, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    const geo = buildRigidMergedGeometry(bone, meshes);
    const mm = new THREE.Mesh(geo, mat);
    const first = meshes[0];
    mm.name = 'HumanMergedBone';
    mm.castShadow = first.castShadow;
    mm.receiveShadow = first.receiveShadow;
    mm.renderOrder = first.renderOrder;
    if (first.userData.noPixelShade) mm.userData.noPixelShade = true;
    if (first.userData._isSil) mm.userData._isSil = true;
    bone.add(mm);
    st.merged.push(mm);
    for (const o of meshes) { o.visible = false; st.hidden.push(o); }
    saved += meshes.length - 1;
  }
  return saved;
}

// 主角/联机玩家（可换装图集小人）
export function mergeHumanDrawCalls(human) {
  if (!HUMAN_DRAW_MERGE || !human || !human.userData) return 0;
  const p = human.userData.parts;
  if (!p || !human.userData.limbs || !p.useAtlas || !p.mSkinAtlas || p.isPreview || human.userData.drawMergedStatic) return 0;
  return mergeHumanMeshesByBone(human, (o) => o.material === p.mSkinAtlas, '_liveMerge');
}

// 主角 X-Ray 剪影（填充 + 外描边两层，每帧各 ~33 次 DrawCall）
export function mergeSilhouetteDrawCalls(sil) {
  if (!HUMAN_DRAW_MERGE || !sil || !sil.userData || !sil.userData.limbs) return 0;
  return mergeHumanMeshesByBone(sil, (o) => !!o.userData._isSil, '_silMerge');
}
// ========================
// 1. 纯正体素像素风 Q 版 3D 小人（复刻极简高颜值方块小人 + 双节真弯曲关节 + 10 表情与悬浮像素氛围图标）
// ========================
export function createPixelHuman3D(opts = {}) {
  const cfg = {
    ...OUTFIT_DEFAULTS,
    stripeColor: null,     // 可选胸口浅色横条
    shorts: false,         // true 时穿运动短裤+小腿+白运动袜
    shortSleeve: false,    // true 时穿短袖露小臂
    capColor: '#2d68c4',
    beanieColor: '#d45828',
    packColor: '#3b4859',
    shoeColor: '#2d68c4',
    skinColor: '#f6cca5',
    ambientNpc: false,     // true 时启用材质共享以支撑全校百名行人 60FPS
    previewMode: false,    // true 时为学生卡/换装独立 3D 预览：标准柔和棚拍材质，不注册全局阴影与表情队列
    ...opts,
  };
  const G = getHumanGeos();
  const g = new THREE.Group();
  const isAmb = !!cfg.ambientNpc;
  const isPreview = !!cfg.previewMode;
  const isSilOnly = !!cfg.silhouetteOnly;
  const hasExprOverlay = !isAmb && !isSilOnly && !(isPreview && !opts.enableExpressions);
  cfg._hasExprOverlay = hasExprOverlay;
  const needMutableSkin = !isSilOnly && (!!cfg.isPlayer || isPreview || !!cfg.mutableOutfit);

  // 2× 高密精细像素皮肤单图集材质（128×128 NearestFilter，全角色仅需 1 个材质，画质暴涨且性能更优）
  const skinTex = isSilOnly
    ? null
    : needMutableSkin
      ? createMutablePixelSkinTexture(cfg)
      : createOrGetPixelSkinTexture(cfg);
  const useAtlas = Boolean(skinTex);

  const mSkinAtlas = useAtlas
    ? isPreview
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: skinTex,
          roughness: 0.80,
          metalness: 0.02,
          flatShading: true,
        })
      : needMutableSkin
        ? patchWatercolorHumanMat(
            new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: skinTex,
              roughness: 0.92,
              metalness: 0.0,
              flatShading: true,
            })
          )
        : getSharedSkinAtlasMat(skinTex)
    : null;

  const mkMat = (color, roughness = 0.95) =>
    useAtlas
      ? mSkinAtlas
      : isPreview
        ? new THREE.MeshStandardMaterial({ color, roughness: Math.min(0.84, roughness), metalness: 0.02, flatShading: true })
        : isAmb
          ? getSharedHumanMat(color, roughness, true)
          : patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0, flatShading: true }));

  const mSkin = mkMat(cfg.skinColor, 0.96);
  const mHair = mkMat(cfg.hairColor, 0.96);
  const mHairShade = mkMat(shadeHex(cfg.hairColor, 0.72), 0.96);
  const mShirt = mkMat(cfg.shirtColor, 0.94);
  const mShirtDark = mkMat(shadeHex(cfg.shirtColor, 0.78), 0.94);
  const mSleeve = mkMat(cfg.sleeveColor || shadeHex(cfg.shirtColor, 0.84), 0.94);
  const mStripe = mkMat(cfg.stripeColor || '#f2f4f8', 0.92);
  const mPants = mkMat(cfg.pantsColor, 0.95);
  const mPantsDark = mkMat(shadeHex(cfg.pantsColor, 0.78), 0.95);
  const mSock = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf5f6f2, 0.85) : getSharedHumanMat(0xf5f6f2, 0.95, true));
  const mShoeSole = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf7f8f4, 0.85) : getSharedHumanMat(0xf7f8f4, 0.92, true));
  const mShoeUpper = mkMat(cfg.shoeColor, 0.92);
  const mCap = mkMat(cfg.capColor, 0.94);
  const mCapBand = mkMat(shadeHex(cfg.capColor, 0.72), 0.94);
  const mBeanie = mkMat(cfg.beanieColor, 0.96);
  const mCollar = mkMat(cfg.collarColor || '#f2e6cf', 0.94);
  const mScarf = mkMat(cfg.scarfColor || '#e4caa4', 0.95);
  const mHeadband = mkMat(cfg.headbandColor || '#d93842', 0.90);
  const mPack = mkMat(cfg.packColor, 0.95);
  const mPackPocket = mkMat(shadeHex(cfg.packColor, 1.24), 0.95);
  const mGlasses = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0x20242c, 0.75) : getSharedHumanMat(0x20242c, 0.75, true));
  const mAccentWhite = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf7f8f4, 0.85) : getSharedHumanMat(0xf7f8f4, 0.92, true));

  // 整体根体（微调纵横比与 1.20× 可爱头身比，精准保持 ~1.63m 校园身高与 y=0.000m 贴地）
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.set(1.12, 0.94, 1.12);
  g.add(bodyRoot);

  // 上半身枢轴（从可爱匀称腿高 y = 11.6u = 0.638m 起）
  const upperBody = new THREE.Group();
  upperBody.position.y = 11.6 * U;
  bodyRoot.add(upperBody);

  // 躯干：7.9u 上衣主身 + 2.3u 臀部/裤腰（染成裤子主色衔接双腿，长款白大褂时自动随衣色）+ 胸条/门襟 + 颈部
  const torsoUpper = new THREE.Mesh(G.torsoUpper, mShirt);
  torsoUpper.position.y = 6.25 * U;
  upperBody.add(torsoUpper);

  const torsoHem = new THREE.Mesh(G.torsoHem, cfg.longCoat ? mShirt : mPants);
  torsoHem.position.y = 1.15 * U;
  upperBody.add(torsoHem);

  const neckMesh = new THREE.Mesh(G.neckBox, mSkin);
  neckMesh.position.y = 10.4 * U;
  upperBody.add(neckMesh);

  const chestBandMesh = new THREE.Mesh(G.bandChest, mStripe);
  chestBandMesh.position.set(0, 6.8 * U, 1.92 * U);
  chestBandMesh.visible = !useAtlas && !!cfg.stripeColor && !cfg.plaid;
  upperBody.add(chestBandMesh);

  const placketMesh = new THREE.Mesh(G.placket, mStripe);
  placketMesh.position.set(0, 6.4 * U, 1.92 * U);
  placketMesh.visible = !useAtlas && !cfg.stripeColor && !cfg.plaid && !cfg.sleeveless;
  upperBody.add(placketMesh);

  // 14 套专属服饰模块（主角/展台/联机全挂载；路人仅按当前穿搭按需创建并合批进躯干单网格，0 额外 DrawCall）
  let plaidGroup = null;
  let collarGroup = null;
  let scarfGroup = null;
  let labCoatGroup = null;
  let skirtGroup = null;
  let glassesGroup = null;
  let capFrontWhite = null;

  const modSlots = resolveModularVisualSlots(cfg);
  const needCollar = !isAmb || (useAtlas ? (modSlots.topStyle === 'pilot_jacket' || modSlots.topStyle === 'aero_flight_suit') : !!cfg.collarColor);
  const needScarf = !isAmb || modSlots.neck === 'scarf' || modSlots.neck === 'anniversary_scarf';
  const needCoat = !isAmb || !!cfg.longCoat;
  const needSkirt = !isAmb || !!cfg.skirt;

  if (!isAmb) {
    // 1) 格纹条块（高精贴图模式下由 16×20 织布像素纹理接管，仅无贴图兜底时可见）
    plaidGroup = new THREE.Group();
    for (const py of [3.2, 5.6, 8.0]) {
      const hf = new THREE.Mesh(G.plaidH, mStripe); hf.position.set(0, py * U, 1.94 * U);
      const hb = new THREE.Mesh(G.plaidH, mStripe); hb.position.set(0, py * U, -1.94 * U);
      plaidGroup.add(hf, hb);
    }
    for (const px of [-1.7, 0, 1.7]) {
      const vf = new THREE.Mesh(G.plaidV, mStripe); vf.position.set(px * U, 6.25 * U, 1.95 * U);
      const vb = new THREE.Mesh(G.plaidV, mStripe); vb.position.set(px * U, 6.25 * U, -1.95 * U);
      plaidGroup.add(vf, vb);
    }
    plaidGroup.visible = !useAtlas && !!cfg.plaid;
    upperBody.add(plaidGroup);
  }

  if (needCollar) {
    // 2) 立体翻毛领
    collarGroup = new THREE.Group();
    const cWrap = new THREE.Mesh(G.collarWrap, mCollar);
    cWrap.position.set(0, 9.95 * U, 0.05 * U);
    const cTie = new THREE.Mesh(G.collarTie, mCollar);
    cTie.position.set(0, 8.6 * U, 2.02 * U);
    cTie.visible = !useAtlas;
    collarGroup.add(cWrap, cTie);
    collarGroup.visible = useAtlas
      ? (modSlots.topStyle === 'pilot_jacket' || modSlots.topStyle === 'aero_flight_suit')
      : !!cfg.collarColor;
    upperBody.add(collarGroup);
  }

  const neckSlots = {};
  let scarfTailPivot = null;
  if (needScarf) {
    // 3) 暖米针织围巾 / 校庆围巾（围巾垂尾挂在颈部真实枢轴上，随风/跑动弹簧轻飘）
    scarfGroup = new THREE.Group();
    const sWrap = new THREE.Mesh(G.scarfWrap, mScarf);
    sWrap.position.set(0, 9.8 * U, 0.12 * U);
    scarfTailPivot = new THREE.Group();
    scarfTailPivot.position.set(1.35 * U, 9.25 * U, 2.15 * U);
    const sTail = new THREE.Mesh(G.scarfTail, mScarf);
    sTail.position.set(0, -2.05 * U, 0);
    scarfTailPivot.add(sTail);
    scarfGroup.add(sWrap, scarfTailPivot);
    scarfGroup.visible = modSlots.neck === 'scarf' || modSlots.neck === 'anniversary_scarf';
    upperBody.add(scarfGroup);
    neckSlots.scarf = scarfGroup;
  }
  if (!isAmb || modSlots.neck === 'bow_tie') {
    const bowG = new THREE.Group();
    const bL = new THREE.Mesh(G.bowWing, mScarf); bL.position.set(-0.95 * U, 9.25 * U, 2.08 * U); bL.rotation.z = 0.14;
    const bR = new THREE.Mesh(G.bowWing, mScarf); bR.position.set(0.95 * U, 9.25 * U, 2.08 * U); bR.rotation.z = -0.14;
    const bK = new THREE.Mesh(G.bowKnot, mScarf); bK.position.set(0, 9.25 * U, 2.16 * U);
    bowG.add(bL, bR, bK);
    bowG.visible = modSlots.neck === 'bow_tie';
    upperBody.add(bowG);
    neckSlots.bow_tie = bowG;
  }
  if (!isAmb || modSlots.neck === 'campus_lanyard') {
    const lanG = new THREE.Group();
    const card = new THREE.Mesh(G.lanyardCard, mScarf);
    card.position.set(0, 5.55 * U, 2.06 * U);
    lanG.add(card);
    lanG.visible = modSlots.neck === 'campus_lanyard';
    upperBody.add(lanG);
    neckSlots.campus_lanyard = lanG;
  }

  let coatBackPivot = null;
  let coatSideLPivot = null;
  let coatSideRPivot = null;
  if (needCoat) {
    // 4) 科研白大衣 / 长外套三片分衩铰链下摆（左摆随左腿、右摆随右腿、后摆由后腿真顶起，奔跑/坐下/骑车 0 穿模！）
    labCoatGroup = new THREE.Group();
    if (isAmb) {
      const cL = new THREE.Mesh(G.coatSide, mShirt); cL.position.set(-1.75 * U, -2.0 * U, -0.05 * U);
      const cR = new THREE.Mesh(G.coatSide, mShirt); cR.position.set(1.75 * U, -2.0 * U, -0.05 * U);
      const cB = new THREE.Mesh(G.coatBack, mShirt); cB.position.set(0, -2.0 * U, -1.65 * U);
      labCoatGroup.add(cL, cR, cB);
    } else {
      coatSideLPivot = new THREE.Group();
      coatSideLPivot.position.set(-1.80 * U, 0.50 * U, 0);
      const cL = new THREE.Mesh(G.coatSide, mShirt); cL.position.set(0, -2.25 * U, -0.02 * U);
      coatSideLPivot.add(cL);

      coatSideRPivot = new THREE.Group();
      coatSideRPivot.position.set(1.80 * U, 0.50 * U, 0);
      const cR = new THREE.Mesh(G.coatSide, mShirt); cR.position.set(0, -2.25 * U, -0.02 * U);
      coatSideRPivot.add(cR);

      coatBackPivot = new THREE.Group();
      coatBackPivot.position.set(0, 0.70 * U, -1.80 * U);
      const cB = new THREE.Mesh(G.coatBack, mShirt); cB.position.set(0, -2.25 * U, 0);
      coatBackPivot.add(cB);

      labCoatGroup.add(coatSideLPivot, coatSideRPivot, coatBackPivot);
    }
    labCoatGroup.visible = !!cfg.longCoat;
    upperBody.add(labCoatGroup);
  }

  let skirtPivot = null;
  let skirtClothMesh = null;
  let skirtFrontPivot = null;
  let skirtBackPivot = null;
  let skirtSideLPivot = null;
  let skirtSideRPivot = null;
  if (needSkirt) {
    // 5) 学院百褶短裙（非路人升级为「360° 无缝连续柔性形变百褶裙网格」× 双腿解析防穿模！奔跑时自然撑成一整片流畅 A 字裙摆，彻底告别 4 片硬纸板开裂！）
    skirtGroup = new THREE.Group();
    skirtPivot = new THREE.Group();
    skirtPivot.position.set(0, 0.0, 0);
    if (isAmb) {
      const skBody = new THREE.Mesh(G.skirtBody, mPants); skBody.position.set(0, -1.80 * U, 0);
      const skHem = new THREE.Mesh(G.skirtHem, mPantsDark); skHem.position.set(0, -3.35 * U, 0);
      skHem.visible = !useAtlas;
      skirtPivot.add(skBody, skHem);
    } else {
      const skWaist = new THREE.Mesh(G.skirtWaist, mPants);
      skWaist.position.set(0, 0.42 * U, 0);
      const skPelvis = new THREE.Mesh(G.skirtPelvis, mPants);
      skPelvis.position.set(0, -0.58 * U, 0);

      // 构造 360° 封闭薄壳连续百褶裙网格（外层 + 内衬 + 底边厚度封口，0 裂口、0 透背、支持每帧实时柔和形变！）
      const [stX, stY, stW, stH] = SKIN_TILES.skirt_side;
      const eps = 0.08 / SKIN_ATLAS_SIZE;
      const u0 = stX / SKIN_ATLAS_SIZE + eps;
      const u1 = (stX + stW) / SKIN_ATLAS_SIZE - eps;
      const vTop = 1 - stY / SKIN_ATLAS_SIZE - eps;
      const vBot = 1 - (stY + stH) / SKIN_ATLAS_SIZE + eps;

      const N_ROWS = 6; // 7 圈 (row = 0..6, y = +0.95U -> -3.60U)
      const Y_TOP = 0.95 * U;
      const H_SKIRT = 4.55 * U;
      const W_TOP = 3.46 * U, W_BOT = 3.68 * U;
      const D_TOP = 2.24 * U, D_BOT = 2.46 * U;
      const THICK = 0.20 * U;

      // 4 个面按顺时针(仰视)/逆时针(俯视)首尾相接，转角点坐标 100% 共享，仅切分 UV 避免拉花！
      const faceSpecs = [
        { segs: 10, evalPt: (t) => ({ xN: -1 + 2 * t, zN:  1, nx: 0, nz:  1, u: u0 + (u1 - u0) * t }) }, // Front (+Z)
        { segs:  6, evalPt: (t) => ({ xN:  1, zN:  1 - 2 * t, nx:  1, nz: 0, u: u0 + (u1 - u0) * t }) }, // Right (+X)
        { segs: 10, evalPt: (t) => ({ xN:  1 - 2 * t, zN: -1, nx: 0, nz: -1, u: u0 + (u1 - u0) * t }) }, // Back (-Z)
        { segs:  6, evalPt: (t) => ({ xN: -1, zN: -1 + 2 * t, nx: -1, nz: 0, u: u0 + (u1 - u0) * t }) }, // Left (-X)
      ];
      const ringCols = [];
      const faceStarts = [];
      for (const f of faceSpecs) {
        faceStarts.push({ start: ringCols.length, segs: f.segs });
        for (let s = 0; s <= f.segs; s++) {
          ringCols.push(f.evalPt(s / f.segs));
        }
      }
      const C_LEN = ringCols.length; // 36
      const R_LEN = N_ROWS + 1;      // 7
      const outerCount = C_LEN * R_LEN;
      const innerCount = outerCount;
      const hemCount = C_LEN * 2;
      const totalVerts = outerCount + innerCount + hemCount;

      const positions = new Float32Array(totalVerts * 3);
      const uvs = new Float32Array(totalVerts * 2);
      const restMeta = new Float32Array(outerCount * 6); // [bxW, bzW, bx, by, bz, vFrac]
      const restNormXZ = new Float32Array(C_LEN * 2);
      for (let c = 0; c < C_LEN; c++) {
        // 转角处取对角单位法线以保证内衬无缝收口
        const rc = ringCols[c];
        const rx = rc.xN, rz = rc.zN;
        const m = Math.hypot(rx, rz) || 1;
        restNormXZ[c * 2] = rx / m;
        restNormXZ[c * 2 + 1] = rz / m;
      }

      const writeVert = (vi, x, y, z, u, v) => {
        positions[vi * 3] = x; positions[vi * 3 + 1] = y; positions[vi * 3 + 2] = z;
        uvs[vi * 2] = u; uvs[vi * 2 + 1] = v;
      };

      for (let r = 0; r < R_LEN; r++) {
        const vf = r / N_ROWS;
        const y = Y_TOP - vf * H_SKIRT;
        const w = W_TOP + (W_BOT - W_TOP) * vf;
        const d = D_TOP + (D_BOT - D_TOP) * vf;
        const uvV = vTop + (vBot - vTop) * vf;
        for (let c = 0; c < C_LEN; c++) {
          const rc = ringCols[c];
          const bxW = rc.xN * W_TOP;
          const bzW = rc.zN * D_TOP;
          const bx = rc.xN * w;
          const bz = rc.zN * d;
          const oi = r * C_LEN + c;
          writeVert(oi, bx, y, bz, rc.u, uvV);
          const m6 = oi * 6;
          restMeta[m6] = bxW; restMeta[m6 + 1] = bzW;
          restMeta[m6 + 2] = bx; restMeta[m6 + 3] = y; restMeta[m6 + 4] = bz;
          restMeta[m6 + 5] = vf;

          const ii = outerCount + oi;
          const inX = bx - restNormXZ[c * 2] * THICK;
          const inZ = bz - restNormXZ[c * 2 + 1] * THICK;
          writeVert(ii, inX, y, inZ, rc.u, uvV);
        }
      }
      // 底边封口带（连接外层底缘 row=N_ROWS 与内衬底缘 row=N_ROWS）
      const hemStart = outerCount + innerCount;
      for (let c = 0; c < C_LEN; c++) {
        const rc = ringCols[c];
        const oIdx = N_ROWS * C_LEN + c;
        const iIdx = outerCount + oIdx;
        const ho = hemStart + c;
        const hi = hemStart + C_LEN + c;
        writeVert(ho, positions[oIdx * 3], positions[oIdx * 3 + 1], positions[oIdx * 3 + 2], rc.u, vBot);
        writeVert(hi, positions[iIdx * 3], positions[iIdx * 3 + 1], positions[iIdx * 3 + 2], rc.u, vBot);
      }

      const indices = [];
      for (const { start, segs } of faceStarts) {
        for (let r = 0; r < N_ROWS; r++) {
          for (let s = 0; s < segs; s++) {
            const c0 = start + s, c1 = c0 + 1;
            const a = r * C_LEN + c0, b = r * C_LEN + c1;
            const d0 = (r + 1) * C_LEN + c0, d1 = (r + 1) * C_LEN + c1;
            // 外层 (朝外)
            indices.push(a, d0, d1, a, d1, b);
            // 内衬 (朝内)
            const ia = outerCount + a, ib = outerCount + b;
            const id0 = outerCount + d0, id1 = outerCount + d1;
            indices.push(ia, id1, id0, ia, ib, id1);
          }
        }
        // 底缘封口 (朝下 -Y)
        for (let s = 0; s < segs; s++) {
          const c0 = start + s, c1 = c0 + 1;
          const o0 = hemStart + c0, o1 = hemStart + c1;
          const n0 = hemStart + C_LEN + c0, n1 = hemStart + C_LEN + c1;
          indices.push(o0, n0, n1, o0, n1, o1);
        }
      }

      const skGeo = new THREE.BufferGeometry();
      skGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      skGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      skGeo.setIndex(indices);
      skGeo.computeVertexNormals();
      skGeo.userData.skirtCloth = {
        U, C_LEN, R_LEN, N_ROWS, outerCount, hemStart,
        Y_TOP, H_SKIRT, W_TOP, W_BOT, D_TOP, D_BOT, THICK,
        restMeta, restNormXZ,
        ringXN: Float32Array.from(ringCols, (rc) => rc.xN),
        ringZN: Float32Array.from(ringCols, (rc) => rc.zN),
      };

      skirtClothMesh = new THREE.Mesh(skGeo, mPants);
      skirtClothMesh.name = 'ContinuousDeformableSkirt';
      skirtClothMesh.frustumCulled = false;
      skirtPivot.add(skWaist, skPelvis, skirtClothMesh);
    }
    skirtGroup.add(skirtPivot);
    skirtGroup.visible = !!cfg.skirt;
    upperBody.add(skirtGroup);
  }

  // 头部枢轴（坐于颈顶 y = 10.5u，整体等比放大至 1.20× 打造更协调可爱的 Q 版头身比，零建模改动、零发缝）
  const headGroup = new THREE.Group();
  headGroup.position.y = 10.5 * U;
  headGroup.scale.setScalar(1.20);

  const headBox = new THREE.Mesh(G.headBox, mSkin);
  headBox.position.y = 3.15 * U;
  headGroup.add(headBox);

  // 16×16 像素五官图集 + 动态表情面片联动（neutral 态透出原图集，16 套动态表情/视线跟随/说话口型无缝切换；预览开启 enableExpressions 亦可完整演示）
  if ((isPreview && !opts.enableExpressions) || isSilOnly) {
    if (isPreview && !useAtlas && !isSilOnly) {
      const mEye = mkMat('#1f2226', 0.9);
      const eyeGeo = new THREE.BoxGeometry(0.068, 0.074, 0.008);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, mEye);
        eye.position.set(sx * 0.074, 0.180, 0.160);
        headGroup.add(eye);
      }
      g.userData._previewOwnedGeos = [eyeGeo];
    }
    g.userData.exprCtrl = { humanGroup: g, headGroup, triggerEmote() {}, setExpr() {}, setActionExpr() {}, setSkinColor() {}, setBio() {}, setGaze() {}, setTalking() {}, setFaceDNA() {}, getFaceDNA: () => ({}), resetFaceDNA() {}, getImpulse: () => ({ pitch: 0, roll: 0, bounce: 0, weight: 0 }), getState: () => ({ expr: 'neutral', baseExpr: 'neutral', blinking: false, gaze: 0, talking: false }) };
  } else {
    attach3DFaceAndEmote(g, headGroup, cfg, {
      useAtlas,
      isPreview,
      patchMat: isPreview ? null : patchWatercolorHumanMat,
      isAmbient: isAmb,
      transparentOverlay: hasExprOverlay,
    });
  }

  // 分部位 3D 眼饰槽（黑框方镜 / 金丝圆镜 / 酷炫墨镜 / 星穹闪光镜）
  const faceSlots = {};
  if (!isAmb) {
    // 1) 黑框方眼镜
    glassesGroup = new THREE.Group();
    for (const sx of [-1, 1]) {
      const cx = sx * 1.38 * U;
      const topBar = new THREE.Mesh(G.glBarH, mGlasses); topBar.position.set(cx, 3.16 * U, 3.02 * U);
      const botBar = new THREE.Mesh(G.glBarH, mGlasses); botBar.position.set(cx, 1.46 * U, 3.02 * U);
      const outBar = new THREE.Mesh(G.glBarV, mGlasses); outBar.position.set(cx + sx * 0.96 * U, 2.31 * U, 3.02 * U);
      const inBar  = new THREE.Mesh(G.glBarV, mGlasses); inBar.position.set(cx - sx * 0.96 * U, 2.31 * U, 3.02 * U);
      const temple = new THREE.Mesh(G.glTemple, mGlasses); temple.position.set(sx * 3.14 * U, 2.66 * U, 1.45 * U);
      glassesGroup.add(topBar, botBar, outBar, inBar, temple);
    }
    const bridge = new THREE.Mesh(G.glBridge, mGlasses);
    bridge.position.set(0, 2.66 * U, 3.02 * U);
    glassesGroup.add(bridge);
    glassesGroup.visible = modSlots.face === 'glasses_square';
    headGroup.add(glassesGroup);
    faceSlots.glasses_square = glassesGroup;

    // 2) 金丝圆框镜
    const roundG = new THREE.Group();
    for (const sx of [-1, 1]) {
      const cx = sx * 1.38 * U;
      const tB = new THREE.Mesh(G.glRoundH, mGlasses); tB.position.set(cx, 3.14 * U, 3.04 * U);
      const bB = new THREE.Mesh(G.glRoundH, mGlasses); bB.position.set(cx, 1.50 * U, 3.04 * U);
      const oB = new THREE.Mesh(G.glRoundV, mGlasses); oB.position.set(cx + sx * 0.88 * U, 2.32 * U, 3.04 * U);
      const iB = new THREE.Mesh(G.glRoundV, mGlasses); iB.position.set(cx - sx * 0.88 * U, 2.32 * U, 3.04 * U);
      const tmp = new THREE.Mesh(G.glRoundTmp, mGlasses); tmp.position.set(sx * 3.14 * U, 2.66 * U, 1.45 * U);
      roundG.add(tB, bB, oB, iB, tmp);
    }
    const rBr = new THREE.Mesh(G.glRoundBr, mGlasses); rBr.position.set(0, 2.58 * U, 3.04 * U);
    roundG.add(rBr);
    roundG.visible = modSlots.face === 'glasses_round';
    headGroup.add(roundG);
    faceSlots.glasses_round = roundG;

    // 3) 酷炫像素墨镜
    const shadesG = new THREE.Group();
    const sBar = new THREE.Mesh(G.shadesBar, mGlasses); sBar.position.set(0, 3.04 * U, 3.06 * U);
    shadesG.add(sBar);
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(G.shadesLens, mGlasses); lens.position.set(sx * 1.42 * U, 2.32 * U, 3.06 * U);
      const tmp = new THREE.Mesh(G.glTemple, mGlasses); tmp.position.set(sx * 3.14 * U, 2.86 * U, 1.45 * U);
      shadesG.add(lens, tmp);
    }
    shadesG.visible = modSlots.face === 'sunglasses';
    headGroup.add(shadesG);
    faceSlots.sunglasses = shadesG;

    // 4) 星穹闪光镜（自习打卡解锁）
    const starG = new THREE.Group();
    for (const sx of [-1, 1]) {
      const cx = sx * 1.40 * U;
      const h1 = new THREE.Mesh(G.starRimH, mGlasses); h1.position.set(cx, 3.18 * U, 3.05 * U);
      const h2 = new THREE.Mesh(G.starRimH, mGlasses); h2.position.set(cx, 1.44 * U, 3.05 * U);
      const v1 = new THREE.Mesh(G.starRimV, mGlasses); v1.position.set(cx + sx * 1.05 * U, 2.31 * U, 3.05 * U);
      const v2 = new THREE.Mesh(G.starRimV, mGlasses); v2.position.set(cx - sx * 1.05 * U, 2.31 * U, 3.05 * U);
      const tmp = new THREE.Mesh(G.glRoundTmp, mGlasses); tmp.position.set(sx * 3.14 * U, 2.66 * U, 1.45 * U);
      starG.add(h1, h2, v1, v2, tmp);
    }
    const sBr = new THREE.Mesh(G.glRoundBr, mGlasses); sBr.position.set(0, 2.55 * U, 3.05 * U);
    starG.add(sBr);
    starG.visible = modSlots.face === 'star_glasses';
    headGroup.add(starG);
    faceSlots.star_glasses = starG;
  }

  // 全套独立 3D 发型槽（9 款基础发型可与任意头饰叠加，戴顶帽时自动收起发顶/高丸子防穿模）
  const hairSlots = {};
  const needHair = (k) => !isAmb || modSlots.hair === k;

  if (needHair('short')) {
    const hShort = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    hShort.add(top, back);
    hShort.userData.crownParts = [top];
    hairSlots.short = hShort;
  }

  if (needHair('crew')) {
    const hCrew = new THREE.Group();
    const top = new THREE.Mesh(G.crewTop, mHair); top.position.set(0, 6.49 * U, 0);
    const back = new THREE.Mesh(G.crewBack, mHairShade); back.position.set(0, 4.08 * U, -2.38 * U);
    hCrew.add(top, back);
    hCrew.userData.crownParts = [top];
    hairSlots.crew = hCrew;
  }

  let pigtailPivotL = null;
  let pigtailPivotR = null;
  if (needHair('pigtails')) {
    const hPig = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    for (const sx of [-1, 1]) {
      const tie = new THREE.Mesh(G.pigtailTie, mHeadband); tie.position.set(sx * 3.15 * U, 5.10 * U, -1.25 * U);
      const piv = new THREE.Group();
      piv.position.set(sx * 3.48 * U, 5.10 * U, -1.30 * U);
      const drop = new THREE.Mesh(G.pigtailDrop, mHair); drop.position.set(sx * 0.32 * U, -2.55 * U, -0.05 * U);
      piv.add(drop);
      if (sx < 0) pigtailPivotL = piv; else pigtailPivotR = piv;
      hPig.add(tie, piv);
    }
    hPig.add(top, back);
    hPig.userData.crownParts = [top];
    hairSlots.pigtails = hPig;
  }

  let ponytailPivot = null;
  if (needHair('ponytail')) {
    const hPony = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    const knot = new THREE.Mesh(G.ponyKnot, mHeadband); knot.position.set(-1.95 * U, 5.75 * U, -2.92 * U);
    ponytailPivot = new THREE.Group();
    ponytailPivot.position.set(-1.95 * U, 5.75 * U, -2.92 * U);
    const tail = new THREE.Mesh(G.ponyTail, mHair); tail.position.set(-1.05 * U, -2.75 * U, -0.58 * U); tail.rotation.set(0.18, 0, -0.26);
    ponytailPivot.add(tail);
    hPony.add(top, back, knot, ponytailPivot);
    hPony.userData.crownParts = [top];
    hairSlots.ponytail = hPony;
  }

  if (needHair('bun')) {
    const hBun = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    const bun = new THREE.Mesh(G.bunBall, mHair); bun.position.set(0, 7.52 * U, -1.55 * U);
    hBun.add(top, back, bun);
    hBun.userData.crownParts = [top, bun];
    hairSlots.bun = hBun;
  }

  if (needHair('bob')) {
    const hBob = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.bobBack, mHairShade); back.position.set(0, 3.08 * U, -2.42 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.bobSide, mHairShade); side.position.set(sx * 2.68 * U, 3.68 * U, -1.56 * U);
      hBob.add(side);
    }
    hBob.add(top, back);
    hBob.userData.crownParts = [top];
    hairSlots.bob = hBob;
  }

  if (needHair('spiky')) {
    const hSpiky = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    const spMid = new THREE.Mesh(G.spikeMain, mHair); spMid.position.set(0, 7.36 * U, 0.85 * U); spMid.rotation.x = 0.25;
    const spL = new THREE.Mesh(G.spikeSide, mHair); spL.position.set(-1.8 * U, 7.12 * U, 0.55 * U); spL.rotation.set(0.2, 0, 0.25);
    const spR = new THREE.Mesh(G.spikeSide, mHair); spR.position.set(1.8 * U, 7.12 * U, 0.55 * U); spR.rotation.set(0.2, 0, -0.25);
    const spBack = new THREE.Mesh(G.spikeMain, mHairShade); spBack.position.set(0, 7.22 * U, -1.05 * U); spBack.rotation.x = -0.22;
    hSpiky.add(top, back, spMid, spL, spR, spBack);
    hSpiky.userData.crownParts = [top, spMid, spL, spR, spBack];
    hairSlots.spiky = hSpiky;
  }

  if (needHair('pompadour')) {
    const hPomp = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.63 * U, -2.42 * U);
    const crest = new THREE.Mesh(G.pompTop, mHair); crest.position.set(0, 7.20 * U, 0.48 * U); crest.rotation.x = -0.06;
    hPomp.add(top, back, crest);
    hPomp.userData.crownParts = [top, crest];
    hairSlots.pompadour = hPomp;
  }

  let longBackPivot = null;
  if (needHair('long')) {
    const hLong = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.62 * U, 0);
    longBackPivot = new THREE.Group();
    longBackPivot.position.set(0, 6.75 * U, -2.36 * U);
    const lBack = new THREE.Mesh(G.longBack, mHairShade); lBack.position.set(0, -5.12 * U, 0);
    longBackPivot.add(lBack);
    for (const sx of [-1, 1]) {
      const strand = new THREE.Mesh(G.longSide, mHairShade); strand.position.set(sx * 2.68 * U, 2.95 * U, -1.56 * U);
      hLong.add(strand);
    }
    hLong.add(top, longBackPivot);
    hLong.userData.crownParts = [top];
    hairSlots.long = hLong;
  }

  for (const [k, slot] of Object.entries(hairSlots)) {
    slot.visible = k === modSlots.hair;
    if (Array.isArray(slot.userData.crownParts) && slot.userData.crownParts.length) {
      const cg = new THREE.Group();
      for (const cp of slot.userData.crownParts) cg.add(cp);
      cg.visible = !modSlots.hasCrownHat;
      slot.add(cg);
      slot.userData.crownGroup = cg;
    }
    headGroup.add(slot);
  }

  // 全套独立 3D 头饰/帽饰槽（可叠戴在任意发型上！）
  const headwearSlots = {};
  const needHw = (k) => !isAmb || modSlots.headwear === k;

  if (needHw('cap')) {
    const hwCap = new THREE.Group();
    const crown = new THREE.Mesh(G.capCrown, mCap); crown.position.set(0, 6.88 * U, -0.1 * U);
    capFrontWhite = new THREE.Mesh(G.capFrontW, mAccentWhite); capFrontWhite.position.set(0, 6.92 * U, 3.02 * U);
    capFrontWhite.visible = !useAtlas;
    const brim = new THREE.Mesh(G.capBrim, mCap); brim.position.set(0, 5.98 * U, 3.7 * U);
    hwCap.add(crown, capFrontWhite, brim);
    headwearSlots.cap = hwCap;
  }
  if (needHw('bucket')) {
    const hwBucket = new THREE.Group();
    const crown = new THREE.Mesh(G.bucketCrown, mCap); crown.position.set(0, 7.12 * U, -0.05 * U);
    const band = new THREE.Mesh(G.bucketBand, mCapBand); band.position.set(0, 6.22 * U, -0.05 * U);
    const brim = new THREE.Mesh(G.bucketBrim, mCap); brim.position.set(0, 5.86 * U, 0.05 * U);
    hwBucket.add(crown, band, brim);
    headwearSlots.bucket = hwBucket;
  }
  if (needHw('beanie')) {
    const hwBeanie = new THREE.Group();
    const cuff = new THREE.Mesh(G.beanieCuff, mBeanie); cuff.position.set(0, 6.22 * U, -0.1 * U);
    const top = new THREE.Mesh(G.beanieTop, mBeanie); top.position.set(0, 7.52 * U, -0.1 * U);
    const pom = new THREE.Mesh(G.beaniePom, mSock); pom.position.set(0, 8.92 * U, -0.1 * U);
    hwBeanie.add(cuff, top, pom);
    headwearSlots.beanie = hwBeanie;
  }
  if (needHw('sport_band')) {
    const hwBand = new THREE.Group();
    const band = new THREE.Mesh(G.bandSport, mHeadband); band.position.set(0, 5.75 * U, -0.08 * U);
    const wLine = new THREE.Mesh(G.bandWhite, mAccentWhite); wLine.position.set(0, 5.75 * U, -0.08 * U);
    wLine.visible = !useAtlas;
    hwBand.add(band, wLine);
    headwearSlots.sport_band = hwBand;
  }
  if (needHw('hair_clip')) {
    const hwClip = new THREE.Group();
    const clip = new THREE.Mesh(G.hairClip, mHeadband);
    clip.position.set(1.85 * U, 5.25 * U, 3.04 * U);
    clip.rotation.z = -0.18;
    hwClip.add(clip);
    headwearSlots.hair_clip = hwClip;
  }
  let headbandGroup = null;
  let bandTailL = null;
  let bandTailR = null;
  if (needHw('kunio_band')) {
    headbandGroup = new THREE.Group();
    const mBand = mkMat(cfg.headbandColor || '#ffcf54', 0.85);
    const bandMesh = new THREE.Mesh(G.headband, mBand); bandMesh.position.set(0, 5.35 * U, 0);
    bandTailL = new THREE.Mesh(G.headbandTail, mBand); bandTailL.position.set(-0.9 * U, 4.9 * U, -3.9 * U); bandTailL.rotation.set(-0.20, -0.22, 0);
    bandTailR = new THREE.Mesh(G.headbandTail, mBand); bandTailR.position.set(0.9 * U, 4.6 * U, -3.9 * U); bandTailR.rotation.set(-0.32, 0.22, 0);
    headbandGroup.add(bandMesh, bandTailL, bandTailR);
    headwearSlots.kunio_band = headbandGroup;
  }
  if (needHw('beret')) {
    const hwBeret = new THREE.Group();
    const disc = new THREE.Mesh(G.beretDisc, mCap);
    disc.position.set(-0.25 * U, 6.85 * U, -0.1 * U);
    disc.rotation.z = 0.14;
    const stem = new THREE.Mesh(G.beretStem, mCap);
    stem.position.set(-0.40 * U, 7.82 * U, -0.1 * U);
    stem.rotation.z = 0.14;
    hwBeret.add(disc, stem);
    headwearSlots.beret = hwBeret;
  }
  if (needHw('headphone')) {
    const hwHp = new THREE.Group();
    const arch = new THREE.Mesh(G.hpArch, mCap); arch.position.set(0, 8.05 * U, -0.1 * U);
    hwHp.add(arch);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(G.hpSide, mCap); arm.position.set(sx * 3.55 * U, 6.35 * U, -0.1 * U);
      const cup = new THREE.Mesh(G.hpCup, mCap); cup.position.set(sx * 3.65 * U, 3.85 * U, -0.1 * U);
      hwHp.add(arm, cup);
    }
    headwearSlots.headphone = hwHp;
  }
  if (needHw('tomato_crown')) {
    const hwTom = new THREE.Group();
    const band = new THREE.Mesh(G.tomatoBand, mCap); band.position.set(0, 7.65 * U, 0.1 * U);
    const body = new THREE.Mesh(G.tomatoBody, mCap); body.position.set(0, 8.75 * U, 0.2 * U);
    const leaf = new THREE.Mesh(G.tomatoLeaf, mCap); leaf.position.set(0, 9.85 * U, 0.2 * U);
    hwTom.add(band, body, leaf);
    headwearSlots.tomato_crown = hwTom;
  }
  if (needHw('grad_cap')) {
    const hwGrad = new THREE.Group();
    const base = new THREE.Mesh(G.gradBase, mCap); base.position.set(0, 6.75 * U, -0.1 * U);
    const board = new THREE.Mesh(G.gradBoard, mCap); board.position.set(0, 7.65 * U, -0.05 * U); board.rotation.y = Math.PI * 0.25;
    const tassel = new THREE.Mesh(G.gradTassel, mCap); tassel.position.set(3.45 * U, 6.45 * U, 1.45 * U);
    hwGrad.add(base, board, tassel);
    headwearSlots.grad_cap = hwGrad;
  }
  if (needHw('aero_goggles')) {
    const hwGog = new THREE.Group();
    const strap = new THREE.Mesh(G.gogStrap, mCap); strap.position.set(0, 5.85 * U, -0.05 * U);
    hwGog.add(strap);
    for (const sx of [-1, 1]) {
      const fr = new THREE.Mesh(G.gogFrame, mCap); fr.position.set(sx * 1.45 * U, 5.95 * U, 3.05 * U);
      const ln = new THREE.Mesh(G.gogLens, mCap); ln.position.set(sx * 1.45 * U, 5.95 * U, 3.16 * U);
      hwGog.add(fr, ln);
    }
    headwearSlots.aero_goggles = hwGog;
  }

  for (const [k, slot] of Object.entries(headwearSlots)) {
    slot.visible = k === modSlots.headwear;
    headGroup.add(slot);
  }
  upperBody.add(headGroup);

  // 分部位 3D 背部配件槽（双肩包 / 复古帆布斜挎包 / 轻便抽绳包 / 卷卷书翼 / 星航喷气包）
  const backSlots = {};
  const needBk = (k) => !isAmb || modSlots.back === k;
  const backpackMesh = new THREE.Group();
  if (needBk('backpack')) {
    const packBody = new THREE.Mesh(G.packBody, mPack); packBody.position.set(0, 5.7 * U, -2.9 * U);
    const packPocket = new THREE.Mesh(G.packPocket, mPackPocket); packPocket.position.set(0, 4.0 * U, -4.1 * U);
    backpackMesh.add(packBody, packPocket);
    backpackMesh.visible = modSlots.back === 'backpack';
    upperBody.add(backpackMesh);
    backSlots.backpack = backpackMesh;
  }
  if (needBk('messenger')) {
    const msgG = new THREE.Group();
    const bag = new THREE.Mesh(G.msgBag, mPack);
    bag.position.set(-2.35 * U, 2.35 * U, -2.15 * U);
    bag.rotation.y = 0.25;
    msgG.add(bag);
    msgG.visible = modSlots.back === 'messenger';
    upperBody.add(msgG);
    backSlots.messenger = msgG;
  }
  if (needBk('drawstring')) {
    const drG = new THREE.Group();
    const bag = new THREE.Mesh(G.drawBag, mPack);
    bag.position.set(0, 5.45 * U, -2.55 * U);
    drG.add(bag);
    drG.visible = modSlots.back === 'drawstring';
    upperBody.add(drG);
    backSlots.drawstring = drG;
  }
  if (needBk('study_wings')) {
    const wG = new THREE.Group();
    const sp = new THREE.Mesh(G.wingSpine, mPack); sp.position.set(0, 6.2 * U, -2.25 * U);
    wG.add(sp);
    for (const sx of [-1, 1]) {
      const p1 = new THREE.Mesh(G.wingPanel, mPack); p1.position.set(sx * 2.45 * U, 6.8 * U, -2.75 * U); p1.rotation.set(0.10, -sx * 0.34, sx * 0.18);
      const p2 = new THREE.Mesh(G.wingTip, mPack); p2.position.set(sx * 4.25 * U, 5.4 * U, -3.35 * U); p2.rotation.set(0.14, -sx * 0.44, sx * 0.32);
      wG.add(p1, p2);
    }
    wG.visible = modSlots.back === 'study_wings';
    upperBody.add(wG);
    backSlots.study_wings = wG;
  }
  if (needBk('jetpack')) {
    const jG = new THREE.Group();
    const br = new THREE.Mesh(G.jetBridge, mPack); br.position.set(0, 6.2 * U, -2.55 * U);
    jG.add(br);
    for (const sx of [-1, 1]) {
      const tk = new THREE.Mesh(G.jetTank, mPack); tk.position.set(sx * 1.55 * U, 6.1 * U, -3.05 * U);
      const nz = new THREE.Mesh(G.jetNozzle, mPack); nz.position.set(sx * 1.55 * U, 3.05 * U, -3.05 * U);
      jG.add(tk, nz);
    }
    jG.visible = modSlots.back === 'jetpack';
    upperBody.add(jG);
    backSlots.jetpack = jG;
  }

  // 体素双节弯曲手臂（支持棒球服白袖 / 拼色冲锋衣双色袖 / 原版国夫无袖裸臂 / 运动短袖裸小臂）
  const armUpperMeshes = [];
  const armElbowMeshes = [];
  const armLowerMeshes = [];
  const buildArm = (sx) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 4.22 * U, 9.2 * U, 0);

    const upperMat = cfg.sleeveless ? mSkin : mSleeve;
    const upperArm = new THREE.Mesh(cfg.sleeveless ? G.upperArmBare : G.upperArm, upperMat);
    upperArm.position.y = -1.6 * U;
    shoulder.add(upperArm);
    armUpperMeshes.push(upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -4.0 * U;
    const bareLowerArm = Boolean(cfg.sleeveless || cfg.shortSleeve);
    const lowerMat = bareLowerArm ? mSkin : mSleeve;

    const elbowJoint = new THREE.Mesh(bareLowerArm ? G.elbowJointBare : G.elbowJoint, lowerMat);
    elbowJoint.position.y = 0;
    forearm.add(elbowJoint);
    armElbowMeshes.push(elbowJoint);

    const lowerArm = new THREE.Mesh(bareLowerArm ? G.lowerArmBare : G.lowerArm, lowerMat);
    lowerArm.position.y = -1.6 * U;
    armLowerMeshes.push(lowerArm);
    const hand = new THREE.Mesh(G.hand, mSkin);
    hand.position.y = -4.25 * U;
    forearm.add(lowerArm, hand);

    const handSlot = new THREE.Group();
    handSlot.position.y = -4.3 * U;
    forearm.add(handSlot);

    shoulder.add(forearm);
    upperBody.add(shoulder);
    return { arm: shoulder, forearm, handSlot };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 体素双节弯曲腿（支持长裤 ↔ 百褶裙露小腿条纹白袜 ↔ 原版运动短裤裸小腿动态切换）
  const legThighMeshes = [];
  const legLowerMeshes = [];
  const legSockMeshes = [];
  const buildLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 1.62 * U, 11.6 * U, 0);

    const thigh = new THREE.Mesh(G.thigh, cfg.skirt ? mSkin : mPants);
    thigh.position.y = -2.9 * U;
    hip.add(thigh);
    legThighMeshes.push(thigh);

    const shin = new THREE.Group();
    shin.position.y = -5.8 * U;

    const bareLeg = cfg.shorts || cfg.skirt;
    const kneeJoint = new THREE.Mesh(G.kneeJoint, bareLeg ? mSkin : mPants);
    kneeJoint.position.y = 0;
    shin.add(kneeJoint);
    legLowerMeshes.push(kneeJoint);

    const shinUp = new THREE.Mesh(G.shinUpper, bareLeg ? mSkin : mPants);
    shinUp.position.y = -1.25 * U;
    shin.add(shinUp);
    legLowerMeshes.push(shinUp);

    const cuffMat = cfg.skirt ? mSock : cfg.shorts ? mSkin : mPantsDark;
    const shinCuff = new THREE.Mesh(G.shinCuff, cuffMat);
    shinCuff.position.y = -3.25 * U;
    shin.add(shinCuff);
    legSockMeshes.push(shinCuff);

    // 彩色鞋面 + 洁白鞋底（精准落于世界 y = 0.000m）
    const shoeUp = new THREE.Mesh(G.shoeUpper, mShoeUpper);
    shoeUp.position.set(0, -4.575 * U, 0.45 * U);
    const shoeSl = new THREE.Mesh(G.shoeSole, mShoeSole);
    shoeSl.position.set(0, -5.475 * U, 0.45 * U);
    shin.add(shoeUp, shoeSl);

    hip.add(shin);
    bodyRoot.add(hip);
    return { leg: hip, shin };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 全校路人与操场 NPC（isAmb && useAtlas）：将同一刚性骨骼下共享皮肤图集的子部件合批为单网格（31 → 10 DrawCall，零外观差异）
  let lightHairSlots = hairSlots;
  let lightHeadwearSlots = headwearSlots;
  let lightBackpackFlag = backpackMesh;
  if (isAmb && useAtlas && mSkinAtlas) {
    const collectVisMeshes = (nodes) => {
      const out = [];
      for (const n of nodes) {
        if (!n) continue;
        if (n.isMesh) { if (n.visible) out.push(n); }
        else n.traverse((c) => {
          if (!c.isMesh) return;
          let vis = true, p = c;
          while (p && p !== n.parent) { if (!p.visible) { vis = false; break; } p = p.parent; }
          if (vis) out.push(c);
        });
      }
      return out;
    };

    // 1) 头部 = headBox + 当前发型 + 当前头饰 → 1 Mesh
    const activeHairSlot = hairSlots[modSlots.hair];
    const activeHwSlot = headwearSlots[modSlots.headwear];
    const headParts = collectVisMeshes([headBox, activeHairSlot, activeHwSlot]);
    const headGeo = mergeRigidBoneMeshes(`head:${modSlots.hair}:${modSlots.headwear}`, headGroup, headParts);
    headGroup.remove(headBox);
    for (const slot of Object.values(hairSlots)) headGroup.remove(slot);
    for (const slot of Object.values(headwearSlots)) headGroup.remove(slot);
    headGroup.add(new THREE.Mesh(headGeo, mSkinAtlas));
    lightHairSlots = { [modSlots.hair]: { visible: true } };
    lightHeadwearSlots = modSlots.headwear !== 'none' ? { [modSlots.headwear]: { visible: true } } : {};

    // 2) 躯干 = torsoUpper + torsoHem + neckMesh + (可选 backpack / 百褶裙 / 白大褂下摆 / 针织围巾 / 翻毛领) → 1 Mesh
    const torsoNodes = [torsoUpper, torsoHem, neckMesh];
    const activeBackSlot = backSlots[modSlots.back];
    const activeNeckSlot = neckSlots[modSlots.neck === 'anniversary_scarf' ? 'scarf' : modSlots.neck];
    const hasPack = !!(activeBackSlot && activeBackSlot.visible && activeBackSlot.parent === upperBody);
    const hasSkirt = !!(skirtGroup && skirtGroup.visible && skirtGroup.parent === upperBody);
    const hasCoat = !!(labCoatGroup && labCoatGroup.visible && labCoatGroup.parent === upperBody);
    const hasNeck = !!(activeNeckSlot && activeNeckSlot.visible && activeNeckSlot.parent === upperBody);
    const hasCollar = !!(collarGroup && collarGroup.visible && collarGroup.parent === upperBody);
    if (hasPack) torsoNodes.push(activeBackSlot);
    if (hasSkirt) torsoNodes.push(skirtGroup);
    if (hasCoat) torsoNodes.push(labCoatGroup);
    if (hasNeck) torsoNodes.push(activeNeckSlot);
    if (hasCollar) torsoNodes.push(collarGroup);
    const torsoParts = collectVisMeshes(torsoNodes);
    const torsoKey = `torso:${modSlots.back}:${hasSkirt ? 1 : 0}:${hasCoat ? 1 : 0}:${modSlots.neck}:${hasCollar ? 1 : 0}`;
    const torsoGeo = mergeRigidBoneMeshes(torsoKey, upperBody, torsoParts);
    upperBody.remove(torsoUpper, torsoHem, neckMesh, chestBandMesh, placketMesh);
    for (const bs of Object.values(backSlots)) if (bs.parent === upperBody) upperBody.remove(bs);
    for (const ns of Object.values(neckSlots)) if (ns.parent === upperBody) upperBody.remove(ns);
    if (skirtGroup && skirtGroup.parent === upperBody) upperBody.remove(skirtGroup);
    if (labCoatGroup && labCoatGroup.parent === upperBody) upperBody.remove(labCoatGroup);
    if (collarGroup && collarGroup.parent === upperBody) upperBody.remove(collarGroup);
    upperBody.add(new THREE.Mesh(torsoGeo, mSkinAtlas));
    lightBackpackFlag = { visible: modSlots.back !== 'none' };

    // 3) 左右小臂（elbow + lowerArm + hand）→ 各 1 Mesh（保留 handSlot 挂球拍）
    const bareArmKey = `forearm:${(cfg.sleeveless || cfg.shortSleeve) ? 1 : 0}`;
    for (const armRec of [leftArm, rightArm]) {
      const fa = armRec.forearm;
      const faMeshes = fa.children.filter((c) => c.isMesh);
      const faGeo = mergeRigidBoneMeshes(bareArmKey, fa, faMeshes);
      for (const m of faMeshes) fa.remove(m);
      fa.add(new THREE.Mesh(faGeo, mSkinAtlas));
    }

    // 4) 左右小腿+鞋（knee + shinUp + shinCuff + shoeUp + shoeSl）→ 各 1 Mesh
    const bareLegKey = `shin:${(cfg.shorts || cfg.skirt) ? 1 : 0}`;
    for (const legRec of [leftLeg, rightLeg]) {
      const sh = legRec.shin;
      const shMeshes = sh.children.filter((c) => c.isMesh);
      const shGeo = mergeRigidBoneMeshes(bareLegKey, sh, shMeshes);
      for (const m of shMeshes) sh.remove(m);
      sh.add(new THREE.Mesh(shGeo, mSkinAtlas));
    }
  }

  g.userData.limbs = {
    bodyRoot, upperBody, headGroup,
    _baseUpperBodyY: 11.6 * U,
    legL: leftLeg.leg, legR: rightLeg.leg,
    shinL: leftLeg.shin, shinR: rightLeg.shin,
    armL: leftArm.arm, armR: rightArm.arm,
    forearmL: leftArm.forearm, forearmR: rightArm.forearm,
    handSlotR: rightArm.handSlot,
    bandTailL, bandTailR,
    pigtailPivotL, pigtailPivotR, ponytailPivot, longBackPivot,
    skirtPivot, skirtClothMesh, skirtFrontPivot, skirtBackPivot, skirtSideLPivot, skirtSideRPivot,
    scarfTailPivot, coatBackPivot, coatSideLPivot, coatSideRPivot,
  };
  g.userData.parts = {
    useAtlas, skinTex, mSkinAtlas, isPreview,
    skinCfg: { ...cfg },
    mShirt, mShirtDark, mSleeve, mStripe, mPants, mPantsDark, mSkin, mSock,
    mHair, mHairShade, mShoeUpper, mCap, mCapBand, mBeanie,
    mCollar, mScarf, mHeadband, mPack, mPackPocket,
    hairSlots: lightHairSlots, headwearSlots: lightHeadwearSlots,
    faceSlots, neckSlots, backSlots,
    backpackMesh: lightBackpackFlag, headbandGroup,
    torsoHem, chestBandMesh, placketMesh, plaidGroup, collarGroup, scarfGroup,
    labCoatGroup, skirtGroup, glassesGroup, capFrontWhite,
    armUpperMeshes, armElbowMeshes, armLowerMeshes, legThighMeshes, legLowerMeshes, legSockMeshes,
  };
  g.userData.isPlayer = !!cfg.isPlayer;
  g.userData.patchWatercolorMat = (mat) => (isPreview ? mat : patchWatercolorHumanMat(mat));
  g.userData.rebuildMergedMeshes = () => {
    if (!isAmb && !isPreview && !isSilOnly && useAtlas) mergeHumanDrawCalls(g);
  };
  g.userData.setSleeveGeometry = ({ shortSleeve = false, sleeveless = false } = {}) => {
    if (!useAtlas) return;
    if (armUpperMeshes) {
      const uGeo = sleeveless ? G.upperArmBare : G.upperArm;
      for (const m of armUpperMeshes) m.geometry = uGeo;
    }
    const bareLower = Boolean(sleeveless || shortSleeve);
    if (armElbowMeshes) {
      const eGeo = bareLower ? G.elbowJointBare : G.elbowJoint;
      for (const m of armElbowMeshes) m.geometry = eGeo;
    }
    if (armLowerMeshes) {
      const lGeo = bareLower ? G.lowerArmBare : G.lowerArm;
      for (const m of armLowerMeshes) m.geometry = lGeo;
    }
  };
  if (cfg.bodyDNA) applyBodyDNA(g, cfg.bodyDNA);
  if (!isPreview && !cfg.skipPlanarRegistry) ALL_PLANAR_HUMANS.add(g);
  if (isAmb && useAtlas && mSkinAtlas) g.userData.drawMergedStatic = true;
  else if (!isAmb && !isPreview && !isSilOnly && useAtlas) mergeHumanDrawCalls(g);
  return g;
}

export function applyPixelHumanBodyDNA(human, bodyDna) {
  return applyBodyDNA(human, bodyDna);
}

/**
 * 统一把 14 套北航穿搭配置应用到任意 3D 体素小人（主角 / 3D 换装展台 / 联机好友共用）
*/
export function applyPixelHumanOutfit(human, partial) {
  const p = human?.userData?.parts;
  if (!p || !partial) return;
  const G = getHumanGeos();
  const isModular = Boolean(
    partial.wardrobe ||
    partial.topStyle ||
    partial.headwearStyle ||
    partial.bottomStyle ||
    partial.shoeStyle ||
    partial.faceStyle ||
    partial.neckStyle ||
    partial.backStyle
  );
  const full = isModular
    ? resolveCharacterCfgFromWardrobe(partial.wardrobe || wardrobeFromLegacyOutfit(partial))
    : typeof partial.hdCharId === 'number'
      ? buildCampusOutfit(partial.hdCharId, {
          customHairColor: partial.customHairColor || '',
          customShirtColor: partial.customShirtColor || '',
          customPantsColor: partial.customPantsColor || '',
        })
      : partial;

  const merged = { ...(p.skinCfg || OUTFIT_DEFAULTS), ...full };
  if (p.skinCfg && p.skinCfg._hasExprOverlay !== undefined) {
    merged._hasExprOverlay = Boolean(p.skinCfg._hasExprOverlay);
  }
  p.skinCfg = merged;
  const mod = resolveModularVisualSlots(merged);

  if (p.useAtlas) {
    // 2× 高密像素皮肤单图集就地重绘（主角/展台零显存泄漏，联机角色自动切换共享皮肤）
    if (p.skinTex && p.skinTex.userData?._mutableSkin) {
      updateMutablePixelSkinTexture(p.skinTex, merged);
    } else if (p.mSkinAtlas) {
      const nextTex = createOrGetPixelSkinTexture(merged);
      if (nextTex) {
        if (p.mSkinAtlas.userData?._sharedAtlas) {
          const nextMat = getSharedSkinAtlasMat(nextTex);
          human.traverse((obj) => {
            if (obj.isMesh && obj.material === p.mSkinAtlas) obj.material = nextMat;
          });
          p.mSkinAtlas = nextMat;
          p.skinTex = nextTex;
        } else {
          p.mSkinAtlas.map = nextTex;
          p.mSkinAtlas.needsUpdate = true;
          p.skinTex = nextTex;
        }
      }
    }
    if (p.collarGroup) p.collarGroup.visible = mod.topStyle === 'pilot_jacket' || mod.topStyle === 'aero_flight_suit';
    if (p.plaidGroup) p.plaidGroup.visible = false;
    if (p.chestBandMesh) p.chestBandMesh.visible = false;
    if (p.placketMesh) p.placketMesh.visible = false;
    if (p.labCoatGroup) p.labCoatGroup.visible = Boolean(merged.longCoat);
    if (p.skirtGroup) p.skirtGroup.visible = Boolean(merged.skirt);

    // 无袖 / 短袖 / 长袖手臂 UV 几何体无缝切换
    if (p.armUpperMeshes) {
      const uGeo = merged.sleeveless ? G.upperArmBare : G.upperArm;
      for (const m of p.armUpperMeshes) m.geometry = uGeo;
    }
    const bareLower = Boolean(merged.sleeveless || merged.shortSleeve);
    if (p.armElbowMeshes) {
      const eGeo = bareLower ? G.elbowJointBare : G.elbowJoint;
      for (const m of p.armElbowMeshes) m.geometry = eGeo;
    }
    if (p.armLowerMeshes) {
      const lGeo = bareLower ? G.lowerArmBare : G.lowerArm;
      for (const m of p.armLowerMeshes) m.geometry = lGeo;
    }
  } else {
    if (full.shirtColor) {
      p.mShirt.color.set(full.shirtColor);
      if (p.mShirtDark) p.mShirtDark.color.setHex(shadeHex(full.shirtColor, 0.78));
    }
    if (p.mSleeve) {
      const slCol = full.sleeveColor || (full.shirtColor ? shadeHex(full.shirtColor, 0.84) : null);
      if (slCol !== null) {
        if (typeof slCol === 'number') p.mSleeve.color.setHex(slCol);
        else p.mSleeve.color.set(slCol);
      }
    }
    if (full.stripeColor && p.mStripe) {
      p.mStripe.color.set(full.stripeColor);
    }
    if (full.pantsColor) {
      p.mPants.color.set(full.pantsColor);
      if (p.mPantsDark) p.mPantsDark.color.setHex(shadeHex(full.pantsColor, 0.78));
    }
    if (full.hairColor) {
      p.mHair.color.set(full.hairColor);
      if (p.mHairShade) p.mHairShade.color.setHex(shadeHex(full.hairColor, 0.72));
    }
    if (full.shoeColor && p.mShoeUpper) p.mShoeUpper.color.set(full.shoeColor);
    if (full.capColor && p.mCap) {
      p.mCap.color.set(full.capColor);
      if (p.mCapBand) p.mCapBand.color.setHex(shadeHex(full.capColor, 0.72));
    }
    if (full.beanieColor && p.mBeanie) p.mBeanie.color.set(full.beanieColor);
    if (full.headbandColor && p.mHeadband) p.mHeadband.color.set(full.headbandColor);
    if (full.packColor && p.mPack) {
      p.mPack.color.set(full.packColor);
      if (p.mPackPocket) p.mPackPocket.color.setHex(shadeHex(full.packColor, 1.24));
    }
    if (p.collarGroup) {
      const hasCollar = Boolean(full.collarColor);
      p.collarGroup.visible = hasCollar;
      if (hasCollar && p.mCollar) p.mCollar.color.set(full.collarColor);
    }
    if (p.scarfGroup) {
      const hasScarf = Boolean(full.scarfColor);
      p.scarfGroup.visible = hasScarf;
      if (hasScarf && p.mScarf) p.mScarf.color.set(full.scarfColor);
    }
    if (p.plaidGroup) p.plaidGroup.visible = Boolean(full.plaid);
    if (p.chestBandMesh) p.chestBandMesh.visible = Boolean(full.stripeColor) && !full.plaid;
    if (p.placketMesh) p.placketMesh.visible = !full.stripeColor && !full.plaid && !full.sleeveless;
    if (p.labCoatGroup) p.labCoatGroup.visible = Boolean(full.longCoat);
    if (p.torsoHem) p.torsoHem.material = full.longCoat ? p.mShirt : p.mPants;
    if (p.glassesGroup) p.glassesGroup.visible = Boolean(full.glasses);
    if (p.skirtGroup) p.skirtGroup.visible = Boolean(full.skirt);

    if (p.armUpperMeshes && p.armLowerMeshes) {
      const uMat = full.sleeveless ? p.mSkin : p.mSleeve;
      const lMat = (full.sleeveless || full.shortSleeve) ? p.mSkin : p.mSleeve;
      for (const m of p.armUpperMeshes) m.material = uMat;
      if (p.armElbowMeshes) for (const m of p.armElbowMeshes) m.material = lMat;
      for (const m of p.armLowerMeshes) m.material = lMat;
    }

    if (p.legThighMeshes && p.legLowerMeshes && p.legSockMeshes) {
      const isSkirt = Boolean(full.skirt);
      const isShorts = Boolean(full.shorts);
      const bareLower = isSkirt || isShorts;
      for (const m of p.legThighMeshes) m.material = isSkirt ? p.mSkin : p.mPants;
      for (const m of p.legLowerMeshes) m.material = bareLower ? p.mSkin : p.mPants;
      for (const m of p.legSockMeshes) m.material = isSkirt ? p.mSock : isShorts ? p.mSkin : p.mPantsDark;
    }
  }

  if (p.hairSlots) {
    const hairDiyActive = Boolean(human.userData?._hairDiyActive);
    const targetHair = p.hairSlots[mod.hair] ? mod.hair : 'short';
    for (const [k, slot] of Object.entries(p.hairSlots)) {
      slot.visible = !hairDiyActive && (k === targetHair);
      if (slot.userData?.crownGroup) {
        slot.userData.crownGroup.visible = !hairDiyActive && !mod.hasCrownHat;
      }
    }
  }
  if (p.headwearSlots) {
    for (const [k, slot] of Object.entries(p.headwearSlots)) {
      slot.visible = k === mod.headwear;
    }
  }
  if (p.faceSlots) {
    for (const [k, slot] of Object.entries(p.faceSlots)) {
      slot.visible = k === mod.face;
    }
  } else if (p.glassesGroup) {
    p.glassesGroup.visible = mod.face === 'glasses_square';
  }
  if (p.neckSlots) {
    const activeNeckKey = mod.neck === 'anniversary_scarf' ? 'scarf' : mod.neck;
    for (const [k, slot] of Object.entries(p.neckSlots)) {
      slot.visible = k === activeNeckKey;
    }
  } else if (p.scarfGroup) {
    p.scarfGroup.visible = mod.neck === 'scarf' || mod.neck === 'anniversary_scarf';
  }
  if (p.backSlots) {
    for (const [k, slot] of Object.entries(p.backSlots)) {
      slot.visible = k === mod.back;
    }
  } else if (p.backpackMesh) {
    p.backpackMesh.visible = mod.back !== 'none';
  }
  if (human.userData?.exprCtrl?.setBio) {
    human.userData.exprCtrl.setBio(merged);
  } else if (human.userData?.exprCtrl?.setSkinColor && merged.skinColor) {
    human.userData.exprCtrl.setSkinColor(merged.skinColor);
  }
  // 同步 DIY 造型工坊捏脸/眼镜/手绘发型/服饰/帽饰/体型，确保室内公寓与室外校园 100% 一致
  if (partial && 'diyAvatar' in partial) {
    if (partial.diyAvatar) {
      applyDiyAvatarToHuman(human, partial.diyAvatar);
    } else if (human.userData?._diyCtrl) {
      try { human.userData._diyCtrl.dispose?.(); } catch {}
      human.userData._diyCtrl = null;
      if (p.hairSlots) {
        const targetHair = p.hairSlots[mod.hair] ? mod.hair : 'short';
        for (const [k, slot] of Object.entries(p.hairSlots)) {
          slot.visible = k === targetHair;
          if (slot.userData?.crownGroup) slot.userData.crownGroup.visible = !mod.hasCrownHat;
        }
      }
    }
  }
  if (human.userData.limbs && !p.isPreview) mergeHumanDrawCalls(human);
}

// ========================
// 3D 方块小人交互动作系统（坐下 / 表演吉他 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平）
// - 主校园大地图 + 虚拟社区大厅/街道/小屋 + 多人联机实时共用同一套骨骼姿态与 3D 乐器道具！
// ========================
export const CHARACTER_ACTIONS = [
  { id: 'sit',         icon: '', label: '坐下',     en: 'Sit',         fr: 'Asseoir',       loop: true,  duration: 0,    headYOffset: -0.48, key: '1' },
  { id: 'perform',     icon: '', label: '表演',     en: 'Perform',     fr: 'Jouer',         loop: true,  duration: 0,    headYOffset:  0.04, key: '2' },
  { id: 'dance',       icon: '', label: '跳舞',     en: 'Dance',       fr: 'Danser',        loop: true,  duration: 0,    headYOffset:  0.08, key: '3' },
  { id: 'wave',        icon: '', label: '招手',     en: 'Wave',        fr: 'Saluer',        loop: false, duration: 3.4,  headYOffset:  0.02, key: '4' },
  { id: 'clap',        icon: '', label: '鼓掌',     en: 'Clap',        fr: 'Applaudir',     loop: true,  duration: 0,    headYOffset:  0.02, key: '5' },
  { id: 'cheer',       icon: '', label: '欢呼',     en: 'Cheer',       fr: 'Acclamer',      loop: true,  duration: 0,    headYOffset:  0.14, key: '6' },
  { id: 'bow',         icon: '', label: '鞠躬',     en: 'Bow',         fr: 'Saluer bas',    loop: false, duration: 2.6,  headYOffset: -0.22, key: '7' },
  { id: 'sleep',       icon: '', label: '躺平',     en: 'Lie Down',    fr: 'Allonger',      loop: true,  duration: 0,    headYOffset: -1.16, key: '8' },
  { id: 'laugh',       icon: '', label: '大笑',     en: 'Laugh',       fr: 'Rire',          loop: true,  duration: 0,    headYOffset:  0.05, key: '' },
  { id: 'shrug',       icon: '', label: '摊手',     en: 'Shrug',       fr: 'Hausser',       loop: false, duration: 2.8,  headYOffset:  0.01, key: '' },
  { id: 'sparkler',    icon: '', label: '放烟花',   en: 'Sparkler',    fr: 'Cierge',        loop: true,  duration: 0,    headYOffset:  0.06, key: '' },
  { id: 'call_wave',   icon: '', label: '呼唤',     en: 'Call',        fr: 'Appel',         loop: false, duration: 1.15, headYOffset:  0.24, key: '' },
  { id: 'send_heart',  icon: '', label: '发射爱心', en: 'Send Heart',  fr: 'Cœur',          loop: false, duration: 2.35, headYOffset:  0.06, key: '' },
  { id: 'high_five',   icon: '', label: '击掌',     en: 'High Five',   fr: 'Tape m’en 5',   loop: false, duration: 1.5,  headYOffset:  0.08, key: '', duoOnly: true },
  { id: 'wish',        icon: '', label: '许愿',     en: 'Wish',        fr: 'Vœu',           loop: false, duration: 5.2,  headYOffset:  0.04, key: '' },
  { id: 'give_flower', icon: '', label: '送花',     en: 'Give Flower', fr: 'Offrir fleurs', loop: true,  duration: 0,    headYOffset:  0.02, key: '' },
  { id: 'hand_hold',   icon: '', label: '牵手',     en: 'Hold Hands',  fr: 'Tenir la main', loop: false, duration: 3.0,  headYOffset:  0.02, key: '', duoOnly: true },
  { id: 'polaroid_selfie', icon: '', label: '更多交流', en: 'Connect', fr: 'Photo duo',     loop: false, duration: 2.35, headYOffset:  0.03, key: '', duoOnly: true },
];

const EXTRA_CHARACTER_ACTIONS = [
  { id: 'call_charge', icon: '', label: '蓄力呼唤', en: 'Charging Call', fr: 'Charge', loop: true, duration: 0, headYOffset: -0.08, key: '' },
  { id: 'call_react', icon: '', label: '回应呼唤', en: 'Wave Back', fr: 'Répondre', loop: false, duration: 1.45, headYOffset: 0.12, key: '' },
  { id: 'pet_cat', icon: '', label: '摸摸', en: 'Pet', fr: 'Caresser', loop: false, duration: 3.4, headYOffset: -0.34, key: '' },
  { id: 'ride_bike', icon: '', label: '骑行', en: 'Cycling', fr: 'À vélo', loop: true, duration: 0, headYOffset: 0.21, key: '' },
  { id: 'ride_scooter', icon: '', label: '骑车', en: 'Scooter', fr: 'Scooter', loop: true, duration: 0, headYOffset: 0.12, key: '' },
  { id: 'ride_kickscooter', icon: '', label: '滑板车', en: 'E-Scooter', fr: 'Trottinette', loop: true, duration: 0, headYOffset: 0.14, key: '' },
  { id: 'drive_car', icon: '', label: '驾车', en: 'Driving', fr: 'En voiture', loop: true, duration: 0, headYOffset: 0.0, key: '' },
  { id: 'smoke', icon: '', label: '吸烟', en: 'Smoke', fr: 'Fumer', loop: true, duration: 0, headYOffset: 0.02, key: '' },
  { id: 'fly', icon: '', label: '起飞', en: 'Fly', fr: 'Voler', loop: true, duration: 0, headYOffset: 0.16, key: '' },
  { id: 'faint', icon: '', label: '昏倒', en: 'Fainted', fr: 'Évanoui', loop: true, duration: 0, headYOffset: -1.06, key: '' },
  { id: 'pound', icon: '', label: '捶地', en: 'Pound Ground', fr: 'Frapper le sol', loop: true, duration: 0, headYOffset: -0.72, key: '' },
  { id: 'redcard', icon: '', label: '出示红牌', en: 'Red Card', fr: 'Carton rouge', loop: false, duration: 1.5, headYOffset: 0.04, key: '' },
  { id: 'snowman', icon: '', label: '堆雪人', en: 'Build Snowman', fr: 'Bonhomme de neige', loop: false, duration: 2.5, headYOffset: -0.24, key: '' },
  { id: 'snowthrow', icon: '', label: '扔雪球', en: 'Throw Snowball', fr: 'Boule de neige', loop: false, duration: 0.72, headYOffset: 0.02, key: '' },
  { id: 'snowcraft', icon: '', label: '搓雪球', en: 'Make Snowball', fr: 'Former boule', loop: false, duration: 1.05, headYOffset: -0.28, key: '' },
  { id: 'snowshovel', icon: '', label: '铲雪人', en: 'Shovel Snow', fr: 'Pelleter', loop: false, duration: 1.45, headYOffset: -0.14, key: '' },
  { id: 'brushsnow', icon: '', label: '拍雪', en: 'Brush Snow', fr: 'Épousseter', loop: false, duration: 0.78, headYOffset: -0.10, key: '' },
  { id: 'skate', icon: '', label: '滑冰', en: 'Ice Skate', fr: 'Patiner', loop: true, duration: 0, headYOffset: 0.04, key: '' },
  // 校园日常 · AI 分身自主生活微动作（均支持循环自然演绎与 3D 像素道具联动）
  { id: 'read_book', icon: '', label: '捧书看书', en: 'Read Book', fr: 'Lire', loop: true, duration: 0, headYOffset: -0.02, key: '' },
  { id: 'sip_drink', icon: '', label: '喝杯热饮', en: 'Sip Drink', fr: 'Boire un café', loop: true, duration: 0, headYOffset: 0.02, key: '' },
  { id: 'eat_snack', icon: '', label: '校园干饭', en: 'Eat Meal', fr: 'Manger', loop: true, duration: 0, headYOffset: -0.02, key: '' },
  { id: 'snap_photo', icon: '', label: '拍校园风景', en: 'Take Photo', fr: 'Photographier', loop: true, duration: 0, headYOffset: 0.03, key: '' },
  { id: 'stretch', icon: '', label: '伸懒腰', en: 'Stretch', fr: 'S’étirer', loop: true, duration: 0, headYOffset: 0.08, key: '' },
  { id: 'vibe_music', icon: '', label: '听歌晃动', en: 'Vibe to Music', fr: 'Écouter musique', loop: true, duration: 0, headYOffset: 0.04, key: '' },
  { id: 'ponder', icon: '', label: '托腮思考', en: 'Ponder', fr: 'Réfléchir', loop: true, duration: 0, headYOffset: 0.01, key: '' },
  { id: 'warmup_jog', icon: '', label: '热身慢跑', en: 'Warmup Jog', fr: 'Échauffement', loop: true, duration: 0, headYOffset: 0.06, key: '' },
  { id: 'play_basketball', icon: '', label: '打篮球', en: 'Basketball', fr: 'Basket', loop: true, duration: 0, headYOffset: 0.05, key: '' },
  { id: 'play_football', icon: '', label: '踢足球', en: 'Football', fr: 'Football', loop: true, duration: 0, headYOffset: 0.04, key: '' },
  { id: 'chat_talk', icon: '', label: '手舞足蹈热聊', en: 'Chatting', fr: 'Discuter', loop: true, duration: 0, headYOffset: 0.03, key: '' },
  { id: 'dorm_shower', icon: '', label: '淋浴洗澡', en: 'Shower', fr: 'Douche', loop: true, duration: 0, headYOffset: 0.02, key: '' },
  { id: 'dorm_laundry', icon: '', label: '洗衣服', en: 'Laundry', fr: 'Lessive', loop: true, duration: 0, headYOffset: -0.04, key: '' },
  { id: 'dorm_wash', icon: '', label: '洗漱刷牙', en: 'Wash Up', fr: 'Toilette', loop: true, duration: 0, headYOffset: 0.01, key: '' },
  { id: 'corridor_recite', icon: '', label: '走廊背书', en: 'Recite', fr: 'Réviser', loop: true, duration: 0, headYOffset: 0.02, key: '' },
  { id: 'dorm_balcony', icon: '', label: '阳台晾衣吹风', en: 'Balcony', fr: 'Balcon', loop: true, duration: 0, headYOffset: 0.03, key: '' },
];

const CHARACTER_ACTION_MAP = new Map([...CHARACTER_ACTIONS, ...EXTRA_CHARACTER_ACTIONS, ...PIXEL_FEELING_ACTIONS].map((a) => [a.id, a]));

export function getCharacterActionMeta(id) {
  return CHARACTER_ACTION_MAP.get(String(id || '').trim().toLowerCase()) || null;
}

export function getActionHeadOffset(id, seatMode = '') {
  const m = getCharacterActionMeta(id);
  if (!m) return 0;
  if (m.id === 'drive_car') {
    const meta = getCarKindMeta(seatMode || 'sedan');
    return (meta.roofY || 1.44) + 0.44 - 2.02;
  }
  if (m.id === 'sit') {
    if (seatMode === 'barstool' || seatMode === 'barstool_eat') return 0.20;
    if (seatMode === 'piano') return -0.02;
    if (seatMode === 'sofa') return -0.08;
    if (seatMode === 'study_desk' || seatMode === 'chair' || seatMode === 'dining_eat' || seatMode === 'dorm_phone' || seatMode === 'dorm_music' || seatMode === 'dorm_game' || seatMode === 'dorm_toilet') return -0.09;
    if (seatMode === 'bench') return -0.12;
    if (seatMode === 'beanbag') return -0.18;
  }
  return m.headYOffset || 0;
}

// 共享缓存体素表演吉他与飘浮音符/睡眠粒子的几何与材质（仅按需挂接，待机 0 额外 DrawCall）
let _ACTION_PROP_ASSETS = null;
function getActionPropAssets() {
  if (_ACTION_PROP_ASSETS) return _ACTION_PROP_ASSETS;
  const mk = (hex, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: extra.roughness ?? 0.72, metalness: extra.metalness ?? 0.05, ...(extra.emissive ? { emissive: extra.emissive, emissiveIntensity: extra.emissiveIntensity ?? 0.65 } : {}) });
    if (extra.noPixelShade) m.userData.noPixelShade = true;
    return m;
  };
  _ACTION_PROP_ASSETS = {
    bodyGeo: new THREE.BoxGeometry(0.28, 0.34, 0.09),
    waistGeo: new THREE.BoxGeometry(0.22, 0.14, 0.092),
    holeGeo: new THREE.CylinderGeometry(0.055, 0.055, 0.098, 10),
    neckGeo: new THREE.BoxGeometry(0.065, 0.36, 0.045),
    headGeo: new THREE.BoxGeometry(0.095, 0.11, 0.048),
    bridgeGeo: new THREE.BoxGeometry(0.12, 0.032, 0.02),
    strapGeo: new THREE.BoxGeometry(0.045, 0.42, 0.24),
    noteHeadGeo: new THREE.BoxGeometry(0.054, 0.040, 0.026),
    noteStemGeo: new THREE.BoxGeometry(0.018, 0.105, 0.020),
    noteFlagGeo: new THREE.BoxGeometry(0.044, 0.024, 0.020),
    noteGeo: new THREE.BoxGeometry(0.065, 0.065, 0.065),
    zzzGeo: new THREE.BoxGeometry(0.08, 0.08, 0.04),
    spruceM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xdca45e, roughness: 0.90, metalness: 0.0, flatShading: true })),
    trimM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0x94582e, roughness: 0.90, metalness: 0.0, flatShading: true })),
    darkWoodM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0x3e2a1e, roughness: 0.90, metalness: 0.0, flatShading: true })),
    strapM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0x2d68c4, roughness: 0.90, metalness: 0.0, flatShading: true })),
    ivoryM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.90, metalness: 0.0, flatShading: true })),
    noteGoldM: mk(0xffdf68, { emissive: 0xffc842, emissiveIntensity: 0.72, noPixelShade: true }),
    noteCyanM: mk(0x70e4ff, { emissive: 0x3ec8f2, emissiveIntensity: 0.72, noPixelShade: true }),
    notePinkM: mk(0xff96b8, { emissive: 0xf06490, emissiveIntensity: 0.68, noPixelShade: true }),
    zzzM: mk(0xcceeff, { emissive: 0x76d4f8, emissiveIntensity: 0.55, noPixelShade: true }),
    // 吸烟香烟 + 烟雾 + 起飞金光环 + 眩晕金星
    cigPaperGeo: new THREE.BoxGeometry(0.026, 0.026, 0.13),
    cigFilterGeo: new THREE.BoxGeometry(0.028, 0.028, 0.042),
    cigEmberGeo: new THREE.BoxGeometry(0.028, 0.028, 0.024),
    smokePuffGeo: new THREE.BoxGeometry(0.085, 0.085, 0.085),
    smellWispGeo: new THREE.BoxGeometry(0.068, 0.068, 0.068),
    dizzyStarGeo: new THREE.OctahedronGeometry(0.052, 0),
    flyRingGeo: new THREE.TorusGeometry(0.38, 0.028, 12, 40),
    flyAuraGeo: new THREE.TorusGeometry(0.42, 0.056, 10, 40),
    flySparkGeo: new THREE.OctahedronGeometry(0.040, 0),
    bounceRingOuterGeo: new THREE.CylinderGeometry(0.46, 0.34, 0.14, 24, 1, true),
    bounceRingInnerGeo: new THREE.CylinderGeometry(0.31, 0.22, 0.12, 20, 1, true),
    bounceWispGeo: new THREE.BoxGeometry(0.026, 0.13, 0.026),
    cigPaperM: mk(0xf4f5f7, { roughness: 0.85, noPixelShade: true }),
    cigFilterM: mk(0xd69648, { roughness: 0.85, noPixelShade: true }),
    cigEmberM: mk(0xff4a1c, { emissive: 0xff3b0a, emissiveIntensity: 1.4, noPixelShade: true }),
    smokePuffM: new THREE.MeshBasicMaterial({ color: 0xe6eef4, transparent: true, opacity: 0.62, depthWrite: false }),
    smellWispM: new THREE.MeshBasicMaterial({ color: 0xbac7a6, transparent: true, opacity: 0.46, depthWrite: false }),
    flyGoldM: mk(0xffe169, { emissive: 0xffc633, emissiveIntensity: 1.15, noPixelShade: true }),
    flyRainbowTex: null,
    flyRainbowAuraTex: null,
    flyRainbowM: null,
    flyRainbowAuraM: null,
    flySparkMats: null,
    dizzyStarM: mk(0xffe768, { emissive: 0xffbe2e, emissiveIntensity: 1.25, noPixelShade: true }),
    dustM: mk(0xe4d5be, { roughness: 0.92, noPixelShade: true }),
    tearM: mk(0x6ad8ff, { emissive: 0x3ec2ff, emissiveIntensity: 0.85, noPixelShade: true }),
    tearStreamGeo: new THREE.BoxGeometry(0.042, 0.15, 0.032),
    puddleMainGeo: new THREE.BoxGeometry(0.46, 0.012, 0.28),
    puddleSubGeo: new THREE.BoxGeometry(0.28, 0.012, 0.38),
    puddleM: new THREE.MeshBasicMaterial({ color: 0x76d6ff, transparent: true, opacity: 0.72, depthWrite: false }),
    // 冬季限定：手里握的雪球、被砸中时的雪饼糊脸块与绕头飘旋小雪星
    snowHandBallGeo: new THREE.IcosahedronGeometry(0.088, 1),
    snowSplatMainGeo: new THREE.IcosahedronGeometry(0.105, 1),
    snowSplatSubGeo: new THREE.IcosahedronGeometry(0.062, 0),
    snowFlakeStarGeo: new THREE.OctahedronGeometry(0.044, 0),
    snowWhiteM: mk(0xf6faff, { roughness: 0.90, noPixelShade: true }),
    snowIceStarM: mk(0x9ee2ff, { emissive: 0x62ccff, emissiveIntensity: 0.95, noPixelShade: true }),
    // 放烟花（像素烟花棒）+ 送一束花（像素手捧花）+ 大笑星芒共享体素几何与 64×64 水彩像素图集
    // 严格对齐角色 128×128 像素皮肤规范：NearestFilter 零糊边 + 3 阶暖光冷影 + patchWatercolorHumanMat + 正交像素方块
    sparkDotGeo: new THREE.BoxGeometry(0.032, 0.032, 0.032),
    sparkDotSmGeo: new THREE.BoxGeometry(0.022, 0.022, 0.022),
    sparkStarBarXGeo: new THREE.BoxGeometry(0.115, 0.026, 0.026),
    sparkStarBarYGeo: new THREE.BoxGeometry(0.026, 0.115, 0.026),
    sparkStarBarZGeo: new THREE.BoxGeometry(0.026, 0.026, 0.115),
    sparkStarCoreGeo: new THREE.BoxGeometry(0.052, 0.052, 0.052),
    sparkTipCoreM: mk(0xfffdf0, { emissive: 0xfff0a0, emissiveIntensity: 1.55, noPixelShade: true }),
    sparkTipRayM: mk(0xffd864, { emissive: 0xffb830, emissiveIntensity: 1.35, noPixelShade: true }),
    sparkGoldM: mk(0xffde6a, { emissive: 0xffbe3a, emissiveIntensity: 1.25, noPixelShade: true }),
    sparkWarmM: mk(0xff9e54, { emissive: 0xff702c, emissiveIntensity: 1.15, noPixelShade: true }),
    sparkWhiteM: mk(0xfffbe4, { emissive: 0xffeeb0, emissiveIntensity: 1.35, noPixelShade: true }),
    sparkPeachM: mk(0xffaac2, { emissive: 0xf47a9e, emissiveIntensity: 1.05, noPixelShade: true }),
    bouquetPetalGeo: new THREE.BoxGeometry(0.038, 0.012, 0.034),
    bouquetPetalRoseM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xd8546a, roughness: 0.92, metalness: 0.0, flatShading: true })),
    bouquetPetalPinkM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xefa0b6, roughness: 0.92, metalness: 0.0, flatShading: true })),
    bouquetPetalGoldM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xf0c650, roughness: 0.92, metalness: 0.0, flatShading: true })),
    bouquetPetalIvoryM: patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.92, metalness: 0.0, flatShading: true })),
  };
  _ACTION_PROP_ASSETS.smokePuffM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.smellWispM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.puddleM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bouquetPetalRoseM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.bouquetPetalPinkM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.bouquetPetalGoldM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.bouquetPetalIvoryM.userData.noSnow = true;

  // 共享 64×64 角色同画风像素道具图集（花束牛皮纸/蕾丝纸边/丝带/绿叶/5种像素花朵 + 烟花棒红白纸柄/银砂药衣/炭化燃口）
  const PROP_ATLAS_S = 64;
  const PROP_TILES = {
    wrap_body:  [0,  0, 12, 16],
    wrap_top:   [12, 0, 14, 14],
    ribbon:     [26, 0, 10,  8],
    leaf:       [36, 0,  8, 10],
    stem:       [44, 0,  6, 10],
    fl_rose:    [0, 16,  8,  8],
    fl_pink:    [8, 16,  8,  8],
    fl_gold:    [16,16,  8,  8],
    fl_ivory:   [24,16,  8,  8],
    fl_lilac:   [32,16,  8,  8],
    wrap_inner: [40,16,  8,  8],
    sp_handle:  [0, 32,  6, 16],
    sp_coat:    [8, 32,  6, 20],
    sp_cap:     [16,32,  6,  6],
  };
  const makePropBoxGeo = (w, h, d, faces) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const isStr = typeof faces === 'string';
    const order = isStr
      ? [faces, faces, faces, faces, faces, faces]
      : [faces.px, faces.nx, faces.py, faces.ny, faces.pz, faces.nz];
    const eps = 0.04;
    for (let f = 0; f < 6; f++) {
      const rect = PROP_TILES[order[f]] || PROP_TILES.wrap_body;
      const [rx, ry, rw, rh] = rect;
      const u0 = (rx + eps) / PROP_ATLAS_S;
      const u1 = (rx + rw - eps) / PROP_ATLAS_S;
      const vTop = 1 - (ry + eps) / PROP_ATLAS_S;
      const vBot = 1 - (ry + rh - eps) / PROP_ATLAS_S;
      const base = f * 4;
      uv.setXY(base + 0, u0, vTop);
      uv.setXY(base + 1, u1, vTop);
      uv.setXY(base + 2, u0, vBot);
      uv.setXY(base + 3, u1, vBot);
    }
    uv.needsUpdate = true;
    return geo;
  };
  let propAtlasTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = PROP_ATLAS_S;
    cv.height = PROP_ATLAS_S;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

      // 1) wrap_body [0,0,12,16]：奶油牛皮纸折筒（3 阶暖光冷影 + 斜折纸痕）
      px(0, 0, 12, 16, '#dfc9a4');
      px(0, 0, 2, 16, '#b89f7c');
      px(10, 0, 2, 16, '#b89f7c');
      px(2, 0, 2, 16, '#ece0c4');
      px(5, 0, 1, 16, '#c7af8a');
      for (let i = 0; i < 8; i++) px(3 + (i % 6), 2 + i * 2, 2, 1, '#c5ac86');
      px(0, 0, 12, 1, '#9c8360');
      px(0, 15, 12, 1, '#a88f6c');

      // 2) wrap_top [12,0,14,14]：敞口折叠牛皮纸 + 底部（对应局部 -Y 花口）3px 雪梨白蕾丝纸边
      px(12, 0, 14, 14, '#e2cca7');
      px(12, 0, 2, 11, '#bca380');
      px(24, 0, 2, 11, '#bca380');
      px(14, 0, 3, 10, '#efe1c6');
      // 斜向纸叠折缝
      for (let i = 0; i < 9; i++) {
        px(13 + Math.floor(i * 0.7), i, 1, 1, '#a68c68');
        px(24 - Math.floor(i * 0.7), i, 1, 1, '#a68c68');
      }
      // 柔和米白雪梨衬纸边（锯齿花边）
      px(12, 10, 14, 4, '#f5efe2');
      px(12, 10, 14, 1, '#d8ccb4');
      for (let x = 12; x < 26; x += 2) px(x, 10, 1, 1, '#e8dfce');
      px(12, 11, 2, 3, '#ded5c4');
      px(24, 11, 2, 3, '#ded5c4');

      // 3) ribbon [26,0,10,8]：复古学院红丝带（上亮下暗 + 中心结扣纹理）
      px(26, 0, 10, 8, '#cf4b5d');
      px(26, 0, 10, 2, '#e87988');
      px(26, 6, 10, 2, '#962e40');
      px(26, 0, 1, 8, '#9e3244');
      px(35, 0, 1, 8, '#9e3244');
      px(30, 2, 2, 4, '#f29aa6');

      // 4) leaf [36,0,8,10]：水彩像素绿叶（鼠尾草暖绿 + 居中叶脉 + 暗青影边）
      px(36, 0, 8, 10, '#5ba064');
      px(36, 0, 1, 10, '#3e724a');
      px(43, 0, 1, 10, '#3e724a');
      px(36, 9, 8, 1, '#3e724a');
      px(39, 1, 2, 8, '#82c07a');
      px(38, 3, 1, 1, '#76b672');
      px(41, 5, 1, 1, '#76b672');
      px(37, 0, 1, 2, '#3a6a46');
      px(42, 0, 1, 2, '#3a6a46');

      // 5) stem [44,0,6,10]：花束底端扎口绿茎
      px(44, 0, 6, 10, '#4f8254');
      px(44, 0, 1, 10, '#38603e');
      px(46, 0, 1, 10, '#6aa068');
      px(48, 0, 1, 10, '#3d6a44');
      px(49, 0, 1, 10, '#355a3b');

      // 6) 5 种 8×8 立体像素花朵（四角暗瓣廓 + 外瓣 + 暖亮内瓣 + 中心 2×2 花蕊）
      const drawFlowerTile = (ox, oy, dark, base, hi, core, coreHi) => {
        px(ox, oy, 8, 8, base);
        // 四角 1px 暗影模拟圆润花瓣像素轮廓
        px(ox, oy, 1, 1, dark); px(ox + 7, oy, 1, 1, dark);
        px(ox, oy + 7, 1, 1, dark); px(ox + 7, oy + 7, 1, 1, dark);
        // 瓣间细暗槽
        px(ox + 3, oy, 2, 1, dark); px(ox + 3, oy + 7, 2, 1, dark);
        px(ox, oy + 3, 1, 2, dark); px(ox + 7, oy + 3, 1, 2, dark);
        // 亮色花瓣块（四角花瓣受光面）
        px(ox + 1, oy + 1, 2, 2, hi);
        px(ox + 5, oy + 1, 2, 2, hi);
        px(ox + 1, oy + 5, 2, 2, hi);
        px(ox + 5, oy + 5, 2, 2, base);
        // 中心 2×2 花蕊
        px(ox + 3, oy + 3, 2, 2, core);
        px(ox + 3, oy + 3, 1, 1, coreHi);
      };
      drawFlowerTile(0,  16, '#8f293d', '#d64962', '#ef7e90', '#a62a42', '#ffacb8'); // 复古玫瑰红
      drawFlowerTile(8,  16, '#bd6784', '#ee9ab5', '#ffcadb', '#edc95a', '#fff0a8'); // 樱花粉
      drawFlowerTile(16, 16, '#be8e2a', '#efc248', '#ffe17c', '#764828', '#986036'); // 向日葵暖黄
      drawFlowerTile(24, 16, '#bcc4ce', '#f3efe5', '#ffffff', '#eebe46', '#ffe484'); // 奶油雏菊
      drawFlowerTile(32, 16, '#7a5ea4', '#b092db', '#d5c2f4', '#efe5c4', '#fffaf0'); // 柔薰衣草

      // wrap_inner [40,16,8,8]：花口内衬叶影
      px(40, 16, 8, 8, '#3f6d48');
      px(41, 17, 6, 6, '#568c58');
      px(40, 16, 8, 1, '#efe7d6');
      px(40, 23, 8, 1, '#efe7d6');

      // 7) sp_handle [0,32,6,16]：烟花棒红白斜纹复古纸柄（2px 像素节纹 + 两侧 1px 冷暖立体）
      px(0, 32, 6, 16, '#f2eadc');
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 6; x++) {
          const band = Math.floor((y + x) / 2) % 2 === 0;
          let col = band ? '#d45258' : '#f2eadc';
          if (x === 0) col = band ? '#a43640' : '#cfc5b4';
          else if (x === 5) col = band ? '#98303a' : '#c6bca8';
          else if (x === 2) col = band ? '#e8767c' : '#fffaf0';
          px(x, 32 + y, 1, 1, col);
        }
      }

      // 8) sp_coat [8,32,6,20]：银灰棕颗粒像素药衣 + 底部（-Y 燃烧端）2px 炭黑与 1px 暗橙灼烧带
      for (let y = 0; y < 20; y++) {
        for (let x = 0; x < 6; x++) {
          let col = '#969aa6';
          if (y >= 18) {
            col = (x === 2 || x === 3) ? '#e87638' : '#4a3a36';
          } else if (y === 17) {
            col = (x % 2 === 0) ? '#5a4e4e' : '#706260';
          } else {
            if (x === 0 || x === 5) col = '#707684';
            else if (x === 2) col = '#b2b8c4';
            if ((x * 7 + y * 13) % 5 === 0) col = '#c2c8d4';
            else if ((x * 11 + y * 5) % 7 === 0) col = '#686e7c';
          }
          px(8 + x, 32 + y, 1, 1, col);
        }
      }

      // 9) sp_cap [16,32,6,6]：柄底木封口
      px(16, 32, 6, 6, '#b88a5a');
      px(17, 33, 4, 4, '#d4a672');
      px(18, 34, 2, 2, '#e4bc8a');

      propAtlasTex = new THREE.CanvasTexture(cv);
      propAtlasTex.magFilter = THREE.NearestFilter;
      propAtlasTex.minFilter = THREE.NearestFilter;
      propAtlasTex.generateMipmaps = false;
      propAtlasTex.colorSpace = THREE.SRGBColorSpace;
      propAtlasTex.needsUpdate = true;
    }
  }
  const pixelPropM = patchWatercolorHumanMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: propAtlasTex,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    })
  );
  pixelPropM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.pixelPropM = pixelPropM;
  // 共享真 3D 阶梯像素色块立体爱心几何与材质（7×6 经典像素心 × 3 阶凹凸体素浮雕 + 3 阶硬朗像素色块，与角色 1:1 同画风）
  const buildCharVoxelHeartGeo = (u, { borderHex, fillHex, midHex, hiHex }) => {
    const rows = [
      '.BB.BB.',
      'BHFBFFB',
      'BFMMMFB',
      '.BFMFB.',
      '..BFB..',
      '...B...',
    ];
    const colBorder = new THREE.Color(borderHex);
    const colFill = new THREE.Color(fillHex);
    const colMid = new THREE.Color(midHex);
    const colHi = new THREE.Color(hiHex);
    const positions = [];
    const normals = [];
    const colors = [];
    const tmpBox = new THREE.BoxGeometry(1, 1, 1);
    const nonIdx = tmpBox.toNonIndexed();
    const basePos = nonIdx.attributes.position;
    const baseNorm = nonIdx.attributes.normal;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const cy = (2.5 - r) * u;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const cx = (c - 3) * u;
        let depth = 1.8 * u;
        let col = colBorder;
        if (ch === 'F') { depth = 3.0 * u; col = colFill; }
        else if (ch === 'M') { depth = 3.8 * u; col = colMid; }
        else if (ch === 'H') { depth = 3.5 * u; col = colHi; }
        for (let i = 0; i < basePos.count; i++) {
          positions.push(
            basePos.getX(i) * u + cx,
            basePos.getY(i) * u + cy,
            basePos.getZ(i) * depth
          );
          normals.push(baseNorm.getX(i), baseNorm.getY(i), baseNorm.getZ(i));
          colors.push(col.r, col.g, col.b);
        }
      }
    }
    tmpBox.dispose();
    nonIdx.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  };
  _ACTION_PROP_ASSETS.petHeartRoseGeo = buildCharVoxelHeartGeo(0.022, {
    borderHex: 0xf2587e,
    fillHex: 0xff82a4,
    midHex: 0xffa0bc,
    hiHex: 0xfff5f8,
  });
  _ACTION_PROP_ASSETS.petHeartPinkGeo = buildCharVoxelHeartGeo(0.022, {
    borderHex: 0xf67ba4,
    fillHex: 0xffa4c4,
    midHex: 0xffc2d8,
    hiHex: 0xffffff,
  });
  const petHeartVoxelM = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: 0xff82a8,
    emissiveIntensity: 0.36,
    flatShading: true,
  });
  petHeartVoxelM.userData.noPixelShade = true;
  petHeartVoxelM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.petHeartVoxelM = petHeartVoxelM;
  // 像素烟花棒分段几何（与角色手部 2.3cm 像素精度 1:1 匹配；握柄贯通拳心，底端微露、棒身向上竖握）
  _ACTION_PROP_ASSETS.sparkHandleGeo = makePropBoxGeo(0.036, 0.19, 0.036, { px: 'sp_handle', nx: 'sp_handle', py: 'sp_cap', ny: 'sp_cap', pz: 'sp_handle', nz: 'sp_handle' });
  _ACTION_PROP_ASSETS.sparkCoatGeo = makePropBoxGeo(0.046, 0.24, 0.046, { px: 'sp_coat', nx: 'sp_coat', py: 'sp_cap', ny: 'sp_coat', pz: 'sp_coat', nz: 'sp_coat' });
  // 像素花束全套正交体素几何（按真实比例精确换算：角色躯干 35.2×56.1cm、单拳 10.5cm → 花束总长 43cm × 顶宽 18.8cm，握腰 7.2cm，单朵花径 4.4~5.6cm）
  _ACTION_PROP_ASSETS.bouquetStemGeo = makePropBoxGeo(0.044, 0.056, 0.044, 'stem');
  _ACTION_PROP_ASSETS.bouquetWrapGeo = makePropBoxGeo(0.072, 0.110, 0.066, { px: 'wrap_body', nx: 'wrap_body', py: 'stem', ny: 'wrap_inner', pz: 'wrap_body', nz: 'wrap_body' });
  _ACTION_PROP_ASSETS.bouquetWrapMidGeo = makePropBoxGeo(0.130, 0.100, 0.116, { px: 'wrap_body', nx: 'wrap_body', py: 'wrap_body', ny: 'wrap_inner', pz: 'wrap_body', nz: 'wrap_body' });
  _ACTION_PROP_ASSETS.bouquetWrapTopGeo = makePropBoxGeo(0.188, 0.095, 0.164, { px: 'wrap_top', nx: 'wrap_top', py: 'wrap_body', ny: 'wrap_inner', pz: 'wrap_top', nz: 'wrap_top' });
  _ACTION_PROP_ASSETS.bouquetRibbonGeo = makePropBoxGeo(0.082, 0.028, 0.076, 'ribbon');
  _ACTION_PROP_ASSETS.bouquetBowEarGeo = makePropBoxGeo(0.036, 0.026, 0.018, 'ribbon');
  _ACTION_PROP_ASSETS.bouquetBowTailGeo = makePropBoxGeo(0.018, 0.052, 0.014, 'ribbon');
  _ACTION_PROP_ASSETS.bouquetLeafGeo = makePropBoxGeo(0.044, 0.052, 0.024, 'leaf');
  _ACTION_PROP_ASSETS.bouquetBudRoseGeo = makePropBoxGeo(0.056, 0.054, 0.056, 'fl_rose');
  _ACTION_PROP_ASSETS.bouquetBudPinkGeo = makePropBoxGeo(0.052, 0.050, 0.052, 'fl_pink');
  _ACTION_PROP_ASSETS.bouquetBudGoldGeo = makePropBoxGeo(0.052, 0.050, 0.052, 'fl_gold');
  _ACTION_PROP_ASSETS.bouquetBudIvoryGeo = makePropBoxGeo(0.050, 0.048, 0.050, 'fl_ivory');
  _ACTION_PROP_ASSETS.bouquetBudLilacGeo = makePropBoxGeo(0.050, 0.048, 0.050, 'fl_lilac');
  _ACTION_PROP_ASSETS.bouquetBudMiniIvoryGeo = makePropBoxGeo(0.044, 0.042, 0.044, 'fl_ivory');
  _ACTION_PROP_ASSETS.bouquetBudMiniPinkGeo = makePropBoxGeo(0.044, 0.042, 0.044, 'fl_pink');
  _ACTION_PROP_ASSETS.bouquetBudMiniRoseGeo = makePropBoxGeo(0.044, 0.042, 0.044, 'fl_rose');
  _ACTION_PROP_ASSETS.bouquetBudMiniGoldGeo = makePropBoxGeo(0.044, 0.042, 0.044, 'fl_gold');
  // 七彩梦幻流光贴图（零自定义 Shader，无缝循环滚动 + 双层柔和星辉流光）
  const mkRainbowTex = (soft = false) => {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 32;
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0.00, '#ff5db1');
    g.addColorStop(0.15, '#ff9947');
    g.addColorStop(0.30, '#ffe44d');
    g.addColorStop(0.45, '#3ce8a4');
    g.addColorStop(0.60, '#38c8ff');
    g.addColorStop(0.75, '#7a82ff');
    g.addColorStop(0.88, '#cc66ff');
    g.addColorStop(1.00, '#ff5db1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 32);
    // 叠加细微珠光流动丝带，增强梦幻七彩流光层次（不冲淡彩虹饱和度）
    const wg = ctx.createLinearGradient(0, 0, 0, 32);
    wg.addColorStop(0.0, 'rgba(255,255,255,0)');
    wg.addColorStop(0.5, soft ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.32)');
    wg.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, 256, 32);
    // 流动星辉高光丝线
    ctx.fillStyle = soft ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.48)';
    for (let sx = 0; sx < 256; sx += 64) {
      ctx.fillRect(sx + 6, 13, 22, 4);
      ctx.fillRect(sx + 38, 15, 10, 2);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const rTex = mkRainbowTex(false);
  const aTex = mkRainbowTex(true);
  _ACTION_PROP_ASSETS.flyRainbowTex = rTex;
  _ACTION_PROP_ASSETS.flyRainbowAuraTex = aTex;
  _ACTION_PROP_ASSETS.flyRainbowM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: rTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.flyRainbowM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.flyRainbowAuraM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: aTex,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.flyRainbowAuraM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.flySparkMats = [0xff68b8, 0xffa652, 0xffe85c, 0x45eea8, 0x4ad0ff, 0x8690ff, 0xd472ff]
    .map((hex) => mk(hex, { emissive: hex, emissiveIntensity: 1.35, noPixelShade: true }));
  // 弹跳脚底旋转气流贴图（零自定义 Shader，3 道渐隐青白旋风丝带无缝滚动）
  let bounceWindTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    const drawStreak = (x0, y0, len, thick, c0, c1) => {
      const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
      g.addColorStop(0.0, 'rgba(120,248,255,0)');
      g.addColorStop(0.35, c0);
      g.addColorStop(0.78, c1);
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0 - thick * 0.5, len, thick);
    };
    drawStreak(6, 20, 108, 12, 'rgba(92,240,214,0.88)', 'rgba(235,255,255,0.96)');
    drawStreak(132, 34, 110, 14, 'rgba(110,226,255,0.88)', 'rgba(245,255,255,0.98)');
    drawStreak(58, 48, 96, 10, 'rgba(126,250,206,0.78)', 'rgba(220,255,250,0.90)');
    bounceWindTex = new THREE.CanvasTexture(cv);
    bounceWindTex.wrapS = THREE.RepeatWrapping;
    bounceWindTex.wrapT = THREE.ClampToEdgeWrapping;
    bounceWindTex.colorSpace = THREE.SRGBColorSpace;
    bounceWindTex.needsUpdate = true;
  }
  _ACTION_PROP_ASSETS.bounceWindTex = bounceWindTex;
  _ACTION_PROP_ASSETS.bounceWindM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: bounceWindTex,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWindM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bounceWindM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.bounceWindSoftM = new THREE.MeshBasicMaterial({
    color: 0xaefcf0,
    map: bounceWindTex,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWindSoftM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bounceWindSoftM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.bounceWispM = new THREE.MeshBasicMaterial({
    color: 0xc8fff6,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWispM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bounceWispM.userData.noSnow = true;

  // 复古拍立得相机体素道具几何与材质（全局共享缓存，0 重复创建）
  const mkPolMat = (hex, opts = {}) => {
    const { basic, noPixelShade, roughness, metalness, ...matRest } = opts;
    const m = basic
      ? new THREE.MeshBasicMaterial({ color: hex, ...matRest })
      : new THREE.MeshStandardMaterial({ color: hex, roughness: roughness ?? 0.62, metalness: metalness ?? 0.08, ...matRest });
    m.userData.noSnow = true;
    if (noPixelShade) m.userData.noPixelShade = true;
    return m;
  };
  _ACTION_PROP_ASSETS.polBodyGeo = new THREE.BoxGeometry(0.21, 0.16, 0.12);
  _ACTION_PROP_ASSETS.polBaseGeo = new THREE.BoxGeometry(0.215, 0.055, 0.14);
  _ACTION_PROP_ASSETS.polLensOutGeo = new THREE.BoxGeometry(0.086, 0.086, 0.048);
  _ACTION_PROP_ASSETS.polLensInGeo = new THREE.BoxGeometry(0.054, 0.054, 0.054);
  _ACTION_PROP_ASSETS.polGlintGeo = new THREE.BoxGeometry(0.016, 0.016, 0.058);
  _ACTION_PROP_ASSETS.polStripeGeo = new THREE.BoxGeometry(0.013, 0.068, 0.010);
  _ACTION_PROP_ASSETS.polBackVfOutGeo = new THREE.BoxGeometry(0.056, 0.044, 0.018);
  _ACTION_PROP_ASSETS.polBackVfGlassGeo = new THREE.BoxGeometry(0.036, 0.026, 0.022);
  _ACTION_PROP_ASSETS.polShutterGeo = new THREE.BoxGeometry(0.030, 0.020, 0.030);
  _ACTION_PROP_ASSETS.polFlashBoxGeo = new THREE.BoxGeometry(0.072, 0.042, 0.058);
  _ACTION_PROP_ASSETS.polFlashGlassGeo = new THREE.BoxGeometry(0.054, 0.026, 0.012);
  _ACTION_PROP_ASSETS.polFlashBurstGeo = new THREE.OctahedronGeometry(0.11, 0);
  _ACTION_PROP_ASSETS.polPrintFrameGeo = new THREE.BoxGeometry(0.135, 0.155, 0.010);
  _ACTION_PROP_ASSETS.polPrintPicGeo = new THREE.BoxGeometry(0.105, 0.098, 0.013);
  _ACTION_PROP_ASSETS.polCreamM = mkPolMat(0xf5f2e8, { roughness: 0.56 });
  _ACTION_PROP_ASSETS.polDarkM = mkPolMat(0x262f3b, { roughness: 0.52, metalness: 0.16 });
  _ACTION_PROP_ASSETS.polLensM = mkPolMat(0x265f82, { roughness: 0.18, metalness: 0.32 });
  _ACTION_PROP_ASSETS.polFlashGlassM = mkPolMat(0xe8f6ff, { basic: true, noPixelShade: true });
  _ACTION_PROP_ASSETS.polFlashBurstM = new THREE.MeshBasicMaterial({
    color: 0xfffef4,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.polFlashBurstM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.polFlashBurstM.userData.noSnow = true;
  _ACTION_PROP_ASSETS.polPrintWhiteM = mkPolMat(0xfffef8, { basic: true, noPixelShade: true });
  _ACTION_PROP_ASSETS.polPrintSkyM = mkPolMat(0x66b8eb, { basic: true, noPixelShade: true });
  _ACTION_PROP_ASSETS.polRainbowMs = [
    mkPolMat(0xe84855, { basic: true, noPixelShade: true }),
    mkPolMat(0xf58a2c, { basic: true, noPixelShade: true }),
    mkPolMat(0xf7d046, { basic: true, noPixelShade: true }),
    mkPolMat(0x3ec878, { basic: true, noPixelShade: true }),
    mkPolMat(0x38a2e8, { basic: true, noPixelShade: true }),
  ];

  // 孔明许愿灯体素道具（放大版 1.75x，供虚拟社区等非 world_fx 场景直接挂接升空，全局共享几何与材质）
  _ACTION_PROP_ASSETS.wishLanternBodyGeo = new THREE.CylinderGeometry(0.39, 0.24, 0.72, 8, 1, true);
  _ACTION_PROP_ASSETS.wishLanternCapGeo = new THREE.CylinderGeometry(0.18, 0.39, 0.14, 8, 1, false);
  _ACTION_PROP_ASSETS.wishLanternRimGeo = new THREE.TorusGeometry(0.24, 0.017, 6, 8);
  _ACTION_PROP_ASSETS.wishLanternRimGeo.rotateX(Math.PI * 0.5);
  _ACTION_PROP_ASSETS.wishLanternFlameGeo = new THREE.OctahedronGeometry(0.084, 0);
  _ACTION_PROP_ASSETS.wishLanternBodyM = mkPolMat(0xffa944, { basic: true, noPixelShade: true, side: THREE.DoubleSide });
  _ACTION_PROP_ASSETS.wishLanternCapM = mkPolMat(0xe6682c, { basic: true, noPixelShade: true });
  _ACTION_PROP_ASSETS.wishLanternRimM = mkPolMat(0x522a16, { basic: true, noPixelShade: true });
  _ACTION_PROP_ASSETS.wishLanternFlameM = mkPolMat(0xfff6c2, { basic: true, noPixelShade: true });

  return _ACTION_PROP_ASSETS;
}

let _RED_CARD_ASSETS = null;
function getRedCardAssets() {
  if (_RED_CARD_ASSETS) return _RED_CARD_ASSETS;
  let tex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 160;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#e51d2a';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 112, 144);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const frontMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    ...(tex ? { map: tex } : { color: 0xe51d2a }),
  });
  frontMat.userData.noPixelShade = true;
  const sideMat = new THREE.MeshBasicMaterial({ color: 0xb8121d });
  sideMat.userData.noPixelShade = true;
  _RED_CARD_ASSETS = {
    geo: new THREE.BoxGeometry(0.20, 0.25, 0.014),
    mats: [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat],
    handGeo: new THREE.BoxGeometry(0.24, 0.30, 0.018),
    doubleMats: [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat],
  };
  return _RED_CARD_ASSETS;
}

let _NO_SMOKE_SIGN_ASSETS = null;
function getNoSmokeSignAssets() {
  if (_NO_SMOKE_SIGN_ASSETS) return _NO_SMOKE_SIGN_ASSETS;
  let tex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d92128';
    ctx.lineWidth = 10;
    ctx.strokeRect(7, 7, 242, 114);
    // 居中纯图形禁烟红色圆环图标（无文字）
    ctx.beginPath();
    ctx.arc(128, 64, 34, 0, Math.PI * 2);
    ctx.strokeStyle = '#e02028';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(106, 59, 40, 10);
    ctx.fillStyle = '#d69448';
    ctx.fillRect(106, 59, 12, 10);
    ctx.beginPath();
    ctx.moveTo(104, 40);
    ctx.lineTo(152, 88);
    ctx.strokeStyle = '#e02028';
    ctx.lineWidth = 7;
    ctx.stroke();
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const faceMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    ...(tex ? { map: tex } : { color: 0xfffdf8 }),
  });
  faceMat.userData.noPixelShade = true;
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xd92128 });
  edgeMat.userData.noPixelShade = true;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.85 });
  poleMat.userData.noPixelShade = true;
  _NO_SMOKE_SIGN_ASSETS = {
    poleGeo: new THREE.BoxGeometry(0.036, 1.18, 0.036),
    boardGeo: new THREE.BoxGeometry(0.84, 0.42, 0.032),
    boardMats: [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
    poleMat,
  };
  return _NO_SMOKE_SIGN_ASSETS;
}

/**
 * 吸烟被抓惩罚期（3 分钟）：手举 3D「无烟校园」标语牌（双面可读，主角与远端角色同步显示）
 */
export function setPixelHumanNoSmokeSign(human, visible) {
  const upperBody = human?.userData?.limbs?.upperBody;
  if (!upperBody) return;
  let grp = upperBody.userData._noSmokeSignGrp;
  if (!visible) {
    if (grp) grp.visible = false;
    return;
  }
  if (!grp) {
    const S = getNoSmokeSignAssets();
    grp = new THREE.Group();
    grp.name = 'Penalty_NoSmokeSign';
    // 举在角色右前方高处，不挡视线且所有角度清晰可读
    grp.position.set(0.32, 0.56, 0.14);
    const pole = new THREE.Mesh(S.poleGeo, S.poleMat);
    pole.position.set(0, 0.42, 0);
    const board = new THREE.Mesh(S.boardGeo, S.boardMats);
    board.position.set(0, 1.08, 0);
    pole.castShadow = false;
    board.castShadow = false;
    grp.add(pole, board);
    upperBody.add(grp);
    upperBody.userData._noSmokeSignGrp = grp;
  }
  grp.visible = true;
}

/**
 * 举「无烟校园」牌子时的右手高举握杆姿态叠加
 */
export function applyHoldNoSmokeSignOverlay(limbs) {
  if (!limbs) return;
  limbs.armR.rotation.set(-2.35, -0.06, 0.22);
  limbs.forearmR.rotation.set(-0.35, 0, -0.08);
}

/**
 * 惩罚期在角色脸上贴上一张鲜艳立体红牌（零 Z-fighting，主角与联机远端角色通用）
 */
export function setPixelHumanRedCard(human, visible) {
  const headGroup = human?.userData?.limbs?.headGroup;
  if (!headGroup) return;
  let card = headGroup.userData._redCardMesh;
  if (!visible) {
    if (card) card.visible = false;
    return;
  }
  if (!card) {
    const R = getRedCardAssets();
    card = new THREE.Mesh(R.geo, R.mats);
    card.name = 'Penalty_FaceRedCard';
    card.position.set(0.012, 3.05 * U, 2.9 * U + 0.017);
    card.rotation.set(0, 0, -0.09);
    card.castShadow = false;
    card.receiveShadow = false;
    card.userData.noPixelShade = true;
    headGroup.add(card);
    headGroup.userData._redCardMesh = card;
  }
  card.visible = true;
}

/**
 * 牵手同行（起飞 / 弹跳携带同伴）手拉手手臂叠加姿态
 * role === 'leader'：右臂（+X）伸向右侧牵住同伴左手
 * role === 'partner'：左臂（-X）伸向左侧牵住领航者右手
 */
export function applyHandHoldOverlay(limbs, role = 'leader', isFlying = false) {
  if (!limbs) return;
  if (role === 'leader' || role === 'right' || role === 'both') {
    limbs.armR.rotation.set(isFlying ? -0.40 : -0.22, 0.06, isFlying ? 0.34 : 0.26);
    limbs.forearmR.rotation.set(isFlying ? -0.20 : -0.26, 0, 0.04);
  }
  if (role === 'partner' || role === 'left' || role === 'both') {
    limbs.armL.rotation.set(isFlying ? -0.40 : -0.22, -0.06, isFlying ? -0.34 : -0.26);
    limbs.forearmL.rotation.set(isFlying ? -0.20 : -0.26, 0, -0.04);
  }
}

/**
 * 周围 10 米存在「烟味」玩家时的捂鼻避烟上半身姿态叠加（站立/行走均可触发）
 * 右手精准捂住口鼻、左手在身前轻扇驱散烟味、头部微仰侧避
 */
export function applyNoseCoverOverlay(limbs, t = 0) {
  if (!limbs) return;
  const w = Math.sin((t || 0) * 7.6);
  if (limbs.armR) limbs.armR.rotation.set(-1.66, 0, -0.22);
  if (limbs.forearmR) limbs.forearmR.rotation.set(-1.12, 0, -0.78);
  if (limbs.armL) limbs.armL.rotation.set(-1.08 + w * 0.14, 0, -0.24 + w * 0.18);
  if (limbs.forearmL) limbs.forearmL.rotation.set(-0.88, 0, 0.34 + w * 0.44);
  if (limbs.headGroup) {
    limbs.headGroup.rotation.x = -0.14;
    limbs.headGroup.rotation.z = -0.06 + Math.sin((t || 0) * 3.1) * 0.04;
  }
}

/**
 * 呼唤光圈波及行走中/坐姿/牵手中的玩家时的非阻塞上半身回应叠加：
 * 轻快抬头回望 + 空闲手臂轻挥致意（自动避开正在牵手的手臂，不打断移动或牵手）
 */
export function applyCallReactOverlay(limbs, remSec = 0, totalSec = 0.95, opts = null) {
  if (!limbs || !(remSec > 0)) return;
  const dur = Math.max(0.3, Number(totalSec) || 0.95);
  const age = Math.max(0, dur - remSec);
  const p = Math.min(1, age / dur);
  const sm = (v) => {
    const c = Math.max(0, Math.min(1, v));
    return c * c * (3 - 2 * c);
  };
  const env = sm(p / 0.18) * (1 - sm((p - 0.72) / 0.28));
  const charged = !!opts?.charged;
  const skipR = !!opts?.skipRightArm;
  const skipL = !!opts?.skipLeftArm;
  const wave = Math.sin(age * 15.0) * (charged ? 0.34 : 0.26);

  if (limbs.headGroup) {
    limbs.headGroup.rotation.x -= (charged ? 0.16 : 0.11) * env;
    limbs.headGroup.rotation.z += Math.sin(age * 8.5) * 0.10 * env;
  }
  if (!skipR && limbs.armR && limbs.forearmR) {
    limbs.armR.rotation.set((-2.25 - (charged ? 0.18 : 0)) * env + limbs.armR.rotation.x * (1 - env), 0, (0.34 + wave * 0.45) * env);
    limbs.forearmR.rotation.set(-0.34 * env, 0, (-0.18 - wave * 0.75) * env);
  } else if (!skipL && limbs.armL && limbs.forearmL) {
    limbs.armL.rotation.set((-2.25 - (charged ? 0.18 : 0)) * env + limbs.armL.rotation.x * (1 - env), 0, (-0.34 - wave * 0.45) * env);
    limbs.forearmL.rotation.set(-0.34 * env, 0, (0.18 + wave * 0.75) * env);
  }
}

/**
 * 40 款快捷表情专属 4 肢微动作叠加器（约 1.0–1.35s，严格 <2s；不占用 activeAction 槽位，不打断正式「动作」栏）
 * 平滑 ease-in / ease-out，移动时仅叠加双臂与头部，站立时同步联动躯干/腿部/轻跳
 */
export function applyEmojiPoseOverlay(limbs, kind = '', remSec = 0, totalSec = 1.15, opts = null) {
  const hideEmojiPropsOnly = () => {
    if (limbs && limbs._actionProps && limbs._actionProps._emojiPropsActive) {
      const ap = limbs._actionProps;
      if (ap.handEmojiBook) ap.handEmojiBook.visible = false;
      if (ap.handEmojiCoffee) ap.handEmojiCoffee.visible = false;
      if (ap.handEmojiNoodleBowl) ap.handEmojiNoodleBowl.visible = false;
      if (ap.handEmojiChopsticks) ap.handEmojiChopsticks.visible = false;
      if (ap.handEmojiHeart) ap.handEmojiHeart.visible = false;
      if (ap.handPolaroid && ap._emojiOwnsPolaroid) {
        ap.handPolaroid.visible = false;
        if (ap.polaroidFlash) ap.polaroidFlash.visible = false;
        ap._emojiOwnsPolaroid = false;
      }
      ap._emojiPropsActive = false;
    }
  };
  if (!limbs || !kind || !(remSec > 0)) {
    hideEmojiPropsOnly();
    return;
  }
  const dur = Math.max(0.5, Math.min(1.9, Number(totalSec) || 1.15));
  const age = Math.max(0, dur - remSec);
  const p = Math.min(1, age / dur);
  const sm = (v) => {
    const c = Math.max(0, Math.min(1, v));
    return c * c * (3 - 2 * c);
  };
  const env = sm(p / 0.16) * (1 - sm((p - 0.78) / 0.22));
  if (env <= 0.002) {
    hideEmojiPropsOnly();
    return;
  }

  const skipR = !!opts?.skipRightArm;
  const skipL = !!opts?.skipLeftArm;
  const canLegs = !opts?.isMoving && !opts?.isAirborne && !opts?.isRiding;

  const blend = (obj, x, y, z, w = env) => {
    if (!obj) return;
    obj.rotation.x = obj.rotation.x * (1 - w) + x * w;
    obj.rotation.y = obj.rotation.y * (1 - w) + y * w;
    obj.rotation.z = obj.rotation.z * (1 - w) + z * w;
  };
  const setArmL = (ax, ay, az, fx, fy, fz, w = env) => {
    if (skipL) return;
    blend(limbs.armL, ax, ay, az, w);
    blend(limbs.forearmL, fx, fy, fz, w);
  };
  const setArmR = (ax, ay, az, fx, fy, fz, w = env) => {
    if (skipR) return;
    blend(limbs.armR, ax, ay, az, w);
    blend(limbs.forearmR, fx, fy, fz, w);
  };
  const setBody = (ux, uy, uz, hx, hy, hz, hopY = 0) => {
    if (canLegs) {
      blend(limbs.upperBody, ux, uy, uz);
      if (limbs.bodyRoot && hopY) limbs.bodyRoot.position.y += hopY * env;
    }
    blend(limbs.headGroup, hx, hy, hz);
  };
  const setLegs = (lx, rx, ls, rs) => {
    if (!canLegs) return;
    blend(limbs.legL, lx, 0, 0);
    blend(limbs.legR, rx, 0, 0);
    blend(limbs.shinL, ls, 0, 0);
    blend(limbs.shinR, rs, 0, 0);
  };

  const w1 = Math.sin(age * 9.5);
  const w2 = Math.sin(age * 14.0);
  const wFast = Math.sin(age * 20.0);
  const hop1 = Math.abs(Math.sin(p * Math.PI));
  const hop2 = Math.abs(Math.sin(p * Math.PI * 2));

  hideEmojiPropsOnly();
  switch (kind) {
    case 'wave_r':
      setArmR(-2.45, 0, 0.34 + w2 * 0.24, -0.32, 0, -0.25 - w2 * 0.42);
      setArmL(-0.12, 0, -0.24, -0.18, 0, 0);
      setBody(0, -0.08, w1 * 0.06, -0.06, 0.14, 0.08 + w1 * 0.08, hop1 * 0.04);
      break;
    case 'wave_both':
      setArmL(-2.68, 0, -0.36 - w2 * 0.18, -0.18, 0, 0.12 + w2 * 0.22);
      setArmR(-2.68, 0, 0.36 + w2 * 0.18, -0.18, 0, -0.12 - w2 * 0.22);
      setBody(-0.08, 0, w1 * 0.06, -0.14, 0, w1 * 0.07, hop2 * 0.15);
      setLegs(-0.18 * hop2, -0.18 * hop2, 0.32 * hop2, 0.32 * hop2);
      break;
    case 'smile_bob':
      setArmR(-1.35, 0, 0.22 + w1 * 0.14, -0.58, 0, -0.16);
      setArmL(-0.10, 0, -0.12, -0.14, 0, 0);
      setBody(0.04, 0, 0, 0.08 * hop2, 0.08, 0.09, hop1 * 0.03);
      break;
    case 'giggle_hold':
      setArmL(-0.85, 0.28, 0.18, -0.95, 0, 0.22);
      setArmR(-0.85, -0.28, -0.18, -0.95, 0, -0.22);
      setBody(0.24 + wFast * 0.07, 0, w2 * 0.06, 0.12 + wFast * 0.10, 0, w2 * 0.08, hop2 * 0.04);
      setLegs(-0.16 * (1 - hop2 * 0.3), -0.16 * (1 - hop2 * 0.3), 0.32, 0.32);
      break;
    case 'rofl_kick':
      setArmL(-1.15 + w2 * 0.35, 0, -0.35, -0.65, 0, 0);
      setArmR(-1.15 - w2 * 0.35, 0, 0.35, -0.65, 0, 0);
      setBody(-0.16 + w2 * 0.18, w1 * 0.16, w2 * 0.10, -0.18 + wFast * 0.12, 0, w2 * 0.12, hop2 * 0.09);
      setLegs(Math.min(0, -w2 * 0.55), Math.min(0, w2 * 0.55), Math.max(0, w2 * 0.5), Math.max(0, -w2 * 0.5));
      break;
    case 'cheer_pump':
      setArmL(-2.35 + w2 * 0.48, 0, -0.28, -0.35, 0, 0);
      setArmR(-2.35 - w2 * 0.48, 0, 0.28, -0.35, 0, 0);
      setBody(-0.06, w1 * 0.20, 0, -0.10, -w1 * 0.12, 0, hop2 * 0.16);
      setLegs(-0.22 * (1 - hop2), -0.22 * (1 - hop2), 0.38 * (1 - hop2), 0.38 * (1 - hop2));
      break;
    case 'heart_arms': {
      // 双肘外展避开头/帽（elbow x=±5.48U），双手于额前上方弧形聚拢比心（hand z=+4.56U，零穿模），叠加轻盈心跳律动与 3D 跳动爱心
      const beat = Math.pow(Math.max(0, Math.sin(age * 8.4)), 4);
      setArmL(-2.28 - beat * 0.08, 0, -0.32 - beat * 0.05, -0.25, 0, 1.25 + beat * 0.08);
      setArmR(-2.28 - beat * 0.08, 0, 0.32 + beat * 0.05, -0.25, 0, -1.25 - beat * 0.08);
      setBody(-0.04 - beat * 0.03, 0, w1 * 0.09, -0.09 + beat * 0.05, 0, w1 * 0.14, hop1 * 0.09 + beat * 0.03);
      if (canLegs) {
        const dip = 1 - hop1 * 0.5;
        setLegs(-0.14 * dip, -0.14 * dip, 0.24 * dip, 0.24 * dip);
      }
      if (!opts?.isSilhouette) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiHeart) {
          ap.handEmojiHeart.visible = true;
          ap.handEmojiHeart.position.set(0, 0.77 + hop1 * 0.02 + beat * 0.025, 0.27);
          ap.handEmojiHeart.rotation.set(0, Math.sin(age * 3.8) * 0.22, w1 * 0.08);
          ap.handEmojiHeart.scale.setScalar((0.75 + 0.25 * env) * (1 + beat * 0.26));
          ap._emojiPropsActive = true;
        }
      }
      break;
    }
    case 'heart_bloom': {
      const open = sm((p - 0.25) / 0.45);
      setArmL(-1.12 - open * 0.25, 0.22 * (1 - open), 0.20 - open * 0.58, -1.15 * (1 - open * 0.72), 0, 0);
      setArmR(-1.12 - open * 0.25, -0.22 * (1 - open), -0.20 + open * 0.58, -1.15 * (1 - open * 0.72), 0, 0);
      setBody(0.05 - open * 0.08, 0, 0, -0.06, 0, 0.08 * w1, open * 0.05);
      break;
    }
    case 'cuddle_hug':
      setArmL(-0.98, 0.46, 0.28, -1.28, 0, 0.34);
      setArmR(-0.98, -0.46, -0.28, -1.28, 0, -0.34);
      setBody(0.06, w1 * 0.10, w1 * 0.10, 0.04, 0, -w1 * 0.12, 0);
      break;
    case 'clap_fast': {
      const clap = Math.abs(Math.sin(age * 16.0));
      setArmL(-1.35, 0.34 + (1 - clap) * 0.22, -0.10, -0.62, 0.22, 0);
      setArmR(-1.35, -0.34 - (1 - clap) * 0.22, 0.10, -0.62, -0.22, 0);
      setBody(0.05, 0, 0, 0.08 * clap, 0, 0, hop2 * 0.04);
      break;
    }
    case 'bow_polite':
      setArmL(-1.05, 0.42, 0.26, -1.05, 0, 0.20);
      setArmR(-1.05, -0.42, -0.26, -1.05, 0, -0.20);
      setBody(0.42, 0, 0, 0.16, 0, 0, 0);
      setLegs(0.08, 0.08, 0.12, 0.12);
      break;
    case 'star_eyes':
      setArmL(-1.42, 0, -0.92, -0.18, 0, 0);
      setArmR(-1.42, 0, 0.92, -0.18, 0, 0);
      setBody(-0.14, 0, 0, -0.18, w2 * 0.14, w1 * 0.08, hop1 * 0.14);
      setLegs(-0.14, 0.10, 0.24, 0.12);
      break;
    case 'cool_cross':
      setArmL(-1.02, 0.56, 0.12, -1.24, 0, 0.42);
      setArmR(-1.06, -0.56, -0.12, -1.24, 0, -0.42);
      setBody(-0.10, -0.22, 0.04, -0.12, 0.24, -0.06, 0);
      setLegs(0.08, -0.12, 0.06, 0.14);
      break;
    case 'party_spin':
      setArmL(-2.15 + w2 * 0.55, 0, -0.52, -0.25, 0, 0);
      setArmR(-2.15 - w2 * 0.55, 0, 0.52, -0.25, 0, 0);
      setBody(-0.06, w1 * 0.36, w1 * 0.08, -0.12, -w1 * 0.20, 0, hop2 * 0.15);
      setLegs(-0.20 * hop2, 0.14 * hop2, 0.34 * hop2, 0.14 * hop2);
      break;
    case 'offer_gift':
      setArmL(-1.10, 0.16, -0.08, -0.42, 0, 0);
      setArmR(-1.10, -0.16, 0.08, -0.42, 0, 0);
      setBody(0.18, 0, 0, 0.06, 0, 0.07, 0);
      setLegs(-0.10, 0.08, 0.18, 0.06);
      break;
    case 'thumbs_pop':
      setArmR(-1.52, 0, 0.14, -0.82, 0, -0.08);
      setArmL(-0.12, 0, -0.18, -0.18, 0, 0);
      setBody(-0.04, 0.10, 0, 0.16 * hop1, -0.08, 0, hop1 * 0.06);
      break;
    case 'think_chin':
      setArmR(-1.68, -0.34, -0.18, -1.24, 0, -0.24);
      setArmL(-0.88, 0.42, 0.16, -1.08, 0, 0.18);
      setBody(0.05, 0.08, 0.06, 0.12, -0.14, 0.18, 0);
      break;
    case 'cheeky_pose':
      setArmL(-0.42, 0, -0.58, -0.78, 0, 0.38);
      setArmR(-2.22, -0.18, 0.28, -0.96, 0, -0.28);
      setBody(0.04, -0.18, -0.07, -0.04, 0.20, -0.18, hop1 * 0.06);
      setLegs(0.06, -0.24, 0.10, 0.46);
      break;
    case 'shy_fidget':
      setArmL(-0.62, 0.26, 0.16, -0.88, 0, 0.16);
      setArmR(-0.62, -0.26, -0.16, -0.88, 0, -0.16);
      setBody(0.14, w1 * 0.12, w1 * 0.06, 0.20, -w1 * 0.16, 0.12, 0);
      setLegs(-0.10 * hop2, 0, 0.22 * hop2, 0.08);
      break;
    case 'shrug_arms':
      setArmL(-0.46, -0.28, -0.68, -1.10, 0, -0.36);
      setArmR(-0.46, 0.28, 0.68, -1.10, 0, 0.36);
      setBody(-0.04, 0, 0.06, 0.04, 0.10, 0.20, 0);
      break;
    case 'cry_wipe':
      setArmL(-1.82, 0.28, 0.18, -0.92, 0, 0.18 + wFast * 0.22);
      setArmR(-1.82, -0.28, -0.18, -0.92, 0, -0.18 - wFast * 0.22);
      setBody(0.18, 0, w2 * 0.05, 0.22, wFast * 0.08, 0, 0);
      break;
    case 'sleep_yawn': {
      const stretch = 1 - sm((p - 0.42) / 0.32);
      setArmL(-2.65 * stretch - 0.20, 0, -0.32 * stretch, -0.25, 0, 0);
      setArmR(-2.65 * stretch - 0.20, 0, 0.32 * stretch, -0.25, 0, 0);
      setBody(-0.14 * stretch + 0.12 * (1 - stretch), 0, 0.08 * (1 - stretch), -0.18 * stretch + 0.22 * (1 - stretch), 0, 0.22 * (1 - stretch), 0);
      break;
    }
    case 'wish_pray':
      setArmL(-1.18, 0.42, 0.24, -1.04, 0, 0.18);
      setArmR(-1.18, -0.42, -0.24, -1.04, 0, -0.18);
      setBody(-0.08, 0, 0, -0.26, 0, 0.06 * w1, hop1 * 0.04);
      break;
    case 'bashful_cover':
      setArmL(-1.68, 0.26, 0.22 + w1 * 0.08, -1.02, 0, 0.26);
      setArmR(-1.68, -0.26, -0.22 - w1 * 0.08, -1.02, 0, -0.26);
      setBody(0.10, w1 * 0.14, -w1 * 0.07, 0.12, -w1 * 0.14, -0.12, 0);
      break;
    case 'sweat_wipe': {
      const sweep = Math.sin(p * Math.PI);
      setArmR(-1.98, -0.22 + sweep * 0.48, 0.24, -0.96, 0, -0.28);
      setArmL(-0.12, 0, -0.18, -0.14, 0, 0);
      setBody(0.06, -0.06, 0.04, 0.10, 0.08, -0.08, 0);
      break;
    }
    case 'gasp_cover':
      setArmL(-1.62, 0.34, 0.16, -1.16, 0, 0.24);
      setArmR(-1.62, -0.34, -0.16, -1.16, 0, -0.24);
      setBody(-0.20, 0, 0, -0.16, 0, 0, hop1 * 0.11);
      setLegs(-0.14, 0.14, 0.24, 0.16);
      break;
    case 'puff_fist':
      setArmL(-0.92 + w2 * 0.25, 0, -0.34, -1.18, 0, 0);
      setArmR(-0.92 + w2 * 0.25, 0, 0.34, -1.18, 0, 0);
      setBody(0.14, 0, 0, 0.06, 0, wFast * 0.04, hop2 * 0.05);
      setLegs(-0.14, 0.10, 0.22, 0.12);
      break;
    case 'hug_open':
      setArmL(-1.26, -0.18, -0.78, -0.24, 0, 0);
      setArmR(-1.26, 0.18, 0.78, -0.24, 0, 0);
      setBody(0.12, 0, 0, -0.06, 0, 0.06 * w1, hop1 * 0.06);
      break;
    case 'muscle_flex':
      setArmR(-1.38, 0, 0.88, -1.52, 0, -0.22);
      setArmL(-1.12, 0, -0.68, -1.36, 0, 0.18);
      setBody(-0.08, -0.14, 0, 0.06 * hop2, 0.14, 0, hop1 * 0.05);
      setLegs(-0.10, 0.06, 0.18, 0.08);
      break;
    case 'peace_v':
      setArmR(-2.32, 0, 0.42, -0.44, 0, -0.18);
      setArmL(-0.38, 0, -0.46, -0.62, 0, 0.28);
      setBody(0.02, 0.14, 0.08, -0.06, -0.14, 0.14, hop1 * 0.10);
      setLegs(0.04, -0.26, 0.08, 0.48);
      break;
    case 'handshake':
      setArmR(-1.28 + w2 * 0.22, -0.10, 0.04, -0.34, 0, 0);
      setArmL(-0.12, 0, -0.16, -0.12, 0, 0);
      setBody(0.14, -0.10, 0, 0.08 + w2 * 0.08, 0.08, 0, 0);
      setLegs(-0.12, 0.08, 0.16, 0.06);
      break;
    case 'fire_pump':
      setArmL(-2.15 + wFast * 0.52, 0, -0.22, -0.58, 0, 0);
      setArmR(-2.15 - wFast * 0.52, 0, 0.22, -0.58, 0, 0);
      setBody(0.08, w2 * 0.24, 0, -0.08, 0, 0, hop2 * 0.18);
      setLegs(-0.24 * hop2, 0.16 * hop2, 0.42 * hop2, 0.18 * hop2);
      break;
    case 'dance_groove':
      setArmL(-1.35 + w2 * 0.65, 0, -0.45 - w1 * 0.18, -0.68, 0, 0);
      setArmR(-1.35 - w2 * 0.65, 0, 0.45 - w1 * 0.18, -0.68, 0, 0);
      setBody(0.04, w1 * 0.28, w1 * 0.10, 0.06 * hop2, -w1 * 0.14, w1 * 0.12, hop2 * 0.08);
      setLegs(-0.22 * Math.max(0, w1), -0.22 * Math.max(0, -w1), 0.36 * Math.max(0, w1), 0.36 * Math.max(0, -w1));
      break;
    case 'study_read':
      setArmL(-1.12, 0.28, 0.06, -0.82, 0, 0.10);
      setArmR(-1.12, -0.28, -0.06, -0.82, 0, -0.10);
      setBody(0.14, 0, 0, 0.26 + w1 * 0.06, w1 * 0.10, 0, 0);
      if (!opts?.isSilhouette) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiBook) {
          ap.handEmojiBook.visible = true;
          ap.handEmojiBook.position.set(0, 0.485 + w1 * 0.012, 0.405);
          ap.handEmojiBook.rotation.set(-0.56 + w1 * 0.05, 0, 0);
          ap.handEmojiBook.scale.setScalar(0.85 + 0.15 * env);
          ap._emojiPropsActive = true;
        }
      }
      break;
    case 'coffee_sip':
      setArmR(-1.62, -0.18, -0.06, -1.16, 0, -0.16);
      setArmL(-0.18, 0, -0.22, -0.24, 0, 0);
      setBody(-0.04, 0.06, 0, -0.16 * hop1, -0.06, 0.04, 0);
      if (!opts?.isSilhouette && !skipR) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiCoffee) {
          ap.handEmojiCoffee.visible = true;
          ap.handEmojiCoffee.scale.setScalar(0.85 + 0.15 * env);
          const sp = ap.handEmojiCoffee.userData.steamPuffs;
          if (Array.isArray(sp)) {
            sp.forEach((pf, idx) => {
              const t = (age * 1.45 + idx * 0.45) % 1;
              pf.position.set(Math.sin(t * 6.2 + idx) * 0.02, 0.10 + t * 0.18, 0);
              const sc = 0.55 + t * 0.85;
              pf.scale.setScalar(sc);
              if (pf.material) pf.material.opacity = (1 - t) * 0.55 * env;
            });
          }
          ap._emojiPropsActive = true;
        }
      }
      break;
    case 'noodle_slurp':
      setArmL(-1.08, 0.32, 0.10, -0.78, 0, 0.12);
      setArmR(-1.58 + w2 * 0.26, -0.22, 0.08, -1.04 + w2 * 0.18, 0, -0.12);
      setBody(0.14, 0, 0, 0.18 + w2 * 0.08, 0, 0, 0);
      if (!opts?.isSilhouette) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiNoodleBowl) {
          ap.handEmojiNoodleBowl.visible = true;
          ap.handEmojiNoodleBowl.position.set(-0.08, 0.47 + w2 * 0.008, 0.40);
          ap.handEmojiNoodleBowl.scale.setScalar(0.85 + 0.15 * env);
          ap._emojiPropsActive = true;
        }
        if (ap && ap.handEmojiChopsticks && !skipR) {
          ap.handEmojiChopsticks.visible = true;
          ap.handEmojiChopsticks.scale.setScalar(0.85 + 0.15 * env);
          ap._emojiPropsActive = true;
        }
      }
      break;
    case 'snap_cam':
      setArmL(-1.72, 0.24, 0.08, -1.06, 0, 0.18);
      setArmR(-1.72, -0.24, -0.08, -1.06, 0, -0.18);
      setBody(0.12, 0, 0.05, 0.08, 0, 0.10, hop1 * 0.03);
      if (!opts?.isSilhouette && !skipR) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handPolaroid) {
          ap.handPolaroid.visible = true;
          ap.handPolaroid.position.set(-0.04, -0.02, 0.08);
          ap.handPolaroid.rotation.set(-0.28, 0, 0);
          ap.handPolaroid.scale.setScalar(0.95);
          if (ap.polaroidFlash) {
            const flashOn = p >= 0.36 && p <= 0.50;
            ap.polaroidFlash.visible = flashOn;
            if (flashOn) {
              const ft = Math.sin(((p - 0.36) / 0.14) * Math.PI);
              ap.polaroidFlash.scale.setScalar(0.85 + ft * 1.15);
            }
          }
          ap._emojiOwnsPolaroid = true;
          ap._emojiPropsActive = true;
        }
      }
      break;
    case 'halo_tilt':
      setArmL(-0.78, 0.36, 0.16, -0.86, 0, 0.12);
      setArmR(-0.78, -0.36, -0.16, -0.86, 0, -0.12);
      setBody(0.02, 0, w1 * 0.06, -0.06, 0, 0.18, hop1 * 0.05);
      break;
    case 'yummy_rub':
      setArmR(-0.88, -0.36 + w2 * 0.18, -0.08, -1.10 + w1 * 0.16, 0, -0.18);
      setArmL(-1.62, 0.28, 0.14, -1.08, 0, 0.22);
      setBody(0.04, w1 * 0.14, w1 * 0.08, 0.06, -w1 * 0.10, 0.10, hop2 * 0.04);
      break;
    case 'shock_hands':
      setArmL(-1.98, 0.18, -0.28, -0.96, 0, 0.24);
      setArmR(-1.98, -0.18, 0.28, -0.96, 0, -0.24);
      setBody(-0.22, wFast * 0.10, wFast * 0.08, -0.18, wFast * 0.14, 0, hop1 * 0.15);
      setLegs(-0.18, 0.14, 0.32, 0.16);
      break;
    default:
      setArmR(-2.35, 0, 0.32 + w2 * 0.2, -0.30, 0, -0.2);
      setBody(0, 0, w1 * 0.05, -0.06, 0, 0.06, hop1 * 0.05);
      break;
  }
}

/**
 * 雪球命中受击叠加效果（主角、联机远端同学、校园行人共用）：
 * 0~0.35s 冲击后仰抖震 → 0.35~2.6s 搞笑摇头甩雪 + 双手胡乱拍脸 + 白色雪饼糊脸缓慢滑落 + 头顶冰星旋转
 */
export function applySnowHitOverlay(limbs, remSec = 0, totalSec = 2.6, isSil = false) {
  if (!limbs || !limbs.upperBody || !limbs.headGroup) return;
  let fx = limbs._snowHitFx;
  if (!(remSec > 0)) {
    if (fx) fx.group.visible = false;
    return;
  }
  const age = Math.max(0, totalSec - remSec);
  const fade = Math.min(1, remSec / 0.55);
  if (age < 0.35) {
    // 瞬间中弹后仰顿挫
    const k = Math.sin((age / 0.35) * Math.PI);
    limbs.upperBody.rotation.x -= 0.24 * k;
    limbs.headGroup.rotation.x -= 0.36 * k;
    limbs.headGroup.rotation.z += Math.sin(age * 46) * 0.14 * k;
    limbs.armL.rotation.set(-0.95 * k, 0, -0.78 * k);
    limbs.armR.rotation.set(-0.95 * k, 0, 0.78 * k);
    limbs.forearmL.rotation.set(-0.55 * k, 0, 0);
    limbs.forearmR.rotation.set(-0.55 * k, 0, 0);
  } else {
    // 左右猛甩头 + 双手抬起交替拍打脸上雪块
    const shake = Math.sin(age * 24) * 0.42 * fade;
    const brushL = Math.sin(age * 16) * 0.28;
    const brushR = Math.sin(age * 16 + Math.PI) * 0.28;
    limbs.upperBody.rotation.x += 0.08 * fade;
    limbs.upperBody.rotation.z += Math.sin(age * 12) * 0.06 * fade;
    limbs.headGroup.rotation.y += shake;
    limbs.headGroup.rotation.x += 0.12 * fade;
    limbs.headGroup.rotation.z += Math.cos(age * 20) * 0.14 * fade;
    limbs.armL.rotation.set(-1.38 + brushL * 0.45, 0.26, -0.22);
    limbs.forearmL.rotation.set(-1.18 + brushL * 0.55, 0, 0.28);
    limbs.armR.rotation.set(-1.38 + brushR * 0.45, -0.26, 0.22);
    limbs.forearmR.rotation.set(-1.18 + brushR * 0.55, 0, -0.28);
  }
  if (isSil) return;
  if (!fx) {
    const A = getActionPropAssets();
    const grp = new THREE.Group();
    grp.name = 'SnowHit_FaceSplat_FX';
    grp.userData.noSnow = true;
    // 贴在脸正面的一团不规则像素白雪饼（被雪球糊脸！）
    const splatG = new THREE.Group();
    const sMain = new THREE.Mesh(A.snowSplatMainGeo, A.snowWhiteM);
    sMain.scale.set(1.22, 0.92, 0.46);
    const sSub1 = new THREE.Mesh(A.snowSplatSubGeo, A.snowWhiteM);
    sSub1.position.set(0.085, 0.055, 0.01);
    sSub1.scale.set(1.0, 0.85, 0.52);
    const sSub2 = new THREE.Mesh(A.snowSplatSubGeo, A.snowWhiteM);
    sSub2.position.set(-0.075, -0.048, 0.012);
    sSub2.scale.set(0.95, 1.05, 0.50);
    splatG.add(sMain, sSub1, sSub2);
    splatG.position.set(0, 0.19, 0.172);
    grp.add(splatG);
    // 头顶 3 颗飞旋冰晶雪星
    const stars = [];
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(A.snowFlakeStarGeo, i === 1 ? A.snowWhiteM : A.snowIceStarM);
      grp.add(st);
      stars.push(st);
    }
    limbs.headGroup.add(grp);
    fx = { group: grp, splatG, stars };
    limbs._snowHitFx = fx;
  }
  fx.group.visible = true;
  const slideDown = Math.max(0, (age - 0.5) * 0.045);
  fx.splatG.position.set(Math.sin(age * 18) * 0.006, 0.195 - slideDown, 0.172);
  const sSc = Math.max(0.01, Math.min(1.12, age < 0.12 ? (0.4 + age * 6) : 1.0) * fade);
  fx.splatG.scale.setScalar(sSc);
  for (let i = 0; i < fx.stars.length; i++) {
    const st = fx.stars[i];
    const ang = age * 6.4 + i * ((Math.PI * 2) / 3);
    st.position.set(Math.cos(ang) * 0.24, 0.45 + Math.sin(age * 5 + i) * 0.035, Math.sin(ang) * 0.24);
    st.rotation.set(age * 6, age * 8, 0);
    st.scale.setScalar(Math.max(0.01, fade));
  }
}

/**
 * 吸完烟后 1 分钟「烟味」debuff 3D 飘散灰绿淡烟特效（主角与联机远端角色共用，零自定义 Shader）
 */
export function updateSmokeSmellWisps(human, active, dt = 0.016) {
  if (!human) return;
  let fx = human.userData?._smellFx;
  if (!active) {
    if (fx) fx.group.visible = false;
    return;
  }
  if (!fx) {
    const A = getActionPropAssets();
    const grp = new THREE.Group();
    grp.name = 'Smoke_Smell_Wisps_FX';
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(A.smellWispGeo, A.smellWispM);
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noPixelShade = true;
      grp.add(m);
      puffs.push(m);
    }
    human.add(grp);
    fx = { group: grp, puffs, t: 0 };
    if (!human.userData) human.userData = {};
    human.userData._smellFx = fx;
  }
  fx.group.visible = true;
  fx.t += Math.min(0.08, Math.max(0, dt || 0));
  const t = fx.t;
  for (let i = 0; i < fx.puffs.length; i++) {
    const pf = fx.puffs[i];
    const ph = (t * 0.52 + i * 0.25) % 1;
    const ang = t * 1.15 + i * (Math.PI * 0.5);
    const rad = 0.26 + ph * 0.16;
    pf.position.set(
      Math.cos(ang) * rad,
      0.82 + ph * 1.02,
      Math.sin(ang) * rad
    );
    const sc = (0.48 + ph * 0.92) * Math.sin(ph * Math.PI);
    pf.scale.setScalar(Math.max(0.01, sc));
    pf.rotation.set(t * 0.8 + i, t * 1.1, 0);
  }
}

function ensureActionProps(limbs) {
  if (!limbs || !limbs.upperBody) return null;
  if (limbs._actionProps) return limbs._actionProps;
  const A = getActionPropAssets();
  const root = new THREE.Group();
  root.name = 'VoxelCharacter_ActionProps';

  // 1) 🎸 校园民谣水彩像素吉他（配音孔象牙镶圈、琴桥琴弦与指板品丝）+ 3 枚立体像素「♪」八分音符
  const guitar = new THREE.Group();
  guitar.position.set(-0.04, 0.24, 0.185);
  guitar.rotation.set(0.08, 0.04, -0.92);
  const gBody = new THREE.Mesh(A.bodyGeo, A.spruceM);
  const gWaist = new THREE.Mesh(A.waistGeo, A.trimM);
  gWaist.position.set(0, 0.14, 0);
  const gHoleRing = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.118, 0.014), A.ivoryM);
  gHoleRing.position.set(0, 0.035, 0.042);
  const gHole = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.086, 0.018), A.darkWoodM);
  gHole.position.set(0, 0.035, 0.044);
  const gBridge = new THREE.Mesh(A.bridgeGeo, A.darkWoodM);
  gBridge.position.set(0, -0.08, 0.048);
  const gNeck = new THREE.Mesh(A.neckGeo, A.darkWoodM);
  gNeck.position.set(0, 0.34, 0.01);
  // 3 道像素银白品丝让指板近景精致清晰
  for (let fi = 0; fi < 3; fi++) {
    const fret = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.012, 0.012), A.ivoryM);
    fret.position.set(0, 0.24 + fi * 0.095, 0.032);
    guitar.add(fret);
  }
  const gHead = new THREE.Mesh(A.headGeo, A.trimM);
  gHead.position.set(0, 0.55, 0.01);
  guitar.add(gBody, gWaist, gHoleRing, gHole, gBridge, gNeck, gHead);
  guitar.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  guitar.visible = false;

  const notes = new THREE.Group();
  const noteMats = [A.noteGoldM, A.noteCyanM, A.notePinkM];
  const noteMeshes = [];
  for (let i = 0; i < 3; i++) {
    const ng = new THREE.Group();
    const nm = noteMats[i];
    const nHead = new THREE.Mesh(A.noteHeadGeo, nm);
    nHead.position.set(-0.014, -0.038, 0);
    const nStem = new THREE.Mesh(A.noteStemGeo, nm);
    nStem.position.set(0.012, 0.012, 0);
    const nFlag = new THREE.Mesh(A.noteFlagGeo, nm);
    nFlag.position.set(0.034, 0.046, 0);
    ng.add(nHead, nStem, nFlag);
    ng.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    notes.add(ng);
    noteMeshes.push(ng);
  }
  notes.visible = false;

  // 2) 😴 躺平悠闲 Zzz 漂浮像素气泡块
  const sleepFx = new THREE.Group();
  const zzzMeshes = [];
  for (let i = 0; i < 2; i++) {
    const zm = new THREE.Mesh(A.zzzGeo, A.zzzM);
    sleepFx.add(zm);
    zzzMeshes.push(zm);
  }
  sleepFx.visible = false;

  // 3) 💗 摸猫/撸宠/发射爱心飘浮真 3D 阶梯像素色块立体小爱心
  const petHearts = new THREE.Group();
  const heartMeshes = [];
  for (let i = 0; i < 3; i++) {
    const hm = new THREE.Mesh(i === 1 ? A.petHeartPinkGeo : A.petHeartRoseGeo, A.petHeartVoxelM);
    hm.castShadow = false;
    hm.receiveShadow = false;
    petHearts.add(hm);
    heartMeshes.push(hm);
  }
  petHearts.visible = false;

  // 4) 🚬 吸烟像素香烟（直接绑在右手手指末端 handSlotR，垂手/抬手/送口全程紧贴指尖绝不穿袖） + 4 团从燃头升起的烟雾粒子
  const smokeFx = new THREE.Group();
  const cig = new THREE.Group();
  const cFilter = new THREE.Mesh(A.cigFilterGeo, A.cigFilterM); cFilter.position.set(0, 0, 0.015);
  const cPaper = new THREE.Mesh(A.cigPaperGeo, A.cigPaperM); cPaper.position.set(0, 0, 0.085);
  const cEmber = new THREE.Mesh(A.cigEmberGeo, A.cigEmberM); cEmber.position.set(0, 0, 0.155);
  cig.add(cFilter, cPaper, cEmber);
  cig.visible = false;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(cig);
  } else {
    cig.position.set(0.06, 0.62, 0.22);
    smokeFx.add(cig);
  }
  const smokePuffs = [];
  for (let i = 0; i < 4; i++) {
    const pf = new THREE.Mesh(A.smokePuffGeo, A.smokePuffM);
    smokeFx.add(pf);
    smokePuffs.push(pf);
  }
  smokeFx.visible = false;

  // 5) 起飞七彩梦幻流光腰环（精准环绕腰部左右 + 外层柔光霓虹晕 + 7 枚七彩流光星尘）
  const flyFx = new THREE.Group();
  flyFx.position.set(0, 0.14, 0); // 角色腰部正中高度（upperBody 原点即胯/腰线，+0.14m 精准贴合腰部）
  const flyRing = new THREE.Mesh(A.flyRingGeo, A.flyRainbowM || A.flyGoldM);
  flyRing.rotation.set(Math.PI * 0.5 + 0.12, 0, 0);
  flyFx.add(flyRing);
  const flyAura = new THREE.Mesh(A.flyAuraGeo, A.flyRainbowAuraM || A.flyGoldM);
  flyAura.rotation.set(Math.PI * 0.5 - 0.10, 0, 0);
  flyFx.add(flyAura);
  const flySparks = [];
  for (let i = 0; i < 7; i++) {
    const sm = (A.flySparkMats && A.flySparkMats[i % A.flySparkMats.length]) || A.flyGoldM;
    const sp = new THREE.Mesh(A.flySparkGeo, sm);
    flyFx.add(sp);
    flySparks.push(sp);
  }
  flyFx.visible = false;

  // 6) 💫 昏倒眩晕绕头旋转金星
  const dizzyFx = new THREE.Group();
  const dizzyStars = [];
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(A.dizzyStarGeo, A.dizzyStarM);
    dizzyFx.add(st);
    dizzyStars.push(st);
  }
  dizzyFx.visible = false;

  // 7) 👊 跪地捶地（「我恨！」红星冲击波 + 双股瀑布泪流 + 地面泪水洼 + 尘土飞溅，直接挂 bodyRoot 保持与地面水平对齐）
  const poundFx = new THREE.Group();
  poundFx.visible = false;
  const poundGroundFx = new THREE.Group();

  const poundPuddle = new THREE.Group();
  const pudA = new THREE.Mesh(A.puddleMainGeo, A.puddleM);
  const pudB = new THREE.Mesh(A.puddleSubGeo, A.puddleM);
  pudB.position.set(0.04, 0.001, 0.02);
  poundPuddle.add(pudA, pudB);
  poundGroundFx.add(poundPuddle);

  const poundTearCols = [];
  for (let i = 0; i < 6; i++) {
    const tc = new THREE.Mesh(A.tearStreamGeo, A.tearM);
    poundGroundFx.add(tc);
    poundTearCols.push(tc);
  }

  const poundDusts = [];
  for (let i = 0; i < 4; i++) {
    const dm = new THREE.Mesh(A.noteGeo, A.dustM);
    poundGroundFx.add(dm);
    poundDusts.push(dm);
  }
  const poundTears = [];
  for (let i = 0; i < 2; i++) {
    const tm = new THREE.Mesh(A.noteGeo, A.tearM);
    poundGroundFx.add(tm);
    poundTears.push(tm);
  }
  poundGroundFx.visible = false;

  // 8) 🟥 执法抓捕裁判高举红牌道具（挂于右手 handSlotR，双面可见「罚 / 红牌」）
  const R = getRedCardAssets();
  const refRedCard = new THREE.Mesh(R.handGeo, R.doubleMats);
  refRedCard.name = 'Enforcer_HandRedCard';
  refRedCard.castShadow = false;
  refRedCard.receiveShadow = false;
  refRedCard.userData.noPixelShade = true;
  refRedCard.visible = false;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(refRedCard);
  } else {
    root.add(refRedCard);
  }

  // 9) ❄️ 扔雪球右手雪球道具（挂于 handSlotR，出手瞬间隐去由世界抛物线雪球接棒）
  const handSnowball = new THREE.Mesh(A.snowHandBallGeo, A.snowWhiteM);
  handSnowball.name = 'Hand_Snowball_Prop';
  handSnowball.visible = false;
  handSnowball.userData.noSnow = true;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handSnowball);
  } else {
    root.add(handSnowball);
  }

  // 10) 铲雪人 3D 像素雪铲道具（挂于 handSlotR：木柄 + 蓝灰钢铲斗 + 铲面碎雪）
  const handShovel = new THREE.Group();
  handShovel.name = 'Hand_SnowShovel_Prop';
  handShovel.visible = false;
  handShovel.userData.noSnow = true;
  const shWoodM = new THREE.MeshStandardMaterial({ color: 0x8a5b32, roughness: 0.88, metalness: 0.0 });
  shWoodM.userData.noSnow = true;
  const shBladeM = new THREE.MeshStandardMaterial({ color: 0x3874b8, roughness: 0.62, metalness: 0.18 });
  shBladeM.userData.noSnow = true;
  const shEdgeM = new THREE.MeshStandardMaterial({ color: 0xd0dced, roughness: 0.45, metalness: 0.35 });
  shEdgeM.userData.noSnow = true;
  const shShaft = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.78, 0.036), shWoodM);
  shShaft.position.set(0, -0.22, 0);
  const shGrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.034, 0.036), shWoodM);
  shGrip.position.set(0, 0.18, 0);
  const shBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.028), shBladeM);
  shBlade.position.set(0, -0.66, 0.022);
  shBlade.rotation.x = -0.18;
  const shEdge = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.036, 0.032), shEdgeM);
  shEdge.position.set(0, -0.78, 0.044);
  shEdge.rotation.x = -0.18;
  const shSnowPile = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), A.snowWhiteM);
  shSnowPile.position.set(0, -0.65, 0.068);
  shSnowPile.scale.set(1.25, 0.65, 0.85);
  handShovel.add(shShaft, shGrip, shBlade, shEdge, shSnowPile);
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handShovel);
  } else {
    root.add(handShovel);
  }

  // 11) 🎇 放烟花（角色同画风体素像素烟花棒：红白斜纹纸柄 + 银砂像素药柱 + 3D 像素十字星火核 + 10 枚纯正像素方块火花）
  const handSparkler = new THREE.Group();
  handSparkler.name = 'Hand_Sparkler_Prop';
  handSparkler.visible = false;
  handSparkler.userData.noSnow = true;
  const spHandle = new THREE.Mesh(A.sparkHandleGeo, A.pixelPropM);
  spHandle.position.set(0, -0.055, 0);
  const spCoat = new THREE.Mesh(A.sparkCoatGeo, A.pixelPropM);
  spCoat.position.set(0, -0.27, 0);
  const spTip = new THREE.Group();
  spTip.position.set(0, -0.41, 0);
  const spCore = new THREE.Mesh(A.sparkStarCoreGeo, A.sparkTipCoreM);
  const spRayX = new THREE.Mesh(A.sparkStarBarXGeo, A.sparkTipRayM);
  const spRayY = new THREE.Mesh(A.sparkStarBarYGeo, A.sparkTipRayM);
  const spRayZ = new THREE.Mesh(A.sparkStarBarZGeo, A.sparkTipRayM);
  spTip.add(spCore, spRayX, spRayY, spRayZ);
  spHandle.castShadow = false; spHandle.receiveShadow = false;
  spCoat.castShadow = false; spCoat.receiveShadow = false;
  spTip.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  handSparkler.add(spHandle, spCoat, spTip);
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handSparkler);
  } else {
    root.add(handSparkler);
  }
  const sparklerFx = new THREE.Group();
  const sparklerDots = [];
  const spMats = [A.sparkWhiteM, A.sparkGoldM, A.sparkWarmM, A.sparkPeachM];
  for (let i = 0; i < 14; i++) {
    const sd = new THREE.Mesh(i % 3 === 0 ? A.sparkDotGeo : A.sparkDotSmGeo, spMats[i % spMats.length]);
    sd.castShadow = false;
    sd.receiveShadow = false;
    sparklerFx.add(sd);
    sparklerDots.push(sd);
  }
  sparklerFx.visible = false;

  // 12) 💐 送一束花（角色同画风体素水彩像素花束：3 阶修长锥形牛皮纸筒 43×18.8cm + 雪梨白蕾丝边 + 学院红丝带蝴蝶结 + 4 片绿叶 + 9 朵真实比例 5cm 像素花朵）
  const handBouquet = new THREE.Group();
  handBouquet.name = 'Hand_Bouquet_Prop';
  handBouquet.visible = false;
  handBouquet.userData.noSnow = true;
  const bStem = new THREE.Mesh(A.bouquetStemGeo, A.pixelPropM);
  bStem.position.set(0, 0.032, 0);
  const bWrap = new THREE.Mesh(A.bouquetWrapGeo, A.pixelPropM);
  bWrap.position.set(0, -0.050, 0);
  const bWrapMid = new THREE.Mesh(A.bouquetWrapMidGeo, A.pixelPropM);
  bWrapMid.position.set(0, -0.150, 0);
  const bWrapTop = new THREE.Mesh(A.bouquetWrapTopGeo, A.pixelPropM);
  bWrapTop.position.set(0, -0.242, 0);
  const bRib = new THREE.Mesh(A.bouquetRibbonGeo, A.pixelPropM);
  bRib.position.set(0, -0.068, 0);
  // 正面立体像素蝴蝶结（位于 -Z 外侧，递花抬起后正对受花者与镜头：左耳/右耳 + 两条规整小垂带）
  const bBowL = new THREE.Mesh(A.bouquetBowEarGeo, A.pixelPropM);
  bBowL.position.set(-0.028, -0.068, -0.046);
  const bBowR = new THREE.Mesh(A.bouquetBowEarGeo, A.pixelPropM);
  bBowR.position.set(0.028, -0.068, -0.046);
  const bTailL = new THREE.Mesh(A.bouquetBowTailGeo, A.pixelPropM);
  bTailL.position.set(-0.018, -0.030, -0.044);
  const bTailR = new THREE.Mesh(A.bouquetBowTailGeo, A.pixelPropM);
  bTailR.position.set(0.018, -0.030, -0.044);
  // 4 片规整对称像素绿叶（贴花纸口沿微展衬托）
  const bLeafL = new THREE.Mesh(A.bouquetLeafGeo, A.pixelPropM);
  bLeafL.position.set(-0.088, -0.286, 0.004);
  const bLeafR = new THREE.Mesh(A.bouquetLeafGeo, A.pixelPropM);
  bLeafR.position.set(0.088, -0.286, 0.004);
  const bLeafB = new THREE.Mesh(A.bouquetLeafGeo, A.pixelPropM);
  bLeafB.position.set(0, -0.288, -0.078);
  const bLeafF = new THREE.Mesh(A.bouquetLeafGeo, A.pixelPropM);
  bLeafF.position.set(0, -0.282, 0.078);
  handBouquet.add(bStem, bWrap, bWrapMid, bWrapTop, bRib, bBowL, bBowR, bTailL, bTailR, bLeafL, bLeafR, bLeafB, bLeafF);
  // 9 朵真实比例（4.4~5.6cm）阶梯圆润排列的像素花朵（中心主玫瑰稍高、内外两圈错落饱满）
  const budSpecs = [
    [ 0.000, -0.342,  0.000, A.bouquetBudRoseGeo],
    [-0.046, -0.324,  0.032, A.bouquetBudPinkGeo],
    [ 0.046, -0.324,  0.032, A.bouquetBudGoldGeo],
    [-0.042, -0.326, -0.034, A.bouquetBudIvoryGeo],
    [ 0.042, -0.326, -0.034, A.bouquetBudLilacGeo],
    [ 0.000, -0.308,  0.056, A.bouquetBudMiniIvoryGeo],
    [ 0.000, -0.310, -0.056, A.bouquetBudMiniPinkGeo],
    [-0.072, -0.306, -0.004, A.bouquetBudMiniRoseGeo],
    [ 0.072, -0.306, -0.004, A.bouquetBudMiniGoldGeo],
  ];
  for (let i = 0; i < budSpecs.length; i++) {
    const [bx, by, bz, bGeo] = budSpecs[i];
    const bud = new THREE.Mesh(bGeo, A.pixelPropM);
    bud.position.set(bx, by, bz);
    handBouquet.add(bud);
  }
  handBouquet.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handBouquet);
  } else {
    root.add(handBouquet);
  }
  const bouquetPetalsFx = new THREE.Group();
  const bouquetPetals = [];
  const bpMats = [A.bouquetPetalRoseM, A.bouquetPetalPinkM, A.bouquetPetalGoldM, A.bouquetPetalIvoryM];
  for (let i = 0; i < 4; i++) {
    const bp = new THREE.Mesh(A.bouquetPetalGeo, bpMats[i % bpMats.length]);
    bp.castShadow = false;
    bp.receiveShadow = false;
    bouquetPetalsFx.add(bp);
    bouquetPetals.push(bp);
  }
  bouquetPetalsFx.visible = false;

  // 13) 😆 大笑星芒小粒子（4 枚欢快跃动亮金方块星）
  const laughFx = new THREE.Group();
  const laughSparks = [];
  for (let i = 0; i < 4; i++) {
    const ls = new THREE.Mesh(A.dizzyStarGeo, i % 2 === 0 ? A.noteGoldM : A.noteCyanM);
    ls.castShadow = false;
    ls.receiveShadow = false;
    laughFx.add(ls);
    laughSparks.push(ls);
  }
  laughFx.visible = false;

  // 14) 复古 3D 拍立得自拍相机（奶白机身 + 黑底座 + 彩虹条 + 闪光灯爆闪 + 吐出相纸）
  const handPolaroid = new THREE.Group();
  handPolaroid.name = 'Hand_Polaroid_Prop';
  handPolaroid.visible = false;
  handPolaroid.userData.noSnow = true;
  const polBody = new THREE.Mesh(A.polBodyGeo, A.polCreamM);
  polBody.position.set(0, 0.022, 0);
  const polBase = new THREE.Mesh(A.polBaseGeo, A.polDarkM);
  polBase.position.set(0, -0.072, 0.008);
  const polLensOut = new THREE.Mesh(A.polLensOutGeo, A.polDarkM);
  polLensOut.position.set(0, 0.024, 0.068);
  const polLensIn = new THREE.Mesh(A.polLensInGeo, A.polLensM);
  polLensIn.position.set(0, 0.024, 0.070);
  const polGlint = new THREE.Mesh(A.polGlintGeo, A.polFlashGlassM);
  polGlint.position.set(0.012, 0.036, 0.072);
  const polFlashBox = new THREE.Mesh(A.polFlashBoxGeo, A.polDarkM);
  polFlashBox.position.set(0.056, 0.116, 0.016);
  const polFlashGlass = new THREE.Mesh(A.polFlashGlassGeo, A.polFlashGlassM);
  polFlashGlass.position.set(0.056, 0.116, 0.046);
  handPolaroid.add(polBody, polBase, polLensOut, polLensIn, polGlint, polFlashBox, polFlashGlass);
  // 背面复古取景窗 + 顶部红色快门钮 + 正反双面经典 5 色彩虹条（主视角看自拍背面也能一眼认出拍立得）
  const polBackVfOut = new THREE.Mesh(A.polBackVfOutGeo, A.polDarkM);
  polBackVfOut.position.set(-0.048, 0.052, -0.062);
  const polBackVfGlass = new THREE.Mesh(A.polBackVfGlassGeo, A.polLensM);
  polBackVfGlass.position.set(-0.048, 0.052, -0.064);
  const polShutter = new THREE.Mesh(A.polShutterGeo, A.polRainbowMs[0]);
  polShutter.position.set(-0.062, 0.110, 0.0);
  handPolaroid.add(polBackVfOut, polBackVfGlass, polShutter);
  for (let i = 0; i < A.polRainbowMs.length; i++) {
    const stF = new THREE.Mesh(A.polStripeGeo, A.polRainbowMs[i]);
    stF.position.set(-0.026 + i * 0.013, -0.022, 0.062);
    const stB = new THREE.Mesh(A.polStripeGeo, A.polRainbowMs[i]);
    stB.position.set(0.012 + i * 0.013, -0.014, -0.062);
    handPolaroid.add(stF, stB);
  }
  // 闪光灯「啪」爆发星芒
  const polaroidFlash = new THREE.Mesh(A.polFlashBurstGeo, A.polFlashBurstM);
  polaroidFlash.position.set(0.056, 0.116, 0.072);
  polaroidFlash.visible = false;
  handPolaroid.add(polaroidFlash);
  // 拍照后从出片口缓缓吐出的白色拍立得相纸
  const polaroidPrint = new THREE.Group();
  const prFrame = new THREE.Mesh(A.polPrintFrameGeo, A.polPrintWhiteM);
  const prPic = new THREE.Mesh(A.polPrintPicGeo, A.polPrintSkyM);
  prPic.position.set(0, 0.014, 0);
  polaroidPrint.add(prFrame, prPic);
  polaroidPrint.position.set(0, -0.078, 0.088);
  polaroidPrint.rotation.x = Math.PI * 0.42;
  polaroidPrint.visible = false;
  handPolaroid.add(polaroidPrint);
  handPolaroid.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handPolaroid);
  } else {
    root.add(handPolaroid);
  }

  // 14) 孔明许愿灯（放大版 1.75x，供虚拟社区等非 world_fx 场景使用；主校园由 emoteFx.spawnWishLantern 在世界空间自由飘飞）
  const wishLantern = new THREE.Group();
  wishLantern.name = 'Wish_SkyLantern_Prop';
  const wlBody = new THREE.Mesh(A.wishLanternBodyGeo, A.wishLanternBodyM);
  wlBody.position.y = 0.36;
  const wlCap = new THREE.Mesh(A.wishLanternCapGeo, A.wishLanternCapM);
  wlCap.position.y = 0.79;
  const wlRim = new THREE.Mesh(A.wishLanternRimGeo, A.wishLanternRimM);
  wlRim.position.y = 0.008;
  const wlFlame = new THREE.Mesh(A.wishLanternFlameGeo, A.wishLanternFlameM);
  wlFlame.position.y = 0.12;
  wlFlame.scale.set(0.85, 1.32, 0.85);
  wishLantern.add(wlBody, wlCap, wlRim, wlFlame);
  wishLantern.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  wishLantern.visible = false;

  // 15) ✏️ 伏案自习像素小铅笔（仅 seatMode === 'study_desk' 握于右手，低头记笔记写字）
  const handStudyPen = new THREE.Group();
  handStudyPen.name = 'Hand_StudyPen_Prop';
  handStudyPen.visible = false;
  handStudyPen.userData.noSnow = true;
  const penBodyM = new THREE.MeshStandardMaterial({ color: 0xf2b84b, roughness: 0.72, metalness: 0.04 });
  const penTipM = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.65 });
  const penCapM = new THREE.MeshStandardMaterial({ color: 0xe68492, roughness: 0.78 });
  const penBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.022), penBodyM);
  const penTip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.032, 0.015), penTipM);
  penTip.position.y = -0.084;
  const penCap = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.026, 0.023), penCapM);
  penCap.position.y = 0.080;
  handStudyPen.add(penBody, penTip, penCap);
  handStudyPen.position.set(0.01, -0.02, 0.055);
  handStudyPen.rotation.set(0.95, 0.05, -0.22);
  handStudyPen.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handStudyPen);
  } else {
    root.add(handStudyPen);
  }

  // 16) 📚☕🍜 校园日常表情实物道具（书本 / 冒热气咖啡杯 / 热汤面碗+筷子挑面；📸 复用现成 handPolaroid）
  const handEmojiBook = new THREE.Group();
  handEmojiBook.name = 'Emoji_Book_Prop';
  handEmojiBook.visible = false;
  handEmojiBook.userData.noSnow = true;
  {
    const bkCoverM = new THREE.MeshStandardMaterial({ color: 0x225a78, roughness: 0.78 });
    const bkPageM = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.88 });
    const bkInkM = new THREE.MeshStandardMaterial({ color: 0x5c6873, roughness: 0.9 });
    const bkRibM = new THREE.MeshStandardMaterial({ color: 0xe64d57, roughness: 0.75 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.030, 0.24), bkCoverM);
    const covL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.24), bkCoverM);
    covL.position.set(-0.085, 0.012, 0); covL.rotation.z = -0.18;
    const covR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.24), bkCoverM);
    covR.position.set(0.085, 0.012, 0); covR.rotation.z = 0.18;
    const pgL = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.028, 0.215), bkPageM);
    pgL.position.set(-0.082, 0.028, 0); pgL.rotation.z = -0.18;
    const pgR = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.028, 0.215), bkPageM);
    pgR.position.set(0.082, 0.028, 0); pgR.rotation.z = 0.18;
    const inkL = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.004, 0.02), bkInkM);
    inkL.position.set(-0.08, 0.044, -0.045); inkL.rotation.z = -0.18;
    const inkR = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.004, 0.02), bkInkM);
    inkR.position.set(0.08, 0.044, 0.02); inkR.rotation.z = 0.18;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.16), bkRibM);
    rib.position.set(0.012, 0.036, 0.06);
    handEmojiBook.add(spine, covL, covR, pgL, pgR, inkL, inkR, rib);
    handEmojiBook.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
  }

  const handEmojiCoffee = new THREE.Group();
  handEmojiCoffee.name = 'Emoji_Coffee_Prop';
  handEmojiCoffee.visible = false;
  handEmojiCoffee.userData.noSnow = true;
  {
    const mugM = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.55 });
    const sleeveM = new THREE.MeshStandardMaterial({ color: 0xb98254, roughness: 0.86 });
    const espM = new THREE.MeshStandardMaterial({ color: 0x3f2414, roughness: 0.42 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 0.145, 8), mugM);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.058, 0.058, 8), sleeveM);
    sleeve.position.y = -0.006;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.012, 8), espM);
    lid.position.y = 0.068;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.072, 0.018), mugM);
    handle.position.set(0.068, 0.004, 0);
    const steamPuffs = [];
    for (let i = 0; i < 2; i++) {
      const smM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48, depthWrite: false });
      smM.userData.noPixelShade = true;
      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.036), smM);
      puff.position.set(0, 0.12 + i * 0.07, 0);
      handEmojiCoffee.add(puff);
      steamPuffs.push(puff);
    }
    handEmojiCoffee.userData.steamPuffs = steamPuffs;
    handEmojiCoffee.add(cup, sleeve, lid, handle);
    handEmojiCoffee.position.set(0, -0.02, 0.06);
    handEmojiCoffee.rotation.set(0.85, 0, 0);
    handEmojiCoffee.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
    if (limbs.handSlotR) limbs.handSlotR.add(handEmojiCoffee);
    else root.add(handEmojiCoffee);
  }

  const handEmojiNoodleBowl = new THREE.Group();
  handEmojiNoodleBowl.name = 'Emoji_NoodleBowl_Prop';
  handEmojiNoodleBowl.visible = false;
  handEmojiNoodleBowl.userData.noSnow = true;
  {
    const bowlM = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.55 });
    const stripeM = new THREE.MeshStandardMaterial({ color: 0xd8483c, roughness: 0.65 });
    const soupM = new THREE.MeshStandardMaterial({ color: 0xd99638, roughness: 0.45 });
    const noodleM = new THREE.MeshStandardMaterial({ color: 0xf2d27a, roughness: 0.78 });
    const scallionM = new THREE.MeshStandardMaterial({ color: 0x5aa656, roughness: 0.8 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.070, 0.115, 8), bowlM);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.121, 0.116, 0.018, 8), stripeM);
    rim.position.y = 0.044;
    const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.106, 0.010, 8), soupM);
    soup.position.y = 0.050;
    const mound = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.028, 0.115), noodleM);
    mound.position.y = 0.062;
    const scallion1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.028), scallionM);
    scallion1.position.set(0.042, 0.078, -0.02);
    const scallion2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.022), scallionM);
    scallion2.position.set(-0.048, 0.076, 0.032);
    handEmojiNoodleBowl.add(bowl, rim, soup, mound, scallion1, scallion2);
    handEmojiNoodleBowl.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
  }

  const handEmojiChopsticks = new THREE.Group();
  handEmojiChopsticks.name = 'Emoji_Chopsticks_Prop';
  handEmojiChopsticks.visible = false;
  handEmojiChopsticks.userData.noSnow = true;
  {
    const woodM = new THREE.MeshStandardMaterial({ color: 0xb67e46, roughness: 0.78 });
    const strandM = new THREE.MeshStandardMaterial({ color: 0xf2d27a, roughness: 0.75 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.014), woodM);
    c1.position.set(-0.012, 0, 0.01); c1.rotation.z = -0.10;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.014), woodM);
    c2.position.set(0.014, 0, -0.006); c2.rotation.z = 0.08;
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.014), strandM);
    s1.position.set(-0.016, -0.11, 0.024);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.18, 0.014), strandM);
    s2.position.set(0.012, -0.12, 0.022);
    handEmojiChopsticks.add(c1, c2, s1, s2);
    handEmojiChopsticks.position.set(0, -0.03, 0.08);
    handEmojiChopsticks.rotation.set(1.15, 0, 0.18);
    handEmojiChopsticks.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
    if (limbs.handSlotR) limbs.handSlotR.add(handEmojiChopsticks);
    else root.add(handEmojiChopsticks);
  }

  const handEmojiHeart = new THREE.Group();
  handEmojiHeart.name = 'Emoji_Heart_Prop';
  handEmojiHeart.visible = false;
  handEmojiHeart.userData.noSnow = true;
  {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -0.095);
    hShape.bezierCurveTo(0.025, -0.075, 0.11, -0.015, 0.11, 0.048);
    hShape.bezierCurveTo(0.11, 0.095, 0.062, 0.118, 0.028, 0.096);
    hShape.bezierCurveTo(0.012, 0.086, 0.004, 0.072, 0, 0.062);
    hShape.bezierCurveTo(-0.004, 0.072, -0.012, 0.086, -0.028, 0.096);
    hShape.bezierCurveTo(-0.062, 0.118, -0.11, 0.095, -0.11, 0.048);
    hShape.bezierCurveTo(-0.11, -0.015, -0.025, -0.075, 0, -0.095);
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.044, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010, bevelSegments: 2 });
    hGeo.center();
    const hMat = new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff2248, emissiveIntensity: 0.42, roughness: 0.36 });
    const hMesh = new THREE.Mesh(hGeo, hMat);
    const hGlint = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.016), new THREE.MeshBasicMaterial({ color: 0xffd1dc }));
    hGlint.position.set(-0.046, 0.042, 0.030);
    hGlint.material.userData.noPixelShade = true;
    handEmojiHeart.add(hMesh, hGlint);
    handEmojiHeart.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
  }

  const handPhone = new THREE.Group();
  handPhone.name = 'Hand_Phone_Prop';
  handPhone.visible = false;
  handPhone.userData.noSnow = true;
  {
    const phCaseM = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.45, metalness: 0.22 });
    const phScreenM = new THREE.MeshStandardMaterial({ color: 0xc8ebff, emissive: 0x76c8ff, emissiveIntensity: 0.62, roughness: 0.22 });
    phScreenM.userData.noPixelShade = true;
    const phCamM = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.35, metalness: 0.35 });
    const phBody = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.168, 0.016), phCaseM);
    const phScreen = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.142, 0.005), phScreenM);
    phScreen.position.set(0, 0, -0.008);
    const phCam = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.006), phCamM);
    phCam.position.set(-0.020, 0.048, 0.009);
    handPhone.add(phBody, phScreen, phCam);
    handPhone.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
  }

  const handBasketball = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 12, 10),
    new THREE.MeshStandardMaterial({ map: createBasketballTexture(), roughness: 0.62, metalness: 0.04 })
  );
  handBasketball.name = 'Hand_Basketball_Prop';
  handBasketball.visible = false;
  handBasketball.castShadow = false;
  handBasketball.receiveShadow = false;
  handBasketball.userData.noSnow = true;

  const footSoccerBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.122, 12, 10),
    new THREE.MeshStandardMaterial({ map: createSoccerBallTexture(), roughness: 0.50, metalness: 0.04 })
  );
  footSoccerBall.name = 'Foot_SoccerBall_Prop';
  footSoccerBall.visible = false;
  footSoccerBall.castShadow = false;
  footSoccerBall.receiveShadow = false;
  footSoccerBall.userData.noSnow = true;

  // 16) 宿舍卫浴隐私像素马赛克打码模块（高辨识度经典像素方格阵，俯视箱庭镜头也一眼认出打码！）
  const privacyMosaicFx = new THREE.Group();
  privacyMosaicFx.name = 'Privacy_Mosaic_Fx';
  privacyMosaicFx.visible = false;
  privacyMosaicFx.userData.noSnow = true;
  const mosaicBlocks = [];
  {
    const palette = [0xf2c6a6, 0x7e96ae, 0xffffff, 0xe0a988, 0xb8d4ea, 0x5c738a, 0xf7e3d0, 0x9ab4cc];
    const mosaicMats = palette.map((hex) => {
      const m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.98, depthWrite: true });
      m.userData.noPixelShade = true;
      return m;
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xd8c3b0, transparent: true, opacity: 0.96, depthWrite: true });
    coreMat.userData.noPixelShade = true;
    const coreBox = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.96, 0.56), coreMat);
    coreBox.position.set(0, 0.68, 0.02);
    coreBox.castShadow = false;
    coreBox.receiveShadow = false;
    privacyMosaicFx.add(coreBox);

    const tileGeo = new THREE.BoxGeometry(0.215, 0.215, 0.16);
    const cols = [-0.28, -0.09, 0.10, 0.29];
    const rows = [0.28, 0.48, 0.68, 0.88, 1.07];
    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < cols.length; c++) {
        for (const fz of [0.26, -0.22]) {
          const mb = new THREE.Mesh(tileGeo, mosaicMats[(idx + r * 3 + c * 2) % mosaicMats.length]);
          mb.position.set(cols[c], rows[r], fz);
          mb.castShadow = false;
          mb.receiveShadow = false;
          mb.userData.baseX = cols[c];
          mb.userData.baseY = rows[r];
          mb.userData.baseZ = fz;
          mb.userData.phase = idx * 0.73;
          mb.userData.matIdx = (idx + r * 3 + c * 2) % mosaicMats.length;
          privacyMosaicFx.add(mb);
          mosaicBlocks.push(mb);
          idx++;
        }
      }
      // 顶面与左右两侧也铺满像素打码方格，俯视 45° 箱庭视角一眼清晰可见！
      for (const sx of [-0.36, 0.36]) {
        const mb = new THREE.Mesh(tileGeo, mosaicMats[(idx + r * 2) % mosaicMats.length]);
        mb.position.set(sx, rows[r], 0.02);
        mb.castShadow = false;
        mb.receiveShadow = false;
        mb.userData.baseX = sx;
        mb.userData.baseY = rows[r];
        mb.userData.baseZ = 0.02;
        mb.userData.phase = idx * 0.91;
        mb.userData.matIdx = (idx + r * 2) % mosaicMats.length;
        privacyMosaicFx.add(mb);
        mosaicBlocks.push(mb);
        idx++;
      }
    }
    privacyMosaicFx.userData.mosaicMats = mosaicMats;
  }

  // 17) 淋浴房顶喷落水丝与暖白蒸汽团
  const showerWaterFx = new THREE.Group();
  showerWaterFx.name = 'Shower_Water_Fx';
  showerWaterFx.visible = false;
  showerWaterFx.userData.noSnow = true;
  const showerDrops = [];
  const showerSteams = [];
  {
    const dropGeo = new THREE.BoxGeometry(0.016, 0.14, 0.016);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xb8e4ff, transparent: true, opacity: 0.72, depthWrite: false });
    dropMat.userData.noPixelShade = true;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.35;
      const rad = 0.10 + (i % 4) * 0.075;
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.userData.ox = Math.cos(ang) * rad;
      d.userData.oz = Math.sin(ang) * rad;
      d.userData.ph = i / 16;
      d.castShadow = false;
      d.receiveShadow = false;
      showerWaterFx.add(d);
      showerDrops.push(d);
    }
    const steamGeo = new THREE.BoxGeometry(0.20, 0.16, 0.20);
    for (let i = 0; i < 9; i++) {
      const sm = new THREE.MeshBasicMaterial({ color: 0xf4f9ff, transparent: true, opacity: 0.42, depthWrite: false });
      sm.userData.noPixelShade = true;
      const s = new THREE.Mesh(steamGeo, sm);
      const ang = (i / 9) * Math.PI * 2;
      s.userData.ox = Math.cos(ang) * (0.28 + (i % 2) * 0.14);
      s.userData.oz = Math.sin(ang) * (0.24 + (i % 3) * 0.09);
      s.userData.ph = i / 9;
      s.castShadow = false;
      s.receiveShadow = false;
      showerWaterFx.add(s);
      showerSteams.push(s);
    }
  }

  // 18) 洗衣/洗漱清透小肥皂泡泡 + 手持像素牙刷
  const soapBubblesFx = new THREE.Group();
  soapBubblesFx.name = 'Soap_Bubbles_Fx';
  soapBubblesFx.visible = false;
  soapBubblesFx.userData.noSnow = true;
  const soapBubbles = [];
  {
    const bubGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    const bubCols = [0xdaf4ff, 0xf2fbff, 0xe8e4ff, 0xd8fff4];
    for (let i = 0; i < 8; i++) {
      const bm = new THREE.MeshBasicMaterial({ color: bubCols[i % bubCols.length], transparent: true, opacity: 0.78, depthWrite: false });
      bm.userData.noPixelShade = true;
      const b = new THREE.Mesh(bubGeo, bm);
      b.userData.ph = i / 8;
      b.userData.ox = ((i % 4) - 1.5) * 0.14;
      b.userData.oz = 0.28 + (i % 3) * 0.09;
      b.castShadow = false;
      b.receiveShadow = false;
      soapBubblesFx.add(b);
      soapBubbles.push(b);
    }
  }

  const handToothbrush = new THREE.Group();
  handToothbrush.name = 'Hand_Toothbrush_Prop';
  handToothbrush.visible = false;
  handToothbrush.userData.noSnow = true;
  {
    const handleM = new THREE.MeshStandardMaterial({ color: 0x5bb2f2, roughness: 0.42 });
    const bristleM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.016), handleM);
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.024), bristleM);
    br.position.set(0, 0.064, 0.012);
    handToothbrush.add(h, br);
    handToothbrush.position.set(0, -0.02, 0.06);
    handToothbrush.rotation.set(1.25, 0, -0.35);
    handToothbrush.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noSnow = true; } });
    if (limbs.handSlotR) limbs.handSlotR.add(handToothbrush);
    else root.add(handToothbrush);
  }

  root.add(guitar, notes, sleepFx, petHearts, smokeFx, flyFx, dizzyFx, poundFx, sparklerFx, bouquetPetalsFx, laughFx, wishLantern, handEmojiBook, handEmojiNoodleBowl, handEmojiHeart, handPhone);
  limbs.upperBody.add(root);
  if (limbs.bodyRoot) limbs.bodyRoot.add(poundGroundFx, handBasketball, footSoccerBall, privacyMosaicFx, showerWaterFx, soapBubblesFx);
  limbs._actionProps = {
    root, guitar, notes, noteMeshes, sleepFx, zzzMeshes, petHearts, heartMeshes,
    smokeFx, cig, smokePuffs, flyFx, flyRing, flyAura, flySparks, dizzyFx, dizzyStars,
    poundFx, poundGroundFx, poundPuddle, poundTearCols, poundDusts, poundTears, refRedCard, handSnowball, handShovel,
    handSparkler, spTip, sparklerFx, sparklerDots, handBouquet, bouquetPetalsFx, bouquetPetals, laughFx, laughSparks,
    handPolaroid, polaroidFlash, polaroidPrint, wishLantern, wlFlame, handStudyPen,
    handEmojiBook, handEmojiCoffee, handEmojiNoodleBowl, handEmojiChopsticks, handEmojiHeart, handPhone,
    handBasketball, footSoccerBall,
    privacyMosaicFx, mosaicBlocks, showerWaterFx, showerDrops, showerSteams, soapBubblesFx, soapBubbles, handToothbrush,
    _emojiPropsActive: false, _emojiOwnsPolaroid: false,
  };
  return limbs._actionProps;
}

function hideActionProps(limbs) {
  const ap = limbs?._actionProps;
  if (!ap) return;
  ap.guitar.visible = false;
  ap.notes.visible = false;
  ap.sleepFx.visible = false;
  if (ap.petHearts) ap.petHearts.visible = false;
  if (ap.smokeFx) ap.smokeFx.visible = false;
  if (ap.cig) ap.cig.visible = false;
  if (ap.flyFx) ap.flyFx.visible = false;
  if (ap.dizzyFx) ap.dizzyFx.visible = false;
  if (ap.poundFx) ap.poundFx.visible = false;
  if (ap.poundGroundFx) ap.poundGroundFx.visible = false;
  if (ap.refRedCard) ap.refRedCard.visible = false;
  if (ap.handSnowball) ap.handSnowball.visible = false;
  if (ap.handShovel) ap.handShovel.visible = false;
  if (ap.handSparkler) ap.handSparkler.visible = false;
  if (ap.sparklerFx) ap.sparklerFx.visible = false;
  if (ap.handBouquet) ap.handBouquet.visible = false;
  if (ap.bouquetPetalsFx) ap.bouquetPetalsFx.visible = false;
  if (ap.laughFx) ap.laughFx.visible = false;
  if (ap.handPolaroid) ap.handPolaroid.visible = false;
  if (ap.polaroidFlash) ap.polaroidFlash.visible = false;
  if (ap.polaroidPrint) ap.polaroidPrint.visible = false;
  if (ap.wishLantern) ap.wishLantern.visible = false;
  if (ap.handStudyPen) ap.handStudyPen.visible = false;
  if (ap.handEmojiBook) ap.handEmojiBook.visible = false;
  if (ap.handEmojiCoffee) ap.handEmojiCoffee.visible = false;
  if (ap.handEmojiNoodleBowl) ap.handEmojiNoodleBowl.visible = false;
  if (ap.handEmojiChopsticks) ap.handEmojiChopsticks.visible = false;
  if (ap.handEmojiHeart) ap.handEmojiHeart.visible = false;
  if (ap.handPhone) ap.handPhone.visible = false;
  if (ap.handBasketball) ap.handBasketball.visible = false;
  if (ap.footSoccerBall) ap.footSoccerBall.visible = false;
  if (ap.privacyMosaicFx) ap.privacyMosaicFx.visible = false;
  if (ap.showerWaterFx) ap.showerWaterFx.visible = false;
  if (ap.soapBubblesFx) ap.soapBubblesFx.visible = false;
  if (ap.handToothbrush) ap.handToothbrush.visible = false;
  ap._emojiPropsActive = false;
  ap._emojiOwnsPolaroid = false;
}

let _skateBladeAssets = null;
function getSkateBladeAssets() {
  if (_skateBladeAssets) return _skateBladeAssets;
  const steelM = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.28, metalness: 0.65 });
  steelM.userData.noSnow = true;
  const mountM = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.72, metalness: 0.25 });
  mountM.userData.noSnow = true;
  _skateBladeAssets = {
    steelM,
    mountM,
    bladeGeo: new THREE.BoxGeometry(0.45 * U, 0.52 * U, 4.95 * U),
    tipGeo: new THREE.BoxGeometry(0.45 * U, 0.45 * U, 0.65 * U),
    postGeo: new THREE.BoxGeometry(0.55 * U, 0.55 * U, 0.55 * U),
  };
  return _skateBladeAssets;
}

export function setIceSkatesVisible(limbs, visible) {
  if (!limbs || !limbs.shinL || !limbs.shinR) return;
  let pair = limbs._iceSkates;
  if (!visible) {
    if (pair) {
      pair.L.visible = false;
      pair.R.visible = false;
    }
    return;
  }
  if (!pair) {
    const S = getSkateBladeAssets();
    const mkBlade = () => {
      const g = new THREE.Group();
      g.name = 'Ice_Skate_Blade';
      g.userData.noSnow = true;
      const runner = new THREE.Mesh(S.bladeGeo, S.steelM);
      runner.position.set(0, -6.18 * U, 0.52 * U);
      const tip = new THREE.Mesh(S.tipGeo, S.steelM);
      tip.position.set(0, -5.96 * U, 3.04 * U);
      tip.rotation.x = -0.45;
      const postF = new THREE.Mesh(S.postGeo, S.mountM);
      postF.position.set(0, -5.84 * U, 1.85 * U);
      const postB = new THREE.Mesh(S.postGeo, S.mountM);
      postB.position.set(0, -5.84 * U, -0.82 * U);
      g.add(runner, tip, postF, postB);
      return g;
    };
    const L = mkBlade();
    const R = mkBlade();
    limbs.shinL.add(L);
    limbs.shinR.add(R);
    pair = { L, R };
    limbs._iceSkates = pair;
  }
  pair.L.visible = true;
  pair.R.visible = true;
}

/**
 * 冰面滑冰姿态（推蹬蓄力 / 惯性优雅滑行 / 侧身冰刀急刹）
 */
export function applyIceSkatePose(limbs, phase = 0, speed = 0, lean = 0, isStopping = false, isCoasting = false, isSil = false) {
  if (!limbs) return;
  hideActionProps(limbs);
  if (!isSil) setIceSkatesVisible(limbs, true);
  const spdK = THREE.MathUtils.clamp(speed / 6.5, 0, 1.2);
  if (isStopping) {
    // 冰刀侧身急刹（Hockey Stop）：低重心屈膝侧切，双臂张开维持平衡
    limbs.bodyRoot.position.set(0, -0.06, 0);
    limbs.bodyRoot.rotation.set(0, 0.58, THREE.MathUtils.clamp(lean * 0.9 - 0.24, -0.38, 0.38));
    limbs.upperBody.rotation.set(0.26, -0.22, 0.08);
    limbs.headGroup.rotation.set(-0.08, -0.34, -0.08);
    limbs.legL.rotation.set(-0.34, 0.14, -0.20);
    limbs.legR.rotation.set(-0.26, -0.10, 0.24);
    limbs.shinL.rotation.set(0.68, 0, 0);
    limbs.shinR.rotation.set(0.62, 0, 0);
    limbs.armL.rotation.set(-0.32, 0, -0.95);
    limbs.armR.rotation.set(-0.48, 0, 0.88);
    limbs.forearmL.rotation.set(-0.28, 0, 0);
    limbs.forearmR.rotation.set(-0.34, 0, 0);
    return;
  }
  if (isCoasting && speed > 0.35) {
    // 松键惯性滑行：花滑单脚微抬/双臂舒展优雅滑翔，身体顺弧线轻倾
    const sway = Math.sin(phase * 0.65) * 0.06;
    limbs.bodyRoot.position.set(0, 0.015, 0);
    limbs.bodyRoot.rotation.set(0, 0, THREE.MathUtils.clamp(lean, -0.34, 0.34));
    limbs.upperBody.rotation.set(0.16 + spdK * 0.08, sway, lean * 0.28);
    limbs.headGroup.rotation.set(-0.08, -sway * 0.8, -lean * 0.32);
    limbs.legL.rotation.set(-0.24, 0.06, -0.06);
    limbs.shinL.rotation.set(0.42, 0, 0);
    limbs.legR.rotation.set(0.42 * Math.min(1, spdK), -0.14, 0.14);
    limbs.shinR.rotation.set(0.32, 0, 0);
    limbs.armL.rotation.set(-0.22, 0.12, -0.82 - spdK * 0.14);
    limbs.armR.rotation.set(-0.18, -0.12, 0.78 + spdK * 0.14);
    limbs.forearmL.rotation.set(-0.22, 0, 0);
    limbs.forearmR.rotation.set(-0.20, 0, 0);
    return;
  }
  if (speed < 0.30) {
    // 冰面微屈膝准备站姿
    limbs.bodyRoot.position.set(0, 0.02, 0);
    limbs.bodyRoot.rotation.set(0, 0, 0);
    limbs.upperBody.rotation.set(0.06, 0, 0);
    limbs.headGroup.rotation.set(0, 0, 0);
    limbs.legL.rotation.set(-0.10, 0.10, -0.06);
    limbs.legR.rotation.set(-0.10, -0.10, 0.06);
    limbs.shinL.rotation.set(0.18, 0, 0);
    limbs.shinR.rotation.set(0.18, 0, 0);
    limbs.armL.rotation.set(-0.08, 0, -0.18);
    limbs.armR.rotation.set(-0.08, 0, 0.18);
    limbs.forearmL.rotation.set(-0.22, 0, 0);
    limbs.forearmR.rotation.set(-0.22, 0, 0);
    return;
  }
  // 主动推蹬滑行：经典冰刀左右外八推冰节奏 + 流畅摆臂 + 转弯压弯倾角
  const stride = Math.sin(phase);
  const pushL = Math.max(0, stride);
  const pushR = Math.max(0, -stride);
  const bob = Math.abs(stride) * 0.032 * spdK;
  limbs.bodyRoot.position.set(0, 0.01 - bob, 0);
  limbs.bodyRoot.rotation.set(0, stride * 0.08, THREE.MathUtils.clamp(lean + stride * 0.08 * spdK, -0.36, 0.36));
  limbs.upperBody.rotation.set(0.24 + spdK * 0.12, -stride * 0.18, lean * 0.24);
  limbs.headGroup.rotation.set(-0.14, stride * 0.14, -lean * 0.25);
  limbs.legL.rotation.set(-0.26 + pushL * 0.56, 0.12, -0.08 - pushL * 0.30);
  limbs.legR.rotation.set(-0.26 + pushR * 0.56, -0.12, 0.08 + pushR * 0.30);
  limbs.shinL.rotation.set(0.46 - pushL * 0.18, 0, 0);
  limbs.shinR.rotation.set(0.46 - pushR * 0.18, 0, 0);
  limbs.armL.rotation.set(-0.28 - stride * 0.62 * spdK, 0, -0.38 - pushR * 0.34);
  limbs.armR.rotation.set(-0.28 + stride * 0.62 * spdK, 0, 0.38 + pushL * 0.34);
  limbs.forearmL.rotation.set(-0.42 - Math.max(0, -stride) * 0.30, 0, 0);
  limbs.forearmR.rotation.set(-0.42 - Math.max(0, stride) * 0.30, 0, 0);
}

// 通用姿态辅助函数
export function applyStridePose(limbs, phase, amp = 0.78, isRunning = false, opts = null) {
  hideActionProps(limbs);
  // 干脆利落的像素小人步态：散步约 ±35° 轻快自然、奔跑约 ±54° 充满冲刺动感与利落折膝
  const maxSwing = isRunning ? Math.min(0.96, amp * 1.06) : Math.min(0.64, amp * 0.88);
  const sw = Math.sin(phase) * maxSwing;
  const kneeScale = Math.min(1.08, amp / 0.54);
  const baseKnee = isRunning ? 0.14 : 0.04;
  const kneeL = baseKnee + Math.max(0, -Math.cos(phase)) * (isRunning ? 1.12 : 0.68) * kneeScale;
  const kneeR = baseKnee + Math.max(0,  Math.cos(phase)) * (isRunning ? 1.12 : 0.68) * kneeScale;
  limbs.legL.rotation.set(sw, 0, 0);
  limbs.legR.rotation.set(-sw, 0, 0);
  limbs.shinL.rotation.set(kneeL, 0, 0);
  limbs.shinR.rotation.set(kneeR, 0, 0);

  const elbowBend = isRunning ? -1.36 : -0.58;
  limbs.armL.rotation.set(-sw * 0.90, 0, -0.045);
  limbs.armR.rotation.set(sw * 0.90, 0, 0.045);
  limbs.forearmL.rotation.set(elbowBend - Math.max(0, sw) * 0.24, 0, 0);
  limbs.forearmR.rotation.set(elbowBend - Math.max(0, -sw) * 0.24, 0, 0);
  limbs.upperBody.position.y = Number.isFinite(limbs._baseUpperBodyY) ? limbs._baseUpperBodyY : (11.6 * U);
  limbs.upperBody.rotation.set(isRunning ? 0.19 : (amp > 0.05 ? 0.055 : 0), Math.sin(phase) * (isRunning ? 0.075 : 0.04), 0);
  limbs.headGroup.rotation.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.bodyRoot.position.x = 0;
  limbs.bodyRoot.position.z = 0;

  // 反解双脚鞋底最底角（鞋底 y=-5.8U、后跟 z=-1.6U、前尖 z=+2.5U，bodyRoot.scale.y=0.94）的精确垂距：
  // 步行时保证支撑脚鞋底严丝合缝贴合 y=0.000m（跨步落脚微沉、单腿直立过中线最高），跑步时仅叠加 2.6cm 轻快蹬离腾空
  if (amp > 0.05) {
    const aL = sw + kneeL;
    const aR = -sw + kneeR;
    const reachL = 5.8 * U * (Math.cos(sw)  + Math.cos(aL)) + Math.max(-1.6 * U * Math.sin(aL), 2.5 * U * Math.sin(aL));
    const reachR = 5.8 * U * (Math.cos(-sw) + Math.cos(aR)) + Math.max(-1.6 * U * Math.sin(aR), 2.5 * U * Math.sin(aR));
    const maxReach = Math.max(reachL, reachR);
    const legRY = limbs._bodyDNA?.legRatio || 1.0;
    const rootSY = limbs.bodyRoot?.scale?.y || 0.94;
    const groundYOff = (maxReach - 11.6 * U) * legRY * rootSY;
    const runFlight = isRunning ? Math.pow(Math.abs(Math.sin(phase)), 2.2) * 0.026 : 0;
    limbs.bodyRoot.position.y = groundYOff + runFlight;
    enhanceStridePose(limbs, phase, amp, isRunning, opts);
  } else {
    limbs.bodyRoot.position.y = 0;
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const fl = Math.sin(phase * 1.5) * (isRunning ? 0.38 : 0.16);
    limbs.bandTailL.rotation.set(-0.20 + fl, -0.22 + fl * 0.4, 0);
    limbs.bandTailR.rotation.set(-0.32 - fl, 0.22 - fl * 0.4, 0);
  }
}

export function resetNeutralPose(limbs) {
  hideActionProps(limbs);
  // 极简干净直垂站姿（零倒三角、零外撇内扣、严丝合缝还原像素块小人干净轮廓）
  limbs.bodyRoot.position.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.upperBody.position.y = Number.isFinite(limbs._baseUpperBodyY) ? limbs._baseUpperBodyY : (11.6 * U);
  limbs.upperBody.rotation.set(0, 0, 0);
  limbs.headGroup.rotation.set(0, 0, 0);
  limbs.legL.rotation.set(0, 0, 0);
  limbs.legR.rotation.set(0, 0, 0);
  limbs.shinL.rotation.set(0, 0, 0);
  limbs.shinR.rotation.set(0, 0, 0);
  limbs.armL.rotation.set(0, 0, 0);
  limbs.armR.rotation.set(0, 0, 0);
  limbs.forearmL.rotation.set(0, 0, 0);
  limbs.forearmR.rotation.set(0, 0, 0);
}

/**
 * 为任意 3D 方块小人应用丰富的交互动作姿态（坐下 / 表演弹吉他 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平）
 * 支持主角、树影轮廓、社区角色与多人联机好友 100% 同步。
 */
export function applyActionPose(limbs, actionId, t = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);
  const act = String(actionId || '').trim().toLowerCase();
  if (!act) return;
  const isSil = Boolean(opts?.isSilhouette);
  const seatMode = opts?.seatMode || '';

  if (applyFeelingActionPose(limbs, act, t, opts)) return;

  switch (act) {
    case 'sit': {
      // 坐下：松弛自然的坐姿（彻底告别悬空握方向盘感）——高脚吧椅(+0.20)、钢琴凳(-0.02+弹琴音符)、软沙发(-0.08)、公园长椅/课桌(-0.12)、豆袋(-0.18)、草地闲坐(-0.515)
      const breath = Math.sin(t * 1.9) * 0.022;
      const lookY = Math.sin(t * 0.72) * 0.14;
      const sway = Math.sin(t * 1.6) * 0.045;
      if (seatMode === 'barstool') {
        limbs.bodyRoot.position.set(0, 0.20, 0.02);
        limbs.legL.rotation.set(-1.32, 0.07, -0.02);
        limbs.legR.rotation.set(-1.30, -0.09, 0.03);
        limbs.shinL.rotation.set(1.44 + sway * 0.55, 0, 0);
        limbs.shinR.rotation.set(1.36 - sway * 0.45, 0, 0);
        limbs.upperBody.rotation.set(0.02 + breath * 0.6, 0, 0);
        limbs.headGroup.rotation.set(0.02 - breath * 0.4, lookY * 0.75, Math.sin(t * 0.9) * 0.025);
        // 双手自然内收轻搭在大腿面上，绝不向外悬空
        limbs.armL.rotation.set(-0.22, 0.12, 0.14);
        limbs.armR.rotation.set(-0.20, -0.12, -0.14);
        limbs.forearmL.rotation.set(-0.56, 0, 0.24);
        limbs.forearmR.rotation.set(-0.52, 0, -0.24);
      } else if (seatMode === 'piano') {
        const pL = Math.sin(t * 7.4) * 0.14;
        const pR = Math.sin(t * 9.2 + 1.1) * 0.16;
        const pSway = Math.sin(t * 2.6) * 0.06;
        limbs.bodyRoot.position.set(0, -0.02, 0.02);
        limbs.legL.rotation.set(-1.46, 0.08, 0);
        limbs.legR.rotation.set(-1.46, -0.08, 0);
        limbs.shinL.rotation.set(1.46, 0, 0);
        limbs.shinR.rotation.set(1.46, 0, 0);
        limbs.upperBody.rotation.set(0.08 + breath, 0, pSway);
        limbs.headGroup.rotation.set(0.12 - breath, pSway * 1.6, pSway * 1.3);
        limbs.armL.rotation.set(-0.92 + pL, 0.18, -0.12);
        limbs.armR.rotation.set(-0.92 + pR, -0.18, 0.12);
        limbs.forearmL.rotation.set(-0.58 - pL * 1.2, 0, 0.08);
        limbs.forearmR.rotation.set(-0.58 - pR * 1.2, 0, -0.08);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.notes) {
            ap.notes.visible = true;
            ap.notes.children.forEach((nd, i) => {
              const ph = (t * 1.05 + i * 0.34) % 1;
              nd.position.set((i - 1) * 0.24 + Math.sin(t * 2.8 + i * 1.8) * 0.09, 0.92 + ph * 0.68, 0.24 + Math.cos(t * 2.1 + i) * 0.08);
              const sc = Math.sin(ph * Math.PI) * 1.15;
              nd.scale.setScalar(Math.max(0.01, sc));
            });
          }
        }
      } else if (seatMode === 'sofa') {
        limbs.bodyRoot.position.set(0, -0.08, 0.03);
        limbs.legL.rotation.set(-1.38, 0.10, -0.03);
        limbs.legR.rotation.set(-1.34, -0.12, 0.04);
        limbs.shinL.rotation.set(1.30 + sway * 0.4, 0, 0);
        limbs.shinR.rotation.set(1.20 - sway * 0.35, 0, 0);
        limbs.upperBody.rotation.set(-0.08 + breath * 0.6, Math.sin(t * 0.5) * 0.02, 0);
        limbs.headGroup.rotation.set(0.06 - breath * 0.4, lookY * 0.72, Math.sin(t * 0.9) * 0.025);
        // 双手松弛搭在腿面/膝前，零悬空
        limbs.armL.rotation.set(-0.18, 0.14, 0.15);
        limbs.armR.rotation.set(-0.16, -0.14, -0.15);
        limbs.forearmL.rotation.set(-0.62, 0, 0.24);
        limbs.forearmR.rotation.set(-0.58, 0, -0.24);
      } else if (seatMode === 'beanbag') {
        limbs.bodyRoot.position.set(0, -0.18, 0.02);
        limbs.legL.rotation.set(-1.46, 0.16, -0.05);
        limbs.legR.rotation.set(-1.54, -0.18, 0.06);
        limbs.shinL.rotation.set(0.32 + sway * 0.35, 0, 0);
        limbs.shinR.rotation.set(0.56 - sway * 0.3, 0, 0);
        limbs.upperBody.rotation.set(-0.12 + breath * 0.6, 0, 0);
        limbs.headGroup.rotation.set(0.08 - breath * 0.4, lookY * 0.72, Math.sin(t * 0.9) * 0.025);
        limbs.armL.rotation.set(-0.14, 0.14, 0.16);
        limbs.armR.rotation.set(-0.14, -0.14, -0.16);
        limbs.forearmL.rotation.set(-0.66, 0, 0.26);
        limbs.forearmR.rotation.set(-0.62, 0, -0.26);
      } else if (seatMode === 'study_desk') {
        // 伏案自习坐姿：端正坐于木椅、微倾伏案、低头专注扫视书本 + 右手持笔流畅记笔记 + 左手压书并周期性翻页
        const cyc = t % 8.0;
        const isWriting = cyc < 4.8;
        const isTurning = cyc >= 6.5 && cyc < 7.7;
        const writeEnv = isWriting
          ? Math.min(1, cyc / 0.35) * Math.min(1, (4.8 - cyc) / 0.35)
          : 0;
        const writeWaveX = Math.sin(t * 7.8) * 0.08 * writeEnv + Math.sin(t * 3.1) * 0.04 * writeEnv;
        const writeWaveZ = Math.cos(t * 6.2) * 0.09 * writeEnv;
        const turnU = isTurning ? Math.sin(((cyc - 6.5) / 1.2) * Math.PI) : 0;
        const readScan = isWriting
          ? -0.05 + Math.sin(t * 1.4) * 0.07
          : Math.sin(t * 1.1) * 0.14;
        const thinkNod = !isWriting && !isTurning ? Math.max(0, Math.sin(t * 2.2)) * 0.06 : 0;

        limbs.bodyRoot.position.set(0, -0.09, 0.05);
        limbs.legL.rotation.set(-1.46, 0.05, 0);
        limbs.legR.rotation.set(-1.46, -0.05, 0);
        limbs.shinL.rotation.set(1.44, 0, 0);
        limbs.shinR.rotation.set(1.44, 0, 0);

        // 上半身微微前倾伏案，头部自然低头看书本
        limbs.upperBody.rotation.set(0.22 + breath * 0.45, Math.sin(t * 0.5) * 0.025, 0);
        limbs.headGroup.rotation.set(0.32 + thinkNod - breath * 0.3, readScan, Math.sin(t * 0.7) * 0.025);

        // 左手轻压书本左页，翻页段轻抬划弧翻页
        limbs.armL.rotation.set(-0.78 - turnU * 0.24, 0.14 + turnU * 0.26, -0.08 + turnU * 0.16);
        limbs.forearmL.rotation.set(-0.62 - turnU * 0.20, 0, 0.28 - turnU * 0.34);

        // 右手握笔前伸落于桌面笔记本，写字段有节奏地左右微动记笔记
        limbs.armR.rotation.set(-0.84 + writeWaveX * 0.7, -0.18 + writeWaveZ * 0.65, 0.08);
        limbs.forearmR.rotation.set(-0.66 - writeWaveX * 1.15, 0, -0.26 + writeWaveZ * 0.85);

        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handStudyPen) {
            ap.handStudyPen.visible = true;
          }
        }
      } else if (seatMode === 'dorm_phone') {
        // 📱 坐书桌椅刷手机：松弛坐姿微低头看亮屏手机 + 右手间歇划屏 + 小腿轻晃
        const cyc = t % 4.6;
        const scrollU = (cyc > 2.2 && cyc < 3.0) ? Math.sin(((cyc - 2.2) / 0.8) * Math.PI) : 0;
        limbs.bodyRoot.position.set(0, -0.09, 0.03);
        limbs.legL.rotation.set(-1.42, 0.06, -0.02);
        limbs.legR.rotation.set(-1.39, -0.08, 0.03);
        limbs.shinL.rotation.set(1.38 + sway * 0.32, 0, 0);
        limbs.shinR.rotation.set(1.32 - sway * 0.28, 0, 0);
        limbs.upperBody.rotation.set(0.06 + breath * 0.5, Math.sin(t * 0.55) * 0.03, Math.sin(t * 0.72) * 0.02);
        limbs.headGroup.rotation.set(0.24 - breath * 0.3, Math.sin(t * 0.85) * 0.08, Math.sin(t * 0.65) * 0.03);
        limbs.armL.rotation.set(-0.96, 0.24, 0.08);
        limbs.forearmL.rotation.set(-0.82, 0, 0.20);
        limbs.armR.rotation.set(-0.96 - scrollU * 0.06, -0.24, -0.08);
        limbs.forearmR.rotation.set(-0.84 - scrollU * 0.08, 0, -0.20);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handPhone) {
            ap.handPhone.visible = true;
            ap.handPhone.position.set(0, 0.46 + breath * 0.3, 0.40);
            ap.handPhone.rotation.set(0.78, 0, Math.sin(t * 0.8) * 0.04);
            ap.handPhone.scale.setScalar(1.08);
          }
        }
      } else if (seatMode === 'dorm_music') {
        // 🎵 坐书桌椅听歌放松：靠背微仰、脑袋跟节拍轻晃 + 小腿打拍子 + 飘出 3D 音符
        const beat = t * 4.4;
        const s1 = Math.sin(beat);
        const bounce = Math.abs(s1);
        limbs.bodyRoot.position.set(0, -0.09, 0.02);
        limbs.legL.rotation.set(-1.38, 0.07, -0.02);
        limbs.legR.rotation.set(-1.36, -0.09, 0.03);
        limbs.shinL.rotation.set(1.36, 0, 0);
        limbs.shinR.rotation.set(1.30 + Math.max(0, s1) * 0.12, 0, 0);
        limbs.upperBody.rotation.set(-0.05 + breath * 0.5, s1 * 0.08, s1 * 0.05);
        limbs.headGroup.rotation.set(bounce * 0.07 - 0.02, -s1 * 0.10, s1 * 0.13);
        limbs.armL.rotation.set(-0.34, 0.14, 0.12);
        limbs.forearmL.rotation.set(-0.68 + Math.max(0, s1) * 0.09, 0, 0.22);
        limbs.armR.rotation.set(-0.34, -0.14, -0.12);
        limbs.forearmR.rotation.set(-0.68 + Math.max(0, -s1) * 0.09, 0, -0.22);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.notes) {
            ap.notes.visible = true;
            ap.notes.children.forEach((nd, i) => {
              const ph = (t * 0.88 + i * 0.34) % 1;
              nd.position.set((i - 1) * 0.24 + Math.sin(t * 2.4 + i * 1.8) * 0.08, 0.90 + ph * 0.62, 0.18 + Math.cos(t * 2.0 + i) * 0.08);
              const sc = Math.sin(ph * Math.PI) * 1.02;
              nd.scale.setScalar(Math.max(0.01, sc));
            });
          }
        }
      } else if (seatMode === 'dorm_game') {
        // 🎮 坐书桌椅打游戏/用电脑：身体微前倾盯屏幕，左手敲键盘、右手轻移鼠标
        const tapL = Math.sin(t * 8.6) * 0.055 + Math.sin(t * 13.2) * 0.025;
        const mouseZ = Math.sin(t * 3.8) * 0.085;
        const mouseX = Math.cos(t * 5.2) * 0.04;
        limbs.bodyRoot.position.set(0, -0.09, 0.05);
        limbs.legL.rotation.set(-1.46, 0.05, 0);
        limbs.legR.rotation.set(-1.46, -0.05, 0);
        limbs.shinL.rotation.set(1.44, 0, 0);
        limbs.shinR.rotation.set(1.44, 0, 0);
        limbs.upperBody.rotation.set(0.16 + breath * 0.4, Math.sin(t * 1.2) * 0.03, Math.sin(t * 1.9) * 0.02);
        limbs.headGroup.rotation.set(0.11 - breath * 0.2, Math.sin(t * 1.3) * 0.09, Math.sin(t * 1.8) * 0.03);
        limbs.armL.rotation.set(-0.82 + tapL * 0.6, 0.16, -0.08);
        limbs.forearmL.rotation.set(-0.62 - tapL * 1.1, 0, 0.22);
        limbs.armR.rotation.set(-0.80 + mouseX, -0.18 + mouseZ * 0.65, 0.08);
        limbs.forearmR.rotation.set(-0.64 - mouseX * 0.8, 0, -0.22 + mouseZ * 0.85);
      } else if (seatMode === 'dorm_toilet') {
        // 🚽 宿舍独立卫生间如厕（坐便器上低头刷会儿手机 + 下半身经典动态像素马赛克打码！）
        const cyc = t % 4.8;
        const scrollU = (cyc > 2.0 && cyc < 2.9) ? Math.sin(((cyc - 2.0) / 0.9) * Math.PI) : 0;
        limbs.bodyRoot.position.set(0, -0.09, 0.04);
        limbs.legL.rotation.set(-1.44, 0.08, -0.03);
        limbs.legR.rotation.set(-1.44, -0.08, 0.03);
        limbs.shinL.rotation.set(1.42, 0, 0);
        limbs.shinR.rotation.set(1.42, 0, 0);
        limbs.upperBody.rotation.set(0.14 + breath * 0.45, Math.sin(t * 0.5) * 0.025, 0);
        limbs.headGroup.rotation.set(0.28 - breath * 0.25, Math.sin(t * 0.8) * 0.07, Math.sin(t * 0.6) * 0.025);
        limbs.armL.rotation.set(-0.94, 0.24, 0.08);
        limbs.forearmL.rotation.set(-0.84, 0, 0.20);
        limbs.armR.rotation.set(-0.94 - scrollU * 0.05, -0.24, -0.08);
        limbs.forearmR.rotation.set(-0.86 - scrollU * 0.07, 0, -0.20);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handPhone) {
            ap.handPhone.visible = true;
            ap.handPhone.position.set(0, 0.45 + breath * 0.25, 0.38);
            ap.handPhone.rotation.set(0.82, 0, Math.sin(t * 0.7) * 0.03);
            ap.handPhone.scale.setScalar(1.04);
          }
          if (ap && ap.privacyMosaicFx) {
            ap.privacyMosaicFx.visible = true;
            ap.privacyMosaicFx.position.set(0, 0.02, 0.14);
            ap.privacyMosaicFx.scale.set(0.96, 0.62, 1.08);
            const mats = ap.privacyMosaicFx.userData.mosaicMats || [];
            const tickStep = Math.floor(t * 5.2);
            for (let i = 0; i < ap.mosaicBlocks.length; i++) {
              const mb = ap.mosaicBlocks[i];
              const pulse = 0.92 + 0.14 * Math.sin(t * 6.5 + mb.userData.phase);
              mb.scale.setScalar(pulse);
              if (mats.length) mb.material = mats[(mb.userData.matIdx + tickStep + (i % 3)) % mats.length];
            }
          }
        }
      } else if (seatMode === 'dining_eat' || seatMode === 'barstool_eat') {
        // 🍜 食堂/餐厅入座干饭：端坐餐椅/高脚吧凳、双腿自然收拢桌下零穿模 + 左手托热面碗 + 右手拿筷子夹菜开心咀嚼
        const isHigh = seatMode === 'barstool_eat';
        const chew = Math.sin(t * 5.2);
        const scoop = Math.max(0, Math.sin(t * 2.3));
        if (isHigh) {
          limbs.bodyRoot.position.set(0, 0.20, 0.02);
          limbs.legL.rotation.set(-1.32, 0.06, -0.02);
          limbs.legR.rotation.set(-1.30, -0.08, 0.03);
          limbs.shinL.rotation.set(1.42 + sway * 0.35, 0, 0);
          limbs.shinR.rotation.set(1.36 - sway * 0.30, 0, 0);
        } else {
          limbs.bodyRoot.position.set(0, -0.09, 0.03);
          limbs.legL.rotation.set(-1.44, 0.05, 0);
          limbs.legR.rotation.set(-1.44, -0.05, 0);
          limbs.shinL.rotation.set(1.42, 0, 0);
          limbs.shinR.rotation.set(1.42, 0, 0);
        }
        limbs.upperBody.rotation.set(0.13 + breath * 0.4, 0, Math.sin(t * 1.5) * 0.025);
        limbs.headGroup.rotation.set(0.16 + chew * 0.04, Math.sin(t * 1.2) * 0.08, Math.sin(t * 2.0) * 0.04);
        limbs.armL.rotation.set(-1.05, 0.30, 0.10);
        limbs.forearmL.rotation.set(-0.76, 0, 0.12);
        limbs.armR.rotation.set(-1.30 - scoop * 0.34, -0.22, 0.08);
        limbs.forearmR.rotation.set(-0.86 - scoop * 0.28, 0, -0.14);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handEmojiNoodleBowl) {
            ap.handEmojiNoodleBowl.visible = true;
            ap.handEmojiNoodleBowl.position.set(-0.08, 0.45 + scoop * 0.008, 0.40);
            ap.handEmojiNoodleBowl.scale.setScalar(1.0);
          }
          if (ap && ap.handEmojiChopsticks) {
            ap.handEmojiChopsticks.visible = true;
            ap.handEmojiChopsticks.scale.setScalar(1.0);
          }
        }
      } else if (seatMode === 'bench' || seatMode === 'chair') {
        // 公园长椅/公共座椅松弛坐姿：双臂自然垂落并向内轻搭于大腿与膝面，绝不悬空外撇
        limbs.bodyRoot.position.set(0, -0.12, 0.03);
        limbs.legL.rotation.set(-1.38, 0.06, -0.02);
        limbs.legR.rotation.set(-1.35, -0.09, 0.04);
        limbs.shinL.rotation.set(1.36 + sway * 0.4, 0, 0);
        limbs.shinR.rotation.set(1.24 - sway * 0.3, 0, 0);
        limbs.upperBody.rotation.set(-0.04 + breath * 0.6, Math.sin(t * 0.55) * 0.02, 0);
        limbs.headGroup.rotation.set(0.04 - breath * 0.4, lookY * 0.72, Math.sin(t * 0.9) * 0.025);
        limbs.armL.rotation.set(-0.20, 0.14, 0.15);
        limbs.armR.rotation.set(-0.18, -0.14, -0.15);
        limbs.forearmL.rotation.set(-0.58, 0, 0.24);
        limbs.forearmR.rotation.set(-0.54, 0, -0.24);
      } else {
        // 草地/地面悠闲坐姿（经精确正运动学贴合）：臀腿贴地不悬空，左腿舒展、右腿屈膝竖起踩地，左手轻放左大腿面、右手自然搭在右膝盖顶，彻底告别双手悬空！
        limbs.bodyRoot.position.set(0, -0.555, 0);
        limbs.legL.rotation.set(-1.55, 0.20, -0.06);
        limbs.legR.rotation.set(-2.22, -0.14, 0.06);
        limbs.shinL.rotation.set(0.16 + sway * 0.20, 0, 0);
        limbs.shinR.rotation.set(1.66, 0, 0);
        limbs.upperBody.rotation.set(0.08 + breath * 0.45, Math.sin(t * 0.45) * 0.02, 0);
        limbs.headGroup.rotation.set(-0.04 - breath * 0.35, lookY * 0.72, Math.sin(t * 0.85) * 0.025);
        // 左手贴放左大腿面，右手肘外清、前臂自然搭在屈起的右膝盖上方（+2mm 贴合零穿模）
        limbs.armL.rotation.set(-0.24, 0.10, 0.14);
        limbs.forearmL.rotation.set(-0.54, 0, 0.22);
        limbs.armR.rotation.set(-0.42, -0.04, 0.02);
        limbs.forearmR.rotation.set(-1.08, 0, -0.28);
      }
      break;
    }

    case 'perform': {
      // 🎸 校园民谣吉他弹唱（稳健站姿零上下颠晃 + 左手 +X 顺滑切换 4 个和弦把位 + 右手 -X 民谣「下-下上-上下上」扫弦 + 像素「♪」音符）
      const sm = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
      const beatF = t * 1.92; // ~115 BPM 舒缓校园民谣节拍
      const beatInBar = beatF % 4;
      const barIdx = Math.floor(beatF / 4) % 4;
      const sway = Math.sin(beatF * Math.PI * 0.25); // 每 2 小节优雅左右微摆（全程零上下起伏）
      // 真实民谣扫弦节拍包络（D — D-U — U-D-U，手腕轻快拨弦而非机械匀速上下晃）
      const eighth = (beatF * 2) % 8;
      let strumPos = 0.25; // + = 扫下, - = 挑上
      if (eighth < 1.0) strumPos = -0.35 + 0.85 * sm(eighth / 0.55);
      else if (eighth < 2.0) strumPos = 0.50 - 0.85 * sm((eighth - 1.0) / 0.70);
      else if (eighth < 3.0) strumPos = -0.35 + 0.80 * sm((eighth - 2.0) / 0.45);
      else if (eighth < 4.0) strumPos = 0.45 - 0.78 * sm((eighth - 3.0) / 0.45);
      else if (eighth < 5.0) strumPos = -0.33; // 留白呼吸拍
      else if (eighth < 6.0) strumPos = -0.33 + 0.72 * sm((eighth - 5.0) / 0.45);
      else if (eighth < 7.0) strumPos = 0.39 - 0.76 * sm((eighth - 6.0) / 0.45);
      else strumPos = -0.37 + 0.55 * sm((eighth - 7.0) / 0.50);

      // 4 个和弦把位平滑切换（C → G → Am → F，每次换和弦有 0.45 拍顺滑移指）
      const chordPos = [0.0, 0.14, -0.10, 0.06];
      const curChord = chordPos[barIdx];
      const nextChord = chordPos[(barIdx + 1) % 4];
      const chordSlide = beatInBar > 3.55 ? sm((beatInBar - 3.55) / 0.45) : 0;
      const fretShift = curChord + (nextChord - curChord) * chordSlide;

      // 身体重心绝对平稳（y=0 零上下晃、双脚稳踩地面不屈膝颠动），仅保留上身随乐句极轻柔的左右律动
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.bodyRoot.rotation.set(0, sway * 0.05, 0);
      limbs.upperBody.rotation.set(0.05, sway * 0.05, sway * 0.025);
      // 头部平缓柔和地在指板与前方之间微移视线（取消按拍上下点头，避免视觉上下晃动）
      const lookFret = 0.03 + Math.sin(beatF * Math.PI * 0.125) * 0.035;
      limbs.headGroup.rotation.set(lookFret, 0.10 - sway * 0.07, sway * 0.035);
      // 稳健自然弹唱站姿（双腿稳踏地面，无上下屈伸）
      limbs.legL.rotation.set(-0.06, 0.08, -0.07);
      limbs.legR.rotation.set(0.08, -0.10, 0.07);
      limbs.shinL.rotation.set(0.10, 0, 0);
      limbs.shinR.rotation.set(0.08, 0, 0);
      // -X 侧（吉他音孔/琴身侧，armL）右手贴身扫弦；+X 侧（吉他琴颈侧，armR）大臂垂落屈肘 ~90° 精准托握琴颈指板并顺滑换和弦！
      limbs.armL.rotation.set(-0.56 + strumPos * 0.16, 0.34, 0.28 - strumPos * 0.06);
      limbs.forearmL.rotation.set(-1.02 + strumPos * 0.34, 0, 0.26 + strumPos * 0.10);
      limbs.armR.rotation.set(-0.18 - fretShift * 0.26, -0.04 + fretShift * 0.14, 0.06 + fretShift * 0.24);
      limbs.forearmR.rotation.set(-1.58 + fretShift * 0.18, 0, -0.04 - fretShift * 0.12);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap) {
          ap.guitar.visible = true;
          ap.guitar.position.set(-0.04, 0.24, 0.185);
          ap.guitar.rotation.set(0.08, 0.04, -0.92 + sway * 0.02);
          ap.notes.visible = true;
          ap.noteMeshes.forEach((nm, idx) => {
            const ph = (t * 0.62 + idx * 0.333) % 1;
            nm.position.set(
              0.24 + Math.sin(ph * Math.PI * 2 + idx * 1.8) * 0.14 + idx * 0.08,
              0.66 + ph * 0.72,
              0.26 + Math.cos(ph * Math.PI * 1.5 + idx) * 0.06
            );
            const sc = Math.sin(ph * Math.PI) * 1.05;
            nm.scale.setScalar(Math.max(0.01, sc));
            nm.rotation.set(0, Math.sin(t * 1.8 + idx) * 0.35, Math.sin(ph * Math.PI * 2 + idx) * 0.16);
          });
        }
      }
      break;
    }

    case 'dance': {
      // 💃 流畅 4 小节流行律动编舞（116 BPM · 全程 smoothstep 无缝衔接零瞬移跳变：
      // Bar0 轻快踏步摆臂 → Bar1 丝滑肩臂波浪 → Bar2 俏皮斜指律动 → Bar3 优雅半转展臂收尾）
      const sm = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
      const beatF = t * 1.933; // 116 BPM
      const loopB = beatF % 16; // 16 拍无缝循环（~8.28s）
      const bFrac = beatF % 1;
      const b2 = beatF * Math.PI;     // 每 2 拍一周期
      const b1 = beatF * Math.PI * 2; // 每 1 拍一周期

      // 计算 4 个小节的平滑过渡权重（每小节交界处 0.45 拍柔和渐变，彻底消除旧版硬切瞬移！）
      const segWeight = (start, end) => {
        const fade = 0.45;
        let d = loopB - start;
        if (d < -8) d += 16;
        if (d > 8) d -= 16;
        const len = end - start;
        if (d <= -fade || d >= len + fade) return 0;
        if (d < 0) return sm((d + fade) / fade);
        if (d > len) return 1 - sm((d - len) / fade);
        return 1;
      };
      const rawW = [segWeight(0, 4), segWeight(4, 8), segWeight(8, 12), segWeight(12, 16)];
      const wSum = rawW[0] + rawW[1] + rawW[2] + rawW[3] || 1;
      const w0 = rawW[0] / wSum, w1 = rawW[1] / wSum, w2 = rawW[2] / wSum, w3 = rawW[3] / wSum;

      // 真实街舞/流行舞「沉拍弹起」律动（膝盖顺拍缓冲，重心稳落地面不漂浮）
      const downBounce = Math.pow(Math.sin(bFrac * Math.PI), 1.6); // 0→1→0 每拍一次轻巧沉弹
      const sideGroove = Math.sin(b2);      // 左右重心转移
      const lagGroove = Math.sin(b2 - 0.42); // 上身滞后跟随（真实舞蹈质感核心！）
      const stepL = Math.max(0, sideGroove);
      const stepR = Math.max(0, -sideGroove);

      // 根部重心转移与柔和律动下沉
      const spinYaw = w3 * Math.sin(((loopB - 12) / 4) * Math.PI) * 0.48;
      limbs.bodyRoot.position.set(sideGroove * 0.065, -downBounce * 0.042, 0);
      limbs.bodyRoot.rotation.set(0, sideGroove * 0.16 + spinYaw, sideGroove * 0.045);

      // 躯干隔离律动 + 自信小点头（不剧烈摇晃）
      limbs.upperBody.rotation.set(
        0.04 + downBounce * 0.06,
        lagGroove * 0.18 - spinYaw * 0.35,
        -lagGroove * 0.065
      );
      const afterNod = Math.pow(Math.max(0, Math.sin(b1 - 0.5)), 2.2) * 0.07;
      limbs.headGroup.rotation.set(afterNod - 0.02, -lagGroove * 0.12, lagGroove * 0.07);

      // 轻巧踏步与膝盖弹性缓冲（告别僵硬高抬腿踏步机）
      const kneeL = 0.14 + downBounce * 0.22 + stepL * 0.32;
      const kneeR = 0.14 + downBounce * 0.22 + stepR * 0.32;
      limbs.legL.rotation.set(-0.08 - downBounce * 0.12 - stepL * 0.22, 0.06, -0.06 - stepL * 0.08);
      limbs.legR.rotation.set(-0.08 - downBounce * 0.12 - stepR * 0.22, -0.06, 0.06 + stepR * 0.08);
      limbs.shinL.rotation.set(kneeL, 0, 0);
      limbs.shinR.rotation.set(kneeR, 0, 0);

      // 4 段精细手臂编舞按权重平滑融合（aLx,aLy,aLz, fLx,fLz, aRx,aRy,aRz, fRx,fRz）
      // Bar0：轻快屈肘摆臂律动
      const b0_aLx = -0.88 + sideGroove * 0.34, b0_aLz = -0.28 - stepL * 0.16, b0_fLx = -1.05 + lagGroove * 0.26, b0_fLz = 0.26;
      const b0_aRx = -0.88 - sideGroove * 0.34, b0_aRz =  0.28 + stepR * 0.16, b0_fRx = -1.05 - lagGroove * 0.26, b0_fRz = -0.26;

      // Bar1：丝滑左右传导臂波浪（相位依次递延 armL → forearmL → armR → forearmR）
      const wv1 = Math.sin(b1), wv2 = Math.sin(b1 - 0.85), wv3 = Math.sin(b1 - 1.7), wv4 = Math.sin(b1 - 2.55);
      const b1_aLx = -1.32 + wv1 * 0.28, b1_aLz = -0.68 + wv1 * 0.26, b1_fLx = -0.78 + wv2 * 0.42, b1_fLz = 0.22;
      const b1_aRx = -1.32 + wv3 * 0.28, b1_aRz =  0.68 - wv3 * 0.26, b1_fRx = -0.78 + wv4 * 0.42, b1_fRz = -0.22;

      // Bar2：俏皮单手斜指天 + 另一手自然叉腰（左右交替，干脆利落）
      const ptR = sm((Math.sin(b2) + 1) * 0.5);
      const ptL = 1 - ptR;
      const b2_aLx = -0.42 - ptL * 1.88, b2_aLz = -0.26 - ptL * 0.30, b2_fLx = -1.12 + ptL * 0.82, b2_fLz = 0.34 - ptL * 0.24;
      const b2_aRx = -0.42 - ptR * 1.88, b2_aRz =  0.26 + ptR * 0.30, b2_fRx = -1.12 + ptR * 0.82, b2_fRz = -0.34 + ptR * 0.24;

      // Bar3：优雅展开双臂轻晃 + 末尾顺滑合掌收拍
      const openWave = Math.sin(((loopB - 12) / 4) * Math.PI);
      const b3_aLx = -1.18 - openWave * 0.52, b3_aLz = -0.42 - openWave * 0.46, b3_fLx = -0.58 + openWave * 0.28, b3_fLz = 0.12;
      const b3_aRx = -1.18 - openWave * 0.52, b3_aRz =  0.42 + openWave * 0.46, b3_fRx = -0.58 + openWave * 0.28, b3_fRz = -0.12;

      limbs.armL.rotation.set(
        w0 * b0_aLx + w1 * b1_aLx + w2 * b2_aLx + w3 * b3_aLx,
        lagGroove * 0.14,
        w0 * b0_aLz + w1 * b1_aLz + w2 * b2_aLz + w3 * b3_aLz
      );
      limbs.armR.rotation.set(
        w0 * b0_aRx + w1 * b1_aRx + w2 * b2_aRx + w3 * b3_aRx,
        -lagGroove * 0.14,
        w0 * b0_aRz + w1 * b1_aRz + w2 * b2_aRz + w3 * b3_aRz
      );
      limbs.forearmL.rotation.set(
        w0 * b0_fLx + w1 * b1_fLx + w2 * b2_fLx + w3 * b3_fLx,
        0,
        w0 * b0_fLz + w1 * b1_fLz + w2 * b2_fLz + w3 * b3_fLz
      );
      limbs.forearmR.rotation.set(
        w0 * b0_fRx + w1 * b1_fRx + w2 * b2_fRx + w3 * b3_fRx,
        0,
        w0 * b0_fRz + w1 * b1_fRz + w2 * b2_fRz + w3 * b3_fRz
      );
      break;
    }

    case 'wave': {
      // 👋 热情招手打招呼
      const w = Math.sin(t * 11.5);
      limbs.bodyRoot.position.y = Math.abs(Math.sin(t * 3.8)) * 0.02;
      limbs.upperBody.rotation.set(-0.04, -0.10, -0.06);
      limbs.headGroup.rotation.set(-0.04, 0.08, -0.13 + w * 0.04);
      limbs.armR.rotation.set(-2.65, 0, 0.32 + w * 0.22);
      limbs.forearmR.rotation.set(-0.32, 0, w * 0.42);
      limbs.armL.rotation.set(0.08, 0, -0.14);
      limbs.forearmL.rotation.set(-0.24, 0, 0);
      break;
    }

    case 'clap': {
      // 👏 鼓掌：身姿端正稳重，不摇头晃脑、不晃身子，双手在胸前清脆合掌鼓掌
      const c = Math.abs(Math.sin(t * 8.2)); // 0 = 合掌瞬间，1 = 张开
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.rotation.set(0.02, 0, 0);
      limbs.headGroup.rotation.set(0.02, 0, 0);
      limbs.armL.rotation.set(-1.12, 0.42 - c * 0.24, 0.26 - c * 0.24);
      limbs.armR.rotation.set(-1.12, -0.42 + c * 0.24, -0.26 + c * 0.24);
      limbs.forearmL.rotation.set(-0.72, 0, 0.46 - c * 0.26);
      limbs.forearmR.rotation.set(-0.72, 0, -0.46 + c * 0.26);
      break;
    }

    case 'cheer': {
      // 🎉 举双臂跳跃欢呼
      const phase = t * 6.8;
      const s = Math.sin(phase);
      const jump = Math.max(0, s);
      const crouch = Math.max(0, -s);
      limbs.bodyRoot.position.y = jump * 0.22 - crouch * 0.06;
      limbs.upperBody.rotation.set(-0.08 * jump + 0.08 * crouch, 0, Math.sin(phase * 0.5) * 0.08);
      limbs.headGroup.rotation.set(-0.18 * jump, 0, Math.sin(phase * 0.5) * 0.08);
      limbs.armL.rotation.set(-2.72 + crouch * 0.55, 0, -0.34 - jump * 0.14);
      limbs.armR.rotation.set(-2.72 + crouch * 0.55, 0,  0.34 + jump * 0.14);
      limbs.forearmL.rotation.set(-0.22 - crouch * 0.35, 0, 0);
      limbs.forearmR.rotation.set(-0.22 - crouch * 0.35, 0, 0);
      limbs.legL.rotation.set(-0.32 * crouch - 0.18 * jump, 0, -0.08 * jump);
      limbs.legR.rotation.set(-0.32 * crouch - 0.18 * jump, 0,  0.08 * jump);
      limbs.shinL.rotation.set(0.62 * crouch + 0.38 * jump, 0, 0);
      limbs.shinR.rotation.set(0.62 * crouch + 0.38 * jump, 0, 0);
      break;
    }

    case 'bow': {
      // 🙇 礼貌谢幕深鞠躬（缓入 -> 停顿 -> 缓起）
      const dur = 2.6;
      const p = Math.max(0, Math.min(1, t / dur));
      let bend = 0;
      if (p < 0.28) bend = Math.sin((p / 0.28) * Math.PI * 0.5);
      else if (p < 0.70) bend = 1.0;
      else bend = Math.cos(((p - 0.70) / 0.30) * Math.PI * 0.5);
      limbs.upperBody.rotation.set(bend * 0.82, 0, 0);
      limbs.headGroup.rotation.set(bend * 0.24, 0, 0);
      limbs.armL.rotation.set(bend * 0.22, 0, -0.06);
      limbs.armR.rotation.set(bend * 0.22, 0,  0.06);
      limbs.forearmL.rotation.set(-bend * 0.20, 0, 0);
      limbs.forearmR.rotation.set(-bend * 0.20, 0, 0);
      break;
    }

    case 'pet_cat': {
      // 🤚 蹲下温柔摸猫/撸宠姿势（平滑下蹲 -> 身体前倾看猫 -> 右手伸出轻柔来回抚摸 -> 飘浮体素小爱心 -> 起身）
      const dur = 3.4;
      const p = Math.max(0, Math.min(1, t / dur));
      let c = 1;
      if (p < 0.12) c = Math.sin((p / 0.12) * Math.PI * 0.5);
      else if (p > 0.86) c = Math.cos(((p - 0.86) / 0.14) * Math.PI * 0.5);
      const stroke = Math.sin(t * 7.2);
      const stroke2 = Math.cos(t * 7.2);
      const isFeed = seatMode === 'feed';

      limbs.bodyRoot.position.set(0, -0.34 * c, 0.06 * c);
      // 半跪/蹲姿双腿自然弯折贴地
      limbs.legL.rotation.set(-1.18 * c, 0.14 * c, -0.08 * c);
      limbs.shinL.rotation.set(1.88 * c, 0, 0);
      limbs.legR.rotation.set(-0.98 * c, -0.14 * c, 0.08 * c);
      limbs.shinR.rotation.set(1.74 * c, 0, 0);
      // 上身温柔前倾、低头微笑看猫
      limbs.upperBody.rotation.set((0.48 + stroke2 * 0.03) * c, -0.06 * c, stroke * 0.03 * c);
      limbs.headGroup.rotation.set((0.30 + stroke2 * 0.04) * c, stroke * 0.06 * c, (0.14 + stroke * 0.05) * c);

      if (isFeed) {
        // 喂粮/喂水：双手轻捧向前递出小零食/水碗
        limbs.armL.rotation.set((-1.08 + stroke * 0.10) * c, 0.22 * c, 0.14 * c);
        limbs.forearmL.rotation.set((-0.56 - stroke * 0.08) * c, 0, 0.14 * c);
        limbs.armR.rotation.set((-1.08 - stroke * 0.10) * c, -0.22 * c, -0.14 * c);
        limbs.forearmR.rotation.set((-0.56 + stroke * 0.08) * c, 0, -0.14 * c);
      } else {
        // 摸猫/撸狗：左手轻撑膝盖，右手伸出朝前方宠物头顶/背部有节奏地来回轻抚！
        limbs.armL.rotation.set(-0.54 * c, 0.14 * c, -0.18 * c);
        limbs.forearmL.rotation.set(-0.68 * c, 0, 0.12 * c);
        limbs.armR.rotation.set((-1.18 + stroke * 0.22) * c, -0.16 * c, (-0.10 + stroke2 * 0.07) * c);
        limbs.forearmR.rotation.set((-0.44 - stroke * 0.26) * c, 0, -0.08 * c);
      }

      if (!isSil && c > 0.4) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.petHearts) {
          ap.petHearts.visible = true;
          ap.heartMeshes.forEach((hm, idx) => {
            hm.visible = true;
            const ph = (t * 0.85 + idx * 0.33) % 1;
            hm.position.set(
              0.08 + Math.sin(t * 3.2 + idx * 2.1) * 0.18,
              0.24 + ph * 0.64,
              0.46 + Math.cos(t * 2.5 + idx) * 0.10
            );
            const sc = Math.sin(ph * Math.PI) * c * (1.32 + (idx === 0 ? 0.25 : 0));
            hm.scale.setScalar(Math.max(0.01, sc));
            hm.rotation.set(0, t * 1.8 + idx, Math.sin(t * 4 + idx) * 0.18);
          });
        }
      }
      break;
    }

    case 'sleep': {
      // 🛏️ 床铺/草坪躺卧多姿态：
      // - seatMode === 'bed_phone'：清醒躺床上刷手机（举起亮屏手机 + 翘腿轻晃，无 Zzz）
      // - seatMode === 'bed_music'：清醒躺床上听歌放空（单手枕头 + 脚打拍子 + 音符向上飘，无 Zzz）
      // - 默认：安心睡觉（双手枕脑后 + 呼吸 + Zzz 粒子）
      const breath = Math.sin(t * 1.8) * 0.015;
      limbs.bodyRoot.position.set(0, 0.185 + breath * 0.4, 0.44);
      limbs.bodyRoot.rotation.set(-Math.PI * 0.5, 0, 0);
      if (seatMode === 'bed_phone') {
        const cyc = t % 4.8;
        const scrollU = (cyc > 2.4 && cyc < 3.2) ? Math.sin(((cyc - 2.4) / 0.8) * Math.PI) : 0;
        limbs.upperBody.rotation.set(breath * 0.8, 0, 0);
        limbs.headGroup.rotation.set(0.26, Math.sin(t * 0.7) * 0.06, Math.sin(t * 0.5) * 0.03);
        limbs.armL.rotation.set(-1.36, 0.22, 0.08);
        limbs.forearmL.rotation.set(-0.62, 0, 0.22);
        limbs.armR.rotation.set(-1.36 - scrollU * 0.05, -0.22, -0.08);
        limbs.forearmR.rotation.set(-0.64 - scrollU * 0.06, 0, -0.22);
        limbs.legL.rotation.set(0.05, 0.07, -0.06);
        limbs.shinL.rotation.set(0.08, 0, 0);
        limbs.legR.rotation.set(-0.46, -0.06, 0.05);
        limbs.shinR.rotation.set(0.86 + Math.sin(t * 1.7) * 0.06, 0, 0);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handPhone) {
            ap.handPhone.visible = true;
            ap.handPhone.position.set(0, 0.60, 0.44 + breath * 0.25);
            ap.handPhone.rotation.set(0.58, 0, Math.sin(t * 0.7) * 0.04);
            ap.handPhone.scale.setScalar(1.12);
          }
        }
      } else if (seatMode === 'bed_music') {
        const beat = t * 4.2;
        const s1 = Math.sin(beat);
        limbs.upperBody.rotation.set(breath * 0.8, 0, s1 * 0.025);
        limbs.headGroup.rotation.set(0.14 + Math.abs(s1) * 0.04, s1 * 0.10, 0.08 + s1 * 0.07);
        limbs.armL.rotation.set(-2.50, 0, -0.44);
        limbs.forearmL.rotation.set(-1.10, 0, 0.26);
        limbs.armR.rotation.set(-0.65, -0.18, 0.12);
        limbs.forearmR.rotation.set(-1.12 + s1 * 0.10, 0, -0.28);
        limbs.legL.rotation.set(0.04, 0.08, -0.08);
        limbs.shinL.rotation.set(0.06, 0, 0);
        limbs.legR.rotation.set(-0.44, -0.06, 0.05);
        limbs.shinR.rotation.set(0.84 + s1 * 0.08, 0, 0);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.notes) {
            ap.notes.visible = true;
            ap.notes.children.forEach((nd, i) => {
              const ph = (t * 0.78 + i * 0.34) % 1;
              // 仰躺局部空间中 +Z 朝向天空，音符从枕边悠闲向上飘起
              nd.position.set((i - 1) * 0.22 + Math.sin(t * 2.2 + i * 1.7) * 0.08, 0.72 + Math.cos(t * 1.8 + i) * 0.06, 0.28 + ph * 0.56);
              const sc = Math.sin(ph * Math.PI) * 1.02;
              nd.scale.setScalar(Math.max(0.01, sc));
            });
          }
        }
      } else {
        limbs.upperBody.rotation.set(breath, 0, 0);
        limbs.headGroup.rotation.set(0.14, Math.sin(t * 0.7) * 0.08, 0.12);
        limbs.armL.rotation.set(-2.55, 0, -0.46);
        limbs.armR.rotation.set(-2.55, 0,  0.46);
        limbs.forearmL.rotation.set(-1.12, 0, 0.28);
        limbs.forearmR.rotation.set(-1.12, 0, -0.28);
        limbs.legL.rotation.set(0.04, 0.06, -0.05);
        limbs.shinL.rotation.set(0.08, 0, 0);
        limbs.legR.rotation.set(-0.18, -0.05, 0.04);
        limbs.shinR.rotation.set(0.30, 0, 0);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap) {
            ap.sleepFx.visible = true;
            ap.zzzMeshes.forEach((zm, idx) => {
              const ph = (t * 0.45 + idx * 0.5) % 1;
              // 在仰躺后的 upperBody 局部空间中，+Z 朝向天空！
              zm.position.set(0.18 + ph * 0.22, 0.72 + Math.sin(t * 2 + idx) * 0.06, 0.24 + ph * 0.55);
              const sc = Math.sin(ph * Math.PI) * (0.75 + idx * 0.35);
              zm.scale.setScalar(Math.max(0.01, sc));
              zm.rotation.set(0, 0, t * 0.8 + idx);
            });
          }
        }
      }
      break;
    }

    case 'smoke': {
      // 🚬 10 秒不可打断吸烟动作（间歇抬手抽一口 + 吐烟圈上升粒子）
      const puffCycle = (t * 0.42) % 1;
      const inhale = puffCycle < 0.35
        ? Math.sin((puffCycle / 0.35) * Math.PI)
        : 0;
      limbs.bodyRoot.position.set(0, Math.sin(t * 2.0) * 0.012, 0);
      limbs.upperBody.rotation.set(-0.06 - inhale * 0.05, -0.08, 0.04);
      limbs.headGroup.rotation.set(-0.08 * inhale, 0.08, 0.04);
      limbs.armL.rotation.set(0.14, 0, -0.18);
      limbs.forearmL.rotation.set(-0.36, 0, 0.14);
      limbs.armR.rotation.set(-0.85 - inhale * 0.62, -0.22 - inhale * 0.18, 0.14 - inhale * 0.10);
      limbs.forearmR.rotation.set(-0.85 - inhale * 0.55, 0, -0.18);
      limbs.legL.rotation.set(-0.06, 0.06, -0.05);
      limbs.legR.rotation.set(0.08, -0.06, 0.05);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.smokeFx) {
          ap.smokeFx.visible = true;
          ap.cig.visible = true;
          let emberX = 0.12, emberY = 0.56, emberZ = 0.34;
          if (limbs.handSlotR && ap.cig.parent === limbs.handSlotR) {
            // 滤嘴精准夹在指尖端面，垂手伸出时烟身向前上方自然伸出指外、抬手抽烟时顺势送至嘴边且燃头朝前
            ap.cig.position.set(-0.012, -0.042, 0.012);
            ap.cig.rotation.set(1.28 + inhale * 1.66, 0.24 - inhale * 0.32, 0);
            limbs.armR.updateMatrix();
            limbs.forearmR.updateMatrix();
            limbs.handSlotR.updateMatrix();
            ap.cig.updateMatrix();
            const ep = (ap._emberPos || (ap._emberPos = new THREE.Vector3())).set(0, 0, 0.165)
              .applyMatrix4(ap.cig.matrix)
              .applyMatrix4(limbs.handSlotR.matrix)
              .applyMatrix4(limbs.forearmR.matrix)
              .applyMatrix4(limbs.armR.matrix);
            emberX = ep.x; emberY = ep.y; emberZ = ep.z;
          } else {
            ap.cig.position.set(0.14 - inhale * 0.11, 0.44 + inhale * 0.24, 0.25 + inhale * 0.04);
            ap.cig.rotation.set(-0.18 + inhale * 0.22, -0.25, 0);
          }
          ap.smokePuffs.forEach((pf, idx) => {
            const ph = (t * 0.55 + idx * 0.25) % 1;
            pf.position.set(
              emberX + Math.sin(t * 2.4 + idx * 1.7) * 0.055 + ph * 0.09,
              emberY + 0.03 + ph * 0.68,
              emberZ + ph * 0.11
            );
            const sc = (0.42 + ph * 1.05) * Math.sin(ph * Math.PI);
            pf.scale.setScalar(Math.max(0.01, sc));
            pf.rotation.set(t * 0.9 + idx, t * 1.2, 0);
          });
        }
      }
      break;
    }

    case 'fly': {
      // 🪽 金名起飞悬浮 / 滑翔姿态（前倾滑翔 + 双臂舒展 + 金色气流光环）
      const bob = Math.sin(t * 3.8) * 0.07;
      const bank = Math.sin(t * 2.1) * 0.05;
      limbs.bodyRoot.position.set(0, 0.16 + bob, 0);
      limbs.bodyRoot.rotation.set(0.28, 0, bank);
      limbs.upperBody.rotation.set(0.16, 0, 0);
      limbs.headGroup.rotation.set(-0.34, 0, -bank * 0.6);
      limbs.armL.rotation.set(-0.42, 0, -0.68 + Math.sin(t * 4.5) * 0.08);
      limbs.armR.rotation.set(-0.42, 0,  0.68 - Math.sin(t * 4.5) * 0.08);
      limbs.forearmL.rotation.set(-0.22, 0, 0);
      limbs.forearmR.rotation.set(-0.22, 0, 0);
      limbs.legL.rotation.set(0.22 + Math.sin(t * 3.4) * 0.08, 0, -0.06);
      limbs.legR.rotation.set(0.32 - Math.sin(t * 3.4) * 0.08, 0,  0.06);
      limbs.shinL.rotation.set(0.26, 0, 0);
      limbs.shinR.rotation.set(0.42, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.flyFx) {
          ap.flyFx.visible = true;
          const A = getActionPropAssets();
          if (A.flyRainbowTex) A.flyRainbowTex.offset.x = (t * 0.55) % 1;
          if (A.flyRainbowAuraTex) A.flyRainbowAuraTex.offset.x = (1 - (t * 0.38) % 1);
          ap.flyRing.rotation.set(Math.PI * 0.5 + Math.sin(t * 2.2) * 0.14, Math.cos(t * 1.9) * 0.10, t * 2.1);
          ap.flyRing.scale.setScalar(0.96 + Math.sin(t * 4.4) * 0.06);
          if (ap.flyAura) {
            ap.flyAura.rotation.set(Math.PI * 0.5 - Math.sin(t * 2.0) * 0.16, -Math.cos(t * 1.7) * 0.12, -t * 1.45);
            ap.flyAura.scale.setScalar(1.0 + Math.cos(t * 3.8) * 0.09);
          }
          ap.flySparks.forEach((sp, idx) => {
            const ang = t * 2.9 + idx * ((Math.PI * 2) / 7);
            const r = 0.42 + Math.sin(t * 3.4 + idx * 1.3) * 0.06;
            sp.position.set(
              Math.cos(ang) * r,
              Math.sin(t * 3.6 + idx * 0.9) * 0.11,
              Math.sin(ang) * r
            );
            sp.rotation.set(t * 2.5 + idx, t * 3.1, 0);
            sp.scale.setScalar(0.65 + Math.sin(t * 5.8 + idx * 1.1) * 0.35);
          });
        }
      }
      break;
    }

    case 'faint': {
      // 💫 高空坠落超 2 层昏倒 5 秒（平躺僵直 + 头顶高速旋转 3 枚眩晕金星）
      const wob = Math.sin(t * 7.5) * 0.09;
      limbs.bodyRoot.position.set(0, 0.18, 0.44);
      limbs.bodyRoot.rotation.set(-Math.PI * 0.5, 0, 0.06);
      limbs.upperBody.rotation.set(0, 0, wob * 0.3);
      limbs.headGroup.rotation.set(0.18, wob, wob * 1.4);
      limbs.armL.rotation.set(-0.35, 0, -0.95);
      limbs.armR.rotation.set(-0.45, 0,  0.98);
      limbs.forearmL.rotation.set(-0.28, 0, -0.16);
      limbs.forearmR.rotation.set(-0.24, 0,  0.18);
      limbs.legL.rotation.set(0.08, 0.14, -0.16);
      limbs.legR.rotation.set(-0.06, -0.14, 0.18);
      limbs.shinL.rotation.set(0.22, 0, 0);
      limbs.shinR.rotation.set(0.18, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.dizzyFx) {
          ap.dizzyFx.visible = true;
          ap.dizzyStars.forEach((st, idx) => {
            const ang = t * 5.8 + idx * (Math.PI * 2 / 3);
            // 仰躺后 upperBody 局部空间中 +Z 指向正上方天空，+Y 指向头顶前方
            st.position.set(Math.cos(ang) * 0.26, 0.86 + Math.sin(ang) * 0.10, 0.38 + Math.sin(t * 4 + idx) * 0.04);
            st.rotation.set(t * 5, t * 7, 0);
          });
        }
      }
      break;
    }

    case 'pound': {
      // 👊 经典「我恨！」+「跪地痛哭流泪成河」orz 捶地表情包（搞笑节奏：慢蓄力高举停顿半拍 → 啪！极速猛砸 → 震颤余波）
      const cyc = (t * 1.32) % 1; // 约 0.76s 一下，蓄力-顿挫-猛砸-哆嗦极具喜剧节奏感
      let lift = 0;
      let slamImpact = 0;
      if (cyc < 0.44) {
        // 缓慢憋劲高高抬起右拳
        lift = Math.sin((cyc / 0.44) * Math.PI * 0.5);
      } else if (cyc < 0.54) {
        // 最高点刻意悬停 0.08s 憋大招（喜剧顿挫停顿！）
        lift = 1.0 + Math.sin(((cyc - 0.44) / 0.10) * Math.PI) * 0.08;
      } else if (cyc < 0.63) {
        // 啪！极速猛砸地板
        const k = (cyc - 0.54) / 0.09;
        lift = Math.max(0, 1 - k * k * k);
        if (k > 0.65) slamImpact = (k - 0.65) / 0.35;
      } else {
        // 砸地定格 + 痛哭抽搐余波
        const k = (cyc - 0.63) / 0.37;
        slamImpact = Math.pow(Math.max(0, 1 - k), 1.45);
      }
      const tremble = Math.sin(t * 28) * slamImpact;
      const sobBob = Math.sin(t * 5.0) * 0.028;

      // 双腿大幅向前蜷缩跪地（大腿前倾收进腹下、小腿紧折贴平地面，臀部下沉贴近脚跟，经典蜷缩 orz 跪姿）
      const rootY = -0.355 - slamImpact * 0.026;
      limbs.bodyRoot.position.set(0, rootY, -0.14);
      limbs.bodyRoot.rotation.set(0, 0, tremble * 0.04);
      limbs.legL.rotation.set(-0.66, 0.10, -0.08);
      limbs.legR.rotation.set(-0.66, -0.10, 0.08);
      limbs.shinL.rotation.set(2.24, 0, 0);
      limbs.shinR.rotation.set(2.24, 0, 0);

      // 上身前伏跪趴，捶地瞬间狠狠震颤下压
      limbs.upperBody.rotation.set(1.18 + slamImpact * 0.11 + sobBob, -0.06 + lift * 0.10, tremble * 0.055);
      // 头部前俯咬牙痛哭并随捶地剧烈抖动（脸斜朝前下方，观众视角一眼看清满脸泪水）
      limbs.headGroup.rotation.set(-0.46 + slamImpact * 0.16 + sobBob * 1.4, Math.sin(t * 9.0) * 0.14, tremble * 0.09);

      // 左臂垂直撑死在地面上支撑全身（严格还原表情包左掌撑地）
      limbs.armL.rotation.set(-1.20 - slamImpact * 0.06, 0.08, -0.16);
      limbs.forearmL.rotation.set(-0.08, 0, 0.06);

      // 右臂蓄力高举曲肘 → 猛烈垂直砸击地面！
      limbs.armR.rotation.set(-1.18 - lift * 0.92 - slamImpact * 0.08, -0.14 - lift * 0.12, 0.14 + lift * 0.18);
      limbs.forearmR.rotation.set(-0.10 - lift * 1.18, 0, -0.06);

      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.poundGroundFx) {
          ap.poundGroundFx.visible = true;
          const floorY = -rootY + 0.014;
          const fistX = -0.22; // 角色右臂在局部 -X 侧（右拳砸地落点）
          const fistZ = 0.44;

          // 精确通过骨骼局部矩阵算出左右眼下眼睑在 bodyRoot 空间中的毫米级实时坐标（随低头与剧烈摇头自动贴紧双眼）
          limbs.headGroup.updateMatrix();
          limbs.upperBody.updateMatrix();
          const eyeL = (ap._eyeL || (ap._eyeL = new THREE.Vector3())).set(1.38 * U, 1.92 * U, 3.04 * U)
            .applyMatrix4(limbs.headGroup.matrix)
            .applyMatrix4(limbs.upperBody.matrix);
          const eyeR = (ap._eyeR || (ap._eyeR = new THREE.Vector3())).set(-1.38 * U, 1.92 * U, 3.04 * U)
            .applyMatrix4(limbs.headGroup.matrix)
            .applyMatrix4(limbs.upperBody.matrix);
          const pudX = (eyeL.x + eyeR.x) * 0.5;
          const pudZ = (eyeL.z + eyeR.z) * 0.5 + 0.04;

          // 2) 眼泪正下方地面蓝汪汪泪水洼（还原图 2 哭成水洼）
          if (ap.poundPuddle) {
            const pPulse = 0.92 + Math.sin(t * 5.2) * 0.08 + slamImpact * 0.10;
            ap.poundPuddle.position.set(pudX, floorY, pudZ);
            ap.poundPuddle.scale.set(pPulse, 1, pPulse * 0.95);
          }

          // 3) 直接从左右眼眶涌出、直泻而下汇入泪水洼的双股瀑布泪流（每只眼 3 节衔接滚动下坠）
          if (ap.poundTearCols) {
            ap.poundTearCols.forEach((tc, idx) => {
              const eye = idx < 3 ? eyeL : eyeR;
              const seg = idx % 3;
              const ph = (t * 2.8 + seg / 3) % 1;
              const dropSpan = Math.max(0.14, eye.y - floorY - 0.04);
              tc.position.set(
                eye.x + Math.sin(t * 14 + idx) * 0.008 * ph,
                eye.y - 0.045 - ph * dropSpan,
                eye.z + 0.015 + ph * 0.04
              );
              tc.scale.set(0.85, 0.78 + Math.sin(ph * Math.PI) * 0.45, 0.85);
            });
          }

          // 4) 砸地飞溅尘土块与水洼溅起泪花水珠
          ap.poundDusts.forEach((dm, idx) => {
            const ph = (cyc >= 0.58) ? Math.min(1, (cyc - 0.58) / 0.36) : 0;
            const ang = (idx / 4) * Math.PI * 2 + 0.6;
            dm.position.set(
              fistX + Math.cos(ang) * (0.08 + ph * 0.24),
              floorY + 0.03 + Math.sin(ph * Math.PI) * 0.14,
              fistZ + Math.sin(ang) * (0.08 + ph * 0.22)
            );
            const ds = ph > 0.01 && ph < 0.98 ? Math.sin(ph * Math.PI) * 0.85 : 0.001;
            dm.scale.setScalar(ds);
            dm.rotation.set(t * 5 + idx, t * 6, 0);
          });
          ap.poundTears.forEach((tm, idx) => {
            const ph = (t * 2.4 + idx * 0.5) % 1;
            const eye = idx === 0 ? eyeL : eyeR;
            const side = idx === 0 ? 1 : -1;
            tm.position.set(
              eye.x + side * (0.04 + ph * 0.16),
              floorY + 0.03 + Math.sin(ph * Math.PI) * 0.16,
              pudZ + (idx === 0 ? 0.04 : -0.04) + ph * 0.07
            );
            tm.scale.setScalar(Math.max(0.01, Math.sin(ph * Math.PI) * 0.58));
          });
        }
      }
      break;
    }

    case 'redcard': {
      // 🟥 执法抓捕：裁判抽牌高举亮红牌动画（0~0.24s 掏牌上冲 -> 0.24~1.24s 高举红牌 + 左手指认违纪者 -> 1.24~1.5s 收手）
      const dur = 1.5;
      const p = Math.min(1, Math.max(0, t / dur));
      let raise = 1;
      if (p < 0.16) {
        const k = p / 0.16;
        raise = k * k * (3 - 2 * k);
      } else if (p > 0.82) {
        const k = (1 - p) / 0.18;
        raise = k * k * (3 - 2 * k);
      }
      const punch = (p >= 0.14 && p <= 0.36) ? Math.sin(((p - 0.14) / 0.22) * Math.PI) : 0;
      const holdWave = (p > 0.20 && p < 0.82) ? Math.sin(t * 14) * 0.04 : 0;

      limbs.bodyRoot.position.set(0, punch * 0.045, 0);
      limbs.upperBody.rotation.set(-0.08 * raise, -0.18 * raise, 0.06 * raise);
      limbs.headGroup.rotation.set(-0.06 * raise, 0.14 * raise, 0);
      // 右手笔直高举过头亮出鲜红裁判红牌！
      limbs.armR.rotation.set(-2.90 * raise - punch * 0.12, -0.10 * raise, 0.18 * raise + holdWave);
      limbs.forearmR.rotation.set(-0.10 * raise, 0, 0);
      // 左手向前干脆指认违纪者
      limbs.armL.rotation.set(-1.32 * raise, 0.14 * raise, -0.10 * raise);
      limbs.forearmL.rotation.set(-0.12 * raise, 0, 0);
      // 双腿微跨裁判定格站姿
      limbs.legL.rotation.set(-0.10 * raise, 0.08 * raise, -0.07 * raise);
      limbs.legR.rotation.set(0.10 * raise, -0.08 * raise, 0.07 * raise);

      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.refRedCard) {
          ap.refRedCard.visible = raise > 0.05;
          if (limbs.handSlotR && ap.refRedCard.parent === limbs.handSlotR) {
            // 举手时 handSlotR 的局部 -Y 指向天空，卡片沿 -Y 高高擎出拳头上方、正反双面朝向观众
            ap.refRedCard.position.set(0, -0.18, 0.015);
            ap.refRedCard.rotation.set(0, 0.12, Math.PI);
          } else {
            ap.refRedCard.position.set(0.24, 0.96, 0.16);
            ap.refRedCard.rotation.set(0, 0, 0);
          }
          const cardScale = raise * (1.06 + punch * 0.22);
          ap.refRedCard.scale.setScalar(Math.max(0.01, cardScale));
        }
      }
      break;
    }

    case 'snowman': {
      // ⛄ 冬季限定：蹲身搓雪球 + 抬起叠放拍实 + 完工开心欢呼跳一下（2.5s）
      if (t < 1.95) {
        const pat = Math.sin(t * 11.5);
        const lift = t > 0.72 && t < 1.38 ? Math.sin(((t - 0.72) / 0.66) * Math.PI) : 0;
        const crouch = 1 - lift * 0.45;
        limbs.bodyRoot.position.set(0, -0.24 * crouch + lift * 0.06, 0.04);
        limbs.upperBody.rotation.set(0.38 * crouch - lift * 0.14, pat * 0.06, 0);
        limbs.headGroup.rotation.set(0.20 * crouch, pat * 0.08, 0);
        limbs.legL.rotation.set(-0.76 * crouch, 0.08, -0.08);
        limbs.legR.rotation.set(-0.76 * crouch, -0.08, 0.08);
        limbs.shinL.rotation.set(1.42 * crouch, 0, 0);
        limbs.shinR.rotation.set(1.42 * crouch, 0, 0);
        limbs.armL.rotation.set(-0.88 - lift * 0.55 + pat * 0.14, 0.24, -0.18 + pat * 0.10);
        limbs.armR.rotation.set(-0.88 - lift * 0.55 - pat * 0.14, -0.24, 0.18 - pat * 0.10);
        limbs.forearmL.rotation.set(-0.72 + pat * 0.12, 0, 0.18);
        limbs.forearmR.rotation.set(-0.72 - pat * 0.12, 0, -0.18);
      } else {
        const hopP = Math.min(1, (t - 1.95) / 0.55);
        const hop = Math.sin(hopP * Math.PI);
        limbs.bodyRoot.position.set(0, hop * 0.20, 0);
        limbs.upperBody.rotation.set(-0.08 * hop, 0, 0);
        limbs.headGroup.rotation.set(-0.10 * hop, 0, 0);
        limbs.armL.rotation.set(-2.55 * hop, 0, -0.35 * hop);
        limbs.armR.rotation.set(-2.55 * hop, 0, 0.35 * hop);
        limbs.forearmL.rotation.set(-0.22 * hop, 0, 0);
        limbs.forearmR.rotation.set(-0.22 * hop, 0, 0);
        limbs.legL.rotation.set(0.18 * hop, 0, -0.06);
        limbs.legR.rotation.set(0.18 * hop, 0, 0.06);
      }
      break;
    }

    case 'snowthrow': {
      // ❄️ 冬季限定：后拉蓄力（手里握雪球）→ 干脆甩臂投掷 → 顺势随挥（0.72s）
      const dur = 0.72;
      const p = Math.min(1, Math.max(0, t / dur));
      let wind = 0;
      let whip = 0;
      if (p < 0.26) {
        wind = p / 0.26;
      } else if (p < 0.56) {
        whip = (p - 0.26) / 0.30;
        wind = 1 - whip;
      } else {
        whip = Math.max(0, 1 - (p - 0.56) / 0.44);
      }
      limbs.bodyRoot.position.set(0, whip * 0.04, whip * 0.06 - wind * 0.04);
      limbs.upperBody.rotation.set(-0.14 * wind + 0.22 * whip, -0.44 * wind + 0.38 * whip, 0);
      limbs.headGroup.rotation.set(0, 0.32 * wind - 0.26 * whip, 0);
      limbs.armR.rotation.set(-2.55 * wind - 1.25 * whip, -0.15 * wind, 0.38 * wind + 0.12 * whip);
      limbs.forearmR.rotation.set(-1.10 * wind - 0.16 * whip, 0, 0);
      limbs.armL.rotation.set(-0.75 * wind + 0.35 * whip, 0.18 * wind, -0.25);
      limbs.forearmL.rotation.set(-0.48, 0, 0);
      limbs.legL.rotation.set(-0.16 * whip + 0.10 * wind, 0, -0.06);
      limbs.legR.rotation.set(0.18 * whip - 0.12 * wind, 0, 0.06);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handSnowball) {
          ap.handSnowball.visible = p < 0.27;
          if (limbs.handSlotR && ap.handSnowball.parent === limbs.handSlotR) {
            ap.handSnowball.position.set(0, -0.055, 0.025);
          } else {
            ap.handSnowball.position.set(0.24, 0.65, 0.12);
          }
        }
      }
      break;
    }

    case 'snowcraft': {
      // ❄️ 冬季限定：蹲下双手搓团一个圆雪球（1.05s）
      const dur = 1.05;
      const p = Math.min(1, Math.max(0, t / dur));
      const crouch = p < 0.76 ? Math.sin(Math.min(1, p / 0.22) * Math.PI * 0.5) : Math.max(0, (1 - p) / 0.24);
      const rub = Math.sin(t * 16.0);
      limbs.bodyRoot.position.set(0, -0.25 * crouch, 0.04 * crouch);
      limbs.upperBody.rotation.set(0.42 * crouch, 0, 0);
      limbs.headGroup.rotation.set(0.24 * crouch, 0, 0);
      limbs.legL.rotation.set(-0.78 * crouch, 0.08, -0.08);
      limbs.legR.rotation.set(-0.78 * crouch, -0.08, 0.08);
      limbs.shinL.rotation.set(1.44 * crouch, 0, 0);
      limbs.shinR.rotation.set(1.44 * crouch, 0, 0);
      limbs.armL.rotation.set(-0.98 * crouch + rub * 0.14, 0.28, -0.16);
      limbs.armR.rotation.set(-0.98 * crouch - rub * 0.14, -0.28, 0.16);
      limbs.forearmL.rotation.set(-0.82 * crouch - rub * 0.10, 0, 0.26);
      limbs.forearmR.rotation.set(-0.82 * crouch + rub * 0.10, 0, -0.26);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handSnowball) {
          ap.handSnowball.visible = p > 0.22;
          const sc = Math.min(1.0, Math.max(0.25, (p - 0.22) / 0.52));
          ap.handSnowball.scale.setScalar(sc);
          if (limbs.handSlotR && ap.handSnowball.parent === limbs.handSlotR) {
            ap.handSnowball.position.set(-0.04, -0.06, 0.03);
          } else {
            ap.handSnowball.position.set(0.06, 0.36, 0.28);
          }
        }
      }
      break;
    }

    case 'snowshovel': {
      // 冬季限定：手持雪铲两段干脆铲雪动作（弯腰前插 → 蓄力铲起 → 甩向侧方扬雪，1.45s）
      const cyc = (t % 0.72) / 0.72;
      const dig = cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI * 0.5) : Math.max(0, 1 - (cyc - 0.42) / 0.25);
      const toss = cyc >= 0.42 ? Math.sin(Math.min(1, (cyc - 0.42) / 0.52) * Math.PI) : 0;
      limbs.bodyRoot.position.set(0, -0.14 * dig + 0.03 * toss, 0.06 * dig - 0.04 * toss);
      limbs.bodyRoot.rotation.set(0, -0.18 * dig + 0.42 * toss, 0);
      limbs.upperBody.rotation.set(0.46 * dig - 0.14 * toss, -0.22 * dig + 0.36 * toss, 0.08 * toss);
      limbs.headGroup.rotation.set(0.18 * dig - 0.06 * toss, 0.12 * dig - 0.20 * toss, 0);
      limbs.legL.rotation.set(-0.42 * dig - 0.12, 0.12, -0.10);
      limbs.legR.rotation.set(0.18 * dig - 0.08, -0.12, 0.10);
      limbs.shinL.rotation.set(0.72 * dig + 0.18, 0, 0);
      limbs.shinR.rotation.set(0.32 * dig + 0.12, 0, 0);
      limbs.armR.rotation.set(-0.78 * dig - 1.32 * toss, -0.16, 0.22 + 0.26 * toss);
      limbs.forearmR.rotation.set(-0.56 * dig - 0.32 * toss, 0, 0);
      limbs.armL.rotation.set(-0.96 * dig - 1.05 * toss, 0.34, -0.14 + 0.22 * toss);
      limbs.forearmL.rotation.set(-0.66 * dig - 0.48 * toss, 0, 0.16);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handShovel) {
          ap.handShovel.visible = true;
          if (limbs.handSlotR && ap.handShovel.parent === limbs.handSlotR) {
            ap.handShovel.position.set(0, -0.02, 0.04);
            ap.handShovel.rotation.set(0.35 + dig * 0.45 - toss * 0.65, 0.15, -0.18);
          } else {
            ap.handShovel.position.set(0.24, 0.52, 0.25);
          }
        }
      }
      break;
    }

    case 'brushsnow': {
      // 上自行车/电动车/摩托车前轻快拍掉车座积雪（前倾 + 右手来回拍扫 3 下 + 左手轻扶车把，0.78s）
      const sweep = Math.sin(t * Math.PI * 6.5);
      const pat = Math.abs(Math.sin(t * Math.PI * 6.5));
      limbs.bodyRoot.position.set(0, -0.06, 0.04);
      limbs.upperBody.rotation.set(0.28 + pat * 0.05, -0.10 + sweep * 0.14, sweep * 0.05);
      limbs.headGroup.rotation.set(0.20, sweep * 0.10, 0);
      limbs.legL.rotation.set(-0.14, 0.06, -0.06);
      limbs.legR.rotation.set(0.10, -0.06, 0.06);
      limbs.shinL.rotation.set(0.20, 0, 0);
      limbs.shinR.rotation.set(0.16, 0, 0);
      // 左手前伸轻扶车把
      limbs.armL.rotation.set(-0.78, 0.16, -0.14);
      limbs.forearmL.rotation.set(-0.32, 0, 0.08);
      // 右手在车座高度快速左右拍扫掉雪
      limbs.armR.rotation.set(-0.98 + pat * 0.18, -0.22 + sweep * 0.42, 0.18 + sweep * 0.28);
      limbs.forearmR.rotation.set(-0.48 - pat * 0.24, sweep * 0.26, -0.12);
      break;
    }

    case 'skate': {
      // 远端联机玩家在结冰湖面滑冰时的平滑滑行姿态 + 冰刀显示
      applyIceSkatePose(limbs, t * 4.2, 5.2, Math.sin(t * 1.4) * 0.12, false, Math.sin(t * 0.7) > 0.35, isSil);
      break;
    }

    case 'laugh': {
      // 😆 开怀大笑（真实人体非匀速节拍 2.9s 循环）：
      // 仰头爆笑（短停抖肩）→ 顺势弯腰捂肚（停顿笑颤拍腿）→ 舒缓直腰换气，绝不机械匀速前后摆、不上下颠
      const cyc = 2.9;
      const u = (t % cyc) / cyc;
      const sm = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
      let pitch = 0;
      let holdLaugh = 0;
      let leanBackK = 0;
      let bendK = 0;
      if (u < 0.20) {
        const k = sm(u / 0.20);
        pitch = -0.35 * k;
        leanBackK = k;
        holdLaugh = k * 0.6;
      } else if (u < 0.34) {
        pitch = -0.35;
        leanBackK = 1;
        holdLaugh = 1.0;
      } else if (u < 0.56) {
        const k = sm((u - 0.34) / 0.22);
        pitch = -0.35 + 0.97 * k;
        leanBackK = 1 - k;
        bendK = k;
        holdLaugh = 0.7;
      } else if (u < 0.78) {
        pitch = 0.62;
        bendK = 1;
        holdLaugh = 1.0;
      } else {
        const k = sm((u - 0.78) / 0.22);
        pitch = 0.62 * (1 - k);
        bendK = 1 - k;
        holdLaugh = (1 - k) * 0.45;
      }
      // 仅在仰头与弯腰停顿段伴随自然抖肩笑颤，起身换气时自然平复
      const ch = Math.sin(t * 13.5) * holdLaugh;
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.bodyRoot.rotation.set(0, 0, 0);
      limbs.upperBody.rotation.set(pitch + ch * 0.045, 0, Math.sin(t * 2.1) * 0.035);
      limbs.headGroup.rotation.set(-0.24 * leanBackK + 0.14 * bendK + ch * 0.07, Math.sin(t * 2.6) * 0.07, 0.06 * leanBackK - 0.04 * bendK);
      // 双脚平踏地面稳稳站住，不上下颠跳
      limbs.legL.rotation.set(0, 0.06, -0.06);
      limbs.legR.rotation.set(0, -0.06, 0.06);
      limbs.shinL.rotation.set(0, 0, 0);
      limbs.shinR.rotation.set(0, 0, 0);
      // 右手捂肚子随笑声轻颤；左手仰笑时轻扬、弯腰时顺势轻拍腿侧
      limbs.armR.rotation.set(-0.74 + ch * 0.07, -0.34, -0.18);
      limbs.forearmR.rotation.set(-1.18 - ch * 0.08, 0, -0.58);
      limbs.armL.rotation.set(-0.48 - leanBackK * 0.52 + bendK * 0.14 + ch * 0.09, 0.14, -0.26 - leanBackK * 0.18);
      limbs.forearmL.rotation.set(-0.62 - leanBackK * 0.22 + ch * 0.16, 0, 0.14);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.laughFx) {
          ap.laughFx.visible = true;
          ap.laughSparks.forEach((ls, idx) => {
            const ph = (t * 1.45 + idx * 0.25) % 1;
            const side = idx % 2 === 0 ? -1 : 1;
            ls.position.set(
              side * (0.28 + ph * 0.20),
              0.76 + ph * 0.42 + Math.sin(t * 9 + idx) * 0.04,
              0.14 + Math.cos(t * 5 + idx) * 0.08
            );
            const sc = Math.sin(ph * Math.PI) * 1.05;
            ls.scale.setScalar(Math.max(0.01, sc));
            ls.rotation.set(t * 5 + idx, t * 6, 0);
          });
        }
      }
      break;
    }

    case 'shrug': {
      // 🤷 摊手：身体与头部保持端正稳定，不摇头晃脑、不晃身子，双臂自然向外曲肘摊开（缓入 → 稳态保持 → 缓收）
      const dur = 2.8;
      const p = Math.min(1, Math.max(0, t / dur));
      let k = 1;
      if (p < 0.16) k = Math.sin((p / 0.16) * Math.PI * 0.5);
      else if (p > 0.84) k = Math.cos(((p - 0.84) / 0.16) * Math.PI * 0.5);
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.rotation.set(0, 0, 0);
      limbs.headGroup.rotation.set(0, 0, 0);
      limbs.legL.rotation.set(0, 0.04 * k, -0.04 * k);
      limbs.legR.rotation.set(0, -0.04 * k, 0.04 * k);
      // 双大臂平稳外展、前臂曲肘向外摊开掌心朝上
      limbs.armL.rotation.set(-0.56 * k, -0.24 * k, -0.82 * k);
      limbs.armR.rotation.set(-0.56 * k, 0.24 * k, 0.82 * k);
      limbs.forearmL.rotation.set(-1.12 * k, -0.32 * k, -0.42 * k);
      limbs.forearmR.rotation.set(-1.12 * k, 0.32 * k, 0.42 * k);
      break;
    }

    case 'sparkler': {
      // 🎇 放烟花（唯美仙女棒）：安静驻足、轻盈呼吸、稳稳握持烟花棒凝望棒尖细碎流金星火缓缓垂落
      const raise = 1 - Math.pow(1 - Math.min(1, t / 0.42), 2.2);
      const breath = Math.sin(t * 1.15);
      const drift = Math.sin(t * 0.68);
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.rotation.set(0.02 + breath * 0.012, -0.10 * raise, breath * 0.008);
      limbs.headGroup.rotation.set((-0.04 + breath * 0.014) * raise, 0.16 * raise, (0.07 + breath * 0.012) * raise);
      limbs.legL.rotation.set(-0.04, 0.04, -0.04);
      limbs.legR.rotation.set(0.04, -0.04, 0.04);
      limbs.shinL.rotation.set(0.04, 0, 0);
      limbs.shinR.rotation.set(0.04, 0, 0);
      // 另一只手自然垂放身侧，持棒手稳稳前举微弯，仅保留极轻柔的呼吸微浮（不剧烈摇晃）
      limbs.armL.rotation.set(-0.08 + breath * 0.015, 0.04, -0.10);
      limbs.forearmL.rotation.set(-0.22, 0, 0.06);
      limbs.armR.rotation.set(-1.14 * raise + breath * 0.022, -0.06 * raise, 0.20 * raise + drift * 0.026);
      limbs.forearmR.rotation.set(-0.54 * raise + breath * 0.016, 0, -0.04 * raise);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handSparkler && ap.sparklerFx) {
          ap.handSparkler.visible = true;
          ap.sparklerFx.visible = true;
          let tipX = 0.28, tipY = 0.98, tipZ = 0.30;
          if (limbs.handSlotR && ap.handSparkler.parent === limbs.handSlotR) {
            // 握柄贯穿拳心 handSlotR (0,0,0)，绕 X 旋 -1.08 rad 使烟花棒从拳顶竖直微前倾稳稳握起
            ap.handSparkler.position.set(0, 0.005, 0.015);
            ap.handSparkler.rotation.set(-1.08, 0, 0.16);
            limbs.armR.updateMatrix();
            limbs.forearmR.updateMatrix();
            limbs.handSlotR.updateMatrix();
            ap.handSparkler.updateMatrix();
            const tp = (ap._sparkTipPos || (ap._sparkTipPos = new THREE.Vector3())).set(0, -0.41, 0)
              .applyMatrix4(ap.handSparkler.matrix)
              .applyMatrix4(limbs.handSlotR.matrix)
              .applyMatrix4(limbs.forearmR.matrix)
              .applyMatrix4(limbs.armR.matrix);
            tipX = tp.x; tipY = tp.y; tipZ = tp.z;
          } else {
            ap.handSparkler.position.set(0.28, 0.85, 0.26);
          }
          if (ap.spTip) {
            // 温柔闪烁的像素星火核心（像夏夜线香花火柔和呼吸）
            const flick = 0.86 + Math.sin(t * 13) * 0.20 + Math.sin(t * 23) * 0.12;
            ap.spTip.scale.setScalar(flick);
            ap.spTip.rotation.y = Math.floor(t * 8) * (Math.PI * 0.25);
          }
          // 14 枚唯美垂柳流金像素星火：轻柔绽开后如萤火般缓缓飘落消散
          ap.sparklerDots.forEach((sd, idx) => {
            const ph = (t * 1.32 + idx / ap.sparklerDots.length) % 1;
            const cycle = Math.floor(t * 1.32 + idx / ap.sparklerDots.length);
            const ang = idx * 2.399 + cycle * 1.618;
            const spread = 0.025 + (1 - Math.pow(1 - ph, 1.8)) * (0.20 + (idx % 4) * 0.04);
            const lift = Math.sin(ph * Math.PI) * (0.09 + (idx % 3) * 0.03);
            const drop = ph * ph * 0.34;
            sd.position.set(
              tipX + Math.cos(ang) * spread,
              tipY + lift - drop,
              tipZ + Math.sin(ang) * spread
            );
            const sc = Math.max(0.01, Math.sin(ph * Math.PI) * (1 - ph * 0.35) * (0.72 + (idx % 3) * 0.16));
            sd.scale.setScalar(sc);
            sd.rotation.set(0, 0, 0);
          });
        }
      }
      break;
    }

    case 'call_charge': {
      // ✨ 长按呼唤波纹蓄力中：微微下蹲双手内收聚能 + 轻快颤动等待爆发
      const vib = Math.sin(t * 28) * 0.025;
      const ramp = Math.min(1, t / 1.0);
      limbs.bodyRoot.position.set(vib * 0.4, -0.10 - ramp * 0.05, 0);
      limbs.upperBody.rotation.set(0.20 + ramp * 0.08, 0, vib);
      limbs.headGroup.rotation.set(-0.08 + ramp * 0.10, 0, -vib * 0.8);
      limbs.legL.rotation.set(-0.34 - ramp * 0.12, 0.08, -0.08);
      limbs.legR.rotation.set(-0.34 - ramp * 0.12, -0.08, 0.08);
      limbs.shinL.rotation.set(0.64 + ramp * 0.20, 0, 0);
      limbs.shinR.rotation.set(0.64 + ramp * 0.20, 0, 0);
      limbs.armL.rotation.set(-0.88 - ramp * 0.22, 0.34, 0.12);
      limbs.armR.rotation.set(-0.88 - ramp * 0.22, -0.34, -0.12);
      limbs.forearmL.rotation.set(-1.15, 0, 0.32);
      limbs.forearmR.rotation.set(-1.15, 0, -0.32);
      break;
    }

    case 'call_wave': {
      // 🔔 呼唤波纹：小人原地开心一跳！蓄力满 1 秒时跃起更高、双臂星形舒展爆发
      const dur = 1.15;
      const p = Math.min(1, Math.max(0, t / dur));
      const isSuper = seatMode === 'super';
      const jumpPeak = isSuper ? 0.46 : 0.32;
      let yOff = 0;
      let spread = 0;
      let crouch = 0;
      if (p < 0.14) {
        crouch = Math.sin((p / 0.14) * Math.PI * 0.5);
        yOff = -0.09 * crouch;
      } else if (p < 0.72) {
        const jp = (p - 0.14) / 0.58;
        const arc = Math.sin(jp * Math.PI);
        yOff = arc * jumpPeak;
        spread = arc;
      } else {
        const lp = (p - 0.72) / 0.28;
        crouch = Math.sin(lp * Math.PI) * 0.55;
        yOff = -0.05 * crouch;
      }
      limbs.bodyRoot.position.set(0, yOff, 0);
      limbs.upperBody.rotation.set(0.14 * crouch - 0.16 * spread, 0, 0);
      limbs.headGroup.rotation.set(0.08 * crouch - 0.28 * spread, 0, Math.sin(p * Math.PI * 2) * 0.08);
      limbs.armL.rotation.set(-0.42 * crouch - (isSuper ? 2.65 : 2.35) * spread, 0, -0.12 - (isSuper ? 0.62 : 0.44) * spread);
      limbs.armR.rotation.set(-0.42 * crouch - (isSuper ? 2.65 : 2.35) * spread, 0,  0.12 + (isSuper ? 0.62 : 0.44) * spread);
      limbs.forearmL.rotation.set(-0.62 * crouch - 0.18 * spread, 0, 0);
      limbs.forearmR.rotation.set(-0.62 * crouch - 0.18 * spread, 0, 0);
      limbs.legL.rotation.set(-0.36 * crouch - 0.32 * spread, 0, -0.16 * spread);
      limbs.legR.rotation.set(-0.36 * crouch - 0.32 * spread, 0,  0.16 * spread);
      limbs.shinL.rotation.set(0.68 * crouch + 0.62 * spread, 0, 0);
      limbs.shinR.rotation.set(0.68 * crouch + 0.62 * spread, 0, 0);
      break;
    }

    case 'call_react': {
      // 呼唤光圈波及回应：光环扫过瞬间欢快轻跳回望 → 举起右手元气挥手回应（蓄力大波纹附带开场双臂欢呼轻跃）→ 丝滑回正
      const dur = 1.45;
      const p = Math.min(1, Math.max(0, t / dur));
      const isSuper = seatMode === 'super';
      const sm = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
      };
      // 0..0.30s 惊喜小跳
      const hopP = Math.min(1, p / 0.30);
      const hop = p < 0.30 ? Math.sin(hopP * Math.PI) * (isSuper ? 0.19 : 0.11) : 0;
      // 0.12..1.16s 挥手包络，1.16..1.45s 丝滑落回自然站姿
      const raiseW = sm(p / 0.18) * (1 - sm((p - 0.78) / 0.22));
      const superCheerW = isSuper ? (sm(p / 0.14) * (1 - sm((p - 0.32) / 0.24))) : 0;
      const waveOsc = Math.sin(Math.max(0, t - 0.16) * 14.5);
      const sway = Math.sin(t * 6.2) * 0.055 * raiseW;

      limbs.bodyRoot.position.set(0, hop, 0.025 * raiseW);
      limbs.upperBody.rotation.set(-0.08 * (hop > 0.01 ? Math.sin(hopP * Math.PI) : 0) + 0.04 * raiseW, -0.08 * raiseW, sway);
      limbs.headGroup.rotation.set(-0.14 * (isSuper ? Math.max(raiseW, superCheerW) : raiseW), 0.06 * raiseW, 0.12 * raiseW + waveOsc * 0.05 * raiseW);

      // 右手高举欢快摇摆挥手（肘部始终 <= 0，零反折）
      limbs.armR.rotation.set(
        -2.48 * raiseW,
        0.10 * raiseW,
        (0.36 + waveOsc * 0.24) * raiseW
      );
      limbs.forearmR.rotation.set(
        -0.30 * raiseW,
        0,
        (-0.16 - waveOsc * 0.36) * raiseW
      );
      // 左手：普通波纹轻叉微展，蓄力大波纹开场双臂欢呼轻举后自然放下
      limbs.armL.rotation.set(
        -2.18 * superCheerW - 0.16 * raiseW * (1 - superCheerW),
        0,
        -0.42 * superCheerW - 0.18 * raiseW * (1 - superCheerW)
      );
      limbs.forearmL.rotation.set(
        -0.28 * superCheerW - 0.32 * raiseW * (1 - superCheerW),
        0,
        0.14 * superCheerW
      );
      // 双腿随轻跳微屈膝，落地稳固自然
      const kneeKick = hop > 0.005 ? Math.sin(hopP * Math.PI) : 0;
      limbs.legL.rotation.set(-0.22 * kneeKick - 0.05 * raiseW, 0.04 * raiseW, -0.06 * (raiseW + kneeKick));
      limbs.legR.rotation.set(-0.22 * kneeKick + 0.05 * raiseW, -0.04 * raiseW, 0.06 * (raiseW + kneeKick));
      limbs.shinL.rotation.set(0.42 * kneeKick, 0, 0);
      limbs.shinR.rotation.set(0.42 * kneeKick, 0, 0);
      break;
    }

    case 'send_heart': {
      // 💗 发射爱心（心动）：全程 C1 连续平滑——0~0.92s 张开双臂高举召唤「比人还大的爱心」→ 0.92~1.48s 双臂用力向前抛出给对面的人 → 1.48~2.35s 顺滑收势零定格卡顿
      const sm = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
      };
      // 三段连续权重（零尖角、零僵直定格）：
      // openW: 0 -> 1 (0..0.72s) 张开双臂举起大爱心，随后在 0.84..1.20s 顺滑过渡到前抛
      const openIn = sm(t / 0.72);
      const throwIn = sm((t - 0.84) / 0.36);
      const recoverOut = 1 - sm((t - 1.56) / 0.74);
      const openW = openIn * (1 - throwIn);
      const throwW = throwIn * recoverOut;
      const sway = Math.sin(t * 4.2) * 0.035 * (openW + throwW * 0.6);
      const hop = Math.sin(sm((t - 0.80) / 0.42) * Math.PI) * 0.075 * (1 - sm((t - 1.35) / 0.35));

      // 身体重心：蓄力托举时微屈膝略后仰 → 抛出瞬间轻跳前探 → 柔和落回站姿
      limbs.bodyRoot.position.set(
        0,
        -0.055 * openW + hop,
        -0.04 * openW + 0.11 * throwW
      );
      limbs.legL.rotation.set(-0.16 * openW + 0.16 * throwW, 0, -0.05 * (openW + throwW));
      limbs.shinL.rotation.set(0.32 * openW + 0.12 * throwW, 0, 0);
      limbs.legR.rotation.set(-0.16 * openW - 0.18 * throwW, 0, 0.05 * (openW + throwW));
      limbs.shinR.rotation.set(0.32 * openW + 0.08 * throwW, 0, 0);

      limbs.upperBody.rotation.set(-0.18 * openW + 0.22 * throwW, 0, sway);
      limbs.headGroup.rotation.set(-0.22 * openW + 0.04 * throwW, 0, 0.10 * (openW + throwW) + sway * 0.8);

      // 双臂张开举过头顶托起超大爱心（arm.x=-2.52, arm.z=±0.84 大张开！）→ 顺势双臂向前挥抛递给对面（arm.x=-1.28, arm.z=±0.26）
      limbs.armL.rotation.set(
        -2.52 * openW - 1.28 * throwW,
        0.22 * openW - 0.16 * throwW,
        -0.84 * openW - 0.26 * throwW
      );
      limbs.armR.rotation.set(
        -2.52 * openW - 1.28 * throwW,
        -0.22 * openW + 0.16 * throwW,
        0.84 * openW + 0.26 * throwW
      );
      // 肘部自然微弯（始终 <= 0，零反折）
      limbs.forearmL.rotation.set(-0.36 * openW - 0.22 * throwW, 0, 0.22 * openW + 0.10 * throwW);
      limbs.forearmR.rotation.set(-0.36 * openW - 0.22 * throwW, 0, -0.22 * openW - 0.10 * throwW);

      // 主校园由世界空间 emoteFx.spawnHeartBurst 渲染；虚拟社区同步实现「比人大的爱心」张臂举起 → 抛向对面由大变小
      if (!isSil && opts?.seatMode !== 'world_fx') {
        const ap = ensureActionProps(limbs);
        if (ap && ap.petHearts) {
          ap.petHearts.visible = true;
          const peakSc = 11.4; // petHeartRoseGeo u=0.022，11.4x 对应 ~1.76m×1.50m 比人还大
          ap.heartMeshes.forEach((hm, idx) => {
            if (idx > 0) {
              hm.visible = false;
              return;
            }
            hm.visible = true;
            const rotY = Math.sin(t * 2.1) * 0.42 + sm((t - 0.92) / 1.43) * 0.95;
            if (t < 0.92) {
              const u = sm(t / 0.92);
              const sc = 0.6 + (peakSc - 0.6) * u;
              hm.position.set(0, 1.38 + (2.34 - 1.38) * u, 0.28 * (0.4 + 0.6 * u));
              hm.scale.setScalar(Math.max(0.01, sc));
              hm.rotation.set(-0.10 * u, rotY, Math.sin(t * 3.4) * 0.08);
            } else if (t < 1.74) {
              const rp = (t - 0.92) / 0.82;
              const mk = sm(rp);
              const sc = peakSc + (2.0 - peakSc) * sm(Math.pow(rp, 0.85));
              hm.position.set(Math.sin(rp * Math.PI) * 0.06, 2.34 + (1.78 - 2.34) * mk + Math.sin(rp * Math.PI) * 0.38, 0.28 + 2.47 * mk);
              hm.scale.setScalar(Math.max(0.01, sc));
              hm.rotation.set(-0.10 * (1 - mk) + 0.22 * Math.sin(rp * Math.PI), rotY, Math.sin(t * 3.4) * 0.08);
            } else {
              const lp = Math.min(1, (t - 1.74) / 0.61);
              const sc = lp < 0.26
                ? (2.0 + Math.sin((lp / 0.26) * Math.PI * 0.5) * 0.55)
                : Math.max(0.01, 2.55 * Math.pow(1 - sm((lp - 0.26) / 0.74) * 0.96, 1.25));
              hm.position.set(0, 1.78 + Math.sin(Math.min(1, lp * 1.25) * Math.PI) * 0.26 + sm(lp) * 0.20, 2.75);
              hm.scale.setScalar(sc);
              hm.rotation.set(Math.sin(lp * Math.PI * 2) * 0.08, rotY, 0);
            }
          });
        }
      }
      break;
    }

    case 'high_five': {
      // 🙌 击掌：蓄力微蹲 → 欢快跳起高高拍掌 → 击掌回弹微笑（1.5s；同伴 seatMode==='partner' 镜像举左手，面对面时双掌精准空中拍合且零折臂）
      const dur = 1.5;
      const p = Math.min(1, Math.max(0, t / dur));
      const isPartner = seatMode === 'partner';
      const s = isPartner ? -1 : 1;
      let wind = 0;
      let slap = 0;
      if (p < 0.22) {
        wind = p / 0.22;
      } else if (p < 0.48) {
        slap = Math.sin(((p - 0.22) / 0.26) * Math.PI * 0.5);
        wind = 1 - slap;
      } else if (p < 0.78) {
        slap = 1.0 - (p - 0.48) * 0.35;
      } else {
        slap = Math.max(0, (1 - p) / 0.22) * 0.9;
      }
      const hop = p > 0.18 && p < 0.62 ? Math.sin(((p - 0.18) / 0.44) * Math.PI) * 0.16 : 0;
      limbs.bodyRoot.position.set(0, hop - 0.04 * wind, slap * 0.05);
      limbs.upperBody.rotation.set(0.08 * wind - 0.08 * slap, s * (-0.20 * wind + 0.16 * slap), 0);
      limbs.headGroup.rotation.set(-0.10 * slap, s * (0.12 * wind - 0.10 * slap), s * 0.06 * slap);
      const slapArm = isPartner ? limbs.armL : limbs.armR;
      const slapFore = isPartner ? limbs.forearmL : limbs.forearmR;
      const restArm = isPartner ? limbs.armR : limbs.armL;
      const restFore = isPartner ? limbs.forearmR : limbs.forearmL;
      slapArm.rotation.set(-1.35 * wind - 2.28 * slap, -s * 0.16 * slap, s * (0.20 * wind + 0.08 * slap));
      slapFore.rotation.set(-0.88 * wind - 0.12 * slap, 0, 0);
      restArm.rotation.set(-0.26 * slap, 0, -s * (0.16 + 0.14 * slap));
      restFore.rotation.set(-0.32, 0, 0);
      limbs.legL.rotation.set(-0.18 * wind + 0.10 * slap, 0, -0.06);
      limbs.legR.rotation.set(0.14 * slap - 0.18 * wind, 0, 0.06);
      limbs.shinL.rotation.set(0.32 * wind + 0.16 * hop * 3, 0, 0);
      limbs.shinR.rotation.set(0.32 * wind + 0.16 * hop * 3, 0, 0);
      break;
    }

    case 'wish': {
      // 许愿（放飞孔明灯）：0~0.92s 双手轻捧暖灯蓄热 -> 0.92~1.72s 缓缓举臂踮脚放飞 -> 1.72~4.88s 胸前合十目送许愿灯升空（前5秒不可移动，目光实时追随灯） -> 4.88~5.20s 顺滑收势（前臂 Z=0 杜绝体素折肘）
      const sm = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
      };
      const holdIn = sm(t / 0.36);
      const liftIn = sm((t - 0.90) / 0.66);
      const prayIn = sm((t - 1.78) / 0.48);
      const relaxOut = 1 - sm((t - 4.82) / 0.38);

      const holdW = holdIn * (1 - liftIn);
      const liftW = liftIn * (1 - prayIn);
      const prayW = prayIn * relaxOut;
      const activeW = Math.min(1, holdW + liftW + prayW);
      const sway = Math.sin(t * 2.1) * 0.018 * activeW;

      // 默认目光轨迹（远端玩家/虚拟社区无实时世界坐标时使用）：从低头看灯 -> 随灯缓缓抬首至 42° 仰望星空
      const riseGaze = sm((t - 0.92) / 2.25);
      const fallbackPitch = (0.12 * holdW - 0.74 * riseGaze) * relaxOut;
      const fallbackYaw = Math.sin(t * 0.85) * 0.08 * riseGaze * relaxOut;
      const hasLiveGaze = Number.isFinite(opts?.gazePitch) && Number.isFinite(opts?.gazeYaw);
      const gazePitch = hasLiveGaze ? (opts.gazePitch * relaxOut) : fallbackPitch;
      const gazeYaw = hasLiveGaze ? (opts.gazeYaw * relaxOut) : fallbackYaw;
      const skyBackTilt = Math.min(0, gazePitch) * 0.20;

      limbs.bodyRoot.position.set(0, -0.024 * holdW + 0.044 * liftW, 0.03 * (holdW + liftW));
      limbs.upperBody.rotation.set(0.06 * holdW - 0.06 * liftW + skyBackTilt, gazeYaw * 0.16, sway);
      // 头部目光顺滑追随上升中的孔明许愿灯（俯仰 + 左右微转）
      limbs.headGroup.rotation.set(gazePitch, gazeYaw, sway * 0.7);

      // 大臂：捧灯（前伸微内合）-> 举高放飞（顺滑高举张开）-> 胸前合十目送许愿（内收贴胸）
      const armX = -1.04 * holdW - 2.34 * liftW - 0.96 * prayW;
      const armY = 0.28 * holdW - 0.14 * liftW + 0.48 * prayW;
      const armZ = 0.08 * holdW - 0.24 * liftW + 0.22 * prayW;
      limbs.armL.rotation.set(armX, armY, armZ);
      limbs.armR.rotation.set(armX, -armY, -armZ);
      // 前臂严格纯 X 曲肘（Z=0 零折臂）
      const foreX = -0.58 * holdW - 0.14 * liftW - 1.02 * prayW;
      limbs.forearmL.rotation.set(foreX, 0, 0);
      limbs.forearmR.rotation.set(foreX, 0, 0);

      limbs.legL.rotation.set(-0.08 * holdW, 0.04 * (holdW + prayW), -0.04 * (holdW + liftW));
      limbs.legR.rotation.set(0.05 * holdW, -0.04 * (holdW + prayW), 0.04 * (holdW + liftW));
      limbs.shinL.rotation.set(0.14 * holdW, 0, 0);
      limbs.shinR.rotation.set(0.14 * holdW, 0, 0);

      // 主校园由世界空间 emoteFx.spawnWishLantern 独立飘飞；虚拟社区等场景用内置放大版孔明灯道具同步升空
      if (!isSil && opts?.seatMode !== 'world_fx') {
        const ap = ensureActionProps(limbs);
        if (ap && ap.wishLantern) {
          ap.wishLantern.visible = true;
          const flyT = Math.max(0, t - 1.52);
          const ly = 0.22 + 0.76 * liftIn + flyT * 0.92;
          const lz = 0.84 + 0.12 * liftIn + Math.sin(t * 1.4) * 0.08 * flyT;
          const lx = Math.sin(t * 1.9) * 0.12 * flyT;
          const sc = sm(t / 0.24) * (1 - sm((t - 4.55) / 0.65) * 0.85);
          ap.wishLantern.position.set(lx, ly, lz);
          ap.wishLantern.rotation.set(Math.cos(t * 1.6) * 0.06, t * 0.32, Math.sin(t * 1.4) * 0.06);
          ap.wishLantern.scale.setScalar(Math.max(0.01, sc));
          if (ap.wlFlame) {
            const flk = 0.88 + 0.18 * Math.sin(t * 22);
            ap.wlFlame.scale.set(0.85 * flk, 1.32 * flk, 0.85 * flk);
          }
        }
      }
      break;
    }

    case 'give_flower': {
      // 💐 送一束花：双手微前倾捧出 3D 像素花束温柔递出 + 飘落像素小花瓣！
      const sway = Math.sin(t * 2.6) * 0.04;
      const offer = Math.min(1, t / 0.35);
      limbs.bodyRoot.position.set(0, 0, 0.04 * offer);
      limbs.upperBody.rotation.set(0.14 * offer, -0.06 * offer, sway * 0.5);
      limbs.headGroup.rotation.set(0.06 * offer, 0.06 * offer, 0.10 * offer + sway);
      limbs.legL.rotation.set(-0.08 * offer, 0.06, -0.05);
      limbs.legR.rotation.set(0.08 * offer, -0.06, 0.05);
      // 右手持花束向前上方温柔递出，左手轻托花束下端
      limbs.armR.rotation.set(-1.05 * offer + sway * 0.4, -0.24 * offer, -0.06 * offer);
      limbs.forearmR.rotation.set(-0.62 * offer, 0, -0.16 * offer);
      limbs.armL.rotation.set(-0.92 * offer, 0.28 * offer, 0.14 * offer);
      limbs.forearmL.rotation.set(-0.74 * offer, 0, 0.22 * offer);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handBouquet) {
          ap.handBouquet.visible = true;
          if (ap.bouquetPetalsFx) ap.bouquetPetalsFx.visible = false;
          if (limbs.handSlotR && ap.handBouquet.parent === limbs.handSlotR) {
            // 右手前臂抬平指向正前(+Z)，花束按 1:1 真实比例（总长 43cm × 顶宽 18.8cm，握腰 7.2cm 刚好握在两手间）微前倾优雅递出！
            ap.handBouquet.position.set(-0.085, -0.015, 0.035);
            ap.handBouquet.rotation.set(-1.38, 0.06, 0.14);
            ap.handBouquet.scale.setScalar(1.0);
          } else {
            ap.handBouquet.position.set(0.04, 0.48, 0.38);
            ap.handBouquet.scale.setScalar(1.0);
          }
        }
      }
      break;
    }

    case 'polaroid_selfie': {
      // 双人并肩拍立得自拍：右手举起复古拍立得朝向两人 → t≈0.90s「啪」闪光灯爆闪 → 出片口缓缓吐出相纸
      const lift = Math.min(1, t / 0.42);
      const ease = lift * lift * (3 - 2 * lift);
      const isPartner = seatMode === 'partner';
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.legL.rotation.set(0, 0, 0);
      limbs.legR.rotation.set(0, 0, 0);
      limbs.shinL.rotation.set(0, 0, 0);
      limbs.shinR.rotation.set(0, 0, 0);
      if (isPartner) {
        // 同伴配合镜头轻歪头并高举一只手比耶/挥手合拍（零折臂）
        limbs.upperBody.rotation.set(-0.02 * ease, 0, 0.04 * ease);
        limbs.headGroup.rotation.set(-0.03 * ease, 0.06 * ease, 0.11 * ease);
        limbs.armR.rotation.set(-2.58 * ease, 0, 0.30 * ease);
        limbs.forearmR.rotation.set(0, 0, 0);
        limbs.armL.rotation.set(-0.16 * ease, 0, -0.10 * ease);
        limbs.forearmL.rotation.set(-0.16 * ease, 0, 0);
      } else {
        // 举相机方：右手平伸前举复古拍立得对准两人自拍，头微靠向身旁好友
        const flashWindow = t >= 0.86 && t <= 1.16 ? (t - 0.86) / 0.30 : -1;
        const recoil = flashWindow >= 0 ? Math.sin(flashWindow * Math.PI) * 0.08 : 0;
        limbs.upperBody.rotation.set(-0.03 * ease, -0.06 * ease, -0.04 * ease);
        limbs.headGroup.rotation.set(-0.03 * ease, -0.06 * ease, -0.10 * ease);
        limbs.armR.rotation.set(-1.52 * ease + recoil, -0.14 * ease, 0.14 * ease);
        limbs.forearmR.rotation.set(-0.14 * ease, 0, 0);
        limbs.armL.rotation.set(-0.20 * ease, 0, -0.14 * ease);
        limbs.forearmL.rotation.set(-0.20 * ease, 0, 0);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.handPolaroid) {
            ap.handPolaroid.visible = true;
            if (limbs.handSlotR && ap.handPolaroid.parent === limbs.handSlotR) {
              // 相机镜头与闪光灯朝回面向两人脸部（自拍朝向）
              ap.handPolaroid.position.set(0.01, -0.025, 0.035);
              ap.handPolaroid.rotation.set(Math.PI * 0.50, Math.PI, 0);
              ap.handPolaroid.scale.setScalar(0.80 + 0.30 * ease);
            } else {
              ap.handPolaroid.position.set(0.18, 0.56, 0.48);
              ap.handPolaroid.rotation.set(0, Math.PI, 0);
              ap.handPolaroid.scale.setScalar(1.08);
            }
            if (ap.polaroidFlash) {
              if (flashWindow >= 0) {
                ap.polaroidFlash.visible = true;
                const fs = Math.sin(flashWindow * Math.PI) * 1.45;
                ap.polaroidFlash.scale.setScalar(Math.max(0.05, fs));
                ap.polaroidFlash.rotation.set(t * 9, t * 11, 0);
              } else {
                ap.polaroidFlash.visible = false;
              }
            }
            if (ap.polaroidPrint) {
              if (t >= 1.02) {
                ap.polaroidPrint.visible = true;
                const ej = Math.min(1, (t - 1.02) / 0.45);
                const ejEase = 1 - Math.pow(1 - ej, 2);
                ap.polaroidPrint.position.set(0, -0.088 - ejEase * 0.072, 0.045 + ejEase * 0.072);
                ap.polaroidPrint.rotation.x = Math.PI * 0.22;
              } else {
                ap.polaroidPrint.visible = false;
              }
            }
          }
        }
      }
      break;
    }

    case 'hand_hold': {
      // 🤝 独处点击牵手时的温柔伸手邀约姿态（附近有同学时自动进入真正双人并肩牵手同行！）
      const beck = Math.sin(t * 4.2) * 0.08;
      limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 2.1)) * 0.015, 0);
      limbs.upperBody.rotation.set(0.04, -0.12, 0.04);
      limbs.headGroup.rotation.set(-0.02, 0.14, 0.10 + beck * 0.4);
      limbs.armR.rotation.set(-0.68 + beck, 0.12, 0.62);
      limbs.forearmR.rotation.set(-0.28 + beck * 0.6, 0, 0.12);
      limbs.armL.rotation.set(0.06, 0, -0.12);
      limbs.forearmL.rotation.set(-0.18, 0, 0);
      break;
    }

    case 'read_book': {
      // 📖 捧书阅读：双手捧着 3D 翻开小书，低头扫读 + 周期性右手翻页 + 若有所思轻点头
      const cyc = t % 6.4;
      const turning = cyc > 4.6 && cyc < 5.7;
      const turnU = turning ? Math.sin(((cyc - 4.6) / 1.1) * Math.PI) : 0;
      const scan = Math.sin(t * 1.45) * 0.14;
      const nod = Math.sin(t * 2.2) * 0.045;
      limbs.bodyRoot.position.set(0, Math.sin(t * 1.8) * 0.012, 0);
      limbs.upperBody.rotation.set(0.11, scan * 0.16, Math.sin(t * 0.9) * 0.025);
      limbs.headGroup.rotation.set(0.28 + nod, scan, Math.sin(t * 0.85) * 0.04);
      limbs.armL.rotation.set(-1.10, 0.28, 0.06);
      limbs.forearmL.rotation.set(-0.82, 0, 0.12);
      limbs.armR.rotation.set(-1.10 - turnU * 0.26, -0.28 + turnU * 0.28, -0.06);
      limbs.forearmR.rotation.set(-0.82 - turnU * 0.18, 0, -0.12 + turnU * 0.22);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiBook) {
          ap.handEmojiBook.visible = true;
          ap.handEmojiBook.position.set(0, 0.485 + Math.sin(t * 1.8) * 0.01, 0.405);
          ap.handEmojiBook.rotation.set(-0.56 + nod * 0.4, 0, turnU * 0.09);
          ap.handEmojiBook.scale.setScalar(1.0);
        }
      }
      break;
    }

    case 'sip_drink': {
      // ☕ 悠闲喝热饮：右手端热饮杯周期性轻抿一口，喝完幸福地轻晃脑袋，杯口热气袅袅上升
      const cyc = t % 5.2;
      const sipU = (cyc > 1.4 && cyc < 3.1) ? Math.sin(((cyc - 1.4) / 1.7) * Math.PI) : 0;
      const happySway = Math.sin(t * 2.3) * 0.08 * (1 - sipU * 0.6);
      limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 1.9)) * 0.014, 0);
      limbs.upperBody.rotation.set(-0.04 * sipU, happySway * 0.4, happySway * 0.35);
      limbs.headGroup.rotation.set(-0.14 * sipU + 0.03, happySway * 0.9, happySway * 0.7);
      limbs.armR.rotation.set(-0.98 - sipU * 0.66, -0.16, -0.04);
      limbs.forearmR.rotation.set(-0.78 - sipU * 0.42, 0, -0.16);
      limbs.armL.rotation.set(-0.12, 0, -0.16);
      limbs.forearmL.rotation.set(-0.22, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiCoffee) {
          ap.handEmojiCoffee.visible = true;
          ap.handEmojiCoffee.scale.setScalar(1.0);
          const sp = ap.handEmojiCoffee.userData.steamPuffs;
          if (Array.isArray(sp)) {
            sp.forEach((pf, idx) => {
              const ph = (t * 1.25 + idx * 0.45) % 1;
              pf.position.set(Math.sin(ph * 6.2 + idx) * 0.022, 0.10 + ph * 0.19, 0);
              pf.scale.setScalar(0.55 + ph * 0.85);
              if (pf.material) pf.material.opacity = (1 - ph) * 0.56;
            });
          }
        }
      }
      break;
    }

    case 'eat_snack': {
      // 🍜 校园干饭：左手托碗 + 右手拿筷子周期性夹菜品味，开心晃头
      const chew = Math.sin(t * 5.2);
      const scoop = Math.max(0, Math.sin(t * 2.3));
      limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 2.3)) * 0.015, 0);
      limbs.upperBody.rotation.set(0.11, 0, Math.sin(t * 1.6) * 0.03);
      limbs.headGroup.rotation.set(0.14 + chew * 0.04, Math.sin(t * 1.3) * 0.08, Math.sin(t * 2.1) * 0.05);
      limbs.armL.rotation.set(-1.08, 0.32, 0.10);
      limbs.forearmL.rotation.set(-0.78, 0, 0.12);
      limbs.armR.rotation.set(-1.32 - scoop * 0.34, -0.22, 0.08);
      limbs.forearmR.rotation.set(-0.88 - scoop * 0.28, 0, -0.14);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiNoodleBowl) {
          ap.handEmojiNoodleBowl.visible = true;
          ap.handEmojiNoodleBowl.position.set(-0.08, 0.47 + scoop * 0.008, 0.40);
          ap.handEmojiNoodleBowl.scale.setScalar(1.0);
        }
        if (ap && ap.handEmojiChopsticks) {
          ap.handEmojiChopsticks.visible = true;
          ap.handEmojiChopsticks.scale.setScalar(1.0);
        }
      }
      break;
    }

    case 'snap_photo': {
      // 📸 校园采风拍照：双手捧拍立得左右找角度 → 咔嚓闪光 → 开心低头欣赏成片
      const cyc = t % 5.6;
      const aiming = cyc < 3.4;
      const flashOn = cyc >= 2.75 && cyc <= 3.05;
      const panY = aiming ? Math.sin(cyc * 1.55) * 0.24 : 0;
      const tiltZ = aiming ? Math.cos(cyc * 1.2) * 0.08 : 0.04;
      const lookDown = !aiming ? Math.sin(((cyc - 3.4) / 2.2) * Math.PI) : 0;
      limbs.bodyRoot.position.set(0, flashOn ? 0.025 : 0, 0);
      limbs.upperBody.rotation.set(0.08 + lookDown * 0.08, panY * 0.6, tiltZ * 0.4);
      limbs.headGroup.rotation.set(0.04 + lookDown * 0.24, panY * 0.5, tiltZ);
      limbs.armL.rotation.set(-1.70 + lookDown * 0.52, 0.26, 0.08);
      limbs.forearmL.rotation.set(-1.05 + lookDown * 0.24, 0, 0.18);
      limbs.armR.rotation.set(-1.70 + lookDown * 0.52, -0.26, -0.08);
      limbs.forearmR.rotation.set(-1.05 + lookDown * 0.24, 0, -0.18);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handPolaroid) {
          ap.handPolaroid.visible = true;
          ap.handPolaroid.position.set(-0.04, -0.02, 0.08);
          ap.handPolaroid.rotation.set(-0.28, 0, 0);
          ap.handPolaroid.scale.setScalar(0.95);
          if (ap.polaroidFlash) {
            ap.polaroidFlash.visible = flashOn;
            if (flashOn) {
              const ft = Math.sin(((cyc - 2.75) / 0.30) * Math.PI);
              ap.polaroidFlash.scale.setScalar(0.85 + ft * 1.15);
            }
          }
        }
      }
      break;
    }

    case 'stretch': {
      // 🙆 畅快伸大懒腰：双臂高举舒展后仰 → 缓缓放下轻晃放松
      const cyc = t % 4.8;
      const lift = cyc < 2.9 ? Math.sin((cyc / 2.9) * Math.PI) : 0;
      const relaxSway = cyc >= 2.9 ? Math.sin((cyc - 2.9) * 3.8) * 0.07 : 0;
      limbs.bodyRoot.position.set(0, lift * 0.045, 0);
      limbs.upperBody.rotation.set(-0.16 * lift, relaxSway * 0.4, Math.sin(t * 2.2) * 0.06 * lift);
      limbs.headGroup.rotation.set(-0.24 * lift, relaxSway * 0.8, Math.sin(t * 2.0) * 0.09 * lift);
      limbs.armL.rotation.set(-2.72 * lift - 0.10 * (1 - lift), 0, -0.36 * lift - 0.08);
      limbs.armR.rotation.set(-2.72 * lift - 0.10 * (1 - lift), 0, 0.36 * lift + 0.08);
      limbs.forearmL.rotation.set(-0.22 * lift - 0.18 * (1 - lift), 0, 0.14 * lift);
      limbs.forearmR.rotation.set(-0.22 * lift - 0.18 * (1 - lift), 0, -0.14 * lift);
      break;
    }

    case 'vibe_music': {
      // 🎵 听歌摇头晃脑：踩节拍轻摇摆 + 脑袋俏皮左右晃 + 飘出 3D 音符
      const beat = t * 5.0;
      const s1 = Math.sin(beat);
      const bounce = Math.abs(Math.sin(beat));
      limbs.bodyRoot.position.set(0, bounce * 0.045, 0);
      limbs.upperBody.rotation.set(0.04, s1 * 0.18, s1 * 0.09);
      limbs.headGroup.rotation.set(bounce * 0.08 - 0.03, -s1 * 0.14, s1 * 0.18);
      limbs.armL.rotation.set(-0.78 + s1 * 0.32, 0.12, -0.24 - bounce * 0.12);
      limbs.forearmL.rotation.set(-0.88 - bounce * 0.22, 0, 0.14);
      limbs.armR.rotation.set(-0.78 - s1 * 0.32, -0.12, 0.24 + bounce * 0.12);
      limbs.forearmR.rotation.set(-0.88 - bounce * 0.22, 0, -0.14);
      limbs.legL.rotation.set(-0.14 * Math.max(0, s1), 0, 0);
      limbs.shinL.rotation.set(0.24 * Math.max(0, s1), 0, 0);
      limbs.legR.rotation.set(-0.14 * Math.max(0, -s1), 0, 0);
      limbs.shinR.rotation.set(0.24 * Math.max(0, -s1), 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.notes) {
          ap.notes.visible = true;
          ap.notes.children.forEach((nd, i) => {
            const ph = (t * 0.92 + i * 0.34) % 1;
            nd.position.set((i - 1) * 0.26 + Math.sin(t * 2.6 + i * 1.9) * 0.09, 0.98 + ph * 0.65, 0.18 + Math.cos(t * 2.1 + i) * 0.08);
            const sc = Math.sin(ph * Math.PI) * 1.05;
            nd.scale.setScalar(Math.max(0.01, sc));
          });
        }
      }
      break;
    }

    case 'ponder': {
      // 🤔 托腮思考 & 东张西望：右手托下巴、左手叉腰，脑袋歪来歪去环顾风景，配合 💭 思考云朵超萌
      const look = Math.sin(t * 1.15);
      const tilt = Math.sin(t * 0.82 + 0.6) * 0.14;
      const breath = Math.sin(t * 2.1) * 0.012;
      limbs.bodyRoot.position.set(0, breath, 0);
      limbs.upperBody.rotation.set(0.04, look * 0.12, tilt * 0.35);
      limbs.headGroup.rotation.set(-0.04 + Math.sin(t * 1.7) * 0.04, look * 0.32, 0.12 + tilt);
      limbs.armR.rotation.set(-1.38, -0.34, -0.14);
      limbs.forearmR.rotation.set(-1.32, 0, -0.24);
      limbs.armL.rotation.set(-0.18, 0.16, -0.38);
      limbs.forearmL.rotation.set(-0.78, 0, 0.36);
      break;
    }

    case 'warmup_jog': {
      // 🏃 体育场热身慢跑：原地活力高抬腿摆臂，元气满满
      const ph = t * 9.2;
      const s = Math.sin(ph);
      const liftL = Math.max(0, s);
      const liftR = Math.max(0, -s);
      limbs.bodyRoot.position.set(0, Math.abs(s) * 0.075, 0);
      limbs.upperBody.rotation.set(0.09, -s * 0.14, s * 0.04);
      limbs.headGroup.rotation.set(-0.04, s * 0.08, 0);
      limbs.legL.rotation.set(-liftL * 0.85 + liftR * 0.22, 0, 0);
      limbs.shinL.rotation.set(liftL * 1.12, 0, 0);
      limbs.legR.rotation.set(-liftR * 0.85 + liftL * 0.22, 0, 0);
      limbs.shinR.rotation.set(liftR * 1.12, 0, 0);
      limbs.armL.rotation.set(s * 0.72 - 0.18, 0, -0.14);
      limbs.forearmL.rotation.set(-1.12, 0, 0.10);
      limbs.armR.rotation.set(-s * 0.72 - 0.18, 0, 0.14);
      limbs.forearmR.rotation.set(-1.12, 0, -0.10);
      break;
    }

    case 'play_basketball': {
      // 🏀 篮球场运球 + 跳投循环（0~2.8s 压重心节奏运球，2.8~4.2s 起跳举球投篮）
      const cyc = t % 4.2;
      const ap = !isSil ? ensureActionProps(limbs) : null;
      if (cyc < 2.8) {
        const bPh = cyc * 7.4;
        const bounce = Math.abs(Math.sin(bPh));
        const sway = Math.sin(cyc * 2.4);
        limbs.bodyRoot.position.set(sway * 0.04, -0.07 + bounce * 0.035, 0);
        limbs.upperBody.rotation.set(0.22, -0.18 + sway * 0.14, sway * 0.05);
        limbs.headGroup.rotation.set(-0.14, 0.12 - sway * 0.10, 0);
        limbs.legL.rotation.set(-0.34, 0.10, -0.08);
        limbs.shinL.rotation.set(0.56, 0, 0);
        limbs.legR.rotation.set(-0.28, -0.10, 0.08);
        limbs.shinR.rotation.set(0.48, 0, 0);
        // 左手护球微抬，右手随球弹跳有力拍球
        limbs.armL.rotation.set(-0.62, 0.28, -0.32);
        limbs.forearmL.rotation.set(-0.82, 0, 0.25);
        limbs.armR.rotation.set(-0.48 - bounce * 0.36, -0.12, 0.18);
        limbs.forearmR.rotation.set(-0.92 + bounce * 0.42, 0, -0.10);
        if (ap && ap.handBasketball) {
          ap.handBasketball.visible = true;
          ap.handBasketball.position.set(-0.32 + sway * 0.04, 0.14 + bounce * 0.56, 0.36);
          ap.handBasketball.rotation.set(cyc * 5.2, cyc * 2.1, 0);
        }
      } else {
        const sp = (cyc - 2.8) / 1.4; // 0..1 跳投
        const jump = Math.sin(Math.min(1, sp * 1.25) * Math.PI);
        const lift = Math.sin(Math.min(1, sp * 1.4) * Math.PI * 0.5);
        const release = Math.max(0, (sp - 0.45) / 0.55);
        limbs.bodyRoot.position.set(0, -0.06 * (1 - jump) + jump * 0.22, 0);
        limbs.upperBody.rotation.set(0.10 * (1 - lift) - 0.08 * lift, 0, 0);
        limbs.headGroup.rotation.set(-0.26 * lift, 0, 0);
        limbs.legL.rotation.set(-0.22 * (1 - jump) + 0.14 * jump, 0, -0.05);
        limbs.shinL.rotation.set(0.42 * (1 - jump) + 0.18 * jump, 0, 0);
        limbs.legR.rotation.set(-0.22 * (1 - jump) + 0.14 * jump, 0, 0.05);
        limbs.shinR.rotation.set(0.42 * (1 - jump) + 0.18 * jump, 0, 0);
        limbs.armL.rotation.set(-2.35 * lift, 0.22, -0.12);
        limbs.forearmL.rotation.set(-0.48 * (1 - release * 0.65), 0, 0.18);
        limbs.armR.rotation.set(-2.55 * lift, -0.18, 0.12);
        limbs.forearmR.rotation.set(-0.42 * (1 - release * 0.75), 0, -0.12);
        if (ap && ap.handBasketball) {
          ap.handBasketball.visible = true;
          const arcY = 1.42 + lift * 0.38 + Math.sin(release * Math.PI) * 0.85;
          const arcZ = 0.24 + release * 1.25;
          ap.handBasketball.position.set(0.06 * (1 - release), arcY, arcZ);
          ap.handBasketball.rotation.set(-t * 8.5, 0.4, 0);
        }
      }
      break;
    }

    case 'play_football': {
      // ⚽ 足球场踩球盘带 + 抽射传球循环（0~2.2s 左右脚节奏控球，2.2~3.2s 摆腿踢球）
      const cyc = t % 3.2;
      const ap = !isSil ? ensureActionProps(limbs) : null;
      if (cyc < 2.2) {
        const ph = cyc * 6.8;
        const s = Math.sin(ph);
        const tapL = Math.max(0, s);
        const tapR = Math.max(0, -s);
        limbs.bodyRoot.position.set(s * 0.045, Math.abs(s) * 0.045, 0);
        limbs.upperBody.rotation.set(0.14, -s * 0.16, s * 0.06);
        limbs.headGroup.rotation.set(0.24, s * 0.08, 0);
        limbs.legL.rotation.set(-tapL * 0.68 + tapR * 0.14, 0.06, -0.06);
        limbs.shinL.rotation.set(tapL * 0.62, 0, 0);
        limbs.legR.rotation.set(-tapR * 0.68 + tapL * 0.14, -0.06, 0.06);
        limbs.shinR.rotation.set(tapR * 0.62, 0, 0);
        limbs.armL.rotation.set(-0.22 + s * 0.28, 0, -0.36);
        limbs.forearmL.rotation.set(-0.65, 0, 0.16);
        limbs.armR.rotation.set(-0.22 - s * 0.28, 0, 0.36);
        limbs.forearmR.rotation.set(-0.65, 0, -0.16);
        if (ap && ap.footSoccerBall) {
          ap.footSoccerBall.visible = true;
          ap.footSoccerBall.position.set(-s * 0.18, 0.125 + Math.abs(s) * 0.03, 0.42);
          ap.footSoccerBall.rotation.set(cyc * 4.5, 0, -s * 3.2);
        }
      } else {
        const kp = (cyc - 2.2) / 1.0; // 0..1 蓄力抽射
        const swing = kp < 0.38 ? -(kp / 0.38) : Math.sin(((kp - 0.38) / 0.62) * Math.PI);
        limbs.bodyRoot.position.set(-0.04, 0.03 * Math.max(0, swing), 0);
        limbs.upperBody.rotation.set(0.12 - swing * 0.16, -swing * 0.28, -0.10);
        limbs.headGroup.rotation.set(0.18 - swing * 0.18, swing * 0.14, 0);
        limbs.legL.rotation.set(-0.18, 0.08, -0.10);
        limbs.shinL.rotation.set(0.28, 0, 0);
        limbs.legR.rotation.set(swing < 0 ? (-swing * 0.78) : (-swing * 1.15), -0.05, 0.08);
        limbs.shinR.rotation.set(swing < 0 ? (-swing * 0.85) : (0.18 * (1 - swing)), 0, 0);
        limbs.armL.rotation.set(-0.42 + swing * 0.45, 0, -0.52);
        limbs.forearmL.rotation.set(-0.55, 0, 0.18);
        limbs.armR.rotation.set(-0.18 - swing * 0.35, 0, 0.44);
        limbs.forearmR.rotation.set(-0.52, 0, -0.16);
        if (ap && ap.footSoccerBall) {
          ap.footSoccerBall.visible = true;
          const kickProg = Math.max(0, (kp - 0.42) / 0.58);
          const arc = Math.sin(kickProg * Math.PI);
          ap.footSoccerBall.position.set(0.08, 0.125 + arc * 0.62, 0.44 + arc * 1.35);
          ap.footSoccerBall.rotation.set(-t * 11.0, 0.3, 0);
        }
      }
      break;
    }

    case 'chat_talk': {
      // 💬 手舞足蹈热聊：双人碰面小剧场专用，双手交替比划 + 开心点头倾听 + 身体微前倾互动
      const g1 = Math.sin(t * 5.2);
      const g2 = Math.cos(t * 3.8);
      const nod = Math.sin(t * 3.2) * 0.09;
      limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 2.6)) * 0.018, 0);
      limbs.upperBody.rotation.set(0.06, g2 * 0.14, g1 * 0.05);
      limbs.headGroup.rotation.set(nod, -g2 * 0.12, g1 * 0.09);
      limbs.armL.rotation.set(-0.82 + g1 * 0.34, 0.24, -0.22 - Math.abs(g1) * 0.18);
      limbs.forearmL.rotation.set(-0.88 - g1 * 0.26, 0, 0.22);
      limbs.armR.rotation.set(-0.86 - g2 * 0.38, -0.24, 0.22 + Math.abs(g2) * 0.18);
      limbs.forearmR.rotation.set(-0.92 + g2 * 0.28, 0, -0.22);
      break;
    }

    case 'dorm_shower': {
      // 🚿 淋浴房洗澡：顶喷花洒细密落水 + 袅袅白蒸汽 + 双手搓洗头发/肩膀 + 全身像素马赛克打码！
      const cyc = t % 6.0;
      const washHair = cyc < 3.4;
      const rub = Math.sin(t * 7.8);
      const rub2 = Math.cos(t * 6.4);
      limbs.bodyRoot.position.set(0, Math.sin(t * 2.4) * 0.012, 0);
      limbs.upperBody.rotation.set(washHair ? -0.05 : 0.06, rub2 * 0.08, rub * 0.03);
      limbs.headGroup.rotation.set(washHair ? (-0.18 + Math.sin(t * 3.1) * 0.06) : (0.06 + Math.sin(t * 2.5) * 0.04), rub * 0.12, rub2 * 0.08);
      if (washHair) {
        limbs.armL.rotation.set(-2.35 + rub * 0.18, 0.28, -0.22);
        limbs.forearmL.rotation.set(-1.15 - rub * 0.16, 0, 0.35);
        limbs.armR.rotation.set(-2.35 - rub * 0.18, -0.28, 0.22);
        limbs.forearmR.rotation.set(-1.15 + rub * 0.16, 0, -0.35);
      } else {
        limbs.armL.rotation.set(-0.95 + rub * 0.22, 0.38, 0.12);
        limbs.forearmL.rotation.set(-1.05 - rub2 * 0.18, 0, 0.38);
        limbs.armR.rotation.set(-1.02 - rub * 0.22, -0.38, -0.12);
        limbs.forearmR.rotation.set(-1.02 + rub2 * 0.18, 0, -0.38);
      }
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.privacyMosaicFx) {
          ap.privacyMosaicFx.visible = true;
          ap.privacyMosaicFx.position.set(0, 0.02, 0);
          ap.privacyMosaicFx.scale.set(1.04, 1.04, 1.06);
          const mats = ap.privacyMosaicFx.userData.mosaicMats || [];
          const tickStep = Math.floor(t * 5.6);
          for (let i = 0; i < ap.mosaicBlocks.length; i++) {
            const mb = ap.mosaicBlocks[i];
            const pulse = 0.90 + 0.16 * Math.sin(t * 7.2 + mb.userData.phase);
            mb.scale.setScalar(pulse);
            if (mats.length) mb.material = mats[(mb.userData.matIdx + tickStep + (i % 4)) % mats.length];
          }
        }
        if (ap && ap.showerWaterFx) {
          ap.showerWaterFx.visible = true;
          for (const d of ap.showerDrops) {
            const ph = (t * 2.15 + d.userData.ph) % 1;
            d.position.set(d.userData.ox, 2.02 - ph * 1.88, d.userData.oz);
            d.scale.set(1, 0.75 + Math.sin(ph * Math.PI) * 0.5, 1);
          }
          for (const s of ap.showerSteams) {
            const ph = (t * 0.42 + s.userData.ph) % 1;
            s.position.set(
              s.userData.ox + Math.sin(ph * 5.2 + s.userData.ph * 6) * 0.08,
              0.42 + ph * 1.55,
              s.userData.oz + Math.cos(ph * 4.4 + s.userData.ph * 5) * 0.08
            );
            s.scale.setScalar(0.65 + ph * 1.15);
            if (s.material) s.material.opacity = Math.sin(ph * Math.PI) * 0.42;
          }
        }
      }
      break;
    }

    case 'dorm_laundry': {
      // 🧺 干区滚筒洗衣机洗衣服：弯腰放衣物 → 倒洗衣液按启动键 → 站直看滚筒转 + 飘浮小肥皂泡泡
      const cyc = t % 6.6;
      const loading = cyc < 2.6;
      const pouring = cyc >= 2.6 && cyc < 4.4;
      const sway = Math.sin(t * 2.2);
      if (loading) {
        const bend = Math.sin((cyc / 2.6) * Math.PI);
        limbs.bodyRoot.position.set(0, -0.06 * bend, 0.02 * bend);
        limbs.upperBody.rotation.set(0.36 * bend, sway * 0.05, 0);
        limbs.headGroup.rotation.set(0.22 * bend, sway * 0.08, 0);
        limbs.legL.rotation.set(-0.22 * bend, 0, 0);
        limbs.shinL.rotation.set(0.42 * bend, 0, 0);
        limbs.legR.rotation.set(-0.22 * bend, 0, 0);
        limbs.shinR.rotation.set(0.42 * bend, 0, 0);
        limbs.armL.rotation.set(-0.92 - 0.35 * bend, 0.18, 0.06);
        limbs.forearmL.rotation.set(-0.48, 0, 0.14);
        limbs.armR.rotation.set(-0.92 - 0.35 * bend, -0.18, -0.06);
        limbs.forearmR.rotation.set(-0.48, 0, -0.14);
      } else if (pouring) {
        const u = Math.sin(((cyc - 2.6) / 1.8) * Math.PI);
        limbs.bodyRoot.position.set(0, 0, 0);
        limbs.upperBody.rotation.set(0.10, -0.06 * u, 0);
        limbs.headGroup.rotation.set(0.14, 0.06, 0);
        limbs.armR.rotation.set(-1.18 - 0.18 * u, -0.14, 0.12 * u);
        limbs.forearmR.rotation.set(-0.62 - 0.25 * u, 0, -0.22 * u);
        limbs.armL.rotation.set(-0.22, 0.10, -0.14);
        limbs.forearmL.rotation.set(-0.32, 0, 0);
      } else {
        limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 1.9)) * 0.012, 0);
        limbs.upperBody.rotation.set(0.04, sway * 0.06, sway * 0.025);
        limbs.headGroup.rotation.set(0.12, sway * 0.10, sway * 0.04);
        limbs.armL.rotation.set(-0.18, 0.12, -0.26);
        limbs.forearmL.rotation.set(-0.72, 0, 0.30);
        limbs.armR.rotation.set(-0.18, -0.12, 0.26);
        limbs.forearmR.rotation.set(-0.72, 0, -0.30);
      }
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.soapBubblesFx) {
          ap.soapBubblesFx.visible = true;
          for (const b of ap.soapBubbles) {
            const ph = (t * 0.58 + b.userData.ph) % 1;
            b.position.set(
              b.userData.ox + Math.sin(t * 2.6 + b.userData.ph * 8) * 0.06,
              0.55 + ph * 0.92,
              b.userData.oz + 0.18
            );
            b.scale.setScalar(0.65 + Math.sin(ph * Math.PI) * 0.72);
            if (b.material) b.material.opacity = Math.sin(ph * Math.PI) * 0.78;
          }
        }
      }
      break;
    }

    case 'dorm_wash': {
      // 🪥 洗漱台照镜子刷牙洗脸：右手像素牙刷来回刷牙 ↔ 双手掬水洗脸 + 小泡沫
      const cyc = t % 6.2;
      const brushing = cyc < 4.0;
      const brushWave = Math.sin(t * 11.5);
      limbs.bodyRoot.position.set(0, Math.sin(t * 2.2) * 0.01, 0);
      if (brushing) {
        limbs.upperBody.rotation.set(0.07, Math.sin(t * 1.4) * 0.04, 0);
        limbs.headGroup.rotation.set(-0.02 + Math.sin(t * 2.4) * 0.04, Math.sin(t * 1.6) * 0.09, brushWave * 0.03);
        limbs.armR.rotation.set(-1.42, -0.26 + brushWave * 0.07, -0.10);
        limbs.forearmR.rotation.set(-1.26, 0, -0.22 + brushWave * 0.14);
        limbs.armL.rotation.set(-0.22, 0.12, -0.14);
        limbs.forearmL.rotation.set(-0.34, 0, 0.12);
      } else {
        const splash = Math.sin(((cyc - 4.0) / 2.2) * Math.PI * 2);
        limbs.upperBody.rotation.set(0.20, 0, 0);
        limbs.headGroup.rotation.set(0.24 - splash * 0.08, 0, 0);
        limbs.armL.rotation.set(-1.32 - splash * 0.24, 0.24, 0.08);
        limbs.forearmL.rotation.set(-1.12, 0, 0.22);
        limbs.armR.rotation.set(-1.32 - splash * 0.24, -0.24, -0.08);
        limbs.forearmR.rotation.set(-1.12, 0, -0.22);
      }
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handToothbrush) ap.handToothbrush.visible = brushing;
        if (ap && ap.soapBubblesFx) {
          ap.soapBubblesFx.visible = true;
          for (const b of ap.soapBubbles) {
            const ph = (t * 0.72 + b.userData.ph) % 1;
            b.position.set(
              b.userData.ox * 0.65 + Math.sin(t * 3.1 + b.userData.ph * 6) * 0.04,
              1.02 + ph * 0.45,
              0.24 + (b.userData.ph % 0.2) * 0.3
            );
            b.scale.setScalar(0.45 + Math.sin(ph * Math.PI) * 0.45);
            if (b.material) b.material.opacity = Math.sin(ph * Math.PI) * 0.68;
          }
        }
      }
      break;
    }

    case 'corridor_recite': {
      // 📖 走廊大声背书：双手捧 3D 课本，低头读一段 → 抬头闭眼摇头晃脑默背一段 → 翻页继续背！
      const cyc = t % 7.4;
      const reciting = cyc >= 3.0 && cyc < 5.8;
      const turning = cyc >= 5.8 && cyc < 6.8;
      const turnU = turning ? Math.sin(((cyc - 5.8) / 1.0) * Math.PI) : 0;
      const reciteNod = Math.sin(t * 3.6);
      const sway = Math.sin(t * 1.55);
      limbs.bodyRoot.position.set(0, Math.abs(Math.sin(t * 2.1)) * 0.014, 0);
      limbs.upperBody.rotation.set(reciting ? -0.04 : 0.09, sway * 0.10, sway * 0.03);
      limbs.headGroup.rotation.set(
        reciting ? (-0.12 + reciteNod * 0.09) : (0.26 + Math.sin(t * 2.4) * 0.05),
        reciting ? (sway * 0.22) : (Math.sin(t * 1.5) * 0.12),
        reciting ? (reciteNod * 0.07) : (sway * 0.03)
      );
      limbs.armL.rotation.set(-1.12, 0.28, 0.06);
      limbs.forearmL.rotation.set(-0.84, 0, 0.14);
      limbs.armR.rotation.set(
        reciting ? (-1.05 + reciteNod * 0.14) : (-1.12 - turnU * 0.24),
        -0.28 + turnU * 0.26,
        -0.06
      );
      limbs.forearmR.rotation.set(
        reciting ? (-0.82 - reciteNod * 0.12) : (-0.84 - turnU * 0.18),
        0,
        -0.14 + turnU * 0.22
      );
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handEmojiBook) {
          ap.handEmojiBook.visible = true;
          ap.handEmojiBook.position.set(0, 0.50 + Math.sin(t * 2.1) * 0.01, 0.41);
          ap.handEmojiBook.rotation.set(reciting ? -0.32 : -0.58, 0, turnU * 0.10);
          ap.handEmojiBook.scale.setScalar(1.04);
        }
      }
      break;
    }

    case 'dorm_balcony': {
      // 🌤️ 北阳台晾衣服 & 吹风看风景：举起双手整理晾衣杆上的衣物 ↔ 扶栏远眺吹风深呼吸
      const cyc = t % 6.8;
      const hanging = cyc < 3.6;
      const wave = Math.sin(t * 3.2);
      limbs.bodyRoot.position.set(0, Math.sin(t * 1.7) * 0.015, 0);
      if (hanging) {
        const reach = Math.sin((cyc / 3.6) * Math.PI);
        limbs.upperBody.rotation.set(-0.08 * reach, wave * 0.06, 0);
        limbs.headGroup.rotation.set(-0.24 * reach, wave * 0.10, 0);
        limbs.armL.rotation.set(-2.38 * reach - 0.25, 0.14, -0.18);
        limbs.forearmL.rotation.set(-0.35 + wave * 0.14, 0, 0.12);
        limbs.armR.rotation.set(-2.38 * reach - 0.25, -0.14, 0.18);
        limbs.forearmR.rotation.set(-0.35 - wave * 0.14, 0, -0.12);
      } else {
        limbs.upperBody.rotation.set(0.06, Math.sin(t * 0.9) * 0.08, 0);
        limbs.headGroup.rotation.set(-0.08 + Math.sin(t * 1.4) * 0.04, Math.sin(t * 0.85) * 0.24, Math.sin(t * 1.1) * 0.04);
        limbs.armL.rotation.set(-0.52, 0.12, -0.12);
        limbs.forearmL.rotation.set(-0.44, 0, 0.14);
        limbs.armR.rotation.set(-0.52, -0.12, 0.12);
        limbs.forearmR.rotation.set(-0.44, 0, -0.14);
      }
      break;
    }

    default:
      break;
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const fl = Math.sin(t * 4.2) * 0.16;
    limbs.bandTailL.rotation.set(-0.20 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.32 - fl,  0.22, 0);
  }
}

const _RIDE_HIP_BASE = 11.6 * 0.055 * 0.94;     // 0.600m（bodyRoot 基准下的髋关节高度）
const _RIDE_SHOULDER_DY = 9.2 * 0.055 * 0.94;   // 0.476m（髋关节到肩关节距离）
const _RIDE_LEG_L1 = 5.8 * 0.055 * 0.94;        // 0.300m（大腿长）
const _RIDE_LEG_L2 = 5.7 * 0.055 * 0.94;        // 0.295m（小腿至鞋底长）
const _RIDE_ARM_L1 = 4.0 * 0.055 * 0.94;        // 0.207m（上臂长）
const _RIDE_ARM_L2 = 4.25 * 0.055 * 0.94;       // 0.220m（前臂至掌心长）

function solve2BoneYZ(dy, dz, l1, l2, bendSign) {
  const dist = THREE.MathUtils.clamp(Math.hypot(dz, dy), 0.08, l1 + l2 - 0.012);
  const rayX = -Math.atan2(dz, -dy);
  const cosH = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const halfH = Math.acos(cosH);
  const cosK = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const flex = Math.PI - Math.acos(cosK);
  return {
    rx1: rayX + bendSign * halfH,
    rx2: -bendSign * flex,
  };
}

/**
 * 为骑行状态的小人应用自行车（踩踏+前倾握把）、电动车（坐垫平踩脚踏+微仰迎风）或沙河电动滑板车（前后错步站立滑行+双手握 T 把）联动姿态
 */
export function applyRidePose(limbs, isScooter = false, crankPhase = 0, speedRatio = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);

  const steerLean = Number.isFinite(opts?.steerLean) ? opts.steerLean : 0;
  const spd = THREE.MathUtils.clamp(speedRatio, 0, 1);
  const ph = Number.isFinite(crankPhase) ? crankPhase : 0;
  const isKickScooter = !!opts?.isKickScooter;

  if (isKickScooter) {
    // 沙河独有电动滑板车站立滑行姿态：左脚在前、右脚在后稳踩 y=0.145 防滑长底板，微曲膝缓冲、上身迎风前倾、双手握紧 y=1.135 T字平把
    const bodyY = 0.122;
    const bodyZ = -0.055;
    const torsoLean = 0.12 + spd * 0.07;
    const stanceYaw = 0.14; // 略微侧身站立滑行更自然帅气且大腿严密贴合衣摆零露角
    limbs.bodyRoot.position.set(0, bodyY, bodyZ);
    limbs.upperBody.rotation.set(torsoLean, stanceYaw * 0.35 - steerLean * 0.16, 0);
    limbs.headGroup.rotation.set(-torsoLean * 0.72, -stanceYaw * 0.25 - steerLean * 0.42, -steerLean * 0.12);

    const hipY = bodyY + _RIDE_HIP_BASE;
    const deckY = 0.145;
    const legL = solve2BoneYZ(deckY - hipY,  0.055 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    const legR = solve2BoneYZ(deckY - hipY, -0.165 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    limbs.legL.rotation.set(legL.rx1,  0.06, -0.02);
    limbs.shinL.rotation.set(legL.rx2, 0, 0);
    limbs.legR.rotation.set(legR.rx1, -0.12,  0.03);
    limbs.shinR.rotation.set(legR.rx2, 0, 0);

    const shY = hipY + _RIDE_SHOULDER_DY * Math.cos(torsoLean);
    const shZ = bodyZ + _RIDE_SHOULDER_DY * Math.sin(torsoLean);
    const arm = solve2BoneYZ(1.135 - shY, 0.250 - shZ, _RIDE_ARM_L1, _RIDE_ARM_L2, 1);
    limbs.armL.rotation.set(arm.rx1, 0, 0.04);
    limbs.forearmL.rotation.set(arm.rx2, 0, 0);
    limbs.armR.rotation.set(arm.rx1, 0, -0.04);
    limbs.forearmR.rotation.set(arm.rx2, 0, 0);
  } else if (isScooter) {
    const bodyY = 0.14;
    const bodyZ = -0.14;
    const torsoLean = 0.17 + spd * 0.06;
    limbs.bodyRoot.position.set(0, bodyY, bodyZ);
    limbs.upperBody.rotation.set(torsoLean, -steerLean * 0.14, 0);
    limbs.headGroup.rotation.set(-torsoLean * 0.72, -steerLean * 0.45, -steerLean * 0.12);

    const hipY = bodyY + _RIDE_HIP_BASE;
    const footY = 0.305;
    const legL = solve2BoneYZ(footY - hipY, 0.065 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    const legR = solve2BoneYZ(footY - hipY, 0.095 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    limbs.legL.rotation.set(legL.rx1, 0.06, -0.05);
    limbs.shinL.rotation.set(legL.rx2, 0, 0);
    limbs.legR.rotation.set(legR.rx1, -0.06, 0.05);
    limbs.shinR.rotation.set(legR.rx2, 0, 0);

    const shY = hipY + _RIDE_SHOULDER_DY * Math.cos(torsoLean);
    const shZ = bodyZ + _RIDE_SHOULDER_DY * Math.sin(torsoLean);
    const arm = solve2BoneYZ(0.950 - shY, 0.275 - shZ, _RIDE_ARM_L1, _RIDE_ARM_L2, 1);
    limbs.armL.rotation.set(arm.rx1, 0, 0.03);
    limbs.forearmL.rotation.set(arm.rx2, 0, 0);
    limbs.armR.rotation.set(arm.rx1, 0, -0.03);
    limbs.forearmR.rotation.set(arm.rx2, 0, 0);
  } else {
    const bob = spd > 0.08 ? Math.sin(ph * 2) * 0.008 * spd : 0;
    const bodyY = 0.21 + bob;
    const bodyZ = -0.175;
    const torsoLean = 0.33 + spd * 0.07;
    limbs.bodyRoot.position.set(0, bodyY, bodyZ);
    limbs.upperBody.rotation.set(torsoLean, -steerLean * 0.16, 0);
    limbs.headGroup.rotation.set(-torsoLean * 0.68, -steerLean * 0.45, -steerLean * 0.14);

    // 右脚踏初值相对五通(0, 0.290, -0.075)为 dy0=-0.075, dz0=+0.090；随 crank.rotation.x = ph 绕 +X 旋转
    const bbY = 0.290;
    const bbZ = -0.075;
    const dy0 = -0.075;
    const dz0 = 0.090;
    const sinP = Math.sin(ph);
    const cosP = Math.cos(ph);
    const rPedalY = bbY + (dy0 * cosP - dz0 * sinP) + 0.020;
    const rPedalZ = bbZ + (dy0 * sinP + dz0 * cosP);
    const lPedalY = bbY + (-dy0 * cosP + dz0 * sinP) + 0.020;
    const lPedalZ = bbZ + (-dy0 * sinP - dz0 * cosP);

    const hipY = bodyY + _RIDE_HIP_BASE;
    const legL = solve2BoneYZ(lPedalY - hipY, lPedalZ - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    const legR = solve2BoneYZ(rPedalY - hipY, rPedalZ - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    limbs.legL.rotation.set(legL.rx1, 0.03, -0.03);
    limbs.shinL.rotation.set(legL.rx2, 0, 0);
    limbs.legR.rotation.set(legR.rx1, -0.03, 0.03);
    limbs.shinR.rotation.set(legR.rx2, 0, 0);

    const shY = hipY + _RIDE_SHOULDER_DY * Math.cos(torsoLean);
    const shZ = bodyZ + _RIDE_SHOULDER_DY * Math.sin(torsoLean);
    const arm = solve2BoneYZ(1.000 - shY, 0.300 - shZ, _RIDE_ARM_L1, _RIDE_ARM_L2, 1);
    limbs.armL.rotation.set(arm.rx1, 0, 0.02);
    limbs.forearmL.rotation.set(arm.rx2, 0, 0);
    limbs.armR.rotation.set(arm.rx1, 0, -0.02);
    limbs.forearmR.rotation.set(arm.rx2, 0, 0);
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const tNow = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
    const wind = 0.25 + spd * 0.85;
    const fl = Math.sin(tNow * (5 + spd * 8)) * (0.10 + spd * 0.14);
    limbs.bandTailL.rotation.set(-0.20 - wind * 0.28 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.28 - wind * 0.32 - fl, 0.22, 0);
  }
}

/**
 * 为自行车后货架 / 电动车后座乘客应用可见乘车姿态（自然端坐 + 轻扶前座 + 迎风飘带）
 */
export function applyPillionPose(limbs, isScooter = false, speedRatio = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);

  const steerLean = Number.isFinite(opts?.steerLean) ? opts.steerLean : 0;
  const spd = THREE.MathUtils.clamp(speedRatio, 0, 1);
  const tNow = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const sway = Math.sin(tNow * 3.4) * 0.05 * (0.4 + spd * 0.6);

  if (isScooter) {
    limbs.bodyRoot.position.set(0, 0.17, -0.45);
    limbs.upperBody.rotation.set(0.14 + spd * 0.05, -steerLean * 0.14, 0);
    limbs.headGroup.rotation.set(-0.10, -steerLean * 0.42, -steerLean * 0.12);
    limbs.legL.rotation.set(-1.12, 0.16, -0.10);
    limbs.shinL.rotation.set(1.26 + sway, 0, 0);
    limbs.legR.rotation.set(-1.12, -0.16, 0.10);
    limbs.shinR.rotation.set(1.26 - sway, 0, 0);
    limbs.armL.rotation.set(-0.66, 0.10, 0.08);
    limbs.forearmL.rotation.set(-0.52, 0, 0);
    limbs.armR.rotation.set(-0.66, -0.10, -0.08);
    limbs.forearmR.rotation.set(-0.52, 0, 0);
  } else {
    limbs.bodyRoot.position.set(0, 0.09, -0.49);
    limbs.upperBody.rotation.set(0.16 + spd * 0.06, -steerLean * 0.15, 0);
    limbs.headGroup.rotation.set(-0.12, -steerLean * 0.44, -steerLean * 0.14);
    limbs.legL.rotation.set(-0.92, 0.20, -0.15);
    limbs.shinL.rotation.set(1.18 + sway * 1.4, 0, 0);
    limbs.legR.rotation.set(-0.92, -0.20, 0.15);
    limbs.shinR.rotation.set(1.18 - sway * 1.4, 0, 0);
    limbs.armL.rotation.set(-0.74, 0.10, 0.09);
    limbs.forearmL.rotation.set(-0.58, 0, 0);
    limbs.armR.rotation.set(-0.74, -0.10, -0.09);
    limbs.forearmR.rotation.set(-0.58, 0, 0);
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const wind = 0.25 + spd * 0.85;
    const fl = Math.sin(tNow * (5 + spd * 8)) * (0.10 + spd * 0.14);
    limbs.bandTailL.rotation.set(-0.20 - wind * 0.28 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.28 - wind * 0.32 - fl, 0.22, 0);
  }
}

export function applyAirbornePose(limbs, state = null) {
  if (!limbs) return;
  hideActionProps(limbs);
  const vy = Number.isFinite(state?.velY) ? state.velY : 0;
  const rise = THREE.MathUtils.clamp(vy / 12.2, -1, 1);
  const lead = (state?.jumpLeadSide ?? 1) >= 0 ? 1 : -1;
  const upK = Math.max(0, rise);
  const dnK = Math.max(0, -rise);

  // 基础魔兽式舒展腾空/舒缓下落姿态（一段跳 & 二段翻滚完成后无缝衔接共用，0 突变卡顿）
  const baseBodyX = 0.08 + dnK * 0.08 - upK * 0.12;
  const baseBodyY = lead * 0.06 * upK;
  const baseHeadX = -0.05 * upK + 0.08 * dnK;
  const fLegX = -0.54 * upK - 0.18;
  const fShinX = 0.88 * upK + 0.36;
  const bLegX = 0.26 * upK + 0.05;
  const bShinX = 0.44 * upK + 0.24;
  const baseArmOut = 0.32 + dnK * 0.22;
  const baseArmLX = -0.46 * upK - 0.22 - 0.24 * dnK + lead * 0.16 * upK;
  const baseArmRX = -0.46 * upK - 0.22 - 0.24 * dnK - lead * 0.16 * upK;
  const baseForeX = -0.58 + dnK * 0.16;

  const legLX = lead > 0 ? fLegX : bLegX;
  const legRX = lead > 0 ? bLegX : fLegX;
  const shinLX = lead > 0 ? fShinX : bShinX;
  const shinRX = lead > 0 ? bShinX : fShinX;

  // 冰面花滑 360° 竖直轴优雅转体跳（旋转期间双臂收拢胸前、单膝微提）
  const skateSpinTimer = state?.skateSpinTimer || 0;
  if (skateSpinTimer > 0) {
    const skateSpinDur = Math.max(0.01, state?.skateSpinDur || 0.56);
    const sp = 1 - THREE.MathUtils.clamp(skateSpinTimer / skateSpinDur, 0, 1);
    const spinAng = sp * Math.PI * 2;
    limbs.bodyRoot.position.set(0, 0.04, 0);
    limbs.bodyRoot.rotation.set(0, spinAng, 0);
    limbs.upperBody.rotation.set(0.06, 0, 0);
    limbs.headGroup.rotation.set(-0.04, 0, 0);
    limbs.legL.rotation.set(-0.12, 0, -0.05);
    limbs.shinL.rotation.set(0.24, 0, 0);
    limbs.legR.rotation.set(-0.34, -0.08, 0.10);
    limbs.shinR.rotation.set(0.76, 0, 0);
    limbs.armL.rotation.set(-0.72, 0.25, -0.24);
    limbs.armR.rotation.set(-0.72, -0.25, 0.24);
    limbs.forearmL.rotation.set(-0.96, 0, 0.38);
    limbs.forearmR.rotation.set(-0.96, 0, -0.38);
    return;
  }

  // 二段跳：剑网3轻功式丝滑 360° 空中前滚翻（均匀柔和收尾，消除末尾 355°~360° 滞停感，与基础下落姿态连续插值零跳变！）
  const flipDur = Math.max(0.01, state?.flipDur || 0.46);
  const flipTime = state?.flipTime || 0;
  if (state?.flipActive && flipTime < flipDur) {
    const p = THREE.MathUtils.clamp(flipTime / flipDur, 0, 1);
    const spinP = 1 - Math.pow(1 - p, 1.65);
    const ang = THREE.MathUtils.clamp(spinP, 0, 1) * Math.PI * 2;
    const cy = 0.74;
    let tuck = 1;
    if (p < 0.18) tuck = Math.sin((p / 0.18) * Math.PI * 0.5);
    else if (p > 0.72) tuck = Math.cos(((p - 0.72) / 0.28) * Math.PI * 0.5);

    limbs.bodyRoot.rotation.set(ang, 0, 0);
    limbs.bodyRoot.position.set(0, cy - cy * Math.cos(ang), -cy * Math.sin(ang));
    limbs.upperBody.rotation.set(THREE.MathUtils.lerp(baseBodyX, 0.42, tuck), THREE.MathUtils.lerp(baseBodyY, lead * 0.08, tuck), 0);
    limbs.headGroup.rotation.set(THREE.MathUtils.lerp(baseHeadX, 0.32, tuck), 0, 0);

    const tuckFLeg = -1.08, tuckBLeg = -0.68;
    const tuckFShin = 1.56, tuckBShin = 1.24;
    limbs.legL.rotation.set(THREE.MathUtils.lerp(legLX, lead > 0 ? tuckFLeg : tuckBLeg, tuck), 0, -0.05);
    limbs.legR.rotation.set(THREE.MathUtils.lerp(legRX, lead > 0 ? tuckBLeg : tuckFLeg, tuck), 0, 0.05);
    limbs.shinL.rotation.set(THREE.MathUtils.lerp(shinLX, lead > 0 ? tuckFShin : tuckBShin, tuck), 0, 0);
    limbs.shinR.rotation.set(THREE.MathUtils.lerp(shinRX, lead > 0 ? tuckBShin : tuckFShin, tuck), 0, 0);

    limbs.armL.rotation.set(THREE.MathUtils.lerp(baseArmLX, 0.55, tuck), 0, THREE.MathUtils.lerp(-baseArmOut, -0.34, tuck));
    limbs.armR.rotation.set(THREE.MathUtils.lerp(baseArmRX, 0.55, tuck), 0, THREE.MathUtils.lerp(baseArmOut, 0.34, tuck));
    limbs.forearmL.rotation.set(THREE.MathUtils.lerp(baseForeX, -0.82, tuck), 0, 0.10);
    limbs.forearmR.rotation.set(THREE.MathUtils.lerp(baseForeX, -0.82, tuck), 0, -0.10);
    if (limbs.bandTailL && limbs.bandTailR) {
      limbs.bandTailL.rotation.x = 0.62;
      limbs.bandTailR.rotation.x = 0.62;
    }
    return;
  }

  limbs.bodyRoot.position.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.upperBody.rotation.set(baseBodyX, baseBodyY, 0);
  limbs.headGroup.rotation.set(baseHeadX, 0, 0);
  limbs.legL.rotation.set(legLX, 0, -0.05);
  limbs.legR.rotation.set(legRX, 0, 0.05);
  limbs.shinL.rotation.set(shinLX, 0, 0);
  limbs.shinR.rotation.set(shinRX, 0, 0);
  limbs.armL.rotation.set(baseArmLX, 0, -baseArmOut);
  limbs.armR.rotation.set(baseArmRX, 0, baseArmOut);
  limbs.forearmL.rotation.set(baseForeX, 0, 0.08);
  limbs.forearmR.rotation.set(baseForeX, 0, -0.08);

  if (limbs.bandTailL && limbs.bandTailR) {
    const liftTail = THREE.MathUtils.clamp(-vy * 0.04, -0.18, 0.42);
    limbs.bandTailL.rotation.x = 0.22 + liftTail;
    limbs.bandTailR.rotation.x = 0.22 + liftTail;
  }
}

export function applyLandSquashPose(limbs, k) {
  if (!limbs) return;
  resetNeutralPose(limbs);
  limbs.bodyRoot.position.set(0, -0.12 * k, 0);
  limbs.upperBody.rotation.set(0.18 * k, 0, 0);
  limbs.headGroup.rotation.set(0.08 * k, 0, 0);
  limbs.legL.rotation.set(-0.46 * k, 0, -0.06 * k);
  limbs.legR.rotation.set(-0.46 * k, 0, 0.06 * k);
  limbs.shinL.rotation.set(0.92 * k, 0, 0);
  limbs.shinR.rotation.set(0.92 * k, 0, 0);
  limbs.armL.rotation.set(0.18 * k, 0, -0.34 * k);
  limbs.armR.rotation.set(0.18 * k, 0, 0.34 * k);
  limbs.forearmL.rotation.set(-0.42 * k, 0, 0);
  limbs.forearmR.rotation.set(-0.42 * k, 0, 0);
}

export function ensureBounceFootFxOn(hostObj, prewarm = false) {
  if (!hostObj) return null;
  if (hostObj.userData._bounceFx) return hostObj.userData._bounceFx;
  const A = getActionPropAssets();
  const grp = new THREE.Group();
  grp.name = 'Bounce_Foot_Airflow_FX';
  grp.position.set(0, 0.03, 0);
  if (prewarm) {
    // 首帧微缩可见参与启动阶段 WebGL 着色器预编译与贴图上传，彻底消除首次二段跳 200ms 瞬卡
    grp.visible = true;
    grp.scale.setScalar(0.0001);
  } else {
    grp.visible = false;
  }
  const outer = new THREE.Mesh(A.bounceRingOuterGeo, A.bounceWindM);
  outer.position.y = 0.09;
  outer.castShadow = false;
  outer.receiveShadow = false;
  const outerSoft = new THREE.Mesh(A.bounceRingOuterGeo, A.bounceWindSoftM);
  outerSoft.position.y = 0.08;
  outerSoft.scale.set(1.06, 0.9, 1.06);
  outerSoft.castShadow = false;
  outerSoft.receiveShadow = false;
  const inner = new THREE.Mesh(A.bounceRingInnerGeo, A.bounceWindM);
  inner.position.y = 0.17;
  inner.castShadow = false;
  inner.receiveShadow = false;
  grp.add(outer, outerSoft, inner);
  const wisps = [];
  for (let i = 0; i < 6; i++) {
    const w = new THREE.Mesh(A.bounceWispGeo, A.bounceWispM);
    w.castShadow = false;
    w.receiveShadow = false;
    grp.add(w);
    wisps.push(w);
  }
  hostObj.add(grp);
  const fx = { group: grp, outer, outerSoft, inner, wisps, t: 0, warmFrames: prewarm ? 3 : 0 };
  hostObj.userData._bounceFx = fx;
  return fx;
}

export function updateBounceFootFx(hostObj, active, dt = 0.016, opts = null) {
  if (!hostObj) return;
  if (!active) {
    const fx = hostObj.userData._bounceFx;
    if (fx) {
      if (fx.warmFrames > 0) {
        fx.warmFrames--;
        fx.group.visible = true;
        fx.group.scale.setScalar(0.0001);
      } else {
        fx.group.visible = false;
      }
    }
    return;
  }
  const fx = ensureBounceFootFxOn(hostObj, false);
  if (!fx) return;
  fx.warmFrames = 0;
  fx.group.scale.setScalar(1);
  fx.group.visible = true;
  const airborne = opts?.airborne !== false;
  const flipActive = !!opts?.flipActive;
  const airBoost = airborne ? (flipActive ? 2.15 : 1.55) : 1.0;
  fx.t += Math.min(0.08, Math.max(0, dt || 0)) * airBoost;
  const t = fx.t;
  const A = getActionPropAssets();
  if (A.bounceWindTex) {
    const nowS = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    A.bounceWindTex.offset.x = (nowS * 1.9) % 1;
  }
  const pulse = 1.0 + Math.sin(t * 5.2) * 0.06 + (airborne ? 0.16 : 0);
  fx.outer.rotation.y = t * 4.4;
  fx.outer.scale.set(pulse, airborne ? 1.35 : 1.0, pulse);
  fx.outerSoft.rotation.y = -t * 3.1;
  fx.outerSoft.scale.set(pulse * 1.06, airborne ? 1.2 : 0.9, pulse * 1.06);
  fx.inner.rotation.y = -t * 5.8;
  fx.inner.scale.set(0.95 + Math.cos(t * 6.0) * 0.08 + (airborne ? 0.14 : 0), airborne ? 1.45 : 1.0, 0.95 + Math.cos(t * 6.0) * 0.08 + (airborne ? 0.14 : 0));
  fx.wisps.forEach((w, idx) => {
    const ph = (t * 1.35 + idx / 6) % 1;
    const ang = (idx / 6) * Math.PI * 2 + t * 3.6;
    const rad = 0.24 + (1 - ph) * 0.18 + (airborne ? 0.06 : 0);
    w.position.set(
      Math.cos(ang) * rad,
      0.04 + ph * (airborne ? 0.62 : 0.42),
      Math.sin(ang) * rad
    );
    const sy = Math.sin(ph * Math.PI) * (airborne ? 1.5 : 1.05);
    w.scale.set(0.85, Math.max(0.01, sy), 0.85);
    w.rotation.y = -ang;
  });
}

export function smoothYaw(cur, target, factor) {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * Math.min(1, factor);
}

// ========================
// 2. 主角控制器（支持常规漫游 + 体能走廊 QTE 接管锁）
// ========================
export class PlayerController {
  constructor(scene, bounds, colliders, options = {}) {
    this.scene = scene;
    this.bounds = bounds;
    this.extraBounds = options.extraBounds || [];
    this.colliders = colliders;
    // 24m 均匀空间哈希网格：将 PlayerController 每子步碰撞遍历降至 O(1)（切校区/室内懒加载时通过 rebuildColliderGrid 同步刷新）
    this._colliderCell = 24;
    this._colliderGrid = new Map();
    this.rebuildColliderGrid(colliders);
    this.getGroundY = options.getGroundY || null;
    this.getRoofSupportY = options.getRoofSupportY || null;
    this.isElevatedBlocked = options.isElevatedBlocked || null;
    this.isBlockedExtra = options.isBlocked || null;
    this.isOnFrozenIce = options.isOnFrozenIce || null;
    this.onSkateStateChange = options.onSkateStateChange || null;
    this.onFallFaint = options.onFallFaint || null;
    this.onLandedBlockedWater = options.onLandedBlockedWater || null;
    this.onRoofLand = options.onRoofLand || null;
    this.onAutoEnterFlight = options.onAutoEnterFlight || null;
    this.onJump = options.onJump || null;
    this.onLand = options.onLand || null;
    this._roofRescueCooldown = 0;
    this._lastDryPos = null;
    this.position = new THREE.Vector3(72.2, 0.14, -96.8);
    this.facingYaw = 0.35;
    this.walkPhase = 0;
    this.isMoving = false;
    this.velY = 0;
    this.jumpY = 0;
    this._airborne = false;
    this._onRoof = false;
    this._jumpStartedOnRoof = false;
    this._fallPeakY = 0.14;
    this.qteLocked = false; // 体能走廊 QTE 期间交由 QTE 动画器接管
    this.flyActive = false;
    this.bounceActive = false;
    this.walkOnly = false;
    this.patrolLocked = false;
    this.carryRole = ''; // '' | 'leader' | 'partner'
    this._flyTime = 0;
    this._bounceSquash = 0;
    this._doubleJumpFxTimer = 0;
    this._wishLockTimer = 0;
    this._wishLanternTracker = null;
    this._wishGazePitch = 0;
    this._wishGazeYaw = 0;
    this._airTime = 0;
    this._landSquash = 0;
    this._jumpLeadSide = 1;
    this._jumpCount = 0;
    this._flipActive = false;
    this._flipTime = 0;
    this._flipDur = 0.46;
    this._jumpBuffer = 0;
    this._airBoostTimer = 0;
    this._airVelX = 0;
    this._airVelZ = 0;
    this._poseBlend = 0;
    this.walkSpeed = 6.4;
    this.runSpeed = 11.5;
    this._curSpeed = 0;
    this.skating = false;
    this._skateVx = 0;
    this._skateVz = 0;
    this._skateLean = 0;
    this._skatePhase = 0;
    this._skateStopping = false;
    this._skateCoasting = false;
    this._skateSpinTimer = 0;
    this._skateSpinDur = 0.56;
    this.touchJoy = { x: 0, y: 0, mag: 0, running: false, active: false };
    this.moveGoal = null;
    this._goalStuckTimer = 0;
    this.activeAction = '';
    this.actionTime = 0;
    this.actionSeatMode = '';
    this.benchSeat = null;
    this.onActionChange = null;
    this.onBenchSeatChange = null;
    this.vehicle = null;
    this._fadingVehicles = [];
    this.parkedPatrolBike = null;
    this.onParkedPatrolBikeChange = null;
    this.vehicleChaseMode = false;
    this._signedVel = 0;
    this._vehMoveX = 0;
    this._vehMoveZ = 1;
    this.onVehicleChange = null;
    this.onPassengerLeave = null;
    this.shadeObject = options.shadeObject || null;
    this.outfit = { ...OUTFIT_DEFAULTS, shoeColor: '#243045' };

    this.root = new THREE.Group();
    this.root.name = 'Player_Root';
    this.root.position.copy(this.position);

    this.human = createPixelHuman3D({
      ...OUTFIT_DEFAULTS,
      isPlayer: true,
      showHeadband: true,
    });
    // 树/小物件遮挡时的「蓝灰色轮廓 + 纯色阴影」X-Ray 指示层：
    // 采用 1.35m 相机视线方向深度拉回，彻底消除主角自身躯干/手臂/书包/其他玩家贴身互切，仅在树冠或环境物件遮挡时整洁浮现
    this.silhouette = createPixelHuman3D({
      ...OUTFIT_DEFAULTS,
      isPlayer: false,
      showHeadband: true,
      previewMode: true,
      silhouetteOnly: true,
    });
    const patchSilDepthBias = (mat, biasMeters = 1.35) => {
      mat.userData.noPixelShade = true;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            mvPosition = batchingMatrix * mvPosition;
          #endif
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          bool isOrthoProj = abs( projectionMatrix[3][3] - 1.0 ) < 0.01;
          if ( isOrthoProj ) {
            mvPosition.z += ${biasMeters.toFixed(2)};
          } else {
            float vz = max( 1.2, -mvPosition.z );
            mvPosition.xyz *= max( 0.15, ( vz - ${biasMeters.toFixed(2)} ) / vz );
          }
          gl_Position = projectionMatrix * mvPosition;
          `
        );
      };
      mat.customProgramCacheKey = () => `silDepthBias_${biasMeters}`;
    };

    const matSilOutline = new THREE.MeshBasicMaterial({
      color: 0x32465a,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.96,
      depthTest: true,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    patchSilDepthBias(matSilOutline, 1.34);

    const matSilFill = new THREE.MeshBasicMaterial({
      color: 0x66829c,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.94,
      depthTest: true,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    patchSilDepthBias(matSilFill, 1.38);
    const silMeshes = [];
    this.silhouette.traverse((m) => {
      if (m.isMesh) silMeshes.push(m);
    });
    for (const m of silMeshes) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.material = matSilFill;
      m.renderOrder = 999;
      m.userData.noPixelShade = true;
      m.userData._isSil = true;
      if (m.geometry) {
        const outM = new THREE.Mesh(m.geometry, matSilOutline);
        outM.scale.set(1.13, 1.09, 1.13);
        outM.castShadow = false;
        outM.receiveShadow = false;
        outM.renderOrder = 998;
        outM.userData.noPixelShade = true;
        outM.userData._isSil = true;
        m.add(outM);
      }
    }
    mergeSilhouetteDrawCalls(this.silhouette);

    // 启动全校 12 层实例化「真实人形平面投影水彩影」系统
    ensurePlanarShadowSystem(this.scene);
    this.human.userData.shadowGroundY = this.position.y;
    this.shadowDisc = null;
    this.isSprintingNow = false;
    this.firstPersonMode = false;
    this.firstPersonYaw = null;
    this._fpHeadHidden = false;
    this._indoorSuppressSil = false;
    this._fpOrigHeadVis = null;
    this._fpOrigSilVis = null;
    this._fpOrigHumanVis = null;
    this.root.add(this.human, this.silhouette);
    this._ensureBounceFootFx();
    this.scene.add(this.root);
  }

  setOutfit(partial) {
    const isModular = Boolean(
      partial && (
        partial.wardrobe ||
        partial.topStyle ||
        partial.headwearStyle ||
        partial.bottomStyle ||
        partial.shoeStyle ||
        partial.faceStyle ||
        partial.neckStyle ||
        partial.backStyle
      )
    );
    const full = isModular
      ? resolveCharacterCfgFromWardrobe(partial.wardrobe || wardrobeFromLegacyOutfit(partial))
      : typeof partial?.hdCharId === 'number'
        ? buildCampusOutfit(partial.hdCharId, {
            customHairColor: partial.customHairColor || '',
            customShirtColor: partial.customShirtColor || '',
            customPantsColor: partial.customPantsColor || '',
          })
        : (partial || {});
    Object.assign(this.outfit, full);
    if (partial && 'diyAvatar' in partial) {
      this.outfit.diyAvatar = partial.diyAvatar || null;
    }
    if (!this.outfit.diyAvatar && this.human.userData?._diyCtrl) {
      try { this.human.userData._diyCtrl.dispose?.(); } catch {}
      this.human.userData._diyCtrl = null;
    }
    applyPixelHumanOutfit(this.human, this.outfit);
    // 同步剪影的全部 8 部位可见性，保持剪影与主角本体几何外形 1:1 一致
    if (this.silhouette && this.silhouette.userData?.parts && this.human.userData?.parts) {
      const hp = this.human.userData.parts;
      const sp = this.silhouette.userData.parts;
      const syncSlotMap = (hMap, sMap) => {
        if (!hMap || !sMap) return;
        for (const k of Object.keys(sMap)) {
          if (!hMap[k]) continue;
          sMap[k].visible = hMap[k].visible;
          if (hMap[k].userData?.crownGroup && sMap[k].userData?.crownGroup) {
            sMap[k].userData.crownGroup.visible = hMap[k].userData.crownGroup.visible;
          }
        }
      };
      syncSlotMap(hp.hairSlots, sp.hairSlots);
      syncSlotMap(hp.headwearSlots, sp.headwearSlots);
      syncSlotMap(hp.faceSlots, sp.faceSlots);
      syncSlotMap(hp.neckSlots, sp.neckSlots);
      syncSlotMap(hp.backSlots, sp.backSlots);
      if (sp.headbandGroup && hp.headbandGroup) sp.headbandGroup.visible = hp.headbandGroup.visible;
      if (sp.backpackMesh && hp.backpackMesh) sp.backpackMesh.visible = hp.backpackMesh.visible;
      if (sp.collarGroup && hp.collarGroup) sp.collarGroup.visible = hp.collarGroup.visible;
      if (sp.labCoatGroup && hp.labCoatGroup) sp.labCoatGroup.visible = hp.labCoatGroup.visible;
      if (sp.skirtGroup && hp.skirtGroup) sp.skirtGroup.visible = hp.skirtGroup.visible;
      if (sp.scarfGroup && hp.scarfGroup) sp.scarfGroup.visible = hp.scarfGroup.visible;
      mergeSilhouetteDrawCalls(this.silhouette);
    }
    if (this._fpHeadHidden) {
      this.setFirstPersonHeadHidden(true);
    }
  }

  setFirstPersonHeadHidden(hidden) {
    const wantHide = !!hidden;
    const headGrp = this.human?.userData?.limbs?.headGroup || null;
    if (wantHide) {
      if (!this._fpHeadHidden) {
        this._fpOrigHeadVis = headGrp ? headGrp.visible : null;
        this._fpOrigSilVis = this.silhouette ? this.silhouette.visible : null;
        this._fpOrigHumanVis = this.human ? this.human.visible : null;
        this._fpHeadHidden = true;
      }
      if (headGrp) {
        headGrp.visible = false;
      } else if (this.human) {
        // 自定义/异构骨架无独立 headGroup 时，仅本地隐藏自身模型避免穿模遮屏
        this.human.visible = false;
      }
      if (this.silhouette) this.silhouette.visible = false;
    } else if (this._fpHeadHidden) {
      if (headGrp && this._fpOrigHeadVis !== null) headGrp.visible = this._fpOrigHeadVis;
      else if (headGrp) headGrp.visible = true;
      if (this.human && this._fpOrigHumanVis !== null) this.human.visible = this._fpOrigHumanVis;
      if (this.silhouette && this._fpOrigSilVis !== null) this.silhouette.visible = this._fpOrigSilVis;
      this._fpHeadHidden = false;
      this._fpOrigHeadVis = null;
      this._fpOrigSilVis = null;
      this._fpOrigHumanVis = null;
    }
  }

  setSpeedMode(mode) {
    // 严格 6 级速度阶梯（步行 3 档严格低于各类载具，拉大档位区分度且保留 6.4 默认步行手感）：
    // 慢走 3.5/6.8 < 普通 6.4/11.5 < 快走 9.8/15.0 < 自行车 14.5/19.5 < 电瓶车 21.5/28.0(执勤23/30) < 汽车 29~34 / 36.5~42.5
    if (mode === 'slow') { this.walkSpeed = 3.5; this.runSpeed = 6.8; }
    else if (mode === 'fast' || mode === 'swift') { this.walkSpeed = 9.8; this.runSpeed = 15.0; }
    else { this.walkSpeed = 6.4; this.runSpeed = 11.5; }
  }

  setTouchJoy(nx = 0, ny = 0, mag = 0, running = false, active = false) {
    this.touchJoy.x = Number.isFinite(nx) ? nx : 0;
    this.touchJoy.y = Number.isFinite(ny) ? ny : 0;
    this.touchJoy.mag = Number.isFinite(mag) ? THREE.MathUtils.clamp(mag, 0, 1) : 0;
    this.touchJoy.running = Boolean(running && active);
    this.touchJoy.active = Boolean(active && this.touchJoy.mag > 0);
  }

  setMoveGoal(x, z, sprint = false, opts = null) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const customSpeed = opts && Number(opts.speed) > 0 ? Number(opts.speed) : 0;
    const customArrive = opts && Number(opts.arriveRadius) > 0 ? Number(opts.arriveRadius) : 0;
    const nextGoal = (opts && opts.nextGoal && Number.isFinite(opts.nextGoal.x) && Number.isFinite(opts.nextGoal.z))
      ? { x: Number(opts.nextGoal.x), z: Number(opts.nextGoal.z) }
      : null;
    if (opts?.inPlace && this.moveGoal) {
      this.moveGoal.x = x;
      this.moveGoal.z = z;
      this.moveGoal.sprint = !!sprint;
      this.moveGoal.speed = customSpeed;
      this.moveGoal.arriveRadius = customArrive;
      this.moveGoal.nextGoal = nextGoal;
      this.moveGoal.observeAuto = Boolean(opts.observeAuto);
      return;
    }
    const initDist = Math.hypot(x - this.position.x, z - this.position.z);
    this.moveGoal = {
      x,
      z,
      sprint: !!sprint,
      speed: customSpeed,
      arriveRadius: customArrive,
      nextGoal,
      observeAuto: Boolean(opts?.observeAuto),
      mode: null,
      bestDist: initDist,
      noProgressTimer: 0,
    };
    if (!opts?.keepStuckTimer) this._goalStuckTimer = 0;
  }

  clearMoveGoal() {
    this.moveGoal = null;
    this._goalStuckTimer = 0;
  }

  isSeatedOnBench() {
    return Boolean(this.benchSeat && this.activeAction === 'sit');
  }

  getBenchSeat() {
    return this.benchSeat || null;
  }

  enterBenchSeat(seat, opts = null) {
    if (!seat || !seat.seatId || this.vehicle || this.flyActive || this.patrolLocked) return false;
    this.clearMoveGoal();
    this._resetSkating(true);
    const prev = this.benchSeat;
    this.benchSeat = { ...seat };
    const gy = Number.isFinite(seat.wy) ? seat.wy : (this.getGroundY ? this.getGroundY(seat.wx, seat.wz) : 0.08);
    this.benchSeat.wy = gy;
    this.position.set(seat.wx, gy, seat.wz);
    this.facingYaw = Number.isFinite(seat.facingYaw) ? seat.facingYaw : this.facingYaw;
    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);
    if (this.silhouette) {
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
    }
    this.activeAction = 'sit';
    this.actionTime = 0;
    this.actionSeatMode = String(seat.seatMode || 'bench');
    this.isMoving = false;
    this._curSpeed = 0;
    this.velY = 0;
    this._airborne = false;
    this._jumpBuffer = 0;
    this._fallPeakY = gy;
    if (!opts?.silent) {
      if (typeof this.onBenchSeatChange === 'function') {
        try { this.onBenchSeatChange(this.benchSeat, prev); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }
    return true;
  }

  exitBenchSeat(opts = null) {
    if (!this.benchSeat) return null;
    const prev = this.benchSeat;
    this.benchSeat = null;
    if (!opts?.keepPos && Number.isFinite(prev.standX) && Number.isFinite(prev.standZ)) {
      const standY = this.getGroundY ? this.getGroundY(prev.standX, prev.standZ, prev.wy) : (prev.wy ?? this.position.y);
      this.position.set(prev.standX, standY, prev.standZ);
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this._fallPeakY = standY;
    }
    const clearedBenchSit = !opts?.keepAction && this.activeAction === 'sit';
    if (clearedBenchSit) {
      this.activeAction = '';
      this.actionTime = 0;
      this.actionSeatMode = '';
    }
    if (!opts?.silent) {
      if (typeof this.onBenchSeatChange === 'function') {
        try { this.onBenchSeatChange(null, prev); } catch {}
      }
      if (clearedBenchSit && typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }
    return prev;
  }

  isInCustomPose() {
    return Boolean(this.customSpotPose);
  }

  enterCustomPose(spec) {
    if (!spec || this.vehicle || this.flyActive || this.patrolLocked) return false;
    if (this.customSpotPose) this.exitCustomPose({ keepPos: true });
    if (this.benchSeat) this.exitBenchSeat({ keepPos: true });
    this.clearMoveGoal();
    this._resetSkating(true);
    this.activeAction = '';
    this.actionTime = 0;
    this.customSpotPose = { ...spec };
    this.position.set(spec.wx, spec.wy, spec.wz);
    if (Number.isFinite(spec.facingYaw)) this.facingYaw = spec.facingYaw;
    this.velY = 0;
    this._airborne = false;
    this._curSpeed = 0;
    this._fallPeakY = spec.wy;
    this.root.position.set(this.position.x, this.position.y, this.position.z);
    if (typeof spec.onUpdate === 'function') {
      try { spec.onUpdate(this, 0); } catch {}
    }
    if (spec.networkAction && !spec.silent && typeof this.onBenchSeatChange === 'function') {
      try {
        this.onBenchSeatChange(
          { seatId: spec.networkAction, wx: spec.wx, wy: spec.wy, wz: spec.wz, isFixture: true },
          null,
        );
      } catch {}
    }
    return true;
  }

  exitCustomPose(opts = null) {
    if (!this.customSpotPose) return null;
    const prev = this.customSpotPose;
    this.customSpotPose = null;
    if (typeof prev.onExit === 'function') {
      try { prev.onExit(this); } catch {}
    }
    if (!opts?.keepPos && Number.isFinite(prev.standX) && Number.isFinite(prev.standZ)) {
      const standY = Number.isFinite(prev.standY)
        ? prev.standY
        : (this.getGroundY ? this.getGroundY(prev.standX, prev.standZ, prev.wy) : (prev.wy ?? this.position.y));
      this.position.set(prev.standX, standY, prev.standZ);
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this._fallPeakY = standY;
      this.velY = 0;
      this._airborne = false;
    }
    if (prev.networkAction && !opts?.silent && typeof this.onBenchSeatChange === 'function') {
      try {
        this.onBenchSeatChange(
          null,
          { seatId: prev.networkAction, isFixture: true, _serverRejected: Boolean(opts?.serverRejected) },
        );
      } catch {}
    }
    return prev;
  }

  setAction(actionId, opts = null) {
    const clean = String(actionId || '').trim().toLowerCase();
    if (!clean) {
      this.clearAction();
      return '';
    }
    // 牵手必须是两名真实玩家联动（通过 handHoldSides / applyHandHoldOverlay 表现），禁止单人原地播放虚拟牵手姿态
    if (clean === 'hand_hold') return '';
    const meta = getCharacterActionMeta(clean);
    if (!meta) return this.activeAction;
    if (this.vehicle) return '';
    if (opts?.toggle && this.activeAction === meta.id) {
      this.clearAction();
      return '';
    }
    if (this.customSpotPose) {
      this.exitCustomPose();
    }
    if (this.benchSeat && !(meta.id === 'sit' && opts?.seatMode === 'bench')) {
      this.exitBenchSeat({ keepAction: true });
    }
    this.clearMoveGoal();
    this.activeAction = meta.id;
    this.actionTime = 0;
    this.actionSeatMode = opts?.seatMode || '';
    if (meta.id === 'wish') {
      this._wishLockTimer = 5.0;
      this._wishLanternTracker = opts?.lanternTracker || null;
      this._wishGazePitch = 0.08;
      this._wishGazeYaw = 0;
      this._curSpeed = 0;
      this._airVelX = 0;
      this._airVelZ = 0;
    } else {
      this._wishLockTimer = 0;
      this._wishLanternTracker = null;
    }
    if (typeof this.onActionChange === 'function' && !opts?.silentNet) {
      try { this.onActionChange(this.getNetworkAction()); } catch {}
    }
    this.human?.userData?.exprCtrl?.setActionExpr?.(this.activeAction, this._moodStr || '', { clearOverride: true });
    return this.activeAction;
  }

  setExpression(exprId = 'neutral', holdSec = 0) {
    this.human?.userData?.exprCtrl?.setExpr?.(exprId, holdSec);
  }

  setTalking(active = false) {
    this.human?.userData?.exprCtrl?.setTalking?.(Boolean(active));
  }

  setFaceDNA(dna, opts = null) {
    this.human?.userData?.exprCtrl?.setFaceDNA?.(dna, opts);
  }

  getFaceDNA() {
    return this.human?.userData?.exprCtrl?.getFaceDNA?.() || null;
  }

  setMood(moodStr = '') {
    this._moodStr = String(moodStr || '');
    this.human?.userData?.exprCtrl?.setActionExpr?.(this.activeAction, this._moodStr);
  }

  getExpressionState() {
    const st = this.human?.userData?.exprCtrl?.getState?.() || { expr: 'neutral', baseExpr: 'neutral', blinking: false };
    return { action: this.activeAction || '', mood: this._moodStr || '', ...st };
  }

  setWishLanternTracker(tracker) {
    this._wishLanternTracker = tracker || null;
  }

  isWishLocked() {
    return this._wishLockTimer > 0 && this.activeAction === 'wish';
  }

  clearAction(opts = null) {
    if (this.customSpotPose) {
      this.exitCustomPose({ keepPos: !!opts?.keepPos });
    }
    if (this.benchSeat) {
      this.exitBenchSeat({ keepPos: !!opts?.keepPos, keepAction: true });
    }
    this._wishLockTimer = 0;
    this._wishLanternTracker = null;
    if (!this.activeAction) return;
    this.activeAction = '';
    this.actionTime = 0;
    this.actionSeatMode = '';
    this.human?.userData?.exprCtrl?.setActionExpr?.('', this._moodStr || '');
    if (typeof this.onActionChange === 'function' && !opts?.silentNet) {
      try { this.onActionChange(this.getNetworkAction()); } catch {}
    }
  }

  getAction() {
    return this.activeAction || '';
  }

  isRiding() {
    return !!this.vehicle;
  }

  isPassenger() {
    return !!(this.vehicle && this.vehicle.isPassenger);
  }

  isDrivingVehicle() {
    return !!(this.vehicle && !this.vehicle.isPassenger);
  }

  getNetworkAction() {
    if (this.vehicle) {
      if (this.vehicle.isPassenger) {
        return `rp:${this.vehicle.driverId}:${this.vehicle.seat || 1}`;
      }
      const hex = ((Number(this.vehicle.colorHex) || 0) >>> 0 & 0xffffff).toString(16).padStart(6, '0');
      if (this.vehicle.isCar) {
        const code = this.vehicle.carMeta?.code || 's';
        return `rc:${code}:${hex}`;
      }
      const p = this.vehicle.isKickScooter ? 'rk' : (this.vehicle.isScooter ? 'rs' : 'rb');
      return `${p}:${hex}`;
    }
    if (this.flyActive) return 'fly';
    if (this.isSeatedOnBench() && this.benchSeat?.seatId) return this.benchSeat.seatId;
    if (this.customSpotPose?.networkAction) return this.customSpotPose.networkAction;
    const act = this.getAction();
    if (act) return act;
    if (this.skating) return 'skate';
    return '';
  }

  setFacingYaw(yaw) {
    if (!Number.isFinite(yaw)) return;
    this.facingYaw = yaw;
    if (this.root && this.root.rotation.y !== 0) this.root.rotation.y = 0;
    if (this.human) this.human.rotation.y = yaw;
    if (this.silhouette) this.silhouette.rotation.y = yaw;
  }

  _resetSkating(notify = false) {
    const wasSkating = !!this.skating;
    this.skating = false;
    this._skateVx = 0;
    this._skateVz = 0;
    this._skateLean = 0;
    this._skateStopping = false;
    this._skateCoasting = false;
    this._skateSpinTimer = 0;
    setIceSkatesVisible(this.human?.userData?.limbs, false);
    if (notify && wasSkating) {
      if (typeof this.onSkateStateChange === 'function') {
        try { this.onSkateStateChange(false); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }
  }

  enterPassengerVehicle(opts = {}) {
    const {
      driverId = 0,
      seat = 1,
      maxSeats = 4,
      seatCount = 2,
      isCar = true,
      carKind = 'sedan',
      isScooter = false,
      driverName = '',
      colorHex = 0xf2f4f7,
      x = null,
      y = null,
      z = null,
      yaw = null,
    } = opts || {};
    if (!driverId) return null;

    if (this.vehicle) {
      this.dismountVehicle({ silent: true, instant: true, notifyServer: false });
    }
    this._resetSkating(true);
    this.clearAction();
    this.clearMoveGoal();
    this._curSpeed = 0;
    this._signedVel = 0;
    if (Number.isFinite(x) && Number.isFinite(z)) {
      const gy = Number.isFinite(y) ? y : (this.getGroundY ? this.getGroundY(x, z, this.position.y) : 0.08);
      this.position.set(x, gy, z);
      this.root.position.set(x, gy, z);
    }
    if (Number.isFinite(yaw)) {
      this.facingYaw = yaw;
      this.human.rotation.y = yaw;
      if (this.silhouette) this.silhouette.rotation.y = yaw;
    }

    this.vehicle = {
      isPassenger: true,
      driverId: Number(driverId),
      seat: Math.max(1, Number(seat) || 1),
      maxSeats: Math.max(2, Number(maxSeats) || (isCar ? 4 : 2)),
      seatCount: Math.max(2, Number(seatCount) || 2),
      isCar: !!isCar,
      carKind: isCar ? (carKind || 'sedan') : '',
      carMeta: isCar ? getCarKindMeta(carKind || 'sedan') : null,
      isScooter: !isCar && !!isScooter,
      driverName: String(driverName || ''),
      colorHex: (Number(colorHex) || 0) >>> 0,
      steerLean: 0,
      speedRatio: 0,
    };

    if (this.vehicle.isCar) {
      this.human.visible = false;
      if (this.silhouette) this.silhouette.visible = false;
    } else {
      this.human.visible = true;
      this.human.rotation.order = 'YXZ';
      applyPillionPose(this.human.userData.limbs, this.vehicle.isScooter, 0, { steerLean: 0 });
      if (this.silhouette) {
        this.silhouette.visible = true;
        this.silhouette.rotation.order = 'YXZ';
        if (this.silhouette.userData.limbs) {
          applyPillionPose(this.silhouette.userData.limbs, this.vehicle.isScooter, 0, { steerLean: 0 });
        }
      }
    }

    if (typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(this.vehicle, null); } catch {}
    }
    return this.vehicle;
  }

  syncPassengerTransform(x, y, z, yaw, steerLean = 0, speedRatio = 0) {
    if (!this.vehicle || !this.vehicle.isPassenger) return;
    this.position.set(x, y, z);
    this.facingYaw = yaw;
    this.jumpY = 0;
    this.velY = 0;
    this.root.position.set(x, y, z);
    this.human.userData.shadowGroundY = y;
    this.vehicle.steerLean = steerLean;
    this.vehicle.speedRatio = speedRatio;

    if (this.vehicle.isCar) {
      if (this.human.visible) this.human.visible = false;
      if (this.silhouette && this.silhouette.visible) this.silhouette.visible = false;
    } else {
      this.human.visible = true;
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, yaw, steerLean);
      applyPillionPose(this.human.userData.limbs, this.vehicle.isScooter, speedRatio, { steerLean });
      if (this.silhouette) {
        this.silhouette.visible = true;
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, yaw, steerLean);
        if (this.silhouette.userData.limbs) {
          applyPillionPose(this.silhouette.userData.limbs, this.vehicle.isScooter, speedRatio, { steerLean });
        }
      }
    }
  }

  exitPassengerVehicle(opts = {}) {
    if (!this.vehicle || !this.vehicle.isPassenger) return null;
    const prev = this.vehicle;
    this.vehicle = null;
    this._curSpeed = 0;
    this._signedVel = 0;

    // 乘客下车时退至车门/车侧安全空地
    const ex = this.position.x;
    const ey = this.position.y;
    const ez = this.position.z;
    const cE = Math.cos(this.facingYaw);
    const sE = Math.sin(this.facingYaw);
    const sideD = prev.isCar ? ((prev.carMeta?.wid || 1.84) * 0.5 + 0.68) : 0.95;
    const candidates = [
      [ex - cE * sideD, ez + sE * sideD],
      [ex + cE * sideD, ez - sE * sideD],
      [ex - sE * 1.4, ez - cE * 1.4],
    ];
    for (let i = 0; i < candidates.length; i++) {
      const [cx, cz] = candidates[i];
      if (!this._blocked(cx, cz, ey, 0.30)) {
        const gy = this.getGroundY ? this.getGroundY(cx, cz, ey) : ey;
        this.position.set(cx, gy, cz);
        this.root.position.copy(this.position);
        break;
      }
    }

    this.human.visible = true;
    this.human.rotation.order = 'XYZ';
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.rotation.order = 'XYZ';
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }

    if (opts?.notifyServer !== false && typeof this.onPassengerLeave === 'function') {
      try { this.onPassengerLeave(prev); } catch {}
    }
    if (!opts?.silent && typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(null, prev); } catch {}
    }
    return prev;
  }

  mountVehicle(opts = {}) {
    const {
      isCar = false,
      carKind = 'sedan',
      isScooter = false,
      isKickScooter = false,
      policeLivery = false,
      colorHex = null,
      scale = 1.0,
      parkedRec = null,
      vehicleCtrl = null,
      snapPos = null,
      yaw = null,
    } = opts || {};

    if (this.vehicle) {
      this.dismountVehicle({ silent: true, instant: true });
    }
    // 骑上其他载具时，自动收回此前原地停放的旧执勤车
    if (this.parkedPatrolBike && !vehicleCtrl) {
      this.clearParkedPatrolBike({ fade: true });
    }
    this.flyActive = false;
    this.bounceActive = false;
    this._resetSkating(true);
    this.clearAction();
    this.clearMoveGoal();
    this._curSpeed = 0;
    this._signedVel = 0;

    if (parkedRec) {
      if (isCar) setParkedCarHidden(parkedRec, true);
      else setParkedBikeHidden(parkedRec, true);
    }

    const ctrl = vehicleCtrl || (isCar
      ? createDrivableCarMesh({ kind: carKind, colorHex, scale })
      : createRideableVehicleMesh({ isScooter, isKickScooter, colorHex, scale, policeLivery: !!policeLivery }));
    if (this.shadeObject) {
      try { this.shadeObject(ctrl.group); } catch {}
    }
    ctrl.resetPose();
    ctrl.group.position.set(0, 0, 0);
    ctrl.group.rotation.order = 'YXZ';
    this.root.add(ctrl.group);

    const colR = ctrl.isCar ? (ctrl.meta?.colRadius || 0.72) : 0.30;
    if (snapPos && Number.isFinite(snapPos.x) && Number.isFinite(snapPos.z)) {
      const tx = snapPos.x;
      const tz = snapPos.z;
      const tryList = [
        [tx, tz],
        [(tx + this.position.x) * 0.5, (tz + this.position.z) * 0.5],
      ];
      for (let i = 0; i < tryList.length; i++) {
        const [cx, cz] = tryList[i];
        if (!this._blocked(cx, cz, this.position.y, colR)) {
          const gy = this.getGroundY ? this.getGroundY(cx, cz, this.position.y) : this.position.y;
          this.position.set(cx, gy, cz);
          break;
        }
      }
    }
    if (Number.isFinite(yaw)) {
      this.facingYaw = yaw;
    }
    this._vehMoveX = Math.sin(this.facingYaw);
    this._vehMoveZ = Math.cos(this.facingYaw);

    if (ctrl.isCar) {
      this.human.visible = false;
      if (this.silhouette) this.silhouette.visible = false;
      const carMeta = ctrl.meta || getCarKindMeta(carKind);
      this.vehicle = {
        isPassenger: false,
        maxSeats: 4,
        seatCount: 1,
        seats: [],
        isCar: true,
        carKind: ctrl.carKind || carKind,
        carMeta,
        cruiseSpeed: carMeta.cruise,
        maxSpeed: carMeta.boost,
        isScooter: false,
        colorHex: ctrl.colorHex,
        scale: Number.isFinite(scale) && scale > 0.2 ? scale : 1.0,
        parkedRec: parkedRec || null,
        ctrl,
        steerAngle: 0,
        bodyRoll: 0,
        bodyPitch: 0,
        prevSpeed: 0,
        isBraking: false,
      };
      this.root.position.copy(this.position);
      ctrl.group.rotation.set(0, this.facingYaw, 0);
    } else {
      this.human.visible = true;
      if (this.silhouette) this.silhouette.visible = !this._fpHeadHidden && !this._indoorSuppressSil;
      this.human.rotation.order = 'YXZ';
      if (this.silhouette) this.silhouette.rotation.order = 'YXZ';

      const isKick = !!ctrl.isKickScooter;
      const isPolice = !!(!isKick && ctrl.isScooter && (policeLivery || ctrl.policeLivery));
      const vCruise = isKick ? 19.0 : (ctrl.isScooter ? (isPolice ? 23.0 : 21.5) : 14.5);
      const vBoost = isKick ? 24.0 : (ctrl.isScooter ? (isPolice ? 30.0 : 28.0) : 19.5);
      this.vehicle = {
        isPassenger: false,
        maxSeats: (isPolice || isKick) ? 1 : 2,
        seatCount: 1,
        seats: [],
        isCar: false,
        isScooter: !isKick && !!ctrl.isScooter,
        isKickScooter: isKick,
        policeLivery: isPolice,
        cruiseSpeed: vCruise,
        maxSpeed: vBoost,
        colorHex: ctrl.colorHex,
        scale: Number.isFinite(scale) && scale > 0.2 ? scale : 1.0,
        parkedRec: parkedRec || null,
        ctrl,
        crankPhase: 0,
        steerLean: 0,
      };

      this.root.position.copy(this.position);
      ctrl.group.rotation.set(0, this.facingYaw, 0);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      applyRidePose(this.human.userData.limbs, this.vehicle.isScooter, 0, 0, { steerLean: 0, isKickScooter: isKick, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        if (this.silhouette.userData.limbs) {
          applyRidePose(this.silhouette.userData.limbs, this.vehicle.isScooter, 0, 0, { steerLean: 0, isKickScooter: isKick, isSilhouette: true });
        }
      }
    }

    if (typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(this.vehicle, null); } catch {}
    }
    if (typeof this.onActionChange === 'function' && !opts?.silentNet) {
      try { this.onActionChange(this.getNetworkAction()); } catch {}
    }
    return this.vehicle;
  }

  _updateFadingVehicles(dt) {
    if (!this._fadingVehicles || this._fadingVehicles.length === 0) return;
    const step = Math.min(0.08, Math.max(0, dt || 0));
    for (let i = this._fadingVehicles.length - 1; i >= 0; i--) {
      const fv = this._fadingVehicles[i];
      fv.t += step;
      const u = Math.min(1, fv.t / fv.dur);
      if (u >= 1) {
        if (fv.group && fv.group.parent) fv.group.parent.remove(fv.group);
        this._fadingVehicles.splice(i, 1);
      } else {
        const ease = u * u;
        const sXZ = (1 - 0.26 * ease) * fv.baseScale;
        const sY = Math.max(0.06, (1 - 0.88 * ease)) * fv.baseScale;
        fv.group.scale.set(sXZ, sY, sXZ);
        fv.group.position.y = fv.baseY - 0.03 * ease;
      }
    }
  }

  _clearFadingVehicles() {
    if (!this._fadingVehicles || this._fadingVehicles.length === 0) return;
    for (let i = 0; i < this._fadingVehicles.length; i++) {
      const g = this._fadingVehicles[i].group;
      if (g && g.parent) g.parent.remove(g);
    }
    this._fadingVehicles.length = 0;
  }

  getParkedPatrolBikeInfo() {
    const p = this.parkedPatrolBike;
    if (!p || p.remainSec <= 0) return null;
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, remainSec: p.remainSec };
  }

  clearParkedPatrolBike({ fade = true, notify = true } = {}) {
    const p = this.parkedPatrolBike;
    if (!p) return false;
    this.parkedPatrolBike = null;
    if (p.group) {
      if (fade && this.scene && p.group.parent === this.scene) {
        this._fadingVehicles.push({
          group: p.group,
          baseScale: p.scale || 1.0,
          baseY: p.y,
          t: 0,
          dur: 0.24,
        });
      } else if (p.group.parent) {
        p.group.parent.remove(p.group);
      }
    }
    if (p.parkedRec) {
      setParkedBikeHidden(p.parkedRec, false, { animate: !!fade });
    }
    if (notify && typeof this.onParkedPatrolBikeChange === 'function') {
      try { this.onParkedPatrolBikeChange(null); } catch {}
    }
    return true;
  }

  remountParkedPatrolBike() {
    const p = this.parkedPatrolBike;
    if (!p || !p.ctrl) return null;
    this.parkedPatrolBike = null;
    if (p.group && p.group.parent) p.group.parent.remove(p.group);
    if (typeof this.onParkedPatrolBikeChange === 'function') {
      try { this.onParkedPatrolBikeChange(null); } catch {}
    }
    return this.mountVehicle({
      isCar: false,
      isScooter: true,
      policeLivery: true,
      colorHex: p.colorHex,
      scale: p.scale || 1.0,
      parkedRec: p.parkedRec || null,
      vehicleCtrl: p.ctrl,
      snapPos: { x: p.x, z: p.z },
      yaw: p.yaw,
    });
  }

  _updateParkedPatrolBike(dt) {
    const p = this.parkedPatrolBike;
    if (!p) return;
    p.remainSec = Math.max(0, p.remainSec - dt);
    if (p.ctrl && typeof p.ctrl.updateStrobe === 'function') {
      p.ctrl.updateStrobe(performance.now() * 0.001);
    }
    if (p.remainSec <= 0) {
      this.clearParkedPatrolBike({ fade: true, notify: true });
    }
  }

  dismountVehicle(opts = {}) {
    if (!this.vehicle) return null;
    if (this.vehicle.isPassenger) {
      return this.exitPassengerVehicle(opts);
    }
    const prev = this.vehicle;
    const instant = !!(opts && (opts.instant || opts.silent));
    const keepPatrolParked = !!(prev.policeLivery && prev.isScooter && !instant && !opts.noPark && this.scene);
    this.vehicle = null;
    this._curSpeed = 0;
    this._signedVel = 0;

    const exitCarX = this.position.x;
    const exitCarY = this.position.y;
    const exitCarZ = this.position.z;
    const exitCarYaw = this.facingYaw;
    const distFromSpot = prev.parkedRec
      ? Math.hypot(exitCarX - prev.parkedRec.x, exitCarZ - prev.parkedRec.z)
      : Infinity;

    // 校园卫士执勤车下车后原地停留 1 分钟（60s）才刷新归位，停留期间仅本人可骑走
    if (keepPatrolParked && prev.ctrl?.group && prev.ctrl.group.parent === this.root) {
      this.clearParkedPatrolBike({ fade: false, notify: false });
      this.root.remove(prev.ctrl.group);
      const g = prev.ctrl.group;
      if (prev.ctrl.setHeadlightVisible) prev.ctrl.setHeadlightVisible(false);
      g.position.set(exitCarX, exitCarY, exitCarZ);
      g.rotation.set(0, exitCarYaw, 0);
      g.scale.setScalar(prev.scale || 1.0);
      this.scene.add(g);
      this.parkedPatrolBike = {
        ctrl: prev.ctrl,
        group: g,
        x: exitCarX,
        y: exitCarY,
        z: exitCarZ,
        yaw: exitCarYaw,
        scale: prev.scale || 1.0,
        colorHex: prev.colorHex,
        parkedRec: prev.parkedRec || null,
        remainSec: 60,
      };
      // 下车后小人轻移到执勤车一侧（0.82m），不与车体重叠
      const cE = Math.cos(exitCarYaw), sE = Math.sin(exitCarYaw);
      const sideCands = [
        [exitCarX + cE * 0.82, exitCarZ - sE * 0.82],
        [exitCarX - cE * 0.82, exitCarZ + sE * 0.82],
        [exitCarX - sE * 1.05, exitCarZ - cE * 1.05],
      ];
      for (let i = 0; i < sideCands.length; i++) {
        const [sx, sz] = sideCands[i];
        if (!this._blocked(sx, sz)) {
          const sy = this.getGroundY ? this.getGroundY(sx, sz, exitCarY) : exitCarY;
          this.position.set(sx, sy, sz);
          break;
        }
      }
      if (typeof this.onParkedPatrolBikeChange === 'function') {
        try { this.onParkedPatrolBikeChange(this.getParkedPatrolBikeInfo()); } catch {}
      }
      prev.stayedParked = true;
      prev.staySec = 60;
    } else {
      if (prev.ctrl?.group && prev.ctrl.group.parent === this.root) {
        this.root.remove(prev.ctrl.group);
        if (!instant && this.scene && distFromSpot > 1.2) {
          const g = prev.ctrl.group;
          if (prev.ctrl.setHeadlightVisible) prev.ctrl.setHeadlightVisible(false);
          g.position.set(exitCarX, exitCarY, exitCarZ);
          g.rotation.set(0, exitCarYaw, 0);
          this.scene.add(g);
          this._fadingVehicles.push({
            group: g,
            baseScale: prev.scale || 1.0,
            baseY: exitCarY,
            t: 0,
            dur: 0.22,
          });
        }
      }
      if (prev.parkedRec) {
        const restoreOpts = { animate: !instant && distFromSpot > 1.2 };
        if (prev.isCar) setParkedCarHidden(prev.parkedRec, false, restoreOpts);
        else setParkedBikeHidden(prev.parkedRec, false, restoreOpts);
      }
    }

    // 汽车下车时将小人平滑移至主驾/副驾车门外空地（既不穿过正在收拢的车顶，也不与刚复原的原位汽车碰撞重合）
    if (prev.isCar && !instant) {
      const isInsideParked = (px, pz) => {
        if (!prev.parkedRec) return false;
        const r = prev.parkedRec;
        const cY = Math.cos(r.worldYaw), sY = Math.sin(r.worldYaw);
        const rx = px - r.x, rz = pz - r.z;
        const lx = rx * cY - rz * sY;
        const lz = rx * sY + rz * cY;
        return Math.abs(lx) < r.halfWid + 0.42 && Math.abs(lz) < r.halfLen + 0.42;
      };
      const halfW = ((prev.carMeta?.wid || 1.84) * 0.5) * (prev.scale || 1);
      const halfL = ((prev.carMeta?.len || 4.44) * 0.5) * (prev.scale || 1);
      const cE = Math.cos(exitCarYaw), sE = Math.sin(exitCarYaw);
      const sideD = halfW + 0.62;
      const endD = halfL + 0.68;
      const candidates = [
        [exitCarX + cE * sideD, exitCarZ - sE * sideD],
        [exitCarX - cE * sideD, exitCarZ + sE * sideD],
        [exitCarX - sE * endD,  exitCarZ - cE * endD],
        [exitCarX + sE * endD,  exitCarZ + cE * endD],
        [exitCarX + cE * (sideD + 0.9), exitCarZ - sE * (sideD + 0.9)],
        [exitCarX - cE * (sideD + 0.9), exitCarZ + sE * (sideD + 0.9)],
      ];
      for (let i = 0; i < candidates.length; i++) {
        const [cx, cz] = candidates[i];
        if (!isInsideParked(cx, cz) && !this._blocked(cx, cz, exitCarY, 0.30)) {
          const gy = this.getGroundY ? this.getGroundY(cx, cz, exitCarY) : exitCarY;
          this.position.set(cx, gy, cz);
          this.root.position.copy(this.position);
          break;
        }
      }
    } else if (prev.isCar && prev.parkedRec) {
      const rec = prev.parkedRec;
      const cosY = Math.cos(rec.worldYaw);
      const sinY = Math.sin(rec.worldYaw);
      const rx = this.position.x - rec.x;
      const rz = this.position.z - rec.z;
      const lx = rx * cosY - rz * sinY;
      const lz = rx * sinY + rz * cosY;
      const insideCar = Math.abs(lx) < rec.halfWid + 0.42 && Math.abs(lz) < rec.halfLen + 0.42;
      if (insideCar || this._blocked(this.position.x, this.position.z, this.position.y, 0.30)) {
        const sideD = rec.halfWid + 0.72;
        const endD = rec.halfLen + 0.78;
        const candidates = [
          [rec.x + cosY * sideD, rec.z - sinY * sideD],
          [rec.x - cosY * sideD, rec.z + sinY * sideD],
          [rec.x + sinY * endD,  rec.z + cosY * endD],
          [rec.x - sinY * endD,  rec.z - cosY * endD],
        ];
        for (let i = 0; i < candidates.length; i++) {
          const [cx, cz] = candidates[i];
          if (!this._blocked(cx, cz, this.position.y, 0.30)) {
            const gy = this.getGroundY ? this.getGroundY(cx, cz, this.position.y) : this.position.y;
            this.position.set(cx, gy, cz);
            this.root.position.copy(this.position);
            break;
          }
        }
      }
    }

    this.human.visible = true;
    this.human.rotation.order = 'XYZ';
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.rotation.order = 'XYZ';
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }

    if (!opts?.silent) {
      if (typeof this.onVehicleChange === 'function') {
        try { this.onVehicleChange(null, prev); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getAction()); } catch {}
      }
    }
    return prev;
  }

  setVehiclePoliceLivery(enabled) {
    if (this.vehicle && !this.vehicle.isCar && this.vehicle.isScooter && this.vehicle.ctrl?.setPoliceLivery) {
      const on = !!enabled;
      this.vehicle.policeLivery = on;
      this.vehicle.maxSeats = on ? 1 : 2;
      this.vehicle.ctrl.setPoliceLivery(on);
      if (on && this.shadeObject) {
        try { this.shadeObject(this.vehicle.ctrl.group); } catch {}
      }
    }
  }

  setRedCard(visible) {
    setPixelHumanRedCard(this.human, !!visible);
  }

  setNoSmokeSign(visible) {
    this._holdingNoSmokeSign = !!visible;
    setPixelHumanNoSmokeSign(this.human, !!visible);
  }

  setSmokeSmell(active) {
    this._smokeSmellActive = !!active;
  }

  setNoseCover(active) {
    this._noseCoverActive = !!active;
  }

  playEmojiPose(kind, durSec = 1.15) {
    if (!kind) return;
    const d = Math.max(0.5, Math.min(1.9, Number(durSec) || 1.15));
    this._emojiPoseKind = String(kind);
    this._emojiPoseDur = d;
    this._emojiPoseTimer = d;
    const mappedExpr = mapEmojiPoseToExpr(kind);
    if (mappedExpr) this.human?.userData?.exprCtrl?.setExpr?.(mappedExpr, Math.max(d, 1.35));
  }

  setFlyActive(on) {
    const want = !!on;
    if (want === this.flyActive) return;
    this.flyActive = want;
    if (want) {
      if (this.customSpotPose) this.exitCustomPose({ keepPos: true });
      if (this.benchSeat) this.exitBenchSeat();
      this.clearMoveGoal();
      this._airborne = true;
      this.velY = 0;
      const groundY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
      const isIndoor = this.position.x >= 1100;
      const liftMin = isIndoor ? 0.65 : 1.2;
      const liftAdd = isIndoor ? 0.85 : 1.4;
      if (this.position.y < groundY + liftMin) {
        this.position.y = Math.max(this.position.y, groundY) + liftAdd;
      }
      this._fallPeakY = this.position.y;
    } else {
      // 关闭飞行时从当前高度开始计坠落高度，避免之前高空飞过但已贴屋顶/地面误判摔晕
      this._fallPeakY = this.position.y;
      this.velY = 0;
    }
  }

  syncCarryTransform(x, y, z, yaw, isFlying = false, walkPhase = 0, isMoving = false) {
    this.position.set(x, y, z);
    this.facingYaw = yaw;
    this.velY = 0;
    this._fallPeakY = y;
    this._airborne = isFlying || y > ((this.getGroundY ? this.getGroundY(x, z, y) : 0.08) + 0.35);
    this.root.position.set(x, y, z);
    const { supportY: carrySupportY } = this._querySupportY(x, z, y);
    this.human.userData.shadowGroundY = carrySupportY;
    this.human.visible = true;
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, yaw, 0);
    const limbs = this.human.userData.limbs;
    if (isFlying) {
      this._flyTime += 0.016;
      applyActionPose(limbs, 'fly', this._flyTime, { isSilhouette: false });
      applyHandHoldOverlay(limbs, 'partner', true);
    } else if (isMoving) {
      applyStridePose(limbs, walkPhase, 0.68, false);
      applyHandHoldOverlay(limbs, 'partner', false);
    } else {
      resetNeutralPose(limbs);
      applyHandHoldOverlay(limbs, 'partner', false);
    }
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, yaw, 0);
      const sLimbs = this.silhouette.userData.limbs;
      if (sLimbs) {
        if (isFlying) {
          applyActionPose(sLimbs, 'fly', this._flyTime, { isSilhouette: true });
          applyHandHoldOverlay(sLimbs, 'partner', true);
        } else if (isMoving) {
          applyStridePose(sLimbs, walkPhase, 0.68, false);
          applyHandHoldOverlay(sLimbs, 'partner', false);
        } else {
          resetNeutralPose(sLimbs);
          applyHandHoldOverlay(sLimbs, 'partner', false);
        }
      }
    }
  }

  syncHandHoldFollowTransform(x, y, z, yaw, walkPhase = 0, isMoving = false, handSides = 'left') {
    const gy = this.getGroundY ? this.getGroundY(x, z, y) : y;
    const fy = Number.isFinite(gy) ? gy : y;
    const onIce = !!(this.isOnFrozenIce && this.isOnFrozenIce(x, z, fy));
    if (onIce !== this.skating) {
      this.skating = onIce;
      if (!onIce) {
        this._skateVx = 0;
        this._skateVz = 0;
        this._skateLean = 0;
        this._skateStopping = false;
        this._skateCoasting = false;
        this._skateSpinTimer = 0;
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }
    this.position.set(x, fy, z);
    this.facingYaw = yaw;
    this.velY = 0;
    this._fallPeakY = fy;
    this._airborne = false;
    this.root.position.set(x, fy, z);
    this.human.userData.shadowGroundY = fy;
    this.human.visible = true;
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, yaw, 0);
    const limbs = this.human.userData.limbs;
    setIceSkatesVisible(limbs, onIce);
    if (onIce) {
      this._skatePhase = (this._skatePhase || 0) + (isMoving ? 0.10 : 0.02);
      applyIceSkatePose(limbs, this._skatePhase, isMoving ? 5.6 : 0, 0, false, !isMoving, false);
    } else if (isMoving) {
      applyStridePose(limbs, walkPhase, 0.68, false);
    } else if (this.activeAction && this.activeAction !== 'hand_hold') {
      applyActionPose(limbs, this.activeAction, this.actionTime || 0, { seatMode: this.actionSeatMode, isSilhouette: false });
    } else {
      resetNeutralPose(limbs);
    }
    if (handSides) applyHandHoldOverlay(limbs, handSides, false);
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, yaw, 0);
      const sLimbs = this.silhouette.userData.limbs;
      if (sLimbs) {
        setIceSkatesVisible(sLimbs, onIce);
        if (onIce) applyIceSkatePose(sLimbs, this._skatePhase, isMoving ? 5.6 : 0, 0, false, !isMoving, true);
        else if (isMoving) applyStridePose(sLimbs, walkPhase, 0.68, false);
        else if (this.activeAction && this.activeAction !== 'hand_hold') applyActionPose(sLimbs, this.activeAction, this.actionTime || 0, { seatMode: this.actionSeatMode, isSilhouette: true });
        else resetNeutralPose(sLimbs);
        if (handSides) applyHandHoldOverlay(sLimbs, handSides, false);
      }
    }
  }

  teleport(x, z, yaw = 0, yOverride = null) {
    this._clearFadingVehicles();
    if (this.vehicle) this.dismountVehicle({ instant: true });
    this.flyActive = false;
    this._resetSkating(true);
    this.clearMoveGoal();
    this.clearAction({ keepPos: true });
    const gy = this.getGroundY ? this.getGroundY(x, z, yOverride) : 0.08;
    const useElevated = Number.isFinite(yOverride) && yOverride > gy + 0.55;
    const spawnY = useElevated ? yOverride : gy;
    this.position.set(x, spawnY, z);
    this.facingYaw = yaw;
    this.jumpY = 0;
    this.velY = 0;
    this._airborne = false;
    this._onRoof = useElevated;
    this._jumpStartedOnRoof = false;
    this._fallPeakY = spawnY;
    this._airTime = 0;
    this._landSquash = 0;
    this._jumpCount = 0;
    this._flipActive = false;
    this._flipTime = 0;
    this._doubleJumpFxTimer = 0;
    this._wishLockTimer = 0;
    this._wishLanternTracker = null;
    this._jumpBuffer = 0;
    this._airBoostTimer = 0;
    this._airVelX = 0;
    this._airVelZ = 0;
    this._curSpeed = 0;
    this.isMoving = false;
    this.root.position.set(x, spawnY, z);
    this.human.userData.shadowGroundY = spawnY;
    this.root.rotation.set(0, 0, 0);
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, yaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, yaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }
  }

  rebuildColliderGrid(colliders = this.colliders) {
    this.colliders = Array.isArray(colliders) ? colliders : [];
    this._colliderGrid.clear();
    const CS = this._colliderCell;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (!c || !Number.isFinite(c.minX) || !Number.isFinite(c.maxX) || !Number.isFinite(c.minZ) || !Number.isFinite(c.maxZ)) continue;
      const x0 = Math.floor(Math.min(c.minX, c.maxX) / CS);
      const x1 = Math.floor(Math.max(c.minX, c.maxX) / CS);
      const z0 = Math.floor(Math.min(c.minZ, c.maxZ) / CS);
      const z1 = Math.floor(Math.max(c.minZ, c.maxZ) / CS);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = (gx << 16) ^ (gz & 0xffff);
          let bucket = this._colliderGrid.get(k);
          if (!bucket) { bucket = []; this._colliderGrid.set(k, bucket); }
          bucket.push(c);
        }
      }
    }
  }

  _inExtraBounds(x, z) {
    for (let i = 0; i < this.extraBounds.length; i++) {
      const eb = this.extraBounds[i];
      if (x >= eb.minX && x <= eb.maxX && z >= eb.minZ && z <= eb.maxZ) return true;
    }
    return false;
  }

  _inAnyBounds(x, z) {
    const b = this.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    return this._inExtraBounds(x, z);
  }

  _blocked(x, z, refY = this.position.y, customR = null) {
    if (!this._inAnyBounds(x, z)) return true;
    const r = customR != null
      ? customR
      : (this.vehicle?.isCar ? (this.vehicle.carMeta?.colRadius || 0.72) : 0.30);
    const CS = this._colliderCell;
    const x0 = Math.floor((x - r) / CS), x1 = Math.floor((x + r) / CS);
    const z0 = Math.floor((z - r) / CS), z1 = Math.floor((z + r) / CS);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = this._colliderGrid.get((gx << 16) ^ (gz & 0xffff));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c._carDisabled) continue;
          if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
        }
      }
    }
    if (this.isBlockedExtra && this.isBlockedExtra(x, z, r, refY)) return true;
    return false;
  }

  _tryUnstickFromCollider(refY = this.position.y, allowWideSearch = false) {
    const px = this.position.x;
    const pz = this.position.z;
    const inInterior = this._inExtraBounds(px, pz);
    const rCheck = inInterior ? 0.18 : 0.24;
    const rSafe = 0.34;
    const maxDy = inInterior ? 0.50 : 0.85;
    const lastDry = this._lastDryPos;
    const useDryBias = !!(lastDry && Math.hypot(lastDry.x - px, lastDry.z - pz) <= 6.0 && Math.abs(lastDry.y - refY) <= maxDy);

    const evalCand = (tx, tz, stepDy = maxDy) => {
      if (!this._inAnyBounds(tx, tz)) return null;
      if (inInterior && !this._inExtraBounds(tx, tz)) return null;
      if (this._blocked(tx, tz, refY, 0.32)) return null;
      const tGy = this.getGroundY ? this.getGroundY(tx, tz, refY) : refY;
      if (!Number.isFinite(tGy)) return null;
      if (Math.abs(tGy - refY) > stepDy) return null;
      if (refY >= -0.15 && tGy < -0.15) return null;
      if (this._blocked(tx, tz, tGy, 0.32)) return null;
      return tGy;
    };

    // ① 优先对命中的静态 AABB 碰撞盒计算最小穿透轴向推离点（解决细墙/护栏内嵌卡死）
    const CS = this._colliderCell;
    const x0 = Math.floor((px - rCheck) / CS), x1 = Math.floor((px + rCheck) / CS);
    const z0 = Math.floor((pz - rCheck) / CS), z1 = Math.floor((pz + rCheck) / CS);
    const seen = new Set();
    const axisCands = [];
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = this._colliderGrid.get((gx << 16) ^ (gz & 0xffff));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c._carDisabled || seen.has(c)) continue;
          seen.add(c);
          if (px + rCheck > c.minX && px - rCheck < c.maxX && pz + rCheck > c.minZ && pz - rCheck < c.maxZ) {
            const pts = [
              [c.minX - rSafe, pz],
              [c.maxX + rSafe, pz],
              [px, c.minZ - rSafe],
              [px, c.maxZ + rSafe],
            ];
            for (let k = 0; k < pts.length; k++) {
              const tx = pts[k][0], tz = pts[k][1];
              const dist = Math.hypot(tx - px, tz - pz);
              if (dist > 3.5) continue;
              const score = dist + (useDryBias ? 0.35 * Math.hypot(tx - lastDry.x, tz - lastDry.z) : 0);
              axisCands.push({ tx, tz, score });
            }
          }
        }
      }
    }
    if (axisCands.length > 0) {
      axisCands.sort((a, b) => a.score - b.score);
      for (let i = 0; i < axisCands.length; i++) {
        const c = axisCands[i];
        const tGy = evalCand(c.tx, c.tz);
        if (tGy !== null) {
          this.position.set(c.tx, tGy, c.tz);
          return true;
        }
      }
    }

    // ② 短距 16 方向径向搜索（兜底复合墙角与 isBlockedExtra 结构护栏内嵌）
    const radii = allowWideSearch
      ? (inInterior ? [0.35, 0.65, 1.0, 1.35] : [0.35, 0.65, 1.0, 1.45, 2.0, 2.8, 4.0, 5.5, 7.5])
      : (inInterior ? [0.35, 0.65, 1.0, 1.35] : [0.35, 0.65, 1.0, 1.45, 2.0]);
    for (let ri = 0; ri < radii.length; ri++) {
      const rad = radii[ri];
      const stepDy = rad > 2.2 ? Math.max(maxDy, 1.2) : maxDy;
      let best = null;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const tx = px + Math.cos(ang) * rad;
        const tz = pz + Math.sin(ang) * rad;
        const tGy = evalCand(tx, tz, stepDy);
        if (tGy === null) continue;
        const score = rad + (useDryBias ? 0.35 * Math.hypot(tx - lastDry.x, tz - lastDry.z) : 0);
        if (!best || score < best.score) best = { tx, tz, tGy, score };
      }
      if (best) {
        this.position.set(best.tx, best.tGy, best.tz);
        return true;
      }
    }
    return false;
  }

  jump() {
    if (this.qteLocked || this.patrolLocked || this.isWishLocked() || this.vehicle || this.flyActive || this.carryRole === 'partner') return false;
    // 冰面滑冰一段跳：保留优雅 360° 花滑转体；空中再次按下同样支持衔接克制二段跳
    if (this.skating && !this._airborne && Math.abs(this.velY) < 0.35) {
      this.velY = 8.0;
      this._airborne = true;
      this._jumpStartedOnRoof = !!this._onRoof;
      this._airTime = 0;
      this._landSquash = 0;
      this._jumpCount = 1;
      this._flipActive = false;
      this._flipTime = 0;
      this._skateSpinTimer = this._skateSpinDur;
      this._fallPeakY = this.position.y;
      this._airVelX = this._skateVx;
      this._airVelZ = this._skateVz;
      if (typeof this.onJump === 'function') {
        try {
          this.onJump({
            kind: 'skate_spin',
            count: 1,
            lead: this._jumpLeadSide,
            x: this.position.x,
            y: this.position.y,
            z: this.position.z,
            yaw: this.facingYaw,
            vy: this.velY,
            vx: this._airVelX,
            vz: this._airVelZ,
          });
        } catch {}
      }
      return true;
    }
    // 一段跳（贴近真实人体运动能力：可利落越过矮灌木与路缘石，避免超人式跃起）
    if (!this._airborne && Math.abs(this.velY) < 0.35) {
      this.velY = 8.8;
      this._airborne = true;
      this._jumpStartedOnRoof = !!this._onRoof;
      this._airTime = 0;
      this._landSquash = 0;
      this._jumpCount = 1;
      this._flipActive = false;
      this._flipTime = 0;
      this._jumpBuffer = 0;
      this._airBoostTimer = 0;
      this._jumpLeadSide = -this._jumpLeadSide;
      this._fallPeakY = this.position.y;
      this._bounceSquash = 0.22;
      if (this._curSpeed > 0.2) {
        this._airVelX = Math.sin(this.facingYaw) * this._curSpeed;
        this._airVelZ = Math.cos(this.facingYaw) * this._curSpeed;
      } else {
        this._airVelX = 0;
        this._airVelZ = 0;
      }
      if (typeof this.onJump === 'function') {
        try {
          this.onJump({
            kind: 'single',
            count: 1,
            lead: this._jumpLeadSide,
            x: this.position.x,
            y: this.position.y,
            z: this.position.z,
            yaw: this.facingYaw,
            vy: this.velY,
            vx: this._airVelX,
            vz: this._airVelZ,
          });
        } catch {}
      }
      return true;
    }
    // 二段跳（贴近正常人体运动能力：大幅收敛高度与水平跨度，干脆前翻小跃而非超长轻功飞行）
    if (this._airborne && this._jumpCount < 2 && (this._jumpCount === 0 || this._airTime >= 0.04)) {
      this.velY = Math.max(6.4, Math.min(7.8, this.velY * 0.50 + 4.2));
      this._jumpCount = 2;
      this._skateSpinTimer = 0;
      this._flipActive = true;
      this._flipTime = 0;
      this._flipDur = 0.46;
      this._doubleJumpFxTimer = 0.38;
      this._jumpBuffer = 0;
      this._bounceSquash = 0.18;
      this._airBoostTimer = 0;
      const baseSpd = Math.max(this._curSpeed, this.isMoving ? this.walkSpeed : 0);
      if (baseSpd > 0.2) {
        const airSpd = Math.min(7.2, baseSpd * 0.78);
        this._airVelX = Math.sin(this.facingYaw) * airSpd;
        this._airVelZ = Math.cos(this.facingYaw) * airSpd;
      }
      if (typeof this.onJump === 'function') {
        try {
          this.onJump({
            kind: 'double',
            count: 2,
            lead: this._jumpLeadSide,
            x: this.position.x,
            y: this.position.y,
            z: this.position.z,
            yaw: this.facingYaw,
            vy: this.velY,
            vx: this._airVelX,
            vz: this._airVelZ,
          });
        } catch {}
      }
      return true;
    }
    // 若已经二段跳并在临近落地瞬间提前按 Space，写入 0.14s 输入缓冲，脚尖触地瞬间无缝衔接下一轮一段跳
    if (this._airborne && this._jumpCount >= 2 && this.velY < 0) {
      this._jumpBuffer = 0.14;
    }
    return false;
  }

  _applyAirborneLimbs(limbs) {
    applyAirbornePose(limbs, {
      velY: this.velY,
      jumpLeadSide: this._jumpLeadSide,
      skateSpinTimer: this._skateSpinTimer,
      skateSpinDur: this._skateSpinDur,
      flipActive: this._flipActive,
      flipTime: this._flipTime,
      flipDur: this._flipDur,
    });
  }

  _applyLandSquashLimbs(limbs, k) {
    applyLandSquashPose(limbs, k);
  }

  _canMoveHoriz(nx, nz, refY = this.position.y) {
    if (!this._inAnyBounds(nx, nz)) return false;
    // 室内空间（extraBounds，如 7 公寓 1F–7F / 图书馆 / 主楼等）始终走精确室内碰撞网格，防止二段跳或飞行穿墙
    if (this._inExtraBounds(nx, nz)) return !this._blocked(nx, nz, refY);
    const groundY = this.getGroundY ? this.getGroundY(nx, nz, refY) : 0.08;
    const isElevated = this.flyActive || this._onRoof || refY > groundY + 1.15;
    if (isElevated && typeof this.isElevatedBlocked === 'function') {
      return !this.isElevatedBlocked(this.position.x, this.position.z, nx, nz, refY);
    }
    return !this._blocked(nx, nz, refY);
  }

  _querySupportY(x, z, curY) {
    const groundY = this.getGroundY ? this.getGroundY(x, z, curY) : 0.08;
    if (typeof this.getRoofSupportY === 'function' && (this.flyActive || this._airborne || this._onRoof || curY > groundY + 0.30 || Math.abs(this.velY) > 0.05)) {
      const roofY = this.getRoofSupportY(x, z, curY);
      if (Number.isFinite(roofY) && roofY > groundY) {
        return { supportY: roofY, groundY, isRoof: roofY > groundY + 0.55 };
      }
    }
    return { supportY: groundY, groundY, isRoof: false };
  }

  // 所有建筑顶部（屋顶/阳台）落点拦截：触达瞬间直接传送至就近安全地面，杜绝在屋顶/阳台停留
  _tryTriggerRoofLand(supportY, groundY, fromFly = false) {
    if (!fromFly && this._roofRescueCooldown > 0) return false;
    if (typeof this.onRoofLand !== 'function') return false;
    this._roofRescueCooldown = 0.22;
    this._onRoof = false;
    this._airborne = false;
    this.velY = 0;
    this._jumpCount = 0;
    this._jumpBuffer = 0;
    this._flipActive = false;
    this._flipTime = 0;
    this._airBoostTimer = 0;
    this._airVelX = 0;
    this._airVelZ = 0;
    this._curSpeed = 0;
    this.isMoving = false;
    try {
      return !!this.onRoofLand({
        x: this.position.x,
        y: supportY,
        z: this.position.z,
        groundY,
        fromFly: !!fromFly,
      });
    } catch {
      return false;
    }
  }

  _ensureBounceFootFx() {
    this._bounceFx = ensureBounceFootFxOn(this.root, true);
    return this._bounceFx;
  }

  // 二段跳空中瞬时脚底旋风气流特效（启动时已预热，首跳 0 分配零卡顿；仅二段翻滚瞬间浮现 0.56s）
  _updateBounceFootFx(dt) {
    if (this._doubleJumpFxTimer > 0) {
      this._doubleJumpFxTimer = Math.max(0, this._doubleJumpFxTimer - (dt || 0));
    }
    const show = Boolean(this._doubleJumpFxTimer > 0 && this._airborne && !this.flyActive && !this.vehicle && !this.qteLocked);
    updateBounceFootFx(this.root, show, dt, { airborne: this._airborne, flipActive: this._flipActive });
  }

  triggerSnowHit(sec = 2.6) {
    const dur = Math.max(0.4, Number(sec) || 2.6);
    this._snowHitTimer = Math.max(this._snowHitTimer || 0, dur);
    this.human?.userData?.exprCtrl?.setExpr?.('dizzy', Math.min(dur, 2.2));
  }

  triggerCallReactOverlay(charged = false, sec = 0.95) {
    const dur = Math.max(0.45, Number(sec) || 0.95);
    this._callReactDur = dur;
    this._callReactTimer = dur;
    this._callReactCharged = !!charged;
    this.human?.userData?.exprCtrl?.setExpr?.(charged ? 'surprised' : 'cheer', Math.max(dur, 1.15));
  }

  update(dt, keys, camera) {
    if (this.root && this.root.rotation.y !== 0) this.root.rotation.y = 0;
    this._updateFadingVehicles(dt);
    this._updateParkedPatrolBike(dt);
    this._updateBounceFootFx(dt);
    updateSmokeSmellWisps(this.human, !!(this._smokeSmellActive && !this.vehicle), dt);
    if (this._snowHitTimer > 0) {
      this._snowHitTimer = Math.max(0, this._snowHitTimer - dt);
    }
    if (this._callReactTimer > 0) {
      this._callReactTimer = Math.max(0, this._callReactTimer - dt);
    }
    if (this._emojiPoseTimer > 0) {
      this._emojiPoseTimer = Math.max(0, this._emojiPoseTimer - dt);
      if (this._emojiPoseTimer <= 0) this._emojiPoseKind = '';
    }
    if (this._wishLockTimer > 0) {
      this._wishLockTimer = Math.max(0, this._wishLockTimer - dt);
    }
    if (this._roofRescueCooldown > 0) {
      this._roofRescueCooldown = Math.max(0, this._roofRescueCooldown - dt);
    }
    if (this._noseCoverActive) {
      this._noseCoverT = (this._noseCoverT || 0) + Math.min(0.08, Math.max(0, dt || 0));
    }
    if (this.qteLocked) {
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }
    if (this.carryRole === 'partner') {
      this.isMoving = false;
      this._curSpeed = 0;
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    const useFpBasis = Boolean(
      this.firstPersonMode &&
      Number.isFinite(this.firstPersonYaw) &&
      !this.vehicle &&
      !this.flyActive &&
      !this.skating &&
      !this.patrolLocked &&
      !(this.isSeatedOnBench && this.isSeatedOnBench()) &&
      !(this.isWishLocked && this.isWishLocked())
    );
    const camForward = this._camForward || (this._camForward = new THREE.Vector3());
    if (useFpBasis) {
      camForward.set(Math.sin(this.firstPersonYaw), 0, Math.cos(this.firstPersonYaw));
    } else {
      camera.getWorldDirection(camForward);
      camForward.y = 0;
      if (camForward.lengthSq() < 1e-4) camForward.set(0, 0, -1);
      camForward.normalize();
    }
    const camRight = (this._camRight || (this._camRight = new THREE.Vector3())).set(-camForward.z, 0, camForward.x);

    let mx = 0, mz = 0;
    if (isActionKeyActive(keys, 'moveForward')) { mx += camForward.x; mz += camForward.z; }
    if (isActionKeyActive(keys, 'moveBack')) { mx -= camForward.x; mz -= camForward.z; }
    if (isActionKeyActive(keys, 'moveRight')) { mx += camRight.x; mz += camRight.z; }
    if (isActionKeyActive(keys, 'moveLeft')) { mx -= camRight.x; mz -= camRight.z; }

    let len = Math.hypot(mx, mz);
    let usingTouchJoy = false;
    if (len <= 0.01 && this.touchJoy && this.touchJoy.active && this.touchJoy.mag > 0) {
      mx = camRight.x * this.touchJoy.x + camForward.x * (-this.touchJoy.y);
      mz = camRight.z * this.touchJoy.x + camForward.z * (-this.touchJoy.y);
      len = Math.hypot(mx, mz);
      usingTouchJoy = len > 0.01;
    }
    let usingGoal = false;
    let goalDist = Infinity;
    let arriveRadius = (!this.vehicle && this.moveGoal && this.moveGoal.arriveRadius > 0) ? this.moveGoal.arriveRadius : 0.32;
    if (this.vehicle) {
      if (this.vehicle.isCar) {
        const cMeta = this.vehicle.carMeta || getCarKindMeta(this.vehicle.carKind);
        arriveRadius = Math.max(0.90, (cMeta.wid || 1.84) * 0.52);
      } else {
        arriveRadius = 0.55;
      }
    }
    if (len > 0.01) {
      if (this.moveGoal) this.clearMoveGoal();
    } else if (this.moveGoal) {
      let gx = this.moveGoal.x - this.position.x;
      let gz = this.moveGoal.z - this.position.z;
      goalDist = Math.hypot(gx, gz);
      // 连续路点无缝过弯：抵达当前转角时若有下一路点 nextGoal，直接平滑接力绝不停顿归零速度
      if (goalDist <= Math.max(arriveRadius, this.moveGoal.nextGoal ? 0.36 : 0) && this.moveGoal.nextGoal) {
        this.moveGoal.x = this.moveGoal.nextGoal.x;
        this.moveGoal.z = this.moveGoal.nextGoal.z;
        this.moveGoal.nextGoal = null;
        gx = this.moveGoal.x - this.position.x;
        gz = this.moveGoal.z - this.position.z;
        goalDist = Math.hypot(gx, gz);
      }
      if (goalDist <= arriveRadius) {
        this.clearMoveGoal();
      } else {
        mx = gx;
        mz = gz;
        len = goalDist;
        usingGoal = true;
      }
    }

    // 许愿放飞孔明灯前 5 秒锁定移动（保持站立目送灯升空）
    if (this.isWishLocked()) {
      mx = 0;
      mz = 0;
      len = 0;
      usingTouchJoy = false;
      usingGoal = false;
      if (this.moveGoal) this.clearMoveGoal();
    }
    this.hasManualMoveInput = !usingGoal && len > 0.01;
    this.hasMoveInput = len > 0.01;
    if (typeof this.onHandHoldMoveInput === 'function') {
      try { this.onHandHoldMoveInput(this.hasMoveInput); } catch {}
    }
    if (this.handHoldFollower && !this.hasMoveInput) {
      this.isMoving = false;
      this._curSpeed = 0;
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    this.isMoving = len > 0.01;
    const isSprinting =
      isActionKeyActive(keys, 'sprint') ||
      keys.has('SprintActive') ||
      (usingTouchJoy && this.touchJoy.running) ||
      (usingGoal && !!(this.moveGoal && this.moveGoal.sprint));
    this.isSprintingNow = isSprinting;

    if (this.vehicle) {
      const v = this.vehicle;
      if (v.isPassenger) {
        this.isMoving = false;
        this._curSpeed = 0;
        this._signedVel = 0;
        if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      const kbFwd = isActionKeyActive(keys, 'moveForward') ? 1 : 0;
      const kbBack = isActionKeyActive(keys, 'moveBack') ? 1 : 0;
      const kbSteer = (isActionKeyActive(keys, 'moveLeft') ? 1 : 0) - (isActionKeyActive(keys, 'moveRight') ? 1 : 0);
      let throttleFwd = kbFwd;
      let throttleBack = kbBack;
      let steerInput = kbSteer;
      if (!kbFwd && !kbBack && kbSteer === 0 && this.touchJoy && this.touchJoy.active) {
        const jx = this.touchJoy.x;
        const jy = this.touchJoy.y;
        throttleFwd = jy < -0.10 ? THREE.MathUtils.clamp((-jy - 0.10) / 0.90, 0, 1) : 0;
        throttleBack = jy > 0.24 ? THREE.MathUtils.clamp((jy - 0.24) / 0.76, 0, 1) : 0;
        const absJx = Math.abs(jx);
        if (absJx > 0.15) {
          const tSteer = THREE.MathUtils.clamp((absJx - 0.15) / 0.85, 0, 1);
          steerInput = -Math.sign(jx) * Math.pow(tSteer, 1.35);
        }
      }
      const useChaseInput = !!(this.vehicleChaseMode && !usingGoal);
      const joyVehScale = (usingTouchJoy && !isSprinting)
        ? THREE.MathUtils.lerp(0.38, 1.0, Math.pow(THREE.MathUtils.clamp(this.touchJoy.mag, 0, 1), 0.85))
        : 1.0;

      if (v.isCar) {
        const meta = v.carMeta || getCarKindMeta(v.carKind);
        // 载具拥有独立物理速度段（不受步行快/慢档扭曲），汽车巡航即超越电瓶车冲刺，满油推背感明确领先
        const cruiseSpeed = meta.cruise;
        const boostSpeed = meta.boost;
        const baseVehTarget = isSprinting ? boostSpeed : cruiseSpeed;
        const targetSpeed = (useChaseInput && throttleFwd > 0 && throttleFwd < 0.98)
          ? baseVehTarget * THREE.MathUtils.lerp(0.38, 1.0, throttleFwd)
          : baseVehTarget * (useChaseInput ? 1.0 : joyVehScale);

        const prevSigned = this._signedVel;
        const prevSpeed = this._curSpeed;
        let moveDirX = Math.sin(this.facingYaw);
        let moveDirZ = Math.cos(this.facingYaw);
        let steerTarget = 0;
        let yawRate = 0;
        let reversing = false;
        let braking = false;

        if (useChaseInput) {
          const maxRev = 10.0;
          if (throttleFwd && !throttleBack) {
            if (this._signedVel < -0.4) {
              this._signedVel = Math.min(0, this._signedVel + 42 * dt);
              braking = true;
            } else if (this._signedVel < 0.05) {
              this._signedVel = Math.min(targetSpeed, 6.2);
            } else {
              this._signedVel += (targetSpeed - this._signedVel) * (1 - Math.exp(-5.8 * dt));
            }
          } else if (throttleBack && !throttleFwd) {
            if (this._signedVel > 0.6) {
              this._signedVel = Math.max(0, this._signedVel - 46 * dt);
              braking = true;
            } else {
              reversing = true;
              braking = true;
              if (this._signedVel > -0.05) this._signedVel = -Math.min(maxRev, 4.0);
              else this._signedVel += (-maxRev - this._signedVel) * (1 - Math.exp(-5.4 * dt));
            }
          } else if (steerInput !== 0 && Math.abs(this._signedVel) < 0.8) {
            // 原地仅按左右转向时轻柔怠速蠕行转向，出库丝滑不卡手
            this._signedVel += (4.8 - this._signedVel) * (1 - Math.exp(-6.0 * dt));
          } else {
            this._signedVel *= Math.exp(-5.8 * dt);
            if (Math.abs(this._signedVel) < 0.25) this._signedVel = 0;
            if (Math.abs(this._signedVel) > 1.4) braking = true;
          }

          if (this._signedVel < -0.05) reversing = true;
          this._curSpeed = Math.abs(this._signedVel);
          this.isMoving = this._curSpeed > 0.05 || steerInput !== 0;

          const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
          const steerDir = this._signedVel < -0.25 ? -steerInput : steerInput;
          const baseTurn = meta.turnRate * 0.36;
          const turnScale = (0.62 + 0.38 * Math.min(1, this._curSpeed / 4.5)) * (1 - 0.30 * speedRatio);
          yawRate = steerInput !== 0 ? (steerDir * baseTurn * turnScale) : 0;
          this.facingYaw += yawRate * dt;
          steerTarget = steerInput * 0.44;
          const sign = this._signedVel < 0 ? -1 : 1;
          moveDirX = Math.sin(this.facingYaw) * sign;
          moveDirZ = Math.cos(this.facingYaw) * sign;
        } else if (this.isMoving) {
          const wantX = mx / len;
          const wantZ = mz / len;
          const targetYaw = Math.atan2(wantX, wantZ);
          let angleDiff = targetYaw - this.facingYaw;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

          // 鼠标点地目标专用：按剩余距离做平方根制动减速，杜绝近距冲过头绕圈
          let effTarget = targetSpeed;
          if (usingGoal) {
            const remDist = Math.max(0, goalDist - arriveRadius * 0.5);
            effTarget = Math.min(effTarget, Math.max(2.0, Math.sqrt(2 * 9.5 * remDist)));
          }

          // 大角度急反打方向时短暂降速再回提，兼顾跟手性与转向自然度
          if (!usingGoal && this._curSpeed > 8.5) {
            const turnDot = wantX * this._vehMoveX + wantZ * this._vehMoveZ;
            if (turnDot < -0.25) {
              this._curSpeed = Math.max(8.5, this._curSpeed * 0.45);
              braking = true;
            }
          }

          const spdRate = (usingGoal && effTarget < this._curSpeed) ? 16.0 : 12.0;
          if (this._curSpeed < 0.01) {
            this._curSpeed = Math.min(effTarget, 7.5);
          } else {
            this._curSpeed += (effTarget - this._curSpeed) * (1 - Math.exp(-spdRate * dt));
          }
          const nextYaw = smoothYaw(this.facingYaw, targetYaw, 1 - Math.exp(-13.5 * dt));
          let dYaw = nextYaw - this.facingYaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          yawRate = dYaw / Math.max(dt, 1e-4);
          steerTarget = THREE.MathUtils.clamp(angleDiff * 0.72, -0.46, 0.46);
          this.facingYaw = nextYaw;
          // 与步行一致：位移严格朝向相机/摇杆输入方向，不沿旧车头弧线甩尾，也不自动切倒车
          moveDirX = wantX;
          moveDirZ = wantZ;
          this._vehMoveX = wantX;
          this._vehMoveZ = wantZ;
          this._signedVel = this._curSpeed;
        } else {
          // 松键干脆刹停并沿最后行驶方向收尾，避免拖沓滑行或朝向乱窜
          moveDirX = this._vehMoveX;
          moveDirZ = this._vehMoveZ;
          this._curSpeed *= Math.exp(-26 * dt);
          if (this._curSpeed < 0.35) this._curSpeed = 0;
          this._signedVel = this._curSpeed;
        }

        const accel = useChaseInput
          ? ((this._signedVel - prevSigned) / Math.max(dt, 1e-4))
          : ((this._curSpeed - prevSpeed) / Math.max(dt, 1e-4));
        braking = braking || reversing || (!this.isMoving && this._curSpeed > 1.2) || accel < -4.0;
        v.isBraking = braking;
        v.steerAngle += (steerTarget - v.steerAngle) * (1 - Math.exp(-12 * dt));
        const targetRoll = THREE.MathUtils.clamp(yawRate * 0.016, -0.062, 0.062) * Math.min(1, this._curSpeed / 10);
        const targetPitch = THREE.MathUtils.clamp(-accel * 0.0038, -0.038, 0.048);
        v.bodyRoll += (targetRoll - v.bodyRoll) * (1 - Math.exp(-10 * dt));
        v.bodyPitch += (targetPitch - v.bodyPitch) * (1 - Math.exp(-10 * dt));

        let signedMoved = 0;
        if (this._curSpeed > 0.01) {
          const prevX = this.position.x;
          const prevZ = this.position.z;
          const totalDist = usingGoal ? Math.min(this._curSpeed * dt, goalDist) : (this._curSpeed * dt);
          const subSteps = Math.max(1, Math.ceil(totalDist / 0.20));
          const stepX = (moveDirX * totalDist) / subSteps;
          const stepZ = (moveDirZ * totalDist) / subSteps;
          for (let s = 0; s < subSteps; s++) {
            const nx = this.position.x + stepX;
            if (!this._blocked(nx, this.position.z)) this.position.x = nx;
            const nz = this.position.z + stepZ;
            if (!this._blocked(this.position.x, nz)) this.position.z = nz;
          }
          const dx = this.position.x - prevX;
          const dz = this.position.z - prevZ;
          const fwdX = Math.sin(this.facingYaw);
          const fwdZ = Math.cos(this.facingYaw);
          signedMoved = dx * fwdX + dz * fwdZ;
          const movedMag = Math.hypot(dx, dz);
          if (movedMag < Math.min(0.015, totalDist * 0.12)) {
            if (usingGoal) {
              this._goalStuckTimer += dt;
              if (this._goalStuckTimer > 0.48) {
                this.clearMoveGoal();
                this.isMoving = false;
                this._curSpeed = 0;
                this._signedVel = 0;
              }
            } else if (!this.isMoving) {
              this._curSpeed = 0;
              this._signedVel = 0;
            } else {
              this._curSpeed *= Math.exp(-16 * dt);
              if (this._curSpeed < 0.25) this._curSpeed = 0;
              this._signedVel = this._signedVel < 0 ? -this._curSpeed : this._curSpeed;
            }
          } else if (usingGoal && this.moveGoal) {
            this._goalStuckTimer = 0;
            const newDist = Math.hypot(this.moveGoal.x - this.position.x, this.moveGoal.z - this.position.z);
            if (newDist <= arriveRadius && !this.moveGoal.nextGoal) {
              this.clearMoveGoal();
            } else if (newDist < (this.moveGoal.bestDist ?? Infinity) - 0.08) {
              this.moveGoal.bestDist = newDist;
              this.moveGoal.noProgressTimer = 0;
            } else {
              this.moveGoal.noProgressTimer = (this.moveGoal.noProgressTimer || 0) + dt;
              const limit = newDist > 6.0 ? 1.4 : 0.95;
              if (this.moveGoal.noProgressTimer > limit) {
                this.clearMoveGoal();
                this.isMoving = false;
              }
            }
          }
        }

        v.ctrl.updateMotion(signedMoved, v.steerAngle, v.bodyRoll, v.bodyPitch, braking);

        const targetY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
        this.position.y += (targetY - this.position.y) * Math.min(1, dt * 24);
        this.jumpY = 0;
        this.velY = 0;

        this.root.position.set(this.position.x, this.position.y, this.position.z);
        v.ctrl.group.position.set(0, 0, 0);
        v.ctrl.group.rotation.set(0, this.facingYaw, 0);
        if (this.human.visible) this.human.visible = false;
        if (this.silhouette && this.silhouette.visible) this.silhouette.visible = false;
        if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      // 自行车 / 电动滑板车 / 电瓶车 / 执勤电摩独立物理速度段（不受步行档缩放，层级分明：自行车 14.5/19.5 < 滑板车 19/24 < 电瓶车 21.5/28.0 < 执勤电摩 23.0/30.0 < 汽车 29~42.5）
      const cruiseSpeed = Number.isFinite(v.cruiseSpeed)
        ? v.cruiseSpeed
        : (v.isKickScooter ? 19.0 : (v.isScooter ? (v.policeLivery ? 23.0 : 21.5) : 14.5));
      const boostSpeed = Number.isFinite(v.maxSpeed)
        ? v.maxSpeed
        : (v.isKickScooter ? 24.0 : (v.isScooter ? (v.policeLivery ? 30.0 : 28.0) : 19.5));
      const isObserveAutoGoal = !!(usingGoal && this.moveGoal?.observeAuto && Number.isFinite(this.moveGoal.speed) && this.moveGoal.speed > 0);
      const baseBikeTarget = isObserveAutoGoal
        ? THREE.MathUtils.clamp(this.moveGoal.speed, 0.4, boostSpeed)
        : (isSprinting ? boostSpeed : cruiseSpeed);
      const targetSpeed = (useChaseInput && throttleFwd > 0 && throttleFwd < 0.98)
        ? baseBikeTarget * THREE.MathUtils.lerp(0.40, 1.0, throttleFwd)
        : baseBikeTarget * ((useChaseInput || isObserveAutoGoal) ? 1.0 : joyVehScale);

      let dirX = Math.sin(this.facingYaw);
      let dirZ = Math.cos(this.facingYaw);
      let targetLean = 0;

      if (useChaseInput) {
        const maxRev = v.isKickScooter ? 4.4 : (v.isScooter ? 5.2 : 4.0);
        if (throttleFwd && !throttleBack) {
          if (this._signedVel < -0.25) {
            this._signedVel = Math.min(0, this._signedVel + 34 * dt);
          } else if (this._signedVel < 0.05) {
            this._signedVel = Math.min(targetSpeed, v.isKickScooter ? 7.2 : (v.isScooter ? 6.8 : 4.8));
          } else {
            const accelRate = v.isKickScooter ? 11.5 : (v.isScooter ? 10.5 : 7.6);
            this._signedVel += (targetSpeed - this._signedVel) * (1 - Math.exp(-accelRate * dt));
          }
        } else if (throttleBack && !throttleFwd) {
          if (this._signedVel > 0.45) {
            this._signedVel = Math.max(0, this._signedVel - 36 * dt);
          } else {
            this._signedVel += (-maxRev - this._signedVel) * (1 - Math.exp(-7.2 * dt));
          }
        } else if (steerInput !== 0 && Math.abs(this._signedVel) < 0.6) {
          this._signedVel += (3.8 - this._signedVel) * (1 - Math.exp(-7.5 * dt));
        } else {
          this._signedVel *= Math.exp(-9.0 * dt);
          if (Math.abs(this._signedVel) < 0.25) this._signedVel = 0;
        }

        this._curSpeed = Math.abs(this._signedVel);
        this.isMoving = this._curSpeed > 0.05 || steerInput !== 0;

        const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
        const steerDir = this._signedVel < -0.2 ? -steerInput : steerInput;
        const baseTurn = v.isKickScooter ? 3.15 : (v.isScooter ? 2.55 : 2.75);
        const yawRate = steerInput !== 0 ? (steerDir * baseTurn * (1 - 0.18 * speedRatio)) : 0;
        this.facingYaw += yawRate * dt;
        targetLean = THREE.MathUtils.clamp(-yawRate * 0.085, -0.22, 0.22) * Math.min(1, this._curSpeed / 5.0);
        const sign = this._signedVel < 0 ? -1 : 1;
        dirX = Math.sin(this.facingYaw) * sign;
        dirZ = Math.cos(this.facingYaw) * sign;
      } else if (this.isMoving) {
        dirX = mx / len;
        dirZ = mz / len;
        let bikeTarget = targetSpeed;
        if (usingGoal) {
          const remDist = Math.max(0, goalDist - arriveRadius * 0.5);
          const minApproach = isObserveAutoGoal ? Math.min(1.2, bikeTarget) : 2.0;
          bikeTarget = Math.min(bikeTarget, Math.max(minApproach, Math.sqrt(2 * 10.5 * remDist)));
        }
        if (!usingGoal && this._curSpeed > 6.5) {
          const turnDot = dirX * this._vehMoveX + dirZ * this._vehMoveZ;
          if (turnDot < -0.25) {
            this._curSpeed = Math.max(6.5, this._curSpeed * 0.50);
          }
        }
        const accelRate = (usingGoal && bikeTarget < this._curSpeed) ? 16.0 : (isObserveAutoGoal ? 8.5 : 13.5);
        if (this._curSpeed < 0.01) {
          this._curSpeed = isObserveAutoGoal
            ? Math.min(bikeTarget, 1.8)
            : Math.min(bikeTarget, v.isKickScooter ? 8.0 : (v.isScooter ? 8.2 : 6.4));
        } else {
          this._curSpeed += (bikeTarget - this._curSpeed) * (1 - Math.exp(-accelRate * dt));
        }
        this._signedVel = this._curSpeed;
        this._vehMoveX = dirX;
        this._vehMoveZ = dirZ;
        const targetYaw = Math.atan2(dirX, dirZ);
        const nextYaw = smoothYaw(this.facingYaw, targetYaw, 1 - Math.exp(-14.5 * dt));
        let dYaw = nextYaw - this.facingYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const yawRate = dYaw / Math.max(dt, 1e-4);
        targetLean = THREE.MathUtils.clamp(-yawRate * 0.045, -0.22, 0.22) * Math.min(1, this._curSpeed / 6.5);
        this.facingYaw = nextYaw;
      } else {
        dirX = this._vehMoveX;
        dirZ = this._vehMoveZ;
        this._curSpeed *= Math.exp(-28 * dt);
        if (this._curSpeed < 0.30) this._curSpeed = 0;
        this._signedVel = this._curSpeed;
      }

      v.steerLean += (targetLean - v.steerLean) * (1 - Math.exp(-12 * dt));

      let signedMoved = 0;
      if (this._curSpeed > 0.01) {
        const prevX = this.position.x;
        const prevZ = this.position.z;
        const totalDist = usingGoal ? Math.min(this._curSpeed * dt, goalDist) : (this._curSpeed * dt);
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.20));
        const stepX = (dirX * totalDist) / subSteps;
        const stepZ = (dirZ * totalDist) / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const beforeSX = this.position.x;
          const beforeSZ = this.position.z;
          const nx = beforeSX + stepX;
          if (!this._blocked(nx, beforeSZ)) this.position.x = nx;
          const nz = beforeSZ + stepZ;
          if (!this._blocked(this.position.x, nz)) this.position.z = nz;
          // 观察模式 AI 骑行擦边绕行护栏：遇偶发路缘/停放单车轻柔侧滑绕行，杜绝原地卡死再被远端拉回
          if (usingGoal && this.moveGoal?.observeAuto && Math.hypot(this.position.x - beforeSX, this.position.z - beforeSZ) < Math.hypot(stepX, stepZ) * 0.25) {
            const latX = -dirZ;
            const latZ = dirX;
            const stepMag = Math.max(0.08, Math.hypot(stepX, stepZ));
            const sideSign = this._obsSkirtSign || 1;
            for (const sgn of [sideSign, -sideSign]) {
              const tryX = beforeSX + latX * sgn * stepMag * 0.9;
              const tryZ = beforeSZ + latZ * sgn * stepMag * 0.9;
              if (!this._blocked(tryX, tryZ)) {
                this.position.x = tryX;
                this.position.z = tryZ;
                this._obsSkirtSign = sgn;
                break;
              }
            }
          }
        }
        const dx = this.position.x - prevX;
        const dz = this.position.z - prevZ;
        const fwdX = Math.sin(this.facingYaw);
        const fwdZ = Math.cos(this.facingYaw);
        signedMoved = dx * fwdX + dz * fwdZ;
        const movedMag = Math.hypot(dx, dz);
        if (movedMag < Math.min(0.015, totalDist * 0.12)) {
          if (usingGoal) {
            this._goalStuckTimer += dt;
            if (this._goalStuckTimer > 0.42) {
              this.clearMoveGoal();
              this.isMoving = false;
              this._curSpeed = 0;
              this._signedVel = 0;
            }
          } else if (!this.isMoving) {
            this._curSpeed = 0;
            this._signedVel = 0;
          } else {
            this._curSpeed *= Math.exp(-16 * dt);
            if (this._curSpeed < 0.25) this._curSpeed = 0;
            this._signedVel = this._signedVel < 0 ? -this._curSpeed : this._curSpeed;
          }
        } else if (usingGoal && this.moveGoal) {
          this._goalStuckTimer = 0;
          const newDist = Math.hypot(this.moveGoal.x - this.position.x, this.moveGoal.z - this.position.z);
          if (newDist <= arriveRadius) {
            if (this.moveGoal.nextGoal) {
              this.moveGoal.x = this.moveGoal.nextGoal.x;
              this.moveGoal.z = this.moveGoal.nextGoal.z;
              this.moveGoal.nextGoal = null;
              this.moveGoal.bestDist = Infinity;
              this.moveGoal.noProgressTimer = 0;
            } else {
              this.clearMoveGoal();
            }
          } else if (newDist < (this.moveGoal.bestDist ?? Infinity) - 0.08) {
            this.moveGoal.bestDist = newDist;
            this.moveGoal.noProgressTimer = 0;
          } else {
            this.moveGoal.noProgressTimer = (this.moveGoal.noProgressTimer || 0) + dt;
            if (this.moveGoal.noProgressTimer > 1.0) {
              this.clearMoveGoal();
              this.isMoving = false;
            }
          }
        }
      }

      if (!v.isScooter && !v.isKickScooter && this.isMoving && Math.abs(signedMoved) > 1e-4) {
        v.crankPhase = (v.crankPhase + Math.max(0, signedMoved) * 3.1) % (Math.PI * 200);
      }
      v.ctrl.updateMotion(signedMoved, v.crankPhase);

      const targetY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
      this.position.y += (targetY - this.position.y) * Math.min(1, dt * 24);
      this.jumpY = 0;
      this.velY = 0;

      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.userData.shadowGroundY = this.position.y;
      v.ctrl.group.position.set(0, 0, 0);
      v.ctrl.group.rotation.set(0, this.facingYaw, v.steerLean);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, v.steerLean);

      const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
      const limbs = this.human.userData.limbs;
      applyRidePose(limbs, v.isScooter, v.crankPhase, speedRatio, { steerLean: v.steerLean, isKickScooter: !!v.isKickScooter, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, v.steerLean);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) {
          applyRidePose(sLimbs, v.isScooter, v.crankPhase, speedRatio, { steerLean: v.steerLean, isKickScooter: !!v.isKickScooter, isSilhouette: true });
        }
      }
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    const effSprint = isSprinting && !this.walkOnly;
    const joyWalkScale = (usingTouchJoy && !effSprint)
      ? THREE.MathUtils.lerp(0.38, 1.0, Math.pow(THREE.MathUtils.clamp(this.touchJoy.mag, 0, 1), 0.85))
      : 1.0;
    const goalSpeedOverride = (usingGoal && !effSprint && this.moveGoal && this.moveGoal.speed > 0)
      ? this.moveGoal.speed
      : 0;
    const targetSpeed = goalSpeedOverride > 0
      ? goalSpeedOverride
      : ((effSprint ? this.runSpeed : this.walkSpeed) * joyWalkScale);

    // 1) 吸烟 10s / 昏倒 5s 动作锁定期间：禁止移动与起跳，仅完成自然重力落体并播放姿态
    if (this.patrolLocked) {
      if (this.customSpotPose) this.exitCustomPose();
      if (this.benchSeat) this.exitBenchSeat();
      this.clearMoveGoal();
      this.isMoving = false;
      this._curSpeed = 0;
      let { supportY, groundY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
      if (this.position.y > supportY + 0.08 || this.velY > 0) {
        this.velY = Math.max(-36, this.velY - 26.0 * dt);
        this.position.y += this.velY * dt;
        if (this.position.y <= supportY) {
          this.position.y = supportY;
          this.velY = 0;
          this._airborne = false;
          this._onRoof = isRoof;
          this._fallPeakY = supportY;
        }
      } else {
        this.position.y += (supportY - this.position.y) * Math.min(1, dt * 24);
        this.velY = 0;
        this._airborne = false;
        this._onRoof = isRoof;
        this._fallPeakY = this.position.y;
      }
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.userData.shadowGroundY = supportY;
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      this.actionTime += dt;
      const lockAct = this.activeAction || 'faint';
      const limbs = this.human.userData.limbs;
      applyActionPose(limbs, lockAct, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) applyActionPose(sLimbs, lockAct, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: true });
      }
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    // 2) 起飞模式（Space 爬升 / C 或 Q 或 Ctrl 降落，可飞越楼宇并平稳降落到任意房顶走动）
    if (this.flyActive) {
      if (this.customSpotPose) this.exitCustomPose();
      if (this.benchSeat) this.exitBenchSeat();
      if (this.skating) this._resetSkating(true);
      this._flyTime += dt;
      const flySpeed = effSprint ? 27.0 : 18.0;
      if (this.isMoving) {
        mx /= len;
        mz /= len;
        const totalDist = usingGoal ? Math.min(flySpeed * dt, goalDist) : (flySpeed * dt);
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.30));
        const stepX = (mx * totalDist) / subSteps;
        const stepZ = (mz * totalDist) / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const nx = this.position.x + stepX;
          if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
          const nz = this.position.z + stepZ;
          if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
        }
        this.facingYaw = smoothYaw(this.facingYaw, Math.atan2(mx, mz), dt * 13);
      }
      const wantUp = keys.has('Space') || keys.has('FlyUp');
      const wantDown = keys.has('KeyC') || keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('FlyDown');
      // 爬升流畅，下降采用缓慢平稳漂浮速度（4.0 m/s），彻底杜绝高空急坠/跳楼观感；同时限制最高飞行高度（室外 42m / 室内贴近天花板下方）
      const vyFly = (wantUp ? 9.5 : 0) - (wantDown ? 4.0 : 0);
      const { supportY, groundY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
      const rawNextY = this.position.y + vyFly * dt;
      const minFlyY = supportY;
      const maxFlyY = this.position.x >= 1100 ? Math.min(42.0, groundY + 1.6) : 42.0;
      const nextY = THREE.MathUtils.clamp(rawNextY, minFlyY, Math.max(minFlyY, maxFlyY));
      this.position.y = nextY;
      this.velY = 0;
      this._fallPeakY = nextY;
      this._airborne = nextY > supportY + 0.15;
      this._onRoof = !this._airborne && isRoof;

      // 缓慢下降触达地面或屋顶时自动结束飞行（允许平稳停留在屋顶）
      if (wantDown && !wantUp && rawNextY <= supportY + 0.04) {
        this.flyActive = false;
        this.position.y = supportY;
        this._airborne = false;
        this._onRoof = isRoof;
        this._fallPeakY = supportY;
        keys.delete('FlyDown');
        keys.delete('FlyUp');
        if (typeof this.onFlyAutoLand === 'function') {
          try { this.onFlyAutoLand(isRoof); } catch {}
        }
        this.root.position.set(this.position.x, this.position.y, this.position.z);
        this.human.userData.shadowGroundY = supportY;
        this.human.position.set(0, 0, 0);
        this.human.rotation.set(0, this.facingYaw, 0);
        resetNeutralPose(this.human.userData.limbs);
        if (this.silhouette?.userData?.limbs) resetNeutralPose(this.silhouette.userData.limbs);
        if (typeof this.onActionChange === 'function') {
          try { this.onActionChange(this.getNetworkAction()); } catch {}
        }
        if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.userData.shadowGroundY = supportY;
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      const limbs = this.human.userData.limbs;
      applyActionPose(limbs, 'fly', this._flyTime, { isSilhouette: false });
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', true);
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) {
          applyActionPose(sLimbs, 'fly', this._flyTime, { isSilhouette: true });
          if (this.carryRole === 'leader') applyHandHoldOverlay(sLimbs, 'leader', true);
        }
      }
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    // 2.4) 室内专属互动点锁定（如7公寓坐桌写字/上铺看手机/盖被睡觉/会客厅就坐）：方向键或跳跃即刻平滑起身回到安全过道
    if (this.customSpotPose) {
      if (this.isMoving || this._jumpBuffer > 0) {
        this.exitCustomPose();
      } else {
        const sp = this.customSpotPose;
        this.position.set(sp.wx, sp.wy, sp.wz);
        if (Number.isFinite(sp.facingYaw)) this.facingYaw = sp.facingYaw;
        this.velY = 0;
        this._airborne = false;
        this._curSpeed = 0;
        this.root.position.set(this.position.x, this.position.y, this.position.z);
        this.human.userData.shadowGroundY = this.position.y;
        if (typeof sp.onUpdate === 'function') {
          try { sp.onUpdate(this, dt); } catch {}
        }
        if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
        return;
      }
    }

    // 2.5) 公共座椅入座状态锁定：方向键/摇杆/跳跃即刻平滑起身并落脚至椅前安全空地，静坐时零穿模零抖动
    if (this.benchSeat) {
      if (this.isMoving || this._jumpBuffer > 0) {
        this.exitBenchSeat();
      } else {
        const seat = this.benchSeat;
        this.position.set(seat.wx, seat.wy, seat.wz);
        this.facingYaw = seat.facingYaw;
        this.velY = 0;
        this._airborne = false;
        this._curSpeed = 0;
        this.root.position.set(this.position.x, this.position.y, this.position.z);
        this.human.userData.shadowGroundY = this.position.y;
        this.human.position.set(0, 0, 0);
        this.human.rotation.set(0, this.facingYaw, 0);
        this.actionTime += dt;
        const limbs = this.human.userData.limbs;
        setIceSkatesVisible(limbs, false);
        const activeBenchMode = this.actionSeatMode || 'bench';
        applyActionPose(limbs, 'sit', this.actionTime, { seatMode: activeBenchMode, isSilhouette: false });
        if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
        else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
        if (this._snowHitTimer > 0) applySnowHitOverlay(limbs, this._snowHitTimer, 2.6, false);
        else if (limbs._snowHitFx?.group?.visible) applySnowHitOverlay(limbs, 0, 2.6, false);
        if (this.silhouette) {
          this.silhouette.position.set(0, 0, 0);
          this.silhouette.rotation.set(0, this.facingYaw, 0);
          const sLimbs = this.silhouette.userData.limbs;
          if (sLimbs) {
            applyActionPose(sLimbs, 'sit', this.actionTime, { seatMode: activeBenchMode, isSilhouette: true });
            if (this.carryRole === 'leader') applyHandHoldOverlay(sLimbs, 'leader', false);
            else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(sLimbs);
          }
        }
        if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
        return;
      }
    }

    // 3) 绿园结冰滑冰自动检测与惯性物理（踏上冰面自动切换冰刀滑行：推蹬加速 / 松键优雅滑行 / 弯道压弯漂移 / 反向冰刀急刹）
    if (this._jumpBuffer > 0) this._jumpBuffer = Math.max(0, this._jumpBuffer - dt);
    if (this._airBoostTimer > 0) this._airBoostTimer = Math.max(0, this._airBoostTimer - dt);
    if (this._skateSpinTimer > 0) this._skateSpinTimer = Math.max(0, this._skateSpinTimer - dt);

    const onIceNow = !!(
      this.isOnFrozenIce &&
      !this.vehicle &&
      !this.flyActive &&
      !this.patrolLocked &&
      (this._airborne ? this.skating : this.position.y <= -0.15) &&
      this.isOnFrozenIce(this.position.x, this.position.z, this.position.y)
    );
    if (onIceNow !== this.skating) {
      this.skating = onIceNow;
      if (this.skating) {
        const initSpd = Math.max(this._curSpeed, this.isMoving ? 3.2 : 0);
        this._skateVx = Math.sin(this.facingYaw) * initSpd;
        this._skateVz = Math.cos(this.facingYaw) * initSpd;
        this._skateLean = 0;
        this._skateStopping = false;
        this._skateCoasting = false;
      } else {
        this._skateVx = 0;
        this._skateVz = 0;
        this._skateLean = 0;
        this._skateStopping = false;
        this._skateCoasting = false;
        this._skateSpinTimer = 0;
        setIceSkatesVisible(this.human?.userData?.limbs, false);
      }
      if (typeof this.onSkateStateChange === 'function') {
        try { this.onSkateStateChange(this.skating); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }

    if (this.skating) {
      const hasInput = this.isMoving && len > 0.01;
      const inX = hasInput ? mx / len : 0;
      const inZ = hasInput ? mz / len : 0;
      const maxSkateSpd = (effSprint ? 9.4 : 6.6) * joyWalkScale;
      let curSpd = Math.hypot(this._skateVx, this._skateVz);
      this._skateStopping = false;
      this._skateCoasting = false;
      let targetLean = 0;

      if (hasInput) {
        if (curSpd > 0.25) {
          const vDirX = this._skateVx / curSpd;
          const vDirZ = this._skateVz / curSpd;
          const align = vDirX * inX + vDirZ * inZ;
          const crossY = vDirX * inZ - vDirZ * inX;
          if (align < -0.35 && curSpd > 2.0) {
            // 反向急刹（Hockey Stop）：强力冰刀侧切制动
            this._skateStopping = true;
            const brake = Math.min(curSpd, 14.8 * dt);
            this._skateVx -= vDirX * brake;
            this._skateVz -= vDirZ * brake;
            targetLean = THREE.MathUtils.clamp(-Math.sign(crossY || 1) * 0.30, -0.34, 0.34);
          } else {
            // 推蹬加速 + 冰刀压弯弧线转向（保留一定漂移甩尾乐趣，不会生硬直角折弯）
            const accel = effSprint ? 13.5 : 10.2;
            const grip = Math.min(1, dt * (effSprint ? 3.2 : 2.8));
            const desiredVx = inX * maxSkateSpd;
            const desiredVz = inZ * maxSkateSpd;
            const blendVx = this._skateVx + (desiredVx - this._skateVx) * grip;
            const blendVz = this._skateVz + (desiredVz - this._skateVz) * grip;
            const dvx = blendVx - this._skateVx;
            const dvz = blendVz - this._skateVz;
            const dvMag = Math.hypot(dvx, dvz);
            const maxDv = accel * dt + curSpd * grip * 0.72;
            if (dvMag > maxDv && dvMag > 1e-5) {
              this._skateVx += (dvx / dvMag) * maxDv;
              this._skateVz += (dvz / dvMag) * maxDv;
            } else {
              this._skateVx = blendVx;
              this._skateVz = blendVz;
            }
            targetLean = THREE.MathUtils.clamp(-crossY * Math.min(1, curSpd / 4.2) * 0.38, -0.34, 0.34);
          }
        } else {
          // 起步第一脚推冰
          const kickSpd = Math.min(maxSkateSpd, curSpd + (effSprint ? 11.5 : 9.0) * dt);
          this._skateVx = inX * kickSpd;
          this._skateVz = inZ * kickSpd;
        }
        curSpd = Math.hypot(this._skateVx, this._skateVz);
        if (curSpd > maxSkateSpd) {
          const cap = maxSkateSpd / curSpd;
          this._skateVx *= cap;
          this._skateVz *= cap;
          curSpd = maxSkateSpd;
        }
      } else if (curSpd > 0.14) {
        // 松开方向键后顺滑惯性滑行（低冰面阻尼，自然往前再滑 3~5 米缓缓停稳）
        this._skateCoasting = curSpd > 0.42;
        const glideDrag = Math.exp(-1.18 * dt);
        this._skateVx *= glideDrag;
        this._skateVz *= glideDrag;
        curSpd = Math.hypot(this._skateVx, this._skateVz);
        if (curSpd < 0.14) {
          this._skateVx = 0;
          this._skateVz = 0;
          curSpd = 0;
          this._skateCoasting = false;
        }
      } else {
        this._skateVx = 0;
        this._skateVz = 0;
        curSpd = 0;
      }

      this._skateLean += (targetLean - this._skateLean) * Math.min(1, dt * 8.5);
      this._curSpeed = curSpd;
      this._airVelX = this._skateVx;
      this._airVelZ = this._skateVz;
      this.isMoving = curSpd > 0.15;

      if (curSpd > 0.05) {
        const prevX = this.position.x;
        const prevZ = this.position.z;
        const totalDist = usingGoal ? Math.min(curSpd * dt, goalDist) : (curSpd * dt);
        const dirX = this._skateVx / curSpd;
        const dirZ = this._skateVz / curSpd;
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.18));
        const stepX = (dirX * totalDist) / subSteps;
        const stepZ = (dirZ * totalDist) / subSteps;
        let hitX = false;
        let hitZ = false;
        for (let s = 0; s < subSteps; s++) {
          const nx = this.position.x + stepX;
          if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
          else hitX = true;
          const nz = this.position.z + stepZ;
          if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
          else hitZ = true;
        }
        if (hitX) this._skateVx *= 0.18;
        if (hitZ) this._skateVz *= 0.18;
        const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        if (usingGoal && moved < Math.min(0.015, totalDist * 0.12)) {
          this._goalStuckTimer += dt;
          if (this._goalStuckTimer > 0.42) {
            this.clearMoveGoal();
            this._skateVx = 0;
            this._skateVz = 0;
            this._curSpeed = 0;
            this.isMoving = false;
          }
        } else if (usingGoal) {
          this._goalStuckTimer = 0;
        }
        if (curSpd > 0.25) {
          const glideYaw = Math.atan2(this._skateVx, this._skateVz);
          this.facingYaw = smoothYaw(this.facingYaw, glideYaw, dt * (this._skateStopping ? 6.0 : 10.0));
        }
        this._skatePhase += dt * (2.6 + curSpd * 0.72);
      }
    } else if (this.isMoving) {
      // 空中水平跨度收敛至正常人体跑跳/二段小跃尺度（地面行走/奔跑速度 100% 不变）
      let effTargetSpeed = targetSpeed;
      if (this._airborne) {
        const airCap = this._jumpCount >= 2
          ? (effSprint ? 7.2 : 5.0)
          : (effSprint ? 8.6 : 5.8);
        effTargetSpeed = Math.min(targetSpeed, airCap);
      }
      if (this._curSpeed < 0.01) {
        this._curSpeed = Math.min(effTargetSpeed, targetSpeed);
      } else {
        this._curSpeed += (effTargetSpeed - this._curSpeed) * (1 - Math.exp(-14 * dt));
      }
      const speed = this._curSpeed;
      mx /= len;
      mz /= len;
      this._airVelX = mx * speed;
      this._airVelZ = mz * speed;
      // 子步推进（地面 ≤0.20m 防穿透细栏杆；高空/房顶已用连续线段扫掠，最多 2 步零卡顿）
      const prevX = this.position.x;
      const prevZ = this.position.z;
      const totalDist = usingGoal ? Math.min(speed * dt, goalDist) : (speed * dt);
      const curGroundNow = this.getGroundY ? this.getGroundY(prevX, prevZ, this.position.y) : 0.08;
      const isElevNow = this.flyActive || this._onRoof || this.position.y > curGroundNow + 1.15;
      const subSteps = isElevNow
        ? Math.max(1, Math.min(2, Math.ceil(totalDist / 0.85)))
        : Math.max(1, Math.min(8, Math.ceil(totalDist / 0.20)));
      const stepX = (mx * totalDist) / subSteps;
      const stepZ = (mz * totalDist) / subSteps;
      for (let s = 0; s < subSteps; s++) {
        const beforeSX = this.position.x;
        const beforeSZ = this.position.z;
        const nx = beforeSX + stepX;
        if (this._canMoveHoriz(nx, beforeSZ, this.position.y)) this.position.x = nx;
        const nz = beforeSZ + stepZ;
        if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
        // 观察模式自主漫步安全护栏：若遇偶发动态停靠车辆/单车擦边，轻柔侧滑绕行，杜绝原地蹭碰卡顿
        if (usingGoal && this.moveGoal?.observeAuto && Math.hypot(this.position.x - beforeSX, this.position.z - beforeSZ) < Math.hypot(stepX, stepZ) * 0.25) {
          const latX = -mz;
          const latZ = mx;
          const stepMag = Math.max(0.08, Math.hypot(stepX, stepZ));
          const sideSign = this._obsSkirtSign || 1;
          for (const sgn of [sideSign, -sideSign]) {
            const tryX = beforeSX + latX * sgn * stepMag * 0.9;
            const tryZ = beforeSZ + latZ * sgn * stepMag * 0.9;
            if (this._canMoveHoriz(tryX, tryZ, this.position.y)) {
              this.position.x = tryX;
              this.position.z = tryZ;
              this._obsSkirtSign = sgn;
              break;
            }
          }
        }
      }
      if (usingGoal) {
        const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        if (moved < Math.min(0.015, totalDist * 0.12)) {
          this._goalStuckTimer += dt;
          if (this._goalStuckTimer > 0.42) {
            this.clearMoveGoal();
            this.isMoving = false;
            this._curSpeed = 0;
          }
        } else {
          this._goalStuckTimer = 0;
        }
      }
      if (this.isMoving) {
        if (useFpBasis) {
          this.facingYaw = this.firstPersonYaw;
        } else {
          this.facingYaw = smoothYaw(this.facingYaw, Math.atan2(mx, mz), dt * 15);
        }
        const strideMul = THREE.MathUtils.clamp(speed / (effSprint ? 11.5 : 4.2), 0.55, 1.40);
        this.walkPhase += dt * (effSprint ? 13.5 : 9.2) * strideMul;
      }
    } else if (this._airborne && (Math.abs(this._airVelX) > 0.15 || Math.abs(this._airVelZ) > 0.15)) {
      // 空中松开方向键时保留适度惯性并较快收敛，避免超远漂浮滑行
      const decay = Math.exp(-4.8 * dt);
      this._airVelX *= decay;
      this._airVelZ *= decay;
      const airDist = Math.hypot(this._airVelX, this._airVelZ) * dt;
      const curGroundAir = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
      const isElevAir = this.flyActive || this._onRoof || this.position.y > curGroundAir + 1.15;
      const subSteps = isElevAir
        ? Math.max(1, Math.min(2, Math.ceil(airDist / 0.85)))
        : Math.max(1, Math.min(8, Math.ceil(airDist / 0.20)));
      const stepX = (this._airVelX * dt) / subSteps;
      const stepZ = (this._airVelZ * dt) / subSteps;
      for (let s = 0; s < subSteps; s++) {
        const beforeSX = this.position.x;
        const beforeSZ = this.position.z;
        const nx = beforeSX + stepX;
        if (this._canMoveHoriz(nx, beforeSZ, this.position.y)) this.position.x = nx;
        const nz = beforeSZ + stepZ;
        if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
        // 观察模式自主漫步安全护栏：若遇偶发动态停靠车辆/单车擦边，轻柔侧滑绕行，杜绝原地蹭碰卡顿
        if (usingGoal && this.moveGoal?.observeAuto && Math.hypot(this.position.x - beforeSX, this.position.z - beforeSZ) < Math.hypot(stepX, stepZ) * 0.25) {
          const latX = -mz;
          const latZ = mx;
          const stepMag = Math.max(0.08, Math.hypot(stepX, stepZ));
          const sideSign = this._obsSkirtSign || 1;
          for (const sgn of [sideSign, -sideSign]) {
            const tryX = beforeSX + latX * sgn * stepMag * 0.9;
            const tryZ = beforeSZ + latZ * sgn * stepMag * 0.9;
            if (this._canMoveHoriz(tryX, tryZ, this.position.y)) {
              this.position.x = tryX;
              this.position.z = tryZ;
              this._obsSkirtSign = sgn;
              break;
            }
          }
        }
      }
      this._curSpeed = Math.hypot(this._airVelX, this._airVelZ);
    } else {
      this._curSpeed = 0;
      this._airVelX = 0;
      this._airVelZ = 0;
    }

    // 地面/天桥/屋顶统一支承物理：允许停留在屋顶；但一旦离开屋顶边缘或处于高于二段跳最高高度（~2.28m）的悬空下落态，立即强制转入缓慢飞行状态，绝不出现自由落体或跳楼交互！
    let { supportY, groundY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
    const HIGH_DROP_AUTO_FLY_H = 3.20;
    const dropAboveSupport = this.position.y - supportY;
    const needRoofAutoFly = (this._onRoof || this._jumpStartedOnRoof) && dropAboveSupport > 2.35;
    const needHighFallAutoFly = !this._flipActive && dropAboveSupport > HIGH_DROP_AUTO_FLY_H && (this.velY <= 0 || this._jumpCount === 0);
    if (
      this.position.x < 1100 &&
      !this.vehicle &&
      !this.patrolLocked &&
      this.carryRole !== 'partner' &&
      (needRoofAutoFly || needHighFallAutoFly)
    ) {
      this.flyActive = true;
      this.velY = 0;
      this._airborne = true;
      this._onRoof = false;
      this._jumpStartedOnRoof = false;
      this._jumpCount = 0;
      this._flipActive = false;
      this._flipTime = 0;
      this._doubleJumpFxTimer = 0;
      this._airBoostTimer = 0;
      this._fallPeakY = this.position.y;
      if (typeof this.onAutoEnterFlight === 'function') {
        try { this.onAutoEnterFlight(); } catch {}
      }
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.userData.shadowGroundY = supportY;
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      const fLimbs = this.human.userData.limbs;
      applyActionPose(fLimbs, 'fly', this._flyTime, { isSilhouette: false });
      if (this.carryRole === 'leader') applyHandHoldOverlay(fLimbs, 'leader', true);
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        const fsLimbs = this.silhouette.userData.limbs;
        if (fsLimbs) {
          applyActionPose(fsLimbs, 'fly', this._flyTime, { isSilhouette: true });
          if (this.carryRole === 'leader') applyHandHoldOverlay(fsLimbs, 'leader', true);
        }
      }
      if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
      return;
    }
    // 只要仍处于腾空态（_airborne）就必须完整走完重力落体直至真正触地（position.y <= supportY），
    // 彻底根治二段跳末尾进入 supportY + 0.12m 死区时被提前截停 velY 并在离地 5~11cm 处慢漂卡顿的 bug！
    if (this._airborne || this.position.y > supportY + 0.12 || this.velY > 0.01) {
      if (!this._airborne) {
        this._airborne = true;
        this._airTime = 0;
        this._fallPeakY = Math.max(this._fallPeakY, this.position.y);
      }
      this._airTime += dt;
      if (this._flipActive) {
        this._flipTime += dt;
        if (this._flipTime >= this._flipDur) this._flipActive = false;
      }
      const grav = 26.0;
      this.velY = Math.max(-36, this.velY - grav * dt);
      this.position.y += this.velY * dt;
      if (this.position.y > this._fallPeakY) this._fallPeakY = this.position.y;
      if (this.position.y <= supportY) {
        const dropH = this._fallPeakY - supportY;
        this.position.y = supportY;
        this.velY = 0;
        this._airborne = false;
        this._airTime = 0;
        this._jumpCount = 0;
        this._flipActive = false;
        this._flipTime = 0;
        this._airBoostTimer = 0;
        this._fallPeakY = supportY;
        this._onRoof = isRoof;
        this._jumpStartedOnRoof = false;
        if (this._jumpBuffer > 0 && !this.isWishLocked()) {
          this._jumpBuffer = 0;
          this.jump();
        } else {
          if (dropH >= 0.45) {
            this._landSquash = Math.min(0.18, 0.10 + dropH * 0.012);
          }
          if (typeof this.onLand === 'function') {
            try {
              this.onLand({ x: this.position.x, y: supportY, z: this.position.z, dropH });
            } catch {}
          }
        }
      }
    } else {
      this.position.y += (supportY - this.position.y) * Math.min(1, dt * 24);
      this.velY = 0;
      this._airborne = false;
      this._airTime = 0;
      this._jumpCount = 0;
      this._flipActive = false;
      this._flipTime = 0;
      this._airBoostTimer = 0;
      this._onRoof = isRoof;
      this._jumpStartedOnRoof = false;
      this._fallPeakY = this.position.y;
    }
    if (this._landSquash > 0) this._landSquash = Math.max(0, this._landSquash - dt);
    this.jumpY = Math.max(0, this.position.y - supportY);

    // 记录安全干地坐标；若非下雪/未结冰时通过二段跳/飞行落入禁入水面，立即温和送回岸边；若落入静态碰撞盒或护栏内部，自动沿最小穿透轴推离或回退至安全干地
    if (!this._airborne && !this.flyActive && !this._onRoof && !this.vehicle && this.carryRole !== 'partner') {
      const standingOnIce = !!(this.isOnFrozenIce && this.isOnFrozenIce(this.position.x, this.position.z, this.position.y));
      if (!standingOnIce) {
        const inInteriorNow = this._inExtraBounds(this.position.x, this.position.z);
        const curGroundNow = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : this.position.y;
        const centerExtraBlocked = !!(this.isBlockedExtra && this.isBlockedExtra(this.position.x, this.position.z, 0.08, this.position.y));
        if (centerExtraBlocked && curGroundNow < -0.15 && !inInteriorNow) {
          if (typeof this.onLandedBlockedWater === 'function') {
            try { this.onLandedBlockedWater(this.position.x, this.position.z); } catch {}
          } else if (this._lastDryPos) {
            this.position.set(this._lastDryPos.x, this._lastDryPos.y, this._lastDryPos.z);
          }
          supportY = this.position.y;
        } else if (this._blocked(this.position.x, this.position.z, this.position.y, inInteriorNow ? 0.18 : 0.24)) {
          let rescued = this._tryUnstickFromCollider(this.position.y, false);
          if (!rescued && this._lastDryPos) {
            const ld = this._lastDryPos;
            const sameDomain = !inInteriorNow || this._inExtraBounds(ld.x, ld.z);
            if (sameDomain && Math.hypot(ld.x - this.position.x, ld.z - this.position.z) <= 32 && !this._blocked(ld.x, ld.z, ld.y, 0.28)) {
              this.position.set(ld.x, ld.y, ld.z);
              rescued = true;
            }
          }
          if (!rescued) {
            rescued = this._tryUnstickFromCollider(this.position.y, true);
          }
          if (!rescued && centerExtraBlocked && typeof this.onLandedBlockedWater === 'function') {
            try { this.onLandedBlockedWater(this.position.x, this.position.z); } catch {}
          }
          supportY = this.position.y;
        } else if (!this.skating && !this._blocked(this.position.x, this.position.z, this.position.y, 0.28)) {
          if (!this._lastDryPos) this._lastDryPos = { x: this.position.x, y: this.position.y, z: this.position.z };
          else {
            this._lastDryPos.x = this.position.x;
            this._lastDryPos.y = this.position.y;
            this._lastDryPos.z = this.position.z;
          }
        }
      }
    }

    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.human.userData.shadowGroundY = supportY;
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);

    const limbs = this.human.userData.limbs;
    const isAirPose = this._airborne && this.activeAction !== 'smoke' && this.activeAction !== 'faint';
    const landK = (!this._airborne && this._landSquash > 0) ? Math.sin(Math.min(1, this._landSquash / 0.16) * Math.PI * 0.5) : 0;
    const activeHandOverlay = (this.carryRole === 'leader') ? 'leader' : (this.handHoldSides || '');
    const canNoseCover = !!(
      this._noseCoverActive &&
      !this.vehicle &&
      !this.flyActive &&
      !this.qteLocked &&
      this.carryRole !== 'leader' &&
      this.carryRole !== 'partner' &&
      !activeHandOverlay &&
      !this._holdingNoSmokeSign &&
      !this.activeAction
    );
    let wishPoseOpts = null;
    if (this.activeAction === 'wish') {
      let targetPitch = null;
      let targetYaw = null;
      if (this._wishLanternTracker && typeof this._wishLanternTracker.getWorldPos === 'function' && this._wishLanternTracker.isActive?.()) {
        const lp = this._wishLanternTracker.getWorldPos();
        if (lp && Number.isFinite(lp.x) && Number.isFinite(lp.y) && Number.isFinite(lp.z)) {
          const dx = lp.x - this.position.x;
          const dz = lp.z - this.position.z;
          const cy = Math.cos(this.facingYaw);
          const sy = Math.sin(this.facingYaw);
          const locX = dx * cy - dz * sy;
          const locZ = dx * sy + dz * cy;
          const eyeY = this.position.y + 1.48;
          const dy = lp.y - eyeY;
          const horiz = Math.max(0.32, Math.hypot(locX, locZ));
          targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.82, 0.24);
          targetYaw = THREE.MathUtils.clamp(Math.atan2(locX, Math.max(0.18, locZ)), -0.56, 0.56);
        }
      }
      if (targetPitch !== null && targetYaw !== null) {
        const kGaze = 1 - Math.exp(-8.5 * dt);
        this._wishGazePitch += (targetPitch - this._wishGazePitch) * kGaze;
        this._wishGazeYaw += (targetYaw - this._wishGazeYaw) * kGaze;
        wishPoseOpts = { seatMode: this.actionSeatMode, isSilhouette: false, gazePitch: this._wishGazePitch, gazeYaw: this._wishGazeYaw };
      }
    }
    // 追踪转向角速度供步态压弯（turn banking）与次级发丝/裙摆弹簧物理使用
    const prevYaw = Number.isFinite(this._prevFacingYaw) ? this._prevFacingYaw : this.facingYaw;
    let dYaw = this.facingYaw - prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const rawYawVel = dt > 0.0005 ? THREE.MathUtils.clamp(dYaw / dt, -8, 8) : 0;
    const yawK = 1 - Math.exp(-10 * dt);
    this._smoothYawVel = (this._smoothYawVel || 0) + (rawYawVel - (this._smoothYawVel || 0)) * yawK;
    this._smoothTurnLean = THREE.MathUtils.clamp(-this._smoothYawVel * 0.055, -0.32, 0.32);
    this._prevFacingYaw = this.facingYaw;

    const exprCtrl = this.human?.userData?.exprCtrl || null;
    if (isAirPose) {
      if (this.activeAction && this.activeAction !== 'smoke' && this.activeAction !== 'faint') this.clearAction();
      setIceSkatesVisible(limbs, this.skating);
      this._applyAirborneLimbs(limbs);
      exprCtrl?.setGaze?.(0);
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.skating && !this.activeAction) {
      applyIceSkatePose(limbs, this._skatePhase, this._curSpeed, this._skateLean, this._skateStopping, this._skateCoasting, false);
      if (landK > 0) limbs.bodyRoot.position.y -= 0.06 * landK;
      exprCtrl?.setGaze?.(0);
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.isMoving) {
      setIceSkatesVisible(limbs, this.skating);
      if (this.activeAction && this.activeAction !== 'smoke' && this.activeAction !== 'faint') this.clearAction();
      applyStridePose(limbs, this.walkPhase, effSprint ? 0.90 : 0.68, effSprint, { turnLean: this._smoothTurnLean });
      if (landK > 0) limbs.bodyRoot.position.y -= 0.08 * landK;
      exprCtrl?.setGaze?.(this._smoothYawVel > 0.8 ? 1 : (this._smoothYawVel < -0.8 ? -1 : 0));
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.activeAction) {
      setIceSkatesVisible(limbs, this.skating);
      this.actionTime += dt;
      const meta = getCharacterActionMeta(this.activeAction);
      if (meta && !meta.loop && meta.duration > 0 && this.actionTime >= meta.duration) {
        this.clearAction();
        resetNeutralPose(limbs);
      } else {
        const actOpts = wishPoseOpts || { seatMode: this.actionSeatMode, isSilhouette: false };
        if (exprCtrl?.getFaceParams) actOpts.faceParams = exprCtrl.getFaceParams();
        applyActionPose(limbs, this.activeAction, this.actionTime, actOpts);
      }
      exprCtrl?.setGaze?.(0);
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
    } else if (landK > 0) {
      setIceSkatesVisible(limbs, this.skating);
      this._applyLandSquashLimbs(limbs, landK);
      exprCtrl?.setGaze?.(0);
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else {
      setIceSkatesVisible(limbs, this.skating);
      resetNeutralPose(limbs);
      // 有机呼吸待机：鞋底严齐 y=0.000m 零悬浮，呼吸落在上半身，眼神先于头部自然张望
      this._idleLifeTime = (this._idleLifeTime || 0) + dt;
      const idleRes = applyAliveIdlePose(limbs, this._idleLifeTime, { seed: 0 });
      exprCtrl?.setGaze?.(idleRes.gazeDir);
      if (activeHandOverlay) applyHandHoldOverlay(limbs, activeHandOverlay, false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    }
    const applySelfCallOverlay = (targetLimbs) => {
      if (!(this._callReactTimer > 0) || this.activeAction === 'call_react' || this.activeAction === 'smoke' || this.activeAction === 'faint' || this._holdingNoSmokeSign) return;
      applyCallReactOverlay(targetLimbs, this._callReactTimer, this._callReactDur || 0.95, {
        charged: !!this._callReactCharged,
        skipRightArm: activeHandOverlay === 'right' || activeHandOverlay === 'both' || activeHandOverlay === 'leader',
        skipLeftArm: activeHandOverlay === 'left' || activeHandOverlay === 'both' || activeHandOverlay === 'partner',
      });
    };
    const applySelfEmojiOverlay = (targetLimbs, isSil) => {
      if (!(this._emojiPoseTimer > 0) || !this._emojiPoseKind || this.activeAction || this.vehicle || this.qteLocked || this._callReactTimer > 0) {
        if (targetLimbs?._actionProps?._emojiPropsActive) applyEmojiPoseOverlay(targetLimbs, '', 0);
        return;
      }
      applyEmojiPoseOverlay(targetLimbs, this._emojiPoseKind, this._emojiPoseTimer, this._emojiPoseDur || 1.15, {
        isMoving: !!this.isMoving,
        isAirborne: !!isAirPose,
        isRiding: !!this.vehicle,
        skipRightArm: activeHandOverlay === 'right' || activeHandOverlay === 'both' || activeHandOverlay === 'leader',
        skipLeftArm: activeHandOverlay === 'left' || activeHandOverlay === 'both' || activeHandOverlay === 'partner',
        isSilhouette: !!isSil,
      });
    };
    applySelfCallOverlay(limbs);
    applySelfEmojiOverlay(limbs, false);
    if (this._snowHitTimer > 0) {
      applySnowHitOverlay(limbs, this._snowHitTimer, 2.6, false);
    } else if (limbs._snowHitFx?.group?.visible) {
      applySnowHitOverlay(limbs, 0, 2.6, false);
    }
    // 表情触发瞬时头部/胸腔微脉冲 + 跨状态丝滑过渡阻尼（仅在状态切换 0.14s 内平滑过渡，稳态跑/走直通保真杜绝相位滞后缩步）+ 次级弹簧物理
    const curPoseState = isAirPose ? 'air'
      : (this.skating && !this.activeAction) ? 'skate'
      : this.isMoving ? (effSprint ? 'run' : 'walk')
      : this.activeAction ? (`act:${this.activeAction}:${this.actionSeatMode || ''}`)
      : landK > 0 ? 'land'
      : 'idle';
    if (curPoseState !== this._lastPoseState) {
      this._lastPoseState = curPoseState;
      this._poseBlendTimer = 0.14;
    } else if (this._poseBlendTimer > 0) {
      this._poseBlendTimer = Math.max(0, this._poseBlendTimer - dt);
    }
    const isSteadyGait = (curPoseState === 'run' || curPoseState === 'walk') && !(this._poseBlendTimer > 0);
    const bypassSmooth = Boolean(
      isSteadyGait ||
      this._flipActive ||
      this._skateSpinTimer > 0 ||
      this.activeAction === 'sleep' ||
      this.activeAction === 'faint'
    );
    const smoothRate = this._poseBlendTimer > 0 ? 24.0 : 15.0;
    applyExprImpulseOverlay(limbs, exprCtrl, { lockUpper: !!this.vehicle });
    smoothRigPoseTransition(limbs, dt, { bypass: bypassSmooth, rate: smoothRate });
    updateRigSecondaryMotion(limbs, dt, {
      speed: this.isMoving ? (this._curSpeed || (effSprint ? 5.6 : 3.2)) : 0,
      yawVel: this._smoothYawVel || 0,
      velY: isAirPose ? (this.velY || 0) : 0,
    });
    if (this.silhouette) {
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      const sLimbs = this.silhouette.userData.limbs;
      if (sLimbs) {
        if (isAirPose) this._applyAirborneLimbs(sLimbs);
        else if (this.skating && !this.activeAction) applyIceSkatePose(sLimbs, this._skatePhase, this._curSpeed, this._skateLean, this._skateStopping, this._skateCoasting, true);
        else if (this.isMoving) applyStridePose(sLimbs, this.walkPhase, effSprint ? 0.90 : 0.68, effSprint, { turnLean: this._smoothTurnLean });
        else if (this.activeAction) applyActionPose(sLimbs, this.activeAction, this.actionTime, wishPoseOpts ? { ...wishPoseOpts, isSilhouette: true } : { seatMode: this.actionSeatMode, isSilhouette: true });
        else if (landK > 0) this._applyLandSquashLimbs(sLimbs, landK);
        else applyAliveIdlePose(sLimbs, this._idleLifeTime || 0, { seed: 0 });
        if (activeHandOverlay) applyHandHoldOverlay(sLimbs, activeHandOverlay, false);
        else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(sLimbs);
        else if (canNoseCover) applyNoseCoverOverlay(sLimbs, this._noseCoverT || 0);
        applySelfCallOverlay(sLimbs);
        applySelfEmojiOverlay(sLimbs, true);
        applyExprImpulseOverlay(sLimbs, exprCtrl, { lockUpper: !!this.vehicle });
        smoothRigPoseTransition(sLimbs, dt, { bypass: bypassSmooth, rate: smoothRate });
      }
    }
    if (this.silhouette && (this._fpHeadHidden || this._indoorSuppressSil)) {
      this.silhouette.visible = false;
    }
    updateAllCampus3DEmotes(camera, dt, this);
  }
}

// ========================
// 3. 真实足球比赛互动仿真器（大足球场 + 五人制小足球场共用）
// ========================
class SoccerMatchSim {
  constructor(group, ballMat, cfg) {
    this.cfg = cfg; // { cx, cz, halfL, halfW, axis:'z'|'x', groundY, ballR, withKeepers, teams }
    this.players = [];
    this.keepers = [];
    this.shotEventTimer = 0;

    // 真实纹理足球 + 接地投影（已配备贴地圆影，关闭高开销阴影贴图投射）
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(cfg.ballR, 1), ballMat);
    this.ball.castShadow = false;
    this.ballPos = new THREE.Vector3(cfg.cx, cfg.groundY + cfg.ballR, cfg.cz);
    this.ball.position.copy(this.ballPos);
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(cfg.ballR * 1.15, 10),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.32, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(cfg.cx, cfg.groundY + 0.03, cfg.cz);
    group.add(this.ball, this.ballShadow);

    // 生成两队外场球员（启用 ambientNpc 骨骼合批 + 共享皮肤图集，省下数千隐藏网格）
    for (const pCfg of cfg.players) {
      const mesh = createPixelHuman3D({
        shirtColor: pCfg.shirt,
        stripeColor: pCfg.stripe,
        pantsColor: pCfg.pants,
        hairStyle: pCfg.hair || 'short',
        shorts: true,
        shortSleeve: true,
        backpack: false,
        shoeColor: pCfg.team === 0 ? '#1e3a6e' : '#8a231c',
        ambientNpc: true,
      });
      const pos = new THREE.Vector3(pCfg.hx, cfg.groundY, pCfg.hz);
      mesh.position.copy(pos);
      group.add(mesh);
      this.players.push({
        mesh,
        team: pCfg.team,
        homeX: pCfg.hx,
        homeZ: pCfg.hz,
        pos,
        yaw: 0,
        phase: Math.random() * 6,
        kickTimer: 0,
      });
    }

    // 可选守门员（大足球场南北球门）
    if (cfg.keepers) {
      for (const kCfg of cfg.keepers) {
        const mesh = createPixelHuman3D({
          shirtColor: kCfg.shirt,
          stripeColor: '#1a1e24',
          pantsColor: '#1e222a',
          hairStyle: 'short',
          shorts: true,
          shortSleeve: true,
          backpack: false,
          ambientNpc: true,
        });
        const pos = new THREE.Vector3(kCfg.x, cfg.groundY, kCfg.z);
        mesh.position.copy(pos);
        group.add(mesh);
        this.keepers.push({ mesh, side: kCfg.side, baseX: kCfg.x, baseZ: kCfg.z, pos, diveTimer: 0, diveDir: 0 });
      }
    }

    // 球权状态机
    this.state = 'dribble'; // 'dribble' | 'pass' | 'keeper_hold'
    this.carrier = this.players[0];
    this.targetPlayer = null;
    this.targetKeeper = null;
    this.dribbleTimer = 0;
    this.dribbleDur = 1.6;
    this.flightT = 0;
    this.flightDur = 1.0;
    this.p0 = this.ballPos.clone();
    this.p1 = this.ballPos.clone();
    this.arcH = 1.2;
    this.holdTimer = 0;
  }

  _goalPos(team) {
    // team 0 攻正向（+Z 或 +X），team 1 攻负向
    const dir = team === 0 ? 1 : -1;
    if (this.cfg.axis === 'z') {
      return new THREE.Vector3(this.cfg.cx + (Math.random() - 0.5) * 4.2, this.cfg.groundY + 0.9, this.cfg.cz + dir * (this.cfg.halfL + 4.5));
    }
    return new THREE.Vector3(this.cfg.cx + dir * (this.cfg.halfL + 1.8), this.cfg.groundY + 0.8, this.cfg.cz + (Math.random() - 0.5) * 2.2);
  }

  _launchKick(carrier, targetPos, duration, arcH, targetPlayer = null, targetKeeper = null) {
    carrier.kickTimer = 0.42;
    this.state = 'pass';
    this.carrier = null;
    this.targetPlayer = targetPlayer;
    this.targetKeeper = targetKeeper;
    this.flightT = 0;
    this.flightDur = duration;
    this.p0.copy(this.ballPos);
    this.p1.copy(targetPos);
    this.arcH = arcH;
  }

  update(dt, elapsed) {
    if (this.shotEventTimer > 0) this.shotEventTimer -= dt;
    const { cx, cz, halfL, halfW, axis, groundY, ballR } = this.cfg;

    // 1) 更新球体状态机
    if (this.state === 'dribble' && this.carrier) {
      const c = this.carrier;
      const attackDir = c.team === 0 ? 1 : -1;
      // 朝对方球门方向带球推进（略带左右变向）
      const goalTarget = this._goalPos(c.team);
      const dx = goalTarget.x - c.pos.x;
      const dz = goalTarget.z - c.pos.z;
      const distGoal = Math.hypot(dx, dz) || 1;
      const weave = Math.sin(elapsed * 2.2 + c.phase) * 0.35;
      const dirX = dx / distGoal + (axis === 'z' ? weave : 0);
      const dirZ = dz / distGoal + (axis === 'x' ? weave : 0);
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const vx = (dirX / dLen) * (axis === 'z' ? 6.2 : 5.0);
      const vz = (dirZ / dLen) * (axis === 'z' ? 6.2 : 5.0);

      c.pos.x = THREE.MathUtils.clamp(c.pos.x + vx * dt, cx - (axis === 'z' ? halfW : halfL), cx + (axis === 'z' ? halfW : halfL));
      c.pos.z = THREE.MathUtils.clamp(c.pos.z + vz * dt, cz - (axis === 'z' ? halfL : halfW), cz + (axis === 'z' ? halfL : halfW));
      c.yaw = smoothYaw(c.yaw, Math.atan2(vx, vz), dt * 12);
      c.phase += dt * 11.5;

      // 足球紧贴带球人脚前 0.58m 滚动弹跳
      const tap = Math.abs(Math.sin(c.phase * 0.5)) * 0.16;
      const bx = c.pos.x + Math.sin(c.yaw) * (0.52 + tap);
      const bz = c.pos.z + Math.cos(c.yaw) * (0.52 + tap);
      this.ballPos.set(bx, groundY + ballR + Math.abs(Math.sin(c.phase)) * 0.06, bz);
      this.ball.rotation.x += dt * 9;
      this.ball.rotation.z -= dt * 5;

      this.dribbleTimer += dt;
      if (this.dribbleTimer >= this.dribbleDur) {
        this.dribbleTimer = 0;
        this.dribbleDur = 1.3 + Math.random() * 1.1;

        // 决定：射门（35% 且进入对方半场）还是传给队友/被抢断
        const inFrontHalf = axis === 'z' ? (c.pos.z - cz) * attackDir > 2 : (c.pos.x - cx) * attackDir > 1;
        if (inFrontHalf && Math.random() < 0.42) {
          // 射门
          this.shotEventTimer = 1.6;
          if (this.keepers.length > 0) {
            const gk = this.keepers.find((k) => k.side === attackDir) || this.keepers[0];
            const shotTarget = new THREE.Vector3(
              cx + (Math.random() - 0.5) * 5.2,
              groundY + 0.95,
              gk.baseZ - attackDir * 0.4
            );
            this._launchKick(c, shotTarget, 0.95, 1.85, null, gk);
          } else {
            // 五人制小足球：射向球门并弹给对方反击球员
            const opp = this.players.find((p) => p.team !== c.team);
            const gPt = this._goalPos(c.team);
            this._launchKick(c, new THREE.Vector3(gPt.x - attackDir * 1.2, groundY + ballR, gPt.z), 0.85, 1.35, opp, null);
          }
        } else {
          // 传给空位队友（偶发被对手拦截换权，让比赛来回拉锯）
          const mates = this.players.filter((p) => p !== c && p.team === c.team);
          const opps = this.players.filter((p) => p.team !== c.team);
          const pool = (Math.random() < 0.72 && mates.length) ? mates : opps;
          const recv = pool[Math.floor(Math.random() * pool.length)];
          const leadX = THREE.MathUtils.clamp(recv.pos.x + (Math.random() - 0.5) * 4, cx - (axis === 'z' ? halfW : halfL), cx + (axis === 'z' ? halfW : halfL));
          const leadZ = THREE.MathUtils.clamp(recv.pos.z + (Math.random() - 0.5) * 4, cz - (axis === 'z' ? halfL : halfW), cz + (axis === 'z' ? halfL : halfW));
          const dist = Math.hypot(leadX - this.ballPos.x, leadZ - this.ballPos.z);
          this._launchKick(c, new THREE.Vector3(leadX, groundY + ballR, leadZ), THREE.MathUtils.clamp(dist / 16, 0.55, 1.35), 0.7 + dist * 0.055, recv, null);
        }
      }
    } else if (this.state === 'pass') {
      this.flightT += dt / this.flightDur;
      const t = Math.min(1, this.flightT);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y = THREE.MathUtils.lerp(this.p0.y, this.p1.y, t) + Math.sin(t * Math.PI) * this.arcH;
      this.ball.rotation.x += dt * 12;
      this.ball.rotation.y += dt * 7;

      if (t >= 1) {
        if (this.targetKeeper) {
          // 门将扑住并短暂停顿后开球
          this.targetKeeper.diveTimer = 0.55;
          this.targetKeeper.diveDir = Math.sign(this.p1.x - this.targetKeeper.pos.x) || 1;
          this.state = 'keeper_hold';
          this.holdTimer = 0.7;
        } else if (this.targetPlayer) {
          this.carrier = this.targetPlayer;
          this.state = 'dribble';
          this.dribbleTimer = 0;
        }
      }
    } else if (this.state === 'keeper_hold' && this.targetKeeper) {
      const gk = this.targetKeeper;
      this.ballPos.set(gk.pos.x, groundY + 1.05, gk.pos.z - gk.side * 0.45);
      this.holdTimer -= dt;
      if (this.holdTimer <= 0) {
        // 门将开大脚传回给反击队友
        const teamOut = gk.side === 1 ? 1 : 0;
        const mates = this.players.filter((p) => p.team === teamOut);
        const recv = mates[Math.floor(Math.random() * mates.length)] || this.players[0];
        this._launchKick(gk, new THREE.Vector3(recv.homeX, groundY + ballR, recv.homeZ), 1.25, 3.2, recv, null);
        this.targetKeeper = null;
      }
    }

    this.ball.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, groundY + 0.03, this.ballPos.z);
    const bs = Math.max(0.45, 1 - (this.ballPos.y - groundY) * 0.14);
    this.ballShadow.scale.setScalar(bs);

    // 2) 更新所有外场球员跑位与动作（全员围绕足球互动）
    for (const p of this.players) {
      const limbs = p.mesh.userData.limbs;
      if (p.kickTimer > 0) p.kickTimer -= dt;

      if (p !== this.carrier) {
        let tx = p.homeX, tz = p.homeZ, spd = 4.2;
        if (this.state === 'pass' && p === this.targetPlayer) {
          // 接球手全力冲向落点接球
          tx = this.p1.x; tz = this.p1.z; spd = 7.4;
        } else if (this.carrier && p.team !== this.carrier.team) {
          // 最近的防守队员贴身逼抢持球人
          const dBall = Math.hypot(p.pos.x - this.ballPos.x, p.pos.z - this.ballPos.z);
          if (dBall < (axis === 'z' ? 24 : 15)) {
            tx = this.ballPos.x - Math.sin(this.carrier.yaw) * 1.4;
            tz = this.ballPos.z - Math.cos(this.carrier.yaw) * 1.4;
            spd = 5.6;
          } else {
            tx = p.homeX + (this.ballPos.x - cx) * 0.35;
            tz = p.homeZ + (this.ballPos.z - cz) * 0.35;
          }
        } else {
          // 无球队友拉边策应，面向足球
          tx = p.homeX + (this.ballPos.x - cx) * 0.3 + Math.sin(elapsed * 0.9 + p.phase) * 3.0;
          tz = p.homeZ + (this.ballPos.z - cz) * 0.35 + Math.cos(elapsed * 0.8 + p.phase) * 3.0;
        }

        const dx = tx - p.pos.x, dz = tz - p.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          const step = Math.min(dist, spd * dt);
          p.pos.x += (dx / dist) * step;
          p.pos.z += (dz / dist) * step;
          p.yaw = smoothYaw(p.yaw, Math.atan2(dx, dz), dt * 10);
          p.phase += dt * (spd > 5 ? 11.5 : 8.2);
          applyStridePose(limbs, p.phase, spd > 5 ? 0.78 : 0.56, spd > 5);
        } else {
          // 到位后转体紧盯足球
          p.yaw = smoothYaw(p.yaw, Math.atan2(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z), dt * 10);
          resetNeutralPose(limbs);
          limbs.upperBody.rotation.x = 0.08;
        }
      } else {
        applyStridePose(limbs, p.phase, 0.76, true);
      }

      // 踢球摆腿动作覆盖（极富视觉冲击力）
      if (p.kickTimer > 0) {
        const k = Math.sin((p.kickTimer / 0.42) * Math.PI);
        limbs.legR.rotation.x = -1.25 * k;
        limbs.shinR.rotation.x = 0.35 * k;
        limbs.armL.rotation.x = -0.7 * k;
        limbs.upperBody.rotation.x = -0.12 * k;
      }

      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y = p.yaw;
    }

    // 3) 更新守门员横向选位与扑救动作
    for (const gk of this.keepers) {
      const limbs = gk.mesh.userData.limbs;
      const desiredX = THREE.MathUtils.clamp(this.ballPos.x, cx - 3.0, cx + 3.0);
      const dx = desiredX - gk.pos.x;
      gk.pos.x += dx * Math.min(1, dt * 4.5);
      gk.mesh.position.copy(gk.pos);
      gk.mesh.rotation.y = gk.side === 1 ? Math.PI : 0; // 面向场内

      if (gk.diveTimer > 0) {
        gk.diveTimer -= dt;
        const d = Math.sin((gk.diveTimer / 0.55) * Math.PI);
        limbs.bodyRoot.rotation.z = gk.diveDir * 0.65 * d;
        limbs.armL.rotation.x = -2.4 * d;
        limbs.armR.rotation.x = -2.4 * d;
      } else {
        resetNeutralPose(limbs);
        // 门将微屈膝准备姿态
        limbs.legL.rotation.x = -0.22; limbs.shinL.rotation.x = 0.35;
        limbs.legR.rotation.x = -0.22; limbs.shinR.rotation.x = 0.35;
        limbs.armL.rotation.set(-0.6, 0, -0.45);
        limbs.armR.rotation.set(-0.6, 0, 0.45);
        limbs.upperBody.rotation.x = 0.16;
      }
    }
  }
}

// ========================
// 4. 真实篮球场半场互动（运球拍球 -> 传球 -> 跳投抛物线进筐刷网 -> 抢板回传）
// ========================
class BasketballCourtSim {
  constructor(group, bballMat, { cx, cz, hoopSign = -1, groundY = 0.15 }) {
    this.cx = cx; this.cz = cz; this.hoopSign = hoopSign; this.groundY = groundY;
    // 真实篮筐三维坐标（新对齐标准比例篮球场半场长 13.4m，篮筐距底线 1.37m -> 12.03m）
    this.hoopPos = new THREE.Vector3(cx, 3.08, cz + hoopSign * 12.03);
    this.ballR = 0.18;

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(this.ballR, 10, 8), bballMat);
    this.ball.castShadow = false;
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 10),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.3, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    group.add(this.ball, this.ballShadow);

    // 3 名球员：持球控卫、侧翼投手、内线防守/抢板手
    const cfgs = [
      { shirt: '#e66845', stripe: '#f7f5f0', pants: '#222630', hair: 'short' },
      { shirt: '#f2f2eb', stripe: '#2d68c4', pants: '#1e2d4d', hair: 'cap' },
      { shirt: '#2b3240', stripe: '#e8b838', pants: '#1c2028', hair: 'short' },
    ];
    const inward = -hoopSign; // 从篮筐指向中场方向
    this.pg = this._makePlayer(group, cfgs[0], cx - 1.2, cz + hoopSign * 4.2);
    this.shooter = this._makePlayer(group, cfgs[1], cx + 3.4, cz + hoopSign * 5.6);
    this.defender = this._makePlayer(group, cfgs[2], cx + 0.4, cz + hoopSign * 7.6);
    this.inward = inward;

    this.phase = 'dribble'; // 'dribble' | 'pass' | 'shoot' | 'swish' | 'rebound'
    this.timer = 0;
    this.ballPos = new THREE.Vector3(this.pg.pos.x, groundY + 0.8, this.pg.pos.z);
    this.p0 = new THREE.Vector3();
    this.p1 = new THREE.Vector3();
    this.shotX = cx + 3.2;
    this.shotZ = cz + hoopSign * 5.5;
  }

  _makePlayer(group, c, x, z) {
    const mesh = createPixelHuman3D({
      shirtColor: c.shirt, stripeColor: c.stripe, pantsColor: c.pants,
      hairStyle: c.hair, shorts: true, shortSleeve: true, backpack: false, ambientNpc: true,
    });
    const pos = new THREE.Vector3(x, this.groundY, z);
    mesh.position.copy(pos);
    group.add(mesh);
    return { mesh, pos, yaw: 0, walkPhase: 0, jumpY: 0 };
  }

  _moveTo(p, tx, tz, spd, dt, faceTarget = null) {
    const dx = tx - p.pos.x, dz = tz - p.pos.z;
    const dist = Math.hypot(dx, dz);
    const limbs = p.mesh.userData.limbs;
    if (dist > 0.25) {
      const step = Math.min(dist, spd * dt);
      p.pos.x += (dx / dist) * step;
      p.pos.z += (dz / dist) * step;
      p.yaw = smoothYaw(p.yaw, faceTarget ? Math.atan2(faceTarget.x - p.pos.x, faceTarget.z - p.pos.z) : Math.atan2(dx, dz), dt * 12);
      p.walkPhase += dt * 10.5;
      applyStridePose(limbs, p.walkPhase, 0.65, spd > 4.2);
    } else {
      if (faceTarget) p.yaw = smoothYaw(p.yaw, Math.atan2(faceTarget.x - p.pos.x, faceTarget.z - p.pos.z), dt * 12);
      resetNeutralPose(limbs);
    }
  }

  update(dt, elapsed) {
    const { cx, cz, hoopSign, hoopPos, groundY, ballR } = this;
    this.timer += dt;

    if (this.phase === 'dribble') {
      // 控卫弧顶运球突破，右手高频拍球，篮球真实在手与蓝地面之间上下弹跳
      const t = Math.min(1, this.timer / 2.2);
      const targetX = cx - 2.2 + Math.sin(t * Math.PI) * 1.4;
      const targetZ = cz + hoopSign * (4.2 + t * 1.8);
      this._moveTo(this.pg, targetX, targetZ, 3.8, dt, hoopPos);
      // 投手拉到空位翼侧准备接球
      this._moveTo(this.shooter, this.shotX, this.shotZ, 3.6, dt, this.pg.pos);
      // 防守人贴在控卫与篮筐之间滑步防守
      const defX = THREE.MathUtils.lerp(this.pg.pos.x, hoopPos.x, 0.42);
      const defZ = THREE.MathUtils.lerp(this.pg.pos.z, hoopPos.z, 0.42);
      this._moveTo(this.defender, defX, defZ, 3.5, dt, this.pg.pos);
      const dl = this.defender.mesh.userData.limbs;
      dl.armL.rotation.set(-0.5, 0, -0.68); dl.armR.rotation.set(-0.5, 0, 0.68);
      dl.upperBody.rotation.x = 0.2;

      // 真实运球拍球节拍（每秒 2.2 次触地回弹）
      const dribbleWave = Math.abs(Math.sin(elapsed * 7.0));
      const rx = this.pg.pos.x + Math.cos(this.pg.yaw) * 0.34 + Math.sin(this.pg.yaw) * 0.28;
      const rz = this.pg.pos.z - Math.sin(this.pg.yaw) * 0.34 + Math.cos(this.pg.yaw) * 0.28;
      this.ballPos.set(rx, groundY + ballR + dribbleWave * 0.78, rz);
      const pl = this.pg.mesh.userData.limbs;
      pl.armR.rotation.set(-0.75 + dribbleWave * 0.45, 0, -0.15);
      pl.forearmR.rotation.x = -0.6 - (1 - dribbleWave) * 0.4;

      if (this.timer >= 2.2) {
        this.phase = 'pass';
        this.timer = 0;
        this.p0.copy(this.ballPos);
        this.p1.set(this.shooter.pos.x, groundY + 1.2, this.shooter.pos.z);
      }
    } else if (this.phase === 'pass') {
      const t = Math.min(1, this.timer / 0.52);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y += Math.sin(t * Math.PI) * 0.45;
      // 控卫胸前传球双臂前推
      const pl = this.pg.mesh.userData.limbs;
      pl.armL.rotation.x = -1.45; pl.armR.rotation.x = -1.45;
      this.shooter.yaw = smoothYaw(this.shooter.yaw, Math.atan2(hoopPos.x - this.shooter.pos.x, hoopPos.z - this.shooter.pos.z), dt * 14);
      if (t >= 1) {
        this.phase = 'shoot';
        this.timer = 0;
        this.p0.set(this.shooter.pos.x, groundY + 2.05, this.shooter.pos.z);
        this.p1.copy(hoopPos);
      }
    } else if (this.phase === 'shoot') {
      // 投手起跳投篮 + 篮球划出高弧线直入橙色篮筐
      const jumpT = Math.min(1, this.timer / 0.6);
      this.shooter.jumpY = Math.sin(jumpT * Math.PI) * 0.58;
      this.shooter.yaw = smoothYaw(this.shooter.yaw, Math.atan2(hoopPos.x - this.shooter.pos.x, hoopPos.z - this.shooter.pos.z), dt * 16);
      const sl = this.shooter.mesh.userData.limbs;
      resetNeutralPose(sl);
      sl.armL.rotation.set(-2.55, 0, 0.15);
      sl.armR.rotation.set(-2.65, 0, -0.12);
      sl.forearmL.rotation.x = -0.3;
      sl.forearmR.rotation.x = -0.25;
      // 防守人冲上来封盖目送
      this._moveTo(this.defender, THREE.MathUtils.lerp(this.shooter.pos.x, hoopPos.x, 0.55), THREE.MathUtils.lerp(this.shooter.pos.z, hoopPos.z, 0.55), 4.2, dt, this.shooter.pos);

      if (this.timer < 0.22) {
        this.ballPos.set(this.shooter.pos.x, groundY + 1.55 + this.shooter.jumpY * 0.9, this.shooter.pos.z);
        this.p0.copy(this.ballPos);
      } else {
        const ft = Math.min(1, (this.timer - 0.22) / 0.88);
        this.ballPos.lerpVectors(this.p0, hoopPos, ft);
        this.ballPos.y = THREE.MathUtils.lerp(this.p0.y, hoopPos.y, ft) + Math.sin(ft * Math.PI) * 1.95;
        this.ball.rotation.x -= dt * 10;
        if (ft >= 1) {
          this.phase = 'swish';
          this.timer = 0;
        }
      }
    } else if (this.phase === 'swish') {
      // 刷网垂直落球 + 蓝地弹跳两下，抢板手直奔篮下接球
      this.shooter.jumpY = 0;
      const t = Math.min(1, this.timer / 1.1);
      const bounceY = t < 0.52
        ? THREE.MathUtils.lerp(hoopPos.y, groundY + ballR, Math.pow(t / 0.52, 1.8))
        : groundY + ballR + Math.abs(Math.sin(((t - 0.52) / 0.48) * Math.PI * 1.5)) * 0.85 * (1 - (t - 0.52));
      this.ballPos.set(hoopPos.x + t * 0.5, bounceY, hoopPos.z - hoopSign * t * 1.2);
      this._moveTo(this.defender, this.ballPos.x, this.ballPos.z, 5.2, dt, this.ballPos);
      this._moveTo(this.pg, cx - 1.2, cz + hoopSign * 4.2, 3.2, dt, hoopPos);

      if (t >= 1) {
        this.phase = 'rebound';
        this.timer = 0;
        this.p0.copy(this.ballPos);
        this.p1.set(this.pg.pos.x, groundY + 1.15, this.pg.pos.z);
      }
    } else if (this.phase === 'rebound') {
      // 抢板回传弧顶，开启下一轮进攻（并随机换另一侧翼位投篮）
      const t = Math.min(1, this.timer / 0.65);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y += Math.sin(t * Math.PI) * 0.65;
      if (t >= 1) {
        this.shotX = cx + (this.shotX > cx ? -3.3 : 3.3);
        this.shotZ = cz + hoopSign * (4.8 + Math.random() * 1.6);
        this.phase = 'dribble';
        this.timer = 0;
      }
    }

    for (const p of [this.pg, this.shooter, this.defender]) {
      p.mesh.position.set(p.pos.x, this.groundY + p.jumpY, p.pos.z);
      p.mesh.rotation.y = p.yaw;
    }
    this.ball.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, groundY + 0.03, this.ballPos.z);
    this.ballShadow.scale.setScalar(Math.max(0.4, 1 - (this.ballPos.y - groundY) * 0.12));
  }
}

// ========================
// 5. 排球场 2v2 真实三触球对打回合（一传垫球 -> 二传托球 -> 起跳扣杀/拦网，无落地弹跳）
// ========================
class VolleyballRallySim {
  constructor(group, ballMat, { cx, cz, groundY = 0.15, phaseOffset = 0, palette = null }) {
    this.cx = cx; this.cz = cz; this.groundY = groundY;
    const pal = palette || {
      north: { shirt: '#2b68c4', stripe: '#f4f6f8', pants: '#f0f3f7' },
      south: { shirt: '#d9483b', stripe: '#f7f4ee', pants: '#1e2430' },
    };

    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 10, 8),
      ballMat
    );
    this.ball.castShadow = true;
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 10),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.30, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    group.add(this.ball, this.ballShadow);

    const makePlayer = (zSide, slotIdx, opts) => {
      const homeX = cx + (slotIdx === 0 ? -2.25 : 2.25);
      const homeZ = cz + zSide * (slotIdx === 0 ? 5.1 : 4.8);
      const mesh = createPixelHuman3D({ ...opts, shorts: true, shortSleeve: true, backpack: false, shoeColor: '#f2f4f8', ambientNpc: true });
      const pos = new THREE.Vector3(homeX, groundY, homeZ);
      mesh.position.copy(pos);
      group.add(mesh);
      return {
        mesh, pos, zSide, slotIdx, homeX, homeZ,
        targetX: homeX, targetZ: homeZ,
        yaw: zSide < 0 ? 0 : Math.PI,
        phase: slotIdx * 1.7,
        jumpY: 0,
        action: null, // 'bump' | 'set' | 'spike' | 'block'
        actionTimer: 0,
        actionDur: 0.45,
        preJumped: false,
      };
    };

    this.teams = {
      [-1]: [
        makePlayer(-1, 0, { shirtColor: pal.north.shirt, stripeColor: pal.north.stripe, pantsColor: pal.north.pants, hairStyle: 'cap', capColor: pal.north.shirt }),
        makePlayer(-1, 1, { shirtColor: pal.north.shirt, stripeColor: pal.north.stripe, pantsColor: pal.north.pants, hairStyle: 'short' }),
      ],
      [1]: [
        makePlayer(1, 0, { shirtColor: pal.south.shirt, stripeColor: pal.south.stripe, pantsColor: pal.south.pants, hairStyle: 'long' }),
        makePlayer(1, 1, { shirtColor: pal.south.shirt, stripeColor: pal.south.stripe, pantsColor: pal.south.pants, hairStyle: 'short' }),
      ],
    };
    this.players = [...this.teams[-1], ...this.teams[1]];

    // 当前球路：由 shooter 发往 receiver，touch ∈ {0:接发一传, 1:二传托球, 2:三触过网}
    this.shooter = this.teams[-1][0];
    this.receiver = this.teams[1][1];
    this.receiverSide = 1;
    this.touch = 0;
    this.nextAction = 'bump';
    this.startPos = new THREE.Vector3(this.shooter.homeX, groundY + 2.30, cz - 2.2);
    this.endPos = new THREE.Vector3(this.receiver.homeX, groundY + 1.12, this.receiver.homeZ);
    this.arcH = 1.65;
    this.dur = 1.05;
    this.t = phaseOffset % 1;
    this.spinSpeed = 4.6;
  }

  _startAction(p, action, dur) {
    p.action = action;
    p.actionTimer = dur;
    p.actionDur = dur;
  }

  _advanceRally() {
    const { cx, cz, groundY } = this;
    const actor = this.receiver;
    const side = this.receiverSide;
    const curTouch = this.touch;
    const mate = this.teams[side][1 - actor.slotIdx];
    const oppSide = -side;
    const oppTeam = this.teams[oppSide];

    // 非预跳动作在触球瞬间触发（扣球已在触球前提前起跳）
    if (this.nextAction === 'bump') this._startAction(actor, 'bump', 0.42);
    else if (this.nextAction === 'set') this._startAction(actor, 'set', 0.44);
    else if (!actor.preJumped) this._startAction(actor, 'spike', 0.64);
    actor.preJumped = false;

    this.startPos.copy(this.endPos);
    this.shooter = actor;

    if (curTouch === 0) {
      // 一传垫球 -> 队友网前二传
      const setX = THREE.MathUtils.clamp(cx + (mate.slotIdx === 0 ? -1.4 : 1.4) + (Math.random() - 0.5) * 1.4, cx - 3.6, cx + 3.6);
      const setZ = cz + side * (2.25 + Math.random() * 0.7);
      this.receiver = mate;
      this.receiverSide = side;
      this.touch = 1;
      this.nextAction = 'set';
      this.endPos.set(setX, groundY + 1.92, setZ);
      this.arcH = 1.65 + Math.random() * 0.25;
      this.dur = 0.86 + Math.random() * 0.14;
      this.spinSpeed = 3.2;
    } else if (curTouch === 1) {
      // 二传高托 -> 原接球手前冲至网前跳起扣球
      const atkX = THREE.MathUtils.clamp(cx + (mate.slotIdx === 0 ? -1.8 : 1.8) + (Math.random() - 0.5) * 1.8, cx - 3.8, cx + 3.8);
      const atkZ = cz + side * (1.85 + Math.random() * 0.45);
      this.receiver = mate;
      this.receiverSide = side;
      this.touch = 2;
      this.nextAction = 'spike';
      this.endPos.set(atkX, groundY + 2.38, atkZ);
      this.arcH = 1.85 + Math.random() * 0.25;
      this.dur = 0.94 + Math.random() * 0.12;
      this.spinSpeed = 2.6;
    } else {
      // 三触扣杀 / 高弧线过网 -> 对方后场接球手（偶发轻吊防节奏单一）
      const def = oppTeam[Math.random() < 0.5 ? 0 : 1];
      const defX = THREE.MathUtils.clamp(def.homeX + (Math.random() - 0.5) * 2.2, cx - 3.8, cx + 3.8);
      const defZ = cz + oppSide * (4.3 + Math.random() * 2.1);
      const hardSpike = this.nextAction === 'spike' && Math.random() < 0.78;
      this.receiver = def;
      this.receiverSide = oppSide;
      this.touch = 0;
      this.nextAction = 'bump';
      this.endPos.set(defX, groundY + 1.12, defZ);
      this.arcH = hardSpike ? (1.42 + Math.random() * 0.22) : (2.15 + Math.random() * 0.30);
      this.dur = hardSpike ? (0.88 + Math.random() * 0.14) : (1.18 + Math.random() * 0.16);
      this.spinSpeed = hardSpike ? 8.2 : 4.2;
    }
  }

  update(dt, elapsed) {
    const { cx, cz, groundY } = this;
    const prevT = this.t;
    this.t += dt / this.dur;

    // 扣球前提前 0.34s 起跳迎球，对方近网球员同步前压双臂拦网
    if (this.nextAction === 'spike' && !this.receiver.preJumped) {
      const leadT = Math.max(0.25, 1 - 0.34 / this.dur);
      if (this.t >= leadT && prevT < leadT) {
        this._startAction(this.receiver, 'spike', 0.68);
        this.receiver.preJumped = true;
        const oppTeam = this.teams[-this.receiverSide];
        const blocker = Math.abs(oppTeam[0].pos.x - this.endPos.x) <= Math.abs(oppTeam[1].pos.x - this.endPos.x) ? oppTeam[0] : oppTeam[1];
        blocker.targetX = THREE.MathUtils.clamp(this.endPos.x, cx - 3.6, cx + 3.6);
        blocker.targetZ = cz + blocker.zSide * 1.15;
        this._startAction(blocker, 'block', 0.58);
      }
    }

    if (this.t >= 1) {
      this.t -= 1;
      this._advanceRally();
    }

    // 排球全程空中抛物线飞行（无落地弹跳）+ 自旋 + 动态投影
    const u = THREE.MathUtils.clamp(this.t, 0, 1);
    const bx = THREE.MathUtils.lerp(this.startPos.x, this.endPos.x, u);
    const bz = THREE.MathUtils.lerp(this.startPos.z, this.endPos.z, u);
    const by = THREE.MathUtils.lerp(this.startPos.y, this.endPos.y, u) + Math.sin(u * Math.PI) * this.arcH;
    this.ball.position.set(bx, by, bz);
    this.ball.rotation.x += dt * this.spinSpeed;
    this.ball.rotation.z += dt * (this.spinSpeed * 0.45);
    this.ballShadow.position.set(bx, groundY + 0.03, bz);
    this.ballShadow.scale.setScalar(Math.max(0.32, 1 - (by - groundY) * 0.14));

    // 为 4 名球员分配跑位目标（接球手追落点、二传/攻手前插、防守方待位）
    for (const p of this.players) {
      if (p === this.receiver) {
        p.targetX = this.endPos.x;
        p.targetZ = this.endPos.z;
      } else if (p.zSide === this.receiverSide && this.touch === 0) {
        // 本方一传在途，队友提前压向网前二传位
        p.targetX = cx + (p.slotIdx === 0 ? -1.4 : 1.4);
        p.targetZ = cz + p.zSide * 2.55;
      } else if (p.action === 'block' && p.actionTimer > 0) {
        // 保持拦网位
      } else if (p.zSide !== this.receiverSide && this.touch === 2) {
        // 对方即将扣球，靠近球 X 的防守员提前上步网前准备拦网，另一人守后场
        const oppTeam = this.teams[p.zSide];
        const isBlocker = Math.abs(p.homeX - this.endPos.x) <= Math.abs(oppTeam[1 - p.slotIdx].homeX - this.endPos.x);
        if (isBlocker) {
          p.targetX = THREE.MathUtils.clamp(this.endPos.x, cx - 3.6, cx + 3.6);
          p.targetZ = cz + p.zSide * 1.25;
        } else {
          p.targetX = cx - Math.sign(this.endPos.x - cx || 1) * 1.5;
          p.targetZ = cz + p.zSide * 5.4;
        }
      } else {
        p.targetX = p.homeX + Math.sin(elapsed * 1.35 + p.zSide * 2.1 + p.slotIdx) * 0.42;
        p.targetZ = p.homeZ + Math.cos(elapsed * 1.15 + p.slotIdx * 1.9) * 0.30;
      }
      // 严守球网与边线净空
      p.targetX = THREE.MathUtils.clamp(p.targetX, cx - 3.9, cx + 3.9);
      p.targetZ = p.zSide < 0
        ? THREE.MathUtils.clamp(p.targetZ, cz - 6.8, cz - 1.1)
        : THREE.MathUtils.clamp(p.targetZ, cz + 1.1, cz + 6.8);
    }

    // 更新移动、朝向与 4 种排球专属姿态
    for (const p of this.players) {
      if (p.actionTimer > 0) {
        p.actionTimer = Math.max(0, p.actionTimer - dt);
        if (p.actionTimer === 0) p.action = null;
      }
      const dx = p.targetX - p.pos.x;
      const dz = p.targetZ - p.pos.z;
      const dist = Math.hypot(dx, dz);
      const limbs = p.mesh.userData.limbs;
      const netYaw = p.zSide < 0 ? 0 : Math.PI;
      const ballYaw = Math.atan2(bx - p.pos.x, bz - p.pos.z);
      const isAirAction = (p.action === 'spike' || p.action === 'block') && p.actionTimer > 0;
      p.jumpY = 0;

      if (!isAirAction && dist > 0.16) {
        const spd = p === this.receiver ? 5.6 : 3.9;
        const step = Math.min(dist, spd * dt);
        p.pos.x += (dx / dist) * step;
        p.pos.z += (dz / dist) * step;
        p.phase += dt * (p === this.receiver ? 11.2 : 8.6);
        applyStridePose(limbs, p.phase, p === this.receiver ? 0.62 : 0.44, p === this.receiver);
        p.yaw = smoothYaw(p.yaw, Math.atan2(dx, dz), dt * 11);
      } else {
        // 排球低重心防御准备姿势（微蹲、双臂前伸、抬头盯球）
        resetNeutralPose(limbs);
        limbs.bodyRoot.position.y = -0.09;
        limbs.upperBody.rotation.x = 0.22;
        limbs.headGroup.rotation.x = -0.22;
        limbs.legL.rotation.x = -0.32; limbs.shinL.rotation.x = 0.52;
        limbs.legR.rotation.x = -0.32; limbs.shinR.rotation.x = 0.52;
        limbs.armL.rotation.set(-0.55, -0.18, 0.20); limbs.forearmL.rotation.x = -0.62;
        limbs.armR.rotation.set(-0.55, 0.18, -0.20); limbs.forearmR.rotation.x = -0.62;
        p.yaw = smoothYaw(p.yaw, (p === this.receiver || p.action === 'block') ? netYaw : ballYaw, dt * 10);
      }

      if (p.action && p.actionTimer > 0) {
        const au = 1 - p.actionTimer / p.actionDur; // 0 -> 1
        const pop = Math.sin(au * Math.PI);
        if (p.action === 'bump') {
          // 双手合掌直臂垫球：深蹲向上蹬伸
          limbs.bodyRoot.position.y = -0.19 + pop * 0.14;
          limbs.upperBody.rotation.set(0.42 - pop * 0.24, 0, 0);
          limbs.headGroup.rotation.x = -0.30;
          limbs.legL.rotation.x = -0.56 + pop * 0.34; limbs.shinL.rotation.x = 0.90 - pop * 0.52;
          limbs.legR.rotation.x = -0.56 + pop * 0.34; limbs.shinR.rotation.x = 0.90 - pop * 0.52;
          limbs.armL.rotation.set(-0.68 - pop * 0.62, -0.28, -0.16);
          limbs.armR.rotation.set(-0.68 - pop * 0.62, 0.28, 0.16);
          limbs.forearmL.rotation.set(-0.08, 0, 0);
          limbs.forearmR.rotation.set(-0.08, 0, 0);
        } else if (p.action === 'set') {
          // 双手头上托球二传：微跃仰头推举
          p.jumpY = pop * 0.16;
          limbs.bodyRoot.position.y = -0.09 + pop * 0.09;
          limbs.upperBody.rotation.set(-0.10 - pop * 0.08, 0, 0);
          limbs.headGroup.rotation.x = -0.52;
          limbs.legL.rotation.x = -0.28 + pop * 0.22; limbs.shinL.rotation.x = 0.46 - pop * 0.36;
          limbs.legR.rotation.x = -0.28 + pop * 0.22; limbs.shinR.rotation.x = 0.46 - pop * 0.36;
          limbs.armL.rotation.set(-2.32 - pop * 0.46, -0.22, 0.22);
          limbs.armR.rotation.set(-2.32 - pop * 0.46, 0.22, -0.22);
          limbs.forearmL.rotation.set(-0.58 + pop * 0.42, 0, 0);
          limbs.forearmR.rotation.set(-0.58 + pop * 0.42, 0, 0);
        } else if (p.action === 'spike') {
          // 网前起跳扣杀：展腹引臂 -> 高点鞭打挥臂
          p.jumpY = pop * 0.86;
          limbs.bodyRoot.position.y = 0;
          limbs.headGroup.rotation.x = -0.34;
          limbs.legL.rotation.x = -0.32 * pop; limbs.shinL.rotation.x = 0.92 * pop;
          limbs.legR.rotation.x = -0.32 * pop; limbs.shinR.rotation.x = 0.92 * pop;
          if (au < 0.5) {
            limbs.upperBody.rotation.set(-0.26, -0.34, 0);
            limbs.armR.rotation.set(-2.92, 0.14, -0.22);
            limbs.forearmR.rotation.set(-0.72, 0, 0);
            limbs.armL.rotation.set(-2.12, 0, 0.18);
            limbs.forearmL.rotation.set(-0.18, 0, 0);
          } else {
            const su = (au - 0.5) / 0.5;
            limbs.upperBody.rotation.set(-0.26 + su * 0.56, -0.34 + su * 0.64, 0);
            limbs.armR.rotation.set(-2.92 + su * 2.12, 0.14 - su * 0.34, -0.18);
            limbs.forearmR.rotation.set(-0.72 + su * 0.62, 0, 0);
            limbs.armL.rotation.set(-2.12 + su * 1.42, 0, 0.24);
            limbs.forearmL.rotation.set(-0.22, 0, 0);
          }
          p.yaw = smoothYaw(p.yaw, netYaw, dt * 16);
        } else if (p.action === 'block') {
          // 网前起跳双臂垂直拦网
          p.jumpY = pop * 0.72;
          limbs.bodyRoot.position.y = 0;
          limbs.upperBody.rotation.set(-0.06, 0, 0);
          limbs.headGroup.rotation.x = -0.30;
          limbs.legL.rotation.x = -0.14 * pop; limbs.shinL.rotation.x = 0.26 * pop;
          limbs.legR.rotation.x = -0.14 * pop; limbs.shinR.rotation.x = 0.26 * pop;
          limbs.armL.rotation.set(-2.92, -0.08, 0.08);
          limbs.armR.rotation.set(-2.92, 0.08, -0.08);
          limbs.forearmL.rotation.set(-0.06, 0, 0);
          limbs.forearmR.rotation.set(-0.06, 0, 0);
          p.yaw = smoothYaw(p.yaw, netYaw, dt * 16);
        }
      }

      p.mesh.position.set(p.pos.x, groundY + p.jumpY, p.pos.z);
      p.mesh.rotation.y = p.yaw;
    }
  }
}

// ========================
// 6. 操场全场景氛围同学总管理器
// ========================
export class CampusNPCs {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Playground_NPCs';

    const soccerBallMat = new THREE.MeshStandardMaterial({ map: createSoccerBallTexture(), roughness: 0.48 });
    const bballMat = new THREE.MeshStandardMaterial({ map: createBasketballTexture(), roughness: 0.65 });
    const vballTex = createVolleyballTexture();
    const vballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: vballTex || null, roughness: 0.52 });

    // ① 大足球场互动比赛（6 球员 + 2 守门员 + 实时传射足球）——独立分场容器按距休眠，远距零 DrawCall
    this.bigSoccerGrp = new THREE.Group();
    this.group.add(this.bigSoccerGrp);
    this.bigSoccer = new SoccerMatchSim(this.bigSoccerGrp, soccerBallMat, {
      cx: -62, cz: 0, halfL: 42, halfW: 25, axis: 'z', groundY: 0.08, ballR: 0.29,
      players: [
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'short', hx: -70, hz: -12 },
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'short', hx: -54, hz: 4 },
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'cap',   hx: -63, hz: 22 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'short', hx: -53, hz: -16 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'short', hx: -71, hz: 14 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'beanie',hx: -61, hz: -26 },
      ],
      keepers: [
        { side: -1, shirt: '#49b864', x: -62, z: -48.2 },
        { side:  1, shirt: '#e8c438', x: -62, z:  48.2 },
      ],
    });

    // ② 两片五人制小足球场互动比赛（按球场坐标独立分场裁剪）
    this.smallSoccerSlots = [
      { cx: 29.4, cz: -3.3, cfg: {
        cx: 29.4, cz: -3.3, halfL: 18.0, halfW: 11.5, axis: 'x', groundY: 0.15, ballR: 0.24,
        players: [
          { team: 0, shirt: '#e8b838', stripe: '#262b38', pants: '#232733', hair: 'short', hx: 22, hz: -6.5 },
          { team: 0, shirt: '#e8b838', stripe: '#262b38', pants: '#232733', hair: 'cap',   hx: 36, hz:  0.0 },
          { team: 1, shirt: '#399cb0', stripe: '#f4f6f8', pants: '#1f2936', hair: 'short', hx: 23, hz:  0.0 },
          { team: 1, shirt: '#399cb0', stripe: '#f4f6f8', pants: '#1f2936', hair: 'short', hx: 37, hz: -6.5 },
        ],
      } },
      { cx: 29.4, cz: 33.5, cfg: {
        cx: 29.4, cz: 33.5, halfL: 18.0, halfW: 11.5, axis: 'x', groundY: 0.15, ballR: 0.24,
        players: [
          { team: 0, shirt: '#e06b3d', stripe: '#f7f5f0', pants: '#23262d', hair: 'short', hx: 22, hz: 30.0 },
          { team: 0, shirt: '#e06b3d', stripe: '#f7f5f0', pants: '#23262d', hair: 'short', hx: 36, hz: 37.0 },
          { team: 1, shirt: '#499e5b', stripe: '#f7f5f0', pants: '#1e2c26', hair: 'cap',   hx: 23, hz: 37.0 },
          { team: 1, shirt: '#499e5b', stripe: '#f7f5f0', pants: '#1e2c26', hair: 'short', hx: 35, hz: 30.0 },
        ],
      } },
    ].map((slot) => {
      const grp = new THREE.Group();
      this.group.add(grp);
      return { cx: slot.cx, cz: slot.cz, grp, sim: new SoccerMatchSim(grp, soccerBallMat, slot.cfg) };
    });
    this.smallSoccers = this.smallSoccerSlots.map((s) => s.sim);

    // ③ 两片蓝灰篮球场真实运球投篮进筐
    this.bballSlots = [
      { cx: 75.8, cz: 41.3, cfg: { cx: 75.8, cz: 41.3, hoopSign: -1, groundY: 0.15 } },
      { cx: 61.2, cz: -22.5, cfg: { cx: 61.2, cz: -22.5, hoopSign: 1, groundY: 0.15 } },
    ].map((slot) => {
      const grp = new THREE.Group();
      this.group.add(grp);
      return { cx: slot.cx, cz: slot.cz, grp, sim: new BasketballCourtSim(grp, bballMat, slot.cfg) };
    });
    this.bballGames = this.bballSlots.map((s) => s.sim);

    // ④ 两片排球场 2v2 真实三触球对打（球场本体保持不变，由原网球对拉改为排球垫/托/扣/拦）
    this.volleyballSlots = [
      { cx: 23.5, cz: -38.6, cfg: {
        cx: 23.5, cz: -38.6, groundY: 0.15, phaseOffset: 0.15,
        palette: {
          north: { shirt: '#2b68c4', stripe: '#f4f6f8', pants: '#f0f3f7' },
          south: { shirt: '#d9483b', stripe: '#f7f4ee', pants: '#1e2430' },
        },
      } },
      { cx: 35.3, cz: -72.8, cfg: {
        cx: 35.3, cz: -72.8, groundY: 0.15, phaseOffset: 0.62,
        palette: {
          north: { shirt: '#248f7a', stripe: '#f4f6f8', pants: '#1f2936' },
          south: { shirt: '#e09c24', stripe: '#f7f5f0', pants: '#232733' },
        },
      } },
    ].map((slot) => {
      const grp = new THREE.Group();
      this.group.add(grp);
      return { cx: slot.cx, cz: slot.cz, grp, sim: new VolleyballRallySim(grp, vballMat, slot.cfg) };
    });
    this.volleyballGames = this.volleyballSlots.map((s) => s.sim);

    // ⑤ 航空蓝跑道 4 名慢跑同学（真实 3.8~4.6 m/s 慢跑配速 + 步频步幅物理同步不打滑）
    this.runnersGrp = new THREE.Group();
    this.group.add(this.runnersGrp);
    this.runners = [];
    const runnerCfgs = [
      { shirtColor: '#f3f3ee', stripeColor: null,      pantsColor: '#1e2026', hairStyle: 'short', t: 0.05, laneR: 38.2, speed: 0.0098 },
      { shirtColor: '#e89c31', stripeColor: '#f6f5f0', pantsColor: '#2c303a', hairStyle: 'long',  t: 0.28, laneR: 40.6, speed: 0.0108 },
      { shirtColor: '#4da86c', stripeColor: '#f6f5f0', pantsColor: '#2a3444', hairStyle: 'cap',   t: 0.56, laneR: 43.0, speed: 0.0092 },
      { shirtColor: '#8d5bb8', stripeColor: null,      pantsColor: '#252932', hairStyle: 'beanie',t: 0.80, laneR: 39.4, speed: 0.0102 },
    ];
    for (const rc of runnerCfgs) {
      const mesh = createPixelHuman3D({ ...rc, shorts: true, shortSleeve: true, backpack: false, shoeColor: '#f2f2ee', ambientNpc: true });
      this.runnersGrp.add(mesh);
      this.runners.push({ mesh, ...rc, phase: rc.t * 30 });
    }

    // ⑥ 西看台 6 名屈膝观战同学（大腿水平+小腿垂落踩台阶，转头追球，射门时举手欢呼）
    this.spectatorsGrp = new THREE.Group();
    this.group.add(this.spectatorsGrp);
    this.spectators = [];
    const sitSpots = [
      { x: -122.5, y: 4.55, z: 30.0, hdCharId: 8,  customShirtColor: '#2b3e58', customPantsColor: '#242c38' },
      { x: -122.5, y: 4.55, z: 31.1, hdCharId: 10, customShirtColor: '#ede6d8', customPantsColor: '#5c8ab8' },
      { x: -124.0, y: 5.12, z: -28.0, hdCharId: 3, customShirtColor: '#6e442c', customPantsColor: '#3b2a20' },
      { x: -124.0, y: 5.12, z: -26.8, hdCharId: 7, customShirtColor: '#3a78c4', customPantsColor: '#2e4060' },
      { x: -121.0, y: 3.98, z: 4.2,  hdCharId: 2,  customShirtColor: '#5a6b42', customPantsColor: '#9c8c68' },
      { x: -121.0, y: 3.98, z: 5.4,  hdCharId: 11, customShirtColor: '#b496d4', customPantsColor: '#383a44' },
    ];
    for (const s of sitSpots) {
      const outfit = buildCampusOutfit(s.hdCharId, {
        customShirtColor: s.customShirtColor,
        customPantsColor: s.customPantsColor,
      });
      const mesh = createPixelHuman3D({ ...outfit, backpack: false, ambientNpc: true });
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.y = Math.PI / 2;
      const limbs = mesh.userData.limbs;
      // 自然屈膝观战坐姿：大臂垂落、双手轻搭腿面
      limbs.legL.rotation.x = -1.38; limbs.shinL.rotation.x = 1.36;
      limbs.legR.rotation.x = -1.35; limbs.shinR.rotation.x = 1.26;
      limbs.armL.rotation.set(-0.08, 0.12, -0.10); limbs.forearmL.rotation.set(-0.54, 0, 0.20);
      limbs.armR.rotation.set(-0.04, -0.10, 0.12); limbs.forearmR.rotation.set(-0.42, 0, -0.14);
      this.spectatorsGrp.add(mesh);
      this.spectators.push({ mesh, z: s.z, seed: s.z * 0.37 });
    }

    scene.add(this.group);
  }

  update(dt, elapsed, focusPos = null, viewSpan = 60) {
    // 远离操场或远景鸟瞰模式（viewSpan > 140m）时按球场分区分级休眠隐藏，近场 100% 完整互动、远景立省 250~394 DrawCall！
    let active = viewSpan <= 140;
    if (active && focusPos) {
      const dx = focusPos.x - (-18);
      const dz = focusPos.z - (-8);
      if (dx * dx + dz * dz > 138 * 138) active = false;
    }
    if (this.group.visible !== active) this.group.visible = active;
    if (!active) return;

    const inRange = (cx, cz, rad) => {
      if (!focusPos) return true;
      const dx = focusPos.x - cx, dz = focusPos.z - cz;
      return dx * dx + dz * dz <= rad * rad;
    };

    const bigVis = inRange(-62, 0, 118);
    if (this.bigSoccerGrp.visible !== bigVis) this.bigSoccerGrp.visible = bigVis;
    if (this.runnersGrp.visible !== bigVis) this.runnersGrp.visible = bigVis;
    const specVis = inRange(-118, 0, 115);
    if (this.spectatorsGrp.visible !== specVis) this.spectatorsGrp.visible = specVis;

    if (bigVis) this.bigSoccer.update(dt, elapsed);
    for (const s of this.smallSoccerSlots) {
      const v = inRange(s.cx, s.cz, 92);
      if (s.grp.visible !== v) s.grp.visible = v;
      if (v) s.sim.update(dt, elapsed);
    }
    for (const b of this.bballSlots) {
      const v = inRange(b.cx, b.cz, 88);
      if (b.grp.visible !== v) b.grp.visible = v;
      if (v) b.sim.update(dt, elapsed);
    }
    for (const vSlot of this.volleyballSlots) {
      const vis = inRange(vSlot.cx, vSlot.cz, 82);
      if (vSlot.grp.visible !== vis) vSlot.grp.visible = vis;
      if (vis) vSlot.sim.update(dt, elapsed);
    }

    // 更新航空蓝跑道慢跑者
    if (bigVis) for (const r of this.runners) {
      r.t = (r.t + dt * r.speed) % 1;
      const S = 84.4, R = r.laneR, C = Math.PI * R;
      const total = 2 * S + 2 * C;
      const d = r.t * total;
      let x = 0, z = 0, yaw = 0;
      if (d < S) {
        x = -62 + R; z = 42.2 - d; yaw = Math.PI;
      } else if (d < S + C) {
        const u = ((d - S) / C) * Math.PI;
        x = -62 + Math.cos(u) * R; z = -42.2 - Math.sin(u) * R;
        yaw = Math.atan2(-Math.sin(u), -Math.cos(u));
      } else if (d < 2 * S + C) {
        x = -62 - R; z = -42.2 + (d - S - C); yaw = 0;
      } else {
        const u = ((d - 2 * S - C) / C) * Math.PI;
        x = -62 - Math.cos(u) * R; z = 42.2 + Math.sin(u) * R;
        yaw = Math.atan2(Math.sin(u), Math.cos(u));
      }
      r.mesh.position.set(x, 0.08, z);
      r.mesh.rotation.y = yaw;
      const runSpd = r.speed * total;
      const runStepLen = 2 * 0.600 * Math.sin(0.76 * 1.12) * 1.12;
      r.phase += dt * ((Math.PI * runSpd) / runStepLen);
      applyStridePose(r.mesh.userData.limbs, r.phase, 0.76, true);
    }

    // 看台观众转头追踪大场足球，并在射门时欢呼挥臂
    const ballZ = this.bigSoccer.ballPos.z;
    const cheering = this.bigSoccer.shotEventTimer > 0;
    if (specVis) for (const sp of this.spectators) {
      const limbs = sp.mesh.userData.limbs;
      const lookAngle = THREE.MathUtils.clamp((sp.z - ballZ) * 0.015, -0.55, 0.55);
      limbs.headGroup.rotation.y = THREE.MathUtils.lerp(limbs.headGroup.rotation.y, lookAngle, dt * 4);
      if (cheering) {
        const wave = Math.sin(elapsed * 14 + sp.seed) * 0.3;
        limbs.armL.rotation.set(-2.5 + wave, 0, -0.25);
        limbs.armR.rotation.set(-2.5 - wave, 0, 0.25);
        limbs.forearmL.rotation.x = -0.2;
        limbs.forearmR.rotation.x = -0.2;
      } else {
        limbs.armL.rotation.set(-0.08, 0.12, -0.10); limbs.forearmL.rotation.set(-0.54, 0, 0.20);
        limbs.armR.rotation.set(-0.04, -0.10, 0.12); limbs.forearmR.rotation.set(-0.42, 0, -0.14);
      }
    }
  }
}

const MOVE_DIR_BY_CODE = Object.freeze({
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
});

const MOVE_CODE_BY_KEY_FALLBACK = Object.freeze({
  w: 'KeyW', W: 'KeyW',
  s: 'KeyS', S: 'KeyS',
  a: 'KeyA', A: 'KeyA',
  d: 'KeyD', D: 'KeyD',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
});

export function resolveShiftKeyCode(e) {
  if (!e) return null;
  const code = resolveEventKeyCode(e);
  if (code && matchesBind(code, 'sprint')) return code;
  const sp = getBind('sprint');
  if ((sp === 'ShiftLeft' || sp === 'ShiftRight') && (e.key === 'Shift' || e.keyCode === 16)) {
    return e.location === 2 ? 'ShiftRight' : 'ShiftLeft';
  }
  return null;
}

export function resolveMoveDirCode(e) {
  if (!e) return null;
  const code = resolveEventKeyCode(e);
  if (code && getMoveDirByCode(code)) return code;
  return null;
}

/**
 * 统一键盘疾跑状态机（供主校园与虚拟社区共用，全面支持自定义移动键与加速键）：
 * 1. 默认左右 Shift（ShiftLeft / ShiftRight）或任意自定义加速键均可靠触发加速，兼容中文输入法/空 e.code/跨弹窗按住及 Windows 双 Shift 丢 keyup 修复；
 * 2. 快速双击任意当前绑定的方向键（默认 WASD 或未改绑的 ↑↓←→，默认 350ms 窗口）进入疾跑，期间斜走或连续换向保持奔跑，松开全部方向键自动退出。
 */
export function createSprintInputTracker(keys, { doubleTapMs = 350 } = {}) {
  let shiftModHeld = false;
  let sawShiftModifier = false;
  let doubleTapActive = false;
  let lastTapDir = null;
  let lastTapDownMs = 0;
  let lastTapReleased = false;

  function isSprintBoundToShift() {
    const sp = getBind('sprint');
    return sp === 'ShiftLeft' || sp === 'ShiftRight';
  }

  function isDirHeld(dir) {
    if (dir === 'up') return isActionKeyActive(keys, 'moveForward');
    if (dir === 'down') return isActionKeyActive(keys, 'moveBack');
    if (dir === 'left') return isActionKeyActive(keys, 'moveLeft');
    if (dir === 'right') return isActionKeyActive(keys, 'moveRight');
    return false;
  }

  function hasAnyDirKey() {
    return isDirHeld('up') || isDirHeld('down') || isDirHeld('left') || isDirHeld('right');
  }

  function onKeyDown(e, opts = {}) {
    if (!e) return null;
    const shiftBound = isSprintBoundToShift();
    const sprintCode = resolveShiftKeyCode(e);
    if (sprintCode) {
      keys.add(sprintCode);
      if (shiftBound && e.shiftKey) sawShiftModifier = true;
      shiftModHeld = false;
      return sprintCode;
    }

    if (shiftBound) {
      if (e.shiftKey) {
        sawShiftModifier = true;
        if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) {
          shiftModHeld = true;
        }
      } else {
        shiftModHeld = false;
        if (sawShiftModifier) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        }
      }
    } else {
      shiftModHeld = false;
      sawShiftModifier = false;
    }

    const dirCode = resolveMoveDirCode(e);
    if (!dirCode) return null;

    const alreadyDown = keys.has(dirCode);
    keys.add(dirCode);
    if (!e.repeat && !alreadyDown && !doubleTapActive) {
      const dir = getMoveDirByCode(dirCode);
      const now = Number.isFinite(opts.now) ? opts.now : performance.now();
      const allowed = !opts.allowDoubleTapDir || opts.allowDoubleTapDir(dir, dirCode);
      if (allowed) {
        if (lastTapDir === dir && lastTapReleased && (now - lastTapDownMs) <= doubleTapMs) {
          doubleTapActive = true;
          lastTapDir = null;
          lastTapDownMs = 0;
          lastTapReleased = false;
        } else {
          lastTapDir = dir;
          lastTapDownMs = now;
          lastTapReleased = false;
        }
      } else {
        lastTapDir = null;
        lastTapDownMs = 0;
        lastTapReleased = false;
      }
    }
    return dirCode;
  }

  function onKeyUp(e) {
    if (!e) return null;
    const shiftBound = isSprintBoundToShift();
    const sprintCode = resolveShiftKeyCode(e);
    if (sprintCode) {
      keys.delete(sprintCode);
      if (shiftBound) {
        if (!e.code || (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight')) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        } else if (sawShiftModifier && e.shiftKey === false) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        }
      }
      shiftModHeld = false;
      return sprintCode;
    }

    if (shiftBound && e.shiftKey === false) {
      shiftModHeld = false;
      if (sawShiftModifier) {
        keys.delete('ShiftLeft');
        keys.delete('ShiftRight');
      }
    }

    const dirCode = resolveMoveDirCode(e);
    if (dirCode) {
      keys.delete(dirCode);
      const dir = getMoveDirByCode(dirCode);
      if (lastTapDir === dir && !isDirHeld(dir)) {
        lastTapReleased = true;
      }
      if (doubleTapActive && !hasAnyDirKey()) {
        doubleTapActive = false;
      }
      return dirCode;
    }

    if (e.code) keys.delete(e.code);
    return null;
  }

  function isShiftHeld() {
    return isActionKeyActive(keys, 'sprint') || (isSprintBoundToShift() && shiftModHeld);
  }

  function isDoubleTapActive(requireForwardOnly = false) {
    if (!doubleTapActive) return false;
    const stillHeld = requireForwardOnly ? isDirHeld('up') : hasAnyDirKey();
    if (!stillHeld) {
      doubleTapActive = false;
      return false;
    }
    return true;
  }

  function isSprinting(requireForwardOnly = false) {
    return isShiftHeld() || isDoubleTapActive(requireForwardOnly);
  }

  function reset() {
    shiftModHeld = false;
    doubleTapActive = false;
    lastTapDir = null;
    lastTapDownMs = 0;
    lastTapReleased = false;
  }

  return {
    onKeyDown,
    onKeyUp,
    isShiftHeld,
    isDoubleTapActive,
    isSprinting,
    reset,
  };
}
