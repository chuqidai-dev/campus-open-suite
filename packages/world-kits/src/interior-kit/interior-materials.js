/**
 * 全站室内共享水彩像素材质单例与标准参数库 (zones/interior-kit/interior-materials.js)
 *
 * 严格固化 hibuaa 室内统一建筑美学（对齐图书馆 / 5公寓生活服务配套 / 知行北楼 / 7公寓 / 大运村）：
 * 1. 墙体剖面顶沿（wallCap）：统一暖米白 0xe4ddd0（roughness 0.88，严禁黑/深灰墙顶！）
 * 2. 建筑基底托盘（plinth）：统一中性浅灰 0x5c6670（法向均匀外扩 0.28m，严禁畸形黑裙边）
 * 3. 室内玻璃（glassClear / glassFrosted）：统一哑光质感（roughness >= 0.78, metalness 0, envMapIntensity 0, _isWindowGlass = true）
 * 4. 所有材质与程序化贴图按单例缓存，跨楼层 / 跨建筑 0 重复显存分配。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';

export const INTERIOR_STANDARDS = Object.freeze({
  WALL_CAP_HEX: 0xe4ddd0,
  PLINTH_HEX: 0x5c6670,
  PLINTH_PAD: 0.28,
  CAP_HEIGHT: 0.05,
  CAP_OVERHANG: 0.015,
  DOOR_H: 2.18,
  WALL_H_PRESETS: Object.freeze({
    dorm: 3.10,
    office: 3.10,
    commercial: 3.20,
    library: 3.35,
    canteen: 3.55,
    hall: 3.60,
    auditorium: 4.60,
  }),
});

const _texCache = new Map();
let _sharedMats = null;

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCachedTex(key, w, h, drawFn, { repeatX = 1, repeatY = 1, repeat = true } = {}) {
  const fullKey = `${key}|${w}x${h}|${repeat ? `${repeatX}x${repeatY}` : 'clamp'}`;
  if (_texCache.has(fullKey)) return _texCache.get(fullKey);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.userData._interiorKitTex = true;
  _texCache.set(fullKey, tex);
  return tex;
}

/** 1:1 世界米制 UV 平面（彻底杜绝室内地砖/木地板拉伸模糊） */
export function makeWorldUVPlane(w, d, tileSize = 1.60) {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  const rx = w / tileSize;
  const ry = d / tileSize;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 明亮米白大地砖（大厅 / 走廊 / 阅览室通用） */
export function makeInteriorTileTex(key = 'ik_ivory_tile', baseRgb = [236, 232, 223], grid = 4, rx = 1, ry = 1) {
  return makeCachedTex(key, 256, 256, (ctx, W, H) => {
    const rnd = seededRng(20261215 + baseRgb[0] * 17 + grid * 31);
    ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
    ctx.fillRect(0, 0, W, H);
    const s = W / grid;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const d = (rnd() - 0.5) * 7;
        ctx.fillStyle = `rgb(${Math.round(baseRgb[0] + d)},${Math.round(baseRgb[1] + d)},${Math.round(baseRgb[2] + d * 0.85)})`;
        ctx.fillRect(c * s + 1, r * s + 1, s - 2, s - 2);
      }
    }
    ctx.strokeStyle = 'rgba(150, 144, 132, 0.28)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= grid; i++) {
      ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(W, i * s); ctx.stroke();
    }
  }, { repeatX: rx, repeatY: ry });
}

/** 暖橡木 / 浅木实木地板贴图 */
export function makeInteriorWoodTex(key = 'ik_oak_floor', baseRgb = [214, 184, 146], rx = 1, ry = 1) {
  return makeCachedTex(key, 256, 256, (ctx, W, H) => {
    const rnd = seededRng(20261216 + baseRgb[0] * 13);
    ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
    ctx.fillRect(0, 0, W, H);
    const rows = 8;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const offset = (r % 2) * 128;
      for (let seg = -1; seg <= 2; seg++) {
        const x = seg * 128 + offset;
        const d = (rnd() - 0.5) * 14;
        ctx.fillStyle = `rgb(${Math.round(baseRgb[0] + d)},${Math.round(baseRgb[1] + d * 0.9)},${Math.round(baseRgb[2] + d * 0.75)})`;
        ctx.fillRect(x + 1, y + 1, 126, rh - 2);
      }
      ctx.fillStyle = 'rgba(110, 82, 52, 0.16)';
      ctx.fillRect(0, y, W, 1);
    }
  }, { repeatX: rx, repeatY: ry });
}

/** 温和乳胶漆内墙微纹理（低对比，无噪点闪烁） */
export function makeInteriorWallTex(key = 'ik_wall_warm', topHex = '#f2f0ea', botHex = '#e6e2d6') {
  return makeCachedTex(key, 128, 128, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, topHex);
    g.addColorStop(1, botHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const rnd = seededRng(20261217);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(120,115,105,0.04)';
      ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
  }, { repeat: false });
}

/** 获取全站室内共享标准材质单例（零重复分配显存） */
export function getInteriorMaterials() {
  if (_sharedMats) return _sharedMats;
  const texWallWarm = makeInteriorWallTex('ik_wall_warm', '#f2f1ec', '#e5e2d8');
  const texIvoryFloor = makeInteriorTileTex('ik_ivory_floor', [236, 232, 223], 4);
  const texBathFloor = makeInteriorTileTex('ik_bath_floor', [206, 214, 218], 6);
  const texOakFloor = makeInteriorWoodTex('ik_oak_floor', [214, 184, 146]);

  const glassClear = new THREE.MeshStandardMaterial({
    color: 0xc2dfee, roughness: 0.78, metalness: 0.0, envMapIntensity: 0, transparent: true, opacity: 0.42,
  });
  glassClear.userData._isWindowGlass = true;

  const glassFrosted = new THREE.MeshStandardMaterial({
    color: 0xdce8f0, roughness: 0.84, metalness: 0.0, envMapIntensity: 0, transparent: true, opacity: 0.68,
  });
  glassFrosted.userData._isWindowGlass = true;

  const glassWindow = new THREE.MeshStandardMaterial({
    color: 0xb8dcf4, emissive: 0x6ea6d4, emissiveIntensity: 0.22, roughness: 0.82, metalness: 0.0, envMapIntensity: 0,
  });
  glassWindow.userData._isWindowGlass = true;

  _sharedMats = {
    // 核心结构材质（严格遵循全站室内规范）
    wallWarm: texWallWarm
      ? new THREE.MeshStandardMaterial({ map: texWallWarm, roughness: 0.86 })
      : new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.86 }),
    wallCool: new THREE.MeshStandardMaterial({ color: 0xeef1f3, roughness: 0.88 }),
    wallCap: new THREE.MeshStandardMaterial({ color: INTERIOR_STANDARDS.WALL_CAP_HEX, roughness: 0.88 }),
    plinth: new THREE.MeshStandardMaterial({ color: INTERIOR_STANDARDS.PLINTH_HEX, roughness: 0.90 }),
    trimDark: new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.76, metalness: 0.08 }),
    baseDark: new THREE.MeshStandardMaterial({ color: 0x22272e, roughness: 0.56, metalness: 0.12 }),
    baseWood: new THREE.MeshStandardMaterial({ color: 0x5c3320, roughness: 0.68 }),
    dadoRail: new THREE.MeshStandardMaterial({ color: 0x9b7a56, roughness: 0.64 }),
    windowSill: new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.52 }),

    // 地面家族
    floorIvory: texIvoryFloor
      ? new THREE.MeshStandardMaterial({ map: texIvoryFloor, roughness: 0.76 })
      : new THREE.MeshStandardMaterial({ color: 0xece8df, roughness: 0.76 }),
    floorOak: texOakFloor
      ? new THREE.MeshStandardMaterial({ map: texOakFloor, roughness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: 0xd6b892, roughness: 0.78 }),
    floorBath: texBathFloor
      ? new THREE.MeshStandardMaterial({ map: texBathFloor, roughness: 0.72 })
      : new THREE.MeshStandardMaterial({ color: 0xced6da, roughness: 0.72 }),
    stairStep: new THREE.MeshStandardMaterial({ color: 0xc2c6ca, roughness: 0.76 }),
    stairMid: new THREE.MeshStandardMaterial({ color: 0xb2b7bc, roughness: 0.78 }),
    stairNosing: new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.58, metalness: 0.24 }),

    // 玻璃与金属
    glassClear,
    glassFrosted,
    glassWindow,
    steel: new THREE.MeshStandardMaterial({ color: 0xd2d9e0, roughness: 0.30, metalness: 0.72 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b3139, roughness: 0.48, metalness: 0.46 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd2b068, roughness: 0.36, metalness: 0.62 }),

    // 门窗与家具木饰
    doorOak: new THREE.MeshStandardMaterial({ color: 0x96633d, roughness: 0.62 }),
    doorFrame: new THREE.MeshStandardMaterial({ color: 0x6f4324, roughness: 0.64 }),
    deskLight: new THREE.MeshStandardMaterial({ color: 0xdec8a5, roughness: 0.66 }),
    deskWalnut: new THREE.MeshStandardMaterial({ color: 0x6e482e, roughness: 0.64 }),
    cabinetWhite: new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.52 }),
    chairBlue: new THREE.MeshStandardMaterial({ color: 0x2a5c90, roughness: 0.80 }),
    chairGray: new THREE.MeshStandardMaterial({ color: 0x4e5762, roughness: 0.82 }),
    beddingWhite: new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.88 }),
    beddingBlue: new THREE.MeshStandardMaterial({ color: 0x5c8ab8, roughness: 0.86 }),

    // 卫浴 / 机电 / 消防 / 绿植
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.32, metalness: 0.04 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xc8dce8, roughness: 0.42, metalness: 0.48 }),
    radiator: new THREE.MeshStandardMaterial({ color: 0xe8eae6, roughness: 0.54, metalness: 0.14 }),
    fireRed: new THREE.MeshStandardMaterial({ color: 0xc82c26, roughness: 0.44, metalness: 0.14 }),
    warnYellow: new THREE.MeshStandardMaterial({ color: 0xebb218, roughness: 0.58 }),
    screenFrame: new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.40, metalness: 0.34 }),
    screenGlow: new THREE.MeshStandardMaterial({ color: 0x628eb8, emissive: 0x285680, emissiveIntensity: 0.42, roughness: 0.30 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.84 }),
    plantPot: new THREE.MeshStandardMaterial({ color: 0xa66a48, roughness: 0.78 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.94 }),
    plantDeep: new THREE.MeshStandardMaterial({ color: 0x2d6428, roughness: 0.86 }),
    plantMid: new THREE.MeshStandardMaterial({ color: 0x427c34, roughness: 0.86 }),
    plantBright: new THREE.MeshStandardMaterial({ color: 0x5c9a42, roughness: 0.86 }),
  };
  return _sharedMats;
}
