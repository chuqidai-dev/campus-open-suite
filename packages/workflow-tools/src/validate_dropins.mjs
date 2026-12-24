#!/usr/bin/env node
/**
 * Drop-In Contribution Validator (validate_dropins.mjs)
 *
 * Mechanically verifies zero-conflict plug-and-play contributions before merge / CI:
 *   1. `packages/map-system/maps/<id>/manifest.json`         — valid JSON, unique id, safe existing entry file
 *   2. `packages/avatar-studio/outfits/<id>.json`            — valid JSON, unique id, valid hex colors & cfg object
 *   3. `packages/minigames-system/plugins/<id>/manifest.json` — valid JSON, unique id, valid category, safe existing entry file
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './_env.mjs';

const errors = [];
let mapCount = 0;
let outfitCount = 0;
let gameCount = 0;

// 1. Validate drop-in campus maps
const mapsRoot = path.join(REPO_ROOT, 'packages', 'map-system', 'maps');
const seenMapIds = new Set();
if (fs.existsSync(mapsRoot)) {
  for (const dirent of fs.readdirSync(mapsRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.') || dirent.name.startsWith('_')) continue;
    const mapDir = path.join(mapsRoot, dirent.name);
    const mfPath = path.join(mapDir, 'manifest.json');
    if (!fs.existsSync(mfPath)) {
      errors.push(`MAP_MISSING_MANIFEST: packages/map-system/maps/${dirent.name}/manifest.json`);
      continue;
    }
    try {
      const m = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
      const id = String(m.id || '').trim().toLowerCase();
      if (!/^[a-z][a-z0-9_-]{1,40}$/.test(id)) {
        errors.push(`MAP_INVALID_ID [${dirent.name}]: "${m.id}"`);
      } else if (seenMapIds.has(id)) {
        errors.push(`MAP_DUPLICATE_ID [${dirent.name}]: "${id}"`);
      } else {
        seenMapIds.add(id);
      }
      if (!m.name || typeof m.name !== 'string') {
        errors.push(`MAP_MISSING_NAME [${dirent.name}]`);
      }
      const entryRel = String(m.entry || './index.js').trim();
      const entryFull = path.resolve(mapDir, entryRel);
      if (!entryFull.startsWith(mapDir + path.sep)) {
        errors.push(`MAP_ENTRY_PATH_ESCAPE [${dirent.name}]: ${entryRel}`);
      } else if (!fs.existsSync(entryFull)) {
        errors.push(`MAP_ENTRY_NOT_FOUND [${dirent.name}]: ${entryRel}`);
      }
      mapCount++;
    } catch (err) {
      errors.push(`MAP_MANIFEST_JSON_ERR [${dirent.name}]: ${err?.message || err}`);
    }
  }
}

// 2. Validate drop-in community outfits
const outfitsRoot = path.join(REPO_ROOT, 'packages', 'avatar-studio', 'outfits');
const seenOutfitIds = new Set();
const HEX_FIELDS = ['hairColor', 'capColor', 'beanieColor', 'shirtColor', 'sleeveColor', 'stripeColor', 'pantsColor', 'shoeColor', 'collarColor', 'scarfColor', 'headbandColor', 'packColor'];
if (fs.existsSync(outfitsRoot)) {
  for (const dirent of fs.readdirSync(outfitsRoot, { withFileTypes: true })) {
    if (!dirent.isFile() || !dirent.name.endsWith('.json') || dirent.name.startsWith('_')) continue;
    const fp = path.join(outfitsRoot, dirent.name);
    try {
      const o = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const id = String(o.id || '').trim().toLowerCase();
      if (!/^[a-z0-9_-]{2,48}$/.test(id)) {
        errors.push(`OUTFIT_INVALID_ID [${dirent.name}]: "${o.id}"`);
      } else if (seenOutfitIds.has(id)) {
        errors.push(`OUTFIT_DUPLICATE_ID [${dirent.name}]: "${id}"`);
      } else {
        seenOutfitIds.add(id);
      }
      if (!o.name || typeof o.name !== 'string') {
        errors.push(`OUTFIT_MISSING_NAME [${dirent.name}]`);
      }
      if (!o.cfg || typeof o.cfg !== 'object' || Array.isArray(o.cfg)) {
        errors.push(`OUTFIT_MISSING_CFG [${dirent.name}]`);
      } else {
        for (const k of HEX_FIELDS) {
          const v = o.cfg[k];
          if (v !== undefined && v !== '' && (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v.trim()))) {
            errors.push(`OUTFIT_BAD_HEX [${dirent.name}].cfg.${k}="${v}"`);
          }
        }
      }
      outfitCount++;
    } catch (err) {
      errors.push(`OUTFIT_JSON_ERR [${dirent.name}]: ${err?.message || err}`);
    }
  }
}

// 3. Validate drop-in gameplay plugins
const gamesRoot = path.join(REPO_ROOT, 'packages', 'minigames-system', 'plugins');
const seenGameIds = new Set();
const VALID_GAME_CATS = new Set(['casual', 'sports', 'quiz', 'music', 'social', 'coop', 'exploration']);
if (fs.existsSync(gamesRoot)) {
  for (const dirent of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.') || dirent.name.startsWith('_')) continue;
    const gameDir = path.join(gamesRoot, dirent.name);
    const mfPath = path.join(gameDir, 'manifest.json');
    if (!fs.existsSync(mfPath)) {
      errors.push(`GAME_MISSING_MANIFEST: packages/minigames-system/plugins/${dirent.name}/manifest.json`);
      continue;
    }
    try {
      const m = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
      const id = String(m.id || '').trim().toLowerCase();
      if (!/^[a-z][a-z0-9_-]{1,40}$/.test(id)) {
        errors.push(`GAME_INVALID_ID [${dirent.name}]: "${m.id}"`);
      } else if (id !== dirent.name.toLowerCase()) {
        errors.push(`GAME_ID_DIR_MISMATCH [${dirent.name}]: manifest.id="${id}" must match folder name`);
      } else if (seenGameIds.has(id)) {
        errors.push(`GAME_DUPLICATE_ID [${dirent.name}]: "${id}"`);
      } else {
        seenGameIds.add(id);
      }
      if (!m.name || typeof m.name !== 'string') {
        errors.push(`GAME_MISSING_NAME [${dirent.name}]`);
      }
      const cat = String(m.category || '').trim().toLowerCase();
      if (!VALID_GAME_CATS.has(cat)) {
        errors.push(`GAME_INVALID_CATEGORY [${dirent.name}]: "${m.category}" (allowed: ${[...VALID_GAME_CATS].join('|')})`);
      }
      const entryRel = String(m.entry || './index.js').trim();
      const entryFull = path.resolve(gameDir, entryRel);
      if (!entryFull.startsWith(gameDir + path.sep)) {
        errors.push(`GAME_ENTRY_PATH_ESCAPE [${dirent.name}]: ${entryRel}`);
      } else if (!fs.existsSync(entryFull)) {
        errors.push(`GAME_ENTRY_NOT_FOUND [${dirent.name}]: ${entryRel}`);
      }
      gameCount++;
    } catch (err) {
      errors.push(`GAME_MANIFEST_JSON_ERR [${dirent.name}]: ${err?.message || err}`);
    }
  }
}

console.log(`DROPIN_VALIDATE: maps=${mapCount}, outfits=${outfitCount}, games=${gameCount}, errors=${errors.length}`);
for (const e of errors) console.error('  ❌', e);
console.log(`DROPIN_RESULT: ${errors.length === 0 ? 'PASS' : 'FAIL'}`);
process.exit(errors.length === 0 ? 0 : 1);
