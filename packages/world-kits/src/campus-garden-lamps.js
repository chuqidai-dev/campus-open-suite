import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 全校园林统一款【白色圆盘顶现代庭院灯柱】标准模板与合批渲染器（收腰白底座 + 细锥白杆 + 暗炭灰颈/三竖筋格栅/帽沿 + 暖光透光灯筒 + 银白飞碟帽）
 *
 * 设计与性能规范：
 * 1. 全校共享唯一 4 份合批 BufferGeometry 与 4 份共享 MeshStandardMaterial（懒加载单份，零重复几何、零材质碎片）；
 * 2. addCampusGardenLampsBatch 无论布设多少盏灯，整片区域仅占 **4 DrawCall**（4 个 InstancedMesh），
 *    相比逐盏 new Group(9 Meshes) 节省 ~99% DrawCall 与几何显存；
 * 3. 局部坐标约定：y = 0 为灯座底面齐平接地，总高 3.46m，灯罩顶半径 0.38m。
 */

export const CAMPUS_GARDEN_LAMP_SPEC = Object.freeze({
  height: 3.46,
  baseRadius: 0.135,
  capRadius: 0.38,
  glowCenterY: 3.21,
});

let _sharedAssets = null;

function _mergeBufferGeometries(items) {
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  const mat4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const sclV = new THREE.Vector3(1, 1, 1);
  const normMat = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let p = 0; p < items.length; p++) {
    const { geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, order = 'XYZ' } = items[p];
    posV.set(x, y, z);
    euler.set(rx, ry, rz, order);
    quat.setFromEuler(euler);
    mat4.compose(posV, quat, sclV);
    normMat.getNormalMatrix(mat4);

    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mat4);
      positions.push(v.x, v.y, v.z);
      n.fromBufferAttribute(normAttr, i).applyMatrix3(normMat).normalize();
      normals.push(n.x, n.y, n.z);
    }

    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + vertOffset);
    } else {
      for (let i = 0; i < posAttr.count; i++) indices.push(i + vertOffset);
    }
    vertOffset += posAttr.count;
    geo.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(indices);
  out.computeBoundingSphere();
  return out;
}

export function getSharedGardenLampAssets() {
  if (_sharedAssets) return _sharedAssets;

  // 1) 白色收腰灯座 + 细锥杆（合并为 1 份几何）
  const geoBody = _mergeBufferGeometries([
    { geo: new THREE.CylinderGeometry(0.105, 0.135, 0.30, 8), y: 0.15 },
    { geo: new THREE.CylinderGeometry(0.068, 0.088, 2.58, 8), y: 1.56 },
  ]);

  // 2) 深炭灰灯颈 + 3 根格栅竖筋 + 飞碟帽下压沿（合并为 1 份几何）
  const darkParts = [
    { geo: new THREE.CylinderGeometry(0.125, 0.078, 0.20, 8), y: 2.94 },
    { geo: new THREE.CylinderGeometry(0.38, 0.36, 0.024, 12), y: 3.385 },
  ];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    darkParts.push({
      geo: new THREE.BoxGeometry(0.022, 0.35, 0.022),
      x: Math.cos(a) * 0.155,
      y: 3.212,
      z: Math.sin(a) * 0.155,
      ry: -a,
      rz: -0.172,
      order: 'YXZ',
    });
  }
  const geoDark = _mergeBufferGeometries(darkParts);

  // 3) 银白飞碟帽顶
  const geoCap = _mergeBufferGeometries([
    { geo: new THREE.CylinderGeometry(0.16, 0.38, 0.08, 12), y: 3.42 },
  ]);

  // 4) 暖白柔光透光灯筒
  const geoGlow = _mergeBufferGeometries([
    { geo: new THREE.CylinderGeometry(0.18, 0.125, 0.34, 10), y: 3.21 },
  ]);

  const matBody = new THREE.MeshStandardMaterial({ color: 0xeaece9, roughness: 0.48 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x353c42, roughness: 0.52 });
  const matCap  = new THREE.MeshStandardMaterial({ color: 0xd9dde0, roughness: 0.42, metalness: 0.18 });
  const matGlow = new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0x5c532e, roughness: 0.25 });

  _sharedAssets = { geoBody, geoDark, geoCap, geoGlow, matBody, matDark, matCap, matGlow };
  return _sharedAssets;
}

/**
 * 批量合批放置园林统一款现代庭院灯（全组无论盏数仅 4 DrawCall！）
 * @param {THREE.Object3D} parent
 * @param {Array<{x:number, z:number, y?:number, rotY?:number}>} items
 * @param {{name?:string, defaultY?:number, castShadow?:boolean}} [opts]
 */
export function addCampusGardenLampsBatch(parent, items, {
  name = 'Campus_ModernGardenLamps',
  defaultY = 0,
  castShadow = true,
} = {}) {
  if (!parent || !Array.isArray(items) || items.length === 0) return null;
  const assets = getSharedGardenLampAssets();
  const count = items.length;

  const grp = new THREE.Group();
  grp.name = name;

  const instBody = new THREE.InstancedMesh(assets.geoBody, assets.matBody, count);
  const instDark = new THREE.InstancedMesh(assets.geoDark, assets.matDark, count);
  const instCap  = new THREE.InstancedMesh(assets.geoCap,  assets.matCap,  count);
  const instGlow = new THREE.InstancedMesh(assets.geoGlow, assets.matGlow, count);

  instBody.name = `${name}_Body`;
  instDark.name = `${name}_DarkTrim`;
  instCap.name  = `${name}_Cap`;
  instGlow.name = `${name}_Glow`;

  instBody.castShadow = castShadow;
  instBody.receiveShadow = true;
  instDark.castShadow = false;
  instDark.receiveShadow = false;
  instCap.castShadow  = castShadow;
  instCap.receiveShadow = false;
  instGlow.castShadow = false;
  instGlow.receiveShadow = false;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y != null ? it.y : defaultY, it.z);
    dummy.rotation.set(0, it.rotY || 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instBody.setMatrixAt(i, dummy.matrix);
    instDark.setMatrixAt(i, dummy.matrix);
    instCap.setMatrixAt(i, dummy.matrix);
    instGlow.setMatrixAt(i, dummy.matrix);
  }
  instBody.instanceMatrix.needsUpdate = true;
  instDark.instanceMatrix.needsUpdate = true;
  instCap.instanceMatrix.needsUpdate = true;
  instGlow.instanceMatrix.needsUpdate = true;

  grp.add(instBody, instDark, instCap, instGlow);
  grp.userData.campusGardenLampCount = count;
  parent.add(grp);
  return grp;
}

/**
 * 创建单盏园林统一款现代庭院灯（复用全校共享几何与材质，适合零星点位）
 */
export function createCampusGardenLamp({ x = 0, y = 0, z = 0, rotY = 0, castShadow = true } = {}) {
  const assets = getSharedGardenLampAssets();
  const g = new THREE.Group();
  g.name = 'Campus_ModernGardenLamp';
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const body = new THREE.Mesh(assets.geoBody, assets.matBody);
  body.castShadow = castShadow; body.receiveShadow = true;
  const dark = new THREE.Mesh(assets.geoDark, assets.matDark);
  const cap  = new THREE.Mesh(assets.geoCap,  assets.matCap);
  cap.castShadow = castShadow;
  const glow = new THREE.Mesh(assets.geoGlow, assets.matGlow);

  g.add(body, dark, cap, glow);
  return g;
}
