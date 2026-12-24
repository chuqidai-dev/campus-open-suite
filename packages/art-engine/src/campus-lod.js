import * as THREE from '../../../vendor/three/build/three.module.js';
import { isDynamicAncestry } from './campus-perf.js';

const _sph = new THREE.Sphere();
const _m4 = new THREE.Matrix4();

// 全站多系统无冲突图层剔除位掩码（绝不触碰 .visible，与 buildingOcclusion 完全解耦）
export const CULL_BIT_LOD = 1;
export const CULL_BIT_HLOD = 2;
export const CULL_BIT_OCCLUDE = 4;

export function setObjectCullBit(obj, bit, hidden) {
  if (!obj || !obj.layers) return;
  const ud = obj.userData || (obj.userData = {});
  const prev = ud._cullMask | 0;
  const next = hidden ? (prev | bit) : (prev & ~bit);
  if (next === prev) return;
  ud._cullMask = next;
  obj.layers.set(next ? 6 : 0);
}

function _isProtectedMaterial(mat) {
  if (!mat) return false;
  const arr = Array.isArray(mat) ? mat : [mat];
  for (let i = 0; i < arr.length; i++) {
    const m = arr[i];
    if (!m || !m.userData) continue;
    if (m.userData._isWindowGlass || m.userData._isSkylightGlass || m.userData._campus3to2Patched || m.userData._pxShade === 'foliage') {
      return true;
    }
  }
  return false;
}

function _getAncestorZoneTag(obj) {
  for (let p = obj; p; p = p.parent) {
    const n = p.name || '';
    if (n === 'Campus_CozyTrees' || n === 'Campus_Universal_PikminFlora') return 'foliage';
    if (n === 'Zone_CampusCars') return 'cars';
    if (n === 'Zone_CampusBikes') return 'bikes';
    if (n === 'Player_Root' || n === 'Campus_Pedestrians_Group' || n === 'Campus_NPCs_Group' || n === 'Online_Remote_Players') return 'actor';
  }
  return '';
}

function _sampleInstVolRadius(instMesh, baseRadius) {
  const cnt = instMesh.count || 0;
  if (cnt <= 0 || baseRadius <= 0) return Infinity;
  const samples = Math.min(cnt, 10);
  const step = Math.max(1, Math.floor(cnt / samples));
  let sum = 0, used = 0;
  for (let i = 0; i < cnt && used < samples; i += step) {
    instMesh.getMatrixAt(i, _m4);
    const e = _m4.elements;
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    const sz = Math.hypot(e[8], e[9], e[10]);
    const volScale = Math.cbrt(Math.max(1e-6, sx * sy * sz));
    if (volScale > 1e-4) {
      sum += baseRadius * volScale;
      used++;
    }
  }
  return used > 0 ? (sum / used) : Infinity;
}

/**
 * 远处独立小摆件按屏幕像素尺寸自动隐藏（基于 layers 切换，不改动 .visible）。
 * 移动端（isMobile=true）额外对 135~220m 以外的亚像素微构件实例化网格（花球/栏杆环/细窗框/远距单车与停放车辆）与微小动态门件做分层远距剔除，
 * 在保持 480m+ 完整建筑天际线与窗户质感的同时，将长轴视角 DrawCall 与三角面数砍半。
 */
export function setupSmallFeatureCulling({ roots, minPixels = 4, maxFeatureRadius = 6, isMobile = false }) {
  const items = [];
  const validRoots = (roots || []).filter(Boolean);

  for (const r of validRoots) {
    r.updateMatrixWorld(true);
    r.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (obj.frustumCulled === false) return;
      if (obj.userData?.isTreeShadowProxy) return;
      if (obj.name && obj.name.startsWith('wc_')) return;
      const zoneTag = _getAncestorZoneTag(obj);
      if (zoneTag === 'foliage' || zoneTag === 'actor') return;

      const explicitLodDist = Number(obj.userData?._lodMaxDist || 0);
      const isBatched = !!(obj.name && obj.name.startsWith('Batched'));
      const isDyn = isDynamicAncestry(obj);
      if (isDyn && !isMobile && !(obj.isInstancedMesh && explicitLodDist > 0)) return;

      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const baseSphere = obj.geometry.boundingSphere;
      if (!baseSphere || baseSphere.radius <= 0) return;

      const worldScale = obj.matrixWorld.getMaxScaleOnAxis();
      if (worldScale <= 1e-6) return;

      let featureRadius = 0;
      let maxDist = 0;
      if (obj.isInstancedMesh) {
        if (obj.count <= 0) return;
        if (!obj.boundingSphere) obj.computeBoundingSphere();
        if (!obj.boundingSphere) return;
        _sph.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
        featureRadius = _sph.radius;
        if (explicitLodDist > 0) {
          // 显式分级细部层（如停放车辆 ~900 面细部层）：全平台近景 100% 满细节、远景无感隐身
          maxDist = isMobile ? Math.round(explicitLodDist * 0.80) : explicitLodDist;
        } else if (featureRadius > 0 && featureRadius <= maxFeatureRadius && !isDyn) {
          // 整体小块实例化网格（花坛单丛等）：沿用通用屏幕像素尺寸判定
        } else if (!isDyn) {
          // 全平台远距亚像素实例化微构件/停放单车/细窗框：绝不碰玻璃窗（_isWindowGlass）与建筑墙体
          if (zoneTag === 'cars') {
            if (isMobile) maxDist = 220;
            else return;
          } else if (zoneTag === 'bikes' || (obj.name && obj.name.startsWith('InstMerged_'))) {
            maxDist = isMobile ? 140 : 185;
          } else if (!_isProtectedMaterial(obj.material) && obj.count >= 24) {
            const avgVolR = _sampleInstVolRadius(obj, baseSphere.radius * worldScale);
            if (avgVolR <= 0.24) {
              maxDist = isMobile ? 125 : 155;
            } else if (avgVolR <= 0.42) {
              maxDist = isMobile ? 175 : 210;
            } else {
              return;
            }
          } else {
            return;
          }
        } else {
          return;
        }
      } else {
        featureRadius = baseSphere.radius * worldScale;
        if (isDyn) {
          // 移动端仅对自动门扇/门把手/小型动态标牌（半径 <= 3.5m）做远距像素剔除
          if (featureRadius <= 0 || featureRadius > 3.5) return;
        } else {
          // 合批后的极小牌匾/灯箱/零碎装饰批在拉远至亚像素时按层隐藏，绝不影响建筑主体墙体与屋顶
          const batMaxR = isMobile ? 7.5 : Math.min(4.5, maxFeatureRadius);
          const batMaxTris = isMobile ? 480 : 240;
          const maxR = isBatched ? batMaxR : maxFeatureRadius;
          if (featureRadius <= 0 || featureRadius > maxR) return;
          if (isBatched) {
            const triCnt = obj.geometry.index
              ? (obj.geometry.index.count / 3)
              : ((obj.geometry.attributes.position?.count || 0) / 3);
            if (triCnt > batMaxTris) return;
          }
        }
        _sph.copy(baseSphere).applyMatrix4(obj.matrixWorld);
      }
      items.push({
        obj,
        featureRadius,
        maxDist,
        cx: _sph.center.x,
        cy: _sph.center.y,
        cz: _sph.center.z,
        overallRadius: _sph.radius,
        hidden: false,
      });
    });
  }

  const stats = { candidates: items.length, hidden: 0 };
  const params = { minPixels };

  let lastIsOrtho = null;
  let lastPx = NaN;
  let lastPy = NaN;
  let lastPz = NaN;
  let lastZoom = NaN;
  let lastSpanOrFov = NaN;
  let lastBufH = 0;

  function update(camera, bufferHeightPx) {
    if (!camera || bufferHeightPx <= 0) return;
    const isOrtho = !!camera.isOrthographicCamera;
    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    const zoom = camera.zoom || 1;
    const spanOrFov = isOrtho ? (camera.top - camera.bottom) : (camera.fov || 36);

    if (
      isOrtho === lastIsOrtho &&
      px === lastPx &&
      py === lastPy &&
      pz === lastPz &&
      zoom === lastZoom &&
      spanOrFov === lastSpanOrFov &&
      bufferHeightPx === lastBufH
    ) {
      return;
    }

    lastIsOrtho = isOrtho;
    lastPx = px;
    lastPy = py;
    lastPz = pz;
    lastZoom = zoom;
    lastSpanOrFov = spanOrFov;
    lastBufH = bufferHeightPx;

    let hiddenCount = 0;
    if (isOrtho) {
      const worldPerPx = spanOrFov / Math.max(1e-4, zoom) / bufferHeightPx;
      const minDiaWorld = params.minPixels * worldPerPx;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const shouldHide = it.maxDist > 0
          ? (it.maxDist <= 105 && worldPerPx > 0.12)
          : ((2 * it.featureRadius) < minDiaWorld);
        if (shouldHide !== it.hidden) {
          setObjectCullBit(it.obj, CULL_BIT_LOD, shouldHide);
          it.hidden = shouldHide;
        }
        if (it.hidden) hiddenCount++;
      }
    } else {
      const k = (2 * Math.tan(THREE.MathUtils.degToRad(spanOrFov * 0.5))) / bufferHeightPx;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const dx = it.cx - px;
        const dy = it.cy - py;
        const dz = it.cz - pz;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const dNear = Math.max(1, dist - it.overallRadius);
        const shouldHide = it.maxDist > 0
          ? (dNear > it.maxDist)
          : (((2 * it.featureRadius) / (dNear * k)) < params.minPixels);
        if (shouldHide !== it.hidden) {
          setObjectCullBit(it.obj, CULL_BIT_LOD, shouldHide);
          it.hidden = shouldHide;
        }
        if (it.hidden) hiddenCount++;
      }
    }
    stats.hidden = hiddenCount;
  }

  function invalidate() { lastBufH = 0; }
  function restore() {
    for (let i = 0; i < items.length; i++) {
      if (items[i].hidden && items[i].obj) setObjectCullBit(items[i].obj, CULL_BIT_LOD, false);
    }
    items.length = 0;
    stats.candidates = 0;
    stats.hidden = 0;
  }

  return { update, stats, params, invalidate, restore };
}
