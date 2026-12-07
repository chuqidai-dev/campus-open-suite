/**
 * @campus-suite/avatar-studio — Plug-and-Play Community Outfit Registry
 *
 * Allows contributors to drop a single JSON file into `packages/avatar-studio/outfits/<id>.json`
 * without ever editing the 7,000-line core `character.js`.
 */
import {
  CAMPUS_13_OUTFITS,
  OUTFIT_DEFAULTS,
  buildCampusOutfit,
} from './character.js';

const BUILTIN_NAMES = [
  '棒球校队夹克', '红帽卫衣百褶裙', '橄榄工装渔夫帽', '海军水手校服',
  '学院格纹西装', '暖橙条纹毛衣', '晴空短袖T恤', '深蓝风衣围巾',
  '学院绿棒球帽', '学院针织开衫', '紫调潮酷运动服', '白大褂实验服',
  '亮黄连帽卫衣', '经典热血校服',
];

const CUSTOM_OUTFITS = new Map();

function sanitizeHex(val, fallback = '') {
  if (typeof val !== 'string') return fallback;
  const s = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

export function registerOutfit(def) {
  if (!def || !def.id || !def.cfg || typeof def.cfg !== 'object') {
    throw new Error('registerOutfit requires { id, cfg }');
  }
  const id = String(def.id).trim().toLowerCase();
  if (!id || !/^[a-z0-9_-]{2,48}$/.test(id)) {
    throw new Error(`Invalid outfit id "${def.id}" (use lowercase letters, digits, - or _)`);
  }
  const raw = def.cfg;
  const cfg = {
    ...OUTFIT_DEFAULTS,
    hdCharId: undefined, // Must remain undefined so applyPixelHumanOutfit uses custom fields directly
    hairStyle: typeof raw.hairStyle === 'string' ? raw.hairStyle : OUTFIT_DEFAULTS.hairStyle,
    hairColor: sanitizeHex(raw.hairColor, OUTFIT_DEFAULTS.hairColor),
    capColor: sanitizeHex(raw.capColor, OUTFIT_DEFAULTS.capColor),
    beanieColor: sanitizeHex(raw.beanieColor, OUTFIT_DEFAULTS.beanieColor),
    shirtColor: sanitizeHex(raw.shirtColor, OUTFIT_DEFAULTS.shirtColor),
    sleeveColor: sanitizeHex(raw.sleeveColor, ''),
    stripeColor: sanitizeHex(raw.stripeColor, ''),
    pantsColor: sanitizeHex(raw.pantsColor, OUTFIT_DEFAULTS.pantsColor),
    shoeColor: sanitizeHex(raw.shoeColor, OUTFIT_DEFAULTS.shoeColor),
    skirt: Boolean(raw.skirt),
    longCoat: Boolean(raw.longCoat),
    glasses: Boolean(raw.glasses),
    plaid: Boolean(raw.plaid),
    shortSleeve: Boolean(raw.shortSleeve),
    sleeveless: Boolean(raw.sleeveless),
    collarColor: sanitizeHex(raw.collarColor, ''),
    scarfColor: sanitizeHex(raw.scarfColor, ''),
    headbandColor: sanitizeHex(raw.headbandColor, ''),
    backpack: Boolean(raw.backpack),
    packColor: sanitizeHex(raw.packColor, OUTFIT_DEFAULTS.packColor),
  };
  const entry = {
    id,
    name: String(def.name || id),
    author: String(def.author || 'Community'),
    description: String(def.description || ''),
    source: 'community',
    cfg,
  };
  CUSTOM_OUTFITS.set(id, entry);
  return entry;
}

export function listAllOutfits() {
  const builtins = CAMPUS_13_OUTFITS.map((o, i) => ({
    id: o.id,
    name: BUILTIN_NAMES[i] || o.id,
    author: 'Core',
    description: '',
    source: 'builtin',
    hdCharId: o.hdCharId,
    cfg: o.cfg,
  }));
  return [...builtins, ...CUSTOM_OUTFITS.values()];
}

export function buildAnyOutfit(indexOrId = 0, custom = {}) {
  const all = listAllOutfits();
  let entry = null;
  if (typeof indexOrId === 'string') {
    entry = all.find((o) => o.id === indexOrId.toLowerCase()) || all[0];
  } else {
    const idx = (((Number(indexOrId) || 0) % all.length) + all.length) % all.length;
    entry = all[idx];
  }
  if (!entry) return buildCampusOutfit(0, custom);
  if (entry.source === 'builtin') {
    return buildCampusOutfit(entry.hdCharId, custom);
  }
  const out = { ...entry.cfg, hdCharId: undefined };
  if (custom.customHairColor) {
    const isHat = out.hairStyle === 'cap' || out.hairStyle === 'bucket' || out.hairStyle === 'beanie';
    if (isHat) {
      out.capColor = custom.customHairColor;
      out.beanieColor = custom.customHairColor;
    } else {
      out.hairColor = custom.customHairColor;
    }
  }
  if (custom.customShirtColor) {
    out.shirtColor = custom.customShirtColor;
    out.sleeveColor = '';
  }
  if (custom.customPantsColor) {
    out.pantsColor = custom.customPantsColor;
  }
  return out;
}

/**
 * Auto-discover drop-in community outfits served by `/api/outfits` (`packages/avatar-studio/outfits/*.json`).
 */
export async function discoverCommunityOutfits(apiUrl = '/api/outfits') {
  try {
    const res = await fetch(apiUrl, { cache: 'no-store' });
    if (!res.ok) return listAllOutfits();
    const data = await res.json();
    const list = Array.isArray(data?.outfits) ? data.outfits : [];
    for (const item of list) {
      try { registerOutfit(item); } catch {}
    }
  } catch {
    // Graceful fallback when running without /api/outfits
  }
  return listAllOutfits();
}
