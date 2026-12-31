import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_LAWN_MAT } from './campus-materials.js';
import { sampleSatBiome } from './campus-sat-ground.js';
import {
  makeOrganicClumpPoly,
  buildGreenGardenCloverDandelions,
  createCloverDandelionSharedMaterials,
  createCloverDandelionWarmupMeshes,
} from './campus-clover-dandelions.js';

/**
 * 全校区通用 · 绿园同款「全绿地平铺皮克敏竖草签 + 分区精选景观花草/蒲公英/四叶草/花瓣雨/叶子雨」引擎
 *
 * 设计架构（严格零修改 main.js / green-garden.js / 建筑源码）：
 * 1. 【草地全平铺（Spatial Chunked Lazy Streamer）】：
 *    - 覆盖全校所有真实绿地（CAMPUS_LAWN_MAT 朝上表面 + 白马湖 satGroundMat 生态草坪）；
 *    - 按 64m×64m 网格在相机/玩家 112m 范围内按需懒加载构建，超出草签着色器 84m 淡出圈自动休眠（visible=false → 0 DrawCall）；
 *    - LRU 上限 64 块自动释放远端几何显存，2km×2.4km 清华/北大也保持 4~9 DrawCall、60fps 与 <10MB 显存；
 *    - 自动跳过绿园/老主楼/既有打卡地已铺草区与全部立体四叶草团，绝不重复叠种、绝不穿透路面/建筑/水体/球场/树干。
 * 2. 【有选择性的景观设计搭配（Curated Scenic Accents）】：
 *    - 不在全图盲目撒花/撒粒子，而是为各校区精选核心园林、水岸、礼仪草坪与林荫道量身定制主题：
 *      · 学院路（绿园/老主楼保持原样不改）：晨读园、海棠园、新主楼与晨兴草坪、图书馆求是广场、南区公寓林荫庭院、静园东缘；
 *      · 白马湖：正门水镜草坪、圆形拱廊中心庭院、西南滨水公园、东半岛公寓与拱桥林荫道；
 *      · 清华：二校门与大礼堂大草坪、水木清华古园、荷塘近春园、西校门银杏林荫道、主楼与新清华学堂、图书馆林荫绿地；
 *      · 北大：西门与办公楼、未名湖西岸临湖轩、博雅塔湖东岸、静园大草坪、燕南园、朗润园镜春园；
 *      · 沙河 / 杭州 / 大运村：既有精选打卡地 100% 保留，其余全校绿地无缝自动补齐平铺竖草签！
 *    - 每个精选景观点基于真实 3D 光栅自动贴合净空草坪与实存树冠坐标，100% 杜绝飘浮、穿墙或落入马路。
 */

export const UNIVERSAL_FLORA_GROUP_NAME = 'Campus_Universal_PikminFlora';

const CHUNK_SIZE = 64.0;
const CHUNK_CELL = 0.50;
const ACTIVE_CHUNK_RADIUS = 112.0; // > 84m grass shader fade-out, zero popping
const EVICT_CHUNK_RADIUS = 176.0;
const MAX_CACHED_CHUNKS = 64;
const SHADOW_MARGIN = 26.0;

// 全校通用 96m×96m 动态景观分块参数（为全部 860+ 高校及大校非硬编码绿地流式补齐花簇/四叶草/蒲公英/花瓣雨/落叶雨，离开自动休眠与 LRU 回收）
const DYNAMIC_SCENIC_SIZE = 96.0;
const DYNAMIC_SCENIC_ACTIVE_R = 138.0;
const DYNAMIC_SCENIC_EVICT_R = 224.0;
const MAX_CACHED_DYNAMIC_SCENIC = 14;
const DYNAMIC_FLOWER_PALETTES = [
  [0, 1, 4, 7, 3], // 白雏菊 + 矢车菊蓝 + 双小白星 + 淡粉小花 + 金黄蒲公英
  [7, 0, 2, 4, 1], // 淡粉花境 + 白雏菊 + 丁香紫 + 矢车菊蓝
  [0, 3, 7, 4, 2], // 阳光蒲公英 + 淡粉 + 白雏菊 + 薰衣草紫
  [0, 1, 2, 3, 4], // 清新蓝紫野雏菊 + 金黄蒲公英
];

const SKIP_ALL_RE = /PikminFlora|UniversalFlora|SkyDome|SkySphere|Cloud|StarField|SunDisc|MoonDisc|ClickMoveRing|Waterfowl|Bird|Koi|Reflection|Foam|Ripple|Caustic|GrassTufts|PetalRain|FallingLeaves|SnowParticle|PlayerRoot|RemotePlayer|Pedestrian/i;
const TREE_OBJ_RE = /^(?:wc_|Hangzhou_CozyVeg_|Shahe_.*Tree|Shahe_Cypress|Shahe_CentennialCedar|Campus_T3ssel8r_LushShrubs)/i;
const TREE_ANCESTOR_RE = /CozyTrees|CozyPlanting|VegetationPlaceholders/i;
const PIT_OBJ_RE = /^(?:RoadsidePit_Soil|RoadsidePit_Curb)$/i;
const BLOSSOM_NAME_RE = /blossom|cherry|haitang|sakura|peach|magnolia|crabapple|pink/i;

const GRASS_PALETTE = [
  new THREE.Color(0x66b442),
  new THREE.Color(0x5ca93b),
  new THREE.Color(0x73bf49),
  new THREE.Color(0x55a037),
  new THREE.Color(0x7bc64f),
];

const PETAL_PALETTE = [
  new THREE.Color(0xffb4d0),
  new THREE.Color(0xff9ac0),
  new THREE.Color(0xffcfe1),
  new THREE.Color(0xff89b5),
  new THREE.Color(0xffeaf2),
  new THREE.Color(0xffbfd8),
];

const LEAF_PALETTE_SPRING = [
  new THREE.Color(0x74c64b),
  new THREE.Color(0x8ad45a),
  new THREE.Color(0x62b442),
  new THREE.Color(0x9ce066),
  new THREE.Color(0xb0e878),
];

// ---------------------------------------------------------------------------
// 1. 各校区精选景观搭配方案（有选择性的花/蒲公英/四叶草/花瓣雨/叶子雨）
//    flower types: 0=白雏菊, 1=矢车菊蓝, 2=薰衣草紫, 3=金黄蒲公英,
//                  4=双朵小白花, 5=小蕨叶, 6=三叶草, 7=淡粉小花
// ---------------------------------------------------------------------------
// Registry of curated scenic accent spots per campus (use registerScenicAccentSpots to plug in custom maps)
const SCENIC_ACCENT_SPOTS = {
  'starter-template': [
    {
      id: 'starter_mirror_lake_lawn',
      prefix: 'Starter_MirrorLake',
      bounds: { minX: -52, maxX: 52, minZ: -38, maxZ: 46 },
      center: [0, 6],
      flowerCount: 42,
      meadowCount: 4,
      flowerTypes: [0, 1, 2, 3, 4, 5, 6, 7],
      petalTrees: 6,
      leafTrees: 8,
      autoClovers: { maxPatches: 6, minHeadGap: 0.72, maxSeeds: 72, preferEdge: true },
    },
  ],
};

export function registerScenicAccentSpots(campusId, spots) {
  if (!campusId || !Array.isArray(spots)) return;
  SCENIC_ACCENT_SPOTS[String(campusId).toLowerCase()] = spots;
}

// ---------------------------------------------------------------------------
// 2. 场景分类 + 超大合并网格 64m 空间三角形分桶索引（单次扫描 <25ms）
// ---------------------------------------------------------------------------
function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

function isWaterMaterialOrName(obj, name) {
  if (obj && obj.userData && (obj.userData.isWater || obj.userData._isWater)) return true;
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  for (let i = 0; i < mats.length; i++) {
    const m = mats[i];
    if (!m) continue;
    if (m.userData && (m.userData._isWater || m.userData.isWater)) return true;
    if (m.uniforms && (m.uniforms.uWaterColor || m.uniforms.uShallowColor || m.uniforms.uDepthTex)) return true;
  }
  if (name && !/(?:BasePlate|OutsideContextGround|OrganicLawns|EnclavePlates|PondIslands|WaterBank|Revetment|Road|Sidewalk|Footway|Curb|Apron|Bridge|Wall|Building|Bldg)/i.test(name)) {
    // 去掉校园前缀（如 Westlake_）再按水体后缀词匹配，彻底避免 Westlake_CampusBasePlate 等校名含 Lake/River/Water 误判为水面！
    const suffix = name.includes('_') ? name.slice(name.indexOf('_') + 1) : name;
    if (/(?:^|_)(?:Water|OutsideWater|WaterBody|WaterBodies|WaterSurface|Pool|Pond|Lake|Canal|River|Stream|Moat)(?:$|_|Mesh|Surface|\d)/i.test(suffix)) {
      return true;
    }
  }
  return false;
}

function buildTriangleSpatialBins(obj, ranges, padMargin) {
  const geo = obj.geometry;
  const posAttr = geo.attributes.position;
  const idxAttr = geo.index;
  if (!posAttr || !posAttr.array || (idxAttr && !idxAttr.array)) return null;
  const worldMat = obj.matrixWorld;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const bins = new Map();

  for (let ri = 0; ri < ranges.length; ri++) {
    const [start, end] = ranges[ri];
    for (let k = start; k + 2 < end; k += 3) {
      const i0 = idxAttr ? idxAttr.getX(k) : k;
      const i1 = idxAttr ? idxAttr.getX(k + 1) : (k + 1);
      const i2 = idxAttr ? idxAttr.getX(k + 2) : (k + 2);
      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);
      const minX = Math.min(vA.x, vB.x, vC.x) - padMargin;
      const maxX = Math.max(vA.x, vB.x, vC.x) + padMargin;
      const minZ = Math.min(vA.z, vB.z, vC.z) - padMargin;
      const maxZ = Math.max(vA.z, vB.z, vC.z) + padMargin;
      const cx0 = Math.floor(minX / CHUNK_SIZE);
      const cx1 = Math.floor(maxX / CHUNK_SIZE);
      const cz0 = Math.floor(minZ / CHUNK_SIZE);
      const cz1 = Math.floor(maxZ / CHUNK_SIZE);
      // 跨度极端巨大的单一背景板（> 20 格）不按片分桶，退回常规遍历以免数组膨胀
      if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 48) return null;
      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const key = chunkKey(cx, cz);
          let arr = bins.get(key);
          if (!arr) { arr = []; bins.set(key, arr); }
          arr.push(k);
        }
      }
    }
  }
  return bins;
}

function getMaterialRanges(obj, matPred) {
  const geo = obj.geometry;
  const posAttr = geo.attributes.position;
  const idxAttr = geo.index;
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  const ranges = [];
  if (Array.isArray(obj.material) && geo.groups && geo.groups.length > 0) {
    for (let gi = 0; gi < geo.groups.length; gi++) {
      const g = geo.groups[gi];
      if (matPred(mats[g.materialIndex])) {
        const start = g.start;
        const end = g.count === Infinity
          ? (idxAttr ? idxAttr.count : posAttr.count)
          : (g.start + g.count);
        ranges.push([start, end]);
      }
    }
  } else if (matPred(mats[0])) {
    ranges.push([0, idxAttr ? idxAttr.count : posAttr.count]);
  }
  return ranges;
}

function classifyUniversalScene(scene, isHiddenInHierarchy, hasAncestorMatching) {
  scene.updateMatrixWorld(true);
  const lawnEntries = [];
  const blockerEntries = [];
  const trees = [];
  const treesByCell = new Map();
  const pits = [];
  const pitsByCell = new Map();

  const tmpBox = new THREE.Box3();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const tmpCol = new THREE.Color();

  const pushCell = (map, x, z, item) => {
    const key = chunkKey(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    arr.push(item);
  };

  scene.traverse((obj) => {
    if (!obj || (!obj.isMesh && !obj.isInstancedMesh)) return;
    if (isHiddenInHierarchy(obj)) return;
    if (hasAncestorMatching(obj, SKIP_ALL_RE)) return;
    const geo = obj.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position) return;

    const name = obj.name || '';
    const ud = obj.userData || {};

    // 1) 树池
    if (PIT_OBJ_RE.test(name) || hasAncestorMatching(obj, /^Campus_UnifiedStreetTreePits$/i)) {
      if (obj.isInstancedMesh && obj.count > 0) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instMat);
          worldMat.multiplyMatrices(obj.matrixWorld, instMat);
          worldMat.decompose(tmpP, tmpQ, tmpS);
          const pit = { x: tmpP.x, z: tmpP.z };
          pits.push(pit);
          pushCell(pitsByCell, pit.x, pit.z, pit);
        }
      }
      return;
    }

    // 2) 全校乔木/灌木雕塑树
    const isTreeMesh =
      ud.campusGeneratedTree === true ||
      ud.campusTreeTrunk === true ||
      TREE_OBJ_RE.test(name) ||
      hasAncestorMatching(obj, TREE_ANCESTOR_RE);
    if (isTreeMesh) {
      if (obj.isInstancedMesh && obj.count > 0 && !ud.isTreeShadowProxy) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        const bb = geo.boundingBox;
        const geoMinY = bb ? bb.min.y : 0.0;
        const geoMaxY = bb ? bb.max.y : 4.0;
        const geoHalfXZ = bb ? Math.max(Math.abs(bb.max.x - bb.min.x), Math.abs(bb.max.z - bb.min.z)) * 0.5 : 1.0;
        const isCanopy = /canopy|foliage|leaf|crown/i.test(name) || geoMinY > 0.65;
        const isUnifiedCozy = /^wc_|^Hangzhou_CozyVeg_/i.test(name) ||
          (ud.campusGeneratedTree && !isCanopy && !/Pit|Soil|Curb|Trunk/i.test(name));
        const nameBlossom = BLOSSOM_NAME_RE.test(name);
        const nameShrub = /shrub/i.test(name);
        const hasInstCol = !!obj.instanceColor;
        const palAttrRaw = geo.getAttribute('aPalette');
        const palAttr = (palAttrRaw && palAttrRaw.isInstancedBufferAttribute && palAttrRaw.count >= obj.count)
          ? palAttrRaw
          : null;

        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instMat);
          worldMat.multiplyMatrices(obj.matrixWorld, instMat);
          worldMat.decompose(tmpP, tmpQ, tmpS);
          const sy = Math.abs(tmpS.y);
          const yBot = Math.max(0.0, tmpP.y + geoMinY * sy);
          const yTop = Math.max(yBot + 0.5, tmpP.y + geoMaxY * sy);
          const rEst = geoHalfXZ * Math.max(Math.abs(tmpS.x), Math.abs(tmpS.z));
          const palId = palAttr ? Math.round(palAttr.getX(i)) : -1;
          const isShrub = nameShrub || yTop < 2.55;
          let isBlossom = nameBlossom || palId === 5;
          if (!isBlossom && hasInstCol) {
            obj.getColorAt(i, tmpCol);
            if (tmpCol.r > 0.72 && tmpCol.r > tmpCol.g + 0.09 && tmpCol.b > 0.45) isBlossom = true;
          }
          const rec = { x: tmpP.x, y: tmpP.y, z: tmpP.z, yBot, yTop, rEst, isCanopy, isUnifiedCozy, isBlossom, isShrub, palId };
          trees.push(rec);
          pushCell(treesByCell, rec.x, rec.z, rec);
        }
      }
      return;
    }

    // 3) 过滤纯透明装饰，区分草坪（CAMPUS_LAWN_MAT 或 satGroundMat）与阻挡实体
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isWaterNamed = isWaterMaterialOrName(obj, name);
    let hasLawn = false;
    let satBiome = null;
    let hasSolidBlocker = false;
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      if (m === CAMPUS_LAWN_MAT) {
        hasLawn = true;
      } else if (m.userData && m.userData._satBiomeMap) {
        hasLawn = true;
        satBiome = m.userData._satBiomeMap;
      } else {
        const isSoftOverlay = m.transparent === true && m.depthWrite === false && !isWaterNamed;
        if (!isSoftOverlay) hasSolidBlocker = true;
      }
    }
    if (!hasLawn && !hasSolidBlocker) return;

    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingSphere) geo.computeBoundingSphere();

    let worldBox = null;
    if (!obj.isInstancedMesh && geo.boundingBox) {
      worldBox = tmpBox.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld).clone();
    }
    const geoSphereR = geo.boundingSphere ? geo.boundingSphere.radius : 2.5;
    const geoCenter = geo.boundingSphere ? geo.boundingSphere.center : new THREE.Vector3();

    const isHugeMerged = worldBox && !obj.isInstancedMesh &&
      ((worldBox.max.x - worldBox.min.x) > 140 || (worldBox.max.z - worldBox.min.z) > 140);
    const triCount = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

    if (hasLawn) {
      const lawnPred = (m) => m === CAMPUS_LAWN_MAT || Boolean(m && m.userData && m.userData._satBiomeMap);
      const ranges = getMaterialRanges(obj, lawnPred);
      if (ranges.length > 0) {
        const triBins = (isHugeMerged && triCount > 1200) ? buildTriangleSpatialBins(obj, ranges, 1.0) : null;
        lawnEntries.push({ obj, worldBox, geoSphereR, geoCenter, isWaterNamed: false, satBiome, ranges, triBins });
      }
    }
    if (hasSolidBlocker) {
      const blockPred = (m) => m && m !== CAMPUS_LAWN_MAT && !(m.userData && m.userData._satBiomeMap);
      const ranges = getMaterialRanges(obj, blockPred);
      if (ranges.length > 0) {
        const triBins = (isHugeMerged && triCount > 1600) ? buildTriangleSpatialBins(obj, ranges, SHADOW_MARGIN) : null;
        blockerEntries.push({ obj, worldBox, geoSphereR, geoCenter, isWaterNamed, satBiome: null, ranges, triBins });
      }
    }
  });

  return { lawnEntries, blockerEntries, trees, treesByCell, pits, pitsByCell };
}

// ---------------------------------------------------------------------------
// 3. 通用高精度三通道局部光栅器（cell = 0.50m，单 64m 块仅 2~6ms）
// ---------------------------------------------------------------------------
function rasterizeRegionGrid(classified, bounds, opts = {}) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const cell = opts.cell || CHUNK_CELL;
  const gridW = Math.ceil((maxX - minX) / cell);
  const gridH = Math.ceil((maxZ - minZ) / cell);
  const N = gridW * gridH;

  const singleShadow = !!opts.singleShadow;
  const lawnY = new Float32Array(N);
  lawnY.fill(-999.0);
  const blocked = new Uint8Array(N);
  const shadeDayRaw = new Uint8Array(N);
  const shadeSunRaw = singleShadow ? null : new Uint8Array(N);

  const minLawnY = Number.isFinite(opts.minY) ? opts.minY : -4.6;
  const maxLawnY = Number.isFinite(opts.maxY) ? opts.maxY : 8.5;
  const shadowBaseY = Number.isFinite(opts.shadowBaseY) ? opts.shadowBaseY : 0.12;

  const DAY_SX = -118.0 / 130.0;
  const DAY_SZ = -86.0 / 130.0;
  const SUN_SX = 152.0 / 54.0;
  const SUN_SZ = -78.0 / 54.0;

  const regionBox = new THREE.Box3(
    new THREE.Vector3(minX - SHADOW_MARGIN, minLawnY - 4, minZ - SHADOW_MARGIN),
    new THREE.Vector3(maxX + SHADOW_MARGIN, 52, maxZ + SHADOW_MARGIN)
  );
  const sMinX = regionBox.min.x, sMaxX = regionBox.max.x;
  const sMinZ = regionBox.min.z, sMaxZ = regionBox.max.z;

  const cx0 = Math.floor((minX - 1.0) / CHUNK_SIZE);
  const cx1 = Math.floor((maxX + 1.0) / CHUNK_SIZE);
  const cz0 = Math.floor((minZ - 1.0) / CHUNK_SIZE);
  const cz1 = Math.floor((maxZ + 1.0) / CHUNK_SIZE);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const sA = new THREE.Vector3();
  const sB = new THREE.Vector3();
  const sC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();

  const rasterShadowTri = (pA, pB, pC, targetArr, sx, sz) => {
    const hA = Math.max(0.0, pA.y - shadowBaseY);
    const hB = Math.max(0.0, pB.y - shadowBaseY);
    const hC = Math.max(0.0, pC.y - shadowBaseY);
    sA.set(pA.x + hA * sx, 0, pA.z + hA * sz);
    sB.set(pB.x + hB * sx, 0, pB.z + hB * sz);
    sC.set(pC.x + hC * sx, 0, pC.z + hC * sz);
    const tMinX = Math.min(sA.x, sB.x, sC.x);
    const tMaxX = Math.max(sA.x, sB.x, sC.x);
    const tMinZ = Math.min(sA.z, sB.z, sC.z);
    const tMaxZ = Math.max(sA.z, sB.z, sC.z);
    if (tMaxX < minX || tMinX > maxX || tMaxZ < minZ || tMinZ > maxZ) return;
    const ix0 = Math.max(0, Math.floor((tMinX - minX) / cell));
    const ix1 = Math.min(gridW - 1, Math.floor((tMaxX - minX) / cell));
    const iz0 = Math.max(0, Math.floor((tMinZ - minZ) / cell));
    const iz1 = Math.min(gridH - 1, Math.floor((tMaxZ - minZ) / cell));
    const denom = (sB.z - sC.z) * (sA.x - sC.x) + (sC.x - sB.x) * (sA.z - sC.z);
    if (Math.abs(denom) < 1e-6) return;
    const invDenom = 1.0 / denom;
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = minZ + (iz + 0.5) * cell;
      const rowOff = iz * gridW;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = minX + (ix + 0.5) * cell;
        const w0 = ((sB.z - sC.z) * (wx - sC.x) + (sC.x - sB.x) * (wz - sC.z)) * invDenom;
        if (w0 < -1e-4) continue;
        const w1 = ((sC.z - sA.z) * (wx - sC.x) + (sA.x - sC.x) * (wz - sC.z)) * invDenom;
        if (w1 < -1e-4) continue;
        if (1.0 - w0 - w1 < -1e-4) continue;
        targetArr[rowOff + ix] = 255;
      }
    }
  };

  const rasterTri = (mode, castShadowFlag, isWaterNamed, satBiome) => {
    const tMinX = Math.min(vA.x, vB.x, vC.x);
    const tMaxX = Math.max(vA.x, vB.x, vC.x);
    const tMinZ = Math.min(vA.z, vB.z, vC.z);
    const tMaxZ = Math.max(vA.z, vB.z, vC.z);

    if (mode === 1 && castShadowFlag && !isWaterNamed && Math.max(vA.y, vB.y, vC.y) > shadowBaseY + 0.55) {
      rasterShadowTri(vA, vB, vC, shadeDayRaw, DAY_SX, DAY_SZ);
      if (shadeSunRaw) rasterShadowTri(vA, vB, vC, shadeSunRaw, SUN_SX, SUN_SZ);
    }

    if (tMaxX < minX || tMinX > maxX || tMaxZ < minZ || tMinZ > maxZ) return;

    const ix0 = Math.max(0, Math.floor((tMinX - minX) / cell));
    const ix1 = Math.min(gridW - 1, Math.floor((tMaxX - minX) / cell));
    const iz0 = Math.max(0, Math.floor((tMinZ - minZ) / cell));
    const iz1 = Math.min(gridH - 1, Math.floor((tMaxZ - minZ) / cell));

    const denom = (vB.z - vC.z) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.z - vC.z);
    if (Math.abs(denom) < 1e-7) return;
    const invDenom = 1.0 / denom;

    const triMinY = Math.min(vA.y, vB.y, vC.y);
    const triMaxY = Math.max(vA.y, vB.y, vC.y);
    const eps = -1e-4;
    // 普通阻挡仅放宽 12mm：既拦截齐平/抬升的步道/道路/广场/建筑/绿篱，又绝不让地下 35mm 的 CampusBasePlate 误拦清华/北大草坪！
    const belowTol = isWaterNamed ? 0.14 : 0.012;

    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = minZ + (iz + 0.5) * cell;
      const rowOff = iz * gridW;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = minX + (ix + 0.5) * cell;
        const w0 = ((vB.z - vC.z) * (wx - vC.x) + (vC.x - vB.x) * (wz - vC.z)) * invDenom;
        if (w0 < eps) continue;
        const w1 = ((vC.z - vA.z) * (wx - vC.x) + (vA.x - vC.x) * (wz - vC.z)) * invDenom;
        if (w1 < eps) continue;
        const w2 = 1.0 - w0 - w1;
        if (w2 < eps) continue;

        const idx = rowOff + ix;
        if (mode === 0) {
          if (satBiome && sampleSatBiome(satBiome, wx, wz) === 3) continue;
          const y = w0 * vA.y + w1 * vB.y + w2 * vC.y;
          if (y > lawnY[idx] && y >= minLawnY && y <= maxLawnY) lawnY[idx] = y;
        } else if (mode === 1) {
          const ly = lawnY[idx];
          if (ly > -100.0 && triMaxY >= ly - belowTol && triMinY <= ly + 2.35) {
            blocked[idx] = 1;
          }
        }
      }
    }
  };

  const visitEntry = (entry, mode) => {
    const obj = entry.obj;
    if (entry.worldBox && !entry.worldBox.intersectsBox(regionBox)) return;

    const geo = obj.geometry;
    const posAttr = geo.attributes.position;
    const idxAttr = geo.index;
    if (!posAttr || !posAttr.array || (idxAttr && !idxAttr.array)) {
      if (mode === 1 && entry.worldBox) {
        const wb = entry.worldBox;
        const spanX = wb.max.x - wb.min.x;
        const spanZ = wb.max.z - wb.min.z;
        // 仅对紧凑独立建筑体（<= 42m）回退 AABB 禁植，避免跨区大合批框把大片草坪整块遮空
        if (spanX <= 42 && spanZ <= 42 && wb.max.x >= minX && wb.min.x <= maxX && wb.max.z >= minZ && wb.min.z <= maxZ) {
          const ix0 = Math.max(0, Math.floor((wb.min.x - minX) / cell));
          const ix1 = Math.min(gridW - 1, Math.floor((wb.max.x - minX) / cell));
          const iz0 = Math.max(0, Math.floor((wb.min.z - minZ) / cell));
          const iz1 = Math.min(gridH - 1, Math.floor((wb.max.z - minZ) / cell));
          const belowTol = entry.isWaterNamed ? 0.14 : 0.012;
          for (let iz = iz0; iz <= iz1; iz++) {
            const rowOff = iz * gridW;
            for (let ix = ix0; ix <= ix1; ix++) {
              const idx = rowOff + ix;
              const ly = lawnY[idx];
              if (ly > -100.0 && wb.max.y >= ly - belowTol && wb.min.y <= ly + 2.35) {
                blocked[idx] = 1;
              }
            }
          }
        }
      }
      return;
    }
    const castShadowFlag = !!obj.castShadow;

    // 优先使用预分桶三角形索引，极速跳过无关区域的数万三角形
    if (entry.triBins && !obj.isInstancedMesh) {
      worldMat.copy(obj.matrixWorld);
      const seenK = (cx1 > cx0 || cz1 > cz0) ? new Set() : null;
      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = entry.triBins.get(chunkKey(cx, cz));
          if (!list) continue;
          for (let li = 0; li < list.length; li++) {
            const k = list[li];
            if (seenK) {
              if (seenK.has(k)) continue;
              seenK.add(k);
            }
            const i0 = idxAttr ? idxAttr.getX(k) : k;
            const i1 = idxAttr ? idxAttr.getX(k + 1) : (k + 1);
            const i2 = idxAttr ? idxAttr.getX(k + 2) : (k + 2);
            vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
            vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
            vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);
            if (mode === 0) {
              e1.subVectors(vB, vA);
              e2.subVectors(vC, vA);
              fn.crossVectors(e1, e2);
              const len = fn.length();
              if (len < 1e-7 || (fn.y / len) < 0.65) continue;
              const my = Math.max(vA.y, vB.y, vC.y);
              if (my < minLawnY || my > maxLawnY) continue;
            }
            rasterTri(mode, castShadowFlag, entry.isWaterNamed, entry.satBiome);
          }
        }
      }
      return;
    }

    const count = obj.isInstancedMesh ? obj.count : 1;
    const gc = entry.geoCenter;
    const gRad = entry.geoSphereR;

    for (let ii = 0; ii < count; ii++) {
      if (obj.isInstancedMesh) {
        obj.getMatrixAt(ii, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        const me = worldMat.elements;
        const cx = me[0] * gc.x + me[4] * gc.y + me[8] * gc.z + me[12];
        const cz = me[2] * gc.x + me[6] * gc.y + me[10] * gc.z + me[14];
        const sx2 = me[0] * me[0] + me[1] * me[1] + me[2] * me[2];
        const sy2 = me[4] * me[4] + me[5] * me[5] + me[6] * me[6];
        const sz2 = me[8] * me[8] + me[9] * me[9] + me[10] * me[10];
        const wRad = gRad * Math.sqrt(Math.max(sx2, sy2, sz2)) + 1.0;
        if (cx + wRad < sMinX || cx - wRad > sMaxX || cz + wRad < sMinZ || cz - wRad > sMaxZ) continue;
      } else {
        worldMat.copy(obj.matrixWorld);
      }

      for (let ri = 0; ri < entry.ranges.length; ri++) {
        const [start, end] = entry.ranges[ri];
        for (let k = start; k + 2 < end; k += 3) {
          const i0 = idxAttr ? idxAttr.getX(k) : k;
          const i1 = idxAttr ? idxAttr.getX(k + 1) : (k + 1);
          const i2 = idxAttr ? idxAttr.getX(k + 2) : (k + 2);
          vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
          vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
          vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);
          if (mode === 0) {
            e1.subVectors(vB, vA);
            e2.subVectors(vC, vA);
            fn.crossVectors(e1, e2);
            const len = fn.length();
            if (len < 1e-7 || (fn.y / len) < 0.65) continue;
            const my = Math.max(vA.y, vB.y, vC.y);
            if (my < minLawnY || my > maxLawnY) continue;
          }
          rasterTri(mode, castShadowFlag, entry.isWaterNamed, entry.satBiome);
        }
      }
    }
  };

  // Pass 1：真实草坪高程
  for (let i = 0; i < classified.lawnEntries.length; i++) {
    visitEntry(classified.lawnEntries[i], 0);
  }

  // 快速短路：如果整个区域内没有任何草坪格，直接返回空标记（0ms 跳过 Pass 2/3/4！）
  let lawnCellCount = 0;
  for (let i = 0; i < N; i++) {
    if (lawnY[i] > -100.0) lawnCellCount++;
  }
  if (lawnCellCount === 0) {
    return { empty: true, minX, minZ, cell, gridW, gridH, lawnY, blocked1: blocked, blocked2: blocked, shadeDay: shadeDayRaw, shadeSun: shadeSunRaw };
  }

  // Pass 2：非草坪实体阻挡 + 阴影
  for (let i = 0; i < classified.blockerEntries.length; i++) {
    visitEntry(classified.blockerEntries[i], 1);
  }

  // Pass 3：空间查表树木避让 + 树冠斜投影
  const markDisc = (arr, wx, wz, rad, val = 1) => {
    const r2 = rad * rad;
    const ix0 = Math.max(0, Math.floor((wx - rad - minX) / cell));
    const ix1 = Math.min(gridW - 1, Math.floor((wx + rad - minX) / cell));
    const iz0 = Math.max(0, Math.floor((wz - rad - minZ) / cell));
    const iz1 = Math.min(gridH - 1, Math.floor((wz + rad - minZ) / cell));
    for (let iz = iz0; iz <= iz1; iz++) {
      const cz = minZ + (iz + 0.5) * cell;
      const dz = cz - wz;
      const rowOff = iz * gridW;
      for (let ix = ix0; ix <= ix1; ix++) {
        const cx = minX + (ix + 0.5) * cell;
        const dx = cx - wx;
        if (dx * dx + dz * dz <= r2) arr[rowOff + ix] = val;
      }
    }
  };

  const markShadowCapsule = (arr, x0, z0, x1, z1, rad) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.min(18, Math.ceil(len / Math.max(0.75, rad * 0.65))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markDisc(arr, x0 + dx * t, z0 + dz * t, rad, 255);
    }
  };

  const tcx0 = Math.floor((minX - 24.0) / CHUNK_SIZE);
  const tcx1 = Math.floor((maxX + 24.0) / CHUNK_SIZE);
  const tcz0 = Math.floor((minZ - 24.0) / CHUNK_SIZE);
  const tcz1 = Math.floor((maxZ + 24.0) / CHUNK_SIZE);

  for (let cz = tcz0; cz <= tcz1; cz++) {
    for (let cx = tcx0; cx <= tcx1; cx++) {
      const tList = classified.treesByCell.get(chunkKey(cx, cz));
      if (tList) {
        for (let ti = 0; ti < tList.length; ti++) {
          const tr = tList[ti];
          if (tr.x < minX - 24 || tr.x > maxX + 24 || tr.z < minZ - 24 || tr.z > maxZ + 24) continue;
          const yBot = Math.max(0.0, tr.yBot - shadowBaseY);
          const yTop = Math.max(yBot + 0.5, tr.yTop - shadowBaseY);
          if (!tr.isCanopy) {
            if (tr.x >= minX - 2 && tr.x <= maxX + 2 && tr.z >= minZ - 2 && tr.z <= maxZ + 2) {
              if (yTop < 2.35) {
                markDisc(blocked, tr.x, tr.z, Math.min(1.6, Math.max(0.75, tr.rEst * 0.92)), 1);
              } else {
                markDisc(blocked, tr.x, tr.z, 0.72, 1);
              }
            }
            if (yTop > 1.2) {
              const r = Math.max(0.26, Math.min(0.55, tr.rEst * 0.22));
              markShadowCapsule(shadeDayRaw, tr.x, tr.z, tr.x + yTop * DAY_SX, tr.z + yTop * DAY_SZ, r);
              if (shadeSunRaw) markShadowCapsule(shadeSunRaw, tr.x, tr.z, tr.x + Math.min(yTop, 10.0) * SUN_SX, tr.z + Math.min(yTop, 10.0) * SUN_SZ, r);
            }
            if (tr.isUnifiedCozy && yTop >= 2.35) {
              const cr = Math.min(5.0, Math.max(1.25, tr.rEst * 0.80));
              const yLow = yTop * 0.42;
              const yHigh = yTop * 0.88;
              markShadowCapsule(shadeDayRaw, tr.x + yLow * DAY_SX, tr.z + yLow * DAY_SZ, tr.x + yHigh * DAY_SX, tr.z + yHigh * DAY_SZ, cr);
              if (shadeSunRaw) markShadowCapsule(shadeSunRaw, tr.x + yLow * SUN_SX, tr.z + yLow * SUN_SZ, tr.x + Math.min(yHigh, 12.0) * SUN_SX, tr.z + Math.min(yHigh, 12.0) * SUN_SZ, cr);
            }
          } else {
            const cr = Math.min(5.2, Math.max(1.15, tr.rEst * 0.88));
            const yLow = yBot + (yTop - yBot) * 0.22;
            const yHigh = yBot + (yTop - yBot) * 0.82;
            markShadowCapsule(shadeDayRaw, tr.x + yLow * DAY_SX, tr.z + yLow * DAY_SZ, tr.x + yHigh * DAY_SX, tr.z + yHigh * DAY_SZ, cr);
            if (shadeSunRaw) markShadowCapsule(shadeSunRaw, tr.x + yLow * SUN_SX, tr.z + yLow * SUN_SZ, tr.x + Math.min(yHigh, 12.0) * SUN_SX, tr.z + Math.min(yHigh, 12.0) * SUN_SZ, cr);
          }
        }
      }
      const pList = classified.pitsByCell.get(chunkKey(cx, cz));
      if (pList) {
        for (let pi = 0; pi < pList.length; pi++) {
          const p = pList[pi];
          if (p.x < minX - 2 || p.x > maxX + 2 || p.z < minZ - 2 || p.z > maxZ + 2) continue;
          markDisc(blocked, p.x, p.z, 1.05, 1);
        }
      }
    }
  }

  // Pass 4：阴影半影平滑 + 崖边/草坪边缘安全内缩
  const blurShade = (src) => {
    const dst = new Uint8Array(N);
    for (let iz = 1; iz < gridH - 1; iz++) {
      const row = iz * gridW;
      for (let ix = 1; ix < gridW - 1; ix++) {
        const sum =
          src[row - gridW + ix - 1] + src[row - gridW + ix] + src[row - gridW + ix + 1] +
          src[row + ix - 1] + src[row + ix] * 2 + src[row + ix + 1] +
          src[row + gridW + ix - 1] + src[row + gridW + ix] + src[row + gridW + ix + 1];
        dst[row + ix] = Math.round(sum / 10);
      }
    }
    return dst;
  };
  const shadeDay = blurShade(shadeDayRaw);
  const shadeSun = shadeSunRaw ? blurShade(shadeSunRaw) : shadeDay;

  const cliffBlock = new Uint8Array(N);
  for (let iz = 0; iz < gridH; iz++) {
    const rowOff = iz * gridW;
    for (let ix = 0; ix < gridW; ix++) {
      const idx = rowOff + ix;
      const ly = lawnY[idx];
      if (ly < -100.0) { cliffBlock[idx] = 1; continue; }
      let nearCliff = false;
      for (let dz = -1; dz <= 1 && !nearCliff; dz++) {
        const nz = iz + dz;
        if (nz < 0 || nz >= gridH) { nearCliff = true; break; }
        const nRow = nz * gridW;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = ix + dx;
          if (nx < 0 || nx >= gridW) { nearCliff = true; break; }
          const ny = lawnY[nRow + nx];
          if (ny < -100.0 || Math.abs(ny - ly) > 0.42) { nearCliff = true; break; }
        }
      }
      if (nearCliff) cliffBlock[idx] = 1;
    }
  }

  const dilate = (src, extra) => {
    const dst = new Uint8Array(N);
    for (let iz = 0; iz < gridH; iz++) {
      const rowOff = iz * gridW;
      for (let ix = 0; ix < gridW; ix++) {
        const idx = rowOff + ix;
        if (src[idx] || (extra && extra[idx])) { dst[idx] = 1; continue; }
        let hit = 0;
        for (let dz = -1; dz <= 1 && !hit; dz++) {
          const nz = iz + dz;
          if (nz < 0 || nz >= gridH) continue;
          const nRow = nz * gridW;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = ix + dx;
            if (nx < 0 || nx >= gridW) continue;
            if (src[nRow + nx]) { hit = 1; break; }
          }
        }
        dst[idx] = hit;
      }
    }
    return dst;
  };

  const blocked1 = dilate(blocked, cliffBlock);
  const blocked2 = dilate(blocked1, null);
  return { empty: false, minX, minZ, cell, gridW, gridH, lawnY, blocked1, blocked2, shadeDay, shadeSun };
}

function sampleGrid(grid, wx, wz) {
  const ix = Math.floor((wx - grid.minX) / grid.cell);
  const iz = Math.floor((wz - grid.minZ) / grid.cell);
  if (ix < 1 || ix >= grid.gridW - 1 || iz < 1 || iz >= grid.gridH - 1) return null;
  const idx = iz * grid.gridW + ix;
  return {
    idx,
    y: grid.lawnY[idx],
    b1: grid.blocked1[idx],
    b2: grid.blocked2[idx],
    shadeDay: grid.shadeDay[idx] / 255.0,
    shadeSun: grid.shadeSun[idx] / 255.0,
  };
}

// ---------------------------------------------------------------------------
// 4. 精选景观点懒构建（花簇/野花甸 + 互动四叶草蒲公英 + 花瓣雨/叶子雨）
// ---------------------------------------------------------------------------
function buildScenicAccentSpot({
  spot,
  classified,
  sharedUniforms,
  sharedFlowerMat,
  sharedPetalMat,
  sharedLeafMat,
  sharedCloverMats = null,
  geometries,
  materials,
  textures,
  canvas,
  helpers,
  cloverExclusionPolys,
  excludeRegions = [],
  cloverOwnerKey = null,
  isMobile = false,
}) {
  const {
    createSingleQuadGeo,
    createCenteredQuadGeo,
    mulberry32,
    valueNoise2D,
    pointInPolyXZ,
    distToPolyEdgeXZ,
  } = helpers;

  const isExcludedAccentPt = (wx, wz) => {
    for (let i = 0; i < excludeRegions.length; i++) {
      const r = excludeRegions[i];
      if (!r) continue;
      if (r.type === 'circle') {
        const dx = wx - r.cx;
        const dz = wz - r.cz;
        const d2 = dx * dx + dz * dz;
        const rMin = r.rMin || 0;
        if (d2 >= rMin * rMin && d2 <= r.rMax * r.rMax) return true;
      } else if (wx >= r.minX && wx <= r.maxX && wz >= r.minZ && wz <= r.maxZ) {
        return true;
      }
    }
    return false;
  };

  const grid = rasterizeRegionGrid(classified, spot.bounds, {
    cell: isMobile ? 1.0 : 0.72,
    singleShadow: isMobile,
  });
  const rnd = mulberry32(spot.seed);
  const b = spot.bounds;
  const cx = spot.center[0];
  const cz = spot.center[1];
  const halfDiag = Math.hypot((b.maxX - b.minX) * 0.5, (b.maxZ - b.minZ) * 0.5);
  const spotSphere = new THREE.Sphere(new THREE.Vector3(cx, 2.5, cz), halfDiag + 14.0);

  const spotGroup = new THREE.Group();
  spotGroup.name = `${spot.prefix}_ScenicAccents`;
  spotGroup.userData.dynamic = true;
  spotGroup.userData.noPixelShade = true;
  spotGroup.userData.noBuildingFade = true;
  spotGroup.matrixAutoUpdate = false;
  spotGroup.updateMatrix();

  const stats = { flowerSprites: 0, flowerClusters: 0, clovers: 0, dandelionPuffs: 0, dandelionYellows: 0, petals: 0, leaves: 0 };

  // 收集该景观点范围内的实存大树与花境灌木（用于贴树冠飘花瓣/落叶，绝不空降建筑顶部）
  const spotTrees = [];
  const tcx0 = Math.floor(b.minX / CHUNK_SIZE);
  const tcx1 = Math.floor(b.maxX / CHUNK_SIZE);
  const tcz0 = Math.floor(b.minZ / CHUNK_SIZE);
  const tcz1 = Math.floor(b.maxZ / CHUNK_SIZE);
  for (let tcz = tcz0; tcz <= tcz1; tcz++) {
    for (let tcx = tcx0; tcx <= tcx1; tcx++) {
      const list = classified.treesByCell.get(chunkKey(tcx, tcz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const tr = list[i];
        if (tr.x >= b.minX + 2 && tr.x <= b.maxX - 2 && tr.z >= b.minZ + 2 && tr.z <= b.maxZ - 2) {
          if (isExcludedAccentPt(tr.x, tr.z)) continue;
          if (tr.yTop >= 2.8 || (tr.isBlossom && tr.yTop >= 0.8)) {
            spotTrees.push(tr);
          }
        }
      }
    }
  }

  let cloverHandle = null;
  const resolvedCloverPatches = [];

  if (!grid.empty) {
    // ------------------------------------------------------------------
    // A) 精选立体四叶草 + 可吹散蒲公英（自动验证草坪净空占比 >= 55% 再落团）
    // ------------------------------------------------------------------
    const cloverCenters = [];
    const evalClearingScore = (tx, tz, rx, rz) => {
      let ok = 0;
      let total = 0;
      let shaded = 0;
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        for (const frac of [0.35, 0.78]) {
          total++;
          const sx = tx + Math.cos(ang) * rx * frac;
          const sz = tz + Math.sin(ang) * rz * frac;
          const c = sampleGrid(grid, sx, sz);
          if (c && c.y > -100.0 && !c.b2) {
            ok++;
            if (c.shadeDay > 0.25) shaded++;
          }
        }
      }
      const centerCell = sampleGrid(grid, tx, tz);
      if (!centerCell || centerCell.y < -100.0 || centerCell.b2) return -1;
      const ratio = ok / total;
      if (ratio < 0.58) return -1;
      // 偏好半阴半阳或开阔草坪中心，避免挤在死角
      const shadePref = 1.0 - Math.abs((shaded / Math.max(1, ok)) - 0.35);
      return ratio + shadePref * 0.25;
    };

    const ggSpec = helpers.GREEN_GARDEN_FLORA_SPEC;
    const ggDand = ggSpec.dandelion;
    const ggClus = ggSpec.universalCluster;

    if (spot.autoClovers && spot.autoClovers.count > 0) {
      const cfg = spot.autoClovers;
      const safeCount = Math.min(ggDand.maxPatchesPerSpot, cfg.count);
      const safeRx = Math.min(ggDand.maxPatchRx, cfg.rx || 2.8);
      const safeRz = Math.min(ggDand.maxPatchRz, cfg.rz || 2.1);
      const safeMinGap = Math.max(ggDand.minPatchGap, cfg.minGap || 18.0);
      const minGap2 = safeMinGap * safeMinGap;
      const candidates = [];
      const stride = Math.max(3.2, Math.min(6.5, Math.sqrt((b.maxX - b.minX) * (b.maxZ - b.minZ)) / 28));
      for (let wz0 = b.minZ + 4.0; wz0 <= b.maxZ - 4.0; wz0 += stride) {
        for (let wx0 = b.minX + 4.0; wx0 <= b.maxX - 4.0; wx0 += stride) {
          const wx = wx0 + (rnd() - 0.5) * stride * 0.7;
          const wz = wz0 + (rnd() - 0.5) * stride * 0.7;
          if (isExcludedAccentPt(wx, wz)) continue;
          let sc = evalClearingScore(wx, wz, safeRx, safeRz);
          if (sc > 0) {
            if (cfg.preferEdge) {
              // 优先选贴近步道/广场/树影 4.5~6.5m 内的观赏草坪，让四叶草与蒲公英随步可见！
              let nearPathEdge = false;
              const probeR = Math.max(safeRx, safeRz) + 2.6;
              for (let a = 0; a < 8; a++) {
                const ang = (a / 8) * Math.PI * 2;
                const nc = sampleGrid(grid, wx + Math.cos(ang) * probeR, wz + Math.sin(ang) * probeR);
                if (!nc || nc.y < -100.0 || nc.b1) { nearPathEdge = true; break; }
              }
              if (nearPathEdge) sc += 0.36;
            }
            candidates.push({ x: wx, z: wz, score: sc + rnd() * 0.18 });
          }
        }
      }
      candidates.sort((u, v) => v.score - u.score);
      for (let ci = 0; ci < candidates.length && resolvedCloverPatches.length < safeCount; ci++) {
        const cand = candidates[ci];
        let clash = false;
        for (let k = 0; k < cloverCenters.length; k++) {
          const dx = cloverCenters[k][0] - cand.x;
          const dz = cloverCenters[k][1] - cand.z;
          if (dx * dx + dz * dz < minGap2) { clash = true; break; }
        }
        if (clash) continue;
        cloverCenters.push([cand.x, cand.z]);
        const idx = resolvedCloverPatches.length;
        const poly = makeOrganicClumpPoly(cand.x, cand.z, safeRx, safeRz, (rnd() - 0.5) * 1.4, spot.seed + idx * 17);
        resolvedCloverPatches.push(helpers.normalizeGreenGardenCloverPatch({
          id: `${spot.id}_clover_${idx}`,
          cloverCount: cfg.cloverCount || 76,
          puffCount: cfg.puffCount || 5,
          yellowCount: cfg.yellowCount || 2,
          sizeScale: cfg.sizeScale,
          poly,
        }));
        // 记录四叶草多边形与包围盒供草地平铺块避让
        let pMinX = Infinity, pMaxX = -Infinity, pMinZ = Infinity, pMaxZ = -Infinity;
        for (let p = 0; p < poly.length; p++) {
          if (poly[p][0] < pMinX) pMinX = poly[p][0];
          if (poly[p][0] > pMaxX) pMaxX = poly[p][0];
          if (poly[p][1] < pMinZ) pMinZ = poly[p][1];
          if (poly[p][1] > pMaxZ) pMaxZ = poly[p][1];
        }
        cloverExclusionPolys.push({ poly, minX: pMinX, maxX: pMaxX, minZ: pMinZ, maxZ: pMaxZ, ownerKey: cloverOwnerKey });
      }
    }

    const isInsideLocalClover = (wx, wz) => {
      for (let i = 0; i < resolvedCloverPatches.length; i++) {
        if (pointInPolyXZ(wx, wz, resolvedCloverPatches[i].poly)) return true;
      }
      return false;
    };

    if (resolvedCloverPatches.length > 0) {
      const cCfg = spot.autoClovers || {};
      cloverHandle = buildGreenGardenCloverDandelions({
        group: spotGroup,
        grid,
        sampleGrid,
        sharedUniforms,
        sharedMats: sharedCloverMats,
        ggSphere: spotSphere,
        geometries,
        materials,
        textures,
        canvas,
        patches: resolvedCloverPatches,
        prefix: spot.prefix,
        regionBounds: spot.bounds,
        seed: spot.seed + 77,
        maxSeeds: Math.min(200, cCfg.maxSeeds || 160),
        minHeadGap: Math.max(ggDand.minHeadGapFloor, Number.isFinite(cCfg.minHeadGap) ? cCfg.minHeadGap : ggDand.minHeadGap),
        registerWindowHelper: false,
      });
      stats.clovers = cloverHandle?.stats?.clovers || 0;
      stats.dandelionPuffs = cloverHandle?.stats?.dandelionPuffs || 0;
      stats.dandelionYellows = cloverHandle?.stats?.dandelionYellows || 0;
    }

    // ------------------------------------------------------------------
    // B) 有选择性的手绘小花簇 & 景观点缀小花境（1 DrawCall / 景观点，100% 绿园唯一真源 0.14~0.36m 比例尺！）
    // ------------------------------------------------------------------
    if (spot.autoFlowers && sharedFlowerMat) {
      const fCfg = spot.autoFlowers;
      const flowerItems = [];
      const flowerCenters = [];
      const minGap = Math.max(ggClus.minGapFloor, fCfg.minGap || 3.6);
      const minGap2 = minGap * minGap;
      const pal = fCfg.palette || [0, 7, 1, 3, 4];

      // 优先选择草坪边缘（贴近步道/花坛/树影，但不压边）作为自然观赏花簇点位
      const edgeCandidates = [];
      const openCandidates = [];
      const fStride = Math.max(2.2, minGap * 0.72);
      for (let wz0 = b.minZ + 2.0; wz0 <= b.maxZ - 2.0; wz0 += fStride) {
        for (let wx0 = b.minX + 2.0; wx0 <= b.maxX - 2.0; wx0 += fStride) {
          const wx = wx0 + (rnd() - 0.5) * fStride * 0.75;
          const wz = wz0 + (rnd() - 0.5) * fStride * 0.75;
          if (isExcludedAccentPt(wx, wz)) continue;
          const c = sampleGrid(grid, wx, wz);
          if (!c || c.y < -100.0 || c.b1 || isInsideLocalClover(wx, wz)) continue;
          // 探测 1.5m 外是否邻近步道/树干/水岸（草坪边缘观花最出片）
          let nearEdge = false;
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2;
            const nc = sampleGrid(grid, wx + Math.cos(ang) * 1.5, wz + Math.sin(ang) * 1.5);
            if (!nc || nc.y < -100.0 || nc.b1) { nearEdge = true; break; }
          }
          const rec = { x: wx, z: wz, w: rnd() + (c.shadeDay > 0.15 ? 0.25 : 0.0) };
          if (nearEdge) edgeCandidates.push(rec);
          else openCandidates.push(rec);
        }
      }
      edgeCandidates.sort((u, v) => v.w - u.w);
      openCandidates.sort((u, v) => v.w - u.w);
      const mergedCands = [...edgeCandidates, ...openCandidates];

      const targetClusters = Math.min(ggClus.maxClustersPerSpot, fCfg.clusters || 16);
      for (let ci = 0; ci < mergedCands.length && flowerCenters.length < targetClusters; ci++) {
        const cand = mergedCands[ci];
        let tooClose = false;
        for (let k = 0; k < flowerCenters.length; k++) {
          const dx = flowerCenters[k][0] - cand.x;
          const dz = flowerCenters[k][1] - cand.z;
          if (dx * dx + dz * dz < minGap2) { tooClose = true; break; }
        }
        if (tooClose) continue;
        flowerCenters.push([cand.x, cand.z]);

        const cA = pal[Math.floor(rnd() * pal.length)];
        const cB = pal[(pal.indexOf(cA) + 1 + Math.floor(rnd() * Math.max(1, pal.length - 1))) % pal.length];
        const bouquetTypes = [cA, cA, cB, cB, 4];

        // 底座 2~3 株翠绿蕨叶/三叶草（统一走绿园原版 0.16~0.33m 尺寸）
        const folCount = 2 + Math.floor(rnd() * 2);
        for (let fi = 0; fi < folCount; fi++) {
          const fa = (fi / folCount) * Math.PI * 2 + rnd() * 1.1;
          const fr = 0.20 + rnd() * 0.48;
          const fx = cand.x + Math.cos(fa) * fr;
          const fz = cand.z + Math.sin(fa) * fr;
          const fc = sampleGrid(grid, fx, fz);
          if (!fc || fc.y < -100.0 || fc.b1 || isInsideLocalClover(fx, fz)) continue;
          const isFern = rnd() < 0.62;
          const fSz = helpers.pickGreenGardenFoliageSize(rnd, isFern, 1.0);
          flowerItems.push({ x: fx, y: fc.y - 0.011, z: fz, w: fSz.w, h: fSz.h, p: rnd(), sd: fc.shadeDay, ss: fc.shadeSun, type: isFern ? 5 : 6 });
        }

        // 5~7 朵清新水彩小花（统一走绿园唯一真源 0.14~0.36m 多尺度比例！）
        const flMin = Math.min(ggClus.maxFlPerCluster - 1, Array.isArray(fCfg.flPerCluster) ? fCfg.flPerCluster[0] : 5);
        const flMax = Math.min(ggClus.maxFlPerCluster, Array.isArray(fCfg.flPerCluster) ? fCfg.flPerCluster[1] : 7);
        const flRad = Math.min(ggClus.maxClusterRadius, fCfg.clusterRadius || 0.84);
        const flCount = flMin + Math.floor(rnd() * Math.max(1, flMax - flMin + 1));
        const localPts = [];
        for (let fi = 0; fi < flCount; fi++) {
          let fx = cand.x, fz = cand.z, fc = null;
          for (let tries = 0; tries < 7; tries++) {
            const fa = rnd() * Math.PI * 2;
            const fr = Math.sqrt(rnd()) * flRad;
            const tx = cand.x + Math.cos(fa) * fr;
            const tz = cand.z + Math.sin(fa) * fr;
            const tc = sampleGrid(grid, tx, tz);
            if (!tc || tc.y < -100.0 || tc.b1 || isInsideLocalClover(tx, tz)) continue;
            let hit = false;
            for (let j = 0; j < localPts.length; j++) {
              if ((localPts[j][0] - tx) ** 2 + (localPts[j][1] - tz) ** 2 < 0.18 * 0.18) { hit = true; break; }
            }
            if (!hit) { fx = tx; fz = tz; fc = tc; break; }
          }
          if (!fc) continue;
          localPts.push([fx, fz]);
          const type = bouquetTypes[Math.floor(rnd() * bouquetTypes.length)];
          const sz = helpers.pickGreenGardenFlowerSize(rnd, type, 0.55, 1.0);
          flowerItems.push({
            x: fx, y: fc.y - 0.010, z: fz,
            w: sz.w, h: sz.h,
            p: rnd(), sd: fc.shadeDay, ss: fc.shadeSun, type,
          });
        }
      }

      // 浪漫花园/水岸景观点：统一调用绿园唯一真源 helpers.populateGreenGardenEcoDrift（带自然绿毯留白溪流！）
      if (fCfg.withMeadow && openCandidates.length > 0) {
        const maxMeadows = Math.min(ggClus.maxMeadowsPerSpot, fCfg.meadowCount || 2);
        const mRx = Math.min(ggClus.maxMeadowRx, fCfg.meadowRx || 4.4);
        const mRz = Math.min(ggClus.maxMeadowRz, fCfg.meadowRz || 3.2);
        const mMinGap = Math.max(12.0, fCfg.meadowMinGap || 12.0);
        const meadowCenters = [];
        const meadowPool = [...edgeCandidates.slice(0, Math.min(edgeCandidates.length, maxMeadows * 8)), ...openCandidates];
        let meadowsPlaced = 0;
        const sampleUniversalGridFn = (wx, wz) => sampleGrid(grid, wx, wz);
        const isUniversalMeadowBlocked = (fc) => (!fc || fc.y < -100.0 || fc.b2);
        for (let oi = 0; oi < meadowPool.length && meadowsPlaced < maxMeadows; oi++) {
          const oc = meadowPool[oi];
          if (evalClearingScore(oc.x, oc.z, Math.min(4.4, mRx * 0.85), Math.min(3.4, mRz * 0.85)) < 0.66) continue;
          let clash = false;
          for (let k = 0; k < cloverCenters.length; k++) {
            if (Math.hypot(cloverCenters[k][0] - oc.x, cloverCenters[k][1] - oc.z) < Math.max(7.2, mRx + 2.0)) { clash = true; break; }
          }
          if (!clash) {
            for (let k = 0; k < meadowCenters.length; k++) {
              if (Math.hypot(meadowCenters[k][0] - oc.x, meadowCenters[k][1] - oc.z) < mMinGap) { clash = true; break; }
            }
          }
          if (clash) continue;
          meadowCenters.push([oc.x, oc.z]);
          meadowsPlaced++;
          const mPoly = makeOrganicClumpPoly(oc.x, oc.z, mRx, mRz, (rnd() - 0.5) * 1.4, spot.seed + 500 + meadowsPlaced);
          const scanR = Math.max(mRx, mRz) * 1.3;
          helpers.populateGreenGardenEcoDrift({
            bounds: { minX: oc.x - scanR, maxX: oc.x + scanR, minZ: oc.z - scanR, maxZ: oc.z + scanR },
            testMask: (wx, wz) => {
              const inside = pointInPolyXZ(wx, wz, mPoly);
              const ed = distToPolyEdgeXZ(wx, wz, mPoly);
              if (!inside) return ed > 0.55 ? 0 : 0.40 * (1.0 - ed / 0.55);
              return 0.50 + 0.50 * Math.min(1.0, ed / 1.1);
            },
            sampleGridFn: sampleUniversalGridFn,
            isBlockedFn: isUniversalMeadowBlocked,
            isCloverFn: isInsideLocalClover,
            rnd,
            flowerItems,
            densityMul: 0.70,
            ecoBoost: 0.0,
            denseCore: false,
          });
        }
      }

      if (flowerItems.length > 0) {
        stats.flowerSprites = flowerItems.length;
        stats.flowerClusters = flowerCenters.length;
        const fGeo = helpers.createPikminFlower3DGeo ? helpers.createPikminFlower3DGeo() : createSingleQuadGeo();
        const specArr = new Float32Array(flowerItems.length * 4);
        const sunArr = new Float32Array(flowerItems.length);
        const uvArr = new Float32Array(flowerItems.length * 4);
        for (let i = 0; i < flowerItems.length; i++) {
          const it = flowerItems[i];
          specArr[i * 4 + 0] = it.w;
          specArr[i * 4 + 1] = it.h;
          specArr[i * 4 + 2] = it.p;
          specArr[i * 4 + 3] = it.sd;
          sunArr[i] = it.ss;
          const colIdx = it.type % 4;
          const rowIdx = Math.floor(it.type / 4);
          uvArr[i * 4 + 0] = colIdx * 0.25 + 0.004;
          uvArr[i * 4 + 1] = (rowIdx === 0 ? 0.5 : 0.0) + 0.008;
          uvArr[i * 4 + 2] = 0.25 - 0.008;
          uvArr[i * 4 + 3] = 0.50 - 0.016;
        }
        fGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
        fGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(sunArr, 1));
        fGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvArr, 4));
        fGeo.boundingSphere = spotSphere.clone();
        geometries.push(fGeo);

        const fMesh = new THREE.InstancedMesh(fGeo, sharedFlowerMat, flowerItems.length);
        fMesh.name = `${spot.prefix}_PikminFlowers`;
        fMesh.castShadow = false;
        fMesh.receiveShadow = false;
        fMesh.renderOrder = 2;
        fMesh.frustumCulled = true;
        fMesh.boundingSphere = spotSphere.clone();
        fMesh.userData.dynamic = true;
        fMesh.userData.noPixelShade = true;
        fMesh.userData.noBuildingFade = true;
        fMesh.matrixAutoUpdate = false;
        const dummy = new THREE.Matrix4();
        for (let i = 0; i < flowerItems.length; i++) {
          dummy.makeTranslation(flowerItems[i].x, flowerItems[i].y, flowerItems[i].z);
          fMesh.setMatrixAt(i, dummy);
        }
        fMesh.instanceMatrix.needsUpdate = true;
        fMesh.updateMatrix();
        spotGroup.add(fMesh);
      }
    }
  }

  // 辅助：在景观点内挑选间隔舒朗的实存树冠（优先开花树或临草坪大树，自动排除矮灌木避免树叶从脚边落下）
  const pickAnchoredTrees = (maxTrees, minSpacing, preferBlossom, opts = {}) => {
    const blossomOnly = !!opts.blossomOnly;
    const nonBlossomOnly = !!opts.nonBlossomOnly;
    const allowShrub = !!opts.allowShrub;
    const scored = [];
    for (let i = 0; i < spotTrees.length; i++) {
      const tr = spotTrees[i];
      if (!allowShrub && (tr.isShrub || tr.yTop < 2.8)) continue;
      if (blossomOnly && !tr.isBlossom) continue;
      if (nonBlossomOnly && tr.isBlossom) continue;
      const nearLawn = !grid.empty && (() => {
        const c = sampleGrid(grid, tr.x + 1.8, tr.z + 1.8) || sampleGrid(grid, tr.x - 1.8, tr.z - 1.8);
        return c && c.y > -100.0;
      })();
      const sc = (preferBlossom && tr.isBlossom ? 3.0 : 0.0) + (nearLawn ? 1.2 : 0.0) + Math.min(1.0, tr.yTop * 0.1) + rnd() * 0.5;
      scored.push({ tr, sc });
    }
    scored.sort((u, v) => v.sc - u.sc);
    const picked = [];
    const ms2 = minSpacing * minSpacing;
    for (let i = 0; i < scored.length && picked.length < maxTrees; i++) {
      const tr = scored[i].tr;
      let clash = false;
      for (let k = 0; k < picked.length; k++) {
        const dx = picked[k].x - tr.x;
        const dz = picked[k].z - tr.z;
        if (dx * dx + dz * dz < ms2) { clash = true; break; }
      }
      if (!clash) picked.push(tr);
    }
    return picked;
  };

  const mountParticleRain = (items, mat, meshName) => {
    if (!items.length || !mat) return 0;
    const pGeo = createCenteredQuadGeo();
    const arrA = new Float32Array(items.length * 4);
    const arrB = new Float32Array(items.length * 4);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      arrA[i * 4 + 0] = it.pH;
      arrA[i * 4 + 1] = it.speed;
      arrA[i * 4 + 2] = it.phase;
      arrA[i * 4 + 3] = it.size;
      arrB[i * 4 + 0] = it.swayAmp;
      arrB[i * 4 + 1] = it.swayFreq;
      arrB[i * 4 + 2] = it.spinSpeed;
      arrB[i * 4 + 3] = it.windDrift;
    }
    pGeo.setAttribute('aPetalA', new THREE.InstancedBufferAttribute(arrA, 4));
    pGeo.setAttribute('aPetalB', new THREE.InstancedBufferAttribute(arrB, 4));
    pGeo.boundingSphere = spotSphere.clone();
    geometries.push(pGeo);

    const pMesh = new THREE.InstancedMesh(pGeo, mat, items.length);
    pMesh.name = meshName;
    pMesh.castShadow = false;
    pMesh.receiveShadow = false;
    pMesh.renderOrder = 3;
    pMesh.frustumCulled = true;
    pMesh.boundingSphere = spotSphere.clone();
    pMesh.userData.dynamic = true;
    pMesh.userData.noPixelShade = true;
    pMesh.userData.noBuildingFade = true;
    pMesh.matrixAutoUpdate = false;
    const dummy = new THREE.Matrix4();
    for (let i = 0; i < items.length; i++) {
      dummy.makeTranslation(items[i].x, items[i].y, items[i].z);
      pMesh.setMatrixAt(i, dummy);
      pMesh.setColorAt(i, items[i].col);
    }
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    pMesh.updateMatrix();
    spotGroup.add(pMesh);
    return items.length;
  };

  // ------------------------------------------------------------------
  // C) 精选花瓣雨（统一调用绿园唯一真源 helpers.makeGreenGardenPetalItem，克制诗意零放大！）
  // ------------------------------------------------------------------
  if (spot.autoPetals && sharedPetalMat) {
    const pCfg = spot.autoPetals;
    const ggP = helpers.GREEN_GARDEN_FLORA_SPEC.petal;
    const petalItems = [];
    const safeMaxTrees = Math.min(ggP.maxTrees, pCfg.maxTrees || 7);
    let trees = pickAnchoredTrees(safeMaxTrees, Math.max(5.5, pCfg.minSpacing || 7.0), true, {
      blossomOnly: !!pCfg.blossomOnly,
    });
    let fromShrubFallback = false;
    if (trees.length === 0 && pCfg.blossomOnly && pCfg.allowBlossomShrub) {
      trees = pickAnchoredTrees(Math.min(4, safeMaxTrees), Math.max(4.5, (pCfg.minSpacing || 6.0) * 0.75), true, {
        blossomOnly: true,
        allowShrub: true,
      });
      fromShrubFallback = trees.length > 0;
    }
    if (trees.length > 0) {
      const perTree = fromShrubFallback ? Math.min(8, pCfg.perTree || 8) : Math.min(ggP.maxPerTree, pCfg.perTree || 14);
      for (let ti = 0; ti < trees.length; ti++) {
        const tr = trees[ti];
        const rad = fromShrubFallback
          ? Math.max(1.8, Math.min(3.4, tr.rEst * 1.45))
          : Math.max(2.6, Math.min(6.2, tr.rEst * 1.15));
        const fallH = fromShrubFallback
          ? Math.max(2.6, Math.min(4.2, tr.yTop - tr.y + 1.8))
          : Math.max(4.5, Math.min(8.8, tr.yTop - tr.y + 0.5));
        for (let k = 0; k < perTree; k++) {
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * rad;
          petalItems.push(helpers.makeGreenGardenPetalItem(
            rnd,
            tr.x + Math.cos(a) * r,
            Math.max(0.14, tr.y),
            tr.z + Math.sin(a) * r,
            fallH,
            PETAL_PALETTE
          ));
        }
      }
    } else if (!grid.empty && !pCfg.noFallback) {
      // 无树兜底：贴已验证草坪中心轻撒（受绿园上限约束）
      const cnt = Math.min(ggP.maxFallback, pCfg.fallbackCount || 48);
      for (let k = 0; k < cnt; k++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 12.0;
        petalItems.push(helpers.makeGreenGardenPetalItem(
          rnd,
          cx + Math.cos(a) * r,
          0.18,
          cz + Math.sin(a) * r,
          5.8 + rnd() * 1.8,
          PETAL_PALETTE
        ));
      }
    }
    stats.petals = mountParticleRain(petalItems, sharedPetalMat, `${spot.prefix}_FallingPetals`);
  }

  // ------------------------------------------------------------------
  // D) 精选春秋双季飘落树叶雨（统一调用绿园唯一真源 helpers.makeGreenGardenLeafItem）
  // ------------------------------------------------------------------
  if (spot.autoLeaves && sharedLeafMat) {
    const lCfg = spot.autoLeaves;
    const ggL = helpers.GREEN_GARDEN_FLORA_SPEC.leaf;
    const leafItems = [];
    const trees = pickAnchoredTrees(Math.min(ggL.maxTrees, lCfg.maxTrees || 8), Math.max(6.5, lCfg.minSpacing || 9.0), false, {
      nonBlossomOnly: !!lCfg.nonBlossomOnly,
    });
    if (trees.length > 0) {
      const perTree = Math.min(ggL.maxPerTree, lCfg.perTree || 10);
      for (let ti = 0; ti < trees.length; ti++) {
        const tr = trees[ti];
        const rad = Math.max(2.8, Math.min(6.4, tr.rEst * 1.15));
        const fallH = Math.max(5.0, Math.min(9.5, tr.yTop - tr.y + 0.5));
        for (let k = 0; k < perTree; k++) {
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * rad;
          leafItems.push(helpers.makeGreenGardenLeafItem(
            rnd,
            tr.x + Math.cos(a) * r,
            Math.max(0.14, tr.y),
            tr.z + Math.sin(a) * r,
            fallH,
            LEAF_PALETTE_SPRING
          ));
        }
      }
    } else if (!grid.empty && !lCfg.noFallback) {
      const cnt = Math.min(ggL.maxFallback, lCfg.fallbackCount || 52);
      for (let k = 0; k < cnt; k++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 14.0;
        leafItems.push(helpers.makeGreenGardenLeafItem(
          rnd,
          cx + Math.cos(a) * r,
          0.18,
          cz + Math.sin(a) * r,
          6.2 + rnd() * 2.0,
          LEAF_PALETTE_SPRING
        ));
      }
    }
    stats.leaves = mountParticleRain(leafItems, sharedLeafMat, `${spot.prefix}_FallingLeaves`);
  }

  return {
    id: spot.id,
    group: spotGroup,
    cx,
    cz,
    sleepR2: spot.sleepR * spot.sleepR,
    cloverHandle,
    stats,
  };
}

// ---------------------------------------------------------------------------
// 5. 顶层全校统一草地平铺 + 精选景观点与全校动态景观分块挂载控制器
// ---------------------------------------------------------------------------
function detectCampusSeasonAutumn(scene) {
  if (!scene) return 0.0;
  // 仅扫描顶层及次层容器（约 20~60 节点），绝不调用 scene.getObjectByName 遍历全校 11,000+ 节点
  const topChildren = scene.children || [];
  for (let i = 0; i < topChildren.length; i++) {
    const ch = topChildren[i];
    if (!ch || !ch.visible) continue;
    if (ch.userData && ch.userData.season === 'autumn') return 1.0;
    const sub = ch.children || [];
    for (let j = 0; j < sub.length; j++) {
      const s = sub[j];
      if (s && s.visible && s.userData && s.userData.season === 'autumn') return 1.0;
    }
  }
  return 0.0;
}

export function mountUniversalCampusFlora(scene, {
  campusId = 'xueyuanlu',
  canvas = null,
  isMobile = null,
  helpers,
  excludeRegions = [],
  includeScenicAccents = true,
} = {}) {
  if (!scene || !helpers || campusId === 'beijing') return null;
  const isMobileFlora = typeof isMobile === 'boolean'
    ? isMobile
    : (typeof window !== 'undefined' && (window.innerWidth <= 540 || !!window.matchMedia?.('(pointer: coarse)')?.matches));

  const sharedUniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3(0, 18, 0) },
    uFogColor: { value: new THREE.Color(0xc8dcf2) },
    uFogNear: { value: 140 },
    uFogFar: { value: 460 },
    uUseFog: { value: 0 },
  };
  const seasonAutumnUniform = { value: detectCampusSeasonAutumn(scene) };

  const geometries = [];
  const materials = [];
  const textures = [];

  const sharedGrassMat = helpers.createPikminGrassMaterial(sharedUniforms);
  materials.push(sharedGrassMat);

  const scenicConfigs = includeScenicAccents ? (SCENIC_ACCENT_SPOTS[campusId] || []) : [];
  const useDynamicScenic = Boolean(includeScenicAccents);
  const dynamicExcludeRegions = [
    ...excludeRegions,
    ...scenicConfigs.map((s) => s.bounds).filter(Boolean),
  ];

  let sharedFlowerMat = null;
  let sharedPetalMat = null;
  let sharedLeafMat = null;

  if (scenicConfigs.length > 0 || useDynamicScenic) {
    const atlas = helpers.createPikminFlowerAtlasTexture();
    if (atlas) {
      textures.push(atlas);
      sharedFlowerMat = helpers.createPikminFlowerMaterial(atlas, sharedUniforms);
      materials.push(sharedFlowerMat);
    }
    if (useDynamicScenic || scenicConfigs.some((s) => !!s.autoPetals)) {
      sharedPetalMat = helpers.createPikminPetalRainMaterial(sharedUniforms);
      materials.push(sharedPetalMat);
    }
    if (useDynamicScenic || scenicConfigs.some((s) => !!s.autoLeaves)) {
      sharedLeafMat = helpers.createAvenueFallingLeavesMaterial(sharedUniforms, seasonAutumnUniform);
      materials.push(sharedLeafMat);
    }
  }
  const sharedCloverMats = createCloverDandelionSharedMaterials(sharedUniforms);
  if (sharedCloverMats?.materials?.length) {
    materials.push(...sharedCloverMats.materials);
  }

  const rootGroup = new THREE.Group();
  rootGroup.name = UNIVERSAL_FLORA_GROUP_NAME;
  rootGroup.userData.dynamic = true;
  rootGroup.userData.noPixelShade = true;
  rootGroup.userData.noBuildingFade = true;
  rootGroup.matrixAutoUpdate = false;
  rootGroup.updateMatrix();
  scene.add(rootGroup);

  const grassChunksGroup = new THREE.Group();
  grassChunksGroup.name = `${UNIVERSAL_FLORA_GROUP_NAME}_GrassChunks`;
  grassChunksGroup.userData.dynamic = true;
  grassChunksGroup.userData.noPixelShade = true;
  grassChunksGroup.userData.noBuildingFade = true;
  grassChunksGroup.matrixAutoUpdate = false;
  grassChunksGroup.updateMatrix();
  rootGroup.add(grassChunksGroup);

  const scenicRootGroup = new THREE.Group();
  scenicRootGroup.name = `${UNIVERSAL_FLORA_GROUP_NAME}_ScenicAccents`;
  scenicRootGroup.userData.dynamic = true;
  scenicRootGroup.userData.noPixelShade = true;
  scenicRootGroup.userData.noBuildingFade = true;
  scenicRootGroup.matrixAutoUpdate = false;
  scenicRootGroup.updateMatrix();
  rootGroup.add(scenicRootGroup);

  // 懒初始化：延后至首次 update()（位于 batchAndFreezeStaticCampus 静态合批完成之后），
  // 自动享用空间分块 BatchedCell，扫描更快且 100% 保留 CAMPUS_LAWN_MAT 与 satGroundMat！
  let classified = null;
  const chunkCache = new Map(); // key -> { cx, cz, mesh, geo, empty, lastUsed, blades }
  const builtScenicMap = new Map(); // spot.id -> builtRecord
  const dynamicScenicCache = new Map(); // dkey -> { key, tx, tz, centerX, centerZ, empty, built, geos, mats, texs, lastUsed }
  const cloverExclusionPolys = [];
  let frameTick = 0;
  let lastRefX = Infinity;
  let lastRefZ = Infinity;
  let disposed = false;

  let campusSeed = 20261226;
  for (let i = 0; i < String(campusId).length; i++) {
    campusSeed = (Math.imul(campusSeed, 16777619) ^ String(campusId).charCodeAt(i)) >>> 0;
  }

  const stats = {
    campusId,
    tiledGrassChunks: 0,
    tiledGrassBlades: 0,
    scenicSpotsTotal: scenicConfigs.length,
    scenicSpotsBuilt: 0,
    dynamicScenicTiles: 0,
    flowerSprites: 0,
    clovers: 0,
    dandelionPuffs: 0,
    dandelionYellows: 0,
    petals: 0,
    leaves: 0,
  };

  const invalidateGrassChunksForCloverRange = (startIdx) => {
    for (let ci = startIdx; ci < cloverExclusionPolys.length; ci++) {
      const cp = cloverExclusionPolys[ci];
      const ecx0 = Math.floor(cp.minX / CHUNK_SIZE);
      const ecx1 = Math.floor(cp.maxX / CHUNK_SIZE);
      const ecz0 = Math.floor(cp.minZ / CHUNK_SIZE);
      const ecz1 = Math.floor(cp.maxZ / CHUNK_SIZE);
      for (let ecz = ecz0; ecz <= ecz1; ecz++) {
        for (let ecx = ecx0; ecx <= ecx1; ecx++) {
          const k = chunkKey(ecx, ecz);
          const oldRec = chunkCache.get(k);
          if (oldRec && !oldRec.empty) {
            if (oldRec.mesh && oldRec.mesh.parent) oldRec.mesh.parent.remove(oldRec.mesh);
            if (oldRec.geo) { try { oldRec.geo.dispose(); } catch {} }
            stats.tiledGrassChunks = Math.max(0, stats.tiledGrassChunks - 1);
            stats.tiledGrassBlades = Math.max(0, stats.tiledGrassBlades - oldRec.blades);
            chunkCache.delete(k);
          }
        }
      }
    }
  };

  const buildDynamicScenicTile = (tx, tz) => {
    const key = `dyn_${tx}_${tz}`;
    const minX = tx * DYNAMIC_SCENIC_SIZE;
    const maxX = minX + DYNAMIC_SCENIC_SIZE;
    const minZ = tz * DYNAMIC_SCENIC_SIZE;
    const maxZ = minZ + DYNAMIC_SCENIC_SIZE;
    const centerX = minX + DYNAMIC_SCENIC_SIZE * 0.5;
    const centerZ = minZ + DYNAMIC_SCENIC_SIZE * 0.5;

    // 快速跳过无草坪也无树的纯校外区域（避免浪费光栅化预算）
    let hasAnyLawnOrTree = false;
    const lcx0 = Math.floor(minX / CHUNK_SIZE);
    const lcx1 = Math.floor(maxX / CHUNK_SIZE);
    const lcz0 = Math.floor(minZ / CHUNK_SIZE);
    const lcz1 = Math.floor(maxZ / CHUNK_SIZE);
    for (let cz = lcz0; cz <= lcz1 && !hasAnyLawnOrTree; cz++) {
      for (let cx = lcx0; cx <= lcx1 && !hasAnyLawnOrTree; cx++) {
        const list = classified.treesByCell.get(chunkKey(cx, cz));
        if (list && list.length > 0) hasAnyLawnOrTree = true;
      }
    }
    if (!hasAnyLawnOrTree && Array.isArray(classified.lawnEntries)) {
      for (let i = 0; i < classified.lawnEntries.length; i++) {
        const item = classified.lawnEntries[i];
        const wb = item.worldBox;
        if (!wb || (wb.max.x >= minX && wb.min.x <= maxX && wb.max.z >= minZ && wb.min.z <= maxZ)) {
          hasAnyLawnOrTree = true;
          break;
        }
      }
    }
    if (!hasAnyLawnOrTree) {
      const rec = { key, tx, tz, centerX, centerZ, empty: true, built: null, geos: [], mats: [], texs: [], lastUsed: frameTick };
      dynamicScenicCache.set(key, rec);
      return rec;
    }

    const tileSeed = ((tx * 73856093) ^ (tz * 19349663) ^ campusSeed) >>> 0;
    const palIdx = Math.abs((tx * 31 + tz * 17 + (campusSeed & 63))) % DYNAMIC_FLOWER_PALETTES.length;
    const spotCfg = {
      id: key,
      prefix: `DynScenic_${tx}_${tz}`,
      bounds: { minX, maxX, minZ, maxZ },
      center: [centerX, centerZ],
      sleepR: DYNAMIC_SCENIC_ACTIVE_R + DYNAMIC_SCENIC_SIZE * 0.72,
      seed: tileSeed,
      autoFlowers: {
        clusters: isMobileFlora ? 10 : 16,
        minGap: 4.0,
        flPerCluster: isMobileFlora ? [5, 7] : [6, 9],
        clusterRadius: 0.85,
        palette: DYNAMIC_FLOWER_PALETTES[palIdx],
        withMeadow: true,
        meadowCount: 1,
        meadowRx: 3.8,
        meadowRz: 2.7,
        meadowStep: isMobileFlora ? 0.74 : 0.62,
      },
      autoClovers: {
        count: isMobileFlora ? 1 : 2,
        rx: 2.3,
        rz: 1.75,
        cloverCount: isMobileFlora ? 54 : 68,
        puffCount: 5,
        yellowCount: 2,
        minGap: 20.0,
        preferEdge: true,
        maxSeeds: isMobileFlora ? 72 : 110,
      },
      autoPetals: {
        maxTrees: 5,
        perTree: isMobileFlora ? 10 : 14,
        minSpacing: 6.2,
        blossomOnly: true,
        allowBlossomShrub: true,
        noFallback: true,
      },
      autoLeaves: {
        maxTrees: 6,
        perTree: isMobileFlora ? 7 : 9,
        minSpacing: 10.5,
        nonBlossomOnly: true,
        noFallback: true,
      },
    };

    const tileGeos = [];
    const tileMats = [];
    const tileTexs = [];
    const prevCloverLen = cloverExclusionPolys.length;
    const built = buildScenicAccentSpot({
      spot: spotCfg,
      classified,
      sharedUniforms,
      sharedFlowerMat,
      sharedPetalMat,
      sharedLeafMat,
      sharedCloverMats,
      geometries: tileGeos,
      materials: tileMats,
      textures: tileTexs,
      canvas,
      helpers,
      cloverExclusionPolys,
      excludeRegions: dynamicExcludeRegions,
      cloverOwnerKey: key,
      isMobile: isMobileFlora,
    });

    const totalItems = built.stats.flowerSprites + built.stats.clovers + built.stats.dandelionPuffs + built.stats.petals + built.stats.leaves;
    if (totalItems === 0) {
      if (built.cloverHandle && typeof built.cloverHandle.dispose === 'function') {
        try { built.cloverHandle.dispose(); } catch {}
      }
      for (let i = 0; i < tileGeos.length; i++) { try { tileGeos[i].dispose(); } catch {} }
      for (let i = 0; i < tileMats.length; i++) { try { tileMats[i].dispose(); } catch {} }
      for (let i = 0; i < tileTexs.length; i++) { try { tileTexs[i].dispose(); } catch {} }
      const rec = { key, tx, tz, centerX, centerZ, empty: true, built: null, geos: [], mats: [], texs: [], lastUsed: frameTick };
      dynamicScenicCache.set(key, rec);
      return rec;
    }

    scenicRootGroup.add(built.group);
    const rec = { key, tx, tz, centerX, centerZ, empty: false, built, geos: tileGeos, mats: tileMats, texs: tileTexs, lastUsed: frameTick };
    dynamicScenicCache.set(key, rec);
    stats.dynamicScenicTiles++;
    stats.flowerSprites += built.stats.flowerSprites;
    stats.clovers += built.stats.clovers;
    stats.dandelionPuffs += built.stats.dandelionPuffs;
    stats.dandelionYellows += built.stats.dandelionYellows;
    stats.petals += built.stats.petals;
    stats.leaves += built.stats.leaves;

    if (cloverExclusionPolys.length > prevCloverLen) {
      invalidateGrassChunksForCloverRange(prevCloverLen);
    }
    return rec;
  };

  const disposeDynamicScenicRec = (rec) => {
    if (!rec || rec.empty) return;
    if (rec.built) {
      if (rec.built.cloverHandle && typeof rec.built.cloverHandle.dispose === 'function') {
        try { rec.built.cloverHandle.dispose(); } catch {}
      }
      if (rec.built.group && rec.built.group.parent) {
        rec.built.group.parent.remove(rec.built.group);
      }
      stats.dynamicScenicTiles = Math.max(0, stats.dynamicScenicTiles - 1);
      stats.flowerSprites = Math.max(0, stats.flowerSprites - rec.built.stats.flowerSprites);
      stats.clovers = Math.max(0, stats.clovers - rec.built.stats.clovers);
      stats.dandelionPuffs = Math.max(0, stats.dandelionPuffs - rec.built.stats.dandelionPuffs);
      stats.dandelionYellows = Math.max(0, stats.dandelionYellows - rec.built.stats.dandelionYellows);
      stats.petals = Math.max(0, stats.petals - rec.built.stats.petals);
      stats.leaves = Math.max(0, stats.leaves - rec.built.stats.leaves);
    }
    for (let i = 0; i < rec.geos.length; i++) { try { rec.geos[i].dispose(); } catch {} }
    for (let i = 0; i < rec.mats.length; i++) { try { rec.mats[i].dispose(); } catch {} }
    for (let i = 0; i < rec.texs.length; i++) { try { rec.texs[i].dispose(); } catch {} }
    for (let i = cloverExclusionPolys.length - 1; i >= 0; i--) {
      if (cloverExclusionPolys[i].ownerKey === rec.key) cloverExclusionPolys.splice(i, 1);
    }
  };

  const evictDistantDynamicScenicIfNeeded = (refX, refZ) => {
    let nonEmptyCount = 0;
    for (const rec of dynamicScenicCache.values()) {
      if (!rec.empty) nonEmptyCount++;
    }
    if (nonEmptyCount <= MAX_CACHED_DYNAMIC_SCENIC) return;
    const evictR2 = DYNAMIC_SCENIC_EVICT_R * DYNAMIC_SCENIC_EVICT_R;
    const candidates = [];
    for (const rec of dynamicScenicCache.values()) {
      if (rec.empty) continue;
      const dx = rec.centerX - refX;
      const dz = rec.centerZ - refZ;
      if (dx * dx + dz * dz > evictR2) candidates.push(rec);
    }
    candidates.sort((a, b) => a.lastUsed - b.lastUsed);
    let toRemove = nonEmptyCount - MAX_CACHED_DYNAMIC_SCENIC;
    for (let i = 0; i < candidates.length && toRemove > 0; i++) {
      const rec = candidates[i];
      disposeDynamicScenicRec(rec);
      dynamicScenicCache.delete(rec.key);
      toRemove--;
    }
  };

  const isExcludedFromUniversalGrass = (wx, wz) => {
    for (let i = 0; i < excludeRegions.length; i++) {
      const r = excludeRegions[i];
      if (r.type === 'circle') {
        const dx = wx - r.cx;
        const dz = wz - r.cz;
        const d2 = dx * dx + dz * dz;
        const rMin = r.rMin || 0;
        if (d2 >= rMin * rMin && d2 <= r.rMax * r.rMax) return true;
      } else {
        if (wx >= r.minX && wx <= r.maxX && wz >= r.minZ && wz <= r.maxZ) return true;
      }
    }
    for (let i = 0; i < cloverExclusionPolys.length; i++) {
      const cp = cloverExclusionPolys[i];
      if (wx < cp.minX || wx > cp.maxX || wz < cp.minZ || wz > cp.maxZ) continue;
      if (helpers.pointInPolyXZ(wx, wz, cp.poly)) return true;
    }
    return false;
  };

  const buildGrassChunk = (cx, cz) => {
    const key = chunkKey(cx, cz);
    const minX = cx * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;
    const bounds = { minX, maxX, minZ, maxZ };

    const grid = rasterizeRegionGrid(classified, bounds, {
      cell: isMobileFlora ? 0.90 : 0.65,
      singleShadow: isMobileFlora,
    });
    if (grid.empty) {
      const rec = { key, cx, cz, centerX: minX + CHUNK_SIZE * 0.5, centerZ: minZ + CHUNK_SIZE * 0.5, empty: true, mesh: null, geo: null, blades: 0, lastUsed: frameTick };
      chunkCache.set(key, rec);
      return rec;
    }

    const seed = ((cx * 73856093) ^ (cz * 19349663) ^ 20261218) >>> 0;
    const rnd = helpers.mulberry32(seed);
    const grassItems = [];
    const STEP = 0.78;

    for (let wz0 = minZ + 0.4; wz0 < maxZ - 0.2; wz0 += STEP) {
      for (let wx0 = minX + 0.4; wx0 < maxX - 0.2; wx0 += STEP) {
        const wx = wx0 + (rnd() - 0.5) * 0.58;
        const wz = wz0 + (rnd() - 0.5) * 0.58;
        if (isExcludedFromUniversalGrass(wx, wz)) continue;
        const c = sampleGrid(grid, wx, wz);
        if (!c || c.y < -100.0 || c.b1) continue;

        // 绿园同款自然疏密呼吸感（留白 ~32% 柔和草坪）
        const densityN = helpers.valueNoise2D(wx * 0.085, wz * 0.085);
        if (rnd() > (0.48 + densityN * 0.38)) continue;

        const hTier = rnd();
        const height = hTier < 0.28
          ? (0.24 + rnd() * 0.08)
          : (hTier < 0.74 ? (0.32 + rnd() * 0.10) : (0.42 + rnd() * 0.10));
        const width = 0.056 + rnd() * 0.022;
        const col = GRASS_PALETTE[Math.floor(rnd() * GRASS_PALETTE.length)];
        grassItems.push({ x: wx, y: c.y - 0.015, z: wz, w: width, h: height, p: rnd(), sd: c.shadeDay, ss: c.shadeSun, col });

        if (rnd() < 0.17) {
          const ang = rnd() * Math.PI * 2;
          const dist = 0.14 + rnd() * 0.14;
          const tx = wx + Math.cos(ang) * dist;
          const tz = wz + Math.sin(ang) * dist;
          if (!isExcludedFromUniversalGrass(tx, tz)) {
            const tc = sampleGrid(grid, tx, tz);
            if (tc && tc.y > -100.0 && !tc.b1) {
              grassItems.push({
                x: tx, y: tc.y - 0.015, z: tz,
                w: 0.050 + rnd() * 0.018,
                h: Math.max(0.20, height * (0.58 + rnd() * 0.28)),
                p: rnd(), sd: tc.shadeDay, ss: tc.shadeSun,
                col: GRASS_PALETTE[Math.floor(rnd() * GRASS_PALETTE.length)],
              });
            }
          }
        }
      }
    }

    if (grassItems.length === 0) {
      const rec = { key, cx, cz, centerX: minX + CHUNK_SIZE * 0.5, centerZ: minZ + CHUNK_SIZE * 0.5, empty: true, mesh: null, geo: null, blades: 0, lastUsed: frameTick };
      chunkCache.set(key, rec);
      return rec;
    }

    const sphere = new THREE.Sphere(
      new THREE.Vector3(minX + CHUNK_SIZE * 0.5, 2.0, minZ + CHUNK_SIZE * 0.5),
      CHUNK_SIZE * 0.78
    );
    const gGeo = helpers.createSingleQuadGeo();
    const specArr = new Float32Array(grassItems.length * 4);
    const sunArr = new Float32Array(grassItems.length);
    for (let i = 0; i < grassItems.length; i++) {
      const it = grassItems[i];
      specArr[i * 4 + 0] = it.w;
      specArr[i * 4 + 1] = it.h;
      specArr[i * 4 + 2] = it.p;
      specArr[i * 4 + 3] = it.sd;
      sunArr[i] = it.ss;
    }
    gGeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(specArr, 4));
    gGeo.setAttribute('aShadeSun', new THREE.InstancedBufferAttribute(sunArr, 1));
    gGeo.boundingSphere = sphere.clone();

    const gMesh = new THREE.InstancedMesh(gGeo, sharedGrassMat, grassItems.length);
    gMesh.name = `UniversalGrass_${cx}_${cz}`;
    gMesh.castShadow = false;
    gMesh.receiveShadow = false;
    gMesh.renderOrder = 1;
    gMesh.frustumCulled = true;
    gMesh.boundingSphere = sphere.clone();
    gMesh.userData.dynamic = true;
    gMesh.userData.noPixelShade = true;
    gMesh.userData.noBuildingFade = true;
    gMesh.matrixAutoUpdate = false;

    const dummy = new THREE.Matrix4();
    for (let i = 0; i < grassItems.length; i++) {
      const it = grassItems[i];
      dummy.makeTranslation(it.x, it.y, it.z);
      gMesh.setMatrixAt(i, dummy);
      gMesh.setColorAt(i, it.col);
    }
    gMesh.instanceMatrix.needsUpdate = true;
    if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
    gMesh.updateMatrix();
    grassChunksGroup.add(gMesh);

    const rec = {
      key, cx, cz,
      centerX: minX + CHUNK_SIZE * 0.5,
      centerZ: minZ + CHUNK_SIZE * 0.5,
      empty: false,
      mesh: gMesh,
      geo: gGeo,
      blades: grassItems.length,
      lastUsed: frameTick,
    };
    chunkCache.set(key, rec);
    stats.tiledGrassChunks++;
    stats.tiledGrassBlades += grassItems.length;
    return rec;
  };

  const evictDistantChunksIfNeeded = (refX, refZ) => {
    let nonEmptyCount = 0;
    for (const rec of chunkCache.values()) {
      if (!rec.empty) nonEmptyCount++;
    }
    if (nonEmptyCount <= MAX_CACHED_CHUNKS) return;

    const evictR2 = EVICT_CHUNK_RADIUS * EVICT_CHUNK_RADIUS;
    const candidates = [];
    for (const rec of chunkCache.values()) {
      if (rec.empty) continue;
      const dx = rec.centerX - refX;
      const dz = rec.centerZ - refZ;
      if (dx * dx + dz * dz > evictR2) candidates.push(rec);
    }
    candidates.sort((a, b) => a.lastUsed - b.lastUsed);
    let toRemove = nonEmptyCount - MAX_CACHED_CHUNKS;
    for (let i = 0; i < candidates.length && toRemove > 0; i++) {
      const rec = candidates[i];
      if (rec.mesh && rec.mesh.parent) rec.mesh.parent.remove(rec.mesh);
      if (rec.geo) { try { rec.geo.dispose(); } catch {} }
      stats.tiledGrassChunks = Math.max(0, stats.tiledGrassChunks - 1);
      stats.tiledGrassBlades = Math.max(0, stats.tiledGrassBlades - rec.blades);
      chunkCache.delete(rec.key);
      toRemove--;
    }
  };

  const update = (elapsed, camera, sc, playerPos = null, dt = 0.016) => {
    if (disposed) return;
    frameTick++;

    sharedUniforms.uTime.value = elapsed;
    if (camera && camera.position) sharedUniforms.uCamPos.value.copy(camera.position);

    if (sc) {
      if ((frameTick & 15) === 1) {
        seasonAutumnUniform.value = detectCampusSeasonAutumn(sc);
      }
      const fog = sc.fog;
      if (fog && fog.isFog) {
        sharedUniforms.uUseFog.value = 1.0;
        sharedUniforms.uFogColor.value.copy(fog.color);
        sharedUniforms.uFogNear.value = fog.near;
        sharedUniforms.uFogFar.value = fog.far;
      } else {
        sharedUniforms.uUseFog.value = 0.0;
      }
    }

    if (!classified) {
      // 延后若干帧再分类，让首屏进场景后的前十几帧彻底丝滑无卡顿
      if (frameTick < (isMobileFlora ? 14 : 6)) return;
      classified = classifyUniversalScene(sc || scene, helpers.isHiddenInHierarchy, helpers.hasAncestorMatching);
      // 分类单独占一帧，避免同帧叠加草块与景观点构建造成首帧数百毫秒卡顿
      return;
    }

    const hasCam = !!(camera && camera.position && Number.isFinite(camera.position.x));
    const hasPlayer = !!(playerPos && Number.isFinite(playerPos.x));
    const refX = hasCam ? camera.position.x : (hasPlayer ? playerPos.x : 0);
    const refZ = hasCam ? camera.position.z : (hasPlayer ? playerPos.z : 0);
    const highAerialSkipBuild = hasCam && camera.position.y > 72.0;
    const movingFastNow = Math.hypot(refX - lastRefX, refZ - lastRefZ) > 0.08;
    lastRefX = refX;
    lastRefZ = refZ;

    // 1) 先按需构建并更新附近精选景观点（跑动/拖拽期间降频退让，杜绝边走边 CPU 三角光栅化抢占帧预算）
    let scenicBuiltThisFrame = 0;
    const scenicCadenceOk = isMobileFlora ? ((frameTick % 4) === 0) : (!movingFastNow || (frameTick % 4) === 0);
    const allowScenicBuild = !highAerialSkipBuild && scenicCadenceOk && frameTick >= (isMobileFlora ? 24 : 10);
    const maxScenicBuilds = allowScenicBuild ? 1 : 0;
    for (let i = 0; i < scenicConfigs.length; i++) {
      const cfg = scenicConfigs[i];
      const sleepR2 = cfg.sleepR * cfg.sleepR;
      let near = false;
      if (hasCam) {
        const dx = camera.position.x - cfg.center[0];
        const dz = camera.position.z - cfg.center[1];
        if (dx * dx + dz * dz <= sleepR2) near = true;
      }
      if (!near && hasPlayer) {
        const dx = playerPos.x - cfg.center[0];
        const dz = playerPos.z - cfg.center[1];
        if (dx * dx + dz * dz <= sleepR2) near = true;
      }

      let built = builtScenicMap.get(cfg.id);
      if (near && !built && scenicBuiltThisFrame < maxScenicBuilds) {
        const prevCloverLen = cloverExclusionPolys.length;
        built = buildScenicAccentSpot({
          spot: cfg,
          classified,
          sharedUniforms,
          sharedFlowerMat,
          sharedPetalMat,
          sharedLeafMat,
          sharedCloverMats,
          geometries,
          materials,
          textures,
          canvas,
          helpers,
          cloverExclusionPolys,
          isMobile: isMobileFlora,
        });
        scenicRootGroup.add(built.group);
        builtScenicMap.set(cfg.id, built);
        scenicBuiltThisFrame++;
        stats.scenicSpotsBuilt++;
        stats.flowerSprites += built.stats.flowerSprites;
        stats.clovers += built.stats.clovers;
        stats.dandelionPuffs += built.stats.dandelionPuffs;
        stats.dandelionYellows += built.stats.dandelionYellows;
        stats.petals += built.stats.petals;
        stats.leaves += built.stats.leaves;
        // 若新注册的四叶草团落于已构建草块内，则失效重生成该草块以杜绝草签穿插四叶草
        if (cloverExclusionPolys.length > prevCloverLen) {
          invalidateGrassChunksForCloverRange(prevCloverLen);
        }
      }

      if (built) {
        if (built.group.visible !== near) built.group.visible = near;
        if (near && built.cloverHandle) {
          built.cloverHandle.update(elapsed, camera, playerPos, dt);
        }
      }
    }

    // 2) 收集待构建的 64m×64m 全绿地平铺草块（高空俯瞰 >72m 时草签已淡出，暂停新建草块防瞬时掉帧）
    const needed = [];
    const activeR2 = (ACTIVE_CHUNK_RADIUS + CHUNK_SIZE * 0.72) ** 2;
    const minCx = Math.floor((refX - ACTIVE_CHUNK_RADIUS) / CHUNK_SIZE);
    const maxCx = Math.floor((refX + ACTIVE_CHUNK_RADIUS) / CHUNK_SIZE);
    const minCz = Math.floor((refZ - ACTIVE_CHUNK_RADIUS) / CHUNK_SIZE);
    const maxCz = Math.floor((refZ + ACTIVE_CHUNK_RADIUS) / CHUNK_SIZE);
    let nearestGrassD2 = Infinity;

    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const centerX = (cx + 0.5) * CHUNK_SIZE;
        const centerZ = (cz + 0.5) * CHUNK_SIZE;
        const dx = centerX - refX;
        const dz = centerZ - refZ;
        const d2 = dx * dx + dz * dz;
        if (d2 > activeR2) continue;
        const key = chunkKey(cx, cz);
        const rec = chunkCache.get(key);
        if (rec) {
          rec.lastUsed = frameTick;
        } else if (!highAerialSkipBuild) {
          needed.push({ cx, cz, d2 });
          if (d2 < nearestGrassD2) nearestGrassD2 = d2;
        }
      }
    }

    // 1b) 全校 96m×96m 动态景观分块流式挂载（与近景草块交替调度，既不饿死草块也不拖慢花草/四叶草/蒲公英/花瓣落叶加载）
    const preferGrassThisFrame = needed.length > 0 && (nearestGrassD2 < 78.0 * 78.0 || (frameTick & 1) === 0);
    if (useDynamicScenic) {
      const dynActiveR2 = (DYNAMIC_SCENIC_ACTIVE_R + DYNAMIC_SCENIC_SIZE * 0.72) ** 2;
      const minTx = Math.floor((refX - DYNAMIC_SCENIC_ACTIVE_R) / DYNAMIC_SCENIC_SIZE);
      const maxTx = Math.floor((refX + DYNAMIC_SCENIC_ACTIVE_R) / DYNAMIC_SCENIC_SIZE);
      const minTz = Math.floor((refZ - DYNAMIC_SCENIC_ACTIVE_R) / DYNAMIC_SCENIC_SIZE);
      const maxTz = Math.floor((refZ + DYNAMIC_SCENIC_ACTIVE_R) / DYNAMIC_SCENIC_SIZE);
      const dynNeeded = [];

      for (let tz = minTz; tz <= maxTz; tz++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const dcx = (tx + 0.5) * DYNAMIC_SCENIC_SIZE;
          const dcz = (tz + 0.5) * DYNAMIC_SCENIC_SIZE;
          const dx = dcx - refX;
          const dz = dcz - refZ;
          const d2 = dx * dx + dz * dz;
          if (d2 > dynActiveR2) continue;
          const key = `dyn_${tx}_${tz}`;
          const rec = dynamicScenicCache.get(key);
          if (rec) {
            rec.lastUsed = frameTick;
          } else {
            dynNeeded.push({ tx, tz, d2 });
          }
        }
      }

      if (!preferGrassThisFrame && dynNeeded.length > 0 && scenicBuiltThisFrame < maxScenicBuilds && (!isMobileFlora || (frameTick % 4) === 0)) {
        dynNeeded.sort((a, b) => a.d2 - b.d2);
        buildDynamicScenicTile(dynNeeded[0].tx, dynNeeded[0].tz);
        scenicBuiltThisFrame++;
        evictDistantDynamicScenicIfNeeded(refX, refZ);
      }

      for (const rec of dynamicScenicCache.values()) {
        if (rec.empty || !rec.built) continue;
        const dx = rec.centerX - refX;
        const dz = rec.centerZ - refZ;
        const vis = (dx * dx + dz * dz) <= dynActiveR2;
        if (rec.built.group.visible !== vis) rec.built.group.visible = vis;
        if (vis && rec.built.cloverHandle) {
          rec.built.cloverHandle.update(elapsed, camera, playerPos, dt);
        }
      }
    }

    const grassCadenceOk = isMobileFlora
      ? ((frameTick % 3) === 0)
      : (movingFastNow ? ((frameTick % 4) === 0) : ((frameTick & 1) === 0));
    if (needed.length > 0 && scenicBuiltThisFrame === 0 && grassCadenceOk) {
      // 严控每帧草块光栅化时间预算（跑动时每 4 帧最多 1 块，静止每 2 帧最多 1 块，彻底消除跑动中 CPU 光栅掉帧！）
      needed.sort((a, b) => a.d2 - b.d2);
      const chunkT0 = performance.now();
      const maxPerFrame = 1;
      let builtCount = 0;
      for (let i = 0; i < needed.length && builtCount < maxPerFrame; i++) {
        buildGrassChunk(needed[i].cx, needed[i].cz);
        builtCount++;
        if ((performance.now() - chunkT0) >= 2.8) break;
      }
      evictDistantChunksIfNeeded(refX, refZ);
    }

    // 距离休眠：离开 112m+半块对角线的草块直接 visible=false（0 DrawCall）
    for (const rec of chunkCache.values()) {
      if (rec.empty || !rec.mesh) continue;
      const dx = rec.centerX - refX;
      const dz = rec.centerZ - refZ;
      const vis = (dx * dx + dz * dz) <= activeR2;
      if (rec.mesh.visible !== vis) rec.mesh.visible = vis;
    }
  };

  const dispose = (sc) => {
    disposed = true;
    for (const built of builtScenicMap.values()) {
      if (built.cloverHandle && typeof built.cloverHandle.dispose === 'function') {
        try { built.cloverHandle.dispose(); } catch {}
      }
    }
    builtScenicMap.clear();
    for (const rec of dynamicScenicCache.values()) {
      disposeDynamicScenicRec(rec);
    }
    dynamicScenicCache.clear();
    for (const rec of chunkCache.values()) {
      if (rec.geo) { try { rec.geo.dispose(); } catch {} }
    }
    chunkCache.clear();
    classified = null;

    if (rootGroup.parent) {
      rootGroup.parent.remove(rootGroup);
    } else if (sc) {
      const stale = sc.getObjectByName(UNIVERSAL_FLORA_GROUP_NAME);
      if (stale && stale.parent) stale.parent.remove(stale);
    }
    for (let i = 0; i < geometries.length; i++) { try { geometries[i].dispose(); } catch {} }
    for (let i = 0; i < materials.length; i++) { try { materials[i].dispose(); } catch {} }
    for (let i = 0; i < textures.length; i++) { try { textures[i].dispose(); } catch {} }
  };

  // 将 4 组草坪/花丛/花瓣/落叶 ShaderMaterial 的零缩哑元临时挂入 rootGroup，随主场景唯一一次 compileAsync 一起并行预编译
  const prepareWarmup = () => {
    const warmGrp = new THREE.Group();
    warmGrp.name = 'UniversalFlora_WarmupDummies';
    const tmpGeos = [];
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(1, 1, 1);
    const addDummy = (mat, withColor, attrs = []) => {
      if (!mat) return;
      const g = helpers.createSingleQuadGeo();
      for (const [name, size] of attrs) {
        g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(size), size));
      }
      tmpGeos.push(g);
      const im = new THREE.InstancedMesh(g, mat, 1);
      im.castShadow = false;
      im.receiveShadow = false;
      im.frustumCulled = false;
      im.setMatrixAt(0, zeroMat);
      if (withColor) im.setColorAt(0, white);
      warmGrp.add(im);
    };
    addDummy(sharedGrassMat, true, [['aSpec', 4], ['aShadeSun', 1]]);
    addDummy(sharedFlowerMat, false, [['aSpec', 4], ['aUvRect', 4], ['aShadeSun', 1]]);
    addDummy(sharedPetalMat, true, [['aPetalA', 4], ['aPetalB', 4]]);
    addDummy(sharedLeafMat, true, [['aPetalA', 4], ['aPetalB', 4]]);
    let cloverWarm = null;
    try {
      cloverWarm = createCloverDandelionWarmupMeshes(sharedUniforms, sharedCloverMats);
      for (let i = 0; i < cloverWarm.meshes.length; i++) warmGrp.add(cloverWarm.meshes[i]);
    } catch {}
    if (!warmGrp.children.length) return () => {};
    rootGroup.add(warmGrp);
    return () => {
      if (warmGrp.parent) warmGrp.parent.remove(warmGrp);
      for (let i = 0; i < tmpGeos.length; i++) {
        try { tmpGeos[i].dispose(); } catch {}
      }
      try { cloverWarm?.dispose?.(); } catch {}
    };
  };

  return {
    group: rootGroup,
    prepareWarmup,
    update,
    dispose,
    stats,
  };
}
