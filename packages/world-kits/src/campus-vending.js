import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * hibuaa · 全校统一款自动饮料贩卖机资产库（v1.0）
 * - 统一全校宿舍区（1 / 3 / 6 / 7 / 8 / 20 / 21 公寓）全部自动饮料售货机模型；
 * - 精度与整体体素/低模校园（像素小人、校巴、分类垃圾亭）严格一致：
 *   ① 立体外框 + 底部压缩机散热踢脚 + 侧面散热百叶；
 *   ② 顶部北航蓝灯箱门头 + 顶盖檐 + 柔白橱窗照明灯条；
 *   ③ 真实内凹 3D 陈列橱窗（4 层铝制货架 + 20 瓶/罐共享材质低模多彩饮品，彻底告别糊成一片的平面贴纸盒）；
 *   ④ 右侧深炭操作面板（发光扫码屏 + 校园卡感应区 + 绿指示灯 + 实体按键区）；
 *   ⑤ 底部内凹取货口（倾斜银色推板 + 金属挡唇）；
 * - 全部实例共享单例几何与材质池，0 新增自定义 Shader，完美兼容 CampusStaticBatch 静态合批；
 * - 局部坐标系：宽沿 X，深沿 Z，正立面朝 +Z，底面严落 y = 0.000。
 */

const BASE_W = 1.16;
const BASE_H = 1.96;
const BASE_D = 0.78;

// 共享单例材质（0 新增着色器，跨全校 7 台零重复创建）
const MAT_SHELL   = new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.46, metalness: 0.08 });
const MAT_FRAME   = new THREE.MeshStandardMaterial({ color: 0x222c38, roughness: 0.56, metalness: 0.22 });
const MAT_DARK    = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.78, metalness: 0.14 });
const MAT_BLUE    = new THREE.MeshStandardMaterial({ color: 0x1a5eb0, roughness: 0.42, metalness: 0.12 });
const MAT_ALUM    = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.34, metalness: 0.48 });
const MAT_BACKLIT = new THREE.MeshStandardMaterial({ color: 0xe2f0fb, emissive: 0x486d8a, emissiveIntensity: 0.28, roughness: 0.52 });
const MAT_LED     = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff2ff, emissiveIntensity: 0.65, roughness: 0.22 });
const MAT_SCREEN  = new THREE.MeshStandardMaterial({ color: 0x34a6e6, emissive: 0x1b6ea8, emissiveIntensity: 0.42, roughness: 0.28 });
const MAT_QR_WHT  = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, emissive: 0x445868, emissiveIntensity: 0.18, roughness: 0.40 });
const MAT_GOLD    = new THREE.MeshStandardMaterial({ color: 0xf2c252, emissive: 0x4d380c, emissiveIntensity: 0.22, roughness: 0.34 });
const MAT_READY   = new THREE.MeshStandardMaterial({ color: 0x3be884, emissive: 0x22b862, emissiveIntensity: 0.70, roughness: 0.24 });
const MAT_CAP_WHT = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.42 });

// 6 种经典校园饮品颜色材质（共享池）
const DRINK_MATS = [
  new THREE.MeshStandardMaterial({ color: 0x3ac46e, emissive: 0x0e381e, emissiveIntensity: 0.14, roughness: 0.38 }), // 元气绿汽水
  new THREE.MeshStandardMaterial({ color: 0xd83c34, emissive: 0x3e100d, emissiveIntensity: 0.14, roughness: 0.38 }), // 冰镇红可乐
  new THREE.MeshStandardMaterial({ color: 0xf0962c, emissive: 0x422608, emissiveIntensity: 0.14, roughness: 0.38 }), // 鲜橙维C果汁
  new THREE.MeshStandardMaterial({ color: 0x3696e4, emissive: 0x0c2842, emissiveIntensity: 0.14, roughness: 0.38 }), // 冰蓝运动水
  new THREE.MeshStandardMaterial({ color: 0xe6d2ad, emissive: 0x362d1e, emissiveIntensity: 0.12, roughness: 0.44 }), // 浓郁奶茶罐
  new THREE.MeshStandardMaterial({ color: 0xf2cf46, emissive: 0x3e320b, emissiveIntensity: 0.14, roughness: 0.38 }), // 柠檬气泡水
];

let _geos = null;
function getVendingGeos() {
  if (_geos) return _geos;
  _geos = {
    plinth:     new THREE.BoxGeometry(BASE_W - 0.06, 0.11, BASE_D - 0.06),
    ventSlat:   new THREE.BoxGeometry(BASE_W - 0.16, 0.018, 0.025),
    rearCore:   new THREE.BoxGeometry(BASE_W, 1.58, BASE_D - 0.22),
    sideWall:   new THREE.BoxGeometry(0.065, 1.58, 0.22),
    lowerApron: new THREE.BoxGeometry(BASE_W, 0.45, 0.22),
    rightCol:   new THREE.BoxGeometry(0.35, 1.13, 0.22),
    crown:      new THREE.BoxGeometry(BASE_W + 0.02, 0.23, BASE_D + 0.03),
    roofCap:    new THREE.BoxGeometry(BASE_W + 0.05, 0.055, BASE_D + 0.06),
    crownBar:   new THREE.BoxGeometry(0.68, 0.065, 0.024),
    crownBadge: new THREE.BoxGeometry(0.22, 0.11, 0.026),
    ledStrip:   new THREE.BoxGeometry(0.68, 0.026, 0.045),
    backlit:    new THREE.BoxGeometry(0.68, 1.04, 0.025),
    shelf:      new THREE.BoxGeometry(0.67, 0.022, 0.18),
    priceRail:  new THREE.BoxGeometry(0.67, 0.024, 0.018),
    winBarH:    new THREE.BoxGeometry(0.74, 0.042, 0.042),
    winBarV:    new THREE.BoxGeometry(0.042, 1.12, 0.042),
    bottle:     new THREE.BoxGeometry(0.072, 0.145, 0.072),
    bottleCap:  new THREE.BoxGeometry(0.040, 0.028, 0.040),
    can:        new THREE.BoxGeometry(0.070, 0.112, 0.070),
    canTop:     new THREE.BoxGeometry(0.064, 0.014, 0.064),
    ctrlBack:   new THREE.BoxGeometry(0.27, 1.04, 0.024),
    screen:     new THREE.BoxGeometry(0.21, 0.28, 0.028),
    qrBox:      new THREE.BoxGeometry(0.11, 0.11, 0.032),
    qrDot:      new THREE.BoxGeometry(0.05, 0.05, 0.036),
    nfcPad:     new THREE.BoxGeometry(0.16, 0.10, 0.028),
    readyLed:   new THREE.BoxGeometry(0.028, 0.028, 0.032),
    keyBtn:     new THREE.BoxGeometry(0.042, 0.034, 0.028),
    coinSlot:   new THREE.BoxGeometry(0.14, 0.046, 0.028),
    chuteBox:   new THREE.BoxGeometry(0.68, 0.26, 0.06),
    chuteFrame: new THREE.BoxGeometry(0.74, 0.31, 0.036),
    chuteFlap:  new THREE.BoxGeometry(0.64, 0.20, 0.024),
    chuteLip:   new THREE.BoxGeometry(0.68, 0.032, 0.055),
    sideVent:   new THREE.BoxGeometry(0.024, 0.032, 0.34),
  };
  return _geos;
}

/**
 * 构建全校统一精致低模自动饮料贩卖机
 * @param {object} [opts]
 * @param {number} [opts.width=1.16]  总宽（米）
 * @param {number} [opts.height=1.96] 总高（米）
 * @param {number} [opts.depth=0.78]  总深（米）
 * @param {number} [opts.yaw=0]       朝向（0=+Z 朝南, Math.PI=-Z 朝北, +Math.PI/2=+X 朝东, -Math.PI/2=-X 朝西）
 * @param {string} [opts.name='Campus_VendingMachine'] 节点名
 */
export function createCampusVendingMachine(opts = {}) {
  const G = getVendingGeos();
  const root = new THREE.Group();
  root.name = opts.name || 'Campus_VendingMachine';
  root.userData.isCampusVending = true;

  const model = new THREE.Group();
  const frontZ = BASE_D * 0.5; // +0.39

  // 1. 底部黑色压缩机底座 + 3 道散热百叶条（底面严落 y = 0.000）
  const plinth = new THREE.Mesh(G.plinth, MAT_DARK);
  plinth.position.set(0, 0.055, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  model.add(plinth);
  for (const vy of [0.030, 0.058, 0.086]) {
    const slat = new THREE.Mesh(G.ventSlat, MAT_FRAME);
    slat.position.set(0, vy, frontZ - 0.025);
    model.add(slat);
  }

  // 2. 主体洁白冷柜外壳（后箱体 + 左右前翼 + 底部围板 + 右侧操控列，自然形成真实 0.22m 内凹 3D 陈列橱窗）
  const rearCore = new THREE.Mesh(G.rearCore, MAT_SHELL);
  rearCore.position.set(0, 0.11 + 0.79, -0.11);
  rearCore.castShadow = true;
  rearCore.receiveShadow = true;

  const sideL = new THREE.Mesh(G.sideWall, MAT_SHELL);
  sideL.position.set(-BASE_W * 0.5 + 0.0325, 0.11 + 0.79, frontZ - 0.11);
  sideL.castShadow = true;

  const sideR = new THREE.Mesh(G.sideWall, MAT_SHELL);
  sideR.position.set(BASE_W * 0.5 - 0.0325, 0.11 + 0.79, frontZ - 0.11);
  sideR.castShadow = true;

  const lowerApron = new THREE.Mesh(G.lowerApron, MAT_SHELL);
  lowerApron.position.set(0, 0.11 + 0.225, frontZ - 0.11);
  lowerApron.castShadow = true;
  lowerApron.receiveShadow = true;

  const rightCol = new THREE.Mesh(G.rightCol, MAT_SHELL);
  rightCol.position.set(BASE_W * 0.5 - 0.175, 0.56 + 0.565, frontZ - 0.11);
  rightCol.castShadow = true;

  model.add(rearCore, sideL, sideR, lowerApron, rightCol);

  // 两侧下端散热格栅（360° 视角细节完整）
  for (const sx of [-1, 1]) {
    for (const sy of [0.26, 0.34, 0.42]) {
      const sv = new THREE.Mesh(G.sideVent, MAT_FRAME);
      sv.position.set(sx * (BASE_W * 0.5 + 0.004), sy, -0.06);
      model.add(sv);
    }
  }

  // 3. 顶部北航蓝灯箱门头 + 深炭防雨顶盖檐 + 橱窗内柔白照明灯带
  const crown = new THREE.Mesh(G.crown, MAT_BLUE);
  crown.position.set(0, 1.69 + 0.115, 0.008);
  crown.castShadow = true;
  crown.receiveShadow = true;

  const roofCap = new THREE.Mesh(G.roofCap, MAT_FRAME);
  roofCap.position.set(0, BASE_H - 0.0275, 0.010);
  roofCap.castShadow = true;

  const crownBar = new THREE.Mesh(G.crownBar, MAT_QR_WHT);
  crownBar.position.set(-0.15, 1.805, frontZ + 0.020);
  const crownBadge = new THREE.Mesh(G.crownBadge, MAT_GOLD);
  crownBadge.position.set(0.36, 1.805, frontZ + 0.022);
  const ledStrip = new THREE.Mesh(G.ledStrip, MAT_LED);
  ledStrip.position.set(-0.16, 1.655, frontZ - 0.08);

  model.add(crown, roofCap, crownBar, crownBadge, ledStrip);

  // 4. 真实内凹 3D 饮料陈列橱窗（柔光冷白背板 + 4 层银铝货架 + 20 瓶/罐像素多彩冷饮）
  const winX = -0.16;
  const backlit = new THREE.Mesh(G.backlit, MAT_BACKLIT);
  backlit.position.set(winX, 1.11, frontZ - 0.21);
  model.add(backlit);

  // 橱窗四周深炭铝框
  const wbTop = new THREE.Mesh(G.winBarH, MAT_FRAME); wbTop.position.set(winX, 1.66, frontZ - 0.01);
  const wbBot = new THREE.Mesh(G.winBarH, MAT_FRAME); wbBot.position.set(winX, 0.56, frontZ - 0.01);
  const wbL   = new THREE.Mesh(G.winBarV, MAT_FRAME); wbL.position.set(winX - 0.355, 1.11, frontZ - 0.01);
  const wbR   = new THREE.Mesh(G.winBarV, MAT_FRAME); wbR.position.set(winX + 0.355, 1.11, frontZ - 0.01);
  model.add(wbTop, wbBot, wbL, wbR);

  const shelfYs = [0.62, 0.87, 1.12, 1.37];
  const colorRows = [
    [0, 0, 3, 3, 5], // 底层：元气绿 / 冰蓝运动水 / 柠檬黄
    [1, 1, 2, 2, 0], // 二层：红可乐 / 鲜橙汁 / 绿汽水
    [4, 4, 3, 5, 1], // 三层：奶茶罐 / 冰蓝 / 柠檬 / 红罐
    [2, 0, 1, 3, 4], // 顶层：多彩冰饮混排
  ];
  for (let r = 0; r < shelfYs.length; r++) {
    const sy = shelfYs[r];
    const sh = new THREE.Mesh(G.shelf, MAT_ALUM);
    sh.position.set(winX, sy, frontZ - 0.115);
    const pr = new THREE.Mesh(G.priceRail, MAT_FRAME);
    pr.position.set(winX, sy - 0.008, frontZ - 0.025);
    model.add(sh, pr);

    const isCanRow = r >= 2;
    const rowCols = colorRows[r];
    for (let c = 0; c < 5; c++) {
      const bx = winX - 0.24 + c * 0.12;
      const dMat = DRINK_MATS[rowCols[c] % DRINK_MATS.length];
      if (isCanRow) {
        const can = new THREE.Mesh(G.can, dMat);
        can.position.set(bx, sy + 0.011 + 0.056, frontZ - 0.11);
        const top = new THREE.Mesh(G.canTop, MAT_ALUM);
        top.position.set(bx, sy + 0.011 + 0.118, frontZ - 0.11);
        model.add(can, top);
      } else {
        const btl = new THREE.Mesh(G.bottle, dMat);
        btl.position.set(bx, sy + 0.011 + 0.0725, frontZ - 0.11);
        const cap = new THREE.Mesh(G.bottleCap, MAT_CAP_WHT);
        cap.position.set(bx, sy + 0.011 + 0.158, frontZ - 0.11);
        model.add(btl, cap);
      }
    }
  }

  // 5. 右侧深炭智能操控面板（发光青蓝触控扫码屏 + 校园卡感应区 + 绿运行灯 + 3×3 按键 + 投币口）
  const ctrlX = 0.375;
  const ctrlBack = new THREE.Mesh(G.ctrlBack, MAT_FRAME);
  ctrlBack.position.set(ctrlX, 1.11, frontZ + 0.004);
  const screen = new THREE.Mesh(G.screen, MAT_SCREEN);
  screen.position.set(ctrlX, 1.40, frontZ + 0.010);
  const qrBox = new THREE.Mesh(G.qrBox, MAT_QR_WHT);
  qrBox.position.set(ctrlX, 1.38, frontZ + 0.014);
  const qrDot = new THREE.Mesh(G.qrDot, MAT_DARK);
  qrDot.position.set(ctrlX, 1.38, frontZ + 0.016);

  const nfcPad = new THREE.Mesh(G.nfcPad, MAT_ALUM);
  nfcPad.position.set(ctrlX - 0.02, 1.12, frontZ + 0.010);
  const readyLed = new THREE.Mesh(G.readyLed, MAT_READY);
  readyLed.position.set(ctrlX + 0.095, 1.14, frontZ + 0.012);
  const coinSlot = new THREE.Mesh(G.coinSlot, MAT_DARK);
  coinSlot.position.set(ctrlX, 0.68, frontZ + 0.010);
  model.add(ctrlBack, screen, qrBox, qrDot, nfcPad, readyLed, coinSlot);

  for (let kr = 0; kr < 3; kr++) {
    for (let kc = 0; kc < 3; kc++) {
      const btn = new THREE.Mesh(G.keyBtn, (kr === 2 && kc === 2) ? MAT_GOLD : MAT_ALUM);
      btn.position.set(ctrlX - 0.062 + kc * 0.062, 0.96 - kr * 0.062, frontZ + 0.010);
      model.add(btn);
    }
  }

  // 6. 底部内凹取货口（深色口框 + 倾斜银灰推板 + 铝制接物唇）
  const chuteFrame = new THREE.Mesh(G.chuteFrame, MAT_FRAME);
  chuteFrame.position.set(winX, 0.32, frontZ + 0.002);
  const chuteBox = new THREE.Mesh(G.chuteBox, MAT_DARK);
  chuteBox.position.set(winX, 0.32, frontZ - 0.004);
  const chuteFlap = new THREE.Mesh(G.chuteFlap, MAT_ALUM);
  chuteFlap.position.set(winX, 0.33, frontZ + 0.010);
  chuteFlap.rotation.x = 0.14;
  const chuteLip = new THREE.Mesh(G.chuteLip, MAT_ALUM);
  chuteLip.position.set(winX, 0.185, frontZ + 0.018);
  model.add(chuteFrame, chuteBox, chuteFlap, chuteLip);

  // 按目标尺寸等比适配（保持全部组件比例协调且零重叠）
  const targetW = opts.width || BASE_W;
  const targetH = opts.height || BASE_H;
  const targetD = opts.depth || BASE_D;
  model.scale.set(targetW / BASE_W, targetH / BASE_H, targetD / BASE_D);
  root.add(model);

  if (opts.yaw) root.rotation.y = opts.yaw;
  return root;
}
