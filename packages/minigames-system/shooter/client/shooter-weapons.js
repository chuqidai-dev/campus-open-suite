import * as THREE from '../../../../vendor/three/build/three.module.js';
import { WEAPONS } from './shooter-config.js';

/**
 * 《航迹协议 · BUAA VALOR》第一人称 ViewModel 3D 枪模与瓦罗兰特弹道/三部位命中解算器
 * - 独立前景渲染场景（vmScene + vmCamera），深度清零二次叠加，贴墙架枪 0 穿模、0 新增自定义 Shader
 * - 严格实现：移动散布惩罚、滞空散布、急停首发极准、连射爬升与停火快速复位
 * - 三部位精准 Hitbox 判定（头 / 躯干 / 下肢）
 */

export class ShooterWeaponSystem {
  constructor() {
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(60, window.innerWidth / Math.max(1, window.innerHeight), 0.02, 10);

    // 棚拍三点冷暖立体光：主光偏左上前精准打亮第一人称可见侧面与顶部导轨，突出金属/哑光/光子材质对比
    const amb = new THREE.AmbientLight(0xd8ecff, 0.92);
    const hemi = new THREE.HemisphereLight(0xf8fcff, 0x4b6378, 1.25);
    const key = new THREE.DirectionalLight(0xfff6e8, 2.25);
    key.position.set(-1.35, 2.3, 2.1);
    const rim = new THREE.DirectionalLight(0x7be4ff, 1.15);
    rim.position.set(1.9, 1.25, -1.6);
    const bounce = new THREE.DirectionalLight(0xffdca6, 0.55);
    bounce.position.set(-0.6, -1.4, 1.2);
    this.vmScene.add(amb, hemi, key, rim, bounce);

    this.gunRoot = new THREE.Group();
    this.vmScene.add(this.gunRoot);

    this._disposables = [];
    this._models = {};
    this._muzzleLight = null;
    this._muzzleFlash = null;
    this._adsBlend = 0;
    this._crouchBlend = 0;
    this._boltKick = 0;
    this._buildAllWeaponModels();

    // 当前持枪状态
    this.primaryId = 'vandal';
    this.secondaryId = 'classic';
    this.activeSlot = 1; // 1=主武器, 2=副武器
    this.ammoState = {};
    this.resetLoadout('vandal', 'classic');

    // 射击与动画动力学
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.equipTimer = 0;
    this.ads = false;
    this.spreadBloom = 0;
    this.shotsInBurst = 0;
    this.kickBack = 0;
    this.kickPitch = 0;
    this.muzzleTimer = 0;
    this.bobPhase = 0;
    this.currentSpreadRad = 0.002;
  }

  _track(res) {
    if (res) this._disposables.push(res);
    return res;
  }

  /**
   * 生成与人物 16×16 贴图同精度的像素色块武器纹理（NearestFilter 锐利硬边，零糊边、0 新增着色器）
   */
  _makePixelTex(w, h, drawFn) {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return this._track(tex);
  }

  /**
   * 像素方块风武器库（严格对齐 character.js 像素小人方块精度：纯方体拼接 + 六面 UV 对齐的像素色块拼接涂装）
   */
  _buildAllWeaponModels() {
    const makeMat = (tex, roughness = 0.76, metalness = 0.14) => this._track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness,
      metalness,
    }));

    // 1. 通用 UV 对齐像素色块材质组（侧面 W×H 沿枪管 Z、顶面 H×W 沿枪管 Z、端面方形，确保零拉伸）
    // 1a. 深灰装甲像素色块（用于枪托、下机匣、消音器、准星框）
    const texDarkSide = this._makePixelTex(16, 6, (c) => {
      c.fillStyle = '#24313f'; c.fillRect(0, 0, 16, 6);
      c.fillStyle = '#334558'; c.fillRect(0, 0, 16, 1); c.fillRect(2, 1, 4, 2); c.fillRect(10, 2, 4, 2);
      c.fillStyle = '#19222d'; c.fillRect(0, 5, 16, 1); c.fillRect(7, 1, 2, 4);
      c.fillStyle = '#4e657c'; c.fillRect(2, 1, 2, 1); c.fillRect(10, 2, 2, 1);
    });
    const texDarkTop = this._makePixelTex(6, 16, (c) => {
      c.fillStyle = '#263443'; c.fillRect(0, 0, 6, 16);
      c.fillStyle = '#35485c'; c.fillRect(1, 0, 4, 16);
      c.fillStyle = '#1a232e'; c.fillRect(0, 4, 6, 1); c.fillRect(0, 11, 6, 1); c.fillRect(2, 6, 2, 4);
      c.fillStyle = '#4d657d'; c.fillRect(1, 2, 4, 1); c.fillRect(1, 13, 4, 1);
    });
    const texDarkEnd = this._makePixelTex(6, 6, (c) => {
      c.fillStyle = '#1b2530'; c.fillRect(0, 0, 6, 6);
      c.fillStyle = '#253342'; c.fillRect(1, 1, 4, 4);
      c.fillStyle = '#161f29'; c.fillRect(2, 2, 2, 2);
    });
    const matDarkSide = makeMat(texDarkSide, 0.78, 0.14);
    const matDarkTop = makeMat(texDarkTop, 0.78, 0.14);
    const matDarkEnd = makeMat(texDarkEnd, 0.80, 0.14);
    const matDark = [matDarkSide, matDarkSide, matDarkTop, matDarkTop, matDarkEnd, matDarkEnd];

    // 1b. 枪管/护木散热像素条纹
    const texMidSide = this._makePixelTex(16, 4, (c) => {
      c.fillStyle = '#475b70'; c.fillRect(0, 0, 16, 4);
      c.fillStyle = '#627a92'; c.fillRect(0, 0, 16, 1);
      c.fillStyle = '#2b3846'; c.fillRect(0, 3, 16, 1);
      for (let x = 2; x < 14; x += 3) {
        c.fillStyle = '#1e2833'; c.fillRect(x, 1, 1, 2);
        c.fillStyle = '#8aa2b9'; c.fillRect(x + 1, 1, 1, 1);
      }
    });
    const texMidTop = this._makePixelTex(4, 16, (c) => {
      c.fillStyle = '#4f647a'; c.fillRect(0, 0, 4, 16);
      c.fillStyle = '#6b839b'; c.fillRect(1, 0, 2, 16);
      for (let y = 2; y < 14; y += 3) {
        c.fillStyle = '#232f3c'; c.fillRect(1, y, 2, 1);
      }
    });
    const matMidSide = makeMat(texMidSide, 0.72, 0.18);
    const matMidTop = makeMat(texMidTop, 0.72, 0.18);
    const matMid = [matMidSide, matMidSide, matMidTop, matMidTop, matDarkEnd, matDarkEnd];

    // 1c. 顶导轨像素刻槽（顶面横槽沿枪身排布，第一人称正上方视角极清晰）
    const texRailSide = this._makePixelTex(24, 4, (c) => {
      c.fillStyle = '#dce6f0'; c.fillRect(0, 0, 24, 4);
      c.fillStyle = '#f3f8fc'; c.fillRect(0, 0, 24, 1);
      c.fillStyle = '#9db1c5'; c.fillRect(0, 3, 24, 1);
      for (let x = 2; x < 22; x += 3) {
        c.fillStyle = '#6d8297'; c.fillRect(x, 1, 1, 2);
      }
      c.fillStyle = '#4ec8f5'; c.fillRect(5, 1, 3, 2); c.fillRect(16, 1, 3, 2);
    });
    const texRailTop = this._makePixelTex(6, 24, (c) => {
      c.fillStyle = '#d5e1ec'; c.fillRect(0, 0, 6, 24);
      c.fillStyle = '#eef5fb'; c.fillRect(1, 0, 4, 24);
      for (let y = 2; y < 22; y += 2) {
        c.fillStyle = '#879cb2'; c.fillRect(1, y, 4, 1);
      }
      c.fillStyle = '#4ec8f5'; c.fillRect(2, 5, 2, 2); c.fillRect(2, 15, 2, 2);
    });
    const matRailSide = makeMat(texRailSide, 0.70, 0.10);
    const matRailTop = makeMat(texRailTop, 0.70, 0.10);
    const matLight = [matRailSide, matRailSide, matRailTop, matRailTop, matDarkEnd, matDarkEnd];

    // 1d. 战术格纹像素握把
    const texGrip = this._makePixelTex(8, 12, (c) => {
      c.fillStyle = '#1b2530'; c.fillRect(0, 0, 8, 12);
      for (let y = 1; y < 11; y += 2) {
        for (let x = 0; x < 8; x += 2) {
          c.fillStyle = ((x + y) & 2) ? '#2c3c4e' : '#22303f';
          c.fillRect(x, y, 2, 2);
        }
      }
      c.fillStyle = '#43586e'; c.fillRect(0, 0, 8, 1);
      c.fillStyle = '#121921'; c.fillRect(0, 11, 8, 1);
    });
    const matGrip = makeMat(texGrip, 0.86, 0.06);

    // 1e. 第一人称北航校服像素衣袖（侧面与顶面色带对齐环绕）+ 像素袖口 + 像素手
    const texSleeveSide = this._makePixelTex(16, 6, (c) => {
      c.fillStyle = '#27496b'; c.fillRect(0, 0, 16, 6);
      c.fillStyle = '#36638f'; c.fillRect(0, 0, 16, 1); c.fillRect(2, 1, 3, 2); c.fillRect(11, 2, 3, 2);
      c.fillStyle = '#1d3752'; c.fillRect(0, 5, 16, 1); c.fillRect(9, 1, 2, 4);
      // 环绕式北航蓝白金校服色块条
      c.fillStyle = '#ebf4fc'; c.fillRect(6, 0, 2, 6);
      c.fillStyle = '#ecc262'; c.fillRect(8, 0, 1, 6);
    });
    const texSleeveTop = this._makePixelTex(6, 16, (c) => {
      c.fillStyle = '#2c5277'; c.fillRect(0, 0, 6, 16);
      c.fillStyle = '#3a6a98'; c.fillRect(1, 0, 4, 16);
      c.fillStyle = '#1f3b58'; c.fillRect(0, 10, 6, 2);
      c.fillStyle = '#ebf4fc'; c.fillRect(0, 6, 6, 2);
      c.fillStyle = '#ecc262'; c.fillRect(0, 8, 6, 1);
    });
    const matSleeveSide = makeMat(texSleeveSide, 0.84, 0.04);
    const matSleeveTop = makeMat(texSleeveTop, 0.84, 0.04);
    const matSleeve = [matSleeveSide, matSleeveSide, matSleeveTop, matSleeveTop, matDarkEnd, matDarkEnd];

    const texCuff = this._makePixelTex(8, 4, (c) => {
      c.fillStyle = '#e8c15e'; c.fillRect(0, 0, 8, 4);
      c.fillStyle = '#f8e096'; c.fillRect(0, 0, 8, 1);
      c.fillStyle = '#c59c3c'; c.fillRect(0, 3, 8, 1);
      c.fillStyle = '#ffffff'; c.fillRect(2, 1, 4, 2);
    });
    const matCuff = makeMat(texCuff, 0.72, 0.08);

    const texHand = this._makePixelTex(8, 8, (c) => {
      c.fillStyle = '#ecc0a3'; c.fillRect(0, 0, 8, 8);
      c.fillStyle = '#f7d5be'; c.fillRect(0, 0, 8, 2); c.fillRect(1, 2, 3, 2);
      c.fillStyle = '#d3a181'; c.fillRect(0, 6, 8, 2); c.fillRect(5, 4, 2, 2);
    });
    const matHand = makeMat(texHand, 0.84, 0.02);

    // 2. 五款武器专属高辨识像素拼色涂装（拒绝纯色塑料：主基色 + 对比大色块 + 主题亮色几何块 + 像素散热槽）
    const SKIN_THEMES = {
      classic: {
        base: '#cad7e4', panel: '#eef5fb', contrast: '#35485b', shadow: '#8da2b7',
        accentA: '#f59e38', accentB: '#4cc4f0', stripe: '#ffffff',
      },
      spectre: {
        base: '#284550', panel: '#3d6675', contrast: '#dfefe9', shadow: '#192d35',
        accentA: '#4be29a', accentB: '#f2c458', stripe: '#b9f7da',
      },
      phantom: {
        base: '#e4eef6', panel: '#f8fcff', contrast: '#2a3d52', shadow: '#aec2d6',
        accentA: '#46c6f5', accentB: '#f08256', stripe: '#98e4ff',
      },
      vandal: {
        base: '#2a3f56', panel: '#415f80', contrast: '#dce7f3', shadow: '#1a2838',
        accentA: '#f0be4d', accentB: '#4ec8f5', stripe: '#f8fcff',
      },
      operator: {
        base: '#1f344d', panel: '#34557a', contrast: '#d8e6f4', shadow: '#132133',
        accentA: '#f2c14b', accentB: '#56d6ff', stripe: '#eef6fc',
      },
    };

    const makeWeaponBodyMat = (id) => {
      const t = SKIN_THEMES[id] || SKIN_THEMES.vandal;
      // 侧面 24×8 像素拼块（严格对齐长条机匣比例，块面方正硬朗）
      const texSide = this._makePixelTex(24, 8, (c) => {
        c.fillStyle = t.base; c.fillRect(0, 0, 24, 8);
        c.fillStyle = t.panel; c.fillRect(0, 0, 24, 2);
        c.fillStyle = t.shadow; c.fillRect(0, 6, 24, 2);

        // 大块高对比拼色装甲板块（一眼告别纯色）
        c.fillStyle = t.contrast;
        c.fillRect(2, 1, 6, 4);
        c.fillRect(15, 2, 5, 4);
        c.fillStyle = t.panel;
        c.fillRect(8, 2, 5, 3);
        c.fillRect(20, 1, 3, 4);
        c.fillStyle = t.shadow;
        c.fillRect(10, 5, 5, 2);

        // 主题亮色阶梯色块 + 辅助撞色块
        c.fillStyle = t.accentA;
        c.fillRect(4, 3, 4, 2);
        c.fillRect(7, 2, 3, 2);
        c.fillRect(17, 3, 4, 2);
        c.fillStyle = t.accentB;
        c.fillRect(12, 2, 3, 3);
        c.fillRect(21, 3, 2, 2);
        c.fillStyle = t.stripe;
        c.fillRect(3, 1, 4, 1);
        c.fillRect(16, 1, 4, 1);

        // 像素散热槽与铆钉黑点
        c.fillStyle = '#141c24';
        c.fillRect(1, 2, 1, 1); c.fillRect(1, 5, 1, 1);
        c.fillRect(14, 5, 1, 2); c.fillRect(16, 5, 1, 2); c.fillRect(18, 5, 1, 2);
        c.fillRect(23, 2, 1, 1); c.fillRect(23, 5, 1, 1);
      });

      // 顶面 6×24 像素拼块（第一人称低头/持枪顶视正对玩家）
      const texTop = this._makePixelTex(6, 24, (c) => {
        c.fillStyle = t.base; c.fillRect(0, 0, 6, 24);
        c.fillStyle = t.panel; c.fillRect(1, 0, 4, 24);
        // 纵向几何大色块拼接
        c.fillStyle = t.contrast;
        c.fillRect(0, 3, 6, 5);
        c.fillRect(1, 14, 4, 5);
        // 主题双色块条
        c.fillStyle = t.accentA;
        c.fillRect(1, 5, 4, 2);
        c.fillRect(2, 11, 2, 3);
        c.fillStyle = t.accentB;
        c.fillRect(1, 16, 4, 2);
        c.fillStyle = t.stripe;
        c.fillRect(2, 1, 2, 2);
        c.fillRect(2, 20, 2, 2);
        // 暗色接缝
        c.fillStyle = t.shadow;
        c.fillRect(0, 9, 6, 1);
        c.fillRect(0, 19, 6, 1);
      });

      // 端面 8×8 深色金属背板（避免亮色方块透过右下角半透明弹药栏形成色块错觉）
      const texEnd = this._makePixelTex(8, 8, (c) => {
        c.fillStyle = t.shadow; c.fillRect(0, 0, 8, 8);
        c.fillStyle = t.base; c.fillRect(1, 1, 6, 6);
        c.fillStyle = t.shadow; c.fillRect(2, 2, 4, 4);
      });

      const mSide = makeMat(texSide, 0.70, 0.14);
      const mTop = makeMat(texTop, 0.70, 0.14);
      const mEnd = makeMat(texEnd, 0.72, 0.14);
      return [mSide, mSide, mTop, mTop, mEnd, mEnd];
    };

    const makeWeaponAccentMat = (id) => {
      const t = SKIN_THEMES[id] || SKIN_THEMES.vandal;
      const tex = this._makePixelTex(12, 4, (c) => {
        c.fillStyle = t.accentB; c.fillRect(0, 0, 12, 4);
        c.fillStyle = t.contrast; c.fillRect(0, 0, 3, 4); c.fillRect(9, 0, 3, 4);
        c.fillStyle = t.accentA; c.fillRect(4, 1, 4, 2);
        c.fillStyle = t.stripe; c.fillRect(4, 0, 4, 1);
      });
      return makeMat(tex, 0.64, 0.14);
    };

    const makeWeaponMagMat = (id) => {
      const t = SKIN_THEMES[id] || SKIN_THEMES.vandal;
      const tex = this._makePixelTex(8, 16, (c) => {
        c.fillStyle = '#1d2733'; c.fillRect(0, 0, 8, 16);
        for (let y = 2; y < 14; y += 3) {
          c.fillStyle = '#2f4052'; c.fillRect(1, y, 6, 2);
        }
        c.fillStyle = t.contrast; c.fillRect(1, 1, 6, 2);
        c.fillStyle = t.accentA; c.fillRect(1, 12, 6, 2);
        c.fillStyle = t.accentB; c.fillRect(3, 5, 2, 5);
      });
      return makeMat(tex, 0.80, 0.10);
    };

    const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const geo = this._track(new THREE.BoxGeometry(w, h, d));
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      parent.add(m);
      return m;
    };

    // 极简方块镂空准星（3 块方框 + 1 颗发光像素红点块，干净不遮视野）
    const addBlockSight = (parent, yBase, zPos, matGlow) => {
      addBox(parent, 0.008, 0.032, 0.040, matDark, -0.020, yBase + 0.016, zPos);
      addBox(parent, 0.008, 0.032, 0.040, matDark,  0.020, yBase + 0.016, zPos);
      addBox(parent, 0.048, 0.008, 0.040, matDark,  0,     yBase + 0.032, zPos);
      addBox(parent, 0.007, 0.007, 0.007, matGlow,  0,     yBase + 0.017, zPos);
    };

    // 与人物同精度的极简方块像素双臂（带像素校服袖纹 + 袖口金条 + 像素方块手）
    const addPixelHands = (parent, isPistol) => {
      if (isPistol) {
        addBox(parent, 0.060, 0.060, 0.19, matSleeve,  0.032, -0.128, 0.155, -0.22, -0.10, 0);
        addBox(parent, 0.052, 0.052, 0.058, matHand,   0.008, -0.068, 0.052,  0.18, 0, 0);
        addBox(parent, 0.056, 0.056, 0.18, matSleeve, -0.060, -0.132, 0.135, -0.20,  0.22, 0);
        addBox(parent, 0.048, 0.048, 0.056, matHand,  -0.016, -0.076, 0.044,  0.16,  0.10, 0);
      } else {
        addBox(parent, 0.064, 0.064, 0.21, matSleeve,  0.040, -0.128, 0.175, -0.18, -0.14, 0);
        addBox(parent, 0.066, 0.066, 0.016, matCuff,   0.026, -0.104, 0.095, -0.18, -0.14, 0);
        addBox(parent, 0.054, 0.054, 0.062, matHand,   0.010, -0.072, 0.058,  0.20, 0, 0);
        addBox(parent, 0.062, 0.062, 0.24, matSleeve, -0.092, -0.122, -0.12, -0.14,  0.34, 0.08);
        addBox(parent, 0.054, 0.048, 0.064, matHand,  -0.020, -0.054, -0.235, 0.08,  0.18, -0.10);
      }
    };

    const MUZZLE_Z = {
      classic: -0.24,
      spectre: -0.54,
      phantom: -0.68,
      vandal: -0.66,
      operator: -0.92,
    };

    for (const [id, cfg] of Object.entries(WEAPONS)) {
      const g = new THREE.Group();
      const matBody = makeWeaponBodyMat(id);
      const matMag = makeWeaponMagMat(id);
      const matAccent2 = makeWeaponAccentMat(id);
      const matGlow = this._track(new THREE.MeshBasicMaterial({ color: cfg.trimColor }));
      let boltMesh = null;

      if (id === 'classic') {
        // 1. 星火 · Classic（像素拼色套筒手枪）
        boltMesh = addBox(g, 0.046, 0.042, 0.23, matBody, 0, 0.032, -0.050);
        addBox(g, 0.042, 0.028, 0.21, matDark, 0, -0.002, -0.044);
        addBox(g, 0.050, 0.010, 0.085, matGlow, 0, 0.036, -0.085);
        addBox(g, 0.024, 0.024, 0.055, matMid, 0, 0.026, -0.190);
        addBox(g, 0.012, 0.010, 0.014, matGlow, 0, 0.058, -0.148);
        addBox(g, 0.038, 0.112, 0.056, matGrip, 0, -0.058, 0.046, 0.22);
        addBox(g, 0.042, 0.014, 0.060, matGlow, 0, -0.112, 0.058, 0.22);

      } else if (id === 'spectre') {
        // 2. 蜂鸟 · Spectre（暗青柠绿像素色块消音冲锋枪）
        addBox(g, 0.062, 0.080, 0.34, matBody, 0, 0.016, -0.090);
        addBox(g, 0.054, 0.018, 0.30, matLight, 0, 0.056, -0.090);
        boltMesh = addBox(g, 0.022, 0.014, 0.040, matLight, -0.036, 0.038, -0.14);
        addBox(g, 0.042, 0.042, 0.23, matDark, 0, 0.022, -0.375);
        addBox(g, 0.046, 0.046, 0.032, matAccent2, 0, 0.022, -0.310);
        addBox(g, 0.066, 0.014, 0.20, matGlow, 0, 0.038, -0.100);
        addBox(g, 0.036, 0.160, 0.048, matMag, 0, -0.092, -0.135, -0.12);
        addBox(g, 0.040, 0.105, 0.054, matGrip, 0, -0.068, 0.052, 0.22);
        addBox(g, 0.044, 0.054, 0.16, matDark, 0, 0.010, 0.155);
        addBlockSight(g, 0.064, -0.055, matGlow);

      } else if (id === 'phantom') {
        // 3. 光翼 · Phantom（陶瓷白冰蓝像素色块消音步枪）
        addBox(g, 0.062, 0.052, 0.44, matBody, 0, 0.034, -0.140);
        addBox(g, 0.058, 0.044, 0.42, matDark,  0, -0.010, -0.135);
        boltMesh = addBox(g, 0.020, 0.014, 0.044, matMid, -0.036, 0.042, -0.085);
        addBox(g, 0.036, 0.036, 0.28, matDark,  0, 0.022, -0.500);
        addBox(g, 0.040, 0.040, 0.034, matGlow, 0, 0.022, -0.425);
        addBox(g, 0.066, 0.012, 0.34, matGlow,  0, 0.036, -0.160);
        addBox(g, 0.066, 0.022, 0.085, matAccent2, 0, 0.012, -0.060);
        addBox(g, 0.040, 0.150, 0.060, matMag, 0, -0.095, -0.150, -0.14);
        addBox(g, 0.040, 0.106, 0.054, matGrip, 0, -0.068, 0.058, 0.24);
        addBox(g, 0.048, 0.064, 0.17, matBody, 0, 0.004, 0.165);
        addBlockSight(g, 0.062, -0.055, matGlow);

      } else if (id === 'vandal') {
        // 4. 航刃 · Vandal（青石暖金双色像素拼块突击步枪）
        addBox(g, 0.066, 0.084, 0.44, matBody,  0, 0.018, -0.135);
        addBox(g, 0.056, 0.022, 0.42, matLight, 0, 0.058, -0.135);
        boltMesh = addBox(g, 0.024, 0.014, 0.050, matLight, -0.040, 0.044, -0.095);
        addBox(g, 0.070, 0.016, 0.26, matGlow,  0, 0.028, -0.160);
        addBox(g, 0.070, 0.022, 0.078, matAccent2, 0, 0.004, -0.270);
        addBox(g, 0.030, 0.030, 0.26, matMid,   0, 0.024, -0.485);
        addBox(g, 0.040, 0.038, 0.065, matDark, 0, 0.024, -0.625);
        addBox(g, 0.042, 0.165, 0.064, matMag, 0, -0.100, -0.165, -0.22);
        addBox(g, 0.042, 0.110, 0.056, matGrip, 0, -0.070, 0.056, 0.24);
        addBox(g, 0.046, 0.046, 0.18, matDark,  0, 0.002, 0.175);
        addBox(g, 0.050, 0.020, 0.045, matGlow, 0, 0.006, 0.235);
        addBlockSight(g, 0.068, -0.048, matGlow);

      } else if (id === 'operator') {
        // 5. 穿云 · Operator（深海蓝金像素色块重狙 + 像素光学瞄具）
        addBox(g, 0.070, 0.090, 0.54, matBody,  0, 0.014, -0.175);
        addBox(g, 0.058, 0.018, 0.48, matLight, 0, 0.060, -0.175);
        boltMesh = addBox(g, 0.036, 0.016, 0.024, matLight, 0.046, 0.030, -0.02);
        addBox(g, 0.074, 0.014, 0.36, matGlow,  0, 0.032, -0.220);
        addBox(g, 0.074, 0.022, 0.095, matAccent2, 0, -0.004, -0.340);
        addBox(g, 0.032, 0.032, 0.42, matMid,   0, 0.024, -0.655);
        addBox(g, 0.052, 0.042, 0.085, matDark, 0, 0.024, -0.885);
        // 简洁方块像素狙击镜
        addBox(g, 0.038, 0.028, 0.14, matDark,  0, 0.076, -0.155);
        addBox(g, 0.054, 0.054, 0.28, matBody,  0, 0.110, -0.165);
        addBox(g, 0.062, 0.062, 0.055, matGlow, 0, 0.110, -0.305);
        addBox(g, 0.046, 0.095, 0.090, matMag,  0, -0.074, -0.175);
        addBox(g, 0.044, 0.110, 0.056, matGrip, 0, -0.070, 0.058, 0.22);
        addBox(g, 0.052, 0.056, 0.20, matDark,  0, 0.010, 0.195);
      }

      addPixelHands(g, id === 'classic');

      g.userData = {
        bolt: boltMesh,
        boltBaseZ: boltMesh ? boltMesh.position.z : 0,
        glowMat: matGlow,
        baseGlowHex: cfg.trimColor,
        muzzleZ: MUZZLE_Z[id] || -0.66,
      };
      g.visible = false;
      this.gunRoot.add(g);
      this._models[id] = g;
    }

    // 简洁方块像素枪口闪光（十字双片 + 核心方块，匹配像素画风）
    const flashGroup = new THREE.Group();
    const flashMat = this._track(new THREE.MeshBasicMaterial({
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const wingGeo = this._track(new THREE.PlaneGeometry(0.14, 0.038));
    const w1 = new THREE.Mesh(wingGeo, flashMat);
    const w2 = new THREE.Mesh(wingGeo, flashMat);
    w2.rotation.z = Math.PI * 0.5;
    const core = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.036, 0.036, 0.036)), this._track(new THREE.MeshBasicMaterial({ color: 0xffffff })));
    flashGroup.add(w1, w2, core);
    flashGroup.visible = false;
    flashGroup.userData = { flashMat };
    this.gunRoot.add(flashGroup);
    this._muzzleFlash = flashGroup;
  }

  resize(w, h) {
    this.vmCamera.aspect = w / Math.max(1, h);
    this.vmCamera.updateProjectionMatrix();
  }

  resetLoadout(primaryId = 'vandal', secondaryId = 'classic') {
    this.primaryId = primaryId || null;
    this.secondaryId = secondaryId || 'classic';
    this.ammoState = {};
    for (const [id, cfg] of Object.entries(WEAPONS)) {
      this.ammoState[id] = { mag: cfg.magSize, reserve: cfg.reserveSize };
    }
    this.activeSlot = this.primaryId ? 1 : 2;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.equipTimer = 0.25;
    this.ads = false;
    this.spreadBloom = 0;
    this.shotsInBurst = 0;
    this._syncVisibleModel();
  }

  equipWeaponById(weaponId) {
    const cfg = WEAPONS[weaponId];
    if (!cfg) return;
    if (cfg.slot === 1) {
      this.primaryId = weaponId;
      this.activeSlot = 1;
    } else {
      this.secondaryId = weaponId;
      this.activeSlot = 2;
    }
    this.ammoState[weaponId] = { mag: cfg.magSize, reserve: cfg.reserveSize };
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.equipTimer = cfg.equipSec * 0.55;
    this.ads = false;
    this.spreadBloom = 0;
    this._syncVisibleModel();
  }

  switchSlot(slot) {
    if (slot === 1 && !this.primaryId) return false;
    if (slot === this.activeSlot) return false;
    this.activeSlot = slot === 1 ? 1 : 2;
    const cfg = this.getActiveWeapon();
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.equipTimer = cfg.equipSec;
    this.ads = false;
    this.spreadBloom = 0;
    this.shotsInBurst = 0;
    this._syncVisibleModel();
    return true;
  }

  getActiveWeaponId() {
    return (this.activeSlot === 1 && this.primaryId) ? this.primaryId : this.secondaryId;
  }

  getActiveWeapon() {
    return WEAPONS[this.getActiveWeaponId()] || WEAPONS.classic;
  }

  getActiveAmmo() {
    const id = this.getActiveWeaponId();
    if (!this.ammoState[id]) {
      const cfg = WEAPONS[id];
      this.ammoState[id] = { mag: cfg.magSize, reserve: cfg.reserveSize };
    }
    return this.ammoState[id];
  }

  _syncVisibleModel() {
    const cur = this.getActiveWeaponId();
    for (const [id, m] of Object.entries(this._models)) {
      m.visible = (id === cur);
    }
  }

  startReload() {
    if (this.reloadTimer > 0) return false;
    const cfg = this.getActiveWeapon();
    const st = this.getActiveAmmo();
    if (st.mag >= cfg.magSize || st.reserve <= 0) return false;
    this.reloadTimer = cfg.reloadSec;
    this.ads = false;
    return true;
  }

  setAds(active) {
    const cfg = this.getActiveWeapon();
    if (this.reloadTimer > 0 || this.equipTimer > 0) {
      this.ads = false;
      return;
    }
    this.ads = !!active && cfg.scopeMode !== 'none';
  }

  isSniperScoped() {
    return this.ads && this.getActiveWeapon().scopeMode === 'sniper';
  }

  /**
   * 实时计算当前动态散布弧度（用于驱动瓦罗兰特动态准星与射击精准度）
   */
  computeCurrentSpread(fpsCtrl) {
    const cfg = this.getActiveWeapon();
    const hSpeed = fpsCtrl.getHorizontalSpeed();
    let base = cfg.spreadBase;
    if (cfg.scopeMode === 'sniper' && !this.ads && cfg.spreadHip) {
      base = cfg.spreadHip;
    }
    // 急停判断：速度低于 0.75 m/s 视为完全急停，享受极致首发精准！
    const moveRatio = Math.max(0, Math.min(1, (hSpeed - 0.75) / 4.6));
    let spread = base + moveRatio * cfg.spreadMove + this.spreadBloom;
    if (!fpsCtrl.grounded) spread += cfg.spreadJump;
    if (fpsCtrl.crouching && fpsCtrl.grounded) spread *= 0.74;
    if (this.ads && cfg.scopeMode !== 'none') spread *= (cfg.scopeMode === 'sniper' ? 0.25 : 0.76);
    if (fpsCtrl.concussTime > 0) spread += 0.045;
    this.currentSpreadRad = Math.min(0.22, spread);
    return this.currentSpreadRad;
  }

  /**
   * 尝试开火；若成功射出，返回发射参数列表（支持 Classic 右键 3 连发）
   */
  tryFire(fpsCtrl, isAlt = false, stimBoost = false) {
    if (this.fireCooldown > 0 || this.reloadTimer > 0 || this.equipTimer > 0) return null;
    const cfg = this.getActiveWeapon();
    const st = this.getActiveAmmo();
    if (st.mag <= 0) {
      this.startReload();
      return { empty: true };
    }

    const burstCount = (isAlt && cfg.altBurst) ? Math.min(cfg.altBurst, st.mag) : 1;
    st.mag -= burstCount;

    const rpmMul = stimBoost ? 1.15 : 1.0;
    const baseInterval = 60 / (cfg.rpm * rpmMul);
    this.fireCooldown = (isAlt && cfg.altBurst) ? baseInterval * 2.1 : baseInterval;

    const spread = this.computeCurrentSpread(fpsCtrl) + (burstCount > 1 ? 0.022 : 0);
    const shots = [];
    const eye = fpsCtrl.getEyePosition(new THREE.Vector3());
    const fwd = fpsCtrl.getForwardDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

    for (let i = 0; i < burstCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * spread;
      const sx = Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad;
      const dir = fwd.clone()
        .addScaledVector(right, sx)
        .addScaledVector(up, sy)
        .normalize();
      shots.push({ origin: eye.clone(), dir, weapon: cfg });
    }

    // 施加瓦罗兰特后坐力与扩散积累
    this.shotsInBurst++;
    this.spreadBloom = Math.min(cfg.spreadMax, this.spreadBloom + cfg.spreadPerShot * burstCount);
    const yawSign = (this.shotsInBurst > 3 ? (Math.random() - 0.5) * 2.0 : (Math.random() - 0.5) * 0.55);
    const kickP = cfg.recoilPitch * (this.ads ? 0.78 : 1.0);
    const kickY = cfg.recoilYaw * yawSign;
    fpsCtrl.applyRecoilKick(kickP, kickY);

    // 枪模视觉后坐、枪机拉栓弹动与枪口星芒火光
    this.kickBack = Math.min(0.085, this.kickBack + (cfg.scopeMode === 'sniper' ? 0.08 : 0.034));
    this.kickPitch = Math.min(0.24, this.kickPitch + (cfg.scopeMode === 'sniper' ? 0.22 : 0.088));
    this._boltKick = 1.0;
    this.muzzleTimer = 0.045;
    if (this._muzzleFlash) {
      const activeModel = this._models[cfg.id];
      const fm = this._muzzleFlash.userData?.flashMat;
      if (fm) fm.color.setHex(cfg.tracerColor);
      this._muzzleFlash.rotation.set(0, 0, Math.random() * Math.PI);
      const s = cfg.id === 'operator' ? 1.35 : (cfg.id === 'classic' ? 0.72 : 1.0);
      this._muzzleFlash.scale.setScalar(s * (0.88 + Math.random() * 0.25));
      const zOff = activeModel?.userData?.muzzleZ ?? (cfg.id === 'operator' ? -0.96 : (cfg.id === 'classic' ? -0.26 : -0.70));
      this._muzzleFlash.position.set(0, 0.024, zOff);
    }

    // 狙击开火后自动退镜拉栓（瓦罗兰特经典节奏）
    if (cfg.scopeMode === 'sniper') {
      this.ads = false;
    }
    if (st.mag <= 0 && st.reserve > 0) {
      this.reloadTimer = cfg.reloadSec;
      this.ads = false;
    }
    return { shots, weapon: cfg, reloadAuto: st.mag <= 0 };
  }

  update(dt, fpsCtrl) {
    const cfg = this.getActiveWeapon();
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.equipTimer > 0) this.equipTimer = Math.max(0, this.equipTimer - dt);

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const st = this.getActiveAmmo();
        const need = cfg.magSize - st.mag;
        const take = Math.min(need, st.reserve);
        st.mag += take;
        st.reserve -= take;
      }
    }

    // 扩散回复
    if (this.fireCooldown <= 0) {
      this.spreadBloom *= Math.exp(-cfg.recoilRecover * dt);
      if (this.spreadBloom < 0.0005) {
        this.spreadBloom = 0;
        this.shotsInBurst = 0;
      }
    }

    // 更新目标 FOV
    const desiredFov = this.ads ? cfg.adsFov : 75;
    fpsCtrl.setTargetFov(desiredFov);
    this.computeCurrentSpread(fpsCtrl);

    // 更新第一人称枪模位置/摇摆/滑套后坐/低弹药能源芯提示/换弹/开镜插值动画
    this.kickBack *= Math.exp(-16 * dt);
    this.kickPitch *= Math.exp(-14 * dt);
    this._boltKick *= Math.exp(-26 * dt);
    const adsTarget = (this.ads && cfg.scopeMode === 'ads') ? 1 : 0;
    this._adsBlend += (adsTarget - this._adsBlend) * Math.min(1, dt * 15);

    const activeModel = this._models[cfg.id];
    if (activeModel && activeModel.userData) {
      const ud = activeModel.userData;
      if (ud.bolt) {
        ud.bolt.position.z = ud.boltBaseZ + 0.052 * this._boltKick;
      }
      if (ud.glowMat) {
        const st = this.getActiveAmmo();
        const lowAmmo = st.mag <= Math.max(1, Math.ceil(cfg.magSize * 0.25));
        if (lowAmmo) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.016);
          ud.glowMat.color.setHex(pulse > 0.5 ? 0xff4e66 : 0xff9a52);
        } else {
          ud.glowMat.color.setHex(ud.baseGlowHex);
        }
      }
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this._muzzleFlash) this._muzzleFlash.visible = this.muzzleTimer > 0 && !this.isSniperScoped();
    } else if (this._muzzleFlash) {
      this._muzzleFlash.visible = false;
    }

    const spd = fpsCtrl.getHorizontalSpeed();
    if (fpsCtrl.grounded && spd > 0.3) {
      this.bobPhase += dt * (fpsCtrl.walking ? 6.5 : 10.5);
    } else {
      this.bobPhase += dt * 1.4;
    }
    const bobAmt = (fpsCtrl.grounded && spd > 0.3) ? (this.ads ? 0.0028 : 0.012) : 0.0022;
    const bobX = Math.cos(this.bobPhase) * bobAmt;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * bobAmt * 0.85;

    // 瓦罗兰特标准微内扣角（清晰展示侧面精工涂装、能量芯、导轨与全息瞄具），开镜平滑居中对齐红点！
    const hipX = cfg.id === 'classic' ? 0.20 : 0.228;
    const hipY = cfg.id === 'classic' ? -0.185 : -0.200;
    const hipZ = cfg.id === 'classic' ? -0.37 : -0.43;
    const adsY = cfg.id === 'classic' ? -0.064 : -0.097;
    const adsZ = -0.35;
    const b = this._adsBlend;
    const targetCrouch = fpsCtrl.crouching ? 1 : 0;
    this._crouchBlend = (this._crouchBlend || 0) + (targetCrouch - (this._crouchBlend || 0)) * (1 - Math.exp(-14 * dt));
    const cb = this._crouchBlend * (1 - b * 0.75);
    const baseX = hipX * (1 - b) - 0.012 * cb;
    const baseY = hipY + (adsY - hipY) * b - 0.022 * cb;
    const baseZ = hipZ + (adsZ - hipZ) * b + 0.014 * cb;
    const baseYaw = 0.085 * (1 - b);
    const baseRoll = -0.028 * (1 - b) - 0.055 * cb;

    let dropY = 0;
    let tiltX = 0;
    let rollZ = 0;
    if (this.reloadTimer > 0) {
      const p = Math.sin((1 - this.reloadTimer / cfg.reloadSec) * Math.PI);
      dropY = -0.18 * p;
      tiltX = -0.34 * p;
      rollZ = 0.42 * p;
    } else if (this.equipTimer > 0) {
      const p = this.equipTimer / Math.max(0.1, cfg.equipSec);
      dropY = -0.22 * p;
      tiltX = -0.40 * p;
      rollZ = 0.16 * p;
    }

    this.gunRoot.visible = !this.isSniperScoped();
    this.gunRoot.position.set(
      baseX + bobX,
      baseY - bobY + dropY,
      baseZ + this.kickBack
    );
    this.gunRoot.rotation.set(
      this.kickPitch + tiltX,
      baseYaw,
      baseRoll + rollZ - bobX * 1.4
    );
  }

  /**
   * 渲染前景第一人称枪模（清深叠加，杜绝贴墙穿模）
   */
  renderViewModel(renderer) {
    if (!this.gunRoot.visible) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.vmScene, this.vmCamera);
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    for (const d of this._disposables) {
      try { d.dispose(); } catch {}
    }
    this._disposables.length = 0;
  }
}

/**
 * 解析 3D 射线对人物三部位 Hitbox 求交（头 / 躯干 / 下肢）
 * actor: { id, team, alive, position: {x,y,z}, crouching }
 */
export function raycastActors(origin, dir, actors, ignoreId, maxDist) {
  let best = null;
  let bestDist = maxDist;

  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (!a.alive || a.id === ignoreId) continue;

    const px = a.position.x;
    const py = a.position.y;
    const pz = a.position.z;
    const scaleH = a.crouching ? 0.62 : 1.0;

    // 3 部位垂直分层（对齐 character.js 1.70m 方块像素小人真实尺寸，略留手感宽容度）
    const zones = [
      { part: 'head', r: 0.27, y0: py + 1.34 * scaleH, y1: py + 1.76 * scaleH },
      { part: 'body', r: 0.36, y0: py + 0.64 * scaleH, y1: py + 1.34 * scaleH },
      { part: 'leg',  r: 0.32, y0: py + 0.00,          y1: py + 0.64 * scaleH },
    ];

    for (let z = 0; z < zones.length; z++) {
      const zn = zones[z];
      const t = intersectRayAABB(
        origin,
        dir,
        px - zn.r, px + zn.r,
        zn.y0, zn.y1,
        pz - zn.r, pz + zn.r
      );
      if (t !== null && t > 0.05 && t < bestDist) {
        bestDist = t;
        best = {
          actor: a,
          part: zn.part,
          dist: t,
          point: new THREE.Vector3(
            origin.x + dir.x * t,
            origin.y + dir.y * t,
            origin.z + dir.z * t
          ),
        };
      }
    }
  }
  return best;
}

function intersectRayAABB(o, d, minX, maxX, minY, maxY, minZ, maxZ) {
  const invX = Math.abs(d.x) > 1e-7 ? 1 / d.x : 1e9;
  const invY = Math.abs(d.y) > 1e-7 ? 1 / d.y : 1e9;
  const invZ = Math.abs(d.z) > 1e-7 ? 1 / d.z : 1e9;

  let t1 = (minX - o.x) * invX;
  let t2 = (maxX - o.x) * invX;
  if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
  let tmin = t1, tmax = t2;

  let ty1 = (minY - o.y) * invY;
  let ty2 = (maxY - o.y) * invY;
  if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
  if (ty1 > tmin) tmin = ty1;
  if (ty2 < tmax) tmax = ty2;
  if (tmax < tmin || tmax < 0) return null;

  let tz1 = (minZ - o.z) * invZ;
  let tz2 = (maxZ - o.z) * invZ;
  if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
  if (tz1 > tmin) tmin = tz1;
  if (tz2 < tmax) tmax = tz2;
  if (tmax < tmin || tmax < 0) return null;

  return tmin > 0 ? tmin : (tmax > 0 ? tmax : null);
}
