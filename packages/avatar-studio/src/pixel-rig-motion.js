/**
 * Campus Open Suite 3D 像素小人 · 参数化骨骼运动、次级弹簧物理与情绪微动作引擎 (pixel-rig-motion.js)
 *
 * 设计目标（严守标准 1:2.6 像素体素比例与 y=0.000m 鞋底接地红线）：
 * 1. 告别机械木偶感：有机呼吸待机（呼吸驱动上半身与肩臂，鞋底 100% 锁地零悬浮）+ 非周期自然张望（眼神先动 → 头部跟随）
 * 2. 灵动步态与转向倾身：在精确脚底接地步态之上叠加重心侧移（weight shift）、头部抗扭稳像 + 可爱韵律微摆、转弯压弯（turn banking）
 * 3. 平滑姿态过渡：Critically-damped 跨状态过渡阻尼，彻底消除 站↔走↔跑↔跳↔动作 之间的 1 帧瞬移生硬感（360°翻滚自动旁路）
 * 4. 次级弹性物理（Secondary Spring Motion）：双马尾 / 高马尾 / 长发 / 百褶裙 / 围巾尾 / 白大褂摆 / 飘带 均按真实附着枢轴进行二阶阻尼弹簧摆动
 * 5. 情绪 × 微动作联动：6 套独立情绪动作（Wink / 害羞 / 得意 / 惊讶 / 爱心陶醉 / 困倦哈欠）+ 表情触发瞬时头部微脉冲
 */
import * as THREE from '../../../vendor/three/build/three.module.js';
import { getEmotionRecipe, PIXEL_EMOTION_RECIPES } from './pixel-face-rig.js';

const U_DEFAULT = 0.055;
const BASE_UPPER_Y = 11.6 * U_DEFAULT;

// 自动从 24 套像素情绪配方导出完整情绪动作元数据，同时保留 6 个快捷别名 100% 兼容！
export const PIXEL_FEELING_ACTIONS = [
  { id: 'wink_pose',      icon: '', label: '俏皮眨眼', en: 'Wink',       fr: 'Clin d’œil', loop: false, duration: 2.6, headYOffset: 0.03, key: '' },
  { id: 'shy_pose',       icon: '', label: '害羞扭捏', en: 'Shy',        fr: 'Timide',     loop: true,  duration: 0,   headYOffset: -0.02, key: '' },
  { id: 'proud_pose',     icon: '', label: '得意叉腰', en: 'Proud',      fr: 'Fier',       loop: true,  duration: 0,   headYOffset: 0.04, key: '' },
  { id: 'surprised_pose', icon: '', label: '吃惊后仰', en: 'Surprised',  fr: 'Surpris',    loop: false, duration: 1.9, headYOffset: 0.06, key: '' },
  { id: 'love_pose',      icon: '', label: '心动捧脸', en: 'In Love',    fr: 'Amoureux',   loop: true,  duration: 0,   headYOffset: 0.03, key: '' },
  { id: 'sleepy_yawn',    icon: '', label: '困倦哈欠', en: 'Yawn',       fr: 'Bâiller',    loop: false, duration: 3.1, headYOffset: 0.02, key: '' },
  ...Object.entries(PIXEL_EMOTION_RECIPES).map(([id, rec]) => ({
    id: `emotion:${id}`,
    icon: '',
    label: rec.label,
    en: id,
    fr: id,
    loop: true,
    duration: 0,
    headYOffset: 0.02,
    key: '',
  })),
];

// 简易无 GC 二阶阻尼弹簧单轴步进（k=刚度, d=阻尼）
function stepSpring(state, key, target, dt, k = 120, d = 14) {
  const vk = key + '_v';
  let x = state[key] || 0;
  let v = state[vk] || 0;
  const subDt = Math.min(0.033, dt);
  const acc = (target - x) * k - v * d;
  v += acc * subDt;
  x += v * subDt;
  state[key] = x;
  state[vk] = v;
  return x;
}

function getBaseUpperY(limbs) {
  return Number.isFinite(limbs?._baseUpperBodyY) ? limbs._baseUpperBodyY : BASE_UPPER_Y;
}

/**
 * 1) 有机呼吸待机（告别正弦节拍器 & 彻底修复鞋底上下漂浮）
 * - 鞋底 100% 紧贴 y = 0.000m（绝不上下抬移 bodyRoot.position.y）
 * - 呼吸通过 upperBody.position.y + 胸腔微仰 + 双臂轻柔放松微张表现
 * - 周期性非等长自然张望，并返回 gazeDir (-1|0|1) 让像素眼睛先于头部看向目标方向
 */
export function applyAliveIdlePose(limbs, t = 0, opts = null) {
  if (!limbs) return { gazeDir: 0 };
  const seed = Number.isFinite(opts?.seed) ? opts.seed : 0;
  const baseUpperY = getBaseUpperY(limbs);
  const ts = t + seed * 3.7;

  // 有机双频呼吸（吸气略快、呼气柔缓）
  const breathRaw = Math.sin(ts * 2.15) * 0.72 + Math.sin(ts * 4.30 - 0.6) * 0.18;
  const breath = breathRaw * 0.0085;

  // 缓慢自然的重心左右转移（非机械对称周期）
  const weightShift = Math.sin(ts * 0.58) * 0.026 + Math.sin(ts * 0.31 + 1.4) * 0.014;

  // 阶段式张望（停驻正面 → 看左 → 回中 → 歪头好奇 → 看右），避免钟摆来回摇
  const cyc = (ts * 0.145) % 1.0; // ~6.9s 一个自然生活节拍
  let lookTarget = 0;
  let tiltTarget = 0;
  let pitchTarget = 0;
  let gazeDir = 0;

  if (cyc > 0.18 && cyc < 0.36) {
    const u = Math.sin(((cyc - 0.18) / 0.18) * Math.PI);
    lookTarget = 0.24 * u;
    tiltTarget = 0.05 * u;
    gazeDir = u > 0.22 ? 1 : 0;
  } else if (cyc > 0.52 && cyc < 0.70) {
    const u = Math.sin(((cyc - 0.52) / 0.18) * Math.PI);
    lookTarget = -0.25 * u;
    tiltTarget = -0.055 * u;
    gazeDir = u > 0.22 ? -1 : 0;
  } else if (cyc > 0.80 && cyc < 0.93) {
    // 偶尔俏皮微歪头 + 轻抬头
    const u = Math.sin(((cyc - 0.80) / 0.13) * Math.PI);
    tiltTarget = 0.085 * u;
    pitchTarget = -0.045 * u;
  }

  // 鞋底严齐 y = 0.000m！呼吸与弹性感落在上半身与微松膝盖上
  limbs.bodyRoot.position.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);

  limbs.upperBody.position.y = baseUpperY + breath;
  limbs.upperBody.rotation.set(
    0.018 + breath * 1.6,
    lookTarget * 0.18,
    weightShift
  );

  limbs.headGroup.rotation.set(
    pitchTarget - breath * 1.1,
    lookTarget,
    tiltTarget - weightShift * 0.45
  );

  // 双臂自然微曲放松（告别僵尸直垂棍子感）
  const armSway = Math.sin(ts * 1.08 + 0.4) * 0.028;
  limbs.armL.rotation.set(0.03 + armSway, 0, -0.055 - breath * 1.5 - Math.max(0, weightShift) * 0.5);
  limbs.armR.rotation.set(0.03 - armSway, 0,  0.055 + breath * 1.5 + Math.max(0, -weightShift) * 0.5);
  limbs.forearmL.rotation.set(-0.11 - breath * 1.8, 0, 0.03);
  limbs.forearmR.rotation.set(-0.11 - breath * 1.8, 0, -0.03);

  // 双腿站稳贴地，随重心极轻微舒展
  limbs.legL.rotation.set(0, 0.02, -0.015);
  limbs.legR.rotation.set(0, -0.02, 0.015);
  limbs.shinL.rotation.set(0, 0, 0);
  limbs.shinR.rotation.set(0, 0, 0);

  return { gazeDir };
}

/**
 * 2) 在精确接地步态之上叠加自然重心节奏、头部稳像与转弯压弯
 */
export function enhanceStridePose(limbs, phase, amp = 0.78, isRunning = false, opts = null) {
  if (!limbs || amp <= 0.05) return;
  const k = Math.min(1, amp / 0.65);
  const turnLean = THREE.MathUtils.clamp(Number(opts?.turnLean) || 0, -0.35, 0.35);

  // 上半身：直线跑动保持干脆前倾零左右企鹅晃动，仅在真实转弯时柔和压弯
  const baseUpperY = getBaseUpperY(limbs);
  limbs.upperBody.position.y = baseUpperY;
  limbs.upperBody.rotation.z = turnLean * (isRunning ? 0.26 : 0.16) * k;

  // 头部：自然顺应躯干运动姿态（零后仰抬下巴/零左右晃头），仅轻微抵消躯干扭转与转弯先行看方向
  const torsoYaw = limbs.upperBody.rotation.y || 0;
  limbs.headGroup.rotation.set(
    isRunning ? -0.02 * k : 0,
    -torsoYaw * 0.32 - turnLean * 0.45 * k,
    turnLean * 0.12 * k
  );
}

/**
 * 3) 6 套情绪 × 微动作全身编排
 * @returns {boolean} 是否命中新情绪动作
 */
export function applyFeelingActionPose(limbs, actionId, t = 0, opts = null) {
  if (!limbs) return false;
  const act = String(actionId || '').trim().toLowerCase();
  const baseUpperY = getBaseUpperY(limbs);
  const sm = (v) => {
    const c = Math.max(0, Math.min(1, v));
    return c * c * (3 - 2 * c);
  };

  switch (act) {
    case 'wink_pose': {
      // 😉 俏皮眨眼比耶：轻快一跃 + 右手举到脸旁比剪刀手 + 左手叉腰 + 歪头俏皮摆动
      const dur = 2.6;
      const p = Math.min(1, t / dur);
      const env = sm(p / 0.16) * (1 - sm((p - 0.80) / 0.20));
      const pop = Math.sin(Math.min(1, t / 0.28) * Math.PI);
      const sway = Math.sin(t * 4.8);
      limbs.bodyRoot.position.set(0, pop * 0.055 * env, 0);
      limbs.upperBody.position.y = baseUpperY;
      limbs.upperBody.rotation.set(-0.04 * env, -0.14 * env, (0.09 + sway * 0.03) * env);
      limbs.headGroup.rotation.set(-0.06 * env, 0.16 * env, (0.19 + sway * 0.04) * env);
      // 右手俏皮举至脸侧（外展避开 1.20× Q版大头，保留干净剪影空隙）
      limbs.armR.rotation.set(-2.06 * env, -0.14 * env, (0.68 + sway * 0.06) * env);
      limbs.forearmR.rotation.set(-0.68 * env, 0, (-0.22 - sway * 0.06) * env);
      // 左手轻叉腰
      limbs.armL.rotation.set(0.18 * env, 0.22 * env, -0.44 * env);
      limbs.forearmL.rotation.set(-0.96 * env, 0, 0.56 * env);
      // 右脚俏皮轻点地微翘
      limbs.legL.rotation.set(-0.04 * env, 0.04 * env, -0.05 * env);
      limbs.legR.rotation.set(0.16 * env, -0.14 * env, 0.12 * env);
      limbs.shinR.rotation.set(0.32 * env, 0, 0);
      return true;
    }

    case 'shy_pose': {
      // 😳 害羞扭捏：微微含胸低头、双手放嘴前/胸前轻搓、左右小幅度害羞晃动、双脚内八轻点
      const sway = Math.sin(t * 3.2);
      const fidget = Math.sin(t * 8.4) * 0.06;
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.position.y = baseUpperY - 0.008;
      limbs.upperBody.rotation.set(0.12, sway * 0.16, sway * 0.075);
      limbs.headGroup.rotation.set(0.16, -sway * 0.12, 0.14 + sway * 0.08);
      limbs.armL.rotation.set(-1.18 + fidget, 0.32, 0.22);
      limbs.armR.rotation.set(-1.18 - fidget, -0.32, -0.22);
      limbs.forearmL.rotation.set(-0.88 - fidget, 0, 0.34);
      limbs.forearmR.rotation.set(-0.88 + fidget, 0, -0.34);
      limbs.legL.rotation.set(0, -0.16, -0.03);
      limbs.legR.rotation.set(0,  0.16,  0.03);
      limbs.shinL.rotation.set(0.06 + Math.max(0, sway) * 0.10, 0, 0);
      limbs.shinR.rotation.set(0.06 + Math.max(0, -sway) * 0.10, 0, 0);
      return true;
    }

    case 'proud_pose': {
      // 😎 得意叉腰：挺胸微仰头 + 双手叉腰 + 自信节奏轻晃点头
      const beat = Math.sin(t * 3.8);
      const nod = Math.max(0, Math.sin(t * 7.6)) * 0.07;
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.position.y = baseUpperY + 0.010 + Math.abs(beat) * 0.005;
      limbs.upperBody.rotation.set(-0.11, beat * 0.10, beat * 0.05);
      limbs.headGroup.rotation.set(-0.14 + nod, -beat * 0.08, -0.08 + beat * 0.04);
      // 双手自信叉腰（肘外展、小臂回扣腰际）
      limbs.armL.rotation.set(0.18, 0.18, -0.52);
      limbs.armR.rotation.set(0.18, -0.18, 0.52);
      limbs.forearmL.rotation.set(-1.05, 0, 0.68);
      limbs.forearmR.rotation.set(-1.05, 0, -0.68);
      // 自信略分腿站姿
      limbs.legL.rotation.set(-0.04, 0.12, -0.09);
      limbs.legR.rotation.set(0.04, -0.12, 0.09);
      return true;
    }

    case 'surprised_pose': {
      // 😲 吃惊后仰：爆发小跳 + 双臂张开护胸/惊举 + 惊颤回稳
      const dur = 1.9;
      const p = Math.min(1, t / dur);
      const shock = Math.sin(Math.min(1, p / 0.24) * Math.PI);
      const hold = sm(p / 0.10) * (1 - sm((p - 0.72) / 0.28));
      const shiver = Math.sin(t * 32.0) * 0.035 * Math.max(0, 1 - p * 1.4);
      limbs.bodyRoot.position.set(0, shock * 0.16, -shock * 0.06);
      limbs.upperBody.position.y = baseUpperY;
      limbs.upperBody.rotation.set(-0.22 * hold, shiver, shiver * 0.8);
      limbs.headGroup.rotation.set(-0.18 * hold, -shiver * 1.2, 0.08 * hold + shiver);
      limbs.armL.rotation.set(-1.58 * hold - shock * 0.55, 0, -0.56 * hold);
      limbs.armR.rotation.set(-1.58 * hold - shock * 0.55, 0,  0.56 * hold);
      limbs.forearmL.rotation.set(-0.64 * hold, 0, -0.18 * hold);
      limbs.forearmR.rotation.set(-0.64 * hold, 0,  0.18 * hold);
      limbs.legL.rotation.set(-0.20 * shock, 0.08 * hold, -0.10 * hold);
      limbs.legR.rotation.set(-0.20 * shock, -0.08 * hold, 0.10 * hold);
      limbs.shinL.rotation.set(0.42 * shock, 0, 0);
      limbs.shinR.rotation.set(0.42 * shock, 0, 0);
      return true;
    }

    case 'love_pose': {
      // 😍 心动捧脸：双手轻托双颊两侧 + 陶醉左右轻摆 + 梦幻轻踮脚
      const sway = Math.sin(t * 3.0);
      const beat = Math.abs(Math.sin(t * 3.0));
      limbs.bodyRoot.position.set(0, beat * 0.022, 0);
      limbs.upperBody.position.y = baseUpperY + beat * 0.005;
      limbs.upperBody.rotation.set(-0.04, sway * 0.12, sway * 0.11);
      limbs.headGroup.rotation.set(-0.06, -sway * 0.08, sway * 0.18);
      // 双手柔和轻托下颌两侧（完整露出双爱心眼与小猫嘴，零遮脸）
      limbs.armL.rotation.set(-1.16, 0.22, -0.44);
      limbs.armR.rotation.set(-1.16, -0.22, 0.44);
      limbs.forearmL.rotation.set(-0.88, 0, 0.36);
      limbs.forearmR.rotation.set(-0.88, 0, -0.36);
      limbs.legL.rotation.set(0, 0.04, -0.04);
      limbs.legR.rotation.set(0.08 * Math.max(0, sway), -0.08, 0.06);
      limbs.shinR.rotation.set(0.18 * Math.max(0, sway), 0, 0);
      return true;
    }

    case 'sleepy_yawn': {
      // 🥱 困倦哈欠：左手高举轻伸懒腰 + 右手掩嘴打大哈欠 + 缓慢舒气落下
      const dur = 3.1;
      const p = Math.min(1, t / dur);
      const env = sm(p / 0.22) * (1 - sm((p - 0.76) / 0.24));
      const peak = Math.sin(Math.max(0, Math.min(1, (p - 0.12) / 0.68)) * Math.PI);
      const sway = Math.sin(t * 2.2) * 0.05;
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.upperBody.position.y = baseUpperY + peak * 0.014;
      limbs.upperBody.rotation.set(-0.14 * peak, 0, sway * env);
      limbs.headGroup.rotation.set(-0.22 * peak + 0.10 * (1 - peak) * env, 0, (0.12 + sway) * env);
      // 左臂举高伸懒腰，右手轻掩下巴嘴角打哈欠（完整露出一双困倦眯眼）
      limbs.armL.rotation.set((-2.44 * peak - 0.38 * env), 0, (-0.42 * env));
      limbs.forearmL.rotation.set(-0.30 * env, 0, 0.14 * env);
      limbs.armR.rotation.set(-1.16 * env, -0.26 * env, 0.16 * env);
      limbs.forearmR.rotation.set(-0.98 * env, 0, -0.40 * env);
      return true;
    }

    default: {
      // 支持任意 24 套参数化情绪动作（'emotion:angry' / 'emotion:smug' / 'emotion:cry' 等）
      const emoId = act.startsWith('emotion:') ? act.slice(8) : act;
      if (PIXEL_EMOTION_RECIPES[emoId]) {
        return applyParametricEmotionPosture(limbs, emoId, t, opts?.faceParams || null);
      }
      return false;
    }
  }
}

/**
 * 3b) 参数化全身情绪合成器（一套语义骨骼引擎驱动全部 24 种情绪 + 实时面→身耦合！）
 * - 实时读取面部参数（pupilX/Y、mouthOpen、upperLid）：眼神朝哪看头就柔顺微跟，张大嘴时头自然微仰！
 */
export function applyParametricEmotionPosture(limbs, emotionId, t = 0, faceParams = null) {
  if (!limbs) return false;
  const rec = getEmotionRecipe(emotionId);
  const b = rec.body || { armMode: 'relaxed', spinePitch: 0, headPitch: 0, headRoll: 0, bounceHz: 2.2, bounceAmp: 0.008, swayAmp: 0.03 };
  const baseUpperY = getBaseUpperY(limbs);

  const w = Math.sin(t * (b.bounceHz || 3.0));
  const wSlow = Math.sin(t * Math.max(1.2, (b.bounceHz || 3.0) * 0.45));
  const hop = Math.max(0, w);

  // 面→身实时联动：眼球视线轻微引导头转向，张口轻微抬下巴
  const eyeFollowYaw = faceParams ? (Number(faceParams.pupilX) || 0) * 0.16 : 0;
  const eyeFollowPitch = faceParams ? (Number(faceParams.pupilY) || 0) * 0.10 - (Number(faceParams.mouthOpen) || 0) * 0.07 : 0;

  limbs.bodyRoot.position.set(0, hop * (b.bounceAmp || 0) * 1.4, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.upperBody.position.y = baseUpperY + w * Math.min(0.012, (b.bounceAmp || 0.008) * 0.6);
  limbs.upperBody.rotation.set(
    (b.spinePitch || 0) + w * 0.03,
    wSlow * (b.swayAmp || 0.03) * 1.2,
    wSlow * (b.swayAmp || 0.03)
  );
  limbs.headGroup.rotation.set(
    (b.headPitch || 0) + eyeFollowPitch + w * 0.035,
    eyeFollowYaw - wSlow * (b.swayAmp || 0.03) * 0.6,
    (b.headRoll || 0) + wSlow * (b.swayAmp || 0.03) * 0.8
  );

  // 默认平稳双腿
  limbs.legL.rotation.set(0, 0.03, -0.02);
  limbs.legR.rotation.set(0, -0.03, 0.02);
  limbs.shinL.rotation.set(0, 0, 0);
  limbs.shinR.rotation.set(0, 0, 0);

  // 按语义手臂模式驱动自然肢体语言（全部经过 1.20× 大头净空防遮脸校验！）
  switch (b.armMode) {
    case 'open_happy':
      limbs.armL.rotation.set(-0.42 + w * 0.14, 0, -0.34 - hop * 0.10);
      limbs.armR.rotation.set(-0.42 - w * 0.14, 0,  0.34 + hop * 0.10);
      limbs.forearmL.rotation.set(-0.55, 0, 0.10);
      limbs.forearmR.rotation.set(-0.55, 0, -0.10);
      break;
    case 'cheer':
      limbs.armL.rotation.set(-2.55 + w * 0.35, 0, -0.44);
      limbs.armR.rotation.set(-2.55 - w * 0.35, 0,  0.44);
      limbs.forearmL.rotation.set(-0.24, 0, 0.08);
      limbs.forearmR.rotation.set(-0.24, 0, -0.08);
      limbs.legL.rotation.set(-0.18 * hop, 0, -0.06 * hop);
      limbs.legR.rotation.set(-0.18 * hop, 0,  0.06 * hop);
      limbs.shinL.rotation.set(0.34 * hop, 0, 0);
      limbs.shinR.rotation.set(0.34 * hop, 0, 0);
      break;
    case 'belly_laugh':
      limbs.armL.rotation.set(-0.82 + w * 0.08, 0.28, 0.16);
      limbs.armR.rotation.set(-0.82 - w * 0.08, -0.28, -0.16);
      limbs.forearmL.rotation.set(-0.96, 0, 0.32);
      limbs.forearmR.rotation.set(-0.96, 0, -0.32);
      break;
    case 'wink_peace':
      limbs.armR.rotation.set(-2.06, -0.14, 0.68 + wSlow * 0.05);
      limbs.forearmR.rotation.set(-0.68, 0, -0.22);
      limbs.armL.rotation.set(0.18, 0.20, -0.44);
      limbs.forearmL.rotation.set(-0.96, 0, 0.56);
      limbs.legR.rotation.set(0.14, -0.12, 0.10);
      limbs.shinR.rotation.set(0.28, 0, 0);
      break;
    case 'cheek_cup':
      limbs.armL.rotation.set(-1.16, 0.22, -0.44);
      limbs.armR.rotation.set(-1.16, -0.22, 0.44);
      limbs.forearmL.rotation.set(-0.88, 0, 0.36);
      limbs.forearmR.rotation.set(-0.88, 0, -0.36);
      break;
    case 'sway_music':
      limbs.armL.rotation.set(-0.65 + wSlow * 0.35, 0, -0.38);
      limbs.armR.rotation.set(-0.65 - wSlow * 0.35, 0,  0.38);
      limbs.forearmL.rotation.set(-0.78 + w * 0.18, 0, 0.14);
      limbs.forearmR.rotation.set(-0.78 - w * 0.18, 0, -0.14);
      break;
    case 'shy_fidget':
      limbs.armL.rotation.set(-1.12 + w * 0.06, 0.32, 0.22);
      limbs.armR.rotation.set(-1.12 - w * 0.06, -0.32, -0.22);
      limbs.forearmL.rotation.set(-0.86, 0, 0.34);
      limbs.forearmR.rotation.set(-0.86, 0, -0.34);
      limbs.legL.rotation.set(0, -0.16, -0.02);
      limbs.legR.rotation.set(0,  0.16,  0.02);
      break;
    case 'hips_proud':
    case 'hips_stomp':
      limbs.armL.rotation.set(0.18, 0.18, -0.52);
      limbs.armR.rotation.set(0.18, -0.18, 0.52);
      limbs.forearmL.rotation.set(-1.05, 0, 0.68);
      limbs.forearmR.rotation.set(-1.05, 0, -0.68);
      if (b.armMode === 'hips_stomp') {
        limbs.legR.rotation.set(-0.22 * hop, 0, 0.05);
        limbs.shinR.rotation.set(0.38 * hop, 0, 0);
      }
      break;
    case 'one_hip':
      limbs.armL.rotation.set(0.18, 0.18, -0.50);
      limbs.forearmL.rotation.set(-1.04, 0, 0.66);
      limbs.armR.rotation.set(-0.25 + wSlow * 0.08, 0, 0.18);
      limbs.forearmR.rotation.set(-0.48, 0, -0.10);
      break;
    case 'fist_pump':
      limbs.armL.rotation.set(-1.35 + w * 0.22, 0.18, -0.36);
      limbs.armR.rotation.set(-1.68 - w * 0.28, -0.18, 0.42);
      limbs.forearmL.rotation.set(-1.05, 0, 0.20);
      limbs.forearmR.rotation.set(-0.92, 0, -0.18);
      limbs.legL.rotation.set(-0.08, 0.10, -0.09);
      limbs.legR.rotation.set(0.08, -0.10, 0.09);
      break;
    case 'curious_lean':
      limbs.armL.rotation.set(0.12, 0, -0.22);
      limbs.armR.rotation.set(0.12, 0,  0.22);
      limbs.forearmL.rotation.set(-0.35, 0, 0.16);
      limbs.forearmR.rotation.set(-0.35, 0, -0.16);
      break;
    case 'chin_think':
      limbs.armL.rotation.set(-0.68, 0.26, 0.14);
      limbs.forearmL.rotation.set(-0.92, 0, 0.44);
      limbs.armR.rotation.set(-1.14, -0.22, 0.22);
      limbs.forearmR.rotation.set(-1.06, 0, -0.38);
      break;
    case 'surprised_arms':
    case 'tremble_guard': {
      const shiv = b.armMode === 'tremble_guard' ? Math.sin(t * 34) * 0.06 : 0;
      limbs.armL.rotation.set(-1.54 + shiv, 0, -0.58);
      limbs.armR.rotation.set(-1.54 - shiv, 0,  0.58);
      limbs.forearmL.rotation.set(-0.62, 0, -0.12);
      limbs.forearmR.rotation.set(-0.62, 0,  0.12);
      break;
    }
    case 'scratch_head':
      limbs.armL.rotation.set(0.06, 0, -0.12);
      limbs.forearmL.rotation.set(-0.22, 0, 0.06);
      limbs.armR.rotation.set(-2.15 + w * 0.10, -0.12, 0.64);
      limbs.forearmR.rotation.set(-0.92 - w * 0.14, 0, -0.28);
      break;
    case 'pout_fold':
      limbs.armL.rotation.set(-0.78, 0.34, 0.18);
      limbs.armR.rotation.set(-0.78, -0.34, -0.18);
      limbs.forearmL.rotation.set(-1.02, 0, 0.54);
      limbs.forearmR.rotation.set(-1.02, 0, -0.54);
      break;
    case 'droop_sad':
    case 'droop_sway':
      limbs.armL.rotation.set(0.18 + wSlow * 0.06, 0, -0.06);
      limbs.armR.rotation.set(0.18 - wSlow * 0.06, 0,  0.06);
      limbs.forearmL.rotation.set(-0.16, 0, 0.06);
      limbs.forearmR.rotation.set(-0.16, 0, -0.06);
      break;
    case 'wipe_tears':
      limbs.armL.rotation.set(-1.14 + w * 0.10, 0.24, -0.34);
      limbs.armR.rotation.set(-1.14 - w * 0.10, -0.24, 0.34);
      limbs.forearmL.rotation.set(-0.94, 0, 0.36);
      limbs.forearmR.rotation.set(-0.94, 0, -0.36);
      break;
    case 'yawn_stretch':
      limbs.armL.rotation.set(-2.35, 0, -0.42);
      limbs.forearmL.rotation.set(-0.30, 0, 0.14);
      limbs.armR.rotation.set(-1.16, -0.26, 0.16);
      limbs.forearmR.rotation.set(-0.98, 0, -0.40);
      break;
    case 'dizzy_sway':
      limbs.armL.rotation.set(-0.48 + wSlow * 0.32, 0, -0.56);
      limbs.armR.rotation.set(-0.48 - wSlow * 0.32, 0,  0.56);
      limbs.forearmL.rotation.set(-0.42, 0, 0.10);
      limbs.forearmR.rotation.set(-0.42, 0, -0.10);
      break;
    default:
      limbs.armL.rotation.set(0.04, 0, -0.06);
      limbs.armR.rotation.set(0.04, 0,  0.06);
      limbs.forearmL.rotation.set(-0.12, 0, 0.03);
      limbs.forearmR.rotation.set(-0.12, 0, -0.03);
      break;
  }
  return true;
}

/**
 * 4) 情绪触发瞬时的头部/躯干微脉冲叠加（切换表情那一刻小人立刻有生动的“点头/歪头/一惊”反馈）
 */
export function applyExprImpulseOverlay(limbs, exprCtrl, opts = null) {
  if (!limbs || !exprCtrl || typeof exprCtrl.getImpulse !== 'function') return;
  const imp = exprCtrl.getImpulse();
  if (!imp || imp.weight <= 0.004) return;
  if (limbs.headGroup) {
    limbs.headGroup.rotation.x += imp.pitch;
    limbs.headGroup.rotation.z += imp.roll;
  }
  if (limbs.upperBody && !opts?.lockUpper) {
    limbs.upperBody.position.y += imp.bounce * 0.55;
    limbs.upperBody.rotation.x += imp.pitch * 0.30;
    limbs.upperBody.rotation.z += imp.roll * 0.25;
  }
}

/**
 * 5) 丝滑姿态跨状态过渡阻尼（消除 站↔走↔跑↔动作 之间的 1 帧瞬移生硬感）
 * - 360° 空中前滚翻 / 冰面花滑旋转 / 首次初始化自动直通旁路，避免角速度插值滞后
 */
export function smoothRigPoseTransition(limbs, dt = 0.016, opts = null) {
  if (!limbs) return;
  const safeDt = Math.min(0.08, Math.max(0.001, Number(dt) || 0.016));
  const rate = Number.isFinite(opts?.rate) ? opts.rate : 16.0;
  const bypass = Boolean(opts?.bypass);

  let prev = limbs._poseSmoothState;
  const targets = [
    limbs.bodyRoot, limbs.upperBody, limbs.headGroup,
    limbs.armL, limbs.armR, limbs.forearmL, limbs.forearmR,
    limbs.legL, limbs.legR, limbs.shinL, limbs.shinR,
  ];

  const wrapAngleDelta = (d) => {
    let x = d % (Math.PI * 2);
    if (x > Math.PI) x -= Math.PI * 2;
    else if (x < -Math.PI) x += Math.PI * 2;
    return x;
  };
  const wrapAngle = (a) => wrapAngleDelta(a);

  if (!prev || bypass || prev.len !== targets.length) {
    prev = {
      len: targets.length,
      rx: new Float32Array(targets.length),
      ry: new Float32Array(targets.length),
      rz: new Float32Array(targets.length),
      bx: limbs.bodyRoot?.position.x || 0,
      by: limbs.bodyRoot?.position.y || 0,
      bz: limbs.bodyRoot?.position.z || 0,
      uy: limbs.upperBody?.position.y ?? getBaseUpperY(limbs),
    };
    for (let i = 0; i < targets.length; i++) {
      const o = targets[i];
      if (!o) continue;
      // 归一化至 [-π, π]，彻底消除 360° 空中前滚翻/花滑转体结束后 2π→0 反向猛甩鬼畜！
      prev.rx[i] = i === 0 ? wrapAngle(o.rotation.x) : o.rotation.x;
      prev.ry[i] = i === 0 ? wrapAngle(o.rotation.y) : o.rotation.y;
      prev.rz[i] = i === 0 ? wrapAngle(o.rotation.z) : o.rotation.z;
    }
    limbs._poseSmoothState = prev;
    return;
  }

  const alpha = 1 - Math.exp(-rate * safeDt);
  const fastAlpha = 1 - Math.exp(-(rate * 1.45) * safeDt);

  if (limbs.bodyRoot) {
    prev.bx += (limbs.bodyRoot.position.x - prev.bx) * fastAlpha;
    prev.by += (limbs.bodyRoot.position.y - prev.by) * fastAlpha;
    prev.bz += (limbs.bodyRoot.position.z - prev.bz) * fastAlpha;
    limbs.bodyRoot.position.set(prev.bx, prev.by, prev.bz);
  }
  if (limbs.upperBody) {
    prev.uy += (limbs.upperBody.position.y - prev.uy) * fastAlpha;
    limbs.upperBody.position.y = prev.uy;
  }

  for (let i = 0; i < targets.length; i++) {
    const o = targets[i];
    if (!o) continue;
    // 身体大轴（如躺平 -PI/2 或突然翻身）用更快收敛防半途穿地，并走最短角差 [-π, π] 杜绝 355°→0° 反向抽搐
    const a = (i === 0) ? fastAlpha : alpha;
    prev.rx[i] += (i === 0 ? wrapAngleDelta(o.rotation.x - prev.rx[i]) : (o.rotation.x - prev.rx[i])) * a;
    prev.ry[i] += (i === 0 ? wrapAngleDelta(o.rotation.y - prev.ry[i]) : (o.rotation.y - prev.ry[i])) * a;
    prev.rz[i] += (i === 0 ? wrapAngleDelta(o.rotation.z - prev.rz[i]) : (o.rotation.z - prev.rz[i])) * a;
    o.rotation.set(prev.rx[i], prev.ry[i], prev.rz[i]);
  }
}

/**
 * 6) 次级骨骼弹性物理（双马尾 / 高马尾 / 长发 / 百褶裙 / 围巾尾 / 白大褂摆 / 热血飘带）
 * - 完全基于物理速度、转向角速度、跳跃垂速、步频起伏与微风，零穿模限幅
 */
export function updateRigSecondaryMotion(limbs, dt = 0.016, ctx = null) {
  if (!limbs) return;
  const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
  const st = limbs._springState || (limbs._springState = { prevRootY: 0, t: 0 });
  st.t += safeDt;

  const speed = Math.max(0, Number(ctx?.speed) || 0);
  const yawVel = THREE.MathUtils.clamp(Number(ctx?.yawVel) || 0, -8, 8);
  const velY = THREE.MathUtils.clamp(Number(ctx?.velY) || 0, -14, 14);
  const rootY = limbs.bodyRoot ? limbs.bodyRoot.position.y : 0;
  const localVy = THREE.MathUtils.clamp((rootY - st.prevRootY) / safeDt, -5, 5);
  st.prevRootY = rootY;

  const totalVy = velY * 0.25 + localVy * 1.1;
  const spdNorm = Math.min(1.3, speed / 5.5);
  const breeze = Math.sin(st.t * 2.1) * 0.035 + Math.sin(st.t * 3.7 + 1.2) * 0.018;
  const headRoll = limbs.headGroup ? limbs.headGroup.rotation.z : 0;
  const headPitch = limbs.headGroup ? limbs.headGroup.rotation.x : 0;
  const legSpread = limbs.legL && limbs.legR ? Math.abs(limbs.legL.rotation.x - limbs.legR.rotation.x) : 0;

  // ① 双马尾（原版 + DIY 2D→3D 双马尾共用二阶弹簧：发圈处自然垂摆 + 跑步后飘 + 跳跃外扬 + 转弯离心摆动）
  if (limbs.pigtailPivotL || limbs.pigtailPivotR || limbs.diyPigtailPivotL || limbs.diyPigtailPivotR) {
    const backTarget = THREE.MathUtils.clamp(spdNorm * 0.36 - totalVy * 0.08 + Math.max(0, -headPitch) * 0.35 + breeze, -0.18, 0.62);
    const outBase = THREE.MathUtils.clamp(0.04 + spdNorm * 0.14 + Math.max(0, -totalVy) * 0.12 + Math.abs(yawVel) * 0.04, 0.0, 0.48);
    const whip = THREE.MathUtils.clamp(yawVel * 0.085 - headRoll * 0.65, -0.35, 0.35);

    const pLx = stepSpring(st, 'pigLx', backTarget, safeDt, 115, 12.5);
    const pLz = stepSpring(st, 'pigLz', -outBase + whip - breeze * 0.6, safeDt, 105, 11.5);
    const pRx = stepSpring(st, 'pigRx', backTarget, safeDt, 115, 12.5);
    const pRz = stepSpring(st, 'pigRz',  outBase + whip + breeze * 0.6, safeDt, 105, 11.5);

    if (limbs.pigtailPivotL) limbs.pigtailPivotL.rotation.set(pLx, 0, pLz);
    if (limbs.pigtailPivotR) limbs.pigtailPivotR.rotation.set(pRx, 0, pRz);
    if (limbs.diyPigtailPivotL) limbs.diyPigtailPivotL.rotation.set(pLx, 0, pLz);
    if (limbs.diyPigtailPivotR) limbs.diyPigtailPivotR.rotation.set(pRx, 0, pRz);
  }

  // ② 高马尾（原版 + DIY 2D→3D 高马尾共用灵动后扬 + 转向甩尾 + 跳舞弹跳感）
  if (limbs.ponytailPivot || limbs.diyPonytailPivot) {
    const ponyX = THREE.MathUtils.clamp(spdNorm * 0.44 - totalVy * 0.11 + Math.max(0, -headPitch) * 0.3 + breeze * 1.1, -0.16, 0.72);
    const ponyZ = THREE.MathUtils.clamp(yawVel * 0.11 - headRoll * 0.75 + breeze * 0.8, -0.44, 0.44);
    const rx = stepSpring(st, 'ponyX', ponyX, safeDt, 108, 11.0);
    const rz = stepSpring(st, 'ponyZ', ponyZ, safeDt, 98, 10.5);
    if (limbs.ponytailPivot) limbs.ponytailPivot.rotation.set(rx, 0, rz);
    if (limbs.diyPonytailPivot) limbs.diyPonytailPivot.rotation.set(rx, 0, rz);
  }

  // ③ 披肩长发：紧贴后脑与肩背自然垂落（跑动时不整块僵硬翻起，避免后脑裂出木板缝；马尾/双马尾仍保持活泼弹簧摆动！）
  if (limbs.longBackPivot) {
    limbs.longBackPivot.rotation.set(0, 0, 0);
  }
  if (limbs.diyLongBackPivot) {
    limbs.diyLongBackPivot.rotation.set(0, 0, 0);
  }

  // 解析法：给定大腿相对骨盆的摆角 legAng 与裙片/大衣铰链位置 (hy, hz)，计算严格不穿模所需的最小外掀角！
  const solvePanelClearance = (legAng, hy, hz, isBack) => {
    // 大腿厚 3.2U（半厚 1.60U），沿大腿长度抽样 3 处接触点求最大外顶角，再加 0.28U 面板厚度余量
    let req = 0;
    const margin = 0.28;
    for (const s of [1.6, 2.9, 4.3]) {
      if (!isBack) {
        if (legAng >= -0.02) continue;
        // 前表面点 (0, -s, +1.60) 绕 X 旋转 legAng(<0) 后的坐标
        const yT = -s * Math.cos(legAng) - 1.60 * Math.sin(legAng);
        const zT = -s * Math.sin(legAng) + 1.60 * Math.cos(legAng);
        const dz = zT - hz + margin;
        if (dz > 0) {
          const ang = Math.atan2(dz, Math.max(0.28, hy - yT));
          if (ang > req) req = ang;
        }
      } else {
        if (legAng <= 0.02) continue;
        // 后表面点 (0, -s, -1.60) 绕 X 旋转 legAng(>0) 后的坐标
        const yT = -s * Math.cos(legAng) + 1.60 * Math.sin(legAng);
        const zT = -s * Math.sin(legAng) - 1.60 * Math.cos(legAng);
        const dz = (-zT) - hz + margin;
        if (dz > 0) {
          const ang = Math.atan2(dz, Math.max(0.28, hy - yT));
          if (ang > req) req = ang;
        }
      }
    }
    return Math.min(1.42, req);
  };

  const upperPitch = limbs.upperBody ? limbs.upperBody.rotation.x : 0;
  const legLx = limbs.legL ? limbs.legL.rotation.x : 0;
  const legRx = limbs.legR ? limbs.legR.rotation.x : 0;

  // ④ 学院百褶裙摆（360° 无缝连续柔性形变百褶裙 × 双腿解析防穿模！奔跑自然撑成一整片流畅 A 字裙摆，零裂口、零穿模！）
  if (limbs.skirtPivot) {
    const clothMeta = limbs.skirtClothMesh?.geometry?.userData?.skirtCloth;
    if (clothMeta) {
      const waistComp = -upperPitch * 0.78;
      const skRoll = THREE.MathUtils.clamp(yawVel * 0.04 + (limbs.upperBody ? -limbs.upperBody.rotation.z * 0.35 : 0), -0.14, 0.14);
      const rz = stepSpring(st, 'skZ', skRoll, safeDt, 140, 16.0);
      limbs.skirtPivot.rotation.set(waistComp, 0, rz);
      limbs.skirtPivot.scale.set(1, 1, 1);

      const skWorldPitch = upperPitch + waistComp;
      const relL = legLx - skWorldPitch;
      const relR = legRx - skWorldPitch;

      const minFL = solvePanelClearance(relL, 0.95, 2.24, false);
      const minFR = solvePanelClearance(relR, 0.95, 2.24, false);
      const minBL = solvePanelClearance(relL, 0.95, 2.24, true);
      const minBR = solvePanelClearance(relR, 0.95, 2.24, true);
      const windLift = Math.max(0, -totalVy) * 0.05 + Math.abs(breeze) * 0.32;

      const spFL = Math.max(minFL, stepSpring(st, 'skFL', minFL + windLift * 0.35, safeDt, 185, 17.5));
      const spFR = Math.max(minFR, stepSpring(st, 'skFR', minFR + windLift * 0.35, safeDt, 185, 17.5));
      const spBL = Math.max(minBL, stepSpring(st, 'skBL', minBL + spdNorm * 0.08 + windLift * 0.7, safeDt, 170, 16.5));
      const spBR = Math.max(minBR, stepSpring(st, 'skBR', minBR + spdNorm * 0.08 + windLift * 0.7, safeDt, 170, 16.5));

      const {
        U: uS, C_LEN, R_LEN, N_ROWS, outerCount, hemStart,
        Y_TOP, THICK, restMeta, restNormXZ, ringXN, ringZN,
      } = clothMeta;
      const posAttr = limbs.skirtClothMesh.geometry.attributes.position;
      const arr = posAttr.array;

      const maxF = Math.max(spFL, spFR);
      const maxB = Math.max(spBL, spBR);
      const totalSpread = maxF + maxB;

      const cL = Math.cos(relL), sL = Math.sin(relL);
      const cR = Math.cos(relR), sR = Math.sin(relR);
      const hipLX = -1.62 * uS, hipRX = 1.62 * uS;
      const padX = 1.82 * uS, padZ = 1.94 * uS;

      const pushOutThigh = (px, py, pz, hipX, cA, sA, xN, zN) => {
        const lx = px - hipX;
        const ly = py * cA + pz * sA;
        const lz = -py * sA + pz * cA;
        if (Math.abs(lx) < padX && Math.abs(lz) < padZ && ly < 0.25 * uS && ly > -5.9 * uS) {
          let nlx = lx, nlz = lz;
          const penX = padX - Math.abs(lx);
          const penZ = padZ - Math.abs(lz);
          if (Math.abs(xN) > 0.72 && Math.abs(zN) < 0.45 && penX < penZ * 1.15) {
            nlx = (xN >= 0 ? 1 : -1) * padX;
          } else {
            const dirZ = Math.abs(zN) > 0.08 ? Math.sign(zN) : (lz >= 0 ? 1 : -1);
            nlz = dirZ * padZ;
          }
          return [
            hipX + nlx,
            ly * cA - nlz * sA,
            ly * sA + nlz * cA,
          ];
        }
        return [px, py, pz];
      };

      for (let r = 0; r < R_LEN; r++) {
        for (let c = 0; c < C_LEN; c++) {
          const oi = r * C_LEN + c;
          const m6 = oi * 6;
          const bxW = restMeta[m6], bzW = restMeta[m6 + 1];
          const bx = restMeta[m6 + 2], by = restMeta[m6 + 3], bz = restMeta[m6 + 4];
          const vf = restMeta[m6 + 5];

          let px = bx, py = by, pz = bz;
          if (r > 0 && (totalSpread > 0.005 || Math.abs(relL) > 0.02 || Math.abs(relR) > 0.02)) {
            const xN = ringXN[c];
            const zN = ringZN[c];
            const wL = 0.5 - 0.5 * xN;
            const wR = 1 - wL;
            const angF = -(wL * Math.max(spFL, spFR * 0.62) + wR * Math.max(spFR, spFL * 0.62));
            const angB =  (wL * Math.max(spBL, spBR * 0.62) + wR * Math.max(spBR, spBL * 0.62));
            const uF = 0.5 + 0.5 * zN;
            const theta = uF * angF + (1 - uF) * angB;
            const sHang = Y_TOP - by;
            const dzFlare = bz - bzW;

            const sideFactor = 1 - zN * zN;
            const avgEndAng = 0.5 * (Math.abs(angF) + Math.abs(angB));
            const sideStretchLift = sideFactor * (1 - Math.cos(avgEndAng)) * 0.68 * sHang;

            py = Y_TOP - sHang * Math.cos(theta) + sideStretchLift;
            pz = bzW + dzFlare - sHang * Math.sin(theta);
            px = bx * (1 + totalSpread * 0.055 * vf);

            [px, py, pz] = pushOutThigh(px, py, pz, hipLX, cL, sL, xN, zN);
            [px, py, pz] = pushOutThigh(px, py, pz, hipRX, cR, sR, xN, zN);
          }

          arr[oi * 3] = px; arr[oi * 3 + 1] = py; arr[oi * 3 + 2] = pz;
          const ii = outerCount + oi;
          arr[ii * 3] = px - restNormXZ[c * 2] * THICK;
          arr[ii * 3 + 1] = py;
          arr[ii * 3 + 2] = pz - restNormXZ[c * 2 + 1] * THICK;
        }
      }
      for (let c = 0; c < C_LEN; c++) {
        const oIdx = N_ROWS * C_LEN + c;
        const iIdx = outerCount + oIdx;
        const ho = hemStart + c;
        const hi = hemStart + C_LEN + c;
        arr[ho * 3] = arr[oIdx * 3]; arr[ho * 3 + 1] = arr[oIdx * 3 + 1]; arr[ho * 3 + 2] = arr[oIdx * 3 + 2];
        arr[hi * 3] = arr[iIdx * 3]; arr[hi * 3 + 1] = arr[iIdx * 3 + 1]; arr[hi * 3 + 2] = arr[iIdx * 3 + 2];
      }
      posAttr.needsUpdate = true;
      limbs.skirtClothMesh.geometry.computeVertexNormals();
    } else if (limbs.skirtFrontPivot && limbs.skirtBackPivot) {
      const waistComp = -upperPitch * 0.78;
      const skRoll = THREE.MathUtils.clamp(yawVel * 0.04 + (limbs.upperBody ? -limbs.upperBody.rotation.z * 0.35 : 0), -0.14, 0.14);
      const rz = stepSpring(st, 'skZ', skRoll, safeDt, 140, 16.0);
      limbs.skirtPivot.rotation.set(waistComp, 0, rz);
      limbs.skirtPivot.scale.set(1, 1, 1);

      const skWorldPitch = upperPitch + waistComp;
      const relL = legLx - skWorldPitch;
      const relR = legRx - skWorldPitch;
      const frontLeg = Math.min(0, relL, relR);
      const backLeg = Math.max(0, relL, relR);
      const minFront = solvePanelClearance(frontLeg, 0.95, 2.04, false);
      const minBack  = solvePanelClearance(backLeg,  0.95, 2.04, true);
      const windLift = Math.max(0, -totalVy) * 0.06 + Math.abs(breeze) * 0.4;
      const spF = stepSpring(st, 'skPF', -(minFront + windLift * 0.45), safeDt, 180, 17.5);
      const spB = stepSpring(st, 'skPB',   minBack  + spdNorm * 0.10 + windLift, safeDt, 165, 16.5);
      limbs.skirtFrontPivot.rotation.set(Math.min(spF, -minFront), 0, 0);
      limbs.skirtBackPivot.rotation.set(Math.max(spB, minBack), 0, 0);
    } else {
      const skPitch = THREE.MathUtils.clamp(-legSpread * 0.045 + Math.max(0, totalVy) * 0.025, -0.10, 0.08);
      const skRoll = THREE.MathUtils.clamp(yawVel * 0.045 + (limbs.upperBody ? -limbs.upperBody.rotation.z * 0.4 : 0), -0.16, 0.16);
      const flare = THREE.MathUtils.clamp(1.0 + legSpread * 0.26 + Math.max(0, -totalVy) * 0.04, 1.0, 1.38);
      const rx = stepSpring(st, 'skX', skPitch, safeDt, 150, 17.0);
      const rz = stepSpring(st, 'skZ', skRoll, safeDt, 135, 15.0);
      const sf = stepSpring(st, 'skF', flare - 1.0, safeDt, 150, 17.0);
      limbs.skirtPivot.rotation.set(rx, 0, rz);
      limbs.skirtPivot.scale.set(1.0 + sf * 0.22, 1.0, 1.0 + sf);
    }
  }

  // ⑤ 暖意围巾前垂尾（随微风、跑步、跳跃飘动，限幅绝不向后穿进胸口！）
  if (limbs.scarfTailPivot) {
    const scX = THREE.MathUtils.clamp(-0.04 - spdNorm * 0.22 - Math.max(0, -totalVy) * 0.09 - Math.abs(breeze) * 1.1, -0.45, 0.03);
    const scZ = THREE.MathUtils.clamp(yawVel * 0.07 + breeze * 1.6, -0.26, 0.26);
    const rx = stepSpring(st, 'scX', scX, safeDt, 110, 11.5);
    const rz = stepSpring(st, 'scZ', scZ, safeDt, 95, 10.0);
    limbs.scarfTailPivot.rotation.set(Math.min(0.03, rx), 0, rz);
  }

  // ⑥ 科研白大衣 / 长外套三片开衩下摆（左右摆贴腿随动、后摆硬锁不穿后腿！）
  if (limbs.coatBackPivot || limbs.coatSideLPivot || limbs.coatSideRPivot) {
    const relL = legLx - upperPitch;
    const relR = legRx - upperPitch;
    const backLeg = Math.max(0, relL, relR);
    const minCoatBack = solvePanelClearance(backLeg, 0.95, 1.80, true);
    if (limbs.coatBackPivot) {
      const ctTarget = Math.max(minCoatBack, 0.02 + spdNorm * 0.22 + Math.max(0, -totalVy) * 0.08);
      const rx = stepSpring(st, 'ctX', ctTarget, safeDt, 150, 15.5);
      limbs.coatBackPivot.rotation.set(Math.max(minCoatBack, rx), 0, 0);
    }
    if (limbs.coatSideLPivot) {
      const cLx = stepSpring(st, 'ctLx', relL, safeDt, 185, 17.5);
      const cLz = stepSpring(st, 'ctLz', -(0.04 + Math.abs(relL) * 0.10), safeDt, 160, 16.0);
      limbs.coatSideLPivot.rotation.set(relL * 0.72 + cLx * 0.28, 0, cLz);
    }
    if (limbs.coatSideRPivot) {
      const cRx = stepSpring(st, 'ctRx', relR, safeDt, 185, 17.5);
      const cRz = stepSpring(st, 'ctRz',   0.04 + Math.abs(relR) * 0.10, safeDt, 160, 16.0);
      limbs.coatSideRPivot.rotation.set(relR * 0.72 + cRx * 0.28, 0, cRz);
    }
  }

  // ⑦ 热血额带双飘带（统一弹簧风感）
  if (limbs.bandTailL && limbs.bandTailR) {
    const fl = Math.sin(st.t * (4.2 + spdNorm * 7.0)) * (0.09 + spdNorm * 0.28);
    const baseB = -0.18 + spdNorm * 0.22 - totalVy * 0.06;
    const bLx = stepSpring(st, 'bLx', baseB + fl, safeDt, 135, 12.0);
    const bRx = stepSpring(st, 'bRx', baseB - 0.08 - fl, safeDt, 135, 12.0);
    limbs.bandTailL.rotation.set(bLx, -0.22 + yawVel * 0.05, 0);
    limbs.bandTailR.rotation.set(bRx,  0.22 + yawVel * 0.05, 0);
  }
}

export function resetSecondaryRigPose(limbs) {
  if (!limbs) return;
  limbs._springState = null;
  limbs._poseSmoothState = null;
  if (limbs.upperBody) limbs.upperBody.position.y = getBaseUpperY(limbs);
  for (const k of [
    'pigtailPivotL', 'pigtailPivotR', 'ponytailPivot', 'longBackPivot',
    'diyPigtailPivotL', 'diyPigtailPivotR', 'diyPonytailPivot', 'diyLongBackPivot',
    'skirtPivot', 'skirtFrontPivot', 'skirtBackPivot', 'skirtSideLPivot', 'skirtSideRPivot',
    'scarfTailPivot', 'coatBackPivot', 'coatSideLPivot', 'coatSideRPivot',
  ]) {
    const p = limbs[k];
    if (!p) continue;
    p.rotation.set(0, 0, 0);
    p.scale.set(1, 1, 1);
  }
  const clothMeta = limbs.skirtClothMesh?.geometry?.userData?.skirtCloth;
  if (clothMeta) {
    const { C_LEN, R_LEN, N_ROWS, outerCount, hemStart, THICK, restMeta, restNormXZ } = clothMeta;
    const posAttr = limbs.skirtClothMesh.geometry.attributes.position;
    const arr = posAttr.array;
    for (let r = 0; r < R_LEN; r++) {
      for (let c = 0; c < C_LEN; c++) {
        const oi = r * C_LEN + c;
        const m6 = oi * 6;
        const bx = restMeta[m6 + 2], by = restMeta[m6 + 3], bz = restMeta[m6 + 4];
        arr[oi * 3] = bx; arr[oi * 3 + 1] = by; arr[oi * 3 + 2] = bz;
        const ii = outerCount + oi;
        arr[ii * 3] = bx - restNormXZ[c * 2] * THICK;
        arr[ii * 3 + 1] = by;
        arr[ii * 3 + 2] = bz - restNormXZ[c * 2 + 1] * THICK;
      }
    }
    for (let c = 0; c < C_LEN; c++) {
      const oIdx = N_ROWS * C_LEN + c;
      const iIdx = outerCount + oIdx;
      const ho = hemStart + c;
      const hi = hemStart + C_LEN + c;
      arr[ho * 3] = arr[oIdx * 3]; arr[ho * 3 + 1] = arr[oIdx * 3 + 1]; arr[ho * 3 + 2] = arr[oIdx * 3 + 2];
      arr[hi * 3] = arr[iIdx * 3]; arr[hi * 3 + 1] = arr[iIdx * 3 + 1]; arr[hi * 3 + 2] = arr[iIdx * 3 + 2];
    }
    posAttr.needsUpdate = true;
    limbs.skirtClothMesh.geometry.computeVertexNormals();
  }
}

/**
 * 7) 参数化体型调节（BodyDNA：身高 / 胖瘦宽厚 / 头身比例 / 腿长占比）
 * - 默认 (1.00, 1.00, 1.00, 1.00) 严格 100.00% 等同原版 1.63m 像素小人，一毫米不变；
 * - 头部自动反向抵消身体胖瘦与高低缩放，绝不出现压扁/拉长的椭球畸变头；
 * - 双腿与髋点同步换算，所有身高与腿长占比下鞋底均严格锁定世界 y = 0.000m 零浮空！
 */
export function createDefaultBodyDNA() {
  return {
    height: 1.0,      // 0.84..1.16 整体身高（1.00 = 原版 ~1.63m）
    build: 1.0,       // 0.82..1.22 胖瘦/骨架宽厚（1.00 = 原比例）
    headScale: 1.0,   // 0.88..1.14 头身比例微调（1.00 = 原 1.20× 可爱头身比）
    legRatio: 1.0,    // 0.88..1.14 腿长占比（1.00 = 原 11.6u 腿长）
  };
}

export const BODY_DNA_PRESETS = {
  standard: {
    label: '标准原版',
    dna: { height: 1.0, build: 1.0, headScale: 1.0, legRatio: 1.0 },
  },
  petite_chibi: {
    label: '娇小萌娃',
    dna: { height: 0.87, build: 0.94, headScale: 1.08, legRatio: 0.92 },
  },
  tall_slender: {
    label: '高挑模特',
    dna: { height: 1.13, build: 0.88, headScale: 0.93, legRatio: 1.10 },
  },
  athletic_broad: {
    label: '运动健壮',
    dna: { height: 1.08, build: 1.16, headScale: 0.95, legRatio: 1.03 },
  },
  plump_cute: {
    label: '圆润可爱',
    dna: { height: 0.94, build: 1.18, headScale: 1.04, legRatio: 0.94 },
  },
  lanky_senior: {
    label: '清瘦学长',
    dna: { height: 1.12, build: 0.84, headScale: 0.94, legRatio: 1.06 },
  },
};

export function normalizeBodyDNA(raw) {
  const def = createDefaultBodyDNA();
  if (!raw || typeof raw !== 'object') return def;
  return {
    height: THREE.MathUtils.clamp(Number(raw.height) || 1.0, 0.84, 1.16),
    build: THREE.MathUtils.clamp(Number(raw.build) || 1.0, 0.82, 1.22),
    headScale: THREE.MathUtils.clamp(Number(raw.headScale) || 1.0, 0.88, 1.14),
    legRatio: THREE.MathUtils.clamp(Number(raw.legRatio) || 1.0, 0.88, 1.14),
  };
}

export function applyBodyDNA(humanOrLimbs, rawDna) {
  const limbs = humanOrLimbs?.userData?.limbs || humanOrLimbs;
  if (!limbs || !limbs.bodyRoot || !limbs.upperBody || !limbs.headGroup) return normalizeBodyDNA(rawDna);
  const b = normalizeBodyDNA(rawDna);
  const U = 0.055;

  // ① 双腿比例与髋点联动（保证 bodyRoot 局部坐标系鞋底永远 = 0.000m！）
  const hipY = 11.6 * U * b.legRatio;
  limbs._baseUpperBodyY = hipY;
  limbs._bodyDNA = b;
  if (limbs.legL) { limbs.legL.position.y = hipY; limbs.legL.scale.set(1, b.legRatio, 1); }
  if (limbs.legR) { limbs.legR.position.y = hipY; limbs.legR.scale.set(1, b.legRatio, 1); }
  limbs.upperBody.position.y = hipY;

  // ② 整体身高与骨架胖瘦（精准扣除 legRatio 带来的额外高度，确保 height 独立可控！）
  const totalHeightFactor = 0.613333 + 0.386667 * b.legRatio;
  const rootSX = 1.12 * b.build;
  const rootSY = (0.94 * b.height) / totalHeightFactor;
  const rootSZ = 1.12 * b.build;
  limbs.bodyRoot.scale.set(rootSX, rootSY, rootSZ);

  // ③ 头部等比保形（彻底杜绝胖体型把头压扁、高体型把头拉长！）
  const hWorld = b.headScale * (0.86 + 0.14 * b.height);
  limbs.headGroup.scale.set(
    (1.12 * 1.20 * hWorld) / rootSX,
    (0.94 * 1.20 * hWorld) / rootSY,
    (1.12 * 1.20 * hWorld) / rootSZ
  );

  // ④ 手臂微幅反向修型 + 精准贴肩（壮实不臃肿、纤细不离肩，零穿模无缝隙！）
  const armSlim = 1 / (0.62 + 0.38 * b.build);
  const armX = (3.245 + 0.975 * armSlim) * U;
  if (limbs.armL) { limbs.armL.position.x = -armX; limbs.armL.scale.set(armSlim, 1, armSlim); }
  if (limbs.armR) { limbs.armR.position.x =  armX; limbs.armR.scale.set(armSlim, 1, armSlim); }

  if (limbs._poseSmoothState) limbs._poseSmoothState.uy = hipY;
  return b;
}
