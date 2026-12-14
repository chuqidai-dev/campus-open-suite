import * as THREE from '../../../vendor/three/build/three.module.js';
import { tr, onLangChange } from '../../community-system/client/i18n.js';
import { trackFeature } from '../../art-engine/src/campus-analytics.js';
import { createIdentityEl } from '../../avatar-studio/src/pixel-identity.js';

/**
 * 北航体能锻炼走廊 · 7 大关卡逐关 QTE 互动挑战与 3D 过关/跌落动画系统
 * 走廊范围：CORR_CX = -3.0，6 条跑道中心 X = -3.0 - 4.35 + lane * 1.74，由北 (-Z) 向南 (+Z) 挑战：
 * 1. 翻越斜坡 (Z = -65) —— 精准节奏条 [Space / 触控大键]
 * 2. 荡过云梯 (Z = -42) —— 交替抓杠 [A → D → A → D / 触控左右双键]
 * 3. 踏过梅花桩 (Z = -18) —— 步点连招 [A → D → W / 触控三键]
 * 4. 助跑跨水坑 (Z = +8) —— 精准起跳条 [Space / 触控大键]（失败落水溅水花）
 * 5. 匍匐钻涵洞 (Z = +32) —— 快速连打 [Space × 5 / 触控连点]
 * 6. 攀越高墙 (Z = +56) —— 攀爬连招 [W → Space → W / 触控双键]
 * 7. 钻跨高低杆 (Z = +74~78.5) —— 滑钻+飞跨 [S → Space / 触控双键]
*/

const CORR_CX = -3.0;
const LANE_XS = Array.from({ length: 6 }, (_, i) => CORR_CX - 4.35 + i * 1.74);
const CULVERT_XS = Array.from({ length: 4 }, (_, i) => CORR_CX - 3.9 + i * 2.6);

// 体能走廊真实 3D 围栏精确范围（与 playground-scene.js 东西围网 X∈[-9.5,+5.2]、南北门围栏 Z∈[-89.2,+89.2] 完全一致）
const CORR_FENCE = { minX: -9.5, maxX: 5.2, minZ: -89.2, maxZ: 89.2 };
// 北门 5 条闸机通行通道中心 X（精确居中于 playground-scene.js 6 组摆闸机柜之间，避免角色穿入机箱）
const TURNSTILE_PASS_XS = [-5.56, -4.28, -3.00, -1.72, -0.44];
// 北门闸机锁停点 / 触发线 / 离开退回门外点 / 完赛后南门离场缓冲区
const KIOSK_GATE_Z = -87.85;
const KIOSK_TRIGGER_Z = -88.4;
const KIOSK_EXIT_NORTH_Z = -91.8;
const FINISH_SAFE_MIN_Z = 79.5;
// 北门刷卡打卡机外围榜单展示区（走近门外可预览排行榜，抵达闸机即锁停选难度）
const KIOSK_ZONE = { minX: -9.5, maxX: 4.5, minZ: -93.8, maxZ: -74.0 };
const AUTO_RUN_SPEED = 18.0; // 三档难度统一全自动奔跑速度（m/s），玩家只需专注类劲舞团按键 QTE
// 四向方向键池 + 全序列按键池（空格不再强制放末尾或必出现，可自由穿插在任意位，也可整关纯方向无空格）
const DIR_KEY_POOL = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const QTE_KEY_POOL = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
const OPPOSITE_DIR = {
  KeyW: 'KeyS',
  KeyS: 'KeyW',
  KeyA: 'KeyD',
  KeyD: 'KeyA',
};

// 模块私有状态表（避免在实例属性或 DOM 中暴露明文按键序列）
const _STAGE_SECRET_STORE = new WeakMap();

function deriveClientMaskBytes(runToken, nonce, stageIdx, salt, tag, len) {
  const seed = `${salt || ''}:${runToken}:${nonce}:${stageIdx}:${tag}`;
  const out = new Uint8Array(len);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  for (let i = 0; i < len; i++) {
    h ^= (h << 13) >>> 0;
    h ^= (h >>> 17) >>> 0;
    h ^= (h << 5) >>> 0;
    out[i] = (h >>> 0) & 0xff;
  }
  return out;
}

function decodeServerStagePayload(runToken, nonce, stageIdx, salt, b64) {
  if (!runToken || !nonce || !b64 || typeof b64 !== 'string') return null;
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xff;
    const mask = deriveClientMaskBytes(runToken, nonce, stageIdx, salt, 'td_v4', bytes.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] ^= mask[i];
    const txt = new TextDecoder().decode(bytes);
    const obj = JSON.parse(txt);
    if (!obj || typeof obj !== 'object') return null;
    if (obj.m === 'img' && typeof obj.img === 'string' && Number(obj.n) > 0) {
      return {
        idx: Number(obj.i) || stageIdx,
        mode: 'img',
        blind: true,
        keyCount: Number(obj.n),
        img: obj.img,
        w: Number(obj.w) || 400,
        ht: Number(obj.ht) || 72,
        decoyKeys: Array.isArray(obj.d) ? obj.d.map(String) : [],
      };
    }
    if (!Array.isArray(obj.k) || !Array.isArray(obj.r)) return null;
    return {
      idx: Number(obj.i) || stageIdx,
      mode: String(obj.m || 'rhythm'),
      blind: false,
      keys: obj.k.map(String),
      reverseMask: obj.r.map((v) => Boolean(v)),
      decoyKeys: Array.isArray(obj.d) ? obj.d.map(String) : [],
    };
  } catch {
    return null;
  }
}

function encodeClientTelemetry(runToken, nonce, stageIdx, salt, payloadObj) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    const mask = deriveClientMaskBytes(runToken, nonce, stageIdx, salt, 'c_v4', bytes.length);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode((bytes[i] ^ mask[i]) & 0xff);
    }
    return btoa(bin);
  } catch {
    return '';
  }
}

function detectAutomationEnv() {
  try {
    if (typeof navigator !== 'undefined' && navigator.webdriver === true) return true;
    if (typeof window !== 'undefined') {
      if (
        window.__playwright ||
        window.__pw_manual ||
        window.__puppeteer_evaluation_script__ ||
        window.domAutomation ||
        window.domAutomationController ||
        window.callPhantom ||
        window._phantom
      ) {
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      const docKeys = Object.keys(document);
      for (let i = 0; i < docKeys.length; i++) {
        if (docKeys[i].startsWith('$cdc_') || docKeys[i].startsWith('$wdc_')) return true;
      }
    }
  } catch {}
  return false;
}

function drawVectorArrow(ctx, dir, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const rot = dir === 'KeyW' ? 0 : (dir === 'KeyD' ? Math.PI * 0.5 : (dir === 'KeyS' ? Math.PI : -Math.PI * 0.5));
  ctx.rotate(rot);
  const s = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.92, s * 0.05);
  ctx.lineTo(s * 0.34, s * 0.05);
  ctx.lineTo(s * 0.34, s);
  ctx.lineTo(-s * 0.34, s);
  ctx.lineTo(-s * 0.34, s * 0.05);
  ctx.lineTo(-s * 0.92, s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRhythmCanvas(canvas, keys, reverseMask, seqIdx, { touchMode = false, wrongFlash = false, jitterSeed = 1, hell = false } = {}) {
  if (!canvas || !Array.isArray(keys) || !keys.length) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isHell = hell || keys.length >= 9;
  const isLong = keys.length >= 6;
  const gap = isHell ? 5 : (isLong ? 6 : 8);
  const chipH = isHell ? 38 : (isLong ? 42 : 46);
  const dirW = isHell ? 38 : (isLong ? 40 : 46);
  const spaceW = isHell ? 48 : (isLong ? 54 : 64);
  const rowBreak = isHell ? Math.ceil(keys.length / 2) : keys.length;
  const rows = [];
  for (let start = 0; start < keys.length; start += rowBreak) {
    rows.push(keys.slice(start, start + rowBreak).map((k, offset) => ({ k, idx: start + offset, cw: k === 'Space' ? spaceW : dirW })));
  }

  const padX = 6;
  const padY = 5;
  const rowGap = 6;
  const rowWidths = rows.map((r) => r.reduce((a, b) => a + b.cw, 0) + gap * (r.length - 1));
  const totalW = Math.max(...rowWidths) + padX * 2;
  const totalH = rows.length * chipH + (rows.length - 1) * rowGap + padY * 2;

  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  canvas.width = Math.round(totalW * dpr);
  canvas.height = Math.round(totalH * dpr);
  canvas.style.width = `${totalW}px`;
  canvas.style.height = `${totalH}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, totalW, totalH);

  // 防 OCR/防模板哈希斜纹 + 微妙干扰弧（人眼完全无扰，彻底破坏简单截图匹配外挂）
  ctx.strokeStyle = isHell ? 'rgba(183, 140, 255, 0.10)' : 'rgba(82, 200, 242, 0.065)';
  ctx.lineWidth = 1;
  const texOff = (jitterSeed * 7) % 14;
  for (let gx = -totalH + texOff; gx < totalW + totalH; gx += 13) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx + totalH * 0.55, totalH);
    ctx.stroke();
  }
  ctx.strokeStyle = isHell ? 'rgba(255, 107, 168, 0.11)' : 'rgba(110, 220, 255, 0.05)';
  for (let a = 0; a < 2; a++) {
    const sy = padY + ((jitterSeed * (a + 3) * 11) % Math.max(8, totalH - padY * 2));
    ctx.beginPath();
    ctx.moveTo(2, sy);
    ctx.bezierCurveTo(totalW * 0.33, sy + (a ? -9 : 9), totalW * 0.66, sy + (a ? 9 : -9), totalW - 2, sy);
    ctx.stroke();
  }

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const rw = rowWidths[rIdx];
    let x = Math.round((totalW - rw) * 0.5);
    const y = padY + rIdx * (chipH + rowGap);

    for (const cell of row) {
      const i = cell.idx;
      const k = cell.k;
      const cw = cell.cw;
      const isDone = i < seqIdx;
      const isCurr = i === seqIdx;
      const isSpace = k === 'Space';
      const isRev = !isSpace && Boolean(reverseMask && reverseMask[i]);

      const hVal = Math.sin((jitterSeed + 1) * 19.7 + i * 7.3);
      const jx = hVal * (isHell ? 1.5 : 1.15);
      const jy = Math.cos((jitterSeed + 3) * 13.1 + i * 5.9) * (isHell ? 1.2 : 0.9);
      const jRot = hVal * (isHell ? 0.055 : 0.036);

      let bg = isHell ? '#1b102d' : '#102130';
      let border = isHell ? '#5b3994' : '#2f5670';
      let bottomAccent = null;
      let fg = isHell ? '#efe5ff' : '#d8f1ff';
      let subBg = null;
      let subFg = isHell ? '#c6a5ff' : '#8bcce8';

      if (isDone) {
        bg = '#1d7f5c';
        border = '#5ee6b3';
        fg = '#ffffff';
        subFg = '#c5ffe8';
      } else if (isCurr && wrongFlash) {
        bg = '#7c2432';
        border = '#ff6b82';
        fg = '#ffffff';
        subFg = '#ffd8df';
      } else if (isRev) {
        if (isCurr) {
          bg = '#b52442';
          border = '#ff94a6';
          bottomAccent = '#ffe08a';
          fg = '#ffffff';
          subBg = 'rgba(20, 8, 12, 0.42)';
          subFg = '#fff6c8';
        } else {
          bg = '#481523';
          border = '#ff6b82';
          fg = '#ff9cb0';
          subBg = 'rgba(255, 76, 108, 0.36)';
          subFg = '#ffe4ea';
        }
      } else if (isSpace) {
        if (isCurr) {
          bg = '#9d7522';
          border = '#ffe08a';
          bottomAccent = '#fff3c4';
          fg = '#ffffff';
          subFg = '#fff6cf';
        } else {
          bg = '#1b2832';
          border = '#685934';
          fg = '#f6df96';
          subFg = '#e6c268';
        }
      } else if (isCurr) {
        bg = isHell ? '#5a2da8' : '#186e96';
        border = isHell ? '#d0a8ff' : '#62dcff';
        bottomAccent = isHell ? '#ff94d8' : '#e6c268';
        fg = '#ffffff';
        subFg = '#ffe8a3';
      }

      ctx.fillStyle = bg;
      ctx.fillRect(x, y, cw, chipH);
      ctx.strokeStyle = border;
      ctx.lineWidth = isCurr ? 1.5 : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, chipH - 1);
      if (bottomAccent) {
        ctx.fillStyle = bottomAccent;
        ctx.fillRect(x + 1, y + chipH - 3, cw - 2, 2.5);
      }

      const cx = x + cw * 0.5 + jx;
      const showKey = (isRev && !isDone) ? (OPPOSITE_DIR[k] || k) : k;

      if (isSpace) {
        ctx.strokeStyle = fg;
        ctx.lineWidth = 2.2;
        const bw = isHell ? 15 : 18;
        const by = y + (isHell ? 15 : (touchMode ? 21 : 18)) + jy;
        ctx.beginPath();
        ctx.moveTo(cx - bw * 0.5, by - 4);
        ctx.lineTo(cx - bw * 0.5, by + 2.5);
        ctx.lineTo(cx + bw * 0.5, by + 2.5);
        ctx.lineTo(cx + bw * 0.5, by - 4);
        ctx.stroke();

        ctx.fillStyle = subFg;
        ctx.font = `700 ${isHell ? 9 : 10}px "Microsoft YaHei", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(touchMode ? '空格' : 'SPACE', cx, y + chipH - 10);
      } else {
        ctx.save();
        ctx.translate(cx, y + (isRev || !touchMode ? (isHell ? 14 : 16.5) : chipH * 0.5) + jy);
        ctx.rotate(jRot);
        ctx.fillStyle = fg;
        drawVectorArrow(ctx, showKey, 0, 0, isHell ? 13.5 : (isLong ? 15 : 17));
        ctx.restore();

        const subTxt = (isRev && !isDone) ? '反' : (touchMode ? '' : (DIR_KEY_SUB[k] || ''));
        if (subTxt) {
          const sy = y + chipH - 9.5;
          if (subBg) {
            ctx.fillStyle = subBg;
            ctx.fillRect(cx - 8.5, sy - 5.5, 17, 11);
          }
          ctx.fillStyle = subFg;
          ctx.font = `700 ${isHell ? 9 : 10}px "Microsoft YaHei", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(subTxt, cx, sy);
        }
      }

      x += cw + gap;
    }
  }
}

// 三档难度体系（全程自动奔跑 + 北门闸机锁停 + 退出回起点）：
// 1. 初窥门径（easy）：原版 7 关经典 QTE（斜坡/水坑绿色节奏条、云梯 A→D→A→D、梅花桩 A→D→W、涵洞 SPACE×5、高墙 W→SPACE→W、高低杆 S→SPACE；保留原 corridor_scores 榜单公平性）
// 2. 小试牛刀（medium）：固定 5 键类劲舞团可背谱冲榜（空格自由居中/双跳或整关无空格，按完即过关 + PERFECT/FEVER 加速）
// 3. 略有小成（hard）：每次全随机 5~7 键 + 0~2 枚空格任意位穿插 + 经典红「反」键（仅附着于方向键）
const DIFFICULTIES = {
  easy: {
    id: 'easy',
    name: '初窥门径',
    classic: true,
    randomSeq: false,
  },
  medium: {
    id: 'medium',
    name: '小试牛刀',
    randomSeq: false,
    sweepSec: 3.15,
    touchExtraSec: 0.75,
    perfectMinRemain: 0.40,
    fixedSeqs: {
      slope: ['KeyW', 'KeyD', 'Space', 'KeyW', 'KeyD'],
      ladder: ['KeyA', 'KeyD', 'KeyA', 'KeyD', 'KeyW'],
      posts: ['KeyA', 'KeyW', 'KeyD', 'KeyS', 'KeyW'],
      water: ['KeyW', 'Space', 'KeyD', 'KeyA', 'Space'],
      culvert: ['KeyS', 'KeyA', 'KeyS', 'KeyD', 'KeyS'],
      wall: ['KeyW', 'KeyA', 'Space', 'KeyD', 'KeyW'],
      bars: ['KeyS', 'KeyS', 'Space', 'KeyW', 'KeyD'],
    },
    // 每关固定 1 枚红「反」键（固定位置可背谱，且严格避开 Space）
    fixedReverseIndices: {
      slope: [3],
      ladder: [2],
      posts: [3],
      water: [3],
      culvert: [2],
      wall: [3],
      bars: [3],
    },
  },
  hard: {
    id: 'hard',
    name: '略有小成',
    randomSeq: true,
    seqLens: { slope: 7, ladder: 7, posts: 7, water: 7, culvert: 7, wall: 7, bars: 7 },
    spaceCounts: {
      slope: [0, 1],
      ladder: [0, 0, 1],
      posts: [0, 1],
      water: [1, 2],
      culvert: [0, 0, 1],
      wall: [1, 2],
      bars: [0, 1, 2],
    },
    reverseCounts: { slope: 1, ladder: 1, posts: 2, water: 2, culvert: 2, wall: 2, bars: 2 },
    sweepSec: 3.85,
    touchExtraSec: 0.90,
    perfectMinRemain: 0.40,
  },
};

function buildReverseMask(keys, count) {
  const len = keys.length;
  const mask = Array(len).fill(false);
  const want = Math.min(Math.max(0, count || 0), Math.max(0, len - 2));
  if (!want) return mask;
  // 反键仅附着在非首位的方向键上（绝不把红「反」标套在空格上）
  const pool = [];
  for (let i = 1; i < len; i++) {
    if (keys[i] !== 'Space') pool.push(i);
  }
  for (let n = 0; n < want && pool.length; n++) {
    const pickIdx = Math.floor(Math.random() * pool.length);
    const pos = pool.splice(pickIdx, 1)[0];
    mask[pos] = true;
    // 尽量避免两枚反键紧挨在一起造成眼花
    const adjA = pool.indexOf(pos - 1);
    if (adjA >= 0 && pool.length > want - n) pool.splice(adjA, 1);
    const adjB = pool.indexOf(pos + 1);
    if (adjB >= 0 && pool.length > want - n) pool.splice(adjB, 1);
  }
  return mask;
}

function normDiffId(raw) {
  return DIFFICULTIES[raw] ? raw : 'easy';
}

function generateRandomSequence(len, spaceCount = 0) {
  const keys = [];
  for (let i = 0; i < len; i++) {
    let pick = DIR_KEY_POOL[Math.floor(Math.random() * DIR_KEY_POOL.length)];
    // 禁止连续 3 个相同方向，保持顺手舞步感
    let guard = 0;
    while (guard < 12 && i >= 2 && keys[i - 1] === pick && keys[i - 2] === pick) {
      pick = DIR_KEY_POOL[Math.floor(Math.random() * DIR_KEY_POOL.length)];
      guard++;
    }
    keys.push(pick);
  }
  // 至少包含 3 种不同方向
  const uniq = new Set(keys);
  if (uniq.size < Math.min(3, len)) {
    const missing = DIR_KEY_POOL.filter((k) => !uniq.has(k));
    for (let i = 1; i < len && uniq.size < Math.min(3, len) && missing.length; i += 2) {
      const k = missing.shift();
      keys[i] = k;
      uniq.add(k);
    }
  }
  // 按需将 0~2 枚空格自由穿插在任意位置（开头/中间/结尾均可，不相邻）
  const wantSpace = Math.min(Math.max(0, spaceCount || 0), Math.floor(len / 2));
  if (wantSpace > 0) {
    const slots = Array.from({ length: len }, (_, i) => i);
    for (let n = 0; n < wantSpace && slots.length; n++) {
      const idx = Math.floor(Math.random() * slots.length);
      const pos = slots.splice(idx, 1)[0];
      keys[pos] = 'Space';
      const prev = slots.indexOf(pos - 1);
      if (prev >= 0) slots.splice(prev, 1);
      const next = slots.indexOf(pos + 1);
      if (next >= 0) slots.splice(next, 1);
    }
  }
  return keys;
}

const DIR_ARROW_GLYPH = {
  KeyA: '←',
  KeyW: '↑',
  KeyS: '↓',
  KeyD: '→',
};

const DIR_KEY_SUB = {
  KeyA: 'A',
  KeyW: 'W',
  KeyS: 'S',
  KeyD: 'D',
};

const DIR_PAD_ORDER = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const DIR_KB_SLOT = {
  KeyW: 'kb-up',
  KeyA: 'kb-left',
  KeyS: 'kb-down',
  KeyD: 'kb-right',
};

function snapNearest(val, arr) {
  let best = arr[0], bestD = Infinity;
  for (const x of arr) {
    const d = Math.abs(val - x);
    if (d < bestD) { bestD = d; best = x; }
  }
  return best;
}

function isTouchPreferred() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.matchMedia?.('(hover: none)').matches ||
    window.innerWidth <= 920
  );
}

const KEY_LABELS = {
  Space: '空格',
  KeyA: 'A',
  KeyD: 'D',
  KeyW: 'W',
  KeyS: 'S',
};

const TOUCH_PAD_META = {
  KeyA: { icon: '◀', label: '左', sub: 'A' },
  KeyD: { icon: '▶', label: '右', sub: 'D' },
  KeyW: { icon: '▲', label: '上 / 蹬', sub: 'W' },
  KeyS: { icon: '▼', label: '低身钻', sub: 'S' },
  Space: { icon: '↑', label: '跃起', sub: '空格' },
};

const STAGES = [
  {
    id: 'slope',
    idx: 1,
    name: '翻越斜坡',
    mode: 'timing',
    hint: '光标进入绿色区瞬间按 SPACE 空格冲坡跃下！',
    touchHint: '光标进入绿色区瞬间，立刻点击下方大按钮冲坡跃下！',
    actionLabel: '绿区起跳冲坡',
    triggerMinZ: -71.0, triggerMaxZ: -67.3,
    startZ: -68.2, endZ: -60.6, failZ: -70.0,
    timeLimit: 2.8, barSpeed: 1.05, greenStart: 0.42, greenEnd: 0.68,
    passDur: 1.55, failDur: 1.35,
  },
  {
    id: 'ladder',
    idx: 2,
    name: '荡过悬梯云梯',
    mode: 'sequence',
    keys: ['KeyA', 'KeyD', 'KeyA', 'KeyD'],
    padKeys: ['KeyA', 'KeyD'],
    padLabels: { KeyA: '左抓', KeyD: '右抓' },
    hint: '依次按 A → D → A → D 交替抓杠荡过去！',
    touchHint: '按高亮顺序交替点击【左抓】→【右抓】荡过云梯！',
    triggerMinZ: -48.2, triggerMaxZ: -45.2,
    startZ: -45.8, endZ: -37.2, failZ: -47.2,
    snapArr: LANE_XS,
    timeLimit: 4.0,
    passDur: 1.95, failDur: 1.45,
  },
  {
    id: 'posts',
    idx: 3,
    name: '踏过梅花桩',
    mode: 'sequence',
    keys: ['KeyA', 'KeyD', 'KeyW'],
    padKeys: ['KeyA', 'KeyW', 'KeyD'],
    padLabels: { KeyA: '左桩', KeyW: '前冲', KeyD: '右桩' },
    hint: '按 A → D → W 踩准左右交错木桩！',
    touchHint: '按高亮顺序依次点击【左桩】→【右桩】→【前冲】！',
    triggerMinZ: -25.4, triggerMaxZ: -22.4,
    startZ: -23.2, endZ: -12.6, failZ: -24.8,
    snapArr: LANE_XS,
    timeLimit: 3.6,
    passDur: 1.85, failDur: 1.4,
  },
  {
    id: 'water',
    idx: 4,
    name: '助跑跨水坑',
    mode: 'timing',
    hint: '在绿色起跳区按下 SPACE 空格飞跃水坑！',
    touchHint: '光标进入绿色起跳区瞬间，点击下方大按钮飞跃水坑！',
    actionLabel: '绿区飞跃水坑',
    triggerMinZ: 2.2, triggerMaxZ: 5.5,
    startZ: 4.6, endZ: 11.6, failZ: 3.4,
    timeLimit: 2.7, barSpeed: 1.15, greenStart: 0.44, greenEnd: 0.68,
    passDur: 1.35, failDur: 1.65,
  },
  {
    id: 'culvert',
    idx: 5,
    name: '匍匐钻涵洞',
    mode: 'mash',
    mashTarget: 5,
    hint: '快速连按 5 次 SPACE 空格钻过水泥涵洞！',
    touchHint: '快速连点下方大按钮 5 次，一口气钻过水泥涵洞！',
    triggerMinZ: 26.6, triggerMaxZ: 29.6,
    startZ: 28.8, endZ: 35.6, failZ: 27.6,
    snapArr: CULVERT_XS,
    timeLimit: 3.4,
    passDur: 1.8, failDur: 1.35,
  },
  {
    id: 'wall',
    idx: 6,
    name: '攀越高墙',
    mode: 'sequence',
    keys: ['KeyW', 'Space', 'KeyW'],
    padKeys: ['KeyW', 'Space'],
    padLabels: { KeyW: '蹬墙上攀', Space: '抓沿跃顶' },
    hint: '按 W → SPACE → W 蹬墙抓沿翻越 2.2m 高墙！',
    touchHint: '按高亮顺序点击【蹬墙上攀】→【抓沿跃顶】→【蹬墙上攀】！',
    triggerMinZ: 52.4, triggerMaxZ: 55.2,
    startZ: 54.4, endZ: 58.2, failZ: 53.2,
    timeLimit: 3.5,
    passDur: 1.75, failDur: 1.45,
  },
  {
    id: 'bars',
    idx: 7,
    name: '钻跨高低杆',
    mode: 'sequence',
    keys: ['KeyS', 'Space'],
    padKeys: ['KeyS', 'Space'],
    padLabels: { KeyS: '低身钻杆', Space: '飞跨冲线' },
    hint: '先按 S 低身钻红杆，再按 SPACE 跃跨高白杆冲线！',
    touchHint: '先点【低身钻杆】，再点【飞跨冲线】冲过终点！',
    triggerMinZ: 70.6, triggerMaxZ: 73.6,
    startZ: 72.5, endZ: 80.8, failZ: 71.2,
    timeLimit: 3.4,
    passDur: 1.85, failDur: 1.4,
  },
];

export class CorridorQTEManager {
  constructor(scene, player, showToast, hooks = {}) {
    this.scene = scene;
    this.player = player;
    this.showToast = showToast;
    this.onEnterQTE = typeof hooks.onEnterQTE === 'function' ? hooks.onEnterQTE : null;
    this.dismountVehicle = typeof hooks.dismountVehicle === 'function' ? hooks.dismountVehicle : null;
    this.openProfile = typeof hooks.openProfile === 'function' ? hooks.openProfile : null;
    this.getAuthInfo = typeof hooks.getAuthInfo === 'function' ? hooks.getAuthInfo : null;

    this.state = 'idle'; // 'idle' | 'kiosk' | 'autorun' | 'qte' | 'anim_pass' | 'anim_fail'
    this.stage = null;
    this.anchorX = CORR_CX;
    this.cleared = new Set();
    this.cooldown = 0;
    this.runActive = false;
    this.autoRunActive = false;
    this.retryPause = 0;
    this._runAnimPhase = 0;
    this.difficulty = 'easy';
    this.lbDifficulty = 'easy';
    this.lbDivision = 'craft';
    this.runElapsed = 0;
    this.activeTimeLimit = 3.0;
    this.touchMode = false;

    // 服务端防作弊权威会话与防异常位移/载具看门狗状态
    this._runGen = 0;
    this._startingRun = false;
    this._runToken = null;
    this._runNonce = null;
    this._runSalt = '';
    this._runGuestMode = false;
    this._runRejectedMsg = '';
    this._stageChain = Promise.resolve();
    this._runStartWallMs = 0;
    this._runStartPerfMs = 0;
    this._runDtSumMs = 0;
    this._prevPosX = null;
    this._prevPosZ = null;
    this._lastOrderHintAt = 0;
    this._lastVehicleWarnAt = 0;
    this._lastGateWarnAt = 0;
    this._qteStageEnterMs = 0;
    this._qteStageEnterPerfMs = 0;
    this._lastStageQteMs = 0;
    this._stageKeyCount = 0;
    this._stageUntrusted = false;
    this._stageEvents = [];
    this._activeKeyEv = new Map();
    this._waitingNextStageSince = 0;
    this._honeypotTripped = '';
    this._decoyStreak = 0;
    this._techEscalated = false;
    this._techPuzzle = null;
    this._techPuzzleLeft = 0;
    this._techPuzzleTotal = 25;
    this._techPuzzleSubmitting = false;
    _STAGE_SECRET_STORE.set(this, {
      serverStages: new Map(),
      activeKeys: [],
      activeRev: [],
      activeDecoy: [],
      activeHell: false,
      jitterSeed: 1,
    });

    // 围栏进出与分难度/分赛道（手艺组 vs 科技组）竞速排行榜状态
    this._wasInCorridor = false;
    this._lastAuthSig = '';
    this._lastFetchedAuthSig = '';
    this._lbCache = {};
    this._lbFetchAt = {};
    this._lbFetchingKey = '';

    // QTE 劲舞团节拍状态
    this.qteLeft = 0;
    this.barPos = 0;
    this.barDir = 1;
    this.seqIdx = 0;
    this.mashCount = 0;
    this.combo = 0;
    this.perfectCount = 0;
    this._lastJudge = null; // { grade: 'PERFECT'|'GREAT'|'GOOD'|'MISS', text, ts }
    this._wrongFlashTimer = 0;
    this._stageMistakes = 0;
    this._earlySpaceHintAt = 0;
    this._audioCtx = null;

    // 动画状态
    this.animT = 0;
    this.animDur = 1.5;

    // 落水水花粒子池（跨水坑失败专属特效）
    this.splashGroup = new THREE.Group();
    this.splashes = [];
    const spMat = new THREE.MeshStandardMaterial({ color: 0xeaf8ff, roughness: 0.25, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const drop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), spMat);
      drop.visible = false;
      this.splashGroup.add(drop);
      this.splashes.push({ mesh: drop, vel: new THREE.Vector3(), life: 0 });
    }
    scene.add(this.splashGroup);

    // PERFECT / FEVER 炫舞星光粒子池（复用几何体与基础材质，零新 Shader / 零 GC 开销）
    this.sparkleGroup = new THREE.Group();
    this.sparkles = [];
    const skGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const skMatGold = new THREE.MeshBasicMaterial({ color: 0xffe07a });
    const skMatCyan = new THREE.MeshBasicMaterial({ color: 0x6ce3ff });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(skGeo, i % 2 === 0 ? skMatGold : skMatCyan);
      m.visible = false;
      this.sparkleGroup.add(m);
      this.sparkles.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
    }
    scene.add(this.sparkleGroup);

    // 北门闸机 3D 打卡机浮标（轻量化无新 Shader，方便从门外/门内一眼识别刷卡选难度点）
    this.kioskGroup = null;
    this.kioskDiamond = null;
    this._buildKioskBeacon(scene);

    // 绑定 DOM 元素
    this.uiBox = document.getElementById('qte-overlay');
    this.uiTitle = document.getElementById('qte-title');
    this.uiHint = document.getElementById('qte-hint');
    this.uiContent = document.getElementById('qte-content');
    this.uiTimerFill = document.getElementById('qte-timer-fill');
    this.uiStatus = document.getElementById('corridor-hud');
    this.uiStatusText = document.getElementById('corridor-hud-text');
    this.uiStatusExit = document.getElementById('corridor-hud-exit');
    this.uiKiosk = document.getElementById('corridor-kiosk');
    this.uiKioskLeave = document.getElementById('corridor-kiosk-leave');
    this.uiEscBtn = document.getElementById('qte-esc-btn');
    this.uiControls = document.getElementById('qte-controls');
    this.uiLb = document.getElementById('corridor-lb');
    this.uiLbTabs = document.getElementById('corridor-lb-tabs');
    this.uiLbDivs = document.getElementById('corridor-lb-divs');
    this.uiLbList = document.getElementById('corridor-lb-list');
    this.uiLbFold = document.getElementById('corridor-lb-fold');
    this.uiLbDockTab = document.getElementById('corridor-lb-dock-tab');

    // 阻断 QTE / 打卡机 / 排行榜面板上的触控与滚轮事件穿透到底层 3D 画布
    if (this.uiBox) {
      this.uiBox.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiBox.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }
    if (this.uiKiosk) {
      this.uiKiosk.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiKiosk.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      this.uiKiosk.querySelectorAll('.ck-card[data-diff]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const diff = normDiffId(btn.dataset.diff);
          trackFeature('game_td_kiosk');
          this.startChallengeFromGate(diff);
        });
      });
    }
    if (this.uiKioskLeave) {
      this.uiKioskLeave.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiKioskLeave.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.leaveKioskGate();
      });
    }
    if (this.uiStatusExit) {
      this.uiStatusExit.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiStatusExit.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.abortChallenge({ returnToStart: true, reason: '已退出挑战，已回到北门起点打卡机' });
      });
    }
    if (this.uiLb) {
      this.uiLb.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiLb.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      this.uiLb.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }
    if (this.uiLbTabs) {
      this.uiLbTabs.querySelectorAll('.clb-tab[data-diff]').forEach((tab) => {
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.setLeaderboardDifficulty(normDiffId(tab.dataset.diff));
        });
      });
    }
    if (this.uiLbDivs) {
      this.uiLbDivs.querySelectorAll('.clb-div-tab[data-div]').forEach((tab) => {
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.setLeaderboardDivision(tab.dataset.div === 'tech' ? 'tech' : 'craft');
        });
      });
    }
    const setLbFolded = (folded) => {
      if (!this.uiLb) return;
      const next = !!folded;
      this.uiLb.classList.toggle('folded', next);
      if (this.uiLbFold) {
        this.uiLbFold.textContent = next ? '◂' : '▸';
        this.uiLbFold.setAttribute('aria-expanded', next ? 'false' : 'true');
        this.uiLbFold.title = tr(next ? '展开排行榜' : '锁收到屏幕右侧');
      }
      if (this.uiLbDockTab) {
        this.uiLbDockTab.setAttribute('aria-expanded', next ? 'false' : 'true');
      }
      try { localStorage.setItem('corridor_lb_folded_v1', next ? '1' : '0'); } catch {}
    };
    try {
      if (localStorage.getItem('corridor_lb_folded_v1') === '1') setLbFolded(true);
    } catch {}
    if (this.uiLbFold && this.uiLb) {
      this.uiLbFold.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setLbFolded(!this.uiLb.classList.contains('folded'));
      });
    }
    if (this.uiLbDockTab && this.uiLb) {
      this.uiLbDockTab.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.uiLbDockTab.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setLbFolded(false);
      });
    }

    if (this.uiEscBtn) {
      this.uiEscBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.state === 'tech_puzzle') {
          this._settleTechVerifyLocally();
          return;
        }
        if (
          this.state === 'qte' ||
          this.state === 'autorun' ||
          this.state === 'anim_pass' ||
          this.state === 'anim_fail'
        ) {
          this.abortChallenge({ returnToStart: true, reason: '已退出挑战，已回到北门起点打卡机' });
        }
      });
    }

    this._syncDifficultyHighlight();

    if (typeof window !== 'undefined') {
      const host = window.location?.hostname || '';
      if (host === '127.0.0.1' || host === 'localhost') {
        window.__corridorQTE = this;
      }
    }
    onLangChange(() => {
      this._renderLeaderboard();
      this._updateHudText();
      if (this.state === 'qte' && this.stage) {
        const dName = DIFFICULTIES[this.difficulty]?.name || '初窥门径';
        const comboBadge = this.stage.isClassic
          ? ''
          : (this.combo >= 3
            ? ` · ${this.combo} COMBO · FEVER`
            : (this.combo >= 2 ? ` · ${this.combo} COMBO` : ''));
        if (this.uiTitle) this.uiTitle.textContent = tr(`关卡 ${this.stage.idx}/7 · ${this.stage.name}（${dName}）${comboBadge}`);
        if (this.uiHint) this.uiHint.textContent = tr(this.touchMode ? (this.stage.touchHint || this.stage.hint) : this.stage.hint);
        if (this.uiEscBtn) this.uiEscBtn.textContent = tr(this.touchMode ? '✕ 退出' : 'ESC 退出');
        this._renderQTEBody();
      }
    });
  }

  _buildKioskBeacon(scene) {
    if (typeof document === 'undefined' || !scene) return;
    const g = new THREE.Group();
    g.name = 'TD_PunchClock_Beacon';
    g.position.set(CORR_CX, 0.08, -86.8);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xe6c268 })
    );
    diamond.position.set(0, 1.92, 0);
    g.add(diamond);

    const cv = document.createElement('canvas');
    cv.width = 320;
    cv.height = 76;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(13, 25, 36, 0.92)';
      ctx.fillRect(3, 3, 314, 70);
      ctx.strokeStyle = '#52c8f2';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, 314, 70);
      ctx.fillStyle = '#e6c268';
      ctx.fillRect(3, 3, 314, 6);
      ctx.fillStyle = '#e6c268';
      ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TD 线路打卡机', 160, 38);
      ctx.fillStyle = '#9fe4ff';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText('初窥门径 · 小试牛刀 · 略有小成', 160, 62);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sign.position.set(0, 2.52, 0);
    sign.scale.set(2.55, 0.60, 1);
    g.add(sign);

    g.updateMatrixWorld(true);
    scene.add(g);
    this.kioskGroup = g;
    this.kioskDiamond = diamond;
  }

  isInCorridor() {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    return px >= CORR_FENCE.minX && px <= CORR_FENCE.maxX && pz >= CORR_FENCE.minZ && pz <= CORR_FENCE.maxZ;
  }

  isNearKiosk() {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    return px >= KIOSK_ZONE.minX && px <= KIOSK_ZONE.maxX && pz >= KIOSK_ZONE.minZ && pz <= KIOSK_ZONE.maxZ;
  }

  isBusy() {
    return this.state !== 'idle';
  }

  _syncDifficultyHighlight() {
    if (this.uiKiosk) {
      this.uiKiosk.querySelectorAll('.ck-card[data-diff]').forEach((el) => {
        el.classList.toggle('active', el.dataset.diff === this.difficulty);
      });
    }
    if (this.uiLbTabs) {
      this.uiLbTabs.querySelectorAll('.clb-tab[data-diff]').forEach((el) => {
        const on = el.dataset.diff === this.lbDifficulty;
        el.classList.toggle('active', on);
        el.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    if (this.uiLbDivs) {
      this.uiLbDivs.querySelectorAll('.clb-div-tab[data-div]').forEach((el) => {
        const on = el.dataset.div === this.lbDivision;
        el.classList.toggle('active', on);
        el.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    if (this.uiLb) {
      this.uiLb.classList.toggle('is-tech', this.lbDivision === 'tech');
    }
  }

  setLeaderboardDifficulty(diffId) {
    const d = normDiffId(diffId);
    this.lbDifficulty = d;
    if (!this.runActive) this.difficulty = d;
    this._syncDifficultyHighlight();
    const key = `${d}:${this.lbDivision}`;
    this.refreshLeaderboard({ diff: d, div: this.lbDivision, force: !this._lbCache[key] });
  }

  setLeaderboardDivision(divId) {
    const v = divId === 'tech' ? 'tech' : 'craft';
    this.lbDivision = v;
    this._syncDifficultyHighlight();
    const key = `${this.lbDifficulty}:${v}`;
    this.refreshLeaderboard({ diff: this.lbDifficulty, div: v, force: !this._lbCache[key] });
  }

  enterKioskGate({ silent = false, toastMsg = '', paused = false } = {}) {
    if (this.onEnterQTE) this.onEnterQTE();
    if (this.dismountVehicle) this.dismountVehicle();
    if (this.runActive || (this.state !== 'idle' && this.state !== 'kiosk') || this.cleared.size > 0) {
      this._clearServerRun({ notifyServer: true });
      this.runActive = false;
      this.autoRunActive = false;
      this.retryPause = 0;
      this.runElapsed = 0;
      this._runStartWallMs = 0;
      this.cleared.clear();
      this.cooldown = 0;
      this.stage = null;
      this._resetPlayerLimbs();
      this._hideQTE();
    }
    document.body.classList.remove('corridor-autorun');
    document.body.classList.add('corridor-kiosk-locked');
    this.state = 'kiosk';
    this.player.qteLocked = true;
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const targetX = (
      px >= CORR_FENCE.minX + 0.5 &&
      px <= CORR_FENCE.maxX - 0.5 &&
      Math.abs(pz - KIOSK_GATE_Z) < 6.0
    )
      ? snapNearest(px, TURNSTILE_PASS_XS)
      : CORR_CX;
    this.player.teleport(targetX, KIOSK_GATE_Z, 0);
    this._syncPrevPos();
    this._updateHUD({ paused, teleporting: false });
    if (!silent && this.showToast) {
      this.showToast(toastMsg || '已到达北门闸机，请选择难度刷卡起跑！');
    }
  }

  leaveKioskGate({ silent = false } = {}) {
    if (this.onEnterQTE) this.onEnterQTE();
    this.state = 'idle';
    this.player.qteLocked = false;
    document.body.classList.remove('corridor-kiosk-locked', 'corridor-autorun');
    this.player.teleport(CORR_CX, KIOSK_EXIT_NORTH_Z, Math.PI);
    this._prevPosX = null;
    this._prevPosZ = null;
    this._updateHUD({ paused: false, teleporting: false });
    if (!silent && this.showToast) {
      this.showToast('已离开 TD 北门闸机');
    }
  }

  goToKiosk() {
    this.enterKioskGate({ toastMsg: '已到达北门闸机，请选择难度刷卡起跑！' });
  }

  _playRhythmSfx(kind, stepIdx = 0) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this._audioCtx) this._audioCtx = new AC();
      const ctx = this._audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const playTone = (freq, dur, gainPeak, type = 'triangle', offset = 0) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + offset);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.exponentialRampToValueAtTime(gainPeak, now + offset + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      };
      if (kind === 'arrow') {
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
        const baseF = scale[stepIdx % scale.length];
        playTone(baseF, 0.075, 0.09, 'triangle');
        if (this.combo >= 3) playTone(baseF * 1.5, 0.065, 0.045, 'sine', 0.015);
      } else if (kind === 'ready') {
        playTone(783.99, 0.09, 0.08, 'sine', 0);
        playTone(1046.5, 0.14, 0.09, 'sine', 0.045);
      } else if (kind === 'perfect') {
        playTone(659.25, 0.12, 0.10, 'triangle', 0);
        playTone(880.0, 0.14, 0.10, 'triangle', 0.045);
        playTone(1318.5, 0.22, 0.11, 'sine', 0.09);
        if (this.combo >= 3) playTone(1760.0, 0.22, 0.075, 'sine', 0.13);
      } else if (kind === 'great' || kind === 'good') {
        playTone(587.33, 0.10, 0.08, 'triangle', 0);
        playTone(880.0, 0.16, 0.09, 'sine', 0.05);
      } else if (kind === 'wrong') {
        playTone(185, 0.09, 0.09, 'sawtooth', 0);
      } else if (kind === 'miss') {
        playTone(240, 0.14, 0.09, 'sawtooth', 0);
        playTone(155, 0.22, 0.08, 'sawtooth', 0.09);
      }
    } catch {}
  }

  _buildStageChallenge(baseStage, diffId) {
    const diff = DIFFICULTIES[normDiffId(diffId)] || DIFFICULTIES.easy;
    const secret = _STAGE_SECRET_STORE.get(this);
    const serverStage = secret && secret.serverStages ? secret.serverStages.get(baseStage.idx) : null;
    const isBlindImg = Boolean(serverStage && serverStage.blind && serverStage.img);
    if (isBlindImg) {
      if (secret) {
        secret.activeKeys = [];
        secret.activeRev = [];
        secret.activeDecoy = Array.isArray(serverStage.decoyKeys) ? [...serverStage.decoyKeys] : [];
        secret.activeBlind = true;
        secret.activeImg = serverStage.img;
        secret.activeImgW = serverStage.w || 400;
        secret.activeImgH = serverStage.ht || 72;
      }
      const keyCount = Math.max(1, Number(serverStage.keyCount) || 7);
      const isLong = keyCount >= 9;
      return {
        ...baseStage,
        mode: 'rhythm',
        isClassic: false,
        blind: true,
        keyCount,
        hasReverse: true,
        hasSpace: true,
        sweepSec: isLong ? 6.0 : (diff.sweepSec || 4.8),
        touchExtraSec: isLong ? 1.5 : (diff.touchExtraSec || 0.9),
        perfectMinRemain: diff.perfectMinRemain || 0.36,
        hint: '红「反」按反方向 · 退格可重输',
        touchHint: '红「反」点反方向 · 按完自动判分',
      };
    }
    if (diff.classic) {
      if (secret) {
        secret.activeKeys = serverStage ? [...serverStage.keys] : (Array.isArray(baseStage.keys) ? [...baseStage.keys] : ['Space']);
        secret.activeRev = secret.activeKeys.map(() => false);
        secret.activeDecoy = (serverStage && Array.isArray(serverStage.decoyKeys)) ? [...serverStage.decoyKeys] : [];
        secret.activeBlind = false;
        secret.activeImg = '';
      }
      return {
        ...baseStage,
        isClassic: true,
        blind: false,
        hasReverse: false,
        hasSpace:
          baseStage.mode === 'timing' ||
          baseStage.mode === 'mash' ||
          (Array.isArray(baseStage.keys) && baseStage.keys.includes('Space')),
      };
    }
    let keys;
    let reverseMask;
    let decoyKeys = [];
    if (serverStage && Array.isArray(serverStage.keys) && serverStage.keys.length) {
      keys = [...serverStage.keys];
      reverseMask = Array.isArray(serverStage.reverseMask)
        ? [...serverStage.reverseMask]
        : keys.map(() => false);
      decoyKeys = Array.isArray(serverStage.decoyKeys) ? [...serverStage.decoyKeys] : [];
    } else {
      if (diff.randomSeq) {
        const len = (diff.seqLens && diff.seqLens[baseStage.id]) || 5;
        const scOpts = (diff.spaceCounts && diff.spaceCounts[baseStage.id]) || [0, 1];
        const sc = Array.isArray(scOpts)
          ? scOpts[Math.floor(Math.random() * scOpts.length)]
          : Number(scOpts) || 0;
        keys = generateRandomSequence(len, sc);
      } else {
        keys = [...((diff.fixedSeqs && diff.fixedSeqs[baseStage.id]) || ['KeyA', 'KeyD', 'KeyW'])];
      }
      const fixedRev = diff.fixedReverseIndices && diff.fixedReverseIndices[baseStage.id];
      if (Array.isArray(fixedRev)) {
        reverseMask = keys.map((k, idx) => k !== 'Space' && fixedRev.includes(idx));
      } else {
        const revCount = (diff.reverseCounts && diff.reverseCounts[baseStage.id]) || 0;
        reverseMask = buildReverseMask(keys, revCount);
      }
    }
    if (secret) {
      secret.activeKeys = keys;
      secret.activeRev = reverseMask;
      secret.activeDecoy = decoyKeys;
      secret.activeBlind = false;
      secret.activeImg = '';
      secret.jitterSeed = (secret.jitterSeed * 31 + baseStage.idx * 17 + (Date.now() % 97)) % 9973;
    }
    const hasReverse = reverseMask.some(Boolean);
    const hasSpace = keys.includes('Space');
    const hint = hasReverse ? '红「反」按反方向' : (hasSpace ? '按序列输入方向与空格' : '按序列输入方向键');
    const touchHint = hasReverse ? '红「反」点反方向' : '按序列点击方向键';
    return {
      ...baseStage,
      mode: 'rhythm',
      isClassic: false,
      blind: false,
      keyCount: keys.length,
      hasReverse,
      hasSpace,
      sweepSec: diff.sweepSec || 3.4,
      touchExtraSec: diff.touchExtraSec || 0.75,
      perfectMinRemain: diff.perfectMinRemain || 0.40,
      hint,
      touchHint,
    };
  }

  _resetPlayerLimbs() {
    const l = this.player?.human?.userData?.limbs;
    if (!l) return;
    l.bodyRoot.position.set(0, 0, 0);
    l.bodyRoot.rotation.set(0, 0, 0);
    l.upperBody.rotation.set(0, 0, 0);
    l.headGroup.rotation.set(0, 0, 0);
    l.legL.rotation.set(0, 0, 0); l.shinL.rotation.set(0, 0, 0);
    l.legR.rotation.set(0, 0, 0); l.shinR.rotation.set(0, 0, 0);
    l.armL.rotation.set(0, 0, 0.08); l.forearmL.rotation.set(-0.2, 0, 0);
    l.armR.rotation.set(0, 0, -0.08); l.forearmR.rotation.set(-0.2, 0, 0);
  }

  _syncPrevPos() {
    this._prevPosX = this.player.position.x;
    this._prevPosZ = this.player.position.z;
  }

  _clearServerRun({ notifyServer = false } = {}) {
    this._runGen += 1;
    this._startingRun = false;
    const hadToken = !!this._runToken;
    this._runToken = null;
    this._runNonce = null;
    this._runSalt = '';
    this._runGuestMode = false;
    this._runRejectedMsg = '';
    this._stageChain = Promise.resolve();
    this._waitingNextStageSince = 0;
    this._honeypotTripped = '';
    this._decoyStreak = 0;
    this._blindVerifying = false;
    this._techPuzzle = null;
    this._techPuzzleLeft = 0;
    this._techPuzzleSubmitting = false;
    this._techFinishMs = 0;
    const secret = _STAGE_SECRET_STORE.get(this);
    if (secret) {
      secret.serverStages.clear();
      secret.activeKeys = [];
      secret.activeRev = [];
      secret.activeDecoy = [];
      secret.activeBlind = false;
      secret.activeImg = '';
    }
    if (notifyServer && hadToken) {
      fetch('/api/corridor/abort', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'x-campus': '1' },
      }).catch(() => {});
    }
  }

  async _startServerRun(diffId = this.difficulty) {
    this._clearServerRun({ notifyServer: false });
    const runGen = this._runGen;
    const difficulty = normDiffId(diffId);
    try {
      const r = await fetch('/api/corridor/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-campus': '1',
        },
        body: JSON.stringify({ difficulty }),
      });
      if (runGen !== this._runGen) return { ok: false, stale: true };
      if (r.ok) {
        const data = await r.json();
        if (runGen !== this._runGen) return { ok: false, stale: true };
        if (data.guest) {
          this._runGuestMode = true;
          return { ok: true, guest: true };
        }
        this._runToken = data.runToken || null;
        this._runNonce = data.nonce || null;
        this._runSalt = data.s || '';
        const secret = _STAGE_SECRET_STORE.get(this);
        if (secret && this._runToken && this._runNonce && data.p) {
          const decoded = decodeServerStagePayload(this._runToken, this._runNonce, 1, this._runSalt, data.p);
          if (decoded) secret.serverStages.set(1, decoded);
        }
        return { ok: true, guest: false };
      }
      if (r.status === 401) {
        this._runGuestMode = true;
        return { ok: true, guest: true };
      }
      const err = await r.json().catch(() => ({}));
      const msg = err.error || '本局挑战鉴权失败，请重新开始';
      this._runRejectedMsg = msg;
      return { ok: false, error: msg };
    } catch {
      if (runGen !== this._runGen) return { ok: false, stale: true };
      this._runGuestMode = true;
      this._runRejectedMsg = '网络连接异常，本次成绩暂未计入排行';
      return { ok: true, guest: true, offline: true };
    }
  }

  _requestStageRetry(stageIdx) {
    const runGen = this._runGen;
    const secret = _STAGE_SECRET_STORE.get(this);
    const hpFlag = this._honeypotTripped || '';
    const wdFlag = detectAutomationEnv() ? 1 : 0;
    if (secret) secret.serverStages.delete(stageIdx);
    this._stageChain = this._stageChain.then(async () => {
      if (runGen !== this._runGen || !this._runToken || !this._runNonce) return;
      try {
        const packed = encodeClientTelemetry(this._runToken, this._runNonce, stageIdx, this._runSalt, {
          w: wdFlag,
          hp: hpFlag,
        });
        const r = await fetch('/api/corridor/stage-retry', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'x-campus': '1',
          },
          body: JSON.stringify({
            t: this._runToken,
            n: this._runNonce,
            s: stageIdx,
            b: packed,
          }),
        });
        if (runGen !== this._runGen) return;
        if (r.ok) {
          const data = await r.json();
          if (runGen !== this._runGen) return;
          if (data.nonce) this._runNonce = data.nonce;
          if (typeof data.s === 'string') this._runSalt = data.s;
          if (secret && this._runToken && this._runNonce && data.p) {
            const decoded = decodeServerStagePayload(this._runToken, this._runNonce, stageIdx, this._runSalt, data.p);
            if (decoded) secret.serverStages.set(stageIdx, decoded);
          }
        }
      } catch {}
    });
  }

  async _verifyBlindStageNow() {
    if (this._blindVerifying || this.state !== 'qte' || !this.stage || !this.stage.blind) return;
    const runGen = this._runGen;
    const st = this.stage;
    const stageIdx = st.idx;
    if (!this._runToken || !this._runNonce) return;
    this._blindVerifying = true;
    const qteMs = this._qteStageEnterPerfMs > 0
      ? Math.max(0, Math.round(performance.now() - this._qteStageEnterPerfMs))
      : 0;
    const wallElapsed = this._runStartWallMs > 0 ? (Date.now() - this._runStartWallMs) : 0;
    const perfElapsed = this._runStartPerfMs > 0 ? (performance.now() - this._runStartPerfMs) : wallElapsed;
    const compactEvs = (this._stageEvents || []).map((ev) => [ev.k, ev.t, ev.h, ev.src === 'pt' ? 1 : 0, ev.tr ? 1 : 0]);
    const packed = encodeClientTelemetry(this._runToken, this._runNonce, stageIdx, this._runSalt, {
      q: qteMs,
      u: this._stageUntrusted ? 1 : 0,
      w: detectAutomationEnv() ? 1 : 0,
      cd: Math.round(Math.abs(wallElapsed - perfElapsed)),
      dt: Math.round(this._runDtSumMs || 0),
      hp: this._honeypotTripped || '',
      e: compactEvs,
    });
    const remainRatio = THREE.MathUtils.clamp(this.qteLeft / Math.max(0.1, this.activeTimeLimit), 0, 1);
    const perfFloor = this.touchMode ? Math.max(0.28, st.perfectMinRemain - 0.08) : st.perfectMinRemain;
    const grade = (this._stageMistakes === 0 && remainRatio >= perfFloor)
      ? 'PERFECT'
      : (remainRatio >= 0.18 ? 'GREAT' : 'GOOD');
    try {
      const r = await fetch('/api/corridor/stage', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify({ t: this._runToken, n: this._runNonce, s: stageIdx, b: packed, chk: 1 }),
      });
      if (runGen !== this._runGen || this.state !== 'qte' || !this.stage || this.stage.idx !== stageIdx) {
        this._blindVerifying = false;
        return;
      }
      const data = await r.json().catch(() => ({}));
      this._blindVerifying = false;
      if (r.ok && data.ok && data.pass) {
        if (data.nonce) this._runNonce = data.nonce;
        if (typeof data.s === 'string') this._runSalt = data.s;
        this._finishQTE(true, grade);
        return;
      }
      if (data.retry && data.p) {
        if (data.nonce) this._runNonce = data.nonce;
        if (typeof data.s === 'string') this._runSalt = data.s;
        const secret = _STAGE_SECRET_STORE.get(this);
        const decoded = decodeServerStagePayload(this._runToken, this._runNonce, stageIdx, this._runSalt, data.p);
        if (secret && decoded) {
          secret.serverStages.set(stageIdx, decoded);
          secret.activeImg = decoded.img || '';
          secret.activeImgW = decoded.w || 400;
          secret.activeImgH = decoded.ht || 72;
          secret.activeDecoy = Array.isArray(decoded.decoyKeys) ? [...decoded.decoyKeys] : [];
          this.stage.keyCount = decoded.keyCount || this.stage.keyCount;
        }
        this.seqIdx = 0;
        this._stageEvents = [];
        this._activeKeyEv.clear();
        this._stageMistakes += 1;
        this._wrongFlashTimer = 0.24;
        this._playRhythmSfx('wrong');
        this._renderQTEBody();
        return;
      }
      this.abortChallenge({ returnToStart: true, reason: data.error || '本次挑战校验未通过，请重新开始' });
    } catch {
      this._blindVerifying = false;
      this.abortChallenge({ returnToStart: true, reason: '网络连接异常，请重新开始' });
    }
  }

  /**
   * 玩家走出体能走廊围栏或主动退出时自动终止挑战与计时；
   * 当 returnToStart=true（主动按退出/ESC）时直接回到北门起点闸机锁停选难度
   */
  abortChallenge({ keepLock = false, silent = false, reason = '', returnToStart = false, paused = false } = {}) {
    const wasUnfinishedRun =
      this.runActive ||
      (this.state !== 'idle' && this.state !== 'kiosk') ||
      (this.cleared.size > 0 && this.cleared.size < STAGES.length);
    if (wasUnfinishedRun) {
      this._clearServerRun({ notifyServer: true });
    }
    this.runActive = false;
    this.autoRunActive = false;
    this.retryPause = 0;
    this.runElapsed = 0;
    this._runStartWallMs = 0;
    this._prevPosX = null;
    this._prevPosZ = null;
    this.cleared.clear();
    this.cooldown = 0;
    document.body.classList.remove('corridor-autorun', 'corridor-kiosk-locked');
    if (this.state !== 'idle' && this.state !== 'kiosk') {
      this._resetPlayerLimbs();
    }
    this.state = 'idle';
    this.stage = null;
    this._hideQTE();
    if (this.uiStatus) this.uiStatus.classList.remove('show', 'running');

    if (returnToStart) {
      this.enterKioskGate({ silent: true, paused });
      if (wasUnfinishedRun && !silent && this.showToast) {
        this.showToast(reason || '已退出挑战，已回到北门起点打卡机');
      }
      return;
    }

    if (!keepLock) {
      this.player.qteLocked = false;
    }
    if (this.uiKiosk) this.uiKiosk.classList.remove('show', 'ui-occluded');
    if (!this.isInCorridor() && !this.isNearKiosk() && this.uiLb) {
      this.uiLb.classList.remove('show', 'ui-occluded');
      this._wasInCorridor = false;
    }
    if (wasUnfinishedRun && !silent && this.showToast) {
      this.showToast(reason || '已离开体能走廊围栏范围，挑战已自动结束');
    }
  }

  async startChallengeFromGate(diffId = this.difficulty) {
    if (this._startingRun) return;
    if (this.dismountVehicle) this.dismountVehicle();
    const diff = DIFFICULTIES[normDiffId(diffId)] || DIFFICULTIES.easy;
    this.difficulty = diff.id;
    this.lbDifficulty = diff.id;
    this._syncDifficultyHighlight();
    const lbKey = `${diff.id}:${this.lbDivision}`;
    this.refreshLeaderboard({ diff: diff.id, div: this.lbDivision, force: !this._lbCache[lbKey] });

    // 先等待服务端完成 /api/corridor/start 建局并下发第 1 关加密题目，再抬闸起跑（彻底封堵延迟 /start 偷跑 450ms 漏洞！）
    this._startingRun = true;
    this.state = 'starting';
    this.player.qteLocked = true;
    if (this.uiKiosk) this.uiKiosk.classList.remove('show');
    const startRes = await this._startServerRun(diff.id);
    this._startingRun = false;
    if (this.state !== 'starting' || startRes.stale) return;
    if (!startRes.ok) {
      this.enterKioskGate({ silent: true });
      if (this.showToast) this.showToast(`${startRes.error || '暂时无法开始挑战，请稍后再试'}`);
      return;
    }

    this.cleared.clear();
    this.runActive = true;
    this.autoRunActive = true;
    this.retryPause = 0;
    this._runAnimPhase = 0;
    this.combo = 0;
    this.perfectCount = 0;
    this._lastJudge = null;
    this._wrongFlashTimer = 0;
    this.runElapsed = 0;
    this._runStartWallMs = Date.now();
    this._runStartPerfMs = performance.now();
    this._runDtSumMs = 0;
    this._waitingNextStageSince = 0;
    this.cooldown = 0;
    this.state = 'autorun';
    this.stage = null;
    this.anchorX = LANE_XS[2];
    this.player.qteLocked = true;
    document.body.classList.remove('corridor-kiosk-locked');
    document.body.classList.add('corridor-autorun');

    // 从北门刷卡闸机后方自动冲刺起跑，面朝南 (+Z)
    this.player.teleport(this.anchorX, -76.2, 0);
    this._syncPrevPos();
    this._showStandbyDock(STAGES[0]);
    this.showToast(
      diff.classic
        ? '刷卡成功！【初窥门径】自动起跑！原版 7 关经典 QTE 挑战开始！'
        : (this.touchMode
          ? `刷卡成功！【${diff.name}】自动起跑！点击屏幕方向按钮极速冲关！`
          : `刷卡成功！【${diff.name}】自动起跑！按屏幕按键序列极速冲关！`)
    );
    this._updateHUD();
  }

  _recordStageInput(normKey, rawCode, opts) {
    const nowPerf = performance.now();
    const t = this._qteStageEnterPerfMs > 0 ? Math.max(0, Math.round(nowPerf - this._qteStageEnterPerfMs)) : 0;
    const ev = {
      k: normKey,
      t,
      h: -1,
      src: (opts && opts.src === 'pt') ? 'pt' : 'kb',
      tr: (opts && opts.trusted === false) ? 0 : 1,
      _downPerf: nowPerf,
      _rawCode: rawCode || normKey,
    };
    this._stageEvents.push(ev);
    if (this._stageEvents.length > 60) this._stageEvents.shift();
    if (rawCode) this._activeKeyEv.set(rawCode, ev);
    return ev;
  }

  onKeyUp(code) {
    if (!code) return;
    const ev = this._activeKeyEv.get(code);
    if (ev && ev.h < 0) {
      ev.h = Math.max(0, Math.round(performance.now() - ev._downPerf));
      this._activeKeyEv.delete(code);
    }
  }

  onKeyDown(code, isRepeat = false, opts = null) {
    if (isRepeat) return this.isBusy();
    const isTrusted = !(opts && opts.trusted === false);
    if (!isTrusted) {
      if (this.state === 'qte' && this.stage) {
        this._stageUntrusted = true;
        return true;
      }
      return this.isBusy();
    }
    if (this.state === 'starting') {
      if (code === 'Escape') {
        this.abortChallenge({ returnToStart: true, silent: true });
        return true;
      }
      return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code);
    }
    // 到达北门闸机锁停选难度态：必须选难度刷卡起跑，或按 ESC / 点「✕ 离开」退回门外，禁止自由走动
    if (this.state === 'kiosk') {
      if (code === 'Escape') { this.leaveKioskGate(); return true; }
      if (code === 'Digit1') { this.startChallengeFromGate('easy'); return true; }
      if (code === 'Digit2') { this.startChallengeFromGate('medium'); return true; }
      if (code === 'Digit3') { this.startChallengeFromGate('hard'); return true; }
      if (code === 'KeyF' || code === 'Enter') { this.startChallengeFromGate(this.difficulty); return true; }
      return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code);
    }

    if (this.state === 'tech_puzzle') {
      if (code === 'Escape') {
        this._settleTechVerifyLocally();
        return true;
      }
      return false;
    }
    if (this.state === 'autorun' || this.state === 'anim_pass' || this.state === 'anim_fail') {
      if (code === 'Escape') {
        this.abortChallenge({ returnToStart: true, reason: '已退出挑战，已回到北门起点打卡机' });
        return true;
      }
      // 自动奔跑/过关动画期间拦截移动键，防止误触干扰
      return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code);
    }

    if (this.state !== 'qte' || !this.stage) return false;
    if (code === 'Escape') {
      this.abortChallenge({ returnToStart: true, reason: '已退出挑战，已回到北门起点打卡机' });
      return true;
    }

    const st = this.stage;
    const mapArrow = {
      ArrowUp: 'KeyW',
      ArrowDown: 'KeyS',
      ArrowLeft: 'KeyA',
      ArrowRight: 'KeyD',
    };

    // 初窥门径：原版 7 关经典 QTE（绿色节奏条 timing / 连招 sequence / 快速连打 mash）
    if (st.isClassic) {
      const isAssistKey = code === 'KeyF' || code === 'Enter';
      if (st.mode === 'timing') {
        if (code === 'Space' || isAssistKey) {
          this._stageKeyCount += 1;
          this._recordStageInput(isAssistKey ? 'Assist' : 'Space', code, opts);
          const ok = this.barPos >= st.greenStart && this.barPos <= st.greenEnd;
          this._finishQTE(ok);
          return true;
        }
        return true;
      }
      if (st.mode === 'mash') {
        if (code === 'Space' || isAssistKey) {
          this._stageKeyCount += 1;
          this._recordStageInput(isAssistKey ? 'Assist' : 'Space', code, opts);
          this.mashCount++;
          this._playRhythmSfx('arrow', this.mashCount - 1);
          this._renderQTEBody();
          if (this.mashCount >= st.mashTarget) this._finishQTE(true);
          return true;
        }
        return true;
      }
      if (st.mode === 'sequence') {
        const expect = st.keys[this.seqIdx];
        if (isAssistKey) {
          this._stageKeyCount += 1;
          this._recordStageInput('Assist', code, opts);
          const curStep = this.seqIdx;
          this.seqIdx++;
          this._playRhythmSfx(expect === 'Space' ? 'ready' : 'arrow', curStep);
          this._renderQTEBody();
          if (this.seqIdx >= st.keys.length) this._finishQTE(true);
          return true;
        }
        const norm = mapArrow[code] || code;
        if (norm === expect) {
          this._stageKeyCount += 1;
          this._recordStageInput(norm, code, opts);
          const curStep = this.seqIdx;
          this.seqIdx++;
          this._playRhythmSfx(norm === 'Space' ? 'ready' : 'arrow', curStep);
          this._renderQTEBody();
          if (this.seqIdx >= st.keys.length) this._finishQTE(true);
        } else if (norm === 'Space' && !st.hasSpace) {
          this._playRhythmSfx('wrong');
        } else if (QTE_KEY_POOL.includes(norm)) {
          this._recordStageInput(norm, code, opts);
          this._finishQTE(false);
        }
        return true;
      }
      return false;
    }

    const norm = (code === 'Enter' ? 'Space' : mapArrow[code]) || code;
    const secret = _STAGE_SECRET_STORE.get(this);

    // 零明文位图盲评模式（hard 及静默加试）：前端无明文题库，支持退格修正，按满长度即发服务端验真
    if (st.blind) {
      if (this._blindVerifying) return true;
      if (code === 'Backspace') {
        if (this.seqIdx > 0) {
          this.seqIdx -= 1;
          if (this._stageEvents.length) this._stageEvents.pop();
          this._renderQTEBody();
        }
        return true;
      }
      if (QTE_KEY_POOL.includes(norm)) {
        if (this.seqIdx >= st.keyCount) return true;
        this._stageKeyCount += 1;
        this._recordStageInput(norm, code, opts);
        const decoyKeys = (secret && Array.isArray(secret.activeDecoy)) ? secret.activeDecoy : [];
        if (decoyKeys.length >= 5 && this._stageEvents.length === 5 && !this._honeypotTripped) {
          let hitPrefix = true;
          for (let di = 0; di < 5; di++) {
            if (this._stageEvents[di].k !== decoyKeys[di]) { hitPrefix = false; break; }
          }
          if (hitPrefix) this._honeypotTripped = 'dom_bait';
        }
        const curStep = this.seqIdx;
        this.seqIdx += 1;
        this._playRhythmSfx(norm === 'Space' ? 'ready' : 'arrow', curStep);
        this._renderQTEBody();
        if (this.seqIdx >= st.keyCount) {
          this._verifyBlindStageNow();
        }
        return true;
      }
      return false;
    }

    const activeKeys = secret ? secret.activeKeys : [];

    // 进阶自由序列操作：WASD / ↑↓←→ 与可选 SPACE（仅在连续按错且命中 ≥5 个诱饵前缀时判蜜罐，零误杀）
    if (QTE_KEY_POOL.includes(norm)) {
      if (this.seqIdx >= activeKeys.length) return true;
      const decoyKeys = (secret && Array.isArray(secret.activeDecoy)) ? secret.activeDecoy : [];
      const expect = activeKeys[this.seqIdx];
      if (norm === expect) {
        this._decoyStreak = 0;
        this._stageKeyCount += 1;
        this._recordStageInput(norm, code, opts);
        const curStep = this.seqIdx;
        this.seqIdx++;
        if (this.seqIdx >= activeKeys.length) {
          const remainRatio = THREE.MathUtils.clamp(this.qteLeft / Math.max(0.1, this.activeTimeLimit), 0, 1);
          const perfFloor = this.touchMode ? Math.max(0.28, st.perfectMinRemain - 0.08) : st.perfectMinRemain;
          const grade = (this._stageMistakes === 0 && remainRatio >= perfFloor)
            ? 'PERFECT'
            : (remainRatio >= 0.18 ? 'GREAT' : 'GOOD');
          this._finishQTE(true, grade);
        } else {
          this._playRhythmSfx(norm === 'Space' ? 'ready' : 'arrow', curStep);
          this._renderQTEBody();
        }
      } else if (norm === 'Space' && !st.hasSpace) {
        this._playRhythmSfx('wrong');
      } else {
        if (decoyKeys.length >= 5) {
          if (norm === decoyKeys[this._decoyStreak]) {
            this._decoyStreak += 1;
            if (this._decoyStreak >= 5 && !this._honeypotTripped) {
              this._honeypotTripped = 'dom_bait';
            }
          } else {
            this._decoyStreak = norm === decoyKeys[0] ? 1 : 0;
          }
        }
        this._stageKeyCount += 1;
        this._recordStageInput(norm, code, opts);
        this.seqIdx = 0;
        this._stageMistakes += 1;
        this._wrongFlashTimer = 0.24;
        this._playRhythmSfx('wrong');
        this._renderQTEBody();
      }
      return true;
    }
    return false;
  }

  _showStandbyDock(nextBaseStage) {
    if (!this.uiBox || !this.runActive) return;
    this.touchMode = isTouchPreferred();
    const diffCfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.easy;
    const isClassic = !!diffCfg.classic;
    const dName = diffCfg.name || '初窥门径';
    const nextIdx = nextBaseStage ? nextBaseStage.idx : 7;
    const nextName = nextBaseStage ? nextBaseStage.name : '终点冲刺';
    if (this.uiTitle) {
      const comboBadge = isClassic
        ? ''
        : (this.combo >= 3
          ? ` · ${this.combo} COMBO · FEVER`
          : (this.combo >= 2 ? ` · ${this.combo} COMBO` : ''));
      this.uiTitle.textContent = isClassic
        ? tr(`TD 线路挑战（${dName}）`)
        : tr(`TD 劲舞节拍（${dName}）${comboBadge}`);
    }
    if (this.uiEscBtn) {
      this.uiEscBtn.textContent = tr(this.touchMode ? '✕ 退出' : 'ESC 退出');
    }
    if (this.uiHint) {
      this.uiHint.textContent = nextBaseStage
        ? tr(`自动冲刺中 · 即将进入第 ${nextIdx}/7 关「${nextName}」…`)
        : tr('冲刺过线！');
    }
    if (this.uiContent) {
      const j = this._lastJudge;
      const judgeHtml = j
        ? `<div class="qte-judge grade-${j.grade.toLowerCase()}">${j.label}</div>`
        : `<div class="qte-standby-pill">${tr(isClassic ? '准备就绪 · 即将触发原版 7 关经典 QTE' : (this.touchMode ? '准备就绪 · 紧盯方向序列极速点击' : '准备就绪 · 紧盯按键序列极速冲关'))}</div>`;
      this.uiContent.innerHTML = `<div class="qte-standby-wrap">${judgeHtml}</div>`;
    }
    if (this.uiTimerFill) this.uiTimerFill.style.width = '100%';
    this._renderQTEControls(true);
    document.body.classList.add('qte-active');
    this.uiBox.classList.toggle('classic-mode', isClassic);
    this.uiBox.classList.toggle('fever', !isClassic && this.combo >= 3);
    this.uiBox.classList.add('show', 'standby');
  }

  _beginQTE(baseStage) {
    if (this.onEnterQTE) this.onEnterQTE();
    const stage = this._buildStageChallenge(baseStage, this.difficulty);
    this.stage = stage;
    this.state = 'qte';
    this.autoRunActive = true;
    this.player.qteLocked = true;
    document.body.classList.add('corridor-autorun');
    this.touchMode = isTouchPreferred();
    if (stage.isClassic) {
      this.activeTimeLimit = (stage.timeLimit || 3.0) + (this.touchMode ? 0.7 : 0);
      this.barPos = stage.mode === 'timing' ? 0.05 : 0.0;
    } else {
      this.activeTimeLimit = stage.sweepSec + (this.touchMode ? (stage.touchExtraSec || 0.6) : 0);
      this.barPos = 0.0;
    }
    this.qteLeft = this.activeTimeLimit;
    this.barDir = 1;
    this.seqIdx = 0;
    this.mashCount = 0;
    this._stageMistakes = 0;
    this._wrongFlashTimer = 0;
    this._qteStageEnterMs = Date.now();
    this._qteStageEnterPerfMs = performance.now();
    this._lastStageQteMs = 0;
    this._stageKeyCount = 0;
    this._stageUntrusted = false;
    this._stageEvents = [];
    this._activeKeyEv.clear();
    this._decoyStreak = 0;
    this._blindVerifying = false;

    // 自动把主角对齐到跑道/涵洞中心并面向南 (+Z)
    this.anchorX = stage.snapArr
      ? snapNearest(this.player.position.x, stage.snapArr)
      : THREE.MathUtils.clamp(this.player.position.x, CORR_CX - 4.2, CORR_CX + 4.2);
    this.player.position.set(this.anchorX, 0.08, stage.startZ);
    this.player.facingYaw = 0;
    this.player.root.position.set(this.anchorX, 0.08, stage.startZ);
    this.player.human.rotation.set(0, 0, 0);
    this._syncPrevPos();

    // 预备蓄力微蹲姿态
    const l = this.player.human.userData.limbs;
    l.bodyRoot.position.set(0, -0.06, 0);
    l.bodyRoot.rotation.set(0, 0, 0);
    l.upperBody.rotation.set(0.24, 0, 0);
    l.legL.rotation.set(-0.35, 0, 0); l.shinL.rotation.set(0.55, 0, 0);
    l.legR.rotation.set(-0.35, 0, 0); l.shinR.rotation.set(0.55, 0, 0);
    l.armL.rotation.set(-0.5, 0, 0.15); l.forearmL.rotation.set(-0.7, 0, 0);
    l.armR.rotation.set(-0.5, 0, -0.15); l.forearmR.rotation.set(-0.7, 0, 0);

    if (!this.runActive) {
      this.runActive = true;
      this.combo = 0;
      this.perfectCount = 0;
      this._lastJudge = null;
      this.runElapsed = 0;
      this._runStartWallMs = Date.now();
      if (stage.idx === 1) {
        this._startServerRun(this.difficulty);
      }
    }

    const dName = DIFFICULTIES[this.difficulty]?.name || '初窥门径';
    const comboBadge = stage.isClassic
      ? ''
      : (this.combo >= 3
        ? ` · ${this.combo} COMBO`
        : (this.combo >= 2 ? ` · ${this.combo} COMBO` : ''));
    this.uiTitle.textContent = tr(`关卡 ${stage.idx}/7 · ${stage.name}（${dName}）${comboBadge}`);
    this.uiHint.textContent = tr(this.touchMode ? (stage.touchHint || stage.hint) : stage.hint);
    if (this.uiEscBtn) {
      this.uiEscBtn.textContent = tr(this.touchMode ? '✕ 退出' : 'ESC 退出');
    }
    this._renderQTEBody();
    if (this.uiTimerFill) this.uiTimerFill.style.width = '100%';
    document.body.classList.add('qte-active');
    this.uiBox.classList.toggle('classic-mode', !!stage.isClassic);
    this.uiBox.classList.toggle('fever', !stage.isClassic && this.combo >= 3);
    this.uiBox.classList.remove('standby', 'verify-mode');
    this.uiBox.classList.add('show');
    if (this.uiKiosk) this.uiKiosk.classList.remove('show');
  }

  _bindTapButton(btn, keyCode) {
    // 统一用 pointerdown 实现 0ms 瞬时响应，同步在 pointerup 记录真实按压时长并拦截脚本伪造事件
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e && e.isTrusted === false) {
        this._stageUntrusted = true;
        return;
      }
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 110);
      this.onKeyDown(keyCode, false, { trusted: e.isTrusted !== false, src: 'pt' });
    });
    const finishTap = () => this.onKeyUp(keyCode);
    btn.addEventListener('pointerup', finishTap);
    btn.addEventListener('pointercancel', finishTap);
  }

  _renderQTEControls(isStandby = false) {
    if (!this.uiControls) return;
    this.uiControls.innerHTML = '';

    const st = this.stage;
    // 初窥门径原版节奏条（timing）与快速连打（mash）：保留原版单枚醒目空格判定大键
    if (!isStandby && st && st.isClassic && st.mode === 'timing') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qte-btn qte-pad-single qte-beat-btn ready hot';
      btn.textContent = this.touchMode
        ? tr(st.actionLabel || '绿区点击判定')
        : `${tr(st.actionLabel || '按下判定')} [SPACE]`;
      this._bindTapButton(btn, 'Space');
      this.uiControls.appendChild(btn);
      return;
    }
    if (!isStandby && st && st.isClassic && st.mode === 'mash') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qte-btn qte-pad-single qte-beat-btn ready hot';
      btn.textContent = tr(`快速连点推进 (${this.mashCount}/${st.mashTarget})`);
      this._bindTapButton(btn, 'Space');
      this.uiControls.appendChild(btn);
      return;
    }

    const isClassic = !!(st && st.isClassic);
    const classicKeys = (isClassic && Array.isArray(st.keys)) ? st.keys : [];
    const active = !isStandby && st && (isClassic ? this.seqIdx < classicKeys.length : this.seqIdx < (st.keyCount || 0));
    const hasSpace = !!(active && st.hasSpace);
    // 进阶/高难彻底取消下方按键 .hot 剧透高亮，杜绝脚本直接点 .hot 答案（初窥门径保留新手高亮引导）
    const expect = (active && isClassic) ? classicKeys[this.seqIdx] : null;
    const expectSpace = expect === 'Space';

    // 模拟真实键盘倒 T 字方向键（上 W / 下左中右 A S D）+ 右侧大空格键（不再写入 data-qte-key 属性防 DOM 抓取）
    const cluster = document.createElement('div');
    cluster.className = 'qte-kb-cluster';

    const wasdGrid = document.createElement('div');
    wasdGrid.className = 'qte-wasd-grid';
    for (const k of DIR_PAD_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const slotCls = DIR_KB_SLOT[k] || '';
      btn.className =
        `qte-btn qte-pad-key qte-kb-key ${slotCls}` +
        (k === expect ? ' hot' : '') +
        (isStandby ? ' dim' : (expectSpace ? ' muted' : ''));
      btn.innerHTML =
        `<span class="qte-pk-ico">${DIR_ARROW_GLYPH[k]}</span>` +
        (this.touchMode ? '' : `<span class="qte-pk-sub">${DIR_KEY_SUB[k]}</span>`);
      if (!isStandby) this._bindTapButton(btn, k);
      wasdGrid.appendChild(btn);
    }

    const beatBtn = document.createElement('button');
    beatBtn.type = 'button';
    beatBtn.className =
      'qte-btn qte-beat-btn' +
      (expectSpace ? ' ready hot' : (isStandby ? ' dim' : (!hasSpace ? ' unused' : '')));
    const beatMain = expectSpace
      ? (this.touchMode ? tr('空格') : 'SPACE')
      : (this.touchMode ? tr('空格') : 'SPACE');
    const beatSub = isStandby
      ? tr('冲刺中…')
      : (expectSpace
        ? tr(this.touchMode ? '立刻点击！' : '立即按下！')
        : (hasSpace ? tr(this.touchMode ? '按序列点击' : '按序列按下') : tr('本关无需')));
    beatBtn.innerHTML =
      `<span class="qte-beat-k">${beatMain}</span>` +
      `<span class="qte-beat-sub">${beatSub}</span>`;
    if (!isStandby) this._bindTapButton(beatBtn, 'Space');

    cluster.append(wasdGrid, beatBtn);
    this.uiControls.appendChild(cluster);

    // 隐形按钮蜜罐（屏外 -9999px、tabindex=-1，真人鼠标/触屏/键盘绝对碰不到，专钓 .qte-btn.hot 自动点击外挂！）
    if (!isStandby && st && !st.isClassic) {
      const honeyBtn = document.createElement('button');
      honeyBtn.type = 'button';
      honeyBtn.tabIndex = -1;
      honeyBtn.setAttribute('aria-hidden', 'true');
      honeyBtn.className = 'qte-btn hot qte-honey-btn';
      honeyBtn.textContent = 'KEY';
      const tripBtn = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._honeypotTripped = 'btn_decoy';
      };
      honeyBtn.addEventListener('pointerdown', tripBtn);
      honeyBtn.addEventListener('click', tripBtn);
      this.uiControls.appendChild(honeyBtn);
    }
  }

  _renderQTEBody() {
    const st = this.stage;
    if (!st) return;

    // 初窥门径：原版 7 关经典 QTE 视图（绿色节奏条 / 快速连打条 / 经典连招序列）
    if (st.isClassic) {
      if (st.mode === 'timing') {
        this.uiContent.innerHTML = `
          <div class="qte-bar-track">
            <div class="qte-bar-zone" style="left:${st.greenStart * 100}%;width:${(st.greenEnd - st.greenStart) * 100}%"></div>
            <div class="qte-bar-cursor" id="qte-cursor" style="left:${this.barPos * 100}%"></div>
          </div>`;
      } else if (st.mode === 'mash') {
        const pct = Math.min(100, Math.round((this.mashCount / st.mashTarget) * 100));
        const lbl = this.touchMode
          ? tr(`已连点：${this.mashCount} / ${st.mashTarget}`)
          : tr(`连按 SPACE：${this.mashCount} / ${st.mashTarget}`);
        this.uiContent.innerHTML = `
          <div class="qte-mash-wrap">
            <div class="qte-mash-fill" style="width:${pct}%"></div>
            <span>${lbl}</span>
          </div>`;
      } else if (st.mode === 'sequence') {
        const chips = st.keys.map((k, i) => {
          const isDone = i < this.seqIdx;
          const isSpace = k === 'Space';
          const cls = (isDone ? 'done' : (i === this.seqIdx ? 'curr' : '')) + (isSpace ? ' space-chip' : '');
          if (isSpace) {
            const subTxt = tr(this.touchMode ? '空格' : 'SPACE');
            return `<span class="qte-key qte-arrow-chip ${cls}"><b class="qte-karr qte-kspace">␣</b><em class="qte-ksub">${subTxt}</em></span>`;
          }
          const arrow = DIR_ARROW_GLYPH[k] || '?';
          const sub = this.touchMode ? '' : `<em class="qte-ksub">${DIR_KEY_SUB[k]}</em>`;
          return `<span class="qte-key qte-arrow-chip ${cls}"><b class="qte-karr">${arrow}</b>${sub}</span>`;
        }).join('<span class="qte-arrow">→</span>');
        this.uiContent.innerHTML = `<div class="qte-seq qte-rhythm-row">${chips}</div>`;
      }
      this._renderQTEControls(false);
      return;
    }

    const shakeCls = this._wrongFlashTimer > 0 ? ' shake' : '';
    const secret = _STAGE_SECRET_STORE.get(this);
    const activeKeys = secret ? secret.activeKeys : [];
    const activeRev = secret ? secret.activeRev : [];

    const perfFloor = this.touchMode ? Math.max(0.28, st.perfectMinRemain - 0.08) : st.perfectMinRemain;
    const remainRatio = THREE.MathUtils.clamp(this.qteLeft / Math.max(0.1, this.activeTimeLimit), 0, 1);
    const pacePct = (remainRatio * 100).toFixed(1);
    const paceZone = (this._stageMistakes === 0 && remainRatio >= perfFloor)
      ? 'perfect'
      : (remainRatio >= 0.18 ? 'great' : 'warn');
    const paceTag = paceZone === 'perfect'
      ? tr('PERFECT 速通')
      : (paceZone === 'great' ? tr('GREAT') : tr('快超时!'));

    const paceBarHtml = `
      <div class="qte-pace-track zone-${paceZone}" id="qte-pace-track" data-zone="${paceZone}">
        <div class="qte-pace-fill" id="qte-pace-fill" style="width:${pacePct}%"></div>
        <div class="qte-pace-mark" style="left:${(perfFloor * 100).toFixed(1)}%" aria-hidden="true"></div>
        <span class="qte-pace-tag" id="qte-pace-tag">${paceTag}</span>
      </div>`;

    // 隐形 DOM 诱饵蜜罐（屏幕外不可见，内置服务端生成的假序列 decoyKeys，专钓 querySelectorAll('.qte-arrow-chip') 抓题外挂！）
    const activeDecoy = (secret && Array.isArray(secret.activeDecoy)) ? secret.activeDecoy : [];
    const honeyChips = activeDecoy.map((dk, i) => {
      const arrow = dk === 'Space' ? '␣' : (DIR_ARROW_GLYPH[dk] || '↑');
      const sub = dk === 'Space' ? 'SPACE' : (DIR_KEY_SUB[dk] || 'W');
      return `<span class="qte-key qte-arrow-chip${i === this.seqIdx ? ' curr' : ''}" data-qte-key="${dk}"><b class="qte-karr">${arrow}</b><em class="qte-ksub">${sub}</em></span>`;
    }).join('');
    const honeyHtml = honeyChips ? `<div class="qte-honey-trap" aria-hidden="true">${honeyChips}</div>` : '';

    // 服务端零明文位图盲评模式：直接渲染服务端生成的防 OCR PNG + 极简输入进度槽（客户端零明文题库！）
    if (st.blind && secret && secret.activeImg) {
      const slots = Array.from({ length: st.keyCount }, (_, idx) => {
        const cls = idx < this.seqIdx ? 'filled' : (idx === this.seqIdx ? 'curr' : '');
        return `<span class="qte-bslot ${cls}"></span>`;
      }).join('');
      this.uiContent.innerHTML =
        `<div class="qte-seq-canvas-wrap${shakeCls}"><img class="qte-seq-img" src="${secret.activeImg}" width="${secret.activeImgW || 400}" height="${secret.activeImgH || 72}" alt="" draggable="false"></div>` +
        `<div class="qte-blind-slots" aria-hidden="true">${slots}</div>${honeyHtml}${paceBarHtml}`;
      this._renderQTEControls(false);
      return;
    }

    // 进阶 Canvas 矢量绘制按键序列
    this.uiContent.innerHTML = `<div class="qte-seq-canvas-wrap${shakeCls}"><canvas class="qte-seq-canvas" id="qte-seq-canvas" aria-hidden="true"></canvas></div>${honeyHtml}${paceBarHtml}`;
    const cv = document.getElementById('qte-seq-canvas');
    drawRhythmCanvas(cv, activeKeys, activeRev, this.seqIdx, {
      touchMode: this.touchMode,
      wrongFlash: this._wrongFlashTimer > 0,
      jitterSeed: secret ? secret.jitterSeed : 1,
      hell: false,
    });
    this._renderQTEControls(false);
  }

  _finishQTE(success, grade = 'GREAT') {
    this.animT = 0;
    const isClassic = !!(this.stage && this.stage.isClassic);
    const isFever = !isClassic && this.combo >= 2; // 本关过关后将达到 3+ COMBO 进入 FEVER
    const speedBonus = (!isClassic && success && grade === 'PERFECT') ? (isFever ? 1.20 : 1.14) : 1.0;
    this.animDur = (success ? this.stage.passDur : this.stage.failDur) / speedBonus;
    this.state = success ? 'anim_pass' : 'anim_fail';
    if (success) {
      this._lastStageQteMs = this._qteStageEnterPerfMs > 0
        ? Math.max(0, Math.round(performance.now() - this._qteStageEnterPerfMs))
        : (this._qteStageEnterMs > 0 ? Math.max(0, Date.now() - this._qteStageEnterMs) : 0);
      if (isClassic) {
        this._playRhythmSfx('great');
        this._lastJudge = { grade: 'GREAT', label: tr(`通过「${this.stage.name}」！`), ts: Date.now() };
      } else {
        this.combo += 1;
        if (grade === 'PERFECT') {
          this.perfectCount += 1;
          this._spawnPerfectSparkles(this.anchorX, this.player.position.z);
        }
        this._playRhythmSfx(grade.toLowerCase());
        const comboSuffix = this.combo >= 3
          ? ` ×${this.combo}`
          : (this.combo >= 2 ? ` ×${this.combo}` : '');
        const label = grade === 'PERFECT'
          ? `PERFECT!${comboSuffix}`
          : (grade === 'GREAT' ? `GREAT!${comboSuffix}` : `GOOD!${comboSuffix}`);
        this._lastJudge = { grade, label, ts: Date.now() };
      }
      const nextBase = STAGES[this.cleared.size + 1] || null;
      this._showStandbyDock(nextBase);
    } else {
      this.combo = 0;
      this._playRhythmSfx('miss');
      this._lastJudge = { grade: 'MISS', label: isClassic ? tr('QTE 失误 · 起身再来！') : tr('MISS · 起身再来！'), ts: Date.now() };
      // 失误跌落时：高难或已命中蜜罐/升级地狱模式，趁 1.85s 窗口向服务端上报并换取新题目
      if ((this.difficulty === 'hard' || this._honeypotTripped || (this.stage && this.stage.blind)) && this._runToken && !this._runGuestMode && this.stage) {
        this._requestStageRetry(this.stage.idx);
      }
      this._showStandbyDock(STAGES[this.cleared.size] || null);
      this.showToast(
        isClassic
          ? `QTE 失误！从「${this.stage.name}」摔了下来，起身自动重来`
          : (this.touchMode
            ? `没来得及点完！从「${this.stage.name}」摔了下来，起身自动重来`
            : `没来得及按完！从「${this.stage.name}」摔了下来，起身自动重来`)
      );
    }
  }

  _cancelQTE() {
    if (!this.stage) {
      this._hideQTE();
      this.state = 'idle';
      this.player.qteLocked = false;
      return;
    }
    this._hideQTE();
    this._resetPlayerLimbs();
    this.player.position.z = this.stage.failZ;
    this.player.teleport(this.anchorX, this.stage.failZ, 0);
    this._syncPrevPos();
    this.player.qteLocked = false;
    this.state = 'idle';
    this.stage = null;
    this.cooldown = 1.6;
  }

  _hideQTE() {
    document.body.classList.remove('qte-active');
    if (this.uiBox) this.uiBox.classList.remove('show', 'standby', 'fever', 'classic-mode', 'verify-mode');
  }

  _settleTechVerifyLocally() {
    const finishMs = this._techFinishMs || Math.round(this.runElapsed * 1000);
    const diff = normDiffId(this.difficulty);
    this._clearServerRun({ notifyServer: true });
    this.runActive = false;
    this.autoRunActive = false;
    this.state = 'idle';
    this.player.qteLocked = false;
    document.body.classList.remove('corridor-autorun');
    this._hideQTE();
    this.runElapsed = finishMs / 1000;
    this.lbDifficulty = diff;
    this.lbDivision = 'tech';
    this._syncDifficultyHighlight();
    this.refreshLeaderboard({ diff, div: 'tech', force: true });
    this._updateHUD();
    const secStr = (finishMs / 1000).toFixed(2);
    this.showToast(`7/7 通关 · ${secStr}s`);
  }

  _openVerifyModal(qObj, runGen, finishMs = 0) {
    if (!this.uiBox || !qObj) return;
    this.state = 'tech_puzzle';
    this.runActive = true;
    this.autoRunActive = false;
    this.player.qteLocked = true;
    this._techPuzzle = qObj;
    this._techFinishMs = Number.isFinite(Number(finishMs)) && Number(finishMs) > 0 ? Number(finishMs) : Math.round(this.runElapsed * 1000);
    this._techPuzzleTotal = Math.max(10, Number(qObj.t) || 25);
    this._techPuzzleLeft = this._techPuzzleTotal;
    this._techPuzzleSubmitting = false;

    if (this.uiTitle) this.uiTitle.textContent = tr('冲线验证');
    if (this.uiHint) this.uiHint.textContent = '';
    if (this.uiEscBtn) this.uiEscBtn.textContent = tr('✕ 退出');
    if (this.uiContent) {
      this.uiContent.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'qte-verify-card';

      const head = document.createElement('div');
      head.className = 'qte-verify-head';
      const cdEl = document.createElement('span');
      cdEl.className = 'qte-verify-cd';
      cdEl.id = 'qte-tech-cd';
      cdEl.textContent = `${Math.ceil(this._techPuzzleTotal)}s`;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'qte-verify-copy';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { navigator.clipboard?.writeText(qObj.p || ''); copyBtn.textContent = '已复制'; } catch {}
      });
      head.append(cdEl, copyBtn);

      const code = document.createElement('div');
      code.className = 'qte-verify-prompt';
      code.textContent = qObj.p || '';

      const errEl = document.createElement('div');
      errEl.className = 'qte-verify-err';
      errEl.id = 'qte-tech-err';

      box.append(head, code, errEl);
      this.uiContent.appendChild(box);
    }

    if (this.uiControls) {
      this.uiControls.innerHTML = '';
      const form = document.createElement('form');
      form.className = 'qte-verify-form';
      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'qte-tech-input';
      input.className = 'qte-verify-input';
      input.placeholder = '输入结果';
      input.autocomplete = 'off';
      input.spellcheck = false;
      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.id = 'qte-tech-submit';
      submitBtn.className = 'qte-verify-submit';
      submitBtn.textContent = '确认';

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this._techPuzzleSubmitting || this.state !== 'tech_puzzle' || runGen !== this._runGen) return;
        const ans = input.value.trim();
        const errEl = document.getElementById('qte-tech-err');
        if (!ans) {
          if (errEl) errEl.textContent = '请输入结果';
          input.focus();
          return;
        }
        this._techPuzzleSubmitting = true;
        submitBtn.disabled = true;
        submitBtn.textContent = '…';
        try {
          const r = await fetch('/api/corridor/tech-solve', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
            body: JSON.stringify({ t: this._runToken, n: this._runNonce, a: ans }),
          });
          if (runGen !== this._runGen || this.state !== 'tech_puzzle') return;
          const data = await r.json().catch(() => ({}));
          if (r.ok && data.ok && data.finished) {
            this._runToken = null;
            this._runNonce = null;
            this._techPuzzle = null;
            this.runActive = false;
            this.state = 'idle';
            this.player.qteLocked = false;
            document.body.classList.remove('corridor-autorun');
            this._hideQTE();
            const diff = normDiffId(data.difficulty || this.difficulty);
            const div = data.div === 'tech' ? 'tech' : 'craft';
            const authMs = Number.isFinite(Number(data.timeMs)) ? Number(data.timeMs) : Math.round(this.runElapsed * 1000);
            const secStr = (authMs / 1000).toFixed(2);
            this.runElapsed = authMs / 1000;
            this.lbDifficulty = diff;
            this.lbDivision = div;
            this._lbCache[`${diff}:${div}`] = data;
            this._lbFetchAt[`${diff}:${div}`] = Date.now();
            this._syncDifficultyHighlight();
            this._renderLeaderboard();
            this._updateHUD();
            this.showToast(`7/7 通关 · ${secStr}s`);
            return;
          }
          if (data.wrong) {
            this._techPuzzleSubmitting = false;
            submitBtn.disabled = false;
            submitBtn.textContent = '确认';
            if (errEl) errEl.textContent = data.error || '结果有误';
            this._playRhythmSfx('wrong');
            input.select();
            input.focus();
            return;
          }
          this._clearServerRun({ notifyServer: false });
          this.runActive = false;
          this.state = 'idle';
          this.player.qteLocked = false;
          document.body.classList.remove('corridor-autorun');
          this._hideQTE();
          this.showToast(data.error || '验证未通过，请重新挑战');
        } catch {
          this._techPuzzleSubmitting = false;
          submitBtn.disabled = false;
          submitBtn.textContent = '确认';
          if (errEl) errEl.textContent = '网络异常，请重试';
        }
      });

      form.append(input, submitBtn);
      this.uiControls.appendChild(form);
      setTimeout(() => { try { input.focus(); } catch {} }, 60);
    }

    if (this.uiTimerFill) this.uiTimerFill.style.width = '100%';
    document.body.classList.add('qte-active');
    this.uiBox.classList.remove('standby', 'classic-mode', 'fever');
    this.uiBox.classList.add('show', 'verify-mode');
  }

  _spawnPerfectSparkles(x, z) {
    if (!this.sparkles) return;
    for (let i = 0; i < this.sparkles.length; i++) {
      const sk = this.sparkles[i];
      const ang = (i / this.sparkles.length) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.8 + Math.random() * 2.2;
      sk.mesh.visible = true;
      sk.mesh.position.set(x, 1.35 + Math.random() * 0.4, z);
      sk.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      sk.mesh.updateMatrixWorld();
      sk.vel.set(Math.cos(ang) * spd, 2.2 + Math.random() * 2.4, Math.sin(ang) * spd);
      sk.life = 0.65 + Math.random() * 0.25;
    }
  }

  _spawnWaterSplash(x, z) {
    for (const sp of this.splashes) {
      sp.mesh.visible = true;
      sp.mesh.position.set(x + (Math.random() - 0.5) * 0.6, 0.3, z + (Math.random() - 0.5) * 0.6);
      sp.vel.set((Math.random() - 0.5) * 3.8, 2.8 + Math.random() * 2.8, (Math.random() - 0.5) * 3.8);
      sp.life = 0.9;
    }
  }

  _formatScoreMs(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '--';
    const totalSec = ms / 1000;
    if (totalSec < 60) return `${totalSec.toFixed(2)}s`;
    const mins = Math.floor(totalSec / 60);
    const secs = (totalSec - mins * 60).toFixed(2).padStart(5, '0');
    return `${mins}:${secs}`;
  }

  _renderLeaderboard() {
    if (!this.uiLbList) return;
    const diff = normDiffId(this.lbDifficulty);
    const div = this.lbDivision === 'tech' ? 'tech' : 'craft';
    const key = `${diff}:${div}`;
    const data = this._lbCache[key];
    const auth = this.getAuthInfo ? this.getAuthInfo() : null;

    this.uiLbList.innerHTML = '';
    if (!data) {
      const empty = document.createElement('div');
      empty.className = 'clb-empty';
      empty.textContent = tr(this._lbFetchingKey === key ? '加载中…' : '暂无记录');
      this.uiLbList.appendChild(empty);
      return;
    }

    const list = Array.isArray(data.list) ? data.list : [];
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'clb-empty';
      empty.textContent = tr('暂无记录');
      this.uiLbList.appendChild(empty);
      return;
    }

    const myId = (auth && auth.id) || (data.me && data.me.id) || null;
    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'clb-row' + (myId && item.userId === myId ? ' is-me' : '');
      row.setAttribute('role', 'listitem');

      const left = document.createElement('div');
      left.className = 'clb-row-left';

      const rk = document.createElement('span');
      rk.className = 'clb-rank' + (item.rank <= 3 ? ` r${item.rank}` : '');
      rk.textContent = String(item.rank);
      left.appendChild(rk);

      const nm = document.createElement('span');
      nm.className = 'clb-name';
      nm.appendChild(createIdentityEl({
        userId: item.userId,
        seed: item.pixelCodeSeed || String(item.userId || ''),
        remark: item.remark || item.name || '',
        isSelf: Boolean(myId && item.userId === myId),
        selfLabel: tr('我'),
        size: 'xs',
      }));
      left.appendChild(nm);

      if (item.vstatus === 'student' || item.vstatus === 'alumni') {
        const vt = document.createElement('span');
        vt.className = 'clb-vtag';
        vt.textContent = item.vstatus === 'alumni' ? '校友' : '北航';
        left.appendChild(vt);
      }

      const tm = document.createElement('span');
      tm.className = 'clb-time';
      tm.textContent = this._formatScoreMs(item.bestMs);

      row.appendChild(left);
      row.appendChild(tm);
      this.uiLbList.appendChild(row);
    }
  }

  async refreshLeaderboard({ diff = this.lbDifficulty, div = this.lbDivision, force = false } = {}) {
    const d = normDiffId(diff);
    const v = div === 'tech' ? 'tech' : 'craft';
    const key = `${d}:${v}`;
    const now = Date.now();
    if (this._lbFetchingKey === key) return;
    if (!force && this._lbCache[key] && now - (this._lbFetchAt[key] || 0) < 5000) {
      this._renderLeaderboard();
      return;
    }
    this._lbFetchingKey = key;
    this._renderLeaderboard();
    try {
      const r = await fetch(`/api/corridor/leaderboard?difficulty=${encodeURIComponent(d)}&division=${encodeURIComponent(v)}`, { credentials: 'same-origin' });
      if (r.ok) {
        this._lbCache[key] = await r.json();
        this._lbFetchAt[key] = Date.now();
        const auth = this.getAuthInfo ? this.getAuthInfo() : null;
        this._lastFetchedAuthSig = auth ? `${auth.id}:${auth.name}:${auth.vstatus || ''}` : 'guest';
      }
    } catch {}
    if (this._lbFetchingKey === key) this._lbFetchingKey = '';
    this._renderLeaderboard();
  }

  _reportStageClear(stageIdx, localMs) {
    const runGen = this._runGen;
    const isFinal = stageIdx === STAGES.length;
    const stageQteMs = Math.max(0, Math.round(this._lastStageQteMs || 0));
    const stageKeyCount = Math.max(0, Math.round(this._stageKeyCount || 0));
    const stageUntrusted = !!this._stageUntrusted;
    const stageEvents = (this._stageEvents || []).map(({ k, t, h, src, tr: trFlag }) => ({
      k, t, h, src, tr: trFlag,
    }));
    const wdFlag = detectAutomationEnv() ? 1 : 0;
    const hpFlag = this._honeypotTripped || '';
    const wallElapsed = this._runStartWallMs > 0 ? (Date.now() - this._runStartWallMs) : 0;
    const perfElapsed = this._runStartPerfMs > 0 ? (performance.now() - this._runStartPerfMs) : wallElapsed;
    const clkDrift = Math.round(Math.abs(wallElapsed - perfElapsed));
    const dtSum = Math.round(this._runDtSumMs || 0);
    this._stageChain = this._stageChain.then(async () => {
      if (runGen !== this._runGen) return;
      const fallbackSec = (Math.max(0, localMs) / 1000).toFixed(2);
      if (!this._runToken || !this._runNonce) {
        if (isFinal) {
          if (this._runGuestMode) {
            this.showToast(`7/7 全部通关！用时 ${fallbackSec}s（注册/登录账号即可计入排行榜）`);
            this.refreshLeaderboard({ force: true });
          } else if (this._runRejectedMsg) {
            this.showToast(`${this._runRejectedMsg}`);
          } else {
            this.showToast(`恭喜！北航体能锻炼走廊 7/7 全部通关！总用时 ${fallbackSec}s`);
          }
        }
        return;
      }

      try {
        const compactEvs = stageEvents.map((ev) => [ev.k, ev.t, ev.h, ev.src === 'pt' ? 1 : 0, ev.tr ? 1 : 0]);
        const packed = encodeClientTelemetry(this._runToken, this._runNonce, stageIdx, this._runSalt, {
          q: stageQteMs,
          u: stageUntrusted ? 1 : 0,
          w: wdFlag,
          cd: clkDrift,
          dt: dtSum,
          hp: hpFlag,
          e: compactEvs,
        });
        const r = await fetch('/api/corridor/stage', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'x-campus': '1',
          },
          body: JSON.stringify({
            t: this._runToken,
            n: this._runNonce,
            s: stageIdx,
            b: packed,
          }),
        });
        if (runGen !== this._runGen) return;
        if (r.ok) {
          const data = await r.json();
          if (runGen !== this._runGen) return;
          if (!isFinal) {
            this._runNonce = data.nonce || null;
            if (typeof data.s === 'string') this._runSalt = data.s;
            const secret = _STAGE_SECRET_STORE.get(this);
            if (secret && this._runToken && this._runNonce && data.p) {
              const decoded = decodeServerStagePayload(this._runToken, this._runNonce, stageIdx + 1, this._runSalt, data.p);
              if (decoded) secret.serverStages.set(stageIdx + 1, decoded);
            }
            return;
          }
          if (data.v === 1 && data.q) {
            if (data.nonce) this._runNonce = data.nonce;
            this._openVerifyModal(data.q, runGen, data.elapsedMs || localMs);
            return;
          }
          this._runToken = null;
          this._runNonce = null;
          const diff = normDiffId(data.difficulty || this.difficulty);
          const div = data.div === 'tech' ? 'tech' : 'craft';
          const dName = DIFFICULTIES[diff]?.name || '初窥门径';
          const authMs = Number.isFinite(Number(data.timeMs)) ? Number(data.timeMs) : localMs;
          const secStr = (authMs / 1000).toFixed(2);
          this.runElapsed = authMs / 1000;
          this.lbDifficulty = diff;
          this.lbDivision = div;
          const cacheKey = `${diff}:${div}`;
          this._lbCache[cacheKey] = data;
          this._lbFetchAt[cacheKey] = Date.now();
          this._syncDifficultyHighlight();
          this._renderLeaderboard();
          this._updateHUD();
          const rk = data?.me?.rank || '-';
          if (data.isFirst) {
            this.showToast(`${dName} 7/7 通关 · ${secStr}s · 第 ${rk} 名`);
          } else if (data.improved) {
            this.showToast(`刷新纪录 · ${secStr}s · 第 ${rk} 名`);
          } else {
            this.showToast(`7/7 通关 · ${secStr}s`);
          }
          return;
        }
        if (r.status === 401) {
          this._runToken = null;
          this._runNonce = null;
          this._runGuestMode = true;
          if (isFinal) {
            this.showToast(`7/7 全部通关！用时 ${fallbackSec}s（注册/登录账号即可计入排行榜）`);
            this.refreshLeaderboard({ force: true });
          }
          return;
        }
        const err = await r.json().catch(() => ({}));
        this._runToken = null;
        this._runNonce = null;
        this._runRejectedMsg = err.error || '本次挑战校验未通过，成绩未计入排行';
        if (isFinal) {
          this.showToast(`${this._runRejectedMsg}`);
        }
      } catch {
        if (runGen !== this._runGen) return;
        this._runToken = null;
        this._runNonce = null;
        this._runRejectedMsg = '网络连接异常，本次成绩暂未计入排行';
        if (isFinal) {
          this.showToast(`恭喜！北航体能锻炼走廊 7/7 全部通关！总用时 ${fallbackSec}s`);
        }
      }
    });
  }

  _updateHudText() {
    if (!this.uiStatus) return;
    const dName = DIFFICULTIES[this.difficulty]?.name || '初窥门径';
    const txt = tr(`TD线路 · ${dName} · ${this.cleared.size}/7 关 · ${this.runElapsed.toFixed(1)}s`);
    if (this.uiStatusText) this.uiStatusText.textContent = txt;
    else this.uiStatus.textContent = txt;
  }

  _updateHUD({ paused = false, teleporting = false } = {}) {
    const inCorridor = !teleporting && this.isInCorridor();
    const nearKiosk = !teleporting && this.isNearKiosk();
    const atKiosk = !teleporting && this.state === 'kiosk';
    const showCorridorUi = inCorridor || nearKiosk || atKiosk;

    if (this.uiStatus) {
      if (inCorridor && !paused && (this.runActive || this.cleared.size > 0)) {
        this.uiStatus.classList.add('show');
        this.uiStatus.classList.toggle('running', !!(this.runActive && this.autoRunActive));
        this._updateHudText();
      } else {
        this.uiStatus.classList.remove('show', 'running');
      }
    }

    if (this.uiKiosk) {
      const showKiosk = atKiosk && !paused;
      this.uiKiosk.classList.toggle('show', showKiosk);
      this.uiKiosk.classList.toggle('ui-occluded', !!paused);
    }

    if (this.uiLb) {
      if (showCorridorUi) {
        this.uiLb.classList.add('show');
        this.uiLb.classList.toggle('ui-occluded', !!paused);
        const auth = this.getAuthInfo ? this.getAuthInfo() : null;
        const authSig = auth ? `${auth.id}:${auth.name}:${auth.vstatus || ''}` : 'guest';
        if (!this._wasInCorridor || authSig !== this._lastAuthSig) {
          const authChanged = authSig !== this._lastFetchedAuthSig;
          this._lastAuthSig = authSig;
          this.refreshLeaderboard({ diff: this.lbDifficulty, div: this.lbDivision, force: authChanged });
        }
      } else {
        this.uiLb.classList.remove('show', 'ui-occluded');
      }
    }
    this._wasInCorridor = showCorridorUi;
  }

  _applyAutoRunPose(dt) {
    const l = this.player?.human?.userData?.limbs;
    if (!l) return 0.08;
    this._runAnimPhase += dt * 15.5;
    const sw = Math.sin(this._runAnimPhase);
    const bounce = Math.abs(Math.sin(this._runAnimPhase)) * 0.085;
    this._resetPlayerLimbs();
    l.upperBody.rotation.x = 0.18;
    l.legL.rotation.x = sw * 0.92;
    l.shinL.rotation.x = Math.max(0, -sw) * 0.85 + 0.12;
    l.legR.rotation.x = -sw * 0.92;
    l.shinR.rotation.x = Math.max(0, sw) * 0.85 + 0.12;
    l.armL.rotation.x = -sw * 0.82;
    l.forearmL.rotation.x = -0.55;
    l.armR.rotation.x = sw * 0.82;
    l.forearmR.rotation.x = -0.55;
    return 0.08 + bounce;
  }

  // 根据关卡 ID 与进度 u ∈ [0, 1] 播放专属过关/跌落 3D 动作动画
  _applyObstacleAnimation(st, u, isPass) {
    const h = this.player.human;
    const l = h.userData.limbs;
    const x0 = this.anchorX;
    let px = x0, py = 0.08, pz = st.startZ;
    this._resetPlayerLimbs();

    if (isPass) {
      if (st.id === 'slope') {
        pz = THREE.MathUtils.lerp(st.startZ, st.endZ, u);
        if (pz < -62.7) {
          const r = THREE.MathUtils.clamp((pz - (-67.3)) / 4.6, 0, 1);
          py = 0.08 + r * 1.65;
          const sw = Math.sin(u * 26) * 0.85;
          l.legL.rotation.x = sw; l.legR.rotation.x = -sw;
          l.shinL.rotation.x = 0.5; l.shinR.rotation.x = 0.5;
          l.armL.rotation.x = -sw; l.armR.rotation.x = sw;
          l.upperBody.rotation.x = 0.35;
        } else {
          const jt = THREE.MathUtils.clamp((pz - (-62.7)) / (st.endZ - (-62.7)), 0, 1);
          py = 0.08 + (1 - jt) * 1.65 + Math.sin(jt * Math.PI) * 0.85;
          l.legL.rotation.x = -0.6; l.shinL.rotation.x = 0.9;
          l.legR.rotation.x = 0.3; l.shinR.rotation.x = 0.7;
          l.armL.rotation.x = -1.8; l.armR.rotation.x = -1.8;
        }
      } else if (st.id === 'ladder') {
        pz = THREE.MathUtils.lerp(st.startZ, st.endZ, u);
        if (u < 0.14) {
          py = 0.08 + (u / 0.14) * 0.85;
          l.armL.rotation.x = -2.8; l.armR.rotation.x = -2.8;
        } else if (u < 0.86) {
          const mu = (u - 0.14) / 0.72;
          py = 0.93 + Math.sin(mu * Math.PI * 8) * 0.05;
          const alt = Math.sin(mu * Math.PI * 8);
          l.armL.rotation.x = -2.85 + alt * 0.48;
          l.armR.rotation.x = -2.85 - alt * 0.48;
          l.bodyRoot.rotation.x = alt * 0.16;
          l.legL.rotation.x = 0.35 + alt * 0.25; l.shinL.rotation.x = 0.65;
          l.legR.rotation.x = 0.35 - alt * 0.25; l.shinR.rotation.x = 0.65;
        } else {
          const du = (u - 0.86) / 0.14;
          py = 0.08 + (1 - du) * 0.85;
          l.legL.rotation.x = -0.35; l.shinL.rotation.x = 0.55;
          l.legR.rotation.x = -0.35; l.shinR.rotation.x = 0.55;
        }
      } else if (st.id === 'posts') {
        const seg = Math.min(5, Math.floor(u * 6));
        const su = (u * 6) - seg;
        const pts = [
          [x0, 0.08, st.startZ],
          [x0 - 0.22, 0.62, -22.0],
          [x0 + 0.22, 0.78, -20.1],
          [x0 - 0.22, 0.92, -18.2],
          [x0 + 0.22, 0.62, -16.3],
          [x0 - 0.22, 0.78, -14.4],
          [x0, 0.08, st.endZ],
        ];
        const a = pts[seg], b = pts[Math.min(6, seg + 1)];
        px = THREE.MathUtils.lerp(a[0], b[0], su);
        pz = THREE.MathUtils.lerp(a[2], b[2], su);
        py = THREE.MathUtils.lerp(a[1], b[1], su) + Math.sin(su * Math.PI) * 0.55;
        l.armL.rotation.set(-0.3, 0, 0.75); l.armR.rotation.set(-0.3, 0, -0.75);
        l.legL.rotation.x = -0.5 * Math.sin(su * Math.PI); l.shinL.rotation.x = 0.8 * Math.sin(su * Math.PI);
        l.legR.rotation.x = 0.3 * Math.sin(su * Math.PI);
      } else if (st.id === 'water') {
        pz = THREE.MathUtils.lerp(st.startZ, st.endZ, u);
        if (u < 0.22) {
          py = 0.08;
          const sw = Math.sin(u * 35) * 0.85;
          l.legL.rotation.x = sw; l.legR.rotation.x = -sw;
        } else {
          const ju = (u - 0.22) / 0.78;
          py = 0.08 + Math.sin(ju * Math.PI) * 1.95;
          l.upperBody.rotation.x = 0.25;
          l.legL.rotation.x = -0.95 * Math.sin(ju * Math.PI); l.shinL.rotation.x = 0.9;
          l.legR.rotation.x = 0.55 * Math.sin(ju * Math.PI); l.shinR.rotation.x = 0.8;
          l.armL.rotation.x = -2.1 * Math.sin(ju * Math.PI);
          l.armR.rotation.x = -2.1 * Math.sin(ju * Math.PI);
        }
      } else if (st.id === 'culvert') {
        pz = THREE.MathUtils.lerp(st.startZ, st.endZ, u);
        const crouch = u < 0.15 ? u / 0.15 : (u > 0.85 ? (1 - u) / 0.15 : 1);
        l.bodyRoot.rotation.x = crouch * 1.32;
        l.bodyRoot.position.y = -crouch * 0.42;
        const crawl = Math.sin(u * 30) * 0.7 * crouch;
        l.armL.rotation.x = -1.6 + crawl; l.armR.rotation.x = -1.6 - crawl;
        l.legL.rotation.x = -0.4 - crawl; l.shinL.rotation.x = 0.9;
        l.legR.rotation.x = -0.4 + crawl; l.shinR.rotation.x = 0.9;
      } else if (st.id === 'wall') {
        if (u < 0.45) {
          const cu = u / 0.45;
          pz = THREE.MathUtils.lerp(st.startZ, 55.5, cu);
          py = 0.08 + cu * 2.25;
          l.armL.rotation.x = -2.6; l.armR.rotation.x = -2.6;
          l.legL.rotation.x = -0.7 * Math.sin(cu * Math.PI * 3); l.shinL.rotation.x = 0.8;
          l.legR.rotation.x = 0.7 * Math.sin(cu * Math.PI * 3); l.shinR.rotation.x = 0.8;
        } else if (u < 0.65) {
          const vu = (u - 0.45) / 0.20;
          pz = THREE.MathUtils.lerp(55.5, 56.5, vu);
          py = 2.33 + Math.sin(vu * Math.PI) * 0.35;
          l.bodyRoot.rotation.x = vu * 0.7;
          l.armL.rotation.x = -1.2; l.armR.rotation.x = -1.2;
        } else {
          const du = (u - 0.65) / 0.35;
          pz = THREE.MathUtils.lerp(56.5, st.endZ, du);
          py = 0.08 + (1 - du) * 2.25 + Math.sin(du * Math.PI) * 0.45;
          l.legL.rotation.x = -0.5; l.shinL.rotation.x = 0.7;
          l.armL.rotation.x = -1.6; l.armR.rotation.x = -1.6;
        }
      } else if (st.id === 'bars') {
        pz = THREE.MathUtils.lerp(st.startZ, st.endZ, u);
        if (u < 0.46) {
          const du = Math.sin((u / 0.46) * Math.PI);
          l.bodyRoot.rotation.x = du * 1.15;
          l.bodyRoot.position.y = -du * 0.35;
          l.legL.rotation.x = -0.4 * du; l.shinL.rotation.x = 0.75 * du;
        } else {
          const ju = (u - 0.46) / 0.54;
          py = 0.08 + Math.sin(ju * Math.PI) * 1.85;
          l.legL.rotation.x = -0.95 * Math.sin(ju * Math.PI); l.shinL.rotation.x = 1.0;
          l.legR.rotation.x = 0.45 * Math.sin(ju * Math.PI);
          l.armL.rotation.x = -2.2 * Math.sin(ju * Math.PI);
          l.armR.rotation.x = -2.2 * Math.sin(ju * Math.PI);
        }
      }
    } else {
      if (st.id === 'ladder') {
        if (u < 0.38) {
          const cu = u / 0.38;
          pz = THREE.MathUtils.lerp(st.startZ, -42.5, cu);
          py = 0.92;
          l.armL.rotation.x = -2.8; l.armR.rotation.x = -2.8;
        } else if (u < 0.68) {
          const fu = (u - 0.38) / 0.30;
          pz = -42.5;
          py = THREE.MathUtils.lerp(0.92, 0.14, fu * fu);
          l.bodyRoot.rotation.x = fu * 1.48;
          l.armL.rotation.set(-1.5 + fu * 2, 0, 0.9);
          l.armR.rotation.set(-1.5 + fu * 2, 0, -0.9);
        } else {
          const ru = (u - 0.68) / 0.32;
          pz = THREE.MathUtils.lerp(-42.5, st.failZ, ru);
          py = 0.08 + Math.sin(ru * Math.PI) * 0.2;
          l.bodyRoot.rotation.x = (1 - ru) * 1.48;
        }
      } else if (st.id === 'water') {
        if (u < 0.36) {
          const ju = u / 0.36;
          pz = THREE.MathUtils.lerp(st.startZ, 7.9, ju);
          py = 0.08 + Math.sin(ju * Math.PI) * 0.72;
          l.armL.rotation.set(-1.8, 0, 0.7); l.armR.rotation.set(-1.8, 0, -0.7);
          if (ju > 0.92 && this.splashes[0].life <= 0) this._spawnWaterSplash(x0, 7.9);
        } else if (u < 0.74) {
          const su = (u - 0.36) / 0.38;
          pz = 7.9;
          py = -0.22 + Math.sin(su * Math.PI * 4) * 0.08;
          l.bodyRoot.rotation.x = -0.35;
          l.armL.rotation.set(-2.2 + Math.sin(su * 24) * 0.5, 0, 0.6);
          l.armR.rotation.set(-2.2 - Math.sin(su * 24) * 0.5, 0, -0.6);
        } else {
          const ru = (u - 0.74) / 0.26;
          pz = THREE.MathUtils.lerp(7.9, st.failZ, ru);
          py = THREE.MathUtils.lerp(-0.1, 0.08, ru) + Math.sin(ru * Math.PI) * 0.35;
        }
      } else {
        const midZ = st.id === 'slope' ? -64.8 : (st.id === 'posts' ? -18.2 : (st.id === 'wall' ? 55.3 : st.startZ + 1.6));
        const peakY = st.id === 'wall' ? 1.55 : (st.id === 'slope' ? 0.95 : (st.id === 'posts' ? 0.85 : 0.45));
        if (u < 0.36) {
          const cu = u / 0.36;
          pz = THREE.MathUtils.lerp(st.startZ, midZ, cu);
          py = 0.08 + cu * peakY;
          l.armL.rotation.x = -2.2; l.armR.rotation.x = -2.2;
        } else if (u < 0.68) {
          const fu = (u - 0.36) / 0.32;
          pz = THREE.MathUtils.lerp(midZ, midZ - 0.8, fu);
          px = x0 + (st.id === 'posts' ? Math.sin(fu * Math.PI) * 0.75 : 0);
          py = THREE.MathUtils.lerp(0.08 + peakY, 0.14, fu * fu);
          l.bodyRoot.rotation.x = -fu * 1.45;
          l.bodyRoot.rotation.z = (st.id === 'posts' ? 0.9 : 0.25) * fu;
          l.armL.rotation.set(-0.6, 0, 1.1); l.armR.rotation.set(-0.6, 0, -1.1);
          l.legL.rotation.x = -0.6; l.legR.rotation.x = -0.35;
        } else {
          const ru = (u - 0.68) / 0.32;
          pz = THREE.MathUtils.lerp(midZ - 0.8, st.failZ, ru);
          py = 0.08 + Math.sin(ru * Math.PI) * 0.16;
          l.bodyRoot.rotation.x = -(1 - ru) * 1.45;
        }
      }
    }

    this.player.position.set(px, py, pz);
    this.player.root.position.set(px, py, pz);
    this.player.human.position.set(0, 0, 0);
    this.player.human.rotation.set(0, 0, 0);
  }

  update(dt, opts = {}) {
    const paused = !!opts.paused;
    const teleporting = !!opts.teleporting;

    // 轻量化动画：玩家靠近北门打卡机时让棱晶浮标微旋浮动（定点 updateMatrixWorld 零整场开销）
    if (this.kioskDiamond && Math.abs(this.player.position.z - (-86.8)) < 45) {
      this.kioskDiamond.rotation.y += dt * 1.9;
      this.kioskDiamond.position.y = 1.92 + Math.sin(performance.now() * 0.0032) * 0.08;
      this.kioskDiamond.updateMatrixWorld();
    }

    // 更新水花与 PERFECT 炫光粒子物理
    for (const sp of this.splashes) {
      if (sp.life > 0) {
        sp.life -= dt;
        sp.vel.y -= 11 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.updateMatrixWorld();
        if (sp.life <= 0 || sp.mesh.position.y < 0.08) sp.mesh.visible = false;
      }
    }
    if (this.sparkles) {
      for (const sk of this.sparkles) {
        if (sk.life > 0) {
          sk.life -= dt;
          sk.vel.y -= 7.5 * dt;
          sk.mesh.position.addScaledVector(sk.vel, dt);
          sk.mesh.rotation.x += dt * 7.5;
          sk.mesh.rotation.y += dt * 9.0;
          sk.mesh.updateMatrixWorld();
          if (sk.life <= 0 || sk.mesh.position.y < 0.08) sk.mesh.visible = false;
        }
      }
    }

    // 1) 若正在传送，立即隐藏走廊面板并终止未完成挑战（保留传送动画自身的角色锁）
    if (teleporting) {
      this._updateHUD({ paused, teleporting: true });
      if (this.runActive || this.state !== 'idle' || this.cleared.size > 0) {
        this.abortChallenge({ keepLock: true, silent: true });
      }
      return;
    }

    // 2) 围栏边界自动结束看门狗：只要离开体能走廊围栏范围（X∈[-9.5,+5.2], Z∈[-89.2,+89.2]），无论是步行出门还是传送离开，立刻自动结束挑战；若停在北门外侧打卡机区则仍展示打卡机与榜单
    if (!this.isInCorridor()) {
      this._prevPosX = null;
      this._prevPosZ = null;
      this._updateHUD({ paused, teleporting: false });
      if (this.runActive || this.state !== 'idle' || this.cleared.size > 0) {
        this.abortChallenge({ keepLock: false, silent: false });
      }
      return;
    }

    // 2.2) 北门闸机锁停选难度态或等待服务端刷卡建局态：保持角色停在闸机前，禁止自由走动
    if (this.state === 'kiosk' || this.state === 'starting') {
      this.player.qteLocked = true;
      this._updateHUD({ paused, teleporting: false });
      return;
    }

    // 2.5) 走廊禁车防作弊看门狗：进入体能走廊范围禁止骑行/驾车/乘车，若在挑战中途上车则立即作废本局成绩
    if (this.player.isRiding?.() || this.player.isPassenger?.()) {
      if (this.dismountVehicle) this.dismountVehicle();
      if (this.runActive) {
        this.abortChallenge({ keepLock: false, reason: '体能走廊挑战期间禁止使用载具，本次成绩已作废' });
        return;
      }
      const nowWarn = Date.now();
      if (nowWarn - this._lastVehicleWarnAt > 2500) {
        this._lastVehicleWarnAt = nowWarn;
        if (this.showToast) this.showToast('体能走廊内禁止骑行或驾车，已自动下车');
      }
      this._syncPrevPos();
    }

    // 2.6) 防异常移速与防单帧瞬移看门狗（涵盖 idle 与 autorun，兼容「较快」跑速档 25.5，杜绝控制台 teleport / 改移速作弊）
    if (this.runActive && this.cleared.size < STAGES.length) {
      if ((this.player.runSpeed || 0) > 26.5 || (this.player.walkSpeed || 0) > 12.0) {
        this.abortChallenge({ keepLock: false, reason: '检测到异常移速，本次体能挑战成绩已作废' });
        return;
      }
      if (this.state === 'idle' || this.state === 'autorun') {
        if (this._prevPosX !== null && this._prevPosZ !== null) {
          const stepDist = Math.hypot(this.player.position.x - this._prevPosX, this.player.position.z - this._prevPosZ);
          const maxAllowed = Math.max(3.2, 26.5 * Math.max(dt, 0.016) * 1.5);
          if (stepDist > maxAllowed) {
            this.abortChallenge({ keepLock: false, reason: '检测到异常位移，本次体能挑战成绩已作废' });
            return;
          }
        }
        if (this.state === 'idle') this._syncPrevPos();
      }
    }

    // 与服务端墙钟保持同步：打开大地图或系统弹窗时绝不冻结挑战计时，杜绝暂停偷时间；并累计 dt 防变速齿轮
    if (this.runActive && this.cleared.size < STAGES.length) {
      if (!paused) this._runDtSumMs += dt * 1000;
      if (this._runStartWallMs > 0) {
        this.runElapsed = Math.max(this.runElapsed, (Date.now() - this._runStartWallMs) / 1000);
      } else {
        this.runElapsed += dt;
      }
    }

    // 3) 打开大地图或系统弹窗时暂停推进（若正在 QTE 则退回北门起点闸机，防止暂停瞄准节奏条）
    if (paused) {
      if (this.state === 'qte') {
        this.abortChallenge({ returnToStart: true, silent: true, paused: true });
      }
      this._updateHUD({ paused: true, teleporting: false });
      return;
    }

    this._updateHUD({ paused: false, teleporting: false });

    if (this.cooldown > 0) this.cooldown -= dt;

    // 3.2) 科技组终极编程加试倒计时推进
    if (this.state === 'tech_puzzle') {
      this.player.qteLocked = true;
      this._techPuzzleLeft = Math.max(0, this._techPuzzleLeft - dt);
      const pct = THREE.MathUtils.clamp((this._techPuzzleLeft / Math.max(1, this._techPuzzleTotal)) * 100, 0, 100);
      if (this.uiTimerFill) this.uiTimerFill.style.width = `${pct}%`;
      const cdEl = document.getElementById('qte-tech-cd');
      if (cdEl) cdEl.textContent = `${this._techPuzzleLeft.toFixed(1)}s`;
      if (this._techPuzzleLeft <= 0 && !this._techPuzzleSubmitting) {
        this._settleTechVerifyLocally();
      }
      return;
    }

    // 3.5) 全自动奔跑推进：三档难度均由系统接管跑动，玩家只需专注 QTE！
    if (this.state === 'autorun') {
      const nextStage = STAGES[this.cleared.size];
      if (!nextStage) {
        this.autoRunActive = false;
        this.state = 'idle';
        this.player.qteLocked = false;
        document.body.classList.remove('corridor-autorun');
        this._resetPlayerLimbs();
        return;
      }
      if (this.retryPause > 0) {
        this.retryPause = Math.max(0, this.retryPause - dt);
        this._syncPrevPos();
        return;
      }
      // 朝下一关自动平滑对齐跑道/涵洞中心线并全速向南冲刺
      const targetX = nextStage.snapArr
        ? snapNearest(this.anchorX, nextStage.snapArr)
        : THREE.MathUtils.clamp(this.anchorX, CORR_CX - 4.2, CORR_CX + 4.2);
      const dx = targetX - this.anchorX;
      if (Math.abs(dx) > 0.01) {
        const maxShift = 6.5 * dt;
        this.anchorX += Math.sign(dx) * Math.min(Math.abs(dx), maxShift);
      }
      const nextZ = Math.min(nextStage.triggerMinZ + 0.15, this.player.position.z + AUTO_RUN_SPEED * dt);
      const py = this._applyAutoRunPose(dt);
      this.player.position.set(this.anchorX, py, nextZ);
      this.player.root.position.set(this.anchorX, py, nextZ);
      this.player.facingYaw = 0;
      this.player.human.rotation.set(0, 0, 0);
      this._syncPrevPos();

      if (nextZ >= nextStage.triggerMinZ) {
        // 弱网兜底：若已登录且下一关服务端题目仍在途，原地短暂等待 ≤2.8s 避免题目错位（含中途升级科技地狱关）
        const secret = _STAGE_SECRET_STORE.get(this);
        const needServerStage = !!(this._runToken && !this._runGuestMode && nextStage.idx > 1);
        if (needServerStage && secret && !secret.serverStages.has(nextStage.idx)) {
          if (!this._waitingNextStageSince) this._waitingNextStageSince = Date.now();
          if (Date.now() - this._waitingNextStageSince < 2800) {
            return;
          }
        }
        this._waitingNextStageSince = 0;
        this._beginQTE(nextStage);
      }
      return;
    }

    // 4) 空闲态单向闸机守卫：不选难度绝不能自由走动！
    //    - 刚完成 7/7 关落在南端终点区 (Z >= FINISH_SAFE_MIN_Z) 时，允许顺向走出南门离场；
    //    - 未完赛尝试从南门逆向闯入 (Z >= 84.5) 时，轻柔请回南门外并提示北进南出；
    //    - 其余任何到达北门闸机 (Z >= KIOSK_TRIGGER_Z) 或滞留走廊内的情况，立即锁停在北门闸机前选难度！
    if (this.state === 'idle') {
      const px = this.player.position.x;
      const pz = this.player.position.z;
      if (this.cleared.size === STAGES.length && pz >= FINISH_SAFE_MIN_Z) {
        return;
      }
      if (this.cleared.size < STAGES.length && pz >= 84.5) {
        if (this.onEnterQTE) this.onEnterQTE();
        this.player.teleport(THREE.MathUtils.clamp(px, CORR_FENCE.minX + 1.0, CORR_FENCE.maxX - 1.0), 90.0, 0);
        this._prevPosX = null;
        this._prevPosZ = null;
        const nowWarn = Date.now();
        if (nowWarn - this._lastGateWarnAt > 2200) {
          this._lastGateWarnAt = nowWarn;
          this.showToast?.('TD 线路为北进南出单向通道，请从北门打卡机刷卡进入！');
        }
        return;
      }
      if (pz >= KIOSK_TRIGGER_Z) {
        this.enterKioskGate();
      }
      return;
    }

    // 5) QTE 倒计时推进：初窥门径原版节奏光标 / 进阶与高难实时速通评级条
    if (this.state === 'qte' && this.stage) {
      if (this._wrongFlashTimer > 0) {
        this._wrongFlashTimer = Math.max(0, this._wrongFlashTimer - dt);
      }
      this.qteLeft -= dt;
      const remainRatio = THREE.MathUtils.clamp(this.qteLeft / Math.max(0.1, this.activeTimeLimit), 0, 1);
      const pct = remainRatio * 100;
      if (this.uiTimerFill) this.uiTimerFill.style.width = `${pct}%`;

      if (this.stage.isClassic) {
        if (this.stage.mode === 'timing') {
          const speedMul = this.touchMode ? 0.90 : 1.0;
          this.barPos += this.barDir * this.stage.barSpeed * speedMul * dt;
          if (this.barPos >= 0.98) { this.barPos = 0.98; this.barDir = -1; }
          else if (this.barPos <= 0.02) { this.barPos = 0.02; this.barDir = 1; }
          const curEl = document.getElementById('qte-cursor');
          if (curEl) curEl.style.left = `${this.barPos * 100}%`;
        }
        if (this.qteLeft <= 0) {
          this._finishQTE(false);
        }
        return;
      }

      this.barPos = 1 - remainRatio;
      const fillEl = document.getElementById('qte-pace-fill');
      if (fillEl) fillEl.style.width = `${pct}%`;
      const trackEl = document.getElementById('qte-pace-track');
      if (trackEl) {
        const perfFloor = this.touchMode
          ? Math.max(0.28, this.stage.perfectMinRemain - 0.08)
          : this.stage.perfectMinRemain;
        const nextZone = (this._stageMistakes === 0 && remainRatio >= perfFloor)
          ? 'perfect'
          : (remainRatio >= 0.18 ? 'great' : 'warn');
        if (trackEl.dataset.zone !== nextZone) {
          trackEl.dataset.zone = nextZone;
          trackEl.classList.remove('zone-perfect', 'zone-great', 'zone-warn');
          trackEl.classList.add(`zone-${nextZone}`);
          const tagEl = document.getElementById('qte-pace-tag');
          if (tagEl) {
            tagEl.textContent = nextZone === 'perfect'
              ? tr('PERFECT 速通')
              : (nextZone === 'great' ? tr('GREAT') : tr('快超时!'));
          }
        }
      }

      if (this.qteLeft <= 0 && !this._blindVerifying) {
        this._finishQTE(false, 'MISS');
      }
      return;
    }

    // 6) 过关 / 跌落 3D 动画播放
    if ((this.state === 'anim_pass' || this.state === 'anim_fail') && this.stage) {
      this.animT += dt;
      const u = Math.min(1, this.animT / this.animDur);
      const isPass = this.state === 'anim_pass';
      this._applyObstacleAnimation(this.stage, u, isPass);

      if (u >= 1) {
        const finishedStage = this.stage;
        const finalZ = isPass ? finishedStage.endZ : finishedStage.failZ;
        this.player.teleport(this.anchorX, finalZ, 0);
        this._syncPrevPos();
        this.stage = null;

        if (isPass) {
          this.cleared.add(finishedStage.id);
          const snapMs = Math.max(
            0,
            this._runStartWallMs > 0 ? (Date.now() - this._runStartWallMs) : Math.round(this.runElapsed * 1000)
          );
          if (this.cleared.size === STAGES.length) {
            this.runActive = false;
            this.autoRunActive = false;
            this.runElapsed = snapMs / 1000;
            this.player.qteLocked = false;
            this.state = 'idle';
            this.cooldown = 0.35;
            document.body.classList.remove('corridor-autorun');
            this._hideQTE();
            this._resetPlayerLimbs();
          } else {
            // 过关后零停顿无缝衔接自动奔跑冲向下一关！
            this.autoRunActive = true;
            this.state = 'autorun';
            this.retryPause = 0;
            this.player.qteLocked = true;
            this.cooldown = 0;
          }
          this._reportStageClear(finishedStage.idx, snapMs);
        } else {
          // 失误跌落后短暂起身（0.45s）自动重新冲刺挑战本关（高难度自动重新随机方向）
          this._resetPlayerLimbs();
          if (this.autoRunActive && this.runActive) {
            this.state = 'autorun';
            this.retryPause = 0.45;
            this.player.qteLocked = true;
            this.cooldown = 0;
          } else {
            this.player.qteLocked = false;
            this.state = 'idle';
            this.cooldown = 1.35;
            this._hideQTE();
          }
        }
      }
    }
  }
}
