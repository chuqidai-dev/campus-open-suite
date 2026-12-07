/**
 * @campus-suite/map-system — Generic Open-Source Geo/POI Map Schema
 *
 * Zero school-specific hardcoding. Ships with clean neutral presets aligned to `maps/starter-template/`,
 * while exporting the full schema helpers consumed by `campus-map-ui.js`.
 */
import { MAP_BOUNDS as STARTER_BOUNDS, MAP_TELEPORTS as STARTER_TELEPORTS } from '../maps/starter-template/starter-config.js';

export const MAP_PARCEL_BOUNDS = { ...STARTER_BOUNDS };
export const MAP_PARCEL_W = MAP_PARCEL_BOUNDS.maxX - MAP_PARCEL_BOUNDS.minX;
export const MAP_PARCEL_D = MAP_PARCEL_BOUNDS.maxZ - MAP_PARCEL_BOUNDS.minZ;

export const GTA_MAP_FILTERS = [
  { id: 'all', label: '全部', icon: '🗺️' },
  { id: 'academic', label: '教学科研', icon: '🏛️' },
  { id: 'library', label: '图书场馆', icon: '📚' },
  { id: 'sports', label: '运动活力', icon: '🏃' },
  { id: 'park', label: '公园水岸', icon: '🌿' },
  { id: 'events', label: '校园活动', icon: '✨' },
];

export const MAP_CAT_STYLE = {
  academic: { color: '#3b82f6', bg: 'rgba(59,130,246,0.18)', label: '教学科研' },
  library: { color: '#0ea5e9', bg: 'rgba(14,165,233,0.18)', label: '图书场馆' },
  sports: { color: '#f59e0b', bg: 'rgba(245,158,11,0.18)', label: '运动活力' },
  park: { color: '#10b981', bg: 'rgba(16,185,129,0.18)', label: '公园水岸' },
  events: { color: '#ec4899', bg: 'rgba(236,72,153,0.18)', label: '校园活动' },
};

export const OVERVIEW_LANDMARKS = [
  { id: 'south_gate', name: '南主门广场', category: 'academic', x: 0, z: 74, teleport: 'southGate' },
  { id: 'central_hall', name: '中心主教学楼', category: 'academic', x: 0, z: -26, teleport: 'centralHall' },
  { id: 'west_library', name: '湖畔图书馆', category: 'library', x: -46, z: -8, teleport: 'westLibrary' },
  { id: 'east_studio', name: '创新工坊楼', category: 'academic', x: 46, z: -8, teleport: 'eastStudio' },
  { id: 'water_park', name: '镜湖亲水公园', category: 'park', x: 0, z: 24, teleport: 'waterPark' },
  { id: 'sports_field', name: '标准运动场', category: 'sports', x: 48, z: 48, teleport: 'sportsField' },
];

export const CATEGORY_POIS = {
  academic: OVERVIEW_LANDMARKS.filter((l) => l.category === 'academic'),
  library: OVERVIEW_LANDMARKS.filter((l) => l.category === 'library'),
  sports: OVERVIEW_LANDMARKS.filter((l) => l.category === 'sports'),
  park: OVERVIEW_LANDMARKS.filter((l) => l.category === 'park'),
};

export const MAP_ROAD_LABELS = [
  { name: '主轴大道', x: 0, z: 48, rot: 0 },
  { name: '环湖林荫道', x: -24, z: 16, rot: -0.3 },
];

export const EVENT_VENUE_PRESETS = Object.fromEntries(
  OVERVIEW_LANDMARKS.map((lm) => [lm.id, { id: lm.id, name: lm.name, x: lm.x, z: lm.z, campus: 'starter-template' }])
);

export const REAL_CAMPUS_EVENTS_FALLBACK = [
  {
    id: 'demo-evt-1',
    campusId: 'starter-template',
    poiId: 'central_hall',
    title: '开源 3D 校园引擎与水彩渲染分享会',
    organizer: 'Open Campus Tech Guild',
    category: 'lecture',
    startAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    endAt: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    locationText: '中心主教学楼 · 报告厅',
    x: 0,
    z: -26,
    status: 'approved',
  },
  {
    id: 'demo-evt-2',
    campusId: 'starter-template',
    poiId: 'water_park',
    title: '湖畔草坪日落音乐与像素换装游园会',
    organizer: 'Student Arts Collective',
    category: 'club',
    startAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    endAt: new Date(Date.now() + 27 * 3600 * 1000).toISOString(),
    locationText: '镜湖亲水公园 · 东木挑台',
    x: 0,
    z: 24,
    status: 'approved',
  },
  {
    id: 'demo-evt-3',
    campusId: 'starter-template',
    poiId: 'sports_field',
    title: '秋季校园荧光夜跑打卡活动',
    organizer: 'Athletics Association',
    category: 'sports',
    startAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    endAt: new Date(Date.now() + 50 * 3600 * 1000).toISOString(),
    locationText: '标准运动场 · 跑道起点',
    x: 48,
    z: 48,
    status: 'approved',
  },
];

export function resolveVenuePreset(venueKeyOrText) {
  if (!venueKeyOrText) return EVENT_VENUE_PRESETS.central_hall;
  const k = String(venueKeyOrText).trim();
  if (EVENT_VENUE_PRESETS[k]) return EVENT_VENUE_PRESETS[k];
  const hit = Object.values(EVENT_VENUE_PRESETS).find((v) => k.includes(v.name));
  return hit || EVENT_VENUE_PRESETS.central_hall;
}

export function formatDateKey(dateLike = new Date()) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getCampusEventGroups(events = REAL_CAMPUS_EVENTS_FALLBACK) {
  const map = new Map();
  for (const ev of (events || [])) {
    const key = formatDateKey(ev.startAt || new Date());
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(ev);
  }
  return [...map.entries()].map(([date, items]) => ({ date, items }));
}

export function getEventRangeSubtitle(range = 'week') {
  if (range === 'today') return '今日校园活动';
  if (range === 'month') return '本月校园活动';
  return '本周校园活动';
}

export function getEventRangeCounts(events = REAL_CAMPUS_EVENTS_FALLBACK) {
  const total = (events || []).length;
  return { today: Math.min(1, total), week: total, month: total };
}

export { STARTER_TELEPORTS };
