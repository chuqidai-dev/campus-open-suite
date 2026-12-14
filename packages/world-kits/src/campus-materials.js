import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 开源虚拟校园 · 全校统一共享材质与调色板库（v16.3 像素化风格友好版）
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
  lawn:         0x78b446, // 暖阳清新草坪
  asphalt:      0x464d56, // 统一深灰蓝沥青路
  sidewalk:     0xb8b6ae, // 统一温润灰砖人行道
  plazaStone:   0xd9d4c7, // 统一浅米花岗岩广场石板
  redBrick:     0xb56b5a, // 统一暖红砖广场/步道
  curbGray:     0xc2c1ba, // 标准灰花岗岩路缘石
  curbYellow:   0xebaf1c, // 校园标志亮黄路缘石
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

// 暖阳像素马赛克草坪世界坐标贴图（32×32 块 = 9.6m×9.6m，单块 0.30m×0.30m 与方砖/体素灌木同比例；
// 预烘焙 512×512 硬件三线性 Mipmap + 8× 各向异性，近景方块硬朗清爽、远景与斜视零摩尔纹零闪烁）
function _createCampusLawnMosaicTex() {
  if (typeof document === 'undefined') return null;
  const GRID = 32;
  const CELL = 16; // 每块 16×16 texel，LinearFilter 下近景边缘极利落且兼容硬件 Mipmap 抗闪烁
  const S = GRID * CELL;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // 1. 基底：与 CAMPUS_PALETTE.lawn (#78b446) 严格一致
  ctx.fillStyle = '#78b446';
  ctx.fillRect(0, 0, S, S);

  let seed = 20261203;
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

  // 2. 克制稀疏的像素色块点缀（保留约 85% 干净基底草坪，仅零星错落少量 1×1 / 1×2 小色块，清爽不杂乱）
  const shapes = [
    [[0, 0]],
    [[0, 0]],
    [[0, 0], [1, 0]],
    [[0, 0], [0, 1]],
  ];
  // 2a. 少量柔暗翠绿草块点缀
  const darkCols = ['#6aa842', '#64a13f', '#66a64c'];
  for (let i = 0; i < 14; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sh = shapes[Math.floor(rnd() * shapes.length)];
    const col = darkCols[Math.floor(rnd() * darkCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  // 2b. 少量向阳浅青柠草块点缀
  const lightCols = ['#87c24b', '#90ca52', '#82bd49'];
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sh = shapes[Math.floor(rnd() * shapes.length)];
    const col = lightCols[Math.floor(rnd() * lightCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  // 2c. 极少量半格草芽与零星淡黄小花点
  const tuftCols = ['#5e9a3d', '#94cc56'];
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sx = gx * CELL + (rnd() > 0.5 ? 0 : CELL / 2);
    const sy = gy * CELL + (rnd() > 0.5 ? 0 : CELL / 2);
    ctx.fillStyle = tuftCols[Math.floor(rnd() * tuftCols.length)];
    ctx.fillRect(sx, sy, CELL / 2, CELL / 2);
  }
  const flowerCols = ['#e5e796', '#d8ef9f'];
  for (let i = 0; i < 5; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    ctx.fillStyle = flowerCols[Math.floor(rnd() * flowerCols.length)];
    ctx.fillRect(gx * CELL + 4, gy * CELL + 4, 8, 8);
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
  CAMPUS_LAWN_MAT.customProgramCacheKey = () => 'campus_lawn_mosaic_v1';
  CAMPUS_LAWN_MAT.onBeforeCompile = (shader) => {
    shader.uniforms.uLawnMosaicTex = { value: _campusLawnMosaicTex };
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
        varying vec3 vLawnWPos;`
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
      );
  };
}

export const CAMPUS_ASPHALT_MAT = new THREE.MeshStandardMaterial({
  color: CAMPUS_PALETTE.asphalt,
  roughness: 0.89,
  metalness: 0.0,
});
// 禁止静态顶点色合批剥离自定义着色器（仍按同材质 uuid 合批，零 DrawCall 退化，且保留全校世界坐标沥青质感）
CAMPUS_ASPHALT_MAT.userData._noVColBake = true;
// 全校统一世界坐标程序化沥青质感着色器（克制柔和的哑光风化肌理 + 细腻低对比骨料微粒，与全校清新低模/像素画风自然融合；按世界 XZ 采样，跨路口零接缝、fwidth 自动抗锯齿零闪烁）
CAMPUS_ASPHALT_MAT.customProgramCacheKey = () => 'campus_asphalt_world_v3';
CAMPUS_ASPHALT_MAT.onBeforeCompile = (shader) => {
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
        vec3 mineralTint = mix(vec3(0.985, 0.994, 1.014), vec3(1.015, 1.005, 0.986), patMed);
        diffuseColor.rgb *= clamp(shade, 0.84, 1.18) * mineralTint;
      }`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      {
        float asphRPat = _asphFbm(vAsphWPos.xz * 0.17 + vec2(5.2, -3.8));
        roughnessFactor = clamp(roughnessFactor + (asphRPat - 0.5) * 0.12, 0.81, 0.95);
      }`
    );
};

export const CAMPUS_ROAD_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf0f3f7,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

export const CAMPUS_ROAD_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xf2bf2e,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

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

export const CAMPUS_HEDGE_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.90,
  metalness: 0.0,
  shadowSide: THREE.DoubleSide,
});
if (_campusHedgeMosaicTex) {
  CAMPUS_HEDGE_MAT.userData._noVColBake = true;
  CAMPUS_HEDGE_MAT.userData._watercolorFoliage = true;
  CAMPUS_HEDGE_MAT.customProgramCacheKey = () => 'campus_hedge_watercolor_v1';
  CAMPUS_HEDGE_MAT.onBeforeCompile = (shader) => {
    shader.uniforms.uHedgeMosaicTex = { value: _campusHedgeMosaicTex };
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
        varying vec3 vHedgeWPos;
        varying vec3 vHedgeWNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 hn = normalize(vHedgeWNorm);
          vec3 ha = abs(hn);
          vec2 huv = (ha.y > 0.65)
            ? vHedgeWPos.xz
            : ((ha.x > ha.z) ? vHedgeWPos.zy : vHedgeWPos.xy);
          float hfw = max(length(fwidth(huv)), 0.004);
          vec3 leafTex = texture2D(uHedgeMosaicTex, huv * 0.24).rgb;
          float texFade = 1.0 - smoothstep(0.45, 1.40, hfw);
          vec3 baseLeaf = mix(vec3(0.32, 0.56, 0.29), leafTex, texFade * 0.96);
          // 植物特色水彩暖冷三阶染色：顶面/受光偏暖青柠黄绿，背阴与侧面底部渐变浸润冷青蓝影
          float sunDot = clamp(dot(hn, normalize(vec3(0.55, 0.88, 0.38))) * 0.5 + 0.5, 0.0, 1.0);
          float topMask = smoothstep(0.20, 0.85, hn.y);
          float heightGrad = smoothstep(0.10, 0.90, fract(vHedgeWPos.y * 0.55) * 0.45 + topMask * 0.72);
          vec3 warmCrown = baseLeaf * vec3(1.12, 1.10, 0.86) + vec3(0.02, 0.03, 0.0);
          vec3 coolShadow = baseLeaf * vec3(0.58, 0.80, 0.98) + vec3(0.0, 0.02, 0.05);
          float dyeT = clamp(sunDot * 0.50 + topMask * 0.38 + heightGrad * 0.14, 0.0, 1.0);
          vec3 dyed = mix(coolShadow, mix(baseLeaf, warmCrown, smoothstep(0.52, 0.94, dyeT)), smoothstep(0.14, 0.60, dyeT));
          diffuseColor.rgb = dyed;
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
 * 生成实拍图 3 同款「深灰井字植草格透水砖（树位与圆弧端头）+ 浅灰荷兰小透水砖（树间段）」贴图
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

  // 2) 在树穴与圆弧端头区覆盖实拍图 3「深中灰混凝土井字植草格透水砖 + 凹孔泥沙基质」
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

export const XYL_ROAD_MARKING_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xf2bf2e,
  roughness: 0.76,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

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
