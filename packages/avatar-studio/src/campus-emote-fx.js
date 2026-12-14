import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 校园社交动作 3D 像素特效 + 程序化 Web Audio 可爱音效 + 远程呼唤屏幕边缘方向微光
 * - 零外部音频文件依赖（纯 Web Audio API 合成风铃 / 自行车「叮铃铃」/ 心动 / 击掌 / 花瓣音效）
 * - 零自定义 Shader / 零 Z-fighting（地面发光像素圆环离地 +0.085m + polygonOffset + depthWrite:false）
 * - 全部几何与像素贴图全局共享缓存，瞬态特效到期自动回收，防内存与 GPU 泄漏
 */

// ========================
// 1. 程序化 Web Audio 可爱音效合成器（风铃 / 自行车叮铃铃 / 社交互动）
// ========================
let _audioCtx = null;
let _callNoteStep = 0;
let _chargeVoice = null;
let _noiseBuffer = null;

function getNoiseBuffer(ctx) {
  if (!ctx) return null;
  if (_noiseBuffer && _noiseBuffer.sampleRate === ctx.sampleRate) return _noiseBuffer;
  try {
    const len = Math.max(1024, Math.floor(ctx.sampleRate * 0.4));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    _noiseBuffer = buf;
    return buf;
  } catch {
    return null;
  }
}

function scheduleNoiseBurst(ctx, startAt, dur, gainPeak, opts = {}) {
  if (!ctx || gainPeak <= 0.0004) return;
  const buf = getNoiseBuffer(ctx);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  const atk = Math.min(dur * 0.35, opts.attack || 0.004);
  g.gain.setValueAtTime(0.0001, startAt);
  g.gain.linearRampToValueAtTime(gainPeak, startAt + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  if (typeof ctx.createBiquadFilter === 'function' && opts.filterType) {
    const flt = ctx.createBiquadFilter();
    flt.type = opts.filterType;
    flt.frequency.setValueAtTime(opts.freq || 1800, startAt);
    if (opts.q) flt.Q.setValueAtTime(opts.q, startAt);
    src.connect(flt);
    flt.connect(g);
  } else {
    src.connect(g);
  }
  g.connect(ctx.destination);
  src.start(startAt);
  src.stop(startAt + dur + 0.02);
}

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!_audioCtx) {
    try {
      _audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (_audioCtx && _audioCtx.state === 'suspended') {
    try {
      const p = _audioCtx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }
  return _audioCtx;
}

function scheduleBellTone(ctx, startAt, freq, dur, gainPeak, opts = {}) {
  if (!ctx || gainPeak <= 0.0004) return;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const master = ctx.createGain();

  osc1.type = opts.type || 'sine';
  osc2.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startAt);
  // 柔和倍频泛音（避免尖锐金属刺耳感，更像温润木琴/玻璃风铃微响）
  osc2.frequency.setValueAtTime(freq * (opts.overtoneMul || 2.0), startAt);

  if (opts.glideTo) {
    osc1.frequency.exponentialRampToValueAtTime(Math.max(40, opts.glideTo), startAt + Math.min(dur, 0.25));
  }

  const atk = opts.attack || 0.018;
  g1.gain.setValueAtTime(0.0001, startAt);
  g1.gain.linearRampToValueAtTime(gainPeak, startAt + atk);
  g1.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

  g2.gain.setValueAtTime(0.0001, startAt);
  g2.gain.linearRampToValueAtTime(gainPeak * (opts.overtoneGain ?? 0.10), startAt + atk * 0.8);
  g2.gain.exponentialRampToValueAtTime(0.0001, startAt + dur * 0.45);

  const lpHz = opts.lowpassHz > 0 ? opts.lowpassHz : 2100;
  if (typeof ctx.createBiquadFilter === 'function') {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(lpHz, startAt);
    master.connect(lp);
    lp.connect(ctx.destination);
  } else {
    master.connect(ctx.destination);
  }

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(master);
  g2.connect(master);

  osc1.start(startAt);
  osc2.start(startAt);
  const stopAt = startAt + dur + 0.05;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

/**
 * 呼唤波纹长按蓄力时的极轻柔低噪上升微音（低调不打扰，松手或取消即柔和渐隐）
 */
export function setCallChargeAudio(active) {
  if (!active) {
    if (_chargeVoice) {
      try {
        const { ctx, osc, gain } = _chargeVoice;
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.stop(now + 0.11);
      } catch {}
      _chargeVoice = null;
    }
    return;
  }
  if (_chargeVoice) return;
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(329.63, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 1.0);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.012, now + 0.18);
    gain.gain.linearRampToValueAtTime(0.022, now + 1.0);
    if (typeof ctx.createBiquadFilter === 'function') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1150, now);
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(ctx.destination);
    osc.start(now);
    _chargeVoice = { ctx, osc, gain };
  } catch {
    _chargeVoice = null;
  }
}

export function playCallChargeReadyPing() {
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    scheduleBellTone(ctx, now, 783.99, 0.26, 0.026, { attack: 0.016, overtoneMul: 2.0, overtoneGain: 0.08, lowpassHz: 1800 });
  } catch {}
}

/**
 * 播放克制轻柔的社交动作音效（低音量温润木琴/风铃音色，不刺耳、不打扰他人）
 * @param {string} kind
 * @param {{ dist?: number, maxDist?: number, charged?: boolean }} opts
 */
export function playEmoteSfx(kind, opts = {}) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const dist = Math.max(0, Number(opts.dist) || 0);
  const maxDist = Math.max(8, Number(opts.maxDist) || 40);
  const atten = dist <= 1.5 ? 1 : Math.max(0.06, Math.pow(Math.max(0, 1 - dist / maxDist), 1.45));
  const farLp = dist > 12 ? Math.max(850, 2000 - dist * 16) : 1950;
  const now = ctx.currentTime + 0.005;

  try {
    if (kind === 'call_wave' || kind === 'call_wave_super') {
      const isSuper = kind === 'call_wave_super' || !!opts.charged;
      // 温润中音区五声音阶（C5–G5），轻柔风铃/木琴感，完全不尖锐打扰
      const roots = [523.25, 587.33, 659.25, 783.99];
      const base = roots[_callNoteStep % roots.length];
      _callNoteStep++;
      if (isSuper) {
        // 长按 1s：悠扬柔和三连泛音和弦（比短按更绵长丰满，但音量仍克制低调）
        const vol = 0.046 * atten;
        scheduleBellTone(ctx, now, base * 0.75, 0.56, vol * 0.80, { attack: 0.022, overtoneMul: 2.0, overtoneGain: 0.09, lowpassHz: farLp });
        scheduleBellTone(ctx, now + 0.09, base, 0.68, vol, { attack: 0.022, overtoneMul: 2.0, overtoneGain: 0.10, lowpassHz: farLp });
        scheduleBellTone(ctx, now + 0.18, base * 1.25, 0.82, vol * 0.92, { attack: 0.024, overtoneMul: 2.0, overtoneGain: 0.08, lowpassHz: farLp });
        scheduleBellTone(ctx, now + 0.28, base * 1.5, 0.96, vol * 0.76, { attack: 0.028, overtoneMul: 2.0, overtoneGain: 0.06, lowpassHz: farLp });
      } else {
        // 短按轻点：极轻巧的「叮~」双音微响，礼貌温和
        const vol = 0.034 * atten;
        scheduleBellTone(ctx, now, base, 0.36, vol, { attack: 0.018, overtoneMul: 2.0, overtoneGain: 0.08, lowpassHz: farLp });
        scheduleBellTone(ctx, now + 0.085, base * 1.25, 0.44, vol * 0.85, { attack: 0.020, overtoneMul: 2.0, overtoneGain: 0.07, lowpassHz: farLp });
      }
      return;
    }

    // 图1（击掌/摸头/送一束花）与图2（大笑/摊手/放烟花/发射爱心）均保持静音普通动作，不播放音效
    if (kind === 'wish') {
      // 许愿放飞孔明灯：极轻柔温暖五声双音微响（低通温润，克制不打扰）
      const vol = 0.026 * atten;
      scheduleBellTone(ctx, now, 523.25, 0.42, vol, { attack: 0.024, overtoneMul: 2.0, overtoneGain: 0.07, lowpassHz: farLp });
      scheduleBellTone(ctx, now + 0.14, 783.99, 0.62, vol * 0.85, { attack: 0.028, overtoneMul: 2.0, overtoneGain: 0.06, lowpassHz: farLp });
      return;
    }

    if (kind === 'hand_hold') {
      const vol = 0.030 * atten;
      scheduleBellTone(ctx, now, 440.0, 0.26, vol, { attack: 0.020, overtoneMul: 2.0, overtoneGain: 0.07, lowpassHz: 1750 });
      scheduleBellTone(ctx, now + 0.10, 659.25, 0.36, vol * 0.88, { attack: 0.022, overtoneMul: 2.0, overtoneGain: 0.07, lowpassHz: 1750 });
      return;
    }

    if (kind === 'polaroid_shutter') {
      // 经典复古拍立得「咔啪」两段式机械快门声 + 极轻柔的电动吐纸微响
      const vol = 0.11 * atten;
      // 1) 「咔」反光镜/叶片瞬响
      scheduleNoiseBurst(ctx, now, 0.028, vol * 0.95, { filterType: 'bandpass', freq: 2600, q: 1.4, attack: 0.002 });
      scheduleBellTone(ctx, now, 920, 0.035, vol * 0.28, { type: 'triangle', attack: 0.002, glideTo: 340, lowpassHz: 2400 });
      // 2) 「啪」快门闭合清脆尾响（+22ms）
      scheduleNoiseBurst(ctx, now + 0.022, 0.042, vol * 0.72, { filterType: 'highpass', freq: 1600, q: 0.9, attack: 0.002 });
      // 3) 吐相纸轻柔马达摩擦感（+115ms，克制不突兀）
      scheduleNoiseBurst(ctx, now + 0.115, 0.24, vol * 0.26, { filterType: 'bandpass', freq: 1150, q: 2.6, attack: 0.035 });
      scheduleBellTone(ctx, now + 0.125, 310, 0.22, vol * 0.10, { type: 'sine', attack: 0.03, glideTo: 365, lowpassHz: 900 });
      return;
    }
  } catch {}
}

// ========================
// 2. 共享像素贴图与几何体缓存（0 运行时重复创建贴图/几何）
// ========================
let _VFX_ASSETS = null;

function createRibbonFlowTexture(kind = 'rainbow', soft = false) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 32;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  if (kind === 'rose') {
    g.addColorStop(0.00, '#ff78b4');
    g.addColorStop(0.30, '#ffb4d2');
    g.addColorStop(0.55, '#ffe494');
    g.addColorStop(0.80, '#ff8ac0');
    g.addColorStop(1.00, '#ff78b4');
  } else if (kind === 'gold') {
    g.addColorStop(0.00, '#fff29c');
    g.addColorStop(0.35, '#ffffff');
    g.addColorStop(0.65, '#ffd452');
    g.addColorStop(1.00, '#fff29c');
  } else if (kind === 'pastel') {
    // 短按轻点呼唤：清透雅致的晨露水青—薄荷碧—珠光浅蓝（干净轻盈，与长按七彩极光清晰分层）
    g.addColorStop(0.00, '#3ad4ff');
    g.addColorStop(0.28, '#5cf0d0');
    g.addColorStop(0.55, '#d6f8ff');
    g.addColorStop(0.80, '#58c2ff');
    g.addColorStop(1.00, '#3ad4ff');
  } else {
    // 与角色起飞光圈 1:1 同源的梦幻七彩流光渐变
    g.addColorStop(0.00, '#ff5db1');
    g.addColorStop(0.15, '#ff9947');
    g.addColorStop(0.30, '#ffe44d');
    g.addColorStop(0.45, '#3ce8a4');
    g.addColorStop(0.60, '#38c8ff');
    g.addColorStop(0.75, '#7a82ff');
    g.addColorStop(0.88, '#cc66ff');
    g.addColorStop(1.00, '#ff5db1');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 32);

  // 叠加柔和珠光丝带与流动星辉高光丝线（同 flyRing 工艺，晴天草地与石砖都晶莹通透）
  const wg = ctx.createLinearGradient(0, 0, 0, 32);
  wg.addColorStop(0.0, 'rgba(255,255,255,0)');
  wg.addColorStop(0.5, soft ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.52)');
  wg.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, 256, 32);

  ctx.fillStyle = soft ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.72)';
  for (let sx = 0; sx < 256; sx += 64) {
    ctx.fillRect(sx + 4, 13, 28, 4);
    ctx.fillRect(sx + 38, 14, 14, 3);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWishLanternTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  // 孔明灯暖光渐变纸面（顶缘暖红橙 -> 灯腰蜜橘暖金 -> 底部烛火透亮乳黄）
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.00, '#dc5a28');
  g.addColorStop(0.24, '#f28238');
  g.addColorStop(0.58, '#ffb852');
  g.addColorStop(0.84, '#ffe188');
  g.addColorStop(1.00, '#fff4c2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  // 极淡像素宣纸纹理与竹骨竖棱（8 等分灯笼竖骨 + 顶底收口细红边）
  ctx.fillStyle = 'rgba(138, 44, 16, 0.24)';
  for (let x = 0; x < 64; x += 8) ctx.fillRect(x, 0, 1, 64);
  ctx.fillStyle = 'rgba(156, 46, 18, 0.34)';
  ctx.fillRect(0, 0, 64, 3);
  ctx.fillRect(0, 61, 64, 3);
  // 纸面点缀温暖像素光晕斑点
  ctx.fillStyle = 'rgba(255, 250, 224, 0.32)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 8 + 3, 40 + (i % 2) * 4, 2, 12);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWishHaloTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0.00, 'rgba(255, 240, 178, 0.92)');
  g.addColorStop(0.28, 'rgba(255, 192, 86, 0.56)');
  g.addColorStop(0.62, 'rgba(255, 138, 42, 0.16)');
  g.addColorStop(1.00, 'rgba(255, 120, 32, 0.00)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getEmoteVfxAssets() {
  if (_VFX_ASSETS) return _VFX_ASSETS;
  // 极细低调流光圆环几何（零整块蒙版遮挡，多人同屏依然干净克制、不骚扰视线）
  const waveCoreGeo = new THREE.TorusGeometry(1.0, 0.0036, 8, 96);
  waveCoreGeo.rotateX(Math.PI * 0.5);
  const waveAuraGeo = new THREE.TorusGeometry(1.0, 0.0080, 8, 96);
  waveAuraGeo.rotateX(Math.PI * 0.5);
  const chargeCoreGeo = new THREE.TorusGeometry(1.0, 0.016, 10, 64);
  chargeCoreGeo.rotateX(Math.PI * 0.5);
  const chargeAuraGeo = new THREE.TorusGeometry(1.0, 0.036, 8, 64);
  chargeAuraGeo.rotateX(Math.PI * 0.5);

  const mkBox = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const sparkGeo = mkBox(0.068, 0.068, 0.068);
  const moteGeo = new THREE.OctahedronGeometry(0.036, 0);
  const petalGeo = mkBox(0.075, 0.016, 0.055);
  // 孔明许愿灯共享几何（放大版 1.75x：上宽下收经典八棱灯身 + 微拱顶帽 + 细竹底圈 + 交叉托丝 + 摇曳暖芯）
  const lanternBodyGeo = new THREE.CylinderGeometry(0.42, 0.255, 0.77, 8, 1, true);
  const lanternCapGeo = new THREE.CylinderGeometry(0.19, 0.42, 0.15, 8, 1, false);
  const lanternRimGeo = new THREE.TorusGeometry(0.255, 0.018, 6, 8);
  lanternRimGeo.rotateX(Math.PI * 0.5);
  const lanternWireGeo = new THREE.BoxGeometry(0.49, 0.013, 0.013);
  const lanternFlameGeo = new THREE.OctahedronGeometry(0.090, 0);
  const texLantern = createWishLanternTexture();
  const texLanternHalo = createWishHaloTexture();

  // 真 3D 阶梯像素色块立体爱心几何（7×6 经典像素心形 × 3 阶立体凹凸浮雕 + 3 阶硬朗像素色块：深玫红描边块 / 明艳主色芯 / 经典左上高光像素块）
  const buildVoxelHeart3DGeometry = (u, { borderHex, fillHex, midHex, hiHex }) => {
    const rows = [
      '.BB.BB.',
      'BHFBFFB',
      'BFMMMFB',
      '.BFMFB.',
      '..BFB..',
      '...B...',
    ];
    const colBorder = new THREE.Color(borderHex);
    const colFill = new THREE.Color(fillHex);
    const colMid = new THREE.Color(midHex);
    const colHi = new THREE.Color(hiHex);
    const positions = [];
    const normals = [];
    const colors = [];
    const tmpBox = new THREE.BoxGeometry(1, 1, 1);
    const nonIdx = tmpBox.toNonIndexed();
    const basePos = nonIdx.attributes.position;
    const baseNorm = nonIdx.attributes.normal;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const cy = (2.5 - r) * u;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const cx = (c - 3) * u;
        let depth = 1.8 * u;
        let col = colBorder;
        if (ch === 'F') { depth = 3.0 * u; col = colFill; }
        else if (ch === 'M') { depth = 3.8 * u; col = colMid; }
        else if (ch === 'H') { depth = 3.5 * u; col = colHi; }
        for (let i = 0; i < basePos.count; i++) {
          positions.push(
            basePos.getX(i) * u + cx,
            basePos.getY(i) * u + cy,
            basePos.getZ(i) * depth
          );
          normals.push(baseNorm.getX(i), baseNorm.getY(i), baseNorm.getZ(i));
          colors.push(col.r, col.g, col.b);
        }
      }
    }
    tmpBox.dispose();
    nonIdx.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  };

  // 明快清透的水彩马卡龙三色系（告别深暗酒红影，完美融入晴日水彩像素校园画风）
  const heartVoxelRoseGeo = buildVoxelHeart3DGeometry(0.025, {
    borderHex: 0xf2587e,
    fillHex: 0xff82a4,
    midHex: 0xffa0bc,
    hiHex: 0xfff5f8,
  });
  const heartVoxelPinkGeo = buildVoxelHeart3DGeometry(0.025, {
    borderHex: 0xf67ba4,
    fillHex: 0xffa4c4,
    midHex: 0xffc2d8,
    hiHex: 0xffffff,
  });
  const heartVoxelCoralGeo = buildVoxelHeart3DGeometry(0.025, {
    borderHex: 0xf46a80,
    fillHex: 0xff90a2,
    midHex: 0xffb0bc,
    hiHex: 0xfff7f2,
  });

  const mkVoxelHeartMat = () => {
    const m = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: 0xff82a8,
      emissiveIntensity: 0.36,
      flatShading: true,
      transparent: true,
      opacity: 1.0,
      depthWrite: true,
    });
    m.userData.noPixelShade = true;
    m.userData.noSnow = true;
    return m;
  };

  const mkBasic = (color, opacity = 0.95, additive = false) => {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...(additive ? { blending: THREE.AdditiveBlending } : {}),
    });
    m.userData.noPixelShade = true;
    m.userData.noSnow = true;
    return m;
  };

  _VFX_ASSETS = {
    waveCoreGeo,
    waveAuraGeo,
    chargeCoreGeo,
    chargeAuraGeo,
    texPastel: createRibbonFlowTexture('pastel', false),
    texPastelSoft: createRibbonFlowTexture('pastel', true),
    texRainbow: createRibbonFlowTexture('rainbow', false),
    texRainbowSoft: createRibbonFlowTexture('rainbow', true),
    texRose: createRibbonFlowTexture('rose', false),
    texGold: createRibbonFlowTexture('gold', false),
    sparkGeo,
    moteGeo,
    petalGeo,
    lanternBodyGeo,
    lanternCapGeo,
    lanternRimGeo,
    lanternWireGeo,
    lanternFlameGeo,
    texLantern,
    texLanternHalo,
    matLanternBody: (() => {
      const m = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: texLantern,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: true,
      });
      m.userData.noPixelShade = true;
      m.userData.noSnow = true;
      return m;
    })(),
    matLanternCap: mkBasic(0xe66a2e, 0.96, false),
    matLanternRim: mkBasic(0x522a16, 0.94, false),
    matLanternFlame: mkBasic(0xfff8c8, 0.98, false),
    matLanternHalo: (() => {
      const m = new THREE.SpriteMaterial({
        map: texLanternHalo,
        color: 0xffc866,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      m.userData.noPixelShade = true;
      m.userData.noSnow = true;
      return m;
    })(),
    matLanternEmber: mkBasic(0xffd26a, 0.94, true),
    heartVoxelGeos: [heartVoxelRoseGeo, heartVoxelPinkGeo, heartVoxelCoralGeo],
    matHeartVoxel: mkVoxelHeartMat(),
    matCyan: mkBasic(0x88f4ff, 0.95, true),
    matGold: mkBasic(0xffe066, 0.95, true),
    matWhite: mkBasic(0xffffff, 0.95, true),
    matPink: mkBasic(0xff6b9d, 0.96, false),
    matRose: mkBasic(0xff3d6e, 0.96, false),
    matRainbowSparks: [0xff68b8, 0xffa652, 0xffe85c, 0x45eea8, 0x4ad0ff, 0x8690ff, 0xd472ff].map((c) => mkBasic(c, 0.95, true)),
    matPetalColors: [0xff6b9d, 0xffa6c4, 0xffe066, 0xff5a7a, 0xfff5e6, 0x8ae6a2].map((c) => mkBasic(c, 0.92, false)),
  };
  return _VFX_ASSETS;
}

function createHeart3DMesh(assets, colorMat, variantIdx = 0) {
  const m = colorMat || assets.matHeartVoxel;
  const geos = assets.heartVoxelGeos;
  const geo = geos[Math.abs(variantIdx) % geos.length];
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function makeTorusRingMesh(geo, tex, { tintHex = 0xffffff, opacity = 0.94, additive = false, renderOrder = 6 } = {}) {
  const mat = new THREE.MeshBasicMaterial({
    color: tintHex,
    map: tex || null,
    transparent: true,
    opacity,
    depthWrite: false,
    ...(additive ? { blending: THREE.AdditiveBlending } : {}),
  });
  mat.userData.noPixelShade = true;
  mat.userData.noSnow = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

// ========================
// 3. 3D 特效与屏幕边缘方向微光管理器
// ========================
export function createCampusEmoteFxSystem({ scene, getGroundY } = {}) {
  const root = new THREE.Group();
  root.name = 'Campus_Emote_VFX';
  root.userData.noSnow = true;
  if (scene) scene.add(root);

  const A = getEmoteVfxAssets();
  const activeEffects = [];
  const MAX_EFFECTS = 28;

  // 蓄力中的流光收束光圈（与起飞光圈同款柔光质感，单例常驻，仅蓄力时可见）
  const chargeGrp = new THREE.Group();
  chargeGrp.name = 'CallWave_Charge_FX';
  chargeGrp.visible = false;
  const chargeRing = makeTorusRingMesh(A.chargeCoreGeo, A.texRainbow, { opacity: 0.92, additive: false, renderOrder: 7 });
  const chargeAura = makeTorusRingMesh(A.chargeAuraGeo, A.texRainbowSoft, { opacity: 0.48, additive: true, renderOrder: 7 });
  chargeGrp.add(chargeRing, chargeAura);
  const chargeDots = [];
  for (let i = 0; i < 7; i++) {
    const dm = new THREE.Mesh(A.moteGeo, A.matRainbowSparks[i % A.matRainbowSparks.length]);
    dm.castShadow = false;
    dm.receiveShadow = false;
    chargeGrp.add(dm);
    chargeDots.push(dm);
  }
  root.add(chargeGrp);

  // 屏幕边缘方向微光层（接收几十米外其他玩家的蓄力超大呼唤波纹时，顺着方向在屏幕边缘闪出柔光）
  let edgeLayerEl = null;
  const activeEdgeGlows = []; // { el, wx, wz, age, dur, charged }

  function ensureEdgeLayer() {
    if (typeof document === 'undefined') return null;
    if (!edgeLayerEl) {
      edgeLayerEl = document.getElementById('call-wave-edge-glow');
      if (!edgeLayerEl) {
        edgeLayerEl = document.createElement('div');
        edgeLayerEl.id = 'call-wave-edge-glow';
        edgeLayerEl.className = 'call-wave-edge-layer';
        edgeLayerEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(edgeLayerEl);
      }
    }
    return edgeLayerEl;
  }

  function removeEffectAt(idx) {
    const fx = activeEffects[idx];
    if (!fx) return;
    if (fx.group && fx.group.parent) fx.group.parent.remove(fx.group);
    if (Array.isArray(fx.ownedMaterials)) {
      for (let i = 0; i < fx.ownedMaterials.length; i++) {
        try { fx.ownedMaterials[i].dispose(); } catch {}
      }
    }
    activeEffects.splice(idx, 1);
  }

  function pushEffect(fx) {
    while (activeEffects.length >= MAX_EFFECTS) {
      removeEffectAt(0);
    }
    root.add(fx.group);
    activeEffects.push(fx);
  }

  function sampleGroundY(x, z, fallbackY = 0.08) {
    if (typeof getGroundY === 'function') {
      const gy = getGroundY(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    return Number.isFinite(fallbackY) ? fallbackY : 0.08;
  }

  /**
   * 呼唤波纹极细低调 3D 浮空流光环（绝无整块蒙版光、无粗光柱、多人同屏零骚扰）：
   * - 短按轻点：7.5m 近距素雅极细青白流光环，从脚踝轻浮至腰际（~0.95m）优雅消散；
   * - 长按 1s 蓄力：24.0m 宽广极细七彩流光环（3.2× 半径），从脚踝轻盈扬升至头顶上方（~1.95m）+ 克制彩色微星，清透灵动不遮屏。
   */
  function spawnCallWave({ x = 0, y = 0.08, z = 0, charged = false } = {}) {
    const grp = new THREE.Group();
    const gy = Math.max(y, sampleGroundY(x, z, y));
    grp.position.set(x, gy, z);
    const ownedMaterials = [];

    const coreTex = charged ? A.texRainbow : A.texPastel;
    const auraTex = charged ? A.texRainbowSoft : A.texPastelSoft;

    // 仅此一道极细立体浮空流光环 + 紧贴微光柔晕（零整块蒙版遮罩，清爽低调）
    const mainRing = makeTorusRingMesh(A.waveCoreGeo, coreTex, { opacity: charged ? 0.84 : 0.66, additive: false, renderOrder: 6 });
    mainRing.position.y = 0.28;
    ownedMaterials.push(mainRing.material);
    grp.add(mainRing);

    const mainAura = makeTorusRingMesh(A.waveAuraGeo, auraTex, { opacity: charged ? 0.24 : 0.14, additive: true, renderOrder: 6 });
    mainAura.position.y = 0.28;
    ownedMaterials.push(mainAura.material);
    grp.add(mainAura);

    // 长按 1s 释放瞬间的 4 颗极小头顶起振星点（短按不额外加粒子，保持极致素雅）
    const chimes = [];
    if (charged) {
      for (let i = 0; i < 4; i++) {
        const chMat = A.matRainbowSparks[i % A.matRainbowSparks.length].clone();
        ownedMaterials.push(chMat);
        const ch = new THREE.Mesh(A.moteGeo, chMat);
        ch.castShadow = false;
        ch.receiveShadow = false;
        grp.add(ch);
        chimes.push({
          mesh: ch,
          mat: chMat,
          ang: (i / 4) * Math.PI * 2 + 0.4,
          baseR: 0.34 + (i % 2) * 0.14,
          topY: 2.15 + (i % 2) * 0.25,
        });
      }
    }

    // 沿极细光环轻盈游走的克制星尘（短按 3 颗、长按 8 颗）
    const sparkCount = charged ? 8 : 3;
    const sparks = [];
    for (let i = 0; i < sparkCount; i++) {
      const spMat = (charged ? A.matRainbowSparks[i % A.matRainbowSparks.length] : (i % 2 === 0 ? A.matCyan : A.matWhite)).clone();
      ownedMaterials.push(spMat);
      const sp = new THREE.Mesh(A.moteGeo, spMat);
      sp.castShadow = false;
      sp.receiveShadow = false;
      grp.add(sp);
      sparks.push({
        mesh: sp,
        mat: spMat,
        ang: (i / sparkCount) * Math.PI * 2 + 0.3,
        riseOff: (charged ? 0.45 : 0.22) + (i % 3) * 0.14,
        phase: i * 1.31,
      });
    }

    const dur = charged ? 2.40 : 1.45;
    const maxR = charged ? 24.0 : 7.5;

    pushEffect({
      kind: 'call_wave',
      charged: !!charged,
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const p = Math.min(1, age / dur);
        const easeOut = 1 - Math.pow(1 - p, charged ? 1.85 : 1.75);
        const r = 0.42 + easeOut * (maxR - 0.42);
        const fade = p < 0.08 ? (p / 0.08) : Math.pow(Math.max(0, 1 - (p - 0.08) / 0.92), charged ? 1.5 : 1.65);

        if (A.texRainbow) A.texRainbow.offset.x = (age * 0.46) % 1;
        if (A.texRainbowSoft) A.texRainbowSoft.offset.x = (1 - (age * 0.30) % 1);
        if (A.texPastel) A.texPastel.offset.x = (age * 0.34) % 1;
        if (A.texPastelSoft) A.texPastelSoft.offset.x = (1 - (age * 0.22) % 1);

        // 立体浮空扬升曲线（非贴死地面，同时全程仅此一道细环零蒙版遮挡）
        const liftY = 0.28 + Math.sin(easeOut * Math.PI * 0.65) * (charged ? 1.75 : 0.72);
        const coreYScale = Math.min(2.2, (charged ? 1.35 : 1.05) + r * 0.055);
        const auraYScale = Math.min(1.9, (charged ? 1.15 : 0.92) + r * 0.045);

        mainRing.position.y = liftY;
        mainRing.scale.set(r, coreYScale, r);
        mainRing.rotation.y = age * (charged ? 0.52 : 0.36);
        mainRing.material.opacity = fade * (charged ? 0.84 : 0.66);

        mainAura.position.y = liftY;
        mainAura.scale.set(r, auraYScale, r);
        mainAura.rotation.y = -age * (charged ? 0.36 : 0.24);
        mainAura.material.opacity = fade * (charged ? 0.24 : 0.14);

        if (chimes.length) {
          const cp = Math.min(1, age / 0.68);
          const cVis = cp < 1;
          for (let i = 0; i < chimes.length; i++) {
            const c = chimes[i];
            c.mesh.visible = cVis;
            if (!cVis) continue;
            const ce = 1 - Math.pow(1 - cp, 2.0);
            const cr = c.baseR + ce * 0.85;
            const cy = 1.05 + ce * (c.topY - 1.05);
            c.mesh.position.set(Math.cos(c.ang + age * 2.0) * cr, cy, Math.sin(c.ang + age * 2.0) * cr);
            c.mesh.scale.setScalar(Math.max(0.01, Math.sin(cp * Math.PI) * 0.95));
            c.mesh.rotation.set(age * 3.8 + i, age * 4.4, 0);
            c.mat.opacity = Math.sin(cp * Math.PI) * 0.78;
          }
        }

        for (let i = 0; i < sparks.length; i++) {
          const s = sparks[i];
          const a = s.ang + age * (charged ? 0.32 : 0.22);
          const sy = liftY + Math.sin(p * Math.PI) * s.riseOff;
          s.mesh.position.set(Math.cos(a) * r, sy, Math.sin(a) * r);
          const twinkle = 0.72 + 0.28 * Math.sin(age * 14 + s.phase);
          const sc = Math.max(0.01, Math.sin(p * Math.PI) * (charged ? 0.96 : 0.62) * twinkle);
          s.mesh.scale.setScalar(sc);
          s.mesh.rotation.set(age * 3.2 + i, age * 3.8, 0);
          s.mat.opacity = fade * (charged ? 0.78 : 0.56);
        }
      },
    });
  }

  /**
   * 呼唤光圈扫过其他玩家时，在其身周浮现一道轻柔纤细的共振微环与 4 颗星尘反馈
   */
  function spawnCallReactRipple({ x = 0, y = 0.08, z = 0, charged = false } = {}) {
    const grp = new THREE.Group();
    const gy = Math.max(y, sampleGroundY(x, z, y));
    grp.position.set(x, gy, z);
    const ownedMaterials = [];

    const coreTex = charged ? A.texRainbow : A.texPastel;
    const ring = makeTorusRingMesh(A.waveCoreGeo, coreTex, { opacity: charged ? 0.78 : 0.62, additive: true, renderOrder: 6 });
    ring.position.y = 0.65;
    ownedMaterials.push(ring.material);
    grp.add(ring);

    const motes = [];
    for (let i = 0; i < 4; i++) {
      const m = (charged ? A.matRainbowSparks[i % A.matRainbowSparks.length] : (i % 2 === 0 ? A.matCyan : A.matWhite)).clone();
      ownedMaterials.push(m);
      const sp = new THREE.Mesh(A.moteGeo, m);
      sp.castShadow = false;
      sp.receiveShadow = false;
      grp.add(sp);
      motes.push({ mesh: sp, mat: m, ang: (i / 4) * Math.PI * 2 + 0.45 });
    }

    const dur = charged ? 0.82 : 0.68;
    const maxR = charged ? 1.28 : 1.05;
    pushEffect({
      kind: 'call_react',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const p = Math.min(1, age / dur);
        const ease = 1 - Math.pow(1 - p, 2.0);
        const r = 0.36 + ease * (maxR - 0.36);
        const fade = p < 0.14 ? (p / 0.14) : Math.pow(Math.max(0, 1 - (p - 0.14) / 0.86), 1.45);
        ring.position.y = 0.52 + ease * (charged ? 1.02 : 0.82);
        ring.scale.set(r, 0.95, r);
        ring.rotation.y = age * 1.45;
        ring.material.opacity = fade * (charged ? 0.78 : 0.62);
        for (let i = 0; i < motes.length; i++) {
          const mt = motes[i];
          const a = mt.ang + age * 2.2;
          const mr = 0.38 + ease * 0.42;
          mt.mesh.position.set(Math.cos(a) * mr, 0.85 + ease * 0.88 + (i % 2) * 0.12, Math.sin(a) * mr);
          mt.mesh.scale.setScalar(Math.max(0.01, Math.sin(p * Math.PI) * (charged ? 0.92 : 0.74)));
          mt.mesh.rotation.set(age * 4 + i, age * 5, 0);
          mt.mat.opacity = fade * 0.82;
        }
      },
    });
  }

  /**
   * 呼唤波纹长按蓄力时的流光收束光圈（同起飞光圈质感）
   */
  function setCallChargeVisual(active, { x = 0, y = 0.08, z = 0, progress = 0 } = {}) {
    if (!active) {
      chargeGrp.visible = false;
      return;
    }
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const ready = p >= 0.999;
    const gy = Math.max(y, sampleGroundY(x, z, y));
    chargeGrp.visible = true;
    chargeGrp.position.set(x, gy + 0.32, z);
    const t = performance.now() * 0.001;
    if (A.texRainbow) A.texRainbow.offset.x = (t * 0.65) % 1;
    if (A.texRainbowSoft) A.texRainbowSoft.offset.x = (1 - (t * 0.45) % 1);
    const ringR = ready ? (0.68 + Math.sin(t * 14) * 0.08) : (1.55 - p * 0.92);
    chargeRing.scale.set(ringR, 1.0, ringR);
    chargeRing.rotation.set(Math.sin(t * 2.4) * 0.12, t * (ready ? 3.2 : 1.8), Math.cos(t * 2.0) * 0.08);
    chargeRing.material.opacity = ready ? 0.96 : (0.55 + p * 0.40);
    chargeAura.scale.set(ringR * 1.04, 1.0, ringR * 1.04);
    chargeAura.rotation.set(-Math.sin(t * 2.1) * 0.14, -t * (ready ? 2.4 : 1.3), 0);
    chargeAura.material.opacity = ready ? 0.58 : (0.28 + p * 0.24);
    for (let i = 0; i < chargeDots.length; i++) {
      const ang = t * (ready ? 5.2 : 3.0) + (i / chargeDots.length) * Math.PI * 2;
      const dr = ready ? (0.72 + Math.sin(t * 9 + i) * 0.08) : (1.55 - p * 0.88);
      chargeDots[i].position.set(Math.cos(ang) * dr, 0.10 + p * 0.55 + Math.sin(t * 5.5 + i) * 0.10, Math.sin(ang) * dr);
      chargeDots[i].scale.setScalar(ready ? 1.10 : (0.62 + p * 0.42));
      chargeDots[i].rotation.set(t * 3.6, t * 4.5 + i, 0);
    }
  }

  /**
   * 发射爱心（心动）：丝滑三段式「比人还大的爱心」抛送互动（全程 C1 连续平滑插值、零顿挫零卡顿）——
   * 1) 0.00~0.92s：角色张开双臂举过头顶，一颗比整个人还大的 3D 像素爱心（~1.82m×1.56m）在双臂间丝滑充气膨大
   * 2) 0.92~1.74s：双臂顺势奋力向前把超大爱心抛向对面站立的人，飞行中由超大逐步缩成灵巧红心
   * 3) 1.74~2.35s：落到对方头顶上方轻盈回弹「啵」一下 + 4 粒克制像素微星，顺势缩成迷你红心淡隐
   */
  function spawnHeartBurst({ fx = 0, fy = 0.08, fz = 0, yaw = 0, tx = 0, ty = 0.08, tz = 0, paired = false } = {}) {
    const grp = new THREE.Group();
    const ownedMaterials = [];
    const m = A.matHeartVoxel.clone();
    ownedMaterials.push(m);
    const heartMesh = createHeart3DMesh(A, m, 0);
    grp.add(heartMesh);

    const popDots = [];
    for (let i = 0; i < 4; i++) {
      const dm = (i % 2 === 0 ? A.matPink : A.matWhite).clone();
      ownedMaterials.push(dm);
      const dot = new THREE.Mesh(A.moteGeo, dm);
      dot.castShadow = false;
      dot.receiveShadow = false;
      dot.visible = false;
      grp.add(dot);
      popDots.push({ mesh: dot, mat: dm, ang: (i / 4) * Math.PI * 2 + Math.PI * 0.25 });
    }

    const sm = (v) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };

    const holdEnd = 0.92;   // 张开双臂把「比人还大的爱心」充气举到巅峰并脱手抛出
    const landAt = 1.74;    // 抛物线抵达面对面的人头顶上方
    const dur = 2.35;
    const peakScale = 10.4; // 7×0.025×10.4 = 1.82m 宽、6×0.025×10.4 = 1.56m 高（比 1.53m 小人更大！）

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    // 单人时抛向正前方 2.75m 处面对面站立者头顶；配对时精准抛给对方头顶上方
    const endX = paired ? tx : (fx + fwdX * 2.75);
    const endY = paired ? (ty + 1.82) : (fy + 1.78);
    const endZ = paired ? tz : (fz + fwdZ * 2.75);

    // 脱手点（位于张开高举的双臂之间、头顶正上方，零穿头且完整留在镜头视野内）
    const sx0 = fx + fwdX * 0.28;
    const sy0 = fy + 2.34;
    const sz0 = fz + fwdZ * 0.28;

    pushEffect({
      kind: 'send_heart',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        // 连续旋转（全程无跳变）
        const rotY = yaw + Math.sin(age * 2.1) * 0.42 + sm((age - holdEnd) / (dur - holdEnd)) * 0.95;
        const rotZ = Math.sin(age * 3.4) * 0.08 * (1 - sm((age - landAt) / (dur - landAt)) * 0.4);

        if (age < holdEnd) {
          // 阶段 1：双臂张开怀抱天空，巨型像素爱心从掌间丝滑膨胀至比整个人更大（0.5 → 10.4×）
          const u = sm(age / holdEnd);
          const sc = 0.55 + (peakScale - 0.55) * u;
          const breath = 1 + Math.sin(age * 6.8) * 0.045 * u;
          const sq = Math.sin(age * 6.8) * 0.035 * u;
          const startY = fy + 1.38;
          const py = startY + (sy0 - startY) * u + Math.sin(u * Math.PI) * 0.10;
          const fwdOff = 0.28 * (0.4 + 0.6 * u);

          heartMesh.visible = true;
          heartMesh.position.set(fx + fwdX * fwdOff, py, fz + fwdZ * fwdOff);
          heartMesh.rotation.set(-0.10 * u, rotY, rotZ);
          heartMesh.scale.set(sc * breath * (1 + sq), sc * breath * (1 - sq * 0.75), sc * breath * (1 + sq * 0.45));
          m.opacity = Math.min(1, age / 0.14);
          for (let i = 0; i < popDots.length; i++) popDots[i].mesh.visible = false;
          return;
        }

        if (age < landAt) {
          // 阶段 2：顺势向前抛出超大爱心——抛物线直奔面对面的人，飞行途中平滑由超大缩小（10.4× → 1.9×）
          const rawP = (age - holdEnd) / (landAt - holdEnd);
          const moveK = sm(rawP);
          const arcY = Math.sin(rawP * Math.PI) * 0.38;
          const sway = Math.sin(rawP * Math.PI) * 0.06;
          const px = sx0 + (endX - sx0) * moveK + rx * sway;
          const pz = sz0 + (endZ - sz0) * moveK + rz * sway;
          const py = sy0 + (endY - sy0) * moveK + arcY;

          // 平滑 C1 由大到小（10.4 → 1.9），配轻微抛射拉伸
          const shrink = peakScale + (1.9 - peakScale) * sm(Math.pow(rawP, 0.85));
          const beat = 1 + Math.sin(rawP * Math.PI * 3) * 0.055;
          const sc = Math.max(0.2, shrink * beat);
          const stretch = Math.sin(rawP * Math.PI) * 0.10;

          heartMesh.visible = true;
          heartMesh.position.set(px, py, pz);
          heartMesh.rotation.set(-0.10 * (1 - moveK) + 0.22 * Math.sin(rawP * Math.PI), rotY, rotZ);
          heartMesh.scale.set(sc * (1 - stretch * 0.4), sc * (1 - stretch * 0.3), sc * (1 + stretch * 0.7));
          m.opacity = 1;
          for (let i = 0; i < popDots.length; i++) popDots[i].mesh.visible = false;
          return;
        }

        // 阶段 3：抵达面对面的人头顶上方，丝滑「啵」轻弹 + 4 粒微星收尾，缩成迷你红心淡隐
        const lp = Math.min(1, (age - landAt) / (dur - landAt));
        const hopY = Math.sin(Math.min(1, lp * 1.25) * Math.PI) * 0.26 + sm(lp) * 0.20;
        const bounce = lp < 0.26
          ? (1.9 + Math.sin((lp / 0.26) * Math.PI * 0.5) * 0.52)
          : Math.max(0.08, 2.42 * Math.pow(1 - sm((lp - 0.26) / 0.74) * 0.92, 1.25));
        const sq = lp < 0.26 ? Math.sin((lp / 0.26) * Math.PI) * 0.18 : 0;

        heartMesh.visible = true;
        heartMesh.position.set(endX, endY + hopY, endZ);
        heartMesh.rotation.set(Math.sin(lp * Math.PI * 2) * 0.08, rotY, rotZ);
        heartMesh.scale.set(bounce * (1 + sq), bounce * (1 - sq * 0.72), bounce * (1 + sq * 0.4));
        m.opacity = lp > 0.64 ? Math.max(0, 1 - sm((lp - 0.64) / 0.36)) : 1;

        const sp = Math.min(1, lp / 0.58);
        for (let i = 0; i < popDots.length; i++) {
          const d = popDots[i];
          if (lp >= 0.58) {
            d.mesh.visible = false;
            continue;
          }
          d.mesh.visible = true;
          const rOut = 0.14 + sm(sp) * 0.42;
          d.mesh.position.set(
            endX + Math.cos(d.ang) * rOut,
            endY + 0.18 + Math.sin(d.ang) * rOut * 0.85 + sp * 0.12,
            endZ + Math.sin(d.ang) * rOut * 0.45
          );
          d.mesh.scale.setScalar(Math.max(0.01, Math.sin(sp * Math.PI) * 0.95));
          d.mesh.rotation.set(sp * 3, sp * 4 + i, 0);
          d.mat.opacity = Math.max(0, 1 - sp) * 0.92;
        }
      },
    });
  }

  /**
   * 击掌瞬间星芒冲击光环与像素火花
   */
  function spawnHighFiveBurst({ x = 0, y = 0.08, z = 0 } = {}) {
    const grp = new THREE.Group();
    grp.position.set(x, y + 1.42, z);
    const ownedMaterials = [];
    const ring = makeTorusRingMesh(A.chargeCoreGeo, A.texGold, { opacity: 0.92, additive: true, renderOrder: 7 });
    ring.rotation.x = Math.PI * 0.5;
    ownedMaterials.push(ring.material);
    grp.add(ring);
    const sparks = [];
    for (let i = 0; i < 10; i++) {
      const m = (i % 2 === 0 ? A.matGold : A.matWhite).clone();
      ownedMaterials.push(m);
      const sp = new THREE.Mesh(A.moteGeo, m);
      sp.castShadow = false;
      sp.receiveShadow = false;
      grp.add(sp);
      sparks.push({
        mesh: sp,
        mat: m,
        ang: (i / 10) * Math.PI * 2,
        tilt: ((i % 3) - 1) * 0.42,
      });
    }
    const dur = 0.78;
    pushEffect({
      kind: 'high_five',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const p = Math.min(1, age / dur);
        const ease = 1 - Math.pow(1 - p, 2.4);
        const r = 0.14 + ease * 0.72;
        ring.scale.set(r, 1, r);
        ring.material.opacity = (1 - p) * 0.92;
        for (let i = 0; i < sparks.length; i++) {
          const s = sparks[i];
          const d = 0.08 + ease * 0.85;
          s.mesh.position.set(Math.cos(s.ang) * d, Math.sin(s.ang) * d, Math.sin(s.tilt + age * 4) * d * 0.35);
          s.mesh.scale.setScalar(Math.max(0.01, (1 - p) * 1.15));
          s.mesh.rotation.set(age * 7 + i, age * 9, 0);
          s.mat.opacity = 1 - p;
        }
      },
    });
  }

  /**
   * 许愿：双手捧灯蓄暖 → 缓缓抬手放飞一盏暖光孔明许愿灯，伴随微风摇曳与金色余烬飘向高空
   */
  function spawnWishLantern({ x = 0, y = 0.08, z = 0, yaw = 0 } = {}) {
    const grp = new THREE.Group();
    const gy = Math.max(y, sampleGroundY(x, z, y));
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    grp.position.set(x, gy, z);

    const ownedMaterials = [];
    const lanternGrp = new THREE.Group();

    const bodyMat = A.matLanternBody.clone();
    const capMat = A.matLanternCap.clone();
    const rimMat = A.matLanternRim.clone();
    const flameMat = A.matLanternFlame.clone();
    const haloMat = A.matLanternHalo.clone();
    // 保持 transparent:true 且 renderOrder=1002..1003（严格晚于主角遮挡蓝剪影 998/999，彻底免疫蓝剪影），
    // 同时在实心阶段开启 depthWrite:true + opacity:1.0：既 100% 实心不透明，又正确写入深度缓冲避免后处理把身后人物描边透画到灯面上！
    bodyMat.side = THREE.DoubleSide;
    bodyMat.depthWrite = true;
    bodyMat.depthTest = true;
    capMat.side = THREE.DoubleSide;
    capMat.depthWrite = true;
    capMat.depthTest = true;
    rimMat.side = THREE.FrontSide;
    rimMat.depthWrite = true;
    rimMat.depthTest = true;
    flameMat.depthWrite = true;
    flameMat.depthTest = true;
    haloMat.depthWrite = false;
    haloMat.depthTest = true;
    ownedMaterials.push(bodyMat, capMat, rimMat, flameMat, haloMat);

    const bodyMesh = new THREE.Mesh(A.lanternBodyGeo, bodyMat);
    bodyMesh.position.y = 0.385;
    bodyMesh.renderOrder = 1002;
    bodyMesh.castShadow = false;
    bodyMesh.receiveShadow = false;

    const capMesh = new THREE.Mesh(A.lanternCapGeo, capMat);
    capMesh.position.y = 0.845;
    capMesh.renderOrder = 1002;
    capMesh.castShadow = false;
    capMesh.receiveShadow = false;

    const rimMesh = new THREE.Mesh(A.lanternRimGeo, rimMat);
    rimMesh.position.y = 0.009;
    rimMesh.renderOrder = 1002;
    rimMesh.castShadow = false;
    rimMesh.receiveShadow = false;

    const wireA = new THREE.Mesh(A.lanternWireGeo, rimMat);
    wireA.position.y = 0.020;
    wireA.renderOrder = 1002;
    const wireB = new THREE.Mesh(A.lanternWireGeo, rimMat);
    wireB.position.y = 0.020;
    wireB.rotation.y = Math.PI * 0.5;
    wireB.renderOrder = 1002;
    wireA.castShadow = false; wireA.receiveShadow = false;
    wireB.castShadow = false; wireB.receiveShadow = false;

    const flameMesh = new THREE.Mesh(A.lanternFlameGeo, flameMat);
    flameMesh.position.y = 0.13;
    flameMesh.scale.set(0.85, 1.35, 0.85);
    flameMesh.renderOrder = 1003;
    flameMesh.castShadow = false;
    flameMesh.receiveShadow = false;

    const haloMesh = new THREE.Sprite(haloMat);
    haloMesh.position.y = 0.40;
    haloMesh.scale.set(2.05, 2.05, 1);
    haloMesh.renderOrder = 1001;

    lanternGrp.add(bodyMesh, capMesh, rimMesh, wireA, wireB, flameMesh, haloMesh);
    grp.add(lanternGrp);

    // 随孔明灯升空洒落的 10 枚暖金微星余烬
    const embers = [];
    for (let i = 0; i < 10; i++) {
      const em = A.matLanternEmber.clone();
      ownedMaterials.push(em);
      const mesh = new THREE.Mesh(A.moteGeo, em);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = 1004;
      mesh.visible = false;
      grp.add(mesh);
      embers.push({
        mesh,
        mat: em,
        phase: (i / 10) * Math.PI * 2,
        period: 1.65 + (i % 3) * 0.34,
        offset: i * 0.24,
        spread: 0.24 + (i % 4) * 0.12,
      });
    }

    // 每盏灯带一点柔和独特的微风偏角，同时放多盏灯时自然散开成片
    const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233 + yaw * 37.719 + performance.now() * 0.001) * 43758.5453) % 1;
    const windAng = yaw + (seed - 0.5) * 1.1;
    const windDirX = Math.sin(windAng);
    const windDirZ = Math.cos(windAng);
    const swayPhase = seed * Math.PI * 2;
    const dur = 13.5;
    const sm = (v) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };

    const liveWorldPos = { x: x + fwdX * 0.88, y: gy + 1.44, z: z + fwdZ * 0.88 };
    let alive = true;

    const fxRec = {
      kind: 'wish',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        // 0..0.24s 掌心点亮渐显 -> 0.24..0.95s 双手捧灯蓄暖 -> 0.95..1.65s 随双臂举高放飞 -> 1.65..13.5s 乘风徐徐升入高空
        const appear = sm(age / 0.24);
        const liftK = sm((age - 0.90) / 0.72);
        const flyT = Math.max(0, age - 1.56);
        const flyEase = flyT > 0 ? (flyT * 0.88 + 0.048 * flyT * flyT) : 0;

        // 自然捧灯前置距（放大版灯笼居中捧于双掌正前，depthWrite=false 彻底免疫蓝剪影）
        const baseFwd = 0.72 + 0.14 * liftK;
        const swayAmp = 0.05 + Math.min(1.45, flyT * 0.14);
        const swayX = Math.sin(age * 1.25 + swayPhase) * swayAmp;
        const swayZ = Math.cos(age * 0.95 + swayPhase * 1.3) * swayAmp * 0.85;
        const drift = flyT * 0.34;

        const lx = fwdX * baseFwd + windDirX * drift + swayX * Math.min(1, flyT * 0.65);
        const lz = fwdZ * baseFwd + windDirZ * drift + swayZ * Math.min(1, flyT * 0.65);
        const ly = 1.02 + 0.12 * Math.sin(Math.min(1, age / 0.90) * Math.PI * 0.5) + 0.78 * liftK + flyEase;

        const fadeOut = age > dur - 2.3 ? Math.max(0, 1 - sm((age - (dur - 2.3)) / 2.3)) : 1;
        const sc = (0.36 + 0.64 * appear) * (0.96 + 0.10 * Math.min(1, flyT * 0.22)) * (0.74 + 0.26 * fadeOut);

        lanternGrp.position.set(lx, ly, lz);
        lanternGrp.scale.setScalar(Math.max(0.01, sc));
        lanternGrp.rotation.set(
          Math.cos(age * 1.3 + swayPhase) * 0.065 * Math.min(1, 0.35 + flyT * 0.3),
          yaw + age * 0.28,
          Math.sin(age * 1.15 + swayPhase) * 0.075 * Math.min(1, 0.35 + flyT * 0.3)
        );

        liveWorldPos.x = x + lx;
        liveWorldPos.y = gy + ly + 0.42 * sc;
        liveWorldPos.z = z + lz;
        if (age >= dur - 0.05) alive = false;

        // 烛火微弱摇曳呼吸感
        const flicker = 0.88 + 0.16 * Math.sin(age * 17.5 + swayPhase) + 0.08 * Math.sin(age * 29.0);
        flameMesh.scale.set(0.84 * flicker, 1.34 * flicker, 0.84 * flicker);

        const alpha = appear * fadeOut;
        const solidDepth = alpha >= 0.35;
        bodyMat.depthWrite = solidDepth;
        capMat.depthWrite = solidDepth;
        rimMat.depthWrite = solidDepth;
        flameMat.depthWrite = solidDepth;
        bodyMat.opacity = 1.0 * alpha;
        capMat.opacity = 1.0 * alpha;
        rimMat.opacity = 1.0 * alpha;
        flameMat.opacity = 1.0 * alpha;
        haloMat.opacity = (0.44 + 0.14 * flicker) * alpha;

        // 升空后陆续飘洒细碎暖金微光
        for (let i = 0; i < embers.length; i++) {
          const eb = embers[i];
          if (age < 0.7 + eb.offset || fadeOut <= 0.04) {
            eb.mesh.visible = false;
            continue;
          }
          const cyc = ((age - 0.7 - eb.offset) % eb.period) / eb.period;
          eb.mesh.visible = true;
          const ang = eb.phase + age * 1.4;
          const rad = eb.spread * (0.55 + cyc * 1.45);
          eb.mesh.position.set(
            lx + Math.cos(ang) * rad,
            ly + 0.04 - cyc * 1.15,
            lz + Math.sin(ang) * rad
          );
          const eAlpha = Math.sin(cyc * Math.PI) * fadeOut;
          eb.mesh.scale.setScalar(Math.max(0.01, eAlpha * 0.98));
          eb.mesh.rotation.set(age * 4 + i, age * 5, 0);
          eb.mat.opacity = 0.90 * eAlpha;
        }
      },
    };
    pushEffect(fxRec);
    return {
      getWorldPos: () => ({ x: liveWorldPos.x, y: liveWorldPos.y, z: liveWorldPos.z }),
      isActive: () => alive && fxRec.age < fxRec.dur,
    };
  }

  /**
   * 摸头治愈小星芒与微心
   */
  function spawnHeadPatSparkles({ x = 0, y = 0.08, z = 0 } = {}) {
    const grp = new THREE.Group();
    grp.position.set(x, y + 1.72, z);
    const ownedMaterials = [];
    const stars = [];
    for (let i = 0; i < 7; i++) {
      const isHeart = i === 0 || i === 3;
      const m = (isHeart ? A.matHeartVoxel : A.matGold).clone();
      ownedMaterials.push(m);
      const sp = isHeart ? createHeart3DMesh(A, m, i) : new THREE.Mesh(A.moteGeo, m);
      grp.add(sp);
      stars.push({ mesh: sp, mat: m, ang: (i / 7) * Math.PI * 2, delay: i * 0.14, isHeart });
    }
    const dur = 2.0;
    pushEffect({
      kind: 'head_pat',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const lp = Math.max(0, Math.min(1, (age - s.delay) / 1.15));
          if (lp <= 0 || lp >= 1) { s.mesh.visible = false; continue; }
          s.mesh.visible = true;
          const r = 0.24 + lp * 0.36;
          s.mesh.position.set(Math.cos(s.ang + age * 1.8) * r, lp * 0.58, Math.sin(s.ang + age * 1.8) * r);
          s.mesh.scale.setScalar(Math.max(0.01, Math.sin(lp * Math.PI) * (s.isHeart ? 0.56 : 0.88)));
          s.mesh.rotation.set(age * 3, age * 4 + i, 0);
          s.mat.opacity = Math.sin(lp * Math.PI);
        }
      },
    });
  }

  /**
   * 送一束花：绚丽像素花瓣飘洒（指向附近同学时花瓣优雅飘向对方）
   */
  function spawnFlowerGiftBurst({ fx = 0, fy = 0.08, fz = 0, yaw = 0, tx = 0, ty = 0.08, tz = 0, paired = false } = {}) {
    const grp = new THREE.Group();
    const ownedMaterials = [];
    const petals = [];
    const count = 14;
    const dur = 2.25;
    for (let i = 0; i < count; i++) {
      const m = A.matPetalColors[i % A.matPetalColors.length].clone();
      ownedMaterials.push(m);
      const pm = new THREE.Mesh(A.petalGeo, m);
      pm.castShadow = false;
      pm.receiveShadow = false;
      grp.add(pm);
      petals.push({
        mesh: pm,
        mat: m,
        delay: i * 0.06,
        ang: (i / count) * Math.PI * 2,
        spread: 0.35 + (i % 4) * 0.20,
        lift: 0.45 + (i % 5) * 0.20,
      });
    }
    pushEffect({
      kind: 'give_flower',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const sx0 = fx + Math.sin(yaw) * 0.45;
        const sz0 = fz + Math.cos(yaw) * 0.45;
        const cx = paired ? tx : (sx0 + Math.sin(yaw) * 0.85);
        const cz = paired ? tz : (sz0 + Math.cos(yaw) * 0.85);
        const cy = paired ? ty : fy;
        for (let i = 0; i < petals.length; i++) {
          const pt = petals[i];
          const lp = Math.max(0, Math.min(1, (age - pt.delay) / (dur - pt.delay)));
          if (lp <= 0) { pt.mesh.visible = false; continue; }
          pt.mesh.visible = true;
          const ease = 1 - Math.pow(1 - lp, 1.9);
          const bx = sx0 + (cx - sx0) * ease + Math.cos(pt.ang + age * 2.2) * pt.spread * (0.4 + ease);
          const bz = sz0 + (cz - sz0) * ease + Math.sin(pt.ang + age * 2.2) * pt.spread * (0.4 + ease);
          const by = (fy + 1.05) * (1 - ease) + (cy + 1.15) * ease + Math.sin(lp * Math.PI) * pt.lift - lp * 0.35;
          pt.mesh.position.set(bx, by, bz);
          pt.mesh.rotation.set(age * 4.5 + i, age * 3.2, Math.sin(age * 5 + i) * 0.9);
          pt.mesh.scale.setScalar(Math.max(0.01, Math.sin(lp * Math.PI) * 1.15));
          pt.mat.opacity = Math.min(1, Math.sin(lp * Math.PI) * 1.35);
        }
      },
    });
  }

  /**
   * 牵手成功瞬间的掌心微光连结特效
   */
  function spawnHandHoldLink({ x = 0, y = 0.08, z = 0 } = {}) {
    const grp = new THREE.Group();
    grp.position.set(x, y + 0.95, z);
    const ownedMaterials = [];
    const motes = [];
    for (let i = 0; i < 8; i++) {
      const m = (i % 2 === 0 ? A.matGold : A.matPink).clone();
      ownedMaterials.push(m);
      const sp = new THREE.Mesh(A.moteGeo, m);
      sp.castShadow = false;
      sp.receiveShadow = false;
      grp.add(sp);
      motes.push({ mesh: sp, mat: m, ang: (i / 8) * Math.PI * 2 });
    }
    const dur = 1.05;
    pushEffect({
      kind: 'hand_hold',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const p = Math.min(1, age / dur);
        const r = 0.12 + p * 0.65;
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const a = m.ang + age * 3.4;
          m.mesh.position.set(Math.cos(a) * r, Math.sin(p * Math.PI) * 0.45 + (i % 2) * 0.12, Math.sin(a) * r);
          m.mesh.scale.setScalar(Math.max(0.01, Math.sin(p * Math.PI) * 0.95));
          m.mat.opacity = 1 - p;
        }
      },
    });
  }

  /**
   * 拍立得自拍「啪」瞬间闪光灯爆闪与柔白星芒特效
   */
  function spawnPolaroidFlash({ x = 0, y = 0.08, z = 0, yaw = 0 } = {}) {
    const grp = new THREE.Group();
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    grp.position.set(x + fwdX * 0.58 + rightX * 0.24, y + 1.24, z + fwdZ * 0.58 + rightZ * 0.24);
    const ownedMaterials = [];

    const coreMat = A.matWhite.clone();
    ownedMaterials.push(coreMat);
    const core = new THREE.Mesh(A.moteGeo, coreMat);
    core.castShadow = false;
    core.receiveShadow = false;
    core.renderOrder = 8;
    grp.add(core);

    const ring = makeTorusRingMesh(A.chargeCoreGeo, A.texGold, { tintHex: 0xfffdf2, opacity: 0.96, additive: true, renderOrder: 8 });
    ring.rotation.set(Math.PI * 0.5, yaw, 0);
    ownedMaterials.push(ring.material);
    grp.add(ring);

    const rays = [];
    for (let i = 0; i < 6; i++) {
      const rm = (i % 2 === 0 ? A.matWhite : A.matGold).clone();
      ownedMaterials.push(rm);
      const sp = new THREE.Mesh(A.moteGeo, rm);
      sp.castShadow = false;
      sp.receiveShadow = false;
      sp.renderOrder = 8;
      grp.add(sp);
      rays.push({ mesh: sp, mat: rm, ang: (i / 6) * Math.PI * 2 + 0.25 });
    }

    const dur = 0.42;
    pushEffect({
      kind: 'polaroid_flash',
      group: grp,
      ownedMaterials,
      age: 0,
      dur,
      update(age) {
        const p = Math.min(1, age / dur);
        const pop = p < 0.16 ? (p / 0.16) : Math.pow(Math.max(0, 1 - (p - 0.16) / 0.84), 1.75);
        const ease = 1 - Math.pow(1 - p, 2.4);

        core.scale.setScalar(Math.max(0.02, pop * 3.6));
        core.rotation.set(age * 9, age * 11, 0);
        coreMat.opacity = Math.min(1, pop * 1.0);

        const r = 0.06 + ease * 0.42;
        ring.scale.set(r, 1.0, r);
        ring.material.opacity = Math.max(0, (1 - p) * 0.85);

        for (let i = 0; i < rays.length; i++) {
          const ray = rays[i];
          const d = 0.06 + ease * 0.44;
          const lx = Math.cos(ray.ang) * d;
          const ly = Math.sin(ray.ang) * d;
          ray.mesh.position.set(rightX * lx - fwdX * (ease * 0.12), ly, rightZ * lx - fwdZ * (ease * 0.12));
          ray.mesh.scale.setScalar(Math.max(0.01, (1 - p) * 1.05));
          ray.mesh.rotation.set(age * 8 + i, age * 10, 0);
          ray.mat.opacity = Math.max(0, 1 - p);
        }
      },
    });
  }

  /**
   * 几十米外其他玩家长按蓄力呼唤时，在本机屏幕对应方向边缘闪出一道温暖微光
   */
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();

  function positionEdgeGlow(rec, camera, playerPos) {
    if (!rec || !rec.el || !camera) return;
    camera.getWorldDirection(_camFwd);
    _camFwd.y = 0;
    if (_camFwd.lengthSq() < 1e-4) _camFwd.set(0, 0, -1);
    _camFwd.normalize();
    _camRight.set(-_camFwd.z, 0, _camFwd.x);

    const refX = playerPos ? playerPos.x : camera.position.x;
    const refZ = playerPos ? playerPos.z : camera.position.z;
    const dx = rec.wx - refX;
    const dz = rec.wz - refZ;
    const dLen = Math.hypot(dx, dz) || 1;
    const nx = dx / dLen;
    const nz = dz / dLen;

    // 投影到屏幕水平方向：sx > 0 在右侧，sy < 0 在屏幕上方（正前方）
    const sx = nx * _camRight.x + nz * _camRight.z;
    const sy = -(nx * _camFwd.x + nz * _camFwd.z);

    // 投射到屏幕矩形边缘（[-1, 1] 归一化框）
    const maxAbs = Math.max(Math.abs(sx), Math.abs(sy), 0.001);
    const ex = sx / maxAbs;
    const ey = sy / maxAbs;

    const leftPct = 50 + ex * 49;
    const topPct = 50 + ey * 49;
    const deg = (Math.atan2(ey, ex) * 180) / Math.PI + 90;

    rec.el.style.left = `${leftPct.toFixed(2)}%`;
    rec.el.style.top = `${topPct.toFixed(2)}%`;
    rec.el.style.setProperty('--edge-rot', `${deg.toFixed(1)}deg`);
  }

  function triggerDirectionalCallGlow({ wx = 0, wz = 0, charged = true, camera = null, playerPos = null } = {}) {
    const layer = ensureEdgeLayer();
    if (!layer) return false;
    while (activeEdgeGlows.length >= 2) {
      const old = activeEdgeGlows.shift();
      if (old?.el?.parentNode) old.el.parentNode.removeChild(old.el);
    }
    const el = document.createElement('div');
    el.className = `call-wave-edge-beacon${charged ? ' is-super' : ''}`;
    el.innerHTML = '<span class="cweb-halo"></span><span class="cweb-pip"></span>';
    layer.appendChild(el);
    const rec = {
      el,
      wx: Number(wx) || 0,
      wz: Number(wz) || 0,
      age: 0,
      dur: charged ? 2.4 : 1.5,
      charged: !!charged,
    };
    if (camera) positionEdgeGlow(rec, camera, playerPos);
    activeEdgeGlows.push(rec);
    return true;
  }

  function update(dt, camera = null, playerPos = null) {
    const step = Math.min(0.08, Math.max(0, Number(dt) || 0));
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.age += step;
      if (fx.age >= fx.dur) {
        removeEffectAt(i);
        continue;
      }
      fx.update(fx.age);
    }
    for (let i = activeEdgeGlows.length - 1; i >= 0; i--) {
      const rec = activeEdgeGlows[i];
      rec.age += step;
      if (rec.age >= rec.dur) {
        if (rec.el && rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
        activeEdgeGlows.splice(i, 1);
        continue;
      }
      if (camera) positionEdgeGlow(rec, camera, playerPos);
      const p = rec.age / rec.dur;
      const op = (p < 0.14 ? (p / 0.14) : Math.pow(Math.max(0, 1 - (p - 0.14) / 0.86), 1.35)) * 0.68;
      rec.el.style.opacity = op.toFixed(3);
    }
  }

  function clearAll() {
    while (activeEffects.length) removeEffectAt(activeEffects.length - 1);
    chargeGrp.visible = false;
    setCallChargeAudio(false);
    while (activeEdgeGlows.length) {
      const rec = activeEdgeGlows.pop();
      if (rec?.el?.parentNode) rec.el.parentNode.removeChild(rec.el);
    }
  }

  return {
    spawnCallWave,
    spawnCallReactRipple,
    setCallChargeVisual,
    spawnHeartBurst,
    spawnHighFiveBurst,
    spawnWishLantern,
    spawnHeadPatSparkles,
    spawnFlowerGiftBurst,
    spawnHandHoldLink,
    spawnPolaroidFlash,
    triggerDirectionalCallGlow,
    update,
    clearAll,
    getDebugState: () => ({
      activeEffects: activeEffects.length,
      activeEdgeGlows: activeEdgeGlows.length,
      charging: chargeGrp.visible,
    }),
  };
}
