/**
 * 北航热血大运动会 · 零依赖 Web Audio 8-bit 音效与 4 首运动会 BGM 合成器
*/
export class BuaaNesAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.currentTrack = -1;
  }

  ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() { this.ensureCtx(); }
  setMuted(m) { this.muted = !!m; if (this.muted) this.stopBgm(); }
  isMuted() { return this.muted; }

  playTone(freq, duration, type = 'square', volume = 0.07, slideTo, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playNoise(duration, volume = 0.09, filterFreq = 600, delay = 0, filterType = 'highpass') {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufLen = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let held = 0;
    for (let i = 0; i < bufLen; i++) {
      if (i % 3 === 0) held = Math.random() * 2 - 1;
      ch[i] = held;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // 空挥破空轻风声（短促低调，与实打入肉的重低音形成强烈反差）
  sfxPunch() {
    this.playNoise(0.036, 0.028, 1600, 0, 'bandpass');
    this.playTone(250, 0.032, 'sine', 0.028, 120);
  }
  // 浑厚低频街机肉搏实打音效（lowpass 皮肉厚重闷响 + 胸腔低音鼓点下潜）
  sfxHit(heavy = false, comboStep = 1) {
    const stepShift = (Math.min(3, Math.max(1, comboStep)) - 1) * 22;
    if (heavy) {
      // 重拳/终结轰飞：2ms 硬骨脆响头 + 低通厚重皮肉冲击 + 175Hz->32Hz 胸腔重锤下潜
      this.playTone(420, 0.022, 'square', 0.12, 110);
      this.playNoise(0.115, 0.22, 820, 0, 'lowpass');
      this.playTone(178 + stepShift, 0.145, 'sine', 0.24, 34);
      this.playTone(118, 0.135, 'triangle', 0.18, 28, 0.008);
    } else {
      // 快拳/折腹勾拳：紧实弹脆的皮肉闷响「嘭，咚，」
      this.playTone(330 + stepShift, 0.020, 'square', 0.095, 95);
      this.playNoise(0.065, 0.16, 960, 0, 'lowpass');
      this.playTone(162 + stepShift, 0.082, 'sine', 0.19, 44);
      this.playTone(108 + stepShift * 0.5, 0.075, 'triangle', 0.13, 38);
    }
  }
  // 被击飞/抱摔角色重重砸在擂台垫或地面上的沉闷震台声（「咚——，」）
  sfxBodySlam(hard = false) {
    this.playNoise(hard ? 0.12 : 0.08, hard ? 0.18 : 0.12, 480, 0, 'lowpass');
    this.playTone(hard ? 112 : 96, hard ? 0.14 : 0.095, 'sine', hard ? 0.22 : 0.15, 28);
    this.playTone(68, hard ? 0.12 : 0.08, 'triangle', 0.14, 24);
  }
  sfxGuard() { this.playTone(620, 0.04, 'square', 0.06, 420); this.playNoise(0.04, 0.045, 2200); }
  sfxJump() { this.playTone(210, 0.11, 'square', 0.055, 520); }
  sfxSpring() { this.playTone(180, 0.18, 'square', 0.07, 760); this.playTone(240, 0.16, 'triangle', 0.08, 640, 0.03); }
  sfxSpecial() {
    this.playTone(330, 0.06, 'square', 0.07, 660, 0);
    this.playTone(440, 0.06, 'square', 0.07, 880, 0.05);
    this.playTone(587, 0.08, 'square', 0.07, 1174, 0.1);
  }
  sfxPickup() { this.playTone(440, 0.05, 'square', 0.055, 660); }
  sfxThrow() {
    this.playNoise(0.055, 0.08, 1250, 0, 'bandpass');
    this.playTone(320, 0.075, 'triangle', 0.085, 115);
  }
  sfxWeaponBreak() {
    this.playNoise(0.08, 0.14, 1800, 0, 'bandpass');
    this.playTone(540, 0.05, 'square', 0.08, 210, 0);
    this.playTone(360, 0.07, 'square', 0.07, 140, 0.04);
  }
  sfxDrinkPotion() {
    this.playTone(523, 0.055, 'triangle', 0.08, 659, 0.00);
    this.playTone(659, 0.055, 'triangle', 0.08, 784, 0.06);
    this.playTone(784, 0.075, 'square', 0.075, 1046, 0.12);
  }
  sfxSplash() {
    this.playNoise(0.09, 0.10, 950, 0, 'bandpass');
    this.playTone(240, 0.07, 'sine', 0.06, 420);
  }
  sfxScore() { this.playTone(784, 0.06, 'square', 0.06); this.playTone(1046, 0.1, 'square', 0.06, undefined, 0.06); }
  sfxCountdown(go = false) {
    if (go) {
      // 原版开赛清脆发令哨/发令枪
      this.playTone(2650, 0.18, 'triangle', 0.11, 2780, 0);
      this.playTone(880, 0.22, 'square', 0.08, 1175, 0);
    } else {
      this.playTone(440, 0.1, 'square', 0.08);
    }
  }
  sfxBallHit() { this.playNoise(0.09, 0.10, 700); this.playTone(340, 0.09, 'triangle', 0.10, 160); }
  sfxExplosion() { this.playNoise(0.30, 0.17, 120); this.playTone(140, 0.26, 'sawtooth', 0.10, 32); }
  sfxKO() {
    this.playTone(392, 0.1, 'square', 0.08, 196, 0);
    this.playTone(330, 0.1, 'square', 0.08, 140, 0.09);
    this.playTone(220, 0.25, 'square', 0.08, 75, 0.18);
  }
  sfxSelect() { this.playTone(587, 0.04, 'square', 0.05); }
  sfxConfirm() {
    this.playTone(523, 0.05, 'square', 0.06, undefined, 0);
    this.playTone(659, 0.05, 'square', 0.06, undefined, 0.05);
    this.playTone(784, 0.09, 'square', 0.06, undefined, 0.1);
  }
  // 终场裁判双响长哨（「哔——哔哔，，」高辨识度体育终场哨 + 定音重鼓）
  sfxMatchFinishWhistle() {
    // 第一声短促提示哨
    this.playTone(2780, 0.12, 'triangle', 0.13, 2860, 0.00);
    this.playTone(2930, 0.12, 'sine', 0.09, 2810, 0.00);
    // 第二声绵长终场长哨 + 哨珠颤音感
    for (let i = 0; i < 6; i++) {
      const t0 = 0.17 + i * 0.065;
      this.playTone(i % 2 === 0 ? 2840 : 2690, 0.07, 'triangle', 0.14, 2920, t0);
      this.playTone(i % 2 === 0 ? 1420 : 1360, 0.07, 'square', 0.045, 1450, t0);
    }
    this.playNoise(0.14, 0.16, 520, 0.17, 'lowpass');
    this.playTone(130, 0.22, 'sine', 0.20, 42, 0.17);
  }
  // 颁奖结算号角：按玩家名次演奏不同情绪的经典 FC 热血凯旋/勉励短曲
  sfxResultFanfare(rank = 1) {
    if (rank === 1) {
      // 冠军凯旋号角：C5 - E5 - G5 - C6 昂扬铜管方波和弦
      const notes = [
        [523, 0.10, 0.00], [659, 0.10, 0.11], [784, 0.10, 0.22],
        [1046, 0.34, 0.34], [784, 0.10, 0.70], [1046, 0.46, 0.82],
      ];
      for (const [f, d, t] of notes) {
        this.playTone(f, d, 'square', 0.085, undefined, t);
        this.playTone(f * 0.5, d, 'triangle', 0.09, undefined, t);
      }
    } else if (rank === 2 || rank === 3) {
      // 亚军/季军登台曲：明快利落的登榜鼓励旋律
      const notes = [
        [440, 0.10, 0.00], [523, 0.10, 0.11], [659, 0.14, 0.22], [784, 0.32, 0.38],
      ];
      for (const [f, d, t] of notes) {
        this.playTone(f, d, 'square', 0.075, undefined, t);
        this.playTone(f * 0.5, d, 'triangle', 0.08, undefined, t);
      }
    } else {
      // 第四名诙谐不甘短音（经典热血风）
      this.playTone(392, 0.13, 'square', 0.07, 370, 0.00);
      this.playTone(349, 0.13, 'square', 0.07, 330, 0.15);
      this.playTone(330, 0.13, 'square', 0.07, 311, 0.30);
      this.playTone(262, 0.34, 'triangle', 0.09, 240, 0.45);
    }
  }

  startBgm(trackId) {
    if (this.muted || typeof window === 'undefined') return;
    if (this.currentTrack === trackId && this.bgmTimer !== null) return;
    this.stopBgm();
    this.currentTrack = trackId;
    this.bgmStep = 0;

    const tracks = [
      {
        tempoMs: 135,
        lead: [523, 0, 587, 659, 784, 0, 659, 587, 659, 784, 880, 0, 784, 659, 587, 0,
               523, 0, 587, 659, 784, 880, 784, 659, 587, 659, 587, 494, 523, 0, 0, 0],
        bass: [131, 0, 196, 0, 131, 0, 196, 0, 175, 0, 220, 0, 196, 0, 147, 0,
               131, 0, 196, 0, 165, 0, 220, 0, 147, 0, 196, 0, 131, 196, 131, 0],
      },
      {
        tempoMs: 130,
        lead: [440, 523, 587, 0, 659, 587, 523, 440, 494, 587, 659, 0, 587, 494, 440, 0,
               659, 0, 784, 659, 587, 659, 523, 0, 494, 523, 587, 659, 440, 0, 0, 0],
        bass: [110, 0, 165, 0, 110, 0, 165, 0, 123, 0, 165, 0, 110, 0, 165, 0,
               131, 0, 196, 0, 147, 0, 220, 0, 165, 0, 196, 0, 110, 165, 110, 0],
      },
      {
        tempoMs: 120,
        lead: [587, 659, 740, 880, 740, 659, 587, 0, 659, 740, 880, 988, 880, 740, 659, 0,
               880, 0, 988, 880, 740, 659, 587, 494, 587, 659, 740, 659, 587, 0, 0, 0],
        bass: [147, 0, 220, 0, 147, 0, 220, 0, 165, 0, 247, 0, 165, 0, 220, 0,
               196, 0, 247, 0, 147, 0, 220, 0, 165, 0, 220, 0, 147, 220, 147, 0],
      },
      {
        tempoMs: 125,
        lead: [330, 392, 440, 0, 440, 494, 523, 0, 523, 494, 440, 392, 440, 0, 330, 0,
               659, 0, 587, 523, 587, 0, 494, 440, 392, 440, 494, 523, 440, 0, 0, 0],
        bass: [110, 110, 165, 110, 131, 131, 196, 131, 147, 147, 220, 147, 165, 165, 196, 165,
               110, 110, 165, 110, 123, 123, 185, 123, 131, 131, 165, 196, 110, 165, 110, 0],
      },
    ];
    const tr = tracks[trackId % tracks.length];
    this.bgmTimer = window.setInterval(() => {
      if (this.muted) return;
      const idx = this.bgmStep % tr.lead.length;
      const lf = tr.lead[idx];
      const bf = tr.bass[idx];
      if (lf > 0) this.playTone(lf, (tr.tempoMs / 1000) * 0.85, 'square', 0.026);
      if (bf > 0) this.playTone(bf, (tr.tempoMs / 1000) * 0.9, 'triangle', 0.036);
      if (idx % 4 === 2) this.playNoise(0.025, 0.016, 2400);
      this.bgmStep++;
    }, tr.tempoMs);
  }

  stopBgm() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentTrack = -1;
  }
}
