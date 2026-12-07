import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  BEIJING1_MONUMENT_WORLD,
  BEIJING1_ROUTES,
  BEIJING1_ATTR_META,
  getBeijing1RouteById,
  gradeForAttrScore,
  loadBeijing1Career,
  saveBeijing1Career,
  appendBeijing1FlightRecord,
  computeBeijing1PilotProfile,
} from './campus-flight-routes.js';
export {
  BEIJING1_MONUMENT_WORLD,
  BEIJING1_ROUTES,
  BEIJING1_ATTR_META,
  getBeijing1RouteById,
  gradeForAttrScore,
  loadBeijing1Career,
  saveBeijing1Career,
  appendBeijing1FlightRecord,
  computeBeijing1PilotProfile,
};

/**
 * 北航 · 1958「北京一号」HD-2D 蓝天试飞挑战（Beijing-1 HD-2D Flight Simulator & QTE Game）
*/

// 兼容 dev (/demo3d/) 与生产 (dist/ 根目录或 /demo3d/) 的静态高清图路径
function hd2dAssetUrl(filename) {
  return `./assets/${filename}`;
}

// 4 档即时动作评价元信息（与全游 HD-2D 青石深海玻璃色盘完全统一）
const EVAL_TIERS = {
  perfect: { label: '完美', badge: '完美', color: '#ffd458', border: 'rgba(255, 212, 88, 0.78)', bg: 'rgba(19, 45, 59, 0.94)', rankVal: 4 },
  great:   { label: '很好', badge: '很好', color: '#7ef0a8', border: 'rgba(126, 240, 168, 0.72)', bg: 'rgba(16, 44, 52, 0.94)', rankVal: 3 },
  good:    { label: '合格', badge: '合格', color: '#84e4ff', border: 'rgba(132, 228, 255, 0.68)', bg: 'rgba(15, 38, 52, 0.94)', rankVal: 2 },
  bad:     { label: '糟糕', badge: '糟糕', color: '#ff7b7b', border: 'rgba(242, 134, 134, 0.78)', bg: 'rgba(54, 20, 26, 0.94)', rankVal: 1 },
};

// 全游统一细线单色 SVG 图标（零系统 Emoji，与大厅/校园 HUD 一体化）
const BJ1_SVG_SOUND_ON = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.8L8.8 3.4v9.2L5.3 9.8H2.5Z"/><path d="M11.2 5.7a3.2 3.2 0 0 1 0 4.6"/><path d="M13 4a5.6 5.6 0 0 1 0 8"/></svg>`;
const BJ1_SVG_SOUND_OFF = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.8L8.8 3.4v9.2L5.3 9.8H2.5Z"/><path d="M11 6l3.5 4M14.5 6L11 10"/></svg>`;
const BJ1_SVG_RESET = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 8a5.2 5.2 0 1 1-1.3-3.5"/><path d="M13.4 2.8v2.6h-2.6"/></svg>`;
const BJ1_SVG_PULL = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 11.2 13.4 6.2"/><path d="M7.6 8.8 5.2 5.2"/><path d="M10.4 3.4 13.6 3.2 12.6 6.2"/></svg>`;
const BJ1_SVG_GEAR = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5h10M8 3.5v5.5"/><circle cx="8" cy="11.5" r="2.3"/><path d="M4.8 3.5 7 7.6M11.2 3.5 9 7.6"/></svg>`;
const BJ1_SVG_FLAP = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 7.5c2.2-1.8 5.2-2.2 7.8-1l-0.6 2.8c-2.6.2-5.2.1-7.2-1.8Z"/><path d="M10.2 7.6 14 11.2"/><path d="M11.6 11.6 14.3 11.5 13.8 8.8"/></svg>`;
const BJ1_SVG_BRAKE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="4.2"/><path d="M2.6 5.2a6.4 6.4 0 0 0 0 5.6M13.4 5.2a6.4 6.4 0 0 1 0 5.6"/><circle cx="8" cy="8" r="1.2"/></svg>`;
const BJ1_SVG_SMOKE = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 11.5c2.5-1 3.8-3 6-4 1.8-.8 3.2-2 4.8-3.8"/><path d="M4 13.2c2.4-.9 4-2.4 6-3.3 1.4-.6 2.6-1.4 3.6-2.5"/></svg>`;

function makeWingSealSvg(gradeText, isFailed = false) {
  const accent = isFailed ? '#ff7b7b' : (gradeText === 'S' ? '#ffd458' : (gradeText === 'A' ? '#84e4ff' : '#7ef0a8'));
  const fillBg = isFailed ? 'rgba(124, 38, 44, 0.38)' : 'rgba(26, 76, 98, 0.42)';
  return `<svg class="bj1-seal-svg" viewBox="0 0 84 68" width="84" height="68" aria-hidden="true">
    <path d="M6 34 L22 24 L26 29 L11 36 Z M10 40 L24 33 L27 37 L15 43 Z M78 34 L62 24 L58 29 L73 36 Z M74 40 L60 33 L57 37 L69 43 Z" fill="${accent}" opacity="0.68"/>
    <polygon points="42,6 63,18 63,46 42,60 21,46 21,18" fill="${fillBg}" stroke="${accent}" stroke-width="1.6"/>
    <polygon points="42,11 58,20.5 58,43.5 42,54 26,43.5 26,20.5" fill="none" stroke="rgba(234,246,252,0.22)" stroke-width="1"/>
    <text x="42" y="${isFailed ? 38 : 40}" text-anchor="middle" fill="${accent}" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-weight="900" font-size="${isFailed ? 14 : 24}">${gradeText}</text>
  </svg>`;
}

// 36 号跑道几何边界（与 3D 跑道网格严格一致：宽 48m / 铺装道肩 72m，长 2100m：z ∈ [-1820, +280]）
const RUNWAY_LIMITS = {
  halfWidth: 24,
  safeTouchHalfWidth: 30,
  excursionHalfWidth: 34,
  southZ: 280,
  northZ: -1820,
  overrunZ: -1825,
};

// ======================================================
// 1. 航空音效合成器（柔和双发活塞底噪 + 清脆奖励和弦 + 明确驾驶舱警报/错误蜂鸣，绝不互相遮盖）
// ======================================================
class FlightAudioEngine {
  constructor() {
    this.ctx = null;
    this.engGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.muted = false;
  }

  unlock() {
    if (typeof window === 'undefined' || this.muted) return;
    if (!this.ctx) {
      this.start();
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  start() {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.osc1) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = this.muted ? 0.0001 : 0.010;

    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 48;

    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.osc2.frequency.value = 96.5;

    this.osc1.connect(filter);
    this.osc2.connect(filter);
    filter.connect(this.engGain);
    this.engGain.connect(this.ctx.destination);
    this._filter = filter;
    this.osc1.start();
    this.osc2.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.updateEngine(0, 0, true);
    } else {
      this.start();
      this.sfxGradeGood();
    }
    return this.muted;
  }

  updateEngine(throttle, airspeedKmh, paused) {
    if (!this.ctx || !this.engGain || !this.osc1) return;
    const t = this.ctx.currentTime;
    if (paused || this.muted) {
      this.engGain.gain.setTargetAtTime(0.0001, t, 0.08);
      return;
    }
    const rpmNorm = Math.min(1.20, throttle * 0.85 + (airspeedKmh / 260) * 0.25);
    const baseFreq = 40 + rpmNorm * 70;
    this.osc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.osc2.frequency.setTargetAtTime(baseFreq * 2.01, t, 0.06);
    this._filter.frequency.setTargetAtTime(155 + rpmNorm * 260, t, 0.08);
    // 发动机底噪克制控制在 0.010~0.032，确保奖励清音与错误报警永远清晰入耳
    this.engGain.gain.setTargetAtTime(0.010 + throttle * 0.022, t, 0.08);
  }

  stop() {
    if (this.osc1) { try { this.osc1.stop(); this.osc1.disconnect(); } catch {} this.osc1 = null; }
    if (this.osc2) { try { this.osc2.stop(); this.osc2.disconnect(); } catch {} this.osc2 = null; }
    if (this.engGain) { try { this.engGain.disconnect(); } catch {} this.engGain = null; }
  }

  tone(freq, dur, type = 'sine', vol = 0.14, endFreq = null, delay = 0) {
    if (this.muted) return;
    if (!this.ctx) this.start();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0005, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.014, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.025);
  }

  // 机械拨档/推杆伺服反馈（短促干脆，不抢占奖励/报警音）
  sfxServo(up = true) {
    this.tone(up ? 280 : 380, 0.12, 'triangle', 0.09, up ? 430 : 230, 0);
    this.tone(up ? 620 : 450, 0.055, 'sine', 0.075, null, 0.10);
  }

  // QTE 触发提示音（清亮双敲铃）
  sfxQteAppear() {
    this.tone(784, 0.08, 'triangle', 0.14, null, 0);
    this.tone(1175, 0.12, 'sine', 0.16, null, 0.065);
  }

  // 做对了 · 完美奖励（明亮华丽四音上行和弦 + 高音叮咚泛音，辨识度极高）
  sfxGradePerfect(combo = 1) {
    const mul = Math.min(1.28, 1 + (combo - 1) * 0.035);
    this.tone(523.25 * mul, 0.09, 'triangle', 0.17, null, 0);
    this.tone(659.25 * mul, 0.10, 'triangle', 0.18, null, 0.055);
    this.tone(783.99 * mul, 0.12, 'triangle', 0.19, null, 0.11);
    this.tone(1046.5 * mul, 0.28, 'sine', 0.22, null, 0.17);
    this.tone(1567.98 * mul, 0.22, 'sine', 0.11, null, 0.19);
  }

  // 做对了 · 很好奖励（清脆明快三音上行）
  sfxGradeGreat() {
    this.tone(587.33, 0.09, 'triangle', 0.16, null, 0);
    this.tone(783.99, 0.10, 'triangle', 0.17, null, 0.065);
    this.tone(1174.66, 0.22, 'sine', 0.19, null, 0.13);
  }

  // 做对了 · 合格奖励（清澈双音肯定铃）
  sfxGradeGood() {
    this.tone(523.25, 0.09, 'triangle', 0.14, null, 0);
    this.tone(783.99, 0.16, 'sine', 0.16, null, 0.07);
  }

  // 做错了 · 扣分/违规错误警报（清晰醒目的双声下降错误蜂鸣，与奖励音形成强烈反差）
  sfxGradeBad() {
    this.tone(420, 0.14, 'sawtooth', 0.18, 310, 0);
    this.tone(210, 0.14, 'square', 0.11, 165, 0);
    this.tone(310, 0.22, 'sawtooth', 0.19, 190, 0.15);
    this.tone(155, 0.22, 'square', 0.12, 110, 0.15);
  }

  // 阶段里程碑达成（温暖航空叮咚提示音）
  sfxMilestone() {
    this.tone(523.25, 0.10, 'sine', 0.14, null, 0);
    this.tone(659.25, 0.11, 'triangle', 0.15, null, 0.08);
    this.tone(1046.5, 0.24, 'sine', 0.16, null, 0.16);
  }

  sfxQtePerfect(combo = 1) { this.sfxGradePerfect(combo); }
  sfxQteGood() { this.sfxGradeGreat(); }

  sfxRingPass(bullseye = false, combo = 1) {
    const base = 659.25 * Math.min(1.36, 1 + (combo - 1) * 0.045);
    this.tone(base, 0.09, 'triangle', 0.17, null, 0);
    this.tone(base * 1.25, 0.11, 'triangle', 0.18, null, 0.06);
    this.tone(base * 1.5, 0.22, 'sine', 0.20, null, 0.12);
    if (bullseye) this.tone(base * 2.0, 0.26, 'sine', 0.14, null, 0.16);
  }

  sfxGust() {
    this.tone(220, 0.30, 'sawtooth', 0.13, 110, 0);
    this.tone(760, 0.10, 'square', 0.14, 520, 0.04);
    this.tone(760, 0.10, 'square', 0.14, 520, 0.18);
  }

  // 驾驶舱主警告蜂鸣器（急促双/三联电子滴答报警，超速/失速/未放轮/巡航开轮/跑道尽头立刻入耳）
  sfxWarn(urgent = false) {
    const fHi = urgent ? 960 : 820;
    const fLo = urgent ? 680 : 620;
    const vol = urgent ? 0.18 : 0.14;
    this.tone(fHi, 0.085, 'square', vol, null, 0);
    this.tone(fLo, 0.095, 'square', vol, null, 0.105);
    if (urgent) this.tone(fHi, 0.095, 'square', vol, null, 0.215);
  }

  sfxCrashFail() {
    if (this.muted) return;
    if (!this.ctx) this.start();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const len = Math.floor(this.ctx.sampleRate * 0.45);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 440;
    const g = this.ctx.createGain();
    g.gain.value = 0.26;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    src.start();
    this.tone(165, 0.32, 'sawtooth', 0.20, 48, 0);
    this.tone(420, 0.14, 'square', 0.14, 340, 0.14);
    this.tone(310, 0.16, 'square', 0.14, 220, 0.30);
    this.tone(185, 0.36, 'sawtooth', 0.15, 118, 0.48);
  }

  sfxTouchdown() {
    if (this.muted) return;
    if (!this.ctx) this.start();
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.26);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.20;
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start();
    this.tone(126, 0.18, 'sine', 0.18, 44, 0);
  }

  sfxVictory() {
    [[523.25, 0], [659.25, 0.09], [783.99, 0.18], [1046.5, 0.29], [783.99, 0.50], [1046.5, 0.61], [1318.5, 0.74]].forEach(([f, d], i) => {
      this.tone(f, i === 6 ? 0.52 : 0.14, 'triangle', 0.18, null, d);
      this.tone(f * 0.5, i === 6 ? 0.52 : 0.14, 'sine', 0.12, null, d);
    });
  }
}

// ======================================================
// 2. 1:1 实拍精雕「北京一号」高清机身/徽标/机翼/国旗贴图与可操控 3D 银鹰模型
// （与校园老主楼东坪纪念雕塑完全同源：亮银蒙皮 + 红橙 Z 形闪电腰线 + 5 扇银框客舱方窗
// + 阶梯四格风挡 + 下单翼梯形圆尖主翼 + 双发大红星形活塞发动机银环罩 + 圆顶垂尾五星红旗）
// ======================================================
function makeFuselageTex() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const ctx = cv.getContext('2d');
  // 金属银铝基底 + 上亮下微暗圆筒立体过渡（u=0/1 机腹，u=0.5 机背，u=0.25/0.75 左右机侧）
  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0.00, '#aeb6bf');
  bg.addColorStop(0.25, '#d8dfe6');
  bg.addColorStop(0.50, '#f2f5f8');
  bg.addColorStop(0.75, '#d8dfe6');
  bg.addColorStop(1.00, '#aeb6bf');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 512);

  // 精细铝合金机身蒙皮环向拼缝线
  ctx.strokeStyle = 'rgba(90, 100, 114, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 36; y < 480; y += 44) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }

  // 左右两侧严格对称绘制标志性「北京一号」红橙闪电腰线与 5 扇方形客舱舷窗（v=0 机尾 y=512 → v=1 机头 y=0）
  const drawSide = (uc, dir) => {
    const up = (d) => uc + dir * d;
    ctx.fillStyle = '#c83420';
    // 机头双红橙细条（机头尖延展至机首徽标区）
    ctx.fillRect(up(-10) - 3, 18, 6, 116);
    ctx.fillRect(up(6) - 2, 22, 4, 110);
    // 标志性 Z 形红橙闪电折步 + 主腰线色带
    ctx.beginPath();
    ctx.moveTo(up(-14), 134);
    ctx.lineTo(up(-4), 134);
    ctx.lineTo(up(-4), 184);
    ctx.lineTo(up(24), 160);
    ctx.lineTo(up(24), 456);
    ctx.lineTo(up(-6), 446);
    ctx.lineTo(up(-6), 206);
    ctx.lineTo(up(-22), 206);
    ctx.closePath();
    ctx.fill();
    // 闪电下缘伴随细红饰线
    ctx.fillRect(up(-18) - 2, 212, 4, 225);

    // 红腰带内 5 扇深炭黑方形客舱舷窗（带银框高光）
    ctx.fillStyle = '#1b222b';
    ctx.strokeStyle = '#dce2e8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const wy = 212 + i * 36;
      const wx = Math.min(up(-2), up(18));
      const ww = Math.abs(up(18) - up(-2));
      ctx.fillRect(wx, wy, ww, 20);
      ctx.strokeRect(wx, wy, ww, 20);
    }
  };
  drawSide(256, 1);
  drawSide(768, -1);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeNoseLogoTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 96);
  ctx.strokeStyle = '#c83020';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(54, 52, 26, Math.PI * 0.55, Math.PI * 1.65);
  ctx.stroke();
  ctx.fillStyle = '#c83020';
  ctx.beginPath();
  ctx.moveTo(56, 18); ctx.lineTo(74, 18); ctx.lineTo(58, 76); ctx.lineTo(44, 76); ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(42, 26); ctx.lineTo(62, 18); ctx.lineTo(58, 30); ctx.lineTo(40, 34); ctx.closePath();
  ctx.fill();
  ctx.beginPath(); ctx.arc(42, 46, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'italic bold 40px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('北京-1', 80, 52);
  ctx.fillRect(66, 76, 174, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeWingTextTex(txt, bgHex = null, fgHex = '#c2241e') {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 192;
  const ctx = cv.getContext('2d');
  if (bgHex) { ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 512, 192); }
  ctx.fillStyle = fgHex;
  ctx.font = txt.includes('北京')
    ? 'bold 92px "Microsoft YaHei", "SimHei", Arial, sans-serif'
    : 'bold 104px Arial, "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, 256, 98);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeFlagTex() {
  const cv = document.createElement('canvas');
  cv.width = 192; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#d4221e'; ctx.fillRect(0, 0, 192, 128);
  const drawStar = (cx, cy, r) => {
    ctx.fillStyle = '#f8d228';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const a2 = a1 + Math.PI / 5;
      const x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
      const x2 = cx + Math.cos(a2) * r * 0.42, y2 = cy + Math.sin(a2) * r * 0.42;
      if (i === 0) ctx.moveTo(x1, y1); else ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.closePath(); ctx.fill();
  };
  drawStar(34, 36, 17);
  drawStar(64, 18, 6); drawStar(74, 32, 6); drawStar(74, 48, 6); drawStar(64, 62, 6);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 1958 北航试飞站机库/航站楼 7.5:1 原比例高清招牌贴图
function makeHangarBannerTex(txt, bgHex = '#b82822', fgHex = '#fff4d2') {
  const W = 1500, H = 200;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  // 复古砖红航站楼标牌底色 + 上下细微建筑光影渐变
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#c62e26');
  g.addColorStop(0.5, bgHex);
  g.addColorStop(1, '#981d18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 双层奶金典雅镶边（左右留足安全边距，UV 1:1 严丝对齐 PlaneGeometry(36, 4.8)）
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  ctx.fillStyle = fgHex;
  ctx.font = '900 94px "SimHei", "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(42, 6, 4, 0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 3;
  ctx.fillText(txt, W * 0.5, H * 0.53, W - 120);

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

// 机场跑道标准 ICAO Annex 14 / 民航 MH 5001 硬朗直折黑体数字贴图（无圆润字体，高精零拉伸）
function makeRunwayNumberTex(codeStr) {
  const W = 512, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // 用真实机场标准直折几何块精确绘制 0/1/3/6/8（硬朗平直切角黑体，杜绝 Arial Black 臃肿圆润字形）
  const drawIcaoDigit = (ch, ox, oy, dw, dh) => {
    const sw = dw * 0.24; // 标准竖笔宽
    const sh = dh * 0.115; // 标准横笔高
    const c = sw * 0.62; // 硬朗 45° 外切角
    ctx.fillStyle = '#eef2f6';
    const r = (x, y, w, h) => ctx.fillRect(ox + x, oy + y, w, h);
    const poly = (pts) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(ox + px, oy + py);
        else ctx.lineTo(ox + px, oy + py);
      });
      ctx.closePath();
      ctx.fill();
    };

    if (ch === '1') {
      // 标准跑道窄直体「1」：垂直粗干 + 左上斜勾 + 底部横衬脚
      poly([
        [dw * 0.56 - sw * 0.5, 0],
        [dw * 0.56 + sw * 0.5, 0],
        [dw * 0.56 + sw * 0.5, dh],
        [dw * 0.56 - sw * 0.5, dh],
      ]);
      poly([
        [dw * 0.18, sh * 1.15],
        [dw * 0.56 - sw * 0.45, 0],
        [dw * 0.56 - sw * 0.45, sh * 1.15],
        [dw * 0.18, sh * 2.15],
      ]);
      r(dw * 0.18, dh - sh, dw * 0.72, sh);
    } else if (ch === '3') {
      // 标准跑道硬朗直折黑体「3」：平直顶底横 + 锐利斜切外角 + 中腰直横
      poly([
        [0, 0], [dw - c, 0], [dw, c], [dw, dh * 0.44], [dw - c * 0.75, dh * 0.50],
        [dw, dh * 0.56], [dw, dh - c], [dw - c, dh], [0, dh],
        [0, dh - sh], [dw - sw, dh - sh], [dw - sw, dh * 0.50 + sh * 0.48],
        [dw * 0.22, dh * 0.50 + sh * 0.48], [dw * 0.22, dh * 0.50 - sh * 0.48],
        [dw - sw, dh * 0.50 - sh * 0.48], [dw - sw, sh], [0, sh],
      ]);
    } else if (ch === '6') {
      // 标准跑道硬朗直折黑体「6」：八角切边直折闭环，零圆弧软塌感
      // 外轮廓（带顶右开口）
      poly([
        [c, 0], [dw, 0], [dw, sh], [sw, sh], [sw, dh * 0.44],
        [dw - c, dh * 0.44], [dw, dh * 0.44 + c], [dw, dh - c], [dw - c, dh],
        [c, dh], [0, dh - c], [0, c],
      ]);
      // 挖空下腹矩形内窗
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(ox + sw, oy + dh * 0.44 + sh, dw - sw * 2, dh - (dh * 0.44 + sh) - sh);
      ctx.globalCompositeOperation = 'source-over';
    } else if (ch === '8') {
      // 标准跑道硬朗直折黑体「8」：双八角硬朗直框
      poly([
        [c, 0], [dw - c, 0], [dw, c], [dw, dh * 0.44], [dw - c * 0.6, dh * 0.50],
        [dw, dh * 0.56], [dw, dh - c], [dw - c, dh], [c, dh], [0, dh - c],
        [0, dh * 0.56], [c * 0.6, dh * 0.50], [0, dh * 0.44], [0, c],
      ]);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(ox + sw, oy + sh, dw - sw * 2, dh * 0.50 - sh * 1.50);
      ctx.fillRect(ox + sw, oy + dh * 0.50 + sh * 0.50, dw - sw * 2, dh * 0.50 - sh * 1.50);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  const chars = String(codeStr).split('');
  const dw = 178;
  const dh = 468;
  const gap = 52;
  const totalW = chars.length * dw + (chars.length - 1) * gap;
  const startX = (W - totalW) * 0.5;
  const startY = (H - dh) * 0.5;
  chars.forEach((ch, idx) => {
    drawIcaoDigit(ch, startX + idx * (dw + gap), startY, dw, dh);
  });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  return tex;
}

// 纯圆形径向渐变发光亮点贴图
function makeCircularLightHaloTex(innerCol = 'rgba(255,252,232,1)', midCol = 'rgba(255,232,158,0.48)', outerCol = 'rgba(255,210,110,0)') {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0.00, innerCol);
  g.addColorStop(0.24, innerCol);
  g.addColorStop(0.52, midCol);
  g.addColorStop(1.00, outerCol);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRunwayTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 2048;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#333840';
  ctx.fillRect(0, 0, 512, 2048);
  ctx.fillStyle = 'rgba(20, 22, 26, 0.34)';
  ctx.fillRect(168, 160, 176, 1728);
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(24, 0, 10, 2048);
  ctx.fillRect(478, 0, 10, 2048);
  for (let y = 250; y < 1800; y += 68) {
    ctx.fillRect(251, y, 10, 38);
  }
  for (const ty of [26, 1946]) {
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(54 + k * 40, ty, 24, 76);
      ctx.fillRect(434 - k * 40, ty, 24, 76);
    }
  }
  // 跑道号 36 / 18 改由独立 512×512 高清零拉伸标准 ICAO 直折黑体标牌绘制，彻底告别 10.9× 纵拉模糊圆润字体
  for (const ay of [330, 1718]) {
    ctx.fillRect(108, ay - 42, 54, 84);
    ctx.fillRect(350, ay - 42, 54, 84);
  }
  for (const dy of [235, 425, 1623, 1813]) {
    ctx.fillRect(118, dy - 20, 18, 40);
    ctx.fillRect(148, dy - 20, 18, 40);
    ctx.fillRect(346, dy - 20, 18, 40);
    ctx.fillRect(376, dy - 20, 18, 40);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  return tex;
}

// 360° 零多边形负担的「1958 京郊西山燕山叠嶂 + 远眺古都金琉璃晨霭剪影」全景天空球纹理
function makeBeijingHorizonSkyTex() {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 512;
  const ctx = cv.getContext('2d');

  // 澄澈秋日北京蓝天渐变（北航金秋试飞晴空）
  const sky = ctx.createLinearGradient(0, 0, 0, 345);
  sky.addColorStop(0.00, '#2a66b8');
  sky.addColorStop(0.42, '#5ba2e6');
  sky.addColorStop(0.78, '#9fd2f8');
  sky.addColorStop(0.94, '#dfeef8');
  sky.addColorStop(1.00, '#f6e9cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 2048, 355);

  // 地平线以下柔和林野底色
  const low = ctx.createLinearGradient(0, 345, 0, 512);
  low.addColorStop(0, '#c8dcc0');
  low.addColorStop(0.3, '#5d8354');
  low.addColorStop(1, '#3d5c3a');
  ctx.fillStyle = low;
  ctx.fillRect(0, 345, 2048, 167);

  // 远景第一层：水墨青黛太行/燕山天际远峰
  const drawRidge = (baseY, amp, freq1, freq2, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 380);
    for (let x = 0; x <= 2048; x += 8) {
      const th = (x / 2048) * Math.PI * 2;
      // 北向与西向峰峦更高耸，东南向（古都平原方向）豁然开朗
      const dirWeight = 0.45 + 0.55 * Math.max(0, Math.cos(th - 1.6));
      const h = (Math.sin(th * freq1) * 0.5 + Math.cos(th * freq2 + 1.1) * 0.35 + Math.sin(th * 13) * 0.15 + 1.0) * amp * dirWeight;
      ctx.lineTo(x, baseY - h);
    }
    ctx.lineTo(2048, 380);
    ctx.closePath();
    ctx.fill();
  };
  drawRidge(342, 42, 3, 7, 'rgba(112, 148, 178, 0.58)');
  drawRidge(346, 28, 5, 9, 'rgba(84, 122, 142, 0.68)');

  // 东南地平线晨霭中隐约浮现的「1958 古都北京天际剪影」（景山万春亭 + 故宫重檐飞脊 + 北海白塔剪影，意境悠远不突兀）
  const cx = 1520, by = 344;
  ctx.fillStyle = 'rgba(138, 112, 96, 0.55)';
  // 古城墙平缓线
  ctx.fillRect(cx - 190, by - 5, 380, 6);
  // 太和殿/天安门重檐剪影
  for (const [ox, w, h] of [[-95, 34, 11], [-38, 46, 16], [18, 38, 13], [115, 28, 10]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox - w * 0.62, by - 4);
    ctx.quadraticCurveTo(cx + ox, by - h, cx + ox - w * 0.35, by - h);
    ctx.lineTo(cx + ox + w * 0.35, by - h);
    ctx.quadraticCurveTo(cx + ox, by - h, cx + ox + w * 0.62, by - 4);
    ctx.closePath();
    ctx.fill();
  }
  // 景山小丘与万春亭剪影
  ctx.beginPath();
  ctx.arc(cx + 68, by + 8, 26, Math.PI * 1.15, Math.PI * 1.85);
  ctx.fill();
  ctx.fillRect(cx + 63, by - 25, 10, 8);
  // 北海白塔远影
  ctx.fillStyle = 'rgba(235, 232, 222, 0.68)';
  ctx.beginPath();
  ctx.arc(cx - 142, by - 11, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 143.5, by - 21, 3, 9);

  // 地平线金色晨雾柔光带
  const mist = ctx.createLinearGradient(0, 326, 0, 360);
  mist.addColorStop(0, 'rgba(255,244,220,0)');
  mist.addColorStop(0.55, 'rgba(255,244,220,0.46)');
  mist.addColorStop(1, 'rgba(210,230,205,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 326, 2048, 34);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlayableBeijing1() {
  const root = new THREE.Group();
  root.name = 'Playable_Beijing1';

  // 局部坐标系对齐校园雕塑：model 内 +Z 为机头，通过 rotation.y = Math.PI 转向飞行世界前向 -Z
  const model = new THREE.Group();
  model.rotation.y = Math.PI;
  root.add(model);

  const matSilver = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.28, metalness: 0.60 });
  const matTrim   = new THREE.MeshStandardMaterial({ color: 0xeef3f7, roughness: 0.22, metalness: 0.72 });
  const matRed    = new THREE.MeshStandardMaterial({ color: 0xc83420, roughness: 0.34, metalness: 0.22 });
  const matGlass  = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, roughness: 0.14, metalness: 0.56 });
  const matBlack  = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.48, metalness: 0.32 });
  const matIntake = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85 });
  const matTire   = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.85 });
  const matYellow = new THREE.MeshStandardMaterial({ color: 0xf2c824, roughness: 0.38 });
  const matFlap   = new THREE.MeshStandardMaterial({ color: 0xc4ced8, roughness: 0.32, metalness: 0.54 });

  // 1) 流线雪茄型铝合金机身（复刻「北京一号」平滑收尖机头 + 高挑客舱椭圆截面 + 精致尾锥）
  const fusePts = [
    new THREE.Vector2(0.02, -3.12),
    new THREE.Vector2(0.11, -2.92),
    new THREE.Vector2(0.22, -2.42),
    new THREE.Vector2(0.35, -1.78),
    new THREE.Vector2(0.46, -1.05),
    new THREE.Vector2(0.51, -0.30),
    new THREE.Vector2(0.51,  0.68),
    new THREE.Vector2(0.49,  1.28),
    new THREE.Vector2(0.44,  1.88),
    new THREE.Vector2(0.34,  2.42),
    new THREE.Vector2(0.19,  2.86),
    new THREE.Vector2(0.06,  3.06),
    new THREE.Vector2(0.01,  3.12),
  ];
  const fuseGeo = new THREE.LatheGeometry(fusePts, 28);
  fuseGeo.rotateX(Math.PI * 0.5);
  fuseGeo.scale(0.92, 1.07, 1.0);
  fuseGeo.computeVertexNormals();
  const fuseMesh = new THREE.Mesh(
    fuseGeo,
    new THREE.MeshStandardMaterial({ map: makeFuselageTex(), roughness: 0.29, metalness: 0.52 })
  );
  model.add(fuseMesh);

  // 机头两侧经典飞翼红环「1 北京-1」标志贴片
  const noseMat = new THREE.MeshStandardMaterial({
    map: makeNoseLogoTex(),
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.34,
    metalness: 0.25,
  });
  for (const s of [-1, 1]) {
    const nl = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.36), noseMat);
    nl.position.set(s * 0.438, 0.02, 1.72);
    nl.rotation.y = s * (Math.PI * 0.5 + 0.09);
    model.add(nl);
  }

  // 2) 实拍经典「阶梯式多格风挡驾驶舱」+ 银色窗框立柱 + 背部金属斜向通信天线
  const cockpitGrp = new THREE.Group();
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.92), matSilver);
  canopyRoof.position.set(0, 0.45, 1.08);
  const canopyBack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.48, 12), matSilver);
  canopyBack.rotation.x = Math.PI * 0.5;
  canopyBack.scale.set(1.0, 0.62, 1.0);
  canopyBack.position.set(0, 0.44, 0.56);
  const windFront = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.36), matGlass);
  windFront.position.set(0, 0.41, 1.56); windFront.rotation.x = 0.56;
  const windSide = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.21, 0.68), matGlass);
  windSide.position.set(0, 0.42, 1.24);
  cockpitGrp.add(canopyRoof, canopyBack, windFront, windSide);
  for (const mx of [-0.33, 0, 0.33]) {
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.25, 0.032), matTrim);
    mull.position.set(mx, 0.42, 1.63);
    mull.rotation.x = 0.56;
    cockpitGrp.add(mull);
  }
  const ant = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.32, 0.06), matTrim);
  ant.position.set(0, 0.68, 1.15); ant.rotation.x = -0.26;
  cockpitGrp.add(ant);
  model.add(cockpitGrp);

  // 3) 1:1 梯形微后掠下单翼 + 高辨识度后缘福勒襟翼（带鲜红内舱槽与滑轨）+ 机翼上表面可弹起红色扰流减速板 + 副翼 + 精确翼尖挂点
  const flaps = [], ailerons = [], spoilers = [], landingGlows = [], wingTipMarkers = [];
  const matWarnRed = new THREE.MeshStandardMaterial({ color: 0xd93424, roughness: 0.36, metalness: 0.18 });
  const matDarkBay = new THREE.MeshStandardMaterial({ color: 0x2a1c1b, roughness: 0.85, metalness: 0.20 });
  const matSpoilerTop = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, roughness: 0.28, metalness: 0.62 });
  const matLightGlow = new THREE.MeshBasicMaterial({ color: 0xfff3b8, transparent: true, opacity: 0.92 });
  for (const side of [-1, 1]) {
    const wg = new THREE.Group();
    const wShape = new THREE.Shape();
    wShape.moveTo(0.00,  0.94);
    wShape.lineTo(3.38,  0.46);
    wShape.quadraticCurveTo(3.58,  0.38, 3.58,  0.14);
    wShape.quadraticCurveTo(3.58, -0.14, 3.38, -0.20);
    wShape.lineTo(0.00, -0.58);
    wShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wShape, {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    wingGeo.translate(0, 0, -0.075);
    wingGeo.rotateX(Math.PI * 0.5);
    const wp = wingGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const spanT = THREE.MathUtils.clamp(wp.getX(i) / 3.58, 0, 1);
      wp.setY(i, wp.getY(i) * THREE.MathUtils.lerp(1.0, 0.42, spanT));
      if (side < 0) wp.setX(i, -wp.getX(i));
    }
    if (side < 0) {
      const idx = wingGeo.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const b = idx.getX(i + 1), c = idx.getX(i + 2);
          idx.setX(i + 1, c); idx.setX(i + 2, b);
        }
        idx.needsUpdate = true;
      } else {
        for (let i = 0; i < wp.count; i += 3) {
          const bx = wp.getX(i + 1), by = wp.getY(i + 1), bz = wp.getZ(i + 1);
          wp.setXYZ(i + 1, wp.getX(i + 2), wp.getY(i + 2), wp.getZ(i + 2));
          wp.setXYZ(i + 2, bx, by, bz);
        }
      }
    }
    wp.needsUpdate = true;
    wingGeo.computeVertexNormals();
    wg.add(new THREE.Mesh(wingGeo, matSilver));

    // 上下翼面醒目经典红字编号（+X 左翼「0 0 1」、-X 右翼「北京-1」）
    const callTex = makeWingTextTex(side > 0 ? '0  0  1' : '北京-1');
    const callMat = new THREE.MeshStandardMaterial({ map: callTex, transparent: true, alphaTest: 0.08, roughness: 0.40 });
    const topDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.52), callMat);
    topDecal.rotation.x = -Math.PI * 0.5;
    topDecal.position.set(side * 2.18, 0.086, 0.14);
    const botDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.52), callMat);
    botDecal.rotation.x = Math.PI * 0.5;
    botDecal.position.set(side * 2.18, -0.095, 0.14);
    wg.add(topDecal, botDecal);

    // 机翼前缘着陆灯（起落架放下时同步点亮）
    const wingLamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), matLightGlow.clone());
    wingLamp.position.set(side * 1.98, 0.00, 0.72);
    wg.add(wingLamp);
    landingGlows.push(wingLamp);

    // 高辨识度后缘福勒襟翼（展开时向后平移 + 下偏至 42°，露出红银襟翼舱壁与 3 道滑轨整流罩，追尾视角一眼可见）
    const flapRecess = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.068, 0.10), matWarnRed);
    flapRecess.position.set(side * 1.06, -0.015, -0.45);
    flapRecess.rotation.y = side * 0.105;
    wg.add(flapRecess);

    const flapPivot = new THREE.Group();
    const flapBaseZ = -0.46;
    flapPivot.position.set(side * 1.06, -0.025, flapBaseZ);
    flapPivot.rotation.y = side * 0.105;
    const flapMain = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.068, 0.36), matFlap);
    flapMain.position.set(0, 0, -0.17);
    const flapWarnStrip = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.072, 0.055), matWarnRed);
    flapWarnStrip.position.set(0, 0.004, -0.02);
    flapPivot.add(flapMain, flapWarnStrip);
    for (const fx of [-0.52, 0, 0.52]) {
      const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.30), matTrim);
      fairing.position.set(fx, -0.05, -0.14);
      flapPivot.add(fairing);
    }
    wg.add(flapPivot);
    flaps.push({ pivot: flapPivot, baseZ: flapBaseZ });

    // 主翼上表面双片「空气减速板 / 扰流板」（按 [B] 刹车或空中减速时 65° 向上弹起，追尾视角正面直击超爽）
    const spoilerWell = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.025, 0.40), matDarkBay);
    spoilerWell.position.set(side * 1.12, 0.088, -0.14);
    spoilerWell.rotation.y = side * 0.085;
    wg.add(spoilerWell);

    const spoilerPivot = new THREE.Group();
    spoilerPivot.position.set(side * 1.12, 0.098, 0.06); // 铰链在前缘 (+Z)，后端 (-Z) 绕 +X 正向旋转向上弹起
    spoilerPivot.rotation.y = side * 0.085;
    const spPlate = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.042, 0.42), matSpoilerTop);
    spPlate.position.set(0, 0.021, -0.21);
    // 面向追尾视角（背面/底面）涂鲜艳航空警示红 + 银色加强筋，弹起瞬间对比度拉满
    const spRedFace = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.032, 0.38), matWarnRed);
    spRedFace.position.set(0, -0.008, -0.21);
    const spRim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.052, 0.048), matWarnRed);
    spRim.position.set(0, 0.015, -0.40);
    const spJackL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.30, 6), matTrim);
    spJackL.position.set(-0.36, -0.14, -0.26);
    const spJackR = spJackL.clone();
    spJackR.position.x = 0.36;
    spoilerPivot.add(spPlate, spRedFace, spRim, spJackL, spJackR);
    wg.add(spoilerPivot);
    spoilers.push(spoilerPivot);

    // 外侧可动银色副翼（带微对比边条，压杆转向清晰可见）
    const ailPivot = new THREE.Group();
    ailPivot.position.set(side * 2.54, -0.01, -0.29);
    ailPivot.rotation.y = side * 0.105;
    const ailMesh = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.056, 0.24), matFlap);
    ailMesh.position.set(0, 0, -0.11);
    const ailEdge = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.060, 0.035), matRed);
    ailEdge.position.set(0, 0, -0.22);
    ailPivot.add(ailMesh, ailEdge);
    wg.add(ailPivot);
    ailerons.push({ pivot: ailPivot, side });

    // 绑定在真实上反角机翼尖端后缘的 3D 挂点（翻滚/俯仰/转向时涡流与拉烟毫米级紧贴双翼尖）
    const tipMarker = new THREE.Object3D();
    tipMarker.position.set(side * 3.56, 0.0, -0.14);
    wg.add(tipMarker);
    wingTipMarkers.push(tipMarker);

    wg.position.set(side * 0.34, -0.22, 0.0);
    wg.rotation.z = side * THREE.MathUtils.degToRad(5.5);
    model.add(wg);
  }

  // 4) 1:1 翼下双发星形活塞发动机短舱（新增：满推橙金排气尾焰光效）
  const props = [], propDiscs = [], exhaustGlows = [];
  const propDiscMat = new THREE.MeshBasicMaterial({ color: 0xdce6f0, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(side * 1.44, -0.15, 0.04);

    const rearBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.15, 1.50, 18), matSilver);
    rearBody.rotation.x = Math.PI * 0.5; rearBody.position.z = 0.15;
    const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.28, 10), matTrim);
    scoop.rotation.x = Math.PI * 0.5; scoop.position.set(0, 0.33, 0.44);
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.35, 0.50, 20), matRed);
    cowl.rotation.x = Math.PI * 0.5; cowl.position.z = 1.12;
    const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.336, 0.344, 0.06, 20), matTrim);
    ring1.rotation.x = Math.PI * 0.5; ring1.position.z = 1.04;
    const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.316, 0.324, 0.035, 20), matTrim);
    ring2.rotation.x = Math.PI * 0.5; ring2.position.z = 1.32;
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), matIntake);
    intake.rotation.x = Math.PI * 0.5; intake.position.z = 1.36;
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 12), matTrim);
    spinner.rotation.x = Math.PI * 0.5; spinner.position.z = 1.46;
    eg.add(rearBody, scoop, cowl, ring1, ring2, intake, spinner);

    // 发动机后部双排气热焰（高推力/冲刺时燃起琥珀金尾流）
    const exhMat = new THREE.MeshBasicMaterial({ color: 0xffa838, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
    const exhCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.92, 10), exhMat);
    exhCone.rotation.x = -Math.PI * 0.5;
    exhCone.position.set(0, -0.06, -0.78);
    eg.add(exhCone);
    exhaustGlows.push(exhCone);

    const pGrp = new THREE.Group();
    pGrp.position.z = 1.42;
    for (const bs of [-1, 1]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.70, 0.018), matBlack);
      bl.position.y = bs * 0.38;
      bl.rotation.y = bs * 0.22;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.12, 0.020), matYellow);
      tip.position.y = bs * 0.75;
      tip.rotation.y = bs * 0.22;
      pGrp.add(bl, tip);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.82, 22), propDiscMat);
    disc.position.z = 1.43;
    eg.add(pGrp, disc);
    props.push(pGrp);
    propDiscs.push(disc);
    model.add(eg);
  }

  // 5) 1:1 标志性「圆润弧顶垂直尾翼」（带双面五星红旗）+ 内嵌银色可动方向舵 + 梯形水平尾翼与升降舵
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(-2.90, 0.08);
  vTailShape.lineTo(-1.72, 0.18);
  vTailShape.lineTo(-2.34, 1.34);
  vTailShape.quadraticCurveTo(-2.60, 1.56, -2.82, 1.36);
  vTailShape.lineTo(-2.90, 0.08);
  vTailShape.closePath();
  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, {
    depth: 0.088,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  vTailGeo.translate(0, 0, -0.044);
  vTailGeo.rotateY(-Math.PI * 0.5);
  vTailGeo.computeVertexNormals();
  const vTail = new THREE.Mesh(vTailGeo, matSilver);

  const flagMat = new THREE.MeshStandardMaterial({ map: makeFlagTex(), roughness: 0.42 });
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), flagMat);
    fl.position.set(s * 0.068, 0.98, -2.58);
    fl.rotation.y = s * Math.PI * 0.5;
    model.add(fl);
  }

  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(0, 0.12, -2.88);
  const rudShape = new THREE.Shape();
  rudShape.moveTo(0, 0);
  rudShape.lineTo(0, 1.20);
  rudShape.quadraticCurveTo(-0.14, 1.12, -0.22, 0.85);
  rudShape.lineTo(-0.20, 0);
  rudShape.closePath();
  const rudGeo = new THREE.ExtrudeGeometry(rudShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  rudGeo.translate(0, 0, -0.03);
  rudGeo.rotateY(-Math.PI * 0.5);
  rudderPivot.add(new THREE.Mesh(rudGeo, matFlap));

  const hTailShape = new THREE.Shape();
  hTailShape.moveTo(-1.33, -2.86);
  hTailShape.lineTo(-1.33, -2.54);
  hTailShape.lineTo(-0.20, -2.14);
  hTailShape.lineTo( 0.20, -2.14);
  hTailShape.lineTo( 1.33, -2.54);
  hTailShape.lineTo( 1.33, -2.86);
  hTailShape.closePath();
  const hTailGeo = new THREE.ExtrudeGeometry(hTailShape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  hTailGeo.translate(0, 0, -0.036);
  hTailGeo.rotateX(Math.PI * 0.5);
  hTailGeo.computeVertexNormals();
  const hTail = new THREE.Mesh(hTailGeo, matSilver);
  hTail.position.y = 0.14;
  const hTailStripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.082, 0.05), matRed);
  hTailStripe.position.set(0, 0.14, -2.72);

  const elevPivot = new THREE.Group();
  elevPivot.position.set(0, 0.14, -2.86);
  const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.058, 0.26), matFlap);
  elevMesh.position.z = -0.12;
  elevPivot.add(elevMesh);
  model.add(vTail, rudderPivot, hTail, hTailStripe, elevPivot);

  // 6) 高辨识度前三点可收放起落架（大尺寸宽胎 + 镀铬液压柱 + 红色斜撑杆 + 联动分瓣起落架舱门 + 暖金着陆探照光锥）
  const gearDoors = [];
  const makeDoorPair = (px, py, pz, len, halfW) => {
    const pair = [];
    for (const s of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(px + s * halfW, py, pz);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(halfW, 0.028, len), matSilver);
      outer.position.set(-s * halfW * 0.5, 0, 0);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.92, 0.020, len * 0.92), matWarnRed);
      inner.position.set(-s * halfW * 0.5, 0.016, 0);
      piv.add(outer, inner);
      model.add(piv);
      pair.push({ pivot: piv, side: s });
    }
    return pair;
  };

  // 前起落架 + 机腹分瓣舱门 + 着陆探照灯与光锥
  gearDoors.push(...makeDoorPair(0, -0.45, 2.02, 0.92, 0.18));
  const noseGear = new THREE.Group();
  noseGear.position.set(0, -0.44, 2.08);
  const nStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.78, 10), matTrim);
  nStrut.position.y = -0.36;
  const nBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.62, 6), matWarnRed);
  nBrace.position.set(0, -0.24, -0.18);
  nBrace.rotation.x = 0.52;
  const nWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 14), matTire);
  nWheel.rotation.z = Math.PI * 0.5; nWheel.position.y = -0.74;
  const nHub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.155, 10), matTrim);
  nHub.rotation.z = Math.PI * 0.5; nHub.position.y = -0.74;
  // 机头前起落架着陆灯与柔光光锥
  const nLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), matLightGlow.clone());
  nLamp.position.set(0, -0.42, 0.10);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff2ba, transparent: true, opacity: 0.14,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const landingLightCone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.8, 14, 1, true), coneMat);
  landingLightCone.rotation.x = -Math.PI * 0.44;
  landingLightCone.position.set(0, -0.84, 3.05);
  noseGear.add(nStrut, nBrace, nWheel, nHub, nLamp, landingLightCone);
  model.add(noseGear);

  // 左右主起落架 + 短舱下分瓣舱门（尺寸醒目，放下/收起时追尾视角清晰可见机轮与红色舱门）
  const mainGears = [];
  for (const side of [-1, 1]) {
    gearDoors.push(...makeDoorPair(side * 1.44, -0.42, 0.02, 1.08, 0.24));
    const mg = new THREE.Group();
    mg.position.set(side * 1.44, -0.38, 0.06);
    const mStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.84, 10), matTrim);
    mStrut.position.y = -0.38;
    const mOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.30, 8), matYellow);
    mOleo.position.y = -0.58;
    const mBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.68, 6), matWarnRed);
    mBrace.position.set(-side * 0.18, -0.28, -0.10);
    mBrace.rotation.z = side * 0.56;
    const mWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16), matTire);
    mWheel.rotation.z = Math.PI * 0.5; mWheel.position.y = -0.78;
    const mHub = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.195, 12), matTrim);
    mHub.rotation.z = Math.PI * 0.5; mHub.position.y = -0.78;
    // 主起落架支柱附带醒目外侧银红轮舱挡板
    const mLegDoor = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.56, 0.32), matSilver);
    mLegDoor.position.set(side * 0.13, -0.34, 0.0);
    mg.add(mStrut, mOleo, mBrace, mWheel, mHub, mLegDoor);
    model.add(mg);
    mainGears.push(mg);
  }

  return {
    root, model, flaps, ailerons, spoilers, props, propDiscs, exhaustGlows,
    rudderPivot, elevPivot, noseGear, mainGears, gearDoors, landingLightCone, landingGlows,
    wingTipMarkers,
  };
}

// ======================================================
// 3. HD-2D 预制高清 1958 京秋飞行世界（360° 手绘全景穹顶 + 高清航拍地形 + 层叠燕山长城/西山香山立绘 + 吉卜力云海 + 连续 3D 空中引导航带）
// ======================================================
function makeSkyRibbonTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  // 柔和透明发光边条 + 连续前进箭头（沿航带方向流动指引）
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.00, 'rgba(255, 224, 110, 0.00)');
  g.addColorStop(0.12, 'rgba(255, 224, 110, 0.42)');
  g.addColorStop(0.50, 'rgba(255, 245, 180, 0.18)');
  g.addColorStop(0.88, 'rgba(255, 224, 110, 0.42)');
  g.addColorStop(1.00, 'rgba(255, 224, 110, 0.00)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // 居中高亮前进双箭头 Chevron
  ctx.strokeStyle = 'rgba(255, 252, 220, 0.95)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const ox of [72, 184]) {
    ctx.beginPath();
    ctx.moveTo(ox - 26, 26);
    ctx.lineTo(ox + 22, 64);
    ctx.lineTo(ox - 26, 102);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFeatheredLawnTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  // 中心柔和秋草绿，向四周边缘自然羽化透明，彻底融入 HD-2D 手绘京郊农田
  const gradX = ctx.createLinearGradient(0, 0, 256, 0);
  gradX.addColorStop(0.00, 'rgba(116, 142, 84, 0.00)');
  gradX.addColorStop(0.22, 'rgba(116, 142, 84, 0.88)');
  gradX.addColorStop(0.50, 'rgba(108, 134, 78, 0.96)');
  gradX.addColorStop(0.78, 'rgba(116, 142, 84, 0.88)');
  gradX.addColorStop(1.00, 'rgba(116, 142, 84, 0.00)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, 256, 512);
  // 细微草坪修剪条纹
  ctx.fillStyle = 'rgba(235, 224, 170, 0.08)';
  for (let x = 58; x < 198; x += 18) ctx.fillRect(x, 28, 9, 456);
  // 南北两端同样柔和羽化透明
  ctx.globalCompositeOperation = 'destination-in';
  const gradY = ctx.createLinearGradient(0, 0, 0, 512);
  gradY.addColorStop(0.00, 'rgba(255,255,255,0)');
  gradY.addColorStop(0.08, 'rgba(255,255,255,1)');
  gradY.addColorStop(0.92, 'rgba(255,255,255,1)');
  gradY.addColorStop(1.00, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, 256, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePainterlyTreeSpriteTex(palette) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 160);
  // 树干
  ctx.fillStyle = '#5a402c';
  ctx.fillRect(58, 102, 12, 48);
  ctx.fillStyle = '#3b281a';
  ctx.fillRect(65, 104, 5, 46);
  // 手绘吉卜力/HD-2D 团簇树冠
  const blobs = [
    [64, 92, 34, palette[0]], [40, 88, 26, palette[0]], [88, 90, 25, palette[0]],
    [52, 68, 30, palette[1]], [78, 70, 28, palette[1]], [64, 52, 27, palette[1]],
    [54, 52, 22, palette[2]], [72, 44, 19, palette[2]], [44, 72, 18, palette[2]],
  ];
  for (const [bx, by, br, col] of blobs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildBeijingScenicWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa6cde8);
  // 暖金秋日空气透视雾，将远端地面与 HD-2D 远山、全景穹顶天衣无缝融为一体
  scene.fog = new THREE.FogExp2(0xdcd8c4, 0.00018);

  const texLoader = new THREE.TextureLoader();
  const loadHDTex = (filename, opts = {}) => {
    const t = texLoader.load(hd2dAssetUrl(filename));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (opts.repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(opts.repeat[0], opts.repeat[1]);
    }
    return t;
  };

  // 1) 360° 预制高清 HD-2D 1958 京秋全景天空穹顶
  const skyMat = new THREE.MeshBasicMaterial({ map: makeBeijingHorizonSkyTex(), side: THREE.BackSide, fog: false });
  texLoader.load(hd2dAssetUrl('bj1_hd2d_sky.jpg'), (skyTex) => {
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.wrapS = THREE.RepeatWrapping;
    skyMat.map = skyTex;
    skyMat.needsUpdate = true;
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(7200, 40, 24), skyMat);
  skyDome.rotation.y = Math.PI * 0.32;
  scene.add(skyDome);

  // 金秋暖阳主光 + 柔和天空/秋林漫反射环境光
  const hemi = new THREE.HemisphereLight(0xfff4dd, 0x6b7e4c, 1.14);
  const sun = new THREE.DirectionalLight(0xffe9be, 1.56);
  sun.position.set(520, 680, 420);
  const rimLight = new THREE.DirectionalLight(0x9ecfff, 0.46);
  rimLight.position.set(-480, 240, -520);
  scene.add(hemi, sun, rimLight);

  // 2) 高清 HD-2D 鸟瞰金秋京郊田园与彩林无缝大地
  const terrainTex = loadHDTex('bj1_hd2d_terrain.jpg', { repeat: [32, 32] });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(24000, 24000),
    new THREE.MeshStandardMaterial({ map: terrainTex, color: 0xf4efe2, roughness: 0.92, metalness: 0.02 })
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = -1.25;
  ground.renderOrder = 0;
  scene.add(ground);

  // 试飞机场柔和羽化边缘草坪带（四边透明渐变，自然融入 HD-2D 农田，独立深度偏移零闪烁）
  const airfieldLawn = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 2760),
    new THREE.MeshStandardMaterial({
      map: makeFeatheredLawnTex(),
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  airfieldLawn.rotation.x = -Math.PI * 0.5;
  airfieldLawn.position.set(22, -0.55, -750);
  airfieldLawn.renderOrder = 1;
  scene.add(airfieldLawn);

  // 3) 正规 36 / 18 试飞机场跑道（Z ∈ [-1820, +280]）与 1958 北航试飞站机库塔台（各层严格无重叠、阶梯深度偏移零闪烁）
  const rwyShoulder = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 2260),
    new THREE.MeshStandardMaterial({
      color: 0x525a60,
      roughness: 0.90,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  rwyShoulder.rotation.x = -Math.PI * 0.5;
  rwyShoulder.position.set(0, -0.24, -770);
  rwyShoulder.renderOrder = 2;
  const rwyMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 2100),
    new THREE.MeshStandardMaterial({
      map: makeRunwayTex(),
      roughness: 0.80,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  rwyMesh.rotation.x = -Math.PI * 0.5;
  rwyMesh.position.set(0, 0.0, -770);
  rwyMesh.renderOrder = 4;
  scene.add(rwyShoulder, rwyMesh);

  // 独立高清 512×512 民航标准直折黑体跑道号「36」与「18」（严格保持 1:1.36 真实跑道比例，零拉伸锯齿与圆润字体）
  const makeRunwayNumMesh = (code, zPos, rotZ = 0) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 15.8),
      new THREE.MeshStandardMaterial({
        map: makeRunwayNumberTex(code),
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      })
    );
    m.rotation.x = -Math.PI * 0.5;
    m.rotation.z = rotZ;
    m.position.set(0, 0.03, zPos);
    m.renderOrder = 5;
    return m;
  };
  scene.add(makeRunwayNumMesh('36', 112, 0), makeRunwayNumMesh('18', -1652, Math.PI));

  // 东侧停机坪从 X=36.0 齐边接壤道肩
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 440),
    new THREE.MeshStandardMaterial({
      color: 0x626870,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.set(86, -0.18, -80);
  apron.renderOrder = 3;
  scene.add(apron);

  const matBrick = new THREE.MeshStandardMaterial({ color: 0xc95b48, roughness: 0.75 });
  const matWall  = new THREE.MeshStandardMaterial({ color: 0xebe6da, roughness: 0.76 });
  const matRoofB = new THREE.MeshStandardMaterial({ color: 0x456b8c, roughness: 0.65 });
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(46, 15, 64), matWall);
  hangar.position.set(106, 7.5, -40);
  const hangarRoof = new THREE.Mesh(new THREE.CylinderGeometry(23.5, 23.5, 64, 16, 1, false, 0, Math.PI), matRoofB);
  hangarRoof.rotation.z = Math.PI * 0.5; hangarRoof.rotation.y = Math.PI * 0.5;
  hangarRoof.position.set(106, 15, -40);
  // 对齐 36×4.8 宽高比（7.5:1）的高清「北航试飞站 · 1958」航站楼招牌，全字完整居中无裁切
  const hBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 4.8),
    new THREE.MeshBasicMaterial({ map: makeHangarBannerTex('北航试飞站 · 1958', '#b82822', '#fff4d2') })
  );
  hBanner.rotation.y = -Math.PI * 0.5;
  hBanner.position.set(82.88, 12.2, -40);

  const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(9, 28, 9), matWall);
  towerShaft.position.set(96, 14, -145);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 5.6, 5.5, 8), new THREE.MeshStandardMaterial({ color: 0x2a668f, roughness: 0.2 }));
  towerCab.position.set(96, 30.5, -145);
  const towerCap = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.2, 1.2, 8), matWall);
  towerCap.position.set(96, 33.8, -145);
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), new THREE.MeshBasicMaterial({ color: 0x64ff96 }));
  towerBeacon.position.set(96, 35.2, -145);

  const wsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 8, 6), matWall);
  wsPole.position.set(36, 4, 110);
  const wsCone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.6, 8), matBrick);
  wsCone.rotation.z = Math.PI * 0.45; wsCone.position.set(37.6, 7.6, 110);
  scene.add(hangar, hangarRoof, hBanner, towerShaft, towerCab, towerCap, towerBeacon, wsPole, wsCone);

  // 圆形发光跑道边灯
  const dummy = new THREE.Object3D();
  const edgePositions = [];
  for (let z = -1800; z <= 260; z += 38) {
    for (const sx of [-25.5, 25.5]) edgePositions.push([sx, z]);
  }
  const edgeBulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.36, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
    edgePositions.length
  );
  const edgeBases = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.10, 0.14, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.78 }),
    edgePositions.length
  );
  const edgeHaloCoords = new Float32Array(edgePositions.length * 3);
  edgePositions.forEach(([sx, z], idx) => {
    dummy.position.set(sx, 0.40, z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    edgeBulbs.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(sx, 0.13, z); dummy.updateMatrix();
    edgeBases.setMatrixAt(idx, dummy.matrix);
    edgeHaloCoords[idx * 3] = sx;
    edgeHaloCoords[idx * 3 + 1] = 0.44;
    edgeHaloCoords[idx * 3 + 2] = z;
  });
  edgeBulbs.instanceMatrix.needsUpdate = true;
  edgeBases.instanceMatrix.needsUpdate = true;
  const edgeHaloGeo = new THREE.BufferGeometry();
  edgeHaloGeo.setAttribute('position', new THREE.BufferAttribute(edgeHaloCoords, 3));
  const edgeHaloPts = new THREE.Points(
    edgeHaloGeo,
    new THREE.PointsMaterial({
      map: makeCircularLightHaloTex('rgba(255,253,234,1)', 'rgba(255,234,158,0.52)', 'rgba(255,210,110,0)'),
      size: 3.1,
      sizeAttenuation: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(edgeBases, edgeBulbs, edgeHaloPts);

  // 南端 ALS 引进灯（由一排排圆形翡翠绿发光灯珠 + 圆形光晕组成，视觉全部圆形统一）
  const alsCoords = [];
  for (let az = 285; az <= 621; az += 48) {
    const xs = az === 333
      ? [-11.5, -8.6, -5.7, -2.85, 0, 2.85, 5.7, 8.6, 11.5]
      : [-4.2, -2.1, 0, 2.1, 4.2];
    for (const ax of xs) alsCoords.push([ax, az]);
  }
  const alsBulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x86ffb4 }),
    alsCoords.length
  );
  const alsHaloPos = new Float32Array(alsCoords.length * 3);
  alsCoords.forEach(([ax, az], idx) => {
    dummy.position.set(ax, 0.42, az); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    alsBulbs.setMatrixAt(idx, dummy.matrix);
    alsHaloPos[idx * 3] = ax;
    alsHaloPos[idx * 3 + 1] = 0.46;
    alsHaloPos[idx * 3 + 2] = az;
  });
  alsBulbs.instanceMatrix.needsUpdate = true;
  const alsHaloGeo = new THREE.BufferGeometry();
  alsHaloGeo.setAttribute('position', new THREE.BufferAttribute(alsHaloPos, 3));
  const alsHaloPts = new THREE.Points(
    alsHaloGeo,
    new THREE.PointsMaterial({
      map: makeCircularLightHaloTex('rgba(218,255,232,1)', 'rgba(116,247,168,0.55)', 'rgba(80,230,140,0)'),
      size: 3.6,
      sizeAttenuation: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(alsBulbs, alsHaloPts);
  const papiLights = [];
  for (let i = 0; i < 4; i++) {
    const pm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pl = new THREE.Mesh(new THREE.SphereGeometry(1.05, 8, 8), pm);
    pl.position.set(-30 - i * 3.4, 1.05, 110);
    scene.add(pl);
    papiLights.push(pm);
  }

  // 4) 360° 无缝环抱交叠的 HD-2D 预制高清远山层叠立绘（6 组宽幅交错重叠，任何方向均无立绘边缘截断感）
  const gwTex = loadHDTex('bj1_hd2d_greatwall.png');
  const xsTex = loadHDTex('bj1_hd2d_xishan.png');
  const addCurvedDioramaRidge = ({ tex, cx, cz, radius, arcRad, height, rotY, tint = 0xffffff, yBase = -14, opacity = 0.98 }) => {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 32, 1, true, -arcRad * 0.5, arcRad);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: tint,
      transparent: true,
      opacity,
      alphaTest: 0.03,
      side: THREE.BackSide,
      depthWrite: false,
      fog: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, yBase + height * 0.5, cz);
    mesh.rotation.y = rotY;
    scene.add(mesh);
    return mesh;
  };

  // 全景中心略偏西以包裹五边空域 (-360, -560)，6 段宽幅弧幕（每段 1.48 rad ≈ 85°）形成 100% 连续交错 360° 群山
  // 北岭 · 燕山万里长城红叶山脊（正对 36 号跑道起飞与二边转弯视野）
  addCurvedDioramaRidge({
    tex: gwTex, cx: -320, cz: -580, radius: 2420, arcRad: 1.52, height: 860, rotY: Math.PI, tint: 0xfff8ef, yBase: -16,
  });
  // 西岭 · 西山香山红叶与玉泉山玉峰塔（完整覆盖三边顺风巡航视野）
  addCurvedDioramaRidge({
    tex: xsTex, cx: -320, cz: -560, radius: 2260, arcRad: 1.56, height: 780, rotY: -Math.PI * 0.50, tint: 0xfff6ea, yBase: -16,
  });
  // 西北衔接山脊（稍远一层，错落交叠出八方旅人立体景深）
  addCurvedDioramaRidge({
    tex: xsTex, cx: -340, cz: -620, radius: 2740, arcRad: 1.52, height: 740, rotY: -Math.PI * 0.78, tint: 0xeaece8, yBase: -18, opacity: 0.92,
  });
  // 东北燕山余脉
  addCurvedDioramaRidge({
    tex: xsTex, cx: -280, cz: -580, radius: 2720, arcRad: 1.52, height: 700, rotY: Math.PI * 0.68, tint: 0xe6e8ea, yBase: -18, opacity: 0.90,
  });
  // 东侧远层金秋浅山（烘托试飞站背后景深）
  addCurvedDioramaRidge({
    tex: gwTex, cx: -240, cz: -540, radius: 2660, arcRad: 1.52, height: 640, rotY: Math.PI * 0.34, tint: 0xe4e6e4, yBase: -18, opacity: 0.86,
  });
  // 南侧与西南温柔秋岭（四边/五边转弯视野绝不断档）
  addCurvedDioramaRidge({
    tex: xsTex, cx: -320, cz: -500, radius: 2820, arcRad: 1.62, height: 620, rotY: -Math.PI * 0.14, tint: 0xe2e4e6, yBase: -18, opacity: 0.84,
  });

  // 5) 手绘吉卜力/HD-2D 圆润树冠交叉板 InstancedMesh（210 棵林木仅占 3 次 DrawCall，替代原 210 次独立 Sprite DrawCall，流畅度翻倍）
  const makeCrossedTreeGeo = () => {
    const pos = new Float32Array([
      // Quad A (XY plane)
      -0.5, 0, 0,   0.5, 0, 0,   0.5, 1, 0,  -0.5, 0, 0,   0.5, 1, 0,  -0.5, 1, 0,
      // Quad B (ZY plane, 90deg crossed)
      0, 0, -0.5,   0, 0, 0.5,   0, 1, 0.5,   0, 0, -0.5,  0, 1, 0.5,   0, 1, -0.5,
    ]);
    const uv = new Float32Array([
      0, 0,  1, 0,  1, 1,  0, 0,  1, 1,  0, 1,
      0, 0,  1, 0,  1, 1,  0, 0,  1, 1,  0, 1,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    return geo;
  };
  const crossedTreeGeo = makeCrossedTreeGeo();
  const treeCardMats = [
    new THREE.MeshBasicMaterial({ map: makePainterlyTreeSpriteTex(['#24502e', '#35703e', '#56944c']), transparent: true, alphaTest: 0.14, side: THREE.DoubleSide, fog: true }),
    new THREE.MeshBasicMaterial({ map: makePainterlyTreeSpriteTex(['#8e2c1c', '#c84428', '#ea6a38']), transparent: true, alphaTest: 0.14, side: THREE.DoubleSide, fog: true }),
    new THREE.MeshBasicMaterial({ map: makePainterlyTreeSpriteTex(['#a8741c', '#dca228', '#f6ca44']), transparent: true, alphaTest: 0.14, side: THREE.DoubleSide, fog: true }),
  ];
  let seed = 19580924;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const treeBuckets = [[], [], []];
  let tCount = 0;
  for (let attempt = 0; attempt < 950 && tCount < 210; attempt++) {
    const side = rand() < 0.5 ? -1 : 1;
    const tx = side * (128 + rand() * 320) + (side < 0 ? -15 : 40);
    const tz = 540 - rand() * 2550;
    if (Math.abs(tx) < 124 && tz > -1960 && tz < 660) continue;
    if (tx > 35 && tx < 200 && tz > -260 && tz < 145) continue;
    const sc = 13 + rand() * 14;
    const matIdx = Math.floor(rand() * treeCardMats.length);
    treeBuckets[matIdx].push({ x: tx, z: tz, sc, yaw: rand() * Math.PI });
    tCount++;
  }
  for (let bi = 0; bi < treeBuckets.length; bi++) {
    const list = treeBuckets[bi];
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(crossedTreeGeo, treeCardMats[bi], list.length);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      dummy.position.set(it.x, 0, it.z);
      dummy.rotation.set(0, it.yaw, 0);
      dummy.scale.set(it.sc * 0.88, it.sc * 1.12, it.sc * 0.88);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    scene.add(inst);
  }

  // 6) 预制高清 HD-2D 吉卜力金光云层精灵群
  const cloudBaseTex = loadHDTex('bj1_hd2d_clouds.png');
  const cloudMats = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const subTex = cloudBaseTex.clone();
      subTex.needsUpdate = true;
      subTex.repeat.set(0.5, 0.5);
      subTex.offset.set(col * 0.5, (1 - row) * 0.5);
      cloudMats.push(new THREE.SpriteMaterial({
        map: subTex,
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
        fog: true,
      }));
    }
  }
  const cloudSprites = [];
  for (let i = 0; i < 44; i++) {
    const ang = (i / 44) * Math.PI * 2 + (i % 3) * 0.14;
    const rad = 760 + (i % 5) * 340 + ((i * 73) % 220);
    const cx = -420 + Math.cos(ang) * rad;
    const cz = -560 + Math.sin(ang) * rad * 1.15;
    const cy = 165 + (i % 5) * 44;
    const sp = new THREE.Sprite(cloudMats[i % 4]);
    const w = 160 + (i % 4) * 58;
    sp.scale.set(w, w * 0.56, 1);
    sp.position.set(cx, cy, cz);
    scene.add(sp);
    cloudSprites.push({ sp, baseX: cx, drift: 1.4 + (i % 3) * 0.6 });
  }

  // 7) 连续发光 3D「空中引导航带」与领航光门动态构建器（支持大厅多条航线实时无缝切换）
  const ribbonTex = makeSkyRibbonTex();
  const routeRoot = new THREE.Group();
  routeRoot.name = 'Beijing1_Dynamic_Route';
  scene.add(routeRoot);

  const world = {
    scene,
    papiLights,
    towerBeacon,
    ringMeshes: [],
    approachGates: [],
    ribbonTex,
    skyRibbon: null,
    cloudSprites,
    routeRoot,
    activeRoute: null,
    applyRoute(routeCfg) {
      const route = routeCfg || BEIJING1_ROUTES[0];
      const wps = route.waypoints || BEIJING1_ROUTES[0].waypoints;
      // 清理旧航带与旧领航门并释放 GPU 几何/材质，杜绝切换航线显存泄漏
      while (routeRoot.children.length) {
        const ch = routeRoot.children.pop();
        ch.traverse((node) => {
          if (node.geometry) node.geometry.dispose();
          if (node.material) {
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of mats) {
              if (m && m !== ribbonTex) m.dispose();
            }
          }
        });
        routeRoot.remove(ch);
      }
      world.ringMeshes = [];

      const splinePts = [
        new THREE.Vector3(0, 14, -180),
        ...wps.map((w) => new THREE.Vector3(w.x, w.y, w.z)),
        new THREE.Vector3(0, 8, 220),
      ];
      const circuitCurve = new THREE.CatmullRomCurve3(splinePts, false, 'catmullrom', 0.45);
      const ribbonSamples = 240;
      const ribbonPositions = [];
      const ribbonUvs = [];
      const ribbonIndices = [];
      const ribbonHalfW = 7.5;
      const worldUp = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= ribbonSamples; i++) {
        const t = i / ribbonSamples;
        const pt = circuitCurve.getPointAt(t);
        const tan = circuitCurve.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
        const pL = pt.clone().addScaledVector(right, -ribbonHalfW);
        const pR = pt.clone().addScaledVector(right, ribbonHalfW);
        ribbonPositions.push(pL.x, pL.y - 3.5, pL.z, pR.x, pR.y - 3.5, pR.z);
        ribbonUvs.push(t * 108, 0, t * 108, 1);
        if (i < ribbonSamples) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          ribbonIndices.push(a, c, b, b, c, d);
        }
      }
      const ribbonGeo = new THREE.BufferGeometry();
      ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPositions, 3));
      ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUvs, 2));
      ribbonGeo.setIndex(ribbonIndices);
      const ribbonMat = new THREE.MeshBasicMaterial({
        map: ribbonTex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const skyRibbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      routeRoot.add(skyRibbon);
      world.skyRibbon = skyRibbon;

      world.ringMeshes = wps.map((rc, idx) => {
        const g = new THREE.Group();
        g.position.set(rc.x, rc.y, rc.z);
        const nxt = wps[idx + 1] || { x: 0, y: 12, z: 220 };
        const prv = wps[idx - 1] || { x: 0, y: 12, z: 205 };
        const dirX = nxt.x - prv.x, dirZ = nxt.z - prv.z;
        g.rotation.y = Math.atan2(dirX, dirZ);

        const isFinal = rc.kind === 'final';
        const outerMat = new THREE.MeshBasicMaterial({ color: isFinal ? 0x57ff9a : 0xffd24c, transparent: true, opacity: 0.88 });
        const innerMat = new THREE.MeshBasicMaterial({ color: isFinal ? 0x9cffc8 : 0x72f4ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
        const outer = new THREE.Mesh(new THREE.TorusGeometry(23.5, 1.35, 10, 36), outerMat);
        const inner = new THREE.Mesh(new THREE.RingGeometry(19.2, 20.5, 32), innerMat);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(2.8, 0), new THREE.MeshBasicMaterial({ color: isFinal ? 0x7effb4 : 0xffe875 }));
        gem.position.y = 28.5;
        g.add(outer, inner, gem);
        routeRoot.add(g);
        return { group: g, outer, inner, gem, outerMat, innerMat, data: rc, cleared: false };
      });
      world.activeRoute = route;
    },
  };

  // 8) 跑道 36 号南端五边进近引导全息下滑框（与各航线最后两座五边门无缝衔接至 36 跑道头）
  for (const [gz, gy, gw, gh] of [[800, 44, 42, 24], [430, 22, 34, 20], [240, 12, 28, 15]]) {
    const gg = new THREE.Group();
    gg.position.set(0, gy, gz);
    const gm = new THREE.MeshBasicMaterial({ color: 0x57ff9a, transparent: true, opacity: 0.65 });
    const topB = new THREE.Mesh(new THREE.BoxGeometry(gw, 1.0, 1.0), gm); topB.position.y = gh * 0.5;
    const botB = new THREE.Mesh(new THREE.BoxGeometry(gw, 1.0, 1.0), gm); botB.position.y = -gh * 0.5;
    const lB   = new THREE.Mesh(new THREE.BoxGeometry(1.0, gh, 1.0), gm); lB.position.x = -gw * 0.5;
    const rB   = new THREE.Mesh(new THREE.BoxGeometry(1.0, gh, 1.0), gm); rB.position.x = gw * 0.5;
    gg.add(topB, botB, lB, rB);
    gg.visible = false;
    scene.add(gg);
    world.approachGates.push(gg);
  }

  world.applyRoute(BEIJING1_ROUTES[0]);
  return world;
}

// ======================================================
// 4. 1958「北京一号」驾驶舱试飞主控制器（一体式航空仪表盘 + 模拟操作台 + 分步引导）
// ======================================================
export class Beijing1FlightManager {
  constructor({ campusScene, player, showBanner, clearMovementKeys }) {
    this.campusScene = campusScene;
    this.player = player;
    this.showBanner = showBanner;
    this.clearMovementKeys = clearMovementKeys;

    this.active = false;
    this.nearMonument = false;
    this.audio = new FlightAudioEngine();

    this._buildCampusRing();
    this._buildPromptDom();

    this.overlay = null;
    this.renderer = null;
    this.hudCanvas = null;
    this.hudCtx = null;
    this.simWorld = null;
    this.cam = null;
    this.planeObj = null;
    this.keys = new Set();
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchPullUp = false;
    this.touchBraking = false;
    this.isTouchMode = false;
    this._portraitRotated = false;
    this._wasMaxThrottle = false;
    this._manualTouchOverride = null; // null=自动检测, true/false=玩家手动开关
    this._seenTouchPointer = false;
    this.selectedRouteId = BEIJING1_ROUTES[0].id;
    this.activeRoute = BEIJING1_ROUTES[0];
    this._storageSuffix = '';
    this._onCloseCallback = null;
    this.smokeOn = false;
    this.smokeTimer = 0;
    this.smokePuffs = [];
    this.popups = [];       // 屏幕 4 档评价与加减分飘字
    this.statusBanner = null; // 飞行状态温暖播报条（平稳升空 / 准备下降等）
    this._coachState = null;  // 当前分步引导状态（与桌面/触控按键高亮实时同步）
    this.flashAlpha = 0;
    this.flashColor = '#ffe270';
    this.speedLineAlpha = 0;
    this.camShake = 0;
    this.gearCamTimer = 0;
    this._raf = null;
    this._lastT = 0;

    this.st = this._defaultFlightState();

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onResize = this._handleResize.bind(this);
    this._onBlurOrHide = () => {
      if (!this.active) return;
      this.keys.clear();
      this.touchPitch = 0;
      this.touchRoll = 0;
      this.touchPullUp = false;
      this.touchBraking = false;
      if (this._touchEls?.joyZone) this._touchEls.joyZone.classList.remove('sprinting');
      const knob = this.overlay?.querySelector('#bj1-joy-knob');
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    };
    this._onFirstTouch = (e) => {
      if (e.pointerType === 'touch' && !this._seenTouchPointer) {
        this._seenTouchPointer = true;
        this._updateTouchMode();
      }
    };
    this._updateTouchMode();
  }

  // 多维移动端 / 触控 / 画面比例检测（避免 1280×720 带工具栏桌面浏览器误判为触控模式，同时 100% 识别手机横竖屏与平板）
  _detectMobileOrTouch() {
    if (typeof window === 'undefined') return false;
    if (this._manualTouchOverride !== null) return this._manualTouchOverride;
    if (this._seenTouchPointer) return true;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const isPortrait = h > w;
    const shortSide = Math.min(w, h);
    const aspect = Math.max(w, h) / Math.max(1, shortSide);
    const primaryCoarse = !!window.matchMedia?.('(pointer: coarse)')?.matches;
    const finePointer = !!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
    const hasTouch = (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window);
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger|QQ\//i.test(navigator.userAgent || '');
    if (finePointer && !mobileUA && !isPortrait && w >= 920) return false;
    return isPortrait || shortSide <= 540 || (w <= 920 && hasTouch) || (aspect >= 1.85 && shortSide <= 520) || primaryCoarse || mobileUA;
  }

  _isPortraitPhoneViewport() {
    if (typeof window === 'undefined') return false;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    return h > w && w <= 920;
  }

  _getLogicalViewport() {
    if (typeof window === 'undefined') return { w: 1280, h: 720, rotated: false };
    const rw = window.innerWidth || 1280;
    const rh = window.innerHeight || 720;
    const rotated = Boolean(this.active && this.isTouchMode && this._isPortraitPhoneViewport());
    return { w: rotated ? rh : rw, h: rotated ? rw : rh, rotated };
  }

  _updateTouchMode() {
    const next = this._detectMobileOrTouch();
    this.isTouchMode = next;
    const rotated = Boolean(this.active && next && this._isPortraitPhoneViewport());
    this._portraitRotated = rotated;
    if (this.overlay) {
      this.overlay.classList.toggle('bj1-touch-mode', next);
      this.overlay.classList.toggle('bj1-portrait-rotated', rotated);
    }
    this._refreshPromptLabel();
  }

  _refreshPromptLabel() {
    if (!this.promptEl) return;
    if (this.isTouchMode) {
      this.promptEl.innerHTML = `<span class="bj1-prompt-ico">🛫</span><span class="bj1-prompt-txt"><strong class="bj1-prompt-title">北京一号 · 蓝天试飞</strong><span class="bj1-prompt-sep">—</span>点击登机</span>`;
    } else {
      this.promptEl.innerHTML = `<span class="bj1-prompt-ico">🛫</span><span class="bj1-prompt-txt"><strong class="bj1-prompt-title">北京一号 · 蓝天试飞挑战</strong><span class="bj1-prompt-sep">—</span>按 <kbd class="bj1-prompt-kbd">SPACE 空格</kbd> 或点击登机</span>`;
    }
  }

  _defaultFlightState() {
    return {
      x: 0,
      y: 1.04,
      z: 205,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      vSpeed: 0,
      throttle: 0,
      flapStage: 0,
      flapAnim: 0,
      gearDown: true,
      gearAnim: 1,
      braking: false,
      spoilerAnim: 0,
      onGround: true,
      hasTakenOff: false,
      maxAlt: 0,
      phase: 'ready', // 'ready' | 'roll' | 'climb' | 'cruise' | 'approach' | 'rollout' | 'landed' | 'failed'
      touchdownVs: 0,
      centerOffset: 0,
      // 积分、连击、金环与 QTE 状态
      score: 0,
      combo: 0,
      maxCombo: 0,
      qtePerfects: 0,
      ringsCleared: 0,
      ringsMissed: 0,
      nextRingIdx: 0,
      activeQte: null, // { id, keyCodes, keyLabel, title, sub, timer, duration, sweetMin, sweetMax }
      triggeredQtes: new Set(),
      gustCooldown: 10.5,
      gustRollVel: 0,
      boostTimer: 0,
      flareSlowMo: false,
      flareFloatTimer: 0,
      // 新手引导里程碑与客机平稳度评价体系
      flightTime: 0,
      airborneTime: 0,
      throttleStarted: false,
      takeoffFlapAwarded: false,
      takeoffGraded: false,
      gearRetractGraded: false,
      airborneSteadyAnnounced: false,
      descentAnnounced: false,
      approachSlowAwarded: false,
      approachGearAwarded: false,
      approachFlapAwarded: false,
      touchdownGraded: false,
      cruiseGearDragTimer: 0,
      cruiseGearPenaltyCooldown: 0,
      gearWasRetractedCleanly: false,
      // 客机平稳度 (0~100)
      smoothness: 100,
      smoothSampleSum: 0,
      smoothSampleTime: 0,
      steadyAirTimer: 0,
      roughAirTimer: 0,
      roughCooldown: 0,
      smoothBonuses: 0,
      roughPenalties: 0,
      prevPitch: 0,
      prevRoll: 0,
      prevVs: 0,
      prevYaw: 0,
      // 4档评价统计与失败判定
      gradeCounts: { perfect: 0, great: 0, good: 0, bad: 0 },
      segmentGrades: { takeoff: null, gates: null, systems: null, smoothness: null, landing: null },
      activeDanger: '',
      warnCooldown: 0,
      failPendingTimer: 0,
      failInfo: null, // { code, title, reason, advice, canPracticeLanding }
    };
  }

  _buildCampusRing() {
    if (!this.campusScene) return;
    const g = new THREE.Group();
    g.position.set(BEIJING1_MONUMENT_WORLD.x, BEIJING1_MONUMENT_WORLD.y, BEIJING1_MONUMENT_WORLD.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.85, 5.18, 36),
      new THREE.MeshBasicMaterial({ color: 0xffcf54, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI * 0.5;
    g.add(ring);
    this.campusRing = g;
    this.campusScene.add(g);
  }

  _buildPromptDom() {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = 'bj1-campus-prompt';
    el.style.display = 'none';
    el.addEventListener('click', () => this.open());
    window.addEventListener('resize', () => this._updateTouchMode());
    document.body.appendChild(el);
    this.promptEl = el;
    this._refreshPromptLabel();
  }

  isOpen() {
    return this.active;
  }

  updateCampusProximity(dt, uiBlocked = false) {
    if (!this.player) return;
    if (this.campusRing) this.campusRing.rotation.y += dt * 0.45;
    if (this.active || uiBlocked) {
      if (this.promptEl && this.promptEl.style.display !== 'none') this.promptEl.style.display = 'none';
      this.nearMonument = false;
      return;
    }
    const dx = this.player.position.x - BEIJING1_MONUMENT_WORLD.x;
    const dz = this.player.position.z - BEIJING1_MONUMENT_WORLD.z;
    const near = Math.hypot(dx, dz) <= BEIJING1_MONUMENT_WORLD.interactRadius;
    if (near !== this.nearMonument) {
      this.nearMonument = near;
      if (this.promptEl) this.promptEl.style.display = near ? 'flex' : 'none';
    }
  }

  tryTriggerFromOverworld() {
    if (this.active || !this.nearMonument) return false;
    this.open();
    return true;
  }

  _ensureSimInitialized() {
    if (this.overlay) return;

    const style = document.createElement('style');
    style.textContent = `
      /* 全游统一 HD-2D 青石深海玻璃风（与大厅 nekketsu.css & 校园 style.css 100% 同源） */
      #bj1-sim-overlay {
        position:fixed;inset:0;z-index:1250;background:#0a1720;display:none;overflow:hidden;
        font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;
        color:#eaf6fc;user-select:none;touch-action:none;-webkit-user-select:none;
      }
      #bj1-sim-overlay.bj1-portrait-rotated { inset:auto;top:0;left:100vw;width:100vh;height:100vw;transform:rotate(90deg);transform-origin:top left; }
      #bj1-sim-canvas { position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none; }
      #bj1-hd2d-atmo {
        position:absolute;inset:0;z-index:2;pointer-events:none;
        background:
          radial-gradient(ellipse 65% 42% at 78% 14%, rgba(255, 224, 152, 0.18) 0%, rgba(255, 210, 128, 0.04) 48%, transparent 78%),
          radial-gradient(ellipse 115% 110% at 50% 50%, transparent 58%, rgba(10, 22, 30, 0.30) 100%);
      }
      #bj1-hud-canvas { position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:10; }

      /* 右上角极边缘功能坞（视角 / 音效 / 重飞 极小单图标 + 返回，与校园 #hud-dock 同源！） */
      .bj1-game-topbtns {
        position:absolute;top:max(8px, env(safe-area-inset-top, 8px));right:max(8px, env(safe-area-inset-right, 8px));
        z-index:12;display:flex;align-items:center;gap:4px;
      }
      .bj1-top-ico {
        width:27px;height:27px;padding:0;border-radius:4px;cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;
        background:linear-gradient(180deg, rgba(19, 46, 60, 0.80) 0%, rgba(10, 26, 36, 0.88) 100%);
        border:1px solid rgba(162, 216, 236, 0.38);color:#c2e4f4;
        box-shadow:0 3px 8px rgba(0,0,0,0.32), inset 0 1px 0 rgba(215,245,255,0.10);
        backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
        transition:background 0.12s ease, border-color 0.12s ease, color 0.12s ease, transform 0.08s ease;
        touch-action:manipulation;
      }
      .bj1-top-ico:hover { background:rgba(32, 78, 102, 0.92);border-color:#84e4ff;color:#ffffff; }
      .bj1-top-ico:active { transform:scale(0.94); }
      .bj1-top-ico.muted { border-color:rgba(242, 148, 152, 0.56);color:#ffaaa6; }
      .bj1-top-ico svg { width:13px;height:13px;pointer-events:none; }
      .bj1-gbtn {
        display:inline-flex;align-items:center;justify-content:center;gap:4px;
        height:27px;padding:0 10px;border-radius:4px;cursor:pointer;
        background:linear-gradient(180deg, rgba(22, 54, 70, 0.86) 0%, rgba(12, 31, 43, 0.92) 100%);
        border:1px solid rgba(162, 216, 236, 0.44);color:#eaf6fc;
        font:700 11.5px "Microsoft YaHei","PingFang SC",sans-serif;letter-spacing:0.3px;
        box-shadow:0 3px 10px rgba(0,0,0,0.34), inset 0 1px 0 rgba(215,245,255,0.10);
        backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
        transition:background 0.14s ease, border-color 0.14s ease, transform 0.08s ease;
        touch-action:manipulation;white-space:nowrap;
      }
      .bj1-gbtn:hover { background:linear-gradient(180deg, rgba(36, 86, 110, 0.92), rgba(20, 52, 68, 0.96));border-color:#84e4ff; }
      .bj1-gbtn:active { transform:scale(0.96); }
      .bj1-gbtn.bj1-back-btn {
        background:linear-gradient(90deg, rgba(28, 72, 94, 0.88), rgba(15, 40, 54, 0.92));
        border-color:rgba(154, 222, 248, 0.54);color:#f4fbff;font-weight:800;
      }
      .bj1-gbtn.primary {
        height:32px;padding:0 14px;border-radius:3px;border:1.5px solid #ffe48a;
        background:linear-gradient(155deg, #2cb2d8 0%, #1d80a8 54%, #155878 100%);
        color:#ffffff;font-weight:800;font-size:12.5px;
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.42), 0 0 14px rgba(52,188,232,0.34);
      }
      .bj1-gbtn.primary:hover { filter:brightness(1.08);border-color:#fff2b8; }
      #bj1-cert-modal .bj1-gbtn { height:32px;padding:0 14px;font-size:12px; }
      #bj1-sim-overlay.bj1-touch-mode .bj1-game-topbtns { top:max(6px, env(safe-area-inset-top, 6px));right:max(6px, env(safe-area-inset-right, 6px));gap:3px; }
      #bj1-sim-overlay.bj1-touch-mode .bj1-top-ico { width:24px;height:24px; }
      #bj1-sim-overlay.bj1-touch-mode .bj1-top-ico svg { width:12px;height:12px; }
      #bj1-sim-overlay.bj1-touch-mode .bj1-gbtn.bj1-back-btn { height:24px;padding:0 8px;font-size:11px; }

      /* === 桌面端底部中央：模拟飞机驾驶舱操作台（留足底边操作安全距） === */
      #bj1-pc-dock {
        position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:7;
        display:flex;align-items:stretch;gap:6px;padding:5px 8px;border-radius:4px;
        background:linear-gradient(180deg, rgba(16, 39, 52, 0.84) 0%, rgba(9, 22, 32, 0.92) 100%);
        border:1px solid rgba(162, 216, 236, 0.42);
        box-shadow:0 8px 24px rgba(0,0,0,0.46), inset 0 1px 0 rgba(215,245,255,0.10);
        backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
        pointer-events:auto;
      }
      #bj1-sim-overlay.bj1-touch-mode #bj1-pc-dock { display:none; }
      .bj1-dock-sep { width:1px;background:rgba(162,216,236,0.20);margin:3px 1px;flex-shrink:0; }

      /* 桌面端实体可视化「双发油门推杆舱」 */
      .bj1-pc-thr-bay {
        display:flex;align-items:center;gap:6px;padding:2px 6px 2px 4px;border-radius:3px;
        background:rgba(7, 18, 26, 0.64);border:1px solid rgba(154, 210, 232, 0.24);
        transition:border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .bj1-pc-thr-bay.coach-hot {
        border-color:#ffd458 !important;
        box-shadow:0 0 14px rgba(255, 212, 88, 0.48), inset 0 0 0 1px rgba(255, 228, 138, 0.45) !important;
        animation:bj1SubtleGlow 1.0s ease-in-out infinite alternate;
      }
      .bj1-pc-thr-rail {
        position:relative;width:22px;height:40px;border-radius:2px;cursor:ns-resize;
        background:linear-gradient(180deg, rgba(5,12,18,0.92), rgba(12,26,36,0.92));
        border:1px solid rgba(154,210,232,0.34);overflow:hidden;flex-shrink:0;touch-action:none;
      }
      .bj1-pc-thr-fill {
        position:absolute;left:2px;right:2px;bottom:2px;height:0%;border-radius:1px;
        background:linear-gradient(0deg, #2ca8d4 0%, #52e088 68%, #ffd458 100%);
        pointer-events:none;transition:height 0.05s linear;
      }
      .bj1-pc-thr-knob {
        position:absolute;left:1px;right:1px;bottom:0%;height:7px;transform:translateY(50%);
        border-radius:2px;background:linear-gradient(180deg, #f2fbff, #9ec8de);
        border:1px solid #0d202e;box-shadow:0 1px 3px rgba(0,0,0,0.65);pointer-events:none;
      }
      .bj1-pc-thr-btns { display:flex;flex-direction:column;gap:2px; }
      .bj1-pc-mini {
        display:inline-flex;align-items:center;justify-content:space-between;gap:5px;
        height:19px;min-width:62px;padding:0 5px;border-radius:2px;cursor:pointer;
        background:rgba(15, 36, 48, 0.72);border:1px solid rgba(154, 210, 232, 0.24);
        color:#d8f0fc;font:700 10px "Microsoft YaHei",sans-serif;
        transition:background 0.1s, border-color 0.12s;
      }
      .bj1-pc-mini:hover { background:rgba(32, 78, 102, 0.82);border-color:#84e4ff; }
      .bj1-pc-mini.pressed, .bj1-pc-mini:active { background:rgba(46, 138, 174, 0.86);border-color:#84e4ff; }
      .bj1-pc-mini.coach-hot { border-color:#ffd458;background:rgba(46, 118, 146, 0.86);color:#ffffff; }
      .bj1-pc-mini.coach-hot .bj1-pc-key { background:#ffd458;border-color:#fff2b8;color:#0d1e2a; }
      .bj1-pc-thr-read {
        font:900 11px Consolas,"Microsoft YaHei",monospace;color:#ffe48a;
        min-width:32px;text-align:right;font-variant-numeric:tabular-nums;
      }

      .bj1-pc-btn {
        position:relative;cursor:pointer;flex-shrink:0;
        height:44px;min-width:54px;padding:3px 8px;border-radius:3px;
        background:rgba(8, 20, 30, 0.66);
        border:1px solid rgba(154, 210, 232, 0.24);color:#eaf6fc;
        display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;
        transition:background 0.12s ease, border-color 0.14s ease, box-shadow 0.14s ease, transform 0.08s ease;
        font-family:"Microsoft YaHei","PingFang SC",sans-serif;
      }
      .bj1-pc-btn:hover { background:rgba(30, 74, 96, 0.78);border-color:rgba(138, 224, 252, 0.62); }
      .bj1-pc-btn:active, .bj1-pc-btn.pressed { transform:translateY(1px);background:rgba(46, 138, 174, 0.84);border-color:#84e4ff; }
      .bj1-pc-btn.wide { min-width:96px;padding:3px 10px;background:rgba(16, 46, 62, 0.76);border-color:rgba(132, 228, 255, 0.36); }
      .bj1-pc-top { display:flex;align-items:center;justify-content:center;gap:4px;line-height:1; }
      .bj1-pc-key {
        display:inline-flex;align-items:center;justify-content:center;
        min-width:15px;height:13px;padding:0 3.5px;border-radius:2px;
        background:rgba(44, 120, 152, 0.42);border:1px solid rgba(148, 220, 246, 0.46);color:#d8f4ff;
        font:800 9px Consolas,"Microsoft YaHei",monospace;letter-spacing:0.2px;flex-shrink:0;
      }
      .bj1-pc-name { font-size:10.5px;font-weight:700;color:#c8e6f4;white-space:nowrap; }
      .bj1-pc-val {
        display:inline-flex;align-items:center;gap:4px;
        font-size:10px;font-weight:700;color:#8cb8cc;white-space:nowrap;line-height:1;
        font-variant-numeric:tabular-nums;
      }
      .bj1-led { width:5px;height:5px;border-radius:50%;background:rgba(140,184,204,0.34);display:inline-block;flex-shrink:0; }
      .bj1-pips-mini { display:inline-flex;gap:2px;align-items:center; }
      .bj1-pips-mini i { width:7px;height:3px;border-radius:1px;background:rgba(140,184,204,0.25);display:block; }
      .bj1-pips-mini i.on { background:#ffd458;box-shadow:0 0 4px rgba(255,212,88,0.7); }
      .bj1-pc-btn.active { background:rgba(20, 66, 74, 0.76);border-color:rgba(116, 232, 176, 0.60); }
      .bj1-pc-btn.active .bj1-pc-val { color:#8ef2b8; }
      .bj1-pc-btn.active .bj1-led { background:#52e088;box-shadow:0 0 6px #52e088; }
      .bj1-pc-btn.warn { background:rgba(124, 38, 44, 0.80);border-color:rgba(242, 148, 152, 0.74); }
      .bj1-pc-btn.warn .bj1-pc-val { color:#ffcbc8; }
      .bj1-pc-btn.warn .bj1-led { background:#ff6e6e;box-shadow:0 0 6px #ff6e6e; }
      .bj1-pc-btn.coach-hot {
        border-color:#ffd458 !important;
        background:linear-gradient(180deg, rgba(46, 122, 152, 0.86) 0%, rgba(18, 56, 76, 0.92) 100%) !important;
        box-shadow:0 0 14px rgba(255, 212, 88, 0.45), inset 0 2px 0 #ffd458 !important;
        animation:bj1SubtleGlow 1.0s ease-in-out infinite alternate;
      }
      .bj1-pc-btn.coach-hot .bj1-pc-key { background:#ffd458;border-color:#fff2b8;color:#0f202c; }
      .bj1-pc-btn.coach-hot .bj1-pc-name, .bj1-pc-btn.coach-hot .bj1-pc-val { color:#ffffff; }
      @keyframes bj1SubtleGlow {
        from { box-shadow:0 0 8px rgba(92, 225, 255, 0.28), inset 0 2px 0 #ffd458; }
        to   { box-shadow:0 0 18px rgba(255, 212, 88, 0.56), inset 0 2px 0 #fff2b8; }
      }
      .bj1-pc-btn.qte-hot {
        border-color:#ffd458 !important;
        background:linear-gradient(180deg, rgba(54, 92, 108, 0.92), rgba(20, 48, 64, 0.96)) !important;
        box-shadow:0 0 16px rgba(255, 212, 88, 0.56), inset 0 2px 0 #ffd458 !important;
      }
      .bj1-pc-btn.qte-sweet {
        border-color:#7ef0a8 !important;
        background:linear-gradient(180deg, rgba(26, 98, 76, 0.94), rgba(14, 54, 46, 0.96)) !important;
        box-shadow:0 0 18px rgba(82, 224, 136, 0.65), inset 0 2px 0 #7ef0a8 !important;
      }

      /* === 移动端：模拟飞机驾驶舱操作台（左：姿态操纵杆 | 右侧边：竖向双发油门推杆 | 右下：航电机械拨档开关组） === */
      #bj1-touch-pad { position:absolute;inset:0;container-type:size;z-index:7;pointer-events:none;display:none; }
      #bj1-sim-overlay.bj1-touch-mode #bj1-touch-pad { display:block; }

      /* 左下：航空姿态操纵杆（对齐王者/热血流舒适拇指区边界，不贴屏边！） */
      .bj1-joy-zone {
        position:absolute;left:15.8cqw;top:75.5cqh;transform:translate(-50%, -50%);
        width:clamp(104px, 30cqh, 128px);height:clamp(104px, 30cqh, 128px);
        border-radius:50%;
        background:radial-gradient(circle, rgba(12,30,42,0.28) 0%, rgba(8,20,30,0.50) 74%, rgba(18,46,64,0.62) 100%);
        border:1.5px solid rgba(162, 216, 236, 0.48);
        box-shadow:0 6px 18px rgba(0,0,0,0.38), inset 0 0 0 1px rgba(210,242,255,0.08);
        pointer-events:auto;touch-action:none;box-sizing:border-box;
        transition:border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .bj1-joy-zone::before, .bj1-joy-zone::after {
        content:"";position:absolute;background:rgba(162,216,236,0.16);pointer-events:none;
      }
      .bj1-joy-zone::before { left:16%;right:16%;top:50%;height:1px; }
      .bj1-joy-zone::after  { top:16%;bottom:16%;left:50%;width:1px; }
      .bj1-joy-zone.sprinting, .bj1-joy-zone.coach-hot {
        border-color:#ffd458;
        box-shadow:0 0 18px rgba(255,212,88,0.58), inset 0 0 12px rgba(255,212,88,0.16);
      }
      .bj1-joy-lbl {
        position:absolute;font:700 8.5px "Microsoft YaHei",sans-serif;color:rgba(186,226,245,0.58);
        pointer-events:none;line-height:1;letter-spacing:0.2px;
      }
      .bj1-joy-lbl.up { top:6px;left:50%;transform:translateX(-50%); }
      .bj1-joy-lbl.down { bottom:6px;left:50%;transform:translateX(-50%); }
      .bj1-joy-lbl.left { left:6px;top:50%;transform:translateY(-50%); }
      .bj1-joy-lbl.right { right:6px;top:50%;transform:translateY(-50%); }
      .bj1-joy-knob {
        position:absolute;left:32%;top:32%;width:36%;height:36%;border-radius:50%;
        background:radial-gradient(circle at 38% 34%, rgba(62,138,172,0.92), rgba(18,46,64,0.95));
        border:1.5px solid rgba(184,234,255,0.84);box-shadow:0 3px 10px rgba(0,0,0,0.55);
        display:flex;align-items:center;justify-content:center;
        pointer-events:none;box-sizing:border-box;
      }
      .bj1-joy-knob::after {
        content:"";width:14px;height:2px;border-radius:1px;background:#eaf6fc;
        box-shadow:0 0 4px rgba(132,228,255,0.8);
      }

      /* 右侧边：真实双发「竖向实体油门推杆」（内收对齐舒适操作边界，向上推加速 / 向下拉减油） */
      #bj1-thr-quad {
        position:absolute;right:max(46px, 6.5cqw);bottom:calc(max(26px, 7.2cqh) + 62px);
        width:52px;height:clamp(112px, 33cqh, 148px);
        padding:6px 5px 5px;border-radius:4px;box-sizing:border-box;
        background:linear-gradient(180deg, rgba(16, 39, 52, 0.84) 0%, rgba(9, 22, 32, 0.92) 100%);
        border:1px solid rgba(162, 216, 236, 0.44);
        box-shadow:0 6px 18px rgba(0,0,0,0.42), inset 0 1px 0 rgba(215,245,255,0.10);
        display:flex;flex-direction:column;align-items:center;gap:4px;
        pointer-events:auto;touch-action:none;cursor:ns-resize;
        transition:border-color 0.14s ease, box-shadow 0.14s ease;
      }
      #bj1-thr-quad.coach-hot {
        border-color:#ffd458 !important;
        box-shadow:0 0 18px rgba(255, 212, 88, 0.62), inset 0 0 0 1px rgba(255, 232, 146, 0.45) !important;
        animation:bj1SubtleGlow 0.95s ease-in-out infinite alternate;
      }
      .bj1-thr-hd {
        font:800 9px "Microsoft YaHei",sans-serif;color:#9ccae0;letter-spacing:0.4px;line-height:1;
        pointer-events:none;white-space:nowrap;
      }
      #bj1-thr-quad.coach-hot .bj1-thr-hd { color:#ffe48a; }
      .bj1-thr-track {
        position:relative;flex:1;width:24px;border-radius:2px;
        background:linear-gradient(180deg, rgba(5,12,18,0.92), rgba(10,24,34,0.88));
        border:1px solid rgba(154,210,232,0.30);box-sizing:border-box;pointer-events:none;
      }
      .bj1-thr-tick {
        position:absolute;left:-5px;width:4px;height:1px;background:rgba(162,216,236,0.45);
      }
      .bj1-thr-tick.r { left:auto;right:-5px; }
      .bj1-thr-fill {
        position:absolute;left:2px;right:2px;bottom:2px;height:0%;border-radius:1px;
        background:linear-gradient(0deg, #2ca8d4 0%, #52e088 68%, #ffd458 100%);
        opacity:0.86;transition:height 0.04s linear;
      }
      .bj1-thr-handle {
        position:absolute;left:-7px;right:-7px;bottom:0%;height:14px;transform:translateY(50%);
        border-radius:3px;
        background:linear-gradient(180deg, #eff8ff 0%, #9ec8de 58%, #5e8ca4 100%);
        border:1px solid #0c1f2c;box-shadow:0 2px 6px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.65);
        display:flex;align-items:center;justify-content:center;gap:4px;
      }
      .bj1-thr-handle::before, .bj1-thr-handle::after {
        content:"";width:9px;height:2px;border-radius:1px;background:#163446;
      }
      #bj1-thr-quad.is-ready .bj1-thr-handle {
        background:linear-gradient(180deg, #fff4be 0%, #ffd458 60%, #c89422 100%);
      }
      .bj1-thr-pct {
        font:900 10.5px Consolas,"Microsoft YaHei",monospace;color:#eaf6fc;line-height:1;
        font-variant-numeric:tabular-nums;pointer-events:none;
      }
      #bj1-thr-quad.is-ready .bj1-thr-pct { color:#ffd458; }

      /* 右下：水平航电开关操作台（与右侧油门、左侧摇杆严格对齐舒适内收边界！） */
      #bj1-touch-board {
        position:absolute;right:max(46px, 6.5cqw);bottom:max(26px, 7.2cqh);
        display:flex;align-items:flex-end;gap:6px;
        pointer-events:auto;
      }
      .bj1-cockpit-sw {
        position:relative;cursor:pointer;touch-action:none;box-sizing:border-box;
        height:46px;min-width:50px;padding:4px 6px;border-radius:4px;
        background:linear-gradient(180deg, rgba(16, 40, 54, 0.86) 0%, rgba(9, 22, 32, 0.94) 100%);
        border:1px solid rgba(162, 216, 236, 0.42);color:#eaf6fc;
        box-shadow:0 4px 12px rgba(0,0,0,0.40), inset 0 1px 0 rgba(215,245,255,0.10);
        display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
        font-family:"Microsoft YaHei","PingFang SC",sans-serif;
        transition:transform 0.08s ease, background 0.12s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .bj1-cockpit-sw:active, .bj1-cockpit-sw.pressed {
        transform:translateY(1px) scale(0.96);
        background:rgba(44, 134, 170, 0.88);border-color:#84e4ff;
      }
      .bj1-cockpit-sw.mini { min-width:40px;padding:4px 4px; }
      .bj1-cockpit-sw.primary-paddle {
        height:50px;min-width:72px;padding:4px 8px;
        background:linear-gradient(180deg, rgba(24, 68, 90, 0.90) 0%, rgba(12, 34, 48, 0.95) 100%);
        border-color:rgba(132, 228, 255, 0.56);
      }
      .bj1-sw-ico { display:flex;align-items:center;justify-content:center;color:#9be2ff;line-height:1;pointer-events:none; }
      .bj1-sw-lbl { font-size:10.5px;font-weight:800;color:#eaf6fc;line-height:1;white-space:nowrap;pointer-events:none; }
      .bj1-sw-sub {
        display:inline-flex;align-items:center;gap:3px;
        font-size:9px;font-weight:700;color:#8cb8cc;line-height:1;white-space:nowrap;pointer-events:none;
      }
      .bj1-cockpit-sw.active { background:rgba(20, 68, 76, 0.86);border-color:rgba(116, 232, 176, 0.68); }
      .bj1-cockpit-sw.active .bj1-sw-sub { color:#8ef2b8; }
      .bj1-cockpit-sw.active .bj1-led { background:#52e088;box-shadow:0 0 6px #52e088; }
      .bj1-cockpit-sw.warn { background:rgba(124, 38, 44, 0.86);border-color:rgba(242, 148, 152, 0.78); }
      .bj1-cockpit-sw.warn .bj1-sw-sub { color:#ffcbc8; }
      .bj1-cockpit-sw.warn .bj1-led { background:#ff6e6e;box-shadow:0 0 6px #ff6e6e; }
      .bj1-cockpit-sw.coach-hot, .bj1-cockpit-sw.qte-hot {
        border-color:#ffd458 !important;
        background:linear-gradient(180deg, rgba(46, 122, 152, 0.90), rgba(18, 56, 76, 0.95)) !important;
        box-shadow:0 0 16px rgba(255, 212, 88, 0.56), inset 0 2px 0 #ffd458 !important;
        animation:bj1SubtleGlow 0.9s ease-in-out infinite alternate;
      }
      .bj1-cockpit-sw.coach-hot .bj1-sw-lbl, .bj1-cockpit-sw.qte-hot .bj1-sw-lbl { color:#fff7d6; }
      .bj1-cockpit-sw.qte-sweet {
        border-color:#7ef0a8 !important;
        background:linear-gradient(180deg, rgba(26, 98, 76, 0.94), rgba(14, 54, 46, 0.96)) !important;
        box-shadow:0 0 18px rgba(82, 224, 136, 0.68), inset 0 2px 0 #7ef0a8 !important;
      }

      /* === 试飞评定 / 失败复盘面板（1:1 复刻游戏大厅 .nk-glass-panel 青石深海玻璃风！） === */
      #bj1-cert-modal {
        position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:14px;
        background:radial-gradient(circle at 50% 42%, rgba(16, 40, 54, 0.78), rgba(6, 15, 22, 0.92));
        backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
      }
      .bj1-stage-clear {
        width:min(94%, 504px);max-height:92%;overflow-y:auto;padding:14px 16px 16px;
        background:linear-gradient(180deg, rgba(19, 45, 59, 0.95) 0%, rgba(10, 24, 34, 0.98) 100%);
        border:1px solid rgba(162, 216, 236, 0.50);border-radius:4px;
        box-shadow:0 20px 56px rgba(0, 0, 0, 0.68), inset 0 0 0 1px rgba(210, 242, 255, 0.08);
        color:#eaf6fc;text-align:left;
      }
      .bj1-stage-clear.is-failed {
        background:linear-gradient(180deg, rgba(38, 22, 28, 0.96) 0%, rgba(18, 12, 16, 0.98) 100%);
        border-color:rgba(242, 134, 134, 0.56);
        box-shadow:0 20px 56px rgba(0, 0, 0, 0.72), inset 0 0 0 1px rgba(255, 180, 180, 0.08);
      }
      .bj1-sc-head {
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding-bottom:8px;margin-bottom:12px;
        border-bottom:1px solid rgba(166, 218, 238, 0.28);
      }
      .bj1-stage-clear.is-failed .bj1-sc-head { border-bottom-color:rgba(242, 134, 134, 0.28); }
      .bj1-sc-htitle { font-size:12px;font-weight:800;letter-spacing:0.4px;color:#bce4f4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
      .bj1-stage-clear.is-failed .bj1-sc-htitle { color:#f5b4b4; }
      .bj1-sc-badge {
        font-size:11px;font-weight:800;padding:2px 8px;border-radius:2px;flex-shrink:0;white-space:nowrap;
        background:rgba(30, 86, 114, 0.55);border:1px solid rgba(138, 224, 252, 0.42);color:#9be8ff;
        font-variant-numeric:tabular-nums;
      }
      .bj1-stage-clear.is-failed .bj1-sc-badge {
        background:rgba(138, 38, 44, 0.56);border-color:rgba(242, 148, 152, 0.52);color:#ffd2d2;
      }
      .bj1-sc-hero {
        display:flex;align-items:center;gap:14px;padding:10px 12px;margin-bottom:10px;border-radius:3px;
        background:linear-gradient(90deg, rgba(16, 42, 56, 0.76), rgba(9, 23, 32, 0.68));
        border:1px solid rgba(158, 216, 238, 0.28);
      }
      .bj1-stage-clear.is-failed .bj1-sc-hero {
        background:linear-gradient(90deg, rgba(72, 24, 30, 0.62), rgba(22, 12, 16, 0.72));
        border-color:rgba(242, 134, 134, 0.30);
      }
      .bj1-sc-seal { flex-shrink:0;display:flex;align-items:center;justify-content:center; }
      .bj1-sc-hero-txt { flex:1;min-width:0; }
      .bj1-sc-rank { font-size:17px;font-weight:900;color:#ffffff;line-height:1.25;margin-bottom:4px; }
      .bj1-sc-desc { font-size:12px;color:#9cc6da;line-height:1.45; }
      .bj1-stage-clear.is-failed .bj1-sc-desc { color:#ecc4c4; }
      .bj1-sc-comment {
        margin:0 0 12px;padding:8px 11px;border-radius:3px;line-height:1.55;font-size:12px;
        background:rgba(7, 18, 26, 0.58);border:1px solid rgba(142, 198, 222, 0.16);
        border-left:2.5px solid #5ce1ff;color:#dceef8;
      }
      .bj1-stage-clear.is-failed .bj1-sc-comment {
        border-color:rgba(242, 134, 134, 0.22);border-left-color:#ff7b7b;
        background:rgba(48, 16, 20, 0.56);color:#f9dede;
      }
      .bj1-sc-grid { display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:6px;margin-bottom:14px; }
      .bj1-sc-cell {
        display:flex;flex-direction:column;gap:3px;padding:7px 9px;border-radius:3px;
        background:rgba(7, 18, 26, 0.50);border:1px solid rgba(152, 208, 232, 0.18);
      }
      .bj1-stage-clear.is-failed .bj1-sc-cell { border-color:rgba(242, 134, 134, 0.20); }
      .bj1-sc-cell span { font-size:10.5px;font-weight:700;color:#8cb8cc;white-space:nowrap; }
      .bj1-stage-clear.is-failed .bj1-sc-cell span { color:#cca0a4; }
      .bj1-sc-cell b { font-size:14px;font-weight:900;color:#eaf6fc;font-variant-numeric:tabular-nums;white-space:nowrap; }
      .bj1-sc-actions {
        display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;
        padding-top:10px;border-top:1px solid rgba(162, 216, 236, 0.20);
      }
      .bj1-stage-clear.is-failed .bj1-sc-actions { border-top-color:rgba(242, 134, 134, 0.22); }
      @media (max-width: 560px) { .bj1-sc-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
    `;
    document.head.appendChild(style);

    const ov = document.createElement('div');
    ov.id = 'bj1-sim-overlay';
    ov.innerHTML = `
      <canvas id="bj1-sim-canvas"></canvas>
      <div id="bj1-hd2d-atmo"></div>
      <canvas id="bj1-hud-canvas"></canvas>

      <!-- 右上角极边缘微缩功能坞（音效 / 重飞 单图标 + 返回，去除多余多视角切换） -->
      <div class="bj1-game-topbtns">
        <button type="button" class="bj1-top-ico" id="bj1-top-mute" title="开关音效 [M]" aria-label="开关音效">${BJ1_SVG_SOUND_ON}</button>
        <button type="button" class="bj1-top-ico" id="bj1-top-reset" title="重新从跑道起飞" aria-label="重新起飞">${BJ1_SVG_RESET}</button>
        <button type="button" class="bj1-gbtn bj1-back-btn" id="bj1-btn-exit"><span>← 返回</span></button>
      </div>

      <!-- 桌面端模拟飞机操作台（左：双发油门推杆舱 | 中：舵面/拉杆 | 右：航电机械开关） -->
      <div id="bj1-pc-dock">
        <div class="bj1-pc-thr-bay" id="bj1-pc-thr-bay" title="拖动推杆或按 W / S / Shift 控制双 АИ-14Р 油门">
          <div class="bj1-pc-thr-rail" id="bj1-pc-thr-rail">
            <div class="bj1-pc-thr-fill" id="bj1-pc-thr-fill"></div>
            <div class="bj1-pc-thr-knob" id="bj1-pc-thr-knob"></div>
          </div>
          <div class="bj1-pc-thr-btns">
            <button type="button" class="bj1-pc-mini" id="bj1-pc-thr-up"><span class="bj1-pc-key">W</span><span>推油门</span></button>
            <button type="button" class="bj1-pc-mini" id="bj1-pc-thr-dn"><span class="bj1-pc-key">S</span><span>收油门</span></button>
          </div>
          <span class="bj1-pc-thr-read" id="bj1-pc-thr-val">0%</span>
        </div>

        <div class="bj1-dock-sep"></div>

        <button type="button" class="bj1-pc-btn" id="bj1-pc-left" title="按 A 左倾转弯">
          <div class="bj1-pc-top"><span class="bj1-pc-key">A</span><span class="bj1-pc-name">左倾</span></div>
          <div class="bj1-pc-val">副翼</div>
        </button>
        <button type="button" class="bj1-pc-btn" id="bj1-pc-right" title="按 D 右倾转弯">
          <div class="bj1-pc-top"><span class="bj1-pc-key">D</span><span class="bj1-pc-name">右倾</span></div>
          <div class="bj1-pc-val">副翼</div>
        </button>
        <button type="button" class="bj1-pc-btn wide" id="bj1-pc-space" title="向后拉杆 [↓] 或按住 [SPACE] 抬头起飞（[↑] 向前压杆低头）">
          <div class="bj1-pc-top"><span class="bj1-pc-key">↓ / SPACE</span><span class="bj1-pc-name" id="bj1-pc-space-val">拉杆抬轮</span></div>
          <div class="bj1-pc-val">后拉抬头 · 前压[↑]低头</div>
        </button>

        <div class="bj1-dock-sep"></div>

        <button type="button" class="bj1-pc-btn" id="bj1-pc-gear" title="按 G 收放起落架">
          <div class="bj1-pc-top"><span class="bj1-pc-key">G</span><span class="bj1-pc-name" id="bj1-pc-gear-name">起落架</span></div>
          <div class="bj1-pc-val"><span class="bj1-led"></span><span id="bj1-pc-gear-val">已放下</span></div>
        </button>
        <button type="button" class="bj1-pc-btn" id="bj1-pc-flap" title="按 F 切换襟翼角度">
          <div class="bj1-pc-top"><span class="bj1-pc-key">F</span><span class="bj1-pc-name">襟翼</span></div>
          <div class="bj1-pc-val"><span class="bj1-pips-mini" id="bj1-pc-flap-pips"><i></i><i></i></span><span id="bj1-pc-flap-val">0°</span></div>
        </button>
        <button type="button" class="bj1-pc-btn" id="bj1-pc-brake" title="按住 B 展开减速板并刹车">
          <div class="bj1-pc-top"><span class="bj1-pc-key">B</span><span class="bj1-pc-name">刹车</span></div>
          <div class="bj1-pc-val"><span class="bj1-led"></span><span id="bj1-pc-brake-val">待命</span></div>
        </button>
        <button type="button" class="bj1-pc-btn" id="bj1-pc-smoke" title="按 H 开关庆典拉烟">
          <div class="bj1-pc-top"><span class="bj1-pc-key">H</span><span class="bj1-pc-name">拉烟</span></div>
          <div class="bj1-pc-val"><span class="bj1-led"></span><span id="bj1-pc-smoke-val">关</span></div>
        </button>
      </div>

      <!-- 移动端：飞机驾驶舱布局（左：真实航空姿态操纵杆[前压低头/后拉抬头] | 右侧边：竖向双发油门推杆 | 右下：航电拨档开关台） -->
      <div id="bj1-touch-pad">
        <div class="bj1-joy-zone" id="bj1-joy-zone">
          <span class="bj1-joy-lbl up">压低</span>
          <span class="bj1-joy-lbl down">拉起</span>
          <span class="bj1-joy-lbl left">左倾</span>
          <span class="bj1-joy-lbl right">右倾</span>
          <div class="bj1-joy-knob" id="bj1-joy-knob"></div>
        </div>

        <div id="bj1-thr-quad" role="slider" aria-label="双发油门推杆">
          <span class="bj1-thr-hd">油门</span>
          <div class="bj1-thr-track" id="bj1-thr-track">
            <span class="bj1-thr-tick" style="top:12%"></span><span class="bj1-thr-tick r" style="top:12%"></span>
            <span class="bj1-thr-tick" style="top:37%"></span><span class="bj1-thr-tick r" style="top:37%"></span>
            <span class="bj1-thr-tick" style="top:62%"></span><span class="bj1-thr-tick r" style="top:62%"></span>
            <span class="bj1-thr-tick" style="top:87%"></span><span class="bj1-thr-tick r" style="top:87%"></span>
            <div class="bj1-thr-fill" id="bj1-thr-fill"></div>
            <div class="bj1-thr-handle" id="bj1-thr-handle"></div>
          </div>
          <span class="bj1-thr-pct" id="bj1-thr-num">0%</span>
        </div>

        <div id="bj1-touch-board">
          <button type="button" class="bj1-cockpit-sw mini" id="bj1-tbtn-smoke">
            <span class="bj1-sw-ico">${BJ1_SVG_SMOKE}</span>
            <span class="bj1-sw-lbl">拉烟</span>
            <span class="bj1-sw-sub"><span class="bj1-led"></span><span id="bj1-smoke-lbl">关</span></span>
          </button>
          <button type="button" class="bj1-cockpit-sw" id="bj1-tbtn-brake">
            <span class="bj1-sw-ico">${BJ1_SVG_BRAKE}</span>
            <span class="bj1-sw-lbl">刹车</span>
            <span class="bj1-sw-sub"><span class="bj1-led"></span><span id="bj1-brake-lbl">待命</span></span>
          </button>
          <button type="button" class="bj1-cockpit-sw" id="bj1-tbtn-flap">
            <span class="bj1-sw-ico">${BJ1_SVG_FLAP}</span>
            <span class="bj1-sw-lbl">襟翼</span>
            <span class="bj1-sw-sub"><span class="bj1-pips-mini" id="bj1-t-flap-pips"><i></i><i></i></span><span id="bj1-flap-lbl">0°</span></span>
          </button>
          <button type="button" class="bj1-cockpit-sw" id="bj1-tbtn-gear">
            <span class="bj1-sw-ico">${BJ1_SVG_GEAR}</span>
            <span class="bj1-sw-lbl" id="bj1-gear-name">起落架</span>
            <span class="bj1-sw-sub"><span class="bj1-led"></span><span id="bj1-gear-lbl">已放下</span></span>
          </button>
          <button type="button" class="bj1-cockpit-sw primary-paddle" id="bj1-tbtn-main">
            <span class="bj1-sw-ico">${BJ1_SVG_PULL}</span>
            <span class="bj1-sw-lbl" id="bj1-main-lbl">拉杆抬轮</span>
            <span class="bj1-sw-sub" id="bj1-main-sub">按住抬头</span>
          </button>
        </div>
      </div>

      <div id="bj1-cert-modal">
        <div class="bj1-stage-clear" id="bj1-cert-card">
          <div class="bj1-sc-head">
            <span class="bj1-sc-htitle" id="bj1-cert-htitle">1958「北京一号」试飞评定 · 双 АИ-14Р 活塞客机</span>
            <span class="bj1-sc-badge" id="bj1-cert-badge">综合评分 100 / 100</span>
          </div>
          <div class="bj1-sc-hero">
            <div class="bj1-sc-seal" id="bj1-cert-grade"></div>
            <div class="bj1-sc-hero-txt">
              <div class="bj1-sc-rank" id="bj1-cert-rank">金牌试飞员</div>
              <div class="bj1-sc-desc" id="bj1-cert-desc"></div>
            </div>
          </div>
          <div class="bj1-sc-comment" id="bj1-cert-comment"></div>
          <div class="bj1-sc-grid" id="bj1-cert-stats"></div>
          <div class="bj1-sc-actions">
            <button type="button" class="bj1-gbtn" id="bj1-cert-close"><span>返回校园</span></button>
            <button type="button" class="bj1-gbtn" id="bj1-cert-approach" style="display:none;"><span>重练降落</span></button>
            <button type="button" class="bj1-gbtn primary" id="bj1-cert-retry"><span>重新试飞</span></button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    this.overlay = ov;

    const canvas = ov.querySelector('#bj1-sim-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.hudCanvas = ov.querySelector('#bj1-hud-canvas');
    this.hudCtx = this.hudCanvas.getContext('2d');

    this.simWorld = buildBeijingScenicWorld();
    // 近裁剪面由 0.25 提升至 1.25（5 倍远距 24-bit 深度精度，起飞升空后跑道零闪烁）
    this.cam = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1.25, 8200);
    this.planeObj = createPlayableBeijing1();
    this.simWorld.scene.add(this.planeObj.root);

    ov.querySelector('#bj1-btn-exit').addEventListener('click', () => this.close());
    ov.querySelector('#bj1-cert-retry').addEventListener('click', () => this.resetRunway());
    ov.querySelector('#bj1-cert-approach').addEventListener('click', () => this.snapToFinalApproach());
    ov.querySelector('#bj1-cert-close').addEventListener('click', () => this.close());

    ov.querySelector('#bj1-top-mute')?.addEventListener('click', () => {
      const m = this.audio.toggleMute();
      this._syncMuteButtons(m);
    });
    ov.querySelector('#bj1-top-reset')?.addEventListener('click', () => this.resetRunway());
    // 任意点击立即解锁浏览器 AudioContext，确保所有奖励与报警音效零延迟播放
    ov.addEventListener('pointerdown', () => this.audio.unlock(), true);

    this._bindPcDockControls(ov);
    this._bindTouchControls(ov);
    this._updateTouchMode();
  }

  _syncMuteButtons(muted) {
    const topM = this.overlay?.querySelector('#bj1-top-mute');
    if (topM) {
      topM.innerHTML = muted ? BJ1_SVG_SOUND_OFF : BJ1_SVG_SOUND_ON;
      topM.title = muted ? '取消静音 [M]' : '关闭音效 [M]';
      topM.classList.toggle('muted', muted);
    }
  }

  _bindPcDockControls(ov) {
    const thrBay   = ov.querySelector('#bj1-pc-thr-bay');
    const thrRail  = ov.querySelector('#bj1-pc-thr-rail');
    const thrFill  = ov.querySelector('#bj1-pc-thr-fill');
    const thrKnob  = ov.querySelector('#bj1-pc-thr-knob');
    const thrUpBtn = ov.querySelector('#bj1-pc-thr-up');
    const thrDnBtn = ov.querySelector('#bj1-pc-thr-dn');
    const leftBtn  = ov.querySelector('#bj1-pc-left');
    const rightBtn = ov.querySelector('#bj1-pc-right');
    const spaceBtn = ov.querySelector('#bj1-pc-space');
    const gearBtn  = ov.querySelector('#bj1-pc-gear');
    const flapBtn  = ov.querySelector('#bj1-pc-flap');
    const brakeBtn = ov.querySelector('#bj1-pc-brake');
    const smokeBtn = ov.querySelector('#bj1-pc-smoke');

    // 桌面端可直接上下拖动可视化油门推杆滑轨
    if (thrRail) {
      let railPid = null;
      const applyRailY = (clientY) => {
        const rect = thrRail.getBoundingClientRect();
        const norm = 1 - THREE.MathUtils.clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1);
        this.st.throttle = norm > 0.94 ? 1.0 : (norm < 0.06 ? 0.0 : norm);
      };
      thrRail.addEventListener('pointerdown', (e) => {
        if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
        e.preventDefault();
        railPid = e.pointerId;
        try { thrRail.setPointerCapture(e.pointerId); } catch {}
        applyRailY(e.clientY);
        this.audio.sfxServo(this.st.throttle > 0.5);
      });
      thrRail.addEventListener('pointermove', (e) => {
        if (e.pointerId !== railPid || this.st.phase === 'failed' || this.st.phase === 'landed') return;
        e.preventDefault();
        applyRailY(e.clientY);
      });
      const endRail = (e) => { if (e.pointerId === railPid) railPid = null; };
      thrRail.addEventListener('pointerup', endRail);
      thrRail.addEventListener('pointercancel', endRail);
    }

    const bindHoldKey = (el, keyCode, onTap = null) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
        e.preventDefault();
        el.classList.add('pressed');
        const q = this.st.activeQte;
        if (q && q.keyCodes.includes(keyCode)) {
          this._resolveActiveQte(false);
        } else if (onTap) {
          onTap();
        }
        this.keys.add(keyCode);
        try { el.setPointerCapture(e.pointerId); } catch {}
      });
      const up = () => { el.classList.remove('pressed'); this.keys.delete(keyCode); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    };
    const bindClickAction = (el, keyCode, action) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
        e.preventDefault();
        el.classList.add('pressed');
        const q = this.st.activeQte;
        if (q && q.keyCodes.includes(keyCode)) {
          this._resolveActiveQte(false);
          return;
        }
        action();
      });
      const up = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    bindHoldKey(thrUpBtn, 'KeyW', () => {
      if (this.st.onGround && !this.st.hasTakenOff && this.st.throttle < 0.85) {
        this.st.throttle = Math.min(1, this.st.throttle + 0.45);
        this.audio.sfxServo(true);
      } else {
        this.st.throttle = Math.min(1, this.st.throttle + 0.18);
      }
    });
    bindHoldKey(thrDnBtn, 'KeyS', () => {
      this.st.throttle = Math.max(0, this.st.throttle - 0.22);
    });
    bindHoldKey(leftBtn, 'KeyA');
    bindHoldKey(rightBtn, 'KeyD');
    bindHoldKey(spaceBtn, 'Space');
    bindHoldKey(brakeBtn, 'KeyB');
    bindClickAction(gearBtn, 'KeyG', () => this.toggleGear());
    bindClickAction(flapBtn, 'KeyF', () => this.cycleFlaps());
    bindClickAction(smokeBtn, 'KeyH', () => { this.smokeOn = !this.smokeOn; this.audio.sfxGradeGood(); });

    this._pcEls = {
      thrBay, thrRail, thrFill, thrKnob,
      thrUpBtn, thrDnBtn, leftBtn, rightBtn, spaceBtn, gearBtn, flapBtn, brakeBtn, smokeBtn,
      thrVal: ov.querySelector('#bj1-pc-thr-val'),
      spaceVal: ov.querySelector('#bj1-pc-space-val'),
      gearName: ov.querySelector('#bj1-pc-gear-name'),
      gearVal: ov.querySelector('#bj1-pc-gear-val'),
      flapVal: ov.querySelector('#bj1-pc-flap-val'),
      flapPips: ov.querySelector('#bj1-pc-flap-pips'),
      brakeVal: ov.querySelector('#bj1-pc-brake-val'),
      smokeVal: ov.querySelector('#bj1-pc-smoke-val'),
    };
  }

  _syncPcDockWidgets() {
    if (this.isTouchMode || !this._pcEls) return;
    const s = this.st;
    const el = this._pcEls;
    const q = s.activeQte;
    const coach = this._coachState;
    const hl = new Set(coach?.highlightKeys || []);
    const prog = q ? THREE.MathUtils.clamp(q.timer / q.duration, 0, 1) : 0;
    const inSweet = Boolean(q && prog >= q.sweetMin && prog <= q.sweetMax);
    const brakingNow = s.braking || this.keys.has('KeyB');

    const qMatch = (code) => Boolean(q && q.keyCodes.includes(code));
    const applyState = (btn, qCode, coachKey) => {
      const hasQ = qCode ? qMatch(qCode) : false;
      btn.classList.toggle('qte-hot', hasQ && !inSweet);
      btn.classList.toggle('qte-sweet', hasQ && inSweet);
      btn.classList.toggle('coach-hot', !hasQ && hl.has(coachKey));
    };

    el.thrBay.classList.toggle('coach-hot', hl.has('thr_up') || hl.has('thr_dn'));
    el.thrUpBtn.classList.toggle('coach-hot', hl.has('thr_up'));
    el.thrDnBtn.classList.toggle('coach-hot', hl.has('thr_dn'));
    applyState(el.leftBtn, 'KeyA', 'left');
    applyState(el.rightBtn, 'KeyD', 'right');
    applyState(el.spaceBtn, 'Space', 'pull');
    applyState(el.gearBtn, 'KeyG', 'gear');
    applyState(el.flapBtn, 'KeyF', 'flap');
    applyState(el.brakeBtn, 'KeyB', 'brake');

    el.thrUpBtn.classList.toggle('pressed', this.keys.has('KeyW') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    el.thrDnBtn.classList.toggle('pressed', this.keys.has('KeyS'));
    el.leftBtn.classList.toggle('pressed', this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    el.rightBtn.classList.toggle('pressed', this.keys.has('KeyD') || this.keys.has('ArrowRight'));
    el.spaceBtn.classList.toggle('pressed', this.keys.has('Space') || this.keys.has('ArrowDown'));
    el.brakeBtn.classList.toggle('pressed', brakingNow);

    const thrPct = Math.round(s.throttle * 100);
    el.thrVal.textContent = `${thrPct}%`;
    if (el.thrFill) el.thrFill.style.height = `${Math.max(0, Math.min(100, thrPct))}%`;
    if (el.thrKnob) el.thrKnob.style.bottom = `${Math.max(8, Math.min(92, thrPct))}%`;

    // 明确区分按钮「操作动作（收起落架 / 放起落架）」与下方指示灯「当前状态（已放下 / 已收起）」，彻底消除起飞收轮/降落放轮文案歧义
    const inDescentGear = this._isInDescentStage(s);
    if (el.gearName) {
      el.gearName.textContent = s.gearDown
        ? (s.onGround || inDescentGear ? '起落架' : '收起落架')
        : '放起落架';
    }
    el.gearVal.textContent = s.gearDown ? '已放下' : '已收起';
    el.gearBtn.classList.toggle('active', s.gearDown && !qMatch('KeyG') && !hl.has('gear'));
    el.gearBtn.classList.toggle('warn', !s.gearDown && s.phase === 'approach');

    el.flapVal.textContent = s.flapStage === 0 ? '0°' : s.flapStage === 1 ? '20°' : '42°';
    el.flapBtn.classList.toggle('active', s.flapStage > 0 && !qMatch('KeyF') && !hl.has('flap'));
    if (el.flapPips) {
      const pips = el.flapPips.children;
      if (pips[0]) pips[0].classList.toggle('on', s.flapStage >= 1);
      if (pips[1]) pips[1].classList.toggle('on', s.flapStage >= 2);
    }

    el.brakeVal.textContent = brakingNow ? '展开' : (s.phase === 'rollout' ? '按住刹停' : '待命');
    el.brakeBtn.classList.toggle('warn', brakingNow);

    const smk = this.smokeOn || this.smokeTimer > 0;
    el.smokeVal.textContent = smk ? '开' : '关';
    el.smokeBtn.classList.toggle('active', smk);

    if (q && qMatch('Space')) {
      el.spaceVal.textContent = q.id === 'flare_touchdown' ? '拉平接地' : '抬轮升空';
    } else {
      el.spaceVal.textContent = s.onGround ? '拉杆抬轮' : (s.phase === 'approach' ? '着陆拉平' : '抬头爬升');
    }
  }

  _bindTouchControls(ov) {
    const joyZone = ov.querySelector('#bj1-joy-zone');
    const joyKnob = ov.querySelector('#bj1-joy-knob');
    let joyPid = null;
    const updateStick = (clientX, clientY) => {
      const rect = joyZone.getBoundingClientRect();
      const span = Math.max(rect.width, rect.height) || 120;
      const maxR = Math.max(24, span * 0.30);
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const rawX = clientX - cx;
      const rawY = clientY - cy;
      const rotated = this._portraitRotated;
      let dx = rotated ? rawY : rawX;
      let dy = rotated ? -rawX : rawY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      const norm = Math.min(1, dist / maxR);
      joyZone.classList.toggle('sprinting', norm > 0.78);
      const nx = Math.abs(dx / maxR) < 0.08 ? 0 : (dx / maxR);
      // 真实航空操纵杆俯仰逻辑：向后/下拉摇杆 (dy > 0) = 拉杆抬头起飞 (+1)；向前/上推摇杆 (dy < 0) = 压杆低头下降 (-1)
      const ny = Math.abs(dy / maxR) < 0.08 ? 0 : (dy / maxR);
      this.touchRoll = nx;
      this.touchPitch = ny;
      const q = this.st.activeQte;
      if (q && q.id === 'gust_stabilize') {
        const wantLeft = q.keyCodes.includes('KeyA');
        if ((wantLeft && nx <= -0.35) || (!wantLeft && nx >= 0.35)) {
          this._resolveActiveQte(true);
        }
      } else if (q && (q.id === 'takeoff_rotate' || q.id === 'flare_touchdown') && ny >= 0.42) {
        this._resolveActiveQte(true);
      }
    };
    const releaseStick = (e) => {
      if (joyPid === null || (e && e.pointerId !== joyPid)) return;
      joyPid = null;
      this.touchRoll = 0;
      this.touchPitch = 0;
      joyZone.classList.remove('sprinting');
      joyKnob.style.transform = 'translate(0px, 0px)';
    };
    joyZone.addEventListener('pointerdown', (e) => {
      if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      joyPid = e.pointerId;
      try { joyZone.setPointerCapture(e.pointerId); } catch {}
      updateStick(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPid || this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointerup', releaseStick);
    joyZone.addEventListener('pointercancel', releaseStick);

    // 真实竖向双发油门推杆（支持直接按滑轨任意高度设定油门 + 上下顺滑拖拉 + 轻点快速推满/进近减速）
    const thrQuad = ov.querySelector('#bj1-thr-quad');
    const thrTrack = ov.querySelector('#bj1-thr-track');
    let thrPid = null;
    let thrStartX = 0, thrStartY = 0, thrDragged = false;
    const setThrottleFromClient = (clientX, clientY) => {
      const rect = thrTrack.getBoundingClientRect();
      let t = 0;
      if (!this._portraitRotated) {
        t = 1 - THREE.MathUtils.clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      } else {
        t = THREE.MathUtils.clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      }
      this.st.throttle = t > 0.92 ? 1.0 : (t < 0.06 ? 0.0 : t);
    };
    thrQuad.addEventListener('pointerdown', (e) => {
      if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      thrPid = e.pointerId;
      thrStartX = e.clientX;
      thrStartY = e.clientY;
      thrDragged = false;
      try { thrQuad.setPointerCapture(e.pointerId); } catch {}
    });
    thrQuad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== thrPid || this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      if (Math.hypot(e.clientX - thrStartX, e.clientY - thrStartY) > 6) {
        thrDragged = true;
      }
      if (thrDragged) {
        setThrottleFromClient(e.clientX, e.clientY);
      }
    });
    const endThr = (e) => {
      if (e.pointerId !== thrPid) return;
      thrPid = null;
      if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
      if (!thrDragged) {
        const rect = thrTrack.getBoundingClientRect();
        const tapNorm = !this._portraitRotated
          ? (1 - THREE.MathUtils.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1))
          : THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        if (this._isInDescentStage(this.st)) {
          this.st.throttle = tapNorm < 0.55 ? 0.34 : 0.72;
          this.audio.sfxServo(this.st.throttle > 0.5);
        } else if (this.st.throttle < 0.85 || tapNorm >= 0.55) {
          this.st.throttle = 1.0;
          this.audio.sfxServo(true);
        } else {
          this.st.throttle = (this.st.onGround || this.st.phase === 'rollout') ? 0.0 : 0.36;
          this.audio.sfxServo(false);
        }
      } else {
        this.audio.sfxServo(this.st.throttle > 0.5);
      }
    };
    thrQuad.addEventListener('pointerup', endThr);
    thrQuad.addEventListener('pointercancel', endThr);

    const gearBtn = ov.querySelector('#bj1-tbtn-gear');
    const flapBtn = ov.querySelector('#bj1-tbtn-flap');
    const brakeBtn = ov.querySelector('#bj1-tbtn-brake');
    const smokeBtn = ov.querySelector('#bj1-tbtn-smoke');
    const mainBtn = ov.querySelector('#bj1-tbtn-main');

    const bindTapFx = (el, onDown) => {
      el.addEventListener('pointerdown', (e) => {
        if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
        e.preventDefault();
        el.classList.add('pressed');
        onDown(e);
      });
      const up = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    bindTapFx(gearBtn, () => {
      const q = this.st.activeQte;
      if (q && q.keyCodes.includes('KeyG')) { this._resolveActiveQte(true); return; }
      this.toggleGear();
    });
    bindTapFx(flapBtn, () => {
      const q = this.st.activeQte;
      if (q && q.keyCodes.includes('KeyF')) { this._resolveActiveQte(true); return; }
      this.cycleFlaps();
    });
    bindTapFx(smokeBtn, () => {
      this.smokeOn = !this.smokeOn;
      this.audio.sfxGradeGood();
    });

    brakeBtn.addEventListener('pointerdown', (e) => {
      if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      brakeBtn.classList.add('pressed');
      this.touchBraking = true;
      const q = this.st.activeQte;
      if (q && q.keyCodes.includes('KeyB')) {
        this._resolveActiveQte(false);
      }
      try { brakeBtn.setPointerCapture(e.pointerId); } catch {}
    });
    const endBrake = () => { brakeBtn.classList.remove('pressed'); this.touchBraking = false; };
    brakeBtn.addEventListener('pointerup', endBrake);
    brakeBtn.addEventListener('pointercancel', endBrake);

    mainBtn.addEventListener('pointerdown', (e) => {
      if (this.st.phase === 'failed' || this.st.phase === 'landed') return;
      e.preventDefault();
      mainBtn.classList.add('pressed');
      const q = this.st.activeQte;
      if (q && q.keyCodes.includes('Space')) {
        this._resolveActiveQte(false);
        return;
      }
      this.touchPullUp = true;
      try { mainBtn.setPointerCapture(e.pointerId); } catch {}
    });
    const endMain = () => { mainBtn.classList.remove('pressed'); this.touchPullUp = false; };
    mainBtn.addEventListener('pointerup', endMain);
    mainBtn.addEventListener('pointercancel', endMain);

    this._touchEls = {
      joyZone,
      thrQuad,
      thrFill: ov.querySelector('#bj1-thr-fill'),
      thrHandle: ov.querySelector('#bj1-thr-handle'),
      thrNum: ov.querySelector('#bj1-thr-num'),
      gearBtn,
      gearName: ov.querySelector('#bj1-gear-name'),
      gearLbl: ov.querySelector('#bj1-gear-lbl'),
      flapBtn,
      flapLbl: ov.querySelector('#bj1-flap-lbl'),
      flapPips: ov.querySelector('#bj1-t-flap-pips'),
      brakeBtn,
      brakeLbl: ov.querySelector('#bj1-brake-lbl'),
      smokeBtn,
      smokeLbl: ov.querySelector('#bj1-smoke-lbl'),
      mainBtn,
      mainLbl: ov.querySelector('#bj1-main-lbl'),
      mainSub: ov.querySelector('#bj1-main-sub'),
    };
  }

  _syncTouchHudWidgets() {
    if (!this.isTouchMode || !this._touchEls) return;
    const s = this.st;
    const el = this._touchEls;
    const pct = Math.round(s.throttle * 100);
    const isMax = pct >= 88;
    const q = s.activeQte;
    const prog = q ? THREE.MathUtils.clamp(q.timer / q.duration, 0, 1) : 0;
    const inSweet = Boolean(q && prog >= q.sweetMin && prog <= q.sweetMax);
    const hl = new Set(this._coachState?.highlightKeys || []);
    const brakingNow = s.braking || this.touchBraking || this.keys.has('KeyB');

    el.thrQuad.classList.toggle('is-ready', isMax);
    el.thrQuad.classList.toggle('coach-hot', hl.has('thr_up') || hl.has('thr_dn'));
    this._wasMaxThrottle = isMax;
    el.thrNum.textContent = `${pct}%`;
    if (el.thrFill) el.thrFill.style.height = `${pct}%`;
    if (el.thrHandle) el.thrHandle.style.bottom = `${Math.max(8, Math.min(92, pct))}%`;

    el.joyZone.classList.toggle('coach-hot', hl.has('left') || hl.has('right'));

    const gearQ = Boolean(q && q.keyCodes.includes('KeyG'));
    const inDescentTouch = this._isInDescentStage(s);
    if (el.gearName) {
      el.gearName.textContent = s.gearDown
        ? (s.onGround || inDescentTouch ? '起落架' : '收起落架')
        : '放起落架';
    }
    el.gearLbl.textContent = s.gearDown ? '已放下' : '已收起';
    el.gearBtn.classList.toggle('qte-hot', gearQ && !inSweet);
    el.gearBtn.classList.toggle('qte-sweet', gearQ && inSweet);
    el.gearBtn.classList.toggle('coach-hot', !gearQ && hl.has('gear'));
    el.gearBtn.classList.toggle('warn', !s.gearDown && s.phase === 'approach');
    el.gearBtn.classList.toggle('active', s.gearDown && !gearQ && !hl.has('gear'));

    const flapQ = Boolean(q && q.keyCodes.includes('KeyF'));
    el.flapLbl.textContent = s.flapStage === 0 ? '0°' : s.flapStage === 1 ? '20°' : '42°';
    el.flapBtn.classList.toggle('qte-hot', flapQ && !inSweet);
    el.flapBtn.classList.toggle('qte-sweet', flapQ && inSweet);
    el.flapBtn.classList.toggle('coach-hot', !flapQ && hl.has('flap'));
    el.flapBtn.classList.toggle('active', s.flapStage > 0 && !flapQ && !hl.has('flap'));
    if (el.flapPips) {
      const pips = el.flapPips.children;
      if (pips[0]) pips[0].classList.toggle('on', s.flapStage >= 1);
      if (pips[1]) pips[1].classList.toggle('on', s.flapStage >= 2);
    }

    const brakeQ = Boolean(q && q.keyCodes.includes('KeyB'));
    el.brakeLbl.textContent = brakingNow ? '减速板' : '待命';
    el.brakeBtn.classList.toggle('warn', brakingNow);
    el.brakeBtn.classList.toggle('qte-hot', brakeQ && !inSweet);
    el.brakeBtn.classList.toggle('qte-sweet', brakeQ && inSweet);
    el.brakeBtn.classList.toggle('coach-hot', !brakeQ && (hl.has('brake') || (!brakingNow && s.phase === 'rollout')));

    const smk = this.smokeOn || this.smokeTimer > 0;
    el.smokeLbl.textContent = smk ? '开' : '关';
    el.smokeBtn.classList.toggle('active', smk);

    const mainQ = Boolean(q && q.keyCodes.includes('Space'));
    el.mainBtn.classList.toggle('qte-hot', mainQ && !inSweet);
    el.mainBtn.classList.toggle('qte-sweet', mainQ && inSweet);
    el.mainBtn.classList.toggle('coach-hot', !mainQ && hl.has('pull'));
    if (mainQ) {
      el.mainLbl.textContent = q.id === 'takeoff_rotate' ? '抬轮升空' : '柔和拉平';
      if (el.mainSub) el.mainSub.textContent = '立即按住';
    } else if (s.onGround) {
      el.mainLbl.textContent = '拉杆抬轮';
      if (el.mainSub) el.mainSub.textContent = hl.has('pull') ? '现在按住' : '115 km/h';
    } else if (s.phase === 'approach') {
      el.mainLbl.textContent = '着陆拉平';
      if (el.mainSub) el.mainSub.textContent = '轻抬机头';
    } else {
      el.mainLbl.textContent = '拉杆爬升';
      if (el.mainSub) el.mainSub.textContent = '俯仰抬头';
    }
  }

  _getRoute() {
    return this.activeRoute || BEIJING1_ROUTES[0];
  }

  _getWaypoints() {
    return this._getRoute().waypoints;
  }

  _isInDescentStage(s = this.st) {
    const r = this._getRoute();
    const descIdx = r.descentStartIdx ?? Math.max(1, r.waypoints.length - 4);
    return s.phase === 'approach' || s.nextRingIdx >= descIdx;
  }

  setRoute(routeId) {
    const route = getBeijing1RouteById(routeId);
    this.selectedRouteId = route.id;
    this.activeRoute = route;
    if (this.simWorld?.applyRoute) {
      this.simWorld.applyRoute(route);
    }
    return route;
  }

  open(routeId = null, opts = {}) {
    this._ensureSimInitialized();
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    if (opts && typeof opts === 'object') {
      if (typeof opts.storageSuffix === 'string') this._storageSuffix = opts.storageSuffix;
      this._onCloseCallback = typeof opts.onClose === 'function' ? opts.onClose : null;
    } else {
      this._onCloseCallback = null;
    }
    if (routeId) {
      this.setRoute(routeId);
    } else if (this.simWorld?.activeRoute?.id !== this._getRoute().id) {
      this.simWorld?.applyRoute?.(this._getRoute());
    }
    this.clearMovementKeys?.();
    if (this.promptEl) this.promptEl.style.display = 'none';
    this.active = true;
    this.overlay.style.display = 'block';
    if (this._detectMobileOrTouch()) {
      try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {}
    }
    this._handleResize();
    this.resetRunway();
    this.audio.start();
    this._syncMuteButtons(this.audio.muted);

    if (!this._listenersAttached) {
      this._listenersAttached = true;
      window.addEventListener('keydown', this._onKeyDown, true);
      window.addEventListener('keyup', this._onKeyUp, true);
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);
      window.addEventListener('pointerdown', this._onFirstTouch, true);
      window.addEventListener('blur', this._onBlurOrHide);
      document.addEventListener('visibilitychange', this._onBlurOrHide);
    }

    this._lastT = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this._lastT) / 1000));
      this._lastT = now;
      this._stepSimulation(rawDt);
      this._renderSimulation();
      this._renderGameHud(rawDt);
      this._syncTouchHudWidgets();
      this._syncPcDockWidgets();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  close() {
    if (!this.active) return;
    this.active = false;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    this.keys.clear();
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchPullUp = false;
    this.touchBraking = false;
    this._portraitRotated = false;
    this._clearSmoke();
    this.popups = [];
    this.statusBanner = null;
    this.flashAlpha = 0;
    this.speedLineAlpha = 0;
    this.camShake = 0;
    this.smokeOn = false;
    this.smokeTimer = 0;
    this.gearCamTimer = 0;
    this.audio.stop();
    if (this.overlay) {
      const cert = this.overlay.querySelector('#bj1-cert-modal');
      if (cert) cert.style.display = 'none';
      this.overlay.style.display = 'none';
      this.overlay.classList.remove('bj1-portrait-rotated');
    }
    try { screen.orientation?.unlock?.(); } catch {}
    if (this._listenersAttached) {
      this._listenersAttached = false;
      window.removeEventListener('keydown', this._onKeyDown, true);
      window.removeEventListener('keyup', this._onKeyUp, true);
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('orientationchange', this._onResize);
      window.removeEventListener('pointerdown', this._onFirstTouch, true);
      window.removeEventListener('blur', this._onBlurOrHide);
      document.removeEventListener('visibilitychange', this._onBlurOrHide);
    }
    this.clearMovementKeys?.();
    const cb = this._onCloseCallback;
    this._onCloseCallback = null;
    if (typeof cb === 'function') {
      try { cb(); } catch {}
    }
  }

  resetRunway() {
    this.keys.clear();
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchPullUp = false;
    this.touchBraking = false;
    if (this.simWorld) {
      for (const rm of this.simWorld.ringMeshes) {
        rm.cleared = false;
        rm.group.visible = true;
      }
      for (const g of this.simWorld.approachGates) g.visible = false;
    }
    this._clearSmoke();
    this.popups = [];
    this.statusBanner = null;
    this.flashAlpha = 0;
    this.speedLineAlpha = 0;
    this.camShake = 0;
    this.smokeOn = false;
    this.smokeTimer = 0;
    this.gearCamTimer = 0;
    this.st = this._defaultFlightState();
    this._coachState = this._computeCoachGuidance();
    const cert = this.overlay?.querySelector('#bj1-cert-modal');
    if (cert) cert.style.display = 'none';
  }

  // 直接切入五边降落练习（失败后点「直接重练降落」或快捷练手用）
  snapToFinalApproach() {
    this.keys.clear();
    this.touchPitch = 0;
    this.touchRoll = 0;
    this.touchPullUp = false;
    this.touchBraking = false;
    const cert = this.overlay?.querySelector('#bj1-cert-modal');
    if (cert) cert.style.display = 'none';
    this._clearSmoke();
    this.popups = [];
    this.flashAlpha = 0;
    this.speedLineAlpha = 0;
    this.camShake = 0;
    this.smokeOn = false;
    this.smokeTimer = 0;
    this.gearCamTimer = 0;
    this.st = this._defaultFlightState();
    const s = this.st;
    const wps = this._getWaypoints();
    const appIdx = Math.max(0, wps.length - 2);
    s.x = 0;
    s.y = 66;
    s.z = 1140;
    s.yaw = 0;
    s.pitch = -0.032;
    s.roll = 0;
    s.speed = 46.5; // ~167 km/h，方便玩家体验减速+放轮+放襟翼
    s.vSpeed = -2.1;
    s.throttle = 0.52;
    s.onGround = false;
    s.hasTakenOff = true;
    s.takeoffGraded = true;
    s.gearRetractGraded = true;
    s.gearWasRetractedCleanly = true;
    s.airborneSteadyAnnounced = true;
    s.descentAnnounced = true;
    s.maxAlt = 130;
    s.gearDown = false;
    s.gearAnim = 0;
    s.flapStage = 1;
    s.flapAnim = 20;
    s.phase = 'approach';
    s.gustRollVel = 0;
    s.ringsCleared = appIdx;
    s.triggeredQtes.add('takeoff_rotate');
    s.triggeredQtes.add('climb_gear');
    s.triggeredQtes.add('approach_gear');
    if (this.simWorld) {
      this.simWorld.ringMeshes.forEach((rm, idx) => {
        rm.cleared = idx < appIdx;
        rm.group.visible = idx >= appIdx;
      });
    }
    s.nextRingIdx = appIdx;
    this._coachState = this._computeCoachGuidance();
    this._setStatusBanner(
      '准备下降 · 请下拉油门减速至 150 km/h，放下起落架并展开襟翼',
      '',
      '#84e4ff',
      4.0,
      true
    );
    this._startQte({
      id: 'approach_gear',
      keyCodes: ['KeyG'],
      keyLabel: 'G',
      title: '准备着陆 · 放下起落架',
      sub: this.isTouchMode ? '点「放起落架」放下机轮' : '按 [G] 放下三轮起落架',
      duration: 5.5,
      sweetMin: 0.18,
      sweetMax: 0.88,
    });
  }

  // ======================================================
  // 5. 4 档即时评价、状态播报、分步引导、客机平稳度与失败判定系统
  // ======================================================
  _startQte(cfg) {
    this.st.activeQte = {
      ...cfg,
      timer: 0,
    };
    this.st.flareSlowMo = cfg.id === 'flare_touchdown';
    this.audio.sfxQteAppear();
  }

  _setStatusBanner(text, sub = '', color = '#84e4ff', maxAge = 3.8, playChime = true) {
    this.statusBanner = { text, sub, color, age: 0, maxAge };
    if (playChime) this.audio.sfxMilestone();
  }

  _addPopup(text, subText = '', color = '#ffd458', scale = 1.0, badge = '', deltaText = '') {
    for (const old of this.popups) old.yOff += 46;
    if (this.popups.length > 3) this.popups.shift();
    this.popups.push({
      text,
      subText,
      color,
      scale,
      badge,
      deltaText,
      age: 0,
      maxAge: 1.75,
      yOff: 0,
    });
  }

  // 统一 4 档操作评价：完美 / 很好 / 合格 / 糟糕（即时分档音效 + 加减分 + 分项存档）
  _recordEvaluation({ category = 'systems', tier = 'great', points = 200, title = '', detail = '', skipAudio = false }) {
    const s = this.st;
    const meta = EVAL_TIERS[tier] || EVAL_TIERS.good;
    if (s.gradeCounts[tier] !== undefined) s.gradeCounts[tier] += 1;

    if (category && Object.prototype.hasOwnProperty.call(s.segmentGrades, category)) {
      const prev = s.segmentGrades[category];
      if (!prev || tier === 'bad' || (EVAL_TIERS[tier].rankVal > EVAL_TIERS[prev].rankVal && prev !== 'bad')) {
        s.segmentGrades[category] = tier;
      }
    }

    let delta = 0;
    const routeMult = this._getRoute().scoreMult || 1.0;
    if (tier === 'bad') {
      s.combo = 0;
      delta = -Math.abs(Math.round(points));
      s.score = Math.max(0, s.score + delta);
      if (!skipAudio) this.audio.sfxGradeBad();
      this.flashColor = '#ff5a5a';
      this.flashAlpha = 0.36;
    } else {
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      if (tier === 'perfect') s.qtePerfects += 1;
      const mult = (1 + Math.min(4, Math.floor((s.combo - 1) * 0.5)) * 0.20) * routeMult;
      delta = Math.round(Math.abs(points) * mult);
      s.score += delta;
      if (!skipAudio) {
        if (tier === 'perfect') this.audio.sfxGradePerfect(s.combo);
        else if (tier === 'great') this.audio.sfxGradeGreat();
        else this.audio.sfxGradeGood();
      }
      this.flashColor = meta.color;
      this.flashAlpha = tier === 'perfect' ? 0.26 : 0.16;
    }

    const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
    const sub = (tier !== 'bad' && s.combo >= 2) ? `${s.combo}连击 · ${detail}` : detail;
    this._addPopup(
      title || meta.label,
      sub,
      meta.color,
      tier === 'perfect' ? 1.06 : 1.0,
      meta.badge,
      deltaStr
    );
    return delta;
  }

  _resolveActiveQte(fromClick = false) {
    const s = this.st;
    const q = s.activeQte;
    if (!q) return false;
    const prog = q.timer / q.duration;
    let tier = 'good';
    if (fromClick || (prog >= q.sweetMin && prog <= q.sweetMax)) tier = 'perfect';
    else if (prog >= q.sweetMin * 0.45 && prog <= 0.97) tier = 'great';

    s.activeQte = null;
    s.flareSlowMo = false;

    if (q.id === 'takeoff_rotate') {
      const pitchDeg = tier === 'perfect' ? 12.2 : (tier === 'great' ? 10.6 : 9.2);
      s.pitch = THREE.MathUtils.degToRad(pitchDeg);
      s.onGround = false;
      s.hasTakenOff = true;
      s.takeoffGraded = true;
      s.vSpeed = tier === 'perfect' ? 5.2 : 4.1;
      s.y = Math.max(s.y, 1.45);
      s.boostTimer = 2.0;
      this.speedLineAlpha = 0.80;
      this.camShake = 0.24;
      this.smokeTimer = 2.2;
      this._recordEvaluation({
        category: 'takeoff',
        tier,
        points: tier === 'perfect' ? 600 : (tier === 'great' ? 400 : 240),
        title: tier === 'perfect' ? '拉杆抬轮起飞' : '顺利抬轮离地',
        detail: '起飞姿态平稳，准备收起起落架',
      });
    } else if (q.id === 'climb_gear') {
      s.gearDown = false;
      s.gearRetractGraded = true;
      s.gearWasRetractedCleanly = true;
      s.cruiseGearDragTimer = 0;
      this.gearCamTimer = 1.45;
      s.boostTimer = 1.6;
      this.speedLineAlpha = 0.50;
      this.audio.sfxServo(false);
      this._recordEvaluation({
        category: 'systems',
        tier,
        points: tier === 'perfect' ? 420 : (tier === 'great' ? 280 : 160),
        title: '收起起落架',
        detail: '机腹舱门锁闭，阻力减小',
      });
      if (!s.airborneSteadyAnnounced) {
        s.airborneSteadyAnnounced = true;
        this._setStatusBanner(
          '很好 · 飞机已平稳飞上蓝天',
          '跟随屏幕中央方位提示，平稳穿越金色领航门',
          '#7ef0a8',
          3.6,
          false
        );
      }
    } else if (q.id === 'gust_stabilize') {
      s.gustRollVel = 0;
      s.roll *= 0.22;
      s.boostTimer = 1.4;
      this.speedLineAlpha = 0.48;
      this._recordEvaluation({
        category: 'systems',
        tier,
        points: tier === 'perfect' ? 480 : (tier === 'great' ? 300 : 180),
        title: '逆风改平稳翼',
        detail: '成功化解西山侧风，客舱保持平稳',
      });
    } else if (q.id === 'approach_gear') {
      s.gearDown = true;
      s.approachGearAwarded = true;
      if (s.flapStage < 2) {
        s.flapStage = 2;
        s.approachFlapAwarded = true;
      }
      this.gearCamTimer = 1.45;
      this.audio.sfxServo(true);
      this._recordEvaluation({
        category: 'systems',
        tier,
        points: tier === 'perfect' ? 480 : (tier === 'great' ? 300 : 180),
        title: '着陆构型就位',
        detail: '起落架与降落襟翼展开，对准跑道下滑',
      });
    } else if (q.id === 'flare_touchdown') {
      s.flareFloatTimer = 2.4;
      s.vSpeed = tier === 'perfect' ? -0.82 : (tier === 'great' ? -1.45 : -2.1);
      s.pitch = THREE.MathUtils.degToRad(5.0);
      s.throttle = Math.min(s.throttle, 0.08);
      this.camShake = 0.14;
      this._recordEvaluation({
        category: 'landing',
        tier,
        points: tier === 'perfect' ? 700 : (tier === 'great' ? 450 : 260),
        title: tier === 'perfect' ? '柔和拉平接地' : '平稳拉平',
        detail: '触地后按住刹车即可平稳停靠',
      });
    } else if (q.id === 'rollout_brake') {
      s.braking = true;
      s.throttle = 0;
      this.camShake = 0.18;
      this.audio.sfxServo(false);
      this._recordEvaluation({
        category: 'landing',
        tier,
        points: tier === 'perfect' ? 460 : (tier === 'great' ? 300 : 180),
        title: '展开扰流减速板',
        detail: '保持刹车直至飞机完全停稳',
      });
    }
    return true;
  }

  // 实时计算当前详细动态领航提示
  _computeCoachGuidance() {
    const s = this.st;
    const touch = this.isTouchMode;
    const wps = this._getWaypoints();
    const totalGates = wps.length;
    const inDescentStage = this._isInDescentStage(s);
    const kmh = Math.round(s.speed * 3.6);
    const agl = Math.max(0, Math.round(s.y - 1.04));
    const remRunway = Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ));
    const rotateTarget = s.flapStage >= 1 ? 105 : 115;

    if (s.phase === 'landed') {
      return {
        stepNum: 7, totalSteps: 7, stepTitle: '试飞完成',
        singleLine: '试飞完成 · 已安全停靠 36 号跑道',
        subLine: '',
        pointerLabel: '', highlightKeys: [], ratio: 1, color: '#7ef0a8', warn: false,
      };
    }
    if (s.phase === 'failed') {
      return {
        stepNum: 0, totalSteps: 7, stepTitle: '试飞中止',
        singleLine: s.failInfo?.title || '试飞中止',
        subLine: '',
        pointerLabel: '', highlightKeys: [], ratio: 0, color: '#ff7b7b', warn: true,
      };
    }

    // 步骤 1：跑道推油门加速
    if (s.onGround && !s.hasTakenOff && kmh < rotateTarget - 8) {
      const ratio = THREE.MathUtils.clamp(kmh / rotateTarget, 0, 1);
      const needThrottle = s.throttle < 0.85;
      return {
        stepNum: 1, totalSteps: 7, stepTitle: '滑跑加速',
        singleLine: needThrottle
          ? (touch ? `向上推满油门至 100% 加速起飞（目标 ${rotateTarget} km/h）` : `按住 [W] 推满油门至 100% 加速起飞（目标 ${rotateTarget} km/h）`)
          : `滑跑加速中 ${kmh} / ${rotateTarget} km/h · 保持沿跑道白线直行`,
        subLine: `跑道余长 ${remRunway}m${Math.abs(s.x) > 10 ? (s.x > 0 ? ' · 略偏右，轻向左修正' : ' · 略偏左，轻向右修正') : ''}`,
        pointerLabel: needThrottle ? (touch ? '向上推油门 ▲' : '推满油门 [W]') : '',
        highlightKeys: needThrottle ? ['thr_up'] : [],
        ratio,
        color: kmh >= rotateTarget * 0.85 ? '#7ef0a8' : '#ffd458',
        warn: remRunway < 600,
      };
    }

    // 步骤 2：速度达标 → 向后拉杆抬轮离地
    if (s.onGround && !s.hasTakenOff) {
      const pitchDeg = Math.max(0, Math.round(THREE.MathUtils.radToDeg(s.pitch)));
      return {
        stepNum: 2, totalSteps: 7, stepTitle: '抬轮起飞',
        singleLine: touch
          ? `速度达标（${kmh} km/h）· 摇杆向后拉起或按「拉杆抬轮」升空`
          : `速度达标（${kmh} km/h）· 按住 [↓] 向后拉杆（或 [SPACE]）抬起机头升空`,
        subLine: `跑道余长 ${remRunway}m${remRunway < 520 ? ' · 请立即向后拉杆避免冲出跑道！' : ' · 拉起后保持平稳爬升'}`,
        pointerLabel: touch ? '向后拉杆抬轮' : '向后拉杆 [↓ / SPACE]',
        highlightKeys: ['pull'],
        ratio: THREE.MathUtils.clamp(pitchDeg / 11, 0.12, 1),
        color: remRunway < 520 ? '#ff7b7b' : '#7ef0a8',
        warn: remRunway < 520,
      };
    }

    // 步骤 3（及巡航违规未收轮）：在空中且尚未进入下降段，只要起落架处于放下状态，立刻提示收起
    if (!s.onGround && !inDescentStage && s.gearDown && agl >= 8) {
      const isViolation = agl >= 32 && s.airborneTime > 7;
      return {
        stepNum: 3, totalSteps: 7, stepTitle: '收起落架',
        singleLine: isViolation
          ? (touch ? `高空巡航禁止开起落架！请点「收起落架」（否则持续扣分）` : `高空巡航禁止开起落架！请按 [G] 收起（否则持续扣分）`)
          : (touch ? `已离地爬升（高 ${agl}m）· 点「收起落架」收起机轮减小阻力` : `已离地爬升（高 ${agl}m）· 按 [G] 收起起落架减小阻力`),
        subLine: kmh < 130 ? `当前 ${kmh} km/h · 保持高油门平稳爬升` : `收轮后加速更顺畅，向第 ${Math.min(totalGates, s.nextRingIdx + 1)} 座金色目标圈飞行`,
        pointerLabel: touch ? '点「收起落架」' : '立即收轮 [G]',
        highlightKeys: ['gear'],
        ratio: THREE.MathUtils.clamp(agl / 50, 0.2, 1),
        color: isViolation ? '#ff7b7b' : '#7ef0a8',
        warn: isViolation,
      };
    }

    // 步骤 7：接地刹停
    if (s.phase === 'rollout') {
      const brakingNow = s.braking || this.touchBraking || this.keys.has('KeyB');
      return {
        stepNum: 7, totalSteps: 7, stepTitle: '着陆刹停',
        singleLine: brakingNow
          ? `全力制动中 · 空速 ${kmh} km/h → 0（余跑道 ${remRunway}m）`
          : (touch ? `主轮接地成功！按住「刹车」在跑道内刹停` : `主轮接地成功！按住 [B] 展开减速板全力刹停`),
        subLine: remRunway < 480 ? `余长不足 ${remRunway}m · 切勿松开刹车！` : `保持沿中线滑行直至完全停稳`,
        pointerLabel: brakingNow ? '' : (touch ? '按住刹车' : '按住刹车 [B]'),
        highlightKeys: brakingNow ? [] : ['brake'],
        ratio: THREE.MathUtils.clamp(1 - kmh / 150, 0.06, 1),
        color: remRunway < 420 ? '#ff7b7b' : '#ffd458',
        warn: remRunway < 420,
      };
    }

    // 计算下一个目标圈精准相对方位 + 高度差 + 距离（巡航与下降阶段共用）
    const nextRm = this.simWorld?.ringMeshes[s.nextRingIdx];
    const describeTarget = (tx, ty, tz, namePrefix) => {
      const dx = tx - s.x;
      const dz = tz - s.z;
      const dy = ty - s.y;
      const distM = Math.round(Math.hypot(dx, dy, dz));
      const targetYaw = Math.atan2(-dx, -dz);
      let diff = targetYaw - s.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const diffDeg = THREE.MathUtils.radToDeg(diff);

      let horizPos = '正前方';
      let turnAct = '';
      let turnKey = '';
      if (diffDeg > 34) { horizPos = '左侧方'; turnAct = touch ? '摇杆向左大弯调头' : '按住 [A] 向左转弯'; turnKey = 'left'; }
      else if (diffDeg > 9) { horizPos = '左前方'; turnAct = touch ? '轻向左压杆对准' : '轻按 [A] 向左修正'; turnKey = 'left'; }
      else if (diffDeg < -34) { horizPos = '右侧方'; turnAct = touch ? '摇杆向右大弯调头' : '按住 [D] 向右转弯'; turnKey = 'right'; }
      else if (diffDeg < -9) { horizPos = '右前方'; turnAct = touch ? '轻向右压杆对准' : '轻按 [D] 向右修正'; turnKey = 'right'; }

      let vertPos = '同高';
      let vertAct = '';
      let needPull = false;
      if (dy > 14) {
        vertPos = `高 ${Math.round(dy)}m`;
        vertAct = touch ? '摇杆向后轻拉抬头爬升' : '轻按 [↓ / SPACE] 向后拉杆爬升';
        needPull = true;
      } else if (dy < -14) {
        vertPos = `低 ${Math.round(-dy)}m`;
        vertAct = touch ? '摇杆向前轻压低头缓降' : '轻按 [↑] 向前压杆缓降';
      }

      return { distM, diffDeg, dy, horizPos, vertPos, turnAct, turnKey, vertAct, needPull, posText: `${namePrefix} 在${horizPos}（${vertPos} · ${distM}m）` };
    };

    // 步骤 5 & 6：进入下降与五边着陆（严格检查 s.gearDown，已经打开时绝不重复要求打开）
    if (inDescentStage) {
      const slowOk = kmh <= 162 || s.throttle <= 0.45;
      const gearOk = s.gearDown;
      const flapOk = s.flapStage >= 2;
      const hasMoreRings = Boolean(nextRm && !nextRm.cleared);
      const tgt = hasMoreRings
        ? describeTarget(nextRm.data.x, nextRm.data.y, nextRm.data.z, `目标门 ${s.nextRingIdx + 1}/${totalGates}`)
        : describeTarget(0, 10, 160, '36 号跑道着陆区');

      // 优先检查尚未完成的着陆构型（已经放下的起落架绝不重复提醒）
      if (!gearOk || !slowOk || (!flapOk && agl > 22)) {
        const hl = [];
        let pLbl = '';
        let actTxt = '';
        if (!gearOk) {
          hl.push('gear');
          pLbl = touch ? '点「放起落架」' : '放起落架 [G]';
          actTxt = touch ? '点「放起落架」放下机轮' : '按 [G] 放下起落架';
        } else if (!slowOk) {
          hl.push('thr_dn');
          pLbl = touch ? '下拉收油减速 ▼' : '收油减速 [S]';
          actTxt = touch ? `当前 ${kmh} km/h 偏快，下拉油门减速至 150 km/h` : `当前 ${kmh} km/h 偏快，按 [S] 收低油门减速至 150 km/h`;
        } else {
          hl.push('flap');
          pLbl = touch ? '展开襟翼 42°' : '放襟翼 [F]';
          actTxt = touch ? '点「襟翼」展开至 42° 降落位' : '按 [F] 展开襟翼至 42°';
        }
        const statusParts = [];
        if (gearOk) statusParts.push('起落架已在位✓');
        if (slowOk) statusParts.push(`速度 ${kmh} km/h 合适✓`);
        else statusParts.push(`需调低速度至 150 km/h`);
        if (flapOk) statusParts.push('襟翼 42°✓');
        return {
          stepNum: 5, totalSteps: 7, stepTitle: '准备下降',
          singleLine: `${tgt.posText} → ${actTxt}`,
          subLine: `下降整备：${statusParts.join(' · ')}`,
          pointerLabel: pLbl,
          highlightKeys: hl,
          ratio: ((slowOk ? 1 : 0) + (gearOk ? 1 : 0) + (flapOk ? 1 : 0)) / 3,
          color: (!gearOk && agl < 42) ? '#ff7b7b' : '#84e4ff',
          warn: !gearOk && agl < 42,
        };
      }

      const hl = [];
      let pLbl = '';
      let mainAct = '保持柔和下滑对准 36 号跑道';
      let speedTip = `速度 ${kmh} km/h 合适 · 起落架与襟翼已就位`;
      if (s.vSpeed < -4.6) {
        hl.push('pull');
        pLbl = touch ? '轻按拉杆缓冲' : '轻拉机头 [SPACE]';
        mainAct = `下沉偏快（-${Math.abs(s.vSpeed).toFixed(1)} m/s），立即轻抬机头缓冲`;
      } else if (agl <= 20 && Math.abs(s.x) < 42 && s.z <= 480) {
        hl.push('pull');
        pLbl = touch ? '柔和拉平接地' : '柔和拉平 [SPACE]';
        mainAct = `距地 ${agl}m，收油并轻抬机头柔和拉平接地`;
      } else if (kmh > 168) {
        hl.push('thr_dn');
        pLbl = touch ? '下拉收油 ▼' : '收油减速 [S]';
        mainAct = `当前 ${kmh} km/h 偏快，收低油门减速至 145~155 km/h`;
        speedTip = '速度偏快容易冲出跑道，请先降速再接地';
      } else if (kmh < 105 && agl > 16) {
        hl.push('thr_up');
        pLbl = touch ? '微推油门 ▲' : '补一点油门 [W]';
        mainAct = `当前 ${kmh} km/h 偏慢，微推油门防失速`;
        speedTip = '保持进近空速在 125~155 km/h 最稳';
      } else if (tgt.turnKey) {
        hl.push(tgt.turnKey);
        pLbl = tgt.turnKey === 'left' ? (touch ? '◀ 轻向左对中' : '左倾对中 [A]') : (touch ? '轻向右对中 ▶' : '右倾对中 [D]');
        mainAct = tgt.turnAct + (tgt.vertAct ? `，${tgt.vertAct}` : '');
      } else if (tgt.vertAct) {
        if (tgt.needPull) { hl.push('pull'); pLbl = touch ? '轻抬机头' : '轻抬 [SPACE]'; }
        mainAct = tgt.vertAct;
      }

      return {
        stepNum: 6, totalSteps: 7, stepTitle: '五边着陆',
        singleLine: `${tgt.posText} → ${mainAct}`,
        subLine: `${speedTip} · 下降率 ${Math.abs(s.vSpeed).toFixed(1)} m/s`,
        pointerLabel: pLbl,
        highlightKeys: hl,
        ratio: THREE.MathUtils.clamp(1 - agl / 75, 0.08, 1),
        color: s.vSpeed < -4.8 ? '#ff7b7b' : '#7ef0a8',
        warn: s.vSpeed < -4.8,
      };
    }

    // 步骤 4：巡航穿越目标圈（明确告诉下一个目标圈位置 + 具体转向/爬升操作 + 是否需要加减速）
    const hl = [];
    let pLbl = '';
    let singleLine = `巡航中 · 柔和稳住机身，保持 8 位乘客舒适平稳`;
    let subLine = `当前空速 ${kmh} km/h · 建议巡航 180~240 km/h`;

    if (nextRm && !nextRm.cleared) {
      const tgt = describeTarget(nextRm.data.x, nextRm.data.y, nextRm.data.z, `下一目标圈 ${s.nextRingIdx + 1}/${totalGates}`);
      const actions = [];
      if (tgt.turnAct) actions.push(tgt.turnAct);
      if (tgt.vertAct) actions.push(tgt.vertAct);
      const actStr = actions.length ? actions.join('并') : '航向与高度已对正，保持平稳直飞';

      // 速度建议：过低防失速、过快提醒调低速度（尤其是接近急弯或下降前）
      const sharpTurnAhead = Math.abs(tgt.diffDeg) > 25 && tgt.distM < 650;
      const approachingDescent = s.nextRingIdx >= (this._getRoute().descentStartIdx - 1);
      if (kmh < 120) {
        hl.push('thr_up');
        pLbl = touch ? '上推加油门 ▲' : '推油门加速 [W]';
        subLine = `速度 ${kmh} km/h 偏低接近失速！请向上推油门加速至 180 km/h`;
      } else if (kmh > 282) {
        hl.push('thr_dn');
        pLbl = touch ? '下拉收低油门 ▼' : '收低油门减速 [S]';
        subLine = `速度 ${kmh} km/h 接近 300 km/h 极限！请调低油门减速`;
      } else if (sharpTurnAhead && kmh > 235) {
        hl.push('thr_dn');
        pLbl = touch ? '微收油门过弯 ▼' : '稍收油门 [S]';
        subLine = `前方转弯角度较大，建议将 ${kmh} km/h 略调低至 200 km/h 过弯更稳`;
      } else if (approachingDescent && kmh > 205) {
        hl.push('thr_dn');
        pLbl = touch ? '提前收油减速 ▼' : '提前收油 [S]';
        subLine = `即将进入下降航段，可提前收低油门将 ${kmh} km/h 降至 170 km/h`;
      } else {
        if (tgt.turnKey) {
          hl.push(tgt.turnKey);
          pLbl = tgt.turnKey === 'left' ? (touch ? '◀ 轻向左压杆' : '左转对准 [A]') : (touch ? '轻向右压杆 ▶' : '右转对准 [D]');
        } else if (tgt.needPull) {
          hl.push('pull');
          pLbl = touch ? '轻抬头爬升' : '爬升 [SPACE]';
        }
        subLine = kmh < 155
          ? `速度 ${kmh} km/h 偏慢，可略推油门提速 · 保持柔和转向`
          : `速度 ${kmh} km/h 良好 · ${nextRm.data.leg}`;
      }
      singleLine = `${tgt.posText} → ${actStr}`;
    }

    return {
      stepNum: 4, totalSteps: 7, stepTitle: '平稳巡航',
      singleLine,
      subLine,
      pointerLabel: pLbl,
      highlightKeys: hl,
      ratio: THREE.MathUtils.clamp(s.ringsCleared / totalGates, 0.06, 1),
      color: (s.smoothness < 60 || kmh < 120 || kmh > 282) ? '#ff7b7b' : '#84e4ff',
      warn: s.smoothness < 60 || kmh < 120 || kmh > 282,
    };
  }

  // 客机平稳度实时评定引擎：载客 8 人，飞得特别稳持续加分，颠簸剧烈即时扣分
  _updateSmoothness(dt, rawDt, kmh, agl) {
    const s = this.st;
    if (s.phase === 'ready' || s.phase === 'landed' || s.phase === 'failed') return;

    const invDt = 1 / Math.max(0.016, dt);
    const pitchRate = Math.abs(s.pitch - s.prevPitch) * invDt;
    const rollRate = Math.abs(s.roll - s.prevRoll) * invDt;
    const vsAccel = Math.abs(s.vSpeed - s.prevVs) * invDt;
    const rollDeg = Math.abs(THREE.MathUtils.radToDeg(s.roll));
    const pitchDeg = THREE.MathUtils.radToDeg(s.pitch);

    let penaltyRate = 0;
    let roughReason = '';
    if (!s.onGround) {
      if (rollDeg > 30) {
        penaltyRate += (rollDeg - 30) * 1.15;
        roughReason = '机翼倾斜过大，8 位乘客重心偏移';
      }
      if (pitchDeg > 19 || pitchDeg < -12) {
        penaltyRate += (pitchDeg > 19 ? (pitchDeg - 19) : (-12 - pitchDeg)) * 1.45;
        roughReason = roughReason || '仰俯过猛，客舱出现失重颠簸';
      }
      if (rollRate > 0.90 || pitchRate > 0.60) {
        penaltyRate += Math.max(0, rollRate - 0.90) * 16 + Math.max(0, pitchRate - 0.60) * 20;
        roughReason = roughReason || '舵面操作过急，客舱晃动';
      }
      if (vsAccel > 10.5) {
        penaltyRate += (vsAccel - 10.5) * 2.6;
        roughReason = roughReason || '高度起伏剧烈，客舱颠簸';
      }
      if (kmh < 92 && agl > 8) {
        penaltyRate += (92 - kmh) * 0.9;
        roughReason = '空速过低接近失速，机身抖动';
      }
    } else if (kmh > 30) {
      const offRunwayCenter = Math.abs(s.x);
      if (offRunwayCenter > 16) {
        penaltyRate += (offRunwayCenter - 16) * 0.7;
        roughReason = '跑道滑跑严重偏离中线';
      }
    }

    if (penaltyRate > 0.4) {
      s.smoothness = THREE.MathUtils.clamp(s.smoothness - penaltyRate * rawDt, 0, 100);
    } else {
      s.smoothness = THREE.MathUtils.clamp(s.smoothness + 7.2 * rawDt, 0, 100);
    }

    if (!s.onGround || kmh > 25) {
      s.smoothSampleSum += s.smoothness * rawDt;
      s.smoothSampleTime += rawDt;
    }

    if (s.roughCooldown > 0) s.roughCooldown = Math.max(0, s.roughCooldown - rawDt);

    if (!s.onGround && agl >= 12) {
      s.airborneTime += rawDt;

      if (!s.airborneSteadyAnnounced && agl >= 24 && s.airborneTime >= 2.2 && s.smoothness >= 72) {
        s.airborneSteadyAnnounced = true;
        this._setStatusBanner(
          '很好 · 飞机已平稳飞上蓝天',
          '保持柔和操控，飞得越平稳，客舱平稳加分越高',
          '#7ef0a8',
          3.8,
          true
        );
      }

      if (s.smoothness >= 85 && rollDeg <= 24 && pitchDeg >= -10 && pitchDeg <= 16) {
        s.steadyAirTimer += rawDt;
        s.roughAirTimer = Math.max(0, s.roughAirTimer - rawDt * 2);
        if (s.steadyAirTimer >= 6.5) {
          s.steadyAirTimer = 0;
          s.smoothBonuses += 1;
          const pct = Math.round(s.smoothness);
          const isSuper = pct >= 92;
          this._recordEvaluation({
            category: 'smoothness',
            tier: isSuper ? 'perfect' : 'great',
            points: isSuper ? 180 : 120,
            title: isSuper ? '客机超稳巡航' : '飞行平稳舒适',
            detail: `平稳度 ${pct}% · 8 位乘客体验极佳`,
          });
        }
      } else if (s.smoothness < 60) {
        s.steadyAirTimer = 0;
        s.roughAirTimer += rawDt;
        if (s.roughAirTimer >= 2.1 && s.roughCooldown <= 0) {
          s.roughAirTimer = 0;
          s.roughCooldown = 5.5;
          s.roughPenalties += 1;
          this.camShake = Math.max(this.camShake, 0.16);
          this._recordEvaluation({
            category: 'smoothness',
            tier: 'bad',
            points: 90,
            title: '客舱剧烈颠簸',
            detail: roughReason || '请轻柔操作，保持客机平稳飞行',
          });
        }
      } else {
        s.steadyAirTimer = Math.max(0, s.steadyAirTimer - rawDt * 0.4);
        s.roughAirTimer = Math.max(0, s.roughAirTimer - rawDt);
      }
    }

    s.prevPitch = s.pitch;
    s.prevRoll = s.roll;
    s.prevVs = s.vSpeed;
    s.prevYaw = s.yaw;
  }

  _triggerFailure({ code, title, reason, advice, canPracticeLanding = false, crashSmoke = true }) {
    const s = this.st;
    if (s.phase === 'failed' || s.phase === 'landed') return;
    s.phase = 'failed';
    s.activeQte = null;
    s.flareSlowMo = false;
    s.combo = 0;
    s.failInfo = { code, title, reason, advice, canPracticeLanding };
    s.failPendingTimer = 0.65;
    this.camShake = 0.55;
    this.flashColor = '#ef5b5b';
    this.flashAlpha = 0.48;
    this.audio.sfxCrashFail();
    if (crashSmoke) {
      for (let i = 0; i < 6; i++) {
        this._spawnSmoke(
          s.x + (Math.random() - 0.5) * 4.5,
          Math.max(0.6, s.y + Math.random() * 1.4),
          s.z + (Math.random() - 0.5) * 4.5,
          i % 2 === 0 ? 0x555c66 : 0xff7844,
          1.4 + Math.random() * 0.9
        );
      }
    }
    this._addPopup(title, reason, '#ff7b7b', 1.08, '失败', '');
  }

  toggleGear() {
    const s = this.st;
    if (s.phase === 'failed' || s.phase === 'landed') return;
    if (s.onGround) {
      this.audio.sfxWarn(false);
      this._addPopup('地面无法收起起落架', '请离地升空后再收起', '#ffd458', 0.94, '警告');
      return;
    }
    s.gearDown = !s.gearDown;
    this.gearCamTimer = 1.45;
    this.audio.sfxServo(s.gearDown);
    const agl = Math.max(0, s.y - 1.04);
    const inDescent = this._isInDescentStage(s);

    // 1) 在起飞爬升/巡航阶段正确收起起落架
    if (!s.gearDown && !inDescent && agl >= 6) {
      s.gearWasRetractedCleanly = true;
      s.cruiseGearDragTimer = 0;
      if (!s.gearRetractGraded) {
        s.gearRetractGraded = true;
        const tier = agl <= 65 ? 'perfect' : (agl <= 110 ? 'great' : 'good');
        this._recordEvaluation({
          category: 'systems',
          tier,
          points: tier === 'perfect' ? 380 : (tier === 'great' ? 240 : 140),
          title: '起落架已收起',
          detail: '阻力减小，加速爬升更顺畅',
        });
        if (!s.airborneSteadyAnnounced) {
          s.airborneSteadyAnnounced = true;
          this._setStatusBanner(
            '很好 · 飞机已平稳飞上蓝天',
            '跟随屏幕中央方位提示，穿越金色领航门',
            '#7ef0a8',
            3.6,
            false
          );
        }
      } else {
        this._recordEvaluation({
          category: 'systems',
          tier: 'good',
          points: 80,
          title: '已纠正收起起落架',
          detail: '巡航阻力已消除，恢复正常巡航',
        });
      }
      return;
    }

    // 2) 严禁在空中巡航/爬升阶段随意放下起落架 → 立即触发错误报警 + 扣分
    if (s.gearDown && !inDescent && agl >= 18) {
      this._recordEvaluation({
        category: 'systems',
        tier: 'bad',
        points: 100,
        title: '巡航违规放下起落架',
        detail: '尚未进入降落阶段展开起落架会增大阻力并损伤机身，请立即收起！',
      });
      return;
    }

    // 3) 进入下降/五边进近阶段：正确放下起落架给奖励；误收起落架立即报警扣分
    if (s.gearDown && inDescent) {
      if (!s.approachGearAwarded && s.gearWasRetractedCleanly) {
        s.approachGearAwarded = true;
        const tier = agl >= 28 ? 'perfect' : 'great';
        this._recordEvaluation({
          category: 'systems',
          tier,
          points: tier === 'perfect' ? 380 : 240,
          title: '着陆起落架已放下',
          detail: '三轮绿灯锁定，着陆照明灯开启',
        });
      } else {
        this._addPopup('起落架已放下', '准备着陆', '#7ef0a8', 0.92, '就位');
      }
      return;
    }
    if (!s.gearDown && inDescent) {
      this._recordEvaluation({
        category: 'systems',
        tier: 'bad',
        points: 100,
        title: '进近阶段误收起落架',
        detail: '即将着陆，请立即重新放下起落架！',
      });
      return;
    }

    this._addPopup(s.gearDown ? '起落架已放下' : '起落架已收起', '', s.gearDown ? '#7ef0a8' : '#84e4ff', 0.92);
  }

  cycleFlaps() {
    const s = this.st;
    if (s.phase === 'failed' || s.phase === 'landed') return;
    s.flapStage = (s.flapStage + 1) % 3;
    this.audio.sfxServo(s.flapStage > 0);
    const lbl = s.flapStage === 0 ? '襟翼收回 0°' : s.flapStage === 1 ? '起飞襟翼展开 20°' : '降落全襟翼 42°';
    if (s.onGround && !s.hasTakenOff && s.flapStage === 1 && !s.takeoffFlapAwarded) {
      s.takeoffFlapAwarded = true;
      this._recordEvaluation({
        category: 'systems',
        tier: 'perfect',
        points: 250,
        title: '展开起飞襟翼 20°',
        detail: '升力提升，105 km/h 即可轻盈离地',
      });
    } else if (this._isInDescentStage(s) && s.flapStage === 2 && !s.approachFlapAwarded) {
      s.approachFlapAwarded = true;
      this._recordEvaluation({
        category: 'systems',
        tier: 'great',
        points: 260,
        title: '展开降落全襟翼 42°',
        detail: '低速升力增强，着陆更平稳',
      });
    } else if (!s.onGround && !this._isInDescentStage(s) && s.flapStage === 2 && s.speed * 3.6 > 195) {
      // 高速巡航展开 42° 满襟翼错误提醒并轻微扣分
      this._recordEvaluation({
        category: 'systems',
        tier: 'bad',
        points: 60,
        title: '高速展开全襟翼',
        detail: '巡航高速请收回襟翼至 0°，避免超负荷',
      });
    } else {
      this._addPopup(lbl, '', '#ffd458', 0.92);
    }
  }

  _clearSmoke() {
    if (!this.simWorld) return;
    for (const p of this.smokePuffs) {
      this.simWorld.scene.remove(p.mesh);
      if (p.mesh.material) p.mesh.material.dispose();
    }
    this.smokePuffs = [];
  }

  _spawnSmoke(wx, wy, wz, colorHex = 0xfff4d8, scale = 0.65, maxAge = 1.4) {
    if (!this.simWorld || this.smokePuffs.length > 220) return;
    if (!this._sharedSmokeGeo) {
      this._sharedSmokeGeo = new THREE.SphereGeometry(1, 7, 6);
    }
    const m = new THREE.Mesh(
      this._sharedSmokeGeo,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65, depthWrite: false })
    );
    m.position.set(wx, wy, wz);
    m.scale.setScalar(scale * 0.5);
    this.simWorld.scene.add(m);
    this.smokePuffs.push({ mesh: m, age: 0, maxAge, baseScale: scale });
  }

  _handleResize() {
    this._updateTouchMode();
    if (!this.renderer || !this.cam) return;
    const { w, h } = this._getLogicalViewport();
    this.renderer.setSize(w, h);
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
    if (this.hudCanvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.hudCanvas.width = Math.round(w * dpr);
      this.hudCanvas.height = Math.round(h * dpr);
    }
  }

  _handleKeyDown(e) {
    if (!this.active) return;
    this.audio.unlock();
    e.stopImmediatePropagation();
    e.stopPropagation();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }

    if (this.st.phase === 'landed' || this.st.phase === 'failed') {
      if (!e.repeat && e.code === 'Enter') this.resetRunway();
      return;
    }

    // 优先检测是否命中当前活跃 QTE 的目标键
    const q = this.st.activeQte;
    if (!e.repeat && q && q.keyCodes.includes(e.code)) {
      this._resolveActiveQte(false);
      this.keys.add(e.code);
      return;
    }

    if (!e.repeat) {
      if (e.code === 'KeyG') this.toggleGear();
      else if (e.code === 'KeyF') this.cycleFlaps();
      else if (e.code === 'KeyH') { this.smokeOn = !this.smokeOn; this.audio.sfxGradeGood(); }
      else if (e.code === 'KeyM') {
        const m = this.audio.toggleMute();
        this._syncMuteButtons(m);
      }
      else if (e.code === 'KeyR') { this.snapToFinalApproach(); }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.st.throttle = 1.0;
        this.audio.sfxServo(true);
      }
    }
    this.keys.add(e.code);
  }

  _handleKeyUp(e) {
    if (!this.active) return;
    e.stopPropagation();
    this.keys.delete(e.code);
  }

  // ======================================================
  // 6. 飞行物理 + 客机平稳度 + 失败判定 + 10 座五边领航光门
  // ======================================================
  _stepSimulation(rawDt) {
    const s = this.st;
    const k = this.keys;

    // 动效与烟雾在结束后也平滑消退
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - rawDt * 0.9);
    if (this.speedLineAlpha > 0) this.speedLineAlpha = Math.max(0, this.speedLineAlpha - rawDt * 0.55);
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - rawDt * 0.85);
    if (this.statusBanner) {
      this.statusBanner.age += rawDt;
      if (this.statusBanner.age >= this.statusBanner.maxAge) this.statusBanner = null;
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.age += rawDt;
      pp.yOff += rawDt * 28;
      if (pp.age >= pp.maxAge) this.popups.splice(i, 1);
    }
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.age += rawDt;
      if (sp.age >= sp.maxAge) {
        this.simWorld?.scene.remove(sp.mesh);
        if (sp.mesh.material) sp.mesh.material.dispose();
        this.smokePuffs.splice(i, 1);
      } else {
        const r = sp.age / sp.maxAge;
        const bs = sp.baseScale || 0.65;
        sp.mesh.scale.setScalar(bs * (0.5 + r * 2.1));
        sp.mesh.material.opacity = (1 - r) * 0.55;
      }
    }

    if (s.phase === 'landed') {
      this.audio.updateEngine(0, 0, true);
      this._coachState = this._computeCoachGuidance();
      return;
    }
    if (s.phase === 'failed') {
      this.audio.updateEngine(0, 0, true);
      if (s.failPendingTimer > 0) {
        s.failPendingTimer = Math.max(0, s.failPendingTimer - rawDt);
        if (s.failPendingTimer === 0) {
          this._showFlightReportModal(true);
        }
      }
      this._coachState = this._computeCoachGuidance();
      return;
    }

    if (s.throttle > 0.08 || !s.onGround) s.flightTime += rawDt;
    const dt = s.flareSlowMo ? rawDt * 0.58 : rawDt;

    // 活跃 QTE 计时器更新；超时按糟糕轻微扣分并温和收尾
    if (s.activeQte) {
      s.activeQte.timer += rawDt;
      if (s.activeQte.timer >= s.activeQte.duration) {
        const expiredId = s.activeQte.id;
        s.activeQte = null;
        s.flareSlowMo = false;
        if (expiredId === 'gust_stabilize') {
          s.gustRollVel = 0;
          this._recordEvaluation({
            category: 'systems',
            tier: 'bad',
            points: 80,
            title: '侧风未及时改平',
            detail: '机身被山谷阵风吹偏，下次看准高亮键',
          });
        } else if (expiredId === 'climb_gear') {
          this._recordEvaluation({
            category: 'systems',
            tier: 'bad',
            points: 60,
            title: '未及时收起落架',
            detail: this.isTouchMode ? '起落架伸出增加阻力，仍可点「收起落架」收起' : '起落架伸出增加阻力，仍可按 [G] 收起',
          });
        } else if (expiredId === 'approach_gear') {
          this._recordEvaluation({
            category: 'systems',
            tier: 'bad',
            points: 90,
            title: '未及时放起落架',
            detail: this.isTouchMode ? '着陆前务必点「放起落架」放下机轮，否则会降落失败！' : '着陆前务必按 [G] 放下起落架，否则会降落失败！',
          });
        } else if (expiredId === 'rollout_brake') {
          this._recordEvaluation({
            category: 'landing',
            tier: 'bad',
            points: 70,
            title: '刹车略慢',
            detail: this.isTouchMode ? '快按住「刹车」全力减速，避免冲出跑道！' : '快按住 [B] 全力减速，避免冲出跑道！',
          });
        }
      }
    }

    if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - rawDt);
    if (s.flareFloatTimer > 0) s.flareFloatTimer = Math.max(0, s.flareFloatTimer - rawDt);
    if (this.gearCamTimer > 0) this.gearCamTimer = Math.max(0, this.gearCamTimer - rawDt);
    if (this.smokeTimer > 0) this.smokeTimer = Math.max(0, this.smokeTimer - rawDt);
    if (s.warnCooldown > 0) s.warnCooldown = Math.max(0, s.warnCooldown - rawDt);

    // 1) 油门、起落架、襟翼、上翼扰流减速板平滑伺服
    if (k.has('KeyW')) s.throttle = Math.min(1, s.throttle + rawDt * 0.65);
    if (k.has('KeyS')) s.throttle = Math.max(0, s.throttle - rawDt * 0.68);
    const brakingNow = s.braking || this.touchBraking || k.has('KeyB');
    if (brakingNow && s.onGround) {
      s.throttle = Math.max(0, s.throttle - rawDt * 2.4);
    }

    // 首次推满油门即时正反馈
    if (!s.throttleStarted && s.onGround && !s.hasTakenOff && s.throttle >= 0.82) {
      s.throttleStarted = true;
      this._setStatusBanner(
        '油门已推满 · 双发加速滑跑中',
        this.isTouchMode
          ? '速度达 115 km/h 时下拉操纵杆或按住「拉杆抬轮」拉起机头'
          : '速度达 115 km/h 时向后拉杆 [↓ / SPACE]（或下拉摇杆）拉起机头',
        '#ffd458',
        3.0,
        true
      );
    }

    const targetGear = s.gearDown ? 1 : 0;
    s.gearAnim += (targetGear - s.gearAnim) * Math.min(1, dt * 2.8);
    const targetFlapDeg = s.flapStage === 0 ? 0 : s.flapStage === 1 ? 20 : 42;
    s.flapAnim += (targetFlapDeg - s.flapAnim) * Math.min(1, dt * 4.4);
    const flapNorm = s.flapAnim / 42;
    const targetSpoiler = brakingNow ? 1 : 0;
    s.spoilerAnim += (targetSpoiler - s.spoilerAnim) * Math.min(1, rawDt * 7.5);

    // 2) 操纵面输入（真实航空俯仰习惯：向后拉杆 [↓ / SPACE] = 抬头起飞，向前压杆 [↑] = 低头下降）
    const pullUp   = (k.has('Space') || k.has('ArrowDown') || this.touchPullUp) ? 1 : 0;
    const pushDown = k.has('ArrowUp') ? 1 : 0;
    const rollL    = (k.has('KeyA') || k.has('ArrowLeft')) ? 1 : 0;
    const rollR    = (k.has('KeyD') || k.has('ArrowRight')) ? 1 : 0;
    const yawL     = k.has('KeyQ') ? 1 : 0;
    const yawR     = k.has('KeyE') ? 1 : 0;

    const pitchInput = THREE.MathUtils.clamp((pullUp - pushDown) + this.touchPitch, -1, 1);
    const rollInput  = THREE.MathUtils.clamp((rollR - rollL) + this.touchRoll, -1, 1);
    const yawInput   = yawL - yawR;

    const kmh = s.speed * 3.6;

    // 3) 1958「北京一号」双 АИ-14Р 活塞螺旋桨气动模型（严格贴合真机最大平飞速度约 300 km/h）
    const boostAcc = s.boostTimer > 0 ? 3.0 : 0;
    const maxThrustAcc = 12.2;
    const gearDrag = s.gearAnim * 0.00110;
    const flapDrag = flapNorm * 0.00175;
    const spoilerDrag = s.spoilerAnim * 0.0046;
    const cleanDrag = 0.00180; // 满油门平飞极速 sqrt(12.2 / 0.00180) ≈ 82.3 m/s ≈ 296 km/h
    const overspeedDrag = s.speed > 81.5 ? (s.speed - 81.5) * 1.45 : 0;
    const aeroDragAcc = (cleanDrag + gearDrag + flapDrag + spoilerDrag) * s.speed * s.speed + overspeedDrag;
    const rollFriction = s.onGround ? (0.35 + (brakingNow ? 10.6 : 0)) : 0;
    const gravityAlongPath = !s.onGround ? (9.8 * Math.sin(s.pitch) * 0.50) : 0;

    s.speed = THREE.MathUtils.clamp(
      s.speed + (s.throttle * maxThrustAcc + boostAcc - aeroDragAcc - rollFriction - gravityAlongPath) * dt,
      0,
      84.5 // 结构极限约 304 km/h（真机最大空速约 300 km/h，杜绝 OOC 超速）
    );

    const rotateKmh = 115 - flapNorm * 16;

    if (s.onGround) {
      const steer = (-rollInput * 0.55 + yawInput * 0.85) * Math.min(1, s.speed / 12);
      s.yaw += steer * dt * 0.85;
      s.roll += (0 - s.roll) * Math.min(1, dt * 8);

      // 跑道加速达 100 km/h 自动触发「向后拉杆抬轮起飞」引导缩圈
      if (!s.hasTakenOff && kmh >= 100 && !s.triggeredQtes.has('takeoff_rotate')) {
        s.triggeredQtes.add('takeoff_rotate');
        this._startQte({
          id: 'takeoff_rotate',
          keyCodes: ['Space', 'ArrowDown'],
          keyLabel: '↓ / SPACE',
          title: '速度达标 · 向后拉杆起飞!',
          sub: this.isTouchMode ? '按住「拉杆抬轮」拉起机头' : '按 [↓ / SPACE] 向后拉起机头',
          duration: 5.2,
          sweetMin: 0.16,
          sweetMax: 0.88,
        });
      }

      if (kmh >= 86 && pitchInput > 0) {
        const maxGroundPitch = THREE.MathUtils.degToRad(14.5);
        s.pitch = Math.min(maxGroundPitch, s.pitch + dt * 0.72);
      } else {
        const brakeSquat = (brakingNow && s.speed > 5) ? -0.045 : 0;
        s.pitch += (brakeSquat - s.pitch) * Math.min(1, dt * 5.2);
      }

      if (kmh >= rotateKmh && s.pitch > THREE.MathUtils.degToRad(5.0)) {
        s.onGround = false;
        s.hasTakenOff = true;
        if (s.activeQte?.id === 'takeoff_rotate') s.activeQte = null;
        s.vSpeed = 3.2 + (kmh - rotateKmh) * 0.06;
        s.y += s.vSpeed * dt;
        if (!s.takeoffGraded) {
          s.takeoffGraded = true;
          const offC = Math.abs(s.x);
          const lateRunway = s.z < -1450;
          let tier = 'good';
          let pts = 240;
          let detail = '顺利离地，准备收起起落架';
          if (lateRunway || offC > 16) {
            tier = 'bad'; pts = 100; detail = lateRunway ? '接近跑道尽头才勉强拉起！' : '离地时严重偏离跑道中线';
          } else if (offC <= 5.5 && kmh <= 155) {
            tier = 'perfect'; pts = 550; detail = '对正中线、时机精准的优雅起飞！';
          } else if (offC <= 11) {
            tier = 'great'; pts = 380; detail = '平稳顺畅地离开 36 号跑道！';
          }
          this._recordEvaluation({ category: 'takeoff', tier, points: pts, title: tier === 'bad' ? '惊险离地' : '成功抬轮离地', detail });
        }
      } else {
        s.y = 1.04;
        s.vSpeed = 0;
      }
    } else {
      const ctrlAuth = THREE.MathUtils.clamp(kmh / 118, 0.42, 1.18);
      // 真实低速失速低头改出（防止 0 km/h 像直升机一样仰头原地飘落）
      const stallNoseDrop = (kmh < 68 && (s.y - 1.04) > 8) ? -((68 - kmh) / 68) * 0.52 : 0;
      s.pitch = THREE.MathUtils.clamp(
        s.pitch + (pitchInput * 0.94 * ctrlAuth + stallNoseDrop) * dt - (pitchInput === 0 ? s.pitch * 0.22 * dt : 0),
        -THREE.MathUtils.degToRad(24),
        THREE.MathUtils.degToRad(26)
      );
      if (rollInput !== 0) {
        s.roll = THREE.MathUtils.clamp(s.roll + (rollInput * 1.48 * ctrlAuth + s.gustRollVel) * dt, -THREE.MathUtils.degToRad(48), THREE.MathUtils.degToRad(48));
      } else {
        s.roll = THREE.MathUtils.clamp(s.roll + (s.gustRollVel - s.roll * 1.45) * dt, -THREE.MathUtils.degToRad(48), THREE.MathUtils.degToRad(48));
      }
      s.yaw += (-Math.sin(s.roll) * 0.76 + yawInput * 0.48) * dt;

      const neutralSpeedKmh = 144 - flapNorm * 22;
      const liftDelta = THREE.MathUtils.clamp((kmh - neutralSpeedKmh) / 44, -1.25, 0.85);
      const powerLift = (s.throttle - 0.56) * 3.5;
      const spoilerSink = s.spoilerAnim * 2.4;
      let targetVs = s.speed * Math.sin(s.pitch) + liftDelta * 2.8 + powerLift - Math.abs(Math.sin(s.roll)) * 0.78 - spoilerSink;
      if (s.flareFloatTimer > 0) {
        targetVs = THREE.MathUtils.clamp(targetVs, -0.85, -0.45);
      }
      s.vSpeed += (targetVs - s.vSpeed) * Math.min(1, dt * 3.8);
      s.y += s.vSpeed * dt;
      s.maxAlt = Math.max(s.maxAlt, s.y - 1.04);

      const agl = s.y - 1.04;

      // 离地爬升达 14m 自动触发「收起落架 QTE [G]」
      if (agl >= 14 && s.gearDown && s.phase !== 'approach' && !s.triggeredQtes.has('climb_gear') && !s.activeQte) {
        s.triggeredQtes.add('climb_gear');
        this._startQte({
          id: 'climb_gear',
          keyCodes: ['KeyG'],
          keyLabel: 'G',
          title: '离地升空 · 收起起落架',
          sub: this.isTouchMode ? '点「收起落架」收起机轮' : '按 [G] 收起起落架',
          duration: 5.0,
          sweetMin: 0.18,
          sweetMax: 0.88,
        });
      }

      // 巡航段：按当前航线配置的山谷侧风突袭 QTE
      const curRoute = this._getRoute();
      const [gMin, gMax] = curRoute.gustInterval || [20, 28];
      if (s.phase === 'cruise' && agl > 48 && s.nextRingIdx >= 2 && s.nextRingIdx < (curRoute.descentStartIdx ?? 6) && !s.activeQte) {
        s.gustCooldown -= rawDt;
        if (s.gustCooldown <= 0) {
          s.gustCooldown = gMin + Math.random() * Math.max(2, gMax - gMin);
          const gustRight = Math.random() < 0.5;
          const gStr = curRoute.gustStrength || 0.36;
          s.gustRollVel = gustRight ? gStr : -gStr;
          this.audio.sfxGust();
          this.camShake = 0.22;
          this._startQte({
            id: 'gust_stabilize',
            keyCodes: gustRight ? ['KeyA', 'ArrowLeft'] : ['KeyD', 'ArrowRight'],
            keyLabel: gustRight ? 'A' : 'D',
            title: gustRight ? '山谷侧风 · 向左稳翼!' : '山谷侧风 · 向右稳翼!',
            sub: this.isTouchMode
              ? (gustRight ? '操纵杆向左倾改平' : '操纵杆向右倾改平')
              : (gustRight ? '按 [A] 向左改平' : '按 [D] 向右改平'),
            duration: 4.0,
            sweetMin: 0.16,
            sweetMax: 0.88,
          });
        }
      }

      // 进近减速达标即时正反馈
      if (this._isInDescentStage(s) && !s.approachSlowAwarded && kmh <= 158 && s.throttle <= 0.48) {
        s.approachSlowAwarded = true;
        this._recordEvaluation({
          category: 'systems',
          tier: 'great',
          points: 220,
          title: '进近减速到位',
          detail: `当前空速 ${Math.round(kmh)} km/h，非常适合着陆下滑`,
        });
      }

      // 五边着陆决断高度 16.5m 触发「慢镜头丝滑拉平 FLARE」
      const overRunwayCorridor = Math.abs(s.x) <= 42 && s.z >= RUNWAY_LIMITS.northZ && s.z <= 440;
      if (s.phase === 'approach' && overRunwayCorridor && s.gearDown && agl <= 16.5 && agl >= 3.0 && s.vSpeed < -0.35 && !s.triggeredQtes.has('flare_touchdown') && !s.activeQte) {
        s.triggeredQtes.add('flare_touchdown');
        this._startQte({
          id: 'flare_touchdown',
          keyCodes: ['Space', 'ArrowDown'],
          keyLabel: '↓ / SPACE',
          title: '准备接地 · 向后柔和拉平',
          sub: this.isTouchMode ? '轻按「着陆拉平」抬起机头' : '按 [↓ / SPACE] 向后轻拉机头',
          duration: 3.0,
          sweetMin: 0.16,
          sweetMax: 0.88,
        });
      }

      // 触地与着陆成败评判
      if (s.y <= 1.04) {
        const onRunway = Math.abs(s.x) <= RUNWAY_LIMITS.safeTouchHalfWidth && s.z >= RUNWAY_LIMITS.northZ - 10 && s.z <= RUNWAY_LIMITS.southZ + 20;
        const sinkSpeed = Math.abs(s.vSpeed);
        const absRoll = Math.abs(s.roll);
        const pitchTooLow = s.pitch < -THREE.MathUtils.degToRad(12.5);

        if (!s.gearDown) {
          s.y = 1.04;
          s.vSpeed = 0;
          this._triggerFailure({
            code: 'gear_up_crash',
            title: '降落失败 · 未放下起落架',
            reason: '接地时起落架仍处于收起状态，机腹擦地迫降失败。',
            advice: this.isTouchMode
              ? '进入下降阶段时请点击「放起落架」放下机轮，确认指示灯为「已放下」后再接地。'
              : '进入下降阶段时请按 [G]（或点「放起落架」）放下起落架，确认指示灯为「已放下」后再接地。',
            canPracticeLanding: true,
          });
          return;
        }
        if (!onRunway) {
          s.y = 1.04;
          s.vSpeed = 0;
          this._triggerFailure({
            code: 'off_runway_crash',
            title: '降落失败 · 偏离跑道坠地',
            reason: '飞机未能落在 36 号跑道范围内，在跑道外侧地面触地失事。',
            advice: '参照左侧五边航线图与绿色下滑光门，提前对准 36 号跑道中线再缓慢下降。',
            canPracticeLanding: true,
          });
          return;
        }
        if (sinkSpeed > 7.2) {
          s.y = 1.04;
          s.vSpeed = 0;
          this._triggerFailure({
            code: 'hard_impact_crash',
            title: '降落失败 · 接地过猛受损',
            reason: `触地垂直下沉速度达 -${sinkSpeed.toFixed(1)} m/s，超出客机起落架承受极限。`,
            advice: this.isTouchMode
              ? '进近前先下拉油门将空速降至 150 km/h 以下，距地 15 米时轻按「着陆拉平」抬平机头缓冲。'
              : '进近前先收油门将空速降至 150 km/h 以下，距地 15 米时轻按 [SPACE] 拉平机头缓冲。',
            canPracticeLanding: true,
          });
          return;
        }
        if (absRoll > 0.50 || pitchTooLow) {
          s.y = 1.04;
          s.vSpeed = 0;
          this._triggerFailure({
            code: 'attitude_crash',
            title: '降落失败 · 接地姿态失控',
            reason: pitchTooLow ? '机头严重下扎俯冲撞击跑道。' : '机翼倾斜角度过大，接地时擦翼失控。',
            advice: '接地前保持机翼水平（倾斜小于 15°）且机头微仰 2°~6° 轻柔触地。',
            canPracticeLanding: true,
          });
          return;
        }

        s.touchdownVs = sinkSpeed;
        s.centerOffset = Math.abs(s.x);
        s.y = 1.04;
        s.vSpeed = 0;
        s.onGround = true;
        s.flareSlowMo = false;
        s.flareFloatTimer = 0;
        if (s.activeQte?.id === 'flare_touchdown') s.activeQte = null;
        s.pitch = Math.max(0, s.pitch * 0.4);
        this.audio.sfxTouchdown();
        this.camShake = Math.min(0.38, sinkSpeed * 0.075);
        const tdCos = Math.cos(s.yaw), tdSin = Math.sin(s.yaw);
        this._spawnSmoke(s.x - tdCos * 1.48, 0.45, s.z + tdSin * 1.48, 0xf2f5f8, 1.35);
        this._spawnSmoke(s.x + tdCos * 1.48, 0.45, s.z - tdSin * 1.48, 0xf2f5f8, 1.35);

        if (s.maxAlt > 18) {
          s.phase = 'rollout';
          if (!s.touchdownGraded) {
            s.touchdownGraded = true;
            let tier = 'good';
            let pts = 320;
            let title = '安全接地';
            let detail = `下沉 -${sinkSpeed.toFixed(1)} m/s · 偏差 ${s.centerOffset.toFixed(1)}m`;
            if (sinkSpeed <= 1.7 && s.centerOffset <= 7.0) {
              tier = 'perfect'; pts = 850; title = '丝滑轻柔接地';
              detail = `下沉 -${sinkSpeed.toFixed(2)} m/s · 客舱几乎无震感`;
            } else if (sinkSpeed <= 3.1 && s.centerOffset <= 12.5) {
              tier = 'great'; pts = 560; title = '平稳柔和着陆';
              detail = `下沉 -${sinkSpeed.toFixed(2)} m/s · 客舱舒适平稳`;
            } else if (sinkSpeed > 5.0) {
              tier = 'bad'; pts = 140; title = '重着陆颠簸';
              detail = this.isTouchMode
                ? `下沉偏大 (-${sinkSpeed.toFixed(1)} m/s)，请立即按住「刹车」`
                : `下沉偏大 (-${sinkSpeed.toFixed(1)} m/s)，请立即按 [B] 刹车`;
            }
            this._recordEvaluation({ category: 'landing', tier, points: pts, title, detail });
          }

          if (!s.triggeredQtes.has('rollout_brake')) {
            s.triggeredQtes.add('rollout_brake');
            this._startQte({
              id: 'rollout_brake',
              keyCodes: ['KeyB'],
              keyLabel: 'B',
              title: '已接地 · 按住刹车停稳',
              sub: this.isTouchMode ? '按住「刹车」展开减速板' : '按住 [B] 弹出减速板',
              duration: 4.0,
              sweetMin: 0.14,
              sweetMax: 0.88,
            });
          }
        }
      }
    }

    // 4) 水平推进
    const cosP = Math.cos(s.pitch);
    s.x += -Math.sin(s.yaw) * s.speed * cosP * dt;
    s.z += -Math.cos(s.yaw) * s.speed * cosP * dt;

    // 4.5) 客机平稳度更新 & 跑道/空域危险警告与失败判定
    const aglNow = Math.max(0, s.y - 1.04);
    const kmhNow = s.speed * 3.6;
    this._updateSmoothness(dt, rawDt, kmhNow, aglNow);

    s.activeDanger = '';
    if (s.onGround && s.phase !== 'rollout') {
      if (s.z < RUNWAY_LIMITS.overrunZ || s.z > RUNWAY_LIMITS.southZ + 15) {
        const southEnd = s.z > RUNWAY_LIMITS.southZ + 15;
        this._triggerFailure({
          code: 'takeoff_overrun',
          title: '试飞失败 · 起飞冲出跑道',
          reason: southEnd ? '飞机滑跑冲出 36 号跑道南端尽头。' : '飞机已经冲出 36 号跑道北端尽头仍未起飞离地。',
          advice: this.isTouchMode
            ? '起飞滑跑速度达到 115 km/h 后，及时按住「拉杆抬轮」或下拉操纵杆抬起机头离地。'
            : '起飞滑跑速度达到 115 km/h 后，及时按住 [↓ / SPACE] 向后拉杆（或「拉杆抬轮」键）抬起机头离地。',
          canPracticeLanding: false,
        });
        return;
      }
      if (Math.abs(s.x) > RUNWAY_LIMITS.excursionHalfWidth && kmhNow > 42) {
        this._triggerFailure({
          code: 'takeoff_excursion',
          title: '试飞失败 · 滑跑偏出跑道',
          reason: '起飞滑跑过程中严重偏离跑道，冲入侧方草地。',
          advice: this.isTouchMode
            ? '滑跑时沿白色跑道中线直行，轻拨操纵杆小幅修正即可。'
            : '滑跑时沿白色跑道中线直行，轻按 [A]/[D] 小幅修正即可。',
          canPracticeLanding: false,
        });
        return;
      }
      if (s.z < -1320 && kmhNow > 50) {
        s.activeDanger = this.isTouchMode
          ? `警告 · 跑道余长 ${Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ))}m，请立即按「拉杆抬轮」拉起机头`
          : `警告 · 跑道余长 ${Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ))}m，请立即按 [SPACE] 拉起机头`;
      } else if (Math.abs(s.x) > 19 && kmhNow > 45) {
        s.activeDanger = this.isTouchMode
          ? '警告 · 即将偏出跑道，请轻拨操纵杆修正回中线'
          : '警告 · 即将偏出跑道，请轻按 [A]/[D] 修正回中线';
      }
    } else if (s.phase === 'rollout' && s.onGround) {
      if ((s.z < RUNWAY_LIMITS.overrunZ || s.z > RUNWAY_LIMITS.southZ + 15) && kmhNow > 18) {
        const southEnd = s.z > RUNWAY_LIMITS.southZ + 15;
        this._triggerFailure({
          code: 'rollout_overrun',
          title: '降落失败 · 刹停冲出跑道',
          reason: `着陆后未能在跑道内刹停，以 ${Math.round(kmhNow)} km/h 冲出跑道${southEnd ? '南端' : '北端'}。`,
          advice: this.isTouchMode
            ? '进近前把空速降到 150 km/h 以下，接地瞬间立即按住「刹车」全力制动。'
            : '进近前把空速降到 150 km/h 以下，接地瞬间立即紧按 [B]（或「刹车」）全力制动。',
          canPracticeLanding: true,
        });
        return;
      }
      if (Math.abs(s.x) > RUNWAY_LIMITS.excursionHalfWidth && kmhNow > 36) {
        this._triggerFailure({
          code: 'rollout_excursion',
          title: '降落失败 · 滑行偏出跑道',
          reason: '着陆滑行时偏出 36 号跑道侧方草坪。',
          advice: this.isTouchMode
            ? '接地后按住「刹车」并微调操纵杆保持在跑道中线内。'
            : '接地后紧按 [B] 刹车并微调方向保持在跑道中线内。',
          canPracticeLanding: true,
        });
        return;
      }
      if (s.z < -1380 && kmhNow > 25) {
        s.activeDanger = this.isTouchMode
          ? `警告 · 跑道余长 ${Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ))}m，请按住「刹车」全力减速`
          : `警告 · 跑道余长 ${Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ))}m，请紧按 [B] 全力刹车`;
      }
    } else if (!s.onGround) {
      const inDescentNow = this._isInDescentStage(s);
      if (s.cruiseGearPenaltyCooldown > 0) s.cruiseGearPenaltyCooldown = Math.max(0, s.cruiseGearPenaltyCooldown - rawDt);

      // 空中巡航阶段长时间开着起落架：既持续报警提示收起，又定时扣分
      if (!inDescentNow && s.gearDown && aglNow >= 32 && s.airborneTime > 9) {
        s.cruiseGearDragTimer += rawDt;
        if (s.cruiseGearDragTimer >= 6.5 && s.cruiseGearPenaltyCooldown <= 0) {
          s.cruiseGearDragTimer = 0;
          s.cruiseGearPenaltyCooldown = 8.5;
          this._recordEvaluation({
            category: 'systems',
            tier: 'bad',
            points: 60,
            title: '巡航未收起落架',
            detail: this.isTouchMode ? '高空开轮阻力过大，请立即点「收起落架」' : '高空开轮阻力过大，请立即按 [G] 收起起落架',
          });
        }
      } else {
        s.cruiseGearDragTimer = Math.max(0, s.cruiseGearDragTimer - rawDt * 2);
      }

      const distFromAirspace = Math.hypot(s.x + 260, s.z + 550);
      if (distFromAirspace > 4800) {
        this._triggerFailure({
          code: 'out_of_bounds',
          title: '试飞失败 · 飞离管制空域',
          reason: '飞机严重偏离预定航线，超出本次试飞管制空域范围。',
          advice: '参照左侧航线图与金色引导航带飞行，平滑转向返回航线。',
          canPracticeLanding: false,
        });
        return;
      }
      if (distFromAirspace > 3900) {
        s.activeDanger = '警报 · 即将飞出试飞空域，请调头返回航线';
      } else if ((s.phase === 'approach' || (inDescentNow && aglNow < 42)) && !s.gearDown && s.vSpeed < -0.5) {
        s.activeDanger = this.isTouchMode ? '警报 · 即将着陆但尚未放下起落架！请立即点「放起落架」' : '警报 · 即将着陆但尚未放下起落架！请立即按 [G] 放轮';
      } else if (!inDescentNow && s.gearDown && aglNow >= 34 && s.airborneTime > 9) {
        s.activeDanger = this.isTouchMode ? '警报 · 高空巡航禁止开起落架，请立即点「收起落架」' : '警报 · 高空巡航禁止开起落架，请立即按 [G] 收起';
      } else if (aglNow < 45 && s.vSpeed < -5.8) {
        s.activeDanger = '警报 · 下降速度过快，请轻抬机头缓冲';
      } else if (kmhNow < 88 && aglNow > 10) {
        s.activeDanger = '失速警报 · 空速过低，请立即推油门加速';
      } else if (kmhNow > 294) {
        s.activeDanger = '超速警报 · 接近 300 km/h 极速，请立即收油减速';
      }
    }

    if (s.activeDanger && s.warnCooldown <= 0) {
      const urgent = s.activeDanger.includes('未放下') || s.activeDanger.includes('失速') || s.activeDanger.includes('超速') || s.activeDanger.includes('跑道余长') || s.activeDanger.includes('过快');
      s.warnCooldown = urgent ? 1.25 : 1.85;
      this.audio.sfxWarn(urgent);
    }

    // 5) 3D 空中引导航带 + 动态多航线领航光门判定
    const route = this._getRoute();
    const wps = route.waypoints;
    const totalGates = wps.length;
    const descStartIdx = route.descentStartIdx ?? Math.max(1, totalGates - 4);
    const appStartIdx = route.approachStartIdx ?? Math.max(1, totalGates - 2);

    const buildDescentBannerText = (isFinalPhase = false) => {
      const head = isFinalPhase ? '进入五边进近' : '进入下降阶段';
      if (s.gearDown) {
        return s.flapStage >= 2
          ? `${head} · 起落架与襟翼已在位，收油控速 150 km/h 对准 36 号跑道`
          : `${head} · 起落架已在位，请收低油门减速并展开降落襟翼`;
      }
      return `${head} · 请收油门减速，并依次放下起落架与降落襟翼`;
    };

    if (this.simWorld) {
      const nowSec = performance.now() * 0.001;
      if (this.simWorld.ribbonTex) {
        this.simWorld.ribbonTex.offset.x = -(nowSec * 1.45) % 1;
      }
      if (this.simWorld.cloudSprites) {
        for (const cs of this.simWorld.cloudSprites) {
          cs.sp.position.x = cs.baseX + Math.sin(nowSec * 0.04 * cs.drift + cs.baseX * 0.01) * 45;
        }
      }

      this.simWorld.ringMeshes.forEach((rm, idx) => {
        if (rm.cleared) return;
        const isNext = idx === s.nextRingIdx;
        rm.gem.rotation.y = nowSec * 2.4;
        rm.inner.rotation.z = -nowSec * 1.2;
        const pulse = isNext ? (1.02 + Math.sin(nowSec * 5.0) * 0.06) : 0.92;
        rm.group.scale.setScalar(pulse);
        const isFinal = rm.data.kind === 'final';
        rm.outerMat.color.setHex(isFinal ? (isNext ? 0x57ff9a : 0x3ec478) : (isNext ? 0xffe042 : 0xd4a238));
        rm.innerMat.opacity = isNext ? 0.62 : 0.24;

        const d = Math.hypot(s.x - rm.data.x, s.y - rm.data.y, s.z - rm.data.z);
        if (!s.onGround && d <= 34.0) {
          rm.cleared = true;
          rm.group.visible = false;
          s.ringsCleared += 1;
          const nextIdx = this.simWorld.ringMeshes.findIndex((r) => !r.cleared);
          s.nextRingIdx = nextIdx >= 0 ? nextIdx : totalGates;
          this.smokeTimer = Math.max(this.smokeTimer, 1.6);
          this.speedLineAlpha = Math.max(this.speedLineAlpha, 0.38);

          let tier = 'good';
          let pts = 220;
          let title = '通过领航门';
          if (d <= 12.5) {
            tier = 'perfect'; pts = 500; title = '正中靶心穿门';
          } else if (d <= 22.0) {
            tier = 'great'; pts = 350; title = '精准穿越航门';
          }
          // 穿门使用专属清脆和弦音（skipAudio 防止与通用评分音重叠打架）
          this.audio.sfxRingPass(tier === 'perfect', s.combo + 1);
          this._recordEvaluation({
            category: 'gates',
            tier,
            points: pts,
            title,
            detail: `${rm.data.label} (${s.ringsCleared}/${totalGates})`,
            skipAudio: true,
          });

          if (idx >= descStartIdx - 1 && !s.descentAnnounced) {
            s.descentAnnounced = true;
            this._setStatusBanner(buildDescentBannerText(false), '', '#84e4ff', 4.0, false);
          }

          if (idx === appStartIdx - 1 && s.phase !== 'approach') {
            s.phase = 'approach';
            // 仅在起落架当前未放下时才提示放轮 QTE，已放下绝不冲突重复提示
            if (!s.gearDown && !s.triggeredQtes.has('approach_gear') && !s.activeQte) {
              s.triggeredQtes.add('approach_gear');
              this._startQte({
                id: 'approach_gear',
                keyCodes: ['KeyG'],
                keyLabel: 'G',
                title: '准备着陆 · 放下起落架',
                sub: this.isTouchMode ? '点「放起落架」放下机轮' : '按 [G] 放下三轮起落架',
                duration: 5.2,
                sweetMin: 0.18,
                sweetMax: 0.88,
              });
            }
          }
          if (s.ringsCleared === totalGates) {
            this._setStatusBanner('全部领航门贯通 · 对准 36 号跑道准备轻柔拉平着陆', '', '#7ef0a8', 3.6, true);
            s.score += Math.round(800 * (route.scoreMult || 1));
          }
        }
      });

      if (!s.onGround && s.nextRingIdx < totalGates - 1) {
        const curRm = this.simWorld.ringMeshes[s.nextRingIdx];
        const nxtRm = this.simWorld.ringMeshes[s.nextRingIdx + 1];
        if (curRm && nxtRm && !curRm.cleared && !nxtRm.cleared) {
          const dCur = Math.hypot(s.x - curRm.data.x, s.z - curRm.data.z);
          const dNxt = Math.hypot(s.x - nxtRm.data.x, s.z - nxtRm.data.z);
          if (dNxt < 260 && dNxt + 120 < dCur) {
            s.ringsMissed += 1;
            s.nextRingIdx += 1;
            this._recordEvaluation({
              category: 'gates',
              tier: 'bad',
              points: 70,
              title: '漏过领航门',
              detail: `已跳过 ${curRm.data.label}，请跟紧下一座光门`,
            });
          }
        }
      }
    }

    // 6) 飞行阶段推进与刹停通关结算
    const agl = Math.max(0, s.y - 1.04);
    if (s.phase === 'rollout') {
      if (brakingNow && s.speed > 3.5) {
        const brCos = Math.cos(s.yaw), brSin = Math.sin(s.yaw);
        this._spawnSmoke(s.x - brCos * 1.45, 0.35, s.z + brSin * 1.45, 0xe8eef4, 0.62);
        this._spawnSmoke(s.x + brCos * 1.45, 0.35, s.z - brSin * 1.45, 0xe8eef4, 0.62);
      }
      if (!s.onGround && agl > 3.5) {
        s.phase = 'climb';
        s.braking = false;
      } else if (s.speed < 2.2) {
        s.speed = 0;
        s.phase = 'landed';
        s.activeQte = null;
        const stopRem = Math.max(0, Math.round(s.z - RUNWAY_LIMITS.northZ));
        const stopTier = stopRem >= 650 ? 'perfect' : (stopRem >= 300 ? 'great' : 'good');
        this._recordEvaluation({
          category: 'landing',
          tier: stopTier,
          points: stopTier === 'perfect' ? 500 : (stopTier === 'great' ? 340 : 200),
          title: '平稳刹停完成',
          detail: `跑道余量 ${stopRem}m · 试飞圆满结束`,
          skipAudio: true,
        });
        this.audio.sfxVictory();
        this._showFlightReportModal(false);
      }
    } else if (s.onGround && !s.hasTakenOff) {
      s.phase = kmhNow > 12 ? 'roll' : 'ready';
    } else if (!s.onGround) {
      const alignedSouthFinal = Math.abs(s.x) < 260 && s.z > 240 && s.z < 1420 && Math.cos(s.yaw) > 0.45;
      if (s.nextRingIdx >= descStartIdx && !s.descentAnnounced) {
        s.descentAnnounced = true;
        this._setStatusBanner(buildDescentBannerText(false), '', '#84e4ff', 4.0, true);
      }
      if (s.nextRingIdx >= appStartIdx || (s.maxAlt > 35 && alignedSouthFinal && agl < 165)) {
        if (s.phase !== 'approach') {
          s.phase = 'approach';
          if (!s.descentAnnounced) {
            s.descentAnnounced = true;
            this._setStatusBanner(buildDescentBannerText(true), '', '#84e4ff', 4.0, true);
          }
          if (!s.gearDown && !s.triggeredQtes.has('approach_gear') && !s.activeQte) {
            s.triggeredQtes.add('approach_gear');
            this._startQte({
              id: 'approach_gear',
              keyCodes: ['KeyG'],
              keyLabel: 'G',
              title: '准备着陆 · 放下起落架',
              sub: '按 [G] 放下三轮起落架',
              duration: 5.2,
              sweetMin: 0.18,
              sweetMax: 0.88,
            });
          }
        }
      } else if (agl < 62 && s.nextRingIdx <= 1 && s.vSpeed >= -0.5) {
        s.phase = 'climb';
      } else {
        s.phase = 'cruise';
      }
    }

    if (this.simWorld) {
      const showGates = s.phase === 'approach' || s.nextRingIdx >= Math.max(1, appStartIdx - 1);
      for (const g of this.simWorld.approachGates) g.visible = showGates;
    }

    // 7) 同步 3D 飞机姿态与全套机械变形动画
    const p = this.planeObj;
    p.root.position.set(s.x, s.y, s.z);
    p.root.rotation.order = 'YXZ';
    p.root.rotation.set(s.pitch, s.yaw, -s.roll);

    const propSpin = (8 + s.throttle * 52 + s.speed * 0.35) * dt;
    p.props[0].rotation.z += propSpin;
    p.props[1].rotation.z -= propSpin;
    const discOp = THREE.MathUtils.clamp((s.throttle * 0.72 + s.speed / 60) * 0.30, 0.04, 0.34);
    p.propDiscs[0].material.opacity = discOp;
    p.propDiscs[1].material.opacity = discOp;

    // 双 АИ-14Р 活塞螺旋桨发动机无喷气式加力尾焰，保持真实考据外观
    for (const ex of p.exhaustGlows) {
      ex.visible = false;
    }

    const flapRad = THREE.MathUtils.degToRad(s.flapAnim);
    for (const f of p.flaps) {
      f.pivot.position.z = f.baseZ - flapNorm * 0.22;
      f.pivot.rotation.x = -flapRad;
    }

    const spoilerRad = s.spoilerAnim * THREE.MathUtils.degToRad(65);
    for (const sp of p.spoilers) {
      sp.rotation.x = spoilerRad;
    }

    p.ailerons[0].pivot.rotation.x = rollInput * 0.46;
    p.ailerons[1].pivot.rotation.x = -rollInput * 0.46;
    p.elevPivot.rotation.x = pitchInput * 0.44;
    p.rudderPivot.rotation.y = yawInput * 0.46;

    const doorOpenT = THREE.MathUtils.clamp(s.gearAnim / 0.42, 0, 1);
    const strutDeployT = THREE.MathUtils.clamp((s.gearAnim - 0.12) / 0.88, 0, 1);
    for (const gd of p.gearDoors) {
      gd.pivot.rotation.z = gd.side * doorOpenT * THREE.MathUtils.degToRad(86);
    }
    const fold = (1 - strutDeployT) * 1.56;
    p.noseGear.rotation.x = -fold;
    p.noseGear.visible = s.gearAnim > 0.05;
    p.mainGears[0].rotation.z = fold;
    p.mainGears[1].rotation.z = -fold;
    p.mainGears[0].visible = s.gearAnim > 0.05;
    p.mainGears[1].visible = s.gearAnim > 0.05;

    const lightsOn = s.gearDown && s.gearAnim > 0.62;
    p.landingLightCone.visible = lightsOn;
    p.landingLightCone.material.opacity = lightsOn ? (0.12 + Math.sin(performance.now() * 0.008) * 0.025) : 0;
    for (const lg of p.landingGlows) lg.visible = lightsOn;

    // 严格通过机翼尖端 3D 挂点的实时世界矩阵计算发射点，无论左右翻滚、仰俯爬升还是大转弯，拉烟与翼尖涡流永远紧锁双翼尖
    p.root.updateMatrixWorld(true);
    if (!this._tmpTipL) {
      this._tmpTipL = new THREE.Vector3();
      this._tmpTipR = new THREE.Vector3();
    }
    const tips = p.wingTipMarkers;
    if (tips && tips.length >= 2) {
      tips[0].getWorldPosition(this._tmpTipL);
      tips[1].getWorldPosition(this._tmpTipR);
    } else {
      const cosY = Math.cos(s.yaw), sinY = Math.sin(s.yaw);
      this._tmpTipL.set(s.x - cosY * 3.85, s.y + 0.05, s.z + sinY * 3.85);
      this._tmpTipR.set(s.x + cosY * 3.85, s.y + 0.05, s.z - sinY * 3.85);
    }
    if ((this.smokeOn || this.smokeTimer > 0) && s.speed > 18) {
      this._spawnSmoke(this._tmpTipL.x, this._tmpTipL.y, this._tmpTipL.z, 0xff5242, 0.42, 1.35);
      this._spawnSmoke(this._tmpTipR.x, this._tmpTipR.y, this._tmpTipR.z, 0xffd24c, 0.42, 1.35);
    } else if (!s.onGround && (Math.abs(s.roll) > 0.22 || Math.abs(s.pitch) > 0.20 || s.boostTimer > 0) && s.speed > 30) {
      this._spawnSmoke(this._tmpTipL.x, this._tmpTipL.y, this._tmpTipL.z, 0xf4f9ff, 0.20, 1.05);
      this._spawnSmoke(this._tmpTipR.x, this._tmpTipR.y, this._tmpTipR.z, 0xf4f9ff, 0.20, 1.05);
    }

    const distZ = Math.max(25, s.z - 110);
    const gsDeg = THREE.MathUtils.radToDeg(Math.atan2(agl, distZ));
    const thresholds = [2.6, 3.1, 3.8, 4.3];
    this.simWorld.papiLights.forEach((mat, idx) => {
      mat.color.setHex(gsDeg >= thresholds[idx] ? 0xffffff : 0xff3b30);
    });

    this._coachState = this._computeCoachGuidance();
    this.audio.updateEngine(s.throttle, kmhNow, false);
  }

  // ======================================================
  // 7. 3D 渲染与游戏 HUD
  // ======================================================
  _renderSimulation() {
    if (!this.renderer || !this.simWorld || !this.cam) return;
    const s = this.st;
    const pRoot = this.planeObj.root;

    const targetFov = 58 + (s.boostTimer > 0 ? 7.0 : 0) + Math.min(5, s.speed / 15);
    if (Math.abs(this.cam.fov - targetFov) > 0.05) {
      this.cam.fov += (targetFov - this.cam.fov) * 0.12;
      this.cam.updateProjectionMatrix();
    }

    if (!this._camFwd) {
      this._camFwd = new THREE.Vector3();
      this._camRight = new THREE.Vector3();
      this._camPos = new THREE.Vector3();
      this._camLook = new THREE.Vector3();
    }
    const fwd = this._camFwd.set(0, 0, -1).applyEuler(pRoot.rotation);
    const right = this._camRight.set(1, 0, 0).applyEuler(pRoot.rotation);
    const shakeX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake : 0;
    const shakeY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake : 0;

    // 固定单一最佳尾随试飞视角（零每帧临时 Vector3 分配，消除 GC 微卡顿）
    const gearPeek = this.gearCamTimer > 0 ? Math.sin(Math.min(1, this.gearCamTimer / 1.45) * Math.PI) : 0;
    const camBack = 12.2 - gearPeek * 1.4;
    const camLift = 3.05 - gearPeek * 2.15;
    const camSide = gearPeek * 2.15;
    const camPos = this._camPos.copy(pRoot.position)
      .addScaledVector(fwd, -camBack)
      .addScaledVector(right, camSide);
    camPos.x += shakeX;
    camPos.y = Math.max(1.35, camPos.y + camLift + shakeY);
    this.cam.position.copy(camPos);
    const camLook = this._camLook.copy(pRoot.position)
      .addScaledVector(fwd, 18 - gearPeek * 12);
    camLook.y += -0.45 - gearPeek * 0.35;
    this.cam.lookAt(camLook);

    this.renderer.render(this.simWorld.scene, this.cam);
  }

  _roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r || 0, w * 0.5, h * 0.5);
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  // 通用 HD-2D 青石深海玻璃面板绘制（复刻游戏大厅 .nk-glass-panel 视觉质感）
  _drawGlassPanel(ctx, x, y, w, h, borderCol = 'rgba(162, 216, 236, 0.44)', r = 4, isDanger = false) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    if (isDanger) {
      g.addColorStop(0, 'rgba(92, 26, 32, 0.92)');
      g.addColorStop(1, 'rgba(46, 14, 18, 0.96)');
    } else {
      g.addColorStop(0, 'rgba(19, 45, 59, 0.88)');
      g.addColorStop(1, 'rgba(10, 25, 36, 0.93)');
    }
    ctx.fillStyle = g;
    this._roundRectPath(ctx, x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1;
    this._roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r); ctx.stroke();
    // 顶部极细冰青反光丝线
    ctx.fillStyle = isDanger ? 'rgba(255, 180, 180, 0.14)' : 'rgba(210, 242, 255, 0.10)';
    ctx.fillRect(x + 2, y + 1, w - 4, 1);
  }

  _renderGameHud() {
    const cv = this.hudCanvas;
    const ctx = this.hudCtx;
    if (!cv || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { w: W, h: H } = this._getLogicalViewport();
    const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const s = this.st;
    const kmh = Math.round(s.speed * 3.6);
    const agl = Math.max(0, Math.round(s.y - 1.04));
    const now = performance.now() * 0.001;
    const isCompactH = this.isTouchMode || H < 520;
    const coach = this._coachState || this._computeCoachGuidance();
    const smoothPct = Math.round(s.smoothness);

    // 1) 轻柔速度线 & 边沿评价微闪
    if (this.speedLineAlpha > 0.02) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.48);
      ctx.strokeStyle = `rgba(220, 246, 255, ${this.speedLineAlpha * 0.28})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 + (now * 3.2);
        const r1 = Math.min(W, H) * (0.36 + (i % 3) * 0.05);
        const r2 = Math.max(W, H) * 0.72;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.strokeStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha * 0.72;
      ctx.lineWidth = 9;
      ctx.strokeRect(0, 0, W, H);
      ctx.restore();
    }

    // 2) 左上角：唯一一体式航空仪表盘（圆形 0~300 km/h 空速表 + 高度/升降率 + 双发油门 + 平稳度水平仪 + 得分/航门，绝不分框）
    const instX = isCompactH ? 10 : 14;
    const instY = isCompactH ? 8 : 12;
    const instW = isCompactH ? 216 : 274;
    const instH = isCompactH ? 56 : 76;
    this._drawUnifiedInstrumentPanel(ctx, instX, instY, instW, instH, kmh, agl, s, isCompactH, FONT);

    // 2.5) 仪表盘正下方：赛车风格透明无边框大路线图，完整占满左侧剩余区域（桌面直达底边，手机贴合摇杆上方零重叠）
    if (!isCompactH || W >= 480) {
      const mapTop = instY + instH + (isCompactH ? 6 : 12);
      let mapBottom = H - 24;
      if (this.isTouchMode && this._touchEls?.joyZone) {
        const joyRect = this._getElementLogicalRect(this._touchEls.joyZone);
        if (joyRect) {
          mapBottom = Math.min(mapBottom, joyRect.cy - joyRect.h * 0.5 - 8);
        } else {
          mapBottom = H - 175;
        }
      }
      const mapH = Math.max(88, mapBottom - mapTop);
      const mapW = isCompactH ? 168 : Math.min(Math.max(instW, Math.round(W * 0.22)), 280);
      this._drawPatternRadar(ctx, instX, mapTop, mapW, mapH, s, now, FONT);
    }

    // 3) 屏幕中央细线航空水平仪准星
    if (!s.onGround && s.phase !== 'failed' && s.phase !== 'landed') {
      const cx = W * 0.5, cy = H * 0.45;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-s.roll);
      ctx.strokeStyle = smoothPct < 60 ? 'rgba(239, 100, 100, 0.85)' : 'rgba(132, 228, 255, 0.62)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-11, 0); ctx.lineTo(-7, 4.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(28, 0);  ctx.lineTo(11, 0);  ctx.lineTo(7, 4.5);  ctx.stroke();
      ctx.fillStyle = '#ffd458';
      ctx.beginPath(); ctx.arc(0, 0, 2.0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 4) 3D 领航门 / 跑道目标锁定菱标
    if (this.simWorld && this.cam && s.phase !== 'landed' && s.phase !== 'failed') {
      let tx = 0, ty = 22, tz = 180, label = '跑道 36 着陆点';
      const nextRm = this.simWorld.ringMeshes[s.nextRingIdx];
      if (s.phase !== 'approach' && nextRm && !nextRm.cleared) {
        tx = nextRm.data.x; ty = nextRm.data.y; tz = nextRm.data.z;
        label = nextRm.data.label;
      }
      if (!s.onGround) {
        const proj = new THREE.Vector3(tx, ty, tz).project(this.cam);
        const distM = Math.round(Math.hypot(s.x - tx, s.y - ty, s.z - tz));
        let sx = (proj.x * 0.5 + 0.5) * W;
        let sy = (-proj.y * 0.5 + 0.5) * H;
        if (proj.z > 1) { sx = W - sx; sy = H - (isCompactH ? 96 : 75); }
        sx = THREE.MathUtils.clamp(sx, 60, W - 60);
        sy = THREE.MathUtils.clamp(sy, isCompactH ? 58 : 70, H - 86);

        const tagCol = s.phase === 'approach' ? '#7ef0a8' : '#ffd458';
        ctx.save();
        ctx.translate(sx, sy);
        ctx.strokeStyle = tagCol;
        ctx.lineWidth = 1.8;
        ctx.rotate(Math.PI * 0.25);
        ctx.strokeRect(-7.5, -7.5, 15, 15);
        ctx.rotate(-Math.PI * 0.25);
        const _tr = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
        const txt = `${_tr(label)} · ${distM}m`;
        ctx.font = `700 10.5px ${FONT}`;
        const tw = ctx.measureText(txt).width + 14;
        ctx.fillStyle = 'rgba(10, 24, 34, 0.72)';
        ctx.strokeStyle = 'rgba(162, 216, 236, 0.44)';
        ctx.lineWidth = 1;
        this._roundRectPath(ctx, -tw * 0.5, -29, tw, 17, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#eaf6fc';
        ctx.textAlign = 'center';
        ctx.fillText(txt, 0, -17);
        ctx.restore();
      }
    }

    // 无框清晰描边文字绘制辅助（拒绝任何文字外框，天空云层上依然锐利易读）
    const _trSky = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
    const drawCrispSkyText = (rawTxt, tx, ty, fillCol, fontSpec, strokeW = 3.6, maxW = W - 80) => {
      const txt = _trSky(rawTxt);
      ctx.font = fontSpec;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeStyle = 'rgba(5, 14, 24, 0.84)';
      ctx.lineWidth = strokeW;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 6;
      ctx.strokeText(txt, tx, ty, maxW);
      ctx.shadowBlur = 0;
      ctx.fillStyle = fillCol;
      ctx.fillText(txt, tx, ty, maxW);
    };

    // 5) 屏幕正中略向下（严格位于左上仪表盘下方，绝对水平居中整个屏幕 W*0.5，无文字外框，与左右控件零重叠）
    const screenCx = W * 0.5;
    let promptCursorY = instY + instH + (isCompactH ? 14 : 16);
    const maxPromptW = isCompactH ? Math.min(W - 330, 480) : Math.min(W - 580, 680);
    if (coach && s.phase !== 'landed' && s.phase !== 'failed') {
      const mainFontSize = isCompactH ? 13 : 16;
      const subFontSize = isCompactH ? 10.5 : 12.5;
      const mainCol = coach.warn ? '#ff9c9c' : (coach.highlightKeys.length ? '#fff0a8' : '#f2fbff');

      ctx.save();
      drawCrispSkyText(
        coach.singleLine || '',
        screenCx,
        promptCursorY,
        mainCol,
        `900 ${mainFontSize}px ${FONT}`,
        isCompactH ? 3.4 : 4.2,
        maxPromptW
      );
      promptCursorY += isCompactH ? 17 : 22;

      if (coach.subLine) {
        drawCrispSkyText(
          coach.subLine,
          screenCx,
          promptCursorY,
          coach.warn ? '#ffd0d0' : '#cbeeff',
          `700 ${subFontSize}px ${FONT}`,
          isCompactH ? 2.8 : 3.4,
          maxPromptW
        );
        promptCursorY += isCompactH ? 16 : 20;
      }
      ctx.restore();
    }

    // 5.5) 阶段里程碑提示（居中无框；出现紧急警报时自动让位给红警）
    if (this.statusBanner && !s.activeDanger && s.phase !== 'failed' && s.phase !== 'landed') {
      const sb = this.statusBanner;
      const fadeIn = Math.min(1, sb.age / 0.22);
      const fadeOut = Math.min(1, (sb.maxAge - sb.age) / 0.42);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      const fullTxt = sb.sub ? `${sb.text} · ${sb.sub}` : sb.text;
      ctx.save();
      ctx.globalAlpha = alpha;
      drawCrispSkyText(
        fullTxt,
        screenCx,
        promptCursorY + 2,
        sb.color || '#8ef2b8',
        `800 ${isCompactH ? 11.5 : 13.5}px ${FONT}`,
        3.2,
        maxPromptW
      );
      ctx.restore();
      promptCursorY += isCompactH ? 17 : 21;
    }

    // 5.6) 做错了 / 紧急危险报警提示（无框醒目呼吸珊瑚红，与主引导不重复堆叠）
    const redundantGearWarn = coach?.warn && s.activeDanger && s.activeDanger.includes('起落架') && (coach.singleLine || '').includes('起落架');
    if (s.activeDanger && !redundantGearWarn && s.phase !== 'failed' && s.phase !== 'landed') {
      const blink = 0.72 + Math.abs(Math.sin(now * 9.5)) * 0.28;
      ctx.save();
      ctx.globalAlpha = blink;
      drawCrispSkyText(
        `▲ ${s.activeDanger}`,
        screenCx,
        promptCursorY + 3,
        '#ff6e6e',
        `900 ${isCompactH ? 12.5 : 15}px ${FONT}`,
        4.0,
        maxPromptW
      );
      ctx.restore();
      promptCursorY += isCompactH ? 18 : 22;
    }

    // 6) 按键外围精准缩圈 QTE + 控件交互指向箭标（明确告诉玩家点/推哪一个键）
    let qteTargetEl = null;
    if (s.activeQte) {
      qteTargetEl = this._drawButtonAnchoredQte(ctx, W, H, now, isCompactH);
    }
    if (coach && coach.highlightKeys?.length && coach.pointerLabel && s.phase !== 'landed' && s.phase !== 'failed') {
      this._drawCoachTargetPointer(ctx, W, H, now, isCompactH, coach, qteTargetEl);
    }

    // 7) 4 档即时奖励 / 扣分评价（无厚重黑框，留足顶部间距避免上飘遮挡引导文字）
    const popBaseX = W * 0.5;
    const popBaseY = Math.max(promptCursorY + (isCompactH ? 38 : 48), H * (isCompactH ? 0.42 : 0.30));
    this.popups.forEach((pp, idx) => {
      const alpha = Math.min(1, (1 - pp.age / pp.maxAge) * 1.5);
      const isBad = pp.badge === '糟糕' || pp.badge === '失败' || pp.badge === '警告';
      ctx.save();
      const stackGap = idx * (isCompactH ? 34 : 42);
      ctx.translate(popBaseX, popBaseY + stackGap - pp.yOff * 0.65);
      const sc = pp.scale * (isCompactH ? 0.88 : 1.04);
      ctx.scale(sc, sc);
      ctx.globalAlpha = alpha;

      const prefix = isBad ? '✕ ' : (pp.badge ? `${pp.badge} · ` : '✓ ');
      const mainLine = `${prefix}${pp.text || ''}${pp.deltaText ? `  ${pp.deltaText}` : ''}`;
      drawCrispSkyText(mainLine, 0, 0, pp.color || '#ffd458', `900 ${isCompactH ? 14 : 17}px ${FONT}`, 4.2, maxPromptW);
      if (pp.subText) {
        drawCrispSkyText(pp.subText, 0, isCompactH ? 16 : 20, isBad ? '#ffd4d4' : '#e6f6ff', `700 ${isCompactH ? 10.5 : 12}px ${FONT}`, 3.0, maxPromptW);
      }
      ctx.restore();
    });

    ctx.restore();
  }

  // 一体式航空驾驶舱仪表盘（左：0~300 km/h 经典指针空速表 | 中：高度/升降率+双发油门 | 右：得分/航门+客舱水平仪平稳度）
  _drawUnifiedInstrumentPanel(ctx, x, y, w, h, kmh, agl, s, isCompactH, FONT) {
    const smoothPct = Math.round(s.smoothness);
    const smoothCol = smoothPct >= 85 ? '#52e088' : (smoothPct >= 60 ? '#ffd458' : '#ef6464');
    const thrPct = Math.round(s.throttle * 100);

    ctx.save();
    this._drawGlassPanel(
      ctx, x, y, w, h,
      smoothPct < 60 ? 'rgba(242, 134, 134, 0.68)' : 'rgba(162, 216, 236, 0.44)',
      4,
      false
    );

    // 仪表盘四角极细航空铭牌铆钉点
    ctx.fillStyle = 'rgba(176, 224, 244, 0.30)';
    for (const [rx, ry] of [[x + 4, y + 4], [x + w - 4, y + 4], [x + 4, y + h - 4], [x + w - 4, y + h - 4]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 1.1, 0, Math.PI * 2); ctx.fill();
    }

    // === 1) 左侧：圆形 0~300 km/h 机械指针空速表 (ASI) ===
    const dialR = isCompactH ? 21.5 : 29.5;
    const dcx = x + (isCompactH ? 28 : 38);
    const dcy = y + h * 0.5;
    const startA = THREE.MathUtils.degToRad(138);
    const sweepA = THREE.MathUtils.degToRad(264); // 138° -> 402° (0..300 km/h)
    const angAt = (v) => startA + THREE.MathUtils.clamp(v / 300, 0, 1) * sweepA;

    ctx.fillStyle = 'rgba(5, 14, 21, 0.90)';
    ctx.beginPath(); ctx.arc(dcx, dcy, dialR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(162, 216, 236, 0.36)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 彩色航空空速弧带（0-115 白弧 / 115-265 绿巡航弧 / 265-292 黄警弧 / 292-300 红线极限 300 km/h）
    const arcR = dialR - (isCompactH ? 3.2 : 4.2);
    const drawArcSeg = (v0, v1, col, lw) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(dcx, dcy, arcR, angAt(v0), angAt(v1));
      ctx.stroke();
    };
    const aw = isCompactH ? 2.2 : 2.8;
    drawArcSeg(0, 115, 'rgba(210, 234, 246, 0.45)', aw);
    drawArcSeg(115, 265, 'rgba(82, 224, 136, 0.80)', aw);
    drawArcSeg(265, 292, 'rgba(255, 212, 88, 0.85)', aw);
    drawArcSeg(292, 300, 'rgba(255, 102, 102, 0.96)', aw + 0.8);

    // 刻度线（0, 100, 115 Vr, 200, 300）
    for (const v of [0, 50, 100, 150, 200, 250, 300]) {
      const a = angAt(v);
      const major = v % 100 === 0;
      const rIn = arcR - (major ? (isCompactH ? 4.2 : 5.5) : 2.6);
      ctx.strokeStyle = v === 300 ? '#ff7b7b' : (major ? 'rgba(224,244,255,0.75)' : 'rgba(154,204,226,0.40)');
      ctx.lineWidth = major ? 1.2 : 0.8;
      ctx.beginPath();
      ctx.moveTo(dcx + Math.cos(a) * rIn, dcy + Math.sin(a) * rIn);
      ctx.lineTo(dcx + Math.cos(a) * (arcR + 0.5), dcy + Math.sin(a) * (arcR + 0.5));
      ctx.stroke();
    }
    // Vr 115 起飞抬轮白标
    {
      const avr = angAt(115);
      ctx.strokeStyle = '#ffd458';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dcx + Math.cos(avr) * (arcR - 4.5), dcy + Math.sin(avr) * (arcR - 4.5));
      ctx.lineTo(dcx + Math.cos(avr) * (arcR + 1.5), dcy + Math.sin(avr) * (arcR + 1.5));
      ctx.stroke();
    }

    // 旋转指针
    const needleA = angAt(kmh);
    const needleCol = kmh > 292 ? '#ff7b7b' : (kmh >= 115 ? '#7ef0a8' : '#ffd458');
    ctx.strokeStyle = needleCol;
    ctx.lineWidth = isCompactH ? 1.6 : 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dcx - Math.cos(needleA) * 3.5, dcy - Math.sin(needleA) * 3.5);
    ctx.lineTo(dcx + Math.cos(needleA) * (arcR - 3.5), dcy + Math.sin(needleA) * (arcR - 3.5));
    ctx.stroke();
    ctx.fillStyle = '#eaf6fc';
    ctx.beginPath(); ctx.arc(dcx, dcy, isCompactH ? 2.0 : 2.6, 0, Math.PI * 2); ctx.fill();

    // 指针盘下方嵌入数字空速
    ctx.fillStyle = needleCol;
    ctx.font = `900 ${isCompactH ? 10.5 : 13}px Consolas, ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(kmh), dcx, dcy + (isCompactH ? 12 : 16));
    ctx.fillStyle = '#7ca8bc';
    ctx.font = `700 ${isCompactH ? 7 : 8}px ${FONT}`;
    ctx.fillText('km/h', dcx, dcy + (isCompactH ? 18.5 : 24));

    // 分隔线 1
    const div1X = x + (isCompactH ? 56 : 75);
    ctx.fillStyle = 'rgba(162, 216, 236, 0.20)';
    ctx.fillRect(div1X, y + 7, 1, h - 14);

    // === 2) 中间区：高度 ALT + 升降率 V/S + 双发油门 THR ===
    const _trHud = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
    const midX = div1X + (isCompactH ? 6 : 9);
    const midW = isCompactH ? 68 : 88;
    ctx.fillStyle = '#8cb8cc';
    ctx.font = `700 ${isCompactH ? 8.5 : 9.5}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(_trHud('高度'), midX, y + (isCompactH ? 14 : 18));

    const vsArrow = s.vSpeed > 0.4 ? '▲' : (s.vSpeed < -0.4 ? '▼' : '·');
    ctx.fillStyle = s.vSpeed < -4.8 ? '#ff7b7b' : '#8cb8cc';
    ctx.font = `700 ${isCompactH ? 8.5 : 9.5}px Consolas, ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${vsArrow}${Math.abs(s.vSpeed).toFixed(1)}`, midX + midW, y + (isCompactH ? 14 : 18));

    ctx.fillStyle = '#84e4ff';
    ctx.font = `900 ${isCompactH ? 14 : 18}px Consolas, ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${agl}`, midX, y + (isCompactH ? 29.5 : 39));
    const aglW = ctx.measureText(String(agl)).width;
    ctx.fillStyle = '#7ca8bc';
    ctx.font = `700 ${isCompactH ? 8.5 : 10}px ${FONT}`;
    ctx.fillText('m', midX + aglW + 2, y + (isCompactH ? 29 : 38.5));

    // 下半行：双发油门条
    const thrY = y + (isCompactH ? 42 : 57);
    ctx.fillStyle = '#8cb8cc';
    ctx.font = `700 ${isCompactH ? 8 : 9}px ${FONT}`;
    ctx.fillText(_trHud('油门'), midX, thrY);
    ctx.fillStyle = thrPct >= 88 ? '#ffd458' : '#eaf6fc';
    ctx.font = `800 ${isCompactH ? 8.5 : 10}px Consolas, ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${thrPct}%`, midX + midW, thrY);

    const tbY = thrY + (isCompactH ? 3.5 : 5);
    ctx.fillStyle = 'rgba(6, 15, 22, 0.80)';
    ctx.fillRect(midX, tbY, midW, isCompactH ? 4 : 5);
    if (thrPct > 0) {
      const tg = ctx.createLinearGradient(midX, 0, midX + midW, 0);
      tg.addColorStop(0, '#3ab4dc');
      tg.addColorStop(0.65, '#52e088');
      tg.addColorStop(1, '#ffd458');
      ctx.fillStyle = tg;
      ctx.fillRect(midX, tbY, midW * (thrPct / 100), isCompactH ? 4 : 5);
    }

    // 分隔线 2
    const div2X = midX + midW + (isCompactH ? 6 : 8);
    ctx.fillStyle = 'rgba(162, 216, 236, 0.20)';
    ctx.fillRect(div2X, y + 7, 1, h - 14);

    // === 3) 右侧区：得分 / 航门进度 + 客舱平稳度微型地平仪 ===
    const rtX = div2X + (isCompactH ? 6 : 8);
    const rtW = x + w - rtX - (isCompactH ? 6 : 9);

    ctx.fillStyle = '#8cb8cc';
    ctx.font = `700 ${isCompactH ? 8 : 9}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(_trHud('得分'), rtX, y + (isCompactH ? 13.5 : 17.5));
    ctx.fillStyle = s.combo >= 2 ? '#ffd458' : '#8cb8cc';
    ctx.font = `800 ${isCompactH ? 8 : 9}px Consolas, ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(_trHud(s.combo >= 2 ? `${s.combo}连` : `${s.ringsCleared}/${this._getWaypoints().length}门`), rtX + rtW, y + (isCompactH ? 13.5 : 17.5));

    ctx.fillStyle = '#ffe48a';
    ctx.font = `900 ${isCompactH ? 13 : 16}px Consolas, ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(s.score).padStart(5, '0'), rtX, y + (isCompactH ? 28 : 36));

    // 下半行：微型航空姿态地平仪 + 客机平稳度
    const hzY = y + (isCompactH ? 35 : 46);
    const hzW = isCompactH ? 26 : 34;
    const hzH = isCompactH ? 14 : 18;
    ctx.save();
    this._roundRectPath(ctx, rtX, hzY, hzW, hzH, 2); ctx.clip();
    ctx.translate(rtX + hzW * 0.5, hzY + hzH * 0.5);
    ctx.rotate(-s.roll);
    ctx.fillStyle = '#1b5d7a';
    ctx.fillRect(-hzW, -hzH, hzW * 2, hzH);
    ctx.fillStyle = '#24343c';
    ctx.fillRect(-hzW, 0, hzW * 2, hzH);
    ctx.strokeStyle = '#eaf6fc';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-hzW, 0); ctx.lineTo(hzW, 0); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = smoothPct < 60 ? '#ff7b7b' : 'rgba(162, 216, 236, 0.45)';
    ctx.lineWidth = 1;
    this._roundRectPath(ctx, rtX + 0.5, hzY + 0.5, hzW - 1, hzH - 1, 2); ctx.stroke();
    // 固定机身水平线标
    ctx.strokeStyle = '#ffd458';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rtX + 4, hzY + hzH * 0.5);
    ctx.lineTo(rtX + hzW - 4, hzY + hzH * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#8cb8cc';
    ctx.font = `700 ${isCompactH ? 7.5 : 8.5}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('平稳', rtX + rtW, hzY + (isCompactH ? 6.5 : 8));
    ctx.fillStyle = smoothCol;
    ctx.font = `900 ${isCompactH ? 9.5 : 11}px Consolas, ${FONT}`;
    ctx.fillText(`${smoothPct}%`, rtX + rtW, hzY + (isCompactH ? 14.5 : 18));

    ctx.restore();
  }

  // 根据当前单步引导定位目标交互控件，绘制清晰脉冲框 + 跳动指引箭头，零迷茫
  _getCoachTargetInfo(coachKey) {
    if (!coachKey) return null;
    if (this.isTouchMode && this._touchEls) {
      if (coachKey === 'thr_up' || coachKey === 'thr_dn') return { el: this._touchEls.thrQuad, side: 'left', shape: 'rect' };
      if (coachKey === 'pull') return { el: this._touchEls.mainBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'gear') return { el: this._touchEls.gearBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'flap') return { el: this._touchEls.flapBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'brake') return { el: this._touchEls.brakeBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'left' || coachKey === 'right') return { el: this._touchEls.joyZone, side: 'right', shape: 'circle' };
      return null;
    }
    if (this._pcEls) {
      if (coachKey === 'thr_up' || coachKey === 'thr_dn') return { el: this._pcEls.thrBay, side: 'top', shape: 'rect' };
      if (coachKey === 'pull') return { el: this._pcEls.spaceBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'gear') return { el: this._pcEls.gearBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'flap') return { el: this._pcEls.flapBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'brake') return { el: this._pcEls.brakeBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'left') return { el: this._pcEls.leftBtn, side: 'top', shape: 'rect' };
      if (coachKey === 'right') return { el: this._pcEls.rightBtn, side: 'top', shape: 'rect' };
    }
    return null;
  }

  _drawCoachTargetPointer(ctx, W, H, now, isCompactH, coach, qteTargetEl) {
    const info = this._getCoachTargetInfo(coach.highlightKeys[0]);
    if (!info?.el || info.el === qteTargetEl) return;
    const box = this._getElementLogicalRect(info.el);
    if (!box) return;

    const FONT = '"Microsoft YaHei", "PingFang SC", sans-serif';
    const pulse = 0.5 + 0.5 * Math.sin(now * 5.8);
    const bounce = Math.sin(now * 6.4) * 4.5;

    ctx.save();
    // 1) 控件外围轻盈呼吸光环（直接框出目标按键/油门推杆）
    ctx.strokeStyle = `rgba(255, 224, 118, ${(0.58 + pulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    const pad = 3 + pulse * 3.5;
    if (info.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(box.cx, box.cy, Math.max(box.w, box.h) * 0.5 + pad, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      this._roundRectPath(ctx, box.cx - box.w * 0.5 - pad, box.cy - box.h * 0.5 - pad, box.w + pad * 2, box.h + pad * 2, 5);
      ctx.stroke();
    }

    // 2) 紧凑指向标牌 + 跳动三角形尖嘴，紧贴目标控件，一眼看懂「按哪儿」
    const txt = coach.pointerLabel;
    ctx.font = `800 ${isCompactH ? 10 : 11}px ${FONT}`;
    const pillW = Math.min(148, ctx.measureText(txt).width + 16);
    const pillH = isCompactH ? 20 : 22;

    if (info.side === 'left') {
      const tipX = box.cx - box.w * 0.5 - 8 - bounce;
      const tipY = box.cy;
      const px = THREE.MathUtils.clamp(tipX - pillW - 7, 10, W - pillW - 10);
      const py = THREE.MathUtils.clamp(tipY - pillH * 0.5, 42, H - pillH - 12);

      this._drawGlassPanel(ctx, px, py, pillW, pillH, '#ffd458', 3, false);
      // 指向右侧的金色尖角
      ctx.fillStyle = '#ffd458';
      ctx.beginPath();
      ctx.moveTo(px + pillW + 7, tipY);
      ctx.lineTo(px + pillW + 1, tipY - 5);
      ctx.lineTo(px + pillW + 1, tipY + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff5c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, px + pillW * 0.5, py + pillH * 0.5 + 0.5, pillW - 10);
    } else if (info.side === 'right') {
      const tipX = box.cx + box.w * 0.5 + 8 + bounce;
      const tipY = box.cy;
      const px = THREE.MathUtils.clamp(tipX + 7, 10, W - pillW - 10);
      const py = THREE.MathUtils.clamp(tipY - pillH * 0.5, 42, H - pillH - 12);

      this._drawGlassPanel(ctx, px, py, pillW, pillH, '#ffd458', 3, false);
      // 指向左侧摇杆的金色尖角
      ctx.fillStyle = '#ffd458';
      ctx.beginPath();
      ctx.moveTo(px - 7, tipY);
      ctx.lineTo(px - 1, tipY - 5);
      ctx.lineTo(px - 1, tipY + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff5c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, px + pillW * 0.5, py + pillH * 0.5 + 0.5, pillW - 10);
    } else {
      const tipX = box.cx;
      const tipY = box.cy - box.h * 0.5 - 8 - bounce;
      const px = THREE.MathUtils.clamp(tipX - pillW * 0.5, 10, W - pillW - 10);
      const py = THREE.MathUtils.clamp(tipY - pillH - 7, 42, H - pillH - 12);

      this._drawGlassPanel(ctx, px, py, pillW, pillH, '#ffd458', 3, false);
      // 指向下方的金色尖角
      ctx.fillStyle = '#ffd458';
      ctx.beginPath();
      ctx.moveTo(tipX, py + pillH + 7);
      ctx.lineTo(tipX - 5, py + pillH + 1);
      ctx.lineTo(tipX + 5, py + pillH + 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff5c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, px + pillW * 0.5, py + pillH * 0.5 + 0.5, pillW - 10);
    }
    ctx.restore();
  }

  _getQteTargetInfo(q) {
    if (!q) return null;
    const codes = q.keyCodes || [];
    if (this.isTouchMode && this._touchEls) {
      if (codes.includes('KeyF')) return { el: this._touchEls.flapBtn, shape: 'rect', hint: '点「襟翼」' };
      if (codes.includes('KeyG')) return { el: this._touchEls.gearBtn, shape: 'rect', hint: q.id === 'climb_gear' ? '点「收起落架」' : '点「放起落架」' };
      if (codes.includes('KeyB')) return { el: this._touchEls.brakeBtn, shape: 'rect', hint: '按住「刹车」' };
      if (codes.includes('KeyA')) return { el: this._touchEls.joyZone, shape: 'circle', hint: '操纵杆向左倾' };
      if (codes.includes('KeyD')) return { el: this._touchEls.joyZone, shape: 'circle', hint: '操纵杆向右倾' };
      return { el: this._touchEls.mainBtn, shape: 'rect', hint: q.id === 'flare_touchdown' ? '按「着陆拉平」' : '按「拉杆抬轮」' };
    }
    if (this._pcEls) {
      if (codes.includes('KeyF')) return { el: this._pcEls.flapBtn, shape: 'rect', hint: '按 [F]' };
      if (codes.includes('KeyG')) return { el: this._pcEls.gearBtn, shape: 'rect', hint: '按 [G]' };
      if (codes.includes('KeyB')) return { el: this._pcEls.brakeBtn, shape: 'rect', hint: '按住 [B]' };
      if (codes.includes('KeyA')) return { el: this._pcEls.leftBtn, shape: 'rect', hint: '按 [A]' };
      if (codes.includes('KeyD')) return { el: this._pcEls.rightBtn, shape: 'rect', hint: '按 [D]' };
      return { el: this._pcEls.spaceBtn, shape: 'rect', hint: '按 [SPACE]' };
    }
    return null;
  }

  _getElementLogicalRect(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return null;
    if (!this._portraitRotated) {
      return { cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.5, w: r.width, h: r.height };
    }
    const vw = window.innerWidth || 390;
    const pcx = r.left + r.width * 0.5;
    const pcy = r.top + r.height * 0.5;
    return { cx: pcy, cy: vw - pcx, w: r.height, h: r.width };
  }

  _drawButtonAnchoredQte(ctx, W, H, now, isCompactH) {
    const q = this.st.activeQte;
    if (!q) return null;
    const info = this._getQteTargetInfo(q);
    if (!info?.el) return null;
    const box = this._getElementLogicalRect(info.el);
    if (!box) return null;

    const prog = THREE.MathUtils.clamp(q.timer / q.duration, 0, 1);
    const inSweet = prog >= q.sweetMin && prog <= q.sweetMax;
    const ringCol = inSweet ? '#7ef0a8' : '#ffd458';
    const outerCol = inSweet ? '#eaf6fc' : '#84e4ff';
    const FONT = '"Microsoft YaHei", "PingFang SC", sans-serif';

    ctx.save();
    if (info.shape === 'circle') {
      const baseR = Math.max(box.w, box.h) * 0.5 + 3;
      const maxPad = isCompactH ? 34 : 46;
      const shrinkR = baseR + (1 - prog) * maxPad;

      ctx.strokeStyle = inSweet ? 'rgba(126, 240, 168, 0.94)' : 'rgba(255, 212, 88, 0.80)';
      ctx.lineWidth = inSweet ? 4.0 : 2.8;
      ctx.beginPath(); ctx.arc(box.cx, box.cy, baseR, 0, Math.PI * 2); ctx.stroke();

      ctx.strokeStyle = outerCol;
      ctx.lineWidth = inSweet ? 2.8 : 2.2;
      ctx.beginPath(); ctx.arc(box.cx, box.cy, shrinkR, 0, Math.PI * 2); ctx.stroke();
    } else {
      const basePad = 2.5;
      const maxExpand = isCompactH ? 10 : 12;
      const curPad = basePad + (1 - prog) * maxExpand;
      const bw = box.w, bh = box.h;

      ctx.strokeStyle = inSweet ? 'rgba(126, 240, 168, 0.96)' : 'rgba(255, 212, 88, 0.84)';
      ctx.lineWidth = inSweet ? 2.8 : 2.0;
      this._roundRectPath(ctx, box.cx - bw * 0.5 - basePad, box.cy - bh * 0.5 - basePad, bw + basePad * 2, bh + basePad * 2, 4);
      ctx.stroke();

      const ew = bw + curPad * 2;
      const eh = bh + curPad * 2;
      ctx.strokeStyle = outerCol;
      ctx.lineWidth = inSweet ? 2.2 : 1.7;
      this._roundRectPath(ctx, box.cx - ew * 0.5, box.cy - eh * 0.5, ew, eh, 5);
      ctx.stroke();
    }

    const tipText = `${q.title} · ${info.hint}`;
    ctx.font = `800 ${isCompactH ? 10 : 11}px ${FONT}`;
    const pillW = Math.min(W - 24, ctx.measureText(tipText).width + 18);
    const pillH = isCompactH ? 21 : 23;
    let anchorTop = box.cy - box.h * 0.5 - (isCompactH ? 34 : 38);
    if (!this.isTouchMode) {
      const dock = this.overlay?.querySelector('#bj1-pc-dock');
      const dockRect = dock ? this._getElementLogicalRect(dock) : null;
      if (dockRect) anchorTop = Math.min(anchorTop, dockRect.cy - dockRect.h * 0.5 - pillH - 12);
    }
    let maxRightX = W - 12;
    if (this.isTouchMode && this._touchEls?.thrQuad && info.el !== this._touchEls.thrQuad) {
      const thrRect = this._getElementLogicalRect(this._touchEls.thrQuad);
      if (thrRect && anchorTop + pillH > thrRect.cy - thrRect.h * 0.5 - 6) {
        maxRightX = Math.min(maxRightX, thrRect.cx - thrRect.w * 0.5 - 10);
      }
    }
    const px = THREE.MathUtils.clamp(box.cx - pillW * 0.5, 10, Math.max(10, maxRightX - pillW));
    const py = THREE.MathUtils.clamp(anchorTop, 42, H - pillH - 12);

    this._drawGlassPanel(ctx, px, py, pillW, pillH, ringCol, 3, false);
    ctx.fillStyle = ringCol;
    ctx.fillRect(px + 1, py + 1, 2.5, pillH - 2);
    ctx.fillStyle = inSweet ? '#8ef7bd' : '#ffe48a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tipText, px + pillW * 0.5 + 1, py + pillH * 0.5 + 0.5, pillW - 12);
    ctx.restore();
    return info.el;
  }

  // 赛车游戏式「全左栏透明大航线规划图」（无底框、无边框，自适应当前所选航线边界并完整占满左侧剩余区域）
  _drawPatternRadar(ctx, rx, ry, width, height, s, now = 0, FONT = '"Microsoft YaHei", sans-serif') {
    const route = this._getRoute();
    const wps = route.waypoints;
    ctx.save();

    // 实时按所选航线 + 36 号跑道计算等比包围盒，零拉伸且最大化占满剩余空间
    let minX = -160, maxX = 160, minZ = -1840, maxZ = 310;
    for (const wp of wps) {
      if (wp.x < minX) minX = wp.x;
      if (wp.x > maxX) maxX = wp.x;
      if (wp.z < minZ) minZ = wp.z;
      if (wp.z > maxZ) maxZ = wp.z;
    }
    const padWorld = 150;
    minX -= padWorld; maxX += padWorld;
    minZ -= padWorld; maxZ += padWorld;
    const spanX = Math.max(400, maxX - minX);
    const spanZ = Math.max(400, maxZ - minZ);

    const padPx = height < 200 ? 6 : 10;
    const titleH = 14;
    const innerW = Math.max(40, width - padPx * 2);
    const innerH = Math.max(40, height - padPx * 2 - titleH);
    const scale = Math.min(innerW / spanX, innerH / spanZ);
    const drawW = spanX * scale;
    const drawH = spanZ * scale;
    const ox = rx + padPx + (innerW - drawW) * 0.5;
    const oy = ry + padPx + titleH + (innerH - drawH) * 0.5;

    const mapX = (wx) => ox + (wx - minX) * scale;
    const mapY = (wz) => oy + (wz - minZ) * scale;

    // 紧贴航线顶部的极轻无框航线名微标（纯描边文字，无底框）
    const titleY = Math.max(ry, oy - titleH - 2);
    ctx.font = `800 10.5px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5, 14, 24, 0.80)';
    ctx.strokeText(route.shortName || route.name, Math.max(rx + 4, ox - 4), titleY);
    ctx.fillStyle = '#cbeeff';
    ctx.fillText(route.shortName || route.name, Math.max(rx + 4, ox - 4), titleY);

    const traceRoute = () => {
      ctx.beginPath();
      ctx.moveTo(mapX(0), mapY(205));
      for (const wp of wps) ctx.lineTo(mapX(wp.x), mapY(wp.z));
      ctx.lineTo(mapX(0), mapY(205));
    };

    // 1) 航线外轮廓深色描边（在任何蓝天/白云/红叶山景上都清晰如赛车小地图）
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(5, 14, 24, 0.68)';
    ctx.lineWidth = 5.4;
    traceRoute();
    ctx.stroke();

    // 2) 计划航线发光赛道主线
    ctx.strokeStyle = 'rgba(255, 224, 118, 0.90)';
    ctx.lineWidth = 2.4;
    traceRoute();
    ctx.stroke();

    // 3) 36 号跑道实线与跑道号标注
    const rwyX = mapX(0), rwySouthY = mapY(280), rwyNorthY = mapY(-1820);
    ctx.strokeStyle = 'rgba(5, 14, 24, 0.78)';
    ctx.lineWidth = 7.2;
    ctx.beginPath(); ctx.moveTo(rwyX, rwySouthY); ctx.lineTo(rwyX, rwyNorthY); ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 252, 255, 0.96)';
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(rwyX, rwySouthY); ctx.lineTo(rwyX, rwyNorthY); ctx.stroke();

    ctx.font = `900 9.5px Consolas, ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(5, 14, 24, 0.85)';
    ctx.strokeText('36', rwyX, rwySouthY + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('36', rwyX, rwySouthY + 3);

    // 4) 实时机头至下一目标门的细虚线引导矢量
    const px = THREE.MathUtils.clamp(mapX(s.x), rx + 6, rx + width - 6);
    const py = THREE.MathUtils.clamp(mapY(s.z), ry + 14, ry + height - 6);
    const nextWp = wps[s.nextRingIdx];
    if (nextWp && !s.onGround) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(mapX(nextWp.x), mapY(nextWp.z));
      ctx.stroke();
      ctx.restore();
    }

    // 5) 全部航点节点（已过翠绿 / 下一目标高亮脉冲金圈 + 序号 / 未过冰青）
    wps.forEach((wp, idx) => {
      const wx = mapX(wp.x), wy = mapY(wp.z);
      const cleared = this.simWorld?.ringMeshes[idx]?.cleared;
      const isNext = idx === s.nextRingIdx;
      ctx.fillStyle = 'rgba(5, 14, 24, 0.78)';
      ctx.beginPath(); ctx.arc(wx, wy, isNext ? 6.0 : 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cleared ? '#52e088' : (isNext ? '#ffd458' : (wp.kind === 'final' ? '#7ef0a8' : 'rgba(184, 232, 250, 0.86)'));
      ctx.beginPath(); ctx.arc(wx, wy, isNext ? 4.2 : 2.3, 0, Math.PI * 2); ctx.fill();
      if (isNext) {
        const pr = 7.4 + Math.sin(now * 6) * 2.0;
        ctx.strokeStyle = 'rgba(255, 212, 88, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(wx, wy, pr, 0, Math.PI * 2); ctx.stroke();
      }
    });

    // 6) 实时机身指向箭头（放大清晰易辨认）
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-s.yaw);
    ctx.fillStyle = '#5ce1ff';
    ctx.strokeStyle = '#06141e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -8.5); ctx.lineTo(-6.0, 6.2); ctx.lineTo(0, 3.0); ctx.lineTo(6.0, 6.2); ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  _showFlightReportModal(isFailed = false) {
    const ov = this.overlay;
    if (!ov) return;
    const s = this.st;
    const route = this._getRoute();
    const totalGates = route.waypoints.length;
    const card = ov.querySelector('#bj1-cert-card');
    const htitleEl = ov.querySelector('#bj1-cert-htitle');
    const badgeEl = ov.querySelector('#bj1-cert-badge');
    const gradeEl = ov.querySelector('#bj1-cert-grade');
    const rankEl = ov.querySelector('#bj1-cert-rank');
    const descEl = ov.querySelector('#bj1-cert-desc');
    const commentEl = ov.querySelector('#bj1-cert-comment');
    const statsEl = ov.querySelector('#bj1-cert-stats');
    const approachBtn = ov.querySelector('#bj1-cert-approach');

    const smoothAvg = s.smoothSampleTime > 0.5 ? Math.round(s.smoothSampleSum / s.smoothSampleTime) : Math.round(s.smoothness);
    const smoothTier = smoothAvg >= 90 ? '完美' : (smoothAvg >= 78 ? '很好' : (smoothAvg >= 62 ? '合格' : '糟糕'));
    const smoothColor = smoothAvg >= 90 ? '#ffd458' : (smoothAvg >= 78 ? '#7ef0a8' : (smoothAvg >= 62 ? '#84e4ff' : '#ff7b7b'));
    const durSec = Math.max(1, Math.round(s.flightTime));
    const durTxt = `${Math.floor(durSec / 60)}分${String(durSec % 60).padStart(2, '0')}秒`;
    const fmtSeg = (k) => (s.segmentGrades[k] ? EVAL_TIERS[s.segmentGrades[k]].label : '—');
    const gateRatio = totalGates > 0 ? s.ringsCleared / totalGates : 0;
    const navScore = Math.round(THREE.MathUtils.clamp(gateRatio * 100 + (gateRatio >= 1 ? 0 : 0), 0, 100));
    const disciplineScore = Math.round(THREE.MathUtils.clamp(100 - s.gradeCounts.bad * 18, 0, 100));
    const execGood = s.gradeCounts.perfect * 1.0 + s.gradeCounts.great * 0.78 + s.gradeCounts.good * 0.55;
    const execTotal = Math.max(1, s.gradeCounts.perfect + s.gradeCounts.great + s.gradeCounts.good + s.gradeCounts.bad);
    const challengeScore = Math.round(
      THREE.MathUtils.clamp(
        (execGood / execTotal) * 58 + Math.min(42, (s.score / (totalGates * 340)) * 42),
        10,
        100
      )
    );

    if (isFailed) {
      const fi = s.failInfo || { title: '试飞失败', reason: '飞行过程中出现严重异常。', advice: '跟随中央领航指引与操作台指针逐步操作即可顺利完成试飞。', canPracticeLanding: false };
      const failLandingScore = Math.round(THREE.MathUtils.clamp(gateRatio * 34, 8, 36));
      const failTotal100 = Math.round(
        THREE.MathUtils.clamp(
          smoothAvg * 0.25 + navScore * 0.30 + failLandingScore * 0.20 + disciplineScore * 0.15 + challengeScore * 0.10,
          12,
          58
        )
      );
      if (!s.reportSaved) {
        s.reportSaved = true;
        appendBeijing1FlightRecord({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ts: Date.now(),
          routeId: route.id,
          routeName: route.shortName,
          success: false,
          grade: '失败',
          total100: failTotal100,
          score: s.score,
          durSec,
          ringsCleared: s.ringsCleared,
          totalGates,
          smoothAvg,
          touchdownVs: null,
          centerOffset: null,
          violations: s.gradeCounts.bad,
          failTitle: fi.title,
          attrs: {
            smooth: smoothAvg,
            nav: navScore,
            landing: failLandingScore,
            discipline: disciplineScore,
            challenge: challengeScore,
          },
        }, this._storageSuffix);
      }
      card.classList.add('is-failed');
      htitleEl.textContent = `1958「北京一号」试飞复盘 · ${route.shortName}`;
      badgeEl.textContent = '试飞中止';
      gradeEl.innerHTML = makeWingSealSvg('失败', true);
      rankEl.textContent = fi.title;
      descEl.textContent = fi.reason;
      commentEl.innerHTML = `<strong style="color:#ff9c9c">教官建议：</strong>${fi.advice}`;
      approachBtn.style.display = fi.canPracticeLanding ? 'inline-flex' : 'none';
      statsEl.innerHTML = `
        <div class="bj1-sc-cell"><span>本次积分</span><b>${s.score} 分</b></div>
        <div class="bj1-sc-cell"><span>客舱平稳度</span><b style="color:${smoothColor}">${smoothAvg}% · ${smoothTier}</b></div>
        <div class="bj1-sc-cell"><span>已过领航门</span><b>${s.ringsCleared} / ${totalGates}</b></div>
        <div class="bj1-sc-cell"><span>飞行时长</span><b>${durTxt}</b></div>
        <div class="bj1-sc-cell"><span>完美 / 很好</span><b style="color:#7ef0a8">${s.gradeCounts.perfect} / ${s.gradeCounts.great}</b></div>
        <div class="bj1-sc-cell"><span>违规 / 扣分</span><b style="color:#ff7b7b">${s.gradeCounts.bad} 次</b></div>
      `;
      ov.querySelector('#bj1-cert-modal').style.display = 'flex';
      if (this.showBanner) this.showBanner(`「北京一号」${fi.title}`);
      return;
    }

    card.classList.remove('is-failed');
    approachBtn.style.display = 'none';
    const vs = s.touchdownVs;
    const off = s.centerOffset;

    const landScore = Math.round(THREE.MathUtils.clamp(100 - vs * 11 - off * 1.4, 25, 100));
    const total100 = Math.round(
      THREE.MathUtils.clamp(
        smoothAvg * 0.34 +
        gateRatio * 100 * 0.28 +
        landScore * 0.28 +
        Math.min(100, (s.score / 42)) * 0.10 -
        s.gradeCounts.bad * 3.5,
        35,
        100
      )
    );

    let grade = 'B', rankTitle = '合格试飞员 · 安全完成首飞';
    if (total100 >= 92) {
      grade = 'S';
      rankTitle = '王牌客机机长 · 传奇平稳首飞';
    } else if (total100 >= 82) {
      grade = 'A';
      rankTitle = '优秀试飞员 · 稳健流畅着陆';
    } else if (total100 < 68) {
      grade = 'C';
      rankTitle = '见习试飞员 · 平安着陆待精进';
    }

    if (!s.reportSaved) {
      s.reportSaved = true;
      appendBeijing1FlightRecord({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ts: Date.now(),
        routeId: route.id,
        routeName: route.shortName,
        success: true,
        grade,
        total100,
        score: s.score,
        durSec,
        ringsCleared: s.ringsCleared,
        totalGates,
        smoothAvg,
        touchdownVs: Number(vs.toFixed(2)),
        centerOffset: Number(off.toFixed(1)),
        violations: s.gradeCounts.bad,
        failTitle: '',
        attrs: {
          smooth: smoothAvg,
          nav: navScore,
          landing: landScore,
          discipline: disciplineScore,
          challenge: challengeScore,
        },
      }, this._storageSuffix);
    }

    const parts = [];
    if (smoothAvg >= 90) parts.push(`全程客舱平稳度达 ${smoothAvg}%，8 位乘客几乎感受不到颠簸，乘机体验极佳。`);
    else if (smoothAvg >= 76) parts.push(`全程客舱平稳度 ${smoothAvg}%，姿态控制总体稳健，8 位乘客旅途舒适。`);
    else parts.push(`飞行中客舱平稳度为 ${smoothAvg}%，偶有较大坡度或急转颠簸，下次更轻柔操控会更稳。`);

    if (vs <= 1.8) parts.push(`着陆接地垂直速度仅 -${vs.toFixed(2)} m/s，丝滑柔和。`);
    else if (vs <= 3.5) parts.push(`接地速度 -${vs.toFixed(2)} m/s，着陆干净利落。`);
    else parts.push(`接地稍显偏重（-${vs.toFixed(2)} m/s），近地拉平再轻柔一些可获更高评分。`);

    htitleEl.textContent = `1958「北京一号」试飞评定 · ${route.shortName}`;
    badgeEl.textContent = `综合评分 ${total100} / 100`;
    gradeEl.innerHTML = makeWingSealSvg(grade, false);
    rankEl.textContent = rankTitle;
    descEl.textContent = `双 АИ-14Р 活塞客机（2 机组 / 8 乘客）· ${route.name} · 用时 ${durTxt}`;
    commentEl.innerHTML = `<strong style="color:#84e4ff">试飞总评：</strong>${parts.join('')}`;
    statsEl.innerHTML = `
      <div class="bj1-sc-cell"><span>总挑战得分</span><b style="color:#ffd458">${s.score} 分</b></div>
      <div class="bj1-sc-cell"><span>客舱平稳度</span><b style="color:${smoothColor}">${smoothAvg}% · ${smoothTier}</b></div>
      <div class="bj1-sc-cell"><span>穿越领航门</span><b>${s.ringsCleared} / ${totalGates}</b></div>
      <div class="bj1-sc-cell"><span>接地垂直速度</span><b style="color:${vs <= 3.1 ? '#7ef0a8' : '#ffd458'}">-${vs.toFixed(2)} m/s</b></div>
      <div class="bj1-sc-cell"><span>跑道中线偏差</span><b>${off.toFixed(1)} m</b></div>
      <div class="bj1-sc-cell"><span>起飞 / 着陆</span><b>${fmtSeg('takeoff')} / ${fmtSeg('landing')}</b></div>
    `;
    ov.querySelector('#bj1-cert-modal').style.display = 'flex';
    if (this.showBanner) {
      this.showBanner(`「北京一号」${route.shortName}评定：${grade} 级（${total100}分 · 平稳度 ${smoothAvg}%）`);
    }
  }
}
