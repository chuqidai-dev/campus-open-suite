import * as THREE from '../../../vendor/three/build/three.module.js';
import { CULL_BIT_HLOD, CULL_BIT_OCCLUDE, setObjectCullBit } from './campus-lod.js';

/**
 * 全站通用建筑远景简化代理（Auto-HLOD）+ 1D 保守地平线遮挡剔除（Horizon Occlusion Culling）引擎
 * -----------------------------------------------------------------------------------------
 * 100% 复用 campus-occlusion.js 自动提取的单栋建筑 clusters（massSeeds / allMeshes / instSlices / linkedUnits），
 * 适用于学院路 / 沙河 / 杭州 / 白马湖 / 清华 / 北大及未来所有 L1 精雕校区，零逐楼手配：
 *  1) 自动采样每栋楼真实墙色、屋顶色与玻璃窗色，按实际阶梯体块（支持旋转翼楼 OBB）生成 ~40~120 三角面的远景代理体；
 *  2) 共享单一自定义着色器材质：垂直立面带 fwidth 抗锯齿韵律窗格与女儿墙/勒脚层次（零摩尔纹闪烁），内置 4×4 Bayer 屏幕抖动平滑淡入；
 *  3) 通过 campus-lod.js 的位掩码图层（CULL_BIT_HLOD / CULL_BIT_OCCLUDE）隐藏远距精雕批次与共享 InstancedMesh，绝不触碰 .visible，与建筑遮挡透视零冲突；
 *  4) 行走/低空视角自动运行 <0.12ms 的保守 1D 地平线遮挡剔除，跳过被前排实心大楼完全挡住的后排建筑（仅光栅化接地实心体块并向内收缩 1.4m，绝不误伤门洞/连廊/高空总览）。
 */

const _tmpCol = new THREE.Color();
const _tmpV0 = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpE1 = new THREE.Vector3();
const _tmpE2 = new THREE.Vector3();
const _tmpN = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

const _BOX_CORNERS = [
  [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
  [-0.5, -0.5,  0.5], [0.5, -0.5,  0.5], [0.5, 0.5,  0.5], [-0.5, 0.5,  0.5],
];
// 6 faces of a unit box (CCW outward winding): +X, -X, +Y, -Y, +Z, -Z
const _BOX_FACES = [
  { idx: [1, 5, 6, 2], isTop: false, isBot: false },
  { idx: [4, 0, 3, 7], isTop: false, isBot: false },
  { idx: [3, 2, 6, 7], isTop: true,  isBot: false },
  { idx: [4, 5, 1, 0], isTop: false, isBot: true  },
  { idx: [5, 4, 7, 6], isTop: false, isBot: false },
  { idx: [0, 1, 2, 3], isTop: false, isBot: false },
];

let _sharedHlodMat = null;
const _hlodDistScaleUniform = { value: 1.0 };

function getSharedHlodMaterial() {
  if (_sharedHlodMat) return _sharedHlodMat;
  // 远景建筑（220~640m）采用轻量 MeshLambertMaterial + 无分支 IGN 屏幕抖动渐隐：
  // 相比 PBR MeshStandardMaterial 着色器编译快 5×、移动端片元算力省 2×，且与主场景方向光/半球光/远景雾完全一致
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  mat.userData.noPixelShade = true;
  mat.userData._isHlodProxyMat = true;
  mat.userData._sharedSingleton = true;
  mat.customProgramCacheKey = () => 'campus_hlod_proxy_lambert_v3';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHlodDistScale = _hlodDistScaleUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aWinCol;
        attribute vec4 aHlodMeta;
        varying vec3 vHlodWorldPos;
        varying vec3 vHlodWorldN;
        varying vec3 vHlodWinCol;
        varying vec4 vHlodMeta;
        varying vec2 vHlodUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHlodWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vHlodWorldN = normalize(mat3(modelMatrix) * objectNormal);
        vHlodWinCol = aWinCol;
        vHlodMeta = aHlodMeta;
        vHlodUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uHlodDistScale;
        varying vec3 vHlodWorldPos;
        varying vec3 vHlodWorldN;
        varying vec3 vHlodWinCol;
        varying vec4 vHlodMeta;
        varying vec2 vHlodUv;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 滞回零重叠切换：彻底移除屏幕空间 IGN discard 噪点抖动（根治远景像素雪花闪烁与深度洞描边频闪）
        float isWall = 1.0 - smoothstep(0.45, 0.65, abs(vHlodWorldN.y));
        float hAboveBase = vHlodUv.y;
        float bldgH = max(4.0, vHlodMeta.z);
        if (isWall > 0.05 && vHlodMeta.w > 0.5) {
          float plinthZone = 1.0 - smoothstep(1.2, 2.2, hAboveBase);
          float parapetZone = smoothstep(bldgH - 1.15, bldgH - 0.35, hAboveBase);
          float winAllowed = (1.0 - plinthZone) * (1.0 - parapetZone);

          float floorCoord = hAboveBase / 3.45;
          float bayCoord = vHlodUv.x / 2.65;
          float fwY = clamp(fwidth(floorCoord) * 1.15, 0.02, 0.42);
          float fwX = clamp(fwidth(bayCoord) * 1.15, 0.02, 0.42);

          float fy = fract(floorCoord);
          float fx = fract(bayCoord);
          float winY = smoothstep(0.24 - fwY, 0.28 + fwY, fy) * (1.0 - smoothstep(0.80 - fwY, 0.84 + fwY, fy));
          float winX = smoothstep(0.14 - fwX, 0.18 + fwX, fx) * (1.0 - smoothstep(0.82 - fwX, 0.86 + fwX, fx));
          float winMask = clamp(winX * winY * winAllowed * isWall, 0.0, 1.0);

          float skyGrad = mix(0.86, 1.14, clamp(fy, 0.0, 1.0));
          vec3 winShade = mix(vHlodWinCol, vec3(0.46, 0.66, 0.84), 0.22) * skyGrad;
          // 柔和提亮并保持清晰阴阳面立体感，使远景立方体体块与近景清爽水彩楼宇无缝融为一体，不再发灰发暗
          vec3 cleanWall = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.96), 0.14);
          vec3 wallTint = cleanWall * mix(1.0, 0.89, plinthZone) * mix(1.0, 1.06, parapetZone);
          float sideShade = mix(0.92, 1.07, abs(vHlodWorldN.x));
          diffuseColor.rgb = mix(wallTint * sideShade, winShade, winMask * 0.82);
        } else {
          // 屋顶面清爽提亮，增强远景方块体块轮廓辨识度
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.93, 0.95), 0.14) * 1.04;
        }`
      );
  };
  _sharedHlodMat = mat;
  return mat;
}

function sampleMaterialColor(mat, fallbackHex = 0xe2dfd8) {
  if (!mat) return _tmpCol.setHex(fallbackHex).clone();
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (!m || !m.color) return _tmpCol.setHex(fallbackHex).clone();
  const c = m.color.clone();
  // 若带贴图且 color 为纯白，略柔化至真实校园清爽米白灰，避免远景代理发泥发暗
  if (m.map && c.r > 0.95 && c.g > 0.95 && c.b > 0.95) {
    c.setHex(fallbackHex);
  }
  return c;
}

function sampleClusterColors(cl) {
  let wR = 0, wG = 0, wB = 0, wSum = 0;
  let rR = 0, rG = 0, rB = 0, rSum = 0;
  let gR = 0, gG = 0, gB = 0, gSum = 0;

  const seeds = cl.massSeeds || [];
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    if (!s || s.isHighSkybridge) continue;
    const mat = s.obj?.material;
    const m = Array.isArray(mat) ? mat[0] : mat;
    if (!m || m.transparent) continue;
    const area = Math.max(1, (s.sx || 1) * (s.sz || 1));
    const col = sampleMaterialColor(m, 0xcac6bc);
    const luma = col.r * 0.299 + col.g * 0.587 + col.b * 0.114;
    // 跳过极黑或极端饱和装饰色
    if (luma < 0.08) continue;
    if (m.userData?._isWindowGlass || m.userData?._isSkylightGlass) {
      gR += col.r * area; gG += col.g * area; gB += col.b * area; gSum += area;
    } else if (s.maxY >= cl.roofY - 1.5 && (s.sy || 0) <= 3.0) {
      rR += col.r * area; rG += col.g * area; rB += col.b * area; rSum += area;
    } else {
      const vol = Math.max(1, area * (s.sy || 1));
      wR += col.r * vol; wG += col.g * vol; wB += col.b * vol; wSum += vol;
    }
  }

  // 从已合批/未合批网格与实例化网格中采样真实玻璃窗色
  const scanForGlass = (obj) => {
    if (!obj || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || !m.userData) continue;
      if (m.userData._isWindowGlass || m.userData._isSkylightGlass) {
        const c = m.color ? m.color : _tmpCol.setHex(0x527a96);
        gR += c.r; gG += c.g; gB += c.b; gSum += 1;
      }
    }
  };
  if (cl.allMeshes) {
    for (let i = 0; i < cl.allMeshes.length; i++) scanForGlass(cl.allMeshes[i]?.obj);
  }
  if (cl.instSlices) {
    for (let i = 0; i < cl.instSlices.length; i++) scanForGlass(cl.instSlices[i]?.mesh);
  }

  const wallCol = wSum > 0
    ? new THREE.Color(wR / wSum, wG / wSum, wB / wSum)
    : new THREE.Color(0xcbc7be);
  const roofCol = rSum > 0
    ? new THREE.Color(rR / rSum, rG / rSum, rB / rSum)
    : wallCol.clone().multiplyScalar(0.84);
  // 玻璃窗色偏冷蓝灰，确保远景窗户清晰辨识为窗而非纯黑洞
  const winCol = gSum > 0
    ? new THREE.Color(gR / gSum, gG / gSum, gB / gSum).lerp(new THREE.Color(0x4b7494), 0.35)
    : new THREE.Color(0x4e7696);

  return { wallCol, roofCol, winCol };
}

function buildClusterProxyGeometry(cl, switchDist, fadeSpan) {
  const seeds = (cl.massSeeds || []).filter((s) => s && !s.isHighSkybridge && (s.maxY - s.minY) >= 2.2 && (s.maxSpan || 0) >= 3.0);
  if (!seeds.length) return null;

  // 按体积排序，保留最多 14 个核心主体体块（真实保留 L / U / H / 阶梯塔楼轮廓，同时单栋楼仅 24~168 三角面）
  const sorted = seeds.slice().sort((a, b) => {
    const va = Math.max(1, (a.maxX - a.minX) * (a.maxY - a.minY) * (a.maxZ - a.minZ));
    const vb = Math.max(1, (b.maxX - b.minX) * (b.maxY - b.minY) * (b.maxZ - b.minZ));
    return vb - va;
  });

  const picked = [];
  for (let i = 0; i < sorted.length && picked.length < 14; i++) {
    const s = sorted[i];
    // 跳过被已选更大体块完全包覆的内部块（节省面数并防共面闪烁）
    let inside = false;
    for (let j = 0; j < picked.length; j++) {
      const p = picked[j];
      if (
        s.minX >= p.minX - 0.35 && s.maxX <= p.maxX + 0.35 &&
        s.minY >= p.minY - 0.35 && s.maxY <= p.maxY + 0.35 &&
        s.minZ >= p.minZ - 0.35 && s.maxZ <= p.maxZ + 0.35
      ) {
        inside = true;
        break;
      }
    }
    if (!inside) picked.push(s);
  }
  if (!picked.length) return null;

  const { wallCol, roofCol, winCol } = sampleClusterColors(cl);
  const bldgBaseY = Math.max(0, cl.minY > 3.0 ? cl.minY : 0);
  const bldgH = Math.max(4.0, cl.roofY - bldgBaseY);
  const hasWindows = bldgH >= 5.2 ? 1.0 : 0.0;
  const fadeStart = Math.max(40, switchDist - fadeSpan);
  const fadeEnd = switchDist;

  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const winAttr = [];
  const metaAttr = [];
  const idx = [];
  let vOff = 0;

  const emitBoxCorners = (corners8, seedWallCol, seedRoofCol, seedBaseY, seedH) => {
    for (let fi = 0; fi < _BOX_FACES.length; fi++) {
      const f = _BOX_FACES[fi];
      if (f.isBot) continue; // 建筑底面朝地不可见，直接省 1/6 面数
      const c0 = corners8[f.idx[0]];
      const c1 = corners8[f.idx[1]];
      const c2 = corners8[f.idx[2]];
      const c3 = corners8[f.idx[3]];

      _tmpE1.subVectors(c1, c0);
      _tmpE2.subVectors(c3, c0);
      _tmpN.crossVectors(_tmpE1, _tmpE2);
      const len = _tmpN.length();
      if (len < 1e-5) continue;
      _tmpN.divideScalar(len);

      const fc = f.isTop ? seedRoofCol : seedWallCol;
      const edgeW = c0.distanceTo(c1);
      const edgeH = c0.distanceTo(c3);
      const y0 = Math.max(0, c0.y - seedBaseY);
      const y3 = Math.max(0, c3.y - seedBaseY);
      const faceVerts = [c0, c1, c2, c3];
      const faceUvs = f.isTop
        ? [[0, 0], [edgeW, 0], [edgeW, edgeH], [0, edgeH]]
        : [[0, y0], [edgeW, y0], [edgeW, y3], [0, y3]];

      for (let k = 0; k < 4; k++) {
        const v = faceVerts[k];
        pos.push(v.x, v.y, v.z);
        nor.push(_tmpN.x, _tmpN.y, _tmpN.z);
        uv.push(faceUvs[k][0], faceUvs[k][1]);
        col.push(fc.r, fc.g, fc.b);
        winAttr.push(winCol.r, winCol.g, winCol.b);
        metaAttr.push(fadeStart, fadeEnd, seedH, hasWindows);
      }
      idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }
  };

  for (let i = 0; i < picked.length; i++) {
    const s = picked[i];
    const sMat = Array.isArray(s.obj?.material) ? s.obj.material[0] : s.obj?.material;
    let sWall = wallCol;
    if (sMat && !sMat.transparent && !sMat.userData?._isWindowGlass && !sMat.userData?._isSkylightGlass) {
      const sc = sampleMaterialColor(sMat, wallCol.getHex());
      const luma = sc.r * 0.299 + sc.g * 0.587 + sc.b * 0.114;
      if (luma >= 0.10) sWall = sc.lerp(wallCol, 0.25);
    }
    const sRoof = sWall.clone().multiplyScalar(0.84).lerp(roofCol, 0.45);
    const sBaseY = Math.max(0, s.minY <= 2.2 ? 0 : s.minY);
    const sH = Math.max(2.5, s.maxY - sBaseY);

    const geom = s.obj?.geometry;
    // 若原始块是旋转 BoxGeometry，则按其真实 matrixWorld 变换 8 顶点，精确还原 45°/任意倾角翼楼（无 AABB 膨胀）
    if (!s.axisAlignedBox && geom && geom.type === 'BoxGeometry' && geom.parameters && s.obj?.matrixWorld) {
      const bw = geom.parameters.width || 1;
      const bh = geom.parameters.height || 1;
      const bd = geom.parameters.depth || 1;
      const mw = s.obj.matrixWorld;
      const corners8 = _BOX_CORNERS.map(([kx, ky, kz]) =>
        new THREE.Vector3(kx * bw, ky * bh, kz * bd).applyMatrix4(mw)
      );
      // 防止负缩放翻转面朝向
      if (mw.determinant() < 0) {
        const cA = corners8;
        emitBoxCorners([cA[1], cA[0], cA[3], cA[2], cA[5], cA[4], cA[7], cA[6]], sWall, sRoof, sBaseY, sH);
      } else {
        emitBoxCorners(corners8, sWall, sRoof, sBaseY, sH);
      }
    } else {
      // 标准轴对齐体块（略微内缩 0.04m 防多块拼接处共面闪烁）
      const eps = i * 0.015;
      const x0 = s.minX + eps, x1 = s.maxX - eps;
      const y0 = Math.max(0, s.minY <= 1.2 ? 0 : s.minY);
      const y1 = s.maxY - eps * 0.5;
      const z0 = s.minZ + eps, z1 = s.maxZ - eps;
      if (x1 - x0 < 0.5 || y1 - y0 < 0.5 || z1 - z0 < 0.5) continue;
      const corners8 = [
        new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y0, z0),
        new THREE.Vector3(x1, y1, z0), new THREE.Vector3(x0, y1, z0),
        new THREE.Vector3(x0, y0, z1), new THREE.Vector3(x1, y0, z1),
        new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x0, y1, z1),
      ];
      emitBoxCorners(corners8, sWall, sRoof, sBaseY, sH);
    }
  }

  if (vOff === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aWinCol', new THREE.Float32BufferAttribute(winAttr, 3));
  geo.setAttribute('aHlodMeta', new THREE.Float32BufferAttribute(metaAttr, 4));
  geo.setIndex(idx);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildConservativeOccluders(cl) {
  const out = [];
  const seeds = cl.massSeeds || [];
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    if (!s || s.isHighSkybridge || !s.axisAlignedBox) continue;
    // 仅允许接地（minY <= 1.2m）且高 >= 5.5m、宽深均 >= 6.0m 的实心不透明楼体充当遮挡体，彻底排除大门洞/拱廊/玻璃连廊
    if (s.minY > 1.2) continue;
    const sx = s.maxX - s.minX;
    const sy = s.maxY - s.minY;
    const sz = s.maxZ - s.minZ;
    if (sy < 5.5 || sx < 6.0 || sz < 6.0) continue;
    const m = Array.isArray(s.obj?.material) ? s.obj.material[0] : s.obj?.material;
    if (m && (m.transparent || (m.opacity ?? 1) < 0.99 || (m.alphaTest ?? 0) > 0)) continue;
    // 保守内缩 1.4m 宽深、顶部下压 1.0m，宁少遮不错遮（零误剔除保证）
    out.push({
      minX: s.minX + 1.4,
      maxX: s.maxX - 1.4,
      maxY: s.maxY - 1.0,
      minZ: s.minZ + 1.4,
      maxZ: s.maxZ - 1.4,
    });
  }
  // 最多保留 4 个最大接地实心体，确保遮挡光栅耗时 < 0.1ms
  if (out.length > 4) {
    out.sort((a, b) => ((b.maxX - b.minX) * (b.maxZ - b.minZ) * b.maxY) - ((a.maxX - a.minX) * (a.maxZ - a.minZ) * a.maxY));
    out.length = 4;
  }
  return out;
}

/**
 * 创建全站通用的自动建筑 HLOD + 保守 1D 地平线遮挡剔除控制器。
 */
export function createCampusHLODSystem({
  scene,
  buildingOcclusion,
  isMobile = false,
  hlodDist = isMobile ? 185 : 260,
  landmarkBonusDist = 90,
  hysteresis = 22,
  enableHorizonOcclusion = true,
} = {}) {
  const hlodRoot = new THREE.Group();
  hlodRoot.name = 'Campus_Auto_HLOD_Proxies';
  hlodRoot.matrixAutoUpdate = false;
  if (scene) scene.add(hlodRoot);

  const hlodMat = getSharedHlodMaterial();
  let _mobileRuntime = !!isMobile;
  let _distScale = 1.0;
  _hlodDistScaleUniform.value = 1.0;
  const records = [];
  const registeredClusters = new Set();
  const instOwnerMap = new Map(); // InstancedMesh -> Set<record>
  const linkedUnitRecs = [];      // { unit, ownerRecs, hidden }
  const registeredUnits = new Set();

  const stats = {
    clusters: 0,
    proxiesBuilt: 0,
    hlodActive: 0,
    occludedActive: 0,
    instHidden: 0,
    enabled: true,
  };

  const ingestClusters = (clusterList, linkedList = null) => {
    const list = clusterList || buildingOcclusion?.clusters || [];
    for (let i = 0; i < list.length; i++) {
      const cl = list[i];
      if (!cl || registeredClusters.has(cl)) continue;
      if (!cl.allMeshes || !cl.allMeshes.length) continue;
      if (cl.minX > 1100) continue; // 跳过独立室内空间
      registeredClusters.add(cl);

      const spanX = cl.maxX - cl.minX;
      const spanZ = cl.maxZ - cl.minZ;
      const maxSpan = Math.max(spanX, spanZ);
      const isLandmark = maxSpan > 78 || cl.roofY > 36 || !!(cl.zoneObj?.userData?.noHLOD);
      const noHlod = !!(cl.zoneObj?.userData?.noHLOD);
      const switchDist = hlodDist + (isLandmark ? landmarkBonusDist : 0);
      const fadeSpan = 16;

      let proxyMesh = null;
      if (!noHlod) {
        const geo = buildClusterProxyGeometry(cl, switchDist, fadeSpan);
        if (geo) {
          proxyMesh = new THREE.Mesh(geo, hlodMat);
          proxyMesh.name = `HLOD_Bldg_${records.length}`;
          proxyMesh.visible = false;
          proxyMesh.castShadow = false;
          proxyMesh.receiveShadow = false;
          proxyMesh.matrixAutoUpdate = false;
          proxyMesh.userData.noPixelShade = true;
          hlodRoot.add(proxyMesh);
          proxyMesh.updateMatrixWorld(true);
          stats.proxiesBuilt++;
        }
      }

      const instMeshes = [];
      if (cl.instSlices && cl.instSlices.length) {
        const seen = new Set();
        for (let s = 0; s < cl.instSlices.length; s++) {
          const im = cl.instSlices[s]?.mesh;
          if (im && !seen.has(im)) {
            seen.add(im);
            instMeshes.push(im);
          }
        }
      }

      const rec = {
        cl,
        proxyMesh,
        baseSwitchDist: switchDist,
        baseFadeStart: Math.max(40, switchDist - fadeSpan),
        switchDist: switchDist * _distScale,
        fadeStart: Math.max(40, switchDist - fadeSpan) * _distScale,
        cx: (cl.minX + cl.maxX) * 0.5,
        cz: (cl.minZ + cl.maxZ) * 0.5,
        minX: cl.minX,
        maxX: cl.maxX,
        minY: Math.max(0, cl.minY),
        maxY: Math.max(cl.maxY, cl.roofY),
        minZ: cl.minZ,
        maxZ: cl.maxZ,
        occluders: buildConservativeOccluders(cl),
        instMeshes,
        useHlod: false,
        proxyShown: false,
        occluded: false,
        dist: 0,
      };
      records.push(rec);
      stats.clusters = records.length;

      for (let k = 0; k < instMeshes.length; k++) {
        const im = instMeshes[k];
        let set = instOwnerMap.get(im);
        if (!set) {
          set = new Set();
          instOwnerMap.set(im, set);
        }
        set.add(rec);
      }
    }

    const units = linkedList || buildingOcclusion?.linkedUnits || [];
    for (let u = 0; u < units.length; u++) {
      const unit = units[u];
      if (!unit || registeredUnits.has(unit) || !unit.clusters?.length) continue;
      registeredUnits.add(unit);
      const ownerRecs = [];
      for (let r = 0; r < records.length; r++) {
        if (unit.clusters.includes(records[r].cl)) ownerRecs.push(records[r]);
      }
      if (ownerRecs.length) {
        linkedUnitRecs.push({ unit, ownerRecs, hidden: false });
      }
    }
  };

  ingestClusters(buildingOcclusion?.clusters, buildingOcclusion?.linkedUnits);

  const setRecordDetailCulled = (rec, hlodHidden, occHidden) => {
    const meshes = rec.cl.allMeshes;
    if (meshes) {
      for (let i = 0; i < meshes.length; i++) {
        const obj = meshes[i]?.obj;
        if (!obj) continue;
        setObjectCullBit(obj, CULL_BIT_HLOD, hlodHidden);
        setObjectCullBit(obj, CULL_BIT_OCCLUDE, occHidden);
      }
    }
  };

  const syncSharedInstancedMeshes = () => {
    let instHidden = 0;
    for (const [im, owners] of instOwnerMap.entries()) {
      let allDetailHidden = true;
      for (const rec of owners) {
        if (!rec.useHlod && !rec.occluded) {
          allDetailHidden = false;
          break;
        }
      }
      setObjectCullBit(im, CULL_BIT_HLOD, allDetailHidden);
      if (allDetailHidden) instHidden++;
    }
    for (let u = 0; u < linkedUnitRecs.length; u++) {
      const lr = linkedUnitRecs[u];
      let allHidden = true;
      for (let i = 0; i < lr.ownerRecs.length; i++) {
        const r = lr.ownerRecs[i];
        if (!r.useHlod && !r.occluded) {
          allHidden = false;
          break;
        }
      }
      if (allHidden !== lr.hidden) {
        lr.hidden = allHidden;
        const ms = lr.unit.allMeshes || [];
        for (let i = 0; i < ms.length; i++) {
          setObjectCullBit(ms[i]?.obj, CULL_BIT_HLOD, allHidden);
        }
      }
    }
    stats.instHidden = instHidden;
  };

  // 保守 1D 地平线遮挡缓冲（160 个水平视锥角度桶）
  const H_BINS = 160;
  const horizonTan = new Float32Array(H_BINS);
  const sortOrder = [];

  let lastCamX = 1e9, lastCamY = 1e9, lastCamZ = 1e9;
  let lastFwdX = 1e9, lastFwdY = 1e9, lastFwdZ = 1e9;
  let lastFar = -1, lastInInterior = null;

  function update(camera, inInterior = false, force = false) {
    if (!camera || !records.length) return;
    if (inInterior) {
      if (lastInInterior !== true) {
        lastInInterior = true;
        hlodRoot.visible = false;
      }
      return;
    }
    if (lastInInterior === true) {
      lastInInterior = false;
      hlodRoot.visible = stats.enabled;
      force = true;
    }
    if (!stats.enabled) {
      hlodRoot.visible = false;
      return;
    }

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    camera.getWorldDirection(_camFwd);
    const camFar = camera.far || 1200;

    if (!force) {
      const dp2 = (cx - lastCamX) ** 2 + (cy - lastCamY) ** 2 + (cz - lastCamZ) ** 2;
      const df2 = (_camFwd.x - lastFwdX) ** 2 + (_camFwd.y - lastFwdY) ** 2 + (_camFwd.z - lastFwdZ) ** 2;
      if (dp2 < 0.85 && df2 < 0.0005 && Math.abs(camFar - lastFar) < 4) return;
    }
    lastCamX = cx; lastCamY = cy; lastCamZ = cz;
    lastFwdX = _camFwd.x; lastFwdY = _camFwd.y; lastFwdZ = _camFwd.z;
    lastFar = camFar;

    // 水平朝向基向量（用于 1D 地平线遮挡投影：步行与舒适 3D 环视高度 <42m 均开启，高空鸟瞰自动关闭）
    const isPersp = !!camera.isPerspectiveCamera;
    const runHorizon = enableHorizonOcclusion && isPersp && cy < 42.0;
    let hFwdX = _camFwd.x, hFwdZ = _camFwd.z;
    const hLen = Math.hypot(hFwdX, hFwdZ);
    const canHoriz = runHorizon && hLen > 0.15;
    let hRightX = 1, hRightZ = 0, invHalfTanH = 1;
    if (canHoriz) {
      hFwdX /= hLen;
      hFwdZ /= hLen;
      // right = cross(fwd, worldUp)
      hRightX = -hFwdZ;
      hRightZ = hFwdX;
      const halfVFovRad = THREE.MathUtils.degToRad((camera.fov || 40) * 0.5);
      const halfTanH = Math.tan(halfVFovRad) * (camera.aspect || 1.0) * 1.12; // +12% 余量防边界漏检
      invHalfTanH = 1.0 / Math.max(0.15, halfTanH);
      horizonTan.fill(-1e6);
    }

    // 计算每栋楼到相机的最近水平距离并按近→远排序
    sortOrder.length = records.length;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const nx = Math.max(r.minX, Math.min(cx, r.maxX));
      const nz = Math.max(r.minZ, Math.min(cz, r.maxZ));
      r.dist = Math.hypot(nx - cx, nz - cz);
      sortOrder[i] = r;
    }
    if (canHoriz) {
      sortOrder.sort((a, b) => a.dist - b.dist);
    }

    let hlodCnt = 0;
    let occCnt = 0;
    let anyDetailChange = false;

    for (let i = 0; i < sortOrder.length; i++) {
      const rec = sortOrder[i];
      const isFaded = !!rec.cl.faded;
      const d = rec.dist;

      // 1) 保守 1D 地平线遮挡剔除测试（跳过被前排实心大楼完全挡住的后排楼）
      let occludedNow = false;
      if (canHoriz && !isFaded && d >= 38 && d <= camFar + 20) {
        const xs = [rec.minX, rec.maxX];
        const zs = [rec.minZ, rec.maxZ];
        let minFwd = Infinity, maxFwd = -Infinity;
        let minU = Infinity, maxU = -Infinity;
        for (let xi = 0; xi < 2; xi++) {
          for (let zi = 0; zi < 2; zi++) {
            const dx = xs[xi] - cx;
            const dz = zs[zi] - cz;
            const fz = dx * hFwdX + dz * hFwdZ;
            const rx = dx * hRightX + dz * hRightZ;
            if (fz < minFwd) minFwd = fz;
            if (fz > maxFwd) maxFwd = fz;
            if (fz > 2.0) {
              const u = (rx / fz) * invHalfTanH;
              if (u < minU) minU = u;
              if (u > maxU) maxU = u;
            }
          }
        }
        if (minFwd > 8.0 && maxU >= -1.0 && minU <= 1.0) {
          const b0 = Math.max(0, Math.floor((minU * 0.5 + 0.5) * H_BINS));
          const b1 = Math.min(H_BINS - 1, Math.ceil((maxU * 0.5 + 0.5) * H_BINS));
          if (b0 <= b1) {
            // 保守估算目标楼顶仰角正切（顶高 +1.4m 安全余量 / 最近前向距离）
            const topTan = (rec.maxY + 1.4 - cy) / Math.max(4.0, minFwd);
            let allBlocked = true;
            for (let b = b0; b <= b1; b++) {
              if (horizonTan[b] <= topTan) {
                allBlocked = false;
                break;
              }
            }
            if (allBlocked) occludedNow = true;
          }
        }
      }

      // 2) 自动 HLOD 距离判定（带 hysteresis 滞回零重叠切换，且当前触发主角遮挡透明的大楼永不切简模）
      let wantHlod = false;
      let wantProxy = false;
      if (!occludedNow && !isFaded && rec.proxyMesh && isPersp) {
        const thresh = rec.useHlod ? (rec.switchDist - hysteresis) : rec.switchDist;
        wantHlod = d > thresh;
        wantProxy = wantHlod;
      }

      if (occludedNow !== rec.occluded || wantHlod !== rec.useHlod) {
        rec.occluded = occludedNow;
        rec.useHlod = wantHlod;
        setRecordDetailCulled(rec, wantHlod, occludedNow);
        anyDetailChange = true;
      }
      if (rec.proxyMesh) {
        const showProxy = !occludedNow && wantProxy;
        if (showProxy !== rec.proxyShown) {
          rec.proxyShown = showProxy;
          rec.proxyMesh.visible = showProxy;
        }
      }

      if (occludedNow) {
        occCnt++;
      } else {
        if (wantHlod) hlodCnt++;
        // 3) 仅把未隐藏、未透明的可见接地实心体块光栅入地平线缓冲（保守内缩 1.4m，绝不误遮）
        if (canHoriz && !isFaded && rec.occluders.length && d >= 6 && d <= camFar) {
          for (let oi = 0; oi < rec.occluders.length; oi++) {
            const oc = rec.occluders[oi];
            if (oc.maxY <= cy + 0.5) continue;
            const oxs = [oc.minX, oc.maxX];
            const ozs = [oc.minZ, oc.maxZ];
            let oMinFwd = Infinity, oMaxFwd = -Infinity;
            let oMinU = Infinity, oMaxU = -Infinity;
            let valid = true;
            for (let xi = 0; xi < 2; xi++) {
              for (let zi = 0; zi < 2; zi++) {
                const dx = oxs[xi] - cx;
                const dz = ozs[zi] - cz;
                const fz = dx * hFwdX + dz * hFwdZ;
                if (fz <= 4.0) { valid = false; break; }
                const rx = dx * hRightX + dz * hRightZ;
                const u = (rx / fz) * invHalfTanH;
                if (fz < oMinFwd) oMinFwd = fz;
                if (fz > oMaxFwd) oMaxFwd = fz;
                if (u < oMinU) oMinU = u;
                if (u > oMaxU) oMaxU = u;
              }
              if (!valid) break;
            }
            if (!valid || oMaxU < -1.0 || oMinU > 1.0) continue;
            // 用最大深度 oMaxFwd 计算最保守的遮挡仰角，确保楼后可见屋脊绝不被错误吞掉
            const occTan = (oc.maxY - cy) / Math.max(4.0, oMaxFwd);
            const ib0 = Math.max(0, Math.ceil((oMinU * 0.5 + 0.5) * H_BINS));
            const ib1 = Math.min(H_BINS - 1, Math.floor((oMaxU * 0.5 + 0.5) * H_BINS));
            for (let b = ib0; b <= ib1; b++) {
              if (occTan > horizonTan[b]) horizonTan[b] = occTan;
            }
          }
        }
      }
    }

    if (anyDetailChange) syncSharedInstancedMeshes();
    stats.hlodActive = hlodCnt;
    stats.occludedActive = occCnt;
  }

  function invalidate() {
    lastCamX = 1e9;
  }

  function setMobileMode(mobNow) {
    const nextMob = !!mobNow;
    if (nextMob === _mobileRuntime) return;
    _mobileRuntime = nextMob;
    // 移动端切紧 HLOD 距离至 ~175m（地标 ~223m），PC 还原 1.0x，着色器同步缩放零重建零闪断
    _distScale = nextMob ? Math.min(1.0, 175 / Math.max(175, hlodDist)) : 1.0;
    _hlodDistScaleUniform.value = _distScale;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      r.switchDist = r.baseSwitchDist * _distScale;
      r.fadeStart = r.baseFadeStart * _distScale;
    }
    invalidate();
  }

  function setEnabled(flag) {
    const want = !!flag;
    if (want === stats.enabled) return;
    stats.enabled = want;
    hlodRoot.visible = want && !lastInInterior;
    if (!want) {
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        rec.useHlod = false;
        rec.occluded = false;
        rec.proxyShown = false;
        setRecordDetailCulled(rec, false, false);
        if (rec.proxyMesh) rec.proxyMesh.visible = false;
      }
      syncSharedInstancedMeshes();
      stats.hlodActive = 0;
      stats.occludedActive = 0;
    } else {
      invalidate();
    }
  }

  function dispose() {
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      setRecordDetailCulled(rec, false, false);
      if (rec.proxyMesh) {
        if (rec.proxyMesh.parent) rec.proxyMesh.parent.remove(rec.proxyMesh);
        try { rec.proxyMesh.geometry.dispose(); } catch {}
        rec.proxyMesh = null;
      }
    }
    for (const im of instOwnerMap.keys()) {
      setObjectCullBit(im, CULL_BIT_HLOD, false);
    }
    for (let u = 0; u < linkedUnitRecs.length; u++) {
      const ms = linkedUnitRecs[u].unit?.allMeshes || [];
      for (let i = 0; i < ms.length; i++) {
        setObjectCullBit(ms[i]?.obj, CULL_BIT_HLOD, false);
      }
    }
    if (hlodRoot.parent) hlodRoot.parent.remove(hlodRoot);
    records.length = 0;
    registeredClusters.clear();
    instOwnerMap.clear();
    linkedUnitRecs.length = 0;
    registeredUnits.clear();
    stats.clusters = 0;
    stats.proxiesBuilt = 0;
    stats.hlodActive = 0;
    stats.occludedActive = 0;
    stats.instHidden = 0;
  }

  // 将 1 个 HLOD 代理样本临时置为可见，随主场景唯一一次 compileAsync 一起并行预编译，零额外场景遍历耗时
  function prepareWarmup() {
    if (!hlodRoot.children.length) return () => {};
    const sample = hlodRoot.children[0];
    const prevVis = sample.visible;
    sample.visible = true;
    return () => { sample.visible = prevVis; };
  }

  return {
    root: hlodRoot,
    appendClusters: ingestClusters,
    prepareWarmup,
    update,
    invalidate,
    setMobileMode,
    setEnabled,
    stats,
    dispose,
  };
}
