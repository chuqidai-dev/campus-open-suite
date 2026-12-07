import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航校园可复用活动模组 · 蓝色四脚折叠帐篷 & 摆摊道具库
 *
 * 严格参照北航校园社团/志愿协会实拍蓝色四脚折叠棚（3m × 3m 宝蓝金字塔棚顶 + 黑色方管折叠架 +
 * 顶部交叉剪刀桁架 + 四周深蓝垂帘横幅 + 折叠长桌 + 心愿箱 + 易拉宝 + 主题背景板）。
 * 可在全校任意广场/中庭按需实例化，适合各类临时活动、招新百团大战、公益摊位复用。
*/

function createTentValanceTexture(title = '北京航空航天大学蓝天志愿者协会', subtitle = "BLUESKY VOLUNTEERS' ASSOCIATION OF BUAA", bgHex = '#23468a') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 176;
  const ctx = cv.getContext('2d');

  // 宝蓝防水牛津布底色 + 微渐变折光
  const g = ctx.createLinearGradient(0, 0, 0, cv.height);
  g.addColorStop(0.0, '#1c3a74');
  g.addColorStop(0.14, bgHex);
  g.addColorStop(0.84, '#274f9a');
  g.addColorStop(1.0, '#1a366c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cv.width, cv.height);

  // 上下压边车缝线
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 8, cv.width, 3);
  ctx.fillRect(0, cv.height - 11, cv.width, 3);

  if (title) {
    // 左侧手绘风白色「爱心 + 蓝天飞翼」协会徽标
    ctx.save();
    ctx.translate(106, 86);
    ctx.strokeStyle = '#eef5ff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.bezierCurveTo(-30, 8, -36, -22, -16, -28);
    ctx.bezierCurveTo(-3, -32, 0, -14, 0, -10);
    ctx.bezierCurveTo(0, -14, 4, -32, 18, -28);
    ctx.bezierCurveTo(36, -22, 30, 8, 0, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-26, 20);
    ctx.quadraticCurveTo(2, 34, 34, 14);
    ctx.stroke();
    ctx.restore();

    // 中文主标
    ctx.fillStyle = '#f5f9ff';
    ctx.font = 'bold 52px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 158, subtitle ? 68 : 90, 830);

    // 英文副标
    if (subtitle) {
      ctx.fillStyle = 'rgba(226, 238, 255, 0.90)';
      ctx.font = '600 22px Arial, "Helvetica Neue", sans-serif';
      ctx.fillText(subtitle, 160, 124, 824);
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * 构建一顶可复用 3D 校园蓝色折叠活动帐篷
 * @param {object} [opts]
 * @param {number} [opts.width=3.0] 帐篷面宽（沿局部 X）
 * @param {number} [opts.depth=3.0] 帐篷进深（沿局部 Z）
 * @param {number} [opts.eaveH=2.18] 檐口高度
 * @param {number} [opts.peakH=3.14] 帐篷尖顶总高
 * @param {number} [opts.valanceH=0.34] 四周垂帘高度
 * @param {number} [opts.roofColor=0x264b91] 篷布主色调
 * @param {string} [opts.title] 垂帘主标文字
 * @param {string} [opts.subtitle] 垂帘英文/副标文字
 * @param {boolean} [opts.showSideText=true] 左右两侧垂帘是否同样印字
*/
export function createBlueEventTent(opts = {}) {
  const {
    width = 3.0,
    depth = 3.0,
    eaveH = 2.18,
    peakH = 3.14,
    valanceH = 0.34,
    roofColor = 0x264b91,
    title = '北京航空航天大学蓝天志愿者协会',
    subtitle = "BLUESKY VOLUNTEERS' ASSOCIATION OF BUAA",
    showSideText = true,
  } = opts;

  const grp = new THREE.Group();
  grp.name = opts.name || 'Campus_Blue_Event_Tent';

  const hw = width * 0.5;
  const hd = depth * 0.5;
  const roofH = Math.max(0.45, peakH - eaveH);

  const matFrame = new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.56, metalness: 0.42 });
  const matRoof = new THREE.MeshStandardMaterial({
    color: roofColor,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const matRoofRidge = new THREE.MeshStandardMaterial({ color: 0x3b65b4, roughness: 0.65 });
  const matPlainValance = new THREE.MeshStandardMaterial({
    color: 0x204282,
    roughness: 0.74,
    side: THREE.DoubleSide,
  });

  const frontTex = createTentValanceTexture(title, subtitle);
  const matBanner = frontTex
    ? new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.72, side: THREE.DoubleSide })
    : matPlainValance;

  // 1. 四根黑色方管伸缩立柱 + 方形落地脚垫
  const legGeo = new THREE.BoxGeometry(0.055, eaveH, 0.055);
  const footGeo = new THREE.BoxGeometry(0.11, 0.022, 0.11);
  const legInset = 0.04;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * (hw - legInset);
      const lz = sz * (hd - legInset);
      const leg = new THREE.Mesh(legGeo, matFrame);
      leg.position.set(lx, eaveH * 0.5, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      const foot = new THREE.Mesh(footGeo, matFrame);
      foot.position.set(lx, 0.011, lz);
      grp.add(leg, foot);
    }
  }

  // 2. 檐口四圈黑色折架横杆 + 经典 X 形剪刀斜撑
  const beamBarT = 0.026;
  const trussY = eaveH - valanceH + 0.06;
  const addTrussSpan = (x0, z0, x1, z1) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const spanGrp = new THREE.Group();
    spanGrp.position.set((x0 + x1) * 0.5, trussY, (z0 + z1) * 0.5);
    spanGrp.rotation.y = yaw;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(beamBarT, beamBarT, len), matFrame);
    topRail.position.y = 0.18;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(beamBarT, beamBarT, len), matFrame);
    botRail.position.y = -0.06;
    spanGrp.add(topRail, botRail);

    // 每跨 3 组 X 形剪刀桁架
    const bays = 3;
    const bayLen = len / bays;
    const diagLen = Math.hypot(bayLen * 0.92, 0.24);
    const diagAng = Math.atan2(0.24, bayLen * 0.92);
    for (let i = 0; i < bays; i++) {
      const bz = -len * 0.5 + (i + 0.5) * bayLen;
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, diagLen), matFrame);
      d1.position.set(0, 0.06, bz);
      d1.rotation.x = diagAng;
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, diagLen), matFrame);
      d2.position.set(0, 0.06, bz);
      d2.rotation.x = -diagAng;
      spanGrp.add(d1, d2);
    }
    grp.add(spanGrp);
  };
  const px = hw - legInset;
  const pz = hd - legInset;
  addTrussSpan(-px, pz, px, pz);
  addTrussSpan(-px, -pz, px, -pz);
  addTrussSpan(-px, -pz, -px, pz);
  addTrussSpan(px, -pz, px, pz);

  // 内部中顶支撑立杆（仅顶锥段，不落地面）
  const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, roofH * 0.92, 6), matFrame);
  centerPole.position.set(0, eaveH + roofH * 0.44, 0);
  grp.add(centerPole);

  // 3. 四坡金字塔型宝蓝蓬顶（微张力弧度，四角精准对齐立柱外沿）
  const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, roofH, 4, 1, true);
  roofGeo.rotateY(Math.PI * 0.25);
  roofGeo.scale(width + 0.04, 1, depth + 0.04);
  const roofMesh = new THREE.Mesh(roofGeo, matRoof);
  roofMesh.position.set(0, eaveH + roofH * 0.5, 0);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  grp.add(roofMesh);

  // 4 条屋脊包边压条 + 尖顶黑色圆帽
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p0 = new THREE.Vector3(0, peakH, 0);
      const p1 = new THREE.Vector3(sx * (hw + 0.02), eaveH, sz * (hd + 0.02));
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const dir = p1.clone().sub(p0);
      const rLen = dir.length();
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, rLen, 0.032), matRoofRidge);
      ridge.position.copy(mid);
      ridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      grp.add(ridge);
    }
  }
  const peakCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.08, 8), matFrame);
  peakCap.position.set(0, peakH + 0.02, 0);
  grp.add(peakCap);

  // 4. 四面垂帘围裙（正面 + 左右侧面印协会名称，背面纯深蓝布）
  const valY = eaveH - valanceH * 0.5 + 0.01;
  const frontVal = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.04, valanceH), matBanner);
  frontVal.position.set(0, valY, hd + 0.022);
  frontVal.castShadow = true;

  const backVal = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.04, valanceH), matPlainValance);
  backVal.position.set(0, valY, -(hd + 0.022));
  backVal.rotation.y = Math.PI;

  const sideMat = showSideText ? matBanner : matPlainValance;
  const rightVal = new THREE.Mesh(new THREE.PlaneGeometry(depth + 0.04, valanceH), sideMat);
  rightVal.position.set(hw + 0.022, valY, 0);
  rightVal.rotation.y = Math.PI * 0.5;

  const leftVal = new THREE.Mesh(new THREE.PlaneGeometry(depth + 0.04, valanceH), sideMat);
  leftVal.position.set(-(hw + 0.022), valY, 0);
  leftVal.rotation.y = -Math.PI * 0.5;

  grp.add(frontVal, backVal, rightVal, leftVal);

  return grp;
}

/**
 * 构建校园摆摊便携折叠长桌（带桌下纸箱、桌面心愿箱与折叠小凳）
*/
export function createEventFoldingTable(opts = {}) {
  const {
    length = 1.85,
    width = 0.72,
    height = 0.74,
    topColor = 0xe1e9e0,
    withWishBoxes = false,
    withCartons = false,
    withStools = 0,
  } = opts;

  const grp = new THREE.Group();
  const matTop = new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.72 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.55, metalness: 0.35 });

  // 桌面
  const top = new THREE.Mesh(new THREE.BoxGeometry(length, 0.042, width), matTop);
  top.position.set(0, height - 0.021, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  grp.add(top);

  // 四条细桌腿 + 侧边横撑
  const legGeo = new THREE.BoxGeometry(0.032, height - 0.04, 0.032);
  for (const sx of [-1, 1]) {
    const lx = sx * (length * 0.5 - 0.09);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, matFrame);
      leg.position.set(lx, (height - 0.04) * 0.5, sz * (width * 0.5 - 0.08));
      leg.castShadow = true;
      grp.add(leg);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, width - 0.16), matFrame);
    bar.position.set(lx, 0.18, 0);
    grp.add(bar);
  }

  // 桌面登记本、心愿卡片与笔筒
  const matPaper = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.85 });
  const matCardPink = new THREE.MeshStandardMaterial({ color: 0xf3a6b8, roughness: 0.76 });
  const matCardBlue = new THREE.MeshStandardMaterial({ color: 0x8bc2ea, roughness: 0.76 });
  for (const [px, pz, rot, mat] of [
    [-0.56, 0.05, 0.08, matPaper],
    [-0.22, -0.04, -0.12, matCardPink],
    [0.05, 0.08, 0.14, matCardBlue],
  ]) {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.18), mat);
    sheet.position.set(px, height + 0.008, pz);
    sheet.rotation.y = rot;
    grp.add(sheet);
  }

  // 实拍图 2 桌面标志性「红色投票/心愿盒 + 浅蓝手绘心愿箱」
  if (withWishBoxes) {
    const matRedBox = new THREE.MeshStandardMaterial({ color: 0xc92c34, roughness: 0.58 });
    const redBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.26), matRedBox);
    redBox.position.set(-0.34, height + 0.14, 0.02);
    redBox.castShadow = true;
    const redLabel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.012), matPaper);
    redLabel.position.set(-0.34, height + 0.15, 0.156);
    grp.add(redBox, redLabel);

    const matBlueBox = new THREE.MeshStandardMaterial({ color: 0x8cc3ea, roughness: 0.62 });
    const blueBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.30, 0.28), matBlueBox);
    blueBox.position.set(0.24, height + 0.15, 0.02);
    blueBox.castShadow = true;
    const blueRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.012), matCardPink);
    blueRibbon.position.set(0.24, height + 0.15, 0.166);
    const blueSlot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.025), matFrame);
    blueSlot.position.set(0.24, height + 0.304, 0.02);
    grp.add(blueBox, blueRibbon, blueSlot);
  }

  // 桌下牛皮纸物料箱
  if (withCartons) {
    const matCarton = new THREE.MeshStandardMaterial({ color: 0xb78b5e, roughness: 0.88 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.36), matCarton);
    c1.position.set(-0.56, 0.16, 0.12);
    c1.rotation.y = 0.06;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.34), matCarton);
    c2.position.set(-0.10, 0.14, 0.08);
    c2.rotation.y = -0.10;
    c2.castShadow = true;
    grp.add(c1, c2);
  }

  // 摊位折叠塑料凳/折叠椅
  if (withStools > 0) {
    const matStool = new THREE.MeshStandardMaterial({ color: 0x2c68b8, roughness: 0.62 });
    for (let i = 0; i < withStools; i++) {
      const sx = withStools === 1 ? 0 : -0.45 + (i / (withStools - 1)) * 0.90;
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 10), matStool);
      seat.position.set(sx, 0.44, -0.58);
      seat.castShadow = true;
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.14, 0.43, 6), matFrame);
      sLeg.position.set(sx, 0.215, -0.58);
      grp.add(seat, sLeg);
    }
  }

  return grp;
}

/**
 * 构建实拍图 3「你的心愿 我来圆」易拉宝立牌
*/
export function createWishStandee(opts = {}) {
  const { width = 0.84, height = 1.94 } = opts;
  const grp = new THREE.Group();
  grp.name = 'Event_Wish_Rollup_Standee';

  const matAlu = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.34, metalness: 0.58 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.075, 0.13), matAlu);
  base.position.set(0, 0.038, 0);
  base.castShadow = true;
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.34), matAlu);
  footL.position.set(-width * 0.34, 0.013, 0.04);
  const footR = footL.clone();
  footR.position.x = width * 0.34;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.032, 0.032), matAlu);
  topBar.position.set(0, height + 0.055, 0);
  const backPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, height, 6), matAlu);
  backPole.position.set(0, height * 0.5 + 0.05, -0.055);
  grp.add(base, footL, footR, topBar, backPole);

  let posterTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 1080;
    const ctx = cv.getContext('2d');

    // 淡粉蓝柔光纸底
    const bg = ctx.createLinearGradient(0, 0, 0, cv.height);
    bg.addColorStop(0.0, '#f4f7fc');
    bg.addColorStop(0.55, '#f6f2f9');
    bg.addColorStop(1.0, '#eef4fb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cv.width, cv.height);

    // 顶部大粉红爱心云团主标题区
    ctx.save();
    ctx.fillStyle = '#f3a4b6';
    ctx.beginPath();
    ctx.arc(178, 152, 108, 0, Math.PI * 2);
    ctx.arc(320, 146, 104, 0, Math.PI * 2);
    ctx.arc(256, 214, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();

    // 漂浮丝带笔触
    ctx.strokeStyle = '#6da6d8';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(46, 86); ctx.quadraticCurveTo(96, 48, 150, 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(446, 178); ctx.quadraticCurveTo(462, 238, 434, 286); ctx.stroke();
    ctx.strokeStyle = '#e58894';
    ctx.beginPath(); ctx.moveTo(396, 56); ctx.quadraticCurveTo(446, 92, 464, 142); ctx.stroke();

    // 标题「你的心愿 我来圆」
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 74px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#7e2234';
    ctx.strokeText('你的心愿', 238, 148);
    ctx.fillText('你的心愿', 238, 148);
    ctx.strokeText('我来圆', 286, 232);
    ctx.fillText('我来圆', 286, 232);
    ctx.restore();

    // 右侧装饰二维码小卡片
    ctx.fillStyle = '#e6f0fb';
    ctx.fillRect(356, 376, 118, 134);
    ctx.fillStyle = '#24344c';
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if ((r * 5 + c * 3 + r * c) % 2 === 0 || (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2)) {
          ctx.fillRect(370 + c * 13, 398 + r * 13, 9, 9);
        }
      }
    }

    // 暖心文案排布（红粉高亮金句 + 深褐正文）
    const lines = [
      ['你是否也怀揣着一个心愿，', false],
      ['或在远方，或是静待实现？', false],
      ['来自宁夏泾源县中心小学的孩子们，', false],
      ['也怀揣着简单而纯真的心愿，', false],
      ['小小的心愿，闪烁着微光。', false],
      ['此刻，“你的心愿我来圆”正等待着你', true],
      ['让我们一起照亮这些纯真的梦想，', true],
      ['点亮冬日的星光！', true],
      ['成长带给我们的力量，不止丰富自己，', false],
      ['更在于把温柔传给远方小小的心灵。', false],
      ['这个冬天，我们与你同行！', true],
      ['一份心愿，一份信念，', true],
      ['一场温暖的奔赴就此启程……', true],
    ];
    ctx.textAlign = 'left';
    let ty = 378;
    for (const [text, hi] of lines) {
      ctx.font = hi ? 'bold 21px "Microsoft YaHei", sans-serif' : '500 18.5px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = hi ? '#b83c56' : '#352e3a';
      ctx.fillText(text, 44, ty, hi ? 426 : 302);
      ty += hi ? 36 : 31;
    }

    // 底部 3 张小活动实拍照片卡拼贴
    const photoCards = [
      [88, 888, 128, 86, -0.06, '#395a84'],
      [256, 868, 138, 92, 0.04, '#8d5370'],
      [196, 956, 134, 82, -0.03, '#4c7288'],
      [338, 944, 122, 82, 0.07, '#a8697a'],
    ];
    for (const [x, y, pw, ph, rot, col] of photoCards) {
      ctx.save();
      ctx.translate(x + pw * 0.5, y + ph * 0.5);
      ctx.rotate(rot);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-pw * 0.5 - 5, -ph * 0.5 - 5, pw + 10, ph + 10);
      ctx.fillStyle = col;
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.fillStyle = 'rgba(255,235,205,0.45)';
      ctx.fillRect(-pw * 0.38, -ph * 0.30, pw * 0.76, ph * 0.36);
      ctx.restore();
    }

    posterTex = new THREE.CanvasTexture(cv);
    posterTex.colorSpace = THREE.SRGBColorSpace;
    posterTex.anisotropy = 8;
  }

  const matPoster = posterTex
    ? new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.64, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0xf4f0f6, roughness: 0.7, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width, height), matPoster);
  sheet.position.set(0, height * 0.5 + 0.06, 0.008);
  sheet.castShadow = true;
  grp.add(sheet);

  return grp;
}

/**
 * 构建实拍图 2 帐篷后方「星光相携 心愿同明」星空渐变背景展板
*/
export function createStarlightBackdropBoard(opts = {}) {
  const { width = 1.80, height = 2.04 } = opts;
  const grp = new THREE.Group();
  grp.name = 'Event_Starlight_Backdrop_Board';

  let tex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 580;
    const ctx = cv.getContext('2d');

    // 梦幻星空霞光渐变
    const g = ctx.createLinearGradient(0, 0, cv.width, cv.height);
    g.addColorStop(0.0, '#2a6bb8');
    g.addColorStop(0.32, '#5c72c8');
    g.addColorStop(0.58, '#c67ca6');
    g.addColorStop(0.82, '#e8a27c');
    g.addColorStop(1.0, '#62a4d8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cv.width, cv.height);

    // 璀璨星光斜向流星轨
    ctx.strokeStyle = 'rgba(255, 240, 188, 0.62)';
    ctx.lineWidth = 4;
    for (const [x1, y1, x2, y2] of [
      [40, 220, 460, 42],
      [90, 290, 490, 118],
      [20, 150, 320, 24],
      [150, 340, 500, 196],
    ]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.fillStyle = '#fff5cc';
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 97 + 31) % 480) + 16;
      const sy = ((i * 71 + 19) % 520) + 20;
      const sr = (i % 4 === 0) ? 4.2 : 2.2;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }

    // 居中书法风大标题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(255, 246, 232, 0.85)';
    ctx.fillStyle = '#1d3260';
    ctx.strokeText('星光相携', 256, 215);
    ctx.fillText('星光相携', 256, 215);
    ctx.strokeText('心愿同明', 256, 300);
    ctx.fillText('心愿同明', 256, 300);

    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#1b315d';
    ctx.fillText('北航蓝天志愿者协会', 256, 384);
    ctx.font = '500 21px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#29406e';
    ctx.fillText('「你的心愿 我来圆」公益认领', 256, 424);

    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  }

  const matBoard = tex
    ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 })
    : new THREE.MeshStandardMaterial({ color: 0x5c7ec8, roughness: 0.7 });
  const matBack = new THREE.MeshStandardMaterial({ color: 0x384152, roughness: 0.82 });
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.05),
    [matBack, matBack, matBack, matBack, matBoard, matBack]
  );
  panel.position.set(0, height * 0.5 + 0.04, 0);
  panel.castShadow = true;
  panel.receiveShadow = true;
  grp.add(panel);

  return grp;
}
