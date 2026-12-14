/**
 * 《猫鼠北航 · BUAA CAT & MOUSE》纯 WebAudio 欢乐校园音效合成器
 * 零外部音频下载，合成：猫爪扑击、泡泡捕获啵声、队友解救、变猫喵鸣、
 * 贩卖机刷校园卡嘀声、易拉罐开罐爽喝音、猫逼近动态心跳、嗅探声呐、弹跳弹簧、北航下课铃声
 */

export class ShooterAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this._noiseBuf = null;
  }

  unlock() {
    if (typeof window === 'undefined' || this.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.55;
      this.masterGain.connect(this.ctx.destination);
      this._buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.5);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuf = buf;
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.55, this.ctx.currentTime, 0.02);
    }
  }

  _tone(freq, dur, type = 'sine', vol = 0.16, endFreq = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(25, freq), t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0005, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  _noise(dur, filterFreq = 1800, filterType = 'bandpass', vol = 0.18, delay = 0, q = 1.0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain || !this._noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t0);
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  playPounce(miss = false) {
    this._noise(0.11, 1450, 'bandpass', 0.14, 0, 1.4);
    this._tone(360, 0.10, 'triangle', 0.12, miss ? 190 : 540);
  }

  playCapture() {
    // 泡泡"啵！" + 欢快捕获得分叮咚
    this._tone(320, 0.08, 'sine', 0.18, 760, 0);
    this._tone(784, 0.12, 'triangle', 0.15, 1046, 0.06);
    this._tone(1175, 0.16, 'sine', 0.14, 1568, 0.14);
  }

  playShieldBounce() {
    // 金光护盾弹性啵声弹出大猫
    this._tone(240, 0.14, 'sine', 0.22, 920, 0);
    this._tone(920, 0.16, 'triangle', 0.16, 480, 0.09);
  }

  playRescue() {
    // 泡泡破裂 + 明亮三和弦
    this._noise(0.06, 2600, 'highpass', 0.14, 0, 0.9);
    this._tone(523, 0.11, 'sine', 0.15, 659, 0.02);
    this._tone(659, 0.12, 'sine', 0.15, 784, 0.10);
    this._tone(1046, 0.22, 'triangle', 0.16, 1318, 0.18);
  }

  playInfect() {
    // 可爱变猫喵呜下滑音
    this._tone(740, 0.12, 'triangle', 0.15, 980, 0);
    this._tone(980, 0.22, 'sine', 0.16, 560, 0.11);
  }

  playDrinkCard() {
    // 刷校园卡"嘀！" + 饮料罐滚落声
    this._tone(1480, 0.075, 'sine', 0.14, 1520, 0);
    this._tone(1980, 0.065, 'sine', 0.11, 2020, 0.075);
    this._noise(0.08, 900, 'bandpass', 0.12, 0.16, 1.5);
    this._tone(260, 0.07, 'triangle', 0.10, 170, 0.17);
  }

  playDrinkOpen() {
    // 易拉罐"咔哒-嗤~" + 活力上升音
    this._noise(0.14, 3800, 'highpass', 0.16, 0, 1.2);
    this._tone(440, 0.09, 'sine', 0.13, 660, 0.08);
    this._tone(660, 0.14, 'triangle', 0.15, 990, 0.15);
  }

  playDrinkPickup() {
    this.playDrinkCard();
  }

  playHeartbeat(intensity = 0.5) {
    const v = Math.max(0.05, Math.min(0.32, 0.08 + intensity * 0.22));
    this._tone(72, 0.11, 'sine', v, 44, 0);
    this._tone(64, 0.13, 'sine', v * 0.78, 40, 0.15);
  }

  playJump(high = false) {
    if (high) {
      this._tone(280, 0.18, 'sine', 0.16, 760, 0);
      this._tone(520, 0.12, 'triangle', 0.10, 980, 0.08);
    } else {
      this._tone(210, 0.07, 'sine', 0.08, 340, 0);
    }
  }

  playTaunt(isCat = false) {
    if (isCat) {
      this._tone(640, 0.10, 'triangle', 0.14, 880, 0);
      this._tone(880, 0.18, 'sine', 0.13, 520, 0.09);
    } else {
      this._tone(1080, 0.08, 'sine', 0.14, 1520, 0);
      this._tone(1420, 0.11, 'sine', 0.14, 1860, 0.09);
    }
  }

  playSchoolBell() {
    // 清脆校园下课铃声四音阶
    const notes = [659, 523, 587, 392, 392, 587, 659, 523];
    notes.forEach((f, i) => {
      this._tone(f, 0.24, 'triangle', 0.13, f * 0.995, i * 0.19);
      this._tone(f * 2, 0.16, 'sine', 0.05, f * 1.99, i * 0.19);
    });
  }

  playSkill(kind) {
    if (kind === 'dash' || kind === 'evade') {
      this._noise(0.14, 1500, 'bandpass', 0.16, 0, 1.1);
      this._tone(280, 0.13, 'sine', 0.13, 620);
    } else if (kind === 'updraft') {
      this.playJump(true);
    } else if (kind === 'smoke' || kind === 'trick') {
      this._noise(0.24, 1200, 'lowpass', 0.16, 0, 0.8);
      this._tone(340, 0.18, 'sine', 0.10, 520);
    } else if (kind === 'recon' || kind === 'sonar' || kind === 'radar') {
      this._tone(880, 0.12, 'sine', 0.13, 1320, 0);
      this._tone(1320, 0.16, 'sine', 0.11, 1760, 0.11);
    } else {
      this._tone(540, 0.12, 'triangle', 0.12, 740);
    }
  }

  playVendingIncoming() {
    this._tone(660, 0.10, 'triangle', 0.13, 880, 0);
    this._tone(880, 0.14, 'triangle', 0.14, 1175, 0.10);
  }

  playVendingTick() {
    this._tone(980, 0.055, 'sine', 0.11, 1020, 0);
  }

  playVendingDrop() {
    this._tone(523, 0.09, 'triangle', 0.14, 784, 0);
    this._tone(784, 0.10, 'triangle', 0.14, 1046, 0.08);
    this._tone(1046, 0.18, 'sine', 0.15, 1568, 0.16);
  }

  playRoundResult(won) {
    const seq = won ? [523, 659, 784, 1046] : [440, 392, 349, 311];
    seq.forEach((f, idx) => {
      this._tone(f, 0.20, 'triangle', 0.15, f * 1.01, idx * 0.13);
    });
  }

  // 兼容空接口
  playShot() {}
  playEquip() {}
  playReload() {}
  playBuy() {}
  playSpikeBeep() { this.playVendingTick(); }
}
