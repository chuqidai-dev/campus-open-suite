// Two 64px expressions in a 128px atlas. The helmet is solid geometry;
// planar UVs on its front keep the stitched features aligned as the head turns.
import * as THREE from '/vendor/three/build/three.module.js';

const fur = { rabbit: '#fffaf3', deer: '#935294', cat: '#a2a2af' };
import { patterns } from './collection.js';
import { paintFace } from './expressions.js';

function portrait(ctx, id, blink) {
  if (patterns[id]) return paintFace(ctx, id, blink);
  const ink = id === 'deer' ? '#402043' : '#282036';
  const ellipse = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  function stroke(c, w, ...points) {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.fillStyle = fur[id];
  ctx.fillRect(0, 0, 64, 64);
  if (id === 'rabbit') {
    ellipse(32, 33, 27, 26, '#aac2d5');
    ellipse(32, 33, 26, 25, '#1f365b');
    ellipse(32, 34, 25, 23.5, '#3776b8');
    ellipse(32, 36, 24, 21, '#235897');
    ellipse(32, 40, 22.6, 16.7, '#fff0d6');
    ellipse(24, 35, 13, 13, '#fff0d6');
    ellipse(40, 35, 13, 13, '#fff0d6');
    stroke('#77d8dd', 1.4, [26, 16], [30, 16], [34, 13], [38, 13]);
    ellipse(33, 14, 2.4, 2.4, '#a4f2e9');
    ellipse(33, 14, 1.3, 1.3, '#4077bc');
  } else if (id === 'deer') {
    ellipse(32, 43, 28, 18, '#ffd6cc');
    ellipse(32, 34, 23, 24, '#f5a8c7');
    ellipse(32, 46, 17, 11, '#ffdfd3');
    for (const side of [-1, 1]) {
      ellipse(32 + side * 12, 18, 3, 4, '#9d508e');
      ellipse(32 + side * 25, 26, 2.5, 2, '#f9b1c8');
      ellipse(32 + side * 27, 30, 1.5, 1.5, '#f9b1c8');
    }
    ellipse(32, 14, 4.3, 4.8, '#8e4488');
  } else {
    ellipse(32, 44, 22, 16, '#fff9f1');
    ellipse(31, 33, 10, 26, '#fff9f1');
    ellipse(38, 26, 8, 12, '#fff9f1');
    for (const s of [-1, 1]) {
      stroke('#73758c', 2, [32 + s * 26, 26], [32 + s * 30, 24]);
      stroke('#73758c', 2, [32 + s * 26, 30], [32 + s * 31, 29]);
      stroke('#524760', 1, [32 + s * 17, 44], [32 + s * 26, 42]);
      stroke('#524760', 1, [32 + s * 16, 46], [32 + s * 24, 48]);
    }
  }
  for (const s of [-1, 1]) {
    const x = 32 + s * 11,
      y = id === 'rabbit' ? 35 : 33;
    ellipse(32 + s * 15, 42, 4.4, 2.8, id === 'deer' ? '#ed82ae' : '#f9aaa3');
    stroke('#ffe1cc', 0.85, [32 + s * 15, 41], [31 + s * 15, 42]);
    if (blink || id === 'deer') {
      stroke(
        ink,
        2.25,
        [x - 3.5, y + 1],
        [x - 3, y - 1],
        [x - 1.4, y - 3],
        [x + 1.5, y - 3],
        [x + 3.5, y],
        [x + 3.5, y + 1],
      );
    } else if (id === 'cat') {
      ellipse(x, y, 5.2, 5.5, ink);
      ellipse(x, y + 0.5, 4, 4.5, '#f8bc3d');
      ellipse(x, y + 2, 3, 2, '#ffda62');
      ellipse(x, y, 1.55, 4.6, ink);
      ellipse(x - 1.8, y - 2, 1.3, 1.25, '#fff5dc');
      stroke(ink, 1.7, [x - 4 * s, y - 3], [x + 4 * s, y - 5], [x + 6 * s, y - 7]);
    } else {
      ellipse(x, y, 4, 5, ink);
      ellipse(x + 0.6, y + 2.1, 2.6, 1.75, '#684958');
      ellipse(x - 1.3, y - 2, 1.45, 1.5, '#fffaf0');
      ellipse(x + 1.35, y + 1.2, 0.7, 0.8, '#ffe4c2');
    }
    stroke(ink, 1.3, [32, 40], [32, 42], [32 + s * 1.6, 43.6], [32 + s * 3.4, 43.3], [32 + s * 4, 42.3]);
  }
  ellipse(32, 39.2, 2.35, 1.6, id === 'deer' ? ink : '#bd697e');
  if (id === 'cat') {
    ctx.fillStyle = 'rgba(48,236,241,.51)';
    ctx.fillRect(11, 30, 17, 10);
    stroke('#42c5d4', 1.4, [10, 29], [28, 29], [28, 40], [15, 40], [10, 36], [10, 29]);
    stroke('#abfffa', 1, [14, 31], [17, 36]);
    stroke('#abfffa', 1, [18, 31], [20, 34]);
  }
}

export function faceAtlas(id) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (let frame = 0; frame < 2; frame++) {
    ctx.save();
    ctx.translate(frame * 64, 0);
    ctx.beginPath();
    ctx.rect(0, 0, 64, 64);
    ctx.clip();
    portrait(ctx, id, frame === 1);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}
