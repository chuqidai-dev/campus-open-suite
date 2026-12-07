/**
 * 第 1 道标准视觉产物生成器：平面图底图语义区块网格评估图（ASSET_READINESS_GRID.svg + .png）
 *
 * 零第三方依赖纯 Node.js：
 *   - 自动读取用户平面图 / 卫星图作为底图并内嵌为 Data URI（完全自包含，任意浏览器/工具均可直开）；
 *   - 拒绝等大棋盘格：按每个语义区块的真实多边形 / 圆形 / 沿线走廊绘制自适应子网格：
 *       * 建筑区块：内圈实色边条 = 建筑本体逐立面/分段得分；外圈半透明色带 = 对应侧周边道路绿化得分；
 *                   灰虚线 = 不可见/贴邻豁免面；★ = 主视角 P0 缺口；内环 = 合院/内凹庭院；
 *       * 曲面地标：4/6/8 方位内外双层辐射扇环 + 壳体/屋顶标识；
 *       * 线性河道/主干道：沿线分段彩色走廊带 + 桥梁/路口节点菱形；
 *       * 公园/湿地/开放区：有机多边形填充 + 功能子片区或 5 维环境微指示条；
 *   - 右侧附全校准备度仪表盘、图例与 P0/P1 精准补采行动清单；
 *   - 若本机存在 Chrome/Edge，自动无头栅格化输出高清 ASSET_READINESS_GRID.png。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const COLORS = {
  green:  { stroke: '#22c55e', fill: 'rgba(34,197,94,0.28)',  halo: 'rgba(34,197,94,0.52)',  badge: '#16a34a', text: '#dcfce7' },
  yellow: { stroke: '#f59e0b', fill: 'rgba(245,158,11,0.26)', halo: 'rgba(245,158,11,0.50)', badge: '#d97706', text: '#fef3c7' },
  red:    { stroke: '#ef4444', fill: 'rgba(239,68,68,0.28)',  halo: 'rgba(239,68,68,0.55)',  badge: '#dc2626', text: '#fee2e2' },
  exempt: { stroke: '#94a3b8', fill: 'rgba(148,163,184,0.14)',halo: 'rgba(148,163,184,0.22)',badge: '#475569', text: '#e2e8f0' },
  na:     { stroke: '#64748b', fill: 'rgba(100,116,139,0.20)',halo: 'rgba(100,116,139,0.32)',badge: '#475569', text: '#e2e8f0' },
};

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readImageDimsQuick(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(65536);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (n < 24) return { width: 1000, height: 1000 };
    if (ext === '.png' || (buf[0] === 0x89 && buf[1] === 0x50)) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 9 < n) {
        if (buf[off] !== 0xff) { off++; continue; }
        let m = buf[off + 1];
        while (m === 0xff && off + 2 < n) { off++; m = buf[off + 1]; }
        if (m === 0xd9 || m === 0xda) break;
        const len = buf.readUInt16BE(off + 2);
        if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb)) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
        }
        if (len < 2) break;
        off += 2 + len;
      }
    }
  } catch {}
  return { width: 1000, height: 1000 };
}

function findChromeBinary() {
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
      ]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function imageToDataUri(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png'
    : ext === '.webp' ? 'image/webp'
    : ext === '.bmp' ? 'image/bmp'
    : 'image/jpeg';
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function pickBestBaseMap(manifest, explicitBaseMap) {
  if (explicitBaseMap && fs.existsSync(explicitBaseMap)) return path.resolve(explicitBaseMap);
  const assets = (manifest.assets || []).filter((a) => !['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status) && !a.isVideo);
  const ranked = [...assets]
    .filter((a) => a.type === 'design_plan' || a.type === 'satellite' || a.type === 'aerial')
    .sort((a, b) => {
      const rank = (t) => (t === 'design_plan' ? 0 : t === 'satellite' ? 1 : 2);
      if (rank(a.type) !== rank(b.type)) return rank(a.type) - rank(b.type);
      return (b.width * b.height) - (a.width * a.height);
    });
  if (!ranked.length) return null;
  const abs = path.resolve(manifest.sourceDir, ranked[0].relPath);
  return fs.existsSync(abs) ? abs : null;
}

// 采样折线按比例切分段（用于线性河道/主干道沿线分段走廊）
function slicePolyline(pts, t0, t1) {
  const segLens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(l);
    total += l;
  }
  if (total <= 1e-6) return pts;
  const dStart = t0 * total;
  const dEnd = t1 * total;

  const sampleAt = (dist) => {
    let acc = 0;
    for (let i = 0; i < segLens.length; i++) {
      const l = segLens[i];
      if (acc + l >= dist || i === segLens.length - 1) {
        const f = l > 1e-6 ? Math.max(0, Math.min(1, (dist - acc) / l)) : 0;
        return [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f,
        ];
      }
      acc += l;
    }
    return pts[pts.length - 1];
  };

  const out = [sampleAt(dStart)];
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    acc += segLens[i];
    if (acc > dStart + 1e-5 && acc < dEnd - 1e-5) out.push(pts[i + 1]);
  }
  out.push(sampleAt(dEnd));
  return out;
}

function polarPt(cx, cy, rx, ry, degFromNorth) {
  // 0° = 北(上方 -Y), 90° = 东(+X), 180° = 南(+Y), 270° = 西(-X)
  const rad = ((degFromNorth - 90) * Math.PI) / 180;
  return [cx + Math.cos(rad) * rx, cy + Math.sin(rad) * ry];
}

function describeRingSectorPath(cx, cy, rInX, rInY, rOutX, rOutY, startDeg, endDeg) {
  const p1 = polarPt(cx, cy, rOutX, rOutY, startDeg);
  const p2 = polarPt(cx, cy, rOutX, rOutY, endDeg);
  const p3 = polarPt(cx, cy, rInX, rInY, endDeg);
  const p4 = polarPt(cx, cy, rInX, rInY, startDeg);
  const largeArc = (endDeg - startDeg) > 180 ? 1 : 0;
  return [
    `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`,
    `A ${rOutX.toFixed(1)} ${rOutY.toFixed(1)} 0 ${largeArc} 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`,
    `L ${p3[0].toFixed(1)} ${p3[1].toFixed(1)}`,
    `A ${rInX.toFixed(1)} ${rInY.toFixed(1)} 0 ${largeArc} 0 ${p4[0].toFixed(1)} ${p4[1].toFixed(1)}`,
    'Z',
  ].join(' ');
}

function quadPath(pts) {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ' Z';
}

function edgeStripQuad(a, b, offInner, offOuter, trimPx = 1.5) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 2) return null;
  const tx = dx / len;
  const ty = dy / len;
  // 顺时针多边形（屏幕 Y 向下）：外法向 = (dy/len, -dx/len)
  const nx = dy / len;
  const ny = -dx / len;
  const t = Math.min(trimPx, len * 0.14);
  const ax = a[0] + tx * t;
  const ay = a[1] + ty * t;
  const bx = b[0] - tx * t;
  const by = b[1] - ty * t;
  return [
    [ax + nx * offInner, ay + ny * offInner],
    [bx + nx * offInner, by + ny * offInner],
    [bx + nx * offOuter, by + ny * offOuter],
    [ax + nx * offOuter, ay + ny * offOuter],
  ];
}

function renderZoneOverlay(z, mapRect, labelCollector) {
  const geom = z.geometry;
  if (!geom) return '';
  const toPx = ([u, v]) => [mapRect.x + u * mapRect.w, mapRect.y + v * mapRect.h];
  const out = [];
  const bodySubs = z.subZones?.body || [];
  const envSubs = z.subZones?.surroundings || [];
  const colZ = COLORS[z.status] || COLORS.na;

  // 1) 线性走廊（河道 / 主干道）
  if (geom.kind === 'corridor') {
    const pxPts = geom.points.map(toPx);
    const segSubs = envSubs.filter((s) => s.id.startsWith('env:seg_'));
    const nodeSubs = envSubs.filter((s) => s.id.startsWith('env:node_'));
    const ribbonW = Math.max(16, Math.min(34, geom.widthNorm * mapRect.w));

    const fullD = pxPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    out.push(`<path d="${fullD}" fill="none" stroke="rgba(15,23,42,0.70)" stroke-width="${(ribbonW + 5).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`);

    const count = Math.max(1, segSubs.length);
    for (let i = 0; i < count; i++) {
      const sub = segSubs[i];
      const stCol = COLORS[sub?.status || z.status] || COLORS.na;
      const segPts = slicePolyline(pxPts, i / count, (i + 1) / count);
      const d = segPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
      out.push(`<path d="${d}" fill="none" stroke="${stCol.halo}" stroke-width="${ribbonW.toFixed(1)}" stroke-linecap="butt" stroke-linejoin="round"/>`);
      out.push(`<path d="${d}" fill="none" stroke="${stCol.stroke}" stroke-width="3.5" stroke-dasharray="8,5" stroke-linecap="round" stroke-linejoin="round"/>`);

      const mid = slicePolyline(segPts, 0.5, 0.5)[0];
      if (sub && mid) {
        const lbl = `${sub.short}:${sub.score ?? '免'}`;
        const bw = Math.max(46, lbl.length * 9 + 12);
        out.push(`<rect x="${(mid[0] - bw / 2).toFixed(1)}" y="${(mid[1] - 10).toFixed(1)}" width="${bw}" height="19" rx="4" fill="rgba(15,23,42,0.88)" stroke="${stCol.stroke}" stroke-width="1.3"/>`);
        out.push(`<text x="${mid[0].toFixed(1)}" y="${(mid[1] + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${stCol.text}">${escXml(lbl)}</text>`);
      }
    }

    for (let i = 0; i < nodeSubs.length; i++) {
      const nd = nodeSubs[i];
      const t = (i + 1) / (nodeSubs.length + 1);
      const pos = slicePolyline(pxPts, t, t)[0];
      const stCol = COLORS[nd.status] || COLORS.na;
      out.push(`<polygon points="${pos[0]},${pos[1] - 9} ${pos[0] + 9},${pos[1]} ${pos[0]},${pos[1] + 9} ${pos[0] - 9},${pos[1]}" fill="${stCol.badge}" stroke="#fff" stroke-width="1.5"/>`);
    }

    // 走廊主名称徽章沿实际河道中下方落位（避免落到弯曲河道包围的中心岛上挡住建筑！）
    const anchorPx = slicePolyline(pxPts, 0.45, 0.45)[0];
    labelCollector.push({ cx: anchorPx[0], cy: anchorPx[1] + 32, ax: anchorPx[0], ay: anchorPx[1], z, colZ });
    return out.join('\n');
  }

  // 2) 圆形 / 曲面地标 / 环形连廊
  if (geom.kind === 'circle' || z.archetype === 'curved_landmark') {
    const cx = mapRect.x + geom.center[0] * mapRect.w;
    const cy = mapRect.y + geom.center[1] * mapRect.h;
    const rx = geom.kind === 'circle'
      ? geom.rx * mapRect.w
      : Math.max(28, (geom.bbox[2] - geom.bbox[0]) * mapRect.w * 0.5);
    const ry = geom.kind === 'circle'
      ? geom.ry * mapRect.h
      : Math.max(28, (geom.bbox[3] - geom.bbox[1]) * mapRect.h * 0.5);

    const sectorBody = bodySubs.filter((s) => s.sectorCount);
    const sectorEnv = envSubs.filter((s) => s.sectorCount);
    const nSec = Math.max(4, sectorBody.length || 4);
    const step = 360 / nSec;

    out.push(`<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="rgba(15,23,42,0.42)" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>`);

    for (let i = 0; i < nSec; i++) {
      const a0 = i * step - step * 0.5 + 3;
      const a1 = i * step + step * 0.5 - 3;
      const bSub = sectorBody[i];
      const eSub = sectorEnv[i];
      if (eSub) {
        const ec = COLORS[eSub.status] || COLORS.na;
        const pEnv = describeRingSectorPath(cx, cy, rx + 3, ry + 3, rx + 13, ry + 13, a0, a1);
        const dash = eSub.status === 'exempt' ? ' stroke-dasharray="4,3"' : '';
        out.push(`<path d="${pEnv}" fill="${ec.halo}" stroke="${ec.stroke}" stroke-width="1.2"${dash}/>`);
      }
      if (bSub) {
        const bc = COLORS[bSub.status] || COLORS.na;
        const pBody = describeRingSectorPath(cx, cy, Math.max(8, rx - 9), Math.max(8, ry - 9), rx + 1, ry + 1, a0, a1);
        const dash = bSub.status === 'exempt' ? ' stroke-dasharray="4,3"' : '';
        out.push(`<path d="${pBody}" fill="${bc.stroke}" fill-opacity="0.90" stroke="#0f172a" stroke-width="1"${dash}/>`);
        if (bSub.visibility === 'primary' && bSub.status === 'red') {
          const midPt = polarPt(cx, cy, rx + 18, ry + 18, i * step);
          out.push(`<text x="${midPt[0].toFixed(1)}" y="${(midPt[1] + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="800" fill="#fca5a5">★</text>`);
        }
      }
    }

    const innerB = bodySubs.find((s) => s.id === 'body:courtyard' || s.id === 'body:shell');
    const innerE = envSubs.find((s) => s.id === 'env:courtyard');
    if (innerB) {
      const ic = COLORS[innerB.status] || COLORS.na;
      out.push(`<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${Math.max(10, rx * 0.48).toFixed(1)}" ry="${Math.max(10, ry * 0.48).toFixed(1)}" fill="${innerE ? (COLORS[innerE.status]?.fill || 'none') : 'none'}" stroke="${ic.stroke}" stroke-width="3.2"/>`);
    }

    const roofSub = bodySubs.find((s) => s.id === 'body:roof');
    if (roofSub) {
      const rc = COLORS[roofSub.status] || COLORS.na;
      out.push(`<circle cx="${(cx + rx * 0.62).toFixed(1)}" cy="${(cy - ry * 0.62).toFixed(1)}" r="7.5" fill="${rc.badge}" stroke="#fff" stroke-width="1.3"/>`);
      out.push(`<text x="${(cx + rx * 0.62).toFixed(1)}" y="${(cy - ry * 0.62 + 3.2).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">顶</text>`);
    }

    labelCollector.push({ cx, cy, ax: cx, ay: cy, z, colZ });
    return out.join('\n');
  }

  // 3) 开放公园 / 湿地 / 广场 / 运动场
  if (z.archetype === 'open_park_water' && geom.kind === 'polygon') {
    const pxPts = geom.points.map(toPx);
    const polyD = quadPath(pxPts);
    out.push(`<path d="${polyD}" fill="${colZ.fill}" stroke="${colZ.stroke}" stroke-width="2.6" stroke-dasharray="7,4"/>`);

    for (const fs of envSubs) {
      if (Array.isArray(fs.subPolygon) && fs.subPolygon.length >= 3) {
        const sp = fs.subPolygon.map(toPx);
        const sc = COLORS[fs.status] || COLORS.na;
        out.push(`<path d="${quadPath(sp)}" fill="${sc.fill}" stroke="${sc.stroke}" stroke-width="1.8"/>`);
        const scx = sp.reduce((s, p) => s + p[0], 0) / sp.length;
        const scy = sp.reduce((s, p) => s + p[1], 0) / sp.length;
        out.push(`<text x="${scx.toFixed(1)}" y="${scy.toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#f8fafc" paint-order="stroke" stroke="#0f172a" stroke-width="3">${escXml(fs.short)}:${fs.score ?? ''}</text>`);
      }
    }

    // 针对月牙形公园，把标签锚在西南最宽阔的绿地腹地（bbox 下偏左）而非凹形重心！
    const parkAnchor = toPx([
      geom.bbox[0] + (geom.bbox[2] - geom.bbox[0]) * 0.30,
      geom.bbox[1] + (geom.bbox[3] - geom.bbox[1]) * 0.84,
    ]);
    labelCollector.push({ cx: parkAnchor[0], cy: parkAnchor[1], ax: parkAnchor[0], ay: parkAnchor[1], z, colZ, pills: envSubs.slice(0, 5) });
    return out.join('\n');
  }

  // 4) 多边形建筑区块
  if (geom.kind === 'polygon') {
    const pxPts = geom.points.map(toPx);
    const nEdges = pxPts.length;
    out.push(`<path d="${quadPath(pxPts)}" fill="rgba(15,23,42,0.40)" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>`);

    for (const eSub of envSubs) {
      if (eSub.edgeIndex === null || eSub.edgeIndex === undefined || eSub.edgeIndex >= nEdges) continue;
      const a0 = pxPts[eSub.edgeIndex];
      const b0 = pxPts[(eSub.edgeIndex + 1) % nEdges];
      const sc = eSub.segCount || 1;
      const si = eSub.segIndex || 0;
      const t0 = si / sc;
      const t1 = (si + 1) / sc;
      const pa = [a0[0] + (b0[0] - a0[0]) * t0, a0[1] + (b0[1] - a0[1]) * t0];
      const pb = [a0[0] + (b0[0] - a0[0]) * t1, a0[1] + (b0[1] - a0[1]) * t1];
      const q = edgeStripQuad(pa, pb, 3.5, 12.5, sc > 1 ? 2.5 : 1.0);
      if (!q) continue;
      const col = COLORS[eSub.status] || COLORS.na;
      const dash = eSub.status === 'exempt' ? ' stroke-dasharray="4,3"' : '';
      out.push(`<path d="${quadPath(q)}" fill="${col.halo}" stroke="${col.stroke}" stroke-width="1.1"${dash}/>`);
    }

    for (const bSub of bodySubs) {
      if (bSub.edgeIndex === null || bSub.edgeIndex === undefined || bSub.edgeIndex >= nEdges) continue;
      const a0 = pxPts[bSub.edgeIndex];
      const b0 = pxPts[(bSub.edgeIndex + 1) % nEdges];
      const sc = bSub.segCount || 1;
      const si = bSub.segIndex || 0;
      const t0 = si / sc;
      const t1 = (si + 1) / sc;
      const pa = [a0[0] + (b0[0] - a0[0]) * t0, a0[1] + (b0[1] - a0[1]) * t0];
      const pb = [a0[0] + (b0[0] - a0[0]) * t1, a0[1] + (b0[1] - a0[1]) * t1];
      const q = edgeStripQuad(pa, pb, -6.5, 1.0, sc > 1 ? 2.5 : 1.0);
      if (!q) continue;
      const col = COLORS[bSub.status] || COLORS.na;
      const dash = bSub.status === 'exempt' ? ' stroke-dasharray="4,3"' : '';
      out.push(`<path d="${quadPath(q)}" fill="${col.stroke}" fill-opacity="${bSub.status === 'exempt' ? '0.35' : '0.95'}" stroke="#0f172a" stroke-width="0.9"${dash}/>`);

      if (bSub.visibility === 'primary' && bSub.status === 'red') {
        const mx = (pa[0] + pb[0]) * 0.5;
        const my = (pa[1] + pb[1]) * 0.5;
        const dx = pb[0] - pa[0];
        const dy = pb[1] - pa[1];
        const l = Math.hypot(dx, dy) || 1;
        const sx = mx + (dy / l) * 18;
        const sy = my + (-dx / l) * 18;
        out.push(`<text x="${sx.toFixed(1)}" y="${(sy + 4).toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#fca5a5" paint-order="stroke" stroke="#0f172a" stroke-width="2.5">★</text>`);
      }
    }

    const innerB = bodySubs.find((s) => s.id === 'body:courtyard' || s.id === 'body:recess' || s.id === 'body:detail');
    const cPx = toPx(geom.center);
    const roofSub = bodySubs.find((s) => s.id === 'body:roof');
    if (roofSub) {
      const rc = COLORS[roofSub.status] || COLORS.na;
      const topRight = toPx([geom.bbox[2], geom.bbox[1]]);
      out.push(`<circle cx="${(topRight[0] - 6).toFixed(1)}" cy="${(topRight[1] + 6).toFixed(1)}" r="7.5" fill="${rc.badge}" stroke="#fff" stroke-width="1.2"/>`);
      out.push(`<text x="${(topRight[0] - 6).toFixed(1)}" y="${(topRight[1] + 9.2).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">顶</text>`);
    }

    labelCollector.push({ cx: cPx[0], cy: cPx[1], ax: cPx[0], ay: cPx[1], z, colZ, innerBadge: innerB || null });
    return out.join('\n');
  }

  return '';
}

function measureBadgeBox(item) {
  const title = `${item.z.refIndex ? item.z.refIndex + ' ' : ''}${item.z.zone}`;
  const shortTitle = title.length > 13 ? title.slice(0, 12) + '…' : title;
  const scoreTxt = item.z.bodyScore === null
    ? `环${item.z.envScore} · ${item.z.tier.replace('Tier ', '')}级`
    : `体${item.z.bodyScore} 环${item.z.envScore} · ${item.z.tier.replace('Tier ', '')}级`;
  const w = Math.max(92, Math.min(156, Math.max(shortTitle.length * 10.2, scoreTxt.length * 7.6) + 18));
  const extraH = (item.pills && item.pills.length) || item.innerBadge ? 18 : 0;
  return { w, h: 31 + extraH, shortTitle, scoreTxt };
}

// 顶层标签自动防重叠解算器（成对 AABB 轻推 + 细引线指向真实区块重心，保证零遮挡！）
function renderResolvedLabelsLayer(labelCollector, mapRect) {
  const nodes = labelCollector.map((it) => {
    const m = measureBadgeBox(it);
    return { ...it, ...m, x: it.cx, y: it.cy };
  });

  for (let iter = 0; iter < 24; iter++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const pad = 6;
        const ox = (a.w + b.w) * 0.5 + pad - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) * 0.5 + pad - Math.abs(a.y - b.y);
        if (ox > 0 && oy > 0) {
          moved = true;
          if (oy <= ox) {
            const dir = a.y <= b.y ? -1 : 1;
            const shift = oy * 0.52;
            a.y += dir * shift;
            b.y -= dir * shift;
          } else {
            const dir = a.x <= b.x ? -1 : 1;
            const shift = ox * 0.52;
            a.x += dir * shift;
            b.x -= dir * shift;
          }
        }
      }
      // 约束在底图视口内
      const n = nodes[i];
      n.x = Math.max(mapRect.x + n.w * 0.5 + 4, Math.min(mapRect.x + mapRect.w - n.w * 0.5 - 4, n.x));
      n.y = Math.max(mapRect.y + n.h * 0.5 + 4, Math.min(mapRect.y + mapRect.h - n.h * 0.5 - 4, n.y));
    }
    if (!moved) break;
  }

  const out = ['<g id="semantic-labels-top">'];
  for (const n of nodes) {
    const dist = Math.hypot(n.x - n.ax, n.y - n.ay);
    if (dist > 18) {
      out.push(`  <line x1="${n.ax.toFixed(1)}" y1="${n.ay.toFixed(1)}" x2="${n.x.toFixed(1)}" y2="${n.y.toFixed(1)}" stroke="${n.colZ.stroke}" stroke-width="1.3" stroke-dasharray="3,2" opacity="0.85"/>`);
      out.push(`  <circle cx="${n.ax.toFixed(1)}" cy="${n.ay.toFixed(1)}" r="3" fill="${n.colZ.stroke}"/>`);
    }
    const bx = n.x - n.w * 0.5;
    const by = n.y - n.h * 0.5;
    const bodyH = 31;
    out.push(`  <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${n.w.toFixed(1)}" height="${bodyH}" rx="6" fill="rgba(15,23,42,0.92)" stroke="${n.colZ.stroke}" stroke-width="1.5"/>`);
    out.push(`  <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="4.5" height="${bodyH}" rx="2" fill="${n.colZ.stroke}"/>`);
    out.push(`  <text x="${(bx + 10).toFixed(1)}" y="${(by + 13).toFixed(1)}" font-size="10.8" font-weight="700" fill="#f8fafc">${escXml(n.shortTitle)}</text>`);
    out.push(`  <text x="${(bx + 10).toFixed(1)}" y="${(by + 25.5).toFixed(1)}" font-size="9.5" font-weight="600" fill="${n.colZ.text}">${escXml(n.scoreTxt)}</text>`);

    if (n.innerBadge) {
      const ic = COLORS[n.innerBadge.status] || COLORS.na;
      const iw = 58;
      out.push(`  <rect x="${(n.x - iw * 0.5).toFixed(1)}" y="${(by + bodyH + 2).toFixed(1)}" width="${iw}" height="14" rx="3" fill="${ic.badge}" stroke="rgba(255,255,255,0.75)" stroke-width="0.8"/>`);
      out.push(`  <text x="${n.x.toFixed(1)}" y="${(by + bodyH + 12).toFixed(1)}" text-anchor="middle" font-size="8.8" font-weight="700" fill="#fff">${escXml(n.innerBadge.short)}:${n.innerBadge.score ?? '免'}</text>`);
    } else if (n.pills && n.pills.length) {
      const pillW = 26;
      const totW = n.pills.length * (pillW + 2) - 2;
      let px0 = n.x - totW * 0.5;
      const py0 = by + bodyH + 2;
      for (const p of n.pills) {
        const pc = COLORS[p.status] || COLORS.na;
        out.push(`  <rect x="${px0.toFixed(1)}" y="${py0.toFixed(1)}" width="${pillW}" height="14" rx="3" fill="${pc.badge}" stroke="rgba(255,255,255,0.65)" stroke-width="0.8"/>`);
        out.push(`  <text x="${(px0 + pillW * 0.5).toFixed(1)}" y="${(py0 + 10.2).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">${escXml(p.short.slice(0, 2))}</text>`);
        px0 += pillW + 2;
      }
    }
  }
  out.push('</g>');
  return out.join('\n');
}

function renderCenterBadge(cx, cy, z, colZ) {
  const title = `${z.refIndex ? z.refIndex + ' ' : ''}${z.zone}`;
  const shortTitle = title.length > 13 ? title.slice(0, 12) + '…' : title;
  const scoreTxt = z.bodyScore === null
    ? `环${z.envScore} · ${z.tier.replace('Tier ', '')}级`
    : `体${z.bodyScore} 环${z.envScore} · ${z.tier.replace('Tier ', '')}级`;
  const w = Math.max(94, Math.min(168, Math.max(shortTitle.length * 10.5, scoreTxt.length * 7.8) + 20));
  const h = 32;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  return [
    `<g>`,
    `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="6" fill="rgba(15,23,42,0.88)" stroke="${colZ.stroke}" stroke-width="1.6"/>`,
    `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="4.5" height="${h}" rx="2" fill="${colZ.stroke}"/>`,
    `  <text x="${(x + 10).toFixed(1)}" y="${(y + 13.5).toFixed(1)}" font-size="11" font-weight="700" fill="#f8fafc">${escXml(shortTitle)}</text>`,
    `  <text x="${(x + 10).toFixed(1)}" y="${(y + 26.5).toFixed(1)}" font-size="9.5" font-weight="600" fill="${colZ.text}">${escXml(scoreTxt)}</text>`,
    `</g>`,
  ].join('\n');
}

export function buildReadinessGridSvg(manifest, { baseMapPath = null } = {}) {
  const W = 1680;
  const H = 1040;
  const SIDEBAR_W = 470;
  const MAP_PAD = 36;
  const MAP_AREA_X = 24;
  const MAP_AREA_Y = 64;
  const MAP_AREA_W = W - SIDEBAR_W - 44;
  const MAP_AREA_H = H - 88;

  const resolvedBase = pickBestBaseMap(manifest, baseMapPath);
  const imgDataUri = resolvedBase ? imageToDataUri(resolvedBase) : null;
  const imgDims = resolvedBase ? readImageDimsQuick(resolvedBase) : { width: 1000, height: 1000 };

  // 等比适配底图到左侧视口内，确保所有归一化 (u,v) 100% 精准落位
  const availW = MAP_AREA_W - MAP_PAD * 2;
  const availH = MAP_AREA_H - MAP_PAD * 2;
  const scale = Math.min(availW / Math.max(1, imgDims.width), availH / Math.max(1, imgDims.height));
  const drawW = imgDims.width * scale;
  const drawH = imgDims.height * scale;
  const mapRect = {
    x: MAP_AREA_X + MAP_PAD + (availW - drawW) * 0.5,
    y: MAP_AREA_Y + MAP_PAD + (availH - drawH) * 0.5,
    w: drawW,
    h: drawH,
  };

  const mesh = manifest.semanticMesh || { blockCount: 0, totalSubZones: 0, greenSubZones: 0, yellowSubZones: 0, redSubZones: 0, exemptSubZones: 0, avgBody: 0, avgEnv: 0, avgOverall: 0, overallTier: 'Tier C', tierCounts: {}, topMissing: [] };
  const zones = (manifest.zoneForecasts || []).filter((z) => z.zone !== '全图宏观底座' && z.zone !== '_UNASSIGNED');
  const mappedZones = zones.filter((z) => z.geometry);

  const svg = [];
  svg.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'Microsoft YaHei','PingFang SC','Noto Sans SC',Arial,sans-serif">`);
  svg.push(`<rect width="${W}" height="${H}" fill="#0b1120"/>`);

  // 顶部栏
  svg.push(`<rect x="0" y="0" width="${W}" height="52" fill="#111827"/>`);
  svg.push(`<line x1="0" y1="52" x2="${W}" y2="52" stroke="#1e293b" stroke-width="1.5"/>`);
  svg.push(`<text x="24" y="33" font-size="19" font-weight="800" fill="#f8fafc">第 1 道标准输出 · 平面底图语义区块网格体检图</text>`);
  svg.push(`<text x="445" y="33" font-size="13" fill="#94a3b8">项目: ${escXml(manifest.mapId)} ｜ 区块: ${mesh.blockCount} ｜ 自适应子网格: ${mesh.totalSubZones} ｜ 底图: ${escXml(resolvedBase ? path.basename(resolvedBase) : '无底图（示意网格）')}</text>`);

  // 左侧底图框
  svg.push(`<rect x="${MAP_AREA_X}" y="${MAP_AREA_Y}" width="${MAP_AREA_W}" height="${MAP_AREA_H}" rx="10" fill="#0f172a" stroke="#1e293b" stroke-width="1.5"/>`);
  if (imgDataUri) {
    svg.push(`<image href="${imgDataUri}" x="${mapRect.x.toFixed(1)}" y="${mapRect.y.toFixed(1)}" width="${mapRect.w.toFixed(1)}" height="${mapRect.h.toFixed(1)}" preserveAspectRatio="none" opacity="0.80"/>`);
  } else {
    svg.push(`<rect x="${mapRect.x.toFixed(1)}" y="${mapRect.y.toFixed(1)}" width="${mapRect.w.toFixed(1)}" height="${mapRect.h.toFixed(1)}" fill="#1e293b"/>`);
  }

  // 极淡的 A–F / 1–6 参考坐标标尺（仅作定位指代，绝不切割区块）
  const RULER_N = 6;
  for (let i = 0; i <= RULER_N; i++) {
    const gx = mapRect.x + (mapRect.w * i) / RULER_N;
    const gy = mapRect.y + (mapRect.h * i) / RULER_N;
    svg.push(`<line x1="${gx.toFixed(1)}" y1="${mapRect.y.toFixed(1)}" x2="${gx.toFixed(1)}" y2="${(mapRect.y + mapRect.h).toFixed(1)}" stroke="rgba(226,232,240,0.18)" stroke-width="1" stroke-dasharray="4,6"/>`);
    svg.push(`<line x1="${mapRect.x.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(mapRect.x + mapRect.w).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="rgba(226,232,240,0.18)" stroke-width="1" stroke-dasharray="4,6"/>`);
    if (i < RULER_N) {
      const colCh = String.fromCharCode(65 + i);
      const midX = mapRect.x + (mapRect.w * (i + 0.5)) / RULER_N;
      const midY = mapRect.y + (mapRect.h * (i + 0.5)) / RULER_N;
      svg.push(`<text x="${midX.toFixed(1)}" y="${(mapRect.y - 10).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">${colCh}</text>`);
      svg.push(`<text x="${(mapRect.x - 14).toFixed(1)}" y="${(midY + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">${i + 1}</text>`);
    }
  }
  svg.push(`<rect x="${mapRect.x.toFixed(1)}" y="${mapRect.y.toFixed(1)}" width="${mapRect.w.toFixed(1)}" height="${mapRect.h.toFixed(1)}" fill="none" stroke="#475569" stroke-width="1.5"/>`);

  // 绘制所有带几何坐标的语义区块（先画开放公园/走廊，再画建筑，最后统一铺顶层自动避让标签层！）
  const drawOrder = [...mappedZones].sort((a, b) => {
    const rank = (ar) => (ar === 'open_park_water' ? 0 : ar === 'linear_corridor' ? 1 : 2);
    return rank(a.archetype) - rank(b.archetype);
  });
  const labelCollector = [];
  for (const z of drawOrder) {
    svg.push(renderZoneOverlay(z, mapRect, labelCollector));
  }
  if (labelCollector.length) {
    svg.push(renderResolvedLabelsLayer(labelCollector, mapRect));
  }

  // 若尚无 zones_layout.json 坐标，在底图上自动铺排区块预览卡片
  if (mappedZones.length === 0 && zones.length > 0) {
    svg.push(`<rect x="${(mapRect.x + 20).toFixed(1)}" y="${(mapRect.y + 18).toFixed(1)}" width="${(mapRect.w - 40).toFixed(1)}" height="36" rx="6" fill="rgba(15,23,42,0.88)" stroke="#f59e0b" stroke-width="1.4"/>`);
    svg.push(`<text x="${(mapRect.x + mapRect.w * 0.5).toFixed(1)}" y="${(mapRect.y + 41).toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fef3c7">尚未配置 zones_layout.json 真实多边形坐标（已展示自动识别的 ${zones.length} 个语义区块；加 --init-layout 可一键生成布局模板）</text>`);
    const cols = Math.min(3, zones.length);
    for (let i = 0; i < Math.min(12, zones.length); i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = mapRect.x + ((c + 0.5) / cols) * mapRect.w;
      const cy = mapRect.y + 92 + r * 68;
      const z = zones[i];
      svg.push(renderCenterBadge(cx, cy, z, COLORS[z.status] || COLORS.na));
    }
  }

  // ==================================================
  // 右侧总览仪表盘 & P0/P1 精准补采清单
  // ==================================================
  const SX = W - SIDEBAR_W - 8;
  const SY = 64;
  const SW = SIDEBAR_W - 12;
  const SH = H - 88;
  svg.push(`<rect x="${SX}" y="${SY}" width="${SW}" height="${SH}" rx="10" fill="#111827" stroke="#1e293b" stroke-width="1.5"/>`);

  let curY = SY + 26;
  svg.push(`<text x="${SX + 18}" y="${curY}" font-size="15" font-weight="800" fill="#f8fafc">全图双层准备度总览</text>`);
  curY += 16;

  // 3 个 KPI 卡片
  const cardW = (SW - 52) / 3;
  const kpis = [
    { label: '综合准备度', val: `${mesh.avgOverall}`, sub: mesh.overallTier, color: COLORS[mesh.avgOverall >= 75 ? 'green' : mesh.avgOverall >= 40 ? 'yellow' : 'red'].stroke },
    { label: '建筑本体均分', val: mesh.avgBody === null ? '—' : `${mesh.avgBody}`, sub: '立面/转角/屋顶', color: '#38bdf8' },
    { label: '周边环境均分', val: `${mesh.avgEnv}`, sub: '路网/材质/绿边', color: '#a78bfa' },
  ];
  for (let i = 0; i < 3; i++) {
    const kx = SX + 18 + i * (cardW + 8);
    const k = kpis[i];
    svg.push(`<rect x="${kx.toFixed(1)}" y="${curY}" width="${cardW.toFixed(1)}" height="70" rx="8" fill="#1e293b" stroke="#334155" stroke-width="1"/>`);
    svg.push(`<text x="${(kx + 12).toFixed(1)}" y="${curY + 20}" font-size="11" fill="#94a3b8">${k.label}</text>`);
    svg.push(`<text x="${(kx + 12).toFixed(1)}" y="${curY + 47}" font-size="24" font-weight="800" fill="${k.color}">${escXml(k.val)}</text>`);
    svg.push(`<text x="${(kx + 12).toFixed(1)}" y="${curY + 62}" font-size="10" fill="#cbd5e1">${escXml(k.sub)}</text>`);
  }
  curY += 86;

  // 自适应子网格分布堆叠进度条
  const barW = SW - 36;
  const tot = Math.max(1, mesh.totalSubZones);
  const wG = (barW * mesh.greenSubZones) / tot;
  const wY = (barW * mesh.yellowSubZones) / tot;
  const wR = (barW * mesh.redSubZones) / tot;
  const wE = Math.max(0, barW - wG - wY - wR);
  svg.push(`<text x="${SX + 18}" y="${curY}" font-size="11.5" font-weight="700" fill="#cbd5e1">子网格健康度（共 ${mesh.totalSubZones} 个自适应子格）</text>`);
  curY += 8;
  svg.push(`<rect x="${SX + 18}" y="${curY}" width="${wG.toFixed(1)}" height="12" rx="2" fill="#22c55e"/>`);
  svg.push(`<rect x="${(SX + 18 + wG).toFixed(1)}" y="${curY}" width="${wY.toFixed(1)}" height="12" fill="#f59e0b"/>`);
  svg.push(`<rect x="${(SX + 18 + wG + wY).toFixed(1)}" y="${curY}" width="${wR.toFixed(1)}" height="12" fill="#ef4444"/>`);
  svg.push(`<rect x="${(SX + 18 + wG + wY + wR).toFixed(1)}" y="${curY}" width="${wE.toFixed(1)}" height="12" rx="2" fill="#64748b"/>`);
  curY += 26;
  svg.push(`<text x="${SX + 18}" y="${curY}" font-size="11" fill="#94a3b8">🟢完备 ${mesh.greenSubZones}   🟡偏弱 ${mesh.yellowSubZones}   🔴缺失 ${mesh.redSubZones}   ⚪豁免 ${mesh.exemptSubZones}</text>`);
  curY += 18;

  // 图例区
  svg.push(`<rect x="${SX + 18}" y="${curY}" width="${barW}" height="106" rx="8" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>`);
  svg.push(`<text x="${SX + 30}" y="${curY + 20}" font-size="12" font-weight="700" fill="#e2e8f0">图例 · 一眼读懂双层自适应网格</text>`);
  // 示意微图
  svg.push(`<rect x="${SX + 30}" y="${curY + 32}" width="24" height="6" rx="1" fill="#22c55e"/>`);
  svg.push(`<text x="${SX + 62}" y="${curY + 39}" font-size="11" fill="#cbd5e1">内实色边 = 建筑本体立面/扇区（长边>60m自动分段）</text>`);
  svg.push(`<rect x="${SX + 30}" y="${curY + 50}" width="24" height="8" rx="1" fill="rgba(245,158,11,0.5)" stroke="#f59e0b" stroke-width="1"/>`);
  svg.push(`<text x="${SX + 62}" y="${curY + 58}" font-size="11" fill="#cbd5e1">外半透带 = 该侧周边道路材质、绿地包边与街具</text>`);
  svg.push(`<line x1="${SX + 30}" y1="${curY + 73}" x2="${SX + 54}" y2="${curY + 73}" stroke="#94a3b8" stroke-width="3" stroke-dasharray="4,3"/>`);
  svg.push(`<text x="${SX + 62}" y="${curY + 77}" font-size="11" fill="#cbd5e1">灰虚线 = 贴邻/不可达豁免面（权重0，防假红灯）</text>`);
  svg.push(`<text x="${SX + 38}" y="${curY + 96}" font-size="12" font-weight="800" fill="#fca5a5">★</text>`);
  svg.push(`<text x="${SX + 62}" y="${curY + 96}" font-size="11" fill="#cbd5e1">P0 主视角急缺面 ｜ 🟢≥75 完备  🟡40-74 偏弱  🔴&lt;40 缺失</text>`);
  curY += 126;

  // 优先补采清单（按 P0/P1 排序）
  svg.push(`<text x="${SX + 18}" y="${curY}" font-size="14" font-weight="800" fill="#f8fafc">优先补采清单（按主视角 P0 → 严重度）</text>`);
  curY += 12;

  const missingList = (mesh.topMissing || []).slice(0, 12);
  if (!missingList.length) {
    svg.push(`<rect x="${SX + 18}" y="${curY + 6}" width="${barW}" height="52" rx="8" fill="rgba(34,197,94,0.14)" stroke="#22c55e" stroke-width="1.2"/>`);
    svg.push(`<text x="${SX + 34}" y="${curY + 37}" font-size="13" font-weight="700" fill="#86efac">✅ 全图核心子网格均已达标，可直接进入第 2 道测绘！</text>`);
  } else {
    for (let i = 0; i < missingList.length; i++) {
      const m = missingList[i];
      const ry = curY + i * 47;
      if (ry + 44 > SY + SH - 12) break;
      const pCol = m.priority === 'P0' ? '#dc2626' : (m.priority === 'P1' ? '#ea580c' : '#d97706');
      svg.push(`<rect x="${SX + 18}" y="${ry}" width="${barW}" height="41" rx="6" fill="#1e293b" stroke="#334155" stroke-width="1"/>`);
      svg.push(`<rect x="${SX + 24}" y="${ry + 7}" width="32" height="17" rx="4" fill="${pCol}"/>`);
      svg.push(`<text x="${SX + 40}" y="${ry + 19}" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">${m.priority}</text>`);
      const head = `[${m.refIndex || '-'}] ${m.zone} · ${m.label}`;
      const headTrim = head.length > 26 ? head.slice(0, 25) + '…' : head;
      svg.push(`<text x="${SX + 62}" y="${ry + 19}" font-size="11.5" font-weight="700" fill="#f8fafc">${escXml(headTrim)}</text>`);
      svg.push(`<text x="${SX + SW - 26}" y="${ry + 19}" text-anchor="end" font-size="11" font-weight="800" fill="${m.score < 40 ? '#fca5a5' : '#fde68a'}">${m.score}分</text>`);
      const sub = String(m.note || '').slice(0, 36);
      svg.push(`<text x="${SX + 26}" y="${ry + 35}" font-size="10" fill="#94a3b8">${escXml(sub)}</text>`);
    }
  }

  svg.push(`</svg>`);
  return { svg: svg.join('\n'), width: W, height: H, baseMapUsed: resolvedBase };
}

/**
 * 写入 ASSET_READINESS_GRID.svg 并自动调用本机无头 Chrome 栅格化为高清 ASSET_READINESS_GRID.png
 */
export function renderReadinessGridFiles(manifest, outDir, { baseMapPath = null } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const { svg, width, height, baseMapUsed } = buildReadinessGridSvg(manifest, { baseMapPath });
  const svgPath = path.join(outDir, 'ASSET_READINESS_GRID.svg');
  const pngPath = path.join(outDir, 'ASSET_READINESS_GRID.png');
  fs.writeFileSync(svgPath, svg, 'utf8');

  let pngGenerated = false;
  const chrome = findChromeBinary();
  if (chrome) {
    // 用最小包装 HTML 打开 SVG，避免 Chrome 直接渲染 SVG 出现白边或滚动条
    const htmlPath = path.join(outDir, '.grid_render_tmp.html');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#0b1120;overflow:hidden;width:${width}px;height:${height}px;}svg{display:block;width:${width}px;height:${height}px;}</style></head><body>${svg}</body></html>`;
    fs.writeFileSync(htmlPath, html, 'utf8');
    try {
      execFileSync(
        chrome,
        [
          '--headless=new',
          '--disable-gpu',
          '--hide-scrollbars',
          '--no-sandbox',
          `--window-size=${width},${height}`,
          `--screenshot=${pngPath}`,
          pathToFileURL(htmlPath).href,
        ],
        { stdio: 'ignore', timeout: 25000 }
      );
      pngGenerated = fs.existsSync(pngPath) && fs.statSync(pngPath).size > 5000;
    } catch {
      pngGenerated = false;
    } finally {
      try { fs.unlinkSync(htmlPath); } catch {}
    }
  }

  return {
    svg: svgPath,
    png: pngGenerated ? pngPath : null,
    baseMapUsed,
  };
}
