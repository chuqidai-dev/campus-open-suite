/**
 * 北航 3D 大地图 · 体素小人「全代码参数化多通道表情引擎」 (v3.0)
 *
 * 彻底升级为「代码理解每个面部器官」的多通道实时合成管线（基于 pixel-face-rig.js）：
 * - Channel 1（基础/触发情绪层）：24 套像素情绪参数配方，支持任意情绪 60fps 平滑插值变形
 * - Channel 2（渐进式自然眨眼层）：真实驱动 upperLidL/R 从 0 → 1 → 0（支持单眼 Wink 仅眨睁开眼 + 双连眨眼）
 * - Channel 3（连续 2D 眼神跟随层）：平滑驱动 pupilX / pupilY，眼神先于头部自然转向
 * - Channel 4（实时说话口型层）：多频音节调制 mouthOpen / mouthWidth，可叠加在开心/生气/害羞/困倦任意情绪之上！
 * - Channel 5（直接解剖参数覆盖层）：支持工坊或玩法直接控制左上/右上/左下/右下眼皮、眉高/眉角、瞳孔大小、嘴弧等每一处器官
 * - 性能零负担：仅当量化像素状态变化时重绘 48×28 画布；纯静止 neutral 态隐藏贴片 100% 透出原图集；ambientNpc 零额外画布分配
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  FACE_CANVAS_W,
  FACE_CANVAS_H,
  PIXEL_EMOTION_RECIPES,
  PIXEL_EMOTION_IDS,
  createDefaultFaceDNA,
  normalizeFaceDNA,
  createDefaultFaceParams,
  getEmotionFaceParams,
  lerpFaceParams,
  computeFaceRenderKey,
  isPureNeutralFace,
  renderParametricPixelFace,
} from './pixel-face-rig.js';

export { PIXEL_EMOTION_RECIPES, PIXEL_EMOTION_IDS };
export const PIXEL_EXPR_IDS = [...PIXEL_EMOTION_IDS, 'blink', 'talk'];

let sharedFacePatchGeo = null;
const activeCtrls = new Set();

// 与 demo3d/character.js (局部空间 U = 0.055) 严格 1:1 几何对齐：
// headBox = 6.2U × 6.3U × 5.8U，覆盖正面 16×16 图集 cols 2..13 (12px) × rows 8..14 (7px)
const HEAD_U = 0.055;
const FACE_PATCH_W = (6.2 * HEAD_U) * (12 / 16);
const FACE_PATCH_H = (6.3 * HEAD_U) * (7 / 16);
const FACE_PATCH_Y = (6.3 * HEAD_U) * (4.5 / 16);
const FACE_PATCH_Z = (2.9 * HEAD_U) + 0.0020;

const EXPR_IMPULSE_TABLE = {
  happy:      { pitch: -0.05, roll:  0.08, bounce:  0.016 },
  cheer:      { pitch: -0.10, roll:  0.06, bounce:  0.032 },
  laugh:      { pitch: -0.09, roll: -0.08, bounce:  0.028 },
  wink:       { pitch: -0.04, roll:  0.14, bounce:  0.015 },
  love:       { pitch: -0.05, roll:  0.12, bounce:  0.022 },
  sing:       { pitch: -0.06, roll:  0.10, bounce:  0.016 },
  shy:        { pitch:  0.10, roll:  0.11, bounce: -0.010 },
  proud:      { pitch: -0.09, roll: -0.09, bounce:  0.014 },
  smug:       { pitch: -0.05, roll: -0.11, bounce:  0.008 },
  determined: { pitch:  0.06, roll:  0.00, bounce:  0.016 },
  curious:    { pitch: -0.04, roll:  0.15, bounce:  0.012 },
  ponder:     { pitch:  0.05, roll: -0.12, bounce:  0.000 },
  focus:      { pitch:  0.06, roll:  0.00, bounce:  0.000 },
  surprised:  { pitch: -0.14, roll:  0.04, bounce:  0.036 },
  shock:      { pitch: -0.16, roll: -0.06, bounce:  0.042 },
  awkward:    { pitch:  0.05, roll:  0.09, bounce: -0.006 },
  angry:      { pitch:  0.08, roll: -0.06, bounce:  0.018 },
  pout:       { pitch:  0.06, roll:  0.12, bounce: -0.006 },
  sad:        { pitch:  0.14, roll: -0.07, bounce: -0.014 },
  cry:        { pitch:  0.12, roll:  0.08, bounce: -0.012 },
  sleepy:     { pitch:  0.12, roll:  0.08, bounce: -0.012 },
  yawn:       { pitch: -0.11, roll:  0.07, bounce:  0.014 },
  dizzy:      { pitch:  0.08, roll: -0.16, bounce: -0.015 },
};

function darkenHexForBrow(hex) {
  const clean = String(hex || '#2a2220').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '2');
  const r = Math.max(18, Math.round((parseInt(full.slice(0, 2), 16) || 40) * 0.78));
  const g = Math.max(16, Math.round((parseInt(full.slice(2, 4), 16) || 32) * 0.76));
  const b = Math.max(18, Math.round((parseInt(full.slice(4, 6), 16) || 30) * 0.80));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function resolveBioFromCfg(cfg) {
  const hs = String(cfg?.hairStyle || '');
  const fem = Boolean(cfg?.skirt || hs === 'pigtails' || hs === 'ponytail' || hs === 'bun' || hs === 'bob' || hs === 'bob_band' || hs === 'bob_clip' || hs === 'long');
  const eyeStyle = String(cfg?.eyeStyle || 'auto');
  const isKunio = eyeStyle === 'kunio' || (eyeStyle === 'auto' && Number(cfg?.hdCharId) === 13 && !cfg?.wardrobe);
  const useSoft = eyeStyle === 'soft' || (eyeStyle === 'auto' && fem && !isKunio);
  const hairHex = String(cfg?.hairColor || '#2a2220');
  // 与 pixel-human-skin.js 同步：深棕发配柔和焦糖棕瞳，深黑发配冷墨瞳
  const isWarmHair = /^#[5-9a-f]/i.test(hairHex);
  return {
    skinHex: String(cfg?.skinColor || '#f6cca5').trim(),
    irisTop: isWarmHair ? '#2b1e1b' : '#1d1f26',
    irisBot: isWarmHair ? '#5c4138' : '#364158',
    browHex: darkenHexForBrow(hairHex),
    eyeH: useSoft ? 16 : 12,
    skipDynamicBrow: isKunio, // 国夫原图集 y=7 已含自带平眉，避免双眉叠影
  };
}

function getFacePatchGeo() {
  if (!sharedFacePatchGeo) {
    const geo = new THREE.PlaneGeometry(FACE_PATCH_W, FACE_PATCH_H);
    geo.translate(0, FACE_PATCH_Y, FACE_PATCH_Z);
    sharedFacePatchGeo = geo;
  }
  return sharedFacePatchGeo;
}

export function mapActionMoodToExpr(actionId = '', moodStr = '') {
  const act = String(actionId || '').trim().toLowerCase();
  if (act.startsWith('emotion:')) {
    const emo = act.slice(8);
    if (PIXEL_EMOTION_RECIPES[emo]) return emo;
  }
  if (PIXEL_EMOTION_RECIPES[act]) return act;
  if (act === 'read_book' || act === 'study_desk' || act === 'snowman' || act === 'snowcraft' || act === 'snowshovel') return 'focus';
  if (act === 'laugh' || act === 'pound') return 'laugh';
  if (act === 'send_heart' || act === 'give_flower' || act === 'hand_hold' || act === 'love_pose') return 'love';
  if (act === 'wink_pose' || act === 'polaroid_selfie') return 'wink';
  if (act === 'proud_pose' || act === 'perform' || act === 'redcard') return 'proud';
  if (act === 'surprised_pose' || act === 'call_react') return 'surprised';
  if (act === 'faint') return 'dizzy';
  if (act === 'vibe_music') return 'sing';
  if (act === 'sip_drink' || act === 'eat_snack' || act === 'chat_talk' || act === 'wave' || act === 'dance' || act === 'clap' || act === 'pet_cat' || act === 'brushsnow') return 'happy';
  if (act === 'cheer' || act === 'warmup_jog' || act === 'high_five' || act === 'sparkler' || act === 'call_wave' || act === 'fly') return 'cheer';
  if (act === 'snap_photo' || act === 'call_charge') return 'curious';
  if (act === 'ponder' || act === 'shrug' || act === 'wish') return 'ponder';
  if (act === 'stretch' || act === 'sleep') return 'sleepy';
  if (act === 'sleepy_yawn') return 'yawn';
  if (act === 'bow' || act === 'shy_pose') return 'shy';

  const m = String(moodStr || '').trim();
  if (/心动|爱|甜蜜/.test(m)) return 'love';
  if (/大笑|爆笑|哈哈/.test(m)) return 'laugh';
  if (/得意|自信|酷/.test(m)) return 'proud';
  if (/坏笑|调皮/.test(m)) return 'smug';
  if (/生气|气鼓鼓/.test(m)) return 'angry';
  if (/委屈|嘟嘴/.test(m)) return 'pout';
  if (/难过|失落/.test(m)) return 'sad';
  if (/哭|泪/.test(m)) return 'cry';
  if (/惊讶|吃惊/.test(m)) return 'surprised';
  if (/吓|惊恐/.test(m)) return 'shock';
  if (/尴尬|汗/.test(m)) return 'awkward';
  if (/害羞|腼腆/.test(m)) return 'shy';
  if (/兴奋|元气|超开心|喜悦/.test(m)) return 'cheer';
  if (/开心|惬意|满足|充实|愉快/.test(m)) return 'happy';
  if (/疲惫|困|累/.test(m)) return 'sleepy';
  if (/专注|认真/.test(m)) return 'focus';
  return 'neutral';
}

export function mapEmojiPoseToExpr(emojiKind = '') {
  const k = String(emojiKind || '').trim().toLowerCase();
  if (!k) return '';
  if (PIXEL_EMOTION_RECIPES[k]) return k;
  if (k === 'wave_r' || k === 'smile_bob') return 'wink';
  if (k === 'wave_both' || k === 'cheer_pump' || k === 'star_jump' || k === 'victory') return 'cheer';
  if (k === 'giggle_hold' || k === 'rofl_kick') return 'laugh';
  if (k === 'heart_arms' || k === 'heart_bloom' || k === 'kiss') return 'love';
  if (k === 'shy' || k === 'blush' || k === 'bow') return 'shy';
  if (k === 'shock' || k === 'gasp') return 'shock';
  if (k === 'surprised') return 'surprised';
  if (k === 'cool' || k === 'proud' || k === 'thumbs_up' || k === 'salute') return 'proud';
  if (k === 'dizzy' || k === 'faint') return 'dizzy';
  if (k === 'sweat' || k === 'awkward') return 'awkward';
  if (k === 'angry') return 'angry';
  if (k === 'cry') return 'cry';
  if (k === 'sad') return 'sad';
  if (k === 'think' || k === 'ponder' || k === 'shrug') return 'ponder';
  if (k === 'sleep' || k === 'tired') return 'sleepy';
  if (k === 'yawn') return 'yawn';
  if (k === 'book' || k === 'study') return 'focus';
  if (k === 'photo' || k === 'camera') return 'wink';
  if (k === 'music') return 'sing';
  if (k === 'coffee' || k === 'noodle' || k === 'clap') return 'happy';
  return 'happy';
}

function makeStubCtrl(humanGroup, headGroup) {
  const def = createDefaultFaceParams();
  const defDna = createDefaultFaceDNA();
  return {
    humanGroup, headGroup, isStub: true,
    triggerEmote() {}, setExpr() {}, setActionExpr() {}, setSkinColor() {}, setBio() {},
    setGaze() {}, setTalking() {}, setFaceOverrides() {}, clearFaceOverrides() {},
    setFaceDNA() {}, getFaceDNA: () => ({ ...defDna }), resetFaceDNA() {},
    getFaceParams: () => ({ ...def }),
    getImpulse: () => ({ pitch: 0, roll: 0, bounce: 0, weight: 0 }),
    getState: () => ({ expr: 'neutral', baseExpr: 'neutral', overrideExpr: '', blinking: false, gazeX: 0, gazeY: 0, talking: false }),
  };
}

export function attach3DFaceAndEmote(humanGroup, headGroup, cfg = null, opts = null) {
  const useAtlas = Boolean(opts?.useAtlas);
  const transparentOverlay = Boolean(opts?.transparentOverlay);
  const patchMat = typeof opts?.patchMat === 'function' ? opts.patchMat : null;
  // 远景路人/球场批量 NPC 零额外 Canvas 分配，保持极限合批帧率
  if (opts?.isAmbient || typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const stub = makeStubCtrl(humanGroup, headGroup);
    humanGroup.userData.exprCtrl = stub;
    return stub;
  }

  const cv = document.createElement('canvas');
  cv.width = FACE_CANVAS_W;
  cv.height = FACE_CANVAS_H;
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') {
    const stub = makeStubCtrl(humanGroup, headGroup);
    humanGroup.userData.exprCtrl = stub;
    return stub;
  }
  ctx.imageSmoothingEnabled = false;

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: opts?.isPreview ? 0.80 : 0.92,
    metalness: opts?.isPreview ? 0.02 : 0.0,
    flatShading: true,
    transparent: transparentOverlay || !useAtlas,
    alphaTest: (transparentOverlay || !useAtlas) ? 0.12 : 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.userData.noSnow = true;
  if (patchMat) patchMat(mat);

  const faceMesh = new THREE.Mesh(getFacePatchGeo(), mat);
  faceMesh.position.set(0, 0, 0);
  faceMesh.name = 'Chibi3D_FaceExpr';
  faceMesh.castShadow = false;
  faceMesh.receiveShadow = false;
  faceMesh.userData.noSnow = true;
  faceMesh.visible = transparentOverlay || !useAtlas;
  headGroup.add(faceMesh);

  let bio = resolveBioFromCfg(cfg);
  let faceDNA = cfg?.faceDNA ? normalizeFaceDNA(cfg.faceDNA) : createDefaultFaceDNA();
  let baseExpr = 'neutral';
  let overrideExpr = '';
  let overrideRem = 0;

  // 多通道连续解剖状态
  const curFace = createDefaultFaceParams();
  let targetFace = getEmotionFaceParams('neutral');
  const composedFace = createDefaultFaceParams();
  let manualOverrides = null; // 若工坊拖动了解剖滑块，直接叠加/覆写指定器官通道！

  // 渐进式眨眼状态（0 → 1 → 0 真实上眼皮闭合曲线）
  let nextBlinkIn = 1.8 + Math.random() * 2.8;
  let blinkPhase = -1; // -1=未眨, 0..1=闭合再睁开进度
  let blinkDur = 0.15;
  let doubleBlinkQueued = false;

  // 连续 2D 眼神跟随通道
  let targetGazeX = 0;
  let targetGazeY = 0;
  let smoothGazeX = 0;
  let smoothGazeY = 0;

  // 连续说话口型通道
  let talking = false;
  let talkT = 0;

  // 情绪触发瞬时骨骼微脉冲
  let impulseTimer = 0;
  const impulseDur = 0.36;
  let impulseData = { pitch: 0, roll: 0, bounce: 0 };

  let lastRenderKey = '';
  let detachedAge = 0;

  const fireImpulse = (exprId) => {
    const spec = EXPR_IMPULSE_TABLE[exprId];
    if (!spec) return;
    impulseData = spec;
    impulseTimer = impulseDur;
  };

  const resolveActiveLogical = () => (overrideRem > 0 ? overrideExpr : baseExpr);

  const composeAndRender = (force = false) => {
    Object.assign(composedFace, curFace);

    // 1) 叠加连续 2D 视线（仅当配方未锁死视线，或叠加微调）
    composedFace.pupilX = Math.max(-1, Math.min(1, composedFace.pupilX + smoothGazeX * 0.85));
    composedFace.pupilY = Math.max(-1, Math.min(1, composedFace.pupilY + smoothGazeY * 0.75));

    // 2) 叠加渐进式眨眼（真实推动上眼皮 0→1→0，单眼 Wink 时只眨睁着的那一只眼！）
    if (blinkPhase >= 0) {
      const bk = Math.sin(blinkPhase * Math.PI); // 0 -> 1 -> 0
      if (composedFace.upperLidL < 0.85) composedFace.upperLidL = Math.max(composedFace.upperLidL, bk);
      if (composedFace.upperLidR < 0.85) composedFace.upperLidR = Math.max(composedFace.upperLidR, bk);
    }

    // 3) 叠加实时说话音节口型（可在任意情绪上自然开口说话！）
    if (talking) {
      const syl = Math.max(0, Math.sin(talkT * 13.5) * 0.55 + Math.sin(talkT * 21.3 + 0.7) * 0.35 + 0.25);
      composedFace.mouthVis = 1;
      composedFace.mouthOpen = Math.max(composedFace.mouthOpen * 0.4, Math.min(0.88, syl));
      composedFace.mouthWidth = 0.52 + syl * 0.30;
    }

    // 4) 叠加直接手动解剖参数覆写（工坊滑块/剧情特写控制）
    if (manualOverrides) {
      Object.assign(composedFace, manualOverrides);
    }

    // 纯静止 neutral 且未开启透明额头贴片且未自定义捏脸时，隐藏贴片 100% 透出原版皮肤图集零开销
    if (!transparentOverlay && useAtlas && !manualOverrides && !humanGroup?.userData?._hairDiyActive && isPureNeutralFace(composedFace, faceDNA)) {
      faceMesh.visible = false;
      return;
    }
    faceMesh.visible = true;

    const key = computeFaceRenderKey(composedFace, bio, faceDNA);
    if (!force && key === lastRenderKey) return;
    lastRenderKey = key;
    renderParametricPixelFace(ctx, composedFace, bio, !transparentOverlay && useAtlas, faceDNA);
    tex.needsUpdate = true;
  };

  const ctrl = {
    humanGroup,
    headGroup,
    faceMesh,
    setSkinColor(nextHex) {
      const next = String(nextHex || '#f6cca5').trim();
      if (!next || next.toLowerCase() === bio.skinHex.toLowerCase()) return;
      bio = { ...bio, skinHex: next };
      composeAndRender(true);
    },
    setBio(nextCfg) {
      if (!nextCfg) return;
      bio = resolveBioFromCfg(nextCfg);
      composeAndRender(true);
    },
    forceRedraw() {
      composeAndRender(true);
    },
    setGaze(gx = 0, gy = 0) {
      targetGazeX = Math.max(-1, Math.min(1, Number(gx) || 0));
      targetGazeY = Math.max(-1, Math.min(1, Number(gy) || 0));
    },
    setTalking(active = false) {
      const next = Boolean(active);
      if (next === talking) return;
      talking = next;
      if (talking) talkT = 0;
      composeAndRender(false);
    },
    setFaceOverrides(partial) {
      if (!partial || typeof partial !== 'object') {
        manualOverrides = null;
      } else {
        manualOverrides = { ...(manualOverrides || {}), ...partial };
      }
      composeAndRender(true);
    },
    clearFaceOverrides() {
      manualOverrides = null;
      composeAndRender(true);
    },
    setFaceDNA(nextDna, optsDna = null) {
      if (!nextDna) {
        faceDNA = createDefaultFaceDNA();
      } else if (optsDna?.merge) {
        faceDNA = normalizeFaceDNA({ ...faceDNA, ...nextDna, customized: nextDna.customized !== false });
      } else {
        faceDNA = normalizeFaceDNA(nextDna);
      }
      composeAndRender(true);
    },
    getFaceDNA() {
      return { ...faceDNA };
    },
    resetFaceDNA() {
      faceDNA = createDefaultFaceDNA();
      composeAndRender(true);
    },
    setExpr(exprId = 'neutral', holdSec = 0, optsSet = null) {
      // 兼容旧的 'blink' / 'talk' 快速测试名
      if (exprId === 'blink') {
        blinkPhase = 0.5;
        composeAndRender(true);
        return;
      }
      if (exprId === 'talk') {
        talking = true;
        talkT = 0.12;
        composeAndRender(true);
        return;
      }
      const safeId = PIXEL_EMOTION_RECIPES[exprId] ? exprId : 'neutral';
      const prevLogical = resolveActiveLogical();
      if (Number(holdSec) > 0) {
        overrideExpr = safeId;
        overrideRem = Math.min(18, Number(holdSec));
      } else {
        baseExpr = safeId;
      }
      targetFace = getEmotionFaceParams(resolveActiveLogical());
      if (optsSet?.instant) {
        Object.assign(curFace, targetFace);
        blinkPhase = -1;
        nextBlinkIn = 3.2;
      }
      if (safeId !== prevLogical) fireImpulse(safeId);
      composeAndRender(Boolean(optsSet?.instant));
    },
    setActionExpr(actionId = '', moodStr = '', optsAct = null) {
      const mapped = mapActionMoodToExpr(actionId, moodStr);
      const prevBase = baseExpr;
      if (optsAct?.clearOverride && actionId) {
        overrideRem = 0;
        overrideExpr = '';
      }
      if (mapped !== baseExpr || (optsAct?.clearOverride && actionId)) {
        baseExpr = mapped;
        targetFace = getEmotionFaceParams(resolveActiveLogical());
        if (mapped !== prevBase && mapped !== 'neutral') fireImpulse(mapped);
        composeAndRender(false);
      }
    },
    triggerEmote(kind = 'happy', holdSec = 2.6) {
      const aliasMap = {
        smile: 'happy', joy: 'cheer', star: 'cheer', think: 'ponder',
        question: 'curious', wow: 'surprised', blush: 'shy',
        heart: 'love', haha: 'laugh', cool: 'proud', smirk: 'smug', spin: 'dizzy',
      };
      const resolved = aliasMap[kind] || (PIXEL_EMOTION_RECIPES[kind] ? kind : 'happy');
      ctrl.setExpr(resolved, holdSec);
    },
    getFaceParams() {
      return { ...composedFace };
    },
    getImpulse() {
      if (impulseTimer <= 0) return { pitch: 0, roll: 0, bounce: 0, weight: 0 };
      const p = 1 - impulseTimer / impulseDur;
      const w = Math.sin(p * Math.PI) * Math.exp(-p * 1.4);
      return {
        pitch: impulseData.pitch * w,
        roll: impulseData.roll * w,
        bounce: impulseData.bounce * w,
        weight: w,
      };
    },
    getState() {
      return {
        expr: resolveActiveLogical(),
        baseExpr,
        overrideExpr: overrideRem > 0 ? overrideExpr : '',
        blinking: blinkPhase >= 0,
        gazeX: smoothGazeX,
        gazeY: smoothGazeY,
        talking,
      };
    },
    _step(dt) {
      if (!humanGroup || !humanGroup.parent) {
        detachedAge += dt;
        if (detachedAge >= 8) {
          tex.dispose();
          mat.dispose();
          return false;
        }
        return true;
      }
      detachedAge = 0;

      if (impulseTimer > 0) impulseTimer = Math.max(0, impulseTimer - dt);
      if (talking) talkT += dt;
      if (overrideRem > 0) {
        overrideRem = Math.max(0, overrideRem - dt);
        if (overrideRem === 0) {
          overrideExpr = '';
          targetFace = getEmotionFaceParams(baseExpr);
        }
      }

      // 1) 60fps 器官参数平滑插值变形（任意情绪间丝滑过渡）
      const morphAlpha = 1 - Math.exp(-15.0 * dt);
      lerpFaceParams(curFace, targetFace, morphAlpha);

      // 2) 连续 2D 视线平滑追踪（眼球转动比转头更快）
      const gazeAlpha = 1 - Math.exp(-18.0 * dt);
      smoothGazeX += (targetGazeX - smoothGazeX) * gazeAlpha;
      smoothGazeY += (targetGazeY - smoothGazeY) * gazeAlpha;

      // 3) 渐进式自然眨眼（自动尊重闭眼/大笑/眨眼状态）
      const canBlink = !manualOverrides && (curFace.upperLidL < 0.80 || curFace.upperLidR < 0.80);
      if (blinkPhase >= 0) {
        blinkPhase += dt / blinkDur;
        if (blinkPhase >= 1) {
          blinkPhase = -1;
          if (doubleBlinkQueued) {
            doubleBlinkQueued = false;
            nextBlinkIn = 0.13;
          }
        }
      } else if (canBlink) {
        nextBlinkIn -= dt;
        if (nextBlinkIn <= 0) {
          blinkPhase = 0.01;
          if (!doubleBlinkQueued && Math.random() < 0.18) {
            doubleBlinkQueued = true;
            nextBlinkIn = 0.13;
          } else {
            nextBlinkIn = 2.5 + Math.random() * 3.0;
          }
        }
      }

      composeAndRender(false);
      return true;
    },
  };

  humanGroup.userData.exprCtrl = ctrl;
  activeCtrls.add(ctrl);
  return ctrl;
}

/**
 * 同步更新全场景体素小人参数化面部器官、渐进眨眼、2D 视线与说话口型。
 * 兼容旧签名 (dt) 与 character.js 主循环签名 (camera, dt, playerCtrl)。
 */
export function updateAllCampus3DEmotes(arg0 = 0.016, arg1 = undefined) {
  if (!activeCtrls.size) return;
  const rawDt = (typeof arg0 === 'number' && Number.isFinite(arg0))
    ? arg0
    : ((typeof arg1 === 'number' && Number.isFinite(arg1)) ? arg1 : 0.016);
  const safeDt = Math.min(0.1, Math.max(0.001, rawDt));
  for (const ctrl of activeCtrls) {
    if (!ctrl._step(safeDt)) {
      activeCtrls.delete(ctrl);
    }
  }
}
