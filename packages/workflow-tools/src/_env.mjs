/**
 * Cross-platform environment & headless browser discovery helper (v3.3).
 * Zero hardcoded drive letters or user-specific paths — auto-detects both:
 *   - Monorepo layout (`packages/map-system/maps/`, `apps/demo-campus/server.mjs`)
 *   - Standalone layout (`demo3d/maps/`, `tools/dev_server.mjs`)
 * Integrates `chrome_lock.mjs` mutex inside `launchHeadlessChrome` to prevent Windows CDP collisions.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { acquireChromeLock } from './chrome_lock.mjs';

const __filename = fileURLToPath(import.meta.url);
export const TOOLS_DIR = path.dirname(__filename);

// Auto-detect Monorepo root (`packages/workflow-tools/src`) vs standalone (`tools`)
const isMonorepoTools = fs.existsSync(path.resolve(TOOLS_DIR, '..', '..', '..', 'packages', 'map-system'));
export const REPO_ROOT = isMonorepoTools
  ? path.resolve(TOOLS_DIR, '..', '..', '..')
  : path.resolve(TOOLS_DIR, '..');
export const IS_MONOREPO = isMonorepoTools;
export const DEMO_DIR = isMonorepoTools ? path.join(REPO_ROOT, 'apps', 'demo-campus') : path.join(REPO_ROOT, 'demo3d');
export const MAPS_DIR = isMonorepoTools
  ? path.join(REPO_ROOT, 'packages', 'map-system', 'maps')
  : path.join(REPO_ROOT, 'demo3d', 'maps');
export const DEV_ENTRY_URL_PATH = isMonorepoTools ? '/' : '/demo3d/index.html';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/google-chrome-stable',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/snap/bin/chromium',
        ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

export function listAvailableMaps() {
  if (!fs.existsSync(MAPS_DIR)) return [];
  return fs.readdirSync(MAPS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export function resolveMapFiles(mapId) {
  const id = String(mapId || 'starter-template').trim().toLowerCase();
  const dir = path.join(MAPS_DIR, id);
  const shortPrefix = id === 'starter-template' ? 'starter' : id;
  const pick = (suffix) => {
    const cands = [
      path.join(dir, `${id}-${suffix}.js`),
      path.join(dir, `${shortPrefix}-${suffix}.js`),
    ];
    return cands.find((p) => fs.existsSync(p)) || null;
  };
  return {
    id,
    dir,
    zonesDir: path.join(dir, 'zones'),
    specsDir: path.join(dir, 'specs'),
    zoneContractsDir: path.join(dir, 'specs', 'zones'),
    contractsPath: path.join(dir, 'specs', 'zone_contracts.json'),
    manifestPath: path.join(dir, 'manifest.json'),
    planPath: pick('plan'),
    configPath: pick('config'),
    worldPath: pick('world'),
    buildingsPath: pick('buildings'),
    surroundingsPath: pick('surroundings'),
  };
}

/**
 * Unified zone-contract loader supporting BOTH:
 *   1. Aggregated `specs/zone_contracts.json`
 *   2. Zero-conflict per-zone drop-in files `specs/zones/<zoneId>.contract.json`
 * Per-zone files override aggregated entries on the same `id`.
 */
export function loadZoneContracts(mapId) {
  const mf = resolveMapFiles(mapId);
  const byId = new Map();
  const errors = [];
  const sources = [];

  if (fs.existsSync(mf.contractsPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(mf.contractsPath, 'utf8'));
      const list = Array.isArray(parsed?.zoneContracts) ? parsed.zoneContracts : [];
      for (const c of list) {
        if (c && c.id) byId.set(String(c.id), c);
      }
      sources.push(mf.contractsPath);
    } catch (err) {
      errors.push(`ZONE_CONTRACTS_JSON_ERR (${mf.contractsPath}): ${err?.message || err}`);
    }
  }

  if (fs.existsSync(mf.zoneContractsDir)) {
    for (const f of fs.readdirSync(mf.zoneContractsDir).filter((n) => n.endsWith('.contract.json')).sort()) {
      const fp = path.join(mf.zoneContractsDir, f);
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        const items = Array.isArray(parsed?.zoneContracts) ? parsed.zoneContracts : (parsed && parsed.id ? [parsed] : []);
        for (const c of items) {
          if (c && c.id) byId.set(String(c.id), { ...(byId.get(String(c.id)) || {}), ...c });
        }
        sources.push(fp);
      } catch (err) {
        errors.push(`PER_ZONE_CONTRACT_JSON_ERR (${f}): ${err?.message || err}`);
      }
    }
  }

  return { zoneContracts: [...byId.values()], errors, sources };
}

export async function ensureDevServer(preferredPort = 8123, isolated = false) {
  let port = preferredPort;
  let reused = false;
  const checkUrl = (p) => `http://127.0.0.1:${p}${DEV_ENTRY_URL_PATH}`;
  const marker = isMonorepoTools ? 'Campus Open Suite' : 'Campus Art Engine';

  if (!isolated) {
    try {
      const r = await fetch(checkUrl(port), { signal: AbortSignal.timeout(400) });
      if (r.ok && (await r.text()).includes(marker)) reused = true;
    } catch {}
  }
  if (reused) {
    return { port, tag: `reused:${port}`, proc: null, stop: () => {} };
  }
  port = 18980 + Math.floor(Math.random() * 140);
  const serverScript = isMonorepoTools
    ? path.join(REPO_ROOT, 'apps', 'demo-campus', 'server.mjs')
    : path.join(TOOLS_DIR, 'dev_server.mjs');

  const proc = spawn(process.execPath, [serverScript, String(port)], {
    cwd: REPO_ROOT,
    stdio: 'ignore',
  });
  let up = false;
  for (let i = 0; i < 45; i++) {
    try {
      const r = await fetch(checkUrl(port), { signal: AbortSignal.timeout(300) });
      if (r.ok) { up = true; break; }
    } catch {}
    await sleep(80);
  }
  if (!up) {
    try { proc.kill(); } catch {}
    throw new Error(`${path.basename(serverScript)} failed to start on port ${port}`);
  }
  return {
    port,
    tag: `temp:${port}`,
    proc,
    stop: () => { try { proc.kill(); } catch {} },
  };
}

export async function launchHeadlessChrome(width = 1280, height = 800, lockLabel = 'headless_chrome') {
  const bin = findChromeBinary();
  if (!bin) {
    throw new Error('No Chrome/Chromium/Edge binary found. Install Chrome or set CHROME_PATH env variable.');
  }
  const releaseLock = await acquireChromeLock(lockLabel);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-suite-chrome-'));
  const cdpPort = 19280 + Math.floor(Math.random() * 160);
  let proc = null;
  let ws = null;
  try {
    proc = spawn(bin, [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${path.join(tmpDir, 'prof')}`,
      `--window-size=${width},${height}`,
      '--use-gl=angle',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ], { stdio: 'ignore' });

    let targets = [];
    for (let i = 0; i < 65; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
        if (targets.some((t) => t.type === 'page')) break;
      } catch {}
      await sleep(80);
    }
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('Headless Chrome CDP target not ready');

    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((r, rej) => {
      ws.addEventListener('open', r, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    let seq = 1;
    const pend = new Map();
    const consoleErrors = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      if (m.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(m.params?.exceptionDetails?.exception?.description || m.params?.exceptionDetails?.text || 'RuntimeException');
      }
      if (m.method === 'Console.messageAdded' && m.params?.message?.level === 'error') {
        consoleErrors.push(m.params.message.text);
      }
      if (m.id && pend.has(m.id)) {
        const { res, rej } = pend.get(m.id);
        pend.delete(m.id);
        m.error ? rej(m.error) : res(m.result);
      }
    });
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = seq++;
      pend.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      return r?.result?.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Console.enable');

    return {
      send,
      ev,
      consoleErrors,
      close: async () => {
        try { ws?.close(); } catch {}
        try { proc?.kill(); } catch {}
        await sleep(300);
        try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 120 }); } catch {}
        releaseLock();
      },
    };
  } catch (err) {
    try { ws?.close(); } catch {}
    try { proc?.kill(); } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    releaseLock();
    throw err;
  }
}
