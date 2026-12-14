import * as THREE from '../../../vendor/three/build/three.module.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';

/**
 * 我的小屋 3D 自律实体见证台（零重叠、零闪烁、低 DrawCall）
 * - 玻璃番茄星光罐：随今日完成番茄颗数滚入立体小红番茄 / 发光金番茄
 * - 自律成长小盆栽：随本周专注分钟数 4 阶生长（嫩芽 → 双叶 → 含苞 → 盛开）
 * - 4 款专注星砂限定纪念摆件：复古绿罩学者台灯 / 手冲咖啡伴读组 / 金番茄奖杯 / 深夜星穹书桌仪
 */

export const CABIN_DESK_TYPES = new Set([
  'personal_desk',
  'wide_study_desk',
  'gaming_esports_desk',
  'walnut_executive_desk',
  'l_corner_workstation',
  'geek_rig',
  'magic_study_desk',
  'code_station',
]);

function makeMat(hex, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.84,
    metalness: opts.metalness ?? 0.05,
    flatShading: true,
    ...opts,
  });
  applyCampusPixelShading(mat);
  return mat;
}

function addPart(parent, geo, mat, x, y, z, { cast = false, recv = false, rx = 0, ry = 0, rz = 0 } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = recv;
  parent.add(m);
  return m;
}

export function disposeStudyKeepsakeGroup(group) {
  if (!group) return;
  const geos = new Set();
  const mats = new Set();
  group.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
      else if (obj.material) mats.add(obj.material);
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

export function buildCabinStudyKeepsakeGroup(state = {}) {
  const todayCompleted = Math.max(0, Math.min(8, Math.round(Number(state.todayCompleted) || 0)));
  const goldCount = Math.max(0, Math.min(todayCompleted, Math.round(Number(state.todayGoldCount) || 0)));
  const weekMinutes = Math.max(0, Math.round(Number(state.weekMinutes) || 0));
  const equipped = new Set(Array.isArray(state.equippedItems) ? state.equippedItems : []);

  const root = new THREE.Group();
  root.name = 'study_keepsake_group';

  const woodDark = makeMat(0x6b4a32, { roughness: 0.85 });
  const woodWarm = makeMat(0xc59a6e, { roughness: 0.82 });
  const terracotta = makeMat(0xc87454, { roughness: 0.88 });
  const soilMat = makeMat(0x4a382b, { roughness: 0.95 });
  const leafMat = makeMat(0x5fb896, { roughness: 0.82 });
  const leafBright = makeMat(0x7ec99f, { roughness: 0.8 });
  const flowerMat = makeMat(0xf09d96, { roughness: 0.72 });
  const flowerCenter = makeMat(0xf6d47e, { roughness: 0.65 });
  const tomatoRed = makeMat(0xe87c73, { roughness: 0.58 });
  const tomatoGold = makeMat(0xf2c14e, { roughness: 0.42, metalness: 0.25, emissive: 0xd99b26, emissiveIntensity: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdcf2ff,
    roughness: 0.16,
    metalness: 0.08,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  // 1) 玻璃番茄星光罐（位于书桌左后微位 x = -0.38, z = -0.16）
  const jar = new THREE.Group();
  jar.position.set(-0.38, 0, -0.16);
  addPart(jar, new THREE.CylinderGeometry(0.085, 0.085, 0.014, 10), woodDark, 0, 0.007, 0);
  addPart(jar, new THREE.CylinderGeometry(0.072, 0.078, 0.165, 10), glassMat, 0, 0.098, 0);
  addPart(jar, new THREE.CylinderGeometry(0.056, 0.056, 0.022, 10), woodWarm, 0, 0.192, 0);

  // 罐内立体番茄珠（随今日完成颗数渐次堆叠，金番茄微微发光）
  const tomatoGeo = new THREE.OctahedronGeometry(0.026, 0);
  const stemGeo = new THREE.BoxGeometry(0.012, 0.01, 0.012);
  const slots = [
    [-0.026, 0.036,  0.018], [ 0.026, 0.036,  0.016], [ 0.000, 0.036, -0.028],
    [-0.022, 0.076, -0.014], [ 0.024, 0.076, -0.010], [ 0.000, 0.076,  0.026],
    [-0.018, 0.116,  0.006], [ 0.020, 0.116, -0.004],
  ];
  for (let i = 0; i < todayCompleted; i++) {
    const [tx, ty, tz] = slots[i];
    const isGold = i < goldCount;
    addPart(jar, tomatoGeo, isGold ? tomatoGold : tomatoRed, tx, ty, tz, { ry: i * 0.8 });
    addPart(jar, stemGeo, leafMat, tx, ty + 0.024, tz);
  }
  root.add(jar);

  // 2) 自律成长小盆栽（位于书桌最左角 x = -0.60, z = -0.15，4 阶段生长）
  const plant = new THREE.Group();
  plant.position.set(-0.60, 0, -0.15);
  addPart(plant, new THREE.CylinderGeometry(0.068, 0.052, 0.09, 8), terracotta, 0, 0.045, 0);
  addPart(plant, new THREE.CylinderGeometry(0.074, 0.072, 0.018, 8), terracotta, 0, 0.088, 0);
  addPart(plant, new THREE.CylinderGeometry(0.060, 0.060, 0.012, 8), soilMat, 0, 0.092, 0);

  const stage = weekMinutes >= 180 ? 3 : (weekMinutes >= 90 ? 2 : (weekMinutes >= 25 ? 1 : 0));
  const stemH = [0.032, 0.068, 0.115, 0.145][stage];
  addPart(plant, new THREE.BoxGeometry(0.014, stemH, 0.014), leafMat, 0, 0.096 + stemH * 0.5, 0);
  if (stage === 0) {
    addPart(plant, new THREE.BoxGeometry(0.028, 0.012, 0.018), leafBright, 0.014, 0.128, 0, { rz: 0.35 });
  } else {
    addPart(plant, new THREE.BoxGeometry(0.048, 0.014, 0.028), leafBright, 0.026, 0.14, 0.008, { rz: 0.32, ry: 0.2 });
    addPart(plant, new THREE.BoxGeometry(0.046, 0.014, 0.026), leafMat, -0.024, 0.152, -0.008, { rz: -0.34, ry: -0.3 });
  }
  if (stage >= 2) {
    addPart(plant, new THREE.BoxGeometry(0.042, 0.014, 0.026), leafBright, 0.006, 0.188, 0.024, { rx: 0.36 });
    addPart(plant, new THREE.BoxGeometry(0.040, 0.014, 0.024), leafMat, -0.01, 0.196, -0.022, { rx: -0.36 });
  }
  if (stage >= 3) {
    // 盛开暖粉小花
    const fy = 0.096 + stemH + 0.014;
    addPart(plant, new THREE.BoxGeometry(0.024, 0.018, 0.024), flowerCenter, 0, fy, 0);
    for (const [px, pz] of [[0.022, 0], [-0.022, 0], [0, 0.022], [0, -0.022]]) {
      addPart(plant, new THREE.BoxGeometry(0.022, 0.014, 0.022), flowerMat, px, fy - 0.003, pz);
    }
  }
  root.add(plant);

  // 3) 限定星砂纪念摆件 #1：复古绿罩学者台灯（x = +0.58, z = -0.18）
  if (equipped.has('desk_banker_lamp')) {
    const brass = makeMat(0xdcb464, { roughness: 0.35, metalness: 0.55 });
    const greenShade = makeMat(0x2f7d58, { roughness: 0.45, emissive: 0x1d583c, emissiveIntensity: 0.25 });
    const bulbWarm = makeMat(0xffe09a, { roughness: 0.2, emissive: 0xffc65c, emissiveIntensity: 0.9 });
    const lamp = new THREE.Group();
    lamp.position.set(0.58, 0, -0.18);
    addPart(lamp, new THREE.BoxGeometry(0.14, 0.024, 0.10), woodDark, 0, 0.012, 0);
    addPart(lamp, new THREE.CylinderGeometry(0.012, 0.014, 0.24, 8), brass, 0, 0.135, -0.01);
    addPart(lamp, new THREE.BoxGeometry(0.16, 0.068, 0.09), greenShade, 0, 0.265, 0.015, { rx: 0.18 });
    addPart(lamp, new THREE.BoxGeometry(0.12, 0.014, 0.055), bulbWarm, 0, 0.232, 0.02);
    root.add(lamp);
  }

  // 4) 限定星砂纪念摆件 #2：手冲咖啡伴读组（x = +0.34, z = +0.16）
  if (equipped.has('desk_pour_coffee')) {
    const copper = makeMat(0xc87c52, { roughness: 0.38, metalness: 0.45 });
    const porcelain = makeMat(0xf4eee5, { roughness: 0.4 });
    const coffeeDark = makeMat(0x3e2618, { roughness: 0.3 });
    const set = new THREE.Group();
    set.position.set(0.34, 0, 0.16);
    addPart(set, new THREE.BoxGeometry(0.24, 0.012, 0.14), woodWarm, 0, 0.006, 0);
    addPart(set, new THREE.CylinderGeometry(0.036, 0.048, 0.11, 8), copper, -0.052, 0.066, 0);
    addPart(set, new THREE.CylinderGeometry(0.026, 0.026, 0.014, 8), woodDark, -0.052, 0.126, 0);
    addPart(set, new THREE.BoxGeometry(0.052, 0.010, 0.010), copper, -0.004, 0.072, 0, { rz: 0.35 });
    addPart(set, new THREE.CylinderGeometry(0.032, 0.028, 0.058, 8), porcelain, 0.058, 0.041, 0.01);
    addPart(set, new THREE.CylinderGeometry(0.026, 0.026, 0.006, 8), coffeeDark, 0.058, 0.068, 0.01);
    root.add(set);
  }

  // 5) 限定星砂纪念摆件 #3：金番茄成就纪念杯（x = +0.62, z = +0.14）
  if (equipped.has('desk_trophy_cup')) {
    const goldMat = makeMat(0xf0be54, { roughness: 0.34, metalness: 0.55, emissive: 0xa67418, emissiveIntensity: 0.22 });
    const trophy = new THREE.Group();
    trophy.position.set(0.62, 0, 0.14);
    addPart(trophy, new THREE.BoxGeometry(0.092, 0.034, 0.092), woodDark, 0, 0.017, 0);
    addPart(trophy, new THREE.CylinderGeometry(0.016, 0.024, 0.065, 8), goldMat, 0, 0.066, 0);
    addPart(trophy, new THREE.CylinderGeometry(0.050, 0.030, 0.088, 8), goldMat, 0, 0.140, 0);
    addPart(trophy, new THREE.OctahedronGeometry(0.024, 0), tomatoGold, 0, 0.196, 0);
    root.add(trophy);
  }

  // 6) 限定星砂纪念摆件 #4：深夜星穹书桌仪（x = -0.14, z = -0.18，动画帧缓慢旋转）
  let spinGlobe = null;
  if (equipped.has('desk_star_globe')) {
    const brass = makeMat(0xe2bc6e, { roughness: 0.32, metalness: 0.55 });
    const nightBlue = makeMat(0x284772, { roughness: 0.45, emissive: 0x162b4d, emissiveIntensity: 0.38 });
    const starDot = makeMat(0xffe8a8, { roughness: 0.2, emissive: 0xffd778, emissiveIntensity: 0.9 });
    const globe = new THREE.Group();
    globe.position.set(-0.14, 0, -0.18);
    addPart(globe, new THREE.CylinderGeometry(0.056, 0.064, 0.018, 10), woodDark, 0, 0.009, 0);
    addPart(globe, new THREE.CylinderGeometry(0.010, 0.012, 0.05, 8), brass, 0, 0.042, 0);
    addPart(globe, new THREE.TorusGeometry(0.088, 0.007, 6, 18), brass, 0, 0.145, 0, { rz: 0.35 });
    const orb = new THREE.Group();
    orb.position.set(0, 0.145, 0);
    addPart(orb, new THREE.IcosahedronGeometry(0.068, 1), nightBlue, 0, 0, 0);
    for (const [sx, sy, sz] of [[0.066, 0.015, 0.01], [-0.052, 0.036, 0.025], [0.02, -0.032, 0.058], [-0.018, 0.028, -0.058]]) {
      addPart(orb, new THREE.BoxGeometry(0.014, 0.014, 0.014), starDot, sx, sy, sz);
    }
    globe.add(orb);
    root.add(globe);
    spinGlobe = orb;
  }

  root.userData.spinGlobe = spinGlobe;
  return root;
}
