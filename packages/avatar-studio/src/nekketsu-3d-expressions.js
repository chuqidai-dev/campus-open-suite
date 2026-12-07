/**
 * 校园 3D 大地图 · 体素方块小人极简像素双眼贴片
 * （已移除淘汰的 9 套大地图颜艺表情与 3D 悬浮氛围图标，仅保留干净极简双竖眼）
*/
import * as THREE from '../../../vendor/three/build/three.module.js';

let defaultFaceTex = null;
let sharedFacePatchGeo = null;
let sharedFaceMat = null;

function createNeutralFaceTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  if (defaultFaceTex) return defaultFaceTex;
  const cv = document.createElement('canvas');
  if (!cv || typeof cv.getContext !== 'function') return null;
  cv.width = 48;
  cv.height = 32;
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return null;
  ctx.imageSmoothingEnabled = false;
  // 极简高颜值纯正像素双眼（匹配 6.2u × 6.3u 体素方头正面）
  ctx.fillStyle = '#1f2226';
  ctx.fillRect(8, 8, 10, 11);
  ctx.fillRect(30, 8, 10, 11);

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  defaultFaceTex = tex;
  return tex;
}

function getFacePatchGeo() {
  if (!sharedFacePatchGeo) {
    sharedFacePatchGeo = new THREE.PlaneGeometry(0.325, 0.215);
  }
  return sharedFacePatchGeo;
}

/**
 * 为 3D 方块小人挂载极简像素双眼面片（Node 无头环境自动安全跳过）
*/
export function attach3DFaceAndEmote(humanGroup, headGroup) {
  const tex = createNeutralFaceTexture();
  if (!tex) {
    const stub = { triggerEmote() {}, setExpr() {}, isStub: true };
    humanGroup.userData.exprCtrl = stub;
    return stub;
  }

  if (!sharedFaceMat) {
    sharedFaceMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  const faceMesh = new THREE.Mesh(getFacePatchGeo(), sharedFaceMat);
  faceMesh.position.set(0, 0.165, 0.162);
  faceMesh.name = 'Chibi3D_FaceNeutral';
  headGroup.add(faceMesh);

  const ctrl = {
    humanGroup,
    headGroup,
    triggerEmote() {},
    setExpr() {},
  };
  humanGroup.userData.exprCtrl = ctrl;
  return ctrl;
}

export function updateAllCampus3DEmotes() {}
