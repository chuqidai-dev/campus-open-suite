// 北航体能锻炼走廊 · 服务端权威出题 + 纯 Node 防 OCR 位图渲染 + 物理时序与击键动力学反外挂引擎
// 核心特性：
//  1) 纯 Node 零依赖 PNG 位图渲染（hard 及静默升级关卡：前端与网络抓包零明文题库、零内存密钥）
//  2) 双向加盐流混淆（下发题包 + 前端加密遥测回传，抓包不暴露任何检测字段名或风控状态）
//  3) 隐形 DOM 假题蜜罐 + 隐形热点按钮蜜罐 + 30 分钟静默观察名单（shadow-watch）
//  4) 跨关击键动力学（按住时长均值/方差、IKI 机械方差、首键视觉反应时、同键瞬击、单关 sleep 凑时长）
//  5) 动态 5 类编程算法加试（大指数快速幂 / 10^11 斐波那契矩阵幂 / 位运算哈希 / 0-1背包 / SHA-256 4零 PoW）

'use strict';

const crypto = require('node:crypto');
const zlib = require('node:zlib');

const CORRIDOR_STAGE_COUNT = 7;
const DIR_KEY_POOL = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const VALID_INPUT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Assist']);
const OPPOSITE_DIR = { KeyW: 'KeyS', KeyS: 'KeyW', KeyA: 'KeyD', KeyD: 'KeyA' };

const MEDIUM_RANDOMIZE = false;
const STAGE_IDS = ['slope', 'ladder', 'posts', 'water', 'culvert', 'wall', 'bars'];

const CLASSIC_STAGES = [
  { id: 'slope',   idx: 1, mode: 'timing',   keys: ['Space'],                                    reverseMask: [false] },
  { id: 'ladder',  idx: 2, mode: 'sequence', keys: ['KeyA', 'KeyD', 'KeyA', 'KeyD'],             reverseMask: [false, false, false, false] },
  { id: 'posts',   idx: 3, mode: 'sequence', keys: ['KeyA', 'KeyD', 'KeyW'],                     reverseMask: [false, false, false] },
  { id: 'water',   idx: 4, mode: 'timing',   keys: ['Space'],                                    reverseMask: [false] },
  { id: 'culvert', idx: 5, mode: 'mash',     keys: ['Space', 'Space', 'Space', 'Space', 'Space'], reverseMask: [false, false, false, false, false] },
  { id: 'wall',    idx: 6, mode: 'sequence', keys: ['KeyW', 'Space', 'KeyW'],                    reverseMask: [false, false, false] },
  { id: 'bars',    idx: 7, mode: 'sequence', keys: ['KeyS', 'Space'],                            reverseMask: [false, false] },
];

const MEDIUM_FIXED_SEQS = {
  slope:   ['KeyW', 'KeyD', 'Space', 'KeyW', 'KeyD'],
  ladder:  ['KeyA', 'KeyD', 'KeyA', 'KeyD', 'KeyW'],
  posts:   ['KeyA', 'KeyW', 'KeyD', 'KeyS', 'KeyW'],
  water:   ['KeyW', 'Space', 'KeyD', 'KeyA', 'Space'],
  culvert: ['KeyS', 'KeyA', 'KeyS', 'KeyD', 'KeyS'],
  wall:    ['KeyW', 'KeyA', 'Space', 'KeyD', 'KeyW'],
  bars:    ['KeyS', 'KeyS', 'Space', 'KeyW', 'KeyD'],
};

const MEDIUM_FIXED_REVERSE = {
  slope:   [3],
  ladder:  [2],
  posts:   [3],
  water:   [3],
  culvert: [2],
  wall:    [3],
  bars:    [3],
};

const HARD_SPACE_COUNTS = {
  slope:   [0, 1],
  ladder:  [0, 0, 1],
  posts:   [0, 1],
  water:   [1, 2],
  culvert: [0, 0, 1],
  wall:    [1, 2],
  bars:    [0, 1, 2],
};

const HARD_REVERSE_COUNTS = {
  slope: 1, ladder: 1, posts: 2, water: 2, culvert: 2, wall: 2, bars: 2,
};

// 严格对应 corridor-qte.js 物理公式（AUTO_RUN_SPEED=18m/s，不含 QTE 耗时）
const STAGE_PHYSICS_MS = {
  easy:   [1839, 2639, 2506, 2172, 2633, 2683, 2539],
  medium: [1649, 2400, 2198, 1947, 2333, 2391, 2231],
  hard:   [1649, 2400, 2198, 1947, 2333, 2391, 2231],
};
const TOTAL_PHYSICS_MS = { easy: 17011, medium: 15149, hard: 15149 };

// 人类生理极限单关与总耗时底线（兼顾顶尖真人手速，封死自动化脚本）
const STAGE_MIN_QTE_MS = {
  easy:   [300, 100, 70, 290, 160, 70, 30],
  medium: [320, 320, 320, 320, 320, 320, 320],
  hard:   [1000, 1000, 1000, 1000, 1000, 1000, 1000],
};
const MIN_TOTAL_QTE_MS = { easy: 1150, medium: 2600, hard: 9000 };
const MIN_TOTAL_RUN_MS = { easy: 18200, medium: 17750, hard: 24200 };

function getCumulativeMinMs(diff, stageIdx) {
  const phys = STAGE_PHYSICS_MS[diff] || STAGE_PHYSICS_MS.easy;
  const qmin = STAGE_MIN_QTE_MS[diff] || STAGE_MIN_QTE_MS.easy;
  let sum = 0;
  for (let i = 0; i < stageIdx; i++) sum += phys[i] + qmin[i];
  if (stageIdx === CORRIDOR_STAGE_COUNT) {
    return Math.max(MIN_TOTAL_RUN_MS[diff] || 17650, sum - 120);
  }
  return Math.max(1000, sum - 320);
}

function randInt(max) {
  return crypto.randomInt(0, Math.max(1, max));
}

// =====================================================================
// 纯 Node 零依赖 Anti-OCR 位图 PNG 渲染器（服务端出图，前端零题库明文）
// =====================================================================
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const tBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcIn = Buffer.concat([tBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcIn), 0);
  return Buffer.concat([lenBuf, tBuf, data, crcBuf]);
}

function encodeRgbaToPngDataUrl(rgba, width, height) {
  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const dstOff = y * (rowBytes + 1);
    raw[dstOff] = 0; // filter None
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), dstOff + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 3 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

// 5x7 英文 + 7x7 汉字「反」清晰点阵字形
const GLYPHS_5X7 = {
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  A: ['00100', '01010', '10001', '10001', '11111', '10001', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
};
const GLYPH_REV_7X7 = [
  '0111111',
  '0100000',
  '0111110',
  '0101010',
  '0100100',
  '1001010',
  '1010001',
];

function blendPixel(buf, w, h, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
  const idx = (y * w + x) * 4;
  if (a >= 255) {
    buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = 255;
    return;
  }
  const inv = 255 - a;
  buf[idx] = (r * a + buf[idx] * inv) >> 8;
  buf[idx + 1] = (g * a + buf[idx + 1] * inv) >> 8;
  buf[idx + 2] = (b * a + buf[idx + 2] * inv) >> 8;
  buf[idx + 3] = 255;
}

function drawThickLine(buf, w, h, x0, y0, x1, y1, radius, col) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radius - 1));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + radius + 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radius - 1));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + radius + 1));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy || 1;
  const [r, g, b, a] = col;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let t = ((x - x0) * dx + (y - y0) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = x0 + t * dx;
      const py = y0 + t * dy;
      const dist = Math.hypot(x - px, y - py);
      if (dist <= radius + 0.65) {
        const cov = dist <= radius - 0.35 ? 1 : Math.max(0, 1 - (dist - (radius - 0.35)));
        blendPixel(buf, w, h, x, y, r, g, b, Math.round(a * cov));
      }
    }
  }
}

function fillRotBox(buf, w, h, cx, cy, bw, bh, cosA, sinA, fillCol, borderCol) {
  const hw = bw * 0.5;
  const hh = bh * 0.5;
  const rad = Math.hypot(hw, hh) + 2;
  const minX = Math.max(0, Math.floor(cx - rad));
  const maxX = Math.min(w - 1, Math.ceil(cx + rad));
  const minY = Math.max(0, Math.floor(cy - rad));
  const maxY = Math.min(h - 1, Math.ceil(cy + rad));
  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const lx = dx * cosA + dy * sinA;
      const ly = -dx * sinA + dy * cosA;
      const ax = Math.abs(lx);
      const ay = Math.abs(ly);
      if (ax <= hw && ay <= hh) {
        const onBorder = ax >= hw - 1.5 || ay >= hh - 1.5;
        const c = onBorder ? borderCol : fillCol;
        blendPixel(buf, w, h, x, y, c[0], c[1], c[2], c[3]);
      }
    }
  }
}

function drawRotArrow(buf, w, h, cx, cy, size, dirKey, jitterAng, col) {
  const baseRot = dirKey === 'KeyW' ? 0 : (dirKey === 'KeyD' ? Math.PI * 0.5 : (dirKey === 'KeyS' ? Math.PI : -Math.PI * 0.5));
  const ang = baseRot + jitterAng;
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);
  const s = size * 0.5;
  const rad = s + 3;
  const minX = Math.max(0, Math.floor(cx - rad));
  const maxX = Math.min(w - 1, Math.ceil(cx + rad));
  const minY = Math.max(0, Math.floor(cy - rad));
  const maxY = Math.min(h - 1, Math.ceil(cy + rad));
  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      // 转回局部坐标：默认指向上 (-y)
      const lx = dx * cosA + dy * sinA;
      const ly = -dx * sinA + dy * cosA;
      let inside = false;
      // 箭头三角形：y in [-s, 0.08s], |x| <= (ly + s) / (1.08s) * (0.94s)
      if (ly >= -s && ly <= s * 0.08) {
        const maxW = ((ly + s) / (s * 1.08)) * (s * 0.94);
        if (Math.abs(lx) <= maxW) inside = true;
      }
      // 箭杆矩形：y in [0, s], |x| <= 0.34s
      if (!inside && ly >= 0 && ly <= s && Math.abs(lx) <= s * 0.35) {
        inside = true;
      }
      if (inside) blendPixel(buf, w, h, x, y, col[0], col[1], col[2], col[3]);
    }
  }
}

function drawRotBitmap(buf, w, h, cx, cy, rows, scale, cosA, sinA, col) {
  const rh = rows.length;
  const rw = rows[0].length;
  const ox = -rw * scale * 0.5;
  const oy = -rh * scale * 0.5;
  for (let ry = 0; ry < rh; ry++) {
    for (let rx = 0; rx < rw; rx++) {
      if (rows[ry][rx] !== '1') continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const lx = ox + rx * scale + sx + 0.5;
          const ly = oy + ry * scale + sy + 0.5;
          const px = Math.round(cx + lx * cosA - ly * sinA);
          const py = Math.round(cy + lx * sinA + ly * cosA);
          blendPixel(buf, w, h, px, py, col[0], col[1], col[2], col[3]);
        }
      }
    }
  }
}

function clampByte(n) {
  return n < 0 ? 0 : (n > 255 ? 255 : Math.round(n));
}

function jitterRgb(base, amp = 10) {
  return [
    clampByte(base[0] + randInt(amp * 2 + 1) - amp),
    clampByte(base[1] + randInt(amp * 2 + 1) - amp),
    clampByte(base[2] + randInt(amp * 2 + 1) - amp),
    base[3] ?? 255,
  ];
}

function renderStageSequencePng(keys, reverseMask, { hell = false } = {}) {
  const len = keys.length;
  const twoRow = len >= 8;
  const rowBreak = twoRow ? Math.ceil(len / 2) : len;
  const rows = [];
  for (let s = 0; s < len; s += rowBreak) {
    rows.push(keys.slice(s, s + rowBreak).map((k, off) => ({ k, idx: s + off })));
  }

  const gap = twoRow ? 7 : 8;
  const tileH = twoRow ? 46 : 52;
  const dirW = twoRow ? 46 : 48;
  const spaceW = twoRow ? 58 : 60;
  const padX = 14;
  const padY = 10;
  const rowGap = 9;
  const rowWidths = rows.map((r) => r.reduce((acc, it) => acc + (it.k === 'Space' ? spaceW : dirW), 0) + gap * (r.length - 1));
  const width = Math.max(320, Math.max(...rowWidths) + padX * 2);
  const height = rows.length * tileH + (rows.length - 1) * rowGap + padY * 2;

  const rgba = new Uint8Array(width * height * 4);
  // 1) 深海暗板背景 + 随机微小色相底纹
  const bgR = 10 + randInt(5);
  const bgG = 21 + randInt(6);
  const bgB = 33 + randInt(7);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const stripe = ((x + y * 2) % 15 === 0) ? 7 : 0;
      rgba[idx] = bgR + stripe;
      rgba[idx + 1] = bgG + stripe;
      rgba[idx + 2] = bgB + stripe;
      rgba[idx + 3] = 255;
    }
  }

  // 2) 底层反模板干扰波纹（人眼几乎无感，阻断像素哈希/模板匹配）
  const waveCount = hell ? 4 : 3;
  for (let wv = 0; wv < waveCount; wv++) {
    const phase = randInt(628) / 100;
    const freq = (18 + randInt(24)) / 1000;
    const amp = 6 + randInt(10);
    const yBase = Math.round((height * (wv + 1)) / (waveCount + 1));
    const col = wv % 2 === 0 ? [82, 198, 240, 28] : [230, 175, 115, 24];
    for (let x = 2; x < width - 2; x += 3) {
      const y1 = yBase + Math.sin(x * freq + phase) * amp;
      const y2 = yBase + Math.sin((x + 3) * freq + phase) * amp;
      drawThickLine(rgba, width, height, x, y1, x + 3, y2, 0.9, col);
    }
  }

  // 3) 逐格绘制清晰方向键 / 红「反」键 / SPACE 键（附每格独立随机倾角与微位移防 OCR）
  const maxAngleDeg = hell ? 14 : 9;
  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    let curX = Math.round((width - rowWidths[rIdx]) * 0.5);
    const baseY = padY + rIdx * (tileH + rowGap) + tileH * 0.5;
    for (const cell of row) {
      const i = cell.idx;
      const k = cell.k;
      const cw = k === 'Space' ? spaceW : dirW;
      const isSpace = k === 'Space';
      const isRev = !isSpace && Boolean(reverseMask && reverseMask[i]);

      const jx = (randInt(5) - 2) * (hell ? 1.15 : 0.85);
      const jy = (randInt(5) - 2) * (hell ? 1.05 : 0.8);
      const deg = (randInt(maxAngleDeg * 2 + 1) - maxAngleDeg);
      const ang = (deg * Math.PI) / 180;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const cx = curX + cw * 0.5 + jx;
      const cy = baseY + jy;

      const fillCol = isRev
        ? jitterRgb([68, 20, 34, 255], 8)
        : (isSpace ? jitterRgb([28, 40, 48, 255], 7) : jitterRgb([18, 37, 54, 255], 7));
      const borderCol = isRev
        ? jitterRgb([255, 108, 134, 255], 12)
        : (isSpace ? jitterRgb([224, 186, 98, 255], 12) : jitterRgb([74, 178, 224, 255], 12));
      const glyphCol = isRev
        ? jitterRgb([255, 168, 184, 255], 10)
        : (isSpace ? jitterRgb([248, 226, 152, 255], 10) : jitterRgb([235, 248, 255, 255], 8));

      fillRotBox(rgba, width, height, cx, cy, cw - 2, tileH - 2, cosA, sinA, fillCol, borderCol);

      if (isSpace) {
        // 绘制 ␣ 空格括号 + SPACE 像素字
        const rotPt = (lx, ly) => [cx + lx * cosA - ly * sinA, cy + lx * sinA + ly * cosA];
        const p1 = rotPt(-12, -10);
        const p2 = rotPt(-12, -3);
        const p3 = rotPt(12, -3);
        const p4 = rotPt(12, -10);
        drawThickLine(rgba, width, height, p1[0], p1[1], p2[0], p2[1], 1.35, glyphCol);
        drawThickLine(rgba, width, height, p2[0], p2[1], p3[0], p3[1], 1.35, glyphCol);
        drawThickLine(rgba, width, height, p3[0], p3[1], p4[0], p4[1], 1.35, glyphCol);
        const spWord = ['S', 'P', 'A', 'C', 'E'];
        const stepX = 7;
        const startLx = -((spWord.length - 1) * stepX) * 0.5;
        for (let ci = 0; ci < spWord.length; ci++) {
          const lp = rotPt(startLx + ci * stepX, 11);
          drawRotBitmap(rgba, width, height, lp[0], lp[1], GLYPHS_5X7[spWord[ci]], 1, cosA, sinA, borderCol);
        }
      } else {
        // 反向红键显示相反方向箭头 + 「反」标；普通键显示方向箭头 + W/A/S/D
        const showKey = isRev ? (OPPOSITE_DIR[k] || k) : k;
        const arrowPos = [cx + (-7 * -sinA), cy + (-7 * cosA)];
        drawRotArrow(rgba, width, height, arrowPos[0], arrowPos[1], twoRow ? 17 : 19, showKey, ang, glyphCol);

        const subPos = [cx + (13 * -sinA), cy + (13 * cosA)];
        if (isRev) {
          fillRotBox(rgba, width, height, subPos[0], subPos[1], 16, 13, cosA, sinA, [196, 44, 74, 240], [255, 138, 158, 255]);
          drawRotBitmap(rgba, width, height, subPos[0], subPos[1], GLYPH_REV_7X7, 1, cosA, sinA, [255, 244, 214, 255]);
        } else {
          const ch = k === 'KeyW' ? 'W' : (k === 'KeyS' ? 'S' : (k === 'KeyA' ? 'A' : 'D'));
          drawRotBitmap(rgba, width, height, subPos[0], subPos[1], GLYPHS_5X7[ch], 1, cosA, sinA, [156, 214, 240, 240]);
        }
      }
      curX += cw + gap;
    }
  }

  // 4) 前景极轻随机干扰细弧 + 离散微噪点（彻底防简单 OCR 切割，人眼 100% 清晰无碍）
  const arcCount = hell ? 3 : 2;
  for (let a = 0; a < arcCount; a++) {
    const xA = 8 + randInt(Math.max(10, Math.floor(width * 0.25)));
    const xB = Math.floor(width * 0.72) + randInt(Math.max(10, Math.floor(width * 0.24)));
    const yA = 8 + randInt(Math.max(8, height - 16));
    const yB = 8 + randInt(Math.max(8, height - 16));
    const col = a % 2 === 0 ? [125, 212, 248, 38] : [255, 136, 168, 34];
    drawThickLine(rgba, width, height, xA, yA, xB, yB, 0.75, col);
  }
  const dots = hell ? 65 : 42;
  for (let d = 0; d < dots; d++) {
    blendPixel(rgba, width, height, randInt(width), randInt(height), 140 + randInt(100), 175 + randInt(70), 210 + randInt(45), 34 + randInt(28));
  }

  return {
    img: encodeRgbaToPngDataUrl(rgba, width, height),
    w: width,
    h: height,
  };
}

// =====================================================================
// 题库生成（支持普通模式 & 服务端盲评位图模式）
// =====================================================================
function generateRandomSequence(len, spaceCount = 0) {
  const keys = [];
  for (let i = 0; i < len; i++) {
    let pick = DIR_KEY_POOL[randInt(DIR_KEY_POOL.length)];
    let guard = 0;
    while (guard < 12 && i >= 2 && keys[i - 1] === pick && keys[i - 2] === pick) {
      pick = DIR_KEY_POOL[randInt(DIR_KEY_POOL.length)];
      guard++;
    }
    keys.push(pick);
  }
  const uniq = new Set(keys);
  if (uniq.size < Math.min(3, len)) {
    const missing = DIR_KEY_POOL.filter((k) => !uniq.has(k));
    for (let i = 1; i < len && uniq.size < Math.min(3, len) && missing.length; i += 2) {
      const k = missing.shift();
      keys[i] = k;
      uniq.add(k);
    }
  }
  const wantSpace = Math.min(Math.max(0, spaceCount || 0), Math.floor(len / 2));
  if (wantSpace > 0) {
    const slots = Array.from({ length: len }, (_, i) => i);
    for (let n = 0; n < wantSpace && slots.length; n++) {
      const idx = randInt(slots.length);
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

function buildReverseMask(keys, count) {
  const len = keys.length;
  const mask = Array(len).fill(false);
  const want = Math.min(Math.max(0, count || 0), Math.max(0, len - 2));
  if (!want) return mask;
  const pool = [];
  for (let i = 1; i < len; i++) {
    if (keys[i] !== 'Space') pool.push(i);
  }
  for (let n = 0; n < want && pool.length; n++) {
    const pickIdx = randInt(pool.length);
    const pos = pool.splice(pickIdx, 1)[0];
    mask[pos] = true;
    const adjA = pool.indexOf(pos - 1);
    if (adjA >= 0 && pool.length > want - n) pool.splice(adjA, 1);
    const adjB = pool.indexOf(pos + 1);
    if (adjB >= 0 && pool.length > want - n) pool.splice(adjB, 1);
  }
  return mask;
}

function generateDecoySequence(realKeys) {
  const altPool = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const real3 = new Set();
  for (let i = 0; i + 2 < realKeys.length; i++) {
    real3.add(`${realKeys[i]}|${realKeys[i + 1]}|${realKeys[i + 2]}`);
  }
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const cand = realKeys.map((k, idx) => {
      const choices = altPool.filter((c) => c !== k);
      return choices[(randInt(choices.length) + idx + attempt) % choices.length];
    });
    if (!fallback) fallback = cand;
    let overlap = false;
    for (let i = 0; i + 2 < cand.length; i++) {
      if (real3.has(`${cand[i]}|${cand[i + 1]}|${cand[i + 2]}`)) {
        overlap = true;
        break;
      }
    }
    if (!overlap) return cand;
  }
  return fallback;
}

function buildHellStageChallenge(stageIdx) {
  const id = STAGE_IDS[stageIdx - 1];
  const len = stageIdx >= 5 ? 12 : 11;
  const sc = randInt(2) + 1;
  const keys = generateRandomSequence(len, sc);
  const reverseMask = buildReverseMask(keys, stageIdx >= 5 ? 5 : 4);
  const decoyKeys = generateDecoySequence(keys);
  return { id, idx: stageIdx, mode: 'img', keys, reverseMask, decoyKeys, blind: true, hell: true };
}

function buildStageChallenge(diff, stageIdx, { forceBlind = false } = {}) {
  const id = STAGE_IDS[stageIdx - 1];
  if (diff === 'easy' && !forceBlind) {
    const c = CLASSIC_STAGES[stageIdx - 1];
    return {
      id: c.id,
      idx: stageIdx,
      mode: c.mode,
      keys: [...c.keys],
      reverseMask: [...c.reverseMask],
      decoyKeys: generateDecoySequence(c.keys),
      blind: false,
    };
  }
  if (diff === 'medium' && !MEDIUM_RANDOMIZE && !forceBlind) {
    const keys = [...(MEDIUM_FIXED_SEQS[id] || ['KeyW', 'KeyD', 'Space', 'KeyW', 'KeyD'])];
    const revIdx = MEDIUM_FIXED_REVERSE[id] || [];
    const reverseMask = keys.map((k, i) => k !== 'Space' && revIdx.includes(i));
    return { id, idx: stageIdx, mode: 'rhythm', keys, reverseMask, decoyKeys: generateDecoySequence(keys), blind: false };
  }
  if (diff === 'medium') {
    const sc = randInt(2);
    const keys = generateRandomSequence(5, sc);
    const reverseMask = buildReverseMask(keys, 1);
    return { id, idx: stageIdx, mode: forceBlind ? 'img' : 'rhythm', keys, reverseMask, decoyKeys: generateDecoySequence(keys), blind: !!forceBlind };
  }
  // hard: 100% 服务端加密随机 + 零明文位图盲评（前端永远拿不到 keys）
  const scOpts = HARD_SPACE_COUNTS[id] || [0, 1];
  const sc = scOpts[randInt(scOpts.length)];
  const keys = generateRandomSequence(7, sc);
  const reverseMask = buildReverseMask(keys, HARD_REVERSE_COUNTS[id] || 2);
  return { id, idx: stageIdx, mode: 'img', keys, reverseMask, decoyKeys: generateDecoySequence(keys), blind: true };
}

function buildAllStageChallenges(diff, opts = {}) {
  const arr = [];
  for (let i = 1; i <= CORRIDOR_STAGE_COUNT; i++) {
    arr.push(buildStageChallenge(diff, i, opts));
  }
  return arr;
}

// =====================================================================
// 动态编程算法加试引擎（无剧透、强计算、25s 限时）
// =====================================================================
function modPow(base, exp, mod) {
  let res = 1n;
  let b = BigInt(base) % BigInt(mod);
  let e = BigInt(exp);
  const m = BigInt(mod);
  while (e > 0n) {
    if (e & 1n) res = (res * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return res.toString();
}

function fibMod(n, mod) {
  const m = BigInt(mod);
  function pair(k) {
    if (k === 0n) return [0n, 1n];
    const [a, b] = pair(k >> 1n);
    const c = (a * ((2n * b - a + m) % m)) % m;
    const d = (a * a + b * b) % m;
    if (k & 1n) return [d, (c + d) % m];
    return [c, d];
  }
  return pair(BigInt(n))[0].toString();
}

function solveKnapsack01(items, cap) {
  const dp = new Array(cap + 1).fill(0);
  for (const [w, v] of items) {
    for (let c = cap; c >= w; c--) {
      const cand = dp[c - w] + v;
      if (cand > dp[c]) dp[c] = cand;
    }
  }
  return String(dp[cap]);
}

function solveMinGridPath(grid) {
  const n = grid.length;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  dp[0][0] = grid[0][0];
  for (let i = 1; i < n; i++) dp[i][0] = dp[i - 1][0] + grid[i][0];
  for (let j = 1; j < n; j++) dp[0][j] = dp[0][j - 1] + grid[0][j];
  for (let i = 1; i < n; i++) {
    for (let j = 1; j < n; j++) {
      dp[i][j] = Math.min(dp[i - 1][j], dp[i][j - 1]) + grid[i][j];
    }
  }
  return String(dp[n - 1][n - 1]);
}

function generateTechCodingPuzzle() {
  const kindIdx = randInt(5);
  const now = Date.now();
  const timeoutSec = 25;
  if (kindIdx === 0) {
    const a = 23 + randInt(170);
    const b = 100000000 + randInt(890000000);
    const m = 1000000007;
    return {
      kind: 'modpow',
      prompt: `计算 (${a} ^ ${b}) mod ${m}`,
      expected: modPow(a, b, m),
      timeoutSec,
      issuedAt: now,
    };
  }
  if (kindIdx === 1) {
    // 10^11 级大项斐波那契，O(n) 循环必超时，必须用矩阵快速幂 / 倍增法
    const k = 100000000000 + randInt(899999999);
    const m = 1000000007;
    return {
      kind: 'fib',
      prompt: `F(0)=0, F(1)=1，求 F(${k}) mod ${m}`,
      expected: fibMod(k, m),
      timeoutSec,
      issuedAt: now,
    };
  }
  if (kindIdx === 2) {
    // 6x6 网格最小路径和 DP
    const grid = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 1 + randInt(29)));
    const rowsTxt = grid.map((r) => `[${r.join(',')}]`).join(' ');
    return {
      kind: 'grid_dp',
      prompt: `6×6 网格（仅向右/向下，左上到右下最小路径和）：${rowsTxt}`,
      expected: solveMinGridPath(grid),
      timeoutSec,
      issuedAt: now,
    };
  }
  if (kindIdx === 3) {
    // 10 件 0-1 背包 DP
    const cap = 42 + randInt(22);
    const items = Array.from({ length: 10 }, () => [5 + randInt(14), 14 + randInt(56)]);
    const desc = items.map(([w, v]) => `(${w},${v})`).join(' ');
    return {
      kind: 'knapsack',
      prompt: `0-1背包 容量 C=${cap}，10 件(重,值)：${desc}，求最大总值`,
      expected: solveKnapsack01(items, cap),
      timeoutSec,
      issuedAt: now,
    };
  }
  // SHA-256 4 位前导零工作量证明（~6.5w 次哈希，代码 ~80ms，手算绝无可能）
  const salt = crypto.randomBytes(5).toString('hex');
  return {
    kind: 'pow_sha256',
    prompt: `求非负整数 n，使 sha256("h:${salt}:" + n) 十六进制以 "0000" 开头`,
    expected: null,
    powSalt: salt,
    timeoutSec,
    issuedAt: now,
  };
}

function verifyTechPuzzleAnswer(puzzle, rawAnswer) {
  if (!puzzle) return false;
  const ans = String(rawAnswer ?? '').trim();
  if (!ans || ans.length > 64) return false;
  if (puzzle.kind === 'pow_sha256') {
    if (!/^\d{1,12}$/.test(ans)) return false;
    const hash = crypto.createHash('sha256').update(`h:${puzzle.powSalt}:${ans}`).digest('hex');
    return hash.startsWith('0000');
  }
  return ans === puzzle.expected;
}

// =====================================================================
// 双向加盐流混淆（下发题包 + 客户端遥测密文解包，抓包零明文风控字段）
// =====================================================================
function deriveMaskBytes(runToken, nonce, stageIdx, salt, tag, len) {
  const seed = `${salt || ''}:${runToken}:${nonce}:${stageIdx}:${tag}`;
  const out = Buffer.alloc(len);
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

function encodeStagePayload(runToken, nonce, stageSpec, salt = '') {
  const decoy = stageSpec.decoyKeys || generateDecoySequence(stageSpec.keys);
  let payloadObj;
  if (stageSpec.blind) {
    // 零明文盲评位图模式：网络包与客户端内存中绝不含真实 keys 与 reverseMask！
    const png = renderStageSequencePng(stageSpec.keys, stageSpec.reverseMask, { hell: !!stageSpec.hell });
    payloadObj = {
      i: stageSpec.idx,
      m: 'img',
      n: stageSpec.keys.length,
      img: png.img,
      w: png.w,
      ht: png.h,
      d: decoy,
    };
  } else {
    payloadObj = {
      i: stageSpec.idx,
      m: stageSpec.mode,
      k: stageSpec.keys,
      r: stageSpec.reverseMask.map((v) => (v ? 1 : 0)),
      d: decoy,
    };
  }
  const raw = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const mask = deriveMaskBytes(runToken, nonce, stageSpec.idx, salt, 'td_v4', raw.length);
  const enc = Buffer.alloc(raw.length);
  for (let i = 0; i < raw.length; i++) enc[i] = raw[i] ^ mask[i];
  return enc.toString('base64');
}

function decodeClientTelemetry(runToken, nonce, stageIdx, salt, b64) {
  if (!b64 || typeof b64 !== 'string' || b64.length > 24000) return null;
  try {
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length || buf.length > 18000) return null;
    const mask = deriveMaskBytes(runToken, nonce, stageIdx, salt, 'c_v4', buf.length);
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) out[i] = buf[i] ^ mask[i];
    const obj = JSON.parse(out.toString('utf8'));
    return obj && typeof obj === 'object' ? obj : null;
  } catch {
    return null;
  }
}

// =====================================================================
// 反探测累犯冷却 + 30 分钟静默观察名单（Shadow-Watch）
// =====================================================================
const STRIKE_WINDOW_MS = 30 * 60 * 1000;
const LOCKOUT_DURATION_MS = 30 * 60 * 1000;
const STRIKE_LIMIT = 3;
const SHADOW_WATCH_MS = 30 * 60 * 1000;
const userStrikes = new Map();
const shadowWatchMap = new Map(); // userId -> { until, reason }

function markUserShadowWatched(userId, reason = '', now = Date.now()) {
  if (!Number.isInteger(userId) || userId <= 0) return;
  shadowWatchMap.set(userId, { until: now + SHADOW_WATCH_MS, reason: String(reason || '').slice(0, 40) });
  if (shadowWatchMap.size > 3000) {
    for (const [k, v] of shadowWatchMap) if (v.until <= now) shadowWatchMap.delete(k);
  }
}

function isUserShadowWatched(userId, now = Date.now()) {
  if (!Number.isInteger(userId) || userId <= 0) return false;
  const rec = shadowWatchMap.get(userId);
  if (!rec) return false;
  if (rec.until <= now) {
    shadowWatchMap.delete(userId);
    return false;
  }
  return true;
}

function clearUserShadowWatch(userId) {
  if (Number.isInteger(userId) && userId > 0) shadowWatchMap.delete(userId);
}

function recordCheatStrike(userId, ip, now = Date.now()) {
  const keys = [];
  if (Number.isInteger(userId) && userId > 0) keys.push(`u:${userId}`);
  if (ip) keys.push(`ip:${ip}`);
  let lockedUntil = 0;
  for (const key of keys) {
    const rec = userStrikes.get(key) || { hits: [], lockUntil: 0 };
    rec.hits = rec.hits.filter((t) => now - t < STRIKE_WINDOW_MS);
    rec.hits.push(now);
    if (rec.hits.length >= STRIKE_LIMIT) {
      rec.lockUntil = Math.max(rec.lockUntil, now + LOCKOUT_DURATION_MS);
    }
    userStrikes.set(key, rec);
    if (rec.lockUntil > lockedUntil) lockedUntil = rec.lockUntil;
  }
  if (userStrikes.size > 4000) {
    for (const [k, v] of userStrikes) {
      if (v.lockUntil < now && (!v.hits.length || now - v.hits[v.hits.length - 1] > STRIKE_WINDOW_MS)) {
        userStrikes.delete(k);
      }
    }
  }
  return lockedUntil;
}

function getCheatLockoutRemainingMs(userId, ip, now = Date.now()) {
  let rem = 0;
  if (Number.isInteger(userId) && userId > 0) {
    const r = userStrikes.get(`u:${userId}`);
    if (r && r.lockUntil > now) rem = Math.max(rem, r.lockUntil - now);
  }
  if (ip) {
    const r = userStrikes.get(`ip:${ip}`);
    if (r && r.lockUntil > now) rem = Math.max(rem, r.lockUntil - now);
  }
  return rem;
}

function clearCheatLockout(userId) {
  if (Number.isInteger(userId) && userId > 0) {
    userStrikes.delete(`u:${userId}`);
    shadowWatchMap.delete(userId);
  }
}

// =====================================================================
// 逐关 & 全程击键动力学与认知反应联合校验
// =====================================================================
function sanitizeEvents(rawEvents) {
  if (!Array.isArray(rawEvents)) return null;
  if (rawEvents.length > 64) return null;
  const out = [];
  for (const ev of rawEvents) {
    if (!ev || typeof ev !== 'object') return null;
    const k = typeof ev.k === 'string' ? ev.k : '';
    if (!VALID_INPUT_KEYS.has(k)) return null;
    const t = Number(ev.t);
    const h = Number(ev.h);
    const src = ev.src === 'pt' ? 'pt' : 'kb';
    const tr = ev.tr === 0 || ev.tr === false ? 0 : 1;
    if (!Number.isFinite(t) || t < -50 || t > 60000) return null;
    if (!Number.isFinite(h) || h < -1 || h > 30000) return null;
    out.push({ k, t: Math.round(t), h: Math.round(h), src, tr });
  }
  return out;
}

function unpackStageBody(run, stageIdx, rawBody) {
  if (rawBody && typeof rawBody.b === 'string') {
    const dec = decodeClientTelemetry(run.runToken, run.nonce, stageIdx, run.salt, rawBody.b);
    if (dec) {
      return {
        qteMs: dec.q,
        untrusted: dec.u === 1 || dec.u === true,
        wd: dec.w === 1 || dec.w === true,
        clkDrift: dec.cd,
        dtSum: dec.dt,
        hp: typeof dec.hp === 'string' ? dec.hp : '',
        events: Array.isArray(dec.e)
          ? dec.e.map((x) => (Array.isArray(x)
            ? { k: x[0], t: x[1], h: x[2], src: x[3] === 1 ? 'pt' : 'kb', tr: x[4] === 0 ? 0 : 1 }
            : x))
          : null,
      };
    }
  }
  return rawBody || {};
}

function countDecoyRun(events, decoyKeys) {
  if (!Array.isArray(decoyKeys) || decoyKeys.length < 5 || !Array.isArray(events) || events.length < 5) return 0;
  let maxRun = 0;
  let cur = 0;
  for (let i = 0; i < events.length; i++) {
    if (events[i].k === decoyKeys[cur]) {
      cur++;
      if (cur > maxRun) maxRun = cur;
      if (cur >= 5) break;
    } else {
      cur = events[i].k === decoyKeys[0] ? 1 : 0;
    }
  }
  return maxRun;
}

function validateStageSubmission({ run, stageIdx, body: rawBody, now }) {
  const diff = run.difficulty;
  const cumMs = now - run.startedAt;
  const serverDeltaMs = now - run.lastStageAt;
  const expectedStage = run.stages[stageIdx - 1];
  const physMs = (STAGE_PHYSICS_MS[diff] || STAGE_PHYSICS_MS.easy)[stageIdx - 1] || 1600;
  const minStageQte = (STAGE_MIN_QTE_MS[diff] || STAGE_MIN_QTE_MS.easy)[stageIdx - 1] || 0;
  const body = unpackStageBody(run, stageIdx, rawBody);

  // 1) 硬协议校验（事件数组合法性 & 单调时间）
  const events = sanitizeEvents(body.events);
  if (!events || events.length < expectedStage.keys.length) {
    return { ok: false, hardReject: true, reason: 'missing_key_events', detail: `stage=${stageIdx} got=${events ? events.length : -1} need=${expectedStage.keys.length}` };
  }
  for (let i = 1; i < events.length; i++) {
    if (events[i].t < events[i - 1].t - 2) {
      return { ok: false, hardReject: true, reason: 'event_time_nonmono', detail: `stage=${stageIdx} i=${i} ${events[i - 1].t}->${events[i].t}` };
    }
  }

  // 先查隐形蜜罐（仅在非 easy 且连续命中 ≥5 个无重叠诱饵前缀时定罪，杜绝真人随机撞车误杀）
  const decoyRun = diff !== 'easy' ? countDecoyRun(events, expectedStage.decoyKeys) : 0;
  const hpTag = typeof body.hp === 'string' && body.hp.trim() ? body.hp.trim().slice(0, 24) : '';

  const needLen = expectedStage.keys.length;
  const tail = events.slice(events.length - needLen);
  let mismatchPos = -1;
  for (let i = 0; i < needLen; i++) {
    const exp = expectedStage.keys[i];
    const got = tail[i].k;
    const allowAssist = diff === 'easy' && !expectedStage.blind && got === 'Assist';
    if (got !== exp && !allowAssist) {
      mismatchPos = i;
      break;
    }
  }

  if (mismatchPos >= 0) {
    if (expectedStage.blind) {
      // 服务端零明文位图盲评模式：真人偶发按错 → 温柔判错并换新图，不误杀；若踩中蜜罐则静默打标！
      const trapReason = hpTag ? `honeypot_${hpTag}` : (decoyRun >= 5 ? 'honeypot_dom_bait' : ((body.wd === 1 || body.wd === true) ? 'automation_webdriver' : ''));
      return {
        ok: false,
        wrongSeq: true,
        taintReason: trapReason,
        reason: 'blind_seq_wrong',
        detail: `stage=${stageIdx} pos=${mismatchPos} got=${tail[mismatchPos].k} exp=${expectedStage.keys[mismatchPos]}`,
      };
    }
    return { ok: false, hardReject: true, reason: 'seq_mismatch', detail: `stage=${stageIdx} pos=${mismatchPos} got=${tail[mismatchPos].k} exp=${expectedStage.keys[mismatchPos]}` };
  }

  // 2) 本关真实 QTE 耗时与击键动力学采样
  const lastEvT = tail[tail.length - 1].t;
  const firstEvT = tail[0].t;
  const reportedQteMs = Number(body.qteMs);
  const effectiveQteMs = Number.isFinite(reportedQteMs) && reportedQteMs >= 0
    ? Math.min(Math.round(reportedQteMs), Math.max(0, lastEvT + 25))
    : Math.max(0, lastEvT);

  const isMashStage = diff === 'easy' && expectedStage.mode === 'mash';
  let stageSameKeyFast = 0;
  let instantSameKey = null;
  let mashInstantCount = 0;
  for (let i = 1; i < tail.length; i++) {
    if (tail[i].k === tail[i - 1].k && tail[i].k !== 'Assist') {
      // 键盘+鼠标点击混按（不同输入源）不算同键物理瞬击，避免误伤连打关
      if (tail[i].src !== tail[i - 1].src) continue;
      const iki = tail[i].t - tail[i - 1].t;
      if (isMashStage) {
        if (iki < 12) {
          mashInstantCount++;
          if (!instantSameKey) instantSameKey = { key: tail[i].k, iki };
        }
      } else {
        if (iki < 12 && !instantSameKey) instantSameKey = { key: tail[i].k, iki };
        if (iki < 42) stageSameKeyFast++;
      }
    }
  }
  // 初窥门径第 5 关（涵洞 5 连按空格）允许人类双指/键鼠/偶发微动抖动，仅拦截 3 次以上连续 <12ms 机械爆发
  if (isMashStage && mashInstantCount < 3) {
    instantSameKey = null;
  }

  const stageIkis = [];
  const stageRevIkis = [];
  const stageNormIkis = [];
  const stageKbHolds = [];
  for (let i = 1; i < tail.length; i++) {
    const iki = Math.max(0, tail[i].t - tail[i - 1].t);
    stageIkis.push(iki);
    if (expectedStage.reverseMask && expectedStage.reverseMask[i]) stageRevIkis.push(iki);
    else stageNormIkis.push(iki);
  }
  for (let i = 0; i < tail.length - 1; i++) {
    if (tail[i].src === 'kb' && tail[i].h >= 0) {
      stageKbHolds.push(tail[i].h);
    }
  }
  const metrics = {
    stageIdx,
    blind: !!expectedStage.blind,
    qteMs: effectiveQteMs,
    firstKeyMs: firstEvT,
    serverDeltaMs,
    ikis: stageIkis,
    revIkis: stageRevIkis,
    normIkis: stageNormIkis,
    kbHolds: stageKbHolds,
    sameKeyFast: stageSameKeyFast,
    hasTouch: tail.some((e) => e.src === 'pt'),
  };

  // 3) 静默外挂标记（不提示前端，服务端静默升级后续关卡为高难位图 + 终点算法加试）
  const taint = (reason, detail) => ({ ok: false, taint: true, reason, detail, metrics });

  if (hpTag) {
    return taint(`honeypot_${hpTag}`, `stage=${stageIdx} trap=${hpTag}`);
  }
  if (decoyRun >= 5) {
    return taint('honeypot_dom_bait', `stage=${stageIdx} matchedDecoy=${decoyRun}`);
  }
  if (body.untrusted === true || events.some((e) => e.tr === 0)) {
    return taint('synthetic_input', `stage=${stageIdx}`);
  }
  if (body.wd === 1 || body.wd === true) {
    return taint('automation_webdriver', `stage=${stageIdx} wd=1`);
  }
  const clkDrift = Number(body.clkDrift);
  if (Number.isFinite(clkDrift) && clkDrift > 2200) {
    return taint('clock_tamper', `stage=${stageIdx} drift=${Math.round(clkDrift)}ms`);
  }
  const dtSum = Number(body.dtSum);
  if (Number.isFinite(dtSum) && cumMs >= 2000 && dtSum > cumMs * 1.14 + 550) {
    return taint('dt_speedhack', `stage=${stageIdx} dtSum=${Math.round(dtSum)} cum=${cumMs}`);
  }
  if (minStageQte > 0 && effectiveQteMs < minStageQte) {
    return taint('bot_stage_qte', `stage=${stageIdx} qteMs=${effectiveQteMs} min=${minStageQte} keys=${needLen}`);
  }
  if (diff !== 'easy' && needLen >= 5) {
    const activeBurstMs = tail[tail.length - 1].t - tail[0].t;
    const minActiveSpan = diff === 'hard' ? 620 : 220;
    if (activeBurstMs < minActiveSpan) {
      return taint('bot_key_burst', `stage=${stageIdx} burst=${activeBurstMs}ms min=${minActiveSpan}ms first=${firstEvT}ms`);
    }
  }
  if (instantSameKey) {
    return taint('bot_same_key_instant', `stage=${stageIdx} key=${instantSameKey.key} iki=${instantSameKey.iki}ms`);
  }
  const minServerDelta = Math.max(900, physMs + minStageQte - 380);
  if (serverDeltaMs < minServerDelta) {
    return taint('stage_delta_speed', `stage=${stageIdx} delta=${serverDeltaMs}ms min=${minServerDelta}ms phys=${physMs}ms`);
  }
  const minCumMs = getCumulativeMinMs(diff, stageIdx);
  if (cumMs < minCumMs) {
    return taint('stage_speed', `stage=${stageIdx} cum=${cumMs}ms min=${minCumMs}ms`);
  }

  return { ok: true, metrics };
}

function validateFinalBiometrics({ run, cumMs }) {
  const diff = run.difficulty;
  const minTotal = MIN_TOTAL_RUN_MS[diff] || 17650;
  if (cumMs < minTotal) {
    return { ok: false, reason: 'diff_floor', detail: `cum=${cumMs}ms min=${minTotal}ms` };
  }
  const minQteTotal = MIN_TOTAL_QTE_MS[diff] || 600;
  if (run.totalQteMs < minQteTotal) {
    return { ok: false, reason: 'bot_qte_total', detail: `totalQte=${run.totalQteMs}ms min=${minQteTotal}ms` };
  }

  const physTotal = TOTAL_PHYSICS_MS[diff] || 15149;
  const serverImpliedQte = cumMs - physTotal;
  if (serverImpliedQte < minQteTotal - 350) {
    return {
      ok: false,
      reason: 'server_qte_floor',
      detail: `impliedQte=${serverImpliedQte}ms min=${minQteTotal}ms cum=${cumMs}ms`,
    };
  }
  if (run.totalQteMs > serverImpliedQte + 1600) {
    return {
      ok: false,
      reason: 'qte_clock_mismatch',
      detail: `reportedQte=${run.totalQteMs}ms implied=${serverImpliedQte}ms`,
    };
  }

  const samples = run.bioSamples || [];
  const allIkis = [];
  const allKbHolds = [];
  const blindFirstKeys = [];
  let fastSameKeyTotal = 0;
  let fastFirstKeyStages = 0;
  const qteList = [];

  for (const s of samples) {
    qteList.push(s.qteMs);
    for (const v of s.ikis) allIkis.push(v);
    for (const h of s.kbHolds) allKbHolds.push(h);
    fastSameKeyTotal += s.sameKeyFast || 0;
    if (s.blind) blindFirstKeys.push(s.firstKeyMs);
    if (diff === 'hard' && s.firstKeyMs < 130) fastFirstKeyStages++;
    if (diff === 'medium' && s.firstKeyMs < 25) fastFirstKeyStages++;
  }

  // 规则 A：Playwright / CDP 零按住时长 或 人造恒定按住时长检测
  if (allKbHolds.length >= 16) {
    const zeroish = allKbHolds.filter((h) => h <= 8).length;
    const meanHold = allKbHolds.reduce((a, b) => a + b, 0) / allKbHolds.length;
    const varHold = allKbHolds.reduce((acc, v) => acc + (v - meanHold) * (v - meanHold), 0) / allKbHolds.length;
    const stdHold = Math.sqrt(varHold);
    if (zeroish / allKbHolds.length >= 0.72 || meanHold < 9.5) {
      return {
        ok: false,
        reason: 'bot_zero_hold',
        detail: `kbHolds=${allKbHolds.length} zeroish=${zeroish} meanHold=${meanHold.toFixed(1)}ms`,
      };
    }
    if (stdHold < 3.2 && allKbHolds.length >= 20) {
      return {
        ok: false,
        reason: 'bot_const_hold',
        detail: `kbHolds=${allKbHolds.length} meanHold=${meanHold.toFixed(1)}ms stdHold=${stdHold.toFixed(2)}ms`,
      };
    }
  }

  // 规则 B：机械定频宏 / 脚本低方差击键检测
  if (diff !== 'easy' && allIkis.length >= 24) {
    const mean = allIkis.reduce((a, b) => a + b, 0) / allIkis.length;
    const variance = allIkis.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / allIkis.length;
    const std = Math.sqrt(variance);
    const cv = mean > 0 ? std / mean : 0;
    if (std < 6.5 || cv < 0.07) {
      return {
        ok: false,
        reason: 'bot_robotic_iki',
        detail: `n=${allIkis.length} mean=${mean.toFixed(1)}ms std=${std.toFixed(2)}ms cv=${cv.toFixed(3)}`,
      };
    }
  }

  // 规则 C：高频同键连续爆发检测
  if (fastSameKeyTotal >= 3) {
    return {
      ok: false,
      reason: 'bot_same_key_burst',
      detail: `fastSameKeyTotal=${fastSameKeyTotal}`,
    };
  }

  // 规则 D：盲评随机新图超人类首键反应时检测
  if (blindFirstKeys.length >= 5) {
    const sortedFk = [...blindFirstKeys].sort((a, b) => a - b);
    const medFk = sortedFk[Math.floor(sortedFk.length / 2)];
    if (medFk < 195) {
      return {
        ok: false,
        reason: 'bot_visual_react',
        detail: `blindStages=${blindFirstKeys.length} medFirstKey=${medFk}ms`,
      };
    }
  }
  if (fastFirstKeyStages >= 4) {
    return {
      ok: false,
      reason: 'bot_inhuman_react',
      detail: `fastFirstStages=${fastFirstKeyStages}/7 diff=${diff}`,
    };
  }

  // 规则 E：刻意单关 sleep 凑时长特征检测
  if (diff !== 'easy' && qteList.length === CORRIDOR_STAGE_COUNT) {
    const sorted = [...qteList].sort((a, b) => a - b);
    const fastSix = sorted.slice(0, 6);
    const maxOne = sorted[6];
    const meanSix = fastSix.reduce((a, b) => a + b, 0) / 6;
    const stdSix = Math.sqrt(fastSix.reduce((acc, v) => acc + (v - meanSix) * (v - meanSix), 0) / 6);
    const fastCeiling = diff === 'hard' ? 1250 : 420;
    if (meanSix < fastCeiling && stdSix < 18 && maxOne > meanSix * 2.1 + 250) {
      return {
        ok: false,
        reason: 'bot_stage_padding',
        detail: `meanSix=${meanSix.toFixed(1)}ms stdSix=${stdSix.toFixed(1)}ms maxOne=${maxOne}ms`,
      };
    }
  }

  return { ok: true };
}

module.exports = {
  CORRIDOR_STAGE_COUNT,
  MIN_TOTAL_RUN_MS,
  MIN_TOTAL_QTE_MS,
  STAGE_PHYSICS_MS,
  buildStageChallenge,
  buildHellStageChallenge,
  buildAllStageChallenges,
  encodeStagePayload,
  decodeClientTelemetry,
  unpackStageBody,
  renderStageSequencePng,
  generateTechCodingPuzzle,
  verifyTechPuzzleAnswer,
  validateStageSubmission,
  validateFinalBiometrics,
  markUserShadowWatched,
  isUserShadowWatched,
  clearUserShadowWatch,
  recordCheatStrike,
  getCheatLockoutRemainingMs,
  clearCheatLockout,
};
