import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  createPixelHuman3D,
  applyPixelHumanOutfit,
  applyActionPose,
  resetNeutralPose,
  OUTFIT_DEFAULTS,
  buildCampusOutfit,
} from '../../avatar-studio/src/character.js';
import { tr } from './i18n.js';
import { copyTextToClipboard } from '../../avatar-studio/src/pixel-identity.js';

/**
 * 好友「更多交流 · 小红书双人合影对暗号」独立 UI 与离屏 3D 棚拍合成模块
 * - 零文字/零水印纯净 3:4 (720x960) 3D 方块小人合影，背景为 6 处北航校园实景 3D 地标
 * - 双方按服务端锁定的 landmarkId + poseId + 双方真实穿搭确定性渲染同款合影
 * - 防冒充双码分流：发帖复制文案仅含「≤10字合照文案 + 发出方码」，收到方码仅端内私密展示用于私信核验
 * - 全界面纯文字排版，零图标零 emoji
 */

export const XHS_LANDMARK_META = {
  old_main: { label: '老主楼' },
  new_main: { label: '新主楼' },
  green_garden: { label: '绿园拱桥' },
  library: { label: '图书馆' },
  sunrise_hall: { label: '晨兴音乐厅' },
  beijing1: { label: '北京一号' },
};

export const XHS_POSE_META = {
  hand_hold: { label: '并肩牵手' },
  high_five: { label: '元气击掌' },
  hug: { label: '温暖拥抱' },
  give_flower: { label: '递花留念' },
  cheer: { label: '开心欢呼' },
  perform: { label: '弹唱合影' },
};

export function getXhsLandmarkLabel(landmarkId) {
  return XHS_LANDMARK_META[landmarkId]?.label || '北航校园';
}

export function getXhsPoseLabel(poseId) {
  return XHS_POSE_META[poseId]?.label || '双人合影';
}

export function resolveXhsSpotUrl(landmarkId) {
  const safeId = XHS_LANDMARK_META[landmarkId] ? landmarkId : 'old_main';
  const base = typeof location !== 'undefined' && location.pathname.startsWith('/demo3d')
    ? '/demo3d/assets/xhs-spots/'
    : '/assets/xhs-spots/';
  return `${base}${safeId}.jpg`;
}

export function buildXhsPostText(meet) {
  const cap = String(meet?.caption || '').trim();
  const code = String(meet?.senderCode || '').trim();
  return [cap, code].filter(Boolean).join(' ');
}

const PHOTO_W = 720;
const PHOTO_H = 960;

let _duoStudio = null;
const _spotImgCache = new Map();
const _photoDataUrlCache = new Map();

function loadSpotImage(url) {
  if (_spotImgCache.has(url)) return _spotImgCache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  _spotImgCache.set(url, p);
  return p;
}

function getDuoPhotoStudio() {
  if (_duoStudio) {
    try {
      const gl = _duoStudio.renderer.getContext();
      if (gl && !gl.isContextLost()) return _duoStudio;
    } catch {}
    try { _duoStudio.renderer.dispose(); } catch {}
    _duoStudio = null;
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(PHOTO_W, PHOTO_H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf6fbff, 0xc8d6e4, 1.54);
    const key = new THREE.DirectionalLight(0xfff7ea, 1.24);
    key.position.set(2.4, 4.4, 4.2);
    const rim = new THREE.DirectionalLight(0xaad2ff, 0.44);
    rim.position.set(-2.6, 2.5, -2.4);
    scene.add(hemi, key, rim);

    const charL = createPixelHuman3D({ ...OUTFIT_DEFAULTS, previewMode: true });
    const charR = createPixelHuman3D({ ...OUTFIT_DEFAULTS, previewMode: true });
    resetNeutralPose(charL.userData.limbs);
    resetNeutralPose(charR.userData.limbs);
    scene.add(charL, charR);

    // 3:4 人像中景构图：双人稳稳双脚平踩下方平坦石材广场（脚底落在画面 ~81% 处，留足下方透明提示叠层空间与上方北航地标建筑）
    const cam = new THREE.PerspectiveCamera(34, PHOTO_W / PHOTO_H, 0.1, 30);
    cam.position.set(0, 1.72, 6.85);
    cam.lookAt(0, 1.38, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    _duoStudio = { renderer, scene, charL, charR, cam };
    return _duoStudio;
  } catch {
    return null;
  }
}

function normalizeFullOutfit(outfit, fallbackUserId = 0) {
  if (outfit && typeof outfit === 'object') {
    if (typeof outfit.hdCharId === 'number') {
      return buildCampusOutfit(outfit.hdCharId, {
        customHairColor: outfit.customHairColor || '',
        customShirtColor: outfit.customShirtColor || '',
        customPantsColor: outfit.customPantsColor || '',
      });
    }
    return { ...OUTFIT_DEFAULTS, ...outfit };
  }
  const idx = Math.abs(Number(fallbackUserId) || 0) % 13;
  return buildCampusOutfit(idx);
}

function mirrorPoseLeftRight(limbs) {
  if (!limbs) return;
  const swapRot = (a, b) => {
    if (!a || !b) return;
    const ax = a.rotation.x, ay = a.rotation.y, az = a.rotation.z;
    a.rotation.set(b.rotation.x, -b.rotation.y, -b.rotation.z);
    b.rotation.set(ax, -ay, -az);
  };
  swapRot(limbs.armL, limbs.armR);
  swapRot(limbs.forearmL, limbs.forearmR);
  swapRot(limbs.legL, limbs.legR);
  swapRot(limbs.shinL, limbs.shinR);
  if (limbs.upperBody) {
    limbs.upperBody.rotation.y = -limbs.upperBody.rotation.y;
    limbs.upperBody.rotation.z = -limbs.upperBody.rotation.z;
  }
  if (limbs.headGroup) {
    limbs.headGroup.rotation.y = -limbs.headGroup.rotation.y;
    limbs.headGroup.rotation.z = -limbs.headGroup.rotation.z;
  }
}

/**
 * 强约束双脚 100% 平踩 y = 0 地面 + 禁止前臂 sideways-Z 折断，
 * 专为方块体素小人定制的 6 套零穿模、零折臂、自然落地的双人合影姿势
 */
function plantFeetFlat(limbs) {
  if (!limbs) return;
  limbs.bodyRoot.position.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.legL.rotation.set(0, 0, 0);
  limbs.legR.rotation.set(0, 0, 0);
  limbs.shinL.rotation.set(0, 0, 0);
  limbs.shinR.rotation.set(0, 0, 0);
}

function applyDuoPhotoPose(charL, charR, poseId) {
  const limbsL = charL.userData.limbs;
  const limbsR = charR.userData.limbs;
  resetNeutralPose(limbsL);
  resetNeutralPose(limbsR);
  plantFeetFlat(limbsL);
  plantFeetFlat(limbsR);
  charL.position.set(-0.42, 0, 0);
  charR.position.set(0.42, 0, 0);
  charL.rotation.set(0, 0.08, 0);
  charR.rotation.set(0, -0.08, 0);

  switch (poseId) {
    case 'hand_hold': {
      // 并肩牵手：双脚平踩地面，内侧手臂自然微斜向中轴相牵，小臂零侧折
      charL.position.set(-0.42, 0, 0);
      charR.position.set(0.42, 0, 0);
      charL.rotation.set(0, 0.06, 0);
      charR.rotation.set(0, -0.06, 0);
      limbsL.armR.rotation.set(-0.14, 0, 0.25);
      limbsL.forearmR.rotation.set(-0.10, 0, 0);
      limbsL.armL.rotation.set(-0.04, 0, -0.08);
      limbsL.forearmL.rotation.set(-0.06, 0, 0);
      limbsL.headGroup.rotation.set(0, 0.12, 0.03);

      limbsR.armL.rotation.set(-0.14, 0, -0.25);
      limbsR.forearmL.rotation.set(-0.10, 0, 0);
      limbsR.armR.rotation.set(-0.04, 0, 0.08);
      limbsR.forearmR.rotation.set(-0.06, 0, 0);
      limbsR.headGroup.rotation.set(0, -0.12, -0.03);
      break;
    }
    case 'high_five': {
      // 元气击掌：双脚稳踩地面，双方内侧手臂直爽高举在中上方干净击掌（XYZ 欧拉下 +Z 往右、-Z 往左，绝不遮脸不折肘）
      charL.position.set(-0.37, 0, 0);
      charR.position.set(0.37, 0, 0);
      charL.rotation.set(0, 0.16, 0);
      charR.rotation.set(0, -0.16, 0);
      limbsL.upperBody.rotation.set(-0.03, 0.06, 0);
      limbsL.headGroup.rotation.set(-0.04, 0.14, 0.03);
      limbsL.armR.rotation.set(-2.62, 0, 0.10);
      limbsL.forearmR.rotation.set(0, 0, 0);
      limbsL.armL.rotation.set(-0.10, 0, -0.14);
      limbsL.forearmL.rotation.set(-0.12, 0, 0);

      limbsR.upperBody.rotation.set(-0.03, -0.06, 0);
      limbsR.headGroup.rotation.set(-0.04, -0.14, -0.03);
      limbsR.armL.rotation.set(-2.62, 0, -0.10);
      limbsR.forearmL.rotation.set(0, 0, 0);
      limbsR.armR.rotation.set(-0.10, 0, 0.14);
      limbsR.forearmR.rotation.set(-0.12, 0, 0);
      break;
    }
    case 'hug': {
      // 温暖搭肩贴贴：双脚平踩地面、并肩亲密轻靠，双人脸正对镜头不穿模不折臂
      charL.position.set(-0.31, 0, 0);
      charR.position.set(0.31, 0, 0);
      charL.rotation.set(0, 0.06, 0);
      charR.rotation.set(0, -0.06, 0);
      limbsL.upperBody.rotation.set(0, 0.06, -0.05);
      limbsL.headGroup.rotation.set(-0.02, 0.08, -0.08);
      limbsL.armR.rotation.set(0.24, 0, 0.26);
      limbsL.forearmR.rotation.set(-0.12, 0, 0);
      limbsL.armL.rotation.set(-0.14, 0, -0.10);
      limbsL.forearmL.rotation.set(-0.18, 0, 0);

      limbsR.upperBody.rotation.set(0, -0.06, 0.05);
      limbsR.headGroup.rotation.set(-0.02, -0.08, 0.08);
      limbsR.armL.rotation.set(0.24, 0, -0.26);
      limbsR.forearmL.rotation.set(-0.12, 0, 0);
      limbsR.armR.rotation.set(-0.14, 0, 0.10);
      limbsR.forearmR.rotation.set(-0.18, 0, 0);
      break;
    }
    case 'give_flower': {
      // 递花留念：左侧稳站手捧 3D 花束温柔递出，右侧向外高举单手开心打招呼（绝不挡脸不折肘）
      charL.position.set(-0.46, 0, 0);
      charR.position.set(0.44, 0, 0);
      charL.rotation.set(0, 0.28, 0);
      charR.rotation.set(0, -0.18, 0);
      applyActionPose(limbsL, 'give_flower', 0.95);
      plantFeetFlat(limbsL);
      limbsL.upperBody.rotation.set(0.05, -0.04, 0);
      limbsL.headGroup.rotation.set(0.02, 0.10, 0.04);
      limbsL.armR.rotation.set(-0.84, -0.08, 0.02);
      limbsL.forearmR.rotation.set(-0.34, 0, 0);
      limbsL.armL.rotation.set(-0.78, 0.08, -0.02);
      limbsL.forearmL.rotation.set(-0.36, 0, 0);

      limbsR.headGroup.rotation.set(-0.02, -0.16, -0.04);
      limbsR.armR.rotation.set(-2.68, 0, 0.34);
      limbsR.forearmR.rotation.set(0, 0, 0);
      limbsR.armL.rotation.set(-0.16, 0, -0.10);
      limbsR.forearmL.rotation.set(-0.16, 0, 0);
      break;
    }
    case 'cheer': {
      // 开心欢呼：双脚踏实踩地、双臂向外舒展高举成灿烂 V 字（armL 用 -Z 外展、armR 用 +Z 外展，完全露脸零折臂）
      charL.position.set(-0.46, 0, 0);
      charR.position.set(0.46, 0, 0);
      charL.rotation.set(0, 0.08, 0);
      charR.rotation.set(0, -0.08, 0);
      limbsL.upperBody.rotation.set(-0.03, 0.04, 0);
      limbsL.headGroup.rotation.set(-0.04, 0.08, 0.04);
      limbsL.armL.rotation.set(-2.72, 0, -0.34);
      limbsL.forearmL.rotation.set(0, 0, 0);
      limbsL.armR.rotation.set(-2.72, 0, 0.34);
      limbsL.forearmR.rotation.set(0, 0, 0);

      limbsR.upperBody.rotation.set(-0.03, -0.04, 0);
      limbsR.headGroup.rotation.set(-0.04, -0.08, -0.04);
      limbsR.armL.rotation.set(-2.72, 0, -0.34);
      limbsR.forearmL.rotation.set(0, 0, 0);
      limbsR.armR.rotation.set(-2.72, 0, 0.34);
      limbsR.forearmR.rotation.set(0, 0, 0);
      break;
    }
    case 'perform': {
      // 弹唱合影：左侧稳站怀抱 3D 民谣吉他弹唱，右侧向外高举右手随节拍应援（零遮脸零折肘）
      charL.position.set(-0.46, 0, 0);
      charR.position.set(0.45, 0, 0);
      charL.rotation.set(0, 0.14, 0);
      charR.rotation.set(0, -0.16, 0);
      applyActionPose(limbsL, 'perform', 1.15);
      plantFeetFlat(limbsL);
      limbsL.forearmL.rotation.set(Math.max(-0.50, limbsL.forearmL.rotation.x), 0, 0);
      limbsL.forearmR.rotation.set(Math.max(-0.50, limbsL.forearmR.rotation.x), 0, 0);
      limbsL.armL.rotation.z = Math.max(-0.24, Math.min(0.24, limbsL.armL.rotation.z));
      limbsL.armR.rotation.z = Math.max(-0.24, Math.min(0.24, limbsL.armR.rotation.z));

      limbsR.headGroup.rotation.set(-0.02, -0.16, -0.04);
      limbsR.armR.rotation.set(-2.66, 0, 0.34);
      limbsR.forearmR.rotation.set(0, 0, 0);
      limbsR.armL.rotation.set(-0.14, 0, -0.10);
      limbsR.forearmL.rotation.set(-0.16, 0, 0);
      break;
    }
    default: {
      limbsL.armR.rotation.set(-0.14, 0, 0.25);
      limbsL.forearmR.rotation.set(-0.10, 0, 0);
      limbsR.armL.rotation.set(-0.14, 0, -0.25);
      limbsR.forearmL.rotation.set(-0.10, 0, 0);
      break;
    }
  }
}

function drawCoverImage(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) * 0.5;
  const sy = (ih - sh) * 0.5;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
}

function drawFallbackBackdrop(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
  sky.addColorStop(0, '#5a9be0');
  sky.addColorStop(1, '#b7d7f4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.65);
  const ground = ctx.createLinearGradient(0, h * 0.65, 0, h);
  ground.addColorStop(0, '#d8d5cc');
  ground.addColorStop(1, '#c3bfb5');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);
}

function drawGroundShadow(ctx, studio, worldPos, radiusX, radiusY, alpha = 0.28) {
  const p = worldPos.clone().project(studio.cam);
  const cx = (p.x * 0.5 + 0.5) * PHOTO_W;
  const cy = (-p.y * 0.5 + 0.5) * PHOTO_H;
  ctx.save();
  ctx.translate(cx, cy + 4);
  ctx.scale(1, radiusY / radiusX);
  const g = ctx.createRadialGradient(0, 0, radiusX * 0.08, 0, 0, radiusX);
  g.addColorStop(0, `rgba(18, 28, 44, ${alpha})`);
  g.addColorStop(0.62, `rgba(18, 28, 44, ${alpha * 0.48})`);
  g.addColorStop(1, 'rgba(18, 28, 44, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, radiusX, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 渲染 720x960 纯净 3:4 双人合影（绝不叠加任何文字、水印或数字码）
 */
export async function renderXhsMeetPhotoDataUrl(meet, { resolveUserOutfit } = {}) {
  const sender = meet?.sender || { id: meet?.senderId || 1 };
  const receiver = meet?.receiver || { id: meet?.receiverId || 2 };
  const landmarkId = meet?.landmarkId || 'old_main';
  const poseId = meet?.poseId || 'hand_hold';

  const [bgImg, outfitL, outfitR] = await Promise.all([
    loadSpotImage(resolveXhsSpotUrl(landmarkId)),
    resolveUserOutfit ? resolveUserOutfit(sender) : null,
    resolveUserOutfit ? resolveUserOutfit(receiver) : null,
  ]);

  const cacheKey = [
    meet?.id || 0,
    landmarkId,
    poseId,
    sender.skin || '',
    receiver.skin || '',
    outfitL?.hdCharId ?? '',
    outfitL?.customShirtColor ?? '',
    outfitR?.hdCharId ?? '',
    outfitR?.customShirtColor ?? '',
  ].join('|');
  if (_photoDataUrlCache.has(cacheKey)) {
    return _photoDataUrlCache.get(cacheKey);
  }

  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_W;
  canvas.height = PHOTO_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (bgImg) drawCoverImage(ctx, bgImg, PHOTO_W, PHOTO_H);
  else drawFallbackBackdrop(ctx, PHOTO_W, PHOTO_H);

  const studio = getDuoPhotoStudio();
  if (studio) {
    applyPixelHumanOutfit(studio.charL, normalizeFullOutfit(outfitL, sender.id));
    applyPixelHumanOutfit(studio.charR, normalizeFullOutfit(outfitR, receiver.id));
    applyDuoPhotoPose(studio.charL, studio.charR, poseId);
    studio.charL.updateMatrixWorld(true);
    studio.charR.updateMatrixWorld(true);

    if (!studio.warmed) {
      try { studio.renderer.compile(studio.scene, studio.cam); } catch {}
      studio.renderer.render(studio.scene, studio.cam);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      studio.warmed = true;
    }

    // 精准投影双人脚底双层接触阴影（核心深影 + 外圈柔晕），牢牢钉在地面上
    drawGroundShadow(ctx, studio, new THREE.Vector3(studio.charL.position.x, 0.005, studio.charL.position.z), 74, 22, 0.34);
    drawGroundShadow(ctx, studio, new THREE.Vector3(studio.charR.position.x, 0.005, studio.charR.position.z), 74, 22, 0.34);
    drawGroundShadow(ctx, studio, new THREE.Vector3(studio.charL.position.x, 0.005, studio.charL.position.z), 46, 12, 0.38);
    drawGroundShadow(ctx, studio, new THREE.Vector3(studio.charR.position.x, 0.005, studio.charR.position.z), 46, 12, 0.38);
    if (poseId === 'hug' || poseId === 'hand_hold') {
      drawGroundShadow(ctx, studio, new THREE.Vector3(0, 0.005, 0), 118, 26, 0.18);
    }

    // 兼容 Windows ANGLE 首帧异步着色器编译偶发空白：用 gl.readPixels 抽检不透明像素，若首帧为空则短暂退避重绘（最多 4 次）
    const gl = studio.renderer.getContext();
    let drawn = false;
    try {
      const pixels = new Uint8Array(PHOTO_W * PHOTO_H * 4);
      let hasOpaque = false;
      for (let attempt = 0; attempt < 4; attempt++) {
        studio.renderer.render(studio.scene, studio.cam);
        try { gl.finish(); } catch {}
        gl.readPixels(0, 0, PHOTO_W, PHOTO_H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        for (let k = 3; k < pixels.length; k += 256) {
          if (pixels[k] > 20) { hasOpaque = true; break; }
        }
        if (hasOpaque) break;
        await new Promise((r) => setTimeout(r, 70));
      }
      if (hasOpaque) {
        const tmp = document.createElement('canvas');
        tmp.width = PHOTO_W;
        tmp.height = PHOTO_H;
        const tctx = tmp.getContext('2d');
        if (tctx) {
          const imgData = tctx.createImageData(PHOTO_W, PHOTO_H);
          const rowBytes = PHOTO_W * 4;
          for (let y = 0; y < PHOTO_H; y++) {
            const srcOff = (PHOTO_H - 1 - y) * rowBytes;
            imgData.data.set(pixels.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
          }
          tctx.putImageData(imgData, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tmp, 0, 0);
          drawn = true;
        }
      }
    } catch {}
    if (!drawn) {
      studio.renderer.render(studio.scene, studio.cam);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(studio.renderer.domElement, 0, 0, PHOTO_W, PHOTO_H, 0, 0, PHOTO_W, PHOTO_H);
    }
  }

  const url = canvas.toDataURL('image/png');
  if (_photoDataUrlCache.size > 24) {
    const firstKey = _photoDataUrlCache.keys().next().value;
    if (firstKey !== undefined) _photoDataUrlCache.delete(firstKey);
  }
  _photoDataUrlCache.set(cacheKey, url);
  return url;
}

function mk(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = tr(String(text));
  return n;
}

function triggerPhotoDownload(dataUrl, filename) {
  if (!dataUrl) return false;
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

export function createXhsMeetController({
  resolveUserOutfit,
  getFriendRemark,
  showBanner,
  onMarkRead,
} = {}) {
  let activeOverlay = null;
  let activeMeet = null;
  let activeDataUrl = '';
  let renderSeq = 0;

  function closeModal() {
    if (activeOverlay) {
      activeOverlay.remove();
      activeOverlay = null;
    }
    activeMeet = null;
    activeDataUrl = '';
  }

  function handleKeyDown(e) {
    if (!activeOverlay) return;
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    }
  }

  async function flashCopyBtn(btn, textToCopy, copiedMsg) {
    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      const orig = btn.dataset.origLabel || btn.textContent;
      btn.dataset.origLabel = orig;
      btn.textContent = tr('已复制');
      btn.classList.add('is-copied');
      if (showBanner) showBanner(copiedMsg || '已复制到剪贴板');
      setTimeout(() => {
        if (btn.isConnected) {
          btn.textContent = orig;
          btn.classList.remove('is-copied');
        }
      }, 1600);
    } else if (showBanner) {
      showBanner('复制失败，请手动长按或选中复制');
    }
  }

  async function openModal(meet) {
    if (!meet) return;
    closeModal();
    activeMeet = meet;
    const mySeq = ++renderSeq;

    const isSender = meet.role === 'sender';
    const postText = buildXhsPostText(meet);
    const landmarkLbl = getXhsLandmarkLabel(meet.landmarkId);
    const poseLbl = getXhsPoseLabel(meet.poseId);

    if (!isSender && meet.unread && typeof onMarkRead === 'function') {
      onMarkRead(meet.id);
    }

    const overlay = mk('div', 'xhs-meet-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.addEventListener('keydown', handleKeyDown);
    overlay.addEventListener('keyup', (e) => e.stopPropagation());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });

    const card = mk('div', 'xhs-meet-modal');

    // 无顶栏全出血照片区：右上角悬浮轻关闭，底部透明渐变 DOM 叠层承载双码与一句话说明（绝不写入保存的纯净 PNG 原图）
    const photoWrap = mk('div', 'xhs-meet-photo-wrap');
    const loadingEl = mk('div', 'xhs-meet-photo-loading', '正在拍摄合影…');
    const imgEl = document.createElement('img');
    imgEl.className = 'xhs-meet-photo-img';
    imgEl.alt = `${landmarkLbl}${poseLbl}`;
    imgEl.hidden = true;

    const btnX = mk('button', 'xhs-meet-close', '×');
    btnX.type = 'button';
    btnX.title = tr('关闭');
    btnX.onclick = closeModal;

    // 底部极简一行叠字（仅 DOM 预览显示，保存合照仍输出纯净无字原图）
    const photoOverlay = mk('div', 'xhs-meet-photo-scrim');
    const guide = mk(
      'span',
      'xhs-meet-guide',
      isSender ? '转发图文在小红书凭暗号相认' : '去小红书搜文案凭暗号相认',
    );
    const codeWrap = mk('div', 'xhs-meet-code-item is-secret');
    codeWrap.appendChild(mk('span', 'xhs-meet-code-lbl', isSender ? '对方暗号' : '我的暗号'));
    const recvNum = mk('span', 'xhs-meet-code-num');
    recvNum.textContent = String(meet.receiverCode || '');
    codeWrap.appendChild(recvNum);
    if (!isSender) {
      const btnCopyRecv = mk('button', 'xhs-meet-copy-btn on-photo', '复制');
      btnCopyRecv.type = 'button';
      btnCopyRecv.dataset.xhsAction = 'copy-receiver-code';
      btnCopyRecv.onclick = () => flashCopyBtn(btnCopyRecv, String(meet.receiverCode || ''), '已复制暗号');
      codeWrap.appendChild(btnCopyRecv);
    }
    photoOverlay.append(guide, codeWrap);

    // 隐藏场景元信息属性供测试与无障碍读取
    photoWrap.dataset.xhsScene = `${landmarkLbl} · ${poseLbl}`;
    photoWrap.append(loadingEl, imgEl, btnX, photoOverlay);

    // 照片下方仅留：一行文案 + 复制 + 保存合照
    const bottomBar = mk('div', 'xhs-meet-bottom');

    const postRow = mk('div', 'xhs-meet-post-row');
    const postVal = mk('div', 'xhs-meet-post-text');
    postVal.dataset.xhsPostText = postText;
    postVal.textContent = postText;
    const btnCopyPost = mk('button', 'xhs-meet-copy-btn', '复制');
    btnCopyPost.type = 'button';
    btnCopyPost.dataset.xhsAction = 'copy-post';
    btnCopyPost.onclick = () => flashCopyBtn(
      btnCopyPost,
      postText,
      isSender ? '已复制小红书文案' : '已复制搜索文案',
    );
    postRow.append(postVal, btnCopyPost);

    const btnSave = mk('button', 'xhs-meet-btn primary', '保存合照');
    btnSave.type = 'button';
    btnSave.disabled = true;
    btnSave.dataset.xhsAction = 'save-photo';
    btnSave.onclick = () => {
      if (!activeDataUrl) return;
      const ok = triggerPhotoDownload(activeDataUrl, `CampusSuite-${meet.landmarkId || 'campus'}-${meet.senderCode || 'photo'}.png`);
      if (showBanner) showBanner(ok ? '已保存纯净合影' : '保存失败，可右键或长按图片保存');
    };

    bottomBar.append(postRow, btnSave);
    card.append(photoWrap, bottomBar);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    activeOverlay = overlay;

    // 异步渲染 720x960 纯净 3D 双人合影
    try {
      const dataUrl = await renderXhsMeetPhotoDataUrl(meet, { resolveUserOutfit });
      if (mySeq !== renderSeq || !overlay.isConnected) return;
      activeDataUrl = dataUrl;
      if (dataUrl) {
        imgEl.src = dataUrl;
        imgEl.hidden = false;
        loadingEl.remove();
        btnSave.disabled = false;
      } else {
        loadingEl.textContent = tr('合照生成失败，请稍后重试');
      }
    } catch {
      if (mySeq !== renderSeq || !overlay.isConnected) return;
      loadingEl.textContent = tr('合照生成失败，请稍后重试');
    }
  }

  return {
    openModal,
    closeModal,
    isOpen: () => Boolean(activeOverlay && activeOverlay.isConnected),
    getActivePhotoDataUrl: () => activeDataUrl,
    getActiveMeet: () => activeMeet,
  };
}
