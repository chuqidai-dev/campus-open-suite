import { patterns } from './collection.js';

// Local coordinates are 64 pixels per expression. Coordinates wrap over the
// padded head, so the important features stay in the middle 40 pixels.
export function paintFace(ctx, id, blink) {
  const head = patterns[id].head;
  const dark = '#2b243b',
    cream = '#ffefd2',
    pink = '#f89d93';
  function oval(x, y, w, h, color, a = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, a, 0, Math.PI * 2);
    ctx.fill();
  }
  function polygon(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  function line(color, w, ...points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  }
  function star(x, y, w, h, c) {
    polygon(
      c,
      [x, y - h],
      [x + 0.36 * w, y - 0.3 * h],
      [x + w, y],
      [x + 0.34 * w, y + 0.3 * h],
      [x, y + h],
      [x - 0.34 * w, y + 0.3 * h],
      [x - w, y],
      [x - 0.36 * w, y - 0.3 * h],
    );
  }
  function eye(x, y, rx, ry, color, smile = false) {
    if (smile || blink) {
      line(dark, 2.15, [x - rx, y + 1], [x - rx * 0.65, y - 1], [x, y - 2], [x + rx * 0.65, y - 1], [x + rx, y + 1]);
      return;
    }
    oval(x, y, rx, ry, dark);
    oval(x, y + ry * 0.48, rx * 0.77, ry * 0.39, color);
    oval(x - 0.3 * rx, y - ry * 0.37, rx * 0.34, ry * 0.31, '#fffaf3');
    if (ry > 3.7) oval(x + rx * 0.34, y + ry * 0.46, 0.72, 0.66, '#fff3d2');
  }
  function laugh(x, y, w, h) {
    oval(x, y, w, h, '#632638');
    oval(x, y + 0.42 * h, 0.68 * w, 0.5 * h, '#ff8875');
    oval(x, y - 0.79 * h, w, 0.32 * h, '#632638');
  }
  function snout(y, w, ink = dark) {
    oval(32, y, w, 1.87, ink);
    oval(31, y - 0.75, 1, 0.45, '#baa09a');
    line(ink, 1.45, [32, y + 1], [32, y + 3.1]);
    for (const s of [-1, 1])
      line(ink, 1.35, [32, y + 3], [32 + s * 1.6, y + 4.8], [32 + s * 3.8, y + 4.9], [32 + s * 5, y + 3.3]);
  }
  function blush(x, y, w, col = pink) {
    oval(x, y, w, 2.45, col);
    for (const k of [-1, 1]) line('#ffdad1', 0.84, [x + k * 1.3 + 0.6, y - 1], [x + k * 1.3 - 0.55, y + 0.7]);
  }
  ctx.fillStyle = head;
  ctx.fillRect(0, 0, 64, 64);
  switch (id) {
    case 'goose':
      for (const s of [-1, 1]) {
        const x = 32 + s * 11.7;
        eye(x, 31.5, 2.8, 4, '#72403c');
        blush(32 + s * 16.8, 39, 4.45);
        oval(x, 24.5, 2.4, 0.82, '#d69160', s * 0.31);
      }
      break;
    case 'eagle':
      for (const s of [-1, 1]) {
        const x = 32 + s * 13;
        if (blink) line('#442e38', 2, [x + s * 3, 30], [x - s * 3, 33], [x + s * 3, 36]);
        else eye(x, 31.4, 2.9, 4, '#674333');
        blush(32 + s * 18, 38.5, 5.55, '#f69b96');
      }
      for (let i = -1; i <= 1; i++) line('#e4a89b', 1.16, [31 + 3 * i, 25], [33 + 3 * i, 23]);
      break;
    case 'bird':
      for (const s of [-1, 1]) {
        const x = 32 + s * 11;
        oval(x, 24, 1.55, 1.6, '#71adeb');
        eye(x, 32.3, 3.25, 4.12, '#3c526e');
        blush(32 + s * 15, 39.7, 3.8);
        line(dark, 1.26, [x + s * 2, 30], [x + s * 4, 29.6]);
      }
      break;
    case 'penguin':
      oval(32, 41, 25.2, 18, '#fff8e9');
      for (const s of [-1, 1]) {
        const x = 32 + s * 11;
        oval(x, 34, 12.4, 13.9, '#fffaf1');
        blush(32 + s * 16, 42, 4.6, '#f9b4aa');
        eye(x, 32.3, 2.68, 4.2, '#35547b');
        ctx.beginPath();
        ctx.roundRect(x - 9.6, 24.5, 19.2, 15.6, 4.1);
        ctx.lineWidth = 2.45;
        ctx.strokeStyle = '#172037';
        ctx.stroke();
        line('#172037', 2.7, [x + s * 9.6, 28], [x + s * 15, 27.4]);
        line('#a5c5d3', 0.86, [x + 4, 27], [x + 6.2, 29.5]);
      }
      line('#172037', 2.4, [30, 30], [34, 30]);
      break;
    case 'monkey':
      oval(32, 44, 20.2, 14.3, '#fff9ef');
      for (const s of [-1, 1]) {
        oval(32 + s * 8, 33.4, 12.26, 14.6, '#fff9ef');
        blush(32 + s * 14.3, 41.5, 3.55);
        eye(32 + s * 9, 33.2, 2.9, 3.9, '#4b4866');
      }
      polygon(head, [29, 20], [35, 20], [32, 23.5]);
      snout(39, 2.45);
      break;
    case 'captain':
    case 'bear': {
      const pilot = id === 'captain';
      const y = pilot ? 32 : 33;
      oval(32, 42, pilot ? 11 : 10.5, 9.4, pilot ? '#f2bd87' : '#e9ae78');
      for (const s of [-1, 1]) {
        const x = 32 + s * (pilot ? 11.5 : 10.7);
        eye(x, y, pilot ? 3.1 : 3.3, pilot ? 4.1 : 4.55, '#754038');
        if (pilot) oval(x, 24.5, 2.9, 1.05, '#653c30', s * -0.35);
        else oval(x, 24.6, 2.4, 1.2, '#ecb078');
        blush(32 + s * 16, 40, pilot ? 4.45 : 4.05, '#e48368');
      }
      snout(38.5, pilot ? 3.7 : 3.25, '#3f2933');
      break;
    }
    case 'fox':
      for (const s of [-1, 1]) {
        oval(32 + s * 10, 44, 17.4, 10.75, '#ffebce', -0.35 * s);
        polygon('#ffebce', [32 + s * 6, 41], [32 + s * 28, 33], [32 + s * 23, 43], [32 + s * 9, 48]);
        const x = 32 + s * 10.5;
        oval(x, 23.6, 3, 1.3, '#fff0d8', -0.34 * s);
        eye(x, 32, 3.58, 4.7, '#83452a');
        if (!blink) star(x - 0.55, 30.8, 1.65, 2.03, '#fff6ce');
        blush(32 + s * 16.5, 40, 4.15);
      }
      oval(32, 44, 12, 12, '#ffebce');
      snout(38, 3.25);
      break;
    case 'lion':
      oval(32, 41, 21.8, 17.3, '#ffd08c');
      for (const s of [-1, 1]) {
        oval(32 + s * 8.8, 31, 11.5, 12.4, '#ffd08c');
        oval(32 + s * 4, 40, 6.6, 4.4, '#ffe9b7');
        oval(32 + s * 10, 24.5, 3.2, 0.92, '#c36636', s * 0.27);
        eye(32 + s * 10.3, 31.7, 3.2, 4.35, '#29629a');
        blush(32 + s * 14, 40.5, 3.75, '#fa9269');
      }
      oval(32, 38, 2.6, 1.75, '#914233');
      laugh(32, 44, 4.1, 3.5);
      break;
    case 'qilin':
      oval(32, 40.5, 22.1, 16.75, '#fff7e1');
      for (const s of [-1, 1]) {
        oval(32 + s * 10, 32, 10.4, 12.4, '#fff7e1', s * 0.34);
        oval(32 + s * 10.1, 24.4, 3.4, 1.1, '#4eb2b2', s * 0.1);
        eye(32 + s * 10.4, 32, 3.85, 4, '#2c6089', !blink);
        blush(32 + s * 15, 40.3, 4.3, '#ffa591');
        star(32 + s * 21, 30.2, 1.8, 2.4, '#fff4bf');
      }
      star(32, 18.6, 5.8, 8.4, '#fff5cf');
      star(32, 17, 2.55, 3.63, '#efb548');
      laugh(32, 42, 3.9, 3.3);
      break;
    case 'dragon':
      oval(32, 43, 13.8, 7.5, '#aee7f9');
      for (const s of [-1, 1]) {
        oval(32 + s * 4, 39.5, 1, 0.85, '#478bc1', 0.39 * s);
        oval(32 + s * 11.4, 25, 2.6, 1.12, '#d7f8ff', -0.24 * s);
        eye(32 + s * 11.5, 32.5, 3.1, 4.42, '#395a89');
        blush(32 + s * 18, 40.4, 4, '#f3a1a3');
        oval(32 + s * 7, 16, 1.8, 2, '#a7e2ff');
      }
      oval(32, 14, 2.9, 3.3, '#b8ecff');
      laugh(32, 44, 4.4, 3.5);
      break;
    case 'tang':
    case 'earth': {
      const girl = id === 'tang';
      const skin = girl ? '#ffead5' : '#ffceae';
      oval(32, 36, 24, 23.35, skin);
      polygon(
        head,
        [8, 35],
        [8, 7],
        [56, 7],
        [56, 35],
        [49, 22],
        [48, 27],
        [38, 17],
        [38, 24],
        [28, 15],
        [21, 21],
        [20, 17],
        [12, 30],
      );
      if (girl) polygon(head, [25, 10], [32, 10], [30.8, 29.4], [27, 23]);
      for (const s of [-1, 1]) {
        const x = 32 + s * (girl ? 10.4 : 9.9);
        eye(x, 34.2, girl ? 2.45 : 3.03, 4.35, girl ? '#5e5964' : '#56373c');
        oval(x, 27.1, 2.45, 0.77, head, -s * 0.21);
        if (girl) star(32 + s * 17, 41, 2.3, 2.7, '#496376');
        blush(32 + s * 14, 42.5, 3.7);
      }
      laugh(32, 43.8, girl ? 5.5 : 4.5, 3.7);
      break;
    }
    case 'r':
      oval(32, 33.5, 26.7, 25.3, '#fff9f2');
      for (const s of [-1, 1]) {
        const x = 32 + s * 11;
        eye(x, 32.6, 3.25, 4.6, '#4b5781');
        oval(x, 24, 2.45, 0.88, '#7797df', s * 0.35);
        blush(32 + s * 15.7, 40.8, 4.8, '#f8a6ad');
        for (let i = 0; i < 2; i++) oval(32 + s * (16 + 3 * i), 20 + i * 2, 1, 0.86, '#c7dbff');
      }
      laugh(32, 42, 4.6, 4.65);
      oval(32, 37.8, 2, 1.2, '#302746');
      break;
    case 'orbit':
      oval(32, 34, 26.9, 24.65, '#517099');
      oval(32, 34, 25.1, 23.35, '#d8edff');
      oval(32, 38.1, 21.3, 18.55, '#fffbf0');
      for (const s of [-1, 1]) {
        oval(32 + s * 15.9, 23, 5.24, 4.65, '#496da4', -s * 0.6);
        oval(32 + s * 15.9, 23.4, 4.35, 3.59, '#5287d1', -s * 0.6);
        oval(32 + s * 8, 29.5, 1.67, 1.18, '#ef9b60');
        eye(32 + s * 9, 36.5, 2.87, 3.6, '#526185');
        blush(32 + s * 14.5, 42.2, 3.9, '#ffc7b5');
      }
      line('#f8fcff', 1.7, [16, 19], [20, 16], [25, 14]);
      oval(29, 13, 1, 0.8, '#fff');
      snout(41, 2.1);
      break;
  }
}
