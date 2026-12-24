// Campus Open Suite 统一室内平面图引擎（适配左上角实时雷达小地图 + 全屏交互式楼层平面图）
import * as THREE from '../../../vendor/three/build/three.module.js';
import { tr } from '../../community-system/client/i18n.js';

export const INDOOR_FILTERS = [
  { id: 'all',     label: '全部', accent: '#62dcff', desc: '当前楼层全部房间与设施' },
  { id: 'room',    label: '房间', accent: '#f5a638', desc: '寝室 / 办公室 / 会议室 / 展厅' },
  { id: 'bath',    label: '洗浴', accent: '#38bdf8', desc: '卫生间 / 盥洗间 / 浴室 / 机洗室' },
  { id: 'stair',   label: '楼梯', accent: '#a78bfa', desc: '楼梯间 / 自动扶梯 / 客梯' },
  { id: 'public',  label: '公共', accent: '#2dd4bf', desc: '大厅 / 会客厅 / 休息区 / 下沉广场' },
  { id: 'service', label: '服务', accent: '#fb7a3c', desc: '值班室 / 食堂窗口 / 超市货架 / 商铺' },
  { id: 'exit',    label: '出口', accent: '#34d399', desc: '建筑出入口（点击直接返回室外）' },
];

export const INDOOR_FILTER_ICONS = {
  all: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z"/></svg>`,
  room: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 10.5V7a1 1 0 0 1 2 0v3h14.5A2.5 2.5 0 0 1 22 12.5V19h-2v-2.5H4V19H2v-8.5h1zm4.5-1.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm3.5-1h6.5A2.5 2.5 0 0 1 20 10.5v.5H11V8z"/></svg>`,
  bath: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5C9.2 6.8 6 10.2 6 14a6 6 0 0 0 12 0c0-3.8-3.2-7.2-6-11.5zm0 15.8a3.8 3.8 0 0 1-3.8-3.8c0-1.2.6-2.8 1.8-4.7 1.2 1.9 2 3.5 2 4.7 0 1.4.8 2.4 1.8 3.1a3.7 3.7 0 0 1-1.8.7z"/></svg>`,
  stair: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15 4h6v3h-3v4h-4v4h-4v5H3v-3h4v-4h4V9h4V4z"/></svg>`,
  public: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3L2 9v2h20V9L12 3zM4 13v6h3v-6H4zm6.5 0v6h3v-6h-3zM17 13v6h3v-6h-3zM2 20h20v2H2v-2z"/></svg>`,
  service: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16v4H4V4zm1 6h14v10H5V10zm3 2v6h3v-6H8zm5 0v3h3v-3h-3z"/></svg>`,
  exit: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 3h10v4h-2V5H6v14h6v-2h2v4H4V3zm12.2 4.3L21 12l-4.8 4.7-1.4-1.4 2.3-2.3H10v-2h7.1l-2.3-2.3 1.4-1.4z"/></svg>`,
};

export const INDOOR_CAT_COLORS = {
  room:    '#d97706',
  bath:    '#0284c7',
  stair:   '#7c3aed',
  public:  '#0d9488',
  service: '#ea580c',
  exit:    '#059669',
};

// 离屏高清平面图缓存（按 buildingId:floorId 缓存，避免每帧重绘建筑墙体与楼梯踏步）
const _planCanvasCache = new Map();
const _planDataCache = new Map();

// 室内脱敏兜底：清洗可能残留的真实房号与具体行政部门名透传（如 101 / 主305 / 主M201 / 1301-A / 106物业）
// 无零宽后行断言写法，100% 兼容旧版 iOS Safari (< 16.4)
const _PURE_ROOM_NUM_RE = /^(?:主[M南北]?)?\d{3,4}(?:-[A-Za-z0-9]+)?(?:室|号|房|厅|套间|物业)?$/;
const _EMBEDDED_ROOM_NUM_PRE_RE = /(?:[（(]\s*(?:主[M南北]?)?\d{3,4}(?:\s*[–—\-~]\s*(?:主[M南北]?)?\d{3,4})?\s*[)）]|主[M南北]?\d{3,4}(?:-[A-Za-z0-9]+)?(?:室|套间|物业)?)/g;
const _EMBEDDED_ROOM_NUM_BARE_RE = /(^|[^\d])(?:\d{3,4}\s*[–—\-~]\s*\d{3,4}\s*(?:套间|室|间)?(?!\d)|\d{3,4}(?:-[A-Za-z0-9]+)?(?=(?:\s*(?:室|物业|套间|会客厅|寝室|办公|教室|会议室))|$))/g;
const _SENSITIVE_DEPT_RE = /(?:教务部|教学服务中心主任|教学资源建设办公室|沈元学院|初心讲堂|服务二部办公室|研究支持部办公室|知识产权信息服务中心办公室)/g;

export function sanitizeIndoorText(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  if (_PURE_ROOM_NUM_RE.test(s)) return '';
  return s
    .replace(_SENSITIVE_DEPT_RE, '办公区')
    .replace(_EMBEDDED_ROOM_NUM_PRE_RE, '')
    .replace(_EMBEDDED_ROOM_NUM_BARE_RE, '$1')
    .replace(/(办公区){2,}/g, '办公区')
    .replace(/\s{2,}/g, ' ')
    .replace(/(?:^[\s·\-—]+|[\s·\-—]+$)/g, '');
}

function sanitizeIndoorPlan(plan) {
  if (!plan || typeof plan !== 'object') return plan;
  if (Array.isArray(plan.labels)) {
    plan.labels = plan.labels
      .map((l) => {
        if (!l || typeof l.text !== 'string') return l;
        const text = sanitizeIndoorText(l.text);
        return text ? { ...l, text } : null;
      })
      .filter(Boolean);
  }
  if (Array.isArray(plan.pois)) {
    plan.pois = plan.pois
      .map((p) => {
        if (!p) return null;
        const label = sanitizeIndoorText(p.label || '');
        if (!label) return null;
        const shortLabel = sanitizeIndoorText(p.shortLabel || '') || label;
        const sub = p.sub ? sanitizeIndoorText(p.sub) : p.sub;
        return { ...p, label, shortLabel, ...(sub !== undefined ? { sub } : {}) };
      })
      .filter(Boolean);
  }
  return plan;
}

export function resolveActiveIndoorContext(campusObj, x, y, z) {
  if (!campusObj || !Array.isArray(campusObj.interiorBounds)) return null;
  for (let i = 0; i < campusObj.interiorBounds.length; i++) {
    const ib = campusObj.interiorBounds[i];
    if (!ib || !ib.indoorMap) continue;
    if (x >= ib.minX - 2.2 && x <= ib.maxX + 2.2 && z >= ib.minZ - 2.2 && z <= ib.maxZ + 2.2) {
      const spec = ib.indoorMap;
      const floors = Array.isArray(spec.floors) ? spec.floors : [];
      if (!floors.length) continue;
      let floorIndex = 0;
      if (typeof spec.resolveFloorIndex === 'function') {
        const idx = spec.resolveFloorIndex(x, y, z);
        if (Number.isInteger(idx) && idx >= 0 && idx < floors.length) floorIndex = idx;
      }
      return {
        ib,
        spec,
        floors,
        floorIndex,
        floor: floors[floorIndex],
      };
    }
  }
  return null;
}

export function getIndoorFloorPlan(spec, floor) {
  if (!spec || !floor) return null;
  const key = `${spec.buildingId}:${floor.id}`;
  if (_planDataCache.has(key)) return _planDataCache.get(key);
  const rawPlan = typeof floor.getPlan === 'function' ? floor.getPlan() : floor.plan;
  const plan = sanitizeIndoorPlan(rawPlan);
  if (plan) _planDataCache.set(key, plan);
  return plan || null;
}

function getFloorPaddedBounds(floor) {
  const b = floor.bounds;
  const pad = Number.isFinite(floor.pad) ? floor.pad : 1.6;
  const minX = b.minX - pad;
  const maxX = b.maxX + pad;
  const minZ = b.minZ - pad;
  const maxZ = b.maxZ + pad;
  return { minX, maxX, minZ, maxZ, w: Math.max(1, maxX - minX), d: Math.max(1, maxZ - minZ) };
}

export function getIndoorFloorBounds(floor) {
  return getFloorPaddedBounds(floor);
}

function pointInPoly2D(px, pz, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    const intersect = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistToPolyEdges(px, pz, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], az = pts[j][1];
    const bx = pts[i][0], bz = pts[i][1];
    const abx = bx - ax, abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0;
    const d = Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
    if (d < best) best = d;
  }
  return best;
}

function pointInRawAreas(areas, px, pz) {
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.isVoid) continue;
    const x0 = Math.min(a.x0, a.x1);
    const x1 = Math.max(a.x0, a.x1);
    const z0 = Math.min(a.z0, a.z1);
    const z1 = Math.max(a.z0, a.z1);
    if (px >= x0 && px <= x1 && pz >= z0 && pz <= z1) return true;
  }
  return false;
}

// 严格判定世界坐标 (wx, wz) 是否位于当前楼层真实建筑轮廓内（防 L 形/切角/连廊周边空白区越界瞬移）
export function isPointInIndoorFloor(plan, wx, wz, margin = 0.30) {
  if (!plan || !Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  // 1) 排除镂空中庭 / 采光井等非可站空洞多边形
  if (Array.isArray(plan.polys)) {
    for (let i = 0; i < plan.polys.length; i++) {
      const p = plan.polys[i];
      if (!p?.isVoid || !Array.isArray(p.pts) || p.pts.length < 3) continue;
      if (pointInPoly2D(wx, wz, p.pts)) return false;
      if (margin > 0 && minDistToPolyEdges(wx, wz, p.pts) < margin) return false;
    }
  }
  // 2) 多边形建筑外轮廓（如知行北楼切角五边形）
  if (Array.isArray(plan.shellPolys) && plan.shellPolys.length > 0) {
    for (let i = 0; i < plan.shellPolys.length; i++) {
      const sp = plan.shellPolys[i];
      if (!sp || !Array.isArray(sp.pts) || sp.pts.length < 3) continue;
      if (pointInPoly2D(wx, wz, sp.pts) && (margin <= 0 || minDistToPolyEdges(wx, wz, sp.pts) >= margin)) {
        return true;
      }
    }
    return false;
  }
  // 3) 矩形功能区并集（如 7 公寓 L 形、北区 B1 双楼+连廊、新北食堂、物美 B1）
  //    以中心点 + 四向 margin 采样并集，既保持相邻房间/走廊 0 缝连通，又严锁全部外墙内缩 margin
  if (Array.isArray(plan.areas) && plan.areas.length > 0) {
    if (!pointInRawAreas(plan.areas, wx, wz)) return false;
    if (margin > 0) {
      if (!pointInRawAreas(plan.areas, wx + margin, wz)) return false;
      if (!pointInRawAreas(plan.areas, wx - margin, wz)) return false;
      if (!pointInRawAreas(plan.areas, wx, wz + margin)) return false;
      if (!pointInRawAreas(plan.areas, wx, wz - margin)) return false;
    }
    return true;
  }
  return false;
}

const _isLightIndoorTheme = () => typeof document !== 'undefined' && document.documentElement?.dataset?.uiTheme === 'light';

// 渲染单层静态建筑平面底图到高清离屏 Canvas（墙体 / 房间分区 / 走廊 / 阳台 / 楼梯踏步 / 门洞）
export function getIndoorFloorCanvas(spec, floor, isLight = _isLightIndoorTheme()) {
  const key = `${spec.buildingId}:${floor.id}:${isLight ? 'L' : 'D'}`;
  if (_planCanvasCache.has(key)) return _planCanvasCache.get(key);
  const plan = getIndoorFloorPlan(spec, floor);
  const pb = getFloorPaddedBounds(floor);

  const aspect = pb.w / pb.d;
  const maxSide = 1560;
  let cw, ch;
  if (aspect >= 1) {
    cw = maxSide;
    ch = Math.max(420, Math.round(maxSide / aspect));
  } else {
    ch = maxSide;
    cw = Math.max(420, Math.round(maxSide * aspect));
  }

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext('2d');

  const tx = (wx) => ((wx - pb.minX) / pb.w) * cw;
  const ty = (wz) => ((wz - pb.minZ) / pb.d) * ch;
  const sc = cw / pb.w; // px per meter

  // 1) 柔和建筑蓝图底衬（亮色清新图纸底 / 深色深青蓝图自适应）
  ctx.fillStyle = isLight ? '#eef3f8' : '#0f2432';
  ctx.fillRect(0, 0, cw, ch);

  // 极轻米制坐标暗格（每 5m 一格）
  ctx.save();
  ctx.strokeStyle = isLight ? 'rgba(38, 100, 172, 0.065)' : 'rgba(130, 198, 228, 0.075)';
  ctx.lineWidth = 1;
  const gridM = pb.w > 75 ? 5 : 4;
  const gx0 = Math.ceil(pb.minX / gridM) * gridM;
  const gz0 = Math.ceil(pb.minZ / gridM) * gridM;
  ctx.beginPath();
  for (let wx = gx0; wx <= pb.maxX; wx += gridM) {
    const px = tx(wx);
    ctx.moveTo(px, 0);
    ctx.lineTo(px, ch);
  }
  for (let wz = gz0; wz <= pb.maxZ; wz += gridM) {
    const py = ty(wz);
    ctx.moveTo(0, py);
    ctx.lineTo(cw, py);
  }
  ctx.stroke();
  ctx.restore();

  if (!plan) {
    _planCanvasCache.set(key, cv);
    return cv;
  }

  const drawPoly = (pts, fill, stroke, lineWidth = 1.6) => {
    if (!Array.isArray(pts) || pts.length < 3) return;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = tx(pts[i][0]);
      const py = ty(pts[i][1]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  };

  // 2) 建筑外轮廓基底（如知行北楼切角五边形 / 整体底板）
  if (Array.isArray(plan.shellPolys)) {
    for (const sp of plan.shellPolys) {
      drawPoly(sp.pts, sp.fill || '#e9e3d5', sp.stroke || '#354957', Math.max(2.0, (sp.strokeWidth || 0.24) * sc));
    }
  }

  // 3) 矩形功能区（走廊 / 寝室 / 阳台 / 洗浴 / 餐饮 / 商铺 / 大厅）
  if (Array.isArray(plan.areas)) {
    for (const a of plan.areas) {
      const x0 = tx(Math.min(a.x0, a.x1));
      const y0 = ty(Math.min(a.z0, a.z1));
      const w = Math.abs(a.x1 - a.x0) * sc;
      const h = Math.abs(a.z1 - a.z0) * sc;
      if (a.fill) {
        ctx.fillStyle = a.fill;
        ctx.fillRect(x0, y0, w, h);
      }
      if (a.stroke) {
        ctx.strokeStyle = a.stroke;
        ctx.lineWidth = Math.max(1.0, (a.strokeWidth || 0.08) * sc);
        ctx.strokeRect(x0, y0, w, h);
      }
    }
  }

  // 4) 非矩形多边形区（中庭天井 / 下沉草坪 / 半圆石坪等）
  if (Array.isArray(plan.polys)) {
    for (const p of plan.polys) {
      drawPoly(p.pts, p.fill, p.stroke, Math.max(1.2, (p.strokeWidth || 0.12) * sc));
    }
  }

  // 5) 路径线（如下沉花园汀步小径）
  if (Array.isArray(plan.paths)) {
    for (const pt of plan.paths) {
      if (!Array.isArray(pt.pts) || pt.pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = pt.stroke || '#dcd4c2';
      ctx.lineWidth = Math.max(2.0, (pt.width || 1.2) * sc);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < pt.pts.length; i++) {
        const px = tx(pt.pts[i][0]);
        const py = ty(pt.pts[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6) 室内固定陈设（货架 / 餐桌区 / 服务台 / 扶梯框 / 浴隔断等低饱和装饰体块）
  if (Array.isArray(plan.fixtures)) {
    for (const f of plan.fixtures) {
      const x0 = tx(Math.min(f.x0, f.x1));
      const y0 = ty(Math.min(f.z0, f.z1));
      const w = Math.abs(f.x1 - f.x0) * sc;
      const h = Math.abs(f.z1 - f.z0) * sc;
      if (f.fill) {
        ctx.fillStyle = f.fill;
        ctx.fillRect(x0, y0, w, h);
      }
      if (f.stroke) {
        ctx.strokeStyle = f.stroke;
        ctx.lineWidth = Math.max(0.8, (f.strokeWidth || 0.05) * sc);
        ctx.strokeRect(x0, y0, w, h);
      }
    }
  }

  // 7) 楼梯踏步纹样（建筑平面图标准平行踏步线 + 方向中线）
  if (Array.isArray(plan.stairs)) {
    for (const st of plan.stairs) {
      const x0 = tx(Math.min(st.x0, st.x1));
      const y0 = ty(Math.min(st.z0, st.z1));
      const w = Math.abs(st.x1 - st.x0) * sc;
      const h = Math.abs(st.z1 - st.z0) * sc;
      ctx.save();
      ctx.fillStyle = st.fill || '#cad9e8';
      ctx.fillRect(x0, y0, w, h);
      const steps = Math.max(4, st.steps || 7);
      ctx.strokeStyle = st.stroke || '#60788f';
      ctx.lineWidth = Math.max(0.9, 0.055 * sc);
      ctx.beginPath();
      if (st.dir === 'x') {
        for (let i = 1; i < steps; i++) {
          const sx = x0 + (w * i) / steps;
          ctx.moveTo(sx, y0);
          ctx.lineTo(sx, y0 + h);
        }
      } else {
        for (let i = 1; i < steps; i++) {
          const sy = y0 + (h * i) / steps;
          ctx.moveTo(x0, sy);
          ctx.lineTo(x0 + w, sy);
        }
      }
      ctx.stroke();
      ctx.strokeStyle = '#3f566c';
      ctx.lineWidth = Math.max(1.2, 0.08 * sc);
      ctx.strokeRect(x0, y0, w, h);
      ctx.restore();
    }
  }

  // 8) 建筑结构墙体（深石板建筑墨线）
  if (Array.isArray(plan.walls)) {
    ctx.save();
    ctx.strokeStyle = '#2b3d4a';
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    for (const wSeg of plan.walls) {
      const [x0, z0, x1, z1, thick] = wSeg;
      ctx.lineWidth = Math.max(1.6, (thick || 0.18) * sc);
      ctx.beginPath();
      ctx.moveTo(tx(x0), ty(z0));
      ctx.lineTo(tx(x1), ty(z1));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 9) 门洞开口（用浅廊色擦除墙线并点出暖木/青色门槛，令房间连通路径一目了然）
  if (Array.isArray(plan.doors)) {
    ctx.save();
    ctx.lineCap = 'butt';
    for (const dSeg of plan.doors) {
      const [x0, z0, x1, z1, kind] = dSeg;
      ctx.strokeStyle = kind === 'exit' ? '#34d399' : '#efe9dc';
      ctx.lineWidth = Math.max(2.4, (kind === 'exit' ? 0.34 : 0.28) * sc);
      ctx.beginPath();
      ctx.moveTo(tx(x0), ty(z0));
      ctx.lineTo(tx(x1), ty(z1));
      ctx.stroke();
      if (kind !== 'exit') {
        ctx.strokeStyle = 'rgba(72, 114, 134, 0.55)';
        ctx.lineWidth = Math.max(1.0, 0.06 * sc);
        ctx.beginPath();
        ctx.moveTo(tx(x0), ty(z0));
        ctx.lineTo(tx(x1), ty(z1));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _planCanvasCache.set(key, cv);
  return cv;
}

// 绘制统一主角方向箭标（与室外地图保持相同视觉语言与朝向规则）
function drawPlayerArrow(ctx, x, y, yaw, scale = 1.0) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 232, 138, 0.48)';
  ctx.beginPath();
  ctx.arc(x, y, 8.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y);
  ctx.rotate(-yaw + Math.PI);
  ctx.fillStyle = '#e84d3d';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * scale;
  ctx.beginPath();
  ctx.moveTo(0, -8.2 * scale);
  ctx.lineTo(4.4 * scale, 4.5 * scale);
  ctx.lineTo(0, 2.0 * scale);
  ctx.lineTo(-4.4 * scale, 4.5 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(0, -0.4 * scale, 1.5 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ==================================================
// 1. 左上角实时室内雷达小地图（进入任意室内后自动替代室外雷达）
// ==================================================
export function drawIndoorMinimap({
  ctx,
  canvas,
  indoorCtx,
  player,
  remotes = [],
}) {
  if (!ctx || !canvas || !indoorCtx) return;
  const { spec, floor } = indoorCtx;
  const isLight = _isLightIndoorTheme();
  const plan = getIndoorFloorPlan(spec, floor);
  const planCanvas = getIndoorFloorCanvas(spec, floor, isLight);
  const pb = getFloorPaddedBounds(floor);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssSize = Math.max(90, Math.round(canvas.clientWidth || 124));
  const targetSize = Math.round(cssSize * dpr);
  if (canvas.width !== targetSize || canvas.height !== targetSize) {
    canvas.width = targetSize;
    canvas.height = targetSize;
  }

  const W = cssSize;
  const H = cssSize;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 根据建筑尺幅智能取景范围（既能看清走廊与两侧房间门号，又不至于过小/过糊）
  const defaultSpan = Number.isFinite(floor.minimapSpan)
    ? floor.minimapSpan
    : Math.min(48, Math.max(24, Math.min(pb.w, pb.d) * 1.05));
  const radarSpan = defaultSpan;
  const halfSpan = radarSpan * 0.5;

  // 若某个维度小于雷达视口，则居中显示该维度，否则平滑钳制在楼层边界内跟随玩家
  const viewMinX = pb.w <= radarSpan
    ? (pb.minX + pb.maxX) * 0.5 - halfSpan
    : THREE.MathUtils.clamp(player.position.x - halfSpan, pb.minX, pb.maxX - radarSpan);
  const viewMinZ = pb.d <= radarSpan
    ? (pb.minZ + pb.maxZ) * 0.5 - halfSpan
    : THREE.MathUtils.clamp(player.position.z - halfSpan, pb.minZ, pb.maxZ - radarSpan);

  // 背景底幕
  ctx.fillStyle = isLight ? '#eef3f8' : '#0f2432';
  ctx.fillRect(0, 0, W, H);

  // 将高清室内底图按当前视口映射到小地图（处理小于 radarSpan 的外围留白）
  const dx = ((pb.minX - viewMinX) / radarSpan) * W;
  const dy = ((pb.minZ - viewMinZ) / radarSpan) * H;
  const dw = (pb.w / radarSpan) * W;
  const dh = (pb.d / radarSpan) * H;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(planCanvas, 0, 0, planCanvas.width, planCanvas.height, dx, dy, dw, dh);

  const px = THREE.MathUtils.clamp(((player.position.x - viewMinX) / radarSpan) * W, 8, W - 8);
  const py = THREE.MathUtils.clamp(((player.position.z - viewMinZ) / radarSpan) * H, 8, H - 8);

  // 附近房间/设施标签（避让左上楼层徽章、右上 N 指北标与主角箭标）
  const placed = [
    { x0: 0, y0: 0, x1: 68, y1: 21 },
    { x0: W - 22, y0: 0, x1: W, y1: 22 },
    { x0: px - 10, y0: py - 10, x1: px + 10, y1: py + 10 },
  ];
  const pois = (plan && Array.isArray(plan.pois)) ? plan.pois : [];
  let labelCount = 0;
  const maxLabels = cssSize >= 115 ? 7 : 5;

  // 按优先级 + 距玩家距离排序，优先标出离玩家最近的设施与寝室号
  const sortedPois = pois
    .map((p) => ({
      p,
      dist: Math.hypot(p.lx - player.position.x, p.lz - player.position.z),
      prio: p.cat === 'exit' ? 0 : (p.tier === 1 ? 1 : 2),
    }))
    .sort((a, b) => (a.prio !== b.prio ? a.prio - b.prio : a.dist - b.dist));

  for (let i = 0; i < sortedPois.length && labelCount < maxLabels; i++) {
    const { p } = sortedPois[i];
    const rx = ((p.lx - viewMinX) / radarSpan) * W;
    const ry = ((p.lz - viewMinZ) / radarSpan) * H;
    if (rx < 6 || rx > W - 6 || ry < 14 || ry > H - 6) continue;
    const txt = tr(p.shortLabel || p.label);
    const isImportant = p.tier === 1 || p.cat === 'exit';
    ctx.font = `${isImportant ? 800 : 700} ${isImportant ? 8.6 : 7.9}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    const tw = ctx.measureText(txt).width;
    const lx = THREE.MathUtils.clamp(rx, tw * 0.5 + 3, W - tw * 0.5 - 3);
    const ly = THREE.MathUtils.clamp(ry, 14, H - 7);
    const bx0 = lx - tw * 0.5 - 1.5;
    const bx1 = lx + tw * 0.5 + 1.5;
    const by0 = ly - 5.2;
    const by1 = ly + 5.2;
    let hit = false;
    for (let k = 0; k < placed.length; k++) {
      const b = placed[k];
      if (bx0 < b.x1 && bx1 > b.x0 && by0 < b.y1 && by1 > b.y0) { hit = true; break; }
    }
    if (hit) continue;
    placed.push({ x0: bx0, y0: by0, x1: bx1, y1: by1 });
    labelCount++;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = p.cat === 'exit' ? '#064e3b' : '#1b2b36';
    ctx.lineWidth = 2.2;
    ctx.strokeText(txt, lx, ly);
    ctx.fillStyle = p.cat === 'exit' ? '#6ee7b7' : (p.cat === 'bath' ? '#bae6fd' : (p.cat === 'stair' ? '#ddd6fe' : '#ffffff'));
    ctx.fillText(txt, lx, ly);
    ctx.restore();
  }

  // 同楼层在线玩家蓝点
  const floorY = Number.isFinite(floor.y) ? floor.y : player.position.y;
  for (const rp of remotes) {
    if (rp.x < pb.minX || rp.x > pb.maxX || rp.z < pb.minZ || rp.z > pb.maxZ) continue;
    if (Number.isFinite(rp.y) && Math.abs(rp.y - floorY) > 1.9) continue;
    const rx = ((rp.x - viewMinX) / radarSpan) * W;
    const ry = ((rp.z - viewMinZ) / radarSpan) * H;
    if (rx < -4 || rx > W + 4 || ry < -4 || ry > H + 4) continue;
    ctx.fillStyle = '#5cd8f8';
    ctx.strokeStyle = '#0f2433';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(rx, ry, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 主角方向箭标
  drawPlayerArrow(ctx, px, py, player.facingYaw, 0.96);

  // 左上角极简室内楼层胶囊徽章（如「7公寓 1F」「知行北 2F」）
  ctx.save();
  const shortName = tr(spec.shortName || spec.buildingName || '室内');
  const badgeText = `${shortName} ${floor.id}`;
  ctx.font = '800 8.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  const btw = ctx.measureText(badgeText).width;
  const bw = Math.min(W - 28, btw + 10);
  const bh = 15;
  ctx.fillStyle = 'rgba(11, 28, 40, 0.84)';
  ctx.strokeStyle = 'rgba(98, 220, 255, 0.58)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(4, 4, bw, bh, 3.5);
  else ctx.rect(4, 4, bw, bh);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a5f3fc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 9, 4 + bh * 0.5 + 0.4, bw - 8);
  ctx.restore();

  // 右上角极简 N 指北标
  ctx.save();
  ctx.fillStyle = 'rgba(11, 28, 40, 0.78)';
  ctx.strokeStyle = 'rgba(148, 222, 248, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(W - 12, 12, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8be9ff';
  ctx.font = '800 8.5px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', W - 12, 12.4);
  ctx.restore();
}

// ==================================================
// 2. 全屏交互式室内平面图渲染（支持多楼层预览、分类筛选、缩放拖拽、点击房间传送）
// ==================================================
export function drawIndoorBigMap({
  ctx,
  canvas,
  metrics: m,
  spec,
  floor,
  isCurrentFloor,
  player,
  remotes = [],
  activeFilter = 'all',
  camZoom = 1.0,
  camPanX = 0,
  camPanY = 0,
  hoveredPin = null,
  hoveredCursor = null,
  zoomDockEl = null,
  gtaBarEl = null,
  isMobileTouch = false,
}) {
  if (!ctx || !canvas || !spec || !floor) return { renderedPins: [], planRect: null };
  const isLight = _isLightIndoorTheme();
  const plan = getIndoorFloorPlan(spec, floor);
  const planCanvas = getIndoorFloorCanvas(spec, floor, isLight);
  const pb = getFloorPaddedBounds(floor);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(m.cssW * dpr);
  const targetH = Math.round(m.cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1) 全屏建筑图纸底幕（亮色柔白雾蓝 / 深色深青）
  const bgGrad = ctx.createRadialGradient(m.centerX, m.centerY, 40, m.centerX, m.centerY, Math.max(m.cssW, m.cssH) * 0.72);
  if (isLight) {
    bgGrad.addColorStop(0, '#f4f8fc');
    bgGrad.addColorStop(0.58, '#e8f0f7');
    bgGrad.addColorStop(1, '#dce6f1');
  } else {
    bgGrad.addColorStop(0, '#10293a');
    bgGrad.addColorStop(0.58, '#091a26');
    bgGrad.addColorStop(1, '#06111a');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, m.cssW, m.cssH);

  // 细工程网格
  ctx.save();
  ctx.strokeStyle = isLight ? 'rgba(38, 100, 172, 0.055)' : 'rgba(116, 198, 232, 0.05)';
  ctx.lineWidth = 1;
  const gridStep = 44;
  ctx.beginPath();
  for (let gx = (m.centerX % gridStep); gx < m.cssW; gx += gridStep) {
    ctx.moveTo(gx, 0); ctx.lineTo(gx, m.cssH);
  }
  for (let gy = (m.centerY % gridStep); gy < m.cssH; gy += gridStep) {
    ctx.moveTo(0, gy); ctx.lineTo(m.cssW, gy);
  }
  ctx.stroke();
  ctx.restore();

  const drawW = m.baseW * camZoom;
  const drawH = m.baseH * camZoom;
  const drawX = m.centerX - drawW * 0.5 + camPanX;
  const drawY = m.centerY - drawH * 0.5 + camPanY;
  const pxPerMeter = drawW / pb.w;

  const worldToScreen = (wx, wz) => [
    drawX + ((wx - pb.minX) / pb.w) * drawW,
    drawY + ((wz - pb.minZ) / pb.d) * drawH,
  ];

  // 2) 建筑平面图圆角外框 + 高清底图
  const rim = Math.max(8, Math.min(18, (m.isNarrow ? 9 : 12) * Math.sqrt(camZoom)));
  const outerX = drawX - rim;
  const outerY = drawY - rim;
  const outerW = drawW + rim * 2;
  const outerH = drawH + rim * 2;
  const outerR = Math.min(16, Math.max(8, 12 * Math.sqrt(camZoom)));
  const innerR = Math.min(8, Math.max(4, 6 * Math.sqrt(camZoom)));

  ctx.save();
  ctx.fillStyle = isLight ? '#dfe8f2' : '#072230';
  ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(98, 220, 255, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(outerX, outerY, outerW, outerH, outerR);
  else ctx.rect(outerX, outerY, outerW, outerH);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(drawX, drawY, drawW, drawH, innerR);
  else ctx.rect(drawX, drawY, drawW, drawH);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(planCanvas, drawX, drawY, drawW, drawH);

  if (activeFilter !== 'all') {
    ctx.fillStyle = 'rgba(7, 22, 34, 0.24)';
    ctx.fillRect(drawX, drawY, drawW, drawH);
  }
  ctx.restore();

  // 3) 楼层标题水印标头（位于平面图框外正上方，紧凑无遮挡）
  const floorDispName = sanitizeIndoorText(floor.name || floor.id) || floor.id;
  const titleText = `${tr(spec.buildingName || '室内空间')} · ${tr(floorDispName)}${isCurrentFloor ? '（当前楼层）' : ''}`;
  ctx.save();
  ctx.font = `800 ${m.isNarrow ? 11.5 : 12.5}px "Microsoft YaHei", "PingFang SC", sans-serif`;
  const titleW = ctx.measureText(titleText).width + 20;
  const titleH = 24;
  const titleX = THREE.MathUtils.clamp(outerX + 2, m.padL, m.cssW - titleW - 12);
  const titleY = Math.max(m.topbarB + 10, outerY - titleH - 8);
  ctx.fillStyle = 'rgba(9, 26, 38, 0.88)';
  ctx.strokeStyle = 'rgba(98, 220, 255, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(titleX, titleY, titleW, titleH, 5);
  else ctx.rect(titleX, titleY, titleW, titleH);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#dff6ff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleText, titleX + 10, titleY + titleH * 0.5 + 0.5);
  ctx.restore();

  // 4) 同楼层在线玩家蓝点
  const floorY = Number.isFinite(floor.y) ? floor.y : 0;
  for (const rp of remotes) {
    if (rp.x < pb.minX || rp.x > pb.maxX || rp.z < pb.minZ || rp.z > pb.maxZ) continue;
    if (Number.isFinite(rp.y) && Math.abs(rp.y - floorY) > 1.9) continue;
    const [rx, ry] = worldToScreen(rp.x, rp.z);
    if (rx < -12 || rx > m.cssW + 12 || ry < -12 || ry > m.cssH + 12) continue;
    ctx.fillStyle = '#5cd8f8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, ry, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5) 房间与设施标注（含悬停高亮与分类筛选高亮）
  const renderedPins = [];
  const placedBoxes = [];
  let meX = -9999, meY = -9999;
  if (isCurrentFloor) {
    [meX, meY] = worldToScreen(player.position.x, player.position.z);
    placedBoxes.push({ x0: meX - 13, y0: meY - 13, x1: meX + 13, y1: meY + 13 });
  }

  const allPois = (plan && Array.isArray(plan.pois)) ? plan.pois : [];
  const visiblePois = activeFilter === 'all'
    ? allPois
    : allPois.filter((p) => p.cat === activeFilter);

  const filterMeta = INDOOR_FILTERS.find((f) => f.id === activeFilter);
  const zoomFontBoost = Math.min(1.26, Math.pow(Math.max(0.95, camZoom), 0.30));

  // 先绘出口与核心设施(tier 1)，再绘房间号(tier 2)
  const ordered = [
    ...visiblePois.filter((p) => p.cat === 'exit'),
    ...visiblePois.filter((p) => p.cat !== 'exit' && p.tier === 1),
    ...visiblePois.filter((p) => p.cat !== 'exit' && p.tier !== 1),
  ];

  for (const item of ordered) {
    const [sx, sy] = worldToScreen(item.lx, item.lz);
    if (sx < drawX - 24 || sx > drawX + drawW + 24 || sy < drawY - 24 || sy > drawY + drawH + 24) continue;

    const isHovered = !!(hoveredPin && hoveredPin.label === item.label && Math.abs((hoveredPin.lx ?? 0) - item.lx) < 0.01 && Math.abs((hoveredPin.lz ?? 0) - item.lz) < 0.01);
    const isRoomNum = item.cat === 'room' && item.tier === 2;
    const isExit = item.cat === 'exit';
    const dispLabel = tr(item.label);

    const baseFs = isRoomNum
      ? (m.isNarrow ? 8.2 : 9.4)
      : (isExit ? (m.isNarrow ? 10.0 : 11.2) : (m.isNarrow ? 9.2 : 10.4));
    const fs = Number((baseFs * zoomFontBoost).toFixed(1));
    ctx.font = `${isRoomNum ? 700 : 800} ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    const tw = ctx.measureText(dispLabel).width;

    const showPinDot = !isRoomNum || activeFilter !== 'all' || isHovered;
    const pinR = isExit ? 4.2 : (showPinDot ? (m.isNarrow ? 2.8 : 3.2) : 0);
    const gap = showPinDot ? 3.0 : 0;
    const totalW = (showPinDot ? (pinR * 2 + gap) : 0) + tw;
    const totalH = Math.max(fs + 2.4, pinR * 2 + 2);

    let cx = THREE.MathUtils.clamp(sx, drawX + totalW * 0.5 + 3, drawX + drawW - totalW * 0.5 - 3);
    let cy = THREE.MathUtils.clamp(sy, drawY + totalH * 0.5 + 3, drawY + drawH - totalH * 0.5 - 3);

    const collides = (tx, ty, pad) => {
      const bx0 = tx - totalW * 0.5 - 0.5;
      const bx1 = tx + totalW * 0.5 + 0.5;
      const by0 = ty - totalH * 0.5 - 0.5;
      const by1 = ty + totalH * 0.5 + 0.5;
      for (let k = 0; k < placedBoxes.length; k++) {
        const b = placedBoxes[k];
        if (bx0 < b.x1 + pad && bx1 > b.x0 - pad && by0 < b.y1 + pad && by1 > b.y0 - pad) return true;
      }
      return false;
    };

    const forceShow = activeFilter !== 'all' || isExit || isHovered;
    if (!isHovered && collides(cx, cy, isRoomNum ? 0.2 : 0.6)) {
      const shifts = isRoomNum
        ? [[0, -8], [0, 8], [-8, 0], [8, 0]]
        : [[0, -12], [0, 12], [-18, 0], [18, 0], [0, -20], [0, 20]];
      let ok = false;
      for (const [ox, oy] of shifts) {
        const nx = THREE.MathUtils.clamp(cx + ox, drawX + totalW * 0.5 + 3, drawX + drawW - totalW * 0.5 - 3);
        const ny = THREE.MathUtils.clamp(cy + oy, drawY + totalH * 0.5 + 3, drawY + drawH - totalH * 0.5 - 3);
        if (!collides(nx, ny, 0.2)) {
          cx = nx; cy = ny; ok = true; break;
        }
      }
      if (!ok && !forceShow) {
        // 即使文字暂时避让未画，仍保留可点击热点（小圆点点击传送）
        renderedPins.push({ ...item, x: sx, y: sy, r: Math.max(10, pxPerMeter * 1.4) });
        continue;
      }
    }

    placedBoxes.push({
      x0: cx - totalW * 0.5 - 0.5,
      y0: cy - totalH * 0.5 - 0.5,
      x1: cx + totalW * 0.5 + 0.5,
      y1: cy + totalH * 0.5 + 0.5,
    });

    const catColor = (activeFilter !== 'all' && filterMeta?.accent)
      ? filterMeta.accent
      : (INDOOR_CAT_COLORS[item.cat] || '#2563eb');

    ctx.save();
    // 悬停或出口胶囊底衬
    if (isHovered || isExit) {
      const padX = isExit ? 7 : 6;
      const padY = 3.5;
      const bw = totalW + padX * 2;
      const bh = totalH + padY * 2;
      ctx.fillStyle = isExit
        ? (isHovered ? 'rgba(5, 150, 105, 0.96)' : 'rgba(6, 95, 70, 0.92)')
        : 'rgba(13, 33, 46, 0.94)';
      ctx.strokeStyle = isExit ? '#6ee7b7' : '#62dcff';
      ctx.lineWidth = isHovered ? 1.8 : 1.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - bw * 0.5, cy - bh * 0.5, bw, bh, 4);
      else ctx.rect(cx - bw * 0.5, cy - bh * 0.5, bw, bh);
      ctx.fill();
      ctx.stroke();
    }

    const pinX = cx - totalW * 0.5 + pinR;
    const textX = showPinDot ? (pinX + pinR + gap) : cx;

    if (showPinDot) {
      ctx.fillStyle = isExit ? '#34d399' : catColor;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pinX, cy, pinR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.textAlign = showPinDot ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    if (isExit || isHovered) {
      ctx.fillStyle = isHovered ? '#fff6c4' : '#ecfdf5';
      ctx.fillText(dispLabel, textX, cy + 0.5);
    } else if (isRoomNum) {
      // 房间号直接以深石板印刷体嵌在浅色房间内（高清建筑图质感，极高可读性）
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.strokeText(dispLabel, textX, cy + 0.5);
      ctx.fillStyle = '#243440';
      ctx.fillText(dispLabel, textX, cy + 0.5);
    } else {
      ctx.strokeStyle = '#1f2d38';
      ctx.lineWidth = 2.5;
      ctx.strokeText(dispLabel, textX, cy + 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(dispLabel, textX, cy + 0.5);
    }
    ctx.restore();

    renderedPins.push({
      ...item,
      x: cx,
      y: cy,
      r: Math.max(13, Math.min(28, totalW * 0.55)),
    });
  }

  // 6) 当前楼层主角方向箭标
  if (isCurrentFloor && meX >= -24 && meX <= m.cssW + 24 && meY >= -24 && meY <= m.cssH + 24) {
    drawPlayerArrow(ctx, meX, meY, player.facingYaw, 1.32);
  }

  // 7) 平面图右上角 N 指北标
  const compX = Math.min(m.cssW - 22 - (m.saR || 0), outerX + outerW - 18);
  const compY = Math.max(m.padT + 4, outerY + 18);
  ctx.save();
  ctx.fillStyle = 'rgba(11, 28, 40, 0.84)';
  ctx.beginPath();
  ctx.arc(compX, compY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8be9ff';
  ctx.font = '800 11.5px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', compX, compY + 0.5);
  ctx.restore();

  // 8) 缩放控制坞停靠
  if (zoomDockEl) {
    const dockW = zoomDockEl.offsetWidth || (m.isMobilePortrait ? 118 : (m.isNarrow ? 38 : 42));
    const dockH = zoomDockEl.offsetHeight || (m.isMobilePortrait ? 34 : (m.isNarrow ? 94 : 104));
    if (m.isMobilePortrait) {
      const gtaTop = (gtaBarEl && gtaBarEl.offsetTop > 0) ? gtaBarEl.offsetTop : (m.cssH - 68);
      const dockLeft = Math.min(m.cssW - dockW - 10 - (m.saR || 0), Math.max(10 + (m.saL || 0), outerX + outerW - dockW));
      const dockTop = Math.min(gtaTop - dockH - 10, Math.max(m.padT, outerY + outerH + 10));
      zoomDockEl.style.left = `${Math.round(dockLeft)}px`;
      zoomDockEl.style.top = `${Math.round(dockTop)}px`;
    } else {
      const maxRightEdge = m.cssW - 14 - (m.saR || 0);
      const idealLeft = outerX + outerW + 10;
      const dockLeft = (idealLeft + dockW <= maxRightEdge)
        ? Math.max(m.padL + 10, idealLeft)
        : Math.min(maxRightEdge - dockW, Math.max(m.padL + 6, outerX + outerW - dockW - 8));
      const dockTop = Math.min(m.cssH - dockH - 16, Math.max(54, m.padT + 8, outerY + outerH - dockH));
      zoomDockEl.style.left = `${Math.round(dockLeft)}px`;
      zoomDockEl.style.top = `${Math.round(dockTop)}px`;
    }
  }

  // 9) 左下角建筑比例尺 + 色彩图例（桌面/横屏展示，零遮挡）
  if (!m.isMobilePortrait) {
    const scaleMeters = pxPerMeter >= 18 ? 5 : (pxPerMeter >= 8 ? 10 : 20);
    const scalePx = scaleMeters * pxPerMeter;
    const legX = Math.max(m.padL, outerX + 4);
    const legY = Math.min(m.cssH - 18, outerY + outerH + 22);
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(legX, legY - 4);
    ctx.lineTo(legX, legY);
    ctx.lineTo(legX + scalePx, legY);
    ctx.lineTo(legX + scalePx, legY - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(206, 238, 252, 0.9)';
    ctx.font = '700 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${scaleMeters} m`, legX + scalePx * 0.5, legY - 3);

    // 简洁图例色块
    const legendItems = plan?.legend || [
      { color: '#ebe5d8', label: '走廊/公共' },
      { color: '#f5ecdc', label: '房间' },
      { color: '#c8e4ea', label: '洗浴/卫生' },
      { color: '#cad9e8', label: '楼梯' },
      { color: '#34d399', label: '出入口' },
    ];
    let lx = legX + scalePx + 18;
    ctx.font = '600 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const li of legendItems) {
      if (lx + 68 > m.cssW - 60) break;
      ctx.fillStyle = li.color;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.8;
      ctx.fillRect(lx, legY - 8, 9, 9);
      ctx.strokeRect(lx, legY - 8, 9, 9);
      ctx.fillStyle = 'rgba(206, 238, 252, 0.86)';
      const lbl = tr(li.label);
      ctx.fillText(lbl, lx + 13, legY - 3.2);
      lx += 13 + ctx.measureText(lbl).width + 12;
    }
    ctx.restore();
  }

  // 10) 底部悬停交互提示
  if (hoveredPin || hoveredCursor) {
    let tipText = isMobileTouch
      ? '点按平面图任意位置即可室内传送 · 双指缩放 / 拖拽平移'
      : '点击平面图任意房间或走廊即可传送 · 滚轮缩放 / 拖拽平移';
    if (hoveredPin) {
      if (hoveredPin.exitDest) {
        tipText = `点击离开室内 · ${tr(hoveredPin.label)}${hoveredPin.sub ? `（${tr(hoveredPin.sub)}）` : ''}`;
      } else {
        const sub = hoveredPin.sub ? ` · ${tr(hoveredPin.sub)}` : '';
        tipText = `点击传送至 · ${floor.id} ${tr(hoveredPin.label)}${sub}`;
      }
    }
    ctx.save();
    ctx.font = '700 11.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    const tw = ctx.measureText(tipText).width;
    const bw = tw + 22;
    const bh = 25;
    const bx = m.centerX - bw * 0.5;
    const by = m.cssH - bh - 12;
    ctx.fillStyle = 'rgba(10, 26, 38, 0.90)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 6);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.fillStyle = '#e8f8ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tipText, m.centerX, by + bh * 0.5 + 0.5);
    ctx.restore();
  }

  return {
    renderedPins,
    planRect: { drawX, drawY, drawW, drawH, pb },
  };
}
