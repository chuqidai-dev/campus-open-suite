import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航「北京一号」游戏大厅专用高精度收藏级 3D 展示模型
 * ------------------------------------------------------------
 * 与飞行玩法中的轻量化模型（beijing1-flight-game.js -> createPlayableBeijing1）完全解耦：
 * - 游戏内继续使用轻量化模型确保 60fps 流畅飞行；
 * - 游戏大厅展台使用本高精度模型，对照实机照片与 1:48 收藏航模精雕：
 * 1. 56×64 参数化多截面放样铝合金机身（一体化阶梯驾驶舱过渡、零拼接方块感）+ 2048×1024 拉丝铝蒙皮/铆钉/缝线/法线粗糙度贴图
 * 2. 严格还原实机涂装：机头双红线 + 飞翼五角星「1 北京-1」标志 + 经典闪电折线红腰带 + 4 扇圆角客舱弦窗 + 银色金属窗框
 * 3. 6 块斜面玻璃多格驾驶舱风挡 + 金属立柱 + 雨刮器 + 可透视深色驾驶舱内饰（仪表台与双座椅）+ 背部后掠 VHF 通信天线 + 机腹天线罩 + 空速管
 * 4. NACA 2415→2412 真实曲面翼型放样主翼 + 翼根圆滑整流包皮 + 翼尖红绿航行灯 + 前缘玻璃罩着陆灯 + 真实 NACA 垂尾（含背鳍与五星红旗）与平尾
 * 5. 48 段光滑流线红色 NACA 星形发动机整流罩 + 双银色饰环 + 散热百叶鳃 + 顶部化油器进气口 + 罩内真实 9 缸星形活塞气缸组 + 真实扭转翼型双叶黑黄尖螺旋桨
 * 6. 精细前三点起落架：曲面圆胎面橡胶轮胎、多螺栓铝合金轮毂、镀铬液压减震杆、3D 剪刀防扭臂、机腹弧形舱门与斜撑杆（三轮底严格齐平 local y = -1.42）
*/

function createStudioEnvMap(renderer) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d');

  // 真实户外晴空上亮下暗环境反射：上半球通透亮银蓝晴空（机身顶脊与机翼闪耀航空银光），下半球冷灰花岗岩停机坪（机腹自然收暗呈立体金属圆弧）
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.00, '#c8dff5');
  g.addColorStop(0.26, '#e6f1fc');
  g.addColorStop(0.45, '#ffffff');
  g.addColorStop(0.50, '#d8e0e8');
  g.addColorStop(0.55, '#86909c');
  g.addColorStop(0.76, '#5c6570');
  g.addColorStop(1.00, '#3a424c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // 晴空暖阳软箱高光带（在机身肩脊与红色整流罩上缘拉出丝滑高光）
  const sunGlow = ctx.createRadialGradient(340, 68, 6, 340, 68, 92);
  sunGlow.addColorStop(0.0, 'rgba(255, 253, 244, 1.0)');
  sunGlow.addColorStop(0.40, 'rgba(255, 248, 232, 0.72)');
  sunGlow.addColorStop(1.0, 'rgba(255, 248, 232, 0.0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(235, 0, 210, 170);

  const rimGlow = ctx.createRadialGradient(118, 86, 4, 118, 86, 72);
  rimGlow.addColorStop(0.0, 'rgba(225, 244, 255, 0.85)');
  rimGlow.addColorStop(1.0, 'rgba(225, 244, 255, 0.0)');
  ctx.fillStyle = rimGlow;
  ctx.fillRect(36, 6, 168, 168);

  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

// 机身共享解析截面参数（同时供 3D 放样网格与 2048×1024 涂装贴图使用，确保任意世界高度 Y 处的红线/徽标/弦窗严格平直零扭曲）
const FUSE_Z_TAIL = -3.12;
const FUSE_Z_AFT  = -0.45; // 客舱等截面后端
const FUSE_Z_BROW =  1.30; // 驾驶舱前额顶部转折点
const FUSE_Z_DASH =  1.72; // 风挡底沿落入平滑机头起点
const FUSE_Z_NOSE =  3.12; // 圆润卵形机头最前端

function sampleFuselageSection(z) {
  const cabW = 0.476;
  const cabTop = 0.648;
  const cabBot = -0.506;

  // 1) 后机身光滑收锥段 z ∈ [-3.12, -0.45]
  if (z < FUSE_Z_AFT) {
    const u = THREE.MathUtils.clamp((z - FUSE_Z_TAIL) / (FUSE_Z_AFT - FUSE_Z_TAIL), 0, 1);
    const sW = Math.sin(u * Math.PI * 0.5);
    const halfW = THREE.MathUtils.lerp(0.018, cabW, Math.pow(sW, 1.08));
    const topY  = THREE.MathUtils.lerp(0.145, cabTop, Math.pow(sW, 0.92));
    const botY  = THREE.MathUtils.lerp(0.105, cabBot, Math.pow(u, 1.25));
    const pTop  = THREE.MathUtils.lerp(2.0, 2.35, u);
    const pBot  = THREE.MathUtils.lerp(2.0, 2.25, u);
    return [halfW, topY, botY, pTop, pBot];
  }

  // 2) 中央客舱平直椭圆段 z ∈ [-0.45, 1.30]
  if (z <= FUSE_Z_BROW) {
    const u = (z - FUSE_Z_AFT) / (FUSE_Z_BROW - FUSE_Z_AFT);
    const swell = Math.sin(u * Math.PI) * 0.008;
    return [cabW + swell, cabTop + swell, cabBot - swell * 0.6, 2.35, 2.25];
  }

  // 3) 驾驶舱风挡阶梯过渡段 z ∈ [1.30, 1.72]（顶脊干净斜落至机头甲板，机身两侧与腹部平滑微收）
  if (z <= FUSE_Z_DASH) {
    const t = (z - FUSE_Z_BROW) / (FUSE_Z_DASH - FUSE_Z_BROW);
    const sm = t * t * (3 - 2 * t);
    const halfW = THREE.MathUtils.lerp(cabW, 0.442, sm);
    const topY  = THREE.MathUtils.lerp(cabTop, 0.296, THREE.MathUtils.lerp(t, sm, 0.22));
    const botY  = THREE.MathUtils.lerp(cabBot, -0.470, sm);
    const pTop  = THREE.MathUtils.lerp(2.35, 2.10, sm);
    const pBot  = THREE.MathUtils.lerp(2.25, 2.10, sm);
    return [halfW, topY, botY, pTop, pBot];
  }

  // 4) 实机 1:1 圆润对称卵形流线机头 z ∈ [1.72, 3.12]（严格单调凸椭圆弧，零波浪、饱满圆钝机鼻）
  const u = THREE.MathUtils.clamp((z - FUSE_Z_DASH) / (FUSE_Z_NOSE - FUSE_Z_DASH), 0, 1);
  const rFactor = Math.pow(Math.max(0, 1 - Math.pow(u, 1.92)), 0.50);
  const midY = THREE.MathUtils.lerp(-0.087, -0.048, u * (2 - u));
  const halfW = Math.max(0.004, 0.442 * rFactor);
  const ry    = Math.max(0.004, 0.383 * rFactor);
  const pSec  = THREE.MathUtils.lerp(2.10, 2.00, u);
  return [halfW, midY + ry, midY - ry, pSec, pSec];
}

// 绘制实拍同款经典「飞翼五角星 1 · 北京-1」标志（左右两侧外表面均正向清晰可读）
function drawBeijing1Emblem(ctx, cx, cy, scaleX, scaleY = scaleX) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scaleX, scaleY);

  const red = '#b8251e';
  const darkRed = '#8d1914';

  // 外围半开飞翼弧环
  ctx.strokeStyle = red;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-58, 2, 34, Math.PI * 0.24, Math.PI * 1.56);
  ctx.stroke();

  // 动感斜体红字「1」与贯穿飞翼横笔
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-58, -32);
  ctx.lineTo(-34, -32);
  ctx.lineTo(-47, 22);
  ctx.lineTo(-61, 22);
  ctx.lineTo(-50, -18);
  ctx.lineTo(-64, -18);
  ctx.closePath();
  ctx.fill();

  // 飞翼内五角星
  const drawStar = (sx, sy, rOut, rIn) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? rOut : rIn;
      const px = sx + Math.cos(a) * r;
      const py = sy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = red;
  drawStar(-72, -10, 11.5, 4.6);

  // 标志主体斜体字「北京-1」（带微阴影凸显烤漆质感）
  ctx.save();
  ctx.transform(1, 0, -0.22, 1, 0, 0);
  ctx.font = '900 38px "Microsoft YaHei", "SimHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = darkRed;
  ctx.fillText('北京-1', -31, 3.5);
  ctx.fillStyle = red;
  ctx.fillText('北京-1', -32, 2);
  ctx.restore();

  // 底部收尾红线（齐整嵌套于飞翼圆环与文字正下方）
  ctx.fillStyle = red;
  ctx.fillRect(-66, 23, 148, 5.2);
  ctx.restore();
}

/**
 * 构建 2048×1024 高精铝合金机身 PBR 纹理三件套（colorMap + bumpMap + roughnessMap）
 * UV 约定：
 * - u ∈ [0, 1] 沿机身轴线从机尾 z=-3.22 (u=0) 到机头 z=+3.32 (u=1)
 * - v ∈ [0, 1] 绕机身周向一圈：v=0.0/1.0 正腹底(-Y)，v=0.25 左舷(+X)，v=0.50 正脊顶(+Y)，v=0.75 右舷(-X)
*/
function makeShowcaseFuselageMaps() {
  const W = 2048;
  const H = 1024;

  const colCv = document.createElement('canvas');
  colCv.width = W; colCv.height = H;
  const ctx = colCv.getContext('2d');

  const bumpCv = document.createElement('canvas');
  bumpCv.width = W; bumpCv.height = H;
  const bctx = bumpCv.getContext('2d');

  const roughCv = document.createElement('canvas');
  roughCv.width = W; roughCv.height = H;
  const rctx = roughCv.getContext('2d');

  // 1) 航空级拉丝铝合金银灰底色
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.00, '#aeb6bf');
  baseGrad.addColorStop(0.22, '#c8d0d8');
  baseGrad.addColorStop(0.50, '#dce2e8');
  baseGrad.addColorStop(0.78, '#c8d0d8');
  baseGrad.addColorStop(1.00, '#aeb6bf');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  // 基础铝合金微粗糙度（~0.24，对应 RGB 62）
  rctx.fillStyle = 'rgb(62,62,62)';
  rctx.fillRect(0, 0, W, H);

  // 细微水平拉丝纹理
  for (let i = 0; i < 420; i++) {
    const y = (i / 420) * H;
    const a = 0.015 + ((i * 37) % 13) * 0.0022;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(80,94,108,${a * 0.85})`;
    ctx.fillRect(0, y, W, 1.5);
  }

  // 蒙皮隔框分片微明暗
  const stations = [120, 260, 410, 560, 720, 880, 1040, 1200, 1360, 1520, 1680, 1830, 1945];
  const bandsY = [0, 140, 290, 440, 584, 734, 884, H];
  for (let si = 0; si < stations.length - 1; si++) {
    for (let bi = 0; bi < bandsY.length - 1; bi++) {
      const hash = ((si * 29 + bi * 53) % 11) - 5;
      if (hash !== 0) {
        ctx.fillStyle = hash > 0
          ? `rgba(255,255,255,${Math.abs(hash) * 0.008})`
          : `rgba(72,84,96,${Math.abs(hash) * 0.008})`;
        ctx.fillRect(stations[si], bandsY[bi], stations[si + 1] - stations[si], bandsY[bi + 1] - bandsY[bi]);
        const rv = 56 + ((si * 17 + bi * 23) % 16);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(stations[si], bandsY[bi], stations[si + 1] - stations[si], bandsY[bi + 1] - bandsY[bi]);
      }
    }
  }

  // 精细刻线与微铆钉排（色彩微暗 + Bump 凹槽 + Roughness 略增）
  ctx.strokeStyle = 'rgba(72, 82, 94, 0.28)';
  ctx.lineWidth = 1.4;
  bctx.strokeStyle = '#525252';
  bctx.lineWidth = 1.6;
  rctx.strokeStyle = 'rgb(112,112,112)';
  rctx.lineWidth = 1.8;

  for (const sx of stations) {
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(sx, 0); bctx.lineTo(sx, H); bctx.stroke();
    rctx.beginPath(); rctx.moveTo(sx, 0); rctx.lineTo(sx, H); rctx.stroke();

    // 紧邻蒙皮缝线双排极细铆钉点
    bctx.fillStyle = '#686868';
    ctx.fillStyle = 'rgba(76, 86, 98, 0.22)';
    for (let ry = 10; ry < H; ry += 14) {
      ctx.fillRect(sx - 4, ry, 1.8, 1.8);
      ctx.fillRect(sx + 3, ry, 1.8, 1.8);
      bctx.fillRect(sx - 4, ry, 2, 2);
      bctx.fillRect(sx + 3, ry, 2, 2);
    }
  }
  for (const by of bandsY.slice(1, -1)) {
    ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(W, by); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, by); bctx.lineTo(W, by); bctx.stroke();
  }

  // 世界 (z, worldY) -> 精确机身 UV 像素坐标（完全消除阶梯风挡与卵形机头处的 UV 折弯/拉伸）
  const zToX = (z) => ((z - FUSE_Z_TAIL) / (FUSE_Z_NOSE - FUSE_Z_TAIL)) * W;
  const pxPerUnitZ = W / (FUSE_Z_NOSE - FUSE_Z_TAIL);

  const zyToCanvas = (z, worldY, isPortSide) => {
    const [, topY, botY, topP, botP] = sampleFuselageSection(z);
    const midY = (topY + botY) * 0.5;
    const ryTop = Math.max(0.002, topY - midY);
    const ryBot = Math.max(0.002, midY - botY);
    const dy = worldY - midY;
    const isTop = dy >= 0;
    const ny = THREE.MathUtils.clamp(dy / (isTop ? ryTop : ryBot), -0.985, 0.985);
    const p = isTop ? topP : botP;
    const cyNorm = Math.sign(ny) * Math.pow(Math.abs(ny), p * 0.5);
    const thBase = Math.acos(THREE.MathUtils.clamp(-cyNorm, -1, 1)); // [0, PI]: 0=腹底, PI/2=侧中, PI=脊顶
    // 左舷(+X): th ∈ [0, PI] -> v ∈ [0, 0.5] -> canvasY=(1-v)*H ∈ [0.5H, H]
    // 右舷(-X): th ∈ [PI, 2PI] -> v ∈ [0.5, 1.0] -> canvasY=(1-v)*H ∈ [0, 0.5H]
    const v = isPortSide ? (thBase / (Math.PI * 2)) : (1 - thBase / (Math.PI * 2));
    return [zToX(z), (1 - v) * H];
  };

  // 局部像素纵横比：在 (z, worldY) 处每单位世界高度对应的 canvas 像素数
  const localPxPerUnitY = (z, worldY, isPortSide) => {
    const eps = 0.025;
    const [, y1] = zyToCanvas(z, worldY - eps, isPortSide);
    const [, y2] = zyToCanvas(z, worldY + eps, isPortSide);
    return Math.abs(y2 - y1) / (2 * eps);
  };

  // 单调 z 采样闭合色带填充（严格保证 yTop(z) > yBot(z)，数学上零自相交叉、零领结破洞）
  const fillWorldBand = (targetCtx, zFront, zBack, yTopFn, yBotFn, steps, isPortSide, fillStyle) => {
    targetCtx.fillStyle = fillStyle;
    targetCtx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const z = THREE.MathUtils.lerp(zFront, zBack, i / steps);
      const [px, py] = zyToCanvas(z, yTopFn(z), isPortSide);
      if (i === 0) targetCtx.moveTo(px, py);
      else targetCtx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const z = THREE.MathUtils.lerp(zFront, zBack, i / steps);
      const [px, py] = zyToCanvas(z, yBotFn(z), isPortSide);
      targetCtx.lineTo(px, py);
    }
    targetCtx.closePath();
    targetCtx.fill();
  };

  // 2) 左右舷 复刻经典「北京一号」世界对齐涂装（机头双红线 + 飞翼 1 北京-1 徽标 + 无断口闪电折步红腰带 + 4 扇圆角客舱窗）
  // isPortSide=true 对应机身 +X 左舷（展台朝向镜头侧）；false 对应 -X 右舷
  const paintSideLivery = (isPortSide) => {
    const redMain = '#be2a20';
    const redTrim = '#c93326';
    const smooth01 = (x) => {
      const t = THREE.MathUtils.clamp(x, 0, 1);
      return t * t * (3 - 2 * t);
    };

    // A. 机头段平直双红线（z=+3.06 -> +2.34，沿平滑流线机头收拢至圆润机鼻帽，下沿严格齐平徽标与后腰带基准线 -0.116）
    fillWorldBand(
      ctx, 3.06, 2.34,
      (z) => { const t = (3.06 - z) / 0.72; return THREE.MathUtils.lerp(-0.048, -0.072, t); },
      (z) => { const t = (3.06 - z) / 0.72; return THREE.MathUtils.lerp(-0.062, -0.116, t); },
      28, isPortSide, redMain
    );
    fillWorldBand(
      ctx, 3.06, 2.34,
      (z) => { const t = (3.06 - z) / 0.72; return THREE.MathUtils.lerp(-0.030, -0.026, t); },
      (z) => { const t = (3.06 - z) / 0.72; return THREE.MathUtils.lerp(-0.038, -0.042, t); },
      28, isPortSide, redTrim
    );

    // B. 经典「Z 形阶梯闪电红腰带」（z=+1.78 -> -2.90，基准下沿 -0.116 与机头红线及徽标底线严格同高，z=1.28->0.86 顺滑斜折升至弦窗带）
    const mainTopY = (z) => {
      if (z >= 1.28) return -0.062;
      if (z >= 0.86) {
        const s = smooth01((1.28 - z) / (1.28 - 0.86));
        return THREE.MathUtils.lerp(-0.062, 0.340, s);
      }
      const t = THREE.MathUtils.clamp((0.86 - z) / (0.86 - (-2.90)), 0, 1);
      return THREE.MathUtils.lerp(0.340, 0.165, Math.pow(t, 1.06));
    };
    const mainBotY = (z) => {
      if (z >= 1.36) return -0.116;
      if (z >= 0.90) {
        const s = smooth01((1.36 - z) / (1.36 - 0.90));
        return THREE.MathUtils.lerp(-0.116, 0.072, s);
      }
      const t = THREE.MathUtils.clamp((0.90 - z) / (0.90 - (-2.90)), 0, 1);
      return THREE.MathUtils.lerp(0.072, 0.118, Math.pow(t, 0.96));
    };
    fillWorldBand(ctx, 1.78, -2.90, mainTopY, mainBotY, 96, isPortSide, redMain);
    fillWorldBand(rctx, 1.78, -2.90, mainTopY, mainBotY, 48, isPortSide, 'rgb(74,74,74)');

    // 紧贴红腰带下方的一道经典细红伴行线（严格平行于主腰带下沿，零交错零断口）
    const trimTopY = (z) => mainBotY(z) - THREE.MathUtils.lerp(0.022, 0.008, THREE.MathUtils.clamp((1.78 - z) / 4.68, 0, 1));
    const trimBotY = (z) => trimTopY(z) - THREE.MathUtils.lerp(0.020, 0.010, THREE.MathUtils.clamp((1.78 - z) / 4.68, 0, 1));
    fillWorldBand(ctx, 1.78, -2.90, trimTopY, trimBotY, 96, isPortSide, redTrim);

    // C. 标志性「飞翼五角星 1 · 北京-1」（稳健居中于平滑卵形机头侧面 z=2.04，跨度 z∈[1.82,2.26] 完全避开风挡阶梯突变带）
    const logoZ = 2.04;
    const logoWorldY = -0.048;
    const [logoX, logoY] = zyToCanvas(logoZ, logoWorldY, isPortSide);
    const pxY = localPxPerUnitY(logoZ, logoWorldY, isPortSide);
    const emblemScaleX = 0.78;
    const emblemScaleY = emblemScaleX * (pxY / pxPerUnitZ);
    ctx.save();
    ctx.translate(logoX, logoY);
    // 外表面朝向：
    // - 左舷(+X, isPortSide=true): canvasY 向下=3D向下(Y正向)，机头在左(canvasX 增大朝左)-> 仅翻转 X: scale(-sx, +sy)
    // - 右舷(-X, isPortSide=false): canvasY 向上=3D向下(Y反向)，机头在右(canvasX 增大朝右)-> 仅翻转 Y: scale(+sx, -sy)
    if (isPortSide) {
      ctx.scale(-emblemScaleX, emblemScaleY);
    } else {
      ctx.scale(emblemScaleX, -emblemScaleY);
    }
    drawBeijing1Emblem(ctx, 0, 0, 1, 1);
    ctx.restore();

    // D. 4 扇真实圆角方形客舱弦窗（严格按世界坐标居中嵌于红腰带内，纵横比精确校正、视野清爽）
    const winZs = [0.44, -0.04, -0.52, -1.00];
    const drawRRect = (c, x, y, w, h, r) => {
      c.beginPath();
      if (typeof c.roundRect === 'function') {
        c.roundRect(x, y, w, h, r);
      } else {
        const rr = Math.min(r || 0, w * 0.5, h * 0.5);
        c.moveTo(x + rr, y);
        c.lineTo(x + w - rr, y);
        c.quadraticCurveTo(x + w, y, x + w, y + rr);
        c.lineTo(x + w, y + h - rr);
        c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        c.lineTo(x + rr, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - rr);
        c.lineTo(x, y + rr);
        c.quadraticCurveTo(x, y, x + rr, y);
        c.closePath();
      }
    };
    for (const wz of winZs) {
      const wyWorld = (mainTopY(wz) + mainBotY(wz)) * 0.5;
      const [wx, wy] = zyToCanvas(wz, wyWorld, isPortSide);
      const localPy = localPxPerUnitY(wz, wyWorld, isPortSide);
      const ww = 0.195 * pxPerUnitZ;
      const wh = 0.145 * localPy;
      const rx = wx - ww * 0.5;
      const ry = wy - wh * 0.5;

      // 外圈抛光铝金属窗框
      ctx.fillStyle = '#dde4ec';
      drawRRect(ctx, rx - 5, ry - 5, ww + 10, wh + 10, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(50,60,72,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 深邃暗蓝客舱内玻璃 + 斜向晴空高光反射
      const wg = ctx.createLinearGradient(rx, ry, rx + ww, ry + wh);
      wg.addColorStop(0.0, '#132230');
      wg.addColorStop(0.45, '#1d3246');
      wg.addColorStop(0.60, '#365672');
      wg.addColorStop(1.0, '#0e1924');
      ctx.fillStyle = wg;
      drawRRect(ctx, rx, ry, ww, wh, 7);
      ctx.fill();

      // 窗玻璃反光高光斜条
      ctx.fillStyle = 'rgba(215, 240, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(rx + 6, ry + wh - 6);
      ctx.lineTo(rx + 24, ry + 6);
      ctx.lineTo(rx + 36, ry + 6);
      ctx.lineTo(rx + 18, ry + wh - 6);
      ctx.closePath();
      ctx.fill();

      // 窗户玻璃极低粗糙度（强镜面反光）+ Bump 轻微内凹
      rctx.fillStyle = 'rgb(16,16,16)';
      drawRRect(rctx, rx, ry, ww, wh, 7);
      rctx.fill();
      bctx.fillStyle = '#383838';
      drawRRect(bctx, rx, ry, ww, wh, 7);
      bctx.fill();
    }

    // E. 后部登机舱门细缝线
    const doorZ = -1.54;
    const [doorX, doorYCenter] = zyToCanvas(doorZ, 0.08, isPortSide);
    const doorPy = localPxPerUnitY(doorZ, 0.08, isPortSide);
    const doorW = 0.26 * pxPerUnitZ;
    const doorH = 0.42 * doorPy;
    const doorY = doorYCenter - doorH * 0.5;
    ctx.strokeStyle = 'rgba(54, 64, 76, 0.58)';
    ctx.lineWidth = 2.2;
    drawRRect(ctx, doorX - doorW * 0.5, doorY, doorW, doorH, 10);
    ctx.stroke();
    bctx.strokeStyle = '#3a3a3a';
    bctx.lineWidth = 2.6;
    drawRRect(bctx, doorX - doorW * 0.5, doorY, doorW, doorH, 10);
    bctx.stroke();
  };

  paintSideLivery(true);
  paintSideLivery(false);

  const colorMap = new THREE.CanvasTexture(colCv);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 16;

  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCv);
  roughnessMap.anisotropy = 8;

  return { colorMap, bumpMap, roughnessMap };
}

// 高精拉丝机翼贴图（刻线 + 肋条 + 翼面经典红字编号 0 0 1 / 北京-1，镜像右翼自动正向校正绝不倒字）
function makeShowcaseWingMaps(text, isStarboardMirror = false) {
  const W = 1024;
  const H = 1024;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  const bumpCv = document.createElement('canvas');
  bumpCv.width = W; bumpCv.height = H;
  const bctx = bumpCv.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#c0c8d1');
  g.addColorStop(0.5, '#d2dae2');
  g.addColorStop(1.0, '#bcc4ce');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  // 翼肋与前后梁蒙皮接缝刻线（u=展向 0 翼根->1 翼尖，v=弦向）
  ctx.strokeStyle = 'rgba(72, 84, 96, 0.25)';
  ctx.lineWidth = 1.4;
  bctx.strokeStyle = '#525252';
  bctx.lineWidth = 1.6;
  for (let i = 1; i < 12; i++) {
    const x = (i / 12) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, H); bctx.stroke();
  }
  for (const frac of [0.22, 0.50, 0.74, 0.84]) {
    const y = frac * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
  }

  // 副翼与襟翼铰链暗槽缝
  ctx.strokeStyle = 'rgba(42, 52, 62, 0.45)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(W * 0.14, H * 0.74); ctx.lineTo(W * 0.92, H * 0.74); ctx.stroke();

  // 经典红色机翼编号（配合 CanvasTexture flipY=true：上翼面 v∈[0,0.5]->canvasY∈[0.5H,H]，下翼面 v∈[0.5,1]->canvasY∈[0,0.5H]）
  if (text) {
    ctx.fillStyle = 'rgba(186, 40, 30, 0.88)';
    ctx.font = '900 106px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 上表面（canvasY ≈ 0.74H）：从机身上方俯视、机头朝上时正向可读
    ctx.save();
    ctx.translate(W * 0.62, H * 0.74);
    ctx.scale(isStarboardMirror ? 1 : -1, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    // 下表面（canvasY ≈ 0.26H）：从机身下方仰视、机头朝上时正向可读
    ctx.save();
    ctx.translate(W * 0.62, H * 0.26);
    ctx.scale(isStarboardMirror ? -1 : 1, -1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

function makeHighResFlagTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 340;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#cf241c';
  ctx.fillRect(0, 0, 512, 340);
  const star = (cx, cy, r, rot = 0) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = '#f8d22a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : r * 0.39;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  star(86, 86, 36, 0);
  star(168, 36, 12.5, 0.38);
  star(198, 68, 12.5, 0.75);
  star(198, 114, 12.5, 0.06);
  star(168, 148, 12.5, 0.42);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * 构建高精度解析连续曲面放样一体化机身（零波浪起伏，对照北航「北京一号」实机照片：
 * 圆润饱满对称雪茄卵形机头 + 平整干净阶梯驾驶舱过渡 + 椭圆客舱 + 流畅单调收尾尾锥）
*/
function buildSculptedFuselageGeometry() {
  // 生成高密度平滑轴向站位（机头卵形弧与鼻尖采用余弦加密，呈现镜面级圆润曲面）
  const zList = [];
  const pushLin = (z0, z1, steps) => {
    for (let k = 0; k < steps; k++) zList.push(THREE.MathUtils.lerp(z0, z1, k / steps));
  };
  pushLin(FUSE_Z_TAIL, FUSE_Z_AFT, 22);
  pushLin(FUSE_Z_AFT, FUSE_Z_BROW, 14);
  pushLin(FUSE_Z_BROW, FUSE_Z_DASH, 10);
  // 机头卵形段：sin 加密鼻尖圆帽，保证半球端面无任何折棱
  const noseSteps = 26;
  for (let k = 0; k <= noseSteps; k++) {
    const a = (k / noseSteps) * (Math.PI * 0.5);
    zList.push(FUSE_Z_DASH + Math.sin(a) * (FUSE_Z_NOSE - FUSE_Z_DASH));
  }

  const radialSegs = 64;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz < zList.length; iz++) {
    const z = zList[iz];
    const [halfW, topY, botY, topP, botP] = sampleFuselageSection(z);
    const midY = (topY + botY) * 0.5;
    const ryTop = Math.max(0.002, topY - midY);
    const ryBot = Math.max(0.002, midY - botY);
    const u = (z - FUSE_Z_TAIL) / (FUSE_Z_NOSE - FUSE_Z_TAIL);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const v = ir / radialSegs;
      // theta=0 为正腹底 (-Y)，theta=PI/2 为左舷 (+X)，theta=PI 为正脊顶 (+Y)，theta=3PI/2 为右舷 (-X)
      const th = v * Math.PI * 2;
      const sx = Math.sin(th);
      const cy = -Math.cos(th);
      const p = cy >= 0 ? topP : botP;
      const exp = 2 / p;
      const x = Math.sign(sx) * Math.pow(Math.abs(sx), exp) * halfW;
      const yOff = Math.sign(cy) * Math.pow(Math.abs(cy), exp) * (cy >= 0 ? ryTop : ryBot);
      let px = x;
      let py = midY + yOff;
      // 驾驶舱风挡玻璃区域内凹退让
      if (z > 1.02 && z < 1.71 && py > 0.312) {
        const wz = THREE.MathUtils.smoothstep(z, 1.02, 1.09) * (1 - THREE.MathUtils.smoothstep(z, 1.64, 1.71));
        const wy = THREE.MathUtils.smoothstep(py, 0.312, 0.365);
        const w = wz * wy;
        const inset = 1 - 0.14 * w;
        px *= inset;
        py -= 0.042 * w;
      }
      positions.push(px, py, z);
      uvs.push(u, v);
    }
  }

  const ring = radialSegs + 1;
  for (let iz = 0; iz < zList.length - 1; iz++) {
    for (let ir = 0; ir < radialSegs; ir++) {
      const a = iz * ring + ir;
      const b = a + 1;
      const c = (iz + 1) * ring + ir;
      const d = c + 1;
      // 逆时针外法线绕序：(b-a) × (c-a) = (+cosθ, +sinθ, 0) × (0, 0, +1) = (+sinθ, -cosθ, 0) 严格朝外
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 通用真实 NACA 翼型放样生成器（用于主翼、垂直尾翼、水平尾翼）
 * @param {Array<{span:number, chord:number, leZ:number, yOff:number, thick:number, camber:number}>} stations
*/
function buildAirfoilLoftGeometry(stations, mirrorX = false) {
  // 28 个顺时针环绕翼型采样点（从后缘上表面 -> 前缘圆弧 -> 后缘下表面）
  const profN = 28;
  const profileUnit = (camber, thick) => {
    const pts = [];
    for (let i = 0; i <= profN; i++) {
      const beta = (i / profN) * Math.PI * 2;
      // 余弦加密前缘与后缘
      const xc = 0.5 * (1 + Math.cos(beta)); // 1(后缘) -> 0(前缘) -> 1(后缘)
      const isUpper = i <= profN / 2;
      // NACA 4 位厚度分布
      const yt = 5 * thick * (
        0.2969 * Math.sqrt(Math.max(0, xc))
        - 0.1260 * xc
        - 0.3516 * xc * xc
        + 0.2843 * xc * xc * xc
        - 0.1015 * xc * xc * xc * xc
      );
      // 柔和弯度拱线（最大弯度位于 40% 弦长）
      const p = 0.4;
      const yc = camber > 0
        ? (xc < p
          ? (camber / (p * p)) * (2 * p * xc - xc * xc)
          : (camber / ((1 - p) * (1 - p))) * ((1 - 2 * p) + 2 * p * xc - xc * xc))
        : 0;
      pts.push([xc, yc + (isUpper ? yt : -yt), i / profN]);
    }
    return pts;
  };

  const positions = [];
  const uvs = [];
  const indices = [];
  const maxSpan = stations[stations.length - 1].span || 1;
  const ring = profN + 1;

  for (let s = 0; s < stations.length; s++) {
    const st = stations[s];
    const pts = profileUnit(st.camber ?? 0.02, st.thick ?? 0.13);
    const u = st.span / maxSpan;
    for (let k = 0; k < ring; k++) {
      const [xc, yNorm, v] = pts[k];
      const x = mirrorX ? -st.span : st.span;
      const z = st.leZ - xc * st.chord;
      const y = st.yOff + yNorm * st.chord;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let s = 0; s < stations.length - 1; s++) {
    for (let k = 0; k < profN; k++) {
      const a = s * ring + k;
      const b = a + 1;
      const c = (s + 1) * ring + k;
      const d = c + 1;
      // 严格外法线绕序：左翼(+X, mirrorX=false) 上翼面 (+Z)×(+X)=(+Y)；右翼(-X, mirrorX=true) 上翼面 (-X)×(+Z)=(+Y)
      if (mirrorX) {
        indices.push(a, c, b);
        indices.push(b, c, d);
      } else {
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }
  }

  // 圆润封口翼尖（扇形收敛到翼尖中心点，外法线严格朝外）
  const lastBase = (stations.length - 1) * ring;
  const lastSt = stations[stations.length - 1];
  const tipIdx = positions.length / 3;
  positions.push(mirrorX ? -(lastSt.span + 0.03) : (lastSt.span + 0.03), lastSt.yOff, lastSt.leZ - lastSt.chord * 0.45);
  uvs.push(1, 0.5);
  for (let k = 0; k < profN; k++) {
    if (mirrorX) indices.push(lastBase + k, tipIdx, lastBase + k + 1);
    else indices.push(lastBase + k, lastBase + k + 1, tipIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 真实曲面扭转翼型螺旋桨桨叶（告别长方体冰棍，桨根圆柱过渡 -> 中段优雅宽厚扭转翼面 -> 圆润安全黄尖）
*/
function buildTwistedPropBladeGeometry(isTipYellow = false) {
  const segR = isTipYellow ? 6 : 16;
  const segP = 12;
  const rStart = isTipYellow ? 0.72 : 0.075;
  const rEnd   = isTipYellow ? 0.84 : 0.735;

  const positions = [];
  const indices = [];
  const ring = segP + 1;

  for (let ir = 0; ir <= segR; ir++) {
    const t = ir / segR;
    const r = THREE.MathUtils.lerp(rStart, rEnd, t);
    const rNorm = (r - 0.075) / (0.84 - 0.075);

    // 真实桨叶弦宽分布（桨根细圆 -> 45% 处饱满宽阔 -> 桨尖优雅圆收）
    const chord = rNorm < 0.14
      ? THREE.MathUtils.lerp(0.036, 0.088, rNorm / 0.14)
      : (0.098 * Math.sin(Math.pow(rNorm, 0.72) * Math.PI * 0.86) + 0.022 * (1 - rNorm));
    const thick = THREE.MathUtils.lerp(0.028, 0.008, Math.pow(rNorm, 0.7)) * (rNorm > 0.92 ? (1 - (rNorm - 0.92) * 8) : 1);
    // 真实气动安装角扭转（桨根 34° -> 桨尖 13°）
    const twist = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(34, 13, rNorm));
    const cosT = Math.cos(twist), sinT = Math.sin(twist);

    for (let ip = 0; ip <= segP; ip++) {
      const a = (ip / segP) * Math.PI * 2;
      const lx = Math.cos(a) * chord * 0.5;
      const lz = Math.sin(a) * thick * 0.5;
      const rx = lx * cosT - lz * sinT;
      const rz = lx * sinT + lz * cosT;
      positions.push(rx, r, rz);
    }
  }

  for (let ir = 0; ir < segR; ir++) {
    for (let ip = 0; ip < segP; ip++) {
      const a = ir * ring + ip;
      const b = a + 1;
      const c = (ir + 1) * ring + ip;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }
  // 桨尖圆封顶
  if (isTipYellow) {
    const tipIdx = positions.length / 3;
    positions.push(0, rEnd + 0.012, 0);
    const base = segR * ring;
    for (let ip = 0; ip < segP; ip++) {
      indices.push(base + ip, tipIdx, base + ip + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 真实圆润弧面航空橡胶轮胎 + 铝合金轮毂 + 多螺栓细节（轴向沿 X）
*/
function createDetailedAircraftWheel(radius, width, matTire, matRim, matDarkSteel) {
  const grp = new THREE.Group();
  // 真实航空厚胎壁比例
  const rInner = radius * 0.36;
  const hw = width * 0.5;

  // LatheGeometry 绕 Y 轴生成完整封闭厚胎壁轮胎剖面（两侧胎壁完整闭合贴紧轮毂，杜绝中空透出背景白边）
  const pts = [];
  pts.push(new THREE.Vector2(rInner * 0.90, -hw * 0.84));
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const a = -Math.PI * 0.5 + (i / segs) * Math.PI;
    const radial = rInner + (radius - rInner) * (0.58 + 0.42 * Math.cos(a));
    const y = Math.sin(a) * hw;
    pts.push(new THREE.Vector2(Math.min(radius, radial), y));
  }
  pts.push(new THREE.Vector2(rInner * 0.90, hw * 0.84));
  const tireGeo = new THREE.LatheGeometry(pts, 36);
  tireGeo.rotateZ(Math.PI * 0.5);
  tireGeo.computeVertexNormals();
  grp.add(new THREE.Mesh(tireGeo, matTire));

  // 内凹深灰刹车鼓与哑光铝合金轮毂环
  const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(rInner * 0.96, rInner * 0.96, width * 0.78, 24), matDarkSteel);
  rimOuter.rotation.z = Math.PI * 0.5;
  const rimDish = new THREE.Mesh(new THREE.CylinderGeometry(rInner * 0.72, rInner * 0.72, width * 0.84, 20), matRim);
  rimDish.rotation.z = Math.PI * 0.5;
  const axleCap = new THREE.Mesh(new THREE.CylinderGeometry(rInner * 0.28, rInner * 0.34, width * 0.98, 16), matDarkSteel);
  axleCap.rotation.z = Math.PI * 0.5;
  grp.add(rimOuter, rimDish, axleCap);

  // 6 颗轮毂紧固螺栓
  const boltGeo = new THREE.CylinderGeometry(radius * 0.026, radius * 0.026, width * 0.88, 8);
  boltGeo.rotateZ(Math.PI * 0.5);
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * Math.PI * 2;
    const b = new THREE.Mesh(boltGeo, matRim);
    b.position.set(0, Math.cos(ang) * rInner * 0.56, Math.sin(ang) * rInner * 0.56);
    grp.add(b);
  }
  return grp;
}

/**
 * 构建贴合流线机头轮廓的 6 格斜面风挡驾驶舱（精致细银铝框 + 深蓝反光玻璃，零悬空鸟笼感、零机壳穿模）
*/
function buildDetailedCockpit(matGlass, matChrome, matAluminum, matDarkInt, matSeat) {
  const grp = new THREE.Group();

  const addQuadPane = (p0, p1, p2, p3, mat) => {
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array([
      ...p0, ...p1, ...p2,
      ...p0, ...p2, ...p3,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    grp.add(m);
    return m;
  };
  const addBar = (p0, p1, radius, mat) => {
    const a = new THREE.Vector3(...p0);
    const b = new THREE.Vector3(...p1);
    const dist = a.distanceTo(b);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dist, 10), mat);
    bar.position.copy(a).add(b).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    grp.add(bar);
  };

  // 紧贴 Z_BROW=1.30 → Z_DASH=1.72 阶梯斜坡的精细多面体驾驶舱节点（严格略浮于外翻机身蒙皮表面 +0.012~0.022，杜绝穿模与 Z-fighting）
  const T0 = [ 0.00, 0.652, 1.326]; // 前风挡中柱顶
  const B0 = [ 0.00, 0.314, 1.728]; // 前风挡中柱底
  const frameR = 0.0076;

  // 中央主立柱
  addBar(B0, T0, frameR * 1.15, matAluminum);

  for (const s of [-1, 1]) {
    const T1 = [s * 0.218, 0.626, 1.292]; // 前风挡外上角
    const B1 = [s * 0.256, 0.310, 1.658]; // 前风挡外下角
    const T2 = [s * 0.342, 0.568, 1.170]; // 转角窗后上角
    const B2 = [s * 0.422, 0.310, 1.455]; // 转角窗后下角（净空外表面）
    const T3 = [s * 0.346, 0.558, 1.010]; // 侧窗后上角（精准贴合机身肩弧）
    const B3 = [s * 0.466, 0.310, 1.010]; // 侧窗后下角（紧贴且完整覆盖外蒙皮，零穿模）
    const TM = [s * 0.344, 0.563, 1.090]; // 侧窗中竖条上
    const BM = [s * 0.444, 0.310, 1.232]; // 侧窗中竖条下

    const T0Back = [0.00, 0.660, 1.16];
    const T1Back = [s * 0.232, 0.634, 1.13];
    if (s > 0) {
      addQuadPane(B0, B1, T1, T0, matGlass);
      addQuadPane(B1, B2, T2, T1, matGlass);
      addQuadPane(B2, B3, T3, T2, matGlass);
      addQuadPane(T0, T1, T1Back, T0Back, matAluminum);
    } else {
      addQuadPane(B1, B0, T0, T1, matGlass);
      addQuadPane(B2, B1, T1, T2, matGlass);
      addQuadPane(B3, B2, T2, T3, matGlass);
      addQuadPane(T1, T0, T0Back, T1Back, matAluminum);
    }

    // 纤细拉丝铝合金窗框立柱与压条
    addBar(T0, T1, frameR, matAluminum);
    addBar(T1, T2, frameR, matAluminum);
    addBar(T2, T3, frameR, matAluminum);
    addBar(B0, B1, frameR, matAluminum);
    addBar(B1, B2, frameR, matAluminum);
    addBar(B2, B3, frameR, matAluminum);
    addBar(B1, T1, frameR, matAluminum);
    addBar(B2, T2, frameR * 0.95, matAluminum);
    addBar(B3, T3, frameR, matAluminum);
    addBar(BM, TM, frameR * 0.72, matAluminum);

    // 精致前风挡小雨刮器
    addBar([s * 0.04, 0.318, 1.70], [s * 0.16, 0.430, 1.56], 0.0048, matDarkInt);
  }
  void matSeat;

  // 实拍经典背部后掠 VHF 金属通信天线（紧跟驾驶舱顶部后缘）
  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.012, 0.36, 10), matChrome);
  antMast.position.set(0, 0.80, 0.92);
  antMast.rotation.x = -0.34;
  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 0.032, 12), matAluminum);
  antBase.position.set(0, 0.655, 0.98);
  grp.add(antMast, antBase);

  return grp;
}

/**
 * 构建单个高精星形 9 缸活塞发动机短舱（АИ-14Р 风格）
*/
function buildDetailedEngineNacelle(side, mats) {
  const eg = new THREE.Group();
  eg.position.set(side * 1.48, -0.14, 0.08);

  // 1) 流线水滴形铝合金后短舱（40 段 LatheGeometry，顺滑收尾融入机翼后缘）
  const nacPts = [
    new THREE.Vector2(0.015, -1.06),
    new THREE.Vector2(0.105, -0.82),
    new THREE.Vector2(0.215, -0.44),
    new THREE.Vector2(0.305,  0.02),
    new THREE.Vector2(0.348,  0.48),
    new THREE.Vector2(0.358,  0.86),
    new THREE.Vector2(0.346,  0.94),
  ];
  const nacGeo = new THREE.LatheGeometry(nacPts, 40);
  nacGeo.rotateX(Math.PI * 0.5);
  nacGeo.computeVertexNormals();
  eg.add(new THREE.Mesh(nacGeo, mats.aluminum));

  // 2) 实拍经典红色曲面流线 NACA 整流罩（圆润前唇向内收卷至进气口）
  const cowlPts = [
    new THREE.Vector2(0.348, 0.84),
    new THREE.Vector2(0.366, 0.94),
    new THREE.Vector2(0.370, 1.12),
    new THREE.Vector2(0.356, 1.28),
    new THREE.Vector2(0.324, 1.38),
    new THREE.Vector2(0.285, 1.415),
    new THREE.Vector2(0.252, 1.395),
    new THREE.Vector2(0.246, 1.22),
  ];
  const cowlGeo = new THREE.LatheGeometry(cowlPts, 48);
  cowlGeo.rotateX(Math.PI * 0.5);
  cowlGeo.computeVertexNormals();
  eg.add(new THREE.Mesh(cowlGeo, mats.cowlRed));

  // 两条经典抛光银色整流罩环带
  for (const [rz, rRad, h] of [[0.92, 0.369, 0.036], [1.01, 0.372, 0.022]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rRad, rRad, h, 44, 1, true), mats.chrome);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.z = rz;
    eg.add(ring);
  }

  // 整流罩后缘两侧平行嵌平散热百叶鳃
  for (const ls of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.088, 0.015), mats.intake);
      const gz = 0.78 - k * 0.044;
      gill.position.set(ls * 0.346, -0.11, gz);
      eg.add(gill);
    }
  }

  // 顶部经典水滴形银色化油器进气道
  const scoopBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.072, 0.42, 18), mats.aluminum);
  scoopBody.rotation.x = Math.PI * 0.5;
  scoopBody.scale.set(1.1, 0.85, 1.0);
  scoopBody.position.set(0, 0.355, 0.36);
  const scoopLip = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 10, 20), mats.chrome);
  scoopLip.position.set(0, 0.355, 0.57);
  const scoopHole = new THREE.Mesh(new THREE.CircleGeometry(0.043, 16), mats.intake);
  scoopHole.position.set(0, 0.355, 0.572);
  eg.add(scoopBody, scoopLip, scoopHole);

  // 短舱底部双金属排气管短嘴
  for (const ex of [-0.14, 0.14]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 12), mats.exhaustMetal);
    pipe.rotation.x = Math.PI * 0.5 + 0.18;
    pipe.position.set(ex, -0.32, 0.62);
    eg.add(pipe);
  }

  // 3) 罩内真实 3D「9 缸星形活塞发动机」+ 黑白百叶隔板环
  const baffle = new THREE.Mesh(new THREE.CircleGeometry(0.252, 32), mats.intake);
  baffle.position.z = 1.24;
  eg.add(baffle);

  // 图 3 进气口内圈经典银白散热导流环
  const shutterRing = new THREE.Mesh(new THREE.RingGeometry(0.192, 0.238, 36), mats.baffleSilver);
  shutterRing.position.z = 1.335;
  eg.add(shutterRing);

  // 中央铸铁曲轴箱凸鼓
  const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.16, 24), mats.darkMetal);
  crankcase.rotation.x = Math.PI * 0.5;
  crankcase.position.z = 1.30;
  eg.add(crankcase);

  // 9 枚放射状散热翅片气缸 + 摇臂盖 + 银色推杆
  const cylGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.15, 10);
  const finGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.012, 10);
  const rodGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6);
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const cg = new THREE.Group();
    cg.position.z = 1.29;
    cg.rotation.z = ang;
    const body = new THREE.Mesh(cylGeo, mats.darkMetal);
    body.position.y = 0.155;
    cg.add(body);
    for (const fy of [0.12, 0.15, 0.18, 0.21]) {
      const fin = new THREE.Mesh(finGeo, mats.cylFin);
      fin.position.y = fy;
      cg.add(fin);
    }
    for (const rx of [-0.016, 0.016]) {
      const rod = new THREE.Mesh(rodGeo, mats.chrome);
      rod.position.set(rx, 0.145, 0.034);
      cg.add(rod);
    }
    eg.add(cg);
  }

  // 4) 真实曲面扭转双叶黑黄尖螺旋桨 + 抛光整流桨毂
  const propGrp = new THREE.Group();
  propGrp.position.z = 1.44;

  const hubBase = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.14, 24), mats.chrome);
  hubBase.rotation.x = Math.PI * 0.5;
  hubBase.position.z = -0.02;
  const spinnerCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.cowlRed);
  spinnerCap.rotation.x = Math.PI * 0.5;
  spinnerCap.scale.set(1.0, 1.35, 1.0);
  spinnerCap.position.z = 0.04;
  propGrp.add(hubBase, spinnerCap);

  const blackBladeGeo = buildTwistedPropBladeGeometry(false);
  const tipBladeGeo   = buildTwistedPropBladeGeometry(true);
  const rootCollarGeo = new THREE.CylinderGeometry(0.028, 0.034, 0.07, 14);

  for (const bs of [-1, 1]) {
    const bGrp = new THREE.Group();
    if (bs < 0) bGrp.rotation.z = Math.PI;
    const collar = new THREE.Mesh(rootCollarGeo, mats.chrome);
    collar.position.y = 0.065;
    const blackMesh = new THREE.Mesh(blackBladeGeo, mats.propBlack);
    const tipMesh   = new THREE.Mesh(tipBladeGeo, mats.propYellow);
    bGrp.add(collar, blackMesh, tipMesh);
    propGrp.add(bGrp);
  }

  const propDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.84, 36),
    new THREE.MeshBasicMaterial({ color: 0xe2eaf2, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false })
  );
  propDisc.position.z = 1.45;

  eg.add(propGrp, propDisc);
  return { group: eg, propGrp, propDisc };
}

/**
 * 创建游戏大厅专属高精度收藏级「北京一号」3D 模型
 * @param {THREE.WebGLRenderer} [renderer] 可选，用于自动烘焙环境反射贴图
*/
export function createShowcaseBeijing1(renderer = null) {
  const root = new THREE.Group();
  root.name = 'Showcase_Beijing1_HighDetail';

  // 与原模型保持 100% 相同外坐标系（model 内 +Z 为机头，通过 rotation.y = PI 朝向 -Z）
  const model = new THREE.Group();
  model.rotation.y = Math.PI;
  root.add(model);

  const envMap = renderer ? createStudioEnvMap(renderer) : null;

  // 高质感航空 PBR 材质库
  const fuseMaps = makeShowcaseFuselageMaps();
  const matFuselage = new THREE.MeshStandardMaterial({
    map: fuseMaps.colorMap,
    bumpMap: fuseMaps.bumpMap,
    bumpScale: 0.009,
    roughnessMap: fuseMaps.roughnessMap,
    roughness: 0.88, // 乘以 roughnessMap 得航空拉丝金属银光泽
    metalness: 0.78,
    envMapIntensity: 1.38,
  });

  const mats = {
    aluminum: new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.23, metalness: 0.80, envMapIntensity: 1.34 }),
    chrome:   new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.10, metalness: 0.92, envMapIntensity: 1.50 }),
    cowlRed:  new THREE.MeshStandardMaterial({ color: 0xb8241b, roughness: 0.23, metalness: 0.28, envMapIntensity: 1.22 }),
    glass:    new THREE.MeshStandardMaterial({
      color: 0x102030,
      roughness: 0.08,
      metalness: 0.42,
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    }),
    darkInt:      new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.86, metalness: 0.12 }),
    seat:         new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.80, metalness: 0.08 }),
    intake:       new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.92, metalness: 0.10 }),
    baffleSilver: new THREE.MeshStandardMaterial({ color: 0xd4dce4, roughness: 0.38, metalness: 0.55, side: THREE.DoubleSide }),
    darkMetal:    new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.45, metalness: 0.65 }),
    cylFin:       new THREE.MeshStandardMaterial({ color: 0x4b535e, roughness: 0.36, metalness: 0.72 }),
    exhaustMetal: new THREE.MeshStandardMaterial({ color: 0x4c4038, roughness: 0.52, metalness: 0.68 }),
    propBlack:    new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.28, metalness: 0.38 }),
    propYellow:   new THREE.MeshStandardMaterial({ color: 0xf4c622, roughness: 0.32, metalness: 0.14 }),
    tire:         new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.88, metalness: 0.05 }),
    strutSilver:  new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.26, metalness: 0.76 }),
    bayDark:      new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.82, metalness: 0.20 }),
    navRed:       new THREE.MeshStandardMaterial({ color: 0xff2c24, emissive: 0x88100a, roughness: 0.18, metalness: 0.10 }),
    navGreen:     new THREE.MeshStandardMaterial({ color: 0x20e676, emissive: 0x0a6e32, roughness: 0.18, metalness: 0.10 }),
    lampGlow:     new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe8a0, emissiveIntensity: 0.55, roughness: 0.12 }),
  };

  // 1) 一体化解析连续曲面铝合金机身
  const fuseMesh = new THREE.Mesh(buildSculptedFuselageGeometry(), matFuselage);
  model.add(fuseMesh);

  // 精致机鼻空速管（紧贴机头右下流线曲面，移除突兀的机腹/机身悬浮小胶囊）
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.24, 8), mats.chrome);
  pitot.rotation.x = Math.PI * 0.5;
  pitot.position.set(0.15, -0.22, 2.86);
  model.add(pitot);

  // 2) 多面体曲面贴合驾驶舱风挡 + 纤细铝合金窗框 + 后掠天线
  model.add(buildDetailedCockpit(mats.glass, mats.chrome, mats.aluminum, mats.darkInt, mats.seat));

  // 3) NACA 2415->2412 真实曲面翼型放样主翼 + 前缘着陆灯 + 翼尖红绿航行灯
  const wingStations = [];
  const wSpanCount = 18;
  for (let i = 0; i <= wSpanCount; i++) {
    const t = i / wSpanCount;
    const span = THREE.MathUtils.lerp(0.30, 3.82, t);
    // 圆润椭圆翼尖收弧
    const tipRound = t > 0.88 ? Math.sqrt(Math.max(0.04, 1 - Math.pow((t - 0.88) / 0.12, 2))) : 1.0;
    const chord = THREE.MathUtils.lerp(1.66, 0.72, t) * (t > 0.88 ? (0.45 + 0.55 * tipRound) : 1.0);
    const leZ   = THREE.MathUtils.lerp(0.96, 0.44, t) - (t > 0.88 ? (1 - tipRound) * 0.14 : 0);
    const yOff  = -0.23 + Math.tan(THREE.MathUtils.degToRad(5.2)) * (span - 0.30);
    const thick = THREE.MathUtils.lerp(0.145, 0.105, t);
    wingStations.push({ span, chord, leZ, yOff, thick, camber: 0.022 });
  }

  for (const side of [-1, 1]) {
    const wingMaps = makeShowcaseWingMaps(side > 0 ? '0 0 1' : '北京-1', side < 0);
    const matWing = new THREE.MeshStandardMaterial({
      map: wingMaps.map,
      bumpMap: wingMaps.bumpMap,
      bumpScale: 0.006,
      roughness: 0.28,
      metalness: 0.68,
      envMapIntensity: 1.22,
    });
    const wingMesh = new THREE.Mesh(buildAirfoilLoftGeometry(wingStations, side < 0), matWing);
    model.add(wingMesh);

    // 机翼前缘嵌入式玻璃罩着陆灯
    const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.05, 16), mats.chrome);
    lampHousing.rotation.x = Math.PI * 0.5;
    lampHousing.position.set(side * 2.16, -0.06, 0.69);
    const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), mats.lampGlow);
    lampLens.scale.set(1.0, 0.85, 0.45);
    lampLens.position.set(side * 2.16, -0.06, 0.71);
    model.add(lampHousing, lampLens);

    // 翼尖红/绿航行灯（+X 左翼红灯，-X 右翼绿灯）
    const navPod = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), side > 0 ? mats.navRed : mats.navGreen);
    navPod.scale.set(0.8, 0.75, 1.55);
    navPod.position.set(side * 3.84, 0.095, 0.24);
    model.add(navPod);
  }

  // 4) 翼下双发高精度星形活塞发动机短舱 + 9 缸星形引擎 + 曲面扭转双叶螺旋桨
  const props = [];
  const propDiscs = [];
  for (const side of [-1, 1]) {
    const eng = buildDetailedEngineNacelle(side, mats);
    model.add(eng.group);
    props.push(eng.propGrp);
    propDiscs.push(eng.propDisc);
  }

  // 5) 真实 NACA 翼型垂直尾翼（含前伸背鳍 + 优雅圆顶 + 高清双面五星红旗）+ NACA 水平尾翼
  const vTailStations = [];
  const vCount = 16;
  for (let i = 0; i <= vCount; i++) {
    const t = i / vCount;
    const h = THREE.MathUtils.lerp(0.18, 1.62, t);
    const tipArc = t > 0.78 ? Math.sqrt(Math.max(0.03, 1 - Math.pow((t - 0.78) / 0.22, 2))) : 1.0;
    // 底部自然前伸出背鳍整流段，上部优雅收弧
    const dorsalLead = t < 0.24 ? Math.pow(1 - t / 0.24, 1.8) * 0.56 : 0;
    const leZ = THREE.MathUtils.lerp(-1.82, -2.38, t) + dorsalLead - (t > 0.78 ? (1 - tipArc) * 0.24 : 0);
    const teZ = THREE.MathUtils.lerp(-3.16, -2.98, t) + (t > 0.78 ? (1 - tipArc) * 0.14 : 0);
    const chord = Math.max(0.12, leZ - teZ);
    vTailStations.push({ span: h, chord, leZ, yOff: 0, thick: THREE.MathUtils.lerp(0.115, 0.085, t), camber: 0 });
  }
  const vTailGeo = buildAirfoilLoftGeometry(vTailStations, false);
  // 翼型默认展向沿 +X，绕 Z 旋转 +90° 使其竖立沿 +Y
  vTailGeo.rotateZ(Math.PI * 0.5);
  vTailGeo.computeVertexNormals();
  model.add(new THREE.Mesh(vTailGeo, mats.aluminum));

  // 垂尾双面清晰五星红旗（精确贴合垂尾蒙皮表面）
  const flagMat = new THREE.MeshStandardMaterial({ map: makeHighResFlagTex(), roughness: 0.36, metalness: 0.12 });
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.305), flagMat);
    fl.position.set(s * 0.054, 1.04, -2.62);
    fl.rotation.y = s * Math.PI * 0.5;
    model.add(fl);
  }

  // 水平尾翼（左右双翼 NACA 0010 放样）
  const hTailStations = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const span = THREE.MathUtils.lerp(0.08, 1.44, t);
    const tipArc = t > 0.84 ? Math.sqrt(Math.max(0.05, 1 - Math.pow((t - 0.84) / 0.16, 2))) : 1.0;
    const chord = THREE.MathUtils.lerp(0.84, 0.42, t) * (t > 0.84 ? (0.45 + 0.55 * tipArc) : 1.0);
    const leZ   = THREE.MathUtils.lerp(-2.14, -2.52, t) - (t > 0.84 ? (1 - tipArc) * 0.08 : 0);
    hTailStations.push({ span, chord, leZ, yOff: 0.18, thick: 0.105, camber: 0 });
  }
  for (const side of [-1, 1]) {
    model.add(new THREE.Mesh(buildAirfoilLoftGeometry(hTailStations, side < 0), mats.aluminum));
  }

  // 6) 收藏级精细前三点起落架（三只轮胎最底端严格共面 local y = -1.420）
  const GROUND_Y = -1.42;

  // --- A. 前起落架（z = +2.06，紧收于平滑卵形机头下方，轮胎半径 0.205 -> 轮轴 y = -1.215）---
  const noseGear = new THREE.Group();
  noseGear.position.set(0, -0.44, 2.06);
  const nAxleY = GROUND_Y - noseGear.position.y + 0.205; // -0.775

  // 机腹前起落架精致贴合双开舱门（收窄贴腹，不悬空下垂）
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.42), mats.aluminum);
    door.position.set(s * 0.105, -0.015, -0.14);
    door.rotation.z = -s * 0.18;
    noseGear.add(door);
  }
  // 主减震外筒 + 镜面镀铬内活塞杆
  const nUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.42, 16), mats.strutSilver);
  nUpper.position.y = -0.20;
  const nCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.045, 16), mats.darkMetal);
  nCollar.position.y = -0.40;
  const nOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.28, 16), mats.chrome);
  nOleo.position.y = -0.53;
  // 3D 剪刀防扭臂
  const nScissorTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.13), mats.strutSilver);
  nScissorTop.position.set(0, -0.46, 0.065);
  nScissorTop.rotation.x = 0.56;
  const nScissorBot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.13), mats.strutSilver);
  nScissorBot.position.set(0, -0.56, 0.065);
  nScissorBot.rotation.x = -0.56;
  // 后向收放斜撑杆
  const nBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.56, 12), mats.strutSilver);
  nBrace.position.set(0, -0.22, -0.20);
  nBrace.rotation.x = 0.72;
  // 精致双叉轮架（Yoke）
  const nCrown = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.042, 0.06), mats.strutSilver);
  nCrown.position.set(0, nAxleY + 0.17, 0);
  noseGear.add(nUpper, nCollar, nOleo, nScissorTop, nScissorBot, nBrace, nCrown);
  for (const s of [-1, 1]) {
    const forkArm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.19, 0.048), mats.strutSilver);
    forkArm.position.set(s * 0.092, nAxleY + 0.085, 0);
    noseGear.add(forkArm);
  }
  const noseWheel = createDetailedAircraftWheel(0.205, 0.135, mats.tire, mats.cylFin, mats.darkMetal);
  noseWheel.position.set(0, nAxleY, 0);
  noseGear.add(noseWheel);
  model.add(noseGear);

  // --- B. 左右主起落架（x = ±1.48, z = -0.06，轮胎半径 0.265 -> 轮轴 y = -1.155）---
  for (const side of [-1, 1]) {
    const mg = new THREE.Group();
    mg.position.set(side * 1.48, -0.42, -0.06);
    const mAxleY = GROUND_Y - mg.position.y + 0.265; // -0.735

    // 短舱下紧贴低矮轮舱护板
    const bayBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.58), mats.aluminum);
    bayBox.position.set(0, 0.01, 0.06);
    const bayWell = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.50), mats.bayDark);
    bayWell.position.set(0, -0.032, 0.06);
    mg.add(bayBox, bayWell);

    // 主立柱外筒 + 镀铬液压杆 + 锁紧环
    const mUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.44, 16), mats.strutSilver);
    mUpper.position.y = -0.24;
    const mCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.048, 16), mats.darkMetal);
    mCollar.position.y = -0.45;
    const mOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.30, 16), mats.chrome);
    mOleo.position.y = -0.58;
    // 防扭剪刀臂
    const mScTop = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.020, 0.14), mats.strutSilver);
    mScTop.position.set(0, -0.50, -0.07);
    mScTop.rotation.x = -0.55;
    const mScBot = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.020, 0.14), mats.strutSilver);
    mScBot.position.set(0, -0.60, -0.07);
    mScBot.rotation.x = 0.55;
    // 侧向斜撑连杆
    const mBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 12), mats.strutSilver);
    mBrace.position.set(-side * 0.16, -0.28, -0.04);
    mBrace.rotation.z = side * 0.54;
    // 轮轴短节
    const mAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.26, 14), mats.chrome);
    mAxle.rotation.z = Math.PI * 0.5;
    mAxle.position.set(side * 0.06, mAxleY, 0);
    mg.add(mUpper, mCollar, mOleo, mScTop, mScBot, mBrace, mAxle);

    const mainWheel = createDetailedAircraftWheel(0.265, 0.175, mats.tire, mats.cylFin, mats.darkMetal);
    mainWheel.position.set(side * 0.11, mAxleY, 0);
    mg.add(mainWheel);
    model.add(mg);
  }

  return {
    root,
    props,
    propDiscs,
    envMap,
    groundLocalY: GROUND_Y,
    wheelContacts: [
      { x: 0, z: -2.06, size: 0.86 },        // 旋转 PI 后对应前轮世界局部坐标
      { x: -1.59, z: 0.06, size: 1.02 },     // 左主轮
      { x:  1.59, z: 0.06, size: 1.02 },     // 右主轮
    ],
  };
}
