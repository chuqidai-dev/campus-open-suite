/**
 * 共享 3D 场景结构治闪审计器（lib_struct_audit.mjs）
 *
 * 供 flicker_gate.mjs 与 verify_shot.mjs --with-struct-audit 单一真源复用：
 * - 扫描全场景水平共面(coplanarH)、竖直共面(coplanarV)、植被收阴影(foliageRecvShadow)、
 *   低质贴图(badTex)与高反光玻璃(reflGlass)；
 * - 支持传入可选局部包围盒 zoneBox = [minX, minZ, maxX, maxZ]（自动带 padM 外扩），
 *   精准输出改动片区的增量缺陷（zoneAudit），不再被全校历史存量共面噪声淹没！
 */

export function parseZoneBoxArg(raw, padM = 15) {
  if (!raw) return null;
  const nums = String(raw).split(',').map((s) => parseFloat(s.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return null;
  const minX = Math.min(nums[0], nums[2]) - padM;
  const maxX = Math.max(nums[0], nums[2]) + padM;
  const minZ = Math.min(nums[1], nums[3]) - padM;
  const maxZ = Math.max(nums[1], nums[3]) + padM;
  return { rawMinX: Math.min(nums[0], nums[2]), rawMinZ: Math.min(nums[1], nums[3]), rawMaxX: Math.max(nums[0], nums[2]), rawMaxZ: Math.max(nums[1], nums[3]), minX, minZ, maxX, maxZ, padM };
}

export const SCENE_STRUCT_AUDIT_FN = `(function auditSceneFlickerStructure(campusId, zoneBox) {
  const dbg = window.__pixelDebug;
  if (!dbg || !dbg.scene) return { error: 'NO_DEBUG_SCENE' };
  const scene = dbg.scene;
  scene.updateMatrixWorld(true);

  const foliageRe = /tree|canopy|leaf|leaves|foliage|shrub|bush|reed|cattail|grass|hedge|crown|pine|willow|ginkgo|poplar|cypress|cedar|flower|lotus|lily/i;
  const waterRe = /water|lake|river|canal|pond|pool|mirror|cascade|fountain|ripple|ice|snow/i;
  const glassRe = /glass|window|curtain|skylight|glaz|pane/i;

  const hasZone = !!(zoneBox && Number.isFinite(zoneBox.minX) && Number.isFinite(zoneBox.maxX));
  const inZonePt = (x, z) => !hasZone || (x >= zoneBox.minX && x <= zoneBox.maxX && z >= zoneBox.minZ && z <= zoneBox.maxZ);
  const inZoneRect = (x0, x1, z0, z1) => !hasZone || (x1 >= zoneBox.minX && x0 <= zoneBox.maxX && z1 >= zoneBox.minZ && z0 <= zoneBox.maxZ);

  const foliageReceiveShadow = [];
  const zoneFoliageReceiveShadow = [];
  const foliageShadowSideBad = [];
  const zoneFoliageShadowSideBad = [];
  const badTextures = [];
  const zoneBadTextures = [];
  const reflectiveGlass = [];
  const zoneReflectiveGlass = [];
  const seenTex = new Set();
  const seenMat = new Set();
  const matIdMap = new WeakMap();
  let nextMatId = 1;
  const getMatId = (m) => {
    if (!m) return 0;
    let id = matIdMap.get(m);
    if (!id) { id = nextMatId++; matIdMap.set(m, id); }
    return id;
  };
  const matSummary = (m) => {
    if (!m) return 'none';
    const col = m.color ? '#' + m.color.getHexString() : '-';
    const tex = m.map ? (m.map.isDataTexture ? 'DT' : (m.map.isCanvasTexture ? 'CT' : 'IMG')) : 'solid';
    return (m.name || m.type || 'Mat') + '(' + col + ',' + tex + ',po=' + (m.polygonOffset ? 1 : 0) + ')';
  };

  const SLOTS = ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'aoMap'];
  const hSurfaces = [];
  const vSurfacesX = [];
  const vSurfacesZ = [];

  let totalMeshes = 0;
  let totalInstanced = 0;
  let totalVerts = 0;
  let skippedTransparent = 0;

  const isIgnoredObj = (obj) => {
    if (!obj.visible) return true;
    let p = obj;
    while (p) {
      if (!p.visible) return true;
      const n = p.name || '';
      if (/ghibli|sky|snow|player|npc|pedestrian|shadow|outline|marker|decal|ring|cursor|highlight/i.test(n)) return true;
      p = p.parent;
    }
    return false;
  };

  const extractFacesFromGeo = (geo, mat4, meshName, mat, isInst = false) => {
    const pos = geo.attributes && geo.attributes.position;
    if (!pos || pos.count < 3) return;
    const idx = geo.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (triCount <= 0 || triCount > 180000) return;
    const e = mat4.elements;
    const mId = getMatId(mat);
    const hasTex = !!(mat && (mat.map || mat.bumpMap || mat.normalMap));
    const po = !!(mat && mat.polygonOffset);
    const colHex = mat && mat.color ? mat.color.getHex() : -1;

    let curH = null;
    const flushH = () => {
      if (!curH) return;
      const w = curH.maxX - curH.minX;
      const d = curH.maxZ - curH.minZ;
      if (w >= 0.14 && d >= 0.14 && curH.area >= 0.08) hSurfaces.push(curH);
      curH = null;
    };
    let curVX = null;
    const flushVX = () => {
      if (!curVX) return;
      const h = curVX.maxY - curVX.minY;
      const d = curVX.maxZ - curVX.minZ;
      if (h >= 0.35 && d >= 0.35 && curVX.area >= 0.30) vSurfacesX.push(curVX);
      curVX = null;
    };
    let curVZ = null;
    const flushVZ = () => {
      if (!curVZ) return;
      const h = curVZ.maxY - curVZ.minY;
      const w = curVZ.maxX - curVZ.minX;
      if (h >= 0.35 && w >= 0.35 && curVZ.area >= 0.30) vSurfacesZ.push(curVZ);
      curVZ = null;
    };

    const arr = pos.array;
    const stride = pos.itemSize;
    const idxArr = idx ? idx.array : null;

    for (let t = 0; t < triCount; t++) {
      const i0 = (idxArr ? idxArr[t * 3] : t * 3) * stride;
      const i1 = (idxArr ? idxArr[t * 3 + 1] : t * 3 + 1) * stride;
      const i2 = (idxArr ? idxArr[t * 3 + 2] : t * 3 + 2) * stride;

      const x0 = arr[i0], y0 = arr[i0 + 1], z0 = arr[i0 + 2];
      const x1 = arr[i1], y1 = arr[i1 + 1], z1 = arr[i1 + 2];
      const x2 = arr[i2], y2 = arr[i2 + 1], z2 = arr[i2 + 2];

      const wx0 = e[0]*x0 + e[4]*y0 + e[8]*z0 + e[12];
      const wy0 = e[1]*x0 + e[5]*y0 + e[9]*z0 + e[13];
      const wz0 = e[2]*x0 + e[6]*y0 + e[10]*z0 + e[14];
      const wx1 = e[0]*x1 + e[4]*y1 + e[8]*z1 + e[12];
      const wy1 = e[1]*x1 + e[5]*y1 + e[9]*z1 + e[13];
      const wz1 = e[2]*x1 + e[6]*y1 + e[10]*z1 + e[14];
      const wx2 = e[0]*x2 + e[4]*y2 + e[8]*z2 + e[12];
      const wy2 = e[1]*x2 + e[5]*y2 + e[9]*z2 + e[13];
      const wz2 = e[2]*x2 + e[6]*y2 + e[10]*z2 + e[14];

      if (wx0 > 960 && wx1 > 960 && wx2 > 960) continue;

      const ax = wx1 - wx0, ay = wy1 - wy0, az = wz1 - wz0;
      const bx = wx2 - wx0, by = wy2 - wy0, bz = wz2 - wz0;
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      const len = Math.hypot(cx, cy, cz);
      if (len < 1e-5) continue;
      const nx = cx / len, ny = cy / len, nz = cz / len;
      const area = len * 0.5;

      if (ny > 0.96 && Math.abs(wy1 - wy0) < 0.004 && Math.abs(wy2 - wy0) < 0.004) {
        const y = (wy0 + wy1 + wy2) / 3;
        const minX = Math.min(wx0, wx1, wx2), maxX = Math.max(wx0, wx1, wx2);
        const minZ = Math.min(wz0, wz1, wz2), maxZ = Math.max(wz0, wz1, wz2);
        if (curH && Math.abs(curH.y - y) < 0.0025 &&
            minX <= curH.maxX + 1.2 && maxX >= curH.minX - 1.2 &&
            minZ <= curH.maxZ + 1.2 && maxZ >= curH.minZ - 1.2) {
          if (minX < curH.minX) curH.minX = minX;
          if (maxX > curH.maxX) curH.maxX = maxX;
          if (minZ < curH.minZ) curH.minZ = minZ;
          if (maxZ > curH.maxZ) curH.maxZ = maxZ;
          curH.area += area;
        } else {
          flushH();
          curH = { mesh: meshName, matId: mId, matDesc: matSummary(mat), colHex, hasTex, po, y, minX, maxX, minZ, maxZ, area, isInst };
        }
      } else if (!isInst && Math.abs(nx) > 0.97 && Math.abs(wx1 - wx0) < 0.004 && Math.abs(wx2 - wx0) < 0.004) {
        const x = (wx0 + wx1 + wx2) / 3;
        const sgn = nx > 0 ? 1 : -1;
        const minY = Math.min(wy0, wy1, wy2), maxY = Math.max(wy0, wy1, wy2);
        const minZ = Math.min(wz0, wz1, wz2), maxZ = Math.max(wz0, wz1, wz2);
        if (curVX && curVX.sgn === sgn && Math.abs(curVX.x - x) < 0.0025 &&
            minY <= curVX.maxY + 1.0 && maxY >= curVX.minY - 1.0 &&
            minZ <= curVX.maxZ + 1.0 && maxZ >= curVX.minZ - 1.0) {
          if (minY < curVX.minY) curVX.minY = minY;
          if (maxY > curVX.maxY) curVX.maxY = maxY;
          if (minZ < curVX.minZ) curVX.minZ = minZ;
          if (maxZ > curVX.maxZ) curVX.maxZ = maxZ;
          curVX.area += area;
        } else {
          flushVX();
          curVX = { mesh: meshName, matId: mId, matDesc: matSummary(mat), colHex, hasTex, po, x, sgn, minY, maxY, minZ, maxZ, area };
        }
      } else if (!isInst && Math.abs(nz) > 0.97 && Math.abs(wz1 - wz0) < 0.004 && Math.abs(wz2 - wz0) < 0.004) {
        const z = (wz0 + wz1 + wz2) / 3;
        const sgn = nz > 0 ? 1 : -1;
        const minY = Math.min(wy0, wy1, wy2), maxY = Math.max(wy0, wy1, wy2);
        const minX = Math.min(wx0, wx1, wx2), maxX = Math.max(wx0, wx1, wx2);
        if (curVZ && curVZ.sgn === sgn && Math.abs(curVZ.z - z) < 0.0025 &&
            minY <= curVZ.maxY + 1.0 && maxY >= curVZ.minY - 1.0 &&
            minX <= curVZ.maxX + 1.0 && maxX >= curVZ.minX - 1.0) {
          if (minY < curVZ.minY) curVZ.minY = minY;
          if (maxY > curVZ.maxY) curVZ.maxY = maxY;
          if (minX < curVZ.minX) curVZ.minX = minX;
          if (maxX > curVZ.maxX) curVZ.maxX = maxX;
          curVZ.area += area;
        } else {
          flushVZ();
          curVZ = { mesh: meshName, matId: mId, matDesc: matSummary(mat), colHex, hasTex, po, z, sgn, minY, maxY, minX, maxX, area };
        }
      }
    }
    flushH(); flushVX(); flushVZ();
  };

  scene.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh) return;
    if (isIgnoredObj(obj)) return;
    totalMeshes++;
    const name = obj.name || (obj.parent && obj.parent.name) || '(unnamed)';
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const objWx = obj.matrixWorld.elements[12];
    const objWz = obj.matrixWorld.elements[14];
    let objInZone = hasZone ? inZonePt(objWx, objWz) : false;
    if (hasZone && !objInZone && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        const e = obj.matrixWorld.elements;
        const c0x = e[0]*bb.min.x + e[4]*bb.min.y + e[8]*bb.min.z + e[12];
        const c0z = e[2]*bb.min.x + e[6]*bb.min.y + e[10]*bb.min.z + e[14];
        const c1x = e[0]*bb.max.x + e[4]*bb.max.y + e[8]*bb.max.z + e[12];
        const c1z = e[2]*bb.max.x + e[6]*bb.max.y + e[10]*bb.max.z + e[14];
        objInZone = inZoneRect(Math.min(c0x, c1x), Math.max(c0x, c1x), Math.min(c0z, c1z), Math.max(c0z, c1z));
      }
    }

    const nameForFol = name.replace(/street/gi, '');
    if (foliageRe.test(nameForFol) && obj.receiveShadow === true) {
      if (!/lawn|ground|pad|bed|island|soil|belt|park|court|field|pitch|turf/i.test(name)) {
        const item = { name, count: obj.isInstancedMesh ? obj.count : 1, wx: +objWx.toFixed(1), wz: +objWz.toFixed(1) };
        foliageReceiveShadow.push(item);
        if (objInZone) zoneFoliageReceiveShadow.push(item);
      }
    }

    // 零白缝贴地阴影硬检（#884/#886）：凡投射阴影且关自阴影的低模树冠/灌木/绿篱，材质必须启用 shadowSide=DoubleSide(2) 或双面渲染 side=2，消除背面剔除 + normalBias 导致的阴影脱节白缝！
    if (
      foliageRe.test(nameForFol)
      && obj.castShadow === true
      && obj.receiveShadow === false
      && !/lawn|ground|pad|bed|island|soil|belt|park|court|field|pitch|turf|trunk|stem|branch|pot|planter|curb|pit|border|sign|lamp|bench|rock|stone|hill|wall|water|flower|entry|porch|door|roof|gate|shed|awning|portico|corridor|shelter|stall|booth|kiosk|stage|stand|pavilion|dock|station|locker|rack/i.test(name)
    ) {
      for (const m of mats) {
        if (!m || m.transparent) continue;
        const hasDoubleShadow = (m.shadowSide === 2) || (m.shadowSide == null && m.side === 2);
        if (!hasDoubleShadow) {
          const sItem = { name, mat: m.name || m.type || 'Mat', side: m.side ?? 0, shadowSide: m.shadowSide ?? null, wx: +objWx.toFixed(1), wz: +objWz.toFixed(1) };
          foliageShadowSideBad.push(sItem);
          if (objInZone) zoneFoliageShadowSideBad.push(sItem);
          break;
        }
      }
    }

    for (const m of mats) {
      if (!m) continue;
      if (!seenMat.has(m)) {
        seenMat.add(m);
        if ((glassRe.test(name) || glassRe.test(m.name || '')) && !waterRe.test(name)) {
          const r = typeof m.roughness === 'number' ? m.roughness : 1;
          const met = typeof m.metalness === 'number' ? m.metalness : 0;
          if (r < 0.35 || met > 0.14) {
            const gi = { mesh: name, mat: m.name || m.type, roughness: +r.toFixed(2), metalness: +met.toFixed(2) };
            reflectiveGlass.push(gi);
            if (objInZone) zoneReflectiveGlass.push(gi);
          }
        }
        for (const sl of SLOTS) {
          const t = m[sl];
          if (!t || t.isRenderTargetTexture || seenTex.has(t)) continue;
          seenTex.add(t);
          const w = t.image?.width || 0, h = t.image?.height || 0;
          if (w <= 4 || h <= 4) continue;
          if (t.userData?.isDepthTex || /depth|lut|noise|cloud/i.test(t.name || '')) continue;
          const issues = [];
          if (t.generateMipmaps === false) issues.push('noMipmaps');
          if (t.minFilter !== 1008) issues.push('minFilter=' + t.minFilter);
          if ((t.anisotropy || 1) < 4) issues.push('aniso=' + (t.anisotropy || 1));
          if (issues.length) {
            const bt = { mesh: name, slot: sl, type: t.isDataTexture ? 'DataTex' : (t.isCanvasTexture ? 'CanvasTex' : 'Tex'), size: w + 'x' + h, issues: issues.join(',') };
            badTextures.push(bt);
            if (objInZone) zoneBadTextures.push(bt);
          }
        }
      }
    }

    const primaryMat = mats[0];
    if (!primaryMat || primaryMat.depthWrite === false || primaryMat.transparent === true) {
      skippedTransparent++;
      return;
    }
    if (waterRe.test(name) || foliageRe.test(name)) return;
    if (!obj.geometry) return;
    const pos = obj.geometry.attributes?.position;
    if (pos) totalVerts += pos.count;

    if (obj.isInstancedMesh) {
      totalInstanced++;
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      const bsz = bb ? Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) : 0;
      if (bsz >= 0.4 && obj.count <= 400) {
        const tmpM = new obj.matrixWorld.constructor();
        const instM = new obj.matrixWorld.constructor();
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instM);
          tmpM.multiplyMatrices(obj.matrixWorld, instM);
          extractFacesFromGeo(obj.geometry, tmpM, name + '[' + i + ']', primaryMat, true);
        }
      }
    } else if (!Array.isArray(obj.material)) {
      extractFacesFromGeo(obj.geometry, obj.matrixWorld, name, primaryMat, false);
    }
  });

  hSurfaces.sort((a, b) => a.y - b.y);
  const coplanarH = [];
  for (let i = 0; i < hSurfaces.length; i++) {
    const A = hSurfaces[i];
    for (let j = i + 1; j < hSurfaces.length; j++) {
      const B = hSurfaces[j];
      const dy = B.y - A.y;
      if (dy >= 0.018) break;
      if (A.po !== B.po && (A.po || B.po)) continue;
      const ovX = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
      if (ovX <= 0.15) continue;
      const ovZ = Math.min(A.maxZ, B.maxZ) - Math.max(A.minZ, B.minZ);
      if (ovZ <= 0.15) continue;
      const ovArea = ovX * ovZ;
      if (ovArea < 0.15) continue;
      const sameMat = (A.matId === B.matId);
      if (sameMat && !A.hasTex && A.mesh === B.mesh) continue;
      const fillA = A.area / Math.max(0.01, (A.maxX - A.minX) * (A.maxZ - A.minZ));
      const fillB = B.area / Math.max(0.01, (B.maxX - B.minX) * (B.maxZ - B.minZ));
      if (fillA < 0.55 || fillB < 0.55) continue;
      coplanarH.push({
        dyMm: +(dy * 1000).toFixed(1),
        ovArea: +ovArea.toFixed(1),
        cx: +((Math.max(A.minX, B.minX) + Math.min(A.maxX, B.maxX)) * 0.5).toFixed(1),
        cz: +((Math.max(A.minZ, B.minZ) + Math.min(A.maxZ, B.maxZ)) * 0.5).toFixed(1),
        yA: +A.y.toFixed(4), yB: +B.y.toFixed(4),
        sameMat,
        meshA: A.mesh, matA: A.matDesc,
        meshB: B.mesh, matB: B.matDesc,
      });
    }
  }
  coplanarH.sort((a, b) => (a.sameMat - b.sameMat) || (b.ovArea - a.ovArea));

  const scanVert = (arr, axis) => {
    arr.sort((a, b) => a[axis] - b[axis]);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const A = arr[i];
      for (let j = i + 1; j < arr.length; j++) {
        const B = arr[j];
        const d = B[axis] - A[axis];
        if (d >= 0.012) break;
        if (A.sgn !== B.sgn) continue;
        if (A.matId === B.matId) continue;
        if (A.po || B.po) continue;
        const ovY = Math.min(A.maxY, B.maxY) - Math.max(A.minY, B.minY);
        if (ovY <= 0.25) continue;
        const k2 = axis === 'x' ? ['minZ', 'maxZ'] : ['minX', 'maxX'];
        const ov2 = Math.min(A[k2[1]], B[k2[1]]) - Math.max(A[k2[0]], B[k2[0]]);
        if (ov2 <= 0.25) continue;
        const ovArea = ovY * ov2;
        if (ovArea < 0.45) continue;
        const otherMid = +((Math.max(A[k2[0]], B[k2[0]]) + Math.min(A[k2[1]], B[k2[1]])) * 0.5).toFixed(1);
        out.push({
          axis, dMm: +(d * 1000).toFixed(1), ovArea: +ovArea.toFixed(1),
          pos: +A[axis].toFixed(2),
          yMid: +((Math.max(A.minY, B.minY) + Math.min(A.maxY, B.maxY)) * 0.5).toFixed(1),
          otherMid,
          cx: axis === 'x' ? +A[axis].toFixed(1) : otherMid,
          cz: axis === 'z' ? +A[axis].toFixed(1) : otherMid,
          meshA: A.mesh, matA: A.matDesc,
          meshB: B.mesh, matB: B.matDesc,
        });
      }
    }
    return out;
  };
  const coplanarV = [...scanVert(vSurfacesX, 'x'), ...scanVert(vSurfacesZ, 'z')];
  coplanarV.sort((a, b) => b.ovArea - a.ovArea);

  const pp = dbg.pixelPass;
  const outlineRect = pp && pp.campusOutlineRect ? [
    +pp.campusOutlineRect.x.toFixed(1), +pp.campusOutlineRect.y.toFixed(1),
    +pp.campusOutlineRect.z.toFixed(1), +pp.campusOutlineRect.w.toFixed(1)
  ] : null;

  let zoneAudit = null;
  if (hasZone) {
    const zH = coplanarH.filter((c) => inZonePt(c.cx, c.cz));
    const zHDiff = zH.filter((c) => !c.sameMat);
    const zV = coplanarV.filter((c) => inZonePt(c.cx, c.cz));
    zoneAudit = {
      box: zoneBox,
      coplanarHDiffMatCount: zHDiff.length,
      coplanarHAllCount: zH.length,
      coplanarHTop: zHDiff.slice(0, 15),
      coplanarVCount: zV.length,
      coplanarVTop: zV.slice(0, 15),
      foliageReceiveShadowCount: zoneFoliageReceiveShadow.length,
      foliageReceiveShadow: zoneFoliageReceiveShadow.slice(0, 15),
      foliageShadowSideBadCount: zoneFoliageShadowSideBad.length,
      foliageShadowSideBad: zoneFoliageShadowSideBad.slice(0, 15),
      badTextureCount: zoneBadTextures.length,
      reflectiveGlassCount: zoneReflectiveGlass.length,
    };
  }

  return {
    campus: campusId,
    stats: {
      totalMeshes, totalInstanced, totalVerts, skippedTransparent,
      hSurfaces: hSurfaces.length, vSurfaces: vSurfacesX.length + vSurfacesZ.length,
      outlineRect,
    },
    foliageReceiveShadowCount: foliageReceiveShadow.length,
    foliageReceiveShadow: foliageReceiveShadow.slice(0, 25),
    foliageShadowSideBadCount: foliageShadowSideBad.length,
    foliageShadowSideBad: foliageShadowSideBad.slice(0, 25),
    badTextureCount: badTextures.length,
    badTextures: badTextures.slice(0, 30),
    reflectiveGlassCount: reflectiveGlass.length,
    reflectiveGlass: reflectiveGlass.slice(0, 20),
    coplanarHDiffMatCount: coplanarH.filter((x) => !x.sameMat).length,
    coplanarHAllCount: coplanarH.length,
    coplanarHTop: coplanarH.slice(0, 35),
    coplanarVCount: coplanarV.length,
    coplanarVTop: coplanarV.slice(0, 25),
    zoneAudit,
  };
})`;
