import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 全站统一水彩生态水系着色器与水底草地基座模块（campus-water-shader.js）
 *
 * 与 hibuaa 沙河 / 杭州 / 白马湖 100% 同源（`shahe-water.js` 标准化移植版）：
 *   1. `getSharedUnderwaterGrassBedMat()` — 512×512 纯 CPU DataTexture 无缝世界坐标水底草地/苔藓肌理
 *      （透过清透浅碧水面自然显现水底草坪纹理，零 CanvasTexture 黑图、零 UV 拉伸）；
 *   2. `createCampusWaterController()` — 统一单 Pass 水彩水体着色器 + 1024×512 WebGL2 4x MSAA 实时平面镜面反射：
 *      - 自然湖泊/运河模式 (`mode = 1.0`)：浅碧绿 → 翠青 → 沉静湖蓝岸距水深渐变 + 水底通透视感 +
 *        实时建筑/垂柳/石桥/天空倒影（5 点各向同性抗锯齿滤波）+ 动态呼吸白岸线 + 阳光波光闪烁白点；
 *      - 天空之镜水池模式 (`mode = 0.0`)：超浅高保真镜面反射水膜；
 *   3. `buildMultiWaterDepthTex()` — 通用多水体/岛屿/运河/石桥纯 CPU DataTexture 岸距水深与白水际接触线烘焙器。
 */

const _depthTexCache = new Map();
let _sharedWaveTex = null;
let _sharedGrassBedMat = null;

/**
 * 共享世界坐标水底草地贴图材质（纯 CPU 512×512 无缝手绘像素水草/苔藓草坪底 + 世界米制 XZ 采样）
 */
export function getSharedUnderwaterGrassBedMat() {
  if (_sharedGrassBedMat) return _sharedGrassBedMat;
  const S = 512;
  let pixels = new Uint8Array(S * S * 4);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      let seed = 202612071;
      const rnd = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      ctx.fillStyle = '#5c9c4a';
      ctx.fillRect(0, 0, S, S);

      const drawWrapRect = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        for (const ox of [-S, 0, S]) {
          if (x + ox + w < 0 || x + ox > S) continue;
          for (const oy of [-S, 0, S]) {
            if (y + oy + h < 0 || y + oy > S) continue;
            ctx.fillRect(x + ox, y + oy, w, h);
          }
        }
      };
      const drawWrapEllipse = (x, y, rx, ry, rot, color) => {
        ctx.fillStyle = color;
        for (const ox of [-S, 0, S]) {
          if (x + ox + rx < 0 || x + ox - rx > S) continue;
          for (const oy of [-S, 0, S]) {
            if (y + oy + ry < 0 || y + oy - ry > S) continue;
            ctx.beginPath();
            ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      const patchCols = [
        'rgba(120, 186, 86, 0.36)',
        'rgba(66, 134, 72, 0.34)',
        'rgba(102, 174, 88, 0.30)',
        'rgba(138, 176, 98, 0.24)',
      ];
      for (let i = 0; i < 64; i++) {
        drawWrapEllipse(
          rnd() * S, rnd() * S,
          28 + rnd() * 52, 20 + rnd() * 40,
          rnd() * Math.PI,
          patchCols[i % patchCols.length]
        );
      }

      const tileCols = [
        'rgba(162, 220, 108, 0.52)',
        'rgba(62, 136, 68, 0.46)',
        'rgba(182, 224, 122, 0.42)',
        'rgba(44, 108, 62, 0.42)',
      ];
      for (let i = 0; i < 260; i++) {
        const bw = 8 + Math.floor(rnd() * 18);
        const bh = 6 + Math.floor(rnd() * 12);
        drawWrapRect(Math.floor(rnd() * S), Math.floor(rnd() * S), bw, bh, tileCols[i % tileCols.length]);
      }

      for (let i = 0; i < 420; i++) {
        const sz = 2 + Math.floor(rnd() * 4);
        drawWrapRect(
          Math.floor(rnd() * S), Math.floor(rnd() * S), sz, sz,
          i % 4 === 0 ? 'rgba(196, 214, 152, 0.28)' : 'rgba(48, 106, 62, 0.24)'
        );
      }

      const img = ctx.getImageData(0, 0, S, S);
      pixels = new Uint8Array(img.data.buffer.slice(0));
    }
    cv.width = 0;
    cv.height = 0;
  }

  const tex = new THREE.DataTexture(pixels, S, S, THREE.RGBAFormat);
  tex.flipY = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { _sharedSingleton: true };
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  mat.userData = { _sharedSingleton: true, _noUvCheck: true, noSnow: true };
  mat.customProgramCacheKey = () => 'underwater_grass_bed_v1';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBedWPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvBedWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBedWPos;')
      .replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec4 sampledDiffuseColor = texture2D( map, vBedWPos.xz * 0.148 );\n  diffuseColor *= sampledDiffuseColor;\n#endif'
      );
  };
  _sharedGrassBedMat = mat;
  return mat;
}

function getSharedWaveDataTex() {
  if (_sharedWaveTex) return _sharedWaveTex;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const TWO_PI = Math.PI * 2;

  const waveHarmonics = [
    [1, 2, 0.36, 0.4],
    [-2, 1, 0.30, 1.9],
    [2, 3, 0.18, 3.1],
    [-3, 2, 0.14, 0.7],
    [1, -4, 0.10, 4.5],
  ];
  const breezeHarmonics = [
    [1, 3, 0.40, 0.5],
    [-1, 4, 0.30, 2.2],
    [2, 6, 0.18, 3.8],
    [0, 5, 0.16, 1.1],
    [-2, 7, 0.10, 4.9],
  ];
  const cloudHarmonics = [
    [1, 1, 0.44, 0.3],
    [-1, 2, 0.30, 2.0],
    [2, -1, 0.18, 3.6],
    [1, -2, 0.12, 5.1],
  ];

  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      let dhdu = 0, dhdv = 0;
      for (let i = 0; i < waveHarmonics.length; i++) {
        const [kx, ky, amp, ph] = waveHarmonics[i];
        const ang = TWO_PI * (kx * u + ky * v) + ph;
        const cs = Math.cos(ang) * amp;
        dhdu += cs * kx;
        dhdv += cs * ky;
      }
      const nx = Math.max(-1, Math.min(1, dhdu * 0.34));
      const nz = Math.max(-1, Math.min(1, dhdv * 0.34));

      let br = 0;
      for (let i = 0; i < breezeHarmonics.length; i++) {
        const [kx, ky, amp, ph] = breezeHarmonics[i];
        br += Math.sin(TWO_PI * (kx * u + ky * v) + ph) * amp;
      }
      const breeze01 = Math.max(0, Math.min(1, 0.5 + br * 0.48));

      let cl = 0;
      for (let i = 0; i < cloudHarmonics.length; i++) {
        const [kx, ky, amp, ph] = cloudHarmonics[i];
        cl += Math.sin(TWO_PI * (kx * u + ky * v) + ph) * amp;
      }
      const cloud01 = Math.max(0, Math.min(1, 0.5 + cl * 0.50));

      const o = (py * S + px) * 4;
      data[o]     = Math.round((0.5 + nx * 0.5) * 255);
      data[o + 1] = Math.round((0.5 + nz * 0.5) * 255);
      data[o + 2] = Math.round(breeze01 * 255);
      data[o + 3] = Math.round(cloud01 * 255);
    }
  }

  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.userData = { _sharedSingleton: true };
  tex.needsUpdate = true;
  _sharedWaveTex = tex;
  return tex;
}

export function bakeDepthEdgeDataTex(cacheKey, size, drawFn) {
  if (_depthTexCache.has(cacheKey)) return _depthTexCache.get(cacheKey);
  if (typeof document === 'undefined') {
    const fallback = new Uint8Array(4);
    fallback[0] = 200; fallback[1] = 0; fallback[2] = 0; fallback[3] = 255;
    const t = new THREE.DataTexture(fallback, 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  }
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    cv.width = 0;
    cv.height = 0;
    return null;
  }
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  drawFn(ctx, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  const pixels = new Uint8Array(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength).slice();
  cv.width = 0;
  cv.height = 0;

  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData = { _sharedSingleton: true };
  tex.needsUpdate = true;
  _depthTexCache.set(cacheKey, tex);
  return tex;
}

export function createSmoothBoulderGeometry() {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const wave = 1.0 + 0.09 * Math.sin(x * 2.5 + z * 1.9) + 0.06 * Math.cos(z * 3.1 - y * 2.2);
    if (y > 0.25) y = 0.25 + (y - 0.25) * 0.55;
    pos.setXYZ(i, x * wave, y * 0.54, z * wave * 0.84);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 通用多水体/运河/岛屿/桥梁岸距水深与白岸线 DataTexture 烘焙器：
 *   - R 通道：近岸浅碧透底 (0.05..0.38) -> 湖心/河心沉静深蓝 (0.85..0.96)
 *   - G 通道：紧贴石岸、荒岛与桥墩的呼吸感白水际接触线
 */
export function buildMultiWaterDepthTex(cacheKey, bounds, {
  waterRecords = [],
  waterways = [],
  bridges = [],
  texSize = 1024,
  foamScale = 1.0,
} = {}) {
  return bakeDepthEdgeDataTex(cacheKey, texSize, (ctx, S) => {
    const toPx = (wx) => ((wx - bounds.minX) / bounds.w) * S;
    const toPy = (wz) => ((wz - bounds.minZ) / bounds.d) * S;
    const pxPerM = S / Math.max(bounds.w, bounds.d);

    const tracePoly = (poly) => {
      if (!poly || poly.length < 3) return;
      ctx.moveTo(toPx(poly[0][0]), toPy(poly[0][1]));
      for (let i = 1; i < poly.length; i++) ctx.lineTo(toPx(poly[i][0]), toPy(poly[i][1]));
      ctx.closePath();
    };

    const traceLine = (pts) => {
      if (!pts || pts.length < 2) return;
      ctx.moveTo(toPx(pts[0][0]), toPy(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(toPx(pts[i][0]), toPy(pts[i][1]));
    };

    // 1) R 通道：先铺满水体深水底，再按真实岸距分层刷出柔和浅水渐进带
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1a) 先绘制线状河道（窄河道本身宽 6~8.5m，分 3 档由岸向中心渐深）
    for (const ww of waterways) {
      const pts = ww.pts || [];
      if (pts.length < 2) continue;
      const w = Math.max(2.6, ww.width || 6.5);
      for (const [frac, rVal] of [[1.08, 42], [0.76, 118], [0.44, 215]]) {
        ctx.strokeStyle = `rgb(${rVal}, 0, 0)`;
        ctx.lineWidth = Math.max(1.8, w * frac * pxPerM);
        ctx.beginPath();
        traceLine(pts);
        ctx.stroke();
      }
    }

    // 1b) 再绘制封闭湖泊与宽河段多边形（含岛屿镂空）
    for (const wb of waterRecords) {
      if (!wb.shore || wb.shore.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      tracePoly(wb.shore);
      for (const isl of (wb.islands || [])) tracePoly(isl);
      ctx.fillStyle = 'rgb(245, 0, 0)';
      ctx.fill('evenodd');
      ctx.clip('evenodd');

      // 根据水体自身宽度与池盆类型自适应水深渐变带：
      //   - wb.deepPit=true（③ 中式园林直壁深坑叠石池）：近岸直落深水，仅留 0.65–1.45m 清透近石水韵，绝无宽缓草坡滩涂感！
      //   - 默认（① 自然草坡湖泊/河道）：宽缓浅水碧绿渐进透底过渡至沉静深湖蓝。
      const minSpan = Math.min(wb.bbox.maxX - wb.bbox.minX, wb.bbox.maxZ - wb.bbox.minZ);
      const isNarrowCanal = minSpan < 44;
      const bands = wb.deepPit
        ? [[4.5, 192], [2.5, 148], [1.35, 102], [0.60, 68]]
        : (isNarrowCanal
          ? [[4.6, 172], [2.9, 114], [1.65, 62], [0.80, 22]]
          : [[11.5, 176], [7.0, 118], [3.8, 66], [1.7, 24]]);

      for (const [widthM, rVal] of bands) {
        ctx.strokeStyle = `rgb(${rVal}, 0, 0)`;
        ctx.lineWidth = Math.max(2.2, widthM * pxPerM * 2);
        ctx.beginPath();
        tracePoly(wb.shore);
        for (const isl of (wb.islands || [])) tracePoly(isl);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1c) 桥梁阴影/浅水接触（让跨河桥墩下方水色略清浅，增加立体空间层次）
    for (const br of bridges) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = Math.max(2.0, ((br.w || 6.0) + 1.8) * pxPerM);
      ctx.beginPath();
      ctx.moveTo(toPx(br.x0), toPy(br.z0));
      ctx.lineTo(toPx(br.x1), toPy(br.z1));
      ctx.stroke();
    }

    // 2) G 通道：清脆细腻呼吸感白水际接触线（叠加到 G 通道绝不破坏 R 通道！强化像素下限确保全尺度清晰可见！）
    ctx.globalCompositeOperation = 'lighter';

    // 2a) 封闭湖泊/宽河段岸线与荒岛白水际接触线
    for (const wb of waterRecords) {
      if (!wb.shore || wb.shore.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      tracePoly(wb.shore);
      for (const isl of (wb.islands || [])) tracePoly(isl);
      ctx.clip('evenodd');

      const minSpan = Math.min(wb.bbox.maxX - wb.bbox.minX, wb.bbox.maxZ - wb.bbox.minZ);
      const isNarrowCanal = minSpan < 44;
      const fs = Math.max(0.15, Number(foamScale) || 1.0);
      const foamBands = isNarrowCanal
        ? [[2.25 * fs, 120, Math.max(1.2, 5.2 * fs)], [1.35 * fs, 200, Math.max(1.0, 3.4 * fs)], [0.70 * fs, 245, Math.max(0.8, 2.2 * fs)]]
        : [[1.95 * fs, 102, Math.max(1.2, 4.2 * fs)], [1.15 * fs, 190, Math.max(1.0, 2.8 * fs)], [0.60 * fs, 245, Math.max(0.8, 1.8 * fs)]];
      for (const [widthM, gVal, minPx] of foamBands) {
        ctx.strokeStyle = `rgb(0, ${gVal}, 0)`;
        ctx.lineWidth = Math.max(minPx, widthM * pxPerM * 2);
        ctx.beginPath();
        tracePoly(wb.shore);
        for (const isl of (wb.islands || [])) tracePoly(isl);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2b) 线状河道两岸白水际线
    for (const ww of waterways) {
      const pts = ww.pts || [];
      if (pts.length < 2) continue;
      const w = Math.max(2.6, ww.width || 6.5);
      for (const side of [-1, 1]) {
        const edgePts = [];
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next[0] - prev[0], dz = next[1] - prev[1];
          const l = Math.hypot(dx, dz) || 1;
          const nx = -dz / l, nz = dx / l;
          edgePts.push([pts[i][0] + nx * side * (w * 0.5 - 0.22), pts[i][1] + nz * side * (w * 0.5 - 0.22)]);
        }
        ctx.strokeStyle = 'rgb(0, 145, 0)';
        ctx.lineWidth = Math.max(1.5, 0.55 * pxPerM);
        ctx.beginPath();
        traceLine(edgePts);
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  });
}

// =========================================================================
// 统一水彩水体着色器（全站唯一真源：沙河 / 杭州 / 白马湖 / 北大 / 清华 / 864 所通用校统一导入！）
// =========================================================================

export const CAMPUS_WATER_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform mat4 uMirrorMatrix;
  varying vec3 vWorldPos;
  varying vec4 vMirrorCoord;
  varying float vIsOrtho;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vMirrorCoord = uMirrorMatrix * wp;
    vIsOrtho = projectionMatrix[3][3] > 0.5 ? 1.0 : 0.0;
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`;

export const CAMPUS_WATER_FRAG = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform float uTime;
  uniform vec4 uWaterBounds;     // (minX, minZ, width, depth)
  uniform sampler2D uDepthMap;   // R = 岸距水深, G = 细白水际接触线
  uniform sampler2D uWaveMap;    // RG = 无缝水波法线斜率, B = 柔滑波光丝, A = 柔和流云场
  uniform sampler2D uMirrorMap;  // 实时平面镜面反射纹理（树木/建筑/桥梁/天空真实倒影！）
  uniform float uHasMirror;      // 1.0 = 启用实时真实倒影, 0.0 = 性能降级平滑回退天空反射
  uniform vec2 uMirrorUvScale;
  uniform float uMirrorTexSize;
  uniform vec2 uMirrorTexel;
  uniform float uMode;           // 0.0 = 镜面建筑水池, 1.0 = 自然生态湖泊/运河/湿地
  uniform vec4 uFountainZone;
  uniform vec3 uShallowCol;
  uniform vec3 uDeepCol;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uEnvTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorldPos;
  varying vec4 vMirrorCoord;
  varying float vIsOrtho;

  void main() {
    vec2 wp = vWorldPos.xz;
    vec2 wuv = clamp(
      vec2((wp.x - uWaterBounds.x) / uWaterBounds.z, (wp.y - uWaterBounds.y) / uWaterBounds.w),
      0.002,
      0.998
    );
    vec2 depthEdge = texture2D(uDepthMap, wuv).rg;
    float depth = depthEdge.r;
    float edgeG = depthEdge.g;

    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 viewDir = viewVec / max(dist, 1e-4);

    float effDist    = mix(dist, 44.0, vIsOrtho);
    float detailFade = smoothstep(280.0, 26.0, effDist);
    float fineFade   = smoothstep(230.0, 22.0, effDist);
    float envLum     = (uEnvTint.r + uEnvTint.g + uEnvTint.b) * 0.3333;
    float dayMask    = smoothstep(0.30, 0.85, envLum);
    float duskMask   = smoothstep(0.08, 0.35, uEnvTint.r - uEnvTint.b) * dayMask;

    float isMirrorPool = 1.0 - step(0.5, uMode);
    float driftA = sin(wp.y * 0.42 + wp.x * 0.14 + uTime * 0.72);
    float driftB = cos(wp.y * 0.64 - wp.x * 0.19 - uTime * 0.56);
    float slopeAmp = mix(0.014, 0.0022, isMirrorPool);
    vec2 gentleSlope = vec2(driftA * slopeAmp, driftB * slopeAmp * 0.86) * detailFade;
    vec3 N = normalize(vec3(gentleSlope.x, 1.0, gentleSlope.y));

    float fountainRing = 0.0;
    if (uFountainZone.z > 0.1) {
      vec2 fd = abs(wp - uFountainZone.xy);
      float inFBox = smoothstep(uFountainZone.z + 2.5, uFountainZone.z - 0.6, fd.x)
                   * smoothstep(uFountainZone.w + 2.5, uFountainZone.w - 0.6, fd.y);
      if (inFBox > 0.001) {
        float gx = abs(wp.x - clamp(round(wp.x / 1.65) * 1.65, -1.65, 1.65));
        float gz = abs(wp.y - (-72.0 + clamp(round((wp.y + 72.0) / 4.0), 0.0, 10.0) * 4.0));
        float nr = length(vec2(gx, gz));
        float phase = fract(nr * 0.72 - uTime * 0.62);
        float ring = smoothstep(0.10, 0.26, phase) * (1.0 - smoothstep(0.28, 0.50, phase));
        float atten = exp(-nr * 0.85) * inFBox * fineFade;
        fountainRing = ring * atten;
      }
    }

    float NdotV = clamp(dot(N, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - NdotV, 2.65);
    float grazing = smoothstep(0.48, 0.12, NdotV);

    vec3 skyZenith  = vec3(0.16, 0.44, 0.72);
    vec3 skyHorizon = mix(vec3(0.38, 0.68, 0.86), vec3(0.74, 0.48, 0.40), duskMask * 0.65);
    vec3 skyFallback = mix(skyZenith, skyHorizon, pow(1.0 - NdotV, 1.45));

    vec3 reflCol = skyFallback;
    if (uHasMirror > 0.01) {
      vec2 mUv = vMirrorCoord.xy / max(vMirrorCoord.w, 1e-4);
      float ySafe = mix(0.22, 0.60, NdotV);
      vec2 distort = vec2(
        (driftA * 0.62 + driftB * 0.38) * 0.0028 * fineFade,
        driftB * 0.0014 * fineFade * ySafe
      ) * mix(0.14, 1.0, uMode);
      distort += vec2(driftA, driftB) * (fountainRing * 0.0032);
      vec2 texel = max(uMirrorTexel, vec2(1.0 / max(uMirrorTexSize, 64.0)));
      vec2 uvMin = texel * 1.5;
      vec2 uvMax = max(uvMin + vec2(0.01), uMirrorUvScale - uvMin);
      vec2 baseUv = mUv + distort;
      vec2 aaStep = texel * mix(0.62, 1.35, uMode) * mix(0.70, 1.0, detailFade);
      vec2 uvC  = clamp(baseUv * uMirrorUvScale, uvMin, uvMax);
      vec2 uvNE = clamp((baseUv + vec2( aaStep.x,  aaStep.y)) * uMirrorUvScale, uvMin, uvMax);
      vec2 uvNW = clamp((baseUv + vec2(-aaStep.x,  aaStep.y)) * uMirrorUvScale, uvMin, uvMax);
      vec2 uvSE = clamp((baseUv + vec2( aaStep.x, -aaStep.y)) * uMirrorUvScale, uvMin, uvMax);
      vec2 uvSW = clamp((baseUv + vec2(-aaStep.x, -aaStep.y)) * uMirrorUvScale, uvMin, uvMax);
      vec3 c0 = texture2D(uMirrorMap, uvC).rgb;
      vec3 cDiag = (texture2D(uMirrorMap, uvNE).rgb + texture2D(uMirrorMap, uvNW).rgb
                  + texture2D(uMirrorMap, uvSE).rgb + texture2D(uMirrorMap, uvSW).rgb) * 0.25;
      vec3 mirrorRaw = isMirrorPool > 0.5
        ? mix(c0, cDiag, 0.44)
        : mix(c0, cDiag, 0.56);
      vec3 mirrorTint = isMirrorPool > 0.5
        ? mix(vec3(0.95, 0.98, 1.00), vec3(1.02, 0.96, 0.93), duskMask * 0.55)
        : mix(vec3(0.92, 0.98, 0.98), vec3(1.00, 0.90, 0.84), duskMask * 0.45);
      vec3 mirrorStyled = mirrorRaw * mirrorTint;
      float edgeFade = smoothstep(0.0, 0.035, mUv.x) * smoothstep(1.0, 0.965, mUv.x)
                     * smoothstep(0.0, 0.035, mUv.y) * smoothstep(1.0, 0.965, mUv.y);
      reflCol = mix(skyFallback, mirrorStyled, uHasMirror * edgeFade);
    }

    vec3 col;
    float alpha;

    if (isMirrorPool > 0.5) {
      float clearDay = dayMask * (1.0 - duskMask);
      vec3 daySkyTone = mix(vec3(0.46, 0.74, 0.96), vec3(0.66, 0.86, 0.99), pow(1.0 - NdotV, 1.35));
      vec3 duskSkyTone = vec3(0.46, 0.38, 0.52);
      vec3 nightSkyTone = vec3(0.028, 0.062, 0.138);
      vec3 mirrorFilmBase = mix(nightSkyTone, mix(daySkyTone, duskSkyTone, duskMask), dayMask);

      vec3 mirrorBalanced = reflCol;
      if (uHasMirror > 0.01) {
        float darkZenSky = smoothstep(0.18, 0.03, reflCol.r) * smoothstep(0.14, 0.44, reflCol.b - reflCol.r);
        mirrorBalanced = mix(reflCol, daySkyTone, darkZenSky * clearDay * 0.72);
      } else {
        mirrorBalanced = mirrorFilmBase;
      }

      float mirrorMix = clamp(mix(0.68, 0.90, uHasMirror) + fresnel * 0.10, 0.0, 0.97);
      col = mix(mirrorFilmBase, mirrorBalanced, mirrorMix);

      vec3 halfV = normalize(uSunDir + viewDir);
      float specMirror = pow(max(dot(N, halfV), 0.0), 110.0) * 0.24 * detailFade * dayMask;
      col += uSunColor * specMirror;
      col = mix(col, vec3(0.95, 0.99, 1.00), fountainRing * 0.58 * mix(0.45, 1.0, dayMask));

      float archEdgeGlint = smoothstep(0.68, 0.96, edgeG) * 0.28 * fineFade;
      vec3 edgeCol = mix(vec3(0.38, 0.50, 0.70), mix(vec3(0.90, 0.96, 1.00), vec3(0.98, 0.86, 0.72), duskMask * 0.6), dayMask);
      col = mix(col, edgeCol, archEdgeGlint);

      vec3 envMulM = mix(vec3(0.76, 0.82, 0.95), mix(vec3(1.0), uEnvTint, 0.20), dayMask);
      col *= envMulM;
      float fogF = smoothstep(uFogNear, uFogFar, dist);
      col = mix(col, uFogColor, fogF);

      float mirrorFresnel = pow(1.0 - NdotV, 1.85);
      float steepAlpha = mix(0.48, 0.58, vIsOrtho);
      float grazeAlpha = mix(0.74, 0.90, uHasMirror);
      alpha = clamp(mix(steepAlpha, grazeAlpha, mirrorFresnel), 0.42, 0.90);
      alpha = max(alpha, max(fountainRing * 0.72, archEdgeGlint * 0.85));
    } else {
      // 自然生态湖泊 / 运河 / 湿地（清亮明净浅碧绿 → 清透青绿 → 明朗深湖蓝 + 浅水模糊透见池底 + 清澈倒影，绝不发乌！）
      float shallowBand = smoothstep(0.02, 0.46, depth);
      float deepBand    = smoothstep(0.24, 0.90, depth);
      vec3 pureShallowGreen = vec3(0.30, 0.78, 0.56);
      vec3 pureMidTeal      = vec3(0.11, 0.54, 0.64);
      vec3 pureDeepBlue     = vec3(0.055, 0.36, 0.56);
      vec3 waterBase = mix(pureShallowGreen, pureMidTeal, shallowBand);
      waterBase      = mix(waterBase, pureDeepBlue, deepBand);
      float shallowGlow = smoothstep(0.36, 0.02, depth) * dayMask;
      waterBase += vec3(0.062, 0.140, 0.075) * shallowGlow;
      waterBase = mix(waterBase, waterBase * vec3(1.06, 0.92, 0.84) + vec3(0.04, 0.015, 0.01), duskMask * 0.42);

      float openWaterMask = smoothstep(0.08, 0.40, depth);
      float reflStrength = clamp(
        mix(0.14, 0.28, uHasMirror) * (1.0 - vIsOrtho * 0.20) + mix(0.45, 0.60, uHasMirror) * fresnel + 0.10 * grazing * uHasMirror,
        0.0,
        0.84
      ) * mix(0.28, 1.0, openWaterMask);
      col = mix(waterBase, reflCol, reflStrength);

      vec3 halfV = normalize(uSunDir + viewDir);
      float specSoft = pow(max(dot(N, halfV), 0.0), 56.0) * 0.14 * detailFade * dayMask;
      col += uSunColor * specSoft;

      col = mix(col, vec3(0.94, 0.98, 1.0), fountainRing * 0.68 * mix(0.35, 1.0, dayMask));

      // 柔和自然断续浅浪水际微光（告别生硬死白一圈描边！）
      float shoreUndul = (sin(wp.x * 0.42 + uTime * 0.88) * cos(wp.y * 0.38 - uTime * 0.72)) * 0.085
                       + sin((wp.x - wp.y) * 0.24 + uTime * 0.55) * 0.055;
      float shorePatch = smoothstep(0.18, 0.82, 0.5 + 0.5 * sin(wp.x * 0.34 + wp.y * 0.27 + uTime * 0.42) * cos(wp.x * 0.19 - wp.y * 0.37 - uTime * 0.31));
      float foamRibbon = smoothstep(0.46 + shoreUndul * fineFade, 0.84 + shoreUndul * fineFade, edgeG) * mix(0.28, 0.72, shorePatch);

      vec2 spA = wp * 0.48 + vec2(uTime * 0.032, -uTime * 0.022);
      vec2 cellA = floor(spA);
      vec2 fracA = fract(spA) - 0.5;
      float hA1 = fract(sin(dot(cellA, vec2(127.1, 311.7))) * 43758.5453);
      float hA2 = fract(sin(dot(cellA, vec2(269.5, 183.3))) * 43758.5453);
      float hA3 = fract(sin(dot(cellA, vec2(419.2, 371.9))) * 43758.5453);
      vec2 offA = (vec2(hA1, hA2) - 0.5) * 0.72;
      float radA = mix(0.030, 0.056, hA3);
      float dotOpen = smoothstep(radA, radA * 0.38, length(fracA - offA))
                    * step(0.87 - smoothstep(0.24, 0.02, depth) * 0.18, hA1)
                    * smoothstep(0.015, 0.06, depth);

      vec2 spB = wp * 0.92 + vec2(-uTime * 0.026, uTime * 0.020) + vec2(3.7, 9.1);
      vec2 cellB = floor(spB);
      vec2 fracB = fract(spB) - 0.5;
      float hB1 = fract(sin(dot(cellB, vec2(191.3, 277.1))) * 43758.5453);
      float hB2 = fract(sin(dot(cellB, vec2(353.7, 149.9))) * 43758.5453);
      vec2 offB = (vec2(hB1, hB2) - 0.5) * 0.72;
      float nearShoreBand = smoothstep(0.01, 0.04, depth) * (1.0 - smoothstep(0.09, 0.24, depth));
      float dotShore = smoothstep(0.058, 0.022, length(fracB - offB))
                     * step(0.76, hB2)
                     * nearShoreBand;

      float whiteDots = clamp(dotOpen * 0.92 + dotShore * 0.88, 0.0, 1.0) * fineFade;
      vec3 foamCol = mix(vec3(0.96, 0.99, 1.00), vec3(1.00, 0.93, 0.84), duskMask * 0.65);
      foamCol = mix(vec3(0.32, 0.44, 0.64), foamCol, mix(0.25, 1.0, dayMask));
      float totalDeco = clamp(foamRibbon * 0.36 + whiteDots * 0.72, 0.0, 0.84);
      col = mix(col, foamCol, totalDeco);

      vec3 envMul = mix(vec3(0.34, 0.44, 0.66), mix(vec3(1.0), uEnvTint, 0.42), dayMask);
      col *= envMul;
      float fogF = smoothstep(uFogNear, uFogFar, dist);
      col = mix(col, uFogColor, fogF);

      float baseAlpha = mix(0.14, 0.74, smoothstep(0.04, 0.86, depth));
      alpha = max(baseAlpha, max(totalDeco * mix(0.55, 0.96, dayMask), fountainRing * 0.80));
    }

    gl_FragColor = vec4(col, alpha);
    #include <logdepthbuf_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

let _sharedMirrorRT = null;
let _sharedMirrorRT2 = null;
let _mirrorCapsInit = false;
let _mirrorMsaaChecked = false;
let _mirrorMsaaDisabled = false;

function getSharedMirrorRT() {
  if (!_sharedMirrorRT) {
    _sharedMirrorRT = new THREE.WebGLRenderTarget(1024, 512, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: true,
      resolveDepthBuffer: false,
      resolveStencilBuffer: false,
    });
    _sharedMirrorRT.texture.generateMipmaps = true;
    _sharedMirrorRT.texture.anisotropy = 4;
    _sharedMirrorRT.texture.userData = { _sharedSingleton: true };
  }
  return _sharedMirrorRT;
}

function getSecondaryMirrorRT() {
  if (!_sharedMirrorRT2) {
    _sharedMirrorRT2 = new THREE.WebGLRenderTarget(512, 256, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: true,
      resolveDepthBuffer: false,
      resolveStencilBuffer: false,
    });
    _sharedMirrorRT2.texture.generateMipmaps = true;
    _sharedMirrorRT2.texture.anisotropy = 4;
    _sharedMirrorRT2.texture.userData = { _sharedSingleton: true };
  }
  return _sharedMirrorRT2;
}

export function createCampusWaterController({ fogNear = 1200.0, fogFar = 4600.0 } = {}) {
  const bodies = [];
  const _tmpSunDir = new THREE.Vector3();
  const waveTex = getSharedWaveDataTex();
  const mirrorRT = getSharedMirrorRT();
  const mirrorMatrix = new THREE.Matrix4();
  const mirrorMatrix2 = new THREE.Matrix4();

  function registerWaterBody({
    id,
    mesh,
    bedMesh = null,
    waterY,
    centerX,
    centerZ,
    radius,
    bounds,
    depthTex,
    mode = 1.0,
    shallowHex = 0x3b8bb2,
    deepHex = 0x225a8c,
    fountainZone = null,
  }) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uWaterBounds: { value: new THREE.Vector4(bounds.minX, bounds.minZ, bounds.w, bounds.d) },
        uDepthMap: { value: depthTex },
        uWaveMap: { value: waveTex },
        uMirrorMap: { value: mirrorRT.texture },
        uMirrorMatrix: { value: mirrorMatrix },
        uHasMirror: { value: 0.0 },
        uMirrorUvScale: { value: new THREE.Vector2(1.0, 1.0) },
        uMirrorTexSize: { value: 1024.0 },
        uMirrorTexel: { value: new THREE.Vector2(1.0 / 1024.0, 1.0 / 512.0) },
        uMode: { value: mode },
        uFountainZone: {
          value: fountainZone
            ? new THREE.Vector4(fountainZone.cx, fountainZone.cz, fountainZone.halfW, fountainZone.halfD)
            : new THREE.Vector4(0, 0, 0, 0),
        },
        uShallowCol: { value: new THREE.Color(shallowHex) },
        uDeepCol: { value: new THREE.Color(deepHex) },
        uSunDir: { value: new THREE.Vector3(105, 145, 78).normalize() },
        uSunColor: { value: new THREE.Color(0xfff6e5) },
        uEnvTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
        uFogColor: { value: new THREE.Color(0xe6e9e3) },
        uFogNear: { value: fogNear },
        uFogFar: { value: fogFar },
      },
      vertexShader: CAMPUS_WATER_VERT,
      fragmentShader: CAMPUS_WATER_FRAG,
    });
    mat.userData._disposableCampusMat = true;
    mesh.material = mat;
    mesh.renderOrder = 2;
    mesh.userData.dynamic = true;
    mesh.userData.isWater = true;

    const box3 = new THREE.Box3(
      new THREE.Vector3(bounds.minX, waterY - 1.5, bounds.minZ),
      new THREE.Vector3(bounds.minX + bounds.w, waterY + 1.5, bounds.minZ + bounds.d)
    );
    const entry = { id, mesh, bedMesh, waterY, centerX, centerZ, radius, bounds, box3, mat, mode };
    bodies.push(entry);
    return entry;
  }

  const preRender = (() => {
    const vPerspCam = new THREE.PerspectiveCamera();
    const vOrthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1400);
    const _camPos = new THREE.Vector3();
    const _camDir = new THREE.Vector3();
    const _camUp = new THREE.Vector3();
    const _vPos = new THREE.Vector3();
    const _vTarget = new THREE.Vector3();
    const _vUp = new THREE.Vector3();
    const _clipNormal = new THREE.Vector3();
    const _clipPoint = new THREE.Vector3();
    const _clipPlane = new THREE.Vector4();
    const _q = new THREE.Vector4();
    const _frustum = new THREE.Frustum();
    const _projScreenMat = new THREE.Matrix4();
    const _lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
    const _lastCamDir = new THREE.Vector3();
    let _lastCamZoom = -1;
    let _lastCamIsOrtho = null;
    let _lastActiveH = 1e9;
    let _lastActiveBodyId = null;
    let _lastMirrorMs = -1e9;
    let _mirrorFrameCount = 0;
    let _hasRenderedOnce = false;
    let _mirrorNeedsSettle = false;
    let _inMirrorRender = false;
    const _isMobileMirrorDevice = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    let _skipCacheScene = null;
    let _skipNodes = [];
    const _prevSkipVis = [];
    const _prevBodyMeshVis = [];
    const _prevBodyBedVis = [];
    const SKIP_MIRROR_NAMES = [
      'Campus_HumanPlanarWatercolorShadows',
      'Campus_Foreground_Building_Outlines',
      'Campus_HD2D_Atmosphere',
      'Campus_Pedestrians_Group',
      'Campus_Diorama_BaseSlab',
      'Campus_SnowSystem',
      'ShowcaseAvatarCast',
    ];

    const disableAllMirrors = () => {
      for (let i = 0; i < bodies.length; i++) bodies[i].mat.uniforms.uHasMirror.value = 0.0;
    };

    return (renderer, scene, camera, budget = null) => {
      if (_inMirrorRender || !bodies.length || !camera || !scene || !renderer) return;
      if (_isMobileMirrorDevice || (budget && (budget.enabled === false || budget.lowQuality))) {
        disableAllMirrors();
        return;
      }
      _mirrorFrameCount++;
      const _mt = (typeof window !== 'undefined')
        ? (window.__waterMirrorTelemetry || (window.__waterMirrorTelemetry = { calls: 0, renders: 0, skippedWhileMoving: 0, lastBodyId: null, lastRenderMs: 0, targetW: 0, targetH: 0, isPowerSave: false }))
        : null;
      if (_mt) _mt.calls++;
      if (!_mirrorCapsInit) {
        _mirrorCapsInit = true;
        const caps = renderer.capabilities || {};
        const isWebGL2 = !!caps.isWebGL2;
        const maxSamples = Number(caps.maxSamples) || 0;
        const maxAniso = typeof caps.getMaxAnisotropy === 'function' ? caps.getMaxAnisotropy() : 1;
        mirrorRT.texture.anisotropy = Math.min(4, Math.max(1, maxAniso));
        if (isWebGL2 && maxSamples >= 2 && !_mirrorMsaaDisabled) {
          mirrorRT.samples = Math.min(4, maxSamples);
        } else {
          mirrorRT.samples = 0;
        }
      }

      const wantLowRes = budget && typeof budget.size === 'number' && budget.size < 220;
      const targetW = wantLowRes ? 512 : 1024;
      const targetH = wantLowRes ? 256 : 512;
      if (mirrorRT.width !== targetW || mirrorRT.height !== targetH) {
        mirrorRT.setSize(targetW, targetH);
        _hasRenderedOnce = false;
        _lastMirrorMs = -1e9;
      }

      camera.updateMatrixWorld();
      _camPos.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(_camDir);

      if (camera.isOrthographicCamera) {
        const orthoSpan = (camera.top - camera.bottom) / Math.max(1e-4, camera.zoom);
        if (orthoSpan > Math.max(260, (budget && budget.orthoMaxSpan) || 260) || _camDir.y >= -0.02) {
          disableAllMirrors();
          return;
        }
      } else if (_camPos.y > 190) {
        disableAllMirrors();
        return;
      }

      _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMat);

      let focusX = _camPos.x + _camDir.x * 32;
      let focusZ = _camPos.z + _camDir.z * 32;
      if (_camDir.y < -0.03) {
        const tHit = Math.min(240, Math.max(4, -_camPos.y / _camDir.y));
        focusX = _camPos.x + _camDir.x * tHit;
        focusZ = _camPos.z + _camDir.z * tHit;
      }

      let activeBody = null;
      let bestScore = Infinity;
      const visibleBodies = [];
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.mesh || !b.mesh.visible) continue;
        if (_camPos.y <= b.waterY + 0.14) continue;
        if (!_frustum.intersectsBox(b.box3)) continue;
        const dx = Math.max(0, Math.max(b.bounds.minX - focusX, focusX - (b.bounds.minX + b.bounds.w)));
        const dz = Math.max(0, Math.max(b.bounds.minZ - focusZ, focusZ - (b.bounds.minZ + b.bounds.d)));
        const edgeDist = Math.hypot(dx, dz);
        if (edgeDist > 220) continue;
        visibleBodies.push({ b, edgeDist });
        const isMirrorPoolBody = (b.mode !== undefined ? b.mode : 1.0) < 0.5;
        const isHugeCanal = Math.max(b.bounds.w, b.bounds.d) > 220;
        const mirrorPriority = (isMirrorPoolBody && edgeDist <= 120) ? -38.0 : (isHugeCanal ? 14.0 : 0.0);
        const hyst = (b.id && b.id === _lastActiveBodyId) ? -10.0 : 0.0;
        const score = edgeDist + Math.hypot(focusX - b.centerX, focusZ - b.centerZ) * 0.04 + mirrorPriority + hyst;
        if (score < bestScore) {
          bestScore = score;
          activeBody = b;
        }
      }

      if (!activeBody) {
        disableAllMirrors();
        return;
      }

      const H = activeBody.waterY;
      let secondaryBody = null;
      let bestSecDist = Infinity;
      for (let i = 0; i < visibleBodies.length; i++) {
        const { b, edgeDist } = visibleBodies[i];
        if (Math.abs(b.waterY - H) > 0.35 && edgeDist < bestSecDist) {
          bestSecDist = edgeDist;
          secondaryBody = b;
        }
      }
      const H2 = secondaryBody ? secondaryBody.waterY : null;
      _lastActiveBodyId = activeBody.id || null;
      const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const camJumpSq = _camPos.distanceToSquared(_lastCamPos);
      const camTeleported = camJumpSq > 16.0 || _camDir.distanceToSquared(_lastCamDir) > 0.04;
      const camMoved =
        camJumpSq > 1e-4 ||
        _camDir.distanceToSquared(_lastCamDir) > 1e-6 ||
        Math.abs((camera.zoom || 1) - _lastCamZoom) > 2e-4 ||
        Boolean(camera.isOrthographicCamera) !== _lastCamIsOrtho ||
        Math.abs(H - _lastActiveH) > 0.01;
      const isPowerSave = Boolean(budget && (budget.lowQuality || budget.powerSaveMode));
      const stillInt = (budget && budget.isIdle)
        ? ((budget && budget.idleIntervalMs) || 1000)
        : ((budget && budget.stillIntervalMs) || 350);

      if (_hasRenderedOnce && !camTeleported) {
        if (camMoved) {
          if (isPowerSave && (_mirrorFrameCount % 2 !== 0)) {
            _mirrorNeedsSettle = true;
            if (_mt) { _mt.skippedWhileMoving++; _mt.isPowerSave = true; }
            return;
          }
          _mirrorNeedsSettle = false;
        } else if (_mirrorNeedsSettle) {
          _mirrorNeedsSettle = false;
        } else if ((nowMs - _lastMirrorMs) < stillInt) {
          return;
        }
      }

      _lastCamPos.copy(_camPos);
      _lastCamDir.copy(_camDir);
      _lastCamZoom = camera.zoom || 1;
      _lastCamIsOrtho = Boolean(camera.isOrthographicCamera);
      _lastActiveH = H;
      _lastMirrorMs = nowMs;

      _camUp.set(0, 1, 0).transformDirection(camera.matrixWorld);
      const mirrorFar = Math.min(320, Math.max(140, (budget && budget.far) || 240));

      const renderMirrorPlane = (planeH, targetRT, outMat, rtW, rtH) => {
        _vPos.set(_camPos.x, 2 * planeH - _camPos.y, _camPos.z);
        _vTarget.set(
          _camPos.x + _camDir.x * 28,
          2 * planeH - (_camPos.y + _camDir.y * 28),
          _camPos.z + _camDir.z * 28
        );
        _vUp.set(_camUp.x, -_camUp.y, _camUp.z);

        let vCam;
        if (camera.isOrthographicCamera) {
          vCam = vOrthoCam;
          vCam.left = camera.left; vCam.right = camera.right;
          vCam.top = camera.top; vCam.bottom = camera.bottom;
          vCam.near = camera.near; vCam.far = Math.min(camera.far, mirrorFar + 260);
          vCam.zoom = camera.zoom;
          vCam.updateProjectionMatrix();
        } else {
          vCam = vPerspCam;
          vCam.fov = camera.fov; vCam.aspect = camera.aspect;
          vCam.near = camera.near; vCam.far = Math.min(camera.far, mirrorFar);
          vCam.zoom = camera.zoom;
          vCam.updateProjectionMatrix();
        }
        vCam.position.copy(_vPos);
        vCam.up.copy(_vUp);
        vCam.lookAt(_vTarget);
        vCam.updateMatrixWorld(true);
        vCam.matrixWorldInverse.copy(vCam.matrixWorld).invert();

        outMat.set(
          0.5, 0.0, 0.0, 0.5,
          0.0, 0.5, 0.0, 0.5,
          0.0, 0.0, 0.5, 0.5,
          0.0, 0.0, 0.0, 1.0
        );
        outMat.multiply(vCam.projectionMatrix);
        outMat.multiply(vCam.matrixWorldInverse);

        _clipNormal.set(0, 1, 0).transformDirection(vCam.matrixWorldInverse);
        _clipPoint.set(0, planeH - 0.03, 0).applyMatrix4(vCam.matrixWorldInverse);
        _clipPlane.set(_clipNormal.x, _clipNormal.y, _clipNormal.z, -_clipNormal.dot(_clipPoint));
        const e = vCam.projectionMatrix.elements;
        if (vCam.isOrthographicCamera) {
          const s = 2.0 / 360.0;
          e[2]  = _clipPlane.x * s;
          e[6]  = _clipPlane.y * s;
          e[10] = _clipPlane.z * s;
          e[14] = _clipPlane.w * s - 1.0;
        } else {
          _q.x = (Math.sign(_clipPlane.x) + e[8]) / e[0];
          _q.y = (Math.sign(_clipPlane.y) + e[9]) / e[5];
          _q.z = -1.0;
          _q.w = (1.0 + e[10]) / e[14];
          const denom = _clipPlane.dot(_q);
          if (denom > 1e-4) {
            const k = 2.0 / denom;
            e[2]  = _clipPlane.x * k;
            e[6]  = _clipPlane.y * k;
            e[10] = _clipPlane.z * k + 1.0;
            e[14] = _clipPlane.w * k;
          }
        }
        targetRT.viewport.set(0, 0, rtW, rtH);
        targetRT.scissorTest = false;
        renderer.setRenderTarget(targetRT);
        renderer.state.buffers.depth.setMask(true);
        renderer.clear();
        renderer.render(scene, vCam);
      };

      if (_skipCacheScene !== scene) {
        _skipCacheScene = scene;
        _skipNodes = SKIP_MIRROR_NAMES.map((nm) => scene.getObjectByName(nm)).filter(Boolean);
      }
      for (let i = 0; i < _skipNodes.length; i++) _prevSkipVis[i] = _skipNodes[i].visible;
      for (let i = 0; i < bodies.length; i++) {
        _prevBodyMeshVis[i] = bodies[i].mesh.visible;
        _prevBodyBedVis[i] = bodies[i].bedMesh ? bodies[i].bedMesh.visible : false;
      }

      const prevRT = renderer.getRenderTarget();
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      const prevXr = renderer.xr.enabled;

      _inMirrorRender = true;
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].mesh.visible = false;
        if (bodies[i].bedMesh) bodies[i].bedMesh.visible = false;
      }
      for (let i = 0; i < _skipNodes.length; i++) _skipNodes[i].visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.xr.enabled = false;
      try {
        renderMirrorPlane(H, mirrorRT, mirrorMatrix, targetW, targetH);
        if (!_mirrorMsaaChecked) {
          _mirrorMsaaChecked = true;
          const gl = renderer.getContext && renderer.getContext();
          if (gl && mirrorRT.samples > 0 && gl.getError() !== gl.NO_ERROR) {
            _mirrorMsaaDisabled = true;
            mirrorRT.samples = 0;
            mirrorRT.dispose();
          }
        }
        let secRT = null;
        const secW = 512, secH = 256;
        if (H2 !== null) {
          secRT = getSecondaryMirrorRT();
          if (secRT.samples !== mirrorRT.samples && !_mirrorMsaaDisabled) {
            secRT.samples = mirrorRT.samples;
          }
          renderMirrorPlane(H2, secRT, mirrorMatrix2, secW, secH);
        }
        _hasRenderedOnce = true;
        if (_mt) {
          _mt.renders++;
          _mt.lastBodyId = activeBody.id || null;
          _mt.lastRenderMs = nowMs;
          _mt.targetW = targetW;
          _mt.targetH = targetH;
          _mt.isPowerSave = isPowerSave;
        }
        for (let i = 0; i < bodies.length; i++) {
          const samePlane1 = Math.abs(bodies[i].waterY - H) <= 0.35;
          const samePlane2 = !samePlane1 && secRT && Math.abs(bodies[i].waterY - H2) <= 0.35;
          const u = bodies[i].mat.uniforms;
          if (samePlane1) {
            u.uMirrorMap.value = mirrorRT.texture;
            u.uMirrorMatrix.value = mirrorMatrix;
            u.uHasMirror.value = 1.0;
            u.uMirrorUvScale.value.set(1.0, 1.0);
            u.uMirrorTexSize.value = targetW;
            u.uMirrorTexel.value.set(1.0 / targetW, 1.0 / targetH);
          } else if (samePlane2) {
            u.uMirrorMap.value = secRT.texture;
            u.uMirrorMatrix.value = mirrorMatrix2;
            u.uHasMirror.value = 1.0;
            u.uMirrorUvScale.value.set(1.0, 1.0);
            u.uMirrorTexSize.value = secW;
            u.uMirrorTexel.value.set(1.0 / secW, 1.0 / secH);
          } else {
            u.uHasMirror.value = 0.0;
          }
        }
      } finally {
        for (let i = 0; i < bodies.length; i++) {
          bodies[i].mesh.visible = _prevBodyMeshVis[i];
          if (bodies[i].bedMesh) bodies[i].bedMesh.visible = _prevBodyBedVis[i];
        }
        for (let i = 0; i < _skipNodes.length; i++) _skipNodes[i].visible = _prevSkipVis[i];
        renderer.shadowMap.autoUpdate = prevShadowAuto;
        renderer.xr.enabled = prevXr;
        renderer.setRenderTarget(prevRT);
        _inMirrorRender = false;
      }
    };
  })();

  function update(dt, elapsed, envState) {
    for (let i = 0; i < bodies.length; i++) {
      const u = bodies[i].mat.uniforms;
      u.uTime.value = elapsed;
      if (envState) {
        if (envState.sunDir) {
          _tmpSunDir.copy(envState.sunDir).normalize();
          u.uSunDir.value.copy(_tmpSunDir);
        }
        if (envState.sunColor) u.uSunColor.value.copy(envState.sunColor);
        if (envState.skyColor) u.uFogColor.value.copy(envState.skyColor);
        const sunInt = typeof envState.sunInt === 'number' ? envState.sunInt : 2.05;
        if (sunInt < 1.0) {
          u.uEnvTint.value.set(0.24, 0.34, 0.56);
        } else if (envState.sunColor && envState.sunColor.r > 0.98 && envState.sunColor.b < 0.55) {
          u.uEnvTint.value.set(1.16, 0.82, 0.58);
        } else {
          u.uEnvTint.value.set(1.0, 1.0, 1.0);
        }
      }
    }
  }

  return { registerWaterBody, preRender, update };
}
