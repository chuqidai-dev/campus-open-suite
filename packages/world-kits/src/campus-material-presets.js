import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 开源 3D 校园/虚拟地图工具包 · 第 2 层「水彩质感与材质决策库」（campus-material-presets.js v1.0）
 *
 * 严格贯彻五大美术设计逻辑：
 *   1. 水彩质感渲染渐变逻辑：程序化干湿晕染 + 纸面微起伏，杜绝塑料纯平感；
 *   2. 阴影及色彩变色规律：受光提亮自动向暖日光黄偏色，背光压暗自动向冷天青蓝偏色（绝不纯黑白脏灰）；
 *   3. 描边美术协同：自动写入 pixel-shading.js / pixel-pass.js 描边类别与防雪/防黑图标记；
 *   4. 色块点缀像素画风：世界米制微像素块（0.30–0.45m）+ 2%–5% 受控对比色块点缀增强质感变化；
 *   5. 零闪烁与开源合规：100% 纯 CPU Uint8Array DataTexture（绝不用裸 CanvasTexture），8×各向异性三线性 Mipmap。
 */

// ==================================================
// 1. 阴影与色彩逻辑下的水彩变色引擎（受光偏暖、阴影偏冷青蓝）
// ==================================================
function _hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function _rgbToHex(r, g, b) {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (cr << 16) | (cg << 8) | cb;
}

/**
 * 水彩色彩偏移规律：
 *   - delta > 0（受光提亮）：向暖日光米黄 (255, 246, 214) 轻柔靠拢并提升明度；
 *   - delta < 0（阴影/暗部）：向冷天青蓝紫 (78, 108, 162) 靠拢并降低明度，清透绝不发黑发脏！
 */
export function shiftWatercolorShade(hex, delta = 0, { warmStrength = 0.28, coolStrength = 0.36 } = {}) {
  const [r, g, b] = _hexToRgb(hex);
  const d = Math.max(-1, Math.min(1, delta));
  if (d >= 0) {
    const litR = r + (255 - r) * d * 0.42;
    const litG = g + (250 - g) * d * 0.38;
    const litB = b + (228 - b) * d * 0.26;
    const w = d * warmStrength;
    return _rgbToHex(
      litR * (1 - w) + 255 * w,
      litG * (1 - w) + 244 * w,
      litB * (1 - w) + 206 * w
    );
  }
  const t = -d;
  const darkR = r * (1 - t * 0.46);
  const darkG = g * (1 - t * 0.38);
  const darkB = b * (1 - t * 0.24);
  const c = t * coolStrength;
  return _rgbToHex(
    darkR * (1 - c) + 66 * c,
    darkG * (1 - c) + 96 * c,
    darkB * (1 - c) + 148 * c
  );
}

/**
 * 从单个固有色生成三阶水彩渐变调色组（受光暖亮 / 中间固有 / 阴影冷暗），供植物分层与预制件直接共用！
 */
export function buildWatercolorTriad(baseHex, { litDelta = 0.32, shadowDelta = -0.34 } = {}) {
  return {
    lit: shiftWatercolorShade(baseHex, litDelta),
    mid: baseHex,
    shadow: shiftWatercolorShade(baseHex, shadowDelta),
  };
}

// 确定性哈希（保证跨端纹理 100% 稳定可复现）
function _hash2(x, y, seed = 1337) {
  let n = Math.imul(x + seed * 37, 374761393) + Math.imul(y + seed * 17, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function _smoothNoise(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const wrap = (k) => ((k % period) + period) % period;
  const a = _hash2(wrap(xi), wrap(yi), seed);
  const b = _hash2(wrap(xi + 1), wrap(yi), seed);
  const c = _hash2(wrap(xi), wrap(yi + 1), seed);
  const d = _hash2(wrap(xi + 1), wrap(yi + 1), seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// ==================================================
// 2. 第 2 层四大看图材质策略（color_block / stylized_pixel / modular_tiling / physical_effect）
// ==================================================
export const MATERIAL_STRATEGIES = Object.freeze({
  color_block: {
    id: 'color_block',
    label: '纯色块装饰（极简哑光）',
    whenToUse: '铝板幕墙、光滑白漆/GRC弧面、细柱、栏杆、金属框、远景配楼',
  },
  stylized_pixel: {
    id: 'stylized_pixel',
    label: '水彩微像素质感（晕染 + 像素色块点缀）',
    whenToUse: '混凝土、粉墙、斩假石、沥青路面、泥土/树池土、草坪、砂砾步道、屋面防水',
  },
  modular_tiling: {
    id: 'modular_tiling',
    label: '实锤模数贴砖 / 砌筑分缝',
    whenToUse: '仅照片 100% 明确看清大面积红/青砖、粗面条石、干挂石板或广场拼花地砖时启用',
  },
  physical_effect: {
    id: 'physical_effect',
    label: '特化视觉材质效果',
    whenToUse: '6 色纯哑光边缘渐变玻璃、水彩动态水面、湿石驳岸、拉丝金属、防腐原木',
  },
});

export const MATERIAL_PRESET_CATALOG = Object.freeze({
  // --- ① 纯色块装饰 ---
  clean_matte: {
    strategy: 'color_block',
    label: '极简哑光色块',
    baseColor: 0xeeede6,
    roughness: 0.88,
    metalness: 0.0,
    procedural: false,
  },

  // --- ② 水彩微像素质感（水彩渐变 + 阴影冷暖偏移 + 色块点缀） ---
  concrete_raw: {
    strategy: 'stylized_pixel',
    label: '清水混凝土（水彩微颗粒 + 轻缝色块）',
    baseColor: 0xc9ccc8,
    roughness: 0.91,
    metalness: 0.0,
    pattern: 'concrete',
    gridCells: 16,
    tileMeters: 5.6,
    washAmp: 0.14,
    pixelAmp: 0.09,
    accentRate: 0.04,
    accentWarm: 0xdcd9cf,
    accentCool: 0x9aa4ae,
  },
  plaster_watercolor: {
    strategy: 'stylized_pixel',
    label: '手绘水彩粉墙 / 斩假石',
    baseColor: 0xeae4d8,
    roughness: 0.90,
    metalness: 0.0,
    pattern: 'watercolor_pixel',
    gridCells: 16,
    tileMeters: 6.4,
    washAmp: 0.16,
    pixelAmp: 0.08,
    accentRate: 0.035,
    accentWarm: 0xf7eedc,
    accentCool: 0xc2cbd6,
  },
  soil_earth: {
    strategy: 'stylized_pixel',
    label: '自然泥土 / 树池耕土（暖褐晕染 + 砂石落叶点缀）',
    baseColor: 0x8a6d52,
    roughness: 0.96,
    metalness: 0.0,
    pattern: 'soil',
    gridCells: 16,
    tileMeters: 4.2,
    washAmp: 0.22,
    pixelAmp: 0.14,
    accentRate: 0.06,
    accentWarm: 0xb7966e,
    accentCool: 0x5d524c,
  },
  asphalt_watercolor: {
    strategy: 'stylized_pixel',
    label: '校园沥青路面（冷灰蓝调 + 微骨料像素点缀）',
    baseColor: 0x5c646d,
    roughness: 0.93,
    metalness: 0.0,
    pattern: 'asphalt',
    gridCells: 20,
    tileMeters: 5.0,
    washAmp: 0.12,
    pixelAmp: 0.08,
    accentRate: 0.05,
    accentWarm: 0x868a8e,
    accentCool: 0x414a56,
  },
  gravel_path: {
    strategy: 'stylized_pixel',
    label: '水彩碎石 / 公园透水步道',
    baseColor: 0xcfc7b8,
    roughness: 0.94,
    metalness: 0.0,
    pattern: 'gravel',
    gridCells: 20,
    tileMeters: 4.0,
    washAmp: 0.15,
    pixelAmp: 0.13,
    accentRate: 0.07,
    accentWarm: 0xe7dcc6,
    accentCool: 0x8f9aa4,
  },
  roof_concrete: {
    strategy: 'stylized_pixel',
    label: '防水平屋面（板岩灰水彩晕染）',
    baseColor: 0x8b9096,
    roughness: 0.92,
    metalness: 0.0,
    pattern: 'watercolor_pixel',
    gridCells: 16,
    tileMeters: 7.2,
    washAmp: 0.15,
    pixelAmp: 0.07,
    accentRate: 0.03,
    accentWarm: 0xa4a6a2,
    accentCool: 0x6b7686,
  },

  // --- ③ 实锤模数贴砖 / 砌筑分缝 ---
  brick_red: {
    strategy: 'modular_tiling',
    label: '实锤实体红砖砌筑（色块错缝）',
    baseColor: 0xb66854,
    roughness: 0.90,
    metalness: 0.0,
    pattern: 'brick',
    cols: 6,
    rows: 12,
    tileMeters: 4.8,
    washAmp: 0.14,
    pixelAmp: 0.14,
    accentRate: 0.05,
    accentWarm: 0xd48d68,
    accentCool: 0x7c4f54,
    seamColor: 0xcfc7bc,
  },
  brick_blue: {
    strategy: 'modular_tiling',
    label: '实锤青灰砖砌筑（江南/传统校园）',
    baseColor: 0x767f89,
    roughness: 0.90,
    metalness: 0.0,
    pattern: 'brick',
    cols: 6,
    rows: 12,
    tileMeters: 4.8,
    washAmp: 0.15,
    pixelAmp: 0.12,
    accentRate: 0.04,
    accentWarm: 0x9aa09f,
    accentCool: 0x525d6d,
    seamColor: 0xb8bdc2,
  },
  ashlar_stone: {
    strategy: 'modular_tiling',
    label: '粗面条石 / 挡土墙砌筑',
    baseColor: 0x787d84,
    roughness: 0.92,
    metalness: 0.0,
    pattern: 'brick',
    cols: 4,
    rows: 8,
    tileMeters: 5.6,
    washAmp: 0.16,
    pixelAmp: 0.14,
    accentRate: 0.04,
    accentWarm: 0x9ea09b,
    accentCool: 0x545d6c,
    seamColor: 0x565c64,
  },
  plaza_paver: {
    strategy: 'modular_tiling',
    label: '花岗岩广场拼块石板（冷暖跳色微块）',
    baseColor: 0xd5d2c9,
    roughness: 0.89,
    metalness: 0.0,
    pattern: 'paver',
    cols: 8,
    rows: 8,
    tileMeters: 4.8,
    washAmp: 0.12,
    pixelAmp: 0.10,
    accentRate: 0.06,
    accentWarm: 0xe4dccb,
    accentCool: 0xb2bcc6,
    seamColor: 0xa4a9ae,
  },
  permeable_brick: {
    strategy: 'modular_tiling',
    label: '人行道透水砖（人字/工字小块）',
    baseColor: 0xc2b6a6,
    roughness: 0.92,
    metalness: 0.0,
    pattern: 'brick',
    cols: 8,
    rows: 16,
    tileMeters: 3.2,
    washAmp: 0.13,
    pixelAmp: 0.11,
    accentRate: 0.05,
    accentWarm: 0xd9cbb6,
    accentCool: 0x8f9299,
    seamColor: 0x9b958d,
  },

  // --- ④ 特化视觉材质效果 ---
  glass_sky_blue: {
    strategy: 'physical_effect',
    label: '哑光晴空蓝灰边缘渐变玻璃（0 镜面闪烁）',
    baseColor: 0x5b7b94,
    roughness: 0.84,
    metalness: 0.0,
    pattern: 'glass_matte_edge',
  },
  glass_deep_navy: {
    strategy: 'physical_effect',
    label: '哑光深蓝灰幕墙边缘渐变玻璃',
    baseColor: 0x3b536b,
    roughness: 0.84,
    metalness: 0.0,
    pattern: 'glass_matte_edge',
  },
  glass_green_teal: {
    strategy: 'physical_effect',
    label: '哑光碧青绿膜边缘渐变玻璃',
    baseColor: 0x4c7874,
    roughness: 0.84,
    metalness: 0.0,
    pattern: 'glass_matte_edge',
  },
  wet_stone_bank: {
    strategy: 'physical_effect',
    label: '滨水湿石驳岸（下部冷湿青苔渐变）',
    baseColor: 0x849090,
    roughness: 0.82,
    metalness: 0.0,
    pattern: 'wet_bank',
    gridCells: 16,
    tileMeters: 4.0,
    washAmp: 0.18,
    pixelAmp: 0.11,
    accentRate: 0.05,
    accentWarm: 0xa6afa8,
    accentCool: 0x4d6466,
  },
  wood_timber: {
    strategy: 'physical_effect',
    label: '防腐原木（水彩暖木条纹）',
    baseColor: 0xb08358,
    roughness: 0.88,
    metalness: 0.0,
    pattern: 'wood',
    gridCells: 16,
    tileMeters: 3.0,
    washAmp: 0.15,
    pixelAmp: 0.10,
    accentRate: 0.03,
    accentWarm: 0xcfa474,
    accentCool: 0x7a5c4a,
  },
  water_watercolor: {
    strategy: 'physical_effect',
    label: '水彩清透水面（浅岸暖碧 → 深水冷青渐变）',
    baseColor: 0x4da6be,
    roughness: 0.56,
    metalness: 0.0,
    pattern: 'water_wash',
    gridCells: 24,
    tileMeters: 12.0,
    washAmp: 0.20,
    pixelAmp: 0.06,
    accentRate: 0.025,
    accentWarm: 0x8bd4dc,
    accentCool: 0x317492,
  },
});

/**
 * 看图材质决策器：输入从第 1 道实拍照片观察到的视觉线索，返回推荐的策略与标准预设 ID
 */
export function recommendMaterialRecipe({ photoCue = 'unknown', role = 'wall' } = {}) {
  const cue = String(photoCue || 'unknown').toLowerCase();
  const r = String(role || 'wall').toLowerCase();

  if (r === 'glass' || cue.includes('glass')) {
    if (cue.includes('green') || cue.includes('teal')) return { strategy: 'physical_effect', preset: 'glass_green_teal' };
    if (cue.includes('dark') || cue.includes('navy')) return { strategy: 'physical_effect', preset: 'glass_deep_navy' };
    return { strategy: 'physical_effect', preset: 'glass_sky_blue' };
  }
  if (r === 'water' || cue.includes('water')) return { strategy: 'physical_effect', preset: 'water_watercolor' };
  if (r === 'bank' || cue.includes('wet_stone')) return { strategy: 'physical_effect', preset: 'wet_stone_bank' };
  if (r === 'soil' || cue.includes('soil') || cue.includes('earth')) return { strategy: 'stylized_pixel', preset: 'soil_earth' };
  if (r === 'road' || cue.includes('asphalt')) return { strategy: 'stylized_pixel', preset: 'asphalt_watercolor' };
  if (r === 'path' || cue.includes('gravel')) return { strategy: 'stylized_pixel', preset: 'gravel_path' };
  if (r === 'sidewalk' || cue.includes('permeable')) return { strategy: 'modular_tiling', preset: 'permeable_brick' };
  if (r === 'plaza' || cue.includes('granite') || cue.includes('paver')) return { strategy: 'modular_tiling', preset: 'plaza_paver' };
  if (r === 'wood' || cue.includes('wood') || cue.includes('timber')) return { strategy: 'physical_effect', preset: 'wood_timber' };
  if (r === 'roof') return { strategy: 'stylized_pixel', preset: 'roof_concrete' };
  if (r === 'column' || r === 'trim' || r === 'mullion' || cue.includes('aluminum') || cue.includes('smooth')) {
    return { strategy: 'color_block', preset: 'clean_matte' };
  }
  // 墙面严守“仅实锤贴砖，未知走水彩微像素”铁律
  if (cue === 'confirmed_red_brick') return { strategy: 'modular_tiling', preset: 'brick_red' };
  if (cue === 'confirmed_blue_brick') return { strategy: 'modular_tiling', preset: 'brick_blue' };
  if (cue === 'confirmed_rough_stone' || cue === 'ashlar') return { strategy: 'modular_tiling', preset: 'ashlar_stone' };
  if (cue === 'concrete' || cue === 'concrete_raw') return { strategy: 'stylized_pixel', preset: 'concrete_raw' };
  return { strategy: 'stylized_pixel', preset: 'plaster_watercolor' };
}

// ==================================================
// 3. 纯 CPU DataTexture 水彩微像素生成引擎（零 Canvas 依赖，8× Mipmap 防闪烁）
// ==================================================
const _texCache = new Map();

function _buildWatercolorDataTexture(spec, baseColor, { repeatX = 1, repeatY = 1, seed = 42, disposable = true } = {}) {
  const cacheKey = `${spec.pattern}|${baseColor.toString(16)}|${spec.gridCells || spec.cols || 16}|${seed}|${repeatX}x${repeatY}`;
  if (!disposable && _texCache.has(cacheKey)) return _texCache.get(cacheKey);

  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const [br, bg, bb] = _hexToRgb(baseColor);
  const accentWarmRgb = _hexToRgb(spec.accentWarm ?? shiftWatercolorShade(baseColor, 0.35));
  const accentCoolRgb = _hexToRgb(spec.accentCool ?? shiftWatercolorShade(baseColor, -0.35));
  const seamRgb = spec.seamColor ? _hexToRgb(spec.seamColor) : _hexToRgb(shiftWatercolorShade(baseColor, -0.22));

  const pat = spec.pattern || 'watercolor_pixel';
  const gridN = spec.gridCells || 16;
  const cols = spec.cols || gridN;
  const rows = spec.rows || gridN;
  const washAmp = spec.washAmp ?? 0.14;
  const pixelAmp = spec.pixelAmp ?? 0.08;
  const accentRate = spec.accentRate ?? 0.04;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      let r = br;
      let g = bg;
      let b = bb;

      if (pat === 'glass_matte_edge') {
        // 四周边缘柔暗渐变 + 中央晴空微通透（0 中间亮条、0 镜面高光）
        const edgeDist = Math.min(u, 1 - u, v, 1 - v);
        const edgeDark = Math.max(0, 1 - edgeDist / 0.16);
        const vertGrad = (v - 0.5) * 0.24; // 上亮微暖，下沉微冷
        const delta = vertGrad - edgeDark * 0.34;
        const cHex = shiftWatercolorShade(baseColor, delta, { warmStrength: 0.14, coolStrength: 0.42 });
        [r, g, b] = _hexToRgb(cHex);
      } else if (pat === 'brick' || pat === 'paver') {
        const row = Math.floor(v * rows);
        const stagger = pat === 'brick' && (row % 2 === 1) ? 0.5 : 0.0;
        const uShift = (u * cols + stagger) % cols;
        const col = Math.floor(uShift);
        const fu = uShift - col;
        const fv = (v * rows) - row;
        const seamU = fu < 0.055 || fu > 0.945;
        const seamV = fv < 0.085 || fv > 0.915;

        const wash = (_smoothNoise(u * 4, v * 4, 4, seed) - 0.5) * 2 * washAmp;
        const cellRand = _hash2(col, row, seed + 7);
        const cellDelta = (cellRand - 0.5) * 2 * pixelAmp + wash;
        const cHex = shiftWatercolorShade(baseColor, cellDelta);
        [r, g, b] = _hexToRgb(cHex);

        // 克制色块点缀（少量砖/板微跳冷暖色）
        if (cellRand < accentRate * 0.6) {
          r = r * 0.62 + accentWarmRgb[0] * 0.38;
          g = g * 0.62 + accentWarmRgb[1] * 0.38;
          b = b * 0.62 + accentWarmRgb[2] * 0.38;
        } else if (cellRand > 1 - accentRate * 0.5) {
          r = r * 0.65 + accentCoolRgb[0] * 0.35;
          g = g * 0.65 + accentCoolRgb[1] * 0.35;
          b = b * 0.65 + accentCoolRgb[2] * 0.35;
        }

        if (seamU || seamV) {
          r = r * 0.35 + seamRgb[0] * 0.65;
          g = g * 0.35 + seamRgb[1] * 0.65;
          b = b * 0.35 + seamRgb[2] * 0.65;
        }
      } else if (pat === 'wood') {
        const plank = Math.floor(v * 8);
        const fv = (v * 8) - plank;
        const grain = (_smoothNoise(u * 3, v * 18, 18, seed) - 0.5) * 0.22;
        const pVar = (_hash2(plank, 1, seed) - 0.5) * 0.16;
        const cHex = shiftWatercolorShade(baseColor, grain + pVar);
        [r, g, b] = _hexToRgb(cHex);
        if (fv < 0.07 || fv > 0.93) {
          const sHex = shiftWatercolorShade(baseColor, -0.35);
          [r, g, b] = _hexToRgb(sHex);
        }
      } else {
        // 水彩微像素通用渲染管线（watercolor_pixel / concrete / soil / asphalt / gravel / wet_bank / water_wash）
        const gx = Math.floor(u * gridN);
        const gy = Math.floor(v * gridN);
        // 低频水彩干湿晕染（2 阶叠加）
        const wash1 = (_smoothNoise(u * 3, v * 3, 3, seed) - 0.5) * 2;
        const wash2 = (_smoothNoise(u * 6, v * 6, 6, seed + 19) - 0.5) * 1.1;
        const wash = (wash1 * 0.68 + wash2 * 0.32) * washAmp;
        // 像素色块规律微变
        const pRand = _hash2(gx, gy, seed + 31);
        const pStep = (Math.round((pRand - 0.5) * 4) / 2) * pixelAmp;
        // 湿石驳岸底部微冷湿暗梯度
        const wetGrad = pat === 'wet_bank' ? (v - 0.55) * 0.42 : 0;
        // 水面斜向柔波水彩条纹
        const ripple = pat === 'water_wash' ? Math.sin((u * 3 + v * 2) * Math.PI * 2) * 0.08 : 0;
        const cHex = shiftWatercolorShade(baseColor, wash + pStep + wetGrad + ripple);
        [r, g, b] = _hexToRgb(cHex);

        // 混凝土轻量模板分缝
        if (pat === 'concrete' && (py % 64 === 0 || px % 64 === 0)) {
          r *= 0.90; g *= 0.91; b *= 0.94;
        }
        // 色块点缀增强像素画风（2%–7% 稀疏冷暖点缀块，绝不花哨！）
        const aRand = _hash2(gx, gy, seed + 97);
        if (aRand < accentRate * 0.55) {
          r = r * 0.52 + accentWarmRgb[0] * 0.48;
          g = g * 0.52 + accentWarmRgb[1] * 0.48;
          b = b * 0.52 + accentWarmRgb[2] * 0.48;
        } else if (aRand > 1 - accentRate * 0.45) {
          r = r * 0.56 + accentCoolRgb[0] * 0.44;
          g = g * 0.56 + accentCoolRgb[1] * 0.44;
          b = b * 0.56 + accentCoolRgb[2] * 0.44;
        }
      }

      const idx = (py * size + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.flipY = true;
  const tiled = pat !== 'glass_matte_edge';
  tex.wrapS = tiled ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = tiled ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (tiled) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  if (disposable) tex.userData = { _disposableCampusTex: true };
  tex.needsUpdate = true;

  if (!disposable) _texCache.set(cacheKey, tex);
  return tex;
}

/**
 * 统一创建第 2 层水彩像素材质（自动合规：0 镜面闪烁、纯 CPU DataTexture、支持描边与防雪标记）
 */
export function createWatercolorPixelMaterial({
  preset = 'plaster_watercolor',
  baseColor = null,
  repeatX = 1,
  repeatY = 1,
  seed = 42,
  roughness = null,
  noSnow = false,
  outlineClass = null, // null=默认结构物(1.0) | 'foliage'(0.6) | 'hedge'(0.72) | 'bike'(0.25)
  disposable = true,
} = {}) {
  const spec = MATERIAL_PRESET_CATALOG[preset] || MATERIAL_PRESET_CATALOG.plaster_watercolor;
  const resolvedColor = baseColor != null ? baseColor : spec.baseColor;
  const resolvedRough = roughness != null ? roughness : spec.roughness;

  let map = null;
  if (spec.procedural !== false) {
    map = _buildWatercolorDataTexture(spec, resolvedColor, { repeatX, repeatY, seed, disposable });
  }

  const mat = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : resolvedColor,
    map,
    roughness: resolvedRough,
    metalness: spec.metalness ?? 0.0,
    envMapIntensity: 0,
  });

  if (disposable) mat.userData._disposableCampusMat = true;
  if (noSnow || preset === 'water_watercolor') mat.userData.noSnow = true;
  if (outlineClass === 'foliage') mat.userData._campus3to2Patched = 'prefab_foliage';
  else if (outlineClass === 'hedge') mat.userData._campus3to2Patched = 'prefab_hedge';
  else if (outlineClass === 'bike') mat.userData._pxOutlineClass = 'bike';
  mat.userData._materialPreset = preset;
  mat.userData._materialStrategy = spec.strategy;
  if (spec.pattern === 'glass_matte_edge') {
    mat.userData._isWindowGlass = true;
  }
  return mat;
}
