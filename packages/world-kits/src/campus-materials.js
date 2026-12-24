import * as THREE from '../../../vendor/three/build/three.module.js';
import { PIXEL_SHADING_UNIFORMS } from '../../art-engine/src/pixel-shading.js';

/**
 * 北航学院路校区 · 全校统一共享材质与调色板库（v16.3 像素化风格友好版）
 *
 * 设计原则（面向最终低模像素化/风格化转译）：
 * 1. 统一主调色板：全校 45 个分区共用同一套单例基础材质，消除跨片区路面/人行道/路缘/草坪/绿篱/金属色差；
 * 2. 干净低频纯色：去除高频砖缝/石点/颗粒噪点贴图，配合 3D 几何体块在像素化渲染（NearestFilter + 法线/深度描边）
 * 下呈现零摩尔纹、零闪烁、清晰利落的独立游戏美术观感；
 * 3. 极致显存与 Shader 复用：减少数百个重复 MeshStandardMaterial 实例。
*/

// ==================================================
// 1. 全校统一主调色板常量
// ==================================================
export const CAMPUS_PALETTE = {
  // 地景与路网
  lawn:         0x68ac5a, // 吉卜力×皮克敏温润水彩草坪
  asphalt:      0x464d56, // 统一深灰蓝沥青路
  sidewalk:     0xb8b6ae, // 统一温润灰砖人行道
  plazaStone:   0xd9d4c7, // 统一浅米花岗岩广场石板
  redBrick:     0xb56b5a, // 统一暖红砖广场/步道
  curbGray:     0xc2c1ba, // 标准灰花岗岩路缘石
  curbYellow:   0xebaf1c, // 北航标志亮黄路缘石
  // 绿化与自然
  hedge:        0x488f4c, // 统一清新水彩修剪冬青绿篱
  bark:         0x645240, // 标准温润树干
  barkPale:     0x968b7c, // 法桐浅灰褐树干
  soil:         0x524436, // 树池/花坛深褐种植土
  // 建筑通用基础色系
  wallWhite:    0xeeede6, // 暖白外墙/铝板
  wallLightGray:0xd6d8dc, // 浅冷灰现代楼墙
  wallSandstone:0xd8ccb8, // 1950s 经典暖米黄斩假石
  wallCharcoal: 0x3e444c, // 经典深炭灰青砖/清水混凝土
  wallSlateBlue:0x4b5c6d, // 图书馆/办公楼蓝灰石材
  glassBlue:    0x3a6c98, // 统一晴空蓝玻璃/幕墙
  glassDark:    0x223344, // 统一深蓝灰门厅/阴影窗玻璃
  frameDark:    0x353c45, // 深炭灰窗框/金属骨架
  steel:        0xc6cdd4, // 统一亮银不锈钢栏杆/灯杆
  roofSlab:     0xb6bac0, // 浅灰平屋面
  dormRoof:     0x686f78, // 学生公寓区 & 合一楼统一无拼贴风化板岩灰 SBS 防水平屋面
  roofTileGray: 0x666c74, // 老主楼群及一至四号楼/南北连廊统一经典历史青灰瓦顶
};

// ==================================================
// 2. 全校唯一共享单例材质（地景与路网）
// ==================================================
export const CAMPUS_LAWN_HEX = CAMPUS_PALETTE.lawn;

// 吉卜力×皮克敏手绘水彩草毯世界坐标贴图（柔和有机湿画色晕，告别生硬方格与假花点；
// 预烘焙 512×512 硬件三线性 Mipmap + 8× 各向异性，近景温润绒感、远景零摩尔纹零闪烁）
function _createCampusLawnMosaicTex() {
  if (typeof document === 'undefined') return null;
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = true;

  // 1. 基底：与参考图一致的清润水彩草坪绿 #68ac5a
  ctx.fillStyle = '#68ac5a';
  ctx.fillRect(0, 0, S, S);

  let seed = 20261203;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 无缝平铺柔和水彩晕染圆斑（3×3 环绕绘制，0 接缝、0 像素方块感）
  const dabSeamless = (cx, cy, r, colRgba) => {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const px = cx + ox * S;
        const py = cy + oy * S;
        if (px + r < 0 || px - r > S || py + r < 0 || py - r > S) continue;
        const g = ctx.createRadialGradient(px, py, r * 0.08, px, py, r);
        g.addColorStop(0.0, colRgba);
        g.addColorStop(1.0, 'rgba(104,172,90,0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // 2. 宽幅柔和水彩光斑（沉静苔绿 ↔ 向阳暖嫩绿，丝绒过渡）
  const washes = [
    'rgba(88,154,80,0.16)',
    'rgba(95,162,84,0.14)',
    'rgba(118,184,96,0.16)',
    'rgba(126,190,102,0.14)',
  ];
  for (let i = 0; i < 48; i++) {
    dabSeamless(rnd() * S, rnd() * S, 42 + rnd() * 68, washes[i % washes.length]);
  }
  // 3. 极柔和短绒草丝微粒（极低对比度，保留水彩纸纹呼吸感）
  for (let i = 0; i < 160; i++) {
    const col = rnd() > 0.45 ? 'rgba(130,192,100,0.10)' : 'rgba(84,148,78,0.10)';
    dabSeamless(rnd() * S, rnd() * S, 10 + rnd() * 18, col);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
const _campusLawnMosaicTex = _createCampusLawnMosaicTex();

export const CAMPUS_LAWN_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.lawn,
  roughness: 0.92,
  metalness: 0.0,
});
if (_campusLawnMosaicTex) {
  CAMPUS_LAWN_MAT.userData._noVColBake = true;
  CAMPUS_LAWN_MAT.customProgramCacheKey = () => 'campus_lawn_mosaic_v2';
  CAMPUS_LAWN_MAT.onBeforeCompile = (shader) => {
    shader.uniforms.uLawnMosaicTex = { value: _campusLawnMosaicTex };
    shader.uniforms.uLawnUltraPbr = PIXEL_SHADING_UNIFORMS.uUltraPbr;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLawnWPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 _lawnWp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            _lawnWp = instanceMatrix * _lawnWp;
          #endif
          _lawnWp = modelMatrix * _lawnWp;
          vLawnWPos = _lawnWp.xyz;
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uLawnMosaicTex;
        uniform float uLawnUltraPbr;
        varying vec3 vLawnWPos;
        float _lawnH2(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float _lawnN2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(_lawnH2(i), _lawnH2(i + vec2(1.0, 0.0)), u.x),
            mix(_lawnH2(i + vec2(0.0, 1.0)), _lawnH2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 lp = vLawnWPos.xz;
          float lfw = max(length(fwidth(lp)), 0.004);
          vec3 mosaicRgb = texture2D(uLawnMosaicTex, lp * 0.1041667).rgb;
          float mosaicFade = 1.0 - smoothstep(0.55, 1.55, lfw);
          diffuseColor.rgb = mix(diffuseColor.rgb, mosaicRgb, mosaicFade * 0.78);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uLawnUltraPbr > 0.5) {
          // 真实短绒草地绝对哑光（roughness=0.98），彻底根除斜阳下的“发亮黄塑料地板”镜面反光！
          roughnessFactor = 0.98;
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uLawnUltraPbr > 0.5) {
          // 密集细草叶微法线扰动：夕阳斜射时呈现松软毛绒草毯质感而非光滑平面！
          vec2 _lp = vLawnWPos.xz;
          float _lfw = max(length(fwidth(_lp)), 0.004);
          float _lf = 1.0 - smoothstep(0.03, 0.22, _lfw);
          if (_lf > 0.02) {
            float _e = 0.03;
            float _g0 = _lawnN2(_lp * 14.0) * 0.6 + _lawnN2(_lp * 32.0 + vec2(4.1, -7.3)) * 0.4;
            float _gx = _lawnN2((_lp + vec2(_e, 0.0)) * 14.0) * 0.6 + _lawnN2((_lp + vec2(_e, 0.0)) * 32.0 + vec2(4.1, -7.3)) * 0.4;
            float _gz = _lawnN2((_lp + vec2(0.0, _e)) * 14.0) * 0.6 + _lawnN2((_lp + vec2(0.0, _e)) * 32.0 + vec2(4.1, -7.3)) * 0.4;
            vec2 _dg = vec2(_g0 - _gx, _g0 - _gz) * (3.2 * _lf);
            vec3 _wP = normalize(vec3(_dg.x, 1.0, _dg.y));
            vec3 _vP = normalize((viewMatrix * vec4(_wP, 0.0)).xyz);
            normal = normalize(mix(normal, _vP, 0.78 * _lf));
          }
        }`
      );
  };
}

// 极致档专用 512×512 无缝柏油碎石法线 + 凹凸粗糙度 DataTexture（RG=切线法线梯度, B=颗粒粗糙度, A=石子微亮暗；8×各向异性 Mipmap 零闪烁！）
function _createCampusAsphaltGritTex() {
  const S = 512;
  const hMap = new Float32Array(S * S);
  const h2 = (ix, iy, seed) => {
    let h = (Math.imul(ix & 511, 374761393) + Math.imul(iy & 511, 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const vNoise = (x, y, period, seed) => {
    const fx = (x / S) * period;
    const fy = (y / S) * period;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const ix0 = ((x0 % period) + period) % period;
    const ix1 = (ix0 + 1) % period;
    const iy0 = ((y0 % period) + period) % period;
    const iy1 = (iy0 + 1) % period;
    const n00 = h2(ix0, iy0, seed), n10 = h2(ix1, iy0, seed);
    const n01 = h2(ix0, iy1, seed), n11 = h2(ix1, iy1, seed);
    return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
  };
  for (let y = 0; y < S; y++) {
    const row = y * S;
    for (let x = 0; x < S; x++) {
      // 多尺度真实“胡椒盐”沥青碎石高度场：中尺度压实起伏(16) + 粗石子(64) + 细骨料颗粒(128) + 锐利石英砂粒(256)
      const macro = vNoise(x, y, 16, 17);
      const coarse = vNoise(x, y, 64, 43);
      const med = vNoise(x, y, 128, 89);
      const fine = h2(x, y, 137) * 0.50 + h2(x >> 1, y >> 1, 191) * 0.50;
      const pebble = Math.max(0, coarse - 0.28) * 1.45 + Math.max(0, med - 0.30) * 1.30;
      hMap[row + x] = macro * 0.16 + pebble * 0.52 + fine * 0.32;
    }
  }
  const data = new Uint8Array(S * S * 4);
  const mask = S - 1;
  for (let y = 0; y < S; y++) {
    const ym = ((y - 1) & mask) * S;
    const y0 = y * S;
    const yp = ((y + 1) & mask) * S;
    for (let x = 0; x < S; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const dx = (hMap[ym + xp] + 2 * hMap[y0 + xp] + hMap[yp + xp]) - (hMap[ym + xm] + 2 * hMap[y0 + xm] + hMap[yp + xm]);
      const dy = (hMap[yp + xm] + 2 * hMap[yp + x]  + hMap[yp + xp]) - (hMap[ym + xm] + 2 * hMap[ym + x]  + hMap[ym + xp]);
      const strength = 3.8;
      let nx = -dx * strength;
      let ny = -dy * strength;
      const invLen = 1.0 / Math.hypot(nx, ny, 1.0);
      nx *= invLen;
      ny *= invLen;
      const h = hMap[y0 + x];
      // A: 高对比度胡椒盐石英骨料颗粒（约 26% 浅灰白石粒峰顶 × 32% 深黑沥青胶缝，即使阴影中依然粒粒分明！）
      const spk = h2(x >> 1, y >> 1, 257);
      let gritAl = Math.min(1.0, Math.max(0.0, (h - 0.18) * 1.35));
      if (spk > 0.78 && h > 0.42) gritAl = Math.min(1.0, gritAl + 0.36);
      else if (h < 0.30) gritAl = Math.max(0.0, gritAl * 0.52);
      const o = (y0 + x) * 4;
      data[o + 0] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[o + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[o + 2] = Math.max(0, Math.min(255, Math.round((1.0 - Math.min(1.0, Math.max(0.0, h * 0.90))) * 255)));
      data[o + 3] = Math.max(0, Math.min(255, Math.round(gritAl * 255)));
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
const _campusAsphaltGritTex = _createCampusAsphaltGritTex();

export const CAMPUS_ASPHALT_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.asphalt,
  roughness: 0.89,
  metalness: 0.0,
});
// 禁止静态顶点色合批剥离自定义着色器（仍按同材质 uuid 合批，零 DrawCall 退化，且保留全校世界坐标沥青质感）
CAMPUS_ASPHALT_MAT.userData._noVColBake = true;
// 全校统一世界坐标程序化沥青质感着色器（克制柔和的哑光风化肌理 + 细腻低对比骨料微粒，与全校清新低模/像素画风自然融合；按世界 XZ 采样，跨路口零接缝、fwidth 自动抗锯齿零闪烁）
CAMPUS_ASPHALT_MAT.customProgramCacheKey = () => 'campus_asphalt_world_v6';
CAMPUS_ASPHALT_MAT.onBeforeCompile = (shader) => {
  shader.uniforms.uAsphUltraPbr = PIXEL_SHADING_UNIFORMS.uUltraPbr;
  shader.uniforms.uAsphGritTex = { value: _campusAsphaltGritTex };
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vAsphWPos;'
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 _asphWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          _asphWp = instanceMatrix * _asphWp;
        #endif
        _asphWp = modelMatrix * _asphWp;
        vAsphWPos = _asphWp.xyz;
      }`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uAsphUltraPbr;
      uniform sampler2D uAsphGritTex;
      varying vec3 vAsphWPos;
      float _asphHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float _asphNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(_asphHash(i), _asphHash(i + vec2(1.0, 0.0)), u.x),
          mix(_asphHash(i + vec2(0.0, 1.0)), _asphHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float _asphFbm(vec2 p) {
        float v = 0.0, a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int k = 0; k < 3; k++) {
          v += a * _asphNoise(p);
          p = rot * p * 2.03 + vec2(11.3, 7.1);
          a *= 0.48;
        }
        return v;
      }`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 ap = vAsphWPos.xz;
        float fw = max(length(fwidth(ap)), 0.004);
        // 1) 柔和低频风化明暗过渡（~5m-12m，低调打破大面积纯色单调感，不抢画面主体）
        float patLarge = _asphFbm(ap * 0.09);
        float patMed   = _asphFbm(ap * 0.26 + vec2(13.7, -9.4));
        // 2) 中尺度哑光沥青软肌理（~0.25m-0.70m，与周围低模建筑/方砖画风协调，远景平滑淡出）
        float medFade   = 1.0 - smoothstep(0.14, 0.48, fw);
        float aggCoarse = _asphNoise(ap * 1.55 + vec2(4.2, -6.1));
        float aggMed    = _asphNoise(ap * 4.10 + vec2(17.1, 8.7));
        // 3) 近景克制细颗粒（以柔和连续噪点为主，仅点缀极轻微石英/沥青微粒，干净不显脏噪）
        float fineFade  = 1.0 - smoothstep(0.035, 0.14, fw);
        float gSmooth   = _asphNoise(ap * 10.5 + vec2(-5.4, 12.3));
        float gCell1    = _asphHash(floor(ap * 14.0));
        float gCell2    = _asphHash(floor(ap * 24.0 + vec2(7.3, 19.1)));
        float speckHi   = smoothstep(0.84, 0.99, gCell1) * 0.085;
        float speckLo   = smoothstep(0.84, 0.99, 1.0 - gCell2) * 0.065;
        float fineGrain = ((gSmooth - 0.5) * 0.085 + (gCell1 - 0.5) * 0.045 + speckHi - speckLo) * fineFade;
        // 克制低调的线性亮度调制（整体温润哑光，与清透校园画风融为一体）
        float shade = 1.0
          + (patLarge  - 0.5) * 0.13
          + (patMed    - 0.5) * 0.10
          + (aggCoarse - 0.5) * 0.08 * medFade
          + (aggMed    - 0.5) * 0.095 * medFade
          + fineGrain;
        // 极致档沥青 100% 保留原色（不往颜色上涂噪点！），全部靠微表面法线 + 粗糙度变化呈现真石英磨砂沥青 BRDF！
        vec3 mineralTint = mix(vec3(0.985, 0.994, 1.014), vec3(1.015, 1.005, 0.986), patMed);
        diffuseColor.rgb *= clamp(shade, 0.76, 1.26) * mineralTint;
      }`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      {
        vec2 asphRp = vAsphWPos.xz;
        float asphRPat = _asphFbm(asphRp * 0.17 + vec2(5.2, -3.8));
        if (uAsphUltraPbr > 0.5) {
          // 极致动画电影沥青：宏观轮胎碾压光泽带 + 高频碎石微凹凸粗糙度（0.38..0.90）
          float asphFw = max(length(fwidth(asphRp)), 0.004);
          float nearR = 1.0 - smoothstep(0.04, 0.34, asphFw);
          float gR1 = texture2D(uAsphGritTex, asphRp * 0.65).b;
          float gR2 = texture2D(uAsphGritTex, asphRp * 1.95 + vec2(0.37, 0.61)).b;
          float gritR = gR1 * 0.54 + gR2 * 0.46;
          float rMicro = mix(0.38, 0.80, clamp(asphRPat * 0.50 + gritR * 0.50, 0.0, 1.0));
          roughnessFactor = mix(0.62, rMicro, nearR);
        } else {
          roughnessFactor = clamp(roughnessFactor + (asphRPat - 0.5) * 0.12, 0.81, 0.95);
        }
      }`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      if (uAsphUltraPbr > 0.5) {
        vec2 asphNp = vAsphWPos.xz;
        float asphNfw = max(length(fwidth(asphNp)), 0.004);
        float gritFade = 1.0 - smoothstep(0.04, 0.30, asphNfw);
        if (gritFade > 0.01) {
          vec2 nA = texture2D(uAsphGritTex, asphNp * 0.65).rg * 2.0 - 1.0;
          vec2 nB = texture2D(uAsphGritTex, asphNp * 1.95 + vec2(0.37, 0.61)).rg * 2.0 - 1.0;
          vec2 dXZ = (nA * 0.50 + nB * 0.50) * (0.46 * gritFade);
          vec3 wPert = normalize(vec3(dXZ.x, 1.0, dXZ.y));
          vec3 vPert = normalize((viewMatrix * vec4(wPert, 0.0)).xyz);
          normal = normalize(mix(normal, vPert, 0.84 * gritFade));
        }
      }`
    );
};

// 极致档专用道路标线磨损剥落 + 沥青碎石凹凸透传（普通/优质 uMarkUltraPbr=0 100% 保持原貌！）
function applyUltraRoadMarkingWear(mat, cacheKey) {
  mat.userData._noVColBake = true;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMarkUltraPbr = PIXEL_SHADING_UNIFORMS.uUltraPbr;
    shader.uniforms.uMarkGritTex = { value: _campusAsphaltGritTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMarkWPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 _mWp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            _mWp = instanceMatrix * _mWp;
          #endif
          _mWp = modelMatrix * _mWp;
          vMarkWPos = _mWp.xyz;
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uMarkUltraPbr;
        uniform sampler2D uMarkGritTex;
        varying vec3 vMarkWPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uMarkUltraPbr > 0.5) {
          // 极致纯叠加标线质感：100% 保持洁净原色，仅随底下沥青微颗粒呈现极轻起伏明暗
          vec2 mp = vMarkWPos.xz;
          float mfw = max(length(fwidth(mp)), 0.004);
          float mFade = 1.0 - smoothstep(0.05, 0.36, mfw);
          float grit = texture2D(uMarkGritTex, mp * 0.65).a * 0.55 + texture2D(uMarkGritTex, mp * 1.95 + vec2(0.37, 0.61)).a * 0.45;
          diffuseColor.rgb *= (1.0 + (grit - 0.5) * 0.08 * mFade);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uMarkUltraPbr > 0.5) {
          float gR = texture2D(uMarkGritTex, vMarkWPos.xz * 0.65).b;
          roughnessFactor = mix(0.46, 0.82, gR);
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uMarkUltraPbr > 0.5) {
          vec2 mNp = vMarkWPos.xz;
          float mNfw = max(length(fwidth(mNp)), 0.004);
          float mf = 1.0 - smoothstep(0.04, 0.28, mNfw);
          if (mf > 0.01) {
            vec2 nA = texture2D(uMarkGritTex, mNp * 0.65).rg * 2.0 - 1.0;
            vec2 nB = texture2D(uMarkGritTex, mNp * 1.95 + vec2(0.37, 0.61)).rg * 2.0 - 1.0;
            vec2 dXZ = (nA * 0.5 + nB * 0.5) * (0.22 * mf);
            vec3 vPert = normalize((viewMatrix * vec4(normalize(vec3(dXZ.x, 1.0, dXZ.y)), 0.0)).xyz);
            normal = normalize(mix(normal, vPert, 0.62 * mf));
          }
        }`
      );
  };
}

export const CAMPUS_ROAD_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf0f3f7,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
applyUltraRoadMarkingWear(CAMPUS_ROAD_WHITE_MAT, 'campus_road_white_ultra_v1');

export const CAMPUS_ROAD_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xf2bf2e,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
applyUltraRoadMarkingWear(CAMPUS_ROAD_YELLOW_MAT, 'campus_road_yellow_ultra_v1');

export const CAMPUS_SIDEWALK_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.sidewalk,
  roughness: 0.88,
  metalness: 0.0,
});

// 实拍风化深暖灰 30cm×30cm 正方形水泥步道方砖共享材质
function _createCampusDarkBrickWalkTex() {
  if (typeof document === 'undefined') return null;
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  // 深灰砖缝底色
  ctx.fillStyle = '#474b50';
  ctx.fillRect(0, 0, S, S);
  let seed = 202631;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const N = 6; // 1.80m / 6 = 0.30m × 0.30m 标准正方形步道方砖（正交齐缝，无错缝条砖）
  const gap = 3.5;
  for (let r = 0; r < N; r++) {
    const y0 = Math.round((r * S) / N);
    const y1 = Math.round(((r + 1) * S) / N);
    for (let c = 0; c < N; c++) {
      const x0 = Math.round((c * S) / N);
      const x1 = Math.round(((c + 1) * S) / N);
      const bx = x0 + gap * 0.5;
      const by = y0 + gap * 0.5;
      const bw = (x1 - x0) - gap;
      const bh = (y1 - y0) - gap;
      const v = Math.floor((rnd() - 0.5) * 18);
      const warm = Math.floor((rnd() - 0.38) * 10);
      const R = 122 + v + warm;
      const G = 121 + v + Math.floor(warm * 0.35);
      const B = 122 + v - Math.floor(warm * 0.55);
      // 砖体主面
      ctx.fillStyle = `rgb(${R},${G},${B})`;
      ctx.fillRect(bx, by, bw, bh);
      // 细微风化水泥颗粒斑块
      for (let k = 0; k < 5; k++) {
        const px = bx + 4 + rnd() * (bw - 14);
        const py = by + 4 + rnd() * (bh - 14);
        const pw = 6 + rnd() * 14;
        const ph = 6 + rnd() * 14;
        const dv = rnd() > 0.5 ? 6 : -7;
        ctx.fillStyle = `rgba(${Math.max(0, R + dv)},${Math.max(0, G + dv)},${Math.max(0, B + dv)},0.32)`;
        ctx.fillRect(px, py, pw, ph);
      }
      // 柔和四角倒角微立体边（左上受光略亮、右下微暗，清晰呈现每块 30cm 方砖轮廓）
      ctx.fillStyle = 'rgba(235,235,230,0.14)';
      ctx.fillRect(bx, by, bw, 2.2);
      ctx.fillRect(bx, by, 2.2, bh);
      ctx.fillStyle = 'rgba(38,40,44,0.22)';
      ctx.fillRect(bx, by + bh - 2.4, bw, 2.4);
      ctx.fillRect(bx + bw - 2.4, by, 2.4, bh);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
const _campusDarkBrickTex = _createCampusDarkBrickWalkTex();
export const CAMPUS_DARK_BRICK_WALK_MAT = _campusDarkBrickTex
  ? new THREE.MeshStandardMaterial({ map: _campusDarkBrickTex, roughness: 0.88, metalness: 0.0 })
  : CAMPUS_SIDEWALK_MAT;

export const CAMPUS_PLAZA_STONE_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.plazaStone,
  roughness: 0.86,
  metalness: 0.0,
});

export const CAMPUS_RED_BRICK_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.redBrick,
  roughness: 0.88,
  metalness: 0.0,
});

export const CAMPUS_CURB_GRAY_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.curbGray,
  roughness: 0.84,
  metalness: 0.0,
});

export const CAMPUS_CURB_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.curbYellow,
  roughness: 0.74,
  metalness: 0.0,
});

// ==================================================
// 3. 全校唯一共享单例材质（绿化与自然）
// ==================================================
// 全校灌木/绿篱统一水彩像素叶簇与暖受光/冷青蓝阴影染色贴图（纯 CPU DataTexture + 世界三平面，彻底告别塑料纯色绿方块！）
function _createCampusHedgeMosaicTex() {
  if (typeof document === 'undefined') return null;
  const GRID = 32;
  const CELL = 8;
  const S = GRID * CELL;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  // 基底中性翠绿
  ctx.fillStyle = '#53944c';
  ctx.fillRect(0, 0, S, S);
  let seed = 20261207;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const setCell = (gx, gy, col) => {
    const x = ((gx % GRID) + GRID) % GRID;
    const y = ((gy % GRID) + GRID) % GRID;
    ctx.fillStyle = col;
    ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  };
  const clusters = [
    [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]],
  ];
  // 深青蓝阴影叶簇色块（呼应水彩乔木冷青阴影，高辨识度像素色块装饰）
  const coolShadeCols = ['#256862', '#2d7666', '#33815e', '#215f5c'];
  for (let i = 0; i < 64; i++) {
    const gx = Math.floor(rnd() * GRID), gy = Math.floor(rnd() * GRID);
    const sh = clusters[Math.floor(rnd() * clusters.length)];
    const col = coolShadeCols[Math.floor(rnd() * coolShadeCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  // 向阳暖青柠新梢色块点缀（清晰像素画色块节奏）
  const warmSunCols = ['#84c652', '#97d45a', '#74b84c', '#a9dc62'];
  for (let i = 0; i < 68; i++) {
    const gx = Math.floor(rnd() * GRID), gy = Math.floor(rnd() * GRID);
    const sh = clusters[Math.floor(rnd() * clusters.length)];
    const col = warmSunCols[Math.floor(rnd() * warmSunCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  // 稀疏微亮花苞/嫩芽像素点缀（1×1 像素色块点睛，与像素草坪/水彩树 100% 同语系）
  const accentCols = ['#d9ea74', '#f0dc86', '#c2e46c', '#e6b8c4'];
  for (let i = 0; i < 28; i++) {
    setCell(Math.floor(rnd() * GRID), Math.floor(rnd() * GRID), accentCols[i % accentCols.length]);
  }
  const imgData = ctx.getImageData(0, 0, S, S);
  const pixels = new Uint8Array(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength).slice();
  cv.width = 0; cv.height = 0;
  const tex = new THREE.DataTexture(pixels, S, S, THREE.RGBAFormat);
  tex.flipY = true;
  if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
const _campusHedgeMosaicTex = _createCampusHedgeMosaicTex();

let _ultraCartoonLeafTileTex = null;
/**
 * 极致档专属《星布谷地 / 动物森友会》「无网格 · 全向有机叠压卡通圆叶」无缝 512×512 贴图（绿篱 & 树冠实心内芯共享）：
 * - 彻底摒弃规则行列（0 菠萝纹 / 0 玉米粒网格感！），用 3 层共 165 片全角度随机旋转、胖萌圆润的卡通小叶密密麻麻无缝叠压铺满；
 * - R/G = 每片圆润小叶独立枕形凸起法线；B = 层次明暗与上叶压下叶的柔和深翠阴影缘；A = 顶层向阳圆叶柔光高光。
 */
export function getUltraCartoonLeafTileTexture() {
  if (_ultraCartoonLeafTileTex) return _ultraCartoonLeafTileTex;
  if (typeof Uint8Array === 'undefined') return null;
  const W = 512, H = 512;
  const data = new Uint8Array(W * H * 4);
  let s = 0x51a7b3c1;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 3 层全角度随机有机叠压（底层暗翠垫底 → 中层茂密覆盖 → 顶层饱满亮叶，彻底消灭横竖网格感！）
  const leaves = [];
  const layerCounts = [60, 58, 52];
  for (let layer = 0; layer < 3; layer++) {
    const n = layerCounts[layer];
    const baseTone = layer === 0 ? 0.56 : (layer === 1 ? 0.80 : 1.00);
    const baseR = layer === 0 ? 0.088 : (layer === 1 ? 0.078 : 0.068);
    // 黄金角准随机撒点（无缝分布均匀、零扎堆也零整齐排列！）
    for (let k = 0; k < n; k++) {
      const u = ((k * 0.6180339887 + layer * 0.317 + (rnd() - 0.5) * 0.09) % 1 + 1) % 1;
      const v = (((k + 0.5) / n + layer * 0.213 + (rnd() - 0.5) * 0.09) % 1 + 1) % 1;
      leaves.push({
        layer,
        cx: u,
        cy: v,
        rx: baseR * (0.76 + rnd() * 0.38),
        ry: baseR * (1.02 + rnd() * 0.38),
        tilt: rnd() * Math.PI * 2, // 全 360° 自然舒展方向，绝不排成鱼鳞菠萝行！
        tone: baseTone * (0.88 + rnd() * 0.24),
      });
    }
  }

  const hBuf = new Float32Array(W * H);
  const nxBuf = new Float32Array(W * H);
  const nyBuf = new Float32Array(W * H);
  const tipBuf = new Float32Array(W * H);
  hBuf.fill(0.18);

  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    const ct = Math.cos(lf.tilt), st = Math.sin(lf.tilt);
    const maxR = Math.max(lf.rx, lf.ry) * 1.42;
    const padX = Math.ceil(maxR * W);
    const padY = Math.ceil(maxR * H);
    const cpx = Math.round(lf.cx * W);
    const cpy = Math.round(lf.cy * H);

    for (let dy = -padY; dy <= padY; dy++) {
      const py = ((cpy + dy) % H + H) % H;
      const dv = dy / H;
      for (let dx = -padX; dx <= padX; dx++) {
        const px = ((cpx + dx) % W + W) % W;
        const du = dx / W;
        const idx = py * W + px;

        const lu = (du * ct + dv * st) / lf.rx;
        const lv = (-du * st + dv * ct) / lf.ry;
        // 胖萌卡通水滴心形小叶（底圆润、叶尖柔和收圆）
        const taper = 1.0 - 0.22 * lv;
        const xu = lu / Math.max(0.60, taper);
        const d2 = xu * xu + lv * lv;

        // 上层圆叶压在下层叶片上的柔和深翠接触影
        if (d2 >= 0.90 && d2 < 1.38) {
          const shd = 1.0 - Math.max(0, Math.min(1, (Math.sqrt(d2) - 0.94) / 0.26));
          hBuf[idx] *= (1.0 - shd * 0.44);
        }

        if (d2 < 1.0) {
          const d = Math.sqrt(d2);
          const dome = Math.sqrt(Math.max(0.0, 1.0 - d2));
          const edgeSoft = 0.80 + 0.20 * Math.min(1.0, (1.0 - d) / 0.20);
          const vein = Math.exp(-xu * xu * 22.0) * 0.055 * (1.0 - d * 0.5);
          const hVal = Math.max(0.16, Math.min(1.0, (0.48 + dome * 0.46 - vein) * edgeSoft * lf.tone));
          const blend = Math.min(1.0, (1.0 - d) / 0.10);
          hBuf[idx] = hBuf[idx] * (1.0 - blend) + hVal * blend;
          // 旋转回贴图切线空间的枕形法线
          const lnx = xu * 0.72;
          const lny = lv * 0.72 - 0.14;
          const tnx = lnx * ct - lny * st;
          const tny = lnx * st + lny * ct;
          nxBuf[idx] = nxBuf[idx] * (1.0 - blend) + tnx * blend;
          nyBuf[idx] = nyBuf[idx] * (1.0 - blend) + tny * blend;
          const tip = Math.max(0.0, Math.min(1.0, (0.45 - lv) * 0.55 + dome * 0.55)) * lf.tone * (lf.layer === 2 ? 1.0 : 0.45);
          tipBuf[idx] = tipBuf[idx] * (1.0 - blend) + tip * blend;
        }
      }
    }
  }

  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    data[o]     = Math.max(0, Math.min(255, Math.round((nxBuf[i] * 0.5 + 0.5) * 255)));
    data[o + 1] = Math.max(0, Math.min(255, Math.round((nyBuf[i] * 0.5 + 0.5) * 255)));
    data[o + 2] = Math.max(0, Math.min(255, Math.round(hBuf[i] * 255)));
    data[o + 3] = Math.max(0, Math.min(255, Math.round(tipBuf[i] * 255)));
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  _ultraCartoonLeafTileTex = tex;
  return tex;
}

let _ultraCartoonLeafCardTex = null;
/**
 * 极致档《星布谷地 / 动物森友会》专属 3D 立体卡通大叶双款式镂空图集（512×256 RGBA，1:1 复刻参考图左右两棵树！）：
 * - 左半图 (u ∈ [0.0, 0.5], Style 0)：左蓝箭头同款「胖萌 7 瓣星形掌状卡通大叶」（轮廓圆钝清晰、裂瓣深明、纯润手绘渐变、零写实脏噪！）
 * - 右半图 (u ∈ [0.5, 1.0], Style 1)：右蓝箭头同款「三片饱满垂挂水滴卡通大叶簇」（自然朝下垂挂、上叶压下叶带柔和深翠叠影！）
 * - R = 叶心到叶尖的干净卡通明暗渐变；G = 叶片内层叠压阴影系数；B = 细微中央叶脉提亮；A = 锐利抗锯齿剪影 Alpha（alphaTest + 4096 树叶阴影！）
 */
export function getUltraCartoonLeafCardTexture() {
  if (_ultraCartoonLeafCardTex) return _ultraCartoonLeafCardTex;
  if (typeof Uint8Array === 'undefined') return null;
  const W = 512, H = 256;
  const data = new Uint8Array(W * H * 4);

  // 款式 0（左半 256×256）：1:1 复刻参考图左蓝箭头「清脆可爱的 7 瓣星形掌状卡通叶」（叶瓣微收尖、裂口深明，绝非胖圆云团！）
  const starLobes = [
    { ang:  Math.PI * 0.50, len: 0.86, w: 0.165, tone: 1.04 }, // 顶中主瓣
    { ang:  Math.PI * 0.24, len: 0.80, w: 0.155, tone: 1.00 }, // 右上瓣
    { ang:  Math.PI * 0.76, len: 0.80, w: 0.155, tone: 1.02 }, // 左上瓣
    { ang: -Math.PI * 0.04, len: 0.70, w: 0.148, tone: 0.94 }, // 右侧瓣
    { ang:  Math.PI * 1.04, len: 0.70, w: 0.148, tone: 0.96 }, // 左侧瓣
    { ang: -Math.PI * 0.34, len: 0.54, w: 0.135, tone: 0.86 }, // 右下小瓣
    { ang: -Math.PI * 0.66, len: 0.54, w: 0.135, tone: 0.86 }, // 左下小瓣
  ];

  // 款式 1（右半 256×256）：1:1 复刻参考图右蓝箭头「5 片修长整齐的垂挂水滴卡通叶簇」（自然朝下垂落，叠压清晰，绝非大白菜团！）
  // 动森式单片垂叶：一张卡只画一片饱满的长圆叶（叶根在上、略尖的叶尖在下），由几何一圈圈排布
  const droopLeaves = [
    { cx: 0.00, cy: 0.02, rx: 0.74, ry: 0.96, ang: 0.00, tone: 1.00 },
  ];

  for (let py = 0; py < H; py++) {
    const ny = (py / (H - 1)) * 2 - 1; // -1 (底) .. +1 (顶)
    for (let px = 0; px < W; px++) {
      const o = (py * W + px) * 4;
      if (px < 256) {
        // ===== 左半：7 瓣清脆可爱星形掌状卡通叶 =====
        const nx = (px / 255) * 2 - 1;
        const cx = nx;
        const cy = ny + 0.08;
        let minSdf = Math.hypot(cx, cy) - 0.30; // 饱满掌心：圆润可爱的动森掌状叶（非尖刺麻叶）
        let bestTone = 1.0;
        let bestAlong = 0.0;

        for (let i = 0; i < starLobes.length; i++) {
          const lb = starLobes[i];
          const dx = Math.cos(lb.ang), dy = Math.sin(lb.ang);
          const along = cx * dx + cy * dy;
          const perp = -cx * dy + cy * dx;
          // 根部略细、中段饱满、叶尖柔和微尖（像星布谷地左蓝箭头的小星形掌状叶！）
          const t = Math.max(0.0, Math.min(1.0, along / lb.len));
          const rad = lb.w * 1.30 * (0.78 + 0.40 * Math.sin(t * Math.PI * 0.92)) * (1.0 - 0.16 * t * t);
          const clAlong = Math.max(0.0, Math.min(lb.len - rad * 0.4, along));
          const d = Math.hypot(along - clAlong, perp) - rad;
          const k = 0.035;
          const h = Math.max(k - Math.abs(minSdf - d), 0.0) / k;
          if (d < minSdf) {
            bestTone = lb.tone;
            bestAlong = t;
          }
          minSdf = Math.min(minSdf, d) - h * h * k * 0.25;
        }
        const alpha = Math.max(0.0, Math.min(1.0, (0.012 - minSdf) / 0.036));
        const rCenter = Math.hypot(cx, cy);
        const grad = Math.max(0.45, Math.min(1.0, (0.66 + 0.30 * Math.min(1.0, rCenter / 0.78) + 0.08 * bestAlong) * bestTone));
        const edgeRim = 0.88 + 0.12 * Math.max(0.0, Math.min(1.0, (-minSdf) / 0.11));
        const val = Math.max(0.25, Math.min(1.0, grad * edgeRim));
        data[o]     = Math.round(val * 255);
        data[o + 1] = Math.round(Math.min(1.0, 0.80 + 0.20 * bestAlong) * 255);
        data[o + 2] = Math.round(Math.max(0.0, Math.min(1.0, (0.55 - rCenter) * 0.9)) * 255);
        data[o + 3] = Math.round(alpha * 255);
      } else {
        // ===== 右半：动森式枫形垂叶（主裂片朝下、两侧裂片斜向下、两枚小上裂片、叶缘细锯齿、叶柄缺口朝上）=====
        const nx = ((px - 256) / 255) * 2 - 1;
        const lx = nx / 0.97, ly = (ny + 0.06) / 0.97;
        const d = Math.hypot(lx, ly);
        const th = Math.atan2(ly, lx);
        const lobe = (c, len, k) => len * Math.pow(Math.max(0, Math.cos(th - c)), k);
        let r = 0.36
          + lobe(-Math.PI / 2, 0.58, 9)
          + lobe(-0.36, 0.44, 10)
          + lobe(Math.PI + 0.36, 0.44, 10)
          + lobe(0.62, 0.20, 12)
          + lobe(Math.PI - 0.62, 0.20, 12);
        r -= 0.22 * Math.pow(Math.max(0, Math.cos(th - Math.PI / 2)), 36);
        r += 0.016 * Math.sin(th * 44.0);
        const alpha = Math.max(0, Math.min(1, (r - d) / 0.03 + 0.5));
        const e = Math.max(0, Math.min(1, d / Math.max(0.05, r)));
        // 叶脉：从叶心射向三个主裂片
        let vein = 0;
        for (const a of [-Math.PI / 2, -0.36, Math.PI + 0.36]) {
          const proj = lx * Math.cos(a) + ly * Math.sin(a);
          if (proj <= 0) continue;
          const perp = Math.abs(-lx * Math.sin(a) + ly * Math.cos(a));
          vein = Math.max(vein, Math.exp(-((perp / 0.022) ** 2)) * Math.min(1, proj / 0.12) * (1 - e * 0.75));
        }
        // 轻微斑驳
        const hx = Math.sin(lx * 37.1 + ly * 11.3) * Math.cos(ly * 29.7 - lx * 7.9);
        const stemDark = Math.exp(-((lx * lx) + (ly - 0.45) * (ly - 0.45)) / 0.06);
        const val = 0.58 + 0.32 * (e < 0.35 ? 0 : (e - 0.35) / 0.65) ** 1.4 - 0.16 * vein + hx * 0.04 - 0.12 * stemDark;
        data[o]     = Math.round(Math.max(0, Math.min(1, val)) * 255);
        data[o + 1] = Math.round(e * 255);
        data[o + 2] = 128;
        data[o + 3] = Math.round(alpha * 255);
      }
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  _ultraCartoonLeafCardTex = tex;
  return tex;
}

// 极致档树木/绿篱：默认直接启用 1:1 动森（ACNH）树与树篱围栏；普通/优质档 100% 保持原貌。
export const ULTRA_TREE_LOOK = { value: 3.0 };
if (typeof window !== 'undefined') {
  window.__ultraTreeLook = ULTRA_TREE_LOOK;
  window.__setUltraTreeLook = (n) => { ULTRA_TREE_LOOK.value = Number(n) || 0; return ULTRA_TREE_LOOK.value; };
}

function _acnhHash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function _acnhVNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = _acnhHash2(ix, iy), b = _acnhHash2(ix + 1, iy);
  const c = _acnhHash2(ix, iy + 1), d = _acnhHash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function _acnhFbm(x, y) {
  return _acnhVNoise(x, y) * 0.50
    + _acnhVNoise(x * 2.09 + 13.1, y * 2.03 - 7.4) * 0.30
    + _acnhVNoise(x * 4.21 - 5.2, y * 4.13 + 19.7) * 0.14
    + _acnhVNoise(x * 8.3 + 1.9, y * 8.1 - 6.3) * 0.06;
}
function _acnhSmin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function _acnhLobeSDF(lx, ly, len, maxW) {
  const t = Math.max(0, Math.min(1, lx / len));
  const w = maxW * Math.sin(Math.pow(t, 0.78) * Math.PI * 0.86 + 0.32) * (1 - 0.14 * t);
  const qx = lx - Math.max(0, Math.min(len, lx));
  const ay = Math.abs(ly);
  const qy = ay - Math.min(ay, Math.max(0, w));
  return Math.hypot(qx, qy) - (0.065 * (1 - 0.42 * t) + 0.025);
}
// 1:1 复刻《集合啦！动物森友会》胖润三裂阔叶轮廓（ny=+1 叶根在上，ny=-1 叶尖在下）
function _acnhLeafSDF(nx, ny) {
  const ax = Math.abs(nx);
  const ang = Math.atan2(ny - 0.16, nx);
  const w1 = 0.013 * Math.sin(ang * 13.0 + 0.7) + 0.006 * Math.sin(ang * 23.0 - 1.3);
  const dPalm = (Math.hypot(nx / 0.64, (ny - 0.24) / 0.42) - 1.0) * 0.42;
  const dMid = _acnhLobeSDF(-(ny - 0.16), ax, 0.86, 0.33);
  const aSide = 0.64;
  const ca = Math.cos(aSide), sa = Math.sin(aSide);
  const slx = (ax - 0.06) * ca - (ny - 0.18) * sa;
  const sly = (ax - 0.06) * sa + (ny - 0.18) * ca;
  const dSide = _acnhLobeSDF(slx, sly, 0.78, 0.28);
  let d = _acnhSmin(dMid, dSide, 0.036);
  d = _acnhSmin(d, dPalm, 0.08);
  return d + w1;
}

let _acnhLeafRaw = null;
function _getAcnhLeafRaw() {
  if (_acnhLeafRaw) return _acnhLeafRaw;
  const S = 256;
  const raw = new Uint8Array(S * S * 4);
  const veins = [
    [0, -1, 0.94, 0.052, 1.0],
    [Math.cos(-0.64), Math.sin(-0.64), 0.82, 0.044, 0.85],
    [-Math.cos(-0.64), Math.sin(-0.64), 0.82, 0.044, 0.85],
    [Math.cos(0.18), Math.sin(0.18), 0.52, 0.034, 0.55],
    [-Math.cos(0.18), Math.sin(0.18), 0.52, 0.034, 0.55],
  ];
  for (let py = 0; py < S; py++) {
    const ny = (py / (S - 1)) * 2 - 1;
    for (let px = 0; px < S; px++) {
      const nx = (px / (S - 1)) * 2 - 1;
      const d = _acnhLeafSDF(nx, ny);
      const alpha = Math.max(0, Math.min(1, (-d) / 0.028 + 0.5));
      const inset = Math.max(0, Math.min(1, (-d) / 0.34));
      const vx = nx, vy = ny - 0.28;
      let vein = 0;
      for (let i = 0; i < veins.length; i++) {
        const [dx, dy, maxL, w0, str] = veins[i];
        const proj = vx * dx + vy * dy;
        if (proj < 0 || proj > maxL) continue;
        const t = proj / maxL;
        const perp = Math.abs(-vx * dy + vy * dx);
        const w = w0 * (1 - 0.56 * t) + 0.011;
        vein = Math.max(vein, str * Math.exp(-(perp * perp) / (w * w)) * (1 - 0.72 * t) * Math.min(1, proj / 0.07));
      }
      const mottle = _acnhFbm(nx * 5.2 + 11.7, ny * 5.2 - 3.4);
      const fine = _acnhVNoise(nx * 21.0 - 4.2, ny * 21.0 + 8.9);
      const tipWarm = Math.max(0, Math.min(1, (0.42 - ny) * 0.92));
      const rimGlow = Math.pow(1 - inset, 1.30);
      const stemPool = Math.exp(-((nx * nx) / 0.14 + ((ny - 0.30) * (ny - 0.30)) / 0.12));
      const ax = Math.abs(nx);
      const cheek = Math.exp(-((ax - 0.30) * (ax - 0.30)) / 0.08) * Math.exp(-((ny + 0.02) * (ny + 0.02)) / 0.22);
      let val = 0.48 + 0.34 * rimGlow + 0.18 * tipWarm + 0.12 * cheek - 0.24 * stemPool - 0.32 * vein
        + (mottle - 0.5) * 0.28 + (fine - 0.5) * 0.08;
      val = Math.max(0.14, Math.min(1.0, val));
      let edgeG = Math.pow(1 - inset, 1.52) * (0.48 + 0.52 * tipWarm) + (mottle - 0.45) * 0.14;
      edgeG = Math.max(0, Math.min(1, edgeG));
      // 烘焙在素材本身的重叠遮挡阴影染色（由上一行错位叠压的左右两片三裂叶投下！）
      const dUL = _acnhLeafSDF((nx + 0.72) * 0.94, (ny - 0.92) * 0.94);
      const dUR = _acnhLeafSDF((nx - 0.72) * 0.94, (ny - 0.92) * 0.94);
      const dTop = Math.min(dUL, dUR);
      const shT = Math.max(0, Math.min(1, (dTop + 0.04) / 0.34));
      const shSmooth = shT * shT * (3 - 2 * shT);
      const topAO = Math.max(0, Math.min(1, (0.58 - ny) / 0.56));
      const topSmooth = topAO * topAO * (3 - 2 * topAO);
      const overlapAO = Math.min(0.10 + 0.90 * shSmooth, 0.18 + 0.82 * topSmooth);
      const o = (py * S + px) * 4;
      raw[o] = Math.round(val * 255);
      raw[o + 1] = Math.round(edgeG * 255);
      raw[o + 2] = Math.round(overlapAO * 255);
      raw[o + 3] = Math.round(alpha * 255);
    }
  }
  _acnhLeafRaw = { S, raw };
  return _acnhLeafRaw;
}

let _acnhLeafTex = null;
/**
 * 1:1 动森单片三裂阔叶素材（256×256 RGBA，仅 ultra 档懒加载）：
 * - R = 手绘毛毡斑驳底明度 + 柔和暗绿主叶脉 + 叶尖/边缘亮化
 * - G = 外缘/三裂片尖端透亮暖黄绿染色遮罩
 * - B = 素材自带烘焙「上一排错位重叠叶片投下的柔和深绿遮挡阴影」
 * - A = 清晰抗锯齿三裂叶剪影（v=0 叶尖在下，v=1 叶根在上）
 */
export function getAcnhLeafTexture() {
  if (_acnhLeafTex) return _acnhLeafTex;
  if (typeof Uint8Array === 'undefined') return null;
  const { S, raw } = _getAcnhLeafRaw();
  const tex = new THREE.DataTexture(raw, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _acnhLeafTex = tex;
  return tex;
}

let _acnhSingleLeafAtlasTex = null;
let _acnhSingleLeafNormTex = null;
// 精确圆角多边形采样（仅对折点做微圆角，零 Catmull-Rom 过冲腊肠趾！严格复刻 acnh_leaf_macro 饱满三尖常春藤叶）
function _acnhBuildSplinePoly(ctrlPts, segPerCorner = 4, bevel = 0.16) {
  const n = ctrlPts.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrlPts[(i - 1 + n) % n];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[(i + 1) % n];
    const d0x = p0[0] - p1[0], d0y = p0[1] - p1[1];
    const d2x = p2[0] - p1[0], d2y = p2[1] - p1[1];
    const l0 = Math.hypot(d0x, d0y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
    // V 缺口与三尖处保持 crisp 利落（0.08–0.14），顶圆肩用柔圆（0.34），1:1 复刻！
    const cross = d0x * d2y - d0y * d2x;
    const isConcave = cross < -0.02;
    const isTip = p1[1] < -0.72 || Math.abs(p1[0]) > 0.85;
    const b = isConcave ? 0.08 : (isTip ? 0.14 : (p1[1] > 0.35 ? 0.34 : bevel));
    const a = [p1[0] + d0x * b, p1[1] + d0y * b];
    const c = [p1[0] + d2x * b, p1[1] + d2y * b];
    const steps = l0 + l2 > 0.01 ? segPerCorner : 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * p1[0] + t * t * c[0], u * u * a[1] + 2 * u * t * p1[1] + t * t * c[1]]);
    }
  }
  return pts;
}

function _acnhPolySDF(px, py, poly) {
  const n = poly.length;
  let minD2 = 1e9;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[j][0], ay = poly[j][1];
    const bx = poly[i][0], by = poly[i][1];
    const ex = bx - ax, ey = by - ay;
    const len2 = ex * ex + ey * ey || 1e-12;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / len2));
    const dx = px - (ax + ex * t);
    const dy = py - (ay + ey * t);
    const d2 = dx * dx + dy * dy;
    if (d2 < minD2) minD2 = d2;
    if (((by > py) !== (ay > py)) && (px < (ax - bx) * (py - by) / ((ay - by) || 1e-12) + bx)) {
      inside = !inside;
    }
  }
  return (inside ? -1 : 1) * Math.sqrt(minD2);
}

// 1:1 对照：饱满宽五边形/三尖常春藤叶（仅 ~18–22% 浅锐 V 缺口，宽颊饱满顺滑，0% 鸭掌长趾！）
function _acnhMakeMapleHalf(topY, shX, shY, wingX, wingY, notchX, notchY, midCheekX, midCheekY, tipY) {
  return [
    [0.00, topY],            // 宽阔柔圆顶边
    [shX * 0.58, topY - 0.03], // 饱满上肩
    [shX, shY],              // 丰盈外颊弧线（向外凸！）
    [wingX, wingY],          // 利落清秀的侧尖角！
    [notchX, notchY],        // 浅而锐利的 V 缺口（绝非深割鸭蹼！）
    [midCheekX, midCheekY],  // 中瓣饱满微弧侧边
    [0.00, tipY],            // 清秀可爱的中心微尖！
  ];
}

function _acnhMakeMirrorPoly(rightHalf, leftScaleX = 1.0, leftOffY = 0.0, topYOffset = 0.0, sx = 1.0, sy = 1.0) {
  const ctrl = [];
  for (let i = 0; i < rightHalf.length; i++) {
    ctrl.push([rightHalf[i][0] * sx, (rightHalf[i][1] + topYOffset) * sy]);
  }
  for (let i = rightHalf.length - 2; i >= 1; i--) {
    ctrl.push([-rightHalf[i][0] * sx * leftScaleX, (rightHalf[i][1] + leftOffY + topYOffset) * sy]);
  }
  return _acnhBuildSplinePoly(ctrl, 4, 0.24);
}

function _buildAcnhSingleLeafAtlases() {
  if (_acnhSingleLeafAtlasTex && _acnhSingleLeafNormTex) return;
  if (typeof Uint8Array === 'undefined') return;
  const CS = 256, W = CS * 2, H = CS * 2;
  const data = new Uint8Array(W * H * 4);
  const normData = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    data[o] = 152; data[o + 1] = 32; data[o + 2] = 212; data[o + 3] = 0;
    normData[o] = 128; normData[o + 1] = 128; normData[o + 2] = 128; normData[o + 3] = 0;
  }
  // 4 款 1:1 复刻 （宽:高≈1.21:1，尖锐浅 V 缺口 + 利落三尖 + 饱满外凸颊弧！）
  const defs = [
    [_acnhMakeMapleHalf(0.56, 0.78, 0.22, 0.95, -0.14, 0.50, -0.26, 0.36, -0.56, -0.84), 1.00, 0.00, 1.00, 1.00, [-0.88, -0.12], [0.88, -0.12], 11.7, -3.4],
    [_acnhMakeMapleHalf(0.54, 0.80, 0.26, 0.96, -0.10, 0.54, -0.22, 0.38, -0.52, -0.80), 0.98, 0.02, 1.02, 0.98, [-0.90, -0.08], [0.90, -0.08], -5.3,  8.1],
    [_acnhMakeMapleHalf(0.58, 0.76, 0.20, 0.94, -0.16, 0.48, -0.28, 0.34, -0.58, -0.86), 1.04, 0.04, 0.99, 1.00, [-0.90, -0.12], [0.86, -0.14],  3.2, 14.6],
    [_acnhMakeMapleHalf(0.56, 0.74, 0.22, 0.92, -0.14, 0.46, -0.26, 0.33, -0.60, -0.88), 0.97,-0.02, 0.98, 1.02, [-0.82, -0.14], [0.84, -0.14], 19.4, -9.2],
  ];
  // 预计算多边形与对应叶脉（辐射自叶心偏上 (0, 0.42) 直指三尖叶瓣！）
  const polys = defs.map(d => _acnhMakeMirrorPoly(d[0], d[1], d[2], 0.10, d[3], d[4]));
  const evalVein = (nx, ny, d) => {
    const [, , , , , wL, wR] = d;
    const stemX = 0.0, stemY = 0.48;
    const targets = [
      [0.0, -0.62, 0.024, 1.00],
      [wR[0], wR[1] + 0.08, 0.020, 0.84],
      [wL[0], wL[1] + 0.08, 0.020, 0.84],
      [0.48, 0.42, 0.013, 0.44],
      [-0.48, 0.42, 0.013, 0.44],
    ];
    let maxV = 0;
    for (let i = 0; i < targets.length; i++) {
      const [tx, ty, w0, str] = targets[i];
      const vx = tx - stemX, vy = ty - stemY;
      const maxL = Math.hypot(vx, vy) || 1;
      const dx = vx / maxL, dy = vy / maxL;
      const rx = nx - stemX, ry = ny - stemY;
      const proj = rx * dx + ry * dy;
      if (proj < 0 || proj > maxL) continue;
      const t = proj / maxL;
      const perp = Math.abs(-rx * dy + ry * dx);
      const w = w0 * (1.0 - 0.65 * t) + 0.007;
      maxV = Math.max(maxV, str * Math.exp(-(perp * perp) / (w * w)) * (1.0 - 0.78 * t) * Math.min(1, proj / 0.08));
    }
    return maxV;
  };
  for (let ti = 0; ti < 4; ti++) {
    const ox0 = (ti & 1) * CS;
    const oy0 = (ti >> 1) * CS;
    const dDef = defs[ti];
    const poly = polys[ti];
    const mx = dDef[7], my = dDef[8];
    const hBuf = new Float32Array(CS * CS);
    const dBuf = new Float32Array(CS * CS);
    const mBuf = new Float32Array(CS * CS);
    const vnBuf = new Float32Array(CS * CS);

    // 1) 预计算精确多边形 SDF 与细腻枕拱高度场（叶片填满 ~88% 格宽！）
    for (let py = 0; py < CS; py++) {
      const cy = (py / (CS - 1)) * 2 - 1;
      const ny = cy * 0.88 - 0.01;
      for (let px = 0; px < CS; px++) {
        const cx = (px / (CS - 1)) * 2 - 1;
        const nx = cx * 1.04;
        const d = _acnhPolySDF(nx, ny, poly);
        const vein = evalVein(nx, ny, dDef);
        const broad = _acnhFbm(nx * 4.4 + mx, ny * 4.4 + my);
        const brush = _acnhFbm(nx * 11.5 - mx * 0.4, ny * 8.2 + my * 0.7);
        const fine = _acnhVNoise(nx * 28.0 + mx * 0.3, ny * 28.0 - my * 0.3);
        const inset = Math.max(0, Math.min(1, (-d) / 0.24));
        const dome = Math.pow(inset, 0.54);
        const lobeCheek = Math.sin(Math.min(1, Math.hypot(nx, ny - 0.06) * 1.38) * Math.PI);
        const height = dome * 0.68 + lobeCheek * 0.14 - vein * 0.24 + (brush - 0.5) * 0.08 + (fine - 0.5) * 0.04;
        const idx = py * CS + px;
        dBuf[idx] = d;
        hBuf[idx] = height;
        vnBuf[idx] = vein;
        mBuf[idx] = broad * 0.52 + brush * 0.34 + fine * 0.14;
      }
    }

    // 2) 输出主图集（R=手绘明度, G=利落窄亮缘, B=清爽三裂叠压影, A=抗锯齿）+ 法线/细节图集
    for (let py = 0; py < CS; py++) {
      const cy = (py / (CS - 1)) * 2 - 1;
      const ny = cy * 0.88 - 0.01;
      for (let px = 0; px < CS; px++) {
        const idx = py * CS + px;
        const cx = (px / (CS - 1)) * 2 - 1;
        const nx = cx * 1.04;
        const d = dBuf[idx];
        const borderFade = (px < 2 || px > CS - 3 || py < 2 || py > CS - 3) ? 0.0 : 1.0;
        const alpha = Math.max(0, Math.min(1, (-d) / 0.016 + 0.5)) * borderFade;
        const inset = Math.max(0, Math.min(1, (-d) / 0.22));
        const vein = vnBuf[idx];
        const mottle = mBuf[idx];
        const ax = Math.abs(nx);

        // 1:1 复刻 叶内浓郁苔藓斑驳对比（±0.26）+ 清秀窄亮叶缘！
        const tipWarm = Math.max(0, Math.min(1, (0.36 - ny) * 0.74));
        const stemPool = Math.exp(-((nx * nx) / 0.22 + ((ny - 0.34) * (ny - 0.34)) / 0.14));
        const cheek = Math.exp(-((ax - 0.38) * (ax - 0.38)) / 0.085) * Math.exp(-((ny + 0.04) * (ny + 0.04)) / 0.18);
        const rimSoft = Math.exp(-inset / 0.20);
        let val = 0.50 + 0.18 * rimSoft + 0.08 * tipWarm + 0.12 * cheek - 0.16 * stemPool - 0.22 * vein
          + (mottle - 0.5) * 0.52;
        val = Math.max(0.20, Math.min(0.94, val));

        // 利落鲜亮窄外缘（清晰勾出三尖常春藤叶每一片轮廓！）
        let edgeG = Math.exp(-inset / 0.14) * (0.58 + 0.42 * tipWarm) + Math.max(0, mottle - 0.58) * 0.14;
        edgeG = Math.max(0, Math.min(1, edgeG));

        // 上排叠压叶投下的干净柔和三尖接触影（紧贴上部 28% 肩缘，最深 0.50！）
        const dUL = _acnhPolySDF((nx + 0.64) * 0.94, (ny - 0.94) * 0.94, poly);
        const dUR = _acnhPolySDF((nx - 0.64) * 0.94, (ny - 0.94) * 0.94, poly);
        const dTop = Math.min(dUL, dUR);
        const shT = Math.max(0, Math.min(1, (dTop + 0.02) / 0.28));
        const shSmooth = shT * shT * (3 - 2 * shT);
        const topSoft = Math.max(0, Math.min(1, (0.56 - ny) / 0.44));
        const overlapAO = Math.min(0.50 + 0.50 * shSmooth, 0.56 + 0.44 * (topSoft * topSoft * (3 - 2 * topSoft)));

        const x0 = Math.max(0, px - 1), x1 = Math.min(CS - 1, px + 1);
        const y0 = Math.max(0, py - 1), y1 = Math.min(CS - 1, py + 1);
        const gx = (hBuf[py * CS + x1] - hBuf[py * CS + x0]) * 5.6;
        const gy = (hBuf[y1 * CS + px] - hBuf[y0 * CS + px]) * 5.6;
        const invL = 1.0 / Math.hypot(gx, gy, 1.0);
        const nX = -gx * invL, nY = -gy * invL;
        const thinRim = Math.max(0, Math.min(1, (1.0 - inset * 0.85) * (0.45 + 0.55 * tipWarm) * (1.0 - vein * 0.6)));

        const o = ((oy0 + py) * W + (ox0 + px)) * 4;
        if (alpha > 0.01) {
          data[o] = Math.round(val * 255);
          data[o + 1] = Math.round(edgeG * 255);
          data[o + 2] = Math.round(overlapAO * 255);
          normData[o] = Math.round((nX * 0.5 + 0.5) * 255);
          normData[o + 1] = Math.round((nY * 0.5 + 0.5) * 255);
          normData[o + 2] = Math.round(Math.max(0, Math.min(1, mottle)) * 255);
          normData[o + 3] = Math.round(thinRim * 255);
        }
        data[o + 3] = Math.round(alpha * 255);
      }
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  const nTex = new THREE.DataTexture(normData, W, H, THREE.RGBAFormat);
  nTex.wrapS = THREE.ClampToEdgeWrapping;
  nTex.wrapT = THREE.ClampToEdgeWrapping;
  nTex.magFilter = THREE.LinearFilter;
  nTex.minFilter = THREE.LinearMipmapLinearFilter;
  nTex.generateMipmaps = true;
  nTex.anisotropy = 4;
  nTex.colorSpace = THREE.NoColorSpace;
  nTex.needsUpdate = true;

  _acnhSingleLeafAtlasTex = tex;
  _acnhSingleLeafNormTex = nTex;
}

export function getAcnhSingleLeafAtlasTexture() {
  if (!_acnhSingleLeafAtlasTex) _buildAcnhSingleLeafAtlases();
  return _acnhSingleLeafAtlasTex;
}

export function getAcnhSingleLeafNormalTexture() {
  if (!_acnhSingleLeafNormTex) _buildAcnhSingleLeafAtlases();
  return _acnhSingleLeafNormTex;
}

let _acnhBoxwoodRaw = null;
// 1:1 复刻《集合啦！动物森友会》灌木/树篱的胖润水滴形黄杨单叶（ny=+1 圆润叶基在上，ny=-1 软萌尖叶尖朝下！）
// - 上半圆润饱满，向下收成柔润水滴叶尖（v），与大树同源「自顶向下外翻叠瓦」生长方向；
// - 中央柔和主叶脉 + 3 对淡雅弧形侧脉，把叶片分成左右饱满鼓起的两半；
// - 叶尖与下缘透亮，叶基与上方烘焙上一排叠压叶片投下的柔和曲线阴影！
// 1:1 复刻《集合啦！动物森友会》灌木/树篱的「丰润顺滑杏仁黄杨单叶」（零平切直边！t=0 圆润叶基在上，t=1 优雅柔尖在下）
function _acnhBoxwoodSDF(nx, ny, halfWScale = 1.0, curve = 0.0) {
  const yTop = 0.88, yBot = -0.88;
  const span = yTop - yBot;
  if (ny >= yTop) return Math.hypot(nx, ny - yTop);
  if (ny <= yBot) return Math.hypot(nx, ny - yBot);
  const t = (yTop - ny) / span; // 0=圆润顶茎, 1=优雅尖底
  const spine = curve * Math.sin(t * Math.PI) * 0.11;
  const cx = nx - spine;
  const wob = 0.003 * Math.sin(t * 14.0 + curve * 4.0);
  // 丰润可爱的动森圆枕杏仁叶（饱满圆肩 + 柔和微尖，告别瘦长尖刺与方硬鱼鳞！）
  const halfW = 0.49 * halfWScale * Math.pow(Math.sin(t * Math.PI), 0.64) * (1.10 - 0.24 * t) + wob;
  const dist = Math.abs(cx) - Math.max(0.0, halfW);
  // 结合上下端点距离，保持外部与内部 SDF 柔和连续无尖刺
  if (dist <= 0) {
    const endDist = Math.min(ny - yBot, yTop - ny) * (0.45 + 0.55 * (1.0 - Math.abs(cx) / Math.max(0.02, halfW)));
    return -Math.min(-dist, endDist);
  }
  return dist;
}

function _getAcnhBoxwoodLeafRaw() {
  if (_acnhBoxwoodRaw) return _acnhBoxwoodRaw;
  const S = 256;
  const raw = new Uint8Array(S * S * 4);
  // 侧脉自中央主脉向左右下方弧形展开
  const sideVeins = [
    [ 0.42, 0.46, -0.52],
    [ 0.08, 0.52, -0.58],
    [-0.26, 0.40, -0.50],
  ];
  for (let py = 0; py < S; py++) {
    const ny = (py / (S - 1)) * 2 - 1;
    const t = Math.max(0, Math.min(1, (0.86 - ny) / 1.74)); // 0=顶叶基, 1=底叶尖
    for (let px = 0; px < S; px++) {
      const nx = (px / (S - 1)) * 2 - 1;
      const ax = Math.abs(nx);
      const d = _acnhBoxwoodSDF(nx, ny);
      const alpha = Math.max(0, Math.min(1, (-d) / 0.030 + 0.5));
      const inset = Math.max(0, Math.min(1, (-d) / 0.28));

      // 柔和中央凹陷主叶脉（自顶叶基延伸至近底叶尖）
      const midW = 0.036 * (1.0 - 0.62 * t) + 0.010;
      const midVein = (t > 0.04 && t < 0.90)
        ? Math.exp(-(nx * nx) / (midW * midW)) * Math.sin(t * Math.PI * 0.95) * 0.88
        : 0;
      // 3 对淡雅弧形侧脉
      let latVein = 0;
      for (let i = 0; i < sideVeins.length; i++) {
        const [y0, maxL, slope] = sideVeins[i];
        const dy = ny - y0;
        const proj = ax;
        if (proj < 0.03 || proj > maxL) continue;
        const curveY = proj * slope - proj * proj * 0.30;
        const perp = Math.abs(dy - curveY);
        const w = 0.020 * (1.0 - 0.45 * (proj / maxL)) + 0.008;
        latVein = Math.max(latVein, Math.exp(-(perp * perp) / (w * w)) * (1.0 - proj / maxL) * 0.32);
      }

      const mottle = _acnhFbm(nx * 5.0 + 7.3, ny * 5.0 - 4.1);
      const fine = _acnhVNoise(nx * 19.0 - 2.8, ny * 19.0 + 6.4);
      // 左右半叶微微鼓起 + 下半叶尖(v)透亮 + 顶部叶基柔和压暗
      const pillow = Math.exp(-((ax - 0.24) * (ax - 0.24)) / 0.068) * Math.sin(t * Math.PI);
      const tipBright = Math.pow(t, 0.85);
      const rim = Math.pow(1.0 - inset, 1.38);
      let val = 0.48 + 0.24 * tipBright + 0.18 * pillow + 0.10 * rim - 0.34 * midVein - 0.18 * latVein
        + (mottle - 0.5) * 0.16 + (fine - 0.5) * 0.04;
      val = Math.max(0.16, Math.min(1.0, val));

      // 下半圆润叶尖(v)与外缘微亮遮罩（让每一片朝下叶尖清晰压在下一排的暗影上！）
      let edgeG = Math.pow(1.0 - inset, 1.35) * (0.28 + 0.72 * tipBright) + pillow * 0.14 * tipBright;
      edgeG = Math.max(0, Math.min(1, edgeG));

      // 烘焙重叠遮挡阴影（朝下叠瓦：上一排左右错位两片叶的尖端压在本片上半部并投下柔和曲线暗影！）
      const dUL = _acnhBoxwoodSDF((nx + 0.62) * 0.96, (ny - 0.94) * 0.96);
      const dUR = _acnhBoxwoodSDF((nx - 0.62) * 0.96, (ny - 0.94) * 0.96);
      const dTop = Math.min(dUL, dUR);
      const shT = Math.max(0, Math.min(1, (dTop + 0.03) / 0.28));
      const shSmooth = shT * shT * (3 - 2 * shT);
      const stemAO = Math.max(0, Math.min(1, (0.64 - ny) / 0.58));
      const stemSmooth = stemAO * stemAO * (3 - 2 * stemAO);
      const overlapAO = Math.min(0.20 + 0.80 * shSmooth, 0.26 + 0.74 * stemSmooth);

      const o = (py * S + px) * 4;
      raw[o] = Math.round(val * 255);
      raw[o + 1] = Math.round(edgeG * 255);
      raw[o + 2] = Math.round(overlapAO * 255);
      raw[o + 3] = Math.round(alpha * 255);
    }
  }
  _acnhBoxwoodRaw = { S, raw };
  return _acnhBoxwoodRaw;
}

let _acnhBoxwoodTex = null;
/**
 * 1:1 动森灌木/树篱「胖润朝下垂叠水滴叶」素材（256×256 RGBA，仅 ultra 档懒加载）：
 * - R = 柔和毛毡明度 + 中央凹陷主叶脉 + 左右鼓起立体感
 * - G = 圆润下缘/叶尖(v=0 朝下)透亮遮罩（v=1 叶基在上）
 * - B = 烘焙上一排错位叠压叶片投下的柔和曲线阴影
 * - A = 抗锯齿胖润水滴形单叶剪影
 */
export function getAcnhBoxwoodLeafTexture() {
  if (_acnhBoxwoodTex) return _acnhBoxwoodTex;
  if (typeof Uint8Array === 'undefined') return null;
  const { S, raw } = _getAcnhBoxwoodLeafRaw();
  const tex = new THREE.DataTexture(raw, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _acnhBoxwoodTex = tex;
  return tex;
}

let _acnhHedgeLeafAtlasTex = null;
let _acnhHedgeLeafNormTex = null;
function _buildAcnhHedgeLeafAtlases() {
  if (_acnhHedgeLeafAtlasTex && _acnhHedgeLeafNormTex) return;
  if (typeof Uint8Array === 'undefined') return;
  const CS = 256, W = CS * 2, H = CS * 2;
  const data = new Uint8Array(W * H * 4);
  const normData = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    data[o] = 152; data[o + 1] = 28; data[o + 2] = 216; data[o + 3] = 0;
    normData[o] = 128; normData[o + 1] = 128; normData[o + 2] = 128; normData[o + 3] = 0;
  }
  // [halfWScale, curve, mox, moy]
  const variants = [
    [1.00,  0.00,  7.3, -4.1],
    [1.07,  0.22, -6.2,  9.4],
    [0.94, -0.22, 13.8,  2.7],
    [1.03, -0.10, -2.5, -11.3],
  ];
  const sideVeins = [
    [ 0.42, 0.34, -0.58],
    [ 0.08, 0.38, -0.64],
    [-0.24, 0.28, -0.56],
    [-0.50, 0.18, -0.50],
  ];
  for (let ti = 0; ti < 4; ti++) {
    const ox0 = (ti & 1) * CS;
    const oy0 = (ti >> 1) * CS;
    const [wSc, curve, mox, moy] = variants[ti];
    const hBuf = new Float32Array(CS * CS);
    const dBuf = new Float32Array(CS * CS);
    const mBuf = new Float32Array(CS * CS);
    const vnBuf = new Float32Array(CS * CS);

    for (let py = 0; py < CS; py++) {
      const cy = (py / (CS - 1)) * 2 - 1;
      const ny = cy * 0.94;
      const t = Math.max(0, Math.min(1, (0.88 - ny) / 1.76));
      for (let px = 0; px < CS; px++) {
        const cx = (px / (CS - 1)) * 2 - 1;
        // 紧凑放大填满 ~84% 格宽与 ~88% 格高，叶形圆润锐利零锯齿
        const nx = cx * 0.58;
        const d = _acnhBoxwoodSDF(nx, ny, wSc, curve);
        const spine = curve * Math.sin(t * Math.PI) * 0.11;
        const ax = Math.abs(nx - spine);

        const midW = 0.017 * (1.0 - 0.52 * t) + 0.006;
        const midVein = (t > 0.05 && t < 0.93)
          ? Math.exp(-(ax * ax) / (midW * midW)) * Math.sin(t * Math.PI * 0.96) * 0.85
          : 0;
        let latVein = 0;
        for (let i = 0; i < sideVeins.length; i++) {
          const [y0, maxL, slope] = sideVeins[i];
          if (ax < 0.018 || ax > maxL * wSc) continue;
          const curveY = ax * slope - ax * ax * 0.38;
          const perp = Math.abs((ny - y0) - curveY);
          const w = 0.012 * (1.0 - 0.45 * (ax / (maxL * wSc))) + 0.005;
          latVein = Math.max(latVein, Math.exp(-(perp * perp) / (w * w)) * (1.0 - ax / (maxL * wSc)) * 0.46);
        }
        const broad = _acnhFbm(nx * 5.2 + mox, ny * 4.2 + moy);
        const brush = _acnhFbm(nx * 14.0 - mox * 0.5, ny * 9.0 + moy * 0.6);
        const fine = _acnhVNoise(nx * 26.0 + mox * 0.2, ny * 26.0 - moy * 0.2);
        const inset = Math.max(0, Math.min(1, (-d) / 0.22));
        // 厚实果冻/陶土圆倒角鼓拱（外缘陡圆 pow 0.34，让切空间法线在叶缘抓出厚润可爱的边缘反光！）
        const twinPillow = Math.sin(Math.min(1, ax / Math.max(0.05, 0.48 * wSc)) * Math.PI) * Math.sin(t * Math.PI);
        const bodyArch = Math.pow(inset, 0.34) * 0.60 + twinPillow * 0.30;
        const height = bodyArch - midVein * 0.16 - latVein * 0.10 + (brush - 0.5) * 0.04 + (fine - 0.5) * 0.02;
        const idx = py * CS + px;
        dBuf[idx] = d;
        hBuf[idx] = height;
        vnBuf[idx] = midVein * 0.72 + latVein * 0.28;
        mBuf[idx] = broad * 0.50 + brush * 0.35 + fine * 0.15;
      }
    }

    for (let py = 0; py < CS; py++) {
      const cy = (py / (CS - 1)) * 2 - 1;
      const ny = cy * 0.94;
      const t = Math.max(0, Math.min(1, (0.88 - ny) / 1.76));
      for (let px = 0; px < CS; px++) {
        const idx = py * CS + px;
        const cx = (px / (CS - 1)) * 2 - 1;
        const nx = cx * 0.58;
        const d = dBuf[idx];
        const borderFade = (px < 2 || px > CS - 3 || py < 2 || py > CS - 3) ? 0.0 : 1.0;
        const alpha = Math.max(0, Math.min(1, (-d) / 0.016 + 0.5)) * borderFade;
        const inset = Math.max(0, Math.min(1, (-d) / 0.20));
        const spine = curve * Math.sin(t * Math.PI) * 0.11;
        const ax = Math.abs(nx - spine);
        const vein = vnBuf[idx];
        const mottle = mBuf[idx];

        // 柔和饱满双颊明度（高基调、低对比噪点，保持动森奶油浅绿通透感！）
        const pillowLit = Math.exp(-((ax - 0.14 * wSc) * (ax - 0.14 * wSc)) / (0.042 * wSc * wSc)) * Math.sin(t * Math.PI);
        const tipBright = Math.pow(t, 0.72);
        let val = 0.64 + 0.14 * tipBright + 0.16 * pillowLit - 0.14 * vein + (mottle - 0.5) * 0.14;
        val = Math.max(0.48, Math.min(0.96, val));

        // 厚实圆润的「叶缘倒角高光带」（峰值落在 inset=0.14 的圆边斜面上，而非 1px 描线，让叶子看起来肉嘟嘟有厚度！）
        const bevelBand = Math.exp(-Math.pow((inset - 0.14) / 0.15, 2.0));
        let edgeG = bevelBand * (0.48 + 0.52 * tipBright) + pillowLit * 0.16 * tipBright;
        edgeG = Math.max(0, Math.min(1, edgeG));

        // 轻柔奶翠色叠影（绝不把叶根压成黑绿，保留每片厚叶柔软的投影层次）
        const dUL = _acnhBoxwoodSDF((nx + 0.44 * wSc) * 0.90, (ny - 1.24) * 0.90, wSc, curve);
        const dUR = _acnhBoxwoodSDF((nx - 0.44 * wSc) * 0.90, (ny - 1.24) * 0.90, wSc, curve);
        const dTop = Math.min(dUL, dUR);
        const shT = Math.max(0, Math.min(1, (dTop + 0.05) / 0.46));
        const shSmooth = shT * shT * (3 - 2 * shT);
        const topSoft = Math.max(0, Math.min(1, (0.88 - ny) / 0.62));
        const sideValley = 1.0 - Math.exp(-inset / 0.15) * (1.0 - t * 0.72) * 0.06;
        const overlapAO = Math.min(0.74 + 0.26 * shSmooth, 0.78 + 0.22 * (topSoft * topSoft * (3 - 2 * topSoft))) * sideValley;

        const x0 = Math.max(0, px - 1), x1 = Math.min(CS - 1, px + 1);
        const y0 = Math.max(0, py - 1), y1 = Math.min(CS - 1, py + 1);
        const gx = (hBuf[py * CS + x1] - hBuf[py * CS + x0]) * 7.8;
        const gy = (hBuf[y1 * CS + px] - hBuf[y0 * CS + px]) * 7.8;
        const invL = 1.0 / Math.hypot(gx, gy, 1.0);
        const nX = -gx * invL, nY = -gy * invL;
        const thinRim = Math.max(0, Math.min(1, (1.0 - inset * 0.85) * (0.35 + 0.65 * tipBright)));

        const o = ((oy0 + py) * W + (ox0 + px)) * 4;
        if (alpha > 0.01) {
          data[o] = Math.round(val * 255);
          data[o + 1] = Math.round(edgeG * 255);
          data[o + 2] = Math.round(overlapAO * 255);
          normData[o] = Math.round((nX * 0.5 + 0.5) * 255);
          normData[o + 1] = Math.round((nY * 0.5 + 0.5) * 255);
          normData[o + 2] = Math.round(Math.max(0, Math.min(1, mottle)) * 255);
          normData[o + 3] = Math.round(thinRim * 255);
        }
        data[o + 3] = Math.round(alpha * 255);
      }
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  const nTex = new THREE.DataTexture(normData, W, H, THREE.RGBAFormat);
  nTex.wrapS = THREE.ClampToEdgeWrapping;
  nTex.wrapT = THREE.ClampToEdgeWrapping;
  nTex.magFilter = THREE.LinearFilter;
  nTex.minFilter = THREE.LinearMipmapLinearFilter;
  nTex.generateMipmaps = true;
  nTex.anisotropy = 4;
  nTex.colorSpace = THREE.NoColorSpace;
  nTex.needsUpdate = true;

  _acnhHedgeLeafAtlasTex = tex;
  _acnhHedgeLeafNormTex = nTex;
}

export function getAcnhHedgeLeafAtlasTexture() {
  if (!_acnhHedgeLeafAtlasTex) _buildAcnhHedgeLeafAtlases();
  return _acnhHedgeLeafAtlasTex;
}

export function getAcnhHedgeLeafNormalTexture() {
  if (!_acnhHedgeLeafNormTex) _buildAcnhHedgeLeafAtlases();
  return _acnhHedgeLeafNormTex;
}

let _acnhHedgeTileTex = null;
/**
 * 1:1 动森官方「树篱/灌木」无缝 512×512 朝下垂叠水滴叶贴图（由底到顶叠画，上排叶尖(v)自然压住下排叶基，
 * 并在每片叶尖下方实时压印柔和的接触投影到 B 通道！与 3D 满铺垂叠叶严格同向、同形、同尺。）
 */
export function getAcnhHedgeTileTexture() {
  if (_acnhHedgeTileTex) return _acnhHedgeTileTex;
  if (typeof Uint8Array === 'undefined') return null;
  const { S, raw } = _getAcnhBoxwoodLeafRaw();
  const W = 512, H = 512;
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    data[o] = 62; data[o + 1] = 0; data[o + 2] = 52; data[o + 3] = 255;
  }
  const cols = 10, rows = 4;
  const stepX = W / cols, stepY = H / rows;
  const leafW0 = stepX * 2.15;
  const leafH0 = stepY * 1.95;
  // OpenGL UV: py=0 在底、py=H-1 在顶。由底到顶绘制，让上排朝下垂叠的叶尖(v)自然压在下排叶基之上！
  for (let r = 0; r < rows; r++) {
    const baseY = (r + 0.5) * stepY;
    const offX = (r % 2) * (stepX * 0.5);
    for (let c = 0; c < cols; c++) {
      const h1 = _acnhHash2(c * 3.7 + 1.1, r * 5.3 + 2.7);
      const h2 = _acnhHash2(c * 1.9 + 4.3, r * 8.1 + 0.9);
      const h3 = _acnhHash2(c * 7.1, r * 2.9);
      const h4 = _acnhHash2(c * 6.3, r * 4.1);
      const h5 = _acnhHash2(c * 11.1, r * 3.3);
      const h6 = _acnhHash2(c * 2.3, r * 9.7);
      const cx = (c * stepX + offX + (h1 - 0.5) * 16 + W) % W;
      const cy = (baseY + (h2 - 0.5) * 14 + H) % H;
      const sc = 0.88 + h3 * 0.24;
      const lw = leafW0 * sc;
      const lh = leafH0 * sc;
      // 与动森实拍放大图一致：整体朝下垂叠，相邻叶左右灵动交错偏转 ±10°..±28°！
      const alt = ((c + r) & 1) === 0 ? 1 : -1;
      const rot = alt * (0.16 + h4 * 0.30) + (h5 - 0.5) * 0.20;
      const tone = 0.90 + (h6 - 0.5) * 0.20;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const half = Math.ceil(Math.max(lw, lh) * 0.62) + 8;

      // 1) 先在叶尖下方（cy - 7）把柔和接触阴影压印到已绘的下排叶片 B 通道
      for (let dy = -half; dy <= half; dy++) {
        const py = ((Math.round(cy - 7) + dy) % H + H) % H;
        for (let dx = -half; dx <= half; dx++) {
          const px = ((Math.round(cx) + dx) % W + W) % W;
          const rx = (dx * cr + dy * sr) / (lw * 1.12);
          const ry = (-dx * sr + dy * cr) / (lh * 1.10);
          const u = rx + 0.5, v = ry + 0.5;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          const so = (Math.round(v * (S - 1)) * S + Math.round(u * (S - 1))) * 4;
          const sa = raw[so + 3] / 255;
          if (sa < 0.05) continue;
          const o = (py * W + px) * 4;
          data[o + 2] = Math.round(data[o + 2] * (1.0 - sa * 0.50));
        }
      }
      // 2) 再叠绘当前朝下水滴单叶
      for (let dy = -half; dy <= half; dy++) {
        const py = ((Math.round(cy) + dy) % H + H) % H;
        for (let dx = -half; dx <= half; dx++) {
          const px = ((Math.round(cx) + dx) % W + W) % W;
          const rx = (dx * cr + dy * sr) / lw;
          const ry = (-dx * sr + dy * cr) / lh;
          const u = rx + 0.5, v = ry + 0.5;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          const so = (Math.round(v * (S - 1)) * S + Math.round(u * (S - 1))) * 4;
          const a = raw[so + 3] / 255;
          if (a < 0.02) continue;
          const rv = Math.max(0, Math.min(255, Math.round(raw[so] * tone)));
          const gv = raw[so + 1];
          const bv = Math.min(255, Math.round(132 + raw[so + 2] * 0.48));
          const o = (py * W + px) * 4;
          data[o] = Math.round(data[o] * (1 - a) + rv * a);
          data[o + 1] = Math.round(data[o + 1] * (1 - a) + gv * a);
          data[o + 2] = Math.round(data[o + 2] * (1 - a) + bv * a);
          data[o + 3] = 255;
        }
      }
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _acnhHedgeTileTex = tex;
  return tex;
}

export const CAMPUS_HEDGE_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.90,
  metalness: 0.0,
  shadowSide: THREE.DoubleSide,
});
if (_campusHedgeMosaicTex) {
  CAMPUS_HEDGE_MAT.userData._noVColBake = true;
  CAMPUS_HEDGE_MAT.userData._watercolorFoliage = true;
  CAMPUS_HEDGE_MAT.customProgramCacheKey = () => 'campus_hedge_watercolor_v7';
  CAMPUS_HEDGE_MAT.onBeforeCompile = (shader) => {
    shader.uniforms.uHedgeMosaicTex = { value: _campusHedgeMosaicTex };
    shader.uniforms.uHedgeLeafTileTex = { value: getAcnhHedgeTileTexture() };
    shader.uniforms.uHedgeUltraPbr = PIXEL_SHADING_UNIFORMS.uUltraPbr;
    shader.uniforms.uHedgeTreeLook = ULTRA_TREE_LOOK;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHedgeWPos;\nvarying vec3 vHedgeWNorm;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 _hWp = vec4( transformed, 1.0 );
          vec3 _hWn = objectNormal;
          #ifdef USE_INSTANCING
            _hWp = instanceMatrix * _hWp;
            _hWn = mat3( instanceMatrix ) * _hWn;
          #endif
          _hWp = modelMatrix * _hWp;
          vHedgeWPos = _hWp.xyz;
          vHedgeWNorm = normalize( mat3( modelMatrix ) * _hWn );
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uHedgeMosaicTex;
        uniform sampler2D uHedgeLeafTileTex;
        uniform float uHedgeUltraPbr;
        uniform float uHedgeTreeLook;
        varying vec3 vHedgeWPos;
        varying vec3 vHedgeWNorm;
        float _hgH2(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float _hgN2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(_hgH2(i), _hgH2(i + vec2(1.0, 0.0)), u.x),
            mix(_hgH2(i + vec2(0.0, 1.0)), _hgH2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 hn = normalize(vHedgeWNorm);
          vec3 ha = abs(hn);
          float topMask = smoothstep(0.20, 0.85, hn.y);
          vec2 huv = (ha.y > 0.65)
            ? vHedgeWPos.xz
            : ((ha.x > ha.z) ? vec2(vHedgeWPos.z, -vHedgeWPos.y) : vec2(vHedgeWPos.x, -vHedgeWPos.y));
          float hfw = max(length(fwidth(huv)), 0.004);
          if (uHedgeUltraPbr > 0.5) {
            // 极致档：同源朝下垂叠水滴叶无缝底衬；顶面按 ~0.60m 灌木丛团细胞随机旋转 UV，彻底消除单向平行贴图感！
            vec2 acUv;
            if (ha.y > 0.65) {
              vec2 tp = vHedgeWPos.xz * 1.45;
              vec2 ti = floor(tp);
              vec2 tf = fract(tp) - 0.5;
              float bestD = 9.0;
              vec2 bestVec = tf;
              float bestAng = 0.0;
              for (int oy = -1; oy <= 1; oy++) {
                for (int ox = -1; ox <= 1; ox++) {
                  vec2 nb = vec2(float(ox), float(oy));
                  vec2 id = ti + nb;
                  vec2 jit = vec2(_hgH2(id), _hgH2(id + vec2(37.1, 17.3))) - 0.5;
                  vec2 diff = nb + jit * 0.55 - tf;
                  float d2 = dot(diff, diff);
                  if (d2 < bestD) {
                    bestD = d2;
                    bestVec = diff;
                    bestAng = _hgH2(id + vec2(91.7, 53.9)) * 6.2831853;
                  }
                }
              }
              float ca = cos(bestAng), sa = sin(bestAng);
              acUv = vec2(bestVec.x * ca - bestVec.y * sa, bestVec.x * sa + bestVec.y * ca) * 0.68 + 0.5;
            } else {
              acUv = ((ha.x > ha.z) ? vec2(vHedgeWPos.z, vHedgeWPos.y) : vec2(vHedgeWPos.x, vHedgeWPos.y)) * 0.88;
            }
            vec4 lf = texture2D(uHedgeLeafTileTex, acUv);
            // 非周期多频 2D 噪声起伏微影（彻底替换此前每隔 1.2m 重复的周期 sin 波！）
            vec2 np = (ha.y > 0.65) ? vHedgeWPos.xz : vec2((ha.x > ha.z) ? vHedgeWPos.z : vHedgeWPos.x, vHedgeWPos.y);
            float fbmRaw = _hgN2(np * 0.42 + vec2(3.7, -5.1)) * 0.56 + _hgN2(np * 1.05 + vec2(-11.3, 8.2)) * 0.44;
            float fbmH = smoothstep(0.24, 0.76, fbmRaw);
            float clump = 0.90 + 0.18 * fbmH;
            float sunDot = clamp(dot(hn, normalize(vec3(0.45, 0.85, 0.32))) * 0.5 + 0.5, 0.0, 1.0);
            float heightGrad = smoothstep(0.06, 0.94, clamp(fract(vHedgeWPos.y * 0.65), 0.0, 1.0) * 0.50 + topMask * 0.72);
            vec3 cDeep = vec3(0.034, 0.198, 0.038);
            vec3 cMid  = vec3(0.067, 0.305, 0.042);
            vec3 cLit  = vec3(0.114, 0.480, 0.045);
            vec3 cTop  = vec3(0.275, 0.785, 0.102);
            float dyeT = clamp(sunDot * 0.28 + topMask * 0.34 + heightGrad * 0.28 + (fbmH - 0.5) * 0.24, 0.0, 1.0);
            vec3 dyed = mix(cDeep, cMid, smoothstep(0.04, 0.42, dyeT));
            dyed = mix(dyed, cLit, smoothstep(0.36, 0.74, dyeT));
            dyed = mix(dyed, cTop, smoothstep(0.68, 0.98, dyeT));
            vec3 hCol = dyed * clump * (0.64 + 0.60 * lf.r);
            hCol = mix(hCol, cTop * 1.08, lf.g * 0.36 * (0.30 + 0.70 * dyeT));
            float footAO = smoothstep(0.0, 0.18, vHedgeWPos.y);
            float ov = clamp(mix(0.30, 1.0, lf.b) * mix(0.72, 1.0, footAO), 0.26, 1.0);
            vec3 shTint = mix(vec3(0.62, 0.88, 0.86), vec3(1.0), ov);
            float coreDim = mix(0.24, 0.44, topMask);
            diffuseColor.rgb = hCol * ov * shTint * coreDim;
          } else {
            vec3 leafTex = texture2D(uHedgeMosaicTex, huv * 0.24).rgb;
            float texFade = 1.0 - smoothstep(0.45, 1.40, hfw);
            vec3 baseLeaf = mix(vec3(0.32, 0.56, 0.29), leafTex, texFade * 0.96);
            // 植物特色水彩暖冷三阶染色：顶面/受光偏暖青柠黄绿，背阴与侧面底部渐变浸润冷青蓝影
            float sunDot = clamp(dot(hn, normalize(vec3(0.55, 0.88, 0.38))) * 0.5 + 0.5, 0.0, 1.0);
            float heightGrad = smoothstep(0.10, 0.90, fract(vHedgeWPos.y * 0.55) * 0.45 + topMask * 0.72);
            vec3 warmCrown = baseLeaf * vec3(1.12, 1.10, 0.86) + vec3(0.02, 0.03, 0.0);
            vec3 coolShadow = baseLeaf * vec3(0.58, 0.80, 0.98) + vec3(0.0, 0.02, 0.05);
            float dyeT = clamp(sunDot * 0.50 + topMask * 0.38 + heightGrad * 0.14, 0.0, 1.0);
            vec3 dyed = mix(coolShadow, mix(baseLeaf, warmCrown, smoothstep(0.52, 0.94, dyeT)), smoothstep(0.14, 0.60, dyeT));
            if (uHedgeUltraPbr > 0.5) {
              // 极致档经典系方案：保持经典水彩染色，仅加贴地接触暗部（绒面灌木底部自然压暗）
              dyed *= mix(0.70, 1.0, smoothstep(0.0, 0.30, vHedgeWPos.y));
            }
            diffuseColor.rgb = dyed;
          }
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        if (uHedgeUltraPbr > 0.5) {
          float _ht = smoothstep(-0.15, 0.92, normalize(vHedgeWNorm).y);
          reflectedLight.indirectDiffuse *= mix(1.56, 1.05, _ht);
          reflectedLight.directDiffuse *= mix(0.96, 0.78, _ht);
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uHedgeUltraPbr > 0.5 && false) {
          vec3 _hn = normalize(vHedgeWNorm);
          vec3 _ha = abs(_hn);
          vec2 _huv = (_ha.y > 0.65)
            ? vHedgeWPos.xz
            : ((_ha.x > _ha.z) ? vec2(vHedgeWPos.z, -vHedgeWPos.y) : vec2(vHedgeWPos.x, -vHedgeWPos.y));
          float _hfw = max(length(fwidth(_huv)), 0.004);
          float _hf = 1.0 - smoothstep(0.04, 0.32, _hfw);
          if (_hf > 0.02) {
            vec2 _ln = (texture2D(uHedgeLeafTileTex, _huv * 0.82).rg * 2.0 - 1.0) * (0.68 * _hf);
            vec3 _wUp = abs(_hn.y) < 0.90 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
            vec3 _tU = normalize(cross(_wUp, _hn));
            vec3 _tV = cross(_hn, _tU);
            vec3 _wP = normalize(_hn + _tU * _ln.x + _tV * _ln.y);
            vec3 _vP = normalize((viewMatrix * vec4(_wP, 0.0)).xyz);
            normal = normalize(mix(normal, _vP, 0.88 * _hf));
          }
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uHedgeUltraPbr > 0.5) {
          // 哑光卡通叶片表面（roughness=0.92，零塑料块感！）
          roughnessFactor = 0.92;
        }`
      );
  };
} else {
  CAMPUS_HEDGE_MAT.color.setHex(CAMPUS_PALETTE.hedge);
}

export const CAMPUS_BARK_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.bark,
  roughness: 0.94,
  metalness: 0.0,
});

export const CAMPUS_BARK_PALE_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.barkPale,
  roughness: 0.92,
  metalness: 0.0,
});

export const CAMPUS_SOIL_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.soil,
  roughness: 0.96,
  metalness: 0.0,
});

// ==================================================
// 4. 全校唯一共享单例材质（通用建筑基础材质）
// ==================================================
export const CAMPUS_WALL_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.wallWhite,
  roughness: 0.78,
});

export const CAMPUS_WALL_SANDSTONE_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.wallSandstone,
  roughness: 0.82,
});

export const CAMPUS_WALL_CHARCOAL_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.wallCharcoal,
  roughness: 0.82,
});

// ==================================================
// 4B. 全校建筑统一「纯哑光四周边缘渐变蓝灰玻璃」纯 CPU DataTexture 与单例材质（严格对齐 ARCH_GLASS_PRESETS 与《美术规范.md》）
// ==================================================
const _facadeGlassTexCache = new Map();
const _facadeGlassMatCache = new Map();

const _MATTE_GLASS_VARIANTS = {
  standard:     { top: [79, 122, 160],  bot: [66, 105, 140],  edge: [14, 26, 44], topA: 0.54, sideA: 0.34, botA: 0.32, rimA: 0.42, em: 0x102030, emI: 0.12, r: 0.86 },
  sky_blue:     { top: [79, 122, 160],  bot: [66, 105, 140],  edge: [14, 26, 44], topA: 0.54, sideA: 0.34, botA: 0.32, rimA: 0.42, em: 0x102030, emI: 0.12, r: 0.86 },
  casement:     { top: [75, 117, 154],  bot: [63, 100, 134],  edge: [14, 26, 44], topA: 0.52, sideA: 0.34, botA: 0.32, rimA: 0.42, em: 0x102030, emI: 0.12, r: 0.86 },
  b9_transom:   { top: [79, 122, 160],  bot: [66, 105, 140],  edge: [16, 30, 48], topA: 0.62, sideA: 0.34, botA: 0.32, rimA: 0.44, em: 0x102030, emI: 0.10, r: 0.86 },
  lower:        { top: [53, 80, 106],   bot: [42, 66, 88],    edge: [10, 18, 32], topA: 0.58, sideA: 0.38, botA: 0.36, rimA: 0.46, em: 0x0b1624, emI: 0.08, r: 0.88 },
  deep_navy:    { top: [49, 79, 110],   bot: [37, 61, 86],    edge: [10, 18, 32], topA: 0.58, sideA: 0.38, botA: 0.36, rimA: 0.46, em: 0x0b1624, emI: 0.08, r: 0.88 },
  dark:         { top: [42, 62, 82],    bot: [32, 48, 66],    edge: [10, 18, 32], topA: 0.58, sideA: 0.38, botA: 0.36, rimA: 0.46, em: 0x0b1624, emI: 0.08, r: 0.88 },
  skylight:     { top: [86, 126, 158],  bot: [70, 106, 138],  edge: [16, 30, 46], topA: 0.46, sideA: 0.32, botA: 0.32, rimA: 0.40, em: 0x102030, emI: 0.10, r: 0.86 },
  green_teal:   { top: [69, 118, 110],  bot: [53, 95, 88],    edge: [12, 30, 28], topA: 0.54, sideA: 0.36, botA: 0.34, rimA: 0.44, em: 0x0d2220, emI: 0.10, r: 0.86 },
  frost_white:  { top: [158, 178, 192], bot: [138, 160, 174], edge: [38, 52, 68], topA: 0.40, sideA: 0.26, botA: 0.24, rimA: 0.34, em: 0x1e2830, emI: 0.08, r: 0.84 },
  tint_mirror:  { top: [100, 136, 157], bot: [72, 106, 126],  edge: [14, 28, 40], topA: 0.60, sideA: 0.40, botA: 0.36, rimA: 0.46, em: 0x122430, emI: 0.10, r: 0.86 },
  bronze_smoke: { top: [95, 88, 79],    bot: [73, 67, 60],    edge: [24, 20, 16], topA: 0.54, sideA: 0.36, botA: 0.34, rimA: 0.44, em: 0x16120e, emI: 0.08, r: 0.86 },
};

export function createCampusFacadeGlassTex(variant = 'standard') {
  if (_facadeGlassTexCache.has(variant)) return _facadeGlassTexCache.get(variant);
  const cfg = _MATTE_GLASS_VARIANTS[variant] || _MATTE_GLASS_VARIANTS.standard;
  const W = 128, H = 128;
  const data = new Uint8Array(W * H * 4);
  const [tR, tG, tB] = cfg.top;
  const [bR, bG, bB] = cfg.bot;
  const [eR, eG, eB] = cfg.edge;
  const clamp8 = (v) => (v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0));
  const blend = (r, g, b, er, eg, eb, a) => {
    const ia = 1.0 - a;
    return [r * ia + er * a, g * ia + eg * a, b * ia + eb * a];
  };

  // flipY = true 时：y = 0 对应贴图底沿 (v=0)，y = H-1 对应贴图顶沿 (v=1)
  for (let y = 0; y < H; y++) {
    const vFromTop = 1.0 - y / (H - 1); // 0 = 顶沿, 1 = 底沿
    let baseR = tR + (bR - tR) * vFromTop;
    let baseG = tG + (bG - tG) * vFromTop;
    let baseB = tB + (bB - tB) * vFromTop;

    // 上沿窗楣柔和压影渐变（0..0.28）
    let topAlpha = 0.0;
    if (vFromTop < 0.28) {
      const k = 1.0 - vFromTop / 0.28;
      topAlpha = cfg.topA * (k * k * 0.65 + k * 0.35);
    }
    // 下沿窗台柔和收暗渐变（0.82..1.00）
    let botAlpha = 0.0;
    if (vFromTop > 0.82) {
      const k = (vFromTop - 0.82) / 0.18;
      botAlpha = cfg.botA * (k * k * 0.65 + k * 0.35);
    }

    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      let r = baseR, g = baseG, b = baseB;
      if (topAlpha > 0.001) [r, g, b] = blend(r, g, b, eR, eG, eB, topAlpha);
      if (botAlpha > 0.001) [r, g, b] = blend(r, g, b, eR, eG, eB, botAlpha);

      // 左右两侧贴框柔和收边渐暗（0..0.11 与 0.89..1.00）
      if (u < 0.11) {
        const k = 1.0 - u / 0.11;
        [r, g, b] = blend(r, g, b, eR, eG, eB, cfg.sideA * (k * k * 0.65 + k * 0.35));
      } else if (u > 0.89) {
        const k = (u - 0.89) / 0.11;
        [r, g, b] = blend(r, g, b, eR, eG, eB, cfg.sideA * (k * k * 0.65 + k * 0.35));
      }

      // 四周细腻深色内框镶边（4px）
      if (x < 4 || x >= W - 4 || y < 4 || y >= H - 4) {
        [r, g, b] = blend(r, g, b, eR, eG, eB, cfg.rimA);
      }

      const idx = (y * W + x) * 4;
      data[idx]     = clamp8(r);
      data[idx + 1] = clamp8(g);
      data[idx + 2] = clamp8(b);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _facadeGlassTexCache.set(variant, tex);
  return tex;
}

const _campusGlassDarkTex = createCampusFacadeGlassTex('lower');
export const CAMPUS_GLASS_DARK_MAT = new THREE.MeshStandardMaterial({
  color: _campusGlassDarkTex ? 0xffffff : CAMPUS_PALETTE.glassDark,
  map: _campusGlassDarkTex || null,
  roughness: 0.88,
  metalness: 0.0,
  envMapIntensity: 0,
  emissive: 0x0b1624,
  emissiveIntensity: 0.08,
});
CAMPUS_GLASS_DARK_MAT.userData._isWindowGlass = true;

export function getCampusFacadeGlassMat(variant = 'standard') {
  if (_facadeGlassMatCache.has(variant)) return _facadeGlassMatCache.get(variant);
  const cfg = _MATTE_GLASS_VARIANTS[variant] || _MATTE_GLASS_VARIANTS.standard;
  const tex = createCampusFacadeGlassTex(variant);
  const isLower = variant === 'lower' || variant === 'deep_navy' || variant === 'dark';
  const mat = new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : (isLower ? 0x35506a : 0x4f7aa0),
    map: tex || null,
    roughness: cfg.r,
    metalness: 0.0,
    envMapIntensity: 0,
    emissive: cfg.em,
    emissiveIntensity: cfg.emI,
  });
  mat.userData._isWindowGlass = true;
  _facadeGlassMatCache.set(variant, mat);
  return mat;
}

export const CAMPUS_STEEL_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.steel,
  roughness: 0.32,
  metalness: 0.68,
});

// 学生公寓区 & 合一楼统一世界空间程序化 SBS 防水平屋面共享单例材质
// - 全片区统一柔和中深板岩灰（较沥青路明亮、与白女儿墙/屋顶花架/天窗清晰拉开层次，消除跨楼色差）
// - 纯世界坐标域扭曲多尺度旋转 fBm + fwidth 自动抗锯齿（0% 贴图拼贴感、零重复暗斑、零远景条纹闪烁）
export const CAMPUS_DORM_ROOF_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.dormRoof,
  roughness: 0.91,
  metalness: 0.0,
});
CAMPUS_DORM_ROOF_MAT.userData._noVColBake = true;
CAMPUS_DORM_ROOF_MAT.customProgramCacheKey = () => 'campus_dorm_roof_world_v1';
CAMPUS_DORM_ROOF_MAT.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vRoofWPos;'
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 _roofWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          _roofWp = instanceMatrix * _roofWp;
        #endif
        _roofWp = modelMatrix * _roofWp;
        vRoofWPos = _roofWp.xyz;
      }`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vRoofWPos;
      float _roofHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float _roofNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(_roofHash(i), _roofHash(i + vec2(1.0, 0.0)), u.x),
          mix(_roofHash(i + vec2(0.0, 1.0)), _roofHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float _roofFbm(vec2 p) {
        float v = 0.0, a = 0.54;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int k = 0; k < 3; k++) {
          v += a * _roofNoise(p);
          p = rot * p * 2.04 + vec2(13.1, 8.7);
          a *= 0.46;
        }
        return v;
      }`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 rp = vRoofWPos.xz;
        float fw = max(length(fwidth(rp)), 0.004);
        // 1) 非周期域扭曲大尺度柔和风化明暗呼吸（~14m-36m 跨楼连续无拼贴、零重复暗斑）
        vec2 warp = vec2(
          _roofFbm(rp * 0.042 + vec2(3.1, -5.7)),
          _roofFbm(rp * 0.042 + vec2(-8.3, 4.9))
        ) - 0.5;
        float patBroad = _roofFbm(rp * 0.036 + warp * 0.85);
        float patMed   = _roofFbm(rp * 0.095 + warp * 0.55 + vec2(19.4, -11.2));
        // 2) 中近景克制哑光矿砂微肌理与极淡防水卷材自然起伏（鸟瞰远景随 fwidth 平滑归零，绝无格纹拼贴感）
        float closeFade = 1.0 - smoothstep(0.075, 0.22, fw);
        float fineFade  = 1.0 - smoothstep(0.030, 0.11, fw);
        float gritMed   = _roofNoise(rp * 1.45 + vec2(6.3, -4.1));
        float gritFine  = _roofNoise(rp * 5.80 + vec2(-9.2, 14.6));
        // 极柔和 2.4m 宽幅卷材浅明暗律动（非生硬黑线，仅近景微现质感）
        float rollBand  = (_roofHash(vec2(floor(rp.x * 0.42), 1.7)) - 0.5) * 0.026 * closeFade;
        float shade = 1.0
          + (patBroad - 0.5) * 0.115
          + (patMed   - 0.5) * 0.068
          + (gritMed  - 0.5) * 0.045 * closeFade
          + (gritFine - 0.5) * 0.050 * fineFade
          + rollBand;
        vec3 mineralTint = mix(vec3(0.986, 0.994, 1.014), vec3(1.013, 1.004, 0.987), patMed);
        diffuseColor.rgb *= clamp(shade, 0.88, 1.13) * mineralTint;
      }`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      {
        float roofRPat = _roofFbm(vRoofWPos.xz * 0.075 + vec2(4.6, -7.2));
        roughnessFactor = clamp(roughnessFactor + (roofRPat - 0.5) * 0.09, 0.85, 0.96);
      }`
    );
};

export const CAMPUS_ROOF_TILE_GRAY_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.roofTileGray,
  roughness: 0.84,
  flatShading: true,
});

// ==================================================
// 5. 微地形同源色辅助 & 全校共享树冠占位几何
// ==================================================
const _baseLawnColor = new THREE.Color(CAMPUS_LAWN_HEX);

export function sampleCampusLawnTerrainColor(heightFrac, outColor = new THREE.Color()) {
  const shade = THREE.MathUtils.lerp(0.86, 1.10, THREE.MathUtils.clamp(heightFrac, 0, 1));
  return outColor.copy(_baseLawnColor).multiplyScalar(shade);
}

// 轻量共享占位树冠几何（各片区用于标记树位与缩放，启动时由 campus-vegetation.js 统一替换为 cozy 块面树）
let _sharedPixelCanopyGeo = null;
export function createCampusPixelCanopyGeometry() {
  if (!_sharedPixelCanopyGeo) {
    _sharedPixelCanopyGeo = new THREE.IcosahedronGeometry(1.0, 0);
    _sharedPixelCanopyGeo.computeBoundingBox();
    _sharedPixelCanopyGeo.computeBoundingSphere();
  }
  return _sharedPixelCanopyGeo;
}

// ==================================================
// 6. 校园南路北侧公建走廊（九号楼—如心楼—逸夫科学馆）统一实拍人行道系统：
// - 东西向全域对齐深浅灰交替花岗岩条纹铺装（0.64m 浅灰火烧板 + 0.26m 深炭灰窄带 = 0.90m 模数 + 横向错缝板线）
// - 人行道边缘连续「180° 半圆收头透水植草格砖 + 荷兰小透水砖行道树带」（内侧浅灰花岗岩平侧石 + 外侧明黄分节路缘石）
// ==================================================
let _southAveStripedTex = null;
let _southAveStripedMat = null;

export function createSouthAveStripedGraniteTex() {
  if (typeof document === 'undefined') return null;
  if (_southAveStripedTex) return _southAveStripedTex;

  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512; // 对应世界空间 3.60m × 3.60m（横向 4 块 0.90m 板，纵向 4 组 [0.64m 浅灰 + 0.26m 深灰] 条纹）
  const ctx = cv.getContext('2d');

  let seed = 82641;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const cycles = 4;
  const cyclePx = cv.height / cycles; // 128px = 0.90m
  const lightPx = 91;                 // ~0.64m 浅灰宽幅花岗岩
  const darkPx  = cyclePx - lightPx;  // 37px ≈ 0.26m 深炭灰窄幅花岗岩
  const cols    = 4;
  const colPx   = cv.width / cols;    // 128px = 0.90m 横向板长

  for (let r = 0; r < cycles; r++) {
    const y0 = r * cyclePx;
    // 1) 浅灰花岗岩宽带（错缝半格排布）
    const stagL = (r % 2) * (colPx * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x0 = c * colPx + stagL;
      const jit = Math.round((rnd() - 0.5) * 7);
      const bR = 197 + jit, bG = 200 + jit, bB = 204 + jit;
      ctx.fillStyle = `rgb(${bR},${bG},${bB})`;
      ctx.fillRect(x0, y0, colPx, lightPx);
      ctx.strokeStyle = 'rgba(116, 121, 128, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 1, y0 + 1, colPx - 2, lightPx - 2);
    }

    // 2) 深炭灰花岗岩窄带
    const yd = y0 + lightPx;
    const stagD = ((r + 1) % 2) * (colPx * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x0 = c * colPx + stagD;
      const jit = Math.round((rnd() - 0.5) * 6);
      const dR = 109 + jit, dG = 114 + jit, dB = 121 + jit;
      ctx.fillStyle = `rgb(${dR},${dG},${dB})`;
      ctx.fillRect(x0, yd, colPx, darkPx);
      ctx.strokeStyle = 'rgba(68, 73, 80, 0.48)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 1, yd + 1, colPx - 2, darkPx - 2);
    }

    // 深浅交界清晰石材拼缝线
    ctx.fillStyle = 'rgba(84, 89, 96, 0.52)';
    ctx.fillRect(0, yd - 1, cv.width, 2);
    ctx.fillRect(0, y0 + cyclePx - 1, cv.width, 2);
  }

  // 柔和天然火烧面花岗岩细微矿物斑点（低对比不闪烁）
  for (let i = 0; i < 2400; i++) {
    const px = rnd() * cv.width;
    const py = rnd() * cv.height;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(20,24,30,0.050)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  _southAveStripedTex = tex;
  return tex;
}

export function getSouthAveStripedGraniteMat() {
  if (_southAveStripedMat) return _southAveStripedMat;
  const tex = createSouthAveStripedGraniteTex();
  _southAveStripedMat = new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : 0xc2c5c8,
    map: tex || null,
    roughness: 0.85,
    metalness: 0.02,
  });
  return _southAveStripedMat;
}

/**
 * 将任意水平铺装网格（BoxGeometry / ExtrudeGeometry / PlaneGeometry）顶面 UV 锁定至世界米制坐标，
 * 确保九号楼、如心楼、逸夫科学馆跨巷道条纹与板缝 100% 严丝合缝共线对齐
*/
export function applyWorldTopPlanarUV(geo, meshWorldX = 0, meshWorldZ = 0, tileMeters = 3.60) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return geo;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + meshWorldX;
    const wy = pos.getY(i);
    const wz = pos.getZ(i) + meshWorldZ;
    const ny = norm ? Math.abs(norm.getY(i)) : 1;
    const nx = norm ? Math.abs(norm.getX(i)) : 0;
    if (ny > 0.5) {
      uv.setXY(i, wx / tileMeters, -wz / tileMeters);
    } else if (nx > 0.5) {
      uv.setXY(i, -wz / tileMeters, wy / tileMeters);
    } else {
      uv.setXY(i, wx / tileMeters, wy / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * 生成外观参考 3 同款「深灰井字植草格透水砖（树位与圆弧端头）+ 浅灰荷兰小透水砖（树间段）」贴图
*/
function createCurbsidePermeableBeltTex(x0, x1, beltW, treeXs = [], noseWest = true, noseEast = true) {
  if (typeof document === 'undefined') return null;
  const totalLen = Math.max(2.0, x1 - x0);
  const cw = THREE.MathUtils.clamp(Math.round(totalLen * 28), 512, 2048);
  const ch = 128;
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext('2d');

  let seed = Math.round((x0 * 37 + x1 * 91) * 10) >>> 0;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 判断沿线本地坐标 lx 是否属于「深灰植草格砖树穴垫区」
  const firstTreeX = treeXs.length > 0 ? Math.min(...treeXs) : (x0 + 2.4);
  const lastTreeX  = treeXs.length > 0 ? Math.max(...treeXs) : (x1 - 2.4);
  const isGridAt = (lx) => {
    if (noseWest && lx <= Math.max(x0 + 3.2, firstTreeX + 1.85)) return true;
    if (noseEast && lx >= Math.min(x1 - 3.2, lastTreeX - 1.85)) return true;
    for (let i = 0; i < treeXs.length; i++) {
      if (Math.abs(lx - treeXs[i]) <= 1.85) return true;
    }
    return false;
  };

  // 1) 先铺底层浅灰细密荷兰透水小方砖（0.22m × 0.11m 错缝工字铺）
  ctx.fillStyle = '#aeb2b7';
  ctx.fillRect(0, 0, cw, ch);
  const brickRows = 16; // 2.16m / 16 ≈ 0.135m
  const rowH = ch / brickRows;
  const brickW = (0.24 / totalLen) * cw;
  for (let r = 0; r < brickRows; r++) {
    const off = (r % 2) * (brickW * 0.5);
    const py = r * rowH;
    const nCols = Math.ceil(cw / brickW) + 2;
    for (let c = -1; c < nCols; c++) {
      const px = c * brickW + off;
      const v = 173 + Math.round((rnd() - 0.5) * 14);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(px + 0.8, py + 0.8, Math.max(1.5, brickW - 1.5), Math.max(1.5, rowH - 1.5));
    }
  }
  ctx.strokeStyle = 'rgba(84, 88, 94, 0.55)';
  ctx.lineWidth = 1.1;
  for (let r = 1; r < brickRows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * rowH); ctx.lineTo(cw, r * rowH); ctx.stroke();
  }

  // 2) 在树穴与圆弧端头区覆盖外观参考 3「深中灰混凝土井字植草格透水砖 + 凹孔泥沙基质」
  const stepMeters = 0.21; // 每格孔距约 21cm
  const cellW = (stepMeters / totalLen) * cw;
  const gridRows = 10;     // 2.16m / 10 ≈ 21.6cm 方孔
  const cellH = ch / gridRows;
  const totalCellsX = Math.ceil(cw / cellW);

  for (let gx = 0; gx < totalCellsX; gx++) {
    const px = gx * cellW;
    const lx = x0 + ((px + cellW * 0.5) / cw) * totalLen;
    if (!isGridAt(lx)) continue;

    // 混凝土植草格筋板底色
    const ribV = 114 + Math.round((rnd() - 0.5) * 10);
    ctx.fillStyle = `rgb(${ribV},${ribV + 1},${ribV + 2})`;
    ctx.fillRect(px, 0, cellW + 0.8, ch);

    // 肋板网格分缝与凹陷泥土方孔
    for (let gy = 0; gy < gridRows; gy++) {
      const py = gy * cellH;
      // 阳面微亮混凝土筋棱
      ctx.fillStyle = 'rgba(205, 208, 212, 0.22)';
      ctx.fillRect(px + 0.6, py + 0.6, Math.max(1.2, cellW - 1.2), 1.4);
      // 凹孔内深灰褐透水砂土填料
      const holePadX = Math.max(1.1, cellW * 0.24);
      const holePadY = Math.max(1.6, cellH * 0.25);
      const sV = 66 + Math.round((rnd() - 0.5) * 10);
      ctx.fillStyle = `rgb(${sV + 3},${sV + 1},${sV - 3})`;
      ctx.fillRect(px + holePadX, py + holePadY, Math.max(1.4, cellW - holePadX * 2), Math.max(2.0, cellH - holePadY * 2));

      // 零星秋日法桐小落叶点缀（低频自然）
      if (rnd() < 0.045) {
        ctx.fillStyle = rnd() > 0.4 ? '#b68944' : '#9c6e34';
        ctx.fillRect(px + holePadX * 0.9, py + holePadY * 0.9, Math.max(2.0, cellW * 0.36), Math.max(2.2, cellH * 0.32));
      }
    }

    // 若左右相邻切换至浅灰小方砖，画一道利落的花岗岩收边横缝条
    const prevLx = x0 + ((px - cellW * 0.5) / cw) * totalLen;
    const nextLx = x0 + ((px + cellW * 1.5) / cw) * totalLen;
    if ((px > 2 && !isGridAt(prevLx)) || (px + cellW < cw - 2 && !isGridAt(nextLx))) {
      ctx.fillStyle = '#8b8f94';
      ctx.fillRect(px, 0, Math.max(2.0, cellW * 0.35), ch);
    }
  }

  // 树干根部微暗接触环影（让法桐树干自然长在植草格砖里，零漂浮感）
  for (const tx of treeXs) {
    const cx = ((tx - x0) / totalLen) * cw;
    const cy = ch * 0.5;
    const rPx = Math.max(4, (0.48 / totalLen) * cw);
    const rg = ctx.createRadialGradient(cx, cy, rPx * 0.2, cx, cy, rPx * 1.35);
    rg.addColorStop(0.0, 'rgba(38, 34, 28, 0.55)');
    rg.addColorStop(0.6, 'rgba(48, 45, 40, 0.24)');
    rg.addColorStop(1.0, 'rgba(48, 45, 40, 0.0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rPx * 1.35, ch * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 16;
  return tex;
}

/**
 * 构建校园南路北侧人行道边缘「连续行道树透水植草格砖+小透水砖铺装带 + 180° 圆弧端头（内侧浅灰花岗岩平侧石 + 外侧分节明黄路缘石）」
*/
export function buildCurbsidePermeableTreeBelt({
  x0,
  x1,
  zRoad,
  beltW = 2.16,
  noseWest = true,
  noseEast = true,
  treeXs = [],
  baseY = 0.08,
  yellowCurbTopY = 0.178,
}) {
  const grp = new THREE.Group();
  grp.name = 'Curbside_Permeable_TreeBelt';

  const R = beltW * 0.5; // 1.08m 标准 180° 半圆收头半径
  const zInner = zRoad - beltW;
  const zMid = zRoad - R;
  const xStart = noseWest ? (x0 + R) : x0;
  const xEnd   = noseEast ? (x1 - R) : x1;
  const arcSegs = 12;

  // 1) 胶囊形/圆弧收头透水铺装垫面（顶面 baseY + 0.006，高于条纹步道 6mm 零 Z-fighting）
  const sh = new THREE.Shape();
  sh.moveTo(xStart, -zInner);
  sh.lineTo(xEnd, -zInner);
  if (noseEast) {
    // 东端 180° 半圆：从北侧 (xEnd, zInner) 顺时针绕东顶点 (x1, zMid) 至南侧 (xEnd, zRoad)
    for (let i = 1; i <= arcSegs; i++) {
      const a = (Math.PI * 0.5) - (i / arcSegs) * Math.PI; // +pi/2 -> -pi/2
      const px = xEnd + Math.cos(a) * R;
      const pz = zMid - Math.sin(a) * R;
      sh.lineTo(px, -pz);
    }
  } else {
    sh.lineTo(x1, -zRoad);
  }
  sh.lineTo(xStart, -zRoad);
  if (noseWest) {
    // 西端 180° 半圆：从南侧 (xStart, zRoad) 绕西顶点 (x0, zMid) 至北侧 (xStart, zInner)
    for (let i = 1; i <= arcSegs; i++) {
      const a = (-Math.PI * 0.5) - (i / arcSegs) * Math.PI; // -pi/2 -> -3pi/2
      const px = xStart + Math.cos(a) * R;
      const pz = zMid - Math.sin(a) * R;
      sh.lineTo(px, -pz);
    }
  } else {
    sh.lineTo(x0, -zInner);
  }
  sh.closePath();

  const padDepth = Math.max(0.04, (baseY + 0.022) - 0.01);
  const padGeo = new THREE.ExtrudeGeometry(sh, { depth: padDepth, bevelEnabled: false });
  padGeo.rotateX(-Math.PI * 0.5);
  {
    const pos = padGeo.attributes.position;
    const uv = padGeo.attributes.uv;
    const spanX = Math.max(1.0, x1 - x0);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - x0) / spanX;
      const v = (pos.getZ(i) - zInner) / beltW;
      uv.setXY(i, THREE.MathUtils.clamp(u, 0, 1), THREE.MathUtils.clamp(v, 0, 1));
    }
    uv.needsUpdate = true;
  }
  const beltTex = createCurbsidePermeableBeltTex(x0, x1, beltW, treeXs, noseWest, noseEast);
  const beltMat = new THREE.MeshStandardMaterial({
    color: beltTex ? 0xffffff : 0x808488,
    map: beltTex || null,
    roughness: 0.90,
    metalness: 0.02,
  });
  const padMesh = new THREE.Mesh(padGeo, beltMat);
  padMesh.position.y = 0.01;
  padMesh.receiveShadow = true;
  grp.add(padMesh);

  // 2) 分节路缘石收集：内侧浅灰花岗岩侧平石 + 圆弧北半灰石 / 圆弧南半明黄石 + 外侧分节明黄路缘石
  const graySegs = [];
  const yellowSegs = [];
  const grayTopY = baseY + 0.034;
  const grayH = grayTopY - 0.008;
  const grayYC = 0.008 + grayH * 0.5;
  const yelH = yellowCurbTopY - 0.005;
  const yelYC = 0.005 + yelH * 0.5;

  const pushSlicedStraight = (arr, xa, xb, zc, yc, h, thick, blockLen = 0.72, gap = 0.022) => {
    const total = xb - xa;
    if (total <= 0.08) return;
    const n = Math.max(1, Math.round(total / blockLen));
    const step = total / n;
    for (let i = 0; i < n; i++) {
      const segW = Math.max(0.08, step - gap);
      arr.push({ x: xa + (i + 0.5) * step, y: yc, z: zc, sx: segW, sy: h, sz: thick, rotY: 0 });
    }
  };

  // 内侧直线浅灰花岗岩平缘石（z = zInner）
  pushSlicedStraight(graySegs, xStart, xEnd, zInner, grayYC, grayH, 0.17, 0.76, 0.018);
  // 外侧直线明黄分节路缘石（z = zRoad）+ 底层深灰砂浆暗缝衬条防漏光
  pushSlicedStraight(yellowSegs, xStart, xEnd, zRoad, yelYC, yelH, 0.25, 0.68, 0.024);
  if (xEnd - xStart > 0.5) {
    const mortarStrip = new THREE.Mesh(
      new THREE.BoxGeometry(xEnd - xStart, yelH - 0.02, 0.21),
      CAMPUS_WALL_CHARCOAL_MAT
    );
    mortarStrip.position.set((xStart + xEnd) * 0.5, yelYC - 0.008, zRoad);
    grp.add(mortarStrip);
  }

  // 西端收头缘石
  if (noseWest) {
    const nNose = 9;
    for (let i = 0; i < nNose; i++) {
      // a 从 +pi/2 (北侧 zInner) -> +pi (西顶点) -> +3pi/2 (南侧 zRoad)
      const a0 = Math.PI * 0.5 + (i / nNose) * Math.PI;
      const a1 = Math.PI * 0.5 + ((i + 1) / nNose) * Math.PI;
      const ax = xStart + Math.cos(a0) * R, az = zMid - Math.sin(a0) * R;
      const bx = xStart + Math.cos(a1) * R, bz = zMid - Math.sin(a1) * R;
      const len = Math.max(0.10, Math.hypot(bx - ax, bz - az) - 0.020);
      const rotY = -Math.atan2(bz - az, bx - ax);
      if (i < 4) {
        graySegs.push({ x: (ax + bx) * 0.5, y: grayYC, z: (az + bz) * 0.5, sx: len, sy: grayH, sz: 0.18, rotY });
      } else {
        yellowSegs.push({ x: (ax + bx) * 0.5, y: yelYC, z: (az + bz) * 0.5, sx: len, sy: yelH, sz: 0.25, rotY });
      }
    }
  } else {
    // 西端平接路口圆弧时，补一道干净内收灰花岗岩端石
    graySegs.push({ x: x0 + 0.08, y: grayYC, z: zMid - 0.06, sx: 0.17, sy: grayH, sz: beltW - 0.26, rotY: 0 });
  }

  // 东端对称 180° 圆弧收头缘石
  if (noseEast) {
    const nNose = 9;
    for (let i = 0; i < nNose; i++) {
      // a 从 +pi/2 (北侧 zInner) -> 0 (东顶点) -> -pi/2 (南侧 zRoad)
      const a0 = Math.PI * 0.5 - (i / nNose) * Math.PI;
      const a1 = Math.PI * 0.5 - ((i + 1) / nNose) * Math.PI;
      const ax = xEnd + Math.cos(a0) * R, az = zMid - Math.sin(a0) * R;
      const bx = xEnd + Math.cos(a1) * R, bz = zMid - Math.sin(a1) * R;
      const len = Math.max(0.10, Math.hypot(bx - ax, bz - az) - 0.020);
      const rotY = -Math.atan2(bz - az, bx - ax);
      if (i < 4) {
        graySegs.push({ x: (ax + bx) * 0.5, y: grayYC, z: (az + bz) * 0.5, sx: len, sy: grayH, sz: 0.18, rotY });
      } else {
        yellowSegs.push({ x: (ax + bx) * 0.5, y: yelYC, z: (az + bz) * 0.5, sx: len, sy: yelH, sz: 0.25, rotY });
      }
    }
  } else {
    graySegs.push({ x: x1 - 0.08, y: grayYC, z: zMid - 0.06, sx: 0.17, sy: grayH, sz: beltW - 0.26, rotY: 0 });
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  if (graySegs.length) {
    const gInst = new THREE.InstancedMesh(unitBox, CAMPUS_CURB_GRAY_MAT, graySegs.length);
    gInst.receiveShadow = true;
    graySegs.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.sx, s.sy, s.sz);
      dummy.updateMatrix();
      gInst.setMatrixAt(idx, dummy.matrix);
    });
    gInst.instanceMatrix.needsUpdate = true;
    grp.add(gInst);
  }
  if (yellowSegs.length) {
    const yInst = new THREE.InstancedMesh(unitBox, CAMPUS_CURB_YELLOW_MAT, yellowSegs.length);
    yInst.receiveShadow = true;
    yellowSegs.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.sx, s.sy, s.sz);
      dummy.updateMatrix();
      yInst.setMatrixAt(idx, dummy.matrix);
    });
    yInst.instanceMatrix.needsUpdate = true;
    grp.add(yInst);
  }

  return grp;
}

// ==================================================
// 7. 学院路精细铺装纯 CPU DataTexture 材质库（v17.0 抗闪烁/防黑图升级版）
// - 全部采用纯 CPU Uint8Array THREE.DataTexture（不依赖 Canvas2D，彻底防 ANGLE/Safari 黑图）
// - 强制 flipY = true, generateMipmaps = true, LinearMipmapLinearFilter, anisotropy = 8
// - 柔和低频低对比砖缝与天然花岗岩矿物肌理，兼顾近景建筑级质感与远景零摩尔纹零闪烁
// ==================================================
function _xylMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _xylClamp8(v) {
  return v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
}

/**
 * 通用纯 CPU THREE.DataTexture 构建器（自动配置 SRGBColorSpace、三线性 Mipmap、flipY 与 8x 各向异性）
 */
export function createXylDataTexture(width, height, painterFn, opts = {}) {
  const data = new Uint8Array(width * height * 4);
  painterFn(data, width, height);
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 将程序化无文字 Canvas2D 立即拷贝为纯 CPU THREE.DataTexture 并释放 Canvas2D 显存（防 ANGLE/Safari 回收黑图、显著瘦身显存）
 */
export function canvasToXylDataTexture(canvas, opts = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const pixels = new Uint8Array(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength).slice();
  canvas.width = 0;
  canvas.height = 0;

  const tex = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat);
  const repeat = opts.repeat ?? false;
  tex.wrapS = opts.wrapS ?? (repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping);
  tex.wrapT = opts.wrapT ?? (repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping);
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = true;
  tex.anisotropy = opts.anisotropy ?? 8;
  const srgb = opts.srgb ?? true;
  if (srgb && 'SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  else if (!srgb && 'NoColorSpace' in THREE) tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function _xylPixelHash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 7.1 学院路核心广场浅暖灰花岗岩大板贴图（3.2m 模数 = 4×4 错缝火烧面花岗岩板，柔和低对比板缝）
export function createXylPlazaGraniteTex() {
  return createXylDataTexture(256, 256, (data, W, H) => {
    const N = 4;
    const cell = W / N; // 64px per 0.80m slab
    const cellTones = new Float32Array(N * N * 2);
    const rnd = _xylMulberry32(20261206);
    for (let i = 0; i < N * N; i++) {
      cellTones[i * 2]     = (rnd() - 0.5) * 12.0; // 明暗微差
      cellTones[i * 2 + 1] = (rnd() - 0.5) * 4.5;  // 冷暖微偏
    }
    for (let y = 0; y < H; y++) {
      const row = (y / cell) | 0;
      const ly = y - row * cell;
      const stagger = (row & 1) ? (cell >> 1) : 0;
      for (let x = 0; x < W; x++) {
        const sx = (x + stagger) % W;
        const col = (sx / cell) | 0;
        const lx = sx - col * cell;
        const ci = (row * N + col) * 2;
        const dv = cellTones[ci];
        const dw = cellTones[ci + 1];

        // 低频柔和花岗岩矿物云斑（2px 块状采样平滑过渡，绝不起高频噪点）
        const nCoarse = _xylPixelHash(x >> 2, y >> 2, 11) - 0.5;
        const nFine   = _xylPixelHash(x >> 1, y >> 1, 29) - 0.5;
        const grain   = nCoarse * 5.2 + nFine * 3.0;

        // 极柔和低对比板缝与微倒角（避免鸟瞰脏格感与斜视闪烁）
        const dEdge = Math.min(lx, cell - 1 - lx, ly, cell - 1 - ly);
        let seam = 0;
        if (dEdge === 0) seam = -10;
        else if (dEdge === 1) seam = -4;
        else if (lx === 2 || ly === 2) seam = 2.5;
        else if (lx === cell - 3 || ly === cell - 3) seam = -2.0;

        const r = 216 + dv + dw + grain + seam;
        const g = 212 + dv + grain + seam;
        const b = 202 + dv - dw * 0.7 + grain + seam;
        const idx = (y * W + x) * 4;
        data[idx]     = _xylClamp8(r);
        data[idx + 1] = _xylClamp8(g);
        data[idx + 2] = _xylClamp8(b);
        data[idx + 3] = 255;
      }
    }
  });
}

// 7.2 学院路广场花岗岩镶边带贴图（variant: 'dark' 深灰玄武/芝麻黑花岗岩 | 'warmRed' 暖红花岗岩饰带）
export function createXylGraniteBandTex(variant = 'dark') {
  const isRed = variant === 'warmRed';
  return createXylDataTexture(256, 256, (data, W, H) => {
    const cols = 4, rows = 4;
    const cw = W / cols, ch = H / rows;
    const rnd = _xylMulberry32(isRed ? 771206 : 331206);
    const tones = new Float32Array(cols * rows * 2);
    for (let i = 0; i < cols * rows; i++) {
      tones[i * 2]     = (rnd() - 0.5) * 11.0;
      tones[i * 2 + 1] = (rnd() - 0.5) * 4.0;
    }
    const baseR = isRed ? 178 : 150;
    const baseG = isRed ? 132 : 151;
    const baseB = isRed ? 118 : 150;
    for (let y = 0; y < H; y++) {
      const rIdx = (y / ch) | 0;
      const ly = y - rIdx * ch;
      const off = (rIdx & 1) ? (cw >> 1) : 0;
      for (let x = 0; x < W; x++) {
        const sx = (x + off) % W;
        const cIdx = (sx / cw) | 0;
        const lx = sx - cIdx * cw;
        const ti = (rIdx * cols + cIdx) * 2;
        const dv = tones[ti];
        const dw = tones[ti + 1];
        const grain = (_xylPixelHash(x >> 2, y >> 2, isRed ? 53 : 41) - 0.5) * 5.0
          + (_xylPixelHash(x >> 1, y >> 1, isRed ? 71 : 61) - 0.5) * 2.8;

        const dEdge = Math.min(lx, cw - 1 - lx, ly, ch - 1 - ly);
        let seam = 0;
        if (dEdge === 0) seam = -9;
        else if (dEdge === 1) seam = -4;
        else if (lx === 2 || ly === 2) seam = 2.2;

        const idx = (y * W + x) * 4;
        data[idx]     = _xylClamp8(baseR + dv + dw + grain + seam);
        data[idx + 1] = _xylClamp8(baseG + dv + grain + seam);
        data[idx + 2] = _xylClamp8(baseB + dv - dw * 0.6 + grain + seam);
        data[idx + 3] = 255;
      }
    }
  });
}

// 7.3 学院路标准工字错缝透水人行道砖贴图（2.4m 模数 = 8 列 × 16 行约 30cm×15cm 温润灰透水砖，柔和低频零摩尔纹）
export function createXylSidewalkPaverTex() {
  return createXylDataTexture(256, 256, (data, W, H) => {
    const cols = 8;  // 32px ≈ 0.30m
    const rows = 16; // 16px ≈ 0.15m
    const cw = W / cols;
    const ch = H / rows;
    const rnd = _xylMulberry32(991206);
    const brickV = new Float32Array(cols * rows * 2);
    for (let i = 0; i < cols * rows; i++) {
      brickV[i * 2]     = (rnd() - 0.5) * 13.0;
      brickV[i * 2 + 1] = (rnd() - 0.5) * 5.0;
    }
    for (let y = 0; y < H; y++) {
      const rIdx = (y / ch) | 0;
      const ly = y - rIdx * ch;
      const off = (rIdx & 1) ? (cw >> 1) : 0;
      for (let x = 0; x < W; x++) {
        const sx = (x + off) % W;
        const cIdx = (sx / cw) | 0;
        const lx = sx - cIdx * cw;
        const bi = (rIdx * cols + cIdx) * 2;
        const dv = brickV[bi];
        const dw = brickV[bi + 1];

        const grain = (_xylPixelHash(x >> 1, y >> 1, 83) - 0.5) * 5.0;
        const dEdge = Math.min(lx, cw - 1 - lx, ly, ch - 1 - ly);
        let seam = 0;
        if (dEdge === 0) seam = -20;
        else if (dEdge === 1 && (lx === 1 || ly === 1)) seam = 3.5;
        else if (dEdge === 1) seam = -6;

        const idx = (y * W + x) * 4;
        data[idx]     = _xylClamp8(184 + dv + dw + grain + seam);
        data[idx + 1] = _xylClamp8(182 + dv + grain + seam);
        data[idx + 2] = _xylClamp8(175 + dv - dw * 0.7 + grain + seam);
        data[idx + 3] = 255;
      }
    }
  });
}

// 7.4 路口过街石材导流垫石与无障碍缓坡提示石砖贴图（1.6m 模数，浅暖米灰花岗岩微条纹防滑石板）
export function createXylCrossingPadTex() {
  return createXylDataTexture(256, 256, (data, W, H) => {
    const cell = 64; // 4×4 块 40cm×40cm 导流垫石
    const rnd = _xylMulberry32(451206);
    const tones = new Float32Array(16);
    for (let i = 0; i < 16; i++) tones[i] = (rnd() - 0.5) * 9.0;
    for (let y = 0; y < H; y++) {
      const r = (y / cell) | 0;
      const ly = y - r * cell;
      for (let x = 0; x < W; x++) {
        const c = (x / cell) | 0;
        const lx = x - c * cell;
        const dv = tones[r * 4 + c];
        const grain = (_xylPixelHash(x >> 2, y >> 2, 97) - 0.5) * 4.5;
        const dEdge = Math.min(lx, cell - 1 - lx, ly, cell - 1 - ly);

        // 柔和宽幅导流防滑浅沟（每 16px 一道，低对比不闪）
        let groove = 0;
        if (dEdge >= 5) {
          const band = (ly % 16);
          if (band === 6 || band === 7) groove = -8;
          else if (band === 5) groove = 3;
        }
        let seam = 0;
        if (dEdge === 0) seam = -20;
        else if (dEdge === 1) seam = -9;
        else if (lx === 2 || ly === 2) seam = 4;

        const idx = (y * W + x) * 4;
        data[idx]     = _xylClamp8(212 + dv + grain + groove + seam);
        data[idx + 1] = _xylClamp8(207 + dv + grain + groove + seam);
        data[idx + 2] = _xylClamp8(195 + dv + grain + groove + seam);
        data[idx + 3] = 255;
      }
    }
  });
}

const _xylPlazaGraniteTex = createXylPlazaGraniteTex();
const _xylPlazaDarkBandTex = createXylGraniteBandTex('dark');
const _xylPlazaWarmRedBandTex = createXylGraniteBandTex('warmRed');
const _xylSidewalkPaverTex = createXylSidewalkPaverTex();
const _xylCrossingPadTex = createXylCrossingPadTex();

export const XYL_PLAZA_GRANITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _xylPlazaGraniteTex,
  roughness: 0.85,
  metalness: 0.0,
});

export const XYL_PLAZA_DARK_BAND_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _xylPlazaDarkBandTex,
  roughness: 0.84,
  metalness: 0.02,
});

export const XYL_PLAZA_WARM_RED_BAND_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _xylPlazaWarmRedBandTex,
  roughness: 0.85,
  metalness: 0.01,
});

export const XYL_SIDEWALK_PAVER_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _xylSidewalkPaverTex,
  roughness: 0.88,
  metalness: 0.0,
});

export const XYL_CROSSING_PAD_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _xylCrossingPadTex,
  roughness: 0.83,
  metalness: 0.0,
});

// 抗闪烁标线共享材质（带 polygonOffset，杜绝贴地薄标线斜视角共面闪烁）
export const XYL_ROAD_MARKING_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf0f3f7,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
applyUltraRoadMarkingWear(XYL_ROAD_MARKING_WHITE_MAT, 'xyl_road_white_ultra_v1');

export const XYL_ROAD_MARKING_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xf2bf2e,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
applyUltraRoadMarkingWear(XYL_ROAD_MARKING_YELLOW_MAT, 'xyl_road_yellow_ultra_v1');

/**
 * 构建带世界米制顶面/侧面 UV 对齐的铺装盒体几何（避免不同尺寸人行道/广场拉伸失真）
 */
export function createWorldUVBoxGeo(w, h, d, wx = 0, wz = 0, tileMeters = 3.2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  return applyWorldTopPlanarUV(geo, wx, wz, tileMeters);
}

/**
 * 构建水平 XZ 平面并自动按世界米制锁定 UV 的铺装网格几何（零旋转二次变换误差）
 */
export function createWorldUVPlaneGeo(w, d, wx = 0, wz = 0, tileMeters = 3.2) {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI * 0.5);
  return applyWorldTopPlanarUV(geo, wx, wz, tileMeters);
}

/**
 * 构建中空矩形花岗岩镶边框（外宽 outerW × outerD，框厚 rimW，高度 h，底面 y = baseY），
 * 四边无重叠拼接、中间严格挖空（用于树池石框、雕塑/碑座双框镶边与入口迎宾石毯外框，零 Z-fighting）
 */
export function createHollowStoneFrameMesh(cx, cz, outerW, outerD, rimW, h, baseY, mat, tileMeters = 2.4) {
  const hw = outerW * 0.5, hd = outerD * 0.5;
  const iw = Math.max(0.05, hw - rimW);
  const id = Math.max(0.05, hd - rimW);
  const sh = new THREE.Shape();
  sh.moveTo(-hw, -hd);
  sh.lineTo( hw, -hd);
  sh.lineTo( hw,  hd);
  sh.lineTo(-hw,  hd);
  sh.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-iw, -id);
  hole.lineTo(-iw,  id);
  hole.lineTo( iw,  id);
  hole.lineTo( iw, -id);
  hole.closePath();
  sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI * 0.5);
  applyWorldTopPlanarUV(geo, cx, cz, tileMeters);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, baseY, cz);
  mesh.receiveShadow = true;
  return mesh;
}
