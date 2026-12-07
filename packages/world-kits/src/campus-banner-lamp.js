import * as THREE from '../../../vendor/three/build/three.module.js';

// 全校统一款道旗路灯（单一共享几何与材质，淡蓝纯色双幅道旗，零冗余建模）
const MAT_POLE   = new THREE.MeshStandardMaterial({ color: 0x434b54, roughness: 0.52, metalness: 0.35 });
const MAT_HEAD   = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.45, metalness: 0.25 });
const MAT_LENS   = new THREE.MeshStandardMaterial({ color: 0xf7f0d4, roughness: 0.35 });
const MAT_BANNER = new THREE.MeshStandardMaterial({ color: 0x9ec8e8, roughness: 0.68 });

const GEO_BASE   = new THREE.CylinderGeometry(0.16, 0.20, 0.10, 8);
const GEO_POLE   = new THREE.CylinderGeometry(0.062, 0.088, 6.40, 8);
const GEO_ARM    = new THREE.BoxGeometry(0.075, 0.075, 1.42);
const GEO_HEAD   = new THREE.BoxGeometry(0.26, 0.09, 0.54);
const GEO_LENS   = new THREE.BoxGeometry(0.18, 0.03, 0.36);
const GEO_BAR    = new THREE.BoxGeometry(0.045, 0.045, 1.44);
const GEO_BANNER = new THREE.BoxGeometry(0.024, 1.66, 0.56);

/**
 * 创建全校统一款带淡蓝纯色双幅道旗的路灯：
 * - rotY = 0           : 灯臂朝 +Z（南向入路），道旗面朝东西
 * - rotY = Math.PI     : 灯臂朝 -Z（北向入路），道旗面朝东西
 * - rotY = Math.PI/2   : 灯臂朝 +X（东向入路），道旗面朝南北
 * - rotY = -Math.PI/2  : 灯臂朝 -X（西向入路），道旗面朝南北
 */
export function createBannerStreetLamp({ x = 0, y = 0, z = 0, rotY = 0 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const base = new THREE.Mesh(GEO_BASE, MAT_POLE);
  base.position.y = 0.05;

  const pole = new THREE.Mesh(GEO_POLE, MAT_POLE);
  pole.position.y = 3.20;
  pole.castShadow = true;

  const arm = new THREE.Mesh(GEO_ARM, MAT_POLE);
  arm.position.set(0, 6.32, 0.65);

  const head = new THREE.Mesh(GEO_HEAD, MAT_HEAD);
  head.position.set(0, 6.26, 1.32);

  const lens = new THREE.Mesh(GEO_LENS, MAT_LENS);
  lens.position.set(0, 6.205, 1.32);

  const barTop = new THREE.Mesh(GEO_BAR, MAT_POLE);
  barTop.position.set(0, 4.78, 0);

  const barBot = new THREE.Mesh(GEO_BAR, MAT_POLE);
  barBot.position.set(0, 3.06, 0);

  const banL = new THREE.Mesh(GEO_BANNER, MAT_BANNER);
  banL.position.set(0, 3.92, -0.42);
  banL.castShadow = true;

  const banR = new THREE.Mesh(GEO_BANNER, MAT_BANNER);
  banR.position.set(0, 3.92, 0.42);
  banR.castShadow = true;

  g.add(base, pole, arm, head, lens, barTop, barBot, banL, banR);
  return g;
}
