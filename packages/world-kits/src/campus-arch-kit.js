import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 开源全国虚拟校园 · 标准 3D 建筑构件原语库（campus-arch-kit.js v1.0）
 *
 * 设计目标（老主楼 / 晨兴音乐厅级真 3D 凹凸体块感 × 1/10 代码量 × 极致低 DrawCall × 开源合规）：
 * 1. 风格稳定锁死：纯哑光水彩友好材质（自动接入 pixel-shading.js 三色阶水彩光照 + pixel-pass.js 1.5px 描边），
 *    建筑玻璃一律哑光蓝灰/深蓝灰（roughness 0.84, metalness 0, envMapIntensity 0），杜绝廉价高光/花哨贴图。
 * 2. 真 3D 立体凹凸而非贴图盒子：内嵌柱间退进窗洞（0.38–0.55m 实凹）、外凸结构柱墩/层间腰线、竖向凹槽石材幕墙、
 *    悬挑门廊画框与深色吊顶底面、架空柱廊门厅、复古拱窗、中空女儿墙平屋顶、屋脊天窗、花架格栅与坡屋顶。
 * 3. 山地丘陵校园统一地形方案：内置 `addTerracePlateau`（一级一级平面台地 + 挡土墙 + 护栏 + 自动可步行高度与碰撞）
 *    与 `addSteppedStair`（实心落地大台阶 + 栏板 + 连续平滑爬坡 `getGroundY`），不做杂乱自然曲面斜坡。
 * 4. 性能与防闪烁工程内建：
 *    - 自动按 (几何类型, 材质, castShadow, receiveShadow, noBuildingFade) 分桶合批为极少数 `InstancedMesh`；
 *    - 阴影分级：主体承重墙/柱/梁/悬挑框/台阶投射阴影，细碎窗梃/百叶/栏杆/天窗压条自动 `castShadow = false`；
 *    - 防 Z-fighting 硬间隔：玻璃实凹 ≥ 0.35m，窗梃/腰线/标牌强制 ≥ 0.03m 离缝，绝无共面闪烁。
 * 5. 开源版权与数据合规内建：
 *    - `addNeutralSign` 严格只使用中性无衬线通用字体（Noto Sans / 微软雅黑 / Arial），不提供书法字体与校徽 LOGO 槽位；
 *    - 全局部相对米制坐标（originX/originZ/rotY），零真实经纬度/测绘坐标，鼓励艺术化像素体块抽象。
 */

const _NEUTRAL_SANS_STACK =
  '"Noto Sans SC", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", Arial, sans-serif';

// ==================================================
// 1. 通用纯 CPU DataTexture 辅助（防 Chrome ANGLE / Safari Canvas 回收黑图）
// ==================================================
function _canvasToDataTexture(canvas, { repeatX = 1, repeatY = 1, repeat = false, srgb = true, disposable = true } = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const pixels = new Uint8Array(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength).slice();
  canvas.width = 0;
  canvas.height = 0;

  const tex = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat);
  tex.flipY = true;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeat) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (srgb && 'SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  else if (!srgb && 'NoColorSpace' in THREE) tex.colorSpace = THREE.NoColorSpace;
  if (disposable) tex.userData = { _disposableCampusTex: true };
  tex.needsUpdate = true;
  return tex;
}

function _makeDisposableMat(opts, disposable = true) {
  const m = new THREE.MeshStandardMaterial(opts);
  if (disposable) m.userData._disposableCampusMat = true;
  return m;
}

// ==================================================
// 1A. 全国高校开源普适 · 五套建筑表皮材质体系（ARCH_SURFACE_PRESETS）与看图自动判定逻辑
//   全部采用「世界米制三平面线性调制 DataTexture（0.5 = 1.0x 中性底色，NoColorSpace）」：
//   - 无论 InstancedMesh 缩放成 146m 长墙还是 1m 短柱，石材/条石/砖块比例 100% 真实一致绝不拉丝；
//   - 全校所有带表皮材质共享唯一 `customProgramCacheKey = 'arch_triplanar_v1'`（仅 +1 着色器程序，零编译卡顿）；
//   - 硬件 8× 各向异性三线性 Mipmap，远景自然融为纯净水彩色块，旋转零摩尔纹零闪烁！
// ==================================================
export const ARCH_SURFACE_PRESETS = Object.freeze({
  clean_matte: {
    id: 'clean_matte',
    label: '极简哑光（雕塑白模 / 铝板 / 细构件）',
    whenToUse: '铝板幕墙、光滑白漆/GRC 弧面、现代折纸金属馆、窗框、栏杆、高密3D凹槽竖肋等几何自带高频韵律的部位',
    tileW: 4.0,
    tileH: 4.0,
    strength: 0.0,
    instanceJitter: 0.0,
  },
  cut_stone_panel: {
    id: 'cut_stone_panel',
    label: '大尺度干挂石材 / 预制混凝土分块微色差',
    whenToUse: '照片可见规整矩形干挂花岗岩/石灰石/预制混凝土大板（现代科研楼、图书馆、行政楼、音乐厅主墙）',
    tileW: 6.4, // 4 列 × 1.6m
    tileH: 3.2, // 4 行 × 0.8m
    strength: 0.92,
    instanceJitter: 0.020,
  },
  ashlar_masonry: {
    id: 'ashlar_masonry',
    label: '粗面条石砌筑 / 山地台地挡土墙色块组团',
    whenToUse: '照片呈现厚重横条毛面石基座、花岗岩照壁、山地丘陵校园的一级级平面台地挡土墙与传统石底座',
    tileW: 5.6, // 4 列 × 1.4m
    tileH: 2.8, // 7 行 × 0.40m
    strength: 1.05,
    instanceJitter: 0.025,
  },
  brick_terracotta: {
    id: 'brick_terracotta',
    label: '经典实体红砖 / 青砖砌筑色块组团（仅实锤砖墙启用）',
    whenToUse: '仅当照片 100% 明确看清为传统红砖/青砖砌墙时启用（看不清材质或平滑现代陶板一律改用 plaster_pixel，避免假砖割裂）',
    tileW: 4.8, // 5 列 × 0.96m
    tileH: 2.4, // 8 行 × 0.30m
    strength: 1.00,
    instanceJitter: 0.024,
  },
  plaster_pixel: {
    id: 'plaster_pixel',
    label: '水彩微像素块面 / 斩假石 / 粉墙 / 屋面',
    whenToUse: '照片为老式水刷石/斩假石、江南白粉墙、大片水泥防水平屋面或广场大板，需要温润手绘块面感但无规则石缝',
    tileW: 7.2, // 16×16 格 × 0.45m（与 0.30m 像素草坪视觉同源！）
    tileH: 7.2,
    strength: 0.90,
    instanceJitter: 0.016,
  },
});

/**
 * 看图选材判定器（严守「未知材质绝不瞎画具象砖缝」原则！）：
 * - 只有照片 100% 明确看清是大面积砖墙 / 粗面条石砌筑墙（且非细柱），才用具象 brick_terracotta / ashlar_masonry；
 * - 凡照片看不清纹理、或为现代饰面板 / 涂料 / 独立细柱，一律优先走风格化 plaster_pixel（微像素块面）或 clean_matte，绝不硬贴假砖！
 * @param {object} cue
 * @param {string} [cue.photoCue] 'confirmed_rough_stone'|'confirmed_red_brick'|'confirmed_blue_brick'|'precast_stone'|'terracotta_panel'|'unknown'|'aluminum'|'column'|'plaster'|'roof_concrete'
 * @param {string} [cue.role] 'wall'|'plinth'|'column'|'spandrel'|'roof'|'terrace'|'trim'|'mullion'
 */
export function recommendArchSurface({ photoCue = 'unknown', role = 'wall' } = {}) {
  const c = String(photoCue || 'unknown').toLowerCase();
  const r = String(role || 'wall').toLowerCase();
  // 细长结构柱 / 窗框 / 细百叶：绝不贴错缝砖石，保持干净哑光或极轻微像素块面
  if (r === 'column' || r === 'trim' || r === 'mullion' || /column|aluminum|metal|fluted|fin|glass|mullion|rail|smooth/.test(c)) {
    return r === 'column' ? ARCH_SURFACE_PRESETS.plaster_pixel : ARCH_SURFACE_PRESETS.clean_matte;
  }
  // 仅当明确确认照片为粗面条石大墙/山地挡土墙时，才启用具象条石砌筑
  if (/confirmed_rough_stone|ashlar|retaining_wall/.test(c)) {
    return ARCH_SURFACE_PRESETS.ashlar_masonry;
  }
  // 仅当明确确认照片为实体红砖/青砖砌墙时，才启用具象砖块组团
  if (/confirmed_red_brick|confirmed_blue_brick|masonry_brick/.test(c)) {
    return ARCH_SURFACE_PRESETS.brick_terracotta;
  }
  // 现代大块干挂石板/预制混凝土板
  if (/precast|granite_panel|limestone|cut_stone|curtain_stone/.test(c)) {
    return ARCH_SURFACE_PRESETS.cut_stone_panel;
  }
  // 默认兜底（含看不清材质 'unknown'、现代平滑陶板 'terracotta_panel'、粉墙、屋面）：统一走水彩微像素块面，风格统一且绝不违和！
  return ARCH_SURFACE_PRESETS.plaster_pixel;
}

export function createArchSurfaceTexture(presetId, { disposable = true } = {}) {
  return _createNeutralSurfaceMap(presetId, disposable);
}

// 中性线性调制图工厂（128 = 0 偏移即 1.0x 原色，纯 CPU DataTexture，绝不偏移色相！）
function _createNeutralSurfaceMap(presetId, disposable = true) {
  if (typeof document === 'undefined' || presetId === 'clean_matte') return null;
  const W = presetId === 'plaster_pixel' ? 256 : 512;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const clamp8 = (v) => Math.max(24, Math.min(232, Math.round(v)));
  const rgbStr = (dr, dg, db) => `rgb(${clamp8(128 + dr)},${clamp8(128 + dg)},${clamp8(128 + db)})`;

  // 基准中性灰（128,128,128 → 乘子 1.0）
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, W, H);

  let s = (presetId.split('').reduce((a, ch) => ((a * 33) ^ ch.charCodeAt(0)) >>> 0, 5381)) >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (presetId === 'cut_stone_panel') {
    // 4×4 错缝大块干挂石板（低对比温润微差 + 极柔浅缝，零远景摩尔纹）
    const cols = 4, rows = 4;
    const cw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x0 = c * cw + off;
        const y0 = r * rh;
        const lum = (rnd() - 0.5) * 26;      // ±13/255 ≈ ±10% 线性 ≈ ±4% 视觉柔和石板色差
        const warm = (rnd() - 0.5) * 8;
        ctx.fillStyle = rgbStr(lum + warm * 0.6, lum + warm * 0.2, lum - warm * 0.6);
        ctx.fillRect(x0 + 2, y0 + 2, cw - 4, rh - 4);
        // 顶沿极细受光倒角，增强大石板实体厚度
        ctx.fillStyle = rgbStr(lum + 8, lum + 8, lum + 6);
        ctx.fillRect(x0 + 3, y0 + 2, cw - 6, 3);
      }
    }
    // 极柔和低对比干挂分缝
    ctx.strokeStyle = rgbStr(-22, -22, -20);
    ctx.lineWidth = 2.4;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(W, r * rh); ctx.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = 0; c <= cols; c++) {
        const x = (c * cw + off) % W;
        ctx.beginPath(); ctx.moveTo(x, r * rh); ctx.lineTo(x, (r + 1) * rh); ctx.stroke();
      }
    }
  } else if (presetId === 'ashlar_masonry') {
    // 4×7 粗面长条石砌筑组团（层次分明的条石深浅交错 + 粗犷水平砌缝！）
    const cols = 4, rows = 7;
    const cw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.45) + (r % 3) * (cw * 0.18);
      for (let c = -2; c <= cols + 1; c++) {
        const x0 = c * cw + off;
        const y0 = r * rh;
        const lum = (rnd() - 0.5) * 52;      // ±26/255 ≈ ±20% 线性 ≈ ±8% 视觉明暗条石组团！
        const warm = (rnd() - 0.5) * 14;
        ctx.fillStyle = rgbStr(lum + warm * 0.5, lum + warm * 0.2, lum - warm * 0.5);
        ctx.fillRect(x0 + 1.5, y0 + 1.8, cw - 3.0, rh - 3.6);
        // 条石上半部自然劈裂微亮面（无高频噪点，纯大块手绘笔触）
        ctx.fillStyle = rgbStr(lum + 12, lum + 11, lum + 10);
        ctx.fillRect(x0 + 4, y0 + 2.5, cw - 8, rh * 0.28);
      }
    }
    ctx.strokeStyle = rgbStr(-40, -40, -36);
    ctx.lineWidth = 2.8;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(W, r * rh); ctx.stroke();
    }
    ctx.lineWidth = 2.0;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.45) + (r % 3) * (cw * 0.18);
      for (let c = -1; c <= cols + 1; c++) {
        const x = ((c * cw + off) % W + W) % W;
        ctx.beginPath(); ctx.moveTo(x, r * rh); ctx.lineTo(x, (r + 1) * rh); ctx.stroke();
      }
    }
  } else if (presetId === 'brick_terracotta') {
    // 5×8 风格化陶板 / 大尺度砖块色差组团（暖杏/陶红/微暗赭成片韵律，绝无细碎噪点！）
    const cols = 5, rows = 8;
    const cw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols + 1; c++) {
        const x0 = c * cw + off;
        const y0 = r * rh;
        const lum = (rnd() - 0.5) * 44;      // ±22/255 丰富而不刺眼的陶板/砖石明暗组团
        const warm = (rnd() - 0.5) * 18;
        ctx.fillStyle = rgbStr(lum + warm * 0.8, lum + warm * 0.15, lum - warm * 0.7);
        ctx.fillRect(x0 + 1.5, y0 + 1.5, cw - 3.0, rh - 3.0);
        ctx.fillStyle = rgbStr(lum + 9, lum + 7, lum + 5);
        ctx.fillRect(x0 + 3, y0 + 2, cw - 6, 3);
      }
    }
    ctx.strokeStyle = rgbStr(-30, -28, -26);
    ctx.lineWidth = 2.2;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(W, r * rh); ctx.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = 0; c <= cols; c++) {
        const x = (c * cw + off) % W;
        ctx.beginPath(); ctx.moveTo(x, r * rh); ctx.lineTo(x, (r + 1) * rh); ctx.stroke();
      }
    }
  } else if (presetId === 'plaster_pixel') {
    // 16×16 像素水彩柔和块面（82% 干净基底 + 18% 稀疏大色块，与像素草坪 100% 同语系、零格线！）
    const GRID = 16;
    const CELL = W / GRID;
    ctx.imageSmoothingEnabled = false;
    const shapes = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]]];
    for (let i = 0; i < 24; i++) {
      const gx = Math.floor(rnd() * GRID);
      const gy = Math.floor(rnd() * GRID);
      const sh = shapes[Math.floor(rnd() * shapes.length)];
      const dir = i % 2 === 0 ? 1 : -1;
      const lum = dir * (12 + rnd() * 12);
      const warm = (rnd() - 0.5) * 6;
      ctx.fillStyle = rgbStr(lum + warm * 0.4, lum, lum - warm * 0.4);
      for (const [dx, dy] of sh) {
        const x = ((gx + dx) % GRID + GRID) % GRID;
        const y = ((gy + dy) % GRID + GRID) % GRID;
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
  }

  return _canvasToDataTexture(cv, { repeat: true, repeatX: 1, repeatY: 1, srgb: false, disposable });
}

/**
 * 为任意建筑 MeshStandardMaterial 挂载「世界米制三平面微色差表皮」（自动兼容 pixel-shading.js 与 InstancedMesh！）
 */
export function applyArchWorldSurface(mat, surfTex, { tileW = 6.0, tileH = 3.0, strength = 1.0 } = {}) {
  if (!mat || !surfTex || strength <= 0.001) return mat;
  mat.userData._noVColBake = true; // 防止 campus-perf.js 顶点色展开吞掉世界坐标三平面表皮！
  mat.userData._archSurfaceTex = surfTex;
  const invW = 1.0 / Math.max(0.25, tileW);
  const invH = 1.0 / Math.max(0.25, tileH);
  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile.call(mat, shader, renderer);
    shader.uniforms.uArchSurfTex = { value: surfTex };
    shader.uniforms.uArchSurfParams = { value: new THREE.Vector3(invW, invH, strength) };
    if (shader.vertexShader.includes('#include <common>') && !shader.vertexShader.includes('vArchWPos')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vArchWPos;\nvarying vec3 vArchWNorm;')
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          {
            vec4 archWp = vec4( transformed, 1.0 );
            vec3 archWn = objectNormal;
            #ifdef USE_INSTANCING
              archWp = instanceMatrix * archWp;
              archWn = mat3( instanceMatrix ) * archWn;
            #endif
            archWp = modelMatrix * archWp;
            vArchWPos = archWp.xyz;
            vArchWNorm = normalize( mat3( modelMatrix ) * archWn );
          }`
        );
    }
    if (shader.fragmentShader.includes('#include <map_fragment>') && !shader.fragmentShader.includes('uArchSurfTex')) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uArchSurfTex;\nuniform vec3 uArchSurfParams;\nvarying vec3 vArchWPos;\nvarying vec3 vArchWNorm;'
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 archAn = abs( vArchWNorm );
            vec2 archUv;
            if ( archAn.y > 0.70 ) {
              archUv = vec2( vArchWPos.x * uArchSurfParams.x, vArchWPos.z * uArchSurfParams.x );
            } else if ( archAn.x > archAn.z ) {
              archUv = vec2( vArchWPos.z * uArchSurfParams.x, vArchWPos.y * uArchSurfParams.y );
            } else {
              archUv = vec2( vArchWPos.x * uArchSurfParams.x, vArchWPos.y * uArchSurfParams.y );
            }
            vec3 archDelta = texture2D( uArchSurfTex, archUv ).rgb - vec3( 0.5 );
            diffuseColor.rgb = max( vec3( 0.01 ), diffuseColor.rgb * ( vec3( 1.0 ) + archDelta * uArchSurfParams.z ) );
          }`
        );
    }
  };
  mat.customProgramCacheKey = () => 'arch_triplanar_v1';
  mat.needsUpdate = true;
  return mat;
}

// ==================================================
// 1B. 纯哑光边缘渐变窗格 DataTexture 工厂（严格对齐 6号楼 / 如心楼全校标准！）
//   - 严守全校哑光水彩风：零反光、零菲涅耳泛白、零中间横条/假灯光/假百叶；
//   - 渐变严格锚定在「窗洞四周边缘」（上沿窗楣深蓝压影渐变 + 左/右/下三边柔和收边渐暗 + 细腻深色内框镶边），
//     窗芯保持清澈沉稳的哑光晴蓝灰，阳光/背阴对比利落且 100% 不割裂！
// ==================================================
function _createArchGlassTexture({
  topHex = '#4f7aa0',
  botHex = '#42698c',
  edgeRgb = '14, 26, 44',
  topShadowAlpha = 0.56,
  sideShadowAlpha = 0.36,
  botShadowAlpha = 0.34,
  rimAlpha = 0.44,
  disposable = true,
} = {}) {
  if (typeof document === 'undefined') return null;
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });

  // 1. 极克制的哑光晴蓝灰底色（仅微弱自然过渡，窗芯零花哨横带、零反光斑！）
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.00, topHex);
  bg.addColorStop(1.00, botHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. 上沿边缘渐变（窗楣退进深蓝压影，呼应如心楼上缘自然过渡，向下柔和消散至窗芯）
  const topH = Math.round(H * 0.28);
  const topGrad = ctx.createLinearGradient(0, 0, 0, topH);
  topGrad.addColorStop(0.00, `rgba(${edgeRgb}, ${topShadowAlpha})`);
  topGrad.addColorStop(0.38, `rgba(${edgeRgb}, ${(topShadowAlpha * 0.46).toFixed(3)})`);
  topGrad.addColorStop(1.00, `rgba(${edgeRgb}, 0.0)`);
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, topH);

  // 3. 下沿边缘渐变（窗台内缘轻柔收暗，渐变只在下边沿绝不占窗芯！）
  const botH = Math.round(H * 0.18);
  const botGrad = ctx.createLinearGradient(0, H - botH, 0, H);
  botGrad.addColorStop(0.00, `rgba(${edgeRgb}, 0.0)`);
  botGrad.addColorStop(0.62, `rgba(${edgeRgb}, ${(botShadowAlpha * 0.44).toFixed(3)})`);
  botGrad.addColorStop(1.00, `rgba(${edgeRgb}, ${botShadowAlpha})`);
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H - botH, W, botH);

  // 4. 左/右两侧边缘渐变（贴窗框立梃内缘向内柔和过渡，对齐 6号楼窗洞四周立体进深！）
  const sideW = Math.round(W * 0.11);
  const leftGrad = ctx.createLinearGradient(0, 0, sideW, 0);
  leftGrad.addColorStop(0.00, `rgba(${edgeRgb}, ${sideShadowAlpha})`);
  leftGrad.addColorStop(0.50, `rgba(${edgeRgb}, ${(sideShadowAlpha * 0.36).toFixed(3)})`);
  leftGrad.addColorStop(1.00, `rgba(${edgeRgb}, 0.0)`);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, sideW, H);

  const rightGrad = ctx.createLinearGradient(W - sideW, 0, W, 0);
  rightGrad.addColorStop(0.00, `rgba(${edgeRgb}, 0.0)`);
  rightGrad.addColorStop(0.50, `rgba(${edgeRgb}, ${(sideShadowAlpha * 0.36).toFixed(3)})`);
  rightGrad.addColorStop(1.00, `rgba(${edgeRgb}, ${sideShadowAlpha})`);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(W - sideW, 0, sideW, H);

  // 5. 四周细腻深色内框镶边（6号楼 & 如心楼标志性沉稳进深框线）
  ctx.strokeStyle = `rgba(${edgeRgb}, ${rimAlpha})`;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  return _canvasToDataTexture(cv, { repeat: false, srgb: true, disposable });
}

/**
 * 开源全国高校普适 · 6 套纯哑光边缘渐变玻璃色相体系（ARCH_GLASS_PRESETS）
 * 严格按真实建筑照片选择色相：晴空蓝、沉稳深蓝、雾白透亮、建筑镀膜灰青（反光膜风格化表达，零刺眼闪烁）、翡翠青绿、暖茶褐烟熏；
 * 全系严守「零反光高光、零窗芯横带、仅保留四周边缘收暗渐变」全校水彩画风！
 */
export const ARCH_GLASS_PRESETS = Object.freeze({
  sky_blue: {
    id: 'sky_blue',
    label: '经典晴空蓝（如心楼 / 六号楼 / 现代通用教学科研楼）',
    topHex: '#4f7aa0', botHex: '#42698c',
    altTopHex: '#4b759a', altBotHex: '#3f6486',
    darkTopHex: '#35506a', darkBotHex: '#2a4258',
    edgeRgb: '14, 26, 44',
    topShadowAlpha: 0.54, sideShadowAlpha: 0.34, botShadowAlpha: 0.32, rimAlpha: 0.42,
    emissive: 0x102030, emissiveIntensity: 0.12,
  },
  deep_navy: {
    id: 'deep_navy',
    label: '沉稳深蓝 / 藏青（深凹幕墙 / 厚重石材科研实验楼）',
    topHex: '#314f6e', botHex: '#253d56',
    altTopHex: '#2e4a68', altBotHex: '#223850',
    darkTopHex: '#22364c', darkBotHex: '#19293b',
    edgeRgb: '10, 18, 32',
    topShadowAlpha: 0.58, sideShadowAlpha: 0.38, botShadowAlpha: 0.36, rimAlpha: 0.46,
    emissive: 0x0b1624, emissiveIntensity: 0.10,
  },
  frost_white: {
    id: 'frost_white',
    label: '雾白 / 浅银灰透白玻璃（高透明亮窗 / 美术馆 / 白色采光厅）',
    topHex: '#a4b6c4', botHex: '#8fa3b2',
    altTopHex: '#9fb1bf', altBotHex: '#8a9ead',
    darkTopHex: '#6c8090', darkBotHex: '#596d7c',
    edgeRgb: '38, 52, 68',
    topShadowAlpha: 0.42, sideShadowAlpha: 0.28, botShadowAlpha: 0.26, rimAlpha: 0.36,
    emissive: 0x1e2830, emissiveIntensity: 0.08,
  },
  tint_mirror: {
    id: 'tint_mirror',
    label: 'Low-E 镀膜反光膜冷灰青（现代贴膜幕墙，以锐利冷灰边缘对比表达镀膜感、零刺眼闪烁）',
    topHex: '#6c91a6', botHex: '#4b6e82',
    altTopHex: '#668ba0', altBotHex: '#46687c',
    darkTopHex: '#3f5b6c', darkBotHex: '#2e4554',
    edgeRgb: '14, 28, 40',
    topShadowAlpha: 0.64, sideShadowAlpha: 0.44, botShadowAlpha: 0.40, rimAlpha: 0.50,
    emissive: 0x122430, emissiveIntensity: 0.12,
  },
  green_teal: {
    id: 'green_teal',
    label: '翡翠青绿镀膜玻（90–00 年代高校经典绿玻教学楼/图书馆）',
    topHex: '#45766e', botHex: '#355f58',
    altTopHex: '#417068', altBotHex: '#325a53',
    darkTopHex: '#2b4d48', darkBotHex: '#213c38',
    edgeRgb: '12, 30, 28',
    topShadowAlpha: 0.54, sideShadowAlpha: 0.36, botShadowAlpha: 0.34, rimAlpha: 0.44,
    emissive: 0x0d2220, emissiveIntensity: 0.10,
  },
  bronze_smoke: {
    id: 'bronze_smoke',
    label: '暖茶褐 / 古铜烟熏玻（老教学楼 / 书院 / 红砖石材历史馆）',
    topHex: '#5f584f', botHex: '#49433c',
    altTopHex: '#5a534a', altBotHex: '#453f38',
    darkTopHex: '#3d3832', darkBotHex: '#2f2b26',
    edgeRgb: '24, 20, 16',
    topShadowAlpha: 0.54, sideShadowAlpha: 0.36, botShadowAlpha: 0.34, rimAlpha: 0.44,
    emissive: 0x16120e, emissiveIntensity: 0.08,
  },
});

/**
 * 看图选玻璃色相判定器（按真实照片建筑玻璃颜色自动匹配对应纯哑光边缘渐变预设）
 * @param {object} [cue]
 * @param {string} [cue.photoCue='sky_blue'] 'sky_blue'|'deep_navy'|'frost_white'|'tint_mirror'|'green_teal'|'bronze_smoke' 或中文/英文描述词
 */
export function recommendArchGlass({ photoCue = 'sky_blue' } = {}) {
  const c = String(photoCue || 'sky_blue').toLowerCase();
  if (/white|frost|bright|silver_white|透白|白玻|磨砂/.test(c)) return ARCH_GLASS_PRESETS.frost_white;
  if (/mirror|reflective|film|low_e|coating|反光膜|镀膜|银灰/.test(c)) return ARCH_GLASS_PRESETS.tint_mirror;
  if (/deep|navy|dark_blue|深蓝|藏青/.test(c)) return ARCH_GLASS_PRESETS.deep_navy;
  if (/green|teal|emerald|绿玻|青绿/.test(c)) return ARCH_GLASS_PRESETS.green_teal;
  if (/bronze|brown|smoke|tea|茶色|古铜|暖棕/.test(c)) return ARCH_GLASS_PRESETS.bronze_smoke;
  return ARCH_GLASS_PRESETS.sky_blue;
}

/**
 * 保留向后兼容导出（默认全校已锁定纯哑光边缘渐变玻璃，零反光、零菲涅耳泛白）
 */
export function applyArchGlassFresnel(mat) {
  return mat;
}

/**
 * 创建一套严格对齐全校水彩画风的标准建筑调色板材质包
 * @param {object} [opts]
 * @param {boolean} [opts.disposable=true] 切校区时是否允许自动释放（独立校区如杭州/沙河传 true）
 * @param {'photo_adaptive'|'clean_minimal'|'watercolor_pixel'|'heritage_brick'} [opts.surfaceProfile='photo_adaptive']
 * @param {'sky_blue'|'deep_navy'|'frost_white'|'tint_mirror'|'green_teal'|'bronze_smoke'} [opts.glassPreset='sky_blue']
 *   建筑玻璃色相预设（按真实照片选择，全系均为纯哑光四周边缘渐变、零反光）
 * @param {object} [opts.overrides] 允许按学校微调主色十六进制，如 `{ terracotta: 0xb8863c }`
 */
export function createArchPalette({
  disposable = true,
  surfaceProfile = 'photo_adaptive',
  glassPreset = 'sky_blue',
  overrides = {},
} = {}) {
  const hex = {
    stoneWhite:     0xeeede6, // 现代预制白石/暖白混凝土
    stoneWarm:      0xdfd8c8, // 经典暖米黄石材/斩假石
    stoneLightGray: 0xd6d9dd, // 浅冷灰石材/立面竖肋
    stoneMidGray:   0xb8bcc2, // 中灰压顶/腰线/踏步交替
    stoneAshlar:    0x696c71, // 粗面深灰条石基座与挡土墙
    stoneDarkTrim:  0x4a4f56, // 檐口暗缝/阴影滴水槽
    concreteSoffit: 0x52575e, // 悬挑门廊/柱廊深灰吊顶底面
    terracotta:     0xc6896b, // 暖亮陶土红层间饰面（背光亦温暖不发乌！）
    terracottaSeam: 0x9b644c, // 陶板竖向微阴影分缝条
    brickRed:       0xb66854, // 经典高校红砖墙面
    ochre:          0xd2a45a, // 暖姜黄/金赭石材
    woodWarm:       0xb08358, // 暖原木格栅/廊亭/挑檐
    glassMatte:     0x5b7b94, // 统一哑光晴空蓝灰玻璃（老主楼级通透感）
    glassDark:      0x344c5e, // 门厅/深凹影窗哑光深蓝灰玻璃
    skylightGlass:  0x668aa4, // 屋顶天窗浅哑光蓝灰玻璃
    mullionDark:    0x3a434d, // 深灰窗框（传统/深框建筑）
    mullionSilver:  0xb6bec6, // 浅银灰阳极氧化铝窗框（现代幕墙背光清晰锐利！）
    mullionWarmGray:0x95999c, // 中暖灰铝框
    metalBronze:    0x785c47, // 深古铜遮阳百叶/门框
    metalSteel:     0x646d78, // 银灰不锈钢栏杆/扶手
    roofSlate:      0x8b9096, // 干净无拼贴板岩灰防水平屋面
    roofTileGray:   0x626972, // 传统高校青灰坡屋瓦
    roofTileRed:    0xa25440, // 经典红瓦坡屋顶
    plazaLight:     0xd8d5cc, // 浅花岗岩平台/广场铺装
    plazaDark:      0x7d8288, // 深花岗岩条带/阶梯撞色
    ...overrides,
  };

  // 按需预生成最多 4 张极轻量中性表皮调制图（同组所有材质共享，0 冗余显存）
  const surfCache = {};
  const getSurfTex = (presetId) => {
    if (surfaceProfile === 'clean_minimal' || presetId === 'clean_matte') return null;
    if (!(presetId in surfCache)) {
      surfCache[presetId] = _createNeutralSurfaceMap(presetId, disposable);
    }
    return surfCache[presetId];
  };

  const mk = (color, roughness = 0.88, metalness = 0.0, extra = null, surfaceId = 'clean_matte', strengthScale = 1.0) => {
    const m = _makeDisposableMat({ color, roughness, metalness, envMapIntensity: 0, ...(extra || {}) }, disposable);
    let resolvedId = surfaceId;
    if (surfaceProfile === 'clean_minimal') resolvedId = 'clean_matte';
    else if (surfaceProfile === 'watercolor_pixel' && surfaceId !== 'clean_matte') resolvedId = 'plaster_pixel';
    else if (surfaceProfile === 'heritage_brick' && surfaceId === 'cut_stone_panel') resolvedId = 'brick_terracotta';
    const preset = ARCH_SURFACE_PRESETS[resolvedId];
    if (preset && preset.strength > 0) {
      const tex = getSurfTex(resolvedId);
      if (tex) {
        applyArchWorldSurface(m, tex, {
          tileW: preset.tileW,
          tileH: preset.tileH,
          strength: preset.strength * strengthScale,
        });
      }
      m.userData._archSurfacePreset = resolvedId;
      m.userData._archInstanceJitter = preset.instanceJitter;
    } else {
      m.userData._archSurfacePreset = 'clean_matte';
      m.userData._archInstanceJitter = preset ? preset.instanceJitter : 0;
    }
    return m;
  };

  // 按真实照片指定的玻璃色相生成纯哑光「四周边缘渐变」建筑玻璃（零反光、零中间亮带、同楼色相统一！）
  const gp = ARCH_GLASS_PRESETS[glassPreset] || recommendArchGlass({ photoCue: glassPreset });
  const glassTexA = _createArchGlassTexture({
    topHex: gp.topHex, botHex: gp.botHex, edgeRgb: gp.edgeRgb,
    topShadowAlpha: gp.topShadowAlpha, sideShadowAlpha: gp.sideShadowAlpha,
    botShadowAlpha: gp.botShadowAlpha, rimAlpha: gp.rimAlpha,
    disposable,
  });
  const glassTexB = _createArchGlassTexture({
    topHex: gp.altTopHex, botHex: gp.altBotHex, edgeRgb: gp.edgeRgb,
    topShadowAlpha: gp.topShadowAlpha, sideShadowAlpha: gp.sideShadowAlpha,
    botShadowAlpha: gp.botShadowAlpha, rimAlpha: gp.rimAlpha,
    disposable,
  });
  const glassDarkTex = _createArchGlassTexture({
    topHex: gp.darkTopHex, botHex: gp.darkBotHex, edgeRgb: gp.edgeRgb,
    topShadowAlpha: Math.min(0.66, gp.topShadowAlpha + 0.04),
    sideShadowAlpha: Math.min(0.48, gp.sideShadowAlpha + 0.04),
    botShadowAlpha: Math.min(0.44, gp.botShadowAlpha + 0.04),
    rimAlpha: Math.min(0.54, gp.rimAlpha + 0.04),
    disposable,
  });

  const glassMatte = mk(0xffffff, 0.88, 0.0, {
    map: glassTexA,
    emissive: gp.emissive,
    emissiveIntensity: gp.emissiveIntensity,
  }, 'clean_matte');
  glassMatte.userData._archGlassPreset = gp.id;
  glassMatte.userData._isWindowGlass = true;
  const glassMatteAlt = mk(0xffffff, 0.88, 0.0, {
    map: glassTexB,
    emissive: gp.emissive,
    emissiveIntensity: gp.emissiveIntensity,
  }, 'clean_matte');
  glassMatteAlt.userData._archGlassPreset = gp.id;
  glassMatteAlt.userData._isWindowGlass = true;
  const glassDark = mk(0xffffff, 0.90, 0.0, {
    map: glassDarkTex,
    emissive: gp.emissive,
    emissiveIntensity: Math.max(0.06, gp.emissiveIntensity - 0.04),
  }, 'clean_matte');
  glassDark.userData._archGlassPreset = `${gp.id}_dark`;
  glassDark.userData._isWindowGlass = true;
  // 精工护栏夹胶玻璃（清透淡青灰，不抢建筑主体的 1.5px 描边）
  const railGlass = _makeDisposableMat({
    color: 0x88b4cc,
    roughness: 0.55,
    metalness: 0.0,
    envMapIntensity: 0,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  }, disposable);
  railGlass.userData._noVColBake = true;

  const res = {
    // 大块干挂石板微色差组团
    stoneWhite:     mk(hex.stoneWhite, 0.86, 0.0, null, 'cut_stone_panel', 0.90),
    stoneWarm:      mk(hex.stoneWarm, 0.88, 0.0, null, 'plaster_pixel', 0.95),
    // 细高频竖向凹槽石肋保持 clean_matte + 构件级微色差（避免细肋叠缝杂乱，同时呈现预制石肋微色差组团！）
    stoneLightGray: mk(hex.stoneLightGray, 0.86, 0.0, null, 'clean_matte'),
    stoneMidGray:   mk(hex.stoneMidGray, 0.88, 0.0, null, 'clean_matte'),
    // 粗面条石砌筑组团（仅用于照片 100% 实锤为粗面条石的大面积基座墙、照壁与山地挡土墙！）
    stoneAshlar:    mk(hex.stoneAshlar, 0.94, 0.0, null, 'ashlar_masonry', 1.15),
    // 独立深灰清水混凝土柱材（绝不在细方柱上贴砖缝！用克制水彩微像素块面表现厚重石/砼质感）
    concreteColumn: mk(hex.stoneAshlar, 0.90, 0.0, null, 'plaster_pixel', 0.80),
    stoneDarkTrim:  mk(hex.stoneDarkTrim, 0.90, 0.0, null, 'clean_matte'),
    concreteSoffit: mk(hex.concreteSoffit, 0.92, 0.0, null, 'clean_matte'),
    // 现代暖陶饰面板：非砌砖！采用风格化水彩微像素块面色差（杜绝假砖缝割裂感！）
    terracotta:     mk(hex.terracotta, 0.86, 0.0, null, 'plaster_pixel', 1.05),
    terracottaSeam: mk(hex.terracottaSeam, 0.90, 0.0, null, 'clean_matte'),
    // 仅明确实锤为传统红砖/青砖砌墙时才显式使用 brickRed 具象砖块组团
    brickRed:       mk(hex.brickRed, 0.90, 0.0, null, 'brick_terracotta', 1.10),
    ochre:          mk(hex.ochre, 0.86, 0.0, null, 'cut_stone_panel', 0.95),
    woodWarm:       mk(hex.woodWarm, 0.84, 0.0, null, 'clean_matte'),
    glassMatte,
    glassMatteAlt,
    glassDark,
    railGlass,
    skylightGlass:  (() => {
      const sm = mk(0xffffff, 0.88, 0.0, {
        map: glassTexA,
        emissive: 0x122436,
        emissiveIntensity: 0.10,
      }, 'clean_matte');
      sm.userData._isSkylightGlass = true;
      return sm;
    })(),
    mullionDark:    mk(hex.mullionDark, 0.82, 0.04, null, 'clean_matte'),
    mullionSilver:  mk(hex.mullionSilver, 0.76, 0.06, null, 'clean_matte'),
    mullionWarmGray:mk(hex.mullionWarmGray, 0.80, 0.04, null, 'clean_matte'),
    metalBronze:    mk(hex.metalBronze, 0.78, 0.08, null, 'clean_matte'),
    metalSteel:     mk(hex.metalSteel, 0.68, 0.12, null, 'clean_matte'),
    // 干净水彩微像素块面屋顶与石板台地
    roofSlate:      mk(hex.roofSlate, 0.94, 0.0, null, 'plaster_pixel', 0.85),
    roofTileGray:   mk(hex.roofTileGray, 0.90, 0.0, null, 'brick_terracotta', 0.75),
    roofTileRed:    mk(hex.roofTileRed, 0.88, 0.0, null, 'brick_terracotta', 0.85),
    plazaLight:     mk(hex.plazaLight, 0.90, 0.0, null, 'cut_stone_panel', 0.75),
    plazaDark:      mk(hex.plazaDark, 0.90, 0.0, null, 'plaster_pixel', 0.75),
  };
  // 预制竖向石肋与踏步石块开启轻度构件级组团微色差（铝框/栏杆/吊顶保持 0 抖动以维持精工感）
  if (surfaceProfile !== 'clean_minimal') {
    res.stoneLightGray.userData._archInstanceJitter = 0.022;
    res.stoneMidGray.userData._archInstanceJitter = 0.015;
    res.woodWarm.userData._archInstanceJitter = 0.024;
  }
  return res;
}

// ==================================================
// 2. 开源合规中性无衬线建筑标识牌材质工厂（禁校徽、禁书法体）
// ==================================================
function _createNeutralSignTexture({
  text = '',
  subText = '',
  bgColor = '#54585e',
  textColor = '#eef0f2',
  subColor = '#cfd5dc',
  accentColor = '#d2c8b4',
  align = 'center',
  widthPx = 512,
  heightPx = 128,
  disposable = true,
}) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = widthPx;
  cv.height = heightPx;
  const ctx = cv.getContext('2d', { willReadFrequently: true });

  // 哑光建筑石材/金属底板（极克制细微层次，无任何校徽图案）
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, widthPx, heightPx);

  // 顶部与底部 2px 极简建筑分格细线
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(18, 12, widthPx - 36, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(18, heightPx - 14, widthPx - 36, 2);

  // 仅左对齐时点缀一条极简几何竖杠（非徽标）
  const padX = 28;
  const tx = align === 'left' ? padX + 12 : (align === 'right' ? widthPx - padX : widthPx * 0.5);
  if (align === 'left' && accentColor) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(padX, 28, 4, heightPx - 56);
  }

  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  // 严格锁定中性无衬线字体（禁止书法字体）
  const mainSize = subText ? Math.round(heightPx * 0.34) : Math.round(heightPx * 0.42);
  ctx.font = `600 ${mainSize}px ${_NEUTRAL_SANS_STACK}`;
  ctx.fillStyle = textColor;
  const mainY = subText ? heightPx * 0.41 : heightPx * 0.51;
  ctx.fillText(String(text || ''), tx, mainY, widthPx - padX * 2 - 16);

  if (subText) {
    const subSize = Math.round(heightPx * 0.16);
    ctx.font = `500 ${subSize}px ${_NEUTRAL_SANS_STACK}`;
    ctx.fillStyle = subColor;
    ctx.fillText(String(subText), tx, heightPx * 0.72, widthPx - padX * 2 - 16);
  }

  return _canvasToDataTexture(cv, { repeat: false, srgb: true, disposable });
}

// ==================================================
// 3. 核心建筑构造器：createArchKitBuilder
// ==================================================
/**
 * 创建单栋/单组建筑的标准化 3D 构造器（内置 InstancedMesh 分桶合批、防闪烁、自动碰撞与台地步行高度）
 *
 * @param {THREE.Object3D} parent 要挂载的父 Group
 * @param {object} [opts]
 * @param {string} [opts.name='ArchKit_Building'] 建筑组名
 * @param {number} [opts.originX=0] 局部坐标系原点世界 X
 * @param {number} [opts.originZ=0] 局部坐标系原点世界 Z
 * @param {number} [opts.rotY=0] 局部坐标系绕 Y 轴旋转弧度
 * @param {object} [opts.palette] `createArchPalette()` 返回值（缺省自动创建）
 * @param {boolean} [opts.disposable=true] 材质/贴图是否标记切校区自动释放
 * @param {Function} [opts.addCollider] `(minX, maxX, minZ, maxZ) => void`
 * @param {Array} [opts.groundHeightQueries] `Array<(wx, wz, curY) => number | null>`
 * @param {Array} [opts.blockedQueries] `Array<(wx, wz, r, playerY) => boolean>`
 */
export function createArchKitBuilder(parent, {
  name = 'ArchKit_Building',
  originX = 0,
  originZ = 0,
  rotY = 0,
  palette = null,
  disposable = true,
  addCollider = null,
  groundHeightQueries = null,
  blockedQueries = null,
} = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(originX, 0, originZ);
  if (rotY) group.rotation.y = rotY;
  if (parent) parent.add(group);

  const P = palette || createArchPalette({ disposable });
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  // 局部坐标 <-> 世界坐标互转（支持任意旋转角建筑的碰撞盒与可步行台地/台阶！）
  const localToWorld = (lx, lz) => [
    originX + lx * cosR + lz * sinR,
    originZ - lx * sinR + lz * cosR,
  ];
  const worldToLocal = (wx, wz) => {
    const dx = wx - originX;
    const dz = wz - originZ;
    return [
      dx * cosR - dz * sinR,
      dx * sinR + dz * cosR,
    ];
  };

  // 分桶合批注册表（按 shape + material.uuid + castShadow + receiveShadow + noBuildingFade）
  const buckets = new Map();
  const extraMeshes = [];
  const localGroundQueries = [];
  const localBlockedQueries = [];
  // 建筑工程逻辑与一致性拓扑登记表（用于自动转角融合、台地贴墙吸附、台阶精准咬合与 flush() 10 项全自动体检！）
  const topo = {
    wings: [],      // { id, x0, x1, z0, z1, y0, plinthH, y1, hasMonolithicCorners }
    plinths: [],    // { x0, x1, z0, z1, y0, y1 }
    windows: [],    // { glassFamily, mullionId, floors, bays, intentionalVariant }
    terraces: [],   // { id, cx, cz, w, d, x0, x1, z0, z1, y0, y1, railH, railMatId, topMatId, railSides, openEdges, sealedSides, intentionalVariant }
    stairs: [],     // { id, dir, side, offset, cx, cz, width, run, steps, stepRise, stepTread, cheekWidth, handrail, y0, y1, terraceId, intentionalVariant, intentionalOffset }
    monuments: [],  // { id, side, terraceId, x0, x1, z0, z1, y0, y1 }
    pavings: [],    // { id, cx, cz, w, d, stripeAxis, pitch, stripeW, baseMatId, stripeMatId, intentionalVariant }
    approaches: [], // { id, cx, cz, w, d, axis, intentionalOffset }
    railSegments: [], // { id, owner, x0, z0, x1, z1, y }（用于核查扶手交叉穿模！）
  };
  const _mat4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scl = new THREE.Vector3();

  function _pushInstance(shape, mat, m4, { castShadow = true, receiveShadow = true, noBuildingFade = false, colorJitter = null } = {}) {
    if (!mat) return;
    const key = `${shape}|${mat.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}|${noBuildingFade ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { shape, mat, castShadow, receiveShadow, noBuildingFade, mats: [], jitters: [] };
      buckets.set(key, b);
    }
    b.mats.push(m4.clone());
    // 确定性构件级微色差（如石肋/柱墩/台阶相邻块 ±2% 柔和手绘组团色差，玻璃与细框默认 0 保持清爽）
    const defaultJitter = mat.map ? 0 : (mat.userData?._archInstanceJitter || 0);
    b.jitters.push(colorJitter === null ? defaultJitter : colorJitter);
  }

  /**
   * 底层合批长方体原语（中心点 x, y, z；尺寸 w, h, d）
   */
  function addBox(x, y, z, w, h, d, mat, {
    castShadow = true,
    receiveShadow = true,
    noBuildingFade = false,
    rx = 0,
    ry = 0,
    rz = 0,
  } = {}) {
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) return;
    _pos.set(x, y, z);
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _scl.set(w, h, d);
    _mat4.compose(_pos, _quat, _scl);
    _pushInstance('box', mat, _mat4, { castShadow, receiveShadow, noBuildingFade });
  }

  /**
   * 底层合批圆柱原语（中心点 x, y, z；半径 r；高度 h）
   */
  function addCyl(x, y, z, r, h, mat, {
    castShadow = true,
    receiveShadow = true,
    noBuildingFade = false,
    rx = 0,
    ry = 0,
    rz = 0,
  } = {}) {
    if (r <= 0.001 || h <= 0.001) return;
    _pos.set(x, y, z);
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _scl.set(r * 2, h, r * 2);
    _mat4.compose(_pos, _quat, _scl);
    _pushInstance('cyl', mat, _mat4, { castShadow, receiveShadow, noBuildingFade });
  }

  /**
   * 注册建筑局部矩形碰撞盒（旋转建筑自动取安全包围或高度敏感检测）
   */
  function addLocalCollider(minX, maxX, minZ, maxZ, { pad = 0.0, maxY = Infinity } = {}) {
    const x0 = Math.min(minX, maxX) - pad;
    const x1 = Math.max(minX, maxX) + pad;
    const z0 = Math.min(minZ, maxZ) - pad;
    const z1 = Math.max(minZ, maxZ) + pad;
    if (maxY < Infinity || Math.abs(rotY) > 1e-4) {
      localBlockedQueries.push((lx, lz, r, playerY) => {
        if (playerY !== null && playerY !== undefined && playerY >= maxY - 0.15) return false;
        return lx + r > x0 && lx - r < x1 && lz + r > z0 && lz - r < z1;
      });
    } else if (addCollider) {
      const [wx0, wz0] = localToWorld(x0, z0);
      const [wx1, wz1] = localToWorld(x1, z1);
      addCollider(Math.min(wx0, wx1), Math.max(wx0, wx1), Math.min(wz0, wz1), Math.max(wz0, wz1));
    }
  }

  // 辅助：将沿墙面局部坐标系 (along, y, out) 转换为建筑局部坐标系 (lx, y, lz)
  // axis === 'x' 表示墙体沿 X 方向延伸，facing = +1(+Z) 或 -1(-Z)
  // axis === 'z' 表示墙体沿 Z 方向延伸，facing = +1(+X) 或 -1(-X)
  function _wallBox(originAlong, originNormal, axis, facing, alongOff, yCenter, outOff, lenAlong, h, thickNormal, mat, opts) {
    if (axis === 'x') {
      addBox(originAlong + alongOff, yCenter, originNormal + facing * outOff, lenAlong, h, thickNormal, mat, opts);
    } else {
      addBox(originNormal + facing * outOff, yCenter, originAlong + alongOff, thickNormal, h, lenAlong, mat, opts);
    }
  }

  // ==================================================
  // 原语 A0：整体建筑翼楼登记与一体转角浇筑（彻底消除「墙板拼盒 / 转角缺口」！）
  //   - 登记建筑外包轮廓供台地自动贴墙吸附与工程体检；
  //   - 在 4 个 90° 外转角生成连续贯通的一体厚石角墩，把正交立面和女儿墙焊成一整栋完整建筑！
  // ==================================================
  function registerWingMass({
    id = '',
    cx, cz, w, d,
    y0 = 0,
    plinthH = 4.0,
    y1 = 19.6,
    parapetH = 0.95,
    cornerMat = P.stoneWhite,
    cornerW = 2.4,
    cornerOut = 0.28,
    castCorners = true,
    skipCorners = [], // 如 ['ne','nw','se','sw'] 中已被相邻连翼完全吞没的内角
  }) {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const rec = {
      id: id || `wing_${topo.wings.length}`,
      cx, cz, w, d,
      x0: cx - hw, x1: cx + hw,
      z0: cz - hd, z1: cz + hd,
      y0, plinthH, y1, parapetH,
      hasMonolithicCorners: !!castCorners,
    };
    topo.wings.push(rec);

    if (castCorners && cornerW > 0.2 && cornerMat) {
      // 四角一体 L 包角石墩：从首层滴水槽顶（plinthH）贯通至女儿墙顶（y1 + parapetH + 0.02），
      // X/Z 双向同时探出 cornerOut，把两面正交墙与顶檐无缝锁成整体（零转角锯齿缺口！）
      const colH = (y1 + parapetH + 0.02) - plinthH;
      const colY = plinthH + colH * 0.5;
      const defs = [
        ['nw', -1, -1],
        ['ne',  1, -1],
        ['sw', -1,  1],
        ['se',  1,  1],
      ];
      for (const [tag, sx, sz] of defs) {
        if (skipCorners.includes(tag)) continue;
        const px = cx + sx * (hw + cornerOut - cornerW * 0.5);
        const pz = cz + sz * (hd + cornerOut - cornerW * 0.5);
        addBox(px, colY, pz, cornerW, colH, cornerW, cornerMat, { castShadow: true, receiveShadow: true });
      }
    }
    return rec;
  }

  // ==================================================
  // 原语 A：实心厚重条石基座 + 顶沿阴影滴水槽（瞬间拉开首层体量层次）
  // ==================================================
  function addPlinthBand({
    cx, cz, w, d,
    y0 = 0, y1 = 3.8,
    wallMat = P.stoneAshlar,
    revealH = 0.28,
    revealMat = P.stoneDarkTrim,
    capH = 0.16,
    capMat = P.stoneMidGray,
    inset = 0.0,
    noBuildingFade = false,
  }) {
    const bw = w - inset * 2;
    const bd = d - inset * 2;
    const bodyH = Math.max(0.4, (y1 - y0) - revealH);
    addBox(cx, y0 + bodyH * 0.5, cz, bw, bodyH, bd, wallMat, { castShadow: true, receiveShadow: true, noBuildingFade });
    if (capH > 0.01 && capMat) {
      addBox(cx, y0 + bodyH - capH * 0.5, cz, bw + 0.12, capH, bd + 0.12, capMat, { castShadow: false, receiveShadow: true, noBuildingFade });
    }
    if (revealH > 0.01 && revealMat) {
      addBox(cx, y0 + bodyH + revealH * 0.5, cz, bw - 0.36, revealH, bd - 0.36, revealMat, { castShadow: false, receiveShadow: true, noBuildingFade });
    }
    topo.plinths.push({
      x0: cx - bw * 0.5, x1: cx + bw * 0.5,
      z0: cz - bd * 0.5, z1: cz + bd * 0.5,
      y0, y1,
    });
  }

  // ==================================================
  // 原语 B：真 3D 退进开窗立面墙（老主楼 / 新主楼 / HENN 四级进深核心原语 v2！）
  //   - Level 1 (+pierOut)：外凸主结构柱墩与两端转角墙墩（实投立体建筑影）
  //   - Level 2 (+0.06m)：水平层间上下收口挑沿 / 窗台压条（拉开腰带与窗洞边界）
  //   - Level 3 (0.00m)：层间实墙腰带（可选竖向板块分缝，打破扁平长胶带感）
  //   - Level 4 (-recess)：逐层逐跨独立 UV 哑光天光玻璃（双变体呼吸感）+ 高对比独立四边窗框与密模数铝梃
  // ==================================================
  function addRecessedBayWall({
    x, z,
    length,
    y0 = 3.8,
    floors = 4,
    floorH = 3.8,
    axis = 'x',        // 'x' = 墙沿 X 延伸（朝 ±Z）；'z' = 墙沿 Z 延伸（朝 ±X）
    facing = 1,        // +1 或 -1
    bays = 10,
    endPierW = 2.4,    // 两端宽转角实墙墩
    pierW = 0.72,      // 中间竖向承重柱墩宽（0 表示连续通长带形窗）
    effectivePierW = null, // 当外层自定义覆盖壁柱（如抗掠射双层柱 pierW=0）时传入真实柱宽，确保窗格按真实净开间 100% 等分对称！
    pierEvery = 1,     // 每隔多少跨设一根主柱墩
    pierOut = 0.16,    // 主结构柱墩相对层间腰带的外凸进深（拉出鲜明 4 级建筑立体层次！）
    recess = 0.50,     // 玻璃相对层间腰带的真实 3D 凹进深度（≥0.38m）
    spandrelH = 1.06,  // 层间水平实墙腰带高度
    spandrelOut = 0.0, // 层间腰带相对外表面的微偏移
    topBandH = 0.95,   // 最顶层檐口梁高度
    wallMat = P.stoneWhite,
    spandrelMat = null,
    spandrelTrimMat = null, // 层间腰带上下精致金属/白石收口线
    spandrelSeamMat = null, // 传入时为层间腰带增加模块化竖向板块分缝（打破塑料长条感！）
    glassMat = P.glassMatte,
    glassMatAlt = P.glassMatteAlt || null,
    mullionMat = P.mullionSilver || P.mullionDark,
    sillMat = null,
    sillOut = 0.07,
    mullionsPerBay = 3,
    subTransom = true,
    finCountPerBay = 0,  // 可选：每跨附加竖向遮阳百叶肋数
    finW = 0.14,
    finDepth = 0.34,
    finMat = null,
    backingThick = 0.24,
    intentionalVariant = false,
  }) {
    const spMat = spandrelMat || wallMat;
    const totalH = floors * floorH + topBandH;
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    const innerLen = Math.max(1.0, length - endPierW * 2);
    const baySpan = innerLen / Math.max(1, bays);
    const pierDepth = recess + backingThick + pierOut;

    topo.windows.push({
      glassFamily: glassMat?.userData?._archGlassPreset || glassMat?.uuid || 'none',
      mullionId: mullionMat?.uuid || 'none',
      floors,
      bays,
      intentionalVariant: !!intentionalVariant,
    });

    // 1. 逐层逐跨独立 UV 哑光天光玻璃（每跨每层严对 [0,1]×[0,1] UV，不拉伸、双变体呼吸感、零背光死黑！）
    const gMatB = glassMatAlt || glassMat;
    for (let f = 0; f < floors; f++) {
      const winH = floorH - spandrelH;
      if (winH <= 0.2) continue;
      const wy = y0 + f * floorH + spandrelH + winH * 0.5;
      for (let i = 0; i < bays; i++) {
        const bayMid = -innerLen * 0.5 + (i + 0.5) * baySpan;
        const useAlt = ((i + f * 3) % 2 === 1);
        _wallBox(
          originAlong, originNormal, axis, facing,
          bayMid, wy, -(recess + backingThick * 0.5),
          baySpan + 0.02, winH + 0.06, backingThick,
          useAlt ? gMatB : glassMat,
          { castShadow: false, receiveShadow: true }
        );
      }
    }

    // 2. 两端厚重转角实墙柱墩（比中间主柱再探出 4cm，强化体块收口与水彩描边）
    if (endPierW > 0.05) {
      const endOut = pierOut + 0.04;
      const endDepth = recess + backingThick + endOut;
      for (const s of [-1, 1]) {
        _wallBox(
          originAlong, originNormal, axis, facing,
          s * (length * 0.5 - endPierW * 0.5),
          y0 + totalH * 0.5,
          endOut - endDepth * 0.5,
          endPierW, totalH, endDepth,
          wallMat,
          { castShadow: true, receiveShadow: true }
        );
      }
    }

    // 3. 逐层水平层间实墙腰带（spandrel）+ 上下收口挑线 + 独立四边铝窗框（头梁/窗台/中横梃）+ 顶檐大梁
    const spDepth = recess + 0.04 + spandrelOut;
    const trimH = spandrelTrimMat ? 0.13 : 0.0;
    const frameDepth = 0.14;
    const frameOut = -(recess - frameDepth * 0.5 - 0.05); // 竖梃探出横梃 3.5cm，立体层次清晰且 6 面零共面！

    for (let f = 0; f < floors; f++) {
      const fy0 = y0 + f * floorH;
      const winH = floorH - spandrelH;
      // 3a. 层间实墙腰带本体（若带上下金属/白石收口条，则本体夹在两条收口线之间，6 面零共面！）
      if (spandrelH > 0.05) {
        const coreSpH = Math.max(0.15, spandrelH - trimH * 2);
        const coreSpY = fy0 + trimH + coreSpH * 0.5;
        _wallBox(
          originAlong, originNormal, axis, facing,
          0, coreSpY, spandrelOut - spDepth * 0.5,
          innerLen, coreSpH, spDepth,
          spMat,
          { castShadow: true, receiveShadow: true }
        );
        if (spandrelTrimMat) {
          const trimDepth = recess + 0.10 + spandrelOut;
          // 下收口线（窗顶挑沿，压出清晰阴影线！）
          _wallBox(
            originAlong, originNormal, axis, facing,
            0, fy0 + trimH * 0.5, spandrelOut + 0.06 - trimDepth * 0.5,
            innerLen - 0.02, trimH, trimDepth,
            spandrelTrimMat,
            { castShadow: false, receiveShadow: true }
          );
          // 上收口线（窗台压顶线，承接上方明快铝窗框！）
          _wallBox(
            originAlong, originNormal, axis, facing,
            0, fy0 + spandrelH - trimH * 0.5, spandrelOut + 0.06 - trimDepth * 0.5,
            innerLen - 0.02, trimH, trimDepth,
            spandrelTrimMat,
            { castShadow: false, receiveShadow: true }
          );
        }
      }
      // 3b. 独立立体窗台压顶（无 spandrelTrimMat 时启用）
      if (sillMat && !spandrelTrimMat && spandrelH > 0.05) {
        _wallBox(
          originAlong, originNormal, axis, facing,
          0, fy0 + spandrelH + 0.055, spandrelOut + sillOut * 0.5 - (recess * 0.5),
          innerLen - 0.02, 0.11, recess + sillOut,
          sillMat,
          { castShadow: false, receiveShadow: true }
        );
      }
      // 3c. 窗洞内高对比浅银/深灰独立水平窗框（比竖梃微退 3.5cm，模拟真实幕墙横梃插接竖梃，彻底零交叉共面！）
      if (winH > 0.5) {
        const hBarDepth = 0.10;
        const hBarOut = -(recess - hBarDepth * 0.5 - 0.025);
        _wallBox(originAlong, originNormal, axis, facing, 0, fy0 + spandrelH + 0.055, hBarOut, innerLen - 0.04, 0.11, hBarDepth, mullionMat, { castShadow: false, receiveShadow: true });
        _wallBox(originAlong, originNormal, axis, facing, 0, fy0 + floorH - 0.06, hBarOut, innerLen - 0.04, 0.12, hBarDepth, mullionMat, { castShadow: false, receiveShadow: true });
        if (subTransom && winH > 1.2) {
          const transY = fy0 + spandrelH + winH * 0.70;
          _wallBox(originAlong, originNormal, axis, facing, 0, transY, hBarOut, innerLen - 0.04, 0.095, hBarDepth, mullionMat, { castShadow: false, receiveShadow: true });
        }
      }
    }

    // 顶部通长檐口大梁（顶面高出角柱 0.02m、外表面出挑 pierOut + 0.06m，6 面零共面！）
    if (topBandH > 0.05) {
      const topOut = pierOut + 0.06;
      const topDepth = recess + backingThick * 0.6 + topOut;
      _wallBox(
        originAlong, originNormal, axis, facing,
        0, y0 + floors * floorH + topBandH * 0.5 + 0.01, topOut - topDepth * 0.5,
        innerLen, topBandH + 0.02, topDepth,
        wallMat,
        { castShadow: true, receiveShadow: true }
      );
    }

    // 4. 中间外凸主结构柱墩 + 净开间等分对称窗梃（彻底消除砖柱吃边导致的左右窗扇不等宽！）+ 层间分缝 + 可选竖向遮阳百叶
    const pierRunH = floors * floorH;
    const coreSpH = Math.max(0.15, spandrelH - trimH * 2);
    const stepPier = Math.max(1, pierEvery);
    const effPierW = (effectivePierW != null) ? Math.max(0, effectivePierW) : Math.max(0, pierW);

    const pierIndices = [0];
    for (let i = 1; i < bays; i++) {
      const isPierBoundary = (effPierW > 0.05 && (i % stepPier === 0));
      if (isPierBoundary) {
        pierIndices.push(i);
        if (pierW > 0.05) {
          const along = -innerLen * 0.5 + i * baySpan;
          _wallBox(
            originAlong, originNormal, axis, facing,
            along, y0 + pierRunH * 0.5, pierOut - pierDepth * 0.5,
            pierW, pierRunH, pierDepth,
            wallMat,
            { castShadow: true, receiveShadow: true }
          );
        }
      }
    }
    pierIndices.push(bays);

    // 按相邻实柱之间的「真实净玻璃开间 [openL, openR]」严格等分全部竖梃（每扇玻璃宽度 100% 相等对称！）
    for (let gi = 0; gi < pierIndices.length - 1; gi++) {
      const b0 = pierIndices[gi];
      const b1 = pierIndices[gi + 1];
      const subBays = b1 - b0;
      const rawL = -innerLen * 0.5 + b0 * baySpan;
      const rawR = -innerLen * 0.5 + b1 * baySpan;
      const insetL = b0 > 0 ? effPierW * 0.5 : 0.0;
      const insetR = b1 < bays ? effPierW * 0.5 : 0.0;
      const openL = rawL + insetL;
      const openR = rawR - insetR;
      const clearSpan = Math.max(0.4, openR - openL);
      const panesInGroup = Math.max(1, subBays * (mullionsPerBay + 1));

      for (let p = 1; p < panesInGroup; p++) {
        const ma = openL + (clearSpan * p) / panesInGroup;
        const isMajorDiv = (subBays > 1 && (p % (mullionsPerBay + 1) === 0));
        const mw = isMajorDiv ? 0.15 : 0.11;
        const mOut = isMajorDiv ? (frameOut + 0.012) : frameOut;
        const mDepth = isMajorDiv ? (frameDepth + 0.025) : frameDepth;
        for (let f = 0; f < floors; f++) {
          const winH = floorH - spandrelH;
          if (winH <= 0.2) continue;
          const wy = y0 + f * floorH + spandrelH + winH * 0.5;
          _wallBox(
            originAlong, originNormal, axis, facing,
            ma, wy, mOut,
            mw, winH - 0.14, mDepth,
            mullionMat,
            { castShadow: false, receiveShadow: true }
          );
          if (spandrelSeamMat && coreSpH > 0.25 && !isMajorDiv) {
            const sy = y0 + f * floorH + trimH + coreSpH * 0.5;
            _wallBox(
              originAlong, originNormal, axis, facing,
              ma, sy, spandrelOut + 0.015,
              0.08, coreSpH - 0.04, 0.05,
              spandrelSeamMat,
              { castShadow: false, receiveShadow: true }
            );
          }
        }
      }

      if (finCountPerBay > 0) {
        const fMat = finMat || wallMat;
        const totalFins = subBays * finCountPerBay;
        for (let k = 1; k <= totalFins; k++) {
          const fa = openL + (clearSpan * k) / (totalFins + 1);
          _wallBox(
            originAlong, originNormal, axis, facing,
            fa, y0 + (floors * floorH) * 0.5, -(recess - finDepth * 0.5 - 0.04),
            finW, floors * floorH - 0.1, finDepth,
            fMat,
            { castShadow: false, receiveShadow: true }
          );
        }
      }
    }
  }

  // ==================================================
  // 原语 C：雕塑感竖向凹槽预制石材端墙（对标 HENN / 晨兴音乐厅端墙肌理！）
  //   - 外围厚石材边框 + 阵列 3D 竖向石肋 + 可选中央深邃通高阴影竖缝 + 水平板缝线
  // ==================================================
  function addFlutedFinWall({
    x, z,
    length,
    y0 = 3.8,
    h = 16.0,
    axis = 'z',
    facing = 1,
    wallMat = P.stoneWhite,
    finMat = P.stoneLightGray,
    revealMat = P.stoneDarkTrim,
    jointMat = P.stoneMidGray,
    frameBorder = 0.95,
    ribPitch = 0.92,
    ribW = 0.42,
    ribDepth = 0.24,
    centerSlotW = 1.4,
    centerSlotDepth = 0.85,
    panelRows = 4,
    baseDepth = 0.55,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    const innerLen = Math.max(1.0, length - frameBorder * 2);
    const innerH = Math.max(1.0, h - frameBorder * 1.6);
    const innerCY = y0 + frameBorder * 0.65 + innerH * 0.5;

    // 1. 外围厚重立体石材画框（左/右/上/下 4 根粗实框）
    const frameDepth = baseDepth + ribDepth + 0.14;
    for (const s of [-1, 1]) {
      _wallBox(
        originAlong, originNormal, axis, facing,
        s * (length * 0.5 - frameBorder * 0.5), y0 + h * 0.5, 0.10 - frameDepth * 0.5,
        frameBorder, h, frameDepth,
        wallMat,
        { castShadow: true, receiveShadow: true }
      );
    }
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h - frameBorder * 0.48, 0.10 - frameDepth * 0.5,
      innerLen, frameBorder * 0.96, frameDepth,
      wallMat,
      { castShadow: true, receiveShadow: true }
    );
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + frameBorder * 0.32, 0.06 - frameDepth * 0.5,
      innerLen, frameBorder * 0.65, frameDepth - 0.06,
      wallMat,
      { castShadow: true, receiveShadow: true }
    );

    // 2. 退进基底墙面（若有中央深缝则分左右两片，中缝露深暗槽！）
    if (centerSlotW > 0.1) {
      const sideW = (innerLen - centerSlotW) * 0.5;
      // 中央深凹阴影缝底板
      _wallBox(
        originAlong, originNormal, axis, facing,
        0, innerCY, -(centerSlotDepth + 0.18),
        centerSlotW + 0.24, innerH + 0.1, 0.26,
        revealMat,
        { castShadow: false, receiveShadow: true }
      );
      for (const s of [-1, 1]) {
        const panelCenter = s * (centerSlotW * 0.5 + sideW * 0.5);
        _wallBox(
          originAlong, originNormal, axis, facing,
          panelCenter, innerCY, -(ribDepth + baseDepth * 0.5),
          sideW, innerH, baseDepth,
          wallMat,
          { castShadow: true, receiveShadow: true }
        );
        // 3D 竖向预制凹槽石肋（精细高频肋条关阴影，靠法线水彩三色阶+描边立出超清晰建筑肌理！）
        const nRibs = Math.max(2, Math.floor((sideW - 0.5) / ribPitch));
        const pitch = (sideW - 0.45) / nRibs;
        for (let r = 0; r <= nRibs; r++) {
          const ra = s * (centerSlotW * 0.5 + 0.22 + r * pitch);
          _wallBox(
            originAlong, originNormal, axis, facing,
            ra, innerCY, -(ribDepth * 0.5 + 0.02),
            ribW, innerH - 0.12, ribDepth,
            finMat,
            { castShadow: false, receiveShadow: true }
          );
        }
      }
    } else {
      _wallBox(
        originAlong, originNormal, axis, facing,
        0, innerCY, -(ribDepth + baseDepth * 0.5),
        innerLen, innerH, baseDepth,
        wallMat,
        { castShadow: true, receiveShadow: true }
      );
      const nRibs = Math.max(4, Math.floor((innerLen - 0.6) / ribPitch));
      const pitch = (innerLen - 0.5) / nRibs;
      for (let r = 0; r <= nRibs; r++) {
        const ra = -innerLen * 0.5 + 0.25 + r * pitch;
        _wallBox(
          originAlong, originNormal, axis, facing,
          ra, innerCY, -(ribDepth * 0.5 + 0.02),
          ribW, innerH - 0.12, ribDepth,
          finMat,
          { castShadow: false, receiveShadow: true }
        );
      }
    }

    // 3. 水平预制石板分缝线条（紧贴竖肋前缘微退 2.5cm，呈现柔和连续预制板缝，杜绝黑点虚线感！）
    for (let p = 1; p < panelRows; p++) {
      const py = y0 + frameBorder * 0.65 + (innerH * p) / panelRows;
      if (centerSlotW > 0.1) {
        const sideW = (innerLen - centerSlotW) * 0.5;
        for (const s of [-1, 1]) {
          _wallBox(
            originAlong, originNormal, axis, facing,
            s * (centerSlotW * 0.5 + sideW * 0.5), py, -(ribDepth * 0.45),
            sideW - 0.04, 0.09, ribDepth * 0.85,
            jointMat,
            { castShadow: false, receiveShadow: true }
          );
        }
      } else {
        _wallBox(
          originAlong, originNormal, axis, facing,
          0, py, -(ribDepth * 0.45),
          innerLen - 0.04, 0.09, ribDepth * 0.85,
          jointMat,
          { castShadow: false, receiveShadow: true }
        );
      }
    }
  }

  // ==================================================
  // 原语 D：戏剧性悬挑建筑大门框（顶部深出挑屋檐 + 两侧厚框翼 + 深炭灰吊顶底板）
  // ==================================================
  function addPortalFrame({
    x, z,
    span,
    y0 = 3.8,
    h = 16.2,
    overhang = 2.0,
    axis = 'z',
    facing = 1,
    frameMat = P.stoneWhite,
    soffitMat = P.concreteSoffit,
    sideThick = 1.15,
    topThick = 1.25,
    bottomThick = 0.0,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    const outMid = overhang * 0.5;

    // 顶部悬挑大檐框（实投浓重建筑顶影！）
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h - topThick * 0.5, outMid,
      span, topThick, overhang,
      frameMat,
      { castShadow: true, receiveShadow: true }
    );
    // 悬挑檐下深炭灰吊顶底板（低 4cm，形成锐利明暗对比）
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h - topThick - 0.04, outMid - 0.08,
      span - sideThick * 2 + 0.06, 0.08, overhang - 0.16,
      soffitMat,
      { castShadow: false, receiveShadow: true }
    );
    // 左右两侧悬挑实框翼墙
    for (const s of [-1, 1]) {
      _wallBox(
        originAlong, originNormal, axis, facing,
        s * (span * 0.5 - sideThick * 0.5),
        y0 + (h - topThick) * 0.5,
        outMid,
        sideThick, h - topThick, overhang,
        frameMat,
        { castShadow: true, receiveShadow: true }
      );
    }
    if (bottomThick > 0.05) {
      _wallBox(
        originAlong, originNormal, axis, facing,
        0, y0 + bottomThick * 0.5, outMid,
        span - sideThick * 2, bottomThick, overhang,
        frameMat,
        { castShadow: true, receiveShadow: true }
      );
    }
  }

  // ==================================================
  // 原语 E：真 3D 底层退进柱廊与玻璃门厅（首层立体感关键！）
  // ==================================================
  function addColonnadeLoggia({
    x, z,
    length,
    y0 = 0.0,
    h = 4.0,
    depth = 2.6,
    axis = 'x',
    facing = 1,
    colCount = 8,
    colW = 0.62,
    roundCols = false,
    colMat = P.stoneAshlar,
    glassMat = P.glassDark,
    mullionMat = P.mullionDark,
    soffitMat = P.concreteSoffit,
    doorBays = [], // 哪些跨下标放双开玻璃门框
    noBuildingFade = false,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;

    // 1. 逐跨独立 UV 退进深蓝灰幕墙玻璃（杜绝 100m 长盒拉丝拉伸，每跨严守 1:1 真实窗格比例！）
    const spans = Math.max(1, colCount - 1);
    const step = (length - colW) / spans;
    for (let i = 0; i < spans; i++) {
      const mid = -(length - colW) * 0.5 + (i + 0.5) * step;
      _wallBox(
        originAlong, originNormal, axis, facing,
        mid, y0 + h * 0.5, -(depth + 0.16),
        step + 0.04, h - 0.06, 0.28,
        glassMat,
        { castShadow: false, receiveShadow: true, noBuildingFade }
      );
    }
    // 2. 廊道深灰平顶天花（实投阴影防止柱廊顶缝漏光！）
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h - 0.10, -(depth * 0.5),
      length, 0.22, depth + 0.20,
      soffitMat,
      { castShadow: true, receiveShadow: true, noBuildingFade }
    );
    // 3. 柱廊立柱阵列 + 柱墩底脚
    for (let i = 0; i < colCount; i++) {
      const a = -(length - colW) * 0.5 + i * step;
      if (roundCols) {
        const lx = axis === 'x' ? originAlong + a : originNormal - facing * (colW * 0.55);
        const lz = axis === 'x' ? originNormal - facing * (colW * 0.55) : originAlong + a;
        addCyl(lx, y0 + h * 0.5, lz, colW * 0.5, h, colMat, { castShadow: true, receiveShadow: true, noBuildingFade });
      } else {
        _wallBox(
          originAlong, originNormal, axis, facing,
          a, y0 + h * 0.5, -(colW * 0.52),
          colW, h, colW,
          colMat,
          { castShadow: true, receiveShadow: true, noBuildingFade }
        );
      }
      // 柱间玻璃竖梃（投于背墙前 0.08m）
      if (i < spans) {
        const mid = a + step * 0.5;
        const isDoor = doorBays.includes(i);
        if (isDoor) {
          // 醒目双开玻璃门框 + 门眉横梁 + 亮银拉手
          const dw = Math.min(step * 0.65, 3.2);
          const dh = Math.min(h * 0.72, 2.75);
          for (const ds of [-1, 1]) {
            _wallBox(originAlong, originNormal, axis, facing, mid + ds * dw * 0.5, y0 + dh * 0.5, -(depth - 0.04), 0.14, dh, 0.18, mullionMat, { castShadow: false, receiveShadow: true, noBuildingFade });
            _wallBox(originAlong, originNormal, axis, facing, mid + ds * 0.18, y0 + 1.15, -(depth - 0.10), 0.06, 0.58, 0.08, P.metalSteel, { castShadow: false, receiveShadow: false, noBuildingFade });
          }
          _wallBox(originAlong, originNormal, axis, facing, mid, y0 + dh, -(depth - 0.04), dw + 0.14, 0.16, 0.20, mullionMat, { castShadow: false, receiveShadow: true, noBuildingFade });
        } else {
          _wallBox(originAlong, originNormal, axis, facing, mid, y0 + h * 0.5, -(depth - 0.04), 0.10, h - 0.12, 0.14, mullionMat, { castShadow: false, receiveShadow: true, noBuildingFade });
        }
      }
    }
  }

  // ==================================================
  // 原语 F：复古/民国/苏式高校拱形柱廊与拱窗墙（老主楼 / 传统名校立面！）
  //   - 实凸拱券脚柱 + 分段石砌拱眉 + 深凹哑光细格窗 + 水平腰线
  // ==================================================
  function addArchedBayWall({
    x, z,
    length,
    y0 = 0.0,
    h = 4.6,
    axis = 'x',
    facing = 1,
    bays = 6,
    pierW = 0.85,
    recess = 0.46,
    wallMat = P.stoneWarm,
    trimMat = P.stoneWhite,
    glassMat = P.glassDark,
    mullionMat = P.mullionDark,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    const baySpan = length / Math.max(1, bays);
    const openW = Math.max(0.8, baySpan - pierW);
    const archR = Math.min(openW * 0.5, h * 0.32);
    const springY = y0 + h - archR - 0.55;

    // 深凹哑光窗底
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h * 0.5, -(recess + 0.14),
      length - 0.1, h - 0.1, 0.24,
      glassMat,
      { castShadow: false, receiveShadow: true }
    );
    // 顶部檐口压梁
    _wallBox(
      originAlong, originNormal, axis, facing,
      0, y0 + h - 0.26, 0.06 - (recess + 0.24) * 0.5,
      length + 0.12, 0.52, recess + 0.24,
      trimMat,
      { castShadow: true, receiveShadow: true }
    );
    for (let i = 0; i <= bays; i++) {
      const a = -length * 0.5 + i * baySpan;
      const pw = (i === 0 || i === bays) ? pierW * 0.7 : pierW;
      _wallBox(
        originAlong, originNormal, axis, facing,
        a, y0 + h * 0.5, -(recess * 0.5),
        pw, h, recess + 0.12,
        wallMat,
        { castShadow: true, receiveShadow: true }
      );
      if (i < bays) {
        const mid = a + baySpan * 0.5;
        // 阶梯状像素化优雅拱肩填充（3 级对称挑石，极具复古手绘像素质感且纯合批！）
        for (let step = 0; step < 3; step++) {
          const frac = (step + 1) / 3;
          const cutW = openW * Math.sqrt(Math.max(0.05, 1 - frac * frac * 0.88));
          const cheekW = Math.max(0.14, (openW - cutW) * 0.5);
          const sy = springY + (step + 0.5) * (archR / 3);
          for (const s of [-1, 1]) {
            _wallBox(
              originAlong, originNormal, axis, facing,
              mid + s * (openW * 0.5 - cheekW * 0.5), sy, -(recess * 0.45),
              cheekW, archR / 3 + 0.04, recess + 0.06,
              wallMat,
              { castShadow: true, receiveShadow: true }
            );
          }
        }
        // 拱顶拱心石（Keystone）
        _wallBox(
          originAlong, originNormal, axis, facing,
          mid, springY + archR + 0.08, 0.05 - recess * 0.4,
          0.36, 0.44, recess + 0.14,
          trimMat,
          { castShadow: false, receiveShadow: true }
        );
        // 窗格十字细梃
        _wallBox(originAlong, originNormal, axis, facing, mid, y0 + (springY - y0) * 0.55, -(recess - 0.08), 0.10, springY - y0 + archR * 0.6, 0.12, mullionMat, { castShadow: false, receiveShadow: true });
        _wallBox(originAlong, originNormal, axis, facing, mid, springY, -(recess - 0.08), openW, 0.11, 0.12, mullionMat, { castShadow: false, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 G：清爽中空女儿墙平屋顶（绝不堆砌杂乱空调方块与太阳能板）
  // ==================================================
  function addHollowParapetRoof({
    cx, cz, w, d,
    y = 20.0,
    parapetH = 0.95,
    parapetT = 0.72,
    wallMat = P.stoneWhite,
    roofMat = P.roofSlate,
    capMat = P.stoneMidGray,
    slabThick = 0.28,
  }) {
    const hw = w * 0.5;
    const hd = d * 0.5;
    // 内凹干净防水平屋面（实投阴影、顶面严齐 y、底面向下加厚咬入内暗核 0.46m，且外缘内收避开外立面零共面，彻底根治屋顶细缝漏光！）
    const slabH = slabThick + 0.22;
    addBox(cx, y - slabH * 0.5, cz, w - parapetT * 0.8, slabH, d - parapetT * 0.8, roofMat, { castShadow: true, receiveShadow: true });
    // 四边中空女儿墙（高出屋面 parapetH）
    const py = y + parapetH * 0.5;
    addBox(cx, py, cz - hd + parapetT * 0.5, w, parapetH, parapetT, wallMat, { castShadow: true, receiveShadow: true });
    addBox(cx, py, cz + hd - parapetT * 0.5, w, parapetH, parapetT, wallMat, { castShadow: true, receiveShadow: true });
    addBox(cx - hw + parapetT * 0.5, py, cz, parapetT, parapetH, d - parapetT * 2, wallMat, { castShadow: true, receiveShadow: true });
    addBox(cx + hw - parapetT * 0.5, py, cz, parapetT, parapetH, d - parapetT * 2, wallMat, { castShadow: true, receiveShadow: true });
    // 顶部极细压顶石（四边严格互不重叠，防屋顶边缘发单薄且零角部共面！）
    if (capMat) {
      const cy = y + parapetH + 0.05;
      const capT = parapetT + 0.12;
      const nsSpan = w + 0.12;
      const ewSpan = Math.max(0.2, d - parapetT * 2 - 0.12);
      addBox(cx, cy, cz - hd + parapetT * 0.5, nsSpan, 0.10, capT, capMat, { castShadow: false, receiveShadow: true });
      addBox(cx, cy, cz + hd - parapetT * 0.5, nsSpan, 0.10, capT, capMat, { castShadow: false, receiveShadow: true });
      addBox(cx - hw + parapetT * 0.5, cy, cz, capT, 0.10, ewSpan, capMat, { castShadow: false, receiveShadow: true });
      addBox(cx + hw - parapetT * 0.5, cy, cz, capT, 0.10, ewSpan, capMat, { castShadow: false, receiveShadow: true });
    }
  }

  // ==================================================
  // 原语 H：立体屋顶通长采光天窗脊（HENN / 现代教学科研楼标志性屋面元素）
  // ==================================================
  function addSkylightRidge({
    cx, cz,
    length, width,
    y = 20.0,
    h = 1.05,
    axis = 'x',
    frameMat = P.stoneWhite,
    glassMat = P.skylightGlass,
    mullionMat = P.mullionDark,
    barSpacing = 4.2,
  }) {
    const w = axis === 'x' ? length : width;
    const d = axis === 'x' ? width : length;
    const curbH = h * 0.52;
    const curbT = 0.55;
    // 外框石材井台底座
    addBox(cx, y + curbH * 0.5, cz, w, curbH, d, frameMat, { castShadow: true, receiveShadow: true });
    // 微抬玻璃天窗顶盖（略窄于井台，彻底杜绝顶面共面闪烁）
    addBox(cx, y + curbH + (h - curbH) * 0.45, cz, w - curbT * 1.4, (h - curbH) * 0.9, d - curbT * 1.4, glassMat, { castShadow: false, receiveShadow: true });
    // 屋脊中轴压梁 + 横向采光肋条
    const ridgeY = y + h + 0.06;
    if (axis === 'x') {
      addBox(cx, ridgeY, cz, w - curbT, 0.14, 0.24, frameMat, { castShadow: false, receiveShadow: true });
      const n = Math.max(2, Math.round((length - 2.0) / barSpacing));
      for (let i = 0; i <= n; i++) {
        const bx = cx - (length - curbT * 1.6) * 0.5 + ((length - curbT * 1.6) * i) / n;
        addBox(bx, ridgeY - 0.02, cz, 0.16, 0.12, width - curbT * 1.2, mullionMat, { castShadow: false, receiveShadow: true });
      }
    } else {
      addBox(cx, ridgeY, cz, 0.24, 0.14, d - curbT, frameMat, { castShadow: false, receiveShadow: true });
      const n = Math.max(2, Math.round((length - 2.0) / barSpacing));
      for (let i = 0; i <= n; i++) {
        const bz = cz - (length - curbT * 1.6) * 0.5 + ((length - curbT * 1.6) * i) / n;
        addBox(cx, ridgeY - 0.02, bz, width - curbT * 1.2, 0.12, 0.16, mullionMat, { castShadow: false, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 I：屋顶开放建筑花架格栅（干净几何光影，零设备杂物）
  // ==================================================
  function addRoofPergola({
    cx, cz, w, d,
    y = 20.6,
    beamCount = 8,
    axis = 'x', // 主梁平行于 X 还是 Z
    beamW = 0.42,
    beamH = 0.58,
    mat = P.stoneWhite,
    castShadow = true,
  }) {
    // 两侧纵梁框
    if (axis === 'x') {
      addBox(cx, y, cz - d * 0.5 + beamW * 0.5, w, beamH + 0.06, beamW * 1.2, mat, { castShadow, receiveShadow: true });
      addBox(cx, y, cz + d * 0.5 - beamW * 0.5, w, beamH + 0.06, beamW * 1.2, mat, { castShadow, receiveShadow: true });
      for (let i = 0; i < beamCount; i++) {
        const f = beamCount === 1 ? 0 : -0.46 + (0.92 * i) / (beamCount - 1);
        addBox(cx + f * w, y, cz, beamW, beamH, d - beamW * 1.4, mat, { castShadow: i % 2 === 0 && castShadow, receiveShadow: true });
      }
    } else {
      addBox(cx - w * 0.5 + beamW * 0.5, y, cz, beamW * 1.2, beamH + 0.06, d, mat, { castShadow, receiveShadow: true });
      addBox(cx + w * 0.5 - beamW * 0.5, y, cz, beamW * 1.2, beamH + 0.06, d, mat, { castShadow, receiveShadow: true });
      for (let i = 0; i < beamCount; i++) {
        const f = beamCount === 1 ? 0 : -0.46 + (0.92 * i) / (beamCount - 1);
        addBox(cx, y, cz + f * d, w - beamW * 1.4, beamH, beamW, mat, { castShadow: i % 2 === 0 && castShadow, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 I2：现代建筑悬挑钢框玻璃入口雨棚 + 双开玻璃大门组（终结每栋楼手写 30 行 addBox！）
  //   - 自动沿 wall axis ('x' | 'z') 与 facing (+1 | -1) 外挑悬吊，含深钢外框、内嵌采光顶、
  //     双斜拉钢索（或支承柱）、可选深退玻璃大门与门槛踏步，零共面错层！
  // ==================================================
  function addEntranceCanopy({
    x, z,
    span = 7.4,
    y0 = 0.06,
    canopyY = 3.85,
    overhang = 2.6,
    axis = 'x',
    facing = 1,
    frameMat = P.stoneDarkTrim,
    glassMat = P.skylightGlass,
    steelMat = P.metalSteel,
    doorGlassMat = P.glassDark,
    stepMat = P.plazaLight,
    withDoors = true,
    withSteps = true,
    withColumns = false,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    const outMid = overhang * 0.5;
    const thick = 0.24;

    // 悬挑深炭灰外框钢梁（四边空框合围，内嵌略抬采光玻璃防共面闪烁）
    _wallBox(originAlong, originNormal, axis, facing, 0, canopyY, outMid, span, thick, overhang, frameMat, { castShadow: true, receiveShadow: true });
    _wallBox(originAlong, originNormal, axis, facing, 0, canopyY + thick * 0.5 + 0.03, outMid, span - 0.36, 0.06, overhang - 0.36, glassMat, { castShadow: false, receiveShadow: true });
    // 内肋金属细梁（强化精致构筑细节）
    const ribN = Math.max(2, Math.round(span / 2.2));
    for (let i = 1; i < ribN; i++) {
      const a = -span * 0.5 + (span * i) / ribN;
      _wallBox(originAlong, originNormal, axis, facing, a, canopyY - 0.02, outMid, 0.08, 0.16, overhang - 0.22, steelMat, { castShadow: false, receiveShadow: true });
    }

    if (withColumns) {
      // 落地双圆柱支承（适合大悬挑门厅）
      const colH = Math.max(0.5, canopyY - thick * 0.5 - y0);
      for (const s of [-1, 1]) {
        const a = s * (span * 0.5 - 0.38);
        const lx = axis === 'x' ? originAlong + a : originNormal + facing * (overhang - 0.32);
        const lz = axis === 'x' ? originNormal + facing * (overhang - 0.32) : originAlong + a;
        addCyl(lx, y0 + colH * 0.5, lz, 0.13, colH, steelMat, { castShadow: true, receiveShadow: true });
        addBox(lx, y0 + 0.14, lz, 0.38, 0.28, 0.38, frameMat, { castShadow: false, receiveShadow: true });
      }
    } else {
      // 建筑斜拉拉杆（精准自墙面锚点斜拉至雨棚前檐）
      const rodH = Math.min(1.65, overhang * 0.62);
      const rodLen = Math.hypot(overhang * 0.82, rodH);
      for (const s of [-1, 1]) {
        const a = s * (span * 0.36);
        // 简化斜拉结构：墙面钢牛腿耳板 + 顶檐压条（100% 纯合批零旋转偏移误差）
        _wallBox(originAlong, originNormal, axis, facing, a, canopyY + 0.28, 0.18, 0.14, 0.42, 0.36, frameMat, { castShadow: false, receiveShadow: true });
        _wallBox(originAlong, originNormal, axis, facing, a, canopyY + 0.18, overhang * 0.42, 0.07, 0.09, overhang * 0.78, steelMat, { castShadow: false, receiveShadow: true });
      }
      void rodLen;
    }

    if (withDoors) {
      const doorW = Math.min(span - 1.2, 5.2);
      const doorH = Math.min(canopyY - y0 - 0.42, 3.05);
      // 玻璃门厅背幕 + 不锈钢双开门框与竖向拉手
      _wallBox(originAlong, originNormal, axis, facing, 0, y0 + doorH * 0.5, 0.06, doorW, doorH, 0.16, doorGlassMat, { castShadow: false, receiveShadow: true });
      _wallBox(originAlong, originNormal, axis, facing, 0, y0 + doorH + 0.08, 0.14, doorW + 0.18, 0.14, 0.18, frameMat, { castShadow: false, receiveShadow: true });
      for (const s of [-1, 1]) {
        _wallBox(originAlong, originNormal, axis, facing, s * (doorW * 0.5), y0 + doorH * 0.5, 0.14, 0.14, doorH, 0.18, frameMat, { castShadow: false, receiveShadow: true });
        _wallBox(originAlong, originNormal, axis, facing, s * 0.12, y0 + doorH * 0.46, 0.18, 0.06, 0.68, 0.08, steelMat, { castShadow: false, receiveShadow: false });
      }
      _wallBox(originAlong, originNormal, axis, facing, 0, y0 + doorH * 0.5, 0.16, 0.08, doorH, 0.10, steelMat, { castShadow: false, receiveShadow: false });
    }

    if (withSteps) {
      // 两级贴地花岗岩防滑入口踏步（高差 0.18m 无障碍友好，底深插地面零悬空）
      const stW = Math.min(span + 0.4, span);
      _wallBox(originAlong, originNormal, axis, facing, 0, y0 + 0.09, 0.72, stW, 0.22, 1.44, stepMat, { castShadow: false, receiveShadow: true });
      _wallBox(originAlong, originNormal, axis, facing, 0, y0 + 0.04, 1.66, stW, 0.12, 0.52, P.stoneMidGray, { castShadow: false, receiveShadow: true });
    }
  }

  // ==================================================
  // 原语 I3：屋顶整洁机电设备核 / 电梯机房 + 百叶遮蔽围屏（拒绝杂乱无序空调块！）
  //   - 实心主核 + 顶沿暗缝压顶 + 一侧百叶排风遮蔽栅 + 可选对称金属排风帽
  // ==================================================
  function addRooftopServiceCore({
    cx, cz,
    w = 5.4,
    d = 7.2,
    y = 9.0,
    h = 2.2,
    wallMat = P.stoneLightGray,
    capMat = P.stoneDarkTrim,
    louverMat = P.mullionDark,
    withVents = true,
  }) {
    // 实心电梯/空调机房主体（底向下咬入屋面板 0.12m 零缝隙）
    addBox(cx, y + h * 0.5 - 0.06, cz, w, h + 0.12, d, wallMat, { castShadow: true, receiveShadow: true });
    // 屋顶檐口收边压顶
    addBox(cx, y + h + 0.07, cz, w + 0.22, 0.14, d + 0.22, capMat, { castShadow: true, receiveShadow: true });
    // 东西双侧建筑感百叶散热窗栅（清晰建筑肌理，拒绝纯白空盒子！）
    const slatN = Math.max(3, Math.round((h - 0.65) / 0.28));
    for (const sx of [-1, 1]) {
      addBox(cx + sx * (w * 0.5 + 0.03), y + h * 0.52, cz, 0.06, h * 0.62, d * 0.66, P.coreDark, { castShadow: false, receiveShadow: true });
      for (let i = 0; i < slatN; i++) {
        const sy = y + 0.42 + ((h - 0.74) * i) / Math.max(1, slatN - 1);
        addBox(cx + sx * (w * 0.5 + 0.07), sy, cz, 0.08, 0.07, d * 0.62, louverMat, { castShadow: false, receiveShadow: true });
      }
    }
    // 可选 2 枚低矮规整金属静音排风帽
    if (withVents) {
      for (const sz of [-1, 1]) {
        const vz = cz + sz * Math.min(d * 0.24, 1.8);
        addCyl(cx, y + h + 0.34, vz, 0.42, 0.40, P.metalSteel, { castShadow: true, receiveShadow: true });
        addCyl(cx, y + h + 0.58, vz, 0.56, 0.10, capMat, { castShadow: true, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 J：外挑/退进通长阳台与护栏（学生公寓/办公楼立体化神器）
  // ==================================================
  function addBalconyStrip({
    x, z, length, y,
    depth = 1.45,
    axis = 'x',
    facing = 1,
    slabH = 0.28,
    railH = 1.05,
    slabMat = P.stoneWhite,
    railMat = P.metalSteel,
    dividerEvery = 0, // 间隔多少米加分户挡墙
    dividerH = 2.8,
    dividerMat = P.stoneWhite,
  }) {
    const originAlong = axis === 'x' ? x : z;
    const originNormal = axis === 'x' ? z : x;
    // 挑板
    _wallBox(originAlong, originNormal, axis, facing, 0, y - slabH * 0.5, depth * 0.5, length, slabH, depth, slabMat, { castShadow: true, receiveShadow: true });
    // 顶栏杆扶手 + 中横栏（关阴影防杂乱细影）
    _wallBox(originAlong, originNormal, axis, facing, 0, y + railH, depth - 0.08, length, 0.07, 0.07, railMat, { castShadow: false, receiveShadow: false });
    _wallBox(originAlong, originNormal, axis, facing, 0, y + railH * 0.52, depth - 0.08, length, 0.05, 0.05, railMat, { castShadow: false, receiveShadow: false });
    const postCount = Math.max(2, Math.round(length / 3.0));
    for (let i = 0; i <= postCount; i++) {
      const a = -length * 0.5 + 0.1 + ((length - 0.2) * i) / postCount;
      _wallBox(originAlong, originNormal, axis, facing, a, y + railH * 0.5, depth - 0.08, 0.06, railH, 0.06, railMat, { castShadow: false, receiveShadow: false });
    }
    if (dividerEvery > 0.5) {
      const n = Math.floor(length / dividerEvery);
      for (let i = 1; i < n; i++) {
        const a = -length * 0.5 + i * dividerEvery;
        _wallBox(originAlong, originNormal, axis, facing, a, y + dividerH * 0.5, depth * 0.5, 0.22, dividerH, depth - 0.08, dividerMat, { castShadow: true, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 K：经典对称双坡/四坡屋顶（全国老校区复古教学楼/礼堂通用！）
  // ==================================================
  function addPitchedRoof({
    cx, cz, w, d,
    y = 16.0,
    ridgeH = 3.2,
    overhang = 0.85,
    axis = 'x', // 屋脊沿 X 或 Z
    roofMat = P.roofTileGray,
    gableMat = P.stoneWarm,
    ridgeMat = P.stoneWhite,
  }) {
    const rw = w + overhang * 2;
    const rd = d + overhang * 2;
    const span = axis === 'x' ? rd : rw;
    const len = axis === 'x' ? rw : rd;
    const halfSpan = span * 0.5;
    const slopeLen = Math.hypot(halfSpan, ridgeH);
    const angle = Math.atan2(ridgeH, halfSpan);
    const slabT = 0.28;

    for (const s of [-1, 1]) {
      if (axis === 'x') {
        addBox(cx, y + ridgeH * 0.5, cz + s * halfSpan * 0.5, len, slabT, slopeLen, roofMat, {
          castShadow: true, receiveShadow: true, rx: s * angle,
        });
      } else {
        addBox(cx + s * halfSpan * 0.5, y + ridgeH * 0.5, cz, slopeLen, slabT, len, roofMat, {
          castShadow: true, receiveShadow: true, rz: -s * angle,
        });
      }
    }
    // 屋脊收边梁
    if (axis === 'x') {
      addBox(cx, y + ridgeH + 0.12, cz, len + 0.1, 0.28, 0.36, ridgeMat, { castShadow: false, receiveShadow: true });
    } else {
      addBox(cx, y + ridgeH + 0.12, cz, 0.36, 0.28, len + 0.1, ridgeMat, { castShadow: false, receiveShadow: true });
    }
    // 山墙阶梯填充（3 层干净低模三角山花，免 ExtrudeGeometry，零抽卡合批！）
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const f0 = t / tiers;
      const f1 = (t + 1) / tiers;
      const th = (ridgeH / tiers) + 0.04;
      const ty = y + (f0 + f1) * 0.5 * ridgeH;
      const tw = (axis === 'x' ? d : w) * Math.max(0.08, 1 - (f0 + f1) * 0.5);
      if (axis === 'x') {
        addBox(cx, ty, cz, w - 0.16, th, tw, gableMat, { castShadow: false, receiveShadow: true });
      } else {
        addBox(cx, ty, cz, tw, th, d - 0.16, gableMat, { castShadow: false, receiveShadow: true });
      }
    }
  }

  // ==================================================
  // 原语 L：山地/丘陵校园通用「一级一级平面台地」（Terrace Plateau v2：自动贴墙防死缝 + 精工玻璃不锈钢护栏！）
  //   - 自动检测 1.25m 内的登记翼楼外墙：自动延展贴紧嵌入墙体（0cm 死角缝），且贴墙侧免护栏；
  //   - 任何落差 >= 0.75m 的非贴墙/非台阶临空边自动补齐精工护栏（底鞋 + 拉丝不锈钢顶扶手 + 淡青夹胶玻璃板 + 端头重柱）！
  // ==================================================
  function addTerracePlateau({
    id = '',
    cx, cz, w, d,
    y0 = 0.0,
    y1 = 2.0,
    wallMat = P.stoneAshlar,
    topMat = P.plazaLight,
    copingMat = P.stoneMidGray,
    railSides = null,     // 传 null 时自动保护所有非贴墙、非开口的临空边！
    openEdges = [],       // 如 [{ side: 'e', min: -6, max: 6 }]（相对原始 cx/cz 偏移）
    railMat = P.metalSteel,
    railCapMat = P.mullionSilver,
    railGlassMat = P.railGlass,
    railH = 1.04,
    snapToWings = true,
    walkable = true,
    blockSides = true,
    intentionalVariant = false,
  }) {
    let x0 = cx - w * 0.5;
    let x1 = cx + w * 0.5;
    let z0 = cz - d * 0.5;
    let z1 = cz + d * 0.5;
    const sealedSides = new Set();

    // 1. 现实建筑逻辑：台地边缘若距相邻楼体墙面 < 1.25m，严禁留「跌落垃圾死缝」，自动延展深咬合进首层条石基座（0.42m 越过 25cm 基座退界，真正 0.000m 严密接触！）
    if (snapToWings && topo.wings.length > 0) {
      const snapTol = 1.25;
      const embed = 0.42;
      for (const wg of topo.wings) {
        const overlapX = Math.min(x1, wg.x1) - Math.max(x0, wg.x0);
        const overlapZ = Math.min(z1, wg.z1) - Math.max(z0, wg.z0);
        if (overlapX > 1.2) {
          // 台地北边靠近翼楼南墙
          if (z0 >= wg.z1 - 0.30 && z0 - wg.z1 <= snapTol) {
            z0 = wg.z1 - embed;
            sealedSides.add('n');
          }
          // 台地南边靠近翼楼北墙
          if (z1 <= wg.z0 + 0.30 && wg.z0 - z1 <= snapTol) {
            z1 = wg.z0 + embed;
            sealedSides.add('s');
          }
        }
        if (overlapZ > 1.2) {
          // 台地西边靠近翼楼东墙
          if (x0 >= wg.x1 - 0.30 && x0 - wg.x1 <= snapTol) {
            x0 = wg.x1 - embed;
            sealedSides.add('w');
          }
          // 台地东边靠近翼楼西墙
          if (x1 <= wg.x0 + 0.30 && wg.x0 - x1 <= snapTol) {
            x1 = wg.x0 + embed;
            sealedSides.add('e');
          }
        }
      }
    }

    const rcx = (x0 + x1) * 0.5;
    const rcz = (z0 + z1) * 0.5;
    const rw = x1 - x0;
    const rd = z1 - z0;
    const hw = rw * 0.5;
    const hd = rd * 0.5;
    const shiftX = cx - rcx; // 将基于原始 cx/cz 传入的 openEdges 精准平移到吸附后中心
    const shiftZ = cz - rcz;
    const adjOpenEdges = openEdges.map((e) => {
      const sh = (e.side === 'n' || e.side === 's') ? shiftX : shiftZ;
      return { side: e.side, min: e.min + sh, max: e.max + sh };
    });

    const h = Math.max(0.12, y1 - y0);
    const topThick = Math.min(0.22, h * 0.45);
    const opts = { castShadow: true, receiveShadow: true, noBuildingFade: true };

    // 2. 实心粗面条石挡土台体 + 顶面铺装板（非贴墙临空边外挑 8cm 形成压顶阴影，贴墙边严密咬合零穿模）
    addBox(rcx, y0 + (h - topThick) * 0.5, rcz, rw, h - topThick, rd, wallMat, opts);
    const topX0 = x0 - (sealedSides.has('w') ? 0.0 : 0.08);
    const topX1 = x1 + (sealedSides.has('e') ? 0.0 : 0.08);
    const topZ0 = z0 - (sealedSides.has('n') ? 0.0 : 0.08);
    const topZ1 = z1 + (sealedSides.has('s') ? 0.0 : 0.08);
    addBox((topX0 + topX1) * 0.5, y1 - topThick * 0.5, (topZ0 + topZ1) * 0.5, topX1 - topX0, topThick, topZ1 - topZ0, topMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
    if (copingMat) {
      addBox((topX0 + topX1) * 0.5, y1 - topThick - 0.045, (topZ0 + topZ1) * 0.5, (topX1 - topX0) + 0.04, 0.09, (topZ1 - topZ0) + 0.04, copingMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
    }

    // 辅助：将某边 [-halfSpan, +halfSpan] 减去开口区，得到需要做护栏/防落墙的实段列表
    const getSegments = (side, halfSpan) => {
      const cuts = adjOpenEdges
        .filter((e) => e.side === side)
        .map((e) => [Math.max(-halfSpan, e.min), Math.min(halfSpan, e.max)])
        .filter(([a, b]) => b > a + 0.05)
        .sort((a, b) => a[0] - b[0]);
      const segs = [];
      let cur = -halfSpan;
      for (const [a, b] of cuts) {
        if (a > cur + 0.14) segs.push([cur, a]);
        cur = Math.max(cur, b);
      }
      if (halfSpan > cur + 0.14) segs.push([cur, halfSpan]);
      return segs;
    };

    // 决定最终护栏边（未指定或开启自动安全防护时，凡高差 >= 0.75m 且未贴墙的临空边一律自动配护栏！）
    let finalRailSides;
    if (Array.isArray(railSides)) {
      finalRailSides = railSides.filter((s) => !sealedSides.has(s));
    } else if (h >= 0.75) {
      finalRailSides = ['n', 's', 'w', 'e'].filter((s) => !sealedSides.has(s));
    } else {
      finalRailSides = [];
    }

    // 3. 精工建筑护栏（底金属基座靴 + 拉丝银顶扶手 + 粗端头立柱 + 1.8m 加密中立柱 + 淡青夹胶安全玻璃栏板！）
    for (const side of finalRailSides) {
      const isNS = side === 'n' || side === 's';
      const halfSpan = isNS ? hw - 0.14 : hd - 0.14;
      const segs = getSegments(side, halfSpan);
      for (const [a, b] of segs) {
        const segLen = b - a;
        if (segLen < 0.25) continue;
        const mid = (a + b) * 0.5;
        const nPosts = Math.max(2, Math.round(segLen / 1.85));
        const glassH = Math.max(0.2, railH - 0.24);
        const glassY = y1 + 0.14 + glassH * 0.5;
        if (isNS) {
          const rz = rcz + (side === 'n' ? -hd + 0.14 : hd - 0.14);
          // 底部金属压条基座（与台面严缝落脚，严齐端柱中心零探出穿模）
          addBox(rcx + mid, y1 + 0.045, rz, segLen + 0.08, 0.09, 0.085, railMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
          // 顶部宽厚拉丝银扶手盖板（齐平 90° 转角端柱外沿，零十字越界！）+ 下承托龙骨
          addBox(rcx + mid, y1 + railH, rz, segLen + 0.09, 0.055, 0.095, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          addBox(rcx + mid, y1 + railH - 0.055, rz, segLen, 0.045, 0.055, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          // 淡青夹胶玻璃护栏板
          if (railGlassMat) {
            addBox(rcx + mid, glassY, rz, Math.max(0.08, segLen - 0.08), glassH, 0.025, railGlassMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          for (let i = 0; i <= nPosts; i++) {
            const px = rcx + a + (segLen * i) / nPosts;
            const isEnd = (i === 0 || i === nPosts);
            const pw = isEnd ? 0.085 : 0.052;
            addBox(px, y1 + railH * 0.5, rz, pw, railH, pw, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          topo.railSegments.push({
            id: `${id || 'terrace'}_rail_${side}_${a.toFixed(1)}`,
            owner: id || 'terrace',
            x0: rcx + a, z0: rz, x1: rcx + b, z1: rz, y: y1 + railH,
          });
        } else {
          const rx = rcx + (side === 'w' ? -hw + 0.14 : hw - 0.14);
          addBox(rx, y1 + 0.045, rcz + mid, 0.085, 0.09, segLen + 0.08, railMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
          addBox(rx, y1 + railH, rcz + mid, 0.095, 0.055, segLen + 0.09, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          addBox(rx, y1 + railH - 0.055, rcz + mid, 0.055, 0.045, segLen, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          if (railGlassMat) {
            addBox(rx, glassY, rcz + mid, 0.025, glassH, Math.max(0.08, segLen - 0.08), railGlassMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          for (let i = 0; i <= nPosts; i++) {
            const pz = rcz + a + (segLen * i) / nPosts;
            const isEnd = (i === 0 || i === nPosts);
            const pw = isEnd ? 0.085 : 0.052;
            addBox(rx, y1 + railH * 0.5, pz, pw, railH, pw, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          topo.railSegments.push({
            id: `${id || 'terrace'}_rail_${side}_${a.toFixed(1)}`,
            owner: id || 'terrace',
            x0: rx, z0: rcz + a, x1: rx, z1: rcz + b, y: y1 + railH,
          });
        }
      }
    }

    // 4. 自动注册可步行台地顶面高度
    if (walkable) {
      const xMin = x0 - 0.12, xMax = x1 + 0.12;
      const zMin = z0 - 0.12, zMax = z1 + 0.12;
      localGroundQueries.push((lx, lz, curY) => {
        if (lx >= xMin && lx <= xMax && lz >= zMin && lz <= zMax) {
          if (curY === null || curY === undefined || curY >= y1 - 1.05) return y1;
        }
        return null;
      });
    }

    // 5. 自动注册挡土墙外缘与未开口临空护栏碰撞（确保只能沿台阶上下，绝不穿墙也不掉崖！）
    if (blockSides && h > 0.45) {
      const wallBand = 0.42;
      for (const side of ['n', 's', 'w', 'e']) {
        if (sealedSides.has(side)) continue;
        const isNS = side === 'n' || side === 's';
        const halfSpan = isNS ? hw : hd;
        const segs = getSegments(side, halfSpan);
        const hasRail = finalRailSides.includes(side);
        const blockMaxY = hasRail ? (y1 + railH + 0.5) : (y1 - 0.25);
        for (const [a, b] of segs) {
          if (isNS) {
            const zEdge = rcz + (side === 'n' ? -hd : hd);
            addLocalCollider(rcx + a, rcx + b, zEdge - wallBand * 0.5, zEdge + wallBand * 0.5, { maxY: blockMaxY });
          } else {
            const xEdge = rcx + (side === 'w' ? -hw : hw);
            addLocalCollider(xEdge - wallBand * 0.5, xEdge + wallBand * 0.5, rcz + a, rcz + b, { maxY: blockMaxY });
          }
        }
      }
    }

    const tRec = {
      id: id || `terrace_${topo.terraces.length}`,
      cx: rcx, cz: rcz, w: rw, d: rd,
      x0, x1, z0, z1, y0, y1,
      railH,
      railMatId: railMat?.uuid || 'none',
      topMatId: topMat?.uuid || 'none',
      railSides: finalRailSides,
      openEdges: adjOpenEdges,
      sealedSides: [...sealedSides],
      intentionalVariant: !!intentionalVariant,
    };
    topo.terraces.push(tRec);
    return tRec;
  }

  // ==================================================
  // 原语 M：实心可步行礼仪大台阶 v2（整体斜坡条石栏板 + 上下平折无缝衔接拉丝扶手 + 工程拓扑登记！）
  //   - `dir`: 上行方向（从低处 y0 走向高处 y1 的朝向）：'+x' | '-x' | '+z' | '-z'
  //   - 告别粗糙锯齿台阶挡墙，改用真实建筑整体斜坡石栏板 + 斜坡压顶石 + 上下平折归位扶手！
  // ==================================================
  function addSteppedStair({
    id = '',
    cx, cz,
    width = 10.0,
    run = 5.4,
    y0 = 0.08,
    y1 = 1.92,
    dir = '-x',
    steps = 8,
    stepMat = P.plazaLight,
    altStepMat = P.stoneMidGray,
    cheekMat = P.stoneAshlar,
    cheekCapMat = P.stoneMidGray,
    cheekWidth = 0.58,
    cheekExtraH = 0.36,
    handrail = false,
    railMat = P.metalSteel,
    railCapMat = P.mullionSilver,
    railH = 1.04,
    terraceId = '',
    side = '',
    offset = 0,
    intentionalVariant = false,
    intentionalOffset = false,
    walkable = true,
  }) {
    const n = Math.max(2, steps);
    const stepRun = run / n;
    const rise = y1 - y0;
    const isX = dir === '+x' || dir === '-x';
    const sign = (dir === '+x' || dir === '+z') ? 1 : -1;
    const pitch = Math.atan2(rise, run);
    const slopeLen = Math.hypot(run, rise);

    // 1. 实心逐级落地石阶（每级柱底直抵 y0，顶级延入台地 12cm 严丝合缝，零裂缝零悬空！）
    for (let i = 0; i < n; i++) {
      const topY = y0 + (rise * (i + 1)) / n;
      const sh = Math.max(0.08, topY - y0);
      const isTop = (i === n - 1);
      const extraRun = isTop ? 0.14 : 0.04;
      const offsetAlong = sign * (-run * 0.5 + (i + 0.5) * stepRun + (isTop ? 0.05 : 0));
      const sMat = (i % 2 === 0 || !altStepMat) ? stepMat : altStepMat;
      if (isX) {
        addBox(cx + offsetAlong, y0 + sh * 0.5, cz, stepRun + extraRun, sh, width, sMat, { castShadow: isTop, receiveShadow: true, noBuildingFade: true });
      } else {
        addBox(cx, y0 + sh * 0.5, cz + offsetAlong, width, sh, stepRun + extraRun, sMat, { castShadow: isTop, receiveShadow: true, noBuildingFade: true });
      }
    }

    // 2. 两侧真实建筑「整体斜坡石栏板 + 斜坡压顶石 + 起步端墩」（告别锯齿积木块！）
    if (cheekWidth > 0.05 && cheekMat) {
      const beamH = 0.44;
      const midY = y0 + rise * 0.5 + cheekExtraH - beamH * 0.38;
      const capY = y0 + rise * 0.5 + cheekExtraH + 0.06;
      const fillSlices = Math.min(n, 8);
      const sliceRun = run / fillSlices;
      for (const side of [-1, 1]) {
        const lateral = side * (width * 0.5 + cheekWidth * 0.5);
        // 2a. 隐藏于斜坡下方的实心三角填芯（确保栏板底严密落地零漏光）
        for (let c = 0; c < fillSlices; c++) {
          const frac = (c + 0.5) / fillSlices;
          const fh = Math.max(0.18, rise * frac + cheekExtraH - 0.16);
          const off = sign * (-run * 0.5 + (c + 0.5) * sliceRun);
          if (isX) {
            addBox(cx + off, y0 + fh * 0.5, cz + lateral, sliceRun + 0.06, fh, cheekWidth - 0.02, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          } else {
            addBox(cx + lateral, y0 + fh * 0.5, cz + off, cheekWidth - 0.02, fh, sliceRun + 0.06, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          }
        }
        // 2b. 连续平滑的整体斜坡条石主梁 + 精致斜坡花岗岩压顶板 + 底端起坡石墩 + 顶端归平台石墩
        const topOff = sign * (run * 0.5 + 0.10);
        const botOff = -sign * (run * 0.5 + 0.16);
        const topPierH = rise + cheekExtraH;
        const botPierH = Math.max(0.45, cheekExtraH + 0.14);
        if (isX) {
          addBox(cx, midY, cz + lateral, slopeLen + 0.18, beamH, cheekWidth, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true, rz: sign * pitch });
          if (cheekCapMat) {
            addBox(cx, capY, cz + lateral, slopeLen + 0.24, 0.10, cheekWidth + 0.10, cheekCapMat, { castShadow: false, receiveShadow: true, noBuildingFade: true, rz: sign * pitch });
          }
          addBox(cx + topOff, y0 + topPierH * 0.5, cz + lateral, 0.34, topPierH, cheekWidth + 0.02, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          addBox(cx + botOff, y0 + botPierH * 0.5, cz + lateral, 0.36, botPierH, cheekWidth + 0.02, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          if (cheekCapMat) {
            addBox(cx + botOff, y0 + botPierH + 0.05, cz + lateral, 0.44, 0.10, cheekWidth + 0.10, cheekCapMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
          }
          addLocalCollider(cx - run * 0.5 - 0.25, cx + run * 0.5 + 0.15, cz + lateral - cheekWidth * 0.5, cz + lateral + cheekWidth * 0.5);
        } else {
          addBox(cx + lateral, midY, cz, cheekWidth, beamH, slopeLen + 0.18, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true, rx: -sign * pitch });
          if (cheekCapMat) {
            addBox(cx + lateral, capY, cz, cheekWidth + 0.10, 0.10, slopeLen + 0.24, cheekCapMat, { castShadow: false, receiveShadow: true, noBuildingFade: true, rx: -sign * pitch });
          }
          addBox(cx + lateral, y0 + topPierH * 0.5, cz + topOff, cheekWidth + 0.02, topPierH, 0.34, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          addBox(cx + lateral, y0 + botPierH * 0.5, cz + botOff, cheekWidth + 0.02, botPierH, 0.36, cheekMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
          if (cheekCapMat) {
            addBox(cx + lateral, y0 + botPierH + 0.05, cz + botOff, cheekWidth + 0.10, 0.10, 0.44, cheekCapMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
          }
          addLocalCollider(cx + lateral - cheekWidth * 0.5, cx + lateral + cheekWidth * 0.5, cz - run * 0.5 - 0.25, cz + run * 0.5 + 0.15);
        }
      }
    }

    // 3. 精工连续楼梯扶手（与台地护栏在共用转角柱处 90° 连续 L 形平顺汇合，彻底根治十字穿模与重柱！）
    if (handrail && railMat) {
      const topRailY = y0 + rise * 0.5 + railH;
      const midRailY = topRailY - 0.42;
      const nPosts = Math.max(3, Math.round(run / 1.45) + 1);
      // 接驳台地时，顶水平延展段精确止于台地护栏中心线（0.14m）并与台地转角端柱共用，严禁越过护栏形成十字交叉！
      const topRetLen = terraceId ? 0.14 : 0.34;
      const botRetLen = 0.26;
      for (const sgnLat of [-1, 1]) {
        // 与 buildTerraceComplex 精确一致的扶手横向中心线，保证 90° L 转角 0.000m 对齐！
        const lat = cheekWidth > 0.05
          ? sgnLat * (width * 0.5 + cheekWidth * 0.25)
          : sgnLat * (width * 0.5 - 0.12);
        const topEnd = sign * (run * 0.5);
        const botEnd = -sign * (run * 0.5);
        if (isX) {
          // 倾斜顶拉丝扶手 + 平行下护杆
          addBox(cx, topRailY, cz + lat, slopeLen + 0.04, 0.053, 0.084, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true, rz: sign * pitch });
          addBox(cx, midRailY, cz + lat, slopeLen, 0.042, 0.045, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true, rz: sign * pitch });
          // 顶部 90° L 汇合水平段（止于台地护栏中心线，顶厚 0.053m 避开 0.055m 顶面共面，零越界零穿模！）
          addBox(cx + topEnd + sign * (topRetLen * 0.5), y1 + railH, cz + lat, topRetLen, 0.053, 0.084, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          if (!terraceId) {
            addBox(cx + topEnd + sign * topRetLen, y1 + railH * 0.5, cz + lat, 0.082, railH, 0.082, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          topo.railSegments.push({
            id: `${id || 'stair'}_topret_${sgnLat}`,
            owner: id || 'stair',
            x0: cx + topEnd, z0: cz + lat,
            x1: cx + topEnd + sign * topRetLen, z1: cz + lat,
            y: y1 + railH,
          });
          // 底部水平回折段 + 起步落地粗立柱
          addBox(cx + botEnd - sign * (botRetLen * 0.5), y0 + railH, cz + lat, botRetLen, 0.053, 0.084, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          addBox(cx + botEnd - sign * botRetLen, y0 + railH * 0.5, cz + lat, 0.082, railH, 0.082, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          const maxPostIdx = terraceId ? nPosts - 2 : nPosts - 1;
          for (let i = 0; i <= maxPostIdx; i++) {
            const frac = i / (nPosts - 1);
            const off = sign * (-run * 0.5 + frac * run);
            const baseY = y0 + rise * frac;
            addBox(cx + off, baseY + railH * 0.5, cz + lat, 0.052, railH, 0.052, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
        } else {
          addBox(cx + lat, topRailY, cz, 0.084, 0.053, slopeLen + 0.04, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true, rx: -sign * pitch });
          addBox(cx + lat, midRailY, cz, 0.045, 0.042, slopeLen, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true, rx: -sign * pitch });
          addBox(cx + lat, y1 + railH, cz + topEnd + sign * (topRetLen * 0.5), 0.084, 0.053, topRetLen, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          if (!terraceId) {
            addBox(cx + lat, y1 + railH * 0.5, cz + topEnd + sign * topRetLen, 0.082, railH, 0.082, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
          topo.railSegments.push({
            id: `${id || 'stair'}_topret_${sgnLat}`,
            owner: id || 'stair',
            x0: cx + lat, z0: cz + topEnd,
            x1: cx + lat, z1: cz + topEnd + sign * topRetLen,
            y: y1 + railH,
          });
          addBox(cx + lat, y0 + railH, cz + botEnd - sign * (botRetLen * 0.5), 0.084, 0.053, botRetLen, railCapMat || railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          addBox(cx + lat, y0 + railH * 0.5, cz + botEnd - sign * botRetLen, 0.082, railH, 0.082, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          const maxPostIdx = terraceId ? nPosts - 2 : nPosts - 1;
          for (let i = 0; i <= maxPostIdx; i++) {
            const frac = i / (nPosts - 1);
            const off = sign * (-run * 0.5 + frac * run);
            const baseY = y0 + rise * frac;
            addBox(cx + lat, baseY + railH * 0.5, cz + off, 0.052, railH, 0.052, railMat, { castShadow: false, receiveShadow: false, noBuildingFade: true });
          }
        }
      }
    }

    // 4. 自动注册连续平滑可步行台阶高度查询
    if (walkable) {
      const pad = 0.25;
      localGroundQueries.push((lx, lz) => {
        if (isX) {
          if (Math.abs(lz - cz) > width * 0.5 + 0.08) return null;
          if (lx < cx - run * 0.5 - pad || lx > cx + run * 0.5 + pad) return null;
          const t = THREE.MathUtils.clamp(((lx - cx) * sign + run * 0.5) / run, 0, 1);
          return y0 + rise * t;
        } else {
          if (Math.abs(lx - cx) > width * 0.5 + 0.08) return null;
          if (lz < cz - run * 0.5 - pad || lz > cz + run * 0.5 + pad) return null;
          const t = THREE.MathUtils.clamp(((lz - cz) * sign + run * 0.5) / run, 0, 1);
          return y0 + rise * t;
        }
      });
    }

    const sRec = {
      id: id || `stair_${topo.stairs.length}`,
      dir, side, offset, cx, cz, width, run, steps: n,
      stepRise: rise / n,
      stepTread: run / n,
      cheekWidth,
      handrail: !!handrail,
      y0, y1, terraceId,
      x0: isX ? (cx - run * 0.5) : (cx - width * 0.5),
      x1: isX ? (cx + run * 0.5) : (cx + width * 0.5),
      z0: isX ? (cz - width * 0.5) : (cz - run * 0.5),
      z1: isX ? (cz + width * 0.5) : (cz + run * 0.5),
      topEdgeCoord: isX ? (cx + sign * run * 0.5) : (cz + sign * run * 0.5),
      intentionalVariant: !!intentionalVariant,
      intentionalOffset: !!intentionalOffset,
    };
    topo.stairs.push(sRec);
    return sRec;
  }

  // ==================================================
  // 原语 M2：声明式「台地 + 咬合台阶 + 照壁」一体化建造器（从根源杜绝台阶错位/护栏挡梯/墙缝脱节！）
  // ==================================================
  function buildTerraceComplex({
    id = '',
    cx, cz, w, d,
    y0 = 0.06, y1 = 2.08,
    wallMat = P.stoneAshlar,
    topMat = P.plazaLight,
    copingMat = P.stoneMidGray,
    railMat = P.metalSteel,
    railCapMat = P.mullionSilver,
    railGlassMat = P.railGlass,
    railH = 1.04,
    stairs = [],     // [{ side: 'e'|'w'|'n'|'s', offset: 0, width: 10, run: 5.4, steps: 9, y0: 0.09, handrail: true, ... }]
    monuments = [],  // [{ side: 'e'|'w'|'n'|'s', offset: 0, span: 9.0, depth: 1.15, deckExt: 2.4, height: 4.3, sign: {...} }]
  }) {
    // 1. 先自动汇总全部楼梯与照壁在台地各边产生的精确开口（按楼梯扶手中心线精确裁口，使台地护栏端柱与楼梯扶手 90° 无缝汇合零交叉！）
    const openEdges = [];
    for (const st of stairs) {
      const cW = st.cheekWidth ?? 0.56;
      const railLat = (st.handrail !== false)
        ? (cW > 0.05 ? (st.width * 0.5 + cW * 0.25) : (st.width * 0.5 - 0.12))
        : (st.width * 0.5 + 0.05);
      openEdges.push({ side: st.side, min: (st.offset || 0) - railLat, max: (st.offset || 0) + railLat });
    }
    for (const mn of monuments) {
      openEdges.push({ side: mn.side, min: (mn.offset || 0) - mn.span * 0.5, max: (mn.offset || 0) + mn.span * 0.5 });
    }

    // 2. 构建台地（自动吸附相邻楼体墙面，零死缝，并自动在所有非贴墙非开口边配精工玻璃护栏！）
    const tRec = addTerracePlateau({
      id, cx, cz, w, d, y0, y1,
      wallMat, topMat, copingMat,
      railSides: null, // 全自动防坠护栏逻辑！
      openEdges,
      railMat, railCapMat, railGlassMat, railH,
      snapToWings: true, walkable: true, blockSides: true,
    });

    // 3. 按吸附后的精确台地边界自动严缝咬合每一座大台阶（gap === 0.000m，顶标高 === y1！）
    for (let i = 0; i < stairs.length; i++) {
      const st = stairs[i];
      const sRun = st.run ?? 5.4;
      const off = st.offset || 0;
      let scx, scz, dir;
      if (st.side === 'e') {
        scx = tRec.x1 + sRun * 0.5;
        scz = cz + off;
        dir = '-x';
      } else if (st.side === 'w') {
        scx = tRec.x0 - sRun * 0.5;
        scz = cz + off;
        dir = '+x';
      } else if (st.side === 's') {
        scx = cx + off;
        scz = tRec.z1 + sRun * 0.5;
        dir = '-z';
      } else {
        scx = cx + off;
        scz = tRec.z0 - sRun * 0.5;
        dir = '+z';
      }
      addSteppedStair({
        id: `${tRec.id}_stair_${i}`,
        cx: scx, cz: scz,
        width: st.width, run: sRun,
        y0: st.y0 ?? Math.max(0.09, y0), y1,
        dir, steps: st.steps ?? 9,
        stepMat: st.stepMat || topMat,
        altStepMat: st.altStepMat || copingMat,
        cheekMat: st.cheekMat || wallMat,
        cheekCapMat: st.cheekCapMat || copingMat,
        cheekWidth: st.cheekWidth ?? 0.56,
        cheekExtraH: st.cheekExtraH ?? 0.36,
        handrail: st.handrail !== false,
        railMat, railCapMat, railH,
        terraceId: tRec.id,
        side: st.side,
        offset: off,
        intentionalVariant: !!st.intentionalVariant,
        intentionalOffset: !!st.intentionalOffset,
        walkable: true,
      });
    }

    // 4. 按精确台地边界咬合照壁景墙与延展观景平台（无背空槽、无护栏穿插！）
    for (let i = 0; i < monuments.length; i++) {
      const mn = monuments[i];
      const off = mn.offset || 0;
      const ext = mn.deckExt ?? 2.4;
      const thick = mn.depth ?? 1.15;
      const mH = mn.height ?? 4.30;
      const span = mn.span ?? 9.0;
      if (mn.side === 'e' || mn.side === 'w') {
        const sgn = mn.side === 'e' ? 1 : -1;
        const edgeX = mn.side === 'e' ? tRec.x1 : tRec.x0;
        if (ext > 0.1) {
          addTerracePlateau({
            id: `${tRec.id}_mext_${i}`,
            cx: edgeX + sgn * (ext * 0.5), cz: cz + off, w: ext, d: span,
            y0, y1, wallMat, topMat, copingMat: null,
            railSides: [], openEdges: [{ side: 'w', min: -span, max: span }, { side: 'e', min: -span, max: span }, { side: 'n', min: -ext, max: ext }, { side: 's', min: -ext, max: ext }],
            snapToWings: false, walkable: true, blockSides: false,
          });
        }
        const wx = edgeX + sgn * (ext + thick * 0.5);
        addBox(wx, mH * 0.5 + 0.04, cz + off, thick, mH, span, wallMat, { castShadow: true, receiveShadow: true, noBuildingFade: true });
        if (copingMat) {
          addBox(wx, mH + 0.11, cz + off, thick + 0.16, 0.14, span + 0.16, copingMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
        }
        addLocalCollider(wx - thick * 0.5 - 0.06, wx + thick * 0.5 + 0.06, cz + off - span * 0.5 - 0.05, cz + off + span * 0.5 + 0.05);
        topo.monuments.push({ id: `${tRec.id}_mon_${i}`, terraceId: tRec.id, side: mn.side, x0: wx - thick * 0.5, x1: wx + thick * 0.5, z0: cz + off - span * 0.5, z1: cz + off + span * 0.5, y0: 0, y1: mH });
        if (mn.sign) {
          addNeutralSign({
            ...mn.sign,
            x: wx + sgn * (thick * 0.5 + 0.02),
            z: cz + off,
            face: mn.side === 'e' ? '+x' : '-x',
          });
        }
      }
    }
    return tRec;
  }

  // ==================================================
  // 原语 M3：标准对称明暗条纹礼仪前场铺装 + 入口跨渠平桥（自动纳入全楼一致性与居中对称体检！）
  // ==================================================
  function addStripedForecourt({
    id = '',
    cx, cz, w, d,
    baseY = 0.095,
    baseThick = 0.030,
    stripeY = 0.117,
    stripeThick = 0.014,
    stripeAxis = 'z', // 'z' = 条带沿 Z 方向等距排布（条带平行于 X）；'x' = 条带沿 X 方向等距排布
    pitch = 2.60,
    stripeW = 0.56,
    margin = 1.4,
    baseMat = P.plazaLight,
    stripeMat = P.plazaDark,
    intentionalVariant = false,
  }) {
    addBox(cx, baseY, cz, w, baseThick, d, baseMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
    const span = stripeAxis === 'z' ? d : w;
    const halfN = Math.max(0, Math.floor((span * 0.5 - margin) / Math.max(0.4, pitch)));
    for (let i = -halfN; i <= halfN; i++) {
      if (stripeAxis === 'z') {
        addBox(cx, stripeY, cz + i * pitch, Math.max(0.5, w - 0.4), stripeThick, stripeW, stripeMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
      } else {
        addBox(cx + i * pitch, stripeY, cz, stripeW, stripeThick, Math.max(0.5, d - 0.4), stripeMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
      }
    }
    const pRec = {
      id: id || `paving_${topo.pavings.length}`,
      cx, cz, w, d, stripeAxis, pitch, stripeW,
      baseMatId: baseMat?.uuid || 'none',
      stripeMatId: stripeMat?.uuid || 'none',
      intentionalVariant: !!intentionalVariant,
    };
    topo.pavings.push(pRec);
    return pRec;
  }

  function addApproachBridge({
    id = '',
    cx, cz, w, d,
    axis = 'x', // 'x' = 行人沿 X 方向过桥；'z' = 沿 Z 方向过桥
    deckY = 0.105,
    deckThick = 0.07,
    curbW = 0.36,
    deckMat = P.plazaLight,
    curbMat = P.plazaDark,
    intentionalOffset = false,
  }) {
    addBox(cx, deckY, cz, w, deckThick, d, deckMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
    if (curbMat && curbW > 0.05) {
      if (axis === 'x') {
        addBox(cx, deckY + 0.02, cz - d * 0.5 + curbW * 0.5, w, deckThick + 0.04, curbW, curbMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
        addBox(cx, deckY + 0.02, cz + d * 0.5 - curbW * 0.5, w, deckThick + 0.04, curbW, curbMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
      } else {
        addBox(cx - w * 0.5 + curbW * 0.5, deckY + 0.02, cz, curbW, deckThick + 0.04, d, curbMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
        addBox(cx + w * 0.5 - curbW * 0.5, deckY + 0.02, cz, curbW, deckThick + 0.04, d, curbMat, { castShadow: false, receiveShadow: true, noBuildingFade: true });
      }
    }
    const aRec = {
      id: id || `bridge_${topo.approaches.length}`,
      cx, cz, w, d, axis,
      intentionalOffset: !!intentionalOffset,
    };
    topo.approaches.push(aRec);
    return aRec;
  }

  // ==================================================
  // 原语 Z：自动化建筑工程逻辑 + 同楼一致性 + 居中对称 10 项体检器（auditArchitecture v2）
  //   1) 台地与楼墙间零跌落死缝；2) 楼梯顶精准咬合台地；3) 楼梯底不悬空；4) 台地临空必配护栏；
  //   5) 翼楼外转角具一体柱墩；6) 同栋楼翼楼四角首层基座满承托（防底部转角镂空缝！）；
  //   7) 同栋楼楼梯踏步规格/栏板厚/扶手一致性核查；8) 同栋楼台地标高/护栏/铺装一致性核查；
  //   9) 同栋楼窗户玻璃色相与窗框一致性核查；10) 单梯居中、前场条纹模数与入口桥-梯对中核查！
  // ==================================================
  function auditArchitecture() {
    const issues = [];
    const mainTerraces = topo.terraces.filter((t) => !t.id.includes('_mext_'));

    // 检查 1 & 4：台地贴墙无死缝 + 高差 >= 0.75m 临空跌落安全
    for (const t of mainTerraces) {
      for (const wg of topo.wings) {
        const ovX = Math.min(t.x1, wg.x1) - Math.max(t.x0, wg.x0);
        const ovZ = Math.min(t.z1, wg.z1) - Math.max(t.z0, wg.z0);
        if (ovX > 1.0) {
          const gN = t.z0 - wg.z1;
          const gS = wg.z0 - t.z1;
          if (gN > 0.05 && gN < 1.25) issues.push({ code: 'TERRACE_WALL_GAP', detail: `${t.id} north edge has ${gN.toFixed(2)}m gap to ${wg.id}` });
          if (gS > 0.05 && gS < 1.25) issues.push({ code: 'TERRACE_WALL_GAP', detail: `${t.id} south edge has ${gS.toFixed(2)}m gap to ${wg.id}` });
        }
        if (ovZ > 1.0) {
          const gW = t.x0 - wg.x1;
          const gE = wg.x0 - t.x1;
          if (gW > 0.05 && gW < 1.25) issues.push({ code: 'TERRACE_WALL_GAP', detail: `${t.id} west edge has ${gW.toFixed(2)}m gap to ${wg.id}` });
          if (gE > 0.05 && gE < 1.25) issues.push({ code: 'TERRACE_WALL_GAP', detail: `${t.id} east edge has ${gE.toFixed(2)}m gap to ${wg.id}` });
        }
      }
      if (t.y1 - t.y0 >= 0.75) {
        for (const side of ['n', 's', 'w', 'e']) {
          if (t.sealedSides.includes(side)) continue;
          if (t.railSides.includes(side)) continue;
          const fullSpan = (side === 'n' || side === 's') ? t.w : t.d;
          const covered = t.openEdges
            .filter((e) => e.side === side)
            .reduce((acc, e) => acc + Math.max(0, e.max - e.min), 0);
          if (covered < fullSpan - 0.5) {
            issues.push({ code: 'UNGUARDED_DROP', detail: `${t.id} side '${side}' (drop ${(t.y1 - t.y0).toFixed(2)}m) has no wall or guardrail` });
          }
        }
      }
    }

    // 检查 2 & 3：楼梯落地与顶端精准咬合台地
    for (const st of topo.stairs) {
      if (st.y0 > 0.20) {
        issues.push({ code: 'STAIR_FLOATING_BASE', detail: `${st.id} base y0=${st.y0.toFixed(2)}m is floating` });
      }
      if (topo.terraces.length > 0) {
        let matched = false;
        for (const t of topo.terraces) {
          if (Math.abs(st.y1 - t.y1) > 0.06) continue;
          if (st.dir === '-x' && Math.abs(st.topEdgeCoord - t.x1) <= 0.12 && st.z1 > t.z0 && st.z0 < t.z1) matched = true;
          if (st.dir === '+x' && Math.abs(st.topEdgeCoord - t.x0) <= 0.12 && st.z1 > t.z0 && st.z0 < t.z1) matched = true;
          if (st.dir === '-z' && Math.abs(st.topEdgeCoord - t.z1) <= 0.12 && st.x1 > t.x0 && st.x0 < t.x1) matched = true;
          if (st.dir === '+z' && Math.abs(st.topEdgeCoord - t.z0) <= 0.12 && st.x1 > t.x0 && st.x0 < t.x1) matched = true;
        }
        if (!matched) {
          issues.push({ code: 'STAIR_DISCONNECTED', detail: `${st.id} top edge does not flush-connect to any terrace at y=${st.y1.toFixed(2)}m` });
        }
      }
    }

    // 检查 5 & 6：登记翼楼整体包角 + 四角首层条石基座满承托（杜绝首层外角缺墩悬空缝！）
    for (const wg of topo.wings) {
      if (!wg.hasMonolithicCorners) {
        issues.push({ code: 'SPLIT_CORNERS', detail: `${wg.id} lacks monolithic L-wrapped corner piers` });
      }
      if (wg.plinthH > 0.5 && topo.plinths.length > 0) {
        const corners = [
          ['nw', wg.x0 + 0.5, wg.z0 + 0.5],
          ['ne', wg.x1 - 0.5, wg.z0 + 0.5],
          ['sw', wg.x0 + 0.5, wg.z1 - 0.5],
          ['se', wg.x1 - 0.5, wg.z1 - 0.5],
        ];
        for (const [cTag, px, pz] of corners) {
          const supported = topo.plinths.some((pl) =>
            px >= pl.x0 - 0.35 && px <= pl.x1 + 0.35 && pz >= pl.z0 - 0.35 && pz <= pl.z1 + 0.35
          );
          if (!supported) {
            issues.push({ code: 'PLINTH_CORNER_GAP', detail: `${wg.id} corner '${cTag}' lacks 1F plinth support under overhang` });
          }
        }
      }
    }

    // 检查 7：同栋楼楼梯踏步步高/踏宽/栏板厚/扶手规格一致性（发现不一致必须核实！）
    const checkStairs = topo.stairs.filter((s) => !s.intentionalVariant);
    if (checkStairs.length > 1) {
      const ref = checkStairs[0];
      for (let i = 1; i < checkStairs.length; i++) {
        const st = checkStairs[i];
        if (Math.abs(st.stepRise - ref.stepRise) > 0.025) {
          issues.push({ code: 'STAIR_SPEC_INCONSISTENT', detail: `${st.id} stepRise=${st.stepRise.toFixed(3)}m differs from ${ref.id} (${ref.stepRise.toFixed(3)}m)` });
        }
        if (Math.abs(st.stepTread - ref.stepTread) > 0.06) {
          issues.push({ code: 'STAIR_SPEC_INCONSISTENT', detail: `${st.id} stepTread=${st.stepTread.toFixed(3)}m differs from ${ref.id} (${ref.stepTread.toFixed(3)}m)` });
        }
        if (Math.abs(st.cheekWidth - ref.cheekWidth) > 0.05) {
          issues.push({ code: 'STAIR_SPEC_INCONSISTENT', detail: `${st.id} cheekWidth=${st.cheekWidth.toFixed(2)}m differs from ${ref.id} (${ref.cheekWidth.toFixed(2)}m)` });
        }
        if (st.handrail !== ref.handrail) {
          issues.push({ code: 'STAIR_SPEC_INCONSISTENT', detail: `${st.id} handrail=${st.handrail} differs from ${ref.id} (${ref.handrail})` });
        }
      }
    }

    // 检查 8：同栋楼台地标高（相近高度疑似失误差）、护栏高/材质与铺装材质一致性
    const checkTerraces = mainTerraces.filter((t) => !t.intentionalVariant);
    if (checkTerraces.length > 1) {
      const refT = checkTerraces[0];
      for (let i = 1; i < checkTerraces.length; i++) {
        const t = checkTerraces[i];
        const dy = Math.abs(t.y1 - refT.y1);
        if (dy > 0.02 && dy < 0.35) {
          issues.push({ code: 'TERRACE_HEIGHT_DRIFT', detail: `${t.id} y1=${t.y1.toFixed(2)}m slightly differs from ${refT.id} (${refT.y1.toFixed(2)}m)` });
        }
        if (Math.abs(t.railH - refT.railH) > 0.03 || t.railMatId !== refT.railMatId) {
          issues.push({ code: 'TERRACE_RAIL_INCONSISTENT', detail: `${t.id} railing spec differs from ${refT.id}` });
        }
        if (t.topMatId !== refT.topMatId) {
          issues.push({ code: 'TERRACE_PAVING_INCONSISTENT', detail: `${t.id} top paving material differs from ${refT.id}` });
        }
      }
    }

    // 检查 9：同栋楼标准窗户玻璃色相与窗框材质一致性
    const checkWins = topo.windows.filter((w) => !w.intentionalVariant);
    if (checkWins.length > 1) {
      const refW = checkWins[0];
      for (let i = 1; i < checkWins.length; i++) {
        const w = checkWins[i];
        if (w.glassFamily !== refW.glassFamily) {
          issues.push({ code: 'WINDOW_GLASS_INCONSISTENT', detail: `window group #${i} glass (${w.glassFamily}) differs from #0 (${refW.glassFamily})` });
        }
        if (w.mullionId !== refW.mullionId) {
          issues.push({ code: 'WINDOW_MULLION_INCONSISTENT', detail: `window group #${i} mullion material differs from #0` });
        }
      }
    }

    // 检查 10：居中对称与轴线对中核查（单梯居中、前场条纹铺装模数一致与居中、跨渠入口桥对准主梯！）
    for (const t of mainTerraces) {
      for (const side of ['n', 's', 'w', 'e']) {
        const sideStairs = topo.stairs.filter((s) => s.terraceId === t.id && s.side === side);
        const sideMons = topo.monuments.filter((m) => m.terraceId === t.id && m.side === side);
        if (sideStairs.length === 1 && sideMons.length === 0 && !sideStairs[0].intentionalOffset) {
          if (Math.abs(sideStairs[0].offset || 0) > 0.35) {
            issues.push({ code: 'STAIR_OFF_CENTER', detail: `${sideStairs[0].id} on ${t.id} side '${side}' has unverified offset=${sideStairs[0].offset.toFixed(2)}m` });
          }
        }
      }
    }
    const checkPavings = topo.pavings.filter((p) => !p.intentionalVariant);
    if (checkPavings.length > 1) {
      const refP = checkPavings[0];
      for (let i = 1; i < checkPavings.length; i++) {
        const p = checkPavings[i];
        if (Math.abs(p.pitch - refP.pitch) > 0.05 || Math.abs(p.stripeW - refP.stripeW) > 0.05) {
          issues.push({ code: 'PAVING_STRIPE_INCONSISTENT', detail: `${p.id} stripe pitch=${p.pitch}/${p.stripeW} differs from ${refP.id} (${refP.pitch}/${refP.stripeW})` });
        }
      }
    }
    for (const br of topo.approaches) {
      if (br.intentionalOffset) continue;
      // 核查每座跨渠入口桥中心线是否直通某座外楼梯（避免桥中心直撞照壁或栏杆，允许宽阔前场距梯 ≤ 32m！）
      const hitStair = topo.stairs.some((st) => {
        if (br.axis === 'x') {
          return Math.abs(br.cz - st.cz) <= Math.max(0.6, st.width * 0.25) && Math.abs(br.cx - st.cx) < 32;
        }
        return Math.abs(br.cx - st.cx) <= Math.max(0.6, st.width * 0.25) && Math.abs(br.cz - st.cz) < 32;
      });
      if (!hitStair && topo.stairs.length > 0) {
        issues.push({ code: 'BRIDGE_STAIR_MISALIGN', detail: `${br.id} centerline is not aligned to an entrance staircase` });
      }
    }

    // 检查 11：扶手交叉穿模核查（任意两段同高程扶手只允许在端点 90° L 形连续汇合，严禁内部十字穿插！）
    for (let i = 0; i < topo.railSegments.length; i++) {
      const a = topo.railSegments[i];
      const adx = a.x1 - a.x0, adz = a.z1 - a.z0;
      for (let j = i + 1; j < topo.railSegments.length; j++) {
        const b = topo.railSegments[j];
        if (Math.abs(a.y - b.y) > 0.12) continue;
        const bdx = b.x1 - b.x0, bdz = b.z1 - b.z0;
        const det = adx * bdz - adz * bdx;
        if (Math.abs(det) < 1e-6) continue;
        const dx = b.x0 - a.x0, dz = b.z0 - a.z0;
        const t = (dx * bdz - dz * bdx) / det;
        const u = (dx * adz - dz * adx) / det;
        if (t > 0.06 && t < 0.94 && u > 0.06 && u < 0.94) {
          issues.push({
            code: 'HANDRAIL_CROSSING_CLASH',
            detail: `${a.id} crosses ${b.id} in an X/+ intersection (t=${t.toFixed(2)}, u=${u.toFixed(2)}) instead of continuous L-corner`,
          });
        }
      }
    }

    return {
      pass: issues.length === 0,
      wings: topo.wings.length,
      terraces: mainTerraces.length,
      stairs: topo.stairs.length,
      pavings: topo.pavings.length,
      approaches: topo.approaches.length,
      railSegments: topo.railSegments.length,
      issues,
    };
  }

  // ==================================================
  // 原语 N：开源合规建筑文字标识牌（仅限中性无衬线字体，严禁校徽与书法字体）
  // ==================================================
  function addNeutralSign({
    x, y, z,
    w = 7.6,
    h = 1.9,
    face = '+x', // '+x' | '-x' | '+z' | '-z'
    text = '',
    subText = '',
    bgColor = '#565a60',
    textColor = '#eff2f4',
    subColor = '#cfd5dc',
    accentColor = '#d8cfb8',
    align = 'center',
    frameMat = P.stoneDarkTrim,
    thickness = 0.10,
    noBuildingFade = true,
  }) {
    const tex = _createNeutralSignTexture({
      text, subText, bgColor, textColor, subColor, accentColor, align, disposable,
    });
    const signMat = _makeDisposableMat({
      map: tex,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0,
    }, disposable);

    const rotMap = {
      '+z': 0,
      '-z': Math.PI,
      '+x': Math.PI * 0.5,
      '-x': -Math.PI * 0.5,
    };
    const rot = rotMap[face] ?? 0;
    const nx = face === '+x' ? 1 : (face === '-x' ? -1 : 0);
    const nz = face === '+z' ? 1 : (face === '-z' ? -1 : 0);

    // 立体微凸背框（进入合批，零额外 DrawCall）
    if (frameMat && thickness > 0.01) {
      if (nx !== 0) {
        addBox(x + nx * (thickness * 0.5), y, z, thickness, h + 0.14, w + 0.14, frameMat, { castShadow: false, receiveShadow: true, noBuildingFade });
      } else {
        addBox(x, y, z + nz * (thickness * 0.5), w + 0.14, h + 0.14, thickness, frameMat, { castShadow: false, receiveShadow: true, noBuildingFade });
      }
    }

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat);
    const planeOut = thickness + 0.03;
    mesh.position.set(x + nx * planeOut, y, z + nz * planeOut);
    mesh.rotation.y = rot;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (noBuildingFade) mesh.userData.noBuildingFade = true;
    extraMeshes.push(mesh);
    group.add(mesh);
    return mesh;
  }

  // ==================================================
  // 4. flush()：将全部分桶一次编译为极少数 InstancedMesh + 挂载地面与碰撞查询
  // ==================================================
  let flushed = false;
  function flush() {
    if (flushed) return { group, stats: null };
    flushed = true;

    let unitBoxGeo = null;
    let unitCylGeo = null;
    let instancedMeshes = 0;
    let totalInstances = 0;
    let shadowCasterInstances = 0;
    let totalTriangles = 0;

    for (const b of buckets.values()) {
      const count = b.mats.length;
      if (!count) continue;
      let geo;
      let trisPerInst;
      if (b.shape === 'cyl') {
        if (!unitCylGeo) unitCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 10);
        geo = unitCylGeo;
        trisPerInst = 40;
      } else {
        if (!unitBoxGeo) unitBoxGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
        geo = unitBoxGeo;
        trisPerInst = 12;
      }

      const inst = new THREE.InstancedMesh(geo, b.mat, count);
      inst.castShadow = b.castShadow;
      inst.receiveShadow = b.receiveShadow;
      if (b.noBuildingFade) inst.userData.noBuildingFade = true;
      const hasAnyJitter = b.jitters.some((j) => j > 0.002);
      const tmpCol = hasAnyJitter ? new THREE.Color() : null;
      const tmpPos = hasAnyJitter ? new THREE.Vector3() : null;
      for (let i = 0; i < count; i++) {
        inst.setMatrixAt(i, b.mats[i]);
        if (hasAnyJitter) {
          const jAmt = b.jitters[i];
          if (jAmt > 0.002) {
            tmpPos.setFromMatrixPosition(b.mats[i]);
            // 确定性空间哈希：相邻柱墩/石肋/石阶形成柔和手绘色差组团，刷新零跳变！
            const h1 = Math.sin(tmpPos.x * 12.9898 + tmpPos.y * 78.233 + tmpPos.z * 37.719) * 43758.5453;
            const n1 = (h1 - Math.floor(h1)) * 2.0 - 1.0; // [-1, 1]
            const h2 = Math.sin(tmpPos.x * 41.13 + tmpPos.z * 19.37) * 19283.71;
            const n2 = (h2 - Math.floor(h2)) * 2.0 - 1.0;
            const mul = 1.0 + n1 * jAmt * 1.9;
            const warm = n2 * jAmt * 0.55;
            tmpCol.setRGB(
              THREE.MathUtils.clamp(mul + warm, 0.86, 1.14),
              THREE.MathUtils.clamp(mul + warm * 0.2, 0.86, 1.14),
              THREE.MathUtils.clamp(mul - warm * 0.7, 0.86, 1.14)
            );
          } else {
            tmpCol.setRGB(1, 1, 1);
          }
          inst.setColorAt(i, tmpCol);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      if (inst.boundingSphere) inst.boundingSphere.radius += 2.0;
      group.add(inst);

      instancedMeshes++;
      totalInstances += count;
      if (b.castShadow) shadowCasterInstances += count;
      totalTriangles += count * trisPerInst;
    }
    buckets.clear();

    for (const m of extraMeshes) {
      totalTriangles += 2;
    }

    // 统一挂入世界高度查询（按需返回最高命中的台阶/台地高度）
    if (groundHeightQueries && localGroundQueries.length > 0) {
      groundHeightQueries.push((wx, wz, curY = null) => {
        const [lx, lz] = worldToLocal(wx, wz);
        let best = null;
        for (let i = 0; i < localGroundQueries.length; i++) {
          const y = localGroundQueries[i](lx, lz, curY);
          if (y !== null && y !== undefined && (best === null || y > best)) {
            best = y;
          }
        }
        return best;
      });
    }

    // 统一挂入高度感知碰撞查询
    if (blockedQueries && localBlockedQueries.length > 0) {
      blockedQueries.push((wx, wz, r = 0.32, playerY = null) => {
        const [lx, lz] = worldToLocal(wx, wz);
        for (let i = 0; i < localBlockedQueries.length; i++) {
          if (localBlockedQueries[i](lx, lz, r, playerY)) return true;
        }
        return false;
      });
    }

    const stats = {
      drawCalls: instancedMeshes + extraMeshes.length,
      instancedMeshes,
      extraMeshes: extraMeshes.length,
      instances: totalInstances,
      shadowCasterInstances,
      triangles: totalTriangles,
      shadowTriangles: shadowCasterInstances * 12,
    };
    const audit = auditArchitecture();
    group.userData.archKitStats = stats;
    group.userData.archAudit = audit;
    return { group, stats, audit };
  }

  return {
    group,
    palette: P,
    addBox,
    addCyl,
    addLocalCollider,
    registerWingMass,
    addPlinthBand,
    addRecessedBayWall,
    addFlutedFinWall,
    addPortalFrame,
    addColonnadeLoggia,
    addArchedBayWall,
    addHollowParapetRoof,
    addSkylightRidge,
    addRoofPergola,
    addEntranceCanopy,
    addRooftopServiceCore,
    addBalconyStrip,
    addPitchedRoof,
    addTerracePlateau,
    addSteppedStair,
    buildTerraceComplex,
    addStripedForecourt,
    addApproachBridge,
    addNeutralSign,
    auditArchitecture,
    flush,
  };
}
