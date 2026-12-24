// 全校统一自定义按键系统（主校园漫游 / 驾驶 / 虚拟社区 3D 舞台 / 大地图 / 动作栏 / 鼠标视角拖拽）
// 支持本地持久化 + 账号设置云端同步 + 冲突自动互换 + 实时生效（零刷新）

const STORAGE_KEY = 'campus3d_keybinds_v1';

export const DEFAULT_KEYBINDS = Object.freeze({
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  interact: 'KeyF',
  interactAlt: 'Space',
  map: 'KeyM',
  actions: 'KeyB',
  camRotateLeft: 'KeyQ',
  camRotateRight: 'KeyE',
  camToggleView: 'KeyV',
  orbitMouse: 'MouseLeft',
});

export const KEYBIND_SCHEMA = Object.freeze([
  { id: 'moveForward', group: 'move', label: '向前移动', type: 'key' },
  { id: 'moveBack', group: 'move', label: '向后移动', type: 'key' },
  { id: 'moveLeft', group: 'move', label: '向左移动', type: 'key' },
  { id: 'moveRight', group: 'move', label: '向右移动', type: 'key' },
  { id: 'sprint', group: 'move', label: '加速冲刺', type: 'key' },
  { id: 'interact', group: 'action', label: '主交互 / 上下车', type: 'key' },
  { id: 'interactAlt', group: 'action', label: '备用交互', type: 'key' },
  { id: 'map', group: 'action', label: '打开 / 关闭大地图', type: 'key' },
  { id: 'camRotateLeft', group: 'camera', label: '向左旋转视角', type: 'key' },
  { id: 'camRotateRight', group: 'camera', label: '向右旋转视角', type: 'key' },
  { id: 'camToggleView', group: 'camera', label: '快速切换视角', type: 'key' },
  { id: 'orbitMouse', group: 'camera', label: '拖动旋转视角', type: 'mouse' },
]);

export const MOUSE_ORBIT_OPTIONS = Object.freeze([
  { code: 'MouseLeft', label: '左键' },
  { code: 'MouseRight', label: '右键' },
  { code: 'MouseMiddle', label: '滚轮键' },
]);

const VALID_MOUSE_CODES = new Set(['MouseMiddle', 'MouseLeft', 'MouseRight']);
const RESERVED_CODES = new Set([
  'Escape', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'CapsLock', 'ContextMenu', 'NumLock', 'ScrollLock',
]);
const VALID_KEY_CODE_RE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F([1-9]|1[0-2])|Space|ShiftLeft|ShiftRight|ControlLeft|ControlRight|AltLeft|AltRight|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;

const MODIFIER_PAIR = {
  ShiftLeft: 'ShiftRight',
  ShiftRight: 'ShiftLeft',
  ControlLeft: 'ControlRight',
  ControlRight: 'ControlLeft',
  AltLeft: 'AltRight',
  AltRight: 'AltLeft',
};

const JOY_TOKEN_BY_ACTION = {
  moveForward: '__JOY_FWD',
  moveBack: '__JOY_BACK',
  moveLeft: '__JOY_LEFT',
  moveRight: '__JOY_RIGHT',
  sprint: '__JOY_SPRINT',
};

const ARROW_ALIAS_BY_ACTION = {
  moveForward: 'ArrowUp',
  moveBack: 'ArrowDown',
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
};

const KEY_IDS = KEYBIND_SCHEMA.filter((s) => s.type === 'key').map((s) => s.id);
const listeners = new Set();

export function isValidKeyCode(code) {
  if (typeof code !== 'string') return false;
  if (RESERVED_CODES.has(code)) return false;
  return VALID_KEY_CODE_RE.test(code);
}

export function isValidMouseCode(code) {
  return typeof code === 'string' && VALID_MOUSE_CODES.has(code);
}

function sanitizeKeybinds(raw) {
  const out = { ...DEFAULT_KEYBINDS };
  if (!raw || typeof raw !== 'object') return out;
  const usedKeys = new Set();
  for (const id of KEY_IDS) {
    const v = raw[id];
    if (isValidKeyCode(v) && !usedKeys.has(v)) {
      out[id] = v;
      usedKeys.add(v);
    }
  }
  // 确保默认未覆写的项不与已自定义项冲突
  for (const id of KEY_IDS) {
    if (!raw[id] && usedKeys.has(out[id])) {
      // 保留用户输入，给被占用的项寻找空闲默认位
      for (const fallback of Object.values(DEFAULT_KEYBINDS)) {
        if (isValidKeyCode(fallback) && !usedKeys.has(fallback)) {
          out[id] = fallback;
          break;
        }
      }
    }
    usedKeys.add(out[id]);
  }
  if (isValidMouseCode(raw.orbitMouse)) {
    out.orbitMouse = raw.orbitMouse;
  }
  return out;
}

let _userOrbitSet = false;

function readLocalKeybinds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDS };
    const parsed = JSON.parse(raw);
    const cleaned = sanitizeKeybinds(parsed);
    _userOrbitSet = Boolean(parsed && parsed._userOrbitSet);
    // 一次性迁移旧默认（右键/滚轮键）至新默认（鼠标左键），迁移后用户如手动修改将永久保留其选择
    if (parsed && typeof parsed === 'object' && !parsed._orbitLeftV3 && !parsed._userOrbitSet && (cleaned.orbitMouse === 'MouseRight' || cleaned.orbitMouse === 'MouseMiddle')) {
      cleaned.orbitMouse = 'MouseLeft';
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...cleaned, _orbitLeftV3: true, _userOrbitSet: false })); } catch {}
    }
    return cleaned;
  } catch {
    return { ...DEFAULT_KEYBINDS };
  }
}

let currentBinds = readLocalKeybinds();

function persistLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...currentBinds, _orbitLeftV3: true, _userOrbitSet }));
  } catch {}
}

function emitChange() {
  const snap = { ...currentBinds };
  for (const fn of listeners) {
    try { fn(snap); } catch {}
  }
}

export function getKeybinds() {
  return { ...currentBinds };
}

export function getBind(id) {
  return currentBinds[id] ?? DEFAULT_KEYBINDS[id] ?? '';
}

export function isDefaultKeybinds() {
  for (const k of Object.keys(DEFAULT_KEYBINDS)) {
    if (currentBinds[k] !== DEFAULT_KEYBINDS[k]) return false;
  }
  return true;
}

export function setBind(id, code) {
  const item = KEYBIND_SCHEMA.find((s) => s.id === id);
  if (!item) return { ok: false, reason: 'invalid_action' };
  if (item.type === 'mouse') {
    if (!isValidMouseCode(code)) return { ok: false, reason: 'invalid_mouse' };
    _userOrbitSet = true;
    if (currentBinds[id] === code) { persistLocal(); return { ok: true, changed: false, swappedId: null }; }
    currentBinds[id] = code;
    persistLocal();
    emitChange();
    return { ok: true, changed: true, swappedId: null };
  }
  if (!isValidKeyCode(code)) return { ok: false, reason: 'invalid_key' };
  const prevCode = currentBinds[id];
  if (prevCode === code) return { ok: true, changed: false, swappedId: null };

  // 若目标按键已被另一功能占用，自动互换避免键位冲突或失效
  let swappedId = null;
  for (const otherId of KEY_IDS) {
    if (otherId !== id && currentBinds[otherId] === code) {
      swappedId = otherId;
      currentBinds[otherId] = prevCode;
      break;
    }
  }
  currentBinds[id] = code;
  persistLocal();
  emitChange();
  return { ok: true, changed: true, swappedId, prevCode };
}

export function resetKeybinds() {
  _userOrbitSet = false;
  currentBinds = { ...DEFAULT_KEYBINDS };
  persistLocal();
  emitChange();
  return getKeybinds();
}

export function applyKeybindsObject(raw, { persist = true } = {}) {
  const next = sanitizeKeybinds(raw);
  if (raw && typeof raw === 'object' && !raw._orbitLeftV3 && !raw._userOrbitSet && (next.orbitMouse === 'MouseRight' || next.orbitMouse === 'MouseMiddle')) {
    next.orbitMouse = 'MouseLeft';
  }
  if (raw && typeof raw === 'object' && raw._userOrbitSet !== undefined) {
    _userOrbitSet = Boolean(raw._userOrbitSet);
  }
  let changed = false;
  for (const k of Object.keys(DEFAULT_KEYBINDS)) {
    if (next[k] !== currentBinds[k]) { changed = true; break; }
  }
  currentBinds = next;
  if (persist) persistLocal();
  if (changed) emitChange();
  return getKeybinds();
}

export function onKeybindsChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isCodeExplicitlyBound(code) {
  if (!code) return false;
  for (const id of KEY_IDS) {
    if (currentBinds[id] === code) return true;
  }
  return false;
}

export function resolveEventKeyCode(e) {
  if (!e) return '';
  if (e.code && e.code !== 'Unidentified') return e.code;
  const k = e.key;
  if (!k) return '';
  if (k === 'Shift' || e.keyCode === 16) return e.location === 2 ? 'ShiftRight' : 'ShiftLeft';
  if (k === 'Control' || e.keyCode === 17) return e.location === 2 ? 'ControlRight' : 'ControlLeft';
  if (k === 'Alt' || e.keyCode === 18) return e.location === 2 ? 'AltRight' : 'AltLeft';
  if (k === ' ' || k === 'Spacebar') return 'Space';
  if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') return k;
  if (/^[a-zA-Z]$/.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  return '';
}

export function getMoveDirByCode(code) {
  if (!code) return null;
  if (matchesBind(code, 'moveForward')) return 'up';
  if (matchesBind(code, 'moveBack')) return 'down';
  if (matchesBind(code, 'moveLeft')) return 'left';
  if (matchesBind(code, 'moveRight')) return 'right';
  if (!isCodeExplicitlyBound(code)) {
    if (code === 'ArrowUp') return 'up';
    if (code === 'ArrowDown') return 'down';
    if (code === 'ArrowLeft') return 'left';
    if (code === 'ArrowRight') return 'right';
  }
  return null;
}

export function matchesBind(eOrCode, id) {
  const code = typeof eOrCode === 'string' ? eOrCode : (eOrCode && eOrCode.code);
  if (!code) return false;
  const bound = currentBinds[id];
  if (!bound) return false;
  if (code === bound) return true;
  const pair = MODIFIER_PAIR[bound];
  if (pair && code === pair && !isCodeExplicitlyBound(pair)) return true;
  return false;
}

export function isActionKeyActive(keysSet, id) {
  if (!keysSet || typeof keysSet.has !== 'function') return false;
  const joyTok = JOY_TOKEN_BY_ACTION[id];
  if (joyTok && keysSet.has(joyTok)) return true;
  const bound = currentBinds[id];
  if (bound) {
    if (keysSet.has(bound)) return true;
    const pair = MODIFIER_PAIR[bound];
    if (pair && keysSet.has(pair) && !isCodeExplicitlyBound(pair)) return true;
  }
  const arrowAlias = ARROW_ALIAS_BY_ACTION[id];
  if (arrowAlias && !isCodeExplicitlyBound(arrowAlias) && keysSet.has(arrowAlias)) {
    return true;
  }
  return false;
}

export function isMoveKeyCode(code) {
  if (!code) return false;
  if (
    matchesBind(code, 'moveForward') ||
    matchesBind(code, 'moveBack') ||
    matchesBind(code, 'moveLeft') ||
    matchesBind(code, 'moveRight') ||
    matchesBind(code, 'sprint')
  ) {
    return true;
  }
  // 方向键若未被改绑为其他功能，保留作为备用方向键
  if ((code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') && !isCodeExplicitlyBound(code)) {
    return true;
  }
  return false;
}

export function isDirectionKeyCode(code) {
  if (!code) return false;
  if (
    matchesBind(code, 'moveForward') ||
    matchesBind(code, 'moveBack') ||
    matchesBind(code, 'moveLeft') ||
    matchesBind(code, 'moveRight')
  ) {
    return true;
  }
  if ((code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') && !isCodeExplicitlyBound(code)) {
    return true;
  }
  return false;
}

export function isInteractKeyCode(code) {
  if (!code) return false;
  if (matchesBind(code, 'interact') || matchesBind(code, 'interactAlt')) return true;
  if (code === 'KeyE' && !isCodeExplicitlyBound('KeyE')) return true;
  if (code === 'Enter' && !isCodeExplicitlyBound('Enter')) return true;
  return false;
}

export function getOrbitMouseButton() {
  const m = currentBinds.orbitMouse;
  if (m === 'MouseRight') return 2;
  if (m === 'MouseMiddle') return 1;
  return 0; // 默认鼠标左键
}

export function formatKeyCode(code) {
  if (!code) return '-';
  if (code === 'MouseMiddle') return '滚轮键';
  if (code === 'MouseLeft') return '左键';
  if (code === 'MouseRight') return '右键';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
  const map = {
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'R-Ctrl',
    AltLeft: 'Alt',
    AltRight: 'R-Alt',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Bksp',
    Delete: 'Del',
    Insert: 'Ins',
    Home: 'Home',
    End: 'End',
    PageUp: 'PgUp',
    PageDown: 'PgDn',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
  };
  return map[code] || code;
}

export function getMoveKeysCompactLabel() {
  const f = formatKeyCode(currentBinds.moveForward);
  const l = formatKeyCode(currentBinds.moveLeft);
  const b = formatKeyCode(currentBinds.moveBack);
  const r = formatKeyCode(currentBinds.moveRight);
  if (f.length === 1 && l.length === 1 && b.length === 1 && r.length === 1) {
    return `${f}${l}${b}${r}`;
  }
  return `${f}/${l}/${b}/${r}`;
}

export function isMobileTouchUI() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/WindowsWechat|MacWechat|WeChatWin|WeChatMac/i.test(ua)) return false;
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|HarmonyOS|OpenHarmony|HMOS/i.test(ua)) return true;
  if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
  const isCoarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const noHover = Boolean(window.matchMedia?.('(hover: none)')?.matches);
  return isCoarse || noHover;
}

export const VIRTUAL_JOY_CODES = Object.freeze({ ...JOY_TOKEN_BY_ACTION });

if (typeof window !== 'undefined') {
  window.__campusKeybinds = {
    get: getKeybinds,
    getBind,
    setBind,
    reset: resetKeybinds,
    format: formatKeyCode,
    getOrbitMouseButton,
    isMobileTouchUI,
  };
}
