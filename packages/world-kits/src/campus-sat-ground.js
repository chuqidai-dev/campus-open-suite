/**
 * campus-sat-ground.js —— 全校区通用「卫星真北底图驱动 · 1m 像素风地表遮罩」材质与世界 planar UV 工具
 *
 * 设计目标：
 *   1. 纯 CPU THREE.DataTexture（0.5m/px，免疫 Chrome ANGLE / Safari 黑图，零外部图片依赖，1 DrawCall，零共面闪烁）
 *      把 <campus>-sat-foliage.js 提取的 1m 精度「开阔草坪 / 林下绿地 / 硬质铺装」精准映射到大地形与双岛顶面；
 *   2. 彻底告别「用几块超大 addBox(MAT.plazaBase) 粗暴覆盖小区与公寓区」的失真做法，让白马湖和院、
 *      东半岛公寓庭院与滨水绿带 1:1 严合卫星真实范围，同时保留暖阳像素风手绘质感（绝不糊成模糊航拍照片！）；
 *   3. 材质挂载 userData._satBiomeMap 供 landscape-diff 与 road-xray 逐格 1:1 真值采样。
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_LAWN_HEX } from './campus-materials.js';

// 纯 CPU 合成与 CAMPUS_LAWN_MAT 100% 同源、同相位（32×32 块 = 9.6m×9.6m，单块 0.30m×0.30m）的暖阳像素点 + 黄白小花点草坪贴图，
// 供全校所有启用卫星底图的校区自动继承统一草地质感，与 3D CAMPUS_LAWN_MAT 0.00m 无缝融合零色差！
let _sharedSatLawnMosaicTex = null;
function getSharedSatLawnMosaicTex() {
  if (_sharedSatLawnMosaicTex) return _sharedSatLawnMosaicTex;
  const GRID = 32;
  const CELL = 16;
  const S = GRID * CELL;
  const pixels = new Uint8Array(S * S * 4);
  const fillRect = (x0, y0, w, h, hex) => {
    const r = (hex >> 16) & 255;
    const g = (hex >> 8) & 255;
    const b = hex & 255;
    const xEnd = Math.min(S, x0 + w);
    const yEnd = Math.min(S, y0 + h);
    for (let y = Math.max(0, y0); y < yEnd; y++) {
      const row = y * S;
      for (let x = Math.max(0, x0); x < xEnd; x++) {
        const o = (row + x) * 4;
        pixels[o] = r;
        pixels[o + 1] = g;
        pixels[o + 2] = b;
        pixels[o + 3] = 255;
      }
    }
  };
  fillRect(0, 0, S, S, CAMPUS_LAWN_HEX);

  let seed = 20261203;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const setCell = (gx, gy, hex) => {
    const x = ((gx % GRID) + GRID) % GRID;
    const y = ((gy % GRID) + GRID) % GRID;
    fillRect(x * CELL, y * CELL, CELL, CELL, hex);
  };
  const shapes = [
    [[0, 0]],
    [[0, 0]],
    [[0, 0], [1, 0]],
    [[0, 0], [0, 1]],
  ];
  const darkCols = [0x6aa842, 0x64a13f, 0x66a64c];
  for (let i = 0; i < 14; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sh = shapes[Math.floor(rnd() * shapes.length)];
    const col = darkCols[Math.floor(rnd() * darkCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  const lightCols = [0x87c24b, 0x90ca52, 0x82bd49];
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sh = shapes[Math.floor(rnd() * shapes.length)];
    const col = lightCols[Math.floor(rnd() * lightCols.length)];
    for (const [dx, dy] of sh) setCell(gx + dx, gy + dy, col);
  }
  const tuftCols = [0x5e9a3d, 0x94cc56];
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    const sx = gx * CELL + (rnd() > 0.5 ? 0 : CELL / 2);
    const sy = gy * CELL + (rnd() > 0.5 ? 0 : CELL / 2);
    fillRect(sx, sy, CELL / 2, CELL / 2, tuftCols[Math.floor(rnd() * tuftCols.length)]);
  }
  const flowerCols = [0xe5e796, 0xd8ef9f];
  for (let i = 0; i < 5; i++) {
    const gx = Math.floor(rnd() * GRID);
    const gy = Math.floor(rnd() * GRID);
    fillRect(gx * CELL + 4, gy * CELL + 4, 8, 8, flowerCols[Math.floor(rnd() * flowerCols.length)]);
  }

  const tex = new THREE.DataTexture(pixels, S, S, THREE.RGBAFormat);
  tex.flipY = true;
  if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _sharedSatLawnMosaicTex = tex;
  return tex;
}

function hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ (x * 1274126177);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * 在世界坐标 (wx, wz) 处查询卫星 1m 地表分类：
 *   0 = 硬质铺装/建筑基底, 1 = 开阔草坪, 2 = 树冠/林下浓绿地被, 3 = 水体
 * 超出卫星包围盒的远景外围大地默认归为 1（自然绿坡草地）。
 */
export function sampleSatBiome(biome, wx, wz) {
  if (!biome || !biome.grid) return 1;
  const gx = Math.floor(wx - biome.minX);
  const gz = Math.floor(wz - biome.minZ);
  if (gx < 0 || gx >= biome.gw || gz < 0 || gz >= biome.gh) return 1;
  return biome.grid[gz * biome.gw + gx];
}

/**
 * 将由 Shape(wx, -wz) 拉伸并绕 X 轴旋转 -90° 的 ExtrudeGeometry 顶点 UV 严格对齐到卫星世界坐标包围盒：
 *   - 盒内 [minX..maxX] x [minZ..maxZ] 0.00m 线性对齐；
 *   - 盒外远景自动 ClampToEdge 到 2px 边缘常绿草坪色带，无缝融入远山绿坡，绝不拉花！
 */
export function applyWorldPlanarUV(geometry, biome) {
  const pos = geometry?.attributes?.position;
  if (!pos || !biome) return geometry;
  const { minX, maxX, minZ, maxZ } = biome;
  const spanX = Math.max(1e-3, maxX - minX);
  const spanZ = Math.max(1e-3, maxZ - minZ);
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = -pos.getY(i);
    uvs[i * 2] = (wx - minX) / spanX;
    uvs[i * 2 + 1] = 1.0 - (wz - minZ) / spanZ;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

/**
 * 纯 CPU 合成吉卜力暖阳像素风 0.5m/px 卫星地表材质（零 Canvas 依赖，三时段光影与切校区自动显存释放）
 */
export function createSatBiomeGroundMaterial({
  biome,
  pxPerM = 2,
  lawnHex = CAMPUS_LAWN_HEX,
  woodlandHex = 0x679e3d,
  hardscapeHex = 0xd6cfc0,
  curbHex = 0xc5bfb0,
  roughness = 0.92,
  name = 'SatBiomeGroundMat',
} = {}) {
  const { gw, gh, grid } = biome;
  const cw = gw * pxPerM;
  const ch = gh * pxPerM;
  const pixels = new Uint8Array(cw * ch * 4);

  const [lr, lg, lb] = hexToRgb(lawnHex);
  const [wr, wg, wb] = hexToRgb(woodlandHex);
  const [hr, hg, hb] = hexToRgb(hardscapeHex);
  const [cr, cg, cb] = hexToRgb(curbHex);

  const isGreenCls = (c) => c === 1 || c === 2 || c === 3; // 陆地网格上若贴近卫星水像素一律渲染绿岸草皮，严防干地泛蓝！

  // 1) 预计算平滑双线性绿地场 + 林下浓绿场（彻底消灭 1m 网格的阶梯像素锯齿，让公园草坪与硬质铺装边界如手绘圆弧般流畅！）
  const greenVal = new Float32Array(gw * gh);
  const woodVal = new Float32Array(gw * gh);
  for (let gz = 0; gz < gh; gz++) {
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      const isOuterRim = (gx < 2 || gx >= gw - 2 || gz < 2 || gz >= gh - 2);
      const c = isOuterRim ? 1 : grid[row + gx];
      greenVal[row + gx] = isGreenCls(c) ? 1.0 : 0.0;
      woodVal[row + gx] = (c === 2) ? 1.0 : 0.0;
    }
  }
  // 1 轮 3x3 柔和权重平滑（消除 90° 单格尖角与凹齿）
  const greenSmooth = new Float32Array(gw * gh);
  const woodSmooth = new Float32Array(gw * gh);
  for (let gz = 0; gz < gh; gz++) {
    const row = gz * gw;
    for (let gx = 0; gx < gw; gx++) {
      if (gx < 2 || gx >= gw - 2 || gz < 2 || gz >= gh - 2) {
        greenSmooth[row + gx] = 1.0;
        woodSmooth[row + gx] = 0.0;
        continue;
      }
      let sg = 0, sw = 0, wSum = 0;
      for (let dz = -1; dz <= 1; dz++) {
        const r2 = (gz + dz) * gw;
        for (let dx = -1; dx <= 1; dx++) {
          const wt = (dx === 0 && dz === 0) ? 4 : ((dx === 0 || dz === 0) ? 2 : 1);
          sg += greenVal[r2 + gx + dx] * wt;
          sw += woodVal[r2 + gx + dx] * wt;
          wSum += wt;
        }
      }
      greenSmooth[row + gx] = sg / wSum;
      woodSmooth[row + gx] = sw / wSum;
    }
  }

  const bilerp = (arr, fx, fz) => {
    const x0 = Math.max(0, Math.min(gw - 1, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(gh - 1, Math.floor(fz)));
    const x1 = Math.min(gw - 1, x0 + 1);
    const z1 = Math.min(gh - 1, z0 + 1);
    const tx = Math.max(0, Math.min(1, fx - x0));
    const tz = Math.max(0, Math.min(1, fz - z0));
    const v00 = arr[z0 * gw + x0], v10 = arr[z0 * gw + x1];
    const v01 = arr[z1 * gw + x0], v11 = arr[z1 * gw + x1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
  };

  for (let py = 0; py < ch; py++) {
    const fz = (py + 0.5) / pxPerM - 0.5;
    const pRow = py * cw;
    for (let px = 0; px < cw; px++) {
      const fx = (px + 0.5) / pxPerM - 0.5;
      const gProb = bilerp(greenSmooth, fx, fz);
      const wProb = bilerp(woodSmooth, fx, fz);
      const n = (hash2(px, py) - 0.5);

      // 亚像素柔顺边界（0.40..0.56 平滑过渡浅石草缘，彻底消除锯齿台阶感！）
      let r, g, b;
      if (gProb >= 0.52) {
        // 混合开阔草坪与林下树荫浓绿（柔滑无色块断层；近景像素点与黄白小花点由全站统一世界坐标着色器叠加，0.00m 齐接 CAMPUS_LAWN_MAT！）
        const wt = Math.max(0, Math.min(1, wProb * 1.15));
        const br = lr * (1 - wt) + wr * wt;
        const bg = lg * (1 - wt) + wg * wt;
        const bb = lb * (1 - wt) + wb * wt;
        const j = n * 4;
        r = br + j * 0.9; g = bg + j; b = bb + j * 0.75;
      } else if (gProb >= 0.42) {
        // 紧致 0.4m 自然草缘/浅灰石材过渡带
        const t = (gProb - 0.42) / 0.10;
        const tr = cr * (1 - t) + lr * t;
        const tg = cg * (1 - t) + lg * t;
        const tb = cb * (1 - t) + lb * t;
        const j = n * 7;
        r = tr + j; g = tg + j; b = tb + j * 0.9;
      } else {
        // 精致 1m 像素地砖接缝微纹理（与 MAT.plazaBase 视觉完全同源）
        const seam = ((px % pxPerM === 0 || py % pxPerM === 0) && ((Math.floor(fx) + Math.floor(fz)) % 2 === 0)) ? -5 : 0;
        const j = n * 9 + seam;
        r = hr + j; g = hg + j; b = hb + j * 0.9;
      }

      const o = (pRow + px) * 4;
      pixels[o] = Math.max(0, Math.min(255, Math.round(r)));
      pixels[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
      pixels[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
      pixels[o + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(pixels, cw, ch, THREE.RGBAFormat);
  texture.flipY = true;
  if ('SRGBColorSpace' in THREE) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.userData = { _disposableCampusTex: true };
  texture.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    name,
    map: texture,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  mat.userData = {
    _disposableCampusMat: true,
    _satBiomeMap: biome,
    _isSatGroundMat: true,
    _noVColBake: true,
  };
  // 统一叠加与 CAMPUS_LAWN_MAT 完全同源、同相位的世界坐标像素点 + 黄白小花点肌理（仅作用于草地绿区，远景 fwidth 自动平滑淡出零闪烁！）
  const mosaicTex = getSharedSatLawnMosaicTex();
  const baseLawnCol = new THREE.Color(lawnHex);
  const baseLawnLum = Math.max(0.05, baseLawnCol.r * 0.299 + baseLawnCol.g * 0.587 + baseLawnCol.b * 0.114);
  mat.customProgramCacheKey = () => 'campus_sat_ground_lawn_mosaic_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSatLawnMosaicTex = { value: mosaicTex };
    shader.uniforms.uSatBaseLawnLum = { value: baseLawnLum };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSatLawnWPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 _slWp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            _slWp = instanceMatrix * _slWp;
          #endif
          _slWp = modelMatrix * _slWp;
          vSatLawnWPos = _slWp.xyz;
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uSatLawnMosaicTex;
        uniform float uSatBaseLawnLum;
        varying vec3 vSatLawnWPos;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float gMask = smoothstep(0.015, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
          if (gMask > 0.001) {
            vec2 lp = vSatLawnWPos.xz;
            float lfw = max(length(fwidth(lp)), 0.004);
            vec3 mosaicRgb = texture2D(uSatLawnMosaicTex, lp * 0.1041667).rgb;
            float curLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            float woodRatio = clamp(curLum / uSatBaseLawnLum, 0.78, 1.04);
            float mosaicFade = 1.0 - smoothstep(0.55, 1.55, lfw);
            diffuseColor.rgb = mix(diffuseColor.rgb, mosaicRgb * woodRatio, mosaicFade * 0.78 * gMask);
          }
        }`
      );
  };
  return { mat, texture };
}

/**
 * 将世界 XZ 平面几何顶点 UV 对齐到卫星生物群落包围盒（与 flipY=true DataTexture 1:1 严合）
 */
export function applyWorldXZPlanarUV(geometry, biome) {
  const pos = geometry?.attributes?.position;
  if (!pos || !biome) return geometry;
  const { minX, maxX, minZ, maxZ } = biome;
  const spanX = Math.max(1e-3, maxX - minX);
  const spanZ = Math.max(1e-3, maxZ - minZ);
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    uvs[i * 2] = (wx - minX) / spanX;
    uvs[i * 2 + 1] = 1.0 - (wz - minZ) / spanZ;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}
