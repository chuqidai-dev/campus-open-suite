import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from './campus-uniforms.js';
import { applyCampusPixelShading } from './pixel-shading.js';

/**
 * 北航学院路 3D 校园 · 北京冬雪互动系统（v1.0）
 *
 * 核心功能：
 * 1. 全局学院路室外雪景总控（驱动 pixel-shading / foliage-3to2 / cozy-trees 的共享 uSnowAmount，进室内或切其他校区自动归零）；
 * 2. 轻量 3D 飘雪粒子（1 个 THREE.Points，围绕相机焦点无缝循环飘落，0 闪烁、极低开销）；
 * 3. 雪地步行脚印池（1 个 THREE.InstancedMesh 最多 180 只左右交替脚印，按行走距离 11m~18m + 时间双平滑淡出消融）；
 * 4. 限定互动「堆雪人」：生成可爱北航风格 3D 像素雪人，每人最多 5 个（第 6 个顶掉第 1 个）、存活 3 分钟、支持联机同步，
 *    点击雪人头顶出现与普通角色同款白色名字「谁谁谁堆的雪人」；
 * 5. 限时互动「扔雪球」：选目标瞄准（在线同学 / 校园行人 NPC / 空地）+ 抛物线飞行轨迹 + 命中雪花爆裂 + 对方受击糊脸甩雪。
 */

export const SNOWMAN_MAX_PER_USER = 5;
export const SNOWMAN_TTL_MS = 3 * 60 * 1000; // 3 分钟
export const SNOWBALL_MAX_CARRY = 3;
export const SNOWBALL_CRAFT_CD_MS = 30 * 1000; // 30 秒搓 1 个雪球
export const SNOW_HP_MAX = 5;
export const SNOW_HP_REGEN_MS = 30 * 1000; // 30 秒回 1 格血
export const SNOW_KO_SHIELD_MS = 10 * 1000; // 昏倒起身后 10 秒防连晕护盾
export const SNOW_SHOVEL_CD_MS = 5 * 60 * 1000; // 铲雪人冷却 5 分钟
const SNOWMAN_GLOBAL_CAP = 300;
const FOOTPRINT_MAX = 280;
const FOOTPRINT_STEP_DIST = 0.44;
const FOOTPRINT_FADE_START_M = 2.4;
const FOOTPRINT_FADE_END_M = 7.0;
const FOOTPRINT_MAX_AGE_S = 4.2;
const TIRE_TRACK_MAX = 320;
const TIRE_TRACK_STEP_DIST = 0.44;
const TIRE_FADE_START_M = 18.0;
const TIRE_FADE_END_M = 30.0;
const TIRE_MAX_AGE_S = 24.0;
const ICE_MARK_MAX = 220;
const ICE_MARK_STEP_DIST = 0.28;
const ICE_MARK_FADE_START_M = 1.8;
const ICE_MARK_FADE_END_M = 6.2;
const ICE_MARK_MAX_AGE_S = 3.2;

// 学院路一级可开车主干道（与服务端 tools/online.js 共享同一套世界坐标矩形）
export const PRIMARY_DRIVABLE_ROADS = [
  { minX: -163, maxX: 506, minZ: -669, maxZ: -647 },     // 北四环中路（1:1北展24m）
  { minX: -156, maxX: 496, minZ: -491, maxZ: -477 },     // 校园北路
  { minX: -156, maxX: 118, minZ: -341.2, maxZ: -332.5 }, // 校园中路西段
  { minX: 260, maxX: 496, minZ: -345, maxZ: -331 },      // 校园中路东段
  { minX: -156, maxX: 496, minZ: -123.5, maxZ: -108.5 }, // 校园南路（含东门与南路连接段）
  { minX: -163, maxX: 506, minZ: 94.5, maxZ: 105.5 },    // 南边界路
  { minX: -163, maxX: -149, minZ: -669, maxZ: 105 },     // 校园西路
  { minX: 104.5, maxX: 119.5, minZ: -658, maxZ: 105 },   // 校园东路（含东路南延段）
  { minX: 259.5, maxX: 272.5, minZ: -116, maxZ: 105 },   // 科技园路
  { minX: 486, maxX: 506, minZ: -669, maxZ: 105 },       // 学院路
];

export function isOnPrimaryDrivableRoad(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz) || wx > 1050) return false;
  for (let i = 0; i < PRIMARY_DRIVABLE_ROADS.length; i++) {
    const r = PRIMARY_DRIVABLE_ROADS[i];
    if (wx >= r.minX && wx <= r.maxX && wz >= r.minZ && wz <= r.maxZ) return true;
  }
  return false;
}

// 雪人 5-bit 装扮位掩码（0 = 原始光秃秃三球+眼+手）：bit0 眼镜 | bit1 红围巾 | bit2 蓝围巾 | bit3 礼帽 | bit4 毛线帽
export const SNOWMAN_DECO_OPTIONS = [
  { bit: 1, label: '眼镜' },
  { bit: 2, label: '红围巾', exclusiveBit: 4 },
  { bit: 4, label: '蓝围巾', exclusiveBit: 2 },
  { bit: 8, label: '礼帽', exclusiveBit: 16 },
  { bit: 16, label: '毛线帽', exclusiveBit: 8 },
];

export function sanitizeSnowmanMask(raw) {
  let mask = Math.floor(Number(raw) || 0) & 31;
  if ((mask & 2) && (mask & 4)) mask &= ~4;
  if ((mask & 8) && (mask & 16)) mask &= ~16;
  return mask;
}

export function toggleSnowmanDecoBit(mask, bit) {
  const cur = sanitizeSnowmanMask(mask);
  const opt = SNOWMAN_DECO_OPTIONS.find((o) => o.bit === bit);
  if (!opt) return cur;
  if (cur & bit) return cur & ~bit;
  let next = cur | bit;
  if (opt.exclusiveBit) next &= ~opt.exclusiveBit;
  return sanitizeSnowmanMask(next);
}

function createIceMarkTexture() {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / (S - 1);
    const yFade = Math.min(1, Math.min(v / 0.14, (1 - v) / 0.14));
    for (let x = 0; x < S; x++) {
      const nx = (x / (S - 1)) * 2 - 1;
      const ax = Math.abs(nx);
      // 冰刀在明亮冰面上切出的清晰刻槽：中间冷冰蓝细刻缝 + 两侧微白刮霜亮边
      const groove = Math.exp(-Math.pow(ax / 0.28, 2));
      const frostRim = Math.exp(-Math.pow((ax - 0.56) / 0.24, 2));
      const glint = 0.90 + 0.10 * Math.sin(v * Math.PI * 6 + nx * 2.5);
      const a = yFade * Math.min(1, groove * 0.92 + frostRim * 0.62) * glint;
      const idx = (y * S + x) * 4;
      const rimMix = Math.min(1, frostRim * 1.15);
      data[idx] = Math.round((118 + rimMix * 134));
      data[idx + 1] = Math.round((162 + rimMix * 90));
      data[idx + 2] = Math.round((204 + rimMix * 51));
      data[idx + 3] = Math.round(a * 242);
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.flipY = true;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFootprintTexture() {
  // 像素小人双块立体脚印（16×22 邻近采样像素艺术：前大脚掌块 + 雪脊足弓 + 后小脚跟块，带深紫蓝厚雪凹陷壁与暖白受光雪唇）
  const W = 16;
  const H = 22;
  const data = new Uint8Array(W * H * 4);
  const setPx = (x, y, r, g, b, a) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const idx = (y * W + x) * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = a;
  };
  // 辅助绘制带 3D 凹陷厚雪质感的单块像素脚窝（左上深薰衣草蓝阴影壁 + 中间冰蓝压坑 + 右下挤起暖白受光雪边）
  const drawBlock = (x0, x1, y0, y1) => {
    // 1) 外圈受光挤起的厚雪亮唇（偏右下与外缘，营造下陷厚度感）
    for (let y = y0 - 1; y <= y1 + 1; y++) {
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const isCorner = (x === x0 - 1 || x === x1 + 1) && (y === y0 - 1 || y === y1 + 1);
        if (isCorner) continue;
        const onSunRim = (x === x1 + 1 || y === y0 - 1);
        if (onSunRim) {
          // 暖奶白雪唇高光
          setPx(x, y, 255, 251, 240, 215);
        } else {
          // 清透淡冰蓝雪沿
          setPx(x, y, 224, 236, 252, 165);
        }
      }
    }
    // 2) 凹陷脚窝内壁与底面（flipY=true，y 越大越靠脚尖前端）
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const isDeepWall = (y === y1 || x === x0);
        const isInnerShadow = (y === y1 - 1 || x === x0 + 1);
        const isBounce = (x === x1 || y === y0);
        if (isDeepWall) {
          // 深莫奈紫蓝阴影内壁（直接体现积雪厚度！）
          setPx(x, y, 74, 92, 146, 248);
        } else if (isInnerShadow) {
          // 次深冷薰衣草蓝压实坑壁
          setPx(x, y, 102, 124, 178, 240);
        } else if (isBounce) {
          // 坑底受光反光冰蓝（柔化硬块、增加通透层次）
          setPx(x, y, 160, 184, 224, 222);
        } else {
          // 坑底柔和冰紫蓝雪窝
          setPx(x, y, 130, 156, 204, 235);
        }
      }
    }
  };

  // 后方小像素块（脚跟，偏窄圆润像素块：宽 6 × 长 6）
  drawBlock(5, 10, 2, 7);
  // 前方大像素块（脚掌，更宽更长：宽 10 × 长 9，中间 y=8..9 留清晰像素雪脊足弓）
  drawBlock(3, 12, 10, 18);

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.flipY = true;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTireTrackTexture() {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / (S - 1);
    // 纵向边缘软羽化，使连续车辙无缝衔接无硬截断
    const yFade = Math.min(1, Math.min(v / 0.16, (1 - v) / 0.16));
    for (let x = 0; x < S; x++) {
      const nx = (x / (S - 1)) * 2 - 1;
      const ax = Math.abs(nx);
      const idx = (y * S + x) * 4;
      if (ax < 0.96) {
        const inner = Math.max(0, 1 - Math.pow(ax / 0.82, 2));
        const tread = 0.82 + 0.18 * Math.sin(v * Math.PI * 10 + ax * 2.2);
        const rim = Math.exp(-Math.pow((ax - 0.86) / 0.10, 2));
        const r = Math.round((68 + rim * 162) * tread);
        const g = Math.round((92 + rim * 148) * tread);
        const b = Math.round((132 + rim * 118) * tread);
        const alpha = yFade * Math.min(1, inner * 0.80 + rim * 0.34);
        data[idx] = Math.min(255, r);
        data[idx + 1] = Math.min(255, g);
        data[idx + 2] = Math.min(255, b);
        data[idx + 3] = Math.round(alpha * 255);
      } else {
        data[idx] = 240;
        data[idx + 1] = 248;
        data[idx + 2] = 255;
        data[idx + 3] = 0;
      }
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.flipY = true;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAimRingTexture() {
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

let _snowmanAssets = null;
function getSnowmanAssets() {
  if (_snowmanAssets) return _snowmanAssets;
  const snowM = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.92, metalness: 0.0 });
  snowM.userData.noSnow = true;
  const snowBaseM = new THREE.MeshStandardMaterial({ color: 0xe6f0fc, roughness: 0.95, metalness: 0.0 });
  snowBaseM.userData.noSnow = true;
  const coalM = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.85, metalness: 0.0 });
  coalM.userData.noSnow = true;
  const carrotM = new THREE.MeshStandardMaterial({ color: 0xee6a24, roughness: 0.80, metalness: 0.0 });
  carrotM.userData.noSnow = true;
  const twigM = new THREE.MeshStandardMaterial({ color: 0x5c3c26, roughness: 0.92, metalness: 0.0 });
  twigM.userData.noSnow = true;
  const scarfBlueM = new THREE.MeshStandardMaterial({ color: 0x2d68c4, roughness: 0.88, metalness: 0.0 });
  scarfBlueM.userData.noSnow = true;
  const scarfRedM = new THREE.MeshStandardMaterial({ color: 0xc83a46, roughness: 0.88, metalness: 0.0 });
  scarfRedM.userData.noSnow = true;
  const scarfGoldM = new THREE.MeshStandardMaterial({ color: 0xe4a832, roughness: 0.88, metalness: 0.0 });
  scarfGoldM.userData.noSnow = true;
  const hatDarkM = new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.86, metalness: 0.0 });
  hatDarkM.userData.noSnow = true;
  const beanieKnitM = new THREE.MeshStandardMaterial({ color: 0xd9843b, roughness: 0.92, metalness: 0.0 });
  beanieKnitM.userData.noSnow = true;
  const glassFrameM = new THREE.MeshStandardMaterial({ color: 0x1d222c, roughness: 0.55, metalness: 0.22 });
  glassFrameM.userData.noSnow = true;
  const glassLensM = new THREE.MeshStandardMaterial({
    color: 0x9bd6f2,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.44,
  });
  glassLensM.userData.noSnow = true;
  const pomM = new THREE.MeshStandardMaterial({ color: 0xfaf6ee, roughness: 0.94, metalness: 0.0 });
  pomM.userData.noSnow = true;

  _snowmanAssets = {
    snowM, snowBaseM, coalM, carrotM, twigM,
    scarfRedM, scarfBlueM, hatDarkM, beanieKnitM, glassFrameM, glassLensM, pomM,
    moundGeo: new THREE.CylinderGeometry(0.42, 0.50, 0.08, 10),
    botGeo: new THREE.IcosahedronGeometry(0.37, 1),
    midGeo: new THREE.IcosahedronGeometry(0.28, 1),
    headGeo: new THREE.IcosahedronGeometry(0.21, 1),
    eyeGeo: new THREE.BoxGeometry(0.044, 0.044, 0.044),
    carrotGeo: new THREE.ConeGeometry(0.036, 0.19, 6),
    scarfRingGeo: new THREE.CylinderGeometry(0.22, 0.24, 0.088, 10),
    scarfTailGeo: new THREE.BoxGeometry(0.088, 0.25, 0.036),
    twigGeo: new THREE.CylinderGeometry(0.018, 0.026, 0.42, 5),
    twigForkGeo: new THREE.CylinderGeometry(0.012, 0.016, 0.14, 5),
    hatBrimGeo: new THREE.CylinderGeometry(0.25, 0.26, 0.042, 12),
    hatCrownGeo: new THREE.CylinderGeometry(0.16, 0.19, 0.21, 12),
    hatBeanieGeo: new THREE.SphereGeometry(0.205, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatPomGeo: new THREE.IcosahedronGeometry(0.058, 0),
    glassRimHGeo: new THREE.BoxGeometry(0.11, 0.016, 0.020),
    glassRimVGeo: new THREE.BoxGeometry(0.016, 0.088, 0.020),
    glassBridgeGeo: new THREE.BoxGeometry(0.052, 0.016, 0.018),
    glassTempleGeo: new THREE.BoxGeometry(0.014, 0.016, 0.19),
    glassLensGeo: new THREE.BoxGeometry(0.084, 0.062, 0.008),
    ballGeo: new THREE.IcosahedronGeometry(0.125, 1),
    puffGeo: new THREE.IcosahedronGeometry(0.052, 0),
    burstGeo: new THREE.BoxGeometry(0.075, 0.075, 0.075),
    ringGeo: new THREE.RingGeometry(0.16, 0.28, 18),
    ringMat: new THREE.MeshBasicMaterial({
      color: 0xe6f4ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    puffMat: new THREE.MeshBasicMaterial({
      color: 0xf4faff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
    burstIceMat: new THREE.MeshBasicMaterial({
      color: 0xbce4ff,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    }),
  };
  return _snowmanAssets;
}

function applySnowmanAccessories(mesh, mask) {
  const acc = mesh?.userData?._accessories;
  if (!acc) return;
  const m = sanitizeSnowmanMask(mask);
  acc.glasses.visible = !!(m & 1);
  acc.scarfRed.visible = !!(m & 2);
  acc.scarfBlue.visible = !!(m & 4);
  acc.hatTop.visible = !!(m & 8);
  acc.hatBeanie.visible = !!(m & 16);
}

function buildSnowmanMesh(mask = 0) {
  const A = getSnowmanAssets();
  const safeMask = sanitizeSnowmanMask(mask);
  const g = new THREE.Group();
  g.name = 'Campus_Snowman';
  g.userData.noSnow = true;

  const mound = new THREE.Mesh(A.moundGeo, A.snowBaseM);
  mound.position.y = 0.04;
  mound.receiveShadow = true;
  g.add(mound);

  // 第 1 球（下身大雪球）
  const tier1 = new THREE.Group();
  const bot = new THREE.Mesh(A.botGeo, A.snowM);
  bot.position.y = 0.34;
  bot.scale.set(1.06, 0.92, 1.06);
  bot.castShadow = true;
  bot.receiveShadow = true;
  tier1.add(bot);
  g.add(tier1);

  // 第 2 球（中身雪球 + 树枝双手；初始光秃秃无围巾）
  const tier2 = new THREE.Group();
  const mid = new THREE.Mesh(A.midGeo, A.snowM);
  mid.position.y = 0.78;
  mid.scale.set(1.04, 0.95, 1.04);
  mid.castShadow = true;
  mid.receiveShadow = true;
  tier2.add(mid);

  // 树枝双臂（活泼微微张开）
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.25, 0.84, 0.02);
    arm.rotation.set(0.10, 0, -side * 1.06);
    const stick = new THREE.Mesh(A.twigGeo, A.twigM);
    stick.position.y = 0.20;
    stick.castShadow = true;
    const fork = new THREE.Mesh(A.twigForkGeo, A.twigM);
    fork.position.set(side * 0.04, 0.34, 0.02);
    fork.rotation.z = -side * 0.65;
    arm.add(stick, fork);
    tier2.add(arm);
  }

  // 可装扮配件：红围巾 / 蓝围巾（默认隐藏，点击雪人装扮切换）
  const makeScarf = (mat) => {
    const sg = new THREE.Group();
    const ring = new THREE.Mesh(A.scarfRingGeo, mat);
    ring.position.y = 0.985;
    ring.castShadow = true;
    const tail = new THREE.Mesh(A.scarfTailGeo, mat);
    tail.position.set(0.11, 0.85, 0.20);
    tail.rotation.set(-0.18, 0.16, 0.14);
    tail.castShadow = true;
    sg.add(ring, tail);
    sg.visible = false;
    return sg;
  };
  const scarfRed = makeScarf(A.scarfRedM);
  const scarfBlue = makeScarf(A.scarfBlueM);
  tier2.add(scarfRed, scarfBlue);
  g.add(tier2);

  // 第 3 球（头部雪球 + 煤球双眼；初始光秃秃无帽子眼镜）
  const tier3 = new THREE.Group();
  const head = new THREE.Mesh(A.headGeo, A.snowM);
  head.position.y = 1.18;
  head.castShadow = true;
  head.receiveShadow = true;
  tier3.add(head);

  const eyeL = new THREE.Mesh(A.eyeGeo, A.coalM);
  eyeL.position.set(-0.072, 1.22, 0.188);
  const eyeR = new THREE.Mesh(A.eyeGeo, A.coalM);
  eyeR.position.set(0.072, 1.22, 0.188);
  const nose = new THREE.Mesh(A.carrotGeo, A.carrotM);
  nose.position.set(0, 1.175, 0.265);
  nose.rotation.x = Math.PI * 0.5;
  tier3.add(eyeL, eyeR, nose);

  // 可装扮配件：像素风细框眼镜
  const glasses = new THREE.Group();
  glasses.position.set(0, 1.21, 0.212);
  for (const sx of [-0.074, 0.074]) {
    const topBar = new THREE.Mesh(A.glassRimHGeo, A.glassFrameM);
    topBar.position.set(sx, 0.036, 0);
    const botBar = new THREE.Mesh(A.glassRimHGeo, A.glassFrameM);
    botBar.position.set(sx, -0.036, 0);
    const leftBar = new THREE.Mesh(A.glassRimVGeo, A.glassFrameM);
    leftBar.position.set(sx - 0.047, 0, 0);
    const rightBar = new THREE.Mesh(A.glassRimVGeo, A.glassFrameM);
    rightBar.position.set(sx + 0.047, 0, 0);
    const lens = new THREE.Mesh(A.glassLensGeo, A.glassLensM);
    lens.position.set(sx, 0, -0.002);
    glasses.add(topBar, botBar, leftBar, rightBar, lens);
  }
  const bridge = new THREE.Mesh(A.glassBridgeGeo, A.glassFrameM);
  bridge.position.set(0, 0.010, 0);
  const templeL = new THREE.Mesh(A.glassTempleGeo, A.glassFrameM);
  templeL.position.set(-0.125, 0.014, -0.095);
  const templeR = new THREE.Mesh(A.glassTempleGeo, A.glassFrameM);
  templeR.position.set(0.125, 0.014, -0.095);
  glasses.add(bridge, templeL, templeR);
  glasses.visible = false;
  tier3.add(glasses);

  // 可装扮配件：礼帽（黑礼帽 + 红丝带）
  const hatTop = new THREE.Group();
  hatTop.position.set(0.01, 1.35, -0.01);
  hatTop.rotation.set(-0.07, 0, -0.10);
  const brim = new THREE.Mesh(A.hatBrimGeo, A.hatDarkM);
  brim.castShadow = true;
  const crown = new THREE.Mesh(A.hatCrownGeo, A.hatDarkM);
  crown.position.y = 0.11;
  crown.castShadow = true;
  const band = new THREE.Mesh(A.scarfRingGeo, A.scarfRedM);
  band.scale.set(0.82, 0.38, 0.82);
  band.position.y = 0.045;
  hatTop.add(brim, crown, band);
  hatTop.visible = false;
  tier3.add(hatTop);

  // 可装扮配件：毛线帽（暖金针织穹顶 + 奶油白卷边 + 毛绒白顶球）
  const hatBeanie = new THREE.Group();
  hatBeanie.position.set(0, 1.275, -0.01);
  hatBeanie.rotation.set(-0.13, 0, 0.11);
  const beanie = new THREE.Mesh(A.hatBeanieGeo, A.beanieKnitM);
  beanie.castShadow = true;
  const cuff = new THREE.Mesh(A.hatBrimGeo, A.pomM);
  cuff.scale.set(0.87, 1.15, 0.87);
  cuff.position.y = 0.015;
  const pom = new THREE.Mesh(A.hatPomGeo, A.pomM);
  pom.position.set(0, 0.225, -0.02);
  hatBeanie.add(beanie, cuff, pom);
  hatBeanie.visible = false;
  tier3.add(hatBeanie);

  g.add(tier3);

  g.userData._tiers = { tier1, tier2, tier3 };
  g.userData._accessories = { glasses, scarfRed, scarfBlue, hatTop, hatBeanie };
  applySnowmanAccessories(g, safeMask);
  return g;
}

export function createCampusSnowSystem({
  scene,
  player,
  getGroundY,
  getActiveCampusId,
  isInInterior,
  getCamera,
  getFocusPoint,
  getRemotePlayers,
  getPedestrians,
  getSelfOwner,
  showBanner,
  onSendSnowman,
  onSendSnowmanDeco,
  onSendSnowShovel,
  onSendSnowCraft,
  onSendSnowballThrow,
  onTriggerSelfAction,
  onSelfSnowballKo,
  isOnline,
  isTouchDevice = false,
  initialEnabled = false,
}) {
  const root = new THREE.Group();
  root.name = 'Campus_Snow_System';
  root.userData.noSnow = true;
  scene.add(root);

  let enabled = !!initialEnabled;
  let active = false;
  let snowMix = enabled ? 1.0 : 0.0;
  CAMPUS_3TO2_UNIFORMS.uSnowAmount.value = snowMix;

  // =========================================================================
  // 1. 天空 3D 中雪飘落粒子系统（1 个 GPU 驱动 THREE.Points，细雪粒比例 + 中雪丰沛雪量，0 CPU 逐粒开销）
  // =========================================================================
  const FLAKE_COUNT = isTouchDevice ? 2400 : 5800;
  const BOX_XZ = 86.0;
  const BOX_Y = 26.0;
  const flakePos = new Float32Array(FLAKE_COUNT * 3);
  const flakeSeed = new Float32Array(FLAKE_COUNT * 4); // [fallSpeed, swayFreq, phase, sizeMul]
  for (let i = 0; i < FLAKE_COUNT; i++) {
    flakePos[i * 3] = (Math.random() - 0.5) * BOX_XZ;
    flakePos[i * 3 + 1] = Math.random() * BOX_Y;
    flakePos[i * 3 + 2] = (Math.random() - 0.5) * BOX_XZ;
    flakeSeed[i * 4] = 1.65 + Math.random() * 1.85;
    flakeSeed[i * 4 + 1] = 0.60 + Math.random() * 0.95;
    flakeSeed[i * 4 + 2] = Math.random() * Math.PI * 2;
    flakeSeed[i * 4 + 3] = 0.60 + Math.random() * 0.78;
  }
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  flakeGeo.setAttribute('aSeed', new THREE.BufferAttribute(flakeSeed, 4));
  const flakeUniforms = {
    uTime: { value: 0 },
    uFocus: { value: new THREE.Vector3(0, 0, 0) },
    uBoxXZ: { value: BOX_XZ },
    uBoxY: { value: BOX_Y },
    uBaseSize: { value: isTouchDevice ? 3.1 : 2.9 },
    uPixelRatio: { value: Math.min(2, window.devicePixelRatio || 1) },
    uSnowMix: CAMPUS_3TO2_UNIFORMS.uSnowAmount,
    uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
  };
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: flakeUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uFocus;
      uniform float uBoxXZ;
      uniform float uBoxY;
      uniform float uBaseSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vSize;
      varying float vSpin;
      void main() {
        float fallSpd = aSeed.x;
        float swayFreq = aSeed.y;
        float ph = aSeed.z;
        float sizeMul = aSeed.w;
        float windX = uTime * 1.35 + sin(uTime * swayFreq + ph) * 1.25;
        float windZ = uTime * 0.62 + cos(uTime * swayFreq * 0.82 + ph * 1.3) * 0.95;
        float halfXZ = uBoxXZ * 0.5;
        float wx = uFocus.x + mod(position.x + windX - uFocus.x + halfXZ, uBoxXZ) - halfXZ;
        float wz = uFocus.z + mod(position.z + windZ - uFocus.z + halfXZ, uBoxXZ) - halfXZ;
        float localY = mod(position.y - uTime * fallSpd, uBoxY);
        float wy = max(0.05, uFocus.y - 1.5) + localY;
        vec4 mvPos = modelViewMatrix * vec4(wx, wy, wz, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float isOrtho = step(0.5, projectionMatrix[3][3]);
        float perspSz = clamp((uBaseSize * sizeMul * uPixelRatio) * (24.0 / max(6.0, -mvPos.z)), 1.8 * uPixelRatio, 5.1 * uPixelRatio);
        float orthoSz = clamp(uBaseSize * sizeMul * uPixelRatio * 0.98, 1.9 * uPixelRatio, 4.4 * uPixelRatio);
        float sz = mix(perspSz, orthoSz, isOrtho);
        gl_PointSize = sz;
        vSize = sz / max(1.0, uPixelRatio);
        vSpin = ph + uTime * (0.45 + swayFreq * 0.40);
        float yFade = smoothstep(0.0, 1.1, localY) * smoothstep(uBoxY, uBoxY - 2.8, localY);
        float nearFade = mix(smoothstep(2.6, 5.8, -mvPos.z), 1.0, isOrtho);
        vAlpha = yFade * nearFade * (0.76 + 0.24 * clamp(sizeMul - 0.5, 0.0, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSnowMix;
      uniform float uDayFactor;
      varying float vAlpha;
      varying float vSize;
      varying float vSpin;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float core = smoothstep(0.92, 0.16, r);
        float rim = smoothstep(1.0, 0.48, r) * (1.0 - core);
        // 细雪粒中雪质感：纯白亮芯，边缘微带淡薰衣草紫与暖黄微光
        float tintPhase = 0.5 + 0.5 * sin(vSpin * 1.7);
        vec3 rimCol = mix(vec3(0.84, 0.80, 1.00), vec3(1.00, 0.96, 0.84), tintPhase);
        vec3 dayCol = mix(rimCol, vec3(1.00, 1.00, 1.00), smoothstep(0.14, 0.64, core));
        vec3 col = dayCol * mix(0.78, 1.0, uDayFactor);
        float alpha = (core * 0.94 + rim * 0.42) * vAlpha * uSnowMix;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const flakePoints = new THREE.Points(flakeGeo, flakeMat);
  flakePoints.name = 'Campus_Snow_Flakes';
  flakePoints.frustumCulled = false;
  flakePoints.renderOrder = 3;
  flakePoints.userData.noPixelShade = true;
  flakePoints.userData.noSnow = true;
  root.add(flakePoints);

  // =========================================================================
  // 2. 雪地像素方块脚印池（1 个 THREE.InstancedMesh + 逐实例透明度，刚踩深→渐浅→约 5 秒平滑消融）
  // =========================================================================
  const fpTex = createFootprintTexture();
  const fpGeo = new THREE.PlaneGeometry(0.24, 0.34);
  fpGeo.rotateX(-Math.PI * 0.5);
  const fpAlphaArr = new Float32Array(FOOTPRINT_MAX);
  const fpAlphaAttr = new THREE.InstancedBufferAttribute(fpAlphaArr, 1);
  fpAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  fpGeo.setAttribute('aInstAlpha', fpAlphaAttr);
  const fpMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: fpTex },
    },
    vertexShader: /* glsl */ `
      attribute float aInstAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vAlpha = aInstAlpha;
        vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a <= 0.02) discard;
        // 刚踩深薰衣草蓝阴影壁+暖白厚雪雪唇（vAlpha≈0.95），随时间柔化变浅并透明消融
        vec3 shallowCol = vec3(0.88, 0.92, 0.98);
        vec3 col = mix(shallowCol, tex.rgb, smoothstep(0.06, 0.82, vAlpha));
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  fpMat.userData.noPixelShade = true;
  fpMat.userData.noSnow = true;
  const fpMesh = new THREE.InstancedMesh(fpGeo, fpMat, FOOTPRINT_MAX);
  fpMesh.name = 'Campus_Snow_Footprints';
  fpMesh.frustumCulled = false;
  fpMesh.renderOrder = 2;
  fpMesh.userData.noPixelShade = true;
  fpMesh.userData.noSnow = true;
  const _dummy = new THREE.Object3D();
  const _fpCol = new THREE.Color();
  const _fpBaseCol = new THREE.Color(0xffffff);
  const _fpMeltCol = new THREE.Color(0xf4f9ff);
  const footprints = new Array(FOOTPRINT_MAX);
  for (let i = 0; i < FOOTPRINT_MAX; i++) {
    footprints[i] = { active: false, x: 0, y: 0, z: 0, yaw: 0, side: 1, ownerKey: '', age: 0 };
    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    fpMesh.setMatrixAt(i, _dummy.matrix);
    fpAlphaArr[i] = 0;
  }
  fpMesh.instanceMatrix.needsUpdate = true;
  fpAlphaAttr.needsUpdate = true;
  root.add(fpMesh);

  let fpCursor = 0;
  const actorStepState = new Map(); // ownerKey -> { x, z, side, distAcc }

  function stampFootprint(ownerKey, x, y, z, yaw, side) {
    // 优先复用空闲槽，否则循环覆写最旧槽
    let slotIdx = -1;
    for (let i = 0; i < FOOTPRINT_MAX; i++) {
      const k = (fpCursor + i) % FOOTPRINT_MAX;
      if (!footprints[k].active) { slotIdx = k; break; }
    }
    if (slotIdx < 0) slotIdx = fpCursor;
    fpCursor = (slotIdx + 1) % FOOTPRINT_MAX;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fx = x + rightX * side * 0.14;
    const fz = z + rightZ * side * 0.14;
    const gndY = getGroundY ? getGroundY(fx, fz, y) : y;
    const fy = Math.max(y, gndY) + 0.055;
    const rec = footprints[slotIdx];
    rec.active = true;
    rec.x = fx;
    rec.y = fy;
    rec.z = fz;
    rec.yaw = yaw + side * 0.04;
    rec.side = side;
    rec.ownerKey = ownerKey;
    rec.age = 0;
  }

  // 2b. 雪地车辙池（1 个 THREE.InstancedMesh 最多 320 段：自行车单细辙 / 电车&摩托单宽辙 / 汽车双轮平行辙，按距离+时间双渐隐）
  const trTex = createTireTrackTexture();
  const trGeo = new THREE.PlaneGeometry(1.0, 1.0);
  trGeo.rotateX(-Math.PI * 0.5);
  const trMat = new THREE.MeshBasicMaterial({
    map: trTex,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  trMat.userData.noPixelShade = true;
  trMat.userData.noSnow = true;
  const trMesh = new THREE.InstancedMesh(trGeo, trMat, TIRE_TRACK_MAX);
  trMesh.name = 'Campus_Snow_TireTracks';
  trMesh.frustumCulled = false;
  trMesh.renderOrder = 2;
  trMesh.userData.noPixelShade = true;
  trMesh.userData.noSnow = true;
  const tireTracks = new Array(TIRE_TRACK_MAX);
  for (let i = 0; i < TIRE_TRACK_MAX; i++) {
    tireTracks[i] = { active: false, x: 0, y: 0, z: 0, yaw: 0, w: 0.16, len: 0.58, ownerKey: '', age: 0 };
    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    trMesh.setMatrixAt(i, _dummy.matrix);
    trMesh.setColorAt(i, _fpBaseCol);
  }
  trMesh.instanceMatrix.needsUpdate = true;
  if (trMesh.instanceColor) trMesh.instanceColor.needsUpdate = true;
  root.add(trMesh);

  let trCursor = 0;
  const vehicleTrackState = new Map(); // ownerKey -> { x, z }

  function stampTireSegment(ownerKey, cx, baseY, cz, yaw, width, segLen) {
    let slotIdx = -1;
    for (let i = 0; i < TIRE_TRACK_MAX; i++) {
      const k = (trCursor + i) % TIRE_TRACK_MAX;
      if (!tireTracks[k].active) { slotIdx = k; break; }
    }
    if (slotIdx < 0) slotIdx = trCursor;
    trCursor = (slotIdx + 1) % TIRE_TRACK_MAX;
    const gndY = getGroundY ? getGroundY(cx, cz, baseY) : baseY;
    const ty = Math.max(baseY, gndY) + 0.052;
    const rec = tireTracks[slotIdx];
    rec.active = true;
    rec.x = cx;
    rec.y = ty;
    rec.z = cz;
    rec.yaw = yaw;
    rec.w = width;
    rec.len = segLen;
    rec.ownerKey = ownerKey;
    rec.age = 0;
  }

  function updateVehicleTireTracks(ownerKey, x, y, z, yaw, vehMode) {
    // vehMode: '' | 'bike' | 'scooter' | 'car'
    if (!vehMode) {
      vehicleTrackState.delete(ownerKey);
      return;
    }
    let st = vehicleTrackState.get(ownerKey);
    if (!st) {
      vehicleTrackState.set(ownerKey, { x, z });
      return;
    }
    const dx = x - st.x;
    const dz = z - st.z;
    const d = Math.hypot(dx, dz);
    if (d > 8.0) {
      st.x = x; st.z = z;
      return;
    }
    if (d < TIRE_TRACK_STEP_DIST) return;
    const moveYaw = Math.atan2(dx, dz);
    const useYaw = Number.isFinite(moveYaw) ? moveYaw : yaw;
    const mx = (st.x + x) * 0.5;
    const mz = (st.z + z) * 0.5;
    const segLen = Math.min(1.45, Math.max(0.56, d * 1.18));
    if (vehMode === 'car') {
      // 汽车：左右双轮平行雪地压辙（轮距 ±0.70m，单辙宽 0.28m）
      const rx = Math.cos(useYaw) * 0.70;
      const rz = -Math.sin(useYaw) * 0.70;
      stampTireSegment(ownerKey, mx - rx, y, mz - rz, useYaw, 0.28, segLen);
      stampTireSegment(ownerKey, mx + rx, y, mz + rz, useYaw, 0.28, segLen);
    } else if (vehMode === 'scooter') {
      // 电动车 / 执勤摩托车：单条加宽清晰车痕（宽 0.22m）
      stampTireSegment(ownerKey, mx, y, mz, useYaw, 0.22, segLen);
    } else {
      // 自行车：单条纤细清晰车痕（宽 0.14m）
      stampTireSegment(ownerKey, mx, y, mz, useYaw, 0.14, segLen);
    }
    st.x = x;
    st.z = z;
  }

  function clearAllFootprints() {
    let dirty = false;
    for (let i = 0; i < FOOTPRINT_MAX; i++) {
      if (footprints[i].active) {
        footprints[i].active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        fpMesh.setMatrixAt(i, _dummy.matrix);
        fpAlphaArr[i] = 0;
        dirty = true;
      }
    }
    if (dirty) {
      fpMesh.instanceMatrix.needsUpdate = true;
      fpAlphaAttr.needsUpdate = true;
    }
    actorStepState.clear();

    let trDirty = false;
    for (let i = 0; i < TIRE_TRACK_MAX; i++) {
      if (tireTracks[i].active) {
        tireTracks[i].active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        trMesh.setMatrixAt(i, _dummy.matrix);
        trDirty = true;
      }
    }
    if (trDirty) trMesh.instanceMatrix.needsUpdate = true;
    vehicleTrackState.clear();

    let imDirty = false;
    for (let i = 0; i < ICE_MARK_MAX; i++) {
      if (iceMarks[i].active) {
        iceMarks[i].active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        iceMarkMesh.setMatrixAt(i, _dummy.matrix);
        iceAlphaArr[i] = 0;
        imDirty = true;
      }
    }
    if (imDirty) {
      iceMarkMesh.instanceMatrix.needsUpdate = true;
      iceAlphaAttr.needsUpdate = true;
    }
    iceTrackState.clear();
  }

  // 2c. 冰面滑冰冰刀划痕池（1 个 THREE.InstancedMesh + 逐实例透明度，身留一道短弧冰痕、前行尾部平滑消失）
  const iceMarkTex = createIceMarkTexture();
  const iceMarkGeo = new THREE.PlaneGeometry(1.0, 1.0);
  iceMarkGeo.rotateX(-Math.PI * 0.5);
  const iceAlphaArr = new Float32Array(ICE_MARK_MAX);
  const iceAlphaAttr = new THREE.InstancedBufferAttribute(iceAlphaArr, 1);
  iceAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  iceMarkGeo.setAttribute('aInstAlpha', iceAlphaAttr);
  const iceMarkMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: iceMarkTex },
    },
    vertexShader: /* glsl */ `
      attribute float aInstAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vAlpha = aInstAlpha;
        vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a <= 0.02) discard;
        gl_FragColor = vec4(tex.rgb, a);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  iceMarkMat.userData.noPixelShade = true;
  iceMarkMat.userData.noSnow = true;
  const iceMarkMesh = new THREE.InstancedMesh(iceMarkGeo, iceMarkMat, ICE_MARK_MAX);
  iceMarkMesh.name = 'Campus_Ice_SkateMarks';
  iceMarkMesh.frustumCulled = false;
  iceMarkMesh.renderOrder = 5;
  iceMarkMesh.userData.noPixelShade = true;
  iceMarkMesh.userData.noSnow = true;
  const iceMarks = new Array(ICE_MARK_MAX);
  for (let i = 0; i < ICE_MARK_MAX; i++) {
    iceMarks[i] = { active: false, x: 0, y: 0, z: 0, yaw: 0, w: 0.055, len: 0.42, ownerKey: '', age: 0 };
    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    iceMarkMesh.setMatrixAt(i, _dummy.matrix);
    iceAlphaArr[i] = 0;
  }
  iceMarkMesh.instanceMatrix.needsUpdate = true;
  iceAlphaAttr.needsUpdate = true;
  root.add(iceMarkMesh);

  let iceMarkCursor = 0;
  const iceTrackState = new Map(); // ownerKey -> { x, z, sprayAcc }

  function stampIceBladeSegment(ownerKey, cx, baseY, cz, yaw, width, segLen) {
    let slotIdx = -1;
    for (let i = 0; i < ICE_MARK_MAX; i++) {
      const k = (iceMarkCursor + i) % ICE_MARK_MAX;
      if (!iceMarks[k].active) { slotIdx = k; break; }
    }
    if (slotIdx < 0) slotIdx = iceMarkCursor;
    iceMarkCursor = (slotIdx + 1) % ICE_MARK_MAX;
    const gndY = getGroundY ? getGroundY(cx, cz, baseY) : baseY;
    const iy = Math.max(baseY, gndY) + 0.032;
    const rec = iceMarks[slotIdx];
    rec.active = true;
    rec.x = cx;
    rec.y = iy;
    rec.z = cz;
    rec.yaw = yaw;
    rec.w = width;
    rec.len = segLen;
    rec.ownerKey = ownerKey;
    rec.age = 0;
  }

  function spawnIceSpray(x, y, z, yaw, strong = false) {
    const A = getSnowmanAssets();
    const g = new THREE.Group();
    g.position.set(x, y + 0.06, z);
    g.userData.noSnow = true;
    const chunks = [];
    const cnt = strong ? 9 : 4;
    for (let i = 0; i < cnt; i++) {
      const m = new THREE.Mesh(A.puffGeo, i % 2 === 0 ? A.puffMat : A.burstIceMat);
      const spread = yaw + Math.PI * 0.5 + (Math.random() - 0.5) * 1.4;
      const spd = (strong ? 1.4 : 0.8) + Math.random() * (strong ? 1.6 : 0.9);
      const vy = 0.7 + Math.random() * (strong ? 1.5 : 0.9);
      const sc = (strong ? 0.55 : 0.40) + Math.random() * 0.45;
      m.scale.setScalar(sc);
      g.add(m);
      chunks.push({ mesh: m, vx: Math.sin(spread) * spd, vy, vz: Math.cos(spread) * spd, sc });
    }
    const ring = new THREE.Mesh(A.ringGeo, A.ringMat.clone());
    ring.rotation.x = Math.PI * 0.5;
    ring.scale.setScalar(0.001);
    ring.visible = false;
    g.add(ring);
    root.add(g);
    bursts.push({ group: g, chunks, ring, age: 0, dur: strong ? 0.44 : 0.30 });
  }

  function updateActorIceMarks(ownerKey, x, y, z, yaw, isSkating, isStopping = false, leanAbs = 0, airborne = false, dt = 0.016) {
    if (!isSkating || airborne) {
      iceTrackState.delete(ownerKey);
      return;
    }
    let st = iceTrackState.get(ownerKey);
    if (!st) {
      iceTrackState.set(ownerKey, { x, z, sprayAcc: 0 });
      return;
    }
    const dx = x - st.x;
    const dz = z - st.z;
    const d = Math.hypot(dx, dz);
    if (d > 6.0) {
      st.x = x; st.z = z;
      return;
    }
    if (d < ICE_MARK_STEP_DIST) return;
    const moveYaw = Math.atan2(dx, dz);
    const useYaw = Number.isFinite(moveYaw) ? moveYaw : yaw;
    const mx = (st.x + x) * 0.5;
    const mz = (st.z + z) * 0.5;
    const segLen = Math.min(1.25, Math.max(0.36, d * 1.24));
    const rx = Math.cos(useYaw) * 0.145;
    const rz = -Math.sin(useYaw) * 0.145;
    const bladeW = isStopping ? 0.145 : (leanAbs > 0.18 ? 0.105 : 0.075);
    stampIceBladeSegment(ownerKey, mx - rx, y, mz - rz, useYaw, bladeW, segLen);
    stampIceBladeSegment(ownerKey, mx + rx, y, mz + rz, useYaw, bladeW, segLen);
    st.sprayAcc += dt;
    if ((isStopping && st.sprayAcc >= 0.055) || (leanAbs > 0.22 && st.sprayAcc >= 0.12)) {
      st.sprayAcc = 0;
      spawnIceSpray(x, y, z, useYaw, isStopping);
    }
    st.x = x;
    st.z = z;
  }

  // =========================================================================
  // 3. 3D 可命名雪人系统（每人最多 5 个、存活 3 分钟、点击头顶显白字名）
  // =========================================================================
  const snowmanGroup = new THREE.Group();
  snowmanGroup.name = 'Campus_Snowmen_Group';
  snowmanGroup.userData.noSnow = true;
  root.add(snowmanGroup);

  const snowmen = new Map(); // id -> rec
  let selectedSnowmanId = null;
  let selectedSnowmanNameHideAt = 0;
  let localSnowmanSeq = 1;
  let lastBuildAt = 0;
  let lastShovelAt = 0;

  // 头顶白色名字标签（严格复用普通角色的 #overhead-layer > .oh-tag > .oh-name 白字样式，展示 3 秒后渐隐）
  let snowmanTagEl = null;
  let snowmanNameEl = null;
  function ensureSnowmanLabelEl() {
    if (snowmanTagEl && snowmanTagEl.isConnected) return snowmanTagEl;
    const layer = document.getElementById('overhead-layer');
    if (!layer) return null;
    const wrap = document.createElement('div');
    wrap.className = 'oh-tag snowman-oh-tag';
    wrap.style.display = 'none';
    const nm = document.createElement('span');
    nm.className = 'oh-name';
    wrap.appendChild(nm);
    layer.appendChild(wrap);
    snowmanTagEl = wrap;
    snowmanNameEl = nm;
    return wrap;
  }

  // 雪人旁极简竖排白字描边装扮选项（无外框、无底板、字体与称号同级，点击即给雪人戴上/摘下）
  let snowmanDecoMenuEl = null;
  let snowmanDecoBtns = [];
  function ensureSnowmanDecoMenuEl() {
    if (snowmanDecoMenuEl && snowmanDecoMenuEl.isConnected) return snowmanDecoMenuEl;
    const layer = document.getElementById('overhead-layer') || document.body;
    const menu = document.createElement('div');
    menu.id = 'snowman-deco-menu';
    menu.className = 'snowman-deco-menu';
    menu.style.display = 'none';
    menu.addEventListener('pointerdown', (e) => e.stopPropagation());
    menu.addEventListener('click', (e) => e.stopPropagation());
    snowmanDecoBtns = [];
    for (let i = 0; i < SNOWMAN_DECO_OPTIONS.length; i++) {
      const opt = SNOWMAN_DECO_OPTIONS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'snowman-deco-opt';
      btn.dataset.bit = String(opt.bit);
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!selectedSnowmanId) return;
        toggleSelectedSnowmanAccessory(opt.bit);
      });
      menu.appendChild(btn);
      snowmanDecoBtns.push({ bit: opt.bit, el: btn });
    }
    layer.appendChild(menu);
    snowmanDecoMenuEl = menu;
    return menu;
  }

  function refreshSnowmanDecoMenuState(mask) {
    const safe = sanitizeSnowmanMask(mask);
    for (let i = 0; i < snowmanDecoBtns.length; i++) {
      const item = snowmanDecoBtns[i];
      item.el.classList.toggle('is-on', !!(safe & item.bit));
    }
  }

  function setSnowmanDeco(id, mask, { broadcast = false } = {}) {
    const rec = id ? snowmen.get(String(id)) : null;
    if (!rec || rec.melting) return false;
    const nextMask = sanitizeSnowmanMask(mask);
    rec.variant = nextMask;
    rec.decoPopT = 0.24;
    applySnowmanAccessories(rec.mesh, nextMask);
    if (selectedSnowmanId === rec.id) refreshSnowmanDecoMenuState(nextMask);
    if (broadcast) {
      onSendSnowmanDeco?.({ id: rec.id, v: nextMask });
    }
    return true;
  }

  function toggleSelectedSnowmanAccessory(bit) {
    const rec = selectedSnowmanId ? snowmen.get(selectedSnowmanId) : null;
    if (!rec || rec.melting) {
      hideSnowmanLabel();
      return false;
    }
    const nextMask = toggleSnowmanDecoBit(rec.variant, bit);
    return setSnowmanDeco(rec.id, nextMask, { broadcast: true });
  }

  const SNOWMAN_LABEL_HOLD_MS = 3000;
  const SNOWMAN_LABEL_FADE_MS = 800;

  function hideSnowmanLabel() {
    selectedSnowmanId = null;
    selectedSnowmanNameHideAt = 0;
    if (snowmanTagEl) {
      snowmanTagEl.style.display = 'none';
      snowmanTagEl.style.opacity = '1';
    }
    if (snowmanDecoMenuEl) {
      snowmanDecoMenuEl.style.display = 'none';
    }
  }

  function selectSnowman(id) {
    const rec = id ? snowmen.get(id) : null;
    if (!rec || rec.melting) {
      hideSnowmanLabel();
      return false;
    }
    selectedSnowmanId = id;
    selectedSnowmanNameHideAt = Date.now() + SNOWMAN_LABEL_HOLD_MS + SNOWMAN_LABEL_FADE_MS;
    const tag = ensureSnowmanLabelEl();
    if (tag) tag.style.opacity = '1';
    if (snowmanNameEl) {
      const owner = String(rec.ownerName || '访客').trim() || '访客';
      snowmanNameEl.textContent = `${owner}堆的雪人`;
    }
    ensureSnowmanDecoMenuEl();
    refreshSnowmanDecoMenuState(rec.variant);
    return true;
  }

  function startMeltSnowman(id) {
    const rec = snowmen.get(id);
    if (!rec || rec.melting) return;
    rec.melting = true;
    rec.meltT = 0;
    if (selectedSnowmanId === id) hideSnowmanLabel();
  }

  function enforceOwnerSnowmanCap(ownerKey) {
    if (!ownerKey) return;
    const owned = [];
    for (const rec of snowmen.values()) {
      if (!rec.melting && rec.ownerKey === ownerKey) owned.push(rec);
    }
    if (owned.length <= SNOWMAN_MAX_PER_USER) return;
    owned.sort((a, b) => (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)));
    const excess = owned.length - SNOWMAN_MAX_PER_USER;
    for (let i = 0; i < excess; i++) {
      startMeltSnowman(owned[i].id);
    }
  }

  function enforceGlobalSnowmanCap() {
    let activeList = [];
    for (const rec of snowmen.values()) {
      if (!rec.melting) activeList.push(rec);
    }
    if (activeList.length <= SNOWMAN_GLOBAL_CAP) return;
    activeList.sort((a, b) => a.createdAt - b.createdAt);
    const excess = activeList.length - SNOWMAN_GLOBAL_CAP;
    for (let i = 0; i < excess; i++) startMeltSnowman(activeList[i].id);
  }

  function upsertSnowman(spec, { animate = false } = {}) {
    if (!spec || !spec.id) return null;
    const id = String(spec.id);
    const now = Date.now();
    const createdAt = Number.isFinite(Number(spec.createdAt)) ? Number(spec.createdAt) : now;
    const expiresAt = Number.isFinite(Number(spec.expiresAt)) ? Number(spec.expiresAt) : (createdAt + SNOWMAN_TTL_MS);
    if (expiresAt <= now) return null;

    if (snowmen.has(id)) {
      const existing = snowmen.get(id);
      existing.expiresAt = expiresAt;
      if (spec.ownerName) existing.ownerName = String(spec.ownerName);
      if (spec.variant !== undefined || spec.v !== undefined) {
        const nextMask = sanitizeSnowmanMask(spec.variant ?? spec.v ?? 0);
        if (existing.variant !== nextMask) {
          existing.variant = nextMask;
          applySnowmanAccessories(existing.mesh, nextMask);
          if (selectedSnowmanId === existing.id) refreshSnowmanDecoMenuState(nextMask);
        }
      }
      return existing;
    }

    const x = Number(spec.x) || 0;
    const z = Number(spec.z) || 0;
    const rawY = Number.isFinite(Number(spec.y)) ? Number(spec.y) : 0.08;
    const y = getGroundY ? getGroundY(x, z, rawY) : rawY;
    const yaw = Number(spec.yaw) || 0;
    const variant = sanitizeSnowmanMask(spec.variant ?? spec.v ?? 0);
    const ownerKey = String(spec.ownerKey || spec.ownerName || 'guest');
    const ownerName = String(spec.ownerName || '访客');

    const mesh = buildSnowmanMesh(variant);
    applyCampusPixelShading(mesh);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.userData.snowmanId = id;
    snowmanGroup.add(mesh);

    const rec = {
      id,
      ownerKey,
      ownerName,
      x, y, z, yaw, variant,
      createdAt,
      expiresAt,
      buildT: animate ? 0 : 10,
      decoPopT: 0,
      melting: false,
      meltT: 0,
      mesh,
    };
    if (animate) applySnowmanBuildProgress(rec, 0);
    snowmen.set(id, rec);
    enforceOwnerSnowmanCap(ownerKey);
    enforceGlobalSnowmanCap();
    return rec;
  }

  function applySnowmanBuildProgress(rec, t) {
    const tiers = rec.mesh?.userData?._tiers;
    if (!tiers) return;
    const easeOutBack = (u) => {
      const c = Math.max(0, Math.min(1, u));
      const inv = 1 - c;
      return 1 + 2.1 * Math.pow(-inv, 3) + 1.1 * Math.pow(-inv, 2);
    };
    const s1 = t <= 0 ? 0.001 : (t < 0.75 ? Math.max(0.001, easeOutBack(t / 0.75)) : 1);
    const s2 = t <= 0.65 ? 0.001 : (t < 1.45 ? Math.max(0.001, easeOutBack((t - 0.65) / 0.80)) : 1);
    const s3 = t <= 1.35 ? 0.001 : (t < 2.20 ? Math.max(0.001, easeOutBack((t - 1.35) / 0.85)) : 1);
    tiers.tier1.scale.setScalar(s1);
    tiers.tier2.scale.setScalar(s2);
    tiers.tier3.scale.setScalar(s3);
  }

  function syncSnowmenList(list) {
    if (!Array.isArray(list)) return;
    const serverIds = new Set();
    for (const item of list) {
      if (!item || !item.id) continue;
      serverIds.add(String(item.id));
      upsertSnowman(item, { animate: false });
    }
    // 同步移除已过期的服务端雪人（保留本机尚未回执的新建雪人）
    const now = Date.now();
    for (const [id, rec] of snowmen.entries()) {
      if (!id.startsWith('local_') && !serverIds.has(id) && now - rec.createdAt > 5000) {
        startMeltSnowman(id);
      }
    }
  }

  function buildSnowmanBySelf() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以堆雪人');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再堆雪人');
      return false;
    }
    if (player.flyActive) {
      showBanner?.('落地后再堆雪人');
      return false;
    }
    const now = Date.now();
    if (now - lastBuildAt < 3200) {
      showBanner?.('正在堆雪人，稍等片刻');
      return false;
    }
    lastBuildAt = now;
    const yaw = player.facingYaw || 0;
    const dist = 1.08;
    const sx = player.position.x + Math.sin(yaw) * dist;
    const sz = player.position.z + Math.cos(yaw) * dist;
    const sy = getGroundY ? getGroundY(sx, sz, player.position.y) : (player.position.y || 0.08);
    // 新堆的雪人初始光秃秃（三球 + 眼睛 + 手），点击雪人可在旁边逐一装扮
    const variant = 0;
    const owner = getSelfOwner ? getSelfOwner() : { ownerKey: 'local', ownerName: '我' };
    const id = `sm_${owner.ownerKey}_${now.toString(36)}_${localSnowmanSeq++}`;

    onTriggerSelfAction?.('snowman');
    upsertSnowman({
      id,
      ownerKey: owner.ownerKey,
      ownerName: owner.ownerName,
      x: sx,
      y: sy,
      z: sz,
      yaw: yaw + Math.PI, // 面向堆雪人的人
      variant,
      createdAt: now,
      expiresAt: now + SNOWMAN_TTL_MS,
    }, { animate: true });

    onSendSnowman?.({ id, x: sx, y: sy, z: sz, yaw: yaw + Math.PI, variant });

    // 统计当前拥有数量给轻量提示
    let myCnt = 0;
    for (const r of snowmen.values()) {
      if (!r.melting && r.ownerKey === owner.ownerKey) myCnt++;
    }
    showBanner?.(`已堆好雪人（${myCnt}/${SNOWMAN_MAX_PER_USER}），点击雪人可装扮配饰`);
    return true;
  }

  function shovelNearestSnowman() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以铲雪人');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再铲雪人');
      return false;
    }
    if (player.flyActive) {
      showBanner?.('落地后再铲雪人');
      return false;
    }
    const curAct = player.getAction ? player.getAction() : '';
    if (curAct === 'faint' || curAct === 'smoke') {
      showBanner?.('当前状态无法铲雪人');
      return false;
    }
    const now = Date.now();
    if (now < selfSnow.nextShovelAt) {
      const sec = Math.max(1, Math.ceil((selfSnow.nextShovelAt - now) / 1000));
      const tip = sec >= 60 ? `铲雪人冷却中，还需 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒` : `铲雪人冷却中，还需 ${sec} 秒`;
      showBanner?.(tip);
      return false;
    }
    if (now - lastShovelAt < 1100) return false;

    const px = player.position.x;
    const pz = player.position.z;
    const owner = getSelfOwner ? getSelfOwner() : { ownerKey: 'local', ownerName: '我' };
    const SHOVEL_RANGE = 3.2;

    let bestRoad = null;
    let bestRoadD = Infinity;
    let bestSelf = null;
    let bestSelfD = Infinity;
    let nearestBlocked = null;

    for (const rec of snowmen.values()) {
      if (rec.melting) continue;
      const d = Math.hypot(rec.x - px, rec.z - pz);
      if (d > SHOVEL_RANGE) continue;
      const onRoad = isOnPrimaryDrivableRoad(rec.x, rec.z);
      const isSelf = rec.ownerKey === owner.ownerKey;
      if (onRoad) {
        if (d < bestRoadD) { bestRoadD = d; bestRoad = rec; }
      } else if (isSelf) {
        if (d < bestSelfD) { bestSelfD = d; bestSelf = rec; }
      } else {
        nearestBlocked = rec;
      }
    }

    const target = bestRoad || bestSelf;
    if (!target) {
      if (nearestBlocked) {
        showBanner?.('只能铲除车行道上挡路的雪人或自己堆的雪人');
      } else {
        showBanner?.('附近没有可铲除的车行道雪人');
      }
      return false;
    }

    lastShovelAt = now;
    selfSnow.nextShovelAt = now + SNOW_SHOVEL_CD_MS;
    const dx = target.x - px;
    const dz = target.z - pz;
    if (dx * dx + dz * dz > 0.02) {
      const yawToMan = Math.atan2(dx, dz);
      if (typeof player.setFacingYaw === 'function') player.setFacingYaw(yawToMan);
      else player.facingYaw = yawToMan;
    }
    onTriggerSelfAction?.('snowshovel');
    spawnSnowBurst(target.x, target.y + 0.55, target.z, { withRing: false });
    spawnSnowBurst(target.x, target.y + 1.05, target.z, { withRing: false });
    startMeltSnowman(target.id);
    if (isOnline && isOnline() && onSendSnowShovel) {
      onSendSnowShovel({ id: target.id });
    } else {
      const onRoad = isOnPrimaryDrivableRoad(target.x, target.z);
      showBanner?.(onRoad ? '已铲除车行道上的雪人' : '已铲除雪人');
    }
    return true;
  }

  // =========================================================================
  // 4. 限定互动「打雪仗」：无目标搓雪球（30s/个，最多带3个）· 选中目标扔雪球 · 5格血条与昏倒
  // =========================================================================
  const SNOW_INV_STORAGE_KEY = 'hibuaa_snow_inventory_v1';
  function readLocalSnowInventory() {
    try {
      const raw = localStorage.getItem(SNOW_INV_STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return null;
      return {
        balls: Math.max(0, Math.min(SNOWBALL_MAX_CARRY, Math.floor(Number(obj.balls) || 0))),
        nextCraftAt: Math.max(0, Number(obj.nextCraftAt) || 0),
      };
    } catch {
      return null;
    }
  }
  function saveLocalSnowInventory() {
    try {
      localStorage.setItem(SNOW_INV_STORAGE_KEY, JSON.stringify({
        balls: selfSnow.balls,
        nextCraftAt: selfSnow.nextCraftAt,
      }));
    } catch {}
  }

  const _initSnowInv = readLocalSnowInventory();
  const selfSnow = {
    balls: _initSnowInv ? _initSnowInv.balls : 0,
    nextCraftAt: _initSnowInv ? _initSnowInv.nextCraftAt : 0,
    nextShovelAt: 0,
    hp: SNOW_HP_MAX,
    nextRegenAt: 0,
    shieldUntil: 0,
    faintUntil: 0,
    serverSynced: false,
  };

  function syncSelfSnowState(m) {
    if (!m) return;
    const now = Date.now();
    selfSnow.serverSynced = true;
    if (Number.isFinite(Number(m.b))) {
      selfSnow.balls = Math.max(0, Math.min(SNOWBALL_MAX_CARRY, Math.floor(Number(m.b))));
    }
    if (Number.isFinite(Number(m.cd))) {
      const cdMs = Math.max(0, Number(m.cd));
      selfSnow.nextCraftAt = cdMs > 0 ? now + cdMs : 0;
    }
    if (Number.isFinite(Number(m.shcd))) {
      const shcdMs = Math.max(0, Number(m.shcd));
      selfSnow.nextShovelAt = shcdMs > 0 ? now + shcdMs : 0;
    }
    if (Number.isFinite(Number(m.hp))) {
      selfSnow.hp = Math.max(0, Math.min(SNOW_HP_MAX, Math.floor(Number(m.hp))));
    }
    if (Number.isFinite(Number(m.rg))) {
      const rgMs = Math.max(0, Number(m.rg));
      selfSnow.nextRegenAt = rgMs > 0 && selfSnow.hp < SNOW_HP_MAX ? now + rgMs : 0;
    }
    if (Number.isFinite(Number(m.sh))) {
      const shMs = Math.max(0, Number(m.sh));
      selfSnow.shieldUntil = shMs > 0 ? now + shMs : 0;
    }
    saveLocalSnowInventory();
  }

  function tickSelfSnowLocal(now) {
    // 昏倒结束回满血（离线/本地兜底，联机时服务端 snow_me 也会权威下发）
    if (!selfSnow.serverSynced && selfSnow.faintUntil > 0 && now >= selfSnow.faintUntil) {
      selfSnow.faintUntil = 0;
      selfSnow.hp = SNOW_HP_MAX;
      selfSnow.nextRegenAt = 0;
      selfSnow.shieldUntil = now + SNOW_KO_SHIELD_MS;
    }
    if (selfSnow.hp > 0 && selfSnow.hp < SNOW_HP_MAX && selfSnow.nextRegenAt > 0 && now >= selfSnow.nextRegenAt) {
      while (selfSnow.hp < SNOW_HP_MAX && selfSnow.nextRegenAt > 0 && now >= selfSnow.nextRegenAt) {
        selfSnow.hp += 1;
        selfSnow.nextRegenAt = selfSnow.hp < SNOW_HP_MAX ? (selfSnow.nextRegenAt + SNOW_HP_REGEN_MS) : 0;
      }
    }
  }

  function craftSnowball() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以搓雪球');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再搓雪球');
      return false;
    }
    if (player.flyActive) {
      showBanner?.('落地后再搓雪球');
      return false;
    }
    const curAct = player.getAction ? player.getAction() : '';
    if (curAct === 'faint' || curAct === 'smoke') {
      showBanner?.('当前状态无法搓雪球');
      return false;
    }
    const now = Date.now();
    if (selfSnow.balls >= SNOWBALL_MAX_CARRY) {
      showBanner?.(`雪球已满（${SNOWBALL_MAX_CARRY}/${SNOWBALL_MAX_CARRY}），选中目标后点「扔雪球」`);
      return false;
    }
    if (now < selfSnow.nextCraftAt) {
      const sec = Math.max(1, Math.ceil((selfSnow.nextCraftAt - now) / 1000));
      showBanner?.(`搓雪球冷却中，还需 ${sec} 秒`);
      return false;
    }
    selfSnow.balls = Math.min(SNOWBALL_MAX_CARRY, selfSnow.balls + 1);
    selfSnow.nextCraftAt = now + SNOWBALL_CRAFT_CD_MS;
    saveLocalSnowInventory();
    onTriggerSelfAction?.('snowcraft');
    onSendSnowCraft?.();
    showBanner?.(`搓好 1 个雪球（当前 ${selfSnow.balls}/${SNOWBALL_MAX_CARRY}），点选同学或行人后点「扔雪球」`);
    return true;
  }

  const aimRingTex = createAimRingTexture();
  const aimRingGeo = new THREE.PlaneGeometry(1.55, 1.55);
  aimRingGeo.rotateX(-Math.PI * 0.5);
  const aimRingMat = new THREE.MeshBasicMaterial({
    map: aimRingTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  aimRingMat.userData.noPixelShade = true;
  aimRingMat.userData.noSnow = true;
  const aimRingMesh = new THREE.Mesh(aimRingGeo, aimRingMat);
  aimRingMesh.name = 'Campus_Snow_AimRing';
  aimRingMesh.visible = false;
  aimRingMesh.renderOrder = 6;
  root.add(aimRingMesh);

  let aiming = false;
  let hoveredTarget = null;
  let lockedTarget = null; // { kind: 'remote'|'ped', id, name, entry?, ped?, root? }
  let lastThrowAt = 0;
  let aimBarEl = null;

  function ensureAimBarEl() {
    if (aimBarEl && aimBarEl.isConnected) return aimBarEl;
    const bar = document.createElement('div');
    bar.id = 'snow-aim-bar';
    bar.className = 'snow-aim-bar';
    bar.hidden = true;
    bar.innerHTML =
      '<span class="snow-aim-txt">点选一名同学或行人锁定目标</span>' +
      '<button type="button" class="snow-aim-cancel">取消</button>';
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.querySelector('.snow-aim-cancel')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      exitAimMode();
    });
    document.body.appendChild(bar);
    aimBarEl = bar;
    return bar;
  }

  function enterAimMode() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以扔雪球');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再扔雪球');
      return false;
    }
    aiming = true;
    hoveredTarget = null;
    document.body.classList.add('snow-aim-mode');
    const bar = ensureAimBarEl();
    bar.hidden = false;
    return true;
  }

  function exitAimMode() {
    if (!aiming) return;
    aiming = false;
    hoveredTarget = null;
    if (!lockedTarget) aimRingMesh.visible = false;
    document.body.classList.remove('snow-aim-mode');
    if (aimBarEl) aimBarEl.hidden = true;
  }

  function clearLockedTarget() {
    if (!lockedTarget) return;
    lockedTarget = null;
    if (!aiming) aimRingMesh.visible = false;
  }

  function validateLockedTarget() {
    if (!lockedTarget) return null;
    const px = player.position.x;
    const pz = player.position.z;
    if (lockedTarget.kind === 'remote') {
      const r = lockedTarget.entry;
      if (!r || !r.inited || !r.mesh?.visible) {
        clearLockedTarget();
        return null;
      }
      const d = Math.hypot((r.wx || 0) - px, (r.wz || 0) - pz);
      if (d > 65 || (r.wx || 0) > 1050) {
        clearLockedTarget();
        return null;
      }
      lockedTarget.x = r.wx;
      lockedTarget.y = r.gy ?? 0.08;
      lockedTarget.z = r.wz;
      lockedTarget.dist = d;
      return lockedTarget;
    }
    if (lockedTarget.kind === 'ped') {
      const rootObj = lockedTarget.root || lockedTarget.ped?.root;
      if (!rootObj || !rootObj.visible) {
        clearLockedTarget();
        return null;
      }
      const d = Math.hypot(rootObj.position.x - px, rootObj.position.z - pz);
      if (d > 48) {
        clearLockedTarget();
        return null;
      }
      lockedTarget.x = rootObj.position.x;
      lockedTarget.y = rootObj.position.y;
      lockedTarget.z = rootObj.position.z;
      lockedTarget.dist = d;
      return lockedTarget;
    }
    clearLockedTarget();
    return null;
  }

  function isRemoteTargetLocked(remoteId) {
    const tgt = validateLockedTarget();
    return !!(tgt && tgt.kind === 'remote' && tgt.id === remoteId);
  }

  function lockRemoteTarget(entry) {
    if (!active || !entry || !entry.inited || !entry.mesh?.visible) return false;
    const d = Math.hypot((entry.wx || 0) - player.position.x, (entry.wz || 0) - player.position.z);
    if (d > 65) return false;
    lockedTarget = {
      kind: 'remote',
      id: entry.id,
      name: entry.name || '同学',
      x: entry.wx,
      y: entry.gy ?? 0.08,
      z: entry.wz,
      entry,
      dist: d,
    };
    return true;
  }

  function trySelectTarget(clientX, clientY, cam, opts = {}) {
    if (!active || !cam) return false;
    const hit = pickTargetAtScreen(clientX, clientY, cam, opts);
    if (!hit) return false;
    lockedTarget = hit;
    return true;
  }

  function selectNearestTarget() {
    if (!active) return null;
    const list = collectSnowballTargets();
    if (!list.length) return null;
    list.sort((a, b) => a.dist - b.dist);
    lockedTarget = list[0];
    return lockedTarget;
  }

  function handleThrowSnowballButton() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以扔雪球');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再扔雪球');
      return false;
    }
    if (player.flyActive) {
      showBanner?.('落地后再扔雪球');
      return false;
    }
    const curAct = player.getAction ? player.getAction() : '';
    if (curAct === 'faint' || curAct === 'smoke') {
      showBanner?.('当前状态无法扔雪球');
      return false;
    }
    const now = Date.now();
    tickSelfSnowLocal(now);
    if (selfSnow.balls <= 0) {
      const sec = selfSnow.nextCraftAt > now ? Math.max(1, Math.ceil((selfSnow.nextCraftAt - now) / 1000)) : 0;
      showBanner?.(sec > 0 ? `暂无雪球，搓雪球冷却还需 ${sec} 秒` : '暂无雪球，请先点「搓雪球」');
      return false;
    }
    const tgt = validateLockedTarget();
    if (tgt) {
      return throwSnowballAtTarget(tgt);
    }
    return enterAimMode() ? 'aim' : false;
  }

  function handleSnowballActionButton() {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可参与打雪仗');
      return false;
    }
    const tgt = validateLockedTarget();
    if (tgt) {
      return throwSnowballAtTarget(tgt);
    }
    return craftSnowball();
  }

  function getSnowFightHudState() {
    const now = Date.now();
    tickSelfSnowLocal(now);
    const tgt = validateLockedTarget();
    const cdSec = selfSnow.balls >= SNOWBALL_MAX_CARRY
      ? 0
      : Math.max(0, Math.ceil((selfSnow.nextCraftAt - now) / 1000));
    const regenSec = selfSnow.hp < SNOW_HP_MAX && selfSnow.nextRegenAt > now
      ? Math.max(1, Math.ceil((selfSnow.nextRegenAt - now) / 1000))
      : 0;
    const shieldSec = selfSnow.shieldUntil > now
      ? Math.max(1, Math.ceil((selfSnow.shieldUntil - now) / 1000))
      : 0;
    const shovelCdSec = selfSnow.nextShovelAt > now
      ? Math.max(0, Math.ceil((selfSnow.nextShovelAt - now) / 1000))
      : 0;
    return {
      active,
      balls: selfSnow.balls,
      maxBalls: SNOWBALL_MAX_CARRY,
      craftCdSec: cdSec,
      shovelCdSec,
      hp: selfSnow.hp,
      maxHp: SNOW_HP_MAX,
      regenSec,
      shieldSec,
      hasTarget: !!tgt,
      targetName: tgt ? tgt.name : '',
    };
  }

  const _ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const _p0 = new THREE.Vector3();
  const _p1 = new THREE.Vector3();
  const _gndPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _gndHit = new THREE.Vector3();

  function collectSnowballTargets() {
    const out = [];
    const px = player.position.x;
    const pz = player.position.z;
    const remotes = getRemotePlayers ? getRemotePlayers() : [];
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || !r.inited || !r.mesh?.visible) continue;
      const d = Math.hypot((r.wx || 0) - px, (r.wz || 0) - pz);
      if (d > 34) continue;
      out.push({
        kind: 'remote',
        id: r.id,
        name: r.name || '同学',
        x: r.wx,
        y: r.gy ?? 0.08,
        z: r.wz,
        entry: r,
        dist: d,
      });
    }
    const peds = getPedestrians ? getPedestrians() : [];
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p || !p.root?.visible) continue;
      const d = Math.hypot(p.root.position.x - px, p.root.position.z - pz);
      if (d > 32) continue;
      out.push({
        kind: 'ped',
        id: p.id,
        name: p.label || '北航同学',
        x: p.root.position.x,
        y: p.root.position.y,
        z: p.root.position.z,
        root: p.root,
        ped: p.ped || p,
        dist: d,
      });
    }
    return out;
  }

  function pickTargetAtScreen(clientX, clientY, cam, { isTouch = false } = {}) {
    if (!cam) return null;
    cam.updateMatrixWorld();
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 10 || h < 10) return null;

    const candidates = collectSnowballTargets();
    let best = null;
    let bestScore = Infinity;
    const padTop = isTouch ? 20 : 14;
    const padBot = isTouch ? 18 : 12;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      _p0.set(c.x, c.y + 0.12, c.z).project(cam);
      _p1.set(c.x, c.y + 1.85, c.z).project(cam);
      if (_p0.z < -1 || _p0.z > 1) continue;
      const x0 = (_p0.x * 0.5 + 0.5) * w;
      const y0 = (-_p0.y * 0.5 + 0.5) * h;
      const x1 = (_p1.x * 0.5 + 0.5) * w;
      const y1 = (-_p1.y * 0.5 + 0.5) * h;
      const minY = Math.min(y0, y1) - padTop;
      const maxY = Math.max(y0, y1) + padBot;
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5;
      const hitR = isTouch
        ? Math.max(38, Math.min(72, Math.abs(y0 - y1) * 0.58))
        : Math.max(28, Math.min(54, Math.abs(y0 - y1) * 0.45));
      if (clientY >= minY && clientY <= maxY && Math.abs(clientX - cx) <= hitR) {
        const sc = Math.hypot(clientX - cx, clientY - cy);
        if (sc < bestScore) {
          bestScore = sc;
          best = c;
        }
      }
    }
    return best;
  }

  function tryPickSnowman(clientX, clientY, cam) {
    if (!active || !snowmen.size || !cam) return false;
    cam.updateMatrixWorld();
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 10 || h < 10) return false;

    // 1) 精确 3D 射线拾取
    _ndc.set((clientX / w) * 2 - 1, -(clientY / h) * 2 + 1);
    _ray.setFromCamera(_ndc, cam);
    const hits = _ray.intersectObjects(snowmanGroup.children, true);
    if (hits.length) {
      let cur = hits[0].object;
      while (cur && cur !== snowmanGroup) {
        if (cur.userData && cur.userData.snowmanId) {
          return selectSnowman(cur.userData.snowmanId);
        }
        cur = cur.parent;
      }
    }

    // 2) 2D 屏幕胶囊兜底拾取（方便 2.5D 俯视点中）
    let bestId = null;
    let bestScore = Infinity;
    for (const rec of snowmen.values()) {
      if (rec.melting || !rec.mesh.visible) continue;
      _p0.set(rec.x, rec.y + 0.05, rec.z).project(cam);
      _p1.set(rec.x, rec.y + 1.55, rec.z).project(cam);
      if (_p0.z < -1 || _p0.z > 1) continue;
      const x0 = (_p0.x * 0.5 + 0.5) * w;
      const y0 = (-_p0.y * 0.5 + 0.5) * h;
      const x1 = (_p1.x * 0.5 + 0.5) * w;
      const y1 = (-_p1.y * 0.5 + 0.5) * h;
      const minY = Math.min(y0, y1) - 10;
      const maxY = Math.max(y0, y1) + 10;
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5;
      const hitR = Math.max(22, Math.min(44, Math.abs(y0 - y1) * 0.48));
      if (clientY >= minY && clientY <= maxY && Math.abs(clientX - cx) <= hitR) {
        const sc = Math.hypot(clientX - cx, clientY - cy);
        if (sc < bestScore) {
          bestScore = sc;
          bestId = rec.id;
        }
      }
    }
    if (bestId) return selectSnowman(bestId);
    return false;
  }

  // 飞行中的雪球与命中雪花爆裂池
  const projectiles = [];
  const bursts = [];

  function spawnSnowBurst(x, y, z, { withRing = true } = {}) {
    const A = getSnowmanAssets();
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.noSnow = true;
    const chunks = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(A.burstGeo, i % 3 === 0 ? A.burstIceMat : A.puffMat);
      const ang = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 1.6 + Math.random() * 2.4;
      const vy = 1.2 + Math.random() * 2.6;
      const sc = 0.65 + Math.random() * 0.85;
      m.scale.setScalar(sc);
      g.add(m);
      chunks.push({ mesh: m, vx: Math.cos(ang) * spd, vy, vz: Math.sin(ang) * spd, sc });
    }
    const ring = new THREE.Mesh(A.ringGeo, A.ringMat.clone());
    ring.rotation.x = Math.PI * 0.5;
    ring.visible = !!withRing;
    g.add(ring);
    root.add(g);
    bursts.push({ group: g, chunks, ring, age: 0, dur: 0.72 });
  }

  // 上自行车/电动车/摩托车前拍车座积雪扬起的轻柔碎雪团
  function spawnBrushSnowPuff(x, y, z) {
    const A = getSnowmanAssets();
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.noSnow = true;
    const chunks = [];
    for (let i = 0; i < 11; i++) {
      const m = new THREE.Mesh(A.puffGeo, i % 3 === 0 ? A.burstIceMat : A.puffMat);
      const ang = (i / 11) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const spd = 0.75 + Math.random() * 1.45;
      const vy = 0.65 + Math.random() * 1.35;
      const sc = 0.55 + Math.random() * 0.65;
      m.scale.setScalar(sc);
      g.add(m);
      chunks.push({ mesh: m, vx: Math.cos(ang) * spd, vy, vz: Math.sin(ang) * spd, sc });
    }
    const ring = new THREE.Mesh(A.ringGeo, A.ringMat.clone());
    ring.visible = false;
    g.add(ring);
    root.add(g);
    bursts.push({ group: g, chunks, ring, age: 0, dur: 0.48 });
  }

  function launchSnowballProjectile({
    fromX, fromY, fromZ,
    toX, toY, toZ,
    targetRef = null,
    fromName = '',
    delay = 0.16,
    hitHp = null,
    hitKo = false,
    remoteTargetId = 0,
    isLocalSelfThrow = false,
  }) {
    const A = getSnowmanAssets();
    const ball = new THREE.Mesh(A.ballGeo, A.snowM);
    ball.castShadow = true;
    ball.visible = false;
    ball.userData.noSnow = true;
    root.add(ball);

    const trail = [];
    for (let i = 0; i < 6; i++) {
      const pf = new THREE.Mesh(A.puffGeo, A.puffMat);
      pf.visible = false;
      pf.userData.noSnow = true;
      root.add(pf);
      trail.push({ mesh: pf, age: 99, maxAge: 0.28 });
    }

    const dist = Math.hypot(toX - fromX, toZ - fromZ);
    const dur = Math.max(0.34, Math.min(0.82, 0.26 + dist * 0.026));
    const arcH = Math.min(3.8, 0.55 + dist * 0.13);
    projectiles.push({
      ball,
      trail,
      trailTimer: 0,
      trailIdx: 0,
      fromX, fromY, fromZ,
      toX, toY, toZ,
      targetRef,
      fromName,
      delay,
      t: 0,
      dur,
      arcH,
      hitHp,
      hitKo,
      remoteTargetId,
      isLocalSelfThrow,
    });
  }

  function throwSnowballAtTarget(target, { ignoreAmmo = false } = {}) {
    if (!active) {
      showBanner?.('仅在学院路室外雪景中可以扔雪球');
      return false;
    }
    if (player.isRiding && player.isRiding()) {
      showBanner?.('下车后再扔雪球');
      return false;
    }
    if (player.flyActive) {
      showBanner?.('落地后再扔雪球');
      return false;
    }
    const curAct = player.getAction ? player.getAction() : '';
    if (curAct === 'faint' || curAct === 'smoke') {
      showBanner?.('当前状态无法扔雪球');
      return false;
    }
    const now = Date.now();
    if (now - lastThrowAt < 750) return false;
    if (!ignoreAmmo && selfSnow.balls <= 0) {
      const sec = selfSnow.nextCraftAt > now ? Math.max(1, Math.ceil((selfSnow.nextCraftAt - now) / 1000)) : 0;
      showBanner?.(sec > 0 ? `暂无雪球，搓雪球冷却还需 ${sec} 秒` : '暂无雪球，请先点「搓雪球」');
      return false;
    }

    let tx = player.position.x + Math.sin(player.facingYaw || 0) * 6;
    let ty = (player.position.y || 0.08) + 1.25;
    let tz = player.position.z + Math.cos(player.facingYaw || 0) * 6;
    let remoteId = 0;
    let targetRef = null;

    if (target) {
      const pedObj = target.ped?.ped || target.ped;
      const pedRoot = target.root || pedObj?.root;
      if (target.kind === 'remote' && target.entry) {
        tx = target.entry.wx ?? target.x;
        tz = target.entry.wz ?? target.z;
        ty = (target.entry.gy ?? target.y ?? 0.08) + 1.32;
        if (Math.hypot(tx - player.position.x, tz - player.position.z) > 34) {
          showBanner?.('目标太远了，走近一点再扔雪球');
          return false;
        }
        remoteId = target.entry.id || 0;
        targetRef = { kind: 'remote', entry: target.entry };
        lockedTarget = {
          kind: 'remote',
          id: target.entry.id,
          name: target.entry.name || '同学',
          x: tx, y: target.entry.gy ?? 0.08, z: tz,
          entry: target.entry,
        };
      } else if (target.kind === 'ped' && pedObj) {
        tx = pedRoot ? pedRoot.position.x : target.x;
        tz = pedRoot ? pedRoot.position.z : target.z;
        ty = (pedRoot ? pedRoot.position.y : (target.y ?? 0.08)) + 1.32;
        if (Math.hypot(tx - player.position.x, tz - player.position.z) > 34) {
          showBanner?.('目标太远了，走近一点再扔雪球');
          return false;
        }
        targetRef = { kind: 'ped', ped: pedObj, root: pedRoot };
      } else {
        tx = target.x;
        tz = target.z;
        ty = (target.y ?? 0.08) + (target.kind === 'ground' ? 0.18 : 1.32);
      }
    }

    lastThrowAt = now;
    if (!ignoreAmmo) {
      selfSnow.balls = Math.max(0, selfSnow.balls - 1);
      saveLocalSnowInventory();
    }

    // 转向目标并播放投掷雪球动作
    const dx = tx - player.position.x;
    const dz = tz - player.position.z;
    if (dx * dx + dz * dz > 0.04) {
      const yawToTgt = Math.atan2(dx, dz);
      if (typeof player.setFacingYaw === 'function') player.setFacingYaw(yawToTgt);
      else player.facingYaw = yawToTgt;
    }
    onTriggerSelfAction?.('snowthrow');

    const yaw = player.facingYaw || 0;
    const fx = player.position.x + Math.sin(yaw) * 0.32 + Math.cos(yaw) * 0.18;
    const fy = (player.position.y || 0.08) + 1.34;
    const fz = player.position.z + Math.cos(yaw) * 0.32 - Math.sin(yaw) * 0.18;
    const selfInfo = getSelfOwner ? getSelfOwner() : { ownerName: '我' };

    launchSnowballProjectile({
      fromX: fx, fromY: fy, fromZ: fz,
      toX: tx, toY: ty, toZ: tz,
      targetRef,
      fromName: selfInfo.ownerName,
      delay: 0.16,
      remoteTargetId: remoteId,
      isLocalSelfThrow: true,
    });

    onSendSnowballThrow?.({
      to: remoteId,
      tx: +tx.toFixed(2),
      ty: +ty.toFixed(2),
      tz: +tz.toFixed(2),
    });
    return true;
  }

  function handlePointerMove(clientX, clientY, cam) {
    if (!aiming || !active || !cam) return;
    hoveredTarget = pickTargetAtScreen(clientX, clientY, cam);
  }

  function handleAimClick(clientX, clientY, cam, opts = {}) {
    if (!aiming) return false;
    const hit = pickTargetAtScreen(clientX, clientY, cam, opts);
    if (hit) {
      exitAimMode();
      throwSnowballAtTarget(hit);
      return true;
    }
    // 点击空地则朝该方向扔出一颗雪球
    if (cam) {
      cam.updateMatrixWorld();
      const w = window.innerWidth;
      const h = window.innerHeight;
      _ndc.set((clientX / w) * 2 - 1, -(clientY / h) * 2 + 1);
      _ray.setFromCamera(_ndc, cam);
      const baseY = Number.isFinite(player.position.y) ? player.position.y : 0.08;
      _gndPlane.constant = -baseY;
      if (_ray.ray.intersectPlane(_gndPlane, _gndHit)) {
        const dx = _gndHit.x - player.position.x;
        const dz = _gndHit.z - player.position.z;
        const d = Math.hypot(dx, dz);
        const clamped = Math.min(26, Math.max(2.5, d));
        const gx = d > 0.05 ? player.position.x + (dx / d) * clamped : player.position.x + Math.sin(player.facingYaw || 0) * 6;
        const gz = d > 0.05 ? player.position.z + (dz / d) * clamped : player.position.z + Math.cos(player.facingYaw || 0) * 6;
        const gy = getGroundY ? getGroundY(gx, gz, baseY) : baseY;
        exitAimMode();
        throwSnowballAtTarget({ kind: 'ground', x: gx, y: gy, z: gz });
        return true;
      }
    }
    exitAimMode();
    return true;
  }

  // 接收服务端广播的雪球/雪人事件
  function handleNetworkSnowEvent(m, { myConnId, findRemoteById }) {
    if (!m) return;
    if (m.k === 'man') {
      if (m.id) {
        upsertSnowman({
          id: m.id,
          ownerKey: m.ok || m.on || 'guest',
          ownerName: m.on || '同学',
          x: m.x,
          y: m.y,
          z: m.z,
          yaw: m.yaw,
          variant: m.v,
          createdAt: m.ct || Date.now(),
          expiresAt: m.et || ((m.ct || Date.now()) + SNOWMAN_TTL_MS),
        }, { animate: true });
      }
      return;
    }
    if (m.k === 'man_rm') {
      if (m.id) {
        const rec = snowmen.get(String(m.id));
        if (rec && m.shoveled) {
          spawnSnowBurst(rec.x, rec.y + 0.65, rec.z, { withRing: false });
        }
        startMeltSnowman(String(m.id));
      }
      return;
    }
    if (m.k === 'deco') {
      if (m.id) setSnowmanDeco(String(m.id), m.v ?? m.variant ?? 0, { broadcast: false });
      return;
    }
    if (m.k === 'throw') {
      const srvHp = Number.isFinite(Number(m.hp)) ? Math.max(0, Math.min(SNOW_HP_MAX, Math.floor(Number(m.hp)))) : null;
      const srvKo = !!m.ko;
      if (m.from && m.from === myConnId) {
        // 自己刚在本地发射过：把服务端权威判定挂到对应在飞雪球上（或已落地则直接刷新对方血条）
        if (m.to && srvHp !== null) {
          let attached = false;
          for (let i = projectiles.length - 1; i >= 0; i--) {
            const pr = projectiles[i];
            if (pr.isLocalSelfThrow && pr.remoteTargetId === m.to && pr.hitHp === null) {
              pr.hitHp = srvHp;
              pr.hitKo = srvKo;
              attached = true;
              break;
            }
          }
          if (!attached) {
            const rem = findRemoteById ? findRemoteById(m.to) : null;
            if (rem) rem.snowHp = srvHp;
          }
        }
        return;
      }
      const sender = findRemoteById ? findRemoteById(m.from) : null;
      const fx = sender && sender.inited ? sender.wx : (Number(m.fx) || 0);
      const fy = (sender && sender.inited ? (sender.gy ?? 0.08) : (Number(m.fy) || 0.08)) + 1.34;
      const fz = sender && sender.inited ? sender.wz : (Number(m.fz) || 0);
      let tx = Number(m.tx) || fx;
      let ty = Number(m.ty) || fy;
      let tz = Number(m.tz) || fz;
      let targetRef = null;
      if (m.to && m.to === myConnId) {
        targetRef = { kind: 'self' };
        tx = player.position.x;
        ty = (player.position.y || 0.08) + 1.32;
        tz = player.position.z;
      } else if (m.to) {
        const rem = findRemoteById ? findRemoteById(m.to) : null;
        if (rem && rem.inited) {
          targetRef = { kind: 'remote', entry: rem };
          tx = rem.wx;
          ty = (rem.gy ?? 0.08) + 1.32;
          tz = rem.wz;
        }
      }
      launchSnowballProjectile({
        fromX: fx, fromY: fy, fromZ: fz,
        toX: tx, toY: ty, toZ: tz,
        targetRef,
        fromName: m.fn || sender?.name || '同学',
        delay: 0.06,
        hitHp: srvHp,
        hitKo: srvKo,
      });
    }
  }

  // 行人打雪仗极简 5 格头顶血条池（无外框，仅受损时显示，回满自动隐藏移除）
  const pedHpEls = new Map(); // pedId -> { wrap, bar, segs }
  function ensurePedHpEl(pedId) {
    let rec = pedHpEls.get(pedId);
    if (rec && rec.wrap.isConnected) return rec;
    const layer = document.getElementById('overhead-layer');
    if (!layer) return null;
    const wrap = document.createElement('div');
    wrap.className = 'oh-tag ped-snow-hp-tag';
    wrap.style.display = 'none';
    const bar = document.createElement('div');
    bar.className = 'snow-hp-bar';
    const segs = [];
    for (let i = 0; i < SNOW_HP_MAX; i++) {
      const s = document.createElement('span');
      s.className = 'snow-hp-seg';
      bar.appendChild(s);
      segs.push(s);
    }
    wrap.appendChild(bar);
    layer.appendChild(wrap);
    rec = { wrap, bar, segs };
    pedHpEls.set(pedId, rec);
    return rec;
  }

  function clearAllPedHpEls() {
    for (const rec of pedHpEls.values()) {
      try { rec.wrap.remove(); } catch {}
    }
    pedHpEls.clear();
  }

  // =========================================================================
  // 5. 每帧更新（积雪渐变 + 飘雪 + 步行渐隐脚印 + 雪人成长/6h融化/署名投影 + 雪球）
  // =========================================================================
  let _sweepAcc = 0;

  function updateActorFootprints(ownerKey, x, y, z, yaw, canLeave) {
    if (!canLeave) {
      actorStepState.delete(ownerKey);
      return;
    }
    let st = actorStepState.get(ownerKey);
    if (!st) {
      actorStepState.set(ownerKey, { x, z, side: 1, distAcc: 0 });
      return;
    }
    const dx = x - st.x;
    const dz = z - st.z;
    const d = Math.hypot(dx, dz);
    if (d > 6.0) {
      // 传送跳跃：重置不连线
      st.x = x; st.z = z; st.distAcc = 0;
      return;
    }
    st.x = x;
    st.z = z;
    if (d < 0.005) return;
    st.distAcc += d;
    if (st.distAcc >= FOOTPRINT_STEP_DIST) {
      st.distAcc = Math.min(FOOTPRINT_STEP_DIST * 0.4, st.distAcc - FOOTPRINT_STEP_DIST);
      const moveYaw = Math.atan2(dx, dz);
      stampFootprint(ownerKey, x, y, z, Number.isFinite(moveYaw) ? moveYaw : yaw, st.side);
      st.side = -st.side;
    }
  }

  function update(dt, elapsed) {
    const campusId = getActiveCampusId ? getActiveCampusId() : 'xueyuanlu';
    const indoor = isInInterior ? !!isInInterior() : false;
    const wantActive = enabled && campusId === 'xueyuanlu' && !indoor;

    if (wantActive !== active) {
      active = wantActive;
      root.visible = active;
      if (!active) {
        exitAimMode();
        clearLockedTarget();
        hideSnowmanLabel();
        clearAllFootprints();
        clearAllPedHpEls();
      }
    }

    const targetMix = active ? 1.0 : 0.0;
    if (Math.abs(snowMix - targetMix) > 0.001) {
      // 切校区/进室内即时归零避免闪烁；同校开关柔滑过渡
      snowMix = (!active || campusId !== 'xueyuanlu') ? 0.0 : Math.min(1.0, snowMix + dt * 2.5);
      CAMPUS_3TO2_UNIFORMS.uSnowAmount.value = snowMix;
    }

    if (!active) return;

    // A) 更新天空飘雪粒子（纯 GPU uniform 驱动，0 CPU 循环）
    const focus = getFocusPoint ? getFocusPoint() : player.position;
    const fx = focus ? focus.x : player.position.x;
    const fy = Number.isFinite(player.position?.y) ? player.position.y : 0.08;
    const fz = focus ? focus.z : player.position.z;
    flakeUniforms.uTime.value = elapsed;
    flakeUniforms.uFocus.value.set(fx, fy, fz);
    flakeUniforms.uPixelRatio.value = Math.min(2, window.devicePixelRatio || 1);

    // B) 更新主角与可见联机同学的步行脚印 + 滑冰冰刀划痕 + 自行车/电车/摩托/汽车雪地车痕（均按距离+时间双渐隐）
    const selfAct = player.getAction ? player.getAction() : '';
    const selfRiding = !!(player.isRiding && player.isRiding());
    const selfSkating = !selfRiding && !player.flyActive && !!player.skating;
    const selfVehMode = (selfRiding && !(player.isPassenger && player.isPassenger()))
      ? (player.vehicle?.isCar ? 'car' : (player.vehicle?.isScooter ? 'scooter' : 'bike'))
      : '';
    const selfOnGround = !selfRiding && !player.flyActive && !selfSkating && selfAct !== 'sit' && selfAct !== 'sleep';
    updateActorFootprints('self', player.position.x, player.position.y || 0.08, player.position.z, player.facingYaw || 0, selfOnGround);
    updateActorIceMarks(
      'self',
      player.position.x,
      player.position.y || -0.70,
      player.position.z,
      player.facingYaw || 0,
      selfSkating,
      !!player._skateStopping,
      Math.abs(player._skateLean || 0),
      !!player._airborne,
      dt
    );
    updateVehicleTireTracks('self', player.position.x, player.position.y || 0.08, player.position.z, player.facingYaw || 0, selfVehMode);

    const actorPosMap = new Map();
    actorPosMap.set('self', { x: player.position.x, z: player.position.z });
    const remotes = getRemotePlayers ? getRemotePlayers() : [];
    for (let i = 0; i < remotes.length; i++) {
      const r = remotes[i];
      if (!r || !r.inited || !r.mesh?.visible) continue;
      const key = `r:${r.id}`;
      actorPosMap.set(key, { x: r.wx, z: r.wz });
      const dToSelf = Math.hypot(r.wx - player.position.x, r.wz - player.position.z);
      const near = dToSelf < 44;
      const remSkating = near && !r.vehicleCtrl && r.action === 'skate';
      const canRemFoot = near && !r.vehicleCtrl && !remSkating && r.action !== 'fly' && r.action !== 'sit' && r.action !== 'sleep';
      const remVehMode = (near && r.vehicleCtrl && !r.isPassenger)
        ? (r.vehicleCtrl.isCar ? 'car' : ((r.vehicleCtrl.isScooter || r.vehicleCtrl.isPatrolMoto) ? 'scooter' : 'bike'))
        : '';
      updateActorFootprints(key, r.wx, r.gy ?? 0.08, r.wz, r.yaw || 0, canRemFoot);
      updateActorIceMarks(key, r.wx, r.gy ?? -0.70, r.wz, r.yaw || 0, remSkating, false, 0, false, dt);
      updateVehicleTireTracks(key, r.wx, r.gy ?? 0.08, r.wz, r.yaw || 0, remVehMode);
    }

    // 校园巡游行人 NPC 走路也留下同等像素方块脚印（仅视野 34m 内，约 7~8 组脚印后平滑渐隐，0 额外 DrawCall）
    const pedsForFp = getPedestrians ? getPedestrians() : [];
    for (let i = 0; i < pedsForFp.length; i++) {
      const pWrap = pedsForFp[i];
      const pObj = pWrap?.ped || pWrap;
      const pRoot = pWrap?.root || pObj?.root;
      if (!pObj || !pRoot?.visible) continue;
      const px = pRoot.position.x;
      const pz = pRoot.position.z;
      const pKey = `ped:${pWrap.id ?? i}`;
      const nearPed = Math.hypot(px - player.position.x, pz - player.position.z) < 34;
      if (nearPed) actorPosMap.set(pKey, { x: px, z: pz });
      const canPedFoot = nearPed && !(pObj.snowFaintTimer > 0);
      updateActorFootprints(pKey, px, pRoot.position.y || 0.08, pz, pRoot.rotation.y || 0, canPedFoot);
    }

    let fpDirty = false;
    for (let i = 0; i < FOOTPRINT_MAX; i++) {
      const rec = footprints[i];
      if (!rec.active) continue;
      rec.age += dt;
      const ownerPos = actorPosMap.get(rec.ownerKey);
      const dist = ownerPos ? Math.hypot(rec.x - ownerPos.x, rec.z - ownerPos.z) : FOOTPRINT_FADE_END_M;
      const distFactor = dist <= FOOTPRINT_FADE_START_M
        ? 1.0
        : Math.max(0, 1.0 - (dist - FOOTPRINT_FADE_START_M) / (FOOTPRINT_FADE_END_M - FOOTPRINT_FADE_START_M));
      // 刚踩下深、随时间平滑由深变浅，约 5.2 秒彻底消融消失
      const ageNorm = Math.max(0, Math.min(1, rec.age / FOOTPRINT_MAX_AGE_S));
      const ageFactor = Math.pow(1.0 - ageNorm, 1.45);
      const vis = Math.min(distFactor, ageFactor);
      if (vis <= 0.015) {
        rec.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        fpMesh.setMatrixAt(i, _dummy.matrix);
        fpAlphaArr[i] = 0;
        fpDirty = true;
        continue;
      }
      const stampIn = Math.min(1, rec.age / 0.08);
      const sc = stampIn * (0.76 + 0.24 * vis);
      _dummy.position.set(rec.x, rec.y, rec.z);
      _dummy.rotation.set(0, rec.yaw, 0);
      // 严禁使用负 X 缩放（会翻转绕序导致左脚印被背面剔除！）
      _dummy.scale.set(sc, 1, sc);
      _dummy.updateMatrix();
      fpMesh.setMatrixAt(i, _dummy.matrix);
      fpAlphaArr[i] = vis * 0.94;
      fpDirty = true;
    }
    if (fpDirty) {
      fpMesh.instanceMatrix.needsUpdate = true;
      fpAlphaAttr.needsUpdate = true;
    }

    let trDirty = false;
    for (let i = 0; i < TIRE_TRACK_MAX; i++) {
      const rec = tireTracks[i];
      if (!rec.active) continue;
      rec.age += dt;
      const ownerPos = actorPosMap.get(rec.ownerKey);
      const dist = ownerPos ? Math.hypot(rec.x - ownerPos.x, rec.z - ownerPos.z) : TIRE_FADE_END_M;
      const distFactor = dist <= TIRE_FADE_START_M
        ? 1.0
        : Math.max(0, 1.0 - (dist - TIRE_FADE_START_M) / (TIRE_FADE_END_M - TIRE_FADE_START_M));
      const ageFactor = rec.age <= (TIRE_MAX_AGE_S - 6.0)
        ? 1.0
        : Math.max(0, 1.0 - (rec.age - (TIRE_MAX_AGE_S - 6.0)) / 6.0);
      const vis = Math.min(distFactor, ageFactor);
      if (vis <= 0.01) {
        rec.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        trMesh.setMatrixAt(i, _dummy.matrix);
        trDirty = true;
        continue;
      }
      const wSc = rec.w * (0.35 + 0.65 * vis);
      _dummy.position.set(rec.x, rec.y, rec.z);
      _dummy.rotation.set(0, rec.yaw, 0);
      _dummy.scale.set(wSc, 1, rec.len);
      _dummy.updateMatrix();
      trMesh.setMatrixAt(i, _dummy.matrix);
      _fpCol.copy(_fpMeltCol).lerp(_fpBaseCol, vis);
      trMesh.setColorAt(i, _fpCol);
      trDirty = true;
    }
    if (trDirty) {
      trMesh.instanceMatrix.needsUpdate = true;
      if (trMesh.instanceColor) trMesh.instanceColor.needsUpdate = true;
    }

    let imDirty = false;
    for (let i = 0; i < ICE_MARK_MAX; i++) {
      const rec = iceMarks[i];
      if (!rec.active) continue;
      rec.age += dt;
      const ownerPos = actorPosMap.get(rec.ownerKey);
      const dist = ownerPos ? Math.hypot(rec.x - ownerPos.x, rec.z - ownerPos.z) : ICE_MARK_FADE_END_M;
      const distFactor = dist <= ICE_MARK_FADE_START_M
        ? 1.0
        : Math.max(0, 1.0 - (dist - ICE_MARK_FADE_START_M) / (ICE_MARK_FADE_END_M - ICE_MARK_FADE_START_M));
      const ageNorm = Math.max(0, Math.min(1, rec.age / ICE_MARK_MAX_AGE_S));
      const ageFactor = Math.pow(1.0 - ageNorm, 1.35);
      const vis = Math.min(distFactor, ageFactor);
      if (vis <= 0.015) {
        rec.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        iceMarkMesh.setMatrixAt(i, _dummy.matrix);
        iceAlphaArr[i] = 0;
        imDirty = true;
        continue;
      }
      const wSc = rec.w * (0.65 + 0.35 * vis);
      _dummy.position.set(rec.x, rec.y, rec.z);
      _dummy.rotation.set(0, rec.yaw, 0);
      _dummy.scale.set(wSc, 1, rec.len);
      _dummy.updateMatrix();
      iceMarkMesh.setMatrixAt(i, _dummy.matrix);
      iceAlphaArr[i] = vis * 0.92;
      imDirty = true;
    }
    if (imDirty) {
      iceMarkMesh.instanceMatrix.needsUpdate = true;
      iceAlphaAttr.needsUpdate = true;
    }

    // C) 更新自身雪战本地计时、雪人成长/装扮弹跳/3 分钟过期融化、头顶白字名与旁侧无框装扮文字项
    const now = Date.now();
    tickSelfSnowLocal(now);
    _sweepAcc += dt;
    const doExpireSweep = _sweepAcc >= 2.0;
    if (doExpireSweep) _sweepAcc = 0;

    for (const [id, rec] of snowmen.entries()) {
      if (doExpireSweep && !rec.melting && now >= rec.expiresAt) {
        startMeltSnowman(id);
      }
      if (rec.melting) {
        rec.meltT += dt;
        const u = Math.max(0, 1 - rec.meltT / 0.75);
        rec.mesh.scale.set(0.6 + 0.4 * u, Math.max(0.001, u), 0.6 + 0.4 * u);
        if (u <= 0.01) {
          snowmanGroup.remove(rec.mesh);
          snowmen.delete(id);
        }
      } else if (rec.buildT < 2.3) {
        rec.buildT += dt;
        applySnowmanBuildProgress(rec, rec.buildT);
      } else if (rec.decoPopT > 0) {
        rec.decoPopT = Math.max(0, rec.decoPopT - dt);
        const pop = 1 + Math.sin((rec.decoPopT / 0.24) * Math.PI) * 0.085;
        rec.mesh.scale.set(pop, 1 + (pop - 1) * 1.2, pop);
        if (rec.decoPopT <= 0.001) rec.mesh.scale.set(1, 1, 1);
      }
    }

    // 更新选中雪人的头顶白字名（3 秒后 0.8 秒渐隐）与雪人旁竖排无框装扮字项
    if (selectedSnowmanId) {
      const rec = snowmen.get(selectedSnowmanId);
      const cam = getCamera ? getCamera() : null;
      const distToMan = rec ? Math.hypot(rec.x - player.position.x, rec.z - player.position.z) : 999;
      if (!rec || rec.melting || !cam || distToMan > 18) {
        hideSnowmanLabel();
      } else {
        cam.updateMatrixWorld();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        // 1) 头顶白字署名：展示 3 秒后 0.8 秒渐隐（渐隐完只隐藏名字，不打断旁侧装扮）
        const remMs = selectedSnowmanNameHideAt - now;
        const tag = ensureSnowmanLabelEl();
        if (tag) {
          if (remMs > 0) {
            _p0.set(rec.x, rec.y + 1.66, rec.z).project(cam);
            if (_p0.z >= -1 && _p0.z <= 1) {
              const sx = (_p0.x * 0.5 + 0.5) * vw;
              const sy = (-_p0.y * 0.5 + 0.5) * vh;
              const alpha = remMs >= SNOWMAN_LABEL_FADE_MS ? 1 : Math.max(0, remMs / SNOWMAN_LABEL_FADE_MS);
              tag.style.display = '';
              tag.style.opacity = alpha.toFixed(3);
              tag.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
            } else {
              tag.style.display = 'none';
            }
          } else {
            tag.style.display = 'none';
          }
        }
        // 2) 雪人旁竖排无框白字描边装扮选项
        const menu = ensureSnowmanDecoMenuEl();
        if (menu) {
          _p0.set(rec.x, rec.y + 0.96, rec.z).project(cam);
          _p1.set(rec.x, rec.y + 0.12, rec.z).project(cam);
          if (_p0.z >= -1 && _p0.z <= 1) {
            const cx = (_p0.x * 0.5 + 0.5) * vw;
            const cy = (-_p0.y * 0.5 + 0.5) * vh;
            const botY = (-_p1.y * 0.5 + 0.5) * vh;
            const approxHalfW = Math.max(24, Math.min(58, Math.abs(botY - cy) * 0.68));
            const placeLeft = cx + approxHalfW + 76 > vw;
            const mx = placeLeft ? Math.max(10, cx - approxHalfW - 56) : Math.min(vw - 56, cx + approxHalfW + 22);
            const my = Math.max(54, Math.min(vh - 70, cy));
            menu.style.display = '';
            menu.style.transform = `translate3d(${Math.round(mx)}px, ${Math.round(my)}px, 0) translate(0, -50%)`;
          } else {
            menu.style.display = 'none';
          }
        }
      }
    }

    // D) 更新锁定目标 / 瞄准光环 + 受损行人极简 5 格血条投影
    const validLock = validateLockedTarget();
    let ringTarget = aiming ? hoveredTarget : validLock;
    if (aiming && !ringTarget && isTouchDevice) {
      const list = collectSnowballTargets();
      if (list.length) {
        list.sort((a, b) => a.dist - b.dist);
        if (list[0].dist <= 18) ringTarget = list[0];
      }
    }
    // 非雪球瞄准态下，远程玩家脚下光圈已由全局选中光圈 Campus_Player_SelectRing 统一绘制，避免双环叠加
    if (ringTarget && (aiming || ringTarget.kind !== 'remote')) {
      const tx = ringTarget.kind === 'remote'
        ? ringTarget.entry.wx
        : (ringTarget.root || ringTarget.ped?.root).position.x;
      const tz = ringTarget.kind === 'remote'
        ? ringTarget.entry.wz
        : (ringTarget.root || ringTarget.ped?.root).position.z;
      const ty = (ringTarget.kind === 'remote'
        ? (ringTarget.entry.gy ?? 0.08)
        : (ringTarget.root || ringTarget.ped?.root).position.y) + 0.05;
      aimRingMesh.visible = true;
      aimRingMesh.position.set(tx, ty, tz);
      aimRingMesh.rotation.y = elapsed * (aiming ? 2.2 : 1.3);
      const pulse = 1.0 + Math.sin(elapsed * (aiming ? 6.0 : 3.6)) * 0.07;
      aimRingMesh.scale.setScalar(pulse);
    } else {
      aimRingMesh.visible = false;
    }

    // 受损校园行人 5 格血条投影（满血自动隐藏）
    const camForPed = getCamera ? getCamera() : null;
    const pedsAll = getPedestrians ? getPedestrians() : [];
    const alivePedIds = new Set();
    if (camForPed && pedsAll.length) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (let i = 0; i < pedsAll.length; i++) {
        const pWrap = pedsAll[i];
        const pObj = pWrap?.ped || pWrap;
        const pRoot = pWrap?.root || pObj?.root;
        if (!pObj || !pRoot?.visible) continue;
        const hp = Number.isFinite(pObj.snowHp) ? pObj.snowHp : SNOW_HP_MAX;
        if (hp >= SNOW_HP_MAX && !(pObj.snowFaintTimer > 0)) continue;
        alivePedIds.add(pWrap.id);
        const rec = ensurePedHpEl(pWrap.id);
        if (!rec) continue;
        const headH = pObj.snowFaintTimer > 0 ? 1.05 : 2.02;
        _p0.set(pRoot.position.x, pRoot.position.y + headH, pRoot.position.z).project(camForPed);
        if (_p0.z >= -1 && _p0.z <= 1) {
          const sx = (_p0.x * 0.5 + 0.5) * vw;
          const sy = (-_p0.y * 0.5 + 0.5) * vh;
          rec.wrap.style.display = '';
          rec.wrap.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
          rec.bar.classList.toggle('is-mid', hp <= 3 && hp > 1);
          rec.bar.classList.toggle('is-low', hp <= 1);
          for (let s = 0; s < SNOW_HP_MAX; s++) {
            rec.segs[s].classList.toggle('on', s < hp);
          }
        } else {
          rec.wrap.style.display = 'none';
        }
      }
    }
    for (const [pid, rec] of pedHpEls.entries()) {
      if (!alivePedIds.has(pid)) {
        try { rec.wrap.remove(); } catch {}
        pedHpEls.delete(pid);
      }
    }

    // E) 更新飞行中雪球与命中雪花爆裂
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      if (pr.delay > 0) {
        pr.delay -= dt;
        continue;
      }
      pr.ball.visible = true;
      pr.t += dt;
      // 实时追踪移动中的目标位置，确保选中必中！
      if (pr.targetRef) {
        if (pr.targetRef.kind === 'self') {
          pr.toX = player.position.x;
          pr.toY = (player.position.y || 0.08) + 1.32;
          pr.toZ = player.position.z;
        } else if (pr.targetRef.kind === 'remote' && pr.targetRef.entry?.inited) {
          pr.toX = pr.targetRef.entry.wx;
          pr.toY = (pr.targetRef.entry.gy ?? 0.08) + 1.32;
          pr.toZ = pr.targetRef.entry.wz;
        } else if (pr.targetRef.kind === 'ped') {
          const pedRoot = pr.targetRef.root || pr.targetRef.ped?.root;
          if (pedRoot) {
            pr.toX = pedRoot.position.x;
            pr.toY = pedRoot.position.y + 1.32;
            pr.toZ = pedRoot.position.z;
          }
        }
      }
      const u = Math.min(1, pr.t / pr.dur);
      const bx = pr.fromX + (pr.toX - pr.fromX) * u;
      const bz = pr.fromZ + (pr.toZ - pr.fromZ) * u;
      const by = pr.fromY + (pr.toY - pr.fromY) * u + Math.sin(u * Math.PI) * pr.arcH;
      pr.ball.position.set(bx, by, bz);
      pr.ball.rotation.set(pr.t * 14, pr.t * 11, 0);

      // 尾迹小雪粉
      pr.trailTimer += dt;
      if (pr.trailTimer >= 0.032) {
        pr.trailTimer = 0;
        const tr = pr.trail[pr.trailIdx];
        pr.trailIdx = (pr.trailIdx + 1) % pr.trail.length;
        tr.mesh.position.set(bx, by, bz);
        tr.mesh.visible = true;
        tr.age = 0;
      }
      for (const tr of pr.trail) {
        if (tr.age < tr.maxAge) {
          tr.age += dt;
          const k = Math.max(0, 1 - tr.age / tr.maxAge);
          tr.mesh.scale.setScalar(Math.max(0.01, k * 1.1));
          tr.mesh.position.y -= dt * 0.35;
          if (k <= 0.02) tr.mesh.visible = false;
        }
      }

      if (u >= 1) {
        // 命中爆裂 + 扣血 / 归 0 昏倒 / 受击糊脸甩雪
        spawnSnowBurst(pr.toX, pr.toY, pr.toZ);
        if (pr.targetRef) {
          if (pr.targetRef.kind === 'self') {
            if (pr.hitHp !== null && pr.hitHp !== undefined) {
              selfSnow.hp = pr.hitHp;
            }
            if (pr.hitKo) {
              selfSnow.hp = 0;
              selfSnow.faintUntil = Date.now() + 2000;
              onSelfSnowballKo?.();
              showBanner?.(`被「${pr.fromName || '同学'}」砸晕了，起身恢复满血`);
            } else {
              if (typeof player.triggerSnowHit === 'function') player.triggerSnowHit(2.6);
              showBanner?.(`被「${pr.fromName || '同学'}」砸中了雪球`);
            }
          } else if (pr.targetRef.kind === 'remote' && pr.targetRef.entry) {
            if (pr.hitHp !== null && pr.hitHp !== undefined) {
              pr.targetRef.entry.snowHp = pr.hitHp;
            }
            if (!pr.hitKo) {
              pr.targetRef.entry.snowHitTimer = 2.6;
            }
          } else if (pr.targetRef.kind === 'ped' && pr.targetRef.ped) {
            const pObj = pr.targetRef.ped;
            if (pObj.snowHp === undefined) pObj.snowHp = SNOW_HP_MAX;
            if (pObj.snowFaintTimer > 0) {
              // 昏倒中不叠加伤害
            } else if (pObj.snowShieldTimer > 0) {
              pObj.snowHitTimer = 1.6;
              showBanner?.('目标起身保护中，暂不掉血');
            } else {
              const wasFull = pObj.snowHp >= SNOW_HP_MAX;
              pObj.snowHp = Math.max(0, pObj.snowHp - 1);
              if (wasFull && pObj.snowHp > 0) pObj.snowRegenTimer = 0;
              if (pObj.snowHp <= 0) {
                pObj.snowFaintTimer = 2.0; // 与高空坠落一致 2 秒昏倒
                pObj.snowFaintElapsed = 0;
                pObj.snowHitTimer = 0;
                pObj.snowRegenTimer = 0;
                showBanner?.('目标血量归零，昏倒了');
              } else {
                pObj.snowHitTimer = 2.6;
              }
            }
          }
        }
        root.remove(pr.ball);
        for (const tr of pr.trail) root.remove(tr.mesh);
        projectiles.splice(i, 1);
      }
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      const u = b.age / b.dur;
      if (u >= 1) {
        root.remove(b.group);
        b.ring.material.dispose();
        bursts.splice(i, 1);
        continue;
      }
      for (const ch of b.chunks) {
        ch.vy -= 9.5 * dt;
        ch.mesh.position.x += ch.vx * dt;
        ch.mesh.position.y += ch.vy * dt;
        ch.mesh.position.z += ch.vz * dt;
        ch.mesh.rotation.x += dt * 9;
        ch.mesh.rotation.z += dt * 7;
        const s = Math.max(0.01, ch.sc * (1 - u));
        ch.mesh.scale.setScalar(s);
      }
      const rs = 0.7 + u * 2.6;
      b.ring.scale.setScalar(rs);
      b.ring.material.opacity = (1 - u) * 0.72;
    }
  }

  return {
    root,
    setEnabled(on) {
      enabled = !!on;
      if (!enabled) {
        active = false;
        snowMix = 0.0;
        CAMPUS_3TO2_UNIFORMS.uSnowAmount.value = 0.0;
        exitAimMode();
        clearLockedTarget();
        hideSnowmanLabel();
        clearAllPedHpEls();
      }
    },
    isEnabled: () => enabled,
    isActive: () => active,
    enterAimMode,
    exitAimMode,
    isAiming: () => aiming,
    handlePointerMove,
    handleAimClick,
    tryPickSnowman,
    selectSnowman,
    hideSnowmanLabel,
    setSnowmanDeco,
    buildSnowmanBySelf,
    shovelNearestSnowman,
    spawnBrushSnowPuff,
    isOnPrimaryDrivableRoad,
    craftSnowball,
    isRemoteTargetLocked,
    lockRemoteTarget,
    trySelectTarget,
    selectNearestTarget,
    clearLockedTarget,
    getLockedTarget: () => validateLockedTarget(),
    handleThrowSnowballButton,
    handleSnowballActionButton,
    syncSelfSnowState,
    getSelfSnowHp: () => selfSnow.hp,
    getSnowFightHudState,
    throwSnowballAtTarget,
    upsertSnowman,
    syncSnowmenList,
    handleNetworkSnowEvent,
    update,
    getStats: () => ({
      enabled,
      active,
      snowMix: +snowMix.toFixed(2),
      snowmen: snowmen.size,
      activeFootprints: footprints.filter((f) => f.active).length,
      activeTireTracks: tireTracks.filter((t) => t.active).length,
      activeIceMarks: iceMarks.filter((m) => m.active).length,
      projectiles: projectiles.length,
      aiming,
      selectedSnowmanId,
      balls: selfSnow.balls,
      hp: selfSnow.hp,
      lockedTarget: lockedTarget ? { kind: lockedTarget.kind, id: lockedTarget.id, name: lockedTarget.name } : null,
      pedHpBars: pedHpEls.size,
    }),
  };
}
