import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航大地图建筑遮挡与真实外轮廓系统（v6 · 全面重构版）：
 * 1. 严格按顶层片区（Zone_）隔离聚簇，绝不跨路/跨片区把不同建筑误合并（如老主楼与 1/2/3/4 号楼、晨兴厅与南花园各自独立）；
 * 2. 彻底删除破坏性的 AABB 吞并逻辑，改用「2D 真实三角面光栅化 + 高度场（heightGrid）」提取每栋楼的精确外轮廓：
 * - 支持任意 ExtrudeGeometry / 旋转建筑（知行楼、图书馆、体育馆、绿园建筑等）的真实平面形状；
 * - 保留真实大庭院中空洞（>= 24㎡，如新主楼回字中庭），只填补极小结构缝隙；
 * - 形态学去噪 + 边角简化，消除墙面凸起/窗框噪音产生的多余竖线；
 * 3. 彻底清理建筑透明后残留的「无意义底座（0.4~1.15m 勒脚/台基）」与悬浮屋檐（如知行楼屋顶）：
 * - 按与建筑真实 2D 轮廓的面积重叠度精确收录全部底座/台基/檐口/门厅/实例化窗户；
 * - 自动保护可步行广场与二层大平台（如新主楼二层平台、知行石材大广场），绝不隐藏玩家脚下的地面；
 * 4. 物理精确的 3D 视线射线 + 高度场遮挡判定（同时完美适配 2.5D 四向旋转、3D 自由俯仰、平行透视与普通透视）：
 * - 仅当建筑的真实 3D 体块真正挡在「主角身体 ↔ 相机视线」之间时才透明化，路旁不挡人的建筑绝不误透明；
 * - 远距离高楼（如 34m 新主楼）按真实俯仰角计算遮挡距离，不再被固定 26m 截断；
 * - 附带进出滞回缓冲与防抖，贴墙行走零闪烁。
*/
export function initCampusBuildingOcclusion(scene, { campusRoot, playgroundRoot } = {}) {
  const outlineRoot = new THREE.Group();
  outlineRoot.name = 'Campus_Foreground_Building_Outlines';
  scene.add(outlineRoot);

  const matOuterFill = new THREE.MeshBasicMaterial({
    color: 0xb8cae0,
    transparent: true,
    opacity: 0.13,
    depthTest: true,
    depthWrite: false,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  matOuterFill.userData.noPixelShade = true;

  const matOuterEdge = new THREE.LineBasicMaterial({
    color: 0x2f4358,
    transparent: true,
    opacity: 0.82,
    depthTest: true,
    depthWrite: false,
  });
  matOuterEdge.userData.noPixelShade = true;

  const GROUND_NAME_RE = /ground|road|asphalt|plaza|lawn|grass|water|pond|lake|curb|sidewalk|track|field|turf|bridge|sunken|shadow|line|mark|parking|fence|gate_bar/i;
  const SKIP_GROUP_RE = /^(CampusTrees|Campus_Static_Batches|Campus_Static_Batches_Interior|Zone_ZhixingNorth_Interior|Zone_Dorm7_Interior_1F_7F|Zone_CampusCars|Zone_CampusBikes|Campus_Unified_Bikes|Online_Remote_Players|Player_Root|West_Grandstand|Teleport_Beam_VFX)|(Bikes|Scooters)$/i;

  function isSkippedAncestry(obj) {
    let cur = obj;
    while (cur) {
      if (cur.name && SKIP_GROUP_RE.test(cur.name)) return true;
      if (cur.userData && (cur.userData._isSil || cur.userData.noBuildingFade || cur.userData.linkedFadeUnit)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function getTopZoneObj(obj, root) {
    let cur = obj;
    while (cur && cur.parent && cur.parent !== root) {
      cur = cur.parent;
    }
    return cur || root;
  }

  function isFoliageMat(mat) {
    const arr = Array.isArray(mat) ? mat : [mat];
    for (const m of arr) {
      if (!m) continue;
      if (m.userData && (m.userData._campus3to2Patched || m.userData._pxShade === 'foliage')) return true;
    }
    return false;
  }

  function isTransparentMat(mat) {
    const arr = Array.isArray(mat) ? mat : [mat];
    return arr.length > 0 && arr.every((m) => m && m.transparent && (m.opacity ?? 1) < 0.85);
  }

  function isAxisAlignedBox(obj) {
    if (!obj.geometry || obj.geometry.type !== 'BoxGeometry') return false;
    const e = obj.matrixWorld.elements;
    return (
      Math.abs(e[1]) < 1e-3 && Math.abs(e[2]) < 1e-3 &&
      Math.abs(e[4]) < 1e-3 && Math.abs(e[6]) < 1e-3 &&
      Math.abs(e[8]) < 1e-3 && Math.abs(e[9]) < 1e-3
    );
  }

  const allClusters = [];
  const allLinkedUnits = [];

  function ingestRoots(inputRoots, { treatRootAsZone = false } = {}) {
  const roots = (Array.isArray(inputRoots) ? inputRoots : [inputRoots]).filter(Boolean);
  if (!roots.length) return { clusters: [], linkedUnits: [] };
  for (const r of roots) r.updateMatrixWorld(true);

  const candidateItems = [];
  const candidateInstMeshes = [];
  const massSeeds = [];
  const tmpBox = new THREE.Box3();

  for (const r of roots) {
    r.traverse((obj) => {
      if (!obj.isMesh && !obj.isInstancedMesh) return;
      if (!obj.visible || isSkippedAncestry(obj)) return;
      if (isFoliageMat(obj.material)) return;
      if (obj.name && GROUND_NAME_RE.test(obj.name)) return;

      const zoneObj = treatRootAsZone ? r : getTopZoneObj(obj, r);

      if (obj.isInstancedMesh) {
        if (!obj.geometry || !obj.count) return;
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (!obj.geometry.boundingBox) return;
        candidateInstMeshes.push({ mesh: obj, zoneObj, isRootDirect: !treatRootAsZone && obj.parent === r });
        return;
      }

      if (!obj.geometry) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (!obj.geometry.boundingBox) return;
      tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);

      if (tmpBox.isEmpty()) return;
      if (tmpBox.min.x > 1200) return; // 跳过独立室内空间（如生活服务配套地下室 x=1280、知行室内 x=1600）

      const sx = tmpBox.max.x - tmpBox.min.x;
      const sy = tmpBox.max.y - tmpBox.min.y;
      const sz = tmpBox.max.z - tmpBox.min.z;
      const maxSpan = Math.max(sx, sz);
      const minSpan = Math.min(sx, sz);

      // 跳过纯贴地平面、标线、路面与超大块场地地台
      if (tmpBox.max.y <= 0.16 && sy <= 0.25) return;
      if ((obj.geometry.type === 'PlaneGeometry' || obj.geometry.type === 'RingGeometry' || obj.geometry.type === 'ShapeGeometry') && sy < 0.08 && tmpBox.max.y <= 0.24) return;
      if (maxSpan > 150 && sy <= 2.8) return;
      if (maxSpan > 165) return;

      const item = {
        obj,
        zoneObj,
        minX: tmpBox.min.x,
        maxX: tmpBox.max.x,
        minY: tmpBox.min.y,
        maxY: tmpBox.max.y,
        minZ: tmpBox.min.z,
        maxZ: tmpBox.max.z,
        sx,
        sy,
        sz,
        maxSpan,
        minSpan,
        area: sx * sz,
      };
      candidateItems.push(item);

      // 识别建筑主体结构块（排除 2F 可步行平台 <=3.6m、低矮矮墙、细杆、透明薄雨棚与跨路窄天桥）
      const isThinElevatedBridge = item.minY >= 3.8 && sy <= 4.8 && minSpan <= 10.0;
      const isTransparentAwning = sy < 3.5 && isTransparentMat(obj.material);
      if (
        item.maxY >= 3.85 &&
        sy >= 2.4 &&
        maxSpan >= 4.5 &&
        minSpan >= 2.2 &&
        !isThinElevatedBridge &&
        !isTransparentAwning
      ) {
        // 仅将窄跨高空天桥（短边 <= 10.5m）归为高空连廊，防止分层砌筑的整栋楼上层主体（如主M 3F/4F 跨度 12.4m）被误判而漏写高度场
        const isHighSkybridge = item.minY >= 8.0 && sy <= 8.5 && minSpan <= 10.5;
        massSeeds.push({
          ...item,
          isHighSkybridge,
          axisAlignedBox: isAxisAlignedBox(obj),
        });
      }
    });
  }

  // 第一步：仅在「同一顶层片区（zoneObj）」内将紧邻（间距 <= 0.85m）的建筑主体块编组为单栋建筑簇
  // 不允许高空过街天桥（isHighSkybridge）或不同片区的建筑互相粘连
  const clusters = [];
  const usedSeed = new Array(massSeeds.length).fill(false);

  // 先处理接地/主体体块，再把高空天桥归属到接触到的建筑簇
  const groundSeedsIdx = [];
  const bridgeSeedsIdx = [];
  for (let i = 0; i < massSeeds.length; i++) {
    if (massSeeds[i].isHighSkybridge) bridgeSeedsIdx.push(i);
    else groundSeedsIdx.push(i);
  }

  for (const startIdx of groundSeedsIdx) {
    if (usedSeed[startIdx]) continue;
    usedSeed[startIdx] = true;
    const seed0 = massSeeds[startIdx];
    const groupSeeds = [seed0];

    let expand = true;
    while (expand) {
      expand = false;
      for (const j of groundSeedsIdx) {
        if (usedSeed[j]) continue;
        const w = massSeeds[j];
        if (w.zoneObj !== seed0.zoneObj) continue;
        const touches = groupSeeds.some((g) =>
          g.minX - 1.25 <= w.maxX && g.maxX + 1.25 >= w.minX &&
          g.minZ - 1.25 <= w.maxZ && g.maxZ + 1.25 >= w.minZ
        );
        if (touches) {
          usedSeed[j] = true;
          groupSeeds.push(w);
          expand = true;
        }
      }
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const w of groupSeeds) {
      if (w.minX < minX) minX = w.minX;
      if (w.maxX > maxX) maxX = w.maxX;
      if (w.minY < minY) minY = w.minY;
      if (w.maxY > maxY) maxY = w.maxY;
      if (w.minZ < minZ) minZ = w.minZ;
      if (w.maxZ > maxZ) maxZ = w.maxZ;
    }

    clusters.push({
      zoneObj: seed0.zoneObj,
      minX, maxX, minY, maxY, minZ, maxZ,
      meshMinX: minX, meshMaxX: maxX, meshMinZ: minZ, meshMaxZ: maxZ,
      roofY: maxY,
      massSeeds: groupSeeds,
      allMeshes: [],
      structBoxes: [],
      instSlices: [],
      outerLoops: [],
      holeLoops: [],
      gridInfo: null,
      outerGhostGroup: null,
      faded: false,
      lastToggleAt: 0,
    });
  }

  // 把高空连廊/门楼天桥吸附到同一片区接触的建筑簇，仅用于同步隐藏与高度参考，不打穿地面轮廓
  for (const bi of bridgeSeedsIdx) {
    const b = massSeeds[bi];
    for (const cl of clusters) {
      if (cl.zoneObj !== b.zoneObj) continue;
      if (b.minX - 1.5 <= cl.maxX && b.maxX + 1.5 >= cl.minX && b.minZ - 1.5 <= cl.maxZ && b.maxZ + 1.5 >= cl.minZ) {
        cl.maxY = Math.max(cl.maxY, b.maxY);
        break;
      }
    }
  }

  // =========================================================================
  // 第二步：2D 三角面真实光栅化 + 高度场（heightGrid） + 去噪 + 庭院保留轮廓提取
  // =========================================================================
  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();

  function rasterizeClusterGrid(cl) {
    const spanX = cl.maxX - cl.minX;
    const spanZ = cl.maxZ - cl.minZ;
    const cellSize = Math.max(spanX, spanZ) > 105 ? 1.0 : 0.5;

    const originX = Math.floor((cl.minX - cellSize) / cellSize) * cellSize;
    const originZ = Math.floor((cl.minZ - cellSize) / cellSize) * cellSize;
    const nx = Math.max(2, Math.ceil((cl.maxX + cellSize - originX) / cellSize));
    const nz = Math.max(2, Math.ceil((cl.maxZ + cellSize - originZ) / cellSize));

    const solid = new Uint8Array(nx * nz);
    const height = new Float32Array(nx * nz);
    const bot = new Float32Array(nx * nz);
    bot.fill(1e9);

    const fillAABB = (minX, maxX, minZ, maxZ, botY, topY) => {
      const ix0 = Math.max(0, Math.floor((minX - originX) / cellSize));
      const ix1 = Math.min(nx - 1, Math.floor((maxX - originX - 1e-4) / cellSize));
      const iz0 = Math.max(0, Math.floor((minZ - originZ) / cellSize));
      const iz1 = Math.min(nz - 1, Math.floor((maxZ - originZ - 1e-4) / cellSize));
      for (let ix = ix0; ix <= ix1; ix++) {
        const row = ix * nz;
        for (let iz = iz0; iz <= iz1; iz++) {
          const idx = row + iz;
          solid[idx] = 1;
          if (topY > height[idx]) height[idx] = topY;
          if (botY < bot[idx]) bot[idx] = botY;
        }
      }
    };

    for (const seed of cl.massSeeds) {
      if (seed.isHighSkybridge) continue;
      // 仅对净空 > 2.6m 的高架门洞/过街连廊保留真实离地底高（如新主楼 20.5m 巨型大门洞上方桥体）；
      // 常规带台基/勒脚的落地楼体（minY <= 2.6m）仍按接地实墙 0m 处理，严防射线从低矮台基缝漏穿。
      const seedBotY = seed.minY <= 2.6 ? 0 : seed.minY;
      if (seed.axisAlignedBox) {
        fillAABB(seed.minX, seed.maxX, seed.minZ, seed.maxZ, seedBotY, seed.maxY);
        continue;
      }

      // 非盒体 / 旋转几何体：按真实世界空间三角面投影光栅化（还原知行 U 形、体育馆拱顶、图书馆缺口等真实形状）
      const geom = seed.obj.geometry;
      const posAttr = geom.attributes && geom.attributes.position;
      if (!posAttr) {
        fillAABB(seed.minX, seed.maxX, seed.minZ, seed.maxZ, seedBotY, seed.maxY);
        continue;
      }
      const indexAttr = geom.index;
      const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
      const mw = seed.obj.matrixWorld;
      let paintedAny = false;

      for (let t = 0; t < triCount; t++) {
        const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
        const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
        _v0.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
        _v1.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
        _v2.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);

        const ax = _v0.x, az = _v0.z;
        const bx = _v1.x, bz = _v1.z;
        const cx = _v2.x, cz = _v2.z;
        const area2 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(area2) < 1e-4) continue; // 跳过纯垂直墙面，仅用顶/底/斜面填充准确平面投影

        const triTopY = Math.max(_v0.y, _v1.y, _v2.y, seed.maxY * 0.92);
        const tMinX = Math.min(ax, bx, cx);
        const tMaxX = Math.max(ax, bx, cx);
        const tMinZ = Math.min(az, bz, cz);
        const tMaxZ = Math.max(az, bz, cz);

        const ix0 = Math.max(0, Math.floor((tMinX - originX) / cellSize));
        const ix1 = Math.min(nx - 1, Math.floor((tMaxX - originX) / cellSize));
        const iz0 = Math.max(0, Math.floor((tMinZ - originZ) / cellSize));
        const iz1 = Math.min(nz - 1, Math.floor((tMaxZ - originZ) / cellSize));

        const sgn = area2 > 0 ? 1 : -1;
        for (let ix = ix0; ix <= ix1; ix++) {
          const px = originX + (ix + 0.5) * cellSize;
          const row = ix * nz;
          for (let iz = iz0; iz <= iz1; iz++) {
            const pz = originZ + (iz + 0.5) * cellSize;
            const e0 = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) * sgn;
            if (e0 < -1e-4) continue;
            const e1 = ((cx - bx) * (pz - bz) - (cz - bz) * (px - bx)) * sgn;
            if (e1 < -1e-4) continue;
            const e2 = ((ax - cx) * (pz - cz) - (az - cz) * (px - cx)) * sgn;
            if (e2 < -1e-4) continue;
            const idx = row + iz;
            solid[idx] = 1;
            if (triTopY > height[idx]) height[idx] = triTopY;
            if (seedBotY < bot[idx]) bot[idx] = seedBotY;
            paintedAny = true;
          }
        }
      }

      if (!paintedAny) {
        fillAABB(seed.minX, seed.maxX, seed.minZ, seed.maxZ, seedBotY, seed.maxY);
      }
    }

    // 2.1 形态学微缝弥合：若空格左右或上下均被实体夹住，填平 1 格建造微缝（不外扩建筑轮廓）
    const fillSeam = [];
    for (let ix = 1; ix < nx - 1; ix++) {
      for (let iz = 1; iz < nz - 1; iz++) {
        const idx = ix * nz + iz;
        if (solid[idx]) continue;
        const lr = solid[(ix - 1) * nz + iz] && solid[(ix + 1) * nz + iz];
        const ud = solid[ix * nz + (iz - 1)] && solid[ix * nz + (iz + 1)];
        if (lr || ud) {
          const nIdxs = [
            (ix - 1) * nz + iz,
            (ix + 1) * nz + iz,
            ix * nz + (iz - 1),
            ix * nz + (iz + 1),
          ];
          let nh = 0;
          let nbot = 1e9;
          for (let k = 0; k < 4; k++) {
            const ni = nIdxs[k];
            if (!solid[ni]) continue;
            if (height[ni] > nh) nh = height[ni];
            if (bot[ni] < nbot) nbot = bot[ni];
          }
          fillSeam.push([idx, nh, nbot > 1e8 ? 0 : nbot]);
        }
      }
    }
    for (const [idx, nh, nbot] of fillSeam) {
      solid[idx] = 1;
      height[idx] = nh;
      bot[idx] = nbot;
    }

    // 2.2 去除孤立 1 格噪点尖刺（三面以上临空且孤立的细小墙饰突刺）
    for (let pass = 0; pass < 2; pass++) {
      const prune = [];
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          const idx = ix * nz + iz;
          if (!solid[idx]) continue;
          let nb = 0;
          if (ix > 0 && solid[(ix - 1) * nz + iz]) nb++;
          if (ix < nx - 1 && solid[(ix + 1) * nz + iz]) nb++;
          if (iz > 0 && solid[ix * nz + (iz - 1)]) nb++;
          if (iz < nz - 1 && solid[ix * nz + (iz + 1)]) nb++;
          if (nb <= 1) prune.push(idx);
        }
      }
      if (!prune.length) break;
      for (const idx of prune) {
        solid[idx] = 0;
        height[idx] = 0;
        bot[idx] = 1e9;
      }
    }

    // 2.3 连通域分析：保留面积 >= 24㎡ 的真实大中庭（如新主楼中庭），仅填补 < 24㎡ 的内部小天井/墙洞
    const extW = nx + 2;
    const extH = nz + 2;
    const vis = new Uint8Array(extW * extH);
    const bfs = [];
    // 从外框 (0,0) Flood-Fill 标记外部空气为 1
    vis[0] = 1;
    bfs.push(0);
    const d4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let head = 0;
    while (head < bfs.length) {
      const code = bfs[head++];
      const cx = (code / extH) | 0;
      const cz = code - cx * extH;
      for (let d = 0; d < 4; d++) {
        const kx = cx + d4[d][0];
        const kz = cz + d4[d][1];
        if (kx < 0 || kx >= extW || kz < 0 || kz >= extH) continue;
        const kCode = kx * extH + kz;
        if (vis[kCode]) continue;
        const isInteriorSolid = (kx >= 1 && kx <= nx && kz >= 1 && kz <= nz) && solid[(kx - 1) * nz + (kz - 1)] === 1;
        if (isInteriorSolid) continue;
        vis[kCode] = 1;
        bfs.push(kCode);
      }
    }

    // 检查所有未触及外部空气的封闭空腔
    const cellArea = cellSize * cellSize;
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        if (solid[ix * nz + iz]) continue;
        const eCode = (ix + 1) * extH + (iz + 1);
        if (vis[eCode]) continue;
        // 收集该封闭空腔的所有格
        const comp = [];
        const q = [eCode];
        vis[eCode] = 2;
        let qh = 0;
        let maxNeighborH = cl.roofY;
        let minNeighborBot = 1e9;
        while (qh < q.length) {
          const cur = q[qh++];
          const ex = (cur / extH) | 0;
          const ez = cur - ex * extH;
          comp.push([ex - 1, ez - 1]);
          for (let d = 0; d < 4; d++) {
            const kx = ex + d4[d][0];
            const kz = ez + d4[d][1];
            if (kx < 1 || kx > nx || kz < 1 || kz > nz) continue;
            const si = (kx - 1) * nz + (kz - 1);
            if (solid[si]) {
              if (height[si] > 0) maxNeighborH = Math.min(maxNeighborH, height[si]);
              if (bot[si] < minNeighborBot) minNeighborBot = bot[si];
              continue;
            }
            const kc = kx * extH + kz;
            if (!vis[kc]) {
              vis[kc] = 2;
              q.push(kc);
            }
          }
        }
        // 仅填平 < 24㎡ 的微小空腔，真实大庭院完整保留为中空洞
        if (comp.length * cellArea < 24.0) {
          const fillBot = minNeighborBot > 1e8 ? 0 : minNeighborBot;
          for (const [cx, cz] of comp) {
            const idx = cx * nz + cz;
            solid[idx] = 1;
            height[idx] = maxNeighborH;
            bot[idx] = fillBot;
          }
        }
      }
    }

    // 2.4 计算面积加权 80 分位屋顶高度（避免楼顶极小电梯间/水箱把整栋楼轮廓拉高一大截）
    const hSamples = [];
    for (let i = 0; i < height.length; i++) {
      if (solid[i] && height[i] > 0) hSamples.push(height[i]);
    }
    if (hSamples.length) {
      hSamples.sort((a, b) => a - b);
      cl.roofY = hSamples[Math.min(hSamples.length - 1, Math.floor(hSamples.length * 0.80))];
    }

    cl.gridInfo = { originX, originZ, cellSize, nx, nz, solid, height, bot };
  }

  function simplifyBuildingLoop(rawPts, eps = 0.72) {
    if (rawPts.length <= 4) return rawPts;

    // 1. 移除严格共线点
    const stripCollinear = (arr) => {
      const out = [];
      const n = arr.length;
      for (let i = 0; i < n; i++) {
        const a = arr[(i - 1 + n) % n];
        const b = arr[i];
        const c = arr[(i + 1) % n];
        const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
        if (Math.abs(cross) > 1e-3) out.push(b);
      }
      return out.length >= 3 ? out : arr;
    };

    let pts = stripCollinear(rawPts);

    // 2. 折叠细碎墙面凸起折角（如 <=2.2m 的外墙装饰壁柱/窗台凸起/凹槽噪音）
    let changed = true;
    let guard = 0;
    while (changed && pts.length > 4 && guard++ < 14) {
      changed = false;
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % n];
        const p3 = pts[(i + 2) % n];
        const d12 = Math.hypot(p2.x - p1.x, p2.z - p1.z);
        if (d12 > 2.3) continue;
        // 若 p0->p1 与 p2->p3 几乎平行，则 p1->p2 是一个微小台阶抖动：拉直对齐
        const dx0 = p1.x - p0.x, dz0 = p1.z - p0.z;
        const dx2 = p3.x - p2.x, dz2 = p3.z - p2.z;
        const l0 = Math.hypot(dx0, dz0), l2 = Math.hypot(dx2, dz2);
        if (l0 > 0.1 && l2 > 0.1) {
          const dot = (dx0 * dx2 + dz0 * dz2) / (l0 * l2);
          if (dot > 0.90 && Math.min(l0, l2) <= 3.8) {
            pts.splice(i, 2);
            changed = true;
            break;
          }
        }
      }
      if (changed) pts = stripCollinear(pts);
    }

    // 3. 环形 Ramer-Douglas-Peucker 简化（清除阶梯锯齿并保留折角斜边与直角拐角）
    const distPointSeg = (p, a, b) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) return Math.hypot(p.x - a.x, p.z - a.z);
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
      return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
    };

    const rdp = (arr, e) => {
      if (arr.length <= 2) return arr;
      let maxD = 0, idx = 0;
      for (let i = 1; i < arr.length - 1; i++) {
        const d = distPointSeg(arr[i], arr[0], arr[arr.length - 1]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > e) {
        const left = rdp(arr.slice(0, idx + 1), e);
        const right = rdp(arr.slice(idx), e);
        return left.slice(0, -1).concat(right);
      }
      return [arr[0], arr[arr.length - 1]];
    };

    if (pts.length > 6) {
      // 以最远点对切开做闭合 RDP
      let iA = 0, iB = Math.floor(pts.length / 2), bestD = -1;
      for (let i = 0; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - pts[0].x, pts[i].z - pts[0].z);
        if (d > bestD) { bestD = d; iB = i; }
      }
      if (iB > 1 && iB < pts.length - 1) {
        const s1 = rdp(pts.slice(iA, iB + 1), eps);
        const s2 = rdp(pts.slice(iB).concat([pts[0]]), eps);
        const merged = s1.slice(0, -1).concat(s2.slice(0, -1));
        if (merged.length >= 3) pts = stripCollinear(merged);
      }
    }

    return pts.length >= 3 ? pts : rawPts;
  }

  function extractClusterContours(cl) {
    const { originX, originZ, cellSize, nx, nz, solid } = cl.gridInfo;
    const isSolid = (ix, iz) => ix >= 0 && ix < nx && iz >= 0 && iz < nz && solid[ix * nz + iz] === 1;

    // 收集所有有向边界边（在 X 向右、Z 向下平面内：外环顺时针 signedArea > 0，内庭院洞逆时针 signedArea < 0）
    // 方向编号：0=+X(东), 1=+Z(南), 2=-X(西), 3=-Z(北)
    const edgesFrom = new Map();
    const addEdge = (vx1, vz1, vx2, vz2, dir) => {
      const k = `${vx1},${vz1}`;
      let list = edgesFrom.get(k);
      if (!list) { list = []; edgesFrom.set(k, list); }
      list.push({ vx2, vz2, dir, used: false });
    };

    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        if (!isSolid(ix, iz)) continue;
        if (!isSolid(ix, iz - 1)) addEdge(ix, iz, ix + 1, iz, 0);         // 北边向东
        if (!isSolid(ix + 1, iz)) addEdge(ix + 1, iz, ix + 1, iz + 1, 1); // 东边向南
        if (!isSolid(ix, iz + 1)) addEdge(ix + 1, iz + 1, ix, iz + 1, 2); // 南边向西
        if (!isSolid(ix - 1, iz)) addEdge(ix, iz + 1, ix, iz, 3);         // 西边向北
      }
    }

    const outers = [];
    const holes = [];

    for (const [startKey, list] of edgesFrom.entries()) {
      const [sx, sz] = startKey.split(',').map(Number);
      for (const e0 of list) {
        if (e0.used) continue;
        e0.used = true;
        const loop = [{ x: originX + sx * cellSize, z: originZ + sz * cellSize }];
        let cx = e0.vx2, cz = e0.vz2, prevDir = e0.dir;
        let guard = 0;
        while ((cx !== sx || cz !== sz) && guard++ < 4096) {
          loop.push({ x: originX + cx * cellSize, z: originZ + cz * cellSize });
          const nextList = edgesFrom.get(`${cx},${cz}`);
          if (!nextList) break;
          // 在 4 度鞍点按「右转 → 直行 → 左转」优先级追踪，保证外环与内洞绝不自交错切
          const prefOrder = [(prevDir + 1) & 3, prevDir, (prevDir + 3) & 3, (prevDir + 2) & 3];
          let picked = null;
          for (const pd of prefOrder) {
            picked = nextList.find((cand) => !cand.used && cand.dir === pd);
            if (picked) break;
          }
          if (!picked) break;
          picked.used = true;
          cx = picked.vx2;
          cz = picked.vz2;
          prevDir = picked.dir;
        }
        if (loop.length < 4) continue;

        // 计算有向面积（X向东、Z向南：顺时针外环 area > 0，逆时针内洞 area < 0）
        let area2 = 0;
        for (let i = 0; i < loop.length; i++) {
          const a = loop[i], b = loop[(i + 1) % loop.length];
          area2 += a.x * b.z - b.x * a.z;
        }
        const area = area2 * 0.5;
        const simplified = simplifyBuildingLoop(loop, cellSize >= 1.0 ? 1.35 : 1.15);
        if (area >= 18.0) {
          outers.push({ pts: simplified, area });
        } else if (area <= -24.0) {
          holes.push({ pts: simplified, area: -area });
        }
      }
    }

    outers.sort((a, b) => b.area - a.area);
    cl.totalSolidArea = outers.reduce((s, o) => s + o.area, 0);
    cl.outerLoops = outers.length ? outers.map((o) => o.pts) : [];
    cl.holeLoops = holes.map((h) => h.pts);
  }

  for (const cl of clusters) {
    rasterizeClusterGrid(cl);
    extractClusterContours(cl);
  }
  // 过滤掉总投影面积 < 24㎡ 的零星独立亭/牌坊小物件（只保留真正的建筑物）
  for (let i = clusters.length - 1; i >= 0; i--) {
    if (!clusters[i].outerLoops.length || clusters[i].totalSolidArea < 24.0) {
      clusters.splice(i, 1);
    }
  }

  // 查询某点是否落在建筑真实 2D 网格内（支持 marginCells 格容差）
  function isPointNearClusterGrid(cl, x, z, marginCells = 0) {
    const g = cl.gridInfo;
    if (!g) return false;
    const ix = Math.floor((x - g.originX) / g.cellSize);
    const iz = Math.floor((z - g.originZ) / g.cellSize);
    if (marginCells <= 0) {
      return ix >= 0 && ix < g.nx && iz >= 0 && iz < g.nz && g.solid[ix * g.nz + iz] === 1;
    }
    const x0 = Math.max(0, ix - marginCells);
    const x1 = Math.min(g.nx - 1, ix + marginCells);
    const z0 = Math.max(0, iz - marginCells);
    const z1 = Math.min(g.nz - 1, iz + marginCells);
    for (let cx = x0; cx <= x1; cx++) {
      const row = cx * g.nz;
      for (let cz = z0; cz <= z1; cz++) {
        if (g.solid[row + cz] === 1) return true;
      }
    }
    return false;
  }

  function sampleClusterHeight(cl, x, z) {
    const g = cl.gridInfo;
    if (!g) return 0;
    const ix = Math.floor((x - g.originX) / g.cellSize);
    const iz = Math.floor((z - g.originZ) / g.cellSize);
    if (ix < 0 || ix >= g.nx || iz < 0 || iz >= g.nz) return 0;
    return g.height[ix * g.nz + iz];
  }

  function calcBoxOverlapFrac(cl, minX, maxX, minZ, maxZ, marginCells = 0) {
    const N = 4;
    let hit = 0;
    const dx = maxX - minX;
    const dz = maxZ - minZ;
    for (let i = 0; i < N; i++) {
      const x = minX + ((i + 0.5) / N) * dx;
      for (let j = 0; j < N; j++) {
        const z = minZ + ((j + 0.5) / N) * dz;
        if (isPointNearClusterGrid(cl, x, z, marginCells)) hit++;
      }
    }
    return hit / (N * N);
  }

  // =========================================================================
  // 第三步：精准收录每个建筑簇的全部构件（含所有 0.4~1.15m 底座/勒脚与大屋檐，同时保护可步行广场/平台）
  // =========================================================================
  const clustersByZone = new Map();
  for (const cl of clusters) {
    let list = clustersByZone.get(cl.zoneObj);
    if (!list) { list = []; clustersByZone.set(cl.zoneObj, list); }
    list.push(cl);
  }

  function attachItemToCluster(cl, it) {
    const walkableSlab = it.minY <= 0.5 && it.maxY >= 1.8 && it.maxY <= 4.0 && it.area >= 120;
    cl.allMeshes.push({
      obj: it.obj,
      origVis: it.obj.visible,
      maxY: it.maxY,
      walkableSlab,
    });
    if (!walkableSlab && it.maxY >= 2.0) {
      if (it.minX < cl.meshMinX) cl.meshMinX = it.minX;
      if (it.maxX > cl.meshMaxX) cl.meshMaxX = it.maxX;
      if (it.minZ < cl.meshMinZ) cl.meshMinZ = it.minZ;
      if (it.maxZ > cl.meshMaxZ) cl.meshMaxZ = it.maxZ;
      cl.structBoxes.push({
        minX: it.minX, maxX: it.maxX,
        minY: it.minY, maxY: it.maxY,
        minZ: it.minZ, maxZ: it.maxZ,
      });
    }
  }

  function isTouchingClusterStructBox(cl, minX, maxX, minY, maxY, minZ, maxZ, pad = 0.45) {
    const boxes = cl.structBoxes;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (
        maxX >= b.minX - pad && minX <= b.maxX + pad &&
        maxY >= b.minY - pad && minY <= b.maxY + pad &&
        maxZ >= b.minZ - pad && minZ <= b.maxZ + pad
      ) {
        return true;
      }
    }
    return false;
  }

  const unassignedFacadeItems = [];

  for (const it of candidateItems) {
    const zoneClusters = clustersByZone.get(it.zoneObj);
    if (!zoneClusters || !zoneClusters.length) continue;

    const cx = (it.minX + it.maxX) * 0.5;
    const cz = (it.minZ + it.maxZ) * 0.5;
    let bestCl = null;
    let bestScore = 0;

    for (const cl of zoneClusters) {
      // 快速包围盒过滤
      const pad = it.minY >= 2.0 ? 12.0 : 5.0;
      if (
        it.maxX < cl.minX - pad || it.minX > cl.maxX + pad ||
        it.maxZ < cl.minZ - pad || it.minZ > cl.maxZ + pad
      ) continue;

      const isHighPart = it.minY >= 2.0;
      const isLowPart = it.maxY <= 1.65;
      const marginC = cl.gridInfo.cellSize <= 0.5 ? 2 : 1; // ~1.0m 贴墙容差

      if (isHighPart) {
        // 高空构件（屋顶、檐口、雨棚、楼牌、阳台、过街天桥）
        const frac = calcBoxOverlapFrac(cl, it.minX, it.maxX, it.minZ, it.maxZ, marginC + 2);
        const centerHit = isPointNearClusterGrid(cl, cx, cz, marginC + 5);
        if (frac >= 0.20 || centerHit) {
          const score = frac + (centerHit ? 0.5 : 0);
          if (score > bestScore) { bestScore = score; bestCl = cl; }
        }
      } else if (isLowPart) {
        // 低矮构件（底座/勒脚/台基/散水/入口踏步/墙脚空调）：
        // 排除超长细长街边道牙/围墙（如 0.6×135m 路沿墙）
        if (it.maxSpan > 28 && it.minSpan < 1.2) continue;
        const fracTight = calcBoxOverlapFrac(cl, it.minX, it.maxX, it.minZ, it.maxZ, 1);
        const isWallEdgeTrim = it.minSpan <= 2.2 && calcBoxOverlapFrac(cl, it.minX, it.maxX, it.minZ, it.maxZ, marginC) >= 0.65;
        const isSmallAttached = it.maxSpan <= 6.5 && it.minSpan <= 4.0 && isPointNearClusterGrid(cl, cx, cz, marginC);
        // 只有 >= 45% 落在建筑投影内的结构底座（排除室外大广场）或紧贴墙边的勒脚条/小踏步才归属建筑
        if (fracTight >= 0.45 || isWallEdgeTrim || isSmallAttached) {
          const score = fracTight + (isWallEdgeTrim ? 0.35 : 0) + (isSmallAttached ? 0.3 : 0);
          if (score > bestScore) { bestScore = score; bestCl = cl; }
        }
      } else {
        // 中层立面构件（1F 墙体、门厅、门廊立柱、窗框、入口翼墙）：
        const frac = calcBoxOverlapFrac(cl, it.minX, it.maxX, it.minZ, it.maxZ, 1);
        const isWalkableDeckLike = it.maxY <= 4.0 && it.area >= 120 && frac < 0.55;
        if (isWalkableDeckLike) continue; // 保护新主楼 78×52m 中庭二层可步行平台
        const nearWall = isPointNearClusterGrid(cl, cx, cz, marginC + 4) ||
          calcBoxOverlapFrac(cl, it.minX, it.maxX, it.minZ, it.maxZ, marginC + 3) >= 0.50;
        const isFacadeAttached = it.maxY > 1.8 && it.minSpan <= 6.0 && nearWall;
        if (frac >= 0.30 || isFacadeAttached) {
          const score = frac + (isFacadeAttached ? 0.35 : 0);
          if (score > bestScore) { bestScore = score; bestCl = cl; }
        }
      }
    }

    if (bestCl) {
      attachItemToCluster(bestCl, it);
    } else if (
      it.maxY > 1.2 &&
      it.maxSpan <= 16.0 &&
      it.obj.geometry.type !== 'CylinderGeometry' &&
      !(it.maxY <= 4.0 && it.area >= 120)
    ) {
      unassignedFacadeItems.push(it);
    }
  }

  // 传递吸附外凸门廊/凸柱上的附属门窗与楼牌（如外凸 3.2m 门厅前端的玻璃门与门头牌，绝不遗留悬浮窗/牌）
  for (const it of unassignedFacadeItems) {
    const zoneClusters = clustersByZone.get(it.zoneObj);
    if (!zoneClusters) continue;
    for (const cl of zoneClusters) {
      if (isTouchingClusterStructBox(cl, it.minX, it.maxX, it.minY, it.maxY, it.minZ, it.maxZ, 0.45)) {
        attachItemToCluster(cl, it);
        break;
      }
    }
  }

  // 收录所有 InstancedMesh（窗户玻璃、窗框、分格缝、建筑外观构件、百叶、飞椽、立柱）的逐实例精确归属
  {
    const instMat = new THREE.Matrix4();
    const worldMat = new THREE.Matrix4();
    const instBox = new THREE.Box3();
    for (const entry of candidateInstMeshes) {
      const im = entry.mesh;
      const gb = im.geometry.boundingBox;
      if (!gb) continue;
      const candidateClusters = entry.isRootDirect ? clusters : (clustersByZone.get(entry.zoneObj) || []);
      if (!candidateClusters.length) continue;

      const n = im.count || 0;
      const perCluster = new Map();
      for (let idx = 0; idx < n; idx++) {
        im.getMatrixAt(idx, instMat);
        worldMat.multiplyMatrices(im.matrixWorld, instMat);
        instBox.copy(gb).applyMatrix4(worldMat);
        if (instBox.isEmpty() || instBox.min.x > 1200) continue;
        const sy = instBox.max.y - instBox.min.y;
        if (instBox.max.y <= 0.18 || (instBox.max.y <= 0.25 && sy < 0.12)) continue;

        const cx = (instBox.min.x + instBox.max.x) * 0.5;
        const cz = (instBox.min.z + instBox.max.z) * 0.5;

        let pickedCl = null;
        let pickedScore = 0;
        for (let ci = 0; ci < candidateClusters.length; ci++) {
          const cl = candidateClusters[ci];
          if (instBox.min.y > cl.maxY + 4.5) continue;
          if (
            cx < cl.meshMinX - 2.6 || cx > cl.meshMaxX + 2.6 ||
            cz < cl.meshMinZ - 2.6 || cz > cl.meshMaxZ + 2.6
          ) continue;

          let score = 0;
          if (isPointNearClusterGrid(cl, cx, cz, 1)) {
            score = 4;
          } else if (
            isTouchingClusterStructBox(
              cl,
              instBox.min.x, instBox.max.x,
              instBox.min.y, instBox.max.y,
              instBox.min.z, instBox.max.z,
              0.45
            )
          ) {
            // 紧贴任何已归属该建筑的外凸楼梯柱墩/门廊/雨棚/屋顶机房（如 11公寓南侧两座凸出 1.55m 楼梯柱墩上的窗户与铝板分缝）
            score = 3;
          } else {
            const marginTight = cl.gridInfo.cellSize <= 0.5 ? 3 : 2; // ~1.5m
            const marginWide = cl.gridInfo.cellSize <= 0.5 ? 5 : 3;  // ~2.5m（覆盖高于 1.15m 的外凸立面窗/幕墙/空调）
            if (isPointNearClusterGrid(cl, cx, cz, marginTight)) {
              score = 2;
            } else if (instBox.max.y >= 1.15 && isPointNearClusterGrid(cl, cx, cz, marginWide)) {
              score = 1;
            }
          }

          if (score > pickedScore) {
            pickedScore = score;
            pickedCl = cl;
            if (score === 4) break;
          }
        }

        if (pickedCl) {
          let list = perCluster.get(pickedCl);
          if (!list) {
            list = { indices: [], origFloats: [] };
            perCluster.set(pickedCl, list);
          }
          list.indices.push(idx);
          const e = instMat.elements;
          for (let k = 0; k < 16; k++) list.origFloats.push(e[k]);
        }
      }
      for (const [cl, data] of perCluster.entries()) {
        cl.instSlices.push({
          mesh: im,
          indices: new Int32Array(data.indices),
          origFloats: new Float32Array(data.origFloats),
        });
      }
    }
  }

  // 第三点五步：注册跨簇/整体联动隐形组（如知行楼空中连廊 + 上方整张天棚网格：任意关联建筑簇隐形时，整组同步一次性隐形，绝不逐根拆散）
  const linkedUnits = [];
  {
    const lBox = new THREE.Box3();
    const gBox = new THREE.Box3();
    for (const [zoneObj, zoneClusters] of clustersByZone.entries()) {
      const cfgs = zoneObj && zoneObj.userData && zoneObj.userData.linkedFadeGroups;
      if (!cfgs || !cfgs.length || !zoneClusters.length) continue;
      for (let ci = 0; ci < cfgs.length; ci++) {
        const cfg = cfgs[ci];
        const grp = cfg && cfg.group;
        if (!grp) continue;
        grp.updateMatrixWorld(true);
        const allMeshes = [];
        gBox.makeEmpty();
        grp.traverse((m) => {
          if (!m.isMesh || !m.geometry) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          if (!m.geometry.boundingBox) return;
          lBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
          if (lBox.isEmpty()) return;
          gBox.union(lBox);
          allMeshes.push({
            obj: m,
            origVis: m.visible,
            maxY: lBox.max.y,
            walkableSlab: false,
          });
        });
        if (!allMeshes.length) continue;

        let targetClusters = [];
        if (cfg.linkToAllZoneClusters) {
          targetClusters = zoneClusters.slice();
        } else if (cfg.linkToNearestCluster && !gBox.isEmpty()) {
          const gx = (gBox.min.x + gBox.max.x) * 0.5;
          const gz = (gBox.min.z + gBox.max.z) * 0.5;
          let bestCl = zoneClusters[0];
          let bestD2 = Infinity;
          for (const cl of zoneClusters) {
            const nx = Math.max(cl.minX, Math.min(gx, cl.maxX));
            const nz = Math.max(cl.minZ, Math.min(gz, cl.maxZ));
            const d2 = (nx - gx) * (nx - gx) + (nz - gz) * (nz - gz);
            if (d2 < bestD2) { bestD2 = d2; bestCl = cl; }
          }
          if (bestCl) targetClusters = [bestCl];
        }
        if (!targetClusters.length) continue;

        linkedUnits.push({
          name: grp.name || `LinkedUnit_${allLinkedUnits.length + linkedUnits.length}`,
          zoneObj,
          group: grp,
          allMeshes,
          clusters: targetClusters,
          faded: false,
        });
      }
    }
  }

  for (let i = 0; i < clusters.length; i++) {
    allClusters.push(clusters[i]);
    const g = ensureOuterGhost(clusters[i]);
    if (g) g.visible = false;
  }
  for (let i = 0; i < linkedUnits.length; i++) {
    allLinkedUnits.push(linkedUnits[i]);
  }
  _lastPx = 1e9;
  return { clusters, linkedUnits };
  }

  const clusters = allClusters;
  const linkedUnits = allLinkedUnits;

  // =========================================================================
  // 第四步：构建纯净外轮廓半透明壳 + 外棱线（支持真庭院中空洞，零内部体块分割线与零底座）
  // =========================================================================
  function ensureOuterGhost(cl) {
    if (cl.outerGhostGroup) return cl.outerGhostGroup;
    const grp = new THREE.Group();
    grp.visible = false;

    const baseY = cl.minY > 3.2 ? cl.minY : 0.08;
    const topY = Math.max(baseY + 3.2, cl.roofY);
    const height = topY - baseY;

    const linePts = [];
    const addLoopEdges = (pts) => {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        linePts.push(a.x, topY, a.z, b.x, topY, b.z);
        linePts.push(a.x, baseY, a.z, b.x, baseY, b.z);
        linePts.push(a.x, baseY, a.z, a.x, topY, a.z);
      }
    };

    const shapes = [];
    for (let li = 0; li < cl.outerLoops.length; li++) {
      const poly = cl.outerLoops[li];
      if (poly.length < 3) continue;
      const shape = new THREE.Shape();
      for (let i = 0; i < poly.length; i++) {
        if (i === 0) shape.moveTo(poly[i].x, -poly[i].z);
        else shape.lineTo(poly[i].x, -poly[i].z);
      }
      shape.closePath();
      addLoopEdges(poly);

      // 主外环挂载所有真实大庭院中空洞
      if (li === 0 && cl.holeLoops.length) {
        for (const hPts of cl.holeLoops) {
          if (hPts.length < 3) continue;
          const hp = new THREE.Path();
          for (let i = 0; i < hPts.length; i++) {
            if (i === 0) hp.moveTo(hPts[i].x, -hPts[i].z);
            else hp.lineTo(hPts[i].x, -hPts[i].z);
          }
          hp.closePath();
          shape.holes.push(hp);
          addLoopEdges(hPts);
        }
      }
      shapes.push(shape);
    }

    if (shapes.length) {
      const extrudeGeo = new THREE.ExtrudeGeometry(shapes, {
        depth: height,
        bevelEnabled: false,
        steps: 1,
      });
      extrudeGeo.rotateX(-Math.PI / 2);
      extrudeGeo.translate(0, baseY, 0);

      const fillMesh = new THREE.Mesh(extrudeGeo, matOuterFill);
      fillMesh.renderOrder = 940;
      fillMesh.castShadow = false;
      fillMesh.receiveShadow = false;
      fillMesh.userData.noPixelShade = true;
      grp.add(fillMesh);
    }

    if (linePts.length) {
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
      const edgeLines = new THREE.LineSegments(edgeGeo, matOuterEdge);
      edgeLines.renderOrder = 945;
      edgeLines.userData.noPixelShade = true;
      grp.add(edgeLines);
    }

    outlineRoot.add(grp);
    cl.outerGhostGroup = grp;
    return grp;
  }

  const _zeroMat4 = new THREE.Matrix4().makeScale(0, 0, 0);
  const _restoreMat4 = new THREE.Matrix4();

  function syncLinkedUnits() {
    let anyChanged = false;
    for (let ui = 0; ui < linkedUnits.length; ui++) {
      const unit = linkedUnits[ui];
      let shouldFade = false;
      for (let ci = 0; ci < unit.clusters.length; ci++) {
        if (unit.clusters[ci].faded) { shouldFade = true; break; }
      }
      if (unit.faded === shouldFade) continue;
      unit.faded = shouldFade;
      anyChanged = true;
      for (let i = 0; i < unit.allMeshes.length; i++) {
        const entry = unit.allMeshes[i];
        entry.obj.visible = shouldFade ? false : entry.origVis;
      }
    }
    return anyChanged;
  }

  function setClusterFaded(cl, fade, nowMs, playerY = 0, forceImmediate = false) {
    if (cl.faded === fade) return false;
    if (!forceImmediate && nowMs - cl.lastToggleAt < 220) return false;
    cl.faded = fade;
    cl.lastToggleAt = nowMs;
    if (fade) {
      const og = ensureOuterGhost(cl);
      og.visible = true;
      for (let i = 0; i < cl.allMeshes.length; i++) {
        const entry = cl.allMeshes[i];
        // 若玩家正站立在该高架可步行平台上方，绝不隐藏脚下平台
        if (entry.walkableSlab && playerY >= entry.maxY - 0.6) continue;
        entry.obj.visible = false;
      }
      for (let s = 0; s < cl.instSlices.length; s++) {
        const sl = cl.instSlices[s];
        const im = sl.mesh;
        const idxs = sl.indices;
        for (let k = 0; k < idxs.length; k++) {
          im.setMatrixAt(idxs[k], _zeroMat4);
        }
        im.instanceMatrix.needsUpdate = true;
      }
    } else {
      if (cl.outerGhostGroup) cl.outerGhostGroup.visible = false;
      for (let i = 0; i < cl.allMeshes.length; i++) {
        const entry = cl.allMeshes[i];
        entry.obj.visible = entry.origVis;
      }
      for (let s = 0; s < cl.instSlices.length; s++) {
        const sl = cl.instSlices[s];
        const im = sl.mesh;
        const idxs = sl.indices;
        const floats = sl.origFloats;
        for (let k = 0; k < idxs.length; k++) {
          _restoreMat4.fromArray(floats, k * 16);
          im.setMatrixAt(idxs[k], _restoreMat4);
        }
        im.instanceMatrix.needsUpdate = true;
      }
    }
    syncLinkedUnits();
    return true;
  }

  // =========================================================================
  // 第五步：物理精确的 3D 视线射线 + 高度场（heightGrid）遮挡判定
  // =========================================================================
  const _camDir = new THREE.Vector3();
  const _toCam = new THREE.Vector3();
  const _pMid = new THREE.Vector3();
  // 进入判定贴合主角真实肩宽（±0.28m，杜绝斜角墙/退凹门廊旁 1.35m 宽扫射线擦边误隐形）；退出判定保留适度滞回防闪烁
  const ENTRY_LATS = [-0.28, 0, 0.28];
  const EXIT_LATS = [-1.1, -0.45, 0, 0.45, 1.1];

  function isClusterOccludingPlayer(cl, px, py, pz, toCamX, toCamY, toCamZ, rightX, rightZ, maxCamDist) {
    const isFaded = cl.faded;
    const yBase = py + (isFaded ? 0.25 : 0.55);
    const heightMargin = isFaded ? 0.9 : -0.15;
    const topLim = cl.maxY + (isFaded ? 1.0 : 0.0);

    // 玩家本身已经高于整栋楼屋顶时，楼在脚下，绝不触发透明
    if (py >= cl.roofY - 0.8) return false;

    // 开放式入口门廊/拱廊/室外无障碍坡道区：当相机位于开放开口一侧向内看时，对应邻接建筑处于玩家后方/头顶敞开拱洞，绝不误触发透明
    // 支持正交与任意 45° 斜向开口向量（精确二维点积）
    const porches = cl.zoneObj && cl.zoneObj.userData && cl.zoneObj.userData.openPorches;
    if (porches && porches.length) {
      const ox = cl.zoneObj.position.x || 0;
      const oz = cl.zoneObj.position.z || 0;
      for (let pi = 0; pi < porches.length; pi++) {
        const p = porches[pi];
        const pMinX = p.minX + ox, pMaxX = p.maxX + ox;
        const pMinZ = p.minZ + oz, pMaxZ = p.maxZ + oz;
        if (px >= pMinX && px <= pMaxX && pz >= pMinZ && pz <= pMaxZ) {
          if (cl.maxX >= pMinX - 4.0 && cl.minX <= pMaxX + 4.0 && cl.maxZ >= pMinZ - 4.0 && cl.minZ <= pMaxZ + 4.0) {
            const dot = toCamX * (p.openDirX || 0) + toCamZ * (p.openDirZ || 0);
            if (dot > 0.12) return false;
          }
        }
      }
    }

    const horizLen = Math.hypot(toCamX, toCamZ);
    if (horizLen < 1e-4) return false;
    const vertSlope = Math.max(0.10, toCamY);
    const maxRayT = Math.min(maxCamDist, ((topLim - yBase) / vertSlope) + (isFaded ? 3.5 : 1.0));
    if (maxRayT <= 0.55) return false;

    // 粗略距离剪枝：若玩家到建筑包围盒的距离远超该高度能投射出的最大遮挡距离，直接跳过
    const maxHorizReach = maxRayT * horizLen + (isFaded ? 3.5 : 2.0);
    const nearX = Math.max(cl.minX, Math.min(px, cl.maxX));
    const nearZ = Math.max(cl.minZ, Math.min(pz, cl.maxZ));
    const dx = nearX - px, dz = nearZ - pz;
    if (dx * dx + dz * dz > maxHorizReach * maxHorizReach) return false;

    const lats = isFaded ? EXIT_LATS : ENTRY_LATS;
    const g = cl.gridInfo;
    const stepT = g.cellSize <= 0.5 ? 0.85 : 1.1;
    // 进入时从 t=0.55 起步（越过 0.5m 高度场斜墙锯齿边界），且要求中心射线或双肩同时被挡才隐藏，根治贴斜墙走近大门时误隐形
    const tStart = isFaded ? 0.35 : 0.55;
    // 高架门洞/过街天桥底高判定余量：进入时需视线真正逼近/碰触门洞顶板（含主角头高 ~1.25m），退出时加适度滞回防边缘闪烁
    const botMargin = isFaded ? 2.40 : 1.25;
    let sideHits = 0;

    for (let li = 0; li < lats.length; li++) {
      const lat = lats[li];
      const ox = px + rightX * lat;
      const oz = pz + rightZ * lat;
      let hit = false;

      for (let t = tStart; t <= maxRayT; t += stepT) {
        const ry = yBase + t * toCamY;
        if (ry > topLim) break;
        const rx = ox + t * toCamX;
        const rz = oz + t * toCamZ;
        if (rx < cl.minX - 0.8 || rx > cl.maxX + 0.8 || rz < cl.minZ - 0.8 || rz > cl.maxZ + 0.8) continue;

        const ix = Math.floor((rx - g.originX) / g.cellSize);
        const iz = Math.floor((rz - g.originZ) / g.cellSize);
        if (ix < 0 || ix >= g.nx || iz < 0 || iz >= g.nz) continue;
        const cIdx = ix * g.nz + iz;
        const cellH = g.height[cIdx];
        if (cellH > 0 && (cellH + heightMargin) > ry) {
          const cellBot = g.bot[cIdx];
          if (cellBot <= 0.01 || (ry + botMargin) > cellBot) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        if (isFaded || lat === 0) return true;
        sideHits++;
        if (sideHits >= 2) return true;
      }
    }

    return false;
  }

  let _lastPx = 1e9, _lastPy = 1e9, _lastPz = 1e9;
  let _lastDirX = 1e9, _lastDirY = 1e9, _lastDirZ = 1e9, _lastCamDist = -1;

  function update(playerPos, camera, forceImmediate = false) {
    if (!playerPos || !camera) return false;
    const nowMs = performance.now();
    let changed = false;
    // 屏蔽全校 x > 1100 独立室内空间与异常深坠场景；放行学院路 -4.20m / 沙河 -4.00m 等室外下沉庭院与楼梯正常启用建筑遮挡透明化
    if (playerPos.x > 1100 || playerPos.y < -8.0 || (typeof window !== 'undefined' && window.__disableBuildingOcclusion)) {
      for (const cl of clusters) {
        if (cl.faded && setClusterFaded(cl, false, nowMs, playerPos.y, true)) changed = true;
      }
      _lastPx = 1e9;
      return changed;
    }

    const px = playerPos.x;
    const py = playerPos.y;
    const pz = playerPos.z;

    let maxCamDist = 80.0;
    if (camera.isOrthographicCamera) {
      camera.getWorldDirection(_camDir);
      _toCam.copy(_camDir).negate().normalize();
    } else {
      _pMid.set(px, py + 0.9, pz);
      _toCam.copy(camera.position).sub(_pMid);
      maxCamDist = Math.max(1.0, _toCam.length() - 0.4);
      _toCam.normalize();
    }

    // 玩家与相机视线均静止时，直接跳过 68 栋建筑簇射线检测（节省主线程 CPU）
    if (!forceImmediate) {
      const dp2 = (px - _lastPx) ** 2 + (py - _lastPy) ** 2 + (pz - _lastPz) ** 2;
      const dd2 = (_toCam.x - _lastDirX) ** 2 + (_toCam.y - _lastDirY) ** 2 + (_toCam.z - _lastDirZ) ** 2;
      if (dp2 < 0.0025 && dd2 < 0.00001 && Math.abs(maxCamDist - _lastCamDist) < 0.25) {
        return false;
      }
    }
    _lastPx = px; _lastPy = py; _lastPz = pz;
    _lastDirX = _toCam.x; _lastDirY = _toCam.y; _lastDirZ = _toCam.z; _lastCamDist = maxCamDist;

    const hl = Math.hypot(_toCam.x, _toCam.z);
    if (hl < 1e-4) return false;
    // 右向量垂直于水平视线方向
    const rightX = _toCam.z / hl;
    const rightZ = -_toCam.x / hl;

    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      if (!cl.allMeshes.length) continue;

      const shouldFade = isClusterOccludingPlayer(
        cl, px, py, pz,
        _toCam.x, _toCam.y, _toCam.z,
        rightX, rightZ,
        maxCamDist
      );
      if (setClusterFaded(cl, shouldFade, nowMs, py, forceImmediate)) changed = true;
    }
    if (syncLinkedUnits()) changed = true;
    return changed;
  }

  // 启动阶段一次性构建首屏可见建筑的遮挡簇与虚影外壳几何体（后续流式挂载分区通过 appendRoots 在合批前增量追加）
  ingestRoots([campusRoot, playgroundRoot]);

  function getBuildingFootprints() {
    const out = [];
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      if (!cl.outerLoops || !cl.outerLoops.length) continue;
      out.push({
        poly: cl.outerLoops[0],
        outers: cl.outerLoops,
        holes: cl.holeLoops || [],
        cx: (cl.minX + cl.maxX) * 0.5,
        cz: (cl.minZ + cl.maxZ) * 0.5,
        h: cl.roofY,
      });
    }
    return out;
  }

  function dispose() {
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      if (cl.faded) {
        try { setClusterFaded(cl, false, performance.now(), 0, true); } catch {}
      }
      if (cl.outerGhostGroup) {
        cl.outerGhostGroup.traverse((obj) => {
          if (obj.geometry) {
            try { obj.geometry.dispose(); } catch {}
          }
        });
        cl.outerGhostGroup = null;
      }
    }
    if (outlineRoot.parent) outlineRoot.parent.remove(outlineRoot);
    else if (scene) scene.remove(outlineRoot);
    try { matOuterFill.dispose(); } catch {}
    try { matOuterEdge.dispose(); } catch {}
    clusters.length = 0;
    linkedUnits.length = 0;
  }

  return { update, appendRoots: ingestRoots, clusters, linkedUnits, getBuildingFootprints, dispose };
}
