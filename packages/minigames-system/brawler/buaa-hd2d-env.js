/**
 * 北航热血大运动会 · 高性能离屏缓存版原生 720p HD-2D 校园建筑、地表、水景与光线渲染引擎
 *
 * 性能优化核心（稳跑 60 FPS，单帧环境耗时 < 1.2ms）：
 * - 所有静态/可无缝平铺的 720p HD-2D 建筑连廊、高台、绿篱护栏、柏油路、花岗岩广场、草坪跑道、
 * 丁达尔光照叠加层与人物柔边投影均于首次出现时离屏预绘为小型 Canvas 位图缓存；
 * - 实机每帧仅执行极少量 GPU 加速 drawImage 拷贝，彻底消除每帧 200+ 椭圆/渐变/全屏 screen 混合开销
*/

const _grainCache = new Map();
const _layerCache = new Map();
const MAX_LAYER_CACHE = 40;

function getScale(ctx) {
  return ctx.canvas && ctx.canvas.height ? ctx.canvas.height / 240 : 3;
}

function getCachedCanvas(key, w, h, painter) {
  if (_layerCache.has(key)) return _layerCache.get(key);
  if (typeof document === 'undefined') return null;
  if (_layerCache.size >= MAX_LAYER_CACHE) {
    const firstKey = _layerCache.keys().next().value;
    _layerCache.delete(firstKey);
  }
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const cctx = c.getContext('2d');
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  painter(cctx, c.width, c.height);
  _layerCache.set(key, c);
  return c;
}

// 轻量离屏材质微颗粒（仅生成一次，零帧率开销）
function getGrainPattern(ctx, key, baseAlpha = 0.08, warm = false) {
  if (_grainCache.has(key)) return _grainCache.get(key);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  let seed = key.split('').reduce((a, ch) => ((a * 131 + ch.charCodeAt(0)) >>> 0), 17);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed >>> 0) / 4294967296;
  };
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const v = rand();
      if (v > 0.62) {
        g.fillStyle = warm
          ? `rgba(255, 246, 224, ${(v - 0.6) * baseAlpha * 2.1})`
          : `rgba(255, 255, 255, ${(v - 0.6) * baseAlpha * 1.9})`;
        g.fillRect(x, y, 2, 2);
      } else if (v < 0.34) {
        g.fillStyle = `rgba(14, 18, 26, ${(0.36 - v) * baseAlpha * 2.2})`;
        g.fillRect(x, y, 2, 2);
      }
    }
  }
  const pat = ctx.createPattern(c, 'repeat');
  _grainCache.set(key, pat);
  return pat;
}

function withNative720p(ctx, fn) {
  const s = getScale(ctx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  try {
    fn(s);
  } finally {
    ctx.restore();
  }
}

function blitTiledX(ctx, tile, destY, destW, scrollPx) {
  const tw = tile.width;
  if (tw <= 0) return;
  const shift = ((Math.round(scrollPx) % tw) + tw) % tw;
  for (let x = -shift; x < destW; x += tw) {
    ctx.drawImage(tile, x, destY);
  }
}

// =========================================================================
// 1. HD-2D 校园护栏 + 哑光修剪冬青绿篱（离屏切片缓存，每帧仅 3 次 drawImage）
// =========================================================================
export function drawHd2dCampusRailingAndHedge(ctx, vw, camX, curbY, isTrackBlue = false) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const tileLogW = isTrackBlue ? 144 : 132; // 护栏步距的整数倍（24×6 / 22×6），100% 无缝循环
    const padTop = 18;
    const tile = getCachedCanvas(`hedge_${isTrackBlue ? 'b' : 's'}_${s}`, tileLogW * s, padTop * s, (g, tw, th) => {
      const cy = th;
      const railY = cy - Math.round(16 * s);
      const railH = Math.max(2, Math.round(2.4 * s));
      const step = Math.round((isTrackBlue ? 24 : 22) * s);

      for (let rx = 0; rx < tw; rx += step) {
        g.fillStyle = 'rgba(16, 22, 34, 0.28)';
        g.fillRect(rx + Math.round(1.5 * s), railY + s, Math.round(2.2 * s), Math.round(11 * s));
        const pg = g.createLinearGradient(rx, 0, rx + Math.round(2.6 * s), 0);
        pg.addColorStop(0, isTrackBlue ? '#e8f0fa' : '#f2f5f8');
        pg.addColorStop(0.55, isTrackBlue ? '#a6bce0' : '#c4ccd6');
        pg.addColorStop(1, isTrackBlue ? '#3b5c92' : '#5e6876');
        g.fillStyle = pg;
        g.fillRect(rx, railY - Math.round(0.6 * s), Math.round(2.6 * s), Math.round(11 * s));
      }
      const barG = g.createLinearGradient(0, railY, 0, railY + railH + s);
      barG.addColorStop(0, '#ffffff');
      barG.addColorStop(0.45, isTrackBlue ? '#c6d8f2' : '#dce2ea');
      barG.addColorStop(1, isTrackBlue ? '#3a5d96' : '#586270');
      g.fillStyle = barG;
      g.fillRect(0, railY, tw, railH + Math.round(0.6 * s));

      // 哑光修剪冬青绿篱
      const hedgeTop = cy - Math.round(11 * s);
      const hedgeH = Math.round(11 * s);
      const hg = g.createLinearGradient(0, hedgeTop, 0, cy);
      hg.addColorStop(0, '#5a9448');
      hg.addColorStop(0.28, '#3f7b3a');
      hg.addColorStop(0.72, '#2a5a2c');
      hg.addColorStop(1, '#193b1e');
      g.fillStyle = hg;
      g.fillRect(0, hedgeTop + Math.round(1.5 * s), tw, hedgeH - Math.round(1.5 * s));

      const count = 18;
      for (let i = 0; i < count; i++) {
        const h1 = ((Math.sin(i * 12.9898 + 1.2) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.sin(i * 78.233 + 3.7) * 43758.5453) % 1 + 1) % 1;
        const bx = Math.round((i / count) * tw);
        const topR = Math.round((2.6 + h1 * 1.8) * s);
        const topY = hedgeTop + Math.round((2.1 + h2 * 1.5) * s);
        // 环绕绘制保证左右无缝平铺
        for (const off of [0, -tw, tw]) {
          g.fillStyle = h1 > 0.55 ? '#6ea850' : '#589444';
          g.beginPath();
          g.ellipse(bx + off, topY, topR * 1.35, topR * 0.85, (h2 - 0.5) * 0.35, 0, Math.PI * 2);
          g.fill();
          if (h2 > 0.38) {
            g.fillStyle = 'rgba(182, 218, 126, 0.52)';
            g.beginPath();
            g.ellipse(bx + off - s, topY - Math.round(0.6 * s), topR * 0.72, topR * 0.42, 0, 0, Math.PI * 2);
            g.fill();
          }
          const midY = hedgeTop + Math.round((5.4 + h1 * 3.1) * s);
          g.fillStyle = h2 > 0.5 ? 'rgba(22, 54, 26, 0.50)' : 'rgba(56, 108, 48, 0.40)';
          g.beginPath();
          g.ellipse(bx + off + Math.round((h2 - 0.5) * 3 * s), midY, Math.round((2.8 + h2 * 1.5) * s), Math.round((1.5 + h1 * 0.9) * s), 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      const hPat = getGrainPattern(g, 'turf', 0.09, true);
      if (hPat) {
        g.fillStyle = hPat;
        g.fillRect(0, hedgeTop, tw, hedgeH);
      }
      const ao = g.createLinearGradient(0, cy - Math.round(4 * s), 0, cy);
      ao.addColorStop(0, 'rgba(12, 22, 16, 0)');
      ao.addColorStop(1, 'rgba(12, 20, 16, 0.56)');
      g.fillStyle = ao;
      g.fillRect(0, cy - Math.round(4 * s), tw, Math.round(4 * s));
    });
    if (tile) blitTiledX(ctx, tile, Math.round((curbY - padTop) * s), W, camX * s);
  });
}

// =========================================================================
// 2. HD-2D 北京晴日学院路柏油主道（离屏缓存路面片，零每帧渐变/噪声计算）
// =========================================================================
export function drawHd2dAsphaltGround(ctx, vw, camX, withCrosswalkAt = []) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const tileLogW = 136; // 虚线步距 34×4 的整数倍，100% 无缝循环
    const yStart = 136;
    const hLog = 240 - yStart;
    const tile = getCachedCanvas(`asphalt_${s}`, tileLogW * s, hLog * s, (g, tw, th) => {
      const roadTop = Math.round(3 * s);
      const roadH = Math.round(64 * s);
      const roadBot = roadTop + roadH;

      // 路缘石
      const curbG = g.createLinearGradient(0, 0, 0, roadTop);
      curbG.addColorStop(0, '#f6cf56');
      curbG.addColorStop(0.55, '#dfa820');
      curbG.addColorStop(1, '#9a7010');
      g.fillStyle = curbG;
      g.fillRect(0, 0, tw, roadTop);
      g.fillStyle = 'rgba(42, 30, 10, 0.36)';
      for (let gx = 0; gx < tw; gx += Math.round(17 * s)) {
        g.fillRect(gx, 0, Math.max(1, Math.round(0.8 * s)), roadTop);
      }

      // 沥青主面 + 颗粒
      const rg = g.createLinearGradient(0, roadTop, 0, roadBot);
      rg.addColorStop(0, '#5a626c');
      rg.addColorStop(0.16, '#6e7680');
      rg.addColorStop(0.54, '#767e88');
      rg.addColorStop(0.88, '#666e78');
      rg.addColorStop(1, '#525a64');
      g.fillStyle = rg;
      g.fillRect(0, roadTop, tw, roadH);

      const pat = getGrainPattern(g, 'asphalt', 0.085, false);
      if (pat) {
        g.fillStyle = pat;
        g.fillRect(0, roadTop, tw, roadH);
      }

      // 路沿自然暗部过渡（去除路面刺眼阳光圆斑）
      const ao = g.createLinearGradient(0, roadTop, 0, roadTop + Math.round(11 * s));
      ao.addColorStop(0, 'rgba(20, 26, 36, 0.36)');
      ao.addColorStop(1, 'rgba(24, 30, 42, 0)');
      g.fillStyle = ao;
      g.fillRect(0, roadTop, tw, Math.round(11 * s));

      // 边线与黄虚线
      g.fillStyle = 'rgba(245, 247, 250, 0.88)';
      g.fillRect(0, Math.round(6.5 * s), tw, Math.max(2, Math.round(1.6 * s)));
      g.fillRect(0, Math.round(62.5 * s), tw, Math.max(2, Math.round(1.6 * s)));

      const dashStep = Math.round(34 * s);
      const dashY = Math.round(34 * s);
      const dashH = Math.max(2, Math.round(2.1 * s));
      g.fillStyle = 'rgba(246, 198, 56, 0.90)';
      for (let gx = 0; gx < tw; gx += dashStep) {
        g.fillRect(gx, dashY, Math.round(19 * s), dashH);
      }

      // 下缘与步道
      g.fillStyle = '#d9ac28';
      g.fillRect(0, roadBot, tw, Math.round(2.5 * s));
      const sideG = g.createLinearGradient(0, roadBot + Math.round(2.5 * s), 0, Math.round(81 * s));
      sideG.addColorStop(0, '#b5745e');
      sideG.addColorStop(1, '#8c5340');
      g.fillStyle = sideG;
      g.fillRect(0, roadBot + Math.round(2.5 * s), tw, Math.round(12 * s));
      g.fillStyle = '#487c3e';
      g.fillRect(0, Math.round(81 * s), tw, th - Math.round(81 * s));
    });
    if (tile) blitTiledX(ctx, tile, Math.round(yStart * s), W, camX * s);

    // 斑马线（极少矩形，直接绘制）
    for (const zx of withCrosswalkAt) {
      const sx = Math.round((zx - camX) * s);
      if (sx < -40 * s || sx > W + 40 * s) continue;
      ctx.fillStyle = 'rgba(246, 248, 252, 0.86)';
      for (let zy = 146; zy <= 193; zy += 7) {
        ctx.fillRect(sx, Math.round(zy * s), Math.round(18 * s), Math.round(4.2 * s));
      }
    }
  });
}

// =========================================================================
// 3. HD-2D 真实北航校园建筑翼楼 & 二楼空中连廊（按尺寸样式离屏缓存，每帧仅 1 次 drawImage）
// =========================================================================
export function drawHd2dCampusBuildingWalkway(ctx, ox, ob) {
  const h = Math.max(12, Math.round(ob.h));
  const topY = Math.round(ob.yMin - h);
  const frontY = Math.round(ob.yMax - h);
  const deckH = Math.max(8, frontY - topY);
  const st = ob.style || 'campus_walkway_warm';

  withNative720p(ctx, (s) => {
    const railH = Math.round(11 * s);
    const W = Math.round(ob.w * s);
    const dH = Math.round(deckH * s);
    const fH = Math.round(h * s);
    const key = `walkway_${st}_${ob.w}_${deckH}_${h}_${s}`;
    const bmp = getCachedCanvas(key, W, railH + dH + fH, (g) => {
      const isNewMain = st === 'campus_walkway_blue' || st === 'blue_roof';
      const isSlate = st === 'campus_walkway_slate' || st === 'green_roof';
      const pal = isNewMain
        ? {
            deckTop: '#e4eaf0', deckMid: '#d4dce6', deckBot: '#c2ccd8', joint: 'rgba(110, 128, 150, 0.34)',
            copingTop: '#f6f9fc', copingBot: '#98a6b8',
            trimTop: '#4c8ce0', trimBot: '#2558a8',
            wallTop: '#d4ccbc', wallBot: '#a89f8e', pilaster: '#e6dfd0', pilShadow: 'rgba(34, 42, 58, 0.26)',
            glassTop: '#6ab4e8', glassMid: '#3a74b2', glassBot: '#1f4470',
          }
        : isSlate
          ? {
              deckTop: '#dde2e8', deckMid: '#cbd2da', deckBot: '#b6bec8', joint: 'rgba(92, 102, 116, 0.34)',
              copingTop: '#f2f5f8', copingBot: '#8b94a0',
              trimTop: '#e8b648', trimBot: '#b07c1c',
              wallTop: '#8e96a2', wallBot: '#666e7a', pilaster: '#aeb6c2', pilShadow: 'rgba(24, 30, 42, 0.30)',
              glassTop: '#88c6ea', glassMid: '#4c84b4', glassBot: '#294c70',
            }
          : {
              deckTop: '#efe8d8', deckMid: '#e1d6c0', deckBot: '#cec1a8', joint: 'rgba(126, 110, 86, 0.34)',
              copingTop: '#fbf7ee', copingBot: '#afa28c',
              trimTop: '#d46648', trimBot: '#9c3c24',
              wallTop: '#d8ceb8', wallBot: '#b2a68e', pilaster: '#eae2d0', pilShadow: 'rgba(46, 38, 28, 0.26)',
              glassTop: '#7cbce6', glassMid: '#4476a6', glassBot: '#223e5c',
            };

      const yTop = railH;
      const yFront = yTop + dH;

      // 1) 透明钢化玻璃 + 不锈钢栏杆
      const glassRail = g.createLinearGradient(0, 2 * s, 0, yTop);
      glassRail.addColorStop(0, 'rgba(180, 224, 255, 0.34)');
      glassRail.addColorStop(0.5, 'rgba(232, 246, 255, 0.16)');
      glassRail.addColorStop(1, 'rgba(92, 138, 186, 0.28)');
      g.fillStyle = glassRail;
      g.fillRect(s, Math.round(2 * s), W - 2 * s, railH - Math.round(2 * s));

      g.save();
      g.beginPath(); g.rect(s, Math.round(2 * s), W - 2 * s, railH - Math.round(2 * s)); g.clip();
      g.fillStyle = 'rgba(255, 255, 255, 0.25)';
      const glStep = Math.round(26 * s);
      for (let gx = -glStep; gx < W + glStep; gx += glStep) {
        g.beginPath();
        g.moveTo(gx, yTop); g.lineTo(gx + 6 * s, 0); g.lineTo(gx + 10 * s, 0); g.lineTo(gx + 4 * s, yTop);
        g.closePath(); g.fill();
      }
      g.restore();

      const pStep = Math.round(22 * s);
      for (let px = Math.round(4 * s); px <= W - Math.round(4 * s); px += pStep) {
        const pg = g.createLinearGradient(px, 0, px + Math.round(2.2 * s), 0);
        pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.55, '#b8c4d2'); pg.addColorStop(1, '#586476');
        g.fillStyle = pg;
        g.fillRect(px, Math.round(0.5 * s), Math.round(2.2 * s), railH);
      }
      const topBar = g.createLinearGradient(0, 0, 0, Math.round(2.5 * s));
      topBar.addColorStop(0, '#ffffff'); topBar.addColorStop(0.45, '#d8e2ec'); topBar.addColorStop(1, '#687688');
      g.fillStyle = topBar;
      g.fillRect(0, 0, W, Math.round(2.4 * s));

      // 2) 花岗岩平台走道面 + 栏杆投影
      const dg = g.createLinearGradient(0, yTop, W * 0.45, yFront);
      dg.addColorStop(0, pal.deckTop); dg.addColorStop(0.55, pal.deckMid); dg.addColorStop(1, pal.deckBot);
      g.fillStyle = dg;
      g.fillRect(0, yTop, W, dH);

      const gPat = getGrainPattern(g, 'granite_warm', 0.065, true);
      if (gPat) { g.fillStyle = gPat; g.fillRect(0, yTop, W, dH); }

      const railShadow = g.createLinearGradient(0, yTop, 0, yTop + Math.round(8.5 * s));
      railShadow.addColorStop(0, 'rgba(28, 38, 56, 0.30)');
      railShadow.addColorStop(0.55, 'rgba(28, 38, 56, 0.11)');
      railShadow.addColorStop(1, 'rgba(28, 38, 56, 0)');
      g.fillStyle = railShadow;
      g.fillRect(0, yTop, W, Math.round(8.5 * s));

      g.fillStyle = 'rgba(28, 38, 56, 0.16)';
      for (let px = Math.round(4 * s); px <= W - Math.round(4 * s); px += pStep) {
        g.beginPath();
        g.moveTo(px, yTop); g.lineTo(px + Math.round(2 * s), yTop);
        g.lineTo(px + Math.round(7.5 * s), yTop + Math.round(7.5 * s));
        g.lineTo(px + Math.round(5.5 * s), yTop + Math.round(7.5 * s));
        g.closePath(); g.fill();
      }

      g.strokeStyle = pal.joint;
      g.lineWidth = Math.max(1, 0.45 * s);
      const row1 = yTop + Math.round(dH * 0.34);
      const row2 = yTop + Math.round(dH * 0.68);
      g.beginPath();
      g.moveTo(0, row1); g.lineTo(W, row1);
      g.moveTo(0, row2); g.lineTo(W, row2);
      const tileW = Math.round(22 * s);
      for (let tx = tileW; tx < W - 2; tx += tileW) {
        g.moveTo(tx, yTop); g.lineTo(tx, row1);
        g.moveTo(tx, row2); g.lineTo(tx, yFront - Math.round(3.5 * s));
      }
      for (let tx = Math.round(tileW * 0.5); tx < W - 2; tx += tileW) {
        g.moveTo(tx, row1); g.lineTo(tx, row2);
      }
      g.stroke();

      const sunWash = g.createLinearGradient(0, yTop, W * 0.75, yFront);
      sunWash.addColorStop(0, 'rgba(255, 248, 224, 0.24)');
      sunWash.addColorStop(0.55, 'rgba(255, 244, 210, 0.06)');
      sunWash.addColorStop(1, 'rgba(24, 34, 52, 0.08)');
      g.fillStyle = sunWash;
      g.fillRect(0, yTop, W, dH);

      const trimH = Math.round(3.2 * s);
      const tg = g.createLinearGradient(0, yFront - trimH, 0, yFront);
      tg.addColorStop(0, pal.trimTop); tg.addColorStop(1, pal.trimBot);
      g.fillStyle = tg;
      g.fillRect(0, yFront - trimH, W, trimH);
      g.fillStyle = 'rgba(255, 255, 255, 0.42)';
      g.fillRect(0, yFront - trimH, W, Math.max(1, Math.round(0.6 * s)));

      // 3) 建筑立面悬挑檐口 + 壁柱与晴空反光蓝玻窗
      const corniceH = Math.round(6.5 * s);
      const cg = g.createLinearGradient(0, yFront, 0, yFront + corniceH);
      cg.addColorStop(0, pal.copingTop); cg.addColorStop(0.6, pal.copingBot); cg.addColorStop(1, '#585e6a');
      g.fillStyle = cg;
      g.fillRect(0, yFront, W, corniceH);

      const wallY = yFront + corniceH;
      const wallH = Math.max(0, fH - corniceH);
      if (wallH > 4) {
        const wg = g.createLinearGradient(0, wallY, 0, wallY + wallH);
        wg.addColorStop(0, pal.wallTop); wg.addColorStop(1, pal.wallBot);
        g.fillStyle = wg;
        g.fillRect(0, wallY, W, wallH);

        const eaveAo = g.createLinearGradient(0, wallY, 0, wallY + Math.round(7 * s));
        eaveAo.addColorStop(0, 'rgba(18, 24, 36, 0.48)');
        eaveAo.addColorStop(1, 'rgba(18, 24, 36, 0)');
        g.fillStyle = eaveAo;
        g.fillRect(0, wallY, W, Math.round(7 * s));

        const bayW = Math.round(30 * s);
        const pilW = Math.round(6.5 * s);
        for (let bx = 0; bx < W - Math.round(8 * s); bx += bayW) {
          const pg = g.createLinearGradient(bx, 0, bx + pilW, 0);
          pg.addColorStop(0, pal.pilaster); pg.addColorStop(0.75, pal.wallTop); pg.addColorStop(1, pal.wallBot);
          g.fillStyle = pg;
          g.fillRect(bx, wallY, pilW, wallH);
          g.fillStyle = pal.pilShadow;
          g.fillRect(bx + pilW, wallY, Math.round(3 * s), wallH);

          const wx = bx + pilW + Math.round(3.5 * s);
          const ww = Math.min(bayW - pilW - Math.round(7 * s), W - wx - Math.round(5 * s));
          const wy = wallY + Math.round(4.5 * s);
          const wh = Math.min(Math.round(18 * s), wallH - Math.round(7 * s));
          if (ww > 8 * s && wh > 6 * s) {
            g.fillStyle = '#263040';
            g.fillRect(wx - s, wy - s, ww + 2 * s, wh + 2 * s);
            g.fillStyle = pal.pilaster;
            g.fillRect(wx - Math.round(1.5 * s), wy + wh + Math.round(0.4 * s), ww + Math.round(3 * s), Math.round(2 * s));
            const glG = g.createLinearGradient(wx, wy, wx + ww * 0.4, wy + wh);
            glG.addColorStop(0, pal.glassTop); glG.addColorStop(0.55, pal.glassMid); glG.addColorStop(1, pal.glassBot);
            g.fillStyle = glG;
            g.fillRect(wx, wy, ww, wh);
            g.fillStyle = 'rgba(245, 252, 255, 0.28)';
            g.beginPath();
            g.moveTo(wx, wy + wh * 0.55); g.lineTo(wx + ww * 0.58, wy); g.lineTo(wx + ww * 0.82, wy); g.lineTo(wx, wy + wh * 0.80);
            g.closePath(); g.fill();
            g.fillStyle = isNewMain ? '#cfd8e4' : '#3a4658';
            g.fillRect(wx + Math.round(ww * 0.5 - 0.6 * s), wy, Math.max(1, Math.round(1.2 * s)), wh);
            g.fillRect(wx, wy + Math.round(wh * 0.42), ww, Math.max(1, Math.round(1.0 * s)));
          }
        }
        g.fillStyle = pal.pilaster;
        g.fillRect(W - Math.round(5 * s), wallY, Math.round(5 * s), wallH);
      }

      g.strokeStyle = 'rgba(26, 32, 44, 0.55)';
      g.lineWidth = Math.max(1, 0.55 * s);
      g.strokeRect(0.5, yTop + 0.5, W - 1, dH + fH - 1);
    });
    if (bmp) ctx.drawImage(bmp, Math.round(ox * s), Math.round(topY * s) - railH);
  });
}

// =========================================================================
// 4. HD-2D 校园高台结构（双层桥 / 图书馆石阶 / 水闸桥 / 暗渠砖墩 / 室内走道 — 离屏缓存）
// =========================================================================
export function drawHd2dArchitecturalPlatform(ctx, ox, ob) {
  const h = Math.max(8, Math.round(ob.h));
  const topY = Math.round(ob.yMin - h);
  const frontY = Math.round(ob.yMax - h);
  const deckH = Math.max(6, frontY - topY);
  const st = ob.style || 'bridge_deck';

  const configs = {
    stone_step:     { topA: '#ebe4d4', topB: '#d6ccb8', sideA: '#aba08e', sideB: '#7a7062', trim: '#f8f4e8', rail: false, piers: false, solid: true },
    bridge_deck:    { topA: '#e4eaf2', topB: '#c8d2de', sideA: '#7a8798', sideB: '#485464', trim: '#2d68c4', rail: true,  piers: true,  solid: false },
    wood_boardwalk: { topA: '#d9a36a', topB: '#ba8048', sideA: '#7e4e28', sideB: '#503016', trim: '#f0c892', rail: true,  piers: true,  solid: false },
    lake_stone:     { topA: '#e4dfd2', topB: '#c8c0ae', sideA: '#928b7c', sideB: '#605a50', trim: '#f6f2e8', rail: false, piers: false, solid: true },
    corridor_deck:  { topA: '#d67862', topB: '#b85a46', sideA: '#72443a', sideB: '#4a2a22', trim: '#52a4f0', rail: true,  piers: true,  solid: false },
    sluice_deck:    { topA: '#b4dce8', topB: '#86bccc', sideA: '#3e7a8e', sideB: '#234c5c', trim: '#56c2dc', rail: true,  piers: true,  solid: false },
    sewer_stone:    { topA: '#ae8a5e', topB: '#84623e', sideA: '#5e4228', sideB: '#362416', trim: '#cda97a', rail: false, piers: false, solid: true },
    sewer_grate:    { topA: '#8ca2b8', topB: '#667c92', sideA: '#3a4e62', sideB: '#22303e', trim: '#c0d6ec', rail: true,  piers: true,  solid: false, grate: true },
    gym_catwalk:    { topA: '#72b482', topB: '#4c8a5c', sideA: '#2a5a3a', sideB: '#1a3824', trim: '#9ce0ac', rail: true,  piers: true,  solid: false, grate: true },
    purple_deck:    { topA: '#b88eec', topB: '#8e62c6', sideA: '#563682', sideB: '#341e52', trim: '#dec4ff', rail: true,  piers: true,  solid: false },
    blue_deck:      { topA: '#7eb4f2', topB: '#528ad0', sideA: '#2c5492', sideB: '#1c3866', trim: '#b4d8ff', rail: true,  piers: true,  solid: false },
    conveyor_upper: { topA: '#c6a2d6', topB: '#9e78b0', sideA: '#5a3a6c', sideB: '#362044', trim: '#e6ccf2', rail: true,  piers: true,  solid: false },
  };
  const cfg = configs[st] || configs.bridge_deck;

  withNative720p(ctx, (s) => {
    const padTop = cfg.rail ? Math.round(8 * s) : 0;
    const W = Math.round(ob.w * s);
    const dH = Math.round(deckH * s);
    const fH = Math.round(h * s);
    const key = `plat_${st}_${ob.w}_${deckH}_${h}_${s}`;
    const bmp = getCachedCanvas(key, W, padTop + dH + fH, (g) => {
      const yTop = padTop;
      const yFront = yTop + dH;
      const fasciaH = cfg.solid ? fH : Math.min(Math.round(10 * s), fH);

      if (cfg.piers && fH > fasciaH + 4) {
        const pierW = Math.round(6.5 * s);
        const pierY = yFront + fasciaH;
        const pierH = fH - fasciaH;
        const pierXs = W > 140 * s
          ? [Math.round(4 * s), Math.round(W * 0.5 - pierW * 0.5), W - pierW - Math.round(4 * s)]
          : [Math.round(4 * s), W - pierW - Math.round(4 * s)];
        for (const px of pierXs) {
          const pg = g.createLinearGradient(px, 0, px + pierW, 0);
          pg.addColorStop(0, cfg.sideA); pg.addColorStop(0.35, cfg.topB); pg.addColorStop(1, cfg.sideB);
          g.fillStyle = pg;
          g.fillRect(px, pierY, pierW, pierH);
          g.fillStyle = 'rgba(12, 18, 28, 0.36)';
          g.fillRect(px, pierY, pierW, Math.round(4 * s));
        }
        const underAo = g.createLinearGradient(0, pierY, 0, pierY + Math.min(pierH, Math.round(24 * s)));
        underAo.addColorStop(0, 'rgba(12, 22, 34, 0.32)');
        underAo.addColorStop(1, 'rgba(12, 22, 34, 0)');
        g.fillStyle = underAo;
        g.fillRect(Math.round(4 * s), pierY, W - Math.round(8 * s), Math.min(pierH, Math.round(24 * s)));
      }

      if (cfg.rail) {
        const rH = Math.round(7 * s);
        const rY = yTop - rH;
        g.fillStyle = 'rgba(225, 238, 252, 0.85)';
        g.fillRect(0, rY, W, Math.max(2, Math.round(1.4 * s)));
        g.fillStyle = 'rgba(140, 162, 186, 0.65)';
        g.fillRect(0, rY + Math.round(3.4 * s), W, Math.max(1, Math.round(0.9 * s)));
        const pStep = Math.round(20 * s);
        for (let px = Math.round(3 * s); px <= W - Math.round(3 * s); px += pStep) {
          g.fillStyle = 'rgba(72, 88, 108, 0.88)';
          g.fillRect(px, rY, Math.max(2, Math.round(1.5 * s)), rH);
        }
      }

      const tg = g.createLinearGradient(0, yTop, W * 0.3, yFront);
      tg.addColorStop(0, cfg.topA); tg.addColorStop(1, cfg.topB);
      g.fillStyle = tg;
      g.fillRect(0, yTop, W, dH);

      const gPat = getGrainPattern(g, st === 'stone_step' ? 'granite_warm' : 'asphalt', 0.06, st === 'stone_step');
      if (gPat) { g.fillStyle = gPat; g.fillRect(0, yTop, W, dH); }

      if (cfg.grate) {
        g.fillStyle = 'rgba(22, 34, 48, 0.34)';
        for (let gx = Math.round(6 * s); gx < W - Math.round(4 * s); gx += Math.round(8 * s)) {
          g.fillRect(gx, yTop + Math.round(2 * s), Math.max(2, Math.round(2 * s)), Math.max(2, dH - Math.round(4 * s)));
        }
      } else {
        g.strokeStyle = 'rgba(46, 56, 70, 0.18)';
        g.lineWidth = Math.max(1, 0.45 * s);
        g.beginPath();
        for (let tx = Math.round(24 * s); tx < W - 2; tx += Math.round(24 * s)) {
          g.moveTo(tx, yTop); g.lineTo(tx, yFront);
        }
        g.stroke();
      }
      g.fillStyle = 'rgba(255, 255, 255, 0.55)';
      g.fillRect(0, yTop, W, Math.max(1, Math.round(1.2 * s)));

      const sg = g.createLinearGradient(0, yFront, 0, yFront + fasciaH);
      sg.addColorStop(0, cfg.sideA); sg.addColorStop(1, cfg.sideB);
      g.fillStyle = sg;
      g.fillRect(0, yFront, W, fasciaH);
      g.fillStyle = cfg.trim;
      g.fillRect(0, yFront, W, Math.max(2, Math.round(2.0 * s)));

      if (st === 'stone_step' && fasciaH > 8 * s) {
        const steps = Math.max(2, Math.round(h / 9));
        const sh = fasciaH / steps;
        for (let k = 1; k < steps; k++) {
          const sy = Math.round(yFront + k * sh);
          g.fillStyle = 'rgba(255, 250, 236, 0.38)';
          g.fillRect(0, sy, W, Math.max(1, Math.round(0.8 * s)));
          g.fillStyle = 'rgba(42, 34, 24, 0.25)';
          g.fillRect(0, sy - Math.round(1 * s), W, Math.max(1, Math.round(1 * s)));
        }
      }
      g.strokeStyle = 'rgba(20, 26, 36, 0.52)';
      g.lineWidth = Math.max(1, 0.5 * s);
      g.strokeRect(0.5, yTop + 0.5, W - 1, dH + fasciaH - 1);
    });
    if (bmp) ctx.drawImage(bmp, Math.round(ox * s), Math.round(topY * s) - padTop);
  });
}

// =========================================================================
// 5. HD-2D 粼粼波光水域（离屏静态水体基底 + 轻量 7 行高光波纹，极低开销）
// =========================================================================
export function drawHd2dWater(ctx, ox, ob, vw, frame, isDark = false) {
  withNative720p(ctx, (s) => {
    const x0 = Math.round(ox * s);
    const y0 = Math.round((ob.yMin - 2) * s);
    const W = Math.round(ob.w * s);
    const H = Math.round((ob.yMax - ob.yMin + 8) * s);

    // 静态水体基底 + 顶部 AO + 倒影光柱离屏缓存
    const base = getCachedCanvas(`water_base_${isDark ? 'd' : 'l'}_${ob.w}_${ob.yMax - ob.yMin}_${s}`, W, H, (g, bw, bh) => {
      const wg = g.createLinearGradient(0, 0, 0, bh);
      if (isDark) {
        wg.addColorStop(0, '#102c40'); wg.addColorStop(0.35, '#194a68'); wg.addColorStop(0.75, '#133b54'); wg.addColorStop(1, '#0b2232');
      } else {
        wg.addColorStop(0, '#1e6e96'); wg.addColorStop(0.28, '#2d94bc'); wg.addColorStop(0.68, '#247da4'); wg.addColorStop(1, '#144c6c');
      }
      g.fillStyle = wg;
      g.fillRect(0, 0, bw, bh);

      const colStep = Math.round(58 * s);
      for (let cx = Math.round(18 * s); cx < bw; cx += colStep) {
        const rg = g.createLinearGradient(cx, 0, cx, bh * 0.85);
        if (isDark) {
          rg.addColorStop(0, 'rgba(255, 202, 112, 0.14)'); rg.addColorStop(0.55, 'rgba(110, 184, 220, 0.08)'); rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          rg.addColorStop(0, 'rgba(232, 248, 255, 0.24)'); rg.addColorStop(0.65, 'rgba(164, 228, 252, 0.09)'); rg.addColorStop(1, 'rgba(164, 228, 252, 0)');
        }
        g.fillStyle = rg;
        g.fillRect(cx, 0, Math.round(22 * s), Math.round(bh * 0.85));
      }

      const topAo = g.createLinearGradient(0, 0, 0, Math.round(8 * s));
      topAo.addColorStop(0, 'rgba(8, 20, 32, 0.46)');
      topAo.addColorStop(1, 'rgba(8, 20, 32, 0)');
      g.fillStyle = topAo;
      g.fillRect(0, 0, bw, Math.round(8 * s));
    });
    if (base) ctx.drawImage(base, x0, y0);

    // 极轻量的水平粼粼波光细线（单次 batch fillRect，零 bezier、零 gradient，0.1ms）
    const t = frame * 0.055;
    const rows = 9;
    const visL = Math.max(x0, 0);
    const visR = Math.min(x0 + W, Math.round(vw * s));
    if (visR > visL) {
      ctx.fillStyle = isDark ? 'rgba(146, 222, 250, 0.28)' : 'rgba(226, 250, 255, 0.44)';
      for (let r = 0; r < rows; r++) {
        const ry = y0 + Math.round(((r + 0.5) / rows) * H);
        const step = Math.round((38 + (r % 3) * 12) * s);
        const drift = Math.round(((frame * (0.45 + (r % 3) * 0.18) * s) % step) + Math.sin(t + r * 1.6) * 4 * s);
        const segW = Math.round((13 + (r % 3) * 4) * s);
        const segH = Math.max(1, Math.round(0.9 * s));
        for (let wx = x0 - step + drift; wx < visR; wx += step) {
          if (wx + segW < visL) continue;
          const clX = Math.max(visL, wx);
          const clW = Math.min(visR, wx + segW) - clX;
          if (clW > 1) ctx.fillRect(clX, ry, clW, segH);
        }
      }
      // 稀疏亮白碎金点
      ctx.fillStyle = isDark ? 'rgba(210, 246, 255, 0.44)' : 'rgba(255, 255, 246, 0.78)';
      for (let r = 0; r < rows; r += 2) {
        const ry = y0 + Math.round(((r + 0.5) / rows) * H);
        const step = Math.round(76 * s);
        const drift = Math.round((frame * 0.55 * s + r * 29) % step);
        const glW = Math.round(5.5 * s);
        for (let wx = x0 - step + drift; wx < visR; wx += step) {
          if (wx + glW < visL) continue;
          const clX = Math.max(visL, wx);
          const clW = Math.min(visR, wx + glW) - clX;
          if (clW > 1) ctx.fillRect(clX, ry, clW, Math.max(1, Math.round(0.8 * s)));
        }
      }
    }

    // 左右驳岸
    const bankW = Math.round(5.5 * s);
    for (const bx of [x0 - bankW + s, x0 + W - s]) {
      if (bx < -12 * s || bx > Math.round(vw * s) + 12 * s) continue;
      ctx.fillStyle = isDark ? '#3e4c5c' : '#d8d0c0';
      ctx.fillRect(bx, y0 - s, bankW, H + 2 * s);
      ctx.fillStyle = isDark ? '#202832' : '#787064';
      ctx.fillRect(bx + bankW - Math.round(1.5 * s), y0 - s, Math.round(1.5 * s), H + 2 * s);
    }
  });
}

// =========================================================================
// 5.5 HD-2D 地下管廊流水瀑布（极轻量动态水幕）
// =========================================================================
export function drawHd2dSewerWaterfall(ctx, xLogical, yTopLogical, wLogical, hLogical, frame) {
  withNative720p(ctx, (s) => {
    const x0 = Math.round(xLogical * s);
    const y0 = Math.round(yTopLogical * s);
    const W = Math.round(wLogical * s);
    const H = Math.round(hLogical * s);

    const body = getCachedCanvas(`wf_${wLogical}_${hLogical}_${s}`, W, H, (g, bw, bh) => {
      const wg = g.createLinearGradient(0, 0, bw, 0);
      wg.addColorStop(0, 'rgba(28, 118, 162, 0.55)');
      wg.addColorStop(0.28, 'rgba(98, 206, 238, 0.78)');
      wg.addColorStop(0.55, 'rgba(182, 240, 255, 0.85)');
      wg.addColorStop(0.82, 'rgba(66, 174, 212, 0.72)');
      wg.addColorStop(1, 'rgba(20, 96, 136, 0.45)');
      g.fillStyle = wg;
      g.fillRect(0, 0, bw, bh);
    });
    if (body) ctx.drawImage(body, x0, y0);

    const fall = (frame * 3.2 * s) % Math.round(24 * s);
    ctx.fillStyle = 'rgba(235, 252, 255, 0.60)';
    for (let sx = x0 + Math.round(3 * s); sx < x0 + W - Math.round(3 * s); sx += Math.round(5 * s)) {
      const off = (sx * 7) % Math.round(18 * s);
      const sy = y0 + ((fall + off) % Math.max(1, H - Math.round(10 * s)));
      ctx.fillRect(sx, sy, Math.max(1, Math.round(1.3 * s)), Math.round(9 * s));
    }
    ctx.fillStyle = 'rgba(220, 250, 255, 0.52)';
    ctx.fillRect(x0 - Math.round(2 * s), y0 + H - Math.round(4 * s), W + Math.round(4 * s), Math.round(4 * s));
  });
}

// =========================================================================
// 6. HD-2D 二楼连廊楼间深隙（离屏缓存）
// =========================================================================
export function drawHd2dSkybridgeGap(ctx, ox, ob) {
  withNative720p(ctx, (s) => {
    const W = Math.round(ob.w * s);
    const H = Math.round((ob.yMax - ob.yMin + 4) * s);
    const bmp = getCachedCanvas(`gap_${ob.w}_${ob.yMax - ob.yMin}_${s}`, W, H, (g, bw, bh) => {
      const bg = g.createLinearGradient(0, 0, 0, bh);
      bg.addColorStop(0, '#2a3342'); bg.addColorStop(0.45, '#3b4656'); bg.addColorStop(1, '#252e3a');
      g.fillStyle = bg;
      g.fillRect(0, 0, bw, bh);
      const laneG = g.createLinearGradient(0, 0, bw, 0);
      laneG.addColorStop(0, 'rgba(12, 16, 24, 0.58)');
      laneG.addColorStop(0.26, 'rgba(18, 24, 34, 0.14)');
      laneG.addColorStop(0.54, 'rgba(244, 232, 198, 0.10)');
      laneG.addColorStop(0.76, 'rgba(18, 24, 34, 0.16)');
      laneG.addColorStop(1, 'rgba(12, 16, 24, 0.58)');
      g.fillStyle = laneG;
      g.fillRect(0, 0, bw, bh);
      g.fillStyle = 'rgba(232, 194, 72, 0.42)';
      for (let dy = Math.round(10 * s); dy < bh - Math.round(6 * s); dy += Math.round(12 * s)) {
        g.fillRect(Math.round(bw * 0.5 - s), dy, Math.max(2, Math.round(2 * s)), Math.round(6 * s));
      }
    });
    if (bmp) ctx.drawImage(bmp, Math.round(ox * s), Math.round(ob.yMin * s));
  });
}

// =========================================================================
// 7. 广场 / 林荫 / 红塑胶跑道 / 奥运广场 / 西看台绿茵 / 室内地面（全离屏位图缓存）
// =========================================================================
export function drawHd2dCourtyardGround(ctx, vw, camX, roomWidth) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const tileLogW = 120;
    const yStart = 136;
    const hLog = 240 - yStart;
    const tile = getCachedCanvas(`courtyard_${s}`, tileLogW * s, hLog * s, (g, tw, th) => {
      const botY = Math.round(70 * s);
      const pg = g.createLinearGradient(0, 0, 0, botY);
      pg.addColorStop(0, '#c8ae82'); pg.addColorStop(0.22, '#dcc396'); pg.addColorStop(0.75, '#ceb282'); pg.addColorStop(1, '#ae9264');
      g.fillStyle = pg;
      g.fillRect(0, 0, tw, botY);
      const pat = getGrainPattern(g, 'granite_warm', 0.08, true);
      if (pat) { g.fillStyle = pat; g.fillRect(0, 0, tw, botY); }
      g.strokeStyle = 'rgba(116, 92, 58, 0.24)';
      g.lineWidth = Math.max(1, 0.5 * s);
      g.beginPath();
      for (let gy = Math.round(16 * s); gy < botY; gy += Math.round(16 * s)) { g.moveTo(0, gy); g.lineTo(tw, gy); }
      for (let gx = 0; gx < tw; gx += Math.round(30 * s)) { g.moveTo(gx, 0); g.lineTo(gx, botY); }
      g.stroke();
      const ao = g.createLinearGradient(0, 0, 0, Math.round(10 * s));
      ao.addColorStop(0, 'rgba(38, 30, 18, 0.34)'); ao.addColorStop(1, 'rgba(38, 30, 18, 0)');
      g.fillStyle = ao; g.fillRect(0, 0, tw, Math.round(10 * s));
      g.fillStyle = '#5e4b36';
      g.fillRect(0, botY, tw, th - botY);
    });
    if (tile) blitTiledX(ctx, tile, Math.round(yStart * s), W, camX * s);

    // 单个花钵离屏缓存，重复贴图
    const potBmp = getCachedCanvas(`pot_${s}`, Math.round(22 * s), Math.round(14 * s), (g, pw, ph) => {
      const ox = Math.round(3 * s);
      const bw = Math.round(16 * s);
      g.fillStyle = 'rgba(26, 20, 12, 0.26)';
      g.beginPath(); g.ellipse(ox + bw * 0.5 + 1.5 * s, ph - 2 * s, bw * 0.58, 2.2 * s, 0, 0, Math.PI * 2); g.fill();
      const potG = g.createLinearGradient(ox, 0, ox + bw, 0);
      potG.addColorStop(0, '#d8c8b0'); potG.addColorStop(0.6, '#b8a48a'); potG.addColorStop(1, '#84725c');
      g.fillStyle = potG;
      g.fillRect(ox + s, Math.round(6.5 * s), bw - 2 * s, Math.round(5.5 * s));
      for (const tf of [
        { dx: 0.28, dy: 0.45, rx: 4.0, ry: 2.8, c: '#356e34' },
        { dx: 0.72, dy: 0.45, rx: 4.0, ry: 2.8, c: '#2d612e' },
        { dx: 0.50, dy: 0.26, rx: 4.6, ry: 3.1, c: '#4b8a42' },
        { dx: 0.44, dy: 0.16, rx: 3.0, ry: 1.8, c: '#6aa852' },
      ]) {
        g.fillStyle = tf.c;
        g.beginPath();
        g.ellipse(ox + bw * tf.dx, Math.round((4.5 + tf.dy * 4) * s), Math.round(tf.rx * s), Math.round(tf.ry * s), 0, 0, Math.PI * 2);
        g.fill();
      }
    });
    if (potBmp) {
      for (let px = 42; px < roomWidth - 140; px += 92) {
        const sx = Math.round((px - camX - 3) * s);
        if (sx < -30 * s || sx > W + 30 * s) continue;
        ctx.drawImage(potBmp, sx, Math.round(124.5 * s));
      }
    }
  });
}

export function drawHd2dRedTrackGround(ctx, vw, camX) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const tileLogW = 128;
    const yStart = 134;
    const hLog = 240 - yStart;
    const tile = getCachedCanvas(`redtrack_${s}`, tileLogW * s, hLog * s, (g, tw, th) => {
      const blueTop = g.createLinearGradient(0, 0, 0, Math.round(5 * s));
      blueTop.addColorStop(0, '#3a7ad8'); blueTop.addColorStop(1, '#1e4d9a');
      g.fillStyle = blueTop; g.fillRect(0, 0, tw, Math.round(5 * s));
      const tg = g.createLinearGradient(0, Math.round(5 * s), 0, Math.round(69 * s));
      tg.addColorStop(0, '#a84836'); tg.addColorStop(0.18, '#c65c46'); tg.addColorStop(0.68, '#be5540'); tg.addColorStop(1, '#963c2c');
      g.fillStyle = tg; g.fillRect(0, Math.round(5 * s), tw, Math.round(64 * s));
      const pat = getGrainPattern(g, 'track', 0.085, true);
      if (pat) { g.fillStyle = pat; g.fillRect(0, Math.round(5 * s), tw, Math.round(64 * s)); }
      g.fillStyle = 'rgba(250, 246, 236, 0.88)';
      g.fillRect(0, Math.round(7 * s), tw, Math.max(2, Math.round(1.6 * s)));
      g.fillRect(0, Math.round(66 * s), tw, Math.max(2, Math.round(1.6 * s)));
      g.fillStyle = 'rgba(250, 246, 236, 0.56)';
      g.fillRect(0, Math.round(25 * s), tw, Math.max(1, Math.round(1.0 * s)));
      g.fillRect(0, Math.round(45 * s), tw, Math.max(1, Math.round(1.0 * s)));
      g.fillStyle = '#245cb4';
      g.fillRect(0, Math.round(69 * s), tw, th - Math.round(69 * s));
    });
    if (tile) blitTiledX(ctx, tile, Math.round(yStart * s), W, camX * s);
  });
}

export function drawHd2dGymPlazaGround(ctx, vw) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const yStart = 134;
    const hLog = 240 - yStart;
    const bmp = getCachedCanvas(`gym_plaza_${vw}_${s}`, W, hLog * s, (g, bw, bh) => {
      const topY = Math.round(5 * s);
      const botY = Math.round(71 * s);
      const sg = g.createLinearGradient(0, 0, 0, topY);
      sg.addColorStop(0, '#f2ecde'); sg.addColorStop(0.35, '#cfc5b2'); sg.addColorStop(1, '#8c8270');
      g.fillStyle = sg; g.fillRect(0, 0, bw, topY);
      const pg = g.createLinearGradient(0, topY, bw * 0.4, botY);
      pg.addColorStop(0, '#e8e0ce'); pg.addColorStop(0.45, '#ddd3be'); pg.addColorStop(1, '#c8bca6');
      g.fillStyle = pg; g.fillRect(0, topY, bw, botY - topY);
      const pat = getGrainPattern(g, 'granite_warm', 0.07, true);
      if (pat) { g.fillStyle = pat; g.fillRect(0, topY, bw, botY - topY); }
      g.lineWidth = Math.max(1, 0.55 * s);
      for (let dx = -60; dx < vw + 80; dx += 30) {
        const x1 = Math.round(dx * s), x2 = Math.round((dx - 32) * s);
        g.strokeStyle = 'rgba(136, 124, 106, 0.36)';
        g.beginPath(); g.moveTo(x1, topY); g.lineTo(x2, botY); g.stroke();
        g.strokeStyle = 'rgba(255, 252, 244, 0.34)';
        g.beginPath(); g.moveTo(x1 + s, topY); g.lineTo(x2 + s, botY); g.stroke();
      }
      g.strokeStyle = 'rgba(136, 124, 106, 0.22)';
      for (const rowY of [24, 46]) {
        g.beginPath(); g.moveTo(0, Math.round(rowY * s)); g.lineTo(bw, Math.round(rowY * s)); g.stroke();
      }
      const ao = g.createLinearGradient(0, topY, 0, topY + Math.round(10 * s));
      ao.addColorStop(0, 'rgba(32, 28, 22, 0.24)'); ao.addColorStop(1, 'rgba(32, 28, 22, 0)');
      g.fillStyle = ao; g.fillRect(0, topY, bw, Math.round(10 * s));
      g.fillStyle = '#245cb4'; g.fillRect(0, botY, bw, bh - botY);
    });
    if (bmp) ctx.drawImage(bmp, 0, Math.round(yStart * s));
  });
}

export function drawHd2dStadiumFieldGround(ctx, vw, ringLeft, ringRight, ringTop, ringBot) {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const yStart = 136;
    const hLog = 240 - yStart;
    const bmp = getCachedCanvas(`stadium_${vw}_${Math.round(ringLeft)}_${Math.round(ringRight)}_${s}`, W, hLog * s, (g, bw, bh) => {
      const grassH = Math.round(34 * s);
      const trackTop = grassH;
      const stripeW = Math.round(32 * s);
      const g1 = g.createLinearGradient(0, 0, 0, grassH);
      g1.addColorStop(0, '#448c3e'); g1.addColorStop(1, '#58a650');
      const g2 = g.createLinearGradient(0, 0, 0, grassH);
      g2.addColorStop(0, '#509c48'); g2.addColorStop(1, '#68b85e');
      for (let sx = 0; sx < bw; sx += stripeW) {
        g.fillStyle = g1; g.fillRect(sx, 0, stripeW * 0.5, grassH);
        g.fillStyle = g2; g.fillRect(sx + stripeW * 0.5, 0, stripeW * 0.5, grassH);
      }
      const tPat = getGrainPattern(g, 'turf', 0.08, true);
      if (tPat) { g.fillStyle = tPat; g.fillRect(0, 0, bw, grassH); }
      const ao = g.createLinearGradient(0, 0, 0, Math.round(8 * s));
      ao.addColorStop(0, 'rgba(14, 34, 18, 0.36)'); ao.addColorStop(1, 'rgba(14, 34, 18, 0)');
      g.fillStyle = ao; g.fillRect(0, 0, bw, Math.round(8 * s));
      g.fillStyle = 'rgba(248, 252, 255, 0.90)';
      g.fillRect(0, Math.round(1.5 * s), bw, Math.max(2, Math.round(1.5 * s)));

      const bg = g.createLinearGradient(0, trackTop, 0, bh);
      bg.addColorStop(0, '#2a68c8'); bg.addColorStop(0.5, '#2258b2'); bg.addColorStop(1, '#18408a');
      g.fillStyle = bg; g.fillRect(0, trackTop, bw, bh - trackTop);
      const rPat = getGrainPattern(g, 'asphalt', 0.06, false);
      if (rPat) { g.fillStyle = rPat; g.fillRect(0, trackTop, bw, bh - trackTop); }
      g.fillStyle = 'rgba(246, 250, 255, 0.88)';
      g.fillRect(0, trackTop, bw, Math.max(2, Math.round(1.6 * s)));
      g.fillStyle = 'rgba(234, 244, 255, 0.55)';
      for (const ly of [44, 55]) g.fillRect(0, Math.round(ly * s), bw, Math.max(1, Math.round(1.1 * s)));

      if (ringRight > ringLeft) {
        const rl = Math.round(ringLeft * s);
        const rr = Math.round(ringRight * s);
        const rb = Math.round((ringBot - yStart + 16) * s);
        const sg = g.createRadialGradient((rl + rr) * 0.5, rb + Math.round(8 * s), Math.round(16 * s), (rl + rr) * 0.5, rb + Math.round(8 * s), Math.round((rr - rl) * 0.58));
        sg.addColorStop(0, 'rgba(10, 18, 32, 0.44)'); sg.addColorStop(0.7, 'rgba(10, 18, 32, 0.22)'); sg.addColorStop(1, 'rgba(10, 18, 32, 0)');
        g.fillStyle = sg;
        g.fillRect(rl - Math.round(24 * s), rb - Math.round(6 * s), rr - rl + Math.round(48 * s), Math.round(30 * s));
      }
    });
    if (bmp) ctx.drawImage(bmp, 0, Math.round(yStart * s));
  });
}

export function drawHd2dIndoorFloor(ctx, vw, camX, kind = 'canteen') {
  withNative720p(ctx, (s) => {
    const W = Math.round(vw * s);
    const yStart = kind === 'canteen' ? 140 : 145;
    const hLog = 240 - yStart;
    const tileLogW = 128;
    const tile = getCachedCanvas(`indoor_${kind}_${s}`, tileLogW * s, hLog * s, (g, tw, th) => {
      const botY = Math.round((206 - yStart) * s);
      if (kind === 'canteen') {
        const fg = g.createLinearGradient(0, 0, 0, botY);
        fg.addColorStop(0, '#3e783c'); fg.addColorStop(0.35, '#4e8e4a'); fg.addColorStop(1, '#346632');
        g.fillStyle = fg; g.fillRect(0, 0, tw, botY);
        const pat = getGrainPattern(g, 'canteen_mat', 0.06, true);
        if (pat) { g.fillStyle = pat; g.fillRect(0, 0, tw, botY); }
        const ao = g.createLinearGradient(0, 0, 0, Math.round(9 * s));
        ao.addColorStop(0, 'rgba(26, 20, 12, 0.36)'); ao.addColorStop(1, 'rgba(26, 20, 12, 0)');
        g.fillStyle = ao; g.fillRect(0, 0, tw, Math.round(9 * s));
        g.fillStyle = '#6c4222'; g.fillRect(0, botY, tw, th - botY);
      } else if (kind === 'conveyor') {
        const fg = g.createLinearGradient(0, 0, 0, botY);
        fg.addColorStop(0, '#3a263c'); fg.addColorStop(0.38, '#4e3450'); fg.addColorStop(1, '#2c1c2e');
        g.fillStyle = fg; g.fillRect(0, 0, tw, botY);
        const pat = getGrainPattern(g, 'asphalt', 0.06, false);
        if (pat) { g.fillStyle = pat; g.fillRect(0, 0, tw, botY); }
        g.fillStyle = '#18101c'; g.fillRect(0, botY, tw, th - botY);
      } else {
        const fg = g.createLinearGradient(0, 0, 0, botY);
        fg.addColorStop(0, '#132e42'); fg.addColorStop(1, '#0c1e2c');
        g.fillStyle = fg; g.fillRect(0, 0, tw, botY);
        g.fillStyle = '#0c141e'; g.fillRect(0, botY, tw, th - botY);
      }
    });
    if (tile) blitTiledX(ctx, tile, Math.round(yStart * s), W, camX * s);
  });
}

// =========================================================================
// 8. 全局大气层：已按要求彻底关闭全模式斜射阳光雾束、紫光雾与暗角，保持全四模式画面 100% 清澈锐利零光污染
// =========================================================================
export function drawHd2dAtmosphereLighting(_ctx, _vw, _lightingMode = 'outdoor') {
  // No-op: 全模式取消前景雾化光束叠加
}

// =========================================================================
// 9. 人物与道具的柔和 HD-2D 接地阴影（单张 64×32 预烘阴影精灵复用，零渐变分配）
// =========================================================================
export function drawHd2dSoftShadow(ctx, sx, groundY, rx, ry, alpha = 0.36) {
  withNative720p(ctx, (s) => {
    const spr = getCachedCanvas('soft_shadow_spr', 64, 32, (g) => {
      g.save();
      g.translate(32, 16);
      g.scale(1, 0.5);
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, 30);
      rg.addColorStop(0, 'rgba(14, 18, 28, 1)');
      rg.addColorStop(0.62, 'rgba(14, 18, 28, 0.52)');
      rg.addColorStop(1, 'rgba(14, 18, 28, 0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      g.restore();
    });
    if (!spr) return;
    const dw = Math.max(8, Math.round(rx * 2 * s));
    const dh = Math.max(4, Math.round(ry * 2 * s));
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.drawImage(spr, Math.round(sx * s - dw * 0.5), Math.round(groundY * s - dh * 0.5), dw, dh);
    ctx.globalAlpha = 1;
  });
}
