/**
 * @campus-suite/map-system — Generic Open-Source Geo/POI Map Schema
 *
 * Zero school-specific hardcoding. Aligned 1:1 with `maps/starter-template/starter-plan.js`,
 * while exporting the full schema helpers consumed by `campus-map-ui.js`.
 */
import { MAP_BOUNDS as STARTER_BOUNDS, MAP_TELEPORTS as STARTER_TELEPORTS } from '../maps/starter-template/starter-config.js';

export const MAP_PARCEL_BOUNDS = { ...STARTER_BOUNDS };
export const MAP_PARCEL_W = MAP_PARCEL_BOUNDS.maxX - MAP_PARCEL_BOUNDS.minX;
export const MAP_PARCEL_D = MAP_PARCEL_BOUNDS.maxZ - MAP_PARCEL_BOUNDS.minZ;

export const GTA_MAP_FILTERS = [
  { id: 'all', label: '全览', desc: '全部地标', accent: '#52c8f2' },
  { id: 'study', label: '教学', desc: '教学科研与图书馆', accent: '#38bdf8' },
  { id: 'leisure', label: '休闲', desc: '公园水岸与球场', accent: '#34d399' },
  { id: 'service', label: '服务', desc: '主广场与公共服务', accent: '#e6c268' },
  { id: 'life', label: '生活', desc: '校园活动与社团', accent: '#f472b6' },
];

export const MAP_CAT_STYLE = {
  study: { color: '#38bdf8', bg: 'rgba(56,189,248,0.18)', label: '教学科研' },
  leisure: { color: '#34d399', bg: 'rgba(52,211,153,0.18)', label: '公园运动' },
  service: { color: '#e6c268', bg: 'rgba(230,194,104,0.18)', label: '公共服务' },
  life: { color: '#f472b6', bg: 'rgba(244,114,182,0.18)', label: '校园生活' },
};

export const OVERVIEW_LANDMARKS = [
  { id: 'main_hall', label: '中心图书馆', name: '中心图书馆', tier: 1, category: 'study', lx: 0, lz: -22, x: 0, z: -22, tx: 0, tz: 6, teleport: 'mainHall' },
  { id: 'east_pavilion', label: '文化红砖馆', name: '文化红砖馆', tier: 1, category: 'study', lx: 37, lz: -20, x: 37, z: -20, tx: 37, tz: -6, teleport: 'mainHall' },
  { id: 'main_plaza', label: '中心主广场', name: '中心主广场', tier: 1, category: 'service', lx: 0, lz: 24, x: 0, z: 24, tx: 0, tz: 36, teleport: 'mainPlaza' },
  { id: 'pond_park', label: '镜湖亲水公园', name: '镜湖亲水公园', tier: 1, category: 'leisure', lx: -38, lz: 22, x: -38, z: 22, tx: -24, tz: 22, teleport: 'pondPark' },
  { id: 'east_garden', label: '东曲径花园', name: '东曲径花园', tier: 2, category: 'leisure', lx: 36, lz: 22, x: 36, z: 22, tx: 34, tz: 22, teleport: 'eastGarden' },
  { id: 'basketball', label: '标准篮球场', name: '标准篮球场', tier: 1, category: 'leisure', lx: -46, lz: -22, x: -46, z: -22, tx: -36, tz: -18, teleport: 'sports' },
];

export const CATEGORY_POIS = {
  study: OVERVIEW_LANDMARKS.filter((l) => l.category === 'study'),
  leisure: OVERVIEW_LANDMARKS.filter((l) => l.category === 'leisure'),
  service: OVERVIEW_LANDMARKS.filter((l) => l.category === 'service'),
  life: OVERVIEW_LANDMARKS.filter((l) => l.id === 'main_plaza' || l.id === 'pond_park'),
};

export const MAP_ROAD_LABELS = [
  { name: '南门迎宾大道', x: 0, z: 58, rot: 0 },
  { name: '东环林荫路', x: 58, z: 12, rot: -Math.PI / 2 },
];

export const EVENT_VENUE_PRESETS = Object.fromEntries(
  OVERVIEW_LANDMARKS.map((lm) => [lm.id, { id: lm.id, name: lm.name, x: lm.x, z: lm.z, campus: 'starter-template' }])
);

export function formatDateKey(dateLike = new Date()) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const TODAY = formatDateKey(new Date());
const TOMORROW = formatDateKey(new Date(Date.now() + 86400 * 1000));
const NEXT_WEEK = formatDateKey(new Date(Date.now() + 4 * 86400 * 1000));

export const REAL_CAMPUS_EVENTS_FALLBACK = [
  {
    id: 'demo-evt-1',
    campusId: 'starter-template',
    campus: 'xueyuanlu',
    poiId: 'main_hall',
    title: '开源 3D 校园引擎与水彩渲染分享会',
    subtitle: 'Open Campus Tech Guild · 面向全校开放',
    organizer: 'Open Campus Tech Guild',
    category: 'lecture',
    eventDate: TODAY,
    timeRange: '14:30 - 16:30',
    venue: '中心图书馆 · 学术报告厅',
    locationText: '中心图书馆 · 学术报告厅',
    content: '现场拆解 #768 物理建筑玻璃、零闪烁 CozyTrees 与插卡式多校区扩展机制，欢迎同学自带电脑体验。',
    x: 0,
    z: -10,
    status: 'approved',
  },
  {
    id: 'demo-evt-2',
    campusId: 'starter-template',
    campus: 'xueyuanlu',
    poiId: 'pond_park',
    title: '镜湖日落音乐与 128×128 像素换装游园会',
    subtitle: 'Student Arts Collective · 亲水挑台',
    organizer: 'Student Arts Collective',
    category: 'club',
    eventDate: TOMORROW,
    timeRange: '17:00 - 19:30',
    venue: '镜湖亲水公园 · 东木挑台',
    locationText: '镜湖亲水公园 · 东木挑台',
    content: '黄昏草坪不插电弹唱 + 社区插卡像素校服现场征集评选，参与即保留永久开源署名。',
    x: -22,
    z: 22,
    status: 'approved',
  },
  {
    id: 'demo-evt-3',
    campusId: 'starter-template',
    campus: 'xueyuanlu',
    poiId: 'basketball',
    title: '秋季 3v3 校园篮球友谊赛',
    subtitle: 'Athletics Association · 标准蓝绿球场',
    organizer: 'Athletics Association',
    category: 'sports',
    eventDate: NEXT_WEEK,
    timeRange: '18:30 - 20:30',
    venue: '标准篮球场 · 1 号场地',
    locationText: '标准篮球场 · 1 号场地',
    content: '跨院系自由组队 3v3 友谊赛，欢迎现场围观助威。',
    x: -46,
    z: -22,
    status: 'approved',
  },
];

export function resolveVenuePreset(venueKeyOrText) {
  if (!venueKeyOrText) return EVENT_VENUE_PRESETS.main_hall;
  const k = String(venueKeyOrText).trim();
  if (EVENT_VENUE_PRESETS[k]) return EVENT_VENUE_PRESETS[k];
  const hit = Object.values(EVENT_VENUE_PRESETS).find((v) => k.includes(v.name));
  return hit || EVENT_VENUE_PRESETS.main_hall;
}

export function getCampusEventGroups(range = 'day', events = REAL_CAMPUS_EVENTS_FALLBACK, _now = new Date(), viewCampus = 'xueyuanlu') {
  const list = Array.isArray(events) && events.length ? events : REAL_CAMPUS_EVENTS_FALLBACK;
  const nowKey = formatDateKey(_now || new Date());
  const filtered = list.filter((ev) => {
    if (!ev) return false;
    if (range === 'day') return !ev.eventDate || ev.eventDate === nowKey;
    return true;
  });
  const useList = filtered.length ? filtered : list;
  const byVenue = new Map();
  for (const ev of useList) {
    const vid = ev.poiId || ev.venueId || 'main_hall';
    const preset = EVENT_VENUE_PRESETS[vid] || { id: vid, name: ev.venue || ev.locationText || '中心图书馆', x: ev.x ?? 0, z: ev.z ?? 0 };
    if (!byVenue.has(vid)) {
      byVenue.set(vid, {
        num: byVenue.size + 1,
        venueId: vid,
        venue: preset.name,
        onMap: true,
        campus: viewCampus || 'xueyuanlu',
        x: Number.isFinite(ev.x) ? ev.x : preset.x,
        z: Number.isFinite(ev.z) ? ev.z : preset.z,
        events: [],
      });
    }
    byVenue.get(vid).events.push({
      ...ev,
      badge: ev.badge || (ev.category === 'lecture' ? '讲座' : ev.category === 'sports' ? '运动' : '社团'),
      dateStr: `${ev.eventDate || nowKey} ${ev.timeRange || '14:00-16:00'}`.trim(),
      subVenue: ev.locationText || ev.venue || '',
    });
  }
  return [...byVenue.values()];
}

export function getEventRangeSubtitle(range = 'day') {
  if (range === 'day' || range === 'today') return '今日校园活动';
  if (range === 'month') return '本月校园活动';
  return '本周校园活动';
}

export function getEventRangeCounts(events = REAL_CAMPUS_EVENTS_FALLBACK) {
  const list = Array.isArray(events) ? events : REAL_CAMPUS_EVENTS_FALLBACK;
  const nowKey = formatDateKey(new Date());
  const dayCnt = list.filter((e) => !e.eventDate || e.eventDate === nowKey).length;
  return { day: Math.max(1, dayCnt), today: Math.max(1, dayCnt), week: list.length, month: list.length };
}

export { STARTER_TELEPORTS };
