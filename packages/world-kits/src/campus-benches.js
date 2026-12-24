import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 全校统一公共座椅（防腐木条 + 深炭灰铸铁/钢架 + 扶手）标准资产与交互座位注册表
 * - 坐标约定：局部 +Z 为座椅正面朝向（靠背位于 -Z），y = 0 为椅脚接地底面
 * - 尺度与 character.js 中 seatMode='bench' 坐姿 1:1 严丝合缝匹配（座面顶高 0.42m、宽 1.84m、2 独立座位）
 * - 零 Z-Fighting、零 envMap 过曝、支持单张与 InstancedMesh 合批（全区仅 2 DrawCall）
 */

export const CAMPUS_BENCH_SEAT_ID_RE = /^sb:-?\d{1,5}_-?\d{1,5}$/;
export const FIXTURE_SPOT_ID_RE = /^fs:([sb]):(-?\d{1,5})_(-?\d{1,5})_(-?\d{1,3})$/;

export function makeFixtureSpotId(kind, wx, wz, wy = 0) {
  const k = kind === 'bed' || kind === 'b' ? 'b' : 's';
  const rx = Math.round((Number(wx) || 0) * 4);
  const rz = Math.round((Number(wz) || 0) * 4);
  const ry = Math.max(-200, Math.min(200, Math.round((Number(wy) || 0) * 2)));
  return `fs:${k}:${rx}_${rz}_${ry}`;
}

export function parseFixtureSpotId(sid) {
  const m = FIXTURE_SPOT_ID_RE.exec(String(sid || ''));
  if (!m) return null;
  return {
    kind: m[1] === 'b' ? 'bed' : 'seat',
    wx: Number(m[2]) * 0.25,
    wz: Number(m[3]) * 0.25,
    wy: Number(m[4]) * 0.5,
  };
}

export function isFixtureSpotAction(act) {
  return typeof act === 'string' && FIXTURE_SPOT_ID_RE.test(act);
}

export function isAnySeatOrFixtureAction(act) {
  return typeof act === 'string' && (CAMPUS_BENCH_SEAT_ID_RE.test(act) || FIXTURE_SPOT_ID_RE.test(act));
}

export const CAMPUS_BENCH_SPEC = Object.freeze({
  width: 1.88,
  depth: 0.56,
  seatTopY: 0.42,
  backTopY: 0.81,
  seatOffsetsX: Object.freeze([-0.42, 0.42]),
  seatLocalZ: 0.06,
  standLocalZ: 0.78,
  interactRadius: 2.35,
});

// --------------------------------------------------
// 1. 共享材质与合批几何体（懒加载单份，全校共用零冗余显存）
// --------------------------------------------------
let _sharedAssets = null;

function _createBenchWoodTexture() {
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = 128;
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;

  // 温润阳光柚木/防腐木底色
  ctx.fillStyle = '#b68352';
  ctx.fillRect(0, 0, 128, 64);

  // 细腻自然木纹条带（低频柔和，远近皆不摩尔纹闪烁）
  for (let y = 0; y < 64; y += 2) {
    const wave = Math.sin(y * 0.42) * 0.5 + Math.cos(y * 0.19) * 0.5;
    const alpha = 0.06 + Math.abs(wave) * 0.07;
    ctx.fillStyle = wave >= 0 ? `rgba(255,228,186,${alpha.toFixed(3)})` : `rgba(82,48,22,${alpha.toFixed(3)})`;
    ctx.fillRect(0, y, 128, 2);
  }
  // 轻微纵向端头收色与木板边缘柔暗勾边
  ctx.fillStyle = 'rgba(72,42,18,0.16)';
  ctx.fillRect(0, 0, 128, 3);
  ctx.fillRect(0, 61, 128, 3);
  ctx.fillRect(0, 0, 3, 64);
  ctx.fillRect(125, 0, 3, 64);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function _mergeBoxParts(parts) {
  const positions = [];
  const normals = [];
  const uvs = [];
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

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const box = new THREE.BoxGeometry(part.w, part.h, part.d);
    posV.set(part.x || 0, part.y || 0, part.z || 0);
    euler.set(part.rx || 0, part.ry || 0, part.rz || 0);
    quat.setFromEuler(euler);
    mat4.compose(posV, quat, sclV);
    normMat.getNormalMatrix(mat4);

    const posAttr = box.attributes.position;
    const normAttr = box.attributes.normal;
    const uvAttr = box.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mat4);
      positions.push(v.x, v.y, v.z);
      n.fromBufferAttribute(normAttr, i).applyMatrix3(normMat).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    }
    const idx = box.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vertOffset);
    }
    vertOffset += posAttr.count;
    box.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function getCampusBenchSharedAssets() {
  if (_sharedAssets) return _sharedAssets;

  // 木条部分：3 条座面防腐木条（顶面 y = 0.420m）+ 2 条微倾人体工学靠背木条（背顶 y ≈ 0.81m）
  const woodParts = [
    // 座面 3 条（沿 Z 留 1.5cm 排水缝，彻底清晰有层次）
    { x: 0, y: 0.398, z:  0.140, w: 1.86, h: 0.044, d: 0.122 },
    { x: 0, y: 0.398, z:  0.000, w: 1.86, h: 0.044, d: 0.122 },
    { x: 0, y: 0.398, z: -0.140, w: 1.86, h: 0.044, d: 0.122 },
    // 靠背 2 条（后倾 -0.16 rad，贴合自然靠坐姿势）
    { x: 0, y: 0.605, z: -0.230, w: 1.86, h: 0.112, d: 0.040, rx: -0.16 },
    { x: 0, y: 0.742, z: -0.254, w: 1.86, h: 0.112, d: 0.040, rx: -0.16 },
  ];

  // 深炭灰烤漆钢/铸铁框架部分：双侧落地脚垫 + 前后椅腿 + 靠背斜脊 + 坐下托梁与隐蔽连梁 + 扶手
  const frameParts = [
    // 座面下方横向钢连梁（与左右坐下托梁 y=0.354 严丝对接，消除旧版 y=0.185 中空悬浮横杆）
    { x: 0, y: 0.354, z: -0.02, w: 1.58, h: 0.036, d: 0.036 },
  ];
  for (const sx of [-0.79, 0.79]) {
    frameParts.push(
      // 接地底脚条（紧贴 y = 0 杜绝漂浮感）
      { x: sx, y: 0.014, z: -0.02, w: 0.088, h: 0.028, d: 0.48 },
      // 前立腿（严接底脚条至坐下托梁）
      { x: sx, y: 0.202, z:  0.16, w: 0.056, h: 0.348, d: 0.056 },
      // 后立腿（垂直段，严接底脚条至坐下托梁）
      { x: sx, y: 0.202, z: -0.20, w: 0.056, h: 0.348, d: 0.056 },
      // 靠背斜撑脊柱（下端稳嵌后立腿与托梁，上端承托靠背木条背后）
      { x: sx, y: 0.585, z: -0.246, w: 0.050, h: 0.455, d: 0.048, rx: -0.16 },
      // 座面下方钢托梁（顶面 y = 0.376，紧贴木条底面 0.376 零穿插）
      { x: sx, y: 0.354, z: -0.02, w: 0.050, h: 0.044, d: 0.42 },
      // 两侧扶手横杠（高 0.575m，后端实接靠背斜脊，位于左右座位外侧 ±0.74m 绝不夹手）
      { x: sx, y: 0.575, z: -0.03, w: 0.058, h: 0.036, d: 0.44 },
      // 扶手前支立柱
      { x: sx, y: 0.476, z:  0.16, w: 0.044, h: 0.172, d: 0.044 },
    );
  }

  const woodGeo = _mergeBoxParts(woodParts);
  const frameGeo = _mergeBoxParts(frameParts);
  woodGeo.userData._sharedGeo = true;
  frameGeo.userData._sharedGeo = true;
  const woodTex = _createBenchWoodTexture();

  const woodMat = new THREE.MeshStandardMaterial({
    color: woodTex ? 0xffffff : 0xb68352,
    map: woodTex || null,
    roughness: 0.80,
    metalness: 0.0,
    envMapIntensity: 0,
  });
  woodMat.userData._sharedSingleton = true;
  const frameTex = (() => {
    const W = 32, H = 32;
    const data = new Uint8Array(W * H * 4);
    let s = 9187;
    for (let i = 0; i < W * H; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const d = ((s >>> 24) & 7) - 3;
      data[i * 4 + 0] = Math.max(0, Math.min(255, 0x34 + d));
      data[i * 4 + 1] = Math.max(0, Math.min(255, 0x3a + d));
      data[i * 4 + 2] = Math.max(0, Math.min(255, 0x42 + d));
      data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  })();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: frameTex,
    roughness: 0.66,
    metalness: 0.22,
    envMapIntensity: 0,
  });
  frameMat.userData._sharedSingleton = true;

  _sharedAssets = { woodGeo, frameGeo, woodMat, frameMat };
  return _sharedAssets;
}

// --------------------------------------------------
// 2. 放置 API：单张与合批（统一标记供 finalizeCampusBenches 自动提取精确世界坐标）
// --------------------------------------------------
function _registerBenchCollider(addCollider, x, z, rotY, scale = 1.0) {
  if (typeof addCollider !== 'function') return;
  const hw = (CAMPUS_BENCH_SPEC.width * 0.5 + 0.06) * scale;
  const hd = (CAMPUS_BENCH_SPEC.depth * 0.5 + 0.06) * scale;
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  const ex = hw * c + hd * s;
  const ez = hw * s + hd * c;
  addCollider(x - ex, x + ex, z - ez, z + ez);
}

/**
 * 放置单张全校统一公共座椅
 * @param {THREE.Object3D} parent
 * @param {{ x?:number, y?:number, z?:number, rotY?:number, scale?:number, castShadow?:boolean, addCollider?:Function, name?:string }} spec
 */
export function addCampusBench(parent, spec = {}) {
  const {
    x = 0,
    y = 0,
    z = 0,
    rotY = 0,
    scale = 1.0,
    castShadow = true,
    addCollider = null,
    name = 'Campus_PublicBench',
  } = spec;
  const assets = getCampusBenchSharedAssets();
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  if (scale !== 1.0) g.scale.setScalar(scale);
  g.userData.noBuildingFade = true;
  g.userData._campusBenchSingle = { scale };

  const woodMesh = new THREE.Mesh(assets.woodGeo, assets.woodMat);
  woodMesh.castShadow = castShadow;
  woodMesh.receiveShadow = true;
  woodMesh.userData.noBuildingFade = true;

  const frameMesh = new THREE.Mesh(assets.frameGeo, assets.frameMat);
  frameMesh.castShadow = false;
  frameMesh.receiveShadow = true;
  frameMesh.userData.noBuildingFade = true;

  g.add(woodMesh, frameMesh);
  if (parent) parent.add(g);
  if (addCollider) _registerBenchCollider(addCollider, x, z, rotY, scale);
  return g;
}

/**
 * 合批放置一批全校统一公共座椅（无论多少张，固定仅 2 DrawCall！）
 * @param {THREE.Object3D} parent
 * @param {Array<{ x:number, y?:number, z:number, rotY?:number, scale?:number }>} items
 * @param {{ name?:string, defaultY?:number, castShadow?:boolean, addCollider?:Function }} opts
 */
export function addCampusBenchesBatch(parent, items = [], opts = {}) {
  if (!Array.isArray(items) || !items.length) return null;
  const {
    name = 'Campus_PublicBenches',
    defaultY = 0.08,
    castShadow = true,
    addCollider = null,
  } = opts;
  const assets = getCampusBenchSharedAssets();
  const n = items.length;

  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;

  const woodInst = new THREE.InstancedMesh(assets.woodGeo, assets.woodMat, n);
  woodInst.name = `${name}_Wood`;
  woodInst.castShadow = castShadow;
  woodInst.receiveShadow = true;
  woodInst.userData.noBuildingFade = true;

  const frameInst = new THREE.InstancedMesh(assets.frameGeo, assets.frameMat, n);
  frameInst.name = `${name}_Frame`;
  frameInst.castShadow = false;
  frameInst.receiveShadow = true;
  frameInst.frustumCulled = false;
  frameInst.userData.noBuildingFade = true;

  const dummy = new THREE.Object3D();
  const recorded = [];
  for (let i = 0; i < n; i++) {
    const it = items[i];
    const bx = Number(it.x) || 0;
    const by = Number.isFinite(it.y) ? it.y : defaultY;
    const bz = Number(it.z) || 0;
    const ry = Number(it.rotY) || 0;
    const sc = Number.isFinite(it.scale) && it.scale > 0.2 ? it.scale : 1.0;

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    woodInst.setMatrixAt(i, dummy.matrix);
    frameInst.setMatrixAt(i, dummy.matrix);
    recorded.push({ x: bx, y: by, z: bz, rotY: ry, scale: sc });

    if (addCollider) _registerBenchCollider(addCollider, bx, bz, ry, sc);
  }
  woodInst.instanceMatrix.needsUpdate = true;
  frameInst.instanceMatrix.needsUpdate = true;
  woodInst.computeBoundingSphere();
  frameInst.computeBoundingSphere();

  grp.userData._campusBenchBatch = recorded;
  grp.add(woodInst, frameInst);
  if (parent) parent.add(grp);
  return grp;
}

// --------------------------------------------------
// 3. 校区级交互座位注册表（支持确定性空间座位 ID + 零误差世界矩阵解算）
// --------------------------------------------------
const _benchRegistries = new Map(); // campusId -> { benches: [], seatById: Map<seatId, seatRec> }

function _ensureRegistry(campusId) {
  const cid = String(campusId || 'xueyuanlu');
  let reg = _benchRegistries.get(cid);
  if (!reg) {
    reg = { benches: [], seatById: new Map() };
    _benchRegistries.set(cid, reg);
  }
  return reg;
}

export function resetCampusBenches(campusId) {
  const cid = String(campusId || 'xueyuanlu');
  _benchRegistries.set(cid, { benches: [], seatById: new Map() });
}

export function makeBenchSeatId(wx, wz) {
  const rx = Math.round(wx * 4);
  const rz = Math.round(wz * 4);
  return `sb:${rx}_${rz}`;
}

export function isBenchSeatAction(act) {
  return typeof act === 'string' && CAMPUS_BENCH_SEAT_ID_RE.test(act);
}

/**
 * 扫描已构建好的校区场景树，抽取所有统一公共座椅的世界坐标、正面朝向与双座位锚点
 * @param {THREE.Object3D | Array<THREE.Object3D>} roots
 * @param {string} campusId
 * @param {Function|null} getGroundYFn
 */
export function finalizeCampusBenches(roots, campusId = 'xueyuanlu', getGroundYFn = null) {
  const cid = String(campusId || 'xueyuanlu');
  const reg = { benches: [], seatById: new Map() };
  _benchRegistries.set(cid, reg);

  const rootList = (Array.isArray(roots) ? roots : [roots]).filter(Boolean);
  if (!rootList.length) return { benches: 0, seats: 0 };

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScl = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const localMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const lPos = new THREE.Vector3();
  const lQuat = new THREE.Quaternion();
  const lScl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  // 空间去重（防止同一处重复放置座椅导致双重槽位）
  const dedupBuckets = new Map();
  const isDuplicateBench = (wx, wz) => {
    const gx = Math.floor(wx / 2);
    const gz = Math.floor(wz / 2);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = dedupBuckets.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          if (Math.hypot(list[i].wx - wx, list[i].wz - wz) < 0.85) return true;
        }
      }
    }
    return false;
  };
  const markBenchCoord = (wx, wz) => {
    const key = `${Math.floor(wx / 2)},${Math.floor(wz / 2)}`;
    let list = dedupBuckets.get(key);
    if (!list) {
      list = [];
      dedupBuckets.set(key, list);
    }
    list.push({ wx, wz });
  };

  const registerFromWorldMatrix = (m4, extraScale = 1.0) => {
    m4.decompose(tmpPos, tmpQuat, tmpScl);
    const wx = tmpPos.x;
    const wz = tmpPos.z;
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    if (isDuplicateBench(wx, wz)) return;
    markBenchCoord(wx, wz);

    // 局部 +Z 经世界旋转即为入座面朝方向
    tmpFwd.set(0, 0, 1).applyQuaternion(tmpQuat);
    const facingYaw = Math.atan2(tmpFwd.x, tmpFwd.z);
    const scale = Math.max(0.5, Math.min(1.6, ((tmpScl.x + tmpScl.z) * 0.5) * (extraScale || 1.0)));

    let wy = tmpPos.y;
    if (!Number.isFinite(wy) || wy < 0.005) {
      wy = typeof getGroundYFn === 'function' ? getGroundYFn(wx, wz) : 0.08;
    }

    const sinY = Math.sin(facingYaw);
    const cosY = Math.cos(facingYaw);
    const benchIdx = reg.benches.length;
    const benchId = `${cid}_b${benchIdx}`;
    const seats = [];

    for (let si = 0; si < CAMPUS_BENCH_SPEC.seatOffsetsX.length; si++) {
      const lx = CAMPUS_BENCH_SPEC.seatOffsetsX[si] * scale;
      const lz = CAMPUS_BENCH_SPEC.seatLocalZ * scale;
      const sx = wx + lx * cosY + lz * sinY;
      const sz = wz - lx * sinY + lz * cosY;
      const standDist = CAMPUS_BENCH_SPEC.standLocalZ * scale;
      const standX = wx + lx * cosY + standDist * sinY;
      const standZ = wz - lx * sinY + standDist * cosY;

      let seatId = makeBenchSeatId(sx, sz);
      // 极端重合防护（正常 0.25m 量化下双座间距 3.52 格永不冲突）
      if (reg.seatById.has(seatId)) {
        const altRx = Math.round(sx * 4) + (si === 0 ? -1 : 1);
        const altRz = Math.round(sz * 4);
        seatId = `sb:${altRx}_${altRz}`;
      }

      const seatRec = {
        seatId,
        benchId,
        seatIdx: si,
        campusId: cid,
        wx: sx,
        wy,
        wz: sz,
        facingYaw,
        standX,
        standZ,
      };
      seats.push(seatRec);
      reg.seatById.set(seatId, seatRec);
    }

    reg.benches.push({
      benchId,
      campusId: cid,
      wx,
      wy,
      wz,
      facingYaw,
      scale,
      seats,
    });
  };

  for (let r = 0; r < rootList.length; r++) {
    const root = rootList[r];
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (!obj || !obj.userData) return;
      if (obj.userData._campusBenchSingle) {
        registerFromWorldMatrix(obj.matrixWorld, 1.0);
      } else if (Array.isArray(obj.userData._campusBenchBatch)) {
        const items = obj.userData._campusBenchBatch;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          lPos.set(it.x, it.y, it.z);
          lQuat.setFromAxisAngle(yAxis, it.rotY || 0);
          lScl.setScalar(it.scale || 1.0);
          localMat.compose(lPos, lQuat, lScl);
          worldMat.multiplyMatrices(obj.matrixWorld, localMat);
          registerFromWorldMatrix(worldMat, 1.0);
        }
      }
    });
  }

  return { benches: reg.benches.length, seats: reg.seatById.size };
}

/**
 * 查找玩家附近最近的公共座椅与可用空位
 * @param {string} campusId
 * @param {number} px
 * @param {number} py
 * @param {number} pz
 * @param {(seat:object)=>boolean|null} isSeatOccupiedFn
 * @param {number} maxDist
 */
export function findNearbyBench(campusId, px, py, pz, isSeatOccupiedFn = null, maxDist = CAMPUS_BENCH_SPEC.interactRadius) {
  const reg = _benchRegistries.get(String(campusId || 'xueyuanlu'));
  if (!reg || !reg.benches.length) return null;

  let best = null;
  let bestDist = maxDist;

  for (let i = 0; i < reg.benches.length; i++) {
    const b = reg.benches[i];
    if (Math.abs((py ?? 0.08) - b.wy) > 1.65) continue;
    const dx = px - b.wx;
    const dz = pz - b.wz;
    if (Math.abs(dx) > maxDist + 1.0 || Math.abs(dz) > maxDist + 1.0) continue;

    // 距离取玩家到两个座位中较近者的距离（靠近长椅任意一端都能自然触发！）
    let nearSeatDist = Math.hypot(dx, dz);
    for (let si = 0; si < b.seats.length; si++) {
      const s = b.seats[si];
      const sd = Math.hypot(px - s.wx, pz - s.wz);
      if (sd < nearSeatDist) nearSeatDist = sd;
    }
    if (nearSeatDist > bestDist) continue;

    let bestFreeSeat = null;
    let bestFreeDist = Infinity;
    let freeCount = 0;
    for (let si = 0; si < b.seats.length; si++) {
      const s = b.seats[si];
      const occ = typeof isSeatOccupiedFn === 'function' ? Boolean(isSeatOccupiedFn(s)) : false;
      if (!occ) {
        freeCount++;
        const sd = Math.hypot(px - s.wx, pz - s.wz);
        if (sd < bestFreeDist) {
          bestFreeDist = sd;
          bestFreeSeat = s;
        }
      }
    }

    bestDist = nearSeatDist;
    best = {
      bench: b,
      seat: bestFreeSeat,
      freeCount,
      occupiedCount: b.seats.length - freeCount,
      totalSeats: b.seats.length,
      allFull: freeCount === 0,
      dist: nearSeatDist,
    };
  }

  return best;
}

export function getBenchSeatById(campusId, seatId) {
  if (!seatId) return null;
  const reg = _benchRegistries.get(String(campusId || 'xueyuanlu'));
  if (!reg) return null;
  return reg.seatById.get(String(seatId)) || null;
}

export function getCampusBenchStats(campusId) {
  const reg = _benchRegistries.get(String(campusId || 'xueyuanlu'));
  return {
    benches: reg ? reg.benches.length : 0,
    seats: reg ? reg.seatById.size : 0,
  };
}

export function getCampusBenchList(campusId) {
  const reg = _benchRegistries.get(String(campusId || 'xueyuanlu'));
  return reg ? reg.benches : [];
}
