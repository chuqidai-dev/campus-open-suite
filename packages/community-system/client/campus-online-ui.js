import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  createPixelHuman3D,
  applyPixelHumanOutfit,
  applyStridePose,
  applyAirbornePose,
  applyLandSquashPose,
  updateBounceFootFx,
  applyActionPose,
  applyRidePose,
  applyPillionPose,
  applyHandHoldOverlay,
  applyHoldNoSmokeSignOverlay,
  applyNoseCoverOverlay,
  applyCallReactOverlay,
  applySnowHitOverlay,
  setIceSkatesVisible,
  updateSmokeSmellWisps,
  setPixelHumanRedCard,
  setPixelHumanNoSmokeSign,
  resetNeutralPose,
  smoothYaw,
  CHARACTER_ACTIONS,
  getCharacterActionMeta,
  getActionHeadOffset,
  OUTFIT_DEFAULTS,
  CAMPUS_13_OUTFITS,
  CAMPUS_COLOR_PALETTE,
  getCampusOutfitById,
  getCampusOutfitDefaultColors,
  buildCampusOutfit,
} from '../../avatar-studio/src/character.js';
import { createRideableVehicleMesh } from '../../world-kits/src/campus-bikes.js';
import { createDrivableCarMesh, CAR_CODE_TO_KIND, getCarKindMeta } from '../../world-kits/src/campus-cars.js';
import { isBenchSeatAction, getBenchSeatById } from '../../world-kits/src/campus-benches.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';
// 虚拟社区改为点击时按需动态 import('./community-ui.js')，避免首屏打包/解析 800KB 社区代码
import { getLang, setLang, tr, onLangChange, LANG_META, normalizeLang } from './i18n.js';
import { initCampusAnalytics, trackFeature, getVisitorId, getDeviceType } from '../../art-engine/src/campus-analytics.js';
import { initCampusXiaoxiaoUI } from './campus-xiaoxiao-ui.js';
import { createXhsMeetController } from './campus-xhs-meet-ui.js';
import { setAliyunCaptchaConfig, runWithAliyunCaptcha } from './campus-captcha.js';
import { renderCampusWardrobeModal } from '../../avatar-studio/src/campus-wardrobe-ui.js';
import {
  wardrobeFromLegacyOutfit,
  resolveCharacterCfgFromWardrobe,
  writeWardrobeV3ToCanvas,
  readWardrobeV3FromCanvas,
  encodeCompactWardrobeCode,
  decodeCompactWardrobeCode,
} from '../../avatar-studio/src/wardrobe-catalog.js';
import {
  STUDY_TAG_GROUPS,
  STUDY_TAG_MAX,
  getStudyTagMeta,
  normalizeStudyTags,
} from './study-catalog.js';
import {
  createCampusPatrolClient,
  formatPatrolTime,
  GOLD_NAME_POINTS,
  GUARDIAN_POINTS,
  POUND_GRANT_COUNT,
  SMOKE_SMELL_RADIUS_M,
} from '../../minigames-system/patrol-qte/campus-patrol.js';
import {
  createCampusEmoteFxSystem,
  playEmoteSfx,
  setCallChargeAudio,
  playCallChargeReadyPing,
} from '../../avatar-studio/src/campus-emote-fx.js';
import {
  DEFAULT_KEYBINDS,
  KEYBIND_SCHEMA,
  MOUSE_ORBIT_OPTIONS,
  isValidKeyCode,
  getKeybinds,
  getBind,
  isDefaultKeybinds,
  setBind,
  resetKeybinds,
  applyKeybindsObject,
  onKeybindsChange,
  isDirectionKeyCode,
  formatKeyCode,
  getMoveKeysCompactLabel,
  resolveEventKeyCode,
  isMobileTouchUI,
} from '../../art-engine/src/campus-keybinds.js';
import {
  initTouchLayoutSystem,
  hasCustomTouchLayout,
  onTouchLayoutChange,
  openTouchLayoutEditor,
  isTouchLayoutEditorOpen,
} from '../../art-engine/src/campus-touch-layout.js';
import {
  UNIA_GLYPHS,
  UNIA_FAMILIES,
  PIXEL_ID_MIN_LEN,
  PIXEL_ID_MAX_LEN,
  PIXEL_ID_DEFAULT_LEN,
  generateRandomGlyphIds,
  generateRandomPixelId,
  isValidPixelId,
  resolvePixelIdGlyphIds,
  resolvePixelIdText,
  encodeGlyphKey,
  renderSingleGlyphSvg,
  createPixelCodeSlotEl,
  createIdentityEl,
  formatClubNo,
  formatClubLabel,
  copyTextToClipboard,
} from '../../avatar-studio/src/pixel-identity.js';

/**
 * CampusSuite · 原版游戏 UI、账号学生卡、3D 换装槽、实时天气时钟、底部聊天举牌与 3D 多人联机模块
 * 100% 对接现有后端 tools/api.js 与 tools/online.js（无需修改任何后端或旧主工程代码）：
 * - 坐标映射：1 联机格 = 1.5m 真实世界（gx = round((wx + 450) / 1.5), gy = round((wz + 660) / 1.5)），视野半径 40 格 = 60m；
 * - 3D 换装云端同步：将 3D 角色配置编码为标准 64×128 PNG（含左上隐形魔数色带）存入 /api/skin，学生卡与联机好友实时同步
*/

const TILE_M = 1.5;
const OX = 450;
const OZ = 660;
const CW = 16;
const CH = 32;
const HAIR_STYLES = ['short', 'long', 'cap', 'beanie', 'spiky', 'pompadour', 'crew', 'pigtails', 'ponytail', 'bun', 'bob_band', 'bob_clip', 'bucket'];

const DEFAULT_OUTFIT = { ...OUTFIT_DEFAULTS };

// 13 套大地图 3D 方块小人预设着装 —— 与 2D 热血高清小人 (campus_13chars_24poses_2x.png 0..12) 严格 1:1 一一对应
const OUTFIT_PRESETS = CAMPUS_13_OUTFITS;

// 学生卡 3D 实拍证件照底色预设
const AVATAR_PRESETS = [
  { id: 'idbg_blue',   name: '经典证件蓝', bgTop: '#c8def6', bgBot: '#9ebfe6' },
  { id: 'idbg_buaa',   name: '北航晴空蓝', bgTop: '#7db7e8', bgBot: '#4c8fcc' },
  { id: 'idbg_white',  name: '纯净白底',   bgTop: '#f8fafc', bgBot: '#e8edf4' },
  { id: 'idbg_red',    name: '复古证件红', bgTop: '#dd6161', bgBot: '#bd4145' },
  { id: 'idbg_gray',   name: '求是浅灰',   bgTop: '#dfe4ea', bgBot: '#c4ccd6' },
  { id: 'idbg_cream',  name: '银杏暖米',   bgTop: '#f6ebd6', bgBot: '#e5d1ab' },
  { id: 'idbg_sakura', name: '海棠樱花粉', bgTop: '#f8dfe8', bgBot: '#eabfd0' },
  { id: 'idbg_mint',   name: '绿园薄荷',   bgTop: '#d5f0e7', bgBot: '#aedccb' },
];

const VTXT = { none: '未认证', pending: '审核中', student: '在校生', alumni: '校友' };
const VEN2 = { none: 'UNVERIFIED', pending: 'PENDING', student: 'STUDENT', alumni: 'ALUMNI' };
const VCN  = { none: '访客', pending: '学生', student: '学生', alumni: '校友' };
const VEN  = { none: 'VISITOR', pending: 'STUDENT', student: 'STUDENT', alumni: 'ALUMNI' };

const GENDER_LABELS = { '': '保密', male: '男', female: '女', other: '其他' };
const GENDER_OPTIONS = [
  { id: '', label: '保密' },
  { id: 'male', label: '男' },
  { id: 'female', label: '女' },
  { id: 'other', label: '其他' },
];
const BUAA_COLLEGES = [
  '材料科学与工程学院', '电子信息工程学院', '自动化科学与电气工程学院', '能源与动力工程学院',
  '航空科学与工程学院', '计算机学院', '机械工程及自动化学院', '经济管理学院', '数学科学学院',
  '生物与医学工程学院', '人文社会科学学院', '外国语学院', '交通科学与工程学院', '可靠性与系统工程学院',
  '宇航学院', '飞行学院', '仪器科学与光电工程学院', '软件学院', '物理学院', '法学院',
  '新媒体艺术与设计学院', '化学学院', '马克思主义学院', '前沿科学技术创新研究院',
  '集成电路科学与工程学院', '人工智能研究院', '网络空间安全学院', '中法工程师学院',
  '北航学院', '未来空天技术学院', '国家卓越工程师学院', '其他学院',
];
const ACCOUNT_NAME_CLIENT_RE = /^[A-Za-z0-9_.-]{3,64}$/;
const ACCOUNT_EMAIL_CLIENT_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,18}$/i;
function isValidAccountInput(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 100) return false;
  return ACCOUNT_NAME_CLIENT_RE.test(s) || ACCOUNT_EMAIL_CLIENT_RE.test(s);
}
function getUserSchoolShort(u) {
  if (!u) return '';
  if (u.schoolShort) return String(u.schoolShort).trim();
  const v = u.v || u.vstatus || 'none';
  if (v === 'student' || v === 'alumni') return '北航';
  return '';
}
const GRAD_YEAR_PRESETS = [
  '2026级', '2025级', '2024级', '2023级', '2022级', '2021级', '2020级', '2019级', '硕博研究生', '已毕业校友',
];

const LOCAL_OUTFIT_KEY = 'campus3d_outfit_v1';
const LOCAL_AVATAR_KEY = 'campus3d_idphoto_bg_v2';
const LOCAL_SET_KEY    = 'campus3d_set_v1';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hexToRgb = (hex) => {
  const h = String(hex || '#2d68c4').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
};
const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
const shadeHex = (hex, factor) => {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
};

// ==================================================
// 1. 3D 装扮 <-> 标准 64×128 像素角色表 PNG 编解码（100% 兼容 /api/skin）
// ==================================================
function drawPixelMiniCell(ctx, ox, oy, dir, frame, cfg) {
  // dir: 0=down, 1=right, 2=up, 3=left; frame: 0/2=idle, 1=stepL, 3=stepR
  const step = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const bob = step !== 0 ? 1 : 0;
  const fill = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(ox + x, oy + y, w, h); };

  const skin = '#f2c8a2';
  const hair = cfg.hairColor || '#261e1b';
  const hairDk = shadeHex(hair, 0.72);
  const shirt = cfg.shirtColor || '#2d68c4';
  const shirtDk = shadeHex(shirt, 0.75);
  const pants = cfg.pantsColor || '#2c3648';
  const pantsDk = shadeHex(pants, 0.75);
  const shoe = cfg.shoeColor || '#243045';
  const pack = '#3b4859';

  // 阴影脚底
  fill(4, 29, 8, 2, 'rgba(30,24,18,0.28)');

  // 腿 & 鞋
  const lyL = 22 + (step < 0 ? -1 : 0);
  const lyR = 22 + (step > 0 ? -1 : 0);
  if (dir === 0 || dir === 2) {
    fill(5, lyL, 3, 6, pants); fill(8, lyR, 3, 6, pantsDk);
    fill(5, lyL + 5, 3, 2, shoe); fill(8, lyR + 5, 3, 2, shoe);
    fill(5, lyL + 7, 3, 1, '#f4f4f0'); fill(8, lyR + 7, 3, 1, '#f4f4f0');
  } else {
    fill(6 + step, 22, 4, 6, pants);
    fill(6 + step, 27, 4, 2, shoe);
    fill(6 + step, 29, 4, 1, '#f4f4f0');
  }

  // 背面书包（朝上/侧面先画）
  if (cfg.backpack && dir === 1) fill(3, 14 + bob, 3, 7, pack);
  if (cfg.backpack && dir === 3) fill(10, 14 + bob, 3, 7, pack);

  // 躯干上衣 & 手臂（支持撞色棒球袖/无袖裸臂/白大褂/格纹/领口/围巾/短裙/运动短裤）
  const sleeve = cfg.sleeveless ? skin : (cfg.sleeveColor || shirtDk);
  fill(4, 13 + bob, 8, 9, shirt);
  fill(4, 20 + bob, 8, 2, cfg.longCoat ? shirt : pants);
  if (cfg.plaid) {
    fill(4, 15 + bob, 8, 1, cfg.stripeColor || '#dce8f8');
    fill(4, 18 + bob, 8, 1, cfg.stripeColor || '#dce8f8');
    fill(6, 13 + bob, 1, 8, cfg.stripeColor || '#dce8f8');
    fill(9, 13 + bob, 1, 8, cfg.stripeColor || '#dce8f8');
  } else if (cfg.stripeColor) {
    fill(5, 15 + bob, 6, 1, cfg.stripeColor);
  }
  if (cfg.collarColor) fill(5, 13 + bob, 6, 2, cfg.collarColor);
  if (cfg.scarfColor) {
    fill(4, 12 + bob, 8, 2, cfg.scarfColor);
    fill(9, 14 + bob, 2, 4, cfg.scarfColor);
  }
  if (cfg.longCoat) fill(4, 21 + bob, 8, 4, shirt);
  if (cfg.skirt) {
    fill(4, 21 + bob, 8, 3, pants);
    fill(5, 24 + bob, 2, 3, skin);
    fill(9, 24 + bob, 2, 3, skin);
  } else if (cfg.shorts) {
    fill(5, 22 + bob, 3, 2, pants);
    fill(8, 22 + bob, 3, 2, pantsDk);
    fill(5, 24 + bob, 3, 3, skin);
    fill(8, 24 + bob, 3, 3, skin);
  }
  if (dir === 0 || dir === 2) {
    fill(2, 14 + bob + (step > 0 ? 1 : 0), 2, 7, sleeve);
    fill(2, 20 + bob + (step > 0 ? 1 : 0), 2, 2, skin);
    fill(12, 14 + bob + (step < 0 ? 1 : 0), 2, 7, sleeve);
    fill(12, 20 + bob + (step < 0 ? 1 : 0), 2, 2, skin);
  } else {
    fill(6 - step, 14 + bob, 3, 7, sleeve);
    fill(6 - step, 20 + bob, 3, 2, skin);
  }
  if (cfg.backpack && dir === 2) {
    fill(4, 14 + bob, 8, 7, cfg.packColor || pack);
    fill(5, 16 + bob, 6, 3, shadeHex(cfg.packColor || pack, 1.24));
  }

  // 头部
  fill(4, 5 + bob, 8, 8, skin);
  if (dir === 0) {
    fill(5, 9 + bob, 2, 2, '#222'); fill(9, 9 + bob, 2, 2, '#222');
    if (cfg.glasses) { fill(4, 9 + bob, 8, 1, '#1e2228'); fill(5, 11 + bob, 2, 1, '#1e2228'); fill(9, 11 + bob, 2, 1, '#1e2228'); }
  } else if (dir === 1) {
    fill(9, 9 + bob, 2, 2, '#222');
  } else if (dir === 3) {
    fill(5, 9 + bob, 2, 2, '#222');
  }

  // 发型 / 帽子（覆盖全部 13 套对应款式）
  if (cfg.hairStyle === 'cap') {
    const capCol = cfg.capColor || '#2d68c4';
    fill(3, 4 + bob, 10, 4, capCol);
    if (dir === 0) fill(6, 5 + bob, 4, 2, '#f4f6fa');
    fill(dir === 3 ? 1 : dir === 1 ? 7 : 3, 6 + bob, dir === 0 || dir === 2 ? 10 : 8, 2, shadeHex(capCol, 0.76));
    if (dir === 2) fill(4, 7 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'bucket') {
    const bCol = cfg.capColor || '#b49e72';
    fill(4, 3 + bob, 8, 4, bCol);
    fill(2, 6 + bob, 12, 2, shadeHex(bCol, 0.84));
    if (dir === 2) fill(4, 8 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'beanie') {
    const bCol = cfg.beanieColor || '#d45828';
    fill(4, 3 + bob, 8, 4, bCol);
    fill(3, 6 + bob, 10, 2, shadeHex(bCol, 0.78));
    fill(7, 2 + bob, 2, 2, '#f5f5f2');
    if (dir === 2) fill(4, 8 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'pigtails') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(1, 7 + bob, 2, 6, hairDk);
    fill(13, 7 + bob, 2, 6, hairDk);
    if (dir === 2) fill(3, 6 + bob, 10, 6, hair);
  } else if (cfg.hairStyle === 'ponytail') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 4, hairDk);
    fill(11, 6 + bob, 2, 4, hairDk);
    if (dir !== 0) fill(dir === 1 ? 2 : dir === 3 ? 12 : 6, 6 + bob, 3, 8, hairDk);
  } else if (cfg.hairStyle === 'bun') {
    fill(6, 2 + bob, 4, 3, hair);
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 4, hairDk);
    fill(11, 6 + bob, 2, 4, hairDk);
  } else if (cfg.hairStyle === 'bob_band' || cfg.hairStyle === 'bob_clip') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 7 + bob, 2, 6, hairDk);
    fill(11, 7 + bob, 2, 6, hairDk);
    if (cfg.hairStyle === 'bob_band') fill(3, 6 + bob, 10, 2, cfg.headbandColor || '#d93842');
    else if (dir === 0) fill(10, 6 + bob, 2, 1, cfg.headbandColor || '#f2cf78');
    if (dir === 2) fill(3, 6 + bob, 10, 8, hair);
  } else if (cfg.hairStyle === 'long') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 7 + bob, 2, 8, hairDk);
    fill(11, 7 + bob, 2, 8, hairDk);
    if (dir === 2) fill(3, 6 + bob, 10, 10, hair);
  } else if (cfg.hairStyle === 'pompadour') {
    fill(3, 2 + bob, 10, 3, hair);
    fill(3, 4 + bob, 10, 3, hair);
    fill(3, 6 + bob, 2, 3, hairDk);
    fill(11, 6 + bob, 2, 3, hairDk);
    if (dir === 2) fill(4, 6 + bob, 8, 6, hair);
  } else {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 3, hairDk);
    fill(11, 6 + bob, 2, 3, hairDk);
    if (dir === 2) fill(4, 6 + bob, 8, 6, hair);
  }
  // 独立头饰叠加绘制（支持 2D 精灵与套装缩略图）
  const hw = cfg.headwearStyle || '';
  const hwCol = cfg.headwearColor || cfg.capColor || '#2d68c4';
  if (hw === 'cap' && cfg.hairStyle !== 'cap') {
    fill(3, 3 + bob, 10, 4, hwCol);
    if (dir === 0) fill(6, 4 + bob, 4, 2, '#f4f6fa');
    fill(dir === 3 ? 1 : dir === 1 ? 7 : 3, 6 + bob, dir === 0 || dir === 2 ? 10 : 8, 2, shadeHex(hwCol, 0.76));
  } else if (hw === 'bucket' && cfg.hairStyle !== 'bucket') {
    fill(4, 3 + bob, 8, 4, hwCol);
    fill(2, 6 + bob, 12, 2, shadeHex(hwCol, 0.84));
  } else if (hw === 'beanie' && cfg.hairStyle !== 'beanie') {
    fill(4, 3 + bob, 8, 4, hwCol);
    fill(3, 6 + bob, 10, 2, shadeHex(hwCol, 0.78));
    fill(7, 2 + bob, 2, 2, '#f5f5f2');
  } else if (hw === 'beret') {
    fill(3, 3 + bob, 10, 3, hwCol);
    fill(7, 2 + bob, 2, 1, shadeHex(hwCol, 0.75));
  } else if (hw === 'grad_cap') {
    fill(2, 3 + bob, 12, 2, hwCol);
    fill(4, 5 + bob, 8, 2, shadeHex(hwCol, 0.8));
    fill(12, 5 + bob, 1, 4, '#ecc434');
  } else if (hw === 'headphone') {
    fill(3, 3 + bob, 10, 1, hwCol);
    fill(2, 6 + bob, 2, 4, hwCol);
    fill(12, 6 + bob, 2, 4, hwCol);
  } else if (hw === 'tomato_crown') {
    fill(6, 2 + bob, 4, 3, hwCol);
    fill(7, 1 + bob, 2, 1, '#58b468');
  } else if (hw === 'sport_band' && cfg.hairStyle !== 'bob_band') {
    fill(3, 6 + bob, 10, 2, hwCol);
  } else if (hw === 'hair_clip' && cfg.hairStyle !== 'bob_clip' && dir === 0) {
    fill(10, 6 + bob, 2, 1, hwCol);
  }
}

export function encodeOutfitToSkinCanvas(outfit) {
  const w = wardrobeFromLegacyOutfit(outfit);
  const cfg = resolveCharacterCfgFromWardrobe(w);
  const cv = mkCanvas(64, 128);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      drawPixelMiniCell(ctx, c * CW, r * CH, r, c, cfg);
    }
  }
  // 在 (0..6, 0) 嵌入极低透明度的 3D 装扮元数据（兼容旧版皮肤读取）
  const img = ctx.getImageData(0, 0, 8, 1);
  const d = img.data;
  const hairIdx = Math.max(0, HAIR_STYLES.indexOf(cfg.hairStyle));
  const [hr, hg, hb] = hexToRgb(cfg.hairColor);
  const [sr, sg, sb] = hexToRgb(cfg.shirtColor);
  const [pr, pg, pb] = hexToRgb(cfg.pantsColor);
  const [kr, kg, kb] = hexToRgb(cfg.shoeColor);
  const put = (i, r, g, b) => { d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 2; };
  put(0, 0xB0, 0xAA, 0x3D);
  put(1, 1, hairIdx, cfg.backpack ? 1 : 0);
  put(2, hr, hg, hb);
  put(3, sr, sg, sb);
  put(4, pr, pg, pb);
  put(5, kr, kg, kb);
  ctx.putImageData(img, 0, 0);
  // 在底行空白角 (59..63, 127) 写入不透明无损 v2 穿搭色块（兼容旧版客户端）
  if (typeof cfg.hdCharId === 'number' && cfg.hdCharId >= 0 && cfg.hdCharId < CAMPUS_13_OUTFITS.length) {
    const foot = ctx.createImageData(5, 1);
    const fd = foot.data;
    const setPx = (idx, r, g, b) => { fd[idx * 4] = r; fd[idx * 4 + 1] = g; fd[idx * 4 + 2] = b; fd[idx * 4 + 3] = 255; };
    const hasH = !!cfg.customHairColor;
    const hasS = !!cfg.customShirtColor;
    const hasP = !!cfg.customPantsColor;
    const flags = 0xA0 | (hasH ? 1 : 0) | (hasS ? 2 : 0) | (hasP ? 4 : 0);
    const [chr, chg, chb] = hasH ? hexToRgb(cfg.customHairColor) : [0, 0, 0];
    const [csr, csg, csb] = hasS ? hexToRgb(cfg.customShirtColor) : [0, 0, 0];
    const [cpr, cpg, cpb] = hasP ? hexToRgb(cfg.customPantsColor) : [0, 0, 0];
    setPx(0, 0xB0, 0xAA, 0xC2);
    setPx(1, cpr, cpg, cpb);
    setPx(2, csr, csg, csb);
    setPx(3, chr, chg, chb);
    setPx(4, 0x5D, cfg.hdCharId, flags);
    ctx.putImageData(foot, 59, 127);
  }
  // 在底行 (44..58, 127) 写入不透明无损 v3 分部位衣橱元数据（8 部位单品 + 眼型 + 8 色 100% 全站同步）
  writeWardrobeV3ToCanvas(ctx, w);
  return cv;
}

export function decodeSkinToOutfit(img) {
  try {
    const cv = mkCanvas(64, 128);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 64, 128);
    // 优先读取 v3 分部位衣橱无损元数据（全 8 部位配件 + 8 色完整同步）
    const w3 = readWardrobeV3FromCanvas(ctx);
    if (w3) return resolveCharacterCfgFromWardrobe(w3);

    const foot = ctx.getImageData(59, 127, 5, 1).data;
    // v2 无损标签：带 13 套编号 + 头发/上衣/下装自定义色
    if (
      foot[0] === 0xB0 && foot[1] === 0xAA && foot[2] === 0xC2 && foot[3] === 255 &&
      foot[16] === 0x5D && foot[19] === 255 && foot[17] < CAMPUS_13_OUTFITS.length &&
      (foot[18] & 0xF8) === 0xA0
    ) {
      const flags = foot[18];
      return resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(buildCampusOutfit(foot[17], {
        customHairColor: (flags & 1) ? rgbToHex(foot[12], foot[13], foot[14]) : '',
        customShirtColor: (flags & 2) ? rgbToHex(foot[8], foot[9], foot[10]) : '',
        customPantsColor: (flags & 4) ? rgbToHex(foot[4], foot[5], foot[6]) : '',
      })));
    }
    // 兼容 v1 标签
    if (foot[19] === 255 && foot[16] === 0x5C && foot[18] === 0xA5 && foot[17] < CAMPUS_13_OUTFITS.length) {
      return resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(getCampusOutfitById(foot[17])));
    }
    const d = ctx.getImageData(0, 0, 8, 1).data;
    if (d[0] === 0xB0 && d[1] === 0xAA && d[2] === 0x3D && d[4] === 1) {
      return {
        ...DEFAULT_OUTFIT,
        hairStyle: HAIR_STYLES[d[5]] || 'short',
        backpack: d[6] !== 0,
        hairColor: rgbToHex(d[8], d[9], d[10]),
        shirtColor: rgbToHex(d[12], d[13], d[14]),
        pantsColor: rgbToHex(d[16], d[17], d[18]),
        shoeColor: rgbToHex(d[20], d[21], d[22]),
      };
    }
    // 兼容旧版 2D 皮肤：按代表像素采色
    const sample = (x, y) => {
      const p = ctx.getImageData(x, y, 1, 1).data;
      return p[3] > 60 ? rgbToHex(p[0], p[1], p[2]) : null;
    };
    return {
      ...DEFAULT_OUTFIT,
      hairColor: sample(8, 6) || DEFAULT_OUTFIT.hairColor,
      shirtColor: sample(8, 16) || DEFAULT_OUTFIT.shirtColor,
      pantsColor: sample(7, 24) || DEFAULT_OUTFIT.pantsColor,
    };
  } catch {
    return { ...DEFAULT_OUTFIT };
  }
}

function loadImg(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('图片加载失败'));
    im.src = src;
  });
}

// 异步分包破缓存重试工具：保留首轮静态字面量 import() 保证 esbuild ESM 拆包不变；
// 首轮失败后仅允许对同源白名单路径追加 ?r= 参数退避重试，并在全败时用 1 次 HEAD 探针区分 404 热更失效与网络波动
const LAZY_CHUNK_ALLOWED_PATH_RE = /^\/(?:chunks\/[A-Za-z0-9._-]+|demo3d\/(?:community|nekketsu)\/[A-Za-z0-9._/-]+)\.js$/;

function normalizeAllowedLazyChunkUrl(rawUrl, targetPathRe = null) {
  if (!rawUrl || typeof location === 'undefined') return '';
  try {
    const cleaned = String(rawUrl).trim().replace(/[),.;'"]+$/, '');
    const u = new URL(cleaned, location.origin);
    if (u.origin !== location.origin) return '';
    if (u.pathname.includes('..') || u.pathname.includes('\\')) return '';
    if (!LAZY_CHUNK_ALLOWED_PATH_RE.test(u.pathname)) return '';
    if (targetPathRe && !targetPathRe.test(u.pathname)) return '';
    return `${u.origin}${u.pathname}`;
  } catch {
    return '';
  }
}

function extractUrlsFromChunkError(err) {
  const texts = [err?.message, err?.stack].filter((v) => typeof v === 'string' && v);
  const out = [];
  const seen = new Set();
  const re = /(?:https?:\/\/[^\s'"<>()]+|\/(?:chunks|demo3d\/(?:community|nekketsu))\/[^\s'"<>()]+?\.js(?:[?#][^\s'"<>()]*)?)/g;
  for (const txt of texts) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(txt))) {
      if (!seen.has(m[0])) {
        seen.add(m[0]);
        out.push(m[0]);
      }
    }
  }
  return out;
}

function findLazyChunkBaseUrl(err, targetPathRe, devFallbackRel = '') {
  const errUrls = extractUrlsFromChunkError(err);
  for (const raw of errUrls) {
    const hit = normalizeAllowedLazyChunkUrl(raw, targetPathRe);
    if (hit) return hit;
  }
  try {
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const entries = performance.getEntriesByType('resource');
      for (let i = entries.length - 1; i >= 0; i--) {
        const name = entries[i]?.name;
        if (!name) continue;
        const hit = normalizeAllowedLazyChunkUrl(name, targetPathRe);
        if (hit) return hit;
      }
    }
  } catch {}
  if (devFallbackRel && typeof import.meta !== 'undefined' && import.meta.url && /\/demo3d\/campus-online-ui\.js(?:[?#]|$)/.test(import.meta.url)) {
    try {
      const resolved = new URL(devFallbackRel, import.meta.url).href;
      const hit = normalizeAllowedLazyChunkUrl(resolved, targetPathRe);
      if (hit) return hit;
    } catch {}
  }
  return '';
}

function findLazyChunkProbeUrl(err, fallbackBaseUrl) {
  const errUrls = extractUrlsFromChunkError(err);
  for (const raw of errUrls) {
    const hit = normalizeAllowedLazyChunkUrl(raw, null);
    if (hit) return hit;
  }
  return fallbackBaseUrl || '';
}

function importModuleByDynamicUrl(url) {
  return import(url);
}

function sleepLazyChunkMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeLazyChunkNotFound(probeUrl) {
  if (!probeUrl || typeof fetch !== 'function') return false;
  let timer = null;
  try {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    if (controller) timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(probeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller ? controller.signal : undefined,
    });
    return !!(resp && resp.status === 404);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createLazyChunkLoader({ primaryImport, targetPathRe, devFallbackRel = '', validateModule = null }) {
  const state = {
    retryBaseUrl: '',
    manualSeq: 0,
  };
  const retryDelays = [350, 900];
  const verifyMod = (mod) => {
    if (validateModule && !validateModule(mod)) {
      throw new Error('Lazy chunk export invalid');
    }
    return mod;
  };

  return async function loadLazyChunk() {
    let lastErr = null;
    let probeUrl = state.retryBaseUrl;

    try {
      if (state.retryBaseUrl) {
        const bustUrl = `${state.retryBaseUrl}?r=${Date.now()}_m${++state.manualSeq}`;
        return verifyMod(await importModuleByDynamicUrl(bustUrl));
      }
      return verifyMod(await primaryImport());
    } catch (err) {
      lastErr = err;
      const detectedBase = findLazyChunkBaseUrl(err, targetPathRe, devFallbackRel);
      if (detectedBase) state.retryBaseUrl = detectedBase;
      probeUrl = findLazyChunkProbeUrl(err, state.retryBaseUrl);
    }

    if (state.retryBaseUrl) {
      for (let i = 0; i < retryDelays.length; i++) {
        const attempt = i + 1;
        await sleepLazyChunkMs(retryDelays[i]);
        try {
          const retryUrl = `${state.retryBaseUrl}?r=${Date.now()}_${attempt}`;
          return verifyMod(await importModuleByDynamicUrl(retryUrl));
        } catch (err) {
          lastErr = err;
          probeUrl = findLazyChunkProbeUrl(err, state.retryBaseUrl);
        }
      }
    }

    const isNotFound = await probeLazyChunkNotFound(probeUrl);
    const finalErr = lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Chunk load failed'));
    try { finalErr.chunkNotFound = isNotFound; } catch {}
    throw finalErr;
  };
}

// ==================================================
// 2. 主初始化：原版 HUD + 天气时钟 + 学生卡/认证/3D换装/设置 + 底部聊天举牌 + 3D 联机
// ==================================================
export function initCampusGameUI(opts) {
  const {
    scene,
    player,
    getCamera,
    getGroundY,
    getRoofSupportY,
    isBlocked,
    isOnFrozenIce,
    rescueToDryShore,
    getArtStyle,
    setArtStyle,
    getProjection,
    setProjection,
    projectionList,
    getViewMode,
    setViewMode,
    viewModeList,
    getTimePreset,
    setTimePreset,
    getQuality,
    setQuality,
    getPowerSave,
    setPowerSave,
    getClickMove,
    setClickMove,
    getSnowEnabled,
    setSnowEnabled,
    onBuildSnowman,
    onShovelSnowman,
    onCraftSnowball,
    onThrowSnowball,
    onSnowballAction,
    onStartSnowballAim,
    onThrowSnowballAtRemote,
    onSnowNetworkEvent,
    onSnowSyncList,
    onSnowSelfState,
    getSelfSnowHp,
    getSnowFightHudState,
    getFollowPlayer,
    setFollowPlayer,
    artStyleList,
    clearMovementKeys,
    onBanner,
    capturePlayerState,
    restorePlayerState,
    isTeleporting,
    getZoneName,
    getActiveCampus,
    switchCampus,
    teleportToCoords,
  } = opts;

  let activeCampusId = typeof getActiveCampus === 'function' ? getActiveCampus() : 'xueyuanlu';
  const emoteFx = createCampusEmoteFxSystem({ scene, getGroundY });

  const uiOverlay = document.getElementById('post_ui');
  const uiCard = uiOverlay.querySelector('.card');
  const hudOnlineEl = document.getElementById('hud-online');
  const hudOnlineCountEl = document.getElementById('hud-online-count');
  const hudFriendCountEl = document.getElementById('hud-friend-count');
  const hudOnlineTipEl = document.getElementById('hud-online-tip');
  const btnProfile = document.getElementById('btn-profile');
  const btnSettings = document.getElementById('btn-settings');
  const btnBugReport = document.getElementById('btn-bug-report');
  const btnForum = document.getElementById('btn-forum');
  const btnXiaoxiao = document.getElementById('btn-xiaoxiao');
  let xiaoxiaoUI = null;
  const openXiaoxiaoChat = () => xiaoxiaoUI?.open();
  const closeXiaoxiaoChat = () => xiaoxiaoUI?.close();
  const isXiaoxiaoOpen = () => !!xiaoxiaoUI?.isOpen();
  const syncXiaoxiaoSubtitle = () => xiaoxiaoUI?.syncSubtitle();
  const hudDockEl = document.getElementById('hud-dock');
  const bladeStackEl = document.getElementById('blade-stack');
  const bladeScrimEl = document.getElementById('blade-scrim');
  const bladePagerEl = document.getElementById('blade-pager');
  const bladePagerCloseEl = document.getElementById('blade-pager-close');
  const bladeTabFriendsBadgeEl = document.getElementById('blade-tab-friends-badge');
  const bladeTrackEl = document.getElementById('blade-track');
  const bladeEls = {
    profile: document.getElementById('blade-profile'),
    friends: document.getElementById('blade-friends'),
  };
  const bladeProfileTitleEl = document.getElementById('blade-profile-title');
  const bladeProfileSubEl = document.getElementById('blade-profile-sub');
  const bladeProfileToolsEl = document.getElementById('blade-profile-tools');
  const bladeProfileBodyEl = document.getElementById('blade-profile-body');
  const bladeProfileFootEl = document.getElementById('blade-profile-foot');
  const bladeFriendsSubEl = document.getElementById('blade-friends-sub');
  const bladeFriendsRefreshBtn = document.getElementById('blade-friends-refresh');
  const bladeFriendsTabsEl = document.getElementById('blade-friends-tabs');
  const bladeFriendsBodyEl = document.getElementById('blade-friends-body');
  const settingsDropdown = document.getElementById('settings-dropdown');
  const settingsDropdownScroll = document.getElementById('settings-dropdown-scroll');
  const settingsDropdownBody = document.getElementById('settings-dropdown-body');
  const btnSettingsClose = document.getElementById('btn-settings-close');
  const btnLang = document.getElementById('btn-lang');
  const dockLangCodeEl = document.getElementById('dock-lang-code');
  const langDropdown = document.getElementById('lang-dropdown');
  const pillViewMode = document.getElementById('pill-viewmode');
  const pillProjection = document.getElementById('pill-projection');
  const pillClickMove = document.getElementById('pill-clickmove');
  const pillPowerSave = document.getElementById('pill-powersave');
  const pillUiVisible = document.getElementById('pill-ui-visible');
  const btnPhotoDockEl = document.getElementById('btn-photo-dock');
  let photoModeActive = false;
  let _photoModeEnteredAt = 0;
  const bannerEl = document.getElementById('banner');
  const overheadLayer = document.getElementById('overhead-layer');

  // ---- 唯一顶部提示条（任何情况下全屏仅存在 1 个提示条：瞬时提示优先，结束后自动回落为单条巡逻状态；竖屏自动避让小地图在右侧剩余空间居中，超长自动字幕滚动） ----
  let bannerTimer = null;
  let _bannerToastText = '';
  let _bannerPersist = null; // { text, tone, btnLabel, btnAct }
  let _bannerRenderedKey = '';
  let _bannerRenderedLen = -1;
  let _bannerRenderedVw = -1;
  let _bannerTrackEl = null;
  let _bannerTxtEl = null;
  let _bannerBtnEl = null;

  function ensureBannerDom() {
    if (!bannerEl || _bannerTxtEl) return;
    bannerEl.textContent = '';
    const track = document.createElement('span');
    track.className = 'banner-track';
    const txt = document.createElement('span');
    txt.className = 'banner-txt';
    track.appendChild(txt);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ps-mini-btn';
    btn.hidden = true;
    bannerEl.append(track, btn);
    bannerEl.addEventListener('pointerdown', (e) => {
      if (bannerEl.classList.contains('has-action')) e.stopPropagation();
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const act = btn.dataset.ps || '';
      if (!patrolCtrl) return;
      if (act === 'stop-fly') patrolCtrl.toggleFly(player.isRiding && player.isRiding());
      else if (act === 'stop-bounce') patrolCtrl.toggleBounce(player.isRiding && player.isRiding());
      else if (act === 'stop-carry') patrolCtrl.stopCarry();
      else if (act === 'stop-handhold') releaseHands(0);
    });
    _bannerTrackEl = track;
    _bannerTxtEl = txt;
    _bannerBtnEl = btn;
  }

  function layoutBannerBar(forceRecalcMarquee = false) {
    if (!bannerEl || !bannerEl.classList.contains('show')) return;
    ensureBannerDom();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const isPortrait = vh > vw || vw <= 680;
    const hudl = document.getElementById('hudl');
    const hudlRect = (hudl && getComputedStyle(hudl).visibility !== 'hidden') ? hudl.getBoundingClientRect() : null;
    const sidePad = 10;

    let availLeft = sidePad;
    const availRight = vw - sidePad;
    if (isPortrait && hudlRect && hudlRect.width > 0) {
      // 竖屏下严格在「小地图右侧 ~ 屏幕右缘」的空白区域内居中，绝不遮挡地图，两边留白
      availLeft = Math.ceil(hudlRect.right) + sidePad;
    } else if (hudlRect && hudlRect.width > 0) {
      const banRect = bannerEl.getBoundingClientRect();
      if (hudlRect.bottom > banRect.top - 4) {
        const naturalW = Math.min(440, bannerEl.scrollWidth + 12);
        if ((vw - naturalW) * 0.5 < hudlRect.right + sidePad) {
          availLeft = Math.ceil(hudlRect.right) + sidePad;
        }
      }
    }
    const availW = Math.max(92, availRight - availLeft);
    const centerX = availLeft + availW * 0.5;
    bannerEl.style.left = (isPortrait || availLeft > sidePad) ? `${Math.round(centerX)}px` : '50%';
    bannerEl.style.maxWidth = `${Math.min(440, Math.floor(availW))}px`;

    if (_bannerTrackEl && _bannerTxtEl) {
      const curLen = (_bannerTxtEl.textContent || '').length;
      if (!forceRecalcMarquee && curLen === _bannerRenderedLen && vw === _bannerRenderedVw) return;
      _bannerRenderedLen = curLen;
      _bannerRenderedVw = vw;
      _bannerTxtEl.classList.remove('is-marquee');
      _bannerTxtEl.style.removeProperty('--mq-shift');
      _bannerTxtEl.style.removeProperty('--mq-dur');
      _bannerTrackEl.classList.remove('has-marquee');
      const overflow = Math.ceil(_bannerTxtEl.scrollWidth - _bannerTrackEl.clientWidth);
      if (overflow > 4) {
        const shift = overflow + 14;
        const dur = Math.max(4.0, Math.min(14.0, 1.8 + shift / 38));
        _bannerTxtEl.style.setProperty('--mq-shift', `-${shift}px`);
        _bannerTxtEl.style.setProperty('--mq-dur', `${dur.toFixed(2)}s`);
        _bannerTrackEl.classList.add('has-marquee');
        _bannerTxtEl.classList.add('is-marquee');
      }
    }
  }

  function renderUnifiedBanner(forceLayout = false) {
    if (!bannerEl) return;
    ensureBannerDom();
    const isToast = Boolean(_bannerToastText);
    const active = isToast
      ? { text: _bannerToastText, tone: '', btnLabel: '', btnAct: '' }
      : _bannerPersist;
    if (!active || !active.text) {
      _bannerRenderedKey = '';
      bannerEl.classList.remove('show', 'has-action', 'tone-alarm', 'tone-penalty', 'tone-fly', 'tone-bounce', 'tone-carry', 'tone-dizzy');
      document.body.classList.remove('banner-showing');
      return;
    }
    const dispText = tr(active.text);
    const dispBtn = active.btnLabel ? tr(active.btnLabel) : '';
    const modeKey = `${isToast ? 'T' : 'P'}|${active.tone || ''}|${active.btnAct || ''}|${dispBtn}`;
    const textChanged = _bannerTxtEl.textContent !== dispText;
    const modeChanged = modeKey !== _bannerRenderedKey;
    if (modeChanged) {
      _bannerRenderedKey = modeKey;
      bannerEl.classList.remove('tone-alarm', 'tone-penalty', 'tone-fly', 'tone-bounce', 'tone-carry', 'tone-dizzy');
      if (active.tone) bannerEl.classList.add(`tone-${active.tone}`);
      if (dispBtn && active.btnAct) {
        _bannerBtnEl.textContent = dispBtn;
        _bannerBtnEl.dataset.ps = active.btnAct;
        _bannerBtnEl.hidden = false;
        bannerEl.classList.add('has-action');
      } else {
        _bannerBtnEl.hidden = true;
        _bannerBtnEl.textContent = '';
        _bannerBtnEl.dataset.ps = '';
        bannerEl.classList.remove('has-action');
      }
    }
    if (textChanged) {
      bannerEl.dataset.i18nZh = active.text;
      _bannerTxtEl.textContent = dispText;
    }
    const wasShown = bannerEl.classList.contains('show');
    if (!wasShown) {
      bannerEl.classList.add('show');
      document.body.classList.add('banner-showing');
    }
    if (forceLayout || modeChanged || !wasShown || textChanged) {
      layoutBannerBar(forceLayout || modeChanged || !wasShown);
    }
  }

  window.addEventListener('resize', () => {
    if (bannerEl && bannerEl.classList.contains('show')) layoutBannerBar(true);
  }, { passive: true });

  function showBanner(text) {
    if (!bannerEl || !text) return;
    const raw = String(text);
    _bannerToastText = tr(raw);
    renderUnifiedBanner(true);
    clearTimeout(bannerTimer);
    // 若触发了长文本字幕滚动，自动略延长停留时间以便读完
    const mqDur = _bannerTxtEl && _bannerTxtEl.classList.contains('is-marquee')
      ? Math.min(7200, Math.max(3600, Math.round((parseFloat(_bannerTxtEl.style.getPropertyValue('--mq-dur')) || 4.5) * 850)))
      : 2800;
    bannerTimer = setTimeout(() => {
      _bannerToastText = '';
      renderUnifiedBanner(true);
    }, mqDur);
    if (onBanner) onBanner(text);
  }

  // ---- 本地设置与角色外观（游客模式不读取/不写入任何持久化个人信息；仅注册登录账号读写专属存档） ----
  const DEFAULT_SET = {
    artStyle: 'hd',
    quality: 'high',
    powerSave: false,
    projection: 'persp',
    viewMode: 'free',
    clickMove: false,
    snowMode: false,
    timePreset: 'day',
    speed: 'std',
    follow: true,
    _default3dV2: true,
    _default3dPerspV3: true,
    _defaultSunnyV4: true,
  };
  let _migratedDefault3dPersp = false;
  const settings = { ...DEFAULT_SET };
  let currentOutfit = getCampusOutfitById(0);
  let selectedAvatarId = AVATAR_PRESETS[0].id;
  let savedAvatarPng = null;

  const GUEST_ME = {
    name: '未登录访客',
    gid: '--------',
    role: 'user',
    v: 'none',
    avatar: null,
    skin: null,
    isGuest: true,
  };
  let me = { ...GUEST_ME };
  let hasServerSession = false;
  let apiAvailable = true;
  const isGuestMode = () => !hasServerSession || !me || !!me.isGuest;
  const isVerifiedUser = () => {
    if (isGuestMode()) return false;
    if (me.role === 'admin') return true;
    const vs = me.v || me.vstatus || 'none';
    return vs === 'student' || vs === 'alumni';
  };
  let chatChannel = 'nearby';
  const getChatInputPlaceholder = () => '选择快捷短语发送…';
  const userStorageSuffix = () => (!isGuestMode() && (me.gid || me.id) ? String(me.gid || me.id) : '');
  const scopedGetItem = (baseKey) => {
    if (isGuestMode()) return null;
    try {
      const suf = userStorageSuffix();
      const scoped = suf ? localStorage.getItem(`${baseKey}_${suf}`) : null;
      return scoped !== null ? scoped : localStorage.getItem(baseKey);
    } catch {
      return null;
    }
  };
  const scopedSetItem = (baseKey, valStr) => {
    if (isGuestMode()) return;
    try {
      const suf = userStorageSuffix();
      localStorage.setItem(suf ? `${baseKey}_${suf}` : baseKey, valStr);
    } catch {}
  };

  const saveSettings = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_SET_KEY, JSON.stringify(settings));
  };
  const getSelectedAvatarPreset = () =>
    AVATAR_PRESETS.find((p) => p.id === selectedAvatarId) || AVATAR_PRESETS[0];
  const saveOutfitLocal = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_OUTFIT_KEY, JSON.stringify(currentOutfit));
  };
  const saveAvatarLocal = (id, png) => {
    selectedAvatarId = AVATAR_PRESETS.some(p => p.id === id) ? id : AVATAR_PRESETS[0].id;
    savedAvatarPng = png || null;
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_AVATAR_KEY, JSON.stringify({ id: selectedAvatarId }));
  };

  player.setSpeedMode(settings.speed);
  setFollowPlayer(true);
  setTimePreset(settings.timePreset || 'day');
  if (setQuality) setQuality(settings.quality || 'high', true);
  if (setPowerSave) setPowerSave(!!settings.powerSave, true);
  if (setProjection) setProjection(settings.projection, true);
  if (setViewMode) setViewMode(settings.viewMode, true);
  if (setClickMove) setClickMove(!!settings.clickMove, true);
  setArtStyle('hd', true);
  player.setOutfit(currentOutfit);

  function setI18nText(node, zhText) {
    if (!node) return;
    const raw = String(zhText == null ? '' : zhText);
    node.dataset.i18nZh = raw;
    node.textContent = tr(raw);
  }
  function setI18nAttr(node, attr, zhText) {
    if (!node) return;
    const raw = String(zhText == null ? '' : zhText);
    node.setAttribute(attr, raw);
    if (getLang() !== 'zh') {
      if (window.__CAMPUS_I18N__?.translateNodeTree) {
        window.__CAMPUS_I18N__.translateNodeTree(node);
      } else {
        node.setAttribute(attr, tr(raw));
      }
    }
  }

  const btnProfileTip = btnProfile ? btnProfile.querySelector('.dock-lbl, .dock-tip') : null;
  let guestPixelId = generateRandomPixelId();
  function getSelfPixelId() {
    if (hasServerSession && me && !me.isGuest) {
      return resolvePixelIdText(me.pixelId || me.pixelCodeSeed || (me.id ? String(me.id) : ''));
    }
    return guestPixelId;
  }
  function notifySelfPixelIdUpdated(nextPid) {
    const clean = resolvePixelIdText(nextPid);
    if (!clean) return;
    if (hasServerSession && me && !me.isGuest) {
      me = { ...me, pixelId: clean, pixelCodeSeed: clean };
    } else {
      guestPixelId = clean;
      if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify({ t: 'pid', pid: clean })); } catch {}
      }
    }
    if (virtualCommunity && typeof virtualCommunity.onPixelIdChanged === 'function') {
      virtualCommunity.onPixelIdChanged(clean);
    }
    if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
      renderProfileBladeSelf(false);
    }
  }
  function syncProfileBtnTip() {
    if (btnProfileTip) {
      setI18nText(btnProfileTip, '个人');
    }
  }
  syncProfileBtnTip();
  // ---- 轻量级前端黑匣子诊断缓冲（零日常开销，仅在真正发生 JS 报错或 /api/* 异常时写入，严禁记录密码/Token/请求体） ----
  const BUG_DIAG_MAX_JS = 15;
  const BUG_DIAG_MAX_API = 10;
  const bugDiagJsErrors = [];
  const bugDiagApiFails = [];
  const sanitizeDiagPath = (rawUrl) => {
    try {
      const u = new URL(String(rawUrl || ''), window.location.origin);
      if (u.origin !== window.location.origin) return '';
      return u.pathname.slice(0, 120);
    } catch {
      return String(rawUrl || '').split('?')[0].slice(0, 120);
    }
  };
  const pushBugDiagJsError = (kind, msg, src = '', line = 0, col = 0, stack = '') => {
    const cleanMsg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!cleanMsg) return;
    const now = Date.now();
    const last = bugDiagJsErrors[bugDiagJsErrors.length - 1];
    if (last && last.msg === cleanMsg && last.line === (Number(line) || 0) && (now - last.t) < 2000) {
      last.cnt = (last.cnt || 1) + 1;
      last.t = now;
      return;
    }
    bugDiagJsErrors.push({
      t: now,
      kind: kind === 'rejection' ? 'rejection' : 'error',
      msg: cleanMsg,
      src: sanitizeDiagPath(src),
      line: Number(line) || 0,
      col: Number(col) || 0,
      stack: String(stack || '').split('\n').slice(0, 4).join(' | ').trim().slice(0, 360),
    });
    if (bugDiagJsErrors.length > BUG_DIAG_MAX_JS) bugDiagJsErrors.shift();
  };
  const pushBugDiagApiFail = (method, rawUrl, status, errMsg = '') => {
    const cleanPath = sanitizeDiagPath(rawUrl);
    if (!cleanPath || !cleanPath.startsWith('/api/') || cleanPath === '/api/bug-report' || cleanPath === '/api/materials') return;
    const now = Date.now();
    const st = Number(status) || 0;
    const cleanErr = String(errMsg || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const last = bugDiagApiFails[bugDiagApiFails.length - 1];
    if (last && last.path === cleanPath && last.status === st && (now - last.t) < 1500) {
      if (cleanErr && !last.err) last.err = cleanErr;
      last.t = now;
      return;
    }
    bugDiagApiFails.push({
      t: now,
      method: String(method || 'GET').toUpperCase().slice(0, 8),
      path: cleanPath,
      status: st,
      err: cleanErr,
    });
    if (bugDiagApiFails.length > BUG_DIAG_MAX_API) bugDiagApiFails.shift();
  };
  if (typeof window !== 'undefined' && !window.__campusBugDiagInstalled) {
    window.__campusBugDiagInstalled = true;
    window.addEventListener('error', (ev) => {
      pushBugDiagJsError('error', ev?.message || ev?.error?.message || 'Script error', ev?.filename || '', ev?.lineno || 0, ev?.colno || 0, ev?.error?.stack || '');
    });
    window.addEventListener('unhandledrejection', (ev) => {
      const r = ev?.reason;
      const msg = (r && typeof r === 'object') ? (r.message || String(r)) : String(r || 'Unhandled rejection');
      pushBugDiagJsError('rejection', msg, '', 0, 0, (r && typeof r === 'object' && r.stack) ? r.stack : '');
    });
    // 被动监听同源 /api/* 失败状态码（不消费响应体、不记录请求体与 Query Token，覆盖虚拟社区/大地图/联机全部子模块）
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = function campusDiagFetch(input, init) {
        const reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        const reqMethod = (init && init.method) || (input && input.method) || 'GET';
        const isSameOriginApi = sanitizeDiagPath(reqUrl).startsWith('/api/');
        const p = origFetch.apply(this, arguments);
        if (!isSameOriginApi) return p;
        return p.then((resp) => {
          if (resp && !resp.ok && resp.status >= 400) {
            pushBugDiagApiFail(reqMethod, reqUrl, resp.status, '');
          }
          return resp;
        }, (err) => {
          pushBugDiagApiFail(reqMethod, reqUrl, 0, err?.message || 'NetworkError');
          throw err;
        });
      };
    }
  }

  function openModAppealPrompt(errData) {
    if (!errData || !errData.appealToken || typeof document === 'undefined') return;
    const prev = document.getElementById('mod-appeal-overlay');
    if (prev) prev.remove();
    const wrap = document.createElement('div');
    wrap.id = 'mod-appeal-overlay';
    wrap.className = 'mod-appeal-overlay';
    const card = document.createElement('div');
    card.className = 'mod-appeal-card';
    const title = document.createElement('div');
    title.className = 'mod-appeal-title';
    title.textContent = tr('审核未通过');
    const desc = document.createElement('div');
    desc.className = 'mod-appeal-desc';
    const subj = errData.appealSubject || '内容';
    const reason = errData.appealReason || '';
    desc.textContent = errData.error || `${subj}${reason ? `（${reason}）` : ''}未通过自动检测`;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'mod-appeal-input';
    input.maxLength = 120;
    input.placeholder = tr('补充说明（选填，如社团徽章含义）');
    const acts = document.createElement('div');
    acts.className = 'mod-appeal-acts';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mod-appeal-btn';
    cancelBtn.textContent = tr('返回修改');
    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'mod-appeal-btn primary';
    submitBtn.textContent = tr('提交人工审核');
    const close = () => { try { wrap.remove(); } catch {} };
    cancelBtn.addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = tr('提交中…');
      try {
        const res = await fetch('/api/moderation/appeal', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-Campus': '1' },
          body: JSON.stringify({ appealToken: errData.appealToken, userReason: input.value.trim() }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || `提交失败（${res.status}）`);
        close();
        showBanner(j.duplicate ? '已提交过人工审核，请等待管理员处理' : '已提交人工审核，管理员通过后即可生效');
      } catch (e) {
        submitBtn.disabled = false;
        submitBtn.textContent = tr('提交人工审核');
        showBanner(e.message || '提交人工审核失败');
      }
    });
    acts.append(cancelBtn, submitBtn);
    card.append(title, desc, input, acts);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
  }

  const api = (urlPath, body, method) => {
    const reqMethod = method || (body !== undefined ? 'POST' : 'GET');
    return fetch(urlPath, {
      method: reqMethod,
      credentials: 'same-origin',
      headers: body !== undefined || (method && method !== 'GET')
        ? { 'Content-Type': 'application/json', 'X-Campus': '1' }
        : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        pushBugDiagApiFail(reqMethod, urlPath, r.status, j.error || `HTTP ${r.status}`);
        if (j && j.canAppeal && j.appealToken) {
          openModAppealPrompt(j);
        }
        const err = new Error(tr(j.error || (`出错了（${r.status}）`)));
        err.status = r.status;
        err.data = j;
        throw err;
      }
      return j;
    });
  };

  let modalOpen = false;
  let activeModalKind = '';
  let keybindCaptureHandler = null;
  let modalCleanups = [];
  function onModalCleanup(fn) {
    if (typeof fn === 'function') modalCleanups.push(fn);
  }
  function runModalCleanups() {
    const fns = modalCleanups;
    modalCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }
  let settingsDropdownCleanups = [];
  function onSettingsCleanup(fn) {
    if (typeof fn === 'function') settingsDropdownCleanups.push(fn);
  }
  function runSettingsCleanups() {
    const fns = settingsDropdownCleanups;
    settingsDropdownCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }

  let profileBladeCleanups = [];
  function onProfileBladeCleanup(fn) {
    if (typeof fn === 'function') profileBladeCleanups.push(fn);
  }
  function runProfileBladeCleanups() {
    const fns = profileBladeCleanups;
    profileBladeCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }

  // ---- 右侧竖条抽页栈引擎（仅个人 + 好友 2 种右侧抽页，与左侧社区共 3 种并列框，永不挤掉已有框） ----
  // 桌面/横屏：个人与好友从最右边向左排；在社区内打开自动挤压社区占位，若已打开再进社区则社区放在最左边
  // 手机竖屏：每次单页展示 + 顶部分页栏（个人 | 好友 | 社区 | ×）
  const BLADE_IDS = ['profile', 'friends'];
  let openBlades = []; // [0]=最右侧抽页, [1]=次右抽页
  const bladeRefreshHooks = { profile: null, friends: null };
  const bladeCleanupHooks = {
    profile: () => runProfileBladeCleanups(),
    friends: () => {
      if (friendsPanelTimer) { clearInterval(friendsPanelTimer); friendsPanelTimer = null; }
      friendsPanelOpen = false;
    },
  };

  function isSinglePageBladeMode() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    return vw < 640 || (vw <= 720 && vh > vw);
  }
  function getMaxVisibleBlades() {
    if (isSinglePageBladeMode()) return 1;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const vcOpen = typeof isForumOpen === 'function' ? isForumOpen() : false;
    // 手机横屏短视口在社区内最多并排 1 条宽适抽页，杜绝 3 栏硬挤碎
    if (vcOpen && vh <= 460 && vw < 920) return 1;
    return 2;
  }
  const isBladeOpen = (id) => openBlades.includes(id);
  const hasAnyBladeOpen = () => openBlades.length > 0;
  // 桌面/横屏打开好友或个人抽页时不锁定 3D 校园漫游（允许自由移动，且点抽页外或开始移动即自动关闭）；仅手机单页全遮罩态拦截背后操作
  const isBladeBlockingCampus = () => openBlades.length > 0 && isSinglePageBladeMode();
  const isSettingsOpen = () => !!(settingsDropdown && settingsDropdown.classList.contains('open'));

  function computeVcBladeWidth(vw) {
    if (vw >= 1440) return 324;
    if (vw >= 1120) return 292;
    if (vw >= 900) return 266;
    const vh = window.innerHeight || 800;
    if (vh <= 460) return Math.min(296, Math.floor(vw * 0.36));
    return Math.min(248, Math.floor(vw * 0.295));
  }

  function syncBladeStackDOM() {
    const max = getMaxVisibleBlades();
    while (openBlades.length > max) {
      const evicted = openBlades.shift();
      try { bladeCleanupHooks[evicted]?.(); } catch {}
    }
    const anyOpen = openBlades.length > 0;
    const single = isSinglePageBladeMode();
    const shooterLobbyOpen = Boolean(
      typeof window !== 'undefined' &&
      window.__campusShooter &&
      (window.__campusShooter.mode === 'lobby' || window.__campusShooter.mode === 'room')
    );
    const vcOpen = (typeof isForumOpen === 'function' ? isForumOpen() : false) || shooterLobbyOpen;

    if (bladeStackEl) {
      bladeStackEl.hidden = !anyOpen;
      bladeStackEl.classList.toggle('open', anyOpen);
      bladeStackEl.classList.toggle('single-mode', single);
      bladeStackEl.classList.toggle('multi-mode', !single);
      bladeStackEl.classList.toggle('with-vc', vcOpen && !single);
      bladeStackEl.dataset.count = String(openBlades.length);
    }
    document.body.classList.toggle('blade-open', anyOpen);
    document.body.classList.toggle('blade-single-open', anyOpen && single);
    document.body.classList.toggle('blade-count-1', anyOpen && !single && openBlades.length === 1);
    document.body.classList.toggle('blade-count-2', anyOpen && !single && openBlades.length === 2);

    // 桌面/横屏下与虚拟社区并列：动态计算右侧占位宽度并挤压左侧社区（3D 舞台 ResizeObserver 自动重算）
    const vw = window.innerWidth || 1280;
    let reservePx = 0;
    let vcAvailW = vw;
    if (vcOpen && !single && openBlades.length > 0) {
      const bw = computeVcBladeWidth(vw);
      reservePx = openBlades.length * bw + (openBlades.length - 1) * 2 + 2;
      vcAvailW = Math.max(260, vw - reservePx);
      document.documentElement.style.setProperty('--vc-blade-w', `${bw}px`);
      document.documentElement.style.setProperty('--vc-blade-reserve', `${reservePx}px`);
    } else {
      document.documentElement.style.setProperty('--vc-blade-reserve', '0px');
    }
    document.body.classList.toggle('vc-squeezed-med', vcOpen && !single && openBlades.length > 0 && vcAvailW < 920 && vcAvailW >= 580);
    document.body.classList.toggle('vc-squeezed-compact', vcOpen && !single && openBlades.length > 0 && vcAvailW < 580);

    for (const id of BLADE_IDS) {
      const idx = openBlades.indexOf(id);
      const node = bladeEls[id];
      if (!node) continue;
      node.hidden = idx < 0;
      node.classList.toggle('open', idx >= 0);
      if (idx >= 0) node.style.order = String(idx);
    }

    if (bladePagerEl) {
      bladePagerEl.querySelectorAll('.blade-pager-tab[data-blade]').forEach((tab) => {
        const bid = tab.dataset.blade;
        const on = bid === 'community' ? (vcOpen && !anyOpen) : isBladeOpen(bid);
        tab.classList.toggle('on', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    friendsPanelOpen = isBladeOpen('friends');
    syncDockActive();
  }

  function openBlade(id, opts = {}) {
    if (!BLADE_IDS.includes(id) || !bladeStackEl) return;
    closeSettingsDropdown();
    closeLangDropdown();
    if (actionTrayOpen) setActionTrayOpen(false);
    if (clearMovementKeys) clearMovementKeys();
    const max = getMaxVisibleBlades();
    if (!openBlades.includes(id)) {
      if (max === 1) {
        const prevs = [...openBlades];
        openBlades = [id];
        for (const prev of prevs) {
          try { bladeCleanupHooks[prev]?.(); } catch {}
        }
      } else {
        openBlades.push(id);
      }
    }
    syncBladeStackDOM();
    if (!opts.skipRefresh && typeof bladeRefreshHooks[id] === 'function') {
      bladeRefreshHooks[id](opts);
    }
  }

  function closeBlade(id) {
    const idx = openBlades.indexOf(id);
    if (idx < 0) return;
    openBlades.splice(idx, 1);
    try { bladeCleanupHooks[id]?.(); } catch {}
    syncBladeStackDOM();
  }

  function toggleBlade(id, opts = {}) {
    if (isBladeOpen(id)) closeBlade(id);
    else openBlade(id, opts);
  }

  function closeAllBlades() {
    if (!openBlades.length) return;
    const prevs = [...openBlades];
    openBlades = [];
    for (const id of prevs) {
      try { bladeCleanupHooks[id]?.(); } catch {}
    }
    syncBladeStackDOM();
  }

  function closeTopmostBlade() {
    if (!openBlades.length) return false;
    const topId = openBlades[openBlades.length - 1];
    closeBlade(topId);
    return true;
  }

  if (bladeStackEl) {
    for (const node of Object.values(bladeEls)) {
      if (!node) continue;
      node.addEventListener('pointerdown', (e) => e.stopPropagation());
      node.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    }
    if (bladePagerEl) {
      bladePagerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
      bladePagerEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      bladePagerEl.querySelectorAll('.blade-pager-tab[data-blade]').forEach((tab) => {
        tab.onclick = () => {
          const bid = tab.dataset.blade;
          if (bid === 'profile') showProfile();
          else if (bid === 'friends') openFriendsPanel();
          else if (bid === 'community') {
            closeAllBlades();
            if (!isForumOpen()) openForumDrawerSafe({ mode: 'study' });
          }
        };
      });
    }
    if (bladePagerCloseEl) {
      bladePagerCloseEl.onclick = () => closeAllBlades();
    }
    if (bladeScrimEl) {
      bladeScrimEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        closeAllBlades();
      });
    }
    // 好友/个人抽页打开时：只要点击抽页外部（3D 场景/空白区等）即自动关闭，且不拦截后续自由移动/滚轮拖视角
    document.addEventListener('pointerdown', (e) => {
      if (!openBlades.length || modalOpen) return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('#blade-stack .blade-card, #blade-scrim, #hud-dock, .vc-rail, .sh-vc-rail, #post_ui')) return;
      closeAllBlades();
    }, true);
    bladeStackEl.querySelectorAll('[data-close-blade]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        closeBlade(btn.dataset.closeBlade);
      };
    });
    window.addEventListener('resize', () => {
      if (hasAnyBladeOpen() || isForumOpen()) syncBladeStackDOM();
    });
  }

  function syncCamPillsUI() {
    const curVm = getViewMode ? getViewMode() : settings.viewMode;
    const curPr = getProjection ? getProjection() : settings.projection;
    const curCm = getClickMove ? !!getClickMove() : !!settings.clickMove;
    const curPwr = getPowerSave ? !!getPowerSave() : !!settings.powerSave;
    if (pillViewMode) {
      pillViewMode.dataset.state = (curVm === 'fp' || curVm === 'first_person') ? 'right' : 'left';
    }
    if (pillProjection) {
      pillProjection.dataset.state = curPr === 'persp' ? 'right' : 'left';
    }
    if (pillClickMove) {
      pillClickMove.dataset.state = curCm ? 'right' : 'left';
    }
    if (pillPowerSave) {
      pillPowerSave.dataset.state = curPwr ? 'right' : 'left';
    }
    if (pillUiVisible) {
      pillUiVisible.dataset.state = photoModeActive ? 'right' : 'left';
    }
    if (btnPhotoDockEl) {
      btnPhotoDockEl.classList.toggle('active', photoModeActive);
      btnPhotoDockEl.setAttribute('aria-pressed', photoModeActive ? 'true' : 'false');
    }
  }

  function setPhotoMode(on) {
    const next = !!on;
    if (next === photoModeActive) {
      syncCamPillsUI();
      return;
    }
    photoModeActive = next;
    document.body.classList.toggle('photo-mode', photoModeActive);
    if (photoModeActive) {
      _photoModeEnteredAt = performance.now();
      if (player && typeof player.clearMoveGoal === 'function') player.clearMoveGoal();
      closeSettingsDropdown();
      closeAllBlades();
      closePlayerContextMenu();
      setActionTrayOpen(false);
      setChatOpen(false);
    }
    syncCamPillsUI();
  }
  let settingsClosedAtPointerMs = 0;
  function closeSettingsDropdown() {
    if (settingsDropdown && settingsDropdown.classList.contains('open')) {
      window.__campusDropdownDismissMs = performance.now();
      runSettingsCleanups();
      settingsDropdown.classList.remove('open');
      if (btnSettings) btnSettings.setAttribute('aria-expanded', 'false');
      syncDockActive();
    }
  }
  function closeCamDropdown() {
    closeSettingsDropdown();
  }
  function closeLangDropdown() {
    if (langDropdown && langDropdown.classList.contains('open')) {
      window.__campusDropdownDismissMs = performance.now();
      langDropdown.classList.remove('open');
      if (btnLang) btnLang.setAttribute('aria-expanded', 'false');
      syncDockActive();
    }
  }
  function syncLangUI() {
    const cur = getLang();
    const meta = LANG_META[cur] || LANG_META.zh;
    if (dockLangCodeEl) dockLangCodeEl.textContent = meta.code;
    if (langDropdown) {
      langDropdown.querySelectorAll('.lang-opt[data-lang]').forEach((opt) => {
        const active = opt.dataset.lang === cur;
        opt.classList.toggle('active', active);
        opt.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }
  }
  function saveAccountLangToServer(lang) {
    if (isGuestMode() || !hasServerSession || !apiAvailable) return;
    if (me) me.lang = lang;
    try {
      fetch('/api/lang', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify({ lang }),
      }).catch(() => {});
    } catch {}
  }
  function applyAccountLang(userObj) {
    if (!userObj || isGuestMode()) return;
    const srvLang = normalizeLang(userObj.lang);
    if (srvLang) {
      setLang(srvLang, { fromServer: true });
      syncLangUI();
    } else {
      // 首次支持账号语言的老账号：将当前浏览器所选语言同步写入账号档案
      saveAccountLangToServer(getLang());
    }
  }
  function switchCampusLang(nextLang, opts = {}) {
    const norm = normalizeLang(nextLang) || 'zh';
    setLang(norm, opts);
    syncLangUI();
    if (!opts.fromServer) {
      saveAccountLangToServer(norm);
    }
    if (!opts.silent) {
      trackFeature('ui_lang_switch');
      const meta = LANG_META[norm] || LANG_META.zh;
      showBanner(`语言已切换 · ${meta.label}`);
    }
  }
  function syncDockActive() {
    const setOpen = isSettingsOpen();
    const profOpen = isBladeOpen('profile');
    const frOpen = isBladeOpen('friends');
    const langOpen = !!(langDropdown && langDropdown.classList.contains('open'));
    if (btnProfile) btnProfile.classList.toggle('active', profOpen || (modalOpen && activeModalKind === 'profile'));
    if (btnSettings) btnSettings.classList.toggle('active', setOpen || (modalOpen && activeModalKind === 'settings'));
    if (btnBugReport) btnBugReport.classList.toggle('active', modalOpen && activeModalKind === 'bug');
    if (hudOnlineEl) hudOnlineEl.classList.toggle('active', frOpen);
    if (btnForum) btnForum.classList.toggle('active', isForumOpen());
    if (btnXiaoxiao) btnXiaoxiao.classList.toggle('active', isXiaoxiaoOpen());
    if (btnLang) btnLang.classList.toggle('active', langOpen);
    if (hudDockEl) hudDockEl.classList.toggle('dd-open', setOpen || langOpen);
    document.body.classList.toggle('settings-open', setOpen);
    syncCamPillsUI();
  }
  function openModal(buildFn, kind = '') {
    closeXiaoxiaoChat();
    closeLangDropdown();
    runModalCleanups();
    uiCard.className = 'card';
    uiCard.textContent = '';
    buildFn(uiCard);
    uiOverlay.classList.add('show');
    document.body.classList.add('modal-open');
    modalOpen = true;
    activeModalKind = kind;
    syncDockActive();
    if (clearMovementKeys) clearMovementKeys();
  }
  function closeModal() {
    runModalCleanups();
    uiOverlay.classList.remove('show');
    document.body.classList.remove('modal-open');
    modalOpen = false;
    activeModalKind = '';
    syncDockActive();
  }
  uiOverlay.addEventListener('pointerdown', (e) => {
    if (e.target === uiOverlay) closeModal();
  });

  function headerEl(title) {
    const h = el('h3');
    h.appendChild(el('span', null, title));
    const x = el('button', null, '×');
    x.type = 'button';
    x.setAttribute('aria-label', '关闭');
    x.onclick = closeModal;
    h.appendChild(x);
    return h;
  }

  // ---- 校徽白色像素剪影（统一走根路径 /assets/processed/buaa-logo.png，兼容 / 与 /demo3d/） ----
  const logoImg = new Image();
  logoImg.src = '/assets/processed/buaa-logo.png';
  function logoCanvas() {
    const c = mkCanvas(120, 26);
    c.style.aspectRatio = '120/26';
    const draw = () => {
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 120, 26);
      g.drawImage(logoImg, 0, 0, 120, 26);
      const d = g.getImageData(0, 0, 120, 26);
      const a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const lum = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
        const al = lum > 0.93 ? 0 : lum > 0.75 ? 140 : 255;
        a[i] = a[i + 1] = a[i + 2] = 255;
        a[i + 3] = al;
      }
      g.putImageData(d, 0, 0);
    };
    if (logoImg.complete && logoImg.naturalWidth) draw();
    else logoImg.addEventListener('load', draw, { once: true });
    return c;
  }

  function copyIcon(ok) {
    const c = mkCanvas(12, 12);
    const g = c.getContext('2d');
    const K = ok ? '#74f0b4' : '#72dcff';
    g.fillStyle = K;
    if (!ok) {
      g.fillRect(4, 1, 7, 1); g.fillRect(4, 1, 1, 7); g.fillRect(10, 1, 1, 7); g.fillRect(4, 7, 7, 1);
      g.fillRect(1, 4, 7, 1); g.fillRect(1, 4, 1, 7); g.fillRect(7, 8, 1, 3); g.fillRect(1, 10, 7, 1);
      g.fillStyle = '#0f2736'; g.fillRect(2, 5, 5, 5);
      g.fillStyle = K; g.fillRect(2, 5, 5, 1); g.fillRect(2, 5, 1, 5); g.fillRect(2, 9, 5, 1); g.fillRect(6, 5, 1, 5);
    } else {
      for (const [x, y] of [[1, 6], [2, 7], [3, 8], [4, 7], [5, 6], [6, 5], [7, 4], [8, 3], [9, 2]]) g.fillRect(x, y, 1, 2);
    }
    c.className = 'cpi';
    return c;
  }

  function barcodeEl(seed) {
    const b = el('div', 'bc');
    let h = 0;
    for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < 54; i++) {
      h = (h * 1664525 + 1013904223) >>> 0;
      const bar = el('i');
      bar.style.width = `${0.3 + ((h >> 28) % 4) * 0.25}cqw`;
      bar.style.marginRight = `${0.25 + ((h >> 24) & 3) * 0.25}cqw`;
      b.appendChild(bar);
    }
    return b;
  }

  function matchOutfitPresetId(outfit) {
    if (!outfit) return OUTFIT_PRESETS[0].id;
    if (typeof outfit.hdCharId === 'number' && OUTFIT_PRESETS[outfit.hdCharId]) {
      return OUTFIT_PRESETS[outfit.hdCharId].id;
    }
    const hit = OUTFIT_PRESETS.find((p) =>
      p.cfg.hairStyle === outfit.hairStyle
      && String(p.cfg.shirtColor).toLowerCase() === String(outfit.shirtColor).toLowerCase()
      && String(p.cfg.pantsColor).toLowerCase() === String(outfit.pantsColor).toLowerCase()
    );
    return hit ? hit.id : OUTFIT_PRESETS[0].id;
  }

  // ---- 共享离屏 3D 证件照棚拍机（直接拍摄当前 3D 立方体小人模型胸部以上正脸，仅占 1 个轻量 WebGL 上下文） ----
  let _idPhotoStudio = null;
  function getIdPhotoStudio() {
    if (_idPhotoStudio) return _idPhotoStudio;
    try {
      const W = 180;
      const H = 240;
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const hemi = new THREE.HemisphereLight(0xffffff, 0xd8e2ec, 1.48);
      const key = new THREE.DirectionalLight(0xfffaf0, 1.12);
      key.position.set(1.6, 2.8, 4.4);
      const rim = new THREE.DirectionalLight(0xb8d4f8, 0.42);
      rim.position.set(-2.4, 1.8, -1.8);
      scene.add(hemi, key, rim);

      const human = createPixelHuman3D({ ...DEFAULT_OUTFIT, previewMode: true });
      resetNeutralPose(human.userData.limbs);
      scene.add(human);

      // 85mm 棚拍人像长焦视场：精准裁切至角色胸部以上（y = 0.81m..1.84m），完整保留发顶/帽饰、肩领与胸标
      const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 20);
      cam.position.set(0, 1.34, 2.66);
      cam.lookAt(0, 1.32, 0);
      cam.updateProjectionMatrix();

      _idPhotoStudio = { W, H, renderer, scene, human, cam };
      return _idPhotoStudio;
    } catch {
      return null;
    }
  }

  function renderAvatarPresetCanvas(preset, outfit = currentOutfit, width = 180, height = 240) {
    const spec = preset && preset.bgTop ? preset : AVATAR_PRESETS[0];
    const c = mkCanvas(width, height);
    const g = c.getContext('2d');
    if (!g) return c;

    // 证件照柔光渐变底幕 + 背后中心棚拍微光晕
    const grad = g.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, spec.bgTop || '#c8def6');
    grad.addColorStop(1, spec.bgBot || '#9ebfe6');
    g.fillStyle = grad;
    g.fillRect(0, 0, width, height);

    const glow = g.createRadialGradient(
      width * 0.5, height * 0.42, width * 0.06,
      width * 0.5, height * 0.44, width * 0.68
    );
    glow.addColorStop(0, 'rgba(255,255,255,0.28)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, width, height);

    const studio = getIdPhotoStudio();
    if (studio) {
      const fullCfg = resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(outfit));
      applyPixelHumanOutfit(studio.human, fullCfg);
      resetNeutralPose(studio.human.userData.limbs);
      studio.human.rotation.set(0, 0, 0);
      studio.renderer.render(studio.scene, studio.cam);
      g.imageSmoothingEnabled = true;
      g.drawImage(studio.renderer.domElement, 0, 0, studio.W, studio.H, 0, 0, width, height);
    }
    return c;
  }

  function avatarPresetToPng(preset, outfit = currentOutfit) {
    const src = renderAvatarPresetCanvas(preset, outfit, 180, 240);
    return src.toDataURL('image/png');
  }

  function applyOutfitToPreviewHuman(human, outfit) {
    applyPixelHumanOutfit(human, outfit);
  }

  // ---- 独立 3D 立体小人展示台 ----
  function mount3DHumanPreview(container, initialOutfit, opts = {}) {
    const startYaw = opts.startYaw ?? 0.34;
    const rotSpeed = opts.rotSpeed ?? 0.62;
    const walkSpeed = opts.walkSpeed ?? 2.5;
    const walkAmp = opts.walkAmp ?? 0.15;
    const registerCleanup = typeof opts.onCleanup === 'function' ? opts.onCleanup : onModalCleanup;
    let outfitRef = { ...DEFAULT_OUTFIT, ...(initialOutfit || {}) };

    const mount2DFallback = () => {
      const cv = mkCanvas(CW, CH);
      cv.className = 'fig-2d-fallback';
      container.appendChild(cv);
      let sheet = encodeOutfitToSkinCanvas(outfitRef);
      let tick = 0;
      const draw = () => {
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, CW, CH);
        const fr = [0, 1, 0, 3][tick & 3];
        g.drawImage(sheet, fr * CW, 0, CW, CH, 0, 0, CW, CH);
      };
      draw();
      const tm = setInterval(() => { tick++; draw(); }, 220);
      registerCleanup(() => clearInterval(tm));
      return {
        setOutfit(next) {
          outfitRef = { ...DEFAULT_OUTFIT, ...(next || {}) };
          sheet = encodeOutfitToSkinCanvas(outfitRef);
          draw();
        },
      };
    };

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'default' });
    } catch {
      return mount2DFallback();
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'fig-3d-canvas';
    container.appendChild(renderer.domElement);

    const pvScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf0fbff, 0x264e68, 1.38);
    const keyLight = new THREE.DirectionalLight(0xfff8ec, 1.32);
    keyLight.position.set(2.4, 3.9, 3.4);
    const rimLight = new THREE.DirectionalLight(0x7be0ff, 0.72);
    rimLight.position.set(-2.6, 2.2, -2.2);
    pvScene.add(hemi, keyLight, rimLight);

    // 脚下冰青聚光圆台（与游戏大厅选手展台视觉一致）
    const padGeo = new THREE.CircleGeometry(0.44, 28);
    const padMat = new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.24 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.005;
    pvScene.add(pad);

    const human = createPixelHuman3D({ ...outfitRef, previewMode: true });
    pvScene.add(human);

    const fov = 27;
    const cam = new THREE.PerspectiveCamera(fov, 0.6, 0.1, 25);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));

    let disposed = false;
    const syncSize = () => {
      if (disposed) return;
      const w = Math.max(80, Math.round(container.clientWidth || 170));
      const h = Math.max(120, Math.round(container.clientHeight || 300));
      renderer.setSize(w, h, false);
      const aspect = w / h;
      cam.aspect = aspect;
      const distY = 1.14 / tanHalf;
      const distX = 0.56 / (tanHalf * Math.max(0.38, aspect));
      const dist = Math.max(distY, distX);
      cam.position.set(0, 0.94, dist);
      cam.lookAt(0, 0.87, 0);
      cam.updateProjectionMatrix();
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (ro) ro.observe(container);

    const interactiveRotate = Boolean(opts.interactiveRotate);
    let userYaw = startYaw;
    let targetYaw = startYaw;
    let walkEnabled = true;
    let dragging = false;
    let lastX = 0;

    const onPtrDown = (e) => {
      if (!interactiveRotate) return;
      dragging = true;
      lastX = e.clientX;
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch {}
    };
    const onPtrMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      userYaw += dx * 0.015;
      targetYaw = userYaw;
    };
    const onPtrUp = (e) => {
      if (!dragging) return;
      dragging = false;
      try { renderer.domElement.releasePointerCapture(e.pointerId); } catch {}
    };
    if (interactiveRotate) {
      renderer.domElement.addEventListener('pointerdown', onPtrDown);
      renderer.domElement.addEventListener('pointermove', onPtrMove);
      renderer.domElement.addEventListener('pointerup', onPtrUp);
      renderer.domElement.addEventListener('pointercancel', onPtrUp);
    }

    const t0 = performance.now();
    let rafId = 0;
    const renderFrame = (now) => {
      if (disposed) return;
      const sec = (now - t0) * 0.001;
      if (interactiveRotate) {
        userYaw += (targetYaw - userYaw) * 0.22;
        human.rotation.y = userYaw;
      } else {
        human.rotation.y = startYaw + sec * rotSpeed;
      }
      const limbs = human.userData.limbs;
      if (limbs) {
        if (walkEnabled) {
          applyStridePose(limbs, sec * walkSpeed, walkAmp, false);
          limbs.bodyRoot.position.y = Math.abs(Math.sin(sec * walkSpeed)) * (walkAmp > 0.25 ? 0.030 : 0.018);
        } else {
          resetNeutralPose(limbs);
          limbs.bodyRoot.position.y = 0;
        }
      }
      renderer.render(pvScene, cam);
      rafId = requestAnimationFrame(renderFrame);
    };
    rafId = requestAnimationFrame(renderFrame);

    registerCleanup(() => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (interactiveRotate) {
        renderer.domElement.removeEventListener('pointerdown', onPtrDown);
        renderer.domElement.removeEventListener('pointermove', onPtrMove);
        renderer.domElement.removeEventListener('pointerup', onPtrUp);
        renderer.domElement.removeEventListener('pointercancel', onPtrUp);
      }
      if (ro) ro.disconnect();
      padGeo.dispose();
      padMat.dispose();
      if (Array.isArray(human.userData._previewOwnedGeos)) {
        for (const geo of human.userData._previewOwnedGeos) geo.dispose();
      }
      const seenMats = new Set();
      human.traverse((obj) => {
        if (obj.material && !seenMats.has(obj.material)) {
          seenMats.add(obj.material);
          if (obj.material.map && obj.material.map.userData?._mutableSkin) {
            obj.material.map.dispose();
          }
          obj.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.remove();
    });

    return {
      setOutfit(next) {
        outfitRef = resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(next));
        applyOutfitToPreviewHuman(human, outfitRef);
        if (!disposed) renderer.render(pvScene, cam);
      },
      setYaw(yaw) {
        targetYaw = Number(yaw) || 0;
        if (!interactiveRotate) userYaw = targetYaw;
      },
      setWalk(on) {
        walkEnabled = Boolean(on);
      },
    };
  }

  function encodeCompactGuestOutfit(outfit) {
    return encodeCompactWardrobeCode(wardrobeFromLegacyOutfit(outfit));
  }

  function decodeCompactGuestOutfit(code) {
    const s = String(code || '').trim();
    if (s.startsWith('w3:')) {
      const w3 = decodeCompactWardrobeCode(s);
      if (w3) return resolveCharacterCfgFromWardrobe(w3);
    }
    const m = /^o:(\d{1,2}):([0-9a-f]{0,6}):([0-9a-f]{0,6}):([0-9a-f]{0,6})$/i.exec(s);
    if (!m) return null;
    const id = Math.max(0, Math.min(CAMPUS_13_OUTFITS.length - 1, Number(m[1]) || 0));
    return resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(buildCampusOutfit(id, {
      customHairColor: m[2] ? `#${m[2].toLowerCase()}` : '',
      customShirtColor: m[3] ? `#${m[3].toLowerCase()}` : '',
      customPantsColor: m[4] ? `#${m[4].toLowerCase()}` : '',
    })));
  }

  // ---- 保存/同步 3D 分部位着装到服务器（逐槽校验所有权 + PNG v3 全站同步 + 证件照刷新） ----
  async function saveAndSyncOutfit(newOutfit) {
    const w = wardrobeFromLegacyOutfit(newOutfit);
    const nextCfg = resolveCharacterCfgFromWardrobe(w);
    if (hasServerSession && apiAvailable) {
      // 先经由服务端 /api/wardrobe/outfit 逐槽核验拥有权并持久化 JSON
      await api('/api/wardrobe/outfit', { wardrobe: w });
      currentOutfit = nextCfg;
      player.setOutfit(currentOutfit);
      if (typeof nekketsuHub?.syncCampusOutfit === 'function') {
        nekketsuHub.syncCampusOutfit(currentOutfit);
      }
      saveOutfitLocal();
      const png = encodeOutfitToSkinCanvas(currentOutfit).toDataURL('image/png');
      const r = await api('/api/skin', { skin: png });
      if (r.user) me = { ...r.user };
      try {
        const avPng = avatarPresetToPng(getSelectedAvatarPreset(), currentOutfit);
        const ar = await api('/api/avatar', { avatar: avPng });
        if (ar && ar.user) me = { ...ar.user };
      } catch {}
      online.skinChanged();
    } else {
      currentOutfit = nextCfg;
      player.setOutfit(currentOutfit);
      if (typeof nekketsuHub?.syncCampusOutfit === 'function') {
        nekketsuHub.syncCampusOutfit(currentOutfit);
      }
      online.skinChanged(encodeCompactGuestOutfit(currentOutfit));
    }
  }

  async function syncServerSkin(user) {
    if (!user || !hasServerSession || !apiAvailable) return;
    try {
      if (user.skin) {
        const j = await (await fetch(`/api/skin/${user.skin}`)).json();
        if (j.skin) {
          const im = await loadImg(j.skin);
          const decoded = decodeSkinToOutfit(im);
          currentOutfit = { ...DEFAULT_OUTFIT, ...decoded };
          player.setOutfit(currentOutfit);
          saveOutfitLocal();
          return;
        }
      }
      // 服务器暂无外观时把本机当前装扮上传同步
      const png = encodeOutfitToSkinCanvas(currentOutfit).toDataURL('image/png');
      const r = await api('/api/skin', { skin: png });
      if (r.user) me = { ...r.user };
      online.skinChanged();
    } catch {}
  }

  // ---- 已登录玩家下线地点与相机视角云端+本地双备份持久化 ----
  const LOCAL_PLAYER_STATE_KEY = 'campus3d_last_state_v1';
  let lastSavedStateSig = '';
  let lastStateUploadAt = 0;

  function stateSignature(st) {
    if (!st) return '';
    const off = Array.isArray(st.camOff) ? st.camOff.map((v) => Math.round(v * 20)).join(',') : '';
    const campusTag = (st.campus === 'shahe' || st.campus === 'hangzhou' || st.campus === 'baimahu' || st.campus === 'dayuncun') ? st.campus : 'xueyuanlu';
    return [
      campusTag,
      Math.round((st.x || 0) * 4),
      Math.round((st.y || 0) * 4),
      Math.round((st.z || 0) * 4),
      Math.round((st.yaw || 0) * 20),
      st.viewMode || '',
      st.projection || '',
      st.isoYawStep || 0,
      off,
      Math.round((st.orthoZoom || 1) * 50),
    ].join('|');
  }

  function readLocalPlayerState() {
    if (isGuestMode()) return null;
    try {
      const raw = JSON.parse(scopedGetItem(LOCAL_PLAYER_STATE_KEY) || 'null');
      return raw && typeof raw === 'object' && Number.isFinite(raw.x) && Number.isFinite(raw.z) ? raw : null;
    } catch { return null; }
  }

  function persistPlayerState(force = false, useKeepalive = false) {
    if (isGuestMode() || !hasServerSession || !capturePlayerState) return null;
    if (isTeleporting && isTeleporting()) return null;
    const st = capturePlayerState();
    if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.z)) return null;
    const sig = stateSignature(st);
    const now = Date.now();
    if (!force && sig === lastSavedStateSig) return null;
    if (!force && now - lastStateUploadAt < 3500) return null;
    lastSavedStateSig = sig;
    lastStateUploadAt = now;
    scopedSetItem(LOCAL_PLAYER_STATE_KEY, JSON.stringify(st));
    if (me) me.lastState = st;
    if (!apiAvailable) return null;
    try {
      return fetch('/api/state', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: !!useKeepalive,
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify(st),
      }).catch(() => {});
    } catch {
      return null;
    }
  }

  function restoreAuthenticatedPlayerState(userObj) {
    if (!restorePlayerState || isGuestMode()) return false;
    const srvSt = userObj && userObj.lastState && Number.isFinite(userObj.lastState.x) && Number.isFinite(userObj.lastState.z)
      ? userObj.lastState
      : null;
    const locSt = readLocalPlayerState();
    let chosen = null;
    if (srvSt && locSt) {
      chosen = (Number(locSt.t) || 0) > (Number(srvSt.t) || 0) ? locSt : srvSt;
    } else {
      chosen = srvSt || locSt;
    }
    if (!chosen) {
      // 首次注册尚无历史位置：立刻保存当前位置与视角作为基线
      persistPlayerState(true, false);
      return false;
    }
    const restoreInput = _migratedDefault3dPersp
      ? { ...chosen, viewMode: 'free', projection: 'persp', camOff: chosen.projection === 'ortho' ? null : chosen.camOff }
      : chosen;
    _migratedDefault3dPersp = false;
    const ok = restorePlayerState(restoreInput);
    if (ok) {
      if (restoreInput.projection === 'ortho' || restoreInput.projection === 'persp') settings.projection = restoreInput.projection;
      if (restoreInput.viewMode === 'iso25d' || restoreInput.viewMode === 'free') settings.viewMode = restoreInput.viewMode;
      syncCamPillsUI();
      lastSavedStateSig = stateSignature(restoreInput);
      lastSentKey = '';
      if (ws && ws.readyState === 1) sendPos(false);
    }
    return ok;
  }

  // ---- 登录弹窗（密码登录 / 注册新账号 / 邮箱验证码免密登录与注册 / 邮箱找回账号与重置密码，点开不自动弹软键盘） ----
  const LOCAL_AUTOLOGIN_KEY = 'campus3d_autologin_v1';

  async function finalizeAuthSuccess(userObj, toastMsg, onAuthSuccess, opts = {}) {
    hasServerSession = true;
    me = { ...userObj };
    syncFriendRemarksFromObj(me.friendRemarks);
    applyAccountLang(me);
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    loadAuthenticatedLocalState();
    restoreAuthenticatedPlayerState(me);
    await syncServerSkin(me);
    if (me.avatar) {
      saveAvatarLocal('custom', me.avatar);
    } else if (savedAvatarPng) {
      try { me = { ...(await api('/api/avatar', { avatar: savedAvatarPng })).user }; } catch {}
    }
    nekketsuHub?.syncAuthState?.();
    online.reconnect();
    refreshFriendsState();
    if (toastMsg) showBanner(toastMsg);
    if (typeof onAuthSuccess === 'function') {
      closeModal();
      onAuthSuccess();
    } else {
      showProfile();
    }
  }

  // ---- 老账号一次性重置「登录账号 + ID（昵称）」弹窗 ----
  function showLegacyAccountResetModal(onDone = null) {
    if (isGuestMode() || !me || !me.canLegacyReset) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    openModal((c) => {
      c.classList.add('login-minimal-card');
      const curAcc = me.account || me.name || '';
      const curName = me.name || '';

      const head = el('h3');
      head.appendChild(el('span', null, '账号与 ID 升级重置（限 1 次）'));
      const xBtn = el('button', null, '×');
      xBtn.type = 'button';
      xBtn.onclick = () => {
        closeModal();
        showBanner('暂未重置，后续可随时在「系统设置 → 账号与邮箱」中使用这 1 次机会');
        if (typeof onDone === 'function') onDone();
      };
      head.appendChild(xBtn);
      c.appendChild(head);

      const note = el('div', 'legacy-reset-note', '现已区分「登录账号」与「ID（昵称）」。老账号拥有 1 次免费同时重置两者的机会，保存后即永久生效。');
      const curInfo = el('div', 'legacy-reset-cur', `当前登录账号：${curAcc} · 当前 ID：${curName}`);

      const fAcc = el('div', 'field login-field');
      fAcc.appendChild(el('label', null, '新登录账号'));
      const inpAcc = el('input');
      inpAcc.type = 'text';
      inpAcc.maxLength = 100;
      inpAcc.value = curAcc;
      inpAcc.placeholder = '支持邮箱或 3～64 位字母/数字/下划线/点/短横线';
      inpAcc.autocomplete = 'username';
      fAcc.appendChild(inpAcc);

      const fNick = el('div', 'field login-field');
      fNick.appendChild(el('label', null, '新 ID（昵称）'));
      const inpNick = el('input');
      inpNick.type = 'text';
      inpNick.maxLength = 12;
      inpNick.value = curName;
      inpNick.placeholder = '2～12 字，校园内展示（中/英/数字/下划线）';
      fNick.appendChild(inpNick);

      const msg = el('div', 'msg login-msg');
      const actRow = el('div', 'legacy-reset-actions');
      const btnSave = el('button', 'primary', '确认重置（仅此一次）');
      btnSave.type = 'button';
      const btnSkip = el('button', null, '暂不修改');
      btnSkip.type = 'button';
      actRow.append(btnSave, btnSkip);

      c.append(note, curInfo, fAcc, fNick, actRow, msg);

      const doSubmit = async () => {
        const account = inpAcc.value.trim();
        const name = inpNick.value.trim();
        if (!account) { msg.style.color = '#ff8b85'; msg.textContent = '请输入登录账号'; inpAcc.focus(); return; }
        if (account.toLowerCase() !== curAcc.toLowerCase() && !/^[A-Za-z0-9_.-]{3,20}$/.test(account)) {
          msg.style.color = '#ff8b85';
          msg.textContent = '新登录账号需为 3～20 位字母、数字、下划线、点或短横线';
          inpAcc.focus();
          return;
        }
        if (!name || !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(name)) {
          msg.style.color = '#ff8b85';
          msg.textContent = 'ID（昵称）需为 2～12 个字，只能用中文、字母、数字、下划线';
          inpNick.focus();
          return;
        }
        btnSave.disabled = true;
        btnSkip.disabled = true;
        msg.style.color = '#98cde2';
        msg.textContent = '正在保存新的登录账号与 ID…';
        try {
          const r = await api('/api/account/legacy-reset', { account, name });
          if (r && r.user) {
            me = { ...r.user };
            syncProfileBtnTip();
            nekketsuHub?.syncAuthState?.();
            online.reconnect();
            refreshFriendsState();
            if (r.namePending) {
              showBanner(`登录账号已重置为 ${me.account}，新 ID「${r.pendingName}」已提交审核，通过后自动生效`);
            } else {
              showBanner(`重置成功！登录账号：${me.account} · ID（昵称）：${me.name}`);
            }
            if (typeof onDone === 'function') {
              closeModal();
              onDone();
            } else {
              showProfile();
            }
          }
        } catch (e) {
          msg.style.color = '#ff8b85';
          msg.textContent = e.message || '重置失败';
          btnSave.disabled = false;
          btnSkip.disabled = false;
        }
      };

      btnSave.onclick = () => doSubmit();
      btnSkip.onclick = () => {
        showBanner('已保留当前账号与 ID，后续可随时在「系统设置」中重置（剩 1 次）');
        if (typeof onDone === 'function') {
          closeModal();
          onDone();
        } else {
          showProfile();
        }
      };
      for (const inp of [inpAcc, inpNick]) {
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); doSubmit(); }
        });
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }
    }, 'profile');
  }

  function createCodeSendHelper(btn, getEmailPayload, msgEl, opts = {}) {
    let cdLeft = 0;
    let cdTimer = null;
    const stop = () => { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } };
    const startCooldown = (sec, suffix = '后重发', endTxt = '重新获取') => {
      cdLeft = Math.max(1, Math.round(sec));
      btn.disabled = true;
      btn.textContent = `${cdLeft}s ${suffix}`;
      stop();
      cdTimer = setInterval(() => {
        if (!document.body.contains(btn)) { stop(); return; }
        cdLeft -= 1;
        if (cdLeft <= 0) {
          stop();
          btn.disabled = false;
          btn.textContent = endTxt;
        } else {
          btn.textContent = `${cdLeft}s ${suffix}`;
        }
      }, 1000);
    };
    btn.onclick = async () => {
      if (cdLeft > 0 || btn.disabled) return;
      const payload = getEmailPayload();
      if (!payload) return;
      btn.disabled = true;
      btn.textContent = '发送中…';
      msgEl.style.color = '#98cde2';
      msgEl.textContent = '正在向邮箱发送 6 位验证码…';
      try {
        const r = await runWithAliyunCaptcha(
          (captchaVerifyParam) => api('/api/email/send', captchaVerifyParam ? { ...payload, captchaVerifyParam } : payload),
          { kind: 'email_send', lang: getLang() }
        );
        msgEl.style.color = '#8af5c0';
        msgEl.textContent = r?.isBuaa
          ? '验证码已发往你的北航邮箱（10 分钟内有效，验证通过将自动点亮认证）'
          : '验证码已发送，请查收邮件（若未收到请看垃圾箱，10 分钟内有效）';
        startCooldown(Number(r?.cooldown) || 60, '后重发', '重新获取');
      } catch (e) {
        msgEl.style.color = e?.cancelled ? '#98cde2' : '#ff8b85';
        msgEl.textContent = e.message || '发送失败';
        // 502/503 通道失败施加短退避防止连点刷爆配额与上游 SMTP
        const backoff = (e?.status === 502 || e?.status === 503) ? Math.min(15, Math.max(6, Number(e?.data?.retryAfter) || 8)) : 0;
        if (backoff > 0) {
          startCooldown(backoff, '后可重试', '获取验证码');
        } else {
          btn.disabled = false;
          btn.textContent = '获取验证码';
        }
        if (typeof opts.onSendFail === 'function') opts.onSendFail(e);
      }
    };
    return stop;
  }

  function showLogin(initMode = false, onAuthSuccess = null) {
    // mode: 'pw' | 'reg' | 'email' | 'reset'
    let mode = initMode === true ? 'reg' : (typeof initMode === 'string' && initMode ? initMode : 'pw');
    let emailNeedsNick = false;

    openModal((c) => {
      c.classList.add('login-minimal-card');

      // 1) 登录账号输入框（支持邮箱地址或常规账号，≤100位；人物不再设置自定义昵称）
      const fAccount = el('div', 'field login-field');
      const lblAccount = el('label', null, '登录账号');
      const inpAccount = el('input');
      inpAccount.type = 'text';
      inpAccount.maxLength = 100;
      inpAccount.placeholder = '输入登录账号或邮箱';
      inpAccount.autocomplete = 'username';
      fAccount.append(lblAccount, inpAccount);

      // 2) 邮箱输入框（用于邮箱验证码登录、密码找回）
      const fEmail = el('div', 'field login-field');
      const lblEmail = el('label', null, '邮箱');
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '输入 QQ / 163 / @edu.example.org 等邮箱';
      inpEmail.autocomplete = 'email';
      inpEmail.addEventListener('input', () => {
        if (emailNeedsNick) {
          emailNeedsNick = false;
          syncModeUI();
        } else if (mode === 'reg') {
          fCode.style.display = inpEmail.value.trim() ? '' : 'none';
        }
      });
      fEmail.append(lblEmail, inpEmail);

      // 3) 6 位邮箱验证码输入框 + 获取验证码按钮
      const fCode = el('div', 'field login-field');
      fCode.appendChild(el('label', null, '邮箱验证码'));
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      inpCode.autocomplete = 'one-time-code';
      const btnSendCode = el('button', 'login-send-btn', '获取验证码');
      btnSendCode.type = 'button';
      codeRow.append(inpCode, btnSendCode);
      fCode.appendChild(codeRow);

      // 4) 密码输入框（用于密码登录、注册、重置新密码、首次邮箱选填密码）
      const fPw = el('div', 'field login-field');
      const lblPw = el('label', null, '密码');
      const inpPw = el('input');
      inpPw.type = 'password';
      inpPw.maxLength = 64;
      inpPw.placeholder = '输入密码（6～64 位）';
      inpPw.autocomplete = 'current-password';
      fPw.append(lblPw, inpPw);

      const msg = el('div', 'msg login-msg');
      const btnMain = el('button', 'primary login-main-btn', '登录');
      btnMain.type = 'button';

      createCodeSendHelper(btnSendCode, () => {
        const email = inpEmail.value.trim();
        if (!email || !email.includes('@')) {
          msg.style.color = '#ff8b85';
          msg.textContent = '请先输入有效的邮箱地址';
          inpEmail.focus();
          return null;
        }
        const purpose = mode === 'reset' ? 'reset' : (mode === 'reg' ? 'register' : 'login');
        return { email, purpose };
      }, msg);

      // 第一行切换链接：邮箱验证码 · 注册新账号 · 忘记密码
      const subLinks = el('div', 'login-sub-links');
      const lnkCode = el('button', 'login-link-btn', '邮箱验证码');
      lnkCode.type = 'button';
      const lnkReg = el('button', 'login-link-btn', '注册新账号');
      lnkReg.type = 'button';
      const lnkForgot = el('button', 'login-link-btn', '忘记密码');
      lnkForgot.type = 'button';
      subLinks.append(lnkCode, lnkReg, lnkForgot);

      // 第二行极小字：可勾选「自动登录」 + 「找回账号」
      const tinyRow = el('div', 'login-tiny-row');
      const autoLabel = el('label', 'login-tiny-chk');
      const autoChk = el('input');
      autoChk.type = 'checkbox';
      autoChk.checked = localStorage.getItem(LOCAL_AUTOLOGIN_KEY) !== '0';
      autoChk.onchange = () => {
        try { localStorage.setItem(LOCAL_AUTOLOGIN_KEY, autoChk.checked ? '1' : '0'); } catch {}
      };
      autoLabel.append(autoChk, el('span', null, '自动登录'));

      const lnkRecover = el('button', 'login-tiny-btn', '找回账号');
      lnkRecover.type = 'button';
      tinyRow.append(autoLabel, lnkRecover);

      const actions = el('div', 'login-main-actions');
      actions.appendChild(btnMain);
      c.append(fEmail, fCode, fAccount, fPw, actions, subLinks, tinyRow, msg);

      const syncModeUI = () => {
        if (mode === 'reg') {
          c.insertBefore(fAccount, actions);
          c.insertBefore(fPw, actions);
          c.insertBefore(fEmail, actions);
          c.insertBefore(fCode, actions);
        } else {
          c.insertBefore(fEmail, actions);
          c.insertBefore(fCode, actions);
          c.insertBefore(fAccount, actions);
          c.insertBefore(fPw, actions);
        }
        if (mode === 'pw') {
          fEmail.style.display = 'none';
          fCode.style.display = 'none';
          fAccount.style.display = '';
          fPw.style.display = '';
          lblAccount.textContent = '登录账号';
          inpAccount.placeholder = '输入登录账号或邮箱';
          lblPw.textContent = '密码';
          inpPw.placeholder = '输入密码（6～64 位）';
          btnMain.textContent = '登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '注册新账号';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'reg') {
          fAccount.style.display = '';
          fPw.style.display = '';
          fEmail.style.display = '';
          fCode.style.display = inpEmail.value.trim() ? '' : 'none';
          lblAccount.textContent = '登录账号';
          inpAccount.placeholder = '支持邮箱或 3～64 位字母/数字/下划线/点/短横线';
          lblPw.textContent = '密码';
          inpPw.placeholder = '设置密码（6～32 位，不限格式）';
          lblEmail.textContent = '安全邮箱（选填，用于忘记密码找回）';
          inpEmail.placeholder = '选填：QQ/163/@edu.example.org（可留空）';
          btnMain.textContent = '注册并登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '返回密码登录';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'email') {
          fEmail.style.display = '';
          fCode.style.display = '';
          lblEmail.textContent = '邮箱';
          inpEmail.placeholder = '输入 QQ / 163 / @edu.example.org 等邮箱';
          if (emailNeedsNick) {
            fAccount.style.display = '';
            lblAccount.textContent = '设置登录账号';
            inpAccount.placeholder = '支持邮箱或 3～64 位字母/数字/下划线/点/短横线';
            fPw.style.display = '';
            lblPw.textContent = '设置密码（选填，下次可免验证码登录）';
            inpPw.placeholder = '选填：6～32 位密码（可留空）';
            btnMain.textContent = '创建账号并进入校园';
          } else {
            fAccount.style.display = 'none';
            fPw.style.display = 'none';
            btnMain.textContent = '验证并登录';
          }
          lnkCode.textContent = '返回密码登录';
          lnkReg.textContent = '注册新账号';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'reset') {
          fEmail.style.display = '';
          fCode.style.display = '';
          fAccount.style.display = 'none';
          fPw.style.display = '';
          lblEmail.textContent = '已绑定的邮箱';
          inpEmail.placeholder = '输入账号绑定的邮箱地址';
          lblPw.textContent = '设置新密码';
          inpPw.placeholder = '输入新密码（6～32 位，不限格式）';
          btnMain.textContent = '重置密码并找回登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '返回密码登录';
          lnkForgot.textContent = '密码登录';
        }
      };

      lnkCode.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'email' ? 'pw' : 'email';
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'email' ? '未注册邮箱验证后可直接创建账号；使用 @edu.example.org 自动点亮认证。' : '';
        syncModeUI();
      };
      lnkReg.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'reg' ? 'pw' : (mode === 'pw' ? 'reg' : 'pw');
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'reg' ? '登录账号仅用于登录，校园内默认无名，互加好友后可设置私密备注；安全邮箱选填（@edu.example.org 可秒过认证）。' : '';
        syncModeUI();
      };
      lnkForgot.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'reset' ? 'pw' : 'reset';
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'reset' ? '通过已绑定邮箱接收验证码即可重置密码并找回原账号；若未绑邮箱请联系管理员协助重置。' : '';
        syncModeUI();
      };
      lnkRecover.onclick = () => {
        emailNeedsNick = false;
        mode = 'reset';
        msg.style.color = '#98cde2';
        msg.textContent = '输入绑定过的邮箱获取验证码即可重置密码并找回原账号；未绑邮箱请联系管理员协助重置。';
        syncModeUI();
      };

      const submitAuth = async () => {
        if (mode === 'pw' || mode === 'reg') {
          const account = inpAccount.value.trim();
          const password = inpPw.value;
          const email = mode === 'reg' ? inpEmail.value.trim() : '';
          const code = mode === 'reg' ? inpCode.value.trim() : '';
          if (!account) { msg.style.color = '#ff8b85'; msg.textContent = '请先输入登录账号'; inpAccount.focus(); return; }
          if (mode === 'reg') {
            if (!isValidAccountInput(account)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '登录账号支持邮箱（100 位以内），或 3～64 位字母、数字、下划线、点或短横线';
              inpAccount.focus();
              return;
            }
          }
          if (mode === 'pw') {
            if (password.length < 6 || password.length > 64) { msg.style.color = '#ff8b85'; msg.textContent = '密码需为 6～64 位'; inpPw.focus(); return; }
          } else if (password.length < 6 || password.length > 32) {
            msg.style.color = '#ff8b85'; msg.textContent = '密码需为 6～32 位（不限格式）'; inpPw.focus(); return;
          }
          if (mode === 'reg' && email) {
            if (!email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入有效的邮箱地址（或留空不填）'; inpEmail.focus(); return; }
            if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请先点击「获取验证码」并输入 6 位数字验证码（或清空邮箱直接注册）'; inpCode.focus(); return; }
          }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = mode === 'reg' ? '正在注册…' : '正在登录…';
          try {
            const payload = mode === 'reg'
              ? (email ? { account, password, email, code, lang: getLang() } : { account, password, lang: getLang() })
              : { account, password };
            const r = await runWithAliyunCaptcha(
              (captchaVerifyParam) => api(mode === 'reg' ? '/api/register' : '/api/login', captchaVerifyParam ? { ...payload, captchaVerifyParam } : payload),
              { kind: mode === 'reg' ? 'register' : 'login', lang: getLang() }
            );
            if (r && r.user) {
              const vTip = r.autoVerified ? '（已自动点亮北航身份认证）' : '';
              await finalizeAuthSuccess(
                r.user,
                mode === 'reg' ? `注册成功，欢迎来到北航！${vTip}` : `欢迎回来！`,
                onAuthSuccess
              );
            }
          } catch (e) {
            msg.style.color = e?.cancelled ? '#98cde2' : '#ff8b85';
            msg.textContent = e.message || '操作失败';
            btnMain.disabled = false;
          }
          return;
        }

        if (mode === 'email') {
          const email = inpEmail.value.trim();
          const code = inpCode.value.trim();
          const account = emailNeedsNick ? inpAccount.value.trim() : '';
          const password = emailNeedsNick ? inpPw.value : '';
          if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请先输入有效的邮箱地址'; inpEmail.focus(); return; }
          if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字邮箱验证码'; inpCode.focus(); return; }
          if (emailNeedsNick) {
            if (!account || !isValidAccountInput(account)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '请设置登录账号（支持邮箱，或 3～64 位字母/数字/下划线/点/短横线）';
              inpAccount.focus();
              return;
            }
            if (password && (password.length < 6 || password.length > 32)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '选填密码需为 6～32 位（或直接留空）';
              inpPw.focus();
              return;
            }
          }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = '正在核验验证码…';
          try {
            const r = await api('/api/email/login', { email, code, account, password, lang: getLang() });
            if (r && r.needRegister) {
              emailNeedsNick = true;
              if (!inpAccount.value.trim()) inpAccount.value = email;
              btnMain.disabled = false;
              syncModeUI();
              msg.style.color = '#8af5c0';
              msg.textContent = r.isBuaa
                ? '验证码正确！检测到北航邮箱，请设置登录账号（创建后自动点亮已认证）'
                : '验证码正确！该邮箱首次登录，请设置登录账号完成创建';
              return;
            }
            if (r && r.user) {
              const vTip = r.autoVerified ? '（已自动点亮北航身份认证）' : '';
              await finalizeAuthSuccess(
                r.user,
                r.registered ? `欢迎来到北航！${vTip}` : `欢迎回来！${vTip}`,
                onAuthSuccess
              );
            }
          } catch (e) {
            msg.style.color = '#ff8b85';
            msg.textContent = e.message || '验证失败';
            btnMain.disabled = false;
          }
          return;
        }

        if (mode === 'reset') {
          const email = inpEmail.value.trim();
          const code = inpCode.value.trim();
          const password = inpPw.value;
          if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入已绑定的邮箱地址'; inpEmail.focus(); return; }
          if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字邮箱验证码'; inpCode.focus(); return; }
          if (password.length < 6 || password.length > 32) { msg.style.color = '#ff8b85'; msg.textContent = '新密码需为 6～32 位（不限格式）'; inpPw.focus(); return; }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = '正在重置密码…';
          try {
            const r = await api('/api/email/reset', { email, code, password });
            if (r && r.user) {
              const accTxt = r.user.account || '原账号';
              await finalizeAuthSuccess(
                r.user,
                `已找回账号「${accTxt}」并更新密码！`,
                onAuthSuccess
              );
            }
          } catch (e) {
            msg.style.color = '#ff8b85';
            msg.textContent = e.message || '重置失败';
            btnMain.disabled = false;
          }
        }
      };

      btnMain.onclick = () => submitAuth();
      for (const inp of [inpEmail, inpCode, inpAccount, inpPw]) {
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); submitAuth(); }
        });
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      syncModeUI();
    }, 'profile');
  }

  function requireAuth(reasonMsg, onAuthed = null) {
    if (!isGuestMode()) {
      if (typeof onAuthed === 'function') onAuthed();
      return true;
    }
    if (reasonMsg) showBanner(reasonMsg);
    showLogin(false, onAuthed);
    return false;
  }

  // ---- 已登录账号绑定 / 更换邮箱弹窗（支持 QQ / 163 / 北航邮箱，支持后续验证码登录与找回密码） ----
  function showEmailBindModal(fromSettings = true) {
    if (isGuestMode()) {
      requireAuth('请先注册或登录账号后再绑定邮箱');
      return;
    }
    openModal((c) => {
      c.appendChild(headerEl(me.emailBound ? '更换绑定邮箱' : '绑定安全邮箱'));
      c.appendChild(el('div', 'meta',
        (me.email ? `当前已绑定：${me.email}。` : '绑定邮箱后可使用「邮箱验证码」快捷登录，忘记密码时也可随时通过邮箱找回。')
        + '若填写 @edu.example.org 北航邮箱还将自动点亮校园卡「已认证」标志！'
      ));

      const fEmail = el('div', 'field login-field');
      fEmail.appendChild(el('label', null, '邮箱地址'));
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '输入 QQ / 163 / @edu.example.org 等邮箱';
      fEmail.appendChild(inpEmail);

      const fCode = el('div', 'field login-field');
      fCode.appendChild(el('label', null, '邮箱验证码'));
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      const btnSend = el('button', 'login-send-btn', '获取验证码');
      btnSend.type = 'button';
      codeRow.append(inpCode, btnSend);
      fCode.appendChild(codeRow);

      for (const inp of [inpEmail, inpCode]) {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      const msg = el('div', 'msg');
      createCodeSendHelper(btnSend, () => {
        const email = inpEmail.value.trim();
        if (!email || !email.includes('@')) {
          msg.style.color = '#ff8b85';
          msg.textContent = '请输入有效的邮箱地址';
          inpEmail.focus();
          return null;
        }
        return { email, purpose: 'bind' };
      }, msg);

      const go = el('button', 'primary', '确认绑定');
      go.type = 'button';
      go.onclick = async () => {
        const email = inpEmail.value.trim();
        const code = inpCode.value.trim();
        if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入有效的邮箱地址'; return; }
        if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字验证码'; return; }
        go.disabled = true;
        msg.style.color = '#98cde2';
        msg.textContent = '正在核验绑定…';
        try {
          const r = await api('/api/email/bind', { email, code });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner(r?.autoVerified ? '邮箱绑定成功，已自动点亮北航身份认证！' : '安全邮箱绑定成功！');
          if (fromSettings) showSettings(false);
          else showProfile();
        } catch (e) {
          msg.style.color = '#ff8b85';
          msg.textContent = e.message || '绑定失败';
          go.disabled = false;
        }
      };

      const backBtn = el('button', null, fromSettings ? '返回系统设置' : '返回学生卡');
      backBtn.type = 'button';
      backBtn.onclick = () => (fromSettings ? showSettings(false) : showProfile());

      const actions = el('div', 'pf-actions');
      actions.append(go, backBtn);
      c.append(fEmail, fCode, actions, msg);
    }, fromSettings ? 'settings' : 'profile');
  }

  // ---- 学生/校友身份认证弹窗（支持「🎓 北航邮箱秒认证」与「📷 截图人工审核」双通道） ----
  function showVerif() {
    if (isGuestMode()) {
      requireAuth('未注册游客无法提交身份认证，请先注册或登录');
      return;
    }
    openModal((c) => {
      c.appendChild(headerEl('校园卡身份认证'));

      const tabRow = el('div', 'pf-tabs');
      const tabBuaa = el('button', 'on', '北航邮箱秒认证');
      tabBuaa.type = 'button';
      const tabImg = el('button', '', '截图人工审核');
      tabImg.type = 'button';
      tabRow.append(tabBuaa, tabImg);
      if (hasServerSession && me?.role === 'admin') {
        const tabAdm = el('button', '', '审核认证');
        tabAdm.type = 'button';
        tabAdm.onclick = () => showAdmin();
        tabRow.appendChild(tabAdm);
      }
      c.appendChild(tabRow);

      const paneBuaa = el('div');
      const paneImg = el('div');
      paneImg.style.display = 'none';

      // 通道 1：@edu.example.org 邮箱验证码秒过认证
      paneBuaa.appendChild(el('div', 'meta', '填写你的 @edu.example.org（或 @alumni.edu.example.org）邮箱，接收 6 位验证码验证通过后立即点亮「已认证」，无需等待人工审核。'));
      const fEmail = el('div', 'field login-field');
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '例如 xxxxxx@edu.example.org';
      fEmail.appendChild(inpEmail);

      const fCode = el('div', 'field login-field');
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      const btnSendBuaa = el('button', 'login-send-btn', '获取验证码');
      btnSendBuaa.type = 'button';
      codeRow.append(inpCode, btnSendBuaa);
      fCode.appendChild(codeRow);

      for (const inp of [inpEmail, inpCode]) {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      const msgBuaa = el('div', 'msg');
      const fallbackRow = el('div', '');
      fallbackRow.style.cssText = 'margin-top:6px;display:none;';
      const btnSwitchImg = el('button', 'btn', '发信拥堵？改用截图人工审核');
      btnSwitchImg.type = 'button';
      btnSwitchImg.style.cssText = 'font-size:12px;padding:4px 10px;';
      btnSwitchImg.onclick = () => tabImg.click();
      fallbackRow.appendChild(btnSwitchImg);

      createCodeSendHelper(btnSendBuaa, () => {
        fallbackRow.style.display = 'none';
        const email = inpEmail.value.trim().toLowerCase();
        if (!email.endsWith('edu.example.org') || !email.includes('@')) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请填写以 @edu.example.org 结尾的北航邮箱';
          inpEmail.focus();
          return null;
        }
        return { email, purpose: 'bind', requireBuaa: true };
      }, msgBuaa, {
        onSendFail: (e) => {
          if (e?.status === 502 || e?.status === 503 || e?.status === 429) {
            fallbackRow.style.display = 'block';
          }
        },
      });

      const btnGoBuaa = el('button', 'primary', '验证并点亮认证');
      btnGoBuaa.type = 'button';
      btnGoBuaa.onclick = async () => {
        const email = inpEmail.value.trim().toLowerCase();
        const code = inpCode.value.trim();
        if (!email.endsWith('edu.example.org') || !email.includes('@')) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请填写以 @edu.example.org 结尾的北航邮箱';
          return;
        }
        if (!/^\d{6}$/.test(code)) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请输入 6 位数字验证码';
          return;
        }
        btnGoBuaa.disabled = true;
        msgBuaa.style.color = '#98cde2';
        msgBuaa.textContent = '正在核验北航邮箱…';
        try {
          const r = await api('/api/email/bind', { email, code, requireBuaa: true });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner('北航身份认证已点亮！');
          showProfile();
        } catch (e) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = e.message || '核验失败';
          btnGoBuaa.disabled = false;
        }
      };
      const actBuaa = el('div', 'pf-actions');
      actBuaa.append(btnGoBuaa, backToProfileBtn());
      paneBuaa.append(fEmail, fCode, actBuaa, msgBuaa, fallbackRow);

      // 通道 2：截图人工审核（兼容无校内邮箱的早期校友，原图仅后台实名安全留存备查）
      paneImg.appendChild(el('div', 'meta', '若暂无北航邮箱，可上传校园系统个人页面截图（PNG/JPG，仅用于实名认证审核与后台安全留存备查，仅管理员可见，绝不对外公开）。'));
      const f = el('div', 'field login-field');
      const inp = el('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/jpeg';
      f.appendChild(inp);
      const msgImg = el('div', 'msg');
      const go = el('button', 'primary', '上传并提交认证');
      go.type = 'button';
      go.onclick = async () => {
        const file = inp.files && inp.files[0];
        if (!file) { msgImg.style.color = '#ff8b85'; msgImg.textContent = '请先选择校园系统个人页面截图'; return; }
        go.disabled = true;
        msgImg.style.color = '#98cde2';
        msgImg.textContent = '正在上传…';
        try {
          const dataUrl = await new Promise((ok, no) => {
            const fr = new FileReader();
            fr.onload = () => ok(fr.result);
            fr.onerror = () => no(new Error('读取图片失败'));
            fr.readAsDataURL(file);
          });
          const im = await loadImg(dataUrl);
          const maxSide = 960;
          const sc = Math.min(1, maxSide / Math.max(im.width || 1, im.height || 1));
          const cv = mkCanvas(Math.max(1, Math.round(im.width * sc)), Math.max(1, Math.round(im.height * sc)));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          const jpg = cv.toDataURL('image/jpeg', 0.84);
          const r = await api('/api/verify', { image: jpg });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner('已提交认证申请，等待管理员审核');
          showProfile();
        } catch (e) {
          msgImg.style.color = '#ff8b85';
          msgImg.textContent = e.message || '上传失败';
          go.disabled = false;
        }
      };
      const actImg = el('div', 'pf-actions');
      actImg.append(go, backToProfileBtn());
      paneImg.append(f, actImg, msgImg);

      tabBuaa.onclick = () => {
        tabBuaa.classList.add('on');
        tabImg.classList.remove('on');
        paneBuaa.style.display = '';
        paneImg.style.display = 'none';
      };
      tabImg.onclick = () => {
        tabImg.classList.add('on');
        tabBuaa.classList.remove('on');
        paneImg.style.display = '';
        paneBuaa.style.display = 'none';
      };

      c.append(paneBuaa, paneImg);
    }, 'profile');
  }

  async function doLogout() {
    try { await persistPlayerState(true, false); } catch {}
    try { await api('/api/logout', {}); } catch {}
    hasServerSession = false;
    lastSavedStateSig = '';
    me = { ...GUEST_ME };
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    closeForumDrawer();
    closeXiaoxiaoChat();
    closeAllBlades();
    friendRemarksMap.clear();
    friendIdSet.clear();
    friendsState = { loaded: false, loading: false, friends: [], incoming: [], outgoing: [], onlineFriendCount: 0, totalFriendCount: 0, pendingCount: 0, xhsMeets: [], unreadXhsCount: 0 };
    xhsMeetCtrl.closeModal();
    syncFriendBadges();
    resetGuestLocalState();
    nekketsuHub?.syncAuthState?.();
    online.reconnect();
    closeModal();
    showBanner('已退出登录，当前为游客模式');
  }

  // ---- 好友集合与私密备注映射（存本人给已互加好友及本人自己设置的备注，严格仅本人可见） ----
  const GUEST_SELF_REMARK_KEY = 'hibuaa_guest_self_remark';
  const friendIdSet = new Set();
  const friendRemarksMap = new Map();
  let guestSelfRemark = '';
  try { guestSelfRemark = String(localStorage.getItem(GUEST_SELF_REMARK_KEY) || '').trim().slice(0, 20); } catch {}

  function syncFriendRemarksFromObj(obj) {
    friendRemarksMap.clear();
    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        const uid = Number(k);
        const txt = String(v || '').trim();
        if (uid > 0 && txt) friendRemarksMap.set(uid, txt);
      }
    }
  }
  function isFriendUserId(userId) {
    const uid = Number(userId || 0);
    if (!uid || isGuestMode() || !hasServerSession) return false;
    return friendIdSet.has(uid);
  }
  function getSelfRemark() {
    if (isGuestMode() || !hasServerSession || !me?.id) return guestSelfRemark;
    return friendRemarksMap.get(Number(me.id)) || '';
  }
  function setGuestSelfRemark(val) {
    guestSelfRemark = String(val || '').replace(/\n+/g, ' ').trim().slice(0, 20);
    try {
      if (guestSelfRemark) localStorage.setItem(GUEST_SELF_REMARK_KEY, guestSelfRemark);
      else localStorage.removeItem(GUEST_SELF_REMARK_KEY);
    } catch {}
    return guestSelfRemark;
  }
  function getFriendRemark(userId) {
    const uid = Number(userId || 0);
    if (!uid || isGuestMode() || !hasServerSession) return '';
    return friendRemarksMap.get(uid) || '';
  }
  function getFriendDisplayText(userObj, fallback = '这位同学') {
    const uid = Number(userObj?.id || userObj?.userId || 0);
    const rm = (uid > 0 ? getFriendRemark(uid) : '') || String(userObj?.remark || '').trim();
    return rm || fallback;
  }
  function onFriendRemarksUpdated() {
    if (isBladeOpen('friends')) renderFriendsBladeBody(false);
    renderCampusChatHistory(false);
    if (virtualCommunity && typeof virtualCommunity.onRemarksChanged === 'function') {
      virtualCommunity.onRemarksChanged();
    }
  }

  // ---- 好友系统与实时位置状态 + 独立悬浮「好友在线列表」 + 合并版个人主页（学生卡 + 资料 + 好友） ----
  let friendsState = {
    loaded: false,
    loading: false,
    friends: [],
    incoming: [],
    outgoing: [],
    onlineFriendCount: 0,
    totalFriendCount: 0,
    pendingCount: 0,
    xhsMeets: [],
    unreadXhsCount: 0,
  };
  let friendsPanelEl = null;
  let friendsPanelOpen = false;
  let friendsPanelTimer = null;

  const _xhsDecodedOutfitCache = new Map();
  async function resolveXhsUserOutfit(u) {
    if (!u) return null;
    if (me && !me.isGuest && Number(u.id) === Number(me.id)) {
      return currentOutfit;
    }
    const skinHash = (u.skin && /^[a-f0-9]{10,32}$/i.test(String(u.skin))) ? String(u.skin) : '';
    if (skinHash) {
      if (_xhsDecodedOutfitCache.has(skinHash)) return _xhsDecodedOutfitCache.get(skinHash);
      try {
        const res = await fetch(`/api/skin/${skinHash}`);
        if (res.ok) {
          const j = await res.json();
          if (j && j.skin) {
            const skImg = await loadImg(j.skin);
            const decoded = decodeSkinToOutfit(skImg);
            if (decoded) {
              const full = { ...DEFAULT_OUTFIT, ...decoded };
              _xhsDecodedOutfitCache.set(skinHash, full);
              return full;
            }
          }
        }
      } catch {}
    }
    const uidNum = Math.abs(Number(u.id || 0)) || 0;
    return buildCampusOutfit(uidNum % OUTFIT_PRESETS.length);
  }

  const xhsMeetCtrl = createXhsMeetController({
    resolveUserOutfit: resolveXhsUserOutfit,
    getFriendRemark,
    showBanner,
    onMarkRead: async (meetId) => {
      try {
        const r = await api(`/api/friends/xhs-meet/${encodeURIComponent(meetId)}/read`, {});
        const unreadCount = Number(r?.unreadCount ?? Math.max(0, Number(friendsState.unreadXhsCount || 0) - 1));
        friendsState.unreadXhsCount = unreadCount;
        friendsState.xhsMeets = (friendsState.xhsMeets || []).map((it) => (
          Number(it.id) === Number(meetId) ? { ...it, unread: false, readAt: Date.now() } : it
        ));
        if (me) me.unreadXhsMeets = unreadCount;
        syncFriendBadges();
        if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      } catch {}
    },
  });

  async function triggerFriendXhsMeet(friendObj, triggerBtn = null) {
    if (!friendObj || !friendObj.id) return;
    if (isGuestMode() || !hasServerSession) {
      showBanner('请先登录后使用更多交流');
      return;
    }
    const prevTxt = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = tr('生成中…');
    }
    try {
      const r = await api('/api/friends/xhs-meet', { friendId: friendObj.id });
      const meet = r && r.meet ? r.meet : null;
      if (!meet) throw new Error('未能生成合照，请稍后重试');
      const rest = (friendsState.xhsMeets || []).filter((it) => Number(it.id) !== Number(meet.id));
      friendsState.xhsMeets = [meet, ...rest].slice(0, 30);
      if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      await xhsMeetCtrl.openModal(meet);
    } catch (e) {
      showBanner(e.message || '生成合照失败，请稍后重试');
    } finally {
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = prevTxt || tr('更多交流');
      }
    }
  }

  function stopFieldKeyLeak(node) {
    if (!node) return;
    node.addEventListener('keydown', (e) => e.stopPropagation());
    node.addEventListener('keyup', (e) => e.stopPropagation());
  }

  function syncFriendBadges() {
    const pendReq = Number(friendsState.pendingCount || me?.pendingFriendRequests || 0);
    const unreadXhs = Number(friendsState.unreadXhsCount || me?.unreadXhsMeets || 0);
    const pend = pendReq + unreadXhs;
    for (const btn of [btnProfile, hudOnlineEl]) {
      if (!btn) continue;
      let dot = btn.querySelector('.hud-req-badge');
      if (pend > 0 && hasServerSession && !isGuestMode()) {
        if (!dot) {
          dot = el('span', 'hud-req-badge');
          btn.appendChild(dot);
        }
        dot.textContent = pend > 9 ? '9+' : String(pend);
      } else if (dot) {
        dot.remove();
      }
    }
    if (bladeTabFriendsBadgeEl) {
      if (pend > 0 && hasServerSession && !isGuestMode()) {
        bladeTabFriendsBadgeEl.hidden = false;
        bladeTabFriendsBadgeEl.textContent = pend > 9 ? '9+' : String(pend);
      } else {
        bladeTabFriendsBadgeEl.hidden = true;
        bladeTabFriendsBadgeEl.textContent = '0';
      }
    }
    if (virtualCommunity && typeof virtualCommunity.syncFriendBadge === 'function') {
      virtualCommunity.syncFriendBadge(pend, friendsState.onlineFriendCount || 0);
    }
    syncHudOnlineFriendCounts();
  }

  async function refreshFriendsState() {
    if (isGuestMode() || !hasServerSession || !apiAvailable) {
      friendRemarksMap.clear();
      friendIdSet.clear();
      friendsState = { loaded: false, loading: false, friends: [], incoming: [], outgoing: [], onlineFriendCount: 0, aiFriendCount: 0, totalFriendCount: 0, pendingCount: 0, xhsMeets: [], unreadXhsCount: 0 };
      syncFriendBadges();
      return friendsState;
    }
    friendsState.loading = true;
    try {
      const r = await api('/api/friends');
      if (r && r.remarks && typeof r.remarks === 'object') {
        syncFriendRemarksFromObj(r.remarks);
      }
      friendsState = {
        loaded: true,
        loading: false,
        friends: Array.isArray(r.friends) ? r.friends : [],
        incoming: Array.isArray(r.incoming) ? r.incoming : [],
        outgoing: Array.isArray(r.outgoing) ? r.outgoing : [],
        onlineFriendCount: Number(r.onlineFriendCount || 0),
        aiFriendCount: Number(r.aiFriendCount || 0),
        totalFriendCount: Number(r.totalFriendCount || 0),
        pendingCount: Number(r.pendingCount || 0),
        xhsMeets: Array.isArray(r.xhsMeets) ? r.xhsMeets : [],
        unreadXhsCount: Number(r.unreadXhsCount || 0),
      };
      friendIdSet.clear();
      for (const fr of friendsState.friends) {
        const fid = Number(fr?.id || fr?.userId || 0);
        if (fid > 0) friendIdSet.add(fid);
      }
      if (me) {
        me.pendingFriendRequests = friendsState.pendingCount;
        me.unreadXhsMeets = friendsState.unreadXhsCount;
      }
      renderCampusChatHistory(false);
      if (virtualCommunity && typeof virtualCommunity.onRemarksChanged === 'function') {
        virtualCommunity.onRemarksChanged();
      }
    } catch {
      friendsState.loading = false;
    }
    syncFriendBadges();
    return friendsState;
  }

  // ---- 加好友后自动弹出的「设置对方备注」弹窗（备注随时可在好友列表/主页修改） ----
  let _friendRemarkModalEl = null;
  let _friendRemarkActiveUid = 0;

  function closeFriendRemarkModal() {
    if (_friendRemarkModalEl) {
      _friendRemarkModalEl.hidden = true;
      _friendRemarkModalEl.textContent = '';
    }
    _friendRemarkActiveUid = 0;
  }

  function resolvePeerObjForUi(targetUserId, hintObj = null) {
    const uid = Number(targetUserId || 0);
    if (hintObj && (hintObj.skin || hintObj.avatar || hintObj.id)) {
      return { id: uid || Number(hintObj.id || 0), skin: hintObj.skin || null, avatar: hintObj.avatar || null, presence: hintObj.presence || null };
    }
    const fromFriends = (friendsState.friends || []).find((f) => Number(f?.id) === uid);
    if (fromFriends) return fromFriends;
    for (const o of others.values()) {
      if (o && Number(o.userId) === uid) {
        return { id: uid, skin: o.skinHash || null, avatar: null, presence: { status: 'online', online: true } };
      }
    }
    return { id: uid, skin: null, avatar: null, presence: null };
  }

  function openFriendRemarkModal(targetUserId, peerObj = null, { force = false } = {}) {
    const uid = Number(targetUserId || 0);
    if (!uid || isGuestMode() || !hasServerSession || !me?.id || uid === Number(me.id)) return;
    if (!force && getFriendRemark(uid)) return;
    if (_friendRemarkActiveUid === uid && _friendRemarkModalEl && !_friendRemarkModalEl.hidden) return;
    closeInteractionAddFriendPrompt();
    if (!_friendRemarkModalEl) {
      _friendRemarkModalEl = el('div', 'friend-remark-overlay');
      _friendRemarkModalEl.id = 'friend-remark-modal';
      _friendRemarkModalEl.setAttribute('role', 'dialog');
      _friendRemarkModalEl.setAttribute('aria-modal', 'true');
      _friendRemarkModalEl.hidden = true;
      _friendRemarkModalEl.addEventListener('click', (e) => {
        if (e.target === _friendRemarkModalEl) closeFriendRemarkModal();
      });
      document.body.appendChild(_friendRemarkModalEl);
    }
    _friendRemarkActiveUid = uid;
    _friendRemarkModalEl.textContent = '';
    const card = el('div', 'friend-remark-card');
    const head = el('div', 'frm-head');
    head.appendChild(el('div', 'frm-title', tr('已成为好友 · 设置对方备注')));
    const btnX = el('button', 'frm-close', '×');
    btnX.type = 'button';
    btnX.setAttribute('aria-label', tr('关闭'));
    btnX.onclick = () => closeFriendRemarkModal();
    head.appendChild(btnX);

    const peer = resolvePeerObjForUi(uid, peerObj);
    const peerBox = el('div', 'frm-peer');
    peerBox.appendChild(makeMiniAvatarEl(peer, 36));
    peerBox.appendChild(el('div', 'frm-sub', tr('仅自己可见，之后随时可在好友列表或主页修改')));

    const inp = el('input', 'frm-inp');
    inp.type = 'text';
    inp.maxLength = 20;
    inp.value = getFriendRemark(uid) || '';
    inp.placeholder = tr('给这位好友起个备注名…');
    stopFieldKeyLeak(inp);

    const acts = el('div', 'frm-acts');
    const btnSkip = el('button', 'fr-act-btn', tr('暂不设置'));
    btnSkip.type = 'button';
    btnSkip.onclick = () => closeFriendRemarkModal();

    const btnSave = el('button', 'fr-act-btn primary', tr('保存备注'));
    btnSave.type = 'button';
    const doSave = async () => {
      const val = inp.value.replace(/\n+/g, ' ').trim().slice(0, 20);
      if (!val) {
        closeFriendRemarkModal();
        return;
      }
      btnSave.disabled = true;
      try {
        const rr = await api('/api/friends/remark', { targetUserId: uid, remark: val });
        if (rr && rr.remarks && typeof rr.remarks === 'object') {
          syncFriendRemarksFromObj(rr.remarks);
        } else {
          friendRemarksMap.set(uid, val);
        }
        for (const fr of (friendsState.friends || [])) {
          if (Number(fr.id) === uid) {
            fr.remark = val;
            fr.name = val;
          }
        }
        onFriendRemarksUpdated();
        showBanner(tr(`已保存好友备注「${val}」`));
        closeFriendRemarkModal();
      } catch (e) {
        showBanner(e.message || tr('保存备注失败'));
        btnSave.disabled = false;
      }
    };
    btnSave.onclick = doSave;
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); doSave(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeFriendRemarkModal(); }
    });

    acts.append(btnSkip, btnSave);
    card.append(head, peerBox, inp, acts);
    _friendRemarkModalEl.appendChild(card);
    _friendRemarkModalEl.hidden = false;
    requestAnimationFrame(() => {
      if (document.body.contains(inp)) { inp.focus(); inp.select(); }
    });
  }

  // ---- 多次互动后提示「要加对方为好友吗？」（拒绝后需再经历很多次互动才再次提示） ----
  const INTERACT_FRIEND_FIRST_AT = 3;
  const INTERACT_FRIEND_DECLINE_STEPS = [8, 12, 16];
  const INTERACT_FRIEND_DEBOUNCE_MS = 1200;
  let _interactTrackerOwner = 0;
  let _interactTrackerMap = new Map(); // targetUid -> { count, nextPromptAt, declines, lastAt }
  let _interactPromptEl = null;
  let _interactPromptUid = 0;
  let _interactPromptTimer = null;

  function loadInteractFriendTracker() {
    const uid = Number(me?.id || 0);
    if (!uid) {
      _interactTrackerOwner = 0;
      _interactTrackerMap = new Map();
      return _interactTrackerMap;
    }
    if (_interactTrackerOwner === uid) return _interactTrackerMap;
    _interactTrackerOwner = uid;
    _interactTrackerMap = new Map();
    try {
      const raw = sessionStorage.getItem(`hibuaa_interact_fr_${uid}`);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          for (const [k, v] of Object.entries(obj)) {
            const tid = Number(k);
            if (tid > 0 && v && typeof v === 'object') {
              _interactTrackerMap.set(tid, {
                count: Math.max(0, Number(v.count) || 0),
                nextPromptAt: Math.max(INTERACT_FRIEND_FIRST_AT, Number(v.nextPromptAt) || INTERACT_FRIEND_FIRST_AT),
                declines: Math.max(0, Number(v.declines) || 0),
                lastAt: 0,
              });
            }
          }
        }
      }
    } catch {}
    return _interactTrackerMap;
  }

  function saveInteractFriendTracker() {
    if (!_interactTrackerOwner) return;
    try {
      const out = {};
      for (const [k, v] of _interactTrackerMap.entries()) {
        out[k] = { count: v.count, nextPromptAt: v.nextPromptAt, declines: v.declines };
      }
      sessionStorage.setItem(`hibuaa_interact_fr_${_interactTrackerOwner}`, JSON.stringify(out));
    } catch {}
  }

  function closeInteractionAddFriendPrompt() {
    if (_interactPromptTimer) { clearTimeout(_interactPromptTimer); _interactPromptTimer = null; }
    if (_interactPromptEl) {
      _interactPromptEl.hidden = true;
      _interactPromptEl.textContent = '';
    }
    _interactPromptUid = 0;
  }

  function markInteractionFriendDeclined(targetUserId) {
    const uid = Number(targetUserId || 0);
    if (!uid) return;
    const map = loadInteractFriendTracker();
    const rec = map.get(uid) || { count: INTERACT_FRIEND_FIRST_AT, nextPromptAt: INTERACT_FRIEND_FIRST_AT, declines: 0, lastAt: 0 };
    const step = INTERACT_FRIEND_DECLINE_STEPS[Math.min(rec.declines, INTERACT_FRIEND_DECLINE_STEPS.length - 1)];
    rec.declines += 1;
    rec.nextPromptAt = rec.count + step;
    map.set(uid, rec);
    saveInteractFriendTracker();
  }

  function showInteractionAddFriendPrompt(targetUserId, peerObj = null) {
    const uid = Number(targetUserId || 0);
    if (!uid || isFriendUserId(uid)) return;
    if (_friendRemarkModalEl && !_friendRemarkModalEl.hidden) return;
    const incomingReq = (friendsState.incoming || []).find((r) => Number(r?.user?.id) === uid) || null;
    if (!_interactPromptEl) {
      _interactPromptEl = el('div', 'interact-friend-prompt');
      _interactPromptEl.id = 'interact-friend-prompt';
      _interactPromptEl.setAttribute('role', 'status');
      _interactPromptEl.hidden = true;
      document.body.appendChild(_interactPromptEl);
    }
    _interactPromptUid = uid;
    _interactPromptEl.textContent = '';

    const peer = resolvePeerObjForUi(uid, peerObj || incomingReq?.user || null);
    _interactPromptEl.appendChild(makeMiniAvatarEl(peer, 30));
    const msg = el('div', 'ifp-body', tr(incomingReq
      ? '和这位同学互动好几次啦，TA 已发来好友申请，要通过吗？'
      : '和这位同学互动好几次啦，要加对方为好友吗？'));
    const acts = el('div', 'ifp-acts');

    const btnYes = el('button', 'fr-act-btn primary', tr(incomingReq ? '同意加好友' : '加为好友'));
    btnYes.type = 'button';
    btnYes.onclick = async () => {
      btnYes.disabled = true;
      try {
        if (incomingReq) {
          const r = await api('/api/friends/respond', { requestId: incomingReq.requestId, action: 'accept' });
          closeInteractionAddFriendPrompt();
          await refreshFriendsState();
          if (isBladeOpen('friends')) renderFriendsBladeBody(false);
          openFriendRemarkModal(uid, r?.friend || peer);
        } else {
          const r = await api('/api/friends/request', { targetUserId: uid, note: '' });
          closeInteractionAddFriendPrompt();
          await refreshFriendsState();
          if (isBladeOpen('friends')) renderFriendsBladeBody(false);
          if (r?.autoAccepted) {
            openFriendRemarkModal(uid, r?.friend || peer);
          } else {
            showBanner(tr('已发送好友申请'));
          }
        }
      } catch (e) {
        showBanner(e.message || tr('发送失败'));
        btnYes.disabled = false;
      }
    };

    const btnNo = el('button', 'fr-act-btn', tr('暂不'));
    btnNo.type = 'button';
    btnNo.onclick = () => {
      markInteractionFriendDeclined(uid);
      closeInteractionAddFriendPrompt();
    };

    acts.append(btnYes, btnNo);
    _interactPromptEl.append(msg, acts);
    _interactPromptEl.hidden = false;

    if (_interactPromptTimer) clearTimeout(_interactPromptTimer);
    _interactPromptTimer = setTimeout(() => {
      if (_interactPromptUid === uid) {
        markInteractionFriendDeclined(uid);
        closeInteractionAddFriendPrompt();
      }
    }, 15000);
  }

  function recordPlayerInteraction(targetUserId, peerObj = null, { bypassDebounce = false } = {}) {
    const uid = Number(targetUserId || 0);
    if (!uid || isGuestMode() || !hasServerSession || !me?.id || uid === Number(me.id)) return false;
    if (isFriendUserId(uid)) return false;
    if ((friendsState.outgoing || []).some((r) => Number(r?.user?.id) === uid)) return false;
    const map = loadInteractFriendTracker();
    const now = performance.now();
    const rec = map.get(uid) || { count: 0, nextPromptAt: INTERACT_FRIEND_FIRST_AT, declines: 0, lastAt: 0 };
    if (!bypassDebounce && rec.lastAt > 0 && now - rec.lastAt < INTERACT_FRIEND_DEBOUNCE_MS) return false;
    rec.lastAt = now;
    rec.count += 1;
    map.set(uid, rec);
    saveInteractFriendTracker();
    if (rec.count >= rec.nextPromptAt && _interactPromptUid !== uid) {
      showInteractionAddFriendPrompt(uid, peerObj);
      return true;
    }
    return false;
  }

  // 三态在线灯判定：本人在线(绿 online) / AI 托管(蓝 ai) / 彻底不在线(灰 offline)，互斥唯一
  function getPresenceState(presence) {
    if (!presence) return 'offline';
    if (presence.status === 'online' || presence.online) return 'online';
    return 'offline';
  }

  function formatShortPresenceText(presence, { includeLampPrefix = false } = {}) {
    const st = getPresenceState(presence);
    if (st === 'offline') return '不在线';
    const raw = String(presence?.location || '').trim();
    const place = raw.replace(/^虚拟社区\s*[·・]?\s*/, '').trim();
    if (includeLampPrefix) return place ? `在线 · ${place}` : '在线';
    return place || '在线';
  }

  function makePresenceLocLine(presence, { prefixSelf = true, showLamp = true } = {}) {
    const st = getPresenceState(presence);
    const cls = st === 'online' ? 'on' : 'off';
    const line = el('div', `fr-loc-line ${cls}`);
    if (showLamp) {
      const lamp = el('span', `st-lamp ${cls}`);
      lamp.setAttribute('aria-hidden', 'true');
      line.appendChild(lamp);
    }
    const txt = formatShortPresenceText(presence, { includeLampPrefix: prefixSelf });
    line.appendChild(el('span', 'fr-loc-txt', txt));
    return line;
  }

  // 全站统一像素方块小人证件照缓存（按预设或皮肤哈希缓存 dataURL，永不回退为文字圆圈）
  const _pixelIdPhotoCache = new Map();
  function getDefaultPixelIdPhotoUrl(userObj) {
    if (userObj?.avatar && String(userObj.avatar).startsWith('data:image/')) {
      return userObj.avatar;
    }
    const isSelfUser = Boolean(me && userObj && Number(userObj.id || userObj.userId) === Number(me.id));
    if (isSelfUser) {
      const avPreset = getSelectedAvatarPreset();
      const selfKey = `self_${currentOutfit.hdCharId || 0}_${currentOutfit.customHairColor || ''}_${currentOutfit.customShirtColor || ''}_${currentOutfit.customPantsColor || ''}_${avPreset?.id || 'idbg_blue'}`;
      if (_pixelIdPhotoCache.has(selfKey)) return _pixelIdPhotoCache.get(selfKey);
      const url = renderAvatarPresetCanvas(avPreset, currentOutfit, 96, 128).toDataURL('image/png');
      _pixelIdPhotoCache.set(selfKey, url);
      return url;
    }
    const skinKey = userObj?.skin ? `skin_${userObj.skin}` : '';
    if (skinKey && _pixelIdPhotoCache.has(skinKey)) {
      return _pixelIdPhotoCache.get(skinKey);
    }
    const uidNum = Math.abs(Number(userObj?.id || userObj?.userId || 0)) || 0;
    const presetIdx = uidNum % OUTFIT_PRESETS.length;
    const defKey = `preset_${presetIdx}`;
    if (!_pixelIdPhotoCache.has(defKey)) {
      const url = renderAvatarPresetCanvas(AVATAR_PRESETS[0], buildCampusOutfit(presetIdx), 96, 128).toDataURL('image/png');
      _pixelIdPhotoCache.set(defKey, url);
    }
    return _pixelIdPhotoCache.get(defKey);
  }

  function makeMiniAvatarEl(userObj, size = 34, opts = {}) {
    const isPortrait = Boolean(opts.portrait);
    const wrap = el('div', `pf-av-circle pf-av-idphoto${isPortrait ? ' is-portrait' : ''}`);
    const wPx = Number(opts.width) || size;
    const hPx = Number(opts.height) || (isPortrait ? Math.round(size * 1.28) : size);
    wrap.style.width = `${wPx}px`;
    wrap.style.height = `${hPx}px`;
    const im = document.createElement('img');
    im.className = 'pf-idphoto-img';
    im.alt = '';
    im.src = getDefaultPixelIdPhotoUrl(userObj);
    wrap.appendChild(im);
    // 若该用户无预存头像但有服务端皮肤哈希，异步按真实着装渲染 3D 像素方块小人证件照并缓存
    const skinHash = (!userObj?.avatar && userObj?.skin && /^[a-f0-9]{10,32}$/i.test(String(userObj.skin))) ? String(userObj.skin) : '';
    if (skinHash && !_pixelIdPhotoCache.has(`skin_${skinHash}`)) {
      fetch(`/api/skin/${skinHash}`).then((r) => r.json()).then(async (j) => {
        if (!j?.skin) return;
        const skImg = await loadImg(j.skin);
        const outfit = decodeSkinToOutfit(skImg);
        const url = renderAvatarPresetCanvas(AVATAR_PRESETS[0], { ...DEFAULT_OUTFIT, ...outfit }, 96, 128).toDataURL('image/png');
        _pixelIdPhotoCache.set(`skin_${skinHash}`, url);
        if (im.isConnected) im.src = url;
      }).catch(() => {});
    }
    if (opts.showDot !== false) {
      const st = getPresenceState(userObj?.presence);
      const dotCls = st === 'online' ? 'on' : 'off';
      const dot = el('span', `pf-av-dot ${dotCls}`);
      dot.title = st === 'online' ? '在线' : '不在线';
      wrap.appendChild(dot);
    }
    return wrap;
  }

  async function openClubFromProfile(club) {
    if (!club) return;
    closeModal();
    if (isSinglePageBladeMode()) closeAllBlades();
    try {
      await openForumDrawer();
    } catch { return; }
    // 等虚拟社区初始化完成后自动切入对应社团
    setTimeout(async () => {
      try {
        if (!virtualCommunity?.debug) return;
        const st = virtualCommunity.debug.getState();
        if (club.id) {
          try {
            await virtualCommunity.debug.enterClub(club.id);
            return;
          } catch {}
        }
        if (club.inviteCode) {
          await virtualCommunity.debug.visitClubByCode(club.inviteCode);
        } else if (st && st.open) {
          await virtualCommunity.debug.enterPlaza();
        }
      } catch {}
    }, 180);
  }

  async function openStudyRoomFromProfile(roomKey = '') {
    closeModal();
    if (isSinglePageBladeMode()) closeAllBlades();
    try {
      await openForumDrawer({ mode: 'study', roomKey: roomKey || '' });
    } catch {}
  }

  function buildProfileStudyCard(rawTags, studyStats, { isSelf = false } = {}) {
    const tags = normalizeStudyTags(rawTags);
    const card = el('div', 'pf-sec-card pf-study-card');
    const head = el('div', 'pf-sec-head');
    head.appendChild(el('span', 'pf-sec-title', `自习身份标签 (${tags.length}/${STUDY_TAG_MAX})`));
    if (isSelf) {
      const actWrap = el('div', 'pf-study-head-acts');
      const btnEditTags = el('button', 'pf-study-link', tags.length ? '编辑' : '去设置');
      btnEditTags.type = 'button';
      btnEditTags.onclick = () => renderProfileBladeSelf(true);
      const btnGoStudy = el('button', 'pf-study-link accent', '进自习室');
      btnGoStudy.type = 'button';
      btnGoStudy.onclick = () => openStudyRoomFromProfile('');
      actWrap.append(btnEditTags, btnGoStudy);
      head.appendChild(actWrap);
    }
    card.appendChild(head);
    if (tags.length) {
      const row = el('div', 'pf-study-tags');
      tags.forEach((tid, idx) => {
        const meta = getStudyTagMeta(tid);
        if (!meta) return;
        const chip = el('span', `pf-study-tag${idx === 0 ? ' is-primary' : ''}`);
        chip.style.setProperty('--st-accent', meta.color);
        if (idx === 0) chip.title = '主自习标签（显示在自习室头顶）';
        chip.textContent = meta.label;
        row.appendChild(chip);
      });
      card.appendChild(row);
    } else {
      card.appendChild(el('div', 'pf-muted-note', isSelf ? '尚未设置自习身份标签，最多可选 3 个方便寻找同目标学习搭子' : '暂未设置自习身份标签'));
    }
    if (studyStats && (studyStats.totalCompleted > 0 || studyStats.todayCompleted > 0 || studyStats.completedGoals > 0 || studyStats.currentStreak > 0)) {
      const statLine = el('div', 'pf-study-stats');
      const hrs = studyStats.totalMinutes >= 60
        ? `${(studyStats.totalMinutes / 60).toFixed(1)}h`
        : `${studyStats.totalMinutes}分`;
      statLine.append(
        el('span', 'pf-study-stat', `🍅 累计 ${studyStats.totalCompleted} 颗`),
        el('span', 'pf-study-stat', `⏱ ${hrs}`),
      );
      if (studyStats.completedGoals > 0) {
        statLine.appendChild(el('span', 'pf-study-stat', `🎯 达成 ${studyStats.completedGoals} 项`));
      }
      if (studyStats.currentStreak > 0) {
        statLine.appendChild(el('span', 'pf-study-stat', `🔥 连胜 ${studyStats.currentStreak} 天`));
      }
      if (studyStats.todayCompleted > 0) {
        statLine.appendChild(el('span', 'pf-study-stat is-today', `今日 ${studyStats.todayCompleted} 颗`));
      }
      card.appendChild(statLine);
    }
    return card;
  }

  async function gotoFriendLocation(friend) {
    if (friend && friend.relation && friend.relation !== 'friend') {
      showBanner('成为好友后才可前往TA的位置');
      return false;
    }
    const st = getPresenceState(friend?.presence);
    if (!friend || st === 'offline') {
      showBanner('这位好友当前彻底不在线～');
      return false;
    }
    const p = friend.presence;
    const isAi = st === 'ai';
    if (!isAi && p.space === 'campus' && Number.isFinite(p.wx) && Number.isFinite(p.wz)) {
      closeModal();
      closeFriendsPanel();
      closeForumDrawer();
      if (teleportToCoords) {
        const defLoc = p.campus === 'dayuncun' ? '北航大运村' : (p.campus === 'baimahu' ? '北航航研院' : (p.campus === 'hangzhou' ? '北航杭州国际校园' : (p.campus === 'shahe' ? '北航沙河校区' : '学院路校园')));
        const ok = teleportToCoords(p.wx, p.wz, p.location || defLoc, p.campus || 'xueyuanlu');
        const fLbl = getFriendDisplayText(friend, '好友');
        if (ok) showBanner(`已传送到${fLbl}所在的 ${p.location || '校园位置'}！`);
        return !!ok;
      }
      showBanner(`${getFriendDisplayText(friend, '好友')}当前位于 ${p.location || '学院路校园'}`);
      return false;
    }
    if (p.space === 'community') {
      closeModal();
      closeFriendsPanel();
      try {
        await openForumDrawer();
      } catch { return false; }
      setTimeout(async () => {
        try {
          if (!virtualCommunity?.debug) return;
          if (p.vcRoom === 'plaza') {
            await virtualCommunity.debug.enterPlaza();
            const fLbl = getFriendRemark(friend.id) || String(friend.remark || '').trim();
            showBanner(isAi
              ? `已前往${fLbl ? `好友「${fLbl}」` : '好友'}AI 托管所在的虚拟社区广场！`
              : `已前往${fLbl ? `好友「${fLbl}」` : '好友'}所在的虚拟社区广场！`);
            return;
          }
          if (p.clubId > 0) {
            let entered = false;
            try {
              await virtualCommunity.debug.enterClub(p.clubId);
              entered = true;
            } catch {
              if (p.inviteCode) {
                await virtualCommunity.debug.visitClubByCode(p.inviteCode);
                entered = true;
              }
            }
            if (entered && p.roomId > 0 && !isAi) {
              try { await virtualCommunity.debug.enterMemberCabin(p.roomId); } catch {}
            }
            const fLbl2 = getFriendRemark(friend.id) || String(friend.remark || '').trim();
            showBanner(entered
              ? (isAi
                ? `已前往${fLbl2 ? `好友「${fLbl2}」` : '好友'}的 AI 托管地：${p.location}！`
                : `已前往${fLbl2 ? `好友「${fLbl2}」` : '好友'}所在的 ${p.location}！`)
              : `好友在私密社团「${p.location}」，需要社团编号才可进入哦～`);
          }
        } catch (err) {
          showBanner(err?.message || '暂无法直接进入该私密社团');
        }
      }, 220);
      return true;
    }
    return false;
  }

  function renderFriendCardRow(f, { compact = false, onOpenUser, onAfterAction } = {}) {
    const st = getPresenceState(f.presence);
    const stateCls = st === 'online' ? ' is-online' : (st === 'ai' ? ' is-ai' : ' is-offline');
    const row = el('div', `fr-row${stateCls}${compact ? ' compact' : ''}`);
    row.dataset.presence = st;
    row.dataset.friendId = String(f.id || '');
    const remark = getFriendRemark(f.id) || String(f.remark || '').trim();
    const fLbl = remark || '好友';

    const openProfile = () => (onOpenUser ? onOpenUser(f.id) : showUserProfile(f.id));
    const left = el('div', 'fr-row-left is-clickable');
    left.title = `查看${fLbl}主页`;
    left.onclick = openProfile;
    left.appendChild(makeMiniAvatarEl(f, compact ? 28 : 32));

    const info = el('div', 'fr-row-info');
    const topLine = el('div', 'fr-name-line');
    const nm = el('span', 'fr-name-btn');
    nm.appendChild(createIdentityEl({
      userId: f.id,
      seed: f.pixelCodeSeed || String(f.id || ''),
      remark,
      emptyLabel: '好友',
      size: 'sm',
    }));
    topLine.appendChild(nm);

    // 头像角标已有绿/蓝/灰三态灯，正文去冗余圆点、身份标与空签名占位，仅留简明位置/状态
    const locLine = makePresenceLocLine(f.presence, { prefixSelf: false, showLamp: false });
    info.append(topLine, locLine);
    left.appendChild(info);

    const acts = el('div', 'fr-row-acts fr-row-acts-inline');
    const btnRm = el('button', 'fr-act-btn fr-act-mini', '备注');
    btnRm.type = 'button';
    btnRm.title = '设置仅自己可见的私密备注名';
    btnRm.onclick = (e) => {
      e.stopPropagation();
      showUserProfile(f.id, { returnToFriends: true, focusRemark: true });
    };
    acts.appendChild(btnRm);
    if (st === 'online') {
      const btnGo = el('button', 'fr-act-btn fr-act-mini', '找TA');
      btnGo.type = 'button';
      btnGo.title = `前往${fLbl}当前所在的 ${f.presence.location}`;
      btnGo.onclick = (e) => { e.stopPropagation(); gotoFriendLocation(f); };
      acts.appendChild(btnGo);
    }
    const btnMore = el('button', 'fr-act-btn fr-act-mini is-more', '更多交流');
    btnMore.type = 'button';
    btnMore.dataset.xhsFriendId = String(f.id || '');
    btnMore.title = '生成北航地标双人合影与小红书对暗号文案';
    btnMore.onclick = (e) => {
      e.stopPropagation();
      triggerFriendXhsMeet(f, btnMore);
    };
    acts.appendChild(btnMore);

    row.appendChild(left);
    if (acts.childNodes.length) row.appendChild(acts);
    return row;
  }

  // ---- 右侧抽页 ②：校园好友（好友列表 + 待处理申请 + 找同学，统一兼容主校园与虚拟社区） ----
  let friendsSubTab = 'list'; // 'list' | 'add'
  let friendsSearchQuery = '';
  let friendsSearchList = null;

  function isFriendsPanelOpen() {
    return isBladeOpen('friends');
  }

  function closeFriendsPanel() {
    closeBlade('friends');
  }

  function syncFriendsSubTabUI() {
    if (bladeFriendsSubEl) {
      const nearCnt = online.getRemoteList().length;
      if (isGuestMode()) {
        setI18nText(bladeFriendsSubEl, onlineCount != null ? `全校 ${onlineCount} 在线` : '校园好友');
      } else {
        setI18nText(
          bladeFriendsSubEl,
          `${friendsState.onlineFriendCount} 在线 / ${friendsState.totalFriendCount}${nearCnt > 0 ? ` · 附近 ${nearCnt}` : ''}`,
        );
      }
    }
    if (bladeFriendsTabsEl) {
      bladeFriendsTabsEl.querySelectorAll('.blade-subtab[data-ftab]').forEach((btn) => {
        const ft = btn.dataset.ftab;
        btn.classList.toggle('on', friendsSubTab === ft);
        if (ft === 'list') {
          btn.textContent = tr(!isGuestMode()
            ? `好友 (${friendsState.onlineFriendCount}/${friendsState.totalFriendCount})`
            : '好友列表');
          const tabBadge = Number(friendsState.pendingCount || 0) + Number(friendsState.unreadXhsCount || 0);
          if (tabBadge > 0 && !isGuestMode()) {
            btn.appendChild(el('span', 'pf-tab-badge', String(tabBadge)));
          }
        }
      });
    }
  }

  let friendsSearchGen = 0;
  async function runFriendsBladeSearch(qStr) {
    const reqGen = ++friendsSearchGen;
    friendsSearchQuery = String(qStr || '').trim();
    try {
      const r = await api(`/api/friends/search?q=${encodeURIComponent(friendsSearchQuery)}`);
      if (reqGen !== friendsSearchGen) return;
      friendsSearchList = Array.isArray(r.list) ? r.list : [];
    } catch (e) {
      if (reqGen !== friendsSearchGen) return;
      friendsSearchList = [];
      showBanner(e.message || '搜索失败');
    }
    if (isBladeOpen('friends') && friendsSubTab === 'add') renderFriendsBladeBody(false);
  }

  function renderFriendsBladeBody(autoSearch = true) {
    if (!bladeFriendsBodyEl) return;
    syncFriendsSubTabUI();

    if (isGuestMode()) {
      bladeFriendsBodyEl.textContent = '';
      const empty = el('div', 'fr-empty-box');
      empty.append(
        el('div', 'fr-empty-t', '登录后查看好友与在线位置'),
        el('div', 'fr-empty-s', '在校园内与同学互动或点选身旁同学主页即可添加好友、设置私密备注，并一键去找 TA！'),
      );
      const btnLog = el('button', 'fr-act-btn primary', '登录 / 注册账号');
      btnLog.type = 'button';
      btnLog.onclick = () => showLogin(false, () => openFriendsPanel({ subtab: 'list' }));
      empty.appendChild(btnLog);
      bladeFriendsBodyEl.appendChild(empty);
      return;
    }

    friendsSubTab = 'list';
    if (false && friendsSubTab === 'add') {
      // 保留既有搜索表单与输入框，避免异步加载推荐列表/搜索结果时重建 DOM 打断正在输入的中文或 WASD 字符
      let sForm = bladeFriendsBodyEl.querySelector('form[data-role="fr-search-form"]');
      let inpQ = sForm ? sForm.querySelector('#fr-blade-search-inp') : null;
      let listBox = bladeFriendsBodyEl.querySelector('div[data-role="fr-search-results"]');
      const createdForm = !sForm || !inpQ;
      if (createdForm) {
        bladeFriendsBodyEl.textContent = '';
        sForm = el('form', 'fr-search-row');
        sForm.dataset.role = 'fr-search-form';
        inpQ = el('input', 'pf-inp');
        inpQ.id = 'fr-blade-search-inp';
        inpQ.type = 'text';
        inpQ.maxLength = 24;
        inpQ.value = friendsSearchQuery;
        inpQ.placeholder = '搜索 8 位数字 ID / 好友备注 / 学院…';
        stopFieldKeyLeak(inpQ);
        const btnGo = el('button', 'fr-act-btn primary pf-search-go', '搜索');
        btnGo.type = 'submit';
        sForm.onsubmit = (e) => {
          e.preventDefault();
          runFriendsBladeSearch(inpQ.value);
          if (!isSinglePageBladeMode()) inpQ.focus();
        };
        sForm.append(inpQ, btnGo);
        listBox = el('div', 'fr-list-wrap');
        listBox.dataset.role = 'fr-search-results';
        bladeFriendsBodyEl.append(sForm, listBox);
        if (!isSinglePageBladeMode()) {
          requestAnimationFrame(() => {
            if (isBladeOpen('friends') && friendsSubTab === 'add' && document.body.contains(inpQ)) {
              inpQ.focus();
            }
          });
        }
      } else {
        if (!listBox) {
          listBox = el('div', 'fr-list-wrap');
          listBox.dataset.role = 'fr-search-results';
          bladeFriendsBodyEl.appendChild(listBox);
        } else {
          listBox.textContent = '';
        }
      }

      if (friendsSearchList === null) {
        listBox.appendChild(el('div', 'pf-muted-note', '正在加载当前在线与活跃同学…'));
        if (autoSearch) runFriendsBladeSearch(friendsSearchQuery);
        return;
      }
      if (!friendsSearchList.length) {
        listBox.appendChild(el('div', 'pf-muted-note', friendsSearchQuery ? `没有找到匹配「${friendsSearchQuery}」的同学` : '暂无可推荐的其他同学'));
        return;
      }
      listBox.appendChild(el('div', 'fr-sec-lbl', friendsSearchQuery ? `搜索结果 (${friendsSearchList.length})` : `在线 / 活跃同学推荐 (${friendsSearchList.length})`));
      for (const uItem of friendsSearchList) {
        const uSt = getPresenceState(uItem.presence);
        const uRemark = getFriendRemark(uItem.id) || String(uItem.remark || '').trim();
        const row = el('div', `fr-row compact${uSt === 'online' ? ' is-online' : (uSt === 'ai' ? ' is-ai' : '')}`);
        row.dataset.presence = uSt;
        const left = el('div', 'fr-row-left is-clickable');
        left.title = '查看同学主页';
        left.onclick = () => showUserProfile(uItem.id, { returnToFriends: true });
        left.appendChild(makeMiniAvatarEl(uItem, 30));
        const info = el('div', 'fr-row-info');
        const tLine = el('div', 'fr-name-line');
        const nmBtn = el('span', 'fr-name-btn');
        nmBtn.appendChild(createIdentityEl({
          userId: uItem.id,
          seed: uItem.pixelCodeSeed || String(uItem.id || ''),
          remark: uRemark,
          size: 'sm',
        }));
        tLine.appendChild(nmBtn);
        if (uItem.college) tLine.appendChild(el('span', 'fr-meta-tag', uItem.college));
        info.append(
          tLine,
          makePresenceLocLine(uItem.presence, { prefixSelf: false, showLamp: false }),
        );
        left.appendChild(info);

        const acts = el('div', 'fr-row-acts');
        if (uItem.relation === 'friend') {
          acts.appendChild(el('span', 'fr-state-pill', '好友'));
        } else if (uItem.relation === 'outgoing') {
          acts.appendChild(el('span', 'fr-state-pill', '已申请'));
        } else if (uItem.relation === 'incoming') {
          const bAcc = el('button', 'fr-act-btn primary', '同意');
          bAcc.type = 'button';
          bAcc.onclick = async () => {
            bAcc.disabled = true;
            try {
              const rAcc = await api('/api/friends/respond', { requestId: uItem.requestId, action: 'accept' });
              await refreshFriendsState();
              runFriendsBladeSearch(friendsSearchQuery);
              openFriendRemarkModal(uItem.id, rAcc?.friend || uItem);
            } catch (e) { showBanner(e.message || '操作失败'); bAcc.disabled = false; }
          };
          acts.appendChild(bAcc);
        } else {
          const bAdd = el('button', 'fr-act-btn primary', '加好友');
          bAdd.type = 'button';
          bAdd.onclick = async () => {
            if (isGuestMode()) {
              requireAuth('请先登录后添加好友', () => openFriendsPanel({ subtab: 'add' }));
              return;
            }
            bAdd.disabled = true;
            try {
              const r = await api('/api/friends/request', { targetUserId: uItem.id, note: '' });
              await refreshFriendsState();
              runFriendsBladeSearch(friendsSearchQuery);
              if (r?.autoAccepted) {
                openFriendRemarkModal(uItem.id, r?.friend || uItem);
              } else {
                showBanner('已发送好友申请');
              }
            } catch (e) { showBanner(e.message || '发送失败'); bAdd.disabled = false; }
          };
          acts.appendChild(bAdd);
        }
        row.append(left, acts);
        listBox.appendChild(row);
      }
      return;
    }

    bladeFriendsBodyEl.textContent = '';

    // 好友列表子页
    if (friendsState.loading && !friendsState.loaded) {
      bladeFriendsBodyEl.appendChild(el('div', 'pf-muted-note', '正在同步好友实时位置…'));
      return;
    }

    // 更多交流合影通知（极简单行：仅显示「XXX 发来的合影 + 未读」，点击整行打开完整合照与暗号）
    if (Array.isArray(friendsState.xhsMeets) && friendsState.xhsMeets.length > 0) {
      const xhsSec = el('div', 'fr-float-sec fr-xhs-sec');
      for (const meet of friendsState.xhsMeets.slice(0, 6)) {
        const isSender = meet.role === 'sender';
        const peer = isSender ? meet.receiver : meet.sender;
        const peerRemark = (peer?.id ? getFriendRemark(peer.id) : '') || peer?.remark || '';
        const card = el('button', `fr-xhs-card${meet.unread ? ' is-unread' : ''}`);
        card.type = 'button';
        card.dataset.xhsMeetId = String(meet.id || '');
        card.dataset.xhsViewId = String(meet.id || '');
        card.onclick = () => xhsMeetCtrl.openModal(meet);

        const left = el('span', 'fr-xhs-row-main');
        if (isSender) {
          left.appendChild(el('span', 'fr-xhs-row-txt', '发给'));
          if (peer) {
            left.appendChild(createIdentityEl({
              userId: peer.id,
              seed: peer.pixelCodeSeed || String(peer.id || ''),
              remark: peerRemark,
              emptyLabel: '好友',
              size: 'sm',
            }));
          }
          left.appendChild(el('span', 'fr-xhs-row-txt', '的合影'));
        } else {
          if (peer) {
            left.appendChild(createIdentityEl({
              userId: peer.id,
              seed: peer.pixelCodeSeed || String(peer.id || ''),
              remark: peerRemark,
              emptyLabel: '好友',
              size: 'sm',
            }));
          }
          left.appendChild(el('span', 'fr-xhs-row-txt', '发来的合影'));
        }
        card.appendChild(left);

        if (meet.unread) {
          card.appendChild(el('span', 'fr-xhs-role-tag is-unread', '未读'));
        }
        xhsSec.appendChild(card);
      }
      bladeFriendsBodyEl.appendChild(xhsSec);
    }

    if (friendsState.incoming.length > 0) {
      const reqSec = el('div', 'fr-float-sec');
      reqSec.appendChild(el('div', 'fr-sec-lbl', `待处理好友申请 (${friendsState.incoming.length})`));
      for (const req of friendsState.incoming) {
        const card = el('div', 'fr-req-mini');
        const top = el('div', 'fr-req-mini-top');
        const nmBtn = el('button', 'fr-name-btn');
        nmBtn.type = 'button';
        nmBtn.appendChild(createIdentityEl({
          userId: req.user.id,
          seed: req.user.pixelCodeSeed || String(req.user.id || ''),
          remark: '',
          size: 'sm',
        }));
        nmBtn.onclick = () => showUserProfile(req.user.id, { returnToFriends: true });
        top.append(
          nmBtn,
          el('span', 'fr-meta-tag', req.user.college || getUserSchoolShort(req.user) || '校园同学'),
        );
        card.appendChild(top);
        if (req.note) card.appendChild(el('div', 'fr-req-note', `“${req.note}”`));
        const rActs = el('div', 'fr-req-acts');
        const bOk = el('button', 'fr-act-btn primary', '同意');
        bOk.type = 'button';
        bOk.onclick = async () => {
          bOk.disabled = true;
          try {
            const rOk = await api('/api/friends/respond', { requestId: req.requestId, action: 'accept' });
            await refreshFriendsState();
            renderFriendsBladeBody();
            openFriendRemarkModal(req.user.id, rOk?.friend || req.user);
          } catch (e) { showBanner(e.message || '操作失败'); bOk.disabled = false; }
        };
        const bNo = el('button', 'fr-act-btn', '✕ 拒绝');
        bNo.type = 'button';
        bNo.onclick = async () => {
          bNo.disabled = true;
          try {
            await api('/api/friends/respond', { requestId: req.requestId, action: 'reject' });
            await refreshFriendsState();
            renderFriendsBladeBody();
          } catch (e) { showBanner(e.message || '操作失败'); bNo.disabled = false; }
        };
        rActs.append(bOk, bNo);
        card.appendChild(rActs);
        reqSec.appendChild(card);
      }
      bladeFriendsBodyEl.appendChild(reqSec);
    }

    const onlineList = friendsState.friends.filter((f) => getPresenceState(f.presence) === 'online');
    const offlineList = friendsState.friends.filter((f) => getPresenceState(f.presence) !== 'online');

    const mkSecHdr = (lampCls, txt) => {
      const h = el('div', 'fr-sec-lbl fr-sec-lbl-lamp');
      h.append(el('span', `st-lamp ${lampCls}`), el('span', null, txt));
      return h;
    };

    if (!friendsState.friends.length) {
      const emp = el('div', 'fr-empty-box');
      emp.append(
        el('div', 'fr-empty-t', '还没有添加校园好友'),
        el('div', 'fr-empty-s', '在校园内与同学互动或点击身旁同学即可添加好友，加好友后可设置私密备注并一键去找 TA！'),
      );
      bladeFriendsBodyEl.appendChild(emp);
    } else {
      if (onlineList.length) {
        bladeFriendsBodyEl.appendChild(mkSecHdr('on', `在线 (${onlineList.length})`));
        for (const f of onlineList) {
          bladeFriendsBodyEl.appendChild(renderFriendCardRow(f, {
            compact: true,
            onOpenUser: (uid) => showUserProfile(uid, { returnToFriends: true }),
          }));
        }
      }
      if (offlineList.length) {
        bladeFriendsBodyEl.appendChild(mkSecHdr('off', `不在线 (${offlineList.length})`));
        for (const f of offlineList) {
          bladeFriendsBodyEl.appendChild(renderFriendCardRow(f, {
            compact: true,
            onOpenUser: (uid) => showUserProfile(uid, { returnToFriends: true }),
          }));
        }
      }
    }

    if (friendsState.outgoing.length > 0) {
      const outSec = el('div', 'fr-float-sec');
      outSec.appendChild(el('div', 'fr-sec-lbl', `已发出的申请 (${friendsState.outgoing.length})`));
      for (const req of friendsState.outgoing) {
        const row = el('div', 'fr-row compact');
        const outLeft = el('div', 'fr-row-left is-clickable');
        outLeft.title = '查看主页';
        outLeft.onclick = () => showUserProfile(req.user.id, { returnToFriends: true });
        const outSpan = el('span', 'fr-out-name');
        outSpan.append(
          createIdentityEl({
            userId: req.user.id,
            seed: req.user.pixelCodeSeed || String(req.user.id || ''),
            remark: '',
            size: 'xs',
          }),
          document.createTextNode(' · 等待确认'),
        );
        outLeft.append(
          makeMiniAvatarEl(req.user, 28),
          outSpan,
        );
        row.appendChild(outLeft);
        const bRev = el('button', 'fr-act-btn', '撤回');
        bRev.type = 'button';
        bRev.onclick = async () => {
          bRev.disabled = true;
          try {
            await api(`/api/friends/${req.user.id}`, undefined, 'DELETE');
            await refreshFriendsState();
            renderFriendsBladeBody();
          } catch (e) { showBanner(e.message || '撤回失败'); bRev.disabled = false; }
        };
        row.appendChild(bRev);
        outSec.appendChild(row);
      }
      bladeFriendsBodyEl.appendChild(outSec);
    }
  }

  if (bladeFriendsTabsEl) {
    bladeFriendsTabsEl.querySelectorAll('.blade-subtab[data-ftab]').forEach((btn) => {
      btn.onclick = () => {
        friendsSubTab = btn.dataset.ftab === 'add' ? 'add' : 'list';
        renderFriendsBladeBody(true);
      };
    });
  }
  if (bladeFriendsRefreshBtn) {
    bladeFriendsRefreshBtn.onclick = async () => {
      bladeFriendsRefreshBtn.disabled = true;
      await refreshFriendsState();
      renderFriendsBladeBody();
      bladeFriendsRefreshBtn.disabled = false;
    };
  }

  async function openFriendsPanel(opts = {}) {
    trackFeature('ui_friends');
    friendsSubTab = 'list';
    openBlade('friends', { skipRefresh: true });
    renderFriendsBladeBody(true);
    if (!isGuestMode()) {
      await refreshFriendsState();
      if (isBladeOpen('friends')) renderFriendsBladeBody(false);
      clearInterval(friendsPanelTimer);
      friendsPanelTimer = setInterval(async () => {
        if (!isBladeOpen('friends') || isGuestMode()) return;
        await refreshFriendsState();
        if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      }, 15000);
    }
  }

  bladeRefreshHooks.friends = (opts) => { openFriendsPanel(opts); };

  function toggleFriendsPanel() {
    if (isFriendsPanelOpen()) closeFriendsPanel();
    else openFriendsPanel();
  }

  // ---- 右侧抽页 ①：个人档案 / 查看他人主页（竖条抽页，桌面可与好友/聊天/设置并排！） ----
  let profileBladeMode = 'self-view'; // 'self-view' | 'self-edit' | 'other'

  function resetProfileBladeHeader(title, sub, extraToolBtn = null) {
    if (bladeProfileTitleEl) bladeProfileTitleEl.textContent = title;
    if (bladeProfileSubEl) bladeProfileSubEl.textContent = sub || '';
    if (bladeProfileToolsEl) {
      bladeProfileToolsEl.textContent = '';
      if (extraToolBtn) bladeProfileToolsEl.appendChild(extraToolBtn);
      const bx = el('button', 'blade-x', '×');
      bx.type = 'button';
      bx.setAttribute('aria-label', '关闭个人主页');
      bx.onclick = (e) => { e.stopPropagation(); closeBlade('profile'); };
      bladeProfileToolsEl.appendChild(bx);
    }
  }

  async function showUserProfile(userId, opts = {}) {
    if (!isGuestMode() && me?.id && Number(userId) === Number(me.id)) {
      return showProfile({ tab: 'info' });
    }
    profileBladeMode = 'other';
    runProfileBladeCleanups();
    openBlade('profile', { skipRefresh: true });

    resetProfileBladeHeader('同学主页', 'LOADING', null);
    if (bladeProfileBodyEl) {
      bladeProfileBodyEl.textContent = '';
      bladeProfileBodyEl.appendChild(el('div', 'pf-muted-note', '正在加载同学档案与实时位置…'));
    }
    if (bladeProfileFootEl) { bladeProfileFootEl.hidden = true; bladeProfileFootEl.textContent = ''; }

    try {
      const res = await api(`/api/users/${Number(userId)}/profile`);
      const p = res?.profile;
      if (!p) throw new Error('找不到这位同学');
      if (!isBladeOpen('profile')) return;

      let extraBtn = null;
      if (opts.returnToFriends && isSinglePageBladeMode()) {
        extraBtn = el('button', 'blade-mini-txt', '← 好友');
        extraBtn.type = 'button';
        extraBtn.onclick = () => openFriendsPanel({ subtab: 'list' });
      }
      const isFriend = p.relation === 'friend';
      const pUid = Number(p.id || 0);
      if (pUid > 0) {
        if (isFriend) friendIdSet.add(pUid);
        else friendIdSet.delete(pUid);
      }
      const curRemark = isFriend ? (String(p.remark || '').trim() || getFriendRemark(p.id)) : '';
      if (isFriend && p.remark !== undefined) {
        if (curRemark) friendRemarksMap.set(Number(p.id), curRemark);
        else friendRemarksMap.delete(Number(p.id));
      }
      resetProfileBladeHeader(curRemark || '同学主页', 'PROFILE', extraBtn);

      const body = bladeProfileBodyEl;
      body.textContent = '';

      const hero = el('div', 'pf-other-hero');
      hero.appendChild(makeMiniAvatarEl(p, 56, { portrait: true, width: 58, height: 74 }));
      const hInfo = el('div', 'pf-other-hinfo');
      const hTop = el('div', 'pf-other-htop');
      if (curRemark) {
        const nmSlot = el('span', 'pf-other-name');
        nmSlot.appendChild(createIdentityEl({
          userId: p.id,
          seed: p.pixelCodeSeed || String(p.id || ''),
          remark: curRemark,
          emptyLabel: '',
          size: 'md',
        }));
        hTop.appendChild(nmSlot);
      }
      const schoolShort = getUserSchoolShort(p);
      if (schoolShort) {
        hTop.appendChild(el('span', 'pf-school-badge verified', schoolShort));
      }
      hInfo.appendChild(hTop);

      if (p.gid) {
        const gidRow = el('div', 'pf-hero-gidrow');
        const gidTag = el('span', 'pf-hero-gid');
        gidTag.append(el('span', 'pf-hero-gid-k', 'ID'), document.createTextNode(String(p.gid)));
        const btnCopyGid = el('button', 'pf-pid-btn pf-hero-gid-copy', '复制');
        btnCopyGid.type = 'button';
        btnCopyGid.title = '复制该同学的 8 位数字 ID';
        btnCopyGid.onclick = async (e) => {
          e.stopPropagation();
          const ok = await copyTextToClipboard(String(p.gid));
          if (ok) {
            btnCopyGid.textContent = '已复制';
            showBanner(`已复制数字 ID：${p.gid}`);
            setTimeout(() => { btnCopyGid.textContent = '复制'; }, 1400);
          }
        };
        gidRow.append(gidTag, btnCopyGid);
        hInfo.appendChild(gidRow);
      }

      hInfo.appendChild(makePresenceLocLine(p.presence, { prefixSelf: true }));
      hero.appendChild(hInfo);
      body.appendChild(hero);

      // 好友专属私密备注（存服务端，除本人外任何人不可见）
      if (isFriend) {
        const rmBox = el('div', 'pf-remark-box');
        const rmHead = el('div', 'pf-remark-head');
        rmHead.append(
          el('span', 'pf-remark-lbl', '好友备注'),
          el('span', 'pf-remark-priv', '仅自己可见 · 他人无法查看'),
        );
        const rmRow = el('div', 'pf-remark-row');
        const inpRm = el('input', 'pf-remark-inp');
        inpRm.type = 'text';
        inpRm.maxLength = 20;
        inpRm.value = curRemark;
        inpRm.placeholder = '设置仅自己可见的备注名…';
        stopFieldKeyLeak(inpRm);
        const btnSaveRm = el('button', 'pf-remark-btn', '保存');
        btnSaveRm.type = 'button';
        const doSaveRemark = async (nextVal) => {
          btnSaveRm.disabled = true;
          try {
            const rr = await api('/api/friends/remark', { targetUserId: p.id, remark: nextVal });
            if (rr && rr.remarks && typeof rr.remarks === 'object') {
              syncFriendRemarksFromObj(rr.remarks);
            } else if (nextVal) {
              friendRemarksMap.set(Number(p.id), nextVal);
            } else {
              friendRemarksMap.delete(Number(p.id));
            }
            for (const fr of (friendsState.friends || [])) {
              if (Number(fr.id) === Number(p.id)) {
                fr.remark = nextVal;
                fr.name = nextVal;
              }
            }
            onFriendRemarksUpdated();
            showBanner(nextVal ? `已保存私密备注「${nextVal}」（仅自己可见）` : '已清除好友备注');
            showUserProfile(p.id, { ...opts, focusRemark: false });
          } catch (e) {
            showBanner(e.message || '保存备注失败');
            btnSaveRm.disabled = false;
          }
        };
        btnSaveRm.onclick = () => doSaveRemark(inpRm.value.trim());
        inpRm.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); doSaveRemark(inpRm.value.trim()); }
        });
        rmRow.append(inpRm, btnSaveRm);
        if (curRemark) {
          const btnClrRm = el('button', 'pf-remark-btn ghost', '清除');
          btnClrRm.type = 'button';
          btnClrRm.onclick = () => doSaveRemark('');
          rmRow.appendChild(btnClrRm);
        }
        rmBox.append(rmHead, rmRow);
        body.appendChild(rmBox);
        if (opts && opts.focusRemark) {
          requestAnimationFrame(() => {
            if (document.body.contains(inpRm)) { inpRm.focus(); inpRm.select(); }
          });
        }
      } else {
        body.appendChild(el('div', 'pf-remark-hint', '互加好友后，可为 TA 设置仅自己可见的私密备注名'));
      }

      const grid = el('div', 'pf-attr-grid');
      const mkAttr = (k, v, emptyTxt = '未选择', extraCls = '') => {
        const item = el('div', `pf-attr-tile${extraCls ? ` ${extraCls}` : ''}`);
        item.append(
          el('span', 'pf-attr-k', k),
          el('span', `pf-attr-v${v ? '' : ' is-empty'}`, v || emptyTxt),
        );
        return item;
      };
      grid.append(
        mkAttr('性别', GENDER_LABELS[p.gender || ''] || '保密', '保密'),
        mkAttr('学院', p.college, '未选择'),
      );
      body.appendChild(grid);
      body.appendChild(buildProfileStudyCard(p.studyTags, p.studyStats, { isSelf: false }));

      const clubCard = el('div', 'pf-sec-card');
      const clubHead = el('div', 'pf-sec-head');
      clubHead.appendChild(el('span', 'pf-sec-title', `已加入社团 (${(p.clubs || []).length})`));
      clubCard.appendChild(clubHead);
      if (p.clubs && p.clubs.length) {
        const cRow = el('div', 'pf-club-chips');
        for (const cl of p.clubs) {
          const cLbl = formatClubLabel(cl);
          const chip = el('button', 'pf-club-chip', `${cLbl}${cl.role === 'owner' ? ' · 社长' : ''}`);
          chip.type = 'button';
          chip.onclick = () => openClubFromProfile(cl);
          cRow.appendChild(chip);
        }
        clubCard.appendChild(cRow);
      } else {
        clubCard.appendChild(el('div', 'pf-muted-note', '暂未加入社团'));
      }
      body.appendChild(clubCard);

      // 底部固定互动条（仅好友可去找TA、一键加好友、举报违规资料）
      if (bladeProfileFootEl) {
        bladeProfileFootEl.textContent = '';
        bladeProfileFootEl.hidden = false;
        const footInner = el('div', 'blade-other-foot');
        const isOther = !!(p.id && (!me || p.id !== me.id));
        const pDisp = curRemark || '这位同学';
        const pState = getPresenceState(p.presence);
        if (isFriend && pState === 'online') {
          const btnGo = el('button', 'fr-act-btn primary', '去找TA');
          btnGo.type = 'button';
          btnGo.onclick = () => gotoFriendLocation(p);
          footInner.appendChild(btnGo);
        }
        if (isFriend) {
          const btnDel = el('button', 'fr-act-btn danger', '解除好友');
          btnDel.type = 'button';
          btnDel.onclick = async () => {
            if (!window.confirm(tr(`确定解除与${pDisp}的好友关系吗？（解除后私密备注也会清除）`))) return;
            btnDel.disabled = true;
            try {
              await api(`/api/friends/${p.id}`, undefined, 'DELETE');
              friendRemarksMap.delete(Number(p.id));
              await refreshFriendsState();
              onFriendRemarksUpdated();
              showBanner(`已解除与${pDisp}的好友关系`);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '操作失败'); btnDel.disabled = false; }
          };
          footInner.appendChild(btnDel);
        } else if (p.relation === 'incoming') {
          const btnAcc = el('button', 'fr-act-btn primary', '同意申请');
          btnAcc.type = 'button';
          btnAcc.onclick = async () => {
            btnAcc.disabled = true;
            try {
              const rAcc = await api('/api/friends/respond', { requestId: p.requestId, action: 'accept' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showUserProfile(p.id, opts);
              openFriendRemarkModal(p.id, rAcc?.friend || p);
            } catch (e) { showBanner(e.message || '操作失败'); btnAcc.disabled = false; }
          };
          const btnRej = el('button', 'fr-act-btn', '拒绝');
          btnRej.type = 'button';
          btnRej.onclick = async () => {
            btnRej.disabled = true;
            try {
              await api('/api/friends/respond', { requestId: p.requestId, action: 'reject' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '操作失败'); btnRej.disabled = false; }
          };
          footInner.append(btnAcc, btnRej);
        } else if (p.relation === 'outgoing') {
          const btnCancel = el('button', 'fr-act-btn', '撤回申请');
          btnCancel.type = 'button';
          btnCancel.onclick = async () => {
            btnCancel.disabled = true;
            try {
              await api(`/api/friends/${p.id}`, undefined, 'DELETE');
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showBanner('已撤回好友申请');
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '撤回失败'); btnCancel.disabled = false; }
          };
          footInner.appendChild(btnCancel);
        } else if (p.relation === 'none') {
          const btnAdd = el('button', 'fr-act-btn primary', '加好友');
          btnAdd.type = 'button';
          btnAdd.onclick = async () => {
            if (isGuestMode()) {
              requireAuth('请先登录后添加好友', () => showUserProfile(p.id, opts));
              return;
            }
            btnAdd.disabled = true;
            try {
              const r = await api('/api/friends/request', { targetUserId: p.id, note: '' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              if (r?.autoAccepted) {
                showUserProfile(p.id, opts);
                openFriendRemarkModal(p.id, r?.friend || p);
              } else {
                showBanner('已发送好友申请');
                showUserProfile(p.id, opts);
              }
            } catch (e) { showBanner(e.message || '发送失败'); btnAdd.disabled = false; }
          };
          footInner.appendChild(btnAdd);
        }
        if (isOther) {
          const btnReportUser = el('button', 'fr-act-btn warn', '举报违规资料');
          btnReportUser.type = 'button';
          btnReportUser.title = '举报该同学的违规个人资料';
          btnReportUser.onclick = () => {
            openViolationReportModal({ category: 'bad_id', targetName: `UID:${p.id}` });
          };
          footInner.appendChild(btnReportUser);
        }
        bladeProfileFootEl.appendChild(footInner);
      }
    } catch (e) {
      showBanner(e.message || '加载同学主页失败');
      closeBlade('profile');
    }
  }

  function renderProfileBladeSelf(editMode = false, opts = {}) {
    if (!bladeProfileBodyEl) return;
    profileBladeMode = editMode ? 'self-edit' : 'self-view';
    runProfileBladeCleanups();
    const u = me || {};
    const isGuestUser = !hasServerSession || isGuestMode();
    const curPixelId = getSelfPixelId();

    if (editMode && !isGuestUser) {
      const btnBack = el('button', 'blade-mini-txt', '← 返回');
      btnBack.type = 'button';
      btnBack.onclick = () => renderProfileBladeSelf(false);
      resetProfileBladeHeader('编辑资料', 'EDIT PROFILE', btnBack);

      bladeProfileBodyEl.textContent = '';
      const form = el('div', 'pf-edit-grid blade-edit-grid');
      const msgEl = el('div', 'pf-save-msg');

      const fRemark = el('div', 'pf-ef span-2');
      const fRemarkHead = el('div', 'pf-remark-head');
      fRemarkHead.append(
        el('label', null, '我的备注'),
        el('span', 'pf-remark-priv', '仅自己可见 · 他人无法查看'),
      );
      const initialSelfRemark = getSelfRemark();
      const inpSelfRemark = el('input', 'pf-inp pf-remark-inp');
      inpSelfRemark.type = 'text';
      inpSelfRemark.maxLength = 20;
      inpSelfRemark.value = initialSelfRemark;
      inpSelfRemark.placeholder = '给自己设个仅自己可见的备注名（留空即清除）…';
      stopFieldKeyLeak(inpSelfRemark);
      fRemark.append(fRemarkHead, inpSelfRemark);

      const fGender = el('div', 'pf-ef span-2');
      fGender.appendChild(el('label', null, '性别'));
      const selGender = el('select', 'pf-inp');
      for (const g of GENDER_OPTIONS) {
        const o = el('option', null, g.label);
        o.value = g.id;
        if ((u.gender || '') === g.id) o.selected = true;
        selGender.appendChild(o);
      }
      fGender.appendChild(selGender);

      const fCol = el('div', 'pf-ef span-2');
      fCol.appendChild(el('label', null, '学院'));
      const selCol = el('select', 'pf-inp');
      const emptyOpt = el('option', null, '暂不选择');
      emptyOpt.value = '';
      selCol.appendChild(emptyOpt);
      for (const cn of BUAA_COLLEGES) {
        const o = el('option', null, cn);
        o.value = cn;
        if ((u.college || '') === cn) o.selected = true;
        selCol.appendChild(o);
      }
      fCol.appendChild(selCol);

      // 自习身份标签（预设分类，最多选择 3 个，第 1 个为主标签）
      let selectedStudyTags = normalizeStudyTags(u.studyTags);
      const fStudy = el('div', 'pf-ef span-2 pf-study-edit-box');
      const fStudyHead = el('div', 'pf-remark-head');
      const studyCntEl = el('span', 'pf-remark-priv', `已选 ${selectedStudyTags.length}/${STUDY_TAG_MAX} · 第 1 个为主标签`);
      fStudyHead.append(el('label', null, '自习身份标签（最多选 3 个）'), studyCntEl);
      fStudy.appendChild(fStudyHead);
      const tagGroupsWrap = el('div', 'pf-study-groups');
      const tagBtnMap = new Map();
      const syncTagButtons = () => {
        studyCntEl.textContent = `已选 ${selectedStudyTags.length}/${STUDY_TAG_MAX} · 第 1 个为主标签`;
        for (const [tid, btn] of tagBtnMap.entries()) {
          const pos = selectedStudyTags.indexOf(tid);
          btn.classList.toggle('is-on', pos >= 0);
          btn.classList.toggle('is-primary', pos === 0);
          btn.setAttribute('aria-pressed', pos >= 0 ? 'true' : 'false');
        }
      };
      for (const grp of STUDY_TAG_GROUPS) {
        const gRow = el('div', 'pf-study-group');
        gRow.appendChild(el('div', 'pf-study-group-lbl', grp.label));
        const pills = el('div', 'pf-study-pills');
        for (const t of grp.tags) {
          const btn = el('button', 'pf-study-pick', t.label);
          btn.type = 'button';
          btn.style.setProperty('--st-accent', t.color);
          btn.onclick = () => {
            const idx = selectedStudyTags.indexOf(t.id);
            if (idx >= 0) {
              selectedStudyTags.splice(idx, 1);
            } else {
              if (selectedStudyTags.length >= STUDY_TAG_MAX) {
                showBanner(`最多选择 ${STUDY_TAG_MAX} 个自习身份标签，可先取消 1 个再选`);
                return;
              }
              selectedStudyTags.push(t.id);
            }
            syncTagButtons();
          };
          tagBtnMap.set(t.id, btn);
          pills.appendChild(btn);
        }
        gRow.appendChild(pills);
        tagGroupsWrap.appendChild(gRow);
      }
      syncTagButtons();
      fStudy.appendChild(tagGroupsWrap);

      form.append(fRemark, fGender, fCol, fStudy);

      bladeProfileBodyEl.append(form, msgEl);

      if (bladeProfileFootEl) {
        bladeProfileFootEl.textContent = '';
        bladeProfileFootEl.hidden = false;
        const row = el('div', 'blade-foot-acts');
        const btnCancel = el('button', 'fr-act-btn', '取消');
        btnCancel.type = 'button';
        btnCancel.onclick = () => renderProfileBladeSelf(false);
        const btnSave = el('button', 'fr-act-btn primary pf-save-btn', '保存资料');
        btnSave.type = 'button';
        btnSave.onclick = async () => {
          btnSave.disabled = true;
          msgEl.textContent = tr('正在保存…');
          msgEl.style.color = '#98cde2';
          try {
            const cleanRemark = String(inpSelfRemark.value || '').replace(/\n+/g, ' ').trim().slice(0, 20);
            const payload = {
              gender: selGender.value,
              college: selCol.value,
              studyTags: selectedStudyTags.slice(0, STUDY_TAG_MAX),
            };
            const r = await api('/api/profile', payload);
            if (r?.user) {
              me = { ...me, ...r.user };
              if (virtualCommunity?.onStudyTagsChanged) {
                virtualCommunity.onStudyTagsChanged(normalizeStudyTags(me.studyTags));
              }
            }
            if (cleanRemark !== initialSelfRemark && me?.id) {
              const rr = await api('/api/friends/remark', { targetUserId: me.id, remark: cleanRemark });
              if (rr && rr.remarks && typeof rr.remarks === 'object') {
                syncFriendRemarksFromObj(rr.remarks);
              } else if (cleanRemark) {
                friendRemarksMap.set(Number(me.id), cleanRemark);
              } else {
                friendRemarksMap.delete(Number(me.id));
              }
              onFriendRemarksUpdated();
            }
            showBanner('个人资料已更新！');
            renderProfileBladeSelf(false);
          } catch (e) {
            msgEl.style.color = '#ff8b85';
            msgEl.textContent = e.message || tr('保存失败');
            btnSave.disabled = false;
          }
        };
        row.append(btnCancel, btnSave);
        bladeProfileFootEl.appendChild(row);
      }
      return;
    }

    // 通用多校可扩展个人主页（无火星文默认名：仅展示自设备注、校园认证徽章、8 位数字 ID、性别/学院与社团）
    if (isGuestUser) {
      const btnLoginTop = el('button', 'blade-mini-txt primary pf-login-btn', '登录 / 注册');
      btnLoginTop.type = 'button';
      btnLoginTop.onclick = () => showLogin();
      resetProfileBladeHeader('个人主页', 'PROFILE', btnLoginTop);
    } else {
      const btnEditTop = el('button', 'blade-mini-txt primary pf-edit-btn', '编辑');
      btnEditTop.type = 'button';
      btnEditTop.onclick = () => renderProfileBladeSelf(true);
      resetProfileBladeHeader('个人主页', 'PROFILE', btnEditTop);
    }

    const body = bladeProfileBodyEl;
    body.textContent = '';
    if (bladeProfileFootEl) { bladeProfileFootEl.hidden = true; bladeProfileFootEl.textContent = ''; }

    const heroCard = el('div', 'pf-profile-hero');
    const photoWrap = el('div', 'pf-hero-photo');
    photoWrap.appendChild(renderAvatarPresetCanvas(getSelectedAvatarPreset(), currentOutfit, 150, 200));
    photoWrap.appendChild(el('span', 'pf-hero-photo-hint', '编辑服装'));
    photoWrap.title = '点击编辑角色着装与证件照';
    photoWrap.onclick = () => showOutfit();

    const heroInfo = el('div', 'pf-hero-info');
    const curSelfRemark = getSelfRemark();
    const idRow = el('div', 'pf-hero-idrow');
    if (curSelfRemark) {
      const rmSpan = el('span', 'pf-hero-self-remark', curSelfRemark);
      rmSpan.title = '仅自己可见的私密备注';
      idRow.appendChild(rmSpan);
    }
    if (!isGuestUser) {
      const schoolShort = getUserSchoolShort(u);
      const vBadge = el(
        'button',
        schoolShort ? 'pf-school-badge verified is-clickable' : 'pf-school-badge unverified is-clickable',
        schoolShort || '去校园认证'
      );
      vBadge.type = 'button';
      vBadge.title = schoolShort ? `已完成${schoolShort}校园认证 · 点击查看` : '点击完成校园身份认证';
      vBadge.onclick = (e) => {
        e.stopPropagation();
        showVerif();
      };
      idRow.appendChild(vBadge);
    }
    heroInfo.appendChild(idRow);

    // 保留线上版 8 位数字 ID（一键复制给好友搜索添加）
    if (!isGuestUser && u.gid) {
      const gidRow = el('div', 'pf-hero-gidrow');
      const gidTag = el('span', 'pf-hero-gid');
      gidTag.append(el('span', 'pf-hero-gid-k', 'ID'), document.createTextNode(String(u.gid)));
      const btnCopyGid = el('button', 'pf-pid-btn pf-hero-gid-copy', '复制');
      btnCopyGid.type = 'button';
      btnCopyGid.title = '复制 8 位数字 ID 给好友搜索';
      btnCopyGid.onclick = async () => {
        const ok = await copyTextToClipboard(String(u.gid));
        if (ok) {
          btnCopyGid.textContent = '已复制';
          showBanner(`已复制数字 ID：${u.gid}`);
          setTimeout(() => { btnCopyGid.textContent = '复制'; }, 1400);
        }
      };
      gidRow.append(gidTag, btnCopyGid);
      heroInfo.appendChild(gidRow);
    } else if (isGuestUser) {
      heroInfo.appendChild(el('div', 'pf-hero-sub', '访客 · 登录后获取 8 位数字 ID'));
    }

    if (!isGuestUser) {
      const subBits = [u.college, GENDER_LABELS[u.gender || ''] !== '保密' ? GENDER_LABELS[u.gender] : ''].filter(Boolean);
      if (subBits.length) heroInfo.appendChild(el('div', 'pf-hero-sub', subBits.join(' · ')));
    }
    heroCard.append(photoWrap, heroInfo);
    body.appendChild(heroCard);

    if (isGuestUser) {
      const loginCard = el('div', 'pf-sec-card pf-guest-login-card');
      const btnGoLogin = el('button', 'fr-act-btn primary pf-guest-login-cta', '登录 / 注册账号');
      btnGoLogin.type = 'button';
      btnGoLogin.onclick = () => showLogin();
      loginCard.appendChild(btnGoLogin);
      body.appendChild(loginCard);
      return;
    }

    // 档案属性格（仅保留性别与学院）
    const attrGrid = el('div', 'pf-attr-grid');
    const mkAttr = (k, v, emptyTxt = '未选择', extraCls = '') => {
      const t = el('div', `pf-attr-tile${extraCls ? ` ${extraCls}` : ''}`);
      t.append(el('span', 'pf-attr-k', k), el('span', `pf-attr-v${v ? '' : ' is-empty'}`, v || emptyTxt));
      return t;
    };
    attrGrid.append(
      mkAttr('性别', GENDER_LABELS[u.gender || ''] || '保密', '保密'),
      mkAttr('学院', u.college, '未选择'),
    );
    body.appendChild(attrGrid);
    body.appendChild(buildProfileStudyCard(u.studyTags, u.studyStats, { isSelf: true }));

    // 6) 已加入社团卡（直接点社团名跳转，不额外堆虚拟社区按钮）
    const clubCard = el('div', 'pf-sec-card');
    const clubHead = el('div', 'pf-sec-head');
    clubHead.appendChild(el('span', 'pf-sec-title', `已加入社团 (${(u.clubs || []).length})`));
    clubCard.appendChild(clubHead);
    if (u.clubs && u.clubs.length) {
      const cRow = el('div', 'pf-club-chips');
      for (const cl of u.clubs) {
        const chip = el('button', 'pf-club-chip', `${formatClubLabel(cl)}${cl.role === 'owner' ? ' · 社长' : ''}`);
        chip.type = 'button';
        chip.onclick = () => openClubFromProfile(cl);
        cRow.appendChild(chip);
      }
      clubCard.appendChild(cRow);
    } else {
      clubCard.appendChild(el('div', 'pf-muted-note', '暂未加入自习小组，去自习空间逛逛吧～'));
    }
    body.appendChild(clubCard);

    // 7) 底部私密账号信息
    const foot = el('div', 'pf-info-foot');
    const accMeta = el('div', 'pf-acc-line');
    accMeta.appendChild(el('span', 'pf-acc-tag', `登录账号：${u.account || '已登录'}`));
    foot.appendChild(accMeta);
    body.appendChild(foot);
  }

  async function showProfile(opts = {}) {
    trackFeature('ui_profile');
    if (opts?.tab === 'friends' || opts?.tab === 'add') {
      if (!hasServerSession && apiAvailable) return showLogin();
      return openFriendsPanel({ subtab: opts.tab === 'add' ? 'add' : 'list' });
    }
    if (modalOpen) closeModal();
    openBlade('profile', { skipRefresh: true });
    renderProfileBladeSelf(false);
    if (hasServerSession && apiAvailable) {
      try {
        const [meRes] = await Promise.all([api('/api/me'), refreshFriendsState()]);
        if (meRes.user) {
          me = { ...meRes.user };
          syncFriendRemarksFromObj(me.friendRemarks);
          syncProfileBtnTip();
          syncFriendBadges();
          if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
            renderProfileBladeSelf(false);
          }
        } else {
          hasServerSession = false;
          me = { ...GUEST_ME, avatar: savedAvatarPng };
          syncProfileBtnTip();
          if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
            renderProfileBladeSelf(false);
          }
        }
      } catch {}
    }
  }

  bladeRefreshHooks.profile = (opts) => { showProfile(opts); };

  const backToProfileBtn = () => {
    const b = el('button', null, '返回学生卡');
    b.type = 'button';
    b.onclick = () => showProfile();
    return b;
  };

  // ---- 角色着装面板（奇迹暖暖式分部位自由搭配，免费基础款全员开放，支持自习打卡/活动兑换扩展） ----
  function showOutfit() {
    openModal((c) => {
      renderCampusWardrobeModal(c, {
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
        cw: CW,
        ch: CH,
      });
    }, 'profile');
  }

  // ---- 学生卡证件照底色选择面板 ----
  function showAvatar() {
    if (isGuestMode()) {
      requireAuth('未注册游客无法保存证件照底色，请先注册或登录');
      return;
    }
    openModal((c) => {
      c.classList.add('wide');
      c.appendChild(headerEl('学生卡证件照底色'));

      let draftId = getSelectedAvatarPreset().id;
      const grid = el('div', 'pf-avatar-grid');
      const btns = [];
      for (const preset of AVATAR_PRESETS) {
        const b = el('button', preset.id === draftId ? 'pf-avatar-card on' : 'pf-avatar-card');
        b.type = 'button';
        b.dataset.avatarId = preset.id;
        const thumb = renderAvatarPresetCanvas(preset, currentOutfit, 120, 160);
        b.append(thumb, el('span', null, preset.name));
        b.onclick = () => {
          draftId = preset.id;
          btns.forEach(x => x.classList.toggle('on', x.dataset.avatarId === draftId));
        };
        btns.push(b);
        grid.appendChild(b);
      }
      c.appendChild(grid);

      const msg = el('div', 'msg');
      const go = el('button', 'primary', '保存证件照');
      go.type = 'button';
      go.onclick = async () => {
        go.disabled = true;
        const chosen = AVATAR_PRESETS.find(p => p.id === draftId) || AVATAR_PRESETS[0];
        const png = avatarPresetToPng(chosen, currentOutfit);
        saveAvatarLocal(chosen.id, png);
        if (hasServerSession) {
          try {
            me = { ...(await api('/api/avatar', { avatar: png })).user };
            showProfile();
          } catch (e) {
            msg.textContent = e.message;
            go.disabled = false;
          }
        } else {
          me.avatar = png;
          showProfile();
        }
      };
      const actions = el('div', 'pf-actions');
      actions.append(go, backToProfileBtn());
      c.append(actions, msg);
    }, 'profile');
  }

  // ---- 管理员审核 ----
  async function showAdmin() {
    let list = [];
    if (hasServerSession) {
      try { list = (await api('/api/admin/verifs')).list || []; } catch (e) { return showBanner(e.message); }
    }
    openModal((c) => {
      c.classList.add('wide');
      c.appendChild(headerEl(`审核认证（${list.length}）`));
      if (!list.length) c.appendChild(el('div', 'meta', '没有待审核的申请。'));
      for (const v of list) {
        const d = el('div', 'post');
        d.appendChild(el('div', 't', `${v.name}  ID ${v.gid}`));
        const im = new Image();
        im.src = v.img;
        im.style.cssText = 'max-width:100%;max-height:240px;display:block;margin:6px 0;border:1px solid #888';
        d.appendChild(im);
        for (const [label, res] of [['在校生', 'student'], ['校友', 'alumni'], ['驳回', 'reject']]) {
          const b = el('button', res === 'reject' ? null : 'primary', label);
          b.onclick = async () => {
            try { await api('/api/admin/verify', { name: v.name, result: res }); showAdmin(); } catch (e) { showBanner(e.message); }
          };
          d.appendChild(b);
        }
        c.appendChild(d);
      }
      c.appendChild(backToProfileBtn());
    });
  }

  // ---- AI 助手「肖肖学姐」本地 API 配置存储与通用 OpenAI 兼容调用引擎 ----
  const LOCAL_AI_CFG_KEY = 'campus3d_ai_api_cfg_v1';
  const AI_API_PRESETS = [
    { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
    { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { name: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    { name: '智谱GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  ];
  let aiApiCfg = {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  };
  const syncAiCfgToVirtualHuman = () => {
    if (!hasServerSession || !apiAvailable || isGuestMode()) return;
    const vs = me ? (me.v || me.vstatus || 'none') : 'none';
    if (vs !== 'student' && vs !== 'alumni') return;
    const base = String(aiApiCfg.baseUrl || '').trim();
    const key = String(aiApiCfg.apiKey || '').trim();
    const model = String(aiApiCfg.model || '').trim() || 'deepseek-chat';
    if (key && /^https:\/\//i.test(base)) {
      api('/api/vc/vh/me', { aiMode: 'owner_key', aiBaseUrl: base, aiModel: model, aiApiKey: key }, 'PUT').catch(() => {});
    } else if (!key) {
      api('/api/vc/vh/me', { aiMode: 'public', aiBaseUrl: base || 'https://api.deepseek.com/v1', aiModel: model }, 'PUT').catch(() => {});
    }
  };

  const saveAiApiCfg = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_AI_CFG_KEY, JSON.stringify(aiApiCfg));
    syncAiCfgToVirtualHuman();
  };

  function resolveChatCompletionsUrl(rawBase) {
    const u = String(rawBase || '').trim().replace(/\/+$/, '');
    if (!u) return 'https://api.deepseek.com/v1/chat/completions';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v\d+$/i.test(u) || /\/openai$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  async function requestXiaoxiaoCompletion(messages, cfgOverride = null, maxTokens = 500) {
    const cfg = cfgOverride || aiApiCfg;
    const apiKey = String(cfg.apiKey || '').trim();
    const model = String(cfg.model || '').trim();
    const endpoint = resolveChatCompletionsUrl(cfg.baseUrl);
    if (!apiKey) throw new Error('尚未填写 API Key，请先在系统设置中填入密钥');
    if (!model) throw new Error('尚未填写模型名称（如 deepseek-chat）');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    let resp;
    try {
      resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: 0.75,
          stream: false,
        }),
        signal: ctrl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('请求超时（35s），请检查网络或接口地址');
      throw new Error(`网络或跨域请求失败（请检查接口地址是否正确并支持 HTTPS 跨域访问）：${err.message || err}`);
    }
    clearTimeout(timer);

    const rawText = await resp.text();
    let data = null;
    try { data = JSON.parse(rawText); } catch {}
    if (!resp.ok) {
      const serverMsg = data?.error?.message || data?.message || rawText.slice(0, 140) || `HTTP ${resp.status}`;
      if (resp.status === 401) throw new Error(`HTTP 401 鉴权失败（API Key 无效或已过期）：${serverMsg}`);
      if (resp.status === 402) throw new Error(`HTTP 402 账户余额不足：${serverMsg}`);
      if (resp.status === 404) throw new Error(`HTTP 404 接口路径或模型名称不存在：${serverMsg}`);
      if (resp.status === 429) throw new Error(`HTTP 429 请求过于频繁或额度受限：${serverMsg}`);
      throw new Error(`HTTP ${resp.status}：${serverMsg}`);
    }
    const reply = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.output?.text ?? data?.reply;
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new Error('接口已连通，但未解析到有效文本回复，请检查模型名称是否正确');
    }
    return reply.trim();
  }

  // ---- 右上角展开式系统设置面板（合并镜头/视角 + 画质 / 光线 / 速度 / 语言 / 折叠 AI API / 账号与版本，实时看 3D 画面变化不占全屏） ----
  function showSettings(fromProfile = false, opts = {}) {
    if (!settingsDropdown || !settingsDropdownBody) return;
    trackFeature('ui_settings');
    if (modalOpen) closeModal();
    closeXiaoxiaoChat();
    closeForumDrawer();
    closeLangDropdown();
    const mapEl = document.getElementById('map');
    if (mapEl && mapEl.classList.contains('show')) {
      document.getElementById('map-close-btn')?.click();
    }

    runSettingsCleanups();
    const touchUI = isMobileTouchUI();
    const clickMoveRowTitle = pillClickMove?.closest('.cam-dd-row')?.querySelector('.cam-dd-title');
    if (clickMoveRowTitle) {
      const rawCmTitle = touchUI ? '点地移动' : '鼠标操作';
      clickMoveRowTitle.dataset.i18nZh = rawCmTitle;
      clickMoveRowTitle.textContent = tr(rawCmTitle);
    }
    const c = settingsDropdownBody;
    c.textContent = '';
    syncCamPillsUI();

    const makeGroup = (labelText) => {
      const g = el('div', 'set-dd-group');
      g.appendChild(el('div', 'set-dd-lbl', labelText));
      return g;
    };

    // 1. 画面画质（普通 / 优质 / 极致 HD-2D）
    const gQual = makeGroup('画面画质');
    const curQual = getQuality ? getQuality() : (settings.quality || 'high');
    const rowQual = el('div', 'set-seg-row');
    const qualBtns = [];
    for (const [k, label] of [['normal', '普通'], ['high', '优质'], ['ultra', '极致']]) {
      const b = el('button', `set-seg-btn${curQual === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.quality = k;
        saveSettings();
        if (setQuality) setQuality(k);
        qualBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      qualBtns.push(b);
      rowQual.appendChild(b);
    }
    gQual.appendChild(rowQual);
    c.appendChild(gQual);

    // 3. 跑步速度（默认中等 = 原默认速度，左右分设更慢一档与更快一档）
    const gSpd = makeGroup('跑步速度');
    const rowSpd = el('div', 'set-seg-row');
    const spdBtns = [];
    const curSpdKey = settings.speed === 'swift' ? 'fast' : (settings.speed === 'slow' || settings.speed === 'fast' ? settings.speed : 'std');
    for (const [k, label] of [['slow', '较慢'], ['std', '中等'], ['fast', '较快']]) {
      const b = el('button', `set-seg-btn${curSpdKey === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.speed = k;
        saveSettings();
        player.setSpeedMode(k);
        spdBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      spdBtns.push(b);
      rowSpd.appendChild(b);
    }
    gSpd.appendChild(rowSpd);
    c.appendChild(gSpd);

    // 4. 光线时段（前 3 项：白天 / 黄昏 / 夜晚；细竖线分隔；后 2 项：晴天 / 下雪 独立天气切换）
    const gTime = makeGroup('光线时段');
    const rowTime = el('div', 'set-seg-row five-split');
    const timeBtns = [];
    const curTpRaw = getTimePreset ? getTimePreset() : (settings.timePreset || 'day');
    const curTp = (curTpRaw === 'sunset' || curTpRaw === 'night') ? curTpRaw : 'day';
    for (const [k, label] of [['day', '白天'], ['sunset', '黄昏'], ['night', '夜晚']]) {
      const b = el('button', `set-seg-btn${curTp === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.timePreset = k;
        saveSettings();
        setTimePreset(k);
        timeBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      timeBtns.push(b);
      rowTime.appendChild(b);
    }
    const timeWeatherSep = el('span', 'set-seg-divider');
    timeWeatherSep.setAttribute('aria-hidden', 'true');
    rowTime.appendChild(timeWeatherSep);
    const weatherBtns = [];
    const curSnow = getSnowEnabled ? !!getSnowEnabled() : settings.snowMode === true;
    for (const [val, label] of [[false, '晴天'], [true, '下雪']]) {
      const b = el('button', `set-seg-btn${curSnow === val ? ' on' : ''}`, label);
      b.type = 'button';
      b._v = val;
      b.onclick = () => {
        const prev = getSnowEnabled ? !!getSnowEnabled() : settings.snowMode === true;
        settings.snowMode = val;
        saveSettings();
        if (setSnowEnabled) setSnowEnabled(val, true);
        weatherBtns.forEach(x => x.classList.toggle('on', x._v === val));
        if (prev !== val) {
          showBanner(val ? '已切换为下雪天气' : '已切换为晴天');
        }
      };
      weatherBtns.push(b);
      rowTime.appendChild(b);
    }
    gTime.appendChild(rowTime);
    c.appendChild(gTime);

    // 4. 操作按键（自定义按键 + 自定义按键位置；移动端仅显示触控按键位置）
    const gKb = makeGroup('操作按键');
    gKb.classList.add('set-g-full', 'set-g-kb');
    const kbRow = el('div', `set-kb-row${touchUI ? ' single' : ''}`);
    if (!touchUI) {
      const kbBtn = el('button', 'set-seg-btn set-kb-btn');
      kbBtn.id = 'btn-open-keybinds';
      kbBtn.type = 'button';
      const kbSummary = el('span', 'set-kb-summary');
      const syncKbSummary = () => {
        const mv = getMoveKeysCompactLabel();
        const ob = tr(formatKeyCode(getBind('orbitMouse')));
        kbSummary.textContent = isDefaultKeybinds() ? `${mv} · ${ob}` : `${tr('已自定义')} · ${mv}`;
        kbSummary.classList.toggle('custom', !isDefaultKeybinds());
      };
      syncKbSummary();
      kbBtn.append(
        el('span', 'set-kb-lbl', '自定义按键'),
        el('span', 'set-kb-right'),
      );
      kbBtn.lastChild.append(kbSummary, el('span', 'set-kb-chev', '›'));
      kbBtn.onclick = () => {
        closeSettingsDropdown();
        showKeybindsModal();
      };
      kbRow.appendChild(kbBtn);
      onSettingsCleanup(onKeybindsChange(syncKbSummary));
      onSettingsCleanup(onLangChange(syncKbSummary));
    }

    // 触控自定义按键位置（方向键 / 交互键 / 交互副键）
    const tlBtn = el('button', 'set-seg-btn set-kb-btn');
    tlBtn.id = 'btn-open-touch-layout';
    tlBtn.type = 'button';
    const tlSummary = el('span', 'set-kb-summary');
    const syncTlSummary = () => {
      const isCust = hasCustomTouchLayout();
      tlSummary.textContent = isCust ? tr('已自定义') : tr('默认位置');
      tlSummary.classList.toggle('custom', isCust);
    };
    syncTlSummary();
    tlBtn.append(
      el('span', 'set-kb-lbl', '自定义按键位置'),
      el('span', 'set-kb-right'),
    );
    tlBtn.lastChild.append(tlSummary, el('span', 'set-kb-chev', '›'));
    tlBtn.onclick = () => {
      closeSettingsDropdown();
      openTouchLayoutEditor({ showBanner });
    };
    kbRow.appendChild(tlBtn);
    gKb.appendChild(kbRow);

    c.appendChild(gKb);
    onSettingsCleanup(onTouchLayoutChange(syncTlSummary));
    onSettingsCleanup(onLangChange(syncTlSummary));

    // 7. 账号操作（纯按钮区，不堆叠冗余账号/邮箱说明文字）
    if (hasServerSession) {
      const gAcc = el('div', 'set-dd-group set-g-full set-g-acc');
      const rowAcc = el('div', 'set-seg-row two set-acc-actions');
      const bindBtn = el('button', `set-seg-btn${me.emailBound ? '' : ' primary'}`, me.emailBound ? '更换邮箱' : '绑定邮箱');
      bindBtn.type = 'button';
      bindBtn.onclick = () => {
        closeSettingsDropdown();
        showEmailBindModal(true);
      };
      const outBtn = el('button', 'set-seg-btn', '退出登录');
      outBtn.type = 'button';
      outBtn.onclick = () => {
        closeSettingsDropdown();
        doLogout();
      };
      rowAcc.append(bindBtn, outBtn);
      gAcc.appendChild(rowAcc);
      if (me?.role === 'admin') {
        const wbBtn = el('button', 'set-seg-btn primary', '打开运营与审核工作台');
        wbBtn.type = 'button';
        wbBtn.onclick = () => {
          closeSettingsDropdown();
          window.open('/api/feishu/workbench?tab=analytics', '_blank', 'noopener');
        };
        gAcc.appendChild(wbBtn);
      }
      if (me?.role === 'admin' || me?.cocreator) {
        const stBtn = el('button', 'set-seg-btn primary', me?.role === 'admin' ? '打开四校区共创工作台' : '打开四校区共创工作台（共创者）');
        stBtn.type = 'button';
        stBtn.onclick = () => {
          closeSettingsDropdown();
          window.open('/api/studio-cloud/page', '_blank', 'noopener');
        };
        gAcc.appendChild(stBtn);
      }
      c.appendChild(gAcc);
    }

    if (fromProfile) {
      const backBtn = el('button', 'set-seg-btn set-g-full', '返回个人主页');
      backBtn.type = 'button';
      backBtn.onclick = () => {
        closeSettingsDropdown();
        showProfile();
      };
      c.appendChild(backBtn);
    }

    const verInfo = window.__CAMPUS_VERSION__;
    const foot = el('div', 'set-dd-foot set-g-full');
    foot.appendChild(el('span', null, `QQ群：0000000000${verInfo?.version ? ` · ${verInfo.version}` : ''}`));
    if (typeof window.__openCampusChangelog === 'function') {
      const clBtn = el('button', 'settings-ver-link', '版本更新记录');
      clBtn.type = 'button';
      clBtn.onclick = () => window.__openCampusChangelog();
      foot.appendChild(clBtn);
    }
    c.appendChild(foot);

    syncCamPillsUI();
    settingsDropdown.classList.add('open');
    if (btnSettings) btnSettings.setAttribute('aria-expanded', 'true');
    syncDockActive();

    if (settingsDropdownScroll) {
      if (opts.expandApi) {
        requestAnimationFrame(() => {
          apiAcc.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      } else {
        settingsDropdownScroll.scrollTop = 0;
      }
    }
  }

  function showKeybindsModal() {
    trackFeature('ui_keybinds');
    let listeningId = null;
    let noticeText = '';
    let noticeKind = ''; // '' | 'ok' | 'warn' | 'err'

    openModal((c) => {
      c.classList.add('kb-modal-card');
      c.appendChild(headerEl('自定义按键设置'));

      const tip = el('div', 'kb-tip', '点击任意按键后按下新键即可修改（冲突自动互换，ESC 取消；Mac 触控板支持双指左右滑转视角）');
      const notice = el('div', 'kb-notice');
      const body = el('div', 'kb-sections');

      const GROUPS = [
        { id: 'move', title: '移动与漫游' },
        { id: 'action', title: '交互与快捷键' },
        { id: 'camera', title: '视角与镜头控制' },
      ];

      const foot = el('div', 'kb-foot');
      const btnReset = el('button', 'kb-btn-reset', '恢复默认按键');
      btnReset.id = 'btn-kb-reset';
      btnReset.type = 'button';
      const btnDone = el('button', 'kb-btn-done', '完成');
      btnDone.id = 'btn-kb-done';
      btnDone.type = 'button';
      btnDone.onclick = () => closeModal();
      foot.append(btnReset, btnDone);

      c.append(tip, notice, body, foot);

      const syncNotice = () => {
        notice.textContent = noticeText ? tr(noticeText) : '';
        notice.className = `kb-notice${noticeKind ? ` ${noticeKind}` : ''}`;
      };

      const persistToSettings = () => {
        settings.keybinds = { ...getKeybinds(), _orbitRightV2: true };
        saveSettings();
      };

      const render = () => {
        body.textContent = '';
        const cur = getKeybinds();
        for (const grp of GROUPS) {
          const items = KEYBIND_SCHEMA.filter((s) => s.group === grp.id);
          if (!items.length) continue;
          const sec = el('div', 'kb-sec');
          sec.appendChild(el('div', 'kb-sec-title', grp.title));
          const list = el('div', 'kb-list');

          for (const item of items) {
            const row = el('div', 'kb-row');
            const isModified = cur[item.id] !== DEFAULT_KEYBINDS[item.id];
            const lblWrap = el('div', 'kb-row-lbl');
            if (isModified) lblWrap.appendChild(el('span', 'kb-mod-dot'));
            lblWrap.appendChild(el('span', null, item.label));
            row.appendChild(lblWrap);

            if (item.type === 'mouse') {
              const segs = el('div', 'kb-mouse-segs');
              for (const opt of MOUSE_ORBIT_OPTIONS) {
                const mb = el('button', `kb-mouse-btn${cur[item.id] === opt.code ? ' on' : ''}`, opt.label);
                mb.type = 'button';
                mb.dataset.kbMouse = opt.code;
                mb.onclick = (ev) => {
                  ev.stopPropagation();
                  listeningId = null;
                  const r = setBind(item.id, opt.code);
                  if (r.ok && r.changed) {
                    persistToSettings();
                    noticeKind = 'ok';
                    noticeText = `旋转视角已改为：${tr(opt.label)}`;
                  }
                  render();
                };
                segs.appendChild(mb);
              }
              row.appendChild(segs);
            } else {
              const isListening = listeningId === item.id;
              const cap = el('button', `kb-cap${isListening ? ' listening' : ''}${isModified ? ' modified' : ''}`);
              cap.type = 'button';
              cap.dataset.kbId = item.id;
              if (isListening) {
                cap.textContent = tr('请按任意键…');
              } else {
                cap.dataset.i18nSkip = '1';
                cap.textContent = formatKeyCode(cur[item.id]);
              }
              cap.onclick = (ev) => {
                ev.stopPropagation();
                if (listeningId === item.id) {
                  listeningId = null;
                  noticeKind = '';
                  noticeText = '';
                } else {
                  listeningId = item.id;
                  noticeKind = 'warn';
                  noticeText = `请按下「${tr(item.label)}」的新按键（ESC 取消）`;
                }
                render();
              };
              row.appendChild(cap);
            }
            list.appendChild(row);
          }

          sec.appendChild(list);
          body.appendChild(sec);
        }

        btnReset.disabled = isDefaultKeybinds();
        syncNotice();
      };

      btnReset.onclick = (ev) => {
        ev.stopPropagation();
        listeningId = null;
        resetKeybinds();
        persistToSettings();
        noticeKind = 'ok';
        noticeText = '已恢复默认按键';
        showBanner('已恢复默认按键');
        render();
      };

      // 点击弹窗内空白区域取消正在录入的按键状态
      const onCardClick = (ev) => {
        if (!listeningId) return;
        if (ev.target instanceof Element && ev.target.closest('.kb-cap')) return;
        listeningId = null;
        noticeKind = '';
        noticeText = '';
        render();
      };
      c.addEventListener('click', onCardClick);

      // 接入全局捕获监听首位：优先级高于全局 ESC 关弹窗与游戏内快捷键，杜绝穿透
      const onCaptureKeyDown = (e) => {
        if (!listeningId) return false;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return true;

        if (e.code === 'Escape' || e.key === 'Escape') {
          listeningId = null;
          noticeKind = '';
          noticeText = '已取消按键录入';
          render();
          return true;
        }

        const code = resolveEventKeyCode(e) || e.code || '';
        if (!isValidKeyCode(code)) {
          noticeKind = 'err';
          noticeText = '该系统保留键不可绑定，请更换其他按键';
          syncNotice();
          return true;
        }

        const targetItem = KEYBIND_SCHEMA.find((s) => s.id === listeningId);
        const res = setBind(listeningId, code);
        listeningId = null;
        if (!res.ok) {
          noticeKind = 'err';
          noticeText = '按键设置失败，请重试';
          render();
          return true;
        }

        persistToSettings();
        const keyLabel = formatKeyCode(code);
        if (res.swappedId) {
          const swappedItem = KEYBIND_SCHEMA.find((s) => s.id === res.swappedId);
          noticeKind = 'ok';
          noticeText = `「${tr(targetItem?.label || '')}」→ ${keyLabel}（已与「${tr(swappedItem?.label || '')}」互换）`;
        } else {
          noticeKind = 'ok';
          noticeText = `「${tr(targetItem?.label || '')}」已设为 ${keyLabel}`;
        }
        render();
        return true;
      };

      keybindCaptureHandler = onCaptureKeyDown;
      onModalCleanup(() => {
        listeningId = null;
        if (keybindCaptureHandler === onCaptureKeyDown) keybindCaptureHandler = null;
        c.removeEventListener('click', onCardClick);
      });

      render();
    }, 'settings');
  }

  if (btnProfile) {
    btnProfile.onclick = () => {
      const justClosedSettings = (performance.now() - settingsClosedAtPointerMs) < 350;
      if (modalOpen && activeModalKind === 'profile') closeModal();
      else if (isBladeOpen('profile')) {
        if (!justClosedSettings) closeBlade('profile');
      } else {
        showProfile();
      }
    };
  }
  if (btnSettings) {
    btnSettings.onclick = (e) => {
      e.stopPropagation();
      if (isSettingsOpen()) closeSettingsDropdown();
      else showSettings(false);
    };
  }
  if (btnSettingsClose) {
    btnSettingsClose.onclick = (e) => {
      e.stopPropagation();
      closeSettingsDropdown();
    };
  }

  // ==================================================
  // 2B. 虚拟社区（按需懒加载模块与打开/关闭控制）
  // ==================================================
  const loadVirtualCommunityChunk = createLazyChunkLoader({
    primaryImport: () => import('./community-ui.js'),
    targetPathRe: /^(?:\/chunks\/community-ui-[A-Za-z0-9_-]+\.js|\/demo3d\/community\/community-ui\.js)$/,
    devFallbackRel: './community-ui.js',
    validateModule: (mod) => typeof mod?.createVirtualCommunityUI === 'function',
  });
  let virtualCommunity = null;
  let virtualCommunityPromise = null;
  let pendingForumTarget = null;
  let hasPendingForumOpen = false;
  let pendingForumOpenPromise = null;

  function isForumOpen() {
    return !!(virtualCommunity && virtualCommunity.isOpen());
  }

  function ensureVirtualCommunity() {
    if (virtualCommunity) return Promise.resolve(virtualCommunity);
    if (!virtualCommunityPromise) {
      virtualCommunityPromise = loadVirtualCommunityChunk().then(({ createVirtualCommunityUI }) => {
        if (!virtualCommunity) {
          virtualCommunity = createVirtualCommunityUI({
            api,
            showBanner,
            getMe: () => (hasServerSession && me ? {
              id: me.id,
              name: '',
              pixelCodeSeed: me.pixelCodeSeed || String(me.id),
              vstatus: me.v || me.vstatus || 'none',
              role: me.role,
              studyTags: normalizeStudyTags(me.studyTags),
              studyStats: me.studyStats || null,
            } : null),
            onStudyTagsChanged: (nextTags) => {
              if (me && hasServerSession) {
                me = { ...me, studyTags: normalizeStudyTags(nextTags) };
                if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
                  renderProfileBladeSelf(false);
                }
              }
            },
            onStudyStatsChanged: (nextStats) => {
              if (me && hasServerSession && nextStats) {
                me = { ...me, studyStats: { ...nextStats } };
                if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
                  renderProfileBladeSelf(false);
                }
              }
            },
            getFriendRemark: (uid) => getFriendRemark(uid),
            getSelfRemark: () => getSelfRemark(),
            isFriendUser: (uid) => isFriendUserId(uid),
            renderPixelAvatarEl: (uObj, sz, opts) => makeMiniAvatarEl(uObj, sz, opts),
            isGuest: () => isGuestMode(),
            requireAuth: (msg, cb) => { closeForumDrawer(); requireAuth(msg, cb); },
            openVerify: () => { closeForumDrawer(); showVerif(); },
            getPlayerOutfit: () => ({ ...currentOutfit }),
            getTimePreset: () => (getTimePreset ? getTimePreset() : settings.timePreset),
            getQuality: () => (getQuality ? getQuality() : settings.quality),
            getPowerSave: () => (getPowerSave ? !!getPowerSave() : !!settings.powerSave),
            getClickMove: () => (getClickMove ? !!getClickMove() : !!settings.clickMove),
            decodeSkinHash: async (hash) => {
              if (!hash) return null;
              if (skinOutfitCache.has(hash)) return skinOutfitCache.get(hash);
              const j = await fetch(`/api/skin/${hash}`).then((r) => r.json());
              if (!j || !j.skin) return null;
              const im = await loadImg(j.skin);
              const outfit = decodeSkinToOutfit(im);
              skinOutfitCache.set(hash, outfit);
              return outfit;
            },
            getLocalAiCfg: () => ({ ...aiApiCfg }),
            callLocalAiCompletion: requestXiaoxiaoCompletion,
            sendWsPacket: (pkt) => sendWS(pkt),
            openMyProfile: (tab = 'info') => {
              if (tab === 'info' && isBladeOpen('profile') && profileBladeMode !== 'other') {
                closeBlade('profile');
              } else {
                showProfile({ tab });
              }
            },
            openUserProfile: (uid) => showUserProfile(uid),
            toggleFriendsPanel: () => toggleFriendsPanel(),
            getFriendBadgeState: () => ({
              pending: Number(friendsState.pendingCount || me?.pendingFriendRequests || 0),
              online: Number(friendsState.onlineFriendCount || 0),
            }),
            openShooterGame: () => openShooterFromPlaza(),
            openNekketsuGame: (modeId = 0) => openNekketsuFromPlaza(modeId),
            openBeijing1Game: () => openBeijing1FromPlaza(),
            onOpenChange: (isOpen) => {
              syncBladeStackDOM();
              syncDockActive();
              if (isOpen) {
                if (clearMovementKeys) clearMovementKeys();
                if (player.isRiding && player.isRiding()) player.dismountVehicle();
              }
            },
          });
          if (typeof window !== 'undefined') {
            window.__campusCommunity = virtualCommunity;
            window.__openCampusForum = (t = null) => openForumDrawerSafe(t);
          }
        }
        return virtualCommunity;
      }).catch((err) => {
        virtualCommunityPromise = null;
        console.error('[CampusCommunity] lazy load failed:', err);
        const touchUI = isMobileTouchUI();
        showBanner(err?.chunkNotFound
          ? (touchUI ? '页面已热更，请刷新页面后重进' : '页面已热更，请按 F5 刷新页面后重进')
          : (touchUI ? '自习空间加载失败，请重试或刷新页面' : '自习空间加载失败，请重试或按 F5 刷新页面'));
        throw err;
      });
    }
    return virtualCommunityPromise;
  }

  function openForumDrawer(target = null) {
    trackFeature('ui_community');
    closeXiaoxiaoChat();
    closeSettingsDropdown();
    closeLangDropdown();
    if (isSinglePageBladeMode()) closeAllBlades();
    if (modalOpen) closeModal();
    if (virtualCommunity) {
      virtualCommunity.open(target);
      syncBladeStackDOM();
      return Promise.resolve(virtualCommunity);
    }
    pendingForumTarget = target;
    hasPendingForumOpen = true;
    if (!pendingForumOpenPromise) {
      showBanner('正在加载自习空间…');
      pendingForumOpenPromise = ensureVirtualCommunity().then((vc) => {
        const finalTarget = pendingForumTarget;
        const shouldOpen = hasPendingForumOpen;
        pendingForumTarget = null;
        hasPendingForumOpen = false;
        pendingForumOpenPromise = null;
        if (shouldOpen) {
          vc.open(finalTarget);
          syncBladeStackDOM();
        }
        return vc;
      }).catch((err) => {
        pendingForumTarget = null;
        hasPendingForumOpen = false;
        pendingForumOpenPromise = null;
        throw err;
      });
    } else if (!bannerEl?.classList.contains('show')) {
      showBanner('正在加载自习空间…');
    }
    return pendingForumOpenPromise;
  }

  function openForumDrawerSafe(target = null) {
    return openForumDrawer(target).catch(() => null);
  }

  if (typeof window !== 'undefined') {
    window.__openCampusForum = (target = null) => openForumDrawerSafe(target);
    window.__campusRailActions = {
      openPlaza: () => openForumDrawerSafe({ mode: 'plaza' }),
      openBeijing1: () => openBeijing1FromPlaza(),
      openClubHub: () => openForumDrawerSafe({ mode: 'club_hub' }),
      openVhStudio: () => openForumDrawerSafe({ mode: 'vh_studio' }),
      openClub: (clubId) => openForumDrawerSafe({ clubId }),
      toggleFriends: () => toggleFriendsPanel(),
      openProfile: (tab = 'info') => {
        if (tab === 'info' && isBladeOpen('profile') && profileBladeMode !== 'other') {
          closeBlade('profile');
        } else {
          showProfile({ tab });
        }
      },
      closeAllBlades: () => closeAllBlades(),
      syncBlades: () => syncBladeStackDOM(),
      getMyClubs: () => (virtualCommunity?.getMyClubs?.() || []),
      getFriendBadgeState: () => ({
        pending: Number(friendsState.pendingCount || me?.pendingFriendRequests || 0),
        online: Number(friendsState.onlineFriendCount || 0),
      }),
    };
  }

  function closeForumDrawer(opts = {}) {
    hasPendingForumOpen = false;
    pendingForumTarget = null;
    if (virtualCommunity && (virtualCommunity.isOpen() || opts?.releaseGpu)) {
      virtualCommunity.close(opts);
    }
    syncBladeStackDOM();
    syncDockActive();
  }

  // ---- 校园共创弹窗（提交 BUG / 提交建议 / 提交实景素材，图文上传直达后台） ----
  function compressBugImageFile(file, opts = {}) {
    const maxDataLen = Number(opts.maxDataLen) || (1.7 * 1024 * 1024);
    const maxDim0 = Number(opts.maxDim) || 1600;
    const initQ = Number(opts.quality) || 0.86;
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || '')) {
        reject(new Error('仅支持图片文件（JPG / PNG / WebP）'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片格式无法解析'));
        img.onload = () => {
          try {
            const render = (limit, qual) => {
              const scale = Math.min(1, limit / Math.max(img.width || 1, img.height || 1));
              const w = Math.max(1, Math.round((img.width || 1) * scale));
              const h = Math.max(1, Math.round((img.height || 1) * scale));
              const cvs = document.createElement('canvas');
              cvs.width = w;
              cvs.height = h;
              const ctx = cvs.getContext('2d');
              ctx.fillStyle = '#0c1824';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              return cvs.toDataURL('image/jpeg', qual);
            };
            let dataUrl = render(maxDim0, initQ);
            if (dataUrl.length > maxDataLen) dataUrl = render(Math.min(1280, maxDim0), 0.78);
            if (dataUrl.length > maxDataLen) dataUrl = render(960, 0.72);
            if (dataUrl.length > maxDataLen) dataUrl = render(760, 0.65);
            resolve(dataUrl);
          } catch {
            reject(new Error('图片压缩失败'));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const BUG_RECEIPTS_KEY = 'campus3d_bug_receipts_v1';
  const MAT_RECEIPTS_KEY = 'campus3d_mat_receipts_v1';
  let bugUnreadCount = 0;
  let bugHistoryCache = [];
  let activeBugHistoryRefresh = null;

  function loadReceiptsByKey(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x) => x && Number.isInteger(Number(x.id)) && Number(x.id) > 0 && typeof x.token === 'string' && x.token.length >= 8)
        .slice(0, 30)
        .map((x) => ({ id: Number(x.id), token: x.token }));
    } catch {
      return [];
    }
  }

  function saveReceiptByKey(storageKey, id, token) {
    const rid = Number(id);
    const tok = String(token || '').trim();
    if (!Number.isInteger(rid) || rid <= 0 || tok.length < 8) return;
    try {
      const prev = loadReceiptsByKey(storageKey).filter((x) => x.id !== rid);
      prev.unshift({ id: rid, token: tok });
      localStorage.setItem(storageKey, JSON.stringify(prev.slice(0, 30)));
    } catch {}
  }

  const loadBugReceipts = () => loadReceiptsByKey(BUG_RECEIPTS_KEY);
  const saveBugReceipt = (id, token) => saveReceiptByKey(BUG_RECEIPTS_KEY, id, token);
  const loadMatReceipts = () => loadReceiptsByKey(MAT_RECEIPTS_KEY);
  const saveMatReceipt = (id, token) => saveReceiptByKey(MAT_RECEIPTS_KEY, id, token);

  function syncBugUnreadBadge() {
    if (!btnBugReport) return;
    const n = Math.max(0, Number(bugUnreadCount || 0));
    btnBugReport.classList.toggle('has-bug-unread', n > 0);
    if (n > 0) {
      btnBugReport.setAttribute('data-unread', n > 9 ? '9+' : String(n));
    } else {
      btnBugReport.removeAttribute('data-unread');
    }
  }

  async function fetchMyBugReports({ silent = false } = {}) {
    if (!apiAvailable) return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    const bugReceipts = loadBugReceipts();
    const matReceipts = loadMatReceipts();
    if (isGuestMode() && !bugReceipts.length && !matReceipts.length) {
      bugHistoryCache = [];
      bugUnreadCount = 0;
      syncBugUnreadBadge();
      return { list: [], unreadCount: 0 };
    }
    try {
      const [bugRes, matRes] = await Promise.all([
        (!isGuestMode() || bugReceipts.length)
          ? api('/api/bug-report/mine', { receipts: bugReceipts }).catch(() => ({ list: [], unreadCount: 0 }))
          : Promise.resolve({ list: [], unreadCount: 0 }),
        (!isGuestMode() || matReceipts.length)
          ? api('/api/materials/mine', { receipts: matReceipts }).catch(() => ({ list: [], unreadCount: 0 }))
          : Promise.resolve({ list: [], unreadCount: 0 }),
      ]);
      const bugList = (Array.isArray(bugRes?.list) ? bugRes.list : []).map((x) => ({
        ...x,
        kind: x.category === '提交建议' ? 'suggest' : 'bug',
      }));
      const matList = (Array.isArray(matRes?.list) ? matRes.list : []).map((x) => ({
        ...x,
        kind: 'material',
      }));
      bugHistoryCache = [...bugList, ...matList]
        .sort((a, b) => (Number(b.created || 0) - Number(a.created || 0)) || (Number(b.id || 0) - Number(a.id || 0)))
        .slice(0, 60);
      bugUnreadCount = Number(bugRes?.unreadCount || 0) + Number(matRes?.unreadCount || 0);
      syncBugUnreadBadge();
      return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    } catch (e) {
      if (!silent) throw e;
      return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    }
  }

  async function markMyBugRepliesRead(bugIds = [], matIds = []) {
    if (!apiAvailable) return;
    const bugReceipts = loadBugReceipts();
    const matReceipts = loadMatReceipts();
    try {
      const tasks = [];
      if ((bugIds.length || !matIds.length) && (!isGuestMode() || bugReceipts.length)) {
        tasks.push(api('/api/bug-report/read', { ids: bugIds, receipts: bugReceipts }).catch(() => null));
      }
      if ((matIds.length || !bugIds.length) && (!isGuestMode() || matReceipts.length)) {
        tasks.push(api('/api/materials/read', { ids: matIds, receipts: matReceipts }).catch(() => null));
      }
      await Promise.all(tasks);
      bugHistoryCache = bugHistoryCache.map((it) => ({ ...it, hasUnreadReply: false }));
      bugUnreadCount = 0;
      syncBugUnreadBadge();
    } catch {}
  }

  function fmtBugTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function openBugImgLightbox(src) {
    if (!src) return;
    const ov = el('div', 'bug-img-lightbox');
    const im = document.createElement('img');
    im.src = src;
    im.alt = 'BUG 截图预览';
    const closeBtn = el('button', 'bug-img-lb-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', tr('关闭'));
    const destroy = () => { ov.remove(); };
    closeBtn.onclick = destroy;
    ov.onclick = (e) => { if (e.target === ov) destroy(); };
    ov.append(closeBtn, im);
    document.body.appendChild(ov);
  }

  // ---- 违规举报弹窗（举报违规发言 / 违规 ID / 游戏内作弊，后台核实属实后仅首位执法者获 +1 执法金点） ----
  function openViolationReportModal(preset = {}) {
    if (isGuestMode()) {
      requireAuth('请先登录后再提交违规举报（核实属实后可获得 +1 执法金点）', () => openViolationReportModal(preset));
      return;
    }
    closePlayerContextMenu();
    closeSettingsDropdown();
    closeLangDropdown();
    openModal((card) => {
      card.classList.add('bug-modal-card', 'vr-modal-card');
      card.appendChild(headerEl('举报违规行为'));

      const tabRow = el('div', 'bug-tabs');
      const tabForm = el('button', 'bug-tab-btn active', '提交举报');
      tabForm.type = 'button';
      const tabMine = el('button', 'bug-tab-btn', '我的举报记录');
      tabMine.type = 'button';
      tabRow.append(tabForm, tabMine);
      card.appendChild(tabRow);

      const paneForm = el('div', 'bug-pane');
      const paneMine = el('div', 'bug-pane');
      paneMine.hidden = true;
      card.append(paneForm, paneMine);

      const ruleTip = el('div', 'vr-rule-tip', '核实确有其事后，仅【首位】有效举报者奖励 +1 执法金点（满 5 点解锁金名，满 50 点获「校园卫士」）');
      paneForm.appendChild(ruleTip);

      let selCat = ['chat', 'bad_id', 'cheat'].includes(preset.category) ? preset.category : 'chat';
      const catRow = el('div', 'vr-cat-row');
      const catDefs = [
        ['chat', '违规发言'],
        ['bad_id', '违规 ID/资料'],
        ['cheat', '游戏内作弊'],
      ];
      const catBtns = new Map();
      for (const [cid, lbl] of catDefs) {
        const b = el('button', `cocreate-mode-btn${selCat === cid ? ' active' : ''}`, lbl);
        b.type = 'button';
        b.onclick = () => {
          selCat = cid;
          for (const [k, btn] of catBtns) btn.classList.toggle('active', k === selCat);
        };
        catBtns.set(cid, b);
        catRow.appendChild(b);
      }
      paneForm.appendChild(catRow);

      const fTarget = el('div', 'bug-field');
      fTarget.appendChild(el('div', 'bug-field-head', '被举报玩家 ID *'));
      const targetInp = el('input', 'vr-input');
      targetInp.type = 'text';
      targetInp.maxLength = 36;
      targetInp.placeholder = '输入被举报玩家的 ID / 昵称或 8 位校园号…';
      targetInp.value = String(preset.targetName || '').trim();
      targetInp.addEventListener('keydown', (e) => e.stopPropagation());
      targetInp.addEventListener('keyup', (e) => e.stopPropagation());
      fTarget.appendChild(targetInp);
      paneForm.appendChild(fTarget);

      const fEv = el('div', 'bug-field');
      fEv.appendChild(el('div', 'bug-field-head', '违规内容 / 证据说明 *'));
      const touchUI = isMobileTouchUI();
      const evTa = el('textarea', 'bug-textarea');
      evTa.maxLength = 1200;
      evTa.placeholder = tr(touchUI
        ? '请填写违规发言原文、违规 ID 说明或作弊行为经过（可附截图）…'
        : '请填写违规发言原文、违规 ID 说明或作弊行为经过（支持直接 Ctrl+V 粘贴截图）…');
      evTa.value = String(preset.evidence || '').trim();
      evTa.addEventListener('keydown', (e) => e.stopPropagation());
      evTa.addEventListener('keyup', (e) => e.stopPropagation());
      fEv.appendChild(evTa);
      paneForm.appendChild(fEv);

      const vrImgs = [];
      const fImg = el('div', 'bug-field');
      fImg.appendChild(el('div', 'bug-field-head', '补充截图（可选，最多 2 张）'));
      const upBar = el('div', 'bug-upload-bar');
      const fInp = document.createElement('input');
      fInp.type = 'file'; fInp.accept = 'image/*'; fInp.multiple = true; fInp.hidden = true;
      const btnPick = el('button', 'bug-upload-btn', '选择截图');
      btnPick.type = 'button';
      btnPick.onclick = () => fInp.click();
      const upHint = el('span', 'bug-upload-hint', touchUI ? '支持相册选图（0/2）' : '支持选图或 Ctrl+V 粘贴（0/2）');
      const thumbs = el('div', 'bug-thumbs');
      upBar.append(btnPick, upHint, fInp);
      fImg.append(upBar, thumbs);
      paneForm.appendChild(fImg);

      const renderVrThumbs = () => {
        thumbs.textContent = '';
        upHint.textContent = tr(touchUI
          ? `支持相册选图（${vrImgs.length}/2）`
          : `支持选图或 Ctrl+V 粘贴（${vrImgs.length}/2）`);
        vrImgs.forEach((dataUrl, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = dataUrl;
          const rm = el('button', 'bug-thumb-rm', '×');
          rm.type = 'button';
          rm.onclick = () => { vrImgs.splice(idx, 1); renderVrThumbs(); };
          item.append(im, rm);
          thumbs.appendChild(item);
        });
      };
      const addVrFiles = async (files) => {
        for (const f of Array.from(files || [])) {
          if (vrImgs.length >= 2) break;
          if (!f || !/^image\//.test(f.type || '')) continue;
          try {
            const url = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = reject;
              r.readAsDataURL(f);
            });
            if (url) vrImgs.push(url);
          } catch {}
        }
        renderVrThumbs();
      };
      fInp.onchange = () => { addVrFiles(fInp.files); fInp.value = ''; };
      card.addEventListener('paste', (e) => {
        const files = [];
        for (const it of Array.from(e.clipboardData?.items || [])) {
          if (it.kind === 'file' && /^image\//.test(it.type)) {
            const f = it.getAsFile();
            if (f) files.push(f);
          }
        }
        if (files.length) addVrFiles(files);
      });

      const errEl = el('div', 'err');
      paneForm.appendChild(errEl);

      const acts = el('div', 'bug-acts');
      const btnCancel = el('button', 'bug-cancel-btn', '取消');
      btnCancel.type = 'button';
      btnCancel.onclick = closeModal;
      const btnSubmit = el('button', 'bug-submit-btn', '提交举报');
      btnSubmit.type = 'button';
      btnSubmit.onclick = async () => {
        errEl.textContent = '';
        const targetName = targetInp.value.trim();
        const evidence = evTa.value.trim();
        if (!targetName) { errEl.textContent = tr('请填写被举报玩家 ID'); return; }
        if (evidence.length < 4) { errEl.textContent = tr('请至少填写 4 个字的违规说明'); return; }
        btnSubmit.disabled = true;
        btnSubmit.textContent = tr('提交中…');
        try {
          const r = await api('/api/violation-report', {
            category: selCat,
            targetName,
            evidence,
            images: vrImgs.slice(0, 2),
            campus: activeCampusId,
          });
          showBanner(`举报已提交 (#${r.id || ''})`);
          vrImgs.length = 0;
          evTa.value = '';
          renderVrThumbs();
          switchTab('mine');
        } catch (e) {
          errEl.textContent = tr(e?.message || '提交失败，请稍后重试');
        } finally {
          btnSubmit.disabled = false;
          btnSubmit.textContent = tr('提交举报');
        }
      };
      acts.append(btnCancel, btnSubmit);
      paneForm.appendChild(acts);

      const mineList = el('div', 'bug-hist-list');
      paneMine.appendChild(mineList);

      async function loadMyViolations() {
        mineList.textContent = '';
        mineList.appendChild(el('div', 'bug-hist-empty', '正在加载举报记录…'));
        try {
          const r = await fetch('/api/violation-report/mine', { credentials: 'same-origin' }).then((x) => x.json());
          const rows = Array.isArray(r?.list) ? r.list : [];
          mineList.textContent = '';
          if (!rows.length) {
            mineList.appendChild(el('div', 'bug-hist-empty', '你还没有提交过违规举报记录'));
            return;
          }
          for (const it of rows) {
            const box = el('div', 'bug-hist-item');
            const stTxt = it.status === 'verified'
              ? (it.rewarded ? '已核实 · 获 +1 金点' : '已核实（首位已领奖）')
              : (it.status === 'rejected' ? '已驳回' : '待后台核实');
            const head = el('div', 'bug-hist-top');
            head.append(
              el('span', 'bug-hist-cat', `${it.categoryLabel} · ${it.targetName}`),
              el('span', `bug-hist-st ${it.status === 'verified' ? 'ok' : (it.status === 'rejected' ? 'rej' : 'open')}`, stTxt)
            );
            box.append(head, el('div', 'bug-hist-body', it.evidence || ''));
            if (it.adminNote) {
              box.appendChild(el('div', 'bug-hist-note', `后台核实：${it.adminNote}`));
            }
            mineList.appendChild(box);
          }
        } catch {
          mineList.textContent = '';
          mineList.appendChild(el('div', 'bug-hist-empty', '读取举报记录失败'));
        }
      }

      function switchTab(t) {
        const isMine = t === 'mine';
        tabForm.classList.toggle('active', !isMine);
        tabMine.classList.toggle('active', isMine);
        paneForm.hidden = isMine;
        paneMine.hidden = !isMine;
        if (isMine) loadMyViolations();
      }
      tabForm.onclick = () => switchTab('form');
      tabMine.onclick = () => switchTab('mine');
    }, 'violation');
  }

  // ---- 点击 3D 虚拟小人或头顶名牌弹出互动菜单（查看信息 / 密聊 / 举报 ID / 举报作弊） ----
  const playerCtxMenuEl = (() => {
    const m = document.createElement('div');
    m.id = 'player-ctx-menu';
    m.className = 'player-ctx-menu';
    m.hidden = true;
    document.body.appendChild(m);
    return m;
  })();
  let _ctxMenuOpenAt = 0;

  function closePlayerContextMenu() {
    if (playerCtxMenuEl && !playerCtxMenuEl.hidden) {
      playerCtxMenuEl.hidden = true;
      playerCtxMenuEl.textContent = '';
    }
  }

  playerCtxMenuEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  window.addEventListener('pointerdown', (e) => {
    if (playerCtxMenuEl.hidden) return;
    if (performance.now() - _ctxMenuOpenAt < 80) return;
    if (!playerCtxMenuEl.contains(e.target)) closePlayerContextMenu();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePlayerContextMenu();
  });

  // 统一打开任意同学个人主页（点世界短语、点路上玩家本体或头顶名牌均直达学生卡主页）
  async function openProfileByUserIdOrName(userId) {
    closePlayerContextMenu();
    const uid = Number(userId) || 0;
    if (uid > 0) {
      showUserProfile(uid);
      return;
    }
    showBanner('访客无个人主页');
  }

  function showRemotePlayerContextMenu(entry, clientX, clientY) {
    if (!entry) return;
    _ctxMenuOpenAt = performance.now();
    playerCtxMenuEl.textContent = '';
    const isGuestTarget = !(Number(entry.userId) > 0);
    const rm = !isGuestTarget ? getFriendRemark(entry.userId) : '';

    const head = el('div', 'pcm-head');
    const nmSpan = el('span', 'pcm-name');
    nmSpan.appendChild(createIdentityEl({
      userId: entry.userId || 0,
      seed: entry.pixelCodeSeed || (entry.userId ? String(entry.userId) : ''),
      remark: rm,
      isGuest: isGuestTarget,
      size: 'sm',
    }));
    head.appendChild(nmSpan);
    if (entry.patrol?.gd) head.appendChild(el('span', 'pcm-badge guardian', '校园卫士'));
    else if (isGuestTarget) head.appendChild(el('span', 'pcm-badge', '访客'));
    playerCtxMenuEl.appendChild(head);

    const addItem = (ico, label, cls, onClick) => {
      const b = el('button', `pcm-item ${cls || ''}`);
      b.type = 'button';
      b.append(el('span', 'pcm-ico', ico), el('span', 'pcm-lbl', label));
      b.onclick = (e) => {
        e.stopPropagation();
        closePlayerContextMenu();
        onClick();
      };
      playerCtxMenuEl.appendChild(b);
    };

    addItem('', '查看信息', '', async () => {
      if (entry.userId > 0) {
        showUserProfile(entry.userId);
        return;
      }
      showBanner('该玩家为未登录访客，暂无个人主页信息');
    });

    // 靠近 3.8 米内的在线同学：可单独牵手或松开与 TA 的手（飞行牵手期间领飞方不可松手）
    const distToEntry = Math.hypot((entry.wx || 0) - player.position.x, (entry.wz || 0) - player.position.z);
    if (distToEntry <= 3.8 && !entry.vehicleCtrl?.isCar && !(entry.patrol && (entry.patrol.sm || entry.patrol.dz)) && !patrolCtrl?.isCarryFlyLocked?.()) {
      const alreadyLinked = handHold.left === entry.id || handHold.right === entry.id;
      if (alreadyLinked) {
        addItem('', '松开牵手', '', () => {
          releaseHands(entry.id);
        });
      } else if (getSelfHandCount() < 2) {
        addItem('', '牵手', '', () => {
          requestHandHoldTarget(entry);
        });
      }
    }

    addItem('', '举报作弊', 'danger', () => {
      openViolationReportModal({
        category: 'cheat',
        targetName: isGuestTarget ? '' : `UID:${entry.userId}`,
        evidence: isGuestTarget ? '' : `举报玩家（UID:${entry.userId}）在校园内存在异常/作弊行为：`,
      });
    });

    // 禁烟抓捕向所有人开放（1 人身位内，游客与注册玩家均不限）
    if (patrolCtrl && entry.patrol && entry.patrol.sm) {
      const d = Math.hypot((entry.wx || 0) - player.position.x, (entry.wz || 0) - player.position.z);
      if (d <= 2.6) {
        addItem('', '抓捕吸烟', 'arrest', () => {
          patrolCtrl.requestArrest(entry.id);
        });
      }
    }

    playerCtxMenuEl.hidden = false;
    const mw = 172;
    const mh = playerCtxMenuEl.offsetHeight || 190;
    const left = Math.max(10, Math.min(window.innerWidth - mw - 10, clientX + 10));
    const top = Math.max(10, Math.min(window.innerHeight - mh - 10, clientY - 12));
    playerCtxMenuEl.style.left = `${left}px`;
    playerCtxMenuEl.style.top = `${top}px`;
  }

  const _pickRay = new THREE.Raycaster();
  const _pickNdc = new THREE.Vector2();
  const _pickP0 = new THREE.Vector3();
  const _pickP1 = new THREE.Vector3();

  function findRemotePlayerAtScreen(clientX, clientY, { isTouch = false } = {}) {
    if (parallelWorldMode || photoModeActive || !others.size) return null;
    const cam = getCamera();
    if (!cam) return null;
    cam.updateMatrixWorld();
    const rect = overheadLayer?.getBoundingClientRect?.();
    const viewL = rect && rect.width >= 10 ? rect.left : 0;
    const viewT = rect && rect.height >= 10 ? rect.top : 0;
    const viewW = rect && rect.width >= 10 ? rect.width : (cachedOverheadW || window.innerWidth);
    const viewH = rect && rect.height >= 10 ? rect.height : (cachedOverheadH || window.innerHeight);
    if (viewW < 10 || viewH < 10) return null;
    const lx = clientX - viewL;
    const ly = clientY - viewT;

    // 1) 优先做精确 3D 射线拾取（命中角色本体或骑乘载具）
    _pickNdc.set((lx / viewW) * 2 - 1, -(ly / viewH) * 2 + 1);
    _pickRay.setFromCamera(_pickNdc, cam);
    const hits = _pickRay.intersectObjects(remoteGroup.children, true);
    if (hits.length) {
      let cur = hits[0].object;
      while (cur && cur !== remoteGroup) {
        for (const o of others.values()) {
          if (cur === o.mesh || (o.vehicleCtrl && cur === o.vehicleCtrl.group)) {
            return o;
          }
        }
        cur = cur.parent;
      }
    }

    // 2) 屏幕胶囊投影兜底拾取（正交 2.5D / 远景 / 手机手指点选零落空）
    let best = null;
    let bestScore = Infinity;
    for (const o of others.values()) {
      if (!o.inited || !o.mesh.visible) continue;
      const baseY = o.gy ?? 0.08;
      _pickP0.set(o.wx, baseY + 0.1, o.wz).project(cam);
      _pickP1.set(o.wx, baseY + 1.85, o.wz).project(cam);
      if (_pickP0.z > 1 || _pickP0.z < -1) continue;
      const x0 = (_pickP0.x * 0.5 + 0.5) * viewW;
      const yBot = (-_pickP0.y * 0.5 + 0.5) * viewH;
      const yTop = (-_pickP1.y * 0.5 + 0.5) * viewH;
      const cy = (yBot + yTop) * 0.5;
      const halfH = Math.max(isTouch ? 38 : 22, Math.abs(yBot - yTop) * (isTouch ? 0.68 : 0.58));
      const halfW = Math.max(isTouch ? 34 : 18, halfH * (isTouch ? 0.78 : 0.65));
      const dx = Math.abs(lx - x0);
      const dy = Math.abs(ly - cy);
      if (dx <= halfW && dy <= halfH) {
        const sc = Math.hypot(dx, dy);
        if (sc < bestScore) { bestScore = sc; best = o; }
      }
    }
    return best;
  }

  function openRemoteProfile(entry) {
    if (!entry) return false;
    openProfileByUserIdOrName(entry.userId, entry.name);
    return true;
  }

  function tryPickRemotePlayer(clientX, clientY, opts) {
    const hit = findRemotePlayerAtScreen(clientX, clientY, opts);
    if (!hit) return false;
    openProfileByUserIdOrName(hit.userId, hit.name);
    return true;
  }

  function showBugReportModal(initialTab = '') {
    if (modalOpen && activeModalKind === 'bug' && !initialTab) {
      closeModal();
      return;
    }
    trackFeature('ui_bug_report');
    closeSettingsDropdown();
    closeLangDropdown();
    openModal((card) => {
      card.classList.add('bug-modal-card', 'cocreate-v2');

      let activeView = initialTab === 'history'
        ? 'history'
        : (initialTab === 'submit' ? 'submit' : (bugUnreadCount > 0 ? 'history' : 'submit'));
      let activeMode = initialTab === 'material' ? 'material' : (initialTab === 'suggest' ? 'suggest' : 'bug');

      // 极简单行顶栏：左侧标题/返回 + 右侧轻量「我的记录」胶囊 + 关闭按钮（不用 h3，彻底避开旧像素弹窗 h3 边框）
      const head = el('div', 'cc-head');
      const headTitle = el('button', 'cc-title-btn', tr('共创'));
      headTitle.type = 'button';
      const headRight = el('div', 'cc-head-right');
      const btnHist = el('button', 'cc-hist-pill');
      btnHist.type = 'button';
      const btnHistLbl = el('span', null, tr('我的记录'));
      const tabHistBadge = el('span', 'bug-tab-badge');
      tabHistBadge.hidden = true;
      btnHist.append(btnHistLbl, tabHistBadge);
      const btnClose = el('button', 'cc-close-btn', '×');
      btnClose.type = 'button';
      btnClose.setAttribute('aria-label', tr('关闭'));
      btnClose.onclick = closeModal;
      headRight.append(btnHist, btnClose);
      head.append(headTitle, headRight);
      card.appendChild(head);

      const paneSubmit = el('div', 'bug-pane cc-pane-submit');
      const paneHist = el('div', 'bug-pane cc-pane-hist');
      card.append(paneSubmit, paneHist);

      // 唯一一行完美 3 等分分段切换器（报 BUG / 提建议 / 传实拍）
      const modeRow = el('div', 'cocreate-modes cc-seg');
      const btnModeBug = el('button', 'cocreate-mode-btn', tr('报 BUG'));
      btnModeBug.type = 'button';
      const btnModeSug = el('button', 'cocreate-mode-btn', tr('提建议'));
      btnModeSug.type = 'button';
      const btnModeMat = el('button', 'cocreate-mode-btn', tr('传实拍'));
      btnModeMat.type = 'button';
      modeRow.append(btnModeBug, btnModeSug, btnModeMat);
      paneSubmit.appendChild(modeRow);

      const curZone = (typeof getZoneName === 'function' && player?.position)
        ? (getZoneName(player.position.x, player.position.z) || '')
        : '';
      const curPosX = player?.position ? Number(player.position.x.toFixed(2)) : null;
      const curPosY = player?.position ? Number(player.position.y.toFixed(2)) : null;
      const curPosZ = player?.position ? Number(player.position.z.toFixed(2)) : null;
      const curYaw = typeof player?.yaw === 'number' ? Number(player.yaw.toFixed(3)) : null;
      const curPos = curPosX != null && curPosZ != null
        ? `${curPosX.toFixed(1)}, ${curPosZ.toFixed(1)}`
        : '';
      const curVp = `${window.innerWidth}×${window.innerHeight}`;
      const bugTouchUI = isMobileTouchUI();

      // ---- 视图 A: 报 BUG / 提建议（1 个输入框 + 整块可点上传条，零废话选项） ----
      const bugWrap = el('div', 'cocreate-sub');
      const bugImgs = [];

      const taWrap = el('div', 'cc-ta-wrap');
      const ta = el('textarea', 'bug-textarea cc-textarea');
      ta.maxLength = 1500;
      ta.rows = 4;
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      ta.addEventListener('keyup', (e) => e.stopPropagation());
      const cntEl = el('span', 'cc-char-float', '');
      cntEl.hidden = true;
      ta.oninput = () => {
        const len = ta.value.length;
        cntEl.hidden = len < 1200;
        if (len >= 1200) cntEl.textContent = `${len}/1500`;
      };
      taWrap.append(ta, cntEl);
      bugWrap.appendChild(taWrap);

      const upBox = el('div', 'bug-upload-box cc-drop');
      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.accept = 'image/*';
      fileInp.multiple = true;
      fileInp.hidden = true;
      const upTrigger = el('button', 'cc-drop-trigger');
      upTrigger.type = 'button';
      const upHint = el('span', 'cc-drop-txt', tr('+ 添加截图（选填，最多 3 张）'));
      upTrigger.appendChild(upHint);
      upTrigger.onclick = () => fileInp.click();
      const thumbsEl = el('div', 'bug-thumbs cc-thumbs');
      upBox.append(upTrigger, thumbsEl, fileInp);
      bugWrap.appendChild(upBox);

      const collectBugDiagMeta = () => {
        let bundleHash = '';
        try {
          const sc = Array.from(document.querySelectorAll('script[src]')).find((s) => /app\.[0-9a-f]+\.js|main\.js/i.test(s.getAttribute('src') || ''));
          if (sc) bundleHash = String(sc.getAttribute('src') || '').split('/').pop().split('?')[0].slice(0, 48);
        } catch {}
        let sceneMode = 'campus';
        let communityState = null;
        try {
          if (virtualCommunity && typeof virtualCommunity.isOpen === 'function' && virtualCommunity.isOpen()) {
            sceneMode = 'community';
            const st = virtualCommunity.debug?.getState?.();
            if (st && typeof st === 'object') {
              communityState = {
                view: String(st.view || '').slice(0, 24),
                clubId: Number(st.clubId || 0) || 0,
                clubName: String(st.clubName || '').slice(0, 32),
                spaceMode: String(st.spaceMode || '').slice(0, 16),
                editing: !!st.editing,
              };
            }
          } else if (window.__campusShooter?.isActive?.()) {
            sceneMode = 'shooter';
          } else if (player?.position && player.position.x > 1100) {
            sceneMode = 'interior';
          }
        } catch {}
        let vehicle = 'foot';
        try {
          if (player?.vehicle) {
            if (player.vehicle.isPassenger) vehicle = 'passenger';
            else if (player.vehicle.isCar) vehicle = `car:${player.vehicle.carKind || 'sedan'}`;
            else if (player.vehicle.isScooter) vehicle = 'scooter';
            else vehicle = 'bike';
          }
        } catch {}
        const openUi = [];
        try {
          if (bladeEls.profile?.classList.contains('open')) openUi.push('profile');
          if (bladeEls.friends?.classList.contains('open')) openUi.push('friends');
          if (settingsDropdown?.classList.contains('open')) openUi.push('settings');
          if (isXiaoxiaoOpen()) openUi.push('xiaoxiao');
          if (isForumOpen()) openUi.push('community');
          if (document.getElementById('map')?.classList.contains('open')) openUi.push('map');
        } catch {}
        return {
          zone: curZone,
          pos: curPos,
          posY: curPosY,
          viewport: curVp,
          dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
          device: typeof getDeviceType === 'function' ? getDeviceType() : '',
          orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
          quality: getQuality ? getQuality() : (settings.quality || ''),
          viewMode: getViewMode ? getViewMode() : (settings.viewMode || ''),
          projection: getProjection ? getProjection() : (settings.projection || ''),
          lang: getLang(),
          appVersion: String(window.__CAMPUS_VERSION__?.version || '').slice(0, 24),
          bundleHash,
          sceneMode,
          communityState,
          vehicle,
          action: String(player?.activeAction || '').slice(0, 24),
          openUi,
          wsOnline: Boolean(typeof ws !== 'undefined' && ws && ws.readyState === 1),
          ua: navigator.userAgent || '',
          jsErrors: bugDiagJsErrors.slice(-BUG_DIAG_MAX_JS),
          apiFails: bugDiagApiFails.slice(-BUG_DIAG_MAX_API),
        };
      };
      paneSubmit.appendChild(bugWrap);

      // ---- 视图 B: 传实拍（一句话提示 + 一大块可点拍照/选图区 + 轻巧一行补充） ----
      const matWrap = el('div', 'cocreate-sub');
      matWrap.hidden = true;
      const matImgs = [];

      const matTip = el('div', 'cc-mat-tip', `${curZone || '当前校园'} · 站在对应位置上传实拍，勿含隐私涉密`);
      matWrap.appendChild(matTip);

      const matUpBox = el('div', 'bug-upload-box cc-drop cc-drop-lg');
      const matFileInp = document.createElement('input');
      matFileInp.type = 'file';
      matFileInp.accept = 'image/*';
      matFileInp.multiple = true;
      matFileInp.hidden = true;
      const matTrigger = el('button', 'cc-drop-trigger cc-drop-hero');
      matTrigger.type = 'button';
      const matHeroIco = el('span', 'cc-hero-ico', '');
      const matUpHint = el('span', 'cc-drop-txt', tr('点这里选择现场照片（最多 9 张）'));
      matTrigger.append(matHeroIco, matUpHint);
      matTrigger.onclick = () => matFileInp.click();
      const matThumbsEl = el('div', 'bug-thumbs cc-thumbs');
      matUpBox.append(matTrigger, matThumbsEl, matFileInp);
      matWrap.appendChild(matUpBox);

      const matTa = el('input', 'cc-mat-input');
      matTa.type = 'text';
      matTa.maxLength = 300;
      matTa.placeholder = tr('简单写一下地点或建筑名（选填）');
      matTa.addEventListener('keydown', (e) => e.stopPropagation());
      matTa.addEventListener('keyup', (e) => e.stopPropagation());
      matWrap.appendChild(matTa);
      paneSubmit.appendChild(matWrap);

      const errEl = el('div', 'bug-err');
      paneSubmit.appendChild(errEl);

      function renderBugThumbs() {
        thumbsEl.textContent = '';
        const left = 3 - bugImgs.length;
        upHint.textContent = bugImgs.length
          ? (left > 0 ? tr(`+ 继续添加截图（${bugImgs.length}/3）`) : tr('已选满 3 张截图'))
          : tr(bugTouchUI ? '+ 添加截图（选填，最多 3 张）' : '+ 添加截图（选填，可点选或粘贴）');
        upTrigger.disabled = bugImgs.length >= 3;
        bugImgs.forEach((src, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = src;
          im.alt = `附图 ${idx + 1}`;
          const del = el('button', 'bug-thumb-del', '×');
          del.type = 'button';
          del.setAttribute('aria-label', '删除图片');
          del.onclick = (e) => { e.stopPropagation(); bugImgs.splice(idx, 1); renderBugThumbs(); };
          item.append(im, del);
          thumbsEl.appendChild(item);
        });
      }

      function renderMatThumbs() {
        matThumbsEl.textContent = '';
        matUpBox.classList.toggle('has-imgs', matImgs.length > 0);
        matUpHint.textContent = matImgs.length
          ? (matImgs.length < 9 ? tr(`+ 继续添加照片（${matImgs.length}/9）`) : tr('已选满 9 张照片'))
          : tr('点这里选择现场照片（最多 9 张）');
        matTrigger.disabled = matImgs.length >= 9;
        matImgs.forEach((src, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = src;
          im.alt = `素材照片 ${idx + 1}`;
          const del = el('button', 'bug-thumb-del', '×');
          del.type = 'button';
          del.setAttribute('aria-label', '删除图片');
          del.onclick = (e) => { e.stopPropagation(); matImgs.splice(idx, 1); renderMatThumbs(); };
          item.append(im, del);
          matThumbsEl.appendChild(item);
        });
      }

      async function addBugImageFiles(fileList) {
        errEl.textContent = '';
        for (const f of Array.from(fileList || [])) {
          if (bugImgs.length >= 3) {
            errEl.textContent = tr('最多上传 3 张截图');
            break;
          }
          try {
            const dataUrl = await compressBugImageFile(f);
            bugImgs.push(dataUrl);
          } catch (e) {
            errEl.textContent = tr(e?.message || '图片处理失败');
          }
        }
        renderBugThumbs();
      }

      async function addMatImageFiles(fileList) {
        errEl.textContent = '';
        for (const f of Array.from(fileList || [])) {
          if (matImgs.length >= 9) {
            errEl.textContent = tr('最多上传 9 张照片');
            break;
          }
          try {
            const dataUrl = await compressBugImageFile(f, { maxDataLen: 700 * 1024, maxDim: 1400, quality: 0.82 });
            matImgs.push(dataUrl);
          } catch (e) {
            errEl.textContent = tr(e?.message || '图片处理失败');
          }
        }
        renderMatThumbs();
      }

      fileInp.onchange = () => {
        if (fileInp.files && fileInp.files.length) addBugImageFiles(fileInp.files);
        fileInp.value = '';
      };
      upBox.ondragover = (e) => { e.preventDefault(); upBox.classList.add('dragover'); };
      upBox.ondragleave = () => upBox.classList.remove('dragover');
      upBox.ondrop = (e) => {
        e.preventDefault();
        upBox.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) addBugImageFiles(e.dataTransfer.files);
      };

      matFileInp.onchange = () => {
        if (matFileInp.files && matFileInp.files.length) addMatImageFiles(matFileInp.files);
        matFileInp.value = '';
      };
      matUpBox.ondragover = (e) => { e.preventDefault(); matUpBox.classList.add('dragover'); };
      matUpBox.ondragleave = () => matUpBox.classList.remove('dragover');
      matUpBox.ondrop = (e) => {
        e.preventDefault();
        matUpBox.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) addMatImageFiles(e.dataTransfer.files);
      };

      const onPaste = (e) => {
        if (activeView !== 'submit') return;
        const items = e.clipboardData?.items;
        if (!items) return;
        const pasted = [];
        for (const it of items) {
          if (it.type && it.type.startsWith('image/')) {
            const f = it.getAsFile();
            if (f) pasted.push(f);
          }
        }
        if (pasted.length) {
          e.preventDefault();
          if (activeMode === 'material') addMatImageFiles(pasted);
          else addBugImageFiles(pasted);
        }
      };
      window.addEventListener('paste', onPaste);
      onModalCleanup(() => {
        window.removeEventListener('paste', onPaste);
        activeBugHistoryRefresh = null;
      });

      // 极简底栏：左侧低调举报链接 + 右侧大号提交按钮
      const acts = el('div', 'bug-actions cc-footer');
      const btnRepLink = el('button', 'cc-report-link', tr('举报违规'));
      btnRepLink.type = 'button';
      btnRepLink.onclick = () => openViolationReportModal({ category: 'cheat' });
      const btnSubmit = el('button', 'btn primary cc-submit-btn', '提交');
      btnSubmit.type = 'button';

      function syncModeUI() {
        errEl.textContent = '';
        btnModeBug.classList.toggle('on', activeMode === 'bug');
        btnModeSug.classList.toggle('on', activeMode === 'suggest');
        btnModeMat.classList.toggle('on', activeMode === 'material');
        bugWrap.hidden = activeMode === 'material';
        matWrap.hidden = activeMode !== 'material';
        if (activeMode === 'bug') {
          ta.placeholder = tr('遇到什么问题了？简单写下经过就行…');
          btnSubmit.textContent = tr('提交反馈');
        } else if (activeMode === 'suggest') {
          ta.placeholder = tr('想加什么新功能或优化哪里？直接写下来…');
          btnSubmit.textContent = tr('提交建议');
        } else {
          btnSubmit.textContent = tr('上传实拍');
        }
      }

      btnModeBug.onclick = () => { activeMode = 'bug'; syncModeUI(); requestAnimationFrame(() => ta.focus()); };
      btnModeSug.onclick = () => { activeMode = 'suggest'; syncModeUI(); requestAnimationFrame(() => ta.focus()); };
      btnModeMat.onclick = () => { activeMode = 'material'; syncModeUI(); };

      btnSubmit.onclick = async () => {
        errEl.textContent = '';
        if (activeMode === 'material') {
          if (!matImgs.length) {
            errEl.textContent = tr('请先选择至少 1 张照片');
            return;
          }
          btnSubmit.disabled = true;
          btnSubmit.textContent = tr('上传中…');
          try {
            const res = await api('/api/materials', {
              zone: curZone,
              posX: curPosX,
              posY: curPosY,
              posZ: curPosZ,
              yaw: curYaw,
              description: matTa.value.trim(),
              images: matImgs,
            });
            if (res?.id && res?.receiptToken) {
              saveMatReceipt(res.id, res.receiptToken);
            }
            matTa.value = '';
            matImgs.length = 0;
            renderMatThumbs();
            btnSubmit.disabled = false;
            syncModeUI();
            showBanner(`实拍已提交，审核通过后会在这里通知你`);
            await switchView('history', true);
          } catch (e) {
            errEl.textContent = e?.message || tr('提交失败，请稍后重试');
            btnSubmit.disabled = false;
            syncModeUI();
          }
          return;
        }

        const isSug = activeMode === 'suggest';
        const text = ta.value.trim();
        if (text.length < 4) {
          errEl.textContent = tr('请再多写几个字（至少 4 字）');
          ta.focus();
          return;
        }
        btnSubmit.disabled = true;
        btnSubmit.textContent = tr('提交中…');
        try {
          const payload = {
            category: isSug ? '提交建议' : '提交BUG',
            content: text,
            images: bugImgs,
            meta: !isSug ? collectBugDiagMeta() : { zone: curZone, pos: curPos, viewport: curVp },
          };
          const res = await api('/api/bug-report', payload);
          if (res?.id && res?.receiptToken) {
            saveBugReceipt(res.id, res.receiptToken);
          }
          ta.value = '';
          cntEl.hidden = true;
          bugImgs.length = 0;
          renderBugThumbs();
          btnSubmit.disabled = false;
          syncModeUI();
          showBanner(`已收到你的${isSug ? '建议' : '反馈'}，处理后会通知你`);
          await switchView('history', true);
        } catch (e) {
          errEl.textContent = e?.message || tr('提交失败，请稍后重试');
          btnSubmit.disabled = false;
          syncModeUI();
        }
      };
      acts.append(btnRepLink, btnSubmit);
      paneSubmit.appendChild(acts);
      renderBugThumbs();
      renderMatThumbs();
      syncModeUI();

      // ---- 极简「我的记录」视图 ----
      const histListEl = el('div', 'bug-hist-list');
      paneHist.appendChild(histListEl);

      function syncHistTabBadge() {
        const cnt = bugHistoryCache.length;
        btnHistLbl.textContent = activeView === 'history'
          ? tr('发起共创')
          : (cnt > 0 ? `${tr('我的记录')} (${cnt})` : tr('我的记录'));
        if (bugUnreadCount > 0 && activeView !== 'history') {
          tabHistBadge.hidden = false;
          tabHistBadge.textContent = String(bugUnreadCount);
        } else {
          tabHistBadge.hidden = true;
          tabHistBadge.textContent = '';
        }
      }

      function renderHistoryList(items, loading = false, errMsg = '') {
        histListEl.textContent = '';
        syncHistTabBadge();
        if (loading) {
          histListEl.appendChild(el('div', 'bug-hist-empty', '正在加载…'));
          return;
        }
        if (errMsg) {
          histListEl.appendChild(el('div', 'bug-hist-empty', errMsg));
          return;
        }
        const list = Array.isArray(items) ? items : [];
        if (!list.length) {
          histListEl.appendChild(el('div', 'bug-hist-empty', '还没有提交记录'));
          return;
        }
        const stMeta = (item) => {
          if (item.kind === 'material') {
            if (item.status === 'approved') return { cls: 'approved', txt: '已采纳' };
            if (item.status === 'todo') return { cls: 'todo', txt: '已排期' };
            if (item.status === 'rejected') return { cls: 'rejected', txt: '未通过' };
            return { cls: 'pending', txt: '审核中' };
          }
          if (item.status === 'resolved') return { cls: 'resolved', txt: '已处理' };
          if (item.status === 'todo') return { cls: 'todo', txt: '已排期' };
          if (item.status === 'ignored') return { cls: 'ignored', txt: '已阅' };
          return { cls: 'open', txt: '处理中' };
        };
        for (const item of list) {
          const isMat = item.kind === 'material';
          const isSug = item.kind === 'suggest';
          const cardIt = el('div', `bug-hist-item${item.hasUnreadReply ? ' unread' : ''}`);
          const top = el('div', 'bug-hist-top');
          const left = el('div', 'bug-hist-id');
          left.append(el('span', null, isMat ? '实拍' : (isSug ? '建议' : 'BUG')));
          const st = stMeta(item);
          left.append(el('span', `bug-hist-status ${st.cls}`, st.txt));
          if (item.rewardedPoint) left.append(el('span', 'bug-hist-status pending', '+1积分'));
          if (item.hasUnreadReply) left.append(el('span', 'bug-hist-new', '新回复'));
          const right = el('span', 'bug-hist-time', fmtBugTime(item.created));
          top.append(left, right);
          cardIt.appendChild(top);

          if (isMat) {
            if (item.zone) cardIt.appendChild(el('div', 'bug-hist-loc', `${item.zone}`));
            if (item.description) cardIt.appendChild(el('div', 'bug-hist-content', item.description));
          } else {
            cardIt.appendChild(el('div', 'bug-hist-content', item.content));
          }

          if (Array.isArray(item.imageUrls) && item.imageUrls.length) {
            const imgWrap = el('div', 'bug-hist-imgs');
            for (const u of item.imageUrls) {
              const im = document.createElement('img');
              im.src = u;
              im.alt = isMat ? '实拍照片' : '附图';
              im.onclick = () => openBugImgLightbox(u);
              imgWrap.appendChild(im);
            }
            cardIt.appendChild(imgWrap);
          }

          if (isMat) {
            if (item.status !== 'pending' || item.reviewNote) {
              const repBox = el('div', 'bug-hist-replies');
              const rItem = el('div', 'bug-hist-reply');
              const noteTxt = item.reviewNote || (item.status === 'approved' ? '已采纳，感谢参与校园共创！' : '本次未通过，欢迎换角度重拍提交。');
              rItem.appendChild(el('div', 'bug-hist-reply-body', `回复：${noteTxt}`));
              repBox.appendChild(rItem);
              cardIt.appendChild(repBox);
            }
          } else {
            const reps = Array.isArray(item.replies) ? item.replies : [];
            if (reps.length) {
              const repBox = el('div', 'bug-hist-replies');
              for (const rp of reps) {
                const rItem = el('div', 'bug-hist-reply');
                rItem.appendChild(el('div', 'bug-hist-reply-body', `回复：${rp.content}`));
                repBox.appendChild(rItem);
              }
              cardIt.appendChild(repBox);
            }
          }
          histListEl.appendChild(cardIt);
        }
      }

      async function loadAndRenderHistory(markRead = true) {
        renderHistoryList(bugHistoryCache, !bugHistoryCache.length);
        try {
          const data = await fetchMyBugReports({ silent: false });
          const unreadBugIds = (data.list || []).filter((x) => x.kind !== 'material' && x.hasUnreadReply).map((x) => x.id);
          const unreadMatIds = (data.list || []).filter((x) => x.kind === 'material' && x.hasUnreadReply).map((x) => x.id);
          renderHistoryList(data.list || [], false);
          if (markRead && (unreadBugIds.length || unreadMatIds.length)) {
            await markMyBugRepliesRead(unreadBugIds, unreadMatIds);
            syncHistTabBadge();
          }
        } catch (e) {
          renderHistoryList([], false, e?.message || tr('加载记录失败'));
        }
      }

      activeBugHistoryRefresh = () => {
        if (activeView === 'history') loadAndRenderHistory(true);
        else fetchMyBugReports({ silent: true }).then(() => syncHistTabBadge());
      };

      async function switchView(nextView, forceReload = false) {
        activeView = nextView === 'history' ? 'history' : 'submit';
        paneSubmit.hidden = activeView !== 'submit';
        paneHist.hidden = activeView !== 'history';
        headTitle.textContent = activeView === 'history' ? tr('← 返回') : tr('共创');
        headTitle.classList.toggle('is-back', activeView === 'history');
        syncHistTabBadge();
        if (activeView === 'history') {
          await loadAndRenderHistory(true);
        } else {
          if (forceReload) await fetchMyBugReports({ silent: true });
          syncHistTabBadge();
          if (activeMode !== 'material') requestAnimationFrame(() => ta.focus());
        }
      }

      headTitle.onclick = () => { if (activeView === 'history') switchView('submit'); };
      btnHist.onclick = () => { switchView(activeView === 'history' ? 'submit' : 'history'); };

      syncHistTabBadge();
      if (activeView === 'history') {
        switchView('history', true);
      } else {
        switchView('submit', false);
        fetchMyBugReports({ silent: true }).then(() => syncHistTabBadge());
      }
    }, 'bug');
  }

  if (btnBugReport) {
    btnBugReport.onclick = (e) => {
      e.stopPropagation();
      showBugReportModal();
    };
  }

  if (btnForum) {
    btnForum.onclick = () => {
      if (isForumOpen()) closeForumDrawer();
      else openForumDrawerSafe({ mode: 'study' });
    };
  }

  // 顶栏引导小气泡统一排布管理（社区「小游戏在这里」/ 设置「调视角和透视方式」/ 共创「提交BUG/建议/共创校园」，阶梯错层零遮挡）
  const dockGuideItems = [
    {
      btn: btnForum,
      tipEl: document.getElementById('forum-minigame-tip'),
      goBtn: document.getElementById('forum-minigame-tip-go'),
      closeBtn: document.getElementById('forum-minigame-tip-close'),
      storageKey: 'campus3d_hide_forum_game_tip_v2',
      onGo: () => {
        trackFeature('ui_minigame_tip');
        if (!isForumOpen()) openForumDrawerSafe();
      },
    },
    {
      btn: btnBugReport,
      tipEl: document.getElementById('cocreate-guide-tip'),
      goBtn: document.getElementById('cocreate-guide-tip-go'),
      closeBtn: document.getElementById('cocreate-guide-tip-close'),
      storageKey: 'campus3d_hide_cocreate_guide_tip_v2',
      onGo: () => {
        trackFeature('ui_cocreate_tip');
        showBugReportModal();
      },
    },
    {
      btn: btnSettings,
      tipEl: document.getElementById('settings-view-tip'),
      goBtn: document.getElementById('settings-view-tip-go'),
      closeBtn: document.getElementById('settings-view-tip-close'),
      storageKey: 'campus3d_hide_settings_view_tip_v2',
      onGo: () => {
        trackFeature('ui_settings_tip');
        showSettings(false);
      },
    },
  ];
  function layoutDockGuideBubbles() {
    const visible = dockGuideItems.filter((it) => it.tipEl && !it.tipEl.hidden && it.btn);
    if (!visible.length) return;
    const isNarrow = window.innerWidth <= 520;
    const baseGap = isNarrow ? 7 : 9;
    const rowStep = isNarrow ? 30 : 34;
    const vw = window.innerWidth || 1280;
    visible.forEach((it, slot) => {
      const tipEl = it.tipEl;
      const btnRect = it.btn.getBoundingClientRect();
      if (!btnRect || btnRect.width <= 0) return;
      const op = tipEl.offsetParent || hudDockEl || document.body;
      const opRect = op.getBoundingClientRect();
      const tipW = tipEl.offsetWidth || 120;
      const targetTopVp = btnRect.bottom + baseGap + slot * rowStep;
      const desiredRightVp = Math.min(vw - 8, btnRect.right + 4);
      const desiredLeftVp = Math.max(8, Math.min(vw - 8 - tipW, desiredRightVp - tipW));
      const btnCenterVp = btnRect.left + btnRect.width / 2;
      const arrowX = Math.max(10, Math.min(tipW - 10, Math.round(btnCenterVp - desiredLeftVp)));
      const stemH = slot > 0 ? Math.max(0, Math.round(targetTopVp - btnRect.bottom - 5)) : 0;
      tipEl.style.setProperty('--tip-left', `${Math.round(desiredLeftVp - opRect.left)}px`);
      tipEl.style.setProperty('--tip-top', `${Math.round(targetTopVp - opRect.top)}px`);
      tipEl.style.setProperty('--arrow-x', `${arrowX}px`);
      tipEl.style.setProperty('--stem-h', `${stemH}px`);
    });
  }
  for (const it of dockGuideItems) {
    if (it.tipEl) it.tipEl.hidden = true;
  }
  const dockGuideQueue = dockGuideItems.filter((it) => {
    if (!it.tipEl) return false;
    try { return localStorage.getItem(it.storageKey) !== '1'; } catch { return true; }
  });
  let dockGuideIdx = -1;
  let dockGuideTimer = null;

  function dismissCurrentDockGuide(advance = true, persistDismiss = false) {
    if (dockGuideTimer) { clearTimeout(dockGuideTimer); dockGuideTimer = null; }
    const cur = dockGuideIdx >= 0 ? dockGuideQueue[dockGuideIdx] : null;
    if (cur && cur.tipEl) {
      cur.tipEl.hidden = true;
      // 仅当用户主动点击关闭或点击前往时才记住永久隐藏；5 秒超时自动消失不写永久关闭标记，刷新后仍可顺延提示
      if (persistDismiss) {
        try { localStorage.setItem(cur.storageKey, '1'); } catch {}
      }
    }
    if (advance) showNextDockGuide();
  }

  function showNextDockGuide() {
    if (dockGuideTimer) { clearTimeout(dockGuideTimer); dockGuideTimer = null; }
    dockGuideIdx += 1;
    while (dockGuideIdx < dockGuideQueue.length) {
      const it = dockGuideQueue[dockGuideIdx];
      let done = false;
      try { done = localStorage.getItem(it.storageKey) === '1'; } catch {}
      if (!done && it.tipEl) {
        it.tipEl.hidden = false;
        requestAnimationFrame(() => layoutDockGuideBubbles());
        dockGuideTimer = setTimeout(() => {
          dismissCurrentDockGuide(true, false);
        }, 5000);
        return;
      }
      dockGuideIdx += 1;
    }
  }

  for (const it of dockGuideItems) {
    if (!it.tipEl) continue;
    it.tipEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (it.closeBtn) {
      it.closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dockGuideQueue[dockGuideIdx] === it) {
          dismissCurrentDockGuide(true, true);
        } else {
          it.tipEl.hidden = true;
          try { localStorage.setItem(it.storageKey, '1'); } catch {}
        }
      });
    }
    if (it.goBtn) {
      it.goBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dockGuideQueue[dockGuideIdx] === it) dismissCurrentDockGuide(true, true);
        else {
          it.tipEl.hidden = true;
          try { localStorage.setItem(it.storageKey, '1'); } catch {}
        }
        it.onGo();
      });
    }
  }
  if (dockGuideQueue.length) {
    const startDockGuideSeq = () => {
      if (dockGuideIdx >= 0) return;
      showNextDockGuide();
    };
    const isBootDone = () => {
      if (window.__campusBootReady) return true;
      const el = document.getElementById('boot-loader');
      return !el || el.classList.contains('done');
    };
    if (!isBootDone()) {
      const waitBoot = setInterval(() => {
        if (isBootDone()) {
          clearInterval(waitBoot);
          setTimeout(startDockGuideSeq, 400);
        }
      }, 200);
    } else {
      setTimeout(startDockGuideSeq, 400);
    }
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => layoutDockGuideBubbles()).catch(() => {});
  }
  window.addEventListener('resize', () => layoutDockGuideBubbles(), { passive: true });
  if (settingsDropdown) {
    syncCamPillsUI();
    settingsDropdown.addEventListener('pointerdown', (e) => e.stopPropagation());
    settingsDropdown.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    if (pillViewMode) {
      pillViewMode.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getViewMode ? getViewMode() : settings.viewMode;
        const isFp = cur === 'fp' || cur === 'first_person';
        const next = sideEl
          ? (sideEl.dataset.side === 'right' ? 'fp' : 'free')
          : (isFp ? 'free' : 'fp');
        settings.viewMode = next;
        saveSettings();
        if (setViewMode) setViewMode(next, false);
        syncCamPillsUI();
      };
    }
    if (pillProjection) {
      pillProjection.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getProjection ? getProjection() : settings.projection;
        const next = sideEl
          ? (sideEl.dataset.side === 'right' ? 'persp' : 'ortho')
          : (cur === 'persp' ? 'ortho' : 'persp');
        settings.projection = next;
        saveSettings();
        if (setProjection) setProjection(next, false);
        syncCamPillsUI();
      };
    }
    if (pillClickMove) {
      pillClickMove.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getClickMove ? !!getClickMove() : !!settings.clickMove;
        const next = sideEl ? (sideEl.dataset.side === 'right') : !cur;
        settings.clickMove = next;
        saveSettings();
        if (setClickMove) setClickMove(next, false);
        syncCamPillsUI();
      };
    }
    if (pillPowerSave) {
      pillPowerSave.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getPowerSave ? !!getPowerSave() : !!settings.powerSave;
        const next = sideEl ? (sideEl.dataset.side === 'right') : !cur;
        settings.powerSave = next;
        saveSettings();
        if (setPowerSave) setPowerSave(next);
        syncCamPillsUI();
      };
    }
    if (pillUiVisible) {
      pillUiVisible.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const wantPhoto = sideEl ? (sideEl.dataset.side === 'right') : !photoModeActive;
        setPhotoMode(wantPhoto);
      };
    }
    if (btnPhotoDockEl) {
      btnPhotoDockEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setPhotoMode(!photoModeActive);
      });
    }
    // 照相模式退出监听：再点底部照相键 / Esc 退出（输入聊天、做动作或点击底部交互键均不会误退）
    window.addEventListener('keydown', (e) => {
      if (!photoModeActive) return;
      if (e.key !== 'Escape') return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) {
        ae.blur();
        return;
      }
      setPhotoMode(false);
    }, true);
    window.addEventListener('pointerdown', (e) => {
      if (!isSettingsOpen()) return;
      const t = e.target;
      if (settingsDropdown.contains(t) || (btnSettings && btnSettings.contains(t))) return;
      settingsClosedAtPointerMs = performance.now();
      closeSettingsDropdown();
    }, true);
  }

  if (btnLang && langDropdown) {
    syncLangUI();
    btnLang.onclick = (e) => {
      e.stopPropagation();
      const willOpen = !langDropdown.classList.contains('open');
      if (willOpen) {
        closeCamDropdown();
        syncLangUI();
        langDropdown.classList.add('open');
        btnLang.setAttribute('aria-expanded', 'true');
      } else {
        langDropdown.classList.remove('open');
        btnLang.setAttribute('aria-expanded', 'false');
      }
      syncDockActive();
    };
    langDropdown.addEventListener('click', (e) => {
      const opt = e.target.closest('.lang-opt[data-lang]');
      if (!opt) return;
      e.stopPropagation();
      const chosen = opt.dataset.lang;
      closeLangDropdown();
      if (chosen && chosen !== getLang()) {
        switchCampusLang(chosen);
      }
    });
    window.addEventListener('pointerdown', (e) => {
      if (!langDropdown.classList.contains('open')) return;
      const t = e.target;
      if (langDropdown.contains(t) || btnLang.contains(t)) return;
      closeLangDropdown();
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && langDropdown.classList.contains('open')) {
        closeLangDropdown();
      }
    });
  }

  // ==================================================
  // 3. 左上角小地图下方时钟条已按用户要求移除（仅保留存在元素时的兼容更新）
  // ==================================================
  {
    const clkEl = document.getElementById('clk');
    const dateEl = document.getElementById('date');
    const wkEl = document.getElementById('wk');
    if (clkEl || dateEl || wkEl) {
      const WK = '日一二三四五六';
      const pad = (n) => String(n).padStart(2, '0');
      const tickClock = () => {
        const d = new Date();
        if (clkEl) clkEl.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        if (dateEl) dateEl.textContent = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
        if (wkEl) wkEl.textContent = `星期${WK[d.getDay()]}`;
      };
      tickClock();
      setInterval(tickClock, 1000);
    }
  }

  // ==================================================
  // 4. 3D 实时多人联机（/__online WebSocket）+ 头顶气泡与举牌投影
  // ==================================================
  const remoteGroup = new THREE.Group();
  remoteGroup.name = 'Online_Remote_Players';
  scene.add(remoteGroup);

  // 全校区通用「选中目标脚下光圈」（不依赖下雪模式，选中任意在线玩家后 60FPS 贴地旋转跟随）
  function createPlayerSelectRingTexture() {
    const S = 64;
    const data = new Uint8Array(S * S * 4);
    const c = (S - 1) * 0.5;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = (x - c) / c;
        const dy = (y - c) / c;
        const r = Math.hypot(dx, dy);
        const outer = Math.exp(-Math.pow((r - 0.82) / 0.085, 2));
        const inner = Math.exp(-Math.pow((r - 0.52) / 0.05, 2)) * 0.45;
        const cross = (r > 0.62 && r < 0.96 && (Math.abs(dx) < 0.055 || Math.abs(dy) < 0.055)) ? 0.9 : 0;
        const a = Math.min(1, Math.max(outer, inner, cross));
        const idx = (y * S + x) * 4;
        data[idx] = 112;
        data[idx + 1] = 224;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(a * 235);
      }
    }
    const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const selectRingGeo = new THREE.PlaneGeometry(1.55, 1.55);
  selectRingGeo.rotateX(-Math.PI * 0.5);
  const selectRingMat = new THREE.MeshBasicMaterial({
    map: createPlayerSelectRingTexture(),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  selectRingMat.userData.noPixelShade = true;
  selectRingMat.userData.noSnow = true;
  const selectRingMesh = new THREE.Mesh(selectRingGeo, selectRingMat);
  selectRingMesh.name = 'Campus_Player_SelectRing';
  selectRingMesh.castShadow = false;
  selectRingMesh.receiveShadow = false;
  selectRingMesh.visible = false;
  selectRingMesh.renderOrder = 6;
  scene.add(selectRingMesh);

  let selectedRemoteId = 0;
  let _selectRingElapsed = 0;
  let _duoBtnRefreshAccum = 0;

  const others = new Map();

  function getSelectedRemoteTarget() {
    if (!selectedRemoteId || parallelWorldMode) return null;
    const o = others.get(selectedRemoteId);
    if (!o || !o.inited) {
      selectedRemoteId = 0;
      selectRingMesh.visible = false;
      return null;
    }
    const isVis = !!(o.mesh?.visible || o.vehicleCtrl?.group?.visible);
    if (!isVis) {
      selectedRemoteId = 0;
      selectRingMesh.visible = false;
      return null;
    }
    const d = Math.hypot((o.wx || 0) - player.position.x, (o.wz || 0) - player.position.z);
    if (d > 65) {
      selectedRemoteId = 0;
      selectRingMesh.visible = false;
      return null;
    }
    return o;
  }

  function selectRemoteTarget(entry) {
    if (!entry || !entry.id || !entry.inited || !others.has(entry.id) || parallelWorldMode) return false;
    selectedRemoteId = entry.id;
    selectRingMesh.position.set(entry.wx || 0, (entry.gy ?? 0.08) + 0.05, entry.wz || 0);
    selectRingMesh.visible = !photoModeActive;
    syncActionDockUI();
    return true;
  }

  function clearSelectedRemoteTarget() {
    if (!selectedRemoteId && !selectRingMesh.visible) return;
    selectedRemoteId = 0;
    selectRingMesh.visible = false;
    syncActionDockUI();
  }

  function isRemoteSelected(id) {
    if (!id || selectedRemoteId !== id) return false;
    return Boolean(getSelectedRemoteTarget());
  }
  // 其他校园卫士原地停放中的专属执勤车（同校区可见，停留 60s，非本人严禁骑走）
  const otherParkedPatrolBikes = new Map(); // ownerClientId -> { id, ownerName, x, y, z, yaw, ctrl, group }

  function clearOtherParkedPatrolBikes() {
    for (const b of otherParkedPatrolBikes.values()) {
      if (b.group && b.group.parent) b.group.parent.remove(b.group);
    }
    otherParkedPatrolBikes.clear();
  }

  function upsertOtherParkedPatrolBike(info) {
    if (!info || !Number.isFinite(info.id) || info.id === myId) return;
    const prev = otherParkedPatrolBikes.get(info.id);
    if (prev && prev.group && prev.group.parent) prev.group.parent.remove(prev.group);
    const ctrl = createRideableVehicleMesh({ isScooter: true, policeLivery: true, scale: 1.0 });
    ctrl.group.position.set(Number(info.x) || 0, Number(info.y) || 0.08, Number(info.z) || 0);
    ctrl.group.rotation.set(0, Number(info.yaw) || 0, 0);
    remoteGroup.add(ctrl.group);
    otherParkedPatrolBikes.set(info.id, {
      id: info.id,
      ownerName: String(info.n || '校园卫士'),
      x: Number(info.x) || 0,
      y: Number(info.y) || 0.08,
      z: Number(info.z) || 0,
      yaw: Number(info.yaw) || 0,
      ctrl,
      group: ctrl.group,
    });
  }

  function removeOtherParkedPatrolBike(ownerId) {
    const prev = otherParkedPatrolBikes.get(ownerId);
    if (!prev) return;
    if (prev.group && prev.group.parent) prev.group.parent.remove(prev.group);
    otherParkedPatrolBikes.delete(ownerId);
  }

  function findNearbyOtherParkedPatrolBike(x, y, z, maxDist = 2.4) {
    let best = null;
    let bestD = Infinity;
    for (const b of otherParkedPatrolBikes.values()) {
      if (Math.abs((b.y ?? 0.08) - y) > 2.4) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = { id: b.id, ownerName: b.ownerName, x: b.x, y: b.y, z: b.z, dist: d };
      }
    }
    return best;
  } // id -> { id, name, wx, wz, targetX, targetZ, yaw, targetYaw, walkPhase, mesh, skinH, sign, say, sayAt, domEl }
  const skinOutfitCache = new Map(); // hash -> outfit
  const selfState = { say: null, sayAt: 0, sign: '', domEl: null };
  const SAY_MS = 6000;

  let ws = null;
  let myId = null;
  let onlineCount = null;
  let lastSentKey = '';
  let retryMs = 1000;
  let hbTimer = null;
  let wsRetryTimer = null;
  let pendingSnowCraft = false;

  let lastOnlineConn = false;
  let parallelWorldMode = false;
  function setParallelWorldMode(active) {
    parallelWorldMode = !!active;
    remoteGroup.visible = !parallelWorldMode;
    if (parallelWorldMode) {
      clearSelectedRemoteTarget();
      activeCallWaves.length = 0;
    }
    if (overheadLayer) {
      overheadLayer.style.display = parallelWorldMode ? 'none' : '';
    }
    if (!parallelWorldMode) {
      sendPos(true);
    }
  }
  function syncHudOnlineFriendCounts() {
    if (!hudOnlineEl) return;
    const loggedIn = hasServerSession && !isGuestMode();
    const totalFr = Number(friendsState.totalFriendCount || 0);
    const onFr = Number(friendsState.onlineFriendCount || 0);
    if (hudFriendCountEl) {
      hudFriendCountEl.textContent = loggedIn ? String(totalFr) : '--';
    }
    if (lastOnlineConn && Number.isFinite(onlineCount)) {
      if (loggedIn) {
        setI18nAttr(hudOnlineEl, 'title', `全校在线 ${onlineCount} 人 · 好友 ${totalFr} 人（${onFr} 人在线）· 点击打开好友页面`);
        setI18nAttr(hudOnlineEl, 'aria-label', `全校在线 ${onlineCount} 人，好友 ${totalFr} 人，点击打开好友页面`);
        setI18nText(hudOnlineTipEl, `在线 ${onlineCount} · 好友 ${totalFr}`);
      } else {
        setI18nAttr(hudOnlineEl, 'title', `当前全校在线 ${onlineCount} 人 · 搜索同学与查看好友`);
        setI18nAttr(hudOnlineEl, 'aria-label', `当前在线 ${onlineCount} 人，点击打开好友页面`);
        setI18nText(hudOnlineTipEl, `在线 ${onlineCount} · 好友`);
      }
    }
  }
  function syncOnlineCountUI(count, connected) {
    lastOnlineConn = !!connected;
    if (!hudOnlineEl || !hudOnlineCountEl) return;
    if (connected && Number.isFinite(count) && count >= 0) {
      onlineCount = Math.max(0, Math.round(count));
      hudOnlineEl.classList.add('connected');
      hudOnlineCountEl.textContent = String(onlineCount);
      syncHudOnlineFriendCounts();
    } else {
      onlineCount = null;
      hudOnlineEl.classList.remove('connected');
      hudOnlineCountEl.textContent = '--';
      syncHudOnlineFriendCounts();
      setI18nAttr(hudOnlineEl, 'title', '正在连接实时联机服务…');
      setI18nAttr(hudOnlineEl, 'aria-label', '正在连接实时联机服务');
      setI18nText(hudOnlineTipEl, '联机连接中…');
    }
  }
  syncOnlineCountUI(null, false);
  if (hudOnlineEl) {
    hudOnlineEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const justClosedSettings = (performance.now() - settingsClosedAtPointerMs) < 350;
      if (!(ws && ws.readyState === 1)) wakeWS();
      if (isBladeOpen('friends') && justClosedSettings) return;
      toggleFriendsPanel();
    });
  }

  function worldToServerTile(wx, wz) {
    const isAlt = activeCampusId === 'shahe' || activeCampusId === 'hangzhou' || activeCampusId === 'baimahu' || activeCampusId === 'dayuncun';
    const ox = isAlt ? 600 : OX;
    const oz = isAlt ? 600 : OZ;
    const gx = Math.max(0, Math.min(4000, Math.round((wx + ox) / TILE_M)));
    const gy = Math.max(0, Math.min(4000, Math.round((wz + oz) / TILE_M)));
    return [gx, gy];
  }
  function serverTileToWorld(gx, gy) {
    const isAlt = activeCampusId === 'shahe' || activeCampusId === 'hangzhou' || activeCampusId === 'baimahu' || activeCampusId === 'dayuncun';
    const ox = isAlt ? 600 : OX;
    const oz = isAlt ? 600 : OZ;
    return [gx * TILE_M - ox, gy * TILE_M - oz];
  }
  function yawToFace(yaw) {
    // 0=+Z(下), 1=+X(右), 2=-Z(上), 3=-X(左)
    const a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (a < Math.PI * 0.25 || a >= Math.PI * 1.75) return 0;
    if (a < Math.PI * 0.75) return 1;
    if (a < Math.PI * 1.25) return 2;
    return 3;
  }
  function faceToYaw(f) {
    return [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5][f] ?? 0;
  }

  function applyRemoteOutfit(entry, hash) {
    if (!hash) return;
    if (typeof hash === 'string' && (hash.startsWith('o:') || hash.startsWith('w3:'))) {
      const guestOutfit = decodeCompactGuestOutfit(hash);
      if (guestOutfit) {
        skinOutfitCache.set(hash, guestOutfit);
        applyOutfitToHuman(entry.mesh, guestOutfit);
      }
      return;
    }
    if (skinOutfitCache.has(hash)) {
      applyOutfitToHuman(entry.mesh, skinOutfitCache.get(hash));
      return;
    }
    fetch(`/api/skin/${hash}`)
      .then(r => r.json())
      .then(j => (j.skin ? loadImg(j.skin) : null))
      .then((im) => {
        if (!im) return;
        const outfit = decodeSkinToOutfit(im);
        skinOutfitCache.set(hash, outfit);
        if (others.has(entry.id)) applyOutfitToHuman(entry.mesh, outfit);
      })
      .catch(() => {});
  }

  function applyOutfitToHuman(human, outfit) {
    applyPixelHumanOutfit(human, outfit);
  }

  function buildUnifiedBubblePath(x0, y0, x1, y1, r, cx, tw, th) {
    const rr = Math.max(0, Math.min(r, (x1 - x0) * 0.5 - tw - 1, (y1 - y0) * 0.5));
    const n = (v) => Number(v.toFixed(2));
    return `M ${n(x0 + rr)} ${n(y0)} H ${n(x1 - rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(x1)} ${n(y0 + rr)} V ${n(y1 - rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(x1 - rr)} ${n(y1)} H ${n(cx + tw)} L ${n(cx)} ${n(y1 + th)} L ${n(cx - tw)} ${n(y1)} H ${n(x0 + rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(x0)} ${n(y1 - rr)} V ${n(y0 + rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(x0 + rr)} ${n(y0)} Z`;
  }

  function syncPlayerBubbleShape(dom) {
    if (!dom?.bub || !dom.bubSvg || !dom.bubPath) return;
    const w = Math.ceil(dom.bub.offsetWidth);
    const h = Math.ceil(dom.bub.offsetHeight);
    if (w <= 2 || h <= 2) return;
    if (dom._bubW === w && dom._bubH === h) return;
    dom._bubW = w;
    dom._bubH = h;
    const th = 6.5;
    const tw = 3.4;
    const r = Math.min(7, h * 0.42);
    const cx = w * 0.5;
    const svgH = Math.ceil(h + th + 1);
    dom.bubSvg.setAttribute('width', String(w));
    dom.bubSvg.setAttribute('height', String(svgH));
    dom.bubSvg.setAttribute('viewBox', `0 0 ${w} ${svgH}`);
    dom.bubPath.setAttribute('d', buildUnifiedBubblePath(0.5, 0.5, w - 0.5, h - 0.5, r, cx, tw, th));
    if (dom.bubBlur) {
      dom.bubBlur.style.height = `${svgH}px`;
      dom.bubBlur.style.clipPath = `path('${buildUnifiedBubblePath(0, 0, w, h, r, cx, tw, th)}')`;
    }
  }

  function createOverheadDom(isMe = false) {
    const wrap = el('div', 'oh-tag');
    const bub = el('div', 'oh-bubble oh-player-bub');
    bub.style.display = 'none';
    const bubBlur = el('span', 'oh-bub-blur');
    const bubSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    bubSvg.setAttribute('class', 'oh-bub-svg');
    bubSvg.setAttribute('aria-hidden', 'true');
    const bubPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    bubPath.setAttribute('class', 'oh-bub-shape');
    bubSvg.appendChild(bubPath);
    const bubTxt = el('span', 'oh-bub-txt');
    bub.append(bubBlur, bubSvg, bubTxt);
    const status = el('div', 'oh-status');
    status.style.display = 'none';
    const sg = el('div', 'oh-sign');
    sg.style.display = 'none';
    const title = el('div', 'oh-title');
    title.style.display = 'none';
    const hpBar = el('div', 'snow-hp-bar');
    hpBar.hidden = true;
    const hpSegs = [];
    for (let i = 0; i < 5; i++) {
      const seg = el('span', 'snow-hp-seg');
      hpBar.appendChild(seg);
      hpSegs.push(seg);
    }
    const nm = el('div', isMe ? 'oh-name me' : 'oh-name');
    const dots = el('div', 'oh-dots');
    dots.style.display = 'none';
    wrap.append(bub, status, sg, title, hpBar, nm, dots);
    overheadLayer.appendChild(wrap);
    return {
      wrap, bub, bubBlur, bubSvg, bubPath, bubTxt,
      status, sg, title, hpBar, hpSegs, nm, dots,
      _dotsKey: '', _identKey: '', _bubText: '', _bubW: 0, _bubH: 0,
    };
  }
  selfState.domEl = createOverheadDom(true);

  function getRemoteSupportY(wx, wz, curY) {
    const baseGy = getGroundY ? getGroundY(wx, wz, curY) : 0.08;
    if (typeof getRoofSupportY === 'function' && Number.isFinite(curY) && curY > baseGy + 0.30) {
      const roofY = getRoofSupportY(wx, wz, curY);
      if (Number.isFinite(roofY) && roofY > baseGy) return roofY;
    }
    return baseGy;
  }

  function spawnRemote(id, name = '') {
    const mesh = createPixelHuman3D({ ...DEFAULT_OUTFIT, stripeColor: '#f2f4f8', shoeColor: '#243045' });
    // 未收到有效世界坐标前严禁可见，防止在 (0,0,0) 凭空出现未初始化默认皮肤假人
    mesh.visible = false;
    mesh.userData.shadowGroundY = 0.08;
    remoteGroup.add(mesh);
    const domEl = createOverheadDom(false);
    const entry = {
      id,
      userId: 0,
      pixelCodeSeed: '',
      name: '',
      wx: 0,
      wz: 0,
      gy: 0.08,
      elev: 0,
      targetElev: 0,
      targetX: 0,
      targetZ: 0,
      yaw: 0,
      targetYaw: 0,
      walkPhase: 0,
      action: '',
      actionTime: 0,
      patrol: null,
      inited: false,
      mesh,
      skinH: 0,
      sign: '',
      say: null,
      sayAt: 0,
      snowHp: 5,
      snowHitTimer: 0,
      callReactTimer: 0,
      callReactDur: 0.95,
      callReactCharged: false,
      jumpSimActive: false,
      jumpSimY: 0.08,
      jumpVy: 0,
      jumpVx: 0,
      jumpVz: 0,
      jumpYaw: null,
      jumpBaseSupportY: null,
      jumpSimEndedMs: 0,
      jumpSimEndSupportY: 0.08,
      jumpCount: 0,
      jumpLeadSide: 1,
      flipActive: false,
      flipTime: 0,
      flipDur: 0.46,
      skateSpinTimer: 0,
      skateSpinDur: 0.56,
      doubleJumpFxTimer: 0,
      landSquash: 0,
      lastJumpActMs: 0,
      lastFallbackFlipMs: 0,
      airPeakElev: 0,
      airWasFalling: false,
      domEl,
    };
    if (domEl && domEl.nm) {
      domEl.nm.classList.add('clickable-remote');
      domEl.nm.title = '点击查看个人主页';
      domEl.nm.addEventListener('pointerdown', (e) => e.stopPropagation());
      domEl.nm.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openProfileByUserIdOrName(entry.userId, entry.name);
      });
    }
    others.set(id, entry);
    return entry;
  }

  function parseRemoteRideAction(act) {
    const s = String(act || '').trim().toLowerCase();
    const mp = /^rp:(\d+):([1-3])$/.exec(s);
    if (mp) {
      return {
        key: s,
        isPassenger: true,
        driverId: Number(mp[1]),
        seat: Number(mp[2]),
        isCar: false,
        carKind: '',
        isScooter: false,
        colorHex: 0,
        maxSeats: 0,
        seatCount: 0,
      };
    }
    const mc = /^rc:([sumndbg]):([0-9a-f]{6})(?::([1-4]))?$/.exec(s);
    if (mc) {
      return {
        key: `rc:${mc[1]}:${mc[2]}`,
        isPassenger: false,
        driverId: 0,
        seat: 0,
        isCar: true,
        carKind: CAR_CODE_TO_KIND[mc[1]] || 'sedan',
        isScooter: false,
        colorHex: parseInt(mc[2], 16) >>> 0,
        maxSeats: 4,
        seatCount: Number(mc[3] || 1),
      };
    }
    const m = /^r([bsk]):([0-9a-f]{6})(?::([1-2]))?$/.exec(s);
    if (!m) return null;
    const isKick = m[1] === 'k';
    return {
      key: `r${m[1]}:${m[2]}`,
      isPassenger: false,
      driverId: 0,
      seat: 0,
      isCar: false,
      carKind: '',
      isScooter: m[1] === 's',
      isKickScooter: isKick,
      colorHex: parseInt(m[2], 16) >>> 0,
      maxSeats: isKick ? 1 : 2,
      seatCount: Number(m[3] || 1),
    };
  }

  let _passengerMissingSec = 0;

  player.onPassengerLeave = () => {
    lastSentKey = '';
    sendWS({ t: 'vleave_veh' });
  };

  function findNearbyJoinableVehicle(x, y, z) {
    let best = null;
    let bestDist = Infinity;
    for (const o of others.values()) {
      if (!o.inited || !o.vehicleCtrl || o.isPassenger) continue;
      // 校园卫士执勤车仅供单人执勤，不能搭载乘客
      if (o.patrol?.gd && o.vehicleCtrl.isScooter) continue;
      if (Math.abs((o.gy ?? 0.08) - y) > 2.4) continue;
      let surfDist = Infinity;
      if (o.vehicleCtrl.isCar) {
        const meta = getCarKindMeta(o.vehicleCtrl.carKind || 'sedan');
        const cosY = Math.cos(o.yaw || 0);
        const sinY = Math.sin(o.yaw || 0);
        const rx = x - o.wx;
        const rz = z - o.wz;
        const lx = rx * cosY - rz * sinY;
        const lz = rx * sinY + rz * cosY;
        surfDist = Math.hypot(Math.max(0, Math.abs(lx) - meta.wid * 0.5), Math.max(0, Math.abs(lz) - meta.len * 0.5));
        if (surfDist > 2.35) continue;
      } else {
        surfDist = Math.hypot(x - o.wx, z - o.wz);
        if (surfDist > 2.4) continue;
      }
      if (surfDist < bestDist) {
        bestDist = surfDist;
        const maxSeats = o.carMaxSeats || (o.vehicleCtrl.isCar ? 4 : 2);
        const seatCount = o.carSeatCount || 1;
        best = {
          driverId: o.id,
          driverName: o.name || '访客',
          isCar: !!o.vehicleCtrl.isCar,
          carKind: o.vehicleCtrl.carKind || '',
          isScooter: !o.vehicleCtrl.isCar && !!o.vehicleCtrl.isScooter,
          seatCount,
          maxSeats,
          full: seatCount >= maxSeats,
          x: o.wx,
          z: o.wz,
          dist: surfDist,
        };
      }
    }
    return best;
  }

  function requestJoinVehicle(driverId) {
    if (!ws || ws.readyState !== 1) return false;
    const idNum = Number(driverId);
    if (!Number.isInteger(idNum) || idNum <= 0) return false;
    sendWS({ t: 'vjoin_veh', d: idNum });
    return true;
  }

  function requestBenchSeatJoin(seatId) {
    if (!seatId || !isBenchSeatAction(seatId)) return false;
    if (!ws || ws.readyState !== 1) return false;
    lastSentKey = '';
    sendPos(false);
    sendWS({ t: 'seat_join', sid: seatId });
    return true;
  }

  function requestBenchSeatLeave() {
    lastSentKey = '';
    if (!ws || ws.readyState !== 1) return false;
    sendWS({ t: 'seat_leave' });
    return true;
  }

  function isBenchSeatOccupiedByRemote(seat) {
    if (!seat || !seat.seatId) return false;
    for (const o of others.values()) {
      if (o.action === seat.seatId) return true;
      if (o.inited && (o.action === 'sit' || isBenchSeatAction(o.action))) {
        if (Math.hypot((o.wx || 0) - seat.wx, (o.wz || 0) - seat.wz) <= 0.54) return true;
      }
    }
    return false;
  }

  function despawnRemote(id) {
    const entry = others.get(id);
    if (!entry) return;
    if (selectedRemoteId === id) clearSelectedRemoteTarget();
    remoteGroup.remove(entry.mesh);
    if (entry.vehicleCtrl && entry.vehicleCtrl.group) {
      remoteGroup.remove(entry.vehicleCtrl.group);
    }
    if (entry.domEl?.wrap) entry.domEl.wrap.remove();
    others.delete(id);
  }

  function sendWS(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  let lastSentElevDm = 0;
  function sendPos(hello) {
    if (!ws || ws.readyState !== 1) return;
    const [gx, gy] = worldToServerTile(player.position.x, player.position.z);
    const f = yawToFace(player.facingYaw);
    const zName = getZoneName ? String(getZoneName(player.position.x, player.position.z) || '').trim().slice(0, 24) : '';
    const rawAct = player.getNetworkAction ? player.getNetworkAction() : (player.getAction ? player.getAction() : '');
    const act = rawAct === 'call_react' ? '' : rawAct;
    const cid = (activeCampusId === 'shahe' || activeCampusId === 'hangzhou' || activeCampusId === 'baimahu' || activeCampusId === 'dayuncun') ? activeCampusId : 'xueyuanlu';
    const rawElevDm = Math.max(0, Math.min(800, Math.round(player.position.y * 10)));
    const elevDm = rawElevDm >= 4 ? rawElevDm : 0;
    const selfSnow = (getSnowEnabled && getSnowEnabled()) ? 1 : 0;
    const selfIce = (selfSnow && (player.skating || (isOnFrozenIce && isOnFrozenIce(player.position.x, player.position.z, player.position.y)))) ? 1 : 0;
    const key = `${cid},${gx},${gy},${f},${zName},${act},${elevDm},${selfSnow},${selfIce}`;
    if (!hello && key === lastSentKey) return;
    lastSentKey = key;
    const includeH = elevDm > 0 || lastSentElevDm > 0;
    lastSentElevDm = elevDm;
    const isHolding = getSelfHandCount() > 0;
    sendWS({
      t: (hello || !myId) ? 'hi' : 'mv',
      c: cid, x: gx, y: gy, f,
      ...(zName ? { z: zName } : {}),
      ...(act ? { a: act } : { a: '' }),
      ...(includeH ? { h: elevDm } : {}),
      ...(isHolding ? { mi: player.hasMoveInput ? 1 : 0 } : {}),
      sn: selfSnow,
      ...(selfIce ? { ice: 1 } : { ice: 0 }),
    });
  }

  function setActiveCampus(cid) {
    const next = (cid === 'shahe' || cid === 'hangzhou' || cid === 'baimahu' || cid === 'dayuncun') ? cid : 'xueyuanlu';
    if (next === activeCampusId) return;
    activeCampusId = next;
    emoteFx.clearAll();
    activeCallWaves.length = 0;
    cancelCallWaveCharge(false);
    cancelDuoApproach('');
    resetLocalHandHoldState();
    clearSelectedRemoteTarget();
    clearAllRemotes();
    lastSentKey = '';
    if (ws && ws.readyState === 1) {
      sendPos(true);
    }
  }

  function isSelfRemote(id, uid = 0) {
    if (myId != null && id === myId) return true;
    if (hasServerSession && me && Number(me.id) > 0 && Number(uid) > 0 && Number(uid) === Number(me.id)) {
      return true;
    }
    return false;
  }

  function clearAllRemotes() {
    for (const id of [...others.keys()]) despawnRemote(id);
  }

  function purgeSelfRemotes() {
    for (const [id, entry] of [...others.entries()]) {
      if (isSelfRemote(id, entry.userId)) despawnRemote(id);
    }
  }

  function onWSMessage(m) {
    const now = performance.now();
    if (m.t === 'w') {
      myId = m.id;
      purgeSelfRemotes();
      if (m.pid && isValidPixelId(m.pid)) {
        if (!hasServerSession || isGuestMode()) {
          guestPixelId = m.pid;
        } else if (me && !me.pixelId) {
          me = { ...me, pixelId: m.pid, pixelCodeSeed: m.pid };
        }
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
      if (m.cd && typeof m.cd === 'object') {
        if (Number.isFinite(Number(m.cd.world))) chatCdMs.world = Math.max(0, Number(m.cd.world));
        if (Number.isFinite(Number(m.cd.map))) chatCdMs.map = Math.max(0, Number(m.cd.map));
        if (Number.isFinite(Number(m.cd.nearby))) chatCdMs.nearby = Math.max(0, Number(m.cd.nearby));
      }
      if (typeof m.c === 'number') syncOnlineCountUI(m.c, true);
      if (pendingSnowCraft) {
        pendingSnowCraft = false;
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'craft' });
      }
      const curBench = player.getBenchSeat ? player.getBenchSeat() : null;
      if (curBench && curBench.seatId) {
        requestBenchSeatJoin(curBench.seatId);
      }
      if (!hasServerSession && currentOutfit && (currentOutfit.hdCharId || currentOutfit.customHairColor || currentOutfit.customShirtColor || currentOutfit.customPantsColor)) {
        online.skinChanged(encodeCompactGuestOutfit(currentOutfit));
      }
    } else if (m.t === 'n') {
      if (typeof m.c === 'number') syncOnlineCountUI(m.c, true);
    } else if (m.t === 'ch' && Array.isArray(m.list)) {
      loadCampusChatHistory(m.list);
    } else if (m.t === 'b') {
      const target = m.id === myId ? selfState : others.get(m.id);
      if (target) { target.say = m.s; target.sayAt = now; }
      const msgCh = 'nearby';
      const isMeMsg = m.id === myId;
      if (isMeMsg && chatCdMs[msgCh] > 0) {
        chatCdUntil[msgCh] = Date.now() + chatCdMs[msgCh];
      }
      const senderUid = Number(m.uid || (isMeMsg ? me?.id : others.get(m.id)?.userId) || 0);
      const senderSeed = String(m.gid || (isMeMsg ? me?.pixelCodeSeed : others.get(m.id)?.pixelCodeSeed) || (senderUid > 0 ? senderUid : ''));
      appendCampusChatMessage({
        kind: 'public',
        channel: msgCh,
        userId: senderUid,
        pixelCodeSeed: senderSeed,
        name: '',
        text: m.s,
        ts: m.ts || Date.now(),
        isMe: isMeMsg,
      });
    } else if (m.t === 'pm' || m.t === 'pm_check') {
      if (m.m) showBanner(m.m);
    } else if (m.t === 'ol' && Array.isArray(m.list)) {
      wsOnlineDirectory = m.list.filter((x) => x && x.n).map((x) => ({
        id: Number(x.id || 0),
        name: String(x.n || ''),
        gid: String(x.g || ''),
      }));
    } else if (m.t === 'vr' || m.t === 'vb' || m.t === 'vch' || m.t === 'vp' || m.t === 'vcheer') {
      if (virtualCommunity) virtualCommunity.handleWsPacket(m);
      if (m.t === 'vp' && isFriendsPanelOpen()) {
        refreshFriendsState().then(() => { if (isFriendsPanelOpen()) renderFriendsBladeBody(); });
      }
    } else if (m.t === 'pid_sync' && m.pid) {
      if (isValidPixelId(m.pid)) {
        if (hasServerSession && me && !me.isGuest) {
          me = { ...me, pixelId: m.pid, pixelCodeSeed: m.pid };
        } else {
          guestPixelId = m.pid;
        }
        if (virtualCommunity && typeof virtualCommunity.onPixelIdChanged === 'function') {
          virtualCommunity.onPixelIdChanged(m.pid);
        }
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
    } else if (m.t === 'renamed' && m.n) {
      if (me && !me.isGuest) {
        me = { ...me, name: m.n, pendingNameRequest: null, nameVerified: 1 };
        syncProfileBtnTip();
        nekketsuHub?.syncAuthState?.();
        refreshFriendsState();
        const setAccEl = settingsDropdown?.querySelector('.set-dd-acc-meta');
        if (setAccEl) setAccEl.textContent = me.gid ? `登录账号：${me.account || '已登录'} · ID：${me.gid}` : `登录账号：${me.account || '已登录'}`;
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
      if (m.m) showBanner(m.m);
    } else if (m.t === 'name_rejected') {
      if (me && !me.isGuest) {
        me = {
          ...me,
          pendingNameRequest: null,
          lastNameReview: {
            status: 'rejected',
            newName: m.newName || '',
            reviewNote: m.note || '',
            reviewedAt: Date.now(),
          },
        };
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
      if (m.m) showBanner(m.m);
    } else if (m.t === 'xhs_meet' && m.meet) {
      const rest = (friendsState.xhsMeets || []).filter((it) => Number(it.id) !== Number(m.meet.id));
      friendsState.xhsMeets = [m.meet, ...rest].slice(0, 30);
      if (m.meet.unread) {
        friendsState.unreadXhsCount = Number(friendsState.unreadXhsCount || 0) + 1;
        if (me) me.unreadXhsMeets = friendsState.unreadXhsCount;
      }
      syncFriendBadges();
      if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      showBanner('好友发来一份小红书合影对暗号，请在好友面板查看');
      refreshFriendsState();
    } else if (m.t === 'friend_request') {
      refreshFriendsState();
    } else if (m.t === 'friend_accepted' && m.friend && Number(m.friend.id) > 0) {
      const fUid = Number(m.friend.id);
      friendIdSet.add(fUid);
      refreshFriendsState().then(() => {
        if (isBladeOpen('friends')) renderFriendsBladeBody(false);
        openFriendRemarkModal(fUid, m.friend);
      });
    } else if (m.t === 'bug_reply') {
      if (m.m) showBanner(m.m);
      if (activeBugHistoryRefresh) activeBugHistoryRefresh();
      else fetchMyBugReports({ silent: true });
    } else if (m.t === 'e' && m.m) {
      if (m.code === 'need_verify' && me && !me.isGuest && typeof m.v === 'string') {
        me = { ...me, v: m.v };
      } else if (m.code === 'chat_cd' && m.ch && Number(m.remSec) > 0) {
        chatCdUntil[m.ch] = Date.now() + Number(m.remSec) * 1000;
      }
      showBanner(m.m);
    } else if (m.t === 's') {
      if (m.n) {
        for (const idStr in m.n) {
          const id = Number(idStr);
          const [, sk, sg, pt, uid, gid] = m.n[idStr];
          const numUid = Number(uid) || 0;
          if (isSelfRemote(id, numUid)) {
            despawnRemote(id);
            continue;
          }
          const entry = others.get(id) || spawnRemote(id, '');
          entry.name = '';
          entry.sign = sg || '';
          entry.patrol = (pt && typeof pt === 'object') ? pt : null;
          if (numUid > 0) entry.userId = numUid;
          entry.pixelCodeSeed = String(gid || (numUid > 0 ? numUid : '') || '');
          if (entry.skinH !== sk) {
            entry.skinH = sk;
            applyRemoteOutfit(entry, sk);
          }
        }
      }
      for (const row of (m.u || [])) {
        const [id, gx, gy, f, act, elevDm] = row;
        const existing = others.get(id);
        if (isSelfRemote(id, existing?.userId || 0)) {
          despawnRemote(id);
          continue;
        }
        const entry = existing || spawnRemote(id, '');
        const [wx, wz] = serverTileToWorld(gx, gy);
        const jump = !entry.inited || Math.hypot(wx - entry.wx, wz - entry.wz) > 10;
        const movedTile = !entry.inited || Math.hypot(wx - entry.targetX, wz - entry.targetZ) > 0.05;
        const inFreshJump = !jump && entry.jumpSimActive && (performance.now() - (entry.lastJumpActMs || 0)) < 680;
        if (inFreshJump) {
          // 空中跳跃/二段翻滚期间，防止 1.5m 格网滞后的 s 包把远端目标倒拉回起跳点背后造成空中回扯与倒转
          const jvx = entry.jumpVx || 0;
          const jvz = entry.jumpVz || 0;
          const jSpd = Math.hypot(jvx, jvz);
          const toTileX = wx - entry.wx;
          const toTileZ = wz - entry.wz;
          const tileBehind = jSpd > 0.35 && ((toTileX * jvx + toTileZ * jvz) < -0.25) && Math.hypot(toTileX, toTileZ) < 3.2;
          if (!tileBehind) {
            entry.targetX = wx;
            entry.targetZ = wz;
          }
        } else {
          entry.targetX = wx;
          entry.targetZ = wz;
        }
        const duoActLocked = entry.action === 'call_react' || entry.action === 'polaroid_selfie' || entry.action === 'high_five';
        const duoPosActive = Boolean(entry.duoPosTarget && performance.now() < entry.duoPosTarget.until);
        if (!inFreshJump && (movedTile || (!duoActLocked && !duoPosActive))) {
          entry.targetYaw = faceToYaw(f);
        }
        entry.targetElev = Number.isFinite(elevDm) ? (elevDm * 0.1) : 0;
        if (entry.jumpSimEndedMs && entry.targetElev <= (entry.jumpSimEndSupportY ?? 0.08) + 0.28) {
          entry.jumpSimEndedMs = 0;
        }
        const nextAct = typeof act === 'string' ? act : '';
        if (entry.action !== nextAct && !(entry.action === 'call_react' && !nextAct) && !(duoActLocked && !nextAct && !movedTile)) {
          entry.action = nextAct;
          entry.actionTime = 0;
          if (nextAct !== 'polaroid_selfie' && nextAct !== 'high_five') entry.actionSeatMode = '';
        }
        if (jump) {
          entry.wx = wx;
          entry.wz = wz;
          entry.elev = entry.targetElev;
          entry.yaw = entry.targetYaw;
          const initBaseGy = getGroundY ? getGroundY(wx, wz, entry.targetElev) : 0.08;
          entry.gy = (entry.elev > initBaseGy + 0.15) ? entry.elev : initBaseGy;
          entry.jumpSimActive = false;
          entry.jumpSimY = entry.gy;
          entry.jumpVy = 0;
          entry.jumpVx = 0;
          entry.jumpVz = 0;
          entry.jumpYaw = null;
          entry.jumpBaseSupportY = null;
          entry.jumpSimEndedMs = 0;
          entry.jumpSimEndSupportY = initBaseGy;
          entry.jumpCount = 0;
          entry.flipActive = false;
          entry.flipTime = 0;
          entry.skateSpinTimer = 0;
          entry.doubleJumpFxTimer = 0;
          entry.landSquash = 0;
          entry.airPeakElev = 0;
          entry.airWasFalling = false;
          entry.mesh.userData.shadowGroundY = getRemoteSupportY(wx, wz, entry.gy);
          entry.mesh.position.set(wx, entry.gy, wz);
          entry.mesh.rotation.set(0, entry.yaw, 0);
          entry.inited = true;
        }
      }
      for (const id of (m.g || [])) despawnRemote(id);
    } else if (patrolCtrl && patrolCtrl.handleWsPacket(m)) {
      return;
    } else if (m.t === 'seat_res') {
      if (!m.ok) {
        const curBench = player.getBenchSeat ? player.getBenchSeat() : null;
        if (curBench && (!m.sid || curBench.seatId === m.sid)) {
          curBench._serverRejected = true;
          player.exitBenchSeat();
        }
        if (m.reason === 'occupied') {
          showBanner(tr('该座位已被占座，换个空位吧'));
        } else if (m.reason === 'too_far') {
          showBanner(tr('离座椅太远，走近一点再坐下'));
        } else if (m.reason === 'busy') {
          showBanner(tr('当前状态无法入座'));
        }
      }
    } else if (m.t === 'vseat') {
      if (m.ok) {
        const spec = parseRemoteRideAction(m.a);
        if (spec && !spec.isPassenger) {
          _passengerMissingSec = 0;
          const drv = others.get(m.d);
          player.enterPassengerVehicle({
            driverId: m.d,
            seat: m.seat || 1,
            maxSeats: m.max || spec.maxSeats || 4,
            seatCount: m.count || 2,
            isCar: spec.isCar,
            carKind: spec.carKind || 'sedan',
            isScooter: spec.isScooter,
            driverName: m.dn || '',
            colorHex: spec.colorHex,
            x: (drv && drv.inited) ? drv.wx : null,
            y: (drv && drv.inited) ? (drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08)) : null,
            z: (drv && drv.inited) ? drv.wz : null,
            yaw: (drv && drv.inited) ? (drv.yaw || 0) : null,
          });
          if (drv && drv.inited) {
            player.syncPassengerTransform(drv.wx, drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08), drv.wz, drv.yaw || 0, drv.steerLean || 0, drv.speedRatio || 0);
          }
          const touchUI = isMobileTouchUI();
          showBanner(tr(spec.isCar
            ? (touchUI ? '已上车搭乘，点「下车」下车' : '已上车搭乘，按 F 下车')
            : (spec.isScooter
              ? (touchUI ? '已坐上电动车后座，点「下车」下车' : '已坐上电动车后座，按 F 下车')
              : (touchUI ? '已坐上自行车后座，点「下车」下车' : '已坐上自行车后座，按 F 下车'))));
        }
      } else {
        if (m.reason === 'full') {
          showBanner(tr(m.max === 2 ? '后座已满员（最多 2 人）' : '车上已满员（最多 4 人）'));
        } else if (m.reason === 'too_far') {
          showBanner(tr('车辆已驶远，靠近后再试'));
        } else if (m.reason === 'patrol_no_passenger') {
          showBanner('执勤车不可带人');
        }
      }
    } else if (m.t === 'patrol_bikes_sync') {
      clearOtherParkedPatrolBikes();
      const list = Array.isArray(m.list) ? m.list : [];
      for (let i = 0; i < list.length; i++) upsertOtherParkedPatrolBike(list[i]);
    } else if (m.t === 'patrol_bike_park') {
      if (m.bike) upsertOtherParkedPatrolBike(m.bike);
    } else if (m.t === 'patrol_bike_unpark') {
      removeOtherParkedPatrolBike(Number(m.id) || 0);
    } else if (m.t === 'snow_sync') {
      if (typeof onSnowSyncList === 'function') {
        try { onSnowSyncList(Array.isArray(m.list) ? m.list : []); } catch {}
      }
      const hps = (m.hps && typeof m.hps === 'object') ? m.hps : null;
      for (const [oid, o] of others.entries()) {
        const val = hps && Object.prototype.hasOwnProperty.call(hps, oid) ? Number(hps[oid]) : 5;
        o.snowHp = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.floor(val))) : 5;
      }
    } else if (m.t === 'snow_me') {
      if (typeof onSnowSelfState === 'function') {
        try { onSnowSelfState(m); } catch {}
      }
      if (actionTrayOpen) syncPatrolActionButtons();
    } else if (m.t === 'snow_hp') {
      const rem = others.get(Number(m.id));
      if (rem && Number.isFinite(Number(m.hp))) {
        rem.snowHp = Math.max(0, Math.min(5, Math.floor(Number(m.hp))));
      }
    } else if (m.t === 'snow_shoveled') {
      if (m.ok) {
        showBanner(m.onRoad ? '已铲除车行道上的雪人' : '已铲除雪人', 2200);
      } else if (m.m) {
        showBanner(m.m, 2400);
      }
    } else if (m.t === 'snow') {
      if (typeof onSnowNetworkEvent === 'function') {
        try {
          onSnowNetworkEvent(m, {
            myConnId: myId,
            findRemoteById: (rid) => others.get(rid) || null,
          });
        } catch {}
      }
    } else if (m.t === 'call_wave') {
      handleRemoteCallWave(m);
    } else if (m.t === 'jump_act') {
      handleRemoteJumpAct(m);
    } else if (m.t === 'duo_meet') {
      handleRemoteDuoMeet(m);
    } else if (m.t === 'duo_ready') {
      handleRemoteDuoReady(m);
    } else if (m.t === 'social_act') {
      handleRemoteSocialAct(m);
    } else if (m.t === 'hh_state') {
      applyHandHoldStatePacket(m);
    } else if (m.t === 'hh_linked') {
      if (_duoApproach && _duoApproach.kind === 'hand_hold') {
        cancelDuoApproach('');
      }
      playEmoteSfx('hand_hold');
      emoteFx.spawnHandHoldLink({ x: player.position.x, y: player.position.y, z: player.position.z });
      const cnt = getSelfHandCount();
      showBanner(tr(cnt >= 2
        ? '已牵满两只手（2/2）· 单人动另一人跟随，同时动则松手'
        : '已牵手（1/2）· 还可再牵一人；单人动跟随，两人同动分开'), 2600);
      syncActionDockUI();
      syncPatrolStatusHud();
    } else if (m.t === 'hh_break') {
      if (m.reason === 'both_moved') showBanner(tr('两人同时移动，手分开了'), 2000);
      else if (m.reason === 'ice_no_snow') {
        const selfSnowOn = !!(getSnowEnabled && getSnowEnabled());
        showBanner(tr(selfSnowOn ? '对方未开启下雪模式，已留在岸边' : '未开启下雪模式无法上冰滑冰，已留在岸边'), 2400);
      }
      else if (m.reason === 'released') showBanner(tr('已松手'), 1500);
      else if (m.reason === 'disconnect') showBanner(tr('对方已离开，手松开了'), 1800);
      syncActionDockUI();
      syncPatrolStatusHud();
    } else if (m.t === 'hh_err' && m.m) {
      showBanner(tr(m.m), 2200);
    } else if (m.t === 'vseats') {
      const cnt = Math.max(1, Number(m.count || 1));
      const maxS = Math.max(2, Number(m.max || 4));
      if (player.vehicle && (m.d === myId || (player.vehicle.isPassenger && player.vehicle.driverId === m.d))) {
        player.vehicle.seatCount = cnt;
        player.vehicle.maxSeats = maxS;
        player.vehicle.seats = Array.isArray(m.seats) ? m.seats : [];
        if (typeof player.onVehicleChange === 'function') {
          try { player.onVehicleChange(player.vehicle, player.vehicle); } catch {}
        }
      }
      const drv = others.get(m.d);
      if (drv) {
        drv.carSeatCount = cnt;
        drv.carMaxSeats = maxS;
      }
    } else if (m.t === 'veject') {
      if (player.isPassenger && player.isPassenger() && (!m.d || player.vehicle.driverId === m.d)) {
        player.exitPassengerVehicle({ notifyServer: false });
        showBanner(tr('司机已下车，你已安全下车'));
      }
    }
  }

  function detachAndCloseWS(code = 1000) {
    resetLocalHandHoldState();
    if (player.isPassenger && player.isPassenger()) {
      player.exitPassengerVehicle({ notifyServer: false });
    }
    if (wsRetryTimer) {
      clearTimeout(wsRetryTimer);
      wsRetryTimer = null;
    }
    if (hbTimer) {
      clearInterval(hbTimer);
      hbTimer = null;
    }
    const prev = ws;
    ws = null;
    if (prev) {
      prev.onopen = null;
      prev.onmessage = null;
      prev.onclose = null;
      prev.onerror = null;
      try { if (prev.readyState <= 1) prev.close(code); } catch {}
    }
  }

  function connectWS() {
    if (!('WebSocket' in window)) return;
    detachAndCloseWS(1000);
    const qs = `vid=${encodeURIComponent(getVisitorId())}&dev=${encodeURIComponent(getDeviceType())}`;
    const url = `${location.protocol === 'https:' ? 'wss://' : 'ws://'}${location.host}/__online?${qs}`;
    let sock;
    try { sock = new WebSocket(url); } catch { scheduleWS(); return; }
    ws = sock;
    sock.onopen = () => {
      if (sock !== ws) return;
      retryMs = 1000;
      lastSentKey = '';
      sendPos(true);
      if (hbTimer) clearInterval(hbTimer);
      hbTimer = setInterval(() => {
        if (sock !== ws) return;
        sendWS({ t: 'hb' });
      }, 15000);
    };
    sock.onmessage = (e) => {
      if (sock !== ws) return;
      try { onWSMessage(JSON.parse(e.data)); } catch {}
    };
    sock.onclose = (ev) => {
      if (sock !== ws) return;
      ws = null;
      if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
      clearAllRemotes();
      myId = null;
      syncOnlineCountUI(null, false);
      // 4001 表示同账号在更新连接/另一标签页上线，避免双标签互踢死循环；切回本页 focus/visible 时自动重连
      if (ev && ev.code === 4001) return;
      scheduleWS();
    };
    sock.onerror = () => {};
  }
  function scheduleWS() {
    if (wsRetryTimer) clearTimeout(wsRetryTimer);
    wsRetryTimer = setTimeout(() => {
      wsRetryTimer = null;
      connectWS();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  }
  function wakeWS() {
    if (!ws || ws.readyState > 1) {
      if (wsRetryTimer) { clearTimeout(wsRetryTimer); wsRetryTimer = null; }
      retryMs = 300;
      connectWS();
    } else if (ws.readyState === 1) {
      sendWS({ t: 'hb' });
      lastSentKey = '';
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistPlayerState(true, true);
    else wakeWS();
  });
  window.addEventListener('online', wakeWS);
  window.addEventListener('focus', wakeWS);
  window.addEventListener('pagehide', () => {
    persistPlayerState(true, true);
    detachAndCloseWS(1000);
  });
  setInterval(() => {
    if (!document.hidden && hasServerSession) persistPlayerState(false, false);
  }, 4000);

  const online = {
    reconnect() {
      retryMs = 300;
      detachAndCloseWS(1000);
      clearAllRemotes();
      myId = null;
      syncOnlineCountUI(null, false);
      connectWS();
    },
    say(text) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'say', ch: 'nearby', s: text });
      return true;
    },
    whisper(to, text) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'pm', to, s: text });
      return true;
    },
    checkPrivateTarget(to) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'pm_check', to });
      return true;
    },
    requestOnlineList() {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      const nowMs = Date.now();
      if (nowMs - lastOlReqAt < 1200) return true;
      lastOlReqAt = nowMs;
      sendWS({ t: 'ol' });
      return true;
    },
    sign(text) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      selfState.sign = String(text || '').trim().slice(0, 20);
      sendWS({ t: 'sign', s: selfState.sign });
      return true;
    },
    skinChanged(guestCode = '') {
      if (guestCode) sendWS({ t: 'skin', o: guestCode });
      else sendWS({ t: 'skin' });
    },
    actionChanged(act) {
      lastSentKey = '';
      const a = String(act || '');
      if (a === 'call_react' || isBenchSeatAction(a)) return;
      sendWS({ t: 'act', a });
    },
    getRemoteList() {
      const arr = [];
      for (const o of others.values()) {
        if (!o.inited) continue;
        const dist = Math.round(Math.hypot(o.wx - player.position.x, o.wz - player.position.z));
        const cachedOutfit = o.skinH ? skinOutfitCache.get(o.skinH) || null : null;
        const nm = o.name || '访客';
        arr.push({
          id: o.id,
          x: o.wx,
          z: o.wz,
          wx: o.wx,
          wz: o.wz,
          gy: o.gy ?? 0.08,
          dist,
          name: nm,
          isGuest: nm === '访客',
          outfit: cachedOutfit,
          patrol: o.patrol || null,
          vehicleCtrl: o.vehicleCtrl || null,
          isPassenger: !!o.isPassenger,
        });
      }
      return arr;
    },
  };

  function isVerifiedBuaaNow() {
    if (!hasServerSession || !me || me.isGuest) return false;
    if (me.role === 'admin') return true;
    const vs = me.v || me.vstatus || 'none';
    return vs === 'student' || vs === 'alumni';
  }

  // ---- 校园秩序执法 / 禁行区警报 / 抓捕奖励 / 起飞 / 吸烟 / 弹跳 / 牵手同行 ----
  const patrolStatusHudEl = (() => {
    const bar = document.createElement('div');
    bar.id = 'patrol-status-hud';
    bar.className = 'patrol-status-hud';
    bar.hidden = true;
    document.body.appendChild(bar);
    return bar;
  })();

  let patrolCtrl = null;
  let _patrolHudTick = 0;
  let _lastPatrolHudHtml = '';

  const hudPatrolDotsEl = document.getElementById('hud-patrol-dots');
  if (hudPatrolDotsEl) {
    hudPatrolDotsEl.hidden = true;
    hudPatrolDotsEl.innerHTML = '';
    hudPatrolDotsEl.classList.remove('can-claim');
  }

  function syncPatrolStatusHud() {
    if (!patrolCtrl || !patrolStatusHudEl) return;
    const st = patrolCtrl.state;
    // 起飞与捶地已全面免费无限开放，不再显示左上角小地图下方充能点槽
    if (hudPatrolDotsEl && !hudPatrolDotsEl.hidden) {
      hudPatrolDotsEl.innerHTML = '';
      hudPatrolDotsEl.classList.remove('can-claim');
      hudPatrolDotsEl.title = '';
      hudPatrolDotsEl.hidden = true;
    }
    // 严格只保留唯一顶部提示条：按最高优先级挑 1 条巡逻常驻状态交给统一 #banner 渲染，彻底杜绝双条叠加冗余 UI
    let nextPersist = null;
    if (st.faintRemSec > 0) {
      nextPersist = { text: `眩晕 ${Math.ceil(st.faintRemSec)}s`, tone: 'dizzy', btnLabel: '', btnAct: '' };
    } else if (st.noSmokeRemSec > 0) {
      nextPersist = { text: `无烟罚走 ${formatCompactActionTime(st.noSmokeRemSec)}`, tone: 'penalty', btnLabel: '', btnAct: '' };
    } else if (st.smokingRemSec > 0) {
      nextPersist = { text: `吸烟中 ${Math.ceil(st.smokingRemSec)}s`, tone: '', btnLabel: '', btnAct: '' };
    } else if (patrolCtrl.isCarrying() && patrolCtrl.isFlying()) {
      nextPersist = { text: '牵手飞行中', tone: 'fly', btnLabel: '', btnAct: '' };
    } else if (patrolCtrl.isCarrying()) {
      nextPersist = { text: `牵手 ${st.carryPartnerName || '同学'}`, tone: 'carry', btnLabel: '松手', btnAct: 'stop-carry' };
    } else if (patrolCtrl.isCarried()) {
      nextPersist = st.carryMode === 'fly'
        ? { text: '被牵手飞行中', tone: 'carry', btnLabel: '脱离', btnAct: 'stop-carry' }
        : { text: `被 ${st.carriedByName || '同学'} 牵手`, tone: 'carry', btnLabel: '松手', btnAct: 'stop-carry' };
    } else if (getSelfHandCount() > 0) {
      const cnt = getSelfHandCount();
      nextPersist = { text: `牵手中 (${cnt}/2)`, tone: 'carry', btnLabel: '松手', btnAct: 'stop-handhold' };
    } else if (patrolCtrl.isFlying()) {
      nextPersist = { text: '起飞中', tone: 'fly', btnLabel: '', btnAct: '' };
    } else if (st.smellRemSec > 0) {
      nextPersist = { text: `烟味 ${formatCompactActionTime(st.smellRemSec)}`, tone: 'smell', btnLabel: '', btnAct: '' };
    }
    const pKey = nextPersist ? `${nextPersist.tone}|${nextPersist.btnAct}|${nextPersist.text}` : '';
    if (pKey === _lastPatrolHudHtml) return;
    _lastPatrolHudHtml = pKey;
    _bannerPersist = nextPersist;
    if (patrolStatusHudEl) patrolStatusHudEl.hidden = true;
    renderUnifiedBanner(false);
  }

  patrolStatusHudEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  patrolStatusHudEl.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('.ps-mini-btn') : null;
    if (!btn || !patrolCtrl) return;
    e.stopPropagation();
    const act = btn.dataset.ps;
    if (act === 'stop-fly') patrolCtrl.toggleFly(player.isRiding && player.isRiding());
    else if (act === 'stop-bounce') patrolCtrl.toggleBounce(player.isRiding && player.isRiding());
    else if (act === 'stop-carry') patrolCtrl.stopCarry();
    else if (act === 'stop-handhold') releaseHands(0);
  });

  // 吸烟完成时：自动展开动作栏，暖金能量球从「吸烟」飞入「捶地」按钮并触发闪烁 + 上浮 +3！
  function playSmokeToPoundAnimation(addedCount = POUND_GRANT_COUNT) {
    if (!actionTrayOpen) setActionTrayOpen(true);
    requestAnimationFrame(() => {
      const srcEl = document.querySelector('#action-tray [data-action="patrol_smoke"]') || document.getElementById('btn-action-dock');
      const dstEl = document.querySelector('#action-tray [data-action="patrol_pound"]') || document.getElementById('btn-action-dock');
      if (!srcEl || !dstEl) return;
      const sr = srcEl.getBoundingClientRect();
      const dr = dstEl.getBoundingClientRect();
      const sx = sr.left + sr.width * 0.5;
      const sy = sr.top + sr.height * 0.5;
      const tx = dr.left + dr.width * 0.5;
      const ty = dr.top + dr.height * 0.5;
      let landed = 0;
      const count = 4;
      for (let i = 0; i < count; i++) {
        const orb = document.createElement('span');
        orb.className = 'patrol-fly-orb';
        document.body.appendChild(orb);
        const delay = i * 55;
        const dur = 420 + i * 24;
        const ctrlX = (sx + tx) * 0.5 + (i - 1.5) * 14;
        const ctrlY = Math.min(sy, ty) - 48 - i * 8;
        const t0 = performance.now() + delay;
        const step = (nowMs) => {
          const elapsed = nowMs - t0;
          if (elapsed < 0) { orb.style.opacity = '0'; requestAnimationFrame(step); return; }
          const p = Math.min(1, elapsed / dur);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) * 0.5;
          const inv = 1 - ease;
          const x = inv * inv * sx + 2 * inv * ease * ctrlX + ease * ease * tx;
          const y = inv * inv * sy + 2 * inv * ease * ctrlY + ease * ease * ty;
          const sc = 0.8 + Math.sin(p * Math.PI) * 0.5;
          orb.style.opacity = String(p > 0.86 ? Math.max(0, (1 - p) / 0.14) : 1);
          orb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(2)})`;
          if (p < 1) requestAnimationFrame(step);
          else {
            orb.remove();
            landed += 1;
            if (landed === count) {
              dstEl.classList.remove('claim-flash-fly');
              void dstEl.offsetWidth;
              dstEl.classList.add('claim-flash-fly');
              setTimeout(() => dstEl.classList.remove('claim-flash-fly'), 640);
              const pop = document.createElement('span');
              pop.className = 'patrol-fly-plus';
              pop.textContent = `+${Math.round(addedCount)}`;
              pop.style.left = `${Math.round(tx)}px`;
              pop.style.top = `${Math.round(dr.top - 4)}px`;
              document.body.appendChild(pop);
              setTimeout(() => pop.remove(), 940);
            }
          }
        };
        requestAnimationFrame(step);
      }
    });
  }

  patrolCtrl = createCampusPatrolClient({
    sendWS,
    isWsConnected: () => !!(ws && ws.readyState === 1),
    showBanner,
    onCarryStart: () => {
      playEmoteSfx('hand_hold');
      emoteFx.spawnHandHoldLink({ x: player.position.x, y: player.position.y, z: player.position.z });
      syncActionDockUI();
    },
    onGuardianLiverySync: (isGuardian) => {
      if (player.setVehiclePoliceLivery) player.setVehiclePoliceLivery(isGuardian);
      if (!isGuardian && player.clearParkedPatrolBike) player.clearParkedPatrolBike({ fade: true, notify: true });
    },
    onActionForce: (actId) => {
      if (actId) {
        if (actId === 'redcard' && player.isRiding && player.isRiding()) return;
        if (player.setAction) player.setAction(actId, { toggle: false });
      } else {
        const cur = player.getAction ? player.getAction() : '';
        if (cur === 'smoke' || cur === 'faint' || cur === 'fly' || cur === 'pound' || cur === 'redcard') {
          if (player.clearAction) player.clearAction();
        }
      }
      syncActionDockUI();
    },
    onSmokeDone: () => {},
    onPoundEmpty: () => {},
    onBounceEmpty: () => {},
    onFlyEmpty: () => {},
    onStateChange: () => {
      syncPatrolStatusHud();
      if (actionTrayOpen) syncPatrolActionButtons();
    },
  });

  player.onFallFaint = null;
  player.onAutoEnterFlight = () => {
    if (patrolCtrl) {
      patrolCtrl.enterAutoFly();
      syncActionDockUI();
    }
  };
  player.onFlyAutoLand = (isRoof) => {
    if (patrolCtrl && patrolCtrl.isFlying()) {
      patrolCtrl.stopFlySilent();
      syncActionDockUI();
      showBanner(isRoof ? '已落至屋顶' : '已落地');
    }
  };
  player.onParkedPatrolBikeChange = (info) => {
    if (ws && ws.readyState === 1) {
      if (info) sendWS({ t: 'patrol_park_bike', x: info.x, y: info.y, z: info.z, yaw: info.yaw });
      else sendWS({ t: 'patrol_unpark_bike' });
    }
  };

  // ---- 底部居中上拉式快捷预设短语栏（仅保留附近频道，4 组 18 条预设短语一键发送） ----
  const chatDockEl = document.getElementById('chat-dock');
  const chatHandleEl = document.getElementById('chat-handle');
  const chatPanelEl = document.getElementById('chat-panel');
  const chatPaneEl = document.getElementById('chat-pane');
  const chatHistoryEl = document.getElementById('chat-history');
  const chatPresetToolbarEl = document.getElementById('chat-preset-toolbar');
  const chatPresetGridEl = document.getElementById('chat-preset-grid');
  const chatUnreadEl = document.getElementById('chat-unread-badge');
  const actionDockEl = document.getElementById('action-dock');
  const btnActionDockEl = document.getElementById('btn-action-dock');
  const bottomDockToggleEl = document.getElementById('bottom-dock-toggle');
  const actionTrayEl = document.getElementById('action-tray');

  const CHAT_CH_LABEL = { nearby: '附近' };

  const PRESET_PHRASE_GROUPS = [
    {
      id: 'greet',
      label: '打招呼',
      phrases: [
        'Hi！',
        '怀念母校！',
        '外校来串门的！',
        '梦校打卡！冲鸭！',
        '这里也太好看了吧',
        '谢谢带路！',
      ],
    },
    {
      id: 'social',
      label: '互动',
      phrases: [
        '来拍张合照吧！',
        '跟我来，这边超好看！',
        '上车，一起逛校园！',
        '你的穿搭好好看！',
      ],
    },
    {
      id: 'daily',
      label: '日常',
      phrases: [
        '去图书馆卷了',
        '今天去哪干饭？',
        '早八人，启动！',
        '许愿不挂科',
        '刚下课，出来放风',
        '我迷路了，救命！',
      ],
    },
    {
      id: 'farewell',
      label: '道别',
      phrases: [
        '下次再一起逛！',
        '前程似锦！',
      ],
    },
  ];
  const PRESET_PHRASE_SET = new Set(PRESET_PHRASE_GROUPS.flatMap((g) => g.phrases));

  let chatOpen = false;
  let actionTrayOpen = false;
  let lastBottomTab = 'chat';
  let chatUnread = 0;
  let activePresetGroup = 'all';
  const chatCdMs = { world: 10000, map: 5000, nearby: 2000 };
  const chatCdUntil = { world: 0, map: 0, nearby: 0 };
  let lastOlReqAt = 0;
  let wsOnlineDirectory = [];
  const chatMessages = [];

  function formatChatTime(ts) {
    const d = new Date(ts || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `[${hh}:${mm}]`;
  }

  function syncChatUnreadUI() {
    if (!chatUnreadEl) return;
    if (chatUnread > 0 && !chatOpen) {
      chatUnreadEl.hidden = false;
      chatUnreadEl.textContent = chatUnread > 99 ? '99+' : String(chatUnread);
      chatUnreadEl.classList.remove('has-pm');
    } else {
      chatUnreadEl.hidden = true;
      chatUnreadEl.textContent = '0';
      chatUnreadEl.classList.remove('has-pm');
    }
  }

  function selectChatChannel() {
    chatChannel = 'nearby';
    renderPresetToolbar();
  }

  function sendPresetPhrase(phrase, btnEl = null) {
    const clean = String(phrase || '').trim();
    if (!PRESET_PHRASE_SET.has(clean)) return false;
    const ch = 'nearby';
    const cdUntil = chatCdUntil[ch] || 0;
    if (cdUntil > Date.now()) {
      const remSec = Math.max(1, Math.ceil((cdUntil - Date.now()) / 1000));
      showBanner(`冷却中 ${remSec} 秒后可发出`);
      return false;
    }
    if (!online.say(clean, ch)) {
      wakeWS();
      showBanner('正在连接校园联机，请稍后再试');
      return false;
    }
    if (chatCdMs[ch] > 0) {
      chatCdUntil[ch] = Date.now() + chatCdMs[ch];
    }
    if (btnEl) {
      btnEl.classList.add('is-sent');
      clearTimeout(btnEl._sentTimer);
      btnEl._sentTimer = setTimeout(() => btnEl.classList.remove('is-sent'), 420);
    }
    return true;
  }

  function renderPresetToolbar() {
    if (!chatPresetToolbarEl) return;
    chatPresetToolbarEl.hidden = true;
    chatPresetToolbarEl.textContent = '';
  }

  function renderPresetGrid() {
    if (!chatPresetGridEl) return;
    chatPresetGridEl.textContent = '';
    for (const grp of PRESET_PHRASE_GROUPS) {
      const sec = el('div', 'chat-preset-sec');
      sec.appendChild(el('div', 'chat-preset-sec-lbl', tr(grp.label)));
      const list = el('div', 'chat-preset-list');
      for (const phrase of grp.phrases) {
        const b = el('button', 'chat-preset-btn', tr(phrase));
        b.type = 'button';
        b.dataset.phrase = phrase;
        b.title = tr(phrase);
        b.onclick = (e) => {
          e.stopPropagation();
          sendPresetPhrase(phrase, b);
        };
        list.appendChild(b);
      }
      sec.appendChild(list);
      chatPresetGridEl.appendChild(sec);
    }
  }

  function syncChatInputPlaceholder() {
    renderPresetToolbar();
    renderPresetGrid();
  }

  // 已移除底部聊天记录栏与空态说明文字，仅保留角色头顶气泡与预设短语点击发送
  function renderCampusChatHistory() {}
  function loadCampusChatHistory() {}
  function appendCampusChatMessage() {}

  function syncBottomDockContainer() {
    const anyOpen = chatOpen || actionTrayOpen;
    const activeTab = actionTrayOpen ? 'action' : (chatOpen ? 'chat' : '');
    document.body.classList.toggle('chat-open', chatOpen);
    document.body.classList.toggle('action-open', actionTrayOpen);
    if (chatDockEl) {
      chatDockEl.classList.remove('dragging');
      chatDockEl.classList.toggle('open', anyOpen);
      if (activeTab) chatDockEl.dataset.dockTab = activeTab;
      else delete chatDockEl.dataset.dockTab;
    }
    if (chatPanelEl) {
      chatPanelEl.style.height = '';
      chatPanelEl.setAttribute('aria-hidden', anyOpen ? 'false' : 'true');
    }
    if (chatPaneEl) chatPaneEl.hidden = !chatOpen;
    if (actionTrayEl) actionTrayEl.hidden = !actionTrayOpen;
    if (actionDockEl) actionDockEl.classList.toggle('open', actionTrayOpen);
    if (chatHandleEl) {
      chatHandleEl.setAttribute('aria-expanded', chatOpen ? 'true' : 'false');
      setI18nAttr(chatHandleEl, 'title', chatOpen ? '点击或下拉收起快捷短语' : '点击或上拉打开快捷短语');
    }
    if (btnActionDockEl) {
      btnActionDockEl.setAttribute('aria-expanded', actionTrayOpen ? 'true' : 'false');
    }
    if (bottomDockToggleEl) {
      bottomDockToggleEl.setAttribute('aria-expanded', anyOpen ? 'true' : 'false');
      setI18nAttr(bottomDockToggleEl, 'title', anyOpen ? '收起面板' : '展开面板');
    }
  }

  function setChatOpen(nextOpen) {
    const want = !!nextOpen;
    if (want && !chatOpen) trackFeature('ui_chat_open');
    chatOpen = want;
    if (want) lastBottomTab = 'chat';
    if (want && actionTrayOpen) actionTrayOpen = false;
    syncBottomDockContainer();
    if (chatOpen) {
      chatUnread = 0;
      syncChatUnreadUI();
      renderPresetToolbar();
      renderPresetGrid();
      renderCampusChatHistory(true);
    }
  }

  // 移动端软键盘弹起实时感知（visualViewport），用于搜索/编辑表单等输入框防遮挡
  if (typeof window !== 'undefined' && window.visualViewport) {
    const syncVirtualKeyboardInset = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const kbH = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const kbOpen = kbH > 90;
      document.documentElement.style.setProperty('--kb-h', `${kbOpen ? kbH : 0}px`);
      document.body.classList.toggle('kb-open', kbOpen);
    };
    window.visualViewport.addEventListener('resize', syncVirtualKeyboardInset);
    window.visualViewport.addEventListener('scroll', syncVirtualKeyboardInset);
    window.addEventListener('focusout', () => setTimeout(syncVirtualKeyboardInset, 120));
  }

  if (chatDockEl) {
    chatDockEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    chatDockEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }

  if (chatHandleEl && chatPanelEl && chatDockEl) {
    let draggingChat = false;
    let dragPointerId = null;
    let dragStartY = 0;
    let dragStartChatOpen = false;
    let dragStartAnyOpen = false;
    let dragBaseH = 0;
    let dragMoved = false;
    let lastPointerToggleAt = 0;
    const getExpandedPanelHeight = () => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      if (vh <= 540 && vw > vh) return Math.min(210, Math.round(vh * 0.52));
      if (vw <= 600 && vh > vw) return Math.min(304, Math.round(vh * 0.44));
      return Math.min(312, Math.round(vh * 0.43));
    };
    chatHandleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      draggingChat = true;
      dragPointerId = e.pointerId;
      dragStartY = e.clientY;
      dragStartChatOpen = chatOpen;
      dragStartAnyOpen = chatOpen || actionTrayOpen;
      dragBaseH = dragStartAnyOpen ? (chatPanelEl.getBoundingClientRect().height || getExpandedPanelHeight()) : 0;
      dragMoved = false;
      try { chatHandleEl.setPointerCapture(e.pointerId); } catch {}
    });
    const onChatDragMove = (e) => {
      if (!draggingChat || (dragPointerId !== null && e.pointerId !== dragPointerId)) return;
      const dy = dragStartY - e.clientY;
      if (!dragMoved && Math.abs(dy) > 5) {
        dragMoved = true;
        if (!dragStartAnyOpen) {
          if (chatPaneEl) chatPaneEl.hidden = false;
          if (actionTrayEl) actionTrayEl.hidden = true;
        }
        chatDockEl.classList.add('dragging');
      }
      if (dragMoved) {
        const maxH = getExpandedPanelHeight();
        chatPanelEl.style.height = `${Math.round(Math.max(0, Math.min(maxH, dragBaseH + dy)))}px`;
      }
    };
    const endChatDrag = (e, canceled = false) => {
      if (!draggingChat || (dragPointerId !== null && e.pointerId !== dragPointerId)) return;
      draggingChat = false;
      const pid = dragPointerId;
      dragPointerId = null;
      try { if (pid !== null) chatHandleEl.releasePointerCapture(pid); } catch {}
      chatDockEl.classList.remove('dragging');
      chatPanelEl.style.height = '';
      lastPointerToggleAt = performance.now();
      if (canceled) { syncBottomDockContainer(); return; }
      if (!dragMoved) { setChatOpen(!dragStartChatOpen); return; }
      const dy = dragStartY - e.clientY;
      if (dragStartAnyOpen) {
        if (dy <= -24) {
          actionTrayOpen = false;
          setChatOpen(false);
        } else {
          syncBottomDockContainer();
        }
      } else {
        setChatOpen(dy > 24);
      }
    };
    window.addEventListener('pointermove', onChatDragMove);
    window.addEventListener('pointerup', (e) => endChatDrag(e, false));
    window.addEventListener('pointercancel', (e) => endChatDrag(e, true));
    chatHandleEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() - lastPointerToggleAt < 350) return;
      setChatOpen(!chatOpen);
    });
  }

  renderPresetToolbar();
  renderPresetGrid();
  renderCampusChatHistory(false);
  syncChatUnreadUI();
  const _isLocalDevChat = typeof window !== 'undefined' && (window.location?.hostname === '127.0.0.1' || window.location?.hostname === 'localhost');
  if (_isLocalDevChat) {
    window.__campusChat = {
      open: () => setChatOpen(true),
      close: () => setChatOpen(false),
      toggle: () => setChatOpen(!chatOpen),
      isOpen: () => chatOpen,
      getCount: () => chatMessages.length,
      getMessages: () => chatMessages.map((x) => ({ ...x })),
      setChannel: (ch) => selectChatChannel(ch),
      getChannel: () => chatChannel,
      getPresets: () => PRESET_PHRASE_GROUPS.map((g) => ({ id: g.id, label: g.label, phrases: g.phrases.slice() })),
      sendPreset: (phrase) => sendPresetPhrase(phrase),
      getCdState: () => ({ ms: { ...chatCdMs }, until: { ...chatCdUntil } }),
      setPhotoMode: (on) => setPhotoMode(on),
      isPhotoMode: () => photoModeActive,
    };
  }

  // ---- 3D 方块小人互动动作面板（与快捷短语共用同一外框，坐下 / 表演 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平，支持快捷键 B / 1-8 与联机实时同步） ----
  function setActionTrayOpen(nextOpen) {
    const want = !!nextOpen;
    actionTrayOpen = want;
    if (want) lastBottomTab = 'action';
    if (want && chatOpen) {
      chatOpen = false;
    }
    if (!want) cancelCallWaveCharge(true);
    syncBottomDockContainer();
    if (actionTrayOpen) renderActionTray();
  }

  let _actionTrayBuiltLang = '';
  let _patrolBtnRefs = null;
  let _callBtnRefs = null;
  let _handHoldBtnRef = null;
  let _lastCallWaveFireAt = 0;

  // ---- 自由双向牵手链（每人最多同时牵两只手 left/right；一人动另一人跟随；两人同时动则手分开） ----
  const handHold = {
    left: 0,
    right: 0,
    anchorId: 0,
    moverId: 0,
    chain: [],
    chainSnow: [],
    lastSentMoving: false,
    lastSentMovingAt: 0,
    lastIceReleaseAt: 0,
  };

  function isPartnerSnowOn(peerId) {
    if (!peerId) return false;
    const idx = handHold.chain.indexOf(peerId);
    if (idx >= 0 && idx < handHold.chainSnow.length) {
      return !!handHold.chainSnow[idx];
    }
    const o = others.get(peerId);
    return !!o?.patrol?.sn;
  }

  function isRemoteEntryOnIce(entry) {
    if (!entry) return false;
    if (entry.action === 'skate' || entry.patrol?.ice) return true;
    if (isOnFrozenIce && isOnFrozenIce(entry.wx, entry.wz, entry.gy ?? 0.08)) return true;
    return false;
  }

  function getSelfHandCount() {
    return (handHold.left > 0 ? 1 : 0) + (handHold.right > 0 ? 1 : 0);
  }

  function getSelfHandSides() {
    if (handHold.left > 0 && handHold.right > 0) return 'both';
    if (handHold.left > 0) return 'left';
    if (handHold.right > 0) return 'right';
    return '';
  }

  function getRemoteHandSides(o) {
    const hl = o?.patrol?.hl > 0;
    const hr = o?.patrol?.hr > 0;
    if (hl && hr) return 'both';
    if (hl) return 'left';
    if (hr) return 'right';
    return '';
  }

  function resetLocalHandHoldState() {
    handHold.left = 0;
    handHold.right = 0;
    handHold.anchorId = 0;
    handHold.moverId = 0;
    handHold.chain = [];
    handHold.chainSnow = [];
    handHold.lastSentMoving = false;
    handHold.lastSentMovingAt = 0;
    handHold.lastIceReleaseAt = 0;
    if (player) {
      player.handHoldSides = '';
      player.handHoldFollower = false;
    }
  }

  function applyHandHoldStatePacket(m) {
    const prevLeft = handHold.left;
    const prevRight = handHold.right;
    handHold.left = Math.max(0, Number(m.left) || 0);
    handHold.right = Math.max(0, Number(m.right) || 0);
    handHold.anchorId = Math.max(0, Number(m.anchorId) || 0);
    handHold.moverId = Math.max(0, Number(m.moverId) || 0);
    handHold.chain = Array.isArray(m.chain) ? m.chain.map((x) => Number(x) || 0).filter((x) => x > 0) : [];
    handHold.chainSnow = Array.isArray(m.chainSnow) ? m.chainSnow.map((x) => (x ? 1 : 0)) : [];
    for (const pid of [handHold.left, handHold.right]) {
      if (pid > 0 && pid !== prevLeft && pid !== prevRight) {
        const po = others.get(pid);
        if (po && Number(po.userId) > 0) recordPlayerInteraction(po.userId, po);
      }
    }
    const cnt = getSelfHandCount();
    if (cnt === 0) {
      handHold.lastSentMoving = false;
      player.handHoldSides = '';
      player.handHoldFollower = false;
      if (player.getAction && player.getAction() === 'hand_hold') player.clearAction();
      for (const o of others.values()) {
        if (o && o.patrol && (o.patrol.hl === myId || o.patrol.hr === myId)) {
          if (o.patrol.hl === myId) o.patrol.hl = 0;
          if (o.patrol.hr === myId) o.patrol.hr = 0;
          if (!o.patrol.hl && !o.patrol.hr) {
            o.patrol.ha = 0;
            o.patrol.hm = 0;
          }
        }
      }
    } else {
      const curSelfAct = player.getAction ? player.getAction() : '';
      if (curSelfAct === 'hand_hold' || curSelfAct === 'high_five') player.clearAction();
      player.handHoldSides = getSelfHandSides();
      player.handHoldFollower = handHold.moverId > 0 && handHold.moverId !== myId;
      // 立即把链上相邻玩家的左右手与锚点同步到本地镜像，首帧即精确并肩不需等下一次 150ms tick
      const ch = handHold.chain;
      for (let i = 0; i < ch.length; i++) {
        const cid = ch[i];
        if (cid === myId) continue;
        const o = others.get(cid);
        if (!o) continue;
        if (o.action === 'hand_hold' || o.action === 'high_five') {
          o.action = '';
          o.actionTime = 0;
        }
        o.patrol = o.patrol ? { ...o.patrol } : {};
        o.patrol.hl = i > 0 ? ch[i - 1] : 0;
        o.patrol.hr = i < ch.length - 1 ? ch[i + 1] : 0;
        o.patrol.ha = handHold.anchorId;
        o.patrol.hm = handHold.moverId;
      }
    }
    syncActionDockUI();
    syncPatrolStatusHud();
  }

  function resolveDuoActionTarget(kind, maxDist = 3.6, explicitTarget = null) {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const chosen = explicitTarget || getSelectedRemoteTarget();
    if (chosen) {
      if (!chosen.inited || !others.has(chosen.id)) {
        return { target: null, reason: kind === 'hand_hold' ? '需要靠近或选中另一位玩家才能牵手' : '需要靠近或选中另一位玩家才能触发双人动作' };
      }
      if (kind === 'hand_hold') {
        if (chosen.id === handHold.left || chosen.id === handHold.right) {
          return { target: chosen, alreadyLinked: true, reason: '' };
        }
        const myChainSet = new Set(handHold.chain);
        if (myChainSet.has(chosen.id)) {
          return { target: null, reason: '已在同一牵手队伍中' };
        }
        if (chosen.vehicleCtrl || chosen.isPassenger) {
          return { target: null, reason: '对方正在骑行中' };
        }
        if (chosen.patrol && (chosen.patrol.sm || chosen.patrol.dz || chosen.patrol.fl || chosen.patrol.cl || chosen.patrol.cb)) {
          return { target: null, reason: '对方当前无法牵手' };
        }
        const oHands = (chosen.patrol?.hl > 0 ? 1 : 0) + (chosen.patrol?.hr > 0 ? 1 : 0);
        if (oHands >= 2) {
          return { target: null, reason: '对方两只手都已经牵满啦' };
        }
        if (Math.abs((chosen.gy ?? 0.08) - py) > 2.6) {
          return { target: null, reason: '高度差太大，走近一点再牵手' };
        }
        const d = Math.hypot((chosen.wx || 0) - px, (chosen.wz || 0) - pz);
        if (d > maxDist) {
          return { target: null, reason: '目标距离太远，请靠近后再牵手' };
        }
        return { target: chosen, reason: '' };
      }
      if (chosen.vehicleCtrl?.isCar || chosen.isPassenger || (chosen.patrol && (chosen.patrol.sm || chosen.patrol.dz))) {
        return { target: null, reason: '对方当前无法触发该双人动作' };
      }
      if (Math.abs((chosen.gy ?? 0.08) - py) > 2.4) {
        return { target: null, reason: '目标距离太远，请靠近后再触发双人动作' };
      }
      const d = Math.hypot((chosen.wx || 0) - px, (chosen.wz || 0) - pz);
      if (d > maxDist) {
        return { target: null, reason: '目标距离太远，请靠近后再触发双人动作' };
      }
      return { target: chosen, reason: '' };
    }
    const autoTarget = kind === 'hand_hold'
      ? findEligibleHandHoldTarget(maxDist)
      : findNearestSocialTarget(maxDist);
    if (autoTarget) return { target: autoTarget, reason: '' };
    return {
      target: null,
      reason: kind === 'hand_hold' ? '需要靠近或选中另一位玩家才能牵手' : '需要靠近或选中另一位玩家才能触发双人动作',
    };
  }

  function hasAvailableDuoPartner(kind) {
    if (kind === 'hand_hold') {
      if (patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried())) return true;
      if (patrolCtrl?.isFlying()) {
        if (!ws || ws.readyState !== 1) return false;
        return Boolean(patrolCtrl.findCarryableTarget(online.getRemoteList(), player.position.x, player.position.y, player.position.z));
      }
      if (getSelfHandCount() > 0) return true;
      if (!ws || ws.readyState !== 1) return false;
      return Boolean(resolveDuoActionTarget('hand_hold', 6.5).target);
    }
    if (!ws || ws.readyState !== 1) return false;
    const maxD = (kind === 'polaroid_selfie' || kind === 'high_five' || kind === 'give_flower') ? 6.5 : 3.6;
    return Boolean(resolveDuoActionTarget(kind, maxD).target);
  }

  function findEligibleHandHoldTarget(maxDist = 3.6) {
    if (getSelfHandCount() >= 2) return null;
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const myChainSet = new Set(handHold.chain);
    let best = null;
    let bestD = Infinity;
    for (const o of others.values()) {
      if (!o || !o.inited) continue;
      if (o.id === handHold.left || o.id === handHold.right || myChainSet.has(o.id)) continue;
      if (o.vehicleCtrl || o.isPassenger) continue;
      if (o.patrol && (o.patrol.sm || o.patrol.dz || o.patrol.fl || o.patrol.cl || o.patrol.cb)) continue;
      const oHands = (o.patrol?.hl > 0 ? 1 : 0) + (o.patrol?.hr > 0 ? 1 : 0);
      if (oHands >= 2) continue;
      if (Math.abs((o.gy ?? 0.08) - py) > 2.6) continue;
      const d = Math.hypot((o.wx || 0) - px, (o.wz || 0) - pz);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  function requestHandHoldTarget(targetEntry) {
    if (!targetEntry || !targetEntry.id) return false;
    if (!ws || ws.readyState !== 1) {
      showBanner(tr('联机未连接，无法牵手同行'));
      return false;
    }
    if (patrolCtrl?.isFlying()) {
      return patrolCtrl.requestCarry(targetEntry.id, 'fly');
    }
    if (getSelfHandCount() >= 2) {
      showBanner(tr('一个人最多同时牵两只手，请先松手'));
      return false;
    }
    sendWS({ t: 'hh_req', id: targetEntry.id });
    return true;
  }

  function releaseHands(targetId = 0) {
    if (patrolCtrl && patrolCtrl.isCarryFlyLocked?.()) {
      showBanner(tr('飞行牵手中不可主动松手，可平稳降落或由对方主动脱离'));
      return;
    }
    if (patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried())) {
      patrolCtrl.stopCarry();
    }
    if (getSelfHandCount() > 0 && ws && ws.readyState === 1) {
      sendWS({ t: 'hh_release', ...(targetId > 0 ? { id: targetId } : {}) });
    }
    if (!targetId) resetLocalHandHoldState();
    syncActionDockUI();
    syncPatrolStatusHud();
  }

  player.onHandHoldMoveInput = (movingNow) => {
    if (getSelfHandCount() === 0) {
      handHold.lastSentMoving = false;
      player.handHoldFollower = false;
      return;
    }
    const nowMs = performance.now();
    if (movingNow) {
      // 一旦本机主动输入移动，立即解除跟随锁：若对方没动则由我带走，若对方也在动则服务端立刻分开双手！
      player.handHoldFollower = false;
      if (!handHold.lastSentMoving || nowMs - handHold.lastSentMovingAt >= 260) {
        handHold.lastSentMoving = true;
        handHold.lastSentMovingAt = nowMs;
        sendWS({ t: 'hh_mov', m: 1 });
      }
    } else if (handHold.lastSentMoving) {
      handHold.lastSentMoving = false;
      handHold.lastSentMovingAt = nowMs;
      sendWS({ t: 'hh_mov', m: 0 });
    }
  };

  // ---- 呼唤波纹（单击 10-20m 发光像素圆环 + 风铃/车铃清脆音效；长按 1 秒蓄力超大号波纹 + 远处屏幕边缘微光） ----
  const CALL_CHARGE_MS = 1000;
  const _callCharge = {
    active: false,
    chargingVisual: false,
    readyPinged: false,
    startedAt: 0,
    pointerId: null,
  };

  function canPerformSocialEmote() {
    if (!player || player.qteLocked) return false;
    if (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried())) {
      showBanner(tr('当前状态无法切换动作'));
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner(tr('使用载具时无法发出动作'));
      return false;
    }
    return true;
  }

  function findNearestSocialTarget(maxDist = 3.5) {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    let best = null;
    let bestD = Infinity;
    for (const o of others.values()) {
      if (!o || !o.inited) continue;
      if (o.vehicleCtrl?.isCar || o.isPassenger) continue;
      if (o.patrol && (o.patrol.sm || o.patrol.dz)) continue;
      if (Math.abs((o.gy ?? 0.08) - py) > 2.4) continue;
      const d = Math.hypot((o.wx || 0) - px, (o.wz || 0) - pz);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  function faceWorldPoint(tx, tz) {
    if (!player || !Number.isFinite(tx) || !Number.isFinite(tz)) return;
    const dx = tx - player.position.x;
    const dz = tz - player.position.z;
    if (dx * dx + dz * dz > 0.0025) {
      player.facingYaw = Math.atan2(dx, dz);
    }
  }

  // 实时跟踪场上扩散中的呼唤光圈：与 spawnCallWave 半径函数 1:1 同步，光圈波及每位其他玩家的瞬间触发回应动作与微光回响
  const activeCallWaves = [];

  function registerCallWaveImpact({ senderId = 0, wx = 0, wy = 0.08, wz = 0, charged = false } = {}) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    const isSuper = !!charged;
    activeCallWaves.push({
      senderId: Number(senderId) || 0,
      wx,
      wy: Number.isFinite(wy) ? wy : 0.08,
      wz,
      charged: isSuper,
      age: 0,
      dur: isSuper ? 2.40 : 1.45,
      maxR: isSuper ? 24.0 : 7.5,
      pow: isSuper ? 1.85 : 1.75,
      hitIds: new Set(),
    });
    if (activeCallWaves.length > 24) activeCallWaves.shift();
  }

  function triggerSelfCallWaveReaction(w) {
    if (!player) return;
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    emoteFx.spawnCallReactRipple({ x: px, y: py, z: pz, charged: w.charged });
    if (player.qteLocked) return;
    if (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried() || patrolCtrl.isFlying())) return;
    if (player.vehicle?.isCar || (player.isPassenger && player.isPassenger())) return;

    const curAct = player.getAction ? player.getAction() : '';
    const isIdleOnFoot = (
      !player.isMoving &&
      !(player.isRiding && player.isRiding()) &&
      !(player.isSeatedOnBench && player.isSeatedOnBench()) &&
      !player.handHoldFollower &&
      getSelfHandCount() === 0 &&
      (!curAct || curAct === 'call_react')
    );
    if (isIdleOnFoot && player.setAction) {
      faceWorldPoint(w.wx, w.wz);
      player.setAction('call_react', { toggle: false, seatMode: w.charged ? 'super' : '', silentNet: true });
      return;
    }
    if (!(player.isRiding && player.isRiding()) && typeof player.triggerCallReactOverlay === 'function') {
      player.triggerCallReactOverlay(w.charged, w.charged ? 1.05 : 0.92);
    }
  }

  function triggerRemoteCallWaveReaction(o, w) {
    if (!o || !o.inited || !o.mesh?.visible) return;
    if (o.vehicleCtrl?.isCar || o.isPassenger) return;
    if (o.patrol && (o.patrol.sm || o.patrol.dz || o.patrol.fl || o.patrol.cb)) return;
    const ry = Number.isFinite(o.gy) ? o.gy : 0.08;
    emoteFx.spawnCallReactRipple({ x: o.wx, y: ry, z: o.wz, charged: w.charged });
    if (o.vehicleCtrl) return;

    const movingNow = Math.hypot((o.targetX ?? o.wx) - o.wx, (o.targetZ ?? o.wz) - o.wz) > 0.08;
    const remHands = getRemoteHandSides(o);
    const isBench = isBenchSeatAction(o.action);
    if (!movingNow && !remHands && !isBench && !(o.patrol?.cl > 0) && (!o.action || o.action === 'call_react')) {
      const dx = w.wx - o.wx;
      const dz = w.wz - o.wz;
      if (dx * dx + dz * dz > 0.0025) {
        o.targetYaw = Math.atan2(dx, dz);
      }
      o.action = 'call_react';
      o.actionTime = 0;
      o.actionSeatMode = w.charged ? 'super' : '';
      return;
    }
    const ovDur = w.charged ? 1.05 : 0.92;
    o.callReactDur = ovDur;
    o.callReactTimer = ovDur;
    o.callReactCharged = !!w.charged;
  }

  function updateActiveCallWaves(dt) {
    if (!activeCallWaves.length) return;
    const selfSenderId = myId != null ? myId : -1;
    const step = Math.min(0.1, Math.max(0, dt || 0));
    for (let i = activeCallWaves.length - 1; i >= 0; i--) {
      const w = activeCallWaves[i];
      w.age += step;
      const p = Math.min(1, w.age / w.dur);
      const easeOut = 1 - Math.pow(1 - p, w.pow);
      const curR = 0.42 + easeOut * (w.maxR - 0.42);
      const maxVert = w.charged ? 8.0 : 4.0;

      // 1) 其他玩家呼唤的光圈波及自己
      if (w.senderId !== selfSenderId && !w.hitIds.has('self')) {
        const dSelf = Math.hypot(player.position.x - w.wx, player.position.z - w.wz);
        if (dSelf <= curR && dSelf <= w.maxR + 0.35 && Math.abs(player.position.y - w.wy) <= maxVert) {
          w.hitIds.add('self');
          triggerSelfCallWaveReaction(w);
        }
      }

      // 2) 任意玩家（含自己）呼唤的光圈波及其他在线玩家
      for (const o of others.values()) {
        if (!o || !o.inited || o.id === w.senderId || w.hitIds.has(o.id)) continue;
        const dRem = Math.hypot((o.wx || 0) - w.wx, (o.wz || 0) - w.wz);
        const oY = Number.isFinite(o.gy) ? o.gy : 0.08;
        if (dRem <= curR && dRem <= w.maxR + 0.35 && Math.abs(oY - w.wy) <= maxVert) {
          w.hitIds.add(o.id);
          triggerRemoteCallWaveReaction(o, w);
        }
      }

      if (w.age >= w.dur) {
        activeCallWaves.splice(i, 1);
      }
    }
  }

  function fireCallWave(charged = false) {
    if (!canPerformSocialEmote()) return '';
    if (patrolCtrl?.isFlying()) {
      showBanner(tr('飞行中不可中断，请缓慢降落至地面或屋顶'));
      return '';
    }
    const nowMs = performance.now();
    if (nowMs - _lastCallWaveFireAt < 550) return '';
    _lastCallWaveFireAt = nowMs;
    const isSuper = !!charged;
    if (player.setAction) {
      player.setAction('call_wave', { toggle: false, seatMode: isSuper ? 'super' : '' });
    }
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    emoteFx.spawnCallWave({ x: px, y: py, z: pz, charged: isSuper });
    registerCallWaveImpact({ senderId: myId != null ? myId : -1, wx: px, wy: py, wz: pz, charged: isSuper });
    playEmoteSfx(isSuper ? 'call_wave_super' : 'call_wave', { charged: isSuper });
    if (ws && ws.readyState === 1) {
      sendWS({
        t: 'call_wave',
        charge: isSuper ? 1 : 0,
        wx: +px.toFixed(2),
        wy: +py.toFixed(2),
        wz: +pz.toFixed(2),
      });
    }
    trackFeature('ui_action_emote');
    showBanner(tr(isSuper ? '超大呼唤！远处的同学也能看到微光' : '呼唤'), isSuper ? 2200 : 1500);
    syncActionDockUI();
    return 'call_wave';
  }

  function resetCallChargeBtnVisual() {
    if (!_callBtnRefs) return;
    const { btn, fill, sub } = _callBtnRefs;
    if (btn) {
      btn.classList.remove('is-charging', 'is-charge-ready');
      btn.style.removeProperty('--charge-p');
    }
    if (fill) fill.style.width = '0%';
    if (sub) sub.textContent = tr('长按1s');
  }

  function onWindowCallPointerUp(e) {
    if (!_callCharge.active) return;
    if (_callCharge.pointerId !== null && e && e.pointerId !== undefined && e.pointerId !== _callCharge.pointerId) return;
    finishCallWaveCharge();
  }

  function onWindowCallPointerCancel(e) {
    if (!_callCharge.active) return;
    if (_callCharge.pointerId !== null && e && e.pointerId !== undefined && e.pointerId !== _callCharge.pointerId) return;
    cancelCallWaveCharge(true);
  }

  function startCallWaveCharge(pointerId = null) {
    if (_callCharge.active) return;
    if (!canPerformSocialEmote()) return;
    if (patrolCtrl?.isFlying()) {
      showBanner(tr('飞行中不可中断，请缓慢降落至地面或屋顶'));
      return;
    }
    _callCharge.active = true;
    _callCharge.chargingVisual = false;
    _callCharge.readyPinged = false;
    _callCharge.startedAt = performance.now();
    _callCharge.pointerId = pointerId;
    if (_callBtnRefs?.btn) _callBtnRefs.btn.classList.add('is-charging');
    window.addEventListener('pointerup', onWindowCallPointerUp, true);
    window.addEventListener('pointercancel', onWindowCallPointerCancel, true);
    window.addEventListener('blur', onWindowCallPointerCancel);
  }

  function detachCallChargeListeners() {
    window.removeEventListener('pointerup', onWindowCallPointerUp, true);
    window.removeEventListener('pointercancel', onWindowCallPointerCancel, true);
    window.removeEventListener('blur', onWindowCallPointerCancel);
  }

  function cancelCallWaveCharge(clearPose = true) {
    if (!_callCharge.active && !_callCharge.chargingVisual) return;
    _callCharge.active = false;
    _callCharge.chargingVisual = false;
    _callCharge.readyPinged = false;
    _callCharge.pointerId = null;
    detachCallChargeListeners();
    setCallChargeAudio(false);
    emoteFx.setCallChargeVisual(false);
    resetCallChargeBtnVisual();
    if (clearPose && player && player.getAction && player.getAction() === 'call_charge') {
      player.clearAction();
    }
  }

  function finishCallWaveCharge() {
    if (!_callCharge.active) return;
    const elapsed = performance.now() - _callCharge.startedAt;
    const charged = elapsed >= CALL_CHARGE_MS;
    cancelCallWaveCharge(false);
    fireCallWave(charged);
  }

  function updateCallWaveCharge() {
    if (!_callCharge.active) return;
    if (!player || player.isMoving || (player.isRiding && player.isRiding()) || (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried()))) {
      cancelCallWaveCharge(true);
      return;
    }
    const elapsed = performance.now() - _callCharge.startedAt;
    const p = Math.min(1, elapsed / CALL_CHARGE_MS);
    if (elapsed >= 150 && !_callCharge.chargingVisual) {
      _callCharge.chargingVisual = true;
      setCallChargeAudio(true);
      if (player.setAction && player.getAction() !== 'call_charge') {
        player.setAction('call_charge', { toggle: false });
      }
    }
    if (_callCharge.chargingVisual) {
      emoteFx.setCallChargeVisual(true, {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        progress: p,
      });
    }
    if (_callBtnRefs) {
      const { btn, fill, sub } = _callBtnRefs;
      if (fill) fill.style.width = `${Math.round(p * 100)}%`;
      if (btn) btn.classList.toggle('is-charge-ready', p >= 1);
      if (sub) sub.textContent = p >= 1 ? tr('松手!') : tr('蓄力中…');
    }
    if (p >= 1 && !_callCharge.readyPinged) {
      _callCharge.readyPinged = true;
      playCallChargeReadyPing();
    }
  }

  function handleRemoteCallWave(m) {
    const wx = Number(m.wx);
    const wz = Number(m.wz);
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    const wy = Number.isFinite(Number(m.wy)) ? Number(m.wy) : (getGroundY ? getGroundY(wx, wz) : 0.08);
    const charged = !!m.charge;
    const dist = Math.hypot(wx - player.position.x, wz - player.position.z);
    const rem = others.get(Number(m.id));
    if (rem && rem.inited && !rem.vehicleCtrl) {
      rem.action = 'call_wave';
      rem.actionTime = 0;
      rem.actionSeatMode = charged ? 'super' : '';
    }
    emoteFx.spawnCallWave({ x: wx, y: wy, z: wz, charged });
    registerCallWaveImpact({ senderId: Number(m.id) || 0, wx, wy, wz, charged });
    playEmoteSfx(charged ? 'call_wave_super' : 'call_wave', {
      dist,
      maxDist: charged ? 125 : 32,
      charged,
    });
    if (charged) {
      const cam = typeof getCamera === 'function' ? getCamera() : null;
      emoteFx.triggerDirectionalCallGlow({ wx, wz, charged: true, camera: cam, playerPos: player.position });
    }
  }

  let lastRemoteActiveAnimMs = 0;

  function handleRemoteJumpAct(m) {
    const rem = others.get(Number(m.id));
    if (!rem || !rem.inited) return;
    if (rem.vehicleCtrl || rem.isPassenger || (rem.patrol && (rem.patrol.cb > 0 || rem.patrol.fl || rem.patrol.sm || rem.patrol.dz))) return;
    const now = performance.now();
    lastRemoteActiveAnimMs = now;
    const kind = Number(m.k) === 2 ? 2 : (Number(m.k) === 3 ? 3 : 1);
    const wx = Number(m.wx);
    const wz = Number(m.wz);
    if (Number.isFinite(wx) && Number.isFinite(wz) && Math.hypot(wx - rem.wx, wz - rem.wz) <= 6.5) {
      // 起跳点精准校正：立即向真实浮点坐标贴近，避免 1.5m 格网误差导致原地偏移
      rem.wx += (wx - rem.wx) * 0.55;
      rem.wz += (wz - rem.wz) * 0.55;
      rem.targetX = wx;
      rem.targetZ = wz;
    }
    const yaw = Number(m.yaw);
    if (Number.isFinite(yaw)) {
      rem.targetYaw = yaw;
      rem.jumpYaw = yaw;
    } else {
      rem.jumpYaw = rem.yaw;
    }
    const reqWy = Number(m.wy);
    // 7 公寓楼层锚定：二段跳高空触发时继续沿用起跳层基准地面，绝不因高度超过 2.1m 被误算到上一层
    const prevBaseHint = (rem.jumpSimActive && Number.isFinite(rem.jumpBaseSupportY))
      ? rem.jumpBaseSupportY
      : (rem.wx > 3600 ? (rem.gy ?? 0.16) : Math.max(rem.gy ?? 0.08, Number.isFinite(reqWy) ? reqWy : 0));
    const baseSup = (rem.jumpSimActive && rem.wx > 3600 && Number.isFinite(rem.jumpBaseSupportY))
      ? rem.jumpBaseSupportY
      : getRemoteSupportY(rem.wx, rem.wz, prevBaseHint);
    const curY = Number.isFinite(rem.jumpSimActive ? rem.jumpSimY : rem.gy)
      ? (rem.jumpSimActive ? rem.jumpSimY : rem.gy)
      : baseSup;
    let startY = curY;
    if (Number.isFinite(reqWy)) {
      const clampedWy = Math.max(baseSup, reqWy);
      // 二段跳或高度差 > 0.35m 时直接使用权威起跳高度，避免滞后 curY 把二段跳拉低导致空中提前触地截断前空翻
      if (kind === 2 || Math.abs(clampedWy - curY) > 0.35) {
        startY = clampedWy;
      } else {
        startY = curY * 0.2 + clampedWy * 0.8;
      }
    }
    const rawVy = Number(m.vy);
    const defVy = kind === 2 ? 6.4 : (kind === 3 ? 8.0 : 8.8);
    const vy = Number.isFinite(rawVy) ? Math.max(4, Math.min(15, rawVy)) : defVy;
    const rawVx = Number(m.vx);
    const rawVz = Number(m.vz);
    rem.jumpVx = Number.isFinite(rawVx) ? Math.max(-12, Math.min(12, rawVx)) : 0;
    rem.jumpVz = Number.isFinite(rawVz) ? Math.max(-12, Math.min(12, rawVz)) : 0;

    rem.jumpSimActive = true;
    rem.jumpSimEndedMs = 0;
    rem.jumpBaseSupportY = baseSup;
    rem.jumpSimY = Math.max(baseSup, startY);
    rem.jumpVy = vy;
    rem.jumpCount = kind === 2 ? 2 : 1;
    rem.jumpLeadSide = Number(m.lead) < 0 ? -1 : 1;
    rem.landSquash = 0;
    rem.lastJumpActMs = now;
    rem.airPeakElev = Math.max(rem.airPeakElev || 0, rem.jumpSimY);
    rem.airWasFalling = false;

    if (kind === 2) {
      rem.flipActive = true;
      rem.flipTime = 0;
      rem.flipDur = 0.46;
      rem.skateSpinTimer = 0;
      rem.doubleJumpFxTimer = 0.38;
      rem.lastFallbackFlipMs = now;
    } else if (kind === 3) {
      rem.flipActive = false;
      rem.flipTime = 0;
      rem.skateSpinTimer = 0.56;
      rem.skateSpinDur = 0.56;
    } else {
      rem.flipActive = false;
      rem.flipTime = 0;
      rem.skateSpinTimer = 0;
    }
    if (rem.action && rem.action !== 'smoke' && rem.action !== 'faint' && rem.action !== 'fly' && rem.action !== 'skate' && !isBenchSeatAction(rem.action) && !parseRemoteRideAction(rem.action)) {
      rem.action = '';
      rem.actionTime = 0;
      rem.actionSeatMode = '';
    }
  }

  function playSocialActVisuals(kind, { fx, fy, fz, yaw, tx, ty, tz, paired, dist = 0 }) {
    // 击掌/送一束花保持清爽普通角色动作；发射爱心播放立体像素爱心；许愿放飞暖光孔明灯并返回实时跟踪句柄
    if (kind === 'send_heart') {
      emoteFx.spawnHeartBurst({ fx, fy, fz, yaw, tx, ty, tz, paired });
    } else if (kind === 'wish') {
      const tracker = emoteFx.spawnWishLantern({ x: fx, y: fy, z: fz, yaw });
      playEmoteSfx('wish', { dist, maxDist: 28 });
      return tracker;
    }
    return null;
  }

  let _shutterFlashEl = null;
  function triggerScreenShutterFlash() {
    if (typeof document === 'undefined') return;
    if (!_shutterFlashEl) {
      _shutterFlashEl = document.createElement('div');
      _shutterFlashEl.className = 'xhs-shutter-flash';
      _shutterFlashEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(_shutterFlashEl);
    }
    _shutterFlashEl.classList.remove('is-firing');
    void _shutterFlashEl.offsetWidth;
    _shutterFlashEl.classList.add('is-firing');
  }

  // ---- 统一双人相向就位 + 精准相对站位交互引擎（击掌 / 牵手 / 送花 / 拍立得自拍） ----
  const DUO_MEET_SPECS = {
    high_five:       { mode: 'face',        gap: 0.78, maxRange: 6.5, holdMs: 1750, partnerMirror: true },
    give_flower:     { mode: 'face',        gap: 1.04, maxRange: 6.5, holdMs: 2600, partnerMirror: false },
    hand_hold:       { mode: 'side',        gap: 0.68, maxRange: 6.5, holdMs: 1400, partnerMirror: false },
    polaroid_selfie: { mode: 'camera_side', gap: 0.88, maxRange: 6.5, holdMs: 2550, partnerMirror: true },
  };

  let _duoApproach = null;
  function cancelDuoApproach(reason = '') {
    if (!_duoApproach) return;
    const wasWalking = _duoApproach.phase === 'walk';
    _duoApproach = null;
    if (wasWalking && player?.clearMoveGoal) player.clearMoveGoal();
    if (reason) showBanner(tr(reason), 2400);
    syncActionDockUI();
  }

  function computeDuoMeetPlan(kind, target) {
    const spec = DUO_MEET_SPECS[kind] || DUO_MEET_SPECS.high_five;
    const ax = player.position.x;
    const az = player.position.z;
    const bx = Number(target.wx) || ax;
    const bz = Number(target.wz) || az;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const dx = bx - ax;
    const dz = bz - az;
    const rawD = Math.hypot(dx, dz);
    const ux = rawD > 0.05 ? (dx / rawD) : Math.sin(player.facingYaw || 0);
    const uz = rawD > 0.05 ? (dz / rawD) : Math.cos(player.facingYaw || 0);
    const half = spec.gap * 0.5;

    if (spec.mode === 'face') {
      const yawA = Math.atan2(ux, uz);
      const yawB = Math.atan2(-ux, -uz);
      return {
        spec,
        destAx: +(mx - ux * half).toFixed(2),
        destAz: +(mz - uz * half).toFixed(2),
        destBx: +(mx + ux * half).toFixed(2),
        destBz: +(mz + uz * half).toFixed(2),
        yawA: +yawA.toFixed(3),
        yawB: +yawB.toFixed(3),
      };
    }

    if (spec.mode === 'side') {
      // 无交叉并肩算法：令 (cos(yaw), -sin(yaw)) === sideSign * (ux, uz)，两人直接直线走向中点两侧并肩，绝不互绕交叉
      const sideSign = handHold.right === 0 ? 1 : -1;
      const rx = ux * sideSign;
      const rz = uz * sideSign;
      const pairYaw = Math.atan2(-rz, rx);
      return {
        spec,
        destAx: +(mx - ux * half).toFixed(2),
        destAz: +(mz - uz * half).toFixed(2),
        destBx: +(mx + ux * half).toFixed(2),
        destBz: +(mz + uz * half).toFixed(2),
        yawA: +pairYaw.toFixed(3),
        yawB: +pairYaw.toFixed(3),
      };
    }

    // camera_side（拍立得自拍）：两人相向走到中点并肩面向相机（发起方在 -localX，同伴在 +localX，相机居中零穿模）
    const cam = typeof getCamera === 'function' ? getCamera() : null;
    let selfieYaw = player.facingYaw || 0;
    if (cam) {
      const cdx = cam.position.x - mx;
      const cdz = cam.position.z - mz;
      if (cdx * cdx + cdz * cdz > 0.04) {
        selfieYaw = Math.atan2(cdx, cdz);
      }
    }
    const rx = Math.cos(selfieYaw);
    const rz = -Math.sin(selfieYaw);
    return {
      spec,
      destAx: +(mx - rx * half).toFixed(2),
      destAz: +(mz - rz * half).toFixed(2),
      destBx: +(mx + rx * half).toFixed(2),
      destBz: +(mz + rz * half).toFixed(2),
      yawA: +selfieYaw.toFixed(3),
      yawB: +selfieYaw.toFixed(3),
    };
  }

  function startDuoApproach(kind, target) {
    if (!target || !target.id) return '';
    const spec = DUO_MEET_SPECS[kind];
    if (!spec) return '';
    const targetUid = Number(target.userId || 0);
    if (kind === 'polaroid_selfie' && !targetUid) {
      showBanner(tr('对方为游客，登录后就能一起拍立得合影啦'), 2600);
      return '';
    }
    if (_duoApproach) cancelDuoApproach('');
    const plan = computeDuoMeetPlan(kind, target);
    const nowMs = performance.now();
    // 通知服务端让双方与旁观者同步开启高精度相向走位
    if (ws && ws.readyState === 1) {
      sendWS({
        t: 'duo_meet',
        kind,
        to: target.id,
        ax: plan.destAx,
        az: plan.destAz,
        bx: plan.destBx,
        bz: plan.destBz,
        yawA: plan.yawA,
        yawB: plan.yawB,
      });
    }
    // 发起方本地同步驱动同伴平滑走向目标点（消除 1.5m 格子量化延迟）
    target.duoPosTarget = {
      x: plan.destBx,
      z: plan.destBz,
      yaw: plan.yawB,
      until: nowMs + 3400,
    };
    _duoApproach = {
      role: 'initiator',
      kind,
      spec,
      targetId: target.id,
      targetUid,
      phase: 'walk',
      destX: plan.destAx,
      destZ: plan.destAz,
      partnerDestX: plan.destBx,
      partnerDestZ: plan.destBz,
      yaw: plan.yawA,
      partnerYaw: plan.yawB,
      elapsed: 0,
      selfArrived: false,
      selfArrivedAt: 0,
      partnerReady: false,
      fallbackWalked: false,
      flashFired: false,
      modalOpened: false,
      meetPromise: null,
    };
    setActionTrayOpen(false);
    const dist = Math.hypot(plan.destAx - player.position.x, plan.destAz - player.position.z);
    if (dist > 0.16 && typeof player.setMoveGoal === 'function') {
      player.setMoveGoal(plan.destAx, plan.destAz, false);
    }
    syncActionDockUI();
    return kind;
  }

  function handleRemoteDuoMeet(m) {
    const kind = String(m.kind || '').trim().toLowerCase();
    if (!DUO_MEET_SPECS[kind]) return;
    const fromId = Number(m.from) || 0;
    const toId = Number(m.to) || 0;
    const fromIsMe = myId != null && fromId === myId;
    const toIsMe = myId != null && toId === myId;
    const ax = Number(m.ax), az = Number(m.az);
    const bx = Number(m.bx), bz = Number(m.bz);
    const yawA = Number(m.yawA) || 0;
    const yawB = Number(m.yawB) || 0;
    if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) return;
    const nowMs = performance.now();

    if (!fromIsMe) {
      const remFrom = others.get(fromId);
      if (remFrom && remFrom.inited) {
        remFrom.duoPosTarget = { x: ax, z: az, yaw: yawA, until: nowMs + 3400 };
      }
    }
    if (!toIsMe) {
      const remTo = others.get(toId);
      if (remTo && remTo.inited) {
        remTo.duoPosTarget = { x: bx, z: bz, yaw: yawB, until: nowMs + 3400 };
      }
    }
    if (toIsMe) {
      const busy = (
        !player || player.qteLocked || player.hasManualMoveInput ||
        (player.isRiding && player.isRiding()) ||
        (player.isSeatedOnBench && player.isSeatedOnBench()) ||
        (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried() || patrolCtrl.isFlying()))
      );
      if (busy) return;
      if (_duoApproach && _duoApproach.role === 'initiator') return;
      _duoApproach = {
        role: 'partner',
        kind,
        spec: DUO_MEET_SPECS[kind],
        targetId: fromId,
        targetUid: Number(m.fromUid) || 0,
        phase: 'walk',
        destX: bx,
        destZ: bz,
        partnerDestX: ax,
        partnerDestZ: az,
        yaw: yawB,
        partnerYaw: yawA,
        elapsed: 0,
        selfArrived: false,
      };
      const dist = Math.hypot(bx - player.position.x, bz - player.position.z);
      if (dist > 0.16 && typeof player.setMoveGoal === 'function') {
        player.setMoveGoal(bx, bz, false);
      }
    }
  }

  function handleRemoteDuoReady(m) {
    const st = _duoApproach;
    if (!st || st.role !== 'initiator' || st.phase !== 'walk') return;
    if (Number(m.from) !== st.targetId) return;
    st.partnerReady = true;
    const rx = Number(m.x), rz = Number(m.z);
    if (Number.isFinite(rx) && Number.isFinite(rz)) {
      st.partnerDestX = rx;
      st.partnerDestZ = rz;
      const target = others.get(st.targetId);
      if (target && target.inited) {
        target.duoPosTarget = { x: rx, z: rz, yaw: st.partnerYaw, until: performance.now() + 2600 };
      }
    }
  }

  function executeDuoInteraction(st, target) {
    const kind = st.kind;
    const spec = st.spec || DUO_MEET_SPECS[kind];
    if (typeof player.clearMoveGoal === 'function') player.clearMoveGoal();
    player.facingYaw = st.yaw;
    if (player.human) player.human.rotation.y = st.yaw;
    sendPos(false);

    const nowMs = performance.now();
    const tx = Number(target.wx) || st.partnerDestX;
    const ty = target.gy ?? player.position.y;
    const tz = Number(target.wz) || st.partnerDestZ;
    // 演出期间把同伴平滑锁定在高精浮点站位，杜绝 1.5m 格子回弹错位
    target.duoPosTarget = { x: tx, z: tz, yaw: st.partnerYaw, until: nowMs + (spec?.holdMs || 2200) };

    if (kind === 'hand_hold') {
      _duoApproach = null;
      requestHandHoldTarget(target);
      trackFeature('ui_action_emote');
      if (Number(target?.userId) > 0) recordPlayerInteraction(target.userId, target);
      syncActionDockUI();
      return;
    }

    player.setAction?.(kind, { toggle: false });
    trackFeature('ui_action_emote');
    if (Number(target?.userId) > 0) recordPlayerInteraction(target.userId, target);
    if (kind === 'high_five' || kind === 'give_flower') {
      playSocialActVisuals(kind, {
        fx: player.position.x, fy: player.position.y, fz: player.position.z, yaw: st.yaw,
        tx, ty, tz, paired: true, dist: 0,
      });
    }
    if (ws && ws.readyState === 1) {
      sendWS({
        t: 'social_act',
        kind,
        to: target.id,
        fx: +player.position.x.toFixed(2),
        fy: +player.position.y.toFixed(2),
        fz: +player.position.z.toFixed(2),
        tx: +tx.toFixed(2),
        ty: +ty.toFixed(2),
        tz: +tz.toFixed(2),
        yaw: +st.yaw.toFixed(3),
      });
    }

    if (kind === 'polaroid_selfie') {
      st.meetPromise = api('/api/friends/xhs-meet', { friendId: st.targetUid, nearby: true });
      st.phase = 'pose';
      st.elapsed = 0;
      syncActionDockUI();
      return;
    }

    const meta = getCharacterActionMeta(kind);
    if (meta) showBanner(tr(meta.label));
    _duoApproach = null;
    syncActionDockUI();
  }

  function updateDuoApproach(dt) {
    const st = _duoApproach;
    if (!st || !player) return;
    const step = Math.min(0.1, Math.max(0, Number(dt) || 0));
    st.elapsed += step;

    if (player.qteLocked || (player.isRiding && player.isRiding()) || (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried()))) {
      cancelDuoApproach('');
      return;
    }
    if (player.hasManualMoveInput) {
      cancelDuoApproach('');
      return;
    }

    // 同伴端：平滑走到相对落点 → 对齐朝向等待发起方触发动作（最多等 1.6s 自动退出）
    if (st.role === 'partner') {
      if (st.phase === 'walk') {
        const distToDest = Math.hypot(st.destX - player.position.x, st.destZ - player.position.z);
        const arrived = distToDest <= 0.34 || (!player.moveGoal && st.elapsed >= 0.14) || st.elapsed >= 2.2;
        if (!arrived) return;
        if (typeof player.clearMoveGoal === 'function') player.clearMoveGoal();
        if (distToDest <= 0.55) {
          const gyDest = typeof getGroundY === 'function' ? getGroundY(st.destX, st.destZ) : player.position.y;
          player.position.x = st.destX;
          player.position.z = st.destZ;
          if (Number.isFinite(gyDest)) player.position.y = gyDest;
          if (player.root) player.root.position.copy(player.position);
        }
        player.facingYaw = st.yaw;
        if (player.human) player.human.rotation.y = st.yaw;
        sendPos(false);
        if (ws && ws.readyState === 1) {
          sendWS({
            t: 'duo_ready',
            to: st.targetId,
            kind: st.kind,
            x: +player.position.x.toFixed(2),
            z: +player.position.z.toFixed(2),
          });
        }
        st.phase = 'ready';
        st.elapsed = 0;
        return;
      }
      if (st.phase === 'ready') {
        player.facingYaw = st.yaw;
        if (st.elapsed >= 1.6) {
          _duoApproach = null;
        }
      }
      return;
    }

    // 发起方端：平滑走向目标点，等同伴也到达相对点（或兜底走近同伴现位）后同步触发互动
    if (st.phase === 'walk') {
      const target = others.get(st.targetId);
      if (!target || !target.inited) {
        cancelDuoApproach('对方已离开，已取消互动');
        return;
      }
      const distToTarget = Math.hypot((target.wx || 0) - player.position.x, (target.wz || 0) - player.position.z);
      if (distToTarget > 8.8) {
        cancelDuoApproach('距离太远，已取消互动');
        return;
      }
      const distToDest = Math.hypot(st.destX - player.position.x, st.destZ - player.position.z);
      if (!st.selfArrived && (distToDest <= 0.34 || (!player.moveGoal && st.elapsed >= 0.14) || st.elapsed >= 2.2)) {
        st.selfArrived = true;
        st.selfArrivedAt = st.elapsed;
        if (typeof player.clearMoveGoal === 'function') player.clearMoveGoal();
        if (distToDest <= 0.55) {
          const gyDest = typeof getGroundY === 'function' ? getGroundY(st.destX, st.destZ) : player.position.y;
          player.position.x = st.destX;
          player.position.z = st.destZ;
          if (Number.isFinite(gyDest)) player.position.y = gyDest;
          if (player.root) player.root.position.copy(player.position);
        }
        player.facingYaw = st.yaw;
        if (player.human) player.human.rotation.y = st.yaw;
      }
      if (!st.selfArrived) return;

      const waitedAfterSelf = st.elapsed - st.selfArrivedAt;
      // 真实等待同伴发回 duo_ready 到达信号（不再被本地 duoPosTarget 提前误判）；若同伴受阻/切后台，最多等 1.5s 后触发兜底
      if (!st.partnerReady && waitedAfterSelf < 1.50 && st.elapsed < 2.8) {
        player.facingYaw = st.yaw;
        return;
      }
      const partnerDistToDest = Math.hypot((target.wx || 0) - st.partnerDestX, (target.wz || 0) - st.partnerDestZ);
      if (st.partnerReady && partnerDistToDest > 0.16 && waitedAfterSelf < 1.75) {
        player.facingYaw = st.yaw;
        return;
      }
      // 若同伴未能到达（例如对方被障碍阻挡），发起方自动兜底走近同伴当前真实位置的相对落点
      const curPairDist = Math.hypot((target.wx || 0) - player.position.x, (target.wz || 0) - player.position.z);
      const wantGap = st.spec?.gap || 0.86;
      if (!st.fallbackWalked && curPairDist > wantGap + 0.75) {
        st.fallbackWalked = true;
        st.selfArrived = false;
        const dx = (target.wx || 0) - player.position.x;
        const dz = (target.wz || 0) - player.position.z;
        const d = Math.hypot(dx, dz) || 1;
        if (st.spec?.mode === 'face') {
          st.destX = +((target.wx || 0) - (dx / d) * wantGap).toFixed(2);
          st.destZ = +((target.wz || 0) - (dz / d) * wantGap).toFixed(2);
          st.yaw = +Math.atan2(dx, dz).toFixed(3);
          st.partnerYaw = +Math.atan2(-dx, -dz).toFixed(3);
        } else {
          const sideSign = st.kind === 'hand_hold' && handHold.right !== 0 ? -1 : 1;
          st.destX = +((target.wx || 0) - Math.cos(st.yaw) * wantGap * sideSign).toFixed(2);
          st.destZ = +((target.wz || 0) + Math.sin(st.yaw) * wantGap * sideSign).toFixed(2);
        }
        st.partnerDestX = target.wx || st.partnerDestX;
        st.partnerDestZ = target.wz || st.partnerDestZ;
        if (typeof player.setMoveGoal === 'function') player.setMoveGoal(st.destX, st.destZ, false);
        return;
      }
      if (curPairDist > 2.6) {
        cancelDuoApproach('前方被阻挡，走近一点再发起互动吧');
        return;
      }
      executeDuoInteraction(st, target);
      return;
    }

    if (st.phase === 'pose' && st.kind === 'polaroid_selfie') {
      player.facingYaw = st.yaw;
      if (st.elapsed >= 0.90 && !st.flashFired) {
        st.flashFired = true;
        playEmoteSfx('polaroid_shutter', { dist: 0 });
        emoteFx.spawnPolaroidFlash({
          x: player.position.x,
          y: player.position.y,
          z: player.position.z,
          yaw: st.yaw,
        });
        triggerScreenShutterFlash();
      }
      if (st.elapsed >= 1.50 && !st.modalOpened) {
        st.modalOpened = true;
        const p = st.meetPromise;
        _duoApproach = null;
        syncActionDockUI();
        if (p) {
          p.then(async (r) => {
            const meet = r && r.meet ? r.meet : null;
            if (!meet) throw new Error('未能生成合照，请稍后重试');
            const rest = (friendsState.xhsMeets || []).filter((it) => Number(it.id) !== Number(meet.id));
            friendsState.xhsMeets = [meet, ...rest].slice(0, 30);
            if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
            await xhsMeetCtrl.openModal(meet);
          }).catch((e) => {
            showBanner(e?.message || '生成合照失败，请稍后重试');
          });
        }
      }
    }
  }

  function handleRemoteSocialAct(m) {
    const kind = String(m.kind || '').trim().toLowerCase();
    const fromIsMe = myId != null && Number(m.from) === myId;
    const toIsMe = myId != null && Number(m.to) === myId;
    const remFrom = fromIsMe ? null : others.get(Number(m.from));
    const remTo = toIsMe ? null : others.get(Number(m.to));
    const paired = Number(m.to) > 0;
    const spec = DUO_MEET_SPECS[kind] || null;

    const fx = fromIsMe ? player.position.x : (Number.isFinite(Number(m.fx)) ? Number(m.fx) : (remFrom?.inited ? remFrom.wx : 0));
    const fy = fromIsMe ? player.position.y : (remFrom?.inited ? (remFrom.gy ?? 0.08) : Number(m.fy) || 0.08);
    const fz = fromIsMe ? player.position.z : (Number.isFinite(Number(m.fz)) ? Number(m.fz) : (remFrom?.inited ? remFrom.wz : 0));
    const tx = toIsMe ? player.position.x : (Number.isFinite(Number(m.tx)) ? Number(m.tx) : (remTo?.inited ? remTo.wx : fx));
    const ty = toIsMe ? player.position.y : (remTo?.inited ? (remTo.gy ?? 0.08) : Number(m.ty) || fy);
    const tz = toIsMe ? player.position.z : (Number.isFinite(Number(m.tz)) ? Number(m.tz) : (remTo?.inited ? remTo.wz : fz));
    const yaw = paired
      ? Math.atan2(tx - fx, tz - fz)
      : (fromIsMe ? player.facingYaw : (Number.isFinite(Number(m.yaw)) ? Number(m.yaw) : (remFrom?.yaw || 0)));

    if (toIsMe && _duoApproach && _duoApproach.role === 'partner') {
      if (player?.clearMoveGoal) player.clearMoveGoal();
      _duoApproach = null;
    }

    const nowMs = performance.now();
    if (kind === 'polaroid_selfie') {
      const selfieYaw = Number.isFinite(Number(m.yaw)) ? Number(m.yaw) : yaw;
      if (!fromIsMe && remFrom && remFrom.inited) {
        remFrom.duoPosTarget = { x: fx, z: fz, yaw: selfieYaw, until: nowMs + 2550 };
        remFrom.targetYaw = selfieYaw;
        remFrom.action = 'polaroid_selfie';
        remFrom.actionSeatMode = '';
        remFrom.actionTime = 0;
        const fromId = remFrom.id;
        setTimeout(() => {
          const curFrom = others.get(fromId);
          const sx = curFrom?.inited ? curFrom.wx : fx;
          const sy = curFrom?.inited ? (curFrom.gy ?? fy) : fy;
          const sz = curFrom?.inited ? curFrom.wz : fz;
          const distNow = Math.hypot(sx - player.position.x, sz - player.position.z);
          emoteFx.spawnPolaroidFlash({ x: sx, y: sy, z: sz, yaw: selfieYaw });
          playEmoteSfx('polaroid_shutter', { dist: distNow, maxDist: 22 });
          if (toIsMe) triggerScreenShutterFlash();
        }, 900);
      }
      if (paired && toIsMe && !player.hasManualMoveInput && !(player.isRiding && player.isRiding()) && !(patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried()))) {
        player.facingYaw = selfieYaw;
        if (player.human) player.human.rotation.y = selfieYaw;
        player.setAction?.('polaroid_selfie', { toggle: false, seatMode: 'partner' });
      } else if (paired && remTo && remTo.inited) {
        remTo.duoPosTarget = { x: tx, z: tz, yaw: selfieYaw, until: nowMs + 2550 };
        remTo.targetYaw = selfieYaw;
        remTo.action = 'polaroid_selfie';
        remTo.actionSeatMode = 'partner';
        remTo.actionTime = 0;
      }
      return;
    }

    // 发送者已在本地播放过视觉特效，此处仅对其他玩家/接收者触发避免双倍叠加
    let remoteFxHandle = null;
    if (!fromIsMe) {
      const dist = Math.hypot((paired ? (fx + tx) * 0.5 : fx) - player.position.x, (paired ? (fz + tz) * 0.5 : fz) - player.position.z);
      remoteFxHandle = playSocialActVisuals(kind, { fx, fy, fz, yaw, tx, ty, tz, paired, dist });
    }

    if (!fromIsMe && remFrom && remFrom.inited && kind === 'wish') {
      remFrom.targetYaw = yaw;
      remFrom.action = 'wish';
      remFrom.actionSeatMode = 'world_fx';
      remFrom.actionTime = 0;
      remFrom.wishLanternTracker = remoteFxHandle;
    }

    // 双方与旁观者同步锁定高精相对站位、朝向彼此并播放成对双人动画（击掌同伴镜像举左手精准拍合）
    const yawFrom = paired ? Math.atan2(tx - fx, tz - fz) : yaw;
    const yawTo = paired ? Math.atan2(fx - tx, fz - tz) : yaw;
    const holdMs = spec?.holdMs || 2400;
    if (paired && !fromIsMe && remFrom && remFrom.inited && (kind === 'high_five' || kind === 'give_flower')) {
      remFrom.duoPosTarget = { x: fx, z: fz, yaw: yawFrom, until: nowMs + holdMs };
      remFrom.targetYaw = yawFrom;
      remFrom.action = kind;
      remFrom.actionSeatMode = '';
      remFrom.actionTime = 0;
    }
    if (paired && toIsMe && !player.hasManualMoveInput && !(player.isRiding && player.isRiding()) && !(patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried()))) {
      player.facingYaw = yawTo;
      if (player.human) player.human.rotation.y = yawTo;
      if (kind === 'high_five') {
        player.setAction?.('high_five', { toggle: false, seatMode: 'partner' });
      }
      const fromRemark = Number(m.fromUid) > 0 ? getFriendRemark(Number(m.fromUid)) : '';
      const who = fromRemark || tr('同学');
      const tipMap = {
        high_five: `与 ${who} 击掌！`,
        give_flower: `${who} 送了你一束花！`,
        send_heart: `${who} 向你发射了心动爱心！`,
      };
      if (tipMap[kind]) showBanner(tr(tipMap[kind]), 2400);
      if (Number(m.fromUid) > 0) recordPlayerInteraction(Number(m.fromUid), remFrom || null);
    } else if (paired && remTo && remTo.inited) {
      if (kind === 'high_five' || kind === 'give_flower') {
        remTo.duoPosTarget = { x: tx, z: tz, yaw: yawTo, until: nowMs + holdMs };
      }
      remTo.targetYaw = yawTo;
      if (kind === 'high_five') {
        remTo.action = 'high_five';
        remTo.actionSeatMode = 'partner';
        remTo.actionTime = 0;
      }
    }
  }

  function syncActionDockUI() {
    const rawCurAct = player.getAction ? player.getAction() : '';
    const curAct = rawCurAct === 'call_react' ? '' : rawCurAct;
    const meta = getCharacterActionMeta(curAct);
    const flyHold = !!(patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried()));
    const hhCount = getSelfHandCount();
    const isHoldingHands = flyHold || hhCount > 0;
    if (actionDockEl) actionDockEl.classList.toggle('has-active', Boolean(meta) || isHoldingHands);
    if (btnActionDockEl) {
      const lblEl = btnActionDockEl.querySelector('.action-handle-lbl');
      if (lblEl) {
        const zh = isHoldingHands ? (hhCount > 0 ? `牵手 ${hhCount}/2` : '牵手中') : (meta ? meta.label : '动作');
        lblEl.dataset.i18nZh = zh;
        lblEl.textContent = tr(zh);
      }
    }
    if (actionTrayOpen && actionTrayEl) {
      if (actionTrayEl.childElementCount === 0 || _actionTrayBuiltLang !== getLang()) {
        renderActionTray();
      } else {
        // 就地刷新高亮态，绝不销毁正在长按蓄力的呼唤波纹按钮 DOM
        actionTrayEl.querySelectorAll('.action-btn[data-action]').forEach((btn) => {
          const aid = btn.dataset.action;
          if (!aid || aid.startsWith('patrol_')) return;
          if (aid === 'hand_hold') {
            btn.classList.toggle('active', isHoldingHands);
            btn.classList.toggle('is-no-target', !hasAvailableDuoPartner('hand_hold'));
            const lbl = btn.querySelector('.action-btn-lbl');
            const sub = btn.querySelector('.action-btn-sub');
            const flyCarryLocked = !!(patrolCtrl && patrolCtrl.isCarryFlyLocked?.());
            const flyCarryPartner = !!(patrolCtrl && patrolCtrl.isCarried() && patrolCtrl.state?.carryMode === 'fly');
            if (lbl) {
              lbl.textContent = flyCarryLocked
                ? tr('带飞中')
                : (flyCarryPartner
                  ? tr('脱离')
                  : (flyHold
                    ? tr('松手')
                    : (hhCount >= 2 ? tr('松手') : tr('牵手'))));
            }
            if (sub) {
              sub.textContent = flyCarryLocked
                ? tr('飞行中')
                : (flyHold
                  ? tr('同行中')
                  : (hhCount >= 2 ? '2/2' : (hhCount === 1 ? '1/2' : '')));
            }
          } else {
            btn.classList.toggle('active', curAct === aid || (aid === 'call_wave' && curAct === 'call_charge') || Boolean(_duoApproach && _duoApproach.kind === aid));
            if (aid === 'high_five' || aid === 'polaroid_selfie') {
              btn.classList.toggle('is-no-target', !hasAvailableDuoPartner(aid) && !(_duoApproach && _duoApproach.kind === aid));
            }
          }
        });
        syncPatrolActionButtons();
      }
    }
  }

  function formatCompactActionTime(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    if (s <= 60) return `${s}s`;
    if (s % 60 === 0) return `${s / 60}min`;
    return `${Math.floor(s / 60)}m${s % 60}s`;
  }

  function syncPatrolActionButtons() {
    if (!_patrolBtnRefs) return;
    const {
      flyBtn, flySub, smokeBtn, smokeSub, poundBtn, poundSub,
    } = _patrolBtnRefs;
    if (patrolCtrl) {
      const st = patrolCtrl.state;
      const curAct = player.getAction ? player.getAction() : '';
      if (flyBtn && flySub) {
        const flying = patrolCtrl.isFlying();
        flyBtn.classList.toggle('active', flying);
        flyBtn.classList.remove('has-time', 'is-empty');
        flySub.textContent = '';
        flyBtn.title = tr('起飞（随时自由起飞、无时长限制、有高度上限；空中不可中断，缓慢降落至地面或屋顶自动结束）');
      }
      if (smokeBtn && smokeSub) {
        const smoking = st.smokingRemSec > 0;
        const noSmoke = st.noSmokeRemSec > 0;
        const onCd = st.smokeCdRemSec > 0;
        smokeBtn.classList.toggle('active', smoking);
        smokeBtn.classList.toggle('is-cooling', !smoking && (noSmoke || onCd));
        if (smoking) smokeSub.textContent = `${Math.ceil(st.smokingRemSec)}s`;
        else if (noSmoke) smokeSub.textContent = `禁${formatCompactActionTime(st.noSmokeRemSec)}`;
        else if (onCd) smokeSub.textContent = formatCompactActionTime(st.smokeCdRemSec);
        else smokeSub.textContent = '';
        smokeBtn.title = tr('吸烟（CD 10分钟，读条15秒不可打断，完成后附带1分钟烟味，周围10米同学会捂鼻；被抓将贴红牌举无烟校园牌3分钟且只能走路）');
      }
      if (poundBtn && poundSub) {
        const pounding = curAct === 'pound';
        poundBtn.classList.toggle('active', pounding);
        poundBtn.classList.remove('has-time', 'is-empty');
        poundSub.textContent = '';
        poundBtn.title = tr('捶地：跪地不断捶打地面痛苦后悔');
      }
    }
  }

  function renderActionTray() {
    if (!actionTrayEl) return;
    _actionTrayBuiltLang = getLang();
    const curAct = player.getAction ? player.getAction() : '';
    const flyHold = !!(patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried()));
    const hhCount = getSelfHandCount();
    const holdingAny = flyHold || hhCount > 0;
    const actMap = new Map(CHARACTER_ACTIONS.map((a) => [a.id, a]));
    actionTrayEl.textContent = '';
    _callBtnRefs = null;
    _handHoldBtnRef = null;

    // 全部 22 个动作按钮统一等宽等高 1 格（4 列网格，末尾空 2 格），与快捷短语框完全同尺寸零跳动
    // 1) 呼唤波纹置顶第 1 格（单击波纹 / 长按 1s 蓄力超大波纹）
    {
      const callBtn = el('button', `action-btn action-btn-call${curAct === 'call_wave' || curAct === 'call_charge' ? ' active' : ''}`);
      callBtn.type = 'button';
      callBtn.dataset.action = 'call_wave';
      callBtn.title = tr('单击原地轻跳发出呼唤，长按蓄力 1 秒松手发出大范围呼唤让远处同学感应微光');
      const fill = el('span', 'action-call-fill');
      const lbl = el('span', 'action-btn-lbl', tr('呼唤'));
      const sub = el('span', 'action-btn-sub', tr('长按1s'));
      callBtn.append(fill, lbl, sub);
      callBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        startCallWaveCharge(e.pointerId ?? null);
      });
      callBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!_callCharge.active && performance.now() - _lastCallWaveFireAt > 300) {
          fireCallWave(false);
        }
      });
      callBtn.addEventListener('contextmenu', (e) => e.preventDefault());
      actionTrayEl.appendChild(callBtn);
      _callBtnRefs = { btn: callBtn, fill, sub };
    }

    // 2) 常规动作 + 可互动社交动作（击掌与牵手/更多交流共用暖粉互动色框并连续排列）
    const interactiveIds = new Set(['high_five']);
    const orderedIds = [
      'sit', 'perform', 'dance', 'wave',
      'clap', 'cheer', 'bow', 'sleep',
      'laugh', 'shrug', 'sparkler', 'send_heart',
      'wish', 'give_flower', 'high_five',
    ];
    for (let i = 0; i < orderedIds.length; i++) {
      const act = actMap.get(orderedIds[i]);
      if (!act) continue;
      const isInteractive = interactiveIds.has(act.id);
      const noDuoTarget = isInteractive && !hasAvailableDuoPartner(act.id);
      const b = el('button', `action-btn${isInteractive ? ' action-btn-interactive' : ''}${noDuoTarget ? ' is-no-target' : ''}${curAct === act.id ? ' active' : ''}`);
      b.type = 'button';
      b.dataset.action = act.id;
      b.title = act.id === 'sparkler'
        ? tr('放烟花（烟花棒）')
        : (act.id === 'wish'
          ? tr('许愿（放飞一个许愿灯）')
          : (isInteractive ? tr(`${act.label}（双人动作，需靠近或选中另一位玩家）`) : tr(act.label)));
      b.append(el('span', 'action-btn-lbl', tr(act.label)));
      b.onclick = (e) => {
        e.stopPropagation();
        triggerCharacterAction(act.id, { toggle: true });
      };
      actionTrayEl.appendChild(b);
    }

    // 3) 牵手（标准 1 格：与击掌同属双人暖粉框；必须有另一位真实玩家才可触发，最多牵两只手）
    {
      const noHoldTarget = !hasAvailableDuoPartner('hand_hold');
      const holdBtn = el('button', `action-btn action-btn-interactive action-btn-hold${noHoldTarget ? ' is-no-target' : ''}${holdingAny ? ' active' : ''}`);
      holdBtn.type = 'button';
      holdBtn.dataset.action = 'hand_hold';
      holdBtn.title = tr('靠近或选中另一位玩家牵手（最多同时牵两只手）；一人移动另一人跟随，两人同时移动则自动松手');
      const flyCarryLocked = !!(patrolCtrl && patrolCtrl.isCarryFlyLocked?.());
      const flyCarryPartner = !!(patrolCtrl && patrolCtrl.isCarried() && patrolCtrl.state?.carryMode === 'fly');
      const holdLbl = el('span', 'action-btn-lbl', flyCarryLocked
        ? tr('带飞中')
        : (flyCarryPartner
          ? tr('脱离')
          : (flyHold
            ? tr('松手')
            : (hhCount >= 2 ? tr('松手') : tr('牵手')))));
      const holdSub = el('span', 'action-btn-sub', flyCarryLocked
        ? tr('飞行中')
        : (flyHold
          ? tr('同行中')
          : (hhCount >= 2 ? '2/2' : (hhCount === 1 ? '1/2' : ''))));
      holdBtn.append(holdLbl, holdSub);
      holdBtn.onclick = (e) => {
        e.stopPropagation();
        triggerCharacterAction('hand_hold', { toggle: true });
      };
      actionTrayEl.appendChild(holdBtn);
      _handHoldBtnRef = holdBtn;
    }

    // 4) 更多交流（拍立得并肩自拍：走到并肩拿出拍立得「啪」一下得到小红书双人合影与暗号）
    {
      const noPolaroidTarget = !hasAvailableDuoPartner('polaroid_selfie') && !(_duoApproach && _duoApproach.kind === 'polaroid_selfie');
      const xhsActBtn = el('button', `action-btn action-btn-interactive action-btn-xhs${noPolaroidTarget ? ' is-no-target' : ''}${curAct === 'polaroid_selfie' || (_duoApproach && _duoApproach.kind === 'polaroid_selfie') ? ' active' : ''}`);
      xhsActBtn.type = 'button';
      xhsActBtn.dataset.action = 'polaroid_selfie';
      xhsActBtn.title = tr('走到同学身旁并肩拿出拍立得自拍，啪一下生成合影与暗号');
      xhsActBtn.append(el('span', 'action-btn-lbl', tr('更多交流')));
      xhsActBtn.onclick = (e) => {
        e.stopPropagation();
        triggerCharacterAction('polaroid_selfie', { toggle: false });
      };
      actionTrayEl.appendChild(xhsActBtn);
    }

    // 玩法说明居中悬浮窗（起飞 / 吸烟 / 堆雪人 / 打雪仗各自独立精简，雪景说明纯文字无图标）
    const openPatrolRuleModal = (topic = 'fly') => {
      let ov = document.getElementById('patrol-rule-modal');
      if (!ov) {
        ov = el('div', 'patrol-rule-overlay');
        ov.id = 'patrol-rule-modal';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.innerHTML = `
          <div class="patrol-rule-card">
            <div class="patrol-rule-head">
              <span class="patrol-rule-modal-title"></span>
              <button type="button" class="patrol-rule-close" aria-label="关闭">×</button>
            </div>
            <div class="patrol-rule-body">
              <div class="patrol-rule-pane" data-pane="fly">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 自由起飞与降落</div>
                  <div class="patrol-rule-txt">所有人随时可点击「起飞」升空，不限次数与时长（设有最高飞行高度限制）；空中飞行不可中断，须缓慢降落至地面或屋顶自动结束。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 飞行与屋顶安全</div>
                  <div class="patrol-rule-txt" id="patrol-rule-fly-ctrl">电脑按住 Space 升起、C / Ctrl 缓慢下降，手机按住「升起 / 下降」，触底自动落地；可停留在屋顶，离开高处屋顶边缘时将自动进入飞行缓慢下降；飞行中靠近同学可牵手带飞 1 人。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">3. 金名与「校园卫士」</div>
                  <div class="patrol-rule-txt">靠近室外吸烟者可点「抓捕」亮红牌并累计点数；满 5 点解锁金名，满 50 点获「校园卫士」，骑电车变为执勤摩托（全场畅行、下车停留 1 分钟仅本人可骑回）。每次违纪扣除 5 点。</div>
                </div>
              </div>
              <div class="patrol-rule-pane" data-pane="smoke">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 室外吸烟与烟味</div>
                  <div class="patrol-rule-txt">仅限室外，冷却 10 分钟，持续 15 秒不可打断；吸完后会附带 1 分钟「烟味」状态，周围 10 米内的同学和行人都会自动捂着鼻子。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 被抓红牌处罚</div>
                  <div class="patrol-rule-txt">吸烟属违纪，发起扣除 5 点；15 秒内被任意玩家亮红牌抓捕，将中断并脸贴红牌、举「无烟校园」牌 3 分钟（仅限走路）。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">3. 全员自由动作</div>
                  <div class="patrol-rule-txt" id="patrol-rule-bounce-ctrl">「起飞」、「捶地」与空中二段跳均已全面开放，无需积攒次数或时长即可随时使用。</div>
                </div>
              </div>
            </div>
          </div>
        `;
        ov.addEventListener('pointerdown', (e) => e.stopPropagation());
        ov.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
        ov.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.target === ov) closeModal();
        });
        const closeModal = () => { ov.classList.remove('open'); };
        ov.querySelector('.patrol-rule-close')?.addEventListener('click', (e) => {
          e.stopPropagation();
          closeModal();
        });
        const selectPane = (tab) => {
          const titleMap = {
            fly: '起飞与执法',
            smoke: '无烟校园说明',
          };
          const useTab = Object.prototype.hasOwnProperty.call(titleMap, tab) ? tab : 'fly';
          const tEl = ov.querySelector('.patrol-rule-modal-title');
          const rawTitle = titleMap[useTab];
          if (tEl) {
            tEl.dataset.i18nZh = rawTitle;
            tEl.textContent = tr(rawTitle);
          }
          const touchUI = isMobileTouchUI();
          const flyCtrlEl = ov.querySelector('#patrol-rule-fly-ctrl');
          if (flyCtrlEl) {
            const rawFlyCtrl = touchUI
              ? '按住右侧「升起 / 下降」控制高度，触底自动落地；可停留在屋顶，离开高处屋顶边缘时将自动进入飞行缓慢下降；飞行中靠近同学可牵手带飞 1 人。'
              : '电脑按住 Space 升起、C / Ctrl 缓慢下降，手机按住「升起 / 下降」，触底自动落地；可停留在屋顶，离开高处屋顶边缘时将自动进入飞行缓慢下降；飞行中靠近同学可牵手带飞 1 人。';
            flyCtrlEl.dataset.i18nZh = rawFlyCtrl;
            flyCtrlEl.textContent = tr(rawFlyCtrl);
          }
          const bounceCtrlEl = ov.querySelector('#patrol-rule-bounce-ctrl');
          if (bounceCtrlEl) {
            const rawBounceCtrl = touchUI
              ? '「起飞」、「捶地」与空中二段跳（点按「跳跃」空中再点）均已全面开放，无需积攒次数或时长即可随时使用。'
              : '「起飞」、「捶地」与空中二段跳（按空格键空中再按）均已全面开放，无需积攒次数或时长即可随时使用。';
            bounceCtrlEl.dataset.i18nZh = rawBounceCtrl;
            bounceCtrlEl.textContent = tr(rawBounceCtrl);
          }
          ov.querySelectorAll('.patrol-rule-pane').forEach((pn) => pn.classList.toggle('active', pn.dataset.pane === useTab));
          if (window.__CAMPUS_I18N__?.translateNodeTree) {
            window.__CAMPUS_I18N__.translateNodeTree(ov);
          }
        };
        ov._selectTab = selectPane;
        window.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && ov.classList.contains('open')) closeModal();
        });
        document.body.appendChild(ov);
      }
      ov._selectTab?.(topic);
      ov.classList.add('open');
    };

    // 第 3 行（4 格严齐 4×3，窗口尺寸不变）：🪽 起飞 / 🚬 吸烟 / 🦘 弹跳 / 👊 捶地
    const mkPatrolBtn = (id, lblText, extraCls, onClick, infoTopic = '') => {
      const b = el('button', `action-btn action-btn-patrol ${extraCls}`);
      b.type = 'button';
      b.dataset.action = id;
      const lbl = el('span', 'action-btn-lbl', lblText);
      const sub = el('span', 'action-btn-timer', '');
      b.append(lbl, sub);
      if (infoTopic) {
        const info = el('span', 'patrol-info-dot', '!');
        info.title = '玩法说明';
        info.setAttribute('role', 'button');
        info.setAttribute('aria-label', `${lblText}玩法说明`);
        info.addEventListener('pointerdown', (e) => e.stopPropagation());
        info.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearTimeout(info._guideFlashTimer);
          info.classList.remove('is-guide-flash');
          openPatrolRuleModal(infoTopic);
        });
        b.appendChild(info);
      }
      b.onclick = (e) => {
        e.stopPropagation();
        onClick();
      };
      actionTrayEl.appendChild(b);
      return { btn: b, sub };
    };

    const fly = mkPatrolBtn('patrol_fly', '起飞', 'patrol-fly', () => {
      patrolCtrl?.toggleFly(player.isRiding && player.isRiding());
      syncPatrolActionButtons();
    }, 'fly');
    const smoke = mkPatrolBtn('patrol_smoke', '吸烟', 'patrol-smoke', () => {
      patrolCtrl?.requestSmoke(player.isRiding && player.isRiding(), player.position.x >= 1100);
      syncPatrolActionButtons();
    }, 'smoke');
    const pound = mkPatrolBtn('patrol_pound', '捶地', 'patrol-pound', () => {
      const already = (player.getAction ? player.getAction() : '') === 'pound';
      patrolCtrl?.requestPound(player.isRiding && player.isRiding(), already);
      syncPatrolActionButtons();
    });

    actionTrayEl.classList.remove('has-snow-row');
    _patrolBtnRefs = {
      flyBtn: fly.btn, flySub: fly.sub,
      smokeBtn: smoke.btn, smokeSub: smoke.sub,
      poundBtn: pound.btn, poundSub: pound.sub,
    };
    syncPatrolActionButtons();
  }

  function triggerCharacterAction(actionId, opts = { toggle: true }) {
    if (!player || player.qteLocked) return '';
    if (player.isWishLocked && player.isWishLocked()) {
      showBanner(tr('许愿放灯中，请目送灯升空'));
      return '';
    }
    if (actionId === 'hand_hold' && patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried())) {
      if (patrolCtrl.isCarryFlyLocked?.()) {
        showBanner(tr('飞行牵手中不可主动松手，可平稳降落或由对方主动脱离'));
        return '';
      }
      patrolCtrl.stopCarry();
      syncActionDockUI();
      return '';
    }
    if (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried())) {
      showBanner(tr('当前状态无法切换动作'));
      return '';
    }
    if (player.isRiding && player.isRiding()) {
      showBanner(tr('使用载具时无法发出动作'));
      return '';
    }
    if (actionId === 'smoke') {
      patrolCtrl?.requestSmoke(false);
      return 'smoke';
    }
    if (actionId === 'fly') {
      patrolCtrl?.toggleFly(false);
      return patrolCtrl?.isFlying() ? 'fly' : '';
    }
    if (patrolCtrl?.isFlying() && actionId !== 'hand_hold') {
      showBanner(tr('飞行中不可中断，请缓慢降落至地面或屋顶'));
      return '';
    }
    if (actionId === 'pound') {
      const already = (player.getAction ? player.getAction() : '') === 'pound';
      patrolCtrl?.requestPound(false, already);
      return already ? '' : 'pound';
    }
    if (actionId === 'call_wave') {
      return fireCallWave(!!opts?.charged);
    }
    if (actionId === 'hand_hold') {
      const explicitTarget = opts?.targetEntry || null;
      // 飞行携带中：领飞方不可主动松手，仅被牵方或地面模式可松手
      if (patrolCtrl && (patrolCtrl.isCarrying() || patrolCtrl.isCarried())) {
        if (patrolCtrl.isCarryFlyLocked?.()) {
          showBanner(tr('飞行牵手中不可主动松手，可平稳降落或由对方主动脱离'));
          return '';
        }
        patrolCtrl.stopCarry();
        syncActionDockUI();
        return '';
      }
      // 飞行中靠近或选中另一位玩家牵手带飞
      if (patrolCtrl?.isFlying()) {
        const selFly = explicitTarget || getSelectedRemoteTarget();
        const flyTgt = selFly || patrolCtrl.findCarryableTarget(online.getRemoteList(), player.position.x, player.position.y, player.position.z);
        if (flyTgt && ws && ws.readyState === 1) {
          patrolCtrl.requestCarry(flyTgt.id, 'fly');
          trackFeature('ui_action_emote');
          return 'hand_hold';
        }
        showBanner(tr('靠近同学即可牵手带飞'));
        return '';
      }
      const hhCnt = getSelfHandCount();
      // 若当前选中的对象正是已牵手的同伴，再次点「牵手」即松开与 TA 的手
      const selEntry = explicitTarget || getSelectedRemoteTarget();
      if (selEntry && (handHold.left === selEntry.id || handHold.right === selEntry.id)) {
        releaseHands(selEntry.id);
        return '';
      }
      // 已牵满 2 只手：点击即松开
      if (hhCnt >= 2 && !explicitTarget) {
        releaseHands(0);
        return '';
      }
      if (!ws || ws.readyState !== 1) {
        if (hhCnt > 0) { releaseHands(0); return ''; }
        showBanner(tr('联机未连接，无法牵手同行'));
        syncActionDockUI();
        return '';
      }
      const resolved = resolveDuoActionTarget('hand_hold', 6.5, explicitTarget);
      if (resolved.target) {
        return startDuoApproach('hand_hold', resolved.target);
      }
      // 已牵 1 只手且未选中其他目标：点击即松开当前这只手
      if (hhCnt === 1 && !selEntry) {
        releaseHands(0);
        return '';
      }
      // 严格禁止单人原地触发牵手动作：没有第二位真实玩家时直接提示并拦截
      showBanner(tr(resolved.reason || '需要靠近或选中另一位玩家才能牵手'));
      syncActionDockUI();
      return '';
    }

    // 更多交流（拍立得并肩自拍：双方相向走到并肩 → 举拍立得 → 啪一下闪光吐片 → 弹出小红书合影卡片并通知对方）
    if (actionId === 'polaroid_selfie') {
      if (_duoApproach && _duoApproach.kind === 'polaroid_selfie') return 'polaroid_selfie';
      if (isGuestMode() || !hasServerSession) {
        showBanner(tr('请先登录后使用更多交流'));
        return '';
      }
      if (!ws || ws.readyState !== 1) {
        showBanner(tr('联机未连接，无法发起更多交流'));
        syncActionDockUI();
        return '';
      }
      const resolved = resolveDuoActionTarget('polaroid_selfie', 6.5, opts?.targetEntry || null);
      if (!resolved.target) {
        showBanner(tr(resolved.reason || '请靠近或选中身旁一位同学，再发起更多交流'));
        syncActionDockUI();
        return '';
      }
      return startDuoApproach('polaroid_selfie', resolved.target);
    }

    // 击掌：严格双人互动动作，双方相向走到精准面对面相对位置后同步演出
    const duoSocialActs = new Set(['high_five']);
    if (duoSocialActs.has(actionId)) {
      if (!ws || ws.readyState !== 1) {
        showBanner(tr('联机未连接，无法触发双人动作'));
        syncActionDockUI();
        return '';
      }
      const resolved = resolveDuoActionTarget(actionId, 6.5, opts?.targetEntry || null);
      if (!resolved.target) {
        showBanner(tr(resolved.reason || '需要靠近或选中另一位玩家才能触发双人动作'));
        syncActionDockUI();
        return '';
      }
      return startDuoApproach(actionId, resolved.target);
    }

    // 许愿：单人自由施放，双手捧灯举起放飞一盏暖光孔明许愿灯（前5秒锁定移动，目光实时追随上升中的灯）并同步给周围在线玩家
    if (actionId === 'wish') {
      const next = player.setAction ? player.setAction('wish', { ...(opts || {}), toggle: false, seatMode: 'world_fx' }) : '';
      if (next) {
        trackFeature('ui_action_emote');
        const px = player.position.x;
        const py = player.position.y;
        const pz = player.position.z;
        const yaw = player.facingYaw || 0;
        const lanternTracker = playSocialActVisuals('wish', {
          fx: px, fy: py, fz: pz, yaw,
          tx: px, ty: py, tz: pz,
          paired: false, dist: 0,
        });
        if (player.setWishLanternTracker && lanternTracker) {
          player.setWishLanternTracker(lanternTracker);
        }
        if (ws && ws.readyState === 1) {
          sendWS({
            t: 'social_act',
            kind: 'wish',
            to: 0,
            fx: +px.toFixed(2),
            fy: +py.toFixed(2),
            fz: +pz.toFixed(2),
            yaw: +yaw.toFixed(3),
          });
        }
        showBanner(tr('许愿'));
      }
      syncActionDockUI();
      return next;
    }

    // 送花：附近有选中或相邻同学时，双方先相向走到 1.04m 面对面递花；周围无人时仍支持单人原地捧花
    if (actionId === 'give_flower') {
      const prev = player.getAction ? player.getAction() : '';
      if (prev === 'give_flower' && opts?.toggle !== false) {
        player.clearAction?.();
        syncActionDockUI();
        return '';
      }
      if (ws && ws.readyState === 1) {
        const resolved = resolveDuoActionTarget('give_flower', 6.5, opts?.targetEntry || null);
        if (resolved.target) {
          return startDuoApproach('give_flower', resolved.target);
        }
      }
    }

    // 送花 / 发射爱心：可单人自由施放；若已选中目标且在范围内则优先朝向选中玩家
    const expressiveFxKinds = new Set(['give_flower', 'send_heart']);
    if (expressiveFxKinds.has(actionId)) {
      const prev = player.getAction ? player.getAction() : '';
      const actOpts = actionId === 'send_heart' ? { ...(opts || {}), seatMode: 'world_fx' } : opts;
      const next = player.setAction ? player.setAction(actionId, actOpts) : '';
      if (next) {
        trackFeature('ui_action_emote');
        const px = player.position.x;
        const py = player.position.y;
        const pz = player.position.z;
        let nearTarget = null;
        const selEntry = getSelectedRemoteTarget();
        const maxD = actionId === 'send_heart' ? 5.5 : 4.2;
        if (selEntry && !selEntry.vehicleCtrl?.isCar && !selEntry.isPassenger && Math.abs((selEntry.gy ?? 0.08) - py) <= 2.0 && Math.hypot((selEntry.wx || 0) - px, (selEntry.wz || 0) - pz) <= maxD) {
          nearTarget = selEntry;
          faceWorldPoint(nearTarget.wx, nearTarget.wz);
        } else if (actionId === 'send_heart') {
          let bestScore = Infinity;
          const fwdX = Math.sin(player.facingYaw || 0);
          const fwdZ = Math.cos(player.facingYaw || 0);
          for (const o of others.values()) {
            if (!o || !o.inited || o.vehicleCtrl || o.isPassenger) continue;
            if (Math.abs((o.gy ?? 0.08) - py) > 1.8) continue;
            const dx = (o.wx || 0) - px;
            const dz = (o.wz || 0) - pz;
            const d = Math.hypot(dx, dz);
            if (d > maxD) continue;
            // 发射爱心优先朝正前方视野内的同学
            const dot = d > 0.05 ? (dx * fwdX + dz * fwdZ) / d : 1;
            const score = d * (dot >= 0.2 ? 0.65 : 1.35);
            if (score < bestScore) { bestScore = score; nearTarget = o; }
          }
          if (nearTarget) faceWorldPoint(nearTarget.wx, nearTarget.wz);
        }
        playSocialActVisuals(actionId, {
          fx: px, fy: py, fz: pz, yaw: player.facingYaw,
          tx: nearTarget ? nearTarget.wx : px,
          ty: nearTarget ? (nearTarget.gy ?? py) : py,
          tz: nearTarget ? nearTarget.wz : pz,
          paired: Boolean(nearTarget), dist: 0,
        });
        if (ws && ws.readyState === 1) {
          sendWS({
            t: 'social_act',
            kind: actionId,
            to: nearTarget ? nearTarget.id : 0,
            fx: +px.toFixed(2),
            fy: +py.toFixed(2),
            fz: +pz.toFixed(2),
            ...(nearTarget ? { tx: +nearTarget.wx.toFixed(2), ty: +(nearTarget.gy ?? py).toFixed(2), tz: +nearTarget.wz.toFixed(2) } : {}),
          });
        }
        if (nearTarget && Number(nearTarget.userId) > 0) {
          recordPlayerInteraction(nearTarget.userId, nearTarget);
        }
        const meta = getCharacterActionMeta(next);
        if (meta && next !== prev) showBanner(tr(meta.label));
      }
      syncActionDockUI();
      return next;
    }

    const prev = player.getAction ? player.getAction() : '';
    const next = player.setAction ? player.setAction(actionId, opts) : '';
    if (next && next !== prev) {
      trackFeature('ui_action_emote');
      const meta = getCharacterActionMeta(next);
      if (meta) showBanner(tr(meta.label));
    }
    syncActionDockUI();
    return next;
  }

  function triggerActionByIndex(idx) {
    const act = CHARACTER_ACTIONS[idx];
    if (!act) return '';
    return triggerCharacterAction(act.id, { toggle: true });
  }

  player.onActionChange = (act) => {
    syncActionDockUI();
    online.actionChanged(act);
  };

  player.onJump = (info) => {
    if (!info || !ws || ws.readyState !== 1) return;
    const kind = info.kind === 'double' ? 2 : (info.kind === 'skate_spin' ? 3 : 1);
    const wx = Number.isFinite(info.x) ? +info.x.toFixed(2) : +player.position.x.toFixed(2);
    const wy = Number.isFinite(info.y) ? +info.y.toFixed(2) : +player.position.y.toFixed(2);
    const wz = Number.isFinite(info.z) ? +info.z.toFixed(2) : +player.position.z.toFixed(2);
    const yaw = Number.isFinite(info.yaw) ? +info.yaw.toFixed(3) : +player.facingYaw.toFixed(3);
    const vy = Number.isFinite(info.vy) ? +info.vy.toFixed(2) : (kind === 2 ? 6.4 : (kind === 3 ? 8.0 : 8.8));
    const vx = Number.isFinite(info.vx) ? +info.vx.toFixed(2) : 0;
    const vz = Number.isFinite(info.vz) ? +info.vz.toFixed(2) : 0;
    const lead = Number(info.lead) < 0 ? -1 : 1;
    const pkt = { t: 'jump_act', k: kind, lead, wx, wy, wz, yaw, vy };
    if (Math.abs(vx) > 0.05 || Math.abs(vz) > 0.05) {
      pkt.vx = vx;
      pkt.vz = vz;
    }
    sendWS(pkt);
    lastSentKey = '';
    sendTick = 0;
    sendPos(false);
  };

  player.onLand = () => {
    if (!ws || ws.readyState !== 1) return;
    lastSentKey = '';
    sendTick = 0;
    sendPos(false);
  };

  if (actionDockEl) {
    actionDockEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    actionDockEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }
  if (btnActionDockEl) {
    btnActionDockEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setActionTrayOpen(!actionTrayOpen);
    });
  }
  if (bottomDockToggleEl) {
    bottomDockToggleEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (chatOpen || actionTrayOpen) {
        actionTrayOpen = false;
        setChatOpen(false);
      } else if (lastBottomTab === 'action') {
        setActionTrayOpen(true);
      } else {
        setChatOpen(true);
      }
    });
  }
  if (_isLocalDevChat) {
    window.__campusActions = {
      list: () => CHARACTER_ACTIONS.map((a) => ({ id: a.id, icon: a.icon, label: a.label, key: a.key })),
      trigger: (id, opts) => triggerCharacterAction(id, opts || { toggle: false }),
      callWave: (charged = false) => fireCallWave(!!charged),
      startCallCharge: () => startCallWaveCharge(null),
      finishCallCharge: () => finishCallWaveCharge(),
      fxDebug: () => emoteFx.getDebugState(),
      handHoldState: () => ({ left: handHold.left, right: handHold.right, anchorId: handHold.anchorId, moverId: handHold.moverId, chain: handHold.chain.slice(), count: getSelfHandCount() }),
      selectedTarget: () => {
        const sel = getSelectedRemoteTarget();
        return sel ? { id: sel.id, wx: sel.wx, gy: sel.gy, wz: sel.wz } : null;
      },
      selectRemoteById: (id) => {
        const o = others.get(Number(id));
        return o ? selectRemoteTarget(o) : false;
      },
      clearSelectedRemote: () => clearSelectedRemoteTarget(),
      selectRingInfo: () => ({
        visible: !!selectRingMesh.visible,
        x: selectRingMesh.position.x,
        y: selectRingMesh.position.y,
        z: selectRingMesh.position.z,
      }),
      othersInfo: () => [...others.values()].map((o) => ({
        id: o.id, inited: !!o.inited, visible: !!o.mesh?.visible,
        wx: o.wx, gy: o.gy, wz: o.wz, yaw: o.yaw || 0, targetYaw: o.targetYaw || 0,
        action: o.action || '', actionSeatMode: o.actionSeatMode || '',
        callReactTimer: o.callReactTimer || 0,
        hl: o.patrol?.hl || 0, hr: o.patrol?.hr || 0,
      })),
      callWaveReactDebug: () => ({
        activeWaves: activeCallWaves.length,
        selfAct: player.getAction ? player.getAction() : '',
        selfYaw: player.facingYaw || 0,
        selfOverlayTimer: player._callReactTimer || 0,
        dockLabel: btnActionDockEl?.querySelector?.('.action-handle-lbl')?.textContent?.trim() || '',
      }),
      polaroidState: () => (_duoApproach && _duoApproach.kind === 'polaroid_selfie' ? {
        phase: _duoApproach.phase,
        elapsed: +_duoApproach.elapsed.toFixed(3),
        flashFired: !!_duoApproach.flashFired,
        modalOpened: !!_duoApproach.modalOpened,
        targetId: _duoApproach.targetId,
      } : null),
      duoState: () => (_duoApproach ? {
        role: _duoApproach.role,
        kind: _duoApproach.kind,
        phase: _duoApproach.phase,
        elapsed: +_duoApproach.elapsed.toFixed(3),
        selfArrived: !!_duoApproach.selfArrived,
        destX: _duoApproach.destX,
        destZ: _duoApproach.destZ,
        targetId: _duoApproach.targetId,
      } : null),
      releaseHands: (id = 0) => releaseHands(id),
      setHandMoveInput: (m) => { if (typeof player.onHandHoldMoveInput === 'function') player.onHandHoldMoveInput(!!m); },
      stop: () => player.clearAction(),
      get: () => (player.getAction ? player.getAction() : ''),
      open: () => setActionTrayOpen(true),
      close: () => setActionTrayOpen(false),
      toggle: () => setActionTrayOpen(!actionTrayOpen),
      isOpen: () => actionTrayOpen,
    };
  }

  // ---- 账号本地状态同步 & AI 助手「肖肖学姐」子模块挂载 ----
  function loadAuthenticatedLocalState() {
    if (isGuestMode()) return;
    try {
      const rawSet = JSON.parse(scopedGetItem(LOCAL_SET_KEY) || '{}');
      Object.assign(settings, DEFAULT_SET, rawSet);
      if (!rawSet._default3dPerspV3) {
        settings.viewMode = 'free';
        settings.projection = 'persp';
        settings._default3dV2 = true;
        settings._default3dPerspV3 = true;
        _migratedDefault3dPersp = true;
        saveSettings();
      }
      settings.artStyle = 'hd';
      settings.quality = (settings.quality === 'normal' || settings.quality === 'ultra') ? settings.quality : 'high';
      settings.powerSave = rawSet.powerSave === true;
      settings.projection = settings.projection === 'ortho' ? 'ortho' : 'persp';
      settings.viewMode = (settings.viewMode === 'fp' || settings.viewMode === 'first_person') ? 'fp' : 'free';
      settings.clickMove = rawSet.clickMove === true;
      if (!['day', 'sunset', 'night'].includes(settings.timePreset)) {
        settings.timePreset = 'day';
      }
      if (!rawSet._defaultSunnyV4) {
        settings.snowMode = false;
        settings._defaultSunnyV4 = true;
        saveSettings();
      } else {
        settings.snowMode = rawSet.snowMode === true;
      }
      settings.follow = true;
      if (settings.speed === 'swift') settings.speed = 'fast';
      if (settings.speed !== 'slow' && settings.speed !== 'std' && settings.speed !== 'fast') settings.speed = 'std';
      player.setSpeedMode(settings.speed);
      setTimePreset(settings.timePreset);
      if (setQuality) setQuality(settings.quality, true);
      if (setPowerSave) setPowerSave(settings.powerSave, true);
      if (setProjection) setProjection(settings.projection, true);
      if (setViewMode) setViewMode(settings.viewMode, true);
      if (setClickMove) setClickMove(settings.clickMove, true);
      if (setSnowEnabled) setSnowEnabled(settings.snowMode, true);
      if (rawSet.keybinds && typeof rawSet.keybinds === 'object') {
        applyKeybindsObject(rawSet.keybinds, { persist: true });
      }
      syncCamPillsUI();
    } catch {}

    try {
      const savedOutfit = JSON.parse(scopedGetItem(LOCAL_OUTFIT_KEY) || 'null');
      if (savedOutfit && typeof savedOutfit === 'object') {
        currentOutfit = resolveCharacterCfgFromWardrobe(wardrobeFromLegacyOutfit(savedOutfit));
        player.setOutfit(currentOutfit);
      }
    } catch {}

    try {
      const savedAv = JSON.parse(scopedGetItem(LOCAL_AVATAR_KEY) || 'null');
      if (savedAv && typeof savedAv.id === 'string' && AVATAR_PRESETS.some((p) => p.id === savedAv.id)) {
        selectedAvatarId = savedAv.id;
      }
    } catch {}

    aiApiCfg = { baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
    try {
      const savedAi = JSON.parse(scopedGetItem(LOCAL_AI_CFG_KEY) || 'null');
      if (savedAi && typeof savedAi === 'object') {
        if (typeof savedAi.baseUrl === 'string' && savedAi.baseUrl.trim()) aiApiCfg.baseUrl = savedAi.baseUrl.trim();
        if (typeof savedAi.apiKey === 'string') aiApiCfg.apiKey = savedAi.apiKey.trim();
        if (typeof savedAi.model === 'string' && savedAi.model.trim()) aiApiCfg.model = savedAi.model.trim();
      }
    } catch {}

    xiaoxiaoUI?.loadLocalCache();
  }

  function resetGuestLocalState() {
    Object.assign(settings, DEFAULT_SET);
    player.setSpeedMode(settings.speed);
    setTimePreset(settings.timePreset);
    if (setQuality) setQuality(settings.quality, true);
    if (setPowerSave) setPowerSave(!!settings.powerSave, true);
    if (setProjection) setProjection(settings.projection, true);
    if (setViewMode) setViewMode(settings.viewMode, true);
    if (setClickMove) setClickMove(!!settings.clickMove, true);
    if (setSnowEnabled) setSnowEnabled(settings.snowMode === true, true);
    syncCamPillsUI();

    currentOutfit = getCampusOutfitById(0);
    selectedAvatarId = AVATAR_PRESETS[0].id;
    savedAvatarPng = null;
    player.setOutfit(currentOutfit);

    aiApiCfg = { baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
    xiaoxiaoUI?.resetGuest();
  }

  xiaoxiaoUI = initCampusXiaoxiaoUI({
    btnXiaoxiao,
    isGuestMode,
    getMe: () => me,
    getAiApiCfg: () => aiApiCfg,
    scopedGetItem,
    scopedSetItem,
    requestCompletion: requestXiaoxiaoCompletion,
    renderMeAvatarCanvas: () => renderAvatarPresetCanvas(getSelectedAvatarPreset(), currentOutfit, 40, 40),
    showBanner,
    requireAuth,
    isModalOpen: () => modalOpen,
    closeModal,
    closeForumDrawer,
    closeCamDropdown,
    closeLangDropdown,
    syncDockActive,
    clearMovementKeys,
    showSettings,
  });

  // ESC 依次关闭弹窗、设置下拉、最左抽页、肖肖学姐聊天窗或动作栏；按移动键自动关闭好友/个人抽页并立即自由移动
  window.addEventListener('keydown', (e) => {
    if (keybindCaptureHandler && keybindCaptureHandler(e)) return;
    if (openBlades.length > 0 && !modalOpen && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && e.keyCode !== 229 && isDirectionKeyCode(e.code)) {
      const isEditableNode = (n) => !!(n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable));
      const inEditable = isEditableNode(document.activeElement) || isEditableNode(e.target);
      const inBladeFormMode =
        (isBladeOpen('friends') && friendsSubTab === 'add') ||
        (isBladeOpen('profile') && profileBladeMode === 'self-edit');
      if (!inEditable && !inBladeFormMode) {
        closeAllBlades();
      }
    }
    if (e.key === 'Escape') {
      if (modalOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal();
        return;
      }
      if (isSettingsOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeSettingsDropdown();
        return;
      }
      if (hasAnyBladeOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeTopmostBlade();
        return;
      }
      if (isXiaoxiaoOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (xiaoxiaoUI?.isMemoryOpen()) { xiaoxiaoUI.closeMemory(); return; }
        closeXiaoxiaoChat();
        return;
      }
      if (isForumOpen()) { closeForumDrawer(); return; }
      if (actionTrayOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setActionTrayOpen(false);
        return;
      }
      if (player.getAction && player.getAction()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        player.clearAction();
      }
    }
  }, true);

  // ---- 每帧更新远程 3D 玩家动画与头顶 2D 气泡/名牌/举牌投影 ----
  const _proj = new THREE.Vector3();
  const _smokeSmellSources = [];
  let sendTick = 0;

  function projectOverhead(dom, worldX, headY, worldZ, ident, sayText, sayAlpha, signText, cam, viewW, viewH, pt = null, snowHp = 5) {
    const hasPatrolTag = !!(pt && (pt.dz || pt.ns || pt.sm || pt.gd || pt.p > 0));
    const showSnowHp = Number.isFinite(snowHp) && snowHp < 5;
    const hasIdent = Boolean(
      typeof ident === 'string'
        ? ident
        : (ident && (String(ident.remark || '').trim() || String(ident.suffix || '').trim()))
    );
    const showAny = !!(hasIdent || (sayText && sayAlpha > 0) || signText || hasPatrolTag || showSnowHp);
    if (!showAny) {
      dom.wrap.style.display = 'none';
      return;
    }
    _proj.set(worldX, headY, worldZ).project(cam);
    if (_proj.z > 1 || _proj.z < -1 || _proj.x < -1.15 || _proj.x > 1.15 || _proj.y < -1.15 || _proj.y > 1.15) {
      dom.wrap.style.display = 'none';
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * viewW;
    const sy = (-_proj.y * 0.5 + 0.5) * viewH;
    dom.wrap.style.display = 'flex';
    dom.wrap.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(-50%, -100%)`;

    // 极简克制 5 格打雪仗血条（满血隐藏，仅受损时显示在名牌正上方）
    if (dom.hpBar && dom.hpSegs) {
      if (showSnowHp) {
        const hp = Math.max(0, Math.min(5, Math.floor(snowHp)));
        dom.hpBar.hidden = false;
        dom.hpBar.classList.toggle('is-mid', hp <= 3 && hp > 1);
        dom.hpBar.classList.toggle('is-low', hp <= 1);
        for (let i = 0; i < dom.hpSegs.length; i++) {
          dom.hpSegs[i].classList.toggle('on', i < hp);
        }
      } else {
        dom.hpBar.hidden = true;
      }
    }

    // 头顶状态图标（眩晕 / 吸烟中；禁烟惩罚改由角色 3D 手举「无烟校园」标语牌呈现）
    if (dom.status) {
      let stTxt = '';
      let stCls = 'oh-status';
      if (pt?.dz) { stTxt = tr('眩晕'); stCls = 'oh-status is-dizzy'; }
      else if (pt?.sm) { stTxt = tr('吸烟中'); stCls = 'oh-status is-smoking'; }
      if (stTxt) {
        dom.status.style.display = 'inline-flex';
        if (dom.status.className !== stCls) dom.status.className = stCls;
        if (dom.status.textContent !== stTxt) dom.status.textContent = stTxt;
      } else {
        dom.status.style.display = 'none';
      }
    }

    // 50 点「校园卫士」头顶称号（无框纯文字，与头顶 ID 同款描边风格）
    if (dom.title) {
      if (pt?.gd) {
        const gdTxt = tr('校园卫士');
        dom.title.style.display = 'inline-flex';
        if (dom.title.textContent !== gdTxt) dom.title.textContent = gdTxt;
      } else {
        dom.title.style.display = 'none';
      }
    }

    if (hasIdent) {
      dom.nm.style.display = 'inline-flex';
      dom.nm.style.alignItems = 'center';
      dom.nm.style.gap = '4px';
      const wantAlarm = !!pt?.sm;
      const wantGold = !wantAlarm && !!pt?.gn;
      dom.nm.classList.toggle('is-alarm', wantAlarm);
      dom.nm.classList.toggle('is-gold', wantGold);
      if (typeof ident === 'string') {
        const k = `T:${ident}`;
        if (dom._identKey !== k) {
          dom._identKey = k;
          dom.nm.textContent = ident;
        }
      } else {
        const rm = String(ident.remark || '').trim();
        const suf = String(ident.suffix || '');
        const k = `R:${rm}|${suf}`;
        if (dom._identKey !== k) {
          dom._identKey = k;
          dom.nm.textContent = '';
          if (rm) {
            dom.nm.appendChild(createIdentityEl({
              userId: Number(ident.userId || 0),
              seed: '',
              remark: rm,
              isSelf: !!ident.isSelf,
              isGuest: !!ident.isGuest,
              size: 'overhead',
            }));
          }
          if (suf) dom.nm.appendChild(document.createTextNode(suf));
        }
      }
    } else {
      dom.nm.style.display = 'none';
    }

    // 金点已统一移至左上角小地图下方显示，头顶 ID 仅保留原样与上方无框小字称号
    if (dom.dots) {
      dom.dots.style.display = 'none';
      if (dom._dotsKey) { dom._dotsKey = ''; dom.dots.textContent = ''; }
    }

    if (signText) {
      dom.sg.style.display = 'block';
      if (dom.sg.textContent !== signText) dom.sg.textContent = signText;
    } else {
      dom.sg.style.display = 'none';
    }
    if (sayText && sayAlpha > 0) {
      dom.bub.style.display = 'inline-flex';
      dom.bub.style.opacity = sayAlpha.toFixed(2);
      if (dom._bubText !== sayText) {
        dom._bubText = sayText;
        dom._bubW = 0;
        dom._bubH = 0;
        if (dom.bubTxt) dom.bubTxt.textContent = sayText;
        else dom.bub.textContent = sayText;
        dom.bub.classList.toggle('has-cjk-punct-end', /[！？。，、：；]$/.test(String(sayText).trim()));
      }
      if (dom._bubW === 0) syncPlayerBubbleShape(dom);
    } else {
      dom.bub.style.display = 'none';
    }
  }

  // 取消火星文名字：所有人无默认名，仅好友已设备注（或同乘座位后缀）时显示头顶文字
  function buildRemoteOverheadIdent(o, suffix = '') {
    const uid = Number(o?.userId || 0);
    const rm = isFriendUserId(uid) ? getFriendRemark(uid) : '';
    if (!rm && !suffix) return null;
    return {
      userId: uid,
      seed: '',
      remark: rm,
      isSelf: false,
      isGuest: false,
      suffix,
    };
  }

  function calcSayAlpha(entry, now) {
    if (!entry.say) return 0;
    const age = now - entry.sayAt;
    if (age > SAY_MS) { entry.say = null; return 0; }
    return age > SAY_MS - 800 ? (SAY_MS - age) / 800 : 1;
  }

  let cachedOverheadW = (overheadLayer && overheadLayer.clientWidth) || window.innerWidth;
  let cachedOverheadH = (overheadLayer && overheadLayer.clientHeight) || window.innerHeight;
  const syncOverheadViewport = () => {
    cachedOverheadW = (overheadLayer && overheadLayer.clientWidth) || window.innerWidth;
    cachedOverheadH = (overheadLayer && overheadLayer.clientHeight) || window.innerHeight;
  };
  window.addEventListener('resize', syncOverheadViewport);

  function update(dt) {
    if (parallelWorldMode) return;
    const cam = getCamera();
    if (cam) cam.updateMatrixWorld();

    sendTick += dt;
    const posInterval = player._airborne ? 0.075 : 0.12;
    if (sendTick >= posInterval) {
      sendTick = 0;
      sendPos(false);
    }

    const viewW = cachedOverheadW || window.innerWidth;
    const viewH = cachedOverheadH || window.innerHeight;
    const now = performance.now();

    if (patrolCtrl) {
      patrolCtrl.update(dt, {
        campusId: activeCampusId,
        x: player.position.x,
        z: player.position.z,
        vehicle: player.vehicle || null,
      });
      if (player.setRedCard) player.setRedCard(patrolCtrl.hasRedCard());
      if (player.setNoSmokeSign) player.setNoSmokeSign(patrolCtrl.isWalkOnly() && !(player.isRiding && player.isRiding()));
      if (player.setSmokeSmell) player.setSmokeSmell(patrolCtrl.hasSmell());
      if (player.setFlyActive) player.setFlyActive(patrolCtrl.isFlying());
      player.bounceActive = false;
      player.walkOnly = patrolCtrl.isWalkOnly();
      player.patrolLocked = patrolCtrl.isSmoking() || patrolCtrl.isFainted();
      // 兜底防昏倒/吸烟动作卡死：一旦服务端或本地倒计时归零，立刻解除 faint/smoke 动作恢复自由行动
      if (!patrolCtrl.isFainted() && player.getAction && player.getAction() === 'faint') {
        if (player.clearAction) player.clearAction();
      }
      if (!patrolCtrl.isSmoking() && player.getAction && player.getAction() === 'smoke') {
        if (player.clearAction) player.clearAction();
      }
      player.carryRole = patrolCtrl.isCarrying() ? 'leader' : (patrolCtrl.isCarried() ? 'partner' : '');
      _patrolHudTick += dt;
      if (_patrolHudTick >= 0.22) {
        _patrolHudTick = 0;
        syncPatrolStatusHud();
        if (actionTrayOpen) syncPatrolActionButtons();
      }
    }

    // 远程停放中的其他校园卫士执勤车警灯爆闪更新
    if (otherParkedPatrolBikes.size) {
      const tStrobe = now * 0.001;
      for (const pb of otherParkedPatrolBikes.values()) {
        if (pb.ctrl && typeof pb.ctrl.updateStrobe === 'function') pb.ctrl.updateStrobe(tStrobe);
      }
    }

    // 汇总全图当前所有「烟味」散发源（含本人与其他联机玩家），用于 10 米内同学与行人自动触发捂鼻动作
    _smokeSmellSources.length = 0;
    const SMELL_R2 = SMOKE_SMELL_RADIUS_M * SMOKE_SMELL_RADIUS_M;
    const selfIndoor = player.position.x >= 1100;
    if (patrolCtrl && patrolCtrl.hasSmell()) {
      _smokeSmellSources.push({
        id: 'self',
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        indoor: selfIndoor,
      });
    }
    for (const o of others.values()) {
      if (!o.inited || !o.patrol?.sl) continue;
      _smokeSmellSources.push({
        id: o.id,
        x: o.wx,
        y: o.gy ?? 0.08,
        z: o.wz,
        indoor: o.wx >= 1100,
      });
    }
    const isNearOtherSmell = (excludeId, x, y, z, indoor) => {
      for (let si = 0; si < _smokeSmellSources.length; si++) {
        const s = _smokeSmellSources[si];
        if (s.id === excludeId || s.indoor !== indoor) continue;
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz <= SMELL_R2 && Math.abs(y - s.y) <= 3.5) return true;
      }
      return false;
    };
    if (player.setNoseCover) {
      player.setNoseCover(isNearOtherSmell('self', player.position.x, player.position.y, player.position.z, selfIndoor));
    }

    // 远程联机 3D 玩家平滑插值 + 步态/骑行/驾车/交互动作/红牌/警车涂装/飞行高程/牵手同行动画（Pass 1）
    const selfInDorm7 = player.position.x > 3600;
    const selfDorm7FloorBase = selfInDorm7
      ? (0.16 + Math.max(0, Math.min(6, Math.round((player.position.y - 0.16) / 3.2))) * 3.2)
      : 0;
    const remotePassengers = [];
    const remoteCarried = [];
    for (const o of others.values()) {
      if (!o.inited) continue;
      setPixelHumanRedCard(o.mesh, !!o.patrol?.rc);
      setPixelHumanNoSmokeSign(o.mesh, !!o.patrol?.ns && !o.vehicleCtrl);
      updateSmokeSmellWisps(o.mesh, !!o.patrol?.sl && !o.vehicleCtrl, dt);
      if (o.patrol && o.patrol.cb > 0) {
        if (o.vehicleCtrl && o.vehicleCtrl.group) {
          remoteGroup.remove(o.vehicleCtrl.group);
          o.vehicleCtrl = null;
          o.vehicleKey = '';
        }
        remoteCarried.push(o);
        continue;
      }
      const rideSpec = parseRemoteRideAction(o.action);
      if (rideSpec && rideSpec.isPassenger) {
        o.isPassenger = true;
        o.passengerDriverId = rideSpec.driverId;
        o.passengerSeat = rideSpec.seat;
        if (o.vehicleCtrl && o.vehicleCtrl.group) {
          remoteGroup.remove(o.vehicleCtrl.group);
          o.vehicleCtrl = null;
          o.vehicleKey = '';
        }
        remotePassengers.push(o);
        continue;
      }
      o.isPassenger = false;
      o.passengerDriverId = 0;
      o.passengerSeat = 0;

      if (rideSpec) {
        o.carSeatCount = rideSpec.seatCount || 1;
        o.carMaxSeats = rideSpec.maxSeats || (rideSpec.isCar ? 4 : 2);
        const wantPolice = !!(rideSpec.isScooter && o.patrol?.gd);
        if (!o.vehicleCtrl || o.vehicleKey !== rideSpec.key) {
          if (o.vehicleCtrl && o.vehicleCtrl.group) {
            remoteGroup.remove(o.vehicleCtrl.group);
          }
          const vc = rideSpec.isCar
            ? createDrivableCarMesh({
                kind: rideSpec.carKind,
                colorHex: rideSpec.colorHex,
                scale: 1.0,
              })
            : createRideableVehicleMesh({
                isScooter: rideSpec.isScooter,
                isKickScooter: !!rideSpec.isKickScooter,
                colorHex: rideSpec.colorHex,
                scale: 1.0,
                policeLivery: wantPolice,
              });
          applyCampusPixelShading(vc.group);
          remoteGroup.add(vc.group);
          o.vehicleCtrl = vc;
          o.vehicleKey = rideSpec.key;
          o.rideCrank = 0;
          o.steerLean = 0;
          o.mesh.visible = !rideSpec.isCar;
          o.mesh.rotation.order = rideSpec.isCar ? 'XYZ' : 'YXZ';
        } else if (o.vehicleCtrl.setPoliceLivery && o.vehicleCtrl.policeLivery !== wantPolice) {
          o.vehicleCtrl.setPoliceLivery(wantPolice);
          if (wantPolice) applyCampusPixelShading(o.vehicleCtrl.group);
        }
      } else if (o.vehicleCtrl) {
        if (o.vehicleCtrl.group) remoteGroup.remove(o.vehicleCtrl.group);
        o.vehicleCtrl = null;
        o.vehicleKey = '';
        o.carSeatCount = 0;
        o.carMaxSeats = 0;
        o.steerLean = 0;
        o.mesh.visible = true;
        o.mesh.rotation.order = 'XYZ';
        o.mesh.rotation.z = 0;
      }

      const prevX = o.wx;
      const prevZ = o.wz;
      const elevHint = Number.isFinite(o.targetElev) ? o.targetElev : (Number.isFinite(o.elev) ? o.elev : null);
      const prevGy = Number.isFinite(o.gy) ? o.gy : (getGroundY ? getGroundY(o.wx, o.wz, elevHint) : 0.08);
      let goalX = o.targetX;
      let goalZ = o.targetZ;
      let goalYaw = o.targetYaw;
      if (o.duoPosTarget) {
        if (now < o.duoPosTarget.until && Math.hypot(o.targetX - o.duoPosTarget.x, o.targetZ - o.duoPosTarget.z) <= 3.6) {
          goalX = o.duoPosTarget.x;
          goalZ = o.duoPosTarget.z;
          goalYaw = o.duoPosTarget.yaw;
        } else {
          o.duoPosTarget = null;
        }
      }
      const dx = goalX - o.wx;
      const dz = goalZ - o.wz;
      const dist = Math.hypot(dx, dz);
      if (o.jumpSimActive && !o.vehicleCtrl && !o.duoPosTarget && (Math.abs(o.jumpVx || 0) > 0.05 || Math.abs(o.jumpVz || 0) > 0.05)) {
        // 跑动起跳/二段跳期间平滑积分水平惯性速度，并与新格网目标柔和收敛，消除 1.5m 格网阶梯跳变与倒拉
        const decay = Math.exp(-3.6 * dt);
        o.jumpVx *= decay;
        o.jumpVz *= decay;
        o.wx += o.jumpVx * dt;
        o.wz += o.jumpVz * dt;
        const remDx = goalX - o.wx;
        const remDz = goalZ - o.wz;
        const remDist = Math.hypot(remDx, remDz);
        if (remDist > 1.8) {
          const pull = Math.min(1, dt * 4.5);
          o.wx += remDx * pull;
          o.wz += remDz * pull;
        }
      } else {
        const step = Math.min(1, dt * (o.duoPosTarget ? 10.5 : 8.5));
        o.wx += dx * step;
        o.wz += dz * step;
      }
      const movedDist = Math.hypot(o.wx - prevX, o.wz - prevZ);
      const dorm7AnchoredBase = (o.jumpSimActive && o.wx > 3600 && Number.isFinite(o.jumpBaseSupportY))
        ? o.jumpBaseSupportY
        : null;
      const baseGy = dorm7AnchoredBase !== null
        ? dorm7AnchoredBase
        : (getGroundY ? getGroundY(o.wx, o.wz, elevHint) : 0.08);
      const isRemFlyEarly = !o.vehicleCtrl && (o.action === 'fly' || !!o.patrol?.fl);
      const isRemLockEarly = !o.vehicleCtrl && (o.action === 'smoke' || o.action === 'faint' || !!o.patrol?.sm || !!o.patrol?.dz);
      const isRemBenchEarly = !o.vehicleCtrl && !isRemFlyEarly && !isRemLockEarly && isBenchSeatAction(o.action);
      let remSupportY = baseGy;
      if (o.jumpSimActive) {
        if (dorm7AnchoredBase !== null) {
          remSupportY = dorm7AnchoredBase;
        } else {
          const curSimY = Number.isFinite(o.jumpSimY) ? o.jumpSimY : baseGy;
          const groundAtSim = getGroundY ? getGroundY(o.wx, o.wz, curSimY) : 0.08;
          remSupportY = groundAtSim;
          if (typeof getRoofSupportY === 'function' && curSimY > groundAtSim + 0.30) {
            const roofY = getRoofSupportY(o.wx, o.wz, curSimY);
            // 仅当远端玩家实际越过屋顶表面时才将屋顶作为落脚面，严禁上升擦边时被屋檐向上强吸
            if (Number.isFinite(roofY) && roofY > groundAtSim && curSimY >= roofY - 0.18) {
              remSupportY = roofY;
            }
          }
        }
      } else {
        const supportProbeY = Math.max(prevGy, baseGy, o.targetElev || 0);
        remSupportY = getRemoteSupportY(o.wx, o.wz, supportProbeY);
      }

      if (o.doubleJumpFxTimer > 0) o.doubleJumpFxTimer = Math.max(0, o.doubleJumpFxTimer - dt);
      if (o.landSquash > 0) o.landSquash = Math.max(0, o.landSquash - dt);
      if (o.skateSpinTimer > 0) o.skateSpinTimer = Math.max(0, o.skateSpinTimer - dt);

      let gy = baseGy;
      let remVelY = 0;
      if (o.vehicleCtrl || isRemFlyEarly || isRemLockEarly || isRemBenchEarly) {
        o.jumpSimActive = false;
        o.jumpVy = 0;
        o.jumpVx = 0;
        o.jumpVz = 0;
        o.jumpYaw = null;
        o.jumpBaseSupportY = null;
        o.jumpSimEndedMs = 0;
        o.jumpCount = 0;
        o.flipActive = false;
        o.flipTime = 0;
        o.doubleJumpFxTimer = 0;
        o.airPeakElev = 0;
        o.airWasFalling = false;
        o.elev = (o.elev || 0) + ((o.targetElev || 0) - (o.elev || 0)) * Math.min(1, dt * 10);
        gy = (o.elev > baseGy + 0.15) ? o.elev : baseGy;
      } else if (o.jumpSimActive) {
        if (o.flipActive) {
          o.flipTime = (o.flipTime || 0) + dt;
          if (o.flipTime >= (o.flipDur || 0.46)) o.flipActive = false;
        }
        const grav = 26.0;
        o.jumpVy = Math.max(-36, (o.jumpVy || 0) - grav * dt);
        o.jumpSimY = (o.jumpSimY || remSupportY) + o.jumpVy * dt;
        // 正常 1.2s 内抛物线由真实重力全权积分（零滞后 s 包反拉卡顿）；仅长时高空坠落/特殊落点超 1.2s 后才温和融合权威高程
        if (now - (o.lastJumpActMs || 0) > 1200 && o.targetElev > remSupportY + 0.45) {
          o.jumpSimY += (o.targetElev - o.jumpSimY) * Math.min(1, dt * 3.0);
        }
        if (o.jumpSimY <= remSupportY && o.jumpVy <= 0) {
          o.jumpSimY = remSupportY;
          o.jumpVy = 0;
          o.jumpVx = 0;
          o.jumpVz = 0;
          o.jumpYaw = null;
          o.jumpBaseSupportY = null;
          o.jumpSimActive = false;
          o.jumpSimEndedMs = now;
          o.jumpSimEndSupportY = remSupportY;
          o.jumpCount = 0;
          o.flipActive = false;
          o.flipTime = 0;
          o.skateSpinTimer = 0;
          o.landSquash = 0.14;
          o.airPeakElev = 0;
          o.airWasFalling = false;
        }
        gy = o.jumpSimY;
        o.elev = gy;
        remVelY = o.jumpVy;
      } else {
        // 落地宽限窗（580ms）：jumpSim 已落地时屏蔽服务端尚未追平的旧峰值 elevDm，彻底根治落地后二次弹飞/浮空残影！
        const inLandGrace = Boolean(o.jumpSimEndedMs && (now - o.jumpSimEndedMs) < 580);
        if (o.jumpSimEndedMs && !inLandGrace) o.jumpSimEndedMs = 0;
        const effTargetElev = (inLandGrace && (o.targetElev || 0) <= remSupportY + 2.65)
          ? remSupportY
          : (o.targetElev || 0);
        const prevElev = o.elev || baseGy;
        const elevLerp = (effTargetElev > remSupportY + 0.2 || prevElev > remSupportY + 0.2) ? 14 : 10;
        o.elev = prevElev + (effTargetElev - prevElev) * Math.min(1, dt * elevLerp);
        gy = (o.elev > baseGy + 0.15) ? o.elev : baseGy;
        remVelY = (gy - prevGy) / Math.max(dt, 0.012);
        if (o.flipActive) {
          o.flipTime = (o.flipTime || 0) + dt;
          if (o.flipTime >= (o.flipDur || 0.46)) o.flipActive = false;
        }
        // 兜底检测：仅在未收到近期 jump_act 且不在落地宽限期内，若远端玩家刚入视野就处于明显二次拔高态，才自动补播二段前空翻
        const canFallbackFlip = !inLandGrace && (now - (o.lastJumpActMs || 0)) > 1200 && (!o.jumpSimEndedMs || (now - o.jumpSimEndedMs) > 650);
        if (canFallbackFlip && gy > remSupportY + 0.28) {
          if (gy > (o.airPeakElev || 0)) o.airPeakElev = gy;
          if (gy < (o.airPeakElev || 0) - 0.16) o.airWasFalling = true;
          const surgeAboveFirst = effTargetElev > remSupportY + 1.65;
          const reClimbInAir = o.airWasFalling && effTargetElev > gy + 0.42;
          if ((surgeAboveFirst || reClimbInAir) && !o.flipActive && (now - (o.lastFallbackFlipMs || 0)) > 900) {
            o.flipActive = true;
            o.flipTime = 0;
            o.flipDur = 0.46;
            o.doubleJumpFxTimer = 0.38;
            o.lastFallbackFlipMs = now;
            o.airWasFalling = false;
          }
        } else {
          o.airPeakElev = 0;
          o.airWasFalling = false;
          o.flipActive = false;
          o.flipTime = 0;
        }
      }

      o.gy = gy;
      // 7 公寓 1F–7F 独立楼层隔离：按远端玩家的起跳/支承楼层判断同层，同层二段跳到 2.4m 高空绝不会误隐身
      if (selfInDorm7 && o.wx > 3600) {
        const remFloorRefY = (o.jumpSimActive && Number.isFinite(o.jumpBaseSupportY))
          ? o.jumpBaseSupportY
          : gy;
        const otherFloor = Math.abs(remFloorRefY - selfDorm7FloorBase) > 2.15 && Math.abs(remFloorRefY - player.position.y) > 2.15;
        if (otherFloor) {
          o.mesh.visible = false;
          if (o.domEl?.wrap) o.domEl.wrap.style.display = 'none';
          continue;
        }
        if (!o.vehicleCtrl?.isCar) o.mesh.visible = true;
      }
      o.mesh.position.set(o.wx, gy, o.wz);
      o.mesh.userData.shadowGroundY = (o.vehicleCtrl || isRemBenchEarly) ? gy : remSupportY;
      const moveYaw = (o.jumpSimActive && Number.isFinite(o.jumpYaw))
        ? o.jumpYaw
        : (dist > 0.12 ? Math.atan2(dx, dz) : goalYaw);
      const nextYaw = smoothYaw(o.yaw, moveYaw, dt * (o.vehicleCtrl?.isCar ? 7.5 : (o.jumpSimActive ? 22 : 14)));

      const limbs = o.mesh.userData.limbs;
      let remHeadOff = 0;
      if (o.vehicleCtrl) {
        updateBounceFootFx(o.mesh, false, dt);
        let dYaw = nextYaw - o.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const yawRate = dYaw / Math.max(dt, 1e-4);
        o.yaw = nextYaw;
        o.speedRatio = Math.min(1, movedDist / Math.max(dt * (o.vehicleCtrl.isCar ? 14 : 10), 0.04));
        if (o.vehicleCtrl.isCar) {
          o.mesh.visible = false;
          const steerA = Math.max(-0.42, Math.min(0.42, yawRate * 0.12));
          const rollA = Math.max(-0.055, Math.min(0.055, yawRate * 0.014)) * Math.min(1, movedDist / Math.max(dt * 6, 0.02));
          o.steerLean = (o.steerLean || 0) + (rollA - (o.steerLean || 0)) * (1 - Math.exp(-10 * dt));
          o.vehicleCtrl.group.position.set(o.wx, gy, o.wz);
          o.vehicleCtrl.group.rotation.set(0, o.yaw, 0);
          o.vehicleCtrl.updateMotion(movedDist, steerA, o.steerLean, 0, movedDist < 0.005);
          remHeadOff = getActionHeadOffset('drive_car', o.vehicleCtrl.carKind || 'sedan');
        } else {
          o.mesh.visible = true;
          const targetLean = Math.max(-0.22, Math.min(0.22, -yawRate * 0.045)) * Math.min(1, movedDist / Math.max(dt * 4, 0.02));
          o.steerLean = (o.steerLean || 0) + (targetLean - (o.steerLean || 0)) * (1 - Math.exp(-10 * dt));
          o.mesh.rotation.set(0, o.yaw, o.steerLean);
          o.vehicleCtrl.group.position.set(o.wx, gy, o.wz);
          o.vehicleCtrl.group.rotation.set(0, o.yaw, o.steerLean);
          if (!o.vehicleCtrl.isScooter && !o.vehicleCtrl.isKickScooter && movedDist > 0.002) {
            o.rideCrank = ((o.rideCrank || 0) + movedDist * 3.1) % (Math.PI * 200);
          }
          o.vehicleCtrl.updateMotion(movedDist, o.rideCrank || 0);
          applyRidePose(limbs, o.vehicleCtrl.isScooter, o.rideCrank || 0, o.speedRatio, {
            steerLean: o.steerLean,
            isKickScooter: !!o.vehicleCtrl.isKickScooter,
            isSilhouette: false,
          });
          remHeadOff = getActionHeadOffset(
            o.vehicleCtrl.isKickScooter ? 'ride_kickscooter' : (o.vehicleCtrl.isScooter ? 'ride_scooter' : 'ride_bike')
          );
        }
      } else {
        o.mesh.visible = true;
        o.yaw = nextYaw;
        o.mesh.rotation.set(0, o.yaw, 0);
        const isRemFly = isRemFlyEarly;
        const isRemLockAct = isRemLockEarly;
        const isRemSkate = o.action === 'skate';
        const isRemBench = isRemBenchEarly;
        const isRemAirborne = !isRemFly && !isRemLockAct && !isRemBench && (o.jumpSimActive || o.flipActive || gy > remSupportY + 0.22);
        updateBounceFootFx(o.mesh, !!(o.doubleJumpFxTimer > 0 && isRemAirborne), dt, {
          airborne: isRemAirborne,
          flipActive: !!o.flipActive,
        });
        if (!isRemSkate) setIceSkatesVisible(limbs, false);
        if (isRemFly) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'fly', o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset('fly');
        } else if (isRemLockAct) {
          o.actionTime = (o.actionTime || 0) + dt;
          const lAct = (o.patrol?.dz || o.action === 'faint') ? 'faint' : 'smoke';
          applyActionPose(limbs, lAct, o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset(lAct);
        } else if (isRemBench) {
          const seat = getBenchSeatById(activeCampusId, o.action);
          if (seat) {
            o.wx = seat.wx;
            o.wz = seat.wz;
            o.gy = seat.wy;
            o.yaw = seat.facingYaw;
            o.mesh.position.set(seat.wx, seat.wy, seat.wz);
            o.mesh.userData.shadowGroundY = seat.wy;
            o.mesh.rotation.set(0, seat.facingYaw, 0);
          }
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'sit', o.actionTime, { seatMode: 'bench', isSilhouette: false });
          remHeadOff = getActionHeadOffset('sit', 'bench');
        } else if (isRemAirborne) {
          setIceSkatesVisible(limbs, isRemSkate);
          applyAirbornePose(limbs, {
            velY: remVelY,
            jumpLeadSide: o.jumpLeadSide || 1,
            skateSpinTimer: o.skateSpinTimer || 0,
            skateSpinDur: o.skateSpinDur || 0.56,
            flipActive: !!o.flipActive,
            flipTime: o.flipTime || 0,
            flipDur: o.flipDur || 0.46,
          });
        } else if (isRemSkate) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'skate', o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset('skate');
        } else if (dist > 0.08) {
          o.walkPhase += dt * 9.5;
          applyStridePose(limbs, o.walkPhase, 0.62, dist > 3.5);
          if (o.landSquash > 0) {
            const lk = Math.sin(Math.min(1, o.landSquash / 0.14) * Math.PI * 0.5);
            limbs.bodyRoot.position.y -= 0.08 * lk;
          }
        } else if (o.action) {
          o.actionTime = (o.actionTime || 0) + dt;
          const rMeta = getCharacterActionMeta(o.action);
          if (rMeta && !rMeta.loop && rMeta.duration > 0 && o.actionTime >= rMeta.duration) {
            o.action = '';
            o.actionTime = 0;
            o.actionSeatMode = '';
            resetNeutralPose(limbs);
          } else {
            let remPoseOpts = { seatMode: (o.action === 'send_heart' || o.action === 'wish') ? 'world_fx' : (o.actionSeatMode || ''), isSilhouette: false };
            if (o.action === 'wish' && o.wishLanternTracker && typeof o.wishLanternTracker.getWorldPos === 'function' && o.wishLanternTracker.isActive?.()) {
              const lp = o.wishLanternTracker.getWorldPos();
              if (lp && Number.isFinite(lp.x) && Number.isFinite(lp.y) && Number.isFinite(lp.z)) {
                const ldx = lp.x - o.wx;
                const ldz = lp.z - o.wz;
                const cy = Math.cos(o.yaw);
                const sy = Math.sin(o.yaw);
                const locX = ldx * cy - ldz * sy;
                const locZ = ldx * sy + ldz * cy;
                const dy = lp.y - (gy + 1.48);
                const horiz = Math.max(0.32, Math.hypot(locX, locZ));
                remPoseOpts = {
                  ...remPoseOpts,
                  gazePitch: Math.max(-0.82, Math.min(0.24, -Math.atan2(dy, horiz))),
                  gazeYaw: Math.max(-0.56, Math.min(0.56, Math.atan2(locX, Math.max(0.18, locZ)))),
                };
              }
            }
            applyActionPose(limbs, o.action, o.actionTime, remPoseOpts);
            remHeadOff = getActionHeadOffset(o.action, o.actionSeatMode || '');
          }
        } else if (o.landSquash > 0) {
          const lk = Math.sin(Math.min(1, o.landSquash / 0.14) * Math.PI * 0.5);
          applyLandSquashPose(limbs, lk);
        } else {
          resetNeutralPose(limbs);
        }
        const remHandSides = getRemoteHandSides(o);
        if (o.patrol?.cl > 0) {
          applyHandHoldOverlay(limbs, 'leader', isRemFly);
        } else if (remHandSides) {
          applyHandHoldOverlay(limbs, remHandSides, false);
        } else if (o.patrol?.ns) {
          applyHoldNoSmokeSignOverlay(limbs);
        } else if (!isRemFly && !isRemLockAct && !o.action && isNearOtherSmell(o.id, o.wx, gy, o.wz, o.wx >= 1100)) {
          applyNoseCoverOverlay(limbs, now * 0.001 + (Number(o.id) % 13) * 0.7);
        }
        if (o.callReactTimer > 0) {
          o.callReactTimer = Math.max(0, o.callReactTimer - dt);
          if (o.action !== 'call_react' && !isRemFly && !isRemLockAct && !o.patrol?.ns) {
            applyCallReactOverlay(limbs, o.callReactTimer, o.callReactDur || 0.95, {
              charged: !!o.callReactCharged,
              skipRightArm: o.patrol?.cl > 0 || remHandSides === 'right' || remHandSides === 'both',
              skipLeftArm: remHandSides === 'left' || remHandSides === 'both',
            });
          }
        }
        if (o.snowHitTimer > 0) {
          o.snowHitTimer = Math.max(0, o.snowHitTimer - dt);
          applySnowHitOverlay(limbs, o.snowHitTimer, 2.6, false);
        } else if (limbs._snowHitFx?.group?.visible) {
          applySnowHitOverlay(limbs, 0, 2.6, false);
        }
      }

      const sayA = calcSayAlpha(o, now);
      const seatSuffix = (o.vehicleCtrl && o.carSeatCount > 1)
        ? ` (${o.carSeatCount}/${o.carMaxSeats || (o.vehicleCtrl.isCar ? 4 : 2)})`
        : '';
      const remoteIdent = buildRemoteOverheadIdent(o, seatSuffix);
      const remSignOff = (o.patrol?.ns && !o.vehicleCtrl) ? 0.56 : 0;
      const remY = Number.isFinite(o.gy) ? o.gy : gy;
      projectOverhead(o.domEl, o.wx, remY + 1.78 + remHeadOff + remSignOff, o.wz, remoteIdent, o.say, sayA, o.sign, cam, viewW, viewH, o.patrol, o.snowHp ?? 5);
    }

    // Pass 2B：更新手拉手被携带远端同伴（紧贴领航者右手边 0.62m 同步起飞/弹跳）
    for (let ci = 0; ci < remoteCarried.length; ci++) {
      const o = remoteCarried[ci];
      const ldrId = o.patrol?.cb || 0;
      let ldr = null;
      if (myId != null && ldrId === myId && patrolCtrl?.isCarrying()) {
        ldr = {
          wx: player.position.x,
          wz: player.position.z,
          gy: player.position.y,
          yaw: player.facingYaw,
          isFly: !!player.flyActive,
          isMoving: !!player.isMoving,
          walkPhase: player.walkPhase || 0,
        };
      } else {
        const ro = others.get(ldrId);
        if (ro && ro.inited) {
          ldr = {
            wx: ro.wx,
            wz: ro.wz,
            gy: ro.gy ?? 0.08,
            yaw: ro.yaw || 0,
            isFly: !!(ro.patrol?.fl || ro.action === 'fly'),
            isMoving: Math.hypot((ro.targetX || ro.wx) - ro.wx, (ro.targetZ || ro.wz) - ro.wz) > 0.08,
            walkPhase: ro.walkPhase || 0,
          };
        }
      }
      const sayA = calcSayAlpha(o, now);
      if (ldr) {
        updateBounceFootFx(o.mesh, false, dt);
        const px = ldr.wx + Math.cos(ldr.yaw) * 0.68;
        const pz = ldr.wz - Math.sin(ldr.yaw) * 0.68;
        o.wx = px; o.wz = pz; o.gy = ldr.gy; o.yaw = ldr.yaw;
        o.mesh.visible = true;
        o.mesh.position.set(px, ldr.gy, pz);
        o.mesh.userData.shadowGroundY = getRemoteSupportY(px, pz, ldr.gy);
        o.mesh.rotation.order = 'XYZ';
        o.mesh.rotation.set(0, ldr.yaw, 0);
        const limbs = o.mesh.userData.limbs;
        o.actionTime = (o.actionTime || 0) + dt;
        if (ldr.isFly) {
          applyActionPose(limbs, 'fly', o.actionTime, { isSilhouette: false });
          applyHandHoldOverlay(limbs, 'partner', true);
        } else if (ldr.isMoving) {
          applyStridePose(limbs, ldr.walkPhase, 0.66, false);
          applyHandHoldOverlay(limbs, 'partner', false);
        } else {
          resetNeutralPose(limbs);
          applyHandHoldOverlay(limbs, 'partner', false);
        }
        const remoteIdent = buildRemoteOverheadIdent(o, '');
        projectOverhead(o.domEl, px, ldr.gy + 1.78 + (ldr.isFly ? 0.16 : 0), pz, remoteIdent, o.say, sayA, o.sign, cam, viewW, viewH, o.patrol, o.snowHp ?? 5);
      } else {
        o.mesh.visible = false;
        if (o.domEl?.wrap) o.domEl.wrap.style.display = 'none';
      }
    }

    // 本人被他人手拉手携带时 60FPS 同步位置与牵手姿态
    if (patrolCtrl && patrolCtrl.isCarried()) {
      const ldr = others.get(patrolCtrl.state.carriedById);
      if (ldr && ldr.inited) {
        const yaw = ldr.yaw || 0;
        const px = ldr.wx + Math.cos(yaw) * 0.68;
        const pz = ldr.wz - Math.sin(yaw) * 0.68;
        const py = ldr.gy ?? 0.08;
        const ldrFly = !!(ldr.patrol?.fl || ldr.action === 'fly');
        const selfSnowOn = !!(getSnowEnabled && getSnowEnabled());
        const blockedWater = !ldrFly && !selfSnowOn && (isRemoteEntryOnIce(ldr) || (isBlocked && isBlocked(px, pz, 0.14, py)));
        if (blockedWater) {
          patrolCtrl.stopCarry();
          if (rescueToDryShore) rescueToDryShore(player.position.x, player.position.z, '未开启下雪模式无法上冰滑冰，已留在岸边');
        } else {
          const ldrMov = Math.hypot((ldr.targetX || ldr.wx) - ldr.wx, (ldr.targetZ || ldr.wz) - ldr.wz) > 0.08;
          player.syncCarryTransform(px, py, pz, yaw, ldrFly, ldr.walkPhase || 0, ldrMov);
        }
      }
    }

    // Pass 2C：自由双向牵手链（最多 2 只手）60FPS 并肩对齐与跟走同步（含下雪冰面双人同雪校验：未开雪景留在岸边）
    {
      const selfHhCnt = getSelfHandCount();
      const selfSnowOn = !!(getSnowEnabled && getSnowEnabled());
      const selfOnIceNow = !!(selfSnowOn && (player.skating || (isOnFrozenIce && isOnFrozenIce(player.position.x, player.position.z, player.position.y))));
      if (selfHhCnt > 0) {
        player.handHoldSides = getSelfHandSides();
        const anchorId = handHold.moverId || handHold.anchorId || 0;
        const myIdx = handHold.chain.indexOf(myId);
        const ancIdx = handHold.chain.indexOf(anchorId);
        if (anchorId > 0 && anchorId !== myId && myIdx >= 0 && ancIdx >= 0) {
          const anc = others.get(anchorId);
          if (anc && anc.inited) {
            const offset = myIdx - ancIdx;
            const yaw = anc.yaw || 0;
            let px = anc.wx + Math.cos(yaw) * (0.68 * offset);
            let pz = anc.wz - Math.sin(yaw) * (0.68 * offset);
            const py = anc.gy ?? 0.08;
            const ancMoving = handHold.moverId === anchorId || Math.hypot((anc.targetX || anc.wx) - anc.wx, (anc.targetZ || anc.wz) - anc.wz) > 0.06;
            const ancInWaterForNonSnow = !selfSnowOn && (
              isRemoteEntryOnIce(anc) ||
              (isBlocked && isBlocked(anc.wx, anc.wz, 0.12, py))
            );
            if (ancInWaterForNonSnow) {
              // 领走方已上冰，但本机未开启下雪模式：绝不跟入水面，停留在岸边并释放牵手！
              player.handHoldFollower = false;
              if (now - handHold.lastIceReleaseAt > 600) {
                handHold.lastIceReleaseAt = now;
                if (ws && ws.readyState === 1) sendWS({ t: 'hh_release', reason: 'ice_no_snow' });
                showBanner(tr('未开启下雪模式无法上冰滑冰，已留在岸边'), 2400);
              }
              if (isBlocked && isBlocked(player.position.x, player.position.z, 0.10, player.position.y) && rescueToDryShore) {
                rescueToDryShore(player.position.x, player.position.z);
              }
            } else if (!player.hasMoveInput) {
              // 若领走方仍在岸边干地、仅 0.68m 侧向偏移碰到水缘，将本机柔顺收贴向岸侧，既不落水也不断牵手
              if (!selfSnowOn && isBlocked && isBlocked(px, pz, 0.24, py)) {
                let safeX = anc.wx, safeZ = anc.wz;
                for (let k = 1; k <= 4; k++) {
                  const t = 1 - k * 0.25;
                  const cx = anc.wx + (px - anc.wx) * t;
                  const cz = anc.wz + (pz - anc.wz) * t;
                  if (!isBlocked(cx, cz, 0.24, py)) {
                    safeX = cx; safeZ = cz;
                    break;
                  }
                }
                px = safeX;
                pz = safeZ;
              }
              player.handHoldFollower = true;
              player.syncHandHoldFollowTransform(px, py, pz, yaw, anc.walkPhase || 0, ancMoving, getSelfHandSides());
            } else {
              player.handHoldFollower = false;
            }
          }
        } else {
          player.handHoldFollower = false;
        }
      } else {
        player.handHoldSides = '';
        player.handHoldFollower = false;
      }

      // 将牵手链中的非锚点远端同伴精确并肩贴齐在锚点左右（0.68m/格，支持 2 人及 3+ 人牵手排成一列）
      const resolveRemoteChainOffset = (nodeId, targetAnchorId) => {
        if (selfHhCnt > 0 && handHold.chain.includes(nodeId) && handHold.chain.includes(targetAnchorId)) {
          return handHold.chain.indexOf(nodeId) - handHold.chain.indexOf(targetAnchorId);
        }
        // 从 nodeId 向左/右最多走 8 步求到 targetAnchorId 的有向偏移
        let curId = nodeId;
        for (let step = 1; step <= 8; step++) {
          const cur = curId === myId ? { patrol: { hl: handHold.left, hr: handHold.right } } : others.get(curId);
          const lId = cur?.patrol?.hl || 0;
          if (!lId) break;
          if (lId === targetAnchorId) return step;
          curId = lId;
        }
        curId = nodeId;
        for (let step = 1; step <= 8; step++) {
          const cur = curId === myId ? { patrol: { hl: handHold.left, hr: handHold.right } } : others.get(curId);
          const rId = cur?.patrol?.hr || 0;
          if (!rId) break;
          if (rId === targetAnchorId) return -step;
          curId = rId;
        }
        return 0;
      };

      for (const o of others.values()) {
        if (!o || !o.inited || o.vehicleCtrl || o.isPassenger) continue;
        const sides = getRemoteHandSides(o);
        if (!sides) continue;
        const ancId = (o.patrol?.hm || o.patrol?.ha || 0);
        if (!ancId || ancId === o.id) continue;
        const off = resolveRemoteChainOffset(o.id, ancId);
        if (!off) continue;
        let anc = null;
        if (ancId === myId) {
          // 若本机已滑上结冰湖面，但远端同伴未开启下雪模式：把对方留在岸边并立刻断开牵手！
          if (selfOnIceNow && !isPartnerSnowOn(o.id)) {
            if (now - handHold.lastIceReleaseAt > 600) {
              handHold.lastIceReleaseAt = now;
              if (ws && ws.readyState === 1) sendWS({ t: 'hh_release', id: o.id, reason: 'ice_no_snow' });
              showBanner(tr('对方未开启下雪模式，已留在岸边'), 2400);
            }
            continue;
          }
          anc = {
            wx: player.position.x,
            wz: player.position.z,
            gy: player.position.y,
            yaw: player.facingYaw,
            walkPhase: player.walkPhase || 0,
            isMoving: !!player.isMoving,
            isOnIce: selfOnIceNow,
          };
        } else {
          const ro = others.get(ancId);
          if (ro && ro.inited) {
            const roOnIce = isRemoteEntryOnIce(ro);
            if (roOnIce && !o.patrol?.sn) continue;
            anc = {
              wx: ro.wx,
              wz: ro.wz,
              gy: ro.gy ?? 0.08,
              yaw: ro.yaw || 0,
              walkPhase: ro.walkPhase || 0,
              isMoving: (o.patrol?.hm === ancId) || Math.hypot((ro.targetX || ro.wx) - ro.wx, (ro.targetZ || ro.wz) - ro.wz) > 0.06,
              isOnIce: roOnIce,
            };
          }
        }
        if (!anc) continue;
        const px = anc.wx + Math.cos(anc.yaw) * (0.68 * off);
        const pz = anc.wz - Math.sin(anc.yaw) * (0.68 * off);
        const py = getGroundY ? getGroundY(px, pz) : anc.gy;
        const useY = Number.isFinite(py) ? py : anc.gy;
        o.wx = px; o.wz = pz; o.gy = useY; o.yaw = anc.yaw;
        o.mesh.visible = true;
        o.mesh.position.set(px, useY, pz);
        o.mesh.rotation.order = 'XYZ';
        o.mesh.rotation.set(0, anc.yaw, 0);
        const limbs = o.mesh.userData.limbs;
        const partnerSkate = !!(anc.isOnIce && (ancId === myId ? isPartnerSnowOn(o.id) : o.patrol?.sn));
        setIceSkatesVisible(limbs, partnerSkate);
        if (partnerSkate) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'skate', o.actionTime, { isSilhouette: false });
        } else if (anc.isMoving) {
          applyStridePose(limbs, anc.walkPhase, 0.66, false);
        } else if (o.action && o.action !== 'hand_hold') {
          applyActionPose(limbs, o.action, o.actionTime || 0, { seatMode: (o.action === 'send_heart' || o.action === 'wish') ? 'world_fx' : (o.actionSeatMode || ''), isSilhouette: false });
        } else {
          resetNeutralPose(limbs);
        }
        applyHandHoldOverlay(limbs, sides, false);
        if (o.callReactTimer > 0) {
          applyCallReactOverlay(limbs, o.callReactTimer, o.callReactDur || 0.95, {
            charged: !!o.callReactCharged,
            skipRightArm: sides === 'right' || sides === 'both',
            skipLeftArm: sides === 'left' || sides === 'both',
          });
        }
        const sayA = calcSayAlpha(o, now);
        const remoteIdent = buildRemoteOverheadIdent(o, '');
        projectOverhead(o.domEl, px, useY + 1.78, pz, remoteIdent, o.say, sayA, o.sign, cam, viewW, viewH, o.patrol, o.snowHp ?? 5);
      }
    }

    // Pass 2：更新同乘远端乘客（汽车内隐藏并复用车顶气泡；单车/电车后座显示可见坐姿紧贴后座！）
    for (let pi = 0; pi < remotePassengers.length; pi++) {
      const o = remotePassengers[pi];
      const drvId = o.passengerDriverId;
      let drv = null;
      if (myId != null && drvId === myId && player.isDrivingVehicle && player.isDrivingVehicle()) {
        drv = {
          wx: player.position.x,
          wz: player.position.z,
          gy: player.position.y,
          yaw: player.facingYaw,
          steerLean: player.vehicle?.steerLean || 0,
          speedRatio: Math.min(1, (player._curSpeed || 0) / 14),
          isCar: !!player.vehicle?.isCar,
          carKind: player.vehicle?.carKind || 'sedan',
          isScooter: !!player.vehicle?.isScooter,
        };
      } else {
        const ro = others.get(drvId);
        if (ro && ro.inited && ro.vehicleCtrl) {
          drv = {
            wx: ro.wx,
            wz: ro.wz,
            gy: ro.gy ?? (getGroundY ? getGroundY(ro.wx, ro.wz) : 0.08),
            yaw: ro.yaw || 0,
            steerLean: ro.steerLean || 0,
            speedRatio: ro.speedRatio || 0,
            isCar: !!ro.vehicleCtrl.isCar,
            carKind: ro.vehicleCtrl.carKind || 'sedan',
            isScooter: !!ro.vehicleCtrl.isScooter,
          };
        }
      }
      const sayA = calcSayAlpha(o, now);
      if (drv) {
        o.wx = drv.wx;
        o.wz = drv.wz;
        o.gy = drv.gy;
        o.yaw = drv.yaw;
        if (drv.isCar) {
          o.mesh.visible = false;
          if (sayA > 0.02) {
            const headOff = getActionHeadOffset('drive_car', drv.carKind) + 0.36;
            const remoteIdent = buildRemoteOverheadIdent(o, '');
            projectOverhead(o.domEl, drv.wx, drv.gy + 1.78 + headOff, drv.wz, remoteIdent, o.say, sayA, '', cam, viewW, viewH);
          } else if (o.domEl?.wrap) {
            o.domEl.wrap.style.display = 'none';
          }
        } else {
          updateBounceFootFx(o.mesh, false, dt);
          o.mesh.visible = true;
          o.mesh.position.set(drv.wx, drv.gy, drv.wz);
          o.mesh.userData.shadowGroundY = drv.gy;
          o.mesh.rotation.order = 'YXZ';
          o.mesh.rotation.set(0, drv.yaw, drv.steerLean || 0);
          applyPillionPose(o.mesh.userData.limbs, drv.isScooter, drv.speedRatio || 0, { steerLean: drv.steerLean || 0 });
          const headOff = getActionHeadOffset(drv.isScooter ? 'ride_scooter' : 'ride_bike') + 0.34;
          const sinY = Math.sin(drv.yaw), cosY = Math.cos(drv.yaw);
          const remoteIdent = buildRemoteOverheadIdent(o, '');
          projectOverhead(o.domEl, drv.wx - sinY * 0.48, drv.gy + 1.78 + headOff, drv.wz - cosY * 0.48, remoteIdent, o.say, sayA, o.sign, cam, viewW, viewH);
        }
      } else {
        o.mesh.visible = false;
        if (o.domEl?.wrap) o.domEl.wrap.style.display = 'none';
      }
    }

    // 本人作为乘客时 60FPS 丝滑锁定跟随司机车体（司机离场/超时自动安全下车）
    if (player.isPassenger && player.isPassenger()) {
      const drv = others.get(player.vehicle.driverId);
      if (drv && drv.inited && drv.vehicleCtrl) {
        _passengerMissingSec = 0;
        const gy = drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08);
        player.syncPassengerTransform(drv.wx, gy, drv.wz, drv.yaw || 0, drv.steerLean || 0, drv.speedRatio || 0);
        if (drv.carSeatCount && drv.carSeatCount !== player.vehicle.seatCount) {
          player.vehicle.seatCount = drv.carSeatCount;
          if (typeof player.onVehicleChange === 'function') {
            try { player.onVehicleChange(player.vehicle, player.vehicle); } catch {}
          }
        }
      } else {
        _passengerMissingSec += dt;
        if (_passengerMissingSec > 0.85) {
          _passengerMissingSec = 0;
          player.exitPassengerVehicle({ notifyServer: true });
          showBanner(tr('司机已下车，你已安全下车'));
        }
      }
    } else {
      _passengerMissingSec = 0;
    }

    // 自己头顶统一渲染像素代码占位槽，以及气泡（随坐下/躺平/骑行/驾车等动作自动调整头顶高度）
    const selfSayA = calcSayAlpha(selfState, now);
    let selfSeatSuffix = '';
    let selfActId = player.getAction ? player.getAction() : '';
    let selfSeatMode = player.actionSeatMode || '';
    let hideSelfOverhead = false;
    if (player.isRiding && player.isRiding() && player.vehicle) {
      if (player.vehicle.isPassenger && player.vehicle.isCar && selfSayA <= 0.02) {
        hideSelfOverhead = true;
      }
      if (!player.vehicle.isPassenger && (player.vehicle.seatCount || 1) > 1) {
        selfSeatSuffix = ` (${player.vehicle.seatCount}/${player.vehicle.maxSeats || (player.vehicle.isCar ? 4 : 2)})`;
      }
      if (player.vehicle.isCar) {
        selfActId = 'drive_car';
        selfSeatMode = player.vehicle.carKind || 'sedan';
      } else {
        selfActId = player.vehicle.isKickScooter
          ? 'ride_kickscooter'
          : (player.vehicle.isScooter ? 'ride_scooter' : 'ride_bike');
      }
    }
    if (hideSelfOverhead && selfState.domEl?.wrap) {
      selfState.domEl.wrap.style.display = 'none';
    } else {
      const selfActHeadOff = getActionHeadOffset(selfActId, selfSeatMode);
      const isPillionSelf = !!(player.isPassenger && player.isPassenger() && !player.vehicle?.isCar);
      const pillOff = isPillionSelf ? 0.48 : 0;
      const sx = player.position.x - Math.sin(player.facingYaw) * pillOff;
      const sz = player.position.z - Math.cos(player.facingYaw) * pillOff;
      const selfSignOff = (patrolCtrl && patrolCtrl.isWalkOnly() && !(player.isRiding && player.isRiding())) ? 0.56 : 0;
      const selfIdent = {
        userId: Number(me?.id || 0),
        seed: getSelfPixelId(),
        pixelId: getSelfPixelId(),
        remark: getSelfRemark(),
        isSelf: true,
        isGuest: isGuestMode(),
        suffix: selfSeatSuffix,
      };
      projectOverhead(
        selfState.domEl,
        sx,
        player.position.y + 1.78 + selfActHeadOff + selfSignOff + (isPillionSelf ? 0.34 : 0),
        sz,
        selfIdent,
        selfState.say,
        selfSayA,
        selfState.sign,
        cam,
        viewW,
        viewH,
        patrolCtrl ? patrolCtrl.getSelfPublicBadge() : null,
        getSelfSnowHp ? getSelfSnowHp() : 5
      );
    }

    // 更新全校区通用选中玩家脚下光圈（60FPS 贴地旋转跟随，拍照/平行世界/离场自动隐藏）
    _selectRingElapsed += dt;
    const selTarget = photoModeActive ? null : getSelectedRemoteTarget();
    if (selTarget) {
      const ringScaleBase = selTarget.vehicleCtrl?.isCar ? 1.55 : 1.0;
      const pulse = ringScaleBase * (1.0 + Math.sin(_selectRingElapsed * 3.6) * 0.06);
      selectRingMesh.visible = true;
      selectRingMesh.position.set(selTarget.wx || 0, (selTarget.gy ?? 0.08) + 0.05, selTarget.wz || 0);
      selectRingMesh.rotation.y = _selectRingElapsed * 1.35;
      selectRingMesh.scale.setScalar(pulse);
    } else if (selectRingMesh.visible) {
      selectRingMesh.visible = false;
    }
    if (actionTrayOpen) {
      _duoBtnRefreshAccum += dt;
      if (_duoBtnRefreshAccum >= 0.25) {
        _duoBtnRefreshAccum = 0;
        syncActionDockUI();
      }
    } else {
      _duoBtnRefreshAccum = 0;
    }

    updateCallWaveCharge();
    updateActiveCallWaves(dt);
    updateDuoApproach(dt);
    emoteFx.update(dt, cam, player.position);
    if (nekketsuHub) nekketsuHub.update(dt);
  }

  // 虚拟广场侧栏按需拉起「无畏北航」、「热血北航」与「北京一号」（主界面顶栏不再放游戏按键）
  const loadNekketsuHubChunk = createLazyChunkLoader({
    primaryImport: () => import('../../minigames-system/brawler/buaa-nekketsu-modal.js'),
    targetPathRe: /^(?:\/chunks\/buaa-nekketsu-modal-[A-Za-z0-9_-]+\.js|\/demo3d\/nekketsu\/buaa-nekketsu-modal\.js)$/,
    devFallbackRel: '../../minigames-system/brawler/buaa-nekketsu-modal.js',
    validateModule: (mod) => typeof mod?.initBuaaNekketsuHub === 'function',
  });
  let nekketsuHub = null;
  let nekketsuLoadPromise = null;
  function ensureNekketsuHubLoaded() {
    if (nekketsuHub) return Promise.resolve(nekketsuHub);
    if (!nekketsuLoadPromise) {
      nekketsuLoadPromise = loadNekketsuHubChunk().then(({ initBuaaNekketsuHub }) => {
        if (!nekketsuHub) {
          nekketsuHub = initBuaaNekketsuHub({
            getNickname: () => tr('我'),
            getOutfit: () => ({ ...currentOutfit }),
            getNearbyPlayers: () => {
              const list = [];
              for (const o of others.values()) {
                if (!o.inited) continue;
                list.push({ id: o.id, name: (o.userId > 0 ? getFriendRemark(o.userId) : '') || '同学', dist: Math.hypot((o.wx || 0) - player.position.x, (o.wz || 0) - player.position.z) });
              }
              return list.sort((a, b) => a.dist - b.dist).slice(0, 12);
            },
            isGuest: () => isGuestMode(),
            getStorageSuffix: () => userStorageSuffix(),
            clearMovementKeys,
            showBanner,
          });
        }
        return nekketsuHub;
      }).catch((err) => {
        nekketsuLoadPromise = null;
        console.error('[NekketsuHub] lazy load failed:', err);
        throw err;
      });
    }
    return nekketsuLoadPromise;
  }
  function openNekketsuFromPlaza(modeId = 0) {
    trackFeature('game_nekketsu');
    if (modalOpen) closeModal();
    closeSettingsDropdown();
    closeLangDropdown();
    closeForumDrawer();
    const targetMode = Number.isInteger(modeId) && modeId >= 0 && modeId <= 3 ? modeId : 0;
    ensureNekketsuHubLoaded()
      .then((hub) => hub?.openLobby?.(targetMode))
      .catch((e) => {
        const touchUI = isMobileTouchUI();
        showBanner(e?.chunkNotFound
          ? (touchUI ? '页面已热更，请刷新页面后重进' : '页面已热更，请按 F5 刷新页面后重进')
          : (touchUI ? '加载「热血北航」失败，请重试或刷新页面' : '加载「热血北航」失败，请重试或按 F5 刷新页面'));
      });
  }
  let bj1Launching = false;
  function openBeijing1FromPlaza() {
    if (bj1Launching) return;
    trackFeature('game_beijing1');
    if (modalOpen) closeModal();
    closeSettingsDropdown();
    closeLangDropdown();
    const touchUI = isMobileTouchUI();
    const launchOpts = {
      storageSuffix: userStorageSuffix(),
      onClose: () => openForumDrawerSafe(),
    };
    const launchManager = (fl) => {
      if (!fl || typeof fl.open !== 'function') {
        showBanner('「北京一号」试飞引擎初始化异常，请刷新页面后重试');
        return;
      }
      // 先关闭社区并主动释放社区 WebGL 上下文，移动端空出 1 帧让系统回收显存后再拉起北京一号，根治 iOS WKWebView 闪退退回
      closeForumDrawer({ releaseGpu: true });
      const doOpen = () => {
        try {
          fl.open(null, launchOpts);
        } catch (err) {
          console.error('[Beijing1] open failed:', err);
          showBanner('启动「北京一号」失败，请刷新页面后重试');
        }
      };
      if (touchUI) {
        setTimeout(doOpen, 50);
      } else {
        doOpen();
      }
    };
    if (typeof window !== 'undefined' && (window.__beijing1Flight || window.__ensureBeijing1Flight)) {
      if (window.__beijing1Flight) {
        launchManager(window.__beijing1Flight);
      } else {
        bj1Launching = true;
        showBanner('正在加载「北京一号」试飞模拟器…');
        window.__ensureBeijing1Flight()
          .then((fl) => {
            bj1Launching = false;
            launchManager(fl);
          })
          .catch((e) => {
            bj1Launching = false;
            showBanner(e?.chunkNotFound
              ? (touchUI ? '页面已热更，请刷新页面后重进「北京一号」' : '页面已热更，请按 F5 刷新页面后重进「北京一号」')
              : `加载「北京一号」失败：${e?.message || '请刷新重试'}`);
          });
      }
    } else {
      showBanner('正在加载「北京一号」试飞模拟器…');
    }
  }
  let catMouseLaunching = false;
  function openShooterFromPlaza() {
    if (catMouseLaunching) return;
    trackFeature('game_shooter');
    const touchUI = isMobileTouchUI();
    const launchManager = (sh) => {
      if (!sh || typeof sh.openLobby !== 'function') {
        showBanner('「猫鼠北航」引擎初始化异常，请刷新页面后重试');
        return;
      }
      closeForumDrawer({ releaseGpu: true });
      const doOpen = () => {
        try {
          sh.openLobby('dorms_core');
        } catch (err) {
          console.error('[CatMouse] openLobby failed:', err);
          showBanner('启动「猫鼠北航」失败，请刷新页面后重试');
        }
      };
      if (touchUI) setTimeout(doOpen, 50);
      else doOpen();
    };
    if (typeof window !== 'undefined' && window.__ensureCampusShooter) {
      catMouseLaunching = true;
      if (!window.__campusShooter) showBanner('正在加载「猫鼠北航」游乐场…');
      window.__ensureCampusShooter()
        .then((sh) => {
          catMouseLaunching = false;
          launchManager(sh);
        })
        .catch((e) => {
          catMouseLaunching = false;
          showBanner(`加载「猫鼠北航」失败：${e?.message || '请刷新重试'}`);
        });
    } else if (typeof window !== 'undefined' && window.__campusShooter) {
      launchManager(window.__campusShooter);
    } else {
      showBanner('正在加载「猫鼠北航」游乐场…');
    }
  }

  onLangChange(() => {
    syncLangUI();
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    syncOnlineCountUI(onlineCount, lastOnlineConn);
    syncXiaoxiaoSubtitle();
    syncActionDockUI();
    syncBottomDockContainer();
    syncFriendsSubTabUI();
    renderCampusChatHistory(false);
    _lastHudDotsKey = '';
    syncPatrolStatusHud();
    renderUnifiedBanner(true);
    requestAnimationFrame(() => layoutDockGuideBubbles());
  });

  // 启动时查询服务器会话：若已登录则自动恢复玩家账号、专属语言偏好、专属本地设置、上次下线位置与视角、以及云端 3D 穿搭；未登录则为纯游客模式
  api('/api/me')
    .then(async (r) => {
      apiAvailable = true;
      if (r && r.captcha) setAliyunCaptchaConfig(r.captcha);
      if (r && r.user) {
        hasServerSession = true;
        me = { ...r.user };
        syncFriendRemarksFromObj(me.friendRemarks);
        applyAccountLang(me);
        syncProfileBtnTip();
        syncChatInputPlaceholder();
        loadAuthenticatedLocalState();
        restoreAuthenticatedPlayerState(me);
        await syncServerSkin(me);
        nekketsuHub?.syncAuthState?.();
        refreshFriendsState();
        fetchMyBugReports({ silent: true });
      } else {
        hasServerSession = false;
        me = { ...GUEST_ME };
        syncProfileBtnTip();
        syncChatInputPlaceholder();
        resetGuestLocalState();
        nekketsuHub?.syncAuthState?.();
        fetchMyBugReports({ silent: true });
      }
    })
    .catch(() => {
      apiAvailable = false;
    });
  initCampusAnalytics();
  connectWS();

  function toggleProjection() {
    if (!setProjection) return;
    const cur = getProjection ? getProjection() : settings.projection;
    const next = cur === 'ortho' ? 'persp' : 'ortho';
    settings.projection = next;
    saveSettings();
    setProjection(next, false);
  }

  const _isLocalDevUi = typeof window !== 'undefined' && (window.location?.hostname === '127.0.0.1' || window.location?.hostname === 'localhost');
  if (_isLocalDevUi) {
    window.__campusFriends = {
      openProfile: (tab = 'info') => showProfile({ tab }),
      openUserProfile: (uid) => showUserProfile(uid),
      openFriendsPanel,
      closeFriendsPanel,
      toggleFriendsPanel,
      refreshFriends: refreshFriendsState,
      recordPlayerInteraction,
      openFriendRemarkModal,
      getInteractionTracker: () => Object.fromEntries(loadInteractFriendTracker()),
      getState: () => ({ ...friendsState, panelOpen: isFriendsPanelOpen() }),
    };
    window.__campusBlades = {
      open: (id, opts) => {
        if (id === 'profile') return showProfile(opts);
        if (id === 'friends') return openFriendsPanel(opts);
        if (id === 'community') return openForumDrawerSafe({ mode: 'study' });
        return openBlade(id, opts);
      },
      close: (id) => (id === 'community' ? closeForumDrawer() : closeBlade(id)),
      toggle: (id) => {
        if (id === 'community') return isForumOpen() ? closeForumDrawer() : openForumDrawerSafe({ mode: 'study' });
        if (isBladeOpen(id)) closeBlade(id);
        else window.__campusBlades.open(id);
      },
      closeAll: () => closeAllBlades(),
      getOpen: () => [...openBlades],
      getMax: () => getMaxVisibleBlades(),
    };
  }

  initTouchLayoutSystem();

  return {
    update,
    showBanner,
    toggleProjection,
    syncViewModeSetting: (mode) => {
      const next = (mode === 'fp' || mode === 'first_person') ? 'fp' : 'free';
      settings.viewMode = next;
      saveSettings();
      syncCamPillsUI();
    },
    syncCamPillsUI,
    setPhotoMode,
    isPhotoMode: () => photoModeActive,
    isUIOpen: () => modalOpen || isBladeBlockingCampus() || isXiaoxiaoOpen() || isForumOpen() || isTouchLayoutEditorOpen() || !!(nekketsuHub && nekketsuHub.isOpen()),
    isCommunityOpen: () => isForumOpen(),
    openCommunity: () => openForumDrawerSafe(),
    getRemotePlayers: () => online.getRemoteList(),
    openSettings: () => showSettings(false),
    openProfile: (opts) => showProfile(opts),
    openOutfit: () => showOutfit(),
    openUserProfile: (uid) => showUserProfile(uid),
    openFriendsPanel,
    closeFriendsPanel,
    toggleFriendsPanel,
    openChat: () => setChatOpen(true),
    closeChat: () => setChatOpen(false),
    triggerAction: triggerCharacterAction,
    triggerActionByIndex,
    toggleActionTray: () => setActionTrayOpen(!actionTrayOpen),
    isLoggedIn: () => !!hasServerSession,
    getMe: () => (hasServerSession && me ? { id: me.id, name: '', pixelId: getSelfPixelId(), pixelCodeSeed: getSelfPixelId(), vstatus: me.v || me.vstatus || 'none' } : null),
    setParallelWorldMode,
    setActiveCampus,
    persistStateNow: (force = true) => persistPlayerState(force, false),
    findNearbyJoinableVehicle,
    findNearbyOtherParkedPatrolBike,
    requestJoinVehicle,
    requestBenchSeatJoin,
    requestBenchSeatLeave,
    isBenchSeatOccupiedByRemote,
    getMyOnlineId: () => myId,
    isHoldingHands: () => getSelfHandCount() > 0,
    releaseHands: (id = 0) => releaseHands(id),
    getSmokeSmellSources: () => _smokeSmellSources,
    patrol: patrolCtrl,
    isVerifiedBuaa: isVerifiedBuaaNow,
    findRemotePlayerAtScreen,
    openRemoteProfile,
    tryPickRemotePlayer,
    selectRemoteTarget,
    clearSelectedRemoteTarget,
    getSelectedRemoteTarget,
    isRemoteSelected,
    syncActionButtons: () => { syncPatrolActionButtons(); syncActionDockUI(); },
    closePlayerContextMenu,
    isOnline: () => !!(ws && ws.readyState === 1),
    hasActiveRemoteMotion: () => {
      if (parallelWorldMode || !others.size) return false;
      const now = performance.now();
      if (lastRemoteActiveAnimMs && (now - lastRemoteActiveAnimMs) < 950) return true;
      for (const o of others.values()) {
        if (!o || !o.inited || !o.mesh?.visible) continue;
        if (o.jumpSimActive || o.flipActive || o.doubleJumpFxTimer > 0 || o.skateSpinTimer > 0 || o.landSquash > 0) {
          return true;
        }
      }
      return false;
    },
    notifySnowModeChanged: (on) => {
      const snowOn = !!on;
      lastSentKey = '';
      if (ws && ws.readyState === 1) {
        sendWS({ t: 'snow_mode', on: snowOn ? 1 : 0 });
        sendPos(false);
      }
      if (!snowOn && getSelfHandCount() > 0) {
        const anyPartnerOnIce = handHold.chain.some((cid) => cid !== myId && isRemoteEntryOnIce(others.get(cid)));
        if (anyPartnerOnIce) {
          player.handHoldFollower = false;
          if (ws && ws.readyState === 1) sendWS({ t: 'hh_release', reason: 'ice_no_snow' });
          showBanner(tr('未开启下雪模式无法上冰滑冰，已留在岸边'), 2400);
        }
      }
    },
    sendSnowman: (spec) => sendWS({ t: 'snow', k: 'man', ...spec }),
    sendSnowmanDeco: (spec) => sendWS({ t: 'snow', k: 'deco', ...spec }),
    sendSnowShovel: (spec) => sendWS({ t: 'snow', k: 'shovel', ...spec }),
    sendSnowCraft: () => {
      if (ws && ws.readyState === 1 && myId) {
        pendingSnowCraft = false;
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'craft' });
        return true;
      }
      pendingSnowCraft = true;
      wakeWS();
      return false;
    },
    sendSnowballThrow: (spec) => {
      if (ws && ws.readyState === 1) {
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'throw', ...spec });
        return true;
      }
      return false;
    },
    openViolationReportModal,
    openTouchLayoutEditor: () => openTouchLayoutEditor({ showBanner }),
  };
}
