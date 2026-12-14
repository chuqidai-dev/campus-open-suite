import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航学院路校区 · 全校统一细化低模自行车 & 校园电动车资产库（v15.2）
 *
 * 设计目标：
 * 1. 全地图 100% 统一画风与真实 1:1 比例（标准 26 寸校园通勤/共享单车：长 1.61m、轴距 1.00m、车把高 1.01m；
 * 校园电动助力车：长 1.54m、厚胎稳重踏板造型），车轮底精确落于 y = 0.000m 绝不悬空或陷地；
 * 2. 纯代码低面细化结构（零外部贴图、零重复显存分配）：
 * - 自行车：真实圆管菱形/低跨车架、前叉、后上下叉、曲柄牙盘与脚踏、链条护罩、轮辋+双轮 8 根交叉辐条+花鼓、
 * 前后弧形挡泥板、镂空五面立体前车篮（非实心砖块）、后货架、流线车座、微后掠车把与橡胶握把、
 * 单侧脚撑（带自然微倾停放感）、前车灯、后红色反光尾灯与车铃；
 * - 电动车：宽胎合金轮毂、平踏板电池仓、前挡风护板、流线车尾壳、加长软座垫、双后视镜、后扶手架、前大灯与红尾灯；
 * 3. 极致 60FPS 批处理性能：模块级单次构建并缓存合并 BufferGeometry，任意片区无论 2 辆还是 250 辆单车，
 * 整批仅占 4 次 InstancedMesh DrawCall（含电动车最多 8 次），按辆支持 instanceColor 独立涂装
 *
 * 约定坐标系：本地 +Z 为车头朝向（前轮/车篮/前大灯在 +Z），+Y 向上，y = 0 为轮胎接地点。
*/

export const CAMPUS_BIKE_PALETTE = [
  0xf4be1a, // 美团小黄车
  0x248ce0, // 哈啰晴空蓝
  0x24b8a6, // 青桔薄荷青
  0xe6ebf0, // 校园素白通勤车
  0x434c57, // 炭灰山地/通勤车
  0xd44b3c, // 复古砖红单车
  0x599f68, // 松绿通勤单车
];

export const CAMPUS_SCOOTER_PALETTE = [
  0xeef1f5, // 珍珠白电车
  0x353c45, // 曜石黑灰电车
  0x4a80b6, // 雾霾蓝电车
  0xd85244, // 复古红电车
  0xe9c242, // 暖黄电车
  0x6aa597, // 豆绿电车
];

// 沙河独有「电动滑板车」科技感专属配色板（仅在沙河校区投放）
export const CAMPUS_KICKSCOOTER_PALETTE = [
  0x28303a, // 极夜碳黑（配亮红/青细节）
  0x2c82c9, // 北航星空蓝
  0xe4e9ef, // 极简科技银白
  0x27b5a5, // 清爽薄荷青
  0xe86c32, // 沙河活力橙
  0x5a6572, // 航空钛灰
];

const UP = new THREE.Vector3(0, 1, 0);
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale1 = new THREE.Vector3(1, 1, 1);

function pushGeo(list, geo, colorHex = null) {
  if (colorHex !== null) geo.userData._col = colorHex;
  list.push(geo);
}

function addTube(list, p0, p1, rBot, rTop = rBot, segs = 3, colorHex = null) {
  _v0.set(p0[0], p0[1], p0[2]);
  _v1.set(p1[0], p1[1], p1[2]);
  _dir.subVectors(_v1, _v0);
  const len = _dir.length();
  if (len < 1e-5) return;
  const s = Math.max(3, Math.min(segs, 4));
  const g = new THREE.CylinderGeometry(rTop, rBot, len, s, 1, true);
  _dir.divideScalar(len);
  _quat.setFromUnitVectors(UP, _dir);
  _mid.addVectors(_v0, _v1).multiplyScalar(0.5);
  _mat4.compose(_mid, _quat, _scale1);
  g.applyMatrix4(_mat4);
  pushGeo(list, g, colorHex);
}

function addBox(list, cx, cy, cz, sx, sy, sz, rx = 0, ry = 0, rz = 0, colorHex = null) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  pushGeo(list, g, colorHex);
}

function addCyl(list, cx, cy, cz, rTop, rBot, h, segs = 5, rx = 0, ry = 0, rz = 0, colorHex = null) {
  const s = Math.max(4, Math.min(segs, 5));
  const g = new THREE.CylinderGeometry(rTop, rBot, h, s);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  pushGeo(list, g, colorHex);
}

function addWheelTorus(list, yCenter, zCenter, R, rTube, radialSegs, tubularSegs, colorHex = null) {
  const g = new THREE.TorusGeometry(R, rTube, Math.min(radialSegs, 3), Math.min(tubularSegs, 8));
  g.rotateY(Math.PI * 0.5);
  g.translate(0, yCenter, zCenter);
  pushGeo(list, g, colorHex);
}

/**
 * 沿 YZ 平面围绕车轮中心的弧形挡泥板：
 * startAng = 0 对应 -Z（车轮正后方），PI/2 对应 +Y（车轮正上方），PI 对应 +Z（车轮正前方）
*/
function addFenderArc(list, yCenter, zCenter, R, rTube, startAng, arcLen, widthScale = 1.25, colorHex = null) {
  const g = new THREE.TorusGeometry(R, rTube, 3, 4, arcLen);
  g.rotateZ(startAng);
  g.rotateY(Math.PI * 0.5);
  g.scale(widthScale, 1, 1);
  g.translate(0, yCenter, zCenter);
  pushGeo(list, g, colorHex);
}

function mergeGeoList(geos, withVertexColors = false) {
  const nonIdx = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (withVertexColors) g.userData._col = src.userData._col ?? 0xffffff;
    if (g !== src) src.dispose();
    return g;
  });

  let totalVerts = 0;
  for (const g of nonIdx) totalVerts += g.attributes.position.count;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = withVertexColors ? new Float32Array(totalVerts * 3) : null;
  const cTmp = new THREE.Color();

  let offset = 0;
  for (const g of nonIdx) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const cnt = pos.count;
    positions.set(pos.array, offset * 3);
    normals.set(norm.array, offset * 3);
    if (withVertexColors) {
      cTmp.setHex(g.userData._col);
      for (let i = 0; i < cnt; i++) {
        const j = (offset + i) * 3;
        colors[j] = cTmp.r;
        colors[j + 1] = cTmp.g;
        colors[j + 2] = cTmp.b;
      }
    }
    offset += cnt;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (withVertexColors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

// ==================================================
// 1. 统一细化低模自行车模板（y=0 轮胎接地，+Z 车头朝向）
// ==================================================
function buildDetailedBikeGeos(splitMoving = false) {
  const dark = [];
  const frame = [];
  const silver = [];
  const accent = [];
  const wheelParts = splitMoving ? [] : null;
  const crankParts = splitMoving ? [] : null;

  const WY = 0.305;   // 26 寸车轮半径 = 0.265 + 0.040 = 0.305m -> 底部精准贴合 y = 0.000m
  const ZF = 0.50;    // 前轮中心 Z
  const ZR = -0.50;   // 后轮中心 Z

  // --- A) 车轮（橡胶外胎 + 交叉细辐条 + 中心花鼓，低面轻盈通透） ---
  if (splitMoving) {
    addWheelTorus(wheelParts, 0, 0, 0.265, 0.040, 3, 8, 0x252a30);
    addCyl(wheelParts, 0, 0, 0, 0.024, 0.024, 0.095, 4, 0, 0, Math.PI * 0.5, 0xcfd6de);
    for (let k = 0; k < 2; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      const dy = Math.sin(a) * 0.224;
      const dz = Math.cos(a) * 0.224;
      addTube(wheelParts, [0, -dy, -dz], [0, dy, dz], 0.006, 0.006, 3, 0xcfd6de);
    }
  } else {
    for (const wz of [ZR, ZF]) {
      addWheelTorus(dark, WY, wz, 0.265, 0.040, 3, 8);      // 橡胶轮胎
      addCyl(silver, 0, WY, wz, 0.024, 0.024, 0.095, 4, 0, 0, Math.PI * 0.5); // 轮毂花鼓
      // 2 根贯穿直径细辐条 = 4 根放射状辐条
      for (let k = 0; k < 2; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const dy = Math.sin(a) * 0.224;
        const dz = Math.cos(a) * 0.224;
        addTube(silver, [0, WY - dy, wz - dz], [0, WY + dy, wz + dz], 0.006, 0.006, 3);
      }
    }
  }

  // --- B) 管状车架（低跨共享/通勤经典几何 + 前叉 + 后上下叉 + 挡泥板 + 镂空前车篮） ---
  const BB = [0, 0.290, -0.075];      // 五通中轴
  const SC = [0, 0.725, -0.200];      // 座管立管接头
  const HTB = [0, 0.610, 0.395];      // 头管下端
  const HTT = [0, 0.785, 0.348];      // 头管上端

  // 五通壳体
  addCyl(frame, BB[0], BB[1], BB[2], 0.028, 0.028, 0.088, 6, 0, 0, Math.PI * 0.5);
  // 主三角圆管：下管 + 优雅微斜上管 + 立管 + 头管
  addTube(frame, BB, [0, 0.635, 0.388], 0.024, 0.023, 6);
  addTube(frame, [0, 0.640, -0.175], [0, 0.748, 0.358], 0.020, 0.020, 6);
  addTube(frame, BB, SC, 0.022, 0.021, 6);
  addTube(frame, HTB, HTT, 0.026, 0.026, 6);

  // 前叉肩 + 双前叉臂
  addBox(frame, 0, 0.602, 0.398, 0.095, 0.032, 0.044, -0.26, 0, 0);
  for (const sx of [-1, 1]) {
    addTube(frame, [sx * 0.038, 0.600, 0.398], [sx * 0.050, WY, ZF], 0.015, 0.012, 5);
    // 后上叉（座管 -> 后轴）与后下叉（五通 -> 后轴）
    addTube(frame, [sx * 0.020, 0.705, -0.194], [sx * 0.052, WY, ZR], 0.012, 0.011, 5);
    addTube(frame, [sx * 0.032, 0.290, -0.075], [sx * 0.052, WY, ZR], 0.013, 0.012, 5);
  }
  // 后马蹄智能锁（校园共享单车标志细节）
  addBox(frame, 0, 0.555, -0.325, 0.125, 0.055, 0.045, 0.42, 0, 0);

  // 前后弧形挡泥板（紧贴轮胎外缘零穿模）
  addFenderArc(frame, WY, ZR, 0.314, 0.021, Math.PI * 0.07, Math.PI * 0.75, 1.35);
  addFenderArc(frame, WY, ZF, 0.314, 0.021, Math.PI * 0.12, Math.PI * 0.56, 1.35);

  // 镂空开放式前车篮（底板 + 四面薄壁 + 顶部加强框 + 双斜撑，俯视真有空腔）
  const BK_Y0 = 0.710;
  const BK_H = 0.195;
  const BK_ZC = 0.505;
  const BK_W = 0.310;
  const BK_D = 0.225;
  const BK_T = 0.016;
  addBox(frame, 0, BK_Y0, BK_ZC, BK_W - 0.02, BK_T, BK_D - 0.02);                                    // 篮底
  addBox(frame, 0, BK_Y0 + BK_H * 0.5, BK_ZC + BK_D * 0.5, BK_W, BK_H, BK_T, 0.08, 0, 0);            // 前壁
  addBox(frame, 0, BK_Y0 + BK_H * 0.5, BK_ZC - BK_D * 0.5, BK_W - 0.02, BK_H, BK_T, -0.06, 0, 0);    // 后壁
  for (const sx of [-1, 1]) {
    addBox(frame, sx * (BK_W * 0.5), BK_Y0 + BK_H * 0.5, BK_ZC, BK_T, BK_H, BK_D, 0, 0, -sx * 0.07); // 左右壁
  }

  // --- C) 金属件（座杆 + 把立 + 微后掠车把 + 牙盘曲柄 + 后货架 + 侧脚撑） ---
  addTube(silver, SC, [0, 0.875, -0.240], 0.015, 0.015, 4);               // 座杆
  addTube(silver, HTT, [0, 0.992, 0.295], 0.017, 0.016, 4);               // 把立
  addTube(silver, [0, 0.985, 0.296], [0, 1.000, 0.342], 0.018, 0.018, 3); // 把立鹅颈
  for (const sx of [-1, 1]) {
    addTube(silver, [0, 1.000, 0.342], [sx * 0.260, 0.998, 0.285], 0.013, 0.012, 3);
    // 黑色橡胶防滑把套
    addTube(dark, [sx * 0.172, 1.002, 0.324], [sx * 0.275, 0.997, 0.278], 0.020, 0.020, 4);
  }

  // 右侧大牙盘 + 左右错位曲柄 + 黑色双脚踏
  if (splitMoving) {
    addCyl(crankParts, 0.052, 0, 0, 0.088, 0.088, 0.014, 5, 0, 0, Math.PI * 0.5, 0xcfd6de);
    addTube(crankParts, [0.056, 0, 0], [0.090, -0.075, 0.090], 0.011, 0.010, 3, 0xcfd6de);
    addTube(crankParts, [-0.056, 0, 0], [-0.090, 0.075, -0.090], 0.011, 0.010, 3, 0xcfd6de);
    addBox(crankParts, 0.118, -0.075, 0.090, 0.076, 0.024, 0.062, 0, 0, 0, 0x252a30);
    addBox(crankParts, -0.118, 0.075, -0.090, 0.076, 0.024, 0.062, 0, 0, 0, 0x252a30);
  } else {
    addCyl(silver, 0.052, 0.290, -0.075, 0.088, 0.088, 0.014, 5, 0, 0, Math.PI * 0.5);
    addTube(silver, [0.056, 0.290, -0.075], [0.090, 0.215, 0.015], 0.011, 0.010, 3);   // 右曲柄（斜前下）
    addTube(silver, [-0.056, 0.290, -0.075], [-0.090, 0.365, -0.165], 0.011, 0.010, 3); // 左曲柄（斜后上）
    addBox(dark, 0.118, 0.215, 0.015, 0.076, 0.024, 0.062);                             // 右脚踏
    addBox(dark, -0.118, 0.365, -0.165, 0.076, 0.024, 0.062);                           // 左脚踏
  }

  // 轻巧管状后货架（精简合并为扁板框架 + 双后撑，保持完整轮廓同时减少 65% 面数）
  const RK_Y = 0.668;
  addBox(silver, 0, RK_Y, -0.48, 0.17, 0.016, 0.40);
  for (const sx of [-1, 1]) {
    addTube(silver, [sx * 0.082, RK_Y, -0.64], [sx * 0.054, WY, ZR], 0.009, 0.009, 3);
  }

  // 左侧斜支脚撑（仅路边停放显示，骑行时自动收起不穿地）
  if (!splitMoving) {
    addTube(silver, [-0.048, 0.295, -0.220], [-0.155, 0.026, -0.245], 0.010, 0.009, 5);
    addBox(dark, -0.158, 0.022, -0.246, 0.030, 0.018, 0.034);
  }

  // --- D) 雕塑感双段人体工学车座 ---
  addBox(dark, 0, 0.896, -0.275, 0.168, 0.054, 0.145, -0.06, 0, 0); // 后宽座垫
  addBox(dark, 0, 0.896, -0.165, 0.076, 0.044, 0.130, 0.04, 0, 0);  // 前窄座鼻

  // --- E) 彩色点睛灯饰（暖白前 LED 灯 + 红尾反光片 + 铜银小车铃） ---
  addCyl(accent, 0, 0.678, 0.608, 0.026, 0.028, 0.034, 7, Math.PI * 0.5, 0, 0, 0xfff6d4); // 暖白前灯
  addBox(accent, 0, 0.658, -0.692, 0.058, 0.032, 0.018, 0, 0, 0, 0xe42626);              // 红尾反光片
  addCyl(accent, 0.132, 1.028, 0.338, 0.018, 0.022, 0.024, 7, 0, 0, 0, 0xe8d080);        // 车把铜铃

  for (const g of dark) if (g.userData._col === undefined) g.userData._col = 0x252a30;
  for (const g of silver) if (g.userData._col === undefined) g.userData._col = 0xcfd6de;
  const out = {
    detail: mergeGeoList([...dark, ...silver, ...accent], true),
    frame: mergeGeoList(frame),
  };
  if (splitMoving) {
    out.wheel = mergeGeoList(wheelParts, true);
    out.crank = mergeGeoList(crankParts, true);
    out.wheelRadius = WY;
    out.zF = ZF;
    out.zR = ZR;
    out.bbY = 0.290;
    out.bbZ = -0.075;
  }
  return out;
}

// ==================================================
// 2. 配套统一细化低模校园电动助力车模板（y=0 接地，+Z 朝向）
// ==================================================
function buildDetailedScooterGeos(splitMoving = false) {
  const dark = [];
  const frame = [];
  const silver = [];
  const accent = [];
  const wheelParts = splitMoving ? [] : null;

  const WY = 0.233;   // 宽胎外径 = 0.175 + 0.058 = 0.233m -> 底部精确贴合 y = 0.000m
  const ZF = 0.50;
  const ZR = -0.50;

  // 宽厚橡胶胎 + 合金实心轮毂 + 双前减震叉
  if (splitMoving) {
    addWheelTorus(wheelParts, 0, 0, 0.175, 0.058, 5, 12, 0x252a30);
    addCyl(wheelParts, 0, 0, 0, 0.125, 0.125, 0.072, 8, 0, 0, Math.PI * 0.5, 0xcfd6de);
  } else {
    for (const wz of [ZR, ZF]) {
      addWheelTorus(dark, WY, wz, 0.175, 0.058, 5, 12);
      addCyl(silver, 0, WY, wz, 0.125, 0.125, 0.072, 8, 0, 0, Math.PI * 0.5);
    }
  }
  for (const sx of [-1, 1]) {
    addTube(silver, [sx * 0.072, 0.56, 0.40], [sx * 0.072, WY, ZF], 0.018, 0.016, 5);
  }

  // 平踏板底盘 + 电池舱 + 前挡泥板 + 流线前后车身外壳
  addBox(dark, 0, 0.255, 0.00, 0.36, 0.06, 0.66);                                    // 防滑脚踏板
  addBox(frame, 0, 0.195, -0.02, 0.34, 0.10, 0.62);                                  // 底部电池仓侧裙
  addFenderArc(frame, WY, ZF, 0.250, 0.038, Math.PI * 0.18, Math.PI * 0.56, 1.55);   // 前宽泥板
  addBox(frame, 0, 0.525, -0.28, 0.38, 0.30, 0.64, -0.05, 0, 0);                     // 后车体主壳
  addBox(frame, 0, 0.555, 0.39, 0.38, 0.52, 0.16, -0.20, 0, 0);                      // 前挡风腿护板
  addBox(frame, 0, 0.905, 0.32, 0.26, 0.16, 0.18, -0.15, 0, 0);                      // 龙头仪表罩
  addBox(dark, 0, 0.955, 0.27, 0.18, 0.05, 0.10, -0.35, 0, 0);                       // 仪表屏

  // 加长舒适黑座垫 + 银色后扶手架
  addBox(dark, 0, 0.725, -0.25, 0.32, 0.12, 0.58, -0.03, 0, 0);
  for (const sx of [-1, 1]) {
    addTube(silver, [sx * 0.14, 0.72, -0.46], [sx * 0.13, 0.78, -0.62], 0.014, 0.014, 5);
  }
  addTube(silver, [-0.13, 0.78, -0.62], [0.13, 0.78, -0.62], 0.014, 0.014, 5);

  // 车把 + 握把 + 双后视镜
  for (const sx of [-1, 1]) {
    addTube(silver, [0, 0.94, 0.31], [sx * 0.26, 0.95, 0.27], 0.015, 0.015, 5);
    addTube(dark, [sx * 0.17, 0.946, 0.286], [sx * 0.29, 0.952, 0.264], 0.023, 0.023, 6);
    addTube(silver, [sx * 0.15, 0.955, 0.31], [sx * 0.23, 1.11, 0.31], 0.008, 0.008, 4);
    addBox(dark, sx * 0.245, 1.125, 0.31, 0.095, 0.058, 0.024, 0, sx * 0.25, 0);
  }

  // 左侧脚撑（仅停放时显示）
  if (!splitMoving) {
    addTube(silver, [-0.14, 0.22, -0.18], [-0.24, 0.022, -0.22], 0.013, 0.012, 5);
  }

  // 前高亮 LED 大灯 + 红色宽尾灯 + 橙色转向灯
  addCyl(accent, 0, 0.76, 0.47, 0.068, 0.068, 0.04, 9, Math.PI * 0.5, 0, 0, 0xfff8de);
  addBox(accent, 0, 0.62, -0.612, 0.20, 0.065, 0.028, 0, 0, 0, 0xe82626);
  for (const sx of [-1, 1]) {
    addBox(accent, sx * 0.135, 0.62, -0.608, 0.045, 0.048, 0.024, 0, 0, 0, 0xf29418);
  }

  for (const g of dark) if (g.userData._col === undefined) g.userData._col = 0x252a30;
  for (const g of silver) if (g.userData._col === undefined) g.userData._col = 0xcfd6de;
  const out = {
    detail: mergeGeoList([...dark, ...silver, ...accent], true),
    frame: mergeGeoList(frame),
  };
  if (splitMoving) {
    out.wheel = mergeGeoList(wheelParts, true);
    out.wheelRadius = WY;
    out.zF = ZF;
    out.zR = ZR;
  }
  return out;
}

// ==================================================
// 2b. 沙河独有「电动滑板车」低模模板（y=0 小胎接地，+Z 车头朝向，站立骑行）
//     真实校园电动滑板车比例：长 1.12m、平把宽 0.48m、把高 1.14m、防滑长底板 y=0.13m、紧凑小轮 R=0.115m
// ==================================================
function buildDetailedKickScooterGeos(splitMoving = false) {
  const dark = [];
  const frame = [];
  const silver = [];
  const accent = [];
  const wheelParts = splitMoving ? [] : null;

  const WY = 0.115;   // 10 寸实心胎半径 = 0.082 + 0.033 = 0.115m -> 底部精准落于 y = 0.000m
  const ZF = 0.43;    // 前轮中心 Z
  const ZR = -0.43;   // 后轮中心 Z

  // 1) 前后紧凑耐磨橡胶胎 + 金属轮毂 + 碟刹环
  if (splitMoving) {
    addWheelTorus(wheelParts, 0, 0, 0.082, 0.033, 4, 10, 0x22272e);
    addCyl(wheelParts, 0, 0, 0, 0.056, 0.056, 0.052, 6, 0, 0, Math.PI * 0.5, 0xd4dce4);
  } else {
    for (const wz of [ZR, ZF]) {
      addWheelTorus(dark, WY, wz, 0.082, 0.033, 4, 10);
      addCyl(silver, 0, WY, wz, 0.056, 0.056, 0.052, 6, 0, 0, Math.PI * 0.5);
    }
  }

  // 2) 宽厚防滑长底板 + 底部一体化电池盒 + 两侧亮青科技饰边条
  addBox(dark,   0, 0.134, -0.02, 0.188, 0.022, 0.64);                        // 顶面防滑磨砂踏板垫（站脚基准 y≈0.145）
  addBox(frame,  0, 0.104, -0.02, 0.194, 0.044, 0.66);                        // 主体铝合金电池底盘（支持按车独立上色）
  for (const sx of [-1, 1]) {
    addBox(accent, sx * 0.100, 0.108, -0.02, 0.010, 0.016, 0.54, 0, 0, 0, 0x2de0d0); // 侧边青色科技反光灯带
  }

  // 3) 后弧形刹车挡泥板 + 后轮双叉 + 醒目红色刹车尾灯
  addFenderArc(frame, WY, ZR, 0.132, 0.022, Math.PI * 0.06, Math.PI * 0.68, 1.45);
  for (const sx of [-1, 1]) {
    addTube(dark, [sx * 0.056, 0.108, -0.30], [sx * 0.042, WY, ZR], 0.014, 0.012, 4);
  }
  addBox(accent, 0, 0.192, -0.548, 0.056, 0.026, 0.022, 0.25, 0, 0, 0xf22e2e);

  // 4) 前斜颈 + 双臂减震前叉 + 前泥板 + 金属折叠锁扣 + 细挺斜向主立管
  addTube(frame, [0, 0.115, 0.28], [0, 0.285, 0.38], 0.026, 0.024, 5);        // 前鹅颈连接梁
  for (const sx of [-1, 1]) {
    addTube(silver, [sx * 0.042, 0.265, 0.39], [sx * 0.042, WY, ZF], 0.014, 0.012, 4);
  }
  addFenderArc(dark, WY, ZF, 0.130, 0.018, Math.PI * 0.25, Math.PI * 0.56, 1.35);
  addCyl(silver, 0, 0.325, 0.372, 0.032, 0.032, 0.065, 6, -0.14, 0, 0);        // 金属快拆折叠锁扣
  addTube(frame, [0, 0.31, 0.375], [0, 1.135, 0.255], 0.022, 0.020, 6);       // 优雅微后倾立杆（高 1.135m）

  // 5) 顶置数码仪表头 + 高亮 LED 圆形前大灯 + 宽 T 字平把 + 橡胶握把 + 刹车拨片
  addBox(dark, 0, 1.148, 0.268, 0.078, 0.046, 0.118, -0.14, 0, 0);            // 龙头中控数码仪表盒
  addBox(accent, 0, 1.174, 0.260, 0.048, 0.008, 0.066, -0.14, 0, 0, 0x38d8ff);// 蓝青数显速度屏
  addCyl(accent, 0, 1.135, 0.332, 0.024, 0.024, 0.026, 8, Math.PI * 0.5, 0, 0, 0xfff8dc); // 前高亮 LED 大灯
  addTube(silver, [-0.24, 1.135, 0.250], [0.24, 1.135, 0.250], 0.013, 0.013, 5); // T 字横把
  for (const sx of [-1, 1]) {
    addTube(dark, [sx * 0.135, 1.135, 0.250], [sx * 0.252, 1.135, 0.246], 0.020, 0.020, 6); // 两侧防滑橡胶握把
  }
  addTube(silver, [-0.14, 1.122, 0.278], [-0.21, 1.115, 0.286], 0.006, 0.006, 4); // 左刹车拨片
  addBox(accent, 0.145, 1.150, 0.236, 0.026, 0.018, 0.024, 0, 0, 0, 0xf25238);    // 右拇指加速拨片（橙红点缀）

  // 6) 停放态左侧细脚撑
  if (!splitMoving) {
    addTube(silver, [-0.095, 0.105, -0.18], [-0.165, 0.012, -0.20], 0.009, 0.008, 4);
  }

  for (const g of dark) if (g.userData._col === undefined) g.userData._col = 0x242a32;
  for (const g of silver) if (g.userData._col === undefined) g.userData._col = 0xd2dae2;
  const out = {
    detail: mergeGeoList([...dark, ...silver, ...accent], true),
    frame: mergeGeoList(frame),
  };
  if (splitMoving) {
    out.wheel = mergeGeoList(wheelParts, true);
    out.wheelRadius = WY;
    out.zF = ZF;
    out.zR = ZR;
  }
  return out;
}

// ==================================================
// 3. 模块级共享几何与材质缓存（全校零重复分配，每批仅 2 次 InstancedMesh DrawCall）
// ==================================================
let _cache = null;
const _rideFrameMats = new Map();
let _shadowGeo = null;
let _shadowMat = null;

function getSharedBikeAssets() {
  if (_cache) return _cache;
  const matDetail = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0.24 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.26 });
  // 骑行中的独立车体材质禁用雪层（已拍雪上车），停放车列保留冬雪覆盖
  const matRideDetail = matDetail.clone();
  // 标记为小型载具（自行车/电瓶车/电动滑板车）描边类别，且不并入通用建筑顶点色合批，确保后处理绘制利落简洁的 1px 外轮廓描边
  matDetail.userData._pxOutlineClass = 'bike';
  matDetail.userData._noVColBake = true;
  matFrame.userData._pxOutlineClass = 'bike';
  matFrame.userData._noVColBake = true;
  matRideDetail.userData._pxOutlineClass = 'bike';
  matRideDetail.userData._noVColBake = true;
  matRideDetail.userData.noSnow = true;
  _cache = {
    bike: buildDetailedBikeGeos(false),
    scooter: buildDetailedScooterGeos(false),
    kickScooter: buildDetailedKickScooterGeos(false),
    rideBike: null,
    rideScooter: null,
    rideKickScooter: null,
    mats: {
      detail: matDetail,
      rideDetail: matRideDetail,
      frame: matFrame,
    },
  };
  return _cache;
}

function getRideFrameMaterial(colorHex) {
  const hex = (Number(colorHex) >>> 0) & 0xffffff;
  let mat = _rideFrameMats.get(hex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.42,
      metalness: 0.26,
    });
    mat.userData._pxOutlineClass = 'bike';
    mat.userData._noVColBake = true;
    mat.userData.noSnow = true;
    _rideFrameMats.set(hex, mat);
  }
  return mat;
}

function getRideShadowAssets() {
  if (!_shadowGeo) {
    _shadowGeo = new THREE.CircleGeometry(0.24, 12);
    _shadowGeo.rotateX(-Math.PI / 2);
    _shadowGeo.scale(1.0, 1.0, 2.75);
  }
  if (!_shadowMat) {
    _shadowMat = new THREE.MeshBasicMaterial({
      color: 0x162230,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    _shadowMat.userData.isPlanarShadow = true;
    _shadowMat.userData._noPixelShade = true;
  }
  return { geo: _shadowGeo, mat: _shadowMat };
}

// ==================================================
// 4. 全校可骑行路边单车 / 电动车注册表与显隐控制
// ==================================================
const BIKE_GRID_CELL = 16;
const _rawBikeRecs = [];
const _activeBikeRecs = [];
const _bikeGrid = new Map();
const _returningBikes = new Map();
let _bikeRingGeo = null;
const _bikeRingPool = [];
const _bikeAnimPosD = new THREE.Vector3();
const _bikeAnimQuatD = new THREE.Quaternion();
const _bikeAnimScaleD = new THREE.Vector3();
const _bikeAnimPosF = new THREE.Vector3();
const _bikeAnimQuatF = new THREE.Quaternion();
const _bikeAnimScaleF = new THREE.Vector3();

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _tmpMat4 = new THREE.Matrix4();
const _tmpMat4B = new THREE.Matrix4();
const _worldMat4 = new THREE.Matrix4();
const _invWorld4 = new THREE.Matrix4();
const _hiddenWorld4 = new THREE.Matrix4();
const _hiddenLocal4 = new THREE.Matrix4();
const _wPos = new THREE.Vector3();
const _wQuat = new THREE.Quaternion();
const _wScale = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _hPos = new THREE.Vector3();
const _hScale = new THREE.Vector3(0.0001, 0.0001, 0.0001);

function acquireBikeSettleRing(scene) {
  if (!scene) return null;
  if (!_bikeRingGeo) {
    _bikeRingGeo = new THREE.RingGeometry(0.76, 1.0, 20);
    _bikeRingGeo.rotateX(-Math.PI * 0.5);
  }
  for (let i = 0; i < _bikeRingPool.length; i++) {
    const r = _bikeRingPool[i];
    if (!r.userData._busy) {
      r.userData._busy = true;
      r.visible = true;
      if (r.parent !== scene) scene.add(r);
      return r;
    }
  }
  const mat = new THREE.MeshBasicMaterial({
    color: 0xd6dfe8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  mat.userData._noPixelShade = true;
  const mesh = new THREE.Mesh(_bikeRingGeo, mat);
  mesh.renderOrder = -1;
  mesh.userData.noBuildingFade = true;
  mesh.userData._busy = true;
  scene.add(mesh);
  _bikeRingPool.push(mesh);
  return mesh;
}

function releaseBikeSettleRing(ring) {
  if (!ring) return;
  ring.visible = false;
  ring.userData._busy = false;
  if (ring.material) ring.material.opacity = 0;
}

function applyBikeReturnFrame(st, u) {
  const rec = st.rec;
  const ease = 1 - Math.pow(1 - u, 3);
  const settle = Math.sin(u * Math.PI) * (1 - u) * 0.045;
  const sXZ = 0.72 + 0.28 * ease - settle * 0.35;
  const sY = 0.26 + 0.74 * ease + settle;
  const liftY = (1 - ease) * (1 - ease) * 0.10;

  _bikeAnimPosD.copy(st.posD);
  _bikeAnimPosD.y += liftY;
  _bikeAnimScaleD.set(st.scaleD.x * sXZ, st.scaleD.y * sY, st.scaleD.z * sXZ);
  _tmpMat4.compose(_bikeAnimPosD, st.quatD, _bikeAnimScaleD);
  rec.detailMesh.setMatrixAt(rec.detailIdx, _tmpMat4);
  rec.detailMesh.instanceMatrix.needsUpdate = true;

  if (st.sameFrame) {
    rec.frameMesh.setMatrixAt(rec.frameIdx, _tmpMat4);
  } else {
    _bikeAnimPosF.copy(st.posF);
    _bikeAnimPosF.y += liftY;
    _bikeAnimScaleF.set(st.scaleF.x * sXZ, st.scaleF.y * sY, st.scaleF.z * sXZ);
    _tmpMat4B.compose(_bikeAnimPosF, st.quatF, _bikeAnimScaleF);
    rec.frameMesh.setMatrixAt(rec.frameIdx, _tmpMat4B);
  }
  rec.frameMesh.instanceMatrix.needsUpdate = true;
}

export function resetCampusBikeRegistry() {
  _rawBikeRecs.length = 0;
  _activeBikeRecs.length = 0;
  _bikeGrid.clear();
  for (const st of _returningBikes.values()) releaseBikeSettleRing(st.ring);
  _returningBikes.clear();
}

export function finalizeCampusBikeRegistry(roots = []) {
  _activeBikeRecs.length = 0;
  _bikeGrid.clear();

  const validRoots = [];
  if (Array.isArray(roots)) {
    for (const r of roots) {
      if (r && r.updateMatrixWorld) {
        r.updateMatrixWorld(true);
        validRoots.push(r);
      }
    }
  } else if (roots && roots.updateMatrixWorld) {
    roots.updateMatrixWorld(true);
    validRoots.push(roots);
  }
  const rootSet = new Set(validRoots);

  const isAttached = (obj) => {
    if (!obj || !obj.parent) return false;
    if (rootSet.size === 0) return true;
    let cur = obj;
    while (cur) {
      if (rootSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  for (const rec of _rawBikeRecs) {
    if (!isAttached(rec.detailMesh) || !isAttached(rec.frameMesh)) {
      rec.valid = false;
      continue;
    }
    rec.detailMesh.getMatrixAt(rec.detailIdx, _tmpMat4);
    rec.frameMesh.getMatrixAt(rec.frameIdx, _tmpMat4B);
    rec.origDetailMatrix = new Float32Array(_tmpMat4.elements);
    rec.origFrameMatrix = new Float32Array(_tmpMat4B.elements);

    _worldMat4.multiplyMatrices(rec.detailMesh.matrixWorld, _tmpMat4);
    _worldMat4.decompose(_wPos, _wQuat, _wScale);
    rec.x = _wPos.x;
    rec.y = _wPos.y;
    rec.z = _wPos.z;
    _fwd.set(0, 0, 1).applyQuaternion(_wQuat);
    rec.worldYaw = Math.atan2(_fwd.x, _fwd.z);
    rec.worldScale = (_wScale.x + _wScale.y + _wScale.z) / 3;

    _hPos.set(rec.x, -220, rec.z);
    _hiddenWorld4.compose(_hPos, _wQuat, _hScale);

    _invWorld4.copy(rec.detailMesh.matrixWorld).invert();
    _hiddenLocal4.multiplyMatrices(_invWorld4, _hiddenWorld4);
    rec.hiddenDetailMatrix = new Float32Array(_hiddenLocal4.elements);

    if (rec.frameMesh.matrixWorld === rec.detailMesh.matrixWorld) {
      rec.hiddenFrameMatrix = rec.hiddenDetailMatrix;
    } else {
      _invWorld4.copy(rec.frameMesh.matrixWorld).invert();
      _hiddenLocal4.multiplyMatrices(_invWorld4, _hiddenWorld4);
      rec.hiddenFrameMatrix = new Float32Array(_hiddenLocal4.elements);
    }

    rec.hidden = false;
    rec.valid = true;
    _activeBikeRecs.push(rec);

    const cx = Math.floor(rec.x / BIKE_GRID_CELL);
    const cz = Math.floor(rec.z / BIKE_GRID_CELL);
    const key = `${cx},${cz}`;
    let cell = _bikeGrid.get(key);
    if (!cell) {
      cell = [];
      _bikeGrid.set(key, cell);
    }
    cell.push(rec);
  }
  return _activeBikeRecs.length;
}

export function findNearestAvailableBike(x, y, z, maxRadius = 2.4) {
  if (_activeBikeRecs.length === 0) return null;
  const r2 = maxRadius * maxRadius;
  const span = Math.max(1, Math.ceil(maxRadius / BIKE_GRID_CELL));
  const cx = Math.floor(x / BIKE_GRID_CELL);
  const cz = Math.floor(z / BIKE_GRID_CELL);
  let best = null;
  let bestD2 = r2;

  for (let dx = -span; dx <= span; dx++) {
    for (let dz = -span; dz <= span; dz++) {
      const cell = _bikeGrid.get(`${cx + dx},${cz + dz}`);
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const rec = cell[i];
        if (!rec.valid || rec.hidden) continue;
        if (Math.abs(rec.y - y) > 2.2) continue;
        const px = rec.x - x;
        const pz = rec.z - z;
        const d2 = px * px + pz * pz;
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = rec;
        }
      }
    }
  }
  return best;
}

export function setParkedBikeHidden(rec, hidden, opts = null) {
  if (!rec || !rec.valid || !rec.detailMesh || !rec.frameMesh || !rec.origDetailMatrix || !rec.origFrameMatrix) {
    return false;
  }
  const want = !!hidden;
  if (rec.hidden === want) return false;
  const dArr = want ? rec.hiddenDetailMatrix : rec.origDetailMatrix;
  const fArr = want ? rec.hiddenFrameMatrix : rec.origFrameMatrix;
  if (!dArr || !fArr) return false;

  const existingAnim = _returningBikes.get(rec);
  if (existingAnim) {
    releaseBikeSettleRing(existingAnim.ring);
    _returningBikes.delete(rec);
  }

  if (!want && opts?.animate !== false) {
    _tmpMat4.fromArray(rec.origDetailMatrix);
    const posD = new THREE.Vector3();
    const quatD = new THREE.Quaternion();
    const scaleD = new THREE.Vector3();
    _tmpMat4.decompose(posD, quatD, scaleD);

    let sameFrame = true;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(rec.origDetailMatrix[i] - rec.origFrameMatrix[i]) > 1e-6) {
        sameFrame = false;
        break;
      }
    }
    let posF = posD;
    let quatF = quatD;
    let scaleF = scaleD;
    if (!sameFrame) {
      _tmpMat4B.fromArray(rec.origFrameMatrix);
      posF = new THREE.Vector3();
      quatF = new THREE.Quaternion();
      scaleF = new THREE.Vector3();
      _tmpMat4B.decompose(posF, quatF, scaleF);
    }

    const st = {
      rec,
      t: 0,
      dur: 0.36,
      posD,
      quatD,
      scaleD,
      posF,
      quatF,
      scaleF,
      sameFrame,
      ring: null,
    };
    _returningBikes.set(rec, st);
    applyBikeReturnFrame(st, 0);
    rec.hidden = false;
    return true;
  }

  _tmpMat4.fromArray(dArr);
  rec.detailMesh.setMatrixAt(rec.detailIdx, _tmpMat4);
  rec.detailMesh.instanceMatrix.needsUpdate = true;

  _tmpMat4B.fromArray(fArr);
  rec.frameMesh.setMatrixAt(rec.frameIdx, _tmpMat4B);
  rec.frameMesh.instanceMatrix.needsUpdate = true;

  rec.hidden = want;
  return true;
}

export function updateCampusBikeRespawns(dt, scene = null) {
  if (_returningBikes.size === 0) return;
  const step = Math.min(0.08, Math.max(0, dt || 0));
  for (const [rec, st] of _returningBikes.entries()) {
    st.t += step;
    if (!st.ring && scene) {
      st.ring = acquireBikeSettleRing(scene);
      if (st.ring) {
        st.ring.position.set(rec.x, rec.y + 0.024, rec.z);
        st.ring.rotation.set(0, rec.worldYaw || 0, 0);
      }
    }
    const u = Math.min(1, st.t / st.dur);
    if (u >= 1) {
      _tmpMat4.fromArray(rec.origDetailMatrix);
      rec.detailMesh.setMatrixAt(rec.detailIdx, _tmpMat4);
      rec.detailMesh.instanceMatrix.needsUpdate = true;
      _tmpMat4B.fromArray(rec.origFrameMatrix);
      rec.frameMesh.setMatrixAt(rec.frameIdx, _tmpMat4B);
      rec.frameMesh.instanceMatrix.needsUpdate = true;
      releaseBikeSettleRing(st.ring);
      _returningBikes.delete(rec);
    } else {
      applyBikeReturnFrame(st, u);
      if (st.ring) {
        const sc = 0.82 + 0.32 * (1 - Math.pow(1 - u, 2));
        const rx = (rec.isScooter ? 0.56 : 0.48) * (rec.worldScale || 1) * sc;
        const rz = (rec.isScooter ? 0.96 : 1.02) * (rec.worldScale || 1) * sc;
        st.ring.scale.set(rx, 1, rz);
        st.ring.material.opacity = 0.21 * (1 - u) * Math.min(1, u * 5);
      }
    }
  }
}

export function getCampusBikeStats() {
  let bikes = 0;
  let scooters = 0;
  let kickScooters = 0;
  let hiddenCount = 0;
  for (const r of _activeBikeRecs) {
    if (r.isKickScooter) kickScooters++;
    else if (r.isScooter) scooters++;
    else bikes++;
    if (r.hidden) hiddenCount++;
  }
  return {
    rawCount: _rawBikeRecs.length,
    activeCount: _activeBikeRecs.length,
    bikes,
    scooters,
    kickScooters,
    hiddenCount,
  };
}

let _policeScooterAssets = null;
function getPoliceScooterAssets() {
  if (_policeScooterAssets) return _policeScooterAssets;
  const mkMat = (hex, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: extra.roughness ?? 0.42,
      metalness: extra.metalness ?? 0.25,
      ...(extra.emissive !== undefined ? { emissive: extra.emissive, emissiveIntensity: extra.emissiveIntensity ?? 0.9 } : {}),
    });
    m.userData._pxOutlineClass = 'bike';
    m.userData._noVColBake = true;
    if (extra.noPixelShade) m.userData.noPixelShade = true;
    return m;
  };
  let badgeTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0f3376';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#ffd248';
    ctx.fillRect(0, 0, 128, 8);
    ctx.fillRect(0, 56, 128, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('执法 · 巡逻', 64, 33);
    badgeTex = new THREE.CanvasTexture(cv);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
  }
  const matBadge = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(badgeTex ? { map: badgeTex } : { color: 0x11367a }),
    roughness: 0.45,
    metalness: 0.15,
  });
  matBadge.userData._pxOutlineClass = 'bike';
  matBadge.userData._noVColBake = true;

  _policeScooterAssets = {
    matNavy: mkMat(0x11367a, { roughness: 0.40, metalness: 0.28 }),
    matWhite: mkMat(0xf5f8fc, { roughness: 0.36, metalness: 0.22 }),
    matGold: mkMat(0xffcf40, { roughness: 0.35, metalness: 0.35 }),
    matChrome: mkMat(0xdce4ee, { roughness: 0.28, metalness: 0.72 }),
    matBadge,
    frontShieldGeo: new THREE.BoxGeometry(0.32, 0.22, 0.025),
    frontStripeGeo: new THREE.BoxGeometry(0.35, 0.042, 0.028),
    sideStripeNavyGeo: new THREE.BoxGeometry(0.018, 0.13, 0.56),
    sideStripeGoldGeo: new THREE.BoxGeometry(0.020, 0.032, 0.58),
    boxBaseGeo: new THREE.BoxGeometry(0.30, 0.12, 0.24),
    boxLidGeo: new THREE.BoxGeometry(0.31, 0.10, 0.25),
    boxBandGeo: new THREE.BoxGeometry(0.32, 0.028, 0.26),
    barMidGeo: new THREE.BoxGeometry(0.08, 0.055, 0.055),
    barPodGeo: new THREE.BoxGeometry(0.095, 0.058, 0.058),
    mastPoleGeo: new THREE.CylinderGeometry(0.012, 0.015, 0.62, 6),
    mastBeaconGeo: new THREE.CylinderGeometry(0.042, 0.046, 0.095, 8),
  };
  return _policeScooterAssets;
}

function createPoliceScooterKit() {
  const A = getPoliceScooterAssets();
  const kit = new THREE.Group();
  kit.name = 'Scooter_PoliceLivery';
  kit.userData.noBuildingFade = true;

  const mkM = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.noBuildingFade = true;
    kit.add(m);
    return m;
  };

  // 前护板警蓝徽标 + 金色反光横条
  mkM(A.frontShieldGeo, A.matBadge, 0, 0.57, 0.478, -0.20, 0, 0);
  mkM(A.frontStripeGeo, A.matGold, 0, 0.42, 0.452, -0.20, 0, 0);

  // 左右后侧裙深警蓝警车涂装 + 金色反光腰线
  for (const sx of [-1, 1]) {
    mkM(A.sideStripeNavyGeo, A.matNavy, sx * 0.194, 0.525, -0.28, -0.05, 0, 0);
    mkM(A.sideStripeGoldGeo, A.matGold, sx * 0.197, 0.605, -0.28, -0.05, 0, 0);
  }

  // 尾部警用执勤箱（警蓝底 + 警白盖 + 金色反光条）
  mkM(A.boxBaseGeo, A.matNavy, 0, 0.84, -0.66);
  mkM(A.boxLidGeo, A.matWhite, 0, 0.94, -0.66);
  mkM(A.boxBandGeo, A.matGold, 0, 0.895, -0.66);

  // 独立红蓝爆闪灯材质（每辆执法车独立闪烁相位）
  const matRedStrobe = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: 0xff1e2d,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  matRedStrobe.userData.noPixelShade = true;
  matRedStrobe.userData._noVColBake = true;
  const matBlueStrobe = new THREE.MeshStandardMaterial({
    color: 0x2288ff,
    emissive: 0x1678ff,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  matBlueStrobe.userData.noPixelShade = true;
  matBlueStrobe.userData._noVColBake = true;

  // 龙头前部红蓝双色警灯条
  mkM(A.barMidGeo, A.matWhite, 0, 1.005, 0.355);
  mkM(A.barPodGeo, matRedStrobe, -0.088, 1.005, 0.355);
  mkM(A.barPodGeo, matBlueStrobe, 0.088, 1.005, 0.355);

  // 尾部不锈钢伸缩警灯杆 + 顶置爆闪红蓝警灯
  mkM(A.mastPoleGeo, A.matChrome, -0.12, 1.12, -0.76);
  mkM(A.mastBeaconGeo, matRedStrobe, -0.12, 1.47, -0.76);
  mkM(A.mastBeaconGeo, matBlueStrobe, -0.12, 1.385, -0.76);

  kit.userData.updateStrobe = (tSec) => {
    const phase = Math.floor((Number(tSec) || 0) * 7.5) % 2;
    matRedStrobe.emissiveIntensity = phase === 0 ? 1.85 : 0.16;
    matBlueStrobe.emissiveIntensity = phase === 1 ? 1.85 : 0.16;
  };
  return kit;
}

/**
 * 构建用于玩家/联机角色真实骑乘的独立单车/电动车/沙河电动滑板车实例（支持车轮转动、曲柄脚踏同步、转向倾角、校园卫士警用摩托执法涂装与零额外几何分配）
 */
export function createRideableVehicleMesh({ isScooter = false, isKickScooter = false, colorHex = null, scale = 1.0, policeLivery = false } = {}) {
  const assets = getSharedBikeAssets();
  const useKick = !!isKickScooter;
  const useScooter = !useKick && !!isScooter;
  if (useKick && !assets.rideKickScooter) {
    assets.rideKickScooter = buildDetailedKickScooterGeos(true);
  } else if (useScooter && !assets.rideScooter) {
    assets.rideScooter = buildDetailedScooterGeos(true);
  } else if (!useKick && !useScooter && !assets.rideBike) {
    assets.rideBike = buildDetailedBikeGeos(true);
  }

  const rideGeos = useKick ? assets.rideKickScooter : (useScooter ? assets.rideScooter : assets.rideBike);
  const pal = useKick ? CAMPUS_KICKSCOOTER_PALETTE : (useScooter ? CAMPUS_SCOOTER_PALETTE : CAMPUS_BIKE_PALETTE);
  const hex = (colorHex !== null && colorHex !== undefined)
    ? ((Number(colorHex) >>> 0) & 0xffffff)
    : pal[0];

  const group = new THREE.Group();
  group.name = useKick ? 'Rideable_KickScooter' : (useScooter ? 'Rideable_Scooter' : 'Rideable_Bike');
  group.rotation.order = 'YXZ';
  group.scale.setScalar(Number.isFinite(scale) && scale > 0.2 ? scale : 1.0);
  group.userData.noBuildingFade = true;
  group.userData.isRideableVehicle = true;

  const origFrameMat = getRideFrameMaterial(hex);
  const frameMesh = new THREE.Mesh(rideGeos.frame, origFrameMat);
  frameMesh.castShadow = false;
  frameMesh.receiveShadow = true;
  frameMesh.userData.noBuildingFade = true;

  const detailMesh = new THREE.Mesh(rideGeos.detail, assets.mats.rideDetail);
  detailMesh.castShadow = false;
  detailMesh.receiveShadow = true;
  detailMesh.userData.noBuildingFade = true;

  const wheelF = new THREE.Mesh(rideGeos.wheel, assets.mats.rideDetail);
  wheelF.position.set(0, rideGeos.wheelRadius, rideGeos.zF);
  wheelF.castShadow = false;
  wheelF.receiveShadow = true;
  wheelF.userData.noBuildingFade = true;

  const wheelR = new THREE.Mesh(rideGeos.wheel, assets.mats.rideDetail);
  wheelR.position.set(0, rideGeos.wheelRadius, rideGeos.zR);
  wheelR.castShadow = false;
  wheelR.receiveShadow = true;
  wheelR.userData.noBuildingFade = true;

  let crank = null;
  if (!useScooter && !useKick && rideGeos.crank) {
    crank = new THREE.Mesh(rideGeos.crank, assets.mats.rideDetail);
    crank.position.set(0, rideGeos.bbY, rideGeos.bbZ);
    crank.castShadow = false;
    crank.receiveShadow = true;
    crank.userData.noBuildingFade = true;
    group.add(crank);
  }

  const sh = getRideShadowAssets();
  const shadow = new THREE.Mesh(sh.geo, sh.mat);
  shadow.position.set(0, 0.015, 0);
  if (useKick) shadow.scale.set(0.76, 1, 0.72);
  shadow.renderOrder = -1;
  shadow.userData.noBuildingFade = true;

  group.add(frameMesh, detailMesh, wheelF, wheelR, shadow);

  let policeKit = null;
  let isPoliceActive = false;
  const setPoliceLivery = (enabled) => {
    const want = Boolean(enabled && useScooter);
    if (want === isPoliceActive) return;
    isPoliceActive = want;
    if (want) {
      frameMesh.material = getRideFrameMaterial(0xf5f8fc);
      if (!policeKit) {
        policeKit = createPoliceScooterKit();
        group.add(policeKit);
      }
      policeKit.visible = true;
    } else {
      frameMesh.material = origFrameMat;
      if (policeKit) policeKit.visible = false;
    }
  };
  if (policeLivery && useScooter) setPoliceLivery(true);

  const ctrl = {
    group,
    isScooter: useScooter,
    isKickScooter: useKick,
    get policeLivery() { return isPoliceActive; },
    setPoliceLivery,
    colorHex: hex,
    wheelRadius: rideGeos.wheelRadius,
    wheelSpin: 0,
    crankPhase: 0,
    updateStrobe(tSec) {
      if (isPoliceActive && policeKit && policeKit.userData.updateStrobe) {
        policeKit.userData.updateStrobe(tSec);
      }
    },
    updateMotion(forwardDist, crankPhase = null) {
      const ds = Number.isFinite(forwardDist) ? forwardDist : 0;
      if (Math.abs(ds) > 1e-6) {
        this.wheelSpin = (this.wheelSpin + ds / this.wheelRadius) % (Math.PI * 200);
        wheelF.rotation.x = this.wheelSpin;
        wheelR.rotation.x = this.wheelSpin;
      }
      if (crank && crankPhase !== null && Number.isFinite(crankPhase)) {
        this.crankPhase = crankPhase;
        crank.rotation.x = crankPhase;
      }
      if (isPoliceActive && policeKit && policeKit.userData.updateStrobe) {
        const tNow = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
        policeKit.userData.updateStrobe(tNow);
      }
    },
    resetPose() {
      this.wheelSpin = 0;
      this.crankPhase = 0;
      wheelF.rotation.x = 0;
      wheelR.rotation.x = 0;
      if (crank) crank.rotation.x = 0;
      group.rotation.set(0, 0, 0);
    },
  };
  group.userData.vehicleCtrl = ctrl;
  return ctrl;
}

function createInstancedKind(assets, kindGeos, list, _castShadow) {
  const n = list.length;
  const g = new THREE.Group();
  g.userData.noBuildingFade = true;
  const imDetail = new THREE.InstancedMesh(kindGeos.detail, assets.mats.detail, n);
  const imFrame = new THREE.InstancedMesh(kindGeos.frame, assets.mats.frame, n);
  const refs = new Array(n);

  imDetail.castShadow = false;
  imDetail.receiveShadow = true;
  imDetail.userData.noBuildingFade = true;
  imDetail.userData._bikeRefs = refs;
  imFrame.castShadow = false;
  imFrame.receiveShadow = true;
  imFrame.userData.noBuildingFade = true;
  imFrame.userData._bikeRefs = refs;

  for (let i = 0; i < n; i++) {
    const it = list[i];
    const sc = it.scale ?? 1.0;
    const lean = it.lean !== undefined ? it.lean : 0.065;
    _dummy.position.set(it.x, it.y ?? 0, it.z);
    _dummy.rotation.order = 'YXZ';
    _dummy.rotation.set(0, it.yaw ?? 0, lean);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();

    imDetail.setMatrixAt(i, _dummy.matrix);
    imFrame.setMatrixAt(i, _dummy.matrix);

    const pal = it.isKickScooter
      ? CAMPUS_KICKSCOOTER_PALETTE
      : (it.isScooter ? CAMPUS_SCOOTER_PALETTE : CAMPUS_BIKE_PALETTE);
    const hex = it.color !== undefined
      ? it.color
      : pal[Math.abs(it.styleIdx ?? i) % pal.length];
    _col.setHex(hex);
    imFrame.setColorAt(i, _col);

    const rec = {
      id: _rawBikeRecs.length,
      isScooter: !it.isKickScooter && !!it.isScooter,
      isKickScooter: !!it.isKickScooter,
      colorHex: (Number(hex) >>> 0) & 0xffffff,
      scale: sc,
      lean,
      yaw: it.yaw ?? 0,
      detailMesh: imDetail,
      detailIdx: i,
      frameMesh: imFrame,
      frameIdx: i,
      x: it.x,
      y: it.y ?? 0,
      z: it.z,
      worldYaw: it.yaw ?? 0,
      worldScale: sc,
      origDetailMatrix: null,
      origFrameMatrix: null,
      hiddenDetailMatrix: null,
      hiddenFrameMatrix: null,
      hidden: false,
      valid: false,
    };
    refs[i] = rec;
    _rawBikeRecs.push(rec);
  }

  imDetail.instanceMatrix.needsUpdate = true;
  imFrame.instanceMatrix.needsUpdate = true;
  if (imFrame.instanceColor) imFrame.instanceColor.needsUpdate = true;
  imDetail.computeBoundingSphere();
  imFrame.computeBoundingSphere();

  g.add(imDetail, imFrame);
  return g;
}

/**
 * 批量向 parent 添加全校统一细化低模自行车 / 校园电动车（每批 4 次 InstancedMesh DrawCall）
 * @param {THREE.Object3D} parent
 * @param {Array<{ x: number, y?: number, z: number, yaw?: number, color?: number, styleIdx?: number, isScooter?: boolean, lean?: number, scale?: number }>} items
 * @param {{ name?: string, castShadow?: boolean }} [opts]
 * @returns {THREE.Group}
*/
export function addCampusBikesBatch(parent, items, opts = {}) {
  const grp = new THREE.Group();
  grp.name = opts.name || 'Campus_Unified_Bikes';
  grp.userData.noBuildingFade = true;
  if (!items || items.length === 0) {
    if (parent) parent.add(grp);
    return grp;
  }

  const assets = getSharedBikeAssets();
  const castShadow = opts.castShadow !== false;
  const bikes = [];
  const scooters = [];
  const kickScooters = [];
  for (const it of items) {
    if (it.isKickScooter) kickScooters.push(it);
    else if (it.isScooter) scooters.push(it);
    else bikes.push(it);
  }

  if (bikes.length > 0) {
    grp.add(createInstancedKind(assets, assets.bike, bikes, castShadow));
  }
  if (scooters.length > 0) {
    grp.add(createInstancedKind(assets, assets.scooter, scooters, castShadow));
  }
  if (kickScooters.length > 0) {
    grp.add(createInstancedKind(assets, assets.kickScooter, kickScooters, castShadow));
  }

  if (parent) parent.add(grp);
  return grp;
}
