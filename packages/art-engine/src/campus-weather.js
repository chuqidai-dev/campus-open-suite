import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * hibuaa —— 全校实时城市天气 3D 渲染与氛围系统（v1.0）
 *
 * 设计要点：
 * 1. 所有校区天气均由当前校区所在城市真实气象自动同步（/api/weather?campus=<id>），不提供手动切换；
 * 2. 轻量 1-DrawCall 3D 雨丝（THREE.LineSegments）与通用飘雪（THREE.Points，非学院路校区降雪时启用；
 *    学院路降雪时由 campus-snow.js 提供完整积雪+脚印+堆雪人体验）；
 * 3. 水彩吉卜力风格氛围调制（getWeatherAtmosphereMod）：晴天参数全为 1.0/0.0，100% 零改动；
 *    多云/阴/雾/雨/雪温和柔化天空、雾距与太阳直射强度，避免暗沉发灰，且零同平面网格闪烁；
 * 4. 室内空间（inInterior）自动隐藏全部室外雨雪粒子，省电模式自动减半粒子密度。
 */

const VALID_KINDS = new Set(['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow']);

export function normalizeWeatherKind(raw) {
  const k = String(raw || '').trim().toLowerCase();
  return VALID_KINDS.has(k) ? k : 'clear';
}

export function getWeatherBadgeGlyph(kind) {
  switch (normalizeWeatherKind(kind)) {
    case 'cloudy': return '⛅';
    case 'overcast': return '☁';
    case 'fog': return '🌫';
    case 'rain': return '🌧';
    case 'snow': return '❄';
    default: return '☀';
  }
}

export function formatLiveWeatherText(weather, opts = {}) {
  if (!weather || typeof weather !== 'object') return opts.loadingText || '同步城市天气中…';
  const city = String(weather.cityName || '').trim();
  const label = String(weather.label || '晴').trim();
  const tempOk = weather.tempC !== null && weather.tempC !== undefined && Number.isFinite(Number(weather.tempC));
  const tempStr = tempOk ? ` ${Math.round(Number(weather.tempC))}°C` : '';
  if (city) return `${city} · ${label}${tempStr}`;
  return `${label}${tempStr}`;
}

/**
 * 返回叠加在 applyTimePreset 基础光照之上的温和气象调制因子。
 * 晴天（clear）下所有因子严格保持恒等（skyOvercast=0, bgBlend=0, *Mul=1），零画质回归。
 */
export function getWeatherAtmosphereMod(rawKind, rawIntensity = 0, timePreset = 'day') {
  const kind = normalizeWeatherKind(rawKind);
  const inten = THREE.MathUtils.clamp(Number(rawIntensity) || 0, 0, 1);
  const tp = timePreset === 'sunset' || timePreset === 'night' ? timePreset : 'day';

  if (kind === 'clear') {
    return {
      kind: 'clear',
      skyOvercast: 0,
      sunMul: 1,
      hemiMul: 1,
      fogNearMul: 1,
      fogFarMul: 1,
      bgBlend: 0,
      bgHex: null,
      expMul: 1,
    };
  }

  if (kind === 'cloudy') {
    const bgHex = tp === 'night' ? 0x101c31 : (tp === 'sunset' ? 0xd8b4a0 : 0xd5e5f2);
    return {
      kind,
      skyOvercast: 0.24 + inten * 0.12,
      sunMul: 0.92,
      hemiMul: 1.03,
      fogNearMul: 0.96,
      fogFarMul: 0.95,
      bgBlend: 0.14,
      bgHex,
      expMul: 0.99,
    };
  }

  if (kind === 'overcast') {
    const bgHex = tp === 'night' ? 0x121b2c : (tp === 'sunset' ? 0xb99a94 : 0xc9d5df);
    return {
      kind,
      skyOvercast: 0.64,
      sunMul: 0.72,
      hemiMul: 1.08,
      fogNearMul: 0.80,
      fogFarMul: 0.78,
      bgBlend: 0.42,
      bgHex,
      expMul: 0.97,
    };
  }

  if (kind === 'fog') {
    const bgHex = tp === 'night' ? 0x162133 : (tp === 'sunset' ? 0xcab6aa : 0xdbe3e8);
    return {
      kind,
      skyOvercast: 0.56,
      sunMul: 0.76,
      hemiMul: 1.08,
      fogNearMul: 0.36,
      fogFarMul: 0.46,
      bgBlend: 0.52,
      bgHex,
      expMul: 0.98,
    };
  }

  if (kind === 'rain') {
    const k = 0.45 + inten * 0.55;
    const bgHex = tp === 'night' ? 0x0e1727 : (tp === 'sunset' ? 0x948797 : 0xb7c6d4);
    return {
      kind,
      skyOvercast: THREE.MathUtils.clamp(0.56 + k * 0.30, 0, 0.92),
      sunMul: THREE.MathUtils.lerp(0.74, 0.56, k),
      hemiMul: 1.08,
      fogNearMul: THREE.MathUtils.lerp(0.72, 0.52, k),
      fogFarMul: THREE.MathUtils.lerp(0.76, 0.58, k),
      bgBlend: THREE.MathUtils.lerp(0.38, 0.58, k),
      bgHex,
      expMul: THREE.MathUtils.lerp(0.97, 0.93, k),
    };
  }

  // snow
  const k = 0.4 + inten * 0.6;
  const bgHex = tp === 'night' ? 0x142038 : (tp === 'sunset' ? 0xcfb9c1 : 0xdde7f3);
  return {
    kind: 'snow',
    skyOvercast: THREE.MathUtils.clamp(0.36 + k * 0.24, 0, 0.72),
    sunMul: 0.86,
    hemiMul: 1.10,
    fogNearMul: 0.68,
    fogFarMul: 0.72,
    bgBlend: 0.30,
    bgHex,
    expMul: 0.99,
  };
}

function createPixelSnowflakeTexture() {
  const S = 8;
  const data = new Uint8Array(S * S * 4);
  const pattern = [
    '..1..1..',
    '.111111.',
    '..1111..',
    '11111111',
    '11111111',
    '..1111..',
    '.111111.',
    '..1..1..',
  ];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      const ch = pattern[y][x];
      if (ch === '1') {
        const edge = (x === 0 || x === S - 1 || y === 0 || y === S - 1);
        data[idx] = 246;
        data[idx + 1] = 251;
        data[idx + 2] = 255;
        data[idx + 3] = edge ? 195 : 245;
      } else {
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 0;
      }
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCampusWeatherSystem(scene, opts = {}) {
  const isMobile = !!opts.isMobile;
  const root = new THREE.Group();
  root.name = 'Campus_Live_Weather_FX';
  root.userData.noPixelShade = true;
  root.userData.noBatch = true;
  root.userData.noBuildingFade = true;
  if (scene) scene.add(root);

  let weatherKind = 'clear';
  let weatherIntensity = 0.0;
  let useExternalSnow = false;

  // ========================
  // 1) 1-DrawCall 3D 雨丝（LineSegments）
  // ========================
  const RAIN_MAX = isMobile ? 320 : 760;
  const RAIN_SPAN_XZ = isMobile ? 42 : 56;
  const RAIN_SPAN_Y = 30;
  const rainPos = new Float32Array(RAIN_MAX * 2 * 3);
  const rainSeedX = new Float32Array(RAIN_MAX);
  const rainSeedY = new Float32Array(RAIN_MAX);
  const rainSeedZ = new Float32Array(RAIN_MAX);
  const rainSpeed = new Float32Array(RAIN_MAX);
  const rainLen = new Float32Array(RAIN_MAX);

  for (let i = 0; i < RAIN_MAX; i++) {
    rainSeedX[i] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
    rainSeedY[i] = Math.random() * RAIN_SPAN_Y;
    rainSeedZ[i] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
    rainSpeed[i] = 17.5 + Math.random() * 8.5;
    rainLen[i] = 0.72 + Math.random() * 0.58;
  }

  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPos, 3);
  rainAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainAttr);

  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd4e9fc,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    depthTest: true,
    fog: true,
  });
  rainMat.userData.noPixelShade = true;

  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.name = 'Campus_Weather_Rain';
  rainLines.frustumCulled = false;
  rainLines.castShadow = false;
  rainLines.receiveShadow = false;
  rainLines.renderOrder = 22;
  rainLines.visible = false;
  rainLines.userData.noPixelShade = true;
  rainLines.userData.noBatch = true;
  rainLines.userData.noBuildingFade = true;
  root.add(rainLines);

  // ========================
  // 2) 1-DrawCall 通用轻量飘雪（非学院路校区降雪时启用）
  // ========================
  const SNOW_MAX = isMobile ? 240 : 620;
  const SNOW_SPAN_XZ = isMobile ? 42 : 58;
  const SNOW_SPAN_Y = 26;
  const snowPos = new Float32Array(SNOW_MAX * 3);
  const snowSeedX = new Float32Array(SNOW_MAX);
  const snowSeedY = new Float32Array(SNOW_MAX);
  const snowSeedZ = new Float32Array(SNOW_MAX);
  const snowFallSpd = new Float32Array(SNOW_MAX);
  const snowPhase = new Float32Array(SNOW_MAX);

  for (let i = 0; i < SNOW_MAX; i++) {
    snowSeedX[i] = (Math.random() - 0.5) * SNOW_SPAN_XZ;
    snowSeedY[i] = Math.random() * SNOW_SPAN_Y;
    snowSeedZ[i] = (Math.random() - 0.5) * SNOW_SPAN_XZ;
    snowFallSpd[i] = 1.6 + Math.random() * 1.4;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }

  const snowGeo = new THREE.BufferGeometry();
  const snowAttr = new THREE.BufferAttribute(snowPos, 3);
  snowAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowAttr);

  const snowTex = createPixelSnowflakeTexture();
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    map: snowTex,
    size: isMobile ? 0.34 : 0.30,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.86,
    alphaTest: 0.1,
    depthWrite: false,
    depthTest: true,
    fog: true,
  });
  snowMat.userData.noPixelShade = true;

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'Campus_Weather_Snow';
  snowPoints.frustumCulled = false;
  snowPoints.castShadow = false;
  snowPoints.receiveShadow = false;
  snowPoints.renderOrder = 22;
  snowPoints.visible = false;
  snowPoints.userData.noPixelShade = true;
  snowPoints.userData.noBatch = true;
  snowPoints.userData.noBuildingFade = true;
  root.add(snowPoints);

  function wrapDelta(v, span) {
    const half = span * 0.5;
    let r = ((v + half) % span + span) % span - half;
    return r;
  }

  function setWeather(kind, intensity = 0.5, extra = null) {
    weatherKind = normalizeWeatherKind(kind);
    weatherIntensity = THREE.MathUtils.clamp(Number(intensity) || 0, 0, 1);
    if (extra && typeof extra.useExternalSnow === 'boolean') {
      useExternalSnow = extra.useExternalSnow;
    }
    if (weatherKind !== 'rain') rainLines.visible = false;
    if (weatherKind !== 'snow' || useExternalSnow) snowPoints.visible = false;
  }

  function update(dt, elapsedSec, ctx = {}) {
    const inInterior = !!ctx.inInterior;
    const powerSave = !!ctx.powerSave;
    const tp = ctx.timePreset || 'day';
    const tgt = ctx.targetPos;
    const cx = Number.isFinite(tgt?.x) ? tgt.x : 0;
    const cy = Math.max(0, Number.isFinite(tgt?.y) ? tgt.y : 0);
    const cz = Number.isFinite(tgt?.z) ? tgt.z : 0;
    const safeDt = Math.min(0.08, Math.max(0, Number(dt) || 0));

    // 1) 雨丝更新
    const showRain = !inInterior && weatherKind === 'rain';
    rainLines.visible = showRain;
    if (showRain) {
      const k = 0.35 + weatherIntensity * 0.65;
      const densityScale = powerSave ? 0.5 : 1.0;
      const activeCount = Math.max(80, Math.min(RAIN_MAX, Math.round(RAIN_MAX * k * densityScale)));
      rainGeo.setDrawRange(0, activeCount * 2);

      if (tp === 'night') {
        rainMat.color.setHex(0x8faed4);
        rainMat.opacity = 0.30 + weatherIntensity * 0.14;
      } else if (tp === 'sunset') {
        rainMat.color.setHex(0xdcc7c8);
        rainMat.opacity = 0.34 + weatherIntensity * 0.14;
      } else {
        rainMat.color.setHex(0xd6ecff);
        rainMat.opacity = 0.38 + weatherIntensity * 0.18;
      }

      const windX = -1.6 - weatherIntensity * 1.4;
      const windZ = 0.55;
      const speedMul = 0.85 + weatherIntensity * 0.45;
      const lenMul = 0.78 + weatherIntensity * 0.55;

      for (let i = 0; i < activeCount; i++) {
        rainSeedX[i] += windX * safeDt;
        rainSeedY[i] -= rainSpeed[i] * speedMul * safeDt;
        rainSeedZ[i] += windZ * safeDt;

        if (rainSeedY[i] < 0) {
          rainSeedY[i] = ((rainSeedY[i] % RAIN_SPAN_Y) + RAIN_SPAN_Y) % RAIN_SPAN_Y;
        }

        const rx = cx + wrapDelta(rainSeedX[i] - cx, RAIN_SPAN_XZ);
        const ry = cy + rainSeedY[i];
        const rz = cz + wrapDelta(rainSeedZ[i] - cz, RAIN_SPAN_XZ);
        const segLen = rainLen[i] * lenMul;

        const base = i * 6;
        rainPos[base] = rx;
        rainPos[base + 1] = ry;
        rainPos[base + 2] = rz;
        rainPos[base + 3] = rx + windX * 0.045 * segLen;
        rainPos[base + 4] = ry - segLen;
        rainPos[base + 5] = rz + windZ * 0.045 * segLen;
      }
      rainAttr.needsUpdate = true;
    }

    // 2) 通用飘雪更新（仅非学院路校区降雪时启用）
    const showSnow = !inInterior && weatherKind === 'snow' && !useExternalSnow;
    snowPoints.visible = showSnow;
    if (showSnow) {
      const k = 0.40 + weatherIntensity * 0.60;
      const densityScale = powerSave ? 0.5 : 1.0;
      const activeCount = Math.max(60, Math.min(SNOW_MAX, Math.round(SNOW_MAX * k * densityScale)));
      snowGeo.setDrawRange(0, activeCount);
      snowMat.opacity = tp === 'night' ? 0.72 : 0.88;

      for (let i = 0; i < activeCount; i++) {
        const ph = snowPhase[i];
        snowSeedX[i] += Math.sin(elapsedSec * 0.75 + ph) * 0.55 * safeDt;
        snowSeedY[i] -= snowFallSpd[i] * (0.85 + weatherIntensity * 0.35) * safeDt;
        snowSeedZ[i] += Math.cos(elapsedSec * 0.62 + ph) * 0.42 * safeDt;
        if (snowSeedY[i] < 0) {
          snowSeedY[i] = ((snowSeedY[i] % SNOW_SPAN_Y) + SNOW_SPAN_Y) % SNOW_SPAN_Y;
        }
        const base = i * 3;
        snowPos[base] = cx + wrapDelta(snowSeedX[i] - cx, SNOW_SPAN_XZ);
        snowPos[base + 1] = cy + snowSeedY[i];
        snowPos[base + 2] = cz + wrapDelta(snowSeedZ[i] - cz, SNOW_SPAN_XZ);
      }
      snowAttr.needsUpdate = true;
    }
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    rainGeo.dispose();
    rainMat.dispose();
    snowGeo.dispose();
    snowMat.dispose();
    snowTex.dispose();
  }

  return {
    root,
    setWeather,
    update,
    getState: () => ({
      kind: weatherKind,
      intensity: weatherIntensity,
      useExternalSnow,
      rainVisible: rainLines.visible,
      snowVisible: snowPoints.visible,
    }),
    dispose,
  };
}
