#!/usr/bin/env node
/**
 * Open-Source Hygiene, Security & Brand-Boundary Scanner (hygiene_scan.mjs)
 *
 * Mechanically verifies before commit/packaging that the repository contains:
 *   - 0 API keys / webhook secrets / SMTP passwords / production server IPs
 *   - 0 private school domains or personal contact groups
 *   - 0 hardcoded OS drive paths (`F:\claude`, `D:\node`, `C:\Users\...`)
 *   - 0 forbidden binary artifacts (`.db`, `.sqlite`, `.mp4`, files > 8 MB, private logos)
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './_env.mjs';

const FORBIDDEN_FILE_RE = [
  /(^|\/)(ai|mail|oss)-config\.json$/i,
  /(^|\/)feishu\.json$/i,
  /(^|\/)\.env($|\.)/i,
  /\.(pem|key|p12|pfx|db|sqlite|sqlite3|mp4|mov|mkv|avi|zip)$/i,
  /(^|\/)(buaa-logo|school-logo|university-emblem)\.(png|jpg|jpeg|webp|svg)$/i,
];

const FORBIDDEN_CONTENT = [
  ['SECRET_KEY', /(sk-[A-Za-z0-9]{20,}|LTAI[A-Za-z0-9]{12,}|cli_[a-z0-9]{14,})/g],
  ['LIVE_FEISHU_WEBHOOK', /open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/(?!REPLACE)[a-z0-9-]{16,}/gi],
  ['PROD_SERVER_IP', /\b59\.110\.218\.9\b/g],
  ['PRIVATE_DOMAIN', /\b(hibuaa\.com|buaa\.edu\.cn)\b/gi],
  ['PRIVATE_QQ_GROUP', /\b1137850001\b/g],
  ['HARDCODED_WIN_PATH', /[A-Z]:[\\\/](?:claude|Migrated|node\\node\.exe|Users\\icy)/gi],
];

const violations = [];
let scannedFiles = 0;

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const fp = path.join(dir, e.name);
    const rel = path.relative(REPO_ROOT, fp).replace(/\\/g, '/');
    if (e.isDirectory()) {
      walk(fp);
      continue;
    }
    scannedFiles++;
    if (FORBIDDEN_FILE_RE.some((re) => re.test(rel))) {
      violations.push(`FORBIDDEN_FILE: ${rel}`);
      continue;
    }
    const sz = fs.statSync(fp).size;
    if (sz > 8 * 1024 * 1024) {
      violations.push(`OVERSIZED_FILE (${(sz / 1024 / 1024).toFixed(1)} MB > 8 MB): ${rel}`);
    }
    // Skip self-scanner & vendored Three.js from content regex
    if (rel.endsWith('hygiene_scan.mjs') || rel.startsWith('vendor/')) continue;
    if (!/\.(m?js|cjs|json|md|html|css|txt|yml|yaml)$/i.test(e.name) && e.name !== 'LICENSE') continue;
    const txt = fs.readFileSync(fp, 'utf8');
    for (const [code, re] of FORBIDDEN_CONTENT) {
      re.lastIndex = 0;
      const m = txt.match(re);
      if (m) {
        violations.push(`${code} [${rel}]: ${[...new Set(m)].slice(0, 3).join(', ')}`);
      }
    }
  }
}

walk(REPO_ROOT);
console.log(`HYGIENE_SCAN: root=${path.basename(REPO_ROOT)}, files=${scannedFiles}, violations=${violations.length}`);
for (const v of violations) console.error('  ❌', v);
console.log(`HYGIENE_RESULT: ${violations.length === 0 ? 'PASS' : 'FAIL'}`);
process.exit(violations.length === 0 ? 0 : 1);
