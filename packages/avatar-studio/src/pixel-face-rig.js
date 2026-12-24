/**
 * Campus Open Suite 3D 像素小人 · 全代码 9 大分块捏脸（FaceDNA v3）× 24 情绪双层解剖引擎 (pixel-face-rig.js)
 *
 * 核心架构（100% 纯代码驱动，零静态五官贴图）：
 *   最终面部 = FaceDNA v3（9 大独立分块：眼型/上眼线/下眼线/睫毛眼角/瞳孔高光/眉毛/鼻子/嘴巴/腮红面纹，各自独立款式+自由上色+大小/比例/位置/间距/旋转）
 *              ⊕ EmotionChannel（24 套动态情绪 / 渐进眨眼 / 连续 2D 视线 / 说话口型实时叠加！）
 *
 * 高精像素网格：72×42（12×7 逻辑面部 × 6×6 锐利子像素，NearestFilter 零模糊），既保留纯正像素韵味，
 * 又足以清晰刻画上眼线、下眼线、上下睫毛、内外眼角、双阶渐变瞳孔、高光形状与精致唇鼻！
 */

export const FACE_CANVAS_W = 20; // 全身统一 ~1.50cm/像素原生精像素（1.54×1.49cm）
export const FACE_CANVAS_H = 12;

// =========================================================================
// 1. FaceDNA v3：9 大独立分块五官基因（纯参数/枚举，支持短分享码与联机同步）
// =========================================================================
export function createDefaultFaceDNA() {
  return {
    customized: false,
    skinColor: '',            // '' = 跟随默认肤色（预设色卡）

    // ① 眼型轮廓（10 种高辨识像素眼型 + 整体位置 / 间距 / 大小 / 纵横比例 / 旋转）
    eyeShape: 'classic',      // 'classic' | 'round' | 'almond' | 'cat' | 'droopy' | 'sharp' | 'half_lid' | 'wide_oval' | 'tare_round' | 'crescent'
    eyeScale: 1.0,            // 0.72..1.32 眼部整体大小
    eyeAspect: 1.0,           // 0.58..1.35 纵横比例（扁长 ↔ 圆竖）
    eyeSpacing: 0,            // -4..+4 左右眼距
    eyeY: 0,                  // -4..+5 上下位置
    eyeTilt: 0,               // -1..+1 旋转倾角（负=狗狗下垂，正=猫眼上扬）
    scleraColor: '#f8fafd',   // 眼白色（微调冷暖）

    // ② 上眼线（独立款式 + 自由上色 + 粗细比例 + 上下偏移 + 眼尾倾角）
    upperLinerStyle: 'none',  // 'none' | 'thin' | 'bold' | 'wing' | 'droop' | 'double'
    upperLinerColor: '',      // '' = 自动深墨/发色暗调；填 hex 自由上色
    upperLinerThick: 1.0,     // 0.6..1.8 粗细比例
    upperLinerY: 0,           // -2..+2 上下微调
    upperLinerTilt: 0,        // -1..+1 眼尾上挑/下垂角

    // ③ 下眼线 / 卧蚕（独立款式 + 自由上色 + 粗细 + 下至位置）
    lowerLinerStyle: 'none',  // 'none' | 'subtle' | 'half' | 'full' | 'aegyo'
    lowerLinerColor: '',      // '' = 自动柔棕/深墨；填 hex 自由上色
    lowerLinerThick: 1.0,     // 0.6..1.6 粗细
    lowerLinerY: 0,           // -2..+2 上下位置/下至开度

    // ④ 睫毛 & 内外眼角（上睫毛 + 下睫毛 + 眼角 + 自由上色 + 长度大小）
    upperLashStyle: 'none',   // 'none' | 'soft' | 'wing' | 'doll' | 'anime'
    lowerLashStyle: 'none',   // 'none' | 'dots' | 'fine' | 'doll'
    eyeCornerStyle: 'none',   // 'none' | 'inner' | 'outer' | 'both'
    lashColor: '',            // '' = 跟随上眼线色；填 hex 可做白睫毛/粉睫毛/棕睫毛！
    lashScale: 1.0,           // 0.65..1.50 睫毛长度/大小

    // ⑤ 瞳孔 / 双阶虹膜 / 高光（独立瞳孔形状 + 双色渐变 + 瞳孔大小/比例/左右X/上下Y + 高光款式/色/大小）
    eyeDetail: 'matte',       // 'matte' | 'gloss' | 'round' | 'ring' | 'cat_slit' | 'dot'
    pupilShape: 'auto',       // 'auto' | 'round' | 'oval' | 'slit' | 'wide' | 'pinpoint' | 'heart' | 'star' | 'diamond' | 'none'
    irisColor: '',            // '' = 随发色自动配深瞳；填 hex 自由虹膜主色
    irisColor2: '',           // '' = 自动由 irisColor 算下阶渐变；填 hex 可拼双色渐变/异色光晕！
    irisColorR: '',           // '' = 右眼镜像左眼；填 hex 开启异色瞳！
    pupilScale: 1.0,          // 0.45..1.45 瞳孔大小
    pupilAspect: 1.0,         // 0.55..1.45 瞳孔纵横比
    pupilX: 0,                // -3..+3 瞳孔左右位置（斜睨/斗鸡眼/侧看）
    pupilY: 0,                // -4..+4 瞳孔上下位置（上翻/三白眼/下垂萌）
    highlightStyle: 'none',   // 'none' | 'classic' | 'diamond' | 'heart' | 'crescent' | 'ring_glint'
    highlightColor: '#ffffff',
    highlightScale: 1.0,      // 0.6..1.5 高光大小

    // ⑥ 眉毛（款式 + 自由上色 + 大小 + 粗细比 + 上下 + 间距 + 旋转）
    browStyle: 'none',        // 'none' | 'soft' | 'flat' | 'thick' | 'arch' | 'short' | 'dot'
    browColor: '',            // '' = 自动跟随发色微加深
    browScale: 1.0,           // 0.65..1.45 眉宽大小
    browAspect: 1.0,          // 0.6..1.6 眉粗细比
    browY: 0,                 // -4..+4 上下位置
    browSpacing: 0,           // -4..+4 眉距
    browTilt: 0,              // -1..+1 旋转角（负=八字无辜，正=剑眉）

    // ⑦ 鼻子（款式 + 自由上色 + 大小 + 上下位置）
    noseStyle: 'none',        // 'none' | 'dot' | 'peach' | 'mini' | 'triangle' | 'line'
    noseColor: '',            // '' = 自动肤色暗阶/柔粉
    noseScale: 1.0,           // 0.65..1.50 大小
    noseY: 0,                 // -4..+4 上下位置

    // ⑧ 嘴巴（款式 + 自由唇色 + 上下 + 宽度大小 + 厚薄比例 + 弧度）
    mouthStyle: 'none',       // 'none' | 'smile' | 'cat' | 'flat' | 'pout' | 'smirk' | 'open_cute' | 'lip_gloss' | 'dot'
    mouthColor: '',           // '' = 深墨线条 / 柔莓红唇；填 hex 自由上色！
    mouthY: 0,                // -4..+4 上下位置
    mouthWidth: 0.72,         // 0.42..1.35 宽度/大小
    mouthAspect: 1.0,         // 0.60..1.50 厚度/张合比例
    mouthCurve: 0.35,         // -1..+1 微笑↔委屈弧度

    // ⑨ 腮红 & 面纹贴饰（款式 + 自由上色 + 浓度 + 大小 + 间距 + 上下）
    blushStyle: 'soft',       // 'none' | 'soft' | 'strong' | 'ticks' | 'sunkissed' | 'freckles' | 'under_eye'
    blushColor: '#f0768a',
    blushStrength: 0.38,      // 0..1 浓度
    blushScale: 1.0,          // 0.65..1.45 大小
    blushSpacing: 0,          // -4..+4 左右间距
    blushY: 0,                // -4..+4 上下位置
    faceMark: 'none',         // 'none' | 'tear_mole_r' | 'mole_l' | 'bandaid' | 'star_cheek' | 'heart_cheek' | 'cross_patch'
    faceMarkColor: '',        // '' = 默认配色

    // ⑩ 眼位联动眼镜（默认自动吸附 eyeY & eyeSpacing，支持 8 款镜框 + 镜框/镜片自由上色 + 大小/纵横/高低微调，随 BFD2_ 码永久保存！）
    glassesStyle: 'none',     // 'none' | 'round' | 'square' | 'half_rim' | 'cat_eye' | 'monocle_r' | 'sunglasses' | 'heart'
    glassesColor: '#282c3a',  // 镜框颜色
    glassesLensColor: '#98c8f4', // 镜片染色
    glassesLensAlpha: 0.22,   // 0..0.92 镜片浓度（浅透防蓝光 ↔ 酷炫墨镜）
    glassesScale: 1.0,        // 0.75..1.35 眼镜大小
    glassesAspect: 1.0,       // 0.68..1.32 纵横比例
    glassesY: 0,              // -4..+4 相对眼睛的上下微调
  };
}

export const FACE_DNA_PRESETS = {
  default_cute: {
    label: '清爽自然',
    dna: {
      customized: false,
      eyeShape: 'classic', eyeScale: 1.0, eyeAspect: 1.0, eyeSpacing: 0, eyeY: 0, eyeTilt: 0,
      upperLinerStyle: 'none', lowerLinerStyle: 'none', upperLashStyle: 'none', lowerLashStyle: 'none', eyeCornerStyle: 'none',
      eyeDetail: 'matte', pupilShape: 'auto', irisColor: '', highlightStyle: 'none',
      browStyle: 'none', noseStyle: 'none', mouthStyle: 'none',
      blushStyle: 'soft', blushColor: '#f0768a', blushStrength: 0.30, faceMark: 'none',
    },
  },
  sunny_student: {
    label: '阳光学生',
    dna: {
      customized: true,
      eyeShape: 'round', eyeScale: 0.98, eyeAspect: 0.96, eyeSpacing: 0, eyeY: 0, eyeTilt: 0,
      upperLinerStyle: 'thin', upperLinerColor: '#26201e', upperLinerThick: 1.0,
      lowerLinerStyle: 'none', upperLashStyle: 'none', lowerLashStyle: 'none', eyeCornerStyle: 'none',
      eyeDetail: 'gloss', pupilShape: 'round', irisColor: '#3a2e28', irisColor2: '#6b5344', pupilScale: 0.96, highlightStyle: 'classic', highlightScale: 0.9,
      browStyle: 'flat', browColor: '#2e2420', browScale: 0.95, browAspect: 1.0, browY: 0.2, browTilt: 0.08,
      noseStyle: 'dot', mouthStyle: 'none', mouthColor: '#3b2626', mouthWidth: 0.66, mouthCurve: 0.55,
      blushStyle: 'soft', blushColor: '#ee8896', blushStrength: 0.22, faceMark: 'none',
    },
  },
  gentle_sister: {
    label: '温柔日常',
    dna: {
      customized: true,
      eyeShape: 'almond', eyeScale: 1.0, eyeAspect: 0.94, eyeSpacing: 0, eyeY: 0.2, eyeTilt: -0.10,
      upperLinerStyle: 'thin', upperLinerColor: '#322420', upperLinerThick: 1.0,
      lowerLinerStyle: 'subtle', lowerLinerColor: '#6d5046',
      upperLashStyle: 'soft', lowerLashStyle: 'none', eyeCornerStyle: 'none', lashColor: '#322420', lashScale: 0.95,
      eyeDetail: 'round', pupilShape: 'oval', irisColor: '#523828', irisColor2: '#8a6248', pupilScale: 1.0, highlightStyle: 'classic', highlightScale: 0.95,
      browStyle: 'soft', browColor: '#4a352c', browY: 0.4, browTilt: -0.12,
      noseStyle: 'dot', mouthStyle: 'none', mouthColor: '#cf6d78', mouthWidth: 0.60, mouthCurve: 0.42,
      blushStyle: 'soft', blushColor: '#ef8c9a', blushStrength: 0.30, faceMark: 'none',
    },
  },
  cool_senior: {
    label: '清冷学长',
    dna: {
      customized: true,
      eyeShape: 'sharp', eyeScale: 0.98, eyeAspect: 0.80, eyeSpacing: 0, eyeY: -0.5, eyeTilt: 0.24,
      upperLinerStyle: 'bold', upperLinerColor: '#1b2230', upperLinerThick: 1.10,
      lowerLinerStyle: 'subtle', lowerLinerColor: '#36465e',
      upperLashStyle: 'none', lowerLashStyle: 'none', eyeCornerStyle: 'inner',
      eyeDetail: 'matte', pupilShape: 'round', irisColor: '#2c3442', irisColor2: '#56647c', pupilScale: 0.92, highlightStyle: 'classic', highlightScale: 0.80,
      browStyle: 'flat', browColor: '#242c3e', browScale: 1.06, browAspect: 1.1, browY: -0.8, browSpacing: -0.6, browTilt: 0.36,
      noseStyle: 'line', mouthStyle: 'none', mouthColor: '#2a262c', mouthY: 0.8, mouthWidth: 0.62, mouthCurve: -0.05,
      blushStyle: 'none', blushStrength: 0.0, faceMark: 'none',
    },
  },
  retro_dot: {
    label: '复古豆豆',
    dna: {
      customized: true,
      eyeShape: 'round', eyeScale: 0.86, eyeAspect: 0.82, eyeSpacing: 1.2, eyeY: 2.0, eyeTilt: 0,
      upperLinerStyle: 'none', lowerLinerStyle: 'none', upperLashStyle: 'none', lowerLashStyle: 'none', eyeCornerStyle: 'none',
      eyeDetail: 'dot', pupilShape: 'round', irisColor: '#232028', pupilScale: 1.0, highlightStyle: 'classic', highlightScale: 0.8,
      browStyle: 'dot', browColor: '#3b2b26', browY: 0.5, browSpacing: 1.2, browTilt: 0,
      noseStyle: 'peach', mouthStyle: 'none', mouthColor: '#2c2224', mouthWidth: 0.52, mouthCurve: 0.68,
      blushStyle: 'strong', blushColor: '#f68a98', blushStrength: 0.62, faceMark: 'none',
    },
  },
  cat_idol: {
    label: '猫眼爱豆',
    dna: {
      customized: true,
      eyeShape: 'cat', eyeScale: 1.04, eyeAspect: 1.02, eyeSpacing: 0.5, eyeY: 0, eyeTilt: 0.42,
      upperLinerStyle: 'wing', upperLinerColor: '#2a1f3d', upperLinerThick: 1.15, upperLinerTilt: 0.45,
      lowerLinerStyle: 'half', lowerLinerColor: '#563c6e', lowerLinerThick: 1.0,
      upperLashStyle: 'anime', lowerLashStyle: 'fine', eyeCornerStyle: 'both', lashColor: '#2a1f3d', lashScale: 1.08,
      eyeDetail: 'gloss', irisColor: '#6d5ce8', irisColor2: '#f094d0', pupilScale: 1.02, highlightStyle: 'diamond', highlightScale: 1.08,
      browStyle: 'soft', browColor: '#48345c', browY: 0.5, browTilt: 0.22,
      noseStyle: 'dot', mouthStyle: 'none', mouthColor: '#3a2232', mouthWidth: 0.80, mouthCurve: 0.65,
      blushStyle: 'ticks', blushColor: '#f486a8', blushStrength: 0.68, faceMark: 'tear_mole_r',
    },
  },
  puppy_sweet: {
    label: '垂眼甜妹',
    dna: {
      customized: true,
      eyeShape: 'droopy', eyeScale: 1.08, eyeAspect: 1.08, eyeSpacing: -0.5, eyeY: 1, eyeTilt: -0.45,
      upperLinerStyle: 'droop', upperLinerColor: '#4e2e20', upperLinerThick: 1.05, upperLinerTilt: -0.35,
      lowerLinerStyle: 'aegyo', lowerLinerColor: '#c98874',
      upperLashStyle: 'doll', lowerLashStyle: 'dots', eyeCornerStyle: 'inner', lashColor: '#583424', lashScale: 1.05,
      eyeDetail: 'round', irisColor: '#c97b32', irisColor2: '#ffce7a', pupilScale: 1.08, highlightStyle: 'crescent', highlightScale: 1.05,
      browStyle: 'soft', browColor: '#7a482c', browY: 0.8, browSpacing: 0.8, browTilt: -0.52,
      noseStyle: 'peach', mouthStyle: 'none', mouthColor: '#e56f82', mouthWidth: 0.68, mouthCurve: 0.72,
      blushStyle: 'sunkissed', blushColor: '#f4847a', blushStrength: 0.72, faceMark: 'heart_cheek',
    },
  },
  genki_sport: {
    label: '元气运动',
    dna: {
      customized: true,
      eyeShape: 'wide_oval', eyeScale: 1.02, eyeAspect: 0.96, eyeSpacing: 0, eyeY: 0, eyeTilt: 0.12,
      upperLinerStyle: 'thin', upperLinerColor: '#26201e', upperLinerThick: 1.0,
      lowerLinerStyle: 'none', upperLashStyle: 'soft', lowerLashStyle: 'none', eyeCornerStyle: 'none',
      eyeDetail: 'ring', irisColor: '#2d9b72', irisColor2: '#94f0c0', pupilScale: 1.04, highlightStyle: 'classic', highlightScale: 1.0,
      browStyle: 'thick', browColor: '#382a20', browScale: 1.05, browAspect: 1.35, browY: 0.2, browTilt: 0.45,
      noseStyle: 'triangle', mouthStyle: 'none', mouthColor: '#b84252', mouthWidth: 0.88, mouthCurve: 0.85,
      blushStyle: 'freckles', blushColor: '#ee8878', blushStrength: 0.56, faceMark: 'bandaid',
    },
  },
  doll_fantasy: {
    label: '雪睫人偶',
    dna: {
      customized: true,
      eyeShape: 'almond', eyeScale: 1.08, eyeAspect: 1.04, eyeSpacing: 0.5, eyeY: 0.5, eyeTilt: -0.10,
      upperLinerStyle: 'double', upperLinerColor: '#3c4a6e', upperLinerThick: 1.05,
      lowerLinerStyle: 'full', lowerLinerColor: '#6d7ea8',
      upperLashStyle: 'doll', lowerLashStyle: 'doll', eyeCornerStyle: 'both', lashColor: '#f5f8ff', lashScale: 1.22,
      eyeDetail: 'gloss', irisColor: '#489ba6', irisColor2: '#b6efff', pupilScale: 1.06, highlightStyle: 'ring_glint', highlightScale: 1.1,
      browStyle: 'arch', browColor: '#687898', browY: 1.0, browTilt: -0.25,
      noseStyle: 'dot', mouthStyle: 'none', mouthColor: '#ec8ca4', mouthWidth: 0.58, mouthCurve: 0.35,
      blushStyle: 'under_eye', blushColor: '#f290b6', blushStrength: 0.66, faceMark: 'star_cheek',
    },
  },
  tsundere_rival: {
    label: '傲娇酷妹',
    dna: {
      customized: true,
      eyeShape: 'cat', eyeScale: 1.05, eyeAspect: 0.90, eyeSpacing: -0.6, eyeY: 0, eyeTilt: 0.72,
      upperLinerStyle: 'wing', upperLinerColor: '#1f1822', upperLinerThick: 1.28, upperLinerTilt: 0.70,
      lowerLinerStyle: 'half', lowerLinerColor: '#8c324a', lowerLinerThick: 1.1,
      upperLashStyle: 'wing', lowerLashStyle: 'fine', eyeCornerStyle: 'outer', lashColor: '#1f1822', lashScale: 1.18,
      eyeDetail: 'cat_slit', irisColor: '#d44864', irisColor2: '#ff96a8', pupilScale: 1.02, highlightStyle: 'heart', highlightScale: 1.0,
      browStyle: 'arch', browColor: '#2c1e24', browScale: 1.05, browY: -0.5, browSpacing: -0.8, browTilt: 0.72,
      noseStyle: 'mini', mouthStyle: 'none', mouthColor: '#361e26', mouthWidth: 0.76, mouthCurve: 0.45,
      blushStyle: 'ticks', blushColor: '#f57690', blushStrength: 0.62, faceMark: 'mole_l',
    },
  },
};

export const FACE_IRIS_SWATCHES = [
  { hex: '',        name: '随发色默认' },
  { hex: '#2a2220', name: '暖墨棕' },
  { hex: '#3a72b8', name: '北航晴蓝' },
  { hex: '#6d5ce8', name: '星空鸢尾' },
  { hex: '#c97b32', name: '蜜糖琥珀' },
  { hex: '#2d9b72', name: '青提翡翠' },
  { hex: '#489ba6', name: '雾霭青蓝' },
  { hex: '#d44864', name: '莓果绯红' },
  { hex: '#e07a9c', name: '樱花蜜粉' },
  { hex: '#d6a432', name: '晨曦金瞳' },
];

export const FACE_SKIN_SWATCHES = [
  { hex: '',        name: '默认肤色' },
  { hex: '#fff0e4', name: '雪瓷冷白' },
  { hex: '#fde0c8', name: '奶油柔白' },
  { hex: '#f6cca5', name: '校园暖桃' },
  { hex: '#efc098', name: '元气杏仁' },
  { hex: '#dfb086', name: '阳光小麦' },
  { hex: '#c6936b', name: '暖棕健康' },
  { hex: '#9e6c4a', name: '古铜活力' },
];

export function normalizeFaceDNA(raw) {
  const base = createDefaultFaceDNA();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...raw };

  // 向下兼容 v2 的 eyeW / eyeH / lashStyle 字段
  if (raw.eyeScale === undefined && Number.isFinite(Number(raw.eyeW))) {
    out.eyeScale = clamp(Number(raw.eyeW) / 12, 0.72, 1.32);
  }
  if (raw.eyeAspect === undefined && Number.isFinite(Number(raw.eyeH)) && Number.isFinite(Number(raw.eyeW || 12))) {
    out.eyeAspect = clamp((Number(raw.eyeH) / 15) / (Number(raw.eyeW || 12) / 12), 0.58, 1.35);
  }
  if (raw.upperLashStyle === undefined && raw.lashStyle && raw.lashStyle !== 'none') {
    out.upperLashStyle = raw.lashStyle === 'full' ? 'doll' : 'wing';
    if (raw.lowerLashStyle === undefined && raw.lashStyle === 'full') out.lowerLashStyle = 'fine';
    if (raw.upperLinerStyle === undefined) out.upperLinerStyle = raw.lashStyle === 'wing' ? 'wing' : 'thin';
  }

  out.eyeScale = clamp(Number(out.eyeScale) || 1.0, 0.72, 1.32);
  out.eyeAspect = clamp(Number(out.eyeAspect) || 1.0, 0.58, 1.35);
  out.eyeSpacing = clamp(Number(out.eyeSpacing) || 0, -4, 4);
  out.eyeY = clamp(Number(out.eyeY) || 0, -4, 5);
  out.eyeTilt = clamp(Number(out.eyeTilt) || 0, -1, 1);

  out.upperLinerThick = clamp(Number(out.upperLinerThick) || 1.0, 0.6, 1.8);
  out.upperLinerY = clamp(Number(out.upperLinerY) || 0, -2, 2);
  out.upperLinerTilt = clamp(Number(out.upperLinerTilt) || 0, -1, 1);

  out.lowerLinerThick = clamp(Number(out.lowerLinerThick) || 1.0, 0.6, 1.6);
  out.lowerLinerY = clamp(Number(out.lowerLinerY) || 0, -2, 2);

  out.lashScale = clamp(Number(out.lashScale) || 1.0, 0.65, 1.50);

  out.pupilScale = clamp(Number(out.pupilScale) || 1.0, 0.45, 1.45);
  out.pupilAspect = clamp(Number(out.pupilAspect) || 1.0, 0.55, 1.45);
  out.pupilX = clamp(Number(out.pupilX) || 0, -3, 3);
  out.pupilY = clamp(Number(out.pupilY) || 0, -4, 4);
  if (!['auto', 'round', 'oval', 'slit', 'wide', 'pinpoint', 'heart', 'star', 'diamond', 'none'].includes(out.pupilShape)) {
    out.pupilShape = 'auto';
  }
  out.highlightScale = clamp(Number(out.highlightScale) || 1.0, 0.6, 1.5);

  out.browScale = clamp(Number(out.browScale) || 1.0, 0.65, 1.45);
  out.browAspect = clamp(Number(out.browAspect) || 1.0, 0.6, 1.6);
  out.browY = clamp(Number(out.browY) || 0, -4, 4);
  out.browSpacing = clamp(Number(out.browSpacing) || 0, -4, 4);
  out.browTilt = clamp(Number(out.browTilt) || 0, -1, 1);

  out.noseScale = clamp(Number(out.noseScale) || 1.0, 0.65, 1.50);
  out.noseY = clamp(Number(out.noseY) || 0, -4, 4);

  out.mouthY = clamp(Number(out.mouthY) || 0, -4, 4);
  out.mouthWidth = clamp(Number(out.mouthWidth) || 0.72, 0.42, 1.35);
  out.mouthAspect = clamp(Number(out.mouthAspect) || 1.0, 0.60, 1.50);
  out.mouthCurve = clamp(Number(out.mouthCurve) || 0, -1, 1);

  out.blushStrength = clamp(Number(out.blushStrength) ?? 0.38, 0, 1);
  out.blushScale = clamp(Number(out.blushScale) || 1.0, 0.65, 1.45);
  out.blushSpacing = clamp(Number(out.blushSpacing) || 0, -4, 4);
  out.blushY = clamp(Number(out.blushY) || 0, -4, 4);

  out.glassesLensAlpha = clamp(Number(out.glassesLensAlpha ?? 0.22), 0, 0.92);
  out.glassesScale = clamp(Number(out.glassesScale) || 1.0, 0.75, 1.35);
  out.glassesAspect = clamp(Number(out.glassesAspect) || 1.0, 0.68, 1.32);
  out.glassesY = clamp(Number(out.glassesY) || 0, -4, 4);
  return out;
}

export function isDefaultFaceDNA(dna) {
  if (!dna || !dna.customized) return true;
  const d = createDefaultFaceDNA();
  for (const k of Object.keys(d)) {
    if (k === 'customized') continue;
    if (dna[k] !== d[k]) return false;
  }
  return true;
}

export function randomizeFaceDNA() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const iris = pick(FACE_IRIS_SWATCHES.slice(1)).hex;
  const linerCol = pick(['#1d1f26', '#3a2434', '#4e2e20', '#24304a']);
  return normalizeFaceDNA({
    customized: true,
    skinColor: pick(['', '#fde0c8', '#f6cca5', '#efc098', '#dfb086']),
    eyeShape: pick(['classic', 'round', 'almond', 'cat', 'droopy', 'sharp', 'half_lid', 'wide_oval', 'tare_round']),
    eyeScale: Number((0.90 + Math.random() * 0.24).toFixed(2)),
    eyeAspect: Number((0.76 + Math.random() * 0.36).toFixed(2)),
    eyeSpacing: pick([-1.5, -0.5, 0, 0.5, 1.5]),
    eyeY: pick([-1.5, -0.5, 0, 0.5, 1.5]),
    eyeTilt: Number(((Math.random() - 0.5) * 1.2).toFixed(2)),
    upperLinerStyle: pick(['thin', 'bold', 'wing', 'droop', 'double']),
    upperLinerColor: linerCol,
    upperLinerThick: Number((0.85 + Math.random() * 0.55).toFixed(2)),
    lowerLinerStyle: pick(['none', 'subtle', 'half', 'aegyo']),
    lowerLinerColor: linerCol,
    upperLashStyle: pick(['none', 'soft', 'wing', 'doll', 'anime']),
    lowerLashStyle: pick(['none', 'none', 'dots', 'fine']),
    eyeCornerStyle: pick(['none', 'inner', 'outer', 'both']),
    lashColor: pick(['', '', '#f5f8ff', '#583424']),
    lashScale: Number((0.85 + Math.random() * 0.40).toFixed(2)),
    eyeDetail: pick(['matte', 'gloss', 'round', 'ring', 'cat_slit']),
    pupilShape: pick(['auto', 'round', 'oval', 'slit', 'wide', 'pinpoint']),
    irisColor: iris,
    irisColor2: pick(['', '', '#ffce7a', '#f094d0', '#b6efff']),
    pupilScale: Number((0.82 + Math.random() * 0.34).toFixed(2)),
    pupilX: 0,
    pupilY: 0,
    highlightStyle: pick(['none', 'classic', 'diamond', 'heart', 'crescent', 'ring_glint']),
    browStyle: pick(['soft', 'flat', 'thick', 'arch', 'short', 'dot']),
    browY: Number(((Math.random() - 0.5) * 2.4).toFixed(1)),
    browSpacing: pick([-1, 0, 1]),
    browTilt: Number(((Math.random() - 0.5) * 1.2).toFixed(2)),
    noseStyle: pick(['none', 'dot', 'peach', 'mini', 'triangle', 'line']),
    mouthStyle: pick(['none', 'none', 'none', 'none', 'smile', 'cat', 'dot']),
    mouthWidth: Number((0.55 + Math.random() * 0.45).toFixed(2)),
    mouthCurve: Number((-0.2 + Math.random() * 1.05).toFixed(2)),
    blushStyle: pick(['soft', 'strong', 'ticks', 'sunkissed', 'freckles', 'under_eye']),
    blushColor: pick(['#f0768a', '#f486a8', '#f4847a', '#ef968c', '#d87ce8']),
    blushStrength: Number((0.35 + Math.random() * 0.45).toFixed(2)),
    faceMark: pick(['none', 'none', 'tear_mole_r', 'mole_l', 'bandaid', 'star_cheek', 'heart_cheek']),
  });
}

export function encodeFaceDNA(dna, bodyDna = null) {
  const n = normalizeFaceDNA(dna);
  const def = createDefaultFaceDNA();
  const compact = { customized: true };
  for (const k of Object.keys(def)) {
    if (k === 'customized') continue;
    if (n[k] !== def[k]) compact[k] = n[k];
  }
  if (bodyDna) compact._body = bodyDna;
  return 'BFD2_' + btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
}

export function decodeFaceDNA(code) {
  const s = String(code || '').trim();
  const payload = (s.startsWith('BFD2_') || s.startsWith('BFD1_')) ? s.slice(5) : s;
  const parsed = JSON.parse(decodeURIComponent(escape(atob(payload))));
  const body = parsed._body || null;
  delete parsed._body;
  const face = normalizeFaceDNA({ ...parsed, customized: true });
  if (body) face._body = body;
  return face;
}

// =========================================================================
// 2. Dynamic Emotion Channel Params (24 套像素情绪配方，叠加在 FaceDNA v3 上！)
// =========================================================================
export function createDefaultFaceParams() {
  return {
    pupilX: 0,
    pupilY: 0,
    pupilScale: 1.0,
    upperLidL: 0,
    upperLidR: 0,
    upperLidTiltL: 0,
    upperLidTiltR: 0,
    lidStyleL: 'flat',
    lidStyleR: 'flat',
    lowerLidL: 0,
    lowerLidR: 0,
    browVisL: 0,
    browVisR: 0,
    browYL: 0,
    browYR: 0,
    browTiltL: 0,
    browTiltR: 0,
    mouthVis: 0,
    mouthOpen: 0,
    mouthCurve: 0,
    mouthWidth: 0.72,
    mouthShape: 'normal',
    blush: 0.35,
    blushStyle: 'soft',
    eyeFx: 'none',
    faceFx: 'none',
  };
}

export const PIXEL_EMOTION_RECIPES = {
  neutral: {
    label: '自然', group: '基础',
    body: { armMode: 'relaxed', spinePitch: 0, headPitch: 0, headRoll: 0, bounceHz: 2.1, bounceAmp: 0.008, swayAmp: 0.02 },
    face: { blush: 0.32, mouthVis: 0, browVisL: 0, browVisR: 0 },
  },
  happy: {
    label: '开心笑眼', group: '开心',
    body: { armMode: 'open_happy', spinePitch: -0.04, headPitch: -0.06, headRoll: 0.08, bounceHz: 5.2, bounceAmp: 0.020, swayAmp: 0.06 },
    face: { upperLidL: 0.96, upperLidR: 0.96, lidStyleL: 'happy', lidStyleR: 'happy', browVisL: 0.75, browVisR: 0.75, browYL: 0.55, browYR: 0.55, mouthVis: 1, mouthCurve: 0.85, mouthOpen: 0.25, mouthWidth: 0.82, blush: 0.72 },
  },
  joy: {
    label: '欢呼大笑', group: '开心',
    body: { armMode: 'cheer', spinePitch: -0.08, headPitch: -0.14, headRoll: 0.04, bounceHz: 7.4, bounceAmp: 0.055, swayAmp: 0.07 },
    face: { upperLidL: 0.98, upperLidR: 0.98, lidStyleL: 'happy', lidStyleR: 'happy', browVisL: 0.85, browVisR: 0.85, browYL: 0.85, browYR: 0.85, mouthVis: 1, mouthCurve: 1.0, mouthOpen: 0.82, mouthWidth: 0.96, mouthShape: 'grin', blush: 0.85, faceFx: 'sparkle' },
  },
  laugh: {
    label: '捧腹哈哈', group: '开心',
    body: { armMode: 'belly_laugh', spinePitch: 0.14, headPitch: -0.12, headRoll: 0.10, bounceHz: 10.5, bounceAmp: 0.026, swayAmp: 0.09 },
    face: { upperLidL: 0.98, upperLidR: 0.98, lidStyleL: 'happy', lidStyleR: 'happy', browVisL: 0.9, browVisR: 0.9, browYL: 0.7, browYR: 0.7, mouthVis: 1, mouthCurve: 0.95, mouthOpen: 0.92, mouthWidth: 0.98, blush: 0.88, faceFx: 'tear' },
  },
  wink: {
    label: '俏皮Wink', group: '开心',
    body: { armMode: 'wink_peace', spinePitch: -0.05, headPitch: -0.04, headRoll: -0.16, bounceHz: 3.6, bounceAmp: 0.014, swayAmp: 0.06 },
    face: { upperLidL: 0.98, lidStyleL: 'wink', upperLidR: 0.04, pupilX: -0.12, pupilScale: 1.08, browVisL: 0.7, browVisR: 0.8, browYL: -0.1, browYR: 0.55, mouthVis: 1, mouthShape: 'cat', mouthCurve: 0.75, mouthWidth: 0.78, blush: 0.70, eyeFx: 'glint' },
  },
  love: {
    label: '心动星星眼', group: '喜爱',
    body: { armMode: 'cheek_cup', spinePitch: -0.04, headPitch: -0.06, headRoll: 0.15, bounceHz: 3.2, bounceAmp: 0.018, swayAmp: 0.10 },
    face: { pupilScale: 1.15, eyeFx: 'heart', browVisL: 0.7, browVisR: 0.7, browYL: 0.6, browYR: 0.6, browTiltL: -0.35, browTiltR: -0.35, mouthVis: 1, mouthShape: 'cat', mouthCurve: 0.85, mouthWidth: 0.74, blush: 0.95, blushStyle: 'strong' },
  },
  starry: {
    label: '崇拜闪光', group: '喜爱',
    body: { armMode: 'open_happy', spinePitch: -0.06, headPitch: -0.12, headRoll: 0.06, bounceHz: 6.2, bounceAmp: 0.032, swayAmp: 0.06 },
    face: { pupilScale: 1.18, eyeFx: 'star', browVisL: 0.85, browVisR: 0.85, browYL: 0.9, browYR: 0.9, mouthVis: 1, mouthOpen: 0.58, mouthCurve: 0.85, mouthWidth: 0.72, blush: 0.72, faceFx: 'sparkle' },
  },
  vibe: {
    label: '惬意享受', group: '喜爱',
    body: { armMode: 'sway_music', spinePitch: -0.03, headPitch: -0.04, headRoll: 0.12, bounceHz: 2.8, bounceAmp: 0.012, swayAmp: 0.11 },
    face: { upperLidL: 0.74, upperLidR: 0.74, lidStyleL: 'happy', lidStyleR: 'happy', browVisL: 0.5, browVisR: 0.5, browYL: 0.35, browYR: 0.35, mouthVis: 1, mouthCurve: 0.65, mouthWidth: 0.62, blush: 0.52 },
  },
  shy: {
    label: '害羞脸红', group: '羞怯',
    body: { armMode: 'shy_fidget', spinePitch: 0.12, headPitch: 0.15, headRoll: 0.13, bounceHz: 3.2, bounceAmp: 0.008, swayAmp: 0.07 },
    face: { pupilX: -0.35, pupilY: 0.25, upperLidL: 0.58, upperLidR: 0.58, upperLidTiltL: -0.45, upperLidTiltR: -0.45, lowerLidL: 0.22, lowerLidR: 0.22, browVisL: 0.85, browVisR: 0.85, browYL: 0.25, browYR: 0.25, browTiltL: -0.65, browTiltR: -0.65, mouthVis: 1, mouthShape: 'wavy', mouthCurve: 0.15, mouthWidth: 0.55, blush: 1.0, blushStyle: 'ticks' },
  },
  proud: {
    label: '得意叉腰', group: '自信',
    body: { armMode: 'hips_proud', spinePitch: -0.10, headPitch: -0.12, headRoll: -0.08, bounceHz: 3.8, bounceAmp: 0.015, swayAmp: 0.05 },
    face: { upperLidL: 0.34, upperLidR: 0.34, upperLidTiltL: 0.35, upperLidTiltR: 0.35, lowerLidL: 0.16, lowerLidR: 0.16, browVisL: 1.0, browVisR: 1.0, browYL: 0.15, browYR: 0.45, browTiltL: 0.45, browTiltR: 0.15, mouthVis: 1, mouthCurve: 0.78, mouthOpen: 0.0, mouthWidth: 0.76, blush: 0.42 },
  },
  smug: {
    label: '坏笑斜睨', group: '自信',
    body: { armMode: 'one_hip', spinePitch: -0.05, headPitch: -0.04, headRoll: -0.11, bounceHz: 2.6, bounceAmp: 0.009, swayAmp: 0.05 },
    face: { pupilX: 0.72, pupilY: -0.10, upperLidL: 0.44, upperLidR: 0.36, lowerLidL: 0.24, lowerLidR: 0.24, browVisL: 1.0, browVisR: 1.0, browYL: -0.15, browYR: 0.65, browTiltL: 0.45, browTiltR: -0.25, mouthVis: 1, mouthShape: 'cat', mouthCurve: 0.72, mouthWidth: 0.76, blush: 0.35 },
  },
  determined: {
    label: '燃起斗志', group: '自信',
    body: { armMode: 'fist_pump', spinePitch: 0.08, headPitch: 0.04, headRoll: 0.0, bounceHz: 5.5, bounceAmp: 0.022, swayAmp: 0.04 },
    face: { upperLidL: 0.24, upperLidR: 0.24, upperLidTiltL: 0.65, upperLidTiltR: 0.65, browVisL: 1.0, browVisR: 1.0, browYL: -0.35, browYR: -0.35, browTiltL: 0.85, browTiltR: 0.85, mouthVis: 1, mouthShape: 'grin', mouthCurve: 0.65, mouthOpen: 0.45, mouthWidth: 0.92, blush: 0.40, eyeFx: 'glint' },
  },
  curious: {
    label: '好奇歪头', group: '思考',
    body: { armMode: 'curious_lean', spinePitch: 0.08, headPitch: -0.04, headRoll: 0.20, bounceHz: 2.4, bounceAmp: 0.009, swayAmp: 0.04 },
    face: { pupilScale: 1.12, pupilY: -0.15, browVisL: 0.9, browVisR: 0.9, browYL: 0.65, browYR: 0.30, browTiltL: -0.25, browTiltR: 0.15, mouthVis: 1, mouthOpen: 0.42, mouthCurve: 0.0, mouthWidth: 0.44, blush: 0.35, eyeFx: 'glint' },
  },
  ponder: {
    label: '托腮思考', group: '思考',
    body: { armMode: 'chin_think', spinePitch: 0.05, headPitch: 0.04, headRoll: -0.13, bounceHz: 1.8, bounceAmp: 0.006, swayAmp: 0.03 },
    face: { pupilX: 0.65, pupilY: -0.55, upperLidL: 0.26, upperLidR: 0.20, lowerLidL: 0.18, lowerLidR: 0.18, browVisL: 0.9, browVisR: 0.9, browYL: -0.15, browYR: 0.45, browTiltL: 0.30, browTiltR: -0.20, mouthVis: 1, mouthShape: 'wavy', mouthCurve: -0.15, mouthWidth: 0.68, blush: 0.20 },
  },
  focus: {
    label: '专注认真', group: '思考',
    body: { armMode: 'relaxed_firm', spinePitch: 0.09, headPitch: 0.08, headRoll: 0.0, bounceHz: 2.0, bounceAmp: 0.005, swayAmp: 0.015 },
    face: { upperLidL: 0.30, upperLidR: 0.30, upperLidTiltL: 0.35, upperLidTiltR: 0.35, browVisL: 1.0, browVisR: 1.0, browYL: -0.30, browYR: -0.30, browTiltL: 0.50, browTiltR: 0.50, mouthVis: 1, mouthCurve: -0.10, mouthOpen: 0.0, mouthWidth: 0.62, blush: 0.18 },
  },
  surprised: {
    label: '惊讶瞪眼', group: '反应',
    body: { armMode: 'surprised_arms', spinePitch: -0.14, headPitch: -0.12, headRoll: 0.05, bounceHz: 7.5, bounceAmp: 0.040, swayAmp: 0.04 },
    face: { pupilScale: 0.85, browVisL: 1.0, browVisR: 1.0, browYL: 0.95, browYR: 0.95, browTiltL: -0.20, browTiltR: -0.20, mouthVis: 1, mouthOpen: 0.72, mouthCurve: 0.0, mouthWidth: 0.46, blush: 0.25 },
  },
  shock: {
    label: '惊吓缩瞳', group: '反应',
    body: { armMode: 'tremble_guard', spinePitch: -0.16, headPitch: -0.06, headRoll: -0.06, bounceHz: 18.0, bounceAmp: 0.016, swayAmp: 0.05 },
    face: { pupilScale: 0.58, browVisL: 1.0, browVisR: 1.0, browYL: 1.0, browYR: 1.0, browTiltL: -0.55, browTiltR: -0.55, mouthVis: 1, mouthShape: 'wavy', mouthOpen: 0.65, mouthCurve: -0.45, mouthWidth: 0.84, blush: 0.0, faceFx: 'sweat' },
  },
  awkward: {
    label: '尴尬流汗', group: '反应',
    body: { armMode: 'scratch_head', spinePitch: 0.04, headPitch: 0.05, headRoll: 0.11, bounceHz: 2.8, bounceAmp: 0.008, swayAmp: 0.04 },
    face: { pupilX: 0.70, pupilY: 0.15, upperLidL: 0.22, upperLidR: 0.22, browVisL: 0.95, browVisR: 0.95, browYL: 0.35, browYR: 0.35, browTiltL: -0.60, browTiltR: -0.60, mouthVis: 1, mouthShape: 'wavy', mouthCurve: 0.20, mouthWidth: 0.78, blush: 0.55, faceFx: 'sweat' },
  },
  angry: {
    label: '鼓嘴生气', group: '情绪',
    body: { armMode: 'hips_stomp', spinePitch: 0.08, headPitch: 0.05, headRoll: -0.05, bounceHz: 8.5, bounceAmp: 0.025, swayAmp: 0.05 },
    face: { upperLidL: 0.32, upperLidR: 0.32, upperLidTiltL: 0.85, upperLidTiltR: 0.85, lowerLidL: 0.16, lowerLidR: 0.16, browVisL: 1.0, browVisR: 1.0, browYL: -0.45, browYR: -0.45, browTiltL: 1.0, browTiltR: 1.0, mouthVis: 1, mouthCurve: -0.85, mouthOpen: 0.35, mouthWidth: 0.72, blush: 0.65 },
  },
  pout: {
    label: '委屈嘟嘴', group: '情绪',
    body: { armMode: 'pout_fold', spinePitch: 0.06, headPitch: 0.08, headRoll: 0.14, bounceHz: 2.2, bounceAmp: 0.006, swayAmp: 0.05 },
    face: { pupilX: -0.50, pupilY: -0.15, upperLidL: 0.26, upperLidR: 0.26, upperLidTiltL: 0.35, upperLidTiltR: 0.35, browVisL: 0.95, browVisR: 0.95, browYL: -0.10, browYR: -0.10, browTiltL: 0.45, browTiltR: 0.45, mouthVis: 1, mouthCurve: -0.90, mouthOpen: 0.0, mouthWidth: 0.52, blush: 0.78, blushStyle: 'strong' },
  },
  sad: {
    label: '失落垂眼', group: '情绪',
    body: { armMode: 'droop_sad', spinePitch: 0.16, headPitch: 0.20, headRoll: -0.08, bounceHz: 1.4, bounceAmp: 0.005, swayAmp: 0.025 },
    face: { pupilY: 0.55, upperLidL: 0.42, upperLidR: 0.42, upperLidTiltL: -0.75, upperLidTiltR: -0.75, browVisL: 1.0, browVisR: 1.0, browYL: 0.15, browYR: 0.15, browTiltL: -0.90, browTiltR: -0.90, mouthVis: 1, mouthCurve: -0.80, mouthOpen: 0.0, mouthWidth: 0.62, blush: 0.20 },
  },
  cry: {
    label: '泪眼汪汪', group: '情绪',
    body: { armMode: 'wipe_tears', spinePitch: 0.14, headPitch: 0.14, headRoll: 0.09, bounceHz: 6.5, bounceAmp: 0.012, swayAmp: 0.05 },
    face: { pupilScale: 1.15, pupilY: 0.20, upperLidL: 0.32, upperLidR: 0.32, upperLidTiltL: -0.85, upperLidTiltR: -0.85, lowerLidL: 0.28, lowerLidR: 0.28, browVisL: 1.0, browVisR: 1.0, browYL: 0.30, browYR: 0.30, browTiltL: -1.0, browTiltR: -1.0, mouthVis: 1, mouthShape: 'wavy', mouthOpen: 0.45, mouthCurve: -0.85, mouthWidth: 0.72, blush: 0.72, faceFx: 'tear' },
  },
  sleepy: {
    label: '困倦半闭', group: '状态',
    body: { armMode: 'droop_sway', spinePitch: 0.10, headPitch: 0.16, headRoll: 0.15, bounceHz: 1.2, bounceAmp: 0.008, swayAmp: 0.07 },
    face: { pupilY: 0.25, upperLidL: 0.62, upperLidR: 0.62, upperLidTiltL: -0.15, upperLidTiltR: -0.15, lowerLidL: 0.12, lowerLidR: 0.12, mouthVis: 1, mouthOpen: 0.22, mouthCurve: -0.10, mouthWidth: 0.40, blush: 0.30 },
  },
  yawn: {
    label: '张嘴哈欠', group: '状态',
    body: { armMode: 'yawn_stretch', spinePitch: -0.10, headPitch: -0.14, headRoll: 0.10, bounceHz: 1.6, bounceAmp: 0.014, swayAmp: 0.04 },
    face: { upperLidL: 0.84, upperLidR: 0.84, upperLidTiltL: -0.35, upperLidTiltR: -0.35, lowerLidL: 0.25, lowerLidR: 0.25, browVisL: 0.7, browVisR: 0.7, browYL: 0.35, browYR: 0.35, browTiltL: -0.5, browTiltR: -0.5, mouthVis: 1, mouthOpen: 0.92, mouthCurve: -0.15, mouthWidth: 0.56, blush: 0.50, faceFx: 'tear' },
  },
  dizzy: {
    label: '晕乎转圈', group: '状态',
    body: { armMode: 'dizzy_sway', spinePitch: 0.05, headPitch: 0.06, headRoll: 0.22, bounceHz: 3.4, bounceAmp: 0.016, swayAmp: 0.14 },
    face: { browVisL: 0.8, browVisR: 0.8, browYL: 0.35, browYR: -0.15, browTiltL: -0.5, browTiltR: 0.4, mouthVis: 1, mouthShape: 'wavy', mouthOpen: 0.25, mouthCurve: -0.35, mouthWidth: 0.88, blush: 0.35, eyeFx: 'spiral' },
  },
};

export const PIXEL_EMOTION_IDS = Object.keys(PIXEL_EMOTION_RECIPES);

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function parseHexRgb(hex) {
  const s = String(hex || '#f6cca5').replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.padEnd(6, '8');
  return [
    parseInt(full.slice(0, 2), 16) || 240,
    parseInt(full.slice(2, 4), 16) || 200,
    parseInt(full.slice(4, 6), 16) || 165,
  ];
}

function rgbaStr(hex, a) {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function toneRgb(hex, mul) {
  const [r, g, b] = parseHexRgb(hex);
  const k = mul - 1;
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  if (k >= 0) {
    return `rgb(${c(r * mul + k * 22)},${c(g * mul + k * 18)},${c(b * mul + k * 8)})`;
  }
  return `rgb(${c(r * mul - Math.abs(k) * 14)},${c(g * mul - Math.abs(k) * 6)},${c(b * mul + Math.abs(k) * 14)})`;
}

function resolveRecipeParams(emotionId) {
  const rec = PIXEL_EMOTION_RECIPES[emotionId] || PIXEL_EMOTION_RECIPES.neutral;
  return { ...createDefaultFaceParams(), ...(rec.face || {}) };
}

export function lerpFaceParams(cur, target, alpha) {
  const numKeys = [
    'pupilX', 'pupilY', 'pupilScale',
    'upperLidL', 'upperLidR', 'upperLidTiltL', 'upperLidTiltR',
    'lowerLidL', 'lowerLidR',
    'browVisL', 'browVisR', 'browYL', 'browYR', 'browTiltL', 'browTiltR',
    'mouthVis', 'mouthOpen', 'mouthCurve', 'mouthWidth', 'blush',
  ];
  for (const k of numKeys) {
    const a = Number(cur[k]) || 0;
    const b = Number(target[k]) || 0;
    const next = a + (b - a) * alpha;
    cur[k] = Math.abs(next - b) < 0.004 ? b : next;
  }
  if (alpha > 0.08) {
    cur.lidStyleL = target.lidStyleL || 'flat';
    cur.lidStyleR = target.lidStyleR || 'flat';
    cur.mouthShape = target.mouthShape || 'normal';
    cur.blushStyle = target.blushStyle || 'soft';
    cur.eyeFx = target.eyeFx || 'none';
    cur.faceFx = target.faceFx || 'none';
  }
}

export function computeFaceRenderKey(p, bio, dna = null) {
  const q = (v, step) => Math.round((Number(v) || 0) * step);
  const dKey = dna && dna.customized ? [
    dna.skinColor,
    dna.eyeShape, q(dna.eyeScale, 20), q(dna.eyeAspect, 20), q(dna.eyeSpacing, 4), q(dna.eyeY, 4), q(dna.eyeTilt, 10), dna.scleraColor,
    dna.upperLinerStyle, dna.upperLinerColor, q(dna.upperLinerThick, 10), q(dna.upperLinerY, 4), q(dna.upperLinerTilt, 10),
    dna.lowerLinerStyle, dna.lowerLinerColor, q(dna.lowerLinerThick, 10), q(dna.lowerLinerY, 4),
    dna.upperLashStyle, dna.lowerLashStyle, dna.eyeCornerStyle, dna.lashColor, q(dna.lashScale, 10),
    dna.eyeDetail, dna.pupilShape, dna.irisColor, dna.irisColor2, dna.irisColorR, q(dna.pupilScale, 10), q(dna.pupilAspect, 10), q(dna.pupilX, 4), q(dna.pupilY, 4),
    dna.highlightStyle, dna.highlightColor, q(dna.highlightScale, 10),
    dna.browStyle, dna.browColor, q(dna.browScale, 10), q(dna.browAspect, 10), q(dna.browY, 4), q(dna.browSpacing, 4), q(dna.browTilt, 10),
    dna.noseStyle, dna.noseColor, q(dna.noseScale, 10), q(dna.noseY, 4),
    dna.mouthStyle, dna.mouthColor, q(dna.mouthY, 4), q(dna.mouthWidth, 10), q(dna.mouthAspect, 10), q(dna.mouthCurve, 10),
    dna.blushStyle, dna.blushColor, q(dna.blushStrength, 10), q(dna.blushScale, 10), q(dna.blushSpacing, 4), q(dna.blushY, 4),
    dna.faceMark, dna.faceMarkColor,
  ].join(',') : 'def';

  return [
    bio.skinHex, bio.irisTop, bio.irisBot, bio.browHex, bio.eyeH, bio.skipDynamicBrow ? 1 : 0, dKey,
    q(p.pupilX, 4), q(p.pupilY, 4), q(p.pupilScale, 6),
    q(p.upperLidL, 12), q(p.upperLidR, 12), q(p.upperLidTiltL, 5), q(p.upperLidTiltR, 5),
    p.lidStyleL, p.lidStyleR,
    q(p.lowerLidL, 10), q(p.lowerLidR, 10),
    q(p.browVisL, 3), q(p.browVisR, 3), q(p.browYL, 5), q(p.browYR, 5), q(p.browTiltL, 5), q(p.browTiltR, 5),
    q(p.mouthVis, 3), q(p.mouthOpen, 8), q(p.mouthCurve, 6), q(p.mouthWidth, 6), p.mouthShape,
    q(p.blush, 5), p.blushStyle, p.eyeFx, p.faceFx,
  ].join('|');
}

export function isPureNeutralFace(p, dna = null) {
  if (dna && dna.customized) return false;
  return (
    Math.abs(p.pupilX) < 0.14 && Math.abs(p.pupilY) < 0.14 && Math.abs(p.pupilScale - 1.0) < 0.08 &&
    p.upperLidL < 0.05 && p.upperLidR < 0.05 &&
    p.lowerLidL < 0.05 && p.lowerLidR < 0.05 &&
    p.browVisL < 0.15 && p.browVisR < 0.15 &&
    p.mouthVis < 0.15 && p.mouthOpen < 0.06 &&
    p.blush < 0.42 && p.blushStyle === 'soft' &&
    p.eyeFx === 'none' && p.faceFx === 'none'
  );
}

// 计算 10 种高辨识像素眼型轮廓的宽高系数（切换眼型立刻改变整个眼眶比例，不再只是切几个像素角！）
function getEyeShapeMetrics(shape) {
  switch (shape) {
    case 'round':      return { wMul: 1.08, hMul: 1.02, autoLiner: false };
    case 'almond':     return { wMul: 1.08, hMul: 0.80, autoLiner: true };
    case 'cat':        return { wMul: 1.12, hMul: 0.84, autoLiner: true };
    case 'droopy':     return { wMul: 1.06, hMul: 0.92, autoLiner: true };
    case 'sharp':      return { wMul: 1.14, hMul: 0.56, autoLiner: true };
    case 'half_lid':   return { wMul: 1.04, hMul: 0.84, autoLiner: true };
    case 'wide_oval':  return { wMul: 1.18, hMul: 0.88, autoLiner: false };
    case 'tare_round': return { wMul: 1.04, hMul: 1.02, autoLiner: true };
    case 'crescent':   return { wMul: 1.08, hMul: 0.72, autoLiner: true };
    default:           return { wMul: 1.00, hMul: 1.00, autoLiner: false };
  }
}

// 计算 10 种像素眼型轮廓在列归一化位置 u∈[0=外角..1=内角] 处的上下眼睑解剖曲率（高幅度剪影，3D 视角一眼分辨！）
function evalEyeShapeCuts(shape, u, eyeH) {
  const edge = Math.abs(u - 0.5) * 2; // 0=中心, 1=双角
  const outer = 1 - u;                // 1=外眼角, 0=内眼角
  let topCut = 0;
  let botCut = 0;
  switch (shape) {
    case 'almond':
      // 经典橄榄杏仁眼：双角明显收尖，中间微圆
      topCut = Math.pow(edge, 1.45) * eyeH * 0.44;
      botCut = Math.pow(edge, 1.65) * eyeH * 0.36;
      break;
    case 'round':
      // 饱满圆球大眼：四周大弧圆切角（圆形剪影非常明显）
      topCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.48;
      botCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.48;
      break;
    case 'cat':
      // 上扬猫眼/狐狸眼：外角高挑尖锐，内角下沉，下缘大幅上提
      topCut = (1 - outer) * eyeH * 0.24 + Math.pow(edge, 2.2) * eyeH * 0.14;
      botCut = Math.pow(outer, 1.35) * eyeH * 0.56 + (1 - outer) * eyeH * 0.08;
      break;
    case 'droopy':
      // 狗狗下垂眼：外眼角大幅下垂，上眼皮斜压向外部
      topCut = Math.pow(outer, 1.25) * eyeH * 0.52 + (1 - outer) * eyeH * 0.06;
      botCut = Math.pow(1 - outer, 1.8) * eyeH * 0.26;
      break;
    case 'sharp':
      // 清冷丹凤/窄锐眼：上下紧收成锋利平行斜长缝
      topCut = (1 - outer) * eyeH * 0.22 + Math.pow(edge, 2.0) * eyeH * 0.10;
      botCut = Math.pow(outer, 1.4) * eyeH * 0.34 + (1 - outer) * eyeH * 0.10;
      break;
    case 'half_lid':
      // 慵懒半睁眼：上眼皮水平厚压盖住上部 38% 眼球，底部圆润
      topCut = eyeH * 0.36;
      botCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.38;
      break;
    case 'wide_oval':
      // 元气横扁椭圆大眼：上下圆弧饱满、横向拉宽
      topCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.38;
      botCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.38;
      break;
    case 'tare_round':
      // 无辜圆润下垂眼：上半斜压外角 + 下缘丰满圆弧
      topCut = Math.pow(outer, 1.35) * eyeH * 0.42 + (1 - outer) * eyeH * 0.12;
      botCut = (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) * eyeH * 0.32;
      break;
    case 'crescent':
      // 温柔弯弯笑眼弧：底缘明显向上拱起成月牙弯弧
      topCut = Math.pow(edge, 1.8) * eyeH * 0.46;
      botCut = (1 - Math.pow(edge, 1.9)) * eyeH * 0.34 + Math.pow(edge, 2.2) * eyeH * 0.14;
      break;
    default: // 'classic'
      topCut = edge > 0.86 ? 1.5 : 0;
      botCut = edge > 0.88 ? 1.5 : 0;
      break;
  }
  return { topCut, botCut };
}

/**
 * 全代码原生 20×12（~1.50cm/px，与 27×27 头部/头发/耳朵与 23×29 衣服严格 1:1 同密）面部 × 24 情绪双层合成器：
 *   - 透明额头设计（coverSkin=false 时仅绘制五官/眼镜/腮红/动态嘴），让 27×27 刘海发束自然垂落至眉眼上方零平切；
 *   - FaceDNA v3 全部 10 款预设与 BFD2_ 分享码无损映射为干净的 1px 整数像素，默认无嘴无鼻，动态情绪/说话实时叠加！
 */
function hexMix20(h1, h2, t) {
  const parse = (s) => {
    const clean = String(s || '#888888').trim();
    if (clean.startsWith('rgb')) {
      const m = clean.match(/(\d+)\D+(\d+)\D+(\d+)/);
      return m ? [+m[1], +m[2], +m[3]] : [136, 136, 136];
    }
    const hex = clean.replace('#', '');
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.padEnd(6, '8');
    return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
  };
  const [r1, g1, b1] = parse(h1);
  const [r2, g2, b2] = parse(h2);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)},${Math.round(g1 + (g2 - g1) * t)},${Math.round(b1 + (b2 - b1) * t)})`;
}

export function renderParametricPixelFace(ctx, p, bio, coverSkin = true, rawDna = null) {
  const W = FACE_CANVAS_W;
  const H = FACE_CANVAS_H;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const dna = rawDna && rawDna.customized ? normalizeFaceDNA(rawDna) : null;
  const skin = (dna && dna.skinColor) ? dna.skinColor : (bio.skinHex || '#f6cca5');
  const sclera = (dna && dna.scleraColor) ? dna.scleraColor : '#f8fafd';

  if (coverSkin) {
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, W, H);
  }

  const px = (x, y, c, w = 1, h = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix + w <= 0 || iy + h <= 0 || ix >= W || iy >= H || w <= 0 || h <= 0) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, Math.round(w), Math.round(h));
  };
  const clr = (x, y, w = 1, h = 1) => {
    if (coverSkin) px(x, y, skin, w, h);
    else ctx.clearRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  // 解析虹膜三阶哑光色（支持双色渐变与异色瞳 irisColorR）
  let irisT = bio.irisTop || '#1d1d26';
  let irisB = bio.irisBot || '#3a4156';
  if (dna && dna.irisColor) {
    irisT = toneRgb(dna.irisColor, 0.72);
    irisB = dna.irisColor2 ? dna.irisColor2 : toneRgb(dna.irisColor, 1.32);
  } else if (dna && dna.irisColor2) {
    irisB = dna.irisColor2;
  }
  const irisM = hexMix20(irisT, irisB, 0.48);
  const hasHetero = Boolean(dna && dna.irisColorR);
  const irisTR = hasHetero ? toneRgb(dna.irisColorR, 0.72) : irisT;
  const irisBR = hasHetero ? toneRgb(dna.irisColorR, 1.32) : irisB;
  const irisMR = hasHetero ? hexMix20(irisTR, irisBR, 0.48) : irisM;

  const browC = (dna && dna.browColor) ? dna.browColor : (bio.browHex || '#2c221e');
  const mouthC = (dna && dna.mouthColor) ? dna.mouthColor : '#5c3434';
  const blushBase = (dna && dna.blushColor) ? dna.blushColor : '#ee8696';
  const blushStr = Math.max(
    dna ? Number(dna.blushStrength ?? 0.34) : 0.34,
    Number(p.blush || 0) > 0.45 ? Number(p.blush) * 0.72 : 0
  );

  // 整数像素眼距 / 眼高（严格吸附 20×12 整格，杜绝发虚半像素）
  const sp = dna ? Math.max(-1, Math.min(1, Math.round(Number(dna.eyeSpacing || 0) * 0.55))) : 0;
  const ey = dna ? Math.max(-1, Math.min(1, Math.round(Number(dna.eyeY || 0) * 0.50))) : 0;
  const slotL = Math.max(1, 2 - sp);
  const slotR = Math.min(W - 6, 13 + sp);
  const baseY = 3 + ey; // 5px 宽标准眼槽

  // 映射 FaceDNA 眼型到原生 20×12 手绘像素眼型
  let baseEyeMode = 'classic';
  if (dna) {
    const es = dna.eyeShape || 'classic';
    if (dna.eyeDetail === 'dot') baseEyeMode = dna.eyeScale >= 1.0 ? 'dot_big' : 'dot';
    else if (es === 'round' || es === 'wide_oval') baseEyeMode = (dna.upperLinerStyle === 'none' && (!dna.highlightStyle || dna.highlightStyle === 'none')) ? 'classic_boy' : 'classic_soft';
    else if (es === 'almond') baseEyeMode = (dna.highlightStyle && dna.highlightStyle !== 'none') ? 'sparkle' : 'classic_soft';
    else if (es === 'cat') baseEyeMode = 'cat_up';
    else if (es === 'droopy' || es === 'tare_round') baseEyeMode = 'droopy';
    else if (es === 'sharp') baseEyeMode = 'sharp';
    else if (es === 'half_lid') baseEyeMode = 'sleepy';
    else if (es === 'crescent') baseEyeMode = 'happy_arc';
    else baseEyeMode = (dna.highlightStyle && dna.highlightStyle !== 'none') ? 'sparkle' : 'classic';
  }
  const hasGlint = Boolean(dna && dna.highlightStyle && dna.highlightStyle !== 'none');
  const gxOff = Math.max(-1, Math.min(1, Math.round(Number(p.gazeX || 0) * 1.1)));
  const gyOff = Math.max(-1, Math.min(1, Math.round(Number(p.gazeY || 0) * 0.55)));

  const drawPixelEye = (side) => {
    const isL = side === 'L';
    const x0 = isL ? slotL : slotR;
    const tC = isL ? irisT : irisTR;
    const mC = isL ? irisM : irisMR;
    const bC = isL ? irisB : irisBR;
    const lC = (dna && dna.upperLinerColor) ? dna.upperLinerColor : hexMix20(tC, '#14151c', 0.36);
    const upperLid = Number(isL ? p.upperLidL : p.upperLidR) || 0;
    const lidStyle = isL ? p.lidStyleL : p.lidStyleR;

    const ox = (d) => isL ? (x0 + d) : (x0 + 4 - d);
    const oRect = (d, y, w, h, c) => {
      const start = isL ? (x0 + d) : (x0 + 5 - d - w);
      px(start, y, c, w, h);
    };

    // 实时动态眨眼 / 笑眼 / Wink 闭合
    if (upperLid >= 0.72) {
      if (lidStyle === 'happy' || lidStyle === 'wink') {
        px(ox(0), baseY + 4, lC);
        px(ox(1), baseY + 3, lC);
        px(ox(2), baseY + 3, lC);
        px(ox(3), baseY + 3, lC);
        px(ox(4), baseY + 4, lC);
      } else {
        px(x0, baseY + 4, lC, 5, 1);
      }
      return;
    }

    let shape = baseEyeMode;
    if (upperLid >= 0.35 && upperLid < 0.72) shape = 'sleepy';
    if (p.eyeFx === 'heart') shape = 'heart_fx';
    if (p.eyeFx === 'star') shape = 'sparkle';

    if (shape === 'classic') {
      oRect(0, baseY, 2, 7, sclera);
      oRect(2, baseY, 3, 2, tC);
      oRect(2, baseY + 2, 3, 3, mC);
      oRect(2, baseY + 5, 3, 2, bC);
      if (hasGlint) px(ox(2), baseY + 1, '#ffffff');
    } else if (shape === 'classic_soft') {
      oRect(0, baseY + 1, 2, 5, sclera);
      oRect(2, baseY + 1, 3, 2, tC);
      oRect(2, baseY + 3, 3, 2, mC);
      oRect(2, baseY + 5, 3, 1, bC);
      oRect(1, baseY, 4, 1, lC);
      if (hasGlint) px(ox(2), baseY + 1, '#ffffff');
    } else if (shape === 'classic_boy') {
      oRect(0, baseY + 1, 2, 5, sclera);
      oRect(2, baseY + 1, 3, 2, tC);
      oRect(2, baseY + 3, 3, 2, mC);
      oRect(2, baseY + 5, 3, 1, bC);
      oRect(0, baseY, 5, 1, lC);
      if (hasGlint) px(ox(2), baseY + 1, '#ffffff');
    } else if (shape === 'dot') {
      const dx = Math.max(1, Math.min(W - 4, x0 + 1 + gxOff));
      px(dx, baseY + 1, tC, 3, 4);
      px(dx + 1, baseY + 3, mC, 2, 2);
      if (hasGlint) px(dx, baseY + 1, '#ffffff');
    } else if (shape === 'dot_big') {
      const dx = Math.max(1, Math.min(W - 5, x0 + (isL ? 1 : 0) + gxOff));
      px(dx, baseY + 1, tC, 4, 5);
      clr(dx, baseY + 1); clr(dx + 3, baseY + 1);
      clr(dx, baseY + 5); clr(dx + 3, baseY + 5);
      px(dx + 1, baseY + 4, bC, 2, 1);
      px(dx + 1, baseY + 2, '#ffffff');
    } else if (shape === 'sleepy') {
      oRect(0, baseY + 2, 5, 1, lC);
      oRect(0, baseY + 3, 5, 3, sclera);
      const pxS = Math.max(x0, Math.min(x0 + 2, x0 + 1 + gxOff));
      px(pxS, baseY + 3, tC, 3, 2);
      px(pxS, baseY + 5, bC, 3, 1);
    } else if (shape === 'happy_arc') {
      px(ox(0), baseY + 4, tC);
      px(ox(1), baseY + 3, tC);
      px(ox(2), baseY + 3, tC);
      px(ox(3), baseY + 3, tC);
      px(ox(4), baseY + 4, tC);
    } else if (shape === 'cat_up') {
      oRect(0, baseY + 2, 2, 4, sclera);
      oRect(2, baseY + 2, 3, 1, tC);
      oRect(2, baseY + 3, 3, 2, mC);
      oRect(2, baseY + 5, 3, 1, bC);
      px(ox(0), baseY + 1, lC);
      oRect(1, baseY + 2, 4, 1, lC);
      if (hasGlint) px(ox(2), baseY + 3, '#ffffff');
    } else if (shape === 'droopy') {
      oRect(0, baseY + 2, 2, 5, sclera);
      oRect(2, baseY + 2, 3, 2, tC);
      oRect(2, baseY + 4, 3, 2, mC);
      oRect(2, baseY + 6, 3, 1, bC);
      oRect(1, baseY + 1, 4, 1, lC);
      px(ox(0), baseY + 2, lC);
      px(ox(2), baseY + 3, '#ffffff');
    } else if (shape === 'sharp') {
      oRect(0, baseY + 1, 5, 1, lC);
      px(ox(0), baseY, lC);
      oRect(0, baseY + 2, 2, 3, sclera);
      oRect(2, baseY + 2, 3, 2, tC);
      oRect(2, baseY + 4, 3, 1, bC);
      if (hasGlint) px(ox(2), baseY + 2, '#ffffff');
    } else if (shape === 'heart_fx') {
      oRect(0, baseY + 1, 2, 6, sclera);
      oRect(2, baseY + 1, 3, 6, '#d94868');
      px(ox(2), baseY + 2, '#ff9cb2');
      px(ox(4), baseY + 2, '#ff9cb2');
      px(ox(2), baseY + 3, '#ff9cb2', 3, 1);
      px(ox(3), baseY + 4, '#ff9cb2');
    } else {
      // sparkle
      oRect(0, baseY + 1, 2, 6, sclera);
      oRect(2, baseY + 1, 3, 2, tC);
      oRect(2, baseY + 3, 3, 2, mC);
      oRect(2, baseY + 5, 3, 2, bC);
      oRect(1, baseY, 4, 1, lC);
      px(ox(2), baseY + 2 + gyOff, '#ffffff', 1, 2);
      px(ox(4), baseY + 5, hexMix20(bC, '#ffffff', 0.45));
    }
  };

  drawPixelEye('L');
  drawPixelEye('R');

  // 极简 1px 眉毛（仅在情绪触发或 FaceDNA 显式选择眉毛时绘制，不挡透明额头刘海）
  const dnaBrow = dna ? (dna.browStyle || 'none') : 'none';
  const emoBrow = (Number(p.browVisL || 0) > 0.45 || Number(p.browVisR || 0) > 0.45);
  const brY = Math.max(0, baseY - 1);
  if (dnaBrow !== 'none' || emoBrow) {
    const brStyle = dnaBrow !== 'none' ? dnaBrow : 'short';
    if (brStyle === 'flat' || brStyle === 'thick') {
      px(slotL, brY, browC, 4, 1);
      px(slotR + 1, brY, browC, 4, 1);
    } else if (brStyle === 'short') {
      px(slotL + 1, brY, browC, 3, 1);
      px(slotR + 1, brY, browC, 3, 1);
    } else if (brStyle === 'dot') {
      px(slotL + 1, brY, browC, 2, 1);
      px(slotR + 2, brY, browC, 2, 1);
    } else if (dna && Number(dna.browTilt || 0) < -0.22) {
      px(slotL, brY + 1, browC, 2, 1); px(slotL + 2, brY, browC, 2, 1);
      px(slotR + 1, brY, browC, 2, 1); px(slotR + 3, brY + 1, browC, 2, 1);
    } else if (dna && Number(dna.browTilt || 0) > 0.25) {
      px(slotL, brY, browC, 2, 1);     px(slotL + 2, brY + 1, browC, 2, 1);
      px(slotR + 1, brY + 1, browC, 2, 1); px(slotR + 3, brY, browC, 2, 1);
    } else {
      // soft / arch
      px(slotL, brY + 1, browC, 2, 1); px(slotL + 2, brY, browC, 2, 1);
      px(slotR + 1, brY, browC, 2, 1); px(slotR + 3, brY + 1, browC, 2, 1);
    }
  }

  // 腮红 / 雀斑
  const blStyle = p.blushStyle === 'ticks' ? 'ticks' : (dna ? (dna.blushStyle || 'soft') : 'soft');
  if (blStyle !== 'none' && blushStr > 0.04) {
    const bc = hexMix20(skin, blushBase, Math.min(0.75, Math.max(0.26, blushStr)));
    if (blStyle === 'freckles') {
      const fc = hexMix20(skin, '#8c5032', 0.54);
      px(1, 10, fc); px(3, 11, fc); px(2, 9, fc);
      px(18, 10, fc); px(16, 11, fc); px(17, 9, fc);
    } else if (blStyle === 'ticks') {
      px(1, 10, bc); px(3, 10, bc);
      px(16, 10, bc); px(18, 10, bc);
    } else if (blStyle === 'under_eye' || blStyle === 'sunkissed' || blStyle === 'strong') {
      px(1, 9, bc, 3, 1);
      px(16, 9, bc, 3, 1);
    } else {
      px(1, 10, bc, 3, 1);
      px(16, 10, bc, 3, 1);
    }
  }

  // 极简 1px 嘴巴（默认无嘴；支持情绪/说话实时张嘴或自定义款式）
  const emoMouth = Number(p.mouthVis || 0) > 0.25 || Number(p.mouthOpen || 0) > 0.25;
  const dnaMouth = dna ? (dna.mouthStyle || 'none') : 'none';
  if (emoMouth && Number(p.mouthOpen || 0) > 0.45) {
    px(7, 9, mouthC, 6, 1);
    px(8, 10, '#c85866', 4, 1);
    px(8, 11, '#e88e9a', 4, 1);
    px(7, 10, mouthC); px(12, 10, mouthC);
  } else {
    const ms = emoMouth
      ? (p.mouthShape === 'cat' ? 'cat' : (Number(p.mouthCurve || 0) >= 0.35 ? 'smile' : (Number(p.mouthCurve || 0) < -0.15 ? 'flat' : 'o')))
      : dnaMouth;
    if (ms === 'flat') px(8, 10, mouthC, 4, 1);
    else if (ms === 'smile') { px(7, 9, mouthC); px(8, 10, mouthC, 4, 1); px(12, 9, mouthC); }
    else if (ms === 'cat') { px(7, 9, mouthC); px(8, 10, mouthC); px(9, 9, mouthC, 2, 1); px(11, 10, mouthC); px(12, 9, mouthC); }
    else if (ms === 'o' || ms === 'pout') { px(9, 9, '#a6505c', 2, 2); px(9, 9, '#e68c96', 2, 1); }
    else if (ms === 'smirk') { px(8, 10, mouthC, 3, 1); px(11, 9, mouthC, 2, 1); }
    else if (ms === 'open_cute') { px(7, 9, mouthC, 6, 1); px(8, 10, '#c85866', 4, 1); px(8, 11, '#e88e9a', 4, 1); }
    else if (ms === 'lip_gloss') { px(8, 10, dna?.mouthColor || '#c84862', 4, 1); px(9, 9, '#f49aa8', 2, 1); }
    else if (ms === 'dot') px(9, 10, mouthC, 2, 1);
  }

  // 单一精致小特征（创可贴下移至 y=9..10 绝不贴眼白）
  const fm = dna ? (dna.faceMark || 'none') : 'none';
  const fmc = (dna && dna.faceMarkColor) ? dna.faceMarkColor : '';
  if (fm === 'tear_mole_r') px(17, 9, fmc || '#362220');
  else if (fm === 'mole_l') px(2, 9, fmc || '#362220');
  else if (fm === 'bandaid') { px(1, 9, '#efe6d2', 4, 2); px(2, 9, '#d6c098', 2, 2); }
  else if (fm === 'star_cheek') { const c = fmc || '#6cb4f4'; px(2, 10, c); px(1, 10, c, 3, 1); px(2, 9, c); }
  else if (fm === 'heart_cheek') { const c = fmc || '#ee688a'; px(16, 9, c); px(18, 9, c); px(17, 10, c); }
  else if (fm === 'cross_patch') { const c = fmc || '#3a202c'; px(17, 9, c); px(16, 10, c, 3, 1); px(17, 11, c); }

  // 1px 纤细眼位联动眼镜（严格对齐 20×12 网格）
  const gStyle = dna ? (dna.glassesStyle || 'none') : 'none';
  if (gStyle !== 'none') {
    const fc = dna.glassesColor || '#262b36';
    const gy = Math.max(1, 3 + ey);
    const lensAlpha = Math.max(0.08, Math.min(0.88, Number(dna.glassesLensAlpha ?? 0.16)));
    const lensRgb = hexMix20(skin, dna.glassesLensColor || '#a8d4f8', gStyle === 'sunglasses' ? Math.max(0.65, lensAlpha) : lensAlpha * 0.6);
    const drawRim = (rx) => {
      if (gStyle === 'sunglasses') {
        px(rx, gy, fc, 7, 1);
        px(rx, gy + 1, lensRgb, 7, 6);
        px(rx + 1, gy + 1, 'rgba(255,255,255,0.28)', 2, 1);
        px(rx + 1, gy + 7, fc, 5, 1);
      } else if (gStyle === 'round' || gStyle === 'heart') {
        px(rx + 1, gy, fc, 5, 1);
        px(rx + 1, gy + 7, fc, 5, 1);
        px(rx, gy + 1, fc, 1, 6);
        px(rx + 6, gy + 1, fc, 1, 6);
      } else if (gStyle === 'half_rim') {
        px(rx, gy, fc, 7, 1);
        px(rx, gy + 1, fc, 1, 5);
        px(rx + 6, gy + 1, fc, 1, 5);
        px(rx + 1, gy + 6, hexMix20(skin, fc, 0.35), 5, 1);
      } else {
        // square / cat_eye / monocle
        px(rx, gy, fc, 7, 1);
        px(rx, gy + 7, fc, 7, 1);
        px(rx, gy + 1, fc, 1, 6);
        px(rx + 6, gy + 1, fc, 1, 6);
      }
    };
    if (gStyle === 'monocle_r') {
      drawRim(12);
    } else {
      drawRim(1);
      drawRim(12);
      px(8, gy + 3, fc, 4, 1);
      px(0, gy + 2, fc);
      px(19, gy + 2, fc);
    }
  }

  // 动态情绪小特效（汗滴 / 闪光）
  if (p.faceFx === 'sweat') {
    px(17, 1, '#78d2ff', 2, 3);
    px(18, 1, '#e8fbff');
  } else if (p.faceFx === 'sparkle') {
    px(0, 1, '#ffe97a', 3, 1); px(1, 0, '#ffe97a', 1, 3);
    px(17, 1, '#ffe97a', 3, 1); px(18, 0, '#ffe97a', 1, 3);
  }
}

// 保留旧函数占位避免外部引用差异
function _renderLegacyFace72x42Unused(ctx, p, bio, coverSkin = true, rawDna = null) {
  const W = 72;
  const H = 42;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const dna = rawDna && rawDna.customized ? normalizeFaceDNA(rawDna) : null;
  const skin = (dna && dna.skinColor) ? dna.skinColor : (bio.skinHex || '#f6cca5');
  const skinShade = toneRgb(skin, 0.84);
  const skinWarmHi = toneRgb(skin, 1.09);

  // 虹膜双阶水彩色（支持双色渐变/异色光晕 + 左右独立异色瞳！）
  let irisTop = bio.irisTop || '#1d1f26';
  let irisBot = bio.irisBot || '#364158';
  let irisHi  = '#ffffff';
  if (dna && dna.irisColor) {
    irisTop = toneRgb(dna.irisColor, 0.62);
    irisBot = dna.irisColor2 ? dna.irisColor2 : toneRgb(dna.irisColor, 1.18);
    irisHi  = dna.irisColor2 ? toneRgb(dna.irisColor2, 1.28) : toneRgb(dna.irisColor, 1.55);
  } else if (dna && dna.irisColor2) {
    irisBot = dna.irisColor2;
    irisHi  = toneRgb(dna.irisColor2, 1.32);
  }
  const hasHetero = Boolean(dna && dna.irisColorR);
  const rIrisTop = hasHetero ? toneRgb(dna.irisColorR, 0.62) : irisTop;
  const rIrisBot = hasHetero ? toneRgb(dna.irisColorR, 1.18) : irisBot;
  const rIrisHi  = hasHetero ? toneRgb(dna.irisColorR, 1.55) : irisHi;

  const ink = '#1d1f26';
  const sclera = (dna && dna.scleraColor) ? dna.scleraColor : '#f8fafd';
  const upperLinerCol = (dna && dna.upperLinerColor) ? dna.upperLinerColor : ink;
  const lowerLinerCol = (dna && dna.lowerLinerColor) ? dna.lowerLinerColor : toneRgb(upperLinerCol, 1.28);
  const lashCol = (dna && dna.lashColor) ? dna.lashColor : upperLinerCol;
  const browCol = (dna && dna.browColor) ? dna.browColor : (bio.browHex || '#2a2220');
  const mouthLineCol = (dna && dna.mouthColor) ? dna.mouthColor : ink;
  const mouthFillCol = (dna && dna.mouthColor) ? toneRgb(dna.mouthColor, 0.72) : '#a84756';
  const mouthTongue = '#ea8a98';
  const hiCol = (dna && dna.highlightColor) ? dna.highlightColor : '#ffffff';
  const starCol = '#ffe97a';
  const heartCol = '#f25878';
  const heartHi = '#ff9fb4';
  const tearCol = '#7fd8ff';
  const tearHi = '#e8fbff';
  const sweatCol = '#78d2ff';

  const rect = (x, y, w, h, col) => {
    const ix = Math.round(x), iy = Math.round(y), iw = Math.round(w), ih = Math.round(h);
    if (iw <= 0 || ih <= 0) return;
    ctx.fillStyle = col;
    ctx.fillRect(ix, iy, iw, ih);
  };

  const fillSkinClip = (x, y, w, h) => {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    rect(x0, y0, x1 - x0, y1 - y0, skin);
  };

  // ① 底层皮肤（严格与 head_front / 颈部 / 四肢保持 0 色差无缝融合！）
  if (coverSkin) {
    rect(0, 0, W, H, skin);
  }

  // ② 腮红 / 眼下腮红 / 晒伤妆 / 雀斑（支持独立颜色/大小/间距/上下/浓度！）
  const dnaBlushStyle = dna ? dna.blushStyle : 'soft';
  const dnaBlushAmt = dna ? (dnaBlushStyle === 'none' ? 0 : dna.blushStrength) : 0.32;
  const emoBlushBoost = Math.max(0, (p.blush || 0) - 0.35);
  const blushAmt = clamp(dnaBlushAmt + emoBlushBoost, 0, 1);
  const effectiveBlushStyle = (p.blushStyle === 'ticks' && p.blush > 0.72) ? 'ticks'
    : (p.blushStyle === 'strong' && p.blush > 0.72 ? 'strong' : dnaBlushStyle);
  const blushHex = (dna && dna.blushColor) ? dna.blushColor : '#f0768a';
  const eyeYShift = dna ? dna.eyeY * 1.4 : 0;
  const bScale = dna ? dna.blushScale : 1.0;
  const bSpace = dna ? Math.round(dna.blushSpacing * 1.5) : 0;
  const blushY = clamp(Math.round(28 + eyeYShift * 0.5 + (dna ? dna.blushY * 1.5 : 0)), 21, 35);

  if (blushAmt > 0.05 && effectiveBlushStyle !== 'none') {
    const a = (effectiveBlushStyle === 'strong' || effectiveBlushStyle === 'ticks' || effectiveBlushStyle === 'under_eye')
      ? (0.28 + blushAmt * 0.56)
      : (0.14 + blushAmt * 0.50);
    const bCol = rgbaStr(blushHex, a);
    const bw = clamp(Math.round((blushAmt > 0.62 ? 12 : 9) * bScale), 5, 18);
    const bh = clamp(Math.round((blushAmt > 0.62 ? 6 : 4) * bScale), 3, 9);
    const bxL = clamp(2 - bSpace, 0, 22);
    const bxR = clamp(W - 2 - bw + bSpace, W - 22 - bw, W - bw);

    if (effectiveBlushStyle === 'under_eye') {
      const uy = clamp(blushY - 4, 19, 31);
      rect(bxL + 2, uy, bw + 2, bh, rgbaStr(blushHex, a * 0.85));
      rect(bxL + 4, uy + 1, Math.max(3, bw - 2), Math.max(2, bh - 2), bCol);
      rect(bxR - 2, uy, bw + 2, bh, rgbaStr(blushHex, a * 0.85));
      rect(bxR,     uy + 1, Math.max(3, bw - 2), Math.max(2, bh - 2), bCol);
    } else {
      rect(bxL, blushY, bw, bh, bCol);
      rect(bxR, blushY, bw, bh, bCol);
      if (effectiveBlushStyle === 'sunkissed') {
        rect(bxL + bw, blushY + 1, Math.max(0, bxR - (bxL + bw)), Math.max(2, bh - 2), rgbaStr(blushHex, a * 0.60));
      } else if (effectiveBlushStyle === 'ticks') {
        const tickCol = rgbaStr(blushHex, Math.min(0.96, a + 0.25));
        for (const off of [2, 6]) {
          rect(bxL + off, blushY + 1, 2, Math.max(2, bh - 2), tickCol);
          rect(bxR + bw - off - 2, blushY + 1, 2, Math.max(2, bh - 2), tickCol);
        }
      } else if (effectiveBlushStyle === 'freckles') {
        const fCol = toneRgb(skin, 0.70);
        for (const [fx, fy] of [[bxL + 2, blushY], [bxL + 6, blushY + 3], [bxL + 10, blushY + 1], [bxR + bw - 4, blushY], [bxR + bw - 8, blushY + 3], [bxR + bw - 12, blushY + 1]]) {
          rect(fx, fy, 2, 2, fCol);
        }
      }
    }
  }

  // ③ 鼻子（6 款独立款式 + 自由上色 + 大小 + 上下位置！）
  const noseStyle = dna ? dna.noseStyle : 'none';
  if (noseStyle !== 'none') {
    const ns = dna ? dna.noseScale : 1.0;
    const ny = clamp(Math.round(25 + eyeYShift * 0.7 + (dna ? dna.noseY * 1.5 : 0)), 18, 31);
    const nCol = (dna && dna.noseColor) ? dna.noseColor : skinShade;
    const nw = Math.max(2, Math.round(3 * ns));
    const nh = Math.max(2, Math.round(3 * ns));
    if (noseStyle === 'dot') {
      rect(36 - Math.floor(nw / 2), ny, nw, Math.max(2, Math.round(2.4 * ns)), nCol);
    } else if (noseStyle === 'peach') {
      const pw = Math.max(4, Math.round(6 * ns));
      rect(36 - Math.floor(pw / 2), ny, pw, Math.max(2, Math.round(3 * ns)), rgbaStr((dna && dna.noseColor) ? dna.noseColor : blushHex, 0.48));
      rect(36 - 1, ny + Math.max(1, Math.round(1.5 * ns)), 2, 2, nCol);
    } else if (noseStyle === 'mini') {
      rect(36 - 1, ny - Math.round(1.5 * ns), 2, Math.max(3, Math.round(4.5 * ns)), nCol);
      rect(36 - Math.round(2.5 * ns), ny + Math.round(2 * ns), Math.max(4, Math.round(5 * ns)), 2, nCol);
    } else if (noseStyle === 'triangle') {
      const tw = Math.max(4, Math.round(5.5 * ns));
      rect(36 - 1, ny - 1, 2, 2, nCol);
      rect(36 - Math.floor(tw / 2), ny + 1, tw, 2, nCol);
    } else if (noseStyle === 'line') {
      rect(35, ny - Math.round(3 * ns), 2, Math.max(5, Math.round(6.5 * ns)), nCol);
      rect(35, ny + Math.round(3 * ns), 3, 1, nCol);
    }
  }

  // ④ 眼部 5 大细分模块：眼型轮廓 × 瞳孔高光 × 下眼皮/下眼线 × 上眼皮/上眼线 × 上下睫毛与眼角！
  const eyeScale = dna ? dna.eyeScale : 1.0;
  const eyeAspect = dna ? dna.eyeAspect : 1.0;
  const eyeShape = dna ? dna.eyeShape : 'classic';
  const shapeMetrics = getEyeShapeMetrics(eyeShape);
  const baseBioH = bio.eyeH ? (bio.eyeH * 1.48) : 22;
  const eyeW = clamp(Math.round(18 * eyeScale * shapeMetrics.wMul), 11, 25);
  const eyeH = clamp(Math.round((dna ? 22 : baseBioH) * eyeScale * eyeAspect * shapeMetrics.hMul), 9, 27);
  const eyeSpacePx = dna ? Math.round(dna.eyeSpacing * 1.5) : 0;
  const eyeY = clamp(Math.round(6 + eyeYShift + (22 - eyeH) * 0.44), 3, 18);

  const leftCenter = 15.5 - eyeSpacePx;
  const rightCenter = 56.5 + eyeSpacePx;
  const lx = clamp(Math.round(leftCenter - eyeW * 0.5), 1, 32 - eyeW);
  const rx = clamp(Math.round(rightCenter - eyeW * 0.5), 40, W - 1 - eyeW);

  const dnaEyeTilt = dna ? dna.eyeTilt : 0;
  const eyeDetail = dna ? dna.eyeDetail : 'matte';
  const pupilShape = dna ? (dna.pupilShape || 'auto') : 'auto';
  const hiStyle = dna ? dna.highlightStyle : 'none';
  const hiScale = dna ? dna.highlightScale : 1.0;
  const dnaPupilScale = dna ? dna.pupilScale : 1.0;
  const dnaPupilAspect = dna ? dna.pupilAspect : 1.0;
  const dnaPupilX = dna ? dna.pupilX * 2.2 : 0;
  const dnaPupilY = dna ? dna.pupilY * 2.0 : 0;

  const uLinerStyle = dna ? dna.upperLinerStyle : 'none';
  const uLinerThick = clamp(Math.round(2.0 * (dna ? dna.upperLinerThick : 1.0)), 1, 4);
  const uLinerYOff = dna ? Math.round(dna.upperLinerY) : 0;
  const uLinerTilt = dna ? dna.upperLinerTilt : 0;

  const lLinerStyle = dna ? dna.lowerLinerStyle : 'none';
  const lLinerThick = clamp(Math.round(1.6 * (dna ? dna.lowerLinerThick : 1.0)), 1, 3);
  const lLinerYOff = dna ? Math.round(dna.lowerLinerY) : 0;

  const uLashStyle = dna ? dna.upperLashStyle : 'none';
  const lLashStyle = dna ? dna.lowerLashStyle : 'none';
  const cornerStyle = dna ? dna.eyeCornerStyle : 'none';
  const lashScale = dna ? dna.lashScale : 1.0;

  const eyes = [
    { side: -1, x: lx, w: eyeW, upperLid: p.upperLidL, lowerLid: p.lowerLidL, tilt: p.upperLidTiltL, lidStyle: p.lidStyleL },
    { side:  1, x: rx, w: eyeW, upperLid: p.upperLidR, lowerLid: p.lowerLidR, tilt: p.upperLidTiltR, lidStyle: p.lidStyleR },
  ];

  for (const e of eyes) {
    const uLid = clamp(e.upperLid, 0, 1);
    const lLid = clamp(e.lowerLid, 0, 1);
    const closedTotal = uLid + lLid;

    // 开心弯弯笑眼（使用玩家的上眼线色！）
    if (uLid >= 0.82 && e.lidStyle === 'happy') {
      const cy = eyeY + Math.round(eyeH * 0.54);
      const t = Math.max(2, uLinerThick);
      for (let col = 0; col < e.w; col++) {
        const u = col / Math.max(1, e.w - 1);
        const arch = -Math.sin(u * Math.PI) * Math.max(3, eyeH * 0.24);
        rect(e.x + col, Math.round(cy + arch), 1, t + 1, upperLinerCol);
      }
      continue;
    }

    // 单眼 Wink（使用玩家的上眼线色！）
    if (uLid >= 0.82 && e.lidStyle === 'wink') {
      const cy = eyeY + Math.round(eyeH * 0.50);
      const t = Math.max(2, uLinerThick);
      const span = Math.max(10, Math.round(e.w * 0.78));
      const halfSpan = Math.round(span * 0.55);
      for (let s = 0; s <= halfSpan; s++) {
        const frac = s / Math.max(1, halfSpan);
        const wx = e.side < 0 ? (e.x + 2 + s) : (e.x + e.w - 3 - s);
        const dy = Math.round((1 - frac) * 5.5);
        rect(wx, cy - dy, 2, t, upperLinerCol);
        rect(wx, cy + dy, 2, t, upperLinerCol);
      }
      continue;
    }

    // 预计算该眼每一列的上下眼睑真实像素边界（眼型轮廓 + 倾角 + 眨眼闭合！）
    const topEdge = new Int16Array(e.w);
    const botEdge = new Int16Array(e.w);
    const uBasePx = uLid * eyeH;
    const lBasePx = lLid * eyeH * 0.72;
    const totalUpperSlope = (e.tilt || 0) * 5.5 - dnaEyeTilt * 3.8;
    const lowerTiltSlope = dnaEyeTilt * 2.6;

    for (let col = 0; col < e.w; col++) {
      const uNorm = e.side < 0 ? (col / Math.max(1, e.w - 1)) : (1 - col / Math.max(1, e.w - 1)); // 0=外角, 1=内角
      const cuts = evalEyeShapeCuts(eyeShape, uNorm, eyeH);
      const tDrop = Math.round(uBasePx + cuts.topCut + (uNorm - 0.5) * totalUpperSlope);
      const bLift = Math.round(lBasePx + cuts.botCut + (0.5 - uNorm) * lowerTiltSlope);
      const ty = clamp(eyeY + Math.max(0, tDrop), eyeY, eyeY + eyeH);
      const by = clamp(eyeY + eyeH - Math.max(0, bLift), ty, eyeY + eyeH);
      topEdge[col] = ty;
      botEdge[col] = by;
    }

    // 卧蚕（下眼线 aegyo 模式下绘于眼眶外侧下方）
    if (lLinerStyle === 'aegyo' && uLid < 0.85) {
      for (let col = 2; col < e.w - 2; col++) {
        const ay = botEdge[col] + lLinerYOff;
        rect(e.x + col, ay, 1, 2, skinWarmHi);
        rect(e.x + col, ay + 2, 1, 1, rgbaStr(lowerLinerCol, 0.42));
      }
    }

    // ④-A 裁切到眼型多边形内绘制：眼白 + 瞳孔/双阶虹膜 + 独立高光！
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(e.x, topEdge[0]);
    for (let col = 0; col < e.w; col++) ctx.lineTo(e.x + col + 0.5, topEdge[col]);
    for (let col = e.w - 1; col >= 0; col--) ctx.lineTo(e.x + col + 0.5, botEdge[col]);
    ctx.closePath();
    ctx.clip();

    const drawPupilKernel = (pxCx, pyCy, baseW, baseH, shapeKind, col) => {
      if (shapeKind === 'none') return;
      const effW = Math.max(2, Math.round(baseW));
      const effH = Math.max(2, Math.round(baseH));
      if (shapeKind === 'pinpoint') {
        const s = Math.max(2, Math.min(4, Math.round(Math.min(effW, effH) * 0.55)));
        rect(pxCx - Math.floor(s / 2), pyCy - Math.floor(s / 2), s, s, col);
      } else if (shapeKind === 'slit') {
        const sw = Math.max(2, Math.round(effW * 0.36));
        const sh = Math.max(5, Math.round(effH * 1.25));
        rect(pxCx - Math.floor(sw / 2), pyCy - Math.floor(sh / 2), sw, sh, col);
        rect(pxCx - Math.floor(sw / 2) - 1, pyCy - Math.floor(sh * 0.25), sw + 2, Math.max(2, Math.round(sh * 0.5)), col);
      } else if (shapeKind === 'wide') {
        const ww = Math.max(5, Math.round(effW * 1.32));
        const wh = Math.max(2, Math.round(effH * 0.48));
        rect(pxCx - Math.floor(ww / 2), pyCy - Math.floor(wh / 2), ww, wh, col);
      } else if (shapeKind === 'oval') {
        const ow = Math.max(3, Math.round(effW * 0.72));
        const oh = Math.max(5, Math.round(effH * 1.18));
        rect(pxCx - Math.floor(ow / 2) + 1, pyCy - Math.floor(oh / 2), Math.max(1, ow - 2), oh, col);
        rect(pxCx - Math.floor(ow / 2), pyCy - Math.floor(oh / 2) + 1, ow, Math.max(2, oh - 2), col);
      } else if (shapeKind === 'diamond') {
        const rw = Math.max(2, Math.round(effW * 0.52));
        const rh = Math.max(2, Math.round(effH * 0.52));
        for (let dy = -rh; dy <= rh; dy++) {
          const span = Math.round((1 - Math.abs(dy) / (rh + 0.35)) * rw);
          if (span >= 0) rect(pxCx - span, pyCy + dy, span * 2 + 1, 1, col);
        }
      } else if (shapeKind === 'heart') {
        const hs = Math.max(2, Math.round(Math.min(effW, effH) * 0.52));
        rect(pxCx - hs, pyCy - Math.floor(hs * 0.7), hs, hs, col);
        rect(pxCx + 1, pyCy - Math.floor(hs * 0.7), hs, hs, col);
        rect(pxCx - hs, pyCy, hs * 2 + 1, Math.max(2, Math.round(hs * 0.65)), col);
        rect(pxCx - Math.floor(hs * 0.6), pyCy + Math.round(hs * 0.55), Math.max(3, Math.round(hs * 1.2)), Math.max(1, Math.round(hs * 0.55)), col);
        rect(pxCx - 1, pyCy + Math.round(hs * 1.0), 3, 1, col);
      } else if (shapeKind === 'star') {
        const sr = Math.max(3, Math.round(Math.min(effW, effH) * 0.62));
        rect(pxCx - sr, pyCy - 1, sr * 2 + 1, 3, col);
        rect(pxCx - 1, pyCy - sr, 3, sr * 2 + 1, col);
        rect(pxCx - Math.floor(sr * 0.6), pyCy - Math.floor(sr * 0.6), Math.max(2, Math.round(sr * 1.2)), Math.max(2, Math.round(sr * 1.2)), col);
      } else {
        // round
        const rw = Math.max(3, effW);
        const rh = Math.max(3, effH);
        rect(pxCx - Math.floor(rw / 2) + 1, pyCy - Math.floor(rh / 2), Math.max(1, rw - 2), rh, col);
        rect(pxCx - Math.floor(rw / 2), pyCy - Math.floor(rh / 2) + 1, rw, Math.max(1, rh - 2), col);
      }
    };

    const eIrisTop = e.side > 0 ? rIrisTop : irisTop;
    const eIrisBot = e.side > 0 ? rIrisBot : irisBot;
    const eIrisHi  = e.side > 0 ? rIrisHi  : irisHi;
    const pScale = clamp((p.pupilScale || 1.0) * dnaPupilScale, 0.45, 1.45);

    if (eyeDetail === 'dot' && p.eyeFx === 'none') {
      const dw = clamp(Math.round(9 * pScale), 4, e.w);
      const dh = clamp(Math.round(Math.min(12, eyeH) * pScale * dnaPupilAspect), 4, eyeH + 2);
      const dCx = clamp(Math.round(e.x + e.w * 0.5 + dnaPupilX + (p.pupilX || 0) * 3.8), e.x + 2, e.x + e.w - 2);
      const dCy = clamp(Math.round(eyeY + eyeH * 0.5 + dnaPupilY + (p.pupilY || 0) * 3.8), eyeY + 2, eyeY + eyeH - 2);
      const effDotShape = pupilShape === 'auto' ? 'round' : (pupilShape === 'none' ? 'round' : pupilShape);
      drawPupilKernel(dCx, dCy, dw, dh, effDotShape, eIrisTop);
      if (hiStyle !== 'none') {
        const hs = Math.max(1, Math.round(2 * hiScale));
        rect(dCx - Math.floor(dw * 0.25), dCy - Math.floor(dh * 0.25), hs, hs, hiCol);
      }
    } else {
      // 眼白底
      rect(e.x, eyeY, e.w, eyeH, sclera);

      const irisW = clamp(Math.round(e.w * 0.67 * pScale), 5, e.w + 2);
      const irisH = clamp(Math.round(eyeH * Math.min(1.12, pScale) * dnaPupilAspect), 5, eyeH + 4);
      const baseIx = e.x + Math.round((e.w - irisW) * (e.side < 0 ? 0.68 : 0.32)) + dnaPupilX;
      const maxShiftX = Math.max(3, Math.abs(e.w - irisW) + 2);
      const gazeShiftX = (p.pupilX || 0) * maxShiftX * (e.side < 0 ? (p.pupilX < 0 ? 1.0 : 0.42) : (p.pupilX > 0 ? 1.0 : 0.42));
      const ix = clamp(Math.round(baseIx + gazeShiftX), e.x - 2, e.x + e.w - irisW + 2);
      const baseIy = eyeY + Math.round((eyeH - irisH) * 0.5) + dnaPupilY;
      const iy = clamp(Math.round(baseIy + (p.pupilY || 0) * 5.8), eyeY - 4, eyeY + eyeH - Math.max(4, irisH - 4));
      const splitY = Math.round(irisH * 0.54);
      const irisCx = ix + Math.round(irisW * 0.5);
      const irisCy = iy + Math.round(irisH * 0.5);

      if (p.eyeFx === 'spiral') {
        const sx = e.x + 2, sy = eyeY + 2, sw = e.w - 4, sh = Math.min(16, eyeH - 4);
        rect(sx, sy, sw, 2, '#4a5a78'); rect(sx, sy + sh - 2, sw, 2, '#4a5a78');
        rect(sx, sy, 2, sh, '#4a5a78'); rect(sx + sw - 2, sy, 2, sh, '#4a5a78');
        rect(sx + 4, sy + 4, sw - 8, sh - 8, sclera);
        rect(sx + Math.round(sw * 0.5) - 2, sy + Math.round(sh * 0.5) - 2, 4, 4, ink);
      } else if (p.eyeFx === 'heart') {
        const hx = clamp(e.x + Math.round((e.w - 15) * 0.5) + Math.round(dnaPupilX + (p.pupilX || 0) * 2), e.x, e.x + Math.max(0, e.w - 15));
        const hy = eyeY + Math.round((eyeH - 15) * 0.5) + Math.round(dnaPupilY + (p.pupilY || 0) * 3);
        rect(hx + 2, hy,     5, 4, heartCol); rect(hx + 8, hy,     5, 4, heartCol);
        rect(hx,     hy + 3, 15, 5, heartCol);
        rect(hx + 2, hy + 8, 11, 3, heartCol);
        rect(hx + 4, hy + 11, 7, 2, heartCol);
        rect(hx + 6, hy + 13, 3, 2, heartCol);
        rect(hx + 3, hy + 3, 3, 3, heartHi);
      } else {
        // 虹膜主色双阶渲染（支持左右独立异色瞳）
        if (eyeDetail === 'round') {
          rect(ix + 1, iy, irisW - 2, splitY, eIrisTop);
          rect(ix, iy + 2, irisW, Math.max(2, splitY - 2), eIrisTop);
          rect(ix, iy + splitY, irisW, Math.max(2, irisH - splitY - 2), eIrisBot);
          rect(ix + 1, iy + irisH - 2, irisW - 2, 2, eIrisBot);
        } else if (eyeDetail === 'cat_slit') {
          rect(ix, iy, irisW, splitY, eIrisTop);
          rect(ix, iy + splitY, irisW, irisH - splitY, eIrisBot);
          rect(ix + 1, iy + irisH - 3, Math.max(2, irisW - 2), 2, eIrisHi);
        } else {
          rect(ix, iy, irisW, splitY, eIrisTop);
          rect(ix, iy + splitY, irisW, irisH - splitY, eIrisBot);
          if (eyeDetail === 'gloss') {
            rect(ix + 2, iy + irisH - 4, Math.max(3, irisW - 4), 2, eIrisHi);
          } else if (eyeDetail === 'ring') {
            rect(ix + 1, iy + irisH - 4, Math.max(3, irisW - 2), 3, eIrisHi);
          }
        }

        // ⑤-A 独立瞳孔内核形状（完全解耦虹膜材质！支持 圆/椭圆/竖瞳/横瞳/针点/桃心/星形/菱形/无核）
        const resolvedKernel = pupilShape !== 'auto'
          ? pupilShape
          : (eyeDetail === 'cat_slit' ? 'slit' : (eyeDetail === 'matte' ? 'none' : 'round'));
        if (resolvedKernel !== 'none') {
          const kW = Math.max(3, irisW * 0.48);
          const kH = Math.max(3, irisH * 0.44);
          drawPupilKernel(irisCx, irisCy, kW, kH, resolvedKernel, ink);
        }

        // ⑤-B 独立高光款式（受高光颜色/大小控制，且随情绪星光叠加！）
        const activeHi = p.eyeFx === 'star' ? 'star' : (hiStyle !== 'none' ? hiStyle : (p.eyeFx === 'glint' ? 'classic' : 'none'));
        const hs = Math.max(2, Math.round(3 * hiScale));
        if (activeHi === 'star') {
          const cx = ix + Math.round(irisW * 0.5);
          const cy = iy + Math.round(irisH * 0.42);
          rect(cx - 3, cy - 1, 7, 3, starCol);
          rect(cx - 1, cy - 3, 3, 7, starCol);
          rect(ix + irisW - 3, iy + irisH - 4, 2, 2, hiCol);
        } else if (activeHi === 'classic') {
          const cHs = Math.max(2, Math.round(2.4 * hiScale));
          rect(ix + 1, iy + 1, cHs, cHs, hiCol);
          rect(ix + irisW - 3, iy + irisH - 4, Math.max(1, Math.round(1.6 * hiScale)), Math.max(1, Math.round(1.6 * hiScale)), hiCol);
        } else if (activeHi === 'diamond') {
          const cx = ix + Math.round(irisW * 0.48);
          const cy = iy + Math.round(irisH * 0.34);
          const r = Math.max(2, Math.round(2.5 * hiScale));
          rect(cx - r, cy, r * 2 + 1, 1, hiCol);
          rect(cx, cy - r, 1, r * 2 + 1, hiCol);
          rect(cx - 1, cy - 1, 3, 3, hiCol);
          rect(ix + irisW - 3, iy + irisH - 4, 2, 2, irisHi);
        } else if (activeHi === 'heart') {
          const hx = ix + Math.max(1, Math.round(irisW * 0.20));
          const hy = iy + 2;
          rect(hx, hy, 2, 2, hiCol); rect(hx + 3, hy, 2, 2, hiCol);
          rect(hx, hy + 1, 5, 2, hiCol); rect(hx + 1, hy + 3, 3, 1, hiCol);
        } else if (activeHi === 'crescent') {
          rect(ix + 2, iy + 2, hs, Math.max(2, hs - 1), hiCol);
          rect(ix + 2, iy + irisH - 4, Math.max(4, irisW - 4), 2, hiCol);
        } else if (activeHi === 'ring_glint') {
          rect(ix + 2, iy + 2, hs, hs, hiCol);
          rect(ix + irisW - 3, iy + 3, 2, 2, hiCol);
          rect(ix + 2, iy + irisH - 4, 2, 2, hiCol);
          rect(ix + irisW - 3, iy + irisH - 4, 2, 2, irisHi);
        }
      }
    }
    ctx.restore();

    // 闭眼线（全闭合 flat 态）
    if (uLid >= 0.94 && e.lidStyle === 'flat') {
      const closeY = eyeY + Math.round(eyeH * 0.62);
      fillSkinClip(e.x, eyeY, e.w, eyeH);
      rect(e.x, closeY, e.w, Math.max(2, uLinerThick), upperLinerCol);
      rect(e.x + 3, closeY + Math.max(2, uLinerThick), Math.max(4, e.w - 6), 1, upperLinerCol);
      continue;
    }

    // ② 上眼线（严格附着在实时移动的上眼睑曲线 topEdge[col] 上；有明显轮廓的眼型自动勾勒上眼眶，3D 远看一眼分清！）
    const drawUpperLiner = (uLinerStyle !== 'none') || uLid > 0.14 || (shapeMetrics.autoLiner && eyeDetail !== 'dot');
    if (drawUpperLiner) {
      const baseT = (uLinerStyle === 'bold' || uLinerStyle === 'wing') ? Math.max(2, uLinerThick + 1)
        : (eyeShape === 'half_lid' && uLinerStyle === 'none' ? 2
          : (uLinerStyle === 'none' ? (shapeMetrics.autoLiner ? 1 : 2) : uLinerThick));
      for (let col = 0; col < e.w; col++) {
        const uNorm = e.side < 0 ? (col / Math.max(1, e.w - 1)) : (1 - col / Math.max(1, e.w - 1));
        const tiltShift = Math.round((0.5 - uNorm) * uLinerTilt * 2.5);
        const ly = clamp(topEdge[col] + uLinerYOff + tiltShift - (uLinerStyle === 'none' ? 0 : 1), 0, H - 2);
        const colT = (uLinerStyle === 'wing' || uLinerStyle === 'bold') && uNorm < 0.38 ? baseT + 1 : baseT;
        rect(e.x + col, ly, 1, colT, upperLinerCol);
        // 双眼皮褶皱线
        if (uLinerStyle === 'double' && uLid < 0.55 && col >= 2 && col <= e.w - 3) {
          rect(e.x + col, Math.max(0, ly - 3), 1, 1, rgbaStr(upperLinerCol, 0.55));
        }
      }
      // 眼尾延展（wing 外翘猫尾 / droop 下垂无辜尾）
      if (uLid < 0.78 && (uLinerStyle === 'wing' || uLinerStyle === 'droop')) {
        const outCol = e.side < 0 ? 0 : (e.w - 1);
        const outY = topEdge[outCol] + uLinerYOff;
        const dirX = e.side < 0 ? -1 : 1;
        const lift = uLinerStyle === 'wing' ? -1 : 1;
        const len = Math.max(3, Math.round(3.8 * (dna ? dna.upperLinerThick : 1.0)));
        for (let k = 1; k <= len; k++) {
          const wy = clamp(outY + Math.round(k * lift * (0.55 + Math.abs(uLinerTilt) * 0.45)), 0, H - 2);
          const wt = k <= 2 ? Math.max(2, baseT - 1) : 1;
          rect(e.x + outCol + dirX * k, wy, 1, wt, upperLinerCol);
        }
      }
    }

    // ③ 下眼线（附着在实时移动的下眼睑曲线 botEdge[col] 上！）
    if (lLinerStyle !== 'none' && lLinerStyle !== 'aegyo' && closedTotal < 0.90) {
      for (let col = 0; col < e.w; col++) {
        const uNorm = e.side < 0 ? (col / Math.max(1, e.w - 1)) : (1 - col / Math.max(1, e.w - 1)); // 0=外角, 1=内角
        if (lLinerStyle === 'half' && uNorm > 0.58) continue;
        if (lLinerStyle === 'subtle' && (uNorm < 0.12 || uNorm > 0.72)) continue;
        const ly = clamp(botEdge[col] + lLinerYOff - 1, 0, H - 2);
        const colAlpha = lLinerStyle === 'subtle' ? 0.58 : 0.95;
        rect(e.x + col, ly, 1, lLinerThick, rgbaStr(lowerLinerCol, colAlpha));
      }
    } else if (lLid > 0.25 && closedTotal < 0.96) {
      for (let col = 0; col < e.w; col++) rect(e.x + col, botEdge[col], 1, 1, skinShade);
    }

    // ④-B 内外眼角（锐利渐收内眼角 + 清晰外眼角上翘/平伸，随 lashScale 轻微放大！）
    if (cornerStyle !== 'none' && uLid < 0.80) {
      const inCol = e.side < 0 ? (e.w - 1) : 0;
      const outCol = e.side < 0 ? 0 : (e.w - 1);
      const inDir = e.side < 0 ? 1 : -1;
      const outDir = -inDir;
      const cLen = clamp(Math.round(2.8 * lashScale), 2, 4);
      if (cornerStyle === 'inner' || cornerStyle === 'both') {
        const iy0 = Math.round((topEdge[inCol] + botEdge[inCol]) * 0.5);
        rect(e.x + inCol, iy0 - 1, 2, 3, upperLinerCol);
        rect(e.x + inCol + inDir, iy0, 2, 2, upperLinerCol);
        rect(e.x + inCol + inDir * 2, iy0 + 1, Math.max(1, cLen - 1), 1, upperLinerCol);
        rect(e.x + inCol + inDir, iy0 + 2, 1, 1, rgbaStr(upperLinerCol, 0.55));
      }
      if (cornerStyle === 'outer' || cornerStyle === 'both') {
        const oy0 = Math.round(topEdge[outCol] + (botEdge[outCol] - topEdge[outCol]) * 0.32);
        const lift = dnaEyeTilt >= -0.05 ? -1 : 1;
        rect(e.x + outCol + outDir, oy0, 2, 2, upperLinerCol);
        rect(e.x + outCol + outDir * 2, oy0 + lift, 2, 2, upperLinerCol);
        if (cLen >= 3) rect(e.x + outCol + outDir * 3, oy0 + lift * 2, 1, 1, upperLinerCol);
      }
    }

    // ④-C 上睫毛（独立款式 + 自由上色 + 长度大小，随上眼睑眨眼同步，轮廓更清晰！）
    if (uLashStyle !== 'none' && uLid < 0.78) {
      const outCol = e.side < 0 ? 0 : (e.w - 1);
      const outDir = e.side < 0 ? -1 : 1;
      const lLen = clamp(Math.round(3.6 * lashScale), 2, 7);
      if (uLashStyle === 'soft') {
        for (const u of [0.06, 0.24, 0.42]) {
          const col = Math.round((e.side < 0 ? u : (1 - u)) * (e.w - 1));
          const y0 = topEdge[col] + uLinerYOff - 1;
          rect(e.x + col, y0 - lLen + 1, 2, lLen, lashCol);
          rect(e.x + col + outDir, y0 - lLen, 1, 2, lashCol);
        }
      } else if (uLashStyle === 'wing') {
        const y0 = topEdge[outCol] + uLinerYOff;
        for (let k = 0; k <= lLen + 1; k++) {
          rect(e.x + outCol + outDir * k, y0 - Math.round(k * 0.72), 2, k <= 2 ? 2 : 1, lashCol);
        }
        rect(e.x + outCol + outDir * Math.max(1, Math.floor(lLen * 0.5)), y0 - Math.round(lLen * 0.72) - 1, 2, 1, lashCol);
      } else if (uLashStyle === 'doll') {
        for (const u of [0.02, 0.22, 0.44, 0.66, 0.88]) {
          const col = Math.round((e.side < 0 ? u : (1 - u)) * (e.w - 1));
          const y0 = topEdge[col] + uLinerYOff - 1;
          const dx = u < 0.35 ? outDir : (u > 0.75 ? -outDir : 0);
          rect(e.x + col, y0 - lLen + 1, 2, lLen, lashCol);
          if (dx !== 0) rect(e.x + col + dx, y0 - lLen, 1, Math.max(2, lLen - 1), lashCol);
        }
      } else if (uLashStyle === 'anime') {
        const y0 = topEdge[outCol] + uLinerYOff;
        // 外角双束尖睫毛（经典二次元 Q 版大眼风，尖锐清晰！）
        for (let k = 0; k < lLen + 1; k++) {
          rect(e.x + outCol + outDir * (k + 1), y0 - Math.round(k * 0.82), 2, k < lLen ? 2 : 1, lashCol);
          rect(e.x + outCol + outDir * Math.max(1, k), y0 + 2 + Math.round(k * 0.40), 2, 1, lashCol);
        }
      }
    }

    // ④-D 下睫毛（独立款式 + 自由上色 + 长度大小，更醒目！）
    if (lLashStyle !== 'none' && uLid < 0.62) {
      const lLen = clamp(Math.round(2.8 * lashScale), 2, 5);
      const pts = lLashStyle === 'doll' ? [0.06, 0.26, 0.48, 0.70, 0.88] : [0.08, 0.28, 0.48];
      for (const u of pts) {
        const col = Math.round((e.side < 0 ? u : (1 - u)) * (e.w - 1));
        const y0 = botEdge[col] + lLinerYOff;
        if (lLashStyle === 'dots') {
          rect(e.x + col, y0 + 1, 2, 2, lashCol);
        } else {
          const flare = u < 0.25 ? (e.side < 0 ? -1 : 1) : 0;
          rect(e.x + col, y0, lLashStyle === 'doll' ? 2 : 1, lLen, lashCol);
          if (flare !== 0 && lLen >= 2) rect(e.x + col + flare, y0 + lLen - 1, 1, 2, lashCol);
        }
      }
    }

    // 动态泪珠附着在下眼睑缘
    if (p.faceFx === 'tear') {
      const tearY = botEdge[Math.floor(e.w * 0.5)] - 3;
      const tx = e.side < 0 ? (e.x + 2) : (e.x + e.w - 8);
      rect(tx, tearY, 6, 4, tearCol);
      rect(tx + 1, tearY + 4, 4, 3, tearCol);
      rect(tx + 1, tearY + 1, 2, 2, tearHi);
    }
  }

  // ⑥ 左右独立眉毛（7 款款式 + 自由眉色 + 大小 + 粗细比 + 上下 + 间距 + 旋转，融合 24 情绪！）
  const dnaBrowStyle = dna ? dna.browStyle : 'none';
  const hasDnaBrow = dnaBrowStyle !== 'none';
  const browWScale = dna ? dna.browScale : 1.0;
  const browThickScale = dna ? dna.browAspect : 1.0;
  const bW = clamp(Math.round((eyeW + 2) * browWScale * (dnaBrowStyle === 'short' ? 0.65 : 1.0)), 6, 26);
  const browSpacePx = dna ? Math.round(dna.browSpacing * 1.5) : 0;
  const brows = bio.skipDynamicBrow ? [] : [
    { side: -1, centerX: lx + eyeW * 0.5 - browSpacePx, vis: Math.max(p.browVisL, hasDnaBrow ? 0.95 : 0), yOff: (dna ? dna.browY * 0.8 : 0) + (p.browYL || 0) * 1.5, tilt: (dna ? dna.browTilt * 0.85 : 0) + (p.browTiltL || 0) },
    { side:  1, centerX: rx + eyeW * 0.5 + browSpacePx, vis: Math.max(p.browVisR, hasDnaBrow ? 0.95 : 0), yOff: (dna ? dna.browY * 0.8 : 0) + (p.browYR || 0) * 1.5, tilt: (dna ? dna.browTilt * 0.85 : 0) + (p.browTiltR || 0) },
  ];

  for (const b of brows) {
    if (b.vis < 0.25) continue;
    const bx = clamp(Math.round(b.centerX - bW * 0.5), 1, W - 1 - bW);
    const baseBy = clamp(eyeY - 4.2 - b.yOff * 1.35, 0, 10);
    if (dnaBrowStyle === 'dot' && p.browVisL < 0.5 && p.browVisR < 0.5) {
      const dw = clamp(Math.round(5 * browWScale), 3, 9);
      const dh = clamp(Math.round(3 * browThickScale), 2, 6);
      rect(Math.round(b.centerX - dw * 0.5), Math.round(baseBy), dw, dh, browCol);
      continue;
    }
    const slope = clamp(b.tilt, -1.25, 1.25) * 3.4;
    const baseThick = dnaBrowStyle === 'thick' ? 4.0 : (dnaBrowStyle === 'soft' && p.browVisL < 0.5 ? 1.8 : (b.vis > 0.7 ? 2.6 : 1.8));
    const thick = clamp(Math.round(baseThick * browThickScale), 1, 6);
    const archAmt = dnaBrowStyle === 'arch' ? 2.4 : (dnaBrowStyle === 'soft' ? 1.0 : 0);
    for (let col = 0; col < bW; col++) {
      const uNorm = b.side < 0 ? (col / Math.max(1, bW - 1)) : (1 - col / Math.max(1, bW - 1));
      const arch = -archAmt * Math.sin(uNorm * Math.PI);
      const py = clamp(Math.round(baseBy + (uNorm - 0.5) * slope + arch), 0, 11);
      const colThick = (dnaBrowStyle === 'arch' && uNorm < 0.22) ? Math.max(1, thick - 1) : thick;
      rect(bx + col, py, 1, colThick, browCol);
    }
  }

  // ⑧ 参数化嘴巴（9 款款式 + 自由唇色 + 上下 + 宽度大小 + 厚薄比例 + 弧度，融合 24 情绪与说话！）
  const dnaMouthStyle = dna ? dna.mouthStyle : 'none';
  const hasDnaMouth = dnaMouthStyle !== 'none';
  const emoActiveMouth = (p.mouthVis || 0) >= 0.20 || (p.mouthOpen || 0) >= 0.12;
  const mAspect = dna ? dna.mouthAspect : 1.0;
  const mOpen = clamp(
    (p.mouthOpen || 0) > 0.08 ? p.mouthOpen : (dnaMouthStyle === 'open_cute' && !emoActiveMouth ? 0.44 : 0),
    0, 1
  );
  const mVis = Math.max(p.mouthVis || 0, mOpen * 1.4, hasDnaMouth ? 1 : 0);

  if (mVis >= 0.20) {
    const cx = 36;
    const baseY = clamp(Math.round(33 + (dna ? dna.mouthY * 1.4 : 0)), 28, 38);
    let curve = emoActiveMouth ? (p.mouthCurve || 0) : (dna ? dna.mouthCurve : 0);
    if (!emoActiveMouth && dnaMouthStyle === 'pout') curve = -0.82;
    if (!emoActiveMouth && dnaMouthStyle === 'flat') curve = 0;
    const widthVal = emoActiveMouth ? (p.mouthWidth || 0.72) : (dna ? dna.mouthWidth : 0.72);
    const halfW = clamp(Math.round(widthVal * 8.4), 3, 13);
    const openPx = Math.round(mOpen * 7.8 * mAspect);
    const lineT = clamp(Math.round(2.2 * mAspect), 1, 4);
    const activeShape = (emoActiveMouth && p.mouthShape !== 'normal') ? p.mouthShape
      : (dnaMouthStyle === 'cat' ? 'cat'
        : dnaMouthStyle === 'smirk' ? 'smirk'
        : dnaMouthStyle === 'dot' ? 'dot'
        : dnaMouthStyle === 'lip_gloss' ? 'lip_gloss'
        : p.mouthShape);

    if (activeShape === 'dot' && openPx <= 1) {
      const dw = clamp(Math.round(4 * widthVal), 3, 7);
      rect(cx - Math.floor(dw / 2), baseY, dw, Math.max(2, lineT), mouthLineCol);
    } else if (activeShape === 'lip_gloss' && openPx <= 1) {
      const lipCol = (dna && dna.mouthColor) ? dna.mouthColor : '#e56f82';
      const lipDark = toneRgb(lipCol, 0.72);
      const lipHi = toneRgb(lipCol, 1.32);
      const lh = clamp(Math.round(4 * mAspect), 3, 6);
      rect(cx - halfW + 1, baseY - 1, halfW * 2 - 2, lh, lipCol);
      rect(cx - halfW, baseY + Math.floor(lh * 0.45), halfW * 2, 1, lipDark);
      rect(cx - Math.max(2, Math.floor(halfW * 0.5)), baseY + lh - 2, Math.max(3, Math.floor(halfW * 0.7)), 1, lipHi);
    } else if (activeShape === 'smirk' && openPx <= 1) {
      rect(cx - halfW + 1, baseY + 1, halfW + 3, lineT, mouthLineCol);
      rect(cx + 4, baseY - 1, Math.max(3, halfW - 3), lineT, mouthLineCol);
    } else if (activeShape === 'cat' && openPx <= 1) {
      const seg = Math.max(3, Math.round(halfW * 0.56));
      rect(cx - seg * 2, baseY - 1, 2, lineT, mouthLineCol);
      rect(cx - seg * 2 + 1, baseY + 1, seg, lineT, mouthLineCol);
      rect(cx - 1, baseY - 1, 2, lineT, mouthLineCol);
      rect(cx + 1, baseY + 1, seg, lineT, mouthLineCol);
      rect(cx + seg * 2 - 1, baseY - 1, 2, lineT, mouthLineCol);
    } else if (activeShape === 'wavy' && openPx <= 1) {
      for (let dx = -halfW; dx <= halfW; dx++) {
        const wy = baseY + Math.round(Math.sin((dx / Math.max(3, halfW)) * Math.PI * 2.2) * 1.6);
        rect(cx + dx, wy, 1, lineT, mouthLineCol);
      }
    } else if (openPx >= 2) {
      const topY = clamp(baseY - Math.round(openPx * 0.44), 26, H - 4);
      const botY = Math.min(H - 1, topY + openPx + 2);
      for (let dx = -halfW; dx <= halfW; dx++) {
        const u = dx / Math.max(1, halfW);
        const edgeRound = Math.round(u * u * (openPx >= 4 ? 2.0 : 1.0));
        const colTop = topY + (curve > 0.25 ? 0 : edgeRound);
        const colBot = Math.max(colTop + 1, botY - (curve < -0.25 ? 0 : edgeRound));
        rect(cx + dx, colTop, 1, colBot - colTop, mouthFillCol);
        if (colBot - colTop >= 4 && Math.abs(u) < 0.65) rect(cx + dx, colBot - 2, 1, 2, mouthTongue);
        if (activeShape === 'grin' && Math.abs(u) < 0.85) rect(cx + dx, colTop + 1, 1, 2, sclera);
      }
      rect(cx - halfW, topY - 1, halfW * 2 + 1, 1, mouthLineCol);
      rect(cx - halfW + 1, botY, Math.max(3, halfW * 2 - 1), 1, mouthLineCol);
      rect(cx - halfW - 1, topY, 1, Math.max(2, botY - topY), mouthLineCol);
      rect(cx + halfW + 1, topY, 1, Math.max(2, botY - topY), mouthLineCol);
    } else {
      for (let dx = -halfW; dx <= halfW; dx++) {
        const u = dx / Math.max(1, halfW);
        const bend = -curve * (u * u) * 3.2 + curve * 1.1;
        const py = clamp(Math.round(baseY + bend), 27, H - lineT - 1);
        rect(cx + dx, py, 1, lineT, mouthLineCol);
      }
    }
  }

  // ⑨-B 特色面纹贴饰（泪痣 / 美人痣 / 创可贴 / 星光 / 小爱心 / 十字创可贴，支持自定义色！）
  const mark = dna ? dna.faceMark : 'none';
  const markCol = (dna && dna.faceMarkColor) ? dna.faceMarkColor : '';
  if (mark === 'tear_mole_r') {
    rect(rx + eyeW - 5, Math.min(H - 4, eyeY + eyeH + 2), 3, 3, markCol || '#3a2b30');
  } else if (mark === 'mole_l') {
    rect(lx + 2, Math.min(H - 4, blushY + 3), 3, 3, markCol || '#3a2b30');
  } else if (mark === 'bandaid') {
    const bx = W - 16, by = clamp(blushY, 24, 33);
    rect(bx, by, 14, 6, markCol || '#f2c8a2');
    rect(bx, by, 14, 1, '#c99368');
    rect(bx, by + 5, 14, 1, '#c99368');
    rect(bx + 4, by + 1, 6, 4, '#fff2e4');
  } else if (mark === 'cross_patch') {
    const bx = W - 13, by = clamp(blushY - 1, 23, 31);
    rect(bx + 3, by, 3, 9, markCol || '#fff6ec');
    rect(bx, by + 3, 9, 3, markCol || '#fff6ec');
    rect(bx + 3, by + 3, 3, 3, '#f2c8a2');
  } else if (mark === 'star_cheek') {
    const sc = markCol || starCol;
    for (const sx of [4, W - 9]) {
      rect(sx, blushY + 2, 5, 1, sc);
      rect(sx + 2, blushY, 1, 5, sc);
      rect(sx + 1, blushY + 1, 3, 3, sc);
    }
  } else if (mark === 'heart_cheek') {
    const hc = markCol || heartCol;
    const hx = W - 11, hy = blushY;
    rect(hx, hy, 3, 3, hc); rect(hx + 4, hy, 3, 3, hc);
    rect(hx, hy + 2, 7, 3, hc); rect(hx + 1, hy + 5, 5, 1, hc); rect(hx + 2, hy + 6, 3, 1, hc);
  }

  // ⑩ 眼位联动眼镜（自动居中于当前 eyeY 与左右眼距 lx/rx，随眼动而不脱节！）
  const gStyle = dna ? dna.glassesStyle : 'none';
  if (gStyle && gStyle !== 'none') {
    const gFrame = dna.glassesColor || '#282c3a';
    const gFrameHi = toneRgb(gFrame, 1.38);
    const gLensCol = dna.glassesLensColor || '#98c8f4';
    const gLensAlpha = gStyle === 'sunglasses' ? Math.max(0.78, dna.glassesLensAlpha ?? 0.84) : clamp(dna.glassesLensAlpha ?? 0.22, 0, 0.92);
    const gScale = dna.glassesScale || 1.0;
    const gAspect = dna.glassesAspect || 1.0;
    const gCy = clamp(Math.round(eyeY + eyeH * 0.5 + (dna.glassesY || 0) * 1.1), 8, H - 10);
    const cxL = Math.round(lx + eyeW * 0.5);
    const cxR = Math.round(rx + eyeW * 0.5);
    const fw = clamp(Math.round((eyeW * 0.5 + 3.4) * gScale), 8, 15);
    const fh = clamp(Math.round((eyeH * 0.5 + 2.6) * gScale * gAspect), 6, 12);
    const thick = gStyle === 'sunglasses' ? 2.4 : 1.9;

    const drawOneLens = (cx, side) => {
      // 镜片半透填充 + 精致像素镜框
      for (let dy = -fh; dy <= fh; dy++) {
        for (let dx = -fw; dx <= fw; dx++) {
          const px = cx + dx, py = gCy + dy;
          if (px < 0 || px >= W || py < 0 || py >= H) continue;
          const nx = dx / fw;
          const ny = dy / fh;
          let inside = false, border = false;

          if (gStyle === 'round' || gStyle === 'monocle_r') {
            const d2 = nx * nx + ny * ny;
            inside = d2 <= 1.0;
            border = inside && d2 >= Math.pow(1 - thick / Math.min(fw, fh), 2);
          } else if (gStyle === 'heart') {
            const hx = Math.abs(nx) * 1.18;
            const hy = -ny * 1.12 + 0.14;
            const eq = Math.pow(hx * hx + hy * hy - 0.72, 3) - hx * hx * hy * hy * hy * 1.8;
            inside = eq <= 0.0;
            border = inside && eq >= -0.26;
          } else if (gStyle === 'cat_eye') {
            const outerLift = (side < 0 ? Math.max(0, -nx) : Math.max(0, nx)) * 0.34;
            const adjY = ny + outerLift;
            const corner = Math.abs(nx) + Math.max(0, adjY) * 0.35;
            inside = Math.abs(nx) <= 1.0 && adjY >= -1.0 && adjY <= 1.0 && corner <= 1.24;
            const bX = Math.abs(dx) >= fw - 1;
            const bTop = adjY <= -1.0 + (2.3 / fh);
            const bBot = adjY >= 1.0 - (1.8 / fh) || corner >= 1.08;
            border = inside && (bX || bTop || bBot);
          } else if (gStyle === 'half_rim') {
            const corner = Math.abs(nx) + Math.abs(ny);
            inside = Math.abs(nx) <= 1.0 && Math.abs(ny) <= 1.0 && corner <= 1.82;
            const bTop = dy <= -fh + 2;
            const bSide = Math.abs(dx) >= fw - 1 && dy <= 1;
            border = inside && (bTop || bSide);
          } else {
            // square / sunglasses
            const corner = Math.abs(nx) + Math.abs(ny);
            const cut = gStyle === 'sunglasses' ? 1.76 : 1.84;
            inside = Math.abs(nx) <= 1.0 && Math.abs(ny) <= 1.0 && corner <= cut;
            const bTop = dy <= -fh + (gStyle === 'sunglasses' ? 2 : 1);
            const bBot = dy >= fh - 1;
            const bSide = Math.abs(dx) >= fw - 1;
            border = inside && (bTop || bBot || bSide || corner >= cut - 0.16);
          }

          if (border) {
            rect(px, py, 1, 1, dy <= -fh + 1 ? gFrameHi : gFrame);
          } else if (inside && gLensAlpha > 0.02) {
            // 柔和半透镜片 + 斜向高光反光条！
            const isGlint = Math.abs((dx + dy) + Math.round(fw * 0.35)) <= 1 && dy < 1;
            rect(px, py, 1, 1, isGlint ? rgbaStr('#ffffff', Math.min(0.68, gLensAlpha + 0.30)) : rgbaStr(gLensCol, gLensAlpha));
          }
        }
      }
    };

    if (gStyle === 'monocle_r') {
      drawOneLens(cxR, 1);
      // 优雅单片镜垂链（沿右颊垂至边缘）
      const chainCol = gFrameHi;
      const chX = Math.min(W - 2, cxR + fw);
      for (let k = 0; k < 10; k++) {
        const px = Math.min(W - 1, chX + Math.floor(k / 4));
        const py = Math.min(H - 1, gCy + 2 + k);
        if (k % 2 === 0) rect(px, py, 1, 2, chainCol);
      }
    } else {
      drawOneLens(cxL, -1);
      drawOneLens(cxR, 1);
      // 鼻梁架（精准连接两镜框内侧）
      const bridgeL = cxL + fw - 1;
      const bridgeR = cxR - fw + 1;
      const bridgeY = gCy - Math.round(fh * 0.18);
      if (bridgeR >= bridgeL) {
        rect(bridgeL, bridgeY, bridgeR - bridgeL + 1, gStyle === 'sunglasses' ? 3 : 2, gFrame);
      }
      // 两侧镜腿（延伸至脸颊两侧边缘）
      const armY = gCy - Math.round(fh * 0.28);
      const leftOuter = cxL - fw;
      const rightOuter = cxR + fw;
      if (leftOuter > 0) rect(0, armY, leftOuter + 1, 2, gFrame);
      if (rightOuter < W - 1) rect(rightOuter, armY, W - rightOuter, 2, gFrame);
    }
  }

  // ⑪ 动态面部情绪特效（流汗 / 闪烁星芒）
  if (p.faceFx === 'sweat') {
    rect(W - 9, 2, 4, 7, sweatCol);
    rect(W - 10, 5, 6, 5, sweatCol);
    rect(W - 8, 3, 2, 3, sclera);
  } else if (p.faceFx === 'sparkle') {
    rect(2, 3, 5, 1, starCol); rect(4, 1, 1, 5, starCol);
    rect(W - 7, 3, 5, 1, starCol); rect(W - 5, 1, 1, 5, starCol);
  }
}

export function getEmotionRecipe(emotionId) {
  return PIXEL_EMOTION_RECIPES[emotionId] || PIXEL_EMOTION_RECIPES.neutral;
}

export function getEmotionFaceParams(emotionId) {
  return resolveRecipeParams(emotionId);
}

// =========================================================================
// 20×12 实时像素面部缩略图生成器（编辑形象与造型工坊共用，所见即所得无文字）
// =========================================================================
const _FACE_THUMB_CACHE = new Map();
let _FACE_THUMB_SRC_CV = null;
let _FACE_THUMB_SRC_CTX = null;
const _NEUTRAL_THUMB_PARAMS = Object.freeze({
  upperLidL: 0, upperLidR: 0, lowerLidL: 0, lowerLidR: 0,
  gazeX: 0, gazeY: 0, browVisL: 0, browVisR: 0,
  mouthVis: 0, mouthOpen: 0, blush: 0, blushStyle: '',
  eyeFx: '', faceFx: '', lidStyleL: '', lidStyleR: '',
});

function ensureFaceThumbScratch() {
  if (!_FACE_THUMB_SRC_CV) {
    _FACE_THUMB_SRC_CV = document.createElement('canvas');
    _FACE_THUMB_SRC_CV.width = FACE_CANVAS_W;
    _FACE_THUMB_SRC_CV.height = FACE_CANVAS_H;
    _FACE_THUMB_SRC_CTX = _FACE_THUMB_SRC_CV.getContext('2d');
  }
  _FACE_THUMB_SRC_CTX.imageSmoothingEnabled = false;
  return { cv: _FACE_THUMB_SRC_CV, ctx: _FACE_THUMB_SRC_CTX };
}

function drawNoneCornerPip(g, w, h) {
  const r = 5;
  const cx = w - 7;
  const cy = 7;
  g.save();
  g.fillStyle = 'rgba(28, 42, 62, 0.72)';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(cx - 2.4, cy - 2.4); g.lineTo(cx + 2.4, cy + 2.4);
  g.moveTo(cx + 2.4, cy - 2.4); g.lineTo(cx - 2.4, cy + 2.4);
  g.stroke();
  g.restore();
}

export function renderFacePresetThumbDataUrl(presetId, opts = {}) {
  if (typeof document === 'undefined') return '';
  const preset = FACE_DNA_PRESETS[presetId];
  if (!preset) return '';
  const skin = opts.skinColor || '#f6cca5';
  const key = `preset:${presetId}:${skin}`;
  if (_FACE_THUMB_CACHE.has(key)) return _FACE_THUMB_CACHE.get(key);

  const { cv, ctx } = ensureFaceThumbScratch();
  const dna = normalizeFaceDNA({ ...preset.dna, customized: true, skinColor: skin });
  renderParametricPixelFace(ctx, _NEUTRAL_THUMB_PARAMS, { skinHex: skin, irisTop: '#242632', irisBot: '#46506a' }, true, dna);

  const out = document.createElement('canvas');
  out.width = 60; out.height = 36;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, 0, 0, FACE_CANVAS_W, FACE_CANVAS_H, 0, 0, 60, 36);
  const url = out.toDataURL('image/png');
  if (_FACE_THUMB_CACHE.size > 180) _FACE_THUMB_CACHE.clear();
  _FACE_THUMB_CACHE.set(key, url);
  return url;
}

export function renderFacePartThumbDataUrl(kind, value, opts = {}) {
  if (typeof document === 'undefined') return '';
  const skin = opts.skinColor || '#f6cca5';
  const iris = opts.irisColor || '#262b3a';
  const iris2 = opts.irisColor2 || '';
  const brow = opts.browColor || '#2c221e';
  const blush = opts.blushColor || '#f0768a';
  const markCol = opts.faceMarkColor || '';
  const gCol = opts.glassesColor || '#242a38';
  const gLens = opts.glassesLensColor || '#98c8f4';
  const key = `part:${kind}:${value}:${skin}:${iris}:${iris2}:${brow}:${blush}:${markCol}:${gCol}:${gLens}`;
  if (_FACE_THUMB_CACHE.has(key)) return _FACE_THUMB_CACHE.get(key);

  const { cv, ctx } = ensureFaceThumbScratch();
  const base = createDefaultFaceDNA();
  base.customized = true;
  base.skinColor = skin;
  base.browStyle = 'none';
  base.blushStyle = 'none';
  base.blushStrength = 0;
  base.faceMark = 'none';
  base.glassesStyle = 'none';
  base.mouthStyle = 'none';
  base.noseStyle = 'none';
  base.highlightStyle = 'none';
  base.irisColor = iris;
  if (iris2) base.irisColor2 = iris2;

  let sx = 0, sy = 0, sw = FACE_CANVAS_W, sh = FACE_CANVAS_H;
  let outW = 60, outH = 36;
  let showNonePip = false;

  if (kind === 'eyeShape') {
    base.eyeShape = value;
    base.eyeDetail = 'matte';
    base.upperLinerStyle = value === 'round' ? 'none' : 'thin';
    base.highlightStyle = value === 'almond' ? 'classic' : 'none';
    sx = 1; sy = 2; sw = 18; sh = 9; outW = 54; outH = 27;
  } else if (kind === 'eyeDetail') {
    base.eyeShape = 'classic';
    base.eyeDetail = value;
    base.eyeScale = value === 'dot' ? 0.90 : 1.0;
    sx = 1; sy = 2; sw = 18; sh = 9; outW = 54; outH = 27;
  } else if (kind === 'highlightStyle') {
    base.eyeShape = 'classic';
    base.eyeDetail = 'matte';
    base.irisColor = opts.irisColor || '#2e4472';
    base.highlightStyle = value;
    sx = 1; sy = 2; sw = 18; sh = 9; outW = 54; outH = 27;
    showNonePip = value === 'none';
  } else if (kind === 'browStyle') {
    base.eyeShape = 'classic';
    base.irisColor = '#8c7a74';
    base.browStyle = value;
    base.browColor = brow;
    sx = 1; sy = 0; sw = 18; sh = 9; outW = 54; outH = 27;
    showNonePip = value === 'none';
  } else if (kind === 'blushStyle') {
    base.eyeShape = 'classic';
    base.irisColor = '#7d6e6a';
    base.blushStyle = value;
    base.blushColor = blush;
    base.blushStrength = value === 'none' ? 0 : 0.78;
    showNonePip = value === 'none';
  } else if (kind === 'faceMark') {
    base.eyeShape = 'classic';
    base.irisColor = '#7d6e6a';
    base.faceMark = value;
    base.faceMarkColor = markCol;
    showNonePip = value === 'none';
  } else if (kind === 'glassesStyle') {
    base.eyeShape = 'classic';
    base.irisColor = '#7d6e6a';
    base.glassesStyle = value;
    base.glassesColor = gCol;
    base.glassesLensColor = gLens;
    base.glassesLensAlpha = value === 'sunglasses' ? 0.82 : 0.28;
    showNonePip = value === 'none';
  }

  renderParametricPixelFace(ctx, _NEUTRAL_THUMB_PARAMS, { skinHex: skin, irisTop: base.irisColor, irisBot: base.irisColor2 || base.irisColor, browHex: brow }, true, normalizeFaceDNA(base));

  const out = document.createElement('canvas');
  out.width = outW; out.height = outH;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, sx, sy, sw, sh, 0, 0, outW, outH);
  if (showNonePip) drawNoneCornerPip(g, outW, outH);

  const url = out.toDataURL('image/png');
  if (_FACE_THUMB_CACHE.size > 180) _FACE_THUMB_CACHE.clear();
  _FACE_THUMB_CACHE.set(key, url);
  return url;
}
