/**
 * 热血系列统一像素氛围图标 & 情绪反应引擎（Nekketsu Pixel Emotes v1.0）
 *
 * 画风与 `nekketsu-sprite-rig.js` 100% 统一：
 * - 同款 1px 暖黑像素外描边（#1d1410）+ 高对比三阶赛璐珞亮色，像素格严丝合缝；
 * - 8 大经典漫画/热血像素氛围图标（均带 2~4 帧生动循环动画）：
 * 1. `vein` 生气青筋暴起（💢 脉冲跳动）
 * 2. `sweat` 流汗大汗滴（💧 沿额角滑落滴下）
 * 3. `star` 获得道具/得分闪亮小星星（✨ 双星闪烁飘升）
 * 4. `happy` 开心爱心/音符（♥ / ♪ 欢快上下弹跳）
 * 5. `shock` 惊吓漫画电击感叹号（❗ 炸裂弹出）
 * 6. `fire` 斗志爆燃小火苗（🔥 跳动燃烧）
 * 7. `dizzy` 晕眩旋转金星（💫 绕头旋转）
 * 8. `question` 疑惑小问号（❓ 校园互动/NPC 聊天气泡）
 *
 * 同时为 2D 热血大运动会（自动战斗/道具/受击/受身反应）与 3D 北航大地图（主角一键情绪触发 + 全校 NPC 鲜活氛围反应）共用
*/

export const EMOTE_CATALOG = [
  { id: 'vein',     label: '生气', icon: '💢', expr: 'angry',  duration: 95,  hotkey: '1' },
  { id: 'sweat',    label: '流汗', icon: '💧', expr: 'effort', duration: 90,  hotkey: '2' },
  { id: 'star',     label: '闪星', icon: '✨', expr: 'starry', duration: 100, hotkey: '3' },
  { id: 'happy',    label: '开心', icon: '😄', expr: 'happy',  duration: 100, hotkey: '4' },
  { id: 'shock',    label: '惊吓', icon: '❗', expr: 'shock',  duration: 80,  hotkey: '5' },
  { id: 'cry',      label: '委屈', icon: '😭', expr: 'cry',    duration: 100, hotkey: '6' },
  { id: 'fire',     label: '燃起', icon: '🔥', expr: 'fierce', duration: 95,  hotkey: '7' },
  { id: 'question', label: '疑惑', icon: '❓', expr: 'smug',   duration: 90,  hotkey: '8' },
];

export const EMOTE_META_BY_ID = Object.fromEntries(EMOTE_CATALOG.map((e) => [e.id, e]));

// 统一暖黑像素描边与配色表（与 nekketsu-sprite-rig.js 完美一致）
const EMOTE_PAL = {
  K: [28, 20, 16],    // 1px 暖黑描边
  W: [255, 253, 246], // 纯白高光
  R: [238, 58, 52],   // 青筋/爱心主红
  r: [176, 30, 34],   // 深红暗影
  P: [255, 132, 156], // 甜美粉红
  C: [86, 224, 255],  // 清透汗滴青蓝
  c: [42, 158, 214],  // 汗滴深蓝暗影
  Y: [255, 226, 72],  // 亮金星芒
  O: [255, 146, 42],  // 暖橙星边/火焰
  G: [255, 246, 170], // 浅黄星核
};

// 每套氛围图标均提供 2 帧手绘点阵（自带 1px K 描边，直接贴进角色像素网格）
const EMOTE_FRAMES = {
  // 1. 经典漫画「青筋暴起 💢」（小脉冲 ↔ 大跳动）
  vein: [
    [
      '..KK..KK..',
      '.KRK..KRK.',
      'KKRKKKKRKK',
      '.KRK..KRK.',
      '..KK..KK..',
      '.KRK..KRK.',
      'KKRKKKKRKK',
      '.KRK..KRK.',
      '..KK..KK..',
    ],
    [
      '..KKK..KKK..',
      '.KRWK..KWRK.',
      'KKRRKKKKRRKK',
      'KRRKK..KKRRK',
      '.KK......KK.',
      'KRRKK..KKRRK',
      'KKRRKKKKRRKK',
      '.KWRK..KRWK.',
      '..KKK..KKK..',
    ],
  ],

  // 2. 经典热血「大汗滴 💧」（悬滴 ↔ 下坠拉长）
  sweat: [
    [
      '...KK...',
      '..KCK...',
      '.KCWCK..',
      '.KCCcK..',
      'KCCWccK.',
      'KCCCccK.',
      '.KcccK..',
      '..KKK...',
    ],
    [
      '........',
      '...KK...',
      '..KCK...',
      '..KCK...',
      '.KCWCK..',
      'KCCWccK.',
      'KCCCccK.',
      '.KcccK..',
      '..KKK...',
    ],
  ],

  // 3. 获得道具/得分「闪亮双星 ✨」（大星闪耀 ↔ 交叉闪烁）
  star: [
    [
      '....KK......',
      '...KYK..KK..',
      '.KKYWYKKYK..',
      'KKYWWWYKK...',
      '.KKYOYKK....',
      '...KOK...KK.',
      '....KK..KYWK',
      '.........KK.',
    ],
    [
      '.....KK.....',
      '....KGYK....',
      '..KKYWWYKK..',
      '.KYWWWWWYYK.',
      '..KKYOOYKK..',
      '.KK.KOOK....',
      'KYK..KK.....',
      '.KK.........',
    ],
  ],

  // 4. 开心「双色爱心 & 音符 ♥♪」（轻弹跳）
  happy: [
    [
      '.KKK..KKK.',
      'KRPRKKRPRK',
      'KPRRRRRRPK',
      'KRRRRRRRRK',
      '.KRRRRrrK.',
      '..KRRrrK..',
      '...KrrK...',
      '....KK....',
    ],
    [
      '..KKK..KKK..',
      '.KRWPKKPRRK.',
      'KPWPRRRRRRPK',
      'KRRRRRRRRRRK',
      '.KRRRRRRrrK.',
      '..KRRRRrrK..',
      '...KRRrrK...',
      '....KrrK....',
      '.....KK.....',
    ],
  ],

  // 5. 惊吓「漫画电击感叹号 ❗」（爆发闪烁）
  shock: [
    [
      '..KKKK..',
      '.KYYYYK.',
      '.KYWWYK.',
      '.KYOOYK.',
      '..KOYK..',
      '..KKKK..',
      '..KRYK..',
      '..KKKK..',
    ],
    [
      'K..KKKK..K',
      '.KKRYYRKK.',
      '..KYWWYK..',
      '..KROORK..',
      '...KORK...',
      '.K.KKKK.K.',
      '...KYYK...',
      '...KKKK...',
    ],
  ],

  // 6. 委屈/爆哭「溅落小泪珠 😭」
  cry: [
    [
      '..KK....',
      '.KCWK...',
      '.KCCcK..',
      '..KKK...',
      '....KK..',
      '...KCWK.',
      '...KccK.',
      '....KK..',
    ],
    [
      '....KK..',
      '...KCWK.',
      '...KccK.',
      '....KK..',
      '.KK.....',
      'KCWK....',
      'KCCcK...',
      '.KKK....',
    ],
  ],

  // 7. 斗志爆燃「跳跃小火苗 🔥」
  fire: [
    [
      '....KK....',
      '...KORK...',
      '..KROORK..',
      '.KROYYORK.',
      '.KROYWORK.',
      '.KRYYYYRK.',
      '..KROORK..',
      '...KKKK...',
    ],
    [
      '...KK.....',
      '..KORK.KK.',
      '.KROORKORK',
      '.KROYYOORK',
      'KROYWYYORK',
      '.KRYYYYRK.',
      '..KROORK..',
      '...KKKK...',
    ],
  ],

  // 8. 疑惑「小问号 ❓」
  question: [
    [
      '.KKKKK..',
      'KYWWWYK.',
      'KYKKOYK.',
      '..KKOYK.',
      '..KOYK..',
      '..KKKK..',
      '..KYYK..',
      '..KKKK..',
    ],
    [
      '........',
      '.KKKKK..',
      'KYWWWYK.',
      'KYKKOYK.',
      '..KKOYK.',
      '..KOYK..',
      '..KKKK..',
      '..KYYK..',
      '..KKKK..',
    ],
  ],
};

const EMOTE_ICON_CACHE = new Map();

/**
 * 离屏缓存单个 1px 描边像素氛围图标 Canvas（供 FC 原版 / 2D 通用叠加绘制）
*/
export function getEmoteIconCanvas(emoteKind, phase = 0) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const frames = EMOTE_FRAMES[emoteKind];
  if (!frames || !frames.length) return null;
  const fIdx = Math.abs(Math.floor(phase)) % frames.length;
  const key = `${emoteKind}|${fIdx}`;
  let cv = EMOTE_ICON_CACHE.get(key);
  if (cv) return cv;
  const rows = frames[fIdx];
  const w = rows[0].length;
  const h = rows.length;
  cv = document.createElement('canvas');
  if (!cv || typeof cv.getContext !== 'function') return null;
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') return null;
  const img = ctx.createImageData(w, h);
  if (!img || !img.data) return null;
  for (let r = 0; r < h; r++) {
    const line = rows[r];
    for (let c = 0; c < w; c++) {
      const col = EMOTE_PAL[line[c]];
      if (!col) continue;
      const o = (r * w + c) * 4;
      img.data[o] = col[0];
      img.data[o + 1] = col[1];
      img.data[o + 2] = col[2];
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  EMOTE_ICON_CACHE.set(key, cv);
  return cv;
}

/**
 * 为任意 2D 赛事角色触发一次情绪图标 + 可选夸夸张表情覆写（纯状态操作，Node 安全）
*/
export function triggerFighterEmote(f, kind, durationFrames = 56, exprOverride = null) {
  if (!f || !kind) return;
  const meta = EMOTE_META_BY_ID[kind];
  f.emoteKind = kind;
  f.emoteTimer = Math.max(12, durationFrames || meta?.duration || 56);
  f.emoteMaxTimer = f.emoteTimer;
  if (exprOverride || meta?.expr) {
    f.exprOverride = exprOverride || meta.expr;
    f.exprTimer = Math.max(12, Math.round(f.emoteTimer * 0.85));
  }
}

/**
 * 每帧推进角色情绪计时器，并自动处理低血量流汗 / 加速爆燃等持续状态反应
*/
export function stepFighterEmoteTimers(f) {
  if (!f) return;
  if (f.emoteTimer > 0) {
    f.emoteTimer--;
    if (f.emoteTimer <= 0) f.emoteKind = null;
  }
  if (f.exprTimer > 0) {
    f.exprTimer--;
    if (f.exprTimer <= 0) f.exprOverride = null;
  }
}

/**
 * 解析当前角色应显示的最终氛围图标（显式触发优先 → 持续状态兜底）
*/
export function resolveActiveEmote(f, frame = 0) {
  if (!f) return null;
  // 仅保留显式短时高光反馈（如吃药/夺冠），彻底取消全模式受击/爬杆/急停自动挂头顶感叹号与汗滴图标
  if (f.emoteKind === 'star' && f.emoteTimer > 0) {
    return { kind: 'star', phase: Math.floor((f.animTimer ?? frame) / 8) % 2 };
  }
  return null;
}

