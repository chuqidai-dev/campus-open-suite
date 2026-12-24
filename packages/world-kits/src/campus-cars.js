import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from './campus-foliage-3to2.js';
import { PIXEL_SHADING_UNIFORMS } from '../../art-engine/src/pixel-shading.js';

/**
 * hibuaa · 全校统一精致低模汽车资产库（精简 3 款换色模板）
 * - 3 款经典双层低模车型（仅换车身烤漆色，无多余款式与天窗，与单车/电动车同模换色体系一致）：
 * 1) 'sedan'：流线三厢轿车（简洁纯色车顶、倾斜前后挡风、贯通式红尾灯）
 * 2) 'suv'  ：城市 SUV（带银色车顶行李架、粗壮轮眉、绿牌；原 mpv/商用车调用自动归一至本款）
 * 3) 'mini' ：双色车顶校园迷你电车（奶油白撞色车顶 + 鲜活撞色车身 + 绿牌，适配窄车位）
 * - 全校 229 辆停放车辆共享 3 套缓存几何与 3 层实例化合批（paint / glass / detail，共 9 个 InstancedMesh），零额外显存开销
 * - 统一局部坐标系：车宽沿 X，车长沿 Z（车头朝 +Z，车尾朝 -Z），轮胎底严落 y = 0.00
 */

export const CAMPUS_CAR_PALETTE = [
  0xf2f4f7, // 珍珠白
  0x2c3440, // 曜石炭黑（微提亮保留倒角层次）
  0xc8383c, // 釉面酒红
  0x4a76a8, // 北航天青蓝
  0xd5dbe3, // 月光银灰
  0x4e8c68, // 森林墨绿
  0xe4b84e, // 银杏暖黄
  0xd9c7ad, // 奶茶米金
  0x5a6472, // 钛灰金属
  0x6ca6c1, // 晴空浅蓝
];

// 共享通用件材质（全校所有车辆复用同一单例；车窗在 ultra 档自动转为深邃通透暗镜面玻璃，普通/优质 100% 保持原貌）
const MAT_GLASS   = new THREE.MeshStandardMaterial({ color: 0x5d94bc, emissive: 0x10263a, roughness: 0.74, metalness: 0.04, envMapIntensity: 0.12 });
MAT_GLASS.customProgramCacheKey = () => 'campus_car_glass_ultra_v1';
MAT_GLASS.onBeforeCompile = (shader) => {
  shader.uniforms.uCarUltraPbr = PIXEL_SHADING_UNIFORMS.uUltraPbr;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uCarUltraPbr;')
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nif (uCarUltraPbr > 0.5) { diffuseColor.rgb *= vec3(0.22, 0.28, 0.36); }'
    )
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nif (uCarUltraPbr > 0.5) { roughnessFactor = 0.14; }'
    );
};
const MAT_TRIM    = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.78, metalness: 0.14 });
const MAT_TIRE    = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.88, metalness: 0.06 });
const MAT_RIM     = new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.28, metalness: 0.70 });
const MAT_CHROME  = new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.22, metalness: 0.78 });
const MAT_LAMP_F  = new THREE.MeshStandardMaterial({ color: 0xfffce8, emissive: 0x625a36, roughness: 0.18 });
const MAT_LAMP_R  = new THREE.MeshStandardMaterial({ color: 0xe2322c, emissive: 0x641210, roughness: 0.24 });
const MAT_LAMP_R_BRAKE = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2218, emissiveIntensity: 1.45, roughness: 0.16 });
MAT_LAMP_R_BRAKE.userData.noPixelShade = true;
const MAT_PLATE_B = new THREE.MeshStandardMaterial({ color: 0x1e60c4, roughness: 0.42 });
const MAT_PLATE_G = new THREE.MeshStandardMaterial({ color: 0x4ec47a, roughness: 0.42 });
const MAT_ROOF_CR = new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: 0.34, metalness: 0.14 });
const MAT_TURN_AMB = new THREE.MeshStandardMaterial({ color: 0xf4a832, emissive: 0x523408, roughness: 0.24 });
const MAT_LOUVER  = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.84, metalness: 0.16 });

export const CAR_KIND_META = {
  sedan: { code: 's', label: '轿车',     len: 4.44, wid: 1.84, roofY: 1.44, cruise: 34.0, boost: 42.5, turnRate: 6.2, colRadius: 0.72, wheelR: 0.32 },
  suv:   { code: 'u', label: 'SUV',      len: 4.58, wid: 1.90, roofY: 1.65, cruise: 31.5, boost: 39.5, turnRate: 6.0, colRadius: 0.74, wheelR: 0.35 },
  mini:  { code: 'n', label: '迷你电车', len: 2.74, wid: 1.44, roofY: 1.49, cruise: 29.0, boost: 36.5, turnRate: 7.4, colRadius: 0.58, wheelR: 0.25 },
};

export const CAR_CODE_TO_KIND = {
  s: 'sedan',
  u: 'suv',
  n: 'mini',
  // 兼容旧版联机车型码
  m: 'suv',
  d: 'suv',
  b: 'suv',
  g: 'suv',
};

export function normalizeCarKind(kind) {
  if (kind === 'suv' || kind === 'mpv' || kind === 'delivery' || kind === 'minibus' || kind === 'bus') return 'suv';
  if (kind === 'mini') return 'mini';
  return 'sedan';
}

export function getCarKindMeta(kind) {
  return CAR_KIND_META[normalizeCarKind(kind)] || CAR_KIND_META.sedan;
}

function normalizeCarColorHex(bodyHex) {
  if (typeof bodyHex === 'number' && Number.isFinite(bodyHex)) return (bodyHex >>> 0) & 0xffffff;
  return new THREE.Color(bodyHex || 0xf2f4f7).getHex() & 0xffffff;
}

function getLiftedCarPaintColor(bodyHex, target = new THREE.Color()) {
  const key = normalizeCarColorHex(bodyHex);
  target.setHex(key);
  const hsl = {};
  target.getHSL(hsl);
  if (hsl.l < 0.20) {
    target.setHSL(hsl.h, Math.min(hsl.s, 0.28), 0.20 + hsl.l * 0.32);
  }
  return target;
}

// 车身烤漆材质缓存（按色值复用，微调极暗车漆防止在像素化下糊成一团黑）
const _paintCache = new Map();
function getCarPaintMat(bodyHex) {
  const key = normalizeCarColorHex(bodyHex);
  let mat = _paintCache.get(key);
  if (!mat) {
    const col = getLiftedCarPaintColor(key);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.34,
      metalness: 0.28,
    });
    _paintCache.set(key, mat);
  }
  return mat;
}

// 将 Z-Y 侧剖面挤出为沿 X 对称的立体车身（挤出后旋转 -90° 映射：Shape.x = Z 车头朝 +Z，Shape.y = Y 向上）
function extrudeSideProfile(ptsZY, widthX, bevel = 0.045) {
  const sh = new THREE.Shape();
  sh.moveTo(ptsZY[0][0], ptsZY[0][1]);
  for (let i = 1; i < ptsZY.length; i++) sh.lineTo(ptsZY[i][0], ptsZY[i][1]);
  sh.closePath();

  const innerDepth = Math.max(0.08, widthX - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  // 绕 Y 旋转 -π/2 后：原 +x -> +z（车头朝 +Z），原 +z -> -x（左右对称）
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// 3 款车型的双层侧剖面与精准比例规格（所有坐标均为局部米，地平面 y = 0，无天窗简洁纯色车顶）
const SPECS = {
  sedan: {
    len: 4.44, wid: 1.84, wheelR: 0.32, wheelW: 0.22, axleZ: 1.36,
    evPlate: false, roofRails: false, contrastCabin: false,
    lowerPts: [
      [-2.16, 0.32], [ 2.16, 0.32], [ 2.20, 0.56], [ 2.10, 0.78],
      [ 1.14, 0.89], [-1.56, 0.90], [-2.12, 0.84], [-2.20, 0.56],
    ],
    cabinW: 1.56, cabinBevel: 0.030,
    cabinPts: [
      [-1.54, 0.84], [ 1.10, 0.84], [ 0.48, 1.42], [-0.84, 1.42],
    ],
    sideGlassW: 1.615,
    sideGlassPts: [
      [-1.26, 0.95], [ 0.85, 0.95], [ 0.43, 1.35], [-0.80, 1.35],
    ],
    windGlassW: 1.44,
    windGlassPts: [
      [-1.48, 0.94], [ 1.05, 0.94], [ 0.59, 1.37], [-0.96, 1.37],
    ],
    bumperY: 0.36, lampFY: 0.66, lampRY: 0.74,
    mirrorPos: [0.97, 0.98, 0.72],
    pillarW: 1.635, pillarH: 0.42, pillarY: 1.15, pillarZs: [-0.20],
    handleY: 0.80, handleZs: [0.16, -0.66],
  },
  suv: {
    len: 4.58, wid: 1.90, wheelR: 0.35, wheelW: 0.24, axleZ: 1.40,
    evPlate: true, roofRails: true, contrastCabin: false,
    lowerPts: [
      [-2.22, 0.38], [ 2.22, 0.38], [ 2.27, 0.66], [ 2.16, 0.96],
      [ 1.22, 1.04], [-2.14, 1.04], [-2.25, 0.90], [-2.26, 0.62],
    ],
    cabinW: 1.62, cabinBevel: 0.030,
    cabinPts: [
      [-2.10, 0.98], [ 1.18, 0.98], [ 0.64, 1.62], [-1.56, 1.60],
    ],
    sideGlassW: 1.675,
    sideGlassPts: [
      [-1.86, 1.10], [ 0.95, 1.10], [ 0.59, 1.54], [-1.49, 1.54],
    ],
    windGlassW: 1.50,
    windGlassPts: [
      [-2.06, 1.09], [ 1.15, 1.09], [ 0.75, 1.56], [-1.65, 1.56],
    ],
    bumperY: 0.42, lampFY: 0.80, lampRY: 0.88,
    mirrorPos: [1.00, 1.13, 0.80],
    pillarW: 1.695, pillarH: 0.46, pillarY: 1.32, pillarZs: [-0.14, -1.10],
    handleY: 0.94, handleZs: [0.22, -0.68],
  },
  mini: {
    len: 2.74, wid: 1.44, wheelR: 0.25, wheelW: 0.18, axleZ: 0.86,
    evPlate: true, roofRails: false, contrastCabin: true,
    lowerPts: [
      [-1.30, 0.26], [ 1.30, 0.26], [ 1.35, 0.52], [ 1.28, 0.82],
      [ 0.88, 0.88], [-1.30, 0.88], [-1.34, 0.50],
    ],
    cabinW: 1.22, cabinBevel: 0.028,
    cabinPts: [
      [-1.24, 0.84], [ 0.86, 0.84], [ 0.54, 1.48], [-1.00, 1.48],
    ],
    sideGlassW: 1.275,
    sideGlassPts: [
      [-1.08, 0.94], [ 0.70, 0.94], [ 0.48, 1.40], [-0.93, 1.40],
    ],
    windGlassW: 1.10,
    windGlassPts: [
      [-1.285, 0.93], [ 0.895, 0.93], [ 0.645, 1.42], [-1.095, 1.42],
    ],
    bumperY: 0.30, lampFY: 0.66, lampRY: 0.72,
    mirrorPos: [0.77, 0.96, 0.56],
    pillarW: 1.295, pillarH: 0.48, pillarY: 1.17, pillarZs: [-0.18],
    handleY: 0.79, handleZs: [-0.08],
  },
};

const _geoCache = new Map();
function getCarGeos(kind) {
  const k = normalizeCarKind(kind);
  if (_geoCache.has(k)) return _geoCache.get(k);
  const s = SPECS[k];
  const hw = s.wid * 0.5;
  const hl = s.len * 0.5;

  const tire = new THREE.CylinderGeometry(s.wheelR, s.wheelR, s.wheelW, 12);
  tire.rotateZ(Math.PI * 0.5);
  const rim = new THREE.CylinderGeometry(s.wheelR * 0.60, s.wheelR * 0.60, s.wheelW + 0.022, 10);
  rim.rotateZ(Math.PI * 0.5);
  const hub = new THREE.CylinderGeometry(s.wheelR * 0.22, s.wheelR * 0.22, s.wheelW + 0.036, 8);
  hub.rotateZ(Math.PI * 0.5);
  // 半圆形深灰轮眉：仅绕 Z 旋转 90° 使轴沿 X、圆弧严格包覆轮胎上半周（y >= 0）
  const arch = new THREE.CylinderGeometry(s.wheelR + 0.062, s.wheelR + 0.062, 0.10, 12, 1, false, 0, Math.PI);
  arch.rotateZ(Math.PI * 0.5);

  const geos = {
    lowerBody: extrudeSideProfile(s.lowerPts, s.wid, 0.048),
    cabinCore: extrudeSideProfile(s.cabinPts, s.cabinW, s.cabinBevel),
    glassSide: extrudeSideProfile(s.sideGlassPts, s.sideGlassW, 0.008),
    glassWind: extrudeSideProfile(s.windGlassPts, s.windGlassW, 0.006),
    skirt: new THREE.BoxGeometry(s.wid + 0.02, 0.12, s.len - 0.14),
    bumperF: new THREE.BoxGeometry(s.wid - 0.04, 0.19, 0.16),
    bumperR: new THREE.BoxGeometry(s.wid - 0.04, 0.19, 0.16),
    lowerGrille: new THREE.BoxGeometry(s.wid * 0.56, 0.085, 0.04),
    grille: new THREE.BoxGeometry(s.wid * 0.48, 0.17, 0.05),
    chromeBar: new THREE.BoxGeometry(s.wid * 0.54, 0.036, 0.06),
    lampF: new THREE.BoxGeometry(s.wid * 0.20, 0.14, 0.06),
    turnF: new THREE.BoxGeometry(s.wid * 0.06, 0.10, 0.065),
    lampR: new THREE.BoxGeometry(s.wid * 0.24, 0.12, 0.06),
    tailStrip: new THREE.BoxGeometry(s.wid * 0.72, 0.046, 0.055),
    wiper: new THREE.BoxGeometry(s.wid * 0.32, 0.024, 0.028),
    plate: new THREE.BoxGeometry(0.46, 0.14, 0.035),
    mirrorCap: new THREE.BoxGeometry(0.16, 0.10, 0.12),
    mirrorStalk: new THREE.BoxGeometry(0.11, 0.04, 0.04),
    handle: new THREE.BoxGeometry(0.035, 0.038, 0.14),
    pillar: new THREE.BoxGeometry(s.pillarW, s.pillarH - 0.024, 0.085),
    roofRail: new THREE.BoxGeometry(0.055, 0.065, 2.04),
    tire, rim, hub, arch,
    hw, hl, spec: s,
  };
  _geoCache.set(k, geos);
  return geos;
}

const _spokeGeoCache = new Map();
function getWheelSpokeGeo(wheelR, wheelW) {
  const k = `${wheelR.toFixed(3)}_${wheelW.toFixed(3)}`;
  let geo = _spokeGeoCache.get(k);
  if (!geo) {
    geo = new THREE.BoxGeometry(wheelW + 0.032, wheelR * 1.08, wheelR * 0.22);
    _spokeGeoCache.set(k, geo);
  }
  return geo;
}

/**
 * 构建全校统一精致低模汽车（共享 3 套缓存几何：sedan / suv / mini，支持任意车身烤漆色号）
 * @param {number|string} bodyHex 车身烤漆色号（如 0xc8383c / '#f2f4f7'）
 * @param {'sedan'|'suv'|'mini'} kind 车型
 */
export function createCampusCar(bodyHex, kind = 'sedan', opts = null) {
  const k = normalizeCarKind(kind);
  const rawHex = normalizeCarColorHex(bodyHex);
  const g = new THREE.Group();
  g.userData.isCampusCar = true;
  g.userData.carKind = k;
  g.userData.carColorHex = rawHex;
  const G = getCarGeos(k);
  const s = G.spec;
  const matPaint = getCarPaintMat(rawHex);
  const drivable = !!(opts && opts.drivable);
  const bodyHost = drivable ? new THREE.Group() : g;
  if (drivable) {
    bodyHost.name = 'CarBodyPivot';
    g.add(bodyHost);
  }
  const brakeMeshes = drivable ? [] : null;
  const frontSteerPivots = drivable ? [] : null;
  const wheelSpinPivots = drivable ? [] : null;

  // 1. 双层车身：全宽倒角下车身（真实肩线）+ 内收上车厢（立体 A/C 柱与简洁纯色车顶）
  const lowerBody = new THREE.Mesh(G.lowerBody, matPaint);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;

  const cabinCore = new THREE.Mesh(G.cabinCore, s.contrastCabin ? MAT_ROOF_CR : matPaint);
  cabinCore.castShadow = true;
  cabinCore.receiveShadow = true;

  // 2. 晴空蓝反光前后挡风玻璃 + 两侧侧窗玻璃 + B/C 柱分隔条
  const glassSide = new THREE.Mesh(G.glassSide, MAT_GLASS);
  const glassWind = new THREE.Mesh(G.glassWind, MAT_GLASS);
  bodyHost.add(lowerBody, cabinCore, glassSide, glassWind);

  for (const pz of s.pillarZs) {
    const pil = new THREE.Mesh(G.pillar, MAT_TRIM);
    pil.position.set(0, s.pillarY, pz);
    bodyHost.add(pil);
  }
  if (s.roofRails) {
    for (const rx of [-0.64, 0.64]) {
      const rail = new THREE.Mesh(G.roofRail, MAT_CHROME);
      rail.position.set(rx, 1.67, -0.46);
      bodyHost.add(rail);
    }
  }

  // 3. 底部深灰裙边 + 前后立体保险杠
  const skirt = new THREE.Mesh(G.skirt, MAT_TRIM);
  skirt.position.set(0, s.bumperY - 0.04, 0);
  const bumperF = new THREE.Mesh(G.bumperF, MAT_TRIM);
  bumperF.position.set(0, s.bumperY + 0.02, G.hl - 0.02);
  const bumperR = new THREE.Mesh(G.bumperR, MAT_TRIM);
  bumperR.position.set(0, s.bumperY + 0.02, -G.hl + 0.02);
  bodyHost.add(skirt, bumperF, bumperR);

  // 4. 前格栅镀铬条 + 下进气栅 + 暖白前大灯/转向角灯 + 雨刮 + 贯通式红色尾灯 + 蓝/绿车牌
  const grille = new THREE.Mesh(G.grille, MAT_LOUVER);
  grille.position.set(0, s.lampFY - 0.04, G.hl + 0.01);
  const lowerGrille = new THREE.Mesh(G.lowerGrille, MAT_LOUVER);
  lowerGrille.position.set(0, s.bumperY + 0.01, G.hl + 0.048);
  const chromeBar = new THREE.Mesh(G.chromeBar, MAT_CHROME);
  chromeBar.position.set(0, s.lampFY + 0.02, G.hl + 0.025);
  const tailStrip = new THREE.Mesh(G.tailStrip, MAT_LAMP_R);
  tailStrip.position.set(0, s.lampRY, -G.hl - 0.01);
  if (brakeMeshes) brakeMeshes.push(tailStrip);

  const plateMat = s.evPlate ? MAT_PLATE_G : MAT_PLATE_B;
  const plateF = new THREE.Mesh(G.plate, plateMat);
  plateF.position.set(0, s.bumperY + 0.06, G.hl + 0.055);
  const plateR = new THREE.Mesh(G.plate, plateMat);
  plateR.position.set(0, s.bumperY + 0.14, -G.hl - 0.045);
  bodyHost.add(grille, lowerGrille, chromeBar, tailStrip, plateF, plateR);

  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(G.lampF, MAT_LAMP_F);
    hl.position.set(sx * G.hw * 0.72, s.lampFY, G.hl - 0.01);
    const tf = new THREE.Mesh(G.turnF, MAT_TURN_AMB);
    tf.position.set(sx * G.hw * 0.90, s.lampFY - 0.01, G.hl - 0.025);
    const tl = new THREE.Mesh(G.lampR, MAT_LAMP_R);
    tl.position.set(sx * G.hw * 0.70, s.lampRY, -G.hl + 0.01);
    if (brakeMeshes) brakeMeshes.push(tl);
    const wp = new THREE.Mesh(G.wiper, MAT_LOUVER);
    wp.position.set(sx * G.hw * 0.28, s.windGlassPts[1][1] + 0.04, s.windGlassPts[1][0] - 0.02);
    wp.rotation.z = sx * -0.06;
    bodyHost.add(hl, tf, tl, wp);

    // 左右外后视镜（车身同色镜壳 + 暗灰镜柄）
    const [mx, my, mz] = s.mirrorPos;
    const mCap = new THREE.Mesh(G.mirrorCap, matPaint);
    mCap.position.set(sx * mx, my, mz);
    const mStalk = new THREE.Mesh(G.mirrorStalk, MAT_TRIM);
    mStalk.position.set(sx * (mx - 0.08), my - 0.02, mz);
    bodyHost.add(mCap, mStalk);

    // 左右车门把手小点缀
    for (const hz of s.handleZs) {
      const dh = new THREE.Mesh(G.handle, MAT_CHROME);
      dh.position.set(sx * (G.hw + 0.012), s.handleY, hz);
      bodyHost.add(dh);
    }
  }

  // 5. 四只带半圆深灰轮眉 + 双层金属轮毂的立体车轮（严落 y = 0.00）
  const wheelX = G.hw - s.wheelW * 0.34;
  const archX  = G.hw - 0.025;
  for (const sx of [-1, 1]) {
    for (const sz of [-s.axleZ, s.axleZ]) {
      const arch = new THREE.Mesh(G.arch, MAT_TRIM);
      arch.position.set(sx * archX, s.wheelR, sz);
      bodyHost.add(arch);
      if (drivable) {
        const steerPivot = new THREE.Group();
        steerPivot.position.set(sx * wheelX, s.wheelR, sz);
        const spinPivot = new THREE.Group();
        const tire = new THREE.Mesh(G.tire, MAT_TIRE);
        tire.castShadow = true;
        const rim = new THREE.Mesh(G.rim, MAT_RIM);
        const hub = new THREE.Mesh(G.hub, MAT_TRIM);
        const spoke = new THREE.Mesh(getWheelSpokeGeo(s.wheelR, s.wheelW), MAT_TRIM);
        spinPivot.add(tire, rim, hub, spoke);
        steerPivot.add(spinPivot);
        g.add(steerPivot);
        if (sz > 0) frontSteerPivots.push(steerPivot);
        wheelSpinPivots.push(spinPivot);
      } else {
        const tire = new THREE.Mesh(G.tire, MAT_TIRE);
        tire.position.set(sx * wheelX, s.wheelR, sz);
        tire.castShadow = true;
        const rim = new THREE.Mesh(G.rim, MAT_RIM);
        rim.position.set(sx * wheelX, s.wheelR, sz);
        const hub = new THREE.Mesh(G.hub, MAT_TRIM);
        hub.position.set(sx * wheelX, s.wheelR, sz);
        g.add(tire, rim, hub);
      }
    }
  }

  if (!G.localBox) {
    G.localBox = new THREE.Box3().setFromObject(g);
  }
  g.userData.carLocalBox = G.localBox;
  if (drivable) {
    g.userData._driveRig = { bodyPivot: bodyHost, frontSteerPivots, wheelSpinPivots, brakeMeshes };
  }

  return g;
}

// ==================================================
// 全校停放汽车实例化合批注册表 + 独立可驾驶车辆构建器
// ==================================================
const CAR_GRID_CELL = 24;
const _activeCarRecs = [];
const _carGrid = new Map();
const _returningCars = new Map();
let _parkedCarShadowDirty = false;
let _carRingGeo = null;
const _carRingPool = [];
const _carAnimPos = new THREE.Vector3();
const _carAnimScale = new THREE.Vector3();
const _parkedCarGeoCache = new Map();
let _parkedCarMats = null;
let _carShadowMat = null;
let _carSunShadowMat = null;
let _carHeadlightMat = null;
const _carShadowGeoCache = new Map();
const _carSunShadowGeoCache = new Map();
const _carBeamGeoCache = new Map();

const _cTmpMat4 = new THREE.Matrix4();
const _cWorldPos = new THREE.Vector3();
const _cWorldQuat = new THREE.Quaternion();
const _cWorldScale = new THREE.Vector3();
const _cFwd = new THREE.Vector3();
const _cCol = new THREE.Color();
const _cHidPos = new THREE.Vector3();
const _cHidScale = new THREE.Vector3(0.0001, 0.0001, 0.0001);
const _cV3 = new THREE.Vector3();
const _cN3 = new THREE.Vector3();
const _cNMat = new THREE.Matrix3();

function mergeCarPartGeos(parts, withVertexColors = false) {
  if (!parts || parts.length === 0) return null;
  let totalVerts = 0;
  const prepared = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const pos = g.getAttribute('position');
    if (!pos || pos.count === 0) {
      g.dispose();
      continue;
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    prepared.push({ g, mat4: p.mat4, colHex: p.colHex });
    totalVerts += pos.count;
  }
  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = withVertexColors ? new Float32Array(totalVerts * 3) : null;
  let offset = 0;

  for (let i = 0; i < prepared.length; i++) {
    const { g, mat4, colHex } = prepared[i];
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    _cNMat.getNormalMatrix(mat4);
    if (withVertexColors) _cCol.setHex(colHex ?? 0xffffff);
    const cnt = pos.count;
    for (let j = 0; j < cnt; j++) {
      _cV3.fromBufferAttribute(pos, j).applyMatrix4(mat4);
      _cN3.fromBufferAttribute(nrm, j).applyMatrix3(_cNMat).normalize();
      const idx = (offset + j) * 3;
      positions[idx] = _cV3.x;
      positions[idx + 1] = _cV3.y;
      positions[idx + 2] = _cV3.z;
      normals[idx] = _cN3.x;
      normals[idx + 1] = _cN3.y;
      normals[idx + 2] = _cN3.z;
      if (colors) {
        colors[idx] = _cCol.r;
        colors[idx + 1] = _cCol.g;
        colors[idx + 2] = _cCol.b;
      }
    }
    offset += cnt;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

function getParkedCarInstMats() {
  if (_parkedCarMats) return _parkedCarMats;
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.28 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: 0x102438, roughness: 0.74, metalness: 0.04, envMapIntensity: 0.12 });
  const detail = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.56, metalness: 0.28 });
  const driveGlass = glass.clone();
  const driveDetail = detail.clone();
  driveGlass.userData.noSnow = true;
  driveDetail.userData.noSnow = true;
  for (const m of [paint, glass, detail, driveGlass, driveDetail]) {
    m.userData._noVColBake = true;
  }
  _parkedCarMats = { paint, glass, detail, driveGlass, driveDetail };
  return _parkedCarMats;
}

function getParkedCarTemplateGeos(kind) {
  const k = normalizeCarKind(kind);
  if (_parkedCarGeoCache.has(k)) return _parkedCarGeoCache.get(k);
  const tmpl = createCampusCar(0xffffff, k);
  tmpl.updateMatrixWorld(true);
  const paintMat = getCarPaintMat(0xffffff);
  const paintParts = [];
  const glassParts = [];
  const detailParts = [];

  tmpl.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    const mat = obj.material;
    const mat4 = obj.matrixWorld.clone();
    if (mat === paintMat) {
      paintParts.push({ geo: obj.geometry, mat4, colHex: 0xffffff });
    } else if (mat === MAT_GLASS) {
      glassParts.push({ geo: obj.geometry, mat4, colHex: mat.color.getHex() });
    } else {
      // 静态停放车灯直接合并入 detail 顶点色层，零额外 DrawCall
      detailParts.push({ geo: obj.geometry, mat4, colHex: mat.color ? mat.color.getHex() : 0xcccccc });
    }
  });

  const out = {
    paint: mergeCarPartGeos(paintParts, false),
    glass: mergeCarPartGeos(glassParts, true),
    detail: mergeCarPartGeos(detailParts, true),
  };
  _parkedCarGeoCache.set(k, out);
  return out;
}

function acquireCarSettleRing(scene) {
  if (!scene) return null;
  if (!_carRingGeo) {
    _carRingGeo = new THREE.RingGeometry(0.80, 1.0, 24);
    _carRingGeo.rotateX(-Math.PI * 0.5);
  }
  for (let i = 0; i < _carRingPool.length; i++) {
    const r = _carRingPool[i];
    if (!r.userData._busy) {
      r.userData._busy = true;
      r.visible = true;
      if (r.parent !== scene) scene.add(r);
      return r;
    }
  }
  const mat = new THREE.MeshBasicMaterial({
    color: 0xd6dfe8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  mat.userData._noPixelShade = true;
  const mesh = new THREE.Mesh(_carRingGeo, mat);
  mesh.renderOrder = -1;
  mesh.userData.noBuildingFade = true;
  mesh.userData._busy = true;
  scene.add(mesh);
  _carRingPool.push(mesh);
  return mesh;
}

function releaseCarSettleRing(ring) {
  if (!ring) return;
  ring.visible = false;
  ring.userData._busy = false;
  if (ring.material) ring.material.opacity = 0;
}

function applyCarReturnFrame(st, u) {
  const rec = st.rec;
  const ease = 1 - Math.pow(1 - u, 3);
  const settle = Math.sin(u * Math.PI) * (1 - u) * 0.04;
  const sXZ = 0.78 + 0.22 * ease - settle * 0.30;
  const sY = 0.30 + 0.70 * ease + settle;
  const liftY = (1 - ease) * (1 - ease) * 0.14;

  _carAnimPos.copy(st.pos);
  _carAnimPos.y += liftY;
  _carAnimScale.set(st.scale.x * sXZ, st.scale.y * sY, st.scale.z * sXZ);
  _cTmpMat4.compose(_carAnimPos, st.quat, _carAnimScale);
  const ents = rec.entries || rec.meshes.map((im) => ({ im, idx: rec.idx }));
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    e.im.setMatrixAt(e.idx, _cTmpMat4);
    e.im.instanceMatrix.needsUpdate = true;
  }
}

export function resetCampusCarRegistry() {
  _activeCarRecs.length = 0;
  _carGrid.clear();
  for (const st of _returningCars.values()) releaseCarSettleRing(st.ring);
  _returningCars.clear();
  _parkedCarShadowDirty = false;
}

/**
 * 在 batchAndFreezeStaticCampus 之前将全校所有静态停放汽车转为按车型 InstancedMesh（Zone_CampusCars）
 * 并建立空间索引，实现 0 额外 DrawCall + 单车独立显隐 + 关联静态车位碰撞体同步开关
 */
export function finalizeCampusCarRegistry(campusRoot, allColliders = [], { appendToRoot = null } = {}) {
  const isAppend = !!appendToRoot;
  if (!isAppend) {
    _activeCarRecs.length = 0;
    _carGrid.clear();
  }
  if (!campusRoot) return { count: _activeCarRecs.length, group: isAppend ? appendToRoot.getObjectByName('Zone_CampusCars') : null, added: 0 };

  campusRoot.updateMatrixWorld(true);
  const hostRoot = isAppend ? appendToRoot : campusRoot;
  let prevBatch = hostRoot.getObjectByName('Zone_CampusCars');
  if (!isAppend && prevBatch && prevBatch.parent) {
    prevBatch.parent.remove(prevBatch);
    prevBatch = null;
  }

  const found = [];
  const walk = (obj) => {
    if (!obj || !obj.visible) return;
    if (obj.userData && obj.userData.dynamic) return;
    if (obj.userData && obj.userData.isCampusCar && obj.userData.carKind && CAR_KIND_META[obj.userData.carKind]) {
      _cWorldPos.setFromMatrixPosition(obj.matrixWorld);
      if (_cWorldPos.x <= 1100) {
        found.push(obj);
      }
      return;
    }
    const ch = obj.children;
    for (let i = 0; i < ch.length; i++) walk(ch[i]);
  };
  walk(campusRoot);

  if (found.length === 0) return { count: _activeCarRecs.length, group: prevBatch || null, added: 0 };

  const byKind = new Map();
  for (let i = 0; i < found.length; i++) {
    const cg = found[i];
    const k = cg.userData.carKind;
    let arr = byKind.get(k);
    if (!arr) { arr = []; byKind.set(k, arr); }
    arr.push(cg);
  }

  const createdCarsRoot = !prevBatch;
  const carsRoot = prevBatch || new THREE.Group();
  if (createdCarsRoot) {
    carsRoot.name = 'Zone_CampusCars';
    carsRoot.userData.dynamic = true;
    carsRoot.userData.noBuildingFade = true;
  }

  const mats = getParkedCarInstMats();

  const CAR_DETAIL_CELL = 180;
  for (const [kind, list] of byKind.entries()) {
    const n = list.length;
    const geos = getParkedCarTemplateGeos(kind);
    const meta = getCarKindMeta(kind);
    // 车身烤漆与车窗保持单批全距常驻（~100 面/辆 + 阴影）；
    // 细部配件层（后视镜/雨刷/格栅/灯罩/轮毂，~900 面/辆）按 110m 空间分格，92m 外由 campus-lod 无感隐身，零视觉落差立省 ~20 万面
    const baseLayerDefs = [
      ['paint', geos.paint, mats.paint, true],
      ['glass', geos.glass, mats.glass, false],
    ];
    const baseLayerMeshes = [];
    for (const [lname, geo, mat, castSh] of baseLayerDefs) {
      if (!geo) continue;
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.name = `InstCars_${kind}_${lname}`;
      im.castShadow = castSh;
      im.receiveShadow = true;
      im.userData.noBuildingFade = true;
      im.userData.dynamic = true;
      carsRoot.add(im);
      baseLayerMeshes.push({ lname, im });
    }

    // 预分组细部层空间格
    const detailCells = new Map();
    const carDetailSlot = new Array(n);
    if (geos.detail) {
      for (let i = 0; i < n; i++) {
        _cWorldPos.setFromMatrixPosition(list[i].matrixWorld);
        const gx = Math.floor(_cWorldPos.x / CAR_DETAIL_CELL);
        const gz = Math.floor(_cWorldPos.z / CAR_DETAIL_CELL);
        const dKey = `${gx}_${gz}`;
        let cell = detailCells.get(dKey);
        if (!cell) { cell = { gx, gz, indices: [], im: null }; detailCells.set(dKey, cell); }
        carDetailSlot[i] = { cell, localIdx: cell.indices.length };
        cell.indices.push(i);
      }
      for (const cell of detailCells.values()) {
        const im = new THREE.InstancedMesh(geos.detail, mats.detail, cell.indices.length);
        im.name = `InstCars_${kind}_detail_c${cell.gx}_${cell.gz}`;
        im.castShadow = false;
        im.receiveShadow = true;
        im.userData.noBuildingFade = true;
        im.userData.dynamic = true;
        im.userData._lodMaxDist = 92;
        carsRoot.add(im);
        cell.im = im;
      }
    }

    for (let i = 0; i < n; i++) {
      const cg = list[i];
      const worldMat = cg.matrixWorld;
      worldMat.decompose(_cWorldPos, _cWorldQuat, _cWorldScale);
      _cFwd.set(0, 0, 1).applyQuaternion(_cWorldQuat);
      const worldYaw = Math.atan2(_cFwd.x, _cFwd.z);
      const worldScale = (_cWorldScale.x + _cWorldScale.y + _cWorldScale.z) / 3;
      const colorHex = cg.userData.carColorHex ?? 0xf2f4f7;
      getLiftedCarPaintColor(colorHex, _cCol);

      _cHidPos.set(_cWorldPos.x, -220, _cWorldPos.z);
      _cTmpMat4.compose(_cHidPos, _cWorldQuat, _cHidScale);
      const hiddenMatrix = new Float32Array(_cTmpMat4.elements);
      const origMatrix = new Float32Array(worldMat.elements);

      const meshes = [];
      const entries = [];
      for (let li = 0; li < baseLayerMeshes.length; li++) {
        const { lname, im } = baseLayerMeshes[li];
        im.setMatrixAt(i, worldMat);
        if (lname === 'paint') im.setColorAt(i, _cCol);
        meshes.push(im);
        entries.push({ im, idx: i });
      }
      const dSlot = carDetailSlot[i];
      if (dSlot && dSlot.cell.im) {
        dSlot.cell.im.setMatrixAt(dSlot.localIdx, worldMat);
        meshes.push(dSlot.cell.im);
        entries.push({ im: dSlot.cell.im, idx: dSlot.localIdx });
      }

      // 关联该车位可能自带的小尺寸静态包围盒（如 4 公寓门口停放车位碰撞盒），驾离时临时禁用、还车后恢复
      const matchedColliders = [];
      if (Array.isArray(allColliders) && allColliders.length) {
        for (let ci = 0; ci < allColliders.length; ci++) {
          const c = allColliders[ci];
          const cw = c.maxX - c.minX;
          const cz = c.maxZ - c.minZ;
          if (cw <= 12 && cz <= 12 &&
              _cWorldPos.x >= c.minX - 0.25 && _cWorldPos.x <= c.maxX + 0.25 &&
              _cWorldPos.z >= c.minZ - 0.25 && _cWorldPos.z <= c.maxZ + 0.25) {
            matchedColliders.push(c);
          }
        }
      }

      const rec = {
        id: _activeCarRecs.length,
        isCar: true,
        kind,
        meta,
        colorHex,
        x: _cWorldPos.x,
        y: _cWorldPos.y,
        z: _cWorldPos.z,
        worldYaw,
        worldScale,
        halfWid: meta.wid * 0.5 * worldScale,
        halfLen: meta.len * 0.5 * worldScale,
        meshes,
        entries,
        idx: i,
        origMatrix,
        hiddenMatrix,
        colliders: matchedColliders,
        hidden: false,
        valid: true,
      };
      _activeCarRecs.push(rec);

      const cx = Math.floor(rec.x / CAR_GRID_CELL);
      const cz = Math.floor(rec.z / CAR_GRID_CELL);
      const gKey = `${cx},${cz}`;
      let cell = _carGrid.get(gKey);
      if (!cell) { cell = []; _carGrid.set(gKey, cell); }
      cell.push(rec);

      if (cg.parent) cg.parent.remove(cg);
    }

    for (let li = 0; li < baseLayerMeshes.length; li++) {
      const { im } = baseLayerMeshes[li];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
    }
    for (const cell of detailCells.values()) {
      if (!cell.im) continue;
      cell.im.instanceMatrix.needsUpdate = true;
      cell.im.computeBoundingSphere();
    }
  }

  if (createdCarsRoot) hostRoot.add(carsRoot);
  return { count: _activeCarRecs.length, group: carsRoot, added: found.length, created: createdCarsRoot };
}

export function findNearestAvailableCar(x, y, z, maxSurfaceDist = 1.65) {
  if (_activeCarRecs.length === 0) return null;
  const span = Math.max(1, Math.ceil((maxSurfaceDist + 6.0) / CAR_GRID_CELL));
  const cx = Math.floor(x / CAR_GRID_CELL);
  const cz = Math.floor(z / CAR_GRID_CELL);
  let best = null;
  let bestDist = maxSurfaceDist;

  for (let dx = -span; dx <= span; dx++) {
    for (let dz = -span; dz <= span; dz++) {
      const cell = _carGrid.get(`${cx + dx},${cz + dz}`);
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const rec = cell[i];
        if (!rec.valid || rec.hidden) continue;
        if (Math.abs(rec.y - y) > 2.4) continue;
        const rx = x - rec.x;
        const rz = z - rec.z;
        const cosY = Math.cos(rec.worldYaw);
        const sinY = Math.sin(rec.worldYaw);
        const lx = rx * cosY - rz * sinY;
        const lz = rx * sinY + rz * cosY;
        const ex = Math.max(0, Math.abs(lx) - rec.halfWid);
        const ez = Math.max(0, Math.abs(lz) - rec.halfLen);
        const surfDist = Math.hypot(ex, ez);
        if (surfDist <= bestDist) {
          bestDist = surfDist;
          best = rec;
        }
      }
    }
  }
  return best;
}

export function setParkedCarHidden(rec, hidden, opts = null) {
  if (!rec || !rec.valid || !rec.meshes || !rec.origMatrix || !rec.hiddenMatrix) return false;
  const want = !!hidden;
  if (rec.hidden === want) return false;

  const existingAnim = _returningCars.get(rec);
  if (existingAnim) {
    releaseCarSettleRing(existingAnim.ring);
    _returningCars.delete(rec);
  }

  if (rec.colliders && rec.colliders.length) {
    for (let i = 0; i < rec.colliders.length; i++) {
      rec.colliders[i]._carDisabled = want;
    }
  }

  if (!want && opts?.animate !== false) {
    _cTmpMat4.fromArray(rec.origMatrix);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    _cTmpMat4.decompose(pos, quat, scale);
    const st = {
      rec,
      t: 0,
      dur: 0.42,
      pos,
      quat,
      scale,
      ring: null,
    };
    _returningCars.set(rec, st);
    applyCarReturnFrame(st, 0);
    rec.hidden = false;
    return true;
  }

  _cTmpMat4.fromArray(want ? rec.hiddenMatrix : rec.origMatrix);
  const ents = rec.entries || rec.meshes.map((im) => ({ im, idx: rec.idx }));
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    e.im.setMatrixAt(e.idx, _cTmpMat4);
    e.im.instanceMatrix.needsUpdate = true;
  }
  rec.hidden = want;
  _parkedCarShadowDirty = true;
  return true;
}

export function updateCampusCarRespawns(dt, scene = null) {
  let shadowChanged = _parkedCarShadowDirty;
  _parkedCarShadowDirty = false;
  if (_returningCars.size === 0) return shadowChanged;
  const step = Math.min(0.08, Math.max(0, dt || 0));
  for (const [rec, st] of _returningCars.entries()) {
    st.t += step;
    if (!st.ring && scene) {
      st.ring = acquireCarSettleRing(scene);
      if (st.ring) {
        st.ring.position.set(rec.x, rec.y + 0.026, rec.z);
        st.ring.rotation.set(0, rec.worldYaw || 0, 0);
      }
    }
    const u = Math.min(1, st.t / st.dur);
    if (u >= 1) {
      _cTmpMat4.fromArray(rec.origMatrix);
      const ents = rec.entries || rec.meshes.map((im) => ({ im, idx: rec.idx }));
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        e.im.setMatrixAt(e.idx, _cTmpMat4);
        e.im.instanceMatrix.needsUpdate = true;
      }
      releaseCarSettleRing(st.ring);
      _returningCars.delete(rec);
      shadowChanged = true;
    } else {
      applyCarReturnFrame(st, u);
      if (st.ring) {
        const sc = 0.86 + 0.28 * (1 - Math.pow(1 - u, 2));
        st.ring.scale.set(rec.halfWid * 1.18 * sc, 1, rec.halfLen * 1.12 * sc);
        st.ring.material.opacity = 0.20 * (1 - u) * Math.min(1, u * 5);
      }
    }
  }
  return shadowChanged;
}

export function getCampusCarStats() {
  const byKind = {};
  let hiddenCount = 0;
  for (let i = 0; i < _activeCarRecs.length; i++) {
    const r = _activeCarRecs[i];
    byKind[r.kind] = (byKind[r.kind] || 0) + 1;
    if (r.hidden) hiddenCount++;
  }
  return {
    activeCount: _activeCarRecs.length,
    hiddenCount,
    byKind,
  };
}

function getCarShadowMesh(kind) {
  const meta = getCarKindMeta(kind);
  if (!_carShadowMat) {
    _carShadowMat = new THREE.MeshBasicMaterial({
      color: 0x14202c,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    _carShadowMat.userData.isPlanarShadow = true;
    _carShadowMat.userData._noPixelShade = true;
  }
  let geo = _carShadowGeoCache.get(kind);
  if (!geo) {
    geo = new THREE.PlaneGeometry(meta.wid * 1.06, meta.len * 1.02);
    geo.rotateX(-Math.PI / 2);
    _carShadowGeoCache.set(kind, geo);
  }
  const m = new THREE.Mesh(geo, _carShadowMat);
  m.position.set(0, 0.018, 0);
  m.renderOrder = -1;
  m.userData.noBuildingFade = true;
  return m;
}

function getCarSunShadowMaterial() {
  if (_carSunShadowMat) return _carSunShadowMat;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uSunsetFactor: CAMPUS_3TO2_UNIFORMS.uSunsetFactor,
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aLayerY;
      uniform vec3 uSunDir;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        vec4 wPos = modelMatrix * vec4(position, 1.0);
        float groundY = modelMatrix[3].y;
        float h = max(0.0, wPos.y - groundY);
        // 太阳越低影长自然拉长（限制最低仰角防黄昏影过长穿墙/穿路缘）
        float sunY = max(0.46, uSunDir.y);
        vec2 projXZ = wPos.xz - (uSunDir.xz / sunY) * h;
        vec3 shadowW = vec3(projXZ.x, groundY + aLayerY, projXZ.y);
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
      uniform float uSunsetFactor;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        #include <logdepthbuf_fragment>
        if (vWorldXZ.x > 1080.0) discard;
        // 按车身离地高度产生自然水彩浓淡变化（近底盘深青靛 → 车身清透青蓝 → 车顶柔透天青）
        float hNorm = clamp(vHeight / 1.65, 0.0, 1.0);
        float baseCore = 1.0 - smoothstep(0.0, 0.35, hNorm);
        float tipFade  = smoothstep(0.62, 1.0, hNorm);

        // 世界空间锁定的柔和双频水彩晕染色偏（行驶/静止 0 闪烁，与角色平面影同源水彩语言）
        float wash = 0.5 + 0.5 * sin(vWorldXZ.x * 4.6 + vWorldXZ.y * 3.5) * cos(vWorldXZ.x * 3.1 - vWorldXZ.y * 5.2);

        // 白天：清透冷青灰蓝水彩罩染（对齐校园太阳阴影比例，暗柏油/浅灰铺装与建筑阴影内均自然沉稳、不泛电光蓝）
        // 黄昏：自然过渡冷紫靛水彩；夜晚：柔和收敛至轻淡月影
        float sunsetMix = clamp(uSunsetFactor, 0.0, 1.0);
        float strength  = mix(0.22, 1.0, smoothstep(0.18, 0.68, uDayFactor));

        vec3 dayCore = vec3(0.28, 0.36, 0.56);
        vec3 dayMid  = vec3(0.34, 0.43, 0.65);
        vec3 dayWash = vec3(0.37, 0.47, 0.67);
        vec3 dayTip  = vec3(0.42, 0.51, 0.71);

        vec3 sunCore = vec3(0.26, 0.28, 0.56);
        vec3 sunMid  = vec3(0.32, 0.34, 0.65);
        vec3 sunWash = vec3(0.36, 0.35, 0.67);
        vec3 sunTip  = vec3(0.40, 0.40, 0.72);

        vec3 coreCol = mix(dayCore, sunCore, sunsetMix);
        vec3 midCol  = mix(dayMid,  sunMid,  sunsetMix);
        vec3 washCol = mix(dayWash, sunWash, sunsetMix);
        vec3 tipCol  = mix(dayTip,  sunTip,  sunsetMix);

        vec3 filterCol = mix(midCol, washCol, wash * 0.48);
        filterCol = mix(filterCol, coreCol, baseCore * 0.65);
        filterCol = mix(filterCol, tipCol, tipFade * 0.34);

        vec3 finalMul = mix(vec3(1.0), filterCol, strength);
        // 物理水彩罩染混合（out.rgb = dst.rgb * finalMul，且严格保留目标 alpha 零干扰 pixel-pass 描边）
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
  mat.userData.isPlanarShadow = true;
  mat.userData.noPixelShade = true;
  mat.userData._noPixelShade = true;
  _carSunShadowMat = mat;
  return mat;
}

function getCarSunShadowGeo(kind) {
  const k = normalizeCarKind(kind);
  let geo = _carSunShadowGeoCache.get(k);
  if (geo) return geo;

  const s = SPECS[k];
  // 两块严格凸体按单调递减微层高顺序合批（lowerBody 0.032m 先画 → cabinCore 0.028m 后画），
  // 配合 FrontSide 剔除背光面 + depthWrite/LessDepth，1 DrawCall 且 0 自重叠双黑、0 Z-fighting
  const parts = [
    { src: extrudeSideProfile(s.lowerPts, s.wid, 0), layerY: 0.032 },
    { src: extrudeSideProfile(s.cabinPts, s.cabinW, 0), layerY: 0.028 },
  ];
  let totalVerts = 0;
  const prepared = [];
  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i].src;
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (g !== raw) raw.dispose();
    const pos = g.getAttribute('position');
    if (!pos || pos.count === 0) {
      g.dispose();
      continue;
    }
    prepared.push({ g, pos, layerY: parts[i].layerY });
    totalVerts += pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const layers = new Float32Array(totalVerts);
  let vOff = 0;
  for (let i = 0; i < prepared.length; i++) {
    const { g, pos, layerY } = prepared[i];
    const cnt = pos.count;
    for (let j = 0; j < cnt; j++) {
      const dst3 = (vOff + j) * 3;
      positions[dst3] = pos.getX(j);
      positions[dst3 + 1] = pos.getY(j);
      positions[dst3 + 2] = pos.getZ(j);
      layers[vOff + j] = layerY;
    }
    vOff += cnt;
    g.dispose();
  }

  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aLayerY', new THREE.BufferAttribute(layers, 1));
  geo.computeBoundingSphere();
  if (geo.boundingSphere) geo.boundingSphere.radius += 4.8;
  _carSunShadowGeoCache.set(k, geo);
  return geo;
}

function getCarSunShadowMesh(kind) {
  const m = new THREE.Mesh(getCarSunShadowGeo(kind), getCarSunShadowMaterial());
  m.name = 'CarSunPlanarShadow';
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 9;
  m.userData.isPlanarShadow = true;
  m.userData.noPixelShade = true;
  m.userData.noBuildingFade = true;
  return m;
}

function getCarHeadlightPoolMesh(kind) {
  const meta = getCarKindMeta(kind);
  if (!_carHeadlightMat) {
    let beamTex = null;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 64;
      const ctx = cv.getContext('2d');
      if (ctx) {
        // 左右双灯柔和光锥渐变，近车头亮、远端自然羽化消散（晴天克制柔和，傍晚/夜景更出彩）
        for (const cx of [20, 44]) {
          const gr = ctx.createRadialGradient(cx, 62, 2, cx, 36, 36);
          gr.addColorStop(0, 'rgba(255, 246, 200, 0.55)');
          gr.addColorStop(0.55, 'rgba(255, 244, 190, 0.18)');
          gr.addColorStop(1, 'rgba(255, 244, 190, 0)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, 64, 64);
        }
        beamTex = new THREE.CanvasTexture(cv);
      }
    }
    _carHeadlightMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: beamTex,
      transparent: true,
      opacity: beamTex ? 0.55 : 0.10,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    _carHeadlightMat.userData._noPixelShade = true;
  }
  let geo = _carBeamGeoCache.get(kind);
  if (!geo) {
    const reach = Math.min(3.4, Math.max(2.0, meta.len * 0.52));
    // PlaneGeometry 绕 X 旋 -PI/2 后法线朝 +Y，且 UV v=0 在 +Z（车头端）、v=1 在 -Z（反转至 +Z 远端）
    geo = new THREE.PlaneGeometry(meta.wid * 1.38, reach);
    geo.rotateX(-Math.PI * 0.5);
    geo.rotateY(Math.PI);
    geo.translate(0, 0, reach * 0.5);
    _carBeamGeoCache.set(kind, geo);
  }
  const m = new THREE.Mesh(geo, _carHeadlightMat);
  m.position.set(0, 0.024, meta.len * 0.5 + 0.02);
  m.renderOrder = -1;
  m.userData.noBuildingFade = true;
  return m;
}

const _drivableCarRigCache = new Map();
function getDrivableCarRigGeos(kind) {
  const k = normalizeCarKind(kind);
  if (_drivableCarRigCache.has(k)) return _drivableCarRigCache.get(k);

  const tmpl = createCampusCar(0xffffff, k, { drivable: true });
  tmpl.updateMatrixWorld(true);
  const rig = tmpl.userData._driveRig;
  const paintMat = getCarPaintMat(0xffffff);
  const brakeSet = new Set(rig.brakeMeshes || []);
  const frontSet = new Set(rig.frontSteerPivots || []);

  const paintParts = [];
  const glassParts = [];
  const brakeParts = [];
  const detailParts = [];

  rig.bodyPivot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    const mat = obj.material;
    const mat4 = obj.matrixWorld.clone();
    if (brakeSet.has(obj)) {
      brakeParts.push({ geo: obj.geometry, mat4, colHex: 0xffffff });
    } else if (mat === paintMat) {
      paintParts.push({ geo: obj.geometry, mat4, colHex: 0xffffff });
    } else if (mat === MAT_GLASS) {
      glassParts.push({ geo: obj.geometry, mat4, colHex: mat.color.getHex() });
    } else {
      detailParts.push({ geo: obj.geometry, mat4, colHex: mat.color ? mat.color.getHex() : 0xcccccc });
    }
  });

  // 合并单只车轮（轮胎 + 轮毂 + 轮心 + 辐条 = 1 DrawCall，4 轮独立转向/旋转共 4 DrawCall）
  const wheelParts = [];
  const idMat = new THREE.Matrix4();
  const sampleSpin = rig.wheelSpinPivots[0];
  if (sampleSpin) {
    sampleSpin.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.material) return;
      wheelParts.push({
        geo: obj.geometry,
        mat4: idMat,
        colHex: obj.material.color ? obj.material.color.getHex() : 0x20242a,
      });
    });
  }

  const wheelAnchors = [];
  for (let i = 0; i < rig.wheelSpinPivots.length; i++) {
    const steerP = rig.wheelSpinPivots[i].parent;
    if (!steerP) continue;
    wheelAnchors.push({
      x: steerP.position.x,
      y: steerP.position.y,
      z: steerP.position.z,
      isFront: frontSet.has(steerP),
    });
  }

  const out = {
    paint: mergeCarPartGeos(paintParts, false),
    glass: mergeCarPartGeos(glassParts, true),
    brakes: mergeCarPartGeos(brakeParts, false),
    detail: mergeCarPartGeos(detailParts, true),
    wheel: mergeCarPartGeos(wheelParts, true),
    wheelAnchors,
  };
  _drivableCarRigCache.set(k, out);
  return out;
}

/**
 * 构建可实时驾驶的独立校园汽车实例（车身合批仅 ~8 DrawCall + 四轮独立滚动/前轮转向 + 车身悬架俯仰侧倾 + 刹车尾灯点亮）
 */
export function createDrivableCarMesh({ kind = 'sedan', colorHex = 0xf2f4f7, scale = 1.0 } = {}) {
  const k = normalizeCarKind(kind);
  const meta = getCarKindMeta(k);
  const rawHex = normalizeCarColorHex(colorHex);
  const rigGeos = getDrivableCarRigGeos(k);
  const mats = getParkedCarInstMats();

  const group = new THREE.Group();
  group.name = `Drivable_Car_${k}`;
  group.rotation.order = 'YXZ';
  group.scale.setScalar(Number.isFinite(scale) && scale > 0.2 ? scale : 1.0);
  group.userData.noBuildingFade = true;
  group.userData.isRideableVehicle = true;
  group.userData.isDrivableCar = true;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'CarBodyPivot';
  bodyPivot.userData.noBuildingFade = true;
  group.add(bodyPivot);

  if (rigGeos.paint) {
    const m = new THREE.Mesh(rigGeos.paint, getCarPaintMat(rawHex));
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    bodyPivot.add(m);
  }
  if (rigGeos.glass) {
    const m = new THREE.Mesh(rigGeos.glass, mats.driveGlass);
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    bodyPivot.add(m);
  }
  let brakeMesh = null;
  if (rigGeos.brakes) {
    brakeMesh = new THREE.Mesh(rigGeos.brakes, MAT_LAMP_R);
    brakeMesh.userData.noBuildingFade = true;
    bodyPivot.add(brakeMesh);
  }
  if (rigGeos.detail) {
    const m = new THREE.Mesh(rigGeos.detail, mats.driveDetail);
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    bodyPivot.add(m);
  }

  const frontSteerPivots = [];
  const wheelSpinMeshes = [];
  if (rigGeos.wheel) {
    for (let i = 0; i < rigGeos.wheelAnchors.length; i++) {
      const wa = rigGeos.wheelAnchors[i];
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wa.x, wa.y, wa.z);
      steerPivot.userData.noBuildingFade = true;
      const wMesh = new THREE.Mesh(rigGeos.wheel, mats.detail);
      wMesh.castShadow = false;
      wMesh.receiveShadow = true;
      wMesh.userData.noBuildingFade = true;
      steerPivot.add(wMesh);
      group.add(steerPivot);
      if (wa.isFront) frontSteerPivots.push(steerPivot);
      wheelSpinMeshes.push(wMesh);
    }
  }

  const shadow = getCarShadowMesh(k);
  const sunShadow = getCarSunShadowMesh(k);
  const beam = getCarHeadlightPoolMesh(k);
  group.add(shadow, sunShadow, beam);

  let lastBraking = false;

  const ctrl = {
    group,
    isCar: true,
    isScooter: false,
    carKind: k,
    meta,
    colorHex: rawHex,
    wheelRadius: meta.wheelR,
    wheelSpin: 0,
    steerAngle: 0,
    updateMotion(forwardDist, steerAngle = 0, bodyRoll = 0, bodyPitch = 0, isBraking = false) {
      const ds = Number.isFinite(forwardDist) ? forwardDist : 0;
      if (Math.abs(ds) > 1e-6) {
        this.wheelSpin = (this.wheelSpin + ds / this.wheelRadius) % (Math.PI * 200);
        for (let i = 0; i < wheelSpinMeshes.length; i++) {
          wheelSpinMeshes[i].rotation.x = this.wheelSpin;
        }
      }
      const st = Number.isFinite(steerAngle) ? steerAngle : 0;
      this.steerAngle = st;
      for (let i = 0; i < frontSteerPivots.length; i++) {
        frontSteerPivots[i].rotation.y = st;
      }
      bodyPivot.rotation.z = Number.isFinite(bodyRoll) ? bodyRoll : 0;
      bodyPivot.rotation.x = Number.isFinite(bodyPitch) ? bodyPitch : 0;
      const brk = !!isBraking;
      if (brk !== lastBraking && brakeMesh) {
        lastBraking = brk;
        brakeMesh.material = brk ? MAT_LAMP_R_BRAKE : MAT_LAMP_R;
      }
    },
    setHeadlightVisible(vis) {
      if (beam) beam.visible = !!vis;
    },
    resetPose() {
      this.wheelSpin = 0;
      this.steerAngle = 0;
      for (let i = 0; i < wheelSpinMeshes.length; i++) wheelSpinMeshes[i].rotation.x = 0;
      for (let i = 0; i < frontSteerPivots.length; i++) frontSteerPivots[i].rotation.y = 0;
      bodyPivot.rotation.set(0, 0, 0);
      if (lastBraking && brakeMesh) {
        lastBraking = false;
        brakeMesh.material = MAT_LAMP_R;
      }
      if (beam) beam.visible = true;
      group.rotation.set(0, 0, 0);
    },
  };
  group.userData.vehicleCtrl = ctrl;
  return ctrl;
}
