import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * hibuaa —— 正宗吉卜力水彩厚涂（Nicker Poster Colour）天空与立体积云系统（v2.0 精绘版）
 *
 * 架构与渲染要点：
 * 1. 全屏单三角形（3 顶点、1 DrawCall、frustumCulled: false），depthWrite: false / depthTest: false / renderOrder: -1000：
 *    - 绝不写入深度缓冲，天空像素深度保持 1.0（raw >= 0.9999），100% 保护 pixel-pass.js 的 adjSky 全校外轮廓描边；
 *    - 在离屏 _rt 场景渲染最底层输出线性 HDR 天空，与硬件 4× MSAA、极致 HD-2D 移轴景深（DOF）及辉光（Bloom）天然无缝融合；
 * 2. 预烘焙 512×512 四通道无缝域扭曲球冠 + 菜花细边厚涂云图 DataTexture（4× 像素密度、LinearFilter、禁 Mipmap 防 atan 接缝）：
 *    - R：大尺度柔和融合的主积云穹顶（4×4 + 7×7 域扭曲球冠，消除生硬小球感，塑造舒展大气的入道云体块）；
 *    - G：精细手绘菜花边缘与厚涂笔触浮雕（11×11 + 21×21 + 32×32 高频微卷，彻底消除粗糙马赛克/模糊糊边）；
 *    - B：高空干刷水彩拉丝卷云；
 *    - A：360° 有机云岛群落包络（宏伟云堡 + 舒展蓝天呼吸走廊）；
 * 3. 吉卜力四阶厚涂体块光影：暖象牙金受光顶冠 → 澄澈雪白亮面 → 清透天青蓝灰中影 → 淡钴蓝平云底 + 暖地平天光反弹，
 *    绝无脏灰或泥泞紫斑，晴空清爽明亮、晚霞流金珊瑚丝滑通透、星夜轻盈省耗；
 * 4. 严格防底板下方穿帮：rayDir.y <= 0.0 时极速返回纯净空气底色，云层与微星仅在 rayDir.y > 0.015 以上浮现；
 * 5. 严格遵循 #452 移动端 GLSL 兼容性：零数组构造器、零 WebGL2 专用语法。
 */

function createSeamlessCloudTexture(size = 512) {
  const nPixels = size * size;
  const fR = new Float32Array(nPixels);
  const fG = new Float32Array(nPixels);
  const fB = new Float32Array(nPixels);
  const fA = new Float32Array(nPixels);

  const hash2 = (ix, iy, seed) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  const sMax = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  };

  // C2 五次平滑周期二维值噪声（整数周期，X/Y 双向 100% 数学无缝）
  const pNoise = (u, v, periodX, periodY, seed) => {
    const fx = u * periodX;
    const fy = v * periodY;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
    const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);

    const ix0 = ((x0 % periodX) + periodX) % periodX;
    const ix1 = (ix0 + 1) % periodX;
    const iy0 = ((y0 % periodY) + periodY) % periodY;
    const iy1 = (iy0 + 1) % periodY;

    const n00 = hash2(ix0, iy0, seed);
    const n10 = hash2(ix1, iy0, seed);
    const n01 = hash2(ix0, iy1, seed);
    const n11 = hash2(ix1, iy1, seed);

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };

  // 预计算每个网格单元的球心与半径，把 512×512 烘焙耗时压至 ~25ms！
  const buildWorleyGrid = (cellsX, cellsY, seed, radMin, radSpan) => {
    const total = cellsX * cellsY;
    const ox = new Float32Array(total);
    const oy = new Float32Array(total);
    const invRad = new Float32Array(total);
    for (let iy = 0; iy < cellsY; iy++) {
      for (let ix = 0; ix < cellsX; ix++) {
        const k = iy * cellsX + ix;
        ox[k] = 0.14 + hash2(ix, iy, seed) * 0.72;
        oy[k] = 0.14 + hash2(ix, iy, seed + 19) * 0.72;
        invRad[k] = 1.0 / (radMin + hash2(ix, iy, seed + 41) * radSpan);
      }
    }
    return { cellsX, cellsY, ox, oy, invRad };
  };

  const sampleWorleyGrid = (u, v, grid, kSmooth) => {
    const cxN = grid.cellsX;
    const cyN = grid.cellsY;
    const fx = u * cxN;
    const fy = v * cyN;
    const gx = Math.floor(fx);
    const gy = Math.floor(fy);
    let best = 0.0;
    for (let dy = -1; dy <= 1; dy++) {
      const cy = gy + dy;
      const iy = ((cy % cyN) + cyN) % cyN;
      const row = iy * cxN;
      for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx;
        const ix = ((cx % cxN) + cxN) % cxN;
        const k = row + ix;
        const ddx = (fx - (cx + grid.ox[k])) * grid.invRad[k];
        const ddy = (fy - (cy + grid.oy[k])) * grid.invRad[k];
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < 1.0) {
          // 饱满圆润的平滑云穹（略带柔弧收口，融合厚涂笔触感，拒绝生硬圆泡泡）
          const dome = Math.sqrt(1.0 - d2);
          best = sMax(best, dome, kSmooth);
        }
      }
    }
    return best;
  };

  const gBig1 = buildWorleyGrid(4, 4, 11, 0.62, 0.36);
  const gBig2 = buildWorleyGrid(7, 7, 29, 0.56, 0.34);
  const gMed1 = buildWorleyGrid(11, 11, 47, 0.54, 0.34);
  const gFine = buildWorleyGrid(20, 20, 67, 0.52, 0.34);

  let minR = 9, maxR = -9, minG = 9, maxG = -9, minB = 9, maxB = -9, minA = 9, maxA = -9;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      // 柔和域扭曲（让圆球云冠自然流动成手绘入道云的翻卷云团，打破机械圆圈感！）
      const wX = (pNoise(u, v, 5, 5, 173) - 0.5) * 0.055;
      const wY = (pNoise(u, v, 5, 5, 197) - 0.5) * 0.055;
      const wu = u + wX;
      const wv = v + wY;

      // R: 大尺度舒展柔和的厚涂主云体（4×4 + 7×7 平滑融合穹顶 + 低频云雾过渡）
      const r = sampleWorleyGrid(wu, wv, gBig1, 0.22) * 0.58
              + sampleWorleyGrid(wu, wv, gBig2, 0.16) * 0.28
              + pNoise(wu, wv, 6, 6, 211) * 0.14;

      // G: 精细手绘菜花边缘与顶冠笔触纹理（11×11 + 20×20 + 32×32 高频微卷，轮廓清晰灵动！）
      const wX2 = (pNoise(u, v, 10, 10, 229) - 0.5) * 0.024;
      const wY2 = (pNoise(u, v, 10, 10, 251) - 0.5) * 0.024;
      const g = sampleWorleyGrid(u + wX2, v + wY2, gMed1, 0.14) * 0.50
              + sampleWorleyGrid(u + wX2 * 0.6, v + wY2 * 0.6, gFine, 0.11) * 0.34
              + pNoise(u + wX2, v + wY2, 32, 32, 271) * 0.16;

      // B: 高空丝滑水彩干刷卷云（柔和斜向拉丝笔触）
      const warpB = (pNoise(u, v, 4, 5, 83) - 0.5) * 0.18;
      const b = pNoise(u + warpB, v, 3, 10, 97) * 0.52
              + pNoise(u + warpB * 0.6, v + warpB * 0.35, 7, 22, 113) * 0.32
              + pNoise(u, v + warpB * 0.5, 14, 42, 139) * 0.16;

      // A: 环绕地平线 360° 的宏伟云群分布包络（错落有致的主云堡 + 充沛净蓝天走廊）
      const a = pNoise(u, v, 4, 2, 131) * 0.52
              + pNoise(u, v, 7, 4, 151) * 0.32
              + pNoise(u, v, 12, 6, 167) * 0.16;

      fR[idx] = r; if (r < minR) minR = r; if (r > maxR) maxR = r;
      fG[idx] = g; if (g < minG) minG = g; if (g > maxG) maxG = g;
      fB[idx] = b; if (b < minB) minB = b; if (b > maxB) maxB = b;
      fA[idx] = a; if (a < minA) minA = a; if (a > maxA) maxA = a;
    }
  }

  // 全动态范围归一化到 [0, 255]
  const data = new Uint8Array(nPixels * 4);
  const invR = 1 / Math.max(1e-4, maxR - minR);
  const invG = 1 / Math.max(1e-4, maxG - minG);
  const invB = 1 / Math.max(1e-4, maxB - minB);
  const invA = 1 / Math.max(1e-4, maxA - minA);
  for (let i = 0; i < nPixels; i++) {
    const o = i * 4;
    data[o + 0] = Math.max(0, Math.min(255, Math.round((fR[i] - minR) * invR * 255)));
    data[o + 1] = Math.max(0, Math.min(255, Math.round((fG[i] - minG) * invG * 255)));
    data[o + 2] = Math.max(0, Math.min(255, Math.round((fB[i] - minB) * invB * 255)));
    data[o + 3] = Math.max(0, Math.min(255, Math.round((fA[i] - minA) * invA * 255)));
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let _sharedCloudTex = null;
function getSharedCloudTexture() {
  if (!_sharedCloudTex) {
    _sharedCloudTex = createSeamlessCloudTexture(512);
  }
  return _sharedCloudTex;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform vec3 uCamFwd;
  uniform vec2 uPerspScale;

  varying vec3 vRayDir;

  void main() {
    vRayDir = uCamFwd
      + uCamRight * (position.x * uPerspScale.x)
      + uCamUp * (position.y * uPerspScale.y);
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uCloudTex;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform vec3 uTimeMood; // (day, sunset, night)
  uniform float uTime;
  uniform float uUltraMode;
  uniform float uOvercast;

  varying vec3 vRayDir;

  // 纯代数无数组构造器 3D 哈希（仅用于夜晚克制稀疏微星，全端 WebGL1/2 兼容）
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  float sMin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  // 正宗吉卜力厚涂入道云场（返回 vec4(sdf, hNorm, macroDome, finePuff)）
  // 宏伟金字塔状多层积云堡 + 清晰平云底 + 高频细腻菜花笔触轮廓，兼具宏大空间感与手绘动画清澈质感！
  vec4 evalHeroCumulus(float u, float y, float t) {
    if (y <= 0.015 || y >= 0.46) return vec4(-1.0, 0.0, 0.5, 0.5);

    // 环绕 360° 的宏伟云群构图（5 座主云堡 + 错落副云岛 + 宽阔通透晴空呼吸感）
    vec4 bankTex = texture2D(uCloudTex, vec2(u + 0.14, 0.28));
    float wave5 = 0.5 + 0.5 * sin(u * 31.4159 - 0.55);
    float wave3 = 0.5 + 0.5 * cos(u * 18.8496 + 1.05);
    float macro = bankTex.a * 0.52 + wave5 * 0.30 + wave3 * 0.18;
    float bank = smoothstep(0.28, 0.80, macro);
    // 顶部尖峰云塔包络（让部分云堡高耸成宫崎骏招牌“天空之城”立体入道云！）
    float towerPeak = smoothstep(0.56, 0.90, macro);

    // 轻盈平稳的水彩平云底（~2.8°~3.6° 柔和舒展）+ 阶梯耸立的入道云堡峰（高耸至 ~14°~24°）
    float baseY = 0.048 + 0.008 * sin(u * 25.1327 + 0.4);
    float towerH = 0.042 + bank * 0.145 + towerPeak * 0.105;
    float hNorm = clamp((y - baseY) / max(0.028, towerH), 0.0, 1.65);

    // 三频段无缝采样（大云体 3× + 中菜花团 6× + 精细手绘微卷边 13×，4×纹理分辨率 = 8×清晰度！）
    float drift = t * 0.00022;
    vec4 pBig  = texture2D(uCloudTex, vec2(u * 3.0 + drift, y * 0.86 + 0.14));
    vec4 pMed  = texture2D(uCloudTex, vec2(u * 6.0 - drift * 0.45, y * 1.65 + 0.42));
    vec4 pFine = texture2D(uCloudTex, vec2(u * 13.0 + drift * 0.70, y * 3.40 + 0.68));

    // 平滑大云体（驱动干净大片厚涂体块光影，杜绝零碎斑点！）
    float macroDome = pBig.r * 0.68 + pMed.r * 0.32;
    // 细腻菜花笔触细节（雕琢边缘圆弧凹凸与顶冠暖白高光绒边！）
    float finePuff = pBig.g * 0.46 + pMed.g * 0.36 + pFine.g * 0.18;

    // 阶梯收束的吉卜力入道云轮廓：底部宽厚舒展，中段层叠凸起，顶冠细密菜花蓬松绽放
    float taper = hNorm * 0.50 + hNorm * hNorm * 0.28;
    float edgeSculpt = macroDome * 0.56 + finePuff * 0.44;
    float bodySdf = (bank * 0.38 + towerPeak * 0.10 + edgeSculpt * 0.82 - 0.58) - taper;

    // 轻盈水平平云底（底部略带柔和风拂微弧，绝无下方脏乱垂滴）
    float flatBaseSdf = (y - (baseY - (pMed.r - 0.5) * 0.011)) * 6.4;
    float sdf = sMin(bodySdf, flatBaseSdf, 0.095);

    // 严守地平线隔离：y <= 0.016 严格为空，绝不渗入模型底板下方
    float horSafe = smoothstep(0.016, 0.044, y);
    sdf = mix(-0.5, sdf, horSafe);

    return vec4(sdf, clamp(hNorm, 0.0, 1.0), clamp(macroDome, 0.0, 1.0), clamp(finePuff, 0.0, 1.0));
  }

  // 远景柔和低空云带（主云堡后方的粉彩淡蓝远云山脊，营造开阔天地纵深与空气透视！）
  float evalFarCumulus(float u, float y, float t) {
    if (y <= 0.016 || y >= 0.25) return 0.0;
    vec4 ridgeTex = texture2D(uCloudTex, vec2(u + 0.43, 0.72));
    float ridge = smoothstep(0.24, 0.76, ridgeTex.a * 0.60 + ridgeTex.r * 0.40);
    float baseY = 0.028;
    float peakH = 0.028 + ridge * 0.125;
    float h = clamp((y - baseY) / max(0.02, peakH), 0.0, 1.45);
    vec4 p = texture2D(uCloudTex, vec2(u * 4.0 - t * 0.00014, y * 1.12 + 0.52));
    vec4 pf = texture2D(uCloudTex, vec2(u * 9.0 - t * 0.00014, y * 2.40 + 0.24));
    float body = (ridge * 0.42 + p.r * 0.44 + p.g * 0.22 + pf.g * 0.10 - 0.56) - h * 0.62;
    float baseCut = (y - baseY) * 7.2;
    float sdf = sMin(body, baseCut, 0.085);
    return smoothstep(0.002, 0.026, sdf) * smoothstep(0.016, 0.044, y);
  }

  // 夜晚高空克制稀疏微星（平滑球面单元，角半径 >= 1.6px 零旋转闪烁）
  vec3 evalNightStars(vec3 rd, float t) {
    if (rd.y <= 0.065) return vec3(0.0);
    float elevMask = smoothstep(0.065, 0.20, rd.y);
    vec3 acc = vec3(0.0);

    vec3 s1 = rd * 42.0;
    vec3 id1 = floor(s1);
    vec3 rnd1 = hash33(id1);
    if (rnd1.x > 0.83) {
      vec3 c1 = id1 + 0.22 + rnd1 * 0.56;
      float d1 = length(s1 - c1);
      float b1 = smoothstep(0.140, 0.024, d1);
      float tw1 = 0.74 + 0.26 * sin(t * (1.1 + rnd1.y * 1.4) + rnd1.z * 6.2831);
      vec3 tint1 = mix(vec3(0.72, 0.85, 1.00), vec3(1.00, 0.92, 0.74), rnd1.y);
      acc += tint1 * b1 * b1 * tw1 * 0.40;
    }

    vec3 s2 = rd * 74.0 + vec3(11.3, 7.1, -5.7);
    vec3 id2 = floor(s2);
    vec3 rnd2 = hash33(id2);
    if (rnd2.x > 0.88) {
      vec3 c2 = id2 + 0.24 + rnd2 * 0.52;
      float d2 = length(s2 - c2);
      float b2 = smoothstep(0.155, 0.028, d2);
      float tw2 = 0.78 + 0.22 * sin(t * (0.9 + rnd2.z * 1.1) + rnd2.y * 6.2831);
      vec3 tint2 = mix(vec3(0.68, 0.82, 1.00), vec3(0.95, 0.97, 1.00), rnd2.z);
      acc += tint2 * b2 * b2 * tw2 * 0.18;
    }

    return acc * elevMask;
  }

  float safePow(float x, float p) {
    return x > 1e-4 ? pow(x, p) : 0.0;
  }

  void main() {
    vec3 rd = normalize(vRayDir);

    // 严防底板下方穿帮：视线向下（含全部平行透视等轴俯瞰 3D 模型底板四周空域）
    // 立即返回纯净柔和空气底色（零云团、零星点、与 uFogColor 无缝衔接）
    if (rd.y <= -0.002) {
      float downT = smoothstep(0.0, 0.85, -rd.y);
      vec3 dayAir = mix(uFogColor, uFogColor * vec3(0.968, 0.982, 1.008), downT * 0.40);
      vec3 setAir = mix(uFogColor, uFogColor * vec3(0.968, 0.952, 0.985), downT * 0.32);
      vec3 ngtAir = mix(uFogColor, uFogColor * vec3(0.900, 0.920, 0.965), downT * 0.32);
      vec3 belowCol = dayAir * uTimeMood.x + setAir * uTimeMood.y + ngtAir * uTimeMood.z;
      gl_FragColor = vec4(belowCol, 1.0);
      return;
    }

    float y = max(rd.y, 0.0);
    vec3 sunDir = normalize(uSunDir);
    vec2 hRd = normalize(rd.xz + vec2(1e-6, 0.0));
    vec2 hSun = normalize(sunDir.xz + vec2(1e-6, 0.0));
    float sunDot = dot(rd, sunDir);
    float sunAzW = smoothstep(-0.25, 1.0, dot(hRd, hSun));

    // =========================================================================
    // 1. 三时段吉卜力水彩天幕渐变（uniform 分支零分歧，黄昏/夜晚跳过未激活时段 ALU 提速 ~35%！）
    // =========================================================================
    float gradMid = smoothstep(0.008, 0.155, y);
    float gradTop = smoothstep(0.105, 0.400, y);
    float gradZen = smoothstep(0.280, 0.880, y);
    vec3 sunsetOrbDir = normalize(vec3(sunDir.x, min(sunDir.y, 0.195), sunDir.z));
    vec3 moonVisDir = normalize(vec3(sunDir.x, 0.185, sunDir.z));
    float moonDot = max(dot(rd, moonVisDir), 0.0);
    float moonHalo = 0.0;
    vec3 skyCol = vec3(0.0);

    if (uTimeMood.x > 0.01) {
      // 白天（晴空）
      vec3 dayHor = mix(uFogColor, vec3(0.750, 0.905, 0.945), smoothstep(0.0, 0.052, y) * (0.35 + 0.45 * sunAzW));
      vec3 dayMid = vec3(0.145, 0.470, 0.925);
      vec3 dayHigh = vec3(0.044, 0.235, 0.730);
      vec3 dayZen = vec3(0.022, 0.135, 0.530);
      vec3 skyDay = mix(dayHor, dayMid, gradMid);
      skyDay = mix(skyDay, dayHigh, gradTop);
      skyDay = mix(skyDay, dayZen, gradZen * 0.78);
      float daySunGlow = safePow(max(sunDot, 0.0), 5.0) * (0.16 + 0.08 * uUltraMode) + safePow(max(sunDot, 0.0), 26.0) * (0.22 + 0.24 * uUltraMode);
      float daySunCore = smoothstep(0.9985, 0.9996, max(sunDot, 0.0)) * 0.95 * uUltraMode;
      skyDay += (vec3(1.00, 0.94, 0.80) * daySunGlow + vec3(1.45, 1.36, 1.12) * daySunCore) * smoothstep(0.0, 0.08, y);
      skyCol += skyDay * uTimeMood.x;
    }
    if (uTimeMood.y > 0.01) {
      // 黄昏（新海诚暮金晚霞：暖杏金地平线 -> 蜜桃珊瑚粉 -> 薰衣草暮紫过渡 -> 暮靛蓝天顶）
      vec3 setHor = mix(uFogColor, vec3(1.050, 0.595, 0.305), smoothstep(0.0, 0.055, y) * (0.34 + 0.56 * sunAzW));
      vec3 setMid = mix(vec3(0.425, 0.275, 0.485), vec3(0.865, 0.375, 0.335), sunAzW * 0.72 + 0.14);
      vec3 setHigh = vec3(0.115, 0.142, 0.385);
      vec3 setZen = vec3(0.045, 0.075, 0.260);
      vec3 skySet = mix(setHor, setMid, smoothstep(0.012, 0.135, y));
      skySet = mix(skySet, setHigh, smoothstep(0.100, 0.320, y));
      skySet = mix(skySet, setZen, gradZen * 0.80);
      float setOrbDot = max(dot(rd, sunsetOrbDir), 0.0);
      float setHalo = safePow(setOrbDot, 4.5) * (0.24 + 0.16 * uUltraMode) + safePow(setOrbDot, 28.0) * (0.38 + 0.42 * uUltraMode);
      float setCore = smoothstep(0.9978, 0.9994, setOrbDot) * (0.62 + 1.18 * uUltraMode);
      skySet += (vec3(1.16, 0.62, 0.26) * setHalo + vec3(1.52, 1.12, 0.66) * setCore) * smoothstep(0.006, 0.042, y);
      skyCol += skySet * uTimeMood.y;
    }
    if (uTimeMood.z > 0.01) {
      // 夜晚（清澈星夜：深海宝蓝藏青渐变夜空 + 清雅月晕 + 稀疏闪烁星海）
      vec3 ngtHor = uFogColor;
      vec3 ngtMid = vec3(0.009, 0.020, 0.054);
      vec3 ngtZen = vec3(0.0035, 0.0085, 0.028);
      vec3 skyNgt = mix(ngtHor, ngtMid, smoothstep(0.010, 0.175, y));
      skyNgt = mix(skyNgt, ngtZen, smoothstep(0.150, 0.620, y));
      moonHalo = safePow(moonDot, 10.0) * 0.040 + safePow(moonDot, 72.0) * 0.082;
      float moonDisc = smoothstep(0.99970, 0.99988, moonDot) * 0.62;
      skyNgt += (vec3(0.46, 0.68, 1.00) * moonHalo + vec3(0.92, 0.96, 1.00) * moonDisc) * smoothstep(0.02, 0.070, y);
      skyNgt += evalNightStars(rd, uTime) * 1.18;
      skyCol += skyNgt * uTimeMood.z;
    }

    // =========================================================================
    // 2. 极缓慢轻盈顺风飘移（环绕方位角 u ∈ [0, 1)，100% 周期无缝）
    // =========================================================================
    float u = atan(rd.z, rd.x) * 0.15915494 + 0.5 + uTime * 0.00025;

    // =========================================================================
    // 3. 高空轻盈手绘水彩干刷丝卷云（高分辨率柔丝笔触，晴空清爽白丝 / 晚霞流金珊瑚丝）
    // =========================================================================
    if (y > 0.11) {
      vec2 cProj = rd.xz / (y + 0.46);
      vec2 cUv1 = vec2(cProj.x * 0.15 + cProj.y * 0.06 + uTime * 0.00042, -cProj.x * 0.06 + cProj.y * 0.22);
      vec2 cUv2 = vec2(cProj.x * 0.28 - cProj.y * 0.10 + uTime * 0.00028, cProj.x * 0.10 + cProj.y * 0.36);
      float cStreak = texture2D(uCloudTex, cUv1).b * 0.68 + texture2D(uCloudTex, cUv2).b * 0.32;
      float cirrus = smoothstep(0.55, 0.84, cStreak) * smoothstep(0.11, 0.26, y) * (1.0 - smoothstep(0.68, 0.96, y) * 0.38);
      if (cirrus > 0.005) {
        vec3 cirCol = vec3(0.0);
        if (uTimeMood.x > 0.01) cirCol += mix(vec3(0.84, 0.93, 1.00), vec3(1.04, 1.02, 0.97), 0.48 + 0.42 * sunAzW) * uTimeMood.x;
        if (uTimeMood.y > 0.01) cirCol += mix(vec3(0.74, 0.44, 0.56), vec3(1.22, 0.72, 0.42), 0.35 + 0.58 * sunAzW) * uTimeMood.y;
        if (uTimeMood.z > 0.01) cirCol += vec3(0.022, 0.040, 0.080) * (1.0 + moonHalo * 10.0) * uTimeMood.z;
        float cirAlpha = cirrus * (0.24 * uTimeMood.x + 0.34 * uTimeMood.y + 0.14 * uTimeMood.z);
        skyCol = mix(skyCol, cirCol, cirAlpha);
      }
    }

    // =========================================================================
    // 4. 远景低空柔和粉彩云带（清爽空气透视，夜晚跳过低空厚云采样省去整套远云开销！）
    // =========================================================================
    if (uTimeMood.z < 0.98) {
      float farCov = evalFarCumulus(u, y, uTime);
      if (farCov > 0.005) {
        float farLit = smoothstep(0.028, 0.135, y);
        vec3 farCol = vec3(0.0);
        if (uTimeMood.x > 0.01) farCol += mix(vec3(0.54, 0.76, 0.96), vec3(0.97, 0.98, 0.97), farLit) * uTimeMood.x;
        if (uTimeMood.y > 0.01) farCol += mix(vec3(0.42, 0.30, 0.52), vec3(1.08, 0.66, 0.44), farLit * (0.46 + 0.54 * sunAzW)) * uTimeMood.y;
        float farHaze = smoothstep(0.016, 0.095, y);
        float farAlpha = farCov * (0.50 * uTimeMood.x + 0.52 * uTimeMood.y);
        skyCol = mix(skyCol, mix(uFogColor, farCol, farHaze), farAlpha);
      }
    }

    // =========================================================================
    // 5. 正宗吉卜力厚涂主积云（四阶纯净 Nicker 水彩体块明暗 + 锐利手绘菜花边缘！）
    //    夜晚仍走单次轻量月晕薄云跳过双步光追，保证全校黄昏/夜晚稳 60 FPS！
    // =========================================================================
    vec4 hero = evalHeroCumulus(u, y, uTime);
    float sdf = hero.x;
    if (sdf > 0.0) {
      float hNorm = hero.y;
      float macroDome = hero.z;
      float finePuff = hero.w;
      vec3 cloudCol = vec3(0.0);

      if (uTimeMood.z > 0.98) {
        // 夜晚轻量月光薄云（零二次采样、清雅通透不抢校园灯火）
        float ngtLit = clamp(0.28 + (hNorm - 0.25) * 0.58 + (macroDome - 0.5) * 0.36 + (finePuff - 0.5) * 0.16, 0.0, 1.0);
        vec3 cNgtSh = vec3(0.011, 0.022, 0.052);
        vec3 cNgtHi = vec3(0.028, 0.050, 0.096) + vec3(0.058, 0.082, 0.132) * safePow(moonDot, 3.2);
        cloudCol = mix(cNgtSh, cNgtHi, ngtLit);
      } else {
        vec2 hTan = vec2(-hRd.y, hRd.x);
        float duSun = dot(sunDir.xz, hTan) * 0.0046;
        float dySun = max(sunDir.y, 0.42) * 0.026;
        vec4 s1v = evalHeroCumulus(u + duSun, y + dySun, uTime);
        float s1 = max(0.0, s1v.x);
        float s2 = max(0.0, evalHeroCumulus(u + duSun * 2.1, y + dySun * 2.1, uTime).x);

        // 干净大云体方向光坡度（使用平滑 macroDome 差值，塑造正宗宫崎骏厚涂立体云体块！）
        float macroLobeLit = clamp((macroDome - s1v.z) * 1.48, -0.42, 0.56);
        // 顶部向阳面与边缘柔光（勾勒清晰的向阳厚涂边缘与叠层轮廓！）
        float topSlope = clamp((sdf - s1) * 3.35, -0.34, 0.58);
        float selfShadow = clamp(s1 * 2.15 + s2 * 1.40 - sdf * 0.90, 0.0, 0.90);
        // 精细菜花团点亮迎光小鼓包（塑造手绘厚涂笔触层次！）
        float crownSculpt = (finePuff - 0.46) * 0.38 * smoothstep(0.10, 0.62, hNorm);

        float rawLit = clamp(
          0.24 + topSlope * 0.82 + macroLobeLit * 0.78 + (hNorm - 0.28) * 0.72 + (macroDome - 0.50) * 0.44 + crownSculpt - selfShadow * 0.48 + max(sunDot, 0.0) * 0.14,
          0.0, 1.0
        );

        // 正宗吉卜力四阶丝滑厚涂明暗色阶（保留大气水彩笔触体块感，杜绝粗糙生硬断层！）
        float step1 = smoothstep(0.18, 0.34, rawLit);
        float step2 = smoothstep(0.44, 0.62, rawLit);
        float step3 = smoothstep(0.70, 0.86, rawLit);
        float paintLit = mix(rawLit, step1 * 0.34 + step2 * 0.40 + step3 * 0.26, 0.60);

        float midMask  = smoothstep(0.08, 0.46, paintLit);
        float litMask  = smoothstep(0.40, 0.76, paintLit);
        float rimMask  = smoothstep(0.70, 0.95, paintLit);

        if (uTimeMood.x > 0.01) {
          // 晴空吉卜力四阶厚涂色板：清透天青钴蓝影 -> 鲜亮淡矢车菊蓝中影 -> 纯净雪白亮面 -> 暖象牙奶油受光顶冠！
          vec3 cDayDeep  = vec3(0.305, 0.520, 0.855);
          vec3 cDayMid   = vec3(0.585, 0.760, 0.950);
          vec3 cDayWhite = vec3(0.985, 0.992, 0.996);
          vec3 cDayCrown = vec3(1.150, 1.108, 1.012);
          vec3 cDay = mix(cDayDeep, cDayMid, midMask);
          cDay = mix(cDay, cDayWhite, litMask);
          cDay = mix(cDay, cDayCrown, rimMask * (0.65 + 0.35 * finePuff));
          // 轻盈平云底受地平暖天光漫反射，让大云团清澈漂浮、毫无压抑厚重感！
          float baseBounce = (1.0 - smoothstep(0.0, 0.22, hNorm)) * (1.0 - litMask * 0.75);
          cDay = mix(cDay, vec3(0.66, 0.84, 0.97), baseBounce * 0.28);
          // 迎阳细腻银白亮边（仅沿向阳菜花轮廓轻盈发亮）
          float edgeRim = (1.0 - smoothstep(0.008, 0.095, sdf)) * smoothstep(0.28, 0.85, hNorm);
          float silverDay = (safePow(max(sunDot, 0.0), 3.6) * 0.72 + edgeRim * 0.32) * smoothstep(0.35, 0.88, paintLit);
          cDay += vec3(0.14, 0.12, 0.06) * silverDay;
          cloudCol += cDay * uTimeMood.x;
        }
        if (uTimeMood.y > 0.01) {
          // 晚霞吉卜力/新海诚清澈流金色板：柔暮蓝紫底影 -> 蜜桃蔷薇中过渡 -> 暖杏珊瑚亮面 -> 流金灿橘受光顶冠（零泥泞脏紫斑！）
          vec3 cSetDeep  = vec3(0.285, 0.245, 0.485);
          vec3 cSetMid   = mix(vec3(0.640, 0.400, 0.545), vec3(0.865, 0.485, 0.455), 0.28 + 0.62 * sunAzW);
          vec3 cSetLit   = mix(vec3(0.985, 0.620, 0.455), vec3(1.165, 0.705, 0.415), 0.25 + 0.68 * sunAzW);
          vec3 cSetCrown = mix(vec3(1.180, 0.820, 0.500), vec3(1.420, 0.905, 0.440), 0.25 + 0.70 * sunAzW);
          vec3 cSet = mix(cSetDeep, cSetMid, midMask);
          cSet = mix(cSet, cSetLit, litMask);
          cSet = mix(cSet, cSetCrown, rimMask);
          float baseWarm = (1.0 - smoothstep(0.0, 0.22, hNorm)) * (0.45 + 0.55 * sunAzW);
          cSet = mix(cSet, vec3(0.92, 0.54, 0.42), baseWarm * 0.22);
          float rimSet = safePow(max(dot(rd, sunsetOrbDir), 0.0), 2.8) * smoothstep(0.26, 0.86, paintLit);
          cSet += vec3(0.36, 0.19, 0.06) * rimSet;
          cloudCol += cSet * uTimeMood.y;
        }
      }

      float aerial = smoothstep(0.020, 0.078, y);
      cloudCol = mix(uFogColor, cloudCol, mix(0.50, 1.0, aerial));

      // 手绘厚涂清脆羽化轮廓（抗锯齿细腻自然，彻底告别粗糙厚重模糊边！）
      float edgeCov = smoothstep(0.002, 0.019, sdf);
      float nightAtten = mix(1.0, 0.24, uTimeMood.z);
      float cloudAlpha = edgeCov * 0.97 * nightAtten;
      skyCol = mix(skyCol, cloudCol, cloudAlpha);
    }

    // 紧贴地平线极薄空气薄雾，确保远景建筑/树冠雾化与天际 100% 无断层衔接
    if (uOvercast > 0.005) {
      float ovLum = dot(skyCol, vec3(0.299, 0.587, 0.114));
      vec3 ovMuted = mix(skyCol, vec3(ovLum) * vec3(0.95, 0.98, 1.03), uOvercast * 0.56);
      vec3 ovWash = mix(uFogColor * vec3(0.97, 0.99, 1.02), uFogColor * vec3(0.84, 0.89, 0.95), smoothstep(0.05, 0.65, y));
      float ovMix = uOvercast * (0.46 + 0.18 * smoothstep(0.0, 0.35, y)) * (1.0 - uTimeMood.z * 0.45);
      skyCol = mix(ovMuted, ovWash, ovMix);
    }
    float horVeil = 1.0 - smoothstep(0.0, 0.034, y);
    skyCol = mix(skyCol, uFogColor, horVeil * 0.85);

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

export class CampusGhibliSky {
  constructor(scene) {
    this.scene = scene;
    this.timePreset = 'day';
    this._camRight = new THREE.Vector3(1, 0, 0);
    this._camUp = new THREE.Vector3(0, 1, 0);
    this._camFwd = new THREE.Vector3(0, 0, -1);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
    );

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uCloudTex: { value: getSharedCloudTexture() },
        uCamRight: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uCamFwd: { value: new THREE.Vector3(0, 0, -1) },
        uPerspScale: { value: new THREE.Vector2(0, 0) },
        uSunDir: { value: new THREE.Vector3(110, 148, 82).normalize() },
        uFogColor: { value: new THREE.Color(0xd4eeff) },
        uTimeMood: { value: new THREE.Vector3(1, 0, 0) },
        uTime: { value: 0 },
        uUltraMode: { value: 0 },
        uOvercast: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.material.userData.noPixelShade = true;

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'Campus_Ghibli_Sky';
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.userData.noPixelShade = true;
    this.mesh.userData.noBuildingFade = true;
    this.mesh.userData.noBatch = true;
    // 每次渲染前按当前相机实时同步射线基向量（无论主相机还是水面倒影虚拟反射相机 vCam 都能 1:1 实时映出蓝天与吉卜力积云！）
    this.mesh.onBeforeRender = (_renderer, _scene, renderCam) => {
      if (renderCam) this._syncCameraUniforms(renderCam);
    };

    if (scene) {
      scene.add(this.mesh);
    }
  }

  _syncCameraUniforms(camera) {
    const u = this.material.uniforms;
    const e = camera.matrixWorld.elements;
    this._camRight.set(e[0], e[1], e[2]).normalize();
    this._camUp.set(e[4], e[5], e[6]).normalize();
    this._camFwd.set(-e[8], -e[9], -e[10]).normalize();

    u.uCamRight.value.copy(this._camRight);
    u.uCamUp.value.copy(this._camUp);
    u.uCamFwd.value.copy(this._camFwd);

    if (camera.isOrthographicCamera) {
      u.uPerspScale.value.set(0, 0);
    } else {
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera.fov || 36) * 0.5));
      const asp = Math.max(0.25, camera.aspect || 1.6);
      u.uPerspScale.value.set(tanHalfFov * asp, tanHalfFov);
    }
  }

  setTimePreset(preset = 'day') {
    this.timePreset = preset;
    const m = this.material.uniforms.uTimeMood.value;
    if (preset === 'sunset') m.set(0, 1, 0);
    else if (preset === 'night') m.set(0, 0, 1);
    else m.set(1, 0, 0);
  }

  setUltraMode(on = false) {
    if (this.material?.uniforms?.uUltraMode) {
      this.material.uniforms.uUltraMode.value = on ? 1.0 : 0.0;
    }
  }

  setOvercast(amount = 0) {
    if (this.material?.uniforms?.uOvercast) {
      this.material.uniforms.uOvercast.value = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    }
  }

  setVisible(visible) {
    this.mesh.visible = !!visible;
  }

  update(camera, elapsedSec = 0, opts = null) {
    if (opts && typeof opts.visible === 'boolean') {
      this.mesh.visible = opts.visible;
    }
    if (!this.mesh.visible || !camera) return;

    this._syncCameraUniforms(camera);
    const u = this.material.uniforms;

    if (opts?.sunDir) {
      u.uSunDir.value.copy(opts.sunDir).normalize();
    }
    if (opts?.fogColor) {
      u.uFogColor.value.copy(opts.fogColor);
    }
    u.uTime.value = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  }

  dispose() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
