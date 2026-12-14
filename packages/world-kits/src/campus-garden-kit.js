import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  CAMPUS_LAWN_MAT,
  CAMPUS_CURB_GRAY_MAT,
  createCampusPixelCanopyGeometry,
} from './campus-materials.js';

/**
 * 开源全国虚拟校园 · 标准 3D 庭院绿化与微景观原语库（campus-garden-kit.js v1.0）
 * 与 campus-arch-kit.js 姊妹同构，解决天井/内院绿化「空、平、无包边、断头路、不居中、塑料感」五大顽疾：
 *
 * 1. 四套看图自选绿地包边方案（GARDEN_EDGE_STYLES，纳入必检项！）：
 *    - 'raised_curb'      ：立体花岗岩/白石路缘包边（对齐学院路标准，连续斜接 100% 零缺口）
 *    - 'flush_color_band' ：齐平变色石材收边带（对齐杭州南侧标准，不凸起但以深暖灰变色镶边界定边界）
 *    - 'seat_wall'        ：45cm 高现代石材坐凳矮墙花池（科研楼/山地台地种植池兼休憩长凳）
 *    - 'steel_edging'     ：极简暗炭细钢板收边（枯山水/美术馆极简庭院）
 * 2. 平滑有机曲线绿地（≥64 段 Catmull-Rom，告别锯齿多边形）+ 柔和微地形草丘；
 * 3. 中轴锁死联通步径（主石径与中心深色玄武岩镶带共用唯一样条中心线与法线，100.0% 数学居中、零断头路）；
 * 4. 四级植物群落合批（乔木 → 多色低模灌木团 → 3D 立体像素草簇与克制野花 → 景石）+ 格栅廊亭与庭院家具；
 * 5. 内建 7 项庭院绿化逻辑自动体检器（auditCourtyard）：
 *    断头路 / 镶带偏心 / 缺失绿地包边 / 尖角草坪 / 天井未居中或未靠边 / 树木构筑物堵门撞墙 / 包边样式不统一。
 */

// ==================================================
// 1. 绿地包边方案体系 + 庭院风格预设
// ==================================================
export const GARDEN_EDGE_STYLES = Object.freeze({
  raised_curb: {
    id: 'raised_curb',
    label: '立体花岗岩路缘包边（学院路标准：连续斜接微凸石缘）',
    width: 0.24,
    height: 0.145,
    topOffset: 0.068, // 略高出草面 ~6.8cm，水彩描边清晰利落
    capH: 0.0,
    color: 0xd4d2ca,
  },
  flush_color_band: {
    id: 'flush_color_band',
    label: '齐平变色石材收边带（杭州南广场标准：无凸起、变色镶边界定）',
    width: 0.34,
    height: 0.055,
    topOffset: 0.012, // 仅比草面高 1.2cm 防共面闪烁，视觉上与地坪齐平变色！
    capH: 0.0,
    color: 0x8e9298,
  },
  seat_wall: {
    id: 'seat_wall',
    label: '现代石材坐凳矮墙花池（46cm 高种植池兼休憩坐凳）',
    width: 0.44,
    height: 0.46,
    topOffset: 0.36,
    capH: 0.08,
    color: 0x70747b,
  },
  steel_edging: {
    id: 'steel_edging',
    label: '极简深炭细钢板收边（枯山水/美术馆极简庭院）',
    width: 0.09,
    height: 0.095,
    topOffset: 0.032,
    capH: 0.0,
    color: 0x454a52,
  },
});

export const GARDEN_PRESETS = Object.freeze({
  modern_courtyard: {
    id: 'modern_courtyard',
    label: '现代科研/教学合院（流畅曲线绿岛 + 立体石缘/变色带 + 中心格栅亭 + 四级群落）',
    defaultEdge: 'raised_curb',
  },
  classic_quad: {
    id: 'classic_quad',
    label: '传统高校轴线方庭（对称十字园路 + 规则石缘绿篱 + 中央圆坛）',
    defaultEdge: 'raised_curb',
  },
  jiangnan_water: {
    id: 'jiangnan_water',
    label: '江南水院/枯山水（齐平变色石带/暗钢收边 + 叠石 + 红枫垂柳）',
    defaultEdge: 'flush_color_band',
  },
  hillside_terrace_garden: {
    id: 'hillside_terrace_garden',
    label: '山地丘陵台地花园（石材坐凳种植池 + 跌级灌木花境）',
    defaultEdge: 'seat_wall',
  },
});

/**
 * 看图选绿地包边判定器
 * @param {object} [cue]
 * @param {string} [cue.photoCue='raised_curb']
 */
export function recommendGardenEdge({ photoCue = 'raised_curb' } = {}) {
  const c = String(photoCue || 'raised_curb').toLowerCase();
  if (/flush|flat|color_band|变色|齐平|无凸起|南广场/.test(c)) return GARDEN_EDGE_STYLES.flush_color_band;
  if (/seat|bench|wall|planter|坐凳|花池|矮墙|台地/.test(c)) return GARDEN_EDGE_STYLES.seat_wall;
  if (/steel|metal|zen|minimal|枯山水|钢板|极简/.test(c)) return GARDEN_EDGE_STYLES.steel_edging;
  return GARDEN_EDGE_STYLES.raised_curb;
}

// ==================================================
// 2. 纯数学几何辅助（平滑 Catmull-Rom 曲线、连续斜接闭合包边、共中轴双层园路、点在多边形内）
// ==================================================
function _mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _pointInPolyXZ(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-10) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function _distToPolyEdgeXZ(px, pz, poly) {
  let minD2 = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0], az = poly[j][1];
    const bx = poly[i][0], bz = poly[i][1];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const ex = ax + dx * t - px;
    const ez = az + dz * t - pz;
    const d2 = ex * ex + ez * ez;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function _signedAreaXZ(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += (poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]);
  }
  return a * 0.5;
}

function _sampleClosedSmoothXZ(ctrlPts, segments = 64) {
  const curve = new THREE.CatmullRomCurve3(
    ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'centripetal',
    0.5
  );
  const raw = curve.getPoints(Math.max(36, segments));
  // 去除末尾与首点重合的冗余点
  if (raw.length > 2 && raw[0].distanceTo(raw[raw.length - 1]) < 1e-4) raw.pop();
  const pts = raw.map((v) => [v.x, v.z]);
  // 统一绕序为顺时针（XZ 平面 signedArea > 0 时右法线朝外），确保包边斜接方向 100% 一致
  if (_signedAreaXZ(pts) < 0) pts.reverse();
  return pts;
}

function _sampleOpenSmoothXZ(ctrlPts, samples = 48) {
  if (ctrlPts.length <= 2) {
    const [a, b] = ctrlPts;
    const n = Math.max(8, samples);
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }
  const curve = new THREE.CatmullRomCurve3(
    ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
    0.5
  );
  return curve.getPoints(Math.max(16, samples)).map((v) => [v.x, v.z]);
}

function _buildExtrudedPolyGeo(polyXZ, topY, thickness) {
  const shape = new THREE.Shape();
  shape.moveTo(polyXZ[0][0], -polyXZ[0][1]);
  for (let i = 1; i < polyXZ.length; i++) {
    shape.lineTo(polyXZ[i][0], -polyXZ[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, topY - thickness, 0);
  // 统一世界比例 UV（与全校 CAMPUS_LAWN_MAT / 世界石材贴图严格 1:1 同尺度！）
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.0833, pos.getZ(i) * 0.0833);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * 构建闭合光滑曲线的「连续斜接 3D 环带几何」（用于绿地包边 / 齐平变色带 / 坐凳矮墙，零接缝零叠面！）
 */
function _buildClosedLoopBandGeo(polyXZ, innerOffset, outerOffset, yBot, yTop) {
  const n = polyXZ.length;
  const inner = [];
  const outer = [];
  for (let i = 0; i < n; i++) {
    const prev = polyXZ[(i - 1 + n) % n];
    const curr = polyXZ[i];
    const next = polyXZ[(i + 1) % n];
    let t1x = curr[0] - prev[0], t1z = curr[1] - prev[1];
    let t2x = next[0] - curr[0], t2z = next[1] - curr[1];
    const l1 = Math.hypot(t1x, t1z) || 1;
    const l2 = Math.hypot(t2x, t2z) || 1;
    t1x /= l1; t1z /= l1;
    t2x /= l2; t2z /= l2;
    // 顺时针绕序（signedArea > 0）：左法线 (tz, -tx) 指向外侧
    const n1x = t1z, n1z = -t1x;
    const n2x = t2z, n2z = -t2x;
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz);
    let scale = 1.0;
    if (ml < 1e-4) {
      mx = n1x; mz = n1z;
    } else {
      mx /= ml; mz /= ml;
      const dot = mx * n1x + mz * n1z;
      scale = Math.min(2.2, 1.0 / Math.max(0.45, dot));
    }
    inner.push([curr[0] + mx * innerOffset * scale, curr[1] + mz * innerOffset * scale]);
    outer.push([curr[0] + mx * outerOffset * scale, curr[1] + mz * outerOffset * scale]);
  }

  const positions = [];
  const uvs = [];
  const indices = [];
  const pushQuad = (a, b, c, d, u0, u1) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  let accU = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const segLen = Math.hypot(polyXZ[j][0] - polyXZ[i][0], polyXZ[j][1] - polyXZ[i][1]);
    const u0 = accU * 0.5;
    accU += segLen;
    const u1 = accU * 0.5;
    const i0 = inner[i], i1 = inner[j];
    const o0 = outer[i], o1 = outer[j];
    // 顶面（法线 +Y）
    pushQuad([i0[0], yTop, i0[1]], [i1[0], yTop, i1[1]], [o1[0], yTop, o1[1]], [o0[0], yTop, o0[1]], u0, u1);
    // 外立面
    pushQuad([o0[0], yTop, o0[1]], [o1[0], yTop, o1[1]], [o1[0], yBot, o1[1]], [o0[0], yBot, o0[1]], u0, u1);
    // 内立面
    pushQuad([i1[0], yTop, i1[1]], [i0[0], yTop, i0[1]], [i0[0], yBot, i0[1]], [i1[0], yBot, i1[1]], u0, u1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 从同一条采样中心线生成「带平滑斜接的 3D 步径条带几何」（保证外宽白石道与内窄玄武岩带 100.0% 数学居中！）
 */
function _buildRibbonFromCenterline(centerPts, halfW, topY, thickness) {
  const n = centerPts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const pPrev = centerPts[Math.max(0, i - 1)];
    const pCurr = centerPts[i];
    const pNext = centerPts[Math.min(n - 1, i + 1)];
    let tx = pNext[0] - pPrev[0];
    let tz = pNext[1] - pPrev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    left.push([pCurr[0] + nx * halfW, pCurr[1] + nz * halfW]);
    right.push([pCurr[0] - nx * halfW, pCurr[1] - nz * halfW]);
  }
  const poly = [...left, ...right.reverse()];
  return _buildExtrudedPolyGeo(poly, topY, thickness);
}

function _distToPolylineXZ(px, pz, pts) {
  let minD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const ex = ax + dx * t - px;
    const ez = az + dz * t - pz;
    const d2 = ex * ex + ez * ez;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

// ==================================================
// 3. 庭院材质包工厂
// ==================================================
export function createGardenPalette({ disposable = true, MAT = null, overrides = {} } = {}) {
  const mk = (opts) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0, envMapIntensity: 0, ...opts });
    if (disposable) m.userData._disposableCampusMat = true;
    return m;
  };
  const hex = {
    curbLight:   0xd8d5cd,
    curbFlush:   0x8a8f96,
    seatWall:    0x6b6f76,
    steelEdge:   0x454a52,
    pavingLight: 0xdad7cf,
    basaltBand:  0x52575f,
    woodWarm:    0xb07e52,
    steelDark:   0x464d56,
    bollardMetal:0xb6bec6,
    bollardGlow: 0xffe4a8,
    boulder:     0x7f8285,
    grassBlade:  0x5e9a42,
    ...overrides,
  };
  return {
    lawnMat:      MAT?.lawnSoft || CAMPUS_LAWN_MAT,
    lawnMoundMat: mk({ color: 0x629e44, roughness: 0.92 }),
    curbRaised:   CAMPUS_CURB_GRAY_MAT || mk({ color: hex.curbLight, roughness: 0.88 }),
    curbFlush:    mk({ color: hex.curbFlush, roughness: 0.90 }),
    seatWall:     mk({ color: hex.seatWall, roughness: 0.92 }),
    steelEdge:    mk({ color: hex.steelEdge, roughness: 0.84 }),
    pavingLight:  MAT?.pavingLight || mk({ color: hex.pavingLight, roughness: 0.88 }),
    basaltBand:   MAT?.basaltBand  || mk({ color: hex.basaltBand, roughness: 0.90 }),
    woodWarm:     mk({ color: hex.woodWarm, roughness: 0.84 }),
    steelDark:    mk({ color: hex.steelDark, roughness: 0.78, metalness: 0.08 }),
    bollardMetal: mk({ color: hex.bollardMetal, roughness: 0.72, metalness: 0.12 }),
    bollardGlow:  mk({ color: hex.bollardGlow, emissive: 0xffd27d, emissiveIntensity: 0.45, roughness: 0.65 }),
    boulder:      mk({ color: hex.boulder, roughness: 0.92, flatShading: true }),
    grassBlade:   mk({ color: 0xffffff, roughness: 0.90, side: THREE.DoubleSide }),
    flowerMat:    mk({ color: 0xffffff, roughness: 0.76, flatShading: true }),
    shrubMat:     mk({ color: 0xffffff, vertexColors: true, roughness: 0.88, shadowSide: THREE.DoubleSide }),
  };
}

// ==================================================
// 4. 核心庭院绿化构造器：createGardenKitBuilder
// ==================================================
export function createGardenKitBuilder(parent, {
  name = 'GardenKit_Courtyard',
  originX = 0,
  originZ = 0,
  rotY = 0,
  courtyardBounds = null, // { x0, x1, z0, z1 }（局部坐标，用于自动核查绿化居中/靠边与防撞墙！）
  palette = null,
  MAT = null,
  disposable = true,
  addCollider = null,
  addTree = null,
} = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(originX, 0, originZ);
  if (rotY) group.rotation.y = rotY;
  group.userData.noBuildingFade = true;
  if (parent) parent.add(group);

  const P = palette || createGardenPalette({ disposable, MAT });
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const localToWorld = (lx, lz) => [
    originX + lx * cosR + lz * sinR,
    originZ - lx * sinR + lz * cosR,
  ];

  // 分桶实例化合批（盒子 / 圆柱 / 灌木 / 3D 草簇 / 野花 / 景石）
  const boxBuckets = new Map();
  const shrubs = [];    // { x, y, z, sx, sy, sz, ry, hex }
  const grassTufts = []; // { x, y, z, s, ry, hex }
  const flowers = [];   // { x, y, z, s, ry, hex }
  const boulders = [];  // { x, y, z, sx, sy, sz, rx, ry, rz }
  const directMeshes = [];

  // 庭院拓扑登记表（用于 7 项自动化绿化逻辑体检！）
  const topo = {
    bounds: courtyardBounds,
    anchors: [],   // { id, x, z, radius, kind }（'stair' | 'door' | 'lobby' | 'plaza'）
    lawns: [],     // { id, poly, x0, x1, z0, z1, cx, cz, edgeStyle, segments, intentionalOffset, intentionalVariant }
    paths: [],     // { id, centerPts, width, centerBandW, centerBandDrift, startPt, endPt, intentionalDeadEnd }
    plazas: [],    // { id, cx, cz, rx, rz }
    pavilions: [], // { id, cx, cz, w, d }
    trees: [],     // { x, z, scale, species }
  };

  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scl = new THREE.Vector3();

  function _addBox(x, y, z, w, h, d, mat, { castShadow = true, receiveShadow = true, rx = 0, ry = 0, rz = 0 } = {}) {
    if (!mat || w <= 0.001 || h <= 0.001 || d <= 0.001) return;
    const key = `${mat.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
    let b = boxBuckets.get(key);
    if (!b) {
      b = { mat, castShadow, receiveShadow, mats: [] };
      boxBuckets.set(key, b);
    }
    _pos.set(x, y, z);
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _scl.set(w, h, d);
    _m4.compose(_pos, _quat, _scl);
    b.mats.push(_m4.clone());
  }

  function _addLocalCollider(x0, x1, z0, z1) {
    if (!addCollider) return;
    const [wx0, wz0] = localToWorld(x0, z0);
    const [wx1, wz1] = localToWorld(x1, z1);
    addCollider(Math.min(wx0, wx1), Math.max(wx0, wx1), Math.min(wz0, wz1), Math.max(wz0, wz1));
  }

  /**
   * 登记庭院动线锚点（楼梯落脚点、1F 玻璃门厅、连廊入口、广场节点）
   */
  function registerAnchor({ id = '', x, z, radius = 2.6, kind = 'door' }) {
    const rec = { id: id || `anchor_${topo.anchors.length}`, x, z, radius, kind };
    topo.anchors.push(rec);
    return rec;
  }

  /**
   * 原语 G1：平滑有机曲线绿地 + 必配连续斜接包边（支持立体石缘 / 齐平变色带 / 坐凳矮墙 / 暗钢收边！）
   */
  function addSmoothLawnBed({
    id = '',
    pts,
    edgeStyle = 'raised_curb', // 'raised_curb' | 'flush_color_band' | 'seat_wall' | 'steel_edging'
    topY = 0.110,
    thickness = 0.055,
    segments = 72,
    moundH = 0.0,       // 可选柔和生态微草丘高度（如 0.12m，向内柔和收缩 2.2m，立体不生硬）
    moundScale = 0.72,
    intentionalOffset = false,
    intentionalVariant = false,
  }) {
    const smoothPoly = _sampleClosedSmoothXZ(pts, segments);
    // 1. 主体光滑曲线像素草坪
    const lawnGeo = _buildExtrudedPolyGeo(smoothPoly, topY, thickness);
    const lawnMesh = new THREE.Mesh(lawnGeo, P.lawnMat);
    lawnMesh.receiveShadow = true;
    lawnMesh.castShadow = false;
    lawnMesh.userData.noBuildingFade = true;
    group.add(lawnMesh);
    directMeshes.push(lawnMesh);

    // 2. 连续斜接绿地包边（按写真模式选择立体石缘/齐平变色带/坐凳矮墙/细钢板）
    const eSpec = GARDEN_EDGE_STYLES[edgeStyle] || null;
    if (eSpec) {
      const edgeMat = edgeStyle === 'flush_color_band'
        ? P.curbFlush
        : (edgeStyle === 'seat_wall' ? P.seatWall : (edgeStyle === 'steel_edging' ? P.steelEdge : P.curbRaised));
      const yTop = topY + eSpec.topOffset;
      const yBot = Math.max(0.04, yTop - eSpec.height);
      const innerOff = -0.02; // 微嵌入草坪边沿 2cm 杜绝白缝！
      const outerOff = eSpec.width;
      const curbGeo = _buildClosedLoopBandGeo(smoothPoly, innerOff, outerOff, yBot, yTop);
      const curbMesh = new THREE.Mesh(curbGeo, edgeMat);
      curbMesh.castShadow = edgeStyle === 'seat_wall';
      curbMesh.receiveShadow = true;
      curbMesh.userData.noBuildingFade = true;
      group.add(curbMesh);
      directMeshes.push(curbMesh);

      if (eSpec.capH > 0.01) {
        const capGeo = _buildClosedLoopBandGeo(smoothPoly, innerOff - 0.04, outerOff + 0.04, yTop, yTop + eSpec.capH);
        const capMesh = new THREE.Mesh(capGeo, P.curbRaised);
        capMesh.castShadow = false;
        capMesh.receiveShadow = true;
        capMesh.userData.noBuildingFade = true;
        group.add(capMesh);
        directMeshes.push(capMesh);
      }
    }

    // 计算包围盒与几何中心
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [px, pz] of smoothPoly) {
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (pz < z0) z0 = pz;
      if (pz > z1) z1 = pz;
    }
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;

    // 3. 可选柔和微草丘（居中收缩，赋予草坪温润层次感）
    if (moundH > 0.02) {
      const moundPoly = smoothPoly.map(([px, pz]) => [
        cx + (px - cx) * moundScale,
        cz + (pz - cz) * moundScale,
      ]);
      const moundGeo = _buildExtrudedPolyGeo(moundPoly, topY + moundH, moundH + 0.02);
      const moundMesh = new THREE.Mesh(moundGeo, P.lawnMat);
      moundMesh.receiveShadow = true;
      moundMesh.castShadow = false;
      moundMesh.userData.noBuildingFade = true;
      group.add(moundMesh);
      directMeshes.push(moundMesh);
    }

    const lRec = {
      id: id || `lawn_${topo.lawns.length}`,
      poly: smoothPoly,
      x0, x1, z0, z1, cx, cz,
      topY,
      moundH,
      edgeStyle: eSpec ? eSpec.id : 'none',
      segments: smoothPoly.length,
      intentionalOffset: !!intentionalOffset,
      intentionalVariant: !!intentionalVariant,
    };
    topo.lawns.push(lRec);
    return lRec;
  }

  /**
   * 原语 G2：中轴锁死联通步径（外白石主路 + 中心玄武岩镶带共用完全一致的中心样条与法线，100.0% 数学居中、零断头！）
   */
  function addConnectedPath({
    id = '',
    pts,
    width = 4.6,
    centerBandW = 1.6,
    topY = 0.138,
    thickness = 0.032,
    samples = 48,
    outerMat = P.pavingLight,
    bandMat = P.basaltBand,
    intentionalDeadEnd = false,
  }) {
    const centerPts = _sampleOpenSmoothXZ(pts, samples);
    const outerGeo = _buildRibbonFromCenterline(centerPts, width * 0.5, topY, thickness);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.receiveShadow = true;
    outerMesh.castShadow = false;
    outerMesh.userData.noBuildingFade = true;
    group.add(outerMesh);
    directMeshes.push(outerMesh);

    if (centerBandW > 0.1 && bandMat) {
      // 严守 +2.8cm 抗闪烁高差，且与外主路完全同源中心线（数学偏心误差 === 0.000m！）
      const bandGeo = _buildRibbonFromCenterline(centerPts, centerBandW * 0.5, topY + 0.028, 0.028);
      const bandMesh = new THREE.Mesh(bandGeo, bandMat);
      bandMesh.receiveShadow = true;
      bandMesh.castShadow = false;
      bandMesh.userData.noBuildingFade = true;
      group.add(bandMesh);
      directMeshes.push(bandMesh);
    }

    const pRec = {
      id: id || `path_${topo.paths.length}`,
      centerPts,
      width,
      centerBandW,
      centerBandDrift: 0.0, // 共用唯一中心样条保证数学零偏心！
      startPt: centerPts[0],
      endPt: centerPts[centerPts.length - 1],
      intentionalDeadEnd: !!intentionalDeadEnd,
    };
    topo.paths.push(pRec);
    return pRec;
  }

  /**
   * 原语 G3：居中圆/椭圆庭院核心节点广场（自动注册为步径汇合锚点，配齐平同心深灰装饰环！）
   */
  function addPlazaHub({
    id = '',
    cx, cz,
    rx = 7.6,
    rz = 7.6,
    topY = 0.146,
    thickness = 0.04,
    ringBandW = 0.85,
    segments = 48,
  }) {
    const poly = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      poly.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
    }
    const hubGeo = _buildExtrudedPolyGeo(poly, topY, thickness);
    const hubMesh = new THREE.Mesh(hubGeo, P.pavingLight);
    hubMesh.receiveShadow = true;
    hubMesh.castShadow = false;
    hubMesh.userData.noBuildingFade = true;
    group.add(hubMesh);
    directMeshes.push(hubMesh);

    if (ringBandW > 0.1) {
      const ringGeo = _buildClosedLoopBandGeo(poly, -ringBandW - 0.55, -0.55, topY - 0.005, topY + 0.024);
      const ringMesh = new THREE.Mesh(ringGeo, P.basaltBand);
      ringMesh.receiveShadow = true;
      ringMesh.castShadow = false;
      ringMesh.userData.noBuildingFade = true;
      group.add(ringMesh);
      directMeshes.push(ringMesh);
    }

    const rec = { id: id || `plaza_${topo.plazas.length}`, cx, cz, rx, rz };
    topo.plazas.push(rec);
    registerAnchor({ id: `${rec.id}_hub`, x: cx, z: cz, radius: Math.max(rx, rz) + 0.6, kind: 'plaza' });
    return rec;
  }

  /**
   * 原语 G4：精工现代钢木格栅庭院廊亭（两级石台基 + 纤细深钢方柱 + 暖木百叶格栅光影顶 + 内置休憩木石坐凳！）
   */
  function addCourtyardPavilion({
    id = '',
    cx, cz,
    w = 6.2,
    d = 5.4,
    h = 3.25,
    baseY = 0.146,
  }) {
    // 1. 两级优雅花岗岩台基（防积水、显层次，零粗糙大方块）
    _addBox(cx, baseY + 0.08, cz, w + 0.9, 0.16, d + 0.9, P.curbRaised, { castShadow: false, receiveShadow: true });
    _addBox(cx, baseY + 0.22, cz, w + 0.1, 0.14, d + 0.1, P.pavingLight, { castShadow: false, receiveShadow: true });
    const floorY = baseY + 0.29;
    const colH = h - 0.29;

    // 2. 四角纤细深炭钢方柱（+ 底部精致钢脚座）
    const hx = w * 0.5 - 0.36;
    const hz = d * 0.5 - 0.36;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * hx;
        const pz = cz + sz * hz;
        _addBox(px, floorY + 0.06, pz, 0.30, 0.12, 0.30, P.steelDark, { castShadow: false, receiveShadow: true });
        _addBox(px, floorY + colH * 0.5, pz, 0.18, colH, 0.18, P.steelDark, { castShadow: true, receiveShadow: true });
      }
    }

    // 3. 顶部深钢环梁框 + 9 根暖原木镂空格栅遮阳肋（在台面上投下通透的条纹建筑光影！）
    const roofY = baseY + h;
    const rw = w + 0.75;
    const rd = d + 0.75;
    _addBox(cx, roofY, cz - rd * 0.5 + 0.11, rw, 0.22, 0.22, P.steelDark, { castShadow: true, receiveShadow: true });
    _addBox(cx, roofY, cz + rd * 0.5 - 0.11, rw, 0.22, 0.22, P.steelDark, { castShadow: true, receiveShadow: true });
    _addBox(cx - rw * 0.5 + 0.11, roofY, cz, 0.22, 0.22, rd - 0.44, P.steelDark, { castShadow: true, receiveShadow: true });
    _addBox(cx + rw * 0.5 - 0.11, roofY, cz, 0.22, 0.22, rd - 0.44, P.steelDark, { castShadow: true, receiveShadow: true });
    const slats = 9;
    for (let i = 0; i < slats; i++) {
      const sx = cx - (rw - 0.72) * 0.5 + ((rw - 0.72) * i) / (slats - 1);
      _addBox(sx, roofY - 0.01, cz, 0.14, 0.16, rd - 0.38, P.woodWarm, { castShadow: i % 2 === 0, receiveShadow: true });
    }

    // 4. 亭内南北对称内嵌暖木长凳（东/西通透贯通主步道不挡行！）
    for (const sz of [-1, 1]) {
      const bz = cz + sz * (hz - 0.12);
      _addBox(cx, floorY + 0.42, bz, w - 1.5, 0.08, 0.50, P.woodWarm, { castShadow: false, receiveShadow: true });
      for (const lx of [-1.45, 1.45]) {
        _addBox(cx + lx, floorY + 0.20, bz, 0.10, 0.40, 0.42, P.steelDark, { castShadow: false, receiveShadow: true });
      }
    }

    // 四角柱微碰撞（保留亭内通透可穿行或轻避角柱）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * hx, pz = cz + sz * hz;
        _addLocalCollider(px - 0.22, px + 0.22, pz - 0.22, pz + 0.22);
      }
    }

    const pRec = { id: id || `pavilion_${topo.pavilions.length}`, cx, cz, w, d };
    topo.pavilions.push(pRec);
    return pRec;
  }

  /**
   * 原语 G5：四级植物群落自动落位（乔木 + 树下多色灌木团 + 3D 立体像素草簇与野花 + 景石，严避路径/墙体/门口！）
   */
  function addPlantingGroup({
    lawnId,
    trees = [],         // [{ x, z, scale, species }]（局部坐标）
    shrubClusters = 6,
    grassCount = 48,
    flowerCount = 24,
    boulderCount = 2,
    seed = 101,
  }) {
    const lawn = topo.lawns.find((l) => l.id === lawnId) || topo.lawns[topo.lawns.length - 1];
    if (!lawn) return;
    const rnd = _mulberry32(seed);
    const poly = lawn.poly;

    const isClearOfPaths = (px, pz, pad = 0.55) => {
      for (const pa of topo.paths) {
        if (_distToPolylineXZ(px, pz, pa.centerPts) < pa.width * 0.5 + pad) return false;
      }
      for (const pl of topo.plazas) {
        const dx = (px - pl.cx) / (pl.rx + pad);
        const dz = (pz - pl.cz) / (pl.rz + pad);
        if (dx * dx + dz * dz < 1.0) return false;
      }
      return true;
    };

    const sampleInside = (edgeMargin = 0.65, maxTry = 40) => {
      for (let k = 0; k < maxTry; k++) {
        const px = lawn.x0 + rnd() * (lawn.x1 - lawn.x0);
        const pz = lawn.z0 + rnd() * (lawn.z1 - lawn.z0);
        if (!_pointInPolyXZ(px, pz, poly)) continue;
        if (_distToPolyEdgeXZ(px, pz, poly) < edgeMargin) continue;
        if (!isClearOfPaths(px, pz, 0.45)) continue;
        return [px, pz];
      }
      return null;
    };

    const shrubPalette = [0x3d7334, 0x4f8a3e, 0x629e4a, 0x487d3c, 0x73a854];
    const grassPalette = [0x58963c, 0x69aa48, 0x4d8736, 0x7ab852];
    const flowerPalette = [0xf7f1dc, 0xecc96e, 0xd4a4e2, 0xf2b594];

    // 1. 乔木（转发到统一 CozyTrees 管线）+ 每棵树下自动配 3–4 丛托脚低灌木消除秃树干感！
    for (const tr of trees) {
      const [wx, wz] = localToWorld(tr.x, tr.z);
      if (addTree) addTree(wx, wz, tr.scale ?? 1.0, false, tr.species ?? null);
      topo.trees.push({ x: tr.x, z: tr.z, scale: tr.scale ?? 1.0, species: tr.species ?? null });

      const baseShrubs = 3 + (rnd() > 0.5 ? 1 : 0);
      for (let s = 0; s < baseShrubs; s++) {
        const ang = (s / baseShrubs) * Math.PI * 2 + rnd() * 0.7;
        const r = 1.05 + rnd() * 0.85;
        const sx = tr.x + Math.cos(ang) * r;
        const sz = tr.z + Math.sin(ang) * r;
        if (!_pointInPolyXZ(sx, sz, poly) || _distToPolyEdgeXZ(sx, sz, poly) < 0.45) continue;
        if (!isClearOfPaths(sx, sz, 0.35)) continue;
        const rad = 0.58 + rnd() * 0.34;
        shrubs.push({
          x: sx, y: lawn.topY + lawn.moundH * 0.5, z: sz,
          sx: rad * (1.0 + rnd() * 0.25), sy: rad * (0.62 + rnd() * 0.18), sz: rad * (1.0 + rnd() * 0.25),
          ry: rnd() * Math.PI * 2,
          hex: shrubPalette[Math.floor(rnd() * shrubPalette.length)],
        });
      }
    }

    // 2. 组团观赏灌木球（3 球一团，沿绿岛转角与微丘自然错落）
    for (let c = 0; c < shrubClusters; c++) {
      const center = sampleInside(0.95);
      if (!center) continue;
      const count = 2 + Math.floor(rnd() * 2);
      for (let j = 0; j < count; j++) {
        const ang = rnd() * Math.PI * 2;
        const dist = j === 0 ? 0 : (0.55 + rnd() * 0.65);
        const sx = center[0] + Math.cos(ang) * dist;
        const sz = center[1] + Math.sin(ang) * dist;
        if (!_pointInPolyXZ(sx, sz, poly) || _distToPolyEdgeXZ(sx, sz, poly) < 0.45) continue;
        if (!isClearOfPaths(sx, sz, 0.35)) continue;
        const rad = 0.52 + rnd() * 0.36;
        shrubs.push({
          x: sx, y: lawn.topY + lawn.moundH * 0.35, z: sz,
          sx: rad * 1.15, sy: rad * 0.68, sz: rad * 1.05,
          ry: rnd() * Math.PI * 2,
          hex: shrubPalette[Math.floor(rnd() * shrubPalette.length)],
        });
      }
    }

    // 3. 园林景石（多面天然暖灰/青石组景，配 1–2 簇草与灌木）
    for (let b = 0; b < boulderCount; b++) {
      const p = sampleInside(1.1);
      if (!p) continue;
      const sx = 0.62 + rnd() * 0.45;
      const sy = 0.42 + rnd() * 0.34;
      const sz = 0.55 + rnd() * 0.38;
      boulders.push({
        x: p[0], y: lawn.topY + sy * 0.42, z: p[1],
        sx, sy, sz,
        rx: (rnd() - 0.5) * 0.25, ry: rnd() * Math.PI * 2, rz: (rnd() - 0.5) * 0.25,
      });
    }

    // 4. 3D 立体像素草簇（纯实例化无阴影，零卡顿且彻底告别死平绿塑料皮！）
    for (let g = 0; g < grassCount; g++) {
      const p = sampleInside(0.42);
      if (!p) continue;
      grassTufts.push({
        x: p[0], y: lawn.topY + (lawn.moundH > 0 && _distToPolyEdgeXZ(p[0], p[1], poly) > 2.2 ? lawn.moundH : 0), z: p[1],
        s: 0.72 + rnd() * 0.52,
        ry: rnd() * Math.PI,
        hex: grassPalette[Math.floor(rnd() * grassPalette.length)],
      });
    }

    // 5. 克制点缀野花簇（奶白/浅金/淡紫低饱和水彩小花）
    for (let f = 0; f < flowerCount; f++) {
      const p = sampleInside(0.55);
      if (!p) continue;
      flowers.push({
        x: p[0], y: lawn.topY + 0.08 + (lawn.moundH > 0 && _distToPolyEdgeXZ(p[0], p[1], poly) > 2.2 ? lawn.moundH : 0), z: p[1],
        s: 0.8 + rnd() * 0.5,
        ry: rnd() * Math.PI,
        hex: flowerPalette[Math.floor(rnd() * flowerPalette.length)],
      });
    }
  }

  /**
   * 原语 G6：庭院人类尺度家具（现代木石长椅 + 0.68m 矮银灰草坪灯柱）
   */
  function addCourtyardFurniture({ benches = [], bollards = [], baseY = 0.146 } = {}) {
    // 现代暖木+深钢休憩长椅
    for (const bn of benches) {
      const bx = bn.x, bz = bn.z, ry = bn.rotY || 0;
      const cy = bn.y ?? baseY;
      const cos = Math.cos(ry), sin = Math.sin(ry);
      const local = (lx, ly, lz, w, h, d, mat, cast = false) => {
        _addBox(bx + lx * cos + lz * sin, cy + ly, bz - lx * sin + lz * cos, w, h, d, mat, { castShadow: cast, receiveShadow: true, ry });
      };
      local(0, 0.44, 0, 1.85, 0.08, 0.50, P.woodWarm, true);
      local(0, 0.74, -0.22, 1.85, 0.32, 0.06, P.woodWarm, false);
      local(-0.74, 0.22, 0, 0.08, 0.44, 0.46, P.steelDark, false);
      local( 0.74, 0.22, 0, 0.08, 0.44, 0.46, P.steelDark, false);
    }

    // 0.68m 现代矮银框草坪灯柱（沿主步道与节点广场点缀，带微暖灯头）
    for (const bl of bollards) {
      const bx = bl.x, bz = bl.z, cy = bl.y ?? baseY;
      _addBox(bx, cy + 0.03, bz, 0.22, 0.06, 0.22, P.steelDark, { castShadow: false, receiveShadow: true });
      _addBox(bx, cy + 0.34, bz, 0.12, 0.58, 0.12, P.bollardMetal, { castShadow: false, receiveShadow: true });
      _addBox(bx, cy + 0.61, bz, 0.13, 0.09, 0.13, P.bollardGlow, { castShadow: false, receiveShadow: false });
      _addBox(bx, cy + 0.68, bz, 0.16, 0.05, 0.16, P.steelDark, { castShadow: false, receiveShadow: true });
    }
  }

  /**
   * 原语 G6B：沿已登记步径中心线自动按切线法向生成「严格等距对称」的矮草坪灯柱 / 防车石桩（告别手写歪斜路桩！）
   */
  function addPathBollards({
    pathId,
    spacing = 12.0,
    sideOffset = null, // 缺省自动贴路径外缘 +0.42m
    startMargin = 3.0,
    endMargin = 3.0,
    baseY = 0.146,
    skipPlazas = true,
  }) {
    const pa = topo.paths.find((p) => p.id === pathId);
    if (!pa || pa.centerPts.length < 2) return;
    const pts = pa.centerPts;
    const off = sideOffset ?? (pa.width * 0.5 + 0.42);
    // 计算累计弧长表
    const arc = [0];
    for (let i = 1; i < pts.length; i++) {
      arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    const totalLen = arc[arc.length - 1];
    if (totalLen <= startMargin + endMargin + 1.0) return;
    const span = totalLen - startMargin - endMargin;
    const count = Math.max(1, Math.floor(span / spacing) + 1);
    const out = [];
    for (let k = 0; k < count; k++) {
      const targetS = count === 1 ? (startMargin + span * 0.5) : (startMargin + (span * k) / (count - 1));
      let idx = 0;
      while (idx < arc.length - 2 && arc[idx + 1] < targetS) idx++;
      const segL = Math.max(1e-5, arc[idx + 1] - arc[idx]);
      const frac = (targetS - arc[idx]) / segL;
      const cx = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * frac;
      const cz = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * frac;
      let tx = pts[idx + 1][0] - pts[idx][0];
      let tz = pts[idx + 1][1] - pts[idx][1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      for (const sgn of [-1, 1]) {
        const bx = cx + nx * off * sgn;
        const bz = cz + nz * off * sgn;
        if (skipPlazas && topo.plazas.some((pl) => {
          const dx = (bx - pl.cx) / (pl.rx + 0.5);
          const dz = (bz - pl.cz) / (pl.rz + 0.5);
          return dx * dx + dz * dz < 1.0;
        })) continue;
        // 避免落入其他交叉路径内部
        if (topo.paths.some((op) => op.id !== pathId && _distToPolylineXZ(bx, bz, op.centerPts) < op.width * 0.5 + 0.15)) continue;
        out.push({ x: bx, z: bz, y: baseY });
      }
    }
    if (out.length > 0) addCourtyardFurniture({ bollards: out, baseY });
  }

  // ==================================================
  // 5. 7 项庭院绿化逻辑自动体检器（auditCourtyard）
  // ==================================================
  function auditCourtyard() {
    const issues = [];

    // 检查 1 & 2：每条步径两端是否真实接驳锚点或另一条路（严禁草地断头路！）+ 中心深色镶带零偏心
    for (const pa of topo.paths) {
      if (pa.centerBandW > 0 && Math.abs(pa.centerBandDrift) > 0.03) {
        issues.push({ code: 'PATH_BAND_OFF_CENTER', detail: `${pa.id} inner paving stripe is off-center by ${pa.centerBandDrift.toFixed(2)}m` });
      }
      if (pa.intentionalDeadEnd) continue;
      for (const [endTag, pt] of [['start', pa.startPt], ['end', pa.endPt]]) {
        const hitAnchor = topo.anchors.some((a) => Math.hypot(pt[0] - a.x, pt[1] - a.z) <= a.radius + 0.85);
        const hitOtherPath = topo.paths.some((op) => op.id !== pa.id && _distToPolylineXZ(pt[0], pt[1], op.centerPts) <= op.width * 0.5 + 0.75);
        if (!hitAnchor && !hitOtherPath) {
          issues.push({ code: 'PATH_DISCONNECTED_STUMP', detail: `${pa.id} ${endTag} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) terminates abruptly without connecting to a stair, door, or path` });
        }
      }
    }

    // 检查 3、4 & 7：每块绿地必配包边 + 曲线平滑段数 ≥ 36 + 同院包边风格一致
    const styledLawns = topo.lawns.filter((l) => !l.intentionalVariant);
    const refEdge = styledLawns[0]?.edgeStyle || null;
    for (const l of topo.lawns) {
      if (!l.edgeStyle || l.edgeStyle === 'none') {
        issues.push({ code: 'LAWN_MISSING_EDGE_BORDER', detail: `${l.id} has no curb or color-band edge border` });
      }
      if (l.segments < 36) {
        issues.push({ code: 'LAWN_JAGGED_CURVE', detail: `${l.id} has only ${l.segments} perimeter segments (<36 smooth curve minimum)` });
      }
      if (refEdge && !l.intentionalVariant && l.edgeStyle !== refEdge) {
        issues.push({ code: 'GARDEN_STYLE_INCONSISTENT', detail: `${l.id} edgeStyle (${l.edgeStyle}) mismatches baseline (${refEdge})` });
      }
    }

    // 检查 5：天井绿化空间居中 / 靠边对齐核查（整体绿地组团或中心亭广场必须居中或靠边，不居中即告警核实！）
    if (topo.bounds && topo.lawns.length > 0) {
      const b = topo.bounds;
      const bCX = (b.x0 + b.x1) * 0.5;
      const bCZ = (b.z0 + b.z1) * 0.5;
      const checkLawns = topo.lawns.filter((l) => !l.intentionalOffset);
      if (checkLawns.length > 0) {
        let ux0 = Infinity, ux1 = -Infinity, uz0 = Infinity, uz1 = -Infinity;
        for (const l of checkLawns) {
          if (l.x0 < ux0) ux0 = l.x0;
          if (l.x1 > ux1) ux1 = l.x1;
          if (l.z0 < uz0) uz0 = l.z0;
          if (l.z1 > uz1) uz1 = l.z1;
        }
        const uCX = (ux0 + ux1) * 0.5;
        const uCZ = (uz0 + uz1) * 0.5;
        const isCenteredX = Math.abs(uCX - bCX) <= 2.2;
        const isCenteredZ = Math.abs(uCZ - bCZ) <= 1.8;
        const isEdgeAlignedX = Math.min(Math.abs(ux0 - b.x0), Math.abs(b.x1 - ux1)) <= 4.2;
        const isEdgeAlignedZ = Math.min(Math.abs(uz0 - b.z0), Math.abs(b.z1 - uz1)) <= 4.2;
        if (!(isCenteredX || isEdgeAlignedX) || !(isCenteredZ || isEdgeAlignedZ)) {
          issues.push({
            code: 'LAWN_SPATIAL_ALIGNMENT',
            detail: `${name} lawn ensemble center (${uCX.toFixed(1)}, ${uCZ.toFixed(1)}) is neither centered on courtyard (${bCX.toFixed(1)}, ${bCZ.toFixed(1)}) nor edge-aligned`,
          });
        }
      }
    }

    // 检查 6：乔木与亭台严禁堵死楼梯落脚/1F 大门，且乔木距围合建筑墙体 ≥ 3.8m 防穿墙！
    for (const tr of topo.trees) {
      for (const a of topo.anchors) {
        if ((a.kind === 'stair' || a.kind === 'door' || a.kind === 'lobby') && Math.hypot(tr.x - a.x, tr.z - a.z) < 3.0) {
          issues.push({ code: 'OBSTACLE_BLOCKS_ACCESS', detail: `tree at (${tr.x.toFixed(1)}, ${tr.z.toFixed(1)}) blocks ${a.kind} '${a.id}'` });
        }
      }
      if (topo.bounds) {
        const b = topo.bounds;
        const clearWall = Math.min(tr.x - b.x0, b.x1 - tr.x, tr.z - b.z0, b.z1 - tr.z);
        if (clearWall < 3.6) {
          issues.push({ code: 'TREE_CLIPS_WALL', detail: `tree at (${tr.x.toFixed(1)}, ${tr.z.toFixed(1)}) is only ${clearWall.toFixed(1)}m from courtyard wall` });
        }
      }
    }

    return {
      pass: issues.length === 0,
      lawns: topo.lawns.length,
      paths: topo.paths.length,
      pavilions: topo.pavilions.length,
      trees: topo.trees.length,
      shrubs: shrubs.length,
      grassTufts: grassTufts.length,
      flowers: flowers.length,
      issues,
    };
  }

  // ==================================================
  // 6. flush()：一次性编译全部合批 InstancedMesh + 执行 7 项庭院绿化自动体检
  // ==================================================
  let flushed = false;
  function flush() {
    if (flushed) return { group, stats: null, audit: null };
    flushed = true;

    let drawCalls = directMeshes.length;
    let totalInstances = directMeshes.length;

    // 1. 廊亭 / 长椅 / 矮灯合批盒子
    let unitBoxGeo = null;
    for (const b of boxBuckets.values()) {
      if (!b.mats.length) continue;
      if (!unitBoxGeo) unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
      const inst = new THREE.InstancedMesh(unitBoxGeo, b.mat, b.mats.length);
      inst.castShadow = b.castShadow;
      inst.receiveShadow = b.receiveShadow;
      inst.userData.noBuildingFade = true;
      for (let i = 0; i < b.mats.length; i++) inst.setMatrixAt(i, b.mats[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
      drawCalls++;
      totalInstances += b.mats.length;
    }
    boxBuckets.clear();

    const cTmp = new THREE.Color();
    const dummy = new THREE.Object3D();

    // 2. 多色低模灌木球合批（1 DrawCall；严守 receiveShadow=false + shadowSide=DoubleSide 零闪烁零白缝）
    if (shrubs.length > 0) {
      const sGeo = createCampusPixelCanopyGeometry();
      const sInst = new THREE.InstancedMesh(sGeo, P.shrubMat, shrubs.length);
      sInst.name = `${name}_Shrubs`;
      sInst.castShadow = true;
      sInst.receiveShadow = false;
      sInst.userData.noBuildingFade = true;
      for (let i = 0; i < shrubs.length; i++) {
        const s = shrubs[i];
        dummy.position.set(s.x, s.y + s.sy * 0.62, s.z);
        dummy.rotation.set(0, s.ry, 0);
        dummy.scale.set(s.sx, s.sy, s.sz);
        dummy.updateMatrix();
        sInst.setMatrixAt(i, dummy.matrix);
        cTmp.setHex(s.hex);
        sInst.setColorAt(i, cTmp);
      }
      sInst.instanceMatrix.needsUpdate = true;
      if (sInst.instanceColor) sInst.instanceColor.needsUpdate = true;
      sInst.computeBoundingSphere();
      group.add(sInst);
      drawCalls++;
      totalInstances += shrubs.length;
    }

    // 3. 3D 纤细交错草叶簇合批（1 DrawCall，纤细外展草叶避免三角小树感，关阴影稳锁 60 FPS）
    if (grassTufts.length > 0) {
      const gPos = new Float32Array([
        -0.055, 0.0,  0.00,   0.055, 0.0,  0.00,  -0.06, 0.21,  0.02,
         0.00,  0.0, -0.055,  0.00,  0.0,  0.055,  0.05, 0.19, -0.04,
        -0.045, 0.0,  0.04,   0.045, 0.0, -0.04,   0.02, 0.17,  0.06,
      ]);
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      gGeo.computeVertexNormals();
      const gInst = new THREE.InstancedMesh(gGeo, P.grassBlade, grassTufts.length);
      gInst.name = `${name}_GrassTufts`;
      gInst.castShadow = false;
      gInst.receiveShadow = false;
      gInst.userData.noBuildingFade = true;
      for (let i = 0; i < grassTufts.length; i++) {
        const g = grassTufts[i];
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, g.ry, 0);
        dummy.scale.set(g.s, g.s, g.s);
        dummy.updateMatrix();
        gInst.setMatrixAt(i, dummy.matrix);
        cTmp.setHex(g.hex);
        gInst.setColorAt(i, cTmp);
      }
      gInst.instanceMatrix.needsUpdate = true;
      if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
      gInst.computeBoundingSphere();
      group.add(gInst);
      drawCalls++;
      totalInstances += grassTufts.length;
    }

    // 4. 克制水彩野花簇合批（1 DrawCall）
    if (flowers.length > 0) {
      const fGeo = new THREE.OctahedronGeometry(0.085, 0);
      const fInst = new THREE.InstancedMesh(fGeo, P.flowerMat, flowers.length);
      fInst.castShadow = false;
      fInst.receiveShadow = false;
      fInst.userData.noBuildingFade = true;
      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, f.ry, 0);
        dummy.scale.set(f.s, f.s * 0.72, f.s);
        dummy.updateMatrix();
        fInst.setMatrixAt(i, dummy.matrix);
        cTmp.setHex(f.hex);
        fInst.setColorAt(i, cTmp);
      }
      fInst.instanceMatrix.needsUpdate = true;
      if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
      fInst.computeBoundingSphere();
      group.add(fInst);
      drawCalls++;
      totalInstances += flowers.length;
    }

    // 5. 园林雕塑景石合批（1 DrawCall）
    if (boulders.length > 0) {
      const bGeo = new THREE.DodecahedronGeometry(1.0, 0);
      const bInst = new THREE.InstancedMesh(bGeo, P.boulder, boulders.length);
      bInst.castShadow = true;
      bInst.receiveShadow = true;
      bInst.userData.noBuildingFade = true;
      for (let i = 0; i < boulders.length; i++) {
        const b = boulders[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(b.rx, b.ry, b.rz);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);
      }
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      group.add(bInst);
      drawCalls++;
      totalInstances += boulders.length;
    }

    const stats = { drawCalls, totalInstances };
    const audit = auditCourtyard();
    group.userData.gardenKitStats = stats;
    group.userData.gardenAudit = audit;
    return { group, stats, audit };
  }

  return {
    group,
    palette: P,
    registerAnchor,
    addSmoothLawnBed,
    addConnectedPath,
    addPlazaHub,
    addCourtyardPavilion,
    addPlantingGroup,
    addCourtyardFurniture,
    addPathBollards,
    auditCourtyard,
    flush,
  };
}

// ==================================================
// 5. Solidified Stylized Kit: Crisp Faceted Stepped Limestone Terrace + Overhanging Lawn Cap
// ==================================================
/**
 * Builds multi-tier crisp flat-faceted warm limestone terraces with overhanging CAMPUS_LAWN_MAT turf caps
 * and flat warm stepping stairs (replaces noisy photorealistic boulder piles to preserve unified cozy art style).
 */
export function buildStylizedSteppedTerrace(parent, {
  name = 'StylizedSteppedTerrace',
  tiers = [],
  stairs = [],
  grassLipHex = 0x458e36,
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  grp.userData.noBuildingFade = true;

  const matGrassLip = new THREE.MeshStandardMaterial({ color: grassLipHex, roughness: 0.90 });
  const matStairLt  = new THREE.MeshStandardMaterial({ color: 0xe5ddc9, roughness: 0.86, flatShading: true });
  const matStairMd  = new THREE.MeshStandardMaterial({ color: 0xd5cbb5, roughness: 0.88, flatShading: true });
  const wallMatCache = new Map();
  const getWallMat = (hex) => {
    const k = hex ?? 0xdfd3bc;
    if (!wallMatCache.has(k)) {
      wallMatCache.set(k, new THREE.MeshStandardMaterial({ color: k, roughness: 0.92, flatShading: true }));
    }
    return wallMatCache.get(k);
  };

  const signedAreaXZ = (poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i], p1 = poly[(i + 1) % poly.length];
      a += p0[0] * p1[1] - p1[0] * p0[1];
    }
    return a * 0.5;
  };

  tiers.forEach((tier, ti) => {
    const poly = tier?.poly;
    if (!Array.isArray(poly) || poly.length < 3) return;
    const N = poly.length;
    const outSign = signedAreaXZ(poly) > 0 ? 1 : -1;
    const norms = new Array(N);
    for (let i = 0; i < N; i++) {
      const prev = poly[(i - 1 + N) % N];
      const next = poly[(i + 1) % N];
      const ex = next[0] - prev[0], ez = next[1] - prev[1];
      const el = Math.hypot(ex, ez) || 1;
      norms[i] = [(ez / el) * outSign, (-ex / el) * outSign];
    }

    const pos = [], uv = [];
    const pushQuad = (a, b, c, d, ua, va, ub, vb, uc, vc, ud, vd, desNx, desNy, desNz) => {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      const crx = aby * acz - abz * acy;
      const cry = abz * acx - abx * acz;
      const crz = abx * acy - aby * acx;
      const flip = (crx * desNx + cry * desNy + crz * desNz) < 0;
      if (!flip) {
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        uv.push(ua, va, ub, vb, uc, vc, ua, va, uc, vc, ud, vd);
      } else {
        pos.push(...a, ...c, ...b, ...a, ...d, ...c);
        uv.push(ua, va, uc, vc, ub, vb, ua, va, ud, vd, uc, vc);
      }
    };

    const yBot = (tier.baseY ?? 0) - 0.06;
    const yTop = (tier.topY ?? 0.9) - 0.03;
    const batterBot = tier.batterBot ?? 0.16;
    const batterTop = tier.batterTop ?? -0.02;
    let arcS = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const p0 = poly[i], p1 = poly[j];
      const n0 = norms[i], n1 = norms[j];
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const u0 = arcS / 5.2, u1 = (arcS + segLen) / 5.2;
      arcS += segLen;
      const b0 = [p0[0] + n0[0] * batterBot, yBot, p0[1] + n0[1] * batterBot];
      const b1 = [p1[0] + n1[0] * batterBot, yBot, p1[1] + n1[1] * batterBot];
      const t1 = [p1[0] + n1[0] * batterTop, yTop, p1[1] + n1[1] * batterTop];
      const t0 = [p0[0] + n0[0] * batterTop, yTop, p0[1] + n0[1] * batterTop];
      pushQuad(b0, b1, t1, t0, u0, 0.02, u1, 0.02, u1, 0.45, u0, 0.45, (n0[0] + n1[0]) * 0.5, 0.18, (n0[1] + n1[1]) * 0.5);
    }

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    wallGeo.computeVertexNormals();
    const wallMesh = new THREE.Mesh(wallGeo, getWallMat(tier.wallTint));
    wallMesh.name = `${name}_Wall_${tier.id || ti}`;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    grp.add(wallMesh);

    const overhang = tier.capOverhang ?? 0.10;
    const capThick = tier.capThick ?? 0.13;
    const capSh = new THREE.Shape();
    for (let i = 0; i < N; i++) {
      const cx = poly[i][0] + norms[i][0] * overhang;
      const cz = poly[i][1] + norms[i][1] * overhang;
      if (i === 0) capSh.moveTo(cx, -cz); else capSh.lineTo(cx, -cz);
    }
    capSh.closePath();
    const capGeo = new THREE.ExtrudeGeometry(capSh, { depth: capThick, bevelEnabled: false });
    capGeo.rotateX(-Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, [CAMPUS_LAWN_MAT, matGrassLip]);
    capMesh.name = `${name}_Cap_${tier.id || ti}`;
    capMesh.position.y = (tier.topY ?? 0.9) - capThick;
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    grp.add(capMesh);
  });

  stairs.forEach((st, si) => {
    const dx = st.x1 - st.x0, dz = st.z1 - st.z0;
    const len = Math.hypot(dx, dz) || 1;
    const yaw = -Math.atan2(dz, dx);
    const steps = Math.max(2, Math.round(st.steps || Math.ceil(Math.abs(st.y1 - st.y0) / 0.24)));
    const w = st.width || 1.8;
    const treadLen = len / steps;
    for (let k = 0; k < steps; k++) {
      const frac = (k + 0.5) / steps;
      const topY = st.y0 + (st.y1 - st.y0) * ((k + 1) / steps);
      const stepH = Math.max(0.18, topY - st.y0 + 0.06);
      const geo = new THREE.BoxGeometry(treadLen + 0.08, stepH, w);
      const mesh = new THREE.Mesh(geo, (k % 2 === 0) ? matStairLt : matStairMd);
      mesh.name = `${name}_Stair_${si}_${k}`;
      mesh.position.set(st.x0 + dx * frac, st.y0 - 0.06 + stepH * 0.5, st.z0 + dz * frac);
      mesh.rotation.y = yaw;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
  });

  if (parent) parent.add(grp);
  return grp;
}
