#!/usr/bin/env node
/**
 * add_whitebox_exclude.mjs — Idempotently add replaced OSM whitebox building IDs to
 * `whiteboxExcludeIds` and optional `vistaClearZones` (clears auto-trees in front of sculpted landmarks)
 * inside both `<id>_spec.json` (if present in local raw_assets/) and `<id>-plan.js`.
 *
 * Usage:
 *   node packages/workflow-tools/src/add_whitebox_exclude.mjs --id=<campus> --exclude=bldg_123,bldg_456 [--vista="x0,z0,x1,z1;..."]
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, MAPS_DIR } from './_env.mjs';

const argv = process.argv.slice(2);
const getArg = (name, def = '') => {
  const pref = `--${name}=`;
  const hit = argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length).trim() : def;
};
const id = getArg('id').toLowerCase();
const excludeList = getArg('exclude').split(',').map((s) => s.trim()).filter(Boolean);
const vistaRaw = getArg('vista');
if (!id) {
  console.error('Usage: node packages/workflow-tools/src/add_whitebox_exclude.mjs --id=<campus> --exclude=id1,id2 [--vista="x0,z0,x1,z1;..."]');
  process.exit(1);
}

const specPath = path.join(REPO_ROOT, 'raw_assets', id, '00_macro', `${id}_spec.json`);
const planPath = path.join(MAPS_DIR, id, `${id}-plan.js`);

const parseVistas = (raw) => {
  if (!raw) return [];
  return raw.split(';').map((s) => s.trim()).filter(Boolean).map((seg) => {
    const nums = seg.split(',').map(Number);
    if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return null;
    return {
      minX: Math.min(nums[0], nums[2]),
      maxX: Math.max(nums[0], nums[2]),
      minZ: Math.min(nums[1], nums[3]),
      maxZ: Math.max(nums[1], nums[3]),
    };
  }).filter(Boolean);
};
const vistaKey = (v) => (
  Array.isArray(v)
    ? v.join(',')
    : (v && typeof v === 'object' ? `${v.minX},${v.minZ},${v.maxX},${v.maxZ}` : '')
);
const vistas = parseVistas(vistaRaw);

if (fs.existsSync(specPath)) {
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const cur = new Set(spec.whiteboxExcludeIds || []);
  for (const e of excludeList) cur.add(e);
  spec.whiteboxExcludeIds = [...cur];
  if (vistas.length) {
    const cv = Array.isArray(spec.vistaClearZones) ? spec.vistaClearZones : [];
    for (const v of vistas) {
      if (!cv.some((x) => vistaKey(x) === vistaKey(v))) cv.push(v);
    }
    spec.vistaClearZones = cv;
  }
  fs.writeFileSync(specPath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
}

if (fs.existsSync(planPath)) {
  let txt = fs.readFileSync(planPath, 'utf8');
  const m = txt.match(/"whiteboxExcludeIds"\s*:\s*\[([^\]]*)\]/);
  if (m) {
    const cur = new Set(JSON.parse(`[${m[1]}]`));
    for (const e of excludeList) cur.add(e);
    txt = txt.replace(/"whiteboxExcludeIds"\s*:\s*\[[^\]]*\]/, `"whiteboxExcludeIds":${JSON.stringify([...cur])}`);
  }
  if (vistas.length) {
    const mv = txt.match(/"vistaClearZones"\s*:\s*\[([^\]]*)\]/);
    if (mv) {
      let cv = [];
      try { cv = JSON.parse(`[${mv[1]}]`); } catch {}
      for (const v of vistas) {
        if (!cv.some((x) => vistaKey(x) === vistaKey(v))) cv.push(v);
      }
      txt = txt.replace(/"vistaClearZones"\s*:\s*\[[^\]]*\]/, `"vistaClearZones":${JSON.stringify(cv)}`);
    }
  }
  fs.writeFileSync(planPath, txt, 'utf8');
}

console.log(`[EXCLUDE OK] ${id}: excluded +${excludeList.length} ids, +${vistas.length} vistaClearZones`);
