import * as THREE from '../../../vendor/three/build/three.module.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';
import {
  createDisposalBag,
  batchStaticSubtree,
  addDioramaBaseSlab,
  addContactAOStrip,
  addSoftShadowPad,
  addWarmGlowHalo,
  addWindowSunbeam,
  makeWallTexture,
  makeWoodPlankTex,
  makeHerringboneTex,
  makeFabricTex,
} from './community-templates.js';
import { getDefaultStyleForTheme } from './study-catalog.js';

/**
 * CampusSuite 3D 沉浸式温馨自习室空间构建器（4 套差异化高氛围风格 + 学习主导分区 + 独立静音水吧区）
 * - 公共自习室（12 学习座 + 拐角静音水吧区）：
 *   * 主学习区（约 80% 面积）：4 组半包围木格静音双人卡座（8 座，内置上层暖光灯带书格 + 独立台灯与暖光斑 + 便利贴挡板）
 *     + 西窗落地全景吧台阅读长桌（4 座）+ 满墙发光拱形/实木书柜 + 软木目标墙与复古挂钟
 *   * 拐角静音茶水吧（约 20% 面积，实木竖格栅与磨砂玻璃半隔断柔和区隔）：冷热直饮水机 + 双头咖啡机/手冲壶 + 茶罐杯架 + 玻璃甜品罩 + 2 把短休高脚吧凳
 * - 4 套差异化真实氛围风格（全场景共享纹理缓存 + 顶点色静态合批，单室低 Draw Calls）：
 *   1) warm_library   · 暖木书咖（胡桃木人字拼 + 暖奶灰泥 + 暖串灯 + 琥珀台灯）
 *   2) midnight_focus · 深夜台灯（深胡桃木 + 墨绿吸音护墙 + 星空夜窗 + 复古绿罩银行家台灯高对比暖光）
 *   3) nordic_sunlight· 森光木屋（北欧白桦木 + 浅豆绿灰泥 + 垂吊常春藤 + 清新午后斜阳）
 *   4) japanese_zen   · 和风书斋（温润榻榻米木地 + 障子暖光格栅 + 和纸壁灯 + 禅意茶水角）
 */

const BOOK_PALETTE = [0xd66b58, 0x4c8bb8, 0xe0aa4c, 0x5c9f76, 0x8e72b8, 0xcf8258, 0x548498, 0xc4748c];

const STYLE_PRESETS = {
  warm_library: {
    id: 'warm_library',
    label: '暖木书咖',
    floorMode: 'herringbone',
    floorHex: 0xc29060,
    wallTexKind: 'warm_wood',
    wallHex: 0xece0cc,
    wainscotHex: 0x8a5e3b,
    trimHex: 0x5d3d26,
    slatHex: 0xaa784c,
    deskTopHex: 0xd2a878,
    deskFrameHex: 0x61422c,
    carrelWallHex: 0xb68658,
    chairWoodHex: 0xb48454,
    chairCushHex: 0x62806e,
    rugHex: 0xdccab2,
    curtainHex: 0xf2e4cc,
    lampShadeHex: 0xf7dca8,
    lampEmissiveHex: 0xffc05c,
    lampHaloHex: 0xffca68,
    lampHaloOp: 0.44,
    sconceHaloOp: 0.46,
    ledStripHex: 0xffe4a8,
    ledEmissiveHex: 0xffb84d,
    winSkyMode: 'golden',
    sunbeamHex: 0xffdc96,
    sunbeamOp: 0.32,
    hasFairyLights: true,
    hasShojiBacklight: false,
    hasHangingIvy: true,
    barCounterHex: 0x8a5d3a,
    barTopHex: 0xf2eadc,
    barSignTitle: '静音茶水吧 · 免费热饮',
    boardBgA: '#3e3026',
    boardBgB: '#4f3d30',
    boardStyle: 'cork_warm',
    accentHex: 0xe49a4c,
    lightingMood: {
      bg: 0x10131a,
      sunColor: 0xffdfa8,
      sunInt: 1.48,
      sunDir: [112, 118, 56],
      hemiSky: 0xffe8c8,
      hemiGnd: 0x8b6748,
      hemiInt: 0.72,
      rimInt: 0.24,
      glowColor: 0xffba5c,
      glowInt: 1.55,
      exp: 1.04,
      pixelMood: 'sunset',
    },
  },
  midnight_focus: {
    id: 'midnight_focus',
    label: '深夜台灯',
    floorMode: 'planks',
    floorHex: 0x7e583b,
    wallTexKind: 'sage_plaster',
    wallHex: 0x324741,
    wainscotHex: 0x523624,
    trimHex: 0x3b2618,
    slatHex: 0x6c4830,
    deskTopHex: 0xab7d52,
    deskFrameHex: 0x3e2a1d,
    carrelWallHex: 0x745036,
    chairWoodHex: 0x8c6240,
    chairCushHex: 0x365b4c,
    rugHex: 0x485652,
    curtainHex: 0x5c6864,
    lampShadeHex: 0x2e7d54, // 经典图书馆复古绿罩银行家台灯！
    lampEmissiveHex: 0x48b878,
    lampHaloHex: 0xffb242,
    lampHaloOp: 0.62,
    sconceHaloOp: 0.60,
    ledStripHex: 0xffda94,
    ledEmissiveHex: 0xffaa38,
    winSkyMode: 'midnight',
    sunbeamHex: 0x7ca6e8,
    sunbeamOp: 0.22,
    hasFairyLights: true,
    hasShojiBacklight: false,
    hasHangingIvy: false,
    barCounterHex: 0x4e3422,
    barTopHex: 0xdccbb4,
    barSignTitle: '深夜续命水吧 · 轻声取水',
    boardBgA: '#1d2e2a',
    boardBgB: '#253c36',
    boardStyle: 'slate_dark',
    accentHex: 0xf0a642,
    lightingMood: {
      bg: 0x060b14,
      sunColor: 0x7ca0dc,
      sunInt: 0.56,
      sunDir: [86, 120, 48],
      hemiSky: 0x344968,
      hemiGnd: 0x463120,
      hemiInt: 0.52,
      rimInt: 0.18,
      glowColor: 0xffac42,
      glowInt: 2.15,
      exp: 1.02,
      pixelMood: 'night',
    },
  },
  nordic_sunlight: {
    id: 'nordic_sunlight',
    label: '森光木屋',
    floorMode: 'planks',
    floorHex: 0xd8c19e,
    wallTexKind: 'sage_plaster',
    wallHex: 0xe3eadc,
    wainscotHex: 0xc2a47c,
    trimHex: 0x7e6648,
    slatHex: 0xcab08a,
    deskTopHex: 0xe4d0b0,
    deskFrameHex: 0x866d50,
    carrelWallHex: 0xcab08a,
    chairWoodHex: 0xc9ae86,
    chairCushHex: 0x6f9e7a,
    rugHex: 0xe8e0cf,
    curtainHex: 0xf7f4ea,
    lampShadeHex: 0xf8ebd0,
    lampEmissiveHex: 0xffd280,
    lampHaloHex: 0xffda88,
    lampHaloOp: 0.36,
    sconceHaloOp: 0.38,
    ledStripHex: 0xfff0c8,
    ledEmissiveHex: 0xffcc72,
    winSkyMode: 'garden',
    sunbeamHex: 0xffe8a8,
    sunbeamOp: 0.36,
    hasFairyLights: true,
    hasShojiBacklight: false,
    hasHangingIvy: true,
    barCounterHex: 0xb69870,
    barTopHex: 0xf6f3ea,
    barSignTitle: '森系茶水角 · 花果冷泡',
    boardBgA: '#355246',
    boardBgB: '#3f6254',
    boardStyle: 'sage_board',
    accentHex: 0x58b484,
    lightingMood: {
      bg: 0x0d1a22,
      sunColor: 0xfff0cc,
      sunInt: 1.72,
      sunDir: [118, 128, 54],
      hemiSky: 0xf0f8ec,
      hemiGnd: 0x9aa884,
      hemiInt: 0.84,
      rimInt: 0.28,
      glowColor: 0xffd488,
      glowInt: 1.18,
      exp: 1.05,
      pixelMood: 'day',
    },
  },
  japanese_zen: {
    id: 'japanese_zen',
    label: '和风书斋',
    floorMode: 'herringbone',
    floorHex: 0xc4ae7e,
    wallTexKind: 'sandstone',
    wallHex: 0xebe1cc,
    wainscotHex: 0x9c764e,
    trimHex: 0x5a402a,
    slatHex: 0xb08456,
    deskTopHex: 0xd4b282,
    deskFrameHex: 0x64472e,
    carrelWallHex: 0xb2885c,
    chairWoodHex: 0xb08456,
    chairCushHex: 0x8a6a4c,
    rugHex: 0xd8c8a0,
    curtainHex: 0xf4e9d2,
    lampShadeHex: 0xfae4bc,
    lampEmissiveHex: 0xffc468,
    lampHaloHex: 0xffc668,
    lampHaloOp: 0.48,
    sconceHaloOp: 0.50,
    ledStripHex: 0xffe4aa,
    ledEmissiveHex: 0xffbe58,
    winSkyMode: 'zen_dusk',
    sunbeamHex: 0xffce84,
    sunbeamOp: 0.30,
    hasFairyLights: false,
    hasShojiBacklight: true,
    hasHangingIvy: false,
    barCounterHex: 0x8e6640,
    barTopHex: 0xefe5d2,
    barSignTitle: '静心茶水角 · 温茗续杯',
    boardBgA: '#4a3a2c',
    boardBgB: '#5c4836',
    boardStyle: 'cork_warm',
    accentHex: 0xd88c52,
    lightingMood: {
      bg: 0x0e1218,
      sunColor: 0xffd292,
      sunInt: 1.24,
      sunDir: [106, 110, 58],
      hemiSky: 0xffe2ba,
      hemiGnd: 0x76583e,
      hemiInt: 0.66,
      rimInt: 0.22,
      glowColor: 0xffb854,
      glowInt: 1.72,
      exp: 1.03,
      pixelMood: 'sunset',
    },
  },
};

const _skyTexCache = new Map();
function getStudyWindowViewTex(mode = 'golden') {
  if (_skyTexCache.has(mode) || typeof document === 'undefined') return _skyTexCache.get(mode) || null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');

  if (mode === 'midnight') {
    // 深夜星空 + 弯月 + 远处校园教学楼温暖亮窗剪影
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0.0, '#0f1c36');
    sky.addColorStop(0.55, '#1d3156');
    sky.addColorStop(0.85, '#2b3e5e');
    sky.addColorStop(1.0, '#182436');
    g.fillStyle = sky;
    g.fillRect(0, 0, 128, 128);
    // 柔和星点
    g.fillStyle = 'rgba(255, 248, 220, 0.85)';
    for (const [sx, sy, sr] of [[18, 20, 1.4], [44, 14, 1.1], [68, 28, 1.5], [104, 18, 1.3], [86, 46, 1.0], [28, 52, 1.2], [54, 42, 0.9]]) {
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }
    // 暖月光晕
    const mg = g.createRadialGradient(94, 30, 3, 94, 30, 22);
    mg.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
    mg.addColorStop(0.4, 'rgba(255, 222, 150, 0.35)');
    mg.addColorStop(1, 'rgba(255, 220, 150, 0)');
    g.fillStyle = mg;
    g.beginPath(); g.arc(94, 30, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff3cf';
    g.beginPath(); g.arc(94, 30, 7.5, 0, Math.PI * 2); g.fill();
    // 远处建筑剪影与温暖亮窗
    g.fillStyle = '#121d2e';
    g.fillRect(8, 76, 46, 52);
    g.fillRect(68, 66, 52, 62);
    g.fillStyle = 'rgba(255, 204, 112, 0.85)';
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 4; k++) {
        if ((r + k) % 3 !== 1) g.fillRect(14 + k * 9, 84 + r * 11, 5, 6);
        if ((r * 2 + k) % 3 !== 0) g.fillRect(74 + k * 10, 74 + r * 12, 6, 7);
      }
    }
  } else if (mode === 'garden') {
    // 森系清晨阳光 + 绿叶花枝窗景
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0.0, '#9ad0ea');
    sky.addColorStop(0.55, '#dcf0f6');
    sky.addColorStop(0.84, '#f6f2dc');
    sky.addColorStop(1.0, '#b8d4a4');
    g.fillStyle = sky;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,254,248,0.78)';
    for (const [cx, cy, r] of [[30, 30, 15], [46, 26, 18], [62, 32, 13], [102, 40, 14]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(104, 162, 102, 0.72)';
    for (const [cx, cy, r] of [[12, 102, 28], [42, 108, 24], [84, 104, 28], [116, 98, 25]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(246, 176, 194, 0.72)';
    for (const [cx, cy, r] of [[24, 92, 6], [96, 86, 7], [108, 94, 5]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
  } else if (mode === 'zen_dusk') {
    // 和风暮色金霞 + 疏影竹叶
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0.0, '#6a7898');
    sky.addColorStop(0.48, '#d49a74');
    sky.addColorStop(0.82, '#f5d29c');
    sky.addColorStop(1.0, '#b48c64');
    g.fillStyle = sky;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(66, 82, 62, 0.65)';
    g.lineWidth = 3;
    for (const bx of [22, 36, 98, 110]) {
      g.beginPath(); g.moveTo(bx, 128); g.lineTo(bx + 6, 48); g.stroke();
    }
    g.fillStyle = 'rgba(72, 94, 68, 0.58)';
    for (const [lx, ly] of [[28, 66], [42, 74], [96, 60], [112, 76], [24, 92], [104, 88]]) {
      g.beginPath(); g.ellipse(lx, ly, 12, 4, -0.35, 0, Math.PI * 2); g.fill();
    }
  } else {
    // golden：暖阳午后金霞 + 校园银杏与绿树剪影（暖木书咖默认窗景！）
    const sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0.0, '#88b8dc');
    sky.addColorStop(0.48, '#e6d8c0');
    sky.addColorStop(0.78, '#f8dc9c');
    sky.addColorStop(1.0, '#d8b468');
    g.fillStyle = sky;
    g.fillRect(0, 0, 128, 128);
    const sun = g.createRadialGradient(96, 48, 4, 96, 48, 34);
    sun.addColorStop(0, 'rgba(255, 250, 224, 0.96)');
    sun.addColorStop(0.45, 'rgba(255, 220, 142, 0.45)');
    sun.addColorStop(1, 'rgba(255, 210, 130, 0)');
    g.fillStyle = sun;
    g.beginPath(); g.arc(96, 48, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(222, 168, 66, 0.72)';
    for (const [cx, cy, r] of [[18, 104, 24], [52, 110, 20], [108, 102, 24]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(104, 146, 92, 0.65)';
    for (const [cx, cy, r] of [[34, 112, 18], [80, 108, 22]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.userData._sharedCached = true;
  _skyTexCache.set(mode, tex);
  return tex;
}

function makeGoalBoardTexture(bag, title, subtitle, st) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 512, 192);
  bg.addColorStop(0, st.boardBgA);
  bg.addColorStop(0.55, st.boardBgB);
  bg.addColorStop(1, st.boardBgA);
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 192);

  // 柔和软木/木纹肌理斑点
  g.fillStyle = 'rgba(255, 240, 210, 0.045)';
  for (let i = 0; i < 48; i++) {
    const px = ((i * 97 + 19) % 480) + 16;
    const py = ((i * 53 + 11) % 160) + 16;
    g.fillRect(px, py, 14, 4);
  }
  g.strokeStyle = 'rgba(255, 232, 188, 0.24)';
  g.lineWidth = 3;
  g.strokeRect(12, 12, 488, 168);

  const accCss = '#' + st.accentHex.toString(16).padStart(6, '0');
  g.fillStyle = accCss;
  g.fillRect(28, 28, 10, 44);

  g.fillStyle = '#fbf5e8';
  g.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
  g.textBaseline = 'middle';
  g.fillText(title, 50, 48);

  g.fillStyle = 'rgba(244, 232, 208, 0.84)';
  g.font = '18px "Microsoft YaHei", "PingFang SC", sans-serif';
  g.fillText(subtitle, 50, 96);

  // 右下侧 3 张温馨彩色便利贴打卡卡片（营造真实精品自习室氛围！）
  const notes = [
    { x: 356, y: 112, w: 42, h: 46, bg: '#f8e39c', txt: '番茄' },
    { x: 404, y: 116, w: 42, h: 46, bg: '#f6c8b6', txt: '上岸' },
    { x: 452, y: 110, w: 42, h: 46, bg: '#bfe4cc', txt: '加油' },
  ];
  notes.forEach((n) => {
    g.fillStyle = n.bg;
    g.fillRect(n.x, n.y, n.w, n.h);
    g.fillStyle = '#c85844';
    g.beginPath(); g.arc(n.x + n.w * 0.5, n.y + 6, 3.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a2e24';
    g.font = 'bold 13px "Microsoft YaHei", sans-serif';
    g.fillText(n.txt, n.x + 8, n.y + 28);
  });

  g.fillStyle = 'rgba(255, 220, 146, 0.94)';
  g.font = 'bold 17px "Microsoft YaHei", "PingFang SC", sans-serif';
  g.fillText(`🍅 ${st.label} · 静音专注 · 拐角免费水吧`, 50, 148);

  const tex = bag.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterBarSignTex(bag, text, st) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = st.id === 'midnight_focus' ? '#251a14' : '#3a2a1e';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#f2c878';
  g.lineWidth = 4;
  g.strokeRect(5, 5, 246, 54);
  g.fillStyle = '#ffebbc';
  g.font = 'bold 20px "Microsoft YaHei", "PingFang SC", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`☕ ${text}`, 128, 33);
  const tex = bag.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addPottedPlant(group, bag, x, y, z, scale = 1.0, variant = 0) {
  const pg = new THREE.Group();
  pg.position.set(x, y, z);
  const potM = bag.mat(variant % 2 ? 0xc27652 : 0xd8cab2, { roughness: 0.85 });
  const rimM = bag.mat(variant % 2 ? 0xa86240 : 0xc2b298, { roughness: 0.84 });
  const soilM = bag.mat(0x4e392a, { roughness: 0.94 });
  const stemM = bag.mat(0x5a4432, { roughness: 0.9 });
  const leafA = bag.mat(0x50945c, { roughness: 0.84 });
  const leafB = bag.mat(0x6ab26e, { roughness: 0.82 });
  const bloomM = bag.mat(variant % 2 ? 0xf2a2bc : 0xf4d268, { roughness: 0.82 });

  bag.cyl(pg, 0.21 * scale, 0.16 * scale, 0.34 * scale, 8, potM, 0, 0.17 * scale, 0);
  bag.cyl(pg, 0.24 * scale, 0.22 * scale, 0.06 * scale, 8, rimM, 0, 0.35 * scale, 0);
  bag.cyl(pg, 0.19 * scale, 0.19 * scale, 0.04 * scale, 8, soilM, 0, 0.36 * scale, 0, 0, 0, 0, false, true);
  bag.cyl(pg, 0.04 * scale, 0.05 * scale, 0.42 * scale, 6, stemM, 0, 0.56 * scale, 0);
  const g1 = bag.trackGeo(new THREE.IcosahedronGeometry(0.30 * scale, 1));
  const m1 = new THREE.Mesh(g1, leafA);
  m1.position.set(0, 0.88 * scale, 0);
  m1.scale.set(1.06, 0.86, 1.06);
  m1.castShadow = true;
  m1.receiveShadow = false;
  pg.add(m1);
  const g2 = bag.trackGeo(new THREE.IcosahedronGeometry(0.22 * scale, 1));
  const m2 = new THREE.Mesh(g2, leafB);
  m2.position.set(0.08 * scale, 1.12 * scale, -0.05 * scale);
  m2.castShadow = true;
  m2.receiveShadow = false;
  pg.add(m2);
  bag.box(pg, 0.065 * scale, 0.065 * scale, 0.065 * scale, bloomM, -0.10 * scale, 1.05 * scale, 0.14 * scale, 0.3, 0.4, 0, false, false);
  if (scale >= 0.7) {
    addSoftShadowPad(pg, bag, 0.68 * scale, 0.68 * scale, 0, 0.008, 0, 0.22);
  }
  group.add(pg);
}

// 氛围暖光串灯（沿着北墙与西墙柔和垂挂，共享暖光材质，零额外 Draw Call！）
function addFairyStringLights(group, bag, st, ledM, x0, z0, x1, z1, yTop, count, sag = 0.26) {
  const wireM = bag.mat(st.trimHex, { roughness: 0.84 });
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const rotY = Math.atan2(-dz, dx);
  bag.box(group, len, 0.018, 0.018, wireM, (x0 + x1) * 0.5, yTop - sag * 0.35, (z0 + z1) * 0.5, 0, rotY, 0, false, false);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const bx = x0 + dx * t;
    const bz = z0 + dz * t;
    const arc = Math.sin(t * Math.PI) * sag;
    const by = yTop - arc;
    bag.cyl(group, 0.032, 0.026, 0.07, 6, ledM, bx, by - 0.04, bz, 0, 0, 0, false, false);
    if (i % 2 === 0) {
      addWarmGlowHalo(group, bag, 0.68, 0.68, bx, by - 0.04, bz, {
        rotY: Math.abs(dx) > Math.abs(dz) ? 0 : Math.PI / 2,
        opacity: st.lampHaloOp,
        color: st.lampHaloHex,
      });
    }
  }
}

// 垂吊常春藤绿意小簇（装饰书架顶/隔断顶，增加森系温馨呼吸感）
function addTrailingIvy(group, bag, x, y, z, dropZ = 0.14) {
  const leafA = bag.mat(0x4f925a, { roughness: 0.85 });
  const leafB = bag.mat(0x68ae6c, { roughness: 0.84 });
  const ico = bag.trackGeo(new THREE.IcosahedronGeometry(0.11, 1));
  const offsets = [
    [0, 0.06, 0, 1.15, leafA],
    [-0.14, 0.02, dropZ * 0.5, 0.9, leafB],
    [0.14, -0.02, dropZ * 0.6, 0.88, leafA],
    [0.04, -0.18, dropZ, 0.76, leafB],
    [-0.08, -0.32, dropZ * 1.1, 0.65, leafA],
  ];
  for (const [ox, oy, oz, sc, mat] of offsets) {
    const m = new THREE.Mesh(ico, mat);
    m.position.set(x + ox, y + oy, z + oz);
    m.scale.setScalar(sc);
    m.receiveShadow = false;
    group.add(m);
  }
}

// 发光实木书架（每层内置暖光隐形 LED 灯带 + 精装彩书 + 装饰摆件 + 垂吊绿萝）
function addIlluminatedBookshelf(group, bag, st, woodM, ledM, x, y, z, rotY = 0, seed = 1, width = 1.72) {
  const sg = new THREE.Group();
  sg.position.set(x, y, z);
  sg.rotation.y = rotY;
  const trimM = bag.mat(st.trimHex, { roughness: 0.84 });
  const backM = bag.mat(st.id === 'midnight_focus' ? 0x261c16 : 0x5d412c, { roughness: 0.88 });
  const brassM = bag.mat(0xd8ae58, { roughness: 0.44, metalness: 0.28 });

  const W = width;
  const H = 2.04;
  const D = 0.40;
  bag.box(sg, W, H, 0.04, backM, 0, H * 0.5, -D * 0.5 + 0.02);
  bag.box(sg, 0.07, H, D, woodM, -W * 0.5 + 0.035, H * 0.5, 0);
  bag.box(sg, 0.07, H, D, woodM,  W * 0.5 - 0.035, H * 0.5, 0);
  bag.box(sg, W + 0.10, 0.07, D + 0.06, trimM, 0, H + 0.025, 0.01);
  bag.box(sg, W + 0.05, 0.09, D + 0.02, trimM, 0, 0.045, 0);

  const shelfYs = [0.10, 0.58, 1.06, 1.54, H - 0.03];
  for (let si = 0; si < shelfYs.length; si++) {
    const sy = shelfYs[si];
    bag.box(sg, W - 0.06, 0.045, D - 0.02, woodM, 0, sy, 0, 0, 0, 0, false, true);
    // 上方 3 层嵌入温暖隐形灯带，瞬间拉满高端书店氛围！
    if (si >= 2) {
      bag.box(sg, W - 0.18, 0.016, 0.028, ledM, 0, sy - 0.028, D * 0.26, 0, 0, 0, false, false);
    }
  }
  addWarmGlowHalo(sg, bag, W * 0.84, 1.25, 0, 1.18, D * 0.5 + 0.04, {
    opacity: st.lampHaloOp,
    color: st.lampHaloHex,
  });

  for (let row = 0; row < 4; row++) {
    const baseY = shelfYs[row] + 0.023;
    let cx = -W * 0.5 + 0.14;
    let idx = seed * 7 + row * 11;
    while (cx < W * 0.5 - 0.20) {
      if (row === 2 && Math.abs(cx) < 0.14) {
        bag.cyl(sg, 0.075, 0.065, 0.15, 8, brassM, cx + 0.07, baseY + 0.075, 0.02, 0, 0, 0, false, true);
        cx += 0.24;
        idx++;
        continue;
      }
      const bw = 0.068 + ((idx * 13) % 4) * 0.014;
      const bh = 0.24 + ((idx * 17) % 5) * 0.026;
      const bm = bag.mat(BOOK_PALETTE[idx % BOOK_PALETTE.length], { roughness: 0.82 });
      const tilt = (idx % 9 === 0 && cx > W * 0.18) ? -0.15 : 0;
      bag.box(sg, bw, bh, 0.23, bm, cx + bw * 0.5, baseY + bh * 0.5, 0.02, 0, 0, tilt, false, true);
      cx += bw + 0.018;
      idx++;
    }
  }
  if (st.hasHangingIvy) {
    addTrailingIvy(sg, bag, W * 0.28, H + 0.06, D * 0.35, 0.14);
  }
  addSoftShadowPad(sg, bag, W + 0.30, D + 0.38, 0, 0.009, 0.08, 0.22);
  group.add(sg);
}

// 精致桌面护眼台灯 + 强暖光斑 + 精装笔记/书签/笔筒/马克杯（支持复古绿罩/暖黄罩/和纸灯）
function addDeskLampAndProps(parent, bag, st, ledM, lx, topY, lz, seed = 0, facingSign = 1) {
  const baseM = bag.mat(0x3a3634, { roughness: 0.84 });
  const brassM = bag.mat(0xdab05a, { roughness: 0.44, metalness: 0.28 });
  const shadeM = bag.mat(st.lampShadeHex, { roughness: 0.48, emissive: st.lampEmissiveHex, emissiveIntensity: st.id === 'midnight_focus' ? 0.65 : 0.48 });
  const paperM = bag.mat(0xf8f4e8, { roughness: 0.86 });
  const coverM = bag.mat(BOOK_PALETTE[seed % BOOK_PALETTE.length], { roughness: 0.86 });
  const ribbonM = bag.mat(0xd85c48, { roughness: 0.86 });
  const mugM = bag.mat(seed % 2 === 0 ? 0xf2ede2 : 0xeab870, { roughness: 0.86 });

  const lampX = lx - 0.36 * facingSign;
  const lampZ = lz - 0.18 * facingSign;
  bag.cyl(parent, 0.075, 0.088, 0.028, 8, baseM, lampX, topY + 0.014, lampZ, 0, 0, 0, false, true);
  bag.cyl(parent, 0.015, 0.018, 0.29, 6, brassM, lampX, topY + 0.16, lampZ, 0, 0, 0, false, true);
  if (st.id === 'midnight_focus') {
    // 标志性复古绿罩银行家台灯横弧罩！
    bag.box(parent, 0.22, 0.09, 0.12, shadeM, lampX + 0.04 * facingSign, topY + 0.32, lampZ + 0.04 * facingSign, 0, 0.15, 0, false, false);
  } else if (st.id === 'japanese_zen') {
    // 和风暖纸柱台灯
    bag.cyl(parent, 0.075, 0.075, 0.22, 8, shadeM, lampX + 0.02 * facingSign, topY + 0.22, lampZ + 0.02 * facingSign, 0, 0, 0, false, false);
  } else {
    bag.cyl(parent, 0.062, 0.118, 0.115, 8, shadeM, lampX + 0.04 * facingSign, topY + 0.32, lampZ + 0.04 * facingSign, 0, 0, 0, false, false);
  }
  bag.cyl(parent, 0.056, 0.056, 0.025, 8, ledM, lampX + 0.04 * facingSign, topY + 0.262, lampZ + 0.04 * facingSign, 0, 0, 0, false, false);

  // 浓郁暖琥珀台灯光池（零光源、全部台灯合批为 1 DrawCall，营造沉浸式自习光感！）
  addWarmGlowHalo(parent, bag, 1.18, 0.92, lx - 0.08 * facingSign, topY + 0.008, lz - 0.01 * facingSign, {
    rotX: -Math.PI / 2, opacity: st.lampHaloOp, color: st.lampHaloHex,
  });

  // 翻开的精装教材/笔记 + 红色书签 + 笔
  const yaw = (seed % 3 - 1) * 0.06;
  bag.box(parent, 0.36, 0.020, 0.24, coverM, lx + 0.02, topY + 0.010, lz + 0.03 * facingSign, 0, yaw, 0, false, true);
  bag.box(parent, 0.32, 0.024, 0.21, paperM, lx + 0.02, topY + 0.017, lz + 0.03 * facingSign, 0, yaw, 0, false, true);
  bag.box(parent, 0.018, 0.027, 0.18, ribbonM, lx + 0.02, topY + 0.019, lz + 0.03 * facingSign, 0, yaw, 0, false, true);
  bag.cyl(parent, 0.009, 0.009, 0.17, 5, brassM, lx + 0.23, topY + 0.012, lz + 0.05 * facingSign, Math.PI / 2, 0.25, 0, false, false);

  // 陶瓷热饮杯 + 软木杯垫
  bag.cyl(parent, 0.062, 0.062, 0.010, 8, bag.mat(0xa8825a), lx + 0.36 * facingSign, topY + 0.005, lz - 0.14 * facingSign, 0, 0, 0, false, true);
  bag.cyl(parent, 0.045, 0.040, 0.105, 8, mugM, lx + 0.36 * facingSign, topY + 0.062, lz - 0.14 * facingSign, 0, 0, 0, false, true);
}

// 角落暖光落地灯（软布罩 + 地面大暖光晕，共享统一材质零新增 Draw Call！）
function addCozyFloorLamp(group, bag, st, ledM, x, y, z) {
  const brassM = bag.mat(0xdab05a, { roughness: 0.44, metalness: 0.28 });
  const woodM = bag.mat(st.trimHex, { roughness: 0.84 });
  bag.cyl(group, 0.22, 0.25, 0.05, 10, woodM, x, y + 0.025, z, 0, 0, 0, false, true);
  bag.cyl(group, 0.022, 0.028, 1.56, 8, brassM, x, y + 0.82, z, 0, 0, 0, false, true);
  bag.cyl(group, 0.19, 0.27, 0.30, 12, ledM, x, y + 1.62, z, 0, 0, 0, false, false);
  addWarmGlowHalo(group, bag, 1.75, 1.75, x, y + 0.016, z, {
    rotX: -Math.PI / 2, opacity: st.lampHaloOp, color: st.lampHaloHex,
  });
  addWarmGlowHalo(group, bag, 1.25, 1.25, x, y + 1.58, z + 0.14, {
    opacity: st.lampHaloOp, color: st.lampHaloHex,
  });
}

function addStudyChair(parent, bag, cx, y0, cz, facingYaw, chairSeatM, chairCushM, chairLegM) {
  const cg = new THREE.Group();
  cg.position.set(cx, y0, cz);
  cg.rotation.y = facingYaw;
  bag.box(cg, 0.46, 0.05, 0.44, chairSeatM, 0, 0.435, 0);
  bag.box(cg, 0.41, 0.036, 0.39, chairCushM, 0, 0.476, 0.01, 0, 0, 0, true, true);
  bag.box(cg, 0.46, 0.24, 0.05, chairSeatM, 0, 0.75, -0.20);
  bag.box(cg, 0.40, 0.15, 0.035, chairCushM, 0, 0.75, -0.175, 0, 0, 0, false, true);
  bag.box(cg, 0.42, 0.04, 0.04, chairLegM, 0, 0.56, -0.20, 0, 0, 0, true, true);
  for (const lx of [-0.19, 0.19]) {
    bag.box(cg, 0.046, 0.44, 0.046, chairLegM, lx, 0.22, 0.18);
    bag.box(cg, 0.046, 0.85, 0.046, chairLegM, lx, 0.425, -0.19);
  }
  batchStaticSubtree(cg, bag);
  parent.add(cg);
  addSoftShadowPad(parent, bag, 0.62, 0.60, cx, y0 + 0.008, cz, 0.22);
  return cg;
}

function addBarStool(parent, bag, sx, y0, sz, woodM, cushM, legM) {
  const sg = new THREE.Group();
  sg.position.set(sx, y0, sz);
  bag.cyl(sg, 0.20, 0.19, 0.055, 10, woodM, 0, 0.56, 0);
  bag.cyl(sg, 0.18, 0.18, 0.035, 10, cushM, 0, 0.60, 0, 0, 0, 0, false, true);
  bag.cyl(sg, 0.03, 0.04, 0.55, 6, legM, 0, 0.275, 0);
  bag.cyl(sg, 0.16, 0.18, 0.025, 10, legM, 0, 0.015, 0);
  bag.cyl(sg, 0.14, 0.14, 0.022, 10, legM, 0, 0.22, 0);
  batchStaticSubtree(sg, bag);
  parent.add(sg);
  addSoftShadowPad(parent, bag, 0.48, 0.48, sx, y0 + 0.008, sz, 0.20);
  return sg;
}

// 拐角独立静音水吧区（实木半隔断 + 冷热直饮机 + 咖啡手冲 + 暖光吊架 + 茶罐杯架 + 2 把短休高脚吧凳）
function addCozyWaterBarZone(group, decoGroup, bag, st, { W, D, floorY, colliders, interactables, isPrivate, woodDarkM, woodMainM, ledM }) {
  const hw = W * 0.5;
  const hd = D * 0.5;
  const woodM = woodDarkM;
  const slatM = woodMainM;
  const topM = bag.mat(st.barTopHex, { roughness: 0.84 });
  const darkM = bag.mat(0x2e343c, { roughness: 0.84 });
  const steelM = bag.mat(0xb8c4ce, { roughness: 0.44, metalness: 0.28 });
  const trimM = bag.mat(st.trimHex, { roughness: 0.84 });
  const glassM = bag.mat(0xc8e4f4, { roughness: 0.25, transparent: true, opacity: 0.32, noPixelShade: true });
  const warmCupM = bag.mat(0xf5efe2, { roughness: 0.84 });
  const sageCupM = bag.mat(0x689e82, { roughness: 0.84 });
  const clayCupM = bag.mat(0xd8885c, { roughness: 0.84 });

  if (isPrivate) {
    // 4 座私密小室：东北角精致迷你茶水角（静音烧水壶 + 茶具托盘 + 饮水桶 + 暖光壁架）
    const bx = hw - 0.88;
    const bz = -hd + 0.48;
    const wg = new THREE.Group();
    wg.position.set(bx, floorY, bz);
    bag.box(wg, 1.38, 0.82, 0.58, woodM, 0, 0.41, 0);
    for (let sx = -0.58; sx <= 0.59; sx += 0.16) {
      bag.box(wg, 0.06, 0.72, 0.04, slatM, sx, 0.41, 0.30, 0, 0, 0, false, true);
    }
    bag.box(wg, 1.48, 0.07, 0.66, topM, 0, 0.855, 0.02);
    // 迷你直饮温水壶 + 茶罐 + 双陶瓷杯
    bag.box(wg, 0.28, 0.42, 0.28, bag.mat(0xf0ece2, { roughness: 0.5 }), -0.44, 1.10, -0.04);
    bag.box(wg, 0.18, 0.14, 0.04, darkM, -0.44, 1.06, 0.11);
    bag.cyl(wg, 0.08, 0.10, 0.18, 10, darkM, 0.06, 0.98, 0.02); // 手冲壶
    bag.cyl(wg, 0.05, 0.045, 0.10, 8, warmCupM, 0.38, 0.94, 0.08);
    bag.cyl(wg, 0.05, 0.045, 0.10, 8, clayCupM, 0.54, 0.94, -0.02);
    // 上方带暖光灯带的悬浮木搁板
    bag.box(wg, 1.32, 0.055, 0.24, trimM, 0, 1.66, -0.22);
    bag.box(wg, 1.20, 0.018, 0.03, ledM, 0, 1.622, -0.15, 0, 0, 0, false, false);
    addWarmGlowHalo(wg, bag, 1.36, 0.95, 0, 1.24, -0.08, { opacity: st.lampHaloOp, color: st.lampHaloHex });
    for (const [tx, col] of [[-0.42, 0x6c9c78], [-0.14, 0xd89854], [0.16, 0xf2ead8], [0.42, 0xb86854]]) {
      bag.cyl(wg, 0.065, 0.065, 0.16, 8, bag.mat(col, { roughness: 0.84 }), tx, 1.77, -0.22, 0, 0, 0, false, true);
    }
    addSoftShadowPad(wg, bag, 1.65, 0.92, 0, 0.008, 0.06, 0.22);
    decoGroup.add(wg);
    colliders.push({ x: bx, z: bz, hw: 0.78, hd: 0.42 });
    return;
  }

  // ===== 公共 12 座自习室：东北角专属「静音茶水吧区」（与主学习区清晰分区的温暖补给角落！） =====
  // 1) 吧区暖木竖格栅 + 哑光玻璃半隔断（x = 3.22, z ∈ [-3.9, -0.3]，温柔区隔主学习卡座区！）
  const divX = 3.26;
  const divZ0 = -4.05;
  const divZ1 = -0.35;
  const divLen = divZ1 - divZ0;
  const divCZ = (divZ0 + divZ1) * 0.5;
  bag.box(group, 0.14, 0.86, divLen, woodM, divX, floorY + 0.43, divCZ);
  bag.box(group, 0.18, 0.06, divLen + 0.08, trimM, divX, floorY + 0.88, divCZ);
  bag.box(group, 0.16, 0.07, divLen + 0.08, trimM, divX, floorY + 2.26, divCZ);
  // 上半部竖向实木格栅（透光透气又不挡视线！）
  for (let gz = divZ0 + 0.14; gz <= divZ1 - 0.10; gz += 0.24) {
    bag.box(group, 0.055, 1.34, 0.065, slatM, divX, floorY + 1.57, gz, 0, 0, 0, false, true);
  }
  if (st.hasHangingIvy) {
    addTrailingIvy(group, bag, divX, floorY + 2.30, divCZ - 0.6, 0.12);
    addTrailingIvy(group, bag, divX, floorY + 2.30, divCZ + 0.7, 0.12);
  }
  addSoftShadowPad(group, bag, 0.46, divLen + 0.24, divX, floorY + 0.008, divCZ, 0.20);
  colliders.push({ x: divX, z: divCZ, hw: 0.18, hd: divLen * 0.5 + 0.06 });

  // 水吧区专属浅暖石纹地垫（视觉明确划分水吧与主学习区）
  const barMatTex = makeFabricTex(bag, st.id === 'midnight_focus' ? 0x3b4440 : 0xe4d7c2, { border: true, seed: 137 });
  const barFloorMat = bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: barMatTex, roughness: 0.92 }));
  bag.box(group, 3.05, 0.018, 4.15, barFloorMat, 5.05, floorY + 0.009, -2.65, 0, 0, 0, false, true);

  // 2) 北墙主水吧台（x = 5.05, z = -4.45，w = 2.95m × d = 0.82m）
  const barX = 5.05;
  const barZ = -hd + 0.58;
  const bg = new THREE.Group();
  bg.position.set(barX, floorY, barZ);
  bag.box(bg, 2.86, 0.10, 0.76, darkM, 0, 0.05, 0);
  bag.box(bg, 2.92, 0.84, 0.80, woodM, 0, 0.52, 0);
  // 吧台正面精致竖槽木格栅 + 底部柔和暖光踢脚灯带！
  for (let fx = -1.32; fx <= 1.33; fx += 0.16) {
    bag.box(bg, 0.075, 0.76, 0.045, slatM, fx, 0.52, 0.415, 0, 0, 0, false, true);
  }
  bag.box(bg, 2.74, 0.022, 0.03, ledM, 0, 0.11, 0.405, 0, 0, 0, false, false);
  bag.box(bg, 3.04, 0.085, 0.92, topM, 0, 0.98, 0.03);

  // 左侧：立式冷热静音直饮水机（机身 + 出水凹槽 + 暖/冰指示灯 + 纸杯筒）
  bag.box(bg, 0.44, 0.64, 0.42, bag.mat(0xf2efe8, { roughness: 0.84 }), -1.12, 1.34, -0.04, 0, 0, 0, false, true);
  bag.box(bg, 0.30, 0.24, 0.12, darkM, -1.12, 1.24, 0.13, 0, 0, 0, false, true);
  bag.box(bg, 0.04, 0.04, 0.03, bag.mat(0xff6b52, { roughness: 0.84 }), -1.20, 1.48, 0.175, 0, 0, 0, false, false);
  bag.box(bg, 0.04, 0.04, 0.03, bag.mat(0x52c4f0, { roughness: 0.84 }), -1.04, 1.48, 0.175, 0, 0, 0, false, false);
  bag.cyl(bg, 0.05, 0.04, 0.10, 8, warmCupM, -1.12, 1.17, 0.15, 0, 0, 0, false, true);
  bag.cyl(bg, 0.055, 0.055, 0.26, 8, steelM, -0.78, 1.15, -0.08, 0, 0, 0, false, true); // 取杯筒

  // 中央：双头意式咖啡机 + 手冲细口壶 + 温杯架
  bag.box(bg, 0.64, 0.46, 0.42, darkM, -0.14, 1.25, -0.06, 0, 0, 0, false, true);
  bag.box(bg, 0.56, 0.08, 0.36, steelM, -0.14, 1.52, -0.06, 0, 0, 0, false, true);
  bag.box(bg, 0.16, 0.15, 0.12, steelM, -0.26, 1.22, 0.16, 0, 0, 0, false, true);
  bag.box(bg, 0.16, 0.15, 0.12, steelM, -0.02, 1.22, 0.16, 0, 0, 0, false, true);
  bag.cyl(bg, 0.05, 0.04, 0.09, 8, warmCupM, -0.26, 1.08, 0.17, 0, 0, 0, false, true);
  bag.cyl(bg, 0.05, 0.04, 0.09, 8, clayCupM, -0.02, 1.08, 0.17, 0, 0, 0, false, true);
  bag.cyl(bg, 0.08, 0.10, 0.18, 10, darkM, 0.40, 1.12, 0.04, 0, 0, 0, false, true);
  bag.cyl(bg, 0.085, 0.095, 0.16, 10, glassM, 0.64, 1.11, 0.06, 0, 0, 0, false, false);

  // 右侧：玻璃甜品能量补给罩 + 叠放马克杯
  bag.cyl(bg, 0.24, 0.26, 0.045, 10, trimM, 1.08, 1.05, 0.02, 0, 0, 0, false, true);
  bag.cyl(bg, 0.21, 0.21, 0.22, 10, glassM, 1.08, 1.18, 0.02, 0, 0, 0, false, false);
  bag.box(bg, 0.18, 0.09, 0.12, bag.mat(0xe2a854, { roughness: 0.84 }), 1.08, 1.12, 0.02, 0, 0.4, 0, false, true);
  bag.cyl(bg, 0.055, 0.05, 0.10, 8, sageCupM, 0.80, 1.08, 0.22, 0, 0, 0, false, true);
  bag.cyl(bg, 0.055, 0.05, 0.10, 8, warmCupM, 0.80, 1.18, 0.22, 0, 0, 0, false, true);

  // 吧台后墙双层暖光实木酒水茶架 + 暖光标识牌
  bag.box(bg, 2.68, 0.055, 0.26, trimM, 0, 1.88, -0.34, 0, 0, 0, false, true);
  bag.box(bg, 2.52, 0.020, 0.03, ledM, 0, 1.842, -0.26, 0, 0, 0, false, false);
  bag.box(bg, 2.68, 0.055, 0.26, trimM, 0, 2.38, -0.34, 0, 0, 0, false, true);
  bag.box(bg, 2.52, 0.020, 0.03, ledM, 0, 2.342, -0.26, 0, 0, 0, false, false);
  // 搁板茶罐、玻璃瓶与瓷杯阵
  const jarCols = [0x6c9c78, 0xd89854, 0xf2ead8, 0xc86e58, 0x5c8ea8, 0xe8c474, 0x8ea88c];
  for (let ji = 0; ji < jarCols.length; ji++) {
    const jx = -1.06 + ji * 0.35;
    bag.cyl(bg, 0.068, 0.068, 0.18 + (ji % 2) * 0.05, 8, bag.mat(jarCols[ji], { roughness: 0.84 }), jx, 2.01, -0.32, 0, 0, 0, false, true);
    if (ji < 5) {
      bag.cyl(bg, 0.058, 0.052, 0.13, 8, bag.mat(jarCols[(ji + 2) % jarCols.length], { roughness: 0.84 }), -0.78 + ji * 0.38, 2.48, -0.32, 0, 0, 0, false, true);
    }
  }
  // 暖光木框「静音茶水吧」标识牌
  const signTex = makeWaterBarSignTex(bag, st.barSignTitle, st);
  const signMat = bag.trackMat(new THREE.MeshStandardMaterial({
    map: signTex, roughness: 0.45, emissive: 0xffc86c, emissiveMap: signTex, emissiveIntensity: 0.36,
  }));
  signMat.userData.noPixelShade = true;
  const signMesh = new THREE.Mesh(bag.trackGeo(new THREE.BoxGeometry(1.72, 0.42, 0.05)), signMat);
  signMesh.position.set(0, 2.86, -0.42);
  bg.add(signMesh);

  // 水吧区专属暖光洗墙光晕 + 台面暖光池（共享统一样式材质，1 DrawCall 合批！）
  addWarmGlowHalo(bg, bag, 2.85, 1.50, 0, 1.55, -0.20, { opacity: st.lampHaloOp, color: st.lampHaloHex });
  addWarmGlowHalo(bg, bag, 2.75, 1.02, 0, 1.028, 0.06, { rotX: -Math.PI / 2, opacity: st.lampHaloOp, color: st.lampHaloHex });
  addSoftShadowPad(bg, bag, 3.25, 1.25, 0, 0.008, 0.12, 0.24);
  decoGroup.add(bg);
  colliders.push({ x: barX, z: barZ, hw: 1.55, hd: 0.50 });

  // 3) 水吧前窄边休憩立吧小桌 + 2 把可入座高脚吧凳（供番茄休息 5 分钟喝口水！）
  const brX = 5.05;
  const brZ = -1.65;
  const brG = new THREE.Group();
  brG.position.set(brX, floorY, brZ);
  bag.box(brG, 1.88, 0.07, 0.62, topM, 0, 0.86, 0);
  for (const lx of [-0.82, 0.82]) {
    bag.box(brG, 0.07, 0.86, 0.07, trimM, lx, 0.43, -0.22);
    bag.box(brG, 0.07, 0.86, 0.07, trimM, lx, 0.43,  0.22);
  }
  bag.box(brG, 1.66, 0.05, 0.05, trimM, 0, 0.22, 0);
  // 桌上迷你花瓶与点心碟
  bag.cyl(brG, 0.055, 0.07, 0.14, 8, bag.mat(0xdce6e0), 0, 0.97, 0);
  bag.cyl(brG, 0.08, 0.08, 0.025, 8, warmCupM, -0.48, 0.91, 0.04);
  bag.cyl(brG, 0.048, 0.042, 0.095, 8, sageCupM, 0.50, 0.945, -0.02);
  addSoftShadowPad(brG, bag, 2.15, 0.92, 0, 0.008, 0, 0.20);
  decoGroup.add(brG);
  colliders.push({ x: brX, z: brZ, hw: 0.98, hd: 0.36 });

  const chairWoodM = bag.mat(st.chairWoodHex, { roughness: 0.82 });
  const chairCushM = bag.mat(st.chairCushHex, { roughness: 0.86 });
  const chairLegM = bag.mat(st.deskFrameHex, { roughness: 0.82 });
  [-0.52, 0.52].forEach((dx, idx) => {
    const sx = brX + dx;
    const sz = brZ + 0.62;
    const stoolG = addBarStool(decoGroup, bag, sx, floorY, sz, chairWoodM, chairCushM, chairLegM);
    const seatId = `BAR${idx + 1}`;
    const seatObj = {
      seatId,
      x: +sx.toFixed(3),
      y: floorY,
      z: +sz.toFixed(3),
      yaw: Math.PI,
      seatMode: 'barstool',
      label: `水吧休憩凳 ${idx + 1}`,
      exitX: +sx.toFixed(3),
      exitZ: +(sz + 0.62).toFixed(3),
    };
    const inter = {
      kind: 'seat_spot',
      itemId: `study_seat_${seatId}`,
      seatType: 'barstool',
      seatId,
      x: seatObj.x,
      z: seatObj.z,
      y: floorY,
      rot: Math.PI,
      icon: '',
      short: '小憩',
      title: `${seatObj.label}（点击到水吧喝水休息）`,
      radius: 1.8,
      seats: [seatObj],
      mesh: stoolG,
    };
    stoolG.userData.vcInteract = inter;
    interactables.push({ id: inter.itemId, ...inter });
  });
}

function addRoomShell(group, bag, st, { W, D, H, isPrivate, title, subtitle, woodDarkM, woodMainM, ledStripM }) {
  const hw = W * 0.5;
  const hd = D * 0.5;
  const wallT = 0.28;

  // 1) 悬浮微缩建筑剖面地台底座（顶面 y=0.095 严格低于实木地板顶面 y=0.120 净距 25mm，彻底杜绝 Z-fighting！）
  addDioramaBaseSlab(group, bag, W + 0.48, D + 0.48, 0.095, isPrivate ? 1.28 : 1.62);

  // 2) 风格定制人字拼/宽板实木地板
  const fRepX = Math.max(3, Math.round(W / 3.1));
  const fRepY = Math.max(2, Math.round(D / 3.1));
  const floorTex = st.floorMode === 'herringbone'
    ? makeHerringboneTex(bag, st.floorHex, { seed: 202 + st.id.length * 13, repeatX: fRepX, repeatY: fRepY })
    : makeWoodPlankTex(bag, st.floorHex, { planks: 10, seed: 109 + st.id.length * 17, repeatX: fRepX, repeatY: fRepY });
  const floorMat = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff, map: floorTex, roughness: 0.84, metalness: 0.02,
  }));
  bag.box(group, W, 0.06, D, floorMat, 0, 0.09, 0, 0, 0, 0, false, true);

  // 3) 风格定制墙面 + 实木护墙板 + 竖格栅装饰带 + 暖光檐口灯带（共享 2 组木纹材质 + 1 组暖光材质）
  const wallTex = makeWallTexture(bag, st.wallTexKind, st.wallHex, { repeatX: Math.max(2, Math.round(W / 4)), repeatY: 1 });
  const wallUpperM = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff, map: wallTex, roughness: 0.88, metalness: 0,
  }));
  const wainscotM = woodDarkM;
  const slatM = woodMainM;
  const trimM = bag.mat(st.trimHex, { roughness: 0.84 });
  const creamTrimM = bag.mat(st.id === 'midnight_focus' ? 0x6c5844 : 0xece3d2, { roughness: 0.84 });
  const edgeMat = bag.mat(st.id === 'midnight_focus' ? 0x5c4a3c : 0xe2d9ca, { roughness: 0.84 });
  const edgeTrimM = bag.mat(st.wainscotHex, { roughness: 0.84 });
  const brassM = bag.mat(0xdab05a, { roughness: 0.44, metalness: 0.28 });
  const sconceGlow = ledStripM;
  const winFrameM = bag.mat(st.trimHex, { roughness: 0.84 });
  const winSkyTex = getStudyWindowViewTex(st.winSkyMode);
  const winGlassM = bag.trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winSkyTex,
    roughness: 0.32,
    metalness: 0.0,
    emissive: st.winSkyMode === 'midnight' ? 0x90b4e8 : 0xffe4b2,
    emissiveMap: winSkyTex,
    emissiveIntensity: st.winSkyMode === 'midnight' ? 0.65 : 0.36,
  }));
  winGlassM.userData.noPixelShade = true;

  // 后墙（北墙 z = -hd）+ 护墙板 + 顶檐间接暖光灯槽
  bag.box(group, W + wallT, H, wallT, wallUpperM, -wallT * 0.25, 0.12 + H * 0.5, -hd - wallT * 0.5);
  bag.box(group, W, 1.06, 0.04, wainscotM, 0, 0.12 + 0.53, -hd + 0.02, 0, 0, 0, false, true);
  bag.box(group, W + 0.06, 0.14, 0.06, trimM, 0, 0.19, -hd + 0.03, 0, 0, 0, false, true);
  bag.box(group, W, 0.065, 0.075, trimM, 0, 0.12 + 1.08, -hd + 0.035, 0, 0, 0, false, true);
  bag.box(group, W + wallT + 0.14, 0.12, wallT + 0.12, trimM, -wallT * 0.25, 0.12 + H + 0.05, -hd - wallT * 0.5, 0, 0, 0, false, true);
  // 护墙板顶沿暖光洗墙隐形灯槽
  bag.box(group, W - 0.6, 0.022, 0.03, ledStripM, 0, 0.12 + 1.12, -hd + 0.045, 0, 0, 0, false, false);

  // 北墙实木竖格栅吸音饰面带（中段目标板背后，极大强化精品付费自习室/木屋书房质感！）
  const slatMinX = isPrivate ? -2.2 : -2.6;
  const slatMaxX = isPrivate ?  2.2 :  2.5;
  for (let sx = slatMinX; sx <= slatMaxX; sx += 0.20) {
    bag.box(group, 0.065, H - 1.24, 0.045, slatM, sx, 0.12 + 1.12 + (H - 1.24) * 0.5, -hd + 0.03, 0, 0, 0, false, true);
  }

  // 和风书斋专属：背光障子暖光格栅屏风（散发柔和纸灯温暖光芒！）
  if (st.hasShojiBacklight) {
    const shojiM = ledStripM;
    const shojiXs = isPrivate ? [-3.15, 2.85] : [-5.1, 2.55];
    for (const sx of shojiXs) {
      bag.box(group, 1.38, 1.92, 0.05, trimM, sx, 0.12 + 2.08, -hd + 0.04, 0, 0, 0, false, true);
      bag.box(group, 1.24, 1.78, 0.035, shojiM, sx, 0.12 + 2.08, -hd + 0.058, 0, 0, 0, false, false);
      for (const gy of [-0.44, 0, 0.44]) {
        bag.box(group, 1.26, 0.035, 0.05, trimM, sx, 0.12 + 2.08 + gy, -hd + 0.066, 0, 0, 0, false, true);
      }
      bag.box(group, 0.035, 1.80, 0.05, trimM, sx, 0.12 + 2.08, -hd + 0.066, 0, 0, 0, false, true);
      addWarmGlowHalo(group, bag, 1.9, 2.1, sx, 0.12 + 2.05, -hd + 0.10, { opacity: st.lampHaloOp, color: st.lampHaloHex });
    }
  }

  // 左墙（西墙 x = -hw）+ 护墙板 + 顶檐 + 转角壁柱
  bag.box(group, wallT, H, D + wallT, wallUpperM, -hw - wallT * 0.5, 0.12 + H * 0.5, -wallT * 0.25);
  bag.box(group, 0.04, 1.06, D, wainscotM, -hw + 0.02, 0.12 + 0.53, 0, 0, 0, 0, false, true);
  bag.box(group, 0.06, 0.14, D + 0.06, trimM, -hw + 0.03, 0.19, 0, 0, 0, 0, false, true);
  bag.box(group, 0.075, 0.065, D, trimM, -hw + 0.035, 0.12 + 1.08, 0, 0, 0, 0, false, true);
  bag.box(group, wallT + 0.12, 0.12, D + wallT + 0.14, trimM, -hw - wallT * 0.5, 0.12 + H + 0.05, -wallT * 0.25, 0, 0, 0, false, true);
  bag.box(group, 0.18, H, 0.18, creamTrimM, -hw + 0.04, 0.12 + H * 0.5, -hd + 0.04, 0, 0, 0, false, true);

  // 右侧与前侧剖面镶边
  bag.box(group, 0.14, 0.14, D + 0.28, edgeMat, hw + 0.07, 0.13, 0, 0, 0, 0, false, true);
  bag.box(group, 0.18, 0.045, D + 0.32, edgeTrimM, hw + 0.07, 0.21, 0, 0, 0, 0, false, true);
  bag.box(group, W + 0.28, 0.14, 0.14, edgeMat, 0, 0.13, hd + 0.07, 0, 0, 0, false, true);
  bag.box(group, W + 0.32, 0.045, 0.18, edgeTrimM, 0, 0.21, hd + 0.07, 0, 0, 0, false, true);

  // Contact-AO 烘焙墙角阴角阴影带
  addContactAOStrip(group, bag, W, 0.80, 0, 0.124, -hd + 0.40, 0, 0.26);
  addContactAOStrip(group, bag, D, 0.78, -hw + 0.39, 0.124, 0, Math.PI / 2, 0.24);
  addContactAOStrip(group, bag, H - 0.24, 0.52, -hw + 0.27, 0.12 + H * 0.5, -hd + 0.055, 0, 0.18, { vertical: 'pos' });
  addContactAOStrip(group, bag, H - 0.24, 0.52, -hw + 0.055, 0.12 + H * 0.5, -hd + 0.27, Math.PI / 2, 0.18, { vertical: 'neg' });

  // 4) 全景采光大窗 + 温暖亚麻垂帘 + 窗台小绿植 + 柔和斜阳/月光落地光斑！
  const curtainM = bag.fabricMat(st.curtainHex, 0.94);
  const winH = 1.66;
  const winY = 0.12 + 2.02;
  if (isPrivate) {
    // 私密小室：北墙双大窗
    for (const [wi, wx] of [-2.45, 2.35].entries()) {
      const winW = 2.05;
      bag.box(group, winW + 0.08, winH + 0.08, 0.08, winFrameM, wx, winY, -hd + 0.035, 0, 0, 0, false, true);
      bag.box(group, winW - 0.12, winH - 0.12, 0.04, winGlassM, wx, winY, -hd + 0.058, 0, 0, 0, false, false);
      bag.box(group, 0.055, winH - 0.10, 0.06, winFrameM, wx, winY, -hd + 0.072, 0, 0, 0, false, true);
      bag.box(group, winW - 0.10, 0.055, 0.06, winFrameM, wx, winY + 0.16, -hd + 0.072, 0, 0, 0, false, true);
      bag.box(group, winW + 0.22, 0.07, 0.22, trimM, wx, winY - winH * 0.5 - 0.04, -hd + 0.10, 0, 0, 0, false, true);
      bag.cyl(group, 0.018, 0.018, winW + 0.36, 6, brassM, wx, winY + winH * 0.5 + 0.12, -hd + 0.11, 0, 0, Math.PI / 2, false, false);
      for (const s of [-1, 1]) {
        bag.box(group, 0.26, winH + 0.16, 0.07, curtainM, wx + s * (winW * 0.5 - 0.02), winY + 0.02, -hd + 0.10, 0, 0, 0, false, true);
      }
      addPottedPlant(group, bag, wx + (wi === 0 ? -0.52 : 0.52), winY - winH * 0.5, -hd + 0.14, 0.34, wi);
      addWindowSunbeam(group, bag, winW * 0.96, 2.75, wx + 0.18, 0.128, -hd + 1.56, 0, st.sunbeamOp);
    }
  } else {
    // 公共 12 座自习室：西墙（x = -hw）双座 3.2m 宽全景景观大窗（正好照亮西侧 4 座靠窗景观吧台！）
    const westWinZs = [-2.15, 1.85];
    const winW = 3.15;
    for (let wi = 0; wi < westWinZs.length; wi++) {
      const wz = westWinZs[wi];
      bag.box(group, 0.08, winH + 0.08, winW + 0.08, winFrameM, -hw + 0.035, winY, wz, 0, 0, 0, false, true);
      bag.box(group, 0.04, winH - 0.12, winW - 0.12, winGlassM, -hw + 0.058, winY, wz, 0, 0, 0, false, false);
      bag.box(group, 0.06, winH - 0.10, 0.055, winFrameM, -hw + 0.072, winY, wz, 0, 0, 0, false, true);
      bag.box(group, 0.06, 0.055, winW - 0.10, winFrameM, -hw + 0.072, winY + 0.18, wz, 0, 0, 0, false, true);
      bag.box(group, 0.24, 0.07, winW + 0.24, trimM, -hw + 0.11, winY - winH * 0.5 - 0.04, wz, 0, 0, 0, false, true);
      // 窗帘杆与温暖亚麻垂帘
      bag.cyl(group, 0.018, 0.018, winW + 0.36, 6, brassM, -hw + 0.12, winY + winH * 0.5 + 0.12, wz, Math.PI / 2, 0, 0, false, false);
      for (const s of [-1, 1]) {
        bag.box(group, 0.08, winH + 0.16, 0.28, curtainM, -hw + 0.11, winY + 0.02, wz + s * (winW * 0.5 - 0.02), 0, 0, 0, false, true);
      }
      addPottedPlant(group, bag, -hw + 0.16, winY - winH * 0.5, wz + (wi === 0 ? -0.82 : 0.82), 0.34, wi);
      // 窗下斜阳/月光倾泻入木地板与书桌
      addWindowSunbeam(group, bag, winW * 0.94, 3.35, -hw + 1.85, 0.128, wz + 0.18, Math.PI / 2, st.sunbeamOp);
    }
  }

  // 5) 北墙中央：精品暖木目标打卡板 + 双侧复古暖光壁灯 + 上方黄铜挂钟
  const boardCenterX = isPrivate ? 0 : -0.35;
  const boardW = isPrivate ? 2.42 : 3.45;
  const boardH = isPrivate ? 1.12 : 1.30;
  const boardY = 0.12 + 1.98;
  bag.box(group, boardW + 0.18, boardH + 0.18, 0.09, trimM, boardCenterX, boardY, -hd + 0.055, 0, 0, 0, false, true);
  bag.box(group, boardW + 0.10, 0.05, 0.14, trimM, boardCenterX, boardY - boardH * 0.5 - 0.07, -hd + 0.09, 0, 0, 0, false, true);
  const boardTex = makeGoalBoardTexture(bag, title, subtitle, st);
  const boardMat = bag.trackMat(new THREE.MeshStandardMaterial({
    map: boardTex, roughness: 0.72, metalness: 0.02,
    emissive: 0xffe4b8, emissiveMap: boardTex, emissiveIntensity: st.id === 'midnight_focus' ? 0.26 : 0.12,
  }));
  const boardMesh = new THREE.Mesh(bag.trackGeo(new THREE.BoxGeometry(boardW, boardH, 0.04)), boardMat);
  boardMesh.position.set(boardCenterX, boardY, -hd + 0.082);
  group.add(boardMesh);

  // 两侧复古暖光壁灯 + 饱满柔和洗墙光晕
  const sconceOffX = boardW * 0.5 + 0.32;
  const sconceY = boardY + 0.30;
  for (const s of [-1, 1]) {
    const sx = boardCenterX + s * sconceOffX;
    bag.box(group, 0.11, 0.20, 0.05, trimM, sx, sconceY, -hd + 0.05, 0, 0, 0, false, true);
    bag.cyl(group, 0.065, 0.105, 0.14, 8, brassM, sx, sconceY + 0.02, -hd + 0.14, 0, 0, 0, false, true);
    bag.cyl(group, 0.048, 0.048, 0.09, 8, sconceGlow, sx, sconceY - 0.05, -hd + 0.14, 0, 0, 0, false, false);
    addWarmGlowHalo(group, bag, 1.95, 2.05, sx, sconceY - 0.08, -hd + 0.095, { opacity: st.lampHaloOp, color: st.lampHaloHex });
  }

  // 上方黄铜边框复古圆钟
  const clockFaceM = bag.mat(0xfbf6e8, { roughness: 0.84 });
  const handM = bag.mat(0x28323c, { roughness: 0.84 });
  const cy = 0.12 + H - 0.36;
  bag.cyl(group, 0.23, 0.23, 0.06, 12, brassM, boardCenterX, cy, -hd + 0.055, Math.PI / 2, 0, 0, false, true);
  bag.cyl(group, 0.19, 0.19, 0.05, 12, clockFaceM, boardCenterX, cy, -hd + 0.072, Math.PI / 2, 0, 0, false, false);
  bag.box(group, 0.024, 0.11, 0.024, handM, boardCenterX, cy + 0.036, -hd + 0.095, 0, 0, 0, false, false);
  bag.box(group, 0.095, 0.020, 0.024, handM, boardCenterX + 0.038, cy, -hd + 0.095, 0, 0, 0, false, false);

  // 6) 氛围暖串灯（柔和垂挂在北墙与西墙上沿，点亮温馨书咖质感！）
  if (st.hasFairyLights) {
    addFairyStringLights(group, bag, st, ledStripM, -hw + 0.35, -hd + 0.18, hw - 0.35, -hd + 0.18, 0.12 + H - 0.16, isPrivate ? 10 : 14, 0.24);
    addFairyStringLights(group, bag, st, ledStripM, -hw + 0.18, -hd + 0.35, -hw + 0.18, hd - 0.45, 0.12 + H - 0.16, isPrivate ? 8 : 11, 0.22);
  }

  // 7) 主学习区大尺寸编织滚边静音地毯（视觉锚定学习中心，告别冰冷空旷！）
  const rugTex = makeFabricTex(bag, st.rugHex, { border: true, seed: 84 + st.id.length * 7 });
  const rugM = bag.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rugTex, roughness: 0.94, metalness: 0 }));
  if (isPrivate) {
    bag.box(group, 5.2, 0.020, 4.3, rugM, 0.05, 0.130, 0.25, 0, 0, 0, false, true);
  } else {
    bag.box(group, 6.85, 0.020, 6.55, rugM, -0.35, 0.130, 0.65, 0, 0, 0, false, true);
  }
}

/**
 * 构建 3D 温馨精品自习室场景
 * @param {object} cfg { kind: 'public'|'private', themeId: 'general'|'kaoyan'|'exam', styleId?: string, title, subtitle, capacity }
 */
export function buildStudyRoomScene(cfg = {}) {
  const isPrivate = cfg.kind === 'private';
  const themeId = cfg.themeId || 'general';
  const resolvedStyleId = cfg.styleId && STYLE_PRESETS[cfg.styleId]
    ? cfg.styleId
    : getDefaultStyleForTheme(themeId);
  const st = STYLE_PRESETS[resolvedStyleId] || STYLE_PRESETS.warm_library;

  const title = cfg.title || (isPrivate ? '搭子专属小室' : '综合自习室 · 1号室');
  const subtitle = cfg.subtitle || (isPrivate ? '2~4人专属温馨对坐空间 · 附迷你茶水角' : '12座沉浸学习区 + 拐角静音水吧 · 点击空位入座');

  const W = isPrivate ? 8.8 : 13.6;
  const D = isPrivate ? 7.4 : 10.2;
  const H = isPrivate ? 3.35 : 3.55;
  const floorY = 0.12;

  const bag = createDisposalBag();
  const group = new THREE.Group();
  const decoGroup = new THREE.Group();
  group.add(decoGroup);
  const decoMeshes = new Map();
  const interactables = [];
  const colliders = [];
  const studySeats = [];

  // 共享 2 套木纹材质 + 1 套发光暖光材质（把全室数十件家具/格栅/灯带/串灯压缩进极少 Draw Calls！）
  const woodMainM = bag.woodMat(st.deskTopHex, 0.80);
  const woodDarkM = bag.woodMat(st.wainscotHex, 0.82);
  const ledStripM = bag.mat(st.ledStripHex, { emissive: st.ledEmissiveHex, emissiveIntensity: 0.96, noPixelShade: true });

  addRoomShell(group, bag, st, { W, D, H, isPrivate, title, subtitle, woodDarkM, woodMainM, ledStripM });

  const deskTopM = woodMainM;
  const deskLegM = bag.mat(st.deskFrameHex, { roughness: 0.84 });
  const carrelM = woodDarkM;
  const chairSeatM = bag.mat(st.chairWoodHex, { roughness: 0.84 });
  const chairCushM = bag.mat(st.chairCushHex, { roughness: 0.84 });
  const chairLegM = bag.mat(st.deskFrameHex, { roughness: 0.84 });

  // 拐角独立静音水吧区（公共室为完整水吧台+半隔断+吧凳；私密小室为迷你茶水角）
  addCozyWaterBarZone(group, decoGroup, bag, st, { W, D, floorY, colliders, interactables, isPrivate, woodDarkM, woodMainM, ledM: ledStripM });

  if (isPrivate) {
    // ===== 4 座私密搭子小包间：中央面对面温馨原木自习长桌 + 发光书架 + 暖落地灯 + 迷你茶水角 =====
    const tx = 0.05;
    const tz = 0.35;
    const deskW = 3.24;
    const deskD = 1.56;
    const deskH = 0.74;

    const tableG = new THREE.Group();
    tableG.position.set(tx, floorY, tz);
    bag.box(tableG, deskW, 0.08, deskD, deskTopM, 0, deskH, 0);
    bag.box(tableG, deskW - 0.24, 0.09, deskD - 0.24, deskLegM, 0, deskH - 0.07, 0, 0, 0, 0, false, true);
    for (const lx of [-deskW * 0.5 + 0.16, deskW * 0.5 - 0.16]) {
      for (const lz of [-deskD * 0.5 + 0.14, deskD * 0.5 - 0.14]) {
        bag.box(tableG, 0.09, deskH, 0.09, deskLegM, lx, deskH * 0.5, lz);
      }
    }
    addSoftShadowPad(tableG, bag, deskW + 0.58, deskD + 0.58, 0, 0.015, 0, 0.22);
    bag.box(tableG, deskW - 0.45, 0.08, 0.06, carrelM, 0, deskH + 0.07, 0, 0, 0, 0, false, true);
    addPottedPlant(tableG, bag, 0, deskH + 0.04, 0, 0.36, 1);

    const seatSpecs = [
      { id: 'P1', label: '1号位（北左）', sx: tx - 0.84, sz: tz - 1.00, yaw: 0, exitX: tx - 0.84, exitZ: tz - 1.64, lx: -0.84, lz: -0.44, fSign: -1 },
      { id: 'P2', label: '2号位（北右）', sx: tx + 0.84, sz: tz - 1.00, yaw: 0, exitX: tx + 0.84, exitZ: tz - 1.64, lx: 0.84, lz: -0.44, fSign: -1 },
      { id: 'P3', label: '3号位（南左）', sx: tx - 0.84, sz: tz + 1.00, yaw: Math.PI, exitX: tx - 0.84, exitZ: tz + 1.64, lx: -0.84, lz: 0.44, fSign: 1 },
      { id: 'P4', label: '4号位（南右）', sx: tx + 0.84, sz: tz + 1.00, yaw: Math.PI, exitX: tx + 0.84, exitZ: tz + 1.64, lx: 0.84, lz: 0.44, fSign: 1 },
    ];
    seatSpecs.forEach((sp, idx) => {
      addDeskLampAndProps(tableG, bag, st, ledStripM, sp.lx, deskH + 0.04, sp.lz, idx + 1, sp.fSign);
      const chairG = addStudyChair(decoGroup, bag, sp.sx, floorY, sp.sz, sp.yaw, chairSeatM, chairCushM, chairLegM);
      const seatObj = {
        seatId: sp.id,
        x: +sp.sx.toFixed(3),
        y: floorY,
        z: +sp.sz.toFixed(3),
        yaw: sp.yaw,
        seatMode: 'study_desk',
        label: sp.label,
        exitX: +sp.exitX.toFixed(3),
        exitZ: +sp.exitZ.toFixed(3),
      };
      const inter = {
        kind: 'seat_spot',
        itemId: `study_seat_${sp.id}`,
        seatType: 'study_desk',
        seatId: sp.id,
        x: seatObj.x,
        z: seatObj.z,
        y: floorY,
        rot: sp.yaw,
        icon: '',
        short: '入座',
        title: `${sp.label}（点击坐下自习）`,
        radius: 1.9,
        seats: [seatObj],
        mesh: chairG,
      };
      chairG.userData.vcInteract = inter;
      interactables.push({ id: inter.itemId, ...inter });
      studySeats.push(seatObj);
    });

    decoGroup.add(tableG);
    colliders.push({ x: tx, z: tz, hw: deskW * 0.5 + 0.06, hd: deskD * 0.5 + 0.06 });

    addIlluminatedBookshelf(decoGroup, bag, st, woodDarkM, ledStripM, -W * 0.5 + 0.26, floorY, -1.35, Math.PI * 0.5, 2, 1.66);
    addIlluminatedBookshelf(decoGroup, bag, st, woodDarkM, ledStripM, -W * 0.5 + 0.26, floorY,  1.40, Math.PI * 0.5, 5, 1.66);
    colliders.push({ x: -W * 0.5 + 0.30, z: 0.02, hw: 0.32, hd: 2.38 });
    addCozyFloorLamp(decoGroup, bag, st, ledStripM, W * 0.5 - 0.72, floorY, D * 0.5 - 0.82);
    addPottedPlant(decoGroup, bag, -W * 0.5 + 0.78, floorY, D * 0.5 - 0.75, 0.94, 1);
  } else {
    // ===== 12 座公共精品自习室：8 座半包静音木格卡座 + 4 座西窗全景吧台阅读位 =====
    const deskH = 0.74;
    let seatSeq = 0;

    // A) 中央学习主场：2 排 × 2 列 精品半包木格双人卡座（8 个沉浸卡座学习位 A1–A4 / B1–B4）
    const rowZs = [-1.40, 1.75];
    const colXs = [-2.15, 1.25];
    const deskW = 2.52;
    const deskD = 0.88;

    rowZs.forEach((rz, rIdx) => {
      const rowLetter = rIdx === 0 ? 'A' : 'B';
      colXs.forEach((cx, cIdx) => {
        const dg = new THREE.Group();
        dg.position.set(cx, floorY, rz);
        // 实木桌面 + 稳重木桌腿
        bag.box(dg, deskW, 0.075, deskD, deskTopM, 0, deskH, 0);
        for (const lx of [-deskW * 0.5 + 0.14, deskW * 0.5 - 0.14]) {
          for (const lz of [-deskD * 0.5 + 0.10, deskD * 0.5 - 0.10]) {
            bag.box(dg, 0.075, deskH, 0.075, deskLegM, lx, deskH * 0.5, lz);
          }
        }
        // 半包围实木静音卡座挡板（前挡板 + 左中右三道包裹耳板 + 上方悬挑书格与暖光 LED 灯带！）
        const hudH = 0.44;
        bag.box(dg, deskW, hudH, 0.055, carrelM, 0, deskH + hudH * 0.5 + 0.02, -deskD * 0.5 + 0.028, 0, 0, 0, false, true);
        for (const sx of [-deskW * 0.5 + 0.028, 0, deskW * 0.5 - 0.028]) {
          bag.box(dg, 0.055, hudH, deskD * 0.76, carrelM, sx, deskH + hudH * 0.5 + 0.02, -deskD * 0.12, 0, 0, 0, false, true);
        }
        // 卡座顶部置物小书架 + 底部嵌入式暖光灯带（每个卡座都散发出温馨光晕！）
        bag.box(dg, deskW - 0.06, 0.042, 0.24, carrelM, 0, deskH + hudH + 0.02, -deskD * 0.5 + 0.14, 0, 0, 0, false, true);
        bag.box(dg, deskW - 0.22, 0.018, 0.028, ledStripM, 0, deskH + hudH - 0.012, -deskD * 0.5 + 0.20, 0, 0, 0, false, false);
        // 卡座小挡板上几本迷你立书与暖黄便利贴
        bag.box(dg, 0.18, 0.14, 0.018, bag.mat(0xf8e39c), -0.45, deskH + 0.24, -deskD * 0.5 + 0.062, 0, 0, 0.04, false, false);
        bag.box(dg, 0.16, 0.13, 0.018, bag.mat(0xbfe4cc),  0.48, deskH + 0.25, -deskD * 0.5 + 0.062, 0, 0, -0.05, false, false);

        addSoftShadowPad(dg, bag, deskW + 0.46, deskD + 0.52, 0, 0.009, 0.08, 0.22);
        decoGroup.add(dg);
        colliders.push({ x: cx, z: rz, hw: deskW * 0.5 + 0.05, hd: deskD * 0.5 + 0.05 });

        for (let half = 0; half < 2; half++) {
          seatSeq++;
          const seatCode = `${rowLetter}${cIdx * 2 + half + 1}`;
          const localX = half === 0 ? -0.62 : 0.62;
          const sx = cx + localX;
          const sz = rz + 0.70;
          addDeskLampAndProps(dg, bag, st, ledStripM, localX, deskH + 0.038, 0.12, seatSeq, 1);
          const chairG = addStudyChair(decoGroup, bag, sx, floorY, sz, Math.PI, chairSeatM, chairCushM, chairLegM);
          const seatObj = {
            seatId: seatCode,
            x: +sx.toFixed(3),
            y: floorY,
            z: +sz.toFixed(3),
            yaw: Math.PI,
            seatMode: 'study_desk',
            label: `${seatCode} 静音卡座`,
            exitX: +sx.toFixed(3),
            exitZ: +(sz + 0.64).toFixed(3),
          };
          const inter = {
            kind: 'seat_spot',
            itemId: `study_seat_${seatCode}`,
            seatType: 'study_desk',
            seatId: seatCode,
            x: seatObj.x,
            z: seatObj.z,
            y: floorY,
            rot: Math.PI,
            icon: '',
            short: '入座',
            title: `${seatObj.label}（点击坐下自习）`,
            radius: 1.9,
            seats: [seatObj],
            mesh: chairG,
          };
          chairG.userData.vcInteract = inter;
          interactables.push({ id: inter.itemId, ...inter });
          studySeats.push(seatObj);
        }
      });
    });

    // B) 西窗通长景观自习吧台（紧贴西墙全景大窗，4 个窗边沐光学习位 W1–W4！）
    const wDeskX = -W * 0.5 + 0.50;
    const wDeskD = 7.20;
    const wDeskW = 0.74;
    const wg = new THREE.Group();
    wg.position.set(wDeskX, floorY, -0.15);
    bag.box(wg, wDeskW, 0.075, wDeskD, deskTopM, 0, deskH, 0);
    for (const lz of [-wDeskD * 0.5 + 0.20, -1.2, 1.2, wDeskD * 0.5 - 0.20]) {
      bag.box(wg, 0.07, deskH, 0.07, deskLegM,  wDeskW * 0.5 - 0.10, deskH * 0.5, lz);
      bag.box(wg, 0.07, deskH, 0.07, deskLegM, -wDeskW * 0.5 + 0.10, deskH * 0.5, lz);
    }
    addSoftShadowPad(wg, bag, wDeskW + 0.40, wDeskD + 0.35, 0.08, 0.009, 0, 0.20);
    decoGroup.add(wg);
    colliders.push({ x: wDeskX, z: -0.15, hw: wDeskW * 0.5 + 0.05, hd: wDeskD * 0.5 + 0.05 });

    const winSeatZs = [-2.95, -1.25, 0.85, 2.55];
    winSeatZs.forEach((sz, idx) => {
      seatSeq++;
      const seatCode = `W${idx + 1}`;
      const localZ = sz - (-0.15);
      // 面向西窗的独立书桌微组（旋转 -90° 让台灯自然贴窗沿、书本正对就座者！）
      const propG = new THREE.Group();
      propG.position.set(0.0, 0, localZ);
      propG.rotation.y = Math.PI * 0.5;
      addDeskLampAndProps(propG, bag, st, ledStripM, 0, deskH + 0.038, 0.06, seatSeq + 10, 1);
      wg.add(propG);
      const sx = wDeskX + 0.68;
      const chairG = addStudyChair(decoGroup, bag, sx, floorY, sz, -Math.PI * 0.5, chairSeatM, chairCushM, chairLegM);
      const seatObj = {
        seatId: seatCode,
        x: +sx.toFixed(3),
        y: floorY,
        z: +sz.toFixed(3),
        yaw: -Math.PI * 0.5,
        seatMode: 'study_desk',
        label: `${seatCode} 靠窗景观位`,
        exitX: +(sx + 0.64).toFixed(3),
        exitZ: +sz.toFixed(3),
      };
      const inter = {
        kind: 'seat_spot',
        itemId: `study_seat_${seatCode}`,
        seatType: 'study_desk',
        seatId: seatCode,
        x: seatObj.x,
        z: seatObj.z,
        y: floorY,
        rot: -Math.PI * 0.5,
        icon: '',
        short: '入座',
        title: `${seatObj.label}（点击坐下自习）`,
        radius: 1.9,
        seats: [seatObj],
        mesh: chairG,
      };
      chairG.userData.vcInteract = inter;
      interactables.push({ id: inter.itemId, ...inter });
      studySeats.push(seatObj);
    });

    // C) 北墙左侧发光大书架 + 东侧氛围落地灯与绿植（填满边角，零冷清死角！）
    addIlluminatedBookshelf(decoGroup, bag, st, woodDarkM, ledStripM, -4.65, floorY, -D * 0.5 + 0.28, 0, 1, 2.20);
    colliders.push({ x: -4.65, z: -D * 0.5 + 0.30, hw: 1.15, hd: 0.32 });

    addCozyFloorLamp(decoGroup, bag, st, ledStripM, W * 0.5 - 0.85, floorY, D * 0.5 - 1.15);
    addCozyFloorLamp(decoGroup, bag, st, ledStripM, -W * 0.5 + 0.78, floorY, D * 0.5 - 0.85);
    addPottedPlant(decoGroup, bag, W * 0.5 - 0.82, floorY, 1.45, 1.18, 0);
    addPottedPlant(decoGroup, bag, -2.95, floorY, -D * 0.5 + 0.68, 0.96, 1);
    addPottedPlant(decoGroup, bag, 2.65, floorY, D * 0.5 - 0.82, 0.94, 0);
  }

  // 全场景静态合批（保留每把可点击入座的 chairG / stoolG 独立交互节点）+ 统一水彩像素着色！
  batchStaticSubtree(group, bag, {
    skipNode: (o) => Boolean(o.userData?.vcInteract),
  });
  applyCampusPixelShading(group);

  const bMaxX = +(W * 0.5 - 0.52).toFixed(2);
  const bMaxZ = +(D * 0.5 - 0.52).toFixed(2);
  const spawnPoint = isPrivate
    ? { x: 0.05, z: +(D * 0.5 - 1.05).toFixed(2) }
    : { x: -0.25, z: +(D * 0.5 - 0.95).toFixed(2) };

  return {
    group,
    decoGroup,
    decoMeshes,
    interactables,
    studySeats,
    roomKind: 'study',
    styleId: st.id,
    styleName: st.label,
    lightingMood: st.lightingMood,
    templateId: isPrivate ? 'study_private_4' : 'study_public_12',
    sizeTier: isPrivate ? 'XS' : 'M',
    spaceMode: 'indoor',
    yardMeta: null,
    roomDims: {
      w: W,
      d: D,
      h: H,
      camBaseH: isPrivate ? 15.0 : 19.6,
      camMinW: isPrivate ? 17.2 : 24.4,
      camTargetX: isPrivate ? -0.10 : -0.25,
      camTargetZ: isPrivate ? 0.0 : -0.10,
    },
    getFloorY: () => floorY,
    items: [],
    customProps: [],
    bounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: bMaxZ },
    indoorBounds: { minX: -bMaxX, maxX: bMaxX, minZ: -bMaxZ, maxZ: bMaxZ },
    colliders,
    spawnPoint,
    roamAnchors: [spawnPoint],
    dispose: () => bag.dispose(),
  };
}
