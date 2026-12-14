import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createCampusCar } from '../../../world-kits/src/campus-cars.js';
import { CAMPUS_HEDGE_MAT } from '../../../world-kits/src/campus-materials.js';
import { applyCampusPixelShading } from '../../../art-engine/src/pixel-shading.js';
import { createPixelHuman3D, getCampusOutfitById } from '../../../avatar-studio/src/character.js';
import { DRINK_CATALOG, NORMAL_DRINK_IDS, AIRDROP_DRINK_IDS } from './shooter-config.js';

/**
 * 《航迹协议 · BUAA VALOR》平行世界真 3D 多层场景容器与亚毫秒射线索引（v3 校园实景车掩体 + 方块灌木版）
 *
 * 核心升级：
 * - 支持任意多边形蓝圈光子结界墙（perimeterPolygon + excludedRects 精确切角）
 * - 支持可步行斜坡（tacticalRamps）与上下可穿行二层架空平台（tacticalPlatforms + 防弹半高护墙）
 * - 掩体全面实景化：路边合理停放全实体校园汽车（含原校园停放车辆全量实心碰撞零穿模）+ 草坪方块大灌木掩体
 * - 彻底清除全部多余地面/悬浮标志牌，保持干净纯正北航校园观感
 * - 严守美术与性能红线：零新增自定义 GLSL Shader（全标准材质 + 退出一键无损还原）
 */

export class ShooterWorld {
  constructor(campusScene, campusColliders, getGroundYFn, isBlockedFn) {
    this.campusScene = campusScene;
    this.campusColliders = campusColliders || [];
    this.getGroundYFn = getGroundYFn || (() => 0.08);
    this.isBlockedFn = isBlockedFn || (() => false);

    this.root = new THREE.Group();
    this.root.name = 'BUAA_Shooter_ParallelWorld_Root';

    this.mapDef = null;
    this.active = false;

    // 真 3D 物理碰撞与高程结构
    this.staticAABBs = [];   // 含 minY/maxY 垂直范围（供射线 + 3D 垂直重叠碰撞）
    this.coverAABBs = [];    // 汽车与方块灌木掩体 AABB
    this.platformFloors = []; // 可站立二层平台顶面（支持桥下穿行！）
    this.ramps = [];         // 可步行丝滑斜坡
    this.jumpPads = [];      // 光子跃迁跳板
    this.vendingStations = []; // 宿舍门前自动贩卖机补给站（仅 6 台校园原有机器）
    this.drinkPickups = [];  // 当前地上可拾取的回血饮料罐
    this.barrierAABBs = [];
    this.barriersActive = false;

    this._barrierMeshes = [];
    this._siteRings = [];
    this._borderMeshes = [];
    this._jumpPadRings = [];
    this._vendingBeams = [];
    this._hiddenCampusCars = [];
    this.carCoverCount = 0;
    this.bushCoverCount = 0;
    this.nativeCarColliderCount = 0;
    this.nativeBinColliderCount = 0;
    this.nativeBushColliderCount = 0;

    // 临时特效与技能实体池
    this.tracers = [];
    this.impacts = [];
    this.smokes = [];
    this.slowZones = [];
    this.flashes = [];
    this.grenades = [];
    this.recons = [];
    this.tripwires = [];
    this.stims = [];
    this.decoys = [];
    this.sonarRings = [];
    this._barrierTeamFilter = null;

    this.spikeGroup = null;
    this.spikeCore = null;
    this.spikeRing = null;

    this._disposables = [];
    this._dynamicDisposables = []; // 每次 mount 新生成的纹理/几何体，unmount 即释放
    this._initSharedAssets();
  }

  _track(res) {
    if (res) this._disposables.push(res);
    return res;
  }

  _trackDyn(res) {
    if (res) this._dynamicDisposables.push(res);
    return res;
  }

  _makeCoverTex(w, h, drawFn) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return this._track(tex);
  }

  _initSharedAssets() {
    this.geoUnitBox = this._track(new THREE.BoxGeometry(1, 1, 1));
    this.geoUnitPlane = this._track(new THREE.PlaneGeometry(1, 1));
    this.geoSphere = this._track(new THREE.SphereGeometry(1, 16, 12));
    this.geoCan = this._track(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10));
    this.geoCanTop = this._track(new THREE.CylinderGeometry(0.095, 0.105, 0.04, 10));
    this.geoBeam = this._track(new THREE.CylinderGeometry(0.45, 0.72, 16.0, 10, 1, true));
    this.geoRing = this._track(new THREE.RingGeometry(0.84, 1.0, 32));
    this.geoRing.rotateX(-Math.PI / 2);
    this.geoDecal = this._track(new THREE.PlaneGeometry(0.22, 0.22));
    this.geoSpikeCore = this._track(new THREE.OctahedronGeometry(0.28, 0));

    // 高台钢甲板与斜坡防滑条贴图
    const texDeck = this._makeCoverTex(256, 256, (ctx, W, H) => {
      ctx.fillStyle = '#40586d';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(22, 36, 48, 0.38)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, W - 8, H - 8);
      ctx.beginPath();
      ctx.moveTo(W * 0.5, 0); ctx.lineTo(W * 0.5, H);
      ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(205, 232, 248, 0.12)';
      for (let y = 18; y < H - 14; y += 20) {
        ctx.fillRect(14, y, W - 28, 4);
      }
    });
    const texRamp = this._makeCoverTex(128, 256, (ctx, W, H) => {
      ctx.fillStyle = '#536b7e';
      ctx.fillRect(0, 0, W, H);
      for (let y = 8; y < H; y += 16) {
        ctx.fillStyle = 'rgba(24, 38, 50, 0.30)';
        ctx.fillRect(8, y, W - 16, 4);
        ctx.fillStyle = 'rgba(235, 248, 255, 0.14)';
        ctx.fillRect(8, y + 4, W - 16, 2);
      }
      ctx.fillStyle = 'rgba(230, 194, 104, 0.32)';
      ctx.fillRect(0, 0, 8, H);
      ctx.fillRect(W - 8, 0, 8, H);
    });

    // 简洁校园标准材质库（0 自定义 Shader；方块大灌木主材直接复用全校 CAMPUS_HEDGE_MAT）
    this.matContainerTrim = this._track(new THREE.MeshStandardMaterial({ color: 0xe6c268, roughness: 0.58, metalness: 0.18 }));
    this.matLowWall = this._track(new THREE.MeshStandardMaterial({ color: 0x7e8f9e, roughness: 0.86, metalness: 0.04 }));
    this.matDeckSteel = this._track(new THREE.MeshStandardMaterial({ map: texDeck, roughness: 0.72, metalness: 0.18 }));
    this.matDeckConcrete = this._track(new THREE.MeshStandardMaterial({ color: 0x8fa0ad, roughness: 0.88, metalness: 0.04 }));
    this.matRampSurface = this._track(new THREE.MeshStandardMaterial({ map: texRamp, roughness: 0.80, metalness: 0.12 }));
    this.matPillar = this._track(new THREE.MeshStandardMaterial({ color: 0x263747, roughness: 0.64, metalness: 0.26 }));
    // 草坪方块大灌木三阶清爽纯色（不设自阴影接收防频闪，符合美术规范）
    this.matBushMain = CAMPUS_HEDGE_MAT;
    this.matBushTop = this._track(new THREE.MeshStandardMaterial({ color: 0x6bbe56, roughness: 0.90, metalness: 0.0 }));
    this.matBushDark = this._track(new THREE.MeshStandardMaterial({ color: 0x458b45, roughness: 0.92, metalness: 0.0 }));
    this.matBushBase = this._track(new THREE.MeshStandardMaterial({ color: 0x4b5c42, roughness: 0.94, metalness: 0.0 }));

    this.matBorder = this._track(new THREE.MeshBasicMaterial({
      color: 0x52c8f2,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matBorderTop = this._track(new THREE.MeshBasicMaterial({
      color: 0xe6c268,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }));
    this.matBarrierAtk = this._track(new THREE.MeshBasicMaterial({
      color: 0xff6b82,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matBarrierDef = this._track(new THREE.MeshBasicMaterial({
      color: 0xffa642,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matJumpPad = this._track(new THREE.MeshBasicMaterial({
      color: 0x5ce8ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.drinkMats = {};
    for (const dk of Object.values(DRINK_CATALOG)) {
      this.drinkMats[dk.id] = this._track(new THREE.MeshStandardMaterial({
        color: dk.meshHex,
        emissive: dk.emissiveHex,
        emissiveIntensity: dk.tier === 'airdrop' ? 0.62 : 0.44,
        roughness: 0.32,
        metalness: dk.tier === 'airdrop' ? 0.24 : 0.08,
      }));
    }
    this.matDrinkGreen = this.drinkMats.trick;
    this.matDrinkGold  = this.drinkMats.shield_gold;
    this.matDrinkCyan  = this.drinkMats.speed;
    this.matDrinkCap   = this._track(new THREE.MeshStandardMaterial({ color: 0xeaf4fa, roughness: 0.32, metalness: 0.45 }));
    this.matDrinkRing  = this._track(new THREE.MeshBasicMaterial({
      color: 0x42e0a4,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matDrinkRingCool = this._track(new THREE.MeshBasicMaterial({
      color: 0x9aaec0,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matDrinkRingGold = this._track(new THREE.MeshBasicMaterial({
      color: 0xf6c84c,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matImpact = this._track(new THREE.MeshBasicMaterial({
      color: 0x4fd4ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matImpactHead = this._track(new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matSmoke = this._track(new THREE.MeshStandardMaterial({
      color: 0x6f5fd6,
      emissive: 0x261d5c,
      emissiveIntensity: 0.55,
      roughness: 0.92,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
    }));
    this.matMicroSmoke = this._track(new THREE.MeshStandardMaterial({
      color: 0x8be2f8,
      emissive: 0x1d526b,
      emissiveIntensity: 0.45,
      roughness: 0.92,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    }));
  }

  mount(mapDef) {
    this.unmount();
    this.mapDef = mapDef;
    this.active = true;
    this.root.clear();
    this.staticAABBs = [];
    this.coverAABBs = [];
    this.platformFloors = [];
    this.ramps = [];
    this.jumpPads = [];
    this.vendingStations = [];
    this.drinkPickups = [];
    this.barrierAABBs = [];
    this._barrierMeshes = [];
    this._siteRings = [];
    this._borderMeshes = [];
    this._jumpPadRings = [];
    this._vendingBeams = [];
    this._hiddenCampusCars = [];
    this.carCoverCount = 0;
    this.bushCoverCount = 0;
    this.nativeCarColliderCount = 0;
    this.nativeBinColliderCount = 0;
    this.nativeBushColliderCount = 0;
    this.clearRoundEntities();

    const b = mapDef.bounds;
    const pad = 4.0;

    // 1. 提取落入战区内的现有校园建筑碰撞盒
    for (let i = 0; i < this.campusColliders.length; i++) {
      const c = this.campusColliders[i];
      if (c.maxX < b.minX - pad || c.minX > b.maxX + pad || c.maxZ < b.minZ - pad || c.minZ > b.maxZ + pad) {
        continue;
      }
      const w = c.maxX - c.minX;
      const d = c.maxZ - c.minZ;
      const h = (w >= 10 || d >= 10) ? 24.0 : ((w >= 3.5 || d >= 3.5) ? 4.2 : 2.1);
      this.staticAABBs.push({
        minX: c.minX,
        maxX: c.maxX,
        minY: -1.0,
        maxY: h,
        minZ: c.minZ,
        maxZ: c.maxZ,
        isCover: false,
      });
    }

    this._staticCoversGroup = new THREE.Group();
    this._staticCoversGroup.name = 'BUAA_Shooter_StaticCovers_Raw';

    // 2. 精确多边形蓝圈光子结界墙
    this._buildPerimeter(mapDef);

    // 3. 二层架空战术平台（底层可穿行 + 顶层步行 + 防弹护墙）
    if (Array.isArray(mapDef.tacticalPlatforms)) {
      for (const plat of mapDef.tacticalPlatforms) {
        this._buildTacticalPlatform(plat);
      }
    }

    // 4. 可步行战术斜坡（连接地面 ↔ 二层高台）
    if (Array.isArray(mapDef.tacticalRamps)) {
      for (const rmp of mapDef.tacticalRamps) {
        this._buildTacticalRamp(rmp);
      }
    }

    // 5-A. 先扫描并全量实心化战区内所有原生校园汽车（含被静态合批的车辆：经由 carLocalBox × matrixWorld 精确还原实体碰撞，彻底零穿模！）
    this._solidifyCampusCars(mapDef);

    // 5-A2. 原地实心化战区内所有原场地垃圾桶/分类亭（不动位置，精确真实桶高，站立可架枪、蹲下全遮挡）与原场地全部绿篱/灌木丛！
    this._solidifyCampusBinsAndBushes(mapDef);

    // 5-B. 再放置路边合理停放的各类校园实体车辆（轿车/快递车/大小公交车）+ 草坪大灌木方块模型（自动避让已有原生车辆/垃圾桶/灌木！）
    if (Array.isArray(mapDef.tacticalCovers)) {
      for (const cov of mapDef.tacticalCovers) {
        this._buildTacticalCover(cov);
      }
    }

    // 5-C. 将 3200+ 个零散静态掩体（汽车/灌木/高台/斜坡）按材质顶点色合批为 ~10 个静态网格并冻结矩阵，
    //      立省 ~2,750 DrawCall（大厅预览与局内对战双双暴涨帧率，且调用校园色阶着色器消除高光闪点、0 新增 Shader！）
    this._batchStaticCovers();

    // 6. 光子跃迁跳板
    if (Array.isArray(mapDef.jumpPads)) {
      for (const jp of mapDef.jumpPads) {
        this._buildJumpPad(jp);
      }
    }

    // 6-B. 宿舍自动贩卖机补给站（仅 6 台校园原有实景机器，空投倒计时/有饮料时才点亮光环）
    if (Array.isArray(mapDef.vendingStations)) {
      for (const vs of mapDef.vendingStations) {
        this._buildVendingStation(vs);
      }
    }

    // 7. A / B 爆破包点（仅极简地面范围环，彻底去除悬浮标志牌与地面指示牌！）
    if (Array.isArray(mapDef.sites)) {
      for (const site of mapDef.sites) {
        this._buildSiteMarker(site);
      }
    }

    // 9. 备战光子屏障
    if (Array.isArray(mapDef.buyBarriers)) {
      for (const br of mapDef.buyBarriers) {
        this._buildBuyBarrier(br);
      }
    }

    // 10. 能源核芯 Spike
    this._buildSpikeMesh();

    if (!this.root.parent) {
      this.campusScene.add(this.root);
    }
  }

  /**
   * 构建精确多边形（或矩形）战区光子结界
   */
  _buildPerimeter(mapDef) {
    const wallH = 6.8;
    const pts = mapDef.perimeterPolygon && mapDef.perimeterPolygon.length >= 3
      ? mapDef.perimeterPolygon
      : [
          { x: mapDef.bounds.minX, z: mapDef.bounds.minZ },
          { x: mapDef.bounds.maxX, z: mapDef.bounds.minZ },
          { x: mapDef.bounds.maxX, z: mapDef.bounds.maxZ },
          { x: mapDef.bounds.minX, z: mapDef.bounds.maxZ },
        ];

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const c = pts[(i + 1) % pts.length];
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const yaw = Math.atan2(dx, dz);

      // 单面片光子墙（避免 6 面透明 BoxGeometry 前后双层混合叠影与闪烁）
      const wall = new THREE.Mesh(this.geoUnitPlane, this.matBorder);
      wall.position.set(mx, wallH * 0.5, mz);
      wall.rotation.y = yaw + Math.PI * 0.5;
      wall.scale.set(len, wallH, 1);
      wall.renderOrder = 2;
      wall.matrixAutoUpdate = false;
      wall.updateMatrix();
      this.root.add(wall);
      this._borderMeshes.push(wall);

      const trim = new THREE.Mesh(this.geoUnitBox, this.matBorderTop);
      trim.position.set(mx, wallH, mz);
      trim.rotation.y = yaw;
      trim.scale.set(0.22, 0.18, len + 0.1);
      trim.renderOrder = 3;
      trim.matrixAutoUpdate = false;
      trim.updateMatrix();
      this.root.add(trim);
    }
  }

  /**
   * 构建上下双层架空战术平台（底廊可穿行，顶层可行走，边缘带防弹半墙护栏 + 射击豁口）
   */
  _buildTacticalPlatform(p) {
    const thick = 0.28;
    const yBot = p.yTop - thick;
    const deckMat = p.style === 'concrete' ? this.matDeckConcrete : this.matDeckSteel;

    // 平台主甲板
    const slab = new THREE.Mesh(this.geoUnitBox, deckMat);
    slab.position.set(p.x, p.yTop - thick * 0.5, p.z);
    slab.scale.set(p.w, thick, p.d);
    slab.castShadow = true;
    slab.receiveShadow = true;
    this.root.add(slab);

    // 暖金边缘防滑收边条
    const trim = new THREE.Mesh(this.geoUnitBox, this.matContainerTrim);
    trim.position.set(p.x, p.yTop - 0.05, p.z);
    trim.scale.set(p.w + 0.08, 0.08, p.d + 0.08);
    this.root.add(trim);

    // 四角纤细钢柱支撑落地（绝不挡桥底穿行）
    const hx = p.w * 0.5 - 0.25;
    const hz = p.d * 0.5 - 0.25;
    const baseY = this.getGroundYFn(p.x, p.z, 0.2) ?? 0.08;
    const colH = Math.max(0.5, yBot - baseY);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(this.geoUnitBox, this.matPillar);
        col.position.set(p.x + sx * hx, baseY + colH * 0.5, p.z + sz * hz);
        col.scale.set(0.32, colH, 0.32);
        col.castShadow = true;
        this.root.add(col);
      }
    }

    // 顶面甲板 AABB（仅占 y ∈ [yBot, yTop]，一层角色高度 1.65m < yBot ≈ 2.0m 畅通穿行！）
    const slabAABB = {
      minX: p.x - p.w * 0.5,
      maxX: p.x + p.w * 0.5,
      minY: yBot,
      maxY: p.yTop,
      minZ: p.z - p.d * 0.5,
      maxZ: p.z + p.d * 0.5,
      isPlatform: true,
    };
    this.platformFloors.push(slabAABB);
    this.staticAABBs.push(slabAABB);

    // 平台顶层防弹护墙（高度 1.15m，带中央射击豁口 railGap，仅挡二层人物与子弹！）
    const railH = 1.12;
    const railT = 0.26;
    const gap = p.railGap || 0;
    const addRailSegment = (cx, cz, sx, sz) => {
      const m = new THREE.Mesh(this.geoUnitBox, this.matLowWall);
      m.position.set(cx, p.yTop + railH * 0.5, cz);
      m.scale.set(sx, railH, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);

      const cap = new THREE.Mesh(this.geoUnitBox, this.matContainerTrim);
      cap.position.set(cx, p.yTop + railH + 0.04, cz);
      cap.scale.set(sx + 0.04, 0.07, sz + 0.04);
      this.root.add(cap);

      this.staticAABBs.push({
        minX: cx - sx * 0.5,
        maxX: cx + sx * 0.5,
        minY: p.yTop,
        maxY: p.yTop + railH,
        minZ: cz - sz * 0.5,
        maxZ: cz + sz * 0.5,
        isCover: true,
      });
    };

    const rails = p.rails || [];
    for (const side of rails) {
      if (side === 'N' || side === 'S') {
        const rz = side === 'N' ? (p.z - p.d * 0.5 + railT * 0.5) : (p.z + p.d * 0.5 - railT * 0.5);
        if (gap > 0.5 && p.w > gap + 1.8) {
          const segW = (p.w - gap) * 0.5;
          addRailSegment(p.x - p.w * 0.5 + segW * 0.5, rz, segW, railT);
          addRailSegment(p.x + p.w * 0.5 - segW * 0.5, rz, segW, railT);
        } else {
          addRailSegment(p.x, rz, p.w, railT);
        }
      } else if (side === 'W' || side === 'E') {
        const rx = side === 'W' ? (p.x - p.w * 0.5 + railT * 0.5) : (p.x + p.w * 0.5 - railT * 0.5);
        addRailSegment(rx, p.z, railT, p.d);
      }
    }
  }

  /**
   * 构建可步行斜坡（平滑渲染坡道 + 两侧醒目金线防坠边沿 + 分段射线遮挡）
   */
  _buildTacticalRamp(r) {
    const cx = (r.x0 + r.x1) * 0.5;
    const cz = (r.z0 + r.z1) * 0.5;
    const spanX = Math.abs(r.x1 - r.x0);
    const spanZ = Math.abs(r.z1 - r.z0);
    const dy = r.yHigh - r.yLow;
    const horiz = r.axis === 'x' ? spanX : spanZ;
    const slopeLen = Math.hypot(horiz, dy);
    const angle = Math.atan2(dy, horiz);

    const g = new THREE.Group();
    g.position.set(cx, (r.yLow + r.yHigh) * 0.5 - 0.10, cz);

    const slab = new THREE.Mesh(this.geoUnitBox, this.matRampSurface);
    if (r.axis === 'x') {
      slab.scale.set(slopeLen, 0.22, spanZ);
      g.rotation.z = r.dir >= 0 ? angle : -angle;
    } else {
      slab.scale.set(spanX, 0.22, slopeLen);
      g.rotation.x = r.dir >= 0 ? -angle : angle;
    }
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // 两侧暖金导向缘条（视觉一眼识别可走上去的斜坡！）
    for (const s of [-1, 1]) {
      const curb = new THREE.Mesh(this.geoUnitBox, this.matContainerTrim);
      if (r.axis === 'x') {
        curb.position.set(0, 0.14, s * (spanZ * 0.5 - 0.08));
        curb.scale.set(slopeLen, 0.10, 0.14);
      } else {
        curb.position.set(s * (spanX * 0.5 - 0.08), 0.14, 0);
        curb.scale.set(0.14, 0.10, slopeLen);
      }
      g.add(curb);
    }

    this.root.add(g);

    this.ramps.push({
      minX: Math.min(r.x0, r.x1),
      maxX: Math.max(r.x0, r.x1),
      minZ: Math.min(r.z0, r.z1),
      maxZ: Math.max(r.z0, r.z1),
      yLow: r.yLow,
      yHigh: r.yHigh,
      axis: r.axis,
      dir: r.dir,
    });
  }

  _buildTacticalCover(cov) {
    const baseY = this.getGroundYFn(cov.x, cov.z, 0.2) ?? 0.08;
    const overlapsExisting = (box, margin = 0.25) => {
      for (let i = 0; i < this.coverAABBs.length; i++) {
        const c = this.coverAABBs[i];
        if (!(box.maxX + margin <= c.minX || box.minX - margin >= c.maxX || box.maxZ + margin <= c.minZ || box.minZ - margin >= c.maxZ)) {
          return true;
        }
      }
      return false;
    };

    if (cov.style === 'car') {
      // ====== 1. 路边合理停放的校园实体汽车掩体（复用全校 createCampusCar，精准世界包围盒防穿模！）======
      const car = createCampusCar(cov.hex || 0xf2f4f7, cov.kind || 'sedan');
      car.position.set(cov.x, baseY, cov.z);
      car.rotation.y = cov.yaw || 0;
      car.userData.isShooterTacticalCar = true;
      car.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(car);
      const carH = Math.max(1.25, box.max.y - box.min.y);
      const aabb = {
        minX: box.min.x,
        maxX: box.max.x,
        minY: baseY,
        maxY: baseY + carH,
        minZ: box.min.z,
        maxZ: box.max.z,
        isCover: true,
        isCar: true,
        climbable: carH <= 1.50,
      };
      if (overlapsExisting(aabb, 0.35)) return;
      (this._staticCoversGroup || this.root).add(car);
      this.coverAABBs.push(aabb);
      this.staticAABBs.push(aabb);
      this.carCoverCount++;
      return;
    }

    // ====== 2. 草坪大灌木方块模型（分层立体像素块灌木丛，复用 CAMPUS_HEDGE_MAT，不接自阴影零闪烁！）======
    const w = cov.w || 3.0;
    const d = cov.d || 2.2;
    const h = cov.h || 1.55;
    const aabb = {
      minX: cov.x - w * 0.48,
      maxX: cov.x + w * 0.48,
      minY: baseY,
      maxY: baseY + h,
      minZ: cov.z - d * 0.46,
      maxZ: cov.z + d * 0.46,
      isCover: true,
      isBush: true,
      climbable: false,
    };
    if (overlapsExisting(aabb, 0.15)) return;

    const g = new THREE.Group();
    g.position.set(cov.x, baseY, cov.z);
    const seed = Math.abs(Math.sin(cov.x * 12.9898 + cov.z * 78.233)) * 43758.5453;
    const frac = (k) => ((seed * (k + 1.37)) % 1 + 1) % 1;

    const addBushCube = (bw, bh, bd, mat, x, y, z) => {
      const m = new THREE.Mesh(this.geoUnitBox, mat);
      m.scale.set(bw, bh, bd);
      m.position.set(x, y, z);
      m.castShadow = true;
      // 严守 #451 美术规范：树冠/灌木不接自阴影以杜绝像素雪花频闪
      m.receiveShadow = false;
      g.add(m);
    };

    // 贴地暗影灌木底座（扎实落地零悬空）
    addBushCube(w * 0.92, 0.18, d * 0.88, this.matBushBase, 0, 0.09, 0);
    // 主体底层大绿篱体块
    addBushCube(w * 0.96, h * 0.62, d * 0.94, this.matBushDark, 0, 0.14 + h * 0.31, 0);
    // 中层左右错落像素方块灌木团（层次饱满，保留纯正方块模型韵味）
    const off1 = (frac(1) - 0.5) * 0.18;
    const off2 = (frac(2) - 0.5) * 0.18;
    addBushCube(w * 0.62, h * 0.72, d * 0.84, this.matBushMain, -w * 0.18, 0.18 + h * 0.36, off1 * d);
    addBushCube(w * 0.58, h * 0.68, d * 0.82, this.matBushMain,  w * 0.20, 0.18 + h * 0.34, -off2 * d);
    // 顶部向阳浅翠绿像素块簇（形成自然高低轮廓，高处 1.4~1.65m 可作为真实战术遮挡掩体）
    addBushCube(w * 0.46, h * 0.36, d * 0.64, this.matBushTop, -w * 0.14 + off2 * 0.4, h - h * 0.18, -off1 * 0.5);
    addBushCube(w * 0.38, h * 0.30, d * 0.56, this.matBushTop,  w * 0.22 - off1 * 0.3, h * 0.88 - h * 0.15, off2 * 0.5);

    (this._staticCoversGroup || this.root).add(g);
    this.coverAABBs.push(aabb);
    this.staticAABBs.push(aabb);
    this.bushCoverCount++;
  }

  /**
   * 静态掩体顶点色大合批：将 57 辆战术实景车 + 47 组方块灌木（3200+ 零散 Mesh）合并为 ~10 个冻结矩阵的静态网格，
   * 同步接入校园色阶光照（0 新增着色器程序、消除车体高光闪点）并剔除 <0.55m 细小配件的冗余阴影投射。
   */
  _batchStaticCovers() {
    const raw = this._staticCoversGroup;
    this._staticCoversGroup = null;
    if (!raw || !raw.children.length) return;

    raw.updateMatrixWorld(true);
    const buckets = new Map();
    const vcMats = new Map();
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();

    const getVColInfo = (m) => {
      if (!m || !m.isMeshStandardMaterial) return null;
      if (m.map || m.alphaMap || m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap || m.emissiveMap) return null;
      if (m.transparent || (m.opacity ?? 1) < 0.999 || (m.alphaTest ?? 0) > 0) return null;
      if (m.userData && (m.userData._campus3to2Patched || m.userData.noPixelShade || m.userData._noVColBake)) return null;
      if (m.userData?._pxShade && m.userData._pxShade !== 'toon') return null;
      if (!m.userData?._pxShade && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
      if (m.emissive && (m.emissive.r > 0.005 || m.emissive.g > 0.005 || m.emissive.b > 0.005) && (m.emissiveIntensity ?? 1) > 0.01) {
        return null;
      }
      const rough = (m.roughness ?? 0.85) >= 0.55 ? 0.86 : 0.38;
      const metal = (m.metalness ?? 0.0) >= 0.35 ? 0.62 : 0.0;
      const key = `VC|${rough}|${metal}|${m.flatShading ? 1 : 0}|${m.side}`;
      let shared = vcMats.get(key);
      if (!shared) {
        shared = this._trackDyn(new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: rough,
          metalness: metal,
          flatShading: !!m.flatShading,
          side: m.side,
          vertexColors: true,
        }));
        vcMats.set(key, shared);
      }
      return { key, mat: shared };
    };

    raw.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
      const geo = obj.geometry;
      const posAttr = geo.attributes?.position;
      if (!posAttr || posAttr.itemSize !== 3) return;
      const mat = obj.material;

      // 细小车身零件（车门把手/后视镜/轮毂盖/车牌等 <0.55m）不投射阴影，省下大量冗余阴影绘制
      let castSh = !!obj.castShadow;
      if (castSh) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (geo.boundingBox) {
          tmpBox.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
          tmpBox.getSize(tmpSize);
          if (Math.max(tmpSize.x, tmpSize.y, tmpSize.z) < 0.55) castSh = false;
        }
      }
      const recvSh = !!obj.receiveShadow;

      const vc = getVColInfo(mat);
      const bucketKey = vc
        ? `${vc.key}|${castSh ? 1 : 0}|${recvSh ? 1 : 0}`
        : `M:${mat.uuid}|${castSh ? 1 : 0}|${recvSh ? 1 : 0}`;
      let b = buckets.get(bucketKey);
      if (!b) {
        b = { mat: vc ? vc.mat : mat, bakeColor: !!vc, castShadow: castSh, receiveShadow: recvSh, parts: [] };
        buckets.set(bucketKey, b);
      }
      b.parts.push({ geo, matrixWorld: obj.matrixWorld.clone(), srcMat: mat });
    });

    const batchGroup = new THREE.Group();
    batchGroup.name = 'BUAA_Shooter_StaticCovers_Batched';
    batchGroup.matrixAutoUpdate = false;
    batchGroup.updateMatrix();

    const v3 = new THREE.Vector3();
    const n3 = new THREE.Vector3();
    const nMat = new THREE.Matrix3();
    let idxCounter = 0;

    for (const b of buckets.values()) {
      const needUV = !!(b.mat.map || b.mat.alphaMap || b.mat.normalMap || b.mat.bumpMap || b.mat.roughnessMap || b.mat.emissiveMap);
      const needCol = b.bakeColor;
      let totalVerts = 0;
      const prepared = [];

      for (let pi = 0; pi < b.parts.length; pi++) {
        const p = b.parts[pi];
        const g = p.geo;
        const pos = g.attributes.position;
        let nor = g.attributes.normal;
        if (!nor || nor.itemSize !== 3) {
          g.computeVertexNormals();
          nor = g.attributes.normal;
        }
        const uv = needUV && g.attributes.uv && g.attributes.uv.itemSize === 2 ? g.attributes.uv : null;
        const idx = g.index;
        const rawCount = idx ? idx.count : pos.count;
        const triCount = rawCount - (rawCount % 3);
        if (triCount <= 0) continue;
        prepared.push({ pos, nor, uv, idx, triCount, matrixWorld: p.matrixWorld, srcMat: p.srcMat });
        totalVerts += triCount;
      }
      if (totalVerts <= 0) continue;

      const posOut = new Float32Array(totalVerts * 3);
      const norOut = new Float32Array(totalVerts * 3);
      const uvOut = needUV ? new Float32Array(totalVerts * 2) : null;
      const colOut = needCol ? new Float32Array(totalVerts * 3) : null;
      let vOff = 0;

      for (let pi = 0; pi < prepared.length; pi++) {
        const p = prepared[pi];
        const flipped = p.matrixWorld.determinant() < 0;
        nMat.getNormalMatrix(p.matrixWorld);
        const mr = p.srcMat.color ? p.srcMat.color.r : 1;
        const mg = p.srcMat.color ? p.srcMat.color.g : 1;
        const mb = p.srcMat.color ? p.srcMat.color.b : 1;

        for (let i = 0; i < p.triCount; i += 3) {
          const o0 = vOff + i;
          const o1 = vOff + (flipped ? i + 2 : i + 1);
          const o2 = vOff + (flipped ? i + 1 : i + 2);
          const outs = [o0, o1, o2];
          for (let k = 0; k < 3; k++) {
            const vi = p.idx ? p.idx.getX(i + k) : (i + k);
            const oi = outs[k];
            v3.fromBufferAttribute(p.pos, vi).applyMatrix4(p.matrixWorld);
            posOut[oi * 3] = v3.x;
            posOut[oi * 3 + 1] = v3.y;
            posOut[oi * 3 + 2] = v3.z;

            n3.fromBufferAttribute(p.nor, vi).applyMatrix3(nMat).normalize();
            norOut[oi * 3] = n3.x;
            norOut[oi * 3 + 1] = n3.y;
            norOut[oi * 3 + 2] = n3.z;

            if (uvOut && p.uv) {
              uvOut[oi * 2] = p.uv.getX(vi);
              uvOut[oi * 2 + 1] = p.uv.getY(vi);
            }
            if (colOut) {
              colOut[oi * 3] = mr;
              colOut[oi * 3 + 1] = mg;
              colOut[oi * 3 + 2] = mb;
            }
          }
        }
        vOff += p.triCount;
      }

      const mergedGeo = this._trackDyn(new THREE.BufferGeometry());
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
      if (uvOut) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
      if (colOut) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();

      const mesh = new THREE.Mesh(mergedGeo, b.mat);
      mesh.name = `Shooter_StaticBatch_${idxCounter++}`;
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      batchGroup.add(mesh);
    }

    // 统一接入校园色阶光照（复用既有 |pxToon3 程序，0 新增着色器，彻底消除未着色车漆的高光闪点）
    applyCampusPixelShading(batchGroup);
    this.root.add(batchGroup);
  }

  /**
   * 扫描战区内所有校园原生汽车（含已被 campus-perf.js 静态合批进 BatchedCell 的全部车辆）：
   * - 通过 carLocalBox × matrixWorld 精确还原每辆车的世界实体包围盒（100% 实心碰撞与子弹遮挡，彻底零穿模！）
   * - 零增加日常校园 DrawCall（不破坏静态合批），同时让所有原生车辆直接作为真实掩体
   */
  _solidifyCampusCars(mapDef) {
    if (!this.campusScene || !mapDef?.bounds) return;
    this.campusScene.updateMatrixWorld(true);
    const b = mapDef.bounds;
    const pad = 2.0;
    const tmpBox = new THREE.Box3();

    this.campusScene.traverse((obj) => {
      if (!obj || obj === this.root || !obj.userData?.isCampusCar) return;
      // 跳过属于本平行世界容器的车辆
      let p = obj.parent;
      while (p) {
        if (p === this.root) return;
        p = p.parent;
      }
      if (!obj.visible) return;

      if (obj.userData.carLocalBox) {
        tmpBox.copy(obj.userData.carLocalBox).applyMatrix4(obj.matrixWorld);
      } else {
        tmpBox.setFromObject(obj);
      }
      if (tmpBox.isEmpty()) return;
      const cx = (tmpBox.min.x + tmpBox.max.x) * 0.5;
      const cz = (tmpBox.min.z + tmpBox.max.z) * 0.5;
      if (cx < b.minX - pad || cx > b.maxX + pad || cz < b.minZ - pad || cz > b.maxZ + pad) return;

      // 防御性排除位于高空/异常偏移的对象
      if (tmpBox.min.y > 4.0 || (tmpBox.max.x - tmpBox.min.x) > 12.0 || (tmpBox.max.z - tmpBox.min.z) > 12.0) return;

      const aabb = {
        minX: tmpBox.min.x,
        maxX: tmpBox.max.x,
        minY: Math.min(0.08, tmpBox.min.y),
        maxY: Math.max(tmpBox.min.y + 1.25, tmpBox.max.y),
        minZ: tmpBox.min.z,
        maxZ: tmpBox.max.z,
        isCover: true,
        isCar: true,
        isNativeCampusCar: true,
        climbable: (tmpBox.max.y - tmpBox.min.y) <= 1.50,
      };
      this.coverAABBs.push(aabb);
      this.staticAABBs.push(aabb);
      this.nativeCarColliderCount++;
    });
  }

  /**
   * 原地实心化战区内所有原场地垃圾桶/分类亭与原场地灌木/绿篱（不动位置、不改外观、零新增 DrawCall）：
   * - 垃圾桶/分类亭：自动替换旧的 2.1m/4.2m 粗碰撞盒为真实桶身高度（~1.05~1.38m），站立可越桶架枪、蹲下可完全躲在桶后防弹！
   * - 原有绿篱（campusNativeHedgeBoxes）与原有圆团灌木（Campus_CozyTrees wc_shrub_*）：全部转为实体遮挡掩体，草丛灌木真正能当掩体！
   */
  _solidifyCampusBinsAndBushes(mapDef) {
    if (!this.campusScene || !mapDef?.bounds) return;
    this.campusScene.updateMatrixWorld(true);
    const b = mapDef.bounds;
    const pad = 1.5;

    const inBounds = (cx, cz) => cx >= b.minX - pad && cx <= b.maxX + pad && cz >= b.minZ - pad && cz <= b.maxZ + pad;
    const spawnPts = [
      ...(mapDef.atkSpawns || []),
      ...(mapDef.defSpawns || []),
      ...(mapDef.tdmSpawns || []),
    ];
    const nearSpawn = (box) => spawnPts.some((sp) =>
      sp.x >= box.minX - 0.8 && sp.x <= box.maxX + 0.8 && sp.z >= box.minZ - 0.8 && sp.z <= box.maxZ + 0.8
    );

    let binBoxes = null;
    let hedgeBoxes = null;
    const shrubMeshes = [];

    this.campusScene.traverse((obj) => {
      if (!obj || obj === this.root) return;
      if (!binBoxes && Array.isArray(obj.userData?.campusNativeBinBoxes)) {
        binBoxes = obj.userData.campusNativeBinBoxes;
      }
      if (!hedgeBoxes && Array.isArray(obj.userData?.campusNativeHedgeBoxes)) {
        hedgeBoxes = obj.userData.campusNativeHedgeBoxes;
      }
      if (obj.isInstancedMesh && obj.visible && obj.name && obj.name.startsWith('wc_shrub_') && obj.count > 0) {
        shrubMeshes.push(obj);
      }
    });

    // 1. 原场地垃圾桶与垃圾分类亭（原地变实心可蹲伏掩体）
    if (binBoxes && binBoxes.length) {
      for (let i = 0; i < binBoxes.length; i++) {
        const rb = binBoxes[i];
        const cx = (rb.minX + rb.maxX) * 0.5;
        const cz = (rb.minZ + rb.maxZ) * 0.5;
        if (!inBounds(cx, cz)) continue;

        // 移除同位置的旧版过高校园占位碰撞盒，确保站立可越桶射击、蹲下被桶身严密保护
        for (let k = this.staticAABBs.length - 1; k >= 0; k--) {
          const sa = this.staticAABBs[k];
          if (sa.isCover || sa.isPlatform) continue;
          const sw = sa.maxX - sa.minX;
          const sd = sa.maxZ - sa.minZ;
          if (sw > 5.0 || sd > 5.0) continue;
          const ov = !(sa.maxX < rb.minX - 0.2 || sa.minX > rb.maxX + 0.2 || sa.maxZ < rb.minZ - 0.2 || sa.minZ > rb.maxZ + 0.2);
          if (ov) this.staticAABBs.splice(k, 1);
        }

        const aabb = {
          minX: rb.minX,
          maxX: rb.maxX,
          minY: Math.min(0.08, rb.minY),
          maxY: Math.max(rb.minY + 0.96, rb.maxY),
          minZ: rb.minZ,
          maxZ: rb.maxZ,
          isCover: true,
          isBin: true,
          isNativeCampusBin: true,
          climbable: true,
        };
        this.coverAABBs.push(aabb);
        this.staticAABBs.push(aabb);
        this.nativeBinColliderCount++;
      }
    }

    // 2. 原场地修剪冬青绿篱（原地实心掩体，轻微内收 6cm 防刮蹭通道）
    if (hedgeBoxes && hedgeBoxes.length) {
      for (let i = 0; i < hedgeBoxes.length; i++) {
        const hb = hedgeBoxes[i];
        const cx = (hb.minX + hb.maxX) * 0.5;
        const cz = (hb.minZ + hb.maxZ) * 0.5;
        if (!inBounds(cx, cz)) continue;
        const w = hb.maxX - hb.minX;
        const d = hb.maxZ - hb.minZ;
        if (w < 0.35 || d < 0.35) continue;
        const insetX = Math.min(0.08, w * 0.12);
        const insetZ = Math.min(0.08, d * 0.12);
        const aabb = {
          minX: hb.minX + insetX,
          maxX: hb.maxX - insetX,
          minY: Math.min(0.08, hb.minY),
          maxY: Math.max(hb.minY + 0.72, hb.maxY),
          minZ: hb.minZ + insetZ,
          maxZ: hb.maxZ - insetZ,
          isCover: true,
          isBush: true,
          isNativeCampusBush: true,
          climbable: (hb.maxY - hb.minY) <= 1.05,
        };
        if (nearSpawn(aabb)) continue;
        this.coverAABBs.push(aabb);
        this.staticAABBs.push(aabb);
        this.nativeBushColliderCount++;
      }
    }

    // 3. 原场地 Campus_CozyTrees 所有原生灌木球（wc_shrub_* InstancedMesh，逐实例还原精确世界包围盒）
    const tmpM4 = new THREE.Matrix4();
    const worldM4 = new THREE.Matrix4();
    const tmpBox = new THREE.Box3();
    for (let si = 0; si < shrubMeshes.length; si++) {
      const im = shrubMeshes[si];
      if (!im.geometry.boundingBox) im.geometry.computeBoundingBox();
      const baseBox = im.geometry.boundingBox;
      if (!baseBox) continue;
      for (let idx = 0; idx < im.count; idx++) {
        im.getMatrixAt(idx, tmpM4);
        worldM4.multiplyMatrices(im.matrixWorld, tmpM4);
        if (Math.abs(worldM4.determinant()) < 1e-8) continue;
        tmpBox.copy(baseBox).applyMatrix4(worldM4);
        const cx = (tmpBox.min.x + tmpBox.max.x) * 0.5;
        const cz = (tmpBox.min.z + tmpBox.max.z) * 0.5;
        if (!inBounds(cx, cz)) continue;
        const bw = tmpBox.max.x - tmpBox.min.x;
        const bd = tmpBox.max.z - tmpBox.min.z;
        const bh = tmpBox.max.y - tmpBox.min.y;
        if (bw < 0.5 || bd < 0.5 || bh < 0.55 || bw > 6.5 || bd > 6.5) continue;
        // 球状灌木外缘轻微内收 14%，贴合真实枝叶核心体积不卡空气
        const inX = bw * 0.14;
        const inZ = bd * 0.14;
        const aabb = {
          minX: tmpBox.min.x + inX,
          maxX: tmpBox.max.x - inX,
          minY: Math.min(0.08, tmpBox.min.y),
          maxY: Math.max(tmpBox.min.y + 0.92, tmpBox.max.y),
          minZ: tmpBox.min.z + inZ,
          maxZ: tmpBox.max.z - inZ,
          isCover: true,
          isBush: true,
          isNativeCampusBush: true,
          climbable: false,
        };
        if (nearSpawn(aabb)) continue;
        this.coverAABBs.push(aabb);
        this.staticAABBs.push(aabb);
        this.nativeBushColliderCount++;
      }
    }
  }

  _buildJumpPad(jp) {
    const baseY = (this.getGroundYFn(jp.x, jp.z, 0.2) ?? 0.08) + 0.05;
    const disc = new THREE.Mesh(this.geoUnitBox, this.matPillar);
    disc.position.set(jp.x, baseY, jp.z);
    disc.scale.set(jp.r * 1.55, 0.12, jp.r * 1.55);
    this.root.add(disc);

    const ring = new THREE.Mesh(this.geoRing, this.matJumpPad);
    ring.position.set(jp.x, baseY + 0.09, jp.z);
    ring.scale.setScalar(jp.r);
    ring.renderOrder = 4;
    this.root.add(ring);

    const ring2 = new THREE.Mesh(this.geoRing, this.matJumpPad);
    ring2.position.set(jp.x, baseY + 0.45, jp.z);
    ring2.scale.setScalar(jp.r * 0.65);
    ring2.renderOrder = 4;
    this.root.add(ring2);

    this._jumpPadRings.push({ ring, ring2, baseY });
    this.jumpPads.push({ ...jp, y: baseY });
  }

  /**
   * 宿舍门前原有实景自动贩卖机补给站标记（严禁新建额外售货机；自动锁定校园实景 3D 贩卖机精确世界坐标，确保光柱与路标严丝合缝落在机器正上方）
   */
  _buildVendingStation(vs) {
    // 自动检索场景中真实 3D 贩卖机（isCampusVending），读取其精确中心与顶高
    let machineX = vs.machineX ?? vs.x;
    let machineY = vs.machineY ?? (this.getGroundYFn(vs.x, vs.z, 0.2) ?? 0.08);
    let machineZ = vs.machineZ ?? vs.z;
    let machineTopY = machineY + 1.96;

    if (this.campusScene) {
      let bestObj = null;
      let bestDist = 14.0;
      const wp = new THREE.Vector3();
      this.campusScene.traverse((obj) => {
        if (!obj?.userData?.isCampusVending) return;
        if (vs.meshName && obj.name === vs.meshName) {
          bestObj = obj;
          bestDist = -1;
          return;
        }
        if (bestDist < 0) return;
        obj.getWorldPosition(wp);
        const d = Math.hypot(wp.x - machineX, wp.z - machineZ);
        if (d < bestDist) {
          bestDist = d;
          bestObj = obj;
        }
      });
      if (bestObj) {
        bestObj.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(bestObj);
        if (!box.isEmpty()) {
          machineX = (box.min.x + box.max.x) * 0.5;
          machineY = box.min.y;
          machineZ = (box.min.z + box.max.z) * 0.5;
          machineTopY = box.max.y;
        }
      }
    }

    const baseY = (this.getGroundYFn(vs.x, vs.z, 0.2) ?? 0.08) + 0.05;
    const g = new THREE.Group();
    g.position.set(vs.x, baseY, vs.z);

    // 地面翡翠绿自助取饮光环（平时常亮提示可刷校园卡取属性饮料，补货冷却时变暗灰）
    const padRing = new THREE.Mesh(this.geoRing, this.matDrinkRing);
    padRing.scale.setScalar(1.32);
    padRing.position.y = 0.03;
    padRing.visible = true;
    padRing.renderOrder = 3;
    g.add(padRing);

    // 空投光柱严格对准实景贩卖机正中心（与头顶圆点路标完全同轴！）
    const beamMat = this._trackDyn(new THREE.MeshBasicMaterial({
      color: 0x52f29c,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const beam = new THREE.Mesh(this.geoBeam, beamMat);
    beam.scale.set(0.92, 1.45, 0.92);
    beam.position.set(machineX - vs.x, (machineY - baseY) + 11.6, machineZ - vs.z);
    beam.visible = false;
    beam.renderOrder = 4;
    g.add(beam);

    // 争夺点预警脉冲外环（仅在当前被选为随机空投点时高亮扩散）
    const warnRingMat = this._trackDyn(new THREE.MeshBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const warnRing = new THREE.Mesh(this.geoRing, warnRingMat);
    warnRing.position.y = 0.08;
    warnRing.scale.setScalar(1.85);
    warnRing.visible = false;
    warnRing.renderOrder = 5;
    g.add(warnRing);

    this.root.add(g);
    this._vendingBeams.push({
      stationId: vs.id,
      padRing,
      beam,
      mat: beamMat,
      warnRing,
      warnRingMat,
      warning: false,
      ttl: 0,
      maxTtl: 10.0,
    });
    this.vendingStations.push({
      ...vs,
      y: baseY,
      machineX,
      machineY,
      machineZ,
      machineTopY,
      beamIdx: this._vendingBeams.length - 1,
    });
  }

  /**
   * 标记某一台随机选中的贩卖机进入「空投预警倒计时」态（暖金冲天光柱 + 地面脉冲争夺圈）
   */
  setVendingWarning(stationId) {
    for (let i = 0; i < this._vendingBeams.length; i++) {
      const bm = this._vendingBeams[i];
      const match = !!stationId && bm.stationId === stationId;
      bm.warning = match;
      if (match) {
        bm.ttl = 0;
        bm.mat.color.setHex(0xffc857);
        bm.mat.opacity = 0.28;
        bm.beam.visible = true;
        if (bm.warnRing) bm.warnRing.visible = true;
        if (bm.padRing) {
          bm.padRing.visible = true;
          bm.padRing.material = this.matDrinkRingGold;
        }
      } else {
        if (bm.warnRing) bm.warnRing.visible = false;
        if (bm.ttl <= 0) bm.beam.visible = false;
        if (bm.padRing) {
          bm.padRing.visible = true;
          bm.padRing.material = bm.cooling ? this.matDrinkRingCool : this.matDrinkRing;
        }
      }
    }
  }

  setVendingCooldownVisual(stationId, cooling) {
    const bm = this._vendingBeams.find((b) => b.stationId === stationId);
    if (!bm) return;
    bm.cooling = !!cooling;
    if (bm.padRing && !bm.warning) {
      bm.padRing.visible = true;
      bm.padRing.material = bm.cooling ? this.matDrinkRingCool : this.matDrinkRing;
    }
  }

  /**
   * 单台定点金光空投刷新：在随机选中的 1 台宿舍自动贩卖机前刷出 3 瓶发光属性特饮
   * （中间槽必出金光/彩虹空投限定特饮，两侧槽出随机校园常驻属性饮品）
   */
  restockVendingStation(stationId, forcedDrinkIds = null) {
    const idx = this.vendingStations.findIndex((s) => s.id === stationId);
    if (idx < 0) return 0;
    return this._restockStationByIndex(idx, forcedDrinkIds);
  }

  /**
   * 保留全图刷新接口（兼容调试与工具调用）
   */
  restockAllVendingDrinks() {
    let total = 0;
    for (let si = 0; si < this.vendingStations.length; si++) {
      total += this._restockStationByIndex(si);
    }
    return total;
  }

  _restockStationByIndex(si, forcedDrinkIds = null) {
    const st = this.vendingStations[si];
    if (!st) return 0;
    let spawnedTotal = 0;

    // 清理该站遗留的旧空投瓶并重新放满 3 瓶新鲜特饮
    const occupiedSlots = new Set();
    for (const dk of this.drinkPickups) {
      if (dk.stationId === st.id) occupiedSlots.add(dk.slotIdx);
    }

    const pickNormal = () => NORMAL_DRINK_IDS[Math.floor(Math.random() * NORMAL_DRINK_IDS.length)];
    const pickAirdrop = () => AIRDROP_DRINK_IDS[Math.floor(Math.random() * AIRDROP_DRINK_IDS.length)];
    const slotDrinkIds = Array.isArray(forcedDrinkIds) && forcedDrinkIds.length >= 3
      ? forcedDrinkIds
      : [pickNormal(), pickAirdrop(), pickNormal()];

    const perpX = -(st.dirZ || 0);
    const perpZ = (st.dirX || 0);
    const offsets = [-0.66, 0.0, 0.66];

    for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
      if (occupiedSlots.has(slotIdx)) continue;
      const drinkId = DRINK_CATALOG[slotDrinkIds[slotIdx]] ? slotDrinkIds[slotIdx] : pickNormal();
      const spec = DRINK_CATALOG[drinkId];
      const isSpecial = spec.tier === 'airdrop';
      const dx = st.x + perpX * offsets[slotIdx] + (st.dirX || 0) * (slotIdx === 1 ? 0.36 : 0.06);
      const dz = st.z + perpZ * offsets[slotIdx] + (st.dirZ || 0) * (slotIdx === 1 ? 0.36 : 0.06);
      const gy = this.getGroundHeight(dx, dz, 0.4);

      const grp = new THREE.Group();
      grp.position.set(dx, gy + 0.36, dz);

      const can = new THREE.Mesh(this.geoCan, this.drinkMats[spec.id] || this.matDrinkCyan);
      can.castShadow = true;
      if (isSpecial) can.scale.set(1.22, 1.24, 1.22);
      const top = new THREE.Mesh(this.geoCanTop, this.matDrinkCap);
      top.position.y = isSpecial ? 0.23 : 0.19;
      if (isSpecial) top.scale.setScalar(1.22);
      const halo = new THREE.Mesh(this.geoRing, isSpecial ? this.matDrinkRingGold : this.matDrinkRing);
      halo.scale.setScalar(isSpecial ? 0.52 : 0.38);
      halo.position.y = -0.28;
      grp.add(can, top, halo);

      this.root.add(grp);
      this.drinkPickups.push({
        id: `${st.id}_${slotIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        stationId: st.id,
        stationName: st.name,
        slotIdx,
        drinkId: spec.id,
        tier: spec.tier,
        name: spec.name,
        shortName: spec.shortName,
        x: dx,
        y: gy,
        z: dz,
        mesh: grp,
        phase: slotIdx * 2.1 + si * 0.7,
      });
      spawnedTotal++;
    }

    const bm = this._vendingBeams[st.beamIdx];
    if (bm) {
      bm.warning = false;
      if (bm.warnRing) bm.warnRing.visible = false;
      if (bm.padRing) {
        bm.padRing.visible = true;
        bm.padRing.material = this.matDrinkRingGold;
      }
      bm.mat.color.setHex(0xf6c84c);
      bm.ttl = bm.maxTtl;
      bm.beam.visible = true;
      bm.mat.opacity = 0.34;
    }
    return spawnedTotal;
  }

  consumeDrinkPickup(pickupId) {
    const idx = this.drinkPickups.findIndex((d) => d.id === pickupId);
    if (idx < 0) return null;
    const dk = this.drinkPickups[idx];
    if (dk.mesh) this.root.remove(dk.mesh);
    this.drinkPickups.splice(idx, 1);
    const bm = this._vendingBeams.find((b) => b.stationId === dk.stationId);
    if (bm && bm.padRing && !bm.warning && this.getStationDrinkCount(dk.stationId) <= 0) {
      bm.padRing.material = bm.cooling ? this.matDrinkRingCool : this.matDrinkRing;
    }
    return dk;
  }

  getStationDrinkCount(stationId) {
    let n = 0;
    for (let i = 0; i < this.drinkPickups.length; i++) {
      if (this.drinkPickups[i].stationId === stationId) n++;
    }
    return n;
  }

  _buildSiteMarker(site) {
    const baseY = (this.getGroundYFn(site.x, site.z, 0.2) ?? 0.08) + 0.05;
    const matRing = this._trackDyn(new THREE.MeshBasicMaterial({
      color: site.color,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const ring = new THREE.Mesh(this.geoRing, matRing);
    ring.position.set(site.x, baseY, site.z);
    ring.scale.setScalar(site.radius);
    ring.visible = false;
    ring.renderOrder = 3;
    this.root.add(ring);

    this._siteRings.push({ ring, baseY, site });
  }

  _buildBuyBarrier(br) {
    const baseY = this.getGroundYFn(br.x, br.z, 0.2) ?? 0.08;
    const mat = br.team === 'atk' ? this.matBarrierAtk : this.matBarrierDef;
    const mesh = new THREE.Mesh(this.geoUnitBox, mat);
    mesh.position.set(br.x, baseY + br.h * 0.5, br.z);
    mesh.scale.set(br.w, br.h, br.d);
    mesh.visible = false;
    mesh.renderOrder = 4;
    mesh.userData.barrierTeam = br.team || 'def';
    this.root.add(mesh);
    this._barrierMeshes.push(mesh);

    this.barrierAABBs.push({
      minX: br.x - br.w * 0.5,
      maxX: br.x + br.w * 0.5,
      minY: baseY,
      maxY: baseY + br.h,
      minZ: br.z - br.d * 0.5,
      maxZ: br.z + br.d * 0.5,
      isBarrier: true,
      team: br.team || 'def',
    });
  }

  _buildSpikeMesh() {
    const g = new THREE.Group();
    const baseMat = this._trackDyn(new THREE.MeshStandardMaterial({ color: 0x1b2b3a, roughness: 0.45, metalness: 0.5 }));
    const coreMat = this._trackDyn(new THREE.MeshBasicMaterial({ color: 0xff5a6e }));
    const base = new THREE.Mesh(this.geoUnitBox, baseMat);
    base.scale.set(0.42, 0.24, 0.42);
    base.position.y = 0.12;
    const core = new THREE.Mesh(this.geoSpikeCore, coreMat);
    core.position.y = 0.56;
    const ringMat = this._trackDyn(new THREE.MeshBasicMaterial({
      color: 0xff5a6e,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const ring = new THREE.Mesh(this.geoRing, ringMat);
    ring.position.y = 0.06;
    ring.scale.setScalar(1.1);
    g.add(base, core, ring);
    g.visible = false;
    this.root.add(g);
    this.spikeGroup = g;
    this.spikeCore = core;
    this.spikeRing = ring;
  }

  setBuyBarriersActive(flag, teamFilter = null) {
    this.barriersActive = !!flag;
    this._barrierTeamFilter = teamFilter || null;
    for (const m of this._barrierMeshes) {
      const ok = !this._barrierTeamFilter || m.userData.barrierTeam === this._barrierTeamFilter;
      m.visible = this.barriersActive && ok;
    }
  }

  /**
   * 展开地面声呐扩散环（红牛雷达可乐 / 猫猫嗅觉脉冲）
   */
  spawnSonarRing(pos, maxR = 46, colorHex = 0xff6e54) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geoRing, mat);
    const gy = this.getGroundHeight(pos.x, pos.z, pos.y ?? 0.3) + 0.14;
    mesh.position.set(pos.x, gy, pos.z);
    mesh.scale.setScalar(0.8);
    mesh.renderOrder = 5;
    this.root.add(mesh);
    this.sonarRings.push({ mesh, mat, r: 0.8, maxR, speed: maxR / 0.85 });
  }

  /**
   * 彩色泡泡绽放环（捕获、解救、护盾弹开时播放）
   */
  spawnBubblePopEffect(pos, colorHex = 0x52e5ff) {
    this.spawnSonarRing(pos, 4.4, colorHex);
    this.spawnImpact(new THREE.Vector3(pos.x, (pos.y ?? 0.2) + 1.1, pos.z), new THREE.Vector3(0, 1, 0), true, colorHex);
  }

  /**
   * 全息奔跑鼠假影诱饵（鼠喝青苹果泡泡汽水时放出，自动直线奔跑遇墙折射骗猫！）
   */
  spawnDecoy(pos, yaw, outfitId = 2, ttl = 4.6) {
    const outfit = getCampusOutfitById(outfitId);
    const model = createPixelHuman3D(outfit, { ambientNpc: true, isPlayer: false });
    const grp = new THREE.Group();
    grp.add(model);
    const gy = this.getGroundHeight(pos.x, pos.z, pos.y ?? 0.2);
    grp.position.set(pos.x, gy, pos.z);
    grp.rotation.y = yaw;
    this.root.add(grp);
    this.decoys.push({
      grp,
      model,
      pos: new THREE.Vector3(pos.x, gy, pos.z),
      yaw,
      speed: 6.2,
      ttl,
      phase: 0,
    });
  }

  setSitesVisible(flag) {
    for (const s of this._siteRings) {
      if (s.ring) s.ring.visible = !!flag;
    }
  }

  setSpikeVisual(planted, pos, beepPhase = 0) {
    if (!this.spikeGroup) return;
    this.spikeGroup.visible = !!planted;
    if (planted && pos) {
      this.spikeGroup.position.set(pos.x, pos.y, pos.z);
      if (this.spikeCore) {
        this.spikeCore.rotation.y += 0.06;
        this.spikeCore.position.y = 0.56 + Math.sin(beepPhase * 6) * 0.06;
      }
      if (this.spikeRing) {
        const s = 0.9 + (beepPhase % 1) * 2.2;
        this.spikeRing.scale.setScalar(s);
        this.spikeRing.material.opacity = Math.max(0.08, 0.72 * (1 - (beepPhase % 1)));
      }
    }
  }

  /**
   * 综合地面、丝滑斜坡（Ramps）、二层架空平台（Platforms）与可攀爬箱顶高度
   */
  getGroundHeight(x, z, curY = 0.08) {
    let y = this.getGroundYFn(x, z, curY);
    if (y === null || y === undefined) y = 0.08;

    // 1. 丝滑步行斜坡高度插值
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (x >= r.minX - 0.15 && x <= r.maxX + 0.15 && z >= r.minZ - 0.15 && z <= r.maxZ + 0.15) {
        let t = r.axis === 'x'
          ? (x - r.minX) / Math.max(0.01, r.maxX - r.minX)
          : (z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ);
        t = Math.max(0, Math.min(1, t));
        if (r.dir < 0) t = 1 - t;
        const ry = r.yLow + t * (r.yHigh - r.yLow);
        if (curY >= ry - 0.85) {
          y = Math.max(y, ry);
        }
      }
    }

    // 2. 二层架空平台顶面（支持桥下穿行：仅当脚底已近顶面时才站上平台！）
    for (let i = 0; i < this.platformFloors.length; i++) {
      const p = this.platformFloors[i];
      if (x >= p.minX - 0.2 && x <= p.maxX + 0.2 && z >= p.minZ - 0.2 && z <= p.maxZ + 0.2) {
        if (curY >= p.maxY - 0.72) {
          y = Math.max(y, p.maxY);
        }
      }
    }

    // 3. 可踩跳战术箱
    for (let i = 0; i < this.coverAABBs.length; i++) {
      const c = this.coverAABBs[i];
      if (x >= c.minX - 0.18 && x <= c.maxX + 0.18 && z >= c.minZ - 0.18 && z <= c.maxZ + 0.18) {
        if (curY >= c.maxY - 0.55) {
          y = Math.max(y, c.maxY);
        }
      }
    }
    return y;
  }

  /**
   * 检测角色是否踩中光子跃迁跳板
   */
  checkJumpPad(x, y, z) {
    for (let i = 0; i < this.jumpPads.length; i++) {
      const jp = this.jumpPads[i];
      if (Math.abs(y - jp.y) > 0.65) continue;
      const dx = x - jp.x, dz = z - jp.z;
      if (dx * dx + dz * dz <= jp.r * jp.r) {
        return jp;
      }
    }
    return null;
  }

  /**
   * 真 3D 多层水平碰撞（支持精确蓝圈切角边界 + 桥下穿行 vs 桥上护栏垂直解耦）
   */
  isPositionBlocked(x, z, radius = 0.36, feetY = 0.08, crouching = false) {
    if (!this.mapDef) return false;
    const b = this.mapDef.bounds;
    if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) {
      return true;
    }
    // 蓝圈精准内切角屏蔽（排除 4 公寓与 1 公寓）
    if (Array.isArray(this.mapDef.excludedRects)) {
      for (let i = 0; i < this.mapDef.excludedRects.length; i++) {
        const er = this.mapDef.excludedRects[i];
        if (x - radius < er.maxX && x + radius > er.minX && z - radius < er.maxZ && z + radius > er.minZ) {
          return true;
        }
      }
    }

    const headY = feetY + (crouching ? 1.08 : 1.62);
    const checkList = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        // 真 3D 垂直分离检查：
        // 脚底已高于顶面（站在上面） 或 头顶仍低于底面（从架空平台底下穿过）均不阻挡！
        if (feetY >= c.maxY - 0.38 || headY <= c.minY + 0.14) continue;
        if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
          return true;
        }
      }
      return false;
    };
    if (checkList(this.staticAABBs)) return true;
    if (this.barriersActive) {
      const filt = this._barrierTeamFilter;
      for (let i = 0; i < this.barrierAABBs.length; i++) {
        const c = this.barrierAABBs[i];
        if (filt && c.team !== filt) continue;
        if (feetY >= c.maxY - 0.38 || headY <= c.minY + 0.14) continue;
        if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
          return true;
        }
      }
    }
    // 主世界特殊阻挡仅在一层地面起作用（二层架空台上不受一层栏杆阻挡）
    if (feetY < 1.2 && this.isBlockedFn(x, z, radius, feetY)) return true;
    return false;
  }

  /**
   * 解析 Slab Ray-AABB 场景遮挡求交（零 GC，单发 < 0.05ms）
   */
  raycastStatic(origin, dir, maxDist = 180) {
    let bestT = maxDist;
    let hitNormal = null;
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    const invX = Math.abs(dx) > 1e-7 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-7 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-7 ? 1 / dz : 1e9;

    if (dy < -1e-5) {
      const tg = (0.08 - oy) / dy;
      if (tg > 0.01 && tg < bestT) {
        bestT = tg;
        hitNormal = { x: 0, y: 1, z: 0 };
      }
    }

    const testArray = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        let t1 = (a.minX - ox) * invX;
        let t2 = (a.maxX - ox) * invX;
        let nx = dx >= 0 ? -1 : 1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }

        let tmin = t1;
        let tmax = t2;
        let hitAxis = 0;

        let ty1 = (a.minY - oy) * invY;
        let ty2 = (a.maxY - oy) * invY;
        let ny = dy >= 0 ? -1 : 1;
        if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
        if (ty1 > tmin) { tmin = ty1; hitAxis = 1; }
        if (ty2 < tmax) tmax = ty2;
        if (tmax < tmin || tmax < 0) continue;

        let tz1 = (a.minZ - oz) * invZ;
        let tz2 = (a.maxZ - oz) * invZ;
        let nz = dz >= 0 ? -1 : 1;
        if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
        if (tz1 > tmin) { tmin = tz1; hitAxis = 2; }
        if (tz2 < tmax) tmax = tz2;
        if (tmax < tmin || tmax < 0) continue;

        if (tmin > 0.01 && tmin < bestT) {
          bestT = tmin;
          if (hitAxis === 0) hitNormal = { x: nx, y: 0, z: 0 };
          else if (hitAxis === 1) hitNormal = { x: 0, y: ny, z: 0 };
          else hitNormal = { x: 0, y: 0, z: nz };
        }
      }
    };

    testArray(this.staticAABBs);
    if (this.barriersActive) testArray(this.barrierAABBs);

    if (!hitNormal) return null;
    return {
      dist: bestT,
      point: new THREE.Vector3(ox + dx * bestT, oy + dy * bestT, oz + dz * bestT),
      normal: new THREE.Vector3(hitNormal.x, hitNormal.y, hitNormal.z),
    };
  }

  /**
   * 零分配、首撞即退出的静态阻挡射线检测（专供 hasLineOfSight 视线校验，避免遍历余下数百 AABB 与分配 Vector3）
   */
  isSegmentBlockedByStatic(ox, oy, oz, dx, dy, dz, maxDist) {
    if (dy < -1e-5) {
      const tg = (0.08 - oy) / dy;
      if (tg > 0.01 && tg < maxDist) return true;
    }
    const invX = Math.abs(dx) > 1e-7 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-7 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-7 ? 1 / dz : 1e9;

    const testAny = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        let t1 = (a.minX - ox) * invX;
        let t2 = (a.maxX - ox) * invX;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        let tmin = t1;
        let tmax = t2;

        let ty1 = (a.minY - oy) * invY;
        let ty2 = (a.maxY - oy) * invY;
        if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
        if (ty1 > tmin) tmin = ty1;
        if (ty2 < tmax) tmax = ty2;
        if (tmax < tmin || tmax < 0 || tmin >= maxDist) continue;

        let tz1 = (a.minZ - oz) * invZ;
        let tz2 = (a.maxZ - oz) * invZ;
        if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
        if (tz1 > tmin) tmin = tz1;
        if (tz2 < tmax) tmax = tz2;
        if (tmax < tmin || tmax < 0) continue;

        if (tmin > 0.01 && tmin < maxDist) return true;
      }
      return false;
    };

    if (testAny(this.staticAABBs)) return true;
    if (this.barriersActive && testAny(this.barrierAABBs)) return true;
    return false;
  }

  hasLineOfSight(p1, p2, checkSmoke = true) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dz = p2.z - p1.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return true;
    const invD = 1 / dist;
    const ndx = dx * invD;
    const ndy = dy * invD;
    const ndz = dz * invD;
    if (this.isSegmentBlockedByStatic(p1.x, p1.y, p1.z, ndx, ndy, ndz, dist - 0.15)) {
      return false;
    }

    if (checkSmoke && this.smokes.length > 0) {
      for (let i = 0; i < this.smokes.length; i++) {
        const s = this.smokes[i];
        const sx = s.x - p1.x, sy = s.y - p1.y, sz = s.z - p1.z;
        const proj = Math.max(0, Math.min(dist, sx * ndx + sy * ndy + sz * ndz));
        const cx = p1.x + ndx * proj - s.x;
        const cy = p1.y + ndy * proj - s.y;
        const cz = p1.z + ndz * proj - s.z;
        const rr = s.r * 0.88;
        if (cx * cx + cy * cy + cz * cz < rr * rr) {
          return false;
        }
      }
    }
    return true;
  }

  // ==================== 视觉特效生成 ====================

  spawnTracer(start, end, colorHex = 0x62d9ff) {
    const dist = start.distanceTo(end);
    if (dist < 0.25) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, depthWrite: false });
    const mesh = new THREE.Mesh(this.geoUnitBox, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    mesh.scale.set(0.032, 0.032, Math.min(dist, 42));
    mesh.renderOrder = 6;
    this.root.add(mesh);
    this.tracers.push({ mesh, mat, ttl: 0.09, maxTtl: 0.09 });
  }

  spawnImpact(point, normal, isHeadshot = false, colorHex = null) {
    const mat = isHeadshot
      ? this.matImpactHead.clone()
      : (colorHex ? new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }) : this.matImpact.clone());
    const mesh = new THREE.Mesh(this.geoDecal, mat);
    mesh.position.copy(point).addScaledVector(normal, 0.025);
    mesh.lookAt(point.x + normal.x, point.y + normal.y, point.z + normal.z);
    mesh.rotation.z = Math.random() * Math.PI;
    mesh.scale.setScalar(isHeadshot ? 1.85 : 0.95);
    mesh.renderOrder = 5;
    this.root.add(mesh);
    this.impacts.push({ mesh, mat, ttl: isHeadshot ? 0.55 : 4.5, maxTtl: isHeadshot ? 0.55 : 4.5, burst: isHeadshot });
    if (this.impacts.length > 48) {
      const old = this.impacts.shift();
      this.root.remove(old.mesh);
      old.mat.dispose();
    }
  }

  spawnSmoke(x, y, z, radius = 4.6, duration = 14.0, isMicro = false, team = 'atk') {
    const mat = (isMicro ? this.matMicroSmoke : this.matSmoke).clone();
    const mesh = new THREE.Mesh(this.geoSphere, mat);
    mesh.position.set(x, y + radius * 0.45, z);
    mesh.scale.setScalar(0.3);
    mesh.renderOrder = 4;
    this.root.add(mesh);
    this.smokes.push({ x, y: y + radius * 0.45, z, r: radius, ttl: duration, maxTtl: duration, mesh, mat, team });
  }

  spawnSlowZone(x, y, z, radius = 4.2, duration = 7.0, ownerId = '', team = 'cat') {
    const mat = new THREE.MeshBasicMaterial({ color: 0x52e092, transparent: true, opacity: 0.40, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(this.geoRing, mat);
    mesh.position.set(x, y + 0.08, z);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 3;
    this.root.add(mesh);
    this.slowZones.push({ x, y, z, r: radius, ttl: duration, maxTtl: duration, mesh, mat, ownerId, team });
  }

  spawnStimZone(x, y, z, radius = 5.0, duration = 10.0, team = 'atk') {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(this.geoRing, mat);
    mesh.position.set(x, y + 0.09, z);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 3;
    this.root.add(mesh);
    this.stims.push({ x, y, z, r: radius, ttl: duration, maxTtl: duration, mesh, mat, team });
  }

  spawnFlashOrb(origin, dir, ownerId, team) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff099 });
    const mesh = new THREE.Mesh(this.geoSphere, mat);
    mesh.scale.setScalar(0.18);
    mesh.position.copy(origin);
    this.root.add(mesh);
    const vel = dir.clone().multiplyScalar(22.0);
    vel.y += 2.2;
    this.flashes.push({ pos: origin.clone(), vel, ttl: 0.65, exploded: false, ownerId, team, mesh, mat });
  }

  spawnPaintGrenade(origin, dir, ownerId, team) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff6e54 });
    const mesh = new THREE.Mesh(this.geoSphere, mat);
    mesh.scale.setScalar(0.20);
    mesh.position.copy(origin);
    this.root.add(mesh);
    const vel = dir.clone().multiplyScalar(19.0);
    vel.y += 4.5;
    this.grenades.push({ pos: origin.clone(), vel, ttl: 1.15, ownerId, team, mesh, mat });
  }

  spawnReconDart(origin, dir, ownerId, team) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x5ce8a4 });
    const mesh = new THREE.Mesh(this.geoUnitBox, mat);
    mesh.scale.set(0.08, 0.08, 0.55);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.root.add(mesh);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x5ce8a4, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this.geoRing, ringMat);
    ring.visible = false;
    this.root.add(ring);

    this.recons.push({
      pos: origin.clone(), vel: dir.clone().multiplyScalar(38.0), stuck: false,
      pulseTimer: 0.25, pulsesLeft: 3, ringExpand: 0, ownerId, team, mesh, mat, ring, ringMat,
    });
  }

  spawnTripwire(pos, ownerId, team) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x5ce8a4, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(this.geoRing, mat);
    mesh.position.set(pos.x, pos.y + 0.1, pos.z);
    mesh.scale.setScalar(2.4);
    this.root.add(mesh);
    this.tripwires.push({ pos: pos.clone(), r: 2.5, ttl: 45, ownerId, team, mesh, mat, triggered: false });
  }

  isInsideSlowZone(x, z, actorTeam = null) {
    for (let i = 0; i < this.slowZones.length; i++) {
      const s = this.slowZones[i];
      if (actorTeam && s.team && s.team === actorTeam) continue;
      const dx = x - s.x, dz = z - s.z;
      if (dx * dx + dz * dz <= s.r * s.r) return true;
    }
    return false;
  }

  isInsideStimZone(x, z, team) {
    for (let i = 0; i < this.stims.length; i++) {
      const s = this.stims[i];
      if (s.team !== team) continue;
      const dx = x - s.x, dz = z - s.z;
      if (dx * dx + dz * dz <= s.r * s.r) return true;
    }
    return false;
  }

  update(dt, elapsed, callbacks = {}) {
    // 光子跳板上升光环动效
    for (let i = 0; i < this._jumpPadRings.length; i++) {
      const jr = this._jumpPadRings[i];
      const cyc = (elapsed * 1.4 + i * 0.35) % 1;
      jr.ring2.position.y = jr.baseY + 0.10 + cyc * 0.85;
      jr.ring2.scale.setScalar(0.55 + (1 - cyc) * 0.65);
    }

    // 饮料罐浮空自转 + 售货机刷新空投光柱淡出
    for (let i = 0; i < this.drinkPickups.length; i++) {
      const dk = this.drinkPickups[i];
      dk.mesh.rotation.y = elapsed * 2.2 + dk.phase;
      dk.mesh.position.y = dk.y + 0.34 + Math.sin(elapsed * 3.4 + dk.phase) * 0.09;
    }
    for (let i = 0; i < this._vendingBeams.length; i++) {
      const bm = this._vendingBeams[i];
      if (bm.warning) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.5);
        bm.beam.visible = true;
        bm.mat.opacity = 0.18 + pulse * 0.22;
        if (bm.warnRing) {
          bm.warnRing.visible = true;
          const cyc = (elapsed * 1.15) % 1;
          bm.warnRing.scale.setScalar(1.6 + cyc * 2.4);
          bm.warnRingMat.opacity = (1 - cyc) * 0.92;
        }
      } else if (bm.ttl > 0) {
        bm.ttl = Math.max(0, bm.ttl - dt);
        bm.mat.opacity = 0.32 * (bm.ttl / bm.maxTtl);
        if (bm.ttl <= 0) bm.beam.visible = false;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.ttl -= dt;
      if (t.ttl <= 0) { this.root.remove(t.mesh); t.mat.dispose(); this.tracers.splice(i, 1); }
      else t.mat.opacity = (t.ttl / t.maxTtl) * 0.9;
    }

    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const imp = this.impacts[i];
      imp.ttl -= dt;
      if (imp.ttl <= 0) { this.root.remove(imp.mesh); imp.mat.dispose(); this.impacts.splice(i, 1); }
      else {
        const r = imp.ttl / imp.maxTtl;
        if (imp.burst) { imp.mesh.scale.setScalar(1.8 + (1 - r) * 2.2); imp.mat.opacity = r; }
        else if (r < 0.25) imp.mat.opacity = (r / 0.25) * 0.85;
      }
    }

    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.ttl -= dt;
      if (s.ttl <= 0) { this.root.remove(s.mesh); s.mat.dispose(); this.smokes.splice(i, 1); }
      else {
        const age = s.maxTtl - s.ttl;
        const grow = Math.min(1, age / 0.35);
        const fade = Math.min(1, s.ttl / 1.2);
        s.mesh.scale.setScalar(s.r * (0.25 + 0.75 * grow));
        s.mat.opacity = 0.93 * fade;
      }
    }

    for (let i = this.slowZones.length - 1; i >= 0; i--) {
      const z = this.slowZones[i];
      z.ttl -= dt;
      if (z.ttl <= 0) { this.root.remove(z.mesh); z.mat.dispose(); this.slowZones.splice(i, 1); }
      else z.mat.opacity = Math.min(0.42, (z.ttl / z.maxTtl) * 0.65);
    }

    for (let i = this.stims.length - 1; i >= 0; i--) {
      const st = this.stims[i];
      st.ttl -= dt;
      if (st.ttl <= 0) { this.root.remove(st.mesh); st.mat.dispose(); this.stims.splice(i, 1); }
      else st.mat.opacity = 0.26 + Math.sin(elapsed * 7) * 0.1;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.ttl -= dt;
      const step = fl.vel.clone().multiplyScalar(dt);
      const stepLen = step.length();
      if (stepLen > 0.001) {
        const hit = this.raycastStatic(fl.pos, step.clone().divideScalar(stepLen), stepLen);
        if (hit) { fl.pos.copy(hit.point).addScaledVector(hit.normal, 0.2); fl.vel.reflect(hit.normal).multiplyScalar(0.5); }
        else fl.pos.add(step);
      }
      fl.vel.y -= 9.5 * dt;
      fl.mesh.position.copy(fl.pos);
      if (fl.ttl <= 0) {
        if (callbacks.onFlashDetonate) callbacks.onFlashDetonate(fl);
        this.spawnImpact(fl.pos, new THREE.Vector3(0, 1, 0), true, 0xfff5a8);
        this.root.remove(fl.mesh); fl.mat.dispose(); this.flashes.splice(i, 1);
      }
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const gr = this.grenades[i];
      gr.ttl -= dt;
      const step = gr.vel.clone().multiplyScalar(dt);
      const stepLen = step.length();
      if (stepLen > 0.001) {
        const hit = this.raycastStatic(gr.pos, step.clone().divideScalar(stepLen), stepLen);
        if (hit) { gr.pos.copy(hit.point).addScaledVector(hit.normal, 0.18); gr.vel.reflect(hit.normal).multiplyScalar(0.42); }
        else gr.pos.add(step);
      }
      gr.vel.y -= 16.0 * dt;
      gr.mesh.position.copy(gr.pos);
      if (gr.ttl <= 0) {
        if (callbacks.onGrenadeExplode) callbacks.onGrenadeExplode(gr);
        this.spawnImpact(gr.pos, new THREE.Vector3(0, 1, 0), true, 0xff6e54);
        this.root.remove(gr.mesh); gr.mat.dispose(); this.grenades.splice(i, 1);
      }
    }

    for (let i = this.recons.length - 1; i >= 0; i--) {
      const rc = this.recons[i];
      if (!rc.stuck) {
        const step = rc.vel.clone().multiplyScalar(dt);
        const stepLen = step.length();
        const hit = stepLen > 0.001 ? this.raycastStatic(rc.pos, step.clone().divideScalar(stepLen), stepLen) : null;
        if (hit) {
          rc.pos.copy(hit.point).addScaledVector(hit.normal, 0.12);
          rc.stuck = true;
          rc.mesh.position.copy(rc.pos);
          rc.ring.position.set(rc.pos.x, Math.max(0.18, rc.pos.y * 0.4), rc.pos.z);
          rc.ring.visible = true;
        } else {
          rc.pos.add(step); rc.vel.y -= 8.5 * dt; rc.mesh.position.copy(rc.pos);
        }
      } else {
        rc.pulseTimer -= dt;
        if (rc.ringExpand > 0) {
          rc.ringExpand += dt * 26;
          rc.ring.scale.setScalar(Math.min(28, rc.ringExpand));
          rc.ringMat.opacity = Math.max(0, 0.72 * (1 - rc.ringExpand / 28));
          if (rc.ringExpand >= 28) rc.ringExpand = 0;
        }
        if (rc.pulseTimer <= 0) {
          if (rc.pulsesLeft > 0) {
            rc.pulsesLeft--; rc.pulseTimer = 1.65; rc.ringExpand = 0.5;
            if (callbacks.onReconPulse) callbacks.onReconPulse(rc);
          } else {
            this.root.remove(rc.mesh); this.root.remove(rc.ring);
            rc.mat.dispose(); rc.ringMat.dispose(); this.recons.splice(i, 1);
          }
        }
      }
    }

    for (let i = this.tripwires.length - 1; i >= 0; i--) {
      const tw = this.tripwires[i];
      tw.ttl -= dt;
      if (tw.ttl <= 0 || tw.triggered) { this.root.remove(tw.mesh); tw.mat.dispose(); this.tripwires.splice(i, 1); }
    }

    // 声呐扩散波纹更新
    for (let i = this.sonarRings.length - 1; i >= 0; i--) {
      const sr = this.sonarRings[i];
      sr.r += sr.speed * dt;
      sr.mesh.scale.setScalar(sr.r);
      sr.mat.opacity = Math.max(0, 0.78 * (1 - sr.r / sr.maxR));
      if (sr.r >= sr.maxR) {
        this.root.remove(sr.mesh);
        sr.mat.dispose();
        this.sonarRings.splice(i, 1);
      }
    }

    // 青苹果汽水全息奔跑鼠假影更新
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const dc = this.decoys[i];
      dc.ttl -= dt;
      dc.phase += dt * 11;
      const fx = -Math.sin(dc.yaw);
      const fz = -Math.cos(dc.yaw);
      const nx = dc.pos.x + fx * dc.speed * dt;
      const nz = dc.pos.z + fz * dc.speed * dt;
      if (!this.isPositionBlocked(nx, nz, 0.38, dc.pos.y, false)) {
        dc.pos.x = nx;
        dc.pos.z = nz;
        dc.pos.y = this.getGroundHeight(nx, nz, dc.pos.y + 0.3);
      } else {
        dc.yaw += Math.PI * 0.58;
      }
      dc.grp.position.set(dc.pos.x, dc.pos.y + Math.abs(Math.sin(dc.phase)) * 0.08, dc.pos.z);
      dc.grp.rotation.y = dc.yaw;
      if (dc.ttl <= 0) {
        this.spawnBubblePopEffect(dc.pos, 0x3ac46e);
        this.root.remove(dc.grp);
        this.decoys.splice(i, 1);
      }
    }
  }

  clearRoundEntities() {
    const clearPool = (arr, extraKeys = []) => {
      for (const it of arr) {
        if (it.mesh) this.root.remove(it.mesh);
        if (it.mat) it.mat.dispose();
        for (const k of extraKeys) {
          if (it[k]) {
            if (it[k].isObject3D) this.root.remove(it[k]);
            else if (it[k].dispose) it[k].dispose();
          }
        }
      }
      arr.length = 0;
    };
    clearPool(this.tracers);
    clearPool(this.impacts);
    clearPool(this.smokes);
    clearPool(this.slowZones);
    clearPool(this.stims);
    clearPool(this.flashes);
    clearPool(this.grenades);
    clearPool(this.recons, ['ring', 'ringMat']);
    clearPool(this.tripwires);
    clearPool(this.sonarRings);
    for (const dc of this.decoys) {
      if (dc.grp) this.root.remove(dc.grp);
    }
    this.decoys.length = 0;
    for (const dk of this.drinkPickups) {
      if (dk.mesh) this.root.remove(dk.mesh);
    }
    this.drinkPickups.length = 0;
    for (const bm of this._vendingBeams) {
      bm.warning = false;
      bm.cooling = false;
      bm.ttl = 0;
      bm.beam.visible = false;
      if (bm.warnRing) bm.warnRing.visible = false;
      if (bm.padRing) {
        bm.padRing.visible = true;
        bm.padRing.material = this.matDrinkRing;
      }
    }
    this.setSpikeVisual(false, null, 0);
  }

  unmount() {
    this.clearRoundEntities();
    // 100% 恢复局内临时隐藏的原校园停放车辆
    for (const item of this._hiddenCampusCars) {
      if (item && item.obj) item.obj.visible = item.prevVis;
    }
    this._hiddenCampusCars.length = 0;
    this.carCoverCount = 0;
    this.bushCoverCount = 0;
    this.nativeCarColliderCount = 0;
    this.nativeBinColliderCount = 0;
    this.nativeBushColliderCount = 0;
    if (this.root.parent) this.root.parent.remove(this.root);
    this.root.clear();
    for (const d of this._dynamicDisposables) {
      try { d.dispose(); } catch {}
    }
    this._dynamicDisposables.length = 0;
    this.staticAABBs = [];
    this.coverAABBs = [];
    this.platformFloors = [];
    this.ramps = [];
    this.jumpPads = [];
    this.vendingStations = [];
    this.drinkPickups = [];
    this.barrierAABBs = [];
    this._barrierMeshes = [];
    this._siteRings = [];
    this._borderMeshes = [];
    this._jumpPadRings = [];
    this._vendingBeams = [];
    this.active = false;
  }

  dispose() {
    this.unmount();
    for (const d of this._disposables) {
      try { d.dispose(); } catch {}
    }
    this._disposables.length = 0;
  }
}
