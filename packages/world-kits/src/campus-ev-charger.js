import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_STEEL_MAT } from './campus-materials.js';

/**
 * hibuaa · 全校统一电动汽车交流充电桩模组（campus-ev-charger.js）
 *
 * 复刻校园实拍充电车位（如 7公寓南侧 9 连排新能源充电车位）：
 * - 灰石混凝土防撞底座 + 银灰镀锌立柱 + 珍珠白/深灰双色立式充电桩箱体
 * - 皇家蓝顶盖 + 翠绿待机呼吸状态灯条 + 正面扫码铭牌屏 + 侧挂黑色充电枪座与盘绕充电线 + 急停红钮
 * - 可选配车位后轮黑黄橡胶挡车器（wheelStop），全套采用 InstancedMesh 合批，任意数量车位零帧率负担
 *
 * 局部朝向约定：yaw = 0 时充电桩正面朝 +Z（正对车位停放车辆），背靠 -Z 草坪侧。
*/

let _qrFaceTex = null;
function getEvChargerFrontTex() {
  if (_qrFaceTex || typeof document === 'undefined') return _qrFaceTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2f5f9';
  ctx.fillRect(0, 0, 128, 256);
  // 顶部蓝底抬头
  ctx.fillStyle = '#1858b8';
  ctx.fillRect(0, 0, 128, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('智能充电桩', 64, 23);
  // 翠绿状态灯带
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(16, 54, 96, 10);
  // 黑色液晶状态屏
  ctx.fillStyle = '#1c2430';
  ctx.fillRect(20, 74, 88, 56);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px Consolas, monospace';
  ctx.fillText('220V  7kW', 64, 94);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('READY', 64, 114);
  // 扫码充电二维码区
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(32, 144, 64, 64);
  ctx.strokeStyle = '#1858b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 144, 64, 64);
  ctx.fillStyle = '#1e242c';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if ((r + c) % 2 === 0 || (r === 0 && c === 4) || (r === 4 && c === 0)) {
        ctx.fillRect(40 + c * 10, 152 + r * 10, 8, 8);
      }
    }
  }
  ctx.fillStyle = '#1858b8';
  ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
  ctx.fillText('扫码充电', 64, 226);

  _qrFaceTex = new THREE.CanvasTexture(cv);
  _qrFaceTex.colorSpace = THREE.SRGBColorSpace;
  return _qrFaceTex;
}

const MAT_BASE_STONE = new THREE.MeshStandardMaterial({ color: 0xb6bcc4, roughness: 0.86 });
const MAT_BODY_WHITE = new THREE.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.42, metalness: 0.14 });
const MAT_CAP_BLUE   = new THREE.MeshStandardMaterial({ color: 0x1858b8, roughness: 0.46 });
const MAT_DARK_CABLE = new THREE.MeshStandardMaterial({ color: 0x22272e, roughness: 0.72 });
const MAT_LED_GREEN  = new THREE.MeshStandardMaterial({ color: 0x24d066, emissive: 0x107a38, roughness: 0.25 });
const MAT_STOP_RED   = new THREE.MeshStandardMaterial({ color: 0xd6362c, roughness: 0.45 });
const MAT_STOP_YEL   = new THREE.MeshStandardMaterial({ color: 0xf0be28, roughness: 0.62 });

export function addCampusEvChargersBatch(parentGroup, spots = [], { name = 'Campus_EV_Chargers' } = {}) {
  if (!spots.length) return null;
  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;

  const n = spots.length;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const frontTex = getEvChargerFrontTex();
  const matFront = frontTex
    ? new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.42 })
    : MAT_BODY_WHITE;
  const bodyMats = [MAT_BODY_WHITE, MAT_BODY_WHITE, MAT_CAP_BLUE, MAT_BODY_WHITE, matFront, MAT_BODY_WHITE];

  const baseInst  = new THREE.InstancedMesh(unitBox, MAT_BASE_STONE, n);
  const postInst  = new THREE.InstancedMesh(unitBox, CAMPUS_STEEL_MAT, n);
  const headInst  = new THREE.InstancedMesh(unitBox, bodyMats, n);
  const ledInst   = new THREE.InstancedMesh(unitBox, MAT_LED_GREEN, n);
  const gunInst   = new THREE.InstancedMesh(unitBox, MAT_DARK_CABLE, n * 2);
  const eStopInst = new THREE.InstancedMesh(unitBox, MAT_STOP_RED, n);

  const stopSpots = spots.filter((s) => s.wheelStop !== false);
  const wStopBlk  = stopSpots.length ? new THREE.InstancedMesh(unitBox, MAT_DARK_CABLE, stopSpots.length) : null;
  const wStopYel  = stopSpots.length ? new THREE.InstancedMesh(unitBox, MAT_STOP_YEL, stopSpots.length * 2) : null;

  baseInst.receiveShadow = true;
  postInst.castShadow = true;
  headInst.castShadow = true; headInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const setLocal = (inst, idx, ox, oy, oz, yaw, lx, ly, lz, sx, sy, sz) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    dummy.position.set(ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  let si = 0;
  spots.forEach((sp, i) => {
    const { x, y = 0.06, z, yaw = 0 } = sp;
    // 1) 水泥基座 + 镀锌钢立柱 + 上部立式智能充电桩箱体（总高 1.48m）
    setLocal(baseInst,  i, x, y, z, yaw, 0, 0.05, 0,     0.46, 0.10, 0.36);
    setLocal(postInst,  i, x, y, z, yaw, 0, 0.44, 0,     0.15, 0.68, 0.13);
    setLocal(headInst,  i, x, y, z, yaw, 0, 1.11, 0,     0.34, 0.70, 0.22);
    // 2) 翠绿 LED 状态呼吸灯条 + 右侧充电枪座与盘绕黑色电缆 + 左侧红色急停按钮
    setLocal(ledInst,   i, x, y, z, yaw, 0,     1.36, 0.115, 0.26, 0.032, 0.02);
    setLocal(gunInst, i*2, x, y, z, yaw, 0.20,  1.08, 0.02,  0.07, 0.22,  0.10);
    setLocal(gunInst, i*2+1, x, y, z, yaw, 0.21, 0.80, 0.02, 0.045, 0.38, 0.22);
    setLocal(eStopInst, i, x, y, z, yaw, -0.18, 1.16, 0.03,  0.035, 0.06, 0.06);

    // 3) 车位后轮黑黄相间挡车器（位于桩前方 0.82m 处，保护充电桩不被倒车碰撞）
    if (sp.wheelStop !== false && wStopBlk && wStopYel) {
      setLocal(wStopBlk, si,     x, y, z, yaw, 0,     0.045, 0.82, 1.56, 0.09, 0.15);
      setLocal(wStopYel, si * 2, x, y, z, yaw, -0.46, 0.048, 0.82, 0.28, 0.095, 0.156);
      setLocal(wStopYel, si*2+1, x, y, z, yaw,  0.46, 0.048, 0.82, 0.28, 0.095, 0.156);
      si++;
    }
  });

  for (const im of [baseInst, postInst, headInst, ledInst, gunInst, eStopInst, wStopBlk, wStopYel]) {
    if (!im) continue;
    im.instanceMatrix.needsUpdate = true;
    grp.add(im);
  }
  parentGroup.add(grp);
  return grp;
}
