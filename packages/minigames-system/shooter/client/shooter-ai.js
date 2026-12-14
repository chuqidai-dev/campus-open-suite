import * as THREE from '../../../../vendor/three/build/three.module.js';
import { applyStridePose, createPixelHuman3D, getCampusOutfitById, resetNeutralPose } from '../../../avatar-studio/src/character.js';
import { CAMPUS_HEDGE_MAT } from '../../../world-kits/src/campus-materials.js';
import {
  AI_DIFFICULTIES,
  BOT_NAMES_CAT,
  BOT_NAMES_MOUSE,
  CAT_OUTFIT_IDS,
  DRINK_CATALOG,
  MOUSE_OUTFIT_IDS,
  ROLE_CONFIG,
  VENDING_RULES,
} from './shooter-config.js';

/**
 * 《猫鼠北航 · BUAA CAT & MOUSE》3D 角色视觉工坊 + 双阵营智能 AI 管理器
 * - 零枪械、零自定义 Shader：为所有角色（本地第三人称化身 / 远端真人 / AI）统一装配：
 *   ① 呆萌像素猫耳+晃动猫尾+发光泡泡网兜（猫皇带金冠） / 圆耳像素鼠耳+小圆尾；
 *   ② 泡泡禁闭透明球、金光泡泡护盾、极速脚底光环、光学隐身幽灵虚影（零污染共享材质！）、
 *      迷你/巨化平滑缩放、校园实景道具伪装（灌木/垃圾桶/快递箱）、雷达穿墙定位标与挑衅气泡。
 * - 猫 AI：北街热身 → 巡逻排查草丛与贩卖机 → 追击/会被青苹果假影诱饵骗走 → 冲刺扑抓 + 喝属性饮料
 * - 鼠 AI：开局抢躲灌木与车后 → 猫靠近自动反方向逃跑 + 关键时刻拧开饮料隐身/加速/放假影 → 主动营救泡泡队友！
 */

export class ShooterBotManager {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;
    this.bots = [];
    this.localVisual = null;
    this.adj = new Map();
    this.bushSpots = [];
    this._soundEvents = [];
    this._disposables = [];
    this._initSharedAssets();
  }

  _track(res) {
    if (res) this._disposables.push(res);
    return res;
  }

  _initSharedAssets() {
    // 严格对齐 character.js 体素单位 U = 0.055m（全纯体素方块 BoxGeometry，零圆滑塑料圆柱/圆锥，融入全校水彩像素画风）
    const U = 0.055;
    this._U = U;

    // 1. 毛绒发箍主体（贴合发顶与双鬓）
    this.geoBandTop = this._track(new THREE.BoxGeometry(7.25 * U, 0.60 * U, 1.12 * U));
    this.geoBandSide = this._track(new THREE.BoxGeometry(0.48 * U, 1.82 * U, 0.98 * U));
    this.geoBandStripe = this._track(new THREE.BoxGeometry(0.54 * U, 0.14 * U, 1.16 * U));

    // 2. 暖杏橘猫耳体素阶梯块（4 阶饱满软萌猫耳 + 粉内耳 + 奶油耳毛 + 虎斑背纹）
    this.geoCatBase = this._track(new THREE.BoxGeometry(2.38 * U, 0.94 * U, 1.08 * U));
    this.geoCatMid = this._track(new THREE.BoxGeometry(1.82 * U, 0.92 * U, 0.96 * U));
    this.geoCatUp = this._track(new THREE.BoxGeometry(1.18 * U, 0.74 * U, 0.84 * U));
    this.geoCatTip = this._track(new THREE.BoxGeometry(0.66 * U, 0.46 * U, 0.72 * U));
    this.geoCatInLo = this._track(new THREE.BoxGeometry(1.32 * U, 0.90 * U, 0.24 * U));
    this.geoCatInHi = this._track(new THREE.BoxGeometry(0.76 * U, 0.68 * U, 0.24 * U));
    this.geoCatTuft = this._track(new THREE.BoxGeometry(0.62 * U, 0.44 * U, 0.34 * U));
    this.geoCatBackBar = this._track(new THREE.BoxGeometry(1.22 * U, 0.38 * U, 0.16 * U));

    // 3. 迷你蝴蝶结与小金铃铛（点缀发箍侧边，正背面皆萌）
    this.geoBowWing = this._track(new THREE.BoxGeometry(0.68 * U, 0.46 * U, 0.32 * U));
    this.geoBowKnot = this._track(new THREE.BoxGeometry(0.40 * U, 0.40 * U, 0.40 * U));
    this.geoBell = this._track(new THREE.BoxGeometry(0.48 * U, 0.48 * U, 0.48 * U));

    // 4. 猫皇像素迷你金冠（3 阶齿尖 + 红宝石点缀，嵌于双猫耳之间）
    this.geoCrownBase = this._track(new THREE.BoxGeometry(2.45 * U, 0.56 * U, 1.50 * U));
    this.geoCrownProngM = this._track(new THREE.BoxGeometry(0.62 * U, 0.78 * U, 0.48 * U));
    this.geoCrownProngS = this._track(new THREE.BoxGeometry(0.52 * U, 0.54 * U, 0.46 * U));
    this.geoCrownGem = this._track(new THREE.BoxGeometry(0.42 * U, 0.42 * U, 0.24 * U));

    // 5. 奶霜圆耳鼠体素圆盘块（3 叠层体素像素圆，错层厚度杜绝共面闪烁 + 背面绒垫 + 樱粉内耳像素圆 + 高光毛点）
    this.geoMouseCore = this._track(new THREE.BoxGeometry(2.38 * U, 2.38 * U, 0.92 * U));
    this.geoMouseCapV = this._track(new THREE.BoxGeometry(1.48 * U, 2.96 * U, 0.84 * U));
    this.geoMouseCapH = this._track(new THREE.BoxGeometry(2.96 * U, 1.48 * U, 0.80 * U));
    this.geoMouseBack = this._track(new THREE.BoxGeometry(1.66 * U, 1.66 * U, 0.22 * U));
    this.geoMouseInCore = this._track(new THREE.BoxGeometry(1.42 * U, 1.42 * U, 0.24 * U));
    this.geoMouseInV = this._track(new THREE.BoxGeometry(0.86 * U, 1.84 * U, 0.20 * U));
    this.geoMouseInH = this._track(new THREE.BoxGeometry(1.84 * U, 0.86 * U, 0.16 * U));
    this.geoMouseDot = this._track(new THREE.BoxGeometry(0.40 * U, 0.40 * U, 0.16 * U));

    // 6. 翘尾体素猫尾 & 小巧鼠尾
    this.geoCatTail1 = this._track(new THREE.BoxGeometry(1.05 * U, 1.05 * U, 2.6 * U));
    this.geoCatTail2 = this._track(new THREE.BoxGeometry(0.98 * U, 2.6 * U, 1.05 * U));
    this.geoCatTailTip = this._track(new THREE.BoxGeometry(1.06 * U, 1.15 * U, 1.12 * U));
    this.geoCatTailBand = this._track(new THREE.BoxGeometry(1.12 * U, 0.56 * U, 1.12 * U));
    this.geoMouseTail1 = this._track(new THREE.BoxGeometry(0.58 * U, 0.58 * U, 2.3 * U));
    this.geoMouseTail2 = this._track(new THREE.BoxGeometry(0.50 * U, 1.55 * U, 0.58 * U));

    this.geoRing = this._track(new THREE.RingGeometry(0.38, 0.50, 22));
    this.geoRing.rotateX(-Math.PI / 2);
    this.geoSpeedRing = this._track(new THREE.RingGeometry(0.54, 0.68, 22));
    this.geoSpeedRing.rotateX(-Math.PI / 2);
    this.geoBubble = this._track(new THREE.SphereGeometry(1.06, 20, 16));
    this.geoShield = this._track(new THREE.SphereGeometry(0.84, 16, 12));
    this.geoReveal = this._track(new THREE.OctahedronGeometry(0.28, 0));

    // 光学隐身专用半透明幽灵剪影（避免篡改 ambientNpc 共享材质！）
    this.geoGhostHead = this._track(new THREE.BoxGeometry(0.34, 0.34, 0.34));
    this.geoGhostBody = this._track(new THREE.BoxGeometry(0.42, 0.62, 0.24));
    this.geoGhostLeg = this._track(new THREE.BoxGeometry(0.16, 0.58, 0.18));

    // 校园实景伪装道具几何体
    this.geoBushMain = this._track(new THREE.BoxGeometry(1.55, 1.12, 1.38));
    this.geoBushTop = this._track(new THREE.BoxGeometry(1.38, 0.22, 1.22));
    this.geoBinBody = this._track(new THREE.BoxGeometry(0.62, 0.96, 0.52));
    this.geoBinLid = this._track(new THREE.BoxGeometry(0.66, 0.12, 0.56));
    this.geoBoxMain = this._track(new THREE.BoxGeometry(0.82, 0.72, 0.72));
    this.geoBoxTape = this._track(new THREE.BoxGeometry(0.84, 0.08, 0.16));

    // 全校低饱和温柔水彩像素色盘（flatShading: true + 高粗糙哑光，自动融入 pixel-shading 暖光冷影与铅笔描边）
    const mkVoxelMat = (hex, roughness = 0.92, extra = {}) =>
      this._track(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.0, flatShading: true, ...extra }));

    this.matCatFur = mkVoxelMat(0xeb9e5c, 0.92);
    this.matCatFurDark = mkVoxelMat(0xc8793b, 0.94);
    this.matCatCream = mkVoxelMat(0xfff2dc, 0.92);
    this.matEarPink = mkVoxelMat(0xf4b2bf, 0.92);
    this.matCatRibbon = mkVoxelMat(0xd65b6b, 0.88);
    this.matMouseFur = mkVoxelMat(0xebdfd0, 0.92);
    this.matMouseRim = mkVoxelMat(0xc8b8a2, 0.94);
    this.matMouseBow = mkVoxelMat(0xefc862, 0.88);
    this.matMouseTailTip = mkVoxelMat(0xf7ccd5, 0.92);
    this.matCrownGold = mkVoxelMat(0xf0c858, 0.58, { metalness: 0.22, emissive: 0x5c3e08, emissiveIntensity: 0.24 });

    this.matRingCat = this._track(new THREE.MeshBasicMaterial({ color: 0xff9d3b, transparent: true, opacity: 0.80, side: THREE.DoubleSide, depthWrite: false }));
    this.matRingMouse = this._track(new THREE.MeshBasicMaterial({ color: 0x42e0a4, transparent: true, opacity: 0.80, side: THREE.DoubleSide, depthWrite: false }));
    this.matRingSpeed = this._track(new THREE.MeshBasicMaterial({ color: 0x4fd2ff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }));
    this.matBubble = this._track(new THREE.MeshStandardMaterial({
      color: 0x74eeff,
      emissive: 0x227996,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }));
    this.matBubbleInfect = this._track(new THREE.MeshStandardMaterial({
      color: 0xffa84c,
      emissive: 0x7a3a08,
      emissiveIntensity: 0.48,
      roughness: 0.18,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }));
    this.matShield = this._track(new THREE.MeshBasicMaterial({
      color: 0xf6c84c,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.matGhostAlly = this._track(new THREE.MeshBasicMaterial({
      color: 0xa6f2ff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }));
    this.matGhostEnemyNear = this._track(new THREE.MeshBasicMaterial({
      color: 0xd4f7ff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }));
    this.matRevealCat = this._track(new THREE.MeshBasicMaterial({ color: 0xff6e54, depthTest: false, transparent: true, opacity: 0.92 }));
    this.matRevealMouse = this._track(new THREE.MeshBasicMaterial({ color: 0x42e0a4, depthTest: false, transparent: true, opacity: 0.92 }));
    this.matRescueBeacon = this._track(new THREE.MeshBasicMaterial({ color: 0x5ce8ff, depthTest: false, transparent: true, opacity: 0.95 }));

    this.matBushTop = this._track(new THREE.MeshStandardMaterial({ color: 0x6bbe56, roughness: 0.90 }));
    this.matBinBlue = this._track(new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.56 }));
    this.matBinLid = this._track(new THREE.MeshStandardMaterial({ color: 0x1e3854, roughness: 0.62 }));
    this.matBoxBrown = this._track(new THREE.MeshStandardMaterial({ color: 0xc99c66, roughness: 0.85 }));
    this.matBoxTape = this._track(new THREE.MeshStandardMaterial({ color: 0xe8d5b0, roughness: 0.62 }));
  }

  _buildCharacterVisual(outfitId, team, isAlphaCat = false) {
    const U = this._U || 0.055;
    const root = new THREE.Group();

    const bodyScaleGroup = new THREE.Group();
    root.add(bodyScaleGroup);

    const baseOutfit = getCampusOutfitById(outfitId ?? 2);
    // 卸除冲突的大帽檐（鸭舌帽/渔夫帽/毛线帽），露出清爽像素发型以便猫鼠毛绒发箍 0mm 严丝合缝贴合头顶
    const human = createPixelHuman3D({
      ...baseOutfit,
      headwearStyle: 'none',
      ambientNpc: true,
      isPlayer: false,
    });
    // createPixelHuman3D 默认面朝 +Z，而猫鼠控制器 yaw=0 面朝 -Z；旋转 PI 使其严格同向
    human.rotation.y = Math.PI;
    bodyScaleGroup.add(human);

    const limbs = human.userData?.limbs || {};
    const headParent = limbs.headGroup || bodyScaleGroup;
    const bodyParent = limbs.upperBody || bodyScaleGroup;
    const hairCrownY = baseOutfit.hairStyle === 'crew' ? 7.35 * U : 7.88 * U;

    // 1. 暖杏橘猫毛绒发箍（直接挂接 headGroup，随头自然起伏，+Z 朝脸前）
    const catHeadGear = new THREE.Group();
    const catBandTop = new THREE.Mesh(this.geoBandTop, this.matCatFurDark);
    catBandTop.position.set(0, hairCrownY + 0.20 * U, 0.20 * U);
    catHeadGear.add(catBandTop);
    for (const sx of [-1, 1]) {
      const bSide = new THREE.Mesh(this.geoBandSide, this.matCatFurDark);
      bSide.position.set(sx * 3.55 * U, hairCrownY - 0.68 * U, 0.20 * U);
      const bStr = new THREE.Mesh(this.geoBandStripe, this.matCatCream);
      bStr.position.set(sx * 0.72 * U, hairCrownY + 0.46 * U, 0.20 * U);
      catHeadGear.add(bSide, bStr);
    }

    const catEarPivots = [];
    for (const sx of [-1, 1]) {
      const ep = new THREE.Group();
      ep.position.set(sx * 2.22 * U, hairCrownY + 0.36 * U, 0.20 * U);
      ep.rotation.set(0.08, -sx * 0.14, -sx * 0.16);
      ep.userData.baseRotZ = -sx * 0.16;

      const tBase = new THREE.Mesh(this.geoCatBase, this.matCatFur);
      tBase.position.set(0, 0.42 * U, 0);
      const tMid = new THREE.Mesh(this.geoCatMid, this.matCatFur);
      tMid.position.set(0, 1.28 * U, 0);
      const tUp = new THREE.Mesh(this.geoCatUp, this.matCatFur);
      tUp.position.set(0, 2.04 * U, 0);
      const tTip = new THREE.Mesh(this.geoCatTip, this.matCatFurDark);
      tTip.position.set(0, 2.58 * U, 0);

      // 正面樱粉内耳 + 奶油绒毛簇（软萌核心细节）
      const inLo = new THREE.Mesh(this.geoCatInLo, this.matEarPink);
      inLo.position.set(0, 0.72 * U, 0.48 * U);
      const inHi = new THREE.Mesh(this.geoCatInHi, this.matEarPink);
      inHi.position.set(0, 1.44 * U, 0.44 * U);
      const tuft = new THREE.Mesh(this.geoCatTuft, this.matCatCream);
      tuft.position.set(-sx * 0.46 * U, 0.42 * U, 0.54 * U);

      // 背面暖棕虎斑纹（第三人称背视也超精致）
      const backBar = new THREE.Mesh(this.geoCatBackBar, this.matCatFurDark);
      backBar.position.set(0, 1.22 * U, -0.49 * U);

      ep.add(tBase, tMid, tUp, tTip, inLo, inHi, tuft, backBar);
      catHeadGear.add(ep);
      catEarPivots.push(ep);
    }

    // 发箍右侧耳根迷你小蝴蝶结 + 小金铃铛（贴右耳内前根，与猫皇金冠零碰撞）
    const catBow = new THREE.Group();
    catBow.position.set(1.82 * U, hairCrownY + 0.62 * U, 0.78 * U);
    catBow.rotation.set(0.10, -0.20, -0.16);
    const bwL = new THREE.Mesh(this.geoBowWing, this.matCatRibbon);
    bwL.position.set(-0.44 * U, 0.04 * U, 0);
    bwL.rotation.z = 0.22;
    const bwR = new THREE.Mesh(this.geoBowWing, this.matCatRibbon);
    bwR.position.set(0.44 * U, 0.04 * U, 0);
    bwR.rotation.z = -0.22;
    const bKnot = new THREE.Mesh(this.geoBowKnot, this.matCatRibbon);
    const bell = new THREE.Mesh(this.geoBell, this.matCrownGold);
    bell.position.set(0, -0.42 * U, 0.06 * U);
    catBow.add(bwL, bwR, bKnot, bell);
    catHeadGear.add(catBow);

    // 猫皇迷你像素金冠（精巧嵌于双耳正中）
    const alphaCrown = new THREE.Group();
    alphaCrown.position.set(0, hairCrownY + 0.52 * U, 0.22 * U);
    const cBase = new THREE.Mesh(this.geoCrownBase, this.matCrownGold);
    cBase.position.set(0, 0.26 * U, 0);
    const cMid = new THREE.Mesh(this.geoCrownProngM, this.matCrownGold);
    cMid.position.set(0, 0.88 * U, 0.42 * U);
    const cL = new THREE.Mesh(this.geoCrownProngS, this.matCrownGold);
    cL.position.set(-0.88 * U, 0.76 * U, 0.34 * U);
    const cR = new THREE.Mesh(this.geoCrownProngS, this.matCrownGold);
    cR.position.set(0.88 * U, 0.76 * U, 0.34 * U);
    const cBack = new THREE.Mesh(this.geoCrownProngS, this.matCrownGold);
    cBack.position.set(0, 0.72 * U, -0.46 * U);
    const cGem = new THREE.Mesh(this.geoCrownGem, this.matCatRibbon);
    cGem.position.set(0, 0.30 * U, 0.76 * U);
    alphaCrown.add(cBase, cMid, cL, cR, cBack, cGem);
    alphaCrown.visible = !!isAlphaCat;
    catHeadGear.add(alphaCrown);

    catHeadGear.visible = team === 'cat';
    headParent.add(catHeadGear);

    // 猫猫翘起虎斑体素尾（挂接 upperBody 后腰，奔跑前倾自然跟随）
    const catTail = new THREE.Group();
    catTail.position.set(0, 1.2 * U, -1.9 * U);
    const ct1 = new THREE.Mesh(this.geoCatTail1, this.matCatFur);
    ct1.position.set(0, 0.25 * U, -1.2 * U);
    ct1.rotation.x = 0.28;
    const ct2 = new THREE.Mesh(this.geoCatTail2, this.matCatFur);
    ct2.position.set(0, 1.85 * U, -2.55 * U);
    ct2.rotation.x = -0.22;
    const ctBand = new THREE.Mesh(this.geoCatTailBand, this.matCatFurDark);
    ctBand.position.set(0, 1.85 * U, -2.55 * U);
    ctBand.rotation.x = -0.22;
    const ctTip = new THREE.Mesh(this.geoCatTailTip, this.matCatCream);
    ctTip.position.set(0, 3.25 * U, -2.85 * U);
    catTail.add(ct1, ct2, ctBand, ctTip);
    catTail.visible = team === 'cat';
    bodyParent.add(catTail);

    // 猫方空手追捕，无手持杂物
    const catGear = new THREE.Group();
    catGear.visible = team === 'cat';
    bodyScaleGroup.add(catGear);

    // 2. 奶霜圆耳鼠毛绒发箍（3 阶饱满体素圆耳 + 樱粉内耳 + 奶酪黄小蝴蝶结）
    const mouseHeadGear = new THREE.Group();
    const mBandTop = new THREE.Mesh(this.geoBandTop, this.matMouseRim);
    mBandTop.position.set(0, hairCrownY + 0.19 * U, 0.20 * U);
    mouseHeadGear.add(mBandTop);
    for (const sx of [-1, 1]) {
      const mSide = new THREE.Mesh(this.geoBandSide, this.matMouseRim);
      mSide.position.set(sx * 3.55 * U, hairCrownY - 0.68 * U, 0.20 * U);
      mouseHeadGear.add(mSide);
    }

    const mouseEarPivots = [];
    for (const sx of [-1, 1]) {
      const ep = new THREE.Group();
      ep.position.set(sx * 2.52 * U, hairCrownY + 0.26 * U, 0.20 * U);
      ep.rotation.set(0.06, -sx * 0.20, -sx * 0.26);
      ep.userData.baseRotZ = -sx * 0.26;

      // 饱满像素圆耳主体（无共面 Z-fighting：84u vs 92u 厚度阶梯）
      const mCore = new THREE.Mesh(this.geoMouseCore, this.matMouseFur);
      mCore.position.set(0, 1.24 * U, 0);
      const mCapV = new THREE.Mesh(this.geoMouseCapV, this.matMouseFur);
      mCapV.position.set(0, 1.24 * U, 0);
      const mCapH = new THREE.Mesh(this.geoMouseCapH, this.matMouseFur);
      mCapH.position.set(0, 1.24 * U, 0);

      // 背面暖饼干色毛绒垫（第三人称背后看也圆润精致！）
      const mBack = new THREE.Mesh(this.geoMouseBack, this.matMouseRim);
      mBack.position.set(0, 1.22 * U, -0.45 * U);

      // 正面樱粉像素圆内耳 + 奶油小光点
      const mInC = new THREE.Mesh(this.geoMouseInCore, this.matEarPink);
      mInC.position.set(0, 1.20 * U, 0.44 * U);
      const mInV = new THREE.Mesh(this.geoMouseInV, this.matEarPink);
      mInV.position.set(0, 1.20 * U, 0.45 * U);
      const mInH = new THREE.Mesh(this.geoMouseInH, this.matEarPink);
      mInH.position.set(0, 1.20 * U, 0.45 * U);
      const mDot = new THREE.Mesh(this.geoMouseDot, this.matCatCream);
      mDot.position.set(-sx * 0.36 * U, 1.54 * U, 0.54 * U);

      ep.add(mCore, mCapV, mCapH, mBack, mInC, mInV, mInH, mDot);
      mouseHeadGear.add(ep);
      mouseEarPivots.push(ep);
    }

    // 鼠发箍左侧耳根迷你奶酪黄小蝴蝶结
    const mBow = new THREE.Group();
    mBow.position.set(-1.92 * U, hairCrownY + 0.56 * U, 0.72 * U);
    mBow.rotation.set(0.08, 0.18, 0.16);
    const mbL = new THREE.Mesh(this.geoBowWing, this.matMouseBow);
    mbL.position.set(-0.42 * U, 0.03 * U, 0);
    mbL.rotation.z = 0.20;
    const mbR = new THREE.Mesh(this.geoBowWing, this.matMouseBow);
    mbR.position.set(0.42 * U, 0.03 * U, 0);
    mbR.rotation.z = -0.20;
    const mbK = new THREE.Mesh(this.geoBowKnot, this.matMouseBow);
    mBow.add(mbL, mbR, mbK);
    mouseHeadGear.add(mBow);

    mouseHeadGear.visible = team === 'mouse';
    headParent.add(mouseHeadGear);

    // 鼠鼠微翘樱粉体素小尾
    const mouseTail = new THREE.Group();
    mouseTail.position.set(0, 0.95 * U, -1.9 * U);
    const mt1 = new THREE.Mesh(this.geoMouseTail1, this.matEarPink);
    mt1.position.set(0, -0.15 * U, -1.1 * U);
    mt1.rotation.x = -0.26;
    const mt2 = new THREE.Mesh(this.geoMouseTail2, this.matMouseTailTip);
    mt2.position.set(0, 0.55 * U, -2.35 * U);
    mt2.rotation.x = -0.32;
    mouseTail.add(mt1, mt2);
    mouseTail.visible = team === 'mouse';
    bodyParent.add(mouseTail);

    const mouseGear = new THREE.Group();
    mouseGear.visible = team === 'mouse';
    bodyScaleGroup.add(mouseGear);

    // 3. 光学隐身半透明幽灵剪影（零篡改共享材质！）
    const ghostGroup = new THREE.Group();
    const gHead = new THREE.Mesh(this.geoGhostHead, this.matGhostAlly);
    gHead.position.y = 1.54;
    const gBody = new THREE.Mesh(this.geoGhostBody, this.matGhostAlly);
    gBody.position.y = 1.04;
    const gLegL = new THREE.Mesh(this.geoGhostLeg, this.matGhostAlly);
    gLegL.position.set(-0.11, 0.36, 0);
    const gLegR = new THREE.Mesh(this.geoGhostLeg, this.matGhostAlly);
    gLegR.position.set(0.11, 0.36, 0);
    ghostGroup.add(gHead, gBody, gLegL, gLegR);
    ghostGroup.visible = false;
    bodyScaleGroup.add(ghostGroup);

    // 4. 校园实景伪装道具组（灌木 / 分类垃圾桶 / 快递纸箱）
    const disguiseGroup = new THREE.Group();
    const dBush = new THREE.Group();
    const bm = new THREE.Mesh(this.geoBushMain, CAMPUS_HEDGE_MAT);
    bm.position.y = 0.56;
    bm.castShadow = true;
    const bt = new THREE.Mesh(this.geoBushTop, this.matBushTop);
    bt.position.y = 1.16;
    dBush.add(bm, bt);

    const dBin = new THREE.Group();
    const bb = new THREE.Mesh(this.geoBinBody, this.matBinBlue);
    bb.position.y = 0.48;
    bb.castShadow = true;
    const bl = new THREE.Mesh(this.geoBinLid, this.matBinLid);
    bl.position.y = 1.02;
    dBin.add(bb, bl);

    const dBox = new THREE.Group();
    const bx = new THREE.Mesh(this.geoBoxMain, this.matBoxBrown);
    bx.position.y = 0.36;
    bx.castShadow = true;
    const btp = new THREE.Mesh(this.geoBoxTape, this.matBoxTape);
    btp.position.y = 0.725;
    dBox.add(bx, btp);

    dBush.visible = false;
    dBin.visible = false;
    dBox.visible = false;
    disguiseGroup.add(dBush, dBin, dBox);
    disguiseGroup.visible = false;
    root.add(disguiseGroup);

    // 5. 阵营脚环 / 疾跑流光环 / 泡泡禁闭球 / 金光护盾 / 穿墙定位标
    const footRing = new THREE.Mesh(this.geoRing, team === 'cat' ? this.matRingCat : this.matRingMouse);
    footRing.position.y = 0.05;
    footRing.renderOrder = 3;
    root.add(footRing);

    const speedRing = new THREE.Mesh(this.geoSpeedRing, this.matRingSpeed);
    speedRing.position.y = 0.07;
    speedRing.visible = false;
    speedRing.renderOrder = 4;
    root.add(speedRing);

    const bubbleMesh = new THREE.Mesh(this.geoBubble, this.matBubble);
    bubbleMesh.position.y = 0.96;
    bubbleMesh.visible = false;
    bubbleMesh.renderOrder = 8;
    root.add(bubbleMesh);

    const shieldMesh = new THREE.Mesh(this.geoShield, this.matShield);
    shieldMesh.position.y = 0.96;
    shieldMesh.visible = false;
    shieldMesh.renderOrder = 7;
    root.add(shieldMesh);

    const revealDiamond = new THREE.Mesh(this.geoReveal, team === 'cat' ? this.matRevealCat : this.matRevealMouse);
    revealDiamond.position.y = 2.25;
    revealDiamond.visible = false;
    revealDiamond.renderOrder = 20;
    root.add(revealDiamond);

    // 6. 挑衅/求救气泡文字贴图 Sprite
    const tauntCanvas = document.createElement('canvas');
    tauntCanvas.width = 256;
    tauntCanvas.height = 64;
    const tauntTex = new THREE.CanvasTexture(tauntCanvas);
    tauntTex.colorSpace = THREE.SRGBColorSpace;
    const tauntMat = new THREE.SpriteMaterial({ map: tauntTex, transparent: true, depthTest: false });
    const tauntSprite = new THREE.Sprite(tauntMat);
    tauntSprite.position.set(0, 2.38, 0);
    tauntSprite.scale.set(2.0, 0.50, 1);
    tauntSprite.visible = false;
    tauntSprite.renderOrder = 22;
    root.add(tauntSprite);

    this.world.root.add(root);

    return {
      root,
      bodyScaleGroup,
      human,
      limbs,
      catHeadGear,
      catEarPivots,
      catGear,
      catTail,
      alphaCrown,
      mouseHeadGear,
      mouseEarPivots,
      mouseGear,
      mouseTail,
      ghostGroup,
      ghostMeshes: [gHead, gBody, gLegL, gLegR],
      disguiseGroup,
      disguiseMap: { bush: dBush, bin: dBin, box: dBox },
      footRing,
      speedRing,
      bubbleMesh,
      shieldMesh,
      revealDiamond,
      tauntSprite,
      tauntCanvas,
      tauntTex,
      tauntMat,
      _lastTauntKey: '',
      _curScale: 1.0,
      _animPhase: Math.random() * 6.28,
    };
  }

  _disposeVisual(v) {
    if (!v) return;
    if (v.root && v.root.parent) v.root.parent.remove(v.root);
    try { v.tauntTex?.dispose(); } catch {}
    try { v.tauntMat?.dispose(); } catch {}
  }

  _updateVisualState(v, actor, viewerActor, dt, elapsed, forceHidden = false) {
    if (!v || !actor) return;
    if (forceHidden || actor.state === 'eliminated') {
      v.root.visible = false;
      return;
    }
    v.root.visible = true;

    const isCat = actor.team === 'cat';
    const isSelf = actor.isPlayer;
    const sameTeam = viewerActor && actor.team === viewerActor.team;
    const distToViewer = viewerActor
      ? Math.hypot(actor.position.x - viewerActor.position.x, actor.position.z - viewerActor.position.z)
      : 999;

    // 阵营外观动态切换（变猫狂欢模式变身后自动切换毛绒猫耳发箍、翘尾与网兜！）
    v.catHeadGear.visible = isCat;
    v.mouseHeadGear.visible = !isCat;
    v.catTail.visible = isCat;
    v.mouseTail.visible = !isCat;
    v.catGear.visible = isCat;
    v.mouseGear.visible = !isCat;
    v.alphaCrown.visible = isCat && !!actor.isAlphaCat;
    v.footRing.material = isCat ? this.matRingCat : this.matRingMouse;

    // 体型缩放平滑插值（变身奶茶：鼠 0.56× 迷你仓鼠 / 猫 1.24× 超大橘猫）
    let targetScale = 1.0;
    if (actor.activeDrinkId === 'size' && actor.activeDrinkTimer > 0) {
      targetScale = isCat ? DRINK_CATALOG.size.catScale : DRINK_CATALOG.size.mouseScale;
    }
    v._curScale += (targetScale - v._curScale) * (1 - Math.exp(-10 * Math.max(0.001, dt)));
    const crouchYMul = actor.crouching && !actor.disguiseProp ? 0.72 : 1.0;
    v.bodyScaleGroup.scale.set(v._curScale, v._curScale * crouchYMul, v._curScale);

    // 1. 校园道具伪装状态（彩虹奇幻盲盒：鼠变身灌木/垃圾桶/快递箱）
    const disguise = !isCat && actor.disguiseProp && actor.state === 'free' ? actor.disguiseProp : null;
    if (disguise && v.disguiseMap[disguise]) {
      v.bodyScaleGroup.visible = false;
      v.disguiseGroup.visible = true;
      v.disguiseMap.bush.visible = disguise === 'bush';
      v.disguiseMap.bin.visible = disguise === 'bin';
      v.disguiseMap.box.visible = disguise === 'box';
      v.footRing.visible = isSelf || sameTeam;
    } else {
      v.disguiseGroup.visible = false;
      v.bodyScaleGroup.visible = true;

      // 2. 光学隐身状态（隐形柠檬苏打）
      const isInvis = actor.activeDrinkId === 'invis' && actor.activeDrinkTimer > 0 && actor.state === 'free';
      if (isInvis) {
        v.human.visible = false;
        v.catGear.visible = false;
        v.mouseGear.visible = false;
        v.footRing.visible = isSelf;
        if (isSelf || sameTeam) {
          v.ghostGroup.visible = true;
          for (const gm of v.ghostMeshes) gm.material = this.matGhostAlly;
        } else if (distToViewer <= (DRINK_CATALOG.invis.nearRevealDist || 2.5)) {
          v.ghostGroup.visible = true;
          for (const gm of v.ghostMeshes) gm.material = this.matGhostEnemyNear;
        } else {
          v.ghostGroup.visible = false;
        }
      } else {
        v.human.visible = true;
        v.ghostGroup.visible = false;
        v.footRing.visible = !isSelf || true;
      }
    }

    // 3. 泡泡禁闭 / 变猫泡泡 / 金光泡泡护盾 / 疾跑流光环
    const isBubbled = actor.state === 'bubbled';
    const isTransforming = actor.state === 'transforming';
    v.bubbleMesh.visible = isBubbled || isTransforming;
    if (v.bubbleMesh.visible) {
      v.bubbleMesh.material = isTransforming ? this.matBubbleInfect : this.matBubble;
      const bob = Math.sin(elapsed * 3.8 + v._animPhase) * 0.08;
      v.bubbleMesh.position.y = 0.96 + bob;
      const pulse = 1.0 + Math.sin(elapsed * 5.2 + v._animPhase) * 0.04;
      v.bubbleMesh.scale.setScalar(pulse);
    }

    v.shieldMesh.visible = !!actor.shieldActive && actor.state === 'free';
    if (v.shieldMesh.visible) {
      v.shieldMesh.rotation.y = elapsed * 1.8;
    }

    const hasSpeed = (actor.activeDrinkId === 'speed' && actor.activeDrinkTimer > 0) ||
      actor.rescueBoostTimer > 0 ||
      (isCat && actor.activeDrinkId === 'disguise_rainbow' && actor.activeDrinkTimer > 0);
    v.speedRing.visible = hasSpeed && v.footRing.visible;
    if (v.speedRing.visible) {
      v.speedRing.scale.setScalar(0.95 + Math.sin(elapsed * 9) * 0.10);
    }

    // 4. 穿墙定位标（雷达可乐 / 终局铃铛 / 己方泡泡求救标）
    const showRescueBeacon = isBubbled && sameTeam && !isSelf;
    const showRadarReveal = !isSelf && !sameTeam && actor.revealedTimer > 0 && actor.state === 'free';
    v.revealDiamond.visible = showRescueBeacon || showRadarReveal;
    if (v.revealDiamond.visible) {
      v.revealDiamond.material = showRescueBeacon ? this.matRescueBeacon : (isCat ? this.matRevealCat : this.matRevealMouse);
      v.revealDiamond.rotation.y = elapsed * 3.4;
      v.revealDiamond.position.y = 2.28 + Math.sin(elapsed * 4.5) * 0.12;
    }

    // 5. 挑衅 / 救援气泡文字
    const bubbleText = showRescueBeacon
      ? `救我 ${Math.ceil(actor.bubbleTimer)}s`
      : (actor.tauntTimer > 0 && actor.tauntText ? actor.tauntText : '');
    if (bubbleText && (!isSelf || true)) {
      v.tauntSprite.visible = true;
      if (v._lastTauntKey !== bubbleText) {
        v._lastTauntKey = bubbleText;
        const ctx = v.tauntCanvas.getContext('2d');
        ctx.clearRect(0, 0, 256, 64);
        ctx.fillStyle = showRescueBeacon ? 'rgba(18, 92, 128, 0.88)' : 'rgba(14, 28, 42, 0.86)';
        ctx.strokeStyle = showRescueBeacon ? '#5ce8ff' : (isCat ? '#ff9d3b' : '#42e0a4');
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(8, 8, 240, 48, 12);
        } else {
          const rx = 8, ry = 8, rw = 240, rh = 48, rr = 12;
          ctx.moveTo(rx + rr, ry);
          ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rr);
          ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rr);
          ctx.arcTo(rx, ry + rh, rx, ry, rr);
          ctx.arcTo(rx, ry, rx + rw, ry, rr);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 23px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bubbleText.slice(0, 11), 128, 33);
        v.tauntTex.needsUpdate = true;
      }
    } else {
      v.tauntSprite.visible = false;
    }

    // 6. 原生方块小人奔跑摆臂步态 + 呆萌耳朵微抖 + 摇尾巴 + 猫挥网动作
    const isRunning = actor.moving && actor.state === 'free' && !disguise;
    v._animPhase += dt * (isRunning ? 10.5 : 2.2);
    const bubbleLift = isBubbled ? 0.18 + Math.sin(elapsed * 3.8 + v._animPhase) * 0.08 : 0;
    v.root.position.set(actor.position.x, actor.position.y + bubbleLift, actor.position.z);
    v.root.rotation.y = actor.yaw;

    if (v.limbs?.legL) {
      if (isRunning) applyStridePose(v.limbs, v._animPhase, 0.74, true);
      else resetNeutralPose(v.limbs);
    }

    // 软萌耳朵微摆与偶发单耳抖动（自然灵动，不夸张不穿模）
    const earWiggle = isRunning ? Math.sin(v._animPhase * 2.0) * 0.065 : Math.sin(elapsed * 2.1 + v._animPhase) * 0.022;
    const flickCycle = (elapsed + v._animPhase * 0.7) % 5.2;
    const flick = flickCycle < 0.24 ? Math.sin((flickCycle / 0.24) * Math.PI) * 0.18 : 0;
    if (v.catEarPivots?.length === 2) {
      v.catEarPivots[0].rotation.z = v.catEarPivots[0].userData.baseRotZ + earWiggle;
      v.catEarPivots[1].rotation.z = v.catEarPivots[1].userData.baseRotZ - earWiggle - flick;
    }
    if (v.mouseEarPivots?.length === 2) {
      v.mouseEarPivots[0].rotation.z = v.mouseEarPivots[0].userData.baseRotZ + earWiggle + flick * 0.75;
      v.mouseEarPivots[1].rotation.z = v.mouseEarPivots[1].userData.baseRotZ - earWiggle;
    }

    if (v.catTail) v.catTail.rotation.y = Math.sin(elapsed * (isRunning ? 9.5 : 3.6) + v._animPhase) * 0.34;
    if (v.mouseTail) v.mouseTail.rotation.y = Math.sin(elapsed * (isRunning ? 8.5 : 3.2) + v._animPhase) * 0.24;
    // 猫扑抓时双手向前挥扑（空手动作干脆利落）
    if (isCat && actor.pounceSwingTimer > 0 && v.limbs?.armR && v.limbs?.armL) {
      const sw = Math.sin((actor.pounceSwingTimer / 0.34) * Math.PI);
      v.limbs.armR.rotation.set(-1.35 * sw, 0, 0.18 * sw);
      v.limbs.armL.rotation.set(-1.10 * sw, 0, -0.18 * sw);
      if (v.limbs.forearmR) v.limbs.forearmR.rotation.set(-0.45 * sw, 0, 0);
      if (v.limbs.forearmL) v.limbs.forearmL.rotation.set(-0.45 * sw, 0, 0);
      if (v.limbs.upperBody) v.limbs.upperBody.rotation.x = 0.26 * sw;
    }
  }

  // ==================== 路点图与躲藏点构建 ====================

  buildNavGraph(mapDef) {
    this.adj.clear();
    this.bushSpots = [];
    if (!mapDef) return;
    if (Array.isArray(mapDef.waypoints)) {
      for (const wp of mapDef.waypoints) {
        this.adj.set(wp.id, []);
        if (!wp.elevated && this.world.isPositionBlocked(wp.x, wp.z, 0.48, 0.08)) {
          const safe = this._findSafeNearby(wp.x, wp.z, 0.08);
          wp.x = safe.x;
          wp.z = safe.z;
        }
      }
      for (const [a, b] of (mapDef.waypointEdges || [])) {
        const wa = mapDef.waypoints[a];
        const wb = mapDef.waypoints[b];
        if (!wa || !wb) continue;
        const w = Math.hypot(wa.x - wb.x, wa.z - wb.z);
        this.adj.get(a)?.push({ to: b, w });
        this.adj.get(b)?.push({ to: a, w });
      }
    }
    // 采集南区全部草坪灌木旁的安全藏身蹲点
    for (const cov of (mapDef.tacticalCovers || [])) {
      if (cov.style !== 'bush') continue;
      const ox = cov.x + (Math.random() < 0.5 ? 1 : -1) * (cov.w * 0.5 + 0.65);
      const oz = cov.z + (Math.random() < 0.5 ? 1 : -1) * (cov.d * 0.5 + 0.65);
      const safe = this._findSafeNearby(ox, oz, 0.08);
      this.bushSpots.push({ x: safe.x, z: safe.z });
    }
  }

  _findSafeNearby(x, z, feetY = 0.08) {
    if (!this.world.isPositionBlocked(x, z, 0.44, feetY)) return { x, z };
    for (let r = 0.8; r <= 4.8; r += 0.8) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const tx = x + Math.cos(ang) * r;
        const tz = z + Math.sin(ang) * r;
        if (!this.world.isPositionBlocked(tx, tz, 0.44, feetY)) return { x: tx, z: tz };
      }
    }
    return { x, z };
  }

  findNearestWaypoint(x, z, mapDef, y = 0.08) {
    if (!mapDef || !mapDef.waypoints || !mapDef.waypoints.length) return 0;
    const fromPt = { x, y: y + 1.1, z };
    let bestVisId = -1, bestVisD = Infinity, bestAnyId = 0, bestAnyD = Infinity;
    for (const wp of mapDef.waypoints) {
      const d2 = (wp.x - x) * (wp.x - x) + (wp.z - z) * (wp.z - z);
      if (d2 < bestAnyD) { bestAnyD = d2; bestAnyId = wp.id; }
      if (d2 < bestVisD && d2 < 95 * 95) {
        if (this.world.hasLineOfSight(fromPt, { x: wp.x, y: 1.1, z: wp.z }, false)) {
          bestVisD = d2;
          bestVisId = wp.id;
        }
      }
    }
    return bestVisId >= 0 ? bestVisId : bestAnyId;
  }

  computePath(startId, goalId, mapDef) {
    if (startId === goalId) return [goalId];
    const dist = new Map();
    const prev = new Map();
    const unvisited = new Set();
    for (const wp of mapDef.waypoints) {
      dist.set(wp.id, Infinity);
      unvisited.add(wp.id);
    }
    dist.set(startId, 0);
    while (unvisited.size > 0) {
      let u = null, best = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id);
        if (d < best) { best = d; u = id; }
      }
      if (u === null || best === Infinity) break;
      unvisited.delete(u);
      if (u === goalId) break;
      for (const e of (this.adj.get(u) || [])) {
        if (!unvisited.has(e.to)) continue;
        const alt = best + e.w;
        if (alt < dist.get(e.to)) { dist.set(e.to, alt); prev.set(e.to, u); }
      }
    }
    const path = [];
    let cur = goalId;
    while (cur !== undefined) {
      path.push(cur);
      if (cur === startId) break;
      cur = prev.get(cur);
    }
    path.reverse();
    return path.length ? path : [goalId];
  }

  // ==================== 阵容生成与联机热替补 ====================

  spawnRoster({ mode, matchSize, catCount, playerActor, difficultyId, mapDef, roomSlots = null, mySid = 0 }) {
    this.clearBots();
    this.buildNavGraph(mapDef);
    const diff = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.veteran;

    // 为本地玩家创建第三人称 3D 像素化身
    this.localVisual = this._buildCharacterVisual(playerActor.outfitId, playerActor.team, playerActor.isAlphaCat);

    if (Array.isArray(roomSlots) && roomSlots.length > 0) {
      let catOrd = 0, mouseOrd = 0;
      for (const slot of roomSlots) {
        if (slot.isHuman && slot.sid === mySid) continue;
        const team = slot.team === 'cat' ? 'cat' : 'mouse';
        const ord = team === 'cat' ? catOrd++ : mouseOrd++;
        const isAlpha = mode === 'infection' && team === 'cat' && ord === 0 && !playerActor.isAlphaCat;
        const actor = this._createBotActor({
          id: slot.isHuman ? `human_${slot.sid}` : `bot_${slot.slotKey}`,
          slotKey: slot.slotKey,
          name: slot.name || (team === 'cat' ? BOT_NAMES_CAT[ord % BOT_NAMES_CAT.length] : BOT_NAMES_MOUSE[ord % BOT_NAMES_MOUSE.length]),
          uid: slot.uid || 0,
          gid: slot.gid || '',
          sid: slot.sid || 0,
          isHuman: !!slot.isHuman,
          isRemoteHuman: !!slot.isHuman,
          remoteSid: slot.isHuman ? slot.sid : 0,
          team,
          isAlphaCat: isAlpha,
          outfitId: team === 'cat' ? CAT_OUTFIT_IDS[ord % CAT_OUTFIT_IDS.length] : MOUSE_OUTFIT_IDS[ord % MOUSE_OUTFIT_IDS.length],
          diff,
        });
        this.bots.push(actor);
      }
      return;
    }

    // 离线单人局：自动补齐剩余的猫与鼠 AI
    const needCats = Math.max(0, catCount - (playerActor.team === 'cat' ? 1 : 0));
    const needMice = Math.max(0, (matchSize - catCount) - (playerActor.team === 'mouse' ? 1 : 0));
    for (let i = 0; i < needCats; i++) {
      const isAlpha = mode === 'infection' && i === 0 && !playerActor.isAlphaCat;
      this.bots.push(this._createBotActor({
        id: `bot_cat_${i}`,
        slotKey: `cat_${i + (playerActor.team === 'cat' ? 1 : 0)}`,
        name: BOT_NAMES_CAT[i % BOT_NAMES_CAT.length],
        team: 'cat',
        isAlphaCat: isAlpha,
        outfitId: CAT_OUTFIT_IDS[(i + 1) % CAT_OUTFIT_IDS.length],
        diff,
      }));
    }
    for (let i = 0; i < needMice; i++) {
      this.bots.push(this._createBotActor({
        id: `bot_mouse_${i}`,
        slotKey: `mouse_${i + (playerActor.team === 'mouse' ? 1 : 0)}`,
        name: BOT_NAMES_MOUSE[i % BOT_NAMES_MOUSE.length],
        team: 'mouse',
        isAlphaCat: false,
        outfitId: MOUSE_OUTFIT_IDS[(i + 1) % MOUSE_OUTFIT_IDS.length],
        diff,
      }));
    }
  }

  _createBotActor(opts) {
    const visual = this._buildCharacterVisual(opts.outfitId, opts.team, opts.isAlphaCat);
    return {
      id: opts.id,
      slotKey: opts.slotKey,
      name: opts.name,
      uid: opts.uid || 0,
      gid: opts.gid || '',
      sid: opts.sid || 0,
      isPlayer: false,
      isHuman: !!opts.isHuman,
      isRemoteHuman: !!opts.isRemoteHuman,
      remoteSid: opts.remoteSid || 0,
      team: opts.team,
      isAlphaCat: !!opts.isAlphaCat,
      state: 'free',
      position: new THREE.Vector3(0, 0.08, -220),
      targetPos: new THREE.Vector3(0, 0.08, -220),
      yaw: 0,
      targetYaw: 0,
      crouching: false,
      moving: false,
      outfitId: opts.outfitId,
      capturesCount: 0,
      bubbleTimer: 0,
      transformTimer: 0,
      rescueProgress: 0,
      rescueBoostTimer: 0,
      pounceCd: 0,
      missStunTimer: 0,
      pounceSwingTimer: 0,
      skillQCd: 0,
      skillShiftCd: 0,
      tauntCd: 4 + Math.random() * 6,
      tauntTimer: 0,
      tauntText: '',
      sonarTimer: 0,
      sonarTargetPos: null,
      pocketDrink: null,
      personalVendingCd: 2 + Math.random() * 6,
      activeDrinkId: null,
      activeDrinkTimer: 0,
      activeDrinkMax: 0,
      shieldActive: false,
      disguiseProp: null,
      revealedTimer: 0,
      radarPulseLeft: 0,
      radarPulseTimer: 0,
      stats: { captures: 0, rescues: 0, drinks: 0, evadeChaseSec: 0, bushHideSec: 0, survivedSec: 0, dodgeCount: 0 },
      diff: opts.diff || AI_DIFFICULTIES.veteran,
      visual,
      // AI 内部决策态
      path: [],
      pathIdx: 0,
      pathGoalKey: '',
      repathTimer: Math.random() * 0.6,
      scentGoal: null,
      scentTimer: 0,
      hideSpot: null,
      hideHoldTimer: 0,
      dashVel: new THREE.Vector3(),
      dashTimer: 0,
      stuckTimer: 0,
      lastX: 0,
      lastZ: 0,
      noSeeSec: 0,
    };
  }

  syncRoomSlots(roomSlots, mySid, playerActor, difficultyId, mapDef) {
    if (!Array.isArray(roomSlots)) return;
    const diff = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.veteran;
    for (const slot of roomSlots) {
      if (slot.isHuman && slot.sid === mySid) continue;
      let existing = this.bots.find((b) => b.slotKey === slot.slotKey);
      if (!existing) {
        const team = slot.team === 'cat' ? 'cat' : 'mouse';
        existing = this._createBotActor({
          id: slot.isHuman ? `human_${slot.sid}` : `bot_${slot.slotKey}`,
          slotKey: slot.slotKey,
          name: slot.name,
          uid: slot.uid || 0,
          gid: slot.gid || '',
          sid: slot.sid || 0,
          isHuman: !!slot.isHuman,
          isRemoteHuman: !!slot.isHuman,
          remoteSid: slot.isHuman ? slot.sid : 0,
          team,
          outfitId: team === 'cat' ? CAT_OUTFIT_IDS[0] : MOUSE_OUTFIT_IDS[0],
          diff,
        });
        this.bots.push(existing);
        this.placeActor(existing, -22, -210, 0);
      } else {
        existing.name = slot.name || existing.name;
        existing.uid = slot.uid || 0;
        existing.gid = slot.gid || '';
        existing.sid = slot.sid || 0;
        existing.isHuman = !!slot.isHuman;
        existing.isRemoteHuman = !!slot.isHuman;
        existing.remoteSid = slot.isHuman ? slot.sid : 0;
      }
    }
  }

  placeActor(actor, x, z, yaw = 0) {
    const safe = this._findSafeNearby(x, z, 0.08);
    const gy = this.world.getGroundHeight(safe.x, safe.z, 0.4);
    actor.position.set(safe.x, gy, safe.z);
    if (actor.targetPos) actor.targetPos.copy(actor.position);
    actor.yaw = yaw;
    actor.targetYaw = yaw;
    actor.lastX = safe.x;
    actor.lastZ = safe.z;
    if (actor.visual) {
      actor.visual.root.position.set(safe.x, gy, safe.z);
      actor.visual.root.rotation.y = yaw;
    }
  }

  applyRemoteState(m) {
    if (!m || !m.sid) return;
    const bot = this.bots.find((b) => b.isRemoteHuman && b.remoteSid === m.sid);
    if (!bot) return;
    if (typeof m.x === 'number' && typeof m.z === 'number') {
      bot.targetPos.set(m.x, Number(m.y ?? 0.08), m.z);
    }
    if (typeof m.yaw === 'number') bot.targetYaw = m.yaw;
    bot.crouching = !!m.crouch;
    bot.moving = !!m.moving;
    if (m.team === 'cat' || m.team === 'mouse') bot.team = m.team;
    if (m.state && ['free', 'bubbled', 'transforming', 'eliminated'].includes(m.state)) {
      bot.state = m.state;
    }
    if (m.disguise !== undefined) bot.disguiseProp = m.disguise || null;
  }

  syncLocalPlayerVisual(playerActor, showThirdPerson, dt) {
    if (!this.localVisual) return;
    this._updateVisualState(this.localVisual, playerActor, playerActor, dt, performance.now() * 0.001, !showThirdPerson);
  }

  reportSound(pos, radius, sourceId) {
    this._soundEvents.push({ x: pos.x, z: pos.z, r: radius, sourceId, ttl: 2.8 });
    if (this._soundEvents.length > 10) this._soundEvents.shift();
  }

  // ==================== 主帧循环：远端平滑插值 + 双阵营智能 AI ====================

  update(dt, elapsed, ctx) {
    const { mapDef, actors, matchState, stationCooldowns, vendingHotspot } = ctx;
    const viewer = actors[0]; // 本地玩家

    for (let i = this._soundEvents.length - 1; i >= 0; i--) {
      this._soundEvents[i].ttl -= dt;
      if (this._soundEvents[i].ttl <= 0) this._soundEvents.splice(i, 1);
    }

    for (const bot of this.bots) {
      if (bot.isRemoteHuman) {
        // 远端真人平滑插值同步
        const alpha = 1 - Math.exp(-16 * dt);
        bot.position.lerp(bot.targetPos, alpha);
        let dyaw = bot.targetYaw - bot.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        bot.yaw += dyaw * alpha;
        this._updateVisualState(bot.visual, bot, viewer, dt, elapsed, false);
        continue;
      }

      if (matchState.phase !== 'ended' && bot.state === 'free') {
        if (bot.team === 'cat') {
          this._tickCatAI(bot, dt, elapsed, ctx);
        } else {
          this._tickMouseAI(bot, dt, elapsed, ctx);
        }
      } else {
        bot.moving = false;
        bot.crouching = false;
      }

      this._updateVisualState(bot.visual, bot, viewer, dt, elapsed, false);
    }
  }

  _tickCatAI(cat, dt, elapsed, ctx) {
    const { mapDef, actors, matchState, stationCooldowns, vendingHotspot, onAiCatCapture, onAiSwipeVending, onAiPickupDrink, onAiUseDrink } = ctx;

    // 躲藏期：在北主街自由踱步热身，严守光子围栏
    if (matchState.phase === 'hide') {
      cat.moving = false;
      cat.crouching = false;
      cat.yaw += Math.sin(elapsed * 1.4 + cat.outfitId) * 0.4 * dt;
      return;
    }

    // 检查脚边空投饮料
    this._aiTryGrabNearbyDrink(cat, onAiPickupDrink, onAiSwipeVending, stationCooldowns);

    // 1. 搜索可见目标（真实自由鼠 + 会被鼠的青苹果假影诱饵骗走！）
    let bestTarget = null;
    let bestTargetIsDecoy = false;
    let bestDist = Infinity;

    const senseR = cat.diff.senseRange * (matchState.phase === 'finale' ? 1.25 : 1.0);
    const eyeA = new THREE.Vector3(cat.position.x, cat.position.y + 1.45, cat.position.z);

    for (const a of actors) {
      if (a.team !== 'mouse' || a.state !== 'free') continue;
      const dist = Math.hypot(a.position.x - cat.position.x, a.position.z - cat.position.z);
      if (dist > senseR && a.revealedTimer <= 0) continue;
      // 隐身鼠 > 2.5m 不可见
      if (a.activeDrinkId === 'invis' && a.activeDrinkTimer > 0 && dist > 2.5 && a.revealedTimer <= 0) continue;
      // 静止伪装道具鼠 > 3.2m 完美骗过 AI 猫！
      if (a.disguiseProp && !a.moving && dist > 3.2 && a.revealedTimer <= 0) continue;

      const eyeB = new THREE.Vector3(a.position.x, a.position.y + (a.crouching ? 0.85 : 1.35), a.position.z);
      const visible = a.revealedTimer > 0 || (dist < 4.5) || this.world.hasLineOfSight(eyeA, eyeB, true);
      if (visible && dist < bestDist) {
        bestDist = dist;
        bestTarget = a;
        bestTargetIsDecoy = false;
      }
    }

    // 鼠放出的青苹果奔跑假影会成功骗走 AI 猫！
    for (const dc of (this.world.decoys || [])) {
      const dist = Math.hypot(dc.pos.x - cat.position.x, dc.pos.z - cat.position.z);
      if (dist < senseR && dist < bestDist * 1.15) {
        const eyeB = new THREE.Vector3(dc.pos.x, dc.pos.y + 1.2, dc.pos.z);
        if (this.world.hasLineOfSight(eyeA, eyeB, true)) {
          bestDist = dist;
          bestTarget = { position: dc.pos };
          bestTargetIsDecoy = true;
        }
      }
    }

    // 2. 追击与扑抓逻辑
    if (bestTarget) {
      cat.noSeeSec = 0;
      cat.scentGoal = { x: bestTarget.position.x, z: bestTarget.position.z };
      cat.scentTimer = 6.0;
      // 手里有加速/巨化/雷达/彩虹猎手时立即拧开喝！
      if (cat.pocketDrink && bestDist < 18 && Math.random() < cat.diff.drinkDesire * dt * 2.8) {
        onAiUseDrink?.(cat);
      }
      // 中距离冲刺逼近
      if (cat.skillShiftCd <= 0 && bestDist > 4.5 && bestDist < 15 && Math.random() < cat.diff.skillChance * dt * 2.4) {
        cat.skillShiftCd = ROLE_CONFIG.cat.dashCd;
        const dx = bestTarget.position.x - cat.position.x;
        const dz = bestTarget.position.z - cat.position.z;
        const l = Math.max(0.01, Math.hypot(dx, dz));
        cat.dashVel.set((dx / l) * 14.5, 0, (dz / l) * 14.5);
        cat.dashTimer = 0.34;
      }

      const range = (cat.isAlphaCat ? ROLE_CONFIG.cat.alphaPounceRange : ROLE_CONFIG.cat.pounceRange) *
        (cat.activeDrinkId === 'size' && cat.activeDrinkTimer > 0 ? DRINK_CATALOG.size.catPounceMul : 1.0);
      if (!bestTargetIsDecoy && bestDist <= range && cat.pounceCd <= 0 && cat.missStunTimer <= 0) {
        cat.pounceCd = ROLE_CONFIG.cat.pounceCd + 0.08;
        cat.pounceSwingTimer = 0.34;
        if (Math.random() <= cat.diff.pounceAccuracy) {
          onAiCatCapture?.(cat, bestTarget);
        } else if (cat.activeDrinkId !== 'disguise_rainbow') {
          cat.missStunTimer = ROLE_CONFIG.cat.missStunSec;
        }
        return;
      }
      this._followPathTo(cat, bestTarget.position.x, bestTarget.position.z, dt, mapDef, true);
      return;
    }

    // 3. 无直视目标：利用猫嗅觉 Q（定期锁定最近自由鼠所在片区），主动沿路网搜捕或奔赴贩卖机！
    cat.noSeeSec = (cat.noSeeSec || 0) + dt;
    if (cat.scentTimer > 0) cat.scentTimer = Math.max(0, cat.scentTimer - dt);

    if (cat.pocketDrink === 'radar' || (cat.pocketDrink === 'speed' && cat.noSeeSec > 5)) {
      if (Math.random() < dt * 0.9) onAiUseDrink?.(cat);
    }

    // 猫 AI 也会像真人猫一样定时用 Q 嗅探锁定最近自由鼠的大致片区（带轻微随机偏移，既不透视精准坐标又杜绝满图空转！）
    if (cat.noSeeSec >= 2.6 && cat.skillQCd <= 0) {
      const catCnt = actors.filter((a) => a.team === 'cat').length;
      cat.skillQCd = catCnt <= 1 ? 8.5 : ROLE_CONFIG.cat.sonarCd;
      let nearestM = null, bestMD = Infinity;
      for (const a of actors) {
        if (a.team !== 'mouse' || a.state !== 'free') continue;
        const d = Math.hypot(a.position.x - cat.position.x, a.position.z - cat.position.z);
        if (d < bestMD) { bestMD = d; nearestM = a; }
      }
      if (nearestM) {
        cat.scentGoal = {
          x: nearestM.position.x + (Math.random() - 0.5) * 8,
          z: nearestM.position.z + (Math.random() - 0.5) * 8,
        };
        cat.scentTimer = 11.5;
      }
    }

    let goalX = null, goalZ = null;
    for (const se of this._soundEvents) {
      const d = Math.hypot(se.x - cat.position.x, se.z - cat.position.z);
      if (d <= se.r) { goalX = se.x; goalZ = se.z; break; }
    }
    if (goalX === null && cat.scentGoal && cat.scentTimer > 0) {
      const ds = Math.hypot(cat.scentGoal.x - cat.position.x, cat.scentGoal.z - cat.position.z);
      if (ds > 3.2) { goalX = cat.scentGoal.x; goalZ = cat.scentGoal.z; }
      else cat.scentTimer = 0;
    }
    if (goalX === null && !cat.pocketDrink && vendingHotspot) {
      goalX = vendingHotspot.x;
      goalZ = vendingHotspot.z;
    }
    if (goalX === null && !cat.pocketDrink && cat.personalVendingCd <= 0) {
      let bestSt = null, bestD = 42;
      for (const st of (this.world.vendingStations || [])) {
        if ((stationCooldowns[st.id] || 0) > 1.0) continue;
        const d = Math.hypot(st.x - cat.position.x, st.z - cat.position.z);
        if (d < bestD) { bestD = d; bestSt = st; }
      }
      if (bestSt) { goalX = bestSt.x; goalZ = bestSt.z; }
    }
    if (goalX === null) {
      cat.repathTimer -= dt;
      if (cat.repathTimer <= 0 || cat.pathIdx >= cat.path.length) {
        cat.repathTimer = 4.5 + Math.random() * 2.5;
        const wps = mapDef.waypoints || [];
        if (wps.length) {
          const curWp = this.findNearestWaypoint(cat.position.x, cat.position.z, mapDef, cat.position.y);
          const pickWp = wps[Math.floor(Math.random() * wps.length)].id;
          cat.path = this.computePath(curWp, pickWp, mapDef);
          cat.pathIdx = 0;
        }
      }
      const nextWp = mapDef.waypoints?.[cat.path[cat.pathIdx]];
      if (nextWp) {
        if (Math.hypot(nextWp.x - cat.position.x, nextWp.z - cat.position.z) < 2.6) cat.pathIdx++;
        this._steerActorToward(cat, nextWp.x, nextWp.z, dt, mapDef, false);
      }
      return;
    }
    this._followPathTo(cat, goalX, goalZ, dt, mapDef, false);
  }

  _tickMouseAI(mouse, dt, elapsed, ctx) {
    const { mapDef, actors, matchState, stationCooldowns, vendingHotspot, onAiMouseRescue, onAiSwipeVending, onAiPickupDrink, onAiUseDrink, onAiTaunt } = ctx;

    // 1. 感知最近大猫距离
    let nearestCat = null;
    let minCatDist = Infinity;
    for (const a of actors) {
      if (a.team !== 'cat' || a.state !== 'free') continue;
      const d = Math.hypot(a.position.x - mouse.position.x, a.position.z - mouse.position.z);
      if (d < minCatDist) { minCatDist = d; nearestCat = a; }
    }

    // 已经处于校园道具伪装且猫没贴到 2.8m 内：保持静止不动，完美演戏！
    if (mouse.disguiseProp && minCatDist > 2.8) {
      mouse.moving = false;
      mouse.crouching = false;
      return;
    }

    // 检查脚边空投/贩卖机
    this._aiTryGrabNearbyDrink(mouse, onAiPickupDrink, onAiSwipeVending, stationCooldowns);

    // 2. 危险逃跑模式（大猫逼近 < 16m 且非躲藏期）
    if (matchState.phase !== 'hide' && nearestCat && minCatDist < 16.5) {
      mouse.crouching = false;
      mouse.disguiseProp = null;

      // 被猫逼近 < 10.5m 且口袋有饮料，果断拧开喝掉反制！
      if (mouse.pocketDrink && minCatDist < 10.5 && Math.random() < mouse.diff.drinkDesire * dt * 3.2) {
        onAiUseDrink?.(mouse);
      }
      // 紧贴危险时用 Q 滑步闪避！
      if (mouse.skillQCd <= 0 && minCatDist < 7.5 && Math.random() < mouse.diff.skillChance * dt * 3.0) {
        mouse.skillQCd = ROLE_CONFIG.mouse.evadeCd;
        const dx = mouse.position.x - nearestCat.position.x;
        const dz = mouse.position.z - nearestCat.position.z;
        const l = Math.max(0.01, Math.hypot(dx, dz));
        mouse.dashVel.set((dx / l) * 14.5, 0, (dz / l) * 14.5);
        mouse.dashTimer = 0.28;
      }

      // 挑一个远离猫的最优路点撒腿就跑
      mouse.repathTimer -= dt;
      if (mouse.repathTimer <= 0 || mouse.pathIdx >= mouse.path.length) {
        mouse.repathTimer = 1.6;
        const wps = mapDef.waypoints || [];
        let bestWp = null, bestScore = -1e9;
        for (const wp of wps) {
          const dCat = Math.hypot(wp.x - nearestCat.position.x, wp.z - nearestCat.position.z);
          const dMe = Math.hypot(wp.x - mouse.position.x, wp.z - mouse.position.z);
          if (dMe < 8 || dMe > 65) continue;
          const sc = dCat - dMe * 0.35 + Math.random() * 8;
          if (sc > bestScore) { bestScore = sc; bestWp = wp; }
        }
        if (bestWp) {
          const curWp = this.findNearestWaypoint(mouse.position.x, mouse.position.z, mapDef, mouse.position.y);
          mouse.path = this.computePath(curWp, bestWp.id, mapDef);
          mouse.pathIdx = 0;
        }
      }
      const nextWp = mapDef.waypoints?.[mouse.path[mouse.pathIdx]];
      if (nextWp) {
        if (Math.hypot(nextWp.x - mouse.position.x, nextWp.z - mouse.position.z) < 2.2) mouse.pathIdx++;
        this._steerActorToward(mouse, nextWp.x, nextWp.z, dt, mapDef, true);
      } else {
        const dx = mouse.position.x - nearestCat.position.x;
        const dz = mouse.position.z - nearestCat.position.z;
        this._steerActorToward(mouse, mouse.position.x + dx, mouse.position.z + dz, dt, mapDef, true);
      }
      return;
    }

    // 3. 经典模式营救队友（看到有泡泡队友且大猫不在旁边，主动去救！）
    if (matchState.mode === 'classic' && matchState.phase !== 'hide') {
      let targetBubbled = null;
      let bestD = 55;
      for (const a of actors) {
        if (a.team !== 'mouse' || a.state !== 'bubbled') continue;
        // 检查猫是否在守尸
        let catNearBubble = false;
        for (const c of actors) {
          if (c.team === 'cat' && Math.hypot(c.position.x - a.position.x, c.position.z - a.position.z) < 9.5) {
            catNearBubble = true;
            break;
          }
        }
        if (catNearBubble) continue;
        const d = Math.hypot(a.position.x - mouse.position.x, a.position.z - mouse.position.z);
        if (d < bestD) { bestD = d; targetBubbled = a; }
      }
      if (targetBubbled) {
        mouse.crouching = false;
        if (bestD <= ROLE_CONFIG.mouse.rescueRange) {
          mouse.moving = false;
          targetBubbled.rescueProgress = (targetBubbled.rescueProgress || 0) + dt;
          if (targetBubbled.rescueProgress >= 2.0) {
            onAiMouseRescue?.(mouse, targetBubbled);
          }
          return;
        }
        this._followPathTo(mouse, targetBubbled.position.x, targetBubbled.position.z, dt, mapDef, false);
        return;
      }
    }

    // 4. 安全且口袋空着：趁安全沿路网去最近空闲的宿舍贩卖机刷一瓶属性饮料！
    if (!mouse.pocketDrink && mouse.personalVendingCd <= 0 && minCatDist > 16) {
      let bestSt = null, bestStD = 68;
      if (vendingHotspot) {
        const hs = (this.world.vendingStations || []).find((s) => s.id === vendingHotspot.id);
        if (hs) { bestSt = hs; bestStD = Math.hypot(hs.x - mouse.position.x, hs.z - mouse.position.z); }
      }
      if (!bestSt) {
        for (const st of (this.world.vendingStations || [])) {
          if ((stationCooldowns[st.id] || 0) > 1.0) continue;
          const d = Math.hypot(st.x - mouse.position.x, st.z - mouse.position.z);
          if (d < bestStD) { bestStD = d; bestSt = st; }
        }
      }
      if (bestSt) {
        mouse.crouching = false;
        this._followPathTo(mouse, bestSt.x, bestSt.z, dt, mapDef, false);
        return;
      }
    }

    // 5. 找一处草坪灌木丛蹲伏躲藏（偶发可爱吹口哨挑衅！）
    if (!mouse.hideSpot || mouse.hideHoldTimer <= 0) {
      if (this.bushSpots.length) {
        mouse.hideSpot = this.bushSpots[Math.floor(Math.random() * this.bushSpots.length)];
        mouse.hideHoldTimer = 14 + Math.random() * 14;
      }
    }
    if (mouse.hideSpot) {
      const dh = Math.hypot(mouse.hideSpot.x - mouse.position.x, mouse.hideSpot.z - mouse.position.z);
      if (dh > 1.8) {
        mouse.crouching = false;
        this._followPathTo(mouse, mouse.hideSpot.x, mouse.hideSpot.z, dt, mapDef, false);
      } else {
        mouse.moving = false;
        mouse.crouching = true;
        mouse.hideHoldTimer -= dt;
        // 大猫路过附近 15~24m 时偶尔调皮吱吱挑衅
        if (matchState.phase !== 'hide' && minCatDist > 15 && minCatDist < 24 && mouse.tauntCd <= 0 && Math.random() < dt * 0.14) {
          onAiTaunt?.(mouse);
        }
      }
    }
  }

  _aiTryGrabNearbyDrink(bot, onAiPickupDrink, onAiSwipeVending, stationCooldowns) {
    if (bot.pocketDrink) return;
    for (const dk of (this.world.drinkPickups || [])) {
      const d = Math.hypot(dk.x - bot.position.x, dk.z - bot.position.z);
      if (d <= 2.1) {
        onAiPickupDrink?.(bot, dk);
        return;
      }
    }
    if (bot.personalVendingCd > 0) return;
    for (const st of (this.world.vendingStations || [])) {
      if ((stationCooldowns[st.id] || 0) > 0) continue;
      const d = Math.hypot(st.x - bot.position.x, st.z - bot.position.z);
      if (d <= 2.9) {
        onAiSwipeVending?.(bot, st);
        return;
      }
    }
  }

  /**
   * 统一 28 节点 Dijkstra 路网绕楼导航（视线通畅或近距直接直奔，隔楼自动走大道绕行，彻底杜绝 AI 顶墙卡死！）
   */
  _followPathTo(bot, tx, tz, dt, mapDef, urgent = false) {
    const directDist = Math.hypot(tx - bot.position.x, tz - bot.position.z);
    if (directDist <= 7.5 || this.world.hasLineOfSight(
      { x: bot.position.x, y: bot.position.y + 1.1, z: bot.position.z },
      { x: tx, y: 1.1, z: tz },
      false
    )) {
      this._steerActorToward(bot, tx, tz, dt, mapDef, urgent);
      return;
    }

    const goalKey = `${Math.round(tx / 4)}_${Math.round(tz / 4)}`;
    bot.repathTimer -= dt;
    if (bot.pathGoalKey !== goalKey || bot.repathTimer <= 0 || bot.pathIdx >= bot.path.length) {
      const startWp = this.findNearestWaypoint(bot.position.x, bot.position.z, mapDef, bot.position.y);
      const endWp = this.findNearestWaypoint(tx, tz, mapDef, 0.2);
      bot.path = this.computePath(startWp, endWp, mapDef);
      bot.pathIdx = 0;
      bot.pathGoalKey = goalKey;
      bot.repathTimer = urgent ? 1.4 : 2.6;
    }
    const nextWp = mapDef.waypoints?.[bot.path[bot.pathIdx]];
    if (nextWp) {
      if (Math.hypot(nextWp.x - bot.position.x, nextWp.z - bot.position.z) < 2.8) {
        bot.pathIdx++;
      }
      const curTarget = mapDef.waypoints?.[bot.path[bot.pathIdx]];
      if (curTarget) {
        this._steerActorToward(bot, curTarget.x, curTarget.z, dt, mapDef, urgent);
        return;
      }
    }
    this._steerActorToward(bot, tx, tz, dt, mapDef, urgent);
  }

  _steerActorToward(bot, tx, tz, dt, mapDef, urgent = false) {
    const roleCfg = ROLE_CONFIG[bot.team] || ROLE_CONFIG.mouse;
    let speed = roleCfg.baseSpeed * (bot.diff?.moveSpeedMul || 1.0);
    if (bot.isAlphaCat) speed *= ROLE_CONFIG.cat.alphaSpeedMul;
    if (bot.missStunTimer > 0) speed *= 0.48;
    if (bot.rescueBoostTimer > 0) speed *= 1.24;

    const dk = bot.activeDrinkId ? DRINK_CATALOG[bot.activeDrinkId] : null;
    const immuneSlow = dk && (dk.id === 'speed' || (dk.id === 'disguise_rainbow' && bot.team === 'cat'));
    if (!immuneSlow && this.world.isInsideSlowZone(bot.position.x, bot.position.z, bot.team)) speed *= 0.50;
    if (dk && bot.activeDrinkTimer > 0) {
      if (dk.id === 'speed') speed *= dk.speedMul;
      else if (dk.id === 'size' && bot.team === 'mouse') speed *= dk.mouseSpeedMul;
      else if (dk.id === 'shield_gold') speed *= (bot.team === 'cat' ? dk.catSpeedMul : dk.mouseSpeedMul);
      else if (dk.id === 'disguise_rainbow' && bot.team === 'cat') speed *= dk.catSpeedMul;
    }

    let vx = 0, vz = 0;
    if (bot.dashTimer > 0) {
      bot.dashTimer = Math.max(0, bot.dashTimer - dt);
      vx = bot.dashVel.x;
      vz = bot.dashVel.z;
    } else {
      const dx = tx - bot.position.x;
      const dz = tz - bot.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        bot.moving = false;
        return;
      }
      vx = (dx / dist) * speed;
      vz = (dz / dist) * speed;
      bot.yaw = Math.atan2(-vx, -vz);
    }

    const stepX = bot.position.x + vx * dt;
    const stepZ = bot.position.z + vz * dt;
    let moved = false;
    if (!this.world.isPositionBlocked(stepX, bot.position.z, 0.38, bot.position.y, bot.crouching)) {
      bot.position.x = stepX;
      moved = true;
    }
    if (!this.world.isPositionBlocked(bot.position.x, stepZ, 0.38, bot.position.y, bot.crouching)) {
      bot.position.z = stepZ;
      moved = true;
    }
    // 撞墙防卡死微绕行
    if (!moved) {
      bot.stuckTimer += dt;
      const sideYaw = bot.yaw + (bot.stuckTimer > 0.6 ? -Math.PI * 0.55 : Math.PI * 0.55);
      const ax = bot.position.x - Math.sin(sideYaw) * speed * dt;
      const az = bot.position.z - Math.cos(sideYaw) * speed * dt;
      if (!this.world.isPositionBlocked(ax, az, 0.38, bot.position.y, bot.crouching)) {
        bot.position.x = ax;
        bot.position.z = az;
      }
      if (bot.stuckTimer > 1.2) {
        bot.stuckTimer = 0;
        bot.path = [];
        bot.pathIdx = 0;
      }
    } else {
      bot.stuckTimer = Math.max(0, bot.stuckTimer - dt);
    }
    bot.position.y = this.world.getGroundHeight(bot.position.x, bot.position.z, bot.position.y + 0.3);
    bot.moving = true;
  }

  clearBots() {
    for (const b of this.bots) {
      this._disposeVisual(b.visual);
    }
    this.bots.length = 0;
    if (this.localVisual) {
      this._disposeVisual(this.localVisual);
      this.localVisual = null;
    }
    this._soundEvents.length = 0;
  }

  dispose() {
    this.clearBots();
    for (const d of this._disposables) {
      try { d.dispose(); } catch {}
    }
    this._disposables.length = 0;
  }
}
