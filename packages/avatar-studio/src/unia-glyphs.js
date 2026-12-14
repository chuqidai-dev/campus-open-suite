/**
 * HiUnia Script · 29 视错觉等高尺规几何字符库 (`unia-glyphs.js`)
 *
 * - 统一 19×26 紧凑字格（原 22×26 对称裁边 1.5，标准字间距 gap=1，步进 20），所有 29 字经过 Optical Height (视觉总高 ~18px) 逐字对齐校准
 * - 平切端头 (butt) + 锋利折角 (miter)、100% 粗细一致、零手写贝塞尔、零日常 UI 图标串戏
 * - 5 大母题行（共 29 字）：直线折角(6) / 饱满大点 ●(6) / 挺拔圆拱 ∩(6) / 锐利三角 △(6) / 等高大环 ○(5)
 * - 3 字 = 24,389 ｜ 4 字 = 707,281 ｜ 含 6 校色 = 4,243,686 全站唯一
 */

export const GLYPH_TRIM_X = 1.5;
export const GLYPH_VIEW_W = 19;
export const GLYPH_VIEW_H = 26;
export const GLYPH_DEFAULT_GAP = 1;

export const UNIA_GLYPHS = [
  // Row 1: Pure Lines (strict optical bounds y: 4.5..21.5)
  { id: 0,  family: 'line', code: 'L1', strokes: ['M4 21.5 L18 21.5', 'M11 9.5 L11 21.5', 'M6.5 4.5 L15.5 4.5'], rings: [], dots: [] },
  { id: 1,  family: 'line', code: 'L2', strokes: ['M5 4.5 L16.5 4.5 L5.5 21.5 L17 21.5'], rings: [], dots: [] },
  { id: 2,  family: 'line', code: 'L3', strokes: ['M4 21.5 L18 21.5', 'M6.5 4.5 L6.5 21.5', 'M15.5 4.5 L15.5 21.5', 'M6.5 14 L15.5 6.5'], rings: [], dots: [] },
  { id: 3,  family: 'line', code: 'L4', strokes: ['M4.5 4.5 L11 16 L17.5 4.5', 'M5 21.5 L17 21.5'], rings: [], dots: [] },
  { id: 4,  family: 'line', code: 'L5', strokes: ['M4.5 4.5 L17.5 4.5', 'M11 4.5 L11 13', 'M5 21.5 L11 13 L17 21.5'], rings: [], dots: [] },
  { id: 5,  family: 'line', code: 'L6', strokes: ['M4 4.5 L14 4.5', 'M8 13 L18 13', 'M4 21.5 L14 21.5'], rings: [], dots: [] },

  // Row 2: Bold Solid Dot ●
  { id: 6,  family: 'dot',  code: 'D1', strokes: ['M4.5 5 L17.5 5'], rings: [], dots: [[11, 15.8, 4.3]] },
  { id: 7,  family: 'dot',  code: 'D2', strokes: ['M6 4 L6 22'], rings: [], dots: [[14.5, 13, 3.6]] },
  { id: 8,  family: 'dot',  code: 'D3', strokes: ['M4.5 4.5 L17.5 4.5', 'M4.5 21.5 L17.5 21.5'], rings: [], dots: [[11, 13, 3.5]] },
  { id: 9,  family: 'dot',  code: 'D4', strokes: ['M5 4 L5 21.5 L18 21.5'], rings: [], dots: [[14, 10, 3.5]] },
  { id: 10, family: 'dot',  code: 'D5', strokes: ['M13.5 4.5 L5.5 21.5 L17.5 21.5'], rings: [], dots: [[15.5, 13.5, 3.2]] },
  { id: 11, family: 'dot',  code: 'D6', strokes: ['M4.5 14 L11 5 L17.5 14'], rings: [], dots: [[11, 19.5, 3.3]] },

  // Row 3: Tall Compass Arch ∩ (all spanning y: 4.5..22)
  { id: 12, family: 'arch', code: 'U1', strokes: ['M4.5 22 L4.5 11 A6.5 6.5 0 0 1 17.5 11 L17.5 22'], rings: [], dots: [] },
  { id: 13, family: 'arch', code: 'U2', strokes: ['M4.5 4.5 L4.5 14.5 A6.5 6.5 0 0 0 17.5 14.5 L17.5 4.5', 'M9 4.5 L9 14', 'M13 4.5 L13 14'], rings: [], dots: [] },
  { id: 14, family: 'arch', code: 'U3', strokes: ['M5 5 L11 5 A6 6 0 0 1 11 17 L5 17', 'M5 21.5 L17 21.5'], rings: [], dots: [] },
  { id: 15, family: 'arch', code: 'U4', strokes: ['M13 5 L10 5 A5.8 5.8 0 0 0 10 16.6 L13 16.6', 'M17 4.2 L17 21.5 L5 21.5'], rings: [], dots: [] },
  { id: 16, family: 'arch', code: 'U5', strokes: ['M4 5 L4 17.8 A3.5 3.5 0 0 0 11 17.8 L11 8.2 A3.5 3.5 0 0 1 18 8.2 L18 21'], rings: [], dots: [] },
  { id: 17, family: 'arch', code: 'U6', strokes: ['M4.5 4.2 L4.5 10 A6.5 6.5 0 0 0 17.5 10 L17.5 4.2', 'M11 16.5 L11 22.2'], rings: [], dots: [] },

  // Row 4: Sharp Tall Triangle △ (zero player/lightning icon clashes)
  { id: 18, family: 'tri',  code: 'T1', strokes: ['M4.5 21 L11 6 L17.5 21 Z'], rings: [], dots: [] },
  { id: 19, family: 'tri',  code: 'T2', strokes: ['M4.5 4.5 L17.5 4.5', 'M5 21 L11 10 L17 21 Z'], rings: [], dots: [] },
  { id: 20, family: 'tri',  code: 'T3', strokes: ['M4.5 4.5 L17.5 4.5', 'M5 10 L17 10 L11 21 Z'], rings: [], dots: [] },
  { id: 21, family: 'tri',  code: 'T4', strokes: ['M4.5 5.5 L4.5 20.5 L17.5 5.5 L17.5 20.5 Z'], rings: [], dots: [] },
  { id: 22, family: 'tri',  code: 'T5', strokes: ['M5 5 L17 5 L11 16 Z', 'M4.5 21.5 L17.5 21.5'], rings: [], dots: [] },
  { id: 23, family: 'tri',  code: 'T6', strokes: ['M4.5 21 L11 6 L17.5 21 Z', 'M3.2 14 L18.8 14'], rings: [], dots: [] },

  // Row 5: Optical-Matched Large Single Ring ○ (optically matching 18px cap-height!)
  { id: 24, family: 'ring', code: 'O1', strokes: [], rings: [[11, 13, 7.8]], dots: [] },
  { id: 25, family: 'ring', code: 'O2', strokes: ['M11 3.6 L11 22.4'], rings: [[11, 13, 6.8]], dots: [] },
  { id: 26, family: 'ring', code: 'O3', strokes: ['M11 5.4 L11 20.6', 'M3.4 13 L18.6 13'], rings: [[11, 13, 7.6]], dots: [] },
  { id: 27, family: 'ring', code: 'O4', strokes: ['M11 15.8 L11 22.4'], rings: [[11, 10.2, 5.6]], dots: [] },
  { id: 28, family: 'ring', code: 'O5', strokes: ['M7.8 14.8 L4.5 22', 'M14.2 14.8 L17.5 22'], rings: [[11, 10.0, 5.4]], dots: [] },
];

export function measureGlyphComboWidth(count, opts = {}) {
  const n = Math.max(0, Number(count) || 0);
  if (!n) return 0;
  const heightPx = opts.heightPx || 22;
  const gap = opts.gap ?? GLYPH_DEFAULT_GAP;
  const totalW = n * GLYPH_VIEW_W + (n - 1) * gap;
  return Math.round((heightPx * totalW) / GLYPH_VIEW_H);
}

export function renderGlyphComboSvg(glyphIds, opts = {}) {
  const color = opts.color || '#ffffff';
  const heightPx = opts.heightPx || 22;
  const strokeWidth = opts.strokeWidth || 2.2;
  const gap = opts.gap ?? GLYPH_DEFAULT_GAP;
  const valid = (glyphIds || []).map((id) => UNIA_GLYPHS[id]).filter(Boolean);
  if (!valid.length) return '';

  const totalW = valid.length * GLYPH_VIEW_W + (valid.length - 1) * gap;
  const outW = Math.round((heightPx * totalW) / GLYPH_VIEW_H);
  let inner = '';
  valid.forEach((g, idx) => {
    const ox = idx * (GLYPH_VIEW_W + gap) - GLYPH_TRIM_X;
    const s = g.strokes
      .map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="4"/>`)
      .join('');
    const r = g.rings
      .map(([cx, cy, rad]) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>`)
      .join('');
    const dt = g.dots
      .map(([cx, cy, rad]) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${color}"/>`)
      .join('');
    inner += `<g transform="translate(${ox},0)">${s}${r}${dt}</g>`;
  });
  return `<svg width="${outW}" height="${heightPx}" viewBox="0 0 ${totalW} ${GLYPH_VIEW_H}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

export function drawGlyphComboToCanvas(ctx, glyphIds, x0, y0, opts = {}) {
  const color = opts.color || '#ffffff';
  const heightPx = opts.heightPx || 24;
  const strokeWidth = opts.strokeWidth || 2.2;
  const gap = opts.gap ?? GLYPH_DEFAULT_GAP;
  const shadowColor = opts.shadowColor ?? 'rgba(0,0,0,0.7)';
  const scale = heightPx / GLYPH_VIEW_H;
  const valid = (glyphIds || []).map((id) => UNIA_GLYPHS[id]).filter(Boolean);
  if (!valid.length) return;

  ctx.save();
  ctx.translate(x0, y0);
  ctx.scale(scale, scale);
  if (shadowColor) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = 2.0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.0;
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 4;

  valid.forEach((g, idx) => {
    ctx.save();
    ctx.translate(idx * (GLYPH_VIEW_W + gap) - GLYPH_TRIM_X, 0);
    for (const d of g.strokes) ctx.stroke(new Path2D(d));
    for (const [cx, cy, rad] of g.rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const [cx, cy, rad] of g.dots) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
  ctx.restore();
}

export function encodeGlyphKey(glyphIds) {
  return (glyphIds || [])
    .map((id) => {
      const n = Number(id);
      if (!Number.isInteger(n) || n < 0 || n >= UNIA_GLYPHS.length) {
        throw new Error(`INVALID_GLYPH_ID: ${id}`);
      }
      return String(n).padStart(2, '0');
    })
    .join('-');
}
