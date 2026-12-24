/**
 * 全站室内高频通用建筑与家具标准组件库 (zones/interior-kit/interior-props.js)
 *
 * 将各楼反复重写的标准件统一参数化：
 * - addFireHydrantSet（合规空操作占位）
 * - addCastRadiator（高校铸铁多片暖气片）
 * - addWaterDispenser（立式桶装饮水机）
 * - addStairRun（双色踏步 + 防滑压条 + 刷丝不锈钢圆管扶手 + 可选夹胶玻璃栏板）
 * - addWorkstationBank（1/2 排连排办公电脑工位组）
 * - addMeetingTableSet（会议桌 + 转椅 + 笔记本/茶杯）
 * - addDormBunkUnit（学生 7 公寓 / 大运村同源上床下桌 + 衣柜 + 爬梯）
 * - addDryWetBathroom（干湿分离独立卫浴：外干台盆镜 + 挡水条磨砂隔断 + 内湿花洒马桶电热水器）
 * - addIndoorPlant（陶盆多层次室内绿植，严格 receiveShadow = false）
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { getInteriorMaterials } from './interior-materials.js';

export function createInteriorPropKit({
  group,
  ox = 0,
  oz = 0,
  floorY = 0.08,
  mats = null,
  pushBox = null,
  pushCyl = null,
  pushIco = null,
  wallSegments = null,
} = {}) {
  const M = mats || getInteriorMaterials();

  const emitBox = pushBox || ((mat, x, y, z, sx, sy, sz, rotY = 0, cast = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });

  const emitCyl = pushCyl || ((mat, x, y, z, r, h, rotX = 0, rotY = 0, rotZ = 0, cast = false) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, rotZ);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });

  const emitIco = pushIco || ((mat, x, y, z, sx, sy, sz, rotY = 0) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = rotY;
    mesh.castShadow = false;
    mesh.receiveShadow = false; // 室内绿植严禁自阴影抖动
    group.add(mesh);
    return mesh;
  });

  const makeLocalToWorld = (u, v, rotY) => {
    const cx = ox + u, cz = oz + v;
    const sinR = Math.sin(rotY), cosR = Math.cos(rotY);
    return {
      cx,
      cz,
      toW: (lx, lz) => [cx + lx * cosR + lz * sinR, cz - lx * sinR + lz * cosR],
    };
  };

  const pushSegCol = (cx, cz, rotY, halfW, halfD) => {
    if (!wallSegments) return;
    const sinR = Math.sin(rotY), cosR = Math.cos(rotY);
    wallSegments.push({
      x0: cx - halfW * cosR, z0: cz + halfW * sinR,
      x1: cx + halfW * cosR, z1: cz - halfW * sinR,
      halfT: halfD,
    });
  };

  const addSwivelChair = (cx, cz, rotY, seatMat = M.chairGray) => {
    const sinR = Math.sin(rotY), cosR = Math.cos(rotY);
    const toW = (lx, lz) => [cx + lx * cosR + lz * sinR, cz - lx * sinR + lz * cosR];
    emitBox(M.darkMetal, cx, floorY + 0.045, cz, 0.44, 0.032, 0.05, rotY);
    emitBox(M.darkMetal, cx, floorY + 0.045, cz, 0.05, 0.032, 0.44, rotY);
    emitCyl(M.steel, cx, floorY + 0.22, cz, 0.022, 0.34);
    emitBox(seatMat, cx, floorY + 0.43, cz, 0.44, 0.065, 0.42, rotY, true);
    const [bx, bz] = toW(0, 0.19);
    emitBox(seatMat, bx, floorY + 0.72, bz, 0.42, 0.46, 0.05, rotY, true);
  };

  /** 消防设施已按合规规范禁用（保留空实现兼容调用） */
  const addFireHydrantSet = () => {};

  /** 铸铁多片暖气片 */
  const addCastRadiator = (u, v, rotY = 0, { width = 1.05, fins = 10 } = {}) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    const step = width / fins;
    for (let i = 0; i < fins; i++) {
      const [fx, fz] = toW(-width * 0.5 + (i + 0.5) * step, 0);
      emitBox(M.radiator, fx, floorY + 0.40, fz, step * 0.56, 0.64, 0.11, rotY);
    }
    for (const py of [0.14, 0.66]) {
      emitBox(M.radiator, cx, floorY + py, cz, width + 0.06, 0.04, 0.05, rotY);
    }
  };

  /** 立式冷热桶装饮水机 */
  const addWaterDispenser = (u, v, rotY = 0) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    emitBox(M.cabinetWhite, cx, floorY + 0.48, cz, 0.36, 0.94, 0.36, rotY, true);
    const [nx, nz] = toW(0, 0.15);
    emitBox(M.darkMetal, nx, floorY + 0.72, nz, 0.24, 0.22, 0.08, rotY);
    const [rx, rz] = toW(-0.05, 0.18); emitBox(M.fireRed, rx, floorY + 0.78, rz, 0.03, 0.04, 0.03, rotY);
    const [bx, bz] = toW(0.05, 0.18); emitBox(M.chairBlue, bx, floorY + 0.78, bz, 0.03, 0.04, 0.03, rotY);
    emitCyl(M.glassClear, cx, floorY + 1.14, cz, 0.135, 0.38);
    pushSegCol(cx, cz, rotY, 0.20, 0.20);
  };

  /** 精确楼梯跑段（双色踏步 + 防滑黑条 + 不锈钢扶手 + 可选透明栏板） */
  const addStairRun = (u0, v0, u1, v1, {
    width = 1.50,
    nSteps = 9,
    hStart = 0.14,
    hEnd = 1.50,
    withGlass = false,
    railSides = [-1, 1],
  } = {}) => {
    const du = u1 - u0, dv = v1 - v0;
    const len = Math.hypot(du, dv);
    if (len < 0.2) return;
    const rotY = Math.atan2(du, dv);
    const tx = du / len, tz = dv / len;
    const nx = tz, nz = -tx;
    const stepL = len / nSteps;
    for (let i = 0; i < nSteps; i++) {
      const f = (i + 0.5) / nSteps;
      const h = hStart + (hEnd - hStart) * f;
      const cx = ox + u0 + du * f, cz = oz + v0 + dv * f;
      emitBox(i % 2 === 0 ? M.stairStep : M.stairMid, cx, floorY + h * 0.5, cz, width, h, stepL, rotY);
      emitBox(M.stairNosing, cx, floorY + h + 0.008, cz, width - 0.06, 0.014, 0.045, rotY);
    }
    const railH = 0.86;
    const slopeLen = Math.hypot(len, hEnd - hStart);
    const pitch = Math.atan2(hEnd - hStart, len);
    const midU = (u0 + u1) * 0.5, midV = (v0 + v1) * 0.5, midH = (hStart + hEnd) * 0.5;
    for (const side of railSides) {
      const off = side * (width * 0.5 - 0.07);
      for (const t of [0.06, 0.50, 0.94]) {
        const ph = hStart + (hEnd - hStart) * t;
        emitCyl(M.steel, ox + u0 + du * t + nx * off, floorY + ph + railH * 0.5, oz + v0 + dv * t + nz * off, 0.022, railH);
      }
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, slopeLen, 8), M.steel);
      rail.position.set(ox + midU + nx * off, floorY + midH + railH, oz + midV + nz * off);
      rail.rotation.order = 'YXZ';
      rail.rotation.y = rotY;
      rail.rotation.x = Math.PI * 0.5 - pitch;
      group.add(rail);
      if (withGlass) {
        const gPanel = new THREE.Mesh(new THREE.BoxGeometry(0.022, railH - 0.16, Math.max(0.12, slopeLen - 0.08)), M.glassClear);
        gPanel.position.set(ox + midU + nx * off, floorY + midH + railH * 0.48, oz + midV + nz * off);
        gPanel.rotation.order = 'YXZ';
        gPanel.rotation.y = rotY;
        gPanel.rotation.x = -pitch;
        group.add(gPanel);
      }
    }
  };

  /** 模块化连排办公电脑工位组（rows=1 单排 / rows=2 面对面双排卡座） */
  const addWorkstationBank = (u, v, rotY = 0, { cols = 2, rows = 2, seatW = 1.38, deskD = 1.42, seatMat = M.chairGray } = {}) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    const totalW = cols * seatW;
    const depth = rows === 2 ? deskD : 0.70;
    emitBox(M.deskLight, cx, floorY + 0.74, cz, totalW, 0.055, depth, rotY, true);
    for (let i = 0; i <= cols; i++) {
      const lx = -totalW * 0.5 + i * seatW + (i === 0 ? 0.05 : i === cols ? -0.05 : 0);
      const [tx, tz] = toW(lx, 0);
      emitBox(M.darkMetal, tx, floorY + 0.35, tz, 0.055, 0.68, depth - 0.10, rotY);
    }
    if (rows === 2) {
      emitBox(M.steel, cx, floorY + 1.13, cz, totalW - 0.04, 0.03, 0.04, rotY);
      emitBox(M.glassFrosted, cx, floorY + 0.94, cz, totalW - 0.08, 0.34, 0.024, rotY);
    } else {
      const [mdX, mdZ] = toW(0, -depth * 0.5 + 0.05);
      emitBox(M.trimDark, mdX, floorY + 0.42, mdZ, totalW - 0.14, 0.50, 0.03, rotY);
    }
    const sides = rows === 2 ? [-1, 1] : [1];
    const halfD = depth * 0.25;
    for (let i = 0; i < cols; i++) {
      const lx = -totalW * 0.5 + (i + 0.5) * seatW;
      for (const side of sides) {
        const zDesk = rows === 2 ? side * halfD : 0;
        const [dx, dz] = toW(lx - seatW * 0.31, zDesk);
        emitBox(M.cabinetWhite, dx, floorY + 0.31, dz, Math.min(0.38, seatW * 0.28), 0.60, Math.min(0.46, depth * 0.34), rotY, true);
        const mRot = side > 0 ? rotY : rotY + Math.PI;
        const [mx, mz] = toW(lx + 0.06, zDesk - side * 0.12);
        emitBox(M.screenFrame, mx, floorY + 0.98, mz, 0.50, 0.30, 0.035, mRot);
        emitBox(M.screenGlow, mx, floorY + 0.98, mz, 0.46, 0.26, 0.042, mRot);
        const [chX, chZ] = toW(lx + 0.04, zDesk + side * (halfD + 0.26));
        addSwivelChair(chX, chZ, mRot, seatMat);
      }
    }
    pushSegCol(cx, cz, rotY, totalW * 0.50, depth * 0.52);
  };

  /** 标准会议桌椅组 */
  const addMeetingTableSet = (u, v, rotY = 0, { w = 3.60, d = 1.16, dark = true, endChairs = true, seatMat = M.chairBlue } = {}) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    emitBox(dark ? M.deskWalnut : M.deskLight, cx, floorY + 0.75, cz, w, 0.07, d, rotY, true);
    emitBox(M.steel, cx, floorY + 0.79, cz, w * 0.62, 0.012, 0.14, rotY);
    for (const sx of [-w * 0.34, w * 0.34]) {
      const [lx, lz] = toW(sx, 0);
      emitBox(M.darkMetal, lx, floorY + 0.36, lz, 0.12, 0.72, d * 0.56, rotY);
    }
    const nSide = Math.max(2, Math.floor(w / 0.88));
    for (let i = 0; i < nSide; i++) {
      const lx = -w * 0.5 + (i + 0.5) * (w / nSide);
      for (const side of [-1, 1]) {
        const [wx, wz] = toW(lx, side * (d * 0.5 + 0.38));
        addSwivelChair(wx, wz, side > 0 ? rotY : rotY + Math.PI, seatMat);
        const [px, pz] = toW(lx, side * (d * 0.28));
        emitBox(M.paper, px, floorY + 0.792, pz, 0.24, 0.014, 0.18, rotY);
      }
    }
    if (endChairs) {
      for (const side of [-1, 1]) {
        const [ex, ez] = toW(side * (w * 0.5 + 0.38), 0);
        addSwivelChair(ex, ez, side > 0 ? rotY + Math.PI * 0.5 : rotY - Math.PI * 0.5, seatMat);
      }
    }
    pushSegCol(cx, cz, rotY, w * 0.52, d * 0.54);
  };

  /** 学生 7 公寓 / 大运村同源上床下桌（1.98 × 0.94 × 1.92m，局部 +Z 为面向室内） */
  const addDormBunkUnit = (u, v, rotY = 0, { quiltMat = M.beddingBlue } = {}) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    const W = 1.98, D = 0.94;
    // 4 根立柱 + 上铺床板 + 护栏 + 被褥枕头
    for (const lx of [-W * 0.48, W * 0.48]) {
      for (const lz of [-D * 0.46, D * 0.46]) {
        const [px, pz] = toW(lx, lz);
        emitBox(M.steel, px, floorY + 0.96, pz, 0.048, 1.92, 0.048, rotY);
      }
    }
    emitBox(M.deskLight, cx, floorY + 1.56, cz, W - 0.04, 0.06, D - 0.04, rotY, true);
    const [grX, grZ] = toW(0, D * 0.45);
    emitBox(M.steel, grX, floorY + 1.78, grZ, W * 0.68, 0.036, 0.036, rotY);
    emitBox(M.beddingWhite, cx, floorY + 1.63, cz, W - 0.12, 0.09, D - 0.12, rotY);
    const [qX, qZ] = toW(0.22, 0);
    emitBox(quiltMat, qX, floorY + 1.69, qZ, 1.18, 0.06, D - 0.16, rotY);
    const [pX, pZ] = toW(-0.68, 0);
    emitBox(M.beddingWhite, pX, floorY + 1.71, pZ, 0.34, 0.08, 0.52, rotY);
    // 左端衣柜 + 右侧书桌与书架 + 爬梯 + 座椅
    const [wX, wZ] = toW(-0.66, 0);
    emitBox(M.deskLight, wX, floorY + 0.76, wZ, 0.60, 1.52, D - 0.08, rotY, true);
    const [dX, dZ] = toW(0.30, -0.02);
    emitBox(M.deskLight, dX, floorY + 0.74, dZ, 1.28, 0.045, 0.62, rotY, true);
    const [sX, sZ] = toW(0.30, -D * 0.34);
    emitBox(M.deskLight, sX, floorY + 1.16, sZ, 1.24, 0.035, 0.24, rotY);
    const [cX, cZ] = toW(0.30, 0.46);
    addSwivelChair(cX, cZ, rotY, M.chairBlue);
    pushSegCol(cx, cz, rotY, W * 0.50, D * 0.50);
  };

  /** 干湿分离套内独立卫浴模块（局部 -Z 为湿区淋浴/马桶/热水器，+Z 为干区台盆/镜子） */
  const addDryWetBathroom = (u, v, rotY = 0, { w = 1.55, d = 2.40 } = {}) => {
    const { cx, cz, toW } = makeLocalToWorld(u, v, rotY);
    // 中段挡水石基 + 磨砂玻璃干湿隔断
    emitBox(M.windowSill, cx, floorY + 0.04, cz, w - 0.08, 0.08, 0.08, rotY);
    const [gX, gZ] = toW(-w * 0.16, 0);
    emitBox(M.glassFrosted, gX, floorY + 1.06, gZ, w * 0.62, 1.96, 0.03, rotY);
    emitBox(M.steel, gX, floorY + 2.04, gZ, w * 0.64, 0.04, 0.045, rotY);
    // 干区（+Z）：洗手台 + 镜子
    const [vanX, vanZ] = toW(0, d * 0.34);
    emitBox(M.cabinetWhite, vanX, floorY + 0.42, vanZ, Math.min(0.86, w * 0.62), 0.76, 0.44, rotY, true);
    emitBox(M.ceramic, vanX, floorY + 0.82, vanZ, Math.min(0.88, w * 0.64), 0.05, 0.46, rotY);
    const [mirX, mirZ] = toW(0, d * 0.48);
    emitBox(M.mirror, mirX, floorY + 1.46, mirZ, Math.min(0.76, w * 0.56), 0.72, 0.024, rotY);
    // 湿区（-Z）：坐便器 + 壁挂电热水器 + 花洒立杆
    const [wcX, wcZ] = toW(-w * 0.24, -d * 0.30);
    emitBox(M.ceramic, wcX, floorY + 0.22, wcZ, 0.38, 0.42, 0.54, rotY, true);
    const [tkX, tkZ] = toW(-w * 0.24, -d * 0.43);
    emitBox(M.ceramic, tkX, floorY + 0.58, tkZ, 0.38, 0.38, 0.18, rotY);
    const [whX, whZ] = toW(w * 0.22, -d * 0.42);
    emitCyl(M.cabinetWhite, whX, floorY + 2.08, whZ, 0.18, 0.68, 0, rotY, Math.PI * 0.5);
    const [shX, shZ] = toW(w * 0.26, -d * 0.24);
    emitCyl(M.steel, shX, floorY + 1.45, shZ, 0.016, 1.30);
  };

  /** 陶盆多层次室内绿植（严格 receiveShadow = false，零斑马纹闪烁） */
  const addIndoorPlant = (u, v, { scale = 1.0 } = {}) => {
    const px = ox + u, pz = oz + v;
    emitCyl(M.plantPot, px, floorY + 0.20 * scale, pz, 0.18 * scale, 0.40 * scale, 0, 0, 0, true);
    emitCyl(M.soil, px, floorY + 0.40 * scale, pz, 0.16 * scale, 0.02);
    emitCyl(M.deskWalnut, px, floorY + 0.62 * scale, pz, 0.026 * scale, 0.46 * scale);
    emitIco(M.plantDeep, px, floorY + 0.80 * scale, pz, 0.58 * scale, 0.54 * scale, 0.58 * scale, 0.3);
    emitIco(M.plantMid, px + 0.11 * scale, floorY + 1.00 * scale, pz - 0.08 * scale, 0.48 * scale, 0.46 * scale, 0.48 * scale, 1.1);
    emitIco(M.plantBright, px - 0.09 * scale, floorY + 1.14 * scale, pz + 0.06 * scale, 0.42 * scale, 0.40 * scale, 0.42 * scale, 2.0);
  };

  return {
    addFireHydrantSet,
    addCastRadiator,
    addWaterDispenser,
    addStairRun,
    addWorkstationBank,
    addMeetingTableSet,
    addDormBunkUnit,
    addDryWetBathroom,
    addIndoorPlant,
  };
}
