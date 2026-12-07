import * as THREE from '../../../vendor/three/build/three.module.js';
import { isDynamicAncestry } from './campus-perf.js';

const _sph = new THREE.Sphere();

/**
 * 远处独立小摆件按屏幕像素尺寸自动隐藏（基于 layers 切换，不改动 .visible）。
 */
export function setupSmallFeatureCulling({ roots, minPixels = 4, maxFeatureRadius = 6 }) {
  const items = [];
  const validRoots = (roots || []).filter(Boolean);

  for (const r of validRoots) {
    r.updateMatrixWorld(true);
    r.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (obj.frustumCulled === false) return;
      if (obj.name && obj.name.startsWith('wc_')) return;
      const isBatched = !!(obj.name && obj.name.startsWith('Batched'));
      if (isDynamicAncestry(obj)) return;

      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const baseSphere = obj.geometry.boundingSphere;
      if (!baseSphere || baseSphere.radius <= 0) return;

      const worldScale = obj.matrixWorld.getMaxScaleOnAxis();
      if (worldScale <= 1e-6) return;

      let featureRadius = 0;
      if (obj.isInstancedMesh) {
        // 实例化网格（花坛花球、窗框、栏杆等）单个实例虽小但成片叠加仍构成可见色块/线条，只有「整个网格」都缩成几个像素时才整体隐藏
        if (obj.count <= 0) return;
        if (!obj.boundingSphere) obj.computeBoundingSphere();
        if (!obj.boundingSphere) return;
        _sph.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
        featureRadius = _sph.radius;
        if (featureRadius <= 0 || featureRadius > maxFeatureRadius) return;
      } else {
        featureRadius = baseSphere.radius * worldScale;
        // 合批后的极小牌匾/灯箱/零碎装饰批（半径 <= 4.5m 且三角数 <= 240）在拉远至亚 4px 时按层隐藏，绝不影响建筑主体墙体与屋顶
        const maxR = isBatched ? Math.min(4.5, maxFeatureRadius) : maxFeatureRadius;
        if (featureRadius <= 0 || featureRadius > maxR) return;
        if (isBatched) {
          const triCnt = obj.geometry.index
            ? (obj.geometry.index.count / 3)
            : ((obj.geometry.attributes.position?.count || 0) / 3);
          if (triCnt > 240) return;
        }
        _sph.copy(baseSphere).applyMatrix4(obj.matrixWorld);
      }
      items.push({
        obj,
        featureRadius,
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
        const shouldHide = (2 * it.featureRadius) < minDiaWorld;
        if (shouldHide !== it.hidden) {
          it.obj.layers.set(shouldHide ? 6 : 0);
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
        const pxSize = (2 * it.featureRadius) / (dNear * k);
        const shouldHide = pxSize < params.minPixels;
        if (shouldHide !== it.hidden) {
          it.obj.layers.set(shouldHide ? 6 : 0);
          it.hidden = shouldHide;
        }
        if (it.hidden) hiddenCount++;
      }
    }
    stats.hidden = hiddenCount;
  }

  function invalidate() { lastBufH = 0; }

  return { update, stats, params, invalidate };
}
